export const COLOR_FAMILIES = [
  {
    id: 'green',
    name: 'Xanh Lá',
    dot: '#059669',
    shades: [
      { id: 'emerald_soft', name: 'Ngọc Dịu', primary: '#10b981', light: '#ecfdf5', border: '#a7f3d0', text: '#047857' },
      { id: 'mint', name: 'Xanh Mint', primary: '#059669', light: '#ecfdf5', border: '#a7f3d0', text: '#047857' },
      { id: 'emerald_deep', name: 'Lá Đậm', primary: '#047857', light: '#d1fae5', border: '#6ee7b7', text: '#065f46' },
      { id: 'teal', name: 'Xanh Cổ Vịt', primary: '#0d9488', light: '#f0fdfa', border: '#99f6e4', text: '#0f766e' },
      { id: 'lime_pro', name: 'Matcha', primary: '#16a34a', light: '#f0fdf4', border: '#bbf7d0', text: '#15803d' },
    ],
  },
  {
    id: 'blue',
    name: 'Xanh Biển',
    dot: '#2563eb',
    shades: [
      { id: 'sky', name: 'Xanh Trời', primary: '#0ea5e9', light: '#f0f9ff', border: '#bae6fd', text: '#0369a1' },
      { id: 'cyan', name: 'Xanh Băng', primary: '#0284c7', light: '#e0f2fe', border: '#7dd3fc', text: '#075985' },
      { id: 'blue', name: 'Xanh Biển', primary: '#2563eb', light: '#eff6ff', border: '#bfdbfe', text: '#1d4ed8' },
      { id: 'cobalt', name: 'Cobalt Đậm', primary: '#1d4ed8', light: '#dbeafe', border: '#93c5fd', text: '#1e40af' },
      { id: 'navy', name: 'Xanh Navy', primary: '#1e3a8a', light: '#eff6ff', border: '#bfdbfe', text: '#1e3a8a' },
    ],
  },
  {
    id: 'violet',
    name: 'Tím',
    dot: '#7c3aed',
    shades: [
      { id: 'indigo_soft', name: 'Chàm Nhẹ', primary: '#6366f1', light: '#eef2ff', border: '#c7d2fe', text: '#4338ca' },
      { id: 'indigo', name: 'Xanh Chàm', primary: '#4f46e5', light: '#eef2ff', border: '#a5b4fc', text: '#3730a3' },
      { id: 'violet', name: 'Tím Pastel', primary: '#7c3aed', light: '#f5f3ff', border: '#ddd6fe', text: '#6d28d9' },
      { id: 'purple', name: 'Tím Hoàng Gia', primary: '#9333ea', light: '#faf5ff', border: '#e9d5ff', text: '#7e22ce' },
      { id: 'plum', name: 'Tím Mận', primary: '#6b21a8', light: '#f3e8ff', border: '#d8b4fe', text: '#581c87' },
    ],
  },
  {
    id: 'rose',
    name: 'Hồng',
    dot: '#e11d48',
    shades: [
      { id: 'pink_soft', name: 'Hồng Phấn', primary: '#ec4899', light: '#fdf2f8', border: '#fbcfe8', text: '#be185d' },
      { id: 'rose', name: 'Hồng Đào', primary: '#e11d48', light: '#fff1f2', border: '#fecdd3', text: '#be123c' },
      { id: 'magenta', name: 'Hồng Sen', primary: '#db2777', light: '#fdf2f8', border: '#f9a8d4', text: '#9d174d' },
      { id: 'fuchsia', name: 'Hồng Fuchsia', primary: '#c026d3', light: '#fdf4ff', border: '#f0abfc', text: '#a21caf' },
      { id: 'berry', name: 'Hồng Dâu Đậm', primary: '#9f1239', light: '#ffe4e6', border: '#fda4af', text: '#881337' },
    ],
  },
  {
    id: 'red',
    name: 'Đỏ',
    dot: '#dc2626',
    shades: [
      { id: 'coral', name: 'Đỏ San Hô', primary: '#f43f5e', light: '#fff1f2', border: '#fecdd3', text: '#e11d48' },
      { id: 'red', name: 'Đỏ Tươi', primary: '#ef4444', light: '#fef2f2', border: '#fecaca', text: '#dc2626' },
      { id: 'crimson', name: 'Đỏ Thẫm', primary: '#dc2626', light: '#fef2f2', border: '#fca5a5', text: '#b91c1c' },
      { id: 'ruby', name: 'Đỏ Ruby', primary: '#b91c1c', light: '#fee2e2', border: '#fca5a5', text: '#991b1b' },
      { id: 'wine', name: 'Đỏ Đô', primary: '#881337', light: '#fff1f2', border: '#fda4af', text: '#881337' },
    ],
  },
  {
    id: 'orange',
    name: 'Cam & Nâu',
    dot: '#d97706',
    shades: [
      { id: 'orange_bright', name: 'Cam Tươi', primary: '#f97316', light: '#fff7ed', border: '#fed7aa', text: '#c2410c' },
      { id: 'tangerine', name: 'Cam Cháy', primary: '#ea580c', light: '#ffedd5', border: '#fdba74', text: '#9a3412' },
      { id: 'amber', name: 'Cam Ấm', primary: '#d97706', light: '#fffbeb', border: '#fde68a', text: '#b45309' },
      { id: 'coffee', name: 'Nâu Cà Phê', primary: '#92400e', light: '#fef3c7', border: '#fde68a', text: '#78350f' },
      { id: 'espresso', name: 'Nâu Espresso', primary: '#78350f', light: '#fef3c7', border: '#fcd34d', text: '#451a03' },
    ],
  },
  {
    id: 'yellow',
    name: 'Vàng & Ô-liu',
    dot: '#ca8a04',
    shades: [
      { id: 'gold', name: 'Vàng Mật', primary: '#eab308', light: '#fefce8', border: '#fef08a', text: '#a16207' },
      { id: 'ochre', name: 'Vàng Nghệ', primary: '#ca8a04', light: '#fef9c3', border: '#fde047', text: '#854d0e' },
      { id: 'olive', name: 'Xanh Ô-liu', primary: '#65a30d', light: '#f7fee7', border: '#d9f99d', text: '#4d7c0f' },
      { id: 'moss', name: 'Rêu Đậm', primary: '#4d7c0f', light: '#ecfccb', border: '#bef264', text: '#3f6212' },
      { id: 'bronze', name: 'Vàng Đồng', primary: '#a16207', light: '#fefce8', border: '#fde047', text: '#713f12' },
    ],
  },
  {
    id: 'neutral',
    name: 'Đen & Xám',
    dot: '#1e293b',
    shades: [
      { id: 'slate_soft', name: 'Xám Bạc', primary: '#64748b', light: '#f8fafc', border: '#e2e8f0', text: '#334155' },
      { id: 'slate', name: 'Xám Đá', primary: '#475569', light: '#f1f5f9', border: '#cbd5e1', text: '#1e293b' },
      { id: 'charcoal', name: 'Than Chì', primary: '#334155', light: '#f1f5f9', border: '#cbd5e1', text: '#0f172a' },
      { id: 'obsidian', name: 'Đen Navy', primary: '#1e293b', light: '#f8fafc', border: '#cbd5e1', text: '#0f172a' },
      { id: 'noir', name: 'Đen Tối Giản', primary: '#0f172a', light: '#f8fafc', border: '#cbd5e1', text: '#0f172a' },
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
  const clean = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#059669';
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

const STORAGE_KEY = 'fdl_shop_brand_v1';

export function loadShopBrand() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const tid = parsed.themeId || 'mint';
      const isValid = Boolean(SHOP_THEMES[tid]) || String(tid).startsWith('custom:#');
      return {
        shopName: parsed.shopName || '',
        logoUrl: parsed.logoUrl || '',
        phone: parsed.phone || '',
        address: parsed.address || '',
        receiptFooter: parsed.receiptFooter || '',
        themeId: isValid ? tid : 'mint',
      };
    }
  } catch {}
  return { shopName: '', logoUrl: '', phone: '', address: '', receiptFooter: '', themeId: 'mint' };
}

