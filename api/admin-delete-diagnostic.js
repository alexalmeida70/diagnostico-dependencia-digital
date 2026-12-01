const { respond, allowedOrigin, requireAdmin } = require('../lib/admin-auth');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  if (req.method !== 'POST') return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const auth = await requireAdmin(req, res);
  if (!auth) return res.headersSent ? undefined : respond(res, 401, { error: 'Faça login para acessar os diagnósticos.' });

  const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
  if (!UUID.test(id)) return respond(res, 400, { error: 'Selecione um diagnóstico válido.' });

  const url = new URL('/rest/v1/digital_dependence_diagnostics', auth.base);
  url.searchParams.set('id', `eq.${id}`);
  try {
    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        apikey: auth.key,
        Authorization: `Bearer ${auth.key}`,
        Accept: 'application/json',
        Prefer: 'return=representation'
      }
    });
    if (!response.ok) {
      console.error('Diagnostic delete failed:', response.status);
      return respond(res, 502, { error: 'Não foi possível excluir o diagnóstico.' });
    }
    const deleted = await response.json().catch(() => []);
    if (!Array.isArray(deleted) || deleted.length !== 1) return respond(res, 404, { error: 'O diagnóstico não foi encontrado ou já foi excluído.' });
    return respond(res, 200, { ok: true, id });
  } catch {
    return respond(res, 502, { error: 'Não foi possível conectar ao banco de dados.' });
  }
};
