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
  { id: 'EMP-100001', name: 'Nguyễn Minh Anh', phone: '0909111222', role: 'Thu ngân', payPerShift: 180000, otRate: 35000, allowance: 400000, bonus: 200000, deduction: 0, loginEnabled: true, loginEmail: 'minhanh.thungan@gmail.com', accessRole: 'staff', status: 'active' },
  { id: 'EMP-100002', name: 'Trần Quốc Bảo', phone: '0918333444', role: 'Pha chế trưởng', payPerShift: 210000, otRate: 40000, allowance: 500000, bonus: 350000, deduction: 0, loginEnabled: true, loginEmail: 'quocbao.ql@gmail.com', accessRole: 'manager', status: 'active' },
  { id: 'EMP-100003', name: 'Lê Thảo Vy', phone: '0938555666', role: 'Phục vụ (Không cần app)', payPerShift: 160000, otRate: 30000, allowance: 300000, bonus: 150000, deduction: 0, loginEnabled: false, loginEmail: '', accessRole: 'staff', status: 'active' },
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
  { id: 'ATD-600101', staffId: 'EMP-100001', staffName: 'Nguyễn Minh Anh', date: '2026-02-28', dateStr: '28/02/2026', shiftName: 'Sáng (07:00-14:00)', checkIn: '06:54', checkOut: '14:05', hours: 7.2, otHours: 0.5, note: 'Đứng quầy thu ngân', status: 'checked_out' },
  { id: 'ATD-600102', staffId: 'EMP-100002', staffName: 'Trần Quốc Bảo', date: '2026-02-28', dateStr: '28/02/2026', shiftName: 'Chiều (14:00-22:00)', checkIn: '13:55', checkOut: '', hours: 0, otHours: 0, note: 'Đang trực ca chiều', status: 'working' },
  { id: 'ATD-600103', staffId: 'EMP-100003', staffName: 'Lê Thảo Vy', date: '2026-02-27', dateStr: '27/02/2026', shiftName: 'Tối (17:00-22:30)', checkIn: '16:58', checkOut: '22:35', hours: 5.6, otHours: 0.5, note: 'Phục vụ bàn tối', status: 'checked_out' },
  { id: 'ATD-600104', staffId: 'EMP-100001', staffName: 'Nguyễn Minh Anh', date: '2026-02-27', dateStr: '27/02/2026', shiftName: 'Sáng (07:00-14:00)', checkIn: '06:56', checkOut: '14:02', hours: 7.1, otHours: 0, note: 'Khớp két ca sáng', status: 'checked_out' },
  { id: 'ATD-600105', staffId: 'EMP-100002', staffName: 'Trần Quốc Bảo', date: '2026-02-26', dateStr: '26/02/2026', shiftName: 'Chiều (14:00-22:00)', checkIn: '13:59', checkOut: '23:00', hours: 9.0, otHours: 1, note: 'Tăng ca dọn quầy', status: 'checked_out' },
];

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
];

/**
 * Mô phỏng 3 tháng kinh doanh Bán hàng Online & Sàn TMĐT (12/2025 -> 02/2026)
 * Quy mô cận 100 đơn (92 đơn hàng) nhưng phủ đủ mọi kịch bản:
 * - Đa kênh: Shopee, TikTok Shop, Zalo / FB, Khách sỉ / Đại lý, Lazada, Website, Tại quầy
 * - Đa trạng thái vận chuyển: new, shipping, completed, returned, cancelled
 * - Đa trạng thái COD: received, pending (chờ về), overdue (quá hạn), failed, none
 * - Đa phương thức thanh toán: cod, vietqr, cash, split, debt
 * - Có đơn sỉ giá sỉ, chiết khấu, phí sàn, khách quen mua lặp lại, nhập xưởng ghi nợ & trả ngay
 */
