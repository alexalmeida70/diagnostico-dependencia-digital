const DEFAULT_BOOKING_URL = 'https://maquinaderesultados.com.br/agendamento/';
const DEFAULT_LOGO_URL = 'https://diagnostico-dependencia-digital.maquinaderesultados.com.br/assets/grupo-mr-logotipo-a2-paleta-site-fundo-escuro.png';
const DEFAULT_FOOTER_NOTICE = 'Este diagnóstico é educativo e não substitui uma auditoria técnica. O link é privado; compartilhe somente com quem deve ver as respostas.';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function httpsUrl(value, label) {
  let url;
  try { url = new URL(String(value || '')); } catch { throw new Error('Informe uma URL válida para ' + label + '.'); }
  if (url.protocol !== 'https:') throw new Error('A URL de ' + label + ' deve usar HTTPS.');
  return url.href;
}

function renderGroupMrTransactionalEmail(options = {}) {
  const {
    preheader = '',
    recipientName = '',
    eyebrow = 'MÁQUINA DE RESULTADOS',
    title,
    accentText = '',
    badge = '',
    paragraphs = [],
    primaryAction,
    booking = null,
    signatureClosing = 'Um abraço,',
    signatureName = 'Alex Almeida',
    signatureRole = 'Presidente do Grupo MR | Máquina de Resultados',
    footerNotice = DEFAULT_FOOTER_NOTICE,
    logoUrl = DEFAULT_LOGO_URL
  } = options;

  if (!title || !primaryAction?.label || !primaryAction?.url) {
    throw new Error('O modelo exige título e uma ação principal com texto e URL.');
  }

  const safeLogoUrl = escapeHtml(httpsUrl(logoUrl, 'logo'));
  const safePrimaryUrl = escapeHtml(httpsUrl(primaryAction.url, 'ação principal'));
  const safeBookingUrl = booking?.url ? escapeHtml(httpsUrl(booking.url, 'agendamento')) : '';
  const name = recipientName ? 'Olá, ' + escapeHtml(recipientName) + '.' : 'Olá.';
  const headingAccent = accentText ? '<br><span style="color:#bd8e40">' + escapeHtml(accentText) + '</span>' : '';
  const badgeHtml = badge ? '<p style="margin:16px 0 7px"><span style="display:inline-block;padding:7px 11px;border:1px solid #c89d4f62;border-radius:999px;background:#f7f0e2;color:#765a2e;font-size:11px;font-weight:700">' + escapeHtml(badge) + '</span></p>' : '';
  const body = (Array.isArray(paragraphs) ? paragraphs : []).map(String).filter(Boolean);
  const bodyHtml = body.map(paragraph => '<p style="margin:8px 0 19px;color:#5c5953;font-size:14px;line-height:1.65">' + escapeHtml(paragraph) + '</p>').join('');
  const bookingHtml = booking && safeBookingUrl
    ? '<tr><td style="padding:20px 0 0;border-top:1px solid #e8e2d7"><p style="margin:0 0 4px;color:#27251f;font-size:14px;font-weight:700">' +
      escapeHtml(booking.title || 'Quer conversar sobre os próximos passos?') +
      '</p>' + (booking.description ? '<p style="margin:0 0 8px;color:#6b675f;font-size:12px;line-height:1.55">' + escapeHtml(booking.description) + '</p>' : '') +
      '<a href="' + safeBookingUrl + '" style="color:#8a682f;font-size:12px;font-weight:700;text-decoration:underline;text-decoration-color:#c89d4f88;text-underline-offset:3px">' +
      escapeHtml(booking.label || 'Agendar uma conversa') + ' &rarr;</a></td></tr>'
    : '';
  const greetingText = recipientName ? 'Olá, ' + recipientName + '.' : 'Olá.';
  const titleText = accentText ? title + ' ' + accentText : title;
  const bookingText = booking && safeBookingUrl
    ? (booking.title || 'Quer conversar sobre os próximos passos?') + '\n' + (booking.description || '') + '\n' + (booking.label || 'Agendar uma conversa') + ': ' + booking.url
    : '';
  const text = [
    greetingText, titleText, badge, ...body,
    primaryAction.label + ': ' + primaryAction.url,
    bookingText,
    signatureClosing + '\n' + signatureName + '\n' + signatureRole,
    footerNotice
  ].filter(Boolean).join('\n\n');

  const html = [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">',
    '<style>@media only screen and (max-width:600px){.email-shell{width:100%!important}.email-gutter{padding-left:22px!important;padding-right:22px!important}.primary-action{display:block!important;width:100%!important;box-sizing:border-box!important;text-align:center!important}.brand-logo{width:190px!important;height:auto!important}}</style></head>',
    '<body style="margin:0;padding:0;background:#f4efe6;color:#22211f;font-family:Arial,Helvetica,sans-serif">',
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">' + escapeHtml(preheader) + '</div>',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4efe6"><tr><td align="center" style="padding:24px 12px">',
    '<table role="presentation" class="email-shell" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:680px;border-collapse:separate;border-spacing:0;background:#fffefa;border:1px solid #e8e2d7;border-radius:14px;overflow:hidden">',
    '<tr><td class="email-gutter" style="padding:26px 36px 23px;background-color:#0f0e0c;background-image:radial-gradient(ellipse at 88% 0%,#c89d4f35,transparent 42%),linear-gradient(135deg,#171613,#0f0e0c)">',
    '<img class="brand-logo" src="' + safeLogoUrl + '" alt="Grupo MR" width="218" style="display:block;width:218px;height:auto;border:0">',
    '<p style="margin:16px 0 0;color:#dfbd79;font-size:9px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">' + escapeHtml(eyebrow) + '</p></td></tr>',
    '<tr><td class="email-gutter" style="padding:34px 38px 32px;background:#fffefa"><p style="margin:0 0 18px;color:#383631;font-size:15px">' + name + '</p>',
    '<h1 style="margin:0;color:#171613;font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:1.17;letter-spacing:-.035em;font-weight:700">' + escapeHtml(title) + headingAccent + '</h1>',
    badgeHtml, bodyHtml,
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 0"><tr><td align="left"><a class="primary-action" href="' + safePrimaryUrl + '" style="display:inline-block;padding:15px 25px;border:1px solid #d2ad68;border-radius:999px;background:#c89d4f;background-image:linear-gradient(135deg,#dfbd79,#c89d4f 58%,#b78338);box-shadow:0 6px 18px #c89d4f30;color:#17130d;text-decoration:none;font-size:14px;font-weight:700">' + escapeHtml(primaryAction.label) + ' &nbsp;&rarr;</a></td></tr></table>',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:26px 0 0;border-collapse:collapse">' + bookingHtml + '</table>',
    '<p style="margin:26px 0 0;color:#4c4943;font-size:13px;line-height:1.65">' + escapeHtml(signatureClosing) + '<br><strong style="color:#201e1a;font-size:14px">' + escapeHtml(signatureName) + '</strong><br><span style="color:#777168;font-size:11px">' + escapeHtml(signatureRole) + '</span></p></td></tr>',
    '<tr><td class="email-gutter" style="padding:18px 36px;background:#0f0e0c;color:#fff;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.55">' + escapeHtml(footerNotice) + '</td></tr>',
    '</table></td></tr></table></body></html>'
  ].join('');
  return { html, text };
}

module.exports = { renderGroupMrTransactionalEmail, DEFAULT_BOOKING_URL, DEFAULT_LOGO_URL, DEFAULT_FOOTER_NOTICE };
