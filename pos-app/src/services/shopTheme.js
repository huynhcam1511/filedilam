import {
  INDUSTRY_CATEGORIES_L1,
  INDUSTRY_CATALOG_L2,
  INDUSTRY_PRESETS,
  resolveIndustryPreset,
} from './industryPresets.js';

const s = (id, name, primary, text = primary) => ({
  id,
  name,
  primary,
  light: `${primary}16`,
  border: `${primary}48`,
  text,
});

export const COLOR_FAMILIES = [
  {
    id: 'green',
    name: 'Xanh Lá',
    dot: '#059669',
    shades: [
      s('green_ice', 'Bạc Hà Non', '#6ee7b7', '#047857'),
      s('green_spring', 'Lá Xuân', '#34d399', '#047857'),
      s('emerald_soft', 'Ngọc Dịu', '#10b981', '#047857'),
      s('mint', 'Xanh Mint', '#059669', '#047857'),
      s('emerald_deep', 'Lá Đậm', '#047857', '#065f46'),
      s('green_pine', 'Thông Đậm', '#065f46', '#064e3b'),
      s('green_deepest', 'Rừng Đêm', '#064e3b', '#064e3b'),
      s('green_pastel', 'Lá Pastel', '#4ade80', '#15803d'),
      s('green_fresh', 'Lá Tươi', '#22c55e', '#15803d'),
      s('lime_pro', 'Matcha', '#16a34a', '#15803d'),
      s('forest', 'Rừng Sâu', '#15803d', '#166534'),
      s('green_kelly', 'Cỏ Đậm', '#166534', '#14532d'),
      s('green_hunter', 'Rêu Thẫm', '#14532d', '#14532d'),
      s('green_sage', 'Xô Thơm', '#6b8e76', '#4a6b55'),
      s('green_eucalyptus', 'Bạch Đàn', '#4d7c6f', '#385e54'),
      s('green_jadeite', 'Phỉ Thúy', '#2d6a4f', '#1b4332'),
      s('green_seafoam', 'Bọt Biển', '#52b788', '#2d6a4f'),
      s('green_pistachio', 'Hạt Dẻ Cười', '#74c69d', '#2d6a4f'),
      s('green_fern', 'Dương Xỉ', '#40916c', '#2d6a4f'),
      s('green_clover', 'Cỏ Ba Lá', '#1b4332', '#1b4332'),
    ],
  },
  {
    id: 'teal',
    name: 'Xanh Ngọc',
    dot: '#0d9488',
    shades: [
      s('teal_mist', 'Ngọc Sương', '#5eead4', '#0f766e'),
      s('teal_light', 'Ngọc Nhạt', '#2dd4bf', '#0f766e'),
      s('turquoise', 'Ngọc Lam', '#14b8a6', '#0f766e'),
      s('teal', 'Xanh Cổ Vịt', '#0d9488', '#0f766e'),
      s('jade', 'Ngọc Bích', '#0f766e', '#115e59'),
      s('deep_teal', 'Ngọc Đậm', '#115e59', '#134e4a'),
      s('teal_abyss', 'Biển Sâu', '#134e4a', '#134e4a'),
      s('aqua_ice', 'Băng Ngọc', '#67e8f9', '#0e7490'),
      s('aqua_bright', 'Cyan Sáng', '#22d3ee', '#0e7490'),
      s('aqua', 'Ngọc Sáng', '#06b6d4', '#0e7490'),
      s('teal_lagoon', 'Đầm Phá', '#0891b2', '#0e7490'),
      s('teal_ocean', 'Đại Dương', '#0e7490', '#155e75'),
      s('teal_petrol', 'Xăng Đậm', '#155e75', '#164e63'),
      s('teal_midnight', 'Ngọc Đêm', '#164e63', '#164e63'),
      s('teal_celadon', 'Men Ngọc', '#4ea8a0', '#2f7a73'),
      s('teal_verdigris', 'Đồng Xanh', '#2b9388', '#1d6b63'),
      s('teal_marine', 'Thủy Lam', '#1a759f', '#165a7a'),
      s('teal_cerulean', 'Thiên Thanh', '#168aad', '#126b87'),
      s('teal_arctic', 'Bắc Cực', '#34a0a4', '#227275'),
      s('teal_pine', 'Thông Lam', '#184e77', '#184e77'),
    ],
  },
  {
    id: 'blue',
    name: 'Xanh Biển',
    dot: '#2563eb',
    shades: [
      s('blue_cloud', 'Mây Trời', '#7dd3fc', '#0369a1'),
      s('blue_breeze', 'Gió Biển', '#38bdf8', '#0369a1'),
      s('sky', 'Xanh Trời', '#0ea5e9', '#0369a1'),
      s('cyan', 'Xanh Băng', '#0284c7', '#075985'),
      s('blue_azure', 'Thanh Thiên', '#0369a1', '#075985'),
      s('blue_deep_sky', 'Biển Sâu', '#075985', '#0c4a6e'),
      s('blue_prussian', 'Xanh Phổ', '#0c4a6e', '#0c4a6e'),
      s('blue_pastel', 'Biển Pastel', '#93c5fd', '#1d4ed8'),
      s('blue_cornflower', 'Thanh Cúc', '#60a5fa', '#1d4ed8'),
      s('blue_bright', 'Biển Tươi', '#3b82f6', '#1d4ed8'),
      s('blue', 'Xanh Biển', '#2563eb', '#1d4ed8'),
      s('cobalt', 'Cobalt Đậm', '#1d4ed8', '#1e40af'),
      s('blue_royal', 'Hoàng Gia', '#1e40af', '#1e3a8a'),
      s('navy', 'Xanh Navy', '#1e3a8a', '#1e3a8a'),
      s('blue_steel', 'Thép Xanh', '#4682b4', '#2f5d85'),
      s('blue_denim', 'Xanh Denim', '#2b59c3', '#1e4296'),
      s('blue_sapphire', 'Sapphire', '#0f52ba', '#0b3d8c'),
      s('blue_yale', 'Xanh Yale', '#0f4c81', '#0b3861'),
      s('blue_slate', 'Biển Xám', '#5c7fa3', '#3f5c7a'),
      s('blue_oxford', 'Oxford Đậm', '#172554', '#172554'),
    ],
  },
  {
    id: 'indigo',
    name: 'Xanh Chàm',
    dot: '#4f46e5',
    shades: [
      s('indigo_mist', 'Chàm Sương', '#a5b4fc', '#4338ca'),
      s('periwinkle', 'Chàm Sáng', '#818cf8', '#4338ca'),
      s('indigo_soft', 'Chàm Nhẹ', '#6366f1', '#4338ca'),
      s('indigo', 'Xanh Chàm', '#4f46e5', '#3730a3'),
      s('royal_indigo', 'Chàm Đậm', '#4338ca', '#312e81'),
      s('indigo_deep', 'Chàm Thẫm', '#3730a3', '#312e81'),
      s('midnight_blue', 'Đêm Chàm', '#312e81', '#1e1b4b'),
      s('indigo_abyss', 'Vũ Trụ', '#1e1b4b', '#1e1b4b'),
      s('indigo_iris', 'Diên Vĩ', '#5a67d8', '#3c46a3'),
      s('indigo_cobalt', 'Chàm Biển', '#4c51bf', '#363a94'),
      s('indigo_ultramarine', 'Siêu Thanh', '#3f37c9', '#2b2599'),
      s('indigo_electric', 'Chàm Điện', '#480ca8', '#3a0887'),
      s('indigo_twilight', 'Chạng Vạng', '#5e60ce', '#3f419e'),
      s('indigo_dusk', 'Chàm Khói', '#6b72a8', '#484e7a'),
      s('indigo_steel', 'Chàm Thép', '#4a5588', '#333b63'),
      s('indigo_ink', 'Mực Chàm', '#2b2d6e', '#2b2d6e'),
      s('indigo_velvet', 'Nhung Chàm', '#3c3b8e', '#292869'),
      s('indigo_lavender', 'Chàm Tím', '#7678ed', '#4c4eb8'),
      s('indigo_cornflower', 'Hoa Lam', '#5356ff', '#3739b8'),
      s('indigo_obsidian', 'Chàm Đen', '#242057', '#242057'),
    ],
  },
  {
    id: 'violet',
    name: 'Tím',
    dot: '#7c3aed',
    shades: [
      s('violet_lilac', 'Tử Đinh Hương', '#c4b5fd', '#6d28d9'),
      s('violet_wisteria', 'Tím Hoa Đậu', '#a78bfa', '#6d28d9'),
      s('violet_soft', 'Tím Mơ', '#8b5cf6', '#6d28d9'),
      s('violet', 'Tím Pastel', '#7c3aed', '#6d28d9'),
      s('amethyst', 'Tím Thạch Anh', '#6d28d9', '#5b21b6'),
      s('violet_deep', 'Tím Sâu', '#5b21b6', '#4c1d95'),
      s('violet_night', 'Tím Đêm', '#4c1d95', '#4c1d95'),
      s('violet_orchid', 'Lan Tím', '#d8b4fe', '#7e22ce'),
      s('violet_mauve', 'Tím Cà', '#c084fc', '#7e22ce'),
      s('lavender', 'Tím Oải Hương', '#a855f7', '#7e22ce'),
      s('purple', 'Tím Hoàng Gia', '#9333ea', '#7e22ce'),
      s('violet_imperial', 'Đế Vương', '#7e22ce', '#6b21a8'),
      s('plum', 'Tím Mận', '#6b21a8', '#581c87'),
      s('violet_eggplant', 'Cà Tím', '#581c87', '#3b0764'),
      s('violet_mulberry', 'Dâu Tằm', '#8338ec', '#5f1eb5'),
      s('violet_grape', 'Tím Nho', '#6f2dbd', '#4e1d8a'),
      s('violet_iris', 'Tím Huệ', '#9d4edd', '#6c2aa3'),
      s('violet_heather', 'Tím Khói', '#8e6c9e', '#634670'),
      s('violet_dusty', 'Tím Trầm', '#7251b5', '#51358a'),
      s('violet_wine', 'Mận Chín', '#4a154b', '#4a154b'),
    ],
  },
  {
    id: 'rose',
    name: 'Hồng',
    dot: '#e11d48',
    shades: [
      s('rose_blush', 'Hồng Phớt', '#f9a8d4', '#be185d'),
      s('rose_sakura', 'Anh Đào', '#f472b6', '#be185d'),
      s('pink_soft', 'Hồng Phấn', '#ec4899', '#be185d'),
      s('magenta', 'Hồng Sen', '#db2777', '#9d174d'),
      s('rose_deep_pink', 'Hồng Đậm', '#be185d', '#9d174d'),
      s('rose_plum_pink', 'Hồng Mận', '#9d174d', '#831843'),
      s('rose_maroon_pink', 'Hồng Rượu', '#831843', '#831843'),
      s('rose_petal', 'Cánh Hồng', '#fda4af', '#be123c'),
      s('rose_flamingo', 'Hồng Hạc', '#fb7185', '#be123c'),
      s('rose', 'Hồng Đào', '#e11d48', '#be123c'),
      s('rose_crimson_pink', 'Hồng Nhung', '#be123c', '#9f1239'),
      s('berry', 'Hồng Dâu Đậm', '#9f1239', '#881337'),
      s('rose_burgundy', 'Đỏ Hồng', '#881337', '#881337'),
      s('rose_neon_orchid', 'Lan Rực', '#e879f9', '#a21caf'),
      s('rose_orchid', 'Hồng Lan', '#d946ef', '#a21caf'),
      s('fuchsia', 'Hồng Fuchsia', '#c026d3', '#a21caf'),
      s('rose_byzantine', 'Hồng Tím', '#a21caf', '#86198f'),
      s('rose_dusty', 'Hồng Đất', '#b56576', '#8a4151'),
      s('rose_mauve', 'Hồng Khói', '#9e5a78', '#733b54'),
      s('rose_hibiscus', 'Dâm Bụt', '#c9184a', '#990f36'),
    ],
  },
  {
    id: 'red',
    name: 'Đỏ',
    dot: '#dc2626',
    shades: [
      s('red_salmon', 'Đỏ Cá Hồi', '#fca5a5', '#b91c1c'),
      s('red_warm', 'Đỏ Dịu', '#f87171', '#b91c1c'),
      s('red', 'Đỏ Tươi', '#ef4444', '#dc2626'),
      s('crimson', 'Đỏ Thẫm', '#dc2626', '#b91c1c'),
      s('ruby', 'Đỏ Ruby', '#b91c1c', '#991b1b'),
      s('red_garnet', 'Ngọc Hồng Lựu', '#991b1b', '#7f1d1d'),
      s('red_mahogany', 'Gỗ Gụ', '#7f1d1d', '#7f1d1d'),
      s('coral', 'Đỏ San Hô', '#f43f5e', '#e11d48'),
      s('red_vermilion', 'Đỏ Son', '#e63946', '#b82530'),
      s('red_scarlet', 'Đỏ Chóe', '#d90429', '#a3021f'),
      s('red_carmine', 'Yên Chi', '#c1121f', '#940c16'),
      s('red_brick', 'Đỏ Gạch', '#b23a48', '#852530'),
      s('red_terracotta', 'Đất Nung', '#c8553d', '#963b28'),
      s('red_rust', 'Gỉ Sét', '#a43820', '#7a2715'),
      s('red_cherry', 'Cherry', '#a4161a', '#780e11'),
      s('red_oxblood', 'Huyết Dụ', '#660708', '#660708'),
      s('wine', 'Đỏ Đô', '#881337', '#881337'),
      s('red_chili', 'Đỏ Ớt', '#e01e37', '#ad1327'),
      s('red_tomato', 'Cà Chua', '#ea4335', '#b82b1f'),
      s('red_maroon', 'Nâu Đỏ', '#720026', '#720026'),
    ],
  },
  {
    id: 'orange',
    name: 'Cam',
    dot: '#f97316',
    shades: [
      s('orange_peach', 'Cam Đào Nhạt', '#fdba74', '#c2410c'),
      s('apricot', 'Cam Đào', '#fb923c', '#c2410c'),
      s('orange_bright', 'Cam Tươi', '#f97316', '#c2410c'),
      s('tangerine', 'Cam Cháy', '#ea580c', '#9a3412'),
      s('burnt_orange', 'Cam Đất', '#c2410c', '#9a3412'),
      s('orange_rust', 'Cam Gỉ', '#9a3412', '#7c2d12'),
      s('orange_deep', 'Cam Thẫm', '#7c2d12', '#7c2d12'),
      s('orange_honey', 'Mật Cam', '#fbbf24', '#b45309'),
      s('orange_marigold', 'Cúc Vạn Thọ', '#f59e0b', '#b45309'),
      s('amber', 'Cam Ấm', '#d97706', '#b45309'),
      s('orange_mango', 'Xoài Chín', '#ff9f1c', '#c27100'),
      s('orange_mandarin', 'Quýt Chín', '#f77f00', '#bd5f00'),
      s('orange_pumpkin', 'Bí Ngô', '#e76f51', '#b34b32'),
      s('orange_coral', 'Cam San Hô', '#ff6b35', '#c44618'),
      s('orange_persimmon', 'Hồng Giòn', '#e85d04', '#b34500'),
      s('orange_spice', 'Gia Vị', '#dc2f02', '#a82200'),
      s('orange_ochre', 'Cam Nghệ', '#cc7722', '#945312'),
      s('orange_copper', 'Đồng Đỏ', '#b87333', '#854e1d'),
      s('orange_sienna', 'Đất Sienna', '#a0522d', '#75391d'),
      s('orange_cinnamon', 'Quế Ấm', '#8c4a27', '#663318'),
    ],
  },
  {
    id: 'yellow',
    name: 'Vàng & Ô-liu',
    dot: '#ca8a04',
    shades: [
      s('yellow_butter', 'Vàng Bơ', '#fde047', '#a16207'),
      s('yellow_sun', 'Nắng Mai', '#facc15', '#a16207'),
      s('gold', 'Vàng Mật', '#eab308', '#a16207'),
      s('ochre', 'Vàng Nghệ', '#ca8a04', '#854d0e'),
      s('bronze', 'Vàng Đồng', '#a16207', '#713f12'),
      s('yellow_mustard', 'Mù Tạt', '#854d0e', '#713f12'),
      s('yellow_antique', 'Đồng Cổ', '#713f12', '#713f12'),
      s('yellow_lime_soft', 'Chanh Dịu', '#bef264', '#4d7c0f'),
      s('yellow_lime', 'Xanh Chanh', '#a3e635', '#4d7c0f'),
      s('yellow_chartreuse', 'Lá Non', '#84cc16', '#4d7c0f'),
      s('olive', 'Xanh Ô-liu', '#65a30d', '#4d7c0f'),
      s('moss', 'Rêu Đậm', '#4d7c0f', '#3f6212'),
      s('yellow_avocado', 'Quả Bơ', '#3f6212', '#365314'),
      s('yellow_army', 'Rêu Quân Đội', '#365314', '#365314'),
      s('yellow_saffron', 'Nhụy Nghệ', '#f4a261', '#b5672a'),
      s('yellow_amber_gold', 'Vàng Hổ Phách', '#e9c46a', '#9c7823'),
      s('yellow_citrine', 'Thạch Anh Vàng', '#d4a373', '#8c6137'),
      s('yellow_pistachio', 'Vàng Cốm', '#99b83c', '#6a8220'),
      s('yellow_khaki', 'Vàng Kaki', '#9c9a40', '#6b6a24'),
      s('yellow_sage_gold', 'Ô-liu Khói', '#6b705c', '#4a4e3f'),
    ],
  },
  {
    id: 'brown',
    name: 'Nâu & Gỗ',
    dot: '#92400e',
    shades: [
      s('brown_sand', 'Cát Ấm', '#d6b88d', '#8c6b3f'),
      s('brown_latte', 'Nâu Latte', '#c69c6d', '#855f35'),
      s('brown_tan', 'Da Bò', '#b08968', '#78573b'),
      s('caramel', 'Nâu Caramel', '#b45309', '#92400e'),
      s('coffee', 'Nâu Cà Phê', '#92400e', '#78350f'),
      s('cocoa', 'Nâu Ca Cao', '#78350f', '#451a03'),
      s('espresso', 'Nâu Espresso', '#5c2d16', '#451a03'),
      s('brown_dark_roast', 'Rang Đậm', '#451a03', '#451a03'),
      s('brown_mocha', 'Mocha', '#7f5539', '#5c3b25'),
      s('brown_chestnut', 'Hạt Dẻ', '#9c6644', '#6e4328'),
      s('brown_walnut', 'Óc Chó', '#6f4e37', '#4d3321'),
      s('brown_mahogany', 'Gỗ Đỏ', '#6b3e26', '#4a2917'),
      s('brown_cinnamon', 'Nâu Quế', '#8b5e3c', '#613e24'),
      s('brown_umber', 'Nâu Đất', '#634832', '#453020'),
      s('brown_sepia', 'Nâu Cổ', '#704214', '#4d2b0a'),
      s('brown_clay', 'Đất Sét', '#9a6b52', '#6b4531'),
      s('brown_mushroom', 'Nâu Nấm', '#8d7b68', '#5e5041'),
      s('taupe', 'Nâu Xám', '#78716c', '#44403c'),
      s('brown_stone', 'Đá Nâu', '#57534e', '#44403c'),
      s('brown_charcoal', 'Gỗ Mun', '#44403c', '#292524'),
    ],
  },
  {
    id: 'neutral',
    name: 'Đen & Xám',
    dot: '#1e293b',
    shades: [
      s('neutral_cloud', 'Xám Mây', '#94a3b8', '#475569'),
      s('slate_soft', 'Xám Bạc', '#64748b', '#334155'),
      s('slate', 'Xám Đá', '#475569', '#1e293b'),
      s('charcoal', 'Than Chì', '#334155', '#0f172a'),
      s('obsidian', 'Đen Navy', '#1e293b', '#0f172a'),
      s('noir', 'Đen Tối Giản', '#0f172a', '#0f172a'),
      s('neutral_zinc_light', 'Kẽm Nhẹ', '#71717a', '#3f3f46'),
      s('neutral_zinc', 'Xám Kẽm', '#52525b', '#27272a'),
      s('neutral_graphite', 'Chì Đậm', '#3f3f46', '#18181b'),
      s('neutral_carbon', 'Carbon', '#27272a', '#18181b'),
      s('neutral_onyx', 'Đen Onyx', '#18181b', '#18181b'),
      s('neutral_cool_gray', 'Xám Lạnh', '#6b7280', '#374151'),
      s('neutral_ash', 'Tro Bụi', '#4b5563', '#1f2937'),
      s('neutral_gunmetal', 'Nòng Súng', '#374151', '#1f2937'),
      s('neutral_ink', 'Mực Tàu', '#1f2937', '#111827'),
      s('neutral_midnight', 'Đen Tuyền', '#111827', '#111827'),
      s('neutral_warm_gray', 'Xám Ấm', '#737373', '#404040'),
      s('neutral_pewter', 'Thiếc Xám', '#525252', '#262626'),
      s('neutral_iron', 'Sắt Đen', '#404040', '#171717'),
      s('neutral_jet', 'Đen Bóng', '#171717', '#171717'),
    ],
  },
];

