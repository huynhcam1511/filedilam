export const DEMO_PRODUCTS = [
  { id: 'PRD-100001', name: 'Cà phê Sữa Đá (Ly L)', price: 29000, cost: 9500, stock: 48, category: 'Đồ uống' },
  { id: 'PRD-100002', name: 'Trà Đào Cam Sả', price: 35000, cost: 12000, stock: 32, category: 'Đồ uống' },
  { id: 'PRD-100003', name: 'Trà Sữa Trân Châu Đường Đen', price: 39000, cost: 14000, stock: 4, category: 'Đồ uống' },
  { id: 'PRD-100004', name: 'Bánh Mì Thịt Nguội Đặc Biệt', price: 25000, cost: 12500, stock: 18, category: 'Đồ ăn' },
  { id: 'PRD-100005', name: 'Bánh Croissant Bơ Pháp', price: 28000, cost: 13000, stock: 3, category: 'Đồ ăn' },
  { id: 'PRD-100006', name: 'Nước Suối Aquafina 500ml', price: 10000, cost: 4200, stock: 96, category: 'Đóng chai' },
  { id: 'PRD-100007', name: 'Bò Húc Thái Lan (Lon)', price: 18000, cost: 11500, stock: 5, category: 'Đóng chai' },
  { id: 'PRD-100008', name: 'Matcha Latte Kem Cheese', price: 42000, cost: 15500, stock: 24, category: 'Đồ uống' },
];

export const DEMO_ORDERS = [
  {
    id: 'POS-810751',
    items: [
      { id: 'PRD-100001', name: 'Cà phê Sữa Đá (Ly L)', price: 29000, qty: 2 },
      { id: 'PRD-100004', name: 'Bánh Mì Thịt Nguội Đặc Biệt', price: 25000, qty: 1 },
    ],
    subtotal: 83000,
    discount: 0,
    total: 83000,
    paymentMethod: 'vietqr',
    dateStr: '22/12/2026',
    timeStr: '08:15',
  },
  {
    id: 'POS-810752',
    items: [{ id: 'PRD-100002', name: 'Trà Đào Cam Sả', price: 35000, qty: 3 }],
    subtotal: 105000,
    discount: 5000,
    total: 100000,
    paymentMethod: 'cash',
    dateStr: '22/12/2026',
    timeStr: '09:40',
  },
  {
    id: 'POS-810753',
    items: [{ id: 'PRD-100008', name: 'Matcha Latte Kem Cheese', price: 42000, qty: 2 }],
    subtotal: 84000,
    discount: 0,
    total: 84000,
    paymentMethod: 'vietqr',
    dateStr: '22/12/2026',
    timeStr: '10:25',
  },
];

export const DEMO_CASHBOOK = [
  { id: 'TXN-200101', type: 'in', title: 'Doanh thu bán hàng ca sáng', amount: 267000, partner: 'Khách lẻ', date: '22/12/2026', time: '11:30' },
  { id: 'TXN-200102', type: 'out', title: 'Nhập sữa đặc & cà phê hạt', amount: 420000, partner: 'NCC Minh Phát', date: '22/12/2026', time: '07:45' },
  { id: 'TXN-200103', type: 'debt', title: 'Khách quen A.Tuấn ghi nợ', amount: 145000, partner: 'Anh Tuấn (0909123456)', date: '21/12/2026', time: '17:20' },
];
