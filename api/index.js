// Vercel entry point: every /api/* (and /.well-known/*) request runs the Express app.
// Static files in public/ are served by Vercel's CDN.
//
// The app is loaded lazily inside a try/catch, so if anything fails while starting up, the
// response says exactly what failed (on screen and at /api/health) instead of Vercel's bare
// "500 FUNCTION_INVOCATION_FAILED".
let appPromise = null;

export default async function handler(req, res) {
  let app;
  try {
    app = (await (appPromise ??= import('../server.js'))).default;
  } catch (err) {
    appPromise = null;
    console.error('Astaara failed to load:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      ok: false,
      error: `Astaara failed to start: ${err?.message || err}`,
      where: String(err?.stack || '').split('\n').slice(1, 4).map((l) => l.trim()),
    }));
    return;
  }
  return app(req, res);
}
