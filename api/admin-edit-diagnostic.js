const { respond, allowedOrigin, requireAdmin } = require('../lib/admin-auth');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const PHONE = /^\+[1-9]\d{7,14}$/;

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  if (req.method !== 'POST') return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const auth = await requireAdmin(req, res);
  if (!auth) return res.headersSent ? undefined : respond(res, 401, { error: 'Faça login para acessar os diagnósticos.' });

  const body = typeof req.body === 'object' && req.body ? req.body : {};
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

  const url = new URL('/rest/v1/digital_dependence_diagnostics', auth.base);
  url.searchParams.set('id', `eq.${id}`);
  try {
    const response = await fetch(url, {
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
    if (!response.ok) {
      console.error('Diagnostic contact update failed:', response.status);
      return respond(res, 502, { error: 'Não foi possível salvar as alterações.' });
    }
    const rows = await response.json().catch(() => []);
    if (!Array.isArray(rows) || rows.length !== 1) return respond(res, 404, { error: 'O diagnóstico não foi encontrado.' });
    return respond(res, 200, { ok: true, crm_sync_status: rows[0].crm_sync_status });
  } catch {
    return respond(res, 502, { error: 'Não foi possível conectar ao banco de dados.' });
  }
};
