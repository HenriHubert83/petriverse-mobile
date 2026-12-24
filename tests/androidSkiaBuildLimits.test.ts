import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { verifyNinjaFile, findNinjaFiles } = require('../scripts/verify-skia-ninja.cjs');
const { addSkiaBuildLimits } = require('../plugins/withAndroidSkiaBuildLimits.js');

function fixture(run: (file: string, directory: string) => void, changes: { depth?: string; compilePool?: string; linkPool?: string } = {}) {
  const directory = mkdtempSync(path.join(tmpdir(), 'petriverse-ninja-test-'));
  const nativeDirectory = path.join(directory, '.cxx', 'RelWithDebInfo', 'hash', 'arm64-v8a');
  mkdirSync(path.join(nativeDirectory, 'CMakeFiles'), { recursive: true });
  const file = path.join(nativeDirectory, 'build.ninja');
  writeFileSync(path.join(nativeDirectory, 'CMakeFiles', 'rules.ninja'), `pool petriverse_skia\n  depth = ${changes.depth ?? '1'}\n\nrule CXX_COMPILER__rnskia_RelWithDebInfo\n  command = c++\n\nrule CXX_SHARED_LIBRARY_LINKER__rnskia_RelWithDebInfo\n  command = c++\n`);
  writeFileSync(file, `include CMakeFiles/rules.ninja\n\nbuild CMakeFiles/rnskia.dir/example.cpp.o: CXX_COMPILER__rnskia_RelWithDebInfo example.cpp\n  pool = ${changes.compilePool ?? 'petriverse_skia'}\n\nbuild librnskia.so: CXX_SHARED_LIBRARY_LINKER__rnskia_RelWithDebInfo CMakeFiles/rnskia.dir/example.cpp.o\n  pool = ${changes.linkPool ?? 'petriverse_skia'}\n`);
  try { run(file, directory); } finally { rmSync(directory, { recursive: true, force: true }); }
}

test('Skia verification accepts a shared depth-one compile and link pool', () => {
  fixture((file, directory) => {
    assert.deepEqual(verifyNinjaFile(file), { file, pool: 'petriverse_skia', depth: 1, compileEdges: 1, linkEdges: 1 });
    assert.deepEqual(findNinjaFiles(directory, 'buildCMakeRelWithDebInfo[arm64-v8a]'), [file]);
    assert.throws(() => findNinjaFiles(directory, 'buildCMakeRelWithDebInfo[x86_64]'), /No generated Ninja/);
  });
});

test('Skia verification rejects ineffective concurrency limits', () => {
  fixture((file) => assert.throws(() => verifyNinjaFile(file), /depth = 1/), { depth: '2' });
  fixture((file) => assert.throws(() => verifyNinjaFile(file), /compile edge lacks pool/), { compilePool: 'other' });
  fixture((file) => assert.throws(() => verifyNinjaFile(file), /link edge lacks pool/), { linkPool: 'other' });
  fixture((file) => {
    writeFileSync(file, 'build librnskia.so: phony\n');
    assert.throws(() => verifyNinjaFile(file), /expected exactly one/);
  });
});

test('Skia plugin is idempotent and keeps verification before compilation', () => {
  const original = 'apply plugin: "expo-root-project"\n';
  const generated = addSkiaBuildLimits(original);
  assert.equal(addSkiaBuildLimits(generated), generated);
  assert.ok(generated.startsWith(original));
  assert.match(generated, /System.getenv\('PETRIVERSE_BUILD_DIAGNOSTICS'\) == '1'/);
  assert.match(generated, /dependsOn\(configureTask\)/);
  assert.match(generated, /nativeTask.dependsOn\(verification\)/);
  assert.throws(() => addSkiaBuildLimits('// @generated begin petriverse-skia-build-limits\n'), /incomplete generated/);
});
