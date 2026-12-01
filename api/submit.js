const crypto = require('node:crypto');
const { createReportToken, hashReportToken, buildReportUrl, sendDiagnosticEmail } = require('../lib/diagnostic-email');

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


async function renderLanding(req, res) {
  const origin = (process.env.PUBLIC_ORIGIN || '').replace(/\/$/, '');
  if (!origin) return respond(res, 503, { error: 'Configuração do site indisponível.' });
  const defaults = { site_name: 'Diagnóstico de Dependência Digital', seo_title: 'Diagnóstico de Dependência Digital | Máquina de Resultados', seo_description: 'Responda a oito perguntas sobre a presença digital da sua empresa e veja seu resultado.', gtm_id: '', ga4_id: '', meta_pixel_id: '', clarity_id: '' };
  let settings = { ...defaults };
  try {
    const base = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SECRET_KEY;
    if (base && key) {
      const url = new URL('/rest/v1/digital_dependence_site_settings', base); url.searchParams.set('id','eq.1'); url.searchParams.set('select','site_name,seo_title,seo_description,og_image_mime,gtm_id,ga4_id,meta_pixel_id,clarity_id');
      const response = await fetch(url,{headers:{apikey:key,Authorization:'Bearer '+key,Accept:'application/json'}});
      if (response.ok) { const rows=await response.json(); if(rows[0]) settings={...defaults,...rows[0]}; }
    }
  } catch { /* Keep the published defaults available during a settings outage. */ }
  const templateResponse = await fetch(origin + '/landing.template.html', { headers: { Accept: 'text/html' }, cache: 'no-store' });
  if (!templateResponse.ok) return respond(res, 502, { error: 'Não foi possível carregar a página inicial.' });
  let html = await templateResponse.text();
  const esc = value => String(value || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const image = settings.og_image_mime ? origin + '/api/admin-data?asset=og-image' : origin + '/assets/grupo-mr-horizontal-escuro-500.webp';
  html = html.replaceAll('__MR_SITE_NAME__', esc(settings.site_name)).replaceAll('__MR_SEO_TITLE__', esc(settings.seo_title)).replaceAll('__MR_SEO_DESCRIPTION__', esc(settings.seo_description)).replaceAll('__MR_OG_IMAGE__', esc(image));
  const scripts=[];
  if (/^GTM-[A-Z0-9]{4,16}$/.test(settings.gtm_id||'')) scripts.push(`<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f)})(window,document,'script','dataLayer','${settings.gtm_id}');</script>`);
  if (/^G-[A-Z0-9]{4,16}$/.test(settings.ga4_id||'')) scripts.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${settings.ga4_id}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${settings.ga4_id}');</script>`);
  if (/^\d{5,20}$/.test(settings.meta_pixel_id||'')) scripts.push(`<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${settings.meta_pixel_id}');fbq('track','PageView');</script>`);
  if (/^[a-z0-9]{5,20}$/i.test(settings.clarity_id||'')) scripts.push(`<script>(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src='https://www.clarity.ms/tag/'+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)})(window,document,'clarity','script','${settings.clarity_id}');</script>`);
  html = html.replace('<!-- MR_TRACKING_SCRIPTS -->', scripts.join(''));
  res.setHeader('Content-Type','text/html; charset=utf-8'); res.setHeader('Cache-Control','no-store, max-age=0'); res.setHeader('X-Content-Type-Options','nosniff'); return res.status(200).send(html);
}

module.exports = async function handler(req, res) {
  if (req.method === 'GET' && req.query?.view === 'landing') return renderLanding(req, res);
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
  const token = createReportToken();
  const tokenHash = hashReportToken(token);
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


  const reportUrl = buildReportUrl(diagnosticId, token);
  const emailResult = await sendDiagnosticEmail(row, reportUrl);
  if (!emailResult.ok) {
    console.error('Postmark send failed:', emailResult.status);
    return respond(res, 202, { ok: true, dashboardUrl: reportUrl, notice: 'O resultado está salvo, mas o envio de e-mail está temporariamente indisponível. Use o botão para abrir o dashboard.' });
  }
  return respond(res, 200, { ok: true, dashboardUrl: reportUrl });
};

