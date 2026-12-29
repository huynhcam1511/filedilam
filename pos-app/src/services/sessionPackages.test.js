import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveProductSessionCount,
  computeSessionExpiryIso,
  isSessionPackageExpired,
  isSessionPackageUsable,
  formatSessionProgressLabel,
  applySessionCheckoutToPackages,
} from './sessionPackages.js';

describe('sessionPackages — pure helpers & checkout reducer', () => {
  it('resolves session count from explicit metadata or package name/category fallback', () => {
    assert.equal(resolveProductSessionCount({ name: 'Liệu trình da', sessionCount: 10 }), 10);
    assert.equal(resolveProductSessionCount({ name: 'Gói tập PT', packageSessions: 12 }), 12);
    assert.equal(resolveProductSessionCount({ name: 'Dịch vụ lẻ', sessionCount: 1 }), 0);
    assert.equal(resolveProductSessionCount({ name: 'Liệu trình 5 buổi trẻ hóa', category: 'Dịch vụ' }), 5);
    assert.equal(resolveProductSessionCount({ name: 'Khóa Tiếng Anh 24 buổi', category: 'Khóa học' }), 24);
    assert.equal(resolveProductSessionCount({ name: 'Combo 8 buổi massage', category: 'Spa' }), 8);
    assert.equal(resolveProductSessionCount({ name: 'Nước suối 10 buổi', category: 'Đồ uống' }), 0);
    assert.equal(resolveProductSessionCount({ name: 'Liệu trình 1 buổi test', category: 'Liệu trình' }), 0);
    assert.equal(resolveProductSessionCount({ name: 'Gói 300 buổi', category: 'Gói' }), 0);
    assert.equal(resolveProductSessionCount({ name: 'Serum B5', sessionCount: 10, isMaterial: true }), 0);
    assert.equal(resolveProductSessionCount(null), 0);
  });

  it('computes expiry ISO dates safely and evaluates expiry/usability/progress labels', () => {
    assert.equal(computeSessionExpiryIso('2026-12-29', 0), '');
    assert.equal(computeSessionExpiryIso('2026-12-29', -5), '');
    assert.equal(computeSessionExpiryIso('2026-12-29', 180), '2027-06-27');
    assert.equal(computeSessionExpiryIso('2026-02-31', 30), '');

    const activePkg = {
      id: 'PKG-100001',
      packageName: 'Liệu trình 10 buổi Chăm sóc da',
      totalSessions: 10,
      usedSessions: 3,
      expiryDate: '2027-06-27',
      status: 'active',
    };
    assert.equal(isSessionPackageExpired(activePkg, '2026-12-29'), false);
    assert.equal(isSessionPackageExpired(activePkg, '2027-06-27'), false);
    assert.equal(isSessionPackageExpired(activePkg, '2027-06-28'), true);

    assert.equal(isSessionPackageUsable(activePkg, '2026-12-29'), true);
    assert.equal(isSessionPackageUsable(activePkg, '2027-06-28'), false);
    assert.equal(isSessionPackageUsable({ ...activePkg, usedSessions: 10 }, '2026-12-29'), false);
    assert.equal(isSessionPackageUsable({ ...activePkg, status: 'cancelled' }, '2026-12-29'), false);
    assert.equal(isSessionPackageUsable({ ...activePkg, status: 'expired' }, '2026-12-29'), false);

    assert.equal(
      formatSessionProgressLabel(activePkg, '2026-12-29'),
      'Đã dùng 3/10 buổi • Còn 7 buổi'
    );
    assert.equal(
      formatSessionProgressLabel(activePkg, '2027-06-28'),
      'Đã dùng 3/10 buổi • Còn 7 buổi • Hết hạn'
    );
    assert.equal(
      formatSessionProgressLabel({ ...activePkg, status: 'cancelled' }, '2026-12-29'),
      'Đã dùng 3/10 buổi • Còn 7 buổi • Đã hủy'
    );
  });

  it('grants new packages on purchase and redeems 0đ sessions atomically with completed transition', () => {
    const productsMap = {
      'PRD-211011': {
        id: 'PRD-211011',
        name: 'Liệu Trình 5 Buổi Trẻ Hóa Da',
        sessionCount: 5,
        sessionValidityDays: 90,
      },
    };

    const granted = applySessionCheckoutToPackages([], {
      cartItems: [{ id: 'PRD-211011', name: 'Liệu Trình 5 Buổi Trẻ Hóa Da', price: 1950000, qty: 2 }],
      orderId: 'POS-100001',
      productsMap,
      todayIso: '2026-12-29',
    });

    assert.equal(granted.nextPackages.length, 1);
    assert.match(granted.nextPackages[0].id, /^PKG-\d{6}$/);
    assert.equal(granted.nextPackages[0].totalSessions, 10);
    assert.equal(granted.nextPackages[0].usedSessions, 0);
    assert.equal(granted.nextPackages[0].purchasedAt, '2026-12-29');
    assert.equal(granted.nextPackages[0].purchasedDateStr, '29/12/2026');
    assert.equal(granted.nextPackages[0].expiryDate, '2027-03-29');
    assert.equal(granted.nextPackages[0].status, 'active');
    assert.deepEqual(granted.events, [
      {
        action: 'grant',
        packageId: granted.nextPackages[0].id,
        packageName: 'Liệu Trình 5 Buổi Trẻ Hóa Da',
        totalSessions: 10,
        usedSessions: 0,
        remainingSessions: 10,
        expiryDate: '2027-03-29',
      },
    ]);

    // Redeem 9 sessions then final 10th session -> status becomes completed
    const pkgId = granted.nextPackages[0].id;
    const after9 = applySessionCheckoutToPackages(granted.nextPackages, {
      cartItems: [{ id: 'PRD-211011', price: 0, qty: 9, isSessionRedeem: true, sessionPackageId: pkgId }],
      orderId: 'POS-100002',
      todayIso: '2027-01-10',
      strictRedeem: true,
    });
    assert.equal(after9.nextPackages[0].usedSessions, 9);
    assert.equal(after9.nextPackages[0].status, 'active');
    assert.equal(after9.events[0].action, 'redeem');
    assert.equal(after9.events[0].remainingSessions, 1);

    const after10 = applySessionCheckoutToPackages(after9.nextPackages, {
      cartItems: [{ id: 'PRD-211011', price: 0, qty: 1, isSessionRedeem: true, sessionPackageId: pkgId }],
      orderId: 'POS-100003',
      todayIso: '2027-01-15',
      strictRedeem: true,
    });
    assert.equal(after10.nextPackages[0].usedSessions, 10);
    assert.equal(after10.nextPackages[0].status, 'completed');
    assert.equal(after10.events[0].remainingSessions, 0);
  });

  it('throws SESSION_PACKAGE_EXHAUSTED in strictRedeem mode for missing, cancelled, expired, or over-redeemed packages', () => {
    const basePkg = {
      id: 'PKG-910001',
      productId: 'PRD-1',
      packageName: 'Thẻ 5 buổi',
      totalSessions: 5,
      usedSessions: 4,
      expiryDate: '2027-01-31',
      status: 'active',
    };

    // Missing package
    assert.throws(
      () =>
        applySessionCheckoutToPackages([], {
          cartItems: [{ id: 'PRD-1', price: 0, qty: 1, isSessionRedeem: true, sessionPackageId: 'PKG-MISSING' }],
          todayIso: '2026-12-29',
          strictRedeem: true,
        }),
      /SESSION_PACKAGE_EXHAUSTED/
    );

    // Insufficient remaining (4 used of 5, trying to redeem 2)
    assert.throws(
      () =>
        applySessionCheckoutToPackages([basePkg], {
          cartItems: [{ id: 'PRD-1', price: 0, qty: 2, isSessionRedeem: true, sessionPackageId: 'PKG-910001' }],
          todayIso: '2026-12-29',
          strictRedeem: true,
        }),
      /SESSION_PACKAGE_EXHAUSTED/
    );

    // Cancelled package
    assert.throws(
      () =>
        applySessionCheckoutToPackages([{ ...basePkg, status: 'cancelled' }], {
          cartItems: [{ id: 'PRD-1', price: 0, qty: 1, isSessionRedeem: true, sessionPackageId: 'PKG-910001' }],
          todayIso: '2026-12-29',
          strictRedeem: true,
        }),
      /SESSION_PACKAGE_EXHAUSTED/
    );

    // Expired package
    assert.throws(
      () =>
        applySessionCheckoutToPackages([basePkg], {
          cartItems: [{ id: 'PRD-1', price: 0, qty: 1, isSessionRedeem: true, sessionPackageId: 'PKG-910001' }],
          todayIso: '2027-02-01',
          strictRedeem: true,
        }),
      /SESSION_PACKAGE_EXHAUSTED/
    );

    // Caps packages list at 30 while preserving active ones
    const manyInactive = Array.from({ length: 30 }, (_, i) => ({
      id: `PKG-0000${String(i + 1).padStart(2, '0')}`,
      totalSessions: 5,
      usedSessions: 5,
      status: 'completed',
    }));
    const capped = applySessionCheckoutToPackages(manyInactive, {
      cartItems: [{ id: 'PRD-NEW', name: 'Gói mới 5 buổi', sessionCount: 5, qty: 1 }],
      todayIso: '2026-12-29',
      validityDaysByProduct: { 'PRD-NEW': 60 },
    });
    assert.equal(capped.nextPackages.length, 30);
    assert.equal(capped.nextPackages[0].status, 'active');
    assert.equal(capped.nextPackages[0].expiryDate, '2027-02-27');
  });
});
