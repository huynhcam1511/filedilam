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
];

export const DEMO_STAFF = [
  { id: 'EMP-100001', name: 'Nguyễn Minh Anh', phone: '0909111222', role: 'Thu ngân', payPerShift: 180000, otRate: 35000, allowance: 400000, bonus: 200000, shiftsWorked: 24, otHours: 4, status: 'active' },
  { id: 'EMP-100002', name: 'Trần Quốc Bảo', phone: '0918333444', role: 'Pha chế', payPerShift: 210000, otRate: 40000, allowance: 500000, bonus: 350000, shiftsWorked: 26, otHours: 6, status: 'active' },
  { id: 'EMP-100003', name: 'Lê Thảo Vy', phone: '0938555666', role: 'Phục vụ', payPerShift: 160000, otRate: 30000, allowance: 300000, bonus: 150000, shiftsWorked: 22, otHours: 2, status: 'active' },
];

export const DEMO_ROSTER = {
  'Sáng_T2': 'Nguyễn Minh Anh', 'Chiều_T2': 'Trần Quốc Bảo', 'Tối_T2': 'Lê Thảo Vy',
  'Sáng_T3': 'Nguyễn Minh Anh', 'Chiều_T3': 'Trần Quốc Bảo', 'Tối_T3': 'Lê Thảo Vy',
  'Sáng_T4': 'Trần Quốc Bảo', 'Chiều_T4': 'Nguyễn Minh Anh', 'Tối_T4': 'Lê Thảo Vy',
  'Sáng_T5': 'Nguyễn Minh Anh', 'Chiều_T5': 'Lê Thảo Vy', 'Tối_T5': 'Trần Quốc Bảo',
  'Sáng_T6': 'Nguyễn Minh Anh', 'Chiều_T6': 'Trần Quốc Bảo', 'Tối_T6': 'Lê Thảo Vy',
  'Sáng_T7': 'Trần Quốc Bảo', 'Chiều_T7': 'Nguyễn Minh Anh', 'Tối_T7': 'Lê Thảo Vy',
  'Sáng_CN': 'Lê Thảo Vy', 'Chiều_CN': 'Trần Quốc Bảo', 'Tối_CN': 'Nguyễn Minh Anh',
};

