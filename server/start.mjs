import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { makeGateway } from './gateway.mjs';
import { python, root, api, check } from '../tools/runtime.mjs';

check();
const secret = randomBytes(32).toString('hex');
const port = Number(process.env.PORT || 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid PORT');
const worker = spawn(python, ['-u', '-m', 'civirevia'], {
  cwd: api,
  env: { ...process.env, CIVI_GATEWAY: secret, PYTHONUTF8: '1' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let server,
  stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server?.close();
  server?.closeAllConnections();
  worker.kill();
}
if (process.send) process.on('disconnect', stop);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
process.on('exit', () => worker.kill());
worker.on('exit', (code) => {
  if (!stopping) {
    console.error('The API stopped. Check the terminal output.');
    process.exitCode = code || 1;
  }
  stop();
});
createInterface({ input: worker.stdout }).on('line', (line) => {
  if (!line.startsWith('READY ')) return console.log(line);
  server = makeGateway(join(root, 'web', 'dist'), Number(line.split(' ')[1]), secret);
  server.on('error', (err) => {
    console.error(
      err.code === 'EADDRINUSE' ? 'Port is busy. Stop the other desk or set PORT.' : err.message,
    );
    process.exitCode = 1;
    stop();
  });
  server.listen(port, '127.0.0.1', () => {
    process.send?.({ port: server.address().port });
    console.log(`\nCivirevia  http://127.0.0.1:${server.address().port}\nPress Ctrl+C to stop.\n`);
  });
});
