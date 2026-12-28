// AiSensy sends WhatsApp messages here; they go on to Connect byte for byte, with the signature that Connect checks.
// Nothing is read or kept. If Connect does not take a delivery, AiSensy is told so and sends it again.
import { HttpError } from './http.js';
import { connectUrl } from './connect.js';

const SIGNATURES = ['x-aisensy-signature', 'x-hub-signature-256'];

async function forward(req) {
  const headers = { 'content-type': req.headers.get('content-type') || 'application/json' };
  for (const h of SIGNATURES) if (req.headers.get(h)) headers[h] = req.headers.get(h);
  if (Object.keys(headers).length === 1) throw new HttpError(401, 'Not signed.');
  if (Number(req.headers.get('content-length') || 0) > 1_000_000) throw new HttpError(413, 'This request is too large.');
  const body = await req.arrayBuffer();
  let status;
  // AiSensy gives up after 5 seconds; Connect answers within 2.
  try { status = (await fetch(`${connectUrl()}/webhook/whatsapp`, { method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(4500) })).status; } catch (e) {
    console.error('[florem whatsapp]', e.name);
    throw new HttpError(502, 'Not delivered. Send it again.');
  }
  if (status === 401) throw new HttpError(401, 'Bad signature.');
  if (status < 200 || status > 299) throw new HttpError(502, 'Not delivered. Send it again.');
  return new Response(null, { status: 200 });
}

// noSchema: a woman's message must get through even while this site's database is away.
export const WEBHOOK_ROUTES = [['POST', /^webhook\/whatsapp$/, forward, { noSchema: true }]];
