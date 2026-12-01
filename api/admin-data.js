const { respond, allowedOrigin, requireAdmin } = require('../lib/admin-auth');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  if (req.method !== 'GET') return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const auth = await requireAdmin(req, res);
  if (!auth) return res.headersSent ? undefined : respond(res, 401, { error: 'Faça login para acessar os diagnósticos.' });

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

