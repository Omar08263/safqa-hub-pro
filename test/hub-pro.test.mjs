import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOMAINS, FEATURE_PRESETS, FEATURES_90, getDisabledForPreset } from '../src/features/registry-90.mjs';
import { detectSystemLocale, DICT, LOCALE_META, RTL_LOCALES, SUPPORTED_LOCALES, t } from '../src/i18n/system-locale.mjs';
import {
  DEFAULT_AGENT_ROSTER,
  decodeEntities,
  discoverA2aCard,
  ENDPOINTS,
  isValidMcpToken,
  mcpAgentsRun,
  mcpAgentsStatus,
  mcpBoardRead,
  mcpCallTool,
  mcpListTools,
  mcpPing,
  mcpStatsOverview,
  mcpTeamChat,
  OfflineQueue,
  syncAll,
} from '../src/sync/sync-engine.mjs';

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function makeResponse(body, { status = 200, isText = false } = {}) {
  const textBody = isText ? String(body) : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => JSON.parse(textBody),
    text: async () => textBody,
  };
}

test('1. contains exactly 90 unique Pro features across 9 domains (10 per domain)', () => {
  assert.equal(DOMAINS.length, 9);
  assert.equal(FEATURES_90.length, 90);
  const ids = new Set(FEATURES_90.map((f) => f.id));
  assert.equal(ids.size, 90);
  for (let i = 0; i < FEATURES_90.length; i++) {
    const f = FEATURES_90[i];
    assert.equal(f.num, i + 1);
    assert.ok(f.ar.length > 3, `Missing Arabic label for ${f.id}`);
    assert.ok(f.en.length > 3, `Missing English label for ${f.id}`);
  }
  for (const d of DOMAINS) {
    const count = FEATURES_90.filter((f) => f.domain === d.id).length;
    assert.equal(count, 10, `Domain ${d.id} must have 10 features`);
  }
});

test('2. feature presets (All 90, Executive Core, Low-Data Offline) return valid distinct subsets', () => {
  const validIds = new Set(FEATURES_90.map((f) => f.id));
  for (const preset of Object.values(FEATURE_PRESETS)) {
    for (const id of preset.enabledIds) {
      assert.ok(validIds.has(id), `Unknown feature id in preset ${preset.id}: ${id}`);
    }
  }
  const disAll = getDisabledForPreset('all');
  const disExec = getDisabledForPreset('executive');
  const disOff = getDisabledForPreset('offline');
  assert.equal(disAll.length, 0);
  assert.ok(disExec.length > 20 && disExec.length < 70);
  assert.ok(disOff.length > disExec.length && disOff.length < 85);
});

test('3. auto-detects OS system locale across all 6 languages and verifies full translation parity', () => {
  assert.deepEqual(SUPPORTED_LOCALES, ['ar', 'en', 'fr', 'de', 'es', 'tr']);
  assert.equal(detectSystemLocale(['ar-EG', 'en-US']), 'ar');
  assert.equal(detectSystemLocale(['en_GB']), 'en');
  assert.equal(detectSystemLocale(['fr-CA']), 'fr');
  assert.equal(detectSystemLocale(['de-AT']), 'de');
  assert.equal(detectSystemLocale(['es-MX']), 'es');
  assert.equal(detectSystemLocale(['tr-TR']), 'tr');
  assert.equal(detectSystemLocale(['ja-JP', 'ko-KR']), 'en');
  assert.equal(RTL_LOCALES.has('ar'), true);
  assert.equal(RTL_LOCALES.has('en'), false);

  const enKeys = Object.keys(DICT.en);
  assert.ok(enKeys.length >= 90, `Expected rich v2.0 dictionary, got ${enKeys.length} keys`);
  for (const code of SUPPORTED_LOCALES) {
    assert.ok(LOCALE_META[code], `Missing LOCALE_META for ${code}`);
    for (const key of enKeys) {
      const val = t(code, key);
      assert.ok(typeof val === 'string' && val.length > 0, `Missing translation ${code}.${key}`);
      assert.ok(Object.prototype.hasOwnProperty.call(DICT[code], key), `Key ${key} missing in DICT.${code}`);
    }
  }
  assert.equal(t('ar', 'appName'), 'صفقة هاب برو');
  assert.equal(t('en', 'appName'), 'Safqa Hub Pro');
});

