// Live Bidirectional Sync Engine v2.0
// Connects Safqa Hub Pro to safqaeg.pages.dev, safqa-api (Turso + MCP), safqa-admin & safqa-nexus (OODA + Git Time-Travel)

export const ENDPOINTS = {
  site: 'https://safqaeg.pages.dev',
  hub: 'https://safqa-admin.pages.dev/#/hub',
  api: 'https://safqa-api.safqaeg.workers.dev',
  mcp: 'https://safqa-api.safqaeg.workers.dev/mcp',
  nexusLatest: 'https://raw.githubusercontent.com/Omar08263/safqa-nexus/main/state/latest.json',
  nexusTimeline: 'https://raw.githubusercontent.com/Omar08263/safqa-nexus/main/state/timeline.json',
};

export const MCP_PROTOCOL_VERSION = '2025-06-18';
const MCP_TOKEN_RE = /^sfq_mcp_[A-Za-z0-9_-]{20,80}$/;

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  trade: '™',
  reg: '®',
  copy: '©',
  times: '×',
  deg: '°',
  plusmn: '±',
  euro: '€',
  pound: '£',
  bull: '•',
  middot: '·',
  laquo: '«',
  raquo: '»',
};

const ENTITY_RE = /&(?:#x([0-9a-fA-F]{1,6})|#([0-9]{1,7})|([a-zA-Z]{2,12}));/g;

/**
 * Single-pass HTML entity decoder.
 * Decodes named, decimal (&#8211;), and hex (&#x2013;) entities in ONE pass so double-encoded
 * payloads (e.g. &amp;lt;) are never unescaped more than once.
 */
export function decodeEntities(input) {
  if (input == null) return '';
  const str = String(input);
  if (!str.includes('&')) return str;
  return str.replace(ENTITY_RE, (match, hex, dec, named) => {
    if (named) {
      const key = named.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key) ? NAMED_ENTITIES[key] : match;
    }
    const cp = hex ? Number.parseInt(hex, 16) : Number.parseInt(dec, 10);
    if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
      return match;
    }
    if (cp === 0xa0) return ' ';
    try {
      return String.fromCodePoint(cp);
    } catch {
      return match;
    }
  });
}

export function isValidMcpToken(token) {
  return MCP_TOKEN_RE.test(String(token || '').trim());
}

export function extractMcpPayload(rpcResult) {
  if (rpcResult == null) return null;
  if (Array.isArray(rpcResult.content)) {
    const texts = rpcResult.content
      .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text);
    const joined = texts.join('\n').trim();
    if (!joined) return rpcResult;
    try {
      return JSON.parse(joined);
    } catch {
      return { text: joined, raw: rpcResult };
    }
  }
  return rpcResult;
}

let rpcSeq = 1;

export async function mcpRequest({
  token = '',
  method,
  params = {},
  id,
  endpoint = ENDPOINTS.mcp,
  fetchImpl = globalThis.fetch,
} = {}) {
  const cleanToken = String(token || '').trim();
  if (!isValidMcpToken(cleanToken)) {
    return { ok: false, status: 0, error: 'invalid_token', result: null };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, status: 0, error: 'fetch_unavailable', result: null };
  }

  const reqId = id ?? rpcSeq++;
  const body = {
    jsonrpc: '2.0',
    id: reqId,
    method,
    ...(params && Object.keys(params).length ? { params } : {}),
  };

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        authorization: `Bearer ${cleanToken}`,
      },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: data?.error?.message || data?.error || `HTTP ${res.status}`,
        result: null,
      };
    }
    if (data?.error) {
      return {
        ok: false,
        status: res.status,
        error: data.error.message || JSON.stringify(data.error),
        result: null,
      };
    }
    return {
      ok: true,
      status: res.status,
      error: null,
      result: data?.result ?? data ?? {},
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err?.message || 'network_error',
      result: null,
    };
  }
}

export function mcpInitialize(opts = {}) {
  return mcpRequest({
    ...opts,
    method: 'initialize',
    params: {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'safqa-hub-pro', version: '2.0.0' },
    },
  });
}

