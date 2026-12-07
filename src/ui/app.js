import { detectSystemLocale, RTL_LOCALES, SUPPORTED_LOCALES, t } from '../i18n/system-locale.mjs';
import { DOMAINS, FEATURES_90 } from '../features/registry-90.mjs';
import { syncAll } from '../sync/sync-engine.mjs';

const LS_LOCALE = 'safqa.hubpro.locale';
const LS_TOKEN = 'safqa.hubpro.mcp';
const LS_DISABLED = 'safqa.hubpro.disabled';

let locale = localStorage.getItem(LS_LOCALE) || detectSystemLocale();
let activeDomain = 'all';
let search = '';
let disabled = new Set(JSON.parse(localStorage.getItem(LS_DISABLED) || '[]'));

function applyLocale() {
  document.documentElement.lang = locale;
  document.documentElement.dir = RTL_LOCALES.has(locale) ? 'rtl' : 'ltr';
  document.getElementById('appTitle').textContent = t(locale, 'appName');
  document.getElementById('appSub').textContent = t(locale, 'subtitle');
  document.getElementById('btnSync').textContent = t(locale, 'syncNow');
  document.getElementById('linkHub').textContent = t(locale, 'openWebHub');
  document.getElementById('linkSite').textContent = t(locale, 'openSite');
  document.getElementById('kScore').textContent = t(locale, 'score');
  document.getElementById('kProducts').textContent = t(locale, 'products');
  document.getElementById('kStores').textContent = t(locale, 'stores');
  document.getElementById('kFeatures').textContent = t(locale, 'features');
  document.getElementById('featSearch').placeholder = t(locale, 'searchFeatures');
  document.getElementById('mcpInput').placeholder = t(locale, 'mcpPlaceholder');
  document.getElementById('btnSaveTok').textContent = t(locale, 'saveToken');
  renderDomains();
  renderFeatures();
}

function renderDomains() {
  const el = document.getElementById('domainTabs');
  const items = [{ id: 'all', icon: '⚡', label: t(locale, 'allDomains') }, ...DOMAINS.map((d) => ({ id: d.id, icon: d.icon, label: locale === 'ar' ? d.ar : d.en }))];
  el.innerHTML = items.map((d) => `<button type="button" class="tab ${activeDomain === d.id ? 'on' : ''}" data-dom="${d.id}">${d.icon} ${d.label}</button>`).join('');
  for (const b of el.querySelectorAll('[data-dom]')) {
    b.onclick = () => { activeDomain = b.dataset.dom; renderDomains(); renderFeatures(); };
  }
}

function renderFeatures() {
  const q = search.trim().toLowerCase();
  const list = FEATURES_90.filter((f) => (activeDomain === 'all' || f.domain === activeDomain) && (!q || f.ar.toLowerCase().includes(q) || f.en.toLowerCase().includes(q) || f.id.includes(q)));
  document.getElementById('vFeatures').textContent = `${FEATURES_90.length - disabled.size}/${FEATURES_90.length}`;
  const grid = document.getElementById('featGrid');
  grid.innerHTML = list.map((f) => {
    const on = !disabled.has(f.id);
    return `<label class="feat ${on ? '' : 'off'}"><span>${f.icon} <b>#${f.num}</b> ${locale === 'ar' ? f.ar : f.en}</span><input type="checkbox" data-fid="${f.id}" ${on ? 'checked' : ''} /></label>`;
  }).join('');
  for (const chk of grid.querySelectorAll('[data-fid]')) {
    chk.onchange = () => {
      if (chk.checked) disabled.delete(chk.dataset.fid);
      else disabled.add(chk.dataset.fid);
      localStorage.setItem(LS_DISABLED, JSON.stringify([...disabled]));
      renderFeatures();
    };
  }
}

async function runSync() {
  const btn = document.getElementById('btnSync');
  btn.disabled = true;
  try {
    const token = localStorage.getItem(LS_TOKEN) || '';
    const data = await syncAll({ token });
    document.getElementById('vScore').textContent = data.nexusScore != null ? `${data.nexusScore}/100` : '—';
    document.getElementById('sScore').textContent = data.nexusStatus;
    document.getElementById('vProducts').textContent = data.products.toLocaleString('en-US');
    document.getElementById('sOffers').textContent = `${data.offers.toLocaleString('en-US')} offers`;
    document.getElementById('vStores').textContent = `${data.activeStores}/${data.totalStores}`;
    document.getElementById('sDb').textContent = `DB: ${data.db}`;
    document.getElementById('sSyncAt').textContent = new Date(data.at).toLocaleTimeString();
    const badge = document.getElementById('mcpBadge');
    badge.textContent = data.mcpConnected ? 'MCP ✅' : 'MCP (Read-Only)';
    badge.className = `pill ${data.mcpConnected ? 'ok' : ''}`;
  } finally {
    btn.disabled = false;
  }
}

const langSel = document.getElementById('langSelect');
langSel.innerHTML = `<option value="auto">🌐 Auto (${detectSystemLocale().toUpperCase()})</option>` + SUPPORTED_LOCALES.map((l) => `<option value="${l}">${l.toUpperCase()}</option>`).join('');
langSel.value = localStorage.getItem(LS_LOCALE) || 'auto';
langSel.onchange = () => {
  if (langSel.value === 'auto') { localStorage.removeItem(LS_LOCALE); locale = detectSystemLocale(); }
  else { localStorage.setItem(LS_LOCALE, langSel.value); locale = langSel.value; }
  applyLocale();
};

document.getElementById('featSearch').oninput = (e) => { search = e.target.value; renderFeatures(); };
document.getElementById('btnSync').onclick = runSync;
document.getElementById('btnSaveTok').onclick = () => {
  localStorage.setItem(LS_TOKEN, document.getElementById('mcpInput').value.trim());
  runSync();
};

applyLocale();
runSync();
