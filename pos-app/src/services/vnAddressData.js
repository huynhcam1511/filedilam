// Danh mục địa giới hành chính Việt Nam 2 cấp (Tỉnh / Thành phố → Phường / Xã) dùng offline 100%

function normalizeVnSearch(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function stripProvincePrefix(norm) {
  return norm.replace(/^(tp\.?|thanh pho|tinh)\s+/i, '').trim();
}

export const VN_ADMIN_LEVEL2 = [
  {
    code: '79',
    name: 'TP. Hồ Chí Minh',
    wards: [
      'Phường Bến Nghé', 'Phường Bến Thành', 'Phường Cầu Kho', 'Phường Cầu Ông Lãnh', 'Phường Cô Giang',
      'Phường Đa Kao', 'Phường Nguyễn Cư Trinh', 'Phường Nguyễn Thái Bình', 'Phường Phạm Ngũ Lão', 'Phường Tân Định',
      'Phường Võ Thị Sáu', 'Phường 1 (Quận 3)', 'Phường 2 (Quận 3)', 'Phường 3 (Quận 3)', 'Phường 4 (Quận 3)',
      'Phường 5 (Quận 3)', 'Phường 9 (Quận 3)', 'Phường 10 (Quận 3)', 'Phường 11 (Quận 3)', 'Phường 12 (Quận 3)',
      'Phường 13 (Quận 3)', 'Phường 14 (Quận 3)', 'Phường An Phú', 'Phường Thảo Điền', 'Phường Thủ Thiêm',
      'Phường Bình Trưng Đông', 'Phường Bình Trưng Tây', 'Phường Cát Lái', 'Phường Hiệp Bình Chánh',
      'Phường Hiệp Bình Phước', 'Phường Linh Chiểu', 'Phường Linh Đông', 'Phường Linh Tây', 'Phường Linh Trung',
      'Phường Linh Xuân', 'Phường Tam Bình', 'Phường Tam Phú', 'Phường Trường Thọ', 'Phường Long Bình',
      'Phường Long Phước', 'Phường Long Thạnh Mỹ', 'Phường Long Trường', 'Phường Phú Hữu', 'Phường Phước Bình',
      'Phường Phước Long A', 'Phường Phước Long B', 'Phường Tân Phú (TP. Thủ Đức)', 'Phường Tăng Nhơn Phú A',
      'Phường Tăng Nhơn Phú B', 'Phường Bình Thuận', 'Phường Phú Mỹ', 'Phường Phú Thuận', 'Phường Tân Hưng',
      'Phường Tân Kiểng', 'Phường Tân Phong', 'Phường Tân Phú (Quận 7)', 'Phường Tân Quy', 'Phường Tân Thuận Đông',
      'Phường Tân Thuận Tây', 'Phường An Lạc', 'Phường An Lạc A', 'Phường Bình Hưng Hòa', 'Phường Bình Hưng Hòa A',
      'Phường Bình Hưng Hòa B', 'Phường Bình Trị Đông', 'Phường Bình Trị Đông A', 'Phường Bình Trị Đông B',
      'Phường Tân Tạo', 'Phường Tân Tạo A', 'Phường Hiệp Thành', 'Phường Tân Chánh Hiệp', 'Phường Tân Hưng Thuận',
      'Phường Tân Thới Hiệp', 'Phường Tân Thới Nhất', 'Phường Thạnh Lộc', 'Phường Thạnh Xuân', 'Phường Thới An',
      'Phường Trung Mỹ Tây', 'Phường Tân Sơn Nhì', 'Phường Tây Thạnh', 'Phường Sơn Kỳ', 'Phường Tân Quý',
      'Phường Tân Thành', 'Phường Phú Thọ Hòa', 'Phường Phú Thạnh', 'Phường Phú Trung', 'Phường Hòa Thạnh',
      'Phường Hiệp Tân', 'Phường Tân Thới Hòa', 'Xã Bình Hưng', 'Xã Vĩnh Lộc A', 'Xã Vĩnh Lộc B',
      'Xã Bà Điểm', 'Xã Xuân Thới Thượng', 'Xã Tân Xuân', 'Xã Củ Chi', 'Xã Nhà Bè', 'Xã Cần Giờ',
    ],
  },
  {
    code: '01',
    name: 'Hà Nội',
    wards: [
      'Phường Hoàn Kiếm', 'Phường Cửa Nam', 'Phường Ba Đình', 'Phường Ngọc Hà', 'Phường Giảng Võ',
      'Phường Hai Bà Trưng', 'Phường Vĩnh Tuy', 'Phường Bạch Mai', 'Phường Đống Đa', 'Phường Kim Liên',
      'Phường Văn Miếu - Quốc Tử Giám', 'Phường Láng', 'Phường Ô Chợ Dừa', 'Phường Hồng Hà', 'Phường Lĩnh Nam',
      'Phường Hoàng Mai', 'Phường Vĩnh Hưng', 'Phường Tương Mai', 'Phường Định Công', 'Phường Hoàng Liệt',
      'Phường Yên Sở', 'Phường Thanh Xuân', 'Phường Khương Đình', 'Phường Phương Liệt', 'Phường Cầu Giấy',
      'Phường Nghĩa Đô', 'Phường Yên Hòa', 'Phường Tây Hồ', 'Phường Phú Thượng', 'Phường Tây Tựu',
      'Phường Phú Diễn', 'Phường Xuân Đỉnh', 'Phường Đông Ngạc', 'Phường Thượng Cát', 'Phường Từ Liêm',
      'Phường Xuân Phương', 'Phường Tây Mỗ', 'Phường Đại Mỗ', 'Phường Long Biên', 'Phường Bồ Đề',
      'Phường Việt Hưng', 'Phường Phúc Lợi', 'Phường Hà Đông', 'Phường Dương Nội', 'Phường Yên Nghĩa',
      'Phường Phú Lương', 'Phường Kiến Hưng', 'Phường Sơn Tây', 'Phường Tùng Thiện', 'Xã Đông Anh',
      'Xã Gia Lâm', 'Xã Thanh Trì', 'Xã Hoài Đức', 'Xã Đan Phượng', 'Xã Sóc Sơn', 'Xã Thường Tín',
    ],
  },
  {
    code: '48',
    name: 'Đà Nẵng',
    wards: [
      'Phường Hải Châu', 'Phường Thạch Thang', 'Phường Phước Ninh', 'Phường Hòa Cường', 'Phường Thanh Khê',
      'Phường An Khê', 'Phường Xuân Hà', 'Phường Chính Gián', 'Phường Sơn Trà', 'Phường An Hải Bắc',
      'Phường An Hải Nam', 'Phường Mân Thái', 'Phường Nại Hiên Đông', 'Phường Phước Mỹ', 'Phường Thọ Quang',
      'Phường Ngũ Hành Sơn', 'Phường Mỹ An', 'Phường Khuê Mỹ', 'Phường Hòa Hải', 'Phường Hòa Quý',
      'Phường Liên Chiểu', 'Phường Hòa Khánh Bắc', 'Phường Hòa Khánh Nam', 'Phường Hòa Minh',
      'Phường Cẩm Lệ', 'Phường Hòa An', 'Phường Hòa Phát', 'Phường Hòa Thọ Đông', 'Phường Hòa Thọ Tây',
      'Phường Khuê Trung', 'Xã Hòa Vang', 'Xã Hòa Tiến', 'Xã Hòa Nhơn', 'Xã Hòa Sơn', 'Xã Hòa Liên',
    ],
  },
  {
    code: '31',
    name: 'Hải Phòng',
    wards: [
      'Phường Hồng Bàng', 'Phường Hoàng Văn Thụ', 'Phường Minh Khai', 'Phường Thượng Lý', 'Phường Sở Dầu',
      'Phường Ngô Quyền', 'Phường Máy Chai', 'Phường Máy Tơ', 'Phường Cầu Đất', 'Phường Gia Viên',
      'Phường Lê Chân', 'Phường An Biên', 'Phường Cát Dài', 'Phường Hàng Kênh', 'Phường Kênh Dương',
      'Phường Hải An', 'Phường Đằng Hải', 'Phường Đằng Lâm', 'Phường Đông Hải 1', 'Phường Đông Hải 2',
      'Phường Kiến An', 'Phường Đồ Sơn', 'Phường Dương Kinh', 'Phường Thủy Nguyên', 'Xã An Dương', 'Xã An Lão',
    ],
  },
  {
    code: '92',
    name: 'Cần Thơ',
    wards: [
      'Phường Ninh Kiều', 'Phường Tân An', 'Phường An Hòa', 'Phường An Nghiệp', 'Phường An Cư',
      'Phường Cái Khế', 'Phường Hưng Lợi', 'Phường Xuân Khánh', 'Phường An Bình', 'Phường Bình Thủy',
      'Phường An Thới', 'Phường Bùi Hữu Nghĩa', 'Phường Long Tuyền', 'Phường Trà Nóc', 'Phường Cái Răng',
      'Phường Lê Bình', 'Phường Hưng Phú', 'Phường Hưng Thạnh', 'Phường Ô Môn', 'Phường Thốt Nốt',
      'Xã Phong Điền', 'Xã Cờ Đỏ', 'Xã Thới Lai', 'Xã Vĩnh Thạnh',
    ],
  },
  {
    code: '89',
    name: 'An Giang',
    wards: [
      'Phường Mỹ Bình', 'Phường Mỹ Long', 'Phường Mỹ Xuyên', 'Phường Đông Xuyên', 'Phường Bình Khánh',
      'Phường Mỹ Phước', 'Phường Mỹ Quý', 'Phường Mỹ Thạnh', 'Phường Châu Phú A', 'Phường Châu Phú B',
      'Phường Núi Sam', 'Phường Long Thạnh', 'Phường Long Châu', 'Xã Thoại Sơn', 'Xã Tri Tôn', 'Xã Chợ Mới',
    ],
  },
  {
    code: '77',
    name: 'Bà Rịa - Vũng Tàu',
    wards: [
      'Phường 1 (Vũng Tàu)', 'Phường 2 (Vũng Tàu)', 'Phường 3 (Vũng Tàu)', 'Phường 4 (Vũng Tàu)',
      'Phường 7 (Vũng Tàu)', 'Phường 8 (Vũng Tàu)', 'Phường Nguyễn An Ninh', 'Phường Thắng Nhất',
      'Phường Thắng Tam', 'Phường Rạch Dừa', 'Phường Phước Trung', 'Phường Phước Hiệp', 'Phường Long Toàn',
      'Phường Phú Mỹ', 'Phường Tân Phước', 'Xã Long Sơn', 'Xã Xuyên Mộc', 'Xã Đất Đỏ', 'Xã Côn Đảo',
    ],
  },
  {
    code: '24',
    name: 'Bắc Giang',
    wards: [
      'Phường Hoàng Văn Thụ', 'Phường Ngô Quyền', 'Phường Trần Nguyên Hãn', 'Phường Trần Phú',
      'Phường Lê Lợi', 'Phường Mỹ Độ', 'Phường Xương Giang', 'Phường Dĩnh Kế', 'Phường Nếnh',
      'Phường Bích Động', 'Xã Tân Yên', 'Xã Lạng Giang', 'Xã Hiệp Hòa', 'Xã Lục Nam', 'Xã Lục Ngạn',
    ],
  },
  {
    code: '06',
    name: 'Bắc Kạn',
    wards: [
      'Phường Đức Xuân', 'Phường Nguyễn Thị Minh Khai', 'Phường Phùng Chí Kiên', 'Phường Sông Cầu',
      'Phường Huyền Tụng', 'Phường Xuất Hóa', 'Xã Dương Quang', 'Xã Nông Thượng', 'Xã Ba Bể', 'Xã Chợ Đồn',
    ],
  },
  {
    code: '95',
    name: 'Bạc Liêu',
    wards: [
      'Phường 1 (Bạc Liêu)', 'Phường 2 (Bạc Liêu)', 'Phường 3 (Bạc Liêu)', 'Phường 5 (Bạc Liêu)',
      'Phường 7 (Bạc Liêu)', 'Phường 8 (Bạc Liêu)', 'Phường Nhà Mát', 'Phường Giá Rai',
      'Phường Hộ Phòng', 'Phường Láng Tròn', 'Xã Vĩnh Trạch', 'Xã Hiệp Thành', 'Xã Hòa Bình',
    ],
  },
  {
    code: '27',
    name: 'Bắc Ninh',
    wards: [
      'Phường Suối Hoa', 'Phường Tiền An', 'Phường Ninh Xá', 'Phường Vệ An', 'Phường Đại Phúc',
      'Phường Kinh Bắc', 'Phường Võ Cường', 'Phường Vũ Ninh', 'Phường Khắc Niệm', 'Phường Đông Ngàn',
      'Phường Đồng Nguyên', 'Phường Từ Sơn', 'Phường Quế Võ', 'Phường Thuận Thành', 'Xã Yên Phong', 'Xã Tiên Du',
    ],
  },
  {
    code: '83',
    name: 'Bến Tre',
    wards: [
      'Phường An Hội', 'Phường Phú Khương', 'Phường Phú Tân', 'Phường 4 (Bến Tre)', 'Phường 5 (Bến Tre)',
      'Phường 6 (Bến Tre)', 'Phường 7 (Bến Tre)', 'Phường 8 (Bến Tre)', 'Xã Mỹ Thạnh An',
      'Xã Sơn Đông', 'Xã Bình Phú', 'Xã Châu Thành', 'Xã Ba Tri', 'Xã Mỏ Cày Nam',
    ],
  },
  {
    code: '52',
    name: 'Bình Định',
    wards: [
      'Phường Lê Hồng Phong', 'Phường Lê Lợi', 'Phường Lý Thường Kiệt', 'Phường Ngô Mây',
      'Phường Nguyễn Văn Cừ', 'Phường Quang Trung', 'Phường Thị Nại', 'Phường Trần Hưng Đạo',
      'Phường Trần Phú', 'Phường Ghềnh Ráng', 'Phường Nhơn Bình', 'Phường Nhơn Phú',
      'Phường Bình Định', 'Phường Bồng Sơn', 'Xã Nhơn Lý', 'Xã Nhơn Hải', 'Xã Tây Sơn',
    ],
  },
  {
    code: '74',
    name: 'Bình Dương',
    wards: [
      'Phường Phú Cường', 'Phường Hiệp Thành', 'Phường Chánh Nghĩa', 'Phường Phú Hòa', 'Phường Phú Lợi',
      'Phường Phú Thọ', 'Phường Định Hòa', 'Phường Hòa Phú', 'Phường Thuận Giao', 'Phường An Phú',
      'Phường Bình Chuẩn', 'Phường Bình Hòa', 'Phường Lái Thiêu', 'Phường Dĩ An', 'Phường An Bình',
      'Phường Bình An', 'Phường Tân Đông Hiệp', 'Phường Đông Hòa', 'Phường Mỹ Phước', 'Phường Tân Uyên',
    ],
  },
  {
    code: '70',
    name: 'Bình Phước',
    wards: [
      'Phường Tân Bình', 'Phường Tân Đồng', 'Phường Tân Phú', 'Phường Tân Thiện', 'Phường Tân Xuân',
      'Phường Tiến Thành', 'Phường An Lộc', 'Phường Hưng Chiến', 'Phường Phú Đức', 'Phường Phước Bình',
      'Phường Thác Mơ', 'Xã Tiến Hưng', 'Xã Chơn Thành', 'Xã Đồng Phú', 'Xã Bù Đăng',
    ],
  },
  {
    code: '60',
    name: 'Bình Thuận',
    wards: [
      'Phường Bình Hưng', 'Phường Đức Long', 'Phường Đức Nghĩa', 'Phường Đức Thắng', 'Phường Hàm Tiến',
      'Phường Hưng Long', 'Phường Lạc Đạo', 'Phường Mũi Né', 'Phường Phú Hài', 'Phường Phú Tài',
      'Phường Phú Thủy', 'Phường Phú Trinh', 'Phường Thanh Hải', 'Phường Xuân An', 'Phường Phước Lộc',
      'Xã Tiến Lợi', 'Xã Tiến Thành', 'Xã Hàm Thuận Bắc', 'Xã Tuy Phong',
    ],
  },
  {
    code: '96',
    name: 'Cà Mau',
    wards: [
      'Phường 1 (Cà Mau)', 'Phường 2 (Cà Mau)', 'Phường 4 (Cà Mau)', 'Phường 5 (Cà Mau)',
      'Phường 6 (Cà Mau)', 'Phường 7 (Cà Mau)', 'Phường 8 (Cà Mau)', 'Phường 9 (Cà Mau)',
      'Phường Tân Thành', 'Phường Tân Xuyên', 'Xã An Xuyên', 'Xã Lý Văn Lâm', 'Xã Năm Căn', 'Xã Đất Mũi',
    ],
  },
  {
    code: '04',
    name: 'Cao Bằng',
    wards: [
      'Phường Hợp Giang', 'Phường Sông Bằng', 'Phường Sông Hiến', 'Phường Tân Giang', 'Phường Hòa Chung',
      'Phường Duyệt Trung', 'Phường Đề Thám', 'Phường Ngọc Xuân', 'Xã Hưng Đạo', 'Xã Vĩnh Quang', 'Xã Trùng Khánh',
    ],
  },
  {
    code: '66',
    name: 'Đắk Lắk',
    wards: [
      'Phường Tân Lợi', 'Phường Tân An', 'Phường Tân Lập', 'Phường Tân Tiến', 'Phường Tân Thành',
      'Phường Tự An', 'Phường Thành Công', 'Phường Thành Nhất', 'Phường Thắng Lợi', 'Phường Thống Nhất',
      'Phường Ea Tam', 'Phường Khánh Xuân', 'Phường An Bình', 'Phường Buôn Hồ', 'Xã Cư Êbur', 'Xã Ea Kao',
    ],
  },
  {
    code: '67',
    name: 'Đắk Nông',
    wards: [
      'Phường Nghĩa Đức', 'Phường Nghĩa Phú', 'Phường Nghĩa Tân', 'Phường Nghĩa Thành', 'Phường Nghĩa Trung',
      'Phường Quảng Thành', 'Xã Đắk Nia', 'Xã Đắk R\'Moan', 'Xã Đắk Mil', 'Xã Cư Jút', 'Xã Đắk Song',
    ],
  },
  {
    code: '11',
    name: 'Điện Biên',
    wards: [
      'Phường Him Lam', 'Phường Mường Thanh', 'Phường Nam Thanh', 'Phường Noong Bua',
      'Phường Tân Thanh', 'Phường Thanh Bình', 'Phường Thanh Trường', 'Phường Na Lay',
      'Xã Thanh Minh', 'Xã Tà Lèng', 'Xã Điện Biên', 'Xã Tuần Giáo',
    ],
  },
  {
    code: '75',
    name: 'Đồng Nai',
    wards: [
      'Phường Trảng Dài', 'Phường Tân Phong', 'Phường Tân Hiệp', 'Phường Tân Tiến', 'Phường Tân Mai',
      'Phường Thống Nhất', 'Phường Trung Dũng', 'Phường Quang Vinh', 'Phường Quyết Thắng', 'Phường Hố Nai',
      'Phường Long Bình', 'Phường Long Bình Tân', 'Phường Tam Hiệp', 'Phường Tam Hòa', 'Phường An Bình',
      'Phường Bửu Long', 'Phường Hóa An', 'Phường Xuân Bình', 'Phường Xuân Trung', 'Xã Long Thành', 'Xã Nhơn Trạch',
    ],
  },
  {
    code: '87',
    name: 'Đồng Tháp',
    wards: [
      'Phường 1 (Cao Lãnh)', 'Phường 2 (Cao Lãnh)', 'Phường 3 (Cao Lãnh)', 'Phường 4 (Cao Lãnh)',
      'Phường 6 (Cao Lãnh)', 'Phường 11 (Cao Lãnh)', 'Phường Hòa Thuận', 'Phường Mỹ Ngãi',
      'Phường Mỹ Phú', 'Phường 1 (Sa Đéc)', 'Phường 2 (Sa Đéc)', 'Phường 3 (Sa Đéc)',
      'Phường An Hòa (Sa Đéc)', 'Phường An Thạnh (Hồng Ngự)', 'Xã Tân Quy Đông', 'Xã Lai Vung',
    ],
  },
  {
    code: '64',
    name: 'Gia Lai',
    wards: [
      'Phường Diên Hồng', 'Phường Đống Đa', 'Phường Hoa Lư', 'Phường Hội Phú', 'Phường Hội Thương',
      'Phường Ia Kring', 'Phường Phù Đổng', 'Phường Tây Sơn', 'Phường Thắng Lợi', 'Phường Thống Nhất',
      'Phường Trà Bá', 'Phường Yên Đỗ', 'Phường Yên Thế', 'Phường An Bình', 'Xã Biển Hồ', 'Xã Chư Sê',
    ],
  },
  {
    code: '02',
    name: 'Hà Giang',
    wards: [
      'Phường Minh Khai', 'Phường Nguyễn Trãi', 'Phường Ngọc Hà', 'Phường Quang Trung',
      'Phường Trần Phú', 'Xã Ngọc Đường', 'Xã Phương Độ', 'Xã Phương Thiện', 'Xã Đồng Văn', 'Xã Mèo Vạc',
    ],
  },
  {
    code: '35',
    name: 'Hà Nam',
    wards: [
      'Phường Hai Bà Trưng', 'Phường Lam Hạ', 'Phường Lê Hồng Phong', 'Phường Lương Khánh Thiện',
      'Phường Minh Khai', 'Phường Quang Trung', 'Phường Thanh Châu', 'Phường Thanh Tuyền',
      'Phường Trần Hưng Đạo', 'Phường Châu Sơn', 'Phường Đồng Văn', 'Xã Kim Bảng', 'Xã Lý Nhân',
    ],
  },
  {
    code: '42',
    name: 'Hà Tĩnh',
    wards: [
      'Phường Bắc Hà', 'Phường Đại Nài', 'Phường Hà Huy Tập', 'Phường Nam Hà', 'Phường Nguyễn Du',
      'Phường Tân Giang', 'Phường Thạch Linh', 'Phường Thạch Quý', 'Phường Trần Phú', 'Phường Văn Yên',
      'Phường Kỳ Anh', 'Phường Hồng Lĩnh', 'Xã Thạch Trung', 'Xã Thạch Hạ', 'Xã Hương Sơn',
    ],
  },
  {
    code: '30',
    name: 'Hải Dương',
    wards: [
      'Phường Bình Hàn', 'Phường Cẩm Thượng', 'Phường Hải Tân', 'Phường Lê Thanh Nghị',
      'Phường Ngọc Châu', 'Phường Nguyễn Trãi', 'Phường Nhị Châu', 'Phường Phạm Ngũ Lão',
      'Phường Quang Trung', 'Phường Tân Bình', 'Phường Thanh Bình', 'Phường Trần Hưng Đạo',
      'Phường Trần Phú', 'Phường Tứ Minh', 'Phường Sao Đỏ', 'Xã Gia Lộc', 'Xã Cẩm Giàng',
    ],
  },
  {
    code: '93',
    name: 'Hậu Giang',
    wards: [
      'Phường 1 (Vị Thanh)', 'Phường 3 (Vị Thanh)', 'Phường 4 (Vị Thanh)', 'Phường 5 (Vị Thanh)',
      'Phường 7 (Vị Thanh)', 'Phường Hiệp Thành', 'Phường Lái Hiếu', 'Phường Ngã Bảy',
      'Phường Bình Thạnh', 'Phường Thuận An', 'Xã Hỏa Lựu', 'Xã Vị Tân', 'Xã Châu Thành A',
    ],
  },
  {
    code: '17',
    name: 'Hòa Bình',
    wards: [
      'Phường Chăm Mát', 'Phường Dân Chủ', 'Phường Đồng Tiến', 'Phường Hữu Nghị', 'Phường Kỳ Sơn',
      'Phường Phương Lâm', 'Phường Quỳnh Lâm', 'Phường Tân Hòa', 'Phường Tân Thịnh', 'Phường Thái Bình',
      'Phường Thịnh Lang', 'Phường Thống Nhất', 'Xã Độc Lập', 'Xã Lương Sơn', 'Xã Mai Châu',
    ],
  },
  {
    code: '33',
    name: 'Hưng Yên',
    wards: [
      'Phường An Tảo', 'Phường Hiến Nam', 'Phường Hồng Châu', 'Phường Lam Sơn', 'Phường Lê Lợi',
      'Phường Minh Khai', 'Phường Quang Trung', 'Phường Bần Yên Nhân', 'Phường Nhân Hòa',
      'Xã Bảo Khê', 'Xã Liên Phương', 'Xã Văn Giang', 'Xã Văn Lâm', 'Xã Yên Mỹ',
    ],
  },
  {
    code: '56',
    name: 'Khánh Hòa',
    wards: [
      'Phường Lộc Thọ', 'Phường Ngọc Hiệp', 'Phường Phước Hải', 'Phường Phước Hòa', 'Phường Phước Long',
      'Phường Phước Tân', 'Phường Phước Tiến', 'Phường Phương Sài', 'Phường Phương Sơn', 'Phường Tân Lập',
      'Phường Vạn Thắng', 'Phường Vạn Thạnh', 'Phường Vĩnh Hải', 'Phường Vĩnh Hòa', 'Phường Vĩnh Nguyên',
      'Phường Vĩnh Phước', 'Phường Vĩnh Thọ', 'Phường Vĩnh Trường', 'Phường Xương Huân',
      'Phường Cam Lộc', 'Phường Cam Nghĩa', 'Phường Ninh Hiệp', 'Xã Diên Khánh', 'Xã Cam Lâm',
    ],
  },
  {
    code: '91',
    name: 'Kiên Giang',
    wards: [
      'Phường An Bình', 'Phường An Hòa', 'Phường Rạch Sỏi', 'Phường Vĩnh Bảo', 'Phường Vĩnh Hiệp',
      'Phường Vĩnh Lạc', 'Phường Vĩnh Lợi', 'Phường Vĩnh Quang', 'Phường Vĩnh Thanh', 'Phường Vĩnh Thanh Vân',
      'Phường Vĩnh Thông', 'Phường Dương Đông', 'Phường An Thới', 'Phường Tô Châu',
      'Xã Gành Dầu', 'Xã Hàm Ninh', 'Xã Cửa Dương', 'Xã Phú Quốc',
    ],
  },
  {
    code: '62',
    name: 'Kon Tum',
    wards: [
      'Phường Duy Tân', 'Phường Lê Lợi', 'Phường Ngô Mây', 'Phường Nguyễn Trãi', 'Phường Quang Trung',
      'Phường Quyết Thắng', 'Phường Thắng Lợi', 'Phường Thống Nhất', 'Phường Trần Hưng Đạo',
      'Phường Trường Chinh', 'Xã Đắk Blà', 'Xã Đắk Cấm', 'Xã Ia Chim', 'Xã Ngọc Hồi', 'Xã Măng Đen',
    ],
  },
  {
    code: '12',
    name: 'Lai Châu',
    wards: [
      'Phường Đoàn Kết', 'Phường Đông Phong', 'Phường Quyết Thắng', 'Phường Quyết Tiến',
      'Phường Tân Phong', 'Xã San Thàng', 'Xã Sùng Phài', 'Xã Tam Đường', 'Xã Than Uyên',
    ],
  },
  {
    code: '68',
    name: 'Lâm Đồng',
    wards: [
      'Phường 1 (Đà Lạt)', 'Phường 2 (Đà Lạt)', 'Phường 3 (Đà Lạt)', 'Phường 4 (Đà Lạt)',
      'Phường 5 (Đà Lạt)', 'Phường 6 (Đà Lạt)', 'Phường 7 (Đà Lạt)', 'Phường 8 (Đà Lạt)',
      'Phường 9 (Đà Lạt)', 'Phường 10 (Đà Lạt)', 'Phường 11 (Đà Lạt)', 'Phường 12 (Đà Lạt)',
      'Phường 1 (Bảo Lộc)', 'Phường 2 (Bảo Lộc)', 'Phường B\'Lao', 'Phường Lộc Phát',
      'Phường Lộc Sơn', 'Phường Lộc Tiến', 'Xã Tà Nung', 'Xã Xuân Thọ', 'Xã Đức Trọng', 'Xã Di Linh',
    ],
  },
  {
    code: '20',
    name: 'Lạng Sơn',
    wards: [
      'Phường Chi Lăng', 'Phường Đông Kinh', 'Phường Hoàng Văn Thụ', 'Phường Tam Thanh',
      'Phường Vĩnh Trại', 'Xã Hoàng Đồng', 'Xã Mai Pha', 'Xã Quảng Lạc', 'Xã Cao Lộc', 'Xã Hữu Lũng',
    ],
  },
  {
    code: '10',
    name: 'Lào Cai',
    wards: [
      'Phường Bắc Cường', 'Phường Bắc Lệnh', 'Phường Bình Minh', 'Phường Cốc Lếu', 'Phường Duyên Hải',
      'Phường Kim Tân', 'Phường Lào Cai', 'Phường Nam Cường', 'Phường Pom Hán', 'Phường Xuân Tăng',
      'Phường Sa Pa', 'Phường Cầu Mây', 'Phường Hàm Rồng', 'Xã Tả Van', 'Xã Bảo Thắng',
    ],
  },
  {
    code: '80',
    name: 'Long An',
    wards: [
      'Phường 1 (Tân An)', 'Phường 2 (Tân An)', 'Phường 3 (Tân An)', 'Phường 4 (Tân An)',
      'Phường 5 (Tân An)', 'Phường 6 (Tân An)', 'Phường 7 (Tân An)', 'Phường Khánh Hậu',
      'Phường Tân Khánh', 'Phường 1 (Kiến Tường)', 'Xã Đức Hòa', 'Xã Bến Lức', 'Xã Cần Giuộc', 'Xã Cần Đước',
    ],
  },
  {
    code: '36',
    name: 'Nam Định',
    wards: [
      'Phường Bà Triệu', 'Phường Cửa Bắc', 'Phường Cửa Nam', 'Phường Hạ Long', 'Phường Lộc Hạ',
      'Phường Lộc Hòa', 'Phường Lộc Vượng', 'Phường Mỹ Xá', 'Phường Năng Tĩnh', 'Phường Ngô Quyền',
      'Phường Nguyễn Du', 'Phường Phan Đình Phùng', 'Phường Quang Trung', 'Phường Trần Đăng Ninh',
      'Phường Trần Hưng Đạo', 'Phường Trần Quang Khải', 'Phường Vị Hoàng', 'Phường Vị Xuyên', 'Xã Hải Hậu',
    ],
  },
  {
    code: '40',
    name: 'Nghệ An',
    wards: [
      'Phường Bến Thủy', 'Phường Cửa Nam', 'Phường Đội Cung', 'Phường Đông Vĩnh', 'Phường Hà Huy Tập',
      'Phường Hồng Sơn', 'Phường Hưng Bình', 'Phường Hưng Dũng', 'Phường Hưng Phúc', 'Phường Lê Lợi',
      'Phường Lê Mao', 'Phường Quán Bàu', 'Phường Quang Trung', 'Phường Trung Đô', 'Phường Trường Thi',
      'Phường Vinh Tân', 'Phường Nghi Hải', 'Phường Nghi Hòa', 'Phường Thu Thủy', 'Xã Nghi Phú', 'Xã Diễn Châu',
    ],
  },
  {
    code: '37',
    name: 'Ninh Bình',
    wards: [
      'Phường Bích Đào', 'Phường Đông Thành', 'Phường Nam Bình', 'Phường Nam Thành',
      'Phường Ninh Khánh', 'Phường Ninh Phong', 'Phường Ninh Sơn', 'Phường Phúc Thành',
      'Phường Tân Thành', 'Phường Thanh Bình', 'Phường Vân Giang', 'Phường Bắc Sơn',
      'Phường Trung Sơn', 'Xã Ninh Hải', 'Xã Gia Viễn', 'Xã Hoa Lư',
    ],
  },
  {
    code: '58',
    name: 'Ninh Thuận',
    wards: [
      'Phường Bảo An', 'Phường Đài Sơn', 'Phường Đạo Long', 'Phường Đô Vinh', 'Phường Đông Hải',
      'Phường Kinh Dinh', 'Phường Mỹ Bình', 'Phường Mỹ Đông', 'Phường Mỹ Hải', 'Phường Mỹ Hương',
      'Phường Phủ Hà', 'Phường Phước Mỹ', 'Phường Tấn Tài', 'Phường Thanh Sơn', 'Phường Văn Hải',
      'Xã Thành Hải', 'Xã Ninh Hải', 'Xã Ninh Phước',
    ],
  },
  {
    code: '25',
    name: 'Phú Thọ',
    wards: [
      'Phường Bạch Hạc', 'Phường Bến Gót', 'Phường Dữu Lâu', 'Phường Gia Cẩm', 'Phường Minh Nông',
      'Phường Minh Phương', 'Phường Nông Trang', 'Phường Tân Dân', 'Phường Thanh Miếu',
      'Phường Thọ Sơn', 'Phường Tiên Cát', 'Phường Vân Cơ', 'Phường Vân Phú',
      'Phường Âu Cơ', 'Phường Hùng Vương', 'Xã Lâm Thao', 'Xã Thanh Sơn',
    ],
  },
  {
    code: '54',
    name: 'Phú Yên',
    wards: [
      'Phường 1 (Tuy Hòa)', 'Phường 2 (Tuy Hòa)', 'Phường 3 (Tuy Hòa)', 'Phường 4 (Tuy Hòa)',
      'Phường 5 (Tuy Hòa)', 'Phường 6 (Tuy Hòa)', 'Phường 7 (Tuy Hòa)', 'Phường 8 (Tuy Hòa)',
      'Phường 9 (Tuy Hòa)', 'Phường Phú Đông', 'Phường Phú Lâm', 'Phường Phú Thạnh',
      'Phường Xuân Phú', 'Phường Xuân Yên', 'Xã Bình Kiến', 'Xã An Phú', 'Xã Tuy An',
    ],
  },
  {
    code: '44',
    name: 'Quảng Bình',
    wards: [
      'Phường Bắc Lý', 'Phường Bắc Nghĩa', 'Phường Đồng Hải', 'Phường Đồng Phú', 'Phường Đồng Sơn',
      'Phường Đức Ninh Đông', 'Phường Hải Thành', 'Phường Nam Lý', 'Phường Phú Hải',
      'Phường Ba Đồn', 'Phường Quảng Long', 'Phường Quảng Thọ', 'Xã Bảo Ninh', 'Xã Lộc Ninh', 'Xã Bố Trạch',
    ],
  },
  {
    code: '49',
    name: 'Quảng Nam',
    wards: [
      'Phường An Mỹ', 'Phường An Phú', 'Phường An Sơn', 'Phường An Xuân', 'Phường Hòa Hương',
      'Phường Hòa Thuận', 'Phường Phước Hòa', 'Phường Tân Thạnh', 'Phường Trường Xuân',
      'Phường Cẩm An', 'Phường Cẩm Châu', 'Phường Cẩm Nam', 'Phường Cẩm Phô', 'Phường Minh An',
      'Phường Sơn Phong', 'Phường Tân An', 'Phường Điện Bàn', 'Xã Cẩm Thanh', 'Xã Duy Xuyên', 'Xã Núi Thành',
    ],
  },
  {
    code: '51',
    name: 'Quảng Ngãi',
    wards: [
      'Phường Chánh Lộ', 'Phường Lê Hồng Phong', 'Phường Nghĩa Chánh', 'Phường Nghĩa Lộ',
      'Phường Nguyễn Nghiêm', 'Phường Quảng Phú', 'Phường Trần Hưng Đạo', 'Phường Trần Phú',
      'Phường Trương Quang Trọng', 'Phường Đức Phổ', 'Phường Phổ Hòa', 'Xã Tịnh Khê', 'Xã Bình Sơn', 'Xã Lý Sơn',
    ],
  },
  {
    code: '22',
    name: 'Quảng Ninh',
    wards: [
      'Phường Bãi Cháy', 'Phường Bạch Đằng', 'Phường Cao Thắng', 'Phường Cao Xanh', 'Phường Giếng Đáy',
      'Phường Hà Khánh', 'Phường Hà Lầm', 'Phường Hà Phong', 'Phường Hà Trung', 'Phường Hà Tu',
      'Phường Hồng Gai', 'Phường Hồng Hà', 'Phường Hồng Hải', 'Phường Hùng Thắng', 'Phường Trần Hưng Đạo',
      'Phường Tuần Châu', 'Phường Việt Hưng', 'Phường Yết Kiêu', 'Phường Cẩm Thành', 'Phường Cẩm Trung',
      'Phường Quang Trung (Uông Bí)', 'Phường Ka Long (Móng Cái)', 'Phường Trà Cổ', 'Xã Vân Đồn',
    ],
  },
  {
    code: '45',
    name: 'Quảng Trị',
    wards: [
      'Phường 1 (Đông Hà)', 'Phường 2 (Đông Hà)', 'Phường 3 (Đông Hà)', 'Phường 4 (Đông Hà)',
      'Phường 5 (Đông Hà)', 'Phường Đông Giang', 'Phường Đông Lễ', 'Phường Đông Lương',
      'Phường Đông Thanh', 'Phường 1 (Quảng Trị)', 'Phường 2 (Quảng Trị)', 'Phường An Đôn', 'Xã Gio Linh', 'Xã Hướng Hóa',
    ],
  },
  {
    code: '94',
    name: 'Sóc Trăng',
    wards: [
      'Phường 1 (Sóc Trăng)', 'Phường 2 (Sóc Trăng)', 'Phường 3 (Sóc Trăng)', 'Phường 4 (Sóc Trăng)',
      'Phường 5 (Sóc Trăng)', 'Phường 6 (Sóc Trăng)', 'Phường 7 (Sóc Trăng)', 'Phường 8 (Sóc Trăng)',
      'Phường 9 (Sóc Trăng)', 'Phường 10 (Sóc Trăng)', 'Phường Vĩnh Phước', 'Phường Khánh Hòa', 'Xã Mỹ Xuyên',
    ],
  },
  {
    code: '14',
    name: 'Sơn La',
    wards: [
      'Phường Chiềng An', 'Phường Chiềng Cơi', 'Phường Chiềng Lề', 'Phường Chiềng Sinh',
      'Phường Quyết Tâm', 'Phường Quyết Thắng', 'Phường Tô Hiệu', 'Xã Chiềng Đen',
      'Xã Chiềng Ngần', 'Xã Chiềng Xôm', 'Xã Hua La', 'Xã Mộc Châu', 'Xã Mai Sơn',
    ],
  },
  {
    code: '72',
    name: 'Tây Ninh',
    wards: [
      'Phường 1 (Tây Ninh)', 'Phường 2 (Tây Ninh)', 'Phường 3 (Tây Ninh)', 'Phường 4 (Tây Ninh)',
      'Phường Hiệp Ninh', 'Phường Ninh Sơn', 'Phường Ninh Thạnh', 'Phường Long Hoa',
      'Phường Hòa Thành', 'Phường Trảng Bàng', 'Xã Bình Minh', 'Xã Thạnh Tân', 'Xã Gò Dầu',
    ],
  },
  {
    code: '34',
    name: 'Thái Bình',
    wards: [
      'Phường Bồ Xuyên', 'Phường Đề Thám', 'Phường Hoàng Diệu', 'Phường Kỳ Bá',
      'Phường Lê Hồng Phong', 'Phường Phú Khánh', 'Phường Quang Trung', 'Phường Tiền Phong',
      'Phường Trần Hưng Đạo', 'Phường Trần Lãm', 'Xã Đông Hòa', 'Xã Vũ Chính', 'Xã Kiến Xương', 'Xã Tiền Hải',
    ],
  },
  {
    code: '19',
    name: 'Thái Nguyên',
    wards: [
      'Phường Cam Giá', 'Phường Chùa Hang', 'Phường Đồng Bẩm', 'Phường Đồng Quang', 'Phường Gia Sàng',
      'Phường Hoàng Văn Thụ', 'Phường Hương Sơn', 'Phường Phan Đình Phùng', 'Phường Phú Xá',
      'Phường Quan Triều', 'Phường Quang Trung', 'Phường Quang Vinh', 'Phường Tân Lập',
      'Phường Tân Long', 'Phường Tân Thành', 'Phường Tân Thịnh', 'Phường Thịnh Đán',
      'Phường Tích Lương', 'Phường Trung Thành', 'Phường Trưng Vương', 'Phường Túc Duyên', 'Phường Phổ Yên',
    ],
  },
  {
    code: '38',
    name: 'Thanh Hóa',
    wards: [
      'Phường An Hưng', 'Phường Ba Đình', 'Phường Điện Biên', 'Phường Đông Cương', 'Phường Đông Hải',
      'Phường Đông Hương', 'Phường Đông Sơn', 'Phường Đông Thọ', 'Phường Đông Vệ', 'Phường Hàm Rồng',
      'Phường Lam Sơn', 'Phường Long Anh', 'Phường Nam Ngạn', 'Phường Ngọc Trạo', 'Phường Phú Sơn',
      'Phường Quảng Hưng', 'Phường Quảng Thắng', 'Phường Quảng Thành', 'Phường Tân Sơn', 'Phường Trường Thi',
      'Phường Bắc Sơn (Sầm Sơn)', 'Phường Trường Sơn (Sầm Sơn)', 'Phường Bỉm Sơn', 'Xã Hoằng Hóa', 'Xã Quảng Xương',
    ],
  },
  {
    code: '46',
    name: 'Thừa Thiên Huế',
    wards: [
      'Phường An Cựu', 'Phường An Đông', 'Phường An Hòa', 'Phường An Tây', 'Phường Đông Ba',
      'Phường Gia Hội', 'Phường Hương An', 'Phường Hương Hồ', 'Phường Hương Long', 'Phường Hương Sơ',
      'Phường Hương Vinh', 'Phường Kim Long', 'Phường Phú Hậu', 'Phường Phú Hội', 'Phường Phú Nhuận',
      'Phường Phú Thượng', 'Phường Phước Vĩnh', 'Phường Phường Đúc', 'Phường Tây Lộc', 'Phường Thuận Hòa',
      'Phường Thuận Lộc', 'Phường Thủy Biều', 'Phường Thủy Xuân', 'Phường Trường An', 'Phường Vĩnh Ninh', 'Phường Vỹ Dạ', 'Phường Xuân Phú',
    ],
  },
  {
    code: '82',
    name: 'Tiền Giang',
    wards: [
      'Phường 1 (Mỹ Tho)', 'Phường 2 (Mỹ Tho)', 'Phường 3 (Mỹ Tho)', 'Phường 4 (Mỹ Tho)',
      'Phường 5 (Mỹ Tho)', 'Phường 6 (Mỹ Tho)', 'Phường 7 (Mỹ Tho)', 'Phường 8 (Mỹ Tho)',
      'Phường 9 (Mỹ Tho)', 'Phường 10 (Mỹ Tho)', 'Phường Tân Long', 'Phường Trung An',
      'Phường 1 (Gò Công)', 'Phường 1 (Cai Lậy)', 'Xã Mỹ Phong', 'Xã Châu Thành', 'Xã Cái Bè',
    ],
  },
  {
    code: '84',
    name: 'Trà Vinh',
    wards: [
      'Phường 1 (Trà Vinh)', 'Phường 2 (Trà Vinh)', 'Phường 3 (Trà Vinh)', 'Phường 4 (Trà Vinh)',
      'Phường 5 (Trà Vinh)', 'Phường 6 (Trà Vinh)', 'Phường 7 (Trà Vinh)', 'Phường 8 (Trà Vinh)',
      'Phường 9 (Trà Vinh)', 'Phường 1 (Duyên Hải)', 'Phường 2 (Duyên Hải)', 'Xã Long Đức', 'Xã Châu Thành', 'Xã Cầu Ngang',
    ],
  },
  {
    code: '08',
    name: 'Tuyên Quang',
    wards: [
      'Phường An Tường', 'Phường Đội Cấn', 'Phường Hưng Thành', 'Phường Minh Xuân',
      'Phường Mỹ Lâm', 'Phường Nông Tiến', 'Phường Phan Thiết', 'Phường Tân Hà',
      'Phường Tân Quang', 'Phường Ỷ La', 'Xã An Khang', 'Xã Kim Phú', 'Xã Sơn Dương', 'Xã Hàm Yên',
    ],
  },
  {
    code: '86',
    name: 'Vĩnh Long',
    wards: [
      'Phường 1 (Vĩnh Long)', 'Phường 2 (Vĩnh Long)', 'Phường 3 (Vĩnh Long)', 'Phường 4 (Vĩnh Long)',
      'Phường 5 (Vĩnh Long)', 'Phường 8 (Vĩnh Long)', 'Phường 9 (Vĩnh Long)', 'Phường Tân Hòa',
      'Phường Tân Hội', 'Phường Tân Ngãi', 'Phường Trường An', 'Phường Cái Vồn (Bình Minh)',
      'Phường Đông Thuận', 'Phường Thành Phước', 'Xã Long Hồ', 'Xã Mang Thít',
    ],
  },
  {
    code: '26',
    name: 'Vĩnh Phúc',
    wards: [
      'Phường Đống Đa', 'Phường Đồng Tâm', 'Phường Hội Hợp', 'Phường Khai Quang', 'Phường Liên Bảo',
      'Phường Ngô Quyền', 'Phường Tích Sơn', 'Phường Hùng Vương (Phúc Yên)', 'Phường Phúc Thắng',
      'Phường Trưng Nhị', 'Phường Trưng Trắc', 'Phường Xuân Hòa', 'Xã Định Trung', 'Xã Thanh Trù', 'Xã Tam Đảo',
    ],
  },
  {
    code: '15',
    name: 'Yên Bái',
    wards: [
      'Phường Đồng Tâm', 'Phường Hồng Hà', 'Phường Hợp Minh', 'Phường Minh Tân', 'Phường Nam Cường',
      'Phường Nguyễn Phúc', 'Phường Nguyễn Thái Học', 'Phường Yên Ninh', 'Phường Yên Thịnh',
      'Phường Cầu Thia (Nghĩa Lộ)', 'Phường Pú Trạng', 'Xã Âu Lâu', 'Xã Giới Phiên', 'Xã Mù Cang Chải',
    ],
  },
];

export const PROVINCE_SEARCH_ALIASES = {
  'sai gon': 'TP. Hồ Chí Minh',
  'saigon': 'TP. Hồ Chí Minh',
  'sg': 'TP. Hồ Chí Minh',
  'hcm': 'TP. Hồ Chí Minh',
  'tphcm': 'TP. Hồ Chí Minh',
  'tp hcm': 'TP. Hồ Chí Minh',
  'ho chi minh': 'TP. Hồ Chí Minh',
  'thu duc': 'TP. Hồ Chí Minh',
  'tp thu duc': 'TP. Hồ Chí Minh',
  'cho lon': 'TP. Hồ Chí Minh',
  'hn': 'Hà Nội',
  'ha noi': 'Hà Nội',
  'ha tay': 'Hà Nội',
  'son tay': 'Hà Nội',
  'ha dong': 'Hà Nội',
  'dn': 'Đà Nẵng',
  'da nang': 'Đà Nẵng',
  'hp': 'Hải Phòng',
  'hai phong': 'Hải Phòng',
  'ct': 'Cần Thơ',
  'can tho': 'Cần Thơ',
  'long xuyen': 'An Giang',
  'chau doc': 'An Giang',
  'vung tau': 'Bà Rịa - Vũng Tàu',
  'ba ria': 'Bà Rịa - Vũng Tàu',
  'bac giang': 'Bắc Giang',
  'bac kan': 'Bắc Kạn',
  'bac can': 'Bắc Kạn',
  'bac lieu': 'Bạc Liêu',
  'tu son': 'Bắc Ninh',
  'ben tre': 'Bến Tre',
  'quy nhon': 'Bình Định',
  'qui nhon': 'Bình Định',
  'thu dau mot': 'Bình Dương',
  'di an': 'Bình Dương',
  'thuan an': 'Bình Dương',
  'dong xoai': 'Bình Phước',
  'phan thiet': 'Bình Thuận',
  'mui ne': 'Bình Thuận',
  'ca mau': 'Cà Mau',
  'cao bang': 'Cao Bằng',
  'buon ma thuot': 'Đắk Lắk',
  'buon me thuot': 'Đắk Lắk',
  'bmt': 'Đắk Lắk',
  'gia nghia': 'Đắk Nông',
  'dak nong': 'Đắk Nông',
  'dien bien phu': 'Điện Biên',
  'bien hoa': 'Đồng Nai',
  'long khanh': 'Đồng Nai',
  'cao lanh': 'Đồng Tháp',
  'sa dec': 'Đồng Tháp',
  'pleiku': 'Gia Lai',
  'ha giang': 'Hà Giang',
  'phu ly': 'Hà Nam',
  'ha tinh': 'Hà Tĩnh',
  'hai duong': 'Hải Dương',
  'vi thanh': 'Hậu Giang',
  'hoa binh': 'Hòa Bình',
  'hung yen': 'Hưng Yên',
  'nha trang': 'Khánh Hòa',
  'cam ranh': 'Khánh Hòa',
  'rach gia': 'Kiên Giang',
  'phu quoc': 'Kiên Giang',
  'kon tum': 'Kon Tum',
  'lai chau': 'Lai Châu',
  'da lat': 'Lâm Đồng',
  'dalat': 'Lâm Đồng',
  'bao loc': 'Lâm Đồng',
  'lang son': 'Lạng Sơn',
  'sa pa': 'Lào Cai',
  'sapa': 'Lào Cai',
  'tan an': 'Long An',
  'nam dinh': 'Nam Định',
  'vinh': 'Nghệ An',
  'cua lo': 'Nghệ An',
  'tam diep': 'Ninh Bình',
  'hoa lu': 'Ninh Bình',
  'phan rang': 'Ninh Thuận',
  'thap cham': 'Ninh Thuận',
  'viet tri': 'Phú Thọ',
  'tuy hoa': 'Phú Yên',
  'dong hoi': 'Quảng Bình',
  'tam ky': 'Quảng Nam',
  'hoi an': 'Quảng Nam',
  'quang ngai': 'Quảng Ngãi',
  'ha long': 'Quảng Ninh',
  'cam pha': 'Quảng Ninh',
  'uong bi': 'Quảng Ninh',
  'mong cai': 'Quảng Ninh',
  'dong ha': 'Quảng Trị',
  'soc trang': 'Sóc Trăng',
  'son la': 'Sơn La',
  'tay ninh': 'Tây Ninh',
  'thai binh': 'Thái Bình',
  'thai nguyen': 'Thái Nguyên',
  'pho yen': 'Thái Nguyên',
  'sam son': 'Thanh Hóa',
  'bim son': 'Thanh Hóa',
  'hue': 'Thừa Thiên Huế',
  'tp hue': 'Thừa Thiên Huế',
  'thanh pho hue': 'Thừa Thiên Huế',
  'my tho': 'Tiền Giang',
  'tra vinh': 'Trà Vinh',
  'tuyen quang': 'Tuyên Quang',
  'vinh long': 'Vĩnh Long',
  'vinh yen': 'Vĩnh Phúc',
  'phuc yen': 'Vĩnh Phúc',
  'yen bai': 'Yên Bái',
};

function findProvinceEntry(provinceName) {
  const raw = String(provinceName || '').trim();
  if (!raw) return null;
  const exact = VN_ADMIN_LEVEL2.find((p) => p.name === raw);
  if (exact) return exact;
  const norm = normalizeVnSearch(raw);
  const noDotNorm = norm.replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
  const compactNorm = norm.replace(/[.\s]+/g, '');
  const stripped = stripProvincePrefix(noDotNorm);
  const byName = VN_ADMIN_LEVEL2.find((p) => {
    const pn = normalizeVnSearch(p.name);
    const pStripped = stripProvincePrefix(pn.replace(/\./g, ' ').replace(/\s+/g, ' ').trim());
    return pn === norm || pStripped === stripped;
  });
  if (byName) return byName;
  const aliasTarget =
    PROVINCE_SEARCH_ALIASES[norm] ||
    PROVINCE_SEARCH_ALIASES[noDotNorm] ||
    PROVINCE_SEARCH_ALIASES[compactNorm] ||
    PROVINCE_SEARCH_ALIASES[stripped];
  if (aliasTarget) {
    return VN_ADMIN_LEVEL2.find((p) => p.name === aliasTarget) || null;
  }
  return null;
}

export function getProvincesLevel2() {
  return VN_ADMIN_LEVEL2.map((p) => p.name);
}

export function searchProvincesLevel2(query = '') {
  const all = getProvincesLevel2();
  const q = normalizeVnSearch(query);
  if (!q) return all;

  const qStripped = stripProvincePrefix(q);
  const directMatches = [];
  const seen = new Set();

  for (const name of all) {
    const normName = normalizeVnSearch(name);
    const strippedName = stripProvincePrefix(normName);
    if (
      normName.includes(q) ||
      strippedName.includes(q) ||
      (qStripped && (normName.includes(qStripped) || strippedName.includes(qStripped)))
    ) {
      directMatches.push(name);
      seen.add(name);
    }
  }

  const aliasMatches = [];
  for (const [aliasKey, targetProvince] of Object.entries(PROVINCE_SEARCH_ALIASES)) {
    if (seen.has(targetProvince)) continue;
    const isMatch =
      aliasKey === q ||
      (qStripped && aliasKey === qStripped) ||
      (q.length >= 3 && (aliasKey.includes(q) || q.includes(aliasKey))) ||
      (q.length === 2 && aliasKey.split(' ').some((word) => word.startsWith(q)));
    if (isMatch && all.includes(targetProvince)) {
      aliasMatches.push(targetProvince);
      seen.add(targetProvince);
    }
  }

  return [...directMatches, ...aliasMatches];
}

export function getWardsByProvince(provinceName) {
  const found = findProvinceEntry(provinceName);
  return found ? [...found.wards] : [];
}

export function searchWards(provinceName, query = '') {
  const wards = getWardsByProvince(provinceName);
  const q = normalizeVnSearch(query);
  if (!q) return wards;
  return wards.filter((w) => normalizeVnSearch(w).includes(q));
}

function stripWardPrefix(norm) {
  return norm.replace(/^(phuong|p\.?|xa|x\.?|thi tran|tt\.?)\s+/i, '').trim();
}

function stripParenSuffix(norm) {
  return norm.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

function looksLikeWardSegment(segment) {
  const n = normalizeVnSearch(segment);
  return /^(phuong|p\.?|xa|x\.?|thi tran|tt\.?)\s+/i.test(n);
}

function looksLikeDistrictSegment(segment) {
  const n = normalizeVnSearch(segment);
  return /^(quan|q\.?|huyen|h\.?|thi xa|tx\.?|thanh pho|tp\.?)\s+/i.test(n);
}

function matchWardInProvince(provinceName, wardCandidate) {
  const raw = String(wardCandidate || '').trim();
  if (!raw || !provinceName) return '';
  const wards = getWardsByProvince(provinceName);
  if (wards.length === 0) return '';
  const candNorm = normalizeVnSearch(raw);
  const exact = wards.find((w) => normalizeVnSearch(w) === candNorm);
  if (exact) return exact;

  const candBase = stripParenSuffix(candNorm);
  const candCore = stripWardPrefix(candBase);
  const matched = wards.find((w) => {
    const wn = normalizeVnSearch(w);
    const wBase = stripParenSuffix(wn);
    if (wBase === candBase) return true;
    return Boolean(candCore) && stripWardPrefix(wBase) === candCore;
  });
  return matched || '';
}

export function parseLegacyShippingAddress(rawAddress = '') {
  const raw = String(rawAddress || '').trim();
  if (!raw) {
    return { shippingProvince: '', shippingWard: '', shippingAddressDetail: '' };
  }
  const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) {
    return { shippingProvince: '', shippingWard: '', shippingAddressDetail: raw };
  }

  const provEntry = findProvinceEntry(parts[parts.length - 1]);
  if (!provEntry) {
    return { shippingProvince: '', shippingWard: '', shippingAddressDetail: raw };
  }
  const shippingProvince = provEntry.name;

  if (parts.length === 2) {
    const matchedWard = matchWardInProvince(shippingProvince, parts[0]);
    if (matchedWard || looksLikeWardSegment(parts[0])) {
      return {
        shippingProvince,
        shippingWard: matchedWard || parts[0],
        shippingAddressDetail: '',
      };
    }
    return {
      shippingProvince,
      shippingWard: '',
      shippingAddressDetail: parts[0],
    };
  }

  // parts.length >= 3
  const secondLast = parts[parts.length - 2];
  const matchedWard = matchWardInProvince(shippingProvince, secondLast);
  if (matchedWard || looksLikeWardSegment(secondLast)) {
    return {
      shippingProvince,
      shippingWard: matchedWard || secondLast,
      shippingAddressDetail: parts.slice(0, -2).join(', '),
    };
  }

  // Legacy 3-level address: e.g. "123 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh"
  if (parts.length >= 4 && looksLikeDistrictSegment(secondLast)) {
    const thirdLast = parts[parts.length - 3];
    const matchedThird = matchWardInProvince(shippingProvince, thirdLast);
    if (matchedThird || looksLikeWardSegment(thirdLast)) {
      return {
        shippingProvince,
        shippingWard: matchedThird || thirdLast,
        shippingAddressDetail: parts.slice(0, -3).join(', '),
      };
    }
  }

  return {
    shippingProvince,
    shippingWard: '',
    shippingAddressDetail: parts.slice(0, -1).join(', '),
  };
}

export function extractAddressDetailFromFull(fullAddr = '', ward = '', province = '') {
  const raw = String(fullAddr || '').trim();
  if (!raw) return '';
  const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return '';

  const cleanProv = String(province || '').trim();
  if (cleanProv && parts.length > 0) {
    const lastPart = parts[parts.length - 1];
    const lastProv = findProvinceEntry(lastPart)?.name || '';
    const targetProv = findProvinceEntry(cleanProv)?.name || '';
    if (
      normalizeVnSearch(lastPart) === normalizeVnSearch(cleanProv) ||
      (targetProv && lastProv === targetProv)
    ) {
      parts.pop();
    }
  }

  const cleanWard = String(ward || '').trim();
  if (cleanWard && parts.length > 0) {
    const lastPart = parts[parts.length - 1];
    const lastNorm = normalizeVnSearch(lastPart);
    const wardNorm = normalizeVnSearch(cleanWard);
    if (
      lastNorm === wardNorm ||
      stripParenSuffix(lastNorm) === stripParenSuffix(wardNorm)
    ) {
      parts.pop();
    }
  }

  return parts.join(', ');
}
