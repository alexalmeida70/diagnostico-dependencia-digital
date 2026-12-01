const { respond, allowedOrigin, requireAdmin } = require('../lib/admin-auth');
const { createReportToken, hashReportToken, buildReportUrl, sendDiagnosticEmail } = require('../lib/diagnostic-email');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const PHONE = /^\+[1-9]\d{7,14}$/;

async function updateReportTokenHash(auth, id, tokenHash) {
  const url = new URL('/rest/v1/digital_dependence_diagnostics', auth.base);
  url.searchParams.set('id', 'eq.' + id);
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      apikey: auth.key,
      Authorization: 'Bearer ' + auth.key,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({ report_token_hash: tokenHash })
  });
  return response.ok;
}

async function resendDiagnostics(body, auth, res) {
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids)] : [];
  if (!ids.length || ids.length > 25 || ids.some(id => typeof id !== 'string' || !UUID.test(id))) {
    return respond(res, 400, { error: 'Selecione até 25 diagnósticos válidos para reenviar.' });
  }
  const required = ['POSTMARK_SERVER_TOKEN', 'POSTMARK_FROM', 'OWNER_EMAIL', 'PUBLIC_ORIGIN'];
  if (required.some(key => !process.env[key])) return respond(res, 503, { error: 'O envio transacional ainda não está configurado.' });

  const url = new URL('/rest/v1/digital_dependence_diagnostics', auth.base);
  url.searchParams.set('select', 'id,name,email,score,score_band,report_token_hash');
  url.searchParams.set('id', 'in.(' + ids.join(',') + ')');
  try {
    const response = await fetch(url, {
      headers: { apikey: auth.key, Authorization: 'Bearer ' + auth.key, Accept: 'application/json' }
    });
    if (!response.ok) return respond(res, 502, { error: 'Não foi possível carregar os diagnósticos selecionados.' });
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length !== ids.length) return respond(res, 404, { error: 'Um ou mais diagnósticos selecionados não foram encontrados.' });

    const results = [];
    for (const row of rows) {
      const email = String(row.email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) {
        results.push({ id: row.id, status: 'error', message: 'O e-mail salvo no diagnóstico não é válido.' });
        continue;
      }
      const oldHash = row.report_token_hash ?? null;
      let tokenUpdated = false;
      try {
        const token = createReportToken();
        const tokenHash = hashReportToken(token);
        const saved = await updateReportTokenHash(auth, row.id, tokenHash);
        if (!saved) throw new Error('Não foi possível preparar um novo link do dashboard.');
        tokenUpdated = true;
        row.email = email;
        const delivery = await sendDiagnosticEmail(row, buildReportUrl(row.id, token));
        if (!delivery.ok) throw new Error('O Postmark não aceitou o e-mail.');
        results.push({ id: row.id, status: 'sent' });
      } catch (error) {
        let restored = !tokenUpdated;
        if (tokenUpdated) {
          try { restored = await updateReportTokenHash(auth, row.id, oldHash); } catch { restored = false; }
        }
        results.push({
          id: row.id,
          status: 'error',
          message: restored ? (error.message || 'O e-mail não foi enviado; o link anterior foi mantido.') : 'O e-mail não foi enviado e não foi possível restaurar o link anterior.'
        });
      }
    }
    return respond(res, 200, { ok: results.every(result => result.status === 'sent'), results });
  } catch {
    return respond(res, 502, { error: 'Não foi possível conectar ao banco ou ao serviço de e-mail.' });
  }
}



