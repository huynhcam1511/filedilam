import {
  filterByPeriod,
  getTodayKey,
  parseItemDate,
  summarizePeriodFinancials,
} from './quota.js';

export const ZALO_SUPPORT_INFO = {
  phone: '0938134576',
  displayPhone: '0938 134 576',
  url: 'https://zalo.me/0938134576',
};

export function normalizeVietnameseText(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export const HELP_SUGGESTION_CHIPS = [
  {
    id: 'today_sales',
    label: 'Hôm nay bán mấy đơn?',
    query: 'Hôm nay bán mấy đơn, doanh thu hôm nay bao nhiêu?',
  },
  {
    id: 'low_stock',
    label: 'Hàng sắp hết tồn',
    query: 'Sản phẩm nào sắp hết hàng?',
  },
  {
    id: 'receivable_debt',
    label: 'Ai đang nợ cửa hàng?',
    query: 'Ai đang nợ, tổng công nợ khách hàng?',
  },
  {
    id: 'current_shift',
    label: 'Ca làm hiện tại',
    query: 'Ca hiện tại ai đang mở?',
  },
  {
    id: 'top_selling',
    label: 'Mặt hàng bán chạy',
    query: 'Top sản phẩm bán chạy nhất',
  },
  {
    id: 'pending_cod',
    label: 'Đơn chờ giao & COD',
    query: 'Đơn chờ giao và chờ đối soát COD',
  },
  {
    id: 'stock_drop',
    label: 'Tại sao kho bị sụt tồn?',
    query: 'Tại sao kho bị sụt tồn, trừ kho ở đâu?',
  },
  {
    id: 'vietqr',
    label: 'Cài đặt VietQR',
    query: 'Cài đặt tài khoản ngân hàng VietQR ở đâu?',
  },
  {
    id: 'print_bill',
    label: 'Cài máy in K58 / K80',
    query: 'Thiết lập in bill máy in K80 ở đâu?',
  },
  {
    id: 'vtp_shipping',
    label: 'Kết nối Viettel Post',
    query: 'Cài đặt token vận chuyển Viettel Post ở đâu?',
  },
  {
    id: 'clear_demo',
    label: 'Xóa dữ liệu mẫu',
    query: 'Xóa dữ liệu mẫu để bán thật ở đâu?',
  },
  {
    id: 'create_pos_order',
    label: 'Cách tạo đơn bán hàng',
    query: 'Thao tác tạo đơn bán hàng 2 bước và giao hàng trên POS như thế nào?',
  },
  {
    id: 'setup_shipping',
    label: 'Thiết lập vận chuyển ở đâu?',
    query: 'Thiết lập đối tác giao hàng GHN, GHTK, J&T, Viettel Post ở đâu?',
  },
  {
    id: 'export_carrier_excel',
    label: 'Xuất Excel đẩy đơn ĐVVC',
    query: 'Xuất file Excel theo mẫu Viettel Post, GHN, GHTK, J&T ở đâu?',
  },
  {
    id: 'stock_in_create',
    label: 'Nhập hàng từ nhà cung cấp',
    query: 'Cách lập phiếu nhập kho hàng hóa và công nợ NCC?',
  },
  {
    id: 'stock_cancel',
    label: 'Hủy phiếu kho lập nhầm',
    query: 'Cách hủy phiếu xuất nhập kho để hoàn tồn và công nợ?',
  },
  {
    id: 'add_product_bom',
    label: 'Thêm sản phẩm & Định lượng',
    query: 'Thêm sản phẩm mới, trọng lượng gram và công thức BOM ở đâu?',
  },
  {
    id: 'hr_staff_roles',
    label: 'Tạo tài khoản nhân viên',
    query: 'Cách cấp tài khoản Email hoặc SĐT mật khẩu và phân quyền nhân viên?',
  },
  {
    id: 'cashbook_entry',
    label: 'Ghi phiếu Thu – Chi & Quỹ',
    query: 'Cách lập phiếu thu chi ngoài bán hàng trong Sổ quỹ?',
  },
  {
    id: 'reports_live',
    label: 'Xem báo cáo doanh thu & lãi lỗ',
    query: 'Xem báo cáo doanh thu, mặt hàng và lãi lỗ ở đâu?',
  },
  {
    id: 'brand_logo_theme',
    label: 'Đổi logo & màu thương hiệu',
    query: 'Đổi logo, thông tin cửa hàng và màu thương hiệu ở đâu?',
  },
  {
    id: 'account_security',
    label: 'Liên kết Google & Đổi mật khẩu',
    query: 'Liên kết đăng nhập Google và đổi mật khẩu tài khoản ở đâu?',
  },
  {
    id: 'pos_passcode',
    label: 'Passcode 6 số khóa POS',
    query: 'Cách bật tắt passcode 6 số khóa quầy POS ở đâu?',
  },
  {
    id: 'vtp_excel_scn',
    label: 'Xuất Excel Viettel Post (SCN)',
    query: 'Xuất file Excel đơn hàng Viettel Post SCN ở đâu?',
  },
  {
    id: 'loyalty_points',
    label: 'Tích & Đổi điểm khách hàng',
    query: 'Cách bật tích điểm và đổi điểm khách hàng theo SĐT?',
  },
  {
    id: 'kitchen_kds',
    label: 'Cổng Bếp / Bar & Báo hết món',
    query: 'Cổng Bếp / Bar Theo phiếu, Theo món và Báo hết món dùng thế nào?',
  },
  {
    id: 'trial_fair_use',
    label: 'Hạn mức Dùng thử 14 ngày',
    query: 'Hạn mức dùng thử 14 ngày Fair Use và gói Miễn phí 0đ ra sao?',
  },
  {
    id: 'support_escalation',
    label: 'Hỗ trợ Zalo & Báo lỗi / Góp ý',
    query: 'Cần hỗ trợ trực tiếp Zalo 0938.134.576 hoặc gửi ticket TCK ở đâu?',
  },
];

function formatVnd(amount) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(amount) || 0))} đ`;
}

function getLocalDateFormats(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return {
    localYmd: `${y}-${m}-${d}`,
    localDmy: `${d}/${m}/${y}`,
    utcYmd: getTodayKey(now),
  };
}

function isSameCalendarDay(dateObj, now) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return false;
  return (
    dateObj.getFullYear() === now.getFullYear() &&
    dateObj.getMonth() === now.getMonth() &&
    dateObj.getDate() === now.getDate()
  );
}

function isOrderToday(order, now = new Date()) {
  if (!order || typeof order !== 'object') return false;
  const { localYmd, localDmy, utcYmd } = getLocalDateFormats(now);
  const rawDateStr = String(order.dateStr || '').trim();
  const rawDate = String(order.date || '').trim();

  if (
    rawDateStr === localDmy ||
    rawDateStr.startsWith(localYmd) ||
    rawDateStr.startsWith(utcYmd) ||
    rawDate === localDmy ||
    rawDate.startsWith(localYmd) ||
    rawDate.startsWith(utcYmd)
  ) {
    return true;
  }

  const parsed = parseItemDate(order);
  if (!parsed) return false;
  return isSameCalendarDay(parsed, now);
}

function isOrderCancelledOrRefunded(order) {
  if (!order || typeof order !== 'object') return true;
  return (
    order.status === 'refunded' ||
    order.status === 'cancelled' ||
    order.shippingStatus === 'cancelled'
  );
}

function isSellableLowStockItem(p) {
  if (!p || typeof p !== 'object') return false;
  if (p.status === 'cancelled' || p.active === false) return false;
  const idUpper = String(p.id || '').toUpperCase();
  if (p.isMaterial === true || p.itemKind === 'MAT' || idUpper.startsWith('MAT-')) {
    return false;
  }
  const stock = Number(p.stock ?? 0);
  const minStock = Number(p.minStock ?? 5);
  return stock <= minStock;
}

function includesAny(normText, phrases = []) {
  return phrases.some((p) => normText.includes(p));
}

const STOP_WORDS = new Set([
  'toi', 'muon', 'lam', 'sao', 'o', 'dau', 'la', 'gi', 'the', 'nao',
  'cho', 'hoi', 'cach', 'xem', 'duoc', 'khong', 'nhi', 'minh', 'ban',
  'co', 'va', 'voi', 'cua', 'nay', 'tren', 'trong', 'de', 'khi', 'thi',
  'a', 'nha', 'nhe', 'giup', 'voi', 'di', 've', 'tu', 'den', 'cac', 'nhung',
]);

function tokenizeMeaningful(normText) {
  return String(normText || '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !STOP_WORDS.has(t));
}

function isCostOrProfitQuery(normText) {
  return includesAny(normText, [
    'gia von',
    'loi lo',
    'lai lo',
    'loi nhuan',
    'lai rong',
    'lai gop',
    'cogs',
    'bao cao tai chinh',
    'bao cao loi lo',
    'bien loi nhuan',
    'chi phi',
    'tong chi',
    'tien loi',
    'lai thang',
    'loi thang',
    'gia nhap',
    'gia goc',
  ]);
}

function isGreetingOrCapabilityQuery(normText) {
  const clean = normText.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return false;
  const greetingExact = [
    'hi', 'hello', 'hey', 'alo', 'chao', 'xin chao', 'chao ban', 'chao shop',
    'chao tro ly', 'tro giup', 'huong dan', 'ban lam duoc gi', 'lam duoc gi',
    'ban la ai', 'giup gi duoc', 'co tinh nang gi', 'menu ho tro',
  ];
  if (greetingExact.includes(clean)) return true;

  const hasGreetingLead = /^(?:hi|hello|hey|alo|xin chao|chao)(?:\s|$)/.test(clean);
  const asksCapabilities = includesAny(clean, [
    'ban lam duoc gi',
    'lam duoc gi',
    'giup duoc gi',
    'co the lam gi',
    'tro giup gi',
  ]);

  if (asksCapabilities) return true;
  if (hasGreetingLead) {
    const tokens = tokenizeMeaningful(clean).filter(
      (t) => !['hi', 'hello', 'hey', 'alo', 'xin', 'chao', 'tro', 'ly', 'shop'].includes(t)
    );
    return tokens.length === 0;
  }
  return false;
}

function buildGreetingSnapshotAnswer({ orders = [], products = [], shifts = [], now = new Date() }) {
  const validTodayOrders = (Array.isArray(orders) ? orders : []).filter(
    (o) => !isOrderCancelledOrRefunded(o) && isOrderToday(o, now)
  );
  const todayCount = validTodayOrders.length;
  const todayRevenue = validTodayOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);

  const lowStockCount = (Array.isArray(products) ? products : []).filter(isSellableLowStockItem).length;
  const openShifts = (Array.isArray(shifts) ? shifts : []).filter((s) => s && s.status === 'open');
  const shiftSummary = openShifts.length > 0
    ? `Ca đang mở: ${openShifts[0].staffName || openShifts[0].cashierName || 'Thu ngân'} (${openShifts[0].id || 'Đang trực'})`
    : 'Chưa có ca nào đang mở';

  return {
    id: 'live-greeting-snapshot',
    type: 'live',
    title: 'Xin chào! Trợ lý File Đi Làm sẵn sàng hỗ trợ',
    answer: `Tình hình hôm nay: ${todayCount} đơn hợp lệ (${formatVnd(todayRevenue)}) • ${lowStockCount} sản phẩm sắp hết • ${shiftSummary}.`,
    bullets: [
      'Tra cứu sản phẩm / nguyên liệu theo mã (PRD-, MAT-) hoặc tên món',
      'Tra cứu đơn hàng theo mã (POS-), số điện thoại hoặc tên khách hàng',
      'Xem nhanh top món bán chạy, khách mua nhiều, đơn chờ giao & đối soát COD',
      'Hỏi cách thao tác POS, VietQR, in bill K58/K80, kết nối ĐVVC & phân quyền',
    ],
    targetTab: null,
    settingsSubTab: null,
    tourContext: null,
    suggestions: HELP_SUGGESTION_CHIPS.slice(0, 3),
    zaloSupport: null,
  };
}

function formatPaymentStatusLabel(order) {
  if (!order) return '';
  if (order.status === 'refunded') return 'Đã hoàn tiền';
  if (order.status === 'cancelled') return 'Đã hủy';
  if (order.paymentMethod === 'debt' || order.paymentStatus === 'debt' || order.paymentStatus === 'unpaid') {
    return 'Ghi nợ';
  }
  if (order.paymentMethod === 'split') return 'Thanh toán kết hợp';
  if (order.paymentMethod === 'cod') {
    return order.codStatus === 'settled' || order.codStatus === 'paid'
      ? 'COD đã đối soát'
      : 'COD chờ đối soát';
  }
  return 'Đã thanh toán';
}

function formatShippingStatusLabel(order) {
  if (!order) return '';
  const raw = String(order.carrierStatus || order.shippingStatus || '').trim();
  const map = {
    new: 'Chờ lấy hàng',
    picked: 'Đã lấy hàng',
    shipping: 'Đang giao',
    delivering: 'Đang giao',
    delivered: 'Giao thành công',
    cancelled: 'Đã hủy giao',
    returned: 'Hoàn hàng',
  };
  return map[raw.toLowerCase()] || raw;
}

function buildOrderLookupAnswer(orders = [], normText = '') {
  const safeOrders = Array.isArray(orders) ? orders : [];
  const codeMatch = normText.match(/\b((?:pos|dh)-[a-z0-9]+)\b/i);
  const phoneMatch = normText.match(/(?:^|\D)(0\d{8,10})(?:\D|$)/);
  const customerPhraseMatch = normText.match(
    /(?:don hang cua|don cua|tim don cua|tim don|tra cuu don|tra don|don hang)\s+([a-z0-9\s]{2,40})$/i
  );

  const guideNoisePhrases = [
    'hom qua', 'hom nay', 'cu', 'cu o dau', 'o dau', 'viettel post', 'ghn', 'ghtk',
    'doi soat', 'van don', 'tao don', 'cho giao', 'chua giao', 'dang giao', 'cod',
    'nhu the nao', 'the nao', 'la gi',
  ];

  let lookupMode = null;
  let queryToken = '';

  if (codeMatch) {
    lookupMode = 'code';
    queryToken = codeMatch[1].toUpperCase();
  } else if (phoneMatch) {
    lookupMode = 'phone';
    queryToken = phoneMatch[1];
  } else if (customerPhraseMatch) {
    const candidate = customerPhraseMatch[1].trim();
    if (
      candidate.length >= 2 &&
      !guideNoisePhrases.some((g) => candidate === g || candidate.startsWith(`${g} `) || candidate.endsWith(` ${g}`))
    ) {
      lookupMode = 'name';
      queryToken = candidate;
    }
  }

  if (!lookupMode || !queryToken) return null;

  const matched = safeOrders.filter((o) => {
    if (!o || typeof o !== 'object') return false;
    if (lookupMode === 'code') {
      return String(o.id || '').toUpperCase().includes(queryToken);
    }
    if (lookupMode === 'phone') {
      const pDigits = String(o.customerPhone || o.phone || '').replace(/\D/g, '');
      return pDigits.includes(queryToken);
    }
    const cname = normalizeVietnameseText(o.customerName || '');
    return cname && (cname.includes(queryToken) || tokenizeMeaningful(queryToken).every((t) => cname.includes(t)));
  });

  if (matched.length === 0) {
    return {
      id: 'live-order-lookup-empty',
      type: 'live',
      title: 'Không tìm thấy đơn hàng khớp yêu cầu',
      answer: `Chưa tìm thấy đơn hàng nào khớp với "${queryToken}". Bạn có thể mở màn hình Đơn hàng để tra cứu toàn bộ danh sách.`,
      bullets: ['Kiểm tra lại mã đơn (VD: POS-100001), số điện thoại 10 số hoặc tên khách hàng.'],
      targetTab: 'orders',
      settingsSubTab: null,
      tourContext: 'orders',
      zaloSupport: null,
    };
  }

  const top3 = matched.slice(0, 3);
  return {
    id: 'live-order-lookup',
    type: 'live',
    title: `Tìm thấy ${matched.length} đơn hàng khớp "${queryToken}"`,
    answer: `Hiển thị ${top3.length} đơn gần nhất khớp với tra cứu của bạn:`,
    bullets: top3.map((o) => {
      const parts = [
        `${o.id || 'Đơn hàng'}: ${formatVnd(o.total || 0)}`,
        formatPaymentStatusLabel(o),
      ];
      const shipLabel = formatShippingStatusLabel(o);
      if (shipLabel) parts.push(`Giao: ${shipLabel}`);
      if (o.trackingCode) parts.push(`Mã vận đơn: ${o.trackingCode}`);
      const codAmt = Number(o.codAmount ?? o.codValue ?? (o.paymentMethod === 'cod' ? o.total : 0)) || 0;
      if (codAmt > 0 && o.paymentMethod === 'cod') parts.push(`COD: ${formatVnd(codAmt)}`);
      if (o.customerName) parts.push(o.customerName);
      return parts.join(' • ');
    }),
    targetTab: 'orders',
    settingsSubTab: null,
    tourContext: 'orders',
    zaloSupport: null,
  };
}

function buildProductLookupAnswer(products = [], normText = '', roleMode = 'owner') {
  const activeProducts = (Array.isArray(products) ? products : []).filter(
    (p) => p && typeof p === 'object' && p.status !== 'cancelled' && p.active !== false
  );

  const codeMatch = normText.match(/\b((?:prd|mat|sem)-[a-z0-9]+)\b/i);
  const hasProductHint = includesAny(normText, [
    'con may', 'ton kho', 'gia ban', 'bao nhieu', 'con hang', 'con bao nhieu',
    'tra cuu san pham', 'kiem tra ton', 'gia ', 'san pham ', 'nguyen lieu ',
  ]);

  let matched = [];
  if (codeMatch) {
    const codeUpper = codeMatch[1].toUpperCase();
    matched = activeProducts.filter((p) => String(p.id || '').toUpperCase().includes(codeUpper));
    if (matched.length === 0) {
      const targetTab = codeUpper.startsWith('MAT-') ? 'materials' : 'inventory';
      return {
        id: 'live-product-lookup-empty',
        type: 'live',
        title: `Không tìm thấy mã ${codeUpper}`,
        answer: `Không tìm thấy hàng hóa hoặc nguyên vật liệu có mã ${codeUpper} đang hoạt động.`,
        bullets: ['Bấm "Đi tới màn hình" để kiểm tra danh sách tồn kho hoặc tìm theo tên khác.'],
        targetTab,
        settingsSubTab: null,
        tourContext: targetTab,
        zaloSupport: null,
      };
    }
  } else {
    // Strip common query words to match product name cleanly
    const stripped = normText
      .replace(/\b(san pham|nguyen lieu|mon|hang|con may|con bao nhieu|ton kho|gia ban|gia|bao nhieu|con khong|con|khong|kiem tra|tra cuu|xem|cho hoi|con lai)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const queryTokens = tokenizeMeaningful(stripped || normText);

    const scored = [];
    for (const p of activeProducts) {
      const pName = normalizeVietnameseText(p.displayName || p.name || '');
      if (!pName) continue;
      if (normText.includes(pName) && pName.length >= 3) {
        scored.push({ p, score: pName.length + 20 });
        continue;
      }
      if (stripped && stripped.length >= 2 && pName.includes(stripped)) {
        scored.push({ p, score: stripped.length + 10 });
        continue;
      }
      if (hasProductHint && queryTokens.length > 0) {
        const nameTokens = tokenizeMeaningful(pName);
        const hits = queryTokens.filter((qt) => nameTokens.some((nt) => nt.includes(qt) || qt.includes(nt)));
        if (hits.length > 0 && hits.length >= Math.min(queryTokens.length, nameTokens.length)) {
          scored.push({ p, score: hits.length * 5 });
        }
      }
    }

    scored.sort((a, b) => b.score - a.score);
    matched = scored.map((s) => s.p);
  }

  if (matched.length === 0) return null;

  const top5 = matched.slice(0, 5);
  const allMaterials = top5.every(
    (p) => p.isMaterial === true || p.itemKind === 'MAT' || String(p.id || '').toUpperCase().startsWith('MAT-')
  );
  const targetTab = allMaterials ? 'materials' : 'inventory';

  return {
    id: 'live-product-lookup',
    type: 'live',
    title: `Thông tin ${top5.length === 1 ? (top5[0].displayName || top5[0].name) : `${matched.length} mặt hàng khớp`}`,
    answer: `Đã tìm thấy ${matched.length} mặt hàng đang hoạt động khớp với tra cứu:`,
    bullets: top5.map((p) => {
      const unit = p.unit ? ` ${p.unit}` : '';
      const stock = Number(p.stock ?? 0);
      const minStock = Number(p.minStock ?? 5);
      const priceStr = formatVnd(p.price || 0);
      const parts = [
        `${p.displayName || p.name} (${p.id || '-'})`,
        `Tồn: ${stock}${unit} (định mức ${minStock})`,
        `Giá bán: ${priceStr}`,
      ];
      if (roleMode !== 'staff' && p.cost !== undefined && p.cost !== null) {
        parts.push(`Giá vốn: ${formatVnd(p.cost)}`);
      }
      return parts.join(' • ');
    }),
    targetTab,
    settingsSubTab: null,
    tourContext: targetTab,
    zaloSupport: null,
  };
}

function detectQueryPeriod(normText) {
  if (includesAny(normText, ['hom nay', 'ngay nay', 'trong ngay'])) return 'today';
  if (includesAny(normText, ['7 ngay', 'bay ngay', 'tuan nay', 'tuan qua'])) return '7d';
  if (includesAny(normText, ['thang nay', 'trong thang'])) return 'month';
  return 'all';
}

function buildTopSellingAnswer(orders = [], normText = '', now = new Date()) {
  const period = detectQueryPeriod(normText);
  const validOrders = (Array.isArray(orders) ? orders : []).filter((o) => !isOrderCancelledOrRefunded(o));
  const scopedOrders = period === 'all' ? validOrders : filterByPeriod(validOrders, period, now);

  const itemMap = new Map();
  for (const o of scopedOrders) {
    const items = Array.isArray(o.items) ? o.items : [];
    for (const it of items) {
      if (!it) continue;
      const key = it.id || normalizeVietnameseText(it.name || '');
      if (!key) continue;
      const qty = Math.max(0, Number(it.qty) || 0);
      const rev = Math.max(0, (Number(it.price) || 0) * qty - (Number(it.itemDiscount) || 0));
      const prev = itemMap.get(key) || { name: it.name || it.id || 'Sản phẩm', qty: 0, revenue: 0 };
      prev.qty += qty;
      prev.revenue += rev;
      itemMap.set(key, prev);
    }
  }

  const ranked = Array.from(itemMap.values())
    .filter((x) => x.qty > 0 || x.revenue > 0)
    .sort((a, b) => (b.qty - a.qty) || (b.revenue - a.revenue));

  const periodLabel =
    period === 'today' ? 'hôm nay' : period === '7d' ? '7 ngày qua' : period === 'month' ? 'tháng này' : 'tổng hợp';

  if (ranked.length === 0) {
    return {
      id: 'live-top-selling-empty',
      type: 'live',
      title: `Top sản phẩm bán chạy (${periodLabel})`,
      answer: `Chưa có dữ liệu món bán ra trong kỳ ${periodLabel}.`,
      bullets: ['Mở Báo cáo mặt hàng để xem thống kê chi tiết theo từng nhóm sản phẩm.'],
      targetTab: 'report_products',
      settingsSubTab: null,
      tourContext: 'report_products',
      zaloSupport: null,
    };
  }

  const top5 = ranked.slice(0, 5);
  return {
    id: 'live-top-selling',
    type: 'live',
    title: `Top ${top5.length} mặt hàng bán chạy (${periodLabel})`,
    answer: `Tổng hợp từ ${scopedOrders.length} đơn hợp lệ (${periodLabel}):`,
    bullets: top5.map((it) => `${it.name}: ${it.qty} lượt • ${formatVnd(it.revenue)}`),
    targetTab: 'report_products',
    settingsSubTab: null,
    tourContext: 'report_products',
    zaloSupport: null,
  };
}

function buildTopCustomersAnswer(orders = []) {
  const validOrders = (Array.isArray(orders) ? orders : []).filter((o) => !isOrderCancelledOrRefunded(o));
  const custMap = new Map();

  for (const o of validOrders) {
    const rawName = String(o.customerName || '').trim();
    const rawPhone = String(o.customerPhone || o.phone || '').trim();
    if (!rawName && !rawPhone) continue;
    const normName = normalizeVietnameseText(rawName);
    if (!rawPhone && (normName === 'khach le' || normName === 'khach vang lai')) continue;

    const key = o.customerId
      ? `id:${o.customerId}`
      : rawPhone
        ? `phone:${rawPhone.replace(/\D/g, '')}`
        : `name:${normName}`;

    const prev = custMap.get(key) || {
      name: rawName || 'Khách hàng',
      phone: rawPhone,
      count: 0,
      total: 0,
    };
    if (rawName && prev.name === 'Khách hàng') prev.name = rawName;
    if (rawPhone && !prev.phone) prev.phone = rawPhone;
    prev.count += 1;
    prev.total += Number(o.total) || 0;
    custMap.set(key, prev);
  }

  const ranked = Array.from(custMap.values())
    .sort((a, b) => (b.total - a.total) || (b.count - a.count));

  if (ranked.length === 0) {
    return {
      id: 'live-top-customers-empty',
      type: 'live',
      title: 'Khách hàng mua nhiều nhất',
      answer: 'Chưa có đơn hàng nào gắn tên hoặc số điện thoại khách hàng.',
      bullets: ['Khi tạo đơn trên POS, chọn hoặc nhập tên/SĐT khách để tích lũy lịch sử mua hàng.'],
      targetTab: 'customers',
      settingsSubTab: null,
      tourContext: 'customers',
      zaloSupport: null,
    };
  }

  const top5 = ranked.slice(0, 5);
  return {
    id: 'live-top-customers',
    type: 'live',
    title: `Top ${top5.length} khách hàng mua nhiều nhất`,
    answer: `Tổng hợp trên ${ranked.length} khách hàng đã ghi nhận giao dịch:`,
    bullets: top5.map((c) => `${c.name}${c.phone ? ` (${c.phone})` : ''}: ${c.count} đơn • ${formatVnd(c.total)}`),
    targetTab: 'customers',
    settingsSubTab: null,
    tourContext: 'customers',
    zaloSupport: null,
  };
}

function buildPendingDeliveryCodAnswer(orders = []) {
  const pendingStatuses = new Set(['new', 'shipping', 'picked', 'delivering']);
  const pendingOrders = (Array.isArray(orders) ? orders : []).filter((o) => {
    if (isOrderCancelledOrRefunded(o)) return false;
    const shipSt = String(o.shippingStatus || '').toLowerCase();
    const isShipping = pendingStatuses.has(shipSt);
    const isCodPending = o.paymentMethod === 'cod' && (o.codStatus === 'pending' || !o.codStatus);
    return isShipping || isCodPending;
  });

  if (pendingOrders.length === 0) {
    return {
      id: 'live-pending-cod-empty',
      type: 'live',
      title: 'Đơn chờ giao & Đối soát COD',
      answer: 'Hiện không có đơn nào đang chờ giao hoặc chờ đối soát COD.',
      bullets: ['Mở màn hình Đơn hàng & Vận đơn để tra cứu lịch sử giao hàng và đối soát.'],
      targetTab: 'orders',
      settingsSubTab: null,
      tourContext: 'orders',
      zaloSupport: null,
    };
  }

  const totalCodPending = pendingOrders.reduce((sum, o) => {
    if (o.paymentMethod === 'cod' && o.codStatus !== 'settled' && o.codStatus !== 'paid') {
      return sum + (Number(o.codAmount ?? o.codValue ?? o.total) || 0);
    }
    return sum;
  }, 0);

  const top5 = pendingOrders.slice(0, 5);
  return {
    id: 'live-pending-cod',
    type: 'live',
    title: `Có ${pendingOrders.length} đơn đang chờ giao / chờ COD`,
    answer: `Tổng giá trị COD chờ đối soát là ${formatVnd(totalCodPending)} trên ${pendingOrders.length} đơn đang xử lý.`,
    bullets: top5.map((o) => {
      const shipLabel = formatShippingStatusLabel(o) || 'Chờ xử lý';
      const codAmt = o.paymentMethod === 'cod' ? (Number(o.codAmount ?? o.codValue ?? o.total) || 0) : 0;
      const track = o.trackingCode ? ` • Mã VĐ: ${o.trackingCode}` : '';
      return `${o.id || 'Đơn hàng'}: ${formatVnd(o.total || 0)} • ${shipLabel}${codAmt > 0 ? ` • COD ${formatVnd(codAmt)}` : ''}${track}`;
    }),
    targetTab: 'orders',
    settingsSubTab: null,
    tourContext: 'orders',
    zaloSupport: null,
  };
}

function buildPeriodFinancialAnswer({ orders = [], cashbook = [], products = [], period = '7d', roleMode = 'owner', now = new Date() }) {
  const scopedOrders = filterByPeriod(orders, period, now).filter((o) => !isOrderCancelledOrRefunded(o));
  const scopedCashbook = filterByPeriod(cashbook, period, now).filter((c) => c && c.status !== 'cancelled');
  const periodLabel = period === 'today' ? 'hôm nay' : period === 'month' ? 'tháng này' : '7 ngày qua';

  if (roleMode === 'staff') {
    const rev = scopedOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    return {
      id: `live-period-sales-${period}`,
      type: 'live',
      title: `Doanh thu bán hàng ${periodLabel}`,
      answer: `Trong ${periodLabel} cửa hàng ghi nhận ${scopedOrders.length} đơn hợp lệ với tổng doanh thu ${formatVnd(rev)}.`,
      bullets: [
        `Số đơn hợp lệ (${periodLabel}): ${scopedOrders.length} đơn`,
        `Tổng doanh thu: ${formatVnd(rev)}`,
        'Số liệu hiển thị doanh thu bán hàng theo quyền Thu ngân.',
      ],
      targetTab: 'orders',
      settingsSubTab: null,
      tourContext: 'orders',
      zaloSupport: null,
    };
  }

  const summary = summarizePeriodFinancials({
    orders: scopedOrders,
    cashbook: scopedCashbook,
    products,
    period: 'all',
  });

  return {
    id: `live-period-finance-${period}`,
    type: 'live',
    title: `Tình hình Tài chính & Lãi lỗ (${periodLabel})`,
    answer: `Trong ${periodLabel}: ${summary.orderCount} đơn hợp lệ • Doanh thu ${formatVnd(summary.orderTotal)} • Chi phí ${formatVnd(summary.totalOut)} • Dòng tiền ròng ${formatVnd(summary.netCashflow)}.`,
    bullets: [
      `Doanh thu bán hàng (${summary.orderCount} đơn): ${formatVnd(summary.orderTotal)}`,
      `Lãi gộp ước tính (sau giá vốn): ${formatVnd(summary.grossProfit)}`,
      `Tổng chi phí sổ quỹ: ${formatVnd(summary.totalOut)} (${summary.outCount} phiếu chi)`,
      `Lãi ròng dòng tiền (Thu - Chi): ${formatVnd(summary.netCashflow)}`,
    ],
    targetTab: 'report_finance',
    settingsSubTab: null,
    tourContext: 'report_finance',
    zaloSupport: null,
  };
}

function buildTodaySalesAnswer(orders = [], roleMode = 'owner', now = new Date()) {
  const validTodayOrders = (Array.isArray(orders) ? orders : []).filter((o) => {
    if (isOrderCancelledOrRefunded(o)) return false;
    return isOrderToday(o, now);
  });

  const count = validTodayOrders.length;
  const totalRevenue = validTodayOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  if (count === 0) {
    return {
      id: 'live-today-sales',
      type: 'live',
      title: 'Tình hình bán hàng hôm nay',
      answer: 'Hôm nay cửa hàng chưa ghi nhận đơn hàng nào.',
      bullets: ['Bấm "Đi tới màn hình" để kiểm tra danh sách đơn hoặc mở Quầy bán hàng tạo đơn mới.'],
      targetTab: 'orders',
      settingsSubTab: null,
      tourContext: 'orders',
      zaloSupport: null,
    };
  }

  const roleNote =
    roleMode === 'staff'
      ? 'Số liệu hiển thị doanh thu bán hàng theo quyền Thu ngân.'
      : 'Bạn có thể mở danh sách đơn hàng để xem chi tiết từng hóa đơn hoặc đối soát thanh toán.';

  return {
    id: 'live-today-sales',
    type: 'live',
    title: 'Đơn hàng & Doanh thu hôm nay',
    answer: `Hôm nay cửa hàng đã bán ${count} đơn với tổng doanh thu ${formatVnd(totalRevenue)}.`,
    bullets: [
      `Số đơn hợp lệ hôm nay: ${count} đơn`,
      `Tổng doanh thu: ${formatVnd(totalRevenue)}`,
      roleNote,
    ],
    targetTab: 'orders',
    settingsSubTab: null,
    tourContext: 'orders',
    zaloSupport: null,
  };
}

function buildLowStockAnswer(products = []) {
  const sellableLowStock = (Array.isArray(products) ? products : [])
    .filter(isSellableLowStockItem)
    .sort((a, b) => Number(a.stock ?? 0) - Number(b.stock ?? 0));

  const top5 = sellableLowStock.slice(0, 5);

  if (top5.length === 0) {
    return {
      id: 'live-low-stock',
      type: 'live',
      title: 'Cảnh báo hàng sắp hết',
      answer: 'Hiện tại chưa có sản phẩm bán nào chạm ngưỡng tồn kho tối thiểu.',
      bullets: ['Bạn vẫn có thể mở màn hình Sắp hết hàng để kiểm tra hoặc điều chỉnh định mức tối thiểu.'],
      targetTab: 'lowstock',
      settingsSubTab: null,
      tourContext: 'lowstock',
      zaloSupport: null,
    };
  }

  return {
    id: 'live-low-stock',
    type: 'live',
    title: `Có ${sellableLowStock.length} sản phẩm sắp hết / hết hàng`,
    answer: `Dưới đây là ${top5.length} mặt hàng tồn thấp nhất cần ưu tiên nhập bổ sung:`,
    bullets: top5.map((p) => {
      const unit = p.unit ? ` ${p.unit}` : '';
      const minStock = Number(p.minStock ?? 5);
      return `${p.name || p.id}: còn ${Number(p.stock ?? 0)}${unit} (định mức ${minStock})`;
    }),
    targetTab: 'lowstock',
    settingsSubTab: null,
    tourContext: 'lowstock',
    zaloSupport: null,
  };
}

function buildReceivableDebtAnswer(partners = [], cashbook = []) {
  const isSupEntry = (c) =>
    c?.debtType === 'supplier' ||
    c?.type === 'supplier_debt' ||
    String(c?.id || '').toUpperCase().startsWith('SUP-');

  const isClosedEntry = (c) =>
    c?.status === 'paid' || c?.status === 'settled' || c?.settled === true;

  const debtorMap = new Map();

  const upsertDebtor = (key, name, amount, sourceType) => {
    const cleanAmt = Math.max(0, Number(amount) || 0);
    if (cleanAmt <= 0) return;
    const prev = debtorMap.get(key) || {
      name: name || 'Khách hàng',
      partnerDebt: 0,
      cashbookDebt: 0,
    };
    if (name && prev.name === 'Khách hàng') prev.name = name;
    if (sourceType === 'partner') {
      prev.partnerDebt = Math.max(prev.partnerDebt, cleanAmt);
    } else {
      prev.cashbookDebt += cleanAmt;
    }
    debtorMap.set(key, prev);
  };

  (Array.isArray(cashbook) ? cashbook : []).forEach((c) => {
    if (!c || c.type !== 'debt' || isSupEntry(c) || isClosedEntry(c)) return;
    const amt = Number(c.amount) || 0;
    if (amt <= 0) return;
    const name = String(c.partner || c.customerName || 'Khách lẻ').trim();
    const key = c.partnerId ? `id:${c.partnerId}` : `name:${normalizeVietnameseText(name)}`;
    upsertDebtor(key, name, amt, 'cashbook');
  });

  (Array.isArray(partners) ? partners : []).forEach((p) => {
    if (!p || p.kind === 'supplier' || p.debtType === 'supplier') return;
    const bal = Number(p.debtBalance) || 0;
    if (bal <= 0) return;
    const name = String(p.name || 'Khách hàng').trim();
    const idKey = p.id ? `id:${p.id}` : '';
    const nameKey = `name:${normalizeVietnameseText(name)}`;
    const matchedKey = idKey && debtorMap.has(idKey) ? idKey : debtorMap.has(nameKey) ? nameKey : idKey || nameKey;
    upsertDebtor(matchedKey, name, bal, 'partner');
  });

  const debtors = Array.from(debtorMap.values())
    .map((d) => ({
      name: d.name,
      amount: Math.max(d.partnerDebt, d.cashbookDebt),
    }))
    .filter((d) => d.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const totalDebt = debtors.reduce((sum, d) => sum + d.amount, 0);

  if (debtors.length === 0) {
    return {
      id: 'live-receivable-debt',
      type: 'live',
      title: 'Công nợ phải thu khách hàng',
      answer: 'Hiện tại không có khách hàng nào đang ghi nợ.',
      bullets: ['Bạn có thể mở mục Khách hàng để xem lịch sử thanh toán nợ hoặc thêm hồ sơ đối tác.'],
      targetTab: 'customers',
      settingsSubTab: null,
      tourContext: 'customers',
      zaloSupport: null,
    };
  }

  const top5 = debtors.slice(0, 5);
  return {
    id: 'live-receivable-debt',
    type: 'live',
    title: 'Tổng hợp Công nợ khách hàng',
    answer: `Hiện có ${debtors.length} khách hàng đang nợ với tổng công nợ phải thu là ${formatVnd(totalDebt)}.`,
    bullets: top5.map((d) => `${d.name}: ${formatVnd(d.amount)}`),
    targetTab: 'customers',
    settingsSubTab: null,
    tourContext: 'customers',
    zaloSupport: null,
  };
}

function buildCurrentShiftAnswer(shifts = []) {
  const openShifts = (Array.isArray(shifts) ? shifts : []).filter((s) => s && s.status === 'open');
  if (openShifts.length === 0) {
    return {
      id: 'live-current-shift',
      type: 'live',
      title: 'Trạng thái Ca làm việc',
      answer: 'Hiện tại chưa có ca nào đang mở.',
      bullets: ['Bạn có thể vào mục Ca làm việc để Mở ca và khai báo tiền đầu két trước khi bán.'],
      targetTab: 'shifts',
      settingsSubTab: null,
      tourContext: 'shifts',
      zaloSupport: null,
    };
  }

  const current = openShifts[0];
  const cashier = current.staffName || current.cashierName || 'Thu ngân';
  const openingCash = Number(current.openingCash) || 0;
  const openedAt = current.openedAtStr ? ` (mở lúc ${current.openedAtStr})` : '';

  return {
    id: 'live-current-shift',
    type: 'live',
    title: 'Ca làm việc đang mở',
    answer: `Ca hiện tại do ${cashier} phụ trách${openedAt}, tiền đầu ca là ${formatVnd(openingCash)}.`,
    bullets: openShifts.map(
      (s) =>
        `${s.id || 'Ca hiện tại'} • ${s.staffName || s.cashierName || 'Thu ngân'} • Đầu két ${formatVnd(s.openingCash || 0)}`
    ),
    targetTab: 'shifts',
    settingsSubTab: null,
    tourContext: 'shifts',
    zaloSupport: null,
  };
}

const NAVIGATION_ROUTES = [
  {
    id: 'nav-settings-clear-demo',
    keywords: ['du lieu mau', 'xoa mau', 'ban that', 'xoa du lieu', 'reset du lieu', 'lam sach du lieu'],
    synonyms: ['du lieu', 'mau', 'reset', 'lam sach', 'khoi tao'],
    title: 'Xóa dữ liệu mẫu để bán thật',
    answer:
      'Vào Thiết lập cửa hàng → Xóa dữ liệu mẫu để dọn sạch sản phẩm, đơn hàng và sổ quỹ mẫu chỉ trong 1 lần bấm trước khi bán thật.',
    bullets: [
      'Thao tác này chỉ xóa dữ liệu mẫu ban đầu và vẫn giữ nguyên cấu hình cửa hàng.',
    ],
    targetTab: 'settings',
    settingsSubTab: 'clear_demo',
    tourContext: 'settings_clear_demo',
    secondaryActions: [],
  },
  {
    id: 'nav-settings-payment',
    keywords: ['vietqr', 'ngan hang', 'so tai khoan', 'ma qr', 'chuyen khoan'],
    synonyms: ['qr', 'stk', 'tai khoan', 'ngan hang', 'thanh toan'],
    title: 'Cài đặt VietQR & Ngân hàng',
    answer:
      'Mở Thiết lập → Sổ quỹ & Phương thức thanh toán để chọn ngân hàng, nhập số tài khoản và mẫu nội dung chuyển khoản VietQR tự động trên hóa đơn.',
    bullets: [
      'Hỗ trợ bật/tắt nhanh Tiền mặt, VietQR, Thẻ và Ghi nợ tại quầy POS.',
    ],
    targetTab: 'settings',
    settingsSubTab: 'payment',
    tourContext: 'settings_payment',
    secondaryActions: [],
  },
  {
    id: 'nav-settings-print',
    keywords: ['in bill', 'may in', 'k80', 'k58', 'mau in', 'kho giay', 'in hoa don', 'qr phan hoi', 'ma may pos'],
    synonyms: ['in', 'bill', 'phieu', 'a5', 'a4', 'rawbt', 'nhiet', 'chan bill', 'danh gia khach hang'],
    title: 'Thiết lập máy in K58 / K80, Mã máy POS & QR Phản hồi',
    answer:
      'Vào Thiết lập → Thiết lập in & Mẫu in để chọn khổ giấy (K58, K80, A5, A4), đặt Mã máy POS (POS01, POS02...), bật In QR Phản hồi khách hàng ở chân bill và xem trước bản in trực tiếp.',
    bullets: [
      'Hóa đơn in chuẩn hiển thị Loại phục vụ (Tại chỗ / Mang về / Giao hàng), Số bàn/Thẻ rung, Mã máy POS và Tên thu ngân.',
      'Khi bật QR Phản hồi ở chân bill, khách quét QR offline bằng điện thoại để chấm sao gửi thẳng về chi tiết đơn hàng của Chủ tiệm.',
    ],
    targetTab: 'settings',
    settingsSubTab: 'print',
    tourContext: 'settings_print',
    secondaryActions: [],
  },
  {
    id: 'nav-settings-shipping',
    keywords: [
      'van chuyen',
      'token viettel post',
      'ket noi viettel post',
      'cai dat viettel post',
      'cau hinh viettel post',
      'vtp',
      'ghn',
      'ghtk',
    ],
    synonyms: ['ship', 'dvvc', 'giao hang nhanh', 'giao hang tiet kiem', 'token', 'buu cuc'],
    title: 'Kết nối vận chuyển Viettel Post / GHN / GHTK',
    answer:
      'Vào Thiết lập → Kết nối vận chuyển để nhập token đối tác giao hàng (Viettel Post, GHN, GHTK), chọn kho lấy hàng mặc định và đồng bộ trạng thái & COD.',
    bullets: [
      'Token được lưu bảo mật phía máy chủ; nhân viên không thể xem chuỗi token gốc.',
    ],
    targetTab: 'settings',
    settingsSubTab: 'shipping',
    tourContext: 'settings_shipping',
    secondaryActions: [
      { label: 'Mở Đơn hàng & Vận đơn', targetTab: 'orders' },
    ],
  },
  {
    id: 'nav-stock-history',
    keywords: ['sut ton', 'tru kho', 'tut kho', 'hut hang', 'bien dong kho', 'lich su kho'],
    synonyms: ['ton kho', 'bien dong', 'kiem ke', 'lech kho', 'sai ton'],
    title: 'Kiểm tra biến động & nguyên nhân sụt tồn kho',
    answer:
      'Hệ thống tự trừ kho khi chốt đơn POS (trừ trực tiếp thành phẩm hoặc trừ nguyên liệu theo công thức BOM), khi lập phiếu Xuất hủy hoặc Kiểm kê cân bằng.',
    bullets: [
      'Mở Lịch sử Xuất – Nhập – Tồn để tra cứu từng mã phiếu đã làm tăng/giảm tồn kho.',
      'Mở Hàng sắp hết để xem nhanh các mặt hàng đang dưới định mức tối thiểu.',
    ],
    targetTab: 'stock_history',
    settingsSubTab: null,
    tourContext: 'stock_history',
    secondaryActions: [
      { label: 'Xem hàng sắp hết', targetTab: 'lowstock' },
    ],
  },
  {
    id: 'nav-orders',
    keywords: ['don hang', 'van don', 'hoa don cu', 'doi soat cod', 'viettel post', 'tra cuu don', 'xuat excel'],
    synonyms: ['hoa don', 'xuat file', 'day don', 'in lai', 'don cu'],
    title: 'Đơn hàng, Vận đơn & Đối soát COD',
    answer:
      'Mở màn hình Đơn hàng để tra cứu hóa đơn cũ, in lại bill, bấm Xuất để tải file ĐVVC (Viettel Post 22 cột, GHN, GHTK, J&T), bấm Nhập để đối soát đơn sàn hoặc bấm Bảng kê để gom chuyến xe / giao nhiều đợt.',
    bullets: [
      'Bấm trực tiếp vào từng dòng đơn để xem đánh giá QR từ khách hàng, thu tiền theo đợt hoặc đẩy/đồng bộ vận đơn 2 chiều.',
    ],
    targetTab: 'orders',
    settingsSubTab: null,
    tourContext: 'orders',
    secondaryActions: [],
  },
  {
    id: 'nav-hr',
    keywords: ['nhan vien', 'phan quyen', 'mat khau', 'nhan su', 'tai khoan nhan vien', 'vai tro', 'thu ngan'],
    synonyms: ['quan ly', 'sdt', 'email', 'cap tai khoan', 'khoa tai khoan', 'cham cong', 'luong'],
    title: 'Nhân viên, Mật khẩu & Phân quyền',
    answer:
      'Vào Nhân sự → Hồ sơ nhân sự để cấp tài khoản đăng nhập (Email/Gmail hoặc SĐT + Mật khẩu khởi tạo) hoặc đổi mật khẩu. Bật/tắt quyền chi tiết theo vai trò tại Ma trận Phân quyền.',
    bullets: [
      'Chủ tiệm & Quản lý đăng nhập vào thẳng Cổng Quản lý; Thu ngân vào thẳng Quầy POS; Nhân viên Bếp vào thẳng Cổng Bếp / Bar (chuyển qua lại ở mục Chuyển cổng làm việc trong menu Avatar).',
    ],
    targetTab: 'hr_staff',
    settingsSubTab: null,
    tourContext: 'hr_staff',
    secondaryActions: [
      { label: 'Ma trận phân quyền', targetTab: 'hr_roles' },
    ],
  },
  {
    id: 'nav-inventory',
    keywords: ['san pham', 'dinh luong', 'bom', 'trong luong', 'nhap excel', 'hang hoa', 'nguyen lieu'],
    synonyms: ['them mon', 'gia ban', 'gram', 'sku', 'barcode', 'ma vach', 'cong thuc'],
    title: 'Hàng hóa, Định lượng BOM & Trọng lượng',
    answer:
      'Mở Hàng hóa để thêm/sửa sản phẩm, khai báo trọng lượng (gram), gán công thức định lượng (BOM), quản lý lô HSD / IMEI / Combo hoặc bấm Nhập / Xuất ở thanh công cụ để xử lý hàng loạt.',
    bullets: [
      'Sản phẩm bán mới mặc định trọng lượng 250g và có thể chỉnh riêng theo từng món.',
    ],
    targetTab: 'inventory',
    settingsSubTab: null,
    tourContext: 'inventory',
    secondaryActions: [
      { label: 'Nguyên vật liệu (BOM)', targetTab: 'materials' },
    ],
  },
  {
    id: 'nav-cashbook',
    keywords: ['thu chi', 'so quy', 'chi phi co dinh', 'chi phi dinh ky', 'phieu thu', 'phieu chi'],
    synonyms: ['tien mat', 'quy', 'mat bang', 'dien nuoc', 'dong tien'],
    title: 'Sổ Thu – Chi & Chi phí cố định',
    answer:
      'Vào Tài chính → Sổ Thu – Chi để ghi nhận tiền thu/chi ngoài bán hàng và đối soát dòng tiền theo từng tài khoản. Chi phí thuê mặt bằng, điện nước khai báo tại Chi phí định kỳ.',
    bullets: [
      'Hóa đơn bán hàng và phiếu nhập kho tự động đồng bộ vào Sổ quỹ.',
    ],
    targetTab: 'cashbook',
    settingsSubTab: null,
    tourContext: 'cashbook',
    secondaryActions: [
      { label: 'Chi phí định kỳ', targetTab: 'expenses' },
    ],
  },
  {
    id: 'nav-pos-create',
    keywords: ['tao don', 'ban hang', 'len don', 'giao hang', 'pos', 'thanh toan f9'],
    synonyms: ['tinh tien', 'thu ngan', 'giu don', 'ban nhanh', 'ban thuong', 'f9', '2 buoc'],
    title: 'Thao tác tạo đơn bán hàng 2 bước & giao hàng (POS)',
    answer:
      'Nhấn nút "Bán hàng" trên thanh đầu trang (hoặc mục Chuyển cổng làm việc trong menu Avatar) để mở Quầy POS. Chọn Bán nhanh, Bán thường hoặc Bán giao hàng, bấm nút dấu + ở dải tab hóa đơn (1, 2...) để giữ nhiều đơn; Bước 1 chọn món, khách hàng và khuyến mãi rồi bấm Tiếp tục thanh toán (F9) sang Bước 2 chọn Tiền mặt / VietQR / Thẻ / Ghi nợ.',
    bullets: [
      'Trên điện thoại, quy trình chia 3 màn rõ ràng: 1. Chọn món → 2. Lên đơn → 3. Thanh toán.',
      'Bấm "In tạm tính" ở Bước 2 hoặc mở "Hóa đơn cũ" (trên thanh đầu Desktop hoặc trong menu Avatar trên Mobile/iPad) để xem và in lại bill.',
    ],
    targetTab: 'pos',
    settingsSubTab: null,
    tourContext: 'pos',
    secondaryActions: [
      { label: 'Xem Hóa đơn & Vận đơn', targetTab: 'orders' },
    ],
  },
  {
    id: 'nav-kitchen-kds',
    keywords: ['bep bar', 'cong bep', 'man hinh bep', 'bao het mon', 'goi bung mon', 'theo phieu', 'theo mon'],
    synonyms: ['kds', 'pha che', 'kanban bep', 'vao ca bep', 'co don moi'],
    title: 'Cổng Bếp / Bar (Kanban 2 cột, Theo món & Báo hết món)',
    answer:
      'Mở menu Avatar → Chuyển cổng làm việc → Cổng Bếp / Bar để mở màn hình Bếp toàn màn hình. Bấm Vào ca để nhận ca trực bếp và bật Loa để đọc thông báo "Có đơn mới".',
    bullets: [
      'Chế độ Theo phiếu hiển thị Kanban 2 cột (Chờ làm | Đang làm), cảnh báo đỏ khi quá 15 phút và nút Chuông gọi bưng món về quầy POS.',
      'Chế độ Theo món gom tổng số lượng cùng món từ nhiều bàn; nút Báo hết món cho phép khóa/mở bán món đồng bộ tức thì sang POS.',
    ],
    targetTab: 'kitchen',
    settingsSubTab: null,
    tourContext: 'kitchen',
    secondaryActions: [
      { label: 'Mở Quầy POS', targetTab: 'pos' },
    ],
  },
  {
    id: 'nav-stock-in-cancel',
    keywords: ['nhap kho', 'nhap hang', 'huy phieu kho', 'huy phieu xuat', 'hoan ton'],
    synonyms: ['nha cung cap', 'ncc', 'phieu nhap', 'xuat huy', 'huy phieu'],
    title: 'Nhập kho & Hủy phiếu xuất/nhập kho',
    answer:
      'Vào Kho hàng → Nhập kho (hoặc Xuất kho / Kiểm kê) để lập phiếu mới. Nếu lập nhầm, bấm biểu tượng thùng rác ở cuối dòng phiếu để Hủy phiếu — hệ thống giữ nguyên lịch sử và tự hoàn ngược tồn kho & công nợ NCC.',
    bullets: [
      'Phiếu đã hủy được ẩn mặc định; chọn bộ lọc Trạng thái → Đã hủy để tra cứu lại.',
    ],
    targetTab: 'stock_in',
    settingsSubTab: null,
    tourContext: 'stock_in',
    secondaryActions: [
      { label: 'Xem Lịch sử kho', targetTab: 'stock_history' },
    ],
  },
  {
    id: 'nav-reports-live',
    keywords: ['bao cao', 'doanh thu', 'lai lo', 'mat hang ban chay', 'bao cao kho', 'suc mua'],
    synonyms: ['thong ke', 'bieu do', 'tai chinh', 'xuat bao cao', 'loi nhuan', 'do on dinh don'],
    title: 'Hệ thống 6 Báo cáo chuyên sâu & Phân tích Sức mua (Live)',
    answer:
      'Mở nhóm Báo cáo trên Sidebar để xem Doanh thu (gồm Phân tích Sức mua & Độ ổn định đơn với 4 biểu đồ dễ hiểu cho chủ tiệm), Mặt hàng, Kho hàng, Tài chính, Khuyến mãi và Nhân viên. Bấm nút Xuất để tải Excel.',
    bullets: [
      'Góc trên báo cáo hiển thị trạng thái Live kèm giờ cập nhật mới nhất.',
    ],
    targetTab: 'report_revenue',
    settingsSubTab: null,
    tourContext: 'report_revenue',
    secondaryActions: [
      { label: 'Báo cáo mặt hàng', targetTab: 'report_products' },
    ],
  },
  {
    id: 'nav-settings-brand',
    keywords: ['logo', 'mau thuong hieu', 'thong tin cua hang', 'ten shop', 'mau sac'],
    synonyms: ['doi ten', 'dia chi shop', 'chu de', 'theme', 'giao dien'],
    title: 'Thông tin cửa hàng, Logo & 3 Màu thương hiệu',
    answer:
      'Vào Thiết lập → Thông tin cửa hàng để đổi tên shop, địa chỉ, hotline, hoặc vào Giao diện & Thương hiệu để tải Logo và tùy chỉnh 3 màu thương hiệu cho toàn bộ nút, menu, POS & hóa đơn.',
    bullets: [
      'Thay đổi được áp dụng và đồng bộ ngay sang quầy POS & mẫu hóa đơn in.',
    ],
    targetTab: 'settings',
    settingsSubTab: 'brand',
    tourContext: 'settings_brand',
    secondaryActions: [
      { label: 'Thông tin cửa hàng', targetTab: 'settings', settingsSubTab: 'profile' },
    ],
  },
  {
    id: 'nav-account-verify',
    keywords: ['lien ket google', 'gmail lien ket', 'doi mat khau ca nhan', 'mat khau cua toi', 'ho so ca nhan', 'tai khoan cua toi'],
    synonyms: ['gmail', 'email', 'google', 'lien ket', 'mat khau', 'tai khoan', 'ho so'],
    title: 'Liên kết Google & Đổi mật khẩu tài khoản',
    answer:
      'Bấm vào Avatar / Tên của bạn ở góc trên cùng bên phải → Tài khoản của tôi để liên kết đăng nhập Google 1 chạm, gắn Email/SĐT dự phòng hoặc đổi mật khẩu đăng nhập.',
    bullets: [
      'Đăng nhập bằng Google 1 chạm hoặc Email + Mật khẩu đều truy cập vào chung một cửa hàng duy nhất.',
    ],
    targetTab: 'account',
    settingsSubTab: null,
    tourContext: 'account',
  },
  {
    id: 'nav-settings-pos-passcode',
    keywords: ['passcode', 'passcode 6 so', 'khoa quay pos', 'mat khau pos', 'ma khoa pos', 'khoa man hinh pos'],
    synonyms: ['6 so', 'khoa quay', 'bao mat pos', 'pin pos', 'chuyen man hinh'],
    title: 'Bật / tắt Passcode 6 số khóa Quầy POS',
    answer:
      'Passcode 6 số mặc định được tắt để thu ngân thao tác nhanh. Nếu nhiều người dùng chung máy Chủ tiệm, vào Thiết lập → Bảo mật & Khóa sổ (#sec-sec-pos-lock) để bật công tắc và đặt mã 6 số bảo vệ khi chuyển từ POS/Bếp sang Quản lý.',
    bullets: [
      'Tính năng này chỉ hỏi mã khi bạn chủ động bật trong Thiết lập → Bảo mật.',
      'Nếu quên Passcode, bấm "Quên Passcode?" để nhận mã OTP 6 số gửi về Gmail Chủ tiệm.',
    ],
    targetTab: 'settings',
    settingsSubTab: 'security',
    tourContext: 'settings_security',
    secondaryActions: [],
  },
  {
    id: 'nav-trial-fair-use',
    keywords: ['dung thu 14 ngay', 'fair use', 'han muc goi', 'het han dung thu', 'nang cap goi'],
    synonyms: ['mien phi', 'goi co ban', 'goi nang cao', 'goi chuyen nghiep', 'gioi han san pham'],
    title: 'Hạn mức Dùng thử 14 ngày (Fair Use) & Gói dịch vụ',
    answer:
      'Trong 14 ngày đầu dùng thử, cửa hàng được mở hạn mức Fair Use: 2.000 sản phẩm/NVL, 5.000 đơn hàng, 1 Quản lý + 3 Nhân viên, 200 lượt xuất Excel và dùng thử ĐVVC, Đối soát COD & Phân quyền.',
    bullets: [
      'Ngày 1–9 thẻ Hạn mức trên Trang chủ được ẩn cho gọn (chỉ hiện nếu chạm 80% Fair Use); từ Ngày 10–14 hiện thẻ Thời hạn dùng thử & Hạn mức đối chiếu với gói Miễn phí 0đ.',
      'Sau 14 ngày nếu chưa nâng cấp, toàn bộ dữ liệu vẫn giữ nguyên và chuyển về hạn mức gói Miễn phí 0đ (200 SP, 1.500 đơn/tháng, 1 NV, 30 Excel/tháng).',
    ],
    targetTab: 'settings',
    settingsSubTab: 'subscription',
    tourContext: 'welcome',
    secondaryActions: [],
  },
  {
    id: 'nav-vtp-excel-scn',
    keywords: [
      'excel viettel post',
      'xuat excel viettel post',
      'viettel post scn',
      'scn',
      '22 cot',
      'file mau viettel post',
      'xuat file excel viettel post',
    ],
    synonyms: ['excel', 'vtp', 'van don', 'nhap tay ma van don', 'tracking'],
    title: 'Xuất Excel chuẩn Viettel Post (SCN) & Nhập mã vận đơn',
    answer:
      'Mở Đơn hàng & Vận đơn → bấm Xuất (Xuất Excel ĐVVC) và chọn mẫu Viettel Post (22 cột, mã SCN) để tải file lên Viettel Post, sau đó nhập tay Mã vận đơn (trackingCode) vào từng đơn.',
    bullets: [
      'Hệ thống tự lọc sẵn các đơn chưa có mã vận đơn để xuất file hàng loạt không bị trùng.',
      'Hỗ trợ đồng thời mẫu Excel chuẩn GHN, GHTK, J&T Express.',
    ],
    targetTab: 'orders',
    settingsSubTab: null,
    tourContext: 'orders',
    secondaryActions: [],
  },
  {
    id: 'nav-loyalty-points',
    keywords: ['tich diem', 'doi diem', 'diem tich luy', 'diem thuong', 'the thanh vien', 'tra cuu diem'],
    synonyms: ['khach hang', 'sdt', 'loyalty', 'quy doi diem'],
    title: 'Tích điểm & Đổi điểm khách hàng theo SĐT',
    answer:
      'Khi nhập SĐT khách tại Quầy POS, hệ thống tự động tìm hoặc tạo mới hồ sơ Khách hàng (CUS-), cộng điểm sau khi thanh toán và cho phép đổi điểm giảm tiền trực tiếp.',
    bullets: [
      'Cấu hình tỷ lệ tích điểm và quy đổi tiền tại Khách hàng → Tích điểm & Thành viên.',
      'Xem điểm tích lũy hiện có và lịch sử cộng/trừ điểm trong hồ sơ chi tiết từng khách hàng.',
    ],
    targetTab: 'customer_loyalty',
    settingsSubTab: null,
    tourContext: 'customers',
    secondaryActions: [
      { label: 'Danh sách Khách hàng', targetTab: 'customers' },
    ],
  },
  {
    id: 'nav-support-escalation',
    keywords: [
      'zalo',
      'bao loi',
      'gop y',
      'ticket',
      'tck-',
      'ho tro truc tiep',
      'lien he ky thuat',
      '0938134576',
      '0938.134.576',
    ],
    synonyms: ['cham soc khach hang', 'gap nguoi ho tro', 'nhan vien ho tro', 'hotline'],
    title: 'Hỗ trợ Zalo 0938.134.576 & Báo lỗi / Góp ý',
    answer:
      'Nếu Trợ lý AI chưa xử lý được ngay, bạn có thể nhắn trực tiếp Zalo 0938.134.576 hoặc mở mục Báo lỗi & Góp ý trong Trung tâm Hỗ trợ.',
    bullets: [
      'Hỗ trợ 1-1 trực tiếp qua Zalo / Hotline: 0938.134.576.',
      'Mục Báo lỗi & Góp ý tự động đính kèm lỗi phiên & ảnh chụp màn hình để kỹ thuật xử lý nhanh.',
    ],
    targetTab: 'chat_center',
    settingsSubTab: null,
    tourContext: null,
    zaloSupport: ZALO_SUPPORT_INFO,
    secondaryActions: [],
  },
];

function buildRouteTokenSet(route) {
  const tokenSet = new Set();
  const sources = [
    ...(route.keywords || []),
    ...(route.synonyms || []),
    route.title || '',
  ];
  for (const src of sources) {
    for (const tok of tokenizeMeaningful(normalizeVietnameseText(src))) {
      tokenSet.add(tok);
    }
  }
  return tokenSet;
}

const ROUTE_TOKEN_SETS = new Map(
  NAVIGATION_ROUTES.map((route) => [route.id, buildRouteTokenSet(route)])
);

function matchNavigationRoute(normText) {
  const queryTokens = tokenizeMeaningful(normText);
  let best = null;
  let bestScore = 0;

  for (const route of NAVIGATION_ROUTES) {
    let phraseScore = 0;
    for (const kw of route.keywords) {
      if (normText.includes(kw)) {
        phraseScore += kw.length + 12;
      }
    }

    let tokenScore = 0;
    let matchedTokenCount = 0;
    if (queryTokens.length > 0) {
      const routeTokens = ROUTE_TOKEN_SETS.get(route.id) || buildRouteTokenSet(route);
      for (const qt of queryTokens) {
        if (routeTokens.has(qt)) {
          matchedTokenCount += 1;
        } else if (qt.length >= 4) {
          for (const rt of routeTokens) {
            if (rt.length >= 4 && (rt.startsWith(qt) || qt.startsWith(rt))) {
              matchedTokenCount += 0.65;
              break;
            }
          }
        }
      }
      const coverage = matchedTokenCount / queryTokens.length;
      tokenScore = matchedTokenCount * 4 + coverage * 6;
    }

    const totalScore = phraseScore + tokenScore;
    const coverage = queryTokens.length > 0 ? matchedTokenCount / queryTokens.length : 0;
    const passesThreshold =
      phraseScore >= 14 ||
      (matchedTokenCount >= 2 && coverage >= 0.5 && totalScore >= 8) ||
      (queryTokens.length === 1 && matchedTokenCount >= 1 && tokenScore >= 10);

    if (passesThreshold && totalScore > bestScore) {
      bestScore = totalScore;
      best = route;
    }
  }

  return best;
}

function computeBigrams(str) {
  const clean = str.replace(/\s+/g, '');
  const set = new Set();
  for (let i = 0; i < clean.length - 1; i += 1) {
    set.add(clean.slice(i, i + 2));
  }
  return set;
}

const PRECOMPUTED_FALLBACK_CANDIDATES = [
  ...HELP_SUGGESTION_CHIPS.map((chip) => ({
    id: chip.id,
    label: chip.label,
    query: chip.query,
    searchText: `${chip.label} ${chip.query}`,
  })),
  ...NAVIGATION_ROUTES.map((r) => ({
    id: r.id,
    label: r.title,
    query: r.keywords[0] || r.title,
    searchText: `${r.title} ${(r.keywords || []).join(' ')} ${(r.synonyms || []).join(' ')}`,
  })),
].map((cand) => {
  const normCand = normalizeVietnameseText(cand.searchText);
  return {
    ...cand,
    normCand,
    candTokens: new Set(tokenizeMeaningful(normCand)),
    candBigrams: computeBigrams(normCand),
  };
});

function getClosestFallbackSuggestions(normText) {
  const queryTokens = tokenizeMeaningful(normText);
  const queryBigrams = computeBigrams(normText);

  const scored = PRECOMPUTED_FALLBACK_CANDIDATES.map((cand, idx) => {
    const { candTokens, candBigrams } = cand;
    let score = 0;
    for (const qt of queryTokens) {
      if (candTokens.has(qt)) {
        score += 6;
      } else if (qt.length >= 3) {
        for (const ct of candTokens) {
          if (ct.startsWith(qt.slice(0, 3)) || ct.includes(qt) || qt.includes(ct)) {
            score += 3;
            break;
          }
        }
      }
    }
    if (queryBigrams.size > 0) {
      let overlap = 0;
      for (const bg of queryBigrams) {
        if (candBigrams.has(bg)) overlap += 1;
      }
      score += (overlap / Math.max(1, queryBigrams.size)) * 5;
    }
    return { cand, score, idx };
  });

  scored.sort((a, b) => (b.score - a.score) || (a.idx - b.idx));

  const picked = [];
  const seenLabels = new Set();
  for (const row of scored) {
    if (picked.length >= 3) break;
    const key = normalizeVietnameseText(row.cand.label);
    if (seenLabels.has(key)) continue;
    seenLabels.add(key);
    picked.push({
      id: row.cand.id,
      label: row.cand.label,
      query: row.cand.query,
    });
  }
  return picked;
}

export function answerHelpQuestion(question, context = {}) {
  const {
    roleMode = 'owner',
    products = [],
    orders = [],
    cashbook = [],
    partners = [],
    shifts = [],
    now = new Date(),
  } = context || {};

  const norm = normalizeVietnameseText(question);

  if (!norm) {
    return {
      id: 'fallback-empty',
      type: 'fallback',
      title: 'Bạn muốn tra cứu thông tin gì?',
      answer:
        'Hãy nhập câu hỏi ngắn gọn (VD: "hôm nay bán mấy đơn", "sắp hết hàng", "cài VietQR", "sụt tồn") hoặc chọn một gợi ý bên dưới.',
      bullets: [],
      targetTab: null,
      settingsSubTab: null,
      tourContext: null,
      suggestions: HELP_SUGGESTION_CHIPS.slice(0, 3),
      zaloSupport: ZALO_SUPPORT_INFO,
    };
  }

  // 0. Natural Greeting & Capabilities + Today Snapshot
  if (isGreetingOrCapabilityQuery(norm)) {
    return buildGreetingSnapshotAnswer({ orders, products, shifts, now });
  }

  // 1. Strict Role Gating for Staff asking about Cost / COGS / Profit / Expenses
  if (roleMode === 'staff' && isCostOrProfitQuery(norm)) {
    return {
      id: 'permission-denied-finance',
      type: 'permission_denied',
      title: 'Giới hạn quyền truy cập',
      answer: 'Chỉ Chủ cửa hàng / Quản lý mới xem được Giá vốn và Báo cáo Lời / Lỗ.',
      bullets: [
        'Bạn vẫn có thể tra cứu số đơn hôm nay, sản phẩm sắp hết hoặc kiểm tra ca làm hiện tại.',
      ],
      targetTab: null,
      settingsSubTab: null,
      tourContext: null,
      zaloSupport: null,
    };
  }

  // 2a. Order / Phone / Customer Lookup
  const orderLookupRes = buildOrderLookupAnswer(orders, norm);
  if (orderLookupRes) return orderLookupRes;

  // 2b. Product Lookup by Code or Name (before low stock / static if explicit code or direct name + price/stock)
  const asksStockDropCause = includesAny(norm, [
    'sut ton',
    'tru kho',
    'tut kho',
    'hut hang',
    'bien dong kho',
    'lich su kho',
  ]);
  const asksLowStock =
    !asksStockDropCause &&
    includesAny(norm, ['sap het', 'ton thap', 'het hang', 'gan het', 'canh bao ton']);
  const asksTodaySales =
    (includesAny(norm, ['hom nay', 'ngay nay', 'trong ngay']) &&
      includesAny(norm, ['don', 'doanh thu', 'ban', 'bao nhieu', 'may'])) ||
    includesAny(norm, ['doanh thu hom nay', 'hom nay ban may don', 'ban may don']);
  const asksTopSelling = includesAny(norm, [
    'top ban chay',
    'ban chay nhat',
    'mat hang ban chay',
    'mon ban chay',
    'san pham ban chay',
  ]);

  if (!asksLowStock && !asksTodaySales && !asksTopSelling && !asksStockDropCause) {
    const productLookupRes = buildProductLookupAnswer(products, norm, roleMode);
    if (productLookupRes) return productLookupRes;
  }

  // 2c. Top Selling Products
  if (asksTopSelling) {
    return buildTopSellingAnswer(orders, norm, now);
  }

  // 2d. Top Customers
  const asksTopCustomers = includesAny(norm, [
    'khach mua nhieu',
    'top khach',
    'khach vip',
    'khach quen mua nhieu',
    'khach hang mua nhieu',
  ]);
  if (asksTopCustomers) {
    return buildTopCustomersAnswer(orders);
  }

  // 2e. Pending Delivery & COD Orders
  const asksPendingCod = includesAny(norm, [
    'don cho giao',
    'chua giao',
    'dang giao',
    'don cod',
    'cho doi soat cod',
    'van don dang di',
    'cho giao',
  ]);
  if (asksPendingCod) {
    return buildPendingDeliveryCodAnswer(orders);
  }

  // 2f. Period Profit, Expenses & Revenue (7d / month)
  const asks7dOrMonth = includesAny(norm, ['7 ngay', 'bay ngay', 'thang nay']);
  const asksFinancialMetric = includesAny(norm, [
    'doanh thu',
    'chi phi',
    'loi nhuan',
    'lai lo',
    'loi lo',
    'thu chi',
    'tien loi',
  ]);
  if (asks7dOrMonth && asksFinancialMetric) {
    const period = includesAny(norm, ['thang nay']) ? 'month' : '7d';
    return buildPeriodFinancialAnswer({ orders, cashbook, products, period, roleMode, now });
  }

  // 2g. Existing Live Queries (Preserved)
  if (asksTodaySales) {
    return buildTodaySalesAnswer(orders, roleMode, now);
  }

  if (asksLowStock) {
    return buildLowStockAnswer(products);
  }

  const asksDebt = includesAny(norm, [
    'ai dang no',
    'cong no',
    'tong no',
    'khach no',
    'no khach',
    'phai thu',
    'tien no',
  ]);
  if (asksDebt) {
    return buildReceivableDebtAnswer(partners, cashbook);
  }

  const asksShift = includesAny(norm, [
    'ca hien tai',
    'mo ca',
    'chot ca',
    'ai dang mo ca',
    'ai dang truc',
    'ca lam viec',
  ]);
  if (asksShift) {
    return buildCurrentShiftAnswer(shifts);
  }

  // 3. Vietnamese Synonym Navigation Dictionary (Fuzzy Token Scoring)
  const matchedRoute = matchNavigationRoute(norm);
  if (matchedRoute) {
    return {
      id: matchedRoute.id,
      type: 'guide',
      title: matchedRoute.title,
      answer: matchedRoute.answer,
      bullets: matchedRoute.bullets,
      targetTab: matchedRoute.targetTab,
      settingsSubTab: matchedRoute.settingsSubTab,
      secondaryActions: matchedRoute.secondaryActions || [],
      tourContext: matchedRoute.tourContext,
      zaloSupport: matchedRoute.zaloSupport || null,
    };
  }

  // 4. Smart Top-3 Fallback & Zalo 1-1 Support
  return {
    id: 'fallback-unknown',
    type: 'fallback',
    title: 'Chưa tìm thấy câu trả lời khớp chính xác',
    answer:
      'Bạn thử chọn nhanh một chủ đề liên quan bên dưới hoặc nhắn trực tiếp đội ngũ hỗ trợ kỹ thuật FILE ĐI LÀM qua Zalo.',
    bullets: [],
    targetTab: null,
    settingsSubTab: null,
    tourContext: null,
    suggestions: getClosestFallbackSuggestions(norm),
    zaloSupport: ZALO_SUPPORT_INFO,
  };
}
