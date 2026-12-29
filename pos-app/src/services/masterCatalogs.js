import { resolveIndustryPreset } from './industryPresets.js';

const BASE_EXPENSE_CATEGORIES = [
  { id: 'EXP-100001', name: 'Mặt bằng', kind: 'fixed', color: 'bg-indigo-500' },
  { id: 'EXP-100002', name: 'Nhân viên', kind: 'fixed', color: 'bg-emerald-500' },
  { id: 'EXP-100003', name: 'Điện nước', kind: 'fixed', color: 'bg-sky-500' },
  { id: 'EXP-100004', name: 'Internet & POS', kind: 'fixed', color: 'bg-violet-500' },
  { id: 'EXP-100005', name: 'Bảo trì & Vệ sinh', kind: 'fixed', color: 'bg-teal-500' },
  { id: 'EXP-200001', name: 'Nhập hàng', kind: 'variable', color: 'bg-amber-500' },
  { id: 'EXP-200002', name: 'Bao bì & Tiêu hao', kind: 'variable', color: 'bg-orange-500' },
  { id: 'EXP-200003', name: 'Vận chuyển / Ship', kind: 'variable', color: 'bg-cyan-500' },
  { id: 'EXP-200004', name: 'Marketing & KM', kind: 'variable', color: 'bg-pink-500' },
  { id: 'EXP-200005', name: 'Chi khác', kind: 'variable', color: 'bg-slate-400' },
];