export function saveShopBrand(brand) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(brand));
    window.dispatchEvent(new CustomEvent('fdl-brand-updated', { detail: brand }));
  } catch {}
}

export function getShopTheme(themeId) {
  if (String(themeId || '').startsWith('custom:#')) {
    return buildCustomTheme(String(themeId).slice(7));
  }
  return SHOP_THEMES[themeId] || SHOP_THEMES.mint;
}

export function resizeImageToDataUrl(file, maxSize = 180) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch (e) {
          if (rawUrl.length > 0 && rawUrl.length < 350000) resolve(rawUrl);
          else reject(new Error('Không thể nén ảnh này. Hãy thử ảnh JPG hoặc PNG.'));
        }
      };
      img.onerror = () => {
        if (rawUrl.length > 0 && rawUrl.length < 350000) resolve(rawUrl);
        else reject(new Error('Trình duyệt không đọc được định dạng ảnh này (hãy chọn JPG/PNG/WEBP).'));
      };
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error('Không thể đọc file ảnh từ máy.'));
    reader.readAsDataURL(file);
  });
}

export function getProductVisual(product) {
  const name = String(product?.displayName || product?.name || '').toLowerCase();
  const cat = String(product?.category || '').toLowerCase();

  if (name.includes('cà phê') || name.includes('bạc xỉu') || name.includes('coffee')) {
    return { emoji: '☕', bg: 'from-amber-50 to-orange-100/80' };
  }
  if (name.includes('trà sữa') || name.includes('matcha') || name.includes('latte')) {
    return { emoji: '🧋', bg: 'from-emerald-50 to-teal-100/80' };
  }
  if (name.includes('trà') || name.includes('đào')) {
    return { emoji: '🍹', bg: 'from-orange-50 to-rose-100/80' };
  }
  if (name.includes('bánh mì')) {
    return { emoji: '🥖', bg: 'from-yellow-50 to-amber-100/80' };
  }
  if (name.includes('croissant') || name.includes('bánh')) {
    return { emoji: '🥐', bg: 'from-amber-50 to-yellow-100/80' };
  }
  if (name.includes('xôi') || name.includes('cơm')) {
    return { emoji: '🍱', bg: 'from-rose-50 to-orange-100/80' };
  }
  if (name.includes('suối') || name.includes('nước')) {
    return { emoji: '💧', bg: 'from-sky-50 to-blue-100/80' };
  }
  if (name.includes('sting') || name.includes('bò húc') || cat.includes('đóng chai')) {
    return { emoji: '🥤', bg: 'from-red-50 to-pink-100/80' };
  }
  if (cat.includes('combo') || name.includes('combo')) {
    return { emoji: '🎁', bg: 'from-purple-50 to-pink-100/80' };
  }
  if (cat.includes('đồ ăn')) {
    return { emoji: '🍽️', bg: 'from-orange-50 to-amber-100/80' };
  }
  return { emoji: '🛍️', bg: 'from-slate-50 to-emerald-50' };
}