export const SHOP_THEMES = COLOR_FAMILIES.reduce((acc, fam) => {
  fam.shades.forEach((sh) => {
    acc[sh.id] = { ...sh, familyId: fam.id };
  });
  return acc;
}, {});

function buildCustomTheme(hex) {
  const clean = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#334155';
  return {
    id: `custom:${clean}`,
    familyId: 'custom',
    name: `Tùy chỉnh (${clean.toUpperCase()})`,
    primary: clean,
    light: `${clean}14`,
    border: `${clean}45`,
    text: clean,
  };
}

export const COLOR_PAIR_PRESETS = [
  { id: 'mint_amber', name: 'Ngọc & Hổ phách', primary: 'mint', secondary: 'amber', tertiary: 'teal' },
  { id: 'teal_orange', name: 'Cổ Vịt & Cam Tươi', primary: 'teal', secondary: 'orange_bright', tertiary: 'indigo' },
  { id: 'indigo_gold', name: 'Chàm & Vàng Mật', primary: 'indigo', secondary: 'gold', tertiary: 'mint' },
  { id: 'crimson_slate', name: 'Đỏ & Xám Đá', primary: 'crimson', secondary: 'slate', tertiary: 'amber' },
  { id: 'obsidian_tangerine', name: 'Navy & Cam Cháy', primary: 'obsidian', secondary: 'tangerine', tertiary: 'teal' },
  { id: 'coffee_gold', name: 'Cà Phê & Vàng Mật', primary: 'coffee', secondary: 'gold', tertiary: 'olive' },
  { id: 'olive_cocoa', name: 'Ô-liu & Ca Cao', primary: 'olive', secondary: 'cocoa', tertiary: 'amber' },
  { id: 'rose_noir', name: 'Hồng Đào & Đen', primary: 'rose', secondary: 'noir', tertiary: 'indigo' },
];