const INDUSTRY_CATALOG_OVERRIDES = {
  retail_fnb: {
    productCategories: ['Đồ uống', 'Đồ ăn', 'Đóng chai', 'Topping', 'Combo', 'Nguyên liệu'],
    units: ['Ly', 'Phần', 'Cái', 'Chai', 'Lon', 'kg', 'g', 'ml', 'Hộp'],
    salesChannels: ['Tại quán (POS)', 'Mang đi', 'Giao tận nơi', 'Đặt lịch / Đặt bàn', 'Online (Facebook / Zalo)', 'Khách sỉ / Đặt tiệc'],
    incomeSources: ['Thu nợ khách', 'Thu đặt cọc / đặt tiệc', 'Hoàn tiền NCC', 'Thu khác'],
  },
  restaurant: {
    productCategories: ['Món chính', 'Khai vị & Món kèm', 'Lẩu / Nướng', 'Đồ uống', 'Combo nhóm', 'Nguyên liệu bếp'],
    units: ['Phần', 'Tô', 'Nồi', 'Đĩa', 'Lon', 'Chai', 'kg'],
    salesChannels: ['Tại bàn (POS)', 'Mang về', 'Đặt bàn trước', 'Giao tận nơi', 'Đặt tiệc / Khách đoàn'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Gas & Than đá bếp', kind: 'variable', color: 'bg-amber-600' },
    ],
    incomeSources: ['Thu tiền bàn', 'Thu cọc đặt tiệc', 'Thu nợ khách quen', 'Thu khác'],
  },
  central_kitchen: {
    productCategories: ['Bánh kem & Bánh ngọt', 'Bánh mì & Đồ sáng', 'Mẻ bán thành phẩm', 'Suất ăn / Set quà', 'Nguyên liệu làm bánh'],
    units: ['Ổ', 'Cái', 'Hộp', 'Mẻ', 'Kg', 'Suất', 'g'],
    salesChannels: ['Tại tiệm (POS)', 'Đặt bánh theo lịch', 'Giao chi nhánh', 'Online (Facebook / Zalo)', 'Khách sỉ / Doanh nghiệp'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Hộp bánh & Nến trang trí', kind: 'variable', color: 'bg-orange-500' },
    ],
    incomeSources: ['Thu cọc đặt bánh', 'Thu giao hàng chi nhánh', 'Thu nợ đại lý', 'Thu khác'],
  },
  fashion: {
    productCategories: ['Áo', 'Quần / Váy', 'Giày dép', 'Phụ kiện', 'Set / Combo'],
    units: ['Cái', 'Bộ', 'Đôi', 'Hộp', 'Chai', 'Túi'],
    salesChannels: ['Tại cửa hàng (POS)', 'Online', 'Facebook / Zalo', 'Giao tận nơi', 'Khách sỉ'],
    incomeSources: ['Thu nợ khách', 'Thu cọc giữ hàng', 'Hoàn tiền xưởng / NCC', 'Thu khác'],
  },
  beauty_cosmetics: {
    productCategories: ['Chăm sóc da (Skincare)', 'Trang điểm (Makeup)', 'Nước hoa', 'Chăm sóc tóc & Body', 'Combo / Quà tặng'],
    units: ['Chai', 'Hộp', 'Tuýp', 'Lọ', 'Ống', 'Set'],
    salesChannels: ['Tại cửa hàng (POS)', 'Shopee', 'TikTok Shop', 'Zalo / FB', 'Khách sỉ / CTV'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Hàng mẫu / Quà tặng kèm', kind: 'variable', color: 'bg-pink-500' },
    ],
    incomeSources: ['Thu tiền COD sàn', 'Thu nợ CTV / Sỉ', 'Hoàn tiền hãng / NCC', 'Thu khác'],
  },
  mom_baby: {
    productCategories: ['Sữa bột & Dinh dưỡng', 'Tã bỉm', 'Quần áo sơ sinh', 'Đồ dùng ăn dặm & Bình sữa', 'Xe đẩy & Nôi cũi', 'Combo Đi sinh'],
    units: ['Lon', 'Bịch', 'Bộ', 'Hộp', 'Chiếc', 'Thùng'],
    salesChannels: ['Tại cửa hàng (POS)', 'Zalo / FB', 'Shopee', 'Giao tận nhà', 'Khách thân thiết'],
    incomeSources: ['Thu cọc giữ đồ sơ sinh', 'Thu tiền giao tận nhà', 'Thu chiết khấu hãng sữa', 'Thu khác'],
  },
  pharmacy: {
    productCategories: ['Thuốc kê đơn & Không kê đơn', 'Thực phẩm chức năng', 'Vitamin & Khoáng chất', 'Thiết bị y tế', 'Chăm sóc mẹ & bé', 'Vật tư tiêu hao'],
    units: ['Hộp', 'Vỉ', 'Viên', 'Chai', 'Lọ', 'Tuýp', 'Chiếc'],
    salesChannels: ['Tại quầy thuốc (POS)', 'Tư vấn Zalo / Hotline', 'Giao tận nhà', 'Khách quen định kỳ'],
    incomeSources: ['Thu bán thuốc tại quầy', 'Thu nợ phòng khám / khách quen', 'Chiết khấu hãng dược', 'Thu khác'],
  },
  medical_clinic: {
    productCategories: ['Khám & Tư vấn', 'Thủ thuật / Điều trị', 'Gói liệu trình', 'Thuốc & Dược phẩm', 'Vật tư y tế tiêu hao'],
    units: ['Lượt', 'Gói', 'Răng', 'Mũi', 'Buổi', 'Hộp'],
    salesChannels: ['Tại phòng khám', 'Đặt lịch Zalo / Hotline', 'Facebook / Fanpage', 'Giới thiệu'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Thù lao Bác sĩ / KTV', kind: 'variable', color: 'bg-sky-600' },
      { id: 'EXP-200007', name: 'Xử lý rác thải y tế & Labo', kind: 'variable', color: 'bg-amber-600' },
    ],
    incomeSources: ['Thu phí khám & điều trị', 'Thu cọc liệu trình', 'Thu trả góp / công nợ', 'Thu khác'],
  },
  grocery: {
    productCategories: ['Đồ khô & Gia vị', 'Nước giải khát', 'Bánh kẹo', 'Hóa mỹ phẩm', 'Tươi sống'],
    units: ['Cái', 'Gói', 'Thùng', 'Chai', 'Lon', 'Hộp', 'kg'],
    salesChannels: ['Tại quầy (POS)', 'Giao tận nhà (Zalo)', 'Khách sỉ / Tạp hóa con'],
    incomeSources: ['Thu nợ khách', 'Chiết khấu / Thưởng NCC', 'Thu khác'],
  },
  seafood_fresh: {
    productCategories: ['Hải sản tươi sống', 'Hải sản khô & Đặc sản', 'Thịt tươi & Gia cầm', 'Rau củ & Trái cây', 'Đóng khay / Combo lẩu'],
    units: ['Kg', 'Con', 'Khay', 'Thùng', 'Túi', 'Lạng'],
    salesChannels: ['Tại vựa / Sạp (POS)', 'Giao sỉ Nhà hàng', 'Zalo / FB đặt hàng', 'Giao hỏa tốc nội thành'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Đá lạnh, Thùng xốp & Oxy', kind: 'variable', color: 'bg-cyan-600' },
    ],
    incomeSources: ['Thu nợ nhà hàng / mối sỉ', 'Thu cọc hàng đặt trước', 'Thu bán lẻ tại vựa', 'Thu khác'],
  },
  retail_general: {
    productCategories: ['Hàng theo trend', 'Đồ gia dụng & Bếp', 'Combo Set quà tặng', 'Phụ kiện tiện ích', 'Bao bì & Vật tư', 'Nguyên liệu'],
    units: ['Cái', 'Bó', 'Bộ', 'Hộp', 'Cuộn', 'Xấp', 'Thùng', 'Túi', 'Kiện'],
    salesChannels: ['Tại kho (POS)', 'Shopee', 'TikTok Shop', 'Zalo / FB', 'Khách sỉ / Đại lý'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Phí giao hàng / Chiết khấu kênh', kind: 'variable', color: 'bg-rose-500' },
      { id: 'EXP-200007', name: 'Quảng cáo & Livestream', kind: 'variable', color: 'bg-pink-500' },
    ],
    incomeSources: ['Thu tiền giao hàng / COD', 'Hoàn phí vận chuyển', 'Thu nợ CTV / Khách sỉ', 'Thu khác'],
  },
  construction: {
    productCategories: ['Xi măng & Cát đá', 'Sắt thép', 'Gạch ốp lát', 'Sơn & Chống thấm', 'Điện nước'],
    units: ['Bao', 'Cây', 'm³', 'm²', 'Thùng', 'Cuộn', 'Kg'],
    salesChannels: ['Tại kho / Cửa hàng', 'Chủ thầu / Công trình', 'Zalo đặt hàng', 'Đại lý'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Thuê xe & Bốc xếp', kind: 'variable', color: 'bg-amber-600' },
    ],
    incomeSources: ['Thu công nợ chủ thầu', 'Thu tạm ứng công trình', 'Hoàn tiền đại lý', 'Thu khác'],
  },
  transport: {
    productCategories: ['Tuyến cố định', 'Giao hàng chành', 'Thu hộ COD', 'Phụ phí tuyến'],
    units: ['Chuyến', 'Kiện', 'Tấn', 'Km'],
    salesChannels: ['Tại bến / Chành', 'Hotline / Zalo', 'Đối tác / Hợp đồng', 'Shop TMĐT'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Dầu & Nhiên liệu', kind: 'variable', color: 'bg-amber-600' },
      { id: 'EXP-200007', name: 'Phí cầu đường / Bến bãi', kind: 'variable', color: 'bg-orange-500' },
    ],
    incomeSources: ['Thu cước vận chuyển', 'Thu nợ đối tác', 'Đối soát COD', 'Thu khác'],
  },
  rental: {
    productCategories: ['Tiền phòng', 'Điện / Nước', 'Dịch vụ chung', 'Cọc & Phí khác'],
    units: ['Phòng', 'Tháng', 'Đêm', 'kWh', 'm³', 'Lần'],
    salesChannels: ['Thu trực tiếp', 'Chuyển khoản hàng tháng', 'Đặt phòng Online', 'Môi giới / Ký gửi'],
    incomeSources: ['Thu tiền phòng', 'Thu tiền cọc', 'Thu điện nước dịch vụ', 'Thu khác'],
  },
  equipment_rental: {
    productCategories: ['Máy ảnh & Ống kính', 'Trang phục & Phụ kiện', 'Xe tự lái & Xe máy', 'Đồ cắm trại & Sự kiện', 'Phụ thu & Bồi thường'],
    units: ['Ngày', 'Bộ', 'Chiếc', 'Giờ', 'Combo'],
    salesChannels: ['Tại cửa hàng', 'Đặt lịch Zalo / FB', 'Website', 'Khách đoàn / Ekip'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Bảo trì, Vệ sinh & Khấu hao thiết bị', kind: 'variable', color: 'bg-amber-600' },
    ],
    incomeSources: ['Thu tiền thuê thiết bị', 'Thu tiền cọc thế chân', 'Thu phụ phí quá giờ', 'Thu khác'],
  },
  spa_salon: {
    productCategories: ['Chăm sóc da', 'Tóc & Tạo kiểu', 'Nail & Mi', 'Liệu trình', 'Mỹ phẩm bán lẻ'],
    units: ['Lần', 'Buổi', 'Gói', 'Chai', 'Hộp'],
    salesChannels: ['Tại tiệm (POS)', 'Đặt lịch Zalo', 'Facebook / Fanpage', 'TikTok', 'Giới thiệu'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Hoa hồng KTV', kind: 'variable', color: 'bg-emerald-600' },
    ],
    incomeSources: ['Thu thẻ liệu trình', 'Thu đặt lịch / Cọc', 'Thu nợ khách', 'Thu khác'],
  },
  flower_gift: {
    productCategories: ['Hoa bó & Giỏ hoa tươi', 'Kệ hoa khai trương', 'Cây cảnh & Bonsai', 'Hoa sáp & Hoa kẽm nhung', 'Giỏ quà & Phụ liệu gói'],
    units: ['Bó', 'Chậu', 'Kệ', 'Giỏ', 'Cành', 'Hộp'],
    salesChannels: ['Tại shop (POS)', 'Đặt giao Zalo / FB', 'Website', 'Shopee', 'Khách doanh nghiệp'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Giao hoa hỏa tốc & Chăm sóc vườn', kind: 'variable', color: 'bg-rose-500' },
    ],
    incomeSources: ['Thu cọc đặt hoa / kệ', 'Thu đơn giao tận nơi', 'Thu nợ khách doanh nghiệp', 'Thu khác'],
  },
  electronics: {
    productCategories: ['Điện thoại & Laptop', 'Phụ kiện công nghệ', 'Điện máy & Gia dụng', 'Camera & Smart Home', 'Dịch vụ sửa chữa & Linh kiện'],
    units: ['Chiếc', 'Bộ', 'Cái', 'Lần', 'Mắt'],
    salesChannels: ['Tại cửa hàng (POS)', 'Zalo / Hotline', 'Shopee', 'TikTok Shop', 'Khách công trình'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Chi phí bảo hành & Đổi trả', kind: 'variable', color: 'bg-sky-600' },
    ],
    incomeSources: ['Thu bán máy & phụ kiện', 'Thu công sửa chữa', 'Thu trả góp / công nợ', 'Thu khác'],
  },
  garage: {
    productCategories: ['Bảo dưỡng', 'Phụ tùng', 'Dầu nhớt', 'Lốp & Ắc quy', 'Công thợ'],
    units: ['Lần', 'Cái', 'Bộ', 'Bình', 'Lít'],
    salesChannels: ['Tại xưởng', 'Đặt lịch Zalo / Hotline', 'Bảo hiểm', 'Xe doanh nghiệp'],
    incomeSources: ['Thu sửa chữa bảo dưỡng', 'Thu nợ gara / bảo hiểm', 'Thu khác'],
  },
  wedding: {
    productCategories: ['Váy cưới & Vest', 'Chụp ảnh Studio / Ngoại cảnh', 'Phóng sự cưới', 'Trang điểm & Hoa', 'Gói cưới trọn gói'],
    units: ['Gói', 'Bộ', 'Lần', 'Album', 'Hợp đồng'],
    salesChannels: ['Tại Studio', 'Facebook / Fanpage', 'TikTok', 'Zalo tư vấn', 'Giới thiệu'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Thù lao Ekip / Makeup', kind: 'variable', color: 'bg-rose-500' },
      { id: 'EXP-200007', name: 'Giặt ủi & Bảo quản váy', kind: 'variable', color: 'bg-amber-500' },
    ],
    incomeSources: ['Thu cọc hợp đồng cưới', 'Thu tất toán ngày cưới', 'Thu thuê váy / vest lẻ', 'Thu khác'],
  },
  interior: {
    productCategories: ['Nội thất phòng khách', 'Nội thất phòng ngủ', 'Tủ bếp & Phụ kiện', 'Thi công trọn gói', 'Vật liệu gỗ & Đá'],
    units: ['Bộ', 'm²', 'md', 'Cái', 'Hạng mục'],
    salesChannels: ['Showroom', 'Zalo / Hotline', 'Kiến trúc sư giới thiệu', 'Công trình dự án'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Nhân công lắp đặt / Xưởng', kind: 'variable', color: 'bg-amber-600' },
      { id: 'EXP-200007', name: 'Vận chuyển công trình', kind: 'variable', color: 'bg-cyan-500' },
    ],
    incomeSources: ['Thu tạm ứng đợt 1', 'Thu nghiệm thu bàn giao', 'Thu công nợ công trình', 'Thu khác'],
  },
  sports_fitness: {
    productCategories: ['Thẻ hội viên & Gói PT', 'Thuê sân theo giờ', 'Dụng cụ & Trang phục thể thao', 'Thực phẩm bổ sung', 'Nước & Phụ kiện tại sân'],
    units: ['Gói', 'Tháng', 'Giờ', 'Buổi', 'Cái', 'Hũ'],
    salesChannels: ['Tại quầy CLB (POS)', 'Đặt sân Zalo / Hotline', 'Facebook / Fanpage', 'Khách đoàn / Giải đấu'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Hoa hồng PT / HLV & Bảo trì sân', kind: 'variable', color: 'bg-amber-600' },
    ],
    incomeSources: ['Thu phí hội viên / PT', 'Thu tiền đặt sân', 'Thu bán đồ thể thao', 'Thu khác'],
  },
  books_stationery: {
    productCategories: ['Sách & Truyện', 'Văn phòng phẩm', 'In ấn & Photocopy', 'Bảng hiệu & Tem nhãn', 'Họa cụ & Nhạc cụ'],
    units: ['Cuốn', 'Ram', 'Trang', 'Cái', 'Hộp', 'm²'],
    salesChannels: ['Tại tiệm (POS)', 'Zalo gửi file in', 'Shopee', 'Khách công ty / Trường học'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Mực in, Giấy & Vật tư gia công', kind: 'variable', color: 'bg-indigo-500' },
    ],
    incomeSources: ['Thu tiền in ấn / VPP', 'Thu cọc đơn in số lượng lớn', 'Thu công nợ doanh nghiệp', 'Thu khác'],
  },
  jewelry_watch: {
    productCategories: ['Trang sức Vàng / Bạc', 'Nhẫn cưới & Đá quý', 'Đồng hồ chính hãng', 'Mắt kính & Tròng thuốc', 'Dịch vụ sửa chữa & Xi mạ'],
    units: ['Chiếc', 'Chỉ', 'Cặp', 'Vòng', 'Bộ', 'Lần'],
    salesChannels: ['Tại cửa hàng (POS)', 'Zalo / FB tư vấn', 'Shopee', 'Đặt chế tác riêng'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Tiền công thợ kim hoàn & Kiểm định', kind: 'variable', color: 'bg-amber-600' },
    ],
    incomeSources: ['Thu bán trang sức / đồng hồ', 'Thu cọc chế tác / cắt kính', 'Thu đổi & chênh lệch', 'Thu khác'],
  },
  pet_agri: {
    productCategories: ['Thức ăn & Pate thú cưng', 'Spa Tắm tỉa & Khách sạn Pet', 'Cá cảnh & Thủy sinh', 'Phân bón & Hạt giống', 'Thức ăn chăn nuôi & Vật tư'],
    units: ['Bao', 'Túi', 'Lần', 'Ngày', 'Chai', 'Con'],
    salesChannels: ['Tại cửa hàng (POS)', 'Đặt lịch Spa Zalo', 'Shopee', 'Giao sỉ nhà vườn / Trại'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Bốc xếp & Vận chuyển hàng bao', kind: 'variable', color: 'bg-amber-600' },
    ],
    incomeSources: ['Thu bán hàng & Dịch vụ Pet', 'Thu công nợ mùa vụ nông nghiệp', 'Thu cọc khách sạn Pet', 'Thu khác'],
  },
  textile_garment: {
    productCategories: ['Vải cây & Vải khúc', 'Đơn hàng may gia công', 'Đồng phục & Áo thun', 'Phụ liệu may mặc', 'Dịch vụ In / Thêu'],
    units: ['Kg', 'Mét', 'Cái', 'Bộ', 'Cuộn', 'Lô'],
    salesChannels: ['Tại kho / Xưởng', 'Khách sỉ / Brand đặt may', 'Zalo / Hotline', 'Bán lẻ Online'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Lương thợ may / Cắt / Ủi theo sản phẩm', kind: 'variable', color: 'bg-amber-600' },
      { id: 'EXP-200007', name: 'Gia công In / Thêu / Nhuộm ngoài', kind: 'variable', color: 'bg-indigo-500' },
    ],
    incomeSources: ['Thu cọc đơn đặt may', 'Thu nghiệm thu giao hàng', 'Thu công nợ sỉ vải', 'Thu khác'],
  },
  manufacturing_craft: {
    productCategories: ['Thành phẩm sản xuất', 'Đơn gia công theo yêu cầu', 'Bán thành phẩm', 'Nguyên vật liệu đầu vào', 'Phụ kiện & Bao bì đóng gói'],
    units: ['Cái', 'Bộ', 'Lô', 'Kg', 'Mét', 'Thùng'],
    salesChannels: ['Tại xưởng', 'Đại lý / Nhà phân phối', 'Zalo / Hợp đồng B2B', 'Online / TMĐT'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Nhân công xưởng & Gia công ngoài', kind: 'variable', color: 'bg-amber-600' },
      { id: 'EXP-200007', name: 'Khấu hao máy móc & Điện 3 pha', kind: 'variable', color: 'bg-sky-600' },
    ],
    incomeSources: ['Thu tạm ứng lệnh sản xuất', 'Thu tất toán xuất xưởng', 'Thu công nợ đại lý', 'Thu khác'],
  },
  laundry_cleaning: {
    productCategories: ['Giặt sấy theo kg', 'Giặt hấp cao cấp', 'Spa giày & Túi hiệu', 'Vệ sinh rèm – sofa – nệm', 'Nước giặt & Phụ liệu'],
    units: ['Kg', 'Món', 'Đôi', 'Bộ', 'Lượt', 'Chai'],
    salesChannels: ['Tại tiệm (POS)', 'Nhận / Trả tận nhà', 'Zalo / Hotline', 'Khách sạn / Đối tác'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Nước giặt, Xả & Hóa chất tẩy', kind: 'variable', color: 'bg-sky-600' },
      { id: 'EXP-200007', name: 'Điện 3 pha, Nước & Bảo trì máy', kind: 'variable', color: 'bg-amber-600' },
    ],
    incomeSources: ['Thu tiền giặt tại quầy', 'Thu cọc đơn giặt hấp', 'Thu nợ đối tác / khách sạn', 'Thu khác'],
  },
  education_tutoring: {
    productCategories: ['Khóa học theo gói buổi', 'Học phí theo tháng', 'Gia sư kèm 1-1', 'Lớp năng khiếu & Luyện thi', 'Giáo trình & Học cụ'],
    units: ['Khóa', 'Buổi', 'Tháng', 'Cuốn', 'Bộ'],
    salesChannels: ['Tại trung tâm (POS)', 'Tư vấn Zalo / Hotline', 'Facebook / Fanpage', 'Phụ huynh giới thiệu'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Thù lao Giáo viên & Trợ giảng', kind: 'variable', color: 'bg-indigo-600' },
      { id: 'EXP-200007', name: 'In ấn Giáo trình & Học cụ', kind: 'variable', color: 'bg-amber-600' },
    ],
    incomeSources: ['Thu học phí khóa / gói buổi', 'Thu cọc giữ chỗ lớp', 'Thu tiền giáo trình & đồng phục', 'Thu khác'],
  },
  ecom: {
    productCategories: ['Kẽm nhung', 'Combo Set', 'Phụ kiện', 'Giá sỉ', 'Nguyên liệu', 'Bán thành phẩm', 'Quà tặng'],
    units: ['Cái', 'Bó', 'Bộ', 'Hộp', 'Cuộn', 'Xấp', 'Thùng', 'Túi', 'Kiện'],
    salesChannels: ['Tại kho (POS)', 'Online', 'Facebook / Zalo', 'Giao tận nơi', 'Khách sỉ / Đại lý'],
    extraExpenses: [
      { id: 'EXP-200006', name: 'Phí giao hàng / Chiết khấu kênh', kind: 'variable', color: 'bg-rose-500' },
      { id: 'EXP-200007', name: 'Quảng cáo', kind: 'variable', color: 'bg-pink-500' },
      { id: 'EXP-200008', name: 'Đóng gói', kind: 'variable', color: 'bg-orange-500' },
    ],
    incomeSources: ['Thu tiền giao hàng / COD', 'Hoàn phí vận chuyển', 'Hoàn tiền NCC', 'Thu khác'],
  },
};

