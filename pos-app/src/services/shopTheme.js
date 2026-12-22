export const SHOP_THEMES = {
  mint: { id: 'mint', name: 'Xanh Mint', primary: '#059669', light: '#ecfdf5', border: '#a7f3d0', text: '#047857' },
  rose: { id: 'rose', name: 'Hồng Đào', primary: '#e11d48', light: '#fff1f2', border: '#fecdd3', text: '#be123c' },
  amber: { id: 'amber', name: 'Cam Ấm', primary: '#d97706', light: '#fffbeb', border: '#fde68a', text: '#b45309' },
  blue: { id: 'blue', name: 'Xanh Biển', primary: '#2563eb', light: '#eff6ff', border: '#bfdbfe', text: '#1d4ed8' },
  violet: { id: 'violet', name: 'Tím Pastel', primary: '#7c3aed', light: '#f5f3ff', border: '#ddd6fe', text: '#6d28d9' },
  coffee: { id: 'coffee', name: 'Nâu Cà Phê', primary: '#92400e', light: '#fef3c7', border: '#fde68a', text: '#78350f' },
};

const STORAGE_KEY = 'fdl_shop_brand_v1';

export function loadShopBrand() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        shopName: parsed.shopName || '',
        logoUrl: parsed.logoUrl || '',
        themeId: SHOP_THEMES[parsed.themeId] ? parsed.themeId : 'mint',
      };
    }
  } catch {}
  return { shopName: '', logoUrl: '', themeId: 'mint' };
}

export function saveShopBrand(brand) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(brand));
    window.dispatchEvent(new CustomEvent('fdl-brand-updated', { detail: brand }));
  } catch {}
}

export function getShopTheme(themeId) {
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
