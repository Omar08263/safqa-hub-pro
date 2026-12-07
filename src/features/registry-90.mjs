// 90 Real, Categorized Pro Features (9 Domains x 10 Features = 90) + 3 Quick Presets
export const DOMAINS = [
  { id: 'sync', icon: '🔄', ar: 'المزامنة والقيادة', en: 'Sync & Sovereign Command' },
  { id: 'agents', icon: '🤖', ar: 'أسطول الوكلاء (27+)', en: '27+ AI Agent Fleet' },
  { id: 'federation', icon: '🌐', ar: 'فيدرالية A2A وMCP', en: 'A2A & MCP Federation' },
  { id: 'catalog', icon: '🛒', ar: 'الكتالوج وكشف الخصم', en: 'Catalog & Price Truth' },
  { id: 'qa', icon: '👁️', ar: 'المتسوّق الشبح والجودة', en: 'Visual Ghost-Shopper QA' },
  { id: 'security', icon: '🛡️', ar: 'الأمان والحوكمة', en: 'Zero-Trust Governance' },
  { id: 'community', icon: '👥', ar: 'المجتمع والنشرة', en: 'Community & Broadcast' },
  { id: 'native', icon: '💻', ar: 'التطبيق الأصلي ولغة النظام', en: 'Native OS & Auto Locale' },
  { id: 'devops', icon: '⚙️', ar: 'المصنع وحلبة النماذج', en: 'Foundry, Arena & CI/CD' },
];