const STORAGE_KEY = 'fdl_shop_brand_v1';
export const BRAND_PREFS_PREFIX = 'fdl_brand_prefs_';
export const LAST_WS_STORAGE_KEY = 'fdl_last_ws_id';

export function getBrandStorageKey(scopeKey = '') {
  const clean = String(scopeKey || '').trim();
  return clean ? `${STORAGE_KEY}_${clean}` : STORAGE_KEY;
}

export function getBrandPrefsKey(scopeKey = '') {
  const clean = String(scopeKey || '').trim();
  return `${BRAND_PREFS_PREFIX}${clean || 'default'}`;
}

function readBrandJson(key) {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function loadShopBrand(scopeKey = '') {
  const parsed = readBrandJson(getBrandStorageKey(scopeKey)) || readBrandJson(getBrandPrefsKey(scopeKey));
  if (parsed) {
    const tid = parsed.themeId || 'charcoal';
    const stid = parsed.secondaryThemeId || 'amber';
    const ttid = parsed.tertiaryThemeId || 'teal';
    const isValid = Boolean(SHOP_THEMES[tid]) || String(tid).startsWith('custom:#');
    const isSecValid = Boolean(SHOP_THEMES[stid]) || String(stid).startsWith('custom:#');
    const isTertValid = Boolean(SHOP_THEMES[ttid]) || String(ttid).startsWith('custom:#');
    return {
      shopName: parsed.shopName || '',
      tagline: parsed.tagline || '',
      ownerName: parsed.ownerName || '',
      taxCode: parsed.taxCode || '',
      fiscalYear: parsed.fiscalYear || '',
      logoUrl: parsed.logoUrl || '',
      phone: parsed.phone || '',
      province: parsed.province || '',
      ward: parsed.ward || '',
      address: parsed.address || '',
      receiptFooter: parsed.receiptFooter || '',
      receiptWifi: parsed.receiptWifi || '',
      themeId: isValid ? tid : 'charcoal',
      secondaryThemeId: isSecValid ? stid : 'amber',
      tertiaryThemeId: isTertValid ? ttid : 'teal',
      posShowImages: parsed.posShowImages !== false,
    };
  }
  return {
    shopName: '',
    tagline: '',
    ownerName: '',
    taxCode: '',
    fiscalYear: '',
    logoUrl: '',
    phone: '',
    province: '',
    ward: '',
    address: '',
    receiptFooter: '',
    receiptWifi: '',
    themeId: 'charcoal',
    secondaryThemeId: 'amber',
    tertiaryThemeId: 'teal',
    posShowImages: true,
  };
}

export function saveShopBrand(brand, scopeKey = '') {
  try {
    const key = getBrandStorageKey(scopeKey);
    const prefsKey = getBrandPrefsKey(scopeKey);
    const merged = { ...loadShopBrand(scopeKey), ...(brand || {}) };
    const resolvedVars = buildThemeCssVars(
      merged.themeId,
      merged.secondaryThemeId,
      merged.tertiaryThemeId
    );
    const payload = { ...merged, _resolvedVars: resolvedVars };
    const serialized = JSON.stringify(payload);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, serialized);
      localStorage.setItem(prefsKey, serialized);
      const cleanScope = String(scopeKey || '').trim();
      if (cleanScope) {
        localStorage.setItem(LAST_WS_STORAGE_KEY, cleanScope);
      }
    }
    applyBrandCssVars(merged.themeId, merged.secondaryThemeId, merged.tertiaryThemeId);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('fdl-brand-updated', { detail: { ...merged, _scopeKey: scopeKey || '' } }));
    }
  } catch {}
}

