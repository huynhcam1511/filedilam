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

export const DEMO_SHIFTS = [
  { id: 'SHF-300101', status: 'closed', staffName: 'Thu ngân Ca Sáng', openingCash: 500000, cashSales: 392000, qrSales: 404000, cashOut: 185000, expectedCash: 707000, closingCash: 707000, diff: 0, note: 'Đủ tiền lẻ bàn giao ca chiều', openedAtStr: '22/12/2026 07:00', date: '22/12/2026' },
  { id: 'SHF-300102', status: 'open', staffName: 'Thu ngân Ca Chiều', openingCash: 707000, cashSales: 0, qrSales: 0, cashOut: 0, openedAtStr: '22/12/2026 14:00', date: '22/12/2026' },
];

export const DEMO_STOCK_INS = [
  { id: 'STK-400101', productId: 'MAT-100001', productName: 'Cà phê Hạt Rang Xay (kg)', qty: 5, unitCost: 220000, totalAmount: 1100000, supplier: 'NCC Cà Phê Tây Nguyên', payMode: 'cash', date: '22/12/2026' },
  { id: 'STK-400102', productId: 'PRD-100006', productName: 'Nước Suối Aquafina 500ml', qty: 48, unitCost: 4200, totalAmount: 201600, supplier: 'Đại lý Nước Giải Khát An Tâm', payMode: 'cash', date: '21/12/2026' },
];

export const DEMO_STAFF = [
  { id: 'EMP-500101', name: 'Nguyễn Minh Anh', phone: '0901234567', role: 'Quản lý', payPerShift: 220000, otRate: 40000, allowance: 600000, bonus: 300000, deduction: 0 },
  { id: 'EMP-500102', name: 'Trần Bảo Ngọc', phone: '0912345678', role: 'Thu ngân', payPerShift: 180000, otRate: 35000, allowance: 400000, bonus: 150000, deduction: 0 },
  { id: 'EMP-500103', name: 'Lê Hoàng Nam', phone: '0987654321', role: 'Pha chế / Phục vụ', payPerShift: 170000, otRate: 32000, allowance: 400000, bonus: 0, deduction: 50000 },
];

export const DEMO_ATTENDANCE = [
  { id: 'ATT-600101', staffId: 'EMP-500101', staffName: 'Nguyễn Minh Anh', date: '22/12/2026', checkIn: '06:58', checkOut: '14:30', hours: 7.5, otHours: 1.5, note: 'Kiểm kho cuối ca sáng' },
  { id: 'ATT-600102', staffId: 'EMP-500102', staffName: 'Trần Bảo Ngọc', date: '22/12/2026', checkIn: '13:55', checkOut: '22:00', hours: 8, otHours: 0.5, note: 'Đông khách tối' },
  { id: 'ATT-600103', staffId: 'EMP-500103', staffName: 'Lê Hoàng Nam', date: '22/12/2026', checkIn: '14:00', checkOut: '', hours: 0, otHours: 0, note: 'Đang trong ca' },
];

export const DEMO_ROSTER = {
  'Sáng_T2': 'Nguyễn Minh Anh',
  'Sáng_T3': 'Trần Bảo Ngọc',
  'Sáng_T4': 'Nguyễn Minh Anh',
  'Sáng_T5': 'Trần Bảo Ngọc',
  'Sáng_T6': 'Nguyễn Minh Anh',
  'Sáng_T7': 'Lê Hoàng Nam',
  'Sáng_CN': 'Nguyễn Minh Anh',
  'Chiều_T2': 'Trần Bảo Ngọc',
  'Chiều_T3': 'Lê Hoàng Nam',
  'Chiều_T4': 'Trần Bảo Ngọc',
  'Chiều_T5': 'Lê Hoàng Nam',
  'Chiều_T6': 'Trần Bảo Ngọc',
  'Chiều_T7': 'Nguyễn Minh Anh',
  'Chiều_CN': 'Trần Bảo Ngọc',
  'Tối_T2': 'Lê Hoàng Nam',
  'Tối_T3': 'Nguyễn Minh Anh',
  'Tối_T4': 'Lê Hoàng Nam',
  'Tối_T5': 'Nguyễn Minh Anh',
  'Tối_T6': 'Lê Hoàng Nam',
  'Tối_T7': 'Trần Bảo Ngọc',
  'Tối_CN': 'Lê Hoàng Nam',
};