const RAW = {
  sync: [
    ['مزامنة لحظية مع صفقة هاب', 'Real-time Safqa Hub sync'],
    ['مؤشر صحة OODA الحي 0–100', 'Live OODA 0–100 health gauge'],
    ['طابور أوامر أوفلاين متزامن', 'Offline command queue replay'],
    ['حفظ لقطات Git الزمنية', 'Git-native time-travel snapshots'],
    ['مزامنة إعدادات المزايا عبر الأجهزة', 'Cross-device settings sync'],
    ['بث حالة الـ API وTurso', 'Live Edge API & Turso telemetry'],
    ['استعادة تلقائية عند انقطاع الشبكة', 'Auto-reconnect & exponential backoff'],
    ['سجل فروقات التزامن', 'Sync diff inspection log'],
    ['ملخص تنفيذي يومي موحّد', 'Unified executive daily brief'],
    ['مفتاح تحديث شامل بضغطة واحدة', 'One-tap global refresh'],
  ],
  agents: [
    ['تشغيل فوري لأي وكيل من الـ 27', 'Instant wake for all 27 agents'],
    ['مراقبة طابور OrgDO الحي', 'Live OrgDO queue monitor'],
    ['مجلس الوكلاء التشاوري', 'Multi-agent Council orchestration'],
    ['بوابة رفض الناقد الذكي', 'Naqid critic veto gate'],
    ['توزيع مهام الشيف التلقائي', 'Chief team-room task delegation'],
    ['رِواق الوكلاء المباشر', 'Live Agents Room messaging'],
    ['تعديل شخصيات الوكلاء', 'Custom agent persona editor'],
    ['مؤشر أداء ونقاط ثقة لكل وكيل', 'Per-agent Trust Score meter'],
    ['وضع المحاكاة الآمنة (Shadow)', 'Safe Shadow / Dry-Run mode'],
    ['سجل قرارات الوكلاء المفصّل', 'Detailed agent action ledger'],
  ],
  federation: [
    ['بطاقة A2A العالمية (/.well-known/agent.json)', 'Public Linux Foundation A2A Card'],
    ['اكتشاف تلقائي للوكلاء الخارجيين', 'External A2A agent auto-discovery'],
    ['خادم MCP ثنائي الاتجاه', 'Bidirectional Streamable HTTP MCP'],
    ['عميل MCP لربط خوادم خارجية', 'External MCP server connector'],
    ['تشفير توكنات الوكلاء بـ AES-GCM', 'AES-GCM sealed external tokens'],
    ['بوابة Webhooks موقّعة لـ n8n', 'Signed Webhooks for n8n/Activepieces'],
    ['متجر حزم Agent Packs المفتوح', 'Open-source Agent Pack registry'],
    ['ربط Ollama المحلي عبر Cloudflare Tunnel', 'Local Ollama tunnel bridge'],
    ['عزل صلاحيات الوكيل الخارجي', 'Role-scoped external permissions'],
    ['حماية SSRF ضد العناوين الداخلية', 'Strict SSRF guard for remote URLs'],
  ],
  catalog: [
    ['إحصائيات Turso الحية (61K+ منتج)', 'Live Turso 61K+ catalog KPIs'],
    ['جدول حالة المتاجر المصرية الـ 29', '29 Egyptian stores live health table'],
    ['رصد المتاجر الفارغة (0 منتج)', 'Zero-product store anomaly detector'],
    ['كشف الخصومات الوهمية مقابل 30 يوم', '30-day median fake-discount audit'],
    ['تنقية العناوين المبتورة تلقائياً', 'Brand-only junk title filter'],
    ['فك تشفير رموز HTML الخام', 'Single-pass HTML entity sanitizer'],
    ['مراقبة هبوط الأسعار > 25%', 'Real >25% price-drop watcher'],
    ['فحص الكوبونات المنتهية', 'Expired coupon verifier'],
    ['متابعة صحة الروابط الميتة', 'Dead product link scanner'],
    ['مقارنة الأسعار بين المتاجر', 'Cross-store price spread analyzer'],
  ],
  qa: [
    ['سرب المتسوّقين الأشباح بـ Playwright', 'Playwright Ghost-Shopper Swarm'],
    ['اختبار موبايل RTL (390x844)', 'Mobile Arabic RTL viewport audit'],
    ['اختبار ديسكتوب (1280x800)', 'Desktop RTL viewport audit'],
    ['كشف الصور المكسورة تلقائياً', 'Broken image detector'],
    ['كشف التمدد الأفقي (RTL Overflow)', 'Horizontal RTL overflow detector'],
    ['رصد أخطاء الكونسول والـ JS', 'Runtime JS & pageerror monitor'],
    ['أرشفة لقطات الشاشة في Artifacts', 'Visual screenshot evidence archive'],
    ['فحص بيانات SEO وJSON-LD', 'SEO & Product JSON-LD validator'],
    ['مراقبة زمن التحميل والاستجابة', 'Latency & first-paint monitor'],
    ['تقارير جودة مصوّرة لغرفة الوكلاء', 'Automated QA reports to Hub'],
  ],
  security: [
    ['دخول Google Allow-List + 2FA', 'Google Allow-List + Owner 2FA'],
    ['مفتاح الإيقاف الشامل (Kill Switch)', 'Global emergency Kill Switch'],
    ['مراقبة تنبيهات CodeQL (0 ثغرات)', 'CodeQL 0-alert security tracker'],
    ['مراقبة تحديثات Dependabot', 'Dependabot vulnerability watch'],
    ['حماية ضد Open Redirect وReDoS', 'Open-Redirect & ReDoS hardening'],
    ['إخفاء Stack Trace في الردود', 'Zero stack-trace error sanitization'],
    ['توليد أكواد عشوائية غير منحازة', 'Unbiased crypto rejection sampling'],
    ['سياسة CSP صارمة مع تقارير', 'Strict CSP + report-uri telemetry'],
    ['سجل تدقيق شامل لكل إجراء مالك', 'Immutable owner ops audit trail'],
    ['صندوق موافقات للقرارات المصيرية', 'Mandatory approval gate for L3 actions'],
  ],
  community: [
    ['إدارة بلاغات وتعليقات المجتمع', 'Community reports & moderation'],
    ['توثيق العروض والرفع الآمن', 'Verified deal upload pipeline'],
    ['نشرة صفقة الأسبوعية التلقائية', 'Automated Safqa news bulletin'],
    ['إشعارات تيليجرام وntfy الفورية', 'Instant Telegram & ntfy alerts'],
    ['مسودات السوشيال ميديا الذكية', 'AI social media draft studio'],
    ['إدارة أكواد الخصم والباقات', 'Coupon & membership manager'],
    ['مراجعة مدفوعات إنستاباي', 'InstaPay payment verification'],
    ['تقويم المواسم المصرية', 'Egyptian sale-season calendar'],
    ['متابعة فجوات أسئلة الزوار', 'User FAQ gap intelligence'],
    ['لوحة شرف أفضل الصيادين', 'Top deal-hunters leaderboard'],
  ],
  native: [
    ['اكتشاف لغة نظام الجهاز تلقائياً', 'Auto OS system-language detection'],
    ['دعم 6 لغات مع تبديل RTL/LTR فوري', '6 languages + instant RTL/LTR switch'],
    ['نسخة Windows أصلية (.exe / Portable)', 'Native Windows build (.exe)'],
    ['نسخة macOS أصلية (.dmg Universal)', 'Native macOS build (.dmg)'],
    ['نسخة Android أصلية (.apk)', 'Native Android build (.apk)'],
    ['شعار 3D فرعي فاخر بدقة 4K', '4K 3D secondary emblem branding'],
    ['وضع مظلم أوبسيديان وذهب', 'Obsidian & Liquid Gold dark theme'],
    ['عمل أوفلاين كامل بدون إنترنت', 'Full offline-first local cache'],
    ['اختصارات لوحة المفاتيح السريعة', 'Power-user keyboard shortcuts'],
    ['تخزين آمن محلي بدون خوادم وسيطة', 'Zero-middleman local token storage'],
  ],
  devops: [
    ['حلبة تنافس 3 نماذج مجانية (Arena)', '3-Model Free Blind Arena'],
    ['مزوّد GitHub Models المجاني', 'Free GitHub Models provider'],
    ['تدوير تلقائي بين 8 مزوّدين مجانيين', '8-provider free-tier auto-rotation'],
    ['قاطع دائرة للحصص المجانية', 'Quota-aware circuit breaker'],
    ['نشر تلقائي على Cloudflare Pages', 'Auto Cloudflare Pages CI/CD'],
    ['اختبارات Vitest وNode السريعة', 'Automated Vitest & Node CI suites'],
    ['بناء متعدد المنصات على GitHub Actions', 'Multi-OS GitHub Actions release matrix'],
    ['مختبر إصلاح متاجر مصر الذاتي', 'Self-healing store adapter lab'],
    ['ذاكرة Git الزمنية للتراجع السريع', 'Git Time-Travel instant rollback'],
    ['مفتوح المصدر بالكامل بترخيص MIT ($0)', '100% MIT Open-Source ($0/month)'],
  ],
};

