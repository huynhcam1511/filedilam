import { getTodayKey, parseItemDate } from './quota.js';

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
    query: 'Thao tác tạo đơn bán hàng và giao hàng trên POS như thế nào?',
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
    query: 'Cách cấp tài khoản SĐT mật khẩu và phân quyền nhân viên?',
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
    id: 'verify_gmail',
    label: 'Xác thực Gmail chủ tiệm',
    query: 'Xác thực Gmail liên kết và đổi mật khẩu ở đâu?',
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

function includesAny(normText, phrases = []) {
  return phrases.some((p) => normText.includes(p));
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
  ]);
}

function buildTodaySalesAnswer(orders = [], roleMode = 'owner', now = new Date()) {
  const validTodayOrders = (Array.isArray(orders) ? orders : []).filter((o) => {
    if (!o || o.status === 'refunded' || o.status === 'cancelled') return false;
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
    .filter((p) => {
      if (!p || typeof p !== 'object') return false;
      const idUpper = String(p.id || '').toUpperCase();
      if (p.isMaterial === true || p.itemKind === 'MAT' || idUpper.startsWith('MAT-')) {
        return false;
      }
      const stock = Number(p.stock ?? 0);
      const minStock = Number(p.minStock ?? 5);
      return stock <= minStock;
    })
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
    keywords: ['in bill', 'may in', 'k80', 'k58', 'mau in', 'kho giay', 'in hoa don'],
    title: 'Thiết lập máy in K58 / K80 & Mẫu in',
    answer:
      'Vào Thiết lập → Thiết lập in & Mẫu in để chọn khổ giấy (K58, K80, A5, A4), số liên in, lời cảm ơn và xem trước bản in trực tiếp.',
    bullets: [
      'Có thể bật/tắt hiển thị logo, mã QR thanh toán và tên thu ngân trên bill.',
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
    ],
    title: 'Kết nối vận chuyển Viettel Post',
    answer:
      'Vào Thiết lập → Kết nối vận chuyển để nhập token Viettel Post, chọn kho lấy hàng mặc định và cấu hình tự động đồng bộ trạng thái & COD.',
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
    keywords: ['don hang', 'van don', 'hoa don cu', 'doi soat cod', 'viettel post', 'tra cuu don'],
    title: 'Đơn hàng, Vận đơn & Đối soát COD',
    answer:
      'Mở màn hình Đơn hàng để tra cứu hóa đơn cũ, in lại bill, xuất Excel đơn hàng Viettel Post 22 cột hoặc đẩy/đồng bộ trạng thái vận đơn 2 chiều.',
    bullets: [
      'Dùng bộ lọc phía trên để lọc theo trạng thái thanh toán, kênh bán hoặc trạng thái giao hàng.',
    ],
    targetTab: 'orders',
    settingsSubTab: null,
    tourContext: 'orders',
    secondaryActions: [],
  },
  {
    id: 'nav-hr',
    keywords: ['nhan vien', 'phan quyen', 'mat khau', 'nhan su', 'tai khoan nhan vien', 'vai tro', 'thu ngan'],
    title: 'Nhân viên, Mật khẩu & Phân quyền',
    answer:
      'Vào Nhân sự → Hồ sơ nhân sự để cấp tài khoản đăng nhập (SĐT + Mật khẩu khởi tạo) hoặc đổi mật khẩu. Bật/tắt quyền chi tiết theo vai trò tại Ma trận Phân quyền.',
    bullets: [
      'Mỗi nhân viên đăng nhập bằng SĐT + Mật khẩu trên 1 thiết bị tại một thời điểm.',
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
    title: 'Hàng hóa, Định lượng BOM & Trọng lượng',
    answer:
      'Mở Hàng hóa để thêm/sửa sản phẩm, khai báo trọng lượng (gram) phục vụ giao hàng, gán công thức định lượng (BOM) hoặc Nhập Excel hàng loạt.',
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
    title: 'Thao tác tạo đơn bán hàng & giao hàng (POS)',
    answer:
      'Nhấn nút "Bán hàng" trên thanh trên cùng để mở quầy POS. Chọn chế độ Bán nhanh, Bán thường hoặc Bán giao hàng, chạm sản phẩm để thêm vào giỏ, chọn khách/giảm giá và nhấn Thanh toán (F9).',
    bullets: [
      'Bán giao hàng tự động chọn sẵn ĐVVC mặc định và cho nhập địa chỉ 2 cấp.',
      'Bấm "Hóa đơn cũ" ngay trên POS để xem lại hoặc in lại bill.',
    ],
    targetTab: 'pos',
    settingsSubTab: null,
    tourContext: 'pos',
    secondaryActions: [
      { label: 'Xem Hóa đơn & Vận đơn', targetTab: 'orders' },
    ],
  },
  {
    id: 'nav-stock-in-cancel',
    keywords: ['nhap kho', 'nhap hang', 'huy phieu kho', 'huy phieu xuat', 'hoan ton'],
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
    keywords: ['bao cao', 'doanh thu', 'lai lo', 'mat hang ban chay', 'bao cao kho'],
    title: 'Hệ thống 6 Báo cáo chuyên sâu (Live)',
    answer:
      'Mở nhóm Báo cáo trên Sidebar để xem Báo cáo doanh thu, Mặt hàng, Kho hàng, Tài chính (A–H), Khuyến mãi và Nhân viên. Số liệu đồng bộ theo thời gian thực và hỗ trợ Xuất Excel.',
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
    title: 'Thông tin cửa hàng, Logo & Màu thương hiệu',
    answer:
      'Vào Thiết lập → Thông tin cửa hàng để đổi tên shop, địa chỉ, hotline, hoặc vào Giao diện & Thương hiệu để tải Logo và chọn tông màu chủ đạo cho toàn bộ app & hóa đơn.',
    bullets: [
      'Cấu hình được lưu tự động và đồng bộ ngay sang quầy POS.',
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
    keywords: ['xac thuc gmail', 'gmail lien ket', 'doi mat khau ca nhan', 'mat khau cua toi', 'ho so ca nhan'],
    title: 'Xác thực Gmail & Đổi mật khẩu tài khoản',
    answer:
      'Bấm vào Tên / SĐT của bạn ở góc trên cùng bên phải → Tài khoản của tôi để nhập Gmail liên kết, bấm "Gửi xác thực" ngay cạnh ô nhập và đổi mật khẩu đăng nhập.',
    bullets: [
      'Chủ tiệm nên xác thực Gmail để nhận thông báo gói dịch vụ và khôi phục mật khẩu.',
    ],
    targetTab: 'account',
    settingsSubTab: null,
    tourContext: 'account',
  },
];

function matchNavigationRoute(normText) {
  let best = null;
  let bestScore = 0;

  for (const route of NAVIGATION_ROUTES) {
    let score = 0;
    for (const kw of route.keywords) {
      if (normText.includes(kw)) {
        // Longer, more specific phrases get higher weight
        score += kw.length + 10;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = route;
    }
  }

  return best;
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

  // 1. Strict Role Gating for Staff asking about Cost / COGS / Profit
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

  // 2. Live Data Queries (role-gated)
  const asksTodaySales =
    (includesAny(norm, ['hom nay', 'ngay nay', 'trong ngay']) &&
      includesAny(norm, ['don', 'doanh thu', 'ban', 'bao nhieu', 'may'])) ||
    includesAny(norm, ['doanh thu hom nay', 'hom nay ban may don', 'ban may don']);
  if (asksTodaySales) {
    return buildTodaySalesAnswer(orders, roleMode, now);
  }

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

  // 3. Vietnamese Synonym Navigation Dictionary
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
      zaloSupport: null,
    };
  }

  // 4. Fallback with Top 3 Suggestions & Zalo 1-1 Support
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
    suggestions: HELP_SUGGESTION_CHIPS.slice(0, 3),
    zaloSupport: ZALO_SUPPORT_INFO,
  };
}