const DEFAULT_PAYMENT_METHODS = [
  'Tiền mặt',
  'Chuyển khoản / VietQR',
  'Ví điện tử (MoMo / ZaloPay)',
  'Quẹt thẻ POS',
  'Ghi nợ / Công nợ',
  'Thu hộ khi giao (COD)',
];

const DEFAULT_SALES_CHANNELS = [
  'Tại quán (POS)',
  'Mang đi',
  'Giao tận nơi',
  'Đặt lịch',
  'Online',
  'Khách sỉ',
];

export const DEFAULT_CASHBOOK_CATEGORIES = [
  { id: 'CBC-100001', key: 'booking_deposit', name: 'Đặt cọc / Giữ lịch', type: 'in', pnlGroup: 'G1', pnlLabel: 'G1. Đặt cọc', includeInPnl: true, system: true },
  { id: 'CBC-100002', key: 'customer_debt_collect', name: 'Thu nợ khách hàng', type: 'in', pnlGroup: 'cashflow', pnlLabel: 'Thu công nợ', includeInPnl: false, system: true },
  { id: 'CBC-100003', key: 'other_income', name: 'Thu nhập khác (Thưởng / Hoàn tiền)', type: 'in', pnlGroup: 'G2', pnlLabel: 'G2. Thu khác', includeInPnl: true, system: false },
  { id: 'CBC-100004', key: 'owner_capital_in', name: 'Chủ tiệm góp thêm vốn quỹ', type: 'in', pnlGroup: 'non_pnl', pnlLabel: 'Ngoài P&L', includeInPnl: false, system: false },
  { id: 'CBC-200001', key: 'operating_expense', name: 'Chi phí vận hành (Mặt bằng, Điện nước...)', type: 'out', pnlGroup: 'F', pnlLabel: 'F. Chi phí vận hành', includeInPnl: true, system: true },
  { id: 'CBC-200002', key: 'payroll_expense', name: 'Chi lương & Hoa hồng nhân viên', type: 'out', pnlGroup: 'F', pnlLabel: 'F. Chi phí nhân sự', includeInPnl: true, system: true },
  { id: 'CBC-200003', key: 'supplier_import', name: 'Chi nhập hàng / Trả nợ NCC', type: 'out', pnlGroup: 'cashflow', pnlLabel: 'Nhập kho / Trả NCC', includeInPnl: false, system: true },
  { id: 'CBC-200004', key: 'owner_withdraw', name: 'Rút vốn / Chuyển quỹ nội bộ', type: 'out', pnlGroup: 'non_pnl', pnlLabel: 'Ngoài P&L', includeInPnl: false, system: false },
];

