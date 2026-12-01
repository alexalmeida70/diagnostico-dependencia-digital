const { createHmac, timingSafeEqual } = require('node:crypto');

const FROM = process.env.POSTMARK_FROM || 'Alex Almeida <alex@maquinaderesultados.com.br>';
const ACTIONS = {
  invite: { subject: 'Seu acesso ao painel de diagnósticos', title: 'Você recebeu um convite', intro: 'Foi criado um acesso para você ao painel de diagnósticos da Máquina de Resultados.', cta: 'Ativar meu acesso' },
  recovery: { subject: 'Redefina sua senha', title: 'Redefinição de senha', intro: 'Recebemos uma solicitação para redefinir a senha da sua conta.', cta: 'Criar nova senha' },
  signup: { subject: 'Confirme seu e-mail', title: 'Confirme seu endereço de e-mail', intro: 'Use o link abaixo para confirmar seu endereço de e-mail.', cta: 'Confirmar e-mail' },
  magiclink: { subject: 'Seu link de acesso', title: 'Acesse sua conta', intro: 'Use o link abaixo para entrar na sua conta.', cta: 'Entrar' },
  email_change: { subject: 'Confirme a alteração de e-mail', title: 'Confirme a alteração', intro: 'Use o link abaixo para confirmar a alteração do seu e-mail.', cta: 'Confirmar alteração' },
  email_change_new: { subject: 'Confirme seu novo e-mail', title: 'Confirme seu novo endereço', intro: 'Use o link abaixo para confirmar seu novo endereço de e-mail.', cta: 'Confirmar novo e-mail' },
  reauthentication: { subject: 'Confirme sua identidade', title: 'Código de verificação', intro: 'Use este código para confirmar sua identidade.' }
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function verifyHook(req, rawBody) {
  const secret = process.env.SUPABASE_AUTH_HOOK_SECRET || '';
  const id = req.headers['webhook-id'];
  const timestamp = req.headers['webhook-timestamp'];
  const signatures = String(req.headers['webhook-signature'] || '').split(' ');
  if (!secret.startsWith('v1,whsec_') || !id || !timestamp || !signatures.length) return false;
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || Math.abs(Date.now() / 1000 - seconds) > 300) return false;
  const key = Buffer.from(secret.slice('v1,whsec_'.length), 'base64');
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest('base64');
  return signatures.some((signature) => {
    const [version, value] = signature.split(',', 2);
    if (version !== 'v1' || !value) return false;
    const a = Buffer.from(value);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

function confirmationUrl(emailData, tokenHash) {
  const base = process.env.SUPABASE_URL;
  if (!base || !tokenHash) return null;
  const url = new URL('/auth/v1/verify', base);
  url.searchParams.set('token', tokenHash);
  url.searchParams.set('type', emailData.email_action_type);
  if (emailData.redirect_to) url.searchParams.set('redirect_to', emailData.redirect_to);
  return url.toString();
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const rawBody = Buffer.concat(chunks).toString('utf8');
  if (!verifyHook(req, rawBody)) return res.status(401).end();

  const payload = JSON.parse(rawBody);
  const user = payload.user || {};
  const emailData = payload.email_data || {};
  const action = ACTIONS[emailData.email_action_type];
  const serverToken = process.env.POSTMARK_SERVER_TOKEN;
  const to = user.email;
  if (!action || !serverToken || !process.env.SUPABASE_URL || !to) {
    console.error('Auth email hook configuration or payload is incomplete.');
    return res.status(500).end();
  }

  const link = confirmationUrl(emailData, emailData.token_hash);
  const codeOnly = emailData.email_action_type === 'reauthentication';
  if (!codeOnly && !link) return res.status(500).end();
  const safeTitle = escapeHtml(action.title);
  const safeIntro = escapeHtml(action.intro);
  const button = link
    ? `<p style="margin:28px 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#c89d4f;color:#111;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:6px">${escapeHtml(action.cta)}</a></p>`
    : `<p style="font-size:26px;letter-spacing:6px;font-weight:700;color:#c89d4f">${escapeHtml(emailData.token || '')}</p>`;
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4efe6;font-family:Arial,sans-serif;color:#171613"><div style="max-width:560px;margin:32px auto;padding:32px;background:#fff"><p style="color:#a4772c;font-size:12px;letter-spacing:2px;font-weight:700">MÁQUINA DE RESULTADOS</p><h1 style="font-size:25px">${safeTitle}</h1><p style="line-height:1.6">${safeIntro}</p>${button}<p style="font-size:12px;color:#666;line-height:1.6">Se você não solicitou esta mensagem, pode ignorá-la.</p></div></body></html>`;
  const text = `${action.title}\n\n${action.intro}\n\n${link || emailData.token || ''}\n\nSe você não solicitou esta mensagem, pode ignorá-la.`;

  try {
    const postmark = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Postmark-Server-Token': serverToken },
      body: JSON.stringify({ From: FROM, To: to, Subject: action.subject, HtmlBody: html, TextBody: text, MessageStream: 'outbound' })
    });
    if (!postmark.ok) {
      console.error('Postmark rejected an auth email:', postmark.status);
      return res.status(502).end();
    }
    return res.status(200).end();
  } catch {
    console.error('Postmark auth email request failed.');
    return res.status(502).end();
  }
};

module.exports.config = { api: { bodyParser: false } };