test('4. single-pass decodeEntities decodes numeric, hex, and named HTML entities without double-decoding', () => {
  assert.equal(decodeEntities('Samsung TV &#8211; 55&#8243; 4K &amp; HDR'), 'Samsung TV – 55″ 4K & HDR');
  assert.equal(decodeEntities('Air Fryer &#x2013; 3L &ndash; Red &mdash; New&nbsp;Edition'), 'Air Fryer – 3L – Red — New Edition');
  assert.equal(decodeEntities('&ldquo;Best&rdquo; &lsquo;Deal&rsquo; &#39;2026&#39; &hellip;'), '“Best” ‘Deal’ \'2026\' …');
  // Single-pass safety: double-encoded payloads MUST NOT unescape twice
  assert.equal(decodeEntities('&amp;lt;script&amp;gt;'), '&lt;script&gt;');
  assert.equal(decodeEntities('&amp;#8211;'), '&#8211;');
  // Invalid / surrogate numeric code points preserved safely
  assert.equal(decodeEntities('bad &#xD800; and &#99999999;'), 'bad &#xD800; and &#99999999;');
  assert.equal(decodeEntities(null), '');
});

test('5. OfflineQueue persists to storage, reloads across instances, and replays FIFO with failure retention', async () => {
  const storage = makeMemoryStorage();
  const q1 = new OfflineQueue({ storage, storageKey: 'test.queue' });
  assert.equal(q1.size(), 0);

  const a1 = q1.enqueue({ type: 'agents_run', label: 'Wake availability', payload: { agent: 'availability' } });
  const a2 = q1.enqueue({ type: 'team_chat_send', label: 'Notify room', payload: { message: 'Check stores' } });
  const a3 = q1.enqueue({ type: 'agents_run', label: 'Wake crawler', payload: { agent: 'crawler' } });
  assert.equal(q1.size(), 3);

  // Reload in a fresh instance from same storage
  const q2 = new OfflineQueue({ storage, storageKey: 'test.queue' });
  assert.equal(q2.size(), 3);
  assert.deepEqual(q2.list().map((i) => i.id), [a1.id, a2.id, a3.id]);

  const seen = [];
  const summary = await q2.replay(async (item) => {
    seen.push(item.id);
    if (item.id === a2.id) return { ok: false, error: 'rate_limited' };
    return { ok: true };
  });

  assert.deepEqual(seen, [a1.id, a2.id, a3.id]);
  assert.equal(summary.total, 3);
  assert.equal(summary.succeeded, 2);
  assert.equal(summary.failed, 1);
  assert.equal(summary.remaining, 1);
  assert.equal(q2.size(), 1);
  const leftover = q2.list()[0];
  assert.equal(leftover.id, a2.id);
  assert.equal(leftover.attempts, 1);
  assert.equal(leftover.lastError, 'rate_limited');

  // Verify persistence of remaining item & clear
  const q3 = new OfflineQueue({ storage, storageKey: 'test.queue' });
  assert.equal(q3.size(), 1);
  q3.clear();
  assert.equal(q3.size(), 0);
});