export const DEFAULT_CUSTOMER_GROUPS = [
  { id: 'CGR-100001', name: 'Khách lẻ', discountPercent: 0, minSpend: 0, note: 'Nhóm mặc định' },
  { id: 'CGR-100002', name: 'Khách thân thiết', discountPercent: 5, minSpend: 2000000, note: 'Giảm 5% tự động tại POS' },
  { id: 'CGR-100003', name: 'Khách VIP', discountPercent: 10, minSpend: 5000000, note: 'Giảm 10% tự động tại POS' },
  { id: 'CGR-100004', name: 'Khách sỉ / Đại lý', discountPercent: 15, minSpend: 10000000, note: 'Áp dụng giá/chiết khấu sỉ' },
];

export const DEFAULT_LOYALTY_CONFIG = {
  id: 'default',
  enabled: false,
  earnAmountPerPoint: 10000,
  pointValueVnd: 1000,
  minRedeemPoints: 10,
  maxRedeemPercent: 50,
  applyOnDiscountedOrder: false,
};

const DEFAULT_WAREHOUSES = [
  { id: 'KHO-100001', code: 'KHO-CHINH', name: 'Kho chính cửa hàng', address: '', manager: 'Chủ tiệm' },
];

const DEFAULT_ZALO_TEMPLATES = [
  {
    id: 'ZAL-100001',
    name: 'Nhắc công nợ khách hàng',
    content: 'Dạ chào anh/chị {TenKhach}, tiệm xin gửi thông báo đơn hàng {MaDon} còn công nợ {SoTien}. Anh/chị hỗ trợ thanh toán giúp tiệm nhé. Cảm ơn anh/chị!',
  },
  {
    id: 'ZAL-100002',
    name: 'Xác nhận đơn & gửi VietQR',
    content: 'Dạ cảm ơn {TenKhach} đã đặt đơn {MaDon} trị giá {SoTien}. Tiệm gửi mã QR thanh toán để anh/chị kiểm tra và xác nhận đơn ạ.',
  },
];

