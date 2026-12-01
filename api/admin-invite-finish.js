const { ADMIN_EMAIL, respond, allowedOrigin, config, setSessionCookies } = require('../lib/admin-auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const settings = config();
  if (!settings) return respond(res, 503, { error: 'A autenticação ainda não está configurada.' });
  const { accessToken, refreshToken, newPassword } = req.body || {};
  if (typeof accessToken !== 'string' || !accessToken || typeof refreshToken !== 'string' || !refreshToken) return respond(res, 401, { error: 'O convite expirou ou não é válido. Peça um novo pelo Supabase.' });
  if (typeof newPassword !== 'string' || newPassword.length < 12) return respond(res, 400, { error: 'Escolha uma senha com pelo menos 12 caracteres.' });

  try {
    const userResponse = await fetch(`${settings.base}/auth/v1/user`, {
      headers: { apikey: settings.key, Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }
    });
    if (!userResponse.ok) return respond(res, 401, { error: 'O convite expirou ou não é válido. Peça um novo pelo Supabase.' });
    const user = await userResponse.json();
    if ((user.email || '').trim().toLowerCase() !== ADMIN_EMAIL) return respond(res, 403, { error: 'Este convite não pertence ao administrador autorizado.' });

    const updateResponse = await fetch(`${settings.base}/auth/v1/user`, {
      method: 'PUT',
      headers: { apikey: settings.key, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ password: newPassword })
    });
    if (!updateResponse.ok) return respond(res, 400, { error: 'Não foi possível definir a senha. Tente uma senha mais longa e exclusiva.' });
    setSessionCookies(res, { access_token: accessToken, refresh_token: refreshToken, expires_in: 3600 });
    return respond(res, 200, { ok: true });
  } catch {
    return respond(res, 502, { error: 'Não foi possível concluir a ativação agora.' });
  }
};

