import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HELP_SUGGESTION_CHIPS,
  ZALO_SUPPORT_INFO,
  answerHelpQuestion,
  normalizeVietnameseText,
} from './helpAssistant.js';

function makeLocalTodayStrings(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return {
    dmy: `${d}/${m}/${y}`,
    ymd: `${y}-${m}-${d}`,
  };
}

describe('helpAssistant — normalization & suggestion chips', () => {
  it('normalizes Vietnamese accents, đ/Đ, casing and extra whitespace', () => {
    assert.equal(normalizeVietnameseText('  Đơn Hàng   Cũ  '), 'don hang cu');
    assert.equal(normalizeVietnameseText('Sụt tồn kho & Định lượng BOM'), 'sut ton kho & dinh luong bom');
    assert.equal(normalizeVietnameseText('Cài đặt VietQR ngân hàng'), 'cai dat vietqr ngan hang');
    assert.equal(normalizeVietnameseText(null), '');
    assert.equal(normalizeVietnameseText(undefined), '');
  });

  it('exports non-empty HELP_SUGGESTION_CHIPS with valid shape', () => {
    assert.ok(Array.isArray(HELP_SUGGESTION_CHIPS));
    assert.ok(HELP_SUGGESTION_CHIPS.length >= 6);
    for (const chip of HELP_SUGGESTION_CHIPS) {
      assert.ok(chip.id && chip.label && chip.query);
    }
  });
});

describe('helpAssistant — greeting & today snapshot (XXIV.1)', () => {
  const fixedNow = new Date(2026, 11, 28, 14, 30, 0);
  const { dmy } = makeLocalTodayStrings(fixedNow);

  it('responds warmly to greetings/capabilities with live today snapshot and respects staff role', () => {
    const ctx = {
      roleMode: 'staff',
      now: fixedNow,
      orders: [
        { id: 'POS-100001', dateStr: dmy, total: 150000, cost: 60000, status: 'completed' },
        { id: 'POS-100002', dateStr: dmy, total: 99000, cost: 40000, status: 'cancelled' },
        { id: 'POS-100003', dateStr: dmy, total: 88000, cost: 30000, shippingStatus: 'cancelled' },
      ],
      products: [
        { id: 'PRD-100001', name: 'Trà đào', stock: 2, minStock: 5 },
        { id: 'MAT-100001', name: 'Đường', isMaterial: true, itemKind: 'MAT', stock: 0, minStock: 10 },
      ],
      shifts: [{ id: 'SHF-100001', status: 'open', staffName: 'Minh Anh' }],
    };

    for (const q of ['Xin chào', 'hi', 'bạn làm được gì?', 'alo']) {
      const res = answerHelpQuestion(q, ctx);
      assert.equal(res.type, 'live', `Expected live snapshot for: ${q}`);
      assert.ok(res.answer.includes('1 đơn'), `Should exclude cancelled orders for: ${q}`);
      assert.ok(res.answer.includes('150.000'), `Should sum valid revenue for: ${q}`);
      assert.ok(res.answer.includes('1 sản phẩm sắp hết'));
      assert.ok(res.answer.includes('Minh Anh'));
      assert.equal(res.suggestions.length, 3);
      assert.ok(!res.answer.includes('60.000'));
    }
  });
});

