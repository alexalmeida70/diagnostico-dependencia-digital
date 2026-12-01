const { ADMIN_EMAIL, respond, allowedOrigin, setSessionCookies, config } = require('../lib/admin-auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const settings = config();
  if (!settings) return respond(res, 503, { error: 'A autenticação ainda não está configurada.' });

  const { email, password } = req.body || {};
  if (typeof email !== 'string' || email.trim().toLowerCase() !== ADMIN_EMAIL || typeof password !== 'string') {
    return respond(res, 401, { error: 'E-mail ou senha inválidos.' });
  }
  if (password.length < 12) return respond(res, 400, { error: 'Use uma senha forte com pelo menos 12 caracteres.' });

  try {
    const response = await fetch(`${settings.base}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: settings.key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password })
    });
    const session = await response.json().catch(() => ({}));
    if (!response.ok || !session.access_token || !session.refresh_token || (session.user?.email || '').toLowerCase() !== ADMIN_EMAIL) {
      return respond(res, 401, { error: 'E-mail ou senha inválidos. Se ainda não criou o acesso, envie um convite pelo Supabase Auth.' });
    }
    setSessionCookies(res, session);
    return respond(res, 200, { ok: true, email: ADMIN_EMAIL });
  } catch {
    return respond(res, 502, { error: 'Não foi possível conectar ao serviço de autenticação.' });
  }
};

