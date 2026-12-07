// Automatic OS System-Language Detection (default = device language, instant RTL/LTR switching)
export const SUPPORTED_LOCALES = ['ar', 'en', 'fr', 'de', 'es', 'tr'];
export const RTL_LOCALES = new Set(['ar']);

export function detectSystemLocale(rawList) {
  const candidates = Array.isArray(rawList) && rawList.length
    ? rawList
    : (typeof navigator !== 'undefined'
        ? [...(navigator.languages || []), navigator.language].filter(Boolean)
        : [Intl.DateTimeFormat().resolvedOptions().locale]);
  for (const tag of candidates) {
    const base = String(tag || '').toLowerCase().split(/[-_]/)[0];
    if (SUPPORTED_LOCALES.includes(base)) return base;
  }
  return 'en';
}

export const DICT = {
  ar: {
    appName: 'صفقة هاب برو',
    subtitle: 'التطبيق المستقل متعدد المنصات (ويندوز · ماك · أندرويد) مع مزامنة حية و90 ميزة',
    syncNow: '🔄 مزامنة حية الآن',
    openWebHub: '🎛️ فتح صفقة هاب',
    openSite: '🛒 فتح موقع صفقة',
    score: 'مؤشر صحة المنظومة',
    products: 'المنتجات الحية',
    stores: 'المتاجر النشطة',
    features: 'ميزات برو المفعّلة',
    searchFeatures: 'ابحث داخل الـ 90 ميزة...',
    allDomains: 'كل الأقسام (90)',
    mcpPlaceholder: 'توكن Safqa MCP (sfq_mcp_...) للمزامنة الكاملة (يُحفظ محلياً فقط)',
    saveToken: '💾 حفظ التوكن',
    systemLang: 'لغة النظام',
  },
  en: {
    appName: 'Safqa Hub Pro',
    subtitle: 'Standalone Cross-Platform App (Windows · macOS · Android) with Live Sync & 90 Features',
    syncNow: '🔄 Live Sync Now',
    openWebHub: '🎛️ Open Safqa Hub',
    openSite: '🛒 Open Safqa Site',
    score: 'Ecosystem Health',
    products: 'Live Products',
    stores: 'Active Stores',
    features: 'Active Pro Features',
    searchFeatures: 'Search across all 90 features...',
    allDomains: 'All Domains (90)',
    mcpPlaceholder: 'Safqa MCP Token (sfq_mcp_...) for live control (stored locally only)',
    saveToken: '💾 Save Token',
    systemLang: 'System Language',
  },
  fr: {
    appName: 'Safqa Hub Pro',
    subtitle: 'Application autonome multiplateforme (Windows · macOS · Android) avec 90 fonctionnalités',
    syncNow: '🔄 Synchroniser',
    openWebHub: '🎛️ Ouvrir Safqa Hub',
    openSite: '🛒 Ouvrir Safqa',
    score: 'Santé du système',
    products: 'Produits en direct',
    stores: 'Boutiques actives',
    features: 'Fonctionnalités actives',
    searchFeatures: 'Rechercher parmi les 90 fonctionnalités...',
    allDomains: 'Tous (90)',
    mcpPlaceholder: 'Jeton Safqa MCP (sfq_mcp_...) stocké localement',
    saveToken: '💾 Enregistrer',
    systemLang: 'Langue système',
  },
  de: {
    appName: 'Safqa Hub Pro',
    subtitle: 'Plattformübergreifende App (Windows · macOS · Android) mit Live-Sync & 90 Funktionen',
    syncNow: '🔄 Jetzt synchronisieren',
    openWebHub: '🎛️ Safqa Hub öffnen',
    openSite: '🛒 Safqa öffnen',
    score: 'Systemstatus',
    products: 'Live-Produkte',
    stores: 'Aktive Shops',
    features: 'Aktive Funktionen',
    searchFeatures: 'In 90 Funktionen suchen...',
    allDomains: 'Alle (90)',
    mcpPlaceholder: 'Safqa MCP-Token (sfq_mcp_...) lokal gespeichert',
    saveToken: '💾 Speichern',
    systemLang: 'Systemsprache',
  },
  es: {
    appName: 'Safqa Hub Pro',
    subtitle: 'Aplicación multiplataforma (Windows · macOS · Android) con sincronización y 90 funciones',
    syncNow: '🔄 Sincronizar ahora',
    openWebHub: '🎛️ Abrir Safqa Hub',
    openSite: '🛒 Abrir Safqa',
    score: 'Salud del ecosistema',
    products: 'Productos en vivo',
    stores: 'Tiendas activas',
    features: 'Funciones activas',
    searchFeatures: 'Buscar entre 90 funciones...',
    allDomains: 'Todos (90)',
    mcpPlaceholder: 'Token Safqa MCP (sfq_mcp_...) guardado localmente',
    saveToken: '💾 Guardar',
    systemLang: 'Idioma del sistema',
  },
  tr: {
    appName: 'Safqa Hub Pro',
    subtitle: 'Çapraz Platform Uygulama (Windows · macOS · Android) — Canlı Senkronizasyon ve 90 Özellik',
    syncNow: '🔄 Şimdi Eşitle',
    openWebHub: '🎛️ Safqa Hub Aç',
    openSite: '🛒 Safqa Aç',
    score: 'Sistem Sağlığı',
    products: 'Canlı Ürünler',
    stores: 'Aktif Mağazalar',
    features: 'Aktif Özellikler',
    searchFeatures: '90 özellik içinde ara...',
    allDomains: 'Tümü (90)',
    mcpPlaceholder: 'Safqa MCP Anahtarı (sfq_mcp_...) yerel saklanır',
    saveToken: '💾 Kaydet',
    systemLang: 'Sistem Dili',
  },
};

export function t(locale, key) {
  return (DICT[locale] || DICT.en)[key] || DICT.en[key] || key;
}