export const FEATURES_90 = DOMAINS.flatMap((d) =>
  RAW[d.id].map(([ar, en], idx) => ({
    id: `${d.id}_${String(idx + 1).padStart(2, '0')}`,
    num: 0,
    domain: d.id,
    icon: d.icon,
    ar,
    en,
    enabled: true,
  })),
).map((f, i) => ({ ...f, num: i + 1 }));

const EXECUTIVE_CORE_IDS = new Set([
  'sync_01', 'sync_02', 'sync_03', 'sync_04', 'sync_06', 'sync_09', 'sync_10',
  'agents_01', 'agents_02', 'agents_04', 'agents_06', 'agents_08', 'agents_10',
  'federation_01', 'federation_03', 'federation_09', 'federation_10',
  'catalog_01', 'catalog_02', 'catalog_03', 'catalog_04', 'catalog_06', 'catalog_07',
  'qa_01', 'qa_02', 'qa_04', 'qa_06',
  'security_01', 'security_02', 'security_03', 'security_09', 'security_10',
  'native_01', 'native_02', 'native_08', 'native_09', 'native_10',
]);

const LOW_DATA_OFFLINE_IDS = new Set([
  'sync_02', 'sync_03', 'sync_04', 'sync_07', 'sync_10',
  'agents_01', 'agents_06',
  'federation_03', 'federation_10',
  'catalog_01', 'catalog_02', 'catalog_03', 'catalog_06',
  'security_02', 'security_09', 'security_10',
  'native_01', 'native_02', 'native_06', 'native_07', 'native_08', 'native_09', 'native_10',
  'devops_09',
]);

export const FEATURE_PRESETS = {
  all: {
    id: 'all',
    enabledIds: new Set(FEATURES_90.map((f) => f.id)),
  },
  executive: {
    id: 'executive',
    enabledIds: EXECUTIVE_CORE_IDS,
  },
  offline: {
    id: 'offline',
    enabledIds: LOW_DATA_OFFLINE_IDS,
  },
};

export function getDisabledForPreset(presetId) {
  const preset = FEATURE_PRESETS[presetId] || FEATURE_PRESETS.all;
  return FEATURES_90.filter((f) => !preset.enabledIds.has(f.id)).map((f) => f.id);
}