export const DEFAULT_SHIFT_CHECKLISTS = [
  { id: 'CHKL-100001', stage: 'Đầu ca', role: 'Thu ngân', title: 'Đếm tiền lẻ đầu két & kiểm tra kết nối máy in / mã VietQR', order: 1 },
  { id: 'CHKL-100002', stage: 'Đầu ca', role: 'Thu ngân', title: 'Lau dọn quầy thu ngân, dụng cụ và kiểm tra hàng trưng bày', order: 2 },
  { id: 'CHKL-100003', stage: 'Trong ca', role: 'Quản lý', title: 'Kiểm tra nguyên liệu / hàng tồn sắp hết để lập phiếu nhập kịp thời', order: 3 },
  { id: 'CHKL-100004', stage: 'Đóng ca', role: 'Thu ngân', title: 'Đối soát đủ các đơn chuyển khoản VietQR / tạm thu đã nhận tiền trong ca', order: 4 },
  { id: 'CHKL-100005', stage: 'Đóng ca', role: 'Quản lý', title: 'Kiểm đếm tiền mặt trong két, nhập số thực tế & chốt ca bàn giao', order: 5 },
];

export function getDefaultCatalogs(industryId = 'retail_fnb', workspace = {}) {
  const cleanId = String(industryId || '').trim().toLowerCase();
  const resolved = cleanId ? resolveIndustryPreset(cleanId) : null;
  const ov =
    INDUSTRY_CATALOG_OVERRIDES[cleanId] ||
    (resolved?.l1Id && INDUSTRY_CATALOG_OVERRIDES[resolved.l1Id]) ||
    (resolved?.demoBaseId && INDUSTRY_CATALOG_OVERRIDES[resolved.demoBaseId]) ||
    INDUSTRY_CATALOG_OVERRIDES.retail_fnb;
  const expenseCategories = [
    ...BASE_EXPENSE_CATEGORIES,
    ...(ov.extraExpenses || []),
  ];
  const paymentAccounts = [
    {
      id: 'ACC-100001',
      label: 'Tiền mặt tại két',
      type: 'cash',
      bankBin: '',
      accountNo: '',
      accountName: '',
      active: true,
      isDefault: false,
    },
    {
      id: 'ACC-100002',
      label: workspace?.accountNo
        ? `${workspace.bankShort || 'Ngân hàng'} • ${workspace.accountNo}`
        : 'Tài khoản VietQR chính',
      type: 'bank',
      bankBin: workspace?.bankBin || '970422',
      accountNo: workspace?.accountNo || '',
      accountName: workspace?.accountName || '',
      active: true,
      isDefault: true,
    },
  ];
  return {
    productCategories: [...(ov.productCategories || INDUSTRY_CATALOG_OVERRIDES.retail_fnb.productCategories)],
    units: [...(ov.units || INDUSTRY_CATALOG_OVERRIDES.retail_fnb.units)],
    expenseCategories,
    paymentAccounts,
    incomeSources: [...(ov.incomeSources || INDUSTRY_CATALOG_OVERRIDES.retail_fnb.incomeSources)],
    paymentMethods: [...DEFAULT_PAYMENT_METHODS],
    salesChannels: [...(ov.salesChannels || DEFAULT_SALES_CHANNELS)],
    warehouses: DEFAULT_WAREHOUSES.map((w) => ({ ...w })),
    zaloTemplates: DEFAULT_ZALO_TEMPLATES.map((z) => ({ ...z })),
    cashbookCategories: DEFAULT_CASHBOOK_CATEGORIES.map((c) => ({ ...c })),
    customerGroups: DEFAULT_CUSTOMER_GROUPS.map((g) => ({ ...g })),
    loyaltyConfig: { ...DEFAULT_LOYALTY_CONFIG },
  };
}

