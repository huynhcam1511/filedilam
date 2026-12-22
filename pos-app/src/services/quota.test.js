import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getEffectiveLimits,
  canCreateProduct,
  canCreateOrder,
  canUseProAction,
  calculateCartTotals,
  buildVietQrUrl,
} from './quota.js';

describe('quota & POS calculation helpers', () => {
  it('applies Free Beta generous limits when freeBetaMode is true', () => {
    const beta = getEffectiveLimits('free', true);
    assert.equal(beta.maxProducts, 500);
    assert.equal(beta.monthlyOrders, 2000);

    const strictFree = getEffectiveLimits('free', false);
    assert.equal(strictFree.maxProducts, 100);
    assert.equal(strictFree.monthlyOrders, 300);
  });

  it('unlocks unlimited products and orders on starter & pro', () => {
    const starter = getEffectiveLimits('starter', false);
    assert.equal(canCreateProduct(9999, starter), true);
    assert.equal(canCreateOrder(9999, starter), true);
    assert.equal(canUseProAction(19, starter), true);
    assert.equal(canUseProAction(20, starter), false);

    const pro = getEffectiveLimits('pro', false);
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
});
