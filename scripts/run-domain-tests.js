const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const testBuildDir = path.join(rootDir, '.test-build');
const tscBin = path.join(rootDir, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');

fs.rmSync(testBuildDir, { force: true, recursive: true });

const compileResult = spawnSync(tscBin, ['-p', 'tsconfig.test.json'], {
  cwd: rootDir,
  stdio: 'inherit',
});

if (compileResult.status !== 0) {
  process.exit(compileResult.status ?? 1);
}

const compiledTestDir = path.join(testBuildDir, 'tests');
const compiledTestFiles = fs
  .readdirSync(compiledTestDir)
  .filter((fileName) => fileName.endsWith('.test.js'))
  .map((fileName) => path.join(compiledTestDir, fileName));

const testResult = spawnSync(process.execPath, ['--test', ...compiledTestFiles], {
  cwd: rootDir,
  stdio: 'inherit',
});

process.exit(testResult.status ?? 1);
