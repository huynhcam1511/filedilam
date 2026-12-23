export const DEMO_PRODUCTS = [
  { id: 'PRD-100001', name: 'Cà phê Sữa Đá (Ly L)', price: 29000, cost: 9500, stock: 48, category: 'Đồ uống', recipe: [{ materialId: 'MAT-100001', qty: 0.025 }, { materialId: 'MAT-100002', qty: 0.04 }, { materialId: 'MAT-100003', qty: 1 }] },
  { id: 'PRD-100002', name: 'Trà Đào Cam Sả', price: 35000, cost: 12000, stock: 32, category: 'Đồ uống' },
  { id: 'PRD-100003', name: 'Trà Sữa Trân Châu Đường Đen', price: 39000, cost: 14000, stock: 4, category: 'Đồ uống' },
  { id: 'PRD-100004', name: 'Bánh Mì Thịt Nguội Đặc Biệt', price: 25000, cost: 12500, stock: 18, category: 'Đồ ăn' },
  { id: 'PRD-100005', name: 'Bánh Croissant Bơ Pháp', price: 28000, cost: 13000, stock: 3, category: 'Đồ ăn' },
  { id: 'PRD-100006', name: 'Nước Suối Aquafina 500ml', price: 10000, cost: 4200, stock: 96, category: 'Đóng chai' },
  { id: 'PRD-100007', name: 'Bò Húc Thái Lan (Lon)', price: 18000, cost: 11500, stock: 5, category: 'Đóng chai' },
  { id: 'PRD-100008', name: 'Matcha Latte Kem Cheese', price: 42000, cost: 15500, stock: 24, category: 'Đồ uống' },
  { id: 'PRD-100009', name: 'Bạc Xỉu Đá Say', price: 32000, cost: 10500, stock: 40, category: 'Đồ uống' },
  { id: 'PRD-100010', name: 'Xôi Mặn Thập Cẩm', price: 27000, cost: 14000, stock: 15, category: 'Đồ ăn' },
  { id: 'PRD-100011', name: 'Sting Dâu (Chai 330ml)', price: 12000, cost: 7200, stock: 60, category: 'Đóng chai' },
  { id: 'PRD-100012', name: 'Combo Sáng (Cà phê + Bánh mì)', price: 49000, cost: 21000, stock: 25, category: 'Combo' },
  { id: 'MAT-100001', name: 'Cà phê Hạt Rang Xay (kg)', price: 0, cost: 220000, stock: 12, category: 'Nguyên liệu', isMaterial: true },
  { id: 'MAT-100002', name: 'Sữa Đặc Có Đường (lon)', price: 0, cost: 28000, stock: 24, category: 'Nguyên liệu', isMaterial: true },
  { id: 'MAT-100003', name: 'Ly Nhựa Nắp Cầu 500ml (cái)', price: 0, cost: 1200, stock: 320, category: 'Nguyên liệu', isMaterial: true },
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

  let ordSeq = 810701;
  let txnSeq = 200101;
  let shfSeq = 300101;
  let stkSeq = 400101;

  months.forEach((m, mIdx) => {
    const mm = String(m.month).padStart(2, '0');
    m.days.forEach((d, dIdx) => {
      const dd = String(d).padStart(2, '0');
      const dateStr = `${dd}/${mm}/${m.year}`;
      const isoDate = `${m.year}-${mm}-${dd}`;

      // 3 đơn tiêu biểu mỗi ngày chọn (sáng / trưa / chiều) -> tổng 36 ngày * 2-3 đơn = 96 đơn qua 3 tháng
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

        orders.push({
          id: `POS-${ordSeq++}`,
          items,
          subtotal,
          discount,
          total,
          paymentMethod: pm,
          splitCashAmount,
          splitQrAmount,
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
    cashbook.push(
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Mặt bằng', title: `Tiền thuê mặt bằng (Tháng ${mm}/${m.year})`, amount: m.rent, partner: 'Chủ mặt bằng', date: `05/${mm}/${m.year}`, time: '09:00' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Điện nước', title: `Tiền điện, nước & Internet (Tháng ${mm}/${m.year})`, amount: m.util, partner: 'EVN & VNPT', date: `12/${mm}/${m.year}`, time: '10:30' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Nhân viên', title: `Lương nhân viên & phụ cấp (Tháng ${mm}/${m.year})`, amount: m.payroll, partner: 'Nhân sự quán', date: `28/${mm}/${m.year}`, time: '17:00' },
      { id: `TXN-${txnSeq++}`, type: 'out', expenseGroup: 'Nhập hàng', title: `Nhập cà phê hạt, sữa & ly (Tháng ${mm}/${m.year})`, amount: m.stockCost, partner: 'NCC Minh Phát', date: `10/${mm}/${m.year}`, time: '08:00' },
      { id: `TXN-${txnSeq++}`, type: 'in', title: `Thu đối tác đặt tiệc / ship tháng ${mm}/${m.year}`, amount: 650000 + mIdx * 150000, partner: 'Khách doanh nghiệp', date: `18/${mm}/${m.year}`, time: '14:20' },
      { id: `TXN-${txnSeq++}`, type: 'debt', title: `Khách quen ghi nợ tháng ${mm}/${m.year}`, amount: 145000 + mIdx * 35000, partner: 'Anh Tuấn (0909123456)', date: `22/${mm}/${m.year}`, time: '18:10' }
    );

    stockIns.push(
      { id: `STK-${stkSeq++}`, productId: 'MAT-100001', productName: 'Cà phê Hạt Rang Xay (kg)', qty: 10, unitCost: 220000, totalAmount: 2200000, supplier: 'NCC Cà Phê Tây Nguyên', payMode: 'cash', date: `06/${mm}/${m.year}` },
      { id: `STK-${stkSeq++}`, productId: 'PRD-100006', productName: 'Nước Suối Aquafina 500ml', qty: 48, unitCost: 4200, totalAmount: 201600, supplier: 'Đại lý Nước An Tâm', payMode: 'cash', date: `16/${mm}/${m.year}` }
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
export const DEMO_ATTENDANCE = [];