export function getShopTheme(themeId) {
  if (String(themeId || '').startsWith('custom:#')) {
    return buildCustomTheme(String(themeId).slice(7));
  }
  return SHOP_THEMES[themeId] || SHOP_THEMES.charcoal;
}

export function darkenHex(hex, ratio = 0.15) {
  const raw = String(hex || '').trim();
  const full = /^#([0-9a-f]{3})$/i.test(raw)
    ? `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`
    : raw;
  if (!/^#[0-9a-f]{6}$/i.test(full)) return '#1e293b';
  const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
  const r = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(1, 3), 16) * (1 - clamped))));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(3, 5), 16) * (1 - clamped))));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(5, 7), 16) * (1 - clamped))));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function buildThemeCssVars(themeId = 'charcoal', secondaryThemeId = 'amber', tertiaryThemeId = 'teal') {
  const primaryTheme = getShopTheme(themeId);
  const secTheme = getShopTheme(secondaryThemeId || 'amber');
  const tertTheme = getShopTheme(tertiaryThemeId || 'teal');
  return {
    '--fdl-primary': primaryTheme.primary,
    '--fdl-primary-hover': darkenHex(primaryTheme.primary, 0.15),
    '--fdl-primary-soft': primaryTheme.light,
    '--fdl-primary-border': primaryTheme.border,
    '--fdl-primary-text': primaryTheme.text,
    '--fdl-secondary': secTheme.primary,
    '--fdl-secondary-soft': secTheme.light,
    '--fdl-secondary-text': secTheme.text,
    '--fdl-accent': tertTheme.primary,
    '--fdl-accent-soft': tertTheme.light,
    '--fdl-accent-text': tertTheme.text,
  };
}

