import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { root } from '../tools/runtime.mjs';
import { makeGateway } from './gateway.mjs';

test('allow only the built application, same-origin mutations and authenticated upstream hop', async (t) => {
  const worker = createServer((req, res) =>
    res.end(req.headers['x-civirevia-gateway'] === 'private-test-token' ? 'ok' : 'failed'),
  );
  worker.listen(0, '127.0.0.1');
  await once(worker, 'listening');
  const server = makeGateway(join(root, 'web/dist'), worker.address().port, 'private-test-token');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    worker.close();
  });
  const url = 'http://127.0.0.1:' + server.address().port;
  const post = (origin, body = '{}') =>
    fetch(url + '/api/v1/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin },
      body,
    });
  const index = await fetch(url);
  assert.equal(index.status, 200);
  assert.match(await index.text(), /Civirevia/);
  assert.equal((await fetch(url + '/.local/journal.key')).status, 404);
  assert.equal((await fetch(url + '/api.py')).status, 404);
  assert.equal((await post('http://other.local')).status, 403);
  assert.equal((await post(url, 'x'.repeat(36000))).status, 413);
  assert.equal(await (await post(url)).text(), 'ok');
});
