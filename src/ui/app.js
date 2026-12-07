import { detectSystemLocale, LOCALE_META, RTL_LOCALES, SUPPORTED_LOCALES, t } from '../i18n/system-locale.mjs';
import { DOMAINS, FEATURES_90, getDisabledForPreset } from '../features/registry-90.mjs';
import {
  DEFAULT_AGENT_ROSTER,
  decodeEntities,
  discoverA2aCard,
  ENDPOINTS,
  isValidMcpToken,
  mcpAgentsRun,
  mcpAgentsStatus,
  mcpBoardRead,
  mcpListTools,
  mcpPing,
  mcpTeamChat,
  OfflineQueue,
  syncAll,
} from '../sync/sync-engine.mjs';

const APP_VERSION = '2.0.0';
const RING_CIRCUMFERENCE = 2 * Math.PI * 54;

const LS = {
  locale: 'safqa.hubpro.locale',
  theme: 'safqa.hubpro.theme',
  token: 'safqa.hubpro.mcp',
  disabled: 'safqa.hubpro.disabled',
  autosync: 'safqa.hubpro.autosync',
  cache: 'safqa.hubpro.sync_cache',
};

const THEMES = ['obsidian', 'pearl', 'cyber'];
const TABS = ['cockpit', 'agents', 'catalog', 'features', 'system'];

const $ = (id) => document.getElementById(id);

function escHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttps(url) {
  return typeof url === 'string' && /^https:\/\//i.test(url) ? url : ENDPOINTS.site;
}

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString(locale === 'ar' ? 'ar-EG' : locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDateShort(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(locale === 'ar' ? 'ar-EG' : locale, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// Application state
let locale = localStorage.getItem(LS.locale) || detectSystemLocale();
let theme = THEMES.includes(localStorage.getItem(LS.theme)) ? localStorage.getItem(LS.theme) : 'obsidian';
let activeTab = 'cockpit';
let activeDomain = 'all';
let featSearch = '';
let agentSearch = '';
let storeSearch = '';
let storeFilter = 'all';
let storeSort = { key: 'products', dir: 'desc' };
let dealsMode = 'best';
let roomMode = 'chat';
let disabled = new Set(loadJson(LS.disabled, []));
let autoSyncMs = Number(localStorage.getItem(LS.autosync) || 0);
let autoSyncTimer = null;

let syncData = loadJson(LS.cache, null);
let liveAgentsMap = new Map();
let roomMessages = [];
let boardItems = [];
let mcpTools = [];
let lastA2aResult = null;
let paletteIndex = 0;
let paletteItems = [];

const offlineQueue = new OfflineQueue();

function getToken() {
  return (localStorage.getItem(LS.token) || '').trim();
}

function isBrowserOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

// Toast notifications
function showToast(message, kind = 'ok') {
  const stack = $('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

// Theme management
function applyTheme(nextTheme) {
  theme = THEMES.includes(nextTheme) ? nextTheme : 'obsidian';
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(LS.theme, theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'pearl' ? '#eef2f9' : theme === 'cyber' ? '#030e0c' : '#090b10');
  }
  for (const card of document.querySelectorAll('[data-theme-pick]')) {
    card.classList.toggle('active', card.dataset.themePick === theme);
  }
  renderDiagnosticsSummary();
}

// Workspace Tab Switching
function switchTab(tabId) {
  if (!TABS.includes(tabId)) return;
  activeTab = tabId;
  for (const id of TABS) {
    const panel = $(`panel-${id}`);
    if (panel) panel.classList.toggle('active', id === tabId);
  }
  for (const btn of document.querySelectorAll('[data-tab]')) {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  }
  if (tabId === 'agents' && isValidMcpToken(getToken()) && liveAgentsMap.size === 0) {
    refreshFleetAndRoom({ silent: true });
  }
}

// Auto-Sync Timer
function setAutoSync(ms) {
  autoSyncMs = [0, 30000, 60000].includes(Number(ms)) ? Number(ms) : 0;
  localStorage.setItem(LS.autosync, String(autoSyncMs));
  $('autoSyncSelect').value = String(autoSyncMs);
  if (autoSyncTimer) {
    clearInterval(autoSyncTimer);
    autoSyncTimer = null;
  }
  if (autoSyncMs > 0) {
    autoSyncTimer = setInterval(() => {
      if (isBrowserOnline()) runSync({ silent: true });
    }, autoSyncMs);
  }
}

// Network & MCP Status Indicators
function updateNetworkStatus() {
  const online = isBrowserOnline();
  $('netStatusDot').className = `status-dot ${online ? 'ok' : 'off'}`;
  $('netStatusText').textContent = t(locale, online ? 'onlineStatus' : 'offlineStatus');
  const qPill = $('queueNetPill');
  qPill.textContent = t(locale, online ? 'onlineStatus' : 'offlineStatus');
  qPill.className = `pill ${online ? 'ok' : 'danger'}`;
}

function updateMcpBadges(connected) {
  const txt = t(locale, connected ? 'mcpConnected' : 'mcpReadOnly');
  const cls = `pill ${connected ? 'ok' : ''}`;
  $('mcpStatusPill').textContent = txt;
  $('mcpStatusPill').className = cls;
  $('mcpVaultBadge').textContent = txt;
  $('mcpVaultBadge').className = cls;
  $('agentsMcpBadge').textContent = t(locale, connected ? 'agentStatusLive' : 'agentStatusStandby');
  $('agentsMcpBadge').className = cls;
}

// Localization Application
function applyLocale() {
  const isRtl = RTL_LOCALES.has(locale);
  document.documentElement.lang = locale;
  document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
  document.title = `${t(locale, 'appName')} v2.0`;

  // Branding & Nav
  $('brandTitle').textContent = t(locale, 'appName');
  $('brandVersion').textContent = t(locale, 'versionTag');
  $('topTitle').textContent = t(locale, 'appName');
  $('topSub').textContent = t(locale, 'subtitle');
  $('paletteBtnLabelSide').textContent = t(locale, 'commandPaletteBtn');
  $('btnSync').textContent = t(locale, 'syncNow');
  $('lblAutoSync').textContent = t(locale, 'autoSyncLabel');
  $('optSyncOff').textContent = t(locale, 'autoSyncOff');

  $('linkHubSide').textContent = t(locale, 'openWebHub');
  $('linkSiteSide').textContent = t(locale, 'openSite');
  $('linkHubSys').textContent = t(locale, 'openWebHub');
  $('linkSiteSys').textContent = t(locale, 'openSite');

  $('navLblCockpit').textContent = t(locale, 'tabCockpit');
  $('navLblAgents').textContent = t(locale, 'tabAgents');
  $('navLblCatalog').textContent = t(locale, 'tabCatalog');
  $('navLblFeatures').textContent = t(locale, 'tabFeatures');
  $('navLblSystem').textContent = t(locale, 'tabSystem');

  $('bnavLblCockpit').textContent = t(locale, 'tabCockpit');
  $('bnavLblAgents').textContent = t(locale, 'tabAgents');
  $('bnavLblCatalog').textContent = t(locale, 'tabCatalog');
  $('bnavLblFeatures').textContent = t(locale, 'tabFeatures');
  $('bnavLblSystem').textContent = t(locale, 'tabSystem');

  // Cockpit
  $('kScore').textContent = t(locale, 'score');
  $('kProducts').textContent = t(locale, 'products');
  $('kStores').textContent = t(locale, 'stores');
  $('kMaxDiscount').textContent = t(locale, 'maxDiscount');
  $('kFeatures').textContent = t(locale, 'features');
  $('hFindings').textContent = t(locale, 'oodaFindingsTitle');
  $('hExecuted').textContent = t(locale, 'oodaExecutedTitle');
  $('hTimeline').textContent = t(locale, 'timelineTitle');

  // Agents & Room
  $('hAgentsDeck').textContent = t(locale, 'agentsDeckTitle');
  $('agentSearch').placeholder = t(locale, 'agentsSearchPlaceholder');
  $('btnRefreshFleet').textContent = t(locale, 'refreshFleet');
  $('hAgentsRoom').textContent = t(locale, 'agentsRoomTitle');
  $('btnRoomChat').textContent = t(locale, 'roomTabChat');
  $('btnRoomBoard').textContent = t(locale, 'roomTabBoard');
  $('roomInput').placeholder = t(locale, 'roomPlaceholder');
  $('btnSendRoom').textContent = t(locale, 'sendRoomBtn');
  $('hA2aTitle').textContent = t(locale, 'a2aTitle');
  $('a2aUrlInput').placeholder = t(locale, 'a2aPlaceholder');
  $('btnDiscoverA2a').textContent = t(locale, 'a2aDiscoverBtn');

  // Catalog
  $('hStoresTable').textContent = t(locale, 'storesTableTitle');
  $('storeSearch').placeholder = t(locale, 'storeSearchPlaceholder');
  $('btnStoreFilterAll').textContent = t(locale, 'filterAll');
  $('btnStoreFilterActive').textContent = t(locale, 'filterActive');
  $('btnStoreFilterEmpty').textContent = t(locale, 'filterEmpty');
  $('thAction').textContent = t(locale, 'colAction');
  $('hDealsPreview').textContent = t(locale, 'dealsPreviewTitle');
  $('btnDealsBest').textContent = t(locale, 'dealsBestTab');
  $('btnDealsNewest').textContent = t(locale, 'dealsNewestTab');

  // 90 Features
  $('hFeaturesTitle').textContent = t(locale, 'featuresTitle');
  $('featSearch').placeholder = t(locale, 'searchFeatures');
  $('btnPresetAll').textContent = t(locale, 'presetAll');
  $('btnPresetExecutive').textContent = t(locale, 'presetExecutive');
  $('btnPresetOffline').textContent = t(locale, 'presetOffline');
  $('btnExportFeatures').textContent = t(locale, 'exportConfig');
  $('btnImportFeatures').textContent = t(locale, 'importConfig');

  // System & Sync
  $('hLangSection').textContent = t(locale, 'languageSectionTitle');
  const osDet = detectSystemLocale();
  $('osLocaleBadge').textContent = `${t(locale, 'detectedOsLang')}: ${osDet.toUpperCase()}`;
  $('hThemesSection').textContent = t(locale, 'themesSectionTitle');
  $('lblThemeObsidian').textContent = t(locale, 'themeObsidian');
  $('descThemeObsidian').textContent = t(locale, 'themeObsidianDesc');
  $('lblThemePearl').textContent = t(locale, 'themePearl');
  $('descThemePearl').textContent = t(locale, 'themePearlDesc');
  $('lblThemeCyber').textContent = t(locale, 'themeCyber');
  $('descThemeCyber').textContent = t(locale, 'themeCyberDesc');

  $('hMcpVault').textContent = t(locale, 'mcpVaultTitle');
  $('mcpVaultNotice').textContent = t(locale, 'mcpLocalNotice');
  $('mcpInput').placeholder = t(locale, 'mcpPlaceholder');
  $('btnSaveTok').textContent = t(locale, 'saveToken');
  $('btnClearTok').textContent = t(locale, 'clearToken');
  $('btnTestMcp').textContent = t(locale, 'testMcpBtn');
  $('btnInspectTools').textContent = t(locale, 'inspectToolsBtn');

  $('hOfflineQueue').textContent = t(locale, 'offlineQueueTitle');
  $('btnReplayQueue').textContent = t(locale, 'queueReplayBtn');
  $('btnClearQueue').textContent = t(locale, 'queueClearBtn');
  $('hDiagnostics').textContent = t(locale, 'diagnosticsTitle');
  $('diagnosticsHint').textContent = t(locale, 'diagnosticsHint');
  $('btnExportDiagnostics').textContent = t(locale, 'exportDiagnosticsBtn');

  // Palette
  $('paletteInput').placeholder = t(locale, 'palettePlaceholder');
  $('paletteFooterHint').textContent = t(locale, 'paletteHint');

  renderLanguageControls();
  updateNetworkStatus();
  renderAll();
}

function renderLanguageControls() {
  const osDet = detectSystemLocale();
  const saved = localStorage.getItem(LS.locale) || 'auto';
  const sel = $('langSelect');
  sel.innerHTML =
    `<option value="auto">🌐 ${escHtml(t(locale, 'systemLang'))} (${osDet.toUpperCase()})</option>` +
    SUPPORTED_LOCALES.map((code) => {
      const m = LOCALE_META[code];
      return `<option value="${code}">${m.flag} ${escHtml(m.native)}</option>`;
    }).join('');
  sel.value = saved;

  const quick = $('langQuickGrid');
  quick.innerHTML = SUPPORTED_LOCALES.map((code) => {
    const m = LOCALE_META[code];
    const active = locale === code;
    return `<button type="button" class="lang-pill-btn ${active ? 'active' : ''}" data-pick-lang="${code}">${m.flag} ${escHtml(m.label)}</button>`;
  }).join('');

  for (const btn of quick.querySelectorAll('[data-pick-lang]')) {
    btn.onclick = () => {
      const next = btn.dataset.pickLang;
      localStorage.setItem(LS.locale, next);
      locale = next;
      applyLocale();
    };
  }
}

// === TAB 1: COCKPIT RENDERERS ===
function renderCockpit() {
  const data = syncData;
  const score = data?.nexusScore != null ? Math.max(0, Math.min(100, Number(data.nexusScore))) : null;
  $('vScore').textContent = score != null ? String(score) : '—';
  const arc = $('healthArc');
  const offset = score != null ? RING_CIRCUMFERENCE * (1 - score / 100) : RING_CIRCUMFERENCE;
  arc.setAttribute('stroke-dashoffset', offset.toFixed(2));

  const statusText = data?.nexusStatus || (isBrowserOnline() ? 'ready' : 'offline');
  $('sScore').textContent = String(statusText).toUpperCase();
  $('sScore').className = `pill ${score != null && score >= 80 ? 'ok' : score != null && score >= 50 ? 'gold' : 'warn'}`;
  $('chipLatency').textContent = data?.latencyMs ? `${data.latencyMs} ms` : '— ms';
  $('chipDb').textContent = `${t(locale, 'dbEngine')}: ${data?.db || '—'}`;
  $('chipApi').textContent = `API: ${data?.apiOk ? 'OK ✅' : '—'}`;
  $('chipD1').textContent = data?.d1 ? `${t(locale, 'd1Write')}: ${data.d1.writePct ?? 0}%` : `${t(locale, 'd1Write')}: —`;
  $('chipSyncAt').textContent = `${t(locale, 'lastSyncLabel')}: ${data?.at ? formatTime(data.at) : t(locale, 'neverSynced')}`;

  $('vProducts').textContent = data ? data.products.toLocaleString('en-US') : '—';
  $('sOffers').textContent = data ? `${data.offers.toLocaleString('en-US')} ${t(locale, 'offers')}` : '—';

  $('vStores').textContent = data ? `${data.activeStores}/${data.totalStores}` : '—';
  const emptyCount = data?.emptyStores?.length || 0;
  $('sStoresSub').textContent = emptyCount
    ? `${emptyCount} ${t(locale, 'statusEmpty')}`
    : `${data?.activeStores || 0} ${t(locale, 'statusActive')}`;

  const badgeEmpty = $('badgeEmptyStores');
  badgeEmpty.textContent = String(emptyCount);
  badgeEmpty.hidden = emptyCount === 0;

  const maxDisc = data?.homeDeals?.maxDiscount || 0;
  $('vMaxDiscount').textContent = maxDisc ? `-${Math.round(maxDisc)}%` : '—';
  const dealsTotal = (data?.homeDeals?.best?.length || 0) + (data?.homeDeals?.newest?.length || 0);
  $('sDealsCount').textContent = `${dealsTotal} ${t(locale, 'dealsBestTab')}`;

  const activeFeaturesCount = FEATURES_90.length - disabled.size;
  $('vFeatures').textContent = `${activeFeaturesCount}/${FEATURES_90.length}`;
  $('badgeFeatures').textContent = `${activeFeaturesCount}/${FEATURES_90.length}`;
  $('sQueueMini').textContent = `${offlineQueue.size()} ${t(locale, 'queuePending')}`;

  updateMcpBadges(Boolean(data?.mcpConnected));

  // Findings
  const findings = data?.findings || [];
  $('findingsCountBadge').textContent = String(findings.length);
  $('findingsCountBadge').className = `pill ${findings.length ? 'warn' : 'ok'}`;
  const bFind = $('badgeFindings');
  bFind.textContent = String(findings.length);
  bFind.hidden = findings.length === 0;
  bFind.className = `nav-badge ${findings.length ? 'warn' : ''}`;

  const fList = $('findingsList');
  if (!findings.length) {
    fList.innerHTML = `<div class="empty-state">✅ ${escHtml(t(locale, 'oodaAllClear'))}</div>`;
  } else {
    fList.innerHTML = findings.map((f) => {
      const sev = String(f.severity || 'medium').toLowerCase();
      const sevCls = sev === 'high' || sev === 'critical' ? 'danger' : sev === 'medium' ? 'warn' : 'gold';
      const wakes = Array.isArray(f.wake) && f.wake.length ? f.wake : ['availability'];
      return `
        <div class="finding-item">
          <div class="finding-top">
            <strong>${escHtml(f.id || f.area || 'finding')}</strong>
            <div class="head-group">
              <span class="pill">${escHtml(f.area || 'system')}</span>
              <span class="pill ${sevCls}">${escHtml(sev.toUpperCase())}</span>
            </div>
          </div>
          <div class="finding-detail">${escHtml(decodeEntities(f.detail || ''))}</div>
          <div class="finding-actions">
            ${wakes.map((ag) => `<button type="button" class="btn warn sm" data-wake-agent="${escHtml(ag)}" data-wake-reason="${escHtml(f.detail || f.id || '')}">${escHtml(t(locale, 'wakeRemediate'))}: ${escHtml(ag)}</button>`).join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  // Executed autonomous actions
  const executed = data?.executed || [];
  $('executedWrap').hidden = executed.length === 0;
  $('executedList').innerHTML = executed.map((ex) => `
    <div class="exec-item">
      <div class="finding-top">
        <strong>${ex.ok ? '✅' : '⚠️'} ${escHtml(ex.action || 'action')} → ${escHtml(ex.agent || '')}</strong>
      </div>
      <div class="muted">${escHtml(decodeEntities(ex.note || ''))}</div>
    </div>
  `).join('');

  // Git Time-Travel Timeline
  const timeline = data?.timeline || [];
  $('timelineCountBadge').textContent = String(timeline.length);
  renderTimelineSparkline(timeline);
  const tList = $('timelineList');
  if (!timeline.length) {
    tList.innerHTML = `<div class="empty-state">${escHtml(t(locale, 'timelineEmpty'))}</div>`;
  } else {
    tList.innerHTML = timeline.map((snap) => {
      const sc = Number(snap.score ?? 0);
      const cls = sc >= 80 ? 'ok' : sc >= 50 ? 'gold' : 'warn';
      return `
        <div class="timeline-row">
          <div class="timeline-row-meta">
            <span class="pill ${cls}">${sc}/100</span>
            <strong>${escHtml(snap.status || 'ok')}</strong>
            <span class="muted xs">${escHtml(formatDateShort(snap.at))}</span>
          </div>
          <div class="timeline-row-meta">
            <span class="chip">${Number(snap.products || 0).toLocaleString('en-US')}</span>
            <span class="chip">${Number(snap.findings || 0)} ${escHtml(t(locale, 'findingsLabel'))}</span>
            <span class="chip">${Number(snap.acted || 0)} ${escHtml(t(locale, 'actedLabel'))}</span>
          </div>
        </div>
      `;
    }).join('');
  }
}

function renderTimelineSparkline(timeline) {
  const box = $('timelineChart');
  if (!timeline.length) {
    box.innerHTML = `<span class="muted xs">${escHtml(t(locale, 'timelineEmpty'))}</span>`;
    return;
  }
  const ordered = [...timeline].reverse();
  const w = 420;
  const h = 58;
  const pad = 8;
  const step = ordered.length > 1 ? (w - pad * 2) / (ordered.length - 1) : 0;
  const pts = ordered.map((s, idx) => {
    const val = Math.max(0, Math.min(100, Number(s.score ?? 0)));
    const x = ordered.length > 1 ? pad + idx * step : w / 2;
    const y = h - pad - (val / 100) * (h - pad * 2);
    return { x, y, val };
  });
  const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const dots = pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.4" fill="#f59e0b" />`).join('');
  box.innerHTML = `
    <svg class="sparkline-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <polyline fill="none" stroke="#10b981" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${polyline}" />
      ${dots}
    </svg>
  `;
}

// === TAB 2: AGENTS & ROOM RENDERERS ===
function getMergedAgents() {
  const map = new Map();
  for (const base of DEFAULT_AGENT_ROSTER) {
    map.set(base.id, { ...base, liveStatus: 'standby', lastRun: null, live: false });
  }
  for (const [id, live] of liveAgentsMap.entries()) {
    const existing = map.get(id);
    map.set(id, {
      id,
      icon: existing?.icon || '🤖',
      ar: live.nameAr || existing?.ar || id,
      en: live.nameEn || live.name || existing?.en || id,
      division: live.division || live.role || existing?.division || 'agent',
      liveStatus: live.status || (live.enabled === false ? 'paused' : 'ready'),
      lastRun: live.lastRun || live.lastRunAt || null,
      live: true,
    });
  }
  return [...map.values()];
}

function renderAgents() {
  const all = getMergedAgents();
  $('badgeAgents').textContent = `${all.length}`;
  const q = agentSearch.trim().toLowerCase();
  const filtered = all.filter((a) =>
    !q ||
    a.id.toLowerCase().includes(q) ||
    a.ar.toLowerCase().includes(q) ||
    a.en.toLowerCase().includes(q) ||
    a.division.toLowerCase().includes(q),
  );

  const grid = $('agentsGrid');
  grid.innerHTML = filtered.map((a) => {
    const name = locale === 'ar' ? a.ar : a.en;
    const isOk = a.live && a.liveStatus !== 'paused' && a.liveStatus !== 'error';
    return `
      <div class="agent-card tilt-card">
        <div class="agent-top">
          <span class="agent-ico">${escHtml(a.icon)}</span>
          <div class="agent-info">
            <strong title="${escHtml(name)}">${escHtml(name)}</strong>
            <small>${escHtml(a.id)} · ${escHtml(a.division)}</small>
          </div>
        </div>
        <div class="agent-foot">
          <span class="pill ${isOk ? 'ok' : ''}">${escHtml(a.live ? a.liveStatus : t(locale, 'agentStatusStandby'))}</span>
          <button type="button" class="btn primary xs" data-wake-agent="${escHtml(a.id)}">${escHtml(t(locale, 'wakeAgent'))}</button>
        </div>
      </div>
    `;
  }).join('');
  bindTiltCards(grid);
}

function renderRoom() {
  $('btnRoomChat').classList.toggle('active', roomMode === 'chat');
  $('btnRoomBoard').classList.toggle('active', roomMode === 'board');
  const feed = $('roomFeed');
  const list = roomMode === 'chat' ? roomMessages : boardItems;

  if (!list.length) {
    feed.innerHTML = `<div class="empty-state">${escHtml(t(locale, 'roomEmpty'))}</div>`;
    return;
  }

  feed.innerHTML = list.map((m) => {
    const author = m.agent || m.from || m.author || m.role || 'agent';
    const text = decodeEntities(m.message || m.text || m.body || m.title || JSON.stringify(m));
    const ts = m.at || m.createdAt || m.created_at || m.time || '';
    return `
      <div class="room-msg">
        <div class="room-msg-head">
          <strong class="gold">${escHtml(author)}</strong>
          <span class="muted xs">${escHtml(ts ? formatDateShort(ts) : '')}</span>
        </div>
        <div class="room-msg-body">${escHtml(text)}</div>
      </div>
    `;
  }).join('');
}

function renderA2aResult() {
  const box = $('a2aResult');
  const pill = $('a2aStatusPill');
  if (!lastA2aResult) {
    pill.textContent = 'A2A';
    pill.className = 'pill';
    box.innerHTML = `<div class="empty-state">${escHtml(t(locale, 'a2aNotChecked'))}</div>`;
    return;
  }
  if (lastA2aResult.ok && lastA2aResult.card) {
    pill.textContent = 'A2A ✅';
    pill.className = 'pill ok';
    const c = lastA2aResult.card;
    const skills = Array.isArray(c.skills) ? c.skills : [];
    box.innerHTML = `
      <div class="head-group">
        <strong>${escHtml(c.name || t(locale, 'a2aFound'))}</strong>
        <span class="pill ok">${escHtml(c.version || 'v1')}</span>
      </div>
      <p class="muted">${escHtml(c.description || '')}</p>
      <div class="telemetry-chips" style="margin-top:8px">
        ${skills.slice(0, 8).map((s) => `<span class="chip">${escHtml(s.name || s.id || '')}</span>`).join('')}
      </div>
      <pre>${escHtml(JSON.stringify(c, null, 2).slice(0, 1400))}</pre>
    `;
  } else {
    pill.textContent = lastA2aResult.status ? `HTTP ${lastA2aResult.status}` : 'A2A';
    pill.className = 'pill warn';
    box.innerHTML = `
      <div><strong>${escHtml(t(locale, 'a2aUnavailable'))}</strong></div>
      <p class="muted">${escHtml(lastA2aResult.url)} — ${escHtml(lastA2aResult.error || '')}</p>
      <pre>${escHtml(JSON.stringify(lastA2aResult, null, 2))}</pre>
    `;
  }
}

// === TAB 3: LIVE CATALOG RENDERERS ===
function updateSortHeaders() {
  const cols = [
    ['thStore', 'name', 'colStore'],
    ['thProducts', 'products', 'colProducts'],
    ['thKind', 'kind', 'colKind'],
    ['thLastCrawl', 'lastCrawl', 'colLastCrawl'],
    ['thStatus', 'status', 'colStatus'],
  ];
  for (const [id, key, labelKey] of cols) {
    const arrow = storeSort.key === key ? (storeSort.dir === 'asc' ? ' ▲' : ' ▼') : '';
    $(id).textContent = `${t(locale, labelKey)}${arrow}`;
  }
}

function renderCatalog() {
  updateSortHeaders();
  const stores = syncData?.stores || [];
  const activeCount = stores.filter((s) => s.products > 0).length;
  const emptyCount = stores.filter((s) => s.products <= 0).length;
  $('storesSummaryPill').textContent = `${activeCount}/${stores.length} (${emptyCount} empty)`;

  $('btnStoreFilterAll').classList.toggle('active', storeFilter === 'all');
  $('btnStoreFilterActive').classList.toggle('active', storeFilter === 'active');
  $('btnStoreFilterEmpty').classList.toggle('active', storeFilter === 'empty');

  const q = storeSearch.trim().toLowerCase();
  const filtered = stores
    .filter((s) => {
      if (storeFilter === 'active' && s.products <= 0) return false;
      if (storeFilter === 'empty' && s.products > 0) return false;
      if (!q) return true;
      return (
        s.nameAr.toLowerCase().includes(q) ||
        s.nameEn.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.domain.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const mul = storeSort.dir === 'asc' ? 1 : -1;
      if (storeSort.key === 'products' || storeSort.key === 'status') {
        return (a.products - b.products) * mul;
      }
      if (storeSort.key === 'lastCrawl') {
        return String(a.lastCrawl || '').localeCompare(String(b.lastCrawl || '')) * mul;
      }
      if (storeSort.key === 'kind') {
        return a.kind.localeCompare(b.kind) * mul;
      }
      const na = locale === 'ar' ? a.nameAr : a.nameEn;
      const nb = locale === 'ar' ? b.nameAr : b.nameEn;
      return na.localeCompare(nb) * mul;
    });

  const tbody = $('storesTbody');
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state">${escHtml(t(locale, 'noDealsYet'))}</div></td></tr>`;
  } else {
    tbody.innerHTML = filtered.map((s) => {
      const isEmpty = s.products <= 0;
      const name = locale === 'ar' ? s.nameAr : s.nameEn;
      return `
        <tr class="${isEmpty ? 'row-empty' : ''}">
          <td>
            <strong>${escHtml(name)}</strong>
            <div class="muted xs">${escHtml(s.domain || s.slug)}</div>
          </td>
          <td><strong class="${isEmpty ? '' : 'gold'}">${s.products.toLocaleString('en-US')}</strong></td>
          <td><span class="chip">${escHtml(s.kind)}</span></td>
          <td class="muted xs">${escHtml(formatDateShort(s.lastCrawl))}</td>
          <td>
            <span class="pill ${isEmpty ? 'warn' : 'ok'}">${escHtml(t(locale, isEmpty ? 'statusEmpty' : 'statusActive'))}</span>
          </td>
          <td>
            ${
              isEmpty
                ? `<button type="button" class="btn warn xs" data-wake-agent="availability" data-wake-reason="Empty store: ${escHtml(s.slug)}">${escHtml(t(locale, 'wakeAvailability'))}</button>`
                : `<button type="button" class="btn ghost xs" data-wake-agent="crawler" data-wake-reason="Refresh store: ${escHtml(s.slug)}">⚡ ${escHtml(s.slug)}</button>`
            }
          </td>
        </tr>
      `;
    }).join('');
  }

  // Homepage Deals Preview
  $('btnDealsBest').classList.toggle('active', dealsMode === 'best');
  $('btnDealsNewest').classList.toggle('active', dealsMode === 'newest');
  const deals = dealsMode === 'best' ? (syncData?.homeDeals?.best || []) : (syncData?.homeDeals?.newest || []);
  const grid = $('dealsGrid');
  if (!deals.length) {
    grid.innerHTML = `<div class="empty-state">${escHtml(t(locale, 'noDealsYet'))}</div>`;
  } else {
    grid.innerHTML = deals.map((d) => {
      const title = decodeEntities(locale === 'ar' ? (d.titleAr || d.titleEn) : (d.titleEn || d.titleAr));
      const storeLabel = locale === 'ar' ? (d.storeNameAr || d.storeSlug) : (d.storeNameEn || d.storeSlug);
      const disc = Math.round(d.discountPct || 0);
      const href = safeHttps(d.safqaUrl);
      const media = d.image
        ? `<img src="${escHtml(d.image)}" alt="${escHtml(title)}" loading="lazy" />`
        : `<span style="font-size:36px">🛒</span>`;
      return `
        <article class="deal-card tilt-card">
          <div class="deal-media">
            ${media}
            ${disc > 0 ? `<span class="deal-disc-badge">-${disc}% ${escHtml(t(locale, 'offLabel'))}</span>` : ''}
          </div>
          <div class="deal-body">
            <div class="deal-title" title="${escHtml(title)}">${escHtml(title)}</div>
            <div class="deal-price-row">
              <span class="deal-price">${d.priceEgp.toLocaleString('en-US')} ${escHtml(t(locale, 'egpCurrency'))}</span>
              ${d.listPriceEgp > d.priceEgp ? `<span class="deal-list-price">${d.listPriceEgp.toLocaleString('en-US')}</span>` : ''}
            </div>
            <div class="deal-foot">
              <span class="chip">${escHtml(storeLabel || 'Safqa')}</span>
              <a class="btn primary xs" href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">${escHtml(t(locale, 'openOnSafqa'))}</a>
            </div>
          </div>
        </article>
      `;
    }).join('');
    bindTiltCards(grid);
  }
}

// === TAB 4: 90 FEATURES RENDERERS ===
function persistDisabled() {
  localStorage.setItem(LS.disabled, JSON.stringify([...disabled]));
}

function applyFeaturePreset(presetId) {
  disabled = new Set(getDisabledForPreset(presetId));
  persistDisabled();
  renderFeatures();
  renderCockpit();
  showToast(t(locale, 'toastPresetApplied'), 'ok');
}

function renderDomains() {
  const el = $('domainTabs');
  const items = [
    { id: 'all', icon: '⚡', label: t(locale, 'allDomains') },
    ...DOMAINS.map((d) => ({
      id: d.id,
      icon: d.icon,
      label: `${locale === 'ar' ? d.ar : d.en} (${FEATURES_90.filter((f) => f.domain === d.id && !disabled.has(f.id)).length}/10)`,
    })),
  ];
  el.innerHTML = items
    .map((d) => `<button type="button" class="tab ${activeDomain === d.id ? 'on' : ''}" data-dom="${d.id}">${d.icon} ${escHtml(d.label)}</button>`)
    .join('');
  for (const b of el.querySelectorAll('[data-dom]')) {
    b.onclick = () => {
      activeDomain = b.dataset.dom;
      renderDomains();
      renderFeatures();
    };
  }
}

function renderFeatures() {
  const activeCount = FEATURES_90.length - disabled.size;
  $('featuresActivePill').textContent = `${activeCount}/${FEATURES_90.length}`;
  $('vFeatures').textContent = `${activeCount}/${FEATURES_90.length}`;
  $('badgeFeatures').textContent = `${activeCount}/${FEATURES_90.length}`;

  const q = featSearch.trim().toLowerCase();
  const list = FEATURES_90.filter(
    (f) =>
      (activeDomain === 'all' || f.domain === activeDomain) &&
      (!q || f.ar.toLowerCase().includes(q) || f.en.toLowerCase().includes(q) || f.id.includes(q) || String(f.num) === q),
  );

  const grid = $('featGrid');
  grid.innerHTML = list.map((f) => {
    const on = !disabled.has(f.id);
    return `
      <label class="feat ${on ? '' : 'off'}">
        <span>${f.icon} <b>#${f.num}</b> ${escHtml(locale === 'ar' ? f.ar : f.en)}</span>
        <input type="checkbox" data-fid="${f.id}" ${on ? 'checked' : ''} />
      </label>
    `;
  }).join('');

  for (const chk of grid.querySelectorAll('[data-fid]')) {
    chk.onchange = () => {
      if (chk.checked) disabled.delete(chk.dataset.fid);
      else disabled.add(chk.dataset.fid);
      persistDisabled();
      renderDomains();
      renderFeatures();
      renderDiagnosticsSummary();
    };
  }
}

// === TAB 5: SYSTEM, MCP TOOLS, OFFLINE QUEUE, DIAGNOSTICS ===
function renderMcpTools() {
  const el = $('mcpToolsList');
  if (!mcpTools.length) {
    el.innerHTML = `<div class="empty-state" style="grid-column:1/-1">${escHtml(t(locale, 'mcpToolsEmpty'))}</div>`;
    return;
  }
  el.innerHTML = mcpTools.map((tool) => `
    <div class="tool-chip">
      <strong>${escHtml(tool.name)}</strong>
      <small class="muted">${escHtml(tool.description || 'Authorized MCP tool')}</small>
    </div>
  `).join('');
}

function renderOfflineQueue() {
  const items = offlineQueue.list();
  $('queueCountBadge').textContent = String(items.length);
  $('sQueueMini').textContent = `${items.length} ${t(locale, 'queuePending')}`;
  const bq = $('badgeQueue');
  bq.textContent = String(items.length);
  bq.hidden = items.length === 0;

  const list = $('queueList');
  if (!items.length) {
    list.innerHTML = `<div class="empty-state">${escHtml(t(locale, 'queueEmpty'))}</div>`;
    return;
  }

  list.innerHTML = items.map((item) => `
    <div class="queue-item">
      <div class="finding-top">
        <strong>${escHtml(item.label || item.type)}</strong>
        <button type="button" class="btn ghost xs" data-q-remove="${escHtml(item.id)}">✕</button>
      </div>
      <div class="muted xs">
        ${escHtml(item.type)} · ${escHtml(formatDateShort(item.createdAt))}
        ${item.attempts ? ` · retries: ${item.attempts}` : ''}
        ${item.lastError ? ` · ${escHtml(item.lastError)}` : ''}
      </div>
    </div>
  `).join('');

  for (const btn of list.querySelectorAll('[data-q-remove]')) {
    btn.onclick = () => {
      offlineQueue.remove(btn.dataset.qRemove);
      renderOfflineQueue();
    };
  }
}

function renderDiagnosticsSummary() {
  const el = $('diagSummary');
  const osDet = detectSystemLocale();
  const chips = [
    `v${APP_VERSION}`,
    `Theme: ${theme}`,
    `Locale: ${locale.toUpperCase()} (OS: ${osDet.toUpperCase()})`,
    `Features: ${FEATURES_90.length - disabled.size}/90`,
    `Queue: ${offlineQueue.size()}`,
    `MCP: ${syncData?.mcpConnected ? 'Connected' : 'Read-Only'}`,
  ];
  el.innerHTML = chips.map((c) => `<span class="chip">${escHtml(c)}</span>`).join('');
}

function renderAll() {
  renderCockpit();
  renderAgents();
  renderRoom();
  renderA2aResult();
  renderCatalog();
  renderDomains();
  renderFeatures();
  renderMcpTools();
  renderOfflineQueue();
  renderDiagnosticsSummary();
}

// === ACTIONS: SYNC, MCP, WAKE AGENT, CHAT, QUEUE REPLAY ===
async function runSync({ silent = false } = {}) {
  const btn = $('btnSync');
  btn.disabled = true;
  btn.textContent = t(locale, 'syncing');
  try {
    const token = getToken();
    const data = await syncAll({ token });
    if (data.online) {
      syncData = data;
      try {
        localStorage.setItem(LS.cache, JSON.stringify(data));
      } catch {
        // Ignore cache quota errors
      }
      if (!silent) showToast(t(locale, 'toastSyncDone'), 'ok');
    } else if (!silent) {
      showToast(t(locale, 'toastSyncOffline'), 'warn');
    }
    renderAll();
    if (data.mcpConnected && activeTab === 'agents') {
      await refreshFleetAndRoom({ silent: true });
    }
  } finally {
    btn.disabled = false;
    btn.textContent = t(locale, 'syncNow');
  }
}

async function executeQueuedAction(item) {
  const token = getToken();
  if (!isValidMcpToken(token)) return { ok: false, error: 'missing_valid_mcp_token' };
  if (item.type === 'agents_run') {
    return mcpAgentsRun({ token, agent: item.payload.agent, reason: item.payload.reason });
  }
  if (item.type === 'team_chat_send') {
    return mcpTeamChat({ token, action: 'send', message: item.payload.message });
  }
  return { ok: false, error: `unknown_action_${item.type}` };
}

async function wakeAgent(agentId, reason = '') {
  if (!agentId) return;
  if (!isBrowserOnline()) {
    offlineQueue.enqueue({
      type: 'agents_run',
      label: `Wake ${agentId}`,
      payload: { agent: agentId, reason },
    });
    renderOfflineQueue();
    showToast(`${t(locale, 'toastQueuedOffline')} (${agentId})`, 'warn');
    return;
  }
  const token = getToken();
  if (!isValidMcpToken(token)) {
    showToast(t(locale, 'toastNeedToken'), 'warn');
    switchTab('system');
    $('mcpInput').focus();
    return;
  }
  const res = await mcpAgentsRun({ token, agent: agentId, reason });
  if (res.ok) {
    showToast(`${t(locale, 'toastAgentWoke')}: ${agentId}`, 'ok');
  } else if (res.status === 0) {
    offlineQueue.enqueue({
      type: 'agents_run',
      label: `Wake ${agentId}`,
      payload: { agent: agentId, reason },
    });
    renderOfflineQueue();
    showToast(`${t(locale, 'toastQueuedOffline')} (${agentId})`, 'warn');
  } else {
    showToast(`${agentId}: ${res.error || 'Error'}`, 'warn');
  }
}

async function sendRoomMessage(message) {
  const text = String(message || '').trim();
  if (!text) return;
  if (!isBrowserOnline()) {
    offlineQueue.enqueue({
      type: 'team_chat_send',
      label: `Room: ${text.slice(0, 36)}`,
      payload: { message: text },
    });
    renderOfflineQueue();
    $('roomInput').value = '';
    $('roomChars').textContent = '0 / 1500';
    showToast(t(locale, 'toastQueuedOffline'), 'warn');
    return;
  }
  const token = getToken();
  if (!isValidMcpToken(token)) {
    showToast(t(locale, 'toastNeedToken'), 'warn');
    switchTab('system');
    $('mcpInput').focus();
    return;
  }
  const res = await mcpTeamChat({ token, action: 'send', message: text });
  if (res.ok) {
    $('roomInput').value = '';
    $('roomChars').textContent = '0 / 1500';
    showToast(t(locale, 'toastMessageSent'), 'ok');
    await refreshRoom({ silent: true });
  } else if (res.status === 0) {
    offlineQueue.enqueue({
      type: 'team_chat_send',
      label: `Room: ${text.slice(0, 36)}`,
      payload: { message: text },
    });
    renderOfflineQueue();
    showToast(t(locale, 'toastQueuedOffline'), 'warn');
  } else {
    showToast(res.error || 'Failed to send message', 'warn');
  }
}

async function refreshRoom({ silent = false } = {}) {
  const token = getToken();
  if (!isValidMcpToken(token)) {
    if (!silent) showToast(t(locale, 'toastNeedToken'), 'warn');
    return;
  }
  const [chatRes, boardRes] = await Promise.all([
    mcpTeamChat({ token, action: 'read', limit: 40 }),
    mcpBoardRead({ token, limit: 30 }),
  ]);
  if (chatRes.ok) {
    const d = chatRes.data;
    roomMessages = Array.isArray(d) ? d : Array.isArray(d?.messages) ? d.messages : d?.text ? [{ agent: 'room', message: d.text }] : [];
  }
  if (boardRes.ok) {
    const b = boardRes.data;
    boardItems = Array.isArray(b) ? b : Array.isArray(b?.items) ? b.items : Array.isArray(b?.tasks) ? b.tasks : b?.text ? [{ agent: 'board', message: b.text }] : [];
  }
  renderRoom();
}

async function refreshFleetAndRoom({ silent = false } = {}) {
  const token = getToken();
  if (!isValidMcpToken(token)) {
    if (!silent) showToast(t(locale, 'toastNeedToken'), 'warn');
    return;
  }
  const statusRes = await mcpAgentsStatus({ token });
  if (statusRes.ok && statusRes.data) {
    const raw = statusRes.data;
    const arr = Array.isArray(raw) ? raw : Array.isArray(raw.agents) ? raw.agents : [];
    liveAgentsMap.clear();
    for (const a of arr) {
      const id = a.id || a.agent || a.slug;
      if (id) liveAgentsMap.set(String(id), a);
    }
    updateMcpBadges(true);
    renderAgents();
  }
  await refreshRoom({ silent: true });
}

async function replayOfflineQueue({ silent = false } = {}) {
  if (offlineQueue.size() === 0) return;
  if (!isBrowserOnline()) {
    if (!silent) showToast(t(locale, 'offlineStatus'), 'warn');
    return;
  }
  const summary = await offlineQueue.replay(executeQueuedAction);
  renderOfflineQueue();
  if (!silent || summary.succeeded > 0) {
    showToast(`${t(locale, 'toastQueueReplayed')}: ${summary.succeeded}/${summary.total}`, summary.failed ? 'warn' : 'ok');
  }
}

// === FILE EXPORT / IMPORT HELPERS ===
function downloadJson(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(t(locale, 'toastExported'), 'ok');
}

function exportFeaturesJson() {
  downloadJson('safqa-hub-pro-features-v2.json', {
    app: 'safqa-hub-pro',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    totalFeatures: FEATURES_90.length,
    enabledCount: FEATURES_90.length - disabled.size,
    disabledIds: [...disabled],
  });
}

function exportDiagnosticsJson() {
  downloadJson('safqa-hub-pro-diagnostics-v2.json', {
    app: 'safqa-hub-pro',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    locale,
    detectedOsLocale: detectSystemLocale(),
    theme,
    online: isBrowserOnline(),
    autoSyncMs,
    mcpTokenPresent: Boolean(getToken()),
    mcpTokenValidFormat: isValidMcpToken(getToken()),
    mcpConnected: Boolean(syncData?.mcpConnected),
    mcpToolsCount: mcpTools.length,
    featuresEnabled: FEATURES_90.length - disabled.size,
    featuresTotal: FEATURES_90.length,
    offlineQueueSize: offlineQueue.size(),
    lastSync: syncData
      ? {
          at: syncData.at,
          latencyMs: syncData.latencyMs,
          apiOk: syncData.apiOk,
          db: syncData.db,
          products: syncData.products,
          offers: syncData.offers,
          activeStores: syncData.activeStores,
          totalStores: syncData.totalStores,
          emptyStores: syncData.emptyStores?.map((s) => s.slug) || [],
          nexusScore: syncData.nexusScore,
          nexusStatus: syncData.nexusStatus,
          findingsCount: syncData.findings?.length || 0,
          timelineCount: syncData.timeline?.length || 0,
        }
      : null,
    lastA2aResult,
  });
}

// === COMMAND PALETTE (Ctrl/Cmd+K) ===
function buildPaletteCommands() {
  const cmds = [
    { cat: t(locale, 'paletteCatNav'), icon: '⚡', label: t(locale, 'tabCockpit'), run: () => switchTab('cockpit') },
    { cat: t(locale, 'paletteCatNav'), icon: '🤖', label: t(locale, 'tabAgents'), run: () => switchTab('agents') },
    { cat: t(locale, 'paletteCatNav'), icon: '🛒', label: t(locale, 'tabCatalog'), run: () => switchTab('catalog') },
    { cat: t(locale, 'paletteCatNav'), icon: '✨', label: t(locale, 'tabFeatures'), run: () => switchTab('features') },
    { cat: t(locale, 'paletteCatNav'), icon: '⚙️', label: t(locale, 'tabSystem'), run: () => switchTab('system') },

    { cat: t(locale, 'paletteCatActions'), icon: '🔄', label: t(locale, 'syncNow'), run: () => runSync() },
    { cat: t(locale, 'paletteCatActions'), icon: '▶️', label: t(locale, 'queueReplayBtn'), run: () => replayOfflineQueue() },
    { cat: t(locale, 'paletteCatActions'), icon: '🩺', label: t(locale, 'exportDiagnosticsBtn'), run: () => exportDiagnosticsJson() },
    { cat: t(locale, 'paletteCatActions'), icon: '📤', label: t(locale, 'exportConfig'), run: () => exportFeaturesJson() },

    { cat: t(locale, 'paletteCatThemes'), icon: '🌑', label: t(locale, 'themeObsidian'), run: () => applyTheme('obsidian') },
    { cat: t(locale, 'paletteCatThemes'), icon: '🤍', label: t(locale, 'themePearl'), run: () => applyTheme('pearl') },
    { cat: t(locale, 'paletteCatThemes'), icon: '💚', label: t(locale, 'themeCyber'), run: () => applyTheme('cyber') },

    { cat: t(locale, 'paletteCatPresets'), icon: '⚡', label: t(locale, 'presetAll'), run: () => { applyFeaturePreset('all'); switchTab('features'); } },
    { cat: t(locale, 'paletteCatPresets'), icon: '🎯', label: t(locale, 'presetExecutive'), run: () => { applyFeaturePreset('executive'); switchTab('features'); } },
    { cat: t(locale, 'paletteCatPresets'), icon: '📡', label: t(locale, 'presetOffline'), run: () => { applyFeaturePreset('offline'); switchTab('features'); } },
  ];

  for (const ag of getMergedAgents()) {
    cmds.push({
      cat: t(locale, 'paletteCatAgents'),
      icon: ag.icon,
      label: `${locale === 'ar' ? ag.ar : ag.en} (${ag.id})`,
      run: () => wakeAgent(ag.id, 'Command Palette'),
    });
  }
  return cmds;
}

function renderPaletteList() {
  const q = $('paletteInput').value.trim().toLowerCase();
  const all = buildPaletteCommands();
  paletteItems = all.filter((c) => !q || c.label.toLowerCase().includes(q) || c.cat.toLowerCase().includes(q));
  if (paletteIndex >= paletteItems.length) paletteIndex = 0;

  const list = $('paletteList');
  if (!paletteItems.length) {
    list.innerHTML = `<div class="empty-state">${escHtml(t(locale, 'paletteEmpty'))}</div>`;
    return;
  }

  list.innerHTML = paletteItems.slice(0, 18).map((item, idx) => `
    <button type="button" class="palette-item ${idx === paletteIndex ? 'selected' : ''}" data-pal-idx="${idx}" role="option">
      <span>${escHtml(item.icon)} ${escHtml(item.label)}</span>
      <span class="pill">${escHtml(item.cat)}</span>
    </button>
  `).join('');

  for (const btn of list.querySelectorAll('[data-pal-idx]')) {
    btn.onclick = () => executePaletteItem(Number(btn.dataset.palIdx));
  }
}

function executePaletteItem(idx) {
  const item = paletteItems[idx];
  closePalette();
  if (item) item.run();
}

function openPalette() {
  const overlay = $('paletteOverlay');
  overlay.hidden = false;
  $('paletteInput').value = '';
  paletteIndex = 0;
  renderPaletteList();
  $('paletteInput').focus();
}

function closePalette() {
  $('paletteOverlay').hidden = true;
}

// === 3D GLASS HOVER TILT ===
function bindTiltCards(root = document) {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const card of root.querySelectorAll('.tilt-card')) {
    if (card.dataset.tiltBound) continue;
    card.dataset.tiltBound = '1';
    card.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const rect = card.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rx = (0.5 - py) * 7;
      const ry = (px - 0.5) * 7;
      card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(2px)`;
    });
    card.addEventListener('pointerleave', () => {
      card.style.transform = '';
    });
  }
}

// === EVENT WIRING ===
function bindEvents() {
  // Navigation tabs (sidebar + bottom bar)
  for (const btn of document.querySelectorAll('[data-tab]')) {
    btn.onclick = () => switchTab(btn.dataset.tab);
  }

  // Delegated 1-click Wake Agent buttons across Cockpit, Agents, Catalog
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-wake-agent]');
    if (!btn) return;
    wakeAgent(btn.dataset.wakeAgent, btn.dataset.wakeReason || '');
  });

  // Topbar actions
  $('btnSync').onclick = () => runSync();
  $('autoSyncSelect').onchange = (e) => setAutoSync(Number(e.target.value));
  $('btnQuickTheme').onclick = () => {
    const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    applyTheme(next);
  };
  $('btnOpenPaletteSide').onclick = openPalette;
  $('btnOpenPaletteTop').onclick = openPalette;
  $('btnClosePalette').onclick = closePalette;
  $('paletteOverlay').onclick = (e) => {
    if (e.target === $('paletteOverlay')) closePalette();
  };
  $('paletteInput').oninput = () => {
    paletteIndex = 0;
    renderPaletteList();
  };

  // Global keyboard shortcuts + Electron menu shortcuts
  window.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if ($('paletteOverlay').hidden) openPalette();
      else closePalette();
      return;
    }
    if (!$('paletteOverlay').hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePalette();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const max = Math.min(paletteItems.length, 18);
        if (max) paletteIndex = (paletteIndex + 1) % max;
        renderPaletteList();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const max = Math.min(paletteItems.length, 18);
        if (max) paletteIndex = (paletteIndex - 1 + max) % max;
        renderPaletteList();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        executePaletteItem(paletteIndex);
      }
      return;
    }
    if (mod && e.key >= '1' && e.key <= '5') {
      e.preventDefault();
      switchTab(TABS[Number(e.key) - 1]);
    }
  });

  window.addEventListener('safqa:shortcut', (e) => {
    const detail = e.detail || {};
    if (detail.type === 'palette') {
      if ($('paletteOverlay').hidden) openPalette();
      else closePalette();
    } else if (detail.type === 'sync') {
      runSync();
    } else if (detail.type === 'tab' && detail.tab) {
      switchTab(detail.tab);
    }
  });

  // Tab 2: Agents & Room
  $('agentSearch').oninput = (e) => {
    agentSearch = e.target.value;
    renderAgents();
  };
  $('btnRefreshFleet').onclick = () => refreshFleetAndRoom();
  $('btnRoomChat').onclick = () => {
    roomMode = 'chat';
    renderRoom();
  };
  $('btnRoomBoard').onclick = () => {
    roomMode = 'board';
    renderRoom();
  };
  $('btnRefreshRoom').onclick = () => refreshRoom();
  $('roomInput').oninput = (e) => {
    $('roomChars').textContent = `${e.target.value.length} / 1500`;
  };
  $('roomForm').onsubmit = (e) => {
    e.preventDefault();
    sendRoomMessage($('roomInput').value);
  };

  $('btnDiscoverA2a').onclick = async () => {
    const url = $('a2aUrlInput').value.trim();
    $('btnDiscoverA2a').disabled = true;
    try {
      lastA2aResult = await discoverA2aCard(url);
      renderA2aResult();
      renderDiagnosticsSummary();
    } finally {
      $('btnDiscoverA2a').disabled = false;
    }
  };
  for (const chip of document.querySelectorAll('[data-a2a-url]')) {
    chip.onclick = () => {
      $('a2aUrlInput').value = chip.dataset.a2aUrl;
      $('btnDiscoverA2a').click();
    };
  }

  // Tab 3: Catalog
  $('storeSearch').oninput = (e) => {
    storeSearch = e.target.value;
    renderCatalog();
  };
  $('btnStoreFilterAll').onclick = () => { storeFilter = 'all'; renderCatalog(); };
  $('btnStoreFilterActive').onclick = () => { storeFilter = 'active'; renderCatalog(); };
  $('btnStoreFilterEmpty').onclick = () => { storeFilter = 'empty'; renderCatalog(); };
  for (const btn of document.querySelectorAll('[data-sort]')) {
    btn.onclick = () => {
      const k = btn.dataset.sort;
      storeSort = storeSort.key === k
        ? { key: k, dir: storeSort.dir === 'asc' ? 'desc' : 'asc' }
        : { key: k, dir: k === 'products' ? 'desc' : 'asc' };
      renderCatalog();
    };
  }
  $('btnDealsBest').onclick = () => { dealsMode = 'best'; renderCatalog(); };
  $('btnDealsNewest').onclick = () => { dealsMode = 'newest'; renderCatalog(); };

  // Tab 4: 90 Features
  $('featSearch').oninput = (e) => {
    featSearch = e.target.value;
    renderFeatures();
  };
  $('btnPresetAll').onclick = () => applyFeaturePreset('all');
  $('btnPresetExecutive').onclick = () => applyFeaturePreset('executive');
  $('btnPresetOffline').onclick = () => applyFeaturePreset('offline');
  $('btnExportFeatures').onclick = exportFeaturesJson;
  $('btnImportFeatures').onclick = () => $('importFeaturesFile').click();
  $('importFeaturesFile').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const validIds = new Set(FEATURES_90.map((f) => f.id));
      if (!Array.isArray(parsed.disabledIds)) throw new Error('missing disabledIds');
      disabled = new Set(parsed.disabledIds.filter((id) => validIds.has(id)));
      persistDisabled();
      renderDomains();
      renderFeatures();
      renderDiagnosticsSummary();
      showToast(t(locale, 'toastImported'), 'ok');
    } catch {
      showToast(t(locale, 'toastImportError'), 'warn');
    } finally {
      e.target.value = '';
    }
  };

  // Tab 5: System & Sync
  $('langSelect').onchange = (e) => {
    if (e.target.value === 'auto') {
      localStorage.removeItem(LS.locale);
      locale = detectSystemLocale();
    } else {
      localStorage.setItem(LS.locale, e.target.value);
      locale = e.target.value;
    }
    applyLocale();
  };

  for (const card of document.querySelectorAll('[data-theme-pick]')) {
    card.onclick = () => applyTheme(card.dataset.themePick);
  }

  $('mcpInput').value = getToken();
  $('btnToggleTokVis').onclick = () => {
    const inp = $('mcpInput');
    inp.type = inp.type === 'password' ? 'text' : 'password';
  };
  $('btnSaveTok').onclick = () => {
    const val = $('mcpInput').value.trim();
    if (val && !isValidMcpToken(val)) {
      showToast(t(locale, 'toastTokenInvalid'), 'warn');
      return;
    }
    localStorage.setItem(LS.token, val);
    showToast(t(locale, 'toastTokenSaved'), 'ok');
    runSync();
  };
  $('btnClearTok').onclick = () => {
    localStorage.removeItem(LS.token);
    $('mcpInput').value = '';
    mcpTools = [];
    liveAgentsMap.clear();
    updateMcpBadges(false);
    renderMcpTools();
    renderAgents();
    renderDiagnosticsSummary();
    showToast(t(locale, 'toastTokenCleared'), 'ok');
  };
  $('btnTestMcp').onclick = async () => {
    const token = getToken();
    if (!isValidMcpToken(token)) {
      showToast(t(locale, 'toastTokenInvalid'), 'warn');
      return;
    }
    const res = await mcpPing({ token });
    updateMcpBadges(res.ok);
    showToast(res.ok ? t(locale, 'mcpConnected') : `MCP Ping: ${res.error}`, res.ok ? 'ok' : 'warn');
  };
  $('btnInspectTools').onclick = async () => {
    const token = getToken();
    if (!isValidMcpToken(token)) {
      showToast(t(locale, 'toastNeedToken'), 'warn');
      return;
    }
    const res = await mcpListTools({ token });
    if (res.ok) {
      mcpTools = res.tools;
      updateMcpBadges(true);
      renderMcpTools();
      renderDiagnosticsSummary();
      showToast(`MCP Tools: ${mcpTools.length}`, 'ok');
    } else {
      showToast(`MCP Tools: ${res.error}`, 'warn');
    }
  };

  $('btnReplayQueue').onclick = () => replayOfflineQueue();
  $('btnClearQueue').onclick = () => {
    offlineQueue.clear();
    renderOfflineQueue();
    renderDiagnosticsSummary();
  };
  $('btnExportDiagnostics').onclick = exportDiagnosticsJson;

  // Automatic OfflineQueue replay when connectivity returns!
  window.addEventListener('online', () => {
    updateNetworkStatus();
    replayOfflineQueue({ silent: false });
    runSync({ silent: true });
  });
  window.addEventListener('offline', () => {
    updateNetworkStatus();
  });
}

// === BOOTSTRAP ===
applyTheme(theme);
bindEvents();
bindTiltCards(document);
applyLocale();
setAutoSync(autoSyncMs);
runSync({ silent: true });
