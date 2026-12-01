const { ADMIN_EMAIL, respond, allowedOrigin, setSessionCookies, requireAdmin } = require('../lib/admin-auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const auth = await requireAdmin(req, res);
  if (!auth) return res.headersSent ? undefined : respond(res, 401, { error: 'Faça login para alterar a senha.' });

  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || !currentPassword || typeof newPassword !== 'string' || newPassword.length < 12) {
    return respond(res, 400, { error: 'A nova senha precisa ter pelo menos 12 caracteres.' });
  }
  if (currentPassword === newPassword) return respond(res, 400, { error: 'Escolha uma senha diferente da atual.' });

  try {
    const verified = await fetch(`${auth.base}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: auth.key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: currentPassword })
    });
    const session = await verified.json().catch(() => ({}));
    if (!verified.ok || !session.access_token || (session.user?.email || '').toLowerCase() !== ADMIN_EMAIL) {
      return respond(res, 401, { error: 'A senha atual não confere.' });
    }

    const updated = await fetch(`${auth.base}/auth/v1/user`, {
      method: 'PUT',
      headers: { apikey: auth.key, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ password: newPassword })
    });
    if (!updated.ok) {
      const detail = await updated.json().catch(() => ({}));
      return respond(res, 400, { error: detail.msg || detail.message || 'Não foi possível atualizar a senha. Use uma senha mais longa e exclusiva.' });
    }
    setSessionCookies(res, session);
    return respond(res, 200, { ok: true });
  } catch {
    return respond(res, 502, { error: 'Não foi possível conectar ao serviço de autenticação.' });
  }
};

