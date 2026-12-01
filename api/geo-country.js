module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const header = req.headers['x-vercel-ip-country'];
  const country = typeof header === 'string' && /^[A-Z]{2}$/.test(header) ? header.toLowerCase() : 'br';
  return res.status(200).json({ country });
};
