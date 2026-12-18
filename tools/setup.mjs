import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { npm, python, run } from './runtime.mjs';

const options = process.env.CIVI_PYTHON
  ? [[process.env.CIVI_PYTHON]]
  : process.platform === 'win32'
    ? [['py', '-3.12'], ['py', '-3'], ['python']]
    : [['python3.12'], ['python3'], ['python']];
if (!existsSync(python)) {
  const candidate = options.find(
    ([exe, ...flags]) =>
      spawnSync(exe, [...flags, '-c', 'import sqlite3, sys; sys.exit(sys.version_info < (3,11))'])
        .status === 0,
  );
  if (!candidate)
    throw new Error(
      'Install Python 3.11 or newer with venv and SQLite. Python 3.12 is recommended.',
    );
  run(candidate[0], [...candidate.slice(1), '-m', 'venv', '.venv']);
}
run(python, ['-m', 'pip', 'install', '--disable-pip-version-check', '-r', 'api/requirements.txt']);
npm('ci', '--include=dev', '--no-audit', '--no-fund');
npm('run', 'build');
console.log('Setup complete. Run npm start.');