export function applyBrandCssVars(themeId = 'charcoal', secondaryThemeId = 'amber', tertiaryThemeId = 'teal') {
  if (typeof document === 'undefined' || !document.documentElement?.style) return null;
  const vars = buildThemeCssVars(themeId, secondaryThemeId, tertiaryThemeId);
  Object.entries(vars).forEach(([k, v]) => {
    document.documentElement.style.setProperty(k, v);
  });
  return vars;
}

export function resolveBrandChartColors(shopBrand = null) {
  let cssPrimary = '';
  let cssSecondary = '';
  let cssAccent = '';
  if (typeof document !== 'undefined' && document.documentElement && typeof getComputedStyle === 'function') {
    try {
      const style = getComputedStyle(document.documentElement);
      cssPrimary = String(style.getPropertyValue('--fdl-primary') || '').trim();
      cssSecondary = String(style.getPropertyValue('--fdl-secondary') || '').trim();
      cssAccent = String(style.getPropertyValue('--fdl-accent') || '').trim();
    } catch {}
  }

  const primaryTheme = shopBrand?.themeId ? getShopTheme(shopBrand.themeId) : null;
  const secondaryTheme = shopBrand?.secondaryThemeId
    ? getShopTheme(shopBrand.secondaryThemeId)
    : shopBrand
    ? getShopTheme('amber')
    : null;
  const tertiaryTheme = shopBrand?.tertiaryThemeId
    ? getShopTheme(shopBrand.tertiaryThemeId)
    : shopBrand
    ? getShopTheme('teal')
    : null;

  const primary = cssPrimary || primaryTheme?.primary || '#334155';
  const secondary = cssSecondary || secondaryTheme?.primary || '#d97706';
  const accent = cssAccent || tertiaryTheme?.primary || '#0d9488';

  return {
    primary,
    secondary,
    accent,
    tertiary: accent,
  };
}

