const crypto = require('node:crypto');
const { renderGroupMrTransactionalEmail } = require('../email-templates/group-mr-transactional/renderer');

const answerValues = { yes: 2, partial: 1, no: 0 };


function isValidEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  const at = email.lastIndexOf('@');
  if (!email || email.length > 254 || at < 1 || at > 64) return false;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..') || domain.length > 253) return false;
  const labels = domain.split('.');
  const localPattern = /^[a-z0-9!#$%&'*+/=?^_.~-]+$/i;
  const labelPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
  return localPattern.test(local) && labels.length > 1 && labels.every(label => labelPattern.test(label)) && /^(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/i.test(labels.at(-1));
}

function band(score) {
  if (score < 40) return 'Dependência digital alta';
  if (score < 70) return 'Autonomia em construção';
  return 'Boa autonomia digital';
}

function respond(res, status, body) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return respond(res, 405, { error: 'Método não permitido.' });
  const origin = req.headers.origin;
  const expectedOrigin = process.env.PUBLIC_ORIGIN;
  const allowedOrigins = [expectedOrigin, process.env.VERCEL_PREVIEW_ORIGIN].filter(Boolean);
  if (origin && allowedOrigins.length && !allowedOrigins.includes(origin)) return respond(res, 403, { error: 'Origem não permitida.' });
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  if (body.website) return respond(res, 200, { ok: true }); // honeypot

  const { name, email, phone, company, role, answers, consent, marketingOptIn } = body;
  if (![name, email, phone, company, role].every(v => typeof v === 'string' && v.trim()) || !isValidEmail(email) || !/^\+[1-9]\d{7,14}$/.test(String(phone || '')) || !Array.isArray(answers) || answers.length !== 8 || !answers.every(a => Object.hasOwn(answerValues, a)) || consent !== true) {
    return respond(res, 400, { error: 'Confira os dados e responda às oito perguntas.' });
  }
  if ([name, email, company, role].some(v => v.length > 254) || String(phone).length > 16) return respond(res, 400, { error: 'Um ou mais campos excedem o tamanho permitido.' });

  const score = Math.round(answers.reduce((total, answer) => total + answerValues[answer] * 6.25, 0));
  const diagnosticId = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const createdAt = new Date().toISOString();
  const row = {
    id: diagnosticId, name: name.trim(), email: email.trim().toLowerCase(), phone: String(phone), company: company.trim(),
    job_title: role.trim(), answers, score, score_band: band(score), report_token_hash: tokenHash,
    consent_at: createdAt, marketing_opt_in: marketingOptIn === true,
    marketing_consent_at: marketingOptIn === true ? createdAt : null,
    source: 'LP Diagnóstico Dependência Digital'
  };
  const required = ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'POSTMARK_SERVER_TOKEN', 'POSTMARK_FROM', 'OWNER_EMAIL', 'PUBLIC_ORIGIN'];
  if (required.some(key => !process.env[key])) return respond(res, 503, { error: 'A integração ainda está sendo configurada. Tente novamente em instantes.' });

  const supabaseHeaders = { apikey: process.env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${process.env.SUPABASE_SECRET_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
  const supa = await fetch(`${process.env.SUPABASE_URL}/rest/v1/digital_dependence_diagnostics`, { method: 'POST', headers: supabaseHeaders, body: JSON.stringify(row) });
  if (!supa.ok) {
    console.error('Diagnostic persistence failed:', supa.status);
    return respond(res, 502, { error: 'Não foi possível salvar o diagnóstico. Tente novamente.' });
  }


  const reportUrl = `${process.env.PUBLIC_ORIGIN.replace(/\/$/, '')}/dashboard.html#id=${encodeURIComponent(diagnosticId)}&t=${encodeURIComponent(token)}`;
  const { html, text } = renderGroupMrTransactionalEmail({
    preheader: `Seu índice de autonomia digital: ${score}/100.`,
    recipientName: row.name,
    eyebrow: 'DIAGNÓSTICO DE AUTONOMIA DIGITAL',
    title: 'Seu índice de autonomia digital:',
    accentText: `${score}/100`,
    badge: band(score),
    paragraphs: [
      'Quanto menor o índice, maior a dependência de plataformas e terceiros.',
      'No dashboard, você pode consultar o resultado completo e os próximos pontos de atenção.'
    ],
    primaryAction: { label: 'Abrir meu dashboard', url: reportUrl },
    booking: {
      title: 'Quer conversar sobre os próximos passos?',
      description: 'Se fizer sentido, podemos conversar sobre as oportunidades do diagnóstico e como avançar.',
      label: 'Agendar um bate-papo sem compromisso com Alex Almeida',
      url: 'https://maquinaderesultados.com.br/agendamento/'
    },
    footerNotice: 'Este diagnóstico é educativo e não substitui uma auditoria técnica. O link é privado; compartilhe somente com quem deve ver as respostas.',
    signatureClosing: 'Um abraço,',
    signatureName: 'Alex Almeida',
    signatureRole: 'Presidente do Grupo MR | Máquina de Resultados'
  });

  const emailResult = await fetch('https://api.postmarkapp.com/email', {
    method: 'POST', headers: { 'X-Postmark-Server-Token': process.env.POSTMARK_SERVER_TOKEN, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ From: process.env.POSTMARK_FROM, To: row.email, Cc: process.env.OWNER_EMAIL, Subject: `Seu diagnóstico de dependência digital: ${score}/100`, HtmlBody: html, TextBody: text, MessageStream: 'outbound' })
  });
  if (!emailResult.ok) {
    console.error('Postmark send failed:', emailResult.status);
    return respond(res, 202, { ok: true, dashboardUrl: reportUrl, notice: 'O resultado está salvo, mas o envio de e-mail está temporariamente indisponível. Use o botão para abrir o dashboard.' });
  }
  return respond(res, 200, { ok: true, dashboardUrl: reportUrl });
};

