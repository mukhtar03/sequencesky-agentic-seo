import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSequenceSkyServer } from '../src/index';
import { validateSafePublicUrl } from '../src/security/ssrf';
import { encryptSecret, decryptSecret, redactSecret } from '../src/security/encryption';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';

describe('Backend security primitives', () => {
  it('blocks SSRF targets: localhost, private IPv4/IPv6, cloud metadata, non-http schemes', () => {
    expect(validateSafePublicUrl('http://localhost:3000').ok).toBe(false);
    expect(validateSafePublicUrl('http://127.0.0.1/admin').ok).toBe(false);
    expect(validateSafePublicUrl('http://169.254.169.254/latest/meta-data/').ok).toBe(false);
    expect(validateSafePublicUrl('http://10.0.0.1/internal').ok).toBe(false);
    expect(validateSafePublicUrl('http://192.168.1.5').ok).toBe(false);
    expect(validateSafePublicUrl('http://[::1]/secret').ok).toBe(false);
    expect(validateSafePublicUrl('file:///etc/passwd').ok).toBe(false);
    expect(validateSafePublicUrl('https://sequencesky.com/').ok).toBe(true);
  });

  it('encrypts, decrypts, and redacts provider secrets with AES-256-GCM', () => {
    const key = 'super-strong-test-master-key-32-chars';
    const raw = 'sk-test-secret-1234567890';
    const enc = encryptSecret(raw, key);
    expect(enc).not.toContain(raw);
    expect(decryptSecret(enc, key)).toBe(raw);
    expect(redactSecret(raw)).not.toContain('secret-12345678');
    expect(() => decryptSecret(enc, 'wrong-key-different-length-1234')).toThrow();
  });
});

describe('Backend API auth, tenant isolation, secrets & webhooks', () => {
  const { server, config } = createSequenceSkyServer({
    sessionSecret: 'test-session-secret-0123456789',
    encryptionKey: 'test-encryption-key-0123456789',
    webhookSecret: 'test-webhook-secret-9876543210',
  });
  let baseUrl = '';
  let tokenA = '';
  let tokenB = '';

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('responds ok on /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { status: string };
    expect(json.status).toBe('ok');
  });

  it('rejects unauthenticated requests to protected routes', async () => {
    const res = await fetch(`${baseUrl}/api/projects`);
    expect(res.status).toBe(401);
  });

  it('registers two separate tenants and strictly isolates data (Tenant A != Tenant B)', async () => {
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'tenant-a@example.com', password: 'Password123!' }),
    });
    expect(regA.status).toBe(201);
    tokenA = ((await regA.json()) as { token: string }).token;

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'tenant-b@example.com', password: 'Password123!' }),
    });
    expect(regB.status).toBe(201);
    tokenB = ((await regB.json()) as { token: string }).token;

    // Tenant A blocks SSRF URL
    const ssrf = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ url: 'http://169.254.169.254/latest/meta-data/', name: 'Evil' }),
    });
    expect(ssrf.status).toBe(400);

    // Tenant A creates real project
    const created = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ url: 'https://tenant-a-site.example/', name: 'Tenant A Site' }),
    });
    expect(created.status).toBe(201);

    // Tenant B sees ZERO projects from Tenant A!
    const listB = await fetch(`${baseUrl}/api/projects`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const listBJson = (await listB.json()) as { projects: unknown[] };
    expect(listBJson.projects.length).toBe(0);
  });

  it('stores encrypted secrets without ever returning plaintext & allows revocation', async () => {
    const rawKey = 'sk-live-secret-should-never-leak-999';
    const save = await fetch(`${baseUrl}/api/integrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ provider: 'openai', apiKey: rawKey }),
    });
    expect(save.status).toBe(201);
    const saveText = await save.text();
    expect(saveText).not.toContain(rawKey);

    const list = await fetch(`${baseUrl}/api/integrations`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const listText = await list.text();
    expect(listText).not.toContain(rawKey);

    const del = await fetch(`${baseUrl}/api/integrations/openai`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(del.status).toBe(200);
    expect(((await del.json()) as { removed: boolean }).removed).toBe(true);
  });

  it('verifies HMAC webhook signatures strictly', async () => {
    const payload = JSON.stringify({ event: 'order.updated', id: 'ord_1' });
    const goodSig = 'sha256=' + crypto.createHmac('sha256', config.webhookSecret).update(payload).digest('hex');

    const bad = await fetch(`${baseUrl}/api/webhooks/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-SequenceSky-Signature': 'sha256=deadbeef' },
      body: payload,
    });
    expect(bad.status).toBe(401);

    const good = await fetch(`${baseUrl}/api/webhooks/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-SequenceSky-Signature': goodSig },
      body: payload,
    });
    expect(good.status).toBe(200);
  });
});