export function mcpPing(opts = {}) {
  return mcpRequest({ ...opts, method: 'ping', params: {} });
}

export async function mcpListTools(opts = {}) {
  const res = await mcpRequest({ ...opts, method: 'tools/list', params: {} });
  if (!res.ok) return { ...res, tools: [] };
  const tools = Array.isArray(res.result?.tools) ? res.result.tools : [];
  return { ...res, tools };
}

export async function mcpCallTool({
  token = '',
  name,
  args = {},
  endpoint = ENDPOINTS.mcp,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!name || typeof name !== 'string') {
    return { ok: false, status: 0, error: 'missing_tool_name', result: null, data: null };
  }
  const res = await mcpRequest({
    token,
    method: 'tools/call',
    params: { name, arguments: args || {} },
    endpoint,
    fetchImpl,
  });
  return {
    ...res,
    data: res.ok ? extractMcpPayload(res.result) : null,
  };
}

export function mcpAgentsStatus(opts = {}) {
  return mcpCallTool({ ...opts, name: 'agents_status', args: {} });
}

export function mcpAgentsRun({ agent, reason, ...opts } = {}) {
  const args = { agent };
  if (reason) args.reason = String(reason).slice(0, 400);
  return mcpCallTool({ ...opts, name: 'agents_run', args });
}

export function mcpBoardRead({ limit = 30, ...opts } = {}) {
  return mcpCallTool({ ...opts, name: 'board_read', args: { limit } });
}

export function mcpTeamChat({ action = 'read', message, limit = 40, ...opts } = {}) {
  const args = action === 'send'
    ? { action: 'send', message: String(message || '').trim().slice(0, 1500) }
    : { action: 'read', limit };
  return mcpCallTool({ ...opts, name: 'team_chat', args });
}

export function mcpStatsOverview(opts = {}) {
  return mcpCallTool({ ...opts, name: 'stats_overview', args: {} });
}

function isSafeA2aUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol === 'https:') {
      const host = u.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host === '0.0.0.0' ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
      ) {
        return false;
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function discoverA2aCard(baseUrl = ENDPOINTS.api, { fetchImpl = globalThis.fetch } = {}) {
  const checkedAt = new Date().toISOString();
  if (!isSafeA2aUrl(baseUrl)) {
    return {
      ok: false,
      url: String(baseUrl || ''),
      status: 0,
      card: null,
      error: 'unsafe_or_invalid_url',
      checkedAt,
    };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, url: baseUrl, status: 0, card: null, error: 'fetch_unavailable', checkedAt };
  }

  const normalized = String(baseUrl).trim().replace(/\/+$/, '');
  const candidates = normalized.endsWith('.json')
    ? [normalized]
    : [`${normalized}/.well-known/agent.json`, `${normalized}/.well-known/agent-card.json`];

  let lastStatus = 0;
  let lastError = 'not_found';
  let lastUrl = candidates[0];

  for (const url of candidates) {
    lastUrl = url;
    try {
      const res = await fetchImpl(url, {
        headers: { accept: 'application/json' },
        cache: 'no-store',
      });
      lastStatus = res.status;
      const text = await res.text();
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }
      const trimmed = text.trim();
      if (!trimmed.startsWith('{')) {
        lastError = 'non_json_response';
        continue;
      }
      const card = JSON.parse(trimmed);
      if (card && typeof card === 'object' && !Array.isArray(card) && !card.error) {
        return { ok: true, url, status: res.status, card, error: null, checkedAt };
      }
      lastError = card?.error?.message || 'invalid_card_payload';
    } catch (err) {
      lastError = err?.message || 'network_error';
    }
  }

  return {
    ok: false,
    url: lastUrl,
    status: lastStatus,
    card: null,
    error: lastError,
    checkedAt,
  };
}

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
}

/**
 * Persistent Offline Action Queue (backed by localStorage or injected Storage).
 * Captures MCP actions (wake agent, team_chat send, etc.) when offline and replays FIFO when online.
 */
