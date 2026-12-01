const { respond, allowedOrigin, cookies, clearSessionCookies, config } = require('../lib/admin-auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const settings = config();
  const jar = cookies(req);
  if (settings && jar['__Host-mr_admin_access']) {
    try {
      await fetch(`${settings.base}/auth/v1/logout?scope=local`, {
        method: 'POST',
        headers: { apikey: settings.key, Authorization: `Bearer ${jar['__Host-mr_admin_access']}`, Accept: 'application/json' }
      });
    } catch { /* Clear the local session even when remote sign-out is unavailable. */ }
  }
  clearSessionCookies(res);
  return respond(res, 200, { ok: true });
};

