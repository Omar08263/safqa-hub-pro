// Live Bidirectional Sync Engine — connects Safqa Hub Pro to safqaeg.pages.dev, safqa-api, safqa-admin & safqa-nexus
export const ENDPOINTS = {
  site: 'https://safqaeg.pages.dev',
  hub: 'https://safqa-admin.pages.dev/#/hub',
  api: 'https://safqa-api.safqaeg.workers.dev',
  mcp: 'https://safqa-api.safqaeg.workers.dev/mcp',
  nexusLatest: 'https://raw.githubusercontent.com/Omar08263/safqa-nexus/main/state/latest.json',
};

export async function syncAll({ token = '' } = {}) {
  const [health, meta, nexus] = await Promise.all([
    fetch(`${ENDPOINTS.api}/api/health`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch(`${ENDPOINTS.api}/api/v5/meta`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch(ENDPOINTS.nexusLatest, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);

  let mcpConnected = false;
  if (/^sfq_mcp_[A-Za-z0-9_-]{20,80}$/.test(token.trim())) {
    const r = await fetch(ENDPOINTS.mcp, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token.trim()}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
    }).catch(() => null);
    mcpConnected = Boolean(r?.ok);
  }

  const stores = Array.isArray(meta?.stores) ? meta.stores : [];
  return {
    at: new Date().toISOString(),
    apiOk: Boolean(health?.ok),
    db: health?.db ?? nexus?.site?.db ?? 'unknown',
    products: Number(meta?.products ?? nexus?.site?.products ?? 0),
    offers: Number(meta?.offers ?? nexus?.site?.offers ?? 0),
    activeStores: stores.filter((s) => (s.products || 0) > 0).length || Number(nexus?.site?.storesCount ?? 0),
    totalStores: stores.length || Number(nexus?.site?.storesCount ?? 0),
    nexusScore: nexus?.score ?? null,
    nexusStatus: nexus?.status ?? 'unknown',
    findings: nexus?.findings ?? [],
    mcpConnected,
  };
}
