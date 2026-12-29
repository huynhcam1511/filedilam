import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isCleanVietnameseMessage, translateAppError } from './errorMessages.js';

function assertNoTechnicalLeak(msg) {
  assert.equal(typeof msg, 'string');
  assert.ok(msg.trim().length > 0);
  assert.ok(!/FirebaseError/i.test(msg), `Leaked FirebaseError in: ${msg}`);
  assert.ok(!/\bHTTP_\d{3}\b/i.test(msg), `Leaked HTTP_XXX in: ${msg}`);
  assert.ok(!/\bat\s+[\w$.<>]+\s*\(/.test(msg), `Leaked stack frame in: ${msg}`);
  assert.ok(!/\b(?:permission-denied|auth\/[a-z-]+|QUOTA_EXCEEDED)\b/i.test(msg), `Leaked raw code in: ${msg}`);
}

describe('errorMessages — translateAppError', () => {
  it('returns fallback for null, undefined, or empty values', () => {
    assert.equal(translateAppError(null), 'Đã xảy ra lỗi, vui lòng thử lại.');
    assert.equal(translateAppError(undefined), 'Đã xảy ra lỗi, vui lòng thử lại.');
    assert.equal(translateAppError(''), 'Đã xảy ra lỗi, vui lòng thử lại.');
    assert.equal(translateAppError('', 'Lỗi tùy chỉnh.'), 'Lỗi tùy chỉnh.');
  });

  it('translates Firestore & domain error codes across strings, Error objects, and FirebaseError wrappers', () => {
    const cases = [
      { code: 'permission-denied' },
      'PERMISSION_DENIED',
      new Error('FirebaseError: Missing or insufficient permissions. (permission-denied)'),
      new Error('Missing or insufficient permissions.'),
      { code: 'firestore/already-exists' },
      'failed-precondition',
      'not-found',
      new Error('ORDER_NOT_FOUND'),
      new Error('STOCK_SLIP_NOT_FOUND'),
      'ALREADY_CANCELLED',
      'ORDER_ALREADY_PUSHED',
      { code: 'aborted' },
      { code: 'resource-exhausted' },
      { code: 'unauthenticated' },
    ];

    for (const input of cases) {
      const out = translateAppError(input);
      assertNoTechnicalLeak(out);
      assert.ok(isCleanVietnameseMessage(out), `Expected Vietnamese translation for ${JSON.stringify(input)}, got: ${out}`);
    }

    assert.match(translateAppError({ code: 'permission-denied' }), /quyền|hết hạn/i);
    assert.match(translateAppError('ORDER_NOT_FOUND'), /Không tìm thấy chứng từ/i);
    assert.match(translateAppError('ALREADY_CANCELLED'), /đã được hủy trước đó/i);
    assert.match(translateAppError('ORDER_ALREADY_PUSHED'), /đẩy sang đơn vị vận chuyển/i);

    const sessionErrMsg = translateAppError(new Error('SESSION_PACKAGE_EXHAUSTED'));
    assertNoTechnicalLeak(sessionErrMsg);
    assert.ok(isCleanVietnameseMessage(sessionErrMsg));
    assert.match(sessionErrMsg, /hết lượt|hết hạn/i);
    assert.equal(translateAppError({ code: 'SESSION_PACKAGE_EXHAUSTED' }), sessionErrMsg);
  });

  it('translates network and timeout errors cleanly', () => {
    const networkInputs = [
      new TypeError('Failed to fetch'),
      'NetworkError when attempting to fetch resource.',
      { code: 'unavailable' },
      { code: 'network-request-failed' },
      { code: 'auth/network-request-failed' },
      'net::ERR_INTERNET_DISCONNECTED',
      { code: 'deadline-exceeded' },
    ];

    for (const input of networkInputs) {
      const out = translateAppError(input);
      assertNoTechnicalLeak(out);
      assert.match(out, /kết nối|mạng|quá lâu/i);
    }
  });

  it('translates quota errors specifically for orders, products, staff, and generic quota', () => {
    const ordersMsg = translateAppError(new Error('QUOTA_EXCEEDED_ORDERS'));
    const productsMsg = translateAppError('QUOTA_EXCEEDED_PRODUCTS');
    const staffMsg = translateAppError({ error: 'QUOTA_EXCEEDED_STAFF' });
    const genericMsg = translateAppError('QUOTA_EXCEEDED_BRANCHES');

    for (const msg of [ordersMsg, productsMsg, staffMsg, genericMsg]) {
      assertNoTechnicalLeak(msg);
      assert.match(msg, /giới hạn|nâng cấp gói/i);
    }
    assert.match(ordersMsg, /đơn hàng/i);
    assert.match(productsMsg, /sản phẩm/i);
    assert.match(staffMsg, /nhân sự/i);
  });

  it('translates Firebase Auth codes to plain Vietnamese', () => {
    const authCodes = [
      'auth/wrong-password',
      'auth/invalid-credential',
      'auth/user-not-found',
      'auth/too-many-requests',
      'auth/popup-closed-by-user',
      'auth/popup-blocked',
      'auth/email-already-in-use',
      'auth/weak-password',
      'auth/requires-recent-login',
    ];

    for (const code of authCodes) {
      const out = translateAppError({ code, message: `Firebase: Error (${code}).` });
      assertNoTechnicalLeak(out);
      assert.ok(isCleanVietnameseMessage(out), `Expected Vietnamese for ${code}, got: ${out}`);
    }
  });

  it('translates HTTP_4xx / HTTP_5xx strings and numeric status codes without leaking HTTP_XXX', () => {
    const statuses = [401, 403, 404, 409, 429, 500, 502, 503, 504];
    for (const status of statuses) {
      const fromString = translateAppError(`HTTP_${status}`);
      const fromErr = translateAppError(new Error(`Server error: HTTP_${status}`));
      const fromObj = translateAppError({ status });

      for (const out of [fromString, fromErr, fromObj]) {
        assertNoTechnicalLeak(out);
        assert.ok(isCleanVietnameseMessage(out), `Expected Vietnamese for HTTP_${status}, got: ${out}`);
      }
    }
  });

  it('preserves clean Vietnamese messages and blocks raw English stack traces', () => {
    const clean = 'Không thể xóa sản phẩm đang có trong hóa đơn.';
    assert.equal(translateAppError(new Error(clean)), clean);
    assert.equal(translateAppError({ message: `  ${clean}  ` }), clean);

    const rawEnglish = new Error('Unexpected null pointer at processOrder (PosPage.jsx:1631:12)\n  at handleCheckout (PosPage.jsx:1700:5)');
    const out = translateAppError(rawEnglish);
    assertNoTechnicalLeak(out);
    assert.equal(out, 'Đã xảy ra lỗi, vui lòng thử lại.');

    const mixedLeak = 'Lỗi máy chủ HTTP_502';
    const mixedOut = translateAppError(mixedLeak);
    assertNoTechnicalLeak(mixedOut);
    assert.notEqual(mixedOut, mixedLeak);
  });
});
