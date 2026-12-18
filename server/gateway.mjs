import { createServer, request } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const formats = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};
const limit = 32768;
export function makeGateway(dist, apiPort, secret) {
  const server = createServer(async (req, res) => {
    const reqId = randomUUID();
    const port = server.address()?.port;
    const host = req.headers.host;
    res.setHeader('X-Request-Id', reqId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; img-src 'self' data:",
    );
    const fail = (status, error) => {
      if (res.headersSent) return res.destroy();
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error }));
    };
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(host))
      return fail(403, 'Use the local desk URL.');
    if (!['GET', 'POST'].includes(req.method)) return fail(405, 'Method unavailable.');
    const path = req.url.split('?')[0];
    if (!path.startsWith('/api/')) {
      if (req.method !== 'GET' || !(path === '/' || /^\/assets\/[\w.-]+$/.test(path)))
        return fail(404, 'Page not found.');
      const file = path === '/' ? 'index.html' : path.slice(1);
      const mime = formats[extname(file)];
      if (!mime) return fail(404, 'Asset not found.');
      try {
        const data = await readFile(join(dist, file));
        res.setHeader('Content-Type', mime);
        if (path !== '/') res.setHeader('Cache-Control', 'public,max-age=31536000,immutable');
        return res.end(data);
      } catch {
        return fail(404, 'Asset missing. Rebuild the frontend.');
      }
    }
    if (req.method === 'POST') {
      if (req.headers.origin !== `http://${host}`) return fail(403, 'Use the local desk.');
      if (req.headers['content-type']?.split(';')[0] !== 'application/json')
        return fail(415, 'Send JSON only.');
    }
    const chunks = [];
    let length = 0;
    try {
      for await (const chunk of req) {
        length += chunk.length;
        if (length > limit) return fail(413, 'Request too large.');
        chunks.push(chunk);
      }
    } catch {
      return fail(400, 'Incomplete request.');
    }
    const upstream = request(
      {
        hostname: '127.0.0.1',
        port: apiPort,
        path: req.url,
        method: req.method,
        headers: {
          'x-civirevia-gateway': secret,
          'x-request-id': reqId,
          'content-type': 'application/json',
          'content-length': length,
          cookie: req.headers.cookie || '',
        },
      },
      (resp) => {
        for (const name of ['set-cookie', 'content-type', 'retry-after']) {
          if (resp.headers[name]) res.setHeader(name, resp.headers[name]);
        }
        res.writeHead(resp.statusCode);
        resp.on('error', () => res.destroy());
        resp.pipe(res);
      },
    );
    res.on('close', () => upstream.destroy());
    upstream.setTimeout(30000, () => upstream.destroy());
    upstream.on('error', () => fail(502, 'Service temporarily unavailable.'));
    upstream.end(Buffer.concat(chunks));
  });
  server.requestTimeout = 15000;
  return server;
}