const SETTINGS_TABLE = 'digital_dependence_site_settings';
const DEFAULT_SETTINGS = { site_name: 'Diagnóstico de Dependência Digital', seo_title: 'Diagnóstico de Dependência Digital | Máquina de Resultados', seo_description: 'Responda a oito perguntas sobre a presença digital da sua empresa e veja seu resultado.', gtm_id: '', ga4_id: '', meta_pixel_id: '', clarity_id: '' };
async function getSeoSettings(auth) {
  const url = new URL('/rest/v1/' + SETTINGS_TABLE, auth.base);
  url.searchParams.set('id', 'eq.1'); url.searchParams.set('select', '*');
  const response = await fetch(url, { headers: { apikey: auth.key, Authorization: 'Bearer ' + auth.key, Accept: 'application/json' } });
  if (!response.ok) throw new Error('SEO settings query failed');
  const rows = await response.json();
  return Array.isArray(rows) && rows[0] ? rows[0] : { ...DEFAULT_SETTINGS, id: 1, og_image_data: null, og_image_mime: null };
}
function validSeoSettings(body) {
  const values = {
    site_name: typeof body.site_name === 'string' ? body.site_name.trim() : '',
    seo_title: typeof body.seo_title === 'string' ? body.seo_title.trim() : '',
    seo_description: typeof body.seo_description === 'string' ? body.seo_description.trim() : '',
    gtm_id: typeof body.gtm_id === 'string' ? body.gtm_id.trim().toUpperCase() : '',
    ga4_id: typeof body.ga4_id === 'string' ? body.ga4_id.trim().toUpperCase() : '',
    meta_pixel_id: typeof body.meta_pixel_id === 'string' ? body.meta_pixel_id.trim() : '',
    clarity_id: typeof body.clarity_id === 'string' ? body.clarity_id.trim() : ''
  };
  if (!values.site_name || values.site_name.length > 120 || !values.seo_title || values.seo_title.length > 180 || !values.seo_description || values.seo_description.length > 320) return { error: 'Preencha o nome, o título e a descrição dentro dos limites.' };
  if (values.gtm_id && !/^GTM-[A-Z0-9]{4,16}$/.test(values.gtm_id)) return { error: 'Confira o ID do Google Tag Manager. Use o formato GTM-XXXXXXX.' };
  if (values.ga4_id && !/^G-[A-Z0-9]{4,16}$/.test(values.ga4_id)) return { error: 'Confira o ID do Google Analytics 4. Use o formato G-XXXXXXXXXX.' };
  if (values.meta_pixel_id && !/^\d{5,20}$/.test(values.meta_pixel_id)) return { error: 'O ID do Meta Pixel deve conter apenas números.' };
  if (values.clarity_id && !/^[a-z0-9]{5,20}$/i.test(values.clarity_id)) return { error: 'Confira o ID do Microsoft Clarity.' };
  return { values };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');

  if (req.method === 'GET' && req.query?.asset === 'og-image') {
    const base = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SECRET_KEY;
    if (!base || !key) return res.status(404).end();
    try {
      const url = new URL('/rest/v1/' + SETTINGS_TABLE, base); url.searchParams.set('id', 'eq.1'); url.searchParams.set('select', 'og_image_data,og_image_mime');
      const response = await fetch(url, { headers: { apikey: key, Authorization: 'Bearer ' + key, Accept: 'application/json' } });
      const rows = response.ok ? await response.json() : [];
      const item = rows[0];
      if (!item?.og_image_data || !['image/webp','image/jpeg','image/png'].includes(item.og_image_mime)) return res.status(404).end();
      const image = Buffer.from(item.og_image_data, 'base64');
      res.setHeader('Content-Type', item.og_image_mime); res.setHeader('Content-Length', String(image.length)); res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60'); res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).send(image);
    } catch { return res.status(502).end(); }
  }

  if (!['GET', 'POST'].includes(req.method)) return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const auth = await requireAdmin(req, res);
  if (!auth) return res.headersSent ? undefined : respond(res, 401, { error: 'Faça login para acessar os diagnósticos.' });

  if (req.method === 'GET' && req.query?.seo_settings === '1') { try { const data = await getSeoSettings(auth); const { og_image_data, ...safe } = data; return respond(res, 200, { ...safe, has_og_image: Boolean(og_image_data) }); } catch { return respond(res, 502, { error: 'Não foi possível carregar as configurações de SEO.' }); } }

  if (req.method === 'POST') {
    const body = typeof req.body === 'object' && req.body ? req.body : {};
    if (body.action === 'resend_diagnostics') return resendDiagnostics(body, auth, res);
    if (body.action === 'save_seo_settings') {
      const validated = validSeoSettings(body); if (validated.error) return respond(res, 400, { error: validated.error });
      let imageData = undefined, imageMime = undefined;
      if (Object.hasOwn(body, 'og_image_data')) {
        if (body.og_image_data === '') { imageData = null; imageMime = null; }
        else if (typeof body.og_image_data !== 'string' || body.og_image_data.length > 1900000 || !/^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(body.og_image_data) || !['image/webp','image/jpeg','image/png'].includes(body.og_image_mime)) return respond(res, 400, { error: 'A imagem deve ser WebP, JPEG ou PNG com até 1,4 MB.' });
        else { imageData = body.og_image_data.slice(body.og_image_data.indexOf(',') + 1); imageMime = body.og_image_mime; }
      }
      const row = { id: 1, ...validated.values, updated_at: new Date().toISOString() };
      if (imageData !== undefined) { row.og_image_data = imageData; row.og_image_mime = imageMime; }
      const url = new URL('/rest/v1/' + SETTINGS_TABLE, auth.base); url.searchParams.set('on_conflict', 'id');
      try { const saved = await fetch(url, { method: 'POST', headers: { apikey: auth.key, Authorization: 'Bearer ' + auth.key, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) }); if (!saved.ok) { console.error('SEO settings save failed:', saved.status); return respond(res, 502, { error: 'Não foi possível salvar as configurações.' }); } return respond(res, 200, { ok: true, has_og_image: imageData === undefined ? undefined : Boolean(imageData), updated_at: row.updated_at }); } catch { return respond(res, 502, { error: 'Não foi possível conectar ao banco de dados.' }); }
    }
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.replace(/[\s().-]/g, '') : '';
    const company = typeof body.company === 'string' ? body.company.trim() : '';
    const jobTitle = typeof body.job_title === 'string' ? body.job_title.trim() : '';

    if (!UUID.test(id)) return respond(res, 400, { error: 'Selecione um diagnóstico válido.' });
    if (!name || name.length > 120 || !email || email.length > 254 || !EMAIL.test(email)) return respond(res, 400, { error: 'Confira o nome e informe um e-mail válido.' });
    if (!PHONE.test(phone)) return respond(res, 400, { error: 'Informe o WhatsApp em formato internacional, com DDD e número.' });
    if (!company || company.length > 160 || !jobTitle || jobTitle.length > 120) return respond(res, 400, { error: 'Confira os campos de empresa e cargo.' });

    const editUrl = new URL('/rest/v1/digital_dependence_diagnostics', auth.base);
    editUrl.searchParams.set('id', `eq.${id}`);
    try {
      const update = await fetch(editUrl, {
        method: 'PATCH',
        headers: {
          apikey: auth.key,
          Authorization: `Bearer ${auth.key}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify({
          name, email, phone, company, job_title: jobTitle,
          crm_sync_status: 'pending',
          crm_synced_at: null,
          crm_sync_error: null
        })
      });
      if (!update.ok) {
        console.error('Diagnostic contact update failed:', update.status);
        return respond(res, 502, { error: 'Não foi possível salvar as alterações.' });
      }
      const editedRows = await update.json().catch(() => []);
      if (!Array.isArray(editedRows) || editedRows.length !== 1) return respond(res, 404, { error: 'O diagnóstico não foi encontrado.' });
      return respond(res, 200, { ok: true, crm_sync_status: editedRows[0].crm_sync_status });
    } catch {
      return respond(res, 502, { error: 'Não foi possível conectar ao banco de dados.' });
    }
  }

  if (req.method !== 'GET') return respond(res, 405, { error: 'Método não permitido.' });
  const requestedPage = Number.parseInt(req.query?.page, 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100000) : 1;
  const perPage = 25;
  const search = String(req.query?.q || '').trim().replace(/[^\p{L}\p{N}\s@._+-]/gu, '').slice(0, 80);
  const url = new URL('/rest/v1/digital_dependence_diagnostics', auth.base);
  url.searchParams.set('select', 'id,created_at,name,email,phone,company,job_title,answers,score,score_band,marketing_opt_in,source,crm_sync_status,fluentcrm_contact_id,crm_synced_at,crm_sync_error');
  url.searchParams.set('order', 'created_at.desc');
  url.searchParams.set('limit', String(perPage));
  url.searchParams.set('offset', String((page - 1) * perPage));
  if (search) {
    const safe = search.replace(/([,*()])/g, '');
    url.searchParams.set('or', `(name.ilike.*${safe}*,email.ilike.*${safe}*,company.ilike.*${safe}*)`);
  }

  try {
    const response = await fetch(url, {
      headers: { apikey: auth.key, Authorization: `Bearer ${auth.key}`, Accept: 'application/json', Prefer: 'count=exact' }
    });
    if (!response.ok) {
      console.error('Admin data query failed:', response.status);
      return respond(res, 502, { error: 'Não foi possível carregar os diagnósticos.' });
    }
    const rows = await response.json();
    const range = response.headers.get('content-range') || '';
    const total = Number(range.split('/').pop());
    return respond(res, 200, { rows, page, perPage, total: Number.isFinite(total) ? total : null });
  } catch {
    return respond(res, 502, { error: 'Não foi possível conectar ao banco de dados.' });
  }
};