function buildEcomThreeMonthSimulation() {
  const orders = [];
  const cashbook = [];
  const stockIns = [];

  const todayMs = Date.now();
  const fmtIso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const futureCod3d = fmtIso(todayMs + 3 * 86400000);
  const futureCod5d = fmtIso(todayMs + 5 * 86400000);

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

  const months = [
    { year: 2025, month: 12, days: [2, 5, 8, 11, 14, 17, 20, 23, 26, 29], adsCost: 1100000, feeCost: 390000, packCost: 280000, rent: 4500000, payroll: 4200000, stockCost: 2950000 },
    { year: 2026, month: 1, days: [2, 5, 8, 11, 14, 17, 20, 23, 26, 29], adsCost: 1350000, feeCost: 440000, packCost: 320000, rent: 4500000, payroll: 4500000, stockCost: 3100000 },
    { year: 2026, month: 2, days: [2, 5, 8, 11, 14, 17, 20, 24, 26, 28], adsCost: 1500000, feeCost: 480000, packCost: 350000, rent: 4500000, payroll: 4800000, stockCost: 3450000 },
  ];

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

  months.forEach((m, mIdx) => {
    const mm = String(m.month).padStart(2, '0');
    m.days.forEach((d, dIdx) => {
      const dd = String(d).padStart(2, '0');
      const dateStr = `${dd}/${mm}/${m.year}`;
      const isoDate = `${m.year}-${mm}-${dd}`;
      const isFinalDay = m.year === 2026 && m.month === 2 && d === 28;
      const isLateFeb = m.year === 2026 && m.month === 2 && d >= 24;

      // Mỗi ngày 3 đơn (riêng 2 ngày cuối tháng 02 có 4 đơn) -> 30*3 + 2 = 92 đơn hàng
      const times = isFinalDay || (m.year === 2026 && m.month === 2 && d === 26)
        ? ['09:10', '11:45', '15:20', '19:35']
        : ['09:30', '14:15', '20:05'];

      times.forEach((timeStr, tIdx) => {
        const idx = orders.length;
        const isWholesale = (idx % 9 === 3);
        const isWalkIn = !isWholesale && (idx % 28 === 17);
        const channel = isWholesale
          ? 'Khách sỉ / Đại lý'
          : isWalkIn
            ? 'Tại quầy'
            : channelsCycle[(idx + mIdx) % channelsCycle.length];
        const carrier = carrierByChannel[channel] || 'GHN';

        const basket = isWholesale
          ? wholesaleBaskets[(idx + dIdx) % wholesaleBaskets.length]
          : retailBaskets[(idx + dIdx + tIdx) % retailBaskets.length];
        const items = basket.map((it) => ({ ...it }));
        const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0);
        const discount = isWholesale ? 25000 : (idx % 5 === 0 ? 10000 : 0);
        const total = Math.max(0, subtotal - discount);

        const cust = isWholesale
          ? wholesaleCustomers[(idx + mIdx) % wholesaleCustomers.length]
          : retailCustomers[(idx + dIdx + tIdx) % retailCustomers.length];

        let shippingStatus = 'completed';
        if (isFinalDay) {
          shippingStatus = tIdx === 0 ? 'shipping' : tIdx === 1 ? 'new' : tIdx === 2 ? 'new' : 'completed';
        } else if (isLateFeb) {
          shippingStatus = tIdx === 0 ? 'shipping' : tIdx === 1 ? 'completed' : 'shipping';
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
            // Một nửa COD chờ về (tương lai), một nửa quá hạn đối soát để test đủ 2 bộ lọc
            expectedCodDate = idx % 2 === 0 ? (tIdx % 2 === 0 ? futureCod3d : futureCod5d) : '2026-02-23';
          } else if (isLateFeb && idx % 4 === 0) {
            codStatus = 'pending';
            expectedCodDate = '2026-02-25'; // Giao xong nhưng COD quá hạn chưa về ví
          } else {
            codStatus = 'received';
            expectedCodDate = fmtIso(new Date(m.year, m.month - 1, Math.min(28, d + 3)).getTime());
          }
        }

        const feeRate = channel === 'Shopee' ? 0.08 : channel === 'TikTok Shop' ? 0.07 : channel === 'Lazada' ? 0.075 : 0;
        const platformFee = shippingStatus === 'cancelled' ? 0 : Math.round(total * feeRate / 500) * 500;
        const trackingPrefix = carrier.includes('SPX') ? 'SPXVN' : carrier.includes('J&T') ? 'JT' : carrier === 'GHTK' ? 'S192' : carrier === 'GHN' ? 'GHN' : carrier.includes('Viettel') ? 'VTP' : 'NB';
        const trackingCode = `${trackingPrefix}${String(481000 + ordSeq).padStart(8, '0')}`;

        orders.push({
          id: `DH-${ordSeq++}`,
          dateStr,
          timeStr,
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
      });
    });

    // Sổ Thu – Chi & Công nợ cho từng tháng
    const wCust = wholesaleCustomers[mIdx % wholesaleCustomers.length];
    cashbook.push(
      { id: `TXN-${txnSeq++}`, type: 'in', category: 'T01 - Nhận COD', title: `Đối soát COD sàn Shopee & TikTok đợt 1 (${mm}/${m.year})`, partner: 'Shopee / TikTok Shop', amount: 1450000 + mIdx * 220000, date: `${m.year}-${mm}-15`, dateStr: `15/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'in', category: 'T01 - Nhận COD', title: `Đối soát COD GHTK & J&T đợt 2 (${mm}/${m.year})`, partner: 'GHTK / J&T Express', amount: 980000 + mIdx * 160000, date: `${m.year}-${mm}-27`, dateStr: `27/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'in', category: 'T02 - Nhận chuyển khoản', title: `Khách sỉ chuyển khoản đơn đặt thùng (${mm}/${m.year})`, partner: wCust.name, phone: wCust.phone, amount: 850000 + mIdx * 150000, date: `${m.year}-${mm}-20`, dateStr: `20/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'in', category: 'T04 - Hoàn tiền ĐVVC', title: `Bồi thường đơn thất lạc / hư hỏng (${mm}/${m.year})`, partner: 'GHN Express', amount: 185000, date: `${m.year}-${mm}-22`, dateStr: `22/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'out', category: 'C01 - Nhập hàng', expenseGroup: 'Nhập hàng', title: `Nhập kẽm nhung thô & phụ kiện xưởng (${mm}/${m.year})`, partner: 'Xưởng Kẽm Nhung Tổng Kho', amount: m.stockCost, date: `${m.year}-${mm}-10`, dateStr: `10/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'out', category: 'C02 - Quảng cáo', expenseGroup: 'Quảng cáo', title: `Chạy Ads TikTok Shop & Shopee (${mm}/${m.year})`, partner: 'TikTok & Shopee Ads', amount: m.adsCost, date: `${m.year}-${mm}-18`, dateStr: `18/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'out', category: 'C05 - Phí sàn', expenseGroup: 'Phí sàn', title: `Phí sàn TMĐT, Freeship Extra & Voucher (${mm}/${m.year})`, partner: 'Shopee / TikTok VN', amount: m.feeCost, date: `${m.year}-${mm}-25`, dateStr: `25/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'out', category: 'C03 - Đóng gói', expenseGroup: 'Đóng gói', title: `Mua hộp carton, băng keo, túi chống sốc (${mm}/${m.year})`, partner: 'NCC Bao Bì An Phát', amount: m.packCost, date: `${m.year}-${mm}-08`, dateStr: `08/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'out', category: 'C04 - Mặt bằng', expenseGroup: 'Mặt bằng', title: `Thuê kho đóng hàng & livestream (${mm}/${m.year})`, partner: 'Chủ kho Bình Thạnh', amount: m.rent, date: `${m.year}-${mm}-05`, dateStr: `05/${mm}/${m.year}` },
      { id: `TXN-${txnSeq++}`, type: 'out', category: 'C06 - Nhân viên', expenseGroup: 'Nhân viên', title: `Lương nhân viên đóng gói & trực live (${mm}/${m.year})`, partner: 'Team Kho & Live', amount: m.payroll, date: `${m.year}-${mm}-28`, dateStr: `28/${mm}/${m.year}` },
      { id: `DEB-${debSeq++}`, type: 'debt', debtType: 'customer', title: `Ghi nợ đơn sỉ thùng kẽm nhung tháng ${mm}/${m.year}`, amount: 660000 + mIdx * 120000, partner: wCust.name, phone: wCust.phone, date: `${m.year}-${mm}-24`, dateStr: `24/${mm}/${m.year}` },
      { id: `SUP-${supSeq++}`, type: 'debt', debtType: 'supplier', title: `Nhập cành kẽm xanh & keo sáp ghi nợ (${mm}/${m.year})`, amount: 450000, partner: 'NCC Phụ Kiện Hoa Thủ Công', date: `${m.year}-${mm}-19`, dateStr: `19/${mm}/${m.year}` }
    );

    stockIns.push(
      { id: `STK-${stkSeq++}`, productId: 'MAT-200001', productName: 'Kẽm Nhung Thô Nhập Xưởng (Bó 100 cây)', qty: 200, unitCost: 12500, totalCost: 2500000, totalAmount: 2500000, supplier: 'Xưởng Kẽm Nhung Tổng Kho', payMode: 'cash', paidAmount: 2500000, dateStr: `10/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'MAT-200003', productName: 'Hộp Carton Đóng Hàng 30x20x10cm', qty: 200, unitCost: 3200, totalCost: 640000, totalAmount: 640000, supplier: 'NCC Bao Bì An Phát', payMode: 'cash', paidAmount: 640000, dateStr: `05/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'MAT-200002', productName: 'Cành Kẽm Xanh + Băng Keo Sáp (Bộ)', qty: 100, unitCost: 4500, totalCost: 450000, totalAmount: 450000, supplier: 'NCC Phụ Kiện Hoa Thủ Công', payMode: 'debt', paidAmount: 0, dateStr: `19/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'PRD-200005', productName: 'Súng Bắn Keo Nến Mini + 10 Cây Keo', qty: 30, unitCost: 22000, totalCost: 660000, totalAmount: 660000, supplier: 'Kho Gia Dụng Sỉ Q5', payMode: 'cash', paidAmount: 660000, dateStr: `22/${mm}/${m.year}` }
    );
  });

  return {
    orders: orders.reverse(),
    cashbook: cashbook.reverse(),
    stockIns: stockIns.reverse(),
  };
}

const ECOM_SIM_DATA = buildEcomThreeMonthSimulation();

export const ECOM_DEMO_ORDERS = ECOM_SIM_DATA.orders;
export const ECOM_DEMO_CASHBOOK = ECOM_SIM_DATA.cashbook;
export const ECOM_DEMO_STOCK_INS = ECOM_SIM_DATA.stockIns;

function buildIndustryDataset(indKey, cfg) {
  const now = Date.now();
  const fmtDate = (daysAgo) => {
    const d = new Date(now - daysAgo * 86400000);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return { ts: d.getTime(), dateStr: `${dd}/${mm}/${d.getFullYear()}`, timeStr: `${dd}/${mm}/${d.getFullYear()} 10:15` };
  };
  const products = cfg.products.map((p, i) => ({
    id: p.id || `PRD-${indKey.slice(0, 3).toUpperCase()}${101 + i}`,
    name: p.name,
    category: p.category,
    unit: p.unit || 'Cái',
    price: p.price || 0,
    cost: p.cost || 0,
    stock: p.stock ?? 20,
    minStock: p.minStock ?? 5,
    ...(p.isMaterial ? { isMaterial: true } : {}),
    ...(p.isSemiFinished ? { isSemiFinished: true } : {}),
    ...(p.recipe ? { recipe: p.recipe, deductMode: p.deductMode || 'recipe' } : {}),
  }));
  const sellable = products.filter((p) => !p.isMaterial && !p.isSemiFinished);
  const materials = products.filter((p) => p.isMaterial || p.isSemiFinished);
  const recipeProds = sellable.filter((p) => Array.isArray(p.recipe) && p.recipe.length > 0);

  const orders = (cfg.orders || []).map((o, idx) => {
    const dt = fmtDate(o.daysAgo ?? idx);
    const item = sellable[o.prodIdx % sellable.length] || products[0];
    const qty = o.qty || 1;
    const total = (item?.price || 100000) * qty;
    const custName = o.customerName || o.table || 'Khách lẻ';
    return {
      id: o.id || `POS-${820001 + idx + indKey.length * 10}`,
      table: custName,
      customerName: custName,
      channel: o.channel || cfg.defaultChannel || 'Tại quầy (POS)',
      paymentMethod: o.paymentMethod || (idx % 2 === 0 ? 'transfer' : 'cash'),
      items: [{ id: item.id, name: item.name, price: item.price, qty }],
      total,
      status: 'completed',
      dateStr: dt.dateStr,
      timeStr: dt.timeStr,
      createdAt: dt.ts,
    };
  });

  const cashbook = (cfg.cashbook || []).map((c, idx) => {
    const dt = fmtDate(c.daysAgo ?? idx);
    return {
      id: c.id || `${c.type === 'debt' ? 'DEB' : 'TXN'}-${610001 + idx}`,
      type: c.type || 'out',
      ...(c.debtType ? { debtType: c.debtType } : {}),
      ...(c.expenseGroup ? { expenseGroup: c.expenseGroup } : {}),
      paymentMethod: c.paymentMethod || 'transfer',
      title: c.title,
      partner: c.partner || 'Đối tác',
      amount: c.amount || 0,
      date: dt.dateStr,
      createdAt: dt.ts,
    };
  });

  const baseIdx = indKey.length * 100;
  const stockIns = [];
  const p0 = sellable[0] || products[0];
  const m0 = materials[0] || sellable[1] || p0;
  const m1 = materials[1] || sellable[2] || p0;
  if (p0) {
    const d1 = fmtDate(2);
    stockIns.push({
      id: `STK-${420001 + baseIdx}`,
      slipType: 'NHAP',
      warehouseName: 'Kho chính cửa hàng',
      productId: p0.id,
      productName: p0.name,
      unit: p0.unit,
      qty: 15,
      deltaQty: 15,
      unitCost: p0.cost || 50000,
      totalAmount: (p0.cost || 50000) * 15,
      supplier: cfg.supplier || 'Nhà cung cấp chính',
      payMode: 'transfer',
      date: d1.dateStr,
      timeStr: d1.timeStr,
      createdAt: d1.ts,
    });
  }
  if (m0) {
    const d2 = fmtDate(1);
    stockIns.push({
      id: `STK-${420002 + baseIdx}`,
      slipType: 'NHAP',
      warehouseName: 'Kho chính cửa hàng',
      productId: m0.id,
      productName: m0.name,
      unit: m0.unit,
      qty: 20,
      deltaQty: 20,
      unitCost: m0.cost || 25000,
      totalAmount: (m0.cost || 25000) * 20,
      supplier: cfg.supplier || 'Nhà cung cấp vật tư',
      payMode: 'cash',
      date: d2.dateStr,
      timeStr: d2.timeStr,
      createdAt: d2.ts,
    });
  }
  if (m1) {
    const d3 = fmtDate(1);
    stockIns.push({
      id: `EXP-${420003 + baseIdx}`,
      slipType: 'XUAT',
      warehouseName: 'Kho chính cửa hàng',
      productId: m1.id,
      productName: m1.name,
      unit: m1.unit,
      qty: 2,
      deltaQty: -2,
      unitCost: m1.cost || 20000,
      totalAmount: (m1.cost || 20000) * 2,
      supplier: 'Xuất dùng nội bộ / Mẫu thử',
      payMode: 'internal',
      date: d3.dateStr,
      timeStr: d3.timeStr,
      createdAt: d3.ts,
    });
  }
  if (recipeProds[0]) {
    const d4 = fmtDate(0);
    const rp = recipeProds[0];
    stockIns.push({
      id: `MFG-${420004 + baseIdx}`,
      slipType: 'SAN_XUAT',
      warehouseName: 'Kho chính cửa hàng',
      productId: rp.id,
      productName: rp.name,
      unit: rp.unit,
      qty: 5,
      deltaQty: 5,
      unitCost: rp.cost || 100000,
      totalAmount: (rp.cost || 100000) * 5,
      supplier: `Sản xuất từ ${rp.recipe.length} NL`,
      payMode: 'internal',
      date: d4.dateStr,
      timeStr: d4.timeStr,
      createdAt: d4.ts,
    });
  }

  const rawStaff = cfg.staff || DEMO_STAFF;
  const staff = rawStaff.map((s, idx) => ({
    id: s.id || `EMP-${200001 + idx}`,
    name: s.name,
    phone: s.phone || '',
    role: s.role || 'Nhân viên',
    payPerShift: Number(s.payPerShift ?? s.shiftRate) || 200000,
    otRate: Number(s.otRate) || 35000,
    allowance: Number(s.allowance) || 500000,
    bonus: Number(s.bonus) || 0,
    deduction: Number(s.deduction) || 0,
    loginEnabled: s.loginEnabled !== undefined ? Boolean(s.loginEnabled) : idx < 2,
    loginEmail: s.loginEmail !== undefined ? s.loginEmail : (idx === 0 ? `${indKey}.thungan@gmail.com` : idx === 1 ? `${indKey}.quanly@gmail.com` : ''),
    accessRole: s.accessRole || (idx === 1 ? 'manager' : 'staff'),
    status: s.status || 'active',
  }));

  const isoFromDaysAgo = (daysAgo) => {
    const d = new Date(now - daysAgo * 86400000);
    return d.toISOString().slice(0, 10);
  };

  const shifts = (cfg.shifts && cfg.shifts.length ? cfg.shifts : [{ slot: 'Sáng', openCash: 500000 }, { slot: 'Chiều', openCash: 500000 }]).map((s, idx) => {
    const dt = fmtDate(idx);
    const isoDate = isoFromDaysAgo(idx);
    const openAmt = Number(s.openingCash ?? s.openCash) || 500000;
    const dayOrds = orders.filter((o) => o.dateStr === dt.dateStr);
    const dayCash = dayOrds.filter((o) => o.paymentMethod === 'cash').reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const dayQr = dayOrds.filter((o) => o.paymentMethod !== 'cash' && o.paymentMethod !== 'debt').reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const isClosed = idx > 0;
    const cashSales = isClosed ? (dayCash || 850000) : dayCash;
    const qrSales = isClosed ? (dayQr || 640000) : dayQr;
    const expectedCash = openAmt + cashSales;
    const emp = staff[idx % staff.length];
    return {
      id: `SHF-${310001 + idx}`,
      staffId: emp?.id || '',
      staffName: emp?.name || 'Nhân viên ca',
      shiftSlot: s.slot === 'Chiều' ? 'Ca Chiều (14:00–22:00)' : 'Ca Sáng (08:00–14:00)',
      slot: s.slot || (idx === 0 ? 'Sáng' : 'Chiều'),
      area: s.area || cfg.area || 'Quầy chính',
      openingCash: openAmt,
      openCash: openAmt,
      cashSales,
      qrSales,
      expectedCash,
      closingCash: isClosed ? expectedCash : undefined,
      diff: isClosed ? 0 : undefined,
      checklistDoneIds: isClosed ? ['CHKL-100001', 'CHKL-100002', 'CHKL-100003', 'CHKL-100004', 'CHKL-100005'] : ['CHKL-100001', 'CHKL-100002'],
      status: isClosed ? 'closed' : 'open',
      date: isoDate,
      dateStr: dt.dateStr,
      openedAtStr: `${dt.dateStr} ${idx === 0 ? '08:00' : '14:00'}`,
      closedAtStr: isClosed ? `${dt.dateStr} 21:30` : '',
      createdAt: dt.ts,
    };
  });

  const attendance = [
    { id: `ATD-${610001 + baseIdx}`, staffId: staff[0]?.id, staffName: staff[0]?.name, shiftId: shifts[0]?.id, date: isoFromDaysAgo(0), dateStr: fmtDate(0).dateStr, shiftName: 'Ca Sáng (08:00–14:00)', checkIn: '07:55', checkOut: '', hours: 0, otHours: 0, note: 'Đang trực ca hiện tại', status: 'working' },
    { id: `ATD-${610002 + baseIdx}`, staffId: staff[1]?.id || staff[0]?.id, staffName: staff[1]?.name || staff[0]?.name, shiftId: shifts[1]?.id, date: isoFromDaysAgo(1), dateStr: fmtDate(1).dateStr, shiftName: 'Ca Chiều (14:00–22:00)', checkIn: '13:56', checkOut: '22:10', hours: 8.2, otHours: 0.5, note: 'Hoàn tất bàn giao ca', status: 'checked_out' },
    { id: `ATD-${610003 + baseIdx}`, staffId: staff[0]?.id, staffName: staff[0]?.name, date: isoFromDaysAgo(1), dateStr: fmtDate(1).dateStr, shiftName: 'Ca Sáng (08:00–14:00)', checkIn: '07:58', checkOut: '14:05', hours: 6.1, otHours: 0, note: 'Đúng giờ', status: 'checked_out' },
    { id: `ATD-${610004 + baseIdx}`, staffId: staff[2]?.id || staff[0]?.id, staffName: staff[2]?.name || staff[0]?.name, date: isoFromDaysAgo(2), dateStr: fmtDate(2).dateStr, shiftName: 'Ca Chiều (14:00–22:00)', checkIn: '14:00', checkOut: '22:30', hours: 8.5, otHours: 0.5, note: 'Hỗ trợ kiểm kho cuối ngày', status: 'checked_out' },
    { id: `ATD-${610005 + baseIdx}`, staffId: staff[1]?.id || staff[0]?.id, staffName: staff[1]?.name || staff[0]?.name, date: isoFromDaysAgo(2), dateStr: fmtDate(2).dateStr, shiftName: 'Ca Sáng (08:00–14:00)', checkIn: '08:00', checkOut: '17:00', hours: 9.0, otHours: 1, note: 'Tăng ca 1h', status: 'checked_out' },
    { id: `ATD-${610006 + baseIdx}`, staffId: staff[0]?.id, staffName: staff[0]?.name, date: isoFromDaysAgo(3), dateStr: fmtDate(3).dateStr, shiftName: 'Ca Sáng (08:00–14:00)', checkIn: '07:52', checkOut: '14:00', hours: 6.1, otHours: 0, note: 'Đúng giờ', status: 'checked_out' },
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
  return { products, orders, cashbook, shifts, stockIns, staff, roster, attendance };
}

const INDUSTRY_DEMO_CONFIGS = {
  fashion: {
    defaultChannel: 'Tại cửa hàng (POS)',
    supplier: 'Xưởng May An Đông',
    area: 'Quầy thu ngân',
    products: [
      { id: 'MAT-201011', name: 'Vải Linen Tưng Cao Cấp (Mét)', category: 'Nguyên liệu', unit: 'Mét', price: 0, cost: 85000, stock: 45, isMaterial: true },
      { id: 'MAT-201012', name: 'Cúc Ngọc Trai & Nhãn Dệt', category: 'Nguyên liệu', unit: 'Bộ', price: 0, cost: 12000, stock: 120, isMaterial: true },
      { id: 'MAT-201013', name: 'Hộp Quà Cứng & Túi Giấy Thương Hiệu', category: 'Nguyên liệu', unit: 'Bộ', price: 0, cost: 18000, stock: 60, isMaterial: true },
      { id: 'SEM-201014', name: 'Phôi Áo Sơ Mi Cắt Rập Sẵn (Size M)', category: 'Bán thành phẩm', unit: 'Cái', price: 0, cost: 115000, stock: 10, isSemiFinished: true },
      { id: 'PRD-201001', name: 'Áo Sơ Mi Linen Trắng (M)', category: 'Áo', unit: 'Cái', price: 320000, cost: 165000, stock: 18 },
      { id: 'PRD-201002', name: 'Chân Váy Midi Xếp Ly Đen', category: 'Quần / Váy', unit: 'Cái', price: 380000, cost: 195000, stock: 14 },
      { id: 'PRD-201003', name: 'Quần Jean Ống Suông Classic', category: 'Quần / Váy', unit: 'Cái', price: 450000, cost: 240000, stock: 12 },
      { id: 'PRD-201004', name: 'Son Dưỡng Có Màu Berry', category: 'Mỹ phẩm', unit: 'Cái', price: 210000, cost: 110000, stock: 25 },
      { id: 'PRD-201005', name: 'Túi Tote Canvas Cao Cấp', category: 'Phụ kiện', unit: 'Cái', price: 185000, cost: 90000, stock: 4 },
      { id: 'PRD-201007', name: 'Đầm Linen Cổ Vuông Kem (S/M)', category: 'Quần / Váy', unit: 'Cái', price: 490000, cost: 182000, stock: 10, deductMode: 'finished', recipe: [{ materialId: 'MAT-201011', qty: 2 }, { materialId: 'MAT-201012', qty: 1 }] },
      { id: 'PRD-201008', name: 'Áo Blazer 2 Lớp Be Nhạt', category: 'Áo', unit: 'Cái', price: 620000, cost: 340000, stock: 9 },
      { id: 'PRD-201009', name: 'Nước Hoa Mini 15ml Hương Hoa Cỏ', category: 'Mỹ phẩm', unit: 'Chai', price: 290000, cost: 145000, stock: 16 },
      { id: 'PRD-201006', name: 'Set Công Sở (Áo Linen + Chân Váy + Hộp Quà)', category: 'Set / Combo', unit: 'Bộ', price: 680000, cost: 378000, stock: 0, deductMode: 'recipe', recipe: [{ materialId: 'PRD-201001', qty: 1 }, { materialId: 'PRD-201002', qty: 1 }, { materialId: 'MAT-201013', qty: 1 }] },
    ],
    orders: [
      { prodIdx: 0, qty: 1, table: 'Chị Ngọc - 0909112233', daysAgo: 0 },
      { prodIdx: 8, qty: 1, table: 'Chị Thảo (Facebook)', daysAgo: 0 },
      { prodIdx: 2, qty: 2, table: 'Khách thử đồ 02', daysAgo: 1 },
      { prodIdx: 3, qty: 2, table: 'Bạn Linh (TikTok)', daysAgo: 2 },
      { prodIdx: 5, qty: 1, table: 'Chị Hương Q.3', daysAgo: 3 },
    ],
    cashbook: [
      { type: 'out', expenseGroup: 'Nhập hàng', title: 'Nhập lô Áo Linen & Váy Midi từ Xưởng', partner: 'Xưởng May An Đông', amount: 1850000, daysAgo: 2 },
      { type: 'out', expenseGroup: 'Marketing & KM', title: 'Chạy quảng cáo BST Thu Đông', partner: 'Facebook Ads', amount: 450000, daysAgo: 1 },
      { type: 'debt', title: 'Khách Ngọc cọc giữ Set Công Sở', partner: 'Chị Ngọc', amount: 300000, daysAgo: 1 },
      { type: 'in', title: 'Hoàn tiền hàng lỗi từ xưởng', partner: 'Xưởng May An Đông', amount: 220000, daysAgo: 0 },
    ],
    shifts: [{ slot: 'Sáng', openCash: 500000 }, { slot: 'Chiều', openCash: 500000 }],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Thảo Vy', role: 'Tư vấn bán hàng', phone: '0909111222', shiftRate: 180000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Trần Minh Anh', role: 'Thu ngân & Đóng đơn', phone: '0918333444', shiftRate: 190000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Lê Bảo Ngọc', role: 'Kiểm kho & Trưng bày', phone: '0938555666', shiftRate: 175000, allowance: 350000 },
    ],
  },
  grocery: {
    defaultChannel: 'Tại quầy (POS)',
    supplier: 'NPP Minh Phát',
    area: 'Quầy tính tiền',
    products: [
      { id: 'MAT-202011', name: 'Túi Nilon Xốp 5kg (Kg)', category: 'Nguyên liệu', unit: 'kg', price: 0, cost: 38000, stock: 15, isMaterial: true },
      { id: 'MAT-202012', name: 'Giỏ Quà Tết Rỗng + Nơ Ruy Băng', category: 'Nguyên liệu', unit: 'Cái', price: 0, cost: 45000, stock: 25, isMaterial: true },
      { id: 'MAT-202013', name: 'Băng Keo Đóng Thùng (Cuộn)', category: 'Nguyên liệu', unit: 'Cuộn', price: 0, cost: 14000, stock: 30, isMaterial: true },
      { id: 'PRD-202001', name: 'Gạo ST25 Túi 5kg', category: 'Đồ khô & Gia vị', unit: 'Túi', price: 165000, cost: 135000, stock: 30 },
      { id: 'PRD-202002', name: 'Nước Suối Aquafina (Thùng 24)', category: 'Nước giải khát', unit: 'Thùng', price: 115000, cost: 92000, stock: 22 },
      { id: 'PRD-202003', name: 'Mì Hảo Hảo Tôm Chua Cay (Thùng)', category: 'Đồ khô & Gia vị', unit: 'Thùng', price: 128000, cost: 108000, stock: 16 },
      { id: 'PRD-202004', name: 'Dầu Ăn Neptune Light 1L', category: 'Đồ khô & Gia vị', unit: 'Chai', price: 58000, cost: 47000, stock: 4 },
      { id: 'PRD-202005', name: 'Nước Giặt OMO Matic 3.6kg', category: 'Hóa mỹ phẩm', unit: 'Túi', price: 195000, cost: 162000, stock: 12 },
      { id: 'PRD-202006', name: 'Sữa Tươi Vinamilk Ít Đường (Lốc)', category: 'Nước giải khát', unit: 'Lốc', price: 32000, cost: 26000, stock: 35 },
      { id: 'PRD-202007', name: 'Nước Mắm Nam Ngư Đệ Nhị 900ml', category: 'Đồ khô & Gia vị', unit: 'Chai', price: 42000, cost: 34000, stock: 28 },
      { id: 'PRD-202008', name: 'Bánh Quy Bơ Danisa Hộp 454g', category: 'Bánh kẹo', unit: 'Hộp', price: 145000, cost: 118000, stock: 14 },
      { id: 'PRD-202009', name: 'Giỏ Quà Gia Đình (Gạo + Dầu + Bánh)', category: 'Bánh kẹo', unit: 'Giỏ', price: 420000, cost: 345000, stock: 0, deductMode: 'recipe', recipe: [{ materialId: 'MAT-202012', qty: 1 }, { materialId: 'PRD-202001', qty: 1 }, { materialId: 'PRD-202004', qty: 1 }, { materialId: 'PRD-202008', qty: 1 }] },
    ],
    orders: [
      { prodIdx: 0, qty: 2, table: 'Cô Tư - Giao tận nhà', daysAgo: 0 },
      { prodIdx: 1, qty: 3, table: 'Khách lẻ', daysAgo: 0 },
      { prodIdx: 4, qty: 1, table: 'Chị Hạnh', daysAgo: 1 },
      { prodIdx: 2, qty: 2, table: 'Quán cơm kế bên', daysAgo: 2 },
      { prodIdx: 8, qty: 1, table: 'Anh Nam mua biếu', daysAgo: 3 },
    ],
    cashbook: [
      { type: 'out', expenseGroup: 'Nhập hàng', title: 'Nhập hàng tiêu dùng tuần này', partner: 'NPP Minh Phát', amount: 2400000, daysAgo: 2 },
      { type: 'out', expenseGroup: 'Điện nước', title: 'Tiền điện tủ mát tháng này', partner: 'EVN', amount: 850000, daysAgo: 1 },
      { type: 'debt', title: 'Quán cơm chú Bảy lấy gạo chịu', partner: 'Chú Bảy', amount: 330000, daysAgo: 0 },
      { type: 'in', title: 'Thưởng trưng bày nhãn hàng', partner: 'NPP Minh Phát', amount: 300000, daysAgo: 1 },
    ],
    shifts: [{ slot: 'Sáng', openCash: 800000 }, { slot: 'Chiều', openCash: 800000 }],
    staff: [
      { id: 'EMP-200001', name: 'Phạm Thị Hoa', role: 'Thu ngân', phone: '0909111222', shiftRate: 170000, allowance: 300000 },
      { id: 'EMP-200002', name: 'Nguyễn Văn Tùng', role: 'Sắp hàng & Giao lẻ', phone: '0918333444', shiftRate: 180000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Lê Thị Mai', role: 'Kiểm hạn dùng', phone: '0938555666', shiftRate: 165000, allowance: 300000 },
    ],
  },
  construction: {
    defaultChannel: 'Chủ thầu / Công trình',
    supplier: 'Nhà máy Hà Tiên',
    area: 'Kho vật tư',
    products: [
      { id: 'MAT-203011', name: 'Cát Vàng Bê Tông Rửa Sạch (m³)', category: 'Xi măng & Cát đá', unit: 'm³', price: 0, cost: 340000, stock: 35, isMaterial: true },
      { id: 'MAT-203012', name: 'Đá 1x2 Xanh Đồng Nai (m³)', category: 'Xi măng & Cát đá', unit: 'm³', price: 0, cost: 360000, stock: 28, isMaterial: true },
      { id: 'MAT-203013', name: 'Phụ Gia Chống Thấm Sika Latex (Lít)', category: 'Sơn & Chống thấm', unit: 'Lít', price: 0, cost: 115000, stock: 40, isMaterial: true },
      { id: 'PRD-203001', name: 'Xi Măng Hà Tiên PCB40 (Bao 50kg)', category: 'Xi măng & Cát đá', unit: 'Bao', price: 94000, cost: 81000, stock: 180 },
      { id: 'PRD-203002', name: 'Thép Cây Pomina Ø10 (Cây 11.7m)', category: 'Sắt thép', unit: 'Cây', price: 118000, cost: 103000, stock: 95 },
      { id: 'PRD-203003', name: 'Gạch Lát Nền Granite 60x60', category: 'Gạch ốp lát', unit: 'm²', price: 185000, cost: 145000, stock: 120 },
      { id: 'PRD-203004', name: 'Sơn Nước Nội Thất Dulux 18L', category: 'Sơn & Chống thấm', unit: 'Thùng', price: 1650000, cost: 1320000, stock: 4 },
      { id: 'PRD-203005', name: 'Cát Xây Tô Sạch (Khối)', category: 'Xi măng & Cát đá', unit: 'm³', price: 420000, cost: 340000, stock: 32 },
      { id: 'PRD-203007', name: 'Ống Nhựa Bình Minh Ø90 (Cây 4m)', category: 'Điện nước', unit: 'Cây', price: 165000, cost: 132000, stock: 45 },
      { id: 'PRD-203008', name: 'Gạch Ống Tuynel Đồng Nai (Thiên)', category: 'Gạch ốp lát', unit: 'Thiên', price: 1350000, cost: 1120000, stock: 18 },
      { id: 'PRD-203006', name: 'Combo Vật Tư Đổ Bê Tông (10 Bao XM + 1m³ Cát + 1m³ Đá)', category: 'Xi măng & Cát đá', unit: 'Bộ', price: 1750000, cost: 1510000, stock: 0, deductMode: 'recipe', recipe: [{ materialId: 'PRD-203001', qty: 10 }, { materialId: 'MAT-203011', qty: 1 }, { materialId: 'MAT-203012', qty: 1 }] },
    ],
    orders: [
      { prodIdx: 0, qty: 20, table: 'Công trình Q.7 - Thầu Hùng', daysAgo: 0 },
      { prodIdx: 3, qty: 2, table: 'Nhà anh Sơn Bình Chánh', daysAgo: 0 },
      { prodIdx: 2, qty: 15, table: 'Công trình Nhà Bè', daysAgo: 1 },
      { prodIdx: 1, qty: 25, table: 'Thầu Hùng', daysAgo: 2 },
      { prodIdx: 7, qty: 2, table: 'Công trình Q.7', daysAgo: 3 },
    ],
    cashbook: [
      { type: 'out', expenseGroup: 'Nhập hàng', title: 'Nhập xi măng & thép đợt 2', partner: 'Nhà máy Hà Tiên', amount: 6500000, daysAgo: 2 },
      { type: 'out', expenseGroup: 'Thuê xe & Bốc xếp', title: 'Tiền xe ben giao cát gạch Q.7', partner: 'Đội xe tải Thành Đạt', amount: 450000, daysAgo: 1 },
      { type: 'debt', title: 'Thầu Hùng nợ tiền gạch ốp lát', partner: 'Thầu Hùng', amount: 2775000, daysAgo: 0 },
      { type: 'in', title: 'Tạm ứng công trình Nhà Bè', partner: 'Anh Tuấn Chủ nhà', amount: 3000000, daysAgo: 1 },
    ],
    shifts: [{ slot: 'Sáng', openCash: 1000000 }, { slot: 'Chiều', openCash: 1000000 }],
    staff: [
      { id: 'EMP-200001', name: 'Trần Văn Dũng', role: 'Thủ kho vật tư', phone: '0909111222', shiftRate: 230000, allowance: 600000 },
      { id: 'EMP-200002', name: 'Nguyễn Hoàng Nam', role: 'Tài xế xe tải', phone: '0918333444', shiftRate: 260000, allowance: 800000 },
      { id: 'EMP-200003', name: 'Lê Thị Thu', role: 'Kế toán công nợ', phone: '0938555666', shiftRate: 210000, allowance: 500000 },
    ],
  },
  transport: {
    defaultChannel: 'Tại bến / Chành',
    supplier: 'Trạm Nhiên Liệu Petrolimex',
    area: 'Bãi xe & Kho nhận hàng',
    products: [
      { id: 'MAT-204011', name: 'Màng PE Quấn Kiện Hàng (Cuộn)', category: 'Nguyên liệu', unit: 'Cuộn', price: 0, cost: 75000, stock: 24, isMaterial: true },
      { id: 'MAT-204012', name: 'Thùng Carton 5 Lớp Đóng Chành', category: 'Nguyên liệu', unit: 'Thùng', price: 0, cost: 18000, stock: 80, isMaterial: true },
      { id: 'MAT-204013', name: 'Tem Mã Vận Đơn Nhiệt (Cuộn)', category: 'Nguyên liệu', unit: 'Cuộn', price: 0, cost: 32000, stock: 18, isMaterial: true },
      { id: 'PRD-204001', name: 'Cước Chành SG – Cần Thơ (Kiện < 20kg)', category: 'Tuyến cố định', unit: 'Kiện', price: 65000, cost: 35000, stock: 999 },
      { id: 'PRD-204002', name: 'Cước Chành SG – Đà Lạt (Kiện < 20kg)', category: 'Tuyến cố định', unit: 'Kiện', price: 85000, cost: 45000, stock: 999 },
      { id: 'PRD-204003', name: 'Giao Hàng Nội Thành Hỏa Tốc', category: 'Giao hàng chành', unit: 'Chuyến', price: 120000, cost: 65000, stock: 999 },
      { id: 'PRD-204004', name: 'Bao Nguyên Xe Tải 1.5 Tấn (Nội Tỉnh)', category: 'Tuyến cố định', unit: 'Chuyến', price: 1450000, cost: 850000, stock: 999 },
      { id: 'PRD-204005', name: 'Phí Thu Hộ COD & Chuyển Hoàn', category: 'Thu hộ COD', unit: 'Kiện', price: 25000, cost: 10000, stock: 999 },
      { id: 'PRD-204006', name: 'Cước Chành SG – Nha Trang (Kiện < 20kg)', category: 'Tuyến cố định', unit: 'Kiện', price: 95000, cost: 52000, stock: 999 },
      { id: 'PRD-204007', name: 'Gói Đóng Kiện + Gửi Chành Cần Thơ', category: 'Giao hàng chành', unit: 'Kiện', price: 110000, cost: 53000, stock: 0, deductMode: 'recipe', recipe: [{ materialId: 'MAT-204012', qty: 1 }] },
    ],
    orders: [
      { prodIdx: 0, qty: 6, table: '51C-456.78 • Shop Hoa Tươi', daysAgo: 0 },
      { prodIdx: 3, qty: 1, table: '51D-889.10 • Xưởng Gỗ', daysAgo: 0 },
      { prodIdx: 1, qty: 4, table: 'Chị Lan gửi Đà Lạt', daysAgo: 1 },
      { prodIdx: 2, qty: 3, table: 'Đối tác Nội thất', daysAgo: 2 },
      { prodIdx: 5, qty: 5, table: 'Khách sỉ Nha Trang', daysAgo: 3 },
    ],
    cashbook: [
      { type: 'out', expenseGroup: 'Dầu & Nhiên liệu', title: 'Đổ dầu xe tải 51C-456.78', partner: 'Cây xăng Petrolimex', amount: 1350000, daysAgo: 1 },
      { type: 'out', expenseGroup: 'Phí cầu đường / Bến bãi', title: 'Phí cao tốc & bến bãi tuần', partner: 'BOT Trung Lương', amount: 480000, daysAgo: 0 },
      { type: 'debt', title: 'Xưởng Gỗ công nợ cước chuyến xe', partner: 'Xưởng Gỗ Thành Công', amount: 1450000, daysAgo: 0 },
      { type: 'in', title: 'Thu tiền cước hợp đồng tháng', partner: 'Công ty Thực Phẩm Sạch', amount: 2200000, daysAgo: 2 },
    ],
    shifts: [{ slot: 'Sáng', openCash: 500000 }, { slot: 'Tối', openCash: 500000 }],
    staff: [
      { id: 'EMP-200001', name: 'Võ Minh Tài', role: 'Điều phối vận đơn', phone: '0909111222', shiftRate: 220000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Huỳnh Quốc Khánh', role: 'Tài xế tuyến Cần Thơ', phone: '0918333444', shiftRate: 300000, allowance: 900000 },
      { id: 'EMP-200003', name: 'Đặng Thanh Bình', role: 'Bốc xếp & Kiểm kiện', phone: '0938555666', shiftRate: 200000, allowance: 400000 },
    ],
  },
  rental: {
    defaultChannel: 'Thu trực tiếp',
    supplier: 'Vật Tư Bảo Trì Điện Nước',
    area: 'Văn phòng quản lý',
    products: [
      { id: 'MAT-205011', name: 'Bóng Đèn LED 18W Dự Phòng', category: 'Nguyên liệu', unit: 'Cái', price: 0, cost: 45000, stock: 20, isMaterial: true },
      { id: 'MAT-205012', name: 'Ổ Khóa Chống Cắt & Chìa Từ', category: 'Nguyên liệu', unit: 'Bộ', price: 0, cost: 120000, stock: 12, isMaterial: true },
      { id: 'MAT-205013', name: 'Bộ Ga Gối Cotton Thay Mới', category: 'Nguyên liệu', unit: 'Bộ', price: 0, cost: 260000, stock: 8, isMaterial: true },
      { id: 'PRD-205001', name: 'Tiền Phòng Đơn Có Máy Lạnh (Tháng)', category: 'Tiền phòng', unit: 'Phòng', price: 2800000, cost: 0, stock: 12 },
      { id: 'PRD-205002', name: 'Tiền Phòng Đôi Có Gác Lửng (Tháng)', category: 'Tiền phòng', unit: 'Phòng', price: 3500000, cost: 0, stock: 8 },
      { id: 'PRD-205003', name: 'Tiền Điện Sinh Hoạt (kWh)', category: 'Điện / Nước', unit: 'kWh', price: 3800, cost: 3100, stock: 9999 },
      { id: 'PRD-205004', name: 'Tiền Nước Máy (m³)', category: 'Điện / Nước', unit: 'm³', price: 18000, cost: 14000, stock: 9999 },
      { id: 'PRD-205005', name: 'Phí Wifi, Rác & Giữ Xe (Tháng)', category: 'Dịch vụ chung', unit: 'Phòng', price: 150000, cost: 50000, stock: 20 },
      { id: 'PRD-205006', name: 'Phí Vệ Sinh & Bàn Giao Phòng Mới', category: 'Cọc & Phí khác', unit: 'Lần', price: 350000, cost: 150000, stock: 20 },
      { id: 'PRD-205007', name: 'Combo Nhận Phòng Mới (Khóa + Ga Gối)', category: 'Cọc & Phí khác', unit: 'Bộ', price: 550000, cost: 380000, stock: 0, deductMode: 'recipe', recipe: [{ materialId: 'MAT-205012', qty: 1 }, { materialId: 'MAT-205013', qty: 1 }] },
    ],
    orders: [
      { prodIdx: 0, qty: 1, table: 'Phòng 201 - Anh Minh', daysAgo: 0 },
      { prodIdx: 1, qty: 1, table: 'Phòng 302 - Chị Linh', daysAgo: 0 },
      { prodIdx: 2, qty: 120, table: 'Phòng 201 - Tiền điện', daysAgo: 1 },
      { prodIdx: 4, qty: 2, table: 'Phòng 201 & 302', daysAgo: 1 },
      { prodIdx: 0, qty: 1, table: 'Phòng 105 - Bạn Khoa', daysAgo: 3 },
    ],
    cashbook: [
      { type: 'out', expenseGroup: 'Điện nước', title: 'Đóng tiền điện tổng khu trọ', partner: 'EVN', amount: 3200000, daysAgo: 2 },
      { type: 'out', expenseGroup: 'Bảo trì & Vệ sinh', title: 'Vệ sinh máy lạnh & sửa ống nước P.204', partner: 'Thợ điện lạnh Minh', amount: 450000, daysAgo: 1 },
      { type: 'debt', title: 'Phòng 108 hẹn cuối tuần đóng tiền phòng', partner: 'Anh Long P.108', amount: 2800000, daysAgo: 0 },
      { type: 'in', title: 'Nhận tiền cọc giữ phòng P.305', partner: 'Chị Trang', amount: 3000000, daysAgo: 1 },
    ],
    shifts: [{ slot: 'Sáng', openCash: 500000 }],
    staff: [
      { id: 'EMP-200001', name: 'Cô Tư Quản Gia', role: 'Quản lý & Ghi điện nước', phone: '0909111222', shiftRate: 200000, allowance: 500000 },
      { id: 'EMP-200002', name: 'Anh Ba Bảo Vệ', role: 'Trực cổng & An ninh', phone: '0918333444', shiftRate: 180000, allowance: 400000 },
      { id: 'EMP-200003', name: 'Nguyễn Minh Quân', role: 'Bảo trì điện nước', phone: '0938555666', shiftRate: 220000, allowance: 300000 },
    ],
  },
  spa_salon: {
    defaultChannel: 'Tại tiệm (POS)',
    supplier: 'NPP Mỹ Phẩm Dermacare',
    area: 'Quầy lễ tân Spa',
    products: [
      { id: 'MAT-206001', name: 'Tinh Chất Serum B5 Phục Hồi (Lần dùng)', category: 'Nguyên liệu', unit: 'Lần', price: 0, cost: 18000, stock: 45, isMaterial: true },
      { id: 'MAT-206002', name: 'Thảo Dược Gội Đầu (Gói)', category: 'Nguyên liệu', unit: 'Gói', price: 0, cost: 22000, stock: 30, isMaterial: true },
      { id: 'MAT-206013', name: 'Mặt Nạ Dẻo Vàng 24K (Gói)', category: 'Nguyên liệu', unit: 'Gói', price: 0, cost: 28000, stock: 35, isMaterial: true },
      { id: 'PRD-206003', name: 'Gội Đầu Dưỡng Sinh 60 Phút', category: 'Tóc & Tạo kiểu', unit: 'Lần', price: 180000, cost: 22000, stock: 99, deductMode: 'recipe', recipe: [{ materialId: 'MAT-206002', qty: 1 }] },
      { id: 'PRD-206004', name: 'Chăm Sóc Da Chuyên Sâu + B5', category: 'Chăm sóc da', unit: 'Buổi', price: 450000, cost: 64000, stock: 99, deductMode: 'recipe', recipe: [{ materialId: 'MAT-206001', qty: 2 }, { materialId: 'MAT-206013', qty: 1 }] },
      { id: 'PRD-206005', name: 'Sơn Gel Mắt Mèo + Design', category: 'Nail & Mi', unit: 'Lần', price: 220000, cost: 35000, stock: 99 },
      { id: 'PRD-206006', name: 'Kem Chống Nắng Nâng Tông 50ml', category: 'Mỹ phẩm bán lẻ', unit: 'Hộp', price: 480000, cost: 260000, stock: 4 },
      { id: 'PRD-206007', name: 'Nối Mi Classic Tự Nhiên', category: 'Nail & Mi', unit: 'Lần', price: 280000, cost: 45000, stock: 99 },
      { id: 'PRD-206008', name: 'Uốn / Nhuộm Phục Hồi Keratin', category: 'Tóc & Tạo kiểu', unit: 'Lần', price: 750000, cost: 190000, stock: 99 },
      { id: 'PRD-206009', name: 'Liệu Trình 5 Buổi Trẻ Hóa Da', category: 'Liệu trình', unit: 'Gói', price: 1950000, cost: 320000, stock: 20 },
    ],
    orders: [
      { prodIdx: 0, qty: 1, table: 'Chị My (Giường 2)', daysAgo: 0 },
      { prodIdx: 1, qty: 1, table: 'Chị Hằng (Đặt lịch Zalo)', daysAgo: 0 },
      { prodIdx: 2, qty: 1, table: 'Bạn Trâm (Ghế Nail 1)', daysAgo: 1 },
      { prodIdx: 5, qty: 1, table: 'Chị Thảo', daysAgo: 1 },
      { prodIdx: 6, qty: 1, table: 'Chị Loan mua thẻ liệu trình', daysAgo: 2 },
    ],
    cashbook: [
      { type: 'out', expenseGroup: 'Hoa hồng KTV', title: 'Chi hoa hồng dịch vụ tuần cho KTV', partner: 'Team KTV Spa', amount: 1250000, daysAgo: 1 },
      { type: 'out', expenseGroup: 'Nhập hàng', title: 'Nhập mỹ phẩm & tinh chất B5', partner: 'NPP Dermacare', amount: 1600000, daysAgo: 2 },
      { type: 'debt', title: 'Chị Loan hẹn trả phần còn lại gói liệu trình', partner: 'Chị Loan', amount: 900000, daysAgo: 0 },
      { type: 'in', title: 'Thu cọc giữ lịch cô dâu cuối tuần', partner: 'Chị Nhi', amount: 500000, daysAgo: 1 },
    ],
    shifts: [{ slot: 'Sáng', openCash: 500000 }, { slot: 'Chiều', openCash: 500000 }],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Bảo Trâm', role: 'KTV Chăm sóc da', phone: '0909111222', shiftRate: 220000, allowance: 600000 },
      { id: 'EMP-200002', name: 'Trần Yến Nhi', role: 'Thợ Nail & Mi', phone: '0918333444', shiftRate: 200000, allowance: 500000 },
      { id: 'EMP-200003', name: 'Lê Thanh Thảo', role: 'Lễ tân & Thu ngân', phone: '0938555666', shiftRate: 185000, allowance: 400000 },
    ],
  },
  garage: {
    defaultChannel: 'Tại xưởng',
    supplier: 'NPP Phụ Tùng Miền Nam',
    area: 'Xưởng dịch vụ',
    products: [
      { id: 'MAT-207001', name: 'Nhớt Tổng Hợp Castrol 5W-30 (Bình 4L)', category: 'Nguyên liệu', unit: 'Bình', price: 0, cost: 420000, stock: 16, isMaterial: true },
      { id: 'MAT-207002', name: 'Lọc Nhớt Chính Hãng Toyota', category: 'Nguyên liệu', unit: 'Cái', price: 0, cost: 95000, stock: 24, isMaterial: true },
      { id: 'MAT-207013', name: 'Nước Làm Mát Động Cơ Đỏ (Bình 4L)', category: 'Nguyên liệu', unit: 'Bình', price: 0, cost: 165000, stock: 18, isMaterial: true },
      { id: 'PRD-207003', name: 'Combo Thay Nhớt + Lọc Nhớt (Trọn Gói)', category: 'Bảo dưỡng', unit: 'Lần', price: 780000, cost: 515000, stock: 99, deductMode: 'recipe', recipe: [{ materialId: 'MAT-207001', qty: 1 }, { materialId: 'MAT-207002', qty: 1 }] },
      { id: 'PRD-207004', name: 'Vệ Sinh Kim Phun & Buồng Đốt', category: 'Bảo dưỡng', unit: 'Lần', price: 650000, cost: 180000, stock: 99 },
      { id: 'PRD-207005', name: 'Bộ Má Phanh Trước Brembo', category: 'Phụ tùng', unit: 'Bộ', price: 1350000, cost: 890000, stock: 4 },
      { id: 'PRD-207006', name: 'Lốp Michelin Primacy 205/55R16', category: 'Lốp & Ắc quy', unit: 'Cái', price: 2450000, cost: 1980000, stock: 8 },
      { id: 'PRD-207007', name: 'Ắc Quy Varta 65Ah (Bảo hành 12T)', category: 'Lốp & Ắc quy', unit: 'Bình', price: 1750000, cost: 1380000, stock: 6 },
      { id: 'PRD-207008', name: 'Cân Chỉnh Thước Lái & Góc Đặt Bánh Xe', category: 'Công thợ', unit: 'Lần', price: 450000, cost: 80000, stock: 99 },
      { id: 'PRD-207009', name: 'Vệ Sinh Dàn Lạnh Nội Soi + Nạp Gas', category: 'Bảo dưỡng', unit: 'Lần', price: 850000, cost: 240000, stock: 99 },
    ],
    orders: [
      { prodIdx: 0, qty: 1, table: '51A-888.99 (Vios - Anh Tuấn)', daysAgo: 0 },
      { prodIdx: 2, qty: 1, table: '51G-234.56 (Mazda 3)', daysAgo: 0 },
      { prodIdx: 3, qty: 2, table: '51H-771.22 (Accent)', daysAgo: 1 },
      { prodIdx: 4, qty: 1, table: '51F-556.11 (City)', daysAgo: 2 },
      { prodIdx: 6, qty: 1, table: '51K-991.02 (CX-5)', daysAgo: 3 },
    ],
    cashbook: [
      { type: 'out', expenseGroup: 'Nhập hàng', title: 'Nhập lô nhớt Castrol & lọc nhớt', partner: 'NPP Phụ Tùng Miền Nam', amount: 3800000, daysAgo: 2 },
      { type: 'out', expenseGroup: 'Bảo trì & Vệ sinh', title: 'Bảo trì cầu nâng & máy nén khí', partner: 'Kỹ thuật Cơ khí', amount: 650000, daysAgo: 1 },
      { type: 'debt', title: 'Công ty Vận Tải Xanh chốt thanh toán cuối tháng', partner: 'Công ty Vận Tải Xanh', amount: 2450000, daysAgo: 0 },
      { type: 'in', title: 'Bảo hiểm thanh toán hồ sơ sửa chữa', partner: 'Bảo Việt', amount: 1850000, daysAgo: 1 },
    ],
    shifts: [{ slot: 'Sáng', openCash: 1000000 }],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Văn Hùng', role: 'Thợ máy chính', phone: '0909111222', shiftRate: 320000, allowance: 800000 },
      { id: 'EMP-200002', name: 'Phạm Quốc Đạt', role: 'Thợ gầm & Điện lạnh', phone: '0918333444', shiftRate: 280000, allowance: 600000 },
      { id: 'EMP-200003', name: 'Trần Thị Lan', role: 'Cố vấn dịch vụ & Thu ngân', phone: '0938555666', shiftRate: 230000, allowance: 500000 },
    ],
  },
  wedding: {
    defaultChannel: 'Tại Studio',
    supplier: 'Xưởng Váy Cưới & Hoa Tươi',
    area: 'Phòng thử váy & Tư vấn',
    products: [
      { id: 'MAT-208011', name: 'Hoa Tươi Nhập Khẩu (Bó Nguyên Liệu)', category: 'Nguyên liệu', unit: 'Bó', price: 0, cost: 320000, stock: 12, isMaterial: true },
      { id: 'MAT-208012', name: 'Ruy Băng Lụa & Phụ Kiện Cài Tóc', category: 'Nguyên liệu', unit: 'Bộ', price: 0, cost: 85000, stock: 30, isMaterial: true },
      { id: 'MAT-208013', name: 'Phôi Album Photobook Cao Cấp 30x30', category: 'Nguyên liệu', unit: 'Cuốn', price: 0, cost: 480000, stock: 15, isMaterial: true },
      { id: 'PRD-208001', name: 'Thuê Váy Cưới Đuôi Cá Luxury', category: 'Váy cưới & Vest', unit: 'Bộ', price: 4500000, cost: 450000, stock: 6 },
      { id: 'PRD-208002', name: 'Thuê Vest Chú Rể Bespoke', category: 'Váy cưới & Vest', unit: 'Bộ', price: 1500000, cost: 150000, stock: 10 },
      { id: 'PRD-208003', name: 'Gói Chụp Pre-Wedding Phim Trường', category: 'Chụp ảnh Studio / Ngoại cảnh', unit: 'Gói', price: 6800000, cost: 2100000, stock: 99 },
      { id: 'PRD-208004', name: 'Trang Điểm Cô Dâu Ngày Cưới (Tại Nhà)', category: 'Trang điểm & Hoa', unit: 'Lần', price: 2500000, cost: 900000, stock: 99 },
      { id: 'PRD-208005', name: 'Hoa Cầm Tay Cô Dâu Tươi Nhập Khẩu', category: 'Trang điểm & Hoa', unit: 'Bó', price: 850000, cost: 405000, stock: 4, deductMode: 'recipe', recipe: [{ materialId: 'MAT-208011', qty: 1 }, { materialId: 'MAT-208012', qty: 1 }] },
      { id: 'PRD-208007', name: 'Thuê Áo Dài Ăn Hỏi Cặp Đôi (Lụa Tơ Tằm)', category: 'Váy cưới & Vest', unit: 'Cặp', price: 2200000, cost: 250000, stock: 8 },
      { id: 'PRD-208008', name: 'Gói Chụp Phóng Sự Cưới 2 Máy (Full Ngày)', category: 'Phóng sự cưới', unit: 'Gói', price: 8500000, cost: 3200000, stock: 99 },
      { id: 'PRD-208006', name: 'Combo Ngày Cưới (Váy + Vest + Makeup + Hoa)', category: 'Gói cưới trọn gói', unit: 'Gói', price: 8500000, cost: 1900000, stock: 0, deductMode: 'recipe', recipe: [{ materialId: 'PRD-208001', qty: 1 }, { materialId: 'PRD-208002', qty: 1 }, { materialId: 'MAT-208011', qty: 1 }] },
    ],
    orders: [
      { prodIdx: 7, qty: 1, table: 'Anh Minh & Chị Hoa (Cưới 15/01)', daysAgo: 0 },
      { prodIdx: 2, qty: 1, table: 'Anh Khoa & Chị Linh', daysAgo: 0 },
      { prodIdx: 0, qty: 1, table: 'Chị Thảo - Thuê váy tiệc', daysAgo: 1 },
      { prodIdx: 6, qty: 1, table: 'Anh Duy & Chị Phương', daysAgo: 2 },
      { prodIdx: 4, qty: 2, table: 'Tiệc cưới Nhà hàng Gem', daysAgo: 3 },
    ],
    cashbook: [
      { type: 'out', expenseGroup: 'Thù lao Ekip / Makeup', title: 'Thanh toán ekip chụp Pre-wedding & Makeup', partner: 'Ekip Photographer Tuấn', amount: 2600000, daysAgo: 1 },
      { type: 'out', expenseGroup: 'Giặt ủi & Bảo quản váy', title: 'Giặt hấp 5 váy cưới cao cấp', partner: 'Tiệm giặt hấp Cao Cấp', amount: 550000, daysAgo: 0 },
      { type: 'debt', title: 'Anh Minh & Chị Hoa còn thanh toán phần tất toán', partner: 'Anh Minh & Chị Hoa', amount: 3900000, daysAgo: 0 },
      { type: 'in', title: 'Thu tiền cọc giữ lịch chụp tháng sau', partner: 'Chị Phương & Anh Duy', amount: 2000000, daysAgo: 2 },
    ],
    shifts: [{ slot: 'Sáng', openCash: 1000000 }, { slot: 'Chiều', openCash: 1000000 }],
    staff: [
      { id: 'EMP-200001', name: 'Nguyễn Khánh Vy', role: 'Tư vấn & Thử váy cưới', phone: '0909111222', shiftRate: 250000, allowance: 700000 },
      { id: 'EMP-200002', name: 'Lê Minh Tuấn', role: 'Photographer chính', phone: '0918333444', shiftRate: 450000, allowance: 1000000 },
      { id: 'EMP-200003', name: 'Trần Ngọc Hân', role: 'Makeup Artist', phone: '0938555666', shiftRate: 380000, allowance: 800000 },
    ],
  },
  interior: {
    defaultChannel: 'Showroom',
    supplier: 'Kho Gỗ An Cường',
    area: 'Showroom & Xưởng',
    products: [
      { id: 'MAT-209001', name: 'Ván MDF Chống Ẩm An Cường 17mm (Tấm)', category: 'Nguyên liệu', unit: 'Tấm', price: 0, cost: 520000, stock: 24, isMaterial: true },
      { id: 'MAT-209002', name: 'Bộ Bản Lề Giảm Chấn Blum', category: 'Nguyên liệu', unit: 'Bộ', price: 0, cost: 165000, stock: 40, isMaterial: true },
      { id: 'MAT-209013', name: 'Ray Trượt Bi 3 Tầng Hafele (Cặp)', category: 'Nguyên liệu', unit: 'Bộ', price: 0, cost: 195000, stock: 32, isMaterial: true },
      { id: 'SEM-209014', name: 'Khung Thùng Tủ Bếp Cắt CNC Sẵn', category: 'Bán thành phẩm', unit: 'md', price: 0, cost: 1450000, stock: 6, isSemiFinished: true },
      { id: 'PRD-209003', name: 'Tủ Bếp Acrylic An Cường (md)', category: 'Tủ bếp & Phụ kiện', unit: 'md', price: 4800000, cost: 1700000, stock: 4, deductMode: 'finished', recipe: [{ materialId: 'MAT-209001', qty: 2 }, { materialId: 'MAT-209002', qty: 4 }] },
      { id: 'PRD-209004', name: 'Giường Ngủ Gỗ Sồi 1m8x2m', category: 'Nội thất phòng ngủ', unit: 'Cái', price: 8900000, cost: 5600000, stock: 3 },
      { id: 'PRD-209005', name: 'Bộ Bàn Ăn 6 Ghế Mặt Đá Ceramic', category: 'Nội thất phòng khách', unit: 'Bộ', price: 11500000, cost: 7400000, stock: 4 },
      { id: 'PRD-209006', name: 'Thi Công Vách TV Lam Sóng (m²)', category: 'Thi công trọn gói', unit: 'm²', price: 1350000, cost: 720000, stock: 99 },
      { id: 'PRD-209007', name: 'Tủ Quần Áo Cánh Kính Khung Nhôm (m²)', category: 'Nội thất phòng ngủ', unit: 'm²', price: 3200000, cost: 1950000, stock: 12 },
      { id: 'PRD-209008', name: 'Sofa Băng Da Microfiber 2m4', category: 'Nội thất phòng khách', unit: 'Bộ', price: 14500000, cost: 9200000, stock: 3 },
    ],
    orders: [
      { prodIdx: 0, qty: 3, table: 'Căn hộ Vinhomes A12 - Chị Mai', daysAgo: 0 },
      { prodIdx: 1, qty: 1, table: 'Nhà phố Thảo Điền - Anh Nam', daysAgo: 0 },
      { prodIdx: 2, qty: 1, table: 'Biệt thự Sala - Anh Hải', daysAgo: 1 },
      { prodIdx: 3, qty: 6, table: 'Căn hộ Vinhomes A12', daysAgo: 2 },
      { prodIdx: 5, qty: 1, table: 'Showroom - Chị Hạnh', daysAgo: 3 },
    ],
    cashbook: [
      { type: 'out', expenseGroup: 'Nhập hàng', title: 'Nhập ván MDF An Cường & phụ kiện Blum', partner: 'Kho Gỗ An Cường', amount: 8400000, daysAgo: 2 },
      { type: 'out', expenseGroup: 'Nhân công lắp đặt / Xưởng', title: 'Chi công thợ lắp đặt công trình Vinhomes', partner: 'Đội thợ Mộc Thành', amount: 2200000, daysAgo: 1 },
      { type: 'debt', title: 'Chị Mai hẹn nghiệm thu thanh toán đợt cuối', partner: 'Chị Mai Vinhomes A12', amount: 6500000, daysAgo: 0 },
      { type: 'in', title: 'Nhận tạm ứng 50% hợp đồng tủ bếp', partner: 'Anh Nam Thảo Điền', amount: 7200000, daysAgo: 1 },
    ],
    shifts: [{ slot: 'Sáng', openCash: 1000000 }],
    staff: [
      { id: 'EMP-200001', name: 'Lê Hoàng Long', role: 'Kiến trúc sư & Khảo sát', phone: '0909111222', shiftRate: 380000, allowance: 1000000 },
      { id: 'EMP-200002', name: 'Nguyễn Tấn Phát', role: 'Thợ mộc trưởng xưởng', phone: '0918333444', shiftRate: 340000, allowance: 800000 },
      { id: 'EMP-200003', name: 'Phạm Thùy Dương', role: 'Tư vấn Showroom & Thu ngân', phone: '0938555666', shiftRate: 240000, allowance: 500000 },
    ],
  },
};

import { getIndustryPreset, normalizeIndustryId } from './industryPresets.js';
import {
  DEFAULT_CASHBOOK_CATEGORIES,
  DEFAULT_CUSTOMER_GROUPS,
  DEFAULT_LOYALTY_CONFIG,
  getDefaultCatalogs,
} from './masterCatalogs.js';

export function getExtraDemoCollections(industryId = 'retail_fnb') {
  const normInd = normalizeIndustryId(industryId);
  const catalogs = getDefaultCatalogs(normInd, {});
  const productCategories = (catalogs.productCategories || []).map((name, idx) => ({
    id: `CAT-${910001 + idx}`,
    name,
    sortOrder: idx + 1,
    active: true,
  }));

  const isServiceInd = ['spa_salon', 'garage', 'wedding', 'rental', 'hotel_homestay', 'clinic'].includes(normInd);
  const isEcomInd = normInd === 'ecom';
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
          name: 'Kích cỡ (Size)',
          multiSelect: false,
          required: true,
          options: [
            { id: 'opt_m', name: 'Size M (Tiêu chuẩn)', priceDelta: 0 },
            { id: 'opt_l', name: 'Size L (Lớn)', priceDelta: 6000 },
          ],
          active: true,
        },
        {
          id: 'OPT-910002',
          name: 'Topping / Tùy chọn thêm',
          multiSelect: true,
          required: false,
          options: [
            { id: 'opt_tc', name: 'Trân châu đường đen', priceDelta: 8000 },
            { id: 'opt_kc', name: 'Kem cheese béo', priceDelta: 10000 },
          ],
          active: true,
        },
      ];

  const todayIso = new Date().toISOString().slice(0, 10);
  const bookings = isEcomInd
    ? [
        {
          id: 'BOK-910001',
          customerName: 'Chị Ngọc Hân (CTV)',
          customerPhone: '0977112233',
          date: todayIso,
          time: '14:30',
          serviceSummary: 'Đặt trước 10 Set Hoa Tulip + Túi kính (Nhận tại kho)',
          items: [],
          staffId: 'EMP-200001',
          staffName: 'Nguyễn Ngọc Trâm',
          depositAmount: 300000,
          depositTxnId: 'TXN-910001',
          status: 'confirmed',
          note: 'Đóng gói sẵn theo thùng sỉ để khách qua lấy chiều nay',
        },
        {
          id: 'BOK-910002',
          customerName: 'Anh Minh Hoàng',
          customerPhone: '0913445782',
          date: todayIso,
          time: '16:00',
          serviceSummary: 'Hẹn xem mẫu Kẽm nhung ánh kim & Chốt đơn sỉ',
          items: [],
          staffId: 'EMP-200002',
          staffName: 'Phạm Hoàng Nam',
          depositAmount: 0,
          status: 'pending',
          note: 'Chờ xác nhận khung giờ ghé kho',
        },
      ]
    : [
        {
          id: 'BOK-910001',
          customerName: 'Chị Ngọc Hân',
          customerPhone: '0977112233',
          date: todayIso,
          time: '14:30',
          serviceSummary: isServiceInd ? 'Gói dịch vụ tiêu chuẩn (Đặt trước)' : 'Đặt bàn 4 người + 2 phần nước',
          items: [],
          staffId: 'EMP-100001',
          staffName: 'Nguyễn Minh Anh',
          depositAmount: 200000,
          depositTxnId: 'TXN-910001',
          status: 'confirmed',
          note: 'Khách hẹn đúng giờ chiều nay',
        },
        {
          id: 'BOK-910002',
          customerName: 'Anh Minh Hoàng',
          customerPhone: '0913445782',
          date: todayIso,
          time: '16:00',
          serviceSummary: isServiceInd ? 'Lịch hẹn tư vấn / bảo dưỡng' : 'Đặt trước đơn mang về',
          items: [],
          staffId: 'EMP-100002',
          staffName: 'Trần Quốc Bảo',
          depositAmount: 0,
          status: 'pending',
          note: 'Chờ xác nhận khung giờ',
        },
      ];

  const combos = isEcomInd
    ? [
        {
          id: 'CMB-910001',
          name: 'Combo Set Tulip + Túi Kính & Thiệp Chúc Mừng',
          price: 89000,
          items: [
            { productId: 'PRD-200002', name: 'Set Làm Hoa Tulip Kẽm Nhung (Đủ Phụ Kiện)', qty: 1 },
            { productId: 'PRD-200012', name: 'Túi Kính Trong Đựng Bó Hoa + Thiệp Chúc Mừng (10 Cái)', qty: 1 },
          ],
          active: true,
        },
      ]
    : [];

  const priceBooks = isEcomInd
    ? [
        { id: 'PRB-910001', name: 'Bảng giá Bán lẻ chuẩn', channel: 'Tại kho (POS)', adjustmentType: 'percent', adjustmentVal: 0, active: true, isDefault: true },
        { id: 'PRB-910002', name: 'Bảng giá Online / Livestream', channel: 'Online', adjustmentType: 'percent', adjustmentVal: -5, active: true, isDefault: false },
        { id: 'PRB-910003', name: 'Bảng giá Khách sỉ / CTV', channel: 'Khách sỉ / Đại lý', adjustmentType: 'percent', adjustmentVal: -15, active: true, isDefault: false },
      ]
    : [
        { id: 'PRB-910001', name: 'Bảng giá tiêu chuẩn', channel: 'Tại quán (POS)', adjustmentType: 'percent', adjustmentVal: 0, active: true, isDefault: true },
        { id: 'PRB-910002', name: 'Bảng giá Khách sỉ / Đặt nhóm', channel: 'Khách sỉ', adjustmentType: 'percent', adjustmentVal: -10, active: true, isDefault: false },
      ];

  return {
    bookings,
    productCategories,
    optionGroups,
    combos,
    priceBooks,
    customerGroups: DEFAULT_CUSTOMER_GROUPS.map((g) => ({ ...g })),
    cashbookCategories: DEFAULT_CASHBOOK_CATEGORIES.map((c) => ({ ...c })),
    loyaltyConfig: { ...DEFAULT_LOYALTY_CONFIG },
  };
}

export function getDemoDataset(industryId) {
  if (industryId === 'ecom') {
    const ecomStaff = [
      { id: 'EMP-200001', name: 'Nguyễn Ngọc Trâm', phone: '0909111222', role: 'Trực Live & Chốt đơn', payPerShift: 240000, otRate: 45000, allowance: 600000, bonus: 300000, deduction: 0, loginEnabled: true, loginEmail: 'ngoctram.sale@gmail.com', accessRole: 'staff', status: 'active' },
      { id: 'EMP-200002', name: 'Phạm Hoàng Nam', phone: '0918333444', role: 'Quản lý Kho & Đối soát COD', payPerShift: 260000, otRate: 50000, allowance: 700000, bonus: 400000, deduction: 0, loginEnabled: true, loginEmail: 'hoangnam.kho@gmail.com', accessRole: 'manager', status: 'active' },
      { id: 'EMP-200003', name: 'Lê Văn Tùng', phone: '0938555666', role: 'Đóng gói & Bàn giao ĐVVC', payPerShift: 190000, otRate: 35000, allowance: 400000, bonus: 150000, deduction: 0, loginEnabled: false, loginEmail: '', accessRole: 'staff', status: 'active' },
    ];
    const ecomShifts = [
      { id: 'SHF-910001', staffId: 'EMP-200001', staffName: 'Nguyễn Ngọc Trâm', shiftSlot: 'Ca Sáng (08:00–14:00)', slot: 'Sáng', area: 'Kho đóng hàng & Live', openingCash: 500000, openCash: 500000, cashSales: 485000, qrSales: 1240000, expectedCash: 985000, checklistDoneIds: ['CHKL-100001', 'CHKL-100002'], status: 'open', date: '2026-02-28', dateStr: '28/02/2026', openedAtStr: '28/02/2026 08:00' },
      { id: 'SHF-910002', staffId: 'EMP-200002', staffName: 'Phạm Hoàng Nam', shiftSlot: 'Ca Chiều (14:00–21:00)', slot: 'Chiều', area: 'Kho đóng hàng & Live', openingCash: 500000, openCash: 500000, cashSales: 720000, qrSales: 1950000, expectedCash: 1220000, closingCash: 1220000, diff: 0, checklistDoneIds: ['CHKL-100001', 'CHKL-100002', 'CHKL-100003', 'CHKL-100004', 'CHKL-100005'], status: 'closed', date: '2026-02-27', dateStr: '27/02/2026', openedAtStr: '27/02/2026 14:00', closedAtStr: '27/02/2026 21:05' },
    ];
    const ecomAttendance = [
      { id: 'ATD-910001', staffId: 'EMP-200001', staffName: 'Nguyễn Ngọc Trâm', shiftId: 'SHF-910001', date: '2026-02-28', dateStr: '28/02/2026', shiftName: 'Ca Sáng (08:00–14:00)', checkIn: '07:56', checkOut: '', hours: 0, otHours: 0, note: 'Đang trực ca live sáng', status: 'working' },
      { id: 'ATD-910002', staffId: 'EMP-200002', staffName: 'Phạm Hoàng Nam', shiftId: 'SHF-910002', date: '2026-02-27', dateStr: '27/02/2026', shiftName: 'Ca Chiều (14:00–21:00)', checkIn: '13:55', checkOut: '21:10', hours: 7.3, otHours: 0.5, note: 'Đối soát COD & bàn giao SPX', status: 'checked_out' },
      { id: 'ATD-910003', staffId: 'EMP-200003', staffName: 'Lê Văn Tùng', date: '2026-02-27', dateStr: '27/02/2026', shiftName: 'Ca Sáng (08:00–17:00)', checkIn: '08:00', checkOut: '18:00', hours: 10.0, otHours: 1, note: 'Đóng gói đơn sale ngày đôi', status: 'checked_out' },
      { id: 'ATD-910004', staffId: 'EMP-200001', staffName: 'Nguyễn Ngọc Trâm', date: '2026-02-26', dateStr: '26/02/2026', shiftName: 'Ca Sáng (08:00–14:00)', checkIn: '07:58', checkOut: '14:15', hours: 6.3, otHours: 0, note: 'Chốt đơn TikTok', status: 'checked_out' },
    ];
    const ecomRoster = {
      'Sáng_T2': 'Nguyễn Ngọc Trâm', 'Chiều_T2': 'Phạm Hoàng Nam', 'Sáng_T3': 'Nguyễn Ngọc Trâm', 'Chiều_T3': 'Lê Văn Tùng',
      'Sáng_T4': 'Phạm Hoàng Nam', 'Chiều_T4': 'Lê Văn Tùng', 'Sáng_T5': 'Nguyễn Ngọc Trâm', 'Chiều_T5': 'Phạm Hoàng Nam',
    };
    return {
      products: ECOM_DEMO_PRODUCTS,
      orders: ECOM_DEMO_ORDERS,
      cashbook: ECOM_DEMO_CASHBOOK,
      shifts: ecomShifts,
      stockIns: ECOM_DEMO_STOCK_INS,
      staff: ecomStaff,
      roster: ecomRoster,
      attendance: ecomAttendance,
    };
  }
  const resolvedId = INDUSTRY_DEMO_CONFIGS[industryId]
    ? industryId
    : (getIndustryPreset(industryId)?.demoBaseId || industryId);
  const cfg = INDUSTRY_DEMO_CONFIGS[resolvedId];
  if (cfg) {
    return buildIndustryDataset(resolvedId, cfg);
  }
  return {
    products: DEMO_PRODUCTS,
    orders: DEMO_ORDERS,
    cashbook: DEMO_CASHBOOK,
    shifts: DEMO_SHIFTS,
    stockIns: DEMO_STOCK_INS,
    staff: DEMO_STAFF,
    roster: DEMO_ROSTER,
    attendance: DEMO_ATTENDANCE,
  };
}