export class OfflineQueue {
  constructor({
    storage = typeof localStorage !== 'undefined' ? localStorage : createMemoryStorage(),
    storageKey = 'safqa.hubpro.offline_queue',
    maxItems = 100,
  } = {}) {
    this.storage = storage;
    this.storageKey = storageKey;
    this.maxItems = maxItems;
    this.items = this._load();
  }

  _load() {
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  _save() {
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(this.items));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  list() {
    return this.items.map((item) => ({ ...item, payload: item.payload ? { ...item.payload } : {} }));
  }

  size() {
    return this.items.length;
  }

  enqueue({ type, label = '', payload = {} } = {}) {
    if (!type) throw new Error('OfflineQueue.enqueue requires an action type');
    const item = {
      id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      type: String(type),
      label: String(label || type),
      payload: payload && typeof payload === 'object' ? { ...payload } : {},
      createdAt: new Date().toISOString(),
      attempts: 0,
      lastError: null,
    };
    this.items.push(item);
    if (this.items.length > this.maxItems) {
      this.items = this.items.slice(this.items.length - this.maxItems);
    }
    this._save();
    return { ...item };
  }

  remove(id) {
    const before = this.items.length;
    this.items = this.items.filter((i) => i.id !== id);
    if (this.items.length !== before) this._save();
    return this.items.length !== before;
  }

  clear() {
    this.items = [];
    this._save();
  }

  async replay(executor) {
    if (typeof executor !== 'function') {
      throw new Error('OfflineQueue.replay requires an executor function');
    }
    const snapshot = [...this.items];
    const remaining = [];
    const results = [];
    let succeeded = 0;
    let failed = 0;

    for (const item of snapshot) {
      try {
        const res = await executor({ ...item });
        const ok = res === true || Boolean(res?.ok);
        if (ok) {
          succeeded++;
          results.push({ id: item.id, type: item.type, ok: true, result: res });
        } else {
          failed++;
          const errMsg = res?.error || 'replay_failed';
          remaining.push({ ...item, attempts: (item.attempts || 0) + 1, lastError: String(errMsg) });
          results.push({ id: item.id, type: item.type, ok: false, error: errMsg });
        }
      } catch (err) {
        failed++;
        const errMsg = err?.message || 'replay_exception';
        remaining.push({ ...item, attempts: (item.attempts || 0) + 1, lastError: errMsg });
        results.push({ id: item.id, type: item.type, ok: false, error: errMsg });
      }
    }

    this.items = remaining;
    this._save();
    return {
      total: snapshot.length,
      succeeded,
      failed,
      remaining: remaining.length,
      results,
    };
  }
}

export const DEFAULT_AGENT_ROSTER = [
  { id: 'mudir', icon: '👑', ar: 'المدير التنفيذي', en: 'Mudir (Director)', division: 'command' },
  { id: 'deputy', icon: '🕶️', ar: 'نائب بلاك ميوز', en: 'Black Muse Deputy', division: 'command' },
  { id: 'chief', icon: '🧭', ar: 'الشيف المنسق', en: 'Chief Orchestrator', division: 'command' },
  { id: 'naqid', icon: '⚖️', ar: 'الناقد الذكي', en: 'Naqid Critic Gate', division: 'command' },
  { id: 'council', icon: '🏛️', ar: 'مجلس الوكلاء', en: 'Multi-Agent Council', division: 'command' },
  { id: 'availability', icon: '📡', ar: 'مراقب التوفر', en: 'Availability Watcher', division: 'catalog' },
  { id: 'crawler', icon: '🕷️', ar: 'زاحف المتاجر', en: 'Store Feed Crawler', division: 'catalog' },
  { id: 'pricing', icon: '🏷️', ar: 'محلل الأسعار', en: 'Price Truth Auditor', division: 'catalog' },
  { id: 'fake-discount', icon: '🕵️', ar: 'كاشف الخصم الوهمي', en: 'Fake-Discount Detector', division: 'catalog' },
  { id: 'coupons', icon: '🎟️', ar: 'فاحص الكوبونات', en: 'Coupon Verifier', division: 'catalog' },
  { id: 'deals', icon: '🔥', ar: 'منسّق العروض', en: 'Deals Curator', division: 'catalog' },
  { id: 'title-clean', icon: '✨', ar: 'منقّي العناوين', en: 'Title & Entity Cleaner', division: 'catalog' },
  { id: 'links', icon: '🔗', ar: 'فاحص الروابط', en: 'Dead Link Scanner', division: 'catalog' },
  { id: 'adapters', icon: '🔧', ar: 'مختبر المحوّلات', en: 'Store Adapter Healer', division: 'catalog' },
  { id: 'ghost-qa', icon: '👻', ar: 'المتسوّق الشبح', en: 'Ghost-Shopper QA', division: 'qa' },
  { id: 'rtl-guard', icon: '📐', ar: 'حارس RTL والموبايل', en: 'RTL & Viewport Guard', division: 'qa' },
  { id: 'seo', icon: '🔎', ar: 'خبير SEO وJSON-LD', en: 'SEO & JSON-LD Auditor', division: 'qa' },
  { id: 'security', icon: '🛡️', ar: 'درع الأمان Zero-Trust', en: 'Zero-Trust Sentinel', division: 'security' },
  { id: 'codeql', icon: '🔐', ar: 'مراقب CodeQL', en: 'CodeQL & Dep Watch', division: 'security' },
  { id: 'moderator', icon: '🧹', ar: 'مشرف المجتمع', en: 'Community Moderator', division: 'community' },
  { id: 'bulletin', icon: '📰', ar: 'نشرة صفقة الأسبوعية', en: 'Weekly Bulletin Writer', division: 'community' },
  { id: 'social', icon: '📣', ar: 'استوديو السوشيال', en: 'Social Draft Studio', division: 'community' },
  { id: 'instapay', icon: '💳', ar: 'مراجع إنستاباي', en: 'InstaPay Verifier', division: 'community' },
  { id: 'alerts', icon: '🔔', ar: 'بث تيليجرام وntfy', en: 'Telegram & ntfy Broadcaster', division: 'community' },
  { id: 'federation', icon: '🌐', ar: 'جسر A2A وMCP', en: 'A2A & MCP Federation Bridge', division: 'federation' },
  { id: 'arena', icon: '⚔️', ar: 'حلبة النماذج المجانية', en: '3-Model Blind Arena', division: 'devops' },
  { id: 'archivist', icon: '🕰️', ar: 'أمين الذاكرة الزمنية', en: 'Git Time-Travel Archivist', division: 'devops' },
];

function normalizeDeal(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '');
  const titleAr = decodeEntities(raw.titleAr || raw.title || raw.titleEn || '');
  const titleEn = decodeEntities(raw.titleEn || raw.title || raw.titleAr || '');
  const bestOffer = raw.bestOffer && typeof raw.bestOffer === 'object' ? raw.bestOffer : {};
  const storeObj = bestOffer.store && typeof bestOffer.store === 'object' ? bestOffer.store : {};
  const priceEgp = Number(raw.lowestPriceEgp ?? bestOffer.priceEgp ?? 0);
  const listPriceEgp = Number(bestOffer.listPriceEgp ?? 0);
  const discountPct = Number(bestOffer.discountPct ?? 0);

