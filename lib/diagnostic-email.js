const crypto = require('node:crypto');
const { renderGroupMrTransactionalEmail } = require('../email-templates/group-mr-transactional/renderer');

function createReportToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashReportToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function buildReportUrl(id, token) {
  const origin = String(process.env.PUBLIC_ORIGIN || '').replace(/\/$/, '');
  if (!origin) throw new Error('A URL pública do diagnóstico não está configurada.');
  return origin + '/dashboard.html#id=' + encodeURIComponent(id) + '&t=' + encodeURIComponent(token);
}

function buildDiagnosticEmail(row, reportUrl) {
  const score = Number(row.score) || 0;
  return renderGroupMrTransactionalEmail({
    preheader: 'Seu índice de autonomia digital: ' + score + '/100.',
    recipientName: row.name || '',
    eyebrow: 'DIAGNÓSTICO DE AUTONOMIA DIGITAL',
    title: 'Seu índice de autonomia digital:',
    accentText: score + '/100',
    badge: row.score_band || 'Resultado do diagnóstico',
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
}

async function sendDiagnosticEmail(row, reportUrl) {
  const required = ['POSTMARK_SERVER_TOKEN', 'POSTMARK_FROM', 'OWNER_EMAIL'];
  if (required.some(key => !process.env[key])) throw new Error('O envio transacional ainda não está configurado.');
  const { html, text } = buildDiagnosticEmail(row, reportUrl);
  return fetch('https://api.postmarkapp.com/email', {
    method: 'POST',
    headers: {
      'X-Postmark-Server-Token': process.env.POSTMARK_SERVER_TOKEN,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({
      From: process.env.POSTMARK_FROM,
      To: row.email,
      Cc: process.env.OWNER_EMAIL,
      Subject: 'Seu diagnóstico de dependência digital: ' + (Number(row.score) || 0) + '/100',
      HtmlBody: html,
      TextBody: text,
      MessageStream: 'outbound'
    })
  });
}

module.exports = { createReportToken, hashReportToken, buildReportUrl, buildDiagnosticEmail, sendDiagnosticEmail };
