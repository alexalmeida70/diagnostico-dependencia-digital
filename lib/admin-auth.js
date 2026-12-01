const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'maquinaderesultados@proton.me').trim().toLowerCase();
const ACCESS_COOKIE = '__Host-mr_admin_access';
const REFRESH_COOKIE = '__Host-mr_admin_refresh';
const REFRESH_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

function respond(res, status, body) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('Referrer-Policy', 'no-referrer');
  return res.status(status).json(body);
}

function allowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const expected = (process.env.PUBLIC_ORIGIN || '').replace(/\/$/, '');
  return Boolean(expected && origin === expected);
}

function cookies(req) {
  return String(req.headers.cookie || '').split(';').reduce((result, item) => {
    const separator = item.indexOf('=');
    if (separator > 0) {
      const key = item.slice(0, separator).trim();
      const rawValue = item.slice(separator + 1).trim();
      try { result[key] = decodeURIComponent(rawValue); } catch { result[key] = ''; }
    }
    return result;
  }, {});
}

function setSessionCookies(res, session) {
  const accessAge = Math.max(60, Math.min(Number(session.expires_in) || 3600, 3600));
  const refreshAge = REFRESH_COOKIE_MAX_AGE;
  res.setHeader('Set-Cookie', [
    `${ACCESS_COOKIE}=${encodeURIComponent(session.access_token)}; Path=/; Max-Age=${accessAge}; HttpOnly; Secure; SameSite=Strict`,
    `${REFRESH_COOKIE}=${encodeURIComponent(session.refresh_token)}; Path=/; Max-Age=${refreshAge}; HttpOnly; Secure; SameSite=Strict`
  ]);
}

function clearSessionCookies(res) {
  res.setHeader('Set-Cookie', [
    `${ACCESS_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`,
    `${REFRESH_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`
  ]);
}

function config() {
  const base = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY;
  return base && key ? { base, key } : null;
}

async function authUser(base, key, accessToken) {
  const response = await fetch(`${base}/auth/v1/user`, {
    headers: { apikey: key, Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }
  });
  if (response.status === 401) return { expired: true };
  if (!response.ok) throw new Error('Auth verification unavailable');
  const user = await response.json();
  if ((user.email || '').trim().toLowerCase() !== ADMIN_EMAIL) return { forbidden: true };
  return { user };
}

async function requireAdmin(req, res) {
  const settings = config();
  if (!settings) {
    respond(res, 503, { error: 'A autenticação do painel ainda não está configurada.' });
    return null;
  }
  const jar = cookies(req);
  let accessToken = jar[ACCESS_COOKIE];
  let sessionRefreshed = false;
  if (!accessToken) return null;
  try {
    let verified = await authUser(settings.base, settings.key, accessToken);
    if (verified.expired && jar[REFRESH_COOKIE]) {
      const refreshResponse = await fetch(`${settings.base}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { apikey: settings.key, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refresh_token: jar[REFRESH_COOKIE] })
      });
      if (!refreshResponse.ok) return null;
      const session = await refreshResponse.json();
      if (!session.access_token || !session.refresh_token) return null;
      setSessionCookies(res, session);
      sessionRefreshed = true;
      accessToken = session.access_token;
      verified = await authUser(settings.base, settings.key, accessToken);
    }
    if (!verified.user) return null;
    if (!sessionRefreshed && jar[REFRESH_COOKIE]) {
      res.setHeader('Set-Cookie', `${REFRESH_COOKIE}=${encodeURIComponent(jar[REFRESH_COOKIE])}; Path=/; Max-Age=${REFRESH_COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Strict`);
    }
    return { ...settings, user: verified.user, accessToken };
  } catch {
    respond(res, 502, { error: 'Não foi possível verificar o acesso agora.' });
    return null;
  }
}

module.exports = { ADMIN_EMAIL, respond, allowedOrigin, cookies, setSessionCookies, clearSessionCookies, config, requireAdmin };

