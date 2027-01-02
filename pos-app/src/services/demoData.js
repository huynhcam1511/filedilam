export const DEMO_PRODUCTS = [
  // Đồ uống (18 món)
  { id: 'PRD-100001', name: 'Cà phê Sữa Đá (Ly L)', price: 29000, cost: 9500, stock: 48, category: 'Đồ uống', recipe: [{ materialId: 'MAT-100001', qty: 0.025 }, { materialId: 'MAT-100002', qty: 0.04 }, { materialId: 'MAT-100003', qty: 1 }] },
  { id: 'PRD-100002', name: 'Trà Đào Cam Sả', price: 35000, cost: 12000, stock: 32, category: 'Đồ uống', recipe: [{ materialId: 'MAT-100004', qty: 0.02 }, { materialId: 'MAT-100003', qty: 1 }] },
  { id: 'PRD-100003', name: 'Trà Sữa Trân Châu Đường Đen', price: 39000, cost: 14000, stock: 4, category: 'Đồ uống', recipe: [{ materialId: 'MAT-100004', qty: 0.025 }, { materialId: 'MAT-100005', qty: 0.05 }, { materialId: 'MAT-100003', qty: 1 }] },
  { id: 'PRD-100004', name: 'Bánh Mì Thịt Nguội Đặc Biệt', price: 25000, cost: 12500, stock: 18, category: 'Đồ ăn' },
  { id: 'PRD-100005', name: 'Bánh Croissant Bơ Pháp', price: 28000, cost: 13000, stock: 3, category: 'Đồ ăn' },
  { id: 'PRD-100006', name: 'Nước Suối Aquafina 500ml', price: 10000, cost: 4200, stock: 96, category: 'Đóng chai' },
  { id: 'PRD-100007', name: 'Bò Húc Thái Lan (Lon)', price: 18000, cost: 11500, stock: 5, category: 'Đóng chai' },
  { id: 'PRD-100008', name: 'Matcha Latte Kem Cheese', price: 42000, cost: 15500, stock: 24, category: 'Đồ uống', recipe: [{ materialId: 'MAT-100006', qty: 0.015 }, { materialId: 'MAT-100003', qty: 1 }] },
  { id: 'PRD-100009', name: 'Bạc Xỉu Đá Say', price: 32000, cost: 10500, stock: 40, category: 'Đồ uống', recipe: [{ materialId: 'MAT-100001', qty: 0.018 }, { materialId: 'MAT-100002', qty: 0.06 }, { materialId: 'MAT-100003', qty: 1 }] },
  { id: 'PRD-100010', name: 'Xôi Mặn Thập Cẩm', price: 27000, cost: 14000, stock: 15, category: 'Đồ ăn' },
  { id: 'PRD-100011', name: 'Sting Dâu (Chai 330ml)', price: 12000, cost: 7200, stock: 60, category: 'Đóng chai' },
  { id: 'PRD-100012', name: 'Combo Sáng (Cà phê + Bánh mì)', price: 49000, cost: 21000, stock: 25, category: 'Combo' },
  { id: 'PRD-100013', name: 'Cà phê Đen Đá Sài Gòn', price: 22000, cost: 6500, stock: 55, category: 'Đồ uống', recipe: [{ materialId: 'MAT-100001', qty: 0.025 }, { materialId: 'MAT-100003', qty: 1 }] },
  { id: 'PRD-100014', name: 'Cà phê Muối Huế', price: 35000, cost: 11500, stock: 30, category: 'Đồ uống', recipe: [{ materialId: 'MAT-100001', qty: 0.025 }, { materialId: 'MAT-100003', qty: 1 }] },
  { id: 'PRD-100015', name: 'Trà Vải Hoa Hồng', price: 36000, cost: 12500, stock: 28, category: 'Đồ uống' },
  { id: 'PRD-100016', name: 'Trà Oolong Nhài Kem Sữa', price: 38000, cost: 13000, stock: 22, category: 'Đồ uống' },
  { id: 'PRD-100017', name: 'Trà Chanh Mật Ong Giã Tay', price: 28000, cost: 8500, stock: 36, category: 'Đồ uống' },
  { id: 'PRD-100018', name: 'Sữa Tươi Trân Châu Đường Đen', price: 37000, cost: 14500, stock: 19, category: 'Đồ uống' },
  { id: 'PRD-100019', name: 'Sinh Tố Bơ Sáp Đắk Lắk', price: 45000, cost: 18000, stock: 14, category: 'Đồ uống' },
  { id: 'PRD-100020', name: 'Nước Ép Cam Tươi 100%', price: 35000, cost: 13500, stock: 20, category: 'Đồ uống' },
  { id: 'PRD-100021', name: 'Nước Ép Dưa Hấu Bạc Hà', price: 30000, cost: 10000, stock: 26, category: 'Đồ uống' },
  { id: 'PRD-100022', name: 'Soda Việt Quất Chanh Dây', price: 34000, cost: 11000, stock: 30, category: 'Đồ uống' },
  { id: 'PRD-100023', name: 'Cacao Đá Nóng Nguyên Chất', price: 35000, cost: 12000, stock: 25, category: 'Đồ uống' },
  { id: 'PRD-100024', name: 'Hồng Trà Macchiato', price: 36000, cost: 12500, stock: 28, category: 'Đồ uống' },
  { id: 'PRD-100025', name: 'Trà Xanh Lài Sữa Tươi', price: 33000, cost: 11000, stock: 34, category: 'Đồ uống' },
  // Đồ ăn (10 món)
  { id: 'PRD-100026', name: 'Bánh Mì Chả Lụa Pate', price: 22000, cost: 10500, stock: 20, category: 'Đồ ăn' },
  { id: 'PRD-100027', name: 'Bánh Mì Trứng Ốp La 2 Trứng', price: 20000, cost: 9000, stock: 24, category: 'Đồ ăn' },
  { id: 'PRD-100028', name: 'Bánh Tiramisu Socola', price: 35000, cost: 16500, stock: 12, category: 'Đồ ăn' },
  { id: 'PRD-100029', name: 'Bánh Bông Lan Trứng Muối', price: 38000, cost: 18000, stock: 10, category: 'Đồ ăn' },
  { id: 'PRD-100030', name: 'Bánh Flan Caramen (2 Cái)', price: 20000, cost: 8000, stock: 16, category: 'Đồ ăn' },
  { id: 'PRD-100031', name: 'Mì Trộn Tóp Mỡ Trứng Lòng Đào', price: 39000, cost: 17500, stock: 18, category: 'Đồ ăn' },
  { id: 'PRD-100032', name: 'Cơm Cháy Chà Bông Sài Gòn', price: 25000, cost: 12000, stock: 28, category: 'Đồ ăn' },
  { id: 'PRD-100033', name: 'Khô Gà Lá Chanh (Hũ 150g)', price: 45000, cost: 24000, stock: 15, category: 'Đồ ăn' },
  // Đóng chai (5 món)
  { id: 'PRD-100034', name: 'Coca Cola Sleek (Lon 320ml)', price: 14000, cost: 8200, stock: 48, category: 'Đóng chai' },
  { id: 'PRD-100035', name: '7Up Chanh (Lon 320ml)', price: 14000, cost: 8000, stock: 42, category: 'Đóng chai' },
  { id: 'PRD-100036', name: 'Trà Ô Long Tea+ Plus 450ml', price: 15000, cost: 8800, stock: 36, category: 'Đóng chai' },
  { id: 'PRD-100037', name: 'Nước Yến Ngân Nhĩ (Lon)', price: 18000, cost: 10500, stock: 24, category: 'Đóng chai' },
  { id: 'PRD-100038', name: 'Sữa Milo Hộp 180ml', price: 12000, cost: 7000, stock: 40, category: 'Đóng chai' },
  // Combo (4 món)
  { id: 'PRD-100039', name: 'Combo Trưa (Mì trộn + Trà chanh)', price: 59000, cost: 25000, stock: 20, category: 'Combo' },
  { id: 'PRD-100040', name: 'Combo Chiều (Trà đào + Croissant)', price: 55000, cost: 24000, stock: 18, category: 'Combo' },
  { id: 'PRD-100041', name: 'Combo Nhóm 4 Ly Trà Sữa', price: 139000, cost: 54000, stock: 12, category: 'Combo' },
  { id: 'PRD-100042', name: 'Combo Đôi Cà Phê Muối + Bánh Flan', price: 79000, cost: 30000, stock: 15, category: 'Combo' },
  // Nguyên liệu định lượng (6 loại)
  { id: 'MAT-100001', name: 'Cà phê Hạt Rang Xay (kg)', price: 0, cost: 220000, stock: 12, category: 'Nguyên liệu', isMaterial: true },
  { id: 'MAT-100002', name: 'Sữa Đặc Có Đường (lon)', price: 0, cost: 28000, stock: 24, category: 'Nguyên liệu', isMaterial: true },
  { id: 'MAT-100003', name: 'Ly Nhựa Nắp Cầu 500ml (cái)', price: 0, cost: 1200, stock: 320, category: 'Nguyên liệu', isMaterial: true },
  { id: 'MAT-100004', name: 'Trà Đen Ủ Pha Chế (kg)', price: 0, cost: 165000, stock: 8, category: 'Nguyên liệu', isMaterial: true },
  { id: 'MAT-100005', name: 'Trân Châu Đen Đường Nâu (kg)', price: 0, cost: 48000, stock: 15, category: 'Nguyên liệu', isMaterial: true },
  { id: 'MAT-100006', name: 'Bột Matcha Nhật Bản (kg)', price: 0, cost: 420000, stock: 4, category: 'Nguyên liệu', isMaterial: true },
  // Bán thành phẩm sơ chế (3 loại)
  {
    id: 'SEM-100001',
    name: 'Cốt Trà Đen Ủ Sẵn (Lít)',
    price: 0,
    cost: 18000,
    stock: 12,
    category: 'Bán thành phẩm',
    isSemiFinished: true,
    recipe: [{ materialId: 'MAT-100004', qty: 0.08 }],
  },
  {
    id: 'SEM-100002',
    name: 'Trân Châu Đường Đen Nấu Sẵn (kg)',
    price: 0,
    cost: 52000,
    stock: 6,
    category: 'Bán thành phẩm',
    isSemiFinished: true,
    recipe: [{ materialId: 'MAT-100005', qty: 0.8 }],
  },
  {
    id: 'SEM-100003',
    name: 'Kem Cheese Đánh Sẵn (Hộp 500g)',
    price: 0,
    cost: 45000,
    stock: 8,
    category: 'Bán thành phẩm',
    isSemiFinished: true,
    recipe: [{ materialId: 'MAT-100002', qty: 0.5 }],
  },
].map((x) => ({ ...x, isDemo: true }));

export const DEMO_STAFF = [
  { id: 'EMP-100001', name: 'Nguyễn Minh Anh', phone: '0909111222', role: 'Thu ngân', payPerShift: 180000, otRate: 35000, allowance: 400000, bonus: 200000, deduction: 0, loginEnabled: true, loginEmail: 'minhanh.thungan@gmail.com', accessRole: 'staff', status: 'active' },
  { id: 'EMP-100002', name: 'Trần Quốc Bảo', phone: '0918333444', role: 'Pha chế trưởng', payPerShift: 210000, otRate: 40000, allowance: 500000, bonus: 350000, deduction: 0, loginEnabled: true, loginEmail: 'quocbao.ql@gmail.com', accessRole: 'manager', status: 'active' },
  { id: 'EMP-100003', name: 'Lê Thảo Vy', phone: '0938555666', role: 'Phục vụ (Không cần app)', payPerShift: 160000, otRate: 30000, allowance: 300000, bonus: 150000, deduction: 0, loginEnabled: false, loginEmail: '', accessRole: 'staff', status: 'active' },
].map((x) => ({ ...x, isDemo: true }));

export const DEMO_ROSTER = {
  'Sáng_T2': 'Nguyễn Minh Anh', 'Chiều_T2': 'Trần Quốc Bảo', 'Tối_T2': 'Lê Thảo Vy',
  'Sáng_T3': 'Nguyễn Minh Anh', 'Chiều_T3': 'Trần Quốc Bảo', 'Tối_T3': 'Lê Thảo Vy',
  'Sáng_T4': 'Trần Quốc Bảo', 'Chiều_T4': 'Nguyễn Minh Anh', 'Tối_T4': 'Lê Thảo Vy',
  'Sáng_T5': 'Nguyễn Minh Anh', 'Chiều_T5': 'Lê Thảo Vy', 'Tối_T5': 'Trần Quốc Bảo',
  'Sáng_T6': 'Nguyễn Minh Anh', 'Chiều_T6': 'Trần Quốc Bảo', 'Tối_T6': 'Lê Thảo Vy',
  'Sáng_T7': 'Trần Quốc Bảo', 'Chiều_T7': 'Nguyễn Minh Anh', 'Tối_T7': 'Lê Thảo Vy',
  'Sáng_CN': 'Lê Thảo Vy', 'Chiều_CN': 'Trần Quốc Bảo', 'Tối_CN': 'Nguyễn Minh Anh',
};

function buildRollingSixMonthWindows(anchorDate = new Date()) {
  const now = anchorDate instanceof Date && !Number.isNaN(anchorDate.getTime()) ? anchorDate : new Date();
  const todayYear = now.getFullYear();
  const todayMonth = now.getMonth();
  const todayDate = now.getDate();
  const months = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(todayYear, todayMonth - offset, 1);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const daysInMonth = new Date(year, month, 0).getDate();
    const maxDay = offset === 0 ? Math.max(1, todayDate) : daysInMonth;
    months.push({
      offset,
      year,
      month,
      mm: String(month).padStart(2, '0'),
      daysInMonth,
      maxDay,
      isCurrentMonth: offset === 0,
    });
  }
  return months;
}

const BI_FOUR_TIME_SLOTS = [
  { hour: 8, minute: 15, str: '08:15' },
  { hour: 11, minute: 30, str: '11:30' },
  { hour: 15, minute: 20, str: '15:20' },
  { hour: 19, minute: 45, str: '19:45' },
];

/**
 * Mô phỏng chu kỳ kinh doanh F&B liên tục 6 tháng (2 quý) xoay vòng theo ngày hiện tại
 * Bao gồm đầy đủ 7 ngày × 4 khung giờ, đa kênh, đa phương thức & đối soát két/kho cuối ngày.
 */
