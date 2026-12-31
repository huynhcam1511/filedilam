import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';

function parseHighlightRadius(el, rectWidth, vw) {
  if (!el || rectWidth >= vw - 4) return '0px';
  try {
    const raw = window.getComputedStyle(el).borderRadius || '';
    const first = parseFloat(raw.split(/\s+/)[0]);
    if (!Number.isFinite(first) || first <= 0) return '8px';
    const clamped = Math.max(4, Math.min(10, Math.round(first)));
    return `${clamped}px`;
  } catch {
    return '8px';
  }
}

export function getTourSeenStorageKey(context = 'welcome', scopeKey = 'default') {
  const cleanCtx = String(context || 'welcome').trim().toLowerCase();
  const cleanScope = String(scopeKey || 'default').trim();
  return `fdl_tour_seen_${cleanCtx}_${cleanScope}`;
}

export function hasSeenTour(context = 'welcome', scopeKey = 'default') {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(getTourSeenStorageKey(context, scopeKey)) === '1';
  } catch {
    return false;
  }
}

export function markTourSeen(context = 'welcome', scopeKey = 'default') {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(getTourSeenStorageKey(context, scopeKey), '1');
  } catch {}
}

export function getTourStepsForContext(context = 'welcome', roleMode = 'owner') {
  const role = roleMode === 'staff' ? 'staff' : roleMode === 'manager' ? 'manager' : 'owner';
  const ctx = String(context || 'welcome').trim().toLowerCase();

  if (ctx === 'welcome') {
    if (role === 'manager') {
      return [
        {
          selector: 'aside[aria-label="Thanh điều hướng chính"]',
          placement: 'right',
          title: 'Thanh điều hướng Quản lý',
          desc: 'Chuyển nhanh giữa Trang chủ, Báo cáo vận hành, Đơn hàng, Kho hàng, Nhân sự và Tài chính theo quyền được Chủ tiệm cấp.',
        },
        {
          selector: 'header',
          placement: 'bottom',
          title: 'Mở Quầy Bán hàng & Hỗ trợ 1-1',
          desc: 'Nút Bán hàng góc phải giúp vào quầy thu ngân trong 1 chạm. Mục Hỗ trợ luôn sẵn sàng Hotline 0938.134.576 và Zalo trực tiếp.',
        },
        {
          selector: 'main',
          placement: 'top',
          title: 'Theo dõi việc cần xử lý mỗi ngày',
          desc: 'Dữ liệu bán hàng, tồn kho và đối soát sổ quỹ đồng bộ tức thì. Khi cần xem hướng dẫn chi tiết từng màn hình, hãy bấm biểu tượng (?) trên thanh công cụ.',
        },
      ];
    }
    if (role === 'staff') {
      return [
        {
          selector: 'header',
          placement: 'bottom',
          title: 'Không gian làm việc Thu ngân',
          desc: 'Bạn có thể vào Quầy Thu ngân để tạo đơn, thu tiền VietQR, mở/chốt ca két hoặc kiểm tra đơn hàng trong ca.',
        },
        {
          selector: 'main',
          placement: 'top',
          title: 'Thao tác nhanh & chính xác',
          desc: 'Mọi đơn bán và phiếu thu tiền tự động ghi nhận theo ca của bạn. Bấm (?) bất cứ lúc nào để xem hướng dẫn màn hình hiện tại.',
        },
      ];
    }
    return [
      {
        selector: 'aside[aria-label="Thanh điều hướng chính"]',
        placement: 'right',
        title: '8 nhóm nghiệp vụ & Thiết lập cửa hàng',
        desc: 'Quản lý trọn vẹn từ Tổng quan, 6 Báo cáo chuyên sâu, Bán hàng, Khách hàng, Hàng hóa, Kho hàng, Nhân sự đến Tài chính và Thiết lập ở cuối thanh menu.',
      },
      {
        selector: 'header',
        placement: 'bottom',
        title: 'Vào Quầy POS & Đổi ngành nhanh',
        desc: 'Bấm Bán hàng để mở quầy thu ngân 0 giây. Cụm tài khoản góc phải hỗ trợ xem hồ sơ, xác thực Email và chuyển ngành đang quản lý.',
      },
      {
        selector: '[data-tour="quick-setup"], #fdl-workspace-main, main',
        placement: 'left',
        title: 'Bắt đầu với Khởi tạo nhanh & nút (?)',
        desc: 'Hoàn thành 5 bước Khởi tạo nhanh để sẵn sàng bán thật. Tại mỗi phân hệ, bấm nút (?) ở thanh công cụ để xem hướng dẫn thao tác.',
      },
    ];
  }

  if (ctx === 'pos') {
    return [
      {
        selector: 'main',
        placement: 'top',
        title: 'Bán hàng 0 giây & 3 chế độ',
        desc: 'Chạm sản phẩm bên trái để thêm vào giỏ. Ở chế độ Bán thường, bấm "Tiếp tục thanh toán" (F9) để chuyển sang bước chọn Tiền mặt, VietQR, Thẻ hoặc Ghi nợ.',
      },
      {
        selector: 'header',
        placement: 'bottom',
        title: 'Hóa đơn cũ & Ca làm việc',
        desc: 'Mở nhanh Hóa đơn cũ để in lại bill K58/K80, hoặc bấm thanh Ca ở chân quầy để Mở/Chốt ca két trực tiếp.',
      },
      {
        selector: '[data-tour="pos-manager-btn"]',
        placement: 'bottom',
        title: 'Mở Quản lý & Passcode 6 số bảo vệ quầy',
        desc: 'Bấm nút Quản lý để mở Báo cáo, Kho hàng, Nhân sự và Thiết lập. Chủ tiệm có thể cài Passcode 6 số để khóa lối sang Quản lý khi giao quầy cho nhân viên.',
      },
    ];
  }

  if (ctx === 'inventory' || ['product_categories', 'product_options', 'product_combos', 'product_price_books'].includes(ctx)) {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: '5 Tab quản lý Hàng hóa đồng bộ',
        desc: 'Quản lý Toàn bộ mặt hàng, Danh mục, Nhóm lựa chọn, Topping, Combo và Bảng giá / Thực đơn ngay trong cùng một màn hình.',
      },
      {
        selector: 'main',
        placement: 'top',
        title: 'Nhập / Xuất Excel & Định lượng nguyên liệu',
        desc: 'Dùng nút Nhập Excel / Xuất Excel để nạp menu hàng loạt, hoặc bấm vào từng dòng sản phẩm để sửa giá, tồn kho và công thức nguyên liệu.',
      },
    ];
  }

  if (ctx === 'orders') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Tra cứu Hóa đơn & Đối soát COD',
        desc: 'Lọc nhanh theo trạng thái thanh toán, kênh bán hoặc trạng thái vận đơn. Bấm vào từng đơn để xem chi tiết, in lại phiếu hoặc cập nhật hoàn/hủy.',
      },
    ];
  }

  if (ctx === 'bookings') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Đặt lịch, Tiền cọc & Chuyển sang POS',
        desc: 'Theo dõi lịch hẹn theo trạng thái (Chờ xác nhận, Chưa đến, Đã đến, Đã hủy). Tiền cọc tự động hạch toán vào Sổ quỹ và được trừ thẳng khi chuyển sang đơn POS.',
      },
    ];
  }

  if (['customers', 'customer_groups', 'customer_loyalty', 'suppliers'].includes(ctx)) {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Khách hàng, Nhóm VIP & Thẻ thành viên',
        desc: 'Quản lý công nợ Khách hàng / Nhà cung cấp, phân nhóm khách hàng (% chiết khấu tự động tại POS) và cấu hình quy tắc tích điểm — đổi điểm.',
      },
    ];
  }

  if (ctx === 'promotions') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Chương trình Khuyến mãi & Giảm giá',
        desc: 'Tạo mã giảm theo % hoặc số tiền cố định. Các chương trình đang bật sẽ hiển thị trực tiếp để thu ngân chọn nhanh tại Quầy POS.',
      },
    ];
  }

  if (ctx === 'product_categories') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Danh mục Hàng hóa',
        desc: 'Tạo và sắp xếp các nhóm hàng / dịch vụ để màn POS hiển thị nút lọc nhanh gọn và báo cáo doanh thu theo nhóm chính xác.',
      },
      {
        selector: 'main table, main .grid',
        placement: 'top',
        title: 'Gắn danh mục cho từng sản phẩm',
        desc: 'Nhấn Thêm danh mục ở góc phải để tạo mới, hoặc sửa tên nhóm để đồng bộ ngay sang quầy Thu ngân và bộ lọc Kho.',
      },
    ];
  }

  if (ctx === 'product_options') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Nhóm lựa chọn / Biến thể & Phụ trội',
        desc: 'Khai báo Size, Màu sắc, Topping hoặc Quy cách đóng gói kèm phụ thu. Khi bán trên POS, thu ngân chọn nhanh không cần tạo nhiều mã hàng rời rạc.',
      },
    ];
  }

  if (ctx === 'product_combos') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Combo / Bộ sản phẩm',
        desc: 'Gộp nhiều sản phẩm hoặc dịch vụ thành 1 gói bán giá ưu đãi. Khi lên đơn POS, hệ thống tự trừ tồn kho từng thành phần bên trong.',
      },
    ];
  }

  if (ctx === 'product_price_books') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Bảng giá & Thực đơn theo kênh',
        desc: 'Thiết lập mức giá riêng cho Bán tại quầy, Kênh Online/Sàn TMĐT hoặc Khách sỉ/VIP. Thu ngân đổi bảng giá ngay trên POS chỉ với 1 chạm.',
      },
    ];
  }

  if (ctx === 'materials') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Nguyên vật liệu & Định lượng (BOM)',
        desc: 'Quản lý nguyên liệu đầu vào, bao bì, vật tư tiêu hao và gắn công thức định lượng để tự động trừ kho khi phát sinh đơn bán.',
      },
    ];
  }

  if (ctx === 'lowstock') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Cảnh báo Sắp hết hàng',
        desc: 'Tổng hợp các mặt hàng chạm hoặc dưới mức tồn tối thiểu để bạn lập phiếu Nhập kho bổ sung kịp thời trước khi đứt hàng.',
      },
    ];
  }

  if (ctx === 'stock_in') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Nhập hàng từ Nhà cung cấp',
        desc: 'Nhấn Tạo phiếu nhập để ghi nhận hàng hóa/vật tư về kho, tự động tính lại giá vốn bình quân và ghi công nợ NCC nếu trả sau.',
      },
      {
        selector: 'main table',
        placement: 'top',
        title: 'Theo dõi lịch sử phiếu nhập',
        desc: 'Lọc theo nhà cung cấp hoặc trạng thái thanh toán để kiểm tra từng lô nhập và in lại phiếu khi cần đối chiếu.',
      },
    ];
  }

  if (ctx === 'stock_out') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Xuất hủy & Xuất khác',
        desc: 'Lập phiếu xuất hàng hỏng, hết hạn, thất thoát hoặc xuất dùng nội bộ để tồn kho sổ sách luôn khớp với thực tế.',
      },
    ];
  }

  if (ctx === 'stock_audit') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Kiểm kê & Cân bằng kho',
        desc: 'Nhập số lượng thực tế đếm được tại kho; hệ thống tự tính chênh lệch thừa/thiếu và tạo bút toán cân bằng tồn tức thì.',
      },
    ];
  }

  if (ctx === 'stock_history' || ctx === 'production') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: ctx === 'production' ? 'Lệnh sản xuất & Thành phẩm' : 'Lịch sử Xuất – Nhập – Tồn',
        desc: ctx === 'production'
          ? 'Lập lệnh sản xuất/pha chế để trừ nguyên vật liệu đầu vào và nhập kho thành phẩm theo định lượng chuẩn.'
          : 'Tra cứu toàn bộ biến động kho theo từng mã phiếu nhập, xuất bán POS, xuất hủy và kiểm kê theo thời gian.',
      },
    ];
  }

  if (ctx === 'customer_groups') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Nhóm Khách hàng & Chính sách giá',
        desc: 'Phân loại khách Lẻ, Khách quen, Khách sỉ/VIP kèm mức chiết khấu mặc định để POS tự áp giá ưu đãi khi chọn khách.',
      },
    ];
  }

  if (ctx === 'customer_loyalty') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Thẻ thành viên & Tích điểm',
        desc: 'Cấu hình tỷ lệ tích điểm theo hóa đơn và quy đổi điểm thành tiền giảm giá để giữ chân khách quay lại mua tiếp.',
      },
    ];
  }

  if (ctx === 'hr_staff') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Hồ sơ Nhân sự & Tài khoản đăng nhập',
        desc: 'Thêm nhân viên bằng SĐT + Mật khẩu khởi tạo và gán vai trò (Quản lý hoặc Nhân viên POS). Không cần mã PIN rời rạc.',
      },
      {
        selector: 'main table',
        placement: 'top',
        title: 'Quản lý trạng thái & Đăng xuất từ xa',
        desc: 'Chủ tiệm có thể khóa tài khoản, đổi mật khẩu hoặc ngắt phiên đăng nhập thiết bị lạ ngay trong từng hồ sơ.',
      },
    ];
  }

  if (ctx === 'hr_roles') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Vai trò & Ma trận Phân quyền',
        desc: 'Bật/tắt quyền truy cập từng màn hình và quyền thao tác nhạy cảm (sửa giá, xem giá vốn, hủy đơn) cho Quản lý và Nhân viên.',
      },
    ];
  }

  if (ctx === 'hr_roster') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Lịch Ca làm & Đăng ký OT tuần',
        desc: 'Sắp xếp ca sáng/chiều/tối cho từng nhân viên theo tuần và ghi nhận giờ tăng ca để làm căn cứ tính lương.',
      },
    ];
  }

  if (ctx === 'shifts') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Mở ca & Chốt ca két tiền',
        desc: 'Nhân viên khai báo tiền đầu ca khi mở bán và đếm két thực tế khi giao ca để đối chiếu chênh lệch tiền mặt – chuyển khoản.',
      },
    ];
  }

  if (ctx === 'shifts_checklist') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Checklist đầu việc theo Ca',
        desc: 'Tạo danh sách việc cần làm đầu/cuối ca (vệ sinh quầy, kiểm máy in, khóa cửa) để nhân viên tick xác nhận mỗi ngày.',
      },
    ];
  }

  if (ctx === 'shifts_eod') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Chốt ngày & Kiểm đếm cuối ngày',
        desc: 'Tổng hợp toàn bộ các ca trong ngày, doanh thu theo phương thức thanh toán và số dư két cuối ngày trước khi khóa sổ.',
      },
    ];
  }

  if (ctx === 'hr_attendance') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Chấm công hàng ngày',
        desc: 'Theo dõi giờ vào/ra, đi trễ, về sớm hoặc nghỉ phép của từng nhân viên, hỗ trợ khóa GPS tại địa điểm cửa hàng.',
      },
    ];
  }

  if (ctx === 'hr_payroll') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Bảng lương & Chi lương tự động',
        desc: 'Hệ thống tổng hợp công, tăng ca, hoa hồng và thưởng/phạt theo kỳ; bấm Chốt & Chi lương để tạo phiếu chi sang Sổ quỹ.',
      },
    ];
  }

  if (ctx === 'cashbook') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Sổ Thu – Chi & Đối soát quỹ',
        desc: 'Mọi hóa đơn bán hàng, thu nợ và nhập kho tự động đổ về đây. Bạn có thể lập thêm phiếu Thu/Chi ngoài bán hàng theo từng tài khoản tiền.',
      },
    ];
  }

  if (ctx === 'cashbook_categories') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Loại phiếu Thu – Chi & Hạch toán Lãi/Lỗ',
        desc: 'Phân loại các nhóm thu nhập và chi phí (vận hành, đóng gói, hoa hồng sàn...) và chọn có tính vào Báo cáo Lãi/Lỗ hay không.',
      },
    ];
  }

  if (ctx === 'expenses') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Chi phí định kỳ hàng tháng',
        desc: 'Khai báo tiền thuê mặt bằng, điện nước, internet, phần mềm... để hệ thống nhắc hạn chi và phân bổ vào báo cáo tài chính.',
      },
    ];
  }

  if (ctx.startsWith('report')) {
    const reportTitles = {
      report_revenue: 'Báo cáo Doanh thu & Kênh bán',
      report_products: 'Báo cáo Mặt hàng & Tỷ trọng bán chạy',
      report_inventory: 'Báo cáo Kho hàng & Giá trị tồn',
      report_finance: 'Báo cáo Tài chính & Lãi/Lỗ (A–H)',
      report_promotions: 'Báo cáo Hiệu quả Khuyến mãi & Chiết khấu',
      report_staff: 'Báo cáo Doanh số & Hoa hồng Nhân viên',
    };
    const title = reportTitles[ctx] || 'Hệ thống Báo cáo chuyên sâu';
    return [
      {
        selector: 'main .sticky, main > div:first-child',
        placement: 'bottom',
        title,
        desc: 'Chọn Khoảng thời gian và Kỳ so sánh ở thanh lọc trên cùng. Biểu đồ và bảng số liệu phía dưới cập nhật tức thì theo thời gian thực.',
      },
      {
        selector: 'main table, main canvas',
        placement: 'top',
        title: 'Phân tích & Xuất Excel',
        desc: role === 'manager'
          ? 'Vai trò Quản lý xem được Sổ quỹ & Công nợ, ẩn Giá vốn và Lợi nhuận ròng. Bấm Xuất báo cáo để tải file Excel.'
          : 'Đối chiếu số liệu chi tiết từng dòng bên dưới biểu đồ và bấm Xuất báo cáo ở góc phải để tải file Excel đối soát.',
      },
    ];
  }

  if (ctx === 'account') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Hồ sơ Tài khoản cá nhân',
        desc: 'Cập nhật họ tên, số điện thoại, địa chỉ liên hệ và đổi mật khẩu đăng nhập của tài khoản đang sử dụng.',
      },
    ];
  }

  if (ctx === 'settings_shipping') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Kết nối Token API Viettel Post',
        desc: 'Dán Token API lấy từ tài khoản Viettel Post của bạn và bấm Lưu & Kiểm tra kết nối. Token được mã hóa bảo mật ở máy chủ và không hiển thị lại nguyên văn.',
      },
      {
        selector: 'main',
        placement: 'top',
        title: 'Chọn Kho lấy hàng & Dịch vụ mặc định',
        desc: 'Sau khi xác thực Token, chọn đúng Kho lấy hàng (địa chỉ gửi hàng từ Viettel Post) và gói dịch vụ mặc định như LCOD hoặc NCOD để đẩy đơn chỉ trong 1 chạm.',
      },
      {
        selector: 'main',
        placement: 'top',
        title: 'Webhook & Tự động đối soát COD',
        desc: 'Sao chép Webhook URL gắn vào cấu hình Viettel Post để trạng thái giao hàng, hoàn đơn (tự cộng lại tồn kho) và tiền COD đã đối soát tự động đổ về Sổ quỹ.',
      },
    ];
  }

  if (ctx === 'settings' || ctx === 'settings_hub' || ctx.startsWith('settings_')) {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Thiết lập & Cấu hình Cửa hàng',
        desc: 'Chỉnh Thông tin cửa hàng, Ngành nghề & Loại hình (TM/SX/DV), Màu thương hiệu, Mẫu in K58/K80, Bảo mật GPS và Gói dịch vụ. Mọi thay đổi được lưu tự động hoặc qua nút Lưu.',
      },
    ];
  }

  return [
    {
      selector: 'main',
      placement: 'bottom',
      title: 'Tổng quan & Việc hôm nay',
      desc: 'Theo dõi doanh thu, thu & lời, dòng tiền và cơ cấu chi phí theo thời gian thực. Hoàn thành 5 bước Khởi tạo nhanh để vận hành trơn tru.',
    },
  ];
}