export const DEMO_ORDERS = [
  { id: 'POS-810751', items: [{ id: 'PRD-100001', name: 'Cà phê Sữa Đá (Ly L)', price: 29000, qty: 2 }, { id: 'PRD-100004', name: 'Bánh Mì Thịt Nguội Đặc Biệt', price: 25000, qty: 1 }], subtotal: 83000, discount: 0, total: 83000, paymentMethod: 'vietqr', dateStr: '22/12/2026', timeStr: '08:15' },
  { id: 'POS-810752', items: [{ id: 'PRD-100002', name: 'Trà Đào Cam Sả', price: 35000, qty: 3 }], subtotal: 105000, discount: 5000, total: 100000, paymentMethod: 'cash', dateStr: '22/12/2026', timeStr: '09:40' },
  { id: 'POS-810753', items: [{ id: 'PRD-100008', name: 'Matcha Latte Kem Cheese', price: 42000, qty: 2 }], subtotal: 84000, discount: 0, total: 84000, paymentMethod: 'vietqr', dateStr: '22/12/2026', timeStr: '10:25' },
  { id: 'POS-810754', items: [{ id: 'PRD-100012', name: 'Combo Sáng (Cà phê + Bánh mì)', price: 49000, qty: 2 }], subtotal: 98000, discount: 0, total: 98000, paymentMethod: 'cash', dateStr: '21/12/2026', timeStr: '07:50' },
  { id: 'POS-810755', items: [{ id: 'PRD-100009', name: 'Bạc Xỉu Đá Say', price: 32000, qty: 4 }], subtotal: 128000, discount: 8000, total: 120000, paymentMethod: 'vietqr', dateStr: '21/12/2026', timeStr: '14:10' },
  { id: 'POS-810756', items: [{ id: 'PRD-100006', name: 'Nước Suối Aquafina 500ml', price: 10000, qty: 5 }, { id: 'PRD-100011', name: 'Sting Dâu (Chai 330ml)', price: 12000, qty: 3 }], subtotal: 86000, discount: 0, total: 86000, paymentMethod: 'cash', dateStr: '20/12/2026', timeStr: '16:05' },
  { id: 'POS-810757', items: [{ id: 'PRD-100003', name: 'Trà Sữa Trân Châu Đường Đen', price: 39000, qty: 3 }], subtotal: 117000, discount: 0, total: 117000, paymentMethod: 'vietqr', dateStr: '20/12/2026', timeStr: '19:30' },
  { id: 'POS-810758', items: [{ id: 'PRD-100010', name: 'Xôi Mặn Thập Cẩm', price: 27000, qty: 4 }], subtotal: 108000, discount: 0, total: 108000, paymentMethod: 'cash', dateStr: '19/12/2026', timeStr: '07:20' },
];

export const DEMO_CASHBOOK = [
  { id: 'TXN-200101', type: 'in', title: 'Doanh thu bán hàng ca sáng', amount: 267000, partner: 'Khách lẻ', date: '22/12/2026', time: '11:30' },
  { id: 'TXN-200102', type: 'out', title: 'Nhập sữa đặc & cà phê hạt', amount: 420000, partner: 'NCC Minh Phát', date: '22/12/2026', time: '07:45' },
  { id: 'TXN-200103', type: 'debt', title: 'Khách quen A.Tuấn ghi nợ', amount: 145000, partner: 'Anh Tuấn (0909123456)', date: '21/12/2026', time: '17:20' },
  { id: 'TXN-200104', type: 'out', title: 'Tiền đá viên & ly nhựa', amount: 185000, partner: 'Đại lý Bao Bì An Tâm', date: '21/12/2026', time: '08:10' },
  { id: 'TXN-200105', type: 'in', title: 'A.Hùng thanh toán nợ tuần trước', amount: 210000, partner: 'Anh Hùng (0918223344)', date: '20/12/2026', time: '15:00' },
  { id: 'TXN-200106', type: 'out', title: 'Thanh toán tiền điện tháng 12', amount: 350000, partner: 'EVN TP.HCM', date: '19/12/2026', time: '10:00' },
];