  return {
    id,
    titleAr,
    titleEn,
    brand: decodeEntities(raw.brand || ''),
    image: typeof raw.image === 'string' && /^https:\/\//i.test(raw.image) ? raw.image : '',
    categoryAr: decodeEntities(raw.category?.nameAr || ''),
    categoryEn: decodeEntities(raw.category?.nameEn || ''),
    offerCount: Number(raw.offerCount ?? 1),
    priceEgp,
    listPriceEgp,
    discountPct,
    dealScore: Number(bestOffer.dealScore ?? 0),
    dealLabel: String(bestOffer.dealLabel || ''),
    fakeDiscount: Boolean(bestOffer.fakeDiscount),
    inStock: bestOffer.inStock !== false,
    storeSlug: String(storeObj.slug || raw.imageStore || ''),
    storeNameAr: decodeEntities(storeObj.nameAr || storeObj.nameEn || ''),
    storeNameEn: decodeEntities(storeObj.nameEn || storeObj.nameAr || ''),
    safqaUrl: id ? `${ENDPOINTS.site}/p/${encodeURIComponent(id)}` : ENDPOINTS.site,
  };
}

async function safeJsonFetch(fetchImpl, url) {
  try {
    const res = await fetchImpl(url, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function syncAll({ token = '', fetchImpl = globalThis.fetch } = {}) {
  const startedAt = Date.now();
  const canFetch = typeof fetchImpl === 'function';

  const [health, meta, homeDealsRaw, nexus, timelineRaw] = canFetch
    ? await Promise.all([
        safeJsonFetch(fetchImpl, `${ENDPOINTS.api}/api/health`),
        safeJsonFetch(fetchImpl, `${ENDPOINTS.api}/api/v5/meta`),
        safeJsonFetch(fetchImpl, `${ENDPOINTS.api}/api/v5/home-deals`),
        safeJsonFetch(fetchImpl, ENDPOINTS.nexusLatest),
        safeJsonFetch(fetchImpl, ENDPOINTS.nexusTimeline),
      ])
    : [null, null, null, null, null];

  let mcpConnected = false;
  let mcpError = null;
  if (isValidMcpToken(token) && canFetch) {
    const ping = await mcpPing({ token, fetchImpl });
    mcpConnected = Boolean(ping.ok);
    mcpError = ping.error || null;
  }

  const stores = Array.isArray(meta?.stores)
    ? meta.stores.map((s) => ({
        slug: String(s.slug || ''),
        nameAr: decodeEntities(s.nameAr || s.nameEn || s.slug || ''),
        nameEn: decodeEntities(s.nameEn || s.nameAr || s.slug || ''),
        domain: String(s.domain || ''),
        kind: String(s.kind || 'feed'),
        products: Number(s.products || 0),
        lastCrawl: s.lastCrawl || null,
      }))
    : [];

  const activeStores = stores.length
    ? stores.filter((s) => s.products > 0).length
    : Number(nexus?.site?.storesCount ?? 0);
  const totalStores = stores.length || Number(nexus?.site?.storesCount ?? 0);
  const emptyStores = stores.filter((s) => s.products <= 0);

  const bestDeals = Array.isArray(homeDealsRaw?.best)
    ? homeDealsRaw.best.map(normalizeDeal).filter(Boolean)
    : [];
  const newestDeals = Array.isArray(homeDealsRaw?.newest)
    ? homeDealsRaw.newest.map(normalizeDeal).filter(Boolean)
    : [];
  const maxDiscount = bestDeals.length
    ? Math.max(...bestDeals.map((d) => d.discountPct || 0))
    : Number(nexus?.site?.homeMaxDiscount ?? 0);

  const timeline = Array.isArray(timelineRaw) ? timelineRaw.slice(0, 24) : [];
  const anyReachable = Boolean(health || meta || homeDealsRaw || nexus);

  return {
    at: new Date().toISOString(),
    online: anyReachable,
    latencyMs: Math.max(1, Date.now() - startedAt),
    apiOk: Boolean(health?.ok),
    db: health?.db ?? nexus?.site?.db ?? 'unknown',
    aiAvailable: Boolean(health?.ai ?? nexus?.site?.aiAvailable ?? false),
    d1: health?.d1 ?? nexus?.site?.d1 ?? null,
    products: Number(meta?.products ?? nexus?.site?.products ?? 0),
    offers: Number(meta?.offers ?? nexus?.site?.offers ?? 0),
    stores,
    activeStores,
    totalStores,
    emptyStores,
    homeDeals: {
      at: homeDealsRaw?.at || null,
      best: bestDeals,
      newest: newestDeals,
      maxDiscount,
    },
    nexusScore: nexus?.score != null ? Number(nexus.score) : null,
    nexusStatus: nexus?.status ?? (anyReachable ? 'synced' : 'offline'),
    nexusAt: nexus?.at ?? null,
    findings: Array.isArray(nexus?.findings) ? nexus.findings : [],
    executed: Array.isArray(nexus?.executed) ? nexus.executed : [],
    timeline,
    mcpConnected,
    mcpError,
  };
}