/**
 * Mô phỏng chu kỳ kinh doanh F&B liên tục 3 tháng: 12/2025 -> 01/2026 -> 02/2026
 * Bao gồm bước chuyển giao năm 2025 sang 2026 để kiểm tra báo cáo theo tháng & chốt két/kho cuối ngày.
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

  const months = [
    { year: 2025, month: 12, days: [2, 5, 8, 11, 14, 17, 20, 23, 25, 28, 30, 31], mult: 1.15, rent: 8000000, util: 1750000, payroll: 7200000, stockCost: 4200000 },
    { year: 2026, month: 1, days: [1, 3, 6, 9, 12, 15, 18, 21, 24, 27, 29, 31], mult: 1.0, rent: 8000000, util: 1620000, payroll: 7500000, stockCost: 3850000 },
    { year: 2026, month: 2, days: [2, 5, 8, 11, 14, 17, 20, 22, 24, 26, 27, 28], mult: 1.25, rent: 8000000, util: 1890000, payroll: 7800000, stockCost: 4650000 },
  ];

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

  let ordSeq = 810701;
  let txnSeq = 200101;
  let debSeq = 500101;
  let supSeq = 700101;
  let shfSeq = 300101;
  let stkSeq = 400101;

  months.forEach((m, mIdx) => {
    const mm = String(m.month).padStart(2, '0');
    m.days.forEach((d, dIdx) => {
      const dd = String(d).padStart(2, '0');
      const dateStr = `${dd}/${mm}/${m.year}`;
      const isoDate = `${m.year}-${mm}-${dd}`;

      // 3 đơn tiêu biểu mỗi ngày chọn (sáng / trưa / chiều) -> tổng 36 ngày * 3 đơn = 108 đơn qua 3 tháng
      const times = ['08:15', '11:30', '16:20'];
      times.forEach((timeStr, tIdx) => {
        const items = menuCombos[(mIdx * 5 + dIdx + tIdx) % menuCombos.length].map((it) => ({
          ...it,
          qty: Math.max(1, Math.round(it.qty * m.mult)),
        }));
        const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0);
        const discount = tIdx === 1 && dIdx % 3 === 0 ? 5000 : 0;
        const total = Math.max(0, subtotal - discount);
        const pm = (dIdx + tIdx) % 3 === 0 ? 'vietqr' : (dIdx + tIdx) % 5 === 0 ? 'split' : 'cash';
        const splitCashAmount = pm === 'split' ? Math.round(total * 0.4) : 0;
        const splitQrAmount = pm === 'split' ? total - splitCashAmount : 0;
        const loyalCust = (dIdx + tIdx) % 4 === 0 ? loyalCustomers[(mIdx + dIdx + tIdx) % loyalCustomers.length] : null;

        orders.push({
          id: `POS-${ordSeq++}`,
          items,
          subtotal,
          discount,
          total,
          paymentMethod: pm,
          splitCashAmount,
          splitQrAmount,
          ...(loyalCust ? { customerName: loyalCust.name, customerPhone: loyalCust.phone } : {}),
          dateStr,
          timeStr,
        });
      });

      // Lưu lịch sử ca đã chốt (trừ ngày cuối 28/02/2026 để mở sẵn ca cho người dùng test Chốt ngày)
      const isLastDay = m.year === 2026 && m.month === 2 && d === 28;
      if (!isLastDay && dIdx % 3 === 0) {
        shifts.push({
          id: `SHF-${shfSeq++}`,
          status: 'closed',
          staffName: DEMO_STAFF[dIdx % DEMO_STAFF.length].name,
          openingCash: 500000,
          cashSales: 380000 + dIdx * 12000,
          qrSales: 410000 + dIdx * 15000,
          cashOut: 150000,
          expectedCash: 730000 + dIdx * 12000,
          closingCash: 730000 + dIdx * 12000,
          diff: 0,
          note: `Khóa sổ cuối ngày ${dateStr}`,
          openedAtStr: `${dateStr} 07:00`,
          closedAtStr: `${dateStr} 22:05`,
          date: isoDate,
        });
      }
    });

    // Chi phí định kỳ & nhập hàng từng tháng (Mặt bằng, Điện nước, Nhân viên, Nhập hàng)
    const d1 = debtCustomers[(mIdx * 2) % debtCustomers.length];
    const d2 = debtCustomers[(mIdx * 2 + 1) % debtCustomers.length];
    const d3 = debtCustomers[(mIdx * 2 + 2) % debtCustomers.length];
    const stockBatch1 = Math.round(m.stockCost * 0.65);
    const stockBatch2 = m.stockCost - stockBatch1;
    const utilBatch1 = Math.round(m.util * 0.7);
    const utilBatch2 = m.util - utilBatch1;
    cashbook.push(
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Mặt bằng', title: `Tiền thuê mặt bằng (Tháng ${mm}/${m.year})`, amount: m.rent, partner: 'Chủ mặt bằng', date: `05/${mm}/${m.year}`, time: '09:00' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Điện nước', title: `Tiền điện, nước & Internet (Tháng ${mm}/${m.year})`, amount: utilBatch1, partner: 'EVN & VNPT', date: `12/${mm}/${m.year}`, time: '10:30' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Nhập hàng', title: `Nhập cà phê hạt, sữa & ly đợt 1 (Tháng ${mm}/${m.year})`, amount: stockBatch1, partner: 'NCC Minh Phát', date: `10/${mm}/${m.year}`, time: '08:00' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Nhập hàng', title: `Nhập sữa tươi, đá viên & bao bì bổ sung (Tháng ${mm}/${m.year})`, amount: stockBatch2, partner: 'Dalatmilk & Bao Bì Xanh', date: `24/${mm}/${m.year}`, time: '08:30' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Điện nước', title: `Phí vệ sinh, gas & internet bổ sung (Tháng ${mm}/${m.year})`, amount: utilBatch2, partner: 'Dịch vụ Hạ tầng', date: `25/${mm}/${m.year}`, time: '11:15' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Mặt bằng', title: `Phí giữ xe & bảo trì quầy kệ tuần cuối (${mm}/${m.year})`, amount: 350000, partner: 'BQL Tòa nhà', date: `26/${mm}/${m.year}`, time: '15:00' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Nhân viên', title: `Lương nhân viên & phụ cấp (Tháng ${mm}/${m.year})`, amount: m.payroll, partner: 'Nhân sự quán', date: `28/${mm}/${m.year}`, time: '17:00' },
      { id: `TXN-${txnSeq++}`, type: 'in', title: `Thu đối tác đặt tiệc / ship tháng ${mm}/${m.year}`, amount: 650000 + mIdx * 150000, partner: 'Khách doanh nghiệp', date: `18/${mm}/${m.year}`, time: '14:20' },
      { id: `TXN-${txnSeq++}`, type: 'in', title: `Hoàn tiền khuyến mãi NCC tháng ${mm}/${m.year}`, amount: 220000 + mIdx * 50000, partner: 'NCC Cà Phê Tây Nguyên', date: `24/${mm}/${m.year}`, time: '16:00' },
      { id: `DEB-${debSeq++}`, type: 'debt', title: d1.note, amount: 165000 + mIdx * 45000, partner: d1.name, phone: d1.phone, date: `19/${mm}/${m.year}`, time: '11:20' },
      { id: `DEB-${debSeq++}`, type: 'debt', title: d2.note, amount: 240000 + mIdx * 30000, partner: d2.name, phone: d2.phone, date: `22/${mm}/${m.year}`, time: '18:10' },
      { id: `DEB-${debSeq++}`, type: 'debt', debtType: 'customer', title: d3.note, amount: 195000 + mIdx * 25000, partner: d3.name, phone: d3.phone, date: `25/${mm}/${m.year}`, time: '13:45' },
      { id: `SUP-${supSeq++}`, type: 'debt', debtType: 'supplier', title: `Nhập Bánh Croissant Bơ Pháp (Ghi nợ NCC)`, amount: 390000, partner: 'Lò Bánh Thủ Công Sài Gòn', date: `21/${mm}/${m.year}`, time: '08:30' },
      { id: `TXN-${txnSeq++}`, type: 'in', title: `${d1.name} thanh toán nợ cũ tháng ${mm}/${m.year}`, amount: 140000 + mIdx * 20000, partner: d1.name, phone: d1.phone, date: `26/${mm}/${m.year}`, time: '15:40' }
    );

    stockIns.push(
      { id: `STK-${stkSeq++}`, productId: 'MAT-100001', productName: 'Cà phê Hạt Rang Xay (kg)', qty: 12, unitCost: 220000, totalAmount: 2640000, supplier: 'NCC Cà Phê Tây Nguyên', payMode: 'cash', date: `04/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'MAT-100002', productName: 'Sữa Đặc Ông Thọ (Hộp 1.28kg)', qty: 24, unitCost: 58000, totalAmount: 1392000, supplier: 'Đại lý Sữa & Trà Minh Phát', payMode: 'cash', date: `09/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'MAT-100003', productName: 'Trà Đen / Trà Lài Thượng Hạng (kg)', qty: 6, unitCost: 195000, totalAmount: 1170000, supplier: 'Đại lý Sữa & Trà Minh Phát', payMode: 'cash', date: `13/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'MAT-100004', productName: 'Sữa Tươi Thanh Trùng Dalatmilk (Hộp 1L)', qty: 20, unitCost: 34000, totalAmount: 680000, supplier: 'Dalatmilk Chính Hãng', payMode: 'cash', date: `15/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'PRD-100006', productName: 'Nước Suối Aquafina 500ml', qty: 48, unitCost: 4200, totalAmount: 201600, supplier: 'Đại lý Nước An Tâm', payMode: 'cash', date: `16/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'PRD-100034', productName: 'Coca Cola Sleek (Lon 320ml)', qty: 48, unitCost: 8200, totalAmount: 393600, supplier: 'Đại lý Nước An Tâm', payMode: 'cash', date: `18/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'PRD-100005', productName: 'Bánh Croissant Bơ Pháp', qty: 30, unitCost: 13000, totalAmount: 390000, supplier: 'Lò Bánh Thủ Công Sài Gòn', payMode: 'debt', date: `21/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'MAT-100005', productName: 'Ly Nhựa + Nắp Cầu + Ống Hút (Lốc 50)', qty: 15, unitCost: 48000, totalAmount: 720000, supplier: 'NCC Bao Bì Xanh', payMode: 'cash', date: `25/${mm}/${m.year}` }
    );
  });

  // Mở sẵn ca ngày cuối 28/02/2026 để chốt kết thúc ngày ngay
  shifts.push({
    id: `SHF-${shfSeq++}`,
    status: 'open',
    staffName: 'Nguyễn Minh Anh',
    openingCash: 500000,
    openedAtStr: '28/02/2026 07:00',
    date: '2026-02-28',
  });

  // Sắp xếp mới nhất lên đầu
  return {
    orders: orders.reverse(),
    cashbook: cashbook.reverse(),
    shifts: shifts.reverse(),
    stockIns: stockIns.reverse(),
  };
}

const SIM_DATA = buildThreeMonthSimulation();

export const DEMO_ORDERS = SIM_DATA.orders;
export const DEMO_CASHBOOK = SIM_DATA.cashbook;
export const DEMO_SHIFTS = SIM_DATA.shifts;
export const DEMO_STOCK_INS = SIM_DATA.stockIns;
export const DEMO_ATTENDANCE = [
  { id: 'ATD-600101', staffId: 'EMP-100001', staffName: 'Nguyễn Minh Anh', dateStr: '28/02/2026', shiftName: 'Sáng (07:00-14:00)', checkIn: '06:54', checkOut: '14:05', otHours: 0.5, status: 'checked_out' },
  { id: 'ATD-600102', staffId: 'EMP-100002', staffName: 'Trần Quốc Bảo', dateStr: '28/02/2026', shiftName: 'Chiều (14:00-22:00)', checkIn: '13:55', checkOut: '', otHours: 0, status: 'working' },
  { id: 'ATD-600103', staffId: 'EMP-100003', staffName: 'Lê Thảo Vy', dateStr: '27/02/2026', shiftName: 'Tối (17:00-22:30)', checkIn: '16:58', checkOut: '22:35', otHours: 0.5, status: 'checked_out' },
  { id: 'ATD-600104', staffId: 'EMP-100001', staffName: 'Nguyễn Minh Anh', dateStr: '27/02/2026', shiftName: 'Sáng (07:00-14:00)', checkIn: '06:56', checkOut: '14:02', otHours: 0, status: 'checked_out' },
  { id: 'ATD-600105', staffId: 'EMP-100002', staffName: 'Trần Quốc Bảo', dateStr: '26/02/2026', shiftName: 'Chiều (14:00-22:00)', checkIn: '13:59', checkOut: '23:00', otHours: 1, status: 'checked_out' },
];
