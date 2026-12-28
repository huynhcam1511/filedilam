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

describe('helpAssistant — Vietnamese synonym navigation dictionary', () => {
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
});

describe('helpAssistant — live data queries & strict role gating', () => {
  const fixedNow = new Date(2026, 11, 28, 14, 30, 0);
  const { dmy, ymd } = makeLocalTodayStrings(fixedNow);

  const sampleContext = {
    roleMode: 'owner',
    now: fixedNow,
    orders: [
      { id: 'POS-100001', dateStr: dmy, total: 120000, cost: 50000, status: 'completed' },
      { id: 'POS-100002', date: ymd, total: 80000, cost: 30000, status: 'completed' },
      { id: 'POS-100003', dateStr: dmy, total: 99000, cost: 40000, status: 'refunded' },
      { id: 'POS-100004', dateStr: '01/01/2026', total: 500000, cost: 200000, status: 'completed' },
    ],
    products: [
      { id: 'MAT-100001', name: 'Nguyên liệu đường', itemKind: 'MAT', isMaterial: true, stock: 1, minStock: 10 },
      { id: 'PRD-100001', name: 'Trà đào', itemKind: 'PRD', stock: 0, minStock: 5 },
      { id: 'PRD-100002', name: 'Cà phê sữa', itemKind: 'PRD', stock: 2, minStock: 5 },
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
    ],
    shifts: [
      { id: 'SHF-100001', status: 'closed', staffName: 'Trần Quốc Bảo', openingCash: 300000 },
      { id: 'SHF-100002', status: 'open', staffName: 'Nguyễn Minh Anh', openingCash: 500000, openedAtStr: `${dmy} 07:30` },
    ],
  };

  it('computes today non-refunded orders & revenue accurately', () => {
    const res = answerHelpQuestion('Hôm nay bán mấy đơn, doanh thu hôm nay bao nhiêu?', sampleContext);
    assert.equal(res.type, 'live');
    assert.equal(res.targetTab, 'orders');
    assert.ok(res.answer.includes('2 đơn'));
    assert.ok(res.answer.includes('200.000'));
    assert.ok(!res.answer.includes('99.000'));
    assert.ok(!res.answer.includes('500.000'));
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

  it('strictly blocks staff from viewing cost, COGS, or profit/loss with zero financial leakage', () => {
    for (const q of ['giá vốn sản phẩm', 'báo cáo lời lỗ hôm nay', 'lợi nhuận ròng bao nhiêu']) {
      const res = answerHelpQuestion(q, { ...sampleContext, roleMode: 'staff' });
      assert.equal(res.type, 'permission_denied');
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
});

describe('helpAssistant — fallback & latency', () => {
  it('returns top 3 related suggestions and Zalo 0938 134 576 for unknown queries', () => {
    const res = answerHelpQuestion('tính năng xyz không có trong hệ thống đâu nhỉ', {});
    assert.equal(res.type, 'fallback');
    assert.equal(res.suggestions.length, 3);
    assert.equal(res.zaloSupport.displayPhone, '0938 134 576');
    assert.equal(res.zaloSupport.url, ZALO_SUPPORT_INFO.url);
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