test('6. syncAll aggregates live health, meta, decoded home-deals, nexus findings, timeline, and MCP ping in parallel', async () => {
  const validTok = 'sfq_mcp_abcdefghijklmnopqrstuvwxyz1234';
  const mockFetch = async (url, opts) => {
    if (url === `${ENDPOINTS.api}/api/health`) {
      return makeResponse({ ok: true, db: 'turso', ai: true, d1: { readPct: 2, writePct: 37.5, level: 'ok' } });
    }
    if (url === `${ENDPOINTS.api}/api/v5/meta`) {
      return makeResponse({
        products: 61133,
        offers: 64516,
        stores: [
          { slug: 'amazon-eg', nameAr: 'أمازون مصر', nameEn: 'Amazon.eg', domain: 'amazon.eg', kind: 'feed', products: 22000, lastCrawl: '2026-12-07T01:00:00Z' },
          { slug: 'elaraby', nameAr: 'العربي', nameEn: 'ElAraby', domain: 'elarabygroup.com', kind: 'sitemap', products: 0, lastCrawl: null },
        ],
      });
    }
    if (url === `${ENDPOINTS.api}/api/v5/home-deals`) {
      return makeResponse({
        at: '2026-12-07T08:50:00Z',
        best: [
          {
            id: 'p123',
            titleAr: 'سماعة سوني &#8211; عزل ضوضاء &amp; بلوتوث',
            titleEn: 'Sony Headphones &#8211; ANC &amp; BT',
            lowestPriceEgp: 1999,
            bestOffer: { priceEgp: 1999, listPriceEgp: 4000, discountPct: 50, store: { slug: 'noon', nameAr: 'نون', nameEn: 'noon' } },
          },
        ],
        newest: [],
      });
    }
    if (url === ENDPOINTS.nexusLatest) {
      return makeResponse({
        score: 92,
        status: 'optimal',
        at: '2026-12-07T03:33:57Z',
        findings: [{ id: 'zero_product_stores', severity: 'medium', area: 'stores', detail: '1 store empty', wake: ['availability'] }],
        executed: [{ action: 'wakeAgent', agent: 'availability', ok: true, note: 'Queued' }],
      });
    }
    if (url === ENDPOINTS.nexusTimeline) {
      return makeResponse([
        { at: '2026-12-07T03:33:57Z', score: 92, status: 'optimal', products: 61133, offers: 64516, findings: 1, acted: 1 },
        { at: '2026-12-07T03:30:00Z', score: 84, status: 'healthy', products: 61100, offers: 64400, findings: 2, acted: 2 },
      ]);
    }
    if (url === ENDPOINTS.mcp && opts?.method === 'POST') {
      assert.equal(opts.headers.authorization, `Bearer ${validTok}`);
      return makeResponse({ jsonrpc: '2.0', id: 1, result: {} });
    }
    return makeResponse({}, { status: 404 });
  };

  const res = await syncAll({ token: validTok, fetchImpl: mockFetch });
  assert.equal(res.online, true);
  assert.equal(res.apiOk, true);
  assert.equal(res.db, 'turso');
  assert.equal(res.products, 61133);
  assert.equal(res.offers, 64516);
  assert.equal(res.activeStores, 1);
  assert.equal(res.totalStores, 2);
  assert.equal(res.emptyStores.length, 1);
  assert.equal(res.emptyStores[0].slug, 'elaraby');
  assert.equal(res.nexusScore, 92);
  assert.equal(res.findings.length, 1);
  assert.equal(res.timeline.length, 2);
  assert.equal(res.mcpConnected, true);
  assert.equal(res.homeDeals.best[0].titleEn, 'Sony Headphones – ANC & BT');
  assert.equal(res.homeDeals.best[0].titleAr, 'سماعة سوني – عزل ضوضاء & بلوتوث');
  assert.equal(res.homeDeals.best[0].safqaUrl, 'https://safqaeg.pages.dev/p/p123');
});

test('7. syncAll falls back gracefully when all remote endpoints fail or network is offline', async () => {
  const failingFetch = async () => {
    throw new Error('ECONNREFUSED');
  };
  const res = await syncAll({ token: 'invalid', fetchImpl: failingFetch });
  assert.equal(res.online, false);
  assert.equal(res.apiOk, false);
  assert.equal(res.products, 0);
  assert.equal(res.offers, 0);
  assert.equal(res.activeStores, 0);
  assert.equal(res.totalStores, 0);
  assert.equal(res.nexusScore, null);
  assert.equal(res.nexusStatus, 'offline');
  assert.equal(res.mcpConnected, false);
  assert.deepEqual(res.findings, []);
  assert.deepEqual(res.timeline, []);
});

test('8. MCP JSON-RPC client methods send compliant 2.0 payloads for ping, tools/list, and all 5 core tools', async () => {
  assert.equal(isValidMcpToken('sfq_mcp_123456789012345678901234'), true);
  assert.equal(isValidMcpToken('bad_token'), false);

  const calls = [];
  const token = 'sfq_mcp_123456789012345678901234';
  const mockFetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push({ url, auth: opts.headers.authorization, body });
    if (body.method === 'ping') return makeResponse({ jsonrpc: '2.0', id: body.id, result: {} });
    if (body.method === 'tools/list') {
      return makeResponse({
        jsonrpc: '2.0',
        id: body.id,
        result: { tools: [{ name: 'agents_status', description: 'List agents' }, { name: 'team_chat', description: 'Room chat' }] },
      });
    }
    if (body.method === 'tools/call') {
      return makeResponse({
        jsonrpc: '2.0',
        id: body.id,
        result: { content: [{ type: 'text', text: JSON.stringify({ echoedTool: body.params.name, args: body.params.arguments }) }] },
      });
    }
    return makeResponse({}, { status: 400 });
  };

  const ping = await mcpPing({ token, fetchImpl: mockFetch });
  assert.equal(ping.ok, true);

  const listed = await mcpListTools({ token, fetchImpl: mockFetch });
  assert.equal(listed.ok, true);
  assert.equal(listed.tools.length, 2);

  const r1 = await mcpAgentsStatus({ token, fetchImpl: mockFetch });
  const r2 = await mcpAgentsRun({ token, agent: 'availability', reason: 'Empty stores', fetchImpl: mockFetch });
  const r3 = await mcpBoardRead({ token, limit: 15, fetchImpl: mockFetch });
  const r4 = await mcpTeamChat({ token, action: 'send', message: 'Status check', fetchImpl: mockFetch });
  const r5 = await mcpStatsOverview({ token, fetchImpl: mockFetch });
  const rBad = await mcpCallTool({ token: 'invalid', name: 'agents_status', fetchImpl: mockFetch });

  assert.equal(r1.data.echoedTool, 'agents_status');
  assert.equal(r2.data.echoedTool, 'agents_run');
  assert.equal(r2.data.args.agent, 'availability');
  assert.equal(r3.data.echoedTool, 'board_read');
  assert.equal(r3.data.args.limit, 15);
  assert.equal(r4.data.echoedTool, 'team_chat');
  assert.equal(r4.data.args.action, 'send');
  assert.equal(r5.data.echoedTool, 'stats_overview');
  assert.equal(rBad.ok, false);
  assert.equal(rBad.error, 'invalid_token');
  assert.equal(calls.length, 7);
});

