import { readFile, writeFile } from 'node:fs/promises';

const path = '.env.bachs.local';
const source = await readFile(path, 'utf8');
const values = Object.fromEntries(source.split(/\r?\n/).filter(line => /^[A-Z_]+=/.test(line)).map(line => {
  const position = line.indexOf('=');
  return [line.slice(0, position), line.slice(position + 1)];
}));
if (!values.BACHS_API_KEY?.startsWith('sk_sandbox_')) throw new Error('Configure a Bachs sandbox key in .env.bachs.local first.');
const base = 'https://sandbox-api.bachs.io/v1';
const url = 'https://xknjwjqrhbeeziniyzkl.supabase.co/functions/v1/bachs-webhook';
async function request(path, body) {
  const result = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${values.BACHS_API_KEY}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await result.json();
  if (!result.ok) throw new Error(`Bachs ${result.status}: ${data.detail ?? data.message ?? 'Request failed'}`);
  return data.data ?? data;
}
const listed = await request('/webhooks/endpoints');
const entries = Array.isArray(listed) ? listed : listed.items ?? listed.endpoints ?? [];
let endpoint = entries.find(endpoint => endpoint.url === url);
if (!endpoint) endpoint = await request('/webhooks/endpoints', {
  name: 'Delivery platform sandbox', url, event_source: 'account',
  event_types: ['checkout.completed', 'checkout.expired', 'collection.succeeded', 'collection.failed', 'collection.underpaid', 'refund.created', 'refund.paid', 'refund.failed'],
});
if (!endpoint.endpoint_id) throw new Error('Bachs did not return a webhook endpoint identifier.');
const secret = endpoint.signing_secret ?? (await request(`/webhooks/endpoints/${endpoint.endpoint_id}/secret`)).signing_secret;
if (typeof secret !== 'string' || !secret.startsWith('whsec_')) throw new Error('Webhook signing secret was unavailable.');
values.BACHS_WEBHOOK_SECRET = secret;
values.CUSTOMER_PAYMENT_RETURN_URL = 'https://xknjwjqrhbeeziniyzkl.supabase.co/functions/v1/payment-return';
values.CUSTOMER_PAYMENT_CANCEL_URL = values.CUSTOMER_PAYMENT_RETURN_URL;
await writeFile(path, Object.entries(values).map(([name, value]) => `${name}=${value}`).join('\n') + '\n');
console.log(JSON.stringify({ endpoint_id: endpoint.endpoint_id, url, enabled: endpoint.enabled, secretSavedLocally: true }));
