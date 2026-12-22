import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getEffectiveLimits,
  canCreateProduct,
  canCreateOrder,
  canUseProAction,
  calculateCartTotals,
  buildVietQrUrl,
  matchesInitials,
} from './quota.js';

describe('quota & POS calculation helpers', () => {
  it('applies Free Beta generous limits when freeBetaMode is true', () => {
    const beta = getEffectiveLimits('free', true);
    assert.equal(beta.maxProducts, 500);
    assert.equal(beta.monthlyOrders, 2000);

    const strictFree = getEffectiveLimits('free', false);
    assert.equal(strictFree.maxProducts, 50);
    assert.equal(strictFree.monthlyOrders, 150);
  });

  it('unlocks unlimited products and orders on starter, plus & pro', () => {
    const starter = getEffectiveLimits('starter', false);
    assert.equal(canCreateProduct(9999, starter), true);
    assert.equal(canCreateOrder(9999, starter), true);
    assert.equal(canUseProAction(19, starter), true);
    assert.equal(canUseProAction(20, starter), false);

    const plus = getEffectiveLimits('plus', false);
    assert.equal(plus.maxStaff, 3);
    assert.equal(canUseProAction(49, plus), true);

    const pro = getEffectiveLimits('pro', false);
    assert.equal(pro.maxBranches, 5);
    assert.equal(canUseProAction(5000, pro), true);
  });

  it('calculates cart totals safely with bounded discount', () => {
    const res = calculateCartTotals(
      [
        { price: 25000, qty: 2 },
        { price: 10000, qty: 1 },
      ],
      5000
    );
    assert.deepEqual(res, { subtotal: 60000, discount: 5000, total: 55000 });

    const capped = calculateCartTotals([{ price: 10000, qty: 1 }], 50000);
    assert.equal(capped.total, 0);
  });

  it('builds valid VietQR image URL', () => {
    const url = buildVietQrUrl({
      bankBin: '970422',
      accountNo: '0123456789',
      accountName: 'NGUYEN VAN A',
      amount: 55000,
      addInfo: 'POS-123456',
    });
    assert.ok(url.includes('https://img.vietqr.io/image/970422-0123456789-compact2.png'));
    assert.ok(url.includes('amount=55000'));
  });

  it('supports percent discount, surcharge, and Vietnamese initials matching', () => {
    const res = calculateCartTotals([{ price: 50000, qty: 2 }], 10, {
      discountType: 'percent',
      surcharge: 15000,
    });
    assert.deepEqual(res, { subtotal: 100000, discount: 10000, surcharge: 15000, total: 105000 });
    assert.equal(matchesInitials('Cà phê Sữa Đá (Ly L)', 'cpsd'), true);
    assert.equal(matchesInitials('Cà phê Sữa Đá (Ly L)', 'cfsd'), true);
    assert.equal(matchesInitials('Trà Đào Cam Sả', 'tdcs'), true);
    assert.equal(matchesInitials('Trà Đào Cam Sả', 'xyz'), false);
  });
});
