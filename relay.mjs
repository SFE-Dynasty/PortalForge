import http from 'node:http';

const PORT = process.env.RELAY_PORT || 8787;

// Map named routes to target upstream URLs and environment-variable secrets
const ROUTES = {
  // Example: 'treasury-transfer': { url: 'https://example.com', keyEnv: 'TREASURY_API_KEY' }
  'health-ping': { mock: true }
};

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'POST' && req.url === '/relay') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const { route, payload } = JSON.parse(body || '{}');
        const target = ROUTES[route];
        if (!target) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: `Unknown relay route: ${route}` }));
        }
        if (target.mock) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: true, route, echo: payload, timestamp: new Date().toISOString() }));
        }
        const secret = process.env[target.keyEnv] || '';
        const upstream = await fetch(target.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(secret ? { Authorization: `Bearer ${secret}` } : {})
          },
          body: JSON.stringify(payload)
        });
        const data = await upstream.json();
        res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: upstream.ok, data }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'Not found' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`PortalForge Local API Relay listening on http://127.0.0.1:${PORT}/relay`);
});
