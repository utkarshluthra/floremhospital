// The only Vercel function. vercel.json rewrites /api/*, /blog/* and
// /sitemap.xml here, passing the original path as ?__path=.
//
// The route code is loaded on first request inside try/catch, so if a
// dependency ever fails to load, the API answers with a readable error
// (visible at /api/health and in Vercel's logs) instead of crashing.
let routes = null;

export async function handle(request) {
  try {
    routes ??= await import('../lib/routes.js');
  } catch (err) {
    routes = null;
    console.error('[florem api] failed to load', err);
    return new Response(JSON.stringify({
      ok: false,
      error: 'The server code failed to start.',
      detail: String(err?.message || err),
      node: process.version,
      hint: 'Check that Settings > Build and Deployment > Node.js Version is 22.x, then redeploy.',
    }), { status: 500, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
  return routes.handle(request);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
