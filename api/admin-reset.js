const { ADMIN_EMAIL, respond, allowedOrigin, config } = require('../lib/admin-auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const settings = config();
  if (!settings || !process.env.PUBLIC_ORIGIN) return respond(res, 503, { error: 'A recuperação de senha ainda não está configurada.' });
  const { email } = req.body || {};
  if (typeof email !== 'string' || !email.trim()) {
    return respond(res, 400, { error: 'Informe o e-mail da conta administrativa.' });
  }
  if (email.trim().toLowerCase() !== ADMIN_EMAIL) {
    return respond(res, 403, { error: 'Este painel só permite recuperar a senha do e-mail administrador autorizado.' });
  }
  try {
    const redirect = 'https://diagnostico-dependencia-digital.maquinaderesultados.com.br/admin.html';
    const response = await fetch(`${settings.base}/auth/v1/recover?redirect_to=${encodeURIComponent(redirect)}`, {
      method: 'POST',
      headers: { apikey: settings.key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL })
    });
    if (!response.ok) {
      console.error('Admin password recovery failed:', response.status);
      return respond(res, 502, { error: 'Não foi possível solicitar o link. Tente novamente mais tarde.' });
    }
    return respond(res, 200, { ok: true, message: 'Se a conta existir, enviaremos as instruções para o e-mail autorizado.' });
  } catch {
    return respond(res, 502, { error: 'Não foi possível conectar ao serviço de autenticação.' });
  }
};

