const crypto = require('node:crypto');

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });
  const { id, token } = req.body || {};
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id) || typeof token !== 'string' || token.length < 32 || !process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) return res.status(404).json({ error: 'Resultado não encontrado.' });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const url = new URL('/rest/v1/digital_dependence_diagnostics', process.env.SUPABASE_URL);
  url.searchParams.set('select', 'answers,score,score_band,created_at');
  url.searchParams.set('id', `eq.${id}`);
  url.searchParams.set('report_token_hash', `eq.${tokenHash}`);
  url.searchParams.set('limit', '1');
  const secret = process.env.SUPABASE_SECRET_KEY;
  const response = await fetch(url, { headers: { apikey: secret, Authorization: `Bearer ${secret}`, Accept: 'application/json' } });
  if (!response.ok) {
    console.error('Report lookup failed:', response.status);
    return res.status(502).json({ error: 'Não foi possível carregar o resultado.' });
  }
  const rows = await response.json();
  if (!rows.length) return res.status(404).json({ error: 'Resultado não encontrado.' });
  return res.status(200).json(rows[0]);
};

