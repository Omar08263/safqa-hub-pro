import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMAINS, FEATURES_90 } from '../src/features/registry-90.mjs';
import { detectSystemLocale, RTL_LOCALES, t } from '../src/i18n/system-locale.mjs';

test('contains exactly 90 unique Pro features across 9 domains', () => {
  assert.equal(DOMAINS.length, 9);
  assert.equal(FEATURES_90.length, 90);
  const ids = new Set(FEATURES_90.map((f) => f.id));
  assert.equal(ids.size, 90);
});

test('auto-detects OS system locale and RTL direction accurately', () => {
  assert.equal(detectSystemLocale(['ar-EG', 'en-US']), 'ar');
  assert.equal(RTL_LOCALES.has('ar'), true);
  assert.equal(detectSystemLocale(['fr-FR']), 'fr');
  assert.equal(detectSystemLocale(['de-DE']), 'de');
  assert.equal(detectSystemLocale(['ja-JP']), 'en');
  assert.equal(t('ar', 'appName'), 'صفقة هاب برو');
  assert.equal(t('en', 'appName'), 'Safqa Hub Pro');
});