describe('helpAssistant — Vietnamese synonym navigation dictionary & fuzzy scoring (XXIV.2)', () => {
  it('routes stock drop queries to stock_history + secondary lowstock', () => {
    for (const q of ['Tại sao kho bị sụt tồn?', 'tru kho o dau', 'tụt kho', 'biến động kho', 'hut hang']) {
      const res = answerHelpQuestion(q, {});
      assert.equal(res.targetTab, 'stock_history', `Failed for query: ${q}`);
      assert.ok(
        res.secondaryActions?.some((a) => a.targetTab === 'lowstock'),
        `Expected secondary lowstock CTA for: ${q}`
      );
    }
  });

  it('routes order / COD / Viettel Post tracking queries to orders', () => {
    for (const q of ['đơn hàng hôm qua', 'xem vận đơn', 'hóa đơn cũ ở đâu', 'đối soát cod', 'đẩy đơn viettel post']) {
      const res = answerHelpQuestion(q, {});
      assert.equal(res.targetTab, 'orders', `Failed for query: ${q}`);
    }
  });

  it('routes demo data cleanup queries to settings:clear_demo', () => {
    for (const q of ['xóa dữ liệu mẫu', 'xoa mau de ban that', 'bán thật']) {
      const res = answerHelpQuestion(q, {});
      assert.equal(res.targetTab, 'settings', `Failed tab for query: ${q}`);
      assert.equal(res.settingsSubTab, 'clear_demo', `Failed subTab for query: ${q}`);
    }
  });

  it('routes VietQR & bank queries to settings:payment', () => {
    for (const q of ['cài đặt vietqr', 'ngân hàng', 'số tài khoản nhận tiền']) {
      const res = answerHelpQuestion(q, {});
      assert.equal(res.targetTab, 'settings', `Failed tab for query: ${q}`);
      assert.equal(res.settingsSubTab, 'payment', `Failed subTab for query: ${q}`);
    }
  });

  it('routes printer K58 / K80 queries to settings:print', () => {
    for (const q of ['cách in bill', 'kết nối máy in', 'khổ giấy k80', 'may in k58']) {
      const res = answerHelpQuestion(q, {});
      assert.equal(res.targetTab, 'settings', `Failed tab for query: ${q}`);
      assert.equal(res.settingsSubTab, 'print', `Failed subTab for query: ${q}`);
    }
  });

  it('routes shipping & VTP token queries to settings:shipping', () => {
    for (const q of ['cài đặt vận chuyển', 'nhập token viettel post', 'ket noi vtp']) {
      const res = answerHelpQuestion(q, {});
      assert.equal(res.targetTab, 'settings', `Failed tab for query: ${q}`);
      assert.equal(res.settingsSubTab, 'shipping', `Failed subTab for query: ${q}`);
    }
  });

  it('routes HR / permissions / password queries to hr_staff + secondary hr_roles', () => {
    for (const q of ['thêm nhân viên', 'chỉnh phân quyền', 'đổi mật khẩu cho thu ngân']) {
      const res = answerHelpQuestion(q, {});
      assert.equal(res.targetTab, 'hr_staff', `Failed tab for query: ${q}`);
      assert.ok(res.secondaryActions?.some((a) => a.targetTab === 'hr_roles'));
    }
  });

  it('routes inventory / BOM / weight / Excel import queries to inventory + secondary materials', () => {
    for (const q of ['thêm sản phẩm mới', 'công thức định lượng bom', 'chỉnh trọng lượng hàng', 'nhap excel']) {
      const res = answerHelpQuestion(q, {});
      assert.equal(res.targetTab, 'inventory', `Failed tab for query: ${q}`);
      assert.ok(res.secondaryActions?.some((a) => a.targetTab === 'materials'));
    }
  });

  it('routes cashbook & fixed expense queries to cashbook + secondary expenses', () => {
    for (const q of ['ghi phiếu thu chi', 'xem sổ quỹ', 'chi phi co dinh hang thang']) {
      const res = answerHelpQuestion(q, {});
      assert.equal(res.targetTab, 'cashbook', `Failed tab for query: ${q}`);
      assert.ok(res.secondaryActions?.some((a) => a.targetTab === 'expenses'));
    }
  });

  it('uses fuzzy synonym token scoring for natural phrasing', () => {
    const res1 = answerHelpQuestion('mình muốn đổi tên shop với chọn màu giao diện', {});
    assert.equal(res1.targetTab, 'settings');
    assert.equal(res1.settingsSubTab, 'brand');

    const res2 = answerHelpQuestion('làm sao kết nối ghn với bưu cục', {});
    assert.equal(res2.targetTab, 'settings');
    assert.equal(res2.settingsSubTab, 'shipping');
  });

  it('routes POS 6-digit passcode, VTP Excel (SCN), loyalty points & 2-tier Zalo/TCK escalation (VI.1)', () => {
    const passcodeRes = answerHelpQuestion('cách đặt passcode 6 số khóa quầy POS ở đâu?', {});
    assert.equal(passcodeRes.targetTab, 'settings');
    assert.equal(passcodeRes.settingsSubTab, 'security');

    const vtpExcelRes = answerHelpQuestion('xuất file excel viettel post scn 22 cột ở đâu?', {});
    assert.equal(vtpExcelRes.targetTab, 'orders');

    const loyaltyRes = answerHelpQuestion('cách tích điểm và đổi điểm khách hàng theo sđt', {});
    assert.equal(loyaltyRes.targetTab, 'customer_loyalty');
    assert.ok(loyaltyRes.secondaryActions?.some((a) => a.targetTab === 'customers'));

    const zaloRes = answerHelpQuestion('nhắn zalo hỗ trợ trực tiếp hoặc gửi ticket báo lỗi tck-', {});
    assert.equal(zaloRes.targetTab, 'chat_center');
    assert.equal(zaloRes.zaloSupport?.url, ZALO_SUPPORT_INFO.url);
    assert.equal(zaloRes.zaloSupport?.displayPhone, '0938 134 576');
  });
});