export function initBrandThemeSync() {
  if (typeof document === 'undefined' || typeof localStorage === 'undefined') return null;
  try {
    const lastWsId = String(localStorage.getItem(LAST_WS_STORAGE_KEY) || '').trim();
    const candidateKeys = lastWsId
      ? [getBrandPrefsKey(lastWsId), getBrandStorageKey(lastWsId)]
      : [getBrandPrefsKey('default'), STORAGE_KEY];
    for (const key of candidateKeys) {
      const parsed = readBrandJson(key);
      if (parsed && parsed.themeId) {
        const isValid = Boolean(SHOP_THEMES[parsed.themeId]) || String(parsed.themeId).startsWith('custom:#');
        if (isValid) {
          return applyBrandCssVars(parsed.themeId, parsed.secondaryThemeId || 'amber', parsed.tertiaryThemeId || 'teal');
        }
      }
    }
  } catch {}
  return applyBrandCssVars('charcoal', 'slate', 'charcoal');
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  initBrandThemeSync();
}

export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_COMPRESSED_DATAURL_CHARS = 150000;

export function resizeImageToDataUrl(file, maxSize = 260) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Không tìm thấy tệp ảnh được chọn.'));
      return;
    }
    if (typeof file.size === 'number' && file.size > MAX_UPLOAD_IMAGE_BYTES) {
      reject(new Error('Ảnh vượt quá 5MB. Vui lòng chọn ảnh dung lượng nhỏ hơn 5MB.'));
      return;
    }
    if (file.type && !String(file.type).toLowerCase().startsWith('image/')) {
      reject(new Error('Định dạng tệp không hợp lệ. Vui lòng chọn ảnh JPG, PNG hoặc WEBP.'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        try {
          const encodeAt = (targetMax, quality) => {
            const safeW = Math.max(1, img.width || 1);
            const safeH = Math.max(1, img.height || 1);
            const scale = Math.min(1, targetMax / Math.max(safeW, safeH));
            const w = Math.max(1, Math.round(safeW * scale));
            const h = Math.max(1, Math.round(safeH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            return canvas.toDataURL('image/jpeg', quality);
          };

          const baseSize = Math.max(64, Number(maxSize) || 260);
          const attempts = [
            [baseSize, 0.82],
            [baseSize, 0.72],
            [baseSize, 0.6],
            [baseSize, 0.5],
            [Math.max(80, Math.round(baseSize * 0.8)), 0.6],
            [Math.max(80, Math.round(baseSize * 0.8)), 0.5],
            [Math.max(64, Math.round(baseSize * 0.65)), 0.5],
          ];

          let compressed = '';
          for (const [sz, q] of attempts) {
            const candidate = encodeAt(sz, q);
            compressed = candidate;
            if (candidate.length <= MAX_COMPRESSED_DATAURL_CHARS) {
              resolve(candidate);
              return;
            }
          }

          if (compressed && compressed.length <= MAX_COMPRESSED_DATAURL_CHARS) {
            resolve(compressed);
          } else {
            reject(new Error('Ảnh sau khi nén vẫn vượt quá 150KB. Vui lòng chọn ảnh nhẹ hơn.'));
          }
        } catch {
          reject(new Error('Không thể nén ảnh này. Hãy thử ảnh JPG hoặc PNG.'));
        }
      };
      img.onerror = () => {
        reject(new Error('Trình duyệt không đọc được định dạng ảnh này (hãy chọn JPG/PNG/WEBP).'));
      };
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error('Không thể đọc file ảnh từ máy.'));
    reader.readAsDataURL(file);
  });
}

