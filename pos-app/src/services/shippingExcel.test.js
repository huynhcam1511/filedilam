import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  VTP_SHEET_NAMES,
  VTP_HEADERS,
  VTP_SERVICE_OPTIONS,
  VTP_SERVICE_LABELS,
  DEFAULT_CARRIER_OPTIONS,
  CARRIER_EXPORT_FORMATS,
  resolveCarrierExportFormat,
  resolvePosDefaultCarrierLabel,
  resolveOrdersDefaultCarrierLabel,
  filterUnpushedCarrierOrders,
  resolveOrderWeightGram,
  resolveOrderCodAmount,
  resolveVtpServiceLabel,
  buildVietPostWorkbook,
  buildGeneralCarrierWorkbook,
  buildGhnLightWorkbook,
  buildGhnHeavyWorkbook,
  buildGhtkWorkbook,
  buildJtExpressWorkbook,
  normalizeExcelHeaderKey,
  parseEcommerceOrdersExcel,
  formatZaloPhone,
  buildCarrierTrackingUrl,
  buildZaloOrderMessage,
  computeOrderDeliveryProgress,
  buildDeliveryBatchManifestWorkbook,
  exportDeliveryBatchManifest,
} from './shippingExcel.js';

const xlsxLib = XLSX?.utils ? XLSX : XLSX?.default;