/**
 * Interactive Product Tour (Spotlight Onboarding) — Clean Editorial SaaS
 * Hỗ trợ cả truyền `steps` trực tiếp lẫn tự động nạp theo `tourContext` + `roleMode`.
 */
export default function SpotlightTour({
  open = false,
  steps: explicitSteps = null,
  tourContext = 'welcome',
  roleMode = 'owner',
  scopeKey = 'default',
  allowPermanentDismiss = false,
  allowDismissForever = false,
  onFinish,
  onSkip,
  onDismissPermanent,
  onClose,
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const [rect, setRect] = useState(null);
  const [popoverSize, setPopoverSize] = useState({ width: 380, height: 188 });
  const popoverRef = useRef(null);
  const canPermanentDismiss = Boolean(allowPermanentDismiss || allowDismissForever);
  const effectiveOpen = Boolean(open) && !dismissedLocally;

  const handleFinish = () => {
    setDismissedLocally(true);
    if (canPermanentDismiss) {
      markTourSeen(tourContext, scopeKey);
      markTourSeen('__auto__', scopeKey);
    }
    if (onFinish) onFinish();
    else onClose?.();
  };
  const handleSkip = () => {
    setDismissedLocally(true);
    if (canPermanentDismiss) {
      markTourSeen(tourContext, scopeKey);
      markTourSeen('__auto__', scopeKey);
    }
    if (onSkip) onSkip();
    else onClose?.();
  };

  const steps = useMemo(() => {
    if (Array.isArray(explicitSteps) && explicitSteps.length > 0) {
      return explicitSteps;
    }
    return getTourStepsForContext(tourContext, roleMode);
  }, [explicitSteps, tourContext, roleMode]);

  const curStep = steps[stepIdx] || null;
  const total = steps.length;
  const isLast = stepIdx >= total - 1;

  useEffect(() => {
    if (open) {
      setStepIdx(0);
      setDismissedLocally(false);
    }
  }, [open, tourContext]);

  useEffect(() => {
    if (!effectiveOpen || !curStep) return undefined;

    const measure = () => {
      if (!curStep.selector) {
        setRect(null);
        return;
      }
      const rootEl = document.getElementById('root') || document;
      const isVisibleNode = (node) => {
        if (!node || typeof node.getBoundingClientRect !== 'function') return false;
        const style = window.getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        const box = node.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      };
      // Duyệt từng selector theo đúng thứ tự ưu tiên (tránh querySelectorAll lấy node cha trước node con)
      const selectorList = String(curStep.selector)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      let el = null;
      for (const sel of selectorList) {
        let matches = [];
        try {
          matches = Array.from(rootEl.querySelectorAll(sel));
          if (matches.length === 0 && rootEl !== document) {
            matches = Array.from(document.querySelectorAll(sel));
          }
        } catch {
          matches = [];
        }
        el = matches.find(isVisibleNode) || null;
        if (el) break;
      }
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      setRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
        right: r.right,
        bottom: r.bottom,
        borderRadius: parseHighlightRadius(el, r.width, vw),
      });
    };

    measure();
    const timer = setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [effectiveOpen, curStep, stepIdx]);

  useLayoutEffect(() => {
    if (!effectiveOpen || !popoverRef.current) return;
    const actualW = popoverRef.current.offsetWidth || 380;
    const actualH = popoverRef.current.offsetHeight || 188;
    setPopoverSize((prev) =>
      prev.width === actualW && prev.height === actualH
        ? prev
        : { width: actualW, height: actualH }
    );
  }, [effectiveOpen, stepIdx, rect, curStep?.title, curStep?.desc]);

  useEffect(() => {
    if (!effectiveOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        handleSkip();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        if (isLast) {
          if (canPermanentDismiss) markTourSeen(tourContext, scopeKey);
          handleFinish();
        } else {
          setStepIdx((i) => Math.min(total - 1, i + 1));
        }
      } else if (e.key === 'ArrowLeft' && stepIdx > 0) {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [effectiveOpen, isLast, stepIdx, total, canPermanentDismiss, tourContext, scopeKey, onFinish, onSkip, onClose]);

  if (!effectiveOpen || !curStep) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cardW = Math.min(392, vw - 24);
  const actualW = popoverSize.width || cardW;
  const actualH = popoverSize.height || 188;
  const gap = 14;

  const isFullWidthTarget = rect ? rect.width >= vw - 8 : false;
  const pad = isFullWidthTarget ? 0 : 3;

  const hlTop = rect ? Math.max(isFullWidthTarget ? 0 : 4, rect.top - pad) : 0;
  const hlLeft = rect ? Math.max(isFullWidthTarget ? 0 : 4, rect.left - pad) : 0;
  const hlWidth = rect
    ? Math.min(isFullWidthTarget ? vw : vw - 8, rect.width + pad * 2)
    : 0;
  const hlHeight = rect
    ? Math.min(isFullWidthTarget ? vh : vh - 8, rect.height + pad * 2)
    : 0;
  const hlBottom = hlTop + hlHeight;
  const hlRight = hlLeft + hlWidth;

  let rawTop = (vh - actualH) / 2;
  let rawLeft = (vw - actualW) / 2;

  if (rect) {
    const isLargeContainer = hlWidth > vw * 0.65 && hlHeight > vh * 0.65;
    if (isLargeContainer) {
      // Đặt hộp thoại gọn bên trong vùng nổi thay vì đè lên viền ranh giới giữa Sidebar và Main
      rawLeft = Math.min(hlLeft + 24, Math.max(12, vw - actualW - 24));
      rawTop = Math.min(hlTop + 24, Math.max(12, vh - actualH - 24));
    } else {
      const prefer = curStep.placement || 'bottom';
      const order = [prefer, 'bottom', 'top', 'left', 'right'].filter(
        (dir, idx, arr) => arr.indexOf(dir) === idx
      );

      const spaces = {
        bottom: vh - hlBottom,
        top: hlTop,
        left: hlLeft,
        right: vw - hlRight,
      };

      const fits = (dir) => {
        if (dir === 'bottom' || dir === 'top') return spaces[dir] >= actualH + gap + 12;
        return spaces[dir] >= actualW + gap + 12;
      };

      const chosen =
        order.find(fits) ||
        order.reduce((best, dir) => (spaces[dir] > spaces[best] ? dir : best), order[0]);

      if (chosen === 'top') {
        rawTop = hlTop - actualH - gap;
        rawLeft = hlLeft;
      } else if (chosen === 'bottom') {
        rawTop = hlBottom + gap;
        rawLeft = hlLeft;
      } else if (chosen === 'left') {
        rawLeft = hlLeft - actualW - gap;
        rawTop = hlTop;
      } else {
        rawLeft = hlRight + gap;
        rawTop = hlTop;
      }
    }
  }

  const popLeft = Math.min(Math.max(12, rawLeft), Math.max(12, vw - actualW - 12));
  const popTop = Math.min(Math.max(12, rawTop), Math.max(12, vh - actualH - 12));

  const handleDismissForever = () => {
    setDismissedLocally(true);
    markTourSeen(tourContext, scopeKey);
    markTourSeen('__auto__', scopeKey);
    if (onDismissPermanent) onDismissPermanent(tourContext);
    else handleFinish();
  };

  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Hướng dẫn sử dụng nhanh">
      <div
        className="fixed inset-0"
        style={!rect ? { backgroundColor: 'rgba(15, 23, 42, 0.45)' } : undefined}
        onClick={handleSkip}
      />

      {rect && (
        <div
          className="fixed pointer-events-none transition-all duration-200 ease-out"
          style={{
            top: hlTop,
            left: hlLeft,
            width: hlWidth,
            height: hlHeight,
            borderRadius: rect.borderRadius || '8px',
            boxShadow: '0 0 0 2px var(--fdl-primary, #334155), 0 0 0 9999px rgba(15, 23, 42, 0.48)',
          }}
        />
      )}

      <div
        ref={popoverRef}
        className="fixed z-[91] rounded-2xl border border-slate-200 bg-white shadow-2xl p-4 space-y-3 transition-all duration-200 ease-out animate-popover-in"
        style={{ top: popTop, left: popLeft, width: cardW }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-bold font-heading text-slate-900 leading-snug">
            {curStep.title}
          </h3>
          <button
            type="button"
            onClick={handleSkip}
            aria-label="Bỏ qua hướng dẫn"
            className="w-6 h-6 -mt-1 -mr-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="text-xs font-light text-slate-900 leading-relaxed">
          {curStep.desc}
        </p>

        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 tabular-nums shrink-0">
              Bước {stepIdx + 1}/{total}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center whitespace-nowrap"
                >
                  Lùi
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isLast) {
                    if (canPermanentDismiss) markTourSeen(tourContext, scopeKey);
                    handleFinish();
                  } else {
                    setStepIdx((i) => Math.min(total - 1, i + 1));
                  }
                }}
                className="h-8 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <span>{isLast ? (tourContext === 'pos' ? 'Bắt đầu bán' : 'Hoàn tất') : 'Xem tiếp'}</span>
                {isLast && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            </div>
          </div>

          {canPermanentDismiss && (
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={handleDismissForever}
                className="text-[11px] font-medium text-slate-600 hover:text-[var(--fdl-primary-text)] underline underline-offset-2 transition"
              >
                Đã hiểu, không hiện lại
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