function buildThreeMonthSimulation() {
  const orders = [];
  const cashbook = [];
  const shifts = [];
  const stockIns = [];

  const menuCombos = [
    [{ id: 'PRD-100001', name: 'Cà phê Sữa Đá (Ly L)', price: 29000, qty: 2 }, { id: 'PRD-100004', name: 'Bánh Mì Thịt Nguội Đặc Biệt', price: 25000, qty: 1 }],
    [{ id: 'PRD-100002', name: 'Trà Đào Cam Sả', price: 35000, qty: 3 }],
    [{ id: 'PRD-100008', name: 'Matcha Latte Kem Cheese', price: 42000, qty: 2 }],
    [{ id: 'PRD-100012', name: 'Combo Sáng (Cà phê + Bánh mì)', price: 49000, qty: 2 }],
    [{ id: 'PRD-100009', name: 'Bạc Xỉu Đá Say', price: 32000, qty: 3 }],
    [{ id: 'PRD-100003', name: 'Trà Sữa Trân Châu Đường Đen', price: 39000, qty: 2 }, { id: 'PRD-100005', name: 'Bánh Croissant Bơ Pháp', price: 28000, qty: 1 }],
    [{ id: 'PRD-100010', name: 'Xôi Mặn Thập Cẩm', price: 27000, qty: 3 }],
    [{ id: 'PRD-100006', name: 'Nước Suối Aquafina 500ml', price: 10000, qty: 4 }, { id: 'PRD-100011', name: 'Sting Dâu (Chai 330ml)', price: 12000, qty: 2 }],
  ];

  const now = new Date();
  const rolling = buildRollingSixMonthWindows(now);
  const multCurve = [0.9, 0.95, 1.0, 1.1, 1.18, 1.25];
  const monthOrderCounts = [22, 24, 26, 28, 30, 20]; // 150 orders across 6 months

  const loyalCustomers = [
    { name: 'Chị Lan Anh', phone: '0908234561' },
    { name: 'Anh Minh Hoàng', phone: '0913445782' },
    { name: 'Chị Ngọc Hân', phone: '0977112233' },
    { name: 'Anh Quốc Việt', phone: '0938667788' },
    { name: 'Văn phòng Tầng 5', phone: '0903554411' },
    { name: 'Cô Thanh Hương', phone: '0989223344' },
  ];

  const debtCustomers = [
    { name: 'Anh Tuấn', phone: '0909123456', note: 'Ghi nợ đơn cà phê sáng phòng kỹ thuật' },
    { name: 'Chị Lan Anh', phone: '0908234561', note: 'Đặt 12 ly trà đào họp team (hẹn chuyển khoản)' },
    { name: 'Văn phòng Tầng 5', phone: '0903554411', note: 'Đơn combo sáng + bánh mì giao định kỳ' },
    { name: 'Anh Minh Hoàng', phone: '0913445782', note: 'Khách quen ghi sổ cuối tuần' },
    { name: 'Chị Ngọc Hân', phone: '0977112233', note: 'Đặt bánh tiramisu & matcha mang về' },
    { name: 'Anh Quốc Việt', phone: '0938667788', note: 'Ghi nợ đơn nước đóng chai sự kiện' },
  ];

  const channelsPool = ['Tại quán (POS)', 'Mang về', 'GrabFood', 'Khách sỉ'];

  let ordSeq = 810701;
  let txnSeq = 200101;
  let debSeq = 500101;
  let supSeq = 700101;
  let shfSeq = 300101;
  let stkSeq = 400101;

  rolling.forEach((m, mIdx) => {
    const mm = m.mm;
    const mult = multCurve[mIdx] || 1.0;
    const ordCount = monthOrderCounts[mIdx] || 25;

    for (let k = 0; k < ordCount; k += 1) {
      let day;
      if (mIdx === 5) {
        if (k >= ordCount - 8) {
          day = m.maxDay;
        } else {
          const span = Math.max(1, m.maxDay - 1);
          day = Math.min(m.maxDay, 1 + Math.floor((k * span) / Math.max(1, ordCount - 8)));
        }
      } else if (mIdx === 4 && k >= ordCount - 4) {
        day = Math.max(1, m.maxDay - (ordCount - 1 - k));
      } else {
        const usableMax = mIdx === 4 ? Math.max(1, m.maxDay - 4) : m.maxDay;
        day = Math.min(usableMax, 1 + Math.floor((k * usableMax) / Math.max(1, ordCount - (mIdx === 4 ? 4 : 0))));
      }
      const dd = String(day).padStart(2, '0');
      const dateStr = `${dd}/${mm}/${m.year}`;
      const isoDate = `${m.year}-${mm}-${dd}`;
      const slot = BI_FOUR_TIME_SLOTS[(k + mIdx) % BI_FOUR_TIME_SLOTS.length];
      const items = menuCombos[(mIdx * 5 + k) % menuCombos.length].map((it) => ({
        ...it,
        qty: Math.max(1, Math.round(it.qty * mult)),
      }));
      const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0);
      const discount = k % 5 === 1 ? 5000 : 0;
      const total = Math.max(0, subtotal - discount);
      const channel = channelsPool[(k + mIdx) % channelsPool.length];
      const pm = k % 9 === 4 ? 'debt' : k % 4 === 0 ? 'vietqr' : k % 6 === 3 ? 'split' : 'cash';
      const splitCashAmount = pm === 'split' ? Math.round(total * 0.4) : 0;
      const splitQrAmount = pm === 'split' ? total - splitCashAmount : 0;
      const loyalCust = k % 5 !== 4 ? loyalCustomers[(mIdx + k) % loyalCustomers.length] : null;
      const platformFee = /GrabFood|Shopee/i.test(channel) ? Math.round(total * 0.2) : 0;

      orders.push({
        id: `POS-${ordSeq++}`,
        items,
        subtotal,
        discount,
        total,
        channel,
        ...(platformFee > 0 ? { platformFee } : {}),
        paymentMethod: pm,
        ...(pm === 'debt' ? { debtAmount: total, status: 'unpaid' } : {}),
        splitCashAmount,
        splitQrAmount,
        ...(loyalCust ? { customerName: loyalCust.name, customerPhone: loyalCust.phone } : {}),
        date: isoDate,
        dateStr,
        timeStr: slot.str,
      });
    }

    // 3 shifts per month = 18 shifts across 6 months (newest on today is open)
    const shiftDays = [
      Math.min(m.maxDay, 6),
      Math.min(m.maxDay, 16),
      mIdx === 5 ? m.maxDay : Math.min(m.maxDay, 26),
    ];
    shiftDays.forEach((sDay, sIdx) => {
      const sdd = String(sDay).padStart(2, '0');
      const sDateStr = `${sdd}/${mm}/${m.year}`;
      const sIso = `${m.year}-${mm}-${sdd}`;
      const isOpen = mIdx === 5 && sIdx === 2;
      const cashSales = 480000 + mIdx * 45000 + sIdx * 35000;
      const qrSales = 520000 + mIdx * 55000 + sIdx * 40000;
      const diff = isOpen ? undefined : (sIdx === 1 && mIdx % 2 === 0 ? -15000 : 0);
      shifts.push({
        id: `SHF-${shfSeq++}`,
        status: isOpen ? 'open' : 'closed',
        staffName: DEMO_STAFF[(mIdx + sIdx) % DEMO_STAFF.length].name,
        openingCash: 500000,
        cashSales: isOpen ? 0 : cashSales,
        qrSales: isOpen ? 0 : qrSales,
        cashOut: isOpen ? 0 : 120000,
        expectedCash: isOpen ? 500000 : 500000 + cashSales - 120000,
        ...(isOpen ? {} : { closingCash: 500000 + cashSales - 120000 + diff, diff }),
        note: isOpen ? 'Ca hiện tại đang mở' : `Khóa sổ cuối ngày ${sDateStr}`,
        openedAtStr: `${sDateStr} 07:00`,
        ...(isOpen ? {} : { closedAtStr: `${sDateStr} 22:05` }),
        date: sIso,
      });
    });

    // ~6 cashbook entries per month across 6 months (~35 total)
    const d1 = debtCustomers[(mIdx * 2) % debtCustomers.length];
    const d2 = debtCustomers[(mIdx * 2 + 1) % debtCustomers.length];
    const rentDay = String(Math.min(m.maxDay, 5)).padStart(2, '0');
    const utilDay = String(Math.min(m.maxDay, 12)).padStart(2, '0');
    const payDay = String(Math.min(m.maxDay, 25)).padStart(2, '0');
    const varDay = String(Math.min(m.maxDay, 18)).padStart(2, '0');
    const inDay = String(Math.min(m.maxDay, 22)).padStart(2, '0');

    cashbook.push(
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Mặt bằng', category: 'C04 - Mặt bằng', title: `Tiền thuê mặt bằng (Tháng ${mm}/${m.year})`, amount: 8000000, partner: 'Chủ mặt bằng', date: `${rentDay}/${mm}/${m.year}`, time: '09:00' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Điện nước', category: 'C07 - Điện nước', title: `Tiền điện, nước & Internet (Tháng ${mm}/${m.year})`, amount: 1650000 + mIdx * 45000, partner: 'EVN & VNPT', date: `${utilDay}/${mm}/${m.year}`, time: '10:30' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Nhân viên', category: 'C06 - Nhân viên', title: `Lương nhân viên & phụ cấp (Tháng ${mm}/${m.year})`, amount: 7200000 + mIdx * 200000, partner: 'Nhân sự quán', date: `${payDay}/${mm}/${m.year}`, time: '17:00' },
      mIdx % 2 === 0
        ? { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Nhập hàng', category: 'C01 - Nhập hàng', title: `Nhập cà phê hạt, sữa & nguyên liệu (${mm}/${m.year})`, amount: 3800000 + mIdx * 250000, partner: 'NCC Minh Phát', date: `${varDay}/${mm}/${m.year}`, time: '08:30' }
        : { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Marketing', category: 'C02 - Quảng cáo', title: `Quảng cáo & phí sàn GrabFood/ShopeeFood (${mm}/${m.year})`, amount: 950000 + mIdx * 120000, partner: 'GrabFood / Meta Ads', date: `${varDay}/${mm}/${m.year}`, time: '15:00' },
      mIdx % 2 === 0
        ? { id: `TXN-${txnSeq++}`, type: 'in', category: 'T02 - Thu nợ khách', title: `${d1.name} thanh toán nợ cũ tháng ${mm}/${m.year}`, amount: 180000 + mIdx * 30000, partner: d1.name, phone: d1.phone, date: `${inDay}/${mm}/${m.year}`, time: '15:40' }
        : { id: `DEB-${debSeq++}`, type: 'debt', debtType: 'customer', title: d2.note, amount: 240000 + mIdx * 30000, partner: d2.name, phone: d2.phone, date: `${inDay}/${mm}/${m.year}`, time: '18:10' }
    );
    if (mIdx >= 2) {
      const supDay = String(Math.min(m.maxDay, 19)).padStart(2, '0');
      cashbook.push(
        mIdx % 2 === 1
          ? { id: `SUP-${supSeq++}`, type: 'debt', debtType: 'supplier', title: `Nhập Bánh Croissant Bơ Pháp (Ghi nợ NCC ${mm}/${m.year})`, amount: 390000, partner: 'Lò Bánh Thủ Công Sài Gòn', date: `${supDay}/${mm}/${m.year}`, time: '08:30' }
          : { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Phí sàn', category: 'C05 - Phí sàn', title: `Phí sàn GrabFood & ShopeeFood (${mm}/${m.year})`, amount: 460000 + mIdx * 30000, partner: 'GrabFood / ShopeeFood', date: `${supDay}/${mm}/${m.year}`, time: '16:00' }
      );
    }

    // 2 stockIns per month = 12 stockIns across 6 months
    const stkDay1 = String(Math.min(m.maxDay, 7)).padStart(2, '0');
    const stkDay2 = String(Math.min(m.maxDay, 20)).padStart(2, '0');
    stockIns.push(
      { id: `STK-${stkSeq++}`, productId: 'MAT-100001', productName: 'Cà phê Hạt Rang Xay (kg)', qty: 12, unitCost: 220000, totalAmount: 2640000, supplier: 'NCC Cà Phê Tây Nguyên', payMode: 'cash', date: `${stkDay1}/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'PRD-100005', productName: 'Bánh Croissant Bơ Pháp', qty: 30, unitCost: 13000, totalAmount: 390000, supplier: 'Lò Bánh Thủ Công Sài Gòn', payMode: mIdx % 2 === 0 ? 'cash' : 'debt', date: `${stkDay2}/${mm}/${m.year}` }
    );
  });

  // Sắp xếp mới nhất lên đầu
  const tagDemo = (list) => list.map((x) => ({ ...x, isDemo: true }));
  return {
    orders: tagDemo(orders.reverse()),
    cashbook: tagDemo(cashbook.reverse()),
    shifts: tagDemo(shifts.reverse()),
    stockIns: tagDemo(stockIns.reverse()),
  };
}

const SIM_DATA = buildThreeMonthSimulation();

export const DEMO_ORDERS = SIM_DATA.orders;
export const DEMO_CASHBOOK = SIM_DATA.cashbook;
export const DEMO_SHIFTS = SIM_DATA.shifts;
export const DEMO_STOCK_INS = SIM_DATA.stockIns;

function formatRelativeDay(daysAgo) {
  const d = new Date(Date.now() - daysAgo * 86400000);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return { iso: `${yyyy}-${mm}-${dd}`, dateStr: `${dd}/${mm}/${yyyy}` };
}

export const DEMO_ATTENDANCE = [
  { id: 'ATD-600101', staffId: 'EMP-100001', staffName: 'Nguyễn Minh Anh', ...formatRelativeDay(0), shiftName: 'Sáng (07:00-14:00)', checkIn: '06:54', checkOut: '14:05', hours: 7.2, otHours: 0.5, note: 'Đứng quầy thu ngân', status: 'checked_out' },
  { id: 'ATD-600102', staffId: 'EMP-100002', staffName: 'Trần Quốc Bảo', ...formatRelativeDay(0), shiftName: 'Chiều (14:00-22:00)', checkIn: '13:55', checkOut: '', hours: 0, otHours: 0, note: 'Đang trực ca chiều', status: 'working' },
  { id: 'ATD-600103', staffId: 'EMP-100003', staffName: 'Lê Thảo Vy', ...formatRelativeDay(1), shiftName: 'Tối (17:00-22:30)', checkIn: '16:58', checkOut: '22:35', hours: 5.6, otHours: 0.5, note: 'Phục vụ bàn tối', status: 'checked_out' },
  { id: 'ATD-600104', staffId: 'EMP-100001', staffName: 'Nguyễn Minh Anh', ...formatRelativeDay(1), shiftName: 'Sáng (07:00-14:00)', checkIn: '06:56', checkOut: '14:02', hours: 7.1, otHours: 0, note: 'Khớp két ca sáng', status: 'checked_out' },
  { id: 'ATD-600105', staffId: 'EMP-100002', staffName: 'Trần Quốc Bảo', ...formatRelativeDay(2), shiftName: 'Chiều (14:00-22:00)', checkIn: '13:59', checkOut: '23:00', hours: 9.0, otHours: 1, note: 'Tăng ca dọn quầy', status: 'checked_out' },
].map((x) => ({ ...x, isDemo: true }));

export const ECOM_DEMO_PRODUCTS = [
  { id: 'PRD-200001', name: 'Bó Kẽm Nhung Loại 1 (100 Cây Pastel)', price: 25000, wholesalePrice: 18500, cost: 13000, stock: 120, category: 'Kẽm nhung' },
  { id: 'PRD-200002', name: 'Set Làm Hoa Tulip Kẽm Nhung (Đủ Phụ Kiện)', price: 69000, wholesalePrice: 52000, cost: 34000, stock: 45, category: 'Combo Set', recipe: [{ materialId: 'MAT-200001', qty: 0.4 }, { materialId: 'MAT-200002', qty: 1 }, { materialId: 'MAT-200003', qty: 1 }] },
  { id: 'PRD-200003', name: 'Set Hoa Hướng Dương Kẽm Nhung 5 Bông', price: 115000, wholesalePrice: 88000, cost: 56000, stock: 28, category: 'Combo Set', recipe: [{ materialId: 'MAT-200001', qty: 0.8 }, { materialId: 'MAT-200002', qty: 1 }] },
  { id: 'PRD-200004', name: 'Kẽm Nhung Ánh Kim Tuyến (100 Cây)', price: 32000, wholesalePrice: 24000, cost: 17500, stock: 80, category: 'Kẽm nhung' },
  { id: 'PRD-200005', name: 'Súng Bắn Keo Nến Mini + 10 Cây Keo', price: 45000, wholesalePrice: 34000, cost: 22000, stock: 36, category: 'Phụ kiện' },
  { id: 'PRD-200006', name: 'Giấy Gói Hoa Chống Thấm (Xấp 20 Tờ)', price: 38000, wholesalePrice: 28000, cost: 19000, stock: 64, category: 'Phụ kiện' },
  { id: 'PRD-200007', name: 'Thùng Sỉ 10 Bó Kẽm Nhung Mix Màu', price: 185000, wholesalePrice: 165000, cost: 125000, stock: 18, category: 'Giá sỉ' },
  { id: 'PRD-200008', name: 'Ruy Băng Lụa Gói Hoa (Cuộn 22m)', price: 22000, wholesalePrice: 15000, cost: 9500, stock: 5, category: 'Phụ kiện' },
  { id: 'PRD-200009', name: 'Set Hoa Linh Lan Chuông Kẽm Nhung (Đèn LED)', price: 89000, wholesalePrice: 68000, cost: 43000, stock: 34, category: 'Combo Set', recipe: [{ materialId: 'MAT-200001', qty: 0.5 }, { materialId: 'MAT-200002', qty: 1 }, { materialId: 'MAT-200003', qty: 1 }] },
  { id: 'PRD-200010', name: 'Bó Kẽm Nhung Tone Đỏ Đô / Giáng Sinh (100 Cây)', price: 27000, wholesalePrice: 20000, cost: 14000, stock: 4, category: 'Kẽm nhung' },
  { id: 'PRD-200011', name: 'Thùng Sỉ 20 Set Tulip Đóng Sẵn Kèm Túi Kính', price: 980000, wholesalePrice: 920000, cost: 680000, stock: 9, category: 'Giá sỉ' },
  { id: 'PRD-200012', name: 'Túi Kính Trong Đựng Bó Hoa + Thiệp Chúc Mừng (10 Cái)', price: 29000, wholesalePrice: 21000, cost: 13500, stock: 2, category: 'Phụ kiện' },
  { id: 'MAT-200001', name: 'Kẽm Nhung Thô Nhập Xưởng (Bó 100 cây)', price: 0, cost: 12500, stock: 200, category: 'Nguyên liệu', isMaterial: true },
  { id: 'MAT-200002', name: 'Cành Kẽm Xanh + Băng Keo Sáp (Bộ)', price: 0, cost: 4500, stock: 150, category: 'Nguyên liệu', isMaterial: true },
  { id: 'MAT-200003', name: 'Hộp Carton Đóng Hàng 30x20x10cm', price: 0, cost: 3200, stock: 180, category: 'Nguyên liệu', isMaterial: true },
  {
    id: 'SEM-200001',
    name: 'Phôi Cành Hoa Tulip Cuốn Sẵn (10 Cành)',
    price: 0,
    cost: 21000,
    stock: 25,
    category: 'Bán thành phẩm',
    isSemiFinished: true,
    recipe: [{ materialId: 'MAT-200001', qty: 0.3 }, { materialId: 'MAT-200002', qty: 1 }],
  },
].map((x) => ({ ...x, isDemo: true }));

/**
 * Mô phỏng 6 tháng (2 quý) kinh doanh Bán hàng Online & Sàn TMĐT xoay vòng theo ngày hiện tại
 */
function buildEcomThreeMonthSimulation() {
  const orders = [];
  const cashbook = [];
  const stockIns = [];

  const now = new Date();
  const todayMs = now.getTime();
  const fmtIso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const futureCod3d = fmtIso(todayMs + 3 * 86400000);
  const futureCod5d = fmtIso(todayMs + 5 * 86400000);
  const overdueCod2d = fmtIso(todayMs - 2 * 86400000);
  const overdueCod4d = fmtIso(todayMs - 4 * 86400000);

  const retailBaskets = [
    [{ id: 'PRD-200002', name: 'Set Làm Hoa Tulip Kẽm Nhung (Đủ Phụ Kiện)', price: 69000, qty: 2 }, { id: 'PRD-200005', name: 'Súng Bắn Keo Nến Mini + 10 Cây Keo', price: 45000, qty: 1 }],
    [{ id: 'PRD-200001', name: 'Bó Kẽm Nhung Loại 1 (100 Cây Pastel)', price: 25000, qty: 4 }, { id: 'PRD-200006', name: 'Giấy Gói Hoa Chống Thấm (Xấp 20 Tờ)', price: 38000, qty: 1 }],
    [{ id: 'PRD-200003', name: 'Set Hoa Hướng Dương Kẽm Nhung 5 Bông', price: 115000, qty: 1 }, { id: 'PRD-200012', name: 'Túi Kính Trong Đựng Bó Hoa + Thiệp Chúc Mừng (10 Cái)', price: 29000, qty: 1 }],
    [{ id: 'PRD-200009', name: 'Set Hoa Linh Lan Chuông Kẽm Nhung (Đèn LED)', price: 89000, qty: 2 }],
    [{ id: 'PRD-200004', name: 'Kẽm Nhung Ánh Kim Tuyến (100 Cây)', price: 32000, qty: 3 }, { id: 'PRD-200008', name: 'Ruy Băng Lụa Gói Hoa (Cuộn 22m)', price: 22000, qty: 1 }],
    [{ id: 'PRD-200010', name: 'Bó Kẽm Nhung Tone Đỏ Đô / Giáng Sinh (100 Cây)', price: 27000, qty: 5 }],
    [{ id: 'PRD-200002', name: 'Set Làm Hoa Tulip Kẽm Nhung (Đủ Phụ Kiện)', price: 69000, qty: 3 }],
    [{ id: 'PRD-200001', name: 'Bó Kẽm Nhung Loại 1 (100 Cây Pastel)', price: 25000, qty: 6 }, { id: 'PRD-200004', name: 'Kẽm Nhung Ánh Kim Tuyến (100 Cây)', price: 32000, qty: 2 }],
  ];

  const wholesaleBaskets = [
    [{ id: 'PRD-200007', name: 'Thùng Sỉ 10 Bó Kẽm Nhung Mix Màu', price: 165000, qty: 4 }],
    [{ id: 'PRD-200011', name: 'Thùng Sỉ 20 Set Tulip Đóng Sẵn Kèm Túi Kính', price: 920000, qty: 1 }, { id: 'PRD-200005', name: 'Súng Bắn Keo Nến Mini + 10 Cây Keo', price: 34000, qty: 5 }],
    [{ id: 'PRD-200002', name: 'Set Làm Hoa Tulip Kẽm Nhung (Đủ Phụ Kiện)', price: 52000, qty: 10 }, { id: 'PRD-200006', name: 'Giấy Gói Hoa Chống Thấm (Xấp 20 Tờ)', price: 28000, qty: 5 }],
    [{ id: 'PRD-200003', name: 'Set Hoa Hướng Dương Kẽm Nhung 5 Bông', price: 88000, qty: 6 }],
  ];

  const retailCustomers = [
    { name: 'Chị Thảo Nguyên', phone: '0908112233' },
    { name: 'Bạn Minh Thư', phone: '0988776655' },
    { name: 'Chị Lan Anh', phone: '0903445566' },
    { name: 'Em Ngọc Diệp', phone: '0976123456' },
    { name: 'Anh Hoàng Nam', phone: '0912345678' },
    { name: 'Chị Phương Linh', phone: '0939876543' },
    { name: 'Bạn Khánh Vy', phone: '0965432198' },
    { name: 'Cô Thanh Mai', phone: '0909887766' },
    { name: 'Anh Đức Thịnh', phone: '0918223344' },
    { name: 'Chị Bảo Trân', phone: '0934556677' },
  ];

  const wholesaleCustomers = [
    { name: 'Xưởng Hoa Cô Ba (Sỉ)', phone: '0933889900' },
    { name: 'Shop Hoa HandMade Q7', phone: '0917223344' },
    { name: 'Tiệm Quà Tặng Mộc Nhiên (Sỉ)', phone: '0907665544' },
    { name: 'Đại Lý Phụ Kiện Thủ Đức', phone: '0981239876' },
  ];

  const rolling = buildRollingSixMonthWindows(now);
  const monthOrderCounts = [22, 24, 26, 28, 30, 20]; // 150 orders across 6 months

  const channelsCycle = ['Shopee', 'TikTok Shop', 'Shopee', 'Zalo / FB', 'TikTok Shop', 'Lazada', 'Website', 'Shopee'];
  const carrierByChannel = {
    Shopee: 'Shopee Express (SPX)',
    'TikTok Shop': 'J&T Express',
    'Zalo / FB': 'GHTK',
    'Khách sỉ / Đại lý': 'GHN',
    Lazada: 'GHN',
    Website: 'Viettel Post',
    'Tại quầy': 'Nội bộ',
  };

  let ordSeq = 910001;
  let txnSeq = 300001;
  let debSeq = 510001;
  let supSeq = 710001;
  let stkSeq = 500001;

  rolling.forEach((m, mIdx) => {
    const mm = m.mm;
    const ordCount = monthOrderCounts[mIdx] || 25;

    for (let k = 0; k < ordCount; k += 1) {
      let day;
      if (mIdx === 5) {
        if (k >= ordCount - 8) {
          day = m.maxDay;
        } else {
          const span = Math.max(1, m.maxDay - 1);
          day = Math.min(m.maxDay, 1 + Math.floor((k * span) / Math.max(1, ordCount - 8)));
        }
      } else if (mIdx === 4 && k >= ordCount - 4) {
        day = Math.max(1, m.maxDay - (ordCount - 1 - k));
      } else {
        const usableMax = mIdx === 4 ? Math.max(1, m.maxDay - 4) : m.maxDay;
        day = Math.min(usableMax, 1 + Math.floor((k * usableMax) / Math.max(1, ordCount - (mIdx === 4 ? 4 : 0))));
      }
      const dd = String(day).padStart(2, '0');
      const dateStr = `${dd}/${mm}/${m.year}`;
      const isoDate = `${m.year}-${mm}-${dd}`;
      const slot = BI_FOUR_TIME_SLOTS[(k + mIdx) % BI_FOUR_TIME_SLOTS.length];
      const idx = orders.length;
      const isFinalDay = mIdx === 5 && day === m.maxDay;
      const isRecentDays = mIdx === 5 && day >= Math.max(1, m.maxDay - 2);
      const isWholesale = (idx % 9 === 3);
      const isWalkIn = !isWholesale && (idx % 28 === 17);
      const channel = isWholesale
        ? 'Khách sỉ / Đại lý'
        : isWalkIn
          ? 'Tại quầy'
          : channelsCycle[(idx + mIdx) % channelsCycle.length];
      const carrier = carrierByChannel[channel] || 'GHN';

      const basket = isWholesale
        ? wholesaleBaskets[(idx + k) % wholesaleBaskets.length]
        : retailBaskets[(idx + k) % retailBaskets.length];
      const items = basket.map((it) => ({ ...it }));
      const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0);
      const discount = isWholesale ? 25000 : (idx % 5 === 0 ? 10000 : 0);
      const total = Math.max(0, subtotal - discount);

      const cust = isWholesale
        ? wholesaleCustomers[(idx + mIdx) % wholesaleCustomers.length]
        : retailCustomers[(idx + k) % retailCustomers.length];

      let shippingStatus = 'completed';
      if (isFinalDay) {
        shippingStatus = k % 4 === 0 ? 'shipping' : k % 4 === 1 ? 'new' : k % 4 === 2 ? 'new' : 'completed';
      } else if (isRecentDays) {
        shippingStatus = k % 2 === 0 ? 'shipping' : 'completed';
      } else if (idx % 14 === 5) {
        shippingStatus = 'returned';
      } else if (idx % 19 === 11) {
        shippingStatus = 'cancelled';
      }

      let paymentMethod = 'cod';
      if (isWalkIn) {
        paymentMethod = Math.floor(idx / 28) % 2 === 0 ? 'cash' : 'vietqr';
      } else if (isWholesale) {
        const wMod = Math.floor(idx / 9) % 3;
        paymentMethod = wMod === 0 ? 'debt' : wMod === 1 ? 'split' : 'vietqr';
      } else if (channel === 'Zalo / FB' || channel === 'Website') {
        paymentMethod = idx % 2 === 0 ? 'vietqr' : 'cod';
      } else if (idx % 7 === 0) {
        paymentMethod = 'vietqr';
      }

      const splitCashAmount = paymentMethod === 'split' ? Math.round(total * 0.4) : 0;
      const splitQrAmount = paymentMethod === 'split' ? total - splitCashAmount : 0;

      let codStatus = 'none';
      let expectedCodDate = '';
      if (paymentMethod === 'cod') {
        if (shippingStatus === 'returned' || shippingStatus === 'cancelled') {
          codStatus = 'failed';
        } else if (shippingStatus === 'new' || shippingStatus === 'shipping') {
          codStatus = 'pending';
          expectedCodDate = idx % 2 === 0 ? (k % 2 === 0 ? futureCod3d : futureCod5d) : overdueCod4d;
        } else if (isRecentDays && idx % 4 === 0) {
          codStatus = 'pending';
          expectedCodDate = overdueCod2d;
        } else {
          codStatus = 'received';
          expectedCodDate = fmtIso(new Date(m.year, m.month - 1, Math.min(m.daysInMonth, day + 3)).getTime());
        }
      }

      const feeRate = channel === 'Shopee' ? 0.08 : channel === 'TikTok Shop' ? 0.07 : channel === 'Lazada' ? 0.075 : 0;
      const platformFee = shippingStatus === 'cancelled' ? 0 : Math.round((total * feeRate) / 500) * 500;
      const trackingPrefix = carrier.includes('SPX') ? 'SPXVN' : carrier.includes('J&T') ? 'JT' : carrier === 'GHTK' ? 'S192' : carrier === 'GHN' ? 'GHN' : carrier.includes('Viettel') ? 'VTP' : 'NB';
      const trackingCode = `${trackingPrefix}${String(481000 + ordSeq).padStart(8, '0')}`;

      orders.push({
        id: `DH-${ordSeq++}`,
        dateStr,
        timeStr: slot.str,
        date: isoDate,
        channel,
        carrier,
        trackingCode,
        shippingStatus,
        ...(shippingStatus === 'returned' || shippingStatus === 'cancelled' ? { stockRestored: true } : {}),
        paymentMethod,
        codStatus,
        ...(expectedCodDate ? { expectedCodDate } : {}),
        platformFee,
        splitCashAmount,
        splitQrAmount,
        customerName: cust.name,
        customerPhone: cust.phone,
        items,
        subtotal,
        discount,
        total,
      });
    }

    const wCust = wholesaleCustomers[mIdx % wholesaleCustomers.length];
    const d5 = String(Math.min(m.maxDay, 5)).padStart(2, '0');
    const d10 = String(Math.min(m.maxDay, 10)).padStart(2, '0');
    const d15 = String(Math.min(m.maxDay, 15)).padStart(2, '0');
    const d18 = String(Math.min(m.maxDay, 18)).padStart(2, '0');
    const d22 = String(Math.min(m.maxDay, 22)).padStart(2, '0');
    const d25 = String(Math.min(m.maxDay, 25)).padStart(2, '0');

    cashbook.push(
      { id: `TXN-${txnSeq++}`, type: 'in', category: 'T01 - Nhận COD', title: `Đối soát COD sàn Shopee & TikTok (${mm}/${m.year})`, partner: 'Shopee / TikTok Shop', amount: 1650000 + mIdx * 220000, date: `${m.year}-${mm}-${d15}`, dateStr: `${d15}/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'out', category: 'C04 - Mặt bằng', expenseGroup: 'Mặt bằng', title: `Thuê kho đóng hàng & livestream (${mm}/${m.year})`, partner: 'Chủ kho Bình Thạnh', amount: 4500000, date: `${m.year}-${mm}-${d5}`, dateStr: `${d5}/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'out', category: 'C06 - Nhân viên', expenseGroup: 'Nhân viên', title: `Lương nhân viên đóng gói & trực live (${mm}/${m.year})`, partner: 'Team Kho & Live', amount: 4200000 + mIdx * 180000, date: `${m.year}-${mm}-${d25}`, dateStr: `${d25}/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'out', category: 'C01 - Nhập hàng', expenseGroup: 'Nhập hàng', title: `Nhập kẽm nhung thô & phụ kiện xưởng (${mm}/${m.year})`, partner: 'Xưởng Kẽm Nhung Tổng Kho', amount: 2900000 + mIdx * 180000, date: `${m.year}-${mm}-${d10}`, dateStr: `${d10}/${mm}/${m.year}` },
      mIdx % 2 === 0
        ? { id: `TXN-${txnSeq++}`, type: 'out', category: 'C02 - Quảng cáo', expenseGroup: 'Quảng cáo', title: `Chạy Ads TikTok Shop & Shopee (${mm}/${m.year})`, partner: 'TikTok & Shopee Ads', amount: 1200000 + mIdx * 110000, date: `${m.year}-${mm}-${d18}`, dateStr: `${d18}/${mm}/${m.year}` }
        : { id: `TXN-${txnSeq++}`, type: 'out', category: 'C05 - Phí sàn', expenseGroup: 'Phí sàn', title: `Phí sàn TMĐT & Freeship Extra (${mm}/${m.year})`, amount: 420000 + mIdx * 35000, partner: 'Shopee / TikTok VN', date: `${m.year}-${mm}-${d22}`, dateStr: `${d22}/${mm}/${m.year}` }
    );
    if (mIdx >= 2) {
      cashbook.push(
        mIdx % 2 === 0
          ? { id: `DEB-${debSeq++}`, type: 'debt', debtType: 'customer', title: `Ghi nợ đơn sỉ thùng kẽm nhung tháng ${mm}/${m.year}`, amount: 660000 + mIdx * 100000, partner: wCust.name, phone: wCust.phone, date: `${m.year}-${mm}-${d22}`, dateStr: `${d22}/${mm}/${m.year}` }
          : { id: `SUP-${supSeq++}`, type: 'debt', debtType: 'supplier', title: `Nhập cành kẽm xanh & keo sáp ghi nợ (${mm}/${m.year})`, amount: 450000, partner: 'NCC Phụ Kiện Hoa Thủ Công', date: `${m.year}-${mm}-${d18}`, dateStr: `${d18}/${mm}/${m.year}` }
      );
    }

    stockIns.push(
      { id: `STK-${stkSeq++}`, productId: 'MAT-200001', productName: 'Kẽm Nhung Thô Nhập Xưởng (Bó 100 cây)', qty: 200, unitCost: 12500, totalCost: 2500000, totalAmount: 2500000, supplier: 'Xưởng Kẽm Nhung Tổng Kho', payMode: 'cash', paidAmount: 2500000, dateStr: `${d10}/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'PRD-200005', productName: 'Súng Bắn Keo Nến Mini + 10 Cây Keo', qty: 30, unitCost: 22000, totalCost: 660000, totalAmount: 660000, supplier: 'Kho Gia Dụng Sỉ Q5', payMode: mIdx % 2 === 0 ? 'cash' : 'debt', paidAmount: mIdx % 2 === 0 ? 660000 : 0, dateStr: `${d22}/${mm}/${m.year}` }
    );
  });

  const tagEcomDemo = (list) => list.map((x) => ({ ...x, isDemo: true }));
  return {
    orders: tagEcomDemo(orders.reverse()),
    cashbook: tagEcomDemo(cashbook.reverse()),
    stockIns: tagEcomDemo(stockIns.reverse()),
  };
}

const ECOM_SIM_DATA = buildEcomThreeMonthSimulation();

export const ECOM_DEMO_ORDERS = ECOM_SIM_DATA.orders;
export const ECOM_DEMO_CASHBOOK = ECOM_SIM_DATA.cashbook;
export const ECOM_DEMO_STOCK_INS = ECOM_SIM_DATA.stockIns;

import { normalizeIndustryId, resolveIndustryPreset } from './industryPresets.js';
import {
  DEFAULT_CASHBOOK_CATEGORIES,
  DEFAULT_CUSTOMER_GROUPS,
  DEFAULT_LOYALTY_CONFIG,
  getDefaultCatalogs,
} from './masterCatalogs.js';
import { computeSessionExpiryIso, resolveProductSessionCount } from './sessionPackages.js';

function createDeterministicRng(seedInput) {
  let a = (Number(seedInput) || 1) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shiftSeedIsoDays(daysOffset) {
  const d = new Date(Date.now() + daysOffset * 86400000);
  return d.toISOString().slice(0, 10);
}

function buildSeedLots(catIdx, prodIdx, baseCost, specs) {
  const cc = String(catIdx).padStart(2, '0');
  const pp = String(prodIdx).padStart(2, '0');
  return specs.map((sp, lIdx) => ({
    id: `LOT-${cc}${pp}${String(lIdx + 1).padStart(2, '0')}`,
    lotCode: sp.lotCode,
    expiryDate: shiftSeedIsoDays(sp.daysOffset),
    qty: Number(sp.qty) || 0,
    cost: Number(sp.cost ?? baseCost) || 0,
    active: true,
  }));
}

function buildSeedVariants(catIdx, prodIdx, basePrice, baseCost, skuPrefix, sizes, colors, stockList = []) {
  const cc = String(catIdx).padStart(2, '0');
  const pp = String(prodIdx).padStart(2, '0');
  const out = [];
  let seq = 0;
  sizes.forEach((sz) => {
    colors.forEach((clr) => {
      seq += 1;
      const numCode = `${cc}${pp}${String(seq).padStart(2, '0')}`;
      const stk = stockList[seq - 1] !== undefined ? Number(stockList[seq - 1]) : 3;
      const clrCode = clr.slice(0, 2).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
      out.push({
        id: `VAR-${numCode}`,
        name: `${sz} / ${clr}`,
        size: sz,
        color: clr,
        sku: `${skuPrefix}-${sz}-${clrCode}`,
        barcode: `893600${numCode}`,
        price: Number(basePrice) || 0,
        extraPrice: 0,
        cost: Number(baseCost) || 0,
        stock: stk,
        active: true,
      });
    });
  });
  return out;
}

function buildSeededProducts(catIdx, sellableSpecs, materialSpecs, semiSpecs) {
  const cc = String(catIdx).padStart(2, '0');
  const matIds = materialSpecs.map((_, idx) => `MAT-2${cc}${String(12 + idx).padStart(3, '0')}`);
  const semIds = semiSpecs.map((_, idx) => `SEM-2${cc}${String(15 + idx).padStart(3, '0')}`);

  const resolveRecipe = (recipeRefs) => {
    if (!Array.isArray(recipeRefs) || recipeRefs.length === 0) return undefined;
    return recipeRefs.map((ref) => {
      const materialId =
        ref.kind === 'SEM'
          ? semIds[ref.idx] || matIds[0]
          : ref.kind === 'PRD'
          ? `PRD-2${cc}${String(1 + ref.idx).padStart(3, '0')}`
          : matIds[ref.idx] || matIds[0];
      return {
        materialId,
        qty: ref.qty,
        ...(ref.bomUnit ? { bomUnit: ref.bomUnit } : {}),
        ...(Number(ref.conversionFactor) > 0 ? { conversionFactor: Number(ref.conversionFactor) } : {}),
        ...(ref.sizeMultipliers ? { sizeMultipliers: ref.sizeMultipliers } : {}),
      };
    });
  };

  const resolveToppingBomMap = (rawMap) => {
    if (!rawMap || typeof rawMap !== 'object') return undefined;
    const out = {};
    for (const [key, spec] of Object.entries(rawMap)) {
      if (!spec || typeof spec !== 'object') continue;
      const materialId =
        spec.materialId ||
        (spec.kind === 'SEM' ? semIds[spec.idx] : matIds[spec.idx]);
      if (!materialId) continue;
      out[key] = {
        materialId,
        bomQty: Number(spec.bomQty ?? spec.qty ?? 0),
        ...(spec.bomUnit ? { bomUnit: spec.bomUnit } : {}),
        ...(Number(spec.conversionFactor) > 0 ? { conversionFactor: Number(spec.conversionFactor) } : {}),
      };
    }
    return Object.keys(out).length > 0 ? out : undefined;
  };

  const todayIsoSeed = new Date().toISOString().slice(0, 10);

  const sellables = sellableSpecs.map((p, idx) => {
    const recipe = resolveRecipe(p.recipe);
    const toppingBomMap = resolveToppingBomMap(p.toppingBomMap);
    const hasLots = Array.isArray(p.lots) && p.lots.length > 0;
    const hasVariants = Array.isArray(p.variants) && p.variants.length > 0;
    const computedStock = hasVariants
      ? p.variants.reduce((s, v) => s + (v?.active === false ? 0 : Math.max(0, Number(v?.stock) || 0)), 0)
      : p.stock ?? 24;
    return {
      id: `PRD-2${cc}${String(1 + idx).padStart(3, '0')}`,
      name: p.name,
      category: p.cat,
      unit: p.unit || 'Cái',
      price: Number(p.price) || 0,
      cost: Number(p.cost) || 0,
      stock: computedStock,
      minStock: p.minStock ?? 5,
      ...(p.trackExpiry || hasLots ? { trackExpiry: true } : {}),
      ...(hasLots ? { lots: p.lots } : {}),
      ...(hasVariants ? { variants: p.variants } : {}),
      ...(Number(p.sessionCount) >= 2 ? { sessionCount: Number(p.sessionCount) } : {}),
      ...(Number(p.sessionValidityDays) > 0 ? { sessionValidityDays: Number(p.sessionValidityDays) } : {}),
      ...(p.sizeBomMultipliers ? { sizeBomMultipliers: p.sizeBomMultipliers } : {}),
      ...(toppingBomMap ? { toppingBomMap } : {}),
      ...(Number(p.dailyCap) > 0
        ? {
            dailyCap: Number(p.dailyCap),
            dailySoldCount: Number(p.dailySoldCount) || 0,
            dailySoldDate: p.dailySoldDate || todayIsoSeed,
          }
        : {}),
      ...(p.availabilityStatus ? { availabilityStatus: p.availabilityStatus } : {}),
      ...(recipe ? { recipe, deductMode: p.deductMode || 'recipe' } : {}),
    };
  });

  const materials = materialSpecs.map((m, idx) => ({
    id: matIds[idx],
    name: m.name,
    category: m.cat || 'Nguyên liệu',
    unit: m.unit || 'kg',
    price: 0,
    cost: Number(m.cost) || 0,
    stock: m.stock ?? 20,
    minStock: m.minStock ?? 5,
    isMaterial: true,
  }));

  const semis = semiSpecs.map((s, idx) => {
    const recipe = resolveRecipe(s.recipe) || [{ materialId: matIds[0], qty: 1 }];
    return {
      id: semIds[idx],
      name: s.name,
      category: s.cat || 'Bán thành phẩm',
      unit: s.unit || 'Phần',
      price: 0,
      cost: Number(s.cost) || 0,
      stock: s.stock ?? 10,
      minStock: s.minStock ?? 3,
      ...(Number(s.yieldConversionFactor) > 0 ? { yieldConversionFactor: Number(s.yieldConversionFactor) } : {}),
      ...(s.outputUnit ? { outputUnit: s.outputUnit } : {}),
      isSemiFinished: true,
      recipe,
    };
  });

  return [...sellables, ...materials, ...semis];
}

const DEFAULT_CUSTOMERS_POOL = [
  { name: 'Chị Lan Anh', phone: '0908234561' },
  { name: 'Anh Minh Hoàng', phone: '0913445782' },
  { name: 'Chị Ngọc Hân', phone: '0977112233' },
  { name: 'Anh Quốc Việt', phone: '0938667788' },
  { name: 'Chị Phương Linh', phone: '0939876543' },
  { name: 'Anh Đức Thịnh', phone: '0918223344' },
  { name: 'Cô Thanh Hương', phone: '0989223344' },
  { name: 'Bạn Khánh Vy', phone: '0965432198' },
  { name: 'Anh Hoàng Nam', phone: '0912345678' },
  { name: 'Chị Bảo Trân', phone: '0934556677' },
  { name: 'Văn phòng Tầng 5', phone: '0903554411' },
  { name: 'Nhóm Sinh viên ĐH KHTN', phone: '0978665544' },
];

const SEED_CATALOG_27 = {
  retail_fnb: {
    catIdx: 0,
    defaultChannel: 'Tại quán (POS)',
    channels: ['Tại quán (POS)', 'Mang đi', 'Giao tận nơi', 'Online (Shopee / Zalo)'],
    area: 'Quầy pha chế',
    suppliers: [
      'NCC Cà Phê Tây Nguyên',
      'Đại lý Sữa & Trà Minh Phát',
      'NCC Bao Bì Xanh',
      'Lò Bánh Thủ Công Sài Gòn',
      'Đại lý Nước An Tâm',
      'Dalatmilk Chính Hãng',
    ],
    staff: [
      ...DEMO_STAFF,
      {
        id: 'EMP-100004',
        name: 'Phạm Gia Huy',
        phone: '0907778899',
        role: 'Pha chế ca tối',
        payPerShift: 175000,
        otRate: 35000,
        allowance: 350000,
        bonus: 150000,
        deduction: 0,
        loginEnabled: false,
        loginEmail: '',
        accessRole: 'staff',
        status: 'active',
      },
    ],
    products: [
      {
        name: 'Cà phê Sữa Đá (Ly L)',
        cat: 'Đồ uống',
        unit: 'Ly',
        price: 29000,
        cost: 9500,
        stock: 48,
        minStock: 10,
        sizeBomMultipliers: { M: 1, L: 1.3, XL: 1.5 },
        recipe: [
          { idx: 0, qty: 25, bomUnit: 'g', conversionFactor: 1000 },
          { idx: 1, qty: 0.04, bomUnit: 'Lon', conversionFactor: 1 },
          { idx: 2, qty: 1, bomUnit: 'Cái', conversionFactor: 1, sizeMultipliers: { M: 1, L: 1, XL: 1 } },
        ],
        toppingBomMap: {
          top_boba: { kind: 'SEM', idx: 1, bomQty: 0.04, bomUnit: 'kg', conversionFactor: 1 },
          top_cheese: { kind: 'SEM', idx: 2, bomQty: 0.06, bomUnit: 'Hộp', conversionFactor: 1 },
        },
      },
      {
        name: 'Trà Đào Cam Sả',
        cat: 'Đồ uống',
        unit: 'Ly',
        price: 35000,
        cost: 12000,
        stock: 32,
        minStock: 8,
        dailyCap: 40,
        dailySoldCount: 12,
        sizeBomMultipliers: { M: 1, L: 1.3, XL: 1.5 },
        recipe: [
          { kind: 'SEM', idx: 0, qty: 250, bomUnit: 'ml', conversionFactor: 1000 },
          { idx: 2, qty: 1, bomUnit: 'Cái', conversionFactor: 1, sizeMultipliers: { M: 1, L: 1, XL: 1 } },
        ],
        toppingBomMap: {
          top_boba: { kind: 'SEM', idx: 1, bomQty: 0.04, bomUnit: 'kg', conversionFactor: 1 },
          top_white_boba: { kind: 'MAT', idx: 4, bomQty: 40, bomUnit: 'g', conversionFactor: 1000 },
        },
      },
      {
        name: 'Trà Sữa Trân Châu Đường Đen',
        cat: 'Đồ uống',
        unit: 'Ly',
        price: 39000,
        cost: 14000,
        stock: 4,
        minStock: 8,
        sizeBomMultipliers: { M: 1, L: 1.3, XL: 1.5 },
        recipe: [
          { kind: 'SEM', idx: 0, qty: 200, bomUnit: 'ml', conversionFactor: 1000 },
          { kind: 'SEM', idx: 1, qty: 50, bomUnit: 'g', conversionFactor: 1000 },
          { idx: 2, qty: 1, bomUnit: 'Cái', conversionFactor: 1, sizeMultipliers: { M: 1, L: 1, XL: 1 } },
        ],
        toppingBomMap: {
          top_boba: { kind: 'SEM', idx: 1, bomQty: 40, bomUnit: 'g', conversionFactor: 1000 },
          top_cheese: { kind: 'SEM', idx: 2, bomQty: 0.08, bomUnit: 'Hộp', conversionFactor: 1 },
        },
      },
      {
        name: 'Matcha Latte Kem Cheese',
        cat: 'Đồ uống',
        unit: 'Ly',
        price: 42000,
        cost: 15500,
        stock: 24,
        minStock: 6,
        sizeBomMultipliers: { M: 1, L: 1.3, XL: 1.5 },
        recipe: [
          { idx: 5, qty: 15, bomUnit: 'g', conversionFactor: 1000 },
          { kind: 'SEM', idx: 2, qty: 0.08, bomUnit: 'Hộp', conversionFactor: 1 },
          { idx: 2, qty: 1, bomUnit: 'Cái', conversionFactor: 1, sizeMultipliers: { M: 1, L: 1, XL: 1 } },
        ],
        toppingBomMap: {
          top_cheese: { kind: 'SEM', idx: 2, bomQty: 0.08, bomUnit: 'Hộp', conversionFactor: 1 },
        },
      },
      { name: 'Bạc Xỉu Đá Say', cat: 'Đồ uống', unit: 'Ly', price: 32000, cost: 10500, stock: 40, minStock: 10, sizeBomMultipliers: { M: 1, L: 1.3, XL: 1.5 }, recipe: [{ idx: 0, qty: 20, bomUnit: 'g', conversionFactor: 1000 }, { idx: 1, qty: 0.05 }, { idx: 2, qty: 1, sizeMultipliers: { M: 1, L: 1, XL: 1 } }] },
      { name: 'Cà phê Muối Huế', cat: 'Đồ uống', unit: 'Ly', price: 35000, cost: 11500, stock: 30, minStock: 6, dailyCap: 30, dailySoldCount: 8, sizeBomMultipliers: { M: 1, L: 1.3, XL: 1.5 }, recipe: [{ idx: 0, qty: 25, bomUnit: 'g', conversionFactor: 1000 }, { kind: 'SEM', idx: 2, qty: 0.06 }, { idx: 2, qty: 1, sizeMultipliers: { M: 1, L: 1, XL: 1 } }] },
      { name: 'Bánh Mì Thịt Nguội Đặc Biệt', cat: 'Đồ ăn', unit: 'Cái', price: 25000, cost: 12500, stock: 18, minStock: 5 },
      { name: 'Bánh Croissant Bơ Pháp', cat: 'Đồ ăn', unit: 'Cái', price: 28000, cost: 13000, stock: 3, minStock: 6 },
      { name: 'Bánh Tiramisu Socola', cat: 'Đồ ăn', unit: 'Phần', price: 35000, cost: 16500, stock: 14, minStock: 4 },
      { name: 'Nước Suối Aquafina 500ml', cat: 'Đóng chai', unit: 'Chai', price: 10000, cost: 4200, stock: 96, minStock: 12 },
      { name: 'Combo Sáng (Cà phê + Bánh mì)', cat: 'Combo', unit: 'Phần', price: 49000, cost: 21000, stock: 25, minStock: 5, recipe: [{ kind: 'PRD', idx: 0, qty: 1 }, { kind: 'PRD', idx: 6, qty: 1 }] },
      { name: 'Cà phê Đen Đá Sài Gòn', cat: 'Đồ uống', unit: 'Ly', price: 22000, cost: 6500, stock: 55, minStock: 10, recipe: [{ idx: 0, qty: 0.025 }, { idx: 2, qty: 1 }] },
      { name: 'Trà Vải Hoa Hồng', cat: 'Đồ uống', unit: 'Ly', price: 36000, cost: 12500, stock: 28, minStock: 6, recipe: [{ idx: 3, qty: 0.02 }, { idx: 2, qty: 1 }] },
      { name: 'Trà Oolong Nhài Kem Sữa', cat: 'Đồ uống', unit: 'Ly', price: 38000, cost: 13000, stock: 22, minStock: 5, recipe: [{ idx: 3, qty: 0.02 }, { kind: 'SEM', idx: 2, qty: 0.06 }, { idx: 2, qty: 1 }] },
      { name: 'Trà Chanh Mật Ong Giã Tay', cat: 'Đồ uống', unit: 'Ly', price: 28000, cost: 8500, stock: 36, minStock: 8, recipe: [{ kind: 'SEM', idx: 0, qty: 0.2 }, { idx: 2, qty: 1 }] },
      { name: 'Sữa Tươi Trân Châu Đường Đen', cat: 'Đồ uống', unit: 'Ly', price: 37000, cost: 14500, stock: 19, minStock: 5, recipe: [{ kind: 'SEM', idx: 1, qty: 0.07 }, { idx: 2, qty: 1 }] },
      { name: 'Sinh Tố Bơ Sáp Đắk Lắk', cat: 'Đồ uống', unit: 'Ly', price: 45000, cost: 18000, stock: 14, minStock: 4, recipe: [{ idx: 1, qty: 0.05 }, { idx: 2, qty: 1 }] },
      { name: 'Bánh Bông Lan Trứng Muối', cat: 'Đồ ăn', unit: 'Hộp', price: 38000, cost: 18000, stock: 10, minStock: 3 },
      { name: 'Mì Trộn Tóp Mỡ Trứng Lòng Đào', cat: 'Đồ ăn', unit: 'Phần', price: 39000, cost: 17500, stock: 18, minStock: 4 },
      { name: 'Sting Dâu (Chai 330ml)', cat: 'Đóng chai', unit: 'Chai', price: 12000, cost: 7200, stock: 4, minStock: 12 },
      { name: 'Combo Chiều (Trà đào + Croissant)', cat: 'Combo', unit: 'Phần', price: 55000, cost: 24000, stock: 18, minStock: 4, recipe: [{ kind: 'PRD', idx: 1, qty: 1 }, { kind: 'PRD', idx: 7, qty: 1 }] },
      { name: 'Thẻ trả trước 10 ly Cà phê / Trà sữa', cat: 'Combo', unit: 'Thẻ', price: 290000, cost: 95000, stock: 50, minStock: 5, sessionCount: 10, sessionValidityDays: 90 },
    ],
    materials: [
      { name: 'Cà phê Hạt Rang Xay (kg)', unit: 'kg', cost: 220000, stock: 12, minStock: 3 },
      { name: 'Sữa Đặc Có Đường (lon)', unit: 'Lon', cost: 28000, stock: 24, minStock: 6 },
      { name: 'Ly Nhựa Nắp Cầu 500ml', unit: 'Cái', cost: 1200, stock: 320, minStock: 50 },
      { name: 'Trà Lài / Trà Đen Ủ Pha Chế (kg)', unit: 'kg', cost: 165000, stock: 8, minStock: 2 },
      { name: 'Trân Châu Đen Đường Nâu (kg)', unit: 'kg', cost: 48000, stock: 15, minStock: 4 },
      { name: 'Bột Matcha Nhật Bản (kg)', unit: 'kg', cost: 420000, stock: 2, minStock: 3 },
    ],
    semis: [
      { name: 'Trà sữa nền / Cốt Trà Đen Ủ Sẵn (Lít)', unit: 'Lít', cost: 18000, stock: 12, minStock: 3, yieldConversionFactor: 10, outputUnit: 'Lít', recipe: [{ idx: 3, qty: 0.08 }, { idx: 1, qty: 0.25 }] },
      { name: 'Trân Châu Đường Đen Nấu Sẵn (kg)', unit: 'kg', cost: 52000, stock: 6, minStock: 2, yieldConversionFactor: 2, outputUnit: 'kg', recipe: [{ idx: 4, qty: 0.8 }] },
      { name: 'Kem Cheese Đánh Sẵn (Hộp 500g)', unit: 'Hộp', cost: 45000, stock: 8, minStock: 2, yieldConversionFactor: 1, outputUnit: 'Hộp', recipe: [{ idx: 1, qty: 0.5 }] },
    ],
    bookings: [
      'Đặt bàn 4 người + 2 phần cà phê sữa đá',
      'Đặt trước 12 ly trà đào mang về họp nhóm',
      'Hẹn lấy combo bánh mì & trà sữa chiều nay',
      'Đặt bàn khu yên tĩnh làm việc 3 giờ',
      'Đặt trước 20 ly cà phê muối cho sự kiện sáng mai',
    ],
  },
  restaurant: {
    catIdx: 1,
    defaultChannel: 'Tại bàn (POS)',
    channels: ['Tại bàn (POS)', 'Mang về', 'Đặt bàn trước', 'Giao tận nơi', 'Online (Shopee / Zalo)'],
    area: 'Quầy thu ngân nhà hàng',
    suppliers: [
      'Chợ Đầu Mối Bình Điền',
      'NCC Hải Sản Biển Đông',
      'NPP Bia & Nước Ngọt',
      'Trang Trại Rau Sạch Đà Lạt',
      'NCC Gia Vị & Nước Lẩu',
      'NCC Bao Bì Thực Phẩm',
    ],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Văn Hùng', role: 'Bếp trưởng', payPerShift: 320000, otRate: 55000, allowance: 800000 },
      { id: 'EMP-200002', name: 'Trần Thị Mai', role: 'Thu ngân & Tiếp tân', payPerShift: 210000, otRate: 40000, allowance: 500000 },
      { id: 'EMP-200003', name: 'Lê Hoàng Phúc', role: 'Phục vụ bàn', payPerShift: 180000, otRate: 35000, allowance: 350000, loginEnabled: false },
      { id: 'EMP-200004', name: 'Võ Minh Khang', role: 'Phụ bếp & Tiếp thực', payPerShift: 185000, otRate: 35000, allowance: 350000, loginEnabled: false },
    ],
    products: [
      { name: 'Lẩu Thái Hải Sản (Nồi Lớn)', cat: 'Lẩu / Nướng', unit: 'Nồi', price: 295000, cost: 138000, stock: 20, minStock: 4, recipe: [{ kind: 'SEM', idx: 0, qty: 1.5 }, { idx: 0, qty: 0.4 }] },
      { name: 'Phở Bò Tái Nạm Đặc Biệt', cat: 'Món chính', unit: 'Tô', price: 65000, cost: 27000, stock: 45, minStock: 8, recipe: [{ idx: 0, qty: 0.12 }, { kind: 'SEM', idx: 1, qty: 0.4 }] },
      { name: 'Cơm Tấm Sườn Bì Chả', cat: 'Món chính', unit: 'Phần', price: 58000, cost: 24000, stock: 38, minStock: 6, recipe: [{ idx: 3, qty: 0.2 }, { idx: 5, qty: 1 }] },
      { name: 'Bò Nướng Ngói Sốt Tiêu Xanh', cat: 'Lẩu / Nướng', unit: 'Phần', price: 185000, cost: 86000, stock: 16, minStock: 4, recipe: [{ idx: 0, qty: 0.25 }, { kind: 'SEM', idx: 2, qty: 0.08 }] },
      { name: 'Gỏi Ngó Sen Tôm Thịt', cat: 'Khai vị & Món kèm', unit: 'Đĩa', price: 95000, cost: 38000, stock: 22, minStock: 5, recipe: [{ idx: 0, qty: 0.15 }, { idx: 2, qty: 0.2 }] },
      { name: 'Chả Giò Hải Sản Giòn Rụm', cat: 'Khai vị & Món kèm', unit: 'Đĩa', price: 75000, cost: 29000, stock: 3, minStock: 5 },
      { name: 'Bún Chả Hà Nội Truyền Thống', cat: 'Món chính', unit: 'Phần', price: 62000, cost: 25000, stock: 28, minStock: 6, recipe: [{ idx: 2, qty: 0.2 }] },
      { name: 'Bia Tiger Bạc (Lon 330ml)', cat: 'Đồ uống', unit: 'Lon', price: 24000, cost: 15500, stock: 120, minStock: 24 },
      { name: 'Trà Đá Chanh Đường (Bình 1L)', cat: 'Đồ uống', unit: 'Bình', price: 30000, cost: 8000, stock: 40, minStock: 8 },
      { name: 'Nước Ngọt Coca Cola Lon', cat: 'Đồ uống', unit: 'Lon', price: 18000, cost: 9200, stock: 4, minStock: 12 },
      { name: 'Combo Lẩu + 4 Bia + Khai vị', cat: 'Combo nhóm', unit: 'Phần', price: 420000, cost: 215000, stock: 15, minStock: 3, recipe: [{ kind: 'PRD', idx: 0, qty: 1 }, { kind: 'PRD', idx: 4, qty: 1 }] },
      { name: 'Lẩu Riêu Cua Bắp Bò (Nồi Lớn)', cat: 'Lẩu / Nướng', unit: 'Nồi', price: 315000, cost: 148000, stock: 16, minStock: 4, recipe: [{ idx: 0, qty: 0.45 }, { idx: 2, qty: 0.3 }] },
      { name: 'Sườn Nướng Mật Ong Than Hoa', cat: 'Lẩu / Nướng', unit: 'Phần', price: 195000, cost: 92000, stock: 18, minStock: 4, recipe: [{ idx: 0, qty: 0.3 }, { idx: 4, qty: 0.2 }, { kind: 'SEM', idx: 2, qty: 0.1 }] },
      { name: 'Cơm Chiên Hải Sản Dương Châu', cat: 'Món chính', unit: 'Đĩa', price: 85000, cost: 34000, stock: 30, minStock: 6, recipe: [{ idx: 3, qty: 0.25 }, { idx: 0, qty: 0.1 }] },
      { name: 'Mì Xào Bò Giòn Rau Cải', cat: 'Món chính', unit: 'Đĩa', price: 79000, cost: 31000, stock: 26, minStock: 5, recipe: [{ idx: 3, qty: 0.18 }, { idx: 2, qty: 0.15 }] },
      { name: 'Cá Kho Tộ Niêu Đất', cat: 'Món chính', unit: 'Niêu', price: 125000, cost: 52000, stock: 14, minStock: 4, recipe: [{ idx: 0, qty: 0.3 }, { idx: 1, qty: 0.08 }] },
      { name: 'Canh Chua Cá Lóc Nam Bộ', cat: 'Món chính', unit: 'Tô', price: 115000, cost: 46000, stock: 15, minStock: 4, recipe: [{ idx: 0, qty: 0.25 }, { idx: 2, qty: 0.2 }] },
      { name: 'Khoai Tây Chiên Bơ Tỏi', cat: 'Khai vị & Món kèm', unit: 'Đĩa', price: 55000, cost: 19000, stock: 34, minStock: 6 },
      { name: 'Salad Dầu Giấm Trứng Lòng Đào', cat: 'Khai vị & Món kèm', unit: 'Đĩa', price: 69000, cost: 24000, stock: 20, minStock: 5, recipe: [{ idx: 2, qty: 0.2 }] },
      { name: 'Trà Tắc Mật Ong (Ly L)', cat: 'Đồ uống', unit: 'Ly', price: 25000, cost: 7000, stock: 45, minStock: 10 },
      { name: 'Combo Gia Đình 4 Người (Nướng + Cơm + Canh)', cat: 'Combo nhóm', unit: 'Phần', price: 489000, cost: 230000, stock: 12, minStock: 3, recipe: [{ kind: 'PRD', idx: 3, qty: 1 }, { kind: 'PRD', idx: 13, qty: 1 }] },
    ],
    materials: [
      { name: 'Thịt Bò & Hải Sản Tươi (kg)', unit: 'kg', cost: 235000, stock: 18, minStock: 5 },
      { name: 'Gia Vị & Nước Sốt Lẩu Nướng (Lít)', unit: 'Lít', cost: 68000, stock: 14, minStock: 4 },
      { name: 'Rau Tươi & Bún Kèm (kg)', unit: 'kg', cost: 24000, stock: 25, minStock: 6 },
      { name: 'Gạo Thơm ST25 & Mì Trứng (kg)', unit: 'kg', cost: 34000, stock: 40, minStock: 10 },
      { name: 'Than Hoa & Gas Bếp Nướng (kg)', unit: 'kg', cost: 22000, stock: 4, minStock: 8 },
      { name: 'Hộp Mang Về & Đũa Muỗng (Bộ)', unit: 'Bộ', cost: 3500, stock: 180, minStock: 40 },
    ],
    semis: [
      { name: 'Nước Dùng Lẩu Thái Cô Đặc (Lít)', unit: 'Lít', cost: 34000, stock: 16, minStock: 4, recipe: [{ idx: 1, qty: 0.25 }] },
      { name: 'Nước Lèo Xương Hầm 12h (Lít)', unit: 'Lít', cost: 28000, stock: 20, minStock: 5, recipe: [{ idx: 0, qty: 0.1 }] },
      { name: 'Sốt Ướp Thịt Nướng Độc Quyền (Lít)', unit: 'Lít', cost: 72000, stock: 10, minStock: 3, recipe: [{ idx: 1, qty: 0.35 }] },
    ],
    bookings: [
      'Đặt bàn 8 người khu sân vườn lúc 19h00',
      'Đặt trước phòng VIP liên hoan công ty 12 khách',
      'Đặt 2 nồi lẩu Thái giao tận nhà lúc 18h30',
      'Đặt bàn gia đình sinh nhật bé 6 người',
      'Đặt tiệc tất niên nhóm 20 khách khu tầng 2',
    ],
  },
  central_kitchen: {
    catIdx: 2,
    defaultChannel: 'Tại tiệm (POS)',
    channels: ['Tại tiệm (POS)', 'Đặt bánh theo lịch', 'Giao chi nhánh', 'Khách sỉ / Doanh nghiệp'],
    area: 'Xưởng bánh & Bếp trung tâm',
    suppliers: ['NPP Bột Mì & Bơ Pháp Anchor', 'Kho Kem Tươi & Phô Mai', 'NCC Hộp Bánh Cao Cấp'],
    staff: [
      { id: 'EMP-200001', name: 'Phạm Thùy Linh', role: 'Thợ làm bánh chính', payPerShift: 280000, otRate: 50000, allowance: 600000 },
      { id: 'EMP-200002', name: 'Đỗ Quang Minh', role: 'Phụ bếp & Đóng gói mẻ', payPerShift: 200000, otRate: 40000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Nguyễn Ngọc Ánh', role: 'Thu ngân & Giao chi nhánh', payPerShift: 195000, otRate: 35000, allowance: 450000, loginEnabled: false },
    ],
    products: [
      { name: 'Bánh Kem Bắp Phô Mai Size 20cm', cat: 'Bánh kem & Bánh ngọt', unit: 'Ổ', price: 320000, cost: 135000, stock: 8, minStock: 3, recipe: [{ kind: 'SEM', idx: 0, qty: 1 }, { idx: 1, qty: 0.4 }] },
      { name: 'Bánh Sinh Nhật Mousse Chanh Dây', cat: 'Bánh kem & Bánh ngọt', unit: 'Ổ', price: 350000, cost: 148000, stock: 6, minStock: 2, recipe: [{ kind: 'SEM', idx: 0, qty: 1 }, { idx: 1, qty: 0.35 }] },
      { name: 'Bánh Bông Lan Trứng Muối (Hộp)', cat: 'Bánh kem & Bánh ngọt', unit: 'Hộp', price: 95000, cost: 42000, stock: 18, minStock: 5, recipe: [{ idx: 0, qty: 0.25 }, { idx: 2, qty: 1 }] },
      { name: 'Bánh Mì Hoa Cúc Bơ Pháp', cat: 'Bánh mì & Đồ sáng', unit: 'Ổ', price: 68000, cost: 29000, stock: 22, minStock: 6, lots: buildSeedLots(2, 4, 29000, [{ lotCode: 'ME-HC01', daysOffset: 3, qty: 6 }, { lotCode: 'ME-HC02', daysOffset: 7, qty: 16 }]) },
      { name: 'Bánh Croissant Ngàn Lớp (Hộp 4)', cat: 'Bánh mì & Đồ sáng', unit: 'Hộp', price: 110000, cost: 48000, stock: 3, minStock: 5 },
      { name: 'Suất Eat Clean Ức Gà Sốt Mè', cat: 'Suất ăn / Set quà', unit: 'Suất', price: 59000, cost: 26000, stock: 24, minStock: 6 },
      { name: 'Hộp Bánh Quy Bơ Hạnh Nhân 300g', cat: 'Suất ăn / Set quà', unit: 'Hộp', price: 145000, cost: 64000, stock: 14, minStock: 4 },
      { name: 'Bánh Mì Que Pate Hải Phòng (Set 5)', cat: 'Bánh mì & Đồ sáng', unit: 'Set', price: 45000, cost: 19000, stock: 30, minStock: 8 },
      { name: 'Set Teabreak Văn Phòng 10 Phần', cat: 'Suất ăn / Set quà', unit: 'Set', price: 390000, cost: 175000, stock: 10, minStock: 3, recipe: [{ kind: 'PRD', idx: 2, qty: 2 }, { kind: 'PRD', idx: 4, qty: 2 }] },
      { name: 'Bánh Flan Caramen Hộp 6 Cái', cat: 'Bánh kem & Bánh ngọt', unit: 'Hộp', price: 54000, cost: 22000, stock: 4, minStock: 6, lots: buildSeedLots(2, 10, 22000, [{ lotCode: 'ME-FL01', daysOffset: 2, qty: 4 }]) },
      { name: 'Xuất Mẻ Bánh Mì Tươi Chi Nhánh (20 Ổ)', cat: 'Mẻ bán thành phẩm', unit: 'Mẻ', price: 180000, cost: 92000, stock: 12, minStock: 3 },
    ],
    materials: [
      { name: 'Bột Mì Số 13 Cao Cấp (kg)', unit: 'kg', cost: 28000, stock: 45, minStock: 10 },
      { name: 'Kem Tươi Whipping & Bơ Anchor (Lít)', unit: 'Lít', cost: 125000, stock: 16, minStock: 4 },
      { name: 'Hộp Carton Đựng Bánh + Nơ (Bộ)', unit: 'Bộ', cost: 9500, stock: 80, minStock: 20 },
    ],
    semis: [
      { name: 'Cốt Bông Lan Nướng Sẵn 20cm', unit: 'Cái', cost: 42000, stock: 15, minStock: 4, recipe: [{ idx: 0, qty: 0.35 }] },
      { name: 'Nhân Kem Phô Mai Đánh Sẵn (kg)', unit: 'kg', cost: 110000, stock: 8, minStock: 2, recipe: [{ idx: 1, qty: 0.7 }] },
    ],
    bookings: [
      'Đặt bánh kem sinh nhật 20cm viết tên Bé Mây',
      'Đặt 2 set Teabreak họp sáng thứ Sáu',
      'Lịch xuất 3 mẻ bánh mì tươi cho chi nhánh Q.3',
      'Đặt trước 15 hộp bông lan trứng muối tặng đối tác',
    ],
  },
  grocery: {
    catIdx: 3,
    defaultChannel: 'Tại quầy (POS)',
    channels: ['Tại quầy (POS)', 'Giao tận nhà (Zalo)', 'Khách sỉ / Tạp hóa con'],
    area: 'Quầy tính tiền tạp hóa',
    suppliers: ['NPP Minh Phát FMCG', 'Đại Lý Nước Giải Khát An Tâm', 'Kho Gạo & Gia Vị Miền Tây'],
    staff: [
      { id: 'EMP-200001', name: 'Phạm Thị Hoa', role: 'Thu ngân', payPerShift: 185000, otRate: 35000, allowance: 350000 },
      { id: 'EMP-200002', name: 'Nguyễn Văn Tùng', role: 'Sắp hàng & Giao lẻ', payPerShift: 195000, otRate: 38000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Lê Thị Mai', role: 'Kiểm kho & Hạn dùng', payPerShift: 175000, otRate: 35000, allowance: 300000, loginEnabled: false },
    ],
    products: [
      { name: 'Gạo ST25 Túi 5kg', cat: 'Đồ khô & Gia vị', unit: 'Túi', price: 165000, cost: 135000, stock: 30, minStock: 6 },
      { name: 'Nước Suối Aquafina (Thùng 24)', cat: 'Nước giải khát', unit: 'Thùng', price: 115000, cost: 92000, stock: 22, minStock: 5 },
      { name: 'Mì Hảo Hảo Tôm Chua Cay (Thùng)', cat: 'Đồ khô & Gia vị', unit: 'Thùng', price: 128000, cost: 108000, stock: 16, minStock: 4, lots: buildSeedLots(3, 3, 108000, [{ lotCode: 'LO-MH01', daysOffset: 20, qty: 4 }, { lotCode: 'LO-MH02', daysOffset: 150, qty: 12 }]) },
      { name: 'Dầu Ăn Neptune Light 1L', cat: 'Đồ khô & Gia vị', unit: 'Chai', price: 58000, cost: 47000, stock: 4, minStock: 6, lots: buildSeedLots(3, 4, 47000, [{ lotCode: 'LO-DA01', daysOffset: 240, qty: 4 }]) },
      { name: 'Nước Giặt OMO Matic 3.6kg', cat: 'Hóa mỹ phẩm', unit: 'Túi', price: 195000, cost: 162000, stock: 12, minStock: 3 },
      { name: 'Sữa Tươi Vinamilk Ít Đường (Lốc)', cat: 'Nước giải khát', unit: 'Lốc', price: 32000, cost: 26000, stock: 35, minStock: 8, lots: buildSeedLots(3, 6, 26000, [{ lotCode: 'LO-ST01', daysOffset: 12, qty: 9 }, { lotCode: 'LO-ST02', daysOffset: 110, qty: 26 }]) },
      { name: 'Nước Mắm Nam Ngư Đệ Nhị 900ml', cat: 'Đồ khô & Gia vị', unit: 'Chai', price: 42000, cost: 34000, stock: 28, minStock: 6 },
      { name: 'Bánh Quy Bơ Danisa Hộp 454g', cat: 'Bánh kẹo', unit: 'Hộp', price: 145000, cost: 118000, stock: 14, minStock: 4 },
      { name: 'Nước Rửa Chén Sunlight Chanh 3.6kg', cat: 'Hóa mỹ phẩm', unit: 'Can', price: 105000, cost: 86000, stock: 3, minStock: 5 },
      { name: 'Bia Saigon Lager (Thùng 24 Lon)', cat: 'Nước giải khát', unit: 'Thùng', price: 275000, cost: 242000, stock: 18, minStock: 4 },
      { name: 'Giỏ Quà Gia Đình (Gạo + Dầu + Bánh)', cat: 'Bánh kẹo', unit: 'Giỏ', price: 420000, cost: 345000, stock: 8, minStock: 2, recipe: [{ idx: 1, qty: 1 }, { kind: 'PRD', idx: 0, qty: 1 }, { kind: 'PRD', idx: 3, qty: 1 }, { kind: 'PRD', idx: 7, qty: 1 }] },
    ],
    materials: [
      { name: 'Túi Nilon Xốp 5kg (kg)', unit: 'kg', cost: 38000, stock: 15, minStock: 4 },
      { name: 'Giỏ Quà Tết Rỗng + Nơ Ruy Băng', unit: 'Cái', cost: 45000, stock: 25, minStock: 5 },
      { name: 'Băng Keo Đóng Thùng (Cuộn)', unit: 'Cuộn', cost: 14000, stock: 30, minStock: 6 },
    ],
    semis: [
      { name: 'Combo Gia Vị Bếp Đóng Sẵn', unit: 'Túi', cost: 72000, stock: 10, minStock: 3, recipe: [{ idx: 0, qty: 0.1 }] },
      { name: 'Lốc 6 Chai Nước Suối Chia Lẻ', unit: 'Lốc', cost: 23000, stock: 16, minStock: 4, recipe: [{ idx: 0, qty: 0.05 }] },
    ],
    bookings: [
      'Đặt trước 5 giỏ quà biếu cuối tuần',
      'Khách dặn giao 4 thùng nước suối & 2 túi gạo ST25',
      'Đơn đặt hàng định kỳ quán cơm kế bên',
      'Khách hẹn chiều ghé lấy 3 thùng bia Tiger',
    ],
  },
  seafood_fresh: {
    catIdx: 4,
    defaultChannel: 'Tại vựa / Sạp (POS)',
    channels: ['Tại vựa / Sạp (POS)', 'Giao sỉ Nhà hàng', 'Zalo / FB đặt hàng', 'Giao hỏa tốc nội thành'],
    area: 'Khu cân ký & Hồ hải sản',
    suppliers: ['Vựa Đánh Bắt Cần Giờ', 'Tàu Cá Phan Thiết', 'Hợp Tác Xã Nông Sản Đà Lạt'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Văn Tám', role: 'Chủ vựa & Cân ký', payPerShift: 260000, otRate: 50000, allowance: 600000 },
      { id: 'EMP-200002', name: 'Trần Thị Út', role: 'Thu ngân & Sơ chế', payPerShift: 210000, otRate: 40000, allowance: 450000 },
      { id: 'EMP-200003', name: 'Huỳnh Tấn Tài', role: 'Giao sỉ thùng đá', payPerShift: 220000, otRate: 45000, allowance: 500000, loginEnabled: false },
    ],
    products: [
      { name: 'Tôm Sú Sống Size 20 Con/kg', cat: 'Hải sản tươi sống', unit: 'kg', price: 380000, cost: 295000, stock: 24, minStock: 5, recipe: [{ idx: 0, qty: 0.5 }, { idx: 1, qty: 1 }] },
      { name: 'Cua Gạch Cà Mau Dây Nhẹ', cat: 'Hải sản tươi sống', unit: 'kg', price: 540000, cost: 430000, stock: 14, minStock: 4 },
      { name: 'Mực Ống Tươi Câu Đêm', cat: 'Hải sản tươi sống', unit: 'kg', price: 290000, cost: 220000, stock: 18, minStock: 5 },
      { name: 'Cá Hồi Na Uy Phi Lê Tươi', cat: 'Hải sản tươi sống', unit: 'kg', price: 560000, cost: 455000, stock: 4, minStock: 5, lots: buildSeedLots(4, 4, 455000, [{ lotCode: 'LO-CH01', daysOffset: 4, qty: 4 }]) },
      { name: 'Cá Thu Phấn Cắt Khúc', cat: 'Hải sản tươi sống', unit: 'kg', price: 240000, cost: 180000, stock: 20, minStock: 5 },
      { name: 'Mực Khô Câu Loại 1 (500g)', cat: 'Hải sản khô & Đặc sản', unit: 'Túi', price: 620000, cost: 490000, stock: 12, minStock: 3, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Nước Mắm Nhĩ Truyền Thống 500ml', cat: 'Hải sản khô & Đặc sản', unit: 'Chai', price: 115000, cost: 78000, stock: 36, minStock: 8 },
      { name: 'Thịt Ba Rọi Heo Sạch (Khay 500g)', cat: 'Thịt tươi & Gia cầm', unit: 'Khay', price: 92000, cost: 71000, stock: 25, minStock: 6, lots: buildSeedLots(4, 8, 71000, [{ lotCode: 'LO-TH01', daysOffset: 5, qty: 10 }, { lotCode: 'LO-TH02', daysOffset: 14, qty: 15 }]) },
      { name: 'Nho Mẫu Đơn Hàn Quốc (Hộp)', cat: 'Rau củ & Trái cây', unit: 'Hộp', price: 260000, cost: 195000, stock: 3, minStock: 5, lots: buildSeedLots(4, 9, 195000, [{ lotCode: 'LO-NH01', daysOffset: 9, qty: 3 }]) },
      { name: 'Rau Củ Tươi Lẩu Đà Lạt (Combo 1kg)', cat: 'Rau củ & Trái cây', unit: 'Túi', price: 65000, cost: 42000, stock: 30, minStock: 8 },
      { name: 'Khay Hải Sản Lẩu Tôm Mực Nghêu 1.5kg', cat: 'Đóng khay / Combo lẩu', unit: 'Khay', price: 360000, cost: 255000, stock: 10, minStock: 3, recipe: [{ kind: 'SEM', idx: 0, qty: 1 }, { idx: 0, qty: 0.4 }] },
    ],
    materials: [
      { name: 'Đá Cây & Đá Vảy Bảo Quản (kg)', unit: 'kg', cost: 2500, stock: 200, minStock: 40 },
      { name: 'Thùng Xốp 20kg Đóng Hàng Lạnh', unit: 'Cái', cost: 32000, stock: 28, minStock: 8 },
      { name: 'Túi Hút Chân Không PA (Xấp 50)', unit: 'Xấp', cost: 48000, stock: 18, minStock: 4 },
    ],
    semis: [
      { name: 'Set Tôm Mực Làm Sạch Sẵn (kg)', unit: 'kg', cost: 265000, stock: 8, minStock: 2, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Cá Thu Ướp Đá Đóng Khay 500g', unit: 'Khay', cost: 98000, stock: 12, minStock: 3, recipe: [{ idx: 2, qty: 1 }] },
    ],
    bookings: [
      'Nhà hàng Biển Đông đặt 10kg tôm sú sống sáng mai',
      'Khách đặt 2 giỏ trái cây nhập khẩu biếu tặng',
      'Đơn đặt 5 khay lẩu hải sản giao 17h30',
      'Chủ quán ốc hẹn lấy 8kg mực ống lúc 15h',
    ],
  },
  retail_general: {
    catIdx: 5,
    defaultChannel: 'Shopee',
    channels: ['Tại kho (POS)', 'Shopee', 'TikTok Shop', 'Zalo / FB', 'Khách sỉ / Đại lý'],
    area: 'Kho đóng hàng & Livestream',
    suppliers: ['Xưởng Kẽm Nhung Tổng Kho', 'NCC Bao Bì An Phát', 'Kho Gia Dụng Sỉ Q.5'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Ngọc Trâm', role: 'Trực Live & Chốt đơn', payPerShift: 240000, otRate: 45000, allowance: 600000 },
      { id: 'EMP-200002', name: 'Phạm Hoàng Nam', role: 'Quản lý Kho & Đối soát COD', payPerShift: 260000, otRate: 50000, allowance: 700000, accessRole: 'manager' },
      { id: 'EMP-200003', name: 'Lê Văn Tùng', role: 'Đóng gói & Bàn giao ĐVVC', payPerShift: 190000, otRate: 35000, allowance: 400000, loginEnabled: false },
    ],
    products: [
      { name: 'Bó Kẽm Nhung Loại 1 (100 Cây Pastel)', cat: 'Hàng theo trend', unit: 'Bó', price: 25000, cost: 13000, stock: 120, minStock: 20 },
      { name: 'Set Làm Hoa Tulip Kẽm Nhung (Đủ Phụ Kiện)', cat: 'Combo Set quà tặng', unit: 'Bộ', price: 69000, cost: 34000, stock: 45, minStock: 10, recipe: [{ idx: 0, qty: 0.4 }, { idx: 1, qty: 1 }, { idx: 2, qty: 1 }] },
      { name: 'Set Hoa Hướng Dương Kẽm Nhung 5 Bông', cat: 'Combo Set quà tặng', unit: 'Bộ', price: 115000, cost: 56000, stock: 28, minStock: 6, recipe: [{ idx: 0, qty: 0.8 }, { idx: 1, qty: 1 }] },
      { name: 'Set Hoa Linh Lan Chuông Đèn LED', cat: 'Combo Set quà tặng', unit: 'Bộ', price: 89000, cost: 43000, stock: 34, minStock: 8, recipe: [{ kind: 'SEM', idx: 0, qty: 1 }, { idx: 2, qty: 1 }] },
      { name: 'Bình Giữ Nhiệt Inox 304 900ml', cat: 'Đồ gia dụng & Bếp', unit: 'Cái', price: 149000, cost: 82000, stock: 26, minStock: 6 },
      { name: 'Nồi Chiên Không Dầu Mini 3.5L', cat: 'Đồ gia dụng & Bếp', unit: 'Cái', price: 690000, cost: 465000, stock: 4, minStock: 5 },
      { name: 'Súng Bắn Keo Nến Mini + 10 Cây Keo', cat: 'Phụ kiện tiện ích', unit: 'Bộ', price: 45000, cost: 22000, stock: 36, minStock: 8 },
      { name: 'Giấy Gói Hoa Chống Thấm (Xấp 20 Tờ)', cat: 'Bao bì & Vật tư', unit: 'Xấp', price: 38000, cost: 19000, stock: 64, minStock: 10 },
      { name: 'Ruy Băng Lụa Gói Hoa (Cuộn 22m)', cat: 'Bao bì & Vật tư', unit: 'Cuộn', price: 22000, cost: 9500, stock: 3, minStock: 8 },
      { name: 'Thùng Sỉ 10 Bó Kẽm Nhung Mix Màu', cat: 'Hàng theo trend', unit: 'Thùng', price: 185000, cost: 125000, stock: 18, minStock: 4 },
      { name: 'Túi Kính Đựng Hoa + Thiệp Chúc Mừng (10 Cái)', cat: 'Bao bì & Vật tư', unit: 'Túi', price: 29000, cost: 13500, stock: 42, minStock: 10 },
    ],
    materials: [
      { name: 'Kẽm Nhung Thô Nhập Xưởng (Bó 100 cây)', unit: 'Bó', cost: 12500, stock: 200, minStock: 30 },
      { name: 'Cành Kẽm Xanh + Băng Keo Sáp (Bộ)', unit: 'Bộ', cost: 4500, stock: 150, minStock: 25 },
      { name: 'Hộp Carton Đóng Hàng 30x20x10cm', unit: 'Cái', cost: 3200, stock: 180, minStock: 30 },
    ],
    semis: [
      { name: 'Phôi Cành Hoa Tulip Cuốn Sẵn (10 Cành)', unit: 'Bộ', cost: 21000, stock: 25, minStock: 5, recipe: [{ idx: 0, qty: 0.3 }, { idx: 1, qty: 1 }] },
      { name: 'Combo Thiệp + Ruy Băng Cắt Sẵn (10 Bộ)', unit: 'Bộ', cost: 11000, stock: 30, minStock: 6, recipe: [{ idx: 2, qty: 1 }] },
    ],
    bookings: [
      'Đặt trước 10 Set Hoa Tulip + Túi kính (Nhận tại kho)',
      'Hẹn xem mẫu Kẽm nhung ánh kim & Chốt đơn sỉ',
      'Đặt gia công 25 bó hoa tốt nghiệp giao thứ Bảy',
      'CTV hẹn lấy 3 thùng gia dụng phiên live tối',
    ],
  },
  fashion: {
    catIdx: 6,
    defaultChannel: 'Tại cửa hàng (POS)',
    channels: ['Tại cửa hàng (POS)', 'Shopee', 'TikTok Shop', 'Zalo / FB', 'Khách sỉ'],
    area: 'Quầy thu ngân thời trang',
    suppliers: ['Xưởng May An Đông', 'Kho Vải & Phụ Liệu Tân Bình', 'NCC Bao Bì Thời Trang'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Thảo Vy', role: 'Tư vấn bán hàng', payPerShift: 185000, otRate: 35000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Trần Minh Anh', role: 'Thu ngân & Đóng đơn', payPerShift: 195000, otRate: 40000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Lê Bảo Ngọc', role: 'Kiểm kho & Trưng bày', payPerShift: 175000, otRate: 35000, allowance: 350000, loginEnabled: false },
    ],
    products: [
      { name: 'Áo Sơ Mi Linen Trắng (Size M)', cat: 'Áo', unit: 'Cái', price: 320000, cost: 165000, stock: 18, minStock: 5, recipe: [{ idx: 0, qty: 1.5 }, { idx: 1, qty: 1 }], variants: buildSeedVariants(6, 1, 320000, 165000, 'SM-LN', ['S', 'M', 'L'], ['Trắng', 'Be'], [2, 3, 4, 3, 4, 2]) },
      { name: 'Chân Váy Midi Xếp Ly Đen', cat: 'Quần / Váy', unit: 'Cái', price: 380000, cost: 195000, stock: 14, minStock: 4 },
      { name: 'Quần Jean Ống Suông Classic', cat: 'Quần / Váy', unit: 'Cái', price: 450000, cost: 240000, stock: 12, minStock: 4, variants: buildSeedVariants(6, 3, 450000, 240000, 'QJ-CL', ['28', '29', '30'], ['Xanh Nhạt', 'Xanh Đậm'], [2, 2, 3, 2, 1, 2]) },
      { name: 'Áo Blazer 2 Lớp Be Nhạt', cat: 'Áo', unit: 'Cái', price: 620000, cost: 340000, stock: 9, minStock: 3 },
      { name: 'Đầm Linen Cổ Vuông Kem (S/M)', cat: 'Quần / Váy', unit: 'Cái', price: 490000, cost: 210000, stock: 10, minStock: 4, recipe: [{ idx: 0, qty: 2 }, { idx: 1, qty: 1 }] },
      { name: 'Túi Tote Canvas Cao Cấp', cat: 'Phụ kiện', unit: 'Cái', price: 185000, cost: 90000, stock: 4, minStock: 6 },
      { name: 'Áo Thun Boxy Cotton 280gsm', cat: 'Áo', unit: 'Cái', price: 240000, cost: 115000, stock: 25, minStock: 6, variants: buildSeedVariants(6, 7, 240000, 115000, 'AT-BX', ['M', 'L', 'XL'], ['Đen', 'Trắng'], [4, 5, 5, 5, 3, 3]) },
      { name: 'Giày Sneaker Da Trắng Cổ Thấp', cat: 'Giày dép', unit: 'Đôi', price: 590000, cost: 330000, stock: 3, minStock: 5 },
      { name: 'Thắt Lưng Da Bò Khóa Tự Động', cat: 'Phụ kiện', unit: 'Cái', price: 260000, cost: 125000, stock: 16, minStock: 4 },
      { name: 'Áo Polo Pique Cotton Nam', cat: 'Áo', unit: 'Cái', price: 290000, cost: 145000, stock: 20, minStock: 5 },
      { name: 'Set Công Sở (Áo Linen + Chân Váy + Hộp)', cat: 'Set / Combo', unit: 'Bộ', price: 680000, cost: 378000, stock: 8, minStock: 2, recipe: [{ kind: 'PRD', idx: 0, qty: 1 }, { kind: 'PRD', idx: 1, qty: 1 }, { idx: 2, qty: 1 }] },
    ],
    materials: [
      { name: 'Vải Linen Tưng Cao Cấp (Mét)', unit: 'Mét', cost: 85000, stock: 45, minStock: 10 },
      { name: 'Cúc Ngọc Trai & Nhãn Dệt (Bộ)', unit: 'Bộ', cost: 12000, stock: 120, minStock: 20 },
      { name: 'Hộp Quà Cứng & Túi Giấy Shop', unit: 'Bộ', cost: 18000, stock: 60, minStock: 12 },
    ],
    semis: [
      { name: 'Phôi Áo Sơ Mi Cắt Rập Sẵn (Size M)', unit: 'Cái', cost: 115000, stock: 10, minStock: 3, recipe: [{ idx: 0, qty: 1.4 }] },
      { name: 'Phôi Chân Váy Đã Ủi Ly', unit: 'Cái', cost: 130000, stock: 8, minStock: 3, recipe: [{ idx: 0, qty: 1.6 }] },
    ],
    bookings: [
      'Khách hẹn thử 3 mẫu đầm tiệc tối nay 18h',
      'Đặt giữ size M Set Công Sở + gói hộp quà',
      'Hẹn lấy đồ sửa lai quần vào chiều mai',
      'Khách sỉ hẹn xem bảng vải Linen BST mới',
    ],
  },
  beauty_cosmetics: {
    catIdx: 7,
    defaultChannel: 'Tại cửa hàng (POS)',
    channels: ['Tại cửa hàng (POS)', 'Shopee', 'TikTok Shop', 'Zalo / FB', 'Khách sỉ / CTV'],
    area: 'Quầy tư vấn mỹ phẩm',
    suppliers: ['NPP Mỹ Phẩm Dermacare', 'Công Ty Nhập Khẩu K-Beauty', 'Kho Phụ Liệu Chiết & Hộp Quà'],
    staff: [
      { id: 'EMP-200001', name: 'Lê Ngọc Quỳnh', role: 'Tư vấn da & Bán hàng', payPerShift: 210000, otRate: 40000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Nguyễn Minh Thư', role: 'Thu ngân & Đóng gói sàn', payPerShift: 195000, otRate: 35000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Trần Gia Hân', role: 'Kiểm lô HSD & Kho', payPerShift: 180000, otRate: 35000, allowance: 350000, loginEnabled: false },
    ],
    products: [
      { name: 'Serum Vitamin C 30ml Sáng Da', cat: 'Chăm sóc da (Skincare)', unit: 'Chai', price: 420000, cost: 235000, stock: 22, minStock: 5, lots: buildSeedLots(7, 1, 235000, [{ lotCode: 'LO-VTC01', daysOffset: 24, qty: 6 }, { lotCode: 'LO-VTC02', daysOffset: 320, qty: 16 }]) },
      { name: 'Kem Chống Nắng Phổ Rộng 50ml', cat: 'Chăm sóc da (Skincare)', unit: 'Tuýp', price: 380000, cost: 210000, stock: 30, minStock: 6, lots: buildSeedLots(7, 2, 210000, [{ lotCode: 'LO-KCN01', daysOffset: 280, qty: 30 }]) },
      { name: 'Sữa Rửa Mặt Dịu Nhẹ pH 5.5 150ml', cat: 'Chăm sóc da (Skincare)', unit: 'Chai', price: 245000, cost: 135000, stock: 28, minStock: 6 },
      { name: 'Son Kem Lì Nhung Mịn Tone Đỏ Đất', cat: 'Trang điểm (Makeup)', unit: 'Thỏi', price: 265000, cost: 145000, stock: 4, minStock: 6, lots: buildSeedLots(7, 4, 145000, [{ lotCode: 'LO-SON01', daysOffset: -5, qty: 1 }, { lotCode: 'LO-SON02', daysOffset: 210, qty: 3 }]) },
      { name: 'Phấn Nước Cushion Che Phủ Kiềm Dầu', cat: 'Trang điểm (Makeup)', unit: 'Hộp', price: 450000, cost: 260000, stock: 16, minStock: 4 },
      { name: 'Nước Hoa Chiết 10ml Hương Hoa Cỏ', cat: 'Nước hoa', unit: 'Ống', price: 290000, cost: 140000, stock: 20, minStock: 5, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 0.1 }] },
      { name: 'Nước Hoa Fullbox 50ml EDP', cat: 'Nước hoa', unit: 'Chai', price: 1450000, cost: 920000, stock: 3, minStock: 4 },
      { name: 'Cặp Dầu Gội Xả Bưởi Phục Hồi 500ml', cat: 'Chăm sóc tóc & Body', unit: 'Bộ', price: 340000, cost: 195000, stock: 15, minStock: 4 },
      { name: 'Mặt Nạ Giấy B5 Cấp Ẩm (Hộp 10)', cat: 'Chăm sóc da (Skincare)', unit: 'Hộp', price: 190000, cost: 105000, stock: 24, minStock: 5 },
      { name: 'Tẩy Tế Bào Chết Cà Phê Đắk Lắk 200g', cat: 'Chăm sóc tóc & Body', unit: 'Hũ', price: 165000, cost: 88000, stock: 26, minStock: 5 },
      { name: 'Combo Skincare Sáng Mịn + Hộp Quà', cat: 'Combo / Quà tặng', unit: 'Set', price: 790000, cost: 465000, stock: 10, minStock: 2, recipe: [{ kind: 'PRD', idx: 0, qty: 1 }, { kind: 'PRD', idx: 1, qty: 1 }, { idx: 2, qty: 1 }] },
    ],
    materials: [
      { name: 'Ống Thủy Tinh Chiết Nước Hoa 10ml', unit: 'Ống', cost: 12000, stock: 80, minStock: 15 },
      { name: 'Tinh Dầu Nước Hoa Gốc Tester 100ml', unit: 'Chai', cost: 1150000, stock: 5, minStock: 2 },
      { name: 'Hộp Quà Mỹ Phẩm + Thiệp + Túi Giấy', unit: 'Bộ', cost: 20000, stock: 40, minStock: 10 },
    ],
    semis: [
      { name: 'Set Sample Dùng Thử 3 Món Đóng Sẵn', unit: 'Túi', cost: 35000, stock: 18, minStock: 5, recipe: [{ idx: 2, qty: 0.2 }] },
      { name: 'Bộ Chiết Nước Hoa Du Lịch 2 Ống', unit: 'Bộ', cost: 260000, stock: 10, minStock: 3, recipe: [{ idx: 0, qty: 2 }] },
    ],
    bookings: [
      'Khách hẹn soi da & tư vấn routine trị mụn lúc 15h',
      'CTV đặt trước 5 set quà tặng mỹ phẩm 20/10',
      'Hẹn test mùi nước hoa niche tại quầy chiều nay',
      'Đặt giữ kem chống nắng + serum (chiều ghé lấy)',
    ],
  },
  mom_baby: {
    catIdx: 8,
    defaultChannel: 'Tại cửa hàng (POS)',
    channels: ['Tại cửa hàng (POS)', 'Zalo / FB', 'Shopee', 'Giao tận nhà'],
    area: 'Quầy thu ngân Mẹ & Bé',
    suppliers: ['NPP Sữa Bỉm Toàn Quốc', 'Xưởng Đồ Sơ Sinh Sợi Tre', 'Kho Xe Đẩy & Đồ Dùng Bé'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Thị Thu Hiền', role: 'Tư vấn dinh dưỡng & Sơ sinh', payPerShift: 210000, otRate: 40000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Trần Bích Ngọc', role: 'Thu ngân & Tích điểm', payPerShift: 195000, otRate: 35000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Phạm Văn Long', role: 'Giao sữa bỉm tận nhà', payPerShift: 200000, otRate: 40000, allowance: 450000, loginEnabled: false },
    ],
    products: [
      { name: 'Sữa Bột Công Thức Số 1 (Lon 800g)', cat: 'Sữa bột & Dinh dưỡng', unit: 'Lon', price: 620000, cost: 515000, stock: 24, minStock: 6, lots: buildSeedLots(8, 1, 515000, [{ lotCode: 'LO-SB01', daysOffset: 21, qty: 6 }, { lotCode: 'LO-SB02', daysOffset: 270, qty: 18 }]) },
      { name: 'Bỉm Dán Sơ Sinh NB (Bịch 76 Miếng)', cat: 'Tã bỉm', unit: 'Bịch', price: 245000, cost: 198000, stock: 32, minStock: 8 },
      { name: 'Bỉm Quần Cao Cấp Size L (Bịch 54 Miếng)', cat: 'Tã bỉm', unit: 'Bịch', price: 285000, cost: 232000, stock: 4, minStock: 8 },
      { name: 'Set 5 Bộ Body Sợi Tre Sơ Sinh', cat: 'Quần áo sơ sinh', unit: 'Set', price: 390000, cost: 245000, stock: 16, minStock: 4 },
      { name: 'Bình Sữa PPSU Cổ Rộng 240ml', cat: 'Đồ dùng ăn dặm & Bình sữa', unit: 'Chiếc', price: 310000, cost: 195000, stock: 18, minStock: 5 },
      { name: 'Bột Ăn Dặm Hữu Cơ Vị Rau Củ', cat: 'Sữa bột & Dinh dưỡng', unit: 'Hộp', price: 115000, cost: 82000, stock: 26, minStock: 6, lots: buildSeedLots(8, 6, 82000, [{ lotCode: 'LO-BAD01', daysOffset: 160, qty: 26 }]) },
      { name: 'Xe Đẩy Gấp Gọn Du Lịch 2 Chiều', cat: 'Xe đẩy & Nôi cũi', unit: 'Chiếc', price: 1850000, cost: 1320000, stock: 3, minStock: 4 },
      { name: 'Máy Hút Sữa Điện Đôi Không Dây', cat: 'Đồ dùng ăn dặm & Bình sữa', unit: 'Chiếc', price: 1450000, cost: 980000, stock: 6, minStock: 2 },
      { name: 'Khăn Ướt Không Mùi Bé Yêu (Thùng 10)', cat: 'Tã bỉm', unit: 'Thùng', price: 220000, cost: 165000, stock: 14, minStock: 4 },
      { name: 'Gối Chống Trào Ngược Cao Su Non', cat: 'Quần áo sơ sinh', unit: 'Chiếc', price: 450000, cost: 280000, stock: 10, minStock: 3 },
      { name: 'Combo Giỏ Đi Sinh Tiết Kiệm (Tã + Body + Khăn)', cat: 'Combo Đi sinh', unit: 'Giỏ', price: 790000, cost: 525000, stock: 8, minStock: 2, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 1 }, { kind: 'PRD', idx: 1, qty: 1 }, { kind: 'PRD', idx: 3, qty: 1 }] },
    ],
    materials: [
      { name: 'Giỏ Mây & Túi Kính Gói Quà Đầy Tháng', unit: 'Cái', cost: 48000, stock: 20, minStock: 5 },
      { name: 'Khăn Sữa Xô Nhật 6 Lớp (Lốc 10)', unit: 'Lốc', cost: 34000, stock: 35, minStock: 8 },
      { name: 'Thùng Carton & Bọc Chống Sốc Giao Hàng', unit: 'Bộ', cost: 8000, stock: 50, minStock: 10 },
    ],
    semis: [
      { name: 'Bộ Đồ Sơ Sinh Cơ Bản Gấp Sẵn', unit: 'Bộ', cost: 220000, stock: 8, minStock: 2, recipe: [{ idx: 1, qty: 2 }] },
      { name: 'Set Khăn Sữa + Bao Tay Chân Sơ Sinh', unit: 'Set', cost: 55000, stock: 14, minStock: 4, recipe: [{ idx: 1, qty: 1 }] },
    ],
    bookings: [
      'Mẹ bầu hẹn tư vấn chọn trọn bộ giỏ đồ đi sinh',
      'Khách đặt giao gấp 2 lon sữa + 2 bịch bỉm size L',
      'Hẹn bảo hành máy hút sữa tại cửa hàng 14h',
      'Đặt gói quà đầy tháng bé gái giao sáng Chủ nhật',
    ],
  },
  pharmacy: {
    catIdx: 9,
    defaultChannel: 'Tại quầy thuốc (POS)',
    channels: ['Tại quầy thuốc (POS)', 'Tư vấn Zalo / Hotline', 'Giao tận nhà', 'Khách quen định kỳ'],
    area: 'Quầy bán thuốc GPP',
    suppliers: ['Công Ty Dược Phẩm Hậu Giang', 'NPP Dược & VTYT Miền Nam', 'Công Ty TPCN Quốc Tế'],
    staff: [
      { id: 'EMP-200001', name: 'DS. Nguyễn Thị Thanh', role: 'Dược sĩ phụ trách chuyên môn', payPerShift: 310000, otRate: 60000, allowance: 800000 },
      { id: 'EMP-200002', name: 'DS. Trần Văn Khoa', role: 'Dược sĩ bán thuốc', payPerShift: 260000, otRate: 50000, allowance: 600000 },
      { id: 'EMP-200003', name: 'Lê Kim Anh', role: 'Thu ngân & Kiểm hạn dùng', payPerShift: 195000, otRate: 35000, allowance: 400000, loginEnabled: false },
    ],
    products: [
      { name: 'Panadol Extra Hạ Sốt (Vỉ 12 Viên)', cat: 'Thuốc kê đơn & Không kê đơn', unit: 'Vỉ', price: 24000, cost: 16500, stock: 60, minStock: 12, lots: buildSeedLots(9, 1, 16500, [{ lotCode: 'LO-PN01A', daysOffset: 14, qty: 12 }, { lotCode: 'LO-PN01B', daysOffset: 365, qty: 48 }]) },
      { name: 'Vitamin C 500mg Tăng Đề Kháng (Hộp 100v)', cat: 'Vitamin & Khoáng chất', unit: 'Hộp', price: 135000, cost: 88000, stock: 24, minStock: 6, lots: buildSeedLots(9, 2, 88000, [{ lotCode: 'LO-VTC50', daysOffset: 260, qty: 24 }]) },
      { name: 'Dầu Cá Omega-3 Alaska (Lọ 100 Viên)', cat: 'Thực phẩm chức năng', unit: 'Lọ', price: 295000, cost: 195000, stock: 18, minStock: 5, lots: buildSeedLots(9, 3, 195000, [{ lotCode: 'LO-OMG01', daysOffset: 19, qty: 5 }, { lotCode: 'LO-OMG02', daysOffset: 310, qty: 13 }]) },
      { name: 'Men Vi Sinh Tiêu Hóa Enterogermina (Hộp 20)', cat: 'Thuốc kê đơn & Không kê đơn', unit: 'Hộp', price: 165000, cost: 124000, stock: 22, minStock: 6, lots: buildSeedLots(9, 4, 124000, [{ lotCode: 'LO-ENT01', daysOffset: -3, qty: 2 }, { lotCode: 'LO-ENT02', daysOffset: 220, qty: 20 }]) },
      { name: 'Máy Đo Huyết Áp Bắp Tay Tự Động', cat: 'Thiết bị y tế', unit: 'Chiếc', price: 980000, cost: 690000, stock: 3, minStock: 4 },
      { name: 'Nhiệt Kế Hồng Ngoại Đo Trán', cat: 'Thiết bị y tế', unit: 'Chiếc', price: 490000, cost: 330000, stock: 8, minStock: 3 },
      { name: 'Nước Muối Sinh Lý Nhỏ Mũi (Lốc 10)', cat: 'Chăm sóc mẹ & bé', unit: 'Lốc', price: 45000, cost: 28000, stock: 40, minStock: 10 },
      { name: 'Viên Ngậm Giảm Ho Thảo Dược (Hộp 24)', cat: 'Thuốc kê đơn & Không kê đơn', unit: 'Hộp', price: 58000, cost: 36000, stock: 4, minStock: 8 },
      { name: 'Sữa Rửa Vết Thương Povidine 90ml', cat: 'Vật tư tiêu hao', unit: 'Chai', price: 32000, cost: 19000, stock: 30, minStock: 8 },
      { name: 'Viên Uống Bổ Xương Khớp Glucosamine (Lọ)', cat: 'Thực phẩm chức năng', unit: 'Lọ', price: 460000, cost: 315000, stock: 14, minStock: 4 },
      { name: 'Bộ Sơ Cứu Gia Đình (Bông + Băng + Sát Khuẩn)', cat: 'Liều dùng / Combo chăm sóc', unit: 'Bộ', price: 115000, cost: 62000, stock: 12, minStock: 3, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 1 }, { kind: 'PRD', idx: 8, qty: 1 }] },
    ],
    materials: [
      { name: 'Băng Keo Y Tế & Gạc Vô Trùng (Hộp)', unit: 'Hộp', cost: 22000, stock: 30, minStock: 8 },
      { name: 'Túi Zip Chia Liều Thuốc + Nhãn Dán', unit: 'Xấp', cost: 18000, stock: 45, minStock: 10 },
      { name: 'Cồn 70 Độ Sát Khuẩn 500ml', unit: 'Chai', cost: 24000, stock: 25, minStock: 6 },
    ],
    semis: [
      { name: 'Túi Thuốc Cảm Cúm Cơ Bản (Cắt 3 Ngày)', unit: 'Túi', cost: 28000, stock: 16, minStock: 4, recipe: [{ idx: 1, qty: 0.2 }] },
      { name: 'Bộ Kit Thay Băng Tại Nhà', unit: 'Bộ', cost: 31000, stock: 12, minStock: 3, recipe: [{ idx: 0, qty: 1 }, { idx: 2, qty: 0.2 }] },
    ],
    bookings: [
      'Bác Ba hẹn ghé đo huyết áp & lấy thuốc định kỳ tháng',
      'Khách đặt cắt liều bổ phổi giao tận nhà',
      'Hẹn tư vấn sử dụng máy đo đường huyết mới mua',
      'Khách đặt giữ 2 hộp Glucosamine chiều qua lấy',
    ],
  },
  medical_clinic: {
    catIdx: 10,
    defaultChannel: 'Tại phòng khám',
    channels: ['Tại phòng khám', 'Đặt lịch Zalo / Hotline', 'Facebook / Fanpage', 'Giới thiệu'],
    area: 'Quầy tiếp nhận phòng khám',
    suppliers: ['NPP Vật Tư Nha Khoa & Y Tế', 'Công Ty Dược Phẩm TW2', 'Labo Răng Sứ Sài Gòn'],
    staff: [
      { id: 'EMP-200001', name: 'BS. Nguyễn Hoàng Minh', role: 'Bác sĩ điều trị chính', payPerShift: 550000, otRate: 120000, allowance: 1200000 },
      { id: 'EMP-200002', name: 'ĐD. Lê Thị Kim Ngân', role: 'Điều dưỡng phụ tá', payPerShift: 240000, otRate: 45000, allowance: 500000 },
      { id: 'EMP-200003', name: 'Phạm Thu Trang', role: 'Lễ tân & Thu ngân', payPerShift: 210000, otRate: 40000, allowance: 450000, loginEnabled: false },
    ],
    products: [
      { name: 'Khám Tổng Quát & Tư Vấn Bác Sĩ', cat: 'Khám & Tư vấn', unit: 'Lượt', price: 200000, cost: 40000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 1 }] },
      { name: 'Cạo Vôi Răng & Đánh Bóng Siêu Âm', cat: 'Thủ thuật / Điều trị', unit: 'Lượt', price: 350000, cost: 75000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 1 }] },
      { name: 'Trám Răng Thẩm Mỹ Composite', cat: 'Thủ thuật / Điều trị', unit: 'Răng', price: 450000, cost: 110000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 2 }] },
      { name: 'Tẩy Trắng Răng Laser Tại Phòng Khám', cat: 'Gói liệu trình', unit: 'Gói', price: 1800000, cost: 420000, stock: 50, minStock: 5 },
      { name: 'Siêu Âm Tổng Quát Ổ Bụng', cat: 'Khám & Tư vấn', unit: 'Lượt', price: 300000, cost: 65000, stock: 99, minStock: 5 },
      { name: 'Xét Nghiệm Máu Sinh Hóa Cơ Bản', cat: 'Thủ thuật / Điều trị', unit: 'Gói', price: 420000, cost: 155000, stock: 99, minStock: 5 },
      { name: 'Tiêm Phòng Vaccine Cho Thú Cưng (7 Bệnh)', cat: 'Thủ thuật / Điều trị', unit: 'Mũi', price: 320000, cost: 145000, stock: 18, minStock: 5 },
      { name: 'Dung Dịch Súc Miệng Chuyên Dụng 250ml', cat: 'Thuốc & Dược phẩm', unit: 'Chai', price: 120000, cost: 68000, stock: 4, minStock: 6 },
      { name: 'Bàn Chải Kẽ & Chỉ Nha Khoa Y Tế', cat: 'Thuốc & Dược phẩm', unit: 'Bộ', price: 85000, cost: 42000, stock: 28, minStock: 6 },
      { name: 'Máy Tăm Nước Cầm Tay Bảo Hành 12T', cat: 'Vật tư y tế tiêu hao', unit: 'Chiếc', price: 890000, cost: 560000, stock: 3, minStock: 4 },
      { name: 'Gói Khám & Chăm Sóc Răng Gia Đình (4 Buổi)', cat: 'Gói liệu trình', unit: 'Gói', price: 1250000, cost: 280000, stock: 30, minStock: 3, sessionCount: 4, sessionValidityDays: 365 },
      { name: 'Liệu Trình Vật Lý Trị Liệu Cột Sống (10 Buổi)', cat: 'Gói liệu trình', unit: 'Gói', price: 2800000, cost: 650000, stock: 25, minStock: 3, sessionCount: 10, sessionValidityDays: 180 },
    ],
    materials: [
      { name: 'Bộ Khám Vô Trùng Dùng 1 Lần (Găng + Khẩu Trang)', unit: 'Bộ', cost: 18000, stock: 150, minStock: 30 },
      { name: 'Thuốc Tê & Composite Trám Răng (Liều)', unit: 'Liều', cost: 32000, stock: 60, minStock: 12 },
      { name: 'Ống Nghiệm & Kim Lấy Máu Chân Không', unit: 'Bộ', cost: 15000, stock: 90, minStock: 20 },
    ],
    semis: [
      { name: 'Khay Dụng Cụ Thủ Thuật Đã Hấp Tiệt Trùng', unit: 'Khay', cost: 22000, stock: 24, minStock: 6, recipe: [{ idx: 0, qty: 1 }] },
      { name: 'Bộ Kit Vệ Sinh Sau Nhổ Răng', unit: 'Bộ', cost: 45000, stock: 15, minStock: 4, recipe: [{ idx: 0, qty: 1 }] },
    ],
    bookings: [
      'Anh Minh đặt lịch cạo vôi & kiểm tra răng 14h30',
      'Chị Hoa tái khám chỉnh nha định kỳ lúc 16h00',
      'Bé Cún Mochi hẹn tiêm phòng nhắc lại sáng mai',
      'Cô Lan đặt lịch siêu âm tổng quát 09h00',
    ],
  },
  spa_salon: {
    catIdx: 11,
    defaultChannel: 'Tại tiệm (POS)',
    channels: ['Tại tiệm (POS)', 'Đặt lịch Zalo / Hotline', 'Facebook / Fanpage', 'Khách quen'],
    area: 'Quầy lễ tân Spa & Salon',
    suppliers: ['NPP Mỹ Phẩm Dermacare', 'Tổng Kho Phụ Liệu Tóc & Nail', 'NCC Thảo Dược Spa'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Bảo Trâm', role: 'KTV Chăm sóc da', payPerShift: 220000, otRate: 45000, allowance: 600000 },
      { id: 'EMP-200002', name: 'Trần Yến Nhi', role: 'Thợ Nail & Mi', payPerShift: 200000, otRate: 40000, allowance: 500000 },
      { id: 'EMP-200003', name: 'Lê Thanh Thảo', role: 'Lễ tân & Thu ngân', payPerShift: 185000, otRate: 35000, allowance: 400000, loginEnabled: false },
    ],
    products: [
      { name: 'Gội Đầu Dưỡng Sinh 60 Phút', cat: 'Tóc & Tạo kiểu', unit: 'Lượt', price: 180000, cost: 22000, stock: 99, minStock: 5, recipe: [{ idx: 1, qty: 1 }] },
      { name: 'Chăm Sóc Da Chuyên Sâu + B5', cat: 'Chăm sóc da', unit: 'Buổi', price: 450000, cost: 64000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 2 }, { idx: 2, qty: 1 }] },
      { name: 'Sơn Gel Mắt Mèo + Design', cat: 'Nail & Mi', unit: 'Lượt', price: 220000, cost: 35000, stock: 99, minStock: 5 },
      { name: 'Nối Mi Classic Tự Nhiên', cat: 'Nail & Mi', unit: 'Lượt', price: 280000, cost: 45000, stock: 99, minStock: 5 },
      { name: 'Uốn / Nhuộm Phục Hồi Keratin', cat: 'Tóc & Tạo kiểu', unit: 'Lượt', price: 750000, cost: 190000, stock: 99, minStock: 5 },
      { name: 'Massage Body Tinh Dầu Thư Giãn 75P', cat: 'Chăm sóc da', unit: 'Buổi', price: 380000, cost: 55000, stock: 99, minStock: 5 },
      { name: 'Kem Chống Nắng Nâng Tông 50ml', cat: 'Mỹ phẩm bán lẻ', unit: 'Hộp', price: 480000, cost: 260000, stock: 4, minStock: 6 },
      { name: 'Tinh Chất Phục Hồi Tóc Argan 100ml', cat: 'Mỹ phẩm bán lẻ', unit: 'Chai', price: 360000, cost: 195000, stock: 12, minStock: 4 },
      { name: 'Cắt Tỉa & Tạo Kiểu Tóc Nữ', cat: 'Tóc & Tạo kiểu', unit: 'Lượt', price: 150000, cost: 20000, stock: 99, minStock: 5 },
      { name: 'Sữa Rửa Mặt Thảo Mộc Dịu Nhẹ', cat: 'Mỹ phẩm bán lẻ', unit: 'Tuýp', price: 290000, cost: 155000, stock: 3, minStock: 5 },
      { name: 'Liệu Trình 5 Buổi Trẻ Hóa Da', cat: 'Liệu trình', unit: 'Gói', price: 1950000, cost: 320000, stock: 20, minStock: 2, sessionCount: 5, sessionValidityDays: 90, recipe: [{ idx: 0, qty: 8 }, { idx: 2, qty: 5 }] },
      { name: 'Thẻ Gội Đầu Dưỡng Sinh & Thư Giãn 10 Buổi', cat: 'Liệu trình', unit: 'Gói', price: 1490000, cost: 210000, stock: 25, minStock: 3, sessionCount: 10, sessionValidityDays: 180, recipe: [{ idx: 1, qty: 10 }] },
    ],
    materials: [
      { name: 'Tinh Chất Serum B5 Phục Hồi (Lần)', unit: 'Lần', cost: 18000, stock: 45, minStock: 10 },
      { name: 'Thảo Dược Gội Đầu Thiên Nhiên (Gói)', unit: 'Gói', cost: 22000, stock: 30, minStock: 8 },
      { name: 'Mặt Nạ Dẻo Vàng 24K (Gói)', unit: 'Gói', cost: 28000, stock: 35, minStock: 8 },
    ],
    semis: [
      { name: 'Nước Cốt Thảo Dược Nấu Sẵn (Ca)', unit: 'Ca', cost: 25000, stock: 12, minStock: 3, recipe: [{ idx: 1, qty: 1 }] },
      { name: 'Khay Chăm Sóc Da Tiêu Chuẩn', unit: 'Khay', cost: 48000, stock: 10, minStock: 3, recipe: [{ idx: 0, qty: 1 }, { idx: 2, qty: 1 }] },
    ],
    bookings: [
      'Chị My đặt lịch gội đầu dưỡng sinh (Giường 2)',
      'Chị Hằng hẹn chăm sóc da chuyên sâu 15h30',
      'Bạn Trâm đặt làm bộ Nail mắt mèo + design',
      'Chị Nhi cọc giữ lịch trang điểm dự tiệc cuối tuần',
    ],
  },
  wedding: {
    catIdx: 12,
    defaultChannel: 'Tại Studio',
    channels: ['Tại Studio', 'Facebook / Fanpage', 'TikTok', 'Giới thiệu'],
    area: 'Phòng thử váy & Tư vấn cưới',
    suppliers: ['Xưởng Váy Cưới Luxury', 'Vựa Hoa Tươi Nhập Khẩu', 'Xưởng In Photobook Cao Cấp'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Khánh Vy', role: 'Tư vấn & Thử váy cưới', payPerShift: 250000, otRate: 50000, allowance: 700000 },
      { id: 'EMP-200002', name: 'Lê Minh Tuấn', role: 'Photographer chính', payPerShift: 450000, otRate: 90000, allowance: 1000000 },
      { id: 'EMP-200003', name: 'Trần Ngọc Hân', role: 'Makeup Artist', payPerShift: 380000, otRate: 75000, allowance: 800000, loginEnabled: false },
    ],
    products: [
      { name: 'Thuê Váy Cưới Đuôi Cá Luxury', cat: 'Váy cưới & Vest', unit: 'Bộ', price: 4500000, cost: 450000, stock: 6, minStock: 2 },
      { name: 'Thuê Vest Chú Rể Bespoke', cat: 'Váy cưới & Vest', unit: 'Bộ', price: 1500000, cost: 150000, stock: 10, minStock: 2 },
      { name: 'Gói Chụp Pre-Wedding Phim Trường', cat: 'Chụp ảnh Studio / Ngoại cảnh', unit: 'Gói', price: 6800000, cost: 2100000, stock: 99, minStock: 2, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Trang Điểm Cô Dâu Ngày Cưới (Tại Nhà)', cat: 'Trang điểm & Hoa', unit: 'Lượt', price: 2500000, cost: 900000, stock: 99, minStock: 2 },
      { name: 'Hoa Cầm Tay Cô Dâu Tươi Nhập Khẩu', cat: 'Trang điểm & Hoa', unit: 'Bó', price: 850000, cost: 405000, stock: 4, minStock: 5, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 1 }] },
      { name: 'Thuê Áo Dài Ăn Hỏi Cặp Đôi (Lụa)', cat: 'Váy cưới & Vest', unit: 'Bộ', price: 2200000, cost: 250000, stock: 8, minStock: 2 },
      { name: 'Gói Chụp Phóng Sự Cưới 2 Máy Full Ngày', cat: 'Phóng sự cưới', unit: 'Gói', price: 8500000, cost: 3200000, stock: 99, minStock: 2 },
      { name: 'In Ảnh Cổng Ép Gỗ Mica 60x90cm', cat: 'Chụp ảnh Studio / Ngoại cảnh', unit: 'Tấm', price: 950000, cost: 380000, stock: 15, minStock: 3 },
      { name: 'Thuê Photobooth Tiệc Cưới 3 Giờ', cat: 'Phóng sự cưới', unit: 'Gói', price: 4200000, cost: 1400000, stock: 20, minStock: 2 },
      { name: 'Phụ Kiện Cài Tóc & Voan Cô Dâu', cat: 'Trang điểm & Hoa', unit: 'Bộ', price: 450000, cost: 180000, stock: 3, minStock: 5 },
      { name: 'Combo Ngày Cưới (Váy + Vest + Makeup + Hoa)', cat: 'Gói cưới trọn gói', unit: 'Gói', price: 8500000, cost: 1900000, stock: 12, minStock: 2, recipe: [{ kind: 'PRD', idx: 0, qty: 1 }, { kind: 'PRD', idx: 1, qty: 1 }, { idx: 0, qty: 1 }] },
    ],
    materials: [
      { name: 'Hoa Tươi Nhập Khẩu (Bó Nguyên Liệu)', unit: 'Bó', cost: 320000, stock: 12, minStock: 3 },
      { name: 'Ruy Băng Lụa & Phụ Kiện Cài Tóc', unit: 'Bộ', cost: 85000, stock: 30, minStock: 6 },
      { name: 'Phôi Album Photobook Cao Cấp 30x30', unit: 'Cuốn', cost: 480000, stock: 15, minStock: 4 },
    ],
    semis: [
      { name: 'Bộ Vest + Áo Dài Đã Giặt Ủi Sẵn', unit: 'Bộ', cost: 120000, stock: 8, minStock: 2, recipe: [{ idx: 1, qty: 0.5 }] },
      { name: 'Layout Thiết Kế Album Pre-Wedding', unit: 'Cuốn', cost: 520000, stock: 6, minStock: 2, recipe: [{ idx: 2, qty: 1 }] },
    ],
    bookings: [
      'Anh Minh & Chị Hoa hẹn thử váy cưới buổi chiều',
      'Ekip chụp Pre-Wedding phim trường L’amour 08h00',
      'Chị Thảo đặt trang điểm cô dâu & hoa cầm tay 15/01',
      'Anh Duy hẹn duyệt layout album & lấy ảnh cổng',
    ],
  },
  flower_gift: {
    catIdx: 13,
    defaultChannel: 'Tại shop hoa (POS)',
    channels: ['Tại shop hoa (POS)', 'Zalo / Hotline đặt hoa', 'Shopee', 'Khách doanh nghiệp'],
    area: 'Quầy cắm hoa & Giao đơn',
    suppliers: ['Chợ Hoa Đêm Hồ Thị Kỷ', 'Nhà Vườn Hoa Đà Lạt', 'Kho Phụ Liệu Gói Hoa & Chậu'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Ngọc Mai', role: 'Florist trưởng', payPerShift: 240000, otRate: 45000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Trần Văn Hải', role: 'Giao hoa hỏa tốc', payPerShift: 200000, otRate: 40000, allowance: 450000 },
      { id: 'EMP-200003', name: 'Lê Bảo Trân', role: 'Phụ cắm hoa & Thu ngân', payPerShift: 185000, otRate: 35000, allowance: 350000, loginEnabled: false },
    ],
    products: [
      { name: 'Bó Hoa Hồng Đỏ Ecuador 15 Bông', cat: 'Hoa bó & Hoa hộp', unit: 'Bó', price: 650000, cost: 310000, stock: 12, minStock: 3, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 1 }] },
      { name: 'Kệ Hoa Khai Trương Hồng Phát 2 Tầng', cat: 'Kệ hoa khai trương', unit: 'Kệ', price: 1450000, cost: 690000, stock: 6, minStock: 2, recipe: [{ idx: 0, qty: 2 }, { idx: 1, qty: 2 }] },
      { name: 'Giỏ Hoa Hướng Dương Chúc Mừng', cat: 'Hoa bó & Hoa hộp', unit: 'Giỏ', price: 550000, cost: 260000, stock: 10, minStock: 3 },
      { name: 'Chậu Lan Hồ Điệp Trắng 5 Cành', cat: 'Cây cảnh & Bonsai', unit: 'Chậu', price: 1650000, cost: 980000, stock: 5, minStock: 2 },
      { name: 'Chậu Sen Đá Mix Tiểu Cảnh Để Bàn', cat: 'Cây cảnh & Bonsai', unit: 'Chậu', price: 185000, cost: 85000, stock: 24, minStock: 5 },
      { name: 'Cây Kim Tiền Phong Thủy Chậu Sứ', cat: 'Cây cảnh & Bonsai', unit: 'Chậu', price: 320000, cost: 165000, stock: 14, minStock: 4 },
      { name: 'Bó Hoa Baby Trắng + Thiệp Chúc Mừng', cat: 'Hoa bó & Hoa hộp', unit: 'Bó', price: 390000, cost: 175000, stock: 4, minStock: 6 },
      { name: 'Hộp Hoa Sáp Thơm 19 Bông Kèm Đèn', cat: 'Quà tặng & Gấu bông', unit: 'Hộp', price: 295000, cost: 145000, stock: 18, minStock: 4 },
      { name: 'Gấu Bông Tốt Nghiệp + Bó Hoa Mini', cat: 'Quà tặng & Gấu bông', unit: 'Bộ', price: 240000, cost: 115000, stock: 3, minStock: 5 },
      { name: 'Bình Gốm Cắm Hoa Thủ Công Bát Tràng', cat: 'Phụ kiện & Chậu', unit: 'Cái', price: 210000, cost: 110000, stock: 16, minStock: 4 },
      { name: 'Combo Kệ Hoa + Banner + Giao Hỏa Tốc', cat: 'Kệ hoa khai trương', unit: 'Bộ', price: 1650000, cost: 780000, stock: 8, minStock: 2, recipe: [{ kind: 'PRD', idx: 1, qty: 1 }, { idx: 1, qty: 1 }] },
    ],
    materials: [
      { name: 'Hoa Hồng & Cát Tường Tươi Đà Lạt (Bó)', unit: 'Bó', cost: 165000, stock: 25, minStock: 6 },
      { name: 'Giấy Gói Hoa, Xốp Oasis & Ruy Băng (Bộ)', unit: 'Bộ', cost: 45000, stock: 40, minStock: 10 },
      { name: 'Chậu Sứ & Giá Thể Đất Sạch Trồng Cây', unit: 'Bộ', cost: 52000, stock: 30, minStock: 8 },
    ],
    semis: [
      { name: 'Cốt Xốp Kệ Hoa Khai Trương Cắm Lá Sẵn', unit: 'Cái', cost: 110000, stock: 6, minStock: 2, recipe: [{ idx: 1, qty: 1 }] },
      { name: 'Chậu Tiểu Cảnh Sen Đá Trồng Sẵn', unit: 'Chậu', cost: 72000, stock: 12, minStock: 3, recipe: [{ idx: 2, qty: 1 }] },
    ],
    bookings: [
      'Đặt kệ hoa khai trương giao 08h30 sáng mai Quận 1',
      'Khách đặt bó hoa hồng 15 bông kèm thiệp sinh nhật',
      'Công ty đặt 4 chậu cây kim tiền khai trương văn phòng',
      'Hẹn gói quà & hoa sáp tặng lễ tốt nghiệp',
    ],
  },
  electronics: {
    catIdx: 14,
    defaultChannel: 'Tại cửa hàng (POS)',
    channels: ['Tại cửa hàng (POS)', 'Shopee', 'TikTok Shop', 'Zalo / Website'],
    area: 'Quầy bán máy & Kỹ thuật',
    suppliers: ['NPP Linh Kiện Điện Tử Sài Gòn', 'Kho Phụ Kiện Apple & Anker', 'Tổng Kho Điện Máy Miền Nam'],
    staff: [
      { id: 'EMP-200001', name: 'Trần Hoàng Long', role: 'Kỹ thuật sửa chữa & Cài đặt', payPerShift: 280000, otRate: 55000, allowance: 700000 },
      { id: 'EMP-200002', name: 'Nguyễn Minh Quân', role: 'Tư vấn bán máy & Phụ kiện', payPerShift: 220000, otRate: 45000, allowance: 500000 },
      { id: 'EMP-200003', name: 'Lê Thị Thu Hà', role: 'Thu ngân & Bảo hành IMEI', payPerShift: 200000, otRate: 40000, allowance: 400000, loginEnabled: false },
    ],
    products: [
      { name: 'Tai Nghe Bluetooth TWS Chống Ồn', cat: 'Phụ kiện công nghệ', unit: 'Chiếc', price: 690000, cost: 430000, stock: 22, minStock: 5 },
      { name: 'Củ Sạc Nhanh GaN 65W Đa Cổng', cat: 'Phụ kiện công nghệ', unit: 'Chiếc', price: 450000, cost: 275000, stock: 28, minStock: 6 },
      { name: 'Pin Sạc Dự Phòng 20.000mAh PD 22.5W', cat: 'Phụ kiện công nghệ', unit: 'Chiếc', price: 520000, cost: 330000, stock: 18, minStock: 5 },
      { name: 'Thay Pin Zin Chính Hãng iPhone (Bảo hành 12T)', cat: 'Sửa chữa & Thay thế', unit: 'Lượt', price: 650000, cost: 310000, stock: 40, minStock: 5, recipe: [{ idx: 0, qty: 1 }, { idx: 2, qty: 1 }] },
      { name: 'Dán Kính Cường Lực Full Màn Hình', cat: 'Phụ kiện công nghệ', unit: 'Cái', price: 120000, cost: 28000, stock: 65, minStock: 15 },
      { name: 'Camera Wifi Trong Nhà Xoay 360° 2K', cat: 'Điện máy & Gia dụng', unit: 'Chiếc', price: 620000, cost: 410000, stock: 14, minStock: 4 },
      { name: 'Loa Bluetooth Di Động Chống Nước', cat: 'Điện máy & Gia dụng', unit: 'Chiếc', price: 950000, cost: 640000, stock: 3, minStock: 4 },
      { name: 'Chuột Không Dây Văn Phòng Silent', cat: 'Phụ kiện công nghệ', unit: 'Chiếc', price: 240000, cost: 135000, stock: 30, minStock: 6 },
      { name: 'Bàn Phím Cơ Không Dây Layout 75%', cat: 'Phụ kiện công nghệ', unit: 'Chiếc', price: 1150000, cost: 780000, stock: 4, minStock: 5 },
      { name: 'Vệ Sinh Laptop & Tra Keo Tản Nhiệt', cat: 'Sửa chữa & Thay thế', unit: 'Lượt', price: 180000, cost: 35000, stock: 99, minStock: 5, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Combo Lắp Camera + Thẻ Nhớ 64GB + Công Lắp', cat: 'Combo Lắp đặt', unit: 'Bộ', price: 890000, cost: 520000, stock: 10, minStock: 3, recipe: [{ kind: 'PRD', idx: 5, qty: 1 }, { idx: 1, qty: 1 }] },
    ],
    materials: [
      { name: 'Pin Linh Kiện Zin Chuẩn Dung Lượng', unit: 'Viên', cost: 270000, stock: 24, minStock: 6 },
      { name: 'Thẻ Nhớ MicroSD 64GB Class 10', unit: 'Chiếc', cost: 85000, stock: 32, minStock: 8 },
      { name: 'Keo Tản Nhiệt + Seal Chống Nước + Vệ Sinh', unit: 'Bộ', cost: 25000, stock: 50, minStock: 10 },
    ],
    semis: [
      { name: 'Bộ Dụng Cụ Lắp Đặt Camera Đi Dây Sẵn', unit: 'Bộ', cost: 95000, stock: 10, minStock: 3, recipe: [{ idx: 1, qty: 1 }] },
      { name: 'Kit Bảo Dưỡng Máy Tính Đóng Sẵn', unit: 'Bộ', cost: 42000, stock: 14, minStock: 4, recipe: [{ idx: 2, qty: 1 }] },
    ],
    bookings: [
      'Anh Tuấn hẹn thay pin iPhone 13 Pro lúc 14h',
      'Khách đặt lịch lắp 2 camera Wifi tại cửa hàng',
      'Hẹn vệ sinh laptop & nâng cấp SSD chiều nay',
      'Khách hẹn kiểm tra bảo hành loa Bluetooth',
    ],
  },
  garage: {
    catIdx: 15,
    defaultChannel: 'Tại xưởng',
    channels: ['Tại xưởng', 'Đặt lịch Zalo / Hotline', 'Khách đội xe / Công ty'],
    area: 'Xưởng dịch vụ Gara',
    suppliers: ['NPP Phụ Tùng Miền Nam', 'Đại Lý Dầu Nhớt Castrol', 'Kho Lốp & Ắc Quy Thành Phát'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Văn Hùng', role: 'Thợ máy chính', payPerShift: 320000, otRate: 60000, allowance: 800000 },
      { id: 'EMP-200002', name: 'Phạm Quốc Đạt', role: 'Thợ gầm & Điện lạnh', payPerShift: 280000, otRate: 55000, allowance: 600000 },
      { id: 'EMP-200003', name: 'Trần Thị Lan', role: 'Cố vấn dịch vụ & Thu ngân', payPerShift: 230000, otRate: 45000, allowance: 500000, loginEnabled: false },
    ],
    products: [
      { name: 'Combo Thay Nhớt Castrol + Lọc Nhớt', cat: 'Bảo dưỡng', unit: 'Lần', price: 780000, cost: 515000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 1 }] },
      { name: 'Vệ Sinh Kim Phun & Buồng Đốt', cat: 'Bảo dưỡng', unit: 'Lần', price: 650000, cost: 180000, stock: 99, minStock: 5 },
      { name: 'Bộ Má Phanh Trước Brembo', cat: 'Phụ tùng', unit: 'Bộ', price: 1350000, cost: 890000, stock: 4, minStock: 5 },
      { name: 'Lốp Michelin Primacy 205/55R16', cat: 'Lốp & Ắc quy', unit: 'Cái', price: 2450000, cost: 1980000, stock: 8, minStock: 4 },
      { name: 'Ắc Quy Varta 65Ah (Bảo hành 12T)', cat: 'Lốp & Ắc quy', unit: 'Bình', price: 1750000, cost: 1380000, stock: 6, minStock: 2 },
      { name: 'Cân Chỉnh Thước Lái & Góc Đặt Bánh Xe', cat: 'Công thợ', unit: 'Lần', price: 450000, cost: 80000, stock: 99, minStock: 5 },
      { name: 'Vệ Sinh Dàn Lạnh Nội Soi + Nạp Gas', cat: 'Bảo dưỡng', unit: 'Lần', price: 850000, cost: 240000, stock: 99, minStock: 5, recipe: [{ idx: 2, qty: 0.5 }] },
      { name: 'Rửa Xe Bọt Tuyết & Hút Bụi Nội Thất', cat: 'Bảo dưỡng', unit: 'Lần', price: 120000, cost: 25000, stock: 99, minStock: 5 },
      { name: 'Thay Nhớt Xe Tay Ga Motul Scooter 1L', cat: 'Bảo dưỡng', unit: 'Lần', price: 210000, cost: 135000, stock: 30, minStock: 8 },
      { name: 'Gạt Mưa Silicon Bosch (Cặp)', cat: 'Phụ tùng', unit: 'Cặp', price: 320000, cost: 185000, stock: 3, minStock: 5 },
      { name: 'Gói Bảo Dưỡng Cấp 20.000km Toàn Diện', cat: 'Bảo dưỡng', unit: 'Gói', price: 1650000, cost: 740000, stock: 30, minStock: 3, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 1 }, { idx: 2, qty: 1 }] },
    ],
    materials: [
      { name: 'Nhớt Tổng Hợp Castrol 5W-30 (Bình 4L)', unit: 'Bình', cost: 420000, stock: 16, minStock: 4 },
      { name: 'Lọc Nhớt Chính Hãng Toyota', unit: 'Cái', cost: 95000, stock: 24, minStock: 6 },
      { name: 'Nước Làm Mát Động Cơ Đỏ (Bình 4L)', unit: 'Bình', cost: 165000, stock: 18, minStock: 4 },
    ],
    semis: [
      { name: 'Bộ Kit Bảo Dưỡng Nhanh (Nhớt + Lọc + Nước Mát)', unit: 'Bộ', cost: 680000, stock: 8, minStock: 2, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 1 }, { idx: 2, qty: 1 }] },
      { name: 'Dung Dịch Vệ Sinh Giàn Lạnh Pha Sẵn', unit: 'Bình', cost: 140000, stock: 10, minStock: 3, recipe: [{ idx: 2, qty: 0.5 }] },
    ],
    bookings: [
      'Xe 51A-888.99 (Vios) hẹn thay nhớt & bảo dưỡng 09h00',
      'Xe 51G-234.56 (Mazda 3) đặt lịch vệ sinh dàn lạnh',
      'Đội xe Công ty Vận Tải Xanh hẹn kiểm tra lốp',
      'Xe 51H-771.22 hẹn thay má phanh trước chiều nay',
    ],
  },
  transport: {
    catIdx: 16,
    defaultChannel: 'Tại bến / Chành',
    channels: ['Tại bến / Chành', 'Khách hợp đồng', 'Giao hàng COD', 'Zalo điều phối'],
    area: 'Bãi xe & Kho nhận hàng',
    suppliers: ['Trạm Nhiên Liệu Petrolimex', 'NCC Bao Bì & Thùng Chành', 'Trạm Bảo Trì Xe Tải'],
    staff: [
      { id: 'EMP-200001', name: 'Võ Minh Tài', role: 'Điều phối vận đơn', payPerShift: 230000, otRate: 45000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Huỳnh Quốc Khánh', role: 'Tài xế tuyến Cần Thơ', payPerShift: 310000, otRate: 60000, allowance: 900000 },
      { id: 'EMP-200003', name: 'Đặng Thanh Bình', role: 'Bốc xếp & Kiểm kiện', payPerShift: 200000, otRate: 40000, allowance: 400000, loginEnabled: false },
    ],
    products: [
      { name: 'Cước Chành SG – Cần Thơ (Kiện < 20kg)', cat: 'Tuyến cố định', unit: 'Kiện', price: 65000, cost: 35000, stock: 99, minStock: 5, recipe: [{ idx: 2, qty: 0.05 }] },
      { name: 'Cước Chành SG – Đà Lạt (Kiện < 20kg)', cat: 'Tuyến cố định', unit: 'Kiện', price: 85000, cost: 45000, stock: 99, minStock: 5 },
      { name: 'Cước Chành SG – Nha Trang (Kiện < 20kg)', cat: 'Tuyến cố định', unit: 'Kiện', price: 95000, cost: 52000, stock: 99, minStock: 5 },
      { name: 'Giao Hàng Nội Thành Hỏa Tốc', cat: 'Giao hàng chành', unit: 'Chuyến', price: 120000, cost: 65000, stock: 99, minStock: 5 },
      { name: 'Bao Nguyên Xe Tải 1.5 Tấn (Nội Tỉnh)', cat: 'Tuyến cố định', unit: 'Chuyến', price: 1450000, cost: 850000, stock: 99, minStock: 5 },
      { name: 'Phí Thu Hộ COD & Chuyển Hoàn', cat: 'Thu hộ COD', unit: 'Kiện', price: 25000, cost: 10000, stock: 99, minStock: 5 },
      { name: 'Đóng Thùng Gỗ Bảo Vệ Hàng Dễ Vỡ', cat: 'Giao hàng chành', unit: 'Kiện', price: 180000, cost: 95000, stock: 20, minStock: 4 },
      { name: 'Gửi Xe Máy Theo Tuyến Liên Tỉnh', cat: 'Tuyến cố định', unit: 'Chiếc', price: 480000, cost: 240000, stock: 30, minStock: 4 },
      { name: 'Thùng Carton 5 Lớp Chành Xe (Bán lẻ)', cat: 'Phụ liệu đóng kiện', unit: 'Thùng', price: 32000, cost: 18000, stock: 4, minStock: 10 },
      { name: 'Màng PE Quấn Kiện Chống Ẩm', cat: 'Phụ liệu đóng kiện', unit: 'Cuộn', price: 110000, cost: 75000, stock: 3, minStock: 6 },
      { name: 'Gói Đóng Kiện + Gửi Chành Cần Thơ', cat: 'Giao hàng chành', unit: 'Kiện', price: 110000, cost: 53000, stock: 40, minStock: 5, recipe: [{ idx: 1, qty: 1 }, { idx: 0, qty: 0.1 }] },
    ],
    materials: [
      { name: 'Màng PE Quấn Kiện Hàng (Cuộn)', unit: 'Cuộn', cost: 75000, stock: 24, minStock: 6 },
      { name: 'Thùng Carton 5 Lớp Đóng Chành', unit: 'Thùng', cost: 18000, stock: 80, minStock: 15 },
      { name: 'Tem Mã Vận Đơn Nhiệt (Cuộn)', unit: 'Cuộn', cost: 32000, stock: 18, minStock: 5 },
    ],
    semis: [
      { name: 'Kiện Thùng Lót Mút Chống Sốc Sẵn', unit: 'Kiện', cost: 28000, stock: 20, minStock: 5, recipe: [{ idx: 1, qty: 1 }, { idx: 0, qty: 0.1 }] },
      { name: 'Bộ Chứng Từ Kèm Tem Vận Đơn Tuyến', unit: 'Bộ', cost: 5000, stock: 50, minStock: 10, recipe: [{ idx: 2, qty: 0.1 }] },
    ],
    bookings: [
      'Xưởng Gỗ đặt nguyên xe tải 1.5 tấn chở hàng đi Long An',
      'Shop Hoa Tươi hẹn gửi 6 kiện đi Cần Thơ chuyến 20h',
      'Chị Lan đặt lịch lấy hàng chuyển nhà nội thành sáng mai',
      'Đối tác Nội thất đặt gửi 3 kiện kính đi Đà Lạt',
    ],
  },
  construction: {
    catIdx: 17,
    defaultChannel: 'Chủ thầu / Công trình',
    channels: ['Chủ thầu / Công trình', 'Tại kho (POS)', 'Khách lẻ tự sửa', 'Zalo báo giá'],
    area: 'Kho vật tư xây dựng',
    suppliers: ['Nhà Máy Xi Măng Hà Tiên', 'Tổng Kho Thép Pomina', 'NPP Sơn & Thiết Bị Điện Nước'],
    staff: [
      { id: 'EMP-200001', name: 'Trần Văn Dũng', role: 'Thủ kho vật tư', payPerShift: 240000, otRate: 45000, allowance: 600000 },
      { id: 'EMP-200002', name: 'Nguyễn Hoàng Nam', role: 'Tài xế xe tải giao hàng', payPerShift: 260000, otRate: 50000, allowance: 800000 },
      { id: 'EMP-200003', name: 'Lê Thị Thu', role: 'Kế toán công nợ', payPerShift: 215000, otRate: 40000, allowance: 500000, loginEnabled: false },
    ],
    products: [
      { name: 'Xi Măng Hà Tiên PCB40 (Bao 50kg)', cat: 'Xi măng & Cát đá', unit: 'Bao', price: 94000, cost: 81000, stock: 180, minStock: 30 },
      { name: 'Thép Cây Pomina Ø10 (Cây 11.7m)', cat: 'Sắt thép', unit: 'Cây', price: 118000, cost: 103000, stock: 95, minStock: 20 },
      { name: 'Gạch Lát Nền Granite 60x60', cat: 'Gạch ốp lát', unit: 'm²', price: 185000, cost: 145000, stock: 120, minStock: 20 },
      { name: 'Sơn Nước Nội Thất Dulux 18L', cat: 'Sơn & Chống thấm', unit: 'Thùng', price: 1650000, cost: 1320000, stock: 4, minStock: 6 },
      { name: 'Cát Xây Tô Sạch (m³)', cat: 'Xi măng & Cát đá', unit: 'm³', price: 420000, cost: 340000, stock: 32, minStock: 8 },
      { name: 'Ống Nhựa Bình Minh Ø90 (Cây 4m)', cat: 'Điện nước', unit: 'Cây', price: 165000, cost: 132000, stock: 45, minStock: 10 },
      { name: 'Gạch Ống Tuynel Đồng Nai (Thiên)', cat: 'Gạch ốp lát', unit: 'Thiên', price: 1350000, cost: 1120000, stock: 18, minStock: 4 },
      { name: 'Dây Điện Cadivi CVV 2x2.5 (Cuộn 100m)', cat: 'Điện nước', unit: 'Cuộn', price: 1180000, cost: 980000, stock: 14, minStock: 4 },
      { name: 'Chống Thấm Sika Latex TH (Can 5L)', cat: 'Sơn & Chống thấm', unit: 'Can', price: 690000, cost: 540000, stock: 3, minStock: 5 },
      { name: 'Bồn Nước Inox Sơn Hà 1000L Đứng', cat: 'Điện nước', unit: 'Bồn', price: 3250000, cost: 2680000, stock: 5, minStock: 2 },
      { name: 'Combo Vật Tư Đổ Bê Tông (10 Bao XM + Cát + Đá)', cat: 'Xi măng & Cát đá', unit: 'Bộ', price: 1750000, cost: 1510000, stock: 15, minStock: 3, recipe: [{ kind: 'PRD', idx: 0, qty: 10 }, { idx: 0, qty: 1 }, { idx: 1, qty: 1 }] },
    ],
    materials: [
      { name: 'Cát Vàng Bê Tông Rửa Sạch (m³)', unit: 'm³', cost: 340000, stock: 35, minStock: 8 },
      { name: 'Đá 1x2 Xanh Đồng Nai (m³)', unit: 'm³', cost: 360000, stock: 28, minStock: 8 },
      { name: 'Phụ Gia Chống Thấm Sika Latex (Lít)', unit: 'Lít', cost: 115000, stock: 40, minStock: 10 },
    ],
    semis: [
      { name: 'Vữa Trộn Sẵn Chống Thấm (Bao 25kg)', unit: 'Bao', cost: 92000, stock: 20, minStock: 5, recipe: [{ idx: 0, qty: 0.05 }, { idx: 2, qty: 0.3 }] },
      { name: 'Bộ Phụ Kiện Nối Ống Nước Tiêu Chuẩn', unit: 'Bộ', cost: 85000, stock: 18, minStock: 4, recipe: [{ idx: 2, qty: 0.2 }] },
    ],
    bookings: [
      'Thầu Hùng hẹn giao 30 bao xi măng + 2m³ cát công trình Q.7',
      'Anh Sơn Bình Chánh đặt giữ 3 thùng sơn Dulux 18L',
      'Công trình Nhà Bè hẹn giao 4 thiên gạch ống sáng mai',
      'Đội điện nước hẹn lấy 5 cuộn dây Cadivi & ống Ø90',
    ],
  },
  interior: {
    catIdx: 18,
    defaultChannel: 'Showroom',
    channels: ['Showroom', 'Tư vấn công trình', 'Zalo / Facebook', 'Khách kiến trúc sư'],
    area: 'Showroom & Xưởng gỗ',
    suppliers: ['Kho Gỗ An Cường', 'NPP Phụ Kiện Blum & Hafele', 'Xưởng Đá Ceramic & Kính'],
    staff: [
      { id: 'EMP-200001', name: 'Lê Hoàng Long', role: 'Kiến trúc sư & Khảo sát', payPerShift: 380000, otRate: 75000, allowance: 1000000 },
      { id: 'EMP-200002', name: 'Nguyễn Tấn Phát', role: 'Thợ mộc trưởng xưởng', payPerShift: 340000, otRate: 65000, allowance: 800000 },
      { id: 'EMP-200003', name: 'Phạm Thùy Dương', role: 'Tư vấn Showroom & Thu ngân', payPerShift: 240000, otRate: 45000, allowance: 500000, loginEnabled: false },
    ],
    products: [
      { name: 'Tủ Bếp Acrylic An Cường (md)', cat: 'Tủ bếp & Phụ kiện', unit: 'md', price: 4800000, cost: 2250000, stock: 10, minStock: 3, recipe: [{ idx: 0, qty: 2 }, { idx: 1, qty: 4 }] },
      { name: 'Giường Ngủ Gỗ Sồi 1m8x2m', cat: 'Nội thất phòng ngủ', unit: 'Cái', price: 8900000, cost: 5600000, stock: 3, minStock: 4 },
      { name: 'Bộ Bàn Ăn 6 Ghế Mặt Đá Ceramic', cat: 'Nội thất phòng khách', unit: 'Bộ', price: 11500000, cost: 7400000, stock: 4, minStock: 2 },
      { name: 'Thi Công Vách TV Lam Sóng (m²)', cat: 'Thi công trọn gói', unit: 'm²', price: 1350000, cost: 720000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 0.5 }] },
      { name: 'Tủ Quần Áo Cánh Kính Khung Nhôm (m²)', cat: 'Nội thất phòng ngủ', unit: 'm²', price: 3200000, cost: 1950000, stock: 12, minStock: 3, recipe: [{ idx: 0, qty: 1.5 }, { idx: 1, qty: 2 }] },
      { name: 'Sofa Băng Da Microfiber 2m4', cat: 'Nội thất phòng khách', unit: 'Bộ', price: 14500000, cost: 9200000, stock: 3, minStock: 4 },
      { name: 'Bàn Làm Việc Gỗ MDF Phủ Melamine 1m4', cat: 'Nội thất văn phòng', unit: 'Cái', price: 2450000, cost: 1350000, stock: 8, minStock: 3 },
      { name: 'Rèm Cửa 2 Lớp Chống Nắng Cao Cấp (md)', cat: 'Rèm & Trang trí', unit: 'md', price: 980000, cost: 520000, stock: 25, minStock: 5 },
      { name: 'Nệm Cao Su Thiên Nhiên 1m8x2m 10cm', cat: 'Nội thất phòng ngủ', unit: 'Tấm', price: 6900000, cost: 4500000, stock: 6, minStock: 2 },
      { name: 'Kệ Tivi Gỗ Công Nghiệp 2m', cat: 'Nội thất phòng khách', unit: 'Cái', price: 3600000, cost: 2100000, stock: 7, minStock: 2 },
      { name: 'Combo Nội Thất Phòng Ngủ Master (Giường + Tủ + Bàn)', cat: 'Thi công trọn gói', unit: 'Bộ', price: 19500000, cost: 12400000, stock: 5, minStock: 2, recipe: [{ kind: 'SEM', idx: 0, qty: 2 }, { idx: 2, qty: 3 }] },
    ],
    materials: [
      { name: 'Ván MDF Chống Ẩm An Cường 17mm (Tấm)', unit: 'Tấm', cost: 520000, stock: 24, minStock: 6 },
      { name: 'Bộ Bản Lề Giảm Chấn Blum', unit: 'Bộ', cost: 165000, stock: 40, minStock: 10 },
      { name: 'Ray Trượt Bi 3 Tầng Hafele (Cặp)', unit: 'Bộ', cost: 195000, stock: 32, minStock: 8 },
    ],
    semis: [
      { name: 'Khung Thùng Tủ Bếp Cắt CNC Sẵn (md)', unit: 'md', cost: 1450000, stock: 6, minStock: 2, recipe: [{ idx: 0, qty: 2 }] },
      { name: 'Cánh Tủ Phủ Acrylic Dán Cạnh Sẵn', unit: 'Tấm', cost: 680000, stock: 10, minStock: 3, recipe: [{ idx: 0, qty: 1 }] },
    ],
    bookings: [
      'Khảo sát đo đạc tủ bếp căn hộ Vinhomes A12',
      'Anh Nam hẹn xem mẫu gỗ & đá Ceramic tại Showroom',
      'Lịch lắp đặt giường & tủ áo nhà phố Thảo Điền',
      'Chị Hạnh hẹn chốt phối cảnh 3D phòng khách',
    ],
  },
  rental: {
    catIdx: 19,
    defaultChannel: 'Thu trực tiếp',
    channels: ['Thu trực tiếp', 'Chuyển khoản hàng tháng', 'Booking / AirBnB'],
    area: 'Văn phòng quản lý khu trọ',
    suppliers: ['Vật Tư Bảo Trì Điện Nước', 'Tiệm Giặt Ủi & Ga Gối', 'Điện Lạnh Minh Tâm'],
    staff: [
      { id: 'EMP-200001', name: 'Cô Tư Quản Gia', role: 'Quản lý & Ghi điện nước', payPerShift: 200000, otRate: 40000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Anh Ba Bảo Vệ', role: 'Trực cổng & An ninh', payPerShift: 185000, otRate: 35000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Nguyễn Minh Quân', role: 'Bảo trì điện nước', payPerShift: 220000, otRate: 45000, allowance: 350000, loginEnabled: false },
    ],
    products: [
      { name: 'Tiền Phòng Đơn Có Máy Lạnh (Tháng)', cat: 'Tiền phòng', unit: 'Phòng', price: 2800000, cost: 350000, stock: 12, minStock: 2 },
      { name: 'Tiền Phòng Đôi Có Gác Lửng (Tháng)', cat: 'Tiền phòng', unit: 'Phòng', price: 3500000, cost: 420000, stock: 8, minStock: 2 },
      { name: 'Phòng Studio Ban Công Full Nội Thất', cat: 'Tiền phòng', unit: 'Phòng', price: 4800000, cost: 650000, stock: 5, minStock: 1 },
      { name: 'Phòng Homestay Nghỉ Đêm (1 Đêm)', cat: 'Tiền phòng', unit: 'Đêm', price: 550000, cost: 140000, stock: 6, minStock: 2, recipe: [{ idx: 2, qty: 0.2 }] },
      { name: 'Tiền Điện Sinh Hoạt (kWh)', cat: 'Điện / Nước', unit: 'kWh', price: 3800, cost: 3100, stock: 999, minStock: 50 },
      { name: 'Tiền Nước Máy (m³)', cat: 'Điện / Nước', unit: 'm³', price: 18000, cost: 14000, stock: 999, minStock: 20 },
      { name: 'Phí Wifi, Rác & Giữ Xe (Tháng)', cat: 'Dịch vụ chung', unit: 'Phòng', price: 150000, cost: 50000, stock: 25, minStock: 5 },
      { name: 'Phí Vệ Sinh & Bàn Giao Phòng Mới', cat: 'Cọc & Phí khác', unit: 'Lần', price: 350000, cost: 150000, stock: 20, minStock: 4 },
      { name: 'Cho Thuê Ki-ốt Mặt Tiền (Tháng)', cat: 'Tiền phòng', unit: 'Phòng', price: 6500000, cost: 500000, stock: 3, minStock: 4 },
      { name: 'Dịch Vụ Giặt Sấy Chăn Ga (Lần)', cat: 'Dịch vụ chung', unit: 'Lần', price: 80000, cost: 35000, stock: 4, minStock: 6 },
      { name: 'Combo Nhận Phòng Mới (Khóa + Ga Gối)', cat: 'Cọc & Phí khác', unit: 'Bộ', price: 550000, cost: 380000, stock: 8, minStock: 2, recipe: [{ idx: 1, qty: 1 }, { idx: 2, qty: 1 }] },
    ],
    materials: [
      { name: 'Bóng Đèn LED 18W Dự Phòng', unit: 'Cái', cost: 45000, stock: 20, minStock: 5 },
      { name: 'Ổ Khóa Chống Cắt & Chìa Từ', unit: 'Bộ', cost: 120000, stock: 12, minStock: 3 },
      { name: 'Bộ Ga Gối Cotton Thay Mới', unit: 'Bộ', cost: 260000, stock: 8, minStock: 3 },
    ],
    semis: [
      { name: 'Bộ Chìa Khóa + Thẻ Từ Cổng Đã Mã Hóa', unit: 'Bộ', cost: 145000, stock: 6, minStock: 2, recipe: [{ idx: 1, qty: 1 }] },
      { name: 'Bộ Vật Tư Bảo Trì Phòng Nhanh', unit: 'Bộ', cost: 95000, stock: 8, minStock: 2, recipe: [{ idx: 0, qty: 2 }] },
    ],
    bookings: [
      'Anh Long hẹn xem phòng 201 có máy lạnh lúc 17h',
      'Chị Trang cọc giữ phòng Studio P.305 đầu tháng tới',
      'Bạn Khoa hẹn bàn giao trả phòng P.105 & hoàn cọc',
      'Khách đặt phòng Homestay cuối tuần 2 đêm',
    ],
  },
  equipment_rental: {
    catIdx: 20,
    defaultChannel: 'Tại tiệm cho thuê',
    channels: ['Tại tiệm cho thuê', 'Đặt lịch Zalo / FB', 'Khách đoàn / Sự kiện'],
    area: 'Quầy giao nhận thiết bị',
    suppliers: ['NPP Máy Ảnh & Ống Kính', 'Xưởng May Trang Phục Biểu Diễn', 'Kho Đồ Cắm Trại & Outdoor'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Minh Khoa', role: 'Kỹ thuật kiểm máy & Bàn giao', payPerShift: 240000, otRate: 45000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Trần Thảo My', role: 'Thu ngân & Hợp đồng cọc', payPerShift: 200000, otRate: 40000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Lê Quốc Đạt', role: 'Vệ sinh & Bảo quản thiết bị', payPerShift: 185000, otRate: 35000, allowance: 350000, loginEnabled: false },
    ],
    products: [
      { name: 'Thuê Body Sony A7 IV (Ngày)', cat: 'Máy ảnh & Quay phim', unit: 'Ngày', price: 450000, cost: 85000, stock: 6, minStock: 2, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 1 }] },
      { name: 'Thuê Lens Sony 24-70mm GM II (Ngày)', cat: 'Máy ảnh & Quay phim', unit: 'Ngày', price: 350000, cost: 65000, stock: 5, minStock: 2 },
      { name: 'Thuê Gimbal DJI RS3 Pro (Ngày)', cat: 'Máy ảnh & Quay phim', unit: 'Ngày', price: 250000, cost: 45000, stock: 6, minStock: 2 },
      { name: 'Thuê Lều Cắm Trại Glamping 4 Người (Ngày)', cat: 'Đồ cắm trại & Outdoor', unit: 'Ngày', price: 280000, cost: 55000, stock: 12, minStock: 3 },
      { name: 'Thuê Bộ Đàm & Micro Không Dây Sự Kiện', cat: 'Âm thanh & Ánh sáng', unit: 'Ngày', price: 180000, cost: 35000, stock: 16, minStock: 4 },
      { name: 'Thuê Vest & Trang Phục Biểu Diễn (Lần)', cat: 'Trang phục cho thuê', unit: 'Bộ', price: 250000, cost: 60000, stock: 20, minStock: 4, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Thuê Xe Tay Ga Tự Lái (Ngày)', cat: 'Xe tự lái', unit: 'Ngày', price: 160000, cost: 40000, stock: 10, minStock: 3 },
      { name: 'Thuê Đèn Studio Nanlite 300W + Softbox', cat: 'Âm thanh & Ánh sáng', unit: 'Ngày', price: 260000, cost: 50000, stock: 4, minStock: 5 },
      { name: 'Thuê Thẻ Nhớ CFexpress & Pin Dự Phòng', cat: 'Phụ kiện cho thuê', unit: 'Ngày', price: 80000, cost: 15000, stock: 3, minStock: 6 },
      { name: 'Phí Vệ Sinh Sensor & Giặt Đồ Thuê', cat: 'Cọc & Phí dịch vụ', unit: 'Lần', price: 120000, cost: 35000, stock: 30, minStock: 5 },
      { name: 'Combo Kit Quay Vlog (Body + Lens + Mic)', cat: 'Combo Kit thuê', unit: 'Ngày', price: 720000, cost: 140000, stock: 5, minStock: 2, recipe: [{ kind: 'PRD', idx: 0, qty: 1 }, { kind: 'PRD', idx: 1, qty: 1 }] },
    ],
    materials: [
      { name: 'Pin AA / Pin Máy Ảnh Sạc Dự Phòng (Viên)', unit: 'Viên', cost: 45000, stock: 40, minStock: 10 },
      { name: 'Khăn Lau Lens & Dung Dịch Vệ Sinh Quang Học', unit: 'Bộ', cost: 35000, stock: 25, minStock: 6 },
      { name: 'Túi Hấp & Nước Giặt Ủi Trang Phục', unit: 'Lần', cost: 28000, stock: 35, minStock: 8 },
    ],
    semis: [
      { name: 'Vali Kit Đóng Gói Sẵn Cho Thuê Quay Ngoại Cảnh', unit: 'Bộ', cost: 95000, stock: 6, minStock: 2, recipe: [{ idx: 0, qty: 2 }, { idx: 1, qty: 1 }] },
      { name: 'Bộ Lều + Đèn Cắm Trại Kiểm Tra Sẵn', unit: 'Bộ', cost: 75000, stock: 8, minStock: 2, recipe: [{ idx: 0, qty: 2 }] },
    ],
    bookings: [
      'Anh Khoa thuê Body Sony A7 IV + Lens 24-70 (2 ngày)',
      'Nhóm bạn trẻ thuê 3 lều cắm trại đi Hồ Trị An cuối tuần',
      'Đoàn sự kiện thuê 6 bộ đàm & đèn Studio 300W',
      'Bạn Minh hẹn trả xe tự lái & nhận lại cọc 18h00',
    ],
  },
  sports_fitness: {
    catIdx: 21,
    defaultChannel: 'Tại CLB / Quầy lễ tân',
    channels: ['Tại CLB / Quầy lễ tân', 'Đặt sân Zalo', 'Hội viên gia hạn'],
    area: 'Quầy lễ tân CLB Thể thao',
    suppliers: ['NPP Whey Protein & Dinh Dưỡng', 'Tổng Kho Vợt Cầu Lông & Pickleball', 'NCC Đồ Tập Thể Thao'],
    staff: [
      { id: 'EMP-200001', name: 'HLV. Trần Hoàng Nam', role: 'PT trưởng & Điều phối sân', payPerShift: 320000, otRate: 65000, allowance: 700000 },
      { id: 'EMP-200002', name: 'Nguyễn Ngọc Ánh', role: 'Lễ tân & Thu phí hội viên', payPerShift: 200000, otRate: 40000, allowance: 450000 },
      { id: 'EMP-200003', name: 'Phạm Văn Huy', role: 'Quản lý sân & Vợt cầu lông', payPerShift: 190000, otRate: 35000, allowance: 350000, loginEnabled: false },
    ],
    products: [
      { name: 'Gói Tập Gym & Yoga 1 Tháng Full-Day', cat: 'Gói hội viên', unit: 'Gói', price: 650000, cost: 140000, stock: 99, minStock: 5 },
      { name: 'Gói Tập PT Kèm Riêng 12 Buổi', cat: 'Gói hội viên', unit: 'Gói', price: 4200000, cost: 1800000, stock: 50, minStock: 3, sessionCount: 12, sessionValidityDays: 90 },
      { name: 'Thẻ Hội Viên Tập Luyện 20 Buổi Linh Hoạt', cat: 'Gói hội viên', unit: 'Gói', price: 1100000, cost: 250000, stock: 60, minStock: 5, sessionCount: 20, sessionValidityDays: 120 },
      { name: 'Thuê Sân Pickleball / Cầu Lông (1 Giờ)', cat: 'Sân bãi & Đặt giờ', unit: 'Giờ', price: 140000, cost: 35000, stock: 99, minStock: 5 },
      { name: 'Vé Tập Lẻ Theo Ngày (Drop-in)', cat: 'Gói hội viên', unit: 'Lượt', price: 70000, cost: 15000, stock: 99, minStock: 5 },
      { name: 'Ống Cầu Lông Thành Công (12 Quả)', cat: 'Phụ kiện thể thao', unit: 'Ống', price: 245000, cost: 190000, stock: 24, minStock: 6 },
      { name: 'Vợt Pickleball Carbon 16mm', cat: 'Phụ kiện thể thao', unit: 'Chiếc', price: 1350000, cost: 880000, stock: 4, minStock: 5 },
      { name: 'Nước Bù Khoáng Revive / Điện Giải (Chai)', cat: 'Đồ uống dinh dưỡng', unit: 'Chai', price: 15000, cost: 9000, stock: 72, minStock: 15 },
      { name: 'Ly Whey Protein Shake Pha Sẵn', cat: 'Đồ uống dinh dưỡng', unit: 'Ly', price: 45000, cost: 22000, stock: 40, minStock: 8, recipe: [{ idx: 0, qty: 0.035 }, { idx: 1, qty: 1 }] },
      { name: 'Căng Cước Vợt Cầu Lông (Công + Cước)', cat: 'Dịch vụ vợt', unit: 'Lần', price: 190000, cost: 85000, stock: 30, minStock: 5, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Quấn Cán Vợt Chống Trượt', cat: 'Phụ kiện thể thao', unit: 'Cái', price: 25000, cost: 11000, stock: 3, minStock: 10 },
      { name: 'Combo 2 Giờ Sân + 1 Ống Cầu + 4 Nước', cat: 'Combo sân bãi', unit: 'Bộ', price: 540000, cost: 280000, stock: 20, minStock: 3, recipe: [{ kind: 'PRD', idx: 2, qty: 2 }, { kind: 'PRD', idx: 4, qty: 1 }] },
    ],
    materials: [
      { name: 'Bột Whey Protein Isolate (kg)', unit: 'kg', cost: 520000, stock: 8, minStock: 2 },
      { name: 'Ly Nhựa & Ống Hút Shake 500ml', unit: 'Cái', cost: 1500, stock: 120, minStock: 30 },
      { name: 'Cước Đan Vợt Yonex BG65 (Sợi)', unit: 'Sợi', cost: 78000, stock: 25, minStock: 6 },
    ],
    semis: [
      { name: 'Hộp Bột Pre-Workout Chia Sẵn 10 Liều', unit: 'Hộp', cost: 190000, stock: 6, minStock: 2, recipe: [{ idx: 0, qty: 0.3 }] },
      { name: 'Bộ Đồ Tập + Khăn Tắm Thuê Sẵn', unit: 'Bộ', cost: 20000, stock: 15, minStock: 4, recipe: [{ idx: 1, qty: 1 }] },
    ],
    bookings: [
      'Nhóm Anh Huy đặt sân số 2 (19:00–21:00) tối nay',
      'Chị Linh hẹn tập PT buổi thứ 5 lúc 17h30',
      'CLB Giao Hữu đặt 2 sân Pickleball sáng Chủ nhật',
      'Bạn Nam hẹn lấy vợt mới căng cước lúc 18h',
    ],
  },
  books_stationery: {
    catIdx: 22,
    defaultChannel: 'Tại cửa hàng (POS)',
    channels: ['Tại cửa hàng (POS)', 'Đơn in ấn Zalo', 'Shopee', 'Khách trường học / Công ty'],
    area: 'Quầy VPP & Máy in Photocopy',
    suppliers: ['NPP Giấy Double A & Thiên Long', 'NXB Trẻ & Nhã Nam', 'Kho Mực In & Vật Tư Quảng Cáo'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Minh Tuấn', role: 'Kỹ thuật in ấn & Thiết kế', payPerShift: 230000, otRate: 45000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Phạm Ngọc Hân', role: 'Thu ngân & Bán VPP', payPerShift: 190000, otRate: 35000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Lê Thanh Bình', role: 'Đóng gáy & Giao hồ sơ', payPerShift: 180000, otRate: 35000, allowance: 350000, loginEnabled: false },
    ],
    products: [
      { name: 'Giấy In Double A A4 80gsm (Ram 500 Tờ)', cat: 'Giấy & VPP', unit: 'Ram', price: 89000, cost: 72000, stock: 45, minStock: 10 },
      { name: 'Bút Bi Thiên Long TL-027 (Hộp 20 Cây)', cat: 'Giấy & VPP', unit: 'Hộp', price: 78000, cost: 58000, stock: 30, minStock: 6 },
      { name: 'Sổ Tay Bìa Da A5 Khắc Tên', cat: 'Sách & Sổ tay', unit: 'Cuốn', price: 115000, cost: 62000, stock: 22, minStock: 5 },
      { name: 'Photocopy Đen Trắng A4 (Lô 100 Trang)', cat: 'In ấn & Photocopy', unit: 'Lô', price: 35000, cost: 14000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 0.2 }, { idx: 1, qty: 0.05 }] },
      { name: 'In Màu 2 Mặt Giấy Couche A4 (10 Tờ)', cat: 'In ấn & Photocopy', unit: 'Lô', price: 40000, cost: 18000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 0.04 }, { idx: 1, qty: 0.1 }] },
      { name: 'In Tờ Rơi Quảng Cáo A5 (Combo 500 Tờ)', cat: 'In ấn & Photocopy', unit: 'Combo', price: 350000, cost: 165000, stock: 50, minStock: 5, recipe: [{ idx: 0, qty: 0.5 }, { idx: 1, qty: 0.4 }] },
      { name: 'Đóng Gáy Xoắn + Bìa Kính Tài Liệu', cat: 'In ấn & Photocopy', unit: 'Cuốn', price: 18000, cost: 7000, stock: 80, minStock: 15, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Sách Kỹ Năng Quản Trị Kinh Doanh', cat: 'Sách & Sổ tay', unit: 'Cuốn', price: 165000, cost: 112000, stock: 4, minStock: 5 },
      { name: 'Balo Học Sinh Chống Gù Tiểu Học', cat: 'Dụng cụ học tập', unit: 'Chiếc', price: 390000, cost: 245000, stock: 12, minStock: 3 },
      { name: 'Bìa Còng Lưu Hồ Sơ A4 7cm', cat: 'Giấy & VPP', unit: 'Chiếc', price: 48000, cost: 31000, stock: 3, minStock: 8 },
      { name: 'Combo VPP Văn Phòng Cơ Bản (Giấy + Bút + Bìa)', cat: 'Combo VPP', unit: 'Bộ', price: 210000, cost: 145000, stock: 15, minStock: 3, recipe: [{ kind: 'PRD', idx: 0, qty: 1 }, { kind: 'PRD', idx: 1, qty: 1 }] },
    ],
    materials: [
      { name: 'Giấy In Công Nghiệp A4/A3 (Ram 500 Tờ)', unit: 'Ram', cost: 65000, stock: 60, minStock: 15 },
      { name: 'Mực In Laser & Màu Chính Hãng (Hộp)', unit: 'Hộp', cost: 320000, stock: 10, minStock: 3 },
      { name: 'Lò Xo Nhựa + Bìa Kiếng Đóng Cuốn (Bộ)', unit: 'Bộ', cost: 6500, stock: 90, minStock: 20 },
    ],
    semis: [
      { name: 'Tập Tài Liệu In Sẵn Chưa Đóng Gáy', unit: 'Cuốn', cost: 22000, stock: 12, minStock: 3, recipe: [{ idx: 0, qty: 0.2 }, { idx: 1, qty: 0.05 }] },
      { name: 'Bộ Catalogue Mẫu Đã Cán Màng', unit: 'Bộ', cost: 45000, stock: 10, minStock: 3, recipe: [{ idx: 0, qty: 0.1 }] },
    ],
    bookings: [
      'Công ty Minh Phát đặt in 500 tờ rơi A5 lấy chiều nay',
      'Sinh viên hẹn nhận 12 cuốn luận văn đóng bìa cứng mạ vàng',
      'Trường Tiểu học đặt 20 ram giấy A4 & 10 hộp bút bi',
      'Khách hẹn lấy 200 thiệp mời in màu sáng mai',
    ],
  },
  jewelry_watch: {
    catIdx: 23,
    defaultChannel: 'Tại cửa hàng (POS)',
    channels: ['Tại cửa hàng (POS)', 'Zalo / Facebook', 'Shopee Mall', 'Khách đặt chế tác'],
    area: 'Quầy trang sức & Kính mắt',
    suppliers: ['Xưởng Chế Tác Bạc & Đá Quý PN', 'NPP Gọng Kính & Tròng Hàn Quốc', 'Kho Đồng Hồ Chính Hãng'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Ngọc Trân', role: 'Tư vấn trang sức & Đo thị lực', payPerShift: 260000, otRate: 50000, allowance: 600000 },
      { id: 'EMP-200002', name: 'Trần Quốc Bảo', role: 'Kỹ thuật cắt tròng & Sửa đồng hồ', payPerShift: 280000, otRate: 55000, allowance: 700000 },
      { id: 'EMP-200003', name: 'Lê Thanh Tâm', role: 'Thu ngân & Bảo hành', payPerShift: 210000, otRate: 40000, allowance: 450000, loginEnabled: false },
    ],
    products: [
      { name: 'Dây Chuyền Bạc 925 Đính Đá CZ', cat: 'Trang sức bạc', unit: 'Chiếc', price: 680000, cost: 340000, stock: 16, minStock: 4, recipe: [{ idx: 0, qty: 1 }, { idx: 2, qty: 1 }] },
      { name: 'Nhẫn Bạc Đôi Khắc Tên Theo Yêu Cầu', cat: 'Trang sức bạc', unit: 'Cặp', price: 950000, cost: 480000, stock: 12, minStock: 3, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Vòng Tay Đá Phong Thủy Thạch Anh Tím', cat: 'Phong thủy', unit: 'Chiếc', price: 540000, cost: 260000, stock: 18, minStock: 4 },
      { name: 'Gọng Kính Titan Siêu Nhẹ + Tròng Chống Ánh Sáng Xanh', cat: 'Mắt kính', unit: 'Chiếc', price: 890000, cost: 430000, stock: 14, minStock: 4, recipe: [{ idx: 1, qty: 2 }, { idx: 2, qty: 1 }] },
      { name: 'Kính Mát Phân Cực Chống Tia UV400', cat: 'Mắt kính', unit: 'Chiếc', price: 620000, cost: 310000, stock: 15, minStock: 4 },
      { name: 'Đồng Hồ Nam Dây Thép Chống Nước 5ATM', cat: 'Đồng hồ', unit: 'Chiếc', price: 2450000, cost: 1480000, stock: 4, minStock: 5 },
      { name: 'Đồng Hồ Nữ Dây Da Mặt Vuông Tối Giản', cat: 'Đồng hồ', unit: 'Chiếc', price: 1850000, cost: 1120000, stock: 6, minStock: 2 },
      { name: 'Thay Pin Đồng Hồ Thụy Sĩ + Vệ Sinh Máy', cat: 'Dịch vụ sửa chữa', unit: 'Lần', price: 180000, cost: 45000, stock: 50, minStock: 8 },
      { name: 'Đánh Bóng & Xi Mới Trang Sức Bạc', cat: 'Dịch vụ sửa chữa', unit: 'Lần', price: 90000, cost: 20000, stock: 50, minStock: 8 },
      { name: 'Bông Tai Bạc Khuyên Tròn Tối Giản', cat: 'Trang sức bạc', unit: 'Đôi', price: 320000, cost: 155000, stock: 3, minStock: 6 },
      { name: 'Combo Quà Tặng Dây Chuyền + Bông Tai Hộp Nhung', cat: 'Trang sức bạc', unit: 'Bộ', price: 920000, cost: 470000, stock: 8, minStock: 2, recipe: [{ kind: 'PRD', idx: 0, qty: 1 }, { idx: 2, kind: 'MAT', qty: 1 }] },
    ],
    materials: [
      { name: 'Phôi Đá CZ & Móc Khóa Bạc 925 (Bộ)', unit: 'Bộ', cost: 110000, stock: 24, minStock: 6 },
      { name: 'Phôi Tròng Kính Chiết Suất 1.61 Chống UV (Cái)', unit: 'Cái', cost: 135000, stock: 30, minStock: 8 },
      { name: 'Hộp Nhung Trang Sức + Khăn Lau Bạc', unit: 'Bộ', cost: 28000, stock: 50, minStock: 10 },
    ],
    semis: [
      { name: 'Tròng Kính Đã Mài Theo Số Độ Khách', unit: 'Cặp', cost: 280000, stock: 6, minStock: 2, recipe: [{ idx: 1, qty: 2 }] },
      { name: 'Dây Chuyền Bạc Đã Gắn Đá Chờ Khắc Tên', unit: 'Chiếc', cost: 310000, stock: 8, minStock: 2, recipe: [{ idx: 0, qty: 1 }] },
    ],
    bookings: [
      'Anh Hải hẹn đo mắt & cắt tròng kính cận mới lúc 16h',
      'Chị Vy hẹn lấy cặp nhẫn bạc khắc tên kỷ niệm',
      'Khách hẹn thay pin & kiểm tra chống nước đồng hồ',
      'Khách đặt xem mẫu dây chuyền quà sinh nhật',
    ],
  },
  pet_agri: {
    catIdx: 24,
    defaultChannel: 'Tại cửa hàng (POS)',
    channels: ['Tại cửa hàng (POS)', 'Đặt lịch Pet Spa', 'Zalo / Shopee', 'Giao sỉ nông hộ'],
    area: 'Quầy Pet Shop & Vật tư nông nghiệp',
    suppliers: ['NPP Thức Ăn Chó Mèo Royal Canin', 'Công Ty Phân Bón & Hạt Giống Miền Tây', 'Kho Phụ Kiện Thú Cưng'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Ngọc Huyền', role: 'Groomer tắm cắt tỉa thú cưng', payPerShift: 240000, otRate: 45000, allowance: 550000 },
      { id: 'EMP-200002', name: 'Trần Văn Lộc', role: 'Tư vấn vật tư & Giao bao', payPerShift: 210000, otRate: 40000, allowance: 450000 },
      { id: 'EMP-200003', name: 'Lê Thị Mỹ Dung', role: 'Thu ngân & Đặt lịch Spa', payPerShift: 190000, otRate: 35000, allowance: 350000, loginEnabled: false },
    ],
    products: [
      { name: 'Hạt Royal Canin Poodle Adult 1.5kg', cat: 'Thức ăn thú cưng', unit: 'Túi', price: 365000, cost: 285000, stock: 18, minStock: 5, lots: buildSeedLots(24, 1, 285000, [{ lotCode: 'LO-RC01', daysOffset: 25, qty: 5 }, { lotCode: 'LO-RC02', daysOffset: 210, qty: 13 }]) },
      { name: 'Pate Mèo Whiskas Cá Ngừ (Thùng 24 Gói)', cat: 'Thức ăn thú cưng', unit: 'Thùng', price: 290000, cost: 228000, stock: 14, minStock: 4, lots: buildSeedLots(24, 2, 228000, [{ lotCode: 'LO-PT01', daysOffset: 180, qty: 14 }]) },
      { name: 'Cát Vệ Sinh Mèo Đậu Nành 6L', cat: 'Phụ kiện thú cưng', unit: 'Túi', price: 115000, cost: 78000, stock: 26, minStock: 6 },
      { name: 'Combo Tắm Sấy + Vệ Sinh Tai Móng (< 5kg)', cat: 'Pet Spa & Grooming', unit: 'Lần', price: 180000, cost: 45000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 1 }] },
      { name: 'Cắt Tỉa Tạo Kiểu Thú Cưng Trọn Gói', cat: 'Pet Spa & Grooming', unit: 'Lần', price: 350000, cost: 85000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 1 }] },
      { name: 'Vòng Cổ Kèm Chuông + Dây Dắt Chó Mèo', cat: 'Phụ kiện thú cưng', unit: 'Bộ', price: 125000, cost: 68000, stock: 4, minStock: 6 },
      { name: 'Phân Bón Hữu Cơ Vi Sinh (Bao 25kg)', cat: 'Vật tư nông nghiệp', unit: 'Bao', price: 185000, cost: 142000, stock: 35, minStock: 8 },
      { name: 'Thuốc Dưỡng Rễ & Kích Hoa NPK (Chai 500ml)', cat: 'Vật tư nông nghiệp', unit: 'Chai', price: 95000, cost: 62000, stock: 28, minStock: 6 },
      { name: 'Hạt Giống Rau Sạch Gia Đình (Combo 5 Gói)', cat: 'Vật tư nông nghiệp', unit: 'Combo', price: 65000, cost: 34000, stock: 3, minStock: 6, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Thức Ăn Cá Koi Nhật Bản (Túi 5kg)', cat: 'Thức ăn thú cưng', unit: 'Túi', price: 420000, cost: 325000, stock: 10, minStock: 3 },
      { name: 'Combo Chăm Sóc Cún Mới Nuôi (Hạt + Sữa Tắm + Dây)', cat: 'Combo chăm sóc', unit: 'Bộ', price: 540000, cost: 375000, stock: 8, minStock: 2, recipe: [{ kind: 'PRD', idx: 0, qty: 1 }, { idx: 0, qty: 1 }] },
    ],
    materials: [
      { name: 'Sữa Tắm Khử Mùi SOS Cho Chó Mèo (Lượt)', unit: 'Lượt', cost: 22000, stock: 40, minStock: 10 },
      { name: 'Chế Phẩm Sinh Học Ủ Phân & Xử Lý Đất (kg)', unit: 'kg', cost: 48000, stock: 24, minStock: 6 },
      { name: 'Hạt Giống + Viên Nén Xơ Dừa Ươm Cây', unit: 'Bộ', cost: 28000, stock: 30, minStock: 8 },
    ],
    semis: [
      { name: 'Giá Thể Trồng Rau Hữu Cơ Trộn Sẵn (Bao 10kg)', unit: 'Bao', cost: 38000, stock: 16, minStock: 4, recipe: [{ idx: 1, qty: 0.4 }] },
      { name: 'Set Bánh Thưởng + Xương Gặm Sạch Răng', unit: 'Túi', cost: 45000, stock: 12, minStock: 3, recipe: [{ idx: 0, qty: 0.2 }] },
    ],
    bookings: [
      'Bé Corgi Milo hẹn tắm sấy & cắt tỉa lúc 15h00',
      'Bé Mèo Anh Lông Ngắn hẹn cạo lông & vệ sinh tai',
      'Bác Ba đặt giao 10 bao phân hữu cơ về vườn sáng mai',
      'Chị Thảo hẹn gửi bé Poodle khách sạn thú cưng 2 ngày',
    ],
  },
  textile_garment: {
    catIdx: 25,
    defaultChannel: 'Xưởng & Khách sỉ',
    channels: ['Xưởng & Khách sỉ', 'Đơn đặt may đồng phục', 'Chành xe giao tỉnh', 'Tại kho vải'],
    area: 'Kho vải & Chuyền may gia công',
    suppliers: ['Nhà Máy Dệt Nhuộm Bình Dương', 'Kho Phụ Liệu Chỉ May & Cúc Tân Bình', 'Xưởng In Thêu Logo'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Thị Hạnh', role: 'Tổ trưởng chuyền may', payPerShift: 290000, otRate: 55000, allowance: 700000 },
      { id: 'EMP-200002', name: 'Trần Văn Sơn', role: 'Thợ cắt rập & Kiểm vải', payPerShift: 270000, otRate: 50000, allowance: 600000 },
      { id: 'EMP-200003', name: 'Lê Ngọc Phương', role: 'Kế toán kho & Đơn may', payPerShift: 220000, otRate: 40000, allowance: 450000, loginEnabled: false },
    ],
    products: [
      { name: 'Vải Cotton 100% 2 Chiều (Cây 22kg)', cat: 'Vải cây bán sỉ', unit: 'Cây', price: 3150000, cost: 2480000, stock: 16, minStock: 4 },
      { name: 'Vải Thun Cá Sấu Poly May Polo (Kg)', cat: 'Vải cây bán sỉ', unit: 'kg', price: 118000, cost: 88000, stock: 120, minStock: 25 },
      { name: 'Vải Kaki Thành Công Bảo Hộ (Mét)', cat: 'Vải cây bán sỉ', unit: 'Mét', price: 65000, cost: 46000, stock: 240, minStock: 40 },
      { name: 'Gia Công Áo Thun Đồng Phục Cổ Tròn', cat: 'Đơn gia công', unit: 'Cái', price: 85000, cost: 48000, stock: 150, minStock: 20, recipe: [{ idx: 0, qty: 0.25 }, { idx: 1, qty: 1 }, { idx: 2, qty: 1 }], variants: buildSeedVariants(25, 4, 85000, 48000, 'GC-AT', ['M', 'L', 'XL'], ['Trắng', 'Đen'], [25, 25, 30, 25, 25, 20]) },
      { name: 'Gia Công Áo Polo Đồng Phục Thêu Logo', cat: 'Đơn gia công', unit: 'Cái', price: 125000, cost: 72000, stock: 100, minStock: 20, recipe: [{ idx: 0, qty: 0.3 }, { idx: 1, qty: 1 }, { idx: 2, qty: 1 }], variants: buildSeedVariants(25, 5, 125000, 72000, 'GC-PL', ['M', 'L', 'XL'], ['Xanh Navy', 'Trắng'], [18, 16, 20, 16, 15, 15]) },
      { name: 'Quần Tây Công Sở May Sẵn (Lô 10 Cái)', cat: 'Thành phẩm may mặc', unit: 'Lô', price: 1850000, cost: 1250000, stock: 12, minStock: 3 },
      { name: 'Áo Khoác Gió 2 Lớp Đồng Phục Shipper', cat: 'Đơn gia công', unit: 'Cái', price: 165000, cost: 105000, stock: 4, minStock: 10 },
      { name: 'Tạp Dề Kaki Quán Cà Phê In Logo', cat: 'Thành phẩm may mặc', unit: 'Cái', price: 75000, cost: 38000, stock: 45, minStock: 10 },
      { name: 'Chỉ May Công Nghiệp 5000m (Thùng 12 Cuộn)', cat: 'Phụ liệu may', unit: 'Thùng', price: 240000, cost: 175000, stock: 3, minStock: 5 },
      { name: 'Dây Kéo & Cúc Nhựa Áo Polo (Túi 500)', cat: 'Phụ liệu may', unit: 'Túi', price: 195000, cost: 135000, stock: 18, minStock: 4 },
      { name: 'Combo 20 Áo Đồng Phục Quán + Tạp Dề', cat: 'Đơn gia công', unit: 'Bộ', price: 3200000, cost: 1880000, stock: 10, minStock: 2, recipe: [{ kind: 'SEM', idx: 0, qty: 20 }, { idx: 2, qty: 20 }] },
    ],
    materials: [
      { name: 'Vải Mộc Cotton / Cá Sấu Nguyên Cuộn (kg)', unit: 'kg', cost: 92000, stock: 180, minStock: 40 },
      { name: 'Chỉ May + Cổ Bo + Cúc Áo (Bộ/Áo)', unit: 'Bộ', cost: 11000, stock: 300, minStock: 60 },
      { name: 'Mực In Lụa / Decal Nhiệt & Túi OPP', unit: 'Bộ', cost: 7500, stock: 250, minStock: 50 },
    ],
    semis: [
      { name: 'Thân Áo Đã Cắt Rập & In Logo Sẵn', unit: 'Cái', cost: 38000, stock: 60, minStock: 15, recipe: [{ idx: 0, qty: 0.25 }, { idx: 2, qty: 1 }] },
      { name: 'Bo Cổ & Bo Tay Dệt Sẵn Theo Màu (Bộ)', unit: 'Bộ', cost: 12000, stock: 80, minStock: 20, recipe: [{ idx: 1, qty: 1 }] },
    ],
    bookings: [
      'Công ty ABC hẹn duyệt mẫu vải & chốt đơn 200 áo Polo',
      'Chuỗi Trà Sữa XYZ đặt gia công 50 tạp dề in logo',
      'Khách sỉ chợ Tân Bình hẹn lấy 5 cây vải Cotton 100%',
      'Xưởng in hẹn giao 150 thân áo đã ép nhiệt chiều nay',
    ],
  },
  manufacturing_craft: {
    catIdx: 26,
    defaultChannel: 'Tại xưởng & Đại lý',
    channels: ['Tại xưởng & Đại lý', 'Đơn hàng công trình', 'Zalo báo giá B2B', 'Giao chành xe'],
    area: 'Xưởng cơ khí CNC & Gia công',
    suppliers: ['Kho Thép Inox 304 Posco', 'NPP Que Hàn, Đá Cắt & Phụ Kiện', 'Kho Hạt Nhựa & Bao Bì Công Nghiệp'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Tấn Dũng', role: 'Tổ trưởng cơ khí CNC', payPerShift: 340000, otRate: 65000, allowance: 800000 },
      { id: 'EMP-200002', name: 'Phạm Văn Cường', role: 'Thợ hàn Inox & Lắp ráp', payPerShift: 290000, otRate: 55000, allowance: 650000 },
      { id: 'EMP-200003', name: 'Trần Thị Ngọc', role: 'Thủ kho vật tư & Xuất hàng', payPerShift: 220000, otRate: 40000, allowance: 450000, loginEnabled: false },
    ],
    products: [
      { name: 'Bàn Thao Tác Inox 304 Công Nghiệp 1m5', cat: 'Thành phẩm gia công', unit: 'Cái', price: 2850000, cost: 1680000, stock: 8, minStock: 2, recipe: [{ idx: 0, qty: 18 }, { idx: 1, qty: 2 }] },
      { name: 'Kệ Kho Hàng Sắt V Lỗ 5 Tầng', cat: 'Thành phẩm gia công', unit: 'Bộ', price: 1150000, cost: 690000, stock: 16, minStock: 4 },
      { name: 'Gia Công Cắt Laser CNC Bản Mã Thép', cat: 'Gia công CNC', unit: 'Lô', price: 950000, cost: 480000, stock: 30, minStock: 5, recipe: [{ idx: 0, qty: 8 }] },
      { name: 'Xe Đẩy Hàng Inox 4 Bánh Tải 300kg', cat: 'Thành phẩm gia công', unit: 'Chiếc', price: 1650000, cost: 980000, stock: 4, minStock: 5 },
      { name: 'Thùng Nhựa Công Nghiệp Đựng Linh Kiện', cat: 'Bao bì & Nhựa', unit: 'Cái', price: 145000, cost: 88000, stock: 45, minStock: 10 },
      { name: 'Hộp Quà Nến Thơm Thủ Công Sáp Đậu Nành', cat: 'Sản phẩm thủ công', unit: 'Hộp', price: 245000, cost: 115000, stock: 24, minStock: 6, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Cửa Cổng Sắt Hộp Sơn Tĩnh Điện (m²)', cat: 'Gia công cơ khí', unit: 'm²', price: 1450000, cost: 890000, stock: 20, minStock: 4 },
      { name: 'Tủ Điện Công Nghiệp Vỏ Sơn Tĩnh Điện', cat: 'Gia công CNC', unit: 'Chiếc', price: 1950000, cost: 1220000, stock: 3, minStock: 4 },
      { name: 'Máng Rửa Tay Inox 3 Vòi Trường Học', cat: 'Thành phẩm gia công', unit: 'Chiếc', price: 4200000, cost: 2650000, stock: 5, minStock: 2, recipe: [{ idx: 0, qty: 24 }, { idx: 1, qty: 3 }] },
      { name: 'Đá Cắt & Que Hàn Inox (Hộp)', cat: 'Vật tư tiêu hao', unit: 'Hộp', price: 165000, cost: 110000, stock: 22, minStock: 6 },
      { name: 'Combo 2 Kệ Kho + 1 Xe Đẩy Hàng Xưởng', cat: 'Thành phẩm gia công', unit: 'Bộ', price: 3750000, cost: 2250000, stock: 6, minStock: 2, recipe: [{ kind: 'SEM', idx: 0, qty: 2 }, { kind: 'PRD', idx: 3, qty: 1 }] },
    ],
    materials: [
      { name: 'Tấm & Ống Inox 304 Nguyên Liệu (kg)', unit: 'kg', cost: 72000, stock: 240, minStock: 50 },
      { name: 'Que Hàn, Đá Mài & Sơn Tĩnh Điện (Bộ)', unit: 'Bộ', cost: 65000, stock: 45, minStock: 10 },
      { name: 'Phụ Kiện Đóng Gói + Màng Bọc Công Nghiệp', unit: 'Bộ', cost: 35000, stock: 60, minStock: 12 },
    ],
    semis: [
      { name: 'Khung Chân Kệ / Bàn Cắt Hàn Thô Sẵn', unit: 'Bộ', cost: 520000, stock: 10, minStock: 3, recipe: [{ idx: 0, qty: 6 }, { idx: 1, qty: 1 }] },
      { name: 'Mặt Bàn Inox Đã Gấp Mép Đánh Bóng', unit: 'Tấm', cost: 680000, stock: 8, minStock: 2, recipe: [{ idx: 0, qty: 8 }] },
    ],
    bookings: [
      'Đại lý Bình Dương hẹn nghiệm thu lô 10 bàn thao tác Inox',
      'Xưởng Cơ Khí Q.12 đặt cắt CNC 40 bản mã thép 8mm',
      'Nhà máy Thực phẩm hẹn lắp đặt máng rửa tay Inox sáng mai',
      'Khách hàng đặt gia công 15 bộ kệ kho tải nặng',
    ],
  },
  laundry_cleaning: {
    catIdx: 28,
    defaultChannel: 'Tại tiệm (POS)',
    channels: ['Tại tiệm (POS)', 'Nhận / Trả tận nhà', 'Zalo / Hotline', 'Khách sạn / Đối tác'],
    area: 'Quầy nhận đồ & Xưởng giặt sấy',
    suppliers: ['NPP Nước Giặt Xả Công Nghiệp OMO/Downy', 'Kho Hóa Chất Tẩy Điểm & Bao Bì', 'NCC Móc Treo & Túi Bọc Vest'],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Thị Kim Liên', role: 'Quản lý ca & Nhận trả đồ', payPerShift: 215000, otRate: 40000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Trần Văn Quốc', role: 'Kỹ thuật giặt hấp & Spa giày', payPerShift: 230000, otRate: 45000, allowance: 550000 },
      { id: 'EMP-200003', name: 'Lê Minh Tuấn', role: 'Giao nhận tận nhà', payPerShift: 195000, otRate: 38000, allowance: 400000, loginEnabled: false },
    ],
    products: [
      { name: 'Giặt Sấy Thường Quần Áo (Theo Kg)', cat: 'Giặt sấy theo kg', unit: 'Kg', price: 18000, cost: 4500, stock: 999, minStock: 20, recipe: [{ idx: 0, qty: 0.05 }, { idx: 1, qty: 0.04 }] },
      { name: 'Giặt Sấy Lấy Liền Trong 3 Giờ (Theo Kg)', cat: 'Giặt sấy theo kg', unit: 'Kg', price: 28000, cost: 7000, stock: 999, minStock: 20, recipe: [{ idx: 0, qty: 0.06 }, { idx: 1, qty: 0.05 }] },
      { name: 'Giặt Chăn Mền / Ga Gối Cao Cấp (Món)', cat: 'Giặt sấy theo kg', unit: 'Món', price: 75000, cost: 18000, stock: 99, minStock: 5, recipe: [{ idx: 0, qty: 0.12 }, { idx: 1, qty: 0.1 }] },
      { name: 'Giặt Hấp Áo Vest / Blazer Cao Cấp', cat: 'Giặt hấp cao cấp', unit: 'Bộ', price: 110000, cost: 28000, stock: 99, minStock: 5, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Giặt Hấp Váy Cưới / Áo Dài Lụa', cat: 'Giặt hấp cao cấp', unit: 'Món', price: 180000, cost: 45000, stock: 99, minStock: 5, recipe: [{ idx: 2, qty: 1 }] },
      { name: 'Spa Vệ Sinh Giày Sneaker Chuyên Sâu', cat: 'Spa giày & Túi hiệu', unit: 'Đôi', price: 95000, cost: 22000, stock: 99, minStock: 5 },
      { name: 'Tẩy Ố Đế & Phục Hồi Form Giày Trắng', cat: 'Spa giày & Túi hiệu', unit: 'Đôi', price: 145000, cost: 35000, stock: 99, minStock: 5 },
      { name: 'Giặt Rèm Cửa Tháo Lắp Tận Nhà (Kg)', cat: 'Vệ sinh rèm – sofa – nệm', unit: 'Kg', price: 45000, cost: 14000, stock: 99, minStock: 5 },
      { name: 'Vệ Sinh Sofa Vải / Nệm Lò Xo Tại Nhà', cat: 'Vệ sinh rèm – sofa – nệm', unit: 'Bộ', price: 380000, cost: 110000, stock: 99, minStock: 3 },
      { name: 'Nước Xả Vải Thơm Lâu Chai 1.8L (Bán lẻ)', cat: 'Nước giặt & Phụ liệu', unit: 'Chai', price: 135000, cost: 92000, stock: 4, minStock: 6 },
      { name: 'Combo Giặt Sấy + Xịt Thơm + Túi Bọc 5kg', cat: 'Giặt sấy theo kg', unit: 'Bộ', price: 115000, cost: 32000, stock: 50, minStock: 5, recipe: [{ kind: 'SEM', idx: 0, qty: 1 }, { idx: 2, qty: 1 }] },
    ],
    materials: [
      { name: 'Nước Giặt Công Nghiệp Đậm Đặc (Lít)', unit: 'Lít', cost: 42000, stock: 60, minStock: 12 },
      { name: 'Nước Xả Vải Hương Nước Hoa (Lít)', unit: 'Lít', cost: 38000, stock: 50, minStock: 10 },
      { name: 'Túi Bọc Áo Vest + Móc Nhựa + Tem Đánh Dấu', unit: 'Bộ', cost: 6500, stock: 120, minStock: 25 },
    ],
    semis: [
      { name: 'Bộ Dung Dịch Giặt & Xịt Thơm Pha Sẵn (Lượt 5kg)', unit: 'Bộ', cost: 18000, stock: 24, minStock: 6, recipe: [{ idx: 0, qty: 0.25 }, { idx: 1, qty: 0.2 }] },
      { name: 'Bộ Kit Vệ Sinh & Khử Mùi Giày Sẵn', unit: 'Bộ', cost: 20000, stock: 15, minStock: 4, recipe: [{ idx: 2, qty: 1 }] },
    ],
    bookings: [
      'Chị Mai hẹn giao trả 8kg đồ giặt sấy + 2 áo vest 17h30',
      'Anh Khoa gửi 2 đôi Sneaker vệ sinh sâu + tẩy ố đế',
      'Khách sạn Bình Minh đặt giặt 35kg ga gối định kỳ',
      'Chị Hương đặt lịch vệ sinh sofa phòng khách sáng thứ Bảy',
    ],
  },
  education_tutoring: {
    catIdx: 29,
    defaultChannel: 'Tại trung tâm (POS)',
    channels: ['Tại trung tâm (POS)', 'Tư vấn Zalo / Hotline', 'Facebook / Fanpage', 'Phụ huynh giới thiệu'],
    area: 'Quầy ghi danh & Tư vấn học phí',
    suppliers: ['NXB Giáo Dục & Cambridge Books', 'Kho Văn Phòng Phẩm & Học Cụ', 'Đơn Vị In Ấn Tài Liệu Giảng Dạy'],
    staff: [
      { id: 'EMP-200001', name: 'Cô Nguyễn Minh Anh', role: 'Giáo viên IELTS & Giao tiếp', payPerShift: 350000, otRate: 80000, allowance: 800000 },
      { id: 'EMP-200002', name: 'Thầy Trần Quang Huy', role: 'Gia sư Toán – Lý & Luyện thi', payPerShift: 320000, otRate: 75000, allowance: 700000 },
      { id: 'EMP-200003', name: 'Phạm Thảo Vy', role: 'Tư vấn tuyển sinh & Thu học phí', payPerShift: 210000, otRate: 40000, allowance: 500000, loginEnabled: false },
    ],
    products: [
      { name: 'Khóa Tiếng Anh Giao Tiếp Thực Chiến (24 Buổi)', cat: 'Khóa học theo gói buổi', unit: 'Khóa', price: 3600000, cost: 950000, stock: 40, minStock: 5, sessionCount: 24, sessionValidityDays: 180, recipe: [{ idx: 0, qty: 1 }, { idx: 2, qty: 1 }] },
      { name: 'Khóa Luyện Thi IELTS Foundation (24 Buổi)', cat: 'Khóa học theo gói buổi', unit: 'Khóa', price: 4800000, cost: 1250000, stock: 30, minStock: 5, sessionCount: 24, sessionValidityDays: 180, recipe: [{ idx: 0, qty: 1 }] },
      { name: 'Gói Gia Sư Kèm Riêng 1-1 Toán & Tiếng Anh (12 Buổi)', cat: 'Gia sư kèm 1-1', unit: 'Khóa', price: 2900000, cost: 1100000, stock: 25, minStock: 3, sessionCount: 12, sessionValidityDays: 90 },
      { name: 'Lớp Bồi Dưỡng Văn Hóa Toán – Văn (10 Buổi)', cat: 'Học phí theo tháng', unit: 'Khóa', price: 1250000, cost: 420000, stock: 50, minStock: 5, sessionCount: 10, sessionValidityDays: 60 },
      { name: 'Lớp Năng Khiếu Vẽ & Piano Thiếu Nhi (8 Buổi)', cat: 'Lớp năng khiếu & Luyện thi', unit: 'Khóa', price: 1450000, cost: 480000, stock: 35, minStock: 4, sessionCount: 8, sessionValidityDays: 60 },
      { name: 'Buổi Học Kèm Lẻ / Kiểm Tra Đầu Vào 1-1', cat: 'Gia sư kèm 1-1', unit: 'Buổi', price: 250000, cost: 95000, stock: 99, minStock: 5 },
      { name: 'Bộ Giáo Trình Cambridge + Sách Bài Tập', cat: 'Giáo trình & Học cụ', unit: 'Bộ', price: 280000, cost: 165000, stock: 28, minStock: 6 },
      { name: 'Bộ Học Cụ Vẽ Mỹ Thuật & Màu Nước 24 Màu', cat: 'Giáo trình & Học cụ', unit: 'Bộ', price: 195000, cost: 110000, stock: 4, minStock: 6 },
      { name: 'Áo Đồng Phục & Balo Trung Tâm', cat: 'Giáo trình & Học cụ', unit: 'Bộ', price: 240000, cost: 135000, stock: 3, minStock: 5 },
      { name: 'Lớp Kỹ Năng Tin Học Văn Phòng Excel (12 Buổi)', cat: 'Khóa học theo gói buổi', unit: 'Khóa', price: 1850000, cost: 520000, stock: 30, minStock: 4, sessionCount: 12, sessionValidityDays: 90 },
      { name: 'Combo Khóa Giao Tiếp + Giáo Trình + Học Cụ', cat: 'Khóa học theo gói buổi', unit: 'Bộ', price: 3850000, cost: 1120000, stock: 20, minStock: 3, sessionCount: 24, sessionValidityDays: 180, recipe: [{ kind: 'SEM', idx: 0, qty: 1 }, { idx: 2, qty: 1 }] },
    ],
    materials: [
      { name: 'Bộ Tài Liệu Đề Cương In Ấn Theo Khóa', unit: 'Cuốn', cost: 45000, stock: 80, minStock: 15 },
      { name: 'Vở Ghi Chép + Bút Dạ Quang + Bảng Tên', unit: 'Bộ', cost: 28000, stock: 90, minStock: 20 },
      { name: 'Túi Vải Trung Tâm & Thẻ Học Viên', unit: 'Bộ', cost: 22000, stock: 70, minStock: 15 },
    ],
    semis: [
      { name: 'Bộ Học Liệu Khai Giảng Đóng Sẵn (Sách + Túi)', unit: 'Bộ', cost: 88000, stock: 16, minStock: 4, recipe: [{ idx: 0, qty: 1 }, { idx: 1, qty: 1 }, { idx: 2, qty: 1 }] },
      { name: 'Bộ Đề Thi Thử IELTS / Chuyển Cấp Đóng Tập', unit: 'Bộ', cost: 35000, stock: 20, minStock: 5, recipe: [{ idx: 0, qty: 1 }] },
    ],
    bookings: [
      'Bé Minh Anh hẹn kiểm tra trình độ Tiếng Anh lúc 17h30',
      'Phụ huynh Anh Tuấn đặt lịch tư vấn lộ trình IELTS 6.5',
      'Học viên Gia Bảo đăng ký giữ chỗ lớp Toán ôn thi 10',
      'Chị Lan hẹn nhận bộ giáo trình & đóng học phí khóa mới',
    ],
  },
};

function generateSeededIndustryDataset(l1Key, seed, preset) {
  const cc = String(seed.catIdx).padStart(2, '0');
  const rng = createDeterministicRng(1000 + seed.catIdx * 137);
  const nowDate = new Date();
  const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const rollingMonths = buildRollingSixMonthWindows(nowDate);

  const makeDateMeta = (year, month, day, hour = 10, minute = 15) => {
    const safeDay = Math.max(1, Math.min(day, new Date(year, month, 0).getDate()));
    const d = new Date(year, month - 1, safeDay, hour, minute, 0, 0);
    const dd = String(safeDay).padStart(2, '0');
    const mm = String(month).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(hour).padStart(2, '0');
    const mi = String(minute).padStart(2, '0');
    const dayStart = new Date(yyyy, month - 1, safeDay);
    const daysAgo = Math.max(0, Math.round((todayStart.getTime() - dayStart.getTime()) / 86400000));
    return {
      ts: d.getTime(),
      iso: `${yyyy}-${mm}-${dd}`,
      dateStr: `${dd}/${mm}/${yyyy}`,
      timeStr: `${hh}:${mi}`,
      fullTimeStr: `${dd}/${mm}/${yyyy} ${hh}:${mi}`,
      daysAgo,
    };
  };

  const fmtDate = (daysAgo, hour = 10, minute = 15) => {
    const d = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - daysAgo, hour, minute, 0, 0);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(hour).padStart(2, '0');
    const mi = String(minute).padStart(2, '0');
    return {
      ts: d.getTime(),
      iso: `${yyyy}-${mm}-${dd}`,
      dateStr: `${dd}/${mm}/${yyyy}`,
      timeStr: `${hh}:${mi}`,
      fullTimeStr: `${dd}/${mm}/${yyyy} ${hh}:${mi}`,
      daysAgo: Math.max(0, daysAgo),
    };
  };

  // 1. Products / Materials / Semi-finished
  const products = buildSeededProducts(seed.catIdx, seed.products, seed.materials, seed.semis);
  const sellable = products.filter((p) => !p.isMaterial && !p.isSemiFinished);
  const materials = products.filter((p) => p.isMaterial);

  // 2. Staff (3–4)
  const rawStaff = seed.staff || DEMO_STAFF;
  const staff = rawStaff.map((s, idx) => ({
    id: s.id || `EMP-20000${idx + 1}`,
    name: s.name,
    phone: s.phone || `090${seed.catIdx % 10}${111222 + idx * 111111}`,
    role: s.role || 'Nhân viên',
    payPerShift: Number(s.payPerShift ?? s.shiftRate) || 200000,
    otRate: Number(s.otRate) || 40000,
    allowance: Number(s.allowance) || 500000,
    bonus: Number(s.bonus) || 200000,
    deduction: Number(s.deduction) || 0,
    loginEnabled: s.loginEnabled !== undefined ? Boolean(s.loginEnabled) : idx < 2,
    loginEmail:
      s.loginEmail !== undefined
        ? s.loginEmail
        : idx === 0
        ? `${l1Key}.thungan@gmail.com`
        : idx === 1
        ? `${l1Key}.quanly@gmail.com`
        : '',
    accessRole: s.accessRole || (idx === 1 ? 'manager' : 'staff'),
    status: s.status || 'active',
  }));

  const customers = seed.customers || DEFAULT_CUSTOMERS_POOL;
  const suppliers = seed.suppliers || ['Nhà cung cấp chính', 'Đại lý phân phối', 'Kho tổng vật tư'];
  const rawSeedChannels = seed.channels && seed.channels.length ? seed.channels : [seed.defaultChannel || 'Tại quầy'];
  const hasAppChannel = rawSeedChannels.some((c) => /Shopee|TikTok|Lazada|Grab|Food|App giao đồ|Online/i.test(c));
  const isFnbLike = ['retail_fnb', 'restaurant', 'bakery_cake', 'central_kitchen'].includes(l1Key);
  const channels = Array.from(
    new Set([
      ...rawSeedChannels,
      'Mang về',
      ...(hasAppChannel ? [] : [isFnbLike ? 'GrabFood' : 'App giao đồ']),
      'Khách sỉ',
    ])
  );
  const supportsShipping = Boolean(preset?.enableShipping) || channels.some((c) => /Shopee|TikTok|Zalo|Grab|Food|App giao đồ|Online|Giao/i.test(c));

  const carrierByChannel = {
    Shopee: 'Shopee Express (SPX)',
    'TikTok Shop': 'J&T Express',
    Lazada: 'GHN',
    'Zalo / FB': 'GHTK',
    'Khách sỉ': 'GHN',
    'Khách sỉ / Đại lý': 'GHN',
    GrabFood: 'GrabExpress',
    ShopeeFood: 'ShopeeFood',
    'App giao đồ': 'GrabExpress',
    'Online (Shopee / Zalo)': 'Shopee Express (SPX)',
  };

  const promoReasonsPool = [
    'KM Giờ vàng 10%',
    'KM Khách thân thiết 15%',
    'KM Đơn từ 150k',
    'KM Combo tiết kiệm',
  ];

  const ticketNotesByGroup = {
    laundry_cleaning: [
      'Tách đồ trắng & màu, có vết ố cổ áo',
      'Giặt hấp nhẹ, treo móc bọc túi chống bụi',
      'Vệ sinh đế giày sneaker, khử mùi tinh dầu',
      'Đã giặt sấy sạch, gấp gọn thơm tho',
    ],
    electronics: [
      'Kiểm tra chân sạc & pin, máy lên nguồn bình thường',
      'Trầy viền nhẹ, test đầy đủ loa mic trước khi giao',
      'Đã thay linh kiện zin, dán tem bảo hành 12 tháng',
      'Vệ sinh sạch bụi, cài sẵn phần mềm theo yêu cầu',
    ],
    garage: [
      'Kiểm tra tiếng kêu gầm trước, báo giá trước khi thay',
      'Xe trầy nhẹ cản trước bên phải, đã chụp ảnh nhận xe',
      'Đã thay nhớt + lọc, kiểm tra áp suất 4 lốp',
      'Chờ khách nghiệm thu chạy thử trước khi bàn giao',
    ],
    wedding: [
      'Thử lại size váy trước ngày tiệc 3 ngày, kèm voan',
      'Kèm 2 vest + phụ kiện cài tóc, kiểm đủ khi trả',
      'Đã chỉnh sửa gấu váy theo số đo, hấp ủi phẳng',
      'Khách đã nhận đủ trang phục & phụ kiện ngày lễ',
    ],
    equipment_rental: [
      'Sensor sạch, kèm 2 pin zin + thẻ nhớ 64GB',
      'Cọc CCCD + 2.000.000đ, kiểm tra không trầy xước',
      'Đã kiểm đếm đủ phụ kiện tripod + túi chống sốc',
      'Đã nhận lại thiết bị nguyên vẹn và hoàn cọc',
    ],
  };
  const hasTicketFlow = Boolean(preset?.enableTicketFlow);
  const ticketCycle = ['received', 'processing', 'ready', 'returned'];
  const ticketReturnTimes = ['17:00', '18:30', '10:30', '15:00'];

  // 3. 150 Orders across 6 rolling calendar months (2 quarters), 7 weekdays x 4 time slots
  // Month distribution: M-5 (22), M-4 (24), M-3 (26), M-2 (28), M-1 (30), M-0 (20) = 150
  const monthOrderCounts = [22, 24, 26, 28, 30, 20];
  const fourTimeSlots = [
    [
      { hour: 8, minute: 15 },
      { hour: 9, minute: 40 },
    ], // Sáng (07:30–10:59)
    [
      { hour: 11, minute: 30 },
      { hour: 12, minute: 45 },
    ], // Trưa (11:00–13:59)
    [
      { hour: 14, minute: 30 },
      { hour: 16, minute: 15 },
    ], // Chiều (14:00–17:59)
    [
      { hour: 18, minute: 45 },
      { hour: 20, minute: 20 },
    ], // Tối (18:00–21:30)
  ];

  // Deterministic cohort customer schedule by month index (0..5) covering 30/60/90-day windows
  const cohortScheduleByMonth = [
    [0, 1, 0, 1, 0, 1],       // M-5: CUS-0 & CUS-1 join & repeat inside M-5
    [2, 3, 0, 1, 2, 3],       // M-4: CUS-2 & CUS-3 join; CUS-0 & CUS-1 repeat (+30d)
    [4, 5, 0, 1, 2, 3, 4],    // M-3: CUS-4 & CUS-5 join; CUS-0/1 (+60-90d), CUS-2/3 (+30d)
    [6, 7, 1, 2, 3, 4, 5, 6], // M-2: CUS-6 & CUS-7 join; CUS-1 (+90d), CUS-2/3 (+60d), CUS-4/5 (+30d)
    [8, 9, 0, 2, 3, 4, 5, 6, 7, 8], // M-1: CUS-8/9 join; multi-window repeats
    [10, 11, 0, 1, 4, 5, 7, 8, 10], // M-0: CUS-10/11 join; repeats across recent & long cohorts
  ];

  const orderSpecs = [];
  rollingMonths.forEach((m, mIdx) => {
    const count = monthOrderCounts[mIdx] || 25;
    for (let k = 0; k < count; k += 1) {
      let day;
      if (mIdx === 5) {
        if (k >= count - 8) {
          day = m.maxDay;
        } else {
          const span = Math.max(1, m.maxDay - 1);
          day = Math.min(m.maxDay, 1 + Math.floor((k * span) / Math.max(1, count - 8)));
        }
      } else if (mIdx === 4 && k >= count - 4) {
        day = Math.max(1, m.maxDay - (count - 1 - k));
      } else {
        const usableMax = mIdx === 4 ? Math.max(1, m.maxDay - 4) : m.maxDay;
        const usableCount = mIdx === 4 ? count - 4 : count;
        day = Math.min(usableMax, 1 + Math.floor((k * usableMax) / Math.max(1, usableCount)));
      }
      orderSpecs.push({ m, mIdx, k, day });
    }
  });

  const ordersDesc = orderSpecs.map((spec, rawIdx) => {
    const { m, mIdx, k, day } = spec;
    const slotGroup = fourTimeSlots[(k + mIdx) % 4];
    const slotChoice = slotGroup[(k + Math.floor(rng() * 2)) % slotGroup.length];
    const dt = makeDateMeta(m.year, m.month, day, slotChoice.hour, slotChoice.minute);
    const daysAgo = dt.daysAgo;

    const item1 = sellable[(rawIdx + mIdx) % sellable.length];
    const item2 = rawIdx % 3 === 0 ? sellable[(rawIdx + 2) % sellable.length] : null;
    const qtyMult = mIdx >= 4 ? 1 : 0;
    const qty1 = 1 + ((rawIdx + qtyMult) % 3);
    const qty2 = item2 ? 1 + ((rawIdx + 1) % 2) : 0;
    const items = [
      { id: item1.id, name: item1.name, price: item1.price, qty: qty1 },
      ...(item2 ? [{ id: item2.id, name: item2.name, price: item2.price, qty: qty2 }] : []),
    ];
    const subtotal = items.reduce((sum, it) => sum + it.price * it.qty, 0);
    const applyPromo = rawIdx % 4 === 0;
    const discount = applyPromo ? Math.max(5000, Math.round((subtotal * 0.08) / 1000) * 1000) : 0;
    const discountReason = applyPromo ? promoReasonsPool[Math.floor(rawIdx / 4) % promoReasonsPool.length] : '';
    const total = Math.max(0, subtotal - discount);

    const isWalkIn = k % 5 === 4;
    const cohortPool = cohortScheduleByMonth[mIdx] || [0];
    const custIdx = cohortPool[k % cohortPool.length] % customers.length;
    const cust = isWalkIn ? null : customers[custIdx];
    const custId = cust ? `CUS-${910001 + custIdx}` : '';
    const channel = channels[(rawIdx + mIdx) % channels.length];
    const isMarketplaceChannel = /Shopee|TikTok|Lazada|Grab|Food|App giao đồ|Online/i.test(channel);

    let paymentMethod = 'cash';
    if ((supportsShipping || isMarketplaceChannel) && rawIdx % 5 === 1) paymentMethod = 'cod';
    else if (rawIdx % 5 === 2) paymentMethod = 'vietqr';
    else if (rawIdx % 5 === 3) paymentMethod = 'split';
    else if (rawIdx % 9 === 4) paymentMethod = 'debt';

    const splitCashAmount = paymentMethod === 'split' ? Math.round((total * 0.4) / 1000) * 1000 : 0;
    const splitQrAmount = paymentMethod === 'split' ? total - splitCashAmount : 0;
    const debtAmount = paymentMethod === 'debt' ? total : 0;

    let shippingStatus = 'completed';
    let codStatus = 'none';
    let expectedCodDate = '';
    const carrier = carrierByChannel[channel] || (paymentMethod === 'cod' ? 'GHTK' : '');
    let trackingCode = '';
    const platformFee = isMarketplaceChannel ? Math.max(2000, Math.round((total * 0.07) / 500) * 500) : 0;

    if (paymentMethod === 'cod' || isMarketplaceChannel || (supportsShipping && /Zalo|Giao/i.test(channel))) {
      trackingCode = `FDL${cc}${String(8201 + rawIdx).padStart(5, '0')}`;
      if (daysAgo === 0) {
        shippingStatus = rawIdx % 2 === 0 ? 'new' : 'shipping';
        if (paymentMethod === 'cod') {
          codStatus = 'pending';
          expectedCodDate = fmtDate(-3).iso;
        }
      } else if (daysAgo <= 3) {
        shippingStatus = 'shipping';
        if (paymentMethod === 'cod') {
          codStatus = 'pending';
          expectedCodDate = fmtDate(1).iso; // overdue COD
        }
      } else {
        shippingStatus = 'completed';
        if (paymentMethod === 'cod') {
          codStatus = 'received';
          expectedCodDate = fmtDate(Math.max(0, daysAgo - 2)).iso;
        }
      }
    }

    const ticketFields =
      hasTicketFlow && daysAgo <= 6
        ? (() => {
            const ticketStatus =
              daysAgo === 0
                ? ticketCycle[rawIdx % 3]
                : ticketCycle[2 + (rawIdx % 2)];
            const retDt = fmtDate(ticketStatus === 'returned' ? daysAgo : daysAgo - 1);
            const notesPool = ticketNotesByGroup[l1Key] || ticketNotesByGroup.laundry_cleaning;
            return {
              ticketStatus,
              returnDate: retDt.dateStr,
              returnTime: ticketReturnTimes[rawIdx % ticketReturnTimes.length],
              conditionNotes: notesPool[rawIdx % notesPool.length],
            };
          })()
        : {};

    const emp = staff[rawIdx % staff.length];
    // Strict 6-digit XXX-XXXXXX IDs across all 150 orders: POS-82{cc}01..99 and POS-83{cc}01..51
    const orderId =
      rawIdx < 99
        ? `POS-82${cc}${String(rawIdx + 1).padStart(2, '0')}`
        : `POS-83${cc}${String(rawIdx - 98).padStart(2, '0')}`;

    return {
      id: orderId,
      table: cust ? cust.name : 'Khách lẻ',
      ...(cust ? { customerId: custId, customerName: cust.name, customerPhone: cust.phone } : { customerName: 'Khách lẻ' }),
      channel,
      ...(carrier ? { carrier } : {}),
      ...(trackingCode ? { trackingCode } : {}),
      ...(platformFee > 0 ? { platformFee } : {}),
      shippingStatus,
      paymentMethod,
      codStatus,
      ...(expectedCodDate ? { expectedCodDate } : {}),
      ...(debtAmount > 0 ? { debtAmount, status: 'unpaid' } : { status: 'completed' }),
      ...ticketFields,
      splitCashAmount,
      splitQrAmount,
      items,
      subtotal,
      discount,
      ...(discountReason ? { discountReason, note: discountReason } : {}),
      total,
      cashierId: emp?.id || '',
      cashierName: emp?.name || '',
      date: dt.iso,
      dateStr: dt.dateStr,
      timeStr: dt.timeStr,
      createdAt: dt.ts,
    };
  });
  const orders = ordersDesc.reverse();

  // 4. 35 Cashbook & Debt entries across all 6 months:
  //    - 18 monthly fixed expenses (Mặt bằng, Lương, Điện nước × 6 months)
  //    - 9 variable expenses (Nguyên liệu / Nhập hàng, Marketing, Phí sàn)
  //    - 4 debt collection / COD / deposit 'in' entries
  //    - 2 customer DEB- + 2 supplier SUP- debt entries
  const cashbook = [];
  let cbSeq = 1;
  const nextTxnId = () => `TXN-61${cc}${String(cbSeq++).padStart(2, '0')}`;
  const nextDebId = () => `DEB-61${cc}${String(cbSeq++).padStart(2, '0')}`;
  const nextSupId = () => `SUP-71${cc}${String(cbSeq++).padStart(2, '0')}`;

  rollingMonths.forEach((m, mIdx) => {
    const dtRent = makeDateMeta(m.year, m.month, Math.min(m.maxDay, 5), 9, 0);
    const dtUtil = makeDateMeta(m.year, m.month, Math.min(m.maxDay, 15), 10, 30);
    const dtPay = makeDateMeta(m.year, m.month, Math.min(m.maxDay, 25), 17, 0);

    cashbook.push(
      {
        id: nextTxnId(),
        type: 'out',
        expenseGroup: 'Mặt bằng',
        category: 'C04 - Mặt bằng',
        title: `Tiền thuê mặt bằng & kho bãi (T${m.mm}/${m.year})`,
        partner: 'Chủ mặt bằng',
        amount: 6500000 + seed.catIdx * 200000,
        paymentMethod: 'vietqr',
        date: dtRent.dateStr,
        time: dtRent.timeStr,
        createdAt: dtRent.ts,
      },
      {
        id: nextTxnId(),
        type: 'out',
        expenseGroup: 'Điện nước',
        category: 'C07 - Điện nước',
        title: `Tiền điện, nước & Internet (T${m.mm}/${m.year})`,
        partner: 'EVN & VNPT',
        amount: 1380000 + seed.catIdx * 40000 + mIdx * 35000,
        paymentMethod: 'vietqr',
        date: dtUtil.dateStr,
        time: dtUtil.timeStr,
        createdAt: dtUtil.ts,
      },
      {
        id: nextTxnId(),
        type: 'out',
        expenseGroup: 'Nhân viên',
        category: 'C06 - Nhân viên',
        title: `Chi lương nhân sự & phụ cấp (T${m.mm}/${m.year})`,
        partner: staff[0]?.name || 'Nhân sự',
        amount: 4200000 + seed.catIdx * 100000 + mIdx * 150000,
        paymentMethod: 'vietqr',
        date: dtPay.dateStr,
        time: dtPay.timeStr,
        createdAt: dtPay.ts,
      }
    );

    if ([0, 2, 4, 5].includes(mIdx)) {
      const dtMat = makeDateMeta(m.year, m.month, Math.min(m.maxDay, 10), 8, 30);
      cashbook.push({
        id: nextTxnId(),
        type: 'out',
        expenseGroup: 'Nhập hàng',
        category: 'C01 - Nhập hàng',
        title: `Nhập nguyên liệu & hàng hóa định kỳ từ ${suppliers[0]} (T${m.mm})`,
        partner: suppliers[0],
        amount: 2650000 + seed.catIdx * 100000 + mIdx * 180000,
        paymentMethod: 'vietqr',
        date: dtMat.dateStr,
        time: dtMat.timeStr,
        createdAt: dtMat.ts,
      });
    }

    if ([1, 3, 5].includes(mIdx)) {
      const dtMkt = makeDateMeta(m.year, m.month, Math.min(m.maxDay, 18), 14, 15);
      cashbook.push({
        id: nextTxnId(),
        type: 'out',
        expenseGroup: 'Marketing',
        category: 'C02 - Quảng cáo',
        title: `Chạy quảng cáo & khuyến mãi thu hút khách (T${m.mm})`,
        partner: 'Meta / TikTok Ads',
        amount: 750000 + mIdx * 90000,
        paymentMethod: 'vietqr',
        date: dtMkt.dateStr,
        time: dtMkt.timeStr,
        createdAt: dtMkt.ts,
      });
    }

    if ([4, 5].includes(mIdx)) {
      const dtFee = makeDateMeta(m.year, m.month, Math.min(m.maxDay, 20), 15, 30);
      cashbook.push({
        id: nextTxnId(),
        type: 'out',
        expenseGroup: 'Phí sàn',
        category: 'C05 - Phí sàn',
        title: `Phí sàn & Chiết khấu kênh giao hàng Shopee / GrabFood (T${m.mm})`,
        partner: 'Shopee / GrabFood',
        amount: 460000 + mIdx * 40000,
        paymentMethod: 'vietqr',
        date: dtFee.dateStr,
        time: dtFee.timeStr,
        createdAt: dtFee.ts,
      });
    }
  });

  // 4 'in' entries (debt collection, COD settlement, deposit)
  const dtIn1 = makeDateMeta(rollingMonths[3].year, rollingMonths[3].month, Math.min(rollingMonths[3].maxDay, 21), 15, 20);
  const dtIn2 = makeDateMeta(rollingMonths[4].year, rollingMonths[4].month, Math.min(rollingMonths[4].maxDay, 22), 16, 10);
  const dtIn3 = fmtDate(1, 14, 45);
  const dtIn4 = fmtDate(0, 9, 45);
  cashbook.push(
    {
      id: nextTxnId(),
      type: 'in',
      category: 'T02 - Thu nợ khách',
      title: `${customers[0].name} thanh toán công nợ đơn trước`,
      partner: customers[0].name,
      phone: customers[0].phone,
      amount: 420000,
      paymentMethod: 'vietqr',
      date: dtIn1.dateStr,
      time: dtIn1.timeStr,
      createdAt: dtIn1.ts,
    },
    {
      id: nextTxnId(),
      type: 'in',
      category: 'T03 - Tiền cọc',
      title: `Thu tiền cọc đặt trước từ ${customers[1].name}`,
      partner: customers[1].name,
      phone: customers[1].phone,
      amount: 500000,
      paymentMethod: 'cash',
      date: dtIn2.dateStr,
      time: dtIn2.timeStr,
      createdAt: dtIn2.ts,
    },
    {
      id: nextTxnId(),
      type: 'in',
      category: 'T02 - Thu nợ khách',
      title: `${customers[3].name} tất toán công nợ định kỳ`,
      partner: customers[3].name,
      phone: customers[3].phone,
      amount: 640000,
      paymentMethod: 'cash',
      date: dtIn3.dateStr,
      time: dtIn3.timeStr,
      createdAt: dtIn3.ts,
    },
    {
      id: nextTxnId(),
      type: 'in',
      category: 'T01 - Nhận COD',
      title: supportsShipping ? 'Đối soát tiền COD đơn giao thành công' : `Hoàn tiền chiết khấu từ ${suppliers[0]}`,
      partner: supportsShipping ? 'ĐVVC / Sàn TMĐT' : suppliers[0],
      amount: 780000,
      paymentMethod: 'vietqr',
      date: dtIn4.dateStr,
      time: dtIn4.timeStr,
      createdAt: dtIn4.ts,
    }
  );

  // 2 Customer DEB- + 2 Supplier SUP- entries
  const dtDeb1 = fmtDate(0, 10, 20);
  const dtDeb2 = fmtDate(12, 17, 15);
  const dtSup1 = fmtDate(1, 9, 15);
  const dtSup2 = fmtDate(19, 14, 20);
  cashbook.push(
    {
      id: nextDebId(),
      type: 'debt',
      debtType: 'customer',
      title: `Ghi nợ đơn ${sellable[0]?.name || 'hàng hóa'}`,
      partner: customers[0].name,
      phone: customers[0].phone,
      amount: Math.max(180000, (sellable[0]?.price || 100000) * 2),
      paymentMethod: 'debt',
      date: dtDeb1.dateStr,
      time: dtDeb1.timeStr,
      createdAt: dtDeb1.ts,
    },
    {
      id: nextDebId(),
      type: 'debt',
      debtType: 'customer',
      title: `Khách quen ${customers[2].name} hẹn chuyển khoản`,
      partner: customers[2].name,
      phone: customers[2].phone,
      amount: Math.max(240000, (sellable[1]?.price || 120000) * 2),
      paymentMethod: 'debt',
      date: dtDeb2.dateStr,
      time: dtDeb2.timeStr,
      createdAt: dtDeb2.ts,
    },
    {
      id: nextSupId(),
      type: 'debt',
      debtType: 'supplier',
      title: `Nhập hàng ${sellable[4]?.name || 'lô mới'} ghi nợ NCC`,
      partner: suppliers[0],
      amount: Math.max(450000, (sellable[4]?.cost || 100000) * 5),
      paymentMethod: 'debt',
      date: dtSup1.dateStr,
      time: dtSup1.timeStr,
      createdAt: dtSup1.ts,
    },
    {
      id: nextSupId(),
      type: 'debt',
      debtType: 'supplier',
      title: `Công nợ nhập nguyên liệu ${materials[0]?.name || 'vật tư'}`,
      partner: suppliers[1] || suppliers[0],
      amount: Math.max(520000, (materials[0]?.cost || 80000) * 6),
      paymentMethod: 'debt',
      date: dtSup2.dateStr,
      time: dtSup2.timeStr,
      createdAt: dtSup2.ts,
    }
  );
  cashbook.reverse();

  // 5. 12 Stock-In slips (STK-41{cc}01..12 — 2/month across 6 months)
  const stockIns = [];
  let stkIdx = 0;
  rollingMonths.forEach((m, mIdx) => {
    const pairs = [
      { target: sellable[mIdx % sellable.length] || sellable[0], qty: 14 + (mIdx % 3) * 4, sup: suppliers[0], payMode: 'transfer', day: Math.min(m.maxDay, 8) },
      { target: materials[mIdx % materials.length] || sellable[1] || sellable[0], qty: 20 + (mIdx % 2) * 5, sup: suppliers[1] || suppliers[0], payMode: mIdx % 3 === 1 ? 'debt' : 'cash', day: Math.min(m.maxDay, 20) },
    ];
    pairs.forEach((p, pIdx) => {
      stkIdx += 1;
      const dt = makeDateMeta(m.year, m.month, p.day, 9 + pIdx * 2, 10);
      const target = p.target || sellable[0];
      const unitCost = Number(target.cost) || 50000;
      const totalAmount = unitCost * p.qty;
      stockIns.push({
        id: `STK-41${cc}${String(stkIdx).padStart(2, '0')}`,
        slipType: 'NHAP',
        warehouseName: 'Kho chính cửa hàng',
        productId: target.id,
        productName: target.name,
        unit: target.unit,
        qty: p.qty,
        deltaQty: p.qty,
        unitCost,
        totalCost: totalAmount,
        totalAmount,
        supplier: p.sup,
        payMode: p.payMode,
        paidAmount: p.payMode === 'debt' ? 0 : totalAmount,
        debtAmount: p.payMode === 'debt' ? totalAmount : 0,
        date: dt.dateStr,
        dateStr: dt.dateStr,
        timeStr: dt.fullTimeStr,
        createdAt: dt.ts,
      });
    });
  });
  stockIns.reverse();

  // 6. 18 Shifts (SHF-31{cc}01..18 — 3/month across 6 months; newest today is open)
  const shifts = [];
  let shfIdx = 0;
  rollingMonths.forEach((m, mIdx) => {
    const shiftDays = [
      Math.min(m.maxDay, 6),
      Math.min(m.maxDay, 16),
      mIdx === 5 ? m.maxDay : Math.min(m.maxDay, 26),
    ];
    shiftDays.forEach((sDay, sIdx) => {
      shfIdx += 1;
      const isOpen = mIdx === 5 && sIdx === 2;
      const isClosed = !isOpen;
      const dt = makeDateMeta(m.year, m.month, sDay, sIdx % 2 === 0 ? 8 : 14, 0);
      const openAmt = 500000;
      const dayOrds = orders.filter((o) => o.dateStr === dt.dateStr);
      const dayCash = dayOrds
        .filter((o) => o.paymentMethod === 'cash')
        .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
      const dayQr = dayOrds
        .filter((o) => o.paymentMethod === 'vietqr' || o.paymentMethod === 'split')
        .reduce((sum, o) => sum + (Number(o.splitQrAmount || o.total) || 0), 0);
      const cashSales = isClosed ? (dayCash || 650000 + shfIdx * 45000) : dayCash;
      const qrSales = isClosed ? (dayQr || 820000 + shfIdx * 55000) : dayQr;
      const expectedCash = openAmt + cashSales;
      const diff = isClosed ? (shfIdx % 6 === 3 ? -15000 : 0) : undefined;
      const emp = staff[(mIdx + sIdx) % staff.length];
      shifts.push({
        id: `SHF-31${cc}${String(shfIdx).padStart(2, '0')}`,
        staffId: emp?.id || '',
        staffName: emp?.name || 'Nhân viên ca',
        shiftSlot: sIdx % 2 === 0 ? 'Ca Sáng (08:00–14:00)' : 'Ca Chiều (14:00–21:30)',
        slot: sIdx % 2 === 0 ? 'Sáng' : 'Chiều',
        area: seed.area || 'Quầy chính',
        openingCash: openAmt,
        openCash: openAmt,
        cashSales,
        qrSales,
        expectedCash,
        closingCash: isClosed ? expectedCash + diff : undefined,
        diff,
        checklistDoneIds: isClosed
          ? ['CHKL-100001', 'CHKL-100002', 'CHKL-100003', 'CHKL-100004', 'CHKL-100005']
          : ['CHKL-100001', 'CHKL-100002'],
        status: isClosed ? 'closed' : 'open',
        date: dt.iso,
        dateStr: dt.dateStr,
        openedAtStr: `${dt.dateStr} ${sIdx % 2 === 0 ? '08:00' : '14:00'}`,
        closedAtStr: isClosed ? `${dt.dateStr} 21:30` : '',
        createdAt: dt.ts,
      });
    });
  });
  shifts.reverse();

  // 7. 6 Attendance records (ATD-61{cc}01..06)
  const attendance = [
    {
      id: `ATD-61${cc}01`,
      staffId: staff[0]?.id,
      staffName: staff[0]?.name,
      shiftId: shifts[0]?.id,
      date: fmtDate(0).iso,
      dateStr: fmtDate(0).dateStr,
      shiftName: 'Ca Sáng (08:00–14:00)',
      checkIn: '07:55',
      checkOut: '',
      hours: 0,
      otHours: 0,
      note: 'Đang trực ca hiện tại',
      status: 'working',
    },
    {
      id: `ATD-61${cc}02`,
      staffId: staff[1]?.id || staff[0]?.id,
      staffName: staff[1]?.name || staff[0]?.name,
      shiftId: shifts[1]?.id,
      date: fmtDate(1).iso,
      dateStr: fmtDate(1).dateStr,
      shiftName: 'Ca Chiều (14:00–22:00)',
      checkIn: '13:56',
      checkOut: '22:10',
      hours: 8.2,
      otHours: 0.5,
      note: 'Hoàn tất bàn giao ca',
      status: 'checked_out',
    },
    {
      id: `ATD-61${cc}03`,
      staffId: staff[0]?.id,
      staffName: staff[0]?.name,
      date: fmtDate(1).iso,
      dateStr: fmtDate(1).dateStr,
      shiftName: 'Ca Sáng (08:00–14:00)',
      checkIn: '07:58',
      checkOut: '14:05',
      hours: 6.1,
      otHours: 0,
      note: 'Đúng giờ',
      status: 'checked_out',
    },
    {
      id: `ATD-61${cc}04`,
      staffId: staff[2]?.id || staff[0]?.id,
      staffName: staff[2]?.name || staff[0]?.name,
      date: fmtDate(2).iso,
      dateStr: fmtDate(2).dateStr,
      shiftName: 'Ca Chiều (14:00–22:00)',
      checkIn: '14:00',
      checkOut: '22:30',
      hours: 8.5,
      otHours: 0.5,
      note: 'Hỗ trợ kiểm kho cuối ngày',
      status: 'checked_out',
    },
    {
      id: `ATD-61${cc}05`,
      staffId: staff[1]?.id || staff[0]?.id,
      staffName: staff[1]?.name || staff[0]?.name,
      date: fmtDate(2).iso,
      dateStr: fmtDate(2).dateStr,
      shiftName: 'Ca Sáng (08:00–17:00)',
      checkIn: '08:00',
      checkOut: '17:00',
      hours: 9.0,
      otHours: 1,
      note: 'Tăng ca 1h',
      status: 'checked_out',
    },
    {
      id: `ATD-61${cc}06`,
      staffId: staff[0]?.id,
      staffName: staff[0]?.name,
      date: fmtDate(3).iso,
      dateStr: fmtDate(3).dateStr,
      shiftName: 'Ca Sáng (08:00–14:00)',
      checkIn: '07:52',
      checkOut: '14:00',
      hours: 6.1,
      otHours: 0,
      note: 'Đúng giờ',
      status: 'checked_out',
    },
  ];

  const roster = {
    'Sáng_T2': staff[0]?.name || '',
    'Chiều_T2': staff[1]?.name || '',
    'Sáng_T3': staff[0]?.name || '',
    'Chiều_T3': staff[2]?.name || '',
    'Sáng_T4': staff[1]?.name || '',
    'Chiều_T4': staff[2]?.name || '',
    'Sáng_T5': staff[0]?.name || '',
    'Chiều_T5': staff[1]?.name || '',
    'Sáng_T6': staff[0]?.name || '',
    'Chiều_T6': staff[2]?.name || '',
  };

  const tagDemo = (list) => (list || []).map((x) => ({ ...x, isDemo: true }));
  return {
    products: tagDemo(products),
    orders: tagDemo(orders),
    cashbook: tagDemo(cashbook),
    shifts: tagDemo(shifts),
    stockIns: tagDemo(stockIns),
    staff: tagDemo(staff),
    roster,
    attendance: tagDemo(attendance),
  };
}

function resolveCanonicalSeedKey(industryId = 'retail_fnb') {
  const resolved = resolveIndustryPreset(industryId || 'retail_fnb');
  if (resolved?.l1Id && SEED_CATALOG_27[resolved.l1Id]) return resolved.l1Id;
  if (resolved?.demoBaseId && SEED_CATALOG_27[resolved.demoBaseId]) return resolved.demoBaseId;
  if (resolved?.id && SEED_CATALOG_27[resolved.id]) return resolved.id;
  const norm = normalizeIndustryId(industryId);
  if (SEED_CATALOG_27[norm]) return norm;
  return 'retail_fnb';
}

export function getExtraDemoCollections(industryId = 'retail_fnb') {
  const l1Key = resolveCanonicalSeedKey(industryId);
  const preset = resolveIndustryPreset(industryId || l1Key);
  const seed = SEED_CATALOG_27[l1Key] || SEED_CATALOG_27.retail_fnb;
  const catalogs = getDefaultCatalogs(industryId || l1Key, {});
  const productCategories = (catalogs.productCategories || []).map((name, idx) => ({
    id: `CAT-${910001 + idx}`,
    name,
    sortOrder: idx + 1,
    active: true,
  }));

  const isServiceInd = [
    'spa_salon',
    'medical_clinic',
    'wedding',
    'rental',
    'equipment_rental',
    'garage',
    'sports_fitness',
  ].includes(l1Key);
  const isEcomInd = l1Key === 'retail_general' || industryId === 'ecom';

  const optionGroups = isEcomInd
    ? [
        {
          id: 'OPT-910001',
          name: 'Quy cách đóng gói / Quà tặng',
          multiSelect: true,
          required: false,
          options: [
            { id: 'opt_giftbox', name: 'Hộp quà tặng + Ruy băng', priceDelta: 15000 },
            { id: 'opt_card', name: 'Thiệp viết tay theo yêu cầu', priceDelta: 5000 },
            { id: 'opt_shockproof', name: 'Bọc chống sốc 3 lớp', priceDelta: 0 },
          ],
          active: true,
        },
        {
          id: 'OPT-910002',
          name: 'Phân loại / Tông màu',
          multiSelect: false,
          required: false,
          options: [
            { id: 'opt_pastel', name: 'Tông Pastel hỗn hợp', priceDelta: 0 },
            { id: 'opt_festive', name: 'Tông Đỏ – Vàng lễ hội', priceDelta: 0 },
          ],
          active: true,
        },
      ]
    : isServiceInd
    ? [
        {
          id: 'OPT-910001',
          name: 'Gói kèm / Phụ thu dịch vụ',
          multiSelect: true,
          required: false,
          options: [
            { id: 'opt_vip', name: 'Phòng VIP / Riêng tư', priceDelta: 50000 },
            { id: 'opt_home', name: 'Phục vụ tận nơi', priceDelta: 100000 },
          ],
          active: true,
        },
      ]
    : [
        {
          id: 'OPT-910001',
          name: 'Kích cỡ / Quy cách',
          multiSelect: false,
          required: true,
          options: [
            { id: 'opt_m', name: 'Tiêu chuẩn', priceDelta: 0 },
            { id: 'opt_l', name: 'Cỡ lớn / Đóng gói thêm', priceDelta: 10000 },
          ],
          active: true,
        },
        {
          id: 'OPT-910002',
          name: 'Dịch vụ kèm thêm',
          multiSelect: true,
          required: false,
          options: [
            { id: 'opt_gift', name: 'Gói quà / Đóng thùng', priceDelta: 15000 },
            { id: 'opt_fast', name: 'Ưu tiên chuẩn bị nhanh', priceDelta: 10000 },
          ],
          active: true,
        },
      ];

  const todayIso = new Date().toISOString().slice(0, 10);
  const tomorrowIso = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const staffPool = seed.staff || DEMO_STAFF;
  const custPool = seed.customers || DEFAULT_CUSTOMERS_POOL;
  const summaries = seed.bookingSummaries || seed.bookings || [
    `Đặt trước sản phẩm ${preset.name}`,
    'Lịch hẹn tư vấn & chốt đơn',
    'Khách quen đặt lịch ghé cửa hàng',
    'Đơn hẹn giao nhận đúng giờ',
  ];

  const bookings = summaries.slice(0, 5).map((summary, idx) => {
    const cust = custPool[idx % custPool.length];
    const emp = staffPool[idx % staffPool.length];
    const depositAmount = idx % 2 === 0 ? 200000 + idx * 100000 : 0;
    const status = idx === 0 ? 'confirmed' : idx === 1 ? 'pending' : idx === 2 ? 'confirmed' : idx === 3 ? 'arrived' : 'pending';
    const times = ['09:30', '14:30', '16:00', '18:00', '19:30'];
    const fnbTables = ['Bàn 04', 'Mang về', 'Bàn 02', 'Bàn 08', 'VIP 01'];
    return {
      id: `BOK-${910001 + idx}`,
      customerName: cust.name,
      customerPhone: cust.phone,
      date: idx < 2 ? todayIso : tomorrowIso,
      time: times[idx % times.length],
      serviceSummary: summary,
      ...(l1Key === 'retail_fnb' ? { tableName: fnbTables[idx % fnbTables.length] } : {}),
      items: [],
      staffId: emp?.id || 'EMP-200001',
      staffName: emp?.name || 'Nhân viên phụ trách',
      depositAmount,
      ...(depositAmount > 0 ? { depositTxnId: `TXN-${910001 + idx}` } : {}),
      status,
      note: 'Lịch hẹn mẫu theo ngành',
    };
  });

  const seededAllProducts = buildSeededProducts(seed.catIdx, seed.products, seed.materials, seed.semis);
  const seededSellables = seededAllProducts.filter((p) => !p.isMaterial && !p.isSemiFinished);
  const firstProd = seededSellables[0] || seededAllProducts[0];
  const secondProd = seededSellables[1] || seededAllProducts[1];
  const thirdProd = seededSellables[2] || seededAllProducts[2] || secondProd;
  const fourthProd = seededSellables[3] || seededSellables[0];
  const packageProducts = seededAllProducts.filter((p) => !p.isMaterial && !p.isSemiFinished && resolveProductSessionCount(p) >= 2);
  const todayVn = todayIso.split('-').reverse().join('/');

  const customerPartners = custPool.slice(0, 12).map((cust, idx) => {
    const cusId = `CUS-${910001 + idx}`;
    const pkgProd = packageProducts.length > 0 ? packageProducts[idx % packageProducts.length] : null;
    const shouldSeedPkg = Boolean((preset?.enableSessionPackages || l1Key === 'retail_fnb') && pkgProd && idx < 3);
    const totalSessions = shouldSeedPkg ? resolveProductSessionCount(pkgProd) : 0;
    const usedSessions = shouldSeedPkg ? Math.min(totalSessions - 1, idx + 1) : 0;
    const validityDays = Number(pkgProd?.sessionValidityDays || 180) || 180;
    const sessionPackages = shouldSeedPkg
      ? [
          {
            id: `PKG-${910001 + idx}`,
            productId: pkgProd.id,
            packageName: pkgProd.name,
            totalSessions,
            usedSessions,
            purchasedAt: todayIso,
            purchasedDateStr: todayVn,
            expiryDate: computeSessionExpiryIso(todayIso, validityDays),
            orderId: `POS-91000${idx + 1}`,
            status: 'active',
          },
        ]
      : [];

    const createdDateStr = idx === 2 ? formatRelativeDay(22).dateStr : todayVn;
    return {
      id: cusId,
      kind: 'customer',
      name: cust.name,
      phone: cust.phone,
      customerGroup: idx < 2 ? 'Khách VIP' : idx < 6 ? 'Khách thân thiết' : 'Khách lẻ',
      totalSpent: 1850000 + idx * 450000,
      debtBalance: idx === 0 ? 180000 : idx === 2 ? 240000 : 0,
      loyaltyPoints: 25 + idx * 15,
      sessionPackages,
      createdAtStr: createdDateStr,
      updatedAtStr: todayVn,
    };
  });

  const baseSuppliers = seed.suppliers || ['Nhà cung cấp chính', 'Đại lý phân phối', 'Kho tổng vật tư'];
  const extraSupplierFallbacks = [
    `NCC Bao Bì & Đóng Gói ${preset.name}`,
    'Tổng Kho Phụ Liệu & Vật Tư Miền Nam',
    'Đại Lý Giao Hàng & Hậu Cần Nội Thành',
  ];
  const mergedSupplierNames = Array.from(new Set([...baseSuppliers, ...extraSupplierFallbacks])).slice(0, 6);
  const supplierPartners = mergedSupplierNames.map((supName, idx) => ({
    id: `SUP-${910001 + idx}`,
    kind: 'supplier',
    name: supName,
    phone: `028${String(38100100 + idx * 11111).slice(0, 8)}`,
    totalSpent: 4200000 + idx * 1150000,
    debtBalance: idx === 0 ? 450000 : idx === 1 ? 520000 : 0,
    note: 'Nhà cung cấp định kỳ',
    createdAtStr: idx === 1 ? formatRelativeDay(35).dateStr : todayVn,
    updatedAtStr: todayVn,
  }));

  const partners = [...customerPartners, ...supplierPartners];

  const combos = [
    firstProd && secondProd
      ? {
          id: 'CMB-910001',
          name: `Combo ${firstProd.name} + ${secondProd.name}`,
          price: Math.max(0, Math.round(((firstProd.price + secondProd.price) * 0.9) / 1000) * 1000),
          items: [
            { productId: firstProd.id, name: firstProd.name, qty: 1 },
            { productId: secondProd.id, name: secondProd.name, qty: 1 },
          ],
          active: true,
        }
      : null,
    secondProd && thirdProd
      ? {
          id: 'CMB-910002',
          name: `Combo Tiết Kiệm ${secondProd.name} + ${thirdProd.name}`,
          price: Math.max(0, Math.round(((secondProd.price + thirdProd.price) * 0.88) / 1000) * 1000),
          items: [
            { productId: secondProd.id, name: secondProd.name, qty: 1 },
            { productId: thirdProd.id, name: thirdProd.name, qty: 1 },
          ],
          active: true,
        }
      : null,
    firstProd && fourthProd
      ? {
          id: 'CMB-910003',
          name: `Combo Nhóm 2 Phần (${firstProd.name})`,
          price: Math.max(0, Math.round(((firstProd.price * 2 + fourthProd.price) * 0.85) / 1000) * 1000),
          items: [
            { productId: firstProd.id, name: firstProd.name, qty: 2 },
            { productId: fourthProd.id, name: fourthProd.name, qty: 1 },
          ],
          active: true,
        }
      : null,
  ].filter(Boolean);

  const promotions = [
    {
      id: 'PRM-910001',
      label: 'Giờ vàng (-10%)',
      type: 'percent',
      val: 10,
      target: 'Toàn đơn hàng',
      minOrder: 0,
      reason: 'KM Giờ vàng 10%',
      active: true,
      status: 'active',
    },
    {
      id: 'PRM-910002',
      label: 'Khách thân thiết (-15%)',
      type: 'percent',
      val: 15,
      target: 'Khách VIP / Sỉ',
      minOrder: 100000,
      reason: 'KM Khách thân thiết 15%',
      active: true,
      status: 'active',
    },
    {
      id: 'PRM-910003',
      label: 'Ưu đãi đơn từ 150k (-20.000đ)',
      type: 'amount',
      val: 20000,
      target: 'Toàn đơn hàng',
      minOrder: 150000,
      reason: 'KM Đơn từ 150k',
      active: true,
      status: 'active',
    },
    {
      id: 'PRM-910004',
      label: 'Combo tiết kiệm (-15.000đ)',
      type: 'amount',
      val: 15000,
      target: 'Theo Nhóm SP',
      minOrder: 50000,
      reason: 'KM Combo tiết kiệm',
      active: true,
      status: 'active',
    },
  ];

  const priceBooks =
    l1Key === 'retail_fnb'
      ? [
          {
            id: 'PRB-910001',
            name: 'Tại quán (Giá chuẩn)',
            channel: 'Tại bàn',
            adjustPercent: 0,
            commissionPercent: 0,
            adjustmentType: 'percent',
            adjustmentVal: 0,
            active: true,
            isDefault: true,
          },
          {
            id: 'PRB-910002',
            name: 'GrabFood (+25% bù sàn)',
            channel: 'GrabFood',
            adjustPercent: 25,
            commissionPercent: 25,
            adjustmentType: 'percent',
            adjustmentVal: 25,
            active: true,
            isDefault: false,
          },
          {
            id: 'PRB-910003',
            name: 'ShopeeFood (+25% bù sàn)',
            channel: 'ShopeeFood',
            adjustPercent: 25,
            commissionPercent: 25,
            adjustmentType: 'percent',
            adjustmentVal: 25,
            active: true,
            isDefault: false,
          },
          {
            id: 'PRB-910004',
            name: 'Xanh SM (+20% bù sàn)',
            channel: 'Xanh SM',
            adjustPercent: 20,
            commissionPercent: 20,
            adjustmentType: 'percent',
            adjustmentVal: 20,
            active: true,
            isDefault: false,
          },
        ]
      : [
          {
            id: 'PRB-910001',
            name: 'Bảng giá Bán lẻ chuẩn',
            channel: seed.defaultChannel || 'Tại quầy (POS)',
            adjustmentType: 'percent',
            adjustmentVal: 0,
            active: true,
            isDefault: true,
          },
          {
            id: 'PRB-910002',
            name: 'Bảng giá Khách sỉ / Đặt nhóm',
            channel: 'Khách sỉ / Đại lý',
            adjustmentType: 'percent',
            adjustmentVal: -10,
            active: true,
            isDefault: false,
          },
        ];

  const cc = String(seed.catIdx).padStart(2, '0');
  const firstMat = seededAllProducts.find((p) => p.isMaterial) || seededAllProducts[0];
  const firstSemi = seededAllProducts.find((p) => p.isSemiFinished) || firstProd;
  const firstCust = customerPartners[0] || { id: 'CUS-910001', name: 'Chị Lan Anh', phone: '0908234561' };
  const secondCust = customerPartners[1] || { id: 'CUS-910002', name: 'Anh Minh Hoàng', phone: '0913445782' };
  const firstStaff = staffPool[0] || { id: 'EMP-200001', name: 'Nhân viên phụ trách' };

  const production_orders = [
    {
      id: `MFG-91${cc}01`,
      productId: l1Key === 'retail_fnb' ? firstSemi?.id || firstProd?.id || '' : firstProd?.id || '',
      productName: l1Key === 'retail_fnb' ? firstSemi?.name || 'Trà sữa nền / Cốt Trà Đen Ủ Sẵn (Lít)' : firstProd?.name || `Thành phẩm ${preset.name}`,
      unit: l1Key === 'retail_fnb' ? 'Nồi' : firstProd?.unit || 'Cái',
      outputUnit: l1Key === 'retail_fnb' ? 'Lít' : firstProd?.unit || 'Cái',
      qty: l1Key === 'retail_fnb' ? 1 : 10,
      ...(l1Key === 'retail_fnb' ? { yieldConversionFactor: 10, producedStockQty: 10 } : {}),
      status: 'completed',
      materials: firstMat
        ? [{ materialId: firstMat.id, materialName: firstMat.name, qtyNeeded: l1Key === 'retail_fnb' ? 0.8 : 5, unitCost: firstMat.cost || 0 }]
        : [],
      laborCost: l1Key === 'retail_fnb' ? 50000 : 120000,
      overheadCost: l1Key === 'retail_fnb' ? 20000 : 40000,
      wastageQty: 0.5,
      branchId: 'KHO-100001',
      staffName: firstStaff.name,
      dateStr: todayVn,
      date: todayIso,
      active: true,
    },
    {
      id: `MFG-91${cc}02`,
      productId: secondProd?.id || firstProd?.id || '',
      productName: secondProd?.name || firstProd?.name || `Mẻ ${preset.name}`,
      unit: secondProd?.unit || 'Phần',
      qty: 6,
      status: 'in_progress',
      materials: firstMat
        ? [{ materialId: firstMat.id, materialName: firstMat.name, qtyNeeded: 3, unitCost: firstMat.cost || 0 }]
        : [],
      laborCost: 80000,
      overheadCost: 25000,
      wastageQty: 0,
      branchId: 'KHO-100001',
      staffName: firstStaff.name,
      dateStr: todayVn,
      date: todayIso,
      active: true,
    },
  ];

  const branch_transfers = [
    {
      id: `TRF-91${cc}01`,
      fromBranchId: 'KHO-100001',
      fromBranchName: 'Kho Tổng',
      toBranchId: 'CN-100002',
      toBranchName: 'Chi nhánh 2',
      status: 'received',
      items: [
        {
          productId: firstProd?.id || '',
          productName: firstProd?.name || 'Sản phẩm mẫu',
          unit: firstProd?.unit || 'Cái',
          sentQty: 5,
          receivedQty: 5,
        },
      ],
      note: `Điều chuyển định kỳ ${preset.name}`,
      dateStr: todayVn,
      date: todayIso,
      active: true,
    },
    {
      id: `TRF-91${cc}02`,
      fromBranchId: 'KHO-100001',
      fromBranchName: 'Kho Tổng',
      toBranchId: 'CN-100002',
      toBranchName: 'Chi nhánh 2',
      status: 'in_transit',
      items: [
        {
          productId: secondProd?.id || firstProd?.id || '',
          productName: secondProd?.name || 'Sản phẩm 2',
          unit: secondProd?.unit || 'Cái',
          sentQty: 4,
          receivedQty: 0,
        },
      ],
      note: 'Hàng đang trên đường chuyển chi nhánh',
      dateStr: todayVn,
      date: todayIso,
      active: true,
    },
  ];

  const product_lots = [
    {
      id: `LOT-91${cc}01`,
      productId: firstProd?.id || '',
      productName: firstProd?.name || 'Sản phẩm theo lô',
      lotCode: `LOT-${cc}2027A`,
      mfgDate: todayIso,
      expiryDate: shiftSeedIsoDays(25),
      qty: 12,
      cost: firstProd?.cost || 50000,
      registrationNo: l1Key === 'pharmacy' ? `VD-${cc}901-24` : '',
      supplierName: mergedSupplierNames[0] || 'Nhà cung cấp chính',
      status: 'active',
      active: true,
    },
    {
      id: `LOT-91${cc}02`,
      productId: secondProd?.id || firstProd?.id || '',
      productName: secondProd?.name || 'Sản phẩm lô mới',
      lotCode: `LOT-${cc}2027B`,
      mfgDate: todayIso,
      expiryDate: shiftSeedIsoDays(180),
      qty: 30,
      cost: secondProd?.cost || 45000,
      supplierName: mergedSupplierNames[0] || 'Nhà cung cấp chính',
      status: 'active',
      active: true,
    },
  ];

  const product_serials = [
    {
      id: `SER-91${cc}01`,
      code: `SN-${cc}0001`,
      productId: firstProd?.id || '',
      productName: firstProd?.name || 'Thiết bị / Sản phẩm Serial',
      status: 'in_stock',
      warrantyMonths: 12,
      conditionNote: 'Nguyên seal mới 100%',
      active: true,
    },
    {
      id: `SER-91${cc}02`,
      code: `SN-${cc}0002`,
      productId: firstProd?.id || '',
      productName: firstProd?.name || 'Thiết bị / Sản phẩm Serial',
      status: 'sold',
      orderId: `POS-82${cc}01`,
      soldAt: todayIso,
      warrantyMonths: 12,
      warrantyExpiresAt: shiftSeedIsoDays(365),
      customerId: firstCust.id,
      customerName: firstCust.name,
      customerPhone: firstCust.phone,
      active: true,
    },
  ];

  const warranty_tickets = [
    {
      id: `WRT-91${cc}01`,
      customerId: firstCust.id,
      customerName: firstCust.name,
      customerPhone: firstCust.phone,
      productId: firstProd?.id || '',
      productName: firstProd?.name || 'Sản phẩm bảo hành',
      serialCode: `SN-${cc}0002`,
      issueNote: l1Key === 'electronics' ? 'Kiểm tra chân sạc & vệ sinh loa' : `Kiểm tra bảo hành ${preset.name}`,
      status: 'repairing',
      estimatedCost: 150000,
      warrantyCovered: true,
      dueDate: tomorrowIso,
      staffName: firstStaff.name,
      dateStr: todayVn,
      active: true,
    },
  ];

  const service_packages = [
    {
      id: `PKG-91${cc}01`,
      customerId: firstCust.id,
      customerName: firstCust.name,
      customerPhone: firstCust.phone,
      productId: (packageProducts[0] || firstProd)?.id || '',
      packageName: (packageProducts[0] || firstProd)?.name || `Thẻ dịch vụ ${preset.name} 10 buổi`,
      totalSessions: 10,
      usedSessions: 3,
      purchasedAt: todayIso,
      purchasedDateStr: todayVn,
      expiryDate: shiftSeedIsoDays(180),
      status: 'active',
      active: true,
    },
    {
      id: `PKG-91${cc}02`,
      customerId: secondCust.id,
      customerName: secondCust.name,
      customerPhone: secondCust.phone,
      productId: (packageProducts[0] || secondProd || firstProd)?.id || '',
      packageName: (packageProducts[0] || secondProd || firstProd)?.name || `Gói ưu đãi ${preset.name} 5 buổi`,
      totalSessions: 5,
      usedSessions: 4,
      purchasedAt: todayIso,
      purchasedDateStr: todayVn,
      expiryDate: shiftSeedIsoDays(60),
      status: 'active',
      active: true,
    },
  ];

  const contracts = [
    {
      id: `CONT-91${cc}01`,
      contractType: ['wedding', 'equipment_rental', 'rental'].includes(l1Key) ? 'SERVICE' : 'SALES',
      paperNo: `HD-${cc}01`,
      signedDate: todayIso,
      customerId: firstCust.id,
      customerName: firstCust.name,
      customerPhone: firstCust.phone,
      salesName: firstStaff.name,
      events: [
        {
          id: 'EVT-1',
          name: l1Key === 'wedding' ? 'Tiệc Cưới Chính' : `Đợt thực hiện ${preset.name}`,
          eventDate: shiftSeedIsoDays(7),
          pickupDate: shiftSeedIsoDays(5),
          returnDate: shiftSeedIsoDays(9),
          location: 'TP. Hồ Chí Minh',
        },
      ],
      items: [
        {
          eventId: 'EVT-1',
          groupName: firstProd?.category || 'Dịch vụ chính',
          productId: firstProd?.id || '',
          name: firstProd?.name || `Hạng mục ${preset.name}`,
          qty: 1,
          price: Math.max(500000, Number(firstProd?.price) || 1500000),
          total: Math.max(500000, Number(firstProd?.price) || 1500000),
          note: 'Hạng mục mẫu theo hợp đồng',
        },
      ],
      totalAmount: Math.max(500000, Number(firstProd?.price) || 1500000),
      paidAmount: 500000,
      debtAmount: Math.max(0, (Math.max(500000, Number(firstProd?.price) || 1500000)) - 500000),
      paymentMilestones: [
        { id: 'MS-1', name: 'Đặt cọc đợt 1', amount: 500000, dueDate: todayIso, status: 'paid', paidDateStr: todayVn },
        { id: 'MS-2', name: 'Nghiệm thu & Tất toán', amount: Math.max(0, (Math.max(500000, Number(firstProd?.price) || 1500000)) - 500000), dueDate: shiftSeedIsoDays(7), status: 'pending' },
      ],
      cashDeposits: [{ id: 'DEP-1', date: todayIso, method: 'vietqr', status: 'held', amount: 500000 }],
      idDeposits: [{ id: 'IDP-1', date: todayIso, docType: 'CCCD', status: 'held', note: 'CCCD bản chính' }],
      status: 'active',
      active: true,
    },
  ];

  const room_units = [
    {
      id: `ROM-91${cc}01`,
      code: 'P.101',
      name: l1Key === 'transport' ? 'Kệ Pallet A1' : 'Phòng 101',
      floor: 'Tầng 1',
      status: 'occupied',
      tenantName: firstCust.name,
      tenantPhone: firstCust.phone,
      monthlyRate: 3500000,
      depositHeld: 3500000,
      lastElectricReading: 1240,
      lastWaterReading: 86,
      active: true,
    },
    {
      id: `ROM-91${cc}02`,
      code: 'P.102',
      name: l1Key === 'transport' ? 'Kệ Pallet A2' : 'Phòng 102',
      floor: 'Tầng 1',
      status: 'vacant',
      tenantName: '',
      tenantPhone: '',
      monthlyRate: 3200000,
      depositHeld: 0,
      lastElectricReading: 820,
      lastWaterReading: 42,
      active: true,
    },
  ];

  const utility_readings = [
    {
      id: `UTL-91${cc}01`,
      roomId: `ROM-91${cc}01`,
      roomName: room_units[0].name,
      monthKey: todayIso.slice(0, 7),
      electricStart: 1120,
      electricEnd: 1240,
      electricUsage: 120,
      electricRate: 3500,
      electricAmount: 420000,
      waterStart: 80,
      waterEnd: 86,
      waterUsage: 6,
      waterRate: 15000,
      waterAmount: 90000,
      roomFee: 3500000,
      serviceFee: 150000,
      totalAmount: 4160000,
      paymentStatus: 'unpaid',
      dateStr: todayVn,
      active: true,
    },
  ];

  const trip_manifests = [
    {
      id: `TRP-91${cc}01`,
      driverName: firstStaff.name,
      vehiclePlate: '51C-888.99',
      routeName: `Tuyến nội thành • ${preset.name}`,
      capacityKg: 1500,
      loadedKg: 680,
      status: 'in_transit',
      orderIds: [`POS-82${cc}01`],
      fuelCost: 220000,
      tollCost: 45000,
      otherCost: 20000,
      totalExpenses: 285000,
      dateStr: todayVn,
      active: true,
    },
  ];

  const post_production = [
    {
      id: `PST-91${cc}01`,
      contractId: `CONT-91${cc}01`,
      customerName: firstCust.name,
      customerPhone: firstCust.phone,
      title: l1Key === 'wedding' ? 'Album Photobook 30×30 + Retouch' : `Hậu kỳ & Hoàn thiện ${preset.name}`,
      stage: 'retouching',
      assigneeName: firstStaff.name,
      dueDate: shiftSeedIsoDays(5),
      active: true,
    },
  ];

  const delivery_batches = [
    {
      id: `DLV-91${cc}01`,
      orderId: `POS-82${cc}01`,
      batchNo: 1,
      driverName: firstStaff.name,
      status: 'completed',
      items: [{ productId: firstProd?.id || '', name: firstProd?.name || 'Sản phẩm', qty: 2 }],
      dateStr: todayVn,
      active: true,
    },
  ];

  const exchange_tickets = [
    {
      id: `EXG-91${cc}01`,
      orderId: `POS-82${cc}01`,
      customerName: firstCust.name,
      customerPhone: firstCust.phone,
      returnedItems: [{ productId: firstProd?.id || '', name: firstProd?.name || 'Mẫu cũ', qty: 1, price: firstProd?.price || 100000 }],
      newItems: [{ productId: secondProd?.id || firstProd?.id || '', name: secondProd?.name || 'Mẫu đổi', qty: 1, price: secondProd?.price || 100000 }],
      priceDifference: (Number(secondProd?.price) || 100000) - (Number(firstProd?.price) || 100000),
      reason: 'Đổi quy cách / kích cỡ cho khách',
      dateStr: todayVn,
      active: true,
    },
  ];

  const repair_orders = [
    {
      id: `RO-91${cc}01`,
      customerId: firstCust.id,
      customerName: firstCust.name,
      customerPhone: firstCust.phone,
      vehiclePlate: '51A-888.99',
      vehicleModel: 'Toyota Vios 2023',
      odoKm: 32500,
      fuelLevel: '50%',
      status: 'in_progress',
      parts: [{ productId: firstProd?.id || '', name: firstProd?.name || 'Phụ tùng thay thế', qty: 1, price: firstProd?.price || 250000 }],
      laborItems: [{ title: 'Công kiểm tra & thay thế', mechanicName: firstStaff.name, amount: 150000 }],
      totalAmount: (Number(firstProd?.price) || 250000) + 150000,
      dateStr: todayVn,
      active: true,
    },
  ];

  const vehicle_profiles = [
    {
      id: `VEH-91${cc}01`,
      partnerId: firstCust.id,
      ownerName: firstCust.name,
      ownerPhone: firstCust.phone,
      plate: '51A-888.99',
      model: 'Toyota Vios 2023',
      currentOdoKm: 32500,
      nextServiceOdoKm: 37500,
      nextServiceDate: shiftSeedIsoDays(30).split('-').reverse().join('/'),
      active: true,
    },
  ];

  const loss_adjustments = [
    {
      id: `ADJ-91${cc}01`,
      entryType: l1Key === 'pharmacy' ? 'gpp_log' : l1Key === 'retail_fnb' ? 'eod_waste' : 'loss',
      productId: l1Key === 'retail_fnb' ? firstSemi?.id || firstProd?.id || '' : firstProd?.id || '',
      productName: l1Key === 'retail_fnb' ? firstSemi?.name || 'Trà sữa nền / Cốt Trà Đen Ủ Sẵn (Lít)' : firstProd?.name || 'Sản phẩm',
      qty: l1Key === 'pharmacy' ? 0 : l1Key === 'retail_fnb' ? 1.5 : 0.4,
      unit: l1Key === 'retail_fnb' ? 'Lít' : firstProd?.unit || 'kg',
      reason:
        l1Key === 'pharmacy'
          ? 'Nhật ký nhiệt độ 24.5°C / Độ ẩm 58% (Đạt GPP)'
          : l1Key === 'retail_fnb'
          ? 'Hủy mẻ trà nền dư / Sữa hết hạn cuối ngày'
          : 'Hao hụt sơ chế / bảo quản trong ngày',
      temperatureC: l1Key === 'pharmacy' ? 24.5 : undefined,
      humidityPct: l1Key === 'pharmacy' ? 58 : undefined,
      costImpact: l1Key === 'pharmacy' ? 0 : l1Key === 'retail_fnb' ? 27000 : 35000,
      staffName: firstStaff.name,
      dateStr: todayVn,
      date: todayIso,
      active: true,
    },
  ];

  const waybills = [
    {
      id: `WB-91${cc}01`,
      senderName: firstCust.name,
      senderPhone: firstCust.phone,
      receiverName: secondCust.name,
      receiverPhone: secondCust.phone,
      destination: 'Cần Thơ',
      packageCount: 3,
      weightKg: 18.5,
      freightFee: 145000,
      freightPayer: 'sender',
      codAmount: 450000,
      tripId: `TRP-91${cc}01`,
      status: 'in_transit',
      dateStr: todayVn,
      active: true,
    },
  ];

  const rental_handovers = [
    {
      id: `RNT-91${cc}01`,
      contractId: `CONT-91${cc}01`,
      customerId: firstCust.id,
      customerName: firstCust.name,
      customerPhone: firstCust.phone,
      productId: firstProd?.id || '',
      productName: firstProd?.name || `Trang phục / Thiết bị ${preset.name}`,
      pickupDate: shiftSeedIsoDays(0),
      returnDate: shiftSeedIsoDays(3),
      accessoriesChecklist: [{ name: 'Túi bảo quản & Phụ kiện kèm', checkedOut: true, checkedIn: false }],
      status: 'rented',
      depositHeld: 500000,
      damageFee: 0,
      active: true,
    },
  ];

  const labo_orders = [
    {
      id: `LAB-91${cc}01`,
      patientName: firstCust.name,
      patientPhone: firstCust.phone,
      labName: 'Labo Răng Sứ & Kính Thuốc Sài Gòn',
      spec: l1Key === 'medical_clinic' ? 'Răng sứ Zirconia hàm trên #11' : 'Gia công đặt xưởng theo thông số',
      sentDate: todayIso,
      dueDate: shiftSeedIsoDays(4),
      labCost: 650000,
      status: 'in_lab',
      active: true,
    },
  ];

  const laundry_tickets = [
    {
      id: `LND-91${cc}01`,
      customerId: firstCust.id,
      customerName: firstCust.name,
      customerPhone: firstCust.phone,
      mode: 'kg',
      weightKg: 4.5,
      itemCount: 12,
      pricePerUnit: 18000,
      totalAmount: 81000,
      status: 'washing',
      dueDate: todayIso,
      dueTime: '17:30',
      note: 'Tách đồ trắng và đồ màu',
      active: true,
    },
  ];

  const tagExtraDemo = (list) => (list || []).map((x) => ({ ...x, isDemo: true }));
  return {
    bookings: tagExtraDemo(bookings),
    partners: tagExtraDemo(partners),
    productCategories: tagExtraDemo(productCategories),
    optionGroups: tagExtraDemo(optionGroups),
    combos: tagExtraDemo(combos),
    promotions: tagExtraDemo(promotions),
    priceBooks: tagExtraDemo(priceBooks),
    customerGroups: tagExtraDemo(DEFAULT_CUSTOMER_GROUPS),
    cashbookCategories: tagExtraDemo(DEFAULT_CASHBOOK_CATEGORIES),
    loyaltyConfig: {
      ...DEFAULT_LOYALTY_CONFIG,
      ...(l1Key === 'retail_fnb' ? { freeDrinkPoints: 100, freeDrinkMaxValue: 45000 } : {}),
      isDemo: true,
    },
    production_orders: tagExtraDemo(production_orders),
    branch_transfers: tagExtraDemo(branch_transfers),
    product_lots: tagExtraDemo(product_lots),
    product_serials: tagExtraDemo(product_serials),
    warranty_tickets: tagExtraDemo(warranty_tickets),
    service_packages: tagExtraDemo(service_packages),
    contracts: tagExtraDemo(contracts),
    utility_readings: tagExtraDemo(utility_readings),
    trip_manifests: tagExtraDemo(trip_manifests),
    post_production: tagExtraDemo(post_production),
    delivery_batches: tagExtraDemo(delivery_batches),
    exchange_tickets: tagExtraDemo(exchange_tickets),
    repair_orders: tagExtraDemo(repair_orders),
    vehicle_profiles: tagExtraDemo(vehicle_profiles),
    room_units: tagExtraDemo(room_units),
    loss_adjustments: tagExtraDemo(loss_adjustments),
    waybills: tagExtraDemo(waybills),
    rental_handovers: tagExtraDemo(rental_handovers),
    labo_orders: tagExtraDemo(labo_orders),
    laundry_tickets: tagExtraDemo(laundry_tickets),
  };
}

export const SEEDED_INDUSTRY_KEYS = Object.keys(SEED_CATALOG_27);

export function getDemoDataset(industryId = 'retail_fnb') {
  const l1Key = resolveCanonicalSeedKey(industryId);
  const preset = resolveIndustryPreset(industryId || l1Key);
  const seed = SEED_CATALOG_27[l1Key] || SEED_CATALOG_27.retail_fnb;
  return generateSeededIndustryDataset(l1Key, seed, preset);
}
