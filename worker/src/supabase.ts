import type { WorkerEnv } from './types';

export interface SbResult<T> {
  ok: boolean;
  status: number;
  data: T;
}

const SEO_TABLE_PREFIX = 'seo_';

function mapSeoTablePath(path: string): string {
  const qIdx = path.indexOf('?');
  const table = qIdx === -1 ? path : path.slice(0, qIdx);
  const query = qIdx === -1 ? '' : path.slice(qIdx);
  const mappedTable = table.startsWith(SEO_TABLE_PREFIX) ? table : `${SEO_TABLE_PREFIX}${table}`;
  return `${mappedTable}${query}`;
}

export async function sbFetch<T>(
  env: WorkerEnv,
  path: string,
  options: { method?: string; body?: unknown; prefer?: string } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<SbResult<T>> {
  const base = env.SUPABASE_URL!.replace(/\/$/, '');
  const headers: Record<string, string> = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY!,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY!}`,
    'Content-Type': 'application/json',
  };
  if (options.prefer) headers.Prefer = options.prefer;
  const resp = await fetchImpl(`${base}/rest/v1/${mapSeoTablePath(path)}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await resp.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: resp.ok, status: resp.status, data: data as T };
}
