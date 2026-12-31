import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';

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

  // XVIII.1 — Trang chủ (DashboardPage)
  if (ctx === 'welcome' || ctx === 'dashboard') {
    if (role === 'manager') {
      return [
        {
          selector: '[data-tour="dash-kpis"], aside[aria-label="Thanh điều hướng chính"], #fdl-workspace-main, main',
          placement: 'bottom',
          title: '2 hàng KPI doanh thu & Đơn chờ xử lý',
          desc: 'Xem nhanh doanh thu trong kỳ, đơn chờ giao và việc cần xử lý hôm nay; bấm vào từng ô hoặc nhóm bên thanh menu trái để mở Báo cáo, Đơn hàng, Kho và Nhân sự.',
        },
        {
          selector: '[data-tour="dash-charts"], header, #fdl-workspace-main, main',
          placement: 'top',
          title: 'Chọn khoảng ngày & Biểu đồ Doanh thu',
          desc: 'Bấm bộ lọc khoảng ngày (Hôm nay / 7 ngày / Tháng / Tất cả) để xem biểu đồ Doanh thu và Top 10 bán chạy; bấm nút Bán hàng trên thanh đầu trang để mở Quầy POS.',
        },
        {
          selector: '[data-tour="dash-activity"], [data-tour="quick-setup"], #fdl-workspace-main, main',
          placement: 'left',
          title: 'Hoạt động gần đây & Hỗ trợ trực tiếp',
          desc: 'Theo dõi mọi hóa đơn, ca làm và biến động mới nhất ở cột phải; bấm biểu tượng (?) trên từng trang để xem hướng dẫn thao tác.',
        },
      ];
    }
    if (role === 'staff') {
      return [
        {
          selector: 'header',
          placement: 'bottom',
          title: 'Mở Quầy Thu ngân (POS)',
          desc: 'Bấm nút Bán hàng ở góc phải thanh đầu trang để vào Quầy POS tạo đơn, sinh mã VietQR, in hóa đơn và mở/chốt ca làm việc.',
        },
        {
          selector: '[data-tour="dash-kpis"], [data-tour="dash-activity"], #fdl-workspace-main, main',
          placement: 'top',
          title: 'Theo dõi đơn hàng & Ca làm trong ngày',
          desc: 'Mọi hóa đơn và phiếu thu chi phát sinh trong ca tự động đồng bộ về hệ thống; bấm biểu tượng (?) trên thanh công cụ bất cứ lúc nào để xem hướng dẫn.',
        },
      ];
    }
    return [
      {
        selector: '[data-tour="dash-kpis"], #fdl-workspace-main, main',
        placement: 'bottom',
        title: '2 hàng KPI doanh thu & Đơn chờ xử lý',
        desc: 'Theo dõi ngay doanh thu, lãi ròng ước tính, đơn chờ giao, hàng sắp hết và lịch hẹn tới hạn; bấm trực tiếp vào từng thẻ KPI để mở danh sách xử lý.',
      },
      {
        selector: '[data-tour="dash-charts"], #fdl-workspace-main, main',
        placement: 'top',
        title: 'Chọn khoảng ngày & Biểu đồ Lãi/Lỗ Waterfall',
        desc: 'Bấm bộ lọc thời gian (Hôm nay / 7 ngày / Tháng / Tất cả) để đối chiếu biểu đồ Doanh thu – Chi phí – Lãi ròng và biểu đồ Thác nước Lãi/Lỗ (Waterfall).',
      },
      {
        selector: '[data-tour="dash-quota"], [data-tour="quick-setup"], [data-tour="dash-activity"], #fdl-workspace-main, main',
        placement: 'left',
        title: 'Hạn mức gói, Khởi tạo nhanh & Hoạt động gần đây',
        desc: 'Bấm từng bước trong Khởi tạo nhanh để cài đặt tiệm; theo dõi Hạn mức gói (tự hiện từ ngày 10/14 hoặc khi gần chạm ngưỡng) và dòng Hoạt động gần đây ở cột phải.',
      },
    ];
  }

  // XVIII.2 — Quầy Thu tiền (PosPage)
  if (ctx === 'pos') {
    const posSteps = [
      {
        selector: '[data-tour="pos-shift-btn"], [data-tour="pos-modes"], header',
        placement: 'top',
        title: 'Mở ca & Khai báo tiền đầu két',
        desc: 'Bấm nút Mở ca (hoặc Ca mở: SHF-) ở thanh đáy để chọn Trưởng ca, Thu ngân đứng ca và khai báo tiền mặt đầu két trước khi bán.',
      },
      {
        selector: '[data-tour="pos-search"], [data-tour="pos-grid"], [data-tour="pos-mobile-rail"]',
        placement: 'bottom',
        title: 'Tìm món (F3), lọc danh mục trái & Chỉnh [- SL +]',
        desc: 'Gõ tên viết tắt, mã SP hoặc quét mã vạch vào ô Tìm hàng hóa (F3); bấm nhóm hàng ở thanh danh mục bên trái và chạm thẻ hoặc bấm [- SL +] để tăng giảm số lượng.',
      },
      {
        selector: '[data-tour="pos-hold"], [data-tour="pos-modes"]',
        placement: 'bottom',
        title: 'Giữ nhiều đơn (1, 2, 3...), Chọn bàn & Khuyến mãi',
        desc: 'Bấm nút dấu (+) để mở nhiều hóa đơn giữ song song (1, 2, 3...); chọn chế độ Bán nhanh / Bán thường / Bán giao hàng, bấm Chọn bàn hoặc Sơ đồ bàn và chọn Khuyến mãi ngay trên đơn.',
      },
      {
        selector: '[data-tour="pos-checkout-btn"], [data-tour="pos-grid"]',
        placement: 'top',
        title: 'Chuyển Bước 2 (F9) thu Tiền mặt / VietQR / In tạm tính',
        desc: 'Bấm Tiếp tục thanh toán (F9) để sang Bước 2 chọn Tiền mặt, VietQR, Thẻ hoặc Ghi nợ, bấm In tạm tính hoặc Xác nhận thanh toán.',
      },
    ];
    if (role !== 'staff') {
      posSteps.push({
        selector: '[data-tour="pos-manager-btn"], header',
        placement: 'bottom',
        title: 'Chuyển cổng Quản lý & Bếp / Bar',
        desc: 'Bấm nút Quản lý trên thanh đầu trang (hoặc mở mục Chuyển cổng làm việc trong menu Avatar) để sang Báo cáo, Kho, Nhân sự và Cổng Bếp / Bar. Chủ tiệm có thể bật Passcode 6 số trong Thiết lập / Bảo mật.',
      });
    }
    return posSteps;
  }

  // XVIII.3 — Cổng Bếp / Bar (KitchenPage)
  if (ctx === 'kitchen') {
    return [
      {
        selector: '[data-tour="kitchen-shift"], header',
        placement: 'bottom',
        title: 'Bấm Vào ca Bếp',
        desc: 'Bấm nút Vào ca ở góc phải thanh đầu trang để chọn khung giờ và nhân sự trực bếp trước khi nhận món (ca Bếp không cần kiểm đếm tiền két).',
      },
      {
        selector: '[data-tour="kitchen-view-toggle"], header',
        placement: 'bottom',
        title: 'Chuyển chế độ Theo phiếu vs Theo món',
        desc: 'Bấm Theo phiếu để xem bảng Kanban 2 cột (Chờ làm | Đang làm), hoặc bấm Theo món để gom tổng số lượng cùng món từ nhiều bàn và bấm Xong hết hoặc tick từng bàn.',
      },
      {
        selector: '[data-tour="kitchen-board"], [data-tour="kitchen-sound"], main',
        placement: 'top',
        title: 'Đổi trạng thái, Chuông gọi bưng món, Báo hết món & Loa báo',
        desc: 'Bấm Bắt đầu làm, Xong món rồi Đã ra bàn theo tiến trình (phiếu chờ quá 15 phút tự cảnh báo đỏ); bấm Chuông để gọi bưng món về POS, bấm Báo hết món để khóa món ngay trên POS và bật/tắt Loa đọc "Có đơn mới".',
      },
    ];
  }

  // XVIII.4 — Đơn hàng & Vận đơn (OrdersPage)
  if (ctx === 'orders') {
    return [
      {
        selector: '[data-tour="orders-toolbar"], header',
        placement: 'bottom',
        title: 'Tìm & Lọc đơn theo ngày, kênh bán, trạng thái',
        desc: 'Nhập mã đơn (POS-), SĐT khách hoặc IMEI/Serial vào ô tìm kiếm; bấm các bộ lọc Kênh bán, Trạng thái thanh toán và ĐVVC để lọc nhanh danh sách.',
      },
      {
        selector: '[data-tour="orders-list"], main table, main',
        placement: 'top',
        title: 'Bấm dòng đơn xem chi tiết, In lại bill & Trả hàng',
        desc: 'Bấm trực tiếp vào 1 dòng đơn hàng để xem mặt hàng, đánh giá phản hồi khách, in lại hóa đơn K58/K80/A5/A4, thu thêm đợt hoặc xử lý trả hàng/hoàn tiền.',
      },
      {
        selector: '[data-tour="orders-actions"], [data-tour="orders-toolbar"], header',
        placement: 'bottom',
        title: 'Đẩy đơn GHTK/GHN/VTP, Đối soát COD & Bảng kê',
        desc: 'Bấm Xuất hoặc mở chi tiết đơn để đẩy đơn sang GHTK/GHN/VTP, đồng bộ trạng thái & đối soát COD, và bấm Bảng kê để lập bảng kê chuyến xe hoặc giao nhiều đợt.',
      },
    ];
  }

  // XVIII.5 — Hàng hóa & Định lượng (InventoryPage)
  if (ctx === 'inventory') {
    return [
      {
        selector: '[data-tour="inv-add-btn"], [data-tour="inv-toolbar"], header',
        placement: 'bottom',
        title: 'Thêm sản phẩm / dịch vụ mới',
        desc: 'Bấm nút dấu (+) ở góc phải để thêm sản phẩm hoặc dịch vụ mới kèm giá bán, giá vốn, trọng lượng, lô HSD, IMEI/Serial và ảnh món.',
      },
      {
        selector: '[data-tour="inv-list"], main table, main',
        placement: 'top',
        title: 'Gắn định lượng (BOM) / Combo tự trừ nguyên liệu',
        desc: 'Bấm vào 1 sản phẩm để cài công thức định lượng (BOM), hoặc chuyển sang tab Combo để gộp nhiều món thành gói ưu đãi tự trừ nguyên liệu thành phần khi bán.',
      },
      {
        selector: '[data-tour="inv-toolbar"], header',
        placement: 'bottom',
        title: 'Nhóm lựa chọn (Topping/Size), Bảng giá & Nhập/Xuất',
        desc: 'Bấm chuyển giữa các tab Danh mục, Nhóm lựa chọn (Topping/Size), Combo và Bảng giá trên thanh đầu trang; bấm Nhập hoặc Xuất để xử lý dữ liệu hàng loạt.',
      },
    ];
  }

  if (ctx === 'product_categories') {
    return [
      {
        selector: '[data-tour="inv-add-btn"], [data-tour="inv-toolbar"], header',
        placement: 'bottom',
        title: 'Tạo & Sắp xếp Danh mục Hàng hóa',
        desc: 'Bấm nút dấu (+) ở góc phải để tạo nhóm món mới; các danh mục này hiển thị ngay trên dải danh mục bên trái quầy POS và bộ lọc Kho.',
      },
      {
        selector: '[data-tour="inv-list"], main table, main',
        placement: 'top',
        title: 'Chỉnh sửa tên & Thứ tự hiển thị danh mục',
        desc: 'Bấm vào từng dòng danh mục để đổi tên, sắp xếp thứ tự hoặc tạm ẩn nhóm hàng không còn kinh doanh.',
      },
    ];
  }

  if (ctx === 'product_options') {
    return [
      {
        selector: '[data-tour="inv-add-btn"], [data-tour="inv-toolbar"], header',
        placement: 'bottom',
        title: 'Khai báo Nhóm lựa chọn (Topping / Size)',
        desc: 'Bấm nút dấu (+) ở góc phải để tạo Size, Mức đường/đá hoặc Topping kèm giá cộng thêm cho thu ngân chọn trực tiếp khi lên đơn POS.',
      },
      {
        selector: '[data-tour="inv-list"], main table, main',
        placement: 'top',
        title: 'Gán nhóm lựa chọn vào sản phẩm',
        desc: 'Bấm vào nhóm lựa chọn để cập nhật giá cộng thêm hoặc gán nhanh cho các sản phẩm đang bán.',
      },
    ];
  }

  if (ctx === 'product_combos') {
    return [
      {
        selector: '[data-tour="inv-add-btn"], [data-tour="inv-toolbar"], header',
        placement: 'bottom',
        title: 'Tạo Combo / Bộ sản phẩm',
        desc: 'Bấm nút dấu (+) ở góc phải để gộp nhiều sản phẩm thành 1 gói bán giá ưu đãi.',
      },
      {
        selector: '[data-tour="inv-list"], main table, main',
        placement: 'top',
        title: 'Tự động trừ tồn kho thành phần khi bán Combo',
        desc: 'Bấm vào dòng Combo để chỉnh danh sách món thành phần; mỗi khi chốt đơn POS, kho tự động trừ từng món bên trong.',
      },
    ];
  }

  if (ctx === 'product_price_books') {
    return [
      {
        selector: '[data-tour="inv-add-btn"], [data-tour="inv-toolbar"], header',
        placement: 'bottom',
        title: 'Quản lý Bảng giá theo kênh & Nhóm khách',
        desc: 'Bấm nút dấu (+) ở góc phải để tạo bảng giá riêng cho Khách sỉ, Đại lý hoặc từng kênh bán.',
      },
      {
        selector: '[data-tour="inv-list"], main table, main',
        placement: 'top',
        title: 'Thiết lập giá bán ưu đãi theo từng mặt hàng',
        desc: 'Bấm vào bảng giá để áp mức giảm hoặc giá cố định cho từng sản phẩm mà không làm thay đổi giá bán lẻ gốc.',
      },
    ];
  }

  // XVIII.6 — Kho hàng & Nhà cung cấp (CoreOperationsPages)
  if (ctx === 'materials') {
    return [
      {
        selector: '[data-tour="inv-add-btn"], [data-tour="inv-toolbar"], header',
        placement: 'bottom',
        title: 'Thêm Nguyên vật liệu & Bán thành phẩm',
        desc: 'Bấm nút dấu (+) ở góc phải để khai báo nguyên liệu (gam, ml, cái...) và giá vốn nhập chuẩn trước khi gắn vào công thức định lượng BOM.',
      },
      {
        selector: '[data-tour="inv-list"], main table, main',
        placement: 'top',
        title: 'Theo dõi tồn nguyên liệu & Tự trừ khi bán',
        desc: 'Bấm vào từng nguyên liệu để xem tồn thực tế, hạn mức cảnh báo, lô/HSD và các sản phẩm thành phẩm đang dùng nguyên liệu này.',
      },
    ];
  }

  if (ctx === 'lowstock') {
    return [
      {
        selector: 'main table, main',
        placement: 'top',
        title: 'Xử lý hàng sắp hết & Cận date',
        desc: 'Danh sách tự lọc các sản phẩm và nguyên liệu chạm ngưỡng tồn tối thiểu; bấm Tạo phiếu nhập nhanh để vào Nhập kho (STK-) bổ sung hàng kịp thời.',
      },
    ];
  }

  if (['stock_in', 'stock_out', 'stock_audit', 'stock_history', 'production'].includes(ctx)) {
    return [
      {
        selector: '[data-tour="stock-toolbar"], header',
        placement: 'bottom',
        title: 'Tạo phiếu Nhập kho (STK-), Kiểm kho & Lệnh sản xuất',
        desc: 'Bấm nút dấu (+) hoặc chọn loại phiếu trên thanh công cụ để lập phiếu Nhập kho (STK-) cập nhật giá vốn bình quân & công nợ NCC, Xuất kho, Kiểm kê hoặc Lệnh sản xuất (MFG-).',
      },
      {
        selector: '[data-tour="stock-list"], main table, main',
        placement: 'top',
        title: 'Kiểm kho, Hàng cận date & Chuyển kho chi nhánh',
        desc: 'Bấm vào từng dòng phiếu để xem chi tiết số lượng, số lô/HSD, IMEI/Serial, in phiếu kho hoặc tạo phiếu Điều chuyển kho chi nhánh (TRF-).',
      },
    ];
  }

  if (ctx === 'suppliers') {
    return [
      {
        selector: '[data-tour="customers-toolbar"], header',
        placement: 'bottom',
        title: 'Thêm Nhà cung cấp & Lọc công nợ phải trả',
        desc: 'Bấm nút dấu (+) ở góc phải để thêm hồ sơ Nhà cung cấp hoặc nhập tên, SĐT vào ô tìm kiếm để tra nhanh công nợ.',
      },
      {
        selector: '[data-tour="customers-list"], main table, main',
        placement: 'top',
        title: 'Đối soát phiếu nhập (STK-) & Trả nợ NCC',
        desc: 'Bấm vào dòng Nhà cung cấp để xem lịch sử nhập hàng, đối chiếu công nợ phải trả và bấm Trả nợ NCC để ghi phiếu chi sang Sổ quỹ.',
      },
    ];
  }

  // XVIII.7 — Khách hàng, Lịch hẹn & Khuyến mãi (CustomersPage / PromotionsPage / BookingsPage)
  if (['customers', 'customer_groups', 'customer_loyalty'].includes(ctx)) {
    return [
      {
        selector: '[data-tour="customers-toolbar"], header',
        placement: 'bottom',
        title: 'Tạo hồ sơ khách quen, Nhóm khách & Công nợ (DEB-)',
        desc: 'Bấm nút dấu (+) ở góc phải để tạo hồ sơ khách hàng mới, phân nhóm chiết khấu hoặc lọc nhanh các khách đang có công nợ (DEB-).',
      },
      {
        selector: '[data-tour="customers-list"], main table, main',
        placement: 'top',
        title: 'Tích điểm, Thẻ liệu trình hội viên & Nhắc lịch tái khám/bảo dưỡng',
        desc: 'Bấm vào từng khách hàng để thu nợ, check-in Thẻ liệu trình hội viên, xem đánh giá sao từ QR hóa đơn và đặt ngày hẹn nhắc tái khám/bảo dưỡng tự đẩy lên Trang chủ.',
      },
    ];
  }

  if (ctx === 'promotions') {
    return [
      {
        selector: '[data-tour="promo-add-btn"], [data-tour="promo-toolbar"], header',
        placement: 'bottom',
        title: 'Tạo chương trình khuyến mãi tự áp dụng trên POS',
        desc: 'Bấm nút dấu (+) ở góc phải để tạo chương trình giảm theo % hoặc số tiền, đặt khung thời gian áp dụng cho thu ngân chọn ngay trên POS.',
      },
      {
        selector: '[data-tour="promo-list"], main table, main',
        placement: 'top',
        title: 'Bật/tắt & Sửa mức ưu đãi',
        desc: 'Bấm vào dòng khuyến mãi để sửa mức giảm hoặc gạt công tắc tạm dừng ngay khi kết thúc đợt khuyến mãi.',
      },
    ];
  }

  if (ctx === 'bookings') {
    return [
      {
        selector: '[data-tour="bookings-toolbar"], header',
        placement: 'bottom',
        title: 'Tạo lịch hẹn & Lấy link khách tự đặt',
        desc: 'Bấm nút dấu (+) hoặc Thêm lịch hẹn để ghi nhận khách đặt kèm tiền cọc, hoặc bấm Sao chép link đặt lịch để gửi khách tự chọn khung giờ trống.',
      },
      {
        selector: '[data-tour="bookings-list"], main table, main',
        placement: 'top',
        title: 'Theo dõi hạn nhắc & Chuyển lịch hẹn sang POS',
        desc: 'Bấm vào dòng lịch hẹn để cập nhật trạng thái (Đã đến / Hoàn tất) hoặc bấm Chuyển sang POS để tạo hóa đơn và tự động trừ tiền đã cọc.',
      },
    ];
  }

  // XVIII.8 — Nhân sự, Chấm công & Tài chính (HrPages / CashbookPage)
  if (ctx === 'hr' || ctx === 'hr_staff') {
    return [
      {
        selector: '[data-tour="hr-toolbar"], header',
        placement: 'bottom',
        title: 'Tạo tài khoản Gmail cho Quản lý / Thu ngân / Bếp & Gắn vai trò',
        desc: 'Bấm nút dấu (+) ở góc phải để thêm nhân viên, bật Cấp tài khoản đăng nhập bằng Email/Gmail + mật khẩu khởi tạo và gắn đúng vai trò (Quản lý / Thu ngân / Bếp).',
      },
      {
        selector: '[data-tour="hr-list"], main table, main',
        placement: 'top',
        title: 'Sửa hồ sơ, Đổi mật khẩu & Đăng xuất thiết bị',
        desc: 'Bấm vào dòng nhân viên để thay đổi vai trò, cập nhật lương, cấp lại mật khẩu hoặc bấm Đăng xuất thiết bị khi cần thu hồi quyền truy cập.',
      },
    ];
  }

  if (ctx === 'hr_roles') {
    return [
      {
        selector: '[data-tour="hr-list"], main',
        placement: 'top',
        title: 'Chọn vai trò & Bật/tắt quyền chi tiết',
        desc: 'Bấm chọn vai trò ở cột trái (Quản lý, Thu ngân, Bếp hoặc vai trò tự tạo), rồi tick bật/tắt từng quyền xem báo cáo, sửa giá, hủy đơn ở cột phải.',
      },
    ];
  }

  if (ctx === 'hr_roster') {
    return [
      {
        selector: '[data-tour="hr-toolbar"], header',
        placement: 'bottom',
        title: 'Chọn tuần & Sao chép lịch ca tuần trước',
        desc: 'Bấm nút chọn tuần hoặc bấm Sao chép tuần trước để điền nhanh khung ca làm việc cho tuần mới.',
      },
      {
        selector: '[data-tour="hr-list"], main table, main',
        placement: 'top',
        title: 'Xếp nhân sự vào từng khung ca làm việc',
        desc: 'Bấm vào từng ô ca theo ngày để chọn nhân viên đứng ca; danh sách khung ca tự đồng bộ từ Thiết lập / Đơn hàng & Ca làm.',
      },
    ];
  }

  if (ctx === 'shifts' || ctx === 'shifts_checklist' || ctx === 'shifts_eod') {
    return [
      {
        selector: '[data-tour="hr-toolbar"], [data-tour="stock-toolbar"], header',
        placement: 'bottom',
        title: 'Mở ca làm, Khai tiền đầu két & Checklist ca',
        desc: 'Bấm Mở ca để chọn Trưởng ca, Thu ngân và khai báo tiền mặt đầu két, hoặc thêm các đầu việc kiểm tra đầu ca/cuối ca cho nhân viên tick xác nhận.',
      },
      {
        selector: '[data-tour="hr-list"], [data-tour="stock-list"], main table, main',
        placement: 'top',
        title: 'Chốt ca, Đối soát két & Chốt sổ cuối ngày',
        desc: 'Cuối ca, bấm Chốt ca để nhập tiền thực đếm; hệ thống tự tính tiền mặt, VietQR, chênh lệch thừa/thiếu và in phiếu bàn giao ca.',
      },
    ];
  }

  if (ctx === 'hr_attendance' || ctx === 'hr_payroll') {
    return [
      {
        selector: '[data-tour="hr-toolbar"], header',
        placement: 'bottom',
        title: 'Lọc kỳ lương & Ghi nhận chấm công, giờ OT',
        desc: 'Chọn Tháng cần tính lương ở thanh công cụ hoặc bấm Chấm công Vào Ca để ghi nhận giờ vào/ra và số giờ tăng ca OT của từng nhân viên.',
      },
      {
        selector: '[data-tour="hr-list"], main table, main',
        placement: 'top',
        title: 'Kiểm tra bảng lương & Chốt chi lương sang Sổ quỹ',
        desc: 'Bấm vào dòng nhân viên để cộng thưởng/phụ cấp hoặc trừ tạm ứng, sau đó bấm Chốt & Chi lương để tạo phiếu chi tự động trong Sổ Thu – Chi.',
      },
    ];
  }

  if (ctx === 'cashbook' || ctx === 'cashbook_categories' || ctx === 'expenses') {
    return [
      {
        selector: '[data-tour="cashbook-toolbar"], header',
        placement: 'bottom',
        title: 'Ghi Sổ Thu – Chi & Chọn quỹ Tiền mặt / VietQR',
        desc: 'Bấm Ghi Thu / Chi (hoặc Thêm loại phiếu / Thêm chi phí định kỳ) ở góc phải để lập phiếu và chọn đúng quỹ Tiền mặt hoặc Tài khoản VietQR.',
      },
      {
        selector: '[data-tour="cashbook-list"], main table, main',
        placement: 'top',
        title: 'Tách Chi phí vận hành, Cố định & Đầu tư tài sản',
        desc: 'Theo dõi các phiếu TXN- tự đồng bộ từ POS, nhập hàng và chi lương; bấm từng dòng để kiểm tra chứng từ gốc hoặc phân tách Chi phí vận hành với Đầu tư tài sản (CAPEX).',
      },
    ];
  }

  if (ctx === 'reports' || ctx.startsWith('report')) {
    const reportTitles = {
      report_revenue: 'Báo cáo Doanh thu, Kênh bán & Sức mua đơn hàng',
      report_products: 'Báo cáo Mặt hàng & Tỷ trọng bán chạy',
      report_inventory: 'Báo cáo Kho hàng & Giá trị tồn',
      report_finance: 'Báo cáo Tài chính & Lãi/Lỗ ròng',
      report_promotions: 'Báo cáo Hiệu quả Khuyến mãi & Chiết khấu',
      report_staff: 'Báo cáo Doanh số & Hoa hồng Nhân viên',
    };
    const title = reportTitles[ctx] || 'Báo cáo chuyên sâu';
    return [
      {
        selector: '[data-tour="report-filters"]',
        placement: 'bottom',
        title,
        desc: 'Bấm bộ lọc Loại báo cáo (gồm Phân tích Sức mua & Độ ổn định đơn), Thời gian và Khung giờ ở thanh trên cùng để cập nhật ngay toàn bộ số liệu bên dưới.',
      },
      {
        selector: '[data-tour="report-chart"]',
        placement: 'top',
        title: 'Đọc biểu đồ & Bảng số liệu chi tiết',
        desc:
          role === 'manager'
            ? 'Vai trò Quản lý xem được doanh thu, tồn kho và số lượng bán (ẩn giá vốn và lãi ròng chủ tiệm). Rê chuột lên biểu đồ để xem chi tiết từng mốc.'
            : 'Rê chuột lên biểu đồ để xem chi tiết từng ngày/nhóm hàng và cuộn xuống bảng bên dưới để đối chiếu từng dòng.',
      },
      {
        selector: '[data-tour="report-export"]',
        placement: 'bottom',
        title: 'Xuất file Excel đối soát',
        desc: 'Bấm nút Xuất ở góc phải để tải toàn bộ bảng số liệu đang lọc về máy tính phục vụ lưu trữ hoặc kế toán.',
      },
    ];
  }

  // XVIII.9 — Thiết lập & Cấu hình Cửa hàng (ExtraPages & AccountPage)
  if (ctx === 'settings' || ctx === 'settings_hub') {
    return [
      {
        selector: '[data-tour="settings-hub"], main',
        placement: 'bottom',
        title: 'Trung tâm Thiết lập cửa hàng',
        desc: 'Bấm vào từng mục (Thông tin cửa hàng, Giao diện & 3 màu thương hiệu, Đơn hàng & Ca làm, VietQR, Mẫu in K58/K80, Bảo mật) để mở đúng màn cấu hình.',
      },
    ];
  }

  if (ctx === 'settings_profile') {
    return [
      {
        selector: '#sec-profile-brand-link',
        placement: 'bottom',
        title: 'Link cửa hàng & Mã Chủ cửa hàng',
        desc: 'Bấm Sao chép link cửa hàng để gửi cho nhân viên đăng nhập đúng tiệm, hoặc bấm Tạo lại mã mới khi cần thay đường dẫn cũ.',
      },
      {
        selector: '#sec-profile-general',
        placement: 'top',
        title: 'Thông tin cửa hàng & Giờ mở cửa',
        desc: 'Tải logo, sửa tên cửa hàng, SĐT, địa chỉ 2 cấp và giờ mở/đóng cửa để đồng bộ lên tiêu đề hóa đơn in và link đặt lịch.',
      },
      {
        selector: '#sec-profile-legal',
        placement: 'top',
        title: 'Thông tin pháp lý & Mã số thuế',
        desc: 'Điền tên hộ kinh doanh hoặc công ty và mã số thuế nếu cần in trên chứng từ bán hàng.',
      },
    ];
  }

  if (ctx === 'settings_brand') {
    return [
      {
        selector: '#sec-theme-colors, #sec-theme-preview, main',
        placement: 'top',
        title: 'Tùy chỉnh 3 màu thương hiệu',
        desc: 'Bấm chọn bộ màu có sẵn hoặc tự chỉnh 3 màu thương hiệu (chính, nhấn, nền nhạt) để đồng bộ giao diện toàn bộ nút, menu và thẻ POS.',
      },
    ];
  }

  if (ctx === 'settings_orders_shifts') {
    return [
      {
        selector: '#sec-orders-rules',
        placement: 'bottom',
        title: 'Quy tắc Đơn hàng & Bắt buộc mở ca POS',
        desc: 'Chỉnh tiền tố mã đơn và gạt công tắc Bắt buộc mở ca trước khi thu tiền POS nếu muốn thu ngân khai tiền đầu két trước khi bán.',
      },
      {
        selector: '#sec-orders-shift-templates',
        placement: 'top',
        title: 'Khai báo Khung ca làm việc động',
        desc: 'Bấm Thêm khung ca hoặc sửa giờ bắt đầu – kết thúc để áp dụng đồng bộ cho Mở ca POS, Bếp và Xếp lịch tuần.',
      },
    ];
  }

  if (ctx === 'settings_payment') {
    return [
      {
        selector: '#sec-pay-methods',
        placement: 'bottom',
        title: 'Bật/tắt Phương thức thanh toán',
        desc: 'Gạt công tắc bật hoặc tắt Tiền mặt, VietQR, Thẻ và Ghi nợ để chỉ hiển thị đúng các nút thu tiền đang dùng trên Bước 2 POS.',
      },
      {
        selector: '#sec-pay-vietqr',
        placement: 'top',
        title: 'Tài khoản ngân hàng VietQR nhận tiền tại quầy',
        desc: 'Chọn Ngân hàng, nhập Số tài khoản và Tên chủ tài khoản để Quầy POS tự tạo mã QR đúng số tiền và nội dung chuyển khoản cho từng đơn.',
      },
      {
        selector: '#sec-pay-auto-vietqr',
        placement: 'top',
        title: 'Tự động báo nhận tiền VietQR',
        desc: 'Kết nối Webhook SePay hoặc Casso để màn hình POS tự nhảy trạng thái Đã thanh toán ngay khi tiền vào tài khoản ngân hàng.',
      },
    ];
  }

  if (ctx === 'settings_print') {
    return [
      {
        selector: '#sec-print-paper',
        placement: 'bottom',
        title: 'Chọn khổ giấy K58 / K80 / A5 / A4 & Mã máy POS',
        desc: 'Bấm chọn khổ giấy mặc định cho từng chứng từ (Hóa đơn bán hàng, Phiếu bếp, Phiếu giao hàng) và đặt Mã máy POS (POS01, POS02...) cho từng quầy thu ngân.',
      },
      {
        selector: '#sec-print-templates',
        placement: 'top',
        title: 'Tùy chỉnh nội dung, QR Phản hồi & In thử',
        desc: 'Bật/tắt Logo, mã QR VietQR, tên thu ngân và công tắc In QR Phản hồi khách hàng ở chân bill rồi bấm In thử để kiểm tra mẫu in thực tế.',
      },
    ];
  }

  if (ctx === 'settings_security') {
    return [
      {
        selector: '#sec-sec-rules',
        placement: 'bottom',
        title: 'Khóa sổ kế toán & Bảo vệ xuất Excel',
        desc: 'Chọn ngày Khóa sổ để chặn sửa/xóa hóa đơn, phiếu thu chi cũ; bật yêu cầu xác nhận mật khẩu khi xuất file Excel.',
      },
      {
        selector: '#sec-sec-pos-lock',
        placement: 'top',
        title: 'Phân quyền chi tiết & Passcode 6 số tùy chọn',
        desc: 'Tính năng Passcode tắt mặc định. Nếu dùng chung 1 máy POS cho nhân viên, gạt công tắc bật Passcode 6 số để hỏi mã khi chuyển từ POS sang Quản lý.',
      },
      {
        selector: '#sec-sec-gps, #sec-sec-sessions',
        placement: 'top',
        title: 'Khóa tọa độ GPS & Đăng xuất thiết bị từ xa',
        desc: 'Bấm lấy tọa độ cửa hàng để giới hạn chấm công/bán hàng đúng địa điểm và bấm Đăng xuất từ xa khi phát hiện thiết bị lạ đăng nhập.',
      },
    ];
  }

  if (ctx === 'settings_shipping') {
    return [
      {
        selector: '#sec-shipping-default',
        placement: 'bottom',
        title: 'Chọn ĐVVC mặc định cho POS Bán giao hàng',
        desc: 'Chọn đơn vị vận chuyển ưu tiên (Viettel Post, GHN, GHTK hoặc Tự giao) để điền sẵn khi thu ngân chuyển sang chế độ Bán giao hàng.',
      },
      {
        selector: '#sec-shipping-vtp, #sec-shipping-ghn, #sec-shipping-ghtk',
        placement: 'top',
        title: 'Kết nối Token API & Chọn Kho lấy hàng',
        desc: 'Nhập tài khoản hoặc Token API của Viettel Post / GHN / GHTK, bấm Lưu & Kiểm tra kết nối rồi chọn đúng Kho lấy hàng và dịch vụ mặc định để đẩy đơn 1 chạm.',
      },
      {
        selector: '#sec-shipping-vtp, #sec-shipping-ghn, #sec-shipping-ghtk',
        placement: 'top',
        title: 'Gắn Webhook để tự động đối soát COD',
        desc: 'Bấm sao chép Webhook URL gắn vào cấu hình đối tác vận chuyển để trạng thái giao hàng, hoàn đơn cộng tồn và tiền COD tự động cập nhật về Sổ quỹ.',
      },
    ];
  }

  if (ctx.startsWith('settings_')) {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Cấu hình chi tiết cửa hàng',
        desc: 'Điều chỉnh các tùy chọn bên dưới theo nhu cầu cửa hàng; bấm Quay lại thiết lập cửa hàng ở góc trái trên khi cần chuyển sang mục cấu hình khác.',
      },
    ];
  }

  if (ctx === 'account') {
    return [
      {
        selector: 'main',
        placement: 'bottom',
        title: 'Hồ sơ cá nhân, Liên kết Google & Thiết bị',
        desc: 'Chuyển giữa 3 phần Thông tin cá nhân, Bảo mật & Đổi mật khẩu và Thiết bị đang đăng nhập để cập nhật tên, liên kết Google 1 chạm hoặc đăng xuất thiết bị cũ.',
      },
    ];
  }

  return [
    {
      selector: '[data-tour="dash-charts"], main',
      placement: 'bottom',
      title: 'Tổng quan & Việc hôm nay',
      desc: 'Bấm bộ lọc thời gian trên góc phải biểu đồ để xem Doanh thu, Chi phí, Lãi ròng và Top 10 sản phẩm/khách hàng theo từng kỳ.',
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
            {total > 1 ? (
              <span className="text-[11px] font-medium text-slate-500 tabular-nums shrink-0">
                Bước {stepIdx + 1}/{total}
              </span>
            ) : (
              <span />
            )}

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
