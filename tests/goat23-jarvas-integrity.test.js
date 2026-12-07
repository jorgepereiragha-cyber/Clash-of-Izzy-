import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../docs/goat23-jarvas/', import.meta.url));
const manifest = readFileSync(resolve(root, 'MANIFESTO_56_ARQUIVOS.md'), 'utf8');
const entries = [...manifest.matchAll(/^\|\s*(\d+)\s*\|\s*`goat23-56\/([^`]+)`\s*\|\s*[^|]+\|\s*(\d+)\s*\|\s*`([a-f0-9]{64})`\s*\|\s*$/gm)];

test('GOAT 23: manifesto original identifica exatamente 56 arquivos distintos', () => {
  assert.equal(entries.length, 56);
  assert.deepEqual(entries.map(e => Number(e[1])), Array.from({ length: 56 }, (_, i) => i + 1));
  assert.equal(new Set(entries.map(e => e[2])).size, 56);
  assert.equal(entries.reduce((total, e) => total + Number(e[3]), 0), 486508);
});

test('GOAT 23: conteúdo arquivado de Jarvas corresponde aos bytes e SHA-256 originais', () => {
  const failures = [];
  for (const [, , originalPath, size, sha] of entries) {
    // Os testes de referência são arquivados como .txt, sem alterar os bytes.
    const archivedPath = /\/tests\/[^/]+\.js$/.test(originalPath) ? `${originalPath}.txt` : originalPath;
    const path = resolve(root, archivedPath);
    const rel = relative(root, path);
    assert.ok(rel && !rel.startsWith('..') && !isAbsolute(rel), `Caminho inválido: ${originalPath}`);
    try {
      const data = readFileSync(path);
      const actual = createHash('sha256').update(data).digest('hex');
      if (data.length !== Number(size) || actual !== sha) {
        failures.push(`${originalPath}: bytes ${data.length}/${size}; SHA-256 ${actual}/${sha}`);
      }
    } catch (error) {
      failures.push(`${originalPath}: ${error.code || error.message}`);
    }
  }
  assert.deepEqual(failures, [], 'O arquivo arquivado não comprova integração funcional; divergências precisam de revisão, não de alteração do manifesto.');
});
