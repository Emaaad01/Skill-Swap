// npm run smoke -- https://skill-swap-z5z6.onrender.com     (default: http://localhost:3000)
// Quick read-only check of a running deployment. It creates no data, so it is safe on production.
// A free Render service sleeps after 15 minutes idle, so the first request may take ~1 minute.
const { io } = (() => {
  try {
    return require('socket.io-client'); // dev dependency: available locally, not on Render
  } catch {
    return {};
  }
})();

const base = (process.argv[2] || 'http://localhost:3000').replace(/\/+$/, '');
const TIMEOUT_MS = 90_000; // long enough to wake a sleeping free instance

const results = [];

async function check(name, run) {
  try {
    const detail = await run();
    results.push({ name, ok: true, detail });
  } catch (err) {
    results.push({ name, ok: false, detail: err.message });
  }
}

async function get(path, init = {}) {
  const res = await fetch(base + path, { signal: AbortSignal.timeout(TIMEOUT_MS), ...init });
  const type = res.headers.get('content-type') || '';
  const body = type.includes('application/json') ? await res.json() : await res.text();
  return { res, body };
}

function expectStatus(res, status) {
  if (res.status !== status) throw new Error(`expected ${status}, got ${res.status}`);
}

async function main() {
  console.log(`[smoke] ${base}`);

  await check('GET /api/health → 200, db ok', async () => {
    const { res, body } = await get('/api/health');
    expectStatus(res, 200);
    if (body?.data?.db !== 'ok') throw new Error(`unexpected body ${JSON.stringify(body)}`);
    return 'database reachable';
  });

  await check('GET / → frontend index.html', async () => {
    const { res, body } = await get('/');
    expectStatus(res, 200);
    if (typeof body !== 'string' || !/<html/i.test(body)) throw new Error('response is not HTML');
    return 'served';
  });

  await check('GET /api/categories → list with data', async () => {
    const { res, body } = await get('/api/categories');
    expectStatus(res, 200);
    if (!Array.isArray(body?.data)) throw new Error('data is not an array');
    if (body.data.length === 0) throw new Error('no categories: did seed.sql run?');
    return `${body.data.length} categories`;
  });

  await check('GET /api/skills → approved skills', async () => {
    const { res, body } = await get('/api/skills');
    expectStatus(res, 200);
    if (!Array.isArray(body?.data)) throw new Error('data is not an array');
    return `${body.data.length} approved skills`;
  });

  await check('GET /api/me without cookie → 401', async () => {
    const { res, body } = await get('/api/me');
    expectStatus(res, 401);
    if (body?.error?.code !== 'UNAUTHENTICATED') throw new Error(`code ${body?.error?.code}`);
    return 'auth guard on';
  });

  await check('GET /api/nope → 404 JSON envelope', async () => {
    const { res, body } = await get('/api/nope');
    expectStatus(res, 404);
    if (!body?.error?.code) throw new Error('missing error envelope');
    return 'envelope ok';
  });

  await check('security headers (helmet)', async () => {
    const { res } = await get('/api/health');
    const csp = res.headers.get('content-security-policy');
    if (!csp) throw new Error('no Content-Security-Policy header');
    return 'CSP present';
  });

  if (io) {
    await check('Socket.IO without cookie → rejected', () =>
      new Promise((resolve, reject) => {
        const socket = io(base, { transports: ['websocket'], reconnection: false, timeout: TIMEOUT_MS });
        socket.on('connect', () => {
          socket.close();
          reject(new Error('connected without a cookie'));
        });
        socket.on('connect_error', (err) => {
          socket.close();
          if (err.data?.code === 'UNAUTHENTICATED') resolve('handshake guard on (websocket transport works)');
          else reject(new Error(`unexpected error: ${err.message}`));
        });
      }),
    );
  }

  for (const { name, ok, detail } of results) {
    console.log(`${ok ? '  ok  ' : '  FAIL'}  ${name}  (${detail})`);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `[smoke] ${failed} check(s) failed` : '[smoke] all checks passed');
  process.exitCode = failed ? 1 : 0;
}

main();