describe('shippingExcel service', () => {
  it('filters out pushed, tracked, cancelled, and returned orders', () => {
    const orders = [
      { id: 'POS-000001', trackingCode: '', carrierPushStatus: '', shippingStatus: 'new' },
      { id: 'POS-000002', trackingCode: '   ', carrierPushStatus: 'failed', shippingStatus: 'new' },
      { id: 'POS-000003', trackingCode: 'VTP123456', carrierPushStatus: 'pushed', shippingStatus: 'shipping' },
      { id: 'POS-000004', trackingCode: '', carrierPushStatus: 'pushed', shippingStatus: 'new' },
      { id: 'POS-000005', trackingCode: '', carrierPushStatus: '', shippingStatus: 'cancelled' },
      { id: 'POS-000006', trackingCode: '', carrierPushStatus: '', shippingStatus: 'returned' },
      { id: 'POS-000007', trackingCode: 'EXT-999', shippingStatus: 'shipping' },
      null,
    ];
    const filtered = filterUnpushedCarrierOrders(orders);
    assert.deepEqual(
      filtered.map((o) => o.id),
      ['POS-000001', 'POS-000002']
    );
    assert.deepEqual(filterUnpushedCarrierOrders(null), []);
  });

  it('maps VTP service codes to exact Sheet 5 strings', () => {
    assert.equal(VTP_SERVICE_LABELS.LCOD, 'LCOD - TMĐT tiết kiệm thỏa thuận');
    assert.equal(VTP_SERVICE_LABELS.NCOD, 'NCOD - TMĐT nhanh thỏa thuận');
    assert.equal(VTP_SERVICE_LABELS.PHS, 'PHS - Nội tỉnh tiết kiệm thỏa thuận');
    assert.equal(VTP_SERVICE_LABELS.PTN, 'PTN - Nội tỉnh nhanh thỏa thuận');
    assert.equal(VTP_SERVICE_LABELS.VCBO, 'VCBO - Chuyển phát đường bộ');
    assert.equal(VTP_SERVICE_LABELS.VCBA, 'VCBA - Chuyển phát đường bay');
    assert.equal(VTP_SERVICE_LABELS.VCN, 'VCN - CP nhanh thỏa thuận');
    assert.equal(VTP_SERVICE_LABELS.VTK, 'VTK - CP tiết kiệm thỏa thuận');
    assert.equal(VTP_SERVICE_LABELS.VHT, 'VHT - Hỏa tốc thỏa thuận');

    assert.equal(resolveVtpServiceLabel('ncod'), 'NCOD - TMĐT nhanh thỏa thuận');
    assert.equal(resolveVtpServiceLabel('VCBA - Chuyển phát đường bay'), 'VCBA - Chuyển phát đường bay');
    assert.equal(resolveVtpServiceLabel('UNKNOWN'), 'LCOD - TMĐT tiết kiệm thỏa thuận');
    assert.ok(VTP_SERVICE_OPTIONS.some((o) => o.value === 'LCOD' && o.label === VTP_SERVICE_LABELS.LCOD));
  });

  it('resolves order weight from order, items, productsMap, or 250g default', () => {
    assert.equal(resolveOrderWeightGram({ weightGram: 1200, items: [{ id: 'PRD-1', qty: 2, weightGram: 300 }] }), 1200);
    assert.equal(
      resolveOrderWeightGram({
        weightGram: 0,
        items: [
          { id: 'PRD-1', qty: 2, weightGram: 400 },
          { id: 'PRD-2', qty: 1 },
        ],
      }, { 'PRD-2': { weightGram: 150 } }),
      950
    );
    assert.equal(resolveOrderWeightGram({ items: [{ id: 'PRD-3', qty: 3 }] }), 750);
    assert.equal(resolveOrderWeightGram({}), 250);
  });

  it('strictly outputs 0 COD when paymentMethod !== cod', () => {
    assert.equal(resolveOrderCodAmount({ paymentMethod: 'vietqr', total: 500000, codAmount: 500000 }), 0);
    assert.equal(resolveOrderCodAmount({ paymentMethod: 'cash', total: 250000 }), 0);
    assert.equal(resolveOrderCodAmount({ paymentMethod: 'debt', total: 300000 }), 0);
    assert.equal(resolveOrderCodAmount({ paymentMethod: 'cod', total: 350000 }), 350000);
    assert.equal(resolveOrderCodAmount({ paymentMethod: 'cod', total: 350000, codAmount: 320000 }), 320000);
  });

  it('builds exact 5-sheet Viettel Post workbook matching VTP template', () => {
    const orders = [
      {
        id: 'POS-100001',
        customerName: 'Nguyễn Văn A',
        customerPhone: '0912345678',
        shippingAddress: '12 Nguyễn Trãi, Thanh Xuân, Hà Nội',
        items: [
          { id: 'PRD-000001', name: 'Áo thun', qty: 2, weightGram: 300 },
          { id: 'PRD-000002', name: 'Quần jean', qty: 1, weightGram: 500 },
        ],
        total: 650000,
        paymentMethod: 'cod',
        codAmount: 650000,
        note: 'Gọi trước khi giao',
      },
      {
        id: 'POS-100002',
        customerName: 'Trần Thị B',
        customerPhone: '0987654321',
        shippingAddress: '99 Lê Lợi, Quận 1, TP.HCM',
        items: [{ id: 'PRD-000003', name: 'Túi vải', qty: 1 }],
        total: 420000,
        paymentMethod: 'vietqr',
        codAmount: 420000,
        carrierServiceCode: 'NCOD',
        weightGram: 0,
      },
    ];

    const wb = buildVietPostWorkbook(orders, {
      defaultService: 'LCOD',
      feePayer: 'receiver',
    });

    assert.deepEqual(wb.SheetNames, [
      'Danh sách',
      'Thời gian hẹn lấy',
      'Tinh chat hang hoa',
      'Loai hang hoa',
      'Dịch vụ',
    ]);
    assert.deepEqual(wb.SheetNames, VTP_SHEET_NAMES);

    const ws = wb.Sheets['Danh sách'];
    assert.equal(ws.D2?.v, 'TẬP ĐOÀN CÔNG NGHIỆP - VIỄN THÔNG QUÂN ĐỘI');
    assert.equal(ws.D3?.v, 'TỔNG CÔNG TY CỔ PHẦN BƯU CHÍNH VIETTEL');
    assert.equal(ws.F5?.v, 'DANH SÁCH ĐƠN HÀNG');
    assert.equal(ws.A6?.v, '(*) là các trường bắt buộc nhập');
    assert.equal(ws.A7?.v, 'STT');
    assert.equal(ws.B7?.v, 'Mã đơn hàng ');
    assert.equal(ws.H7?.v, 'Trọng lượng (gram)  (*)');
    assert.equal(ws.M7?.v, 'Dịch vụ  (*)');
    assert.equal(ws.N7?.v, 'Dịch vụ cộng thêm ');
    assert.equal(ws.J9?.v, 0);

    const rows = xlsxLib.utils.sheet_to_json(ws, { header: 1, defval: '', range: 0 });
    const expectedHeaders = [
      'STT',
      'Mã đơn hàng ',
      'Tên người nhận (*)',
      'Số ĐT người nhận (*)',
      'Địa chỉ nhận (*)',
      'Tên hàng hóa (*)',
      'Số lượng',
      'Trọng lượng (gram)  (*)',
      'Giá trị hàng (VND) (*)',
      'Tiền thu hộ COD (VND)',
      'Loại hàng hóa (*)',
      'Tính chất hàng hóa đặc biệt',
      'Dịch vụ  (*)',
      'Dịch vụ cộng thêm ',
      'Thu tiền xem hàng',
      'Dài (cm)',
      'Rộng (cm)',
      'Cao (cm)',
      'Người trả cước',
      'Yêu cầu khác',
      'Thời gian hẹn lấy',
      'Thời gian giao',
    ];
    assert.deepEqual(rows[6], expectedHeaders);
    assert.deepEqual(VTP_HEADERS, expectedHeaders);
    assert.equal(ws['!cols'].length, 22);
    assert.equal(ws['!cols'][0].wch, 8.7);
    assert.equal(ws['!cols'][4].wch, 34.7);

    // Row 8 (index 7): COD order
    assert.deepEqual(rows[7], [
      1,
      'POS-100001',
      'Nguyễn Văn A',
      '0912345678',
      '12 Nguyễn Trãi, Thanh Xuân, Hà Nội',
      'Áo thun x2, Quần jean',
      3,
      1100,
      650000,
      650000,
      'Bưu kiện',
      '',
      'LCOD - TMĐT tiết kiệm thỏa thuận',
      '',
      '',
      '',
      '',
      '',
      'Người nhận trả',
      'Gọi trước khi giao',
      '',
      'Cả ngày',
    ]);

    // Row 9 (index 8): Non-COD order (vietqr) MUST have 0 COD and 250g fallback weight
    assert.equal(rows[8][1], 'POS-100002');
    assert.equal(rows[8][7], 250);
    assert.equal(rows[8][8], 420000);
    assert.equal(rows[8][9], 0);
    assert.equal(rows[8][12], 'NCOD - TMĐT nhanh thỏa thuận');

    // Reference sheets 2-5
    const pickupRows = xlsxLib.utils.sheet_to_json(wb.Sheets['Thời gian hẹn lấy'], { header: 1, defval: '', range: 0 });
    assert.equal(pickupRows[0][0], 'Thời gian hẹn lấy');
    assert.equal(pickupRows[1][0], 'Hôm nay - Sáng (7h30 - 12h00)');
    assert.equal(pickupRows.length, 12);

    const propRows = xlsxLib.utils.sheet_to_json(wb.Sheets['Tinh chat hang hoa'], { header: 1, defval: '', range: 0 });
    assert.deepEqual(propRows[0], ['Bưu kiện', 'Tài liệu']);
    assert.equal(propRows[7][0], 'Từ tính, pin');

    const typeRows = xlsxLib.utils.sheet_to_json(wb.Sheets['Loai hang hoa'], { header: 1, defval: '', range: 0 });
    assert.deepEqual(typeRows, [['Loại hàng hóa'], ['Bưu kiện'], ['Tài liệu']]);

    const svcRows = xlsxLib.utils.sheet_to_json(wb.Sheets['Dịch vụ'], { header: 1, defval: '', range: 0 });
    assert.equal(svcRows[1][0], 'PHS - Nội tỉnh tiết kiệm thỏa thuận');
    assert.equal(svcRows[3][0], 'LCOD - TMĐT tiết kiệm thỏa thuận');
    assert.equal(svcRows[27][0], 'VDL - Vận chuyển đại lý');

    // Verify workbook round-trips cleanly via XLSX.write -> XLSX.read
    const buf = xlsxLib.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const reread = xlsxLib.read(buf, { type: 'buffer' });
    assert.deepEqual(reread.SheetNames, VTP_SHEET_NAMES);
  });

  it('builds general carrier workbook with zero COD for non-cod orders', () => {
    const wb = buildGeneralCarrierWorkbook([
      {
        id: 'POS-200001',
        dateStr: '28/12/2026',
        customerName: 'Lê Văn C',
        customerPhone: '0901112223',
        shippingAddress: 'Hà Nội',
        items: [{ id: 'PRD-1', name: 'Sản phẩm A', qty: 2 }],
        paymentMethod: 'cash',
        total: 180000,
        carrier: 'Nội bộ',
        shippingStatus: 'shipping',
      },
    ]);
    assert.deepEqual(wb.SheetNames, ['Đối soát vận đơn']);
    const rows = xlsxLib.utils.sheet_to_json(wb.Sheets['Đối soát vận đơn'], { header: 1, defval: '' });
    assert.equal(rows.length, 2);
    assert.equal(rows[1][1], 'POS-200001');
    assert.equal(rows[1][8], 500);
    assert.equal(rows[1][10], 180000);
    assert.equal(rows[1][11], 0);
  });

  it('resolves carrier presets, POS labels, Orders labels, and export formats accurately', () => {
    assert.equal(DEFAULT_CARRIER_OPTIONS.length, 6);
    assert.deepEqual(CARRIER_EXPORT_FORMATS, ['vtp_22', 'ghn_light', 'ghn_heavy', 'ghtk', 'jnt', 'general']);

    assert.equal(resolveCarrierExportFormat('vtp'), 'vtp_22');
    assert.equal(resolveCarrierExportFormat('ghn_light'), 'ghn_light');
    assert.equal(resolveCarrierExportFormat('ghn_heavy'), 'ghn_heavy');
    assert.equal(resolveCarrierExportFormat('ghtk'), 'ghtk');
    assert.equal(resolveCarrierExportFormat('jnt'), 'jnt');
    assert.equal(resolveCarrierExportFormat('self'), 'general');
    assert.equal(resolveCarrierExportFormat(''), 'vtp_22');

    assert.equal(resolvePosDefaultCarrierLabel('vtp'), 'Viettel Post');
    assert.equal(resolvePosDefaultCarrierLabel('ghn_light'), 'GHN');
    assert.equal(resolvePosDefaultCarrierLabel('ghn_heavy'), 'GHN');
    assert.equal(resolvePosDefaultCarrierLabel('ghtk'), 'GHTK');
    assert.equal(resolvePosDefaultCarrierLabel('jnt'), 'J&T Express');
    assert.equal(resolvePosDefaultCarrierLabel('self'), 'Tự giao');
    assert.equal(resolvePosDefaultCarrierLabel('', 'GHN'), 'GHN');

    assert.equal(resolveOrdersDefaultCarrierLabel('vtp'), 'Viettel Post');
    assert.equal(resolveOrdersDefaultCarrierLabel('ghn_light'), 'GHN');
    assert.equal(resolveOrdersDefaultCarrierLabel('ghn_heavy'), 'GHN');
    assert.equal(resolveOrdersDefaultCarrierLabel('ghtk'), 'GHTK');
    assert.equal(resolveOrdersDefaultCarrierLabel('jnt'), 'J&T Express');
    assert.equal(resolveOrdersDefaultCarrierLabel('self'), 'Nội bộ (Tự giao)');
    assert.equal(resolveOrdersDefaultCarrierLabel(''), 'Nội bộ (Tự giao)');
  });

  it('builds exact GHN Hang Nhe workbook matching GHN_FileMauChuyenPhat_HangNhe_2023.xlsx', () => {
    const orders = [
      {
        id: 'POS-300001',
        customerName: 'Nguyễn Hồng Ngọc',
        customerPhone: '0987456329',
        shippingAddress: '34 Hoàng Hoa Thám, P3, Vũng Tàu',
        items: [
          { id: 'P1', name: 'Áo thun:Size M', qty: 1, weightGram: 400 },
          { id: 'P2', name: 'Áo gió XL', qty: 2, weightGram: 600 },
        ],
        total: 550000,
        paymentMethod: 'cod',
        codAmount: 550000,
        note: 'Giao giờ hành chính',
      },
      {
        id: 'POS-300002',
        customerName: 'Trần Văn D',
        customerPhone: '0911223344',
        shippingAddress: '12 Lê Lợi, Q1, TP.HCM',
        items: [{ id: 'P3', name: 'Nón lưỡi trai', qty: 1 }],
        total: 200000,
        paymentMethod: 'vietqr',
        codAmount: 200000,
      },
    ];

    const wb = buildGhnLightWorkbook(orders, {
      servicePackage: 2,
      requiredNoteCode: 1,
      pickupShift: 2,
      feePayer: 'sender',
      dropoffAtPostOffice: true,
    });
    assert.deepEqual(wb.SheetNames, ['Sheet1']);

    const ws = wb.Sheets.Sheet1;
    const mergeRefs = (ws['!merges'] || []).map((m) => xlsxLib.utils.encode_range(m));
    for (const expectedMerge of [
      'A1:R1', 'A2:C2', 'D2:S2', 'A3:A4', 'B3:B4', 'C3:C4', 'D3:D4', 'E3:E4',
      'F3:F4', 'G3:G4', 'H3:J3', 'K3:L3', 'M3:M4', 'N3:N4', 'O3:O4', 'P3:P4',
      'Q3:Q4', 'R3:R4', 'S3:S4',
    ]) {
      assert.ok(mergeRefs.includes(expectedMerge), `Missing merge ${expectedMerge}`);
    }

    const rows = xlsxLib.utils.sheet_to_json(ws, { header: 1, defval: '', range: 0 });
    assert.equal(rows[0][0], 'Danh sách đơn hàng \n(*) Thông tin bắt buộc phải điền');
    assert.equal(rows[1][0], 'Thông tin người nhận');
    assert.equal(rows[1][3], 'Thông tin đơn hàng');
    assert.equal(rows[2][0], 'Tên người nhận *');
    assert.equal(rows[2][3], 'Gói cước *\n2 = Chuyển phát thương mại đện tử');
    assert.equal(rows[2][15], 'Sản phẩm *');
    assert.equal(rows[2].length, 19);
    assert.equal(rows[3][7], 'Dài (cm)');
    assert.equal(rows[3][8], 'Rộng (cm)');
    assert.equal(rows[3][9], 'Cao (cm)');
    assert.equal(rows[3][10], 'Có/Không');
    assert.equal(rows[3][11], 'Giá trị hàng hoá');

    // Row 5 (index 4)
    assert.equal(rows[4][0], 'Nguyễn Hồng Ngọc');
    assert.equal(rows[4][3], 2);
    assert.equal(rows[4][4], 550000);
    assert.equal(rows[4][5], 1);
    assert.equal(rows[4][6], 1600);
    assert.equal(rows[4][10], 'x');
    assert.equal(rows[4][11], 550000);
    assert.equal(rows[4][12], 'x');
    assert.equal(rows[4][13], 'x');
    assert.equal(rows[4][14], 'POS-300001');
    assert.equal(rows[4][15], 'Áo thun -Size M : 1 / Áo gió XL : 2');
    assert.equal(rows[4][17], 2);

    // Row 6 (index 5): non-COD -> 0 COD
    assert.equal(rows[5][4], 0);

    const buf = xlsxLib.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const reread = xlsxLib.read(buf, { type: 'buffer' });
    assert.deepEqual(reread.SheetNames, ['Sheet1']);
  });

  it('builds exact GHN Hang Nang workbook matching GHN_FileMauChuyenPhat_HangNang_2023.xlsm', () => {
    const wb = buildGhnHeavyWorkbook(
      [
        {
          id: 'POS-400001',
          customerName: 'Nguyễn Văn A',
          customerPhone: '0988367333',
          shippingAddress: '7/28 Thành Thái, P14, Q10, TP.HCM',
          items: [
            { id: 'P1', name: 'Máy pha cà phê', qty: 1, weightGram: 12500 },
            { id: 'P2', name: 'Hạt rang xay', qty: 2, weightGram: 1000 },
          ],
          total: 5000000,
          paymentMethod: 'cod',
          codAmount: 5000000,
        },
      ],
      { pickupShift: 1, requiredNoteCode: 3, feePayer: 'receiver' }
    );
    assert.deepEqual(wb.SheetNames, ['Sheet1']);

    const ws = wb.Sheets.Sheet1;
    const mergeRefs = (ws['!merges'] || []).map((m) => xlsxLib.utils.encode_range(m));
    for (const expectedMerge of [
      'A1:V1', 'A2:C2', 'D2:V2', 'A3:A4', 'B3:B4', 'C3:C4', 'D3:D4', 'E3:E4',
      'F3:F4', 'G3:G4', 'H3:H4', 'I3:K3', 'L3:M3', 'N3:N4', 'O3:O4', 'P3:P4',
      'Q3:Q4', 'R3:U3', 'V3:V4',
    ]) {
      assert.ok(mergeRefs.includes(expectedMerge), `Missing merge ${expectedMerge}`);
    }

    const rows = xlsxLib.utils.sheet_to_json(ws, { header: 1, defval: '', range: 0 });
    assert.equal(rows[0][0], 'DANH SÁCH ĐƠN HÀNG\n(*) Thông tin bắt buộc phải điền');
    assert.equal(rows[2].length, 22);
    assert.equal(rows[2][6], 'Tên kiện');
    assert.equal(rows[2][17], 'Thu hồi chứng từ');
    assert.equal(rows[2][21], 'Giao hàng thất bại thu tiền\nNếu không có để trống');
    assert.equal(rows[3][8], 'Dài (cm)');
    assert.equal(rows[3][17], 'Có/Không');
    assert.equal(rows[3][18], 'Thông tin chứng từ thu hồi');

    assert.equal(rows[4][3], 1);
    assert.equal(rows[4][4], 5000000);
    assert.equal(rows[4][5], 3);
    assert.equal(rows[4][6], 'Máy pha cà phê, Hạt rang xay x2');
    assert.equal(rows[4][7], 14500);
    assert.equal(rows[4][13], '');
    assert.equal(rows[4][15], 'POS-400001');

    const buf = xlsxLib.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const reread = xlsxLib.read(buf, { type: 'buffer' });
    assert.deepEqual(reread.SheetNames, ['Sheet1']);
  });

  it('builds exact GHTK workbook matching File_mau_dang_don_excel.xlsx and converts gram to kg', () => {
    const wb = buildGhtkWorkbook(
      [
        {
          id: 'POS-500001',
          customerName: 'Khách hàng A',
          customerPhone: '0987654321',
          shippingAddress: '125 Trần Phú, Hà Đông, Hà Nội',
          items: [{ id: 'P1', name: 'Sản phẩm mẫu', qty: 2, weightGram: 750 }],
          total: 320000,
          paymentMethod: 'cod',
          note: 'Gọi trước',
        },
        {
          id: 'POS-500002',
          customerName: 'Khách hàng B',
          customerPhone: '0901234567',
          shippingAddress: 'Q1, TP.HCM',
          items: [{ id: 'P2', name: 'Nhẫn bạc', qty: 1, weightGram: 5 }],
          total: 150000,
          paymentMethod: 'vietqr',
        },
      ],
      { feePayer: 'sender' }
    );
    assert.deepEqual(wb.SheetNames, ['Sheet1']);

    const rows = xlsxLib.utils.sheet_to_json(wb.Sheets.Sheet1, { header: 1, defval: '', range: 0 });
    assert.deepEqual(rows[0], [
      'Mã ĐH riêng',
      'Tên khách hàng',
      'SĐT',
      'Địa chỉ chi tiết',
      'Tên sản phẩm',
      'Số lượng',
      'KL (kg)\nKT (cm)',
      'Giá trị hàng',
      'Tiền CoD',
      'Dịch vụ gia tăng',
      'Hình thức lấy hàng',
      'Phiên lấy hàng',
      'Dịch vụ & Hình thức VC',
      'Trả ship',
    ]);
    assert.equal(rows[1][0], 'POS-500001');
    assert.equal(rows[1][5], 2);
    assert.equal(rows[1][6], 1.5);
    assert.equal(rows[1][7], 320000);
    assert.equal(rows[1][8], 320000);
    assert.equal(rows[1][10], '');
    assert.equal(rows[1][13], 'Shop trả');

    assert.equal(rows[2][6], 0.01); // 5g clamps to 0.01 kg
    assert.equal(rows[2][8], 0); // non-cod -> 0 CoD

    const buf = xlsxLib.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const reread = xlsxLib.read(buf, { type: 'buffer' });
    assert.deepEqual(reread.SheetNames, ['Sheet1']);
  });

  it('builds exact J&T Express workbook with 2 sheets, U+200A header, Row 12-14 layout & kg conversion', () => {
    const wb = buildJtExpressWorkbook(
      [
        {
          id: 'POS-600001',
          customerName: 'Phạm Nguyễn Kim B',
          customerPhone: '0934657692',
          shippingAddress: '10 Mai Chí Thọ, TP. Thủ Đức, TP. Hồ Chí Minh',
          items: [{ id: 'P1', name: 'Quần áo', qty: 1, weightGram: 1200 }],
          total: 1000000,
          paymentMethod: 'cod',
          note: 'Giao chiều',
        },
      ],
      { jtService: 'EXPRESS', feePayer: 'receiver', dropoffAtPostOffice: false, shopName: 'Shop ABC' }
    );

    assert.deepEqual(wb.SheetNames, ['Danh sách Lên đơn', 'Hướng dẫn nhập liệu']);
    const ws = wb.Sheets['Danh sách Lên đơn'];
    const mergeRefs = (ws['!merges'] || []).map((m) => xlsxLib.utils.encode_range(m));
    for (const expectedMerge of ['A5:D5', 'A7:G7', 'A8:G8', 'H7:I7', 'H2:J2', 'A11:E11', 'I11:S11']) {
      assert.ok(mergeRefs.includes(expectedMerge), `Missing J&T merge ${expectedMerge}`);
    }

    const rows = xlsxLib.utils.sheet_to_json(ws, { header: 1, defval: '', range: 0 });
    assert.equal(rows[7][0], 'Shop ABC');
    assert.equal(rows[11].length, 19);
    assert.equal(rows[11][0], 'STT');
    assert.equal(rows[11][6], 'Gửi tại bưu cục\u200a');
    assert.equal(rows[11][10], 'Trọng lượng (kg) (*)');
    assert.deepEqual(rows[12], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);

    assert.deepEqual(rows[13], [
      1,
      'Phạm Nguyễn Kim B',
      '0934657692',
      '10 Mai Chí Thọ, TP. Thủ Đức, TP. Hồ Chí Minh',
      'POS-600001',
      'EXPRESS',
      'Không',
      'CC_CASH',
      'Quần áo',
      'HÀNG HÓA',
      1.2,
      '',
      '',
      '',
      1,
      1000000,
      1000000,
      'Không',
      'Giao chiều',
    ]);

    const buf = xlsxLib.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const reread = xlsxLib.read(buf, { type: 'buffer' });
    assert.deepEqual(reread.SheetNames, ['Danh sách Lên đơn', 'Hướng dẫn nhập liệu']);
  });

  it('normalizes Vietnamese Excel headers accurately', () => {
    assert.equal(normalizeExcelHeaderKey('Mã đơn hàng (*)'), 'ma don hang');
    assert.equal(normalizeExcelHeaderKey('  Đơn vị vận chuyển:\n'), 'don vi van chuyen');
    assert.equal(normalizeExcelHeaderKey('SKU phân loại hàng'), 'sku phan loai hang');
    assert.equal(normalizeExcelHeaderKey('Doanh thu thực nhận (VND)'), 'doanh thu thuc nhan vnd');
  });

  it('parses Shopee Seller Center / AutoShopee AOA with title rows & combined items', () => {
    const products = [
      { id: 'PRD-000001', sku: 'AT-01', barcode: '8930001', name: 'Áo thun Cotton', price: 150000, weightGram: 220 },
      { id: 'PRD-000002', sku: 'QJ-02', barcode: '8930002', name: 'Quần Jean Xanh', price: 350000, weightGram: 450 },
    ];
    const aoa = [
      ['BÁO CÁO ĐƠN HÀNG SHOPEE'],
      [],
      [
        'Mã đơn hàng',
        'Mã vận đơn',
        'Đơn vị vận chuyển',
        'Sản phẩm',
        'Người nhận',
        'Số điện thoại',
        'Địa chỉ nhận hàng',
        'Tổng giá trị đơn hàng',
        'Trạng thái đơn hàng',
      ],
      [
        '261230ABC123',
        'SPXVN001122',
        'SPX Express',
        '[AT-01] Áo thun Cotton x2\n[QJ-02] Quần Jean Xanh (SL: 1)',
        'Nguyễn Thị Lan',
        '+84938134576',
        '15 Lê Lợi, Q1, TP.HCM',
        650000,
        'Hoàn thành',
      ],
    ];

    const res = parseEcommerceOrdersExcel(aoa, { products });
    assert.equal(res.detectedTemplate, 'shopee_seller');
    assert.equal(res.newOrders.length, 1);
    assert.equal(res.duplicateOrders.length, 0);
    assert.equal(res.unmatchedItemsCount, 0);
    const ord = res.newOrders[0];
    assert.equal(ord.channel, 'Shopee');
    assert.equal(ord.platformOrderId, '261230ABC123');
    assert.equal(ord.trackingCode, 'SPXVN001122');
    assert.equal(ord.carrier, 'SPX Express');
    assert.equal(ord.customerPhone, '0938134576');
    assert.equal(ord.total, 650000);
    assert.equal(ord.shippingStatus, 'completed');
    assert.equal(ord.status, 'paid');
    assert.equal(ord.items.length, 2);
    assert.equal(ord.items[0].id, 'PRD-000001');
    assert.equal(ord.items[0].qty, 2);
    assert.equal(ord.items[1].id, 'PRD-000002');
    assert.equal(ord.items[1].qty, 1);
  });

  it('parses Shopee sales management Excel with numeric serial dates, split fees & returned status', () => {
    const products = [
      { id: 'PRD-000010', sku: 'MAT-01', name: 'Hộp giấy', isMaterial: true, price: 2000 },
      { id: 'PRD-000011', sku: 'CF-01', barcode: '8939991', name: 'Cà phê Arabica 500g', price: 200000 },
    ];
    const rows = [
      {
        'Mã đơn hàng': 'SHP-9901',
        'Ngày đặt hàng': 46386.65, // 2026-12-30
        'Mã sản phẩm': 'CF-01',
        'Tên sản phẩm': 'Cà phê Arabica 500g',
        'Số lượng': 2,
        'Đơn giá': 200000,
        'Phí cố định': 12000,
        'Phí dịch vụ': 16000,
        'Phí thanh toán': 12000,
        'Doanh thu thực nhận': 360000,
        'Trạng thái đơn': 'Đã giao',
      },
      {
        'Mã đơn hàng': 'SHP-9902',
        'Ngày đặt hàng': 46386.65,
        'Mã sản phẩm': 'UNKNOWN-SKU',
        'Tên sản phẩm': 'Sản phẩm lạ',
        'Số lượng': 1,
        'Đơn giá': 100000,
        'Phí cố định': 5000,
        'Trạng thái đơn': 'Trả hàng / Hoàn tiền',
      },
    ];

    const res = parseEcommerceOrdersExcel(rows, { products });
    assert.equal(res.detectedTemplate, 'shopee_sales');
    assert.equal(res.newOrders.length, 2);
    assert.equal(res.unmatchedItemsCount, 1);

    const o1 = res.newOrders[0];
    assert.equal(o1.date, '2026-12-30');
    assert.equal(o1.dateStr, '30/12/2026');
    assert.equal(o1.total, 400000);
    assert.equal(o1.platformFee, 40000);
    assert.equal(o1.netRevenue, 360000);
    assert.equal(o1.status, 'paid');
    assert.equal(o1.stockRestored, false);

    const o2 = res.newOrders[1];
    assert.equal(o2.shippingStatus, 'returned');
    assert.equal(o2.status, 'refunded');
    assert.equal(o2.stockRestored, true);
    assert.equal(o2.items[0].matched, false);
    assert.equal(o2.netRevenue, 95000);

    assert.equal(res.totalGross, 500000);
    assert.equal(res.totalPlatformFee, 45000);
    assert.equal(res.totalNetRevenue, 455000);
  });

  it('parses TikTok Shop multi-row orders without double-counting repeated order totals & deduplicates existing orders', () => {
    const products = [
      { id: 'PRD-000101', sku: 'TT-A', name: 'Son lì Đỏ Cam', price: 180000 },
      { id: 'PRD-000102', sku: 'TT-B', barcode: '8850002', name: 'Phấn phủ Kiềm Dầu', price: 220000 },
    ];
    const rows = [
      {
        'Order ID': 'TT5778899001',
        'Created Time': '30/12/2026 14:20:00',
        'Seller SKU': 'TT-A',
        'Product Name': 'Son lì Đỏ Cam',
        'Quantity': 1,
        'SKU Subtotal After Discount': 180000,
        'Order Amount': 400000,
        'Platform Fee': 32000,
        'Settlement Amount': 368000,
        'Order Status': 'Completed',
        'Tracking ID': 'JNT990011',
        'Shipping Provider': 'J&T Express',
        'Recipient': 'Lê Thu Hà',
        'Phone': '0912345678',
      },
      {
        'Order ID': 'TT5778899001',
        'Created Time': '30/12/2026 14:20:00',
        'Seller SKU': '8850002', // matches barcode
        'Product Name': 'Phấn phủ Kiềm Dầu',
        'Quantity': 1,
        'SKU Subtotal After Discount': 220000,
        'Order Amount': 400000,
        'Platform Fee': 32000,
        'Settlement Amount': 368000,
        'Order Status': 'Completed',
        'Tracking ID': 'JNT990011',
        'Shipping Provider': 'J&T Express',
        'Recipient': 'Lê Thu Hà',
        'Phone': '0912345678',
      },
      {
        'Order ID': 'TT5778899999',
        'Created Time': '29/12/2026',
        'Seller SKU': 'TT-A',
        'Product Name': 'Son lì Đỏ Cam',
        'Quantity': 1,
        'Order Amount': 180000,
        'Order Status': 'In Transit',
      },
    ];

    const res = parseEcommerceOrdersExcel(rows, {
      products,
      existingOrders: [{ id: 'DH-111111', platformOrderId: 'TT5778899999' }],
    });

    assert.equal(res.detectedTemplate, 'tiktok_shop');
    assert.equal(res.orders.length, 2);
    assert.equal(res.newOrders.length, 1);
    assert.equal(res.duplicateOrders.length, 1);
    assert.equal(res.duplicateOrders[0].platformOrderId, 'TT5778899999');

    const ord = res.newOrders[0];
    assert.equal(ord.channel, 'TikTok Shop');
    assert.equal(ord.items.length, 2);
    assert.equal(ord.items[0].id, 'PRD-000101');
    assert.equal(ord.items[1].id, 'PRD-000102');
    // Must NOT double-count 400000 + 400000 or 32000 + 32000
    assert.equal(ord.total, 400000);
    assert.equal(ord.platformFee, 32000);
    assert.equal(ord.netRevenue, 368000);
  });

  it('formats Zalo phone numbers, carrier tracking URLs, and Zalo messages cleanly', () => {
    assert.equal(formatZaloPhone('0938.134.576'), '0938134576');
    assert.equal(formatZaloPhone('+84 938 134 576'), '0938134576');
    assert.equal(formatZaloPhone('84938134576'), '0938134576');
    assert.equal(formatZaloPhone('938134576'), '0938134576');
    assert.equal(formatZaloPhone('12345'), '');

    assert.equal(
      buildCarrierTrackingUrl('GHN', 'GHN123456'),
      'https://donhang.ghn.vn/?order_code=GHN123456'
    );
    assert.equal(
      buildCarrierTrackingUrl('GHTK', 'S12345'),
      'https://i.ghtk.vn/S12345'
    );
    assert.equal(
      buildCarrierTrackingUrl('Viettel Post', 'VTP999'),
      'https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/?id=VTP999'
    );
    assert.equal(
      buildCarrierTrackingUrl('J&T Express', 'JT888'),
      'https://jtexpress.vn/vi/tracking?type=track&billcode=JT888'
    );
    assert.equal(buildCarrierTrackingUrl('Nội bộ', 'NB1'), '');

    const codMsg = buildZaloOrderMessage(
      {
        id: 'POS-100001',
        customerName: 'Chị Hoa',
        carrier: 'GHN',
        trackingCode: 'GHN123456',
        paymentMethod: 'cod',
        total: 320000,
      },
      'Tiệm Hoa Xinh'
    );
    assert.match(codMsg, /Shop Tiệm Hoa Xinh thông báo đơn hàng POS-100001:/);
    assert.match(codMsg, /Người nhận: Chị Hoa/);
    assert.match(codMsg, /ĐVVC: GHN • Mã vận đơn: GHN123456/);
    assert.match(codMsg, /Thu hộ COD: 320\.000đ/);
    assert.match(codMsg, /https:\/\/donhang\.ghn\.vn\/\?order_code=GHN123456/);

    const paidMsg = buildZaloOrderMessage({
      id: 'POS-100002',
      customerName: 'Anh Nam',
      paymentMethod: 'vietqr',
      status: 'paid',
      total: 150000,
    });
    assert.match(paidMsg, /Thông báo đơn hàng POS-100002:/);
    assert.match(paidMsg, /Tổng đơn: 150\.000đ \(Đã thanh toán\)/);
  });

  it('VI.7: computes multi-batch delivery progress and exports valid Excel manifests for batch & remaining items', () => {
    const order = {
      id: 'POS-700001',
      customerName: 'Công ty Xây Dựng Minh Phát',
      customerPhone: '0909888777',
      shippingAddress: '88 Nguyễn Văn Linh, Q7, TP.HCM',
      items: [
        { id: 'PRD-001', name: 'Xi măng Hà Tiên', qty: 100, price: 92000 },
        { id: 'PRD-002', name: 'Thép cuộn Phi 8', qty: 20, price: 450000 },
      ],
      deliveryBatches: [
        {
          id: 'DLV-100001',
          batchNo: 1,
          date: '30/12/2026',
          driverName: 'Anh Tài xế 1',
          note: 'Giao xe tải nhỏ trước',
          items: [
            { productId: 'PRD-001', name: 'Xi măng Hà Tiên', qty: 40 },
            { productId: 'PRD-002', name: 'Thép cuộn Phi 8', qty: 8 },
          ],
        },
      ],
    };

    const progress = computeOrderDeliveryProgress(order);
    assert.equal(progress.totalOrdered, 120);
    assert.equal(progress.totalDelivered, 48);
    assert.equal(progress.totalRemaining, 72);
    assert.equal(progress.isFullyDelivered, false);
    assert.equal(progress.itemProgress[0].deliveredQty, 40);
    assert.equal(progress.itemProgress[0].remainingQty, 60);
    assert.equal(progress.itemProgress[1].deliveredQty, 8);
    assert.equal(progress.itemProgress[1].remainingQty, 12);

    // Export batch 1 manifest
    const batchRes = exportDeliveryBatchManifest(order, order.deliveryBatches[0], {
      shopBrand: { shopName: 'VLXD Minh Tâm' },
      skipWrite: true,
    });
    assert.match(batchRes.fileName, /BangKe_GiaoHang_POS-700001_Dot1\.xlsx$/);
    const batchBuf = xlsxLib.write(batchRes.workbook, { type: 'buffer', bookType: 'xlsx' });
    const rereadBatch = xlsxLib.read(batchBuf, { type: 'buffer' });
    assert.deepEqual(rereadBatch.SheetNames, ['Bảng kê giao hàng']);
    const batchRows = xlsxLib.utils.sheet_to_json(rereadBatch.Sheets['Bảng kê giao hàng'], { header: 1, defval: '' });
    assert.match(String(batchRows[0][0]), /^VLXD MINH TÂM/);
    assert.equal(batchRows[1][1], 'POS-700001');
    const xiMangRow = batchRows.find((r) => r[1] === 'PRD-001');
    assert.ok(xiMangRow, 'Missing PRD-001 row in batch manifest');
    assert.equal(xiMangRow[2], 'Xi măng Hà Tiên');
    assert.equal(xiMangRow[4], 40);
    assert.equal(xiMangRow[5], 60);

    // Export remaining items manifest
    const { workbook: remWb, fileName: remFile } = buildDeliveryBatchManifestWorkbook(order, 'remaining', {
      shopBrand: { shopName: 'VLXD Minh Tâm' },
    });
    assert.match(remFile, /BangKe_GiaoHang_POS-700001_TonChuaGiao\.xlsx$/);
    const remRows = xlsxLib.utils.sheet_to_json(remWb.Sheets['Bảng kê giao hàng'], { header: 1, defval: '' });
    const rem1 = remRows.find((r) => r[1] === 'PRD-001');
    const rem2 = remRows.find((r) => r[1] === 'PRD-002');
    assert.equal(rem1[2], 'Xi măng Hà Tiên');
    assert.equal(rem1[5], 60);
    assert.equal(rem2[2], 'Thép cuộn Phi 8');
    assert.equal(rem2[5], 12);
  });
});
