const {
  respond,
  allowedOrigin,
  requireAdmin
} = require('../lib/admin-auth');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CRM_TAG_IDS = [16, 169]; // Diagnóstico + Diagnóstico Dependência Digital
const CRM_LIST_IDS = [1]; // Newsletter MR

function dbHeaders(auth, extra = {}) {
  return {
    apikey: auth.key,
    Authorization: `Bearer ${auth.key}`,
    Accept: 'application/json',
    ...extra
  };
}

function crmCandidates(data) {
  const rows = data?.subscribers?.data || data?.subscribers || data?.data || [];
  return Array.isArray(rows) ? rows : [];
}

function findExactContact(data, email) {
  return crmCandidates(data).find(contact => String(contact.email || '').trim().toLowerCase() === email) || null;
}

async function lookupContact(base, headers, email) {
  const response = await fetch(`${base}/subscribers?search=${encodeURIComponent(email)}&per_page=20`, { headers });
  if (!response.ok) throw new Error(`Busca no FluentCRM falhou (HTTP ${response.status}).`);
  return findExactContact(await response.json().catch(() => ({})), email);
}

async function lookupContactById(base, headers, contactId) {
  const response = await fetch(`${base}/subscribers/${encodeURIComponent(contactId)}`, { headers });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Busca no FluentCRM falhou (HTTP ${response.status}).`);
  const data = await response.json().catch(() => ({}));
  return data?.subscriber || data?.contact || data?.data?.subscriber || data?.data?.contact || null;
}

async function updateDiagnostic(auth, id, fields) {
  const url = new URL('/rest/v1/digital_dependence_diagnostics', auth.base);
  url.searchParams.set('id', `eq.${id}`);
  const response = await fetch(url, {
    method: 'PATCH',
    headers: dbHeaders(auth, {
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    }),
    body: JSON.stringify(fields)
  });
  if (!response.ok) throw new Error('Não foi possível atualizar o status do diagnóstico.');
}

function crmSyncError(error) {
  const message = String(error?.message || '');
  return message.startsWith('Busca no FluentCRM falhou') || message.startsWith('O FluentCRM recusou')
    ? message.slice(0, 180)
    : 'Não foi possível concluir a sincronização. Tente novamente.';
}

async function syncOne(row, auth, base, crmHeaders) {
  const email = String(row.email || '').trim().toLowerCase();
  const phone = String(row.phone || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('O e-mail do registro precisa ser corrigido antes da sincronização.');
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error('Adicione um WhatsApp válido no formato internacional antes da sincronização.');
  const names = String(row.name || '').trim().split(/\s+/).filter(Boolean);
  const firstName = names.shift() || '';
  const payload = {
    email,
    first_name: firstName,
    last_name: names.join(' '),
    phone,
    custom_values: {
      empresa_nome: String(row.company || '').trim(),
      cargo: String(row.job_title || '').trim()
    }
  };

  const storedContactId = Number(row.fluentcrm_contact_id || 0);
  const existing = Number.isSafeInteger(storedContactId) && storedContactId > 0
    ? (await lookupContactById(base, crmHeaders, storedContactId)) || await lookupContact(base, crmHeaders, email)
    : await lookupContact(base, crmHeaders, email);
  if (!existing) {
    payload.status = row.marketing_opt_in === true ? 'subscribed' : 'transactional';
  } else if (row.marketing_opt_in === true && !['unsubscribed', 'bounced', 'complained', 'spammed'].includes(existing.status)) {
    payload.status = 'subscribed';
  }

  const save = existing
    ? await fetch(`${base}/subscribers/${existing.id}`, { method: 'PUT', headers: crmHeaders, body: JSON.stringify({ subscriber: { ...payload, attach_tags: CRM_TAG_IDS, attach_lists: CRM_LIST_IDS } }) })
    : await fetch(`${base}/subscribers`, { method: 'POST', headers: crmHeaders, body: JSON.stringify({ ...payload, tags: CRM_TAG_IDS, lists: CRM_LIST_IDS }) });

  if (!save.ok) throw new Error(`O FluentCRM recusou a sincronização (HTTP ${save.status}).`);

  const saved = await save.json().catch(() => ({}));
  let contactId = Number(saved?.contact?.id || saved?.subscriber?.id || saved?.data?.subscriber?.id || saved?.data?.contact?.id || saved?.data?.id || saved?.id || existing?.id || 0);
  if (!Number.isSafeInteger(contactId) || contactId <= 0) {
    const confirmed = await lookupContact(base, crmHeaders, email);
    contactId = Number(confirmed?.id || 0);
  }
  if (!Number.isSafeInteger(contactId) || contactId <= 0) throw new Error('O FluentCRM salvou o contato, mas não retornou um identificador.');

  const syncedAt = new Date().toISOString();
  await updateDiagnostic(auth, row.id, {
    crm_sync_status: 'synced',
    fluentcrm_contact_id: contactId,
    crm_synced_at: syncedAt,
    crm_sync_error: null
  });
  return { id: row.id, status: 'synced', contactId, syncedAt };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  if (req.method !== 'POST') return respond(res, 405, { error: 'Método não permitido.' });
  if (!allowedOrigin(req)) return respond(res, 403, { error: 'Origem não permitida.' });
  const auth = await requireAdmin(req, res);
  if (!auth) return res.headersSent ? undefined : respond(res, 401, { error: 'Faça login para acessar os diagnósticos.' });

  const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids)] : [];
  const resyncIds = Array.isArray(req.body?.resyncIds) ? [...new Set(req.body.resyncIds)] : [];
  if (!ids.length || ids.length > 25 || ids.some(id => typeof id !== 'string' || !UUID.test(id)) || resyncIds.some(id => typeof id !== 'string' || !UUID.test(id) || !ids.includes(id))) {
    return respond(res, 400, { error: 'Selecione até 25 diagnósticos válidos para sincronizar.' });
  }

  const required = ['FLUENTCRM_BASE_URL', 'FLUENTCRM_USERNAME', 'FLUENTCRM_APP_PASSWORD'];
  if (required.some(key => !process.env[key])) return respond(res, 503, { error: 'A conexão segura com o FluentCRM ainda não está configurada.' });

  const url = new URL('/rest/v1/digital_dependence_diagnostics', auth.base);
  url.searchParams.set('select', 'id,name,email,phone,company,job_title,marketing_opt_in,crm_sync_status,fluentcrm_contact_id');
  url.searchParams.set('id', `in.(${ids.join(',')})`);

  try {
    const response = await fetch(url, { headers: dbHeaders(auth) });
    if (!response.ok) {
      console.error('Admin CRM sync query failed:', response.status);
      return respond(res, 502, { error: 'Não foi possível consultar os diagnósticos selecionados.' });
    }
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length !== ids.length) return respond(res, 404, { error: 'Um ou mais diagnósticos selecionados não foram encontrados.' });

    const pendingRows = rows.filter(row => row.crm_sync_status !== 'synced' || resyncIds.includes(row.id));
    const emailCounts = new Map();
    for (const row of pendingRows) {
      const email = String(row.email || '').trim().toLowerCase();
      emailCounts.set(email, (emailCounts.get(email) || 0) + 1);
    }
    if ([...emailCounts.values()].some(count => count > 1)) {
      return respond(res, 409, { error: 'Há mais de um diagnóstico selecionado para o mesmo e-mail. Selecione apenas um por endereço para evitar sobrescrever os dados no CRM.' });
    }

    const base = process.env.FLUENTCRM_BASE_URL.replace(/\/$/, '');
    const crmHeaders = {
      Authorization: `Basic ${Buffer.from(`${process.env.FLUENTCRM_USERNAME}:${process.env.FLUENTCRM_APP_PASSWORD}`).toString('base64')}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    };
    const results = [];
    for (const row of rows) {
      if (row.crm_sync_status === 'synced' && !resyncIds.includes(row.id)) {
        results.push({ id: row.id, status: 'already_synced' });
        continue;
      }
      try {
        results.push(await syncOne(row, auth, base, crmHeaders));
      } catch (error) {
        const message = crmSyncError(error);
        try {
          await updateDiagnostic(auth, row.id, { crm_sync_status: 'error', crm_sync_error: message });
        } catch {
          // Keep the original sync failure; a later manual retry remains safe because CRM is searched by exact email.
        }
        results.push({ id: row.id, status: 'error', message });
      }
    }
    return respond(res, 200, { ok: results.every(result => result.status === 'synced' || result.status === 'already_synced'), results });
  } catch {
    return respond(res, 502, { error: 'Não foi possível conectar ao FluentCRM.' });
  }
};