describe('helpAssistant — live data queries, lookups & strict role gating (XXIV.1)', () => {
  const fixedNow = new Date(2026, 11, 28, 14, 30, 0);
  const { dmy, ymd } = makeLocalTodayStrings(fixedNow);

  const sampleContext = {
    roleMode: 'owner',
    now: fixedNow,
    orders: [
      {
        id: 'POS-100001',
        dateStr: dmy,
        total: 120000,
        cost: 50000,
        status: 'completed',
        paymentMethod: 'cash',
        customerName: 'Anh Tuấn',
        customerPhone: '0901234567',
        items: [
          { id: 'PRD-100001', name: 'Trà đào', qty: 2, price: 35000 },
          { id: 'PRD-100002', name: 'Cà phê sữa', qty: 2, price: 25000 },
        ],
      },
      {
        id: 'POS-100002',
        date: ymd,
        total: 80000,
        cost: 30000,
        status: 'completed',
        paymentMethod: 'cod',
        codStatus: 'pending',
        codAmount: 80000,
        shippingStatus: 'shipping',
        trackingCode: 'VTP-888999',
        customerName: 'Chị Lan Anh',
        customerPhone: '0912345678',
        items: [{ id: 'PRD-100001', name: 'Trà đào', qty: 2, price: 40000 }],
      },
      {
        id: 'POS-100003',
        dateStr: dmy,
        total: 99000,
        cost: 40000,
        status: 'refunded',
        customerName: 'Khách Hoàn',
        items: [{ id: 'PRD-100007', name: 'Bánh ngọt', qty: 5, price: 19800 }],
      },
      {
        id: 'POS-100005',
        dateStr: dmy,
        total: 250000,
        cost: 100000,
        status: 'completed',
        shippingStatus: 'cancelled',
        customerName: 'Khách Hủy Giao',
        items: [{ id: 'PRD-100007', name: 'Bánh ngọt', qty: 10, price: 25000 }],
      },
      {
        id: 'POS-100004',
        dateStr: '23/12/2026',
        total: 500000,
        cost: 200000,
        status: 'completed',
        paymentMethod: 'vietqr',
        customerName: 'Anh Tuấn',
        customerPhone: '0901234567',
        items: [{ id: 'PRD-100003', name: 'Bánh mì', qty: 10, price: 50000 }],
      },
    ],
    products: [
      { id: 'MAT-100001', name: 'Nguyên liệu đường', itemKind: 'MAT', isMaterial: true, stock: 1, minStock: 10, unit: 'kg', price: 25000, cost: 18000 },
      { id: 'PRD-100001', name: 'Trà đào', itemKind: 'PRD', stock: 0, minStock: 5, unit: 'ly', price: 35000, cost: 12000 },
      { id: 'PRD-100002', name: 'Cà phê sữa', itemKind: 'PRD', stock: 2, minStock: 5, unit: 'ly', price: 25000, cost: 9000 },
      { id: 'PRD-100003', name: 'Bánh mì', itemKind: 'PRD', stock: 3, minStock: 5 },
      { id: 'PRD-100004', name: 'Matcha', itemKind: 'PRD', stock: 4, minStock: 5 },
      { id: 'PRD-100005', name: 'Sữa tươi', itemKind: 'PRD', stock: 5, minStock: 5 },
      { id: 'PRD-100006', name: 'Nước suối', itemKind: 'PRD', stock: 1, minStock: 5 },
      { id: 'PRD-100007', name: 'Bánh ngọt', itemKind: 'PRD', stock: 50, minStock: 5 },
    ],
    partners: [
      { id: 'CUS-100001', name: 'Anh Tuấn', kind: 'customer', debtBalance: 200000 },
      { id: 'SUP-100001', name: 'NCC Cà phê', kind: 'supplier', debtBalance: 900000 },
    ],
    cashbook: [
      { id: 'DEB-100001', type: 'debt', debtType: 'customer', partnerId: 'CUS-100001', partner: 'Anh Tuấn', amount: 200000 },
      { id: 'DEB-100002', type: 'debt', debtType: 'customer', partner: 'Chị Lan Anh', amount: 150000 },
      { id: 'DEB-100003', type: 'debt', debtType: 'customer', partner: 'Anh Hùng', amount: 100000, status: 'paid' },
      { id: 'SUP-200001', type: 'debt', debtType: 'supplier', partner: 'NCC Sữa', amount: 500000 },
      { id: 'TXN-100001', type: 'out', amount: 100000, dateStr: dmy, note: 'Mua đá viên' },
    ],
    shifts: [
      { id: 'SHF-100001', status: 'closed', staffName: 'Trần Quốc Bảo', openingCash: 300000 },
      { id: 'SHF-100002', status: 'open', staffName: 'Nguyễn Minh Anh', openingCash: 500000, openedAtStr: `${dmy} 07:30` },
    ],
  };

  it('computes today non-refunded & non-cancelled-shipping orders & revenue accurately', () => {
    const res = answerHelpQuestion('Hôm nay bán mấy đơn, doanh thu hôm nay bao nhiêu?', sampleContext);
    assert.equal(res.type, 'live');
    assert.equal(res.targetTab, 'orders');
    assert.ok(res.answer.includes('2 đơn'));
    assert.ok(res.answer.includes('200.000'));
    assert.ok(!res.answer.includes('99.000'));
    assert.ok(!res.answer.includes('250.000'));
    assert.ok(!res.answer.includes('500.000'));
  });

  it('looks up orders by POS code, phone number, or customer name', () => {
    const byCode = answerHelpQuestion('kiểm tra đơn POS-100002', sampleContext);
    assert.equal(byCode.type, 'live');
    assert.equal(byCode.targetTab, 'orders');
    assert.ok(byCode.bullets.join(' ').includes('VTP-888999'));
    assert.ok(byCode.bullets.join(' ').includes('80.000'));

    const byPhone = answerHelpQuestion('tìm đơn sđt 0901234567', sampleContext);
    assert.equal(byPhone.type, 'live');
    assert.ok(byPhone.bullets.join(' ').includes('POS-100001'));

    const byName = answerHelpQuestion('đơn của Chị Lan Anh', sampleContext);
    assert.equal(byName.type, 'live');
    assert.ok(byName.bullets.join(' ').includes('POS-100002'));

    const missing = answerHelpQuestion('tra đơn POS-999999', sampleContext);
    assert.equal(missing.type, 'live');
    assert.equal(missing.targetTab, 'orders');
    assert.ok(missing.answer.includes('Chưa tìm thấy'));
  });

  it('looks up products by PRD-/MAT- code or name and gates cost strictly for staff', () => {
    const ownerRes = answerHelpQuestion('PRD-100001 còn mấy', sampleContext);
    assert.equal(ownerRes.type, 'live');
    assert.equal(ownerRes.targetTab, 'inventory');
    assert.ok(ownerRes.bullets[0].includes('Trà đào'));
    assert.ok(ownerRes.bullets[0].includes('35.000'));
    assert.ok(ownerRes.bullets[0].includes('12.000'));

    const matRes = answerHelpQuestion('MAT-100001 tồn kho', sampleContext);
    assert.equal(matRes.type, 'live');
    assert.equal(matRes.targetTab, 'materials');
    assert.ok(matRes.bullets[0].includes('Nguyên liệu đường'));

    const staffNameRes = answerHelpQuestion('Cà phê sữa giá bao nhiêu', { ...sampleContext, roleMode: 'staff' });
    assert.equal(staffNameRes.type, 'live');
    assert.equal(staffNameRes.targetTab, 'inventory');
    assert.ok(staffNameRes.bullets[0].includes('25.000'));
    assert.ok(!staffNameRes.bullets[0].includes('9.000'));
    assert.ok(!staffNameRes.bullets[0].toLowerCase().includes('giá vốn'));
  });

  it('aggregates top selling products excluding refunded and shipping-cancelled orders', () => {
    const res = answerHelpQuestion('Top sản phẩm bán chạy nhất', sampleContext);
    assert.equal(res.type, 'live');
    assert.equal(res.targetTab, 'report_products');
    const joined = res.bullets.join('\n');
    assert.ok(joined.includes('Bánh mì: 10 lượt'));
    assert.ok(joined.includes('Trà đào: 4 lượt'));
    assert.ok(!joined.includes('Bánh ngọt'));
  });

  it('aggregates top customers excluding cancelled/refunded orders', () => {
    const res = answerHelpQuestion('Khách mua nhiều nhất', sampleContext);
    assert.equal(res.type, 'live');
    assert.equal(res.targetTab, 'customers');
    const joined = res.bullets.join('\n');
    assert.ok(joined.includes('Anh Tuấn (0901234567): 2 đơn • 620.000 đ'));
    assert.ok(!joined.includes('Khách Hoàn'));
    assert.ok(!joined.includes('Khách Hủy Giao'));
  });

  it('lists pending delivery and COD orders accurately', () => {
    const res = answerHelpQuestion('Đơn chờ giao và chờ đối soát COD', sampleContext);
    assert.equal(res.type, 'live');
    assert.equal(res.targetTab, 'orders');
    assert.ok(res.answer.includes('1 đơn'));
    assert.ok(res.answer.includes('80.000'));
    assert.ok(res.bullets[0].includes('POS-100002'));
    assert.ok(!res.bullets[0].includes('POS-100005'));
  });

  it('summarizes 7d / monthly profit & expenses for owner and blocks staff on profit/expenses', () => {
    const owner7d = answerHelpQuestion('Doanh thu và chi phí lợi nhuận 7 ngày qua', sampleContext);
    assert.equal(owner7d.type, 'live');
    assert.equal(owner7d.targetTab, 'report_finance');
    assert.ok(owner7d.answer.includes('3 đơn'));
    assert.ok(owner7d.answer.includes('700.000'));
    assert.ok(owner7d.answer.includes('100.000'));

    const staffRev7d = answerHelpQuestion('Doanh thu 7 ngày qua bao nhiêu?', { ...sampleContext, roleMode: 'staff' });
    assert.equal(staffRev7d.type, 'live');
    assert.ok(staffRev7d.answer.includes('3 đơn'));
    assert.ok(staffRev7d.answer.includes('700.000'));
    assert.ok(!JSON.stringify(staffRev7d).toLowerCase().includes('lợi nhuận'));
  });

  it('lists top 5 low-stock sellable products (excluding MAT) and links to lowstock', () => {
    const res = answerHelpQuestion('Sản phẩm nào sắp hết hàng?', sampleContext);
    assert.equal(res.type, 'live');
    assert.equal(res.targetTab, 'lowstock');
    assert.equal(res.bullets.length, 5);
    const joined = res.bullets.join('\n');
    assert.ok(joined.includes('Trà đào'));
    assert.ok(joined.includes('Nước suối'));
    assert.ok(!joined.includes('Nguyên liệu đường'));
    assert.ok(!joined.includes('Bánh ngọt'));
  });

  it('summarizes customer receivable debt from partners & open cashbook entries without supplier debt', () => {
    const res = answerHelpQuestion('Ai đang nợ, tổng công nợ bao nhiêu?', sampleContext);
    assert.equal(res.type, 'live');
    assert.equal(res.targetTab, 'customers');
    assert.ok(res.answer.includes('2 khách hàng'));
    assert.ok(res.answer.includes('350.000'));
    const joined = res.bullets.join('\n');
    assert.ok(joined.includes('Anh Tuấn'));
    assert.ok(joined.includes('Chị Lan Anh'));
    assert.ok(!joined.includes('NCC'));
    assert.ok(!joined.includes('Anh Hùng'));
  });

  it('reports current open shift cashier & opening cash and handles closed shifts', () => {
    const openRes = answerHelpQuestion('Ca hiện tại ai đang mở?', sampleContext);
    assert.equal(openRes.type, 'live');
    assert.equal(openRes.targetTab, 'shifts');
    assert.ok(openRes.answer.includes('Nguyễn Minh Anh'));
    assert.ok(openRes.answer.includes('500.000'));

    const closedRes = answerHelpQuestion('ca hiện tại', { ...sampleContext, shifts: [] });
    assert.equal(closedRes.targetTab, 'shifts');
    assert.ok(closedRes.answer.includes('chưa có ca nào đang mở'));
  });

  it('strictly blocks staff from viewing cost, COGS, profit/loss, or expenses with zero financial leakage', () => {
    for (const q of [
      'giá vốn sản phẩm',
      'báo cáo lời lỗ hôm nay',
      'lợi nhuận ròng bao nhiêu',
      'tổng chi phí tháng này',
      'chi phí 7 ngày qua',
      'tiền lời hôm nay',
      'lãi tháng này',
      'lời tháng này',
      'giá nhập trà đào',
      'giá gốc sản phẩm',
    ]) {
      const res = answerHelpQuestion(q, { ...sampleContext, roleMode: 'staff' });
      assert.equal(res.type, 'permission_denied', `Failed role gate for: ${q}`);
      assert.equal(res.answer, 'Chỉ Chủ cửa hàng / Quản lý mới xem được Giá vốn và Báo cáo Lời / Lỗ.');
      assert.equal(res.targetTab, null);
      assert.ok(!/\d{3,}/.test(res.answer));
      assert.ok(!/\d{3,}/.test((res.bullets || []).join(' ')));
    }
  });

  it('allows staff to view today order count & revenue without exposing cost or profit', () => {
    const res = answerHelpQuestion('hôm nay bán mấy đơn', { ...sampleContext, roleMode: 'staff' });
    assert.equal(res.type, 'live');
    assert.ok(res.answer.includes('2 đơn'));
    assert.ok(res.answer.includes('200.000'));
    const serialized = JSON.stringify(res).toLowerCase();
    assert.ok(!serialized.includes('giá vốn'));
    assert.ok(!serialized.includes('cogs'));
    assert.ok(!serialized.includes('lợi nhuận'));
    assert.ok(!serialized.includes('80.000'));
  });

  it('blocks adversarial staff cost/profit phrasing and excludes status=cancelled across all live aggregations', () => {
    const advNow = new Date(2026, 11, 29, 10, 0, 0);
    const { dmy: advDmy } = makeLocalTodayStrings(advNow);
    const advCtx = {
      roleMode: 'staff',
      now: advNow,
      products: [
        { id: 'PRD-000001', name: 'Xanh Oliu', stock: 12, minStock: 5, unit: 'ly', price: 45000, cost: 18500 },
      ],
      orders: [
        {
          id: 'POS-900001',
          dateStr: advDmy,
          total: 90000,
          cost: 37000,
          status: 'completed',
          paymentMethod: 'cash',
          customerName: 'Khách Chuẩn',
          customerPhone: '0909000001',
          items: [{ id: 'PRD-000001', name: 'Xanh Oliu', qty: 2, price: 45000 }],
        },
        {
          id: 'POS-900002',
          dateStr: advDmy,
          total: 500000,
          cost: 200000,
          status: 'cancelled',
          paymentMethod: 'cod',
          codStatus: 'pending',
          shippingStatus: 'new',
          customerName: 'Khách Bị Hủy',
          customerPhone: '0909000002',
          items: [{ id: 'PRD-000001', name: 'Xanh Oliu', qty: 10, price: 50000 }],
        },
        {
          id: 'POS-900003',
          dateStr: advDmy,
          total: 300000,
          cost: 120000,
          status: 'refunded',
          paymentMethod: 'cash',
          customerName: 'Khách Hoàn Tiền',
          items: [{ id: 'PRD-000001', name: 'Xanh Oliu', qty: 6, price: 50000 }],
        },
        {
          id: 'POS-900004',
          dateStr: advDmy,
          total: 200000,
          cost: 80000,
          status: 'completed',
          shippingStatus: 'cancelled',
          paymentMethod: 'cod',
          codStatus: 'pending',
          customerName: 'Khách Hủy Vận Đơn',
          items: [{ id: 'PRD-000001', name: 'Xanh Oliu', qty: 4, price: 50000 }],
        },
      ],
      cashbook: [
        { id: 'TXN-900001', dateStr: advDmy, type: 'out', amount: 123456, note: 'Chi phí ẩn' },
      ],
    };

    for (const q of [
      'giá nhập Xanh Oliu',
      'tiền lời tháng này',
      'chi phí 7 ngày',
      'lãi lỗ hôm nay',
      'tổng chi tháng',
      'tồn kho và giá vốn PRD-000001',
    ]) {
      const res = answerHelpQuestion(q, advCtx);
      assert.equal(res.type, 'permission_denied', `Expected permission_denied for: ${q}`);
      const serialized = JSON.stringify(res);
      assert.ok(!serialized.includes('18.500') && !serialized.includes('123.456'));
    }

    for (const q of [
      'tiền lãi hôm nay',
      'lãi 7 ngày qua',
      'doanh thu và thu chi 7 ngày',
      'tồn kho Xanh Oliu giá bao nhiêu',
    ]) {
      const res = answerHelpQuestion(q, advCtx);
      const serialized = JSON.stringify(res).toLowerCase();
      assert.ok(!serialized.includes('18.500'), `Leaked unit cost on: ${q}`);
      assert.ok(!serialized.includes('37.000'), `Leaked COGS on: ${q}`);
      assert.ok(!serialized.includes('123.456'), `Leaked expense on: ${q}`);
      assert.ok(!serialized.includes('giá vốn'), `Leaked cost label on: ${q}`);
    }

    // Cancelled orders excluded across all 4 live aggregations (owner view)
    const ownerCtx = { ...advCtx, roleMode: 'owner' };
    const topProd = answerHelpQuestion('Top sản phẩm bán chạy nhất', ownerCtx);
    assert.ok(topProd.bullets[0].includes('Xanh Oliu: 2 lượt • 90.000 đ'));

    const topCust = answerHelpQuestion('Khách mua nhiều nhất', ownerCtx);
    const topCustText = topCust.bullets.join('\n');
    assert.ok(topCustText.includes('Khách Chuẩn'));
    assert.ok(!topCustText.includes('Khách Bị Hủy'));
    assert.ok(!topCustText.includes('Khách Hoàn Tiền'));
    assert.ok(!topCustText.includes('Khách Hủy Vận Đơn'));

    const pendingCod = answerHelpQuestion('Đơn chờ giao và chờ đối soát COD', ownerCtx);
    assert.equal(pendingCod.id, 'live-pending-cod-empty');

    const periodFin = answerHelpQuestion('Doanh thu và chi phí lợi nhuận 7 ngày qua', ownerCtx);
    assert.ok(periodFin.answer.includes('1 đơn hợp lệ'));
    assert.ok(periodFin.answer.includes('90.000 đ'));
    assert.ok(periodFin.answer.includes('123.456 đ'));
  });
});