export function getCatalogStorageKey(wsId, industryId) {
  return `fdl_master_catalogs_${wsId || 'demo'}_${industryId || 'core'}`;
}

export function loadWorkspaceCatalogs(wsId, industryId, workspace = {}) {
  const defaults = getDefaultCatalogs(industryId, workspace);
  try {
    const raw = localStorage.getItem(getCatalogStorageKey(wsId, industryId));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      productCategories: Array.isArray(parsed.productCategories) && parsed.productCategories.length ? parsed.productCategories : defaults.productCategories,
      units: Array.isArray(parsed.units) && parsed.units.length ? parsed.units : defaults.units,
      expenseCategories: Array.isArray(parsed.expenseCategories) && parsed.expenseCategories.length ? parsed.expenseCategories : defaults.expenseCategories,
      paymentAccounts: Array.isArray(parsed.paymentAccounts) && parsed.paymentAccounts.length ? parsed.paymentAccounts : defaults.paymentAccounts,
      incomeSources: Array.isArray(parsed.incomeSources) && parsed.incomeSources.length ? parsed.incomeSources : defaults.incomeSources,
      paymentMethods: Array.isArray(parsed.paymentMethods) && parsed.paymentMethods.length ? parsed.paymentMethods : defaults.paymentMethods,
      salesChannels: Array.isArray(parsed.salesChannels) && parsed.salesChannels.length ? parsed.salesChannels : defaults.salesChannels,
      warehouses: Array.isArray(parsed.warehouses) && parsed.warehouses.length ? parsed.warehouses : defaults.warehouses,
      zaloTemplates: Array.isArray(parsed.zaloTemplates) && parsed.zaloTemplates.length ? parsed.zaloTemplates : defaults.zaloTemplates,
      cashbookCategories: Array.isArray(parsed.cashbookCategories) && parsed.cashbookCategories.length ? parsed.cashbookCategories : defaults.cashbookCategories,
      customerGroups: Array.isArray(parsed.customerGroups) && parsed.customerGroups.length ? parsed.customerGroups : defaults.customerGroups,
      loyaltyConfig: parsed.loyaltyConfig && typeof parsed.loyaltyConfig === 'object' ? { ...defaults.loyaltyConfig, ...parsed.loyaltyConfig } : defaults.loyaltyConfig,
    };
  } catch {
    return defaults;
  }
}

export function saveWorkspaceCatalogs(wsId, industryId, catalogs) {
  try {
    localStorage.setItem(getCatalogStorageKey(wsId, industryId), JSON.stringify(catalogs));
  } catch {}
}
