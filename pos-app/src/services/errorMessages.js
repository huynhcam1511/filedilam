const DEFAULT_FALLBACK_MESSAGE = 'Đã xảy ra lỗi, vui lòng thử lại.';

const VIETNAMESE_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const TECHNICAL_LEAK_RE =
  /(FirebaseError|\bHTTP_\d{3}\b|\bfirestore\/|\bauth\/|\bERR_[A-Z0-9_]+\b|\b(?:TypeError|ReferenceError|SyntaxError|RangeError|QuotaExceededError)\s*:|\n\s*at\s+|\bat\s+[\w$.<>]+\s*\()/i;

const NETWORK_ERROR_MESSAGE =
  'Mất kết nối mạng hoặc máy chủ đang bận. Vui lòng kiểm tra Wi-Fi/4G và thử lại.';
const TIMEOUT_ERROR_MESSAGE =
  'Kết nối quá lâu. Vui lòng kiểm tra mạng và thử lại.';
const PERMISSION_ERROR_MESSAGE =
  'Bạn chưa có quyền thực hiện thao tác này hoặc phiên đăng nhập đã hết hạn.';
const NOT_FOUND_ERROR_MESSAGE =
  'Không tìm thấy chứng từ trên hệ thống (có thể đã bị xóa hoặc hủy).';
const INVALID_CREDENTIAL_MESSAGE =
  'Số điện thoại, Gmail hoặc mật khẩu chưa chính xác. Vui lòng kiểm tra lại.';

const CODE_MESSAGE_MAP = {
  // Firestore & App domain codes
  'permission-denied': PERMISSION_ERROR_MESSAGE,
  PERMISSION_DENIED: PERMISSION_ERROR_MESSAGE,
  'already-exists': 'Dữ liệu hoặc mã này đã tồn tại trên hệ thống.',
  ALREADY_EXISTS: 'Dữ liệu hoặc mã này đã tồn tại trên hệ thống.',
  'failed-precondition':
    'Dữ liệu chưa sẵn sàng hoặc đã bị thay đổi bởi thiết bị khác. Hãy tải lại trang.',
  FAILED_PRECONDITION:
    'Dữ liệu chưa sẵn sàng hoặc đã bị thay đổi bởi thiết bị khác. Hãy tải lại trang.',
  'not-found': NOT_FOUND_ERROR_MESSAGE,
  NOT_FOUND: NOT_FOUND_ERROR_MESSAGE,
  ORDER_NOT_FOUND: NOT_FOUND_ERROR_MESSAGE,
  STOCK_SLIP_NOT_FOUND: NOT_FOUND_ERROR_MESSAGE,
  ALREADY_CANCELLED: 'Chứng từ này đã được hủy trước đó.',
  ORDER_ALREADY_PUSHED: 'Đơn này đã được đẩy sang đơn vị vận chuyển trước đó.',
  SESSION_PACKAGE_EXHAUSTED:
    'Thẻ liệu trình / gói buổi đã hết lượt hoặc hết hạn. Vui lòng kiểm tra lại hồ sơ khách hàng.',
  LOT_EXPIRED_BLOCKED:
    'Lô hàng đã hết hạn sử dụng — không thể xuất bán. Vui lòng chọn lô khác còn hạn hoặc xuất hủy lô hết hạn.',
  TRANSFER_SAME_BRANCH:
    'Kho xuất và kho nhận đang trùng nhau. Vui lòng chọn 2 chi nhánh hoặc 2 kho khác nhau.',
  CONTRACT_PAYLOAD_TOO_LARGE:
    'Dung lượng ảnh và dữ liệu hợp đồng vượt mức cho phép (700KB). Vui lòng giảm số ảnh hoặc chọn ảnh nhẹ hơn.',
  INSUFFICIENT_BRANCH_STOCK:
    'Tồn kho tại chi nhánh nguồn không đủ để thực hiện điều chuyển.',
  RENTAL_DATE_CONFLICT:
    'Sản phẩm hoặc thiết bị đã có lịch thuê trùng ngày trong khoảng thời gian này.',
  ORDER_PAYLOAD_TOO_LARGE:
    'Dữ liệu đơn hàng quá lớn. Vui lòng giảm bớt ảnh đính kèm rồi thử lại.',
  aborted: 'Thao tác bị xung đột dữ liệu đồng thời. Vui lòng thử lại.',
  ABORTED: 'Thao tác bị xung đột dữ liệu đồng thời. Vui lòng thử lại.',
  'resource-exhausted':
    'Hệ thống đang quá tải yêu cầu. Vui lòng đợi vài giây rồi thử lại.',
  RESOURCE_EXHAUSTED:
    'Hệ thống đang quá tải yêu cầu. Vui lòng đợi vài giây rồi thử lại.',
  unauthenticated: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  UNAUTHENTICATED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  AUTH_REQUIRED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',

  // Network & Timeout codes
  unavailable: NETWORK_ERROR_MESSAGE,
  UNAVAILABLE: NETWORK_ERROR_MESSAGE,
  'network-request-failed': NETWORK_ERROR_MESSAGE,
  'auth/network-request-failed': NETWORK_ERROR_MESSAGE,
  ERR_INTERNET_DISCONNECTED: NETWORK_ERROR_MESSAGE,
  ERR_NETWORK: NETWORK_ERROR_MESSAGE,
  'deadline-exceeded': TIMEOUT_ERROR_MESSAGE,
  DEADLINE_EXCEEDED: TIMEOUT_ERROR_MESSAGE,

  // Quota codes
  QUOTA_EXCEEDED_ORDERS:
    'Đã đạt giới hạn số đơn hàng của gói hiện tại. Vui lòng nâng cấp gói để tiếp tục.',
  QUOTA_EXCEEDED_PRODUCTS:
    'Đã đạt giới hạn số sản phẩm của gói hiện tại. Vui lòng nâng cấp gói để thêm mới.',
  QUOTA_EXCEEDED_STAFF:
    'Đã đạt giới hạn số nhân sự của gói hiện tại. Vui lòng nâng cấp gói để thêm nhân viên.',
  QUOTA_EXCEEDED:
    'Đã đạt giới hạn của gói hiện tại. Vui lòng nâng cấp gói dịch vụ để tiếp tục.',

  // Firebase Auth codes
  'auth/wrong-password': INVALID_CREDENTIAL_MESSAGE,
  'auth/invalid-credential': INVALID_CREDENTIAL_MESSAGE,
  'auth/invalid-login-credentials': INVALID_CREDENTIAL_MESSAGE,
  'auth/user-not-found':
    'Không tìm thấy tài khoản tương ứng. Vui lòng kiểm tra lại SĐT hoặc Gmail.',
  'auth/invalid-email': 'Địa chỉ Gmail không đúng định dạng.',
  'auth/too-many-requests':
    'Bạn đã thao tác quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.',
  'auth/popup-closed-by-user':
    'Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất.',
  'auth/cancelled-popup-request':
    'Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất.',
  'auth/popup-blocked':
    'Trình duyệt đang chặn cửa sổ bật lên (Popup). Vui lòng cho phép mở popup và thử lại.',
  'auth/email-already-in-use':
    'Email này đã được sử dụng cho tài khoản khác.',
  'auth/weak-password':
    'Mật khẩu quá yếu. Vui lòng dùng tối thiểu 6 ký tự.',
  'auth/user-disabled':
    'Tài khoản này đang tạm khóa. Liên hệ hỗ trợ 0938.134.576.',
  'auth/requires-recent-login':
    'Phiên đăng nhập đã cũ. Vui lòng đăng nhập lại để thực hiện thao tác bảo mật này.',
  'auth/user-mismatch':
    'Vui lòng chọn đúng tài khoản Google đang đăng nhập.',
  'auth/provider-already-linked':
    'Tài khoản này đã được liên kết trước đó.',

  // HTTP status codes
  HTTP_401: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
  HTTP_403: 'Bạn chưa có quyền thực hiện thao tác này.',
  HTTP_404: 'Không tìm thấy dữ liệu hoặc dịch vụ yêu cầu.',
  HTTP_409: 'Dữ liệu bị trùng hoặc xung đột với bản ghi hiện có.',
  HTTP_429: 'Bạn thao tác quá nhanh. Vui lòng đợi ít phút rồi thử lại.',
  HTTP_500: 'Máy chủ đang gặp sự cố tạm thời. Vui lòng thử lại sau ít phút.',
  HTTP_502: 'Cổng kết nối máy chủ tạm gián đoạn. Vui lòng thử lại sau ít phút.',
  HTTP_503: 'Dịch vụ tạm thời bận hoặc đang bảo trì. Vui lòng thử lại sau ít phút.',
  HTTP_504: 'Máy chủ phản hồi quá lâu. Vui lòng kiểm tra mạng và thử lại.',
};

function normalizeCandidateCode(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (CODE_MESSAGE_MAP[s]) return s;
  const withoutFirestorePrefix = s.replace(/^firestore\//i, '');
  if (CODE_MESSAGE_MAP[withoutFirestorePrefix]) return withoutFirestorePrefix;
  const lower = withoutFirestorePrefix.toLowerCase();
  if (CODE_MESSAGE_MAP[lower]) return lower;
  const upper = withoutFirestorePrefix.toUpperCase();
  if (CODE_MESSAGE_MAP[upper]) return upper;
  return '';
}

function lookupCodeMessage(candidate) {
  if (!candidate) return '';
  const direct = normalizeCandidateCode(candidate);
  if (direct) return CODE_MESSAGE_MAP[direct];

  const upper = String(candidate).trim().toUpperCase();
  if (upper.startsWith('QUOTA_EXCEEDED')) {
    return CODE_MESSAGE_MAP.QUOTA_EXCEEDED;
  }
  const httpMatch = /\bHTTP_(\d{3})\b/i.exec(upper);
  if (httpMatch) {
    const codeKey = `HTTP_${httpMatch[1]}`;
    if (CODE_MESSAGE_MAP[codeKey]) return CODE_MESSAGE_MAP[codeKey];
    const num = Number(httpMatch[1]);
    if (num >= 500) return CODE_MESSAGE_MAP.HTTP_500;
    if (num === 401 || num === 403 || num === 404 || num === 409 || num === 429) {
      return CODE_MESSAGE_MAP[`HTTP_${num}`];
    }
  }
  return '';
}

function extractCodesFromText(text) {
  const s = String(text || '').trim();
  if (!s) return [];
  const candidates = [s];

  // Extract parenthesized Firebase codes: "FirebaseError: ... (permission-denied)" or "(auth/wrong-password)"
  const parenRegex = /\(([a-zA-Z0-9_/-]+)\)/g;
  let m;
  while ((m = parenRegex.exec(s)) !== null) {
    candidates.push(m[1]);
  }

  // Extract QUOTA_EXCEEDED_* or HTTP_XXX or ERR_* tokens embedded in text
  const tokenRegex = /\b(QUOTA_EXCEEDED[A-Z0-9_]*|HTTP_\d{3}|ERR_[A-Z0-9_]+|ORDER_NOT_FOUND|STOCK_SLIP_NOT_FOUND|ALREADY_CANCELLED|ORDER_ALREADY_PUSHED|SESSION_PACKAGE_EXHAUSTED|LOT_EXPIRED_BLOCKED|TRANSFER_SAME_BRANCH|CONTRACT_PAYLOAD_TOO_LARGE|INSUFFICIENT_BRANCH_STOCK|RENTAL_DATE_CONFLICT|ORDER_PAYLOAD_TOO_LARGE|PERMISSION_DENIED|FAILED_PRECONDITION|ALREADY_EXISTS|AUTH_REQUIRED)\b/gi;
  while ((m = tokenRegex.exec(s)) !== null) {
    candidates.push(m[1]);
  }

  // Extract auth/... or firestore/... codes embedded in text
  const slashCodeRegex = /\b((?:auth|firestore)\/[a-z0-9-]+)\b/gi;
  while ((m = slashCodeRegex.exec(s)) !== null) {
    candidates.push(m[1]);
  }

  return candidates;
}

function matchPatternMessage(text) {
  const s = String(text || '').trim();
  if (!s) return '';

  if (
    /\b(failed to fetch|networkerror|network error|load failed|err_internet_disconnected|network[- ]request[- ]failed|the internet connection appears to be offline)\b/i.test(
      s
    )
  ) {
    return NETWORK_ERROR_MESSAGE;
  }

  if (/\b(deadline[- ]exceeded|etimedout|timed out|timeout|aborterror)\b/i.test(s)) {
    return TIMEOUT_ERROR_MESSAGE;
  }

  if (/\b(quotaexceedederror|ns_error_dom_quota_reached)\b/i.test(s)) {
    return 'Bộ nhớ trình duyệt đã đầy. Hãy xóa bớt dữ liệu tạm rồi thử lại.';
  }

  if (/\bmissing or insufficient permissions\b/i.test(s)) {
    return PERMISSION_ERROR_MESSAGE;
  }

  return '';
}

export function isCleanVietnameseMessage(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  if (!VIETNAMESE_DIACRITIC_RE.test(s)) return false;
  if (TECHNICAL_LEAK_RE.test(s)) return false;
  return true;
}

export function translateAppError(err, fallback = DEFAULT_FALLBACK_MESSAGE) {
  const safeFallback =
    typeof fallback === 'string' && fallback.trim()
      ? fallback.trim()
      : DEFAULT_FALLBACK_MESSAGE;

  if (err == null || err === '') {
    return safeFallback;
  }

  const rawCode =
    typeof err === 'object'
      ? err.code || (typeof err.error === 'string' ? err.error : '')
      : '';
  const rawStatus =
    typeof err === 'object' ? Number(err.status || err.statusCode || 0) : 0;
  const rawMessage =
    typeof err === 'string'
      ? err
      : typeof err === 'object'
      ? String(err.message || err.statusText || err.details || '')
      : String(err);

  // 1. Direct code lookup
  const fromCode = lookupCodeMessage(rawCode);
  if (fromCode) return fromCode;

  // 2. Numeric HTTP status lookup
  if (Number.isFinite(rawStatus) && rawStatus >= 400) {
    const fromStatus = lookupCodeMessage(`HTTP_${Math.floor(rawStatus)}`);
    if (fromStatus) return fromStatus;
  }

  // 3. Embedded codes inside message / string
  const embeddedCandidates = extractCodesFromText(rawMessage);
  for (const cand of embeddedCandidates) {
    const mapped = lookupCodeMessage(cand);
    if (mapped) return mapped;
  }

  // 4. Known English network / timeout / quota / permission patterns
  const fromPattern = matchPatternMessage(rawMessage) || matchPatternMessage(rawCode);
  if (fromPattern) return fromPattern;

  // 5. Preserve clean Vietnamese error messages already written for end users
  if (isCleanVietnameseMessage(rawMessage)) {
    return rawMessage.trim();
  }

  return safeFallback;
}

export function extractTechnicalErrorDetails(err) {
  if (err == null || err === '') {
    return { rawMessage: '', code: '', status: null, stack: '' };
  }

  if (typeof err === 'string') {
    return {
      rawMessage: err.trim().slice(0, 1000),
      code: '',
      status: null,
      stack: '',
    };
  }

  if (typeof err === 'object') {
    const rawCode = String(
      err.code ||
        (typeof err.error === 'string' ? err.error : '') ||
        (err.data && typeof err.data === 'object' && typeof err.data.error === 'string'
          ? err.data.error
          : '') ||
        ''
    ).trim();

    const rawStatusNum = Number(err.status ?? err.statusCode ?? NaN);
    const status =
      Number.isFinite(rawStatusNum) && rawStatusNum >= 100 && rawStatusNum <= 599
        ? Math.floor(rawStatusNum)
        : null;

    const candidateMessages = [
      err.rawMessage,
      err.message,
      err.statusText,
      typeof err.details === 'string' ? err.details : '',
      err.data && typeof err.data === 'object' && typeof err.data.message === 'string'
        ? err.data.message
        : '',
      typeof err.error === 'string' ? err.error : '',
      rawCode,
      status ? `HTTP_${status}` : '',
    ];

    const firstMsg = candidateMessages.find(
      (item) => typeof item === 'string' && item.trim().length > 0
    );

    return {
      rawMessage: String(firstMsg || '').trim().slice(0, 1000),
      code: rawCode.slice(0, 100),
      status,
      stack: typeof err.stack === 'string' ? err.stack : '',
    };
  }

  return {
    rawMessage: String(err).trim().slice(0, 1000),
    code: '',
    status: null,
    stack: '',
  };
}

export default translateAppError;
