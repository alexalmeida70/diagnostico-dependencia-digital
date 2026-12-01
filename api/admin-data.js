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


module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  if (!['GET', 'POST'].includes(req.method)) return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const auth = await requireAdmin(req, res);
  if (!auth) return res.headersSent ? undefined : respond(res, 401, { error: 'Faça login para acessar os diagnósticos.' });

  if (req.method === 'POST') {
    const body = typeof req.body === 'object' && req.body ? req.body : {};
    if (body.action === 'resend_diagnostics') return resendDiagnostics(body, auth, res);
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