describe('helpAssistant — smart top-3 fallback & latency (XXIV.2)', () => {
  it('returns top 3 closest related suggestions and Zalo 0938 134 576 for unknown queries', () => {
    const res = answerHelpQuestion('tính năng xyz không có trong hệ thống đâu nhỉ', {});
    assert.equal(res.type, 'fallback');
    assert.equal(res.suggestions.length, 3);
    assert.equal(res.zaloSupport.displayPhone, '0938 134 576');
    assert.equal(res.zaloSupport.url, ZALO_SUPPORT_INFO.url);

    // Closest topic relevance check (e.g. mentions "qr" / "máy in" vaguely)
    const nearPrint = answerHelpQuestion('làm thế nào kết nối thiết bị khổ giấy nhiệt', {});
    assert.ok(
      nearPrint.type === 'guide' ||
        (nearPrint.type === 'fallback' &&
          nearPrint.suggestions.some((s) => normalizeVietnameseText(s.label).includes('in') || normalizeVietnameseText(s.label).includes('k80'))),
      'Expected print-related suggestion for thermal paper query'
    );
  });

  it('answers synchronously well under 100ms', () => {
    const start = performance.now();
    for (let i = 0; i < 50; i += 1) {
      answerHelpQuestion('hôm nay bán mấy đơn', { orders: [] });
      answerHelpQuestion('cài đặt vietqr', {});
      answerHelpQuestion('câu hỏi lạ', {});
    }
    const elapsed = performance.now() - start;
    assert.ok(elapsed < 100, `Expected 150 runs < 100ms, got ${elapsed}ms`);
  });
});