test('9. discoverA2aCard parses valid A2A cards, resists HTML SPA responses, and blocks unsafe/SSRF URLs', async () => {
  const validFetch = async () =>
    makeResponse({ name: 'Safqa Sovereign Agent', version: '2.0.0', skills: [{ id: 'catalog', name: 'Catalog Audit' }] });
  const found = await discoverA2aCard('https://safqa-api.safqaeg.workers.dev', { fetchImpl: validFetch });
  assert.equal(found.ok, true);
  assert.equal(found.card.name, 'Safqa Sovereign Agent');

  const htmlFetch = async () => makeResponse('<!doctype html><html><body>SPA</body></html>', { status: 200, isText: true });
  const htmlRes = await discoverA2aCard('https://safqaeg.pages.dev', { fetchImpl: htmlFetch });
  assert.equal(htmlRes.ok, false);
  assert.equal(htmlRes.error, 'non_json_response');

  const ssrfRes = await discoverA2aCard('http://169.254.169.254/latest/meta-data', { fetchImpl: validFetch });
  assert.equal(ssrfRes.ok, false);
  assert.equal(ssrfRes.error, 'unsafe_or_invalid_url');

  const localRes = await discoverA2aCard('https://127.0.0.1/secret', { fetchImpl: validFetch });
  assert.equal(localRes.ok, false);
  assert.equal(localRes.error, 'unsafe_or_invalid_url');
});

test('10. DEFAULT_AGENT_ROSTER exposes 27 unique agents and all UI DOM IDs & i18n keys match index.html', () => {
  assert.ok(DEFAULT_AGENT_ROSTER.length >= 27);
  const agentIds = new Set(DEFAULT_AGENT_ROSTER.map((a) => a.id));
  assert.equal(agentIds.size, DEFAULT_AGENT_ROSTER.length);

  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const appJs = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');

  // Every static $('id') in src/ui/app.js must exist in index.html
  const idMatches = [...appJs.matchAll(/\$\('([A-Za-z0-9_-]+)'\)/g)].map((m) => m[1]);
  assert.ok(idMatches.length > 40);
  for (const id of new Set(idMatches)) {
    assert.ok(html.includes(`id="${id}"`), `Missing DOM element id="${id}" in index.html`);
  }

  // Every static t(locale, 'key') in src/ui/app.js must exist in DICT.en
  const keyMatches = [...appJs.matchAll(/t\(locale,\s*'([A-Za-z0-9_]+)'\)/g)].map((m) => m[1]);
  assert.ok(keyMatches.length > 40);
  for (const key of new Set(keyMatches)) {
    assert.ok(Object.prototype.hasOwnProperty.call(DICT.en, key), `Missing i18n key "${key}" in DICT.en`);
  }
});

test('11. package.json v2.0.0 and electron-builder configuration are valid and cross-platform ready', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, '2.0.0');
  assert.ok(pkg.build.files.includes('assets/**/*'));
  assert.ok(pkg.build.files.includes('index.html'));
  assert.ok(pkg.build.files.includes('styles.css'));
  assert.ok(pkg.build.files.includes('src/**/*'));
  assert.ok(pkg.build.files.includes('electron/**/*'));
  assert.equal('zip' in pkg.build, false, 'Top-level build.zip must not exist (electron-builder schema)');
  assert.ok(pkg.build.mac.target.includes('dmg'));
  assert.ok(pkg.build.mac.target.includes('zip'));
  assert.ok(pkg.build.nsis?.artifactName);
  assert.ok(pkg.build.portable?.artifactName);
});
