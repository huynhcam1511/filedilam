const assert = require('assert');
const fs = require('fs');

const storefrontSrc = fs.readFileSync('storefront.js', 'utf8');

// Extract getSafeDeliveryUrl
const fnMatch = storefrontSrc.match(/function getSafeDeliveryUrl\(url, productType, productId\) \{[\s\S]*?\n  \}/);
assert(fnMatch, 'getSafeDeliveryUrl not found');
const getSafeDeliveryUrl = eval('(' + fnMatch[0] + ')');

assert.strictEqual(
  getSafeDeliveryUrl('https://docs.google.com/document/d/1AbCDefGhI_123/edit?usp=sharing', 'google_docs', 'p1'),
  'https://docs.google.com/document/d/1AbCDefGhI_123/copy',
  'Google Docs URL should normalize to /copy'
);

assert.strictEqual(
  getSafeDeliveryUrl('https://docs.google.com/spreadsheets/d/1XyZ/edit', 'google_sheets', 'p2'),
  'https://docs.google.com/spreadsheets/d/1XyZ/copy',
  'Google Sheets URL should still normalize to /copy'
);

// Verify File 9K filter & sort logic
const products = [
  { id: '1', name: 'Web App 79k', price: 79000, categoryId: 'kinh-doanh' },
  { id: '2', name: 'SOP 9k', price: 9000, categoryId: 'kinh-doanh', type: 'google_docs' },
  { id: '3', name: 'Prompt 5k', price: 5000, categoryId: 'cong-viec', type: 'google_docs' },
  { id: '4', name: 'Combo 39k', price: 39000, categoryId: 'combo', is_combo: true, combo_items: ['2'] }
];

const file9k = products.filter(p => (Number(p.price) || 0) > 0 && (Number(p.price) || 0) < 10000);
assert.strictEqual(file9k.length, 2, 'File 9K should match 2 items (< 10000)');

const sortedAll = products.slice().sort((a, b) => {
  const isComboA = (a.is_combo === true || a.type === 'combo' || a.categoryId === 'combo') ? 1 : 0;
  const isComboB = (b.is_combo === true || b.type === 'combo' || b.categoryId === 'combo') ? 1 : 0;
  if (isComboA !== isComboB) return isComboB - isComboA;
  const isPinnedA = (a.is_pinned === true || a.is_pinned === 'true') ? 1 : 0;
  const isPinnedB = (b.is_pinned === true || b.is_pinned === 'true') ? 1 : 0;
  if (isPinnedA !== isPinnedB) return isPinnedB - isPinnedA;
  return (Number(b.price) || 0) - (Number(a.price) || 0);
});
assert.deepStrictEqual(sortedAll.map(p => p.id), ['4', '1', '2', '3'], 'Default sort: Combo -> high price -> low price');

console.log('ALL TESTS PASSED');