export function getProductVisual(product) {
  const rawName = String(product?.displayName || product?.name || '').trim();
  const words = rawName
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean);
  let initials = 'SP';
  if (words.length >= 2) {
    initials = `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  } else if (words.length === 1) {
    initials = words[0].slice(0, 2).toUpperCase();
  }
  const rawHex = String(product?.colorHex || '').trim();
  const colorHex = /^#[0-9a-f]{3,8}$/i.test(rawHex) ? rawHex : null;
  return {
    initials,
    icon: initials,
    emoji: initials,
    colorHex,
    bg: 'bg-slate-100',
    text: 'text-slate-600',
  };
}

export function isGenericOrOtherPresetShopName(name, industryId = '', allDefaultNames = []) {
  const clean = String(name || '').trim();
  if (!clean) return true;
  const lower = clean.toLowerCase();
  if (lower === 'cửa hàng của tôi') return true;

  const hasIndustry = String(industryId || '').trim().length > 0;
  const currentPreset = hasIndustry ? resolveIndustryPreset(industryId) : null;
  const currentPresetId = currentPreset?.id || '';
  const currentDefaultLower = String(currentPreset?.defaultShopName || '').trim().toLowerCase();

  if (lower === 'tiệm cà phê & bánh' && currentPresetId !== 'retail_fnb') {
    return true;
  }

  if (currentDefaultLower && lower === currentDefaultLower) {
    return false;
  }

  const defaultNamesSet = new Set();
  const addDefaultName = (val) => {
    const normalized = String(val || '').trim().toLowerCase();
    if (normalized) defaultNamesSet.add(normalized);
  };

  if (Array.isArray(allDefaultNames) && allDefaultNames.length > 0) {
    allDefaultNames.forEach(addDefaultName);
  }
  INDUSTRY_CATEGORIES_L1.forEach((p) => addDefaultName(p?.defaultShopName));
  INDUSTRY_CATALOG_L2.forEach((p) => addDefaultName(p?.defaultShopName));
  Object.values(INDUSTRY_PRESETS).forEach((p) => addDefaultName(p?.defaultShopName));

  if (currentDefaultLower) {
    defaultNamesSet.delete(currentDefaultLower);
  }

  return defaultNamesSet.has(lower);
}
