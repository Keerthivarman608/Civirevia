import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const api = join(root, 'api');
export const python = join(
  root,
  '.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
);
export function run(command, args, cwd = root) {
  const child = spawnSync(command, args, {
    stdio: 'inherit',
    cwd,
    env: { ...process.env, PYTHONUTF8: '1' },
  });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status || 1);
}
export function npm(...args) {
  run(process.execPath, [process.env.npm_execpath, ...args]);
}
export function check() {
  if (!existsSync(python) || !existsSync(join(root, 'web/dist/index.html'))) {
    console.error('The project is not built. Run npm run setup first.');
    process.exit(1);
  }
}
