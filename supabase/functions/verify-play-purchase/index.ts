// Confere uma assinatura da Google Play e libera o acesso da conta.
// Chamada pelo app (usuário logado) logo após a compra e ao abrir o app (renovações).
// Segredo necessário: GOOGLE_SERVICE_ACCOUNT_JSON (conta de serviço com acesso ao app no Play Console).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { PACKAGE_NAME, accountHash, checkRequest, evaluate } from './logic.js';

const ORIGINS = ['https://warm-hummingbird-8988f6.netlify.app', 'https://airsoft.local'];

function cors(origin: string | null) {
  return {
    'Access-Control-Allow-Origin': origin && ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin'
  };
}

function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });
}

function base64url(data: ArrayBuffer | Uint8Array | string) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data as ArrayBuffer);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

let cachedToken: { value: string; until: number } | null = null;

async function googleAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.until > Date.now() + 60_000) return cachedToken.value;
  const raw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON');
  if (!raw) throw new Error('Servidor sem a conta de serviço do Google configurada.');
  const account = JSON.parse(raw);
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(JSON.stringify({
    iss: account.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600
  }));
  const pem = String(account.private_key).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(header + '.' + claims));
  const assertion = header + '.' + claims + '.' + base64url(signature);
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error('Google recusou a conta de serviço: ' + (data.error_description || data.error || response.status));
  cachedToken = { value: data.access_token, until: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return cachedToken.value;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405, origin);
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const authHeader = req.headers.get('Authorization') || '';
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user || user.is_anonymous) return json({ error: 'Entre na sua conta.' }, 401, origin);

    const request = checkRequest(await req.json().catch(() => null));
    if ('error' in request) return json({ error: request.error }, 400, origin);

    const access = await googleAccessToken();
    const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/purchases`;
    const response = await fetch(`${base}/subscriptionsv2/tokens/${encodeURIComponent(request.token)}`, {
      headers: { Authorization: 'Bearer ' + access }
    });
    if (response.status === 404 || response.status === 410) return json({ error: 'Compra não encontrada no Google.' }, 400, origin);
    if (!response.ok) return json({ error: 'Não foi possível conferir a compra no Google (' + response.status + ').' }, 502, origin);
    const result = evaluate(await response.json(), await accountHash(user.id), request.productId);
    if ('error' in result) return json({ error: result.error }, 400, origin);

    let acknowledged = !result.needsAck;
    if (result.needsAck) {
      const ack = await fetch(`${base}/subscriptions/${request.productId}/tokens/${encodeURIComponent(request.token)}:acknowledge`, {
        method: 'POST', headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' }, body: '{}'
      });
      acknowledged = ack.ok;
    }

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data, error } = await admin.rpc('apply_play_purchase', {
      target_user: user.id, token: request.token, product: request.productId, purchase_state: result.state,
      expiry: result.expiry, linked_token: result.linkedToken, is_acknowledged: acknowledged
    });
    if (error) return json({ error: error.message }, 400, origin);
    return json({ ...data, state: result.state }, 200, origin);
  } catch (error) {
    return json({ error: (error as Error).message || 'Erro ao conferir a compra.' }, 500, origin);
  }
});
