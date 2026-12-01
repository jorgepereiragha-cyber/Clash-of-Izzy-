import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('../scripts/android-emulator-smoke.sh', import.meta.url));
function run(scenario) {
  const root = mkdtempSync(join(tmpdir(), 'eldoria-emulator-smoke-'));
  try {
    const bin = join(root, 'bin');
    mkdirSync(bin);
    const apkDir = join(root, 'android-sideload/app/build/outputs/apk/debug');
    mkdirSync(apkDir, { recursive: true });
    writeFileSync(join(apkDir, 'app-debug.apk'), 'synthetic');
    writeFileSync(join(bin, 'sleep'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    writeFileSync(join(bin, 'git'), '#!/bin/sh\necho synthetic-sha\n', { mode: 0o755 });
    writeFileSync(join(bin, 'adb'), `#!/bin/sh
case "$*" in
  "shell am start -W -n "*)
    if [ "$SCENARIO" = launch ]; then echo 'Status: error'; else echo 'Status: ok'; fi ;;
  "shell pidof "*)
    if [ "$SCENARIO" = absent ]; then exit 1; fi
    if [ "$SCENARIO" = ambiguous ]; then echo '123 456'; exit 0; fi
    if [ "$SCENARIO" = restart ] && [ -f "$PID_MARK" ]; then echo 456; else echo 123; fi
    touch "$PID_MARK" ;;
  "shell dumpsys activity activities")
    if [ "$SCENARIO" = background ]; then
      echo 'topResumedActivity=ActivityRecord{123 u0 other/.Main t1}'
    else
      echo 'topResumedActivity=ActivityRecord{123 u0 com.clashofizzy.android.debug/com.clashofizzy.android.MainActivity t1}'
    fi ;;
  "exec-out screencap -p") printf 'synthetic screenshot' ;;
  *) exit 0 ;;
esac
`, { mode: 0o755 });
    const summary = join(root, 'summary');
    const result = spawnSync('bash', [script], {
      cwd: root, encoding: 'utf8',
      env: { ...process.env, PATH: bin + ':' + process.env.PATH, SCENARIO: scenario,
        PID_MARK: join(root, 'pid-mark'), GITHUB_STEP_SUMMARY: summary }
    });
    const scope = join(root, 'test-results/android-emulator/scope.txt');
    return { status: result.status, output: result.stdout + result.stderr,
      scope: existsSync(scope) ? readFileSync(scope, 'utf8') : null };
  } finally { rmSync(root, { recursive: true, force: true }); }
}
test('emulator shell accepts stable foreground and explicitly limits evidence', () => {
  const result = run('ok');
  assert.equal(result.status, 0, result.output);
  assert.match(result.scope, /NOT candidate gameplay or physical Android evidence/);
});
for (const scenario of ['launch', 'absent', 'ambiguous', 'background', 'restart']) {
  test('emulator shell rejects ' + scenario, () => {
    const result = run(scenario);
    assert.notEqual(result.status, 0, result.output);
    assert.equal(result.scope, null);
  });
}
