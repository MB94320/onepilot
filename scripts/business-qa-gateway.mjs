/** Local transport only. Auth and PostgREST retain their real JWT/RLS guards. */
import http from 'node:http';
const routes = [
  ['/auth/v1', 56431],
  ['/rest/v1', 56432],
];
const server = http.createServer((request, response) => {
  const origin = request.headers.origin;
  if (origin && !['http://127.0.0.1:3002', 'http://localhost:3002'].includes(origin)) {
    response.writeHead(403); response.end('QA_ORIGIN_DENIED'); return;
  }
  if (origin) response.setHeader('Access-Control-Allow-Origin', origin);
  response.setHeader('Vary', 'Origin');
  response.setHeader('Access-Control-Allow-Headers', 'authorization,apikey,content-type,x-client-info,prefer,accept-profile,content-profile,x-supabase-api-version');
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  if (request.method === 'OPTIONS') { response.writeHead(204); response.end(); return; }
  const route = routes.find(([prefix]) => request.url === prefix || request.url?.startsWith(`${prefix}/`));
  if (!route) { response.writeHead(404); response.end('QA_SERVICE_NOT_AVAILABLE'); return; }
  const [prefix, port] = route;
  const upstream = http.request({ hostname: '127.0.0.1', port, method: request.method,
    path: request.url.slice(prefix.length) || '/', headers: { ...request.headers, host: `127.0.0.1:${port}` } }, result => {
    const headers = { ...result.headers };
    delete headers['access-control-allow-origin'];
    response.writeHead(result.statusCode ?? 502, headers); result.pipe(response);
  });
  upstream.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end('QA_UPSTREAM_UNAVAILABLE'); });
  request.pipe(upstream);
});
server.listen(56430, '127.0.0.1', () => console.log('QA gateway: loopback only; Auth + REST; no remote upstream.'));
