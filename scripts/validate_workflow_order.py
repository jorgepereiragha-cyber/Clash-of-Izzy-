#!/usr/bin/env python3
"""Gate estrutural P0 do workflow Android; não executa comandos do YAML."""
from pathlib import Path
import argparse
import re
import sys

try:
    import yaml
except ImportError:
    print('::error::PyYAML indisponivel no Python 3 do runner; '
          'verifique a imagem do runner antes de prosseguir.', file=sys.stderr)
    sys.exit(1)

WORKFLOW = Path(__file__).resolve().parents[1] / '.github/workflows/publicar-apk-android.yml'


def validate(wf):
    errors = []
    if not isinstance(wf, dict):
        return ['YAML invalido: raiz deve ser um mapa']
    jobs = wf.get('jobs')
    job = jobs.get('publicar') if isinstance(jobs, dict) else None
    steps = job.get('steps') if isinstance(job, dict) else None
    if not isinstance(steps, list) or not all(isinstance(s, dict) for s in steps):
        return ['Job publicar ou steps ausentes/invalidos']

    # Inspeciona comandos reais, não nomes ou comentários YAML.
    runs = [str(s.get('run', '')) for s in steps]
    lines = [[l.strip() for l in r.splitlines()
              if l.strip() and not l.lstrip().startswith('#')] for r in runs]
    ordered = [
        ('Validar autorizacao de publicacao e identificadores', None),
        ('Conferir assinatura comercial antes dos testes demorados', None),
        ('Instalar dependencias', 'npm install --ignore-scripts'),
        ('Instalar Chromium', 'npx playwright install --with-deps chromium'),
        ('Preparar ambiente Python do validador', None),
        ('Validar estrutura do workflow', '"$RUNNER_TEMP/eldoria-workflow-venv/bin/python" scripts/validate_workflow_order.py'),
        ('Verificar migracoes D1 locais', 'npx wrangler --config wrangler.jsonc d1 migrations apply clash-of-izzy-db --local'),
        ('Rodar testes de sistema, seguranca e distribuicao', 'npm test'),
        ('Validar manifestos de assets e pacote Worker sem deploy', None),
        ('Validar interface no Chromium', 'npm run test:e2e'),
        ('Exigir backend de Eldoria publicado e D1 completo antes de assinar', 'node scripts/check-android-release-server.mjs'),
        ('Validar politica de distribuicao antes de assinar', 'node scripts/check-commercial-store.mjs "$RELEASE_MODE"'),
        ('Validar assinatura privada de release', None),
        ('Compilar release assinada', 'gradle --no-daemon assembleRelease'),
        ('Verificar assinatura, tamanho e SHA-256', None),
        ('Revalidar backend imediatamente antes de disponibilizar APK', 'node scripts/check-android-release-server.mjs'),
        ('Revalidar politica de distribuicao imediatamente antes de liberar APK', 'node scripts/check-commercial-store.mjs "$RELEASE_MODE"'),
        ('Publicar release oficial com APK e checksum', None),
        ('Remover chave privada do runner', None),
    ]
    indices = {}
    for name, command in ordered:
        matches = [i for i, s in enumerate(steps) if s.get('name') == name]
        if len(matches) != 1:
            errors.append(f'Etapa obrigatoria deve existir exatamente uma vez: {name}')
            continue
        i = matches[0]
        indices[name] = i
        step = steps[i]
        if not lines[i]:
            errors.append(f'Etapa sem comando: {name}')
        if command is not None and lines[i] != [command]:
            errors.append(f'Comando esperado nao encontrado de forma isolada: {name}')
        if step.get('continue-on-error') not in (None, False):
            errors.append(f'Etapa obrigatoria nao pode ignorar erros: {name}')
        if name == 'Remover chave privada do runner':
            if step.get('if') != 'always()':
                errors.append('Limpeza da chave deve ocorrer mesmo apos falha')
        elif 'if' in step:
            errors.append(f'Etapa obrigatoria nao pode ser condicional: {name}')

    positions = [indices[n] for n, _ in ordered if n in indices]
    if positions != sorted(positions):
        errors.append('Ordem das etapas obrigatorias invalida')

    install_rx = re.compile(r'\bplaywright\s+install\b')
    occurrences = [(i, line) for i, ls in enumerate(lines) for line in ls
                   for _ in install_rx.finditer(line)]
    if len(occurrences) != 1:
        errors.append(f'Instalacao do Playwright deve ocorrer uma vez; encontradas {len(occurrences)}')
    else:
        install_i = occurrences[0][0]
        test_i = indices.get('Rodar testes de sistema, seguranca e distribuicao')
        if test_i is None or install_i >= test_i:
            errors.append('Chromium deve estar instalado em etapa anterior a npm test')

    for name, expected in [
        ('Preparar ambiente Python do validador', [
            'set -euo pipefail',
            'python3 -m venv "$RUNNER_TEMP/eldoria-workflow-venv"',
            '"$RUNNER_TEMP/eldoria-workflow-venv/bin/python" -m pip --disable-pip-version-check install "PyYAML==6.0.2"',
        ]),
        ('Validar manifestos de assets e pacote Worker sem deploy',
         ['npm run assets:validate', 'npm run check']),
    ]:
        if name in indices and lines[indices[name]] != expected:
            errors.append(f'Comandos obrigatorios alterados: {name}')

    # A release must not publish a checkout that ceased to be the approved main.
    checkouts = [s for s in steps if str(s.get('uses', '')).startswith('actions/checkout@')]
    if len(checkouts) != 1 or checkouts[0].get('with', {}).get('fetch-depth') != 0:
        errors.append('Checkout deve incluir historico e tags completos')
    guard = """[[ "$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq '.object.sha')" == "$GITHUB_SHA" ]] || { echo "::error::Main avancou ou nao pode ser confirmada; revalidar a release no SHA atual."; exit 1; }"""
    auth = indices.get('Validar autorizacao de publicacao e identificadores')
    publish = indices.get('Publicar release oficial com APK e checksum')
    if auth is not None and guard not in lines[auth]:
        errors.append('Preflight deve confirmar SHA atual da main')
    if publish is not None:
        body = lines[publish]
        guards = [i for i, line in enumerate(body) if line == guard]
        create = [i for i, line in enumerate(body) if line.startswith('gh release create ')]
        expose = [i for i, line in enumerate(body) if line.startswith('gh release edit ') and '--draft=false' in line]
        if (len(guards) != 2 or len(create) != 1 or len(expose) != 1
                or not guards[0] < create[0] < guards[1] == expose[0] - 1):
            errors.append('Confirmar SHA da main antes do draft e imediatamente antes da publicacao')

    # O gate protege pontos estruturais; nao substitui revisao do shell ou testes.
    for name, fragments in [
        ('Validar autorizacao de publicacao e identificadores', ['RELEASE_HOMOLOGATED', 'PUBLICAR_APK_GRATUITO']),
        ('Conferir assinatura comercial antes dos testes demorados', ['ANDROID_RELEASE_KEYSTORE_BASE64', 'ANDROID_RELEASE_CERT_SHA256']),
        ('Validar assinatura privada de release', ['base64 --decode', 'chmod 600']),
        ('Verificar assinatura, tamanho e SHA-256', ['apksigner', 'actual_cert', 'sha256sum -c']),
        ('Publicar release oficial com APK e checksum', ['--draft', 'sha256sum -c', 'scripts/check-android-release-server.mjs', 'scripts/check-commercial-store.mjs', '--draft=false']),
        ('Remover chave privada do runner', ['rm -f', 'clash-izzy-release.jks']),
    ]:
        if name in indices:
            body = '\n'.join(lines[indices[name]])
            for fragment in fragments:
                if fragment not in body:
                    errors.append(f'Controle esperado ausente em {name}: {fragment}')
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workflow', type=Path, default=WORKFLOW)
    args = parser.parse_args()
    try:
        wf = yaml.safe_load(args.workflow.read_text(encoding='utf-8'))
        errors = validate(wf)
    except (OSError, yaml.YAMLError) as exc:
        errors = [f'Falha ao ler o workflow: {exc}']
    if errors:
        for error in errors:
            print(f'::error::{error}', file=sys.stderr)
        return 1
    print('Estrutura P0 do workflow validada com sucesso.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
