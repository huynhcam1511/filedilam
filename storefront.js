function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function trackTikTokEvent(eventName, payload, dedupKey) {
  try {
    if (dedupKey && sessionStorage.getItem(dedupKey)) return;
    if (typeof window.ttq === "object" && typeof window.ttq.track === "function") {
      window.ttq.track(eventName, payload || {});
      if (dedupKey) sessionStorage.setItem(dedupKey, "1");
    }
  } catch (e) {}
}

async function identifyTikTokCustomer(email, phone, externalId) {
  try {
    if (typeof window.ttq !== "object" || typeof window.ttq.identify !== "function") return;
    if (!window.crypto || !window.crypto.subtle) return;
    async function sha256(str) {
      var buf = new TextEncoder().encode(String(str).trim().toLowerCase());
      var hash = await window.crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(hash)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    }
    var payload = {};
    if (email) payload.email = await sha256(email);
    if (phone) {
      var digits = String(phone).replace(/\D+/g, "");
      if (digits.startsWith("0")) digits = "84" + digits.slice(1);
      if (digits) payload.phone_number = await sha256("+" + digits);
    }
    if (externalId) payload.external_id = await sha256(externalId);
    if (Object.keys(payload).length) window.ttq.identify(payload);
  } catch (e) {}
}


  function formatProductRichContent(content, fallbackHighlights) {
  if (!content && (!fallbackHighlights || !fallbackHighlights.length)) return '';
  var raw = content || (fallbackHighlights || []).map(function(h) { return '- ' + h; }).join('\n');

  // Nếu content đã là định dạng HTML từ bộ soạn thảo trực quan Admin (có chứa thẻ <p>, <h3>, <ul>, <li>...)
  if (/<[a-z][\s\S]*>/i.test(raw)) {
    // Nếu HTML bị bọc nhầm một thẻ <ul> ngoài cùng bao quanh các tiêu đề và đoạn văn (do copy-paste hoặc execCommand)
    var cleanedHtml = raw;
    if (cleanedHtml.indexOf('<ul><li><p>') === 0 && cleanedHtml.lastIndexOf('</li></ul>') === cleanedHtml.length - 10) {
      cleanedHtml = cleanedHtml.substring(8, cleanedHtml.length - 10);
    }
    return '<div class="product-features-rich-wrapper formatted-html-content">' + cleanedHtml + '</div>';
  }

  // Trường hợp dữ liệu dạng Markdown hoặc text gạch đầu dòng truyền thống
  var lines = raw.split('\n');
  var html = '';
  var inList = false;

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line) {
      if (inList) { html += '</ul>'; inList = false; }
      continue;
    }

    // Heading 1 (# Title)
    if (line.indexOf('# ') === 0) {
      if (inList) { html += '</ul>'; inList = false; }
      var h1Text = line.replace(/^#\s*/, '');
      html += '<h2 class="product-rich-h1">' + escapeHtml(h1Text) + '</h2>';
    }
    // Heading 2 (## Subheading)
    else if (line.indexOf('## ') === 0) {
      if (inList) { html += '</ul>'; inList = false; }
      var h2Text = line.replace(/^##\s*/, '');
      html += '<h3 class="product-rich-h2">' + escapeHtml(h2Text) + '</h3>';
    }
    // Heading 3 (### Module heading)
    else if (line.indexOf('###') === 0) {
      if (inList) { html += '</ul>'; inList = false; }
      var title = line.replace(/^###\s*/, '');
      html += '<div class="product-module-header">' +
                '<h4 class="product-module-title">' + escapeHtml(title) + '</h4>' +
              '</div>';
    }
    // Bullet item (- or *)
    else if (line.indexOf('- ') === 0 || line.indexOf('* ') === 0) {
      if (!inList) { html += '<ul class="product-module-list">'; inList = true; }
      var bulletText = line.replace(/^[-*]\s*/, '');
      bulletText = escapeHtml(bulletText)
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>');
      html += '<li class="product-module-item"><span class="module-check"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg></span><span>' + bulletText + '</span></li>';
    }
    // Numbered step (1. Step)
    else if (/^\d+\.\s/.test(line)) {
      if (inList) { html += '</ul>'; inList = false; }
      var numText = escapeHtml(line)
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>');
      html += '<p class="product-module-step">' + numText + '</p>';
    }
    // Regular paragraph
    else {
      if (inList) { html += '</ul>'; inList = false; }
      var normalText = escapeHtml(line)
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>');
      html += '<p class="product-module-p">' + normalText + '</p>';
    }
  }
  if (inList) { html += '</ul>'; }
  return '<div class="product-features-rich-wrapper">' + html + '</div>';
}

(function () {
  var data = window.StorefrontData;
  if (!data) {
    return;
  }

  var state = {
    activeCategoryId: "all",
    activePriceId: "all",
    searchTerm: "",
    cart: loadCart(),
    selectedProductId: null,
    checkoutTransferCode: "",
    user: null,
    profile: null,
    pendingCheckout: false,
    selectedPackage: "standard",
    appliedCoupon: null,
    appliedCoupons: [],
    discountAmount: 0,
  };

  var cachedActiveCoupons = (function() {
    try {
      var raw = localStorage.getItem("filedilam_cached_coupons_v2");
      var parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  })();

  var folderGrid = document.getElementById("folderGrid");
  var priceGrid = document.getElementById("priceGrid");
  var categorySelect = document.getElementById("categorySelect");
  var priceSelect = document.getElementById("priceSelect");
  var productGrid = document.getElementById("productGrid");
  var coverWindowContent = document.getElementById("coverWindowContent");
  var catalogTitle = document.getElementById("catalogTitle");
  var catalogDescription = document.getElementById("catalogDescription");
  var searchInput = document.getElementById("searchInput");
  var searchClearBtn = document.getElementById("searchClearBtn");
  var topbarSearchToggle = document.getElementById("topbarSearchToggle");
  var topbarSearchBack = document.getElementById("topbarSearchBack");
  var masterSearchStatus = document.getElementById("masterSearchStatus");
  var topNavEl = document.querySelector(".top-nav");
  var cartDrawer = document.getElementById("cartDrawer");
  var cartItems = document.getElementById("cartItems");
  var cartTotal = document.getElementById("cartTotal");
  var cartCount = document.getElementById("cartCount");
  var cartFab = document.getElementById("cartFab");
  var openCartButton = document.getElementById("openCartNav");
  var openMobileMenuBtn = document.getElementById("openMobileMenu");
  var closeMobileMenuBtn = document.getElementById("closeMobileMenu");
  var mobileNavDrawer = document.getElementById("mobileNavDrawer");
  var checkoutModal = document.getElementById("checkoutModal");
  var checkoutFooterMount = document.getElementById("checkoutFooterMount");
  var detailModal = document.getElementById("detailModal");
  var detailTitle = document.getElementById("detailTitle");
  var detailBody = document.getElementById("detailBody");
  var detailFooter = document.getElementById("detailFooter");
  var checkoutItems = document.getElementById("checkoutItems");
  var checkoutTotal = document.getElementById("checkoutTotal");
  var bankName = document.getElementById("bankName");
  var bankOwner = document.getElementById("bankOwner");
  var bankNumber = document.getElementById("bankNumber");
  var bankTransferNote = document.getElementById("bankTransferNote");
  var qrBox = document.getElementById("qrBox");
  var saveQrBtn = document.getElementById("saveQrBtn");
  var openBankBtn = document.getElementById("openBankBtn");
  var copyBankNumberBtn = document.getElementById("copyBankNumberBtn");
  var copyTransferNoteBtn = document.getElementById("copyTransferNoteBtn");
  var bankPickerModal = document.getElementById("bankPickerModal");
  var closeBankPicker = document.getElementById("closeBankPicker");
  var bankGrid = document.getElementById("bankGrid");
  var bankSearchInput = document.getElementById("bankSearchInput");
  var currentQrImageUrl = "";
  var toast = document.getElementById("toast");
  var registerButton = document.getElementById("registerButton");
  var loginButton = document.getElementById("loginButton");
  var userProfile = document.getElementById("userProfile");
  var userMenuBtn = document.getElementById("userMenuBtn");
  var userDropdownPanel = document.getElementById("userDropdownPanel");
  var userDropdownEmail = document.getElementById("userDropdownEmail");
  var userNameDisplay = document.getElementById("userNameDisplay");
  var logoutButton = document.getElementById("logoutButton");
  var purchasesDrawer = document.getElementById("purchasesDrawer");
  var myPurchasesBtn = document.getElementById("myPurchasesBtn");
  var closePurchases = document.getElementById("closePurchases");
  var purchasesItems = document.getElementById("purchasesItems");

  // ==========================================
  // HỆ THỐNG LINK DIRECT SẢN PHẨM (R1, R2, R3)
  // ==========================================
  var initialPageHash = window.location.hash || "";
  var initialProductDirectParam = parseProductDirectHash(initialPageHash);
  function slugifyVietnamese(str) {
    if (!str) return '';
    return String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function parseProductDirectHash(hash) {
    if (!hash) return null;
    var raw = String(hash);
    var hashIdx = raw.indexOf('#');
    var cleanHash = hashIdx !== -1 ? raw.slice(hashIdx + 1) : raw;
    cleanHash = cleanHash.replace(/^\/+/, '');
    var match = cleanHash.match(/(?:^|[&?])(?:san-pham|p)[=/]([^&?#]+)/i);
    if (match && match[1]) {
      var val = match[1];
      try {
        val = decodeURIComponent(val.replace(/\+/g, ' '));
      } catch (e) {
        val = val.replace(/\+/g, ' ');
      }
      return val.trim().replace(/\/+$/, '') || null;
    }
    return null;
  }

  function findProductByIdOrSlug(products, param) {
    if (!Array.isArray(products) || !param) return null;
    var term = String(param).trim().replace(/\/+$/, '');
    if (!term) return null;

    // 1. Đối soát theo product.id (chính xác hoặc không phân biệt hoa thường)
    var byId = products.find(function(p) {
      return p && p.id && String(p.id).trim() === term;
    });
    if (byId) return byId;

    var byIdCi = products.find(function(p) {
      return p && p.id && String(p.id).trim().toLowerCase() === term.toLowerCase();
    });
    if (byIdCi) return byIdCi;

    // 2. Đối soát theo slug tiếng Việt không dấu chuẩn hóa
    var targetSlug = slugifyVietnamese(term);
    if (!targetSlug) return null;

    var byExplicitSlug = products.find(function(p) {
      if (!p || !p.slug) return false;
      var s = String(p.slug).trim();
      return s === term || slugifyVietnamese(s) === targetSlug;
    });
    if (byExplicitSlug) return byExplicitSlug;

    var byNameSlug = products.find(function(p) {
      if (!p || !p.name) return false;
      return slugifyVietnamese(p.name) === targetSlug;
    });
    if (byNameSlug) return byNameSlug;

    return null;
  }

  function getProductDirectParam(product) {
    if (!product) return '';
    if (product.slug && String(product.slug).trim()) {
      var s = String(product.slug).trim();
      return slugifyVietnamese(s) || s;
    }
    return String(product.id || '').trim();
  }

  function getStorefrontProductDirectLink(product) {
    if (!product) return '';
    var param = getProductDirectParam(product);
    var base = window.location.origin;
    if (!base || base === 'null' || !window.location.protocol.startsWith('http')) {
      base = 'https://filedilam.vn';
    }
    var path = window.location.pathname || '/';
    if (path.endsWith('.html') || path === '/faq' || path === '/custom' || path === '/chinh-sach' || path === '/admin') {
      path = path.substring(0, path.lastIndexOf('/') + 1);
    }
    if (!path.endsWith('/')) {
      path += '/';
    }
    return base + path + '#san-pham=' + encodeURIComponent(param);
  }

  function copyDirectLinkTextToClipboard(text, onSuccess, onError) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function() {
        if (typeof onSuccess === 'function') onSuccess();
      }).catch(function() {
        fallbackCopyDirectLinkText(text, onSuccess, onError);
      });
    } else {
      fallbackCopyDirectLinkText(text, onSuccess, onError);
    }
  }

  function fallbackCopyDirectLinkText(text, onSuccess, onError) {
    try {
      var textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.setAttribute('readonly', '');
      textArea.style.position = "fixed";
      textArea.style.top = "0";
      textArea.style.left = "0";
      textArea.style.width = "2em";
      textArea.style.height = "2em";
      textArea.style.padding = "0";
      textArea.style.border = "none";
      textArea.style.outline = "none";
      textArea.style.boxShadow = "none";
      textArea.style.background = "transparent";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      if (typeof textArea.setSelectionRange === 'function') {
        textArea.setSelectionRange(0, 99999);
      }
      var successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      if (successful) {
        if (typeof onSuccess === 'function') onSuccess();
      } else {
        if (typeof onError === 'function') onError();
      }
    } catch (err) {
      if (typeof onError === 'function') onError(err);
    }
  }

  var lastStorefrontCopyTime = 0;
  function copyStorefrontProductLink(product) {
    if (!product) return;
    var now = Date.now();
    if (now - lastStorefrontCopyTime < 300) return;
    lastStorefrontCopyTime = now;
    var directUrl = getStorefrontProductDirectLink(product);
    copyDirectLinkTextToClipboard(directUrl, function() {
      showToast("Đã sao chép link sản phẩm: " + product.name);
    }, function() {
      showToast("Không thể sao chép link. Vui lòng thử lại!");
    });
  }

  window.copyStorefrontProductLink = function(prod) {
    var p = prod || (typeof getProductById === 'function' ? getProductById(state.selectedProductId) : null);
    if (p) copyStorefrontProductLink(p);
  };

  function clearProductHashFromUrl() {
    initialProductDirectParam = null;
    var hash = window.location.hash || '';
    if (parseProductDirectHash(hash)) {
      var cleanUrl = window.location.pathname + window.location.search;
      if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, document.title, cleanUrl);
      } else {
        window.location.hash = '';
      }
    }
  }

  var hasAutoOpenedDirectProduct = false;
  var isHandlingDirectHash = false;
  var lastDirectProductSignature = "";

  function checkAndHandleDirectProductHash() {
    if (isHandlingDirectHash) return;
    var currentParam = parseProductDirectHash(window.location.hash);
    var param = currentParam || initialProductDirectParam;
    if (!param || !data || !data.products || !data.products.length) return;

    var product = findProductByIdOrSlug(data.products, param);
    if (product) {
      hasAutoOpenedDirectProduct = true;
      initialProductDirectParam = null;
      var productSignature = JSON.stringify([
        product.id,
        product.name,
        product.price,
        product.previewImageUrl,
        product.gallery,
        product.images
      ]);
      var isCurrentlyOpen = detailModal && detailModal.classList.contains("is-open") && state.selectedProductId === product.id;
      if (!isCurrentlyOpen || (hasFreshFirestoreProducts && lastDirectProductSignature !== productSignature)) {
        lastDirectProductSignature = productSignature;
        isHandlingDirectHash = true;
        try {
          openDetail(product.id);
        } finally {
          isHandlingDirectHash = false;
        }
      }
    }
  }

  // Expose helpers for automated testing & interoperability
  window.StorefrontDirectLink = {
    slugifyVietnamese: slugifyVietnamese,
    parseProductDirectHash: parseProductDirectHash,
    findProductByIdOrSlug: findProductByIdOrSlug,
    getProductDirectParam: getProductDirectParam,
    getStorefrontProductDirectLink: getStorefrontProductDirectLink,
    clearProductHashFromUrl: clearProductHashFromUrl,
    checkAndHandleDirectProductHash: checkAndHandleDirectProductHash
  };

  // Review Modal elements
  var reviewModal = document.getElementById("reviewModal");
  var closeReviewModal = document.getElementById("closeReviewModal");
  var cancelReviewBtn = document.getElementById("cancelReviewBtn");
  var reviewForm = document.getElementById("reviewForm");
  var reviewOrderId = document.getElementById("reviewOrderId");
  var reviewProductId = document.getElementById("reviewProductId");
  var reviewStars = document.getElementById("reviewStars");
  var reviewProductName = document.getElementById("reviewProductName");
  var starRatingPicker = document.getElementById("starRatingPicker");
  var starRatingLabel = document.getElementById("starRatingLabel");
  var reviewComment = document.getElementById("reviewComment");
  var submitReviewBtn = document.getElementById("submitReviewBtn");

  var authModal = document.getElementById("authModal");
  var closeAuth = document.getElementById("closeAuth");
  var btnGoogleLogin = document.getElementById("btnGoogleLogin");
  var authForm = document.getElementById("authForm");
  var authToggleLink = document.getElementById("authToggleLink");
  var authPhoneGroup = document.getElementById("authPhoneGroup");
  var authPhone = document.getElementById("authPhone");
  var isRegisterMode = false;

  // Unified checkout page elements
  var checkoutModalTitle = document.getElementById("checkoutModalTitle");
  var checkoutBackBtn = document.getElementById("checkoutBackBtn");
  var currentActiveOrderId = null;
  var checkoutSummaryBar = document.getElementById("checkoutSummaryBar");
  var checkoutSummaryName = document.getElementById("checkoutSummaryName");
  var checkoutSummaryBadge = document.getElementById("checkoutSummaryBadge");
  var checkoutSummaryPrice = document.getElementById("checkoutSummaryPrice");
  var checkoutSummaryOriginal = document.getElementById("checkoutSummaryOriginal");
  var checkoutAuthStep = document.getElementById("checkoutAuthStep");
  var btnGoogleCheckout = document.getElementById("btnGoogleCheckout");
  var checkoutDividerText = document.getElementById("checkoutDividerText");
  var quickBuyForm = document.getElementById("quickBuyForm");
  var quickPhoneLabel = document.getElementById("quickPhoneLabel");
  var quickName = document.getElementById("quickName");
  var quickNameGroup = document.getElementById("quickNameGroup");
  var quickPhone = document.getElementById("quickPhone");
  var quickPassGroup = document.getElementById("quickPassGroup");
  var quickPassword = document.getElementById("quickPassword");
  var quickEmailGroup = document.getElementById("quickEmailGroup");
  var quickEmail = document.getElementById("quickEmail");
  var checkoutCustomerName = document.getElementById("checkoutCustomerName");
  var checkoutCustomerPhone = document.getElementById("checkoutCustomerPhone");
  var checkoutCustomerEmail = document.getElementById("checkoutCustomerEmail");
  var btnEditCheckoutCustomer = document.getElementById("btnEditCheckoutCustomer");
  var btnQuickSubmit = document.getElementById("btnQuickSubmit");
  var btnQuickSubmitText = document.getElementById("btnQuickSubmitText");
  var quickToggleText = document.getElementById("quickToggleText");
  var quickToggleLink = document.getElementById("quickToggleLink");
  var checkoutPaymentStep = document.getElementById("checkoutPaymentStep");
  var backToInfoBtn = document.getElementById("backToInfoBtn");
  var isQuickLoginMode = false;

  // Package Upsell Elements (99k vs 199k)
  var pkgOptionStandard = document.getElementById("pkgOptionStandard");
  var pkgOptionCoaching = document.getElementById("pkgOptionCoaching");
  var radioPkgStandard = document.getElementById("radioPkgStandard");
  var radioPkgCoaching = document.getElementById("radioPkgCoaching");
  var btnSwitchPkgStandard = document.getElementById("btnSwitchPkgStandard");
  var btnSwitchPkgCoaching = document.getElementById("btnSwitchPkgCoaching");
  var pkgPriceStandard = document.getElementById("pkgPriceStandard");
  var pkgPriceCoaching = document.getElementById("pkgPriceCoaching");
  var pillPriceStandard = document.getElementById("pillPriceStandard");
  var pillPriceCoaching = document.getElementById("pillPriceCoaching");

  function getCartBaseTotal() {
    if (!state.cart || !state.cart.length) return 0;
    return state.cart.reduce(function (sum, entry) {
      var product = getProductById(entry.productId);
      return sum + (product ? product.price * entry.quantity : 0);
    }, 0);
  }

  function setCheckoutPackage(pkgType, updateOrder) {
    var firstItem = state.cart.find(function(entry) {
      return !!getProductById(entry.productId);
    }) || state.cart[0];
    var product = getProductById(firstItem ? firstItem.productId : null);
    var hasCoaching = product && product.hasCoaching && product.coachingPrice && product.coachingPrice > product.price;

    if (!hasCoaching) {
      state.selectedPackage = "standard";
    } else {
      state.selectedPackage = pkgType === "coaching" ? "coaching" : "standard";
    }

    // 1. Update Step 1 Radio & Card visual state
    var rStd = document.getElementById("radioPkgStandard");
    var rCoach = document.getElementById("radioPkgCoaching");
    var cStd = document.getElementById("pkgOptionStandard");
    var cCoach = document.getElementById("pkgOptionCoaching");
    var pkgTitleCoachEl = document.getElementById("pkgTitleCoaching");
    var pillTitleCoachEl = document.getElementById("pillTitleCoaching");

    var baseTotal = getCartBaseTotal();
    var pkgPriceStdEl = document.getElementById("pkgPriceStandard");
    var pkgPriceCoachEl = document.getElementById("pkgPriceCoaching");
    var pillPriceStdEl = document.getElementById("pillPriceStandard");
    var pillPriceCoachEl = document.getElementById("pillPriceCoaching");
    if (pkgPriceStdEl) pkgPriceStdEl.textContent = formatCurrency(baseTotal);
    if (pillPriceStdEl) pillPriceStdEl.textContent = Math.round(baseTotal / 1000) + "k";

    if (hasCoaching) {
      var coachingTotal = baseTotal + (product.coachingPrice - product.price);
      if (pkgPriceCoachEl) pkgPriceCoachEl.textContent = formatCurrency(coachingTotal);
      if (pillPriceCoachEl) pillPriceCoachEl.textContent = Math.round(coachingTotal / 1000) + "k";
    }

    if (product && product.coachingTitle) {
      if (pkgTitleCoachEl) pkgTitleCoachEl.textContent = product.coachingTitle;
      if (pillTitleCoachEl) pillTitleCoachEl.textContent = "🎓 " + product.coachingTitle.replace(/\(.*?\)/g, "").trim();
    }

    if (rStd) rStd.checked = (state.selectedPackage === "standard");
    if (rCoach) rCoach.checked = (state.selectedPackage === "coaching");

    if (cStd) {
      if (state.selectedPackage === "standard") {
        cStd.style.border = "2px solid var(--mint-strong, #059669)";
        cStd.style.background = "#f0fdf4";
      } else {
        cStd.style.border = "1.5px solid #e2e8f0";
        cStd.style.background = "#ffffff";
      }
    }

    if (cCoach) {
      if (state.selectedPackage === "coaching") {
        cCoach.style.border = "2px solid var(--mint-strong, #059669)";
        cCoach.style.background = "#f0fdf4";
      } else {
        cCoach.style.border = "1.5px solid #e2e8f0";
        cCoach.style.background = "#ffffff";
      }
    }

    // 2. Update Step 2 Switcher Pills visual state
    var pStd = document.getElementById("btnSwitchPkgStandard");
    var pCoach = document.getElementById("btnSwitchPkgCoaching");
    if (pStd) {
      if (state.selectedPackage === "standard") {
        pStd.style.border = "1.5px solid var(--mint-strong, #059669)";
        pStd.style.background = "#f0fdf4";
        pStd.style.color = "#065f46";
      } else {
        pStd.style.border = "1.5px solid #e2e8f0";
        pStd.style.background = "#ffffff";
        pStd.style.color = "#475569";
      }
    }
    if (pCoach) {
      if (state.selectedPackage === "coaching") {
        pCoach.style.border = "1.5px solid var(--mint-strong, #059669)";
        pCoach.style.background = "#f0fdf4";
        pCoach.style.color = "#065f46";
      } else {
        pCoach.style.border = "1.5px solid #e2e8f0";
        pCoach.style.background = "#ffffff";
        pCoach.style.color = "#475569";
      }
    }

    // 3. Update summary labels
    var currentTotal = getCartTotal();
    if (checkoutSummaryPrice) checkoutSummaryPrice.textContent = formatCurrency(currentTotal);
    var bankAmt = document.getElementById("bankAmount");
    if (bankAmt) bankAmt.textContent = formatCurrency(currentTotal);
    if (checkoutTotal) checkoutTotal.textContent = formatCurrency(currentTotal);

    // 4. If switched while on Step 2 (payment step), refresh order & QR code
    if (updateOrder && checkoutPaymentStep && checkoutPaymentStep.style.display !== "none") {
      createOrderAndRenderQr({
        customer_phone: getResolvedPhone(),
        customer_email: state.user ? state.user.email : ""
      });
    }
  }

  var HEAVY_IMAGE_LOCAL_MAP = {
    "https://firebasestorage.googleapis.com/v0/b/filedilam.firebasestorage.app/o/products%2FPRD-750480%2Fcover_603f4780-d9bf-4276-920e-3dd5a94187b0.png?alt=media&token=5b92b4a8-3bb4-4f8d-88b3-a25c5df89a53": "assets/products/PRD-750480/cover.jpg",
    "https://firebasestorage.googleapis.com/v0/b/filedilam.firebasestorage.app/o/products%2FPRD-820214%2Fcover_00e2279e-9f29-4c7b-bbd3-faa0a2e57177.png?alt=media&token=206fbac9-a406-412d-9e94-ab4c305a6b27": "assets/products/PRD-820214/cover.jpg"
  };

  function normalizeAssetUrl(u) {
    if (!u || typeof u !== "string") return u;
    if (HEAVY_IMAGE_LOCAL_MAP[u]) return HEAVY_IMAGE_LOCAL_MAP[u];
    if (u.indexOf("https://filedilam.web.app/assets/") === 0) {
      return u.slice("https://filedilam.web.app/".length);
    }
    return u;
  }

  function normalizeProductImages(p) {
    if (!p || typeof p !== "object") return p;
    if (p.thumbnailUrl) p.thumbnailUrl = normalizeAssetUrl(p.thumbnailUrl);
    if (p.previewImageUrl) p.previewImageUrl = normalizeAssetUrl(p.previewImageUrl);
    if (Array.isArray(p.images)) p.images = p.images.map(normalizeAssetUrl);
    if (Array.isArray(p.gallery)) p.gallery = p.gallery.map(normalizeAssetUrl);
    return p;
  }

  function getBumpThumbUrl(rawUrl) {
    var norm = normalizeAssetUrl(rawUrl || "");
    if (!norm) return "";
    return norm.replace(/^(assets\/products\/[^/]+)\/cover\.png(\?.*)?$/i, "$1/thumb.webp");
  }

  var _preloadedBumpUrls = {};
  function preloadBumpThumbnails() {
    var bumpProds = (data.products || []).filter(function(p) {
      var pr = Number(p.price) || 0;
      return pr > 0 && pr < 10000;
    }).slice(0, 8);
    bumpProds.forEach(function(p) {
      var u = getBumpThumbUrl(p.previewImageUrl || p.thumbnailUrl || "");
      if (u && !_preloadedBumpUrls[u]) {
        _preloadedBumpUrls[u] = true;
        var img = new Image();
        img.decoding = "async";
        img.src = u;
      }
    });
  }

  // Cache check for instant product display
  var isFirestoreProductsLoaded = false;
  var hasFreshFirestoreProducts = false;
  window.isFirestoreProductsLoaded = false;
  function getBuiltinWebAppProducts() {
    return [
      {
        id: "webapp_ecom",
        slug: "webapp-ban-hang-online-tmdt",
        name: "Web App Bán Hàng Online & Sàn TMĐT",
        type: "web_app",
        categoryId: "ban-hang",
        categoryName: "Thương mại",
        tag: "WEB APP",
        price: 0,
        originalPrice: 0,
        webapp_app_id: "pos",
        webapp_industry: "ecom",
        webapp_url: "/?industry=ecom",
        previewImageUrl: "assets/ecom-merchant-vn.jpg",
        thumbnailUrl: "assets/ecom-merchant-vn.jpg",
        gallery: [
          "assets/ecom-merchant-vn.jpg",
          "assets/hero-slide-ecom.jpg",
          "assets/shop-online-mini-cover-v2.png"
        ],
        ratingScore: 4.98,
        salesCount: 642,
        description: "✓ Gom đơn Shopee, TikTok Shop, Facebook, Zalo & Khách sỉ về 1 màn hình duy nhất — tự trừ tồn kho/combo và đối soát tiền COD hàng loạt.\n✓ Dùng trực tiếp trên trình duyệt bằng 1 tài khoản Gmail, miễn phí 0đ trọn đời gói Free — nâng cấp Go/Plus/Pro chỉ từ 19k/tháng khi mở rộng nhân sự.",
        suitableFor: "Chủ shop bán hàng Online đa sàn (Shopee, TikTok Shop, Lazada), shop livestream Facebook/Zalo, kho sỉ lẻ cần đối soát COD & quản lý tồn kho combo.",
        delivery: "Truy cập trực tiếp bằng tài khoản Gmail ngay lập tức — không cần cài đặt hay sao chép Google Sheets.",
        usageGuide: "Bước 1: Bấm Dùng thử miễn phí 0đ để trải nghiệm ngay với dữ liệu mẫu ngành Online.\nBước 2: Đăng nhập Gmail để lưu dữ liệu riêng của shop bạn.\nBước 3: Nâng cấp gói Go/Plus/Pro ngay trong Web App khi cần thêm đơn hàng hoặc phân quyền nhân viên.",
        featuresDetail: "<h3>Vấn đề shop bán Online đang gặp phải?</h3><ul><li><strong>Thất lạc đơn &amp; lệch tiền COD:</strong> Đơn từ Shopee, TikTok, Facebook, Zalo nằm rải rác khiến cuối tháng đối soát mất cả ngày.</li><li><strong>Tồn kho thực tế sai lệch:</strong> Bán hàng lẻ lẫn combo/set nhưng không trừ tự động nguyên vật liệu &amp; hộp đóng gói.</li><li><strong>Khó phân quyền nhân viên chốt đơn:</strong> Giao file chung dễ bị xóa nhầm công thức hoặc lộ toàn bộ doanh thu &amp; lãi ròng.</li></ul><h3>Web App Bán Hàng Online giải quyết thế nào?</h3><ul><li><strong>Lên đơn Online &amp; Sỉ 0 giây:</strong> Tự động ghi nhận kênh bán, đơn vị vận chuyển, phí ship, tiền thu hộ COD và in phiếu gửi hàng A6.</li><li><strong>Kho hàng &amp; Combo tự trừ:</strong> Bán 1 set quà tặng hoặc combo tự động trừ từng sản phẩm/vật tư thành phần và tính giá vốn thực.</li><li><strong>Đối soát COD &amp; Báo cáo Lãi/Lỗ thực:</strong> Tách bạch doanh thu, giá vốn, chi phí quảng cáo/đóng gói, tiền đang chờ ĐVVC chuyển về.</li><li><strong>Phân quyền nhân viên theo Gmail:</strong> Mỗi nhân viên dùng Gmail riêng, khóa 1 thiết bị/Gmail và ghi nhận toàn bộ lịch sử thao tác.</li></ul><h3>Lý do nên dùng ngay hôm nay</h3><ul><li>Mở đủ <strong>8 phân hệ lõi</strong> ngay từ gói <strong>Miễn phí 0đ</strong>.</li><li>Không cần cài phần mềm, dùng mượt trên máy tính, máy tính bảng và điện thoại.</li><li>Hỗ trợ 1-1 qua Zalo <strong>0938.134.576</strong>.</li></ul>"
      },
      {
        id: "webapp_fnb",
        slug: "webapp-ban-le-fnb",
        name: "Web App Bán Lẻ & F&B (Quán Cà Phê / Ăn Uống)",
        type: "web_app",
        categoryId: "ban-hang",
        categoryName: "Dịch vụ",
        tag: "WEB APP",
        price: 0,
        originalPrice: 0,
        webapp_app_id: "pos",
        webapp_industry: "retail_fnb",
        webapp_url: "/?industry=retail_fnb",
        previewImageUrl: "assets/hero-merchant-vn.jpg",
        thumbnailUrl: "assets/hero-merchant-vn.jpg",
        gallery: [
          "assets/hero-merchant-vn.jpg",
          "assets/hero-slide-fnb.jpg"
        ],
        ratingScore: 4.96,
        salesCount: 518,
        description: "✓ Order nhanh 0 giây tại quầy, tự tạo mã VietQR, in bill K58/K80 và tự trừ định lượng nguyên liệu (BOM) ngay khi bán.\n✓ Chốt ca bàn giao két minh bạch, xem Báo cáo Lãi/Lỗ dòng tiền theo ngày ngay trên điện thoại — Miễn phí 0đ trọn đời gói Free.",
        suitableFor: "Chủ quán cà phê, trà sữa, quán ăn uống, tiệm bánh, ki-ốt take-away cần order nhanh, kiểm soát định lượng nguyên liệu và chống thất thoát thu ngân.",
        delivery: "Truy cập trực tiếp bằng tài khoản Gmail ngay lập tức — không cần cài đặt hay mua máy POS đắt tiền.",
        usageGuide: "Bước 1: Bấm Dùng thử miễn phí 0đ để trải nghiệm ngay menu & dữ liệu mẫu ngành F&B.\nBước 2: Đăng nhập Gmail để lưu thực đơn, công thức định lượng và tài khoản VietQR của quán.\nBước 3: Nâng cấp gói Go/Plus/Pro ngay trong Web App khi cần thêm thu ngân & đa chi nhánh.",
        featuresDetail: "<h3>Vấn đề chủ quán F&amp;B hay gặp phải?</h3><ul><li><strong>Hao hụt nguyên liệu không rõ nguyên nhân:</strong> Cuối tháng bán nhiều nhưng không biết lời thực bao nhiêu vì chưa trừ định lượng pha chế.</li><li><strong>Lệch két tiền khi đổi ca:</strong> Thu ngân ghi sổ tay rời rạc, khó đối soát tiền mặt và tiền chuyển khoản VietQR.</li><li><strong>Mất thời gian tính công &amp; lương nhân viên:</strong> Chấm công rời rạc, cuối tháng ngồi cộng tay dễ nhầm lẫn.</li></ul><h3>Web App Bán Lẻ &amp; F&amp;B giải quyết thế nào?</h3><ul><li><strong>Quầy Thu Ngân 0 giây + VietQR:</strong> Tìm món bằng chữ viết tắt, giữ đơn bàn đang ngồi, tạo QR động tự điền số tiền &amp; in bill K58/K80.</li><li><strong>Kho Nguyên Liệu &amp; Định lượng (BOM):</strong> Bán 1 ly tự động trừ cà phê, sữa, ly, ống hút và tự tính giá vốn từng món.</li><li><strong>Mở / Chốt Ca &amp; Bàn giao két:</strong> Kiểm đếm tiền mặt, đối chiếu chuyển khoản, in phiếu kết ca và tích checklist giao ca.</li><li><strong>Sổ Thu – Chi &amp; Lãi/Lỗ thực tế:</strong> Tự tổng hợp doanh thu, giá vốn, chi phí mặt bằng/lương để ra lãi ròng thực mỗi ngày.</li></ul><h3>Lý do nên dùng ngay hôm nay</h3><ul><li>Mở đủ <strong>8 phân hệ lõi</strong> ngay từ gói <strong>Miễn phí 0đ</strong>.</li><li>Chạy mượt trên điện thoại, iPad, laptop — không tốn phí cài đặt.</li><li>Hỗ trợ 1-1 qua Zalo <strong>0938.134.576</strong>.</li></ul>"
      },
      {
        id: "webapp_fashion",
        slug: "webapp-thoi-trang-my-pham",
        name: "Web App Thời Trang & Mỹ Phẩm",
        type: "web_app",
        categoryId: "ban-hang",
        categoryName: "Thương mại",
        tag: "WEB APP",
        price: 0,
        originalPrice: 0,
        webapp_app_id: "pos",
        webapp_industry: "fashion",
        webapp_url: "/?industry=fashion",
        previewImageUrl: "assets/fashion-merchant-vn.jpg",
        thumbnailUrl: "assets/fashion-merchant-vn.jpg",
        gallery: [
          "assets/fashion-merchant-vn.jpg",
          "assets/hero-slide-fashion.jpg"
        ],
        ratingScore: 4.97,
        salesCount: 405,
        description: "✓ Quản lý hàng trăm mã size, màu sắc, set combo, bảng giá sỉ/lẻ và chiết khấu khách VIP tự động ngay tại quầy.\n✓ Kiểm soát tồn kho thực tế, công nợ xưởng may & báo cáo doanh thu tức thì bằng 1 tài khoản Gmail — Miễn phí 0đ gói Free.",
        suitableFor: "Chủ shop quần áo thời trang, cửa hàng mỹ phẩm, phụ kiện, kho sỉ lẻ cần quản lý biến thể sản phẩm, combo set và chăm sóc khách quen.",
        delivery: "Truy cập trực tiếp bằng tài khoản Gmail ngay lập tức — đồng bộ dữ liệu real-time trên mọi thiết bị.",
        usageGuide: "Bước 1: Bấm Dùng thử miễn phí 0đ để trải nghiệm ngay với bộ dữ liệu mẫu ngành Thời trang.\nBước 2: Đăng nhập Gmail để lưu danh mục sản phẩm, giá sỉ/lẻ và chính sách chiết khấu shop bạn.\nBước 3: Nâng cấp gói Go/Plus/Pro ngay trong Web App khi mở rộng nhân viên bán hàng & chi nhánh.",
        featuresDetail: "<h3>Vấn đề shop Thời trang &amp; Mỹ phẩm đang gặp phải?</h3><ul><li><strong>Nhầm lẫn size, màu &amp; tồn kho:</strong> Khách hỏi size nhưng phải chạy ra kho kiểm tay, dễ báo nhầm hết hàng hoặc còn hàng ảo.</li><li><strong>Khó quản lý set combo &amp; chiết khấu VIP:</strong> Áp giá sỉ, giảm % khách quen thủ công dễ sai sót khi đông khách.</li><li><strong>Không nắm rõ dòng tiền nhập hàng xưởng:</strong> Công nợ xưởng may/nhà cung cấp lẫn lộn với tiền bán hàng hằng ngày.</li></ul><h3>Web App Thời Trang &amp; Mỹ Phẩm giải quyết thế nào?</h3><ul><li><strong>Bán hàng &amp; Thu ngân nhanh:</strong> Tìm nhanh theo tên/mã hàng, tự áp chiết khấu khách VIP, xuất hóa đơn K58/K80/A5 và mã VietQR.</li><li><strong>Kho hàng &amp; Set Combo tự trừ:</strong> Quản lý tồn kho chính xác từng mẫu, bán set quà tặng tự động trừ tồn kho thành phần.</li><li><strong>Nhập hàng Xưởng &amp; Công nợ NCC:</strong> Lưu phiếu nhập, theo dõi hạn thanh toán xưởng may và lịch sử nhập giá vốn.</li><li><strong>Báo cáo Lãi/Lỗ &amp; Top hàng bán chạy:</strong> Biết ngay mẫu nào bán chạy, mẫu nào tồn lâu để xả kho kịp thời.</li></ul><h3>Lý do nên dùng ngay hôm nay</h3><ul><li>Mở đủ <strong>8 phân hệ lõi</strong> ngay từ gói <strong>Miễn phí 0đ</strong>.</li><li>Giao diện phẳng chuẩn SaaS, nhân viên mới chỉ mất 15 phút làm quen.</li><li>Hỗ trợ 1-1 qua Zalo <strong>0938.134.576</strong>.</li></ul>"
      }
    ];
  }

  function injectBuiltinWebAppProducts(list) {
    var base = Array.isArray(list) ? list.slice() : [];
    var builtins = getBuiltinWebAppProducts();
    builtins.forEach(function (wa) {
      var exists = base.some(function (p) { return p && p.id === wa.id; });
      if (!exists) {
        base.unshift(normalizeProductImages(wa));
      }
    });
    return base;
  }

  function isWebAppCart() {
    if (!state || !Array.isArray(state.cart) || !state.cart.length) return false;
    return state.cart.some(function (entry) {
      var pid = String((entry && entry.productId) || "").toLowerCase();
      if (pid.indexOf("webapp_plan_") === 0 || pid === "webapp_ecom") return true;
      var p = getProductById(pid);
      return Boolean(p && p.type === "web_app");
    });
  }

  try {
    // Clear all legacy and temporary cache keys
    localStorage.removeItem("filedilam_cached_products");
    localStorage.removeItem("filedilam_cached_products_v2");
    localStorage.removeItem("filedilam_cached_products_v3");
    localStorage.removeItem("filedilam_cached_products_v4");
    localStorage.removeItem("filedilam_cached_products_v5");
    localStorage.removeItem("filedilam_cached_products_v6");
    localStorage.removeItem("filedilam_cached_coupons_v1");

    // 1. Giữ bộ sản phẩm tĩnh/cache làm fallback, chờ Firestore trả bản mới nhất để tránh nháy tên/giá cũ
    if (Array.isArray(window.GeneratedStorefrontProducts) && window.GeneratedStorefrontProducts.length > 0) {
      data.products = injectBuiltinWebAppProducts(window.GeneratedStorefrontProducts.map(normalizeProductImages));
    } else {
      var cachedProductsStr = localStorage.getItem("filedilam_cached_products_v7");
      if (cachedProductsStr) {
        var cachedList = JSON.parse(cachedProductsStr);
        if (Array.isArray(cachedList) && cachedList.length > 0) {
          data.products = injectBuiltinWebAppProducts(cachedList.map(normalizeProductImages));
        }
      }
    }
    window.setTimeout(function() {
      if (!isFirestoreProductsLoaded && Array.isArray(data.products) && data.products.length > 0) {
        isFirestoreProductsLoaded = true;
        window.isFirestoreProductsLoaded = true;
        if (typeof renderProducts === "function") renderProducts();
      }
    }, 2500);
  } catch(e) {}

  var URL_PREFILL_STORAGE_KEY = "filedilam_prefill_customer";
  var URL_AUTO_COUPON_STORAGE_KEY = "filedilam_url_auto_coupon";
  var pendingAutoAddState = null;
  var autoAddPollTimer = null;
  var pendingHashCheckout = false;
  var pendingCouponApplyPromises = {};

  function saveUrlPrefillProfile(name, email, phone) {
    var cleanName = String(name || "").trim();
    var cleanEmail = String(email || "").trim();
    var cleanPhone = String(phone || "").trim();
    if (!cleanName && !cleanEmail && !cleanPhone) return null;
    var existing = getUrlPrefillProfile() || {};
    var merged = {
      full_name: cleanName || existing.full_name || "",
      email: cleanEmail || existing.email || "",
      phone: cleanPhone || existing.phone || ""
    };
    try {
      sessionStorage.setItem(URL_PREFILL_STORAGE_KEY, JSON.stringify(merged));
    } catch (e) {}
    return merged;
  }

  function getUrlPrefillProfile() {
    try {
      var raw = sessionStorage.getItem(URL_PREFILL_STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && (parsed.full_name || parsed.email || parsed.phone)) {
        return parsed;
      }
    } catch (e) {}
    return null;
  }

  function getActiveUrlAutoCoupon() {
    if (typeof isCouponDeselectedInSession === "function" && isCouponDeselectedInSession()) return "";
    try {
      var c = sessionStorage.getItem(URL_AUTO_COUPON_STORAGE_KEY);
      return c ? String(c).trim().toUpperCase() : "";
    } catch (e) {
      return "";
    }
  }

  function setUrlAutoCoupon(code) {
    var clean = String(code || "").trim().toUpperCase();
    if (!clean) return;
    try {
      sessionStorage.setItem(URL_AUTO_COUPON_STORAGE_KEY, clean);
      sessionStorage.setItem("filedilam_auto_coupon", clean);
    } catch (e) {}
    if (typeof setCouponDeselectedInSession === "function") {
      setCouponDeselectedInSession(false);
    }
  }

  function clearUrlAutoCoupon() {
    try {
      sessionStorage.removeItem(URL_AUTO_COUPON_STORAGE_KEY);
      sessionStorage.removeItem("filedilam_auto_coupon");
    } catch (e) {}
  }

  function findCachedCouponByCode(code) {
    var rawCode = String(code || "").trim().toUpperCase();
    if (!rawCode) return null;
    if (cachedActiveCoupons && cachedActiveCoupons.length) {
      var found = cachedActiveCoupons.find(function(c) {
        return String(c.code || c.id || "").toUpperCase() === rawCode;
      });
      if (found) return found;
    }
    return null;
  }

  function processPendingAutoAddCheckout() {
    if (!pendingAutoAddState || pendingAutoAddState.handled) return false;
    var p = getProductById(pendingAutoAddState.productId);
    if (!p) {
      if (hasFreshFirestoreProducts) {
        pendingAutoAddState.handled = true;
        if (autoAddPollTimer) {
          clearInterval(autoAddPollTimer);
          autoAddPollTimer = null;
        }
      }
      return false;
    }

    pendingAutoAddState.handled = true;
    if (autoAddPollTimer) {
      clearInterval(autoAddPollTimer);
      autoAddPollTimer = null;
    }

    var targetCoupon = pendingAutoAddState.coupon || getActiveUrlAutoCoupon();
    if (targetCoupon) {
      setUrlAutoCoupon(targetCoupon);
    }

    // (a) Thêm sản phẩm vào giỏ hoặc đưa lên đầu nếu đã có
    addToCart(p.id, { openDrawer: false, silentToast: true });

    // (b) Áp mã đồng bộ nếu đã có sẵn trong cache trước khi mở Checkout
    if (targetCoupon) {
      var cachedC = findCachedCouponByCode(targetCoupon);
      if (cachedC && !evaluateCoupon(cachedC, getCartSubtotal()).error) {
        state.appliedCoupons = [cachedC];
        state.appliedCoupon = cachedC;
        state.discountAmount = evaluateCoupon(cachedC, getCartSubtotal()).amount;
      }
    }

    // (c) & (d) Điền thông tin khách hàng và mở thẳng màn hình Đơn hàng / Thanh toán
    openCheckout();

    // Chỉ gọi bổ sung nếu openCheckout chưa khởi tạo áp dụng mã
    if (targetCoupon && !state.appliedCoupons.some(function(c) { return c.code === targetCoupon; }) && !pendingCouponApplyPromises[targetCoupon]) {
      applyCheckoutCoupon(targetCoupon, { forceApply: true, silentSwitch: true, fromAutoUrl: true });
    }

    showToast("Đã thêm " + p.name + " vào đơn hàng của bạn!");
    return true;
  }

  function initAutoAddCheckout(productId, couponCode) {
    pendingAutoAddState = {
      productId: String(productId || "").trim(),
      coupon: String(couponCode || "").trim().toUpperCase(),
      handled: false,
      attempts: 0
    };
    if (autoAddPollTimer) {
      clearInterval(autoAddPollTimer);
      autoAddPollTimer = null;
    }

    if (processPendingAutoAddCheckout()) {
      return;
    }

    // Polling dự phòng song song với Firestore onSnapshot hook (tối đa 10 giây)
    autoAddPollTimer = setInterval(function() {
      if (!pendingAutoAddState || pendingAutoAddState.handled) {
        clearInterval(autoAddPollTimer);
        autoAddPollTimer = null;
        return;
      }
      pendingAutoAddState.attempts += 1;
      if (processPendingAutoAddCheckout() || pendingAutoAddState.attempts >= 50) {
        if (pendingAutoAddState && !pendingAutoAddState.handled && pendingAutoAddState.attempts >= 50) {
          pendingAutoAddState.handled = true;
          console.warn("Timed out waiting for product in 1-click checkout:", pendingAutoAddState.productId);
        }
        clearInterval(autoAddPollTimer);
        autoAddPollTimer = null;
      }
    }, 200);
  }

  window.StorefrontOneClickCheckout = {
    initAutoAddCheckout: initAutoAddCheckout,
    processPendingAutoAddCheckout: processPendingAutoAddCheckout,
    getUrlPrefillProfile: getUrlPrefillProfile,
    getActiveUrlAutoCoupon: getActiveUrlAutoCoupon
  };

  var db = (typeof firebase !== 'undefined' && firebase.firestore) ? firebase.firestore() : null;

  renderFolders();
  renderPriceFilter();
  renderProducts();
  renderCart();
  mountCheckoutFooter();
  bindEvents();
  initAuth();
  initTelemetry();

  if (window.location.hash === "#thanh-toan" && !pendingAutoAddState) {
    if (isFirestoreProductsLoaded || state.cart.some(function(e) { return !!getProductById(e.productId); })) {
      window.setTimeout(function () { openCheckout(true); }, 0);
    } else if (state.cart.length > 0) {
      pendingHashCheckout = true;
    }
  }

  // Tự động kiểm tra và mở modal chi tiết sản phẩm nếu URL chứa link direct
  checkAndHandleDirectProductHash();

  // Load dynamic products from Firestore (Single Source of Truth)
  if (db) {
    // Real-time synchronization: Any change in Admin Dashboard reflects immediately on Storefront!
    syncLandingCouponTicket();
    syncHeroCoupons();
    db.collection('coupons').where('is_active', '==', true).onSnapshot(function(snapshot) {
      var activeCoupons = [];
      var today = getLocalDateKey();
      snapshot.forEach(function(doc) {
        var c = doc.data() || {};
        c.id = doc.id;
        c.code = String(c.code || doc.id).toUpperCase();
        if (c.start_date && today < c.start_date) return;
        if (c.end_date && today > c.end_date) return;
        activeCoupons.push(c);
      });
      cachedActiveCoupons = activeCoupons;
      // Only display public welcome coupons in the hero (exclude private retention vouchers and non-public coupons)
      var heroCoupons = activeCoupons.filter(function(c) {
        if (c.is_public === false || c.is_private === true) return false;
        var code = String(c.code || c.id || "").toUpperCase();
        return code !== "GIUCHANG10" && code !== "GIUCHAN" && code !== "TRIAN20";
      });

      renderHeroCoupons(heroCoupons);
      syncLandingCouponTicket();
    }, function(err) {
      console.warn('Coupons real-time sync error:', err);
    });
    db.collection('products').onSnapshot(function(snapshot) {
      var newProducts = [];
      snapshot.forEach(function(doc) {
        var p = doc.data();
        p.id = p.id || doc.id;
        newProducts.push(normalizeProductImages(p));
      });
      if (newProducts.length > 0) {
        data.products = injectBuiltinWebAppProducts(newProducts);
        try {
          localStorage.setItem("filedilam_cached_products_v7", JSON.stringify(data.products));
        } catch(e) {}
      }
      isFirestoreProductsLoaded = true;
      hasFreshFirestoreProducts = true;
      window.isFirestoreProductsLoaded = true;
      cleanCart();
      renderFolders();
      renderProducts();
      renderCart();
      // Kích hoạt link direct & 1-click checkout từ email nếu tải từ Firestore hoàn tất
      processPendingAutoAddCheckout();
      if (pendingHashCheckout && (!pendingAutoAddState || pendingAutoAddState.handled)) {
        pendingHashCheckout = false;
        openCheckout(true);
      }
      checkAndHandleDirectProductHash();
    }, function(error) {
      console.error("Error listening to Firestore products:", error);
      isFirestoreProductsLoaded = true;
      hasFreshFirestoreProducts = true;
      window.isFirestoreProductsLoaded = true;
      cleanCart();
      renderProducts();
      processPendingAutoAddCheckout();
      if (pendingHashCheckout && (!pendingAutoAddState || pendingAutoAddState.handled)) {
        pendingHashCheckout = false;
        openCheckout(true);
      }
      checkAndHandleDirectProductHash();
    });
  } else {
    isFirestoreProductsLoaded = true;
    hasFreshFirestoreProducts = true;
    window.isFirestoreProductsLoaded = true;
    if (pendingHashCheckout && (!pendingAutoAddState || pendingAutoAddState.handled)) {
      pendingHashCheckout = false;
      openCheckout(true);
    }
  }

  function syncSearchUiState() {
    var hasQuery = !!(state.searchTerm && state.searchTerm.length > 0);
    if (searchClearBtn) {
      searchClearBtn.classList.toggle("is-visible", hasQuery);
    }
    if (topbarSearchToggle) {
      topbarSearchToggle.classList.toggle("has-query", hasQuery);
    }
    document.body.classList.toggle("is-master-searching", hasQuery);
  }

  function clearMasterSearch(keepFocus) {
    state.searchTerm = "";
    if (searchInput) {
      searchInput.value = "";
      if (keepFocus) {
        try { searchInput.focus(); } catch (e) {}
      }
    }
    syncSearchUiState();
    renderProducts();
  }

  function bindEvents() {
    if (searchInput) {
      var ttqSearchTimer = null;
      var ttqLastSearchTerm = "";
      searchInput.addEventListener("input", function (event) {
        state.searchTerm = event.target.value.trim().toLowerCase();
        syncSearchUiState();
        renderProducts();
        if (state.searchTerm) {
          var catalogEl = document.getElementById("catalog");
          if (catalogEl) {
            var rect = catalogEl.getBoundingClientRect();
            if (rect.top < -120 || rect.top > window.innerHeight * 0.6) {
              try {
                window.scrollTo({
                  top: Math.max(0, window.scrollY + rect.top - 72),
                  behavior: "smooth"
                });
              } catch (e) {}
            }
          }
        }
        clearTimeout(ttqSearchTimer);
        var q = state.searchTerm;
        if (q.length >= 2 && q !== ttqLastSearchTerm) {
          ttqSearchTimer = setTimeout(function () {
            ttqLastSearchTerm = q;
            trackTikTokEvent("Search", {
              search_string: q,
              currency: "VND"
            });
          }, 800);
        }
      });

      searchInput.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          if (state.searchTerm) {
            clearMasterSearch(true);
          } else if (topNavEl) {
            topNavEl.classList.remove("is-search-open");
          }
        } else if (event.key === "Enter") {
          event.preventDefault();
          try { searchInput.blur(); } catch (e) {}
        }
      });
    }

    if (searchClearBtn) {
      searchClearBtn.addEventListener("click", function () {
        clearMasterSearch(true);
      });
    }

    if (topbarSearchToggle && topNavEl) {
      topbarSearchToggle.addEventListener("click", function () {
        topNavEl.classList.add("is-search-open");
        if (searchInput) {
          setTimeout(function () {
            try { searchInput.focus(); } catch (e) {}
          }, 40);
        }
      });
    }

    if (topbarSearchBack && topNavEl) {
      topbarSearchBack.addEventListener("click", function () {
        topNavEl.classList.remove("is-search-open");
        if (searchInput) {
          try { searchInput.blur(); } catch (e) {}
        }
        document.body.classList.remove("mobile-keyboard-open");
      });
    }

    if (!document.body.__mobileKeyboardBound) {
      document.body.__mobileKeyboardBound = true;
      var pageKeyboardShrunk = false;
      var isMobileViewportForKeyboard = function () {
        return window.innerWidth <= 768 || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
      };
      var isTextKeyboardTarget = function (el) {
        if (!el) return false;
        if (el.tagName === "TEXTAREA") return true;
        if (el.tagName !== "INPUT") return false;
        var t = String(el.type || "text").toLowerCase();
        return t !== "radio" && t !== "checkbox" && t !== "button" && t !== "submit" && t !== "reset" && t !== "file" && t !== "hidden" && t !== "range" && t !== "color";
      };
      document.addEventListener("focusin", function (e) {
        if (!isMobileViewportForKeyboard()) return;
        if (isTextKeyboardTarget(e.target)) {
          pageKeyboardShrunk = false;
          document.body.classList.add("mobile-keyboard-open");
        }
      });
      document.addEventListener("focusout", function () {
        window.setTimeout(function () {
          if (!isTextKeyboardTarget(document.activeElement)) {
            pageKeyboardShrunk = false;
            document.body.classList.remove("mobile-keyboard-open");
          }
        }, 60);
      });
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", function () {
          if (!isMobileViewportForKeyboard()) {
            pageKeyboardShrunk = false;
            document.body.classList.remove("mobile-keyboard-open");
            return;
          }
          var vvHeight = window.visualViewport.height;
          if (vvHeight < window.innerHeight - 80) {
            pageKeyboardShrunk = true;
            if (isTextKeyboardTarget(document.activeElement)) {
              document.body.classList.add("mobile-keyboard-open");
            }
          } else if (pageKeyboardShrunk && vvHeight >= window.innerHeight - 60) {
            pageKeyboardShrunk = false;
            document.body.classList.remove("mobile-keyboard-open");
          }
        });
      }
    }

    if (categorySelect) {
      categorySelect.addEventListener("change", function (event) {
        state.activeCategoryId = event.target.value;
        renderFolders();
        renderProducts();
      });
    }

    if (priceSelect) {
      priceSelect.addEventListener("change", function (event) {
        state.activePriceId = event.target.value;
        renderPriceFilter();
        renderProducts();
      });
    }

    function handleOpenCartClick() {
      var currentFlow = getUserFlow();
      trackCartEvent("open_cart_drawer", null, currentFlow ? { flow_type: currentFlow } : {});
      openCheckout();
    }
    if (openCartButton) openCartButton.addEventListener("click", handleOpenCartClick);
    if (cartFab) cartFab.addEventListener("click", handleOpenCartClick);
    var floatingCartOpenBtnEl = document.getElementById("floatingCartOpenBtn");
    if (floatingCartOpenBtnEl) {
      floatingCartOpenBtnEl.addEventListener("click", function (e) {
        e.stopPropagation();
        if (getCartCount() > 0) handleOpenCartClick();
      });
    }
    var elOpenCartFromDetail = document.getElementById("openCartFromDetail");
    if (elOpenCartFromDetail) elOpenCartFromDetail.addEventListener("click", handleOpenCartClick);
    var elCloseCart = document.getElementById("closeCart");
    if (elCloseCart) elCloseCart.addEventListener("click", closeCart);

    if (quickEmail) {
      quickEmail.addEventListener("input", function () {
        if (typeof updateCheckoutMobileStickyBar === "function") updateCheckoutMobileStickyBar();
      });
      quickEmail.addEventListener("change", function () {
        if (typeof updateCheckoutMobileStickyBar === "function") updateCheckoutMobileStickyBar();
      });
    }
    if (checkoutModal && !checkoutModal.__keyboardBound) {
      checkoutModal.__keyboardBound = true;
      var hasKeyboardViewportShrunk = false;
      var isKeyboardInput = function (el) {
        if (!el) return false;
        if (el.tagName === "TEXTAREA") return true;
        if (el.tagName !== "INPUT") return false;
        var t = String(el.type || "text").toLowerCase();
        return t !== "radio" && t !== "checkbox" && t !== "button" && t !== "submit" && t !== "reset" && t !== "file" && t !== "hidden" && t !== "range" && t !== "color";
      };
      var clearStickyBarInlinePos = function () {
        var bar = document.getElementById("checkoutMobileStickyBar");
        if (bar) {
          bar.style.top = "";
          bar.style.bottom = "";
        }
      };
      var getCheckoutScrollContainer = function () {
        var isScrollable = function (el) {
          if (!el) return false;
          var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
          var oy = style ? style.overflowY : "";
          return (oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 2;
        };
        var modalBody = checkoutModal.querySelector(".modal-body");
        if (isScrollable(modalBody)) return modalBody;
        if (checkoutModal.scrollHeight > checkoutModal.clientHeight + 2) return checkoutModal;
        return document.scrollingElement || document.documentElement;
      };
      var scrollTargetToUpperViewInstant = function (targetEl, onlyDown) {
        if (!targetEl) return;
        var scroller = getCheckoutScrollContainer();
        if (!scroller) return;
        var formCol = targetEl.closest ? targetEl.closest(".checkout-form-col") : null;
        var scrollTarget = (targetEl.id === "quickEmail" && formCol)
          ? formCol
          : (targetEl.closest ? (targetEl.closest(".checkout-field") || targetEl.closest(".form-group") || targetEl) : targetEl);
        var desiredTop = 104;
        var rect = scrollTarget.getBoundingClientRect();
        var delta = Math.round(rect.top - desiredTop);
        if (onlyDown && delta <= 4) return;
        if (Math.abs(delta) > 4) {
          scroller.scrollTop = Math.max(0, (scroller.scrollTop || 0) + delta);
        }
      };
      var scrollInputIntoVisibleCenter = function (targetEl, forceCenter, onlyDown) {
        if (!targetEl) return;
        if (forceCenter) {
          scrollTargetToUpperViewInstant(targetEl, !!onlyDown);
          return;
        }
        // Khi khách tự bấm trực tiếp vào ô nhập: KHÔNG bao giờ cuộn ngược lên (tránh nhảy trang trên iOS WKWebView khi visualViewport.offsetTop > 0)
        var vv = window.visualViewport;
        if (!vv || vv.height >= window.innerHeight - 80) return;
        var inputRect = targetEl.getBoundingClientRect();
        var visibleBottom = vv.height - 24;
        if (inputRect.bottom > visibleBottom) {
          var nudge = Math.round(inputRect.bottom - visibleBottom + 12);
          if (nudge > 4) {
            var scrollerNudge = getCheckoutScrollContainer();
            if (scrollerNudge) {
              scrollerNudge.scrollTop = (scrollerNudge.scrollTop || 0) + nudge;
            }
          }
        }
      };
      var syncKeyboardStateFromViewport = function () {
        if (!checkoutModal.classList.contains("is-keyboard-open")) return;
        var active = document.activeElement;
        if (!isKeyboardInput(active)) {
          hasKeyboardViewportShrunk = false;
          checkoutModal.classList.remove("is-keyboard-open");
          clearStickyBarInlinePos();
          return;
        }
        if (window.visualViewport) {
          if (window.visualViewport.height < window.innerHeight - 80) {
            hasKeyboardViewportShrunk = true;
          } else if (hasKeyboardViewportShrunk && window.visualViewport.height >= window.innerHeight - 60) {
            // On Android/iOS, user closed keyboard via hardware/OS dismiss button while focus lingered
            hasKeyboardViewportShrunk = false;
            checkoutModal.classList.remove("is-keyboard-open");
            clearStickyBarInlinePos();
          }
        }
      };
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", syncKeyboardStateFromViewport);
      }
      checkoutModal.addEventListener("focusin", function (e) {
        if (isKeyboardInput(e.target)) {
          hasKeyboardViewportShrunk = false;
          checkoutModal.classList.add("is-keyboard-open");
          clearStickyBarInlinePos();
          var focusedEl = e.target;
          window.setTimeout(function () {
            if (isKeyboardInput(document.activeElement)) {
              scrollInputIntoVisibleCenter(focusedEl, false);
            }
          }, 340);
        } else {
          hasKeyboardViewportShrunk = false;
          checkoutModal.classList.remove("is-keyboard-open");
          clearStickyBarInlinePos();
        }
      });
      checkoutModal.addEventListener("focusout", function () {
        window.setTimeout(function () {
          if (!isKeyboardInput(document.activeElement)) {
            hasKeyboardViewportShrunk = false;
            checkoutModal.classList.remove("is-keyboard-open");
            clearStickyBarInlinePos();
          }
        }, 120);
      });
    }
    var checkoutAddMoreBtnEl = document.getElementById("checkoutAddMoreBtn");
    if (checkoutAddMoreBtnEl) {
      checkoutAddMoreBtnEl.addEventListener("click", function () {
        closeCheckout();
      });
    }
    var checkoutStickyPromoRowEl = document.getElementById("checkoutStickyPromoRow");
    if (checkoutStickyPromoRowEl) {
      checkoutStickyPromoRowEl.addEventListener("pointerdown", function (e) {
        e.preventDefault();
      });
      checkoutStickyPromoRowEl.addEventListener("click", function () {
        var couponBox = document.getElementById("checkoutCouponBox");
        if (couponBox) {
          couponBox.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        var openVoucherBarBtn = document.getElementById("btnOpenVoucherBar");
    if (openVoucherBarBtn && !openVoucherBarBtn.__bound) {
      openVoucherBarBtn.__bound = true;
      openVoucherBarBtn.addEventListener("click", function () {
        isPromoCollapseOpen = true;
        renderCouponSectionUi();
      });
    }
    var moreVoucherBtn = document.getElementById("btnOpenMoreVouchers");
    if (moreVoucherBtn && !moreVoucherBtn.__bound) {
      moreVoucherBtn.__bound = true;
      moreVoucherBtn.addEventListener("click", function () {
        isPromoCollapseOpen = true;
        renderCouponSectionUi();
      });
    }
    var confirmPromoBtn = document.getElementById("btnConfirmPromoSheet");
    if (confirmPromoBtn && !confirmPromoBtn.__bound) {
      confirmPromoBtn.__bound = true;
      confirmPromoBtn.addEventListener("click", function () {
        isPromoCollapseOpen = false;
        renderCouponSectionUi();
      });
    }
    var closePromoSheetBtn = document.getElementById("btnClosePromoSheet");
    if (closePromoSheetBtn && !closePromoSheetBtn.__bound) {
      closePromoSheetBtn.__bound = true;
      closePromoSheetBtn.addEventListener("click", function() {
        isPromoCollapseOpen = false;
        renderCouponSectionUi();
      });
    }

    var appliedBarEl = document.getElementById("checkoutAppliedCouponBar");
    if (appliedBarEl && !appliedBarEl.__bound) {
      appliedBarEl.__bound = true;
      appliedBarEl.style.cursor = "pointer";
      appliedBarEl.addEventListener("click", function(e) {
        if (e.target && e.target.closest && e.target.closest("#btnDeselectAppliedCoupon")) return;
        togglePromoCollapse();
      });
    }

    var toggleBtn = document.getElementById("btnTogglePromoForm");
        var collapseContent = document.getElementById("checkoutPromoCollapseContent");
        if (toggleBtn && collapseContent && collapseContent.style.display === "none") {
          toggleBtn.click();
        }
      });
    }
    var checkoutStickyToggleBtnEl = document.getElementById("checkoutStickyToggleBtn");
    if (checkoutStickyToggleBtnEl) {
      checkoutStickyToggleBtnEl.addEventListener("pointerdown", function (e) {
        e.preventDefault();
      });
      checkoutStickyToggleBtnEl.addEventListener("click", function () {
        var bar = document.getElementById("checkoutMobileStickyBar");
        var bd = document.getElementById("checkoutStickyBreakdown");
        if (!bar || !bd) return;
        var isExpanded = bar.classList.toggle("is-expanded");
        bd.style.display = isExpanded ? "flex" : "none";
        checkoutStickyToggleBtnEl.setAttribute("aria-expanded", isExpanded ? "true" : "false");
      });
    }
    var checkoutStickySubmitBtnEl = document.getElementById("checkoutStickySubmitBtn");
    if (checkoutStickySubmitBtnEl) {
      checkoutStickySubmitBtnEl.addEventListener("pointerdown", function (e) {
        e.preventDefault();
      });
      checkoutStickySubmitBtnEl.addEventListener("click", function () {
        var emailVal = quickEmail ? quickEmail.value.trim().toLowerCase() : "";
        var emailErr = typeof getEmailValidationError === "function" ? getEmailValidationError(emailVal) : "";
        if (emailErr) {
          if (quickEmail) {
            if (typeof scrollInputIntoVisibleCenter === "function") {
              scrollInputIntoVisibleCenter(quickEmail, true);
            }
            try {
              quickEmail.focus({ preventScroll: true });
            } catch (e) {
              quickEmail.focus();
            }
            window.setTimeout(function () {
              if (typeof scrollInputIntoVisibleCenter === "function") {
                scrollInputIntoVisibleCenter(quickEmail, true, true);
              }
            }, 340);
            quickEmail.classList.remove("is-attention-pulse");
            void quickEmail.offsetWidth;
            quickEmail.classList.add("is-attention-pulse");
            window.setTimeout(function () { quickEmail.classList.remove("is-attention-pulse"); }, 2200);
          }
          showToast(emailVal ? emailErr : "Vui lòng nhập Gmail để nhận file");
          return;
        }
        handleQuickBuySubmit();
      });
    }

    if (openMobileMenuBtn && mobileNavDrawer) {
      openMobileMenuBtn.addEventListener("click", function () {
        mobileNavDrawer.classList.add("is-open");
        document.body.classList.add("drawer-open");
      });
    }
    if (closeMobileMenuBtn && mobileNavDrawer) {
      closeMobileMenuBtn.addEventListener("click", function () {
        mobileNavDrawer.classList.remove("is-open");
        document.body.classList.remove("drawer-open");
      });
    }

    var elCheckoutButton = document.getElementById("checkoutButton");
    if (elCheckoutButton) elCheckoutButton.addEventListener("click", openCheckout);

    if (checkoutBackBtn) {
      checkoutBackBtn.addEventListener("click", function () {
        if (!checkoutModal.classList.contains("has-active-order")) {
          var isPlanCheckout = false;
          try {
            isPlanCheckout = Boolean(new URLSearchParams(window.location.search).get("plan"));
          } catch (e) {}
          if (isPlanCheckout) {
            window.location.href = "/";
            return;
          }
          closeCheckout();
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        checkoutModal.classList.remove("has-active-order");
        setCheckoutCustomerConfirmed(false);
        checkoutModal.scrollTop = 0;
      });
    }
    if (btnEditCheckoutCustomer) {
      btnEditCheckoutCustomer.addEventListener("click", function () {
        setCheckoutCustomerConfirmed(false);
        checkoutModal.classList.remove("has-active-order");
        if (quickEmail) quickEmail.focus();
      });
    }

    var checkoutNavBrand = document.getElementById("checkoutNavBrand");
    if (checkoutNavBrand) {
      checkoutNavBrand.addEventListener("click", function () {
        closeCheckout();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll(".checkout-nav-home-link"), function (link) {
      link.addEventListener("click", function () {
        closeCheckout();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll(".checkout-nav-catalog-link"), function (link) {
      link.addEventListener("click", function () {
        closeCheckout();
        var cat = document.getElementById("catalog");
        if (cat) cat.scrollIntoView({ behavior: "smooth" });
      });
    });

    var detailNavBrand = document.getElementById("detailNavBrand");
    if (detailNavBrand) {
      detailNavBrand.addEventListener("click", function () {
        closeDetail();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll(".detail-nav-home-link"), function (link) {
      link.addEventListener("click", function () {
        closeDetail();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll(".detail-nav-catalog-link"), function (link) {
      link.addEventListener("click", function () {
        closeDetail();
        var cat = document.getElementById("catalog");
        if (cat) cat.scrollIntoView({ behavior: "smooth" });
      });
    });

    var elBackToCart = document.getElementById("backToCart");
    if (elBackToCart) {
      elBackToCart.addEventListener("click", function () {
        closeCheckout();
        openCart();
      });
    }

    var elCloseDetail = document.getElementById("closeDetail");
    if (elCloseDetail) elCloseDetail.addEventListener("click", closeDetail);
    var elCloseDetailTop = document.getElementById("closeDetailTopBtn");
    if (elCloseDetailTop) elCloseDetailTop.addEventListener("click", closeDetail);

    var elCopyBankInfo = document.getElementById("copyBankInfo");
    if (elCopyBankInfo) elCopyBankInfo.addEventListener("click", copyTransferNote);

    var elConfirmPayment = document.getElementById("confirmPayment");
    if (elConfirmPayment) elConfirmPayment.addEventListener("click", handleConfirmPaymentClicked);

    if (saveQrBtn) saveQrBtn.addEventListener("click", saveQrImage);
    if (openBankBtn) openBankBtn.addEventListener("click", openBankPickerModal);
    if (closeBankPicker) closeBankPicker.addEventListener("click", closeBankPickerModal);
    if (bankGrid) bankGrid.addEventListener("click", handleBankItemClick);
    if (bankSearchInput) {
      bankSearchInput.addEventListener("input", function (e) {
        filterBankItems(e.target.value);
      });
    }
    if (copyBankNumberBtn) {
      copyBankNumberBtn.addEventListener("click", function () {
        var num = (bankNumber && bankNumber.textContent.trim()) || (document.getElementById("qrAccDisplay") ? document.getElementById("qrAccDisplay").textContent.trim() : "59215112002");
        copyTextToClipboard(num, copyBankNumberBtn, "Đã sao chép Số tài khoản");
      });
    }
    var copyBankAmountBtn = document.getElementById("copyBankAmountBtn");
    if (copyBankAmountBtn) {
      copyBankAmountBtn.addEventListener("click", function () {
        var bankAmt = document.getElementById("bankAmount") || document.getElementById("qrAmountDisplay");
        copyTextToClipboard(bankAmt ? bankAmt.textContent.replace(/[^\d]/g, "") : "", copyBankAmountBtn, "Đã sao chép Số tiền");
      });
    }
    if (copyTransferNoteBtn) {
      copyTransferNoteBtn.addEventListener("click", function () {
        var note = (bankTransferNote && bankTransferNote.textContent.trim()) || (document.getElementById("qrTransferNoteDisplay") ? document.getElementById("qrTransferNoteDisplay").textContent.trim() : "");
        copyTextToClipboard(note, copyTransferNoteBtn, "Đã sao chép Nội dung CK");
      });
    }
    if (loginButton) loginButton.addEventListener("click", openAuthModal);
    if (registerButton) registerButton.addEventListener("click", openRegisterModal);
    if (logoutButton) logoutButton.addEventListener("click", function () {
      closeUserMenu();
      signOutUser();
    });
    if (myPurchasesBtn) myPurchasesBtn.addEventListener("click", function () {
      closeUserMenu();
      openPurchases();
    });
    if (userMenuBtn) {
      userMenuBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleUserMenu();
      });
    }
    if (closePurchases) closePurchases.addEventListener("click", closePurchasesDrawer);
    if (closeAuth) closeAuth.addEventListener("click", closeAuthModal);
    if (btnGoogleLogin) btnGoogleLogin.addEventListener("click", signInWithGoogle);
    if (authToggleLink) authToggleLink.addEventListener("click", toggleAuthMode);
    if (authForm) authForm.addEventListener("submit", handleAuthSubmit);

    // Review Modal events
    if (closeReviewModal) closeReviewModal.addEventListener("click", closeReviewModalFn);
    if (cancelReviewBtn) cancelReviewBtn.addEventListener("click", closeReviewModalFn);
    var sheetHandleBar = document.querySelector("#reviewModal .sheet-handle-bar");
    if (sheetHandleBar) sheetHandleBar.addEventListener("click", closeReviewModalFn);
    if (reviewForm) reviewForm.addEventListener("submit", handleReviewSubmit);

    if (starRatingPicker) {
      starRatingPicker.addEventListener("click", function (event) {
        var starEl = event.target.closest(".star-pick");
        if (starEl) {
          var starVal = parseInt(starEl.getAttribute("data-star"), 10);
          setStarRating(starVal);
        }
      });
    }

    var tabAuthLogin = document.getElementById("tabAuthLogin");
    if (tabAuthLogin) {
      tabAuthLogin.addEventListener("click", function () {
        isRegisterMode = false;
        updateAuthUI();
      });
    }

    var tabAuthRegister = document.getElementById("tabAuthRegister");
    if (tabAuthRegister) {
      tabAuthRegister.addEventListener("click", function () {
        isRegisterMode = true;
        updateAuthUI();
      });
    }

    var toggleAuthPassVisibility = document.getElementById("toggleAuthPassVisibility");
    if (toggleAuthPassVisibility) {
      toggleAuthPassVisibility.addEventListener("click", function () {
        var authPass = document.getElementById("authPassword");
        if (!authPass) return;
        var isPass = authPass.type === "password";
        authPass.type = isPass ? "text" : "password";
        var eyeOpen = toggleAuthPassVisibility.querySelector(".eye-open");
        var eyeClosed = toggleAuthPassVisibility.querySelector(".eye-closed");
        if (eyeOpen) eyeOpen.style.display = isPass ? "none" : "block";
        if (eyeClosed) eyeClosed.style.display = isPass ? "block" : "none";
      });
    }

    // Unified Checkout events
    if (btnGoogleCheckout) btnGoogleCheckout.addEventListener("click", signInWithGoogleCheckout);
    // Exit-Intent button listeners
    var closeExitBtn = document.getElementById("closeExitIntentBtn");
    if (closeExitBtn) closeExitBtn.addEventListener("click", closeExitIntentModal);
    var dismissExitBtn = document.getElementById("btnDismissExitIntent");
    if (dismissExitBtn) dismissExitBtn.addEventListener("click", closeExitIntentModal);
    var applyExitBtn = document.getElementById("btnApplyExitIntentCoupon");
    if (applyExitBtn) applyExitBtn.addEventListener("click", applyExitIntentDiscount);

    // Initialize Exit-Intent / Mobile Return Retention triggers
    initExitIntentTriggers();

    if (quickBuyForm) {
      quickBuyForm.addEventListener("submit", handleQuickBuySubmit);
    }

    // Tự động nhận diện khách cũ khi nhập SĐT hoặc Email (Smart Returning Customer Detection)
    function checkAndApplyReturningMemberDiscount(sourceVal) {
      if (!sourceVal) return;
      if (isWebAppCart()) return;
      var rawVal = String(sourceVal).trim();
      if (!rawVal) return;

      // Đã áp mã MEMBER40 rồi thì thôi
      var isAlreadyMember = state.appliedCoupons && state.appliedCoupons.some(function(c) {
        return c.code === "MEMBER40" || c.code === "MEMBER30";
      });
      if (isAlreadyMember) return;

      // 1. Kiểm tra nhanh trong danh sách VIP đã lưu trên trình duyệt
      try {
        var vipList = JSON.parse(localStorage.getItem("filedilam_vip_identities") || "[]");
        var isLocalVip = vipList.some(function(id) {
          return id && (id.toLowerCase() === rawVal.toLowerCase() || (rawVal.length >= 9 && id.endsWith(rawVal.slice(-9))));
        });
        if (isLocalVip) {
          applyCoupon("MEMBER40", { silent: true }).then(function() {
            showToast("Chào mừng bạn quay lại! Đã kích hoạt Đặc quyền Thành viên (-40%)");
          });
          return;
        }
      } catch(e) {}

      // 2. Tra cứu nhanh trong Firestore orders (nếu Firestore online)
      if (typeof db !== "undefined" && db && db.collection) {
        var cleanPhoneVal = normalizePhone(rawVal) || rawVal;
        var isEmailVal = rawVal.includes("@") && rawVal.includes(".");

        var queryPromise = null;
        if (isEmailVal) {
          queryPromise = db.collection("orders").where("customer_email", "==", rawVal.toLowerCase()).where("status", "==", "PAID").limit(1).get();
        } else if (cleanPhoneVal && cleanPhoneVal.length >= 9) {
          queryPromise = db.collection("orders").where("customer_phone", "==", cleanPhoneVal).where("status", "==", "PAID").limit(1).get();
        }

        if (queryPromise) {
          queryPromise.then(function(snapshot) {
            if (snapshot && !snapshot.empty) {
              // Lưu vào danh sách VIP để lần sau không cần query lại
              try {
                localStorage.setItem("filedilam_member_vip", "MEMBER40");
                var vips = JSON.parse(localStorage.getItem("filedilam_vip_identities") || "[]");
                if (!vips.includes(rawVal)) vips.push(rawVal);
                localStorage.setItem("filedilam_vip_identities", JSON.stringify(vips));
              } catch(e) {}

              // Tự động áp dụng mã MEMBER40 vào giỏ hàng
              applyCoupon("MEMBER40", { silent: true }).then(function() {
                showToast("Chào mừng bạn quay lại! File Đi Làm đã tự động áp dụng Đặc quyền Thành viên (-40%)");
              });
            }
          }).catch(function(err) {
            console.warn("Returning customer lookup notice:", err);
          });
        }
      }
    }

    if (quickPhone) {
      quickPhone.addEventListener("blur", function() {
        checkAndApplyReturningMemberDiscount(quickPhone.value);
      });
      quickPhone.addEventListener("change", function() {
        checkAndApplyReturningMemberDiscount(quickPhone.value);
      });
    }

    if (quickEmail) {
      quickEmail.addEventListener("blur", function() {
        checkAndApplyReturningMemberDiscount(quickEmail.value);
      });
      quickEmail.addEventListener("change", function() {
        checkAndApplyReturningMemberDiscount(quickEmail.value);
      });
    }
    if (checkoutModal) {
      checkoutModal.addEventListener("touchstart", function(e) {
        var active = document.activeElement;
        if (!active) return;
        var tag = active.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") return;
        if (e.target && e.target.closest && e.target.closest("input, textarea, select, label, button, a")) return;
        active.blur();
      }, { passive: true });
    }
    if (btnQuickSubmit) {
      btnQuickSubmit.addEventListener("click", function (e) {
        // Prevent double trigger if submit fires, but ensure execution if submit is swallowed by Safari
        if (e && e.type === "click") {
          handleQuickBuySubmit(e);
        }
      });
    }
    if (quickToggleLink) quickToggleLink.addEventListener("click", toggleQuickMode);
    if (backToInfoBtn) backToInfoBtn.addEventListener("click", handleBackToInfo);

    var tabNewBuyer = document.getElementById("tabNewBuyer");
    if (tabNewBuyer) {
      tabNewBuyer.addEventListener("click", function () {
        isQuickLoginMode = false;
        updateQuickUI();
      });
    }

    var tabReturningBuyer = document.getElementById("tabReturningBuyer");
    if (tabReturningBuyer) {
      tabReturningBuyer.addEventListener("click", function () {
        isQuickLoginMode = true;
        updateQuickUI();
      });
    }

    var togglePassVisibility = document.getElementById("togglePassVisibility");
    if (togglePassVisibility) {
      togglePassVisibility.addEventListener("click", function () {
        if (!quickPassword) return;
        var isPass = quickPassword.type === "password";
        quickPassword.type = isPass ? "text" : "password";
        var eyeOpen = togglePassVisibility.querySelector(".eye-open");
        var eyeClosed = togglePassVisibility.querySelector(".eye-closed");
        if (eyeOpen) eyeOpen.style.display = isPass ? "none" : "block";
        if (eyeClosed) eyeClosed.style.display = isPass ? "block" : "none";
      });
    }

    // Package Upsell listeners (Step 1 cards & Step 2 pills)
    var elPkgStd = document.getElementById("pkgOptionStandard");
    var elPkgCoach = document.getElementById("pkgOptionCoaching");
    var elRadioStd = document.getElementById("radioPkgStandard");
    var elRadioCoach = document.getElementById("radioPkgCoaching");
    var elBtnSwitchStd = document.getElementById("btnSwitchPkgStandard");
    var elBtnSwitchCoach = document.getElementById("btnSwitchPkgCoaching");

    if (elPkgStd) elPkgStd.addEventListener("click", function() { setCheckoutPackage("standard", false); });
    if (elPkgCoach) elPkgCoach.addEventListener("click", function() { setCheckoutPackage("coaching", false); });
    if (elRadioStd) elRadioStd.addEventListener("change", function() { setCheckoutPackage("standard", false); });
    if (elRadioCoach) elRadioCoach.addEventListener("change", function() { setCheckoutPackage("coaching", false); });
    if (elBtnSwitchStd) elBtnSwitchStd.addEventListener("click", function() { setCheckoutPackage("standard", true); });
    if (elBtnSwitchCoach) elBtnSwitchCoach.addEventListener("click", function() { setCheckoutPackage("coaching", true); });

    if (detailModal) {
      detailModal.addEventListener("click", function (event) {
        if (event.target === detailModal) {
          closeDetail();
        }
      });
    }

        // Fullpage Checkout: Khóa không cho đóng khi bấm vào nền hoặc khoảng trống
    if (checkoutModal) {
      checkoutModal.addEventListener("click", function (event) {
        // Trang thanh toán chỉ đóng qua điều hướng rõ ràng.
      });
    }

    window.addEventListener("popstate", function () {
      var directParam = parseProductDirectHash(window.location.hash);
      if (directParam) {
        checkAndHandleDirectProductHash();
      } else {
        if (detailModal && detailModal.classList.contains("is-open")) {
          closeDetail(true);
        }
        clearProductHashFromUrl();
      }

      if (window.location.hash === "#thanh-toan") {
        openCheckout(true);
      } else if (checkoutModal && checkoutModal.classList.contains("is-open")) {
        closeCheckout(true);
      }
    });

    window.addEventListener("hashchange", function () {
      var param = parseProductDirectHash(window.location.hash);
      if (param) {
        checkAndHandleDirectProductHash();
      } else {
        if (detailModal && detailModal.classList.contains("is-open")) {
          closeDetail(true);
        }
      }
    });
    
    if (authModal) {
      authModal.addEventListener("click", function (event) {
        if (event.target === authModal) {
          closeAuthModal();
        }
      });
    }

    if (bankPickerModal) {
      bankPickerModal.addEventListener("click", function (event) {
        if (event.target === bankPickerModal) {
          closeBankPickerModal();
        }
      });
    }

    if (reviewModal) {
      reviewModal.addEventListener("click", function (event) {
        if (event.target === reviewModal) {
          closeReviewModalFn();
        }
      });
    }

    // Đóng drawer và dropdown khi click ra ngoài
    document.addEventListener("click", function (event) {
      if (userProfile && userProfile.classList.contains("is-open")) {
        if (!userProfile.contains(event.target)) {
          closeUserMenu();
        }
      }
      if (purchasesDrawer && purchasesDrawer.classList.contains("is-open")) {
        if (!purchasesDrawer.contains(event.target) && !event.target.closest("#myPurchasesBtn") && !event.target.closest("#btnSuccessViewPurchases")) {
          closePurchasesDrawer();
        }
      }
      if (mobileNavDrawer && mobileNavDrawer.classList.contains("is-open")) {
        if (!mobileNavDrawer.contains(event.target) && !event.target.closest("#openMobileMenu")) {
          mobileNavDrawer.classList.remove("is-open");
          document.body.classList.remove("drawer-open");
        }
      }
      if (cartDrawer && cartDrawer.classList.contains("is-open")) {
        if (
          !cartDrawer.contains(event.target) &&
          !event.target.closest("#openCartNav") &&
          !event.target.closest("#openCartButton") &&
          !event.target.closest("[data-cart-id]") &&
          !event.target.closest("#detailAddToCart") &&
          !event.target.closest("#cartFab")
        ) {
          closeCart();
        }
      }
    });

    // Tự động kiểm tra đơn hàng và phục hồi màn hình thanh toán khi khách quay lại trình duyệt
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") {
        checkActiveOrderOnResume();
        if (!checkoutModal || !checkoutModal.classList.contains("is-open")) {
          restoreActiveOrderModal();
        }
      }
    });

    window.addEventListener("focus", function () {
      checkActiveOrderOnResume();
      if (!checkoutModal || !checkoutModal.classList.contains("is-open")) {
        restoreActiveOrderModal();
      }
    });

    var btnResumeOrder = document.getElementById("btnResumeOrder");
    if (btnResumeOrder) {
      btnResumeOrder.addEventListener("click", function () {
        restoreActiveOrderModal({ force: true });
      });
    }

    // Hỗ trợ tự động áp mã, thêm sản phẩm và điền sẵn thông tin từ Email (?add=...&coupon=...&email=...&name=...&phone=...)
    var hasAutoAddParam = false;
    try {
      var urlP = new URLSearchParams(window.location.search);
      var autoAdd = urlP.get("add");
      var autoCoupon = urlP.get("coupon");
      var autoEmail = urlP.get("email");
      var autoName = urlP.get("name");
      var autoPhone = urlP.get("phone");

      if (autoCoupon && String(autoCoupon).trim()) {
        var cleanAC = String(autoCoupon).trim().toUpperCase();
        setUrlAutoCoupon(cleanAC);
        if (cleanAC === "MEMBER40" || cleanAC === "MEMBER30") {
          try { localStorage.setItem("filedilam_member_vip", cleanAC); } catch(e) {}
        }
      } else {
        // Tự động nhận diện nếu trình duyệt này đã từng là thành viên VIP
        try {
          var vipMemberCode = localStorage.getItem("filedilam_member_vip");
          if (vipMemberCode && !getActiveUrlAutoCoupon()) {
            setUrlAutoCoupon(vipMemberCode);
          }
        } catch(e) {}
      }
      if (autoName || autoEmail || autoPhone) {
        var prefillProfile = saveUrlPrefillProfile(autoName, autoEmail, autoPhone);
        if (prefillProfile) {
          state.profile = Object.assign({}, state.profile || {}, prefillProfile);
        }
      }

      // Nếu có ?plan=... (nâng gói Web App SaaS từ / hoặc bảng giá) -> mở thẳng Thanh toán VietQR tự kích hoạt gói
      var autoPlan = urlP.get("plan");
      var autoIndustry = urlP.get("industry") || "all_industries";
      if (autoPlan && String(autoPlan).trim()) {
        var normPlanKey = String(autoPlan).trim().toLowerCase().replace(/^webapp_plan_/, "");
        var planSkuId = "webapp_plan_" + normPlanKey;
        var planProd = getWebAppPlanProduct(planSkuId, autoIndustry);
        if (planProd) {
          hasAutoAddParam = true;
          state.cart = [{ productId: planProd.id, quantity: 1 }];
          persistCart();
          renderCart();
          setTimeout(function () {
            openCheckout(true);
            showToast("Đã chọn " + planProd.name + ". Quét VietQR để kích hoạt tự động!");
          }, 120);
        }
      }

      // Nếu có ?add=... -> Chờ dữ liệu sản phẩm sẵn sàng, thêm vào giỏ, áp mã và mở thẳng màn hình thanh toán!
      if (!hasAutoAddParam && autoAdd && String(autoAdd).trim()) {
        hasAutoAddParam = true;
        initAutoAddCheckout(String(autoAdd).trim(), autoCoupon ? String(autoCoupon).trim().toUpperCase() : "");
      }
    } catch(e) {
      console.warn("Could not parse 1-click checkout params:", e);
    }

    // Treo màn hình thanh toán nếu khách có đơn hàng PENDING còn hiệu lực khi vừa tải trang (không đè lên luồng 1-click ?add=...)
    if (!hasAutoAddParam) {
      restoreActiveOrderModal();
    }

    // Hỗ trợ tự động đăng nhập 1-chạm bằng Magic Link (?magic=token) và mở File của tôi
    try {
      var urlParams = new URLSearchParams(window.location.search);
      var magicToken = urlParams.get("magic");
      if (magicToken && typeof firebase !== 'undefined' && firebase.auth) {
        showToast("Đang xác thực đăng nhập 1 chạm...");
        firebase.auth().signInWithCustomToken(magicToken)
          .then(function(userCred) {
            showToast("Đăng nhập thành công!");
            // Xóa param ?magic trên URL để bảo mật và sạch URL
            if (window.history && window.history.replaceState) {
              window.history.replaceState({}, document.title, window.location.pathname + "?tab=my-files");
            }
            setTimeout(function() {
              openPurchases();
            }, 600);
          })
          .catch(function(err) {
            console.error("Magic login failed:", err);
            showToast("Link đăng nhập đã hết hạn hoặc không hợp lệ.");
          });
      } else if (urlParams.get("tab") === "my-files" || urlParams.get("view") === "purchases") {
        // Drawer File của tôi đã được loại bỏ do file tự động gửi trực tiếp về email
      }
    } catch(e) {}
  }

  function toggleUserMenu() {
    if (!userProfile) return;
    var isOpen = userProfile.classList.contains("is-open");
    if (isOpen) {
      closeUserMenu();
    } else {
      userProfile.classList.add("is-open");
      if (userMenuBtn) userMenuBtn.setAttribute("aria-expanded", "true");
    }
  }

  function closeUserMenu() {
    if (!userProfile) return;
    userProfile.classList.remove("is-open");
    if (userMenuBtn) userMenuBtn.setAttribute("aria-expanded", "false");
  }

  function initAuth() {
    if (typeof firebase !== 'undefined' && firebase.auth) {
      firebase.auth().onAuthStateChanged(function(user) {
        if (user) {
          state.user = user;
          document.body.classList.add("is-logged-in");
          document.body.classList.remove("is-logged-out");
          if (registerButton) registerButton.style.display = "none";
          if (loginButton) loginButton.style.display = "none";
          // Chỉ hiển thị menu tài khoản trên Topbar nếu là tài khoản ADMIN
          var ADMIN_EMAILS = ['huynhkiencam151102@gmail.com', 'kiencam.work@gmail.com'];
          var isAdminUser = !!(user.email && ADMIN_EMAILS.indexOf(String(user.email).trim().toLowerCase()) !== -1);
          if (isAdminUser) {
            try { localStorage.setItem('filedilam_is_admin_device', 'true'); } catch (e) {}
          }
          if (userProfile) {
            if (userProfile) userProfile.style.display = "none";
          }
          if (purchasesDrawer && purchasesDrawer.classList.contains("is-open")) {
            loadMyPurchases();
          }
          
          var adminBtn = document.getElementById("adminDashboardBtn");
          if (adminBtn) {
            if (isAdminUser) {
              document.body.classList.add("is-admin");
              adminBtn.style.display = "flex";
            } else {
              document.body.classList.remove("is-admin");
              adminBtn.style.display = "none";
            }
          }
          
          loadProfile().then(function (profile) {
            var urlPrefill = getUrlPrefillProfile();
            if (urlPrefill) {
              state.profile = Object.assign({}, state.profile || {}, urlPrefill);
              profile = state.profile;
              if (checkoutModal && checkoutModal.classList.contains("is-open")) {
                if (quickName && urlPrefill.full_name && !quickName.value) quickName.value = urlPrefill.full_name;
                if (quickPhone && urlPrefill.phone && !quickPhone.value) quickPhone.value = urlPrefill.phone;
                if (quickEmail && urlPrefill.email && (!quickEmail.value || quickEmail.value.indexOf("@khachhang.filedilam.vn") !== -1)) {
                  quickEmail.value = urlPrefill.email;
                }
              }
            }
            var displayId = (profile && profile.phone) ||
              (user.email && user.email.indexOf("@khachhang.filedilam.vn") !== -1
                ? user.email.replace("@khachhang.filedilam.vn", "")
                : (user.displayName || user.email));
            if (userNameDisplay) userNameDisplay.textContent = displayId;
            if (userDropdownEmail) userDropdownEmail.textContent = user.email || displayId;
            checkActiveOrderOnResume();
            if (!checkoutModal || !checkoutModal.classList.contains("is-open")) {
              restoreActiveOrderModal();
            }
          });
        } else {
          state.user = null;
          state.profile = getUrlPrefillProfile();
          document.body.classList.remove("is-logged-in");
          document.body.classList.add("is-logged-out");
          closeUserMenu();
          if (registerButton) registerButton.style.display = "none";
          if (loginButton) loginButton.style.display = "none";
          if (userProfile) if (userProfile) userProfile.style.display = "none";
          closePurchasesDrawer();
        }
      });
    }
  }

  function openAuthModal() {
    isRegisterMode = false;
    updateAuthUI();
    if (authModal) {
      authModal.classList.add("is-open");
      authModal.setAttribute("aria-hidden", "false");
      document.body.classList.add("drawer-open");
    }
  }

  function openRegisterModal() {
    isRegisterMode = true;
    updateAuthUI();
    if (authModal) {
      authModal.classList.add("is-open");
      authModal.setAttribute("aria-hidden", "false");
      document.body.classList.add("drawer-open");
    }
  }

  function closeAuthModal() {
    if (authModal) {
      authModal.classList.remove("is-open");
      authModal.setAttribute("aria-hidden", "true");
    }
    unlockBodyIfNeeded();
  }

  function toggleAuthMode(e) {
    if (e) e.preventDefault();
    isRegisterMode = !isRegisterMode;
    updateAuthUI();
  }

  function updateAuthUI() {
    var title = document.getElementById("authModalTitle");
    var submitBtn = document.getElementById("authSubmitBtn");
    var toggleText = document.getElementById("authToggleText");
    var toggleLink = document.getElementById("authToggleLink");
    var accountLabel = document.getElementById("authAccountLabel");
    var passLabel = document.getElementById("authPasswordLabel");
    var passInput = document.getElementById("authPassword");
    var tabLogin = document.getElementById("tabAuthLogin");
    var tabRegister = document.getElementById("tabAuthRegister");

    if (tabLogin && tabRegister) {
      if (isRegisterMode) {
        tabLogin.classList.remove("active");
        tabRegister.classList.add("active");
      } else {
        tabLogin.classList.add("active");
        tabRegister.classList.remove("active");
      }
    }

    if (isRegisterMode) {
      if (title) title.textContent = "Đăng ký tài khoản";
      if (submitBtn) submitBtn.textContent = "Đăng ký tài khoản";
      if (toggleText) toggleText.textContent = "Đã có tài khoản?";
      if (toggleLink) toggleLink.textContent = "Đăng nhập ngay";
      if (accountLabel) accountLabel.innerHTML = 'Số điện thoại / Zalo <span class="req">*</span>';
      if (passLabel) passLabel.innerHTML = 'Mật khẩu tự chọn <span class="req">*</span>';
      if (passInput) passInput.placeholder = "Tối thiểu 6 ký tự để tải lại file sau";
      if (authPhoneGroup) authPhoneGroup.style.display = "none";
    } else {
      if (title) title.textContent = "Đăng nhập tài khoản";
      if (submitBtn) submitBtn.textContent = "Đăng nhập";
      if (toggleText) toggleText.textContent = "Chưa có tài khoản?";
      if (toggleLink) toggleLink.textContent = "Đăng ký ngay";
      if (accountLabel) accountLabel.innerHTML = 'Số điện thoại hoặc Email <span class="req">*</span>';
      if (passLabel) passLabel.innerHTML = 'Mật khẩu <span class="req">*</span>';
      if (passInput) passInput.placeholder = "Nhập mật khẩu";
      if (authPhoneGroup) authPhoneGroup.style.display = "none";
    }
  }

  function identifierToAuthEmail(identifier) {
    var val = String(identifier || "").trim();
    if (!val) return "";
    if (val.indexOf("@") !== -1) {
      return val.toLowerCase();
    }
    var phone = normalizePhone(val);
    return phone ? phone + "@khachhang.filedilam.vn" : val;
  }

  function handleAuthSubmit(e) {
    e.preventDefault();
    var identifier = document.getElementById("authEmail").value.trim();
    var password = document.getElementById("authPassword").value;
    var authEmail = identifierToAuthEmail(identifier);
    var phone = isValidPhone(identifier) ? normalizePhone(identifier) : "";
    
    if (typeof firebase === 'undefined' || !firebase.auth) {
      showToast("Đang tải dữ liệu. Vui lòng thử lại sau.");
      return;
    }

    var auth = firebase.auth();
    var submitBtn = document.getElementById("authSubmitBtn");
    submitBtn.disabled = true;

    if (isRegisterMode) {
      if (!isValidPhone(phone) && identifier.indexOf("@") === -1) {
        showToast("Vui lòng nhập đúng số điện thoại (9–11 số) hoặc Email.");
        submitBtn.disabled = false;
        return;
      }
      auth.createUserWithEmailAndPassword(authEmail, password)
        .then(function(result) {
          state.user = result.user;
          closeAuthModal();
          showToast("Đăng ký thành công!");
          saveProfile({ email: authEmail, phone: phone, auth_provider: "password" });
        })
        .catch(function(error) {
          showToast(authErrorMessage(error, "register"));
        })
        .finally(function() {
          submitBtn.disabled = false;
        });
    } else {
      auth.signInWithEmailAndPassword(authEmail, password)
        .then(function(result) {
          showToast("Đăng nhập thành công!");
          closeAuthModal();
          if (isAdminEmail(result.user && result.user.email)) {
            window.location.href = './admin.html';
          }
        })
        .catch(function(error) {
          showToast("Sai số điện thoại/email hoặc mật khẩu.");
        })
        .finally(function() {
          submitBtn.disabled = false;
        });
    }
  }

  function authErrorMessage(error, mode) {
    var code = error && error.code ? String(error.code) : "";
    if (code.indexOf("email-already-in-use") !== -1) return "Số điện thoại/Email này đã có tài khoản. Hãy bấm Đăng nhập.";
    if (code.indexOf("invalid-email") !== -1) return "Số điện thoại hoặc Email chưa đúng định dạng.";
    if (code.indexOf("weak-password") !== -1) return "Mật khẩu cần ít nhất 6 ký tự.";
    if (code.indexOf("operation-not-allowed") !== -1) return "Đăng ký đang tạm khóa. Vui lòng dùng Google.";
    if (code.indexOf("network-request-failed") !== -1) return "Mạng đang gián đoạn. Vui lòng thử lại.";
    return mode === "register" ? "Chưa thể đăng ký. Vui lòng thử lại hoặc dùng Google." : "Chưa thể đăng nhập.";
  }

  function signInWithGoogle() {
    if (typeof firebase !== 'undefined' && firebase.auth) {
      var provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      firebase.auth().signInWithPopup(provider).then(function(result) {
        state.user = result.user;
        closeAuthModal();
        if (isAdminEmail(result.user && result.user.email)) {
          window.location.href = './admin.html';
          return;
        }
        return loadProfile();
      }).catch(function(error) {
        console.error("Google signIn error:", error);
        if (error.code === 'auth/popup-blocked') {
          showToast("Trình duyệt đang chặn cửa sổ đăng nhập. Vui lòng cho phép popup.");
        } else if (error.code === 'auth/cancelled-popup-request' || error.code === 'auth/popup-closed-by-user') {
          // Người dùng chủ động đóng popup
        } else if (error.code === 'auth/unauthorized-domain') {
          showToast("Tên miền chưa được cấp phép trong Firebase Auth (Authorized domains).");
        } else {
          showToast("Đăng nhập thất bại: " + (error.message || error.code));
        }
      });
    } else {
      showToast("Đang tải dữ liệu. Vui lòng thử lại sau.");
    }
  }

  function signOutUser() {
    if (typeof firebase !== 'undefined' && firebase.auth) {
      firebase.auth().signOut();
    }
  }

  function apiUrl(path) {
    var host = (typeof window !== "undefined" && window.location && window.location.hostname) || "";
    if (host === "filedilam.web.app" || host === "filedilam.firebaseapp.com") {
      return "/api" + path;
    }
    return "https://us-central1-filedilam.cloudfunctions.net/api" + path;
  }

  function getOrderStatusUrl(orderId) {
    var email = (state.profile && state.profile.email) || (state.user && state.user.email) || "";
    if (email && email.indexOf("@khachhang.filedilam.vn") === -1) {
      return "/orders/" + encodeURIComponent(orderId) + "?email=" + encodeURIComponent(email.trim().toLowerCase());
    }
    return "/orders/" + encodeURIComponent(orderId);
  }

  function authFetch(path, options) {
    if (!state.user) return Promise.reject(new Error("AUTH_REQUIRED"));
    var tokenPromise = typeof state.user.getIdToken === "function"
      ? state.user.getIdToken()
      : Promise.resolve("");
    return tokenPromise.then(function(token) {
      var request = Object.assign({}, options || {});
      var headers = Object.assign({}, request.headers || {}, {
        "Content-Type": "application/json"
      });
      if (token) {
        headers["Authorization"] = "Bearer " + token;
      }
      request.headers = headers;
      return fetch(apiUrl(path), request).catch(function(netErr) {
        return new Promise(function(resolve, reject) {
          setTimeout(function() {
            fetch(apiUrl(path), request).then(resolve, reject);
          }, 500);
        });
      });
    }).then(function(response) {
      if (!response.ok) {
        return response.text().then(function(message) {
          var errText = message || "REQUEST_FAILED";
          try {
            var parsed = JSON.parse(message);
            if (parsed && (parsed.error || parsed.message)) {
              errText = parsed.error || parsed.message;
            }
          } catch (e) {}
          throw new Error(errText);
        });
      }
      return response.json();
    });
  }

  // --- REAL-TIME WEB BEHAVIOR & CART TELEMETRY TRACKER ---
  var telemetrySessionId = null;
  var telemetrySource = "direct";
  var telemetryLastActiveTime = Date.now();
  var telemetryDwellTimer = null;

  var ADMIN_EMAILS_LIST = ["huynhkiencam151102@gmail.com", "kiencam.work@gmail.com"];
  function isAdminEmail(email) {
    return !!(email && ADMIN_EMAILS_LIST.indexOf(String(email).trim().toLowerCase()) !== -1);
  }

  function isAdminVisitor() {
    try {
      // 1. Explicit admin device flag
      if (localStorage.getItem("filedilam_is_admin_device") === "true") return true;

      // 2. URL parameter bypass (e.g. ?admin=1 or ?admin_bypass=1)
      var urlP = new URLSearchParams(window.location.search);
      if (urlP.get("admin") === "1" || urlP.get("admin_bypass") === "1" || urlP.get("test") === "admin") {
        try { localStorage.setItem("filedilam_is_admin_device", "true"); } catch (e) {}
        return true;
      }

      // 3. User email in in-memory state
      if (state.user && isAdminEmail(state.user.email)) return true;

      // 4. Synchronously inspect localStorage for cached Firebase Auth credentials
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && (k.indexOf("firebase:authUser") !== -1 || k.indexOf("authUser") !== -1)) {
          var val = localStorage.getItem(k);
          if (val && ADMIN_EMAILS_LIST.some(function(em) { return val.indexOf(em) !== -1; })) {
            try { localStorage.setItem("filedilam_is_admin_device", "true"); } catch (e) {}
            return true;
          }
        }
      }

      // 5. Hostname check
      var host = window.location.hostname;
      if (host === "localhost" || host === "127.0.0.1") return true;
    } catch (e) {}
    return false;
  }

  function initTelemetry() {
    try {
      if (isAdminVisitor()) return; // Loai tru hoan toan thiet bi va tai khoan Admin

      var hasExecuted = false;
      function runTelemetry() {
        if (hasExecuted) return;
        hasExecuted = true;
        if (isAdminVisitor()) return;

        telemetrySessionId = sessionStorage.getItem("filedilam_sess_id");
        var isNewSession = false;
        if (!telemetrySessionId) {
          telemetrySessionId = "sess_" + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
          sessionStorage.setItem("filedilam_sess_id", telemetrySessionId);
          isNewSession = true;
        }

        var urlParams = new URLSearchParams(window.location.search);
        var utmSource = urlParams.get("utm_source") || urlParams.get("ref") || urlParams.get("channel") || "";
        if (utmSource) {
          telemetrySource = utmSource.toLowerCase();
          sessionStorage.setItem("filedilam_source", telemetrySource);
        } else {
          var savedSource = sessionStorage.getItem("filedilam_source");
          if (savedSource) {
            telemetrySource = savedSource;
          } else {
            var ref = (document.referrer || "").toLowerCase();
            if (ref.indexOf("tiktok.com") !== -1 || ref.indexOf("tiktok") !== -1) {
              telemetrySource = "tiktok";
            } else if (ref.indexOf("facebook.com") !== -1 || ref.indexOf("fb.com") !== -1) {
              telemetrySource = "facebook";
            } else if (ref.indexOf("zalo") !== -1) {
              telemetrySource = "zalo";
            } else if (ref.indexOf("youtube.com") !== -1 || ref.indexOf("youtu.be") !== -1) {
              telemetrySource = "youtube";
            } else if (ref && ref.indexOf(window.location.hostname) === -1) {
              telemetrySource = "referral";
            } else {
              telemetrySource = "direct";
            }
            sessionStorage.setItem("filedilam_source", telemetrySource);
          }
        }

        sendTelemetry({
          type: "page_view",
          session_id: telemetrySessionId,
          is_new_session: isNewSession,
          source: telemetrySource,
          path: window.location.pathname
        });

        var telemetrySessionStart = Date.now();
        var telemetryDwellSent = false;

        function recordDwellTelemetry() {
          if (telemetryDwellSent) return;
          var elapsedSec = Math.round((Date.now() - telemetrySessionStart) / 1000);
          if (elapsedSec >= 2 && elapsedSec <= 1800) {
            telemetryDwellSent = true;
            sendTelemetry({
              type: "dwell_time",
              session_id: telemetrySessionId,
              seconds: elapsedSec,
              source: telemetrySource
            });
          }
        }

        document.addEventListener("visibilitychange", function() {
          if (document.visibilityState === "hidden") {
            recordDwellTelemetry();
          } else if (document.visibilityState === "visible") {
            telemetryDwellSent = false;
            telemetrySessionStart = Date.now();
          }
        });

        window.addEventListener("pagehide", function() {
          recordDwellTelemetry();
        });

        window.addEventListener("beforeunload", function() {
          recordDwellTelemetry();
        });
      }

      // Doi Firebase Auth kiem tra xem co phai Admin email khong truoc khi khoi tao
      if (typeof firebase !== 'undefined' && firebase.auth) {
        var unsub = firebase.auth().onAuthStateChanged(function(u) {
          if (unsub) { unsub(); unsub = null; }
          if (u && isAdminEmail(u.email)) {
            try { localStorage.setItem("filedilam_is_admin_device", "true"); } catch(e){}
            return; // TUYET DOI KHONG TRACK ADMIN!
          }
          runTelemetry();
        });
        setTimeout(function() {
          if (unsub) { unsub(); unsub = null; }
          runTelemetry();
        }, 1200);
      } else {
        runTelemetry();
      }
    } catch (e) {
      console.warn("Telemetry init skipped:", e);
    }
  }

  function sendTelemetry(payload) {
    try {
      if (isAdminVisitor()) return; // Khong gui tracking tu may Admin
      var endpoint = apiUrl("/track");
      var bodyStr = JSON.stringify(payload);
      if (typeof window.fetch === "function") {
        fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: bodyStr,
          keepalive: true
        }).catch(function() {});
      } else if (navigator.sendBeacon) {
        var blob = new Blob([bodyStr], { type: "application/json" });
        navigator.sendBeacon(endpoint, blob);
      }
    } catch (e) {}
  }

  function setUserFlow(flow) {
    try {
      if (flow === "flow_1" || flow === "flow_2" || flow === "flow_3") {
        localStorage.setItem("filedilam_user_flow", flow);
      }
    } catch (e) {}
  }

  function getUserFlow() {
    try {
      var f = localStorage.getItem("filedilam_user_flow");
      return (f === "flow_1" || f === "flow_2" || f === "flow_3") ? f : "";
    } catch (e) {
      return "";
    }
  }

  function trackCartEvent(eventType, prodId, extraPayload) {
    try {
      if (isAdminVisitor()) return; // Khong ghi nhan gio hang thu nghiem cua Admin
      var prod = prodId ? getProductById(prodId) : null;
      var cartItems = (state.cart || []).map(function(item) {
        var p = getProductById(item.productId);
        return {
          product_id: item.productId,
          product_name: p ? p.name : "",
          quantity: item.quantity,
          price: p ? p.price : 0
        };
      });
      var payload = Object.assign({
        type: eventType,
        session_id: telemetrySessionId,
        product_id: prodId || (cartItems[0] ? cartItems[0].product_id : ""),
        product_name: prod ? prod.name : (cartItems[0] ? cartItems[0].product_name : ""),
        cart_total: getCartTotal(),
        items: cartItems,
        source: telemetrySource
      }, extraPayload || {});
      sendTelemetry(payload);
    } catch (e) {}
  }


  // (Legacy #fdlImgLightbox removed - unified into #detailImageLightbox below)

  // --- DO LUONG NUT BAM & THOI GIAN TUNG MAN HINH ---
  var _currentScreen = "home";
  var _screenEnterTime = Date.now();

  function flushScreenDwell(nextScreen) {
    try {
      if (isAdminVisitor()) return;
      var now = Date.now();
      var sec = Math.round((now - _screenEnterTime) / 1000);
      if (sec >= 2 && sec <= 1800) {
        sendTelemetry({
          type: "screen_dwell",
          session_id: telemetrySessionId,
          screen: _currentScreen,
          seconds: sec,
          source: telemetrySource
        });
      }
      if (nextScreen) {
        _currentScreen = nextScreen;
        _screenEnterTime = now;
      }
    } catch (e) {}
  }

  window.addEventListener("pagehide", function() { flushScreenDwell(); });

  document.addEventListener("click", function(e) {
    try {
      if (isAdminVisitor()) return;
      var btn = e.target && e.target.closest ? e.target.closest("button, a") : null;
      if (!btn) return;
      var key = "";
      if (btn.id === "detailAddToCart" || btn.id === "detailStickyAddToCart") key = "them_gio_chi_tiet";
      else if (btn.id === "detailBuyNow" || btn.id === "detailStickyBuyNow") key = "mua_ngay_chi_tiet";
      else if (btn.hasAttribute("data-cart-id")) key = "them_gio_trang_chu";
      else if (btn.hasAttribute("data-buy-now-id")) key = "mua_ngay_trang_chu";
      else if (btn.id === "openCartButton" || btn.id === "openCartNav" || btn.id === "cartFab" || btn.id === "openCartFromDetail" || btn.id === "floatingCartOpenBtn" || btn.id === "floatingCartBar") key = "mo_gio_hang";
      else if (btn.id === "checkoutButton" || btn.id === "confirmOrderBtn") key = "xac_nhan_tao_don";
      else if (btn.id === "applyCouponBtn") key = "ap_ma_giam_gia";
      else if (btn.id === "copyDetailLinkBtn" || (btn.textContent && btn.textContent.indexOf("Sao chép link") !== -1)) key = "sao_chep_link";
      else if (btn.tagName === "A" && btn.href && btn.href.indexOf("zalo") !== -1) key = "nhan_zalo";
      else if (btn.hasAttribute("data-cat-id")) key = "chon_danh_muc";
      else if (btn.textContent && btn.textContent.indexOf("Hỏi đáp") !== -1) key = "hoi_dap";
      else if (btn.textContent && btn.textContent.indexOf("Thiết kế file riêng") !== -1) key = "thiet_ke_rieng";
      if (key) {
        sendTelemetry({
          type: "button_click",
          session_id: telemetrySessionId,
          button_key: key,
          source: telemetrySource
        });
      }
    } catch (err) {}
  }, true);

  function normalizePhone(value) {
    return String(value || "").replace(/[^0-9]/g, "");
  }

  function isValidPhone(value) {
    return /^[0-9]{9,11}$/.test(normalizePhone(value));
  }

  function getEmailValidationError(value) {
    var str = String(value || "").trim().toLowerCase();
    if (!str) return "Vui lòng nhập đúng địa chỉ Gmail để nhận file.";
    if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(str)) {
      return "Địa chỉ email chưa đúng định dạng (ví dụ: tenban@gmail.com).";
    }
    var parts = str.split("@");
    var domain = parts[1] || "";
    // Chặn lỗi gõ nhầm phổ biến như @gmail.co, @gamil.co, @gmail.con, @gamil.com...
    var gmailTypos = ["gamil.com", "gamil.co", "gmial.com", "gmial.co", "gmai.com", "gmai.co", "gnail.com", "gnail.co", "gmaill.com", "gmal.com", "gmal.co", "gmail.co", "gmail.con", "gmail.cm", "gmail.vn"];
    if (gmailTypos.indexOf(domain) !== -1 || (/^g(mai|amil|mal|mia|nai|maill?)[a-z]*\./.test(domain) && domain !== "gmail.com")) {
      return "Bạn gõ nhầm đuôi Gmail rồi — phải là @gmail.com nhé!";
    }
    if (domain === "yahoo.co" || domain === "yahoo.con" || domain === "hotmail.co") {
      return "Bạn kiểm tra lại đuôi email (.com hoặc .com.vn) giúp mình nhé!";
    }
    return "";
  }

  function isValidEmail(value) {
    return getEmailValidationError(value) === "";
  }

  function getResolvedPhone() {
    if (state.profile && isValidPhone(state.profile.phone)) {
      return normalizePhone(state.profile.phone);
    }
    if (state.user) {
      if (state.user.phoneNumber && isValidPhone(state.user.phoneNumber)) {
        return normalizePhone(state.user.phoneNumber);
      }
      if (state.user.email && state.user.email.indexOf("@khachhang.filedilam.vn") !== -1) {
        var fromEmail = normalizePhone(state.user.email.split("@")[0]);
        if (isValidPhone(fromEmail)) return fromEmail;
      }
    }
    return "";
  }

  function hasCompleteProfile() {
    return !!(state.profile && state.profile.email && isValidPhone(state.profile.phone));
  }

  function loadProfile() {
    if (!state.user) return Promise.resolve(null);
    return authFetch("/profile")
      .then(function(profile) {
        var urlPrefill = getUrlPrefillProfile();
        state.profile = (profile || urlPrefill) ? Object.assign({}, profile || {}, urlPrefill || {}) : null;
        var resolved = getResolvedPhone();
        if (resolved && (!state.profile || !isValidPhone(state.profile.phone))) {
          state.profile = Object.assign({}, state.profile || {}, { phone: resolved, email: state.user.email || "" }, getUrlPrefillProfile() || {});
          saveProfile({ phone: resolved, email: state.user.email || "", auth_provider: "auto_detect" });
        }
        return state.profile;
      })
      .catch(function(error) {
        var resolved = getResolvedPhone();
        state.profile = Object.assign({ email: state.user.email || "", phone: resolved }, getUrlPrefillProfile() || {});
        if (resolved) {
          saveProfile({ phone: resolved, email: state.user.email || "", auth_provider: "auto_detect" });
        }
        return state.profile;
      });
  }

  function saveProfile(profile) {
    return authFetch("/profile", { method: "PUT", body: JSON.stringify(profile) })
      .then(function(saved) {
        state.profile = Object.assign({}, profile || {}, saved || {}, getUrlPrefillProfile() || {});
        return state.profile;
      })
      .catch(function(err) {
        console.warn("Could not save profile in background:", err);
        return null;
      });
  }

  function openPurchases() {
    closeCart();
    closeDetail();
    closeCheckout();
    // Drawer File của tôi đã bỏ do chuyển sang nhận file qua email và mở trực tiếp
    if (purchasesDrawer) {
      purchasesDrawer.classList.remove("is-open");
      purchasesDrawer.setAttribute("aria-hidden", "true");
    }

    if (!state.user) {
      if (purchasesItems) {
        purchasesItems.innerHTML =
          '<div class="empty-state" style="padding: 40px 16px; text-align: center;">' +
            '<div style="font-size: 40px; margin-bottom: 12px;">📁</div>' +
            '<div style="font-weight: 600; font-size: 1rem; margin-bottom: 8px; color: var(--text);">Tài khoản của bạn</div>' +
            '<p style="color: var(--muted); font-size: 0.88rem; line-height: 1.5; margin-bottom: 20px;">Vui lòng đăng nhập bằng Số điện thoại hoặc Email để xem toàn bộ file đã mua.</p>' +
            '<button type="button" class="button-primary button-full" id="btnPurchasesLogin" style="padding: 10px 0; font-size: 0.95rem;">Đăng nhập ngay</button>' +
          '</div>';
        var btnL = document.getElementById("btnPurchasesLogin");
        if (btnL) {
          btnL.addEventListener("click", function() {
            closePurchasesDrawer();
            openAuthModal();
          });
        }
      }
      return;
    }

    loadMyPurchases();
  }

  function closePurchasesDrawer() {
    if (purchasesDrawer) {
      purchasesDrawer.classList.remove("is-open");
      purchasesDrawer.setAttribute("aria-hidden", "true");
      document.body.classList.remove("cart-drawer-open");
      unlockBodyIfNeeded();
    }
  }

  function getSafeDeliveryUrl(url, productType, productId) {
    var value = String(url || "").trim();
    var isGoogleDoc = productType === "google_docs" || value.indexOf("docs.google.com/document") !== -1;
    if (isGoogleDoc) {
      var docMatch = value.match(/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/);
      if (docMatch && docMatch[1]) {
        return "https://docs.google.com/document/d/" + docMatch[1] + "/copy";
      }
      return value;
    }

    var isGoogleSheet = productType === "google_sheets" || productId === "quan-ly-kho-mini-google-sheets-smart" || value.indexOf("docs.google.com/spreadsheets") !== -1 || value.indexOf("drive.google.com") !== -1;
    if (!isGoogleSheet) return value;

    // Luôn lấy ID bảng tính rồi dựng lại đường dẫn /copy. Nhờ vậy đơn hàng
    // cũ có lưu /edit, /htmlview hoặc nhầm link Apps Script cũng không làm
    // khách đi sai trang nhận file.
    var match = value.match(/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/);
    var spreadsheetId = match && match[1];
    if (!spreadsheetId && productId === "quan-ly-kho-mini-google-sheets-smart") {
      spreadsheetId = "1xir1M-ieP0zqmGE5J4m1rGbxuzTIUaDw7aFoM7GEeZo";
    }
    if (spreadsheetId) {
      return "https://docs.google.com/spreadsheets/d/" + spreadsheetId + "/copy";
    }
    var driveMatch = value.match(/drive\.google\.com\/(?:(?:u\/\d+\/)?file\/d\/|open\?id=)([a-zA-Z0-9_-]+)/);
    if (driveMatch && driveMatch[1]) {
      return "https://drive.google.com/file/d/" + driveMatch[1] + "/copy";
    }
    return value;
  }

  function loadMyPurchases() {
    if (!state.user || !purchasesItems) return;
    purchasesItems.innerHTML =
      '<div class="skeleton-row-card" aria-hidden="true">' +
        '<div class="skeleton-line skeleton-shimmer" style="width:72%;height:14px;"></div>' +
        '<div class="skeleton-line skeleton-shimmer" style="width:45%;height:12px;margin-top:8px;"></div>' +
        '<div class="skeleton-line skeleton-shimmer" style="width:36%;height:30px;margin-top:12px;border-radius:8px;"></div>' +
      '</div>' +
      '<div class="skeleton-row-card" aria-hidden="true" style="margin-top:10px;">' +
        '<div class="skeleton-line skeleton-shimmer" style="width:64%;height:14px;"></div>' +
        '<div class="skeleton-line skeleton-shimmer" style="width:52%;height:12px;margin-top:8px;"></div>' +
        '<div class="skeleton-line skeleton-shimmer" style="width:36%;height:30px;margin-top:12px;border-radius:8px;"></div>' +
      '</div>';
    
    authFetch("/my-orders")
      .then(function(rawOrders) {
        var orders = (rawOrders || []).filter(function(o) {
          return o && o.status === "PAID";
        });

        if (!orders.length) {
          purchasesItems.innerHTML = '<div class="empty-state">Bạn chưa có file nào được kích hoạt.</div>';
          return;
        }

        purchasesItems.innerHTML = orders.map(function(order) {
          var items = resolveOrderItems(order);
          var orderId = order.order_id || order.id || "";
          var isCoaching = (order.package_type === "coaching");
          var coachingBadge = isCoaching 
            ? '<span style="display: inline-block; background: #fef3c7; color: #b45309; font-size: 0.72rem; font-weight: 700; padding: 2px 7px; border-radius: 6px; border: 1px solid #fde68a; margin-left: 6px; vertical-align: middle;">🎓 Kèm 1-1</span>' 
            : '';
          var coachingZaloBtn = '';
          if (isCoaching) {
            var supportPhone = (window.StorefrontData && window.StorefrontData.store && window.StorefrontData.store.supportZaloPhone) || "0938134576";
            var cleanPhone = supportPhone.replace(/\s+/g, "");
            coachingZaloBtn = 
              '<a href="https://zalo.me/' + cleanPhone + '" target="_blank" rel="noopener noreferrer" style="display: flex; align-items: center; justify-content: center; gap: 6px; height: 38px; background: #fef3c7; border: 1.5px solid #f59e0b; color: #92400e; font-weight: 700; font-size: 0.82rem; border-radius: 8px; text-decoration: none; margin-top: 6px;">' +
                '<span>🎓 Đặt lịch Kèm 1-1 qua Zalo (' + supportPhone + ')</span>' +
              '</a>';
          }

          var reviewHtml = "";
          if (order.has_reviewed) {
            var starsNum = parseInt(order.review_stars || 5, 10);
            var starsStr = "★★★★★".slice(0, starsNum);
            reviewHtml = '<div class="reviewed-badge" style="margin-top: 6px;">' +
                           '<span>' + starsStr + '</span>' +
                           '<span>Đã đánh giá ' + starsNum + '/5 sao</span>' +
                         '</div>' +
                         (order.review_comment ? '<div style="font-size: 0.78rem; color: #4b5563; font-style: italic; margin-top: 4px; padding-left: 6px; border-left: 2px solid #86efac;">“' + escapeHtml(order.review_comment) + '”</div>' : '');
          } else {
            reviewHtml = '<button type="button" class="btn-open-review" style="margin-top: 6px;" ' +
                           'data-order-id="' + escapeHtml(orderId) + '" ' +
                           'data-product-id="' + escapeHtml(order.product_id || (items[0] && items[0].product_id) || "") + '" ' +
                           'data-product-name="' + escapeHtml(order.product_name || "File đã mua") + '">' +
                           '⭐ Đánh giá trải nghiệm đơn này' +
                         '</button>';
          }

          var itemsHtml = items.map(function(item, idx) {
            var isCloud = item.is_cloud;
            var btnText = isCloud ? 'Tạo bản sao Google Sheets' : 'Tải file Excel';
            var isSmartKho = (item.product_id === "quan-ly-kho-mini-google-sheets-smart");
            var itemGuide = '';
            if (isCloud) {
              itemGuide = '<p style="font-size:.78rem;color:var(--muted);margin:0 0 6px 0;line-height:1.4;">Mở link → Đăng nhập Google → Bấm Tạo bản sao. File sẽ lưu vào Google Drive của bạn.</p>';
              if (isSmartKho) {
                itemGuide += '<div style="font-size:.78rem;background:rgba(4,120,87,0.1);padding:8px;border-radius:6px;color:var(--mint-strong); margin-bottom:4px;">' +
                  '<b>🚀 CÀI ĐẶT WEB APP (Chỉ làm 1 lần):</b><br>' +
                  '1. Mở bản sao vừa tạo, bấm menu <b>Kho Mini Smart > Mở ứng dụng quản lý kho</b><br>' +
                  '2. Cấp quyền bảo mật: Bấm <b>Continue > Chọn Email > Allow</b><br>' +
                  '3. Màn hình báo thành công: <b>Đóng tab đó lại</b> và quay về trang tính bấm mở lại ứng dụng lần nữa!' +
                '</div>' +
                '<a href="/huong-dan-kho-smart.mp4" target="_blank" style="font-size:.75rem; color:var(--mint); text-decoration:underline;">▶ Xem video hướng dẫn 15s</a>';
              }
            }

            var itemHeader = items.length > 1 ? '<div style="font-weight: 600; font-size: 0.88rem; color: #1f2937; margin-bottom: 4px; display:flex; align-items:center; gap: 6px;"><span style="color:var(--mint-strong); font-size: 0.95rem;">📄</span> ' + escapeHtml(item.product_name) + '</div>' : '';

            return '<div style="background: ' + (items.length > 1 ? '#f8fafc' : 'transparent') + '; padding: ' + (items.length > 1 ? '10px' : '0') + '; border-radius: 8px; border: ' + (items.length > 1 ? '1px solid #e2e8f0' : 'none') + '; margin-top: 6px;">' +
                     itemHeader +
                     '<a href="' + escapeHtml(item.delivery_url) + '" target="_blank" rel="noopener noreferrer" class="button-primary button-full" style="height: 38px; font-size: 0.88rem; text-decoration: none; display: flex; align-items: center; justify-content: center; border-radius: 8px; margin-bottom: 6px;">' + btnText + (items.length > 1 ? ' (' + escapeHtml(item.product_name) + ')' : '') + '</a>' +
                     itemGuide +
                   '</div>';
          }).join("");

          return '<div class="drawer-item" style="flex-direction: column; align-items: stretch; gap: 10px; padding: 14px; border: 1px solid var(--line); border-radius: 10px; background: #fff; margin-bottom: 12px;">' +
                   '<div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">' +
                     '<div>' +
                       '<div style="font-weight: 600; font-size: 0.95rem; color: var(--text); margin-bottom: 4px;">' + escapeHtml(order.product_name) + coachingBadge + '</div>' +
                       '<div style="color: var(--mint-strong); font-size: 0.82rem; font-weight: 500;">Đã thanh toán: ' + formatCurrency(order.amount) + '</div>' +
                     '</div>' +
                     '<span style="background:#ecfdf5; color:#065f46; font-size: 0.72rem; font-weight: 600; padding: 3px 8px; border-radius: 999px; white-space: nowrap;">Đã kích hoạt</span>' +
                   '</div>' +
                   itemsHtml +
                   coachingZaloBtn +
                   reviewHtml +
                 '</div>';
        }).join("");

        // Gắn sự kiện click cho tất cả nút Đánh giá
        var reviewButtons = purchasesItems.querySelectorAll(".btn-open-review");
        Array.prototype.forEach.call(reviewButtons, function (btn) {
          btn.addEventListener("click", function () {
            var oId = btn.getAttribute("data-order-id");
            var pId = btn.getAttribute("data-product-id");
            var pName = btn.getAttribute("data-product-name");
            openReviewModal(oId, pId, pName);
          });
        });
      })
      .catch(function(err) {
        purchasesItems.innerHTML = '<div class="empty-state">Lỗi kết nối. Vui lòng thử lại.</div>';
      });
  }

  // Quản lý Modal Đánh Giá Thật (Real Customer Review)
  var starLabels = {
    1: "Rất không hài lòng (1 sao)",
    2: "Cần cải thiện (2 sao)",
    3: "Bình thường, tạm ổn (3 sao)",
    4: "Tốt & tiện lợi (4 sao)",
    5: "Rất hài lòng & hữu ích! (5 sao)"
  };

  function setStarRating(num) {
    if (!reviewStars) return;
    num = Math.max(1, Math.min(5, parseInt(num, 10) || 5));
    reviewStars.value = num;
    if (starRatingPicker) {
      var starSpans = starRatingPicker.querySelectorAll(".star-pick");
      Array.prototype.forEach.call(starSpans, function (span) {
        var s = parseInt(span.getAttribute("data-star"), 10);
        if (s <= num) {
          span.classList.add("active");
        } else {
          span.classList.remove("active");
        }
      });
    }
    if (starRatingLabel) {
      starRatingLabel.textContent = starLabels[num] || (num + " sao");
    }
  }

  function openReviewModal(orderId, productId, productName) {
    if (!reviewModal) return;
    if (reviewOrderId) reviewOrderId.value = orderId || "";
    if (reviewProductId) reviewProductId.value = productId || "";
    if (reviewProductName) reviewProductName.textContent = productName || "File đã mua";
    if (reviewComment) reviewComment.value = "";
    setStarRating(5);
    reviewModal.classList.add("is-open");
    reviewModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
  }

  function closeReviewModalFn() {
    if (!reviewModal) return;
    reviewModal.classList.remove("is-open");
    reviewModal.setAttribute("aria-hidden", "true");
    unlockBodyIfNeeded();
  }

  function handleReviewSubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    var orderId = reviewOrderId ? reviewOrderId.value.trim() : "";
    var productId = reviewProductId ? reviewProductId.value.trim() : "";
    var stars = reviewStars ? parseInt(reviewStars.value, 10) : 5;
    var comment = reviewComment ? reviewComment.value.trim() : "";

    if (!orderId) {
      showToast("Không tìm thấy mã đơn hàng để đánh giá.", "error");
      return;
    }

    if (submitReviewBtn) {
      submitReviewBtn.disabled = true;
      submitReviewBtn.textContent = "Đang gửi...";
    }

    authFetch("/reviews", {
      method: "POST",
      body: JSON.stringify({
        order_id: orderId,
        product_id: productId,
        stars: stars,
        comment: comment
      })
    })
    .then(function (res) {
      showToast("Cảm ơn bạn đã gửi đánh giá!", "success");
      closeReviewModalFn();
      loadMyPurchases();
      if (res && res.rating_avg && productId) {
        var p = (data.products || []).find(function (item) { return item.id === productId; });
        if (p) {
          p.rating_avg = res.rating_avg;
          p.rating_count = res.rating_count;
          renderProducts();
        }
      }
    })
    .catch(function (err) {
      console.error("Lỗi gửi đánh giá:", err);
      showToast("Lỗi khi gửi đánh giá: " + (err.message || "Vui lòng thử lại"), "error");
    })
    .finally(function () {
      if (submitReviewBtn) {
        submitReviewBtn.disabled = false;
        submitReviewBtn.textContent = "Gửi đánh giá";
      }
    });
  }

  function renderFolders() {
    // Ẩn thanh danh mục file Google Sheets cũ khi /ecom tập trung trưng bày 3 Web App chủ lực
    if (folderGrid) {
      folderGrid.innerHTML = "";
      folderGrid.style.display = "none";
      if (folderGrid.parentElement && folderGrid.parentElement.classList.contains("folder-bar")) {
        folderGrid.parentElement.style.display = "none";
      }
    }
    return;
    var categoryOptions = (data.categories || []).slice();
    categoryOptions.push({
      id: "file-9k",
      name: "File 9K",
      description: "Các file tài liệu, prompt, SOP và checklist giá dưới 10.000đ."
    });
    if (folderGrid) {
      folderGrid.innerHTML = categoryOptions
        .map(function (category) {
          var activeClass = category.id === state.activeCategoryId ? " active" : "";
          var count = 0;
          if (category.id === "all") {
            count = (data.products || []).filter(function(p) {
              return (Number(p.price) || 0) >= 10000;
            }).length;
          } else if (category.id === "file-9k") {
            count = (data.products || []).filter(function(p) {
              var pr = Number(p.price) || 0;
              return pr > 0 && pr < 10000;
            }).length;
          } else {
            count = (data.products || []).filter(function(p) {
              var pr = Number(p.price) || 0;
              if (pr > 0 && pr < 10000) return false;
              var pCat = p.categoryId || p.category || 'kinh-doanh';
              if (['ban-hang-online', 'quan-ly-kho', 'fnb-cost', 'combo'].indexOf(pCat) !== -1) pCat = 'kinh-doanh';
              if (['cong-no', 'thu-chi-dong-tien'].indexOf(pCat) !== -1) pCat = 'ke-toan';
              return pCat === category.id;
            }).length;
          }
          var countBadge = count > 0 ? ' <span class="cat-count">' + count + '</span>' : '';
          
          var displayName = category.name;

          return (
            '<li class="category-item' + activeClass + '" data-folder-id="' +
            escapeHtml(category.id) + '">' +
            escapeHtml(displayName) + countBadge +
            '</li>'
          );
        })
        .join("");

      Array.prototype.forEach.call(folderGrid.querySelectorAll("[data-folder-id]"), function (li) {
        li.addEventListener("click", function () {
          var targetId = li.getAttribute("data-folder-id");
          if (state.searchTerm) {
            state.searchTerm = "";
            if (searchInput) searchInput.value = "";
            syncSearchUiState();
            state.activeCategoryId = targetId;
          } else if (state.activeCategoryId === targetId) {
            state.activeCategoryId = "all";
          } else {
            state.activeCategoryId = targetId;
          }
          if (categorySelect) categorySelect.value = state.activeCategoryId;
          renderFolders();
          renderProducts();
        });
      });
    }

    if (categorySelect) {
      categorySelect.innerHTML = categoryOptions
        .map(function (c) {
          return '<option value="' + escapeHtml(c.id) + '"' + (c.id === state.activeCategoryId ? ' selected' : '') + '>' + escapeHtml(c.name) + '</option>';
        })
        .join("");
    }
  }

  function renderPriceFilter() {
    if (priceGrid) {
      var priceItems = priceGrid.querySelectorAll(".category-item");
      Array.prototype.forEach.call(priceItems, function (li) {
        if (li.getAttribute("data-price-id") === state.activePriceId) {
          li.classList.add("active");
        } else {
          li.classList.remove("active");
        }
        
        // Remove old listeners to avoid duplicates, by cloning
        var newLi = li.cloneNode(true);
        li.parentNode.replaceChild(newLi, li);
        
        newLi.addEventListener("click", function () {
          state.activePriceId = newLi.getAttribute("data-price-id");
          if (priceSelect) priceSelect.value = state.activePriceId;
          renderPriceFilter();
          renderProducts();
        });
      });
    }

    if (priceSelect) {
      priceSelect.value = state.activePriceId;
    }
  }

  function buildInlineProductBadgeHtml(product) {
    if (!product) return '';
    var isCombo = product.categoryId === "combo" || product.type === "combo";
    var isHot = Number(product.price || 0) >= 80000;
    var rawTag = String(product.tag || (isCombo ? "TIẾT KIỆM" : (isHot ? "BÁN CHẠY" : ""))).replace(/^\[+|\]+$/g, "").trim();
    var inlineTag = rawTag;
    if (!inlineTag) return '';
    var tagUpper = String(inlineTag).toUpperCase();
    var isBestSeller = tagUpper === "BÁN CHẠY" || tagUpper === "BEST SELLER" || tagUpper === "HOT";
    var inlineTagClass = isBestSeller ? " is-bestseller" : (isCombo ? " is-combo" : "");
    return '<span class="product-badge-inline' + inlineTagClass + '">' + escapeHtml(inlineTag) + '</span> ';
  }

  var CARD_ADD_PLUS_SVG =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>' +
    '</svg>';
  var CARD_ADD_CHECK_SVG =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polyline points="20 6 9 17 4 12"></polyline>' +
    '</svg>';

  function getCartCoverageStatus(productId) {
    var direct = false;
    var viaComboName = "";
    (state.cart || []).forEach(function (entry) {
      if (!entry) return;
      if (entry.productId === productId) {
        direct = true;
      } else if (!viaComboName) {
        var cp = getProductById(entry.productId);
        if (cp && isComboProduct(cp)) {
          if (Array.isArray(cp.combo_items) && cp.combo_items.some(function (c) {
            var cId = typeof c === "string" ? c : (c && (c.product_id || c.productId || c.id));
            return cId === productId;
          })) {
            viaComboName = cp.name;
          } else {
            var resolved = resolveComboItems(cp);
            if (resolved.some(function (r) { return r && r.product_id === productId; })) {
              viaComboName = cp.name;
            }
          }
        }
      }
    });
    return { direct: direct, viaComboName: viaComboName, inCart: direct || !!viaComboName };
  }

  function syncAllProductCardCartButtons() {
    if (typeof document === "undefined") return;
    var btns = document.querySelectorAll(".btn-checkout-related-add[data-cart-id]");
    Array.prototype.forEach.call(btns, function (btn) {
      var pid = btn.getAttribute("data-cart-id");
      if (!pid) return;
      var status = getCartCoverageStatus(pid);
      delete btn.dataset.addingFlash;
      btn.classList.remove("btn-added-flash");
      btn.classList.toggle("is-in-cart", status.inCart);
      btn.setAttribute("aria-pressed", status.inCart ? "true" : "false");
      if (status.inCart) {
        var label = status.direct
          ? "Đã có trong giỏ • Bấm để bỏ chọn"
          : ("Đã nằm trong " + status.viaComboName);
        btn.title = label;
        btn.setAttribute("aria-label", label);
        btn.innerHTML = CARD_ADD_CHECK_SVG;
      } else {
        btn.title = "Thêm vào giỏ hàng";
        btn.setAttribute("aria-label", "Thêm vào giỏ hàng");
        btn.innerHTML = CARD_ADD_PLUS_SVG;
      }
    });
  }

  function handleCardCartToggle(productId, btn, options) {
    if (!productId) return;
    options = options || {};
    var status = getCartCoverageStatus(productId);
    if (status.direct) {
      removeFromCart(productId);
      return;
    }
    if (status.viaComboName) {
      showToast("File này đã có sẵn trong " + status.viaComboName + " ở giỏ hàng.");
      return;
    }
    addToCart(productId, { openDrawer: false, sourceElement: btn, actionSource: options.actionSource || "home" });
  }

  function getBestProductCardVoucherHtml(product) {
    if (!product || Number(product.price || 0) < 10000) return '';
    var isCombo = product.categoryId === "combo" || product.type === "combo" || product.is_combo === true;
    if (isCombo && typeof getComboChildSavings === "function" && getComboChildSavings(product) > 0) return '';
    var list = (typeof cachedActiveCoupons !== "undefined" && Array.isArray(cachedActiveCoupons)) ? cachedActiveCoupons : [];
    if (!list.length) return '';
    var price = Number(product.price || 0);
    var nowYMD = typeof getLocalDateKey === "function" ? getLocalDateKey() : "";
    var bestSave = 0;
    var bestLabel = "";

    list.forEach(function (c) {
      if (!c || c.is_active === false || c.is_public === false || c.is_private === true) return;
      var code = String(c.code || c.id || "").toUpperCase();
      if (code === "TRIAN20" || code === "TRIAN" || code === "GIUCHANG10" || code === "GIUCHAN" || c.type === "returning") return;
      if (nowYMD && c.start_date && nowYMD < c.start_date) return;
      if (nowYMD && c.end_date && nowYMD > c.end_date) return;
      var scope = c.scope || "all";
      if (scope === "combo" && !isCombo) return;
      if (scope === "single" && isCombo) return;
      if (scope.indexOf("category:") === 0 && scope !== ("category:" + product.categoryId)) return;
      if (scope.indexOf("product:") === 0 && scope !== ("product:" + product.id)) return;
      if (Number(c.min_items || 0) > 1) return;
      if (price < Number(c.min_order || 0)) return;
      var val = Number(c.value || 0);
      var amt = c.type === "fixed" ? val : (c.type === "percent" ? Math.round(price * val / 100) : 0);
      var cap = Number(c.max_discount || 0);
      if (c.type === "percent" && cap > 0) amt = Math.min(amt, cap);
      if (amt > bestSave) {
        bestSave = amt;
        var shortAmt = (amt >= 1000 && amt % 1000 === 0) ? (Math.round(amt / 1000) + "k") : formatCurrency(amt);
        bestLabel = "Voucher giảm thêm " + shortAmt;
      }
    });

    if (!bestLabel) return '';
    return (
      '<div class="product-card-voucher-hint">' +
        '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"></path>' +
          '<path d="M9 9h.01"></path><path d="M15 15h.01"></path><path d="m15 9-6 6"></path>' +
        '</svg>' +
        '<span>' + escapeHtml(bestLabel) + '</span>' +
      '</div>'
    );
  }

  function buildStorefrontProductCardHtml(product, options) {
    options = options || {};
    var isCombo = product.categoryId === "combo" || product.type === "combo";
    var originalPrice = getEffectiveProductOriginalPrice(product);
    var hasDiscount = originalPrice && originalPrice > product.price;
    var discountPercent = hasDiscount ? Math.round((1 - product.price / originalPrice) * 100) : 0;
    var childSavings = isCombo ? getComboChildSavings(product) : 0;
    var childSavingsShort = childSavings >= 1000 && childSavings % 1000 === 0
      ? (childSavings / 1000) + 'k'
      : formatCurrencyHtml(childSavings);
    var comboSavingsHtml = childSavings > 0
      ? '<div class="product-combo-saving-hint">Tiết kiệm thêm ' + childSavingsShort + '</div>'
      : '';

    var ratingInfo = getProductRatingDisplay(product);
    var flameSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block;" aria-hidden="true"><path d="M12.5 2C12.5 2 18.5 6.8 18.5 13.5C18.5 17.6 15.6 21 12 21C8.4 21 5.5 17.6 5.5 13.5C5.5 10.6 7.1 8.1 8.4 6.7C8.4 6.7 8.2 9.4 9.8 10.5C9.5 7.4 12.5 2 12.5 2Z" fill="#dc2626"/><path d="M12.2 12.5C12.2 12.5 14.8 14.5 14.8 17.1C14.8 18.9 13.5 20.2 12 20.2C10.5 20.2 9.2 18.9 9.2 17.1C9.2 15.8 10 14.7 10.6 14.1C10.6 14.1 10.6 15.2 11.4 15.7C11.3 14.4 12.2 12.5 12.2 12.5Z" fill="#fde047"/></svg>';
    var socialProofHtml = '<div class="product-social-proof">' +
      '<span class="star-rating">' + renderStarRatingSvg(ratingInfo.score, 11) + '<span>' + ratingInfo.score + '</span></span>' +
      '<span class="rating-sep" aria-hidden="true">|</span>' +
      '<span class="download-count" style="display:inline-flex;align-items:center;gap:3px;">' + flameSvg + '<span>Đã bán online ' + ratingInfo.sales + '</span></span>' +
    '</div>';

    var cartStatus = options.showAddToCart ? getCartCoverageStatus(product.id) : null;
    var btnTitle = cartStatus && cartStatus.inCart
      ? (cartStatus.direct ? "Đã có trong giỏ • Bấm để bỏ chọn" : ("Đã nằm trong " + cartStatus.viaComboName))
      : "Thêm vào giỏ hàng";
    var isWebAppCard = product.type === "web_app";
    var isFreeWebApp = isWebAppCard && Number(product.price || 0) === 0;
    var overlayAddCartHtml = (options.showAddToCart && !isFreeWebApp)
      ? '<button class="btn-card-add-cart btn-checkout-related-add' + (cartStatus.inCart ? ' is-in-cart' : '') + '" type="button" data-cart-id="' + escapeHtml(product.id) + '" aria-pressed="' + (cartStatus.inCart ? 'true' : 'false') + '" title="' + escapeHtml(btnTitle) + '" aria-label="' + escapeHtml(btnTitle) + '">' +
          (cartStatus.inCart ? CARD_ADD_CHECK_SVG : CARD_ADD_PLUS_SVG) +
        '</button>'
      : '';

    var inlineTagHtml = buildInlineProductBadgeHtml(product);
    var cardVoucherHtml = isWebAppCard ? '' : getBestProductCardVoucherHtml(product);

    return (
      '<div class="product-card" data-detail-id="' + escapeHtml(product.id) + '">' +
        renderProductThumb(product, overlayAddCartHtml, options) +
        '<div class="product-info">' +
          '<div class="product-main">' +
            '<div class="product-name">' + inlineTagHtml + escapeHtml(product.name) + '</div>' +
          '</div>' +
          '<div class="product-price-row">' +
            (isFreeWebApp
              ? '<span class="product-current-val" style="color:#059669;">Miễn phí</span><span style="font-size:0.74rem;color:#64748b;font-weight:500;">• Từ 19k/tháng</span>'
              : ('<span class="product-current-val">' + formatCurrencyHtml(product.price) + '</span>' +
                 (hasDiscount ? '<span class="product-original-val">' + formatCurrencyHtml(originalPrice) + '</span>' : '') +
                 (hasDiscount && discountPercent > 0 ? '<span class="product-discount-pill">-' + discountPercent + '%</span>' : ''))) +
          '</div>' +
          cardVoucherHtml +
          comboSavingsHtml +
          '<div class="product-card-footer">' +
            socialProofHtml +
          '</div>' +
          (isFreeWebApp
            ? '<div style="margin-top:10px;display:flex;gap:8px;">' +
                '<a href="/?industry=' + encodeURIComponent(product.webapp_industry || 'ecom') + '" onclick="event.stopPropagation()" style="flex:1;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:36px;border-radius:8px;background:#059669;color:#ffffff;font-size:0.8rem;font-weight:700;text-decoration:none;">Dùng thử 0đ →</a>' +
                '<span style="display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 12px;border-radius:8px;border:1px solid #e2e8f0;background:#ffffff;color:#0f172a;font-size:0.78rem;font-weight:600;">Chi tiết</span>' +
              '</div>'
            : '') +
        '</div>' +
      '</div>'
    );
  }

  function renderProducts() {
    if (typeof checkoutModal !== "undefined" && checkoutModal && checkoutModal.classList.contains("is-open")) {
      try { renderCheckoutSummary(); } catch (e) {}
    }
    var category = getActiveCategory();
    // Lưới công khai /ecom chỉ hiển thị 3 Web App chủ lực (Google Sheets & Apps Script vẫn giữ nguyên link trực tiếp /ecom?product=... và /admin)
    var items = (data.products || []).filter(function (p) {
      return p && p.type === "web_app" && ["webapp_ecom", "webapp_fnb", "webapp_fashion"].indexOf(p.id) !== -1;
    }).filter(matchesSearch);
    
    // SẮP XẾP ƯU TIÊN HIỂN THỊ TRANG CHỦ:
    // 1. Combo tiết kiệm (is_combo: true hoặc type: 'combo') luôn ưu tiên lên vị trí đầu tiên
    // 2. Sản phẩm lẻ có đánh dấu ghim (is_pinned: true)
    // 3. Các sản phẩm lẻ thông thường còn lại
    items.sort(function(a, b) {
      if (state.searchTerm) {
        var scoreDiff = getSearchScore(b, state.searchTerm) - getSearchScore(a, state.searchTerm);
        if (scoreDiff !== 0) return scoreDiff;
      }

      var isComboA = (a.is_combo === true || a.type === 'combo' || a.categoryId === 'combo') ? 1 : 0;
      var isComboB = (b.is_combo === true || b.type === 'combo' || b.categoryId === 'combo') ? 1 : 0;
      if (isComboA !== isComboB) {
        return isComboB - isComboA; // 1. Combo lên đầu tiên
      }

      var isPinnedA = (a.is_pinned === true || a.is_pinned === 'true') ? 1 : 0;
      var isPinnedB = (b.is_pinned === true || b.is_pinned === 'true') ? 1 : 0;
      if (isPinnedA !== isPinnedB) {
        return isPinnedB - isPinnedA; // 2. Ghim lên tiếp theo
      }

      return (Number(b.price) || 0) - (Number(a.price) || 0); // 3. Giá cao -> thấp
    });
    if (state.activeCategoryId === "file-9k") {
      if (catalogTitle) catalogTitle.textContent = "File 9K";
      if (catalogDescription) catalogDescription.textContent = "Các file tài liệu, prompt, SOP và checklist giá dưới 10.000đ.";
    } else {
      if (catalogTitle) catalogTitle.textContent = category ? category.name : "Tất cả sản phẩm";
      if (catalogDescription) catalogDescription.textContent = category ? category.description : "Toàn bộ file Excel và Google Sheets đang có trên cửa hàng.";
    }

    var statTotalFilesEl = document.getElementById("statTotalFiles");
    if (statTotalFilesEl && data.products && data.products.length > 0) {
      statTotalFilesEl.setAttribute("data-target", data.products.length);
      statTotalFilesEl.textContent = data.products.length;
    }

    if (!isFirestoreProductsLoaded) {
      var skeletonCardsHtml = '';
      for (var sk = 0; sk < 6; sk++) {
        skeletonCardsHtml +=
          '<div class="product-card product-card-skeleton" aria-hidden="true">' +
            '<div class="product-thumb skeleton-shimmer"></div>' +
            '<div class="product-info">' +
              '<div class="skeleton-line skeleton-shimmer" style="width:92%;height:14px;margin-top:4px;"></div>' +
              '<div class="skeleton-line skeleton-shimmer" style="width:68%;height:14px;margin-top:6px;"></div>' +
              '<div class="skeleton-line skeleton-shimmer" style="width:52%;height:18px;margin-top:10px;"></div>' +
              '<div class="skeleton-line skeleton-shimmer" style="width:76%;height:12px;margin-top:8px;"></div>' +
            '</div>' +
          '</div>';
      }
      productGrid.innerHTML = skeletonCardsHtml;
      return;
    }

    if (masterSearchStatus) {
      if (state.searchTerm && isFirestoreProductsLoaded) {
        masterSearchStatus.innerHTML =
          '<div class="master-search-status">' +
            '<span class="master-search-status-text">Tìm thấy <strong>' + items.length + '</strong> kết quả cho "<strong>' + escapeHtml(state.searchTerm) + '</strong>"</span>' +
          '</div>';
      } else {
        masterSearchStatus.innerHTML = "";
      }
    }

    if (!items.length) {
      if (!isFirestoreProductsLoaded && (!data.products || !data.products.length)) {
        productGrid.innerHTML =
          '<div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px;">' +
            '<div style="display:inline-block; width:28px; height:28px; border:3px solid var(--line); border-top-color:var(--mint-strong); border-radius:50%; animation:spin 0.8s linear infinite;"></div>' +
            '<p style="margin-top:12px; color:var(--muted); font-size:0.9rem;">Đang tải danh sách file...</p>' +
          '</div>';
        return;
      }
      productGrid.innerHTML =
        '<div class="empty-state">Chưa có file khớp với từ khóa bạn vừa nhập.</div>';
      return;
    }

    productGrid.innerHTML = items
      .map(function (product, idx) {
        return buildStorefrontProductCardHtml(product, { showAddToCart: true, eager: idx < 12 });
      })
      .join("");
    Array.prototype.forEach.call(productGrid.querySelectorAll("img.product-thumb-img"), function (img) {
      if (img.complete && img.parentElement) {
        img.parentElement.classList.add("is-loaded");
        if (img.naturalWidth === 0) img.parentElement.classList.add("is-placeholder");
      }
    });

    Array.prototype.forEach.call(productGrid.querySelectorAll(".product-card"), function (card) {
      card.addEventListener("click", function (e) {
        if (e.target.closest("[data-buy-now-id]") || e.target.closest("[data-cart-id]")) {
          return;
        }
        var prodId = card.getAttribute("data-detail-id");
        if (prodId) openDetail(prodId);
      });
    });

    Array.prototype.forEach.call(productGrid.querySelectorAll("[data-buy-now-id]"), function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var prodId = btn.getAttribute("data-buy-now-id");
        buyNow(prodId);
      });
    });

    Array.prototype.forEach.call(productGrid.querySelectorAll("[data-cart-id]"), function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var prodId = btn.getAttribute("data-cart-id");
        if (prodId) {
          handleCardCartToggle(prodId, btn, { actionSource: "home" });
        }
      });
    });
  }

  var _starGradCounter = 0;
  function renderStarRatingSvg(score, size) {
    var s = Math.max(0, Math.min(5, parseFloat(score) || 0));
    var sz = size || 13;
    var starPath = "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z";
    var out = '<span class="star-rating-group" aria-label="' + s.toFixed(2) + ' sao">';
    for (var i = 1; i <= 5; i++) {
      if (s >= i) {
        out += '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" fill="#f59e0b"><path d="' + starPath + '"/></svg>';
      } else if (s > i - 1) {
        var pct = Math.round((s - (i - 1)) * 100);
        var gid = "sg_" + (++_starGradCounter);
        out += '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24">' +
          '<defs><linearGradient id="' + gid + '"><stop offset="' + pct + '%" stop-color="#f59e0b"/><stop offset="' + pct + '%" stop-color="#e2e8f0"/></linearGradient></defs>' +
          '<path d="' + starPath + '" fill="url(#' + gid + ')"/>' +
        '</svg>';
      } else {
        out += '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" fill="#e2e8f0"><path d="' + starPath + '"/></svg>';
      }
    }
    out += '</span>';
    return out;
  }

  function renderCart() {
    syncLandingCouponTicket();
    // Khóa tuyệt đối mã giảm giá Google Sheets khi giỏ hàng là gói Web App SaaS
    var saasCheckoutMode = isWebAppCart();
    if (saasCheckoutMode && state.appliedCoupons && state.appliedCoupons.length > 0) {
      state.appliedCoupons = [];
      state.appliedCoupon = null;
      state.discountAmount = 0;
    }
    try {
      var formTitleEl = document.querySelector(".checkout-form-card-title");
      if (formTitleEl) formTitleEl.textContent = saasCheckoutMode ? "Thông tin kích hoạt gói" : "Thông tin nhận file";
      var addMoreLink = document.getElementById("checkoutAddMoreBtn");
      if (addMoreLink) addMoreLink.style.display = saasCheckoutMode ? "none" : "";
      var voucherBox = document.getElementById("checkoutCouponBox");
      if (voucherBox) voucherBox.style.display = saasCheckoutMode ? "none" : "";
      var discLabelEl = document.getElementById("checkoutDiscountLabel");
      if (discLabelEl && discLabelEl.parentElement) discLabelEl.parentElement.style.display = saasCheckoutMode ? "none" : "";
      var savingsEl = document.getElementById("checkoutSavingsVal");
      if (savingsEl && savingsEl.parentElement) savingsEl.parentElement.style.display = saasCheckoutMode ? "none" : "";
      var step3Span = document.querySelector('.checkout-progress-step[data-checkout-step="3"] span:last-child');
      if (step3Span) step3Span.textContent = saasCheckoutMode ? "Kích hoạt" : "Nhận file";
    } catch (e) {}
    var detailedCart = state.cart
      .map(function (entry) {
        var product = getProductById(entry.productId);
        if (!product) {
          return null;
        }

        return {
          product: product,
          quantity: entry.quantity,
          total: product.price * entry.quantity,
        };
      })
      .filter(Boolean);

    if (cartItems) {
      if (!detailedCart.length) {
        cartItems.innerHTML =
          '<div class="cart-empty-state">' +
            '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
              '<circle cx="9" cy="21" r="1"></circle>' +
              '<circle cx="20" cy="21" r="1"></circle>' +
              '<path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>' +
            '</svg>' +
            '<p class="cart-empty-title">Giỏ hàng đang trống</p>' +
            '<p class="cart-empty-desc">Chọn file mẫu phù hợp để thêm vào giỏ nhé.</p>' +
          '</div>';
      } else {
        cartItems.innerHTML = detailedCart
          .map(function (item) {
            var imgUrl = item.product.previewImageUrl || item.product.thumbnailUrl;
            var thumbHtml = imgUrl
              ? '<div class="drawer-item-thumb"><img src="' + escapeHtml(imgUrl) + '" alt="' + escapeHtml(item.product.name) + '" loading="lazy" onload="this.parentElement.classList.add(\'is-loaded\')" onerror="this.parentElement.classList.add(\'is-loaded\',\'is-placeholder\')" /></div>'
              : '<div class="drawer-item-thumb drawer-item-thumb-placeholder is-placeholder is-loaded">' +
                  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
                    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>' +
                    '<polyline points="14 2 14 8 20 8"></polyline>' +
                  '</svg>' +
                '</div>';

            var effectiveOrig = getEffectiveProductOriginalPrice(item.product);
            var hasOriginal = effectiveOrig && effectiveOrig > item.product.price;
            var origPriceHtml = hasOriginal
              ? '<span class="drawer-item-original-price">' + formatCurrency(effectiveOrig * item.quantity) + '</span>'
              : '';

            return (
              '<div class="drawer-item">' +
                thumbHtml +
                '<div class="drawer-item-info">' +
                  '<span class="drawer-item-title" title="' + escapeHtml(item.product.name) + '">' + escapeHtml(item.product.name) + '</span>' +
                  '<div class="drawer-item-price-row">' +
                    origPriceHtml +
                    '<span class="drawer-item-price">' + formatCurrency(item.total) + '</span>' +
                  '</div>' +
                '</div>' +
                '<button class="drawer-item-remove" type="button" data-remove-id="' + escapeHtml(item.product.id) + '" title="Bỏ khỏi giỏ" aria-label="Bỏ khỏi giỏ">' +
                  '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
                    '<polyline points="3 6 5 6 21 6"></polyline>' +
                    '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>' +
                    '<line x1="10" y1="11" x2="10" y2="17"></line>' +
                    '<line x1="14" y1="11" x2="14" y2="17"></line>' +
                  '</svg>' +
                '</button>' +
              '</div>'
            );
          })
          .join("");
      }
    }

    if (cartTotal) cartTotal.textContent = formatCurrency(getCartTotal());
    if (checkoutTotal) checkoutTotal.textContent = formatCurrency(getCartTotal());
    if (cartCount) cartCount.textContent = String(getCartCount());
    var cartCountDetail = document.getElementById("cartCountDetail");
    if (cartCountDetail) cartCountDetail.textContent = String(getCartCount());
    var checkoutCartCountEl = document.getElementById("checkoutCartCount");
    if (checkoutCartCountEl) checkoutCartCountEl.textContent = String(getCartCount());
    if (checkoutSummaryPrice) checkoutSummaryPrice.textContent = formatCurrency(getCartTotal());

    var totalCount = getCartCount();
    var cartNavLabelEl = document.getElementById("cartNavLabel");
    if (cartNavLabelEl) {
      cartNavLabelEl.textContent = totalCount > 0 ? "Thanh toán" : "Giỏ hàng";
    }
    var openCartNavEl = document.getElementById("openCartNav");
    if (openCartNavEl) {
      openCartNavEl.classList.toggle("has-items", totalCount > 0);
      openCartNavEl.setAttribute("aria-label", totalCount > 0 ? ("Thanh toán (" + totalCount + ")") : "Giỏ hàng");
    }
    var cartFabEl = document.getElementById("cartFab");
    var cartFabCountEl = document.getElementById("cartFabCount");
    if (cartFabCountEl) {
      cartFabCountEl.textContent = String(totalCount);
    }
    var mobileCartBadge = document.getElementById("detailMobileCartBadge");
    if (mobileCartBadge) {
      mobileCartBadge.textContent = totalCount > 99 ? "99+" : String(totalCount);
      mobileCartBadge.style.display = totalCount > 0 ? "inline-flex" : "none";
    }
    var lbMobileCartBadge = document.getElementById("lbMobileCartBadge");
    if (lbMobileCartBadge) {
      lbMobileCartBadge.textContent = totalCount > 99 ? "99+" : String(totalCount);
      lbMobileCartBadge.style.display = totalCount > 0 ? "inline-flex" : "none";
    }
    if (cartFabEl) {
      if (totalCount >= 1) {
        cartFabEl.classList.add("is-visible");
      } else {
        cartFabEl.classList.remove("is-visible");
      }
    }
    if (openCartButton) {
      openCartButton.classList.toggle("is-has-items", totalCount >= 1);
    }

    var floatingBar = document.getElementById("floatingCartBar");
    var floatingMain = document.getElementById("floatingCartMainText");
    var floatingPrice = document.getElementById("floatingCartPriceText");
    var floatingSub = document.getElementById("floatingCartSubText");
    var floatingProgressWrap = document.getElementById("floatingCartProgressWrap");
    var floatingProgressFill = document.getElementById("floatingCartProgressFill");
    if (floatingBar) {
      floatingBar.classList.add("is-visible");
      floatingBar.classList.toggle("has-items", totalCount >= 1);
      if (totalCount >= 1) {
        var totalVal = getCartTotal();
        var subVal = typeof getCartSubtotal === "function" ? getCartSubtotal() : totalVal;
        var discountVal = Math.max(0, subVal - totalVal);
        if (floatingMain) floatingMain.textContent = "Thanh toán • " + totalCount + " file";
        if (floatingPrice) floatingPrice.textContent = formatCurrency(totalVal);
        updateFloatingCartProgressUi(totalCount, subVal, totalVal, discountVal, detailedCart, floatingProgressWrap, floatingSub, floatingProgressFill);
      } else {
        if (floatingMain) floatingMain.textContent = "Chạm + trên sản phẩm để thêm vào giỏ";
        if (floatingPrice) floatingPrice.textContent = "";
        floatingBar.classList.remove("is-unlocked");
        window.__lastFloatingUnlockedKey = "";
        window.__lastFloatingDiscountVal = 0;
        window.__cartInitialRenderDone = true;
        var liveCoupons = (typeof cachedActiveCoupons !== "undefined" && Array.isArray(cachedActiveCoupons) && cachedActiveCoupons.length)
          ? cachedActiveCoupons
          : [];
        var firstCoupon = findNextHigherCouponForProgress(liveCoupons, 0);
        if (floatingProgressWrap && floatingSub && floatingProgressFill) {
          if (firstCoupon && Number(firstCoupon.min_order || 0) > 0) {
            var firstReward = firstCoupon.type === "fixed"
              ? formatCurrency(firstCoupon.value || 0)
              : (Number(firstCoupon.value || 0) + "%");
            floatingProgressWrap.style.display = "flex";
            floatingSub.innerHTML = 'Đặt <strong>' + formatCurrency(firstCoupon.min_order) + '</strong>, mở khoá ưu đãi <strong>' + firstReward + '</strong>';
            floatingProgressFill.style.width = "0%";
          } else {
            floatingProgressWrap.style.display = "flex";
            floatingSub.innerHTML = 'Đang cập nhật <strong>ưu đãi hôm nay</strong>...';
            floatingProgressFill.style.width = "0%";
          }
        }
      }
    }

    if (typeof window._refreshDetailPromoBox === "function") {
      window._refreshDetailPromoBox();
    }

    syncAllProductCardCartButtons();
    renderCheckoutSummary(detailedCart);
    updateCheckoutCouponSelection();
    if (typeof renderCouponSectionUi === "function") renderCouponSectionUi();

    if (cartItems) {
      Array.prototype.forEach.call(cartItems.querySelectorAll("[data-remove-id]"), function (button) {
        button.addEventListener("click", function () {
          removeFromCart(button.getAttribute("data-remove-id"));
        });
      });
    }
  }

  function syncCheckoutTicketNotch() {
    var card = document.querySelector("#checkoutModal .checkout-form-card");
    var divider = card && card.querySelector(".checkout-ticket-divider");
    if (!card || !divider || !divider.offsetParent) {
      if (card) card.classList.remove("has-ticket-notch");
      return;
    }
    var y = divider.offsetTop + divider.offsetHeight;
    if (y > 20) {
      card.style.setProperty("--notch-y", y + "px");
      card.classList.add("has-ticket-notch");
    }
  }
  if (typeof window !== "undefined") {
    window.addEventListener("resize", syncCheckoutTicketNotch);
  }

  function renderCheckoutSummary(detailedCart) {
    var checkoutHeroTotal = document.getElementById("checkoutHeroTotal");
    var checkoutSubTotal = document.getElementById("checkoutSubTotal");
    var checkoutGrandTotal = document.getElementById("checkoutGrandTotal");

    if (!detailedCart) {
      detailedCart = state.cart.map(function(entry) {
        var p = getProductById(entry.productId);
        return p ? { product: p, quantity: entry.quantity, total: p.price * entry.quantity } : null;
      }).filter(Boolean);
    }

    var grandTotal = getCartTotal(); // Tự động đồng bộ và tính lại discountAmount
    var subtotal = getCartSubtotal();
    var discount = state.discountAmount || 0;

    // Tính tổng giá gốc niêm yết (originalPrice) của toàn bộ sản phẩm trong giỏ
    // Lưu ý: Các file mua kèm nhanh / phễu (< 10.000đ) không có giá gốc ảo hay giá giảm
    var originalSubtotal = 0;
    detailedCart.forEach(function(item) {
      var p = item.product;
      var effectiveOrig = getEffectiveProductOriginalPrice(p);
      var origP = (effectiveOrig && effectiveOrig > p.price) ? effectiveOrig : p.price;
      originalSubtotal += (origP * item.quantity);
    });

    // Tổng tiết kiệm = (Tổng giá gốc - Tổng tạm tính) + Tiền giảm voucher
    var directSavings = Math.max(0, originalSubtotal - subtotal);
    var totalSavings = directSavings + discount;

    if (checkoutHeroTotal) checkoutHeroTotal.textContent = formatCurrency(grandTotal);
    if (checkoutSubTotal) checkoutSubTotal.textContent = formatCurrency(subtotal);
    if (checkoutGrandTotal) checkoutGrandTotal.textContent = formatCurrency(grandTotal);

    // Cập nhật dòng Khuyến mãi (Voucher) - Luôn hiển thị 3 hàng: Tạm tính / Khuyến mãi / Tổng cộng
    var discountRow = document.getElementById("checkoutDiscountRow");
    var discountVal = document.getElementById("checkoutDiscountVal");
    var discountLabel = document.getElementById("checkoutDiscountLabel");
    if (discountRow) {
      discountRow.style.display = "flex";
      if (discount > 0 && state.appliedCoupons.length) {
        if (discountVal) discountVal.textContent = "-" + formatCurrency(discount);
        if (discountLabel) discountLabel.textContent = "Khuyến mãi (" + state.appliedCoupons[0].code + ")";
      } else {
        if (discountVal) discountVal.textContent = "0 đ";
        if (discountLabel) discountLabel.textContent = "Khuyến mãi";
      }
    }

    // Cập nhật dòng Tiết kiệm được (Kiểu Kingfoodmart)
    var savingsRow = document.getElementById("checkoutSavingsRow");
    var savingsVal = document.getElementById("checkoutSavingsVal");
    if (savingsRow && savingsVal) {
      if (totalSavings > 0) {
        savingsRow.style.display = "flex";
        savingsVal.textContent = formatCurrency(totalSavings);
      } else {
        savingsRow.style.display = "none";
      }
    }

    if (typeof updateCheckoutMobileStickyBar === "function") {
      updateCheckoutMobileStickyBar(grandTotal, totalSavings);
    }

    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(syncCheckoutTicketNotch);
    } else {
      syncCheckoutTicketNotch();
    }

    if (!checkoutItems) return;
    if (!detailedCart.length) {
      if (!state.products || !state.products.length) {
        checkoutItems.innerHTML =
          '<div style="display:flex;flex-direction:column;gap:14px;padding:4px 0;">' +
            '<div style="display:flex;flex-direction:column;gap:8px;padding-bottom:12px;border-bottom:1px solid #f1f5f9;">' +
              '<div style="display:flex;align-items:center;gap:10px;"><div class="product-thumb" style="width:42px;height:42px;border-radius:8px;flex-shrink:0;"></div><div style="flex:1;display:flex;flex-direction:column;gap:6px;"><div class="product-thumb" style="height:13px;width:78%;border-radius:4px;"></div><div class="product-thumb" style="height:13px;width:48%;border-radius:4px;"></div></div></div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;"><div class="product-thumb" style="height:14px;width:76px;border-radius:4px;"></div><div class="product-thumb" style="height:12px;width:20px;border-radius:4px;"></div></div>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:8px;">' +
              '<div style="display:flex;align-items:center;gap:10px;"><div class="product-thumb" style="width:42px;height:42px;border-radius:8px;flex-shrink:0;"></div><div style="flex:1;display:flex;flex-direction:column;gap:6px;"><div class="product-thumb" style="height:13px;width:68%;border-radius:4px;"></div><div class="product-thumb" style="height:13px;width:40%;border-radius:4px;"></div></div></div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;"><div class="product-thumb" style="height:14px;width:76px;border-radius:4px;"></div><div class="product-thumb" style="height:12px;width:20px;border-radius:4px;"></div></div>' +
            '</div>' +
          '</div>';
        return;
      }
      checkoutItems.innerHTML =
        '<div class="empty-state" style="padding: 20px 0; text-align: center;">' +
          '<div style="color: #64748b; font-size: 0.92rem; margin-bottom: 12px;">Chưa có file nào trong giỏ hàng.</div>' +
          '<button type="button" class="button-primary" id="btnEmptyCartBackToCatalog" style="height: 40px; padding: 0 18px; border-radius: 10px; font-size: 0.86rem; font-weight: 600;">Chọn mẫu file</button>' +
        '</div>';
      var emptyBackBtn = document.getElementById("btnEmptyCartBackToCatalog");
      if (emptyBackBtn) {
        emptyBackBtn.addEventListener("click", function() {
          closeCheckout();
        });
      }
      renderCheckoutOrderBump();
      renderCheckoutUpsell();
      return;
    }

    const giftCoupon = state.appliedCoupons.find(c => c.type === 'gift');
    const gift = giftCoupon && getProductById(giftCoupon.reward_ids[0]);
    if (gift) detailedCart = detailedCart.concat({product:{...gift, name:'Quà tặng · ' + gift.name, _isGiftReward: true}, quantity:1, total:0});

    checkoutItems.innerHTML = detailedCart
      .map(function (item) {
        var p = item.product;
        var productImage = p.previewImageUrl || p.thumbnailUrl || "";
        var isCombo = isComboProduct(p);

        // Tính giá gốc (originalPrice) - bỏ qua file mua kèm < 10.000đ
        var effectiveItemOrig = getEffectiveProductOriginalPrice(p);
        var origPrice = (effectiveItemOrig && effectiveItemOrig > p.price) ? effectiveItemOrig : 0;

        var removeBtnHtml = !p._isGiftReward ? (
          '<button type="button" class="btn-checkout-remove-item" data-remove-id="' + escapeHtml(p.id) + '" title="Bỏ file này khỏi đơn" aria-label="Xóa file">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
          '</button>'
        ) : '';

        // Dòng giá theo chuẩn Kingfoodmart:
        // Giá bán thực tế (đen đậm): 35.000 đ
        // Giá gốc (gạch ngang màu xám/xanh nhạt bên cạnh): ~44.000 đ~ kèm nhãn nhỏ Ưu đãi màu cam nhạt
        var priceBlockHtml = '<div class="checkout-product-price-col">' +
          '<div class="checkout-product-price-current font-mono">' + formatCurrency(item.total) + '</div>';

        if (origPrice && origPrice > p.price) {
          priceBlockHtml += '<span class="checkout-product-price-original font-mono">' + formatCurrency(origPrice * item.quantity) + '</span>';
        }
        priceBlockHtml += '</div>';

        var itemDiscountPct = (origPrice && origPrice > p.price) ? Math.round((1 - p.price / origPrice) * 100) : 0;
        var discountTagHtml = itemDiscountPct > 0 ? '<span class="checkout-combo-promo-tag">-' + itemDiscountPct + '%</span>' : '';

        // NẾU LÀ SẢN PHẨM COMBO: Render theo cấu trúc khung nét đứt + thumbnail món con + hàng giá đáy
        if (isCombo) {
          var childrenHtml = '';
          var comboChildList = resolveComboItems(p);
          if (comboChildList.length > 0) {
            childrenHtml = '<div class="checkout-combo-children-list">' +
              comboChildList.map(function(child) {
                var cName = child.product_name || child.name || "File đã mua";
                var cProd = child.product_id ? getProductById(child.product_id) : null;
                var cImg = (cProd && (cProd.previewImageUrl || cProd.thumbnailUrl)) || "";
                return '<div class="checkout-combo-child-item">' +
                  '<div class="checkout-combo-child-left">' +
                    '<div class="checkout-combo-child-thumb"' + (cImg ? ' style="background-image:url(&quot;' + escapeHtml(cImg) + '&quot;)"' : '') + '></div>' +
                    '<span class="checkout-combo-child-title" title="' + escapeHtml(cName) + '">' + escapeHtml(cName) + '</span>' +
                  '</div>' +
                '</div>';
              }).join('') +
            '</div>';
          }

          var comboFooterPriceHtml =
            '<div class="checkout-combo-footer-row">' +
              '<div class="checkout-combo-footer-prices">' +
                (origPrice && origPrice > p.price ? '<span class="checkout-combo-price-orig font-mono">' + formatCurrency(origPrice * item.quantity) + '</span>' : '') +
                discountTagHtml +
              '</div>' +
              '<span class="checkout-combo-price-now font-mono">' + formatCurrency(item.total) + '</span>' +
            '</div>';

          return (
            '<div class="checkout-combo-container">' +
              '<div class="checkout-combo-dashed-box">' +
                '<div class="checkout-combo-main-row">' +
                  '<div class="checkout-product-avatar"' + (productImage ? ' style="background-image:url(&quot;' + escapeHtml(productImage) + '&quot;)"' : '') + '></div>' +
                  '<div class="checkout-product-copy">' +
                    '<div class="checkout-combo-header-title">' + escapeHtml(p.name) + '</div>' +
                  '</div>' +
                  removeBtnHtml +
                '</div>' +
                childrenHtml +
              '</div>' +
              comboFooterPriceHtml +
            '</div>'
          );
        }

        // SẢN PHẨM ĐƠN LẺ BÌNH THƯỜNG: Đồng bộ bố cục 2 hàng (Tên + × ở trên, Giá + x1 ở dưới giống Combo)
        return (
          '<div class="checkout-product-row checkout-product-row-stacked">' +
            '<div class="checkout-product-top-row">' +
              '<div class="checkout-product-avatar"' + (productImage ? ' style="background-image:url(&quot;' + escapeHtml(productImage) + '&quot;)"' : '') + '></div>' +
              '<div class="checkout-product-copy">' +
                '<div class="checkout-product-heading-1">' + escapeHtml(p.name) + '</div>' +
              '</div>' +
              removeBtnHtml +
            '</div>' +
            '<div class="checkout-combo-footer-row">' +
              '<div class="checkout-combo-footer-prices">' +
                (origPrice && origPrice > p.price ? '<span class="checkout-combo-price-orig font-mono">' + formatCurrency(origPrice * item.quantity) + '</span>' : '') +
                discountTagHtml +
              '</div>' +
              '<span class="checkout-combo-price-now font-mono">' + formatCurrency(item.total) + '</span>' +
            '</div>' +
          '</div>'
        );
      })
      .join("");

    Array.prototype.forEach.call(checkoutItems.querySelectorAll(".btn-checkout-remove-item"), function(btn) {
      btn.addEventListener("click", function(e) {
        e.preventDefault();
        e.stopPropagation();
        var removeId = btn.getAttribute("data-remove-id");
        if (removeId) {
          removeFromCart(removeId);
          invalidateActiveOrderOnCartOrCouponChange("Đã cập nhật lại đơn hàng!");
        }
      });
    });

    renderCheckoutOrderBump();
    renderCheckoutUpsell();
  }

  function renderCheckoutOrderBump() {
    var bumpBox = document.getElementById("checkoutOrderBumpBox");
    var bumpList = document.getElementById("checkoutOrderBumpList");
    if (!bumpBox || !bumpList) return;
    if (isWebAppCart()) {
      bumpBox.style.display = "none";
      return;
    }

    var cartIds = new Set();
    var mainCartCats = new Set();
    var allCartCats = new Set();
    var comboChildIds = new Set();

    (state.cart || []).forEach(function(item) {
      cartIds.add(item.productId);
      var p = getProductById(item.productId);
      if (p) {
        if (p.categoryId) {
          allCartCats.add(p.categoryId);
          if ((Number(p.price) || 0) >= 10000) {
            mainCartCats.add(p.categoryId);
          }
        }
        if (Array.isArray(p.combo_items)) {
          p.combo_items.forEach(function(cId) { comboChildIds.add(cId); });
        }
      }
    });

    var cartCats = mainCartCats.size > 0 ? mainCartCats : allCartCats;

    var bumpItems = (data.products || []).filter(function(prod) {
      var pr = Number(prod.price) || 0;
      return pr > 0 && pr < 10000 && !comboChildIds.has(prod.id);
    });

    if (!bumpItems.length) {
      bumpBox.style.display = "none";
      return;
    }

    // Ưu tiên sản phẩm cùng lĩnh vực trước, sau đó bổ sung lĩnh vực khác (tối đa 6 món trượt ngang)
    var sortByPriceAsc = function(a, b) {
      return (Number(a.price) || 0) - (Number(b.price) || 0);
    };
    var sameCatItems = bumpItems.filter(function(p) { return cartCats.has(p.categoryId); }).sort(sortByPriceAsc);
    var crossCatItems = bumpItems.filter(function(p) { return !cartCats.has(p.categoryId); }).sort(sortByPriceAsc);

    var displayBumps = sameCatItems.concat(crossCatItems).slice(0, 6);
    bumpBox.style.display = "block";
    var bumpTitleEl = bumpBox.querySelector(".order-bump-title");
    if (bumpTitleEl) {
      var curSub = typeof getCartSubtotal === "function" ? getCartSubtotal() : 0;
      var curDisc = Number(state.discountAmount || 0);
      var nextBumpCp = (curDisc <= 0 && typeof findNextHigherCouponForProgress === "function" && typeof getPublicCouponCandidates === "function")
        ? findNextHigherCouponForProgress(getPublicCouponCandidates(), curSub)
        : null;
      if (nextBumpCp && Number(nextBumpCp.min_order || 0) > curSub) {
        var needAmt = Math.max(0, Number(nextBumpCp.min_order) - curSub);
        var rwText = nextBumpCp.type === "fixed" ? formatCurrency(nextBumpCp.value || 0) : (Number(nextBumpCp.value || 0) + "%");
        bumpTitleEl.innerHTML = 'Mua thêm <strong>' + formatCurrency(needAmt) + '</strong> để mở khoá ưu đãi <strong>' + rwText + '</strong>';
      } else {
        bumpTitleEl.textContent = "Mua kèm nhanh (Từ 2.000đ – 9.000đ)";
      }
    }

    var formatBumpName = function(rawName) {
      var str = String(rawName || "").trim();
      if (!str) return "";
      var letters = str.replace(/[^A-Za-zÀ-ỹ]/g, "");
      var upperLetters = str.replace(/[^A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼỀỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴÝỶỸ]/g, "");
      if (letters.length > 0 && upperLetters.length / letters.length >= 0.7) {
        var lower = str.toLowerCase();
        lower = lower.charAt(0).toUpperCase() + lower.slice(1);
        var acronyms = ["SOP", "SME", "KPI", "HR", "BHXH", "BHYT", "VAT", "TNCN", "TNDN", "TT133", "TT200", "AI", "B2B", "B2C", "CEO", "CFO", "OKR", "CRM", "ERP", "ROI", "PDF", "CV"];
        acronyms.forEach(function(acr) {
          var re = new RegExp("(^|[^A-Za-zÀ-ỹ0-9])(" + acr.toLowerCase() + ")(?=[^A-Za-zÀ-ỹ0-9]|$)", "g");
          lower = lower.replace(re, function(_, p1) { return p1 + acr; });
        });
        lower = lower.replace(/\bfreelancer\b/g, "Freelancer")
                     .replace(/\bcontent\b/g, "Content")
                     .replace(/\bchecklist\b/g, "Checklist")
                     .replace(/\bexcel\b/g, "Excel")
                     .replace(/\bgoogle sheets\b/g, "Google Sheets");
        return lower;
      }
      return str;
    };

    var checkIconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    var plusIconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
    var bumpSig = displayBumps.map(function(item) { return item.id; }).join(",");

    if (bumpList.dataset.bumpSig === bumpSig && bumpList.querySelectorAll(".order-bump-slide-card").length === displayBumps.length) {
      Array.prototype.forEach.call(bumpList.querySelectorAll(".order-bump-slide-card"), function(card) {
        var id = card.getAttribute("data-bump-id");
        var isSelected = cartIds.has(id);
        card.classList.toggle("is-selected", isSelected);
        var addBadge = card.querySelector(".order-bump-slide-add");
        if (addBadge) addBadge.innerHTML = isSelected ? checkIconSvg : plusIconSvg;
      });
      return;
    }

    bumpList.dataset.bumpSig = bumpSig;
    bumpList.innerHTML = displayBumps.map(function(item) {
      var isSelected = cartIds.has(item.id);
      var rawImgUrl = normalizeAssetUrl(item.previewImageUrl || item.thumbnailUrl || "");
      var imgUrl = getBumpThumbUrl(rawImgUrl);
      var iconSvg = isSelected ? checkIconSvg : plusIconSvg;
      var safeName = formatBumpName(item.name);
      return (
        '<div class="order-bump-slide-card' + (isSelected ? ' is-selected' : '') + '" data-bump-id="' + escapeHtml(item.id) + '" role="button" tabindex="0">' +
          '<div class="order-bump-slide-thumb">' +
            (imgUrl ? '<img src="' + escapeHtml(imgUrl) + '" data-fb="' + escapeHtml(rawImgUrl) + '" onerror="if(this.dataset.fb&&this.src!==this.dataset.fb){this.src=this.dataset.fb;}" alt="' + escapeHtml(safeName) + '" decoding="async" />' : '') +
            '<span class="order-bump-slide-add" aria-hidden="true">' + iconSvg + '</span>' +
          '</div>' +
          '<div class="order-bump-slide-name" title="' + escapeHtml(safeName) + '">' + escapeHtml(safeName) + '</div>' +
          '<div class="order-bump-slide-price">+' + formatCurrency(item.price) + '</div>' +
        '</div>'
      );
    }).join("");

    Array.prototype.forEach.call(bumpList.querySelectorAll(".order-bump-slide-card"), function(card) {
      card.addEventListener("click", function() {
        var id = card.getAttribute("data-bump-id");
        if (!id) return;
        var currentlySelected = card.classList.contains("is-selected");
        if (!currentlySelected) {
          addToCart(id, { openDrawer: false, sourceElement: card });
          showToast("Đã thêm file mua kèm vào đơn hàng!");
        } else {
          removeFromCart(id);
        }
        invalidateActiveOrderOnCartOrCouponChange("Đã cập nhật lại đơn hàng!");
        renderCart();
        renderCheckoutSummary();
      });
    });
  }

  function renderCheckoutUpsell() {
    var upsellBox = document.getElementById("checkoutUpsellBox");
    var upsellList = document.getElementById("checkoutUpsellList");
    if (!upsellBox || !upsellList) return;
    if (isWebAppCart()) {
      upsellBox.style.display = "none";
      return;
    }

    // 1. Gom toàn bộ ID của sản phẩm trong giỏ và các file con của combo trong giỏ
    var excludedProductIds = new Set();
    (state.cart || []).forEach(function(item) {
      excludedProductIds.add(item.productId);
      var p = getProductById(item.productId);
      if (p) {
        if (Array.isArray(p.combo_items)) {
          p.combo_items.forEach(function(cId) { excludedProductIds.add(cId); });
        }
      }
    });

    // 2. Lọc sản phẩm gợi ý: Không nằm trong danh sách đã có trong đơn và không trùng nhóm File 9K (< 10.000đ)
    var availableUpsells = (data.products || []).filter(function(prod) {
      var pr = Number(prod.price) || 0;
      if (pr > 0 && pr < 10000) return false;
      return !excludedProductIds.has(prod.id);
    });

    if (!availableUpsells.length) {
      upsellBox.style.display = "none";
      return;
    }

    // Chọn 3 sản phẩm phù hợp nhất để hiển thị lưới chân trang Checkout
    var upsellItems = availableUpsells.slice(0, 3);
    upsellBox.style.display = "block";

    upsellList.innerHTML = upsellItems.map(function(item) {
      return buildStorefrontProductCardHtml(item, { showAddToCart: true, eager: true });
    }).join("");
    Array.prototype.forEach.call(upsellList.querySelectorAll("img.product-thumb-img"), function (img) {
      if (img.complete && img.parentElement) {
        img.parentElement.classList.add("is-loaded");
        if (img.naturalWidth === 0) img.parentElement.classList.add("is-placeholder");
      }
    });

    // Bấm nút "Thêm giỏ" trên thẻ: Tự động cập nhật vào đơn hàng ở trên
    Array.prototype.forEach.call(upsellList.querySelectorAll(".btn-checkout-related-add"), function(btn) {
      btn.addEventListener("click", function(e) {
        e.preventDefault();
        e.stopPropagation();
        var id = btn.getAttribute("data-cart-id");
        if (id) {
          handleCardCartToggle(id, btn, { actionSource: "checkout_related" });
          invalidateActiveOrderOnCartOrCouponChange("Đã cập nhật lại đơn hàng!");
          renderCart();
        }
      });
    });

    // Bấm vào thân thẻ: Mở xem chi tiết file
    Array.prototype.forEach.call(upsellList.querySelectorAll(".product-card"), function(card) {
      card.addEventListener("click", function(e) {
        if (e.target.closest(".btn-checkout-related-add")) return;
        var pId = card.getAttribute("data-detail-id");
        if (pId) openDetail(pId);
      });
    });
  }


  var _flashSaleInterval = null;
  function startFlashSaleCountdown() {
    if (_flashSaleInterval) clearInterval(_flashSaleInterval);
    function updateTimer() {
      var now = new Date();
      var end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
      var diff = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
      var h = String(Math.floor(diff / 3600)).padStart(2, "0");
      var m = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
      var s = String(diff % 60).padStart(2, "0");
      var formatted = h + ":" + m + ":" + s;
      var el = document.getElementById("detailFlashSaleTimer");
      if (el) el.textContent = formatted;
      var stickyEl = document.getElementById("checkoutStickyCountdown");
      if (stickyEl) stickyEl.textContent = formatted;
    }
    updateTimer();
    _flashSaleInterval = setInterval(updateTimer, 1000);
  }

  function openDetail(productId) {
    flushScreenDwell("detail");
    trackCartEvent("view_detail", productId);
    setTimeout(startFlashSaleCountdown, 50);
    try {
      if (!isAdminVisitor() && !sessionStorage.getItem("fdl_detail_session_sent")) {
        sessionStorage.setItem("fdl_detail_session_sent", "1");
        sendTelemetry({
          type: "button_click",
          session_id: telemetrySessionId,
          button_key: "xem_chi_tiet_phien",
          source: telemetrySource
        });
      }
    } catch (e) {}
    try {
      console.log('Opening detail for product:', productId);
    var product = getProductById(productId);
    if (!product) {
      var targetBody = detailBody || detailContent;
      if (state.isLoadingProducts && targetBody) {
        if (detailTitle) detailTitle.innerHTML = '<div class="skeleton-line skeleton-shimmer" style="width:220px;height:18px;"></div>';
        targetBody.innerHTML =
          '<div class="detail-fullpage-layout" style="padding-top:16px;">' +
            '<div class="detail-skeleton-grid" aria-hidden="true">' +
              '<div class="detail-media-square skeleton-shimmer" style="border-radius:14px;"></div>' +
              '<div style="display:flex;flex-direction:column;gap:12px;">' +
                '<div class="skeleton-line skeleton-shimmer" style="width:82%;height:26px;"></div>' +
                '<div class="skeleton-line skeleton-shimmer" style="width:94%;height:14px;"></div>' +
                '<div class="skeleton-line skeleton-shimmer" style="width:76%;height:14px;"></div>' +
                '<div class="skeleton-line skeleton-shimmer" style="width:100%;height:110px;border-radius:12px;margin-top:6px;"></div>' +
                '<div class="skeleton-line skeleton-shimmer" style="width:100%;height:44px;border-radius:10px;margin-top:4px;"></div>' +
                '<div class="skeleton-line skeleton-shimmer" style="width:100%;height:44px;border-radius:10px;"></div>' +
              '</div>' +
            '</div>' +
          '</div>';
        setActiveScreen("detail");
      }
      return;
    }

    state.selectedProductId = product.id;
    trackTikTokEvent("ViewContent", {
      contents: [{
        content_id: product.id,
        content_type: "product",
        content_name: product.name || ""
      }],
      value: Number(product.price) || 0,
      currency: "VND"
    });
    if (detailTitle) {
      var cleanDetailTag = String(product.tag || (isCombo ? 'TIẾT KIỆM' : 'BÁN CHẠY')).replace(/^\[+|\]+$/g, '').trim();
      detailTitle.innerHTML = '<h1 class="detail-h1-title">' + ((product.tag || isCombo || product.price >= 80000) ? '<span class="product-badge-inline' + (isCombo ? ' is-combo' : '') + '" style="vertical-align:middle;margin-right:6px;">' + escapeHtml(cleanDetailTag) + '</span>' : '') + escapeHtml(product.name) + '</h1>';
    }

    // Update cart badge in detail topbar if present
    var cartBadgeDetail = document.getElementById("cartCountDetail");
    if (cartBadgeDetail) {
      var totalQty = getCartCount();
      cartBadgeDetail.textContent = totalQty;
    }

    var isPinned = (product.is_pinned === true || product.is_pinned === 'true');
    var isWebApp = product.type === "web_app";
    var isAppsScript = !isWebApp && product.type === "apps_script";
    var isGoogleDocs = product.type === "google_docs";
    var isGoogleSheet = !isWebApp && !isAppsScript && !isGoogleDocs && (product.type === "google_sheets" || !!product.sheetUrl);
    var isCombo = product.categoryId === "combo" || product.type === "combo";
    var typeLabel = isWebApp ? "Web App" : (isAppsScript ? "App Script" : (isCombo ? "Combo" : (isGoogleDocs ? "Google Docs" : (isGoogleSheet ? "Google Sheets" : "Excel"))));

    var effectiveOriginal = getEffectiveProductOriginalPrice(product);
    var hasDiscount = effectiveOriginal && effectiveOriginal > product.price;
    var discountPercent = hasDiscount ? Math.round((1 - product.price / effectiveOriginal) * 100) : 0;

    var ratingInfo = getProductRatingDisplay(product);
    var coverImg = product.previewImageUrl || product.thumbnailUrl || '';

    // BUILD GALLERY IMAGES
    var galleryList = [];
    if (coverImg) {
      galleryList.push(coverImg);
    }

    // NẾU LÀ SẢN PHẨM COMBO: Tự động gom thêm toàn bộ ảnh bìa / gallery của các file con thành phần
    if (isCombo && Array.isArray(product.combo_items) && product.combo_items.length > 0) {
      product.combo_items.forEach(function(childId) {
        var childProd = getProductById(childId);
        if (childProd) {
          var childCover = childProd.previewImageUrl || childProd.thumbnailUrl;
          if (childCover && galleryList.indexOf(childCover) === -1) {
            galleryList.push(childCover);
          }
          var childGallery = childProd.gallery || childProd.previewImages || childProd.images || [];
          if (Array.isArray(childGallery)) {
            childGallery.forEach(function(gUrl) {
              if (typeof gUrl === 'string' && gUrl.trim() && galleryList.indexOf(gUrl) === -1) {
                galleryList.push(gUrl);
              }
            });
          }
        }
      });
    }

    var rawGallery = [];
    if (Array.isArray(product.gallery) && product.gallery.length > 0) {
      rawGallery = product.gallery;
    } else if (Array.isArray(product.previewImages) && product.previewImages.length > 0) {
      rawGallery = product.previewImages;
    } else if (Array.isArray(product.images) && product.images.length > 0) {
      rawGallery = product.images;
    }
    rawGallery.forEach(function(url) {
      if (typeof url === 'string' && url.trim().length > 0 && galleryList.indexOf(url) === -1) {
        galleryList.push(url);
      }
    });

    var hasMultipleImages = galleryList.length > 1;

    // LEFT COLUMN: 1x1 Media & Carousel/Thumbnails
    var initialImage = galleryList[0] || coverImg;
    var thumbsHtml = '';
    if (hasMultipleImages) {
      thumbsHtml = '<div class="detail-thumbnails-row" id="detailThumbnailsRow">' +
        galleryList.map(function(url, idx) {
          return '<button type="button" class="detail-thumb-btn ' + (idx === 0 ? 'active' : '') + '" data-index="' + idx + '" aria-label="Xem ảnh ' + (idx + 1) + '">' +
            '<img src="' + escapeHtml(url) + '" alt="Thumb ' + (idx + 1) + '" loading="lazy" />' +
          '</button>';
        }).join('') +
      '</div>';
    }

    var arrowsHtml = '';
    if (hasMultipleImages) {
      arrowsHtml =
        '<button type="button" class="detail-gallery-nav-btn prev" id="btnGalleryPrev" aria-label="Ảnh trước">' +
          '<svg fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>' +
        '</button>' +
        '<button type="button" class="detail-gallery-nav-btn next" id="btnGalleryNext" aria-label="Ảnh kế tiếp">' +
          '<svg fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>' +
        '</button>';
    }

    var backBarHtml =
      '<div class="detail-back-bar-wrapper">' +
        '<div class="detail-back-bar-container">' +
          '<button type="button" class="btn-detail-back-left" onclick="window.closeDetailModal && window.closeDetailModal();" aria-label="Trở lại">' +
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
              '<line x1="19" y1="12" x2="5" y2="12"></line>' +
              '<polyline points="12 19 5 12 12 5"></polyline>' +
            '</svg>' +
            '<span>Trở lại danh sách file</span>' +
          '</button>' +
        '</div>' +
      '</div>';

    var currentCartQty = getCartCount();
    var cartBadgeText = currentCartQty > 99 ? "99+" : String(currentCartQty);
    var mobileOverlayNavHtml =
      '<div class="detail-mobile-overlay-nav" id="detailMobileOverlayNav">' +
        '<button type="button" class="detail-overlay-icon-btn" id="detailMobileBackBtn" onclick="window.closeDetailModal && window.closeDetailModal();" aria-label="Quay lại">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>' +
        '</button>' +
        '<div class="detail-overlay-scroll-title">' + escapeHtml(product.name) + '</div>' +
        '<div class="detail-overlay-right-group">' +
          '<button type="button" class="detail-overlay-icon-btn btn-detail-copy-link" id="detailMobileShareBtn" aria-label="Chia sẻ sản phẩm" title="Sao chép link sản phẩm">' +
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>' +
          '</button>' +
          '<button type="button" class="detail-overlay-icon-btn detail-overlay-cart-btn" id="detailMobileCartBtn" aria-label="Giỏ hàng">' +
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>' +
            '<span class="detail-overlay-cart-badge" id="detailMobileCartBadge" style="display:' + (currentCartQty > 0 ? 'inline-flex' : 'none') + ';">' + cartBadgeText + '</span>' +
          '</button>' +
        '</div>' +
      '</div>';

    var mediaCounterHtml = hasMultipleImages
      ? '<span class="detail-media-counter" id="detailMediaCounter">1/' + galleryList.length + '</span>'
      : '';

    var mediaStageHtml = '';
    if (hasMultipleImages) {
      mediaStageHtml = '<div class="detail-media-track" id="detailMediaTrack">' +
        galleryList.map(function(src, idx) {
          return '<div class="detail-media-slide"><img ' + (idx === 0 ? 'id="detailMainFeaturedImage" fetchpriority="high" ' : (idx > 1 ? 'loading="lazy" ' : '')) + 'src="' + escapeHtml(src) + '" alt="' + escapeHtml(product.name) + '" decoding="async" draggable="false" ' + (idx === 0 ? 'onload="var sq=document.getElementById(\'detailMediaSquare\');if(sq)sq.classList.add(\'is-loaded\')" onerror="var sq=document.getElementById(\'detailMediaSquare\');if(sq)sq.classList.add(\'is-loaded\',\'is-placeholder\')" ' : '') + '/></div>';
        }).join('') +
      '</div>';
    } else if (initialImage) {
      mediaStageHtml = '<img id="detailMainFeaturedImage" src="' + escapeHtml(initialImage) + '" alt="' + escapeHtml(product.name) + '" onload="var sq=document.getElementById(\'detailMediaSquare\');if(sq)sq.classList.add(\'is-loaded\')" onerror="var sq=document.getElementById(\'detailMediaSquare\');if(sq)sq.classList.add(\'is-loaded\',\'is-placeholder\')" />';
    } else {
      mediaStageHtml = '<div style="font-size:2.5rem; font-weight:800; color:#059669;">FILE</div>';
    }

    var detailSquareCls = (!hasMultipleImages && !initialImage) ? 'detail-media-square is-placeholder is-loaded' : 'detail-media-square';
    var mediaHtml =
      '<div class="detail-col-media">' +
        '<div class="' + detailSquareCls + '" id="detailMediaSquare">' +
          mobileOverlayNavHtml +
          '<div class="detail-media-badges">' +
            '<span class="detail-media-badge-type">' + typeLabel + '</span>' +
            (hasDiscount ? '<span class="detail-media-badge-discount">-' + discountPercent + '%</span>' : '') +
          '</div>' +
          mediaStageHtml +
          '<div class="detail-zoom-lens" id="detailZoomLens"></div>' +
          arrowsHtml +
          mediaCounterHtml +
        '</div>' +
        '<div class="detail-zoom-preview" id="detailZoomPreview"></div>' +
        thumbsHtml +
      '</div>';

    // RIGHT COLUMN: Info, Price, Actions, Full Specs
    var discountTagHtml = (hasDiscount && discountPercent > 0)
      ? '<span class="detail-price-discount-tag">-' + discountPercent + '%</span>'
      : '';
    var priceFormatted = Number(product.price || 0).toLocaleString('vi-VN') + '<span class="detail-currency">đ</span>';
    var originalPriceHtml = hasDiscount
      ? '<span class="detail-price-original">' + Number(effectiveOriginal).toLocaleString('vi-VN') + '<span class="detail-currency-sub">đ</span></span>'
      : '';
    var childSavings = isCombo ? getComboChildSavings(product) : 0;
    var comboSavingsPillHtml = childSavings > 0
      ? '<div class="detail-combo-savings-pill"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg><span>Tiết kiệm thêm <strong>' + formatCurrency(childSavings) + '</strong> so với mua lẻ từng file</span></div>'
      : '';

    // Tìm ưu đãi / mã giảm giá khả dụng realtime theo sản phẩm đang xem
    var buildDetailPromoHtml = function() {
      var html = '';
      try {
        var prodPrice = Number(product.price || 0);
        var nowYMD = typeof getLocalDateKey === "function" ? getLocalDateKey() : "";
        var urlAutoCode = typeof getActiveUrlAutoCoupon === "function" ? getActiveUrlAutoCoupon() : "";
        var matchedPromo = null;
        var matchedPromoSave = 0;

        var evalSingleProductCoupon = function(c, allowPrivate) {
          if (!c || c.is_active === false) return 0;
          if (!allowPrivate && (c.is_public === false || c.is_private === true)) return 0;
          var code = String(c.code || c.id || "").toUpperCase();
          if (code === "TRIAN20" || code === "TRIAN" || code === "GIUCHANG10" || code === "GIUCHAN" || c.type === "returning") return 0;
          if (nowYMD && c.start_date && nowYMD < c.start_date) return 0;
          if (nowYMD && c.end_date && nowYMD > c.end_date) return 0;
          var scope = c.scope || "all";
          if (scope === "combo" && !isCombo) return 0;
          if (scope === "single" && isCombo) return 0;
          if (scope.indexOf("category:") === 0 && scope !== ("category:" + product.categoryId)) return 0;
          if (scope.indexOf("product:") === 0 && scope !== ("product:" + product.id)) return 0;
          if (Number(c.min_items || 0) > 1) return 0;
          if (prodPrice < Number(c.min_order || 0)) return 0;
          var val = Number(c.value || 0);
          var amt = c.type === "fixed" ? val : (c.type === "percent" ? Math.round(prodPrice * val / 100) : 0);
          var cap = Number(c.max_discount || 0);
          if (c.type === "percent" && cap > 0) amt = Math.min(amt, cap);
          return amt;
        };

        if (urlAutoCode && typeof findCachedCouponByCode === "function") {
          var urlCouponObj = findCachedCouponByCode(urlAutoCode);
          if (urlCouponObj) {
            var urlSave = evalSingleProductCoupon(urlCouponObj, true);
            if (urlSave > 0) {
              matchedPromo = urlCouponObj;
              matchedPromoSave = urlSave;
            }
          }
        }

        var promoCandidates = (typeof cachedActiveCoupons !== "undefined" && Array.isArray(cachedActiveCoupons) && cachedActiveCoupons.length)
          ? cachedActiveCoupons
          : [];

        if (!matchedPromo && promoCandidates.length) {
          var bestSingleAmt = 0;
          promoCandidates.forEach(function(c) {
            var amt = evalSingleProductCoupon(c, false);
            if (amt > bestSingleAmt) {
              bestSingleAmt = amt;
              matchedPromo = c;
              matchedPromoSave = amt;
            }
          });
        }

        var nextTierCoupon = null;
        if (!matchedPromo && promoCandidates.length) {
          var higherList = promoCandidates.filter(function(c) {
            if (!c || c.is_active === false || c.is_public === false || c.is_private === true) return false;
            var code = String(c.code || c.id || "").toUpperCase();
            if (code === "TRIAN20" || code === "TRIAN" || code === "GIUCHANG10" || code === "GIUCHAN" || c.type === "returning") return false;
            var scope = c.scope || "all";
            if (scope === "combo" && !isCombo) return false;
            if (scope === "single" && isCombo) return false;
            if (scope.indexOf("category:") === 0 && scope !== ("category:" + product.categoryId)) return false;
            if (scope.indexOf("product:") === 0 && scope !== ("product:" + product.id)) return false;
            return Number(c.min_order || 0) > prodPrice;
          }).sort(function(a, b) {
            return Number(a.min_order || 0) - Number(b.min_order || 0);
          });
          if (higherList.length) nextTierCoupon = higherList[0];
        }

        if (matchedPromo && matchedPromoSave > 0) {
          var promoCodeRaw = String(matchedPromo.code || matchedPromo.id || '').toUpperCase();
          var promoCodeText = escapeHtml(promoCodeRaw);
          var isAlreadyApplied = Array.isArray(state.appliedCoupons) && state.appliedCoupons.some(function(c) {
            return String(c.code || c.id || '').toUpperCase() === promoCodeRaw;
          });
          html +=
            '<div class="detail-coupon-card">' +
              '<div class="detail-promo-inline" style="justify-content:space-between;gap:8px;">' +
                '<span style="display:inline-flex;align-items:center;gap:6px;min-width:0;">' +
                  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>' +
                  '<span>Mã <strong>' + promoCodeText + '</strong> giảm thêm <strong>' + formatCurrency(matchedPromoSave) + '</strong></span>' +
                '</span>' +
                '<button type="button" class="detail-promo-apply-btn' + (isAlreadyApplied ? ' is-applied' : '') + '" id="detailApplyCouponBtn" data-coupon-code="' + promoCodeText + '" style="flex-shrink:0;">' +
                  (isAlreadyApplied ? 'Đã lưu mã' : 'Lưu &amp; Áp mã') +
                '</button>' +
              '</div>' +
            '</div>';
        } else if (nextTierCoupon) {
          var upCodeRaw = String(nextTierCoupon.code || nextTierCoupon.id || '').toUpperCase();
          var upCode = escapeHtml(upCodeRaw);
          var minOrderVal = Number(nextTierCoupon.min_order || 0);
          var upVal = Number(nextTierCoupon.value || 0);
          var upBenefit = upVal > 0
            ? (nextTierCoupon.type === 'percent' ? ('Giảm ' + upVal + '%') : ('Giảm ' + formatCurrency(upVal)))
            : '';
          html =
            '<div class="detail-promo-inline detail-promo-hint" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<span style="display:inline-flex;align-items:center;gap:6px;min-width:0;">' +
                '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>' +
                '<span>Mã <strong>' + upCode + '</strong> (đơn từ ' + formatCurrency(minOrderVal) + ')</span>' +
              '</span>' +
              (upBenefit ? '<span style="color:#059669;font-weight:700;white-space:nowrap;flex-shrink:0;">' + upBenefit + '</span>' : '') +
            '</div>';
        }
      } catch (promoErr) {}
      return html;
    };
    var detailPromoHtml = '<div id="detailPromoBox">' + buildDetailPromoHtml() + '</div>';

    // Đã bỏ topHighlightsHtml theo yêu cầu (tránh render thô HTML/nội dung dài từ highlights)
    var topHighlightsHtml = '';

    var suitableHtml = (product.suitableFor && String(product.suitableFor).trim() !== '' && product.suitableFor !== 'undefined')
      ? '<div class="detail-spec-card"><div class="detail-spec-title">Phù hợp với</div><div class="detail-spec-val">' + escapeHtml(product.suitableFor) + '</div></div>'
      : '';

    var deliveryHtml = (product.delivery && String(product.delivery).trim() !== '' && product.delivery !== 'undefined')
      ? '<div class="detail-spec-card"><div class="detail-spec-title">Hình thức nhận file</div><div class="detail-spec-val">' + escapeHtml(product.delivery) + '</div></div>'
      : '<div class="detail-spec-card"><div class="detail-spec-title">Hình thức nhận file</div><div class="detail-spec-val">Tự động cấp quyền Drive / Tải file ngay sau khi thanh toán</div></div>';

    var coachingOptionHtml = (product.hasCoaching && product.coachingPrice)
      ? '<div style="display:flex; align-items:center; justify-content:space-between; background:#fffbeb; border:1px solid #fde68a; padding:12px 16px; border-radius:12px;">' +
          '<div style="font-size:0.88rem; color:#92400e; font-weight:600;">' +
            '<span>🎓 ' + escapeHtml(product.coachingTitle || 'Có tùy chọn Kèm 1-1') + '</span>' +
            '<div style="font-size:0.78rem; color:#b45309; font-weight:normal; margin-top:2px;">Kèm riêng 1 buổi ráp số liệu thực tế</div>' +
          '</div>' +
          '<span style="font-weight:700; color:#b45309; font-size:0.95rem; white-space:nowrap;">' + formatCurrency(product.coachingPrice) + '</span>' +
        '</div>'
      : '';

    var highlightsHtml = '';
    if (product.highlights && product.highlights.length) {
      highlightsHtml = '<div style="margin-top: 10px;">' +
        '<div style="font-weight:700; color:#0f172a; margin-bottom:8px; font-size:1rem;">Điểm nổi bật:</div>' +
        '<ul style="margin:0; padding:0; list-style:none; display:flex; flex-direction:column; gap:8px;">' +
        product.highlights.map(function (item) {
          return '<li style="display:flex; align-items:flex-start; gap:10px; font-size:0.94rem; color:#334155; line-height:1.5;">' +
            '<span style="color:#059669; display:inline-flex; align-items:center; flex-shrink:0; margin-top:2px;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg></span>' +
            '<span>' + escapeHtml(item) + '</span>' +
            '</li>';
        }).join('') +
        '</ul></div>';
    }

    var versionsHtml = '';
    if (product.versions && product.versions.length > 0) {
      var vList = product.versions.map(function(v) {
        var dateStr = v.createdAt ? String(v.createdAt).slice(0, 10) : '';
        return '<div style="margin-bottom:8px; padding-bottom:8px; border-bottom:1px dashed #e2e8f0;">' +
                 '<div style="display:flex; justify-content:space-between; margin-bottom:4px;">' +
                   '<strong style="color:var(--mint-strong); font-size:0.9rem;">' + escapeHtml(v.name || 'Phiên bản mới') + '</strong>' +
                   '<span style="color:#64748b; font-size:0.8rem;">' + escapeHtml(dateStr) + '</span>' +
                 '</div>' +
                 '<div style="font-size:0.85rem; color:#475569;">' + escapeHtml(v.description || '') + '</div>' +
               '</div>';
      }).join('');
      versionsHtml = '<div style="background:#f8fafc; padding:14px; border-radius:12px; border:1px solid #e2e8f0; margin-top:10px;">' +
                       '<strong style="display:block; margin-bottom:8px; font-size:0.95rem; color:#0f172a;">Lịch sử cập nhật:</strong>' +
                       vList +
                     '</div>';
    }

    var reviewsHtml = "";

    var formattedDesc = escapeHtml(product.description || '')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n\n/g, '</p><p style="margin-top:10px;">')
      .replace(/\n/g, '<br/>');

    // BUILD HOW IT WORKS & PURCHASE NOTES CARD (Optimate Standard)
    var step4Text = isAppsScript
      ? 'Bấm tạo bản sao vào Google Drive. Sau khi tải xong, chọn menu <strong>File Đi Làm &gt; Mở ứng dụng</strong> và cấp quyền Google lần đầu để sử dụng ngay.'
      : 'Bấm <strong>Tạo bản sao</strong> để lưu file trực tiếp vào Google Drive của bạn và bắt đầu sử dụng.';

    var deviceGuideInHowItWorks = isAppsScript ? (
      '<div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 12px 14px; margin-top: 14px; font-size: 0.85rem; color: #14532d; line-height: 1.5;">' +
        '<div style="font-weight: 700; color: #166534; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect><line x1="12" y1="18" x2="12.01" y2="18"></line></svg>' +
          '<span>Lưu ý về thiết bị sử dụng:</span>' +
        '</div>' +
        '<div style="margin-bottom: 3px;">• <strong>Vận hành hằng ngày:</strong> 100% trên <strong>Điện thoại, iPad/Tablet và Máy tính</strong> (Giao diện Web App chuyên biệt cho di động, lưu icon ra màn hình chính bấm là vào).</div>' +
        '<div>• <strong>Kích hoạt lần đầu (chỉ 1 – 2 phút):</strong> Cần thao tác 1 lần duy nhất trên trình duyệt <strong>Máy tính / Laptop</strong> để Google hiển thị hộp thoại cấp quyền liên kết dữ liệu vào Gmail chính chủ của bạn. Sau khi kích hoạt xong, bạn chỉ cần mở link Web App trên điện thoại dùng vĩnh viễn mà không cần mở lại máy tính nữa.</div>' +
      '</div>'
    ) : '';

    var howItWorksHtml =
      '<div class="detail-how-it-works-box">' +
        '<h4 class="detail-how-title">CÁCH HOẠT ĐỘNG</h4>' +
        '<ol class="detail-how-list">' +
          '<li class="detail-how-item"><span class="detail-how-num">1</span><span>Thêm vào giỏ và hoàn tất thanh toán quét mã VietQR tự động.</span></li>' +
          '<li class="detail-how-item"><span class="detail-how-num">2</span><span>Màn hình hiển thị link nhận file tức thì, đồng thời hệ thống gửi email xác nhận kèm link truy cập vĩnh viễn.</span></li>' +
          '<li class="detail-how-item"><span class="detail-how-num">3</span><span>Mở đường link nhận được từ web hoặc email xác nhận.</span></li>' +
          '<li class="detail-how-item"><span class="detail-how-num">4</span><span>' + step4Text + '</span></li>' +
          '<li class="detail-how-item"><span class="detail-how-num">5</span><span>Nếu có thắc mắc trong quá trình sử dụng, nhắn Zalo <strong>0938 134 576</strong> hoặc email <strong>kiencam.work@gmail.com</strong> để được hỗ trợ nhanh chóng.</span></li>' +
          '<li class="detail-how-item"><span class="detail-how-num">6</span><span>Sản phẩm mua 1 lần sở hữu vĩnh viễn, không thu phí duy trì hàng tháng.</span></li>' +
        '</ol>' +
        deviceGuideInHowItWorks +
        '<div class="detail-how-sep"></div>' +
        '<h4 class="detail-how-title">LƯU Ý QUAN TRỌNG KHI MUA HÀNG</h4>' +
        '<ul class="detail-how-notice-list">' +
          '<li>Sản phẩm được nghiên cứu, phát triển bởi <strong>File Đi Làm</strong> và chỉ được bán chính thức tại <strong>filedilam.vn</strong>. Mọi quyền lợi hỗ trợ kỹ thuật và cập nhật chỉ áp dụng khi mua tại đây.</li>' +
          '<li>Chúng tôi từ chối bảo hành và hỗ trợ đối với các file phân phối trái phép từ nguồn không chính thức.</li>' +
        '</ul>' +
        '<div class="detail-how-sep"></div>' +
        '<h4 class="detail-how-title">BẠN CẦN TƯ VẤN THÊM</h4>' +
        '<p class="detail-how-help-text">Nếu bạn phân vân về tính năng hoặc cần tư vấn thêm, hãy nhắn Zalo <a href="https://zalo.me/0938134576" target="_blank" rel="noopener"><strong>0938 134 576</strong></a> hoặc email <strong>kiencam.work@gmail.com</strong> để bên mình hỗ trợ nhé.</p>' +
      '</div>';

    var tiktokVideoUrl = product.tiktokUrl || (Array.isArray(product.social_posts) && product.social_posts.find(function(s) { return s.platform === 'tiktok' && s.url; }) || {}).url || '';
    var tiktokButtonHtml = tiktokVideoUrl ? (
      '<div class="detail-tiktok-row" style="margin-top: 10px; display: flex; align-items: center; justify-content: center;">' +
        '<a href="' + escapeHtml(tiktokVideoUrl) + '" target="_blank" rel="noopener" style="display: inline-flex; align-items: center; gap: 7px; padding: 8px 16px; border-radius: 9999px; background: #0f172a; color: #ffffff; font-size: 0.85rem; font-weight: 600; text-decoration: none; transition: transform 0.15s ease;" onmouseover="this.style.transform=\'scale(1.02)\'" onmouseout="this.style.transform=\'scale(1)\'">' +
          '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z"/></svg>' +
          '<span>Xem video demo trên TikTok</span>' +
          '<svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>' +
        '</a>' +
      '</div>'
    ) : '';

    var rawDescText = String(product.description || '').trim();
    var descBullets = rawDescText
      ? rawDescText
          .split(/\n+|(?<=[.!?])\s+(?=[A-ZÀ-Ỹ0-9])/)
          .map(function (s) { return s.replace(/^[-•✓✔]\s*/, '').trim(); })
          .filter(Boolean)
      : [];

    var heading2Html = descBullets.length
      ? '<ul class="detail-heading2-bullets" style="margin:0 0 8px; padding:0; list-style:none; display:flex; flex-direction:column; gap:5px;">' +
          descBullets.map(function (line) {
            return '<li style="display:flex; align-items:flex-start; gap:7px; font-size:0.9rem; color:#475569; line-height:1.45;">' +
              '<span style="color:#059669; display:inline-flex; align-items:center; flex-shrink:0; margin-top:3px;">' +
                '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' +
              '</span>' +
              '<span>' + escapeHtml(line).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') + '</span>' +
            '</li>';
          }).join('') +
        '</ul>'
      : '';

    var infoHtml =
      '<div class="detail-col-info">' +
        '<div class="detail-header-group">' +
          '<div class="detail-title-copy-row">' +
            '<h1 class="detail-product-title" style="flex:1;">' + buildInlineProductBadgeHtml(product) + escapeHtml(product.name) + '</h1>' +
          '</div>' +
          heading2Html +
          '<div class="detail-rating-row" style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">' +
            '<div class="detail-rating-pill" style="background:transparent;border:none;padding:0;gap:6px;">' + renderStarRatingSvg(ratingInfo.score, 14) + '<span class="star-val" style="color:#0f172a;">' + ratingInfo.score + '</span><span class="sep">•</span><span class="sales-val">' + ratingInfo.sales + ' lượt mua</span></div>' +
            '<button type="button" class="btn-detail-copy-link" id="detailHeaderCopyLinkBtn" title="Sao chép link sản phẩm" aria-label="Sao chép link sản phẩm" style="width:32px;height:32px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;border:1px solid #e2e8f0;background:#ffffff;color:#059669;flex-shrink:0;">' +
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>' +
                '<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>' +
              '</svg>' +
            '</button>' +
          '</div>' +
        '</div>' +

        (isWebApp ? (
          '<div class="detail-conversion-card" id="detailConversionCard" style="padding:16px;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;">' +
            '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">' +
              '<div>' +
                '<div style="font-size:1.55rem;font-weight:800;color:#059669;line-height:1.1;">Miễn phí 0đ</div>' +
                '<div style="font-size:0.8rem;color:#64748b;margin-top:3px;">Mở đủ 8 phân hệ lõi • Nâng cấp linh hoạt từ 19k/tháng</div>' +
              '</div>' +
              '<a href="/?industry=' + encodeURIComponent(product.webapp_industry || 'ecom') + '" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;height:42px;padding:0 20px;border-radius:10px;background:#059669;color:#ffffff;font-size:0.88rem;font-weight:700;text-decoration:none;white-space:nowrap;">Dùng thử 0đ ngay →</a>' +
            '</div>' +
            '<div style="padding-top:12px;border-top:1px solid #f1f5f9;">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">' +
                '<span style="font-size:0.82rem;font-weight:700;color:#0f172a;">Hoặc chọn gói nâng cấp ngay</span>' +
                '<div style="display:inline-flex;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:2px;gap:2px;">' +
                  '<button type="button" class="js-wa-detail-cycle" data-cycle="monthly" style="padding:4px 10px;border-radius:6px;border:none;font-size:0.74rem;font-weight:600;cursor:pointer;background:#0f172a;color:#ffffff;">Tháng</button>' +
                  '<button type="button" class="js-wa-detail-cycle" data-cycle="yearly" style="padding:4px 10px;border-radius:6px;border:none;font-size:0.74rem;font-weight:600;cursor:pointer;background:transparent;color:#475569;">Năm (-2th)</button>' +
                '</div>' +
              '</div>' +
              '<div id="detailWebAppTierGrid" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;">' +
                '<button type="button" class="js-wa-detail-plan" data-tier="go" style="text-align:left;padding:11px;border-radius:10px;border:1px solid #e2e8f0;background:#ffffff;cursor:pointer;display:flex;flex-direction:column;gap:4px;">' +
                  '<span style="font-size:0.78rem;font-weight:700;color:#0f172a;">Go</span>' +
                  '<span class="js-wa-price-go" style="font-size:1.1rem;font-weight:800;color:#0f172a;">19k<span style="font-size:0.7rem;font-weight:500;color:#64748b;">/th</span></span>' +
                  '<span style="font-size:0.7rem;color:#64748b;line-height:1.35;">300 SP • 1.500 đơn • +2 NV</span>' +
                '</button>' +
                '<button type="button" class="js-wa-detail-plan" data-tier="plus" style="text-align:left;padding:11px;border-radius:10px;border:1px solid #e2e8f0;background:#ffffff;cursor:pointer;display:flex;flex-direction:column;gap:4px;">' +
                  '<span style="font-size:0.78rem;font-weight:700;color:#0f172a;">Plus</span>' +
                  '<span class="js-wa-price-plus" style="font-size:1.1rem;font-weight:800;color:#0f172a;">39k<span style="font-size:0.7rem;font-weight:500;color:#64748b;">/th</span></span>' +
                  '<span style="font-size:0.7rem;color:#64748b;line-height:1.35;">1.000 SP • 2.500 đơn • 5 NV</span>' +
                '</button>' +
                '<button type="button" class="js-wa-detail-plan" data-tier="pro" style="text-align:left;padding:11px;border-radius:10px;border:1px solid #0f172a;background:#0f172a;color:#ffffff;cursor:pointer;display:flex;flex-direction:column;gap:4px;">' +
                  '<span style="font-size:0.78rem;font-weight:700;color:#34d399;display:inline-flex;align-items:center;gap:4px;"><span style="width:5px;height:5px;border-radius:50%;background:#34d399;"></span>Pro</span>' +
                  '<span class="js-wa-price-pro" style="font-size:1.1rem;font-weight:800;color:#ffffff;">49k<span style="font-size:0.7rem;font-weight:500;color:#94a3b8;">/th</span></span>' +
                  '<span style="font-size:0.7rem;color:#cbd5e1;line-height:1.35;">Không giới hạn* • 5 CN • GPS</span>' +
                '</button>' +
              '</div>' +
            '</div>' +
          '</div>'
        ) : (
        '<div class="detail-conversion-card" id="detailConversionCard">' +
          '<div class="detail-flash-sale-bar" style="background:linear-gradient(135deg,#f97316 0%,#ea580c 100%);padding:9px 14px;color:#ffffff;display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
            '<div style="min-width:0;">' +
              '<div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">' +
                (discountPercent > 0 ? '<span style="background:#ffffff;color:#ea580c;font-weight:800;font-size:0.74rem;padding:2px 6px;border-radius:5px;line-height:1.2;">-' + discountPercent + '%</span>' : '') +
                '<span style="font-size:1.55rem;font-weight:800;color:#ffffff;line-height:1.05;letter-spacing:-0.01em;">' + priceFormatted + '</span>' +
                (hasDiscount ? '<span style="font-size:0.78rem;color:rgba(255,255,255,0.82);text-decoration:line-through;">' + formatCurrency(effectiveOriginal) + '</span>' : '') +
              '</div>' +
              (isCombo && childSavings > 0 ? '<div style="font-size:0.68rem;color:#ffedd5;margin-top:3px;">Tiết kiệm thêm <strong>' + ((childSavings >= 1000 && childSavings % 1000 === 0) ? (Math.round(childSavings / 1000) + 'k') : formatCurrency(childSavings)) + '</strong> so với mua file lẻ</div>' : '') +
            '</div>' +
            '<div style="text-align:right;flex-shrink:0;">' +
              '<div style="font-size:0.88rem;font-weight:700;color:#ffffff;display:inline-flex;align-items:center;gap:4px;"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg><span>Flash Sale</span></div>' +
              '<div style="font-size:0.84rem;font-weight:600;color:rgba(255,255,255,0.95);font-variant-numeric:tabular-nums;margin-top:3px;">Kết thúc sau <b id="detailFlashSaleTimer" style="font-family:var(--font-mono,monospace);font-weight:700;color:#ffffff;">00:00:00</b></div>' +
            '</div>' +
          '</div>' +
          detailPromoHtml +
          '<div class="detail-action-row">' +
            '<div class="detail-btn-group" style="display:flex;gap:8px;width:100%;">' +
              '<button class="detail-btn-cart" id="detailAddToCart" type="button" style="flex:0 0 auto;padding:0 14px;height:44px;border-radius:10px;border:1.5px solid #059669;background:#ffffff;color:#059669;font-weight:700;font-size:0.86rem;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;" title="Thêm vào giỏ hàng">' +
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>' +
                '<span>Thêm vào giỏ</span>' +
              '</button>' +
              '<button class="detail-btn-buy" id="detailBuyNow" type="button" style="flex:1;" title="Mua ngay & nhận file qua Gmail">' +
                '<span>Mua ngay</span>' +
              '</button>' +
            '</div>' +
          '</div>' +
          (isCombo ? '' : comboSavingsPillHtml) +
        '</div>')) +

        topHighlightsHtml +

        '<!-- Unified Info Card -->' +
        '<div style="margin:8px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;">' +
          '<div style="padding-bottom:10px;border-bottom:1px solid #e2e8f0;">' +
            '<div style="font-size:0.88rem;font-weight:700;color:#0f172a;margin-bottom:4px;">' + (isWebApp ? 'Kích hoạt trực tiếp qua tài khoản Gmail' : 'Nhận file ngay sau khi thanh toán') + '</div>' +
            '<div style="font-size:0.84rem;line-height:1.48;color:#334155;">' +
              (isWebApp ? 'Đăng nhập Google là sử dụng ngay trên trình duyệt. Khi nâng cấp gói, hệ thống tự động mở khóa hạn mức sau 3–10 giây.' : 'Hiển thị link Google Drive ngay sau khi quét VietQR và gửi kèm về Gmail.') +
            '</div>' +
          '</div>' +
          '<div style="padding-bottom:10px;border-bottom:1px solid #e2e8f0;">' +
            '<div style="font-size:0.88rem;font-weight:700;color:#0f172a;margin-bottom:4px;">Thông tin &amp; Đối tượng sử dụng</div>' +
            '<div style="font-size:0.84rem;line-height:1.48;color:#334155;display:flex;flex-direction:column;gap:4px;">' +
              (product.suitableFor && String(product.suitableFor).trim() !== '' && product.suitableFor !== 'undefined'
                ? '<div style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;"><strong>Đối tượng:</strong> ' + escapeHtml(product.suitableFor) + '</div>'
                : '') +
              '<div><strong>Hình thức sử dụng:</strong> ' + escapeHtml((product.delivery && String(product.delivery).trim() !== '' && product.delivery !== 'undefined') ? product.delivery : 'Link tạo bản sao Google Drive / tải file tức thì') + '</div>' +
              '<div><strong>Quyền sử dụng:</strong> ' + (isWebApp ? 'Miễn phí 0đ trọn đời gói Free • Nâng cấp linh hoạt theo tháng hoặc năm.' : 'Mua 1 lần, dùng trọn đời (không phí duy trì).') + '</div>' +
            '</div>' +
          '</div>' +
          '<div>' +
            '<div style="font-size:0.88rem;font-weight:700;color:#0f172a;margin-bottom:4px;">Bảo hành &amp; Hỗ trợ kỹ thuật</div>' +
            '<div style="font-size:0.84rem;line-height:1.48;color:#334155;display:flex;flex-direction:column;gap:4px;">' +
              '<div>' + (isWebApp ? 'Cập nhật tính năng mới tự động, dữ liệu đồng bộ thời gian thực trên Google Cloud.' : 'Hỗ trợ 1-1 hướng dẫn dùng &amp; xử lý lỗi công thức trọn đời.') + '</div>' +
              '<div><strong>Liên hệ:</strong> Zalo <a href="https://zalo.me/0938134576" target="_blank" rel="noopener" style="color:#059669;font-weight:600;">0938 134 576</a> • <strong>kiencam.work@gmail.com</strong></div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        coachingOptionHtml +
      '</div>';

    // MERGED FULL-WIDTH DESCRIPTION & SPECS (2 DƯỚI MERGE LẠI FULL WIDTH)
    var mergedDescHtml =
      '<div class="detail-fullwidth-desc-section">' +
        '<div class="detail-desc-box" id="detailDescBox">' +
          '<div class="detail-desc-content-inner" id="detailDescContentInner">' +
            '<h2 class="detail-desc-main-heading" style="font-family:var(--font-main); margin:0; font-size:1.25rem; font-weight:700; color:#0f172a; letter-spacing:-0.01em; line-height:1.35;">Thông tin chi tiết về sản phẩm này</h2>' +
            formatProductRichContent(product.featuresDetail, product.highlights) +
            (product.sheets && product.sheets.length ? '<div style="font-size:0.92rem; color:#475569;"><strong>Bao gồm các Sheet:</strong> ' + escapeHtml(product.sheets.join(', ')) + '</div>' : '') +
            versionsHtml +
            reviewsHtml +
            howItWorksHtml +
          '</div>' +
          '<div class="detail-desc-fade" id="detailDescFade"></div>' +
          '<div class="detail-desc-toggle-wrapper">' +
            '<button type="button" class="btn-toggle-desc" id="btnToggleDesc">' +
              '<span class="btn-toggle-text">Xem chi tiết</span>' +
              '<svg class="btn-toggle-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
                '<polyline points="6 9 12 15 18 9"></polyline>' +
              '</svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    // RELATED PRODUCTS BUILDER (Nếu là Web App chỉ gợi ý 2 Web App chủ lực còn lại, không lộ file Google Sheets)
    var otherProducts = isWebApp
      ? (data.products || []).filter(function(p) { return p && p.type === "web_app" && p.id !== product.id && ["webapp_ecom", "webapp_fnb", "webapp_fashion"].indexOf(p.id) !== -1; })
      : (data.products || []).filter(function(p) { return p.id !== product.id && p.type !== "web_app" && Number(p.price || 0) > 9000 && !p.is_order_bump; });
    var relatedItems = otherProducts.slice(0, 4);
    var relatedHtml = "";
    if (relatedItems.length > 0) {
      relatedHtml +=
        '<div class="detail-related-section">' +
          '<h3 class="detail-related-title">' + (isWebApp ? 'Các Web App ngành khác' : 'Các file template liên quan khác') + '</h3>' +
          '<div class="detail-related-grid">' +
            relatedItems.map(function(item) {
              return buildStorefrontProductCardHtml(item, { eager: true });
            }).join('') +
          '</div>' +
        '</div>';
    }

    // FOOTER INSIDE DETAIL FULLPAGE — Đồng bộ 100% với footer Trang chủ
    var homeFooterEl = document.querySelector("body > footer.footer");
    var detailFooterHtml = homeFooterEl ? homeFooterEl.outerHTML : '';

    // Mount into detailBody: Back Bar + Hero Top (Trái 1, Phải 1) + Merged Full-Width Desc (Dưới 2) + Related + Footer
    detailBody.innerHTML =
      backBarHtml +
      '<div class="detail-fullpage-layout">' +
        '<div class="detail-hero-grid">' +
          mediaHtml +
          infoHtml +
        '</div>' +
        mergedDescHtml +
      '</div>' +
      relatedHtml +
      detailFooterHtml;

    var mainFeaturedEl = document.getElementById("detailMainFeaturedImage");
    var detailSquareEl = document.getElementById("detailMediaSquare");
    if (detailSquareEl) {
      if (mainFeaturedEl && mainFeaturedEl.complete) {
        detailSquareEl.classList.add("is-loaded");
        if (mainFeaturedEl.naturalWidth === 0) detailSquareEl.classList.add("is-placeholder");
      } else {
        setTimeout(function() {
          if (detailSquareEl) detailSquareEl.classList.add("is-loaded");
        }, 300);
      }
    }

    if (detailFooter) {
      var stickyBasePrice = Number(product.price || 0);
      var stickySave = 0;
      try {
        if (typeof cachedActiveCoupons !== "undefined" && Array.isArray(cachedActiveCoupons)) {
          var nowYMDSticky = typeof getLocalDateKey === "function" ? getLocalDateKey() : "";
          cachedActiveCoupons.forEach(function(c) {
            if (!c || c.is_active === false || c.is_public === false || c.is_private === true) return;
            var code = String(c.code || c.id || "").toUpperCase();
            if (code === "TRIAN20" || code === "TRIAN" || code === "GIUCHANG10" || code === "GIUCHAN" || c.type === "returning") return;
            if (nowYMDSticky && c.start_date && nowYMDSticky < c.start_date) return;
            if (nowYMDSticky && c.end_date && nowYMDSticky > c.end_date) return;
            var scope = c.scope || "all";
            if (scope === "combo" && !isCombo) return;
            if (scope === "single" && isCombo) return;
            if (scope.indexOf("category:") === 0 && scope !== ("category:" + product.categoryId)) return;
            if (scope.indexOf("product:") === 0 && scope !== ("product:" + product.id)) return;
            if (Number(c.min_items || 0) > 1) return;
            if (stickyBasePrice < Number(c.min_order || 0)) return;
            var val = Number(c.value || 0);
            var amt = c.type === "fixed" ? val : (c.type === "percent" ? Math.round(stickyBasePrice * val / 100) : 0);
            if (c.type === "percent" && Number(c.max_discount || 0) > 0) {
              amt = Math.min(amt, Number(c.max_discount || 0));
            }
            if (amt > stickySave) stickySave = amt;
          });
        }
      } catch (e) {}
      var stickyFinalPrice = Math.max(0, stickyBasePrice - stickySave);
      var stickyBuyTitle = stickySave > 0 ? "Mua với voucher" : "Mua ngay";

      detailFooter.style.display = "";
      detailFooter.innerHTML =
        '<div class="detail-mobile-bottom-bar">' +
          '<button type="button" class="detail-bottom-buy-btn" id="detailStickyBuyNow" style="width:100%;flex:1;">' +
            '<span class="detail-bottom-buy-label">' + stickyBuyTitle + '</span>' +
            '<span class="detail-bottom-buy-price">' + formatCurrencyHtml(stickyFinalPrice) + '</span>' +
          '</button>' +
        '</div>';

      var stickyAddBtn = document.getElementById("detailStickyAddToCart");
      if (stickyAddBtn) {
        stickyAddBtn.addEventListener("click", function() {
          addToCart(product.id, { openDrawer: false, sourceElement: stickyAddBtn, actionSource: "detail" });
          var cB = document.getElementById("cartCountDetail");
          if (cB) cB.textContent = getCartCount();
        });
      }
      var stickyBuyBtn = document.getElementById("detailStickyBuyNow");
      if (stickyBuyBtn) {
        stickyBuyBtn.addEventListener("click", function() {
          closeDetail();
          buyNow(product.id);
        });
      }
    }

    detailBody.scrollTop = 0;

    var overlayNavEl = document.getElementById("detailMobileOverlayNav");
    if (overlayNavEl) {
      var detailScrollTicking = false;
      detailBody.onscroll = function() {
        if (detailScrollTicking) return;
        detailScrollTicking = true;
        window.requestAnimationFrame(function() {
          detailScrollTicking = false;
          if (detailBody.scrollTop > 40) {
            overlayNavEl.classList.add("is-scrolled");
          } else {
            overlayNavEl.classList.remove("is-scrolled");
          }
        });
      };
    }

    var mobileCartBtnEl = document.getElementById("detailMobileCartBtn");
    if (mobileCartBtnEl) {
      mobileCartBtnEl.addEventListener("click", function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof openCart === "function") openCart();
      });
    }

    // Attach gallery switcher & Desktop Hover Zoom + Mobile Lightbox
    var currentGalleryIdx = 0;
    var mainImgEl = document.getElementById("detailMainFeaturedImage");
    var mediaTrackEl = document.getElementById("detailMediaTrack");

    if (hasMultipleImages) {
      var thumbBtns = detailBody.querySelectorAll(".detail-thumb-btn");

      var updateGalleryUiState = function(index) {
        currentGalleryIdx = index;
        if (mediaTrackEl) {
          var activeSlide = mediaTrackEl.children[index];
          var activeImg = activeSlide ? activeSlide.querySelector("img") : null;
          if (activeImg) mainImgEl = activeImg;
        }
        var mediaCounterEl = document.getElementById("detailMediaCounter");
        if (mediaCounterEl) {
          mediaCounterEl.textContent = (index + 1) + "/" + galleryList.length;
        }
        Array.prototype.forEach.call(thumbBtns, function(btn, i) {
          if (i === index) {
            btn.classList.add("active");
            if (window.innerWidth >= 960) {
              btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
            }
          } else {
            btn.classList.remove("active");
          }
        });
      };

      var switchGalleryImage = function(index, animate) {
        if (index < 0) index = galleryList.length - 1;
        if (index >= galleryList.length) index = 0;
        updateGalleryUiState(index);
        if (mediaTrackEl) {
          var slideW = mediaTrackEl.clientWidth || (mediaTrackEl.parentElement ? mediaTrackEl.parentElement.clientWidth : 0);
          if (slideW > 0) {
            mediaTrackEl.scrollTo({
              left: index * slideW,
              behavior: animate === false ? "auto" : "smooth"
            });
          }
        } else if (mainImgEl) {
          mainImgEl.src = galleryList[index];
        }
      };

      if (mediaTrackEl) {
        var trackScrollRaf = 0;
        mediaTrackEl.addEventListener("scroll", function() {
          if (trackScrollRaf) cancelAnimationFrame(trackScrollRaf);
          trackScrollRaf = requestAnimationFrame(function() {
            var slideW = mediaTrackEl.clientWidth;
            if (!slideW) return;
            var snappedIdx = Math.round(mediaTrackEl.scrollLeft / slideW);
            snappedIdx = Math.max(0, Math.min(snappedIdx, galleryList.length - 1));
            if (snappedIdx !== currentGalleryIdx) {
              updateGalleryUiState(snappedIdx);
            }
          });
        }, { passive: true });
      }

      Array.prototype.forEach.call(thumbBtns, function(btn) {
        var onSelect = function(e) {
          e.preventDefault();
          var idx = parseInt(btn.getAttribute("data-index"), 10);
          if (!isNaN(idx)) {
            switchGalleryImage(idx);
          }
        };
        btn.addEventListener("click", onSelect);
        btn.addEventListener("pointerdown", onSelect);
      });

      var btnPrev = document.getElementById("btnGalleryPrev");
      if (btnPrev) {
        btnPrev.addEventListener("click", function(e) {
          e.stopPropagation();
          switchGalleryImage(currentGalleryIdx - 1);
        });
      }

      var btnNext = document.getElementById("btnGalleryNext");
      if (btnNext) {
        btnNext.addEventListener("click", function(e) {
          e.stopPropagation();
          switchGalleryImage(currentGalleryIdx + 1);
        });
      }
    }

    // Desktop Hover Zoom + Mobile/Click Lightbox
    (function setupProductZoomAndLightbox() {
      var boxEl = document.getElementById("detailMediaSquare");
      var lensEl = document.getElementById("detailZoomLens");
      var previewEl = document.getElementById("detailZoomPreview");
      if (!boxEl || !mainImgEl) return;

      var hideDesktopZoom = function() {
        if (lensEl) lensEl.style.display = "none";
        if (previewEl) previewEl.style.display = "none";
      };

      boxEl.addEventListener("mousemove", function(e) {
        if (window.innerWidth < 960 || !lensEl || !previewEl || !mainImgEl.src) {
          hideDesktopZoom();
          return;
        }
        if (e.target && e.target.closest && e.target.closest("button")) {
          hideDesktopZoom();
          return;
        }
        var rect = boxEl.getBoundingClientRect();
        var infoColEl = boxEl.closest(".detail-hero-grid")
          ? boxEl.closest(".detail-hero-grid").querySelector(".detail-col-info")
          : document.querySelector(".detail-col-info");
        if (!infoColEl) {
          hideDesktopZoom();
          return;
        }
        var infoRect = infoColEl.getBoundingClientRect();
        if (infoRect.width < 180 || rect.width < 120) {
          hideDesktopZoom();
          return;
        }

        var zoomFactor = 2.4;
        var lensW = Math.round(rect.width / zoomFactor);
        var lensH = Math.round(rect.height / zoomFactor);
        var x = e.clientX - rect.left - lensW / 2;
        var y = e.clientY - rect.top - lensH / 2;
        var maxX = Math.max(0, rect.width - lensW);
        var maxY = Math.max(0, rect.height - lensH);
        x = Math.max(0, Math.min(x, maxX));
        y = Math.max(0, Math.min(y, maxY));

        lensEl.style.display = "block";
        lensEl.style.width = lensW + "px";
        lensEl.style.height = lensH + "px";
        lensEl.style.left = x + "px";
        lensEl.style.top = y + "px";

        var pctX = maxX > 0 ? (x / maxX) * 100 : 50;
        var pctY = maxY > 0 ? (y / maxY) * 100 : 50;

        previewEl.style.display = "block";
        previewEl.style.top = Math.max(12, rect.top) + "px";
        previewEl.style.left = infoRect.left + "px";
        previewEl.style.width = infoRect.width + "px";
        previewEl.style.height = rect.height + "px";
        previewEl.style.backgroundImage = 'url("' + mainImgEl.src + '")';
        previewEl.style.backgroundSize = (zoomFactor * 100) + "% " + (zoomFactor * 100) + "%";
        previewEl.style.backgroundPosition = pctX.toFixed(2) + "% " + pctY.toFixed(2) + "%";
      });
      boxEl.addEventListener("mouseleave", hideDesktopZoom);
      window.addEventListener("scroll", hideDesktopZoom, { passive: true });
      var modalContainer = document.getElementById("detailModal");
      if (modalContainer) {
        modalContainer.addEventListener("scroll", hideDesktopZoom, { passive: true });
      }

      var openLightbox = function() {
        var list = (galleryList && galleryList.length ? galleryList : [mainImgEl.src]).filter(Boolean);
        if (!list.length) return;
        var idx = Math.max(0, Math.min(currentGalleryIdx || 0, list.length - 1));

        var existingLb = document.getElementById("detailImageLightbox");
        if (existingLb) existingLb.remove();

        var lb = document.createElement("div");
        lb.id = "detailImageLightbox";
        lb.className = "detail-lightbox is-open";

        var thumbsMarkup = list.map(function(src, i) {
          return '<button type="button" class="lb-desktop-thumb' + (i === idx ? ' is-active' : '') + '" data-lb-idx="' + i + '">' +
            '<img src="' + escapeHtml(src) + '" alt="Ảnh ' + (i + 1) + '" />' +
          '</button>';
        }).join('');

        var slidesMarkup = list.map(function(src, i) {
          return '<div class="lb-mobile-slide"><img src="' + escapeHtml(src) + '" alt="Ảnh ' + (i + 1) + '" decoding="async" draggable="false" /></div>';
        }).join('');

        var progressMarkup = list.length > 1
          ? '<div class="lb-mobile-progress">' + list.map(function(_, i) {
              return '<button type="button" class="lb-mobile-seg' + (i === idx ? ' is-active' : '') + '" data-lb-seg="' + i + '" aria-label="Ảnh ' + (i + 1) + '"></button>';
            }).join('') + '</div>'
          : '';

        var prodThumb = escapeHtml(product.thumbnailUrl || product.previewImageUrl || list[0]);
        var prodPriceText = formatCurrency(product.price);

        var lbCartCount = getCartCount();
        var lbCartBadgeText = lbCartCount > 99 ? "99+" : String(lbCartCount);

        lb.innerHTML =
          '<div class="lb-desktop-dialog">' +
            '<div class="lb-desktop-stage">' +
              '<img id="lbDesktopMainImg" src="' + escapeHtml(list[idx]) + '" alt="' + escapeHtml(product.name) + '" />' +
              (list.length > 1
                ? '<button type="button" class="lb-desktop-arrow is-prev" id="lbDesktopPrev" aria-label="Ảnh trước"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="15 18 9 12 15 6"/></svg></button>' +
                  '<button type="button" class="lb-desktop-arrow is-next" id="lbDesktopNext" aria-label="Ảnh sau"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="9 18 15 12 9 6"/></svg></button>'
                : '') +
            '</div>' +
            '<div class="lb-desktop-sidebar">' +
              '<div class="lb-desktop-header">' +
                '<h3 class="lb-desktop-title">' + escapeHtml(product.name) + '</h3>' +
                '<button type="button" class="lb-desktop-close" id="lbDesktopClose" aria-label="Đóng"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' +
              '</div>' +
              '<div class="lb-desktop-thumbs" id="lbDesktopThumbs">' + thumbsMarkup + '</div>' +
            '</div>' +
          '</div>' +

          '<div class="lb-mobile-shell">' +
            '<div class="lb-mobile-topbar">' +
              '<button type="button" class="lb-mobile-icon-btn" id="lbMobileBack" aria-label="Quay lại"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg></button>' +
              '<button type="button" class="lb-mobile-icon-btn" id="lbMobileCart" aria-label="Giỏ hàng">' +
                '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>' +
                '<span class="lb-mobile-cart-badge" id="lbMobileCartBadge" style="display:' + (lbCartCount > 0 ? 'inline-flex' : 'none') + ';">' + lbCartBadgeText + '</span>' +
              '</button>' +
            '</div>' +
            '<div class="lb-mobile-counter-row">' +
              '<span class="lb-mobile-counter" id="lbMobileCounter">' + (idx + 1) + '/' + list.length + '</span>' +
            '</div>' +
            '<div class="lb-mobile-viewport" id="lbMobileViewport">' +
              '<div class="lb-mobile-track" id="lbMobileTrack">' + slidesMarkup + '</div>' +
              (list.length > 1
                ? '<button type="button" class="lb-mobile-nav is-prev" id="lbMobilePrev" aria-label="Ảnh trước"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="15 18 9 12 15 6"/></svg></button>' +
                  '<button type="button" class="lb-mobile-nav is-next" id="lbMobileNext" aria-label="Ảnh sau"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="9 18 15 12 9 6"/></svg></button>'
                : '') +
            '</div>' +
            '<div class="lb-mobile-bottom">' +
              '<div class="lb-mobile-action-row">' +
                '<div class="lb-mobile-product-card">' +
                  '<img src="' + prodThumb + '" alt="' + escapeHtml(product.name) + '" />' +
                  '<div class="lb-mobile-prod-meta">' +
                    '<div class="lb-mobile-prod-price">' + escapeHtml(prodPriceText) + '</div>' +
                    '<div class="lb-mobile-prod-name">' + escapeHtml(product.name) + '</div>' +
                    '<div class="lb-mobile-prod-btns">' +
                      '<button type="button" class="lb-mobile-add-cart" id="lbMobileAddCart" aria-label="Thêm vào giỏ"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg></button>' +
                      '<button type="button" class="lb-mobile-buy-now" id="lbMobileBuyNow">Mua ngay</button>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<button type="button" class="lb-mobile-share-btn" id="lbMobileShare">' +
                  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>' +
                  '<span>Chia sẻ</span>' +
                '</button>' +
              '</div>' +
              progressMarkup +
            '</div>' +
          '</div>';

        document.body.appendChild(lb);

        var desktopImg = document.getElementById("lbDesktopMainImg");
        var mobileTrack = document.getElementById("lbMobileTrack");
        var mobileCounter = document.getElementById("lbMobileCounter");
        var desktopThumbBtns = lb.querySelectorAll(".lb-desktop-thumb");
        var mobileSegs = lb.querySelectorAll(".lb-mobile-seg");

        var updateLbUiState = function(nextIdx) {
          idx = (nextIdx + list.length) % list.length;
          if (desktopImg) desktopImg.src = list[idx];
          if (mobileCounter) mobileCounter.textContent = (idx + 1) + "/" + list.length;
          Array.prototype.forEach.call(desktopThumbBtns, function(btn, i) {
            btn.classList.toggle("is-active", i === idx);
          });
          Array.prototype.forEach.call(mobileSegs, function(seg, i) {
            seg.classList.toggle("is-active", i === idx);
          });
        };

        var setLbIndex = function(nextIdx, animate) {
          if (typeof resetSlideZoom === "function") resetSlideZoom(false);
          updateLbUiState(nextIdx);
          if (mobileTrack) {
            var slideW = mobileTrack.clientWidth || (mobileTrack.parentElement ? mobileTrack.parentElement.clientWidth : 0);
            if (slideW > 0) {
              mobileTrack.scrollTo({
                left: idx * slideW,
                behavior: animate === false ? "auto" : "smooth"
              });
            }
          }
        };

        var closeLb = function() {
          document.removeEventListener("keydown", onKeyDown);
          if (typeof switchGalleryImage === "function" && idx !== currentGalleryIdx) {
            switchGalleryImage(idx);
          }
          lb.remove();
        };

        var onKeyDown = function(e) {
          if (e.key === "Escape") closeLb();
          else if (e.key === "ArrowLeft" && list.length > 1) setLbIndex(idx - 1);
          else if (e.key === "ArrowRight" && list.length > 1) setLbIndex(idx + 1);
        };
        document.addEventListener("keydown", onKeyDown);

        setLbIndex(idx, false);

        var prevBtn = document.getElementById("lbDesktopPrev");
        var nextBtn = document.getElementById("lbDesktopNext");
        if (prevBtn) prevBtn.onclick = function(e) { e.stopPropagation(); setLbIndex(idx - 1); };
        if (nextBtn) nextBtn.onclick = function(e) { e.stopPropagation(); setLbIndex(idx + 1); };
        var mobilePrevBtn = document.getElementById("lbMobilePrev");
        var mobileNextBtn = document.getElementById("lbMobileNext");
        if (mobilePrevBtn) mobilePrevBtn.onclick = function(e) { e.stopPropagation(); setLbIndex(idx - 1); };
        if (mobileNextBtn) mobileNextBtn.onclick = function(e) { e.stopPropagation(); setLbIndex(idx + 1); };

        Array.prototype.forEach.call(desktopThumbBtns, function(btn) {
          btn.onclick = function(e) {
            e.stopPropagation();
            var targetIdx = parseInt(btn.getAttribute("data-lb-idx"), 10);
            if (!isNaN(targetIdx)) setLbIndex(targetIdx);
          };
        });
        Array.prototype.forEach.call(mobileSegs, function(seg) {
          seg.onclick = function(e) {
            e.stopPropagation();
            var targetIdx = parseInt(seg.getAttribute("data-lb-seg"), 10);
            if (!isNaN(targetIdx)) setLbIndex(targetIdx);
          };
        });

        var closeBtn = document.getElementById("lbDesktopClose");
        if (closeBtn) closeBtn.onclick = closeLb;
        var mobileBackBtn = document.getElementById("lbMobileBack");
        if (mobileBackBtn) mobileBackBtn.onclick = closeLb;

        lb.onclick = function(e) {
          if (e.target === lb) closeLb();
        };

        var mobileCartBtn = document.getElementById("lbMobileCart");
        if (mobileCartBtn) {
          mobileCartBtn.onclick = function() {
            closeLb();
            if (typeof openCart === "function") openCart();
          };
        }
        var mobileAddCartBtn = document.getElementById("lbMobileAddCart");
        if (mobileAddCartBtn) {
          mobileAddCartBtn.onclick = function() {
            if (typeof addToCart === "function") {
              addToCart(product.id, { openDrawer: false, sourceElement: mobileAddCartBtn, actionSource: "lightbox" });
            }
          };
        }
        var mobileBuyNowBtn = document.getElementById("lbMobileBuyNow");
        if (mobileBuyNowBtn) {
          mobileBuyNowBtn.onclick = function() {
            closeLb();
            if (typeof closeDetail === "function") closeDetail();
            if (typeof buyNow === "function") buyNow(product.id);
          };
        }
        var mobileShareBtn = document.getElementById("lbMobileShare");
        if (mobileShareBtn) {
          mobileShareBtn.onclick = function() {
            var shareUrl = window.location.href;
            if (navigator.share) {
              navigator.share({ title: product.name, url: shareUrl }).catch(function() {});
            } else if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(shareUrl).then(function() {
                if (typeof showToast === "function") showToast("Đã sao chép liên kết sản phẩm.");
              }).catch(function() {});
            }
          };
        }

        // Native Scroll Snap sync + Pinch-to-Zoom 2 ngón + Pan + Double-tap cho Mobile Lightbox
        if (mobileTrack) {
          if (list.length > 1) {
            var lbScrollRaf = 0;
            mobileTrack.addEventListener("scroll", function() {
              if (lbScrollRaf) cancelAnimationFrame(lbScrollRaf);
              lbScrollRaf = requestAnimationFrame(function() {
                var slideW = mobileTrack.clientWidth;
                if (!slideW) return;
                var snappedIdx = Math.round(mobileTrack.scrollLeft / slideW);
                snappedIdx = Math.max(0, Math.min(snappedIdx, list.length - 1));
                if (snappedIdx !== idx) {
                  updateLbUiState(snappedIdx);
                  resetSlideZoom(false);
                }
              });
            }, { passive: true });
          }

          var zoomScale = 1;
          var panX = 0;
          var panY = 0;
          var pinchStartDist = 0;
          var pinchStartScale = 1;
          var panStartX = 0;
          var panStartY = 0;
          var panOriginX = 0;
          var panOriginY = 0;
          var isPinching = false;
          var isPanning = false;
          var lastTapTime = 0;

          var getActiveSlideImg = function() {
            var slide = mobileTrack.children[idx];
            return slide ? slide.querySelector("img") : null;
          };

          var clampPan = function(img, nextX, nextY, scale) {
            if (!img || scale <= 1) return { x: 0, y: 0 };
            var maxX = (img.clientWidth * (scale - 1)) / 2;
            var maxY = (img.clientHeight * (scale - 1)) / 2;
            return {
              x: Math.max(-maxX, Math.min(maxX, nextX)),
              y: Math.max(-maxY, Math.min(maxY, nextY))
            };
          };

          var applySlideZoom = function(animate) {
            var img = getActiveSlideImg();
            if (!img) return;
            var clamped = clampPan(img, panX, panY, zoomScale);
            panX = clamped.x;
            panY = clamped.y;
            img.style.transition = animate ? "transform 0.2s cubic-bezier(0.25, 1, 0.5, 1)" : "none";
            img.style.transform = zoomScale > 1.01
              ? "translate3d(" + panX + "px, " + panY + "px, 0) scale(" + zoomScale + ")"
              : "translateZ(0)";
            if (zoomScale > 1.05) {
              mobileTrack.style.overflowX = "hidden";
              mobileTrack.style.touchAction = "none";
            } else {
              mobileTrack.style.overflowX = "auto";
              mobileTrack.style.touchAction = "pan-x pinch-zoom";
            }
          };

          var resetSlideZoom = function(animate) {
            zoomScale = 1;
            panX = 0;
            panY = 0;
            Array.prototype.forEach.call(mobileTrack.querySelectorAll(".lb-mobile-slide img"), function(im) {
              im.style.transition = animate ? "transform 0.2s cubic-bezier(0.25, 1, 0.5, 1)" : "none";
              im.style.transform = "translateZ(0)";
            });
            mobileTrack.style.overflowX = "auto";
            mobileTrack.style.touchAction = "pan-x pinch-zoom";
          };

          mobileTrack.addEventListener("touchstart", function(e) {
            if (!e.touches) return;
            if (e.touches.length === 2) {
              isPinching = true;
              isPanning = false;
              var dx = e.touches[0].clientX - e.touches[1].clientX;
              var dy = e.touches[0].clientY - e.touches[1].clientY;
              pinchStartDist = Math.hypot(dx, dy) || 1;
              pinchStartScale = zoomScale;
              mobileTrack.style.overflowX = "hidden";
              mobileTrack.style.touchAction = "none";
            } else if (e.touches.length === 1) {
              if (zoomScale > 1.05) {
                isPanning = true;
                panStartX = e.touches[0].clientX;
                panStartY = e.touches[0].clientY;
                panOriginX = panX;
                panOriginY = panY;
              }
              var now = Date.now();
              if (now - lastTapTime < 280) {
                lastTapTime = 0;
                if (zoomScale > 1.05) {
                  resetSlideZoom(true);
                } else {
                  zoomScale = 2.2;
                  panX = 0;
                  panY = 0;
                  applySlideZoom(true);
                }
              } else {
                lastTapTime = now;
              }
            }
          }, { passive: true });

          mobileTrack.addEventListener("touchmove", function(e) {
            if (!e.touches) return;
            if (isPinching && e.touches.length === 2) {
              if (e.cancelable) e.preventDefault();
              var dx = e.touches[0].clientX - e.touches[1].clientX;
              var dy = e.touches[0].clientY - e.touches[1].clientY;
              var dist = Math.hypot(dx, dy) || 1;
              zoomScale = Math.max(1, Math.min(3.5, pinchStartScale * (dist / pinchStartDist)));
              applySlideZoom(false);
            } else if (isPanning && e.touches.length === 1 && zoomScale > 1.05) {
              if (e.cancelable) e.preventDefault();
              panX = panOriginX + (e.touches[0].clientX - panStartX);
              panY = panOriginY + (e.touches[0].clientY - panStartY);
              applySlideZoom(false);
            }
          }, { passive: false });

          mobileTrack.addEventListener("touchend", function(e) {
            if (isPinching && (!e.touches || e.touches.length < 2)) {
              isPinching = false;
              if (zoomScale <= 1.08) {
                resetSlideZoom(true);
              } else {
                applySlideZoom(true);
              }
            }
            if (isPanning && (!e.touches || e.touches.length === 0)) {
              isPanning = false;
            }
          });
        }
      };

      // Mở Lightbox khi click/tap (native scroll không fire click khi đang vuốt)
      boxEl.addEventListener("click", function(e) {
        if (e.target && e.target.closest && e.target.closest("button")) return;
        openLightbox();
      });
    })();

    // Attach button handlers inside detail
    var btnDetailAdd = document.getElementById("detailAddToCart");
    if (btnDetailAdd) {
      btnDetailAdd.addEventListener("click", function () {
        addToCart(product.id, { openDrawer: false, sourceElement: btnDetailAdd, actionSource: "detail" });
        // Update detail cart count
        var cB = document.getElementById("cartCountDetail");
        if (cB) cB.textContent = getCartCount();
      });
    }

    var bindDetailApplyPromo = function () {
      var btnApplyPromo = document.getElementById("detailApplyCouponBtn");
      if (!btnApplyPromo) return;
      btnApplyPromo.onclick = function () {
        var code = String(btnApplyPromo.getAttribute("data-coupon-code") || "").toUpperCase();
        if (!code) return;
        var couponObj = (typeof findCachedCouponByCode === "function") ? findCachedCouponByCode(code) : null;
        if (!couponObj && typeof cachedActiveCoupons !== "undefined" && Array.isArray(cachedActiveCoupons)) {
          couponObj = cachedActiveCoupons.find(function(c) {
            return String(c.code || c.id || "").toUpperCase() === code;
          });
        }
        if (couponObj) {
          state.appliedCoupons = [couponObj];
          state.appliedCoupon = couponObj;
          if (typeof renderCart === "function") renderCart();
          btnApplyPromo.classList.add("is-applied");
          btnApplyPromo.textContent = "Đã lưu mã";
          if (typeof showToast === "function") {
            showToast("Đã lưu mã " + code + " — tự động áp dụng khi thanh toán");
          }
        }
      };
    };
    window._refreshDetailPromoBox = function () {
      var box = document.getElementById("detailPromoBox");
      if (!box) return;
      box.innerHTML = buildDetailPromoHtml();
      bindDetailApplyPromo();
    };
    bindDetailApplyPromo();

    var btnDetailBuy = document.getElementById("detailBuyNow");
    if (btnDetailBuy) {
      btnDetailBuy.addEventListener("click", function () {
        closeDetail();
        buyNow(product.id);
      });
    }

    // Gắn sự kiện chọn chu kỳ & gói nâng cấp cho sản phẩm Web App trong màn chi tiết
    if (isWebApp) {
      var detailWaCycle = "monthly";
      Array.prototype.forEach.call(detailBody.querySelectorAll(".js-wa-detail-cycle"), function (btn) {
        btn.addEventListener("click", function () {
          detailWaCycle = btn.getAttribute("data-cycle") || "monthly";
          var isYr = detailWaCycle === "yearly";
          Array.prototype.forEach.call(detailBody.querySelectorAll(".js-wa-detail-cycle"), function (b) {
            var active = b.getAttribute("data-cycle") === detailWaCycle;
            b.style.background = active ? "#0f172a" : "transparent";
            b.style.color = active ? "#ffffff" : "#475569";
          });
          var pGo = detailBody.querySelector(".js-wa-price-go");
          var pPlus = detailBody.querySelector(".js-wa-price-plus");
          var pPro = detailBody.querySelector(".js-wa-price-pro");
          if (pGo) pGo.innerHTML = (isYr ? "190k" : "19k") + '<span style="font-size:0.7rem;font-weight:500;color:#64748b;">' + (isYr ? "/năm" : "/th") + "</span>";
          if (pPlus) pPlus.innerHTML = (isYr ? "390k" : "39k") + '<span style="font-size:0.7rem;font-weight:500;color:#64748b;">' + (isYr ? "/năm" : "/th") + "</span>";
          if (pPro) pPro.innerHTML = (isYr ? "490k" : "49k") + '<span style="font-size:0.7rem;font-weight:500;color:#94a3b8;">' + (isYr ? "/năm" : "/th") + "</span>";
        });
      });
      Array.prototype.forEach.call(detailBody.querySelectorAll(".js-wa-detail-plan"), function (btn) {
        btn.addEventListener("click", function () {
          var tier = btn.getAttribute("data-tier") || "go";
          var sku = "webapp_plan_" + tier + (detailWaCycle === "yearly" ? "_yearly" : "");
          var ind = product.webapp_industry || "ecom";
          closeDetail();
          state.cart = [{ productId: sku, quantity: 1, webapp_industry: ind }];
          state.appliedCoupons = [];
          state.appliedCoupon = null;
          state.discountAmount = 0;
          saveCart();
          renderCart();
          openCheckout({ source: "webapp_detail_plan" });
        });
      });
    }

    // Attach Description Accordion Toggle
    var btnToggleDesc = document.getElementById("btnToggleDesc");
    var descBox = document.getElementById("detailDescBox");
    if (btnToggleDesc && descBox) {
      btnToggleDesc.addEventListener("click", function() {
        var isExpanded = descBox.classList.contains("is-expanded");
        if (isExpanded) {
          descBox.classList.remove("is-expanded");
          btnToggleDesc.querySelector(".btn-toggle-text").textContent = "Xem chi tiết";
          // Scroll smoothly back to description top if user scrolled down far
          var boxTop = descBox.getBoundingClientRect().top + detailModal.scrollTop - 80;
          if (detailModal.scrollTop > boxTop) {
            detailModal.scrollTo({ top: boxTop, behavior: 'smooth' });
          }
        } else {
          descBox.classList.add("is-expanded");
          btnToggleDesc.querySelector(".btn-toggle-text").textContent = "Thu gọn";
        }
      });
    }

    // Attach related product clicks
    Array.prototype.forEach.call(detailBody.querySelectorAll(".detail-related-grid .product-card"), function(card) {
      card.addEventListener("click", function(e) {
        if (e.target.closest("[data-cart-id]")) {
          return;
        }
        var id = card.getAttribute("data-detail-id") || card.getAttribute("data-product-id");
        if (id) {
          openDetail(id);
        }
      });
    });

    Array.prototype.forEach.call(detailBody.querySelectorAll(".detail-related-grid [data-cart-id]"), function(btn) {
      btn.addEventListener("click", function(e) {
        e.stopPropagation();
        var id = btn.getAttribute("data-cart-id");
        if (id) {
          handleCardCartToggle(id, btn, { actionSource: "detail_related" });
        }
      });
    });

    // Gắn sự kiện sao chép link direct cho các nút sao chép trong modal chi tiết
    var detailCopyBtns = detailModal.querySelectorAll(".btn-detail-copy-link");
    Array.prototype.forEach.call(detailCopyBtns, function(btn) {
      btn.addEventListener("click", function(e) {
        e.preventDefault();
        e.stopPropagation();
        copyStorefrontProductLink(product);
      });
    });

    // Cập nhật URL sạch sẽ qua History API (/#san-pham={slug_hoac_id})
    var directParam = getProductDirectParam(product);
    if (directParam) {
      var currentHashParam = parseProductDirectHash(window.location.hash);
      var baseCleanUrl = window.location.pathname + window.location.search;
      var directHash = '#san-pham=' + encodeURIComponent(directParam);

      if (currentHashParam !== directParam) {
        if (window.history && typeof window.history.pushState === 'function') {
          window.history.pushState({ modal: 'product-detail', productId: product.id }, document.title, baseCleanUrl + directHash);
        } else {
          window.location.hash = directHash;
        }
      } else {
        if (!window.history.state || window.history.state.modal !== 'product-detail') {
          var curFullUrl = baseCleanUrl + window.location.hash;
          if (window.history && typeof window.history.replaceState === 'function') {
            window.history.replaceState({ modal: 'product-detail', productId: product.id }, document.title, curFullUrl);
          }
        }
      }
    }

    detailModal.style.setProperty("top", "0px", "important");
    detailModal.style.setProperty("z-index", "99999", "important");
    detailModal.classList.add("is-open");
    detailModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("drawer-open");

    // Đảm bảo sau khi modal mở thì cuộn lên đỉnh 0s mượt mà trên Mobile Safari / Chrome
    detailBody.scrollTop = 0;

    var overlayNavEl = document.getElementById("detailMobileOverlayNav");
    if (overlayNavEl) {
      var detailScrollTicking = false;
      detailBody.onscroll = function() {
        if (detailScrollTicking) return;
        detailScrollTicking = true;
        window.requestAnimationFrame(function() {
          detailScrollTicking = false;
          if (detailBody.scrollTop > 40) {
            overlayNavEl.classList.add("is-scrolled");
          } else {
            overlayNavEl.classList.remove("is-scrolled");
          }
        });
      };
    }
    detailModal.scrollTop = 0;
    requestAnimationFrame(function() {
      if (detailBody) detailBody.scrollTop = 0;
      if (detailModal) detailModal.scrollTop = 0;
    });
    setTimeout(function() {
      if (detailBody) detailBody.scrollTop = 0;
      if (detailModal) detailModal.scrollTop = 0;
    }, 60);
    } catch (err) {
      console.error('Error opening detail modal:', err);
      showToast('Không thể mở chi tiết sản phẩm. Vui lòng thử lại.');
    }
  }

  function buildProductThumbImgHtml(primaryUrl, fallbackUrl, altText, thumbOpts) {
    var src = primaryUrl || fallbackUrl || '';
    if (!src) {
      return '<span class="thumb-placeholder-text">FILE</span>';
    }
    var isEager = !!(thumbOpts && thumbOpts.eager);
    var loadAttrs = isEager ? ' loading="eager" fetchpriority="high" decoding="auto"' : ' loading="lazy" decoding="async"';
    var fbAttr = (fallbackUrl && fallbackUrl !== src) ? ' data-fallback="' + escapeHtml(fallbackUrl) + '"' : '';
    return (
      '<img class="product-thumb-img" src="' + escapeHtml(src) + '"' + fbAttr +
      ' alt="' + escapeHtml(altText || '') + '"' + loadAttrs +
      ' onload="if(this.parentElement)this.parentElement.classList.add(\'is-loaded\');"' +
      ' onerror="var fb=this.getAttribute(\'data-fallback\');if(fb&&this.src!==fb){this.removeAttribute(\'data-fallback\');this.src=fb;}else{this.style.display=\'none\';if(this.parentElement){this.parentElement.classList.add(\'is-loaded\',\'is-placeholder\');}}" />' +
      '<span class="thumb-placeholder-text thumb-fallback-label">FILE</span>'
    );
  }

  function renderProductThumb(product, extraOverlayHtml, thumbOpts) {
    var isPinned = (product.is_pinned === true || product.is_pinned === 'true');
    var isWebApp = product.type === "web_app";
    var isAppsScript = !isWebApp && product.type === "apps_script";
    var isGoogleDocs = product.type === "google_docs";
    var isGoogleSheet = !isWebApp && !isAppsScript && !isGoogleDocs && (product.type === "google_sheets" || !!product.sheetUrl);
    var isCombo = product.categoryId === "combo" || product.type === "combo";
    var typeLabel = isWebApp ? "Web App" : (isAppsScript ? "App Script" : (isCombo ? "Combo" : (isGoogleDocs ? "Google Docs" : (isGoogleSheet ? "Google Sheets" : "Excel"))));
    var typeClass = isWebApp ? " is-web-app" : (isAppsScript ? " is-apps-script" : (isCombo ? " is-combo" : (isGoogleSheet ? " is-google-sheets" : " is-excel")));
    
    var cardImg = product.previewImageUrl || product.thumbnailUrl;
    var overlayHtml = extraOverlayHtml || '';
    if (cardImg) {
      return (
        '<div class="product-thumb">' +
          buildProductThumbImgHtml(cardImg, product.thumbnailUrl || product.previewImageUrl, product.name, thumbOpts) +
          '<span class="product-type-badge' + typeClass + '">' + typeLabel + '</span>' +
          overlayHtml +
        '</div>'
      );
    }
    return (
      '<div class="product-thumb is-placeholder">' +
        '<span class="thumb-placeholder-text">FILE</span>' +
        '<span class="product-type-badge' + typeClass + '">' + typeLabel + '</span>' +
        overlayHtml +
      '</div>'
    );
  }

  function renderDetailThumb(product) {
    var coverImg = product.previewImageUrl || product.thumbnailUrl;
    if (coverImg) {
      return (
        '<div class="detail-thumb-container" style="background:#0f172a; border-radius:12px; overflow:hidden; border:1px solid var(--line); display:flex; align-items:center; justify-content:center; max-height:380px; width:100%; aspect-ratio:16/9;">' +
        '<img src="' + escapeHtml(coverImg) + '" alt="' + escapeHtml(product.name) + '" style="width:100%; height:100%; object-fit:contain; display:block;" />' +
        '</div>'
      );
    }
    return '<div class="detail-thumb" style="background: #f0fdf4; min-height: 200px; border-radius: var(--radius-sm); display:flex; align-items:center; justify-content:center; font-size:2rem; color:var(--mint-strong); font-weight:bold;">FILE</div>';
  }

  window.closeDetailModal = closeDetail;
  function closeDetail(fromHistoryEvent) {
    window.__lastDetailCloseTime = Date.now();
    detailModal.classList.remove("is-open");
    detailModal.setAttribute("aria-hidden", "true");
    if (detailFooter) {
      detailFooter.innerHTML = "";
    }
    unlockBodyIfNeeded();
    clearProductHashFromUrl();
  }

    function openCart() {
    // Luôn mở thẳng màn hình đơn hàng & thanh toán
    openCheckout();
  }

  function closeCart() {
    cartDrawer.classList.remove("is-open");
    cartDrawer.setAttribute("aria-hidden", "true");
    document.body.classList.remove("cart-drawer-open");
    unlockBodyIfNeeded();
  }

  function toggleQuickMode(e) {
    if (e) e.preventDefault();
    isQuickLoginMode = !isQuickLoginMode;
    updateQuickUI();
  }

  function updateQuickUI() {
    if (!quickBuyForm) return;

    if (checkoutModalTitle) checkoutModalTitle.textContent = "Thông tin thanh toán";
    if (quickNameGroup) quickNameGroup.style.display = "block";
    if (quickPhoneLabel) {
      quickPhoneLabel.innerHTML = 'SĐT / Zalo';
    }
    if (quickEmail) quickEmail.placeholder = "";
    if (quickName) quickName.placeholder = "";
    if (quickPhone) quickPhone.placeholder = "";
    if (quickEmailGroup) quickEmailGroup.style.display = "block";
    if (quickPassGroup) quickPassGroup.style.display = "none";
    if (btnQuickSubmitText) btnQuickSubmitText.textContent = "Tiếp tục thanh toán";
    if (typeof startFlashSaleCountdown === "function") startFlashSaleCountdown();
    if (typeof updateCheckoutMobileStickyBar === "function") updateCheckoutMobileStickyBar();
  }

  function handleBackToInfo() {
    if (checkoutAuthStep) checkoutAuthStep.style.display = "grid";
    if (checkoutPaymentStep) checkoutPaymentStep.style.display = "none";
    if (checkoutModalTitle) checkoutModalTitle.textContent = "Thông tin thanh toán";
    if (checkoutBackBtn) checkoutBackBtn.style.display = "inline-flex";
    if (quickNameGroup) quickNameGroup.style.display = "flex";
    if (quickEmailGroup) quickEmailGroup.style.display = "flex";
    if (quickPassGroup) quickPassGroup.style.display = "none";
    renderCheckoutSummary();
    loadCheckoutCoupons();
    if (typeof renderCouponSectionUi === "function") renderCouponSectionUi();
  }

  function handleOrderSuccess(data) {
    stopQrCountdown();
    try {
      localStorage.removeItem("filedilam_pending_order_id");
      localStorage.removeItem("filedilam_active_order");
      // Đóng dấu thành viên VIP trọn đời (MEMBER40) khi đơn hàng thanh toán thành công
      localStorage.setItem("filedilam_member_vip", "MEMBER40");
      if (data && (data.customer_phone || data.customer_email)) {
        var vipProfiles = JSON.parse(localStorage.getItem("filedilam_vip_identities") || "[]");
        if (data.customer_phone && !vipProfiles.includes(data.customer_phone)) vipProfiles.push(data.customer_phone);
        if (data.customer_email && !vipProfiles.includes(data.customer_email)) vipProfiles.push(data.customer_email);
        localStorage.setItem("filedilam_vip_identities", JSON.stringify(vipProfiles));
      }
    } catch (e) {}
    var purchaseContents = (Array.isArray(data && data.items) && data.items.length ? data.items : state.cart).map(function (entry) {
      var pid = entry.productId || entry.id || entry.product_id || "";
      var p = pid ? getProductById(pid) : null;
      return {
        content_id: pid,
        content_type: "product",
        content_name: entry.name || (p ? (p.name || "") : "")
      };
    });
    currentActiveOrderId = null;
    userClosedCheckout = false;
    updateFloatingOrderBar();
    state.cart = [];
    persistCart();
    renderCart();
    if (window.location.hash === "#thanh-toan") {
      window.history.replaceState({}, "", window.location.pathname + window.location.search);
    }
    var customerEmail = (data && (data.customer_email || data.email)) || (quickEmail && quickEmail.value ? quickEmail.value.trim() : "") || "";
    var customerPhone = (data && (data.customer_phone || data.phone)) || "";
    var orderCode = (data && data.order_id) || currentActiveOrderId || "";
    if (!purchaseContents.length && orderCode) {
      purchaseContents = [{ content_id: orderCode, content_type: "product", content_name: "File Đi Làm Order" }];
    }
    var purchasePayload = {
      contents: purchaseContents,
      value: Number(data && data.amount) || 0,
      currency: "VND"
    };
    identifyTikTokCustomer(customerEmail, customerPhone, orderCode).then(function () {
      trackTikTokEvent("Purchase", purchasePayload, orderCode ? ("ttq_paid_" + orderCode) : "");
    });
    var supportPhone = (window.StorefrontData && window.StorefrontData.store && window.StorefrontData.store.supportZaloPhone) || "0938 134 576";
    var cleanPhone = supportPhone.replace(/\s+/g, "");
    var zaloLink = "https://zalo.me/" + cleanPhone;

    closeCheckout();
    if (quickBuyForm) quickBuyForm.reset();

    var descText = customerEmail
      ? "Link file và hướng dẫn sử dụng đã được gửi tự động về địa chỉ <strong>" + escapeHtml(customerEmail) + "</strong>."
      : "Link file và hướng dẫn sử dụng đã được gửi tự động về địa chỉ email bạn đã đăng ký.";

    var isCoaching = (data.package_type === "coaching") || (state.selectedPackage === "coaching");
    var coachingCardHtml = "";
    if (isCoaching) {
      coachingCardHtml =
        '<div style="background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border: 2px solid #f59e0b; border-radius: 14px; padding: 16px 18px; margin: 16px 0; text-align: left; box-shadow: 0 4px 14px rgba(245, 158, 11, 0.15);">' +
          '<div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">' +
            '<strong style="color: #92400e; font-size: 1rem;">Gói Kèm 1-1 (1 buổi 1 tiếng)</strong>' +
          '</div>' +
          '<p style="color: #78350f; font-size: 0.84rem; line-height: 1.5; margin: 0 0 12px 0;">' +
            'Chúc mừng bạn đã đăng ký gói kèm thực chiến! Bạn hãy bấm nút bên dưới để nhắn tin Zalo cho Kỹ thuật viên đặt lịch hỗ trợ qua UltraViewer / Meet ngay nhé.' +
          '</p>' +
          '<a href="' + zaloLink + '" target="_blank" rel="noopener noreferrer" style="display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 46px; background: #0068ff; color: #fff; font-weight: 700; font-size: 0.95rem; border-radius: 10px; text-decoration: none; box-shadow: 0 3px 8px rgba(0, 104, 255, 0.25);">' +
            '<svg width="20" height="20" viewBox="0 0 48 48" fill="none"><path d="M24 4C12.95 4 4 12.95 4 24C4 28.34 5.38 32.36 7.74 35.63L5.05 43.14C4.85 43.7 5.3 44.25 5.86 44.05L13.37 41.36C16.64 43.72 20.66 45.1 25 45.1C36.05 45.1 45 36.15 45 25.1C45 14.05 36.05 4 24 4Z" fill="#fff"/></svg>' +
            '<span>Hẹn Lịch Kèm 1-1 Qua Zalo (' + supportPhone + ')</span>' +
          '</a>' +
          (orderCode ? '<div style="text-align: center; margin-top: 8px; font-size: 0.78rem; color: #92400e;">(Mã đơn của bạn: <b>#' + escapeHtml(orderCode) + '</b>)</div>' : '') +
        '</div>';
    }

    var emailGuideHtml =
      '<div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 14px; padding: 16px 18px; margin: 16px 0 14px; text-align: left;">' +
        '<div style="display: flex; align-items: center; gap: 8px; font-weight: 700; color: #065f46; font-size: 0.95rem; margin-bottom: 10px;">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>' +
          '<span>Hướng dẫn kiểm tra Email nhận file</span>' +
        '</div>' +
        '<ol style="margin: 0; padding-left: 18px; color: #1e293b; font-size: 0.88rem; line-height: 1.65; display: flex; flex-direction: column; gap: 6px;">' +
          '<li>Mở ứng dụng <strong>Gmail / Email</strong> của bạn và tìm thư từ <strong>File Đi Làm</strong>.</li>' +
          '<li>Nếu chưa thấy trong Hộp thư đến, vui lòng kiểm tra thêm mục <strong>Quảng cáo (Promotions)</strong> hoặc <strong>Thư rác (Spam)</strong>.</li>' +
          '<li>Bấm vào link trong email (khuyên dùng trên <strong>Chrome / Safari</strong> hoặc máy tính) để tạo bản sao về Google Drive và sử dụng ngay.</li>' +
        '</ol>' +
      '</div>';

    var zaloSupportHtml =
      '<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px 18px; margin: 0 0 16px; text-align: left;">' +
        '<div style="font-size: 0.88rem; color: #334155; line-height: 1.5; margin-bottom: 12px;">' +
          'Cần hỗ trợ cài đặt, hướng dẫn sử dụng hoặc chưa thấy email? Nhắn Zalo để được đội ngũ kỹ thuật hỗ trợ trực tiếp:' +
        '</div>' +
        '<a href="' + zaloLink + '" target="_blank" rel="noopener noreferrer" style="display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 48px; background: #0068ff; color: #ffffff; font-weight: 700; font-size: 0.95rem; border-radius: 10px; text-decoration: none; box-shadow: 0 3px 10px rgba(0, 104, 255, 0.22);">' +
          '<svg width="20" height="20" viewBox="0 0 48 48" fill="none"><path d="M24 4C12.95 4 4 12.95 4 24C4 28.34 5.38 32.36 7.74 35.63L5.05 43.14C4.85 43.7 5.3 44.25 5.86 44.05L13.37 41.36C16.64 43.72 20.66 45.1 25 45.1C36.05 45.1 45 36.15 45 25.1C45 14.05 36.05 4 24 4Z" fill="#fff"/></svg>' +
          '<span>Nhắn Zalo Hỗ Trợ (' + escapeHtml(supportPhone) + ')</span>' +
        '</a>' +
        (orderCode ? '<div style="text-align: center; margin-top: 8px; font-size: 0.78rem; color: #64748b;">Mã đơn hàng của bạn: <b>#' + escapeHtml(orderCode) + '</b></div>' : '') +
      '</div>' +
      '<button type="button" id="btnSuccessCloseHome" style="width: 100%; height: 44px; background: #ffffff; color: #475569; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 0.9rem; font-weight: 600; cursor: pointer;">Về trang chủ</button>';

    detailBody.innerHTML =
      '<div class="checkout-delivery">' +
      '<div class="checkout-delivery-progress">Đơn hàng đã hoàn tất <span>1 Đơn hàng · 2 Thanh toán · <strong>3 Nhận file</strong></span></div>' +
      '<p class="checkout-delivery-status">Đã thanh toán' + (data.amount ? ' ' + formatCurrency(data.amount) : '') + '</p>' +
      '<h3>Kiểm tra Email để nhận file</h3>' +
      '<p class="checkout-delivery-description">' + descText + '</p>' +
      coachingCardHtml +
      emailGuideHtml +
      zaloSupportHtml +
      "</div>";

    var btnHome = document.getElementById("btnSuccessCloseHome");
    if (btnHome) {
      btnHome.addEventListener("click", function() {
        closeDetail();
      });
    }

    if (detailTitle) detailTitle.textContent = "Thanh Toán Thành Công";
    if (detailFooter) detailFooter.innerHTML = "";
    detailModal.classList.add("is-open");
    detailModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("drawer-open");
    showToast("Đã thanh toán thành công!");
    var confirmBtn = document.getElementById("confirmPayment");
    if (confirmBtn) {
      confirmBtn.textContent = "Kiểm tra thanh toán";
      confirmBtn.disabled = false;
    }
  }

  var qrCountdownTimer = null;
  var userClosedCheckout = false;

  function startQrCountdown(startTime) {
    if (qrCountdownTimer) {
      clearInterval(qrCountdownTimer);
      qrCountdownTimer = null;
    }
    var container = document.getElementById("qrCountdownContainer");
    if (container) {
      container.classList.remove("is-expired", "is-ending");
      container.style.background = "#fef2f2";
      container.style.color = "#b91c1c";
      container.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg><span>Mã có hiệu lực trong: <strong id="qrTimerDisplay" style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:0.95rem;color:#dc2626;">10:00</strong></span>';
    }
    var timerDisplay = document.getElementById("qrTimerDisplay");
    var floatingTimer = document.getElementById("floatingOrderTimer");

    var totalDuration = 10 * 60 * 1000; // 10 phút hiệu lực
    var orderStart = startTime || Date.now();

    function tick() {
      var elapsed = Date.now() - orderStart;
      var remainingMs = Math.max(0, totalDuration - elapsed);

      if (remainingMs <= 0) {
        qrRenderToken++;
        if (container) container.classList.add("is-expired");
        currentQrImageUrl = "";
        clearInterval(qrCountdownTimer);
        qrCountdownTimer = null;
        if (timerDisplay) timerDisplay.textContent = "00:00";
        if (floatingTimer) floatingTimer.textContent = "00:00";
        if (container) {
          container.style.background = "#fff1f2";
          container.style.color = "#991b1b";
          container.innerHTML = '<span style="font-size:0.85rem;">Mã thanh toán đã hết hạn 10 phút.</span>';
        }
        if (qrBox) {
          qrBox.innerHTML = 
            '<div class="empty-state" style="padding:28px 16px; background:#f8fafc; border-radius:12px; border:1.5px dashed #cbd5e1;">' +
              '<div style="font-weight:700; color:#991b1b; font-size:0.95rem; margin-bottom:4px;">Mã thanh toán đã hết hạn</div>' +
              '<div style="font-size:0.8rem; color:#64748b; margin-bottom:14px;">Để đảm bảo an toàn giao dịch, vui lòng tạo mã mới.</div>' +
              '<button type="button" class="button-primary" id="btnRefreshExpiredQr" style="padding:8px 20px; font-size:0.88rem; margin:0 auto;">Tạo mã QR mới</button>' +
            '</div>';
          var refBtn = document.getElementById("btnRefreshExpiredQr");
          if (refBtn) {
            refBtn.addEventListener("click", function() {
              try {
                localStorage.removeItem("filedilam_active_order");
                localStorage.removeItem("filedilam_pending_order_id");
              } catch (e) {}
              createOrderAndRenderQr({
                customer_phone: getResolvedPhone(),
                customer_email: state.user ? state.user.email : ""
              });
            });
          }
        }
        try {
          localStorage.removeItem("filedilam_active_order");
          localStorage.removeItem("filedilam_pending_order_id");
        } catch (e) {}
        updateFloatingOrderBar();
        return;
      }

      // Đếm từ 09:59 ngay khi bắt đầu (hoặc số giây thực tế còn lại)
      var remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
      if (container) container.classList.toggle("is-ending", remainingSec <= 60);
      var mins = Math.floor(remainingSec / 60);
      var secs = remainingSec % 60;
      var pad = function(n) { return String(n).padStart(2, "0"); };
      var timeStr = pad(mins) + ":" + pad(secs);
      if (timerDisplay) timerDisplay.textContent = timeStr;
      if (floatingTimer) floatingTimer.textContent = timeStr;
    }

    tick();
    qrCountdownTimer = setInterval(tick, 1000);
  }

  function stopQrCountdown() {
    if (qrCountdownTimer) {
      clearInterval(qrCountdownTimer);
      qrCountdownTimer = null;
    }
  }

  function updateFloatingOrderBar() {
    var bar = document.getElementById("floatingOrderBar");
    var floatingOrderId = document.getElementById("floatingOrderId");
    if (!bar) return;

    var raw = null;
    try {
      raw = localStorage.getItem("filedilam_active_order");
    } catch (e) {}

    if (!raw) {
      bar.style.display = "none";
      return;
    }

    var activeOrder = null;
    try {
      activeOrder = JSON.parse(raw);
    } catch (e) {}

    if (!activeOrder || !activeOrder.order_id || (Date.now() - (activeOrder.time || 0) >= 600000)) {
      bar.style.display = "none";
      return;
    }

    if (checkoutModal && checkoutModal.classList.contains("is-open")) {
      bar.style.display = "none";
      return;
    }

    if (detailModal && detailModal.classList.contains("is-open")) {
      bar.style.display = "none";
      return;
    }

    if (floatingOrderId) floatingOrderId.textContent = "#" + activeOrder.order_id;
    bar.style.display = "flex";
  }

  function restoreActiveOrderModal(options) {
    options = options || {};
    var force = options.force === true;

    if (!force && pendingAutoAddState && !pendingAutoAddState.handled) {
      return false;
    }

    if (!force && userClosedCheckout) {
      updateFloatingOrderBar();
      return false;
    }

    var raw = null;
    try {
      raw = localStorage.getItem("filedilam_active_order");
    } catch (e) {}
    if (!raw) {
      updateFloatingOrderBar();
      return false;
    }

    var activeOrder = null;
    try {
      activeOrder = JSON.parse(raw);
    } catch (e) {
      return false;
    }

    if (!activeOrder || !activeOrder.order_id) {
      updateFloatingOrderBar();
      return false;
    }

    var orderAge = Date.now() - (activeOrder.time || 0);
    if (orderAge >= 600000) {
      try {
        localStorage.removeItem("filedilam_active_order");
        localStorage.removeItem("filedilam_pending_order_id");
      } catch (e) {}
      updateFloatingOrderBar();
      return false;
    }

    if (detailModal && detailModal.classList.contains("is-open")) return false;

    userClosedCheckout = false;
    currentActiveOrderId = activeOrder.order_id;

    var bankAccount = (window.StorefrontData && window.StorefrontData.store && window.StorefrontData.store.bankAccount) || {};
    var bankShortName = bankAccount.bankShortName || bankAccount.bankName || "TPBank";
    var accNo = bankAccount.number || "59215112002";
    var owner = bankAccount.owner || "HUYNH KIEN CAM";

    if (bankName) bankName.textContent = bankShortName;
    if (bankOwner) bankOwner.textContent = owner;
    if (bankNumber) bankNumber.textContent = accNo;
    var bankAmountEl = document.getElementById("bankAmount");
    if (bankAmountEl) bankAmountEl.textContent = formatCurrency(activeOrder.amount);
    if (bankTransferNote) bankTransferNote.textContent = activeOrder.transfer_note || activeOrder.order_id;

    renderOrderQr(activeOrder, accNo, owner);

    resetQrActions();
    startQrCountdown(activeOrder.time);

    // Mở và treo màn hình thanh toán
    if (checkoutAuthStep) checkoutAuthStep.style.display = "grid";
    if (checkoutModalTitle) checkoutModalTitle.textContent = "Quét mã QR thanh toán";
    if (checkoutBackBtn) checkoutBackBtn.style.display = "inline-flex";

    if (checkoutModal) {
      checkoutModal.classList.add("is-open");
      checkoutModal.setAttribute("aria-hidden", "false");
      document.body.classList.add("drawer-open");
    }

    updateFloatingOrderBar();
    pollOrderStatus(activeOrder.order_id);
    checkActiveOrderOnResume();
    return true;
  }

  function checkActiveOrderOnResume() {
    var pendingOrderId = currentActiveOrderId;
    if (!pendingOrderId) {
      try {
        pendingOrderId = localStorage.getItem("filedilam_pending_order_id");
        if (!pendingOrderId) {
          var raw = localStorage.getItem("filedilam_active_order");
          if (raw) {
            var parsed = JSON.parse(raw);
            if (parsed && parsed.order_id) pendingOrderId = parsed.order_id;
          }
        }
      } catch (e) {}
    }
    if (!pendingOrderId) return;
    if (detailModal && detailModal.classList.contains("is-open")) return;

    authFetch(getOrderStatusUrl(pendingOrderId))
      .then(function(data) {
        if (data && data.status === "PAID") {
          handleOrderSuccess(data);
        }
      })
      .catch(function() {});
  }

  function handleConfirmPaymentClicked() {
    var btn = document.getElementById("confirmPayment");
    var checkOrderId = currentActiveOrderId;
    if (!checkOrderId) {
      try {
        checkOrderId = localStorage.getItem("filedilam_pending_order_id");
        if (!checkOrderId) {
          var raw = localStorage.getItem("filedilam_active_order");
          if (raw) {
            var parsed = JSON.parse(raw);
            if (parsed && parsed.order_id) checkOrderId = parsed.order_id;
          }
        }
      } catch (e) {}
    }
    if (!checkOrderId) {
      showToast("Chưa có đơn hàng nào đang chờ thanh toán.");
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Đang kiểm tra...";
    }

    authFetch(getOrderStatusUrl(checkOrderId))
      .then(function(data) {
        if (data && data.status === "PAID") {
          handleOrderSuccess(data);
        } else {
          showToast("Chưa nhận được giao dịch. Hệ thống đang tự động kiểm tra, vui lòng đợi giây lát.");
        }
      })
      .catch(function(err) {
        showToast("Hệ thống đang kiểm tra tự động, vui lòng đợi trong giây lát...");
      })
      .finally(function() {
        if (btn) {
          setTimeout(function() {
            btn.disabled = false;
            btn.textContent = "Kiểm tra thanh toán";
          }, 1200);
        }
      });
  }

  var lastQuickSubmitAt = 0;
  function handleQuickBuySubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!state.cart || !state.cart.length) {
      showToast("Giỏ hàng đang trống. Vui lòng chọn ít nhất 1 file.");
      return;
    }
    var nowMs = Date.now();
    if (nowMs - lastQuickSubmitAt < 400) return;
    lastQuickSubmitAt = nowMs;

    var emailInput = quickEmail ? quickEmail.value.trim().toLowerCase() : '';
    var emailErr = getEmailValidationError(emailInput);
    if (emailErr) {
      showToast(emailErr);
      if (quickEmail) quickEmail.focus();
      return;
    }

    var fullName = quickName ? quickName.value.trim() : '';
    if (!fullName) {
      fullName = 'Khách hàng';
    }

    var phoneInput = quickPhone ? quickPhone.value.trim() : '';
    var phone = '';
    if (phoneInput) {
      phone = normalizePhone(phoneInput);
      if (!isValidPhone(phone)) {
        showToast('Số điện thoại/Zalo chưa đúng (9–11 số). Bạn có thể để trống nếu không muốn điền.');
        if (quickPhone) quickPhone.focus();
        return;
      }
    }

    // Hạ bàn phím điện thoại ngay sau khi nhập hợp lệ
    if (document.activeElement && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }

    var auth = (typeof firebase !== 'undefined' && firebase.auth) ? firebase.auth() : null;
    if (btnQuickSubmit) {
      btnQuickSubmit.disabled = true;
      if (btnQuickSubmitText) btnQuickSubmitText.textContent = 'Đang xử lý...';
    }

    var submitSafetyTimer = setTimeout(function() {
      if (btnQuickSubmit && btnQuickSubmit.disabled) {
        btnQuickSubmit.disabled = false;
        if (btnQuickSubmitText) btnQuickSubmitText.textContent = 'Tiếp tục thanh toán';
      }
    }, 8000);

    var customerEmail = emailInput;

    showToast("Đang tạo thông tin đơn hàng...");

    var orderFinalized = false;
    function finalizeOrder(user) {
      if (orderFinalized) return;
      orderFinalized = true;
      clearTimeout(submitSafetyTimer);
      state.user = user;
      state.profile = { full_name: fullName, email: customerEmail, phone: phone, user_id: user.uid };
      saveProfile({ full_name: fullName, email: customerEmail, phone: phone, auth_provider: "quick_checkout" });
      createOrderAndRenderQr({
        customer_name: fullName,
        customer_phone: phone,
        customer_email: customerEmail
      });
      if (btnQuickSubmit) {
        btnQuickSubmit.disabled = false;
        if (btnQuickSubmitText) btnQuickSubmitText.textContent = "Tiếp tục thanh toán";
    if (typeof startFlashSaleCountdown === "function") startFlashSaleCountdown();
    if (typeof updateCheckoutMobileStickyBar === "function") updateCheckoutMobileStickyBar();
      }
    }

    if (state.user && typeof state.user.getIdToken === "function") {
      finalizeOrder(state.user);
      return;
    }

    if (auth && auth.currentUser && typeof auth.currentUser.getIdToken === "function") {
      finalizeOrder(auth.currentUser);
      return;
    }

    // Đi thẳng vào tạo đơn & VietQR ngay lập tức — không phụ thuộc Firebase Auth trên máy khách
    finalizeOrder({
      uid: "guest_" + Date.now(),
      email: customerEmail,
      isAnonymous: true,
      getIdToken: function() { return Promise.resolve(""); }
    });
  }

  function signInWithGoogleCheckout() {
    if (typeof firebase !== 'undefined' && firebase.auth) {
      var provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      firebase.auth().signInWithPopup(provider)
        .then(function(result) {
          state.user = result.user;
          if (quickEmail) {
            quickEmail.value = state.user.email || '';
          }
          if (quickName && state.user.displayName && !quickName.value) {
            quickName.value = state.user.displayName;
          }
          showToast('Đã liên kết Google: ' + (state.user.email || ''));
          var phoneVal = (quickPhone ? quickPhone.value.trim() : '') || '';
          createOrderAndRenderQr({
            customer_name: state.user.displayName || (quickName ? quickName.value.trim() : '') || 'Khách hàng',
            customer_email: state.user.email,
            customer_phone: phoneVal
          });
        })
        .catch(function(error) {
          console.error('Google Checkout signIn error:', error);
          if (error.code === 'auth/popup-blocked') {
            showToast('Trình duyệt chặn popup. Bạn có thể nhập Gmail trực tiếp bên dưới.');
          } else if (error.code === 'auth/cancelled-popup-request' || error.code === 'auth/popup-closed-by-user') {
            // User closed popup
          } else {
            showToast('Không thể đăng nhập Google. Bạn có thể nhập Gmail bên dưới.');
          }
        });
    } else {
      showToast('Đang tải dữ liệu. Vui lòng thử lại sau.');
    }
  }

  function createOrderAndRenderQr(customInfo) {
    cleanCart();
    if (!state.cart.length) {
      showToast("Giỏ hàng đang trống.");
      return;
    }

    var validItem = state.cart.find(function (entry) {
      return !!getProductById(entry.productId);
    }) || state.cart[0];
    var product = getProductById(validItem ? validItem.productId : null);
    if (!product) {
      showToast("Vui lòng chọn lại file cần mua.");
      return;
    }

    if (checkoutModal) checkoutModal.classList.add("has-active-order");

    var phone = (customInfo && customInfo.customer_phone) || getResolvedPhone();
    var email = (customInfo && customInfo.customer_email) || (state.profile && state.profile.email) || (state.user ? state.user.email : "");
    var customerName = (customInfo && customInfo.customer_name) || (quickName ? quickName.value.trim() : "");
    setCheckoutCustomerConfirmed(true, {
      name: customerName,
      phone: phone,
      email: email
    });

    // Tự động lưu profile nếu trên server chưa có số điện thoại
    if (phone && (!state.profile || !state.profile.phone)) {
      state.profile = Object.assign({}, state.profile || {}, { phone: phone, email: email });
      saveProfile({ phone: phone, email: email, auth_provider: "auto_detect" });
    }

    // Hiển thị ngay thông tin ngân hàng để tránh bị trống các trường trong lúc chờ server
    var bankAccount = (window.StorefrontData && window.StorefrontData.store && window.StorefrontData.store.bankAccount) || {};
    var bankShortName = bankAccount.bankShortName || bankAccount.bankName || "TPBank";
    var accNo = bankAccount.number || "59215112002";
    var owner = bankAccount.owner || "HUYNH KIEN CAM";

    if (bankName) bankName.textContent = bankShortName;
    if (bankOwner) bankOwner.textContent = owner;
    if (bankNumber) bankNumber.textContent = accNo;
    var bankAmount = document.getElementById("bankAmount");
    if (bankAmount) bankAmount.textContent = formatCurrency(getCartTotal());
    // Kiểm tra xem đã có đơn hàng PENDING của cùng file và cùng gói này trong vòng 10 phút chưa (tránh tạo mã rác khi chuyển app)
    var cachedOrder = null;
    try {
      var rawActive = localStorage.getItem("filedilam_active_order");
      if (rawActive) {
        var parsedActive = JSON.parse(rawActive);
        if (!state.appliedCoupons.length && parsedActive && !parsedActive.has_coupon && parsedActive.product_id === product.id && parsedActive.amount === getCartTotal() && (parsedActive.package_type || "standard") === (state.selectedPackage || "standard") && (Date.now() - (parsedActive.time || 0) < 600000)) {
          cachedOrder = parsedActive;
        }
      }
    } catch (e) {}

    if (cachedOrder) {
      currentActiveOrderId = cachedOrder.order_id;
      if (bankTransferNote) bankTransferNote.textContent = cachedOrder.transfer_note || cachedOrder.order_id;
      if (bankAmount) bankAmount.textContent = formatCurrency(cachedOrder.amount);
      renderOrderQr(cachedOrder, accNo, owner);
      startQrCountdown(cachedOrder.time);
      pollOrderStatus(cachedOrder.order_id);
    } else {
      if (qrCountdownTimer) {
        clearInterval(qrCountdownTimer);
        qrCountdownTimer = null;
      }
      var timerElReset = document.getElementById("qrTimerDisplay");
      if (timerElReset) timerElReset.textContent = "--:--";
      currentQrImageUrl = "";
      var qrBtns = document.getElementById("qrActionButtons");
      if (qrBtns) qrBtns.style.display = "none";
      if (bankTransferNote) bankTransferNote.textContent = "Đang tạo mã...";
      if (qrBox) qrBox.innerHTML = '<div class="empty-state" style="padding:40px 0;"><div style="font-weight:600; font-size: 0.95rem; color: var(--muted); margin-bottom: 4px;">Đang tạo mã VietQR...</div><div style="font-size: 0.8rem; color: var(--muted);">Vui lòng chờ trong giây lát</div></div>';
      var placeOrderContents = state.cart.map(function (entry) {
        var p = getProductById(entry.productId);
        return {
          content_id: entry.productId,
          content_type: "product",
          content_name: p ? (p.name || "") : ""
        };
      });
      var placeOrderAmount = Number(getCartTotal()) || 0;
      identifyTikTokCustomer(email, phone, "").then(function () {
        trackTikTokEvent("PlaceAnOrder", {
          contents: placeOrderContents,
          value: placeOrderAmount,
          currency: "VND"
        });
      });
    }

    // Chuyển sang Step 2 ngay lập tức
    if (checkoutAuthStep) checkoutAuthStep.style.display = "grid";
    if (checkoutModalTitle) checkoutModalTitle.textContent = "Quét mã QR thanh toán";
    if (checkoutBackBtn) checkoutBackBtn.style.display = "inline-flex";
    if (checkoutModal) checkoutModal.scrollTop = 0;
    resetQrActions();

    var productNames = state.cart.map(function(e) {
      var p = getProductById(e.productId);
      return p ? p.name : '';
    }).filter(Boolean).join(" + ");

    var allDeliveryFiles = [];
    state.cart.forEach(function(entry) {
      var p = getProductById(entry.productId);
      if (!p) return;
      if (isComboProduct(p)) {
        var children = resolveComboItems(p);
        if (children && children.length > 0) {
          allDeliveryFiles = allDeliveryFiles.concat(children);
        } else {
          var pRawUrl = p.sheetUrl || p.delivery_link || p.fileUrl || "";
          var isApp = isAppsScriptType(p);
          allDeliveryFiles.push({
            product_id: p.id,
            product_name: p.name,
            product_file_url: getSafeDeliveryUrl(pRawUrl, "google_sheets", p.id),
            product_type: isApp ? "apps_script" : "google_sheets"
          });
        }
      } else {
        var pRawUrl = p.sheetUrl || p.delivery_link || p.fileUrl || "";
        var isApp = isAppsScriptType(p);
        allDeliveryFiles.push({
          product_id: p.id,
          product_name: p.name,
          product_file_url: getSafeDeliveryUrl(pRawUrl, "google_sheets", p.id),
          product_type: isApp ? "apps_script" : "google_sheets"
        });
      }
    });

    if (allDeliveryFiles.length === 0 && isComboProduct(product)) {
      var children = resolveComboItems(product);
      if (children && children.length > 0) {
        allDeliveryFiles = children;
      }
    }

    var comboItemsList = (allDeliveryFiles.length > 1) ? allDeliveryFiles : [];

    var orderItems = state.cart.map(function(e) {
      var p = getProductById(e.productId);
      if (!p) return null;
      var pRawUrl = p.sheetUrl || p.delivery_link || p.fileUrl || "";
      var isWebAppItem = p.type === "web_app";
      var isAppScript = !isWebAppItem && isAppsScriptType(p);
      var pFormat = isWebAppItem ? "web_app" : (isAppScript ? "apps_script" : (p.type === "excel" ? "excel" : "google_sheets"));
      var itemObj = {
        product_id: p.id,
        product_name: p.name,
        product_file_url: isWebAppItem ? (p.webapp_url || p.appUrl || pRawUrl || "/") : getSafeDeliveryUrl(pRawUrl, pFormat === "excel" ? "excel" : "google_sheets", p.id),
        product_type: pFormat,
        webapp_app_id: isWebAppItem ? (p.webapp_app_id || p.appId || "pos") : null,
        webapp_tier: isWebAppItem ? (p.webapp_tier || p.tier || "plus") : null,
        webapp_billing_cycle: isWebAppItem ? (p.webapp_billing_cycle || "monthly") : null,
        webapp_duration_days: isWebAppItem ? (p.webapp_duration_days || 30) : null,
        webapp_url: isWebAppItem ? (p.webapp_url || p.appUrl || "/") : null,
        webapp_industry: isWebAppItem ? (p.webapp_industry || "all_industries") : null,
        webapp_modules: isWebAppItem ? (Array.isArray(p.webapp_modules) ? p.webapp_modules : []) : null,
        webapp_version: isWebAppItem ? (p.webapp_version || "v1.0.0") : null,
        quantity: e.quantity,
        price: p.price || 0
      };
      if (isComboProduct(p)) {
        var cList = resolveComboItems(p);
        if (cList && cList.length > 0) {
          itemObj.combo_items = cList;
          itemObj.is_combo = true;
        }
      }
      return itemObj;
    }).filter(Boolean);

    var finalAmount = getCartTotal();
    var orderData = {
      customer_name: customerName,
      customer_email: email,
      customer_phone: phone,
      product_id: product.id,
      product_name: productNames || product.name,
      product_file_url: product.sheetUrl || product.delivery_link || product.fileUrl || "./outputs/1_Quan_Ly_Kho_Sample.xlsx",
      product_type: product.type || "google_sheets",
      items: orderItems,
      amount: finalAmount,
      coupon_code: state.appliedCoupons.length ? state.appliedCoupons[0].code : null,
      coupon_codes: state.appliedCoupons.map(function(coupon) { return coupon.code; }),
      discount_amount: state.discountAmount || 0,
      package_type: state.selectedPackage || "standard",
      package_name: state.selectedPackage === "coaching" ? (product.coachingTitle || "Bản Kèm 1-1 (1 buổi 1 tiếng)") : "Bản Tự Dùng",
      flow_type: getUserFlow() || null,
      checkout_method: (state.user && !state.user.isAnonymous && Array.isArray(state.user.providerData) && state.user.providerData.some(function (p) { return p && p.providerId === "google.com"; })) ? "google" : "manual"
    };

    if (comboItemsList.length > 0) {
      orderData.combo_items = comboItemsList;
      orderData.is_combo = true;
    }

    authFetch("/orders", {
      method: "POST",
      body: JSON.stringify(orderData)
    })
    .then(function(resData) {
      var parsedCreatedAt = resData.created_at ? new Date(resData.created_at).getTime() : NaN;
      var orderStartTime = resData.reused && Number.isFinite(parsedCreatedAt) ? parsedCreatedAt : Date.now();
      currentActiveOrderId = resData.order_id;
      try {
        if (!resData.reused && resData.order_id && !isAdminVisitor()) {
          var ordTrackKey = "fdl_ord_method_" + resData.order_id;
          if (!sessionStorage.getItem(ordTrackKey)) {
            sessionStorage.setItem(ordTrackKey, "1");
            var isGoogleOrder = !!(
              state.user &&
              !state.user.isAnonymous &&
              Array.isArray(state.user.providerData) &&
              state.user.providerData.some(function (p) { return p && p.providerId === "google.com"; })
            );
            sendTelemetry({
              type: "button_click",
              session_id: telemetrySessionId,
              button_key: isGoogleOrder ? "don_tao_google" : "don_tao_tu_nhap",
              source: telemetrySource
            });
          }
        }
      } catch (trackOrdErr) {}
      try {
        localStorage.setItem("filedilam_pending_order_id", resData.order_id);
        localStorage.setItem("filedilam_active_order", JSON.stringify({
          has_coupon: state.appliedCoupons.length > 0,
          order_id: resData.order_id,
          amount: resData.amount || getCartTotal(),
          transfer_note: resData.transfer_note,
          product_id: product.id,
          product_name: productNames || product.name,
          combo_items: comboItemsList.length > 0 ? comboItemsList : undefined,
          is_combo: comboItemsList.length > 0,
          package_type: state.selectedPackage || "standard",
          package_name: state.selectedPackage === "coaching" ? (product.coachingTitle || "Bản Kèm 1-1 (1 buổi 1 tiếng)") : "Bản Tự Dùng",
          customer_name: customerName,
          customer_phone: phone,
          customer_email: email,
          time: orderStartTime
        }));
      } catch (e) {}
      if (bankTransferNote) bankTransferNote.textContent = resData.transfer_note;
      if (bankAmount) bankAmount.textContent = formatCurrency(resData.amount || getCartTotal());

      renderOrderQr(resData, accNo, owner);

      startQrCountdown(orderStartTime);
      showToast("Vui lòng quét mã QR để thanh toán.");
      pollOrderStatus(resData.order_id);
    })
    .catch(function(err) {
      console.error("Order creation error:", err);
      currentQrImageUrl = "";
      var qrBtns = document.getElementById("qrActionButtons");
      if (qrBtns) qrBtns.style.display = "none";
      var errMsg = (err && err.message) ? String(err.message) : "Vui lòng kiểm tra mạng và thử lại.";
      showToast(errMsg || "Chưa thể tạo đơn hàng. Vui lòng bấm Thử lại.");
      if (qrBox) {
        qrBox.innerHTML = 
          '<div class="empty-state" style="color:#ef4444; padding:24px 16px;">' +
            '<div style="font-weight:600;margin-bottom:6px;">Chưa tạo được đơn hàng</div>' +
            '<div style="font-size:0.85rem;color:var(--muted);margin-bottom:16px;">' + escapeHtml(errMsg) + '</div>' +
            '<button type="button" class="button-primary" id="retryOrderBtn" style="padding:8px 24px;font-size:0.95rem;margin:0 auto;">Thử lại ngay</button>' +
          '</div>';
        var retryBtn = document.getElementById("retryOrderBtn");
        if (retryBtn) {
          retryBtn.addEventListener("click", function() {
            createOrderAndRenderQr(customInfo);
          });
        }
      }
    });
  }

  function updateCheckoutMobileStickyBar(grandTotal, totalSavings) {
    var countEl = document.getElementById("checkoutStickyCountLabel");
    var totalEl = document.getElementById("checkoutStickyTotalPrice");
    var savEl = document.getElementById("checkoutStickySavingsText");
    var ctaBtn = document.getElementById("checkoutStickySubmitBtn");
    var ctaMain = document.getElementById("checkoutStickyCtaMain");
    if (!ctaBtn) return;

    var cnt = typeof getCartCount === "function" ? getCartCount() : 0;
    if (countEl) countEl.textContent = "Tổng (" + cnt + " file)";
    var finalTotal = typeof grandTotal === "number" ? grandTotal : (typeof getCartTotal === "function" ? getCartTotal() : 0);
    if (totalEl) totalEl.textContent = formatCurrency(finalTotal);

    var subVal = typeof getCartSubtotal === "function" ? getCartSubtotal() : finalTotal;
    var discVal = Math.max(0, subVal - finalTotal);
    var origEl = document.getElementById("checkoutStickyOrigPrice");
    var partyIconSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-2px;margin-left:4px;"><path d="M5.8 11.3 2 22l10.7-3.79"></path><path d="M4 3h.01"></path><path d="M22 8h.01"></path><path d="M15 2h.01"></path><path d="M22 20h.01"></path><path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12v0c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10"></path><path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11v0c-.11.7-.72 1.22-1.43 1.22H17"></path><path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98v0C9.52 4.9 9 5.52 9 6.23V7"></path><path d="M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z"></path></svg>';
    if (savEl) {
      if (discVal > 0) {
        savEl.innerHTML = "Bạn tiết kiệm được " + formatCurrency(discVal) + partyIconSvg;
        savEl.style.display = "block";
        if (origEl) {
          origEl.textContent = formatCurrency(subVal);
          origEl.style.display = "block";
        }
      } else {
        savEl.style.display = "none";
        if (origEl) origEl.style.display = "none";
      }
    }

    var bdSubEl = document.getElementById("checkoutStickySubTotal");
    var bdDiscLbl = document.getElementById("checkoutStickyDiscountLabel");
    var bdDiscVal = document.getElementById("checkoutStickyDiscountVal");
    if (bdSubEl) bdSubEl.textContent = formatCurrency(subVal);
    if (bdDiscLbl) {
      var cp = (state.appliedCoupons && state.appliedCoupons[0]) || null;
      bdDiscLbl.textContent = (discVal > 0 && cp && cp.code) ? ("Khuyến mãi (" + cp.code + ")") : "Khuyến mãi";
    }
    if (bdDiscVal) bdDiscVal.textContent = discVal > 0 ? ("-" + formatCurrency(discVal)) : "0 đ";

    var promoTextEl = document.getElementById("checkoutStickyPromoText");
    if (promoTextEl) {
      var activeCp = (state.appliedCoupons && state.appliedCoupons[0]) || null;
      if (discVal > 0 && activeCp && activeCp.code) {
        promoTextEl.innerHTML = 'Mã <strong>' + escapeHtml(activeCp.code) + '</strong> · Giảm ' + formatCurrency(discVal);
      } else {
        promoTextEl.textContent = "Chọn hoặc nhập mã ưu đãi";
      }
    }

    var emailVal = quickEmail ? quickEmail.value.trim().toLowerCase() : "";
    var isEmailValid = typeof getEmailValidationError === "function" ? (getEmailValidationError(emailVal) === "") : !!emailVal;
    ctaBtn.classList.toggle("is-ready", isEmailValid);
    ctaBtn.classList.toggle("is-incomplete", !isEmailValid);
    if (ctaMain) {
      ctaMain.textContent = "Tiếp tục thanh toán";
    }
  }

  function cleanCart() {
    if (!isFirestoreProductsLoaded) return;
    if (!data.products || !data.products.length) return;
    var valid = state.cart.filter(function (entry) {
      return !!getProductById(entry.productId);
    });
    if (valid.length !== state.cart.length) {
      state.cart = valid;
      persistCart();
      renderCart();
    }
  }

  function openCheckout(skipHistory) {
    preloadBumpThumbnails();
    flushScreenDwell("checkout");
    cleanCart();
    if (!state.cart.length) {
      showToast("Giỏ hàng đang trống.");
      return;
    }
    window.__lastCheckoutTransitionTime = Date.now();
    if (checkoutModal) {
      checkoutModal.classList.remove("is-keyboard-open");
    }
    closeExitIntentModal();
    trackCartEvent("checkout_opened");

    closeCart();
    closeDetail();

    // Calculate Package Prices (Standard vs Coaching)
    var baseTotal = getCartBaseTotal();
    var checkoutContents = state.cart.map(function (entry) {
      var p = getProductById(entry.productId);
      return {
        content_id: entry.productId,
        content_type: "product",
        content_name: p ? (p.name || "") : ""
      };
    });
    trackTikTokEvent("InitiateCheckout", {
      contents: checkoutContents,
      value: Number(baseTotal) || 0,
      currency: "VND"
    });
    var firstItem = state.cart.find(function(entry) {
      return !!getProductById(entry.productId);
    }) || state.cart[0];
    var product = getProductById(firstItem ? firstItem.productId : null);
    var hasCoaching = product && product.hasCoaching && product.coachingPrice && product.coachingPrice > product.price;

    var pkgSectionWrap = document.getElementById("packageSelectionWrap");
    var pkgStep2Pills = document.getElementById("packageStep2Pills");

    if (hasCoaching) {
      var coachingTotal = baseTotal + (product.coachingPrice - product.price);
      var pkgPriceStdEl = document.getElementById("pkgPriceStandard");
      var pkgPriceCoachEl = document.getElementById("pkgPriceCoaching");
      var pillPriceStdEl = document.getElementById("pillPriceStandard");
      var pillPriceCoachEl = document.getElementById("pillPriceCoaching");
      var pkgTitleCoachEl = document.getElementById("pkgTitleCoaching");
      var pillTitleCoachEl = document.getElementById("pillTitleCoaching");

      if (pkgPriceStdEl) pkgPriceStdEl.textContent = formatCurrency(baseTotal);
      if (pkgPriceCoachEl) pkgPriceCoachEl.textContent = formatCurrency(coachingTotal);
      if (pillPriceStdEl) pillPriceStdEl.textContent = Math.round(baseTotal / 1000) + "k";
      if (pillPriceCoachEl) pillPriceCoachEl.textContent = Math.round(coachingTotal / 1000) + "k";

      if (product.coachingTitle) {
        if (pkgTitleCoachEl) pkgTitleCoachEl.textContent = product.coachingTitle;
        if (pillTitleCoachEl) pillTitleCoachEl.textContent = "🎓 " + product.coachingTitle.replace(/\(.*?\)/g, "").trim();
      }

      if (pkgSectionWrap) pkgSectionWrap.style.display = "block";
      if (pkgStep2Pills) pkgStep2Pills.style.display = "flex";
    } else {
      state.selectedPackage = "standard";
      if (pkgSectionWrap) pkgSectionWrap.style.display = "none";
      if (pkgStep2Pills) pkgStep2Pills.style.display = "none";
    }

    try {
      var rawActive = localStorage.getItem("filedilam_active_order");
      if (rawActive) {
        var parsedActive = JSON.parse(rawActive);
        if (parsedActive && parsedActive.package_type && (hasCoaching || parsedActive.package_type === "standard")) {
          state.selectedPackage = parsedActive.package_type;
        }
      }
    } catch (e) {}

    setCheckoutPackage(state.selectedPackage || "standard", false);

    // Ưu tiên mã đặc quyền từ URL (?coupon=MEMBER40 hoặc MEMBER30) nếu chưa bị bỏ chọn
    var urlAutoCoupon = getActiveUrlAutoCoupon();
    if (urlAutoCoupon && (!state.appliedCoupons || !state.appliedCoupons.length)) {
      var cachedUrlCoupon = findCachedCouponByCode(urlAutoCoupon);
      if (cachedUrlCoupon && !evaluateCoupon(cachedUrlCoupon, getCartSubtotal()).error) {
        state.appliedCoupons = [cachedUrlCoupon];
        state.appliedCoupon = cachedUrlCoupon;
        state.discountAmount = evaluateCoupon(cachedUrlCoupon, getCartSubtotal()).amount;
      }
    }

    // Auto-apply best deal if eligible and not deselected in this session (only when no URL auto-coupon is pending)
    if (!urlAutoCoupon && typeof autoApplyBestCouponIfEligible === "function") {
      autoApplyBestCouponIfEligible();
    }

    // Render Order Summary Bar
    var total = getCartTotal();
    var detailedCart = state.cart.map(function(entry) {
      var p = getProductById(entry.productId);
      return p ? { product: p, quantity: entry.quantity, total: p.price * entry.quantity } : null;
    }).filter(Boolean);
    if (typeof window._refreshDetailPromoBox === "function") {
      window._refreshDetailPromoBox();
    }

    syncAllProductCardCartButtons();
    renderCheckoutSummary(detailedCart);
    updateCheckoutCouponSelection();
    if (typeof renderCouponSectionUi === "function") {
      renderCouponSectionUi();
    }
    var originalTotal = state.cart.reduce(function(acc, item) {
      var p = getProductById(item.productId);
      var effOrig = p ? getEffectiveProductOriginalPrice(p) : 0;
      return acc + (p && effOrig > p.price ? effOrig * item.quantity : (p ? p.price * item.quantity : 0));
    }, 0);

    if (checkoutSummaryName && product) {
      var allNames = state.cart.map(function(e) {
        var p = getProductById(e.productId);
        return p ? p.name : '';
      }).filter(Boolean).join(" + ");
      checkoutSummaryName.textContent = allNames || product.name;
    }
    if (checkoutSummaryPrice) {
      checkoutSummaryPrice.textContent = formatCurrency(total);
    }
    if (checkoutSummaryOriginal) {
      checkoutSummaryOriginal.textContent = originalTotal > total ? formatCurrency(originalTotal) : "";
    }
    // Tự động khởi tạo thông tin ngân hàng và mã QR chuẩn ngay khi mở Checkout
    var bankAccount = (window.StorefrontData && window.StorefrontData.store && window.StorefrontData.store.bankAccount) || {};
    var bankShortName = bankAccount.bankShortName || bankAccount.bankName || "TPBank";
    var accNo = bankAccount.number || "59215112002";
    var owner = bankAccount.owner || "HUYNH KIEN CAM";

    if (bankName) bankName.textContent = bankShortName;
    if (bankOwner) bankOwner.textContent = owner;
    if (bankNumber) bankNumber.textContent = accNo;
    var bankAmountEl = document.getElementById("bankAmount");
    if (bankAmountEl) bankAmountEl.textContent = formatCurrency(total);

    var urlPrefillProfile = getUrlPrefillProfile();
    var existingActiveOrder = null;
    try {
      var rawActive = localStorage.getItem("filedilam_active_order");
      if (rawActive) {
        var pActive = JSON.parse(rawActive);
        var hasCurrentCoupon = state.appliedCoupons.length > 0;
        var hasPendingUrlCoupon = !!urlAutoCoupon && !hasCurrentCoupon;
        var isSameCustomer = !pActive.customer_email || !urlPrefillProfile || !urlPrefillProfile.email || String(pActive.customer_email).toLowerCase() === String(urlPrefillProfile.email).toLowerCase();
        if (
          !hasPendingUrlCoupon &&
          isSameCustomer &&
          pActive &&
          product &&
          String(pActive.product_id || "") === String(product.id) &&
          Boolean(pActive.has_coupon) === hasCurrentCoupon &&
          pActive.amount === total &&
          (pActive.package_type || "standard") === (state.selectedPackage || "standard") &&
          (Date.now() - (pActive.time || 0) < 600000)
        ) {
          existingActiveOrder = pActive;
        }
      }
    } catch(e) {}

    if (existingActiveOrder) {
      checkoutModal.classList.add("has-active-order");
      setCheckoutCustomerConfirmed(true, {
        name: (quickName && quickName.value.trim()) || existingActiveOrder.customer_name || "",
        phone: (quickPhone && quickPhone.value.trim()) || existingActiveOrder.customer_phone || "",
        email: (quickEmail && quickEmail.value.trim()) || existingActiveOrder.customer_email || ""
      });
      currentActiveOrderId = existingActiveOrder.order_id;
      if (bankTransferNote) bankTransferNote.textContent = existingActiveOrder.transfer_note || existingActiveOrder.order_id;
      renderOrderQr(existingActiveOrder, accNo, owner);
      startQrCountdown(existingActiveOrder.time);
      pollOrderStatus(existingActiveOrder.order_id);
    } else {
      checkoutModal.classList.remove("has-active-order");
      setCheckoutCustomerConfirmed(false);
      currentActiveOrderId = null;
      currentQrImageUrl = "";
      if (bankTransferNote) bankTransferNote.textContent = "Tạo sau khi đặt hàng";
      if (qrBox) {
        qrBox.innerHTML = '<div class="empty-state" style="padding:40px 16px;"><div style="font-weight:600; font-size:0.95rem; color:#475569; margin-bottom:5px;">Mã thanh toán chưa được tạo</div><div style="font-size:0.8rem; color:#64748b;">Bấm Tiếp tục thanh toán để nhận mã đơn DH và mã QR.</div></div>';
      }
      var timerDisplay = document.getElementById("qrTimerDisplay");
      if (timerDisplay) timerDisplay.textContent = "--:--";
    }

    checkoutModal.classList.add("is-open");
    checkoutModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("drawer-open");
    document.body.classList.add("checkout-page-open");
    if (!skipHistory && window.location.hash !== "#thanh-toan") {
      window.history.pushState({ page: "checkout" }, "", "#thanh-toan");
    }
    checkoutModal.scrollTop = 0;
    loadCheckoutCoupons();
    if (urlAutoCoupon && !state.appliedCoupons.some(function(c) { return c.code === urlAutoCoupon; })) {
      applyCheckoutCoupon(urlAutoCoupon, { forceApply: true, silentSwitch: true, fromAutoUrl: true });
    }

    // Luôn hiển thị Form thanh toán 3 trường sạch sẽ, phẳng, chuẩn Fintech
    if (checkoutBackBtn) checkoutBackBtn.style.display = "inline-flex";
    if (checkoutModalTitle) checkoutModalTitle.textContent = "Thông tin thanh toán";

    var tabs = document.querySelector(".checkout-segmented-tabs");
    if (tabs) tabs.style.display = "none";
    var divider = document.querySelector(".checkout-divider");
    if (divider) divider.style.display = "none";
    if (btnGoogleCheckout) btnGoogleCheckout.style.display = "none";
    if (quickPassGroup) quickPassGroup.style.display = "none";

    // Luôn hiển thị form 2 trường: Gmail & SĐT / Zalo
    if (quickNameGroup) quickNameGroup.style.display = "none";
    if (quickEmailGroup) quickEmailGroup.style.display = "flex";

    // Tự động điền dữ liệu từ URL (?name=...&email=...&phone=...) hoặc profile đã lưu
    if (urlPrefillProfile) {
      state.profile = Object.assign({}, state.profile || {}, urlPrefillProfile);
    }
    if (state.profile) {
      if (quickName && state.profile.full_name && (!quickName.value || quickName.value === "Khách hàng")) quickName.value = state.profile.full_name;
      if (quickPhone && state.profile.phone && !quickPhone.value) quickPhone.value = state.profile.phone;
      // Chỉ điền email nếu là email thật của khách (không điền email ảo hệ thống @khachhang.filedilam.vn)
      var savedEmail = state.profile.email || "";
      if (quickEmail && savedEmail && savedEmail.indexOf("@khachhang.filedilam.vn") === -1 && (!quickEmail.value || quickEmail.value.indexOf("@khachhang.filedilam.vn") !== -1)) {
        quickEmail.value = savedEmail;
      }
    }
    if (state.user && state.user.email && quickEmail && !quickEmail.value) {
      var userMail = state.user.email || "";
      if (userMail.indexOf("@khachhang.filedilam.vn") === -1) {
        quickEmail.value = userMail;
      }
    }
    if (existingActiveOrder) {
      setCheckoutCustomerConfirmed(true, {
        name: quickName ? quickName.value.trim() : "",
        phone: quickPhone ? quickPhone.value.trim() : "",
        email: quickEmail ? quickEmail.value.trim() : ""
      });
    }

    if (btnQuickSubmitText) btnQuickSubmitText.textContent = "Tiếp tục thanh toán";
    if (typeof startFlashSaleCountdown === "function") startFlashSaleCountdown();
    if (typeof updateCheckoutMobileStickyBar === "function") updateCheckoutMobileStickyBar();
    if (checkoutAuthStep) checkoutAuthStep.style.display = "grid";
    if (checkoutPaymentStep) checkoutPaymentStep.style.display = "none";
    if (checkoutModal) checkoutModal.scrollTop = 0;
    window.scrollTo(0, 0);
    setTimeout(function() {
      if (checkoutModal) checkoutModal.scrollTop = 0;
      window.scrollTo(0, 0);
    }, 60);
  }

  function closeCheckout(fromHistory) {
    userClosedCheckout = true;
    checkoutModal.classList.remove("is-open");
    checkoutModal.classList.remove("is-customer-confirmed");
    checkoutModal.classList.remove("is-keyboard-open");
    checkoutModal.classList.remove("is-promo-sheet-open");
    checkoutModal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("checkout-page-open");
    if (checkoutBackBtn) checkoutBackBtn.style.display = "none";
    unlockBodyIfNeeded();
    updateFloatingOrderBar();
    if (!fromHistory && window.location.hash === "#thanh-toan") {
      window.history.back();
    }
  }

  function setCheckoutCustomerConfirmed(confirmed, customer) {
    if (!checkoutModal) return;
    checkoutModal.classList.toggle("is-customer-confirmed", !!confirmed);
    if (checkoutBackBtn) {
      checkoutBackBtn.style.display = "inline-flex";
      var backLabel = checkoutBackBtn.querySelector("span");
      var isPlanCheckout = false;
      try {
        isPlanCheckout = Boolean(new URLSearchParams(window.location.search).get("plan"));
      } catch (e) {}
      var label = confirmed
        ? "Quay lại đơn hàng"
        : isPlanCheckout
        ? "Quay lại trang chủ"
        : "Quay lại cửa hàng";
      if (backLabel) backLabel.textContent = label;
      checkoutBackBtn.setAttribute("aria-label", label);
    }
    document.querySelectorAll(".checkout-progress-step").forEach(function(step) {
      var number = Number(step.getAttribute("data-checkout-step"));
      step.classList.toggle("is-current", number === (confirmed ? 2 : 1));
      step.classList.toggle("is-complete", confirmed && number === 1);
    });
    if (!confirmed) return;
    customer = customer || {};
    var cleanPhone = String(customer.phone || "").trim();
    if (checkoutCustomerName) checkoutCustomerName.textContent = customer.name || "Khách hàng";
    if (checkoutCustomerPhone) checkoutCustomerPhone.textContent = cleanPhone || "Không nhập";
    var customerPhoneRow = document.getElementById("checkoutCustomerPhoneRow");
    if (customerPhoneRow) customerPhoneRow.style.display = cleanPhone ? "" : "none";
    if (checkoutCustomerEmail) checkoutCustomerEmail.textContent = customer.email || "Chưa cập nhật";
    var paymentName = document.getElementById("checkoutPaymentCustomerName");
    var paymentPhone = document.getElementById("checkoutPaymentCustomerPhone");
    var paymentPhoneRow = document.getElementById("checkoutPaymentCustomerPhoneRow");
    var paymentEmail = document.getElementById("checkoutPaymentCustomerEmail");
    if (paymentName) paymentName.textContent = customer.name || "Khách hàng";
    if (paymentPhone) paymentPhone.textContent = cleanPhone || "Không nhập";
    if (paymentPhoneRow) paymentPhoneRow.style.display = cleanPhone ? "" : "none";
    if (paymentEmail) paymentEmail.textContent = customer.email || "Chưa cập nhật";
  }

  function mountCheckoutFooter() {
    if (!checkoutFooterMount || checkoutFooterMount.children.length) return;
    var storefrontFooter = document.querySelector("body > .footer");
    if (!storefrontFooter) return;
    var checkoutFooter = storefrontFooter.cloneNode(true);
    checkoutFooter.classList.add("checkout-page-footer");
    checkoutFooterMount.appendChild(checkoutFooter);
  }

  function removeComboCoveredChildrenFromCart(addedProduct) {
    if (!addedProduct || !isComboProduct(addedProduct)) return 0;
    var childIds = {};
    if (Array.isArray(addedProduct.combo_items)) {
      addedProduct.combo_items.forEach(function (c) {
        var cid = typeof c === "string" ? c : (c && (c.product_id || c.productId || c.id));
        if (cid) childIds[cid] = true;
      });
    }
    var resolved = resolveComboItems(addedProduct);
    if (Array.isArray(resolved)) {
      resolved.forEach(function (r) {
        if (r && r.product_id) childIds[r.product_id] = true;
      });
    }
    var beforeLen = state.cart.length;
    state.cart = state.cart.filter(function (entry) {
      return entry && (entry.productId === addedProduct.id || !childIds[entry.productId]);
    });
    return Math.max(0, beforeLen - state.cart.length);
  }

  function addToCart(productId, options) {
    options = options || {};
    var addedProduct = getProductById(productId);
    var existingIdx = state.cart.findIndex(function (entry) {
      return entry.productId === productId;
    });

    if (existingIdx === -1) {
      if (state.cart.length === 0 && typeof setCouponDeselectedInSession === "function") {
        setCouponDeselectedInSession(false);
      }
      state.cart.unshift({ productId: productId, quantity: 1 });
    } else {
      // Prioritize clicked item to the top for direct buy
      var item = state.cart.splice(existingIdx, 1)[0];
      state.cart.unshift(item);
    }

    var dedupedCount = removeComboCoveredChildrenFromCart(addedProduct);

    var actionSource = (options && options.actionSource) || "home";
    var flowType = actionSource === "detail" ? "flow_2" : "flow_1";
    setUserFlow(flowType);
    persistCart();
    window.__allowFloatingConfetti = true;
    if (typeof autoApplyBestCouponIfEligible === "function") {
      autoApplyBestCouponIfEligible();
    }
    renderCart();
    window.__allowFloatingConfetti = false;
    trackCartEvent("add_to_cart", productId, { action_source: actionSource, flow_type: flowType });
    trackTikTokEvent("AddToCart", {
      contents: [{
        content_id: productId,
        content_type: "product",
        content_name: addedProduct ? (addedProduct.name || "") : ""
      }],
      value: addedProduct ? (Number(addedProduct.price) || 0) : 0,
      currency: "VND"
    });

    if (options.openDrawer === true) {
      openCheckout();
    } else if (!options.silentToast) {
      if (existingIdx !== -1) {
        showToast("Sản phẩm đã có trong giỏ hàng.");
        return;
      }
      var sourceEl = options.sourceElement;
      if (!sourceEl && typeof event !== "undefined" && event && event.target) {
        sourceEl = event.target.closest("button") || event.target;
      }
      flyToCart(sourceEl);
      var isPersistentCardToggle = sourceEl && sourceEl.classList && sourceEl.classList.contains("btn-checkout-related-add");
      if (sourceEl && sourceEl.tagName === "BUTTON" && !isPersistentCardToggle && !sourceEl.dataset.addingFlash) {
        sourceEl.dataset.addingFlash = "1";
        var prevHtml = sourceEl.innerHTML;
        sourceEl.classList.add("btn-added-flash");
        sourceEl.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
        window.setTimeout(function () {
          sourceEl.classList.remove("btn-added-flash");
          sourceEl.innerHTML = prevHtml;
          delete sourceEl.dataset.addingFlash;
        }, 1100);
      }
      showToast(dedupedCount > 0 ? ("Đã thêm Combo & tự gộp " + dedupedCount + " file lẻ trùng để tránh tính đúp.") : "Đã thêm vào giỏ hàng.");
    }
  }

  function buyNow(productId) {
    // Thêm sản phẩm vào giỏ hiện tại (nếu chưa có) rồi mở thẳng trang thanh toán
    setUserFlow("flow_3");
    var existingIdx = state.cart.findIndex(function (entry) {
      return entry.productId === productId;
    });
    if (existingIdx === -1) {
      if (state.cart.length === 0 && typeof setCouponDeselectedInSession === "function") {
        setCouponDeselectedInSession(false);
      }
      state.cart.unshift({ productId: productId, quantity: 1 });
    } else {
      var item = state.cart.splice(existingIdx, 1)[0];
      state.cart.unshift(item);
    }
    removeComboCoveredChildrenFromCart(getProductById(productId));
    persistCart();
    renderCart();
    if (typeof autoApplyBestCouponIfEligible === "function") {
      autoApplyBestCouponIfEligible();
    }
    trackCartEvent("buy_now", productId, { action_source: "detail", flow_type: "flow_3" });
    openCheckout();
  }

  function getVisibleCartTarget() {
    var lbEl = document.getElementById("detailImageLightbox");
    var lbCartBtn = document.getElementById("lbMobileCart");
    if (lbEl && lbEl.classList.contains("is-open") && lbCartBtn && lbCartBtn.getBoundingClientRect().width > 0) {
      return lbCartBtn;
    }
    var detailModalEl = document.getElementById("detailModal");
    var isDetailOpen = detailModalEl && detailModalEl.classList.contains("is-open");
    if (isDetailOpen) {
      var detailMobileCart = document.getElementById("detailMobileCartBtn");
      if (detailMobileCart && detailMobileCart.getBoundingClientRect().width > 0) {
        return detailMobileCart;
      }
      var detailCartBtn = document.getElementById("openCartFromDetail");
      if (detailCartBtn && detailCartBtn.getBoundingClientRect().width > 0) {
        return detailCartBtn;
      }
    }
    if (openCartButton && openCartButton.getBoundingClientRect().width > 0) {
      return openCartButton;
    }
    if (cartFab && cartFab.getBoundingClientRect().width > 0) {
      return cartFab;
    }
    return openCartButton || document.getElementById("openCartFromDetail") || cartFab;
  }

  function triggerCartAnimation(targetEl) {
    var resolvedTarget = targetEl || getVisibleCartTarget();
    var buttons = [resolvedTarget].filter(Boolean);
    var badges = [
      document.getElementById("cartCount"),
      document.getElementById("cartFabCount"),
      document.getElementById("cartCountDetail"),
      document.getElementById("detailMobileCartBadge"),
      document.getElementById("lbMobileCartBadge")
    ].filter(Boolean);

    buttons.forEach(function (btn) {
      btn.classList.remove("cart-pop-wiggle");
      btn.classList.remove("cart-pulse");
      btn.classList.remove("cart-impact-glow");
      void btn.offsetWidth;
      btn.classList.add("cart-pop-wiggle");
      btn.classList.add("cart-pulse");
      btn.classList.add("cart-impact-glow");
      window.setTimeout(function () {
        btn.classList.remove("cart-pop-wiggle");
        btn.classList.remove("cart-pulse");
        btn.classList.remove("cart-impact-glow");
      }, 650);
    });

    var floatingBarEl = document.getElementById("floatingCartBar");
    if (floatingBarEl) {
      floatingBarEl.classList.remove("is-pulsing");
    }

    var anchorBtn = resolvedTarget;
    if (anchorBtn && anchorBtn.getBoundingClientRect) {
      var rect = anchorBtn.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        var plusOne = document.createElement("div");
        plusOne.className = "cart-plus-one";
        plusOne.textContent = "+1";
        plusOne.style.zIndex = "2000001";
        plusOne.style.left = (rect.left + rect.width / 2) + "px";
        plusOne.style.top = Math.max(8, rect.top - 4) + "px";
        document.body.appendChild(plusOne);
        window.setTimeout(function () {
          if (plusOne.parentNode) plusOne.parentNode.removeChild(plusOne);
        }, 780);
      }
    }

    badges.forEach(function (badge) {
      badge.classList.remove("badge-bounce");
      void badge.offsetWidth;
      badge.classList.add("badge-bounce");
      window.setTimeout(function () {
        badge.classList.remove("badge-bounce");
      }, 480);
    });
  }

  function flyToCart(sourceEl, targetEl) {
    if (!targetEl) {
      targetEl = getVisibleCartTarget();
    }

    if (!sourceEl || !sourceEl.getBoundingClientRect || !targetEl || !targetEl.getBoundingClientRect) {
      triggerCartAnimation(targetEl);
      return;
    }

    var srcRect = sourceEl.getBoundingClientRect();
    var dstRect = targetEl.getBoundingClientRect();
    if (srcRect.width === 0 || srcRect.height === 0 || dstRect.width === 0) {
      triggerCartAnimation(targetEl);
      return;
    }

    var startX = srcRect.left + srcRect.width / 2;
    var startY = srcRect.top + srcRect.height / 2;
    var endX = dstRect.left + dstRect.width / 2;
    var endY = dstRect.top + dstRect.height / 2;

    var flyer = document.createElement("div");
    flyer.className = "cart-flyer";
    flyer.style.zIndex = "2000000";
    var imgEl = sourceEl.querySelector ? (sourceEl.querySelector("img") || (sourceEl.closest && sourceEl.closest(".product-card") ? sourceEl.closest(".product-card").querySelector("img") : null)) : null;
    if (!imgEl && sourceEl.closest && sourceEl.closest("#detailImageLightbox")) {
      imgEl = document.querySelector("#detailImageLightbox .lb-mobile-product-card img") || document.getElementById("lbDesktopMainImg");
    }
    if (!imgEl && sourceEl.closest && sourceEl.closest("#detailModal, #detailBody, #productDetailPage")) {
      imgEl = document.getElementById("detailMainFeaturedImage") || document.getElementById("detailMainImg");
    }
    if (imgEl && imgEl.src) {
      var imgClone = document.createElement("img");
      imgClone.src = imgEl.src;
      flyer.appendChild(imgClone);
    } else {
      flyer.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>';
    }

    flyer.style.left = (startX - 26) + "px";
    flyer.style.top = (startY - 26) + "px";
    document.body.appendChild(flyer);

    if (!flyer.animate) {
      flyer.remove();
      triggerCartAnimation(targetEl);
      return;
    }

    var deltaX = endX - startX;
    var deltaY = endY - startY;
    var midX = deltaX * 0.55;
    var midY = Math.min(deltaY * 0.4, 0) - Math.max(70, Math.abs(deltaX) * 0.2);

    var keyframes = [
      { transform: "translate3d(0, 0, 0) scale(1) rotate(0deg)", opacity: 1 },
      { transform: "translate3d(" + midX + "px, " + midY + "px, 0) scale(0.9) rotate(-10deg)", opacity: 0.95, offset: 0.45 },
      { transform: "translate3d(" + deltaX + "px, " + deltaY + "px, 0) scale(0.22) rotate(4deg)", opacity: 0.4 }
    ];

    var anim = flyer.animate(keyframes, {
      duration: 520,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "forwards"
    });

    anim.onfinish = function () {
      flyer.remove();
      triggerCartAnimation(targetEl);
    };
  }

  function pulseCart() {
    triggerCartAnimation();
  }

  function removeFromCart(productId) {
    state.cart = state.cart.filter(function (entry) {
      return entry.productId !== productId;
    });
    if (!state.cart.length) {
      state.appliedCoupons = [];
      state.appliedCoupon = null;
      state.discountAmount = 0;
    }
    persistCart();
    if (state.cart.length && typeof autoApplyBestCouponIfEligible === "function") {
      autoApplyBestCouponIfEligible();
    }
    invalidateActiveOrderOnCartOrCouponChange("Đã cập nhật lại đơn hàng!");
    renderCart();
    if (!state.cart.length && checkoutModal && checkoutModal.classList.contains("is-open")) {
      closeCheckout();
      showToast("Đã bỏ hết file khỏi giỏ hàng.");
      return;
    }
    showToast("Đã bỏ file khỏi giỏ.");
  }

  function updateCartQuantity(productId, change) {
    var entry = state.cart.find(function (item) {
      return item.productId === productId;
    });
    if (!entry) return;
    entry.quantity = Math.max(0, Math.min(99, Number(entry.quantity || 0) + change));
    if (entry.quantity === 0) {
      state.cart = state.cart.filter(function (item) {
        return item.productId !== productId;
      });
    }
    persistCart();
    renderCart();
  }

  function copyTextToClipboard(text, btnElement, successMsg) {
    if (!text) return;
    function markSuccess() {
      showToast(successMsg || "Đã sao chép: " + text);
      if (btnElement) {
        var originalText = btnElement.textContent;
        btnElement.textContent = "✓ Đã chép";
        btnElement.classList.add("copied");
        setTimeout(function () {
          btnElement.textContent = originalText;
          btnElement.classList.remove("copied");
        }, 1500);
      }
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(markSuccess).catch(function () {
        fallbackCopyText(text, markSuccess);
      });
    } else {
      fallbackCopyText(text, markSuccess);
    }
  }

  function fallbackCopyText(text, callback) {
    var textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    textArea.style.top = "0";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand("copy");
      if (callback) callback();
    } catch (e) {
      showToast("Vui lòng sao chép thủ công.");
    }
    document.body.removeChild(textArea);
  }

  function copyTransferNote() {
    copyTextToClipboard(bankTransferNote.textContent.trim(), copyTransferNoteBtn, "Đã sao chép nội dung chuyển khoản.");
  }


  // --- REAL-TIME LANDING COUPON TICKET SYNC ---
  var currentFeaturedCoupon = null;

  
  // --- REAL-TIME HERO COUPONS SYNC ---
  function renderHeroCoupons(activeCoupons) {
    var container = document.getElementById("heroCouponsList");
    var wrapper = document.getElementById("heroCouponsContainer");
    if (!container) return;

    if (!activeCoupons || !activeCoupons.length) {
      if (wrapper) wrapper.style.display = "none";
      container.innerHTML = "";
      return;
    }

    if (wrapper) wrapper.style.display = "";

    container.innerHTML = activeCoupons.map(function(c) {
      var code = String(c.code || c.id || "").toUpperCase();
      var desc = c.description || getCouponConditionText(c);
      // Clean dates or redundant parentheses for minimalist display if any
      var cleanDesc = desc.replace(/\s*\(từ.*?\)/gi, '').replace(/\s*\(hạn chót.*?\)/gi, '').replace(/\s*\(áp dụng.*?\)/gi, '');
      return (
        '<div class="hero-coupon-tag" data-code="' + escapeHtml(code) + '" title="Bấm để sao chép mã">' +
          '<span class="hero-coupon-prefix">Quà làm quen:</span>' +
          '<span class="hero-coupon-code">' + escapeHtml(code) + '</span>' +
          '<span class="hero-coupon-sep">•</span>' +
          '<span class="hero-coupon-detail">' + escapeHtml(cleanDesc) + '</span>' +
          '<span class="hero-coupon-copy-btn">' +
            '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>' +
            '<span>Sao chép</span>' +
          '</span>' +
        '</div>'
      );
    }).join("");

    // Click to copy with feedback
    Array.prototype.forEach.call(container.querySelectorAll(".hero-coupon-tag"), function(tag) {
      tag.addEventListener("click", function() {
        var code = tag.getAttribute("data-code");
        if (code) {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(code).then(function() {
              showToast("Đã sao chép mã: " + code);
            }).catch(function() {
              showToast("Mã: " + code);
            });
          } else {
            showToast("Mã: " + code);
          }
        }
      });
    });
  }

  async function syncHeroCoupons() {
    var container = document.getElementById("heroCouponsList");
    if (!container) return;

    try {
      if (!db || !db.collection) return;
      var snapshot = await db.collection("coupons").where("is_active", "==", true).get();
      if (snapshot.empty) {
        renderHeroCoupons([]);
        return;
      }

      var activeCoupons = [];
      var today = getLocalDateKey();

      snapshot.forEach(function(doc) {
        var c = doc.data() || {};
        c.id = doc.id;
        c.code = String(c.code || doc.id).toUpperCase();
        if (c.start_date && today < c.start_date) return;
        if (c.end_date && today > c.end_date) return;
        activeCoupons.push(c);
      });

      // Only display public welcome coupons in the hero (exclude private retention vouchers and non-public coupons)
      var heroCoupons = activeCoupons.filter(function(c) {
        if (c.is_public === false || c.is_private === true) return false;
        var code = String(c.code || c.id || "").toUpperCase();
        return code !== "GIUCHANG10" && code !== "GIUCHAN" && code !== "TRIAN20";
      });

      renderHeroCoupons(heroCoupons);
    } catch (err) {
      console.warn("Could not sync hero coupons:", err);
    }
  }

  async function syncLandingCouponTicket() {
    var ticketSec = document.getElementById('landingCouponSection');
    if (!ticketSec) return;

    try {
      if (!db || !db.collection) return;

      var snapshot = await db.collection('coupons').get();
      if (snapshot.empty) return;

      var activeCoupons = [];
      var nowYMD = getLocalDateKey();

      snapshot.forEach(function(doc) {
        var c = doc.data();
        c.id = doc.id;
        if (c.is_active !== false && !advancedCoupon(c) && (!c.start_date || nowYMD >= c.start_date)) {
          if (c.end_date && nowYMD > c.end_date) return;
          activeCoupons.push(c);
        }
      });

      if (!activeCoupons.length) {
        currentFeaturedCoupon = null;
        ticketSec.style.display = 'none';
        return;
      }

      var featured = activeCoupons.find(function(c) { return c.code === 'FILEDILAM'; }) || activeCoupons[0];
      currentFeaturedCoupon = featured;
      ticketSec.style.display = 'block';

      // 1. Cập nhật Tiêu đề và Mô tả bên trái
      var titleEl = document.getElementById('landingCouponTitle');
      var dateEl = document.getElementById('landingCouponDate');
      var codeEl = document.getElementById('landingCouponCode');
      var hintEl = document.getElementById('landingCouponHint');

      var isPercent = featured.type === 'percent';
      var valText = isPercent ? (featured.value + '%') : formatCurrency(featured.value);
      var minOrder = Number(featured.min_order || 0);

      if (titleEl) {
        if (minOrder > 0) {
          titleEl.textContent = 'Giảm ' + valText + ' cho đơn từ ' + formatCurrency(minOrder);
        } else {
          titleEl.textContent = 'Giảm ' + valText + ' cho mọi đơn hàng';
        }
      }

      if (dateEl) {
        function fmtDate(d) {
          if (!d) return '';
          var parts = d.split('-');
          return parts.length === 3 ? (parts[2] + '/' + parts[1] + '/' + parts[0]) : d;
        }

        var sDate = featured.start_date ? fmtDate(featured.start_date) : '';
        var eDate = featured.end_date ? fmtDate(featured.end_date) : '';

        if (sDate && eDate) {
          dateEl.textContent = 'Áp dụng từ ' + sDate + ' đến ' + eDate;
        } else if (eDate) {
          dateEl.textContent = 'Hạn dùng đến ' + eDate;
        } else if (sDate) {
          dateEl.textContent = 'Bắt đầu từ ngày ' + sDate;
        } else if (featured.expires_at && featured.expires_at !== 'Vĩnh viễn') {
          dateEl.textContent = 'Thời gian áp dụng: ' + featured.expires_at;
        } else {
          dateEl.textContent = 'Tự động áp dụng cho đơn hôm nay';
        }
      }

      if (codeEl) {
        codeEl.textContent = featured.code;
      }

      if (hintEl) {
        hintEl.textContent = 'Mã sẽ tự động trừ thẳng vào tổng tiền khi mở thanh toán.';
      }

      // 2. Cập nhật Card Thanh toán bên phải (Đơn hàng của bạn)
      var itemsContainer = document.getElementById('ticketItemsContainer');
      var headerBadge = document.getElementById('ticketCardHeaderBadge');
      var demoDiscountLabel = document.getElementById('demoDiscountLabel');
      var demoDiscountVal = document.getElementById('demoDiscountVal');
      var demoSubtotal = document.getElementById('demoSubtotal');
      var demoTotalVal = document.getElementById('demoTotalVal');
      var btnActionText = document.getElementById('btnTicketActionText');

      var itemsToShow = [];
      var isRealCart = (state.cart && state.cart.length > 0);

      if (isRealCart) {
        if (headerBadge) headerBadge.textContent = 'Đơn hàng của bạn (' + state.cart.length + ' file)';
        state.cart.forEach(function(entry) {
          var p = getProductById(entry.productId);
          if (p) {
            itemsToShow.push({ name: p.name, price: p.price || 0 });
          }
        });
      } else {
        if (headerBadge) headerBadge.textContent = 'Đơn hàng mẫu (Khuyên dùng)';
        if (data && data.products && data.products.length >= 2) {
          var sorted = data.products.slice().sort(function(a, b) { return (b.price || 0) - (a.price || 0); });
          itemsToShow.push({ name: sorted[0].name, price: sorted[0].price || 0 });
          itemsToShow.push({ name: sorted[1].name, price: sorted[1].price || 0 });
        } else {
          itemsToShow.push({ name: 'Quản lý bán hàng', price: 599000 });
          itemsToShow.push({ name: 'Quản lý kho', price: 95000 });
        }
      }

      var subtotal = itemsToShow.reduce(function(sum, it) { return sum + it.price; }, 0);
      if (minOrder > 0 && subtotal < minOrder && !isRealCart) {
        itemsToShow[0].price = Math.round(minOrder * 0.65);
        itemsToShow[1].price = Math.round(minOrder * 0.45);
        subtotal = itemsToShow[0].price + itemsToShow[1].price;
      }

      if (itemsContainer) {
        itemsContainer.innerHTML = itemsToShow.map(function(item) {
          return '<div class="summary-row" style="font-size: 0.84rem; margin-bottom: 4px;">' +
                   '<span style="color: #334155; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 220px;">' + escapeHtml(item.name) + '</span>' +
                   '<span style="font-weight: 600; color: #0f172a;">' + formatCurrency(item.price) + '</span>' +
                 '</div>';
        }).join('');
      }

      // Kiểm tra điều kiện đơn tối thiểu (min_order)
      var isEligible = (minOrder <= 0 || subtotal >= minOrder);
      var isCouponApplied = state.appliedCoupons.some(function(coupon) { return coupon.code === featured.code; }) && isEligible;

      var discountRow = document.getElementById('demoDiscountRow');
      var watermark = document.getElementById('ticketCardWatermark');

      var discount = 0;
      if (isCouponApplied) {
        if (isPercent) {
          discount = Math.round((subtotal * Number(featured.value)) / 100);
        } else {
          discount = Number(featured.value);
        }
        var maxDisc = Number(featured.max_discount || 0);
        if (maxDisc > 0 && discount > maxDisc) discount = maxDisc;
      }

      var finalAmount = Math.max(0, subtotal - discount);

      if (discountRow) {
        discountRow.style.display = (isCouponApplied && discount > 0) ? 'flex' : 'none';
      }
      if (watermark) {
        if (isCouponApplied) {
          watermark.textContent = 'Đã áp mã -' + valText;
          watermark.style.color = 'var(--mint-primary)';
          watermark.style.background = '#ecfdf5';
          watermark.style.display = 'inline-block';
        } else {
          watermark.style.display = 'none';
        }
      }

      var labelText = 'Mã ' + featured.code + (isPercent ? ' (-' + featured.value + '%)' : '');
      if (demoDiscountLabel) demoDiscountLabel.textContent = labelText;
      if (demoDiscountVal) demoDiscountVal.textContent = '-' + formatCurrency(discount);
      if (demoSubtotal) demoSubtotal.textContent = formatCurrency(subtotal);
      if (demoTotalVal) demoTotalVal.textContent = formatCurrency(finalAmount);

      var alertSub = document.getElementById('landingCouponAlertSub');

      if (isRealCart && !isEligible) {
        var thiếuTiền = minOrder - subtotal;
        if (alertSub) {
          alertSub.textContent = 'Thêm ' + formatCurrency(thiếuTiền) + ' nữa để kích hoạt giảm ' + valText + ' toàn giỏ';
          alertSub.style.display = 'block';
        }
      } else {
        if (alertSub) alertSub.style.display = 'none';
      }

      if (btnActionText) {
        if (isRealCart && !isEligible) {
          btnActionText.textContent = 'Tiếp tục thanh toán • ' + formatCurrency(subtotal) + ' ↗';
        } else if (isCouponApplied) {
          btnActionText.textContent = 'Tiến hành thanh toán ngay ↗';
        } else {
          btnActionText.textContent = isRealCart ? 'Áp dụng mã & Thanh toán ↗' : 'Chọn combo mẫu & Sử dụng mã ↗';
        }
      }

    } catch (e) {
      console.warn('Lỗi đồng bộ coupon ticket card:', e);
    }
  }

  // Bấm "Sử dụng mã" hoặc "Thanh toán ngay": Tự áp mã và mở ngăn giỏ hàng/thanh toán ngay
  window.handleTicketApplyAndCheckout = function(btnEl) {
    var code = (currentFeaturedCoupon && currentFeaturedCoupon.code) || 'FILEDILAM';

    // 1. Nếu giỏ hàng đang trống, tự động thêm combo mẫu vào giỏ hàng
    if (!state.cart || !state.cart.length) {
      if (data && data.products && data.products.length >= 2) {
        var sorted = data.products.slice().sort(function(a, b) { return (b.price || 0) - (a.price || 0); });
        state.cart = [
          { productId: sorted[0].id, quantity: 1 },
          { productId: sorted[1].id, quantity: 1 }
        ];
      } else if (data && data.products && data.products.length === 1) {
        state.cart = [{ productId: data.products[0].id, quantity: 1 }];
      }
      saveCart();
      renderCart();
    }

    // 2. Kiểm tra điều kiện đơn tối thiểu trước khi áp mã
    var curSubtotal = getCartSubtotal();
    var curMinOrder = Number((currentFeaturedCoupon && currentFeaturedCoupon.min_order) || 0);

    if (curMinOrder > 0 && curSubtotal < curMinOrder) {
      state.appliedCoupon = null;
      state.appliedCoupons = [];
      state.discountAmount = 0;
      var thiếu = curMinOrder - curSubtotal;
      var cValText = (currentFeaturedCoupon.type === 'percent' ? (currentFeaturedCoupon.value + '%') : formatCurrency(currentFeaturedCoupon.value));
      var warnMsg = "Thêm " + formatCurrency(thiếu) + " nữa để kích hoạt mã giảm " + cValText + " toàn giỏ.";
      
      var alertSub = document.getElementById('landingCouponAlertSub');
      if (alertSub) {
        alertSub.textContent = 'Thêm ' + formatCurrency(thiếu) + ' nữa để kích hoạt giảm ' + cValText + ' toàn giỏ';
        alertSub.style.display = 'block';
      }

      showToast(warnMsg);
      syncLandingCouponTicket();
      // Nếu khách bấm nút thanh toán, vẫn mở thẳng màn thanh toán số tiền hiện tại cho khách!
      openCheckout();
      return;
    }

    if (currentFeaturedCoupon) {
      state.appliedCoupon = currentFeaturedCoupon;
      state.appliedCoupons = [currentFeaturedCoupon];
    }

    // 3. Điền mã vào input
    clearUrlAutoCoupon();
    try {
      sessionStorage.setItem('filedilam_auto_coupon', code);
    } catch(e) {}

    // Cập nhật lại card để hiển thị dòng giảm giá vừa được kích hoạt
    syncLandingCouponTicket();

    // 4. Mở thẳng trang thông tin thanh toán
    openCheckout();

    // 5. Kích hoạt áp mã
    setTimeout(function() {
      applyCheckoutCoupon();
    }, 150);

    showToast('Đã áp dụng mã ' + code + '!');
  };

  window.copyVoucherCode = function(btnEl) {
    handleTicketApplyAndCheckout(btnEl);
  };


  var qrFeedbackTimer = null;

  function onQrDownloaded() {
    if (saveQrBtn) {
      saveQrBtn.disabled = false;
      saveQrBtn.classList.remove("is-downloading");
      saveQrBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg><span>Đã tải ảnh</span>';
      saveQrBtn.classList.add("btn-saved-qr");
    }
    if (qrFeedbackTimer) clearTimeout(qrFeedbackTimer);
    qrFeedbackTimer = setTimeout(resetQrActions, 2400);
  }

  function resetQrActions() {
    if (qrFeedbackTimer) clearTimeout(qrFeedbackTimer);
    qrFeedbackTimer = null;
    if (saveQrBtn) {
      saveQrBtn.disabled = false;
      saveQrBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg><span>Tải ảnh QR</span>';
      saveQrBtn.classList.remove("btn-saved-qr", "is-downloading");
    }
  }

  function makeLocalVietQr(order, account, owner) {
    function field(tag, value) {
      value = String(value);
      return tag + String(value.length).padStart(2, "0") + value;
    }
    var recipient = field("00", "970423") + field("01", account);
    var provider = field("00", "A000000727") + field("01", recipient) + field("02", "QRIBFTTA");
    var payload = "000201010212" + field("38", provider) + "5303704" + field("54", order.amount) +
      "5802VN" + field("62", field("08", order.transfer_note || order.order_id)) + "6304";
    var crc = 0xffff;
    for (var i = 0; i < payload.length; i++) {
      crc ^= payload.charCodeAt(i) << 8;
      for (var bit = 0; bit < 8; bit++) {
        crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff;
      }
    }
    var qr = qrcode(0, "M");
    qr.addData(payload + crc.toString(16).toUpperCase().padStart(4, "0"));
    qr.make();
    var modules = qr.getModuleCount();

    // Canvas 800x800 - Crisp high-res square QR with generous quiet zone
    var canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 800;
    var ctx = canvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    var padding = 40;
    var available = canvas.width - padding * 2;
    var scale = Math.floor(available / modules);
    var offset = Math.round((canvas.width - modules * scale) / 2);

    ctx.fillStyle = "#0f172a";
    for (var row = 0; row < modules; row++) {
      for (var col = 0; col < modules; col++) {
        if (qr.isDark(row, col)) {
          ctx.fillRect(offset + col * scale, offset + row * scale, scale, scale);
        }
      }
    }
    return canvas;
  }

  var qrRenderToken = 0;
  var qrTemplateImg = new Image();
  qrTemplateImg.src = "./assets/vietqr-tpb-compact2.png";

  function renderOrderQr(order, account, owner) {
    currentQrImageUrl = "";
    if (!qrBox) return;
    var renderToken = ++qrRenderToken;

    // Cập nhật thông tin ngân hàng hiển thị bên dưới QR
    var qrOwnerEl = document.getElementById("qrOwnerDisplay");
    var qrAccEl = document.getElementById("qrAccDisplay");
    var qrAmountEl = document.getElementById("qrAmountDisplay");
    var qrNoteEl = document.getElementById("qrTransferNoteDisplay");
    if (qrOwnerEl) qrOwnerEl.textContent = owner || "HUYNH KIEN CAM";
    if (qrAccEl) qrAccEl.textContent = account || "59215112002";
    if (qrAmountEl) qrAmountEl.textContent = formatCurrency(order.amount || 0);
    if (qrNoteEl) qrNoteEl.textContent = order.transfer_note || order.order_id || "";

    var qrCanvas = makeLocalVietQr(order, account, owner);

    function drawBrandedQr(tpl) {
      if (renderToken !== qrRenderToken) return;
      var canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1400;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(tpl, 0, 0, 540, 550, 0, 0, 1080, 1100);
      ctx.drawImage(qrCanvas, 168, 176, 744, 744);

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(540, 548, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e11d30";
      ctx.lineWidth = 13;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(518, 531);
      ctx.lineTo(540, 565);
      ctx.lineTo(562, 531);
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "#17447e";
      ctx.font = "29px Arial, sans-serif";
      ctx.fillText("Số tiền: " + Number(order.amount || 0).toLocaleString("vi-VN") + " VND", 540, 1150);
      ctx.fillText("Nội dung CK: " + (order.transfer_note || order.order_id || ""), 540, 1198, 950);
      ctx.fillText("Tên chủ TK: " + (owner || "HUYNH KIEN CAM"), 540, 1246, 950);
      ctx.fillText("Số TK: " + (account || "59215112002"), 540, 1294);
      ctx.fillText("Ngân hàng TMCP Tiên Phong", 540, 1342);
      currentQrImageUrl = canvas.toDataURL("image/png");

      var img = new Image();
      img.className = "checkout-vietqr-image";
      img.alt = "VietQR thanh toán đơn hàng " + order.order_id;
      img.src = currentQrImageUrl;
      qrBox.replaceChildren(img);
      var qrBtnsOnload = document.getElementById("qrActionButtons");
      if (qrBtnsOnload) qrBtnsOnload.style.display = "flex";
    }

    if (qrTemplateImg.complete && qrTemplateImg.naturalWidth > 0) {
      drawBrandedQr(qrTemplateImg);
      return;
    }

    var template = new Image();
    template.onload = function () { drawBrandedQr(template); };
    template.onerror = function () {
      if (renderToken !== qrRenderToken) return;
      currentQrImageUrl = qrCanvas.toDataURL("image/png");
      var img = new Image();
      img.className = "checkout-vietqr-image";
      img.alt = "VietQR thanh toán đơn hàng " + order.order_id;
      img.src = currentQrImageUrl;
      qrBox.replaceChildren(img);
      var qrBtnsOnerr = document.getElementById("qrActionButtons");
      if (qrBtnsOnerr) qrBtnsOnerr.style.display = "flex";
    };
    template.src = "./assets/vietqr-tpb-compact2.png";
  }

  function saveQrImage() {
    if (!currentQrImageUrl) {
      showToast("Chưa có mã QR để tải.");
      return;
    }

    var filename = "ma-qr-filedilam.png";

    function dataUrlToBlob(dataUrl) {
      try {
        var arr = dataUrl.split(',');
        var mime = (arr[0].match(/:(.*?);/) || [])[1] || 'image/png';
        var bstr = atob(arr[1]);
        var n = bstr.length;
        var u8arr = new Uint8Array(n);
        while (n--) {
          u8arr[n] = bstr.charCodeAt(n);
        }
        return new Blob([u8arr], { type: mime });
      } catch (e) {
        return null;
      }
    }

    var blob = dataUrlToBlob(currentQrImageUrl);

    // 1. Dành cho Di động (iOS / iPadOS / Android): Dùng Web Share API để kích hoạt nút "Lưu hình ảnh" (Save to Photos)
    var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
    if (isMobile && blob && navigator.canShare && typeof File !== "undefined") {
      try {
        var file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          if (saveQrBtn) {
            saveQrBtn.disabled = true;
          }
          navigator.share({
            files: [file],
            title: "Mã VietQR thanh toán",
            text: "Quét mã VietQR để thanh toán đơn hàng File Đi Làm"
          })
          .then(function () {
            onQrDownloaded();
            showToast("Đã lưu mã QR thành công!");
          })
          .catch(function (err) {
            if (saveQrBtn) saveQrBtn.disabled = false;
            if (err && (err.name === "AbortError" || (err.message && err.message.indexOf("abort") !== -1))) {
              resetQrActions();
            } else {
              triggerDirectDownload(blob, filename);
            }
          });
          return;
        }
      } catch (e) {
        console.warn("Share API error:", e);
      }
    }

    // 2. Dành cho Máy tính (Desktop) hoặc trình duyệt không hỗ trợ Share
    triggerDirectDownload(blob, filename);
  }

  function triggerDirectDownload(blob, filename) {
    if (blob) {
      try {
        var blobUrl = window.URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.style.display = "none";
        a.href = blobUrl;
        a.download = filename || "ma-qr-filedilam.png";
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
          if (a.parentNode) a.parentNode.removeChild(a);
          window.URL.revokeObjectURL(blobUrl);
        }, 1500);
        onQrDownloaded();
        showToast("Đã tải mã QR về máy.");
        return;
      } catch (err) {
        console.warn("Blob download error:", err);
      }
    }

    try {
      var a2 = document.createElement("a");
      a2.href = currentQrImageUrl;
      a2.download = filename || "ma-qr-filedilam.png";
      document.body.appendChild(a2);
      a2.click();
      setTimeout(function () {
        if (a2.parentNode) a2.parentNode.removeChild(a2);
      }, 500);
      onQrDownloaded();
      showToast("Đã lưu ảnh mã QR.");
    } catch (e) {
      showToast("Nhấn giữ trực tiếp vào ảnh QR ở trên để Lưu vào Ảnh.");
    }
  }

  function directDownload(blob, filename) {
    var blobUrl = window.URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.style.display = "none";
    a.href = blobUrl;
    a.download = filename || "ma-qr-filedilam.png";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    }, 1500);
    onQrDownloaded();
  }

  function downloadViaImgElement(filename) {
    try {
      var img = qrBox ? qrBox.querySelector("img") : null;
      if (img && img.complete && img.naturalWidth > 0) {
        var canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        var ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(function (blob) {
          if (blob) {
            downloadBlobDirectly(blob, filename);
          } else {
            fallbackDownloadUrl(currentQrImageUrl);
          }
        }, "image/png");
        return;
      }
    } catch (e) {}
    fallbackDownloadUrl(currentQrImageUrl);
  }

  function fallbackDownloadUrl(url) {
    var a = document.createElement("a");
    a.style.display = "none";
    a.href = url;
    a.download = "ma-qr-filedilam.png";
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 1000);
    onQrDownloaded();
  }

  var BANK_SEARCH_ALIASES = {
    "vcb": "vietcombank vietcom ngoại thương ngoai thuong bftvvnvx",
    "mb": "mbbank mb bank quân đội quan doi mscbvnvx",
    "tcb": "techcombank techcom kỹ thương ky thuong vtcbvnvx",
    "tpb": "tpbank tp tiên phong tien phong tpbvvnvx",
    "vpb": "vpbank vp việt nam thịnh vượng viet nam thinh vuong vpbkvnvx",
    "acb": "acb á châu a chau ascbvnvx",
    "bidv": "bidv đầu tư phát triển dau tu phat trien bidvvnvx",
    "icb": "vietinbank vietin công thương cong thuong icbvvnvx ctg",
    "vba": "agribank agri nông nghiệp nong nghiep vbaavnvx",
    "stb": "sacombank sacom sài gòn thương tín sai gon thuong tin sgttvnvx",
    "vib-2": "vib quốc tế quoc te vnibvnvx myvib",
    "vib": "vib quốc tế quoc te vnibvnvx myvib",
    "momo": "momo ví momo vi momo trực tuyến truc tuyen",
    "zalopay": "zalopay ví zalopay vi zalopay zalo vng",
    "hdb": "hdbank hdb phát triển tphcm phat trien hdbcvnvx",
    "shb": "shb sài gòn hà nội sai gon ha noi shbavnvx",
    "msb": "msb hàng hải hang hai mcobvnvx",
    "ocb": "ocb phương đông phuong dong orcovnvx",
    "seab": "seabank seab đông nam á dong nam a seavvnvx",
    "lpb": "lpbank lpb lộc phát loc phat bưu điện liên việt buu dien lien viet lvbkvnvx",
    "viettelmoney": "viettelmoney viettel money vtpay vtlmoney viettel pay viễn thông quân đội",
    "cake": "cake cake by vpbank ngân hàng số ngan hang so",
    "shbvn": "shinhan shinhanbank shinhan bank shbkvnvx hàn quốc",
    "eib": "eximbank exim xuất nhập khẩu xuat nhap khau ebvivnvx",
    "nab": "nam a namabank nam á namavnvx",
    "abb": "abbank ab an bình an binh abbkvnvx",
    "timo": "timo bvbank bản việt ban viet vietcapitalbank vccb vcbcvnvx",
    "vab": "vietabank việt á viet a vnacvnvx",
    "klb": "kienlongbank kiên long kien long klbkvnvx",
    "bvb": "baoviet baovietbank bảo việt bao viet bvbvvnvx",
    "scb": "scb sài gòn sai gon saclvnvx",
    "ncb": "ncb quốc dân quoc dan nvbavnvx",
    "vietbank": "vietbank thương tín thuong tin vnttvnvx",
    "uob": "uob united overseas unitedoverseas",
    "cimb": "cimb",
    "wvn": "woori wooribank woori bank",
    "pbvn": "public publicbank public bank",
    "coopbank": "coopbank coop hợp tác xã hop tac xa",
    "vrb": "vrb việt nga viet nga",
    "ivb": "indovina indovinabank",
    "hsbc": "hsbc",
    "scvn": "standard chartered standardchartered",
    "citibank": "citibank citi",
    "kbank": "kbank kasikorn kasikornbank",
    "dbs": "dbs dbsbank",
    "hlbvn": "hong leong hongleong",
    "pgb": "pgbank pg thịnh vượng phát triển thinh vuong phat trien",
    "ubank": "ubank ubank by vpbank",
    "ojb": "oceanbank đại dương dai duong",
    "vnptmoney": "vnpt vnptmoney vnpt money",
    "sgicb": "saigonbank sài gòn công thương sai gon cong thuong"
  };

  function removeVietnameseTones(str) {
    if (!str) return "";
    return String(str)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase();
  }

  function openBankPickerModal() {
    if (!bankPickerModal) return;
    if (bankSearchInput) {
      bankSearchInput.value = "";
      filterBankItems("");
    }
    // Gán title tooltip cho từng card ngân hàng để rê chuột vẫn biết rõ tên
    document.querySelectorAll(".bank-item").forEach(function (el) {
      var name = el.getAttribute("data-name");
      if (name) {
        if (!el.getAttribute("title")) el.setAttribute("title", name);
        if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", name);
      }
    });
    bankPickerModal.classList.add("is-open");
    bankPickerModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("drawer-open");
    if (bankSearchInput) {
      setTimeout(function () {
        bankSearchInput.focus();
      }, 100);
    }
  }

  function filterBankItems(query) {
    var rawQ = (query || "").trim().toLowerCase();
    var normQ = removeVietnameseTones(rawQ);
    var items = document.querySelectorAll(".bank-item");
    var visibleCount = 0;

    items.forEach(function (el) {
      var appId = (el.getAttribute("data-app-id") || "").toLowerCase();
      var dataSearch = el.getAttribute("data-search") || "";
      var dataName = el.getAttribute("data-name") || "";
      var labelText = el.textContent || "";
      var aliases = BANK_SEARCH_ALIASES[appId] || "";

      var combined = [dataSearch, dataName, labelText, aliases, appId].join(" ");
      var rawCombined = combined.toLowerCase();
      var normCombined = removeVietnameseTones(combined);

      var isMatch = !normQ || rawCombined.indexOf(rawQ) !== -1 || normCombined.indexOf(normQ) !== -1;
      if (isMatch) {
        el.style.display = "flex";
        visibleCount++;
      } else {
        el.style.display = "none";
      }
    });

    var emptyMsg = document.getElementById("bankGridEmpty");
    if (!emptyMsg && bankGrid) {
      emptyMsg = document.createElement("div");
      emptyMsg.id = "bankGridEmpty";
      emptyMsg.className = "bank-grid-empty";
      emptyMsg.style.gridColumn = "1 / -1";
      emptyMsg.style.textAlign = "center";
      emptyMsg.style.padding = "24px 12px";
      emptyMsg.style.color = "#64748b";
      emptyMsg.style.fontSize = "0.88rem";
      emptyMsg.textContent = "Không tìm thấy ứng dụng ngân hàng phù hợp";
      bankGrid.appendChild(emptyMsg);
    }
    if (emptyMsg) {
      emptyMsg.style.display = (visibleCount === 0) ? "block" : "none";
    }
  }

  function closeBankPickerModal() {
    if (!bankPickerModal) return;
    bankPickerModal.classList.remove("is-open");
    bankPickerModal.setAttribute("aria-hidden", "true");
    if (
      (!checkoutModal || !checkoutModal.classList.contains("is-open")) &&
      (!detailModal || !detailModal.classList.contains("is-open")) &&
      (!cartDrawer || !cartDrawer.classList.contains("is-open"))
    ) {
      document.body.classList.remove("drawer-open");
    }
  }

  function handleBankItemClick(e) {
    var item = e.target.closest(".bank-item");
    if (!item) return;
    var appId = item.getAttribute("data-app-id");
    var scheme = item.getAttribute("data-scheme");
    var bankName = item.getAttribute("data-name") || "ngân hàng";

    // 1. Tự động sao chép Số tài khoản vào bộ nhớ tạm làm lớp bảo hiểm 100%
    var accNum = bankNumber ? bankNumber.textContent.trim() : "59215112002";
    if (accNum && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(accNum).catch(function () {});
    }

    // 2. Lấy thông tin thanh toán đơn hàng (Số tiền, Nội dung, Chủ tài khoản)
    var transferNote = bankTransferNote ? bankTransferNote.textContent.trim() : "";
    var totalVal = 0;
    try {
      var totalText = checkoutTotal ? checkoutTotal.textContent.replace(/[^\d]/g, "") : "";
      totalVal = parseInt(totalText, 10) || 0;
    } catch (err) {}
    if (!totalVal && typeof getCartTotal === "function") {
      totalVal = getCartTotal();
    }

    var owner = "HUYNH KIEN CAM";
    try {
      if (window.StorefrontData && window.StorefrontData.store && window.StorefrontData.store.bankAccount) {
        owner = window.StorefrontData.store.bankAccount.owner || owner;
      }
    } catch (err) {}
    var destBank = "tpb"; // TPBank của shop

    // 3. Xây dựng đường dẫn App-to-App thông minh (Autofill sẵn số tiền + nội dung chuyển khoản)
    var isAndroid = /android/i.test(navigator.userAgent);
    var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    var targetUrl = "";
    var isHttp = false;

    if (appId === "momo") {
      // MoMo: Trên Android dùng Intent chuẩn tới app MoMo, trên iOS dùng momo://
      targetUrl = isAndroid
        ? "intent://#Intent;scheme=momo;package=com.mservice.momotransfer;end"
        : "momo://";
    } else if (appId === "zalopay") {
      // ZaloPay: Trên Android dùng Intent tới app ZaloPay, trên iOS dùng zalopay://
      targetUrl = isAndroid
        ? "intent://#Intent;scheme=zalopay;package=vn.com.vng.zalopay;end"
        : "zalopay://";
    } else if (appId === "viettelmoney" || appId === "vtlmoney") {
      // Viettel Money: Trên Android dùng Intent tới app Viettel Money, trên iOS dùng viettelmoney://
      targetUrl = isAndroid
        ? "intent://#Intent;scheme=viettelmoney;package=com.bplus.vtpay;end"
        : (scheme || "viettelmoney://");
    } else if (appId) {
      targetUrl = "https://dl.vietqr.io/pay?app=" + encodeURIComponent(appId) +
        "&ba=" + encodeURIComponent(accNum + "@" + destBank) +
        (totalVal ? "&am=" + encodeURIComponent(totalVal) : "") +
        (transferNote ? "&tn=" + encodeURIComponent(transferNote) : "") +
        "&bn=" + encodeURIComponent(owner);
      isHttp = true;
    } else if (scheme) {
      targetUrl = scheme;
      isHttp = targetUrl.startsWith("http://") || targetUrl.startsWith("https://");
    }

    if (targetUrl) {
      showToast("Đã chép STK. Đang mở app " + bankName + "...");
      closeBankPickerModal();

      if (isHttp) {
        // Mở qua tab mới để tab chính filedilam.web.app vẫn luôn hiển thị màn hình thanh toán
        var link = document.createElement("a");
        link.href = targetUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.style.display = "none";
        document.body.appendChild(link);
        link.click();
        setTimeout(function () {
          if (link.parentNode) link.parentNode.removeChild(link);
        }, 1000);
      } else {
        // Custom URI Scheme (momo://, zalopay://) hoặc Android Intent
        // Bắt buộc gán window.location.href ngay trong luồng click của người dùng
        // để iOS Safari và Android kích hoạt ứng dụng mà không bị sandbox chặn
        window.location.href = targetUrl;
      }
    }
  }

  function pollOrderStatus(orderId) {
    var attempts = 0;
    var maxAttempts = 200; // Polling 10 phút hiệu lực đơn hàng (200 * 3s = 600s)
    if (window._orderPollInterval) clearInterval(window._orderPollInterval);
    window._orderPollInterval = setInterval(function() {
      attempts++;
      if (attempts > maxAttempts || (!currentActiveOrderId && !localStorage.getItem("filedilam_active_order"))) {
        clearInterval(window._orderPollInterval);
        window._orderPollInterval = null;
        return;
      }
      authFetch(getOrderStatusUrl(orderId))
        .then(function(data) {
          if (data && data.status === "PAID") {
            if (window._orderPollInterval) {
              clearInterval(window._orderPollInterval);
              window._orderPollInterval = null;
            }
            handleOrderSuccess(data);
          }
        })
        .catch(function() {});
    }, 3000);
  }

  function normalizeSearchText(str) {
    if (!str) return "";
    var text = String(str).toLowerCase();
    try {
      text = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    } catch (e) {}
    return text.replace(/đ/g, "d").replace(/\s+/g, " ").trim();
  }

  function getSearchScore(product, rawQuery) {
    if (!rawQuery) return 1;
    var qRaw = String(rawQuery).toLowerCase().trim();
    var qNorm = normalizeSearchText(qRaw);
    if (!qNorm) return 1;

    var nameRaw = String(product.name || "").toLowerCase();
    var nameNorm = normalizeSearchText(nameRaw);
    var pPrice = Number(product.price) || 0;
    var priceTags = pPrice > 0 ? String(pPrice) : "";
    if (pPrice > 0 && pPrice < 10000) priceTags += " file 9k";

    var extraParts = [
      product.tag || "",
      product.categoryId || "",
      product.category || "",
      product.description || "",
      product.suitableFor || "",
      Array.isArray(product.highlights) ? product.highlights.join(" ") : "",
      product.id || "",
      product.slug || "",
      priceTags
    ];
    var extraRaw = extraParts.join(" ").toLowerCase();
    var extraNorm = normalizeSearchText(extraRaw);
    var fullRaw = nameRaw + " " + extraRaw;
    var fullNorm = nameNorm + " " + extraNorm;

    if (nameRaw.indexOf(qRaw) !== -1) return 100;
    if (nameNorm.indexOf(qNorm) !== -1) return 90;

    var tokens = qNorm.split(" ").filter(Boolean);
    if (tokens.length > 1) {
      var allInName = tokens.every(function (tk) { return nameNorm.indexOf(tk) !== -1; });
      if (allInName) return 80;
      var allInFull = tokens.every(function (tk) { return fullNorm.indexOf(tk) !== -1; });
      if (allInFull) return 60;
    }

    if (fullRaw.indexOf(qRaw) !== -1) return 50;
    if (fullNorm.indexOf(qNorm) !== -1) return 40;
    return 0;
  }

  function matchesSearch(product) {
    if (!state.searchTerm) {
      return true;
    }
    return getSearchScore(product, state.searchTerm) > 0;
  }

  function getActiveCategory() {
    return data.categories.find(function (category) {
      return category.id === state.activeCategoryId;
    });
  }

  function getFilteredProducts() {
    var hasSearch = !!(state.searchTerm && state.searchTerm.length > 0);
    return data.products.filter(function (product) {
      // Sản phẩm đánh dấu ẩn khỏi trang chủ (chỉ dùng link trực tiếp /#san-pham=...)
      if (product.is_hidden === true || product.is_hidden === 'true') return false;
      // Master Search: khi có từ khóa tìm kiếm (dù 1-2 ký tự), tìm xuyên suốt tất cả danh mục & File 9K
      if (!hasSearch) {
        // Category filter: File 9K (< 10.000đ) chỉ hiện trong tab "File 9K", ẩn khỏi "Tất cả" và các danh mục chính
        var pPrice = Number(product.price) || 0;
        if (state.activeCategoryId === "file-9k") {
          if (pPrice <= 0 || pPrice >= 10000) return false;
        } else {
          if (pPrice > 0 && pPrice < 10000) return false;
          if (state.activeCategoryId !== "all") {
            var pCat = product.categoryId || product.category || 'kinh-doanh';
            if (['ban-hang-online', 'quan-ly-kho', 'fnb-cost', 'combo'].indexOf(pCat) !== -1) pCat = 'kinh-doanh';
            if (['cong-no', 'thu-chi-dong-tien'].indexOf(pCat) !== -1) pCat = 'ke-toan';
            if (pCat !== state.activeCategoryId && product.categoryId !== state.activeCategoryId) {
              return false;
            }
          }
        }
      }
      
      // Price filter
      if (state.activePriceId === "under_50") {
        if (product.price >= 50000) return false;
      } else if (state.activePriceId === "50_150") {
        if (product.price < 50000 || product.price > 150000) return false;
      } else if (state.activePriceId === "over_150") {
        if (product.price <= 150000) return false;
      }
      
      return true;
    });
  }

  function getWebAppPlanCatalog() {
    return {
      webapp_plan_go: {
        id: "webapp_plan_go",
        name: "Gói Go — Web App File Đi Làm (1 Tháng)",
        price: 19000,
        originalPrice: 0,
        type: "web_app",
        categoryId: "webapp",
        tag: "TIẾT KIỆM",
        webapp_app_id: "pos",
        webapp_tier: "go",
        webapp_billing_cycle: "monthly",
        webapp_duration_days: 30,
        webapp_url: "/",
        previewImageUrl: "./assets/logo.jpg",
        delivery: "Tự động kích hoạt gói Go ngay cho Gmail của bạn sau khi chuyển khoản VietQR."
      },
      webapp_plan_go_yearly: {
        id: "webapp_plan_go_yearly",
        name: "Gói Go — Web App File Đi Làm (1 Năm • Tiết kiệm 2 tháng)",
        price: 190000,
        originalPrice: 0,
        type: "web_app",
        categoryId: "webapp",
        tag: "TIẾT KIỆM",
        webapp_app_id: "pos",
        webapp_tier: "go",
        webapp_billing_cycle: "yearly",
        webapp_duration_days: 365,
        webapp_url: "/",
        previewImageUrl: "./assets/logo.jpg",
        delivery: "Tự động kích hoạt gói Go (1 năm) ngay cho Gmail của bạn sau khi chuyển khoản VietQR."
      },
      webapp_plan_plus: {
        id: "webapp_plan_plus",
        name: "Gói Plus — Web App File Đi Làm (1 Tháng)",
        price: 39000,
        originalPrice: 0,
        type: "web_app",
        categoryId: "webapp",
        tag: "PHỔ BIẾN",
        webapp_app_id: "pos",
        webapp_tier: "plus",
        webapp_billing_cycle: "monthly",
        webapp_duration_days: 30,
        webapp_url: "/",
        previewImageUrl: "./assets/logo.jpg",
        delivery: "Tự động kích hoạt gói Plus ngay cho Gmail của bạn sau khi chuyển khoản VietQR."
      },
      webapp_plan_plus_yearly: {
        id: "webapp_plan_plus_yearly",
        name: "Gói Plus — Web App File Đi Làm (1 Năm • Tiết kiệm 2 tháng)",
        price: 390000,
        originalPrice: 0,
        type: "web_app",
        categoryId: "webapp",
        tag: "TIẾT KIỆM",
        webapp_app_id: "pos",
        webapp_tier: "plus",
        webapp_billing_cycle: "yearly",
        webapp_duration_days: 365,
        webapp_url: "/",
        previewImageUrl: "./assets/logo.jpg",
        delivery: "Tự động kích hoạt gói Plus (1 năm) ngay cho Gmail của bạn sau khi chuyển khoản VietQR."
      },
      webapp_plan_pro: {
        id: "webapp_plan_pro",
        name: "Gói Pro — Web App File Đi Làm (1 Tháng)",
        price: 49000,
        originalPrice: 0,
        type: "web_app",
        categoryId: "webapp",
        tag: "BEST SELLER",
        webapp_app_id: "pos",
        webapp_tier: "pro",
        webapp_billing_cycle: "monthly",
        webapp_duration_days: 30,
        webapp_url: "/",
        previewImageUrl: "./assets/logo.jpg",
        delivery: "Tự động kích hoạt gói Pro ngay cho Gmail của bạn sau khi chuyển khoản VietQR."
      },
      webapp_plan_pro_yearly: {
        id: "webapp_plan_pro_yearly",
        name: "Gói Pro — Web App File Đi Làm (1 Năm • Tiết kiệm 2 tháng)",
        price: 490000,
        originalPrice: 0,
        type: "web_app",
        categoryId: "webapp",
        tag: "BEST SELLER",
        webapp_app_id: "pos",
        webapp_tier: "pro",
        webapp_billing_cycle: "yearly",
        webapp_duration_days: 365,
        webapp_url: "/",
        previewImageUrl: "./assets/logo.jpg",
        delivery: "Tự động kích hoạt gói Pro (1 năm) ngay cho Gmail của bạn sau khi chuyển khoản VietQR."
      }
    };
  }

  function getWebAppPlanProduct(skuId, industryId) {
    var catalog = getWebAppPlanCatalog();
    var base = catalog[String(skuId || "").toLowerCase()];
    if (!base) return null;
    return Object.assign({}, base, {
      webapp_industry: industryId || "all_industries"
    });
  }

  function getProductById(productId) {
    if (!productId) return null;
    var planItem = getWebAppPlanCatalog()[String(productId).toLowerCase()];
    if (planItem) return planItem;
    if (!data || !data.products) return null;
    return findProductByIdOrSlug(data.products, productId);
  }

  function findProductForOrder(order) {
    if (!order) return null;
    if (order.product_id) {
      var byId = getProductById(order.product_id);
      if (byId) return byId;
    }
    if (order.product_name && data.products) {
      var targetName = String(order.product_name).trim().toLowerCase();
      var byName = data.products.find(function(p) {
        return p.name && String(p.name).trim().toLowerCase() === targetName;
      });
      if (byName) return byName;
    }
    return null;
  }

  function resolveOrderItems(order) {
    if (!order) return [];
    if (Array.isArray(order.combo_items) && order.combo_items.length > 0) {
      return order.combo_items.map(function(it) {
        var p = getProductById(it.product_id) || findProductForOrder(it);
        var rawUrl = (p && (p.sheetUrl || p.delivery_link || p.fileUrl)) || it.product_file_url || "";
        var isApp = isAppsScriptType(it) || (p && isAppsScriptType(p));
        var pType = isApp ? "apps_script" : "google_sheets";
        var deliveryUrl = getSafeDeliveryUrl(rawUrl, "google_sheets", it.product_id);
        return {
          product_id: it.product_id || (p && p.id) || "",
          product_name: it.product_name || (p && p.name) || "File đã mua",
          product_type: pType,
          delivery_url: deliveryUrl,
          is_cloud: true,
          price: it.price ?? (p && p.price) ?? 0
        };
      });
    }
    if (Array.isArray(order.items) && order.items.length > 0) {
      return order.items.map(function(it) {
        var p = getProductById(it.product_id) || findProductForOrder(it);
        var isWebAppItem = (p && p.type === "web_app") || it.product_type === "web_app";
        if (isWebAppItem) {
          var appUrl = (p && (p.webapp_url || p.appUrl)) || it.webapp_url || it.product_file_url || "/";
          return {
            product_id: it.product_id || (p && p.id) || "",
            product_name: it.product_name || (p && p.name) || "Phần mềm Web App",
            product_type: "web_app",
            delivery_url: appUrl,
            is_cloud: false,
            price: it.price ?? (p && p.price) ?? 0
          };
        }
        var rawUrl = (p && (p.sheetUrl || p.delivery_link || p.fileUrl)) || it.product_file_url || "";
        var isCloud = (p && (p.type === "google_sheets" || !!p.sheetUrl)) ||
                      it.product_type === "google_sheets" ||
                      (rawUrl && rawUrl.indexOf("docs.google.com/spreadsheets") !== -1);
        var deliveryUrl = getSafeDeliveryUrl(rawUrl, isCloud ? "google_sheets" : (it.product_type || "excel"), it.product_id);
        return {
          product_id: it.product_id || (p && p.id) || "",
          product_name: it.product_name || (p && p.name) || "File đã mua",
          product_type: isCloud ? "google_sheets" : (it.product_type || "excel"),
          delivery_url: deliveryUrl,
          is_cloud: isCloud,
          price: it.price ?? (p && p.price) ?? 0
        };
      });
    }

    var rawName = String(order.product_name || "");
    if (rawName.indexOf(" + ") !== -1 && data.products && data.products.length > 0) {
      var parts = rawName.split(" + ").map(function(s) { return s.trim(); }).filter(Boolean);
      var matchedItems = [];
      parts.forEach(function(partName) {
        var lowerPart = partName.toLowerCase();
        var found = data.products.find(function(p) {
          if (!p || !p.name) return false;
          var pName = p.name.trim().toLowerCase();
          return pName === lowerPart || pName.indexOf(lowerPart) !== -1 || lowerPart.indexOf(pName) !== -1;
        });
        if (found) {
          var rawUrl = found.sheetUrl || found.delivery_link || found.fileUrl || "";
          var isCloud = found.type === "google_sheets" || !!found.sheetUrl || (rawUrl && rawUrl.indexOf("docs.google.com/spreadsheets") !== -1);
          matchedItems.push({
            product_id: found.id,
            product_name: found.name,
            product_type: isCloud ? "google_sheets" : (found.type || "excel"),
            delivery_url: getSafeDeliveryUrl(rawUrl, isCloud ? "google_sheets" : "excel", found.id),
            is_cloud: isCloud,
            price: found.price || 0
          });
        }
      });
      if (matchedItems.length > 1) {
        return matchedItems;
      }
    }

    var singleMatched = findProductForOrder(order);
    var singleUrl = (singleMatched && (singleMatched.sheetUrl || singleMatched.delivery_link || singleMatched.fileUrl)) || order.product_file_url || "";
    var singleCloud = (singleMatched && (singleMatched.type === "google_sheets" || !!singleMatched.sheetUrl)) ||
                      order.product_type === "google_sheets" ||
                      (singleUrl && singleUrl.indexOf("docs.google.com/spreadsheets") !== -1);
    var singleDelivery = getSafeDeliveryUrl(singleUrl, singleCloud ? "google_sheets" : order.product_type, order.product_id);
    return [{
      product_id: order.product_id || (singleMatched && singleMatched.id) || "",
      product_name: order.product_name || (singleMatched && singleMatched.name) || "File đã mua",
      product_type: singleCloud ? "google_sheets" : (order.product_type || "excel"),
      delivery_url: singleDelivery,
      is_cloud: singleCloud,
      price: order.amount || 0
    }];
  }

  function getCartSubtotal() {
    if (!state.cart || !state.cart.length) return 0;
    var base = getCartBaseTotal();
    if (state.selectedPackage === "coaching") {
      var firstItem = state.cart.find(function(entry) {
        return !!getProductById(entry.productId);
      }) || state.cart[0];
      var product = getProductById(firstItem ? firstItem.productId : null);
      if (product && product.hasCoaching && product.coachingPrice && product.coachingPrice > product.price) {
        return base + (product.coachingPrice - product.price);
      }
    }
    return base;
  }

  function advancedCoupon(c) {
    return !['percent','fixed'].includes(c.type) || (c.scope && c.scope !== 'all') || Number(c.min_items) > 0;
  }

  function isAppsScriptType(typeOrProduct, name) {
    var rawType = "";
    var rawName = "";
    if (typeOrProduct && typeof typeOrProduct === "object") {
      rawType = String(typeOrProduct.product_type || typeOrProduct.type || "");
      rawName = String(name || typeOrProduct.product_name || typeOrProduct.name || typeOrProduct.title || "");
    } else {
      rawType = String(typeOrProduct || "");
      rawName = String(name || "");
    }
    var normType = rawType.trim().toLowerCase().replace(/[-_ ]+/g, "_");
    if (normType === "web_app" || normType === "saas_app") {
      return false;
    }
    if (["apps_script", "appscript", "webapp", "google_apps_script", "app_script"].indexOf(normType) !== -1) {
      return true;
    }
    var normName = rawName.toLowerCase();
    return normName.includes("apps script") || normName.includes("appscript") || normName.includes("google apps script");
  }

  function isComboProduct(p) {
    if (!p) return false;
    var nameLower = (typeof p.name === 'string' ? p.name.trim().toLowerCase() : '');
    return p.is_combo === true || 
           p.type === 'combo' || 
           p.categoryId === 'combo' || 
           (Array.isArray(p.combo_items) && p.combo_items.length > 0) ||
           (Array.isArray(p.child_links) && p.child_links.length > 1) ||
           nameLower.startsWith('combo ') || 
           nameLower.startsWith('combo-') ||
           nameLower.startsWith('combo:') ||
           nameLower.startsWith('gói combo');
  }

  function resolveComboItems(p) {
    if (!p) return [];
    var comboChildList = [];

    // 1. Phân giải từ mảng combo_items có sẵn (ID chuỗi hoặc object cấu hình)
    if (Array.isArray(p.combo_items) && p.combo_items.length > 0) {
      p.combo_items.forEach(function(c) {
        if (!c) return;
        if (typeof c === "object") {
          if (c.product_name && (c.product_file_url || c.sheetUrl || c.fileUrl || c.delivery_link)) {
            var rawU = c.product_file_url || c.sheetUrl || c.delivery_link || c.fileUrl || "";
            var pType = isAppsScriptType(c) ? "apps_script" : "google_sheets";
            comboChildList.push({
              product_id: c.product_id || c.id || "",
              product_name: c.product_name,
              product_file_url: getSafeDeliveryUrl(rawU, "google_sheets", c.product_id || c.id),
              product_type: pType
            });
            return;
          }
          var cId = c.id || c.productId || c.product_id;
          if (cId) {
            var cp = getProductById(cId);
            if (cp) {
              var pType = isAppsScriptType(cp) ? "apps_script" : "google_sheets";
              var rawU = cp.sheetUrl || cp.delivery_link || cp.fileUrl || "";
              comboChildList.push({
                product_id: cp.id,
                product_name: cp.name,
                product_file_url: getSafeDeliveryUrl(rawU, "google_sheets", cp.id),
                product_type: pType
              });
              return;
            }
          }
        } else if (typeof c === "string") {
          var cp = getProductById(c);
          if (cp) {
            var pType = isAppsScriptType(cp) ? "apps_script" : "google_sheets";
            var rawU = cp.sheetUrl || cp.delivery_link || cp.fileUrl || "";
            comboChildList.push({
              product_id: cp.id,
              product_name: cp.name,
              product_file_url: getSafeDeliveryUrl(rawU, "google_sheets", cp.id),
              product_type: pType
            });
            return;
          }
        }
      });
    }

    // 2. Dự phòng: Tách từ tên sản phẩm (VD: Combo A + B hoặc Combo A & B) nếu combo_items rỗng
    if (comboChildList.length === 0 && p.name && isComboProduct(p)) {
      var rawParts = p.name.replace(/^(combo\s*[\-:]*|\s*gói\s*combo[\s\-:]*)/i, '').split(/\s*\+\s*|\s+&\s+/i);
      if (rawParts.length >= 2) {
        rawParts.forEach(function(part, idx) {
          var cleanName = part.trim();
          var matched = (data.products || []).find(function(cand) {
            return cand.name && cand.name.toLowerCase().includes(cleanName.toLowerCase());
          });
          if (matched) {
            var pType = isAppsScriptType(matched) ? "apps_script" : "google_sheets";
            var rawU = matched.sheetUrl || matched.delivery_link || matched.fileUrl || "";
            comboChildList.push({
              product_id: matched.id,
              product_name: matched.name,
              product_file_url: getSafeDeliveryUrl(rawU, "google_sheets", matched.id),
              product_type: pType
            });
          } else {
            var fallbackUrl = (Array.isArray(p.child_links) && p.child_links[idx]) ? p.child_links[idx] : (p.sheetUrl || p.delivery_link || p.fileUrl || "");
            var pType = isAppsScriptType("", cleanName) ? "apps_script" : "google_sheets";
            comboChildList.push({
              product_id: "",
              product_name: cleanName,
              product_file_url: getSafeDeliveryUrl(fallbackUrl, "google_sheets", ""),
              product_type: pType
            });
          }
        });
      }
    }

    return comboChildList;
  }
  window.resolveComboItems = resolveComboItems;
  window.isComboProduct = isComboProduct;
  window.isAppsScriptType = isAppsScriptType;

  /**
   * Tính giá gốc niêm yết (originalPrice) chuẩn cho sản phẩm hoặc combo:
   * Nếu là combo và chưa có giá gốc hoặc giá gốc đang bị tính theo giá bán lẻ cũ,
   * tự động lấy TỔNG GIÁ GỐC NIÊM YẾT của các file con thành phần để tạo mức giảm sốc chuẩn (-80% ~ -85%).
   */
  function getEffectiveProductOriginalPrice(product) {
    if (!product) return 0;
    var pr = Number(product.price || 0);
    // File mua kèm nhanh / phễu (< 10.000đ): bản chất giá bán chỉ vài ngàn, không có giá gốc ảo hay giá giảm
    if (pr > 0 && pr < 10000 && !isComboProduct(product)) return 0;
    var orig = Number(product.originalPrice || 0);
    if (isComboProduct(product)) {
      var sumChildrenOrig = 0;
      var sumChildrenSale = 0;
      var childList = resolveComboItems(product);
      if (Array.isArray(childList) && childList.length > 0) {
        childList.forEach(function(c) {
          var cp = c.product_id ? getProductById(c.product_id) : null;
          if (!cp && c.product_name) {
            cp = (data.products || []).find(function(it) {
              return it.name && it.name.toLowerCase() === c.product_name.toLowerCase();
            });
          }
          if (cp) {
            var cOrig = (cp.originalPrice && Number(cp.originalPrice) > Number(cp.price)) ? Number(cp.originalPrice) : Number(cp.price || 0);
            sumChildrenOrig += cOrig;
            sumChildrenSale += Number(cp.price || 0);
          }
        });
      }
      if (sumChildrenOrig > Number(product.price || 0)) {
        if (!orig || orig <= sumChildrenSale || orig < sumChildrenOrig) {
          return sumChildrenOrig;
        }
      }
    }
    return orig;
  }
  window.getEffectiveProductOriginalPrice = getEffectiveProductOriginalPrice;

  /**
   * Tính số tiền tiết kiệm thêm của Combo so với việc mua lẻ từng file thành phần
   */
  function getComboChildSavings(product) {
    if (!product || !isComboProduct(product)) return 0;
    var sumChildrenSale = 0;
    var childList = resolveComboItems(product);
    if (Array.isArray(childList) && childList.length > 0) {
      childList.forEach(function(c) {
        var cp = c.product_id ? getProductById(c.product_id) : null;
        if (!cp && c.product_name) {
          cp = (data.products || []).find(function(it) {
            return it.name && it.name.toLowerCase() === c.product_name.toLowerCase();
          });
        }
        if (cp) {
          sumChildrenSale += Number(cp.price || 0);
        }
      });
    }
    var currentPrice = Number(product.price || 0);
    if (sumChildrenSale > currentPrice) {
      return sumChildrenSale - currentPrice;
    }
    return 0;
  }
  window.getComboChildSavings = getComboChildSavings;

  function evaluateCoupon(c, subtotal) {
    const scope = c.scope || 'all';
    const rewardIds = c.reward_ids || [];
    const products = state.cart.map(e => getProductById(e.productId)).filter(Boolean);

    // Tính chung cả File lẻ & Combo cho các mã tổng đơn (scope === 'all'), trừ khi cấu hình riêng 'single' hoặc 'combo'
    const eligible = products.filter(p => {
      if (p.price <= 0 || rewardIds.includes(p.id)) return false;
      const isCombo = isComboProduct(p);

      if (scope === 'combo') return isCombo;
      if (scope === 'single') return !isCombo;
      if (scope === 'all') return true;
      if (scope === 'category:' + p.categoryId) return true;
      if (scope === 'product:' + p.id) return true;
      return false;
    });

    const count = new Set(eligible.map(p => p.id)).size;
    const required = Number(c.min_items || 0);
    const base = eligible.reduce((sum, p) =>
      sum + p.price * state.cart.find(e => e.productId === p.id).quantity, 0);
    const invalid = error => ({error, amount:0});

    // Thông báo lỗi chi tiết khi giỏ hàng chỉ có sản phẩm Combo
    if (!eligible.length) {
      const hasComboInCart = products.some(p => isComboProduct(p));
      if (hasComboInCart && !products.some(p => !isComboProduct(p))) {
        return invalid('Mã giảm giá không áp dụng cho sản phẩm Combo (đã hưởng ưu đãi giá sốc).');
      }
      return invalid('Chưa đủ sản phẩm phù hợp. ' + getCouponConditionText(c));
    }
    if (!count || count < required) return invalid('Chưa đủ sản phẩm phù hợp. ' + getCouponConditionText(c));
    if (base < Number(c.min_order || 0)) {
      const hasComboInCart = products.some(p => isComboProduct(p));
      if (hasComboInCart && scope !== 'combo') {
        return invalid('Sản phẩm lẻ & mua kèm mới đạt ' + formatCurrency(base) + ' / ' + formatCurrency(c.min_order) + ' (không tính Combo).');
      }
      return invalid('Giá trị sản phẩm đủ điều kiện chưa đạt ' + formatCurrency(c.min_order) + '.');
    }
    const value = Number(c.value || 0);
    let amount = 0;
    let gift = null;
    const selected = products.filter(p => rewardIds.includes(p.id));
    switch (c.type) {
      case 'returning':
        if (!state.user || c.verifiedUser !== state.user.uid || Date.now() > c.returnUntil)
          return invalid('Mã dành cho khách có đơn đã thanh toán trong ' + c.return_days + ' ngày gần nhất.');
        amount = value;
        break;
      case 'fixed': amount = value; break;
      case 'percent': amount = Math.round(base * value / 100); break;
      case 'cheapest': amount = Math.round(Math.min(...eligible.map(p => p.price)) * value / 100); break;
      case 'bundle':
        if (count !== required) return invalid('Chọn đúng ' + required + ' sản phẩm phù hợp để hưởng giá nhóm.');
        amount = eligible.reduce((sum,p) => sum + p.price,0) - value;
        break;
      case 'tier':
        amount = Math.max(0,...(c.tiers || []).filter(t => count >= t.count).map(t => t.amount));
        break;
      case 'gift':
        gift = getProductById(rewardIds[0]);
        if (!gift || selected.length) return invalid('File quà cần có trong danh mục và chưa có trong giỏ.');
        break;
      case 'choice':
      case 'addon':
        if (selected.length !== 1) return invalid('Thêm đúng một file quà hoặc mua kèm được nêu trong điều kiện vào giỏ.');
        amount = selected[0].price - (c.type === 'addon' ? value : 0);
        break;
      default: return invalid('Loại chương trình không được hỗ trợ.');
    }
    if (!gift && amount <= 0) return invalid('Giỏ hàng chưa có mức giảm phù hợp với mã này.');
    const cap = Number(c.max_discount || 0);
    if (cap && (['percent','cheapest'].includes(c.type) || !advancedCoupon(c))) amount = Math.min(amount,cap);
    return {amount:Math.min(amount, ['choice','addon'].includes(c.type) ? subtotal : base), gift};
  }

  function getCartTotal() {
    var subtotal = getCartSubtotal();
    var discount = 0;
    var validCoupons = state.appliedCoupons.filter(function(coupon) {
      var result = evaluateCoupon(coupon, subtotal);
      var today = getLocalDateKey();
      return !(result.error || (coupon.start_date && today < coupon.start_date) || (coupon.end_date && today > coupon.end_date));
    });
    state.appliedCoupons = validCoupons.length ? [validCoupons[0]] : [];
    if (state.appliedCoupons.length) {
      discount = evaluateCoupon(state.appliedCoupons[0], subtotal).amount;
    }
    discount = Math.min(subtotal, discount);
    state.appliedCoupon = state.appliedCoupons[0] || null;
    state.discountAmount = discount;
    return Math.max(0, subtotal - discount);
  }

  function getCartCount() {
    return state.cart.reduce(function (sum, entry) {
      return sum + entry.quantity;
    }, 0);
  }

  function buildTransferCode() {
    return data.store.bankAccount.notePrefix + "-" + String(Date.now()).slice(-6);
  }

  function loadCart() {
    try {
      var raw = localStorage.getItem("fileDiLamCart");
      return raw ? JSON.parse(raw) : [];
    } catch (error) {
      return [];
    }
  }

  function persistCart() {
    localStorage.setItem("fileDiLamCart", JSON.stringify(state.cart));
  }

  function saveOrder(order) {
    try {
      var raw = localStorage.getItem("fileDiLamOrders");
      var orders = raw ? JSON.parse(raw) : [];
      orders.push(order);
      localStorage.setItem("fileDiLamOrders", JSON.stringify(orders));
    } catch (error) {
      showToast("Đã tạo đơn nhưng chưa lưu lịch sử trên trình duyệt.");
    }
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");

    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 2200);
  }

  function unlockBodyIfNeeded() {
    var hasOpenLayer =
      (cartDrawer && cartDrawer.classList.contains("is-open")) ||
      (detailModal && detailModal.classList.contains("is-open")) ||
      (checkoutModal && checkoutModal.classList.contains("is-open")) ||
      (purchasesDrawer && purchasesDrawer.classList.contains("is-open")) ||
      (reviewModal && reviewModal.classList.contains("is-open")) ||
      (authModal && authModal.classList.contains("is-open"));

    if (!hasOpenLayer) {
      document.body.classList.remove("drawer-open");
      document.body.classList.remove("modal-open");
    }
  }

  function setText(id, value) {
    var element = document.getElementById(id);
    if (element) {
      element.textContent = value;
    }
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(value);
  }

  function formatCurrencyHtml(value) {
    var num = Math.round(Number(value) || 0);
    return num.toLocaleString("vi-VN") + '<span class="currency-unit">đ</span>';
  }

  
  function getProductRatingDisplay(product) {
    if (!product) {
      return { score: "4.75", sales: 24, count: 8, downloads: 24, isCustom: false };
    }
    var realDownloads = parseInt(product.downloads_count || product.downloadsCount || product.sales_count || product.salesCount || 0, 10);
    var realRatingAvg = parseFloat(product.rating_avg || product.ratingAvg || 0);
    var realRatingCount = parseInt(product.rating_count || product.ratingCount || 0, 10);

    var idStr = String(product.id || product.slug || product.name || "fldl");
    var hash = 0;
    for (var i = 0; i < idStr.length; i++) {
      hash = ((hash << 5) - hash) + idStr.charCodeAt(i);
    }
    hash = Math.abs(hash);

    // Điểm đánh giá: từ 4.40 đến 5.00 (2 chữ số thập phân tự nhiên)
    var ratingStep = hash % 61; // 0..60 -> 4.40..5.00
    var fallbackScore = (4.40 + ratingStep * 0.01).toFixed(2);
    var score = realRatingCount > 0 && realRatingAvg > 0 ? realRatingAvg.toFixed(2) : fallbackScore;
    
    var isCombo = product.categoryId === "combo" || product.type === "combo" || (product.is_combo === true);
    var tagLower = String(product.tag || '').toLowerCase();
    var isHot = tagLower.includes('bán chạy') || tagLower.includes('best seller') || tagLower.includes('tiết kiệm') || (Number(product.price || 0) >= 79000);

    // TÍNH SỐ LƯỢNG LƯỢT MUA TỰ NHIÊN:
    // - Combo / Best Seller: vài trăm (180 - 469)
    // - Sản phẩm đơn lẻ: phân bổ tự nhiên gồm vài lượt mua (3-9), vài chục (14-85), và vài trăm (115-299)
    var baseSales = 0;
    if (isCombo || isHot) {
      baseSales = 180 + (hash % 290);
    } else {
      var tier = hash % 10;
      if (tier < 4) {
        baseSales = 3 + (hash % 7);       // Vài lượt mua: 3 - 9
      } else if (tier < 8) {
        baseSales = 14 + (hash % 72);     // Vài chục: 14 - 85
      } else {
        baseSales = 115 + (hash % 185);   // Vài trăm: 115 - 299
      }
    }

    var salesCount = (product.custom_sales_count && parseInt(product.custom_sales_count, 10) > 0)
      ? parseInt(product.custom_sales_count, 10)
      : (baseSales + realDownloads);

    var reviewCount = salesCount < 15
      ? Math.max(1, Math.round(salesCount * 0.45))
      : Math.min(salesCount, Math.round(salesCount * 0.32) + (hash % 6));

    return {
      score: score,
      sales: salesCount,
      count: realRatingCount || reviewCount,
      downloads: salesCount,
      isCustom: realRatingCount === 0
    };
  }

  // ==========================================
  // --- STOREFRONT COUPON ENGINE & VALIDATION ---
  // ==========================================
  var checkoutCouponMsg = document.getElementById("checkoutCouponMsg");
  var checkoutCouponList = document.getElementById("checkoutCouponList");
  var checkoutCouponLoadId = 0;

  function getLocalDateKey() {
    return new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  }

  function getCouponConditionText(coupon) {
    var discountText = coupon.type === "fixed"
      ? "Giảm " + formatCurrency(Number(coupon.value || 0))
      : "Giảm " + Number(coupon.value || 0) + "%";
    var maxDisc = Number(coupon.max_discount || 0);
    if (coupon.type !== "fixed" && maxDisc > 0) {
      discountText += " (tối đa " + formatCurrency(maxDisc) + ")";
    }
    var minOrder = Number(coupon.min_order || 0);
    if (minOrder > 0) {
      discountText += " · Đơn từ " + formatCurrency(minOrder);
    }
    return discountText;
  }

  var isPromoCollapseOpen = false;

  function isCouponDeselectedInSession() {
    try {
      return sessionStorage.getItem("filedilam_user_deselected_coupon") === "true" ||
             sessionStorage.getItem("filedilam_coupon_dismissed") === "1" ||
             sessionStorage.getItem("filedilam_coupon_dismissed") === "true";
    } catch (e) {
      return false;
    }
  }

  function setCouponDeselectedInSession(val) {
    try {
      if (val) {
        sessionStorage.setItem("filedilam_user_deselected_coupon", "true");
        sessionStorage.setItem("filedilam_coupon_dismissed", "1");
      } else {
        sessionStorage.removeItem("filedilam_user_deselected_coupon");
        sessionStorage.removeItem("filedilam_coupon_dismissed");
      }
    } catch (e) {}
  }

  function findBestEligibleCoupon(coupons, subtotal) {
    if (!coupons || !coupons.length || !subtotal || subtotal <= 0) return null;
    var nowYMD = getLocalDateKey();
    var eligible = coupons.filter(function(c) {
      if (!c || c.is_active === false) return false;
      if (c.is_public === false || c.is_private === true) return false;
      var code = String(c.code || c.id || "").toUpperCase();
      if (code === "TRIAN20" || code === "TRIAN" || code === "GIUCHANG10" || code === "GIUCHAN" || c.type === "returning") return false;
      if (c.start_date && nowYMD < c.start_date) return false;
      if (c.end_date && nowYMD > c.end_date) return false;
      var res = evaluateCoupon(c, subtotal);
      return !res.error && Number(res.amount || 0) > 0;
    });

    if (!eligible.length) return null;

    eligible.sort(function(a, b) {
      var resA = evaluateCoupon(a, subtotal);
      var resB = evaluateCoupon(b, subtotal);
      var discA = Number(resA.amount || 0);
      var discB = Number(resB.amount || 0);
      // 1. Highest discount amount
      if (discB !== discA) return discB - discA;
      // 2. Tie-breaker: lower min_order
      var minA = Number(a.min_order || 0);
      var minB = Number(b.min_order || 0);
      if (minA !== minB) return minA - minB;
      // 3. Tie-breaker: brand priority FILEDILAM
      var codeA = String(a.code || a.id || "").toUpperCase();
      var codeB = String(b.code || b.id || "").toUpperCase();
      if (codeA === "FILEDILAM") return -1;
      if (codeB === "FILEDILAM") return 1;
      return 0;
    });

    return eligible[0];
  }

  function getPublicCouponCandidates() {
    return (cachedActiveCoupons && cachedActiveCoupons.length) ? cachedActiveCoupons : [
      {
        code: "FILEDILAM",
        type: "percent",
        value: 10,
        min_order: 160000,
        max_discount: 0,
        description: "Giảm 10% cho đơn từ 160.000 đ",
        is_active: true
      }
    ];
  }

  function findNextHigherCouponForProgress(coupons, subtotal) {
    if (!coupons || !coupons.length) return null;
    var nowYMD = getLocalDateKey();
    var cartCount = typeof getCartCount === "function" ? getCartCount() : 0;
    var upcoming = coupons.filter(function(c) {
      if (!c || c.is_active === false || c.is_public === false || c.is_private === true) return false;
      var code = String(c.code || c.id || "").toUpperCase();
      if (code === "TRIAN20" || code === "TRIAN" || code === "GIUCHANG10" || code === "GIUCHAN" || c.type === "returning") return false;
      if (c.start_date && nowYMD < c.start_date) return false;
      if (c.end_date && nowYMD > c.end_date) return false;
      var scope = c.scope || "all";
      if (scope !== "all" && cartCount === 0) return false;
      if (cartCount > 0 && scope !== "all") {
        var testRes = evaluateCoupon(c, Math.max(subtotal, Number(c.min_order || 0)));
        if (testRes && testRes.error && String(testRes.error).indexOf("tối thiểu") === -1 && String(testRes.error).indexOf("chưa đạt") === -1) return false;
      }
      var minOrder = Number(c.min_order || 0);
      return minOrder > subtotal && Number(c.value || 0) > 0;
    });
    if (!upcoming.length) return null;
    upcoming.sort(function(a, b) {
      return Number(a.min_order || 0) - Number(b.min_order || 0);
    });
    return upcoming[0];
  }

  function triggerFloatingCartConfetti(level) {
    var tierLevel = Math.max(1, Math.min(3, Number(level) || 1));
    var barEl = document.getElementById("floatingCartBar");
    var mountEl = document.getElementById("floatingCartConfettiLayer") || barEl;
    if (!mountEl) return;

    var prevOverlay = document.getElementById("floatingCartConfettiOverlay");
    if (prevOverlay && prevOverlay.parentNode) prevOverlay.parentNode.removeChild(prevOverlay);

    var layer = document.createElement("div");
    layer.id = "floatingCartConfettiOverlay";
    layer.style.cssText = "position:absolute;left:0;right:0;bottom:0;height:320px;pointer-events:none;overflow:visible;z-index:120;";
    mountEl.appendChild(layer);

    var colors = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#ec4899", "#22c55e", "#8b5cf6"];
    var ribbonSvgs = [
      '<svg width="36" height="38" viewBox="0 0 28 30" fill="none"><path d="M4 26C10 20 18 22 14 14C10 6 20 4 24 8" stroke="#3b82f6" stroke-width="3.4" stroke-linecap="round"/></svg>',
      '<svg width="34" height="36" viewBox="0 0 26 28" fill="none"><path d="M22 24C14 20 18 12 10 12C4 12 4 6 8 4" stroke="#f87171" stroke-width="3.4" stroke-linecap="round"/></svg>',
      '<svg width="34" height="36" viewBox="0 0 26 28" fill="none"><path d="M6 24C4 16 14 18 16 10C18 4 24 6 22 12" stroke="#facc15" stroke-width="3.4" stroke-linecap="round"/></svg>',
      '<svg width="34" height="36" viewBox="0 0 26 28" fill="none"><path d="M8 25C14 19 8 11 16 9C21 8 22 13 18 15" stroke="#10b981" stroke-width="3.4" stroke-linecap="round"/></svg>'
    ];
    var popperSvg =
      '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M5.8 11.3L2 22l10.7-3.8Z" fill="#f59e0b" stroke="#d97706" stroke-width="1.6"/>' +
        '<path d="M4 3h.01M22 8h.01M15 2h.01M22 20h.01" stroke="#ef4444" stroke-width="2.6"/>' +
        '<path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10" stroke="#3b82f6" stroke-width="2"/>' +
        '<path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11-.11.7-.72 1.22-1.43 1.22H17" stroke="#10b981" stroke-width="2"/>' +
        '<path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7" stroke="#ec4899" stroke-width="2"/>' +
      '</svg>';

    function animateParticle(el, tx, ty, rot, durationMs, delayMs) {
      if (typeof el.animate === "function") {
        el.animate([
          { opacity: 1, transform: "translate3d(0, 0, 0) rotate(0deg) scale(0.75)" },
          { opacity: 1, offset: 0.7 },
          { opacity: 0, transform: "translate3d(" + tx + "px, " + ty + "px, 0) rotate(" + rot + "deg) scale(1.05)" }
        ], {
          duration: durationMs,
          delay: delayMs,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          fill: "forwards"
        });
      }
    }

    // Level 3: 2 Party Popper icons bursting from left & right corners
    if (tierLevel >= 3) {
      [-1, 1].forEach(function(dir, idx) {
        var popper = document.createElement("div");
        popper.style.cssText = "position:absolute;bottom:86px;pointer-events:none;";
        popper.style.left = idx === 0 ? "12%" : "82%";
        popper.innerHTML = popperSvg;
        if (idx === 1) popper.firstChild.style.transform = "scaleX(-1)";
        layer.appendChild(popper);
        animateParticle(popper, dir * 24, -145, dir * -18, 1750, 0);
      });
    }

    // Level 2 & 3: Curly paper ribbons
    var ribbonCount = tierLevel === 1 ? 0 : (tierLevel === 2 ? 6 : 8);
    for (var r = 0; r < ribbonCount; r++) {
      var rib = document.createElement("div");
      rib.style.cssText = "position:absolute;bottom:88px;pointer-events:none;";
      rib.innerHTML = ribbonSvgs[r % ribbonSvgs.length];
      rib.style.left = (6 + r * (84 / Math.max(1, ribbonCount - 1)) + (Math.random() - 0.5) * 4).toFixed(1) + "%";
      layer.appendChild(rib);
      animateParticle(
        rib,
        Math.round((Math.random() - 0.5) * 90),
        Math.round(-135 - Math.random() * 95),
        Math.round((Math.random() - 0.5) * 200),
        1850,
        r * 35
      );
    }

    // Confetti squares & circles (Level 1: 16 light, Level 2: 28 medium, Level 3: 42 grand)
    var pieceCount = tierLevel === 1 ? 16 : (tierLevel === 2 ? 28 : 42);
    for (var i = 0; i < pieceCount; i++) {
      var piece = document.createElement("span");
      piece.style.cssText = "position:absolute;bottom:88px;pointer-events:none;display:block;";
      var leftPct = 4 + Math.random() * 92;
      var tx = Math.round((Math.random() - 0.5) * (tierLevel === 1 ? 130 : 200));
      var ty = Math.round(-95 - Math.random() * (tierLevel === 1 ? 110 : 170));
      var rot = Math.round((Math.random() - 0.5) * 720);
      var shape = tierLevel === 3 ? (i % 2 === 0 ? 0 : 2) : (i % 3);
      if (shape === 1) {
        piece.style.borderRadius = "999px";
        piece.style.width = "8px";
        piece.style.height = "8px";
      } else if (shape === 2) {
        piece.style.width = "6px";
        piece.style.height = "13px";
        piece.style.borderRadius = "2px";
      } else {
        piece.style.width = "9px";
        piece.style.height = "9px";
        piece.style.borderRadius = "2px";
      }
      piece.style.left = leftPct.toFixed(1) + "%";
      piece.style.backgroundColor = colors[i % colors.length];
      layer.appendChild(piece);
      animateParticle(piece, tx, ty, rot, 1450, Math.round(Math.random() * 140));
    }

    window.setTimeout(function() {
      if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    }, 2200);
  }
  window.triggerFloatingCartConfetti = triggerFloatingCartConfetti;

  function getConfettiTierForCoupon(coupon, candidates) {
    var eligibleList = (candidates || []).filter(function(c) {
      if (!c || c.is_active === false || c.is_public === false || c.is_private === true) return false;
      var code = String(c.code || c.id || "").toUpperCase();
      return code !== "TRIAN20" && code !== "TRIAN" && code !== "GIUCHANG10" && code !== "GIUCHAN" && c.type !== "returning" && Number(c.value || 0) > 0;
    }).sort(function(a, b) {
      return Number(a.min_order || 0) - Number(b.min_order || 0);
    });
    if (!eligibleList.length || !coupon) return 1;
    var activeCode = String(coupon.code || coupon.id || "").toUpperCase();
    var idx = eligibleList.findIndex(function(c) { return String(c.code || c.id || "").toUpperCase() === activeCode; });
    if (idx === -1) return 1;
    if (idx === eligibleList.length - 1 && eligibleList.length >= 2) return 3;
    if (idx >= 1) return 2;
    return 1;
  }

  function updateFloatingCartProgressUi(totalCount, subVal, totalVal, discountVal, detailedCart, wrapEl, subEl, fillEl) {
    if (!wrapEl || !subEl || !fillEl) return;
    var activeCoupon = (state.appliedCoupons && state.appliedCoupons[0]) || null;
    var activeCode = activeCoupon ? String(activeCoupon.code || activeCoupon.id || "").toUpperCase() : "";
    var candidates = getPublicCouponCandidates();
    var nextCoupon = findNextHigherCouponForProgress(candidates, subVal);

    var barEl = document.getElementById("floatingCartBar");
    if (discountVal > 0) {
      if (barEl) barEl.classList.add("is-unlocked");
      wrapEl.style.display = "flex";
      if (nextCoupon) {
        var nextMin = Number(nextCoupon.min_order || 0);
        var prevMin = activeCoupon ? Number(activeCoupon.min_order || 0) : 0;
        var needed = Math.max(0, nextMin - subVal);
        var pctNext = nextMin > prevMin
          ? Math.max(12, Math.min(95, Math.round(((subVal - prevMin) / (nextMin - prevMin)) * 100)))
          : 50;
        var nextReward = nextCoupon.type === "fixed"
          ? formatCurrency(nextCoupon.value || 0)
          : (Number(nextCoupon.value || 0) + "%");
        subEl.innerHTML = '<strong>Đã giảm ' + formatCurrency(discountVal) + '</strong> (' + escapeHtml(activeCode) + ') · Thêm <strong>' + formatCurrency(needed) + '</strong> giảm <strong>' + nextReward + '</strong>';
        fillEl.style.width = pctNext + "%";
      } else {
        subEl.innerHTML = '<strong>Đã mở khoá ưu đãi tối đa ' + formatCurrency(discountVal) + '</strong>!' + (activeCode ? ' (' + escapeHtml(activeCode) + ')' : '');
        fillEl.style.width = "100%";
      }

      var unlockKey = activeCode || ("disc_" + discountVal);
      var prevKey = window.__lastFloatingUnlockedKey || "";
      var prevDisc = Number(window.__lastFloatingDiscountVal || 0);
      if ((window.__cartInitialRenderDone || window.__allowFloatingConfetti) && (prevKey !== unlockKey || discountVal > prevDisc)) {
        triggerFloatingCartConfetti(getConfettiTierForCoupon(activeCoupon, candidates));
      }
      window.__lastFloatingUnlockedKey = unlockKey;
      window.__lastFloatingDiscountVal = discountVal;
      window.__cartInitialRenderDone = true;
      return;
    }

    if (barEl) barEl.classList.remove("is-unlocked");
    window.__lastFloatingUnlockedKey = "";
    window.__lastFloatingDiscountVal = 0;
    window.__cartInitialRenderDone = true;

    var nextCoupon = findNextHigherCouponForProgress(getPublicCouponCandidates(), subVal);
    if (nextCoupon) {
      var minOrder = Number(nextCoupon.min_order || 0);
      var needed = Math.max(0, minOrder - subVal);
      var pct = minOrder > 0 ? Math.max(8, Math.min(95, Math.round((subVal / minOrder) * 100))) : 25;
      var rewardText = nextCoupon.type === "fixed"
        ? formatCurrency(nextCoupon.value || 0)
        : (Number(nextCoupon.value || 0) + "%");
      wrapEl.style.display = "flex";
      subEl.innerHTML = 'Thêm <strong>' + formatCurrency(needed) + '</strong>, mở khoá ưu đãi <strong>' + rewardText + '</strong>';
      fillEl.style.width = pct + "%";
      return;
    }

    var directSavings = 0;
    if (Array.isArray(detailedCart)) {
      detailedCart.forEach(function(item) {
        var p = item && item.product;
        if (!p) return;
        var effOrig = getEffectiveProductOriginalPrice(p);
        if (effOrig && effOrig > p.price) {
          directSavings += (effOrig - p.price) * (item.quantity || 1);
        }
      });
    }
    if (directSavings > 0) {
      wrapEl.style.display = "flex";
      subEl.innerHTML = '<strong>Tiết kiệm ' + formatCurrency(directSavings) + '</strong> so với giá gốc';
      fillEl.style.width = "100%";
    } else {
      wrapEl.style.display = "none";
    }
  }

  function autoApplyBestCouponIfEligible() {
    if (isCouponDeselectedInSession()) return null;
    if (getActiveUrlAutoCoupon()) return null;
    var subtotal = getCartSubtotal();
    if (subtotal <= 0) {
      state.appliedCoupons = [];
      state.appliedCoupon = null;
      state.discountAmount = 0;
      return null;
    }
    if (state.appliedCoupons && state.appliedCoupons.length && state.isManualCoupon) {
      return state.appliedCoupons[0];
    }
    var candidates = getPublicCouponCandidates();
    var best = findBestEligibleCoupon(candidates, subtotal);
    if (best) {
      state.appliedCoupons = [best];
      state.appliedCoupon = best;
      state.discountAmount = evaluateCoupon(best, subtotal).amount;
      return best;
    }
    if (state.appliedCoupons && state.appliedCoupons.length) {
      var curRes = evaluateCoupon(state.appliedCoupons[0], subtotal);
      if (curRes.error || Number(curRes.amount || 0) <= 0) {
        state.appliedCoupons = [];
        state.appliedCoupon = null;
        state.discountAmount = 0;
      }
    }
    return null;
  }

  function updatePromoSheetSummaryUi() {
    var sheetSummaryEl = document.getElementById("checkoutPromoSheetSummary");
    if (!sheetSummaryEl) return;
    var curDisc = Number(state.discountAmount || 0);
    if (curDisc > 0 && state.appliedCoupons && state.appliedCoupons.length) {
      sheetSummaryEl.style.display = "block";
      sheetSummaryEl.innerHTML = '1 Voucher đã được chọn.<br>Đã áp dụng mã <strong>' + escapeHtml(state.appliedCoupons[0].code) + '</strong>, giảm <strong style="color:#059669;">-' + formatCurrency(curDisc) + '</strong>';
    } else {
      sheetSummaryEl.style.display = "none";
      sheetSummaryEl.innerHTML = "";
    }
  }

  function renderCouponSectionUi() {
    var appliedBar = document.getElementById("checkoutAppliedCouponBar");
    var appliedCodeDisplay = document.getElementById("appliedCouponCodeDisplay");
    var appliedDescDisplay = document.getElementById("appliedCouponDescDisplay");
    var toggleWrap = document.getElementById("checkoutPromoToggleWrap");
    var openVoucherBarBtn = document.getElementById("btnOpenVoucherBar");
    if (openVoucherBarBtn && !openVoucherBarBtn.__bound) {
      openVoucherBarBtn.__bound = true;
      openVoucherBarBtn.addEventListener("click", function () {
        isPromoCollapseOpen = true;
        renderCouponSectionUi();
      });
    }
    var moreVoucherBtn = document.getElementById("btnOpenMoreVouchers");
    if (moreVoucherBtn && !moreVoucherBtn.__bound) {
      moreVoucherBtn.__bound = true;
      moreVoucherBtn.addEventListener("click", function () {
        isPromoCollapseOpen = true;
        renderCouponSectionUi();
      });
    }
    var confirmPromoBtn = document.getElementById("btnConfirmPromoSheet");
    if (confirmPromoBtn && !confirmPromoBtn.__bound) {
      confirmPromoBtn.__bound = true;
      confirmPromoBtn.addEventListener("click", function () {
        isPromoCollapseOpen = false;
        renderCouponSectionUi();
      });
    }
    var closePromoSheetBtn = document.getElementById("btnClosePromoSheet");
    if (closePromoSheetBtn && !closePromoSheetBtn.__bound) {
      closePromoSheetBtn.__bound = true;
      closePromoSheetBtn.addEventListener("click", function() {
        isPromoCollapseOpen = false;
        renderCouponSectionUi();
      });
    }

    var appliedBarEl = document.getElementById("checkoutAppliedCouponBar");
    if (appliedBarEl && !appliedBarEl.__bound) {
      appliedBarEl.__bound = true;
      appliedBarEl.style.cursor = "pointer";
      appliedBarEl.addEventListener("click", function(e) {
        if (e.target && e.target.closest && e.target.closest("#btnDeselectAppliedCoupon")) return;
        togglePromoCollapse();
      });
    }

    var toggleBtn = document.getElementById("btnTogglePromoForm");
    var collapseContent = document.getElementById("checkoutPromoCollapseContent");

    var hasApplied = state.appliedCoupons && state.appliedCoupons.length > 0;

    var barBadgeEl = document.getElementById("shopeeVoucherBarBadge");
    if (barBadgeEl) {
      var curDiscBar = Number(state.discountAmount || 0);
      if (hasApplied && curDiscBar > 0) {
        barBadgeEl.textContent = "Giảm " + formatCurrency(curDiscBar);
        barBadgeEl.classList.add("is-applied");
      } else {
        barBadgeEl.textContent = "Chọn hoặc nhập mã";
        barBadgeEl.classList.remove("is-applied");
      }
    }

    // Keep #checkoutAppliedCouponBar & #checkoutPromoToggleWrap hidden when using the single Shopee Voucher bar
    if (appliedBar) appliedBar.style.display = "none";
    if (toggleWrap) toggleWrap.style.display = "none";

    updatePromoSheetSummaryUi();

    if (isPromoCollapseOpen) {
      if (checkoutModal) checkoutModal.classList.add("is-promo-sheet-open");
      if (collapseContent) {
        collapseContent.style.display = "block";
        collapseContent.classList.add("is-sheet-open");
        collapseContent.scrollTop = 0;
      }
      if (toggleBtn) toggleBtn.classList.add("is-expanded");
    } else {
      if (checkoutModal) checkoutModal.classList.remove("is-promo-sheet-open");
      if (collapseContent) {
        collapseContent.style.display = "none";
        collapseContent.classList.remove("is-sheet-open");
      }
      if (toggleBtn) toggleBtn.classList.remove("is-expanded");
    }
  }

  function handleDeselectAppliedCoupon() {
    clearUrlAutoCoupon();
    setCouponDeselectedInSession(true);
    state.appliedCoupons = [];
    state.appliedCoupon = null;
    state.discountAmount = 0;
    clearCouponMessage();
    invalidateActiveOrderOnCartOrCouponChange("Đơn hàng đã thay đổi. Vui lòng xác nhận lại để tạo mã QR mới.");
    getCartTotal();
    renderCart();
    renderCheckoutSummary();
    updateCheckoutCouponSelection();
    renderCouponSectionUi();
  }

  function togglePromoCollapse() {
    isPromoCollapseOpen = !isPromoCollapseOpen;
    renderCouponSectionUi();
  }

  function handleApplyPrivateCoupon() {
    var input = document.getElementById("privateCouponInput") || document.getElementById("checkoutCouponInput");
    var code = input ? (input.value || "").trim() : "";
    if (!code) {
      showCouponMessage("Vui lòng nhập mã ưu đãi.", true);
      return Promise.resolve();
    }
    return applyCheckoutCoupon(code);
  }

  function initCheckoutCouponBox() {
    var deselectBtn = document.getElementById("btnDeselectAppliedCoupon");
    if (deselectBtn && !deselectBtn.__bound) {
      deselectBtn.__bound = true;
      deselectBtn.addEventListener("click", handleDeselectAppliedCoupon);
    }

    var openVoucherBarBtn = document.getElementById("btnOpenVoucherBar");
    if (openVoucherBarBtn && !openVoucherBarBtn.__bound) {
      openVoucherBarBtn.__bound = true;
      openVoucherBarBtn.addEventListener("click", function () {
        isPromoCollapseOpen = true;
        renderCouponSectionUi();
      });
    }
    var moreVoucherBtn = document.getElementById("btnOpenMoreVouchers");
    if (moreVoucherBtn && !moreVoucherBtn.__bound) {
      moreVoucherBtn.__bound = true;
      moreVoucherBtn.addEventListener("click", function () {
        isPromoCollapseOpen = true;
        renderCouponSectionUi();
      });
    }
    var confirmPromoBtn = document.getElementById("btnConfirmPromoSheet");
    if (confirmPromoBtn && !confirmPromoBtn.__bound) {
      confirmPromoBtn.__bound = true;
      confirmPromoBtn.addEventListener("click", function () {
        isPromoCollapseOpen = false;
        renderCouponSectionUi();
      });
    }
    var closePromoSheetBtn = document.getElementById("btnClosePromoSheet");
    if (closePromoSheetBtn && !closePromoSheetBtn.__bound) {
      closePromoSheetBtn.__bound = true;
      closePromoSheetBtn.addEventListener("click", function() {
        isPromoCollapseOpen = false;
        renderCouponSectionUi();
      });
    }

    var appliedBarEl = document.getElementById("checkoutAppliedCouponBar");
    if (appliedBarEl && !appliedBarEl.__bound) {
      appliedBarEl.__bound = true;
      appliedBarEl.style.cursor = "pointer";
      appliedBarEl.addEventListener("click", function(e) {
        if (e.target && e.target.closest && e.target.closest("#btnDeselectAppliedCoupon")) return;
        togglePromoCollapse();
      });
    }

    var toggleBtn = document.getElementById("btnTogglePromoForm");
    if (toggleBtn && !toggleBtn.__bound) {
      toggleBtn.__bound = true;
      toggleBtn.addEventListener("click", togglePromoCollapse);
    }

    var privateForm = document.getElementById("privateCouponForm");
    if (privateForm && !privateForm.__bound) {
      privateForm.__bound = true;
      privateForm.addEventListener("submit", function(e) {
        e.preventDefault();
        handleApplyPrivateCoupon();
      });
    }

    var applyBtn = document.getElementById("btnApplyPrivateCoupon") || document.getElementById("btnApplyCustomCoupon");
    if (applyBtn && !applyBtn.__bound) {
      applyBtn.__bound = true;
      applyBtn.addEventListener("click", function(e) {
        e.preventDefault();
        handleApplyPrivateCoupon();
      });
    }

    var privateInput = document.getElementById("privateCouponInput") || document.getElementById("checkoutCouponInput");
    if (privateInput && !privateInput.__bound) {
      privateInput.__bound = true;
      privateInput.addEventListener("keydown", function(e) {
        if (e.key === "Enter") {
          e.preventDefault();
          handleApplyPrivateCoupon();
        }
      });
    }
  }

  function renderLoadedCheckoutCoupons(coupons) {
    checkoutCouponList = document.getElementById("checkoutCouponList");
    if (!checkoutCouponList) return;

    var currentSubtotal = getCartSubtotal();
    var pendingUrlCoupon = getActiveUrlAutoCoupon();
    if (pendingUrlCoupon && currentSubtotal > 0 && !state.appliedCoupons.some(function(c) { return c.code === pendingUrlCoupon; })) {
      var matchedUrlCoupon = coupons.find(function(c) { return c.code === pendingUrlCoupon; });
      if (matchedUrlCoupon) {
        var urlEval = evaluateCoupon(matchedUrlCoupon, currentSubtotal);
        if (!urlEval.error && Number(urlEval.amount || 0) > 0) {
          state.appliedCoupons = [matchedUrlCoupon];
          state.appliedCoupon = matchedUrlCoupon;
          state.discountAmount = urlEval.amount;
          var uTotal = getCartTotal();
          renderCheckoutSummary();
          var uBankEl = document.getElementById("bankAmount");
          if (uBankEl) uBankEl.textContent = formatCurrency(uTotal);
          var uSumPrice = document.getElementById("checkoutSummaryPrice");
          if (uSumPrice) uSumPrice.textContent = formatCurrency(uTotal);
        }
      }
    } else if (!pendingUrlCoupon && !isCouponDeselectedInSession() && (!state.appliedCoupons || !state.appliedCoupons.length) && currentSubtotal > 0) {
      var best = findBestEligibleCoupon(coupons, currentSubtotal);
      if (best) {
        state.appliedCoupons = [best];
        state.appliedCoupon = best;
        state.discountAmount = evaluateCoupon(best, currentSubtotal).amount;
        var newTotal = getCartTotal();
        renderCheckoutSummary();
        var bAmountEl = document.getElementById("bankAmount");
        if (bAmountEl) bAmountEl.textContent = formatCurrency(newTotal);
        var sumPrice = document.getElementById("checkoutSummaryPrice");
        if (sumPrice) sumPrice.textContent = formatCurrency(newTotal);
      }
    }

    if (!coupons.length) {
      checkoutCouponList.innerHTML = '<div class="checkout-coupon-empty">Hiện chưa có mã giảm giá đang hiệu lực.</div>';
      renderCouponSectionUi();
      return;
    }

    var publicCoupons = coupons.filter(function(c) {
      if (c.is_public === false || c.is_private === true) return false;
      var code = String(c.code || c.id || "").toUpperCase();
      return code !== "TRIAN20" && code !== "TRIAN" && code !== "GIUCHANG10" && code !== "GIUCHAN" && c.type !== "returning";
    });

    if (!publicCoupons.length) {
      checkoutCouponList.innerHTML = '<div class="checkout-coupon-empty">Hiện chưa có mã công khai. Nhập mã ưu đãi riêng ở trên nếu bạn có.</div>';
      renderCouponSectionUi();
      return;
    }

    // Keep promo sheet collapsed until user clicks to open it
    var bestAuto = findBestEligibleCoupon(publicCoupons, currentSubtotal);
    var combinedCoupons = publicCoupons.slice();
    if (state.appliedCoupons && state.appliedCoupons.length) {
      state.appliedCoupons.forEach(function(activeC) {
        if (activeC && activeC.code && !combinedCoupons.some(function(pc) { return String(pc.code || "").toUpperCase() === String(activeC.code || "").toUpperCase(); })) {
          combinedCoupons.unshift(activeC);
        }
      });
    }
    var sortedCoupons = combinedCoupons.sort(function(a, b) {
      var selA = state.appliedCoupons.some(function(x) { return x.code === a.code; }) ? 1 : 0;
      var selB = state.appliedCoupons.some(function(x) { return x.code === b.code; }) ? 1 : 0;
      if (selA !== selB) return selB - selA;
      var evalA = evaluateCoupon(a, currentSubtotal);
      var evalB = evaluateCoupon(b, currentSubtotal);
      var okA = !evalA.error && Number(evalA.amount || 0) > 0 ? 1 : 0;
      var okB = !evalB.error && Number(evalB.amount || 0) > 0 ? 1 : 0;
      if (okA !== okB) return okB - okA;
      return Number(evalB.amount || 0) - Number(evalA.amount || 0);
    });

    function formatVoucherHsd(rawDate) {
      if (!rawDate) return "Không giới hạn";
      var str = String(rawDate).trim();
      var m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) return m[3] + "/" + m[2] + "/" + m[1];
      return str;
    }

    function buildVoucherStubIcon(leftLabel) {
      return '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;">' +
        '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/>' +
          '<path d="M9 9h.01"/><path d="M15 15h.01"/><path d="m15 9-6 6"/>' +
        '</svg>' +
        '<span class="font-mono" style="font-size:0.86rem;font-weight:800;color:#ffffff;letter-spacing:-0.02em;line-height:1.1;">' + escapeHtml(leftLabel) + '</span>' +
      '</div>';
    }

    function buildShopeeVoucherCardHtml(coupon, isPreview) {
      var selected = state.appliedCoupons.some(function(active) { return active.code === coupon.code; });
      var evalRes = evaluateCoupon(coupon, currentSubtotal);
      var isEligible = !evalRes.error && Number(evalRes.amount || 0) > 0;
      var isBest = bestAuto && bestAuto.code === coupon.code;
      var leftLabel = coupon.type === "fixed"
        ? ("-" + (Number(coupon.value || 0) >= 1000 ? Math.round(coupon.value / 1000) + "K" : formatCurrency(coupon.value || 0)))
        : ("-" + Number(coupon.value || 0) + "%");
      var minOrder = Number(coupon.min_order || 0);
      var needMore = Math.max(0, minOrder - currentSubtotal);
      var subText = (!isEligible && minOrder > currentSubtotal)
        ? ('Đặt thêm ' + formatCurrency(needMore) + ' để dùng mã này')
        : (minOrder > 0 ? ('Đơn tối thiểu ' + formatCurrency(minOrder)) : 'Áp dụng mọi đơn hàng');
      var hsdDisplay = coupon.end_date ? ('HSD: ' + escapeHtml(formatVoucherHsd(coupon.end_date))) : 'Không giới hạn';
      var titleText = coupon.type === "fixed"
        ? ('Giảm ' + formatCurrency(coupon.value || 0))
        : ('Giảm ' + Number(coupon.value || 0) + '%' + (Number(coupon.max_discount || 0) > 0 ? (' tối đa ' + formatCurrency(coupon.max_discount)) : ''));
      var usedPct = isBest ? 82 : 68;
      var stickerSvg = buildVoucherStubIcon(leftLabel);

      return '<button type="button" class="checkout-coupon-option is-shopee-ticket' + (selected ? ' is-selected' : '') + (!isEligible ? ' is-ineligible' : '') + '" aria-pressed="' + selected + '" data-coupon-code="' + escapeHtml(coupon.code) + '">' +
        (isBest ? '<span class="voucher-best-badge">Lựa chọn tốt nhất</span>' : '') +
        '<div class="voucher-ticket-left' + (!isEligible ? ' is-ineligible' : '') + '">' +
          '<div class="voucher-ticket-sticker">' +
            stickerSvg +
            '<span class="voucher-ticket-brand">FILE ĐI LÀM</span>' +
          '</div>' +
        '</div>' +
        '<div class="voucher-ticket-body">' +
          '<div class="voucher-ticket-meta">' +
            '<span class="voucher-ticket-title">' + escapeHtml(titleText) + ' <span class="font-mono" style="font-size:0.74rem;color:#059669;">(' + escapeHtml(coupon.code) + ')</span></span>' +
            '<span class="voucher-ticket-sub' + (!isEligible && minOrder > currentSubtotal ? ' is-hint' : '') + '">' + escapeHtml(subText) + '</span>' +
            (!isPreview ? '<div class="voucher-usage-bar"><div class="voucher-usage-fill" style="width:' + usedPct + '%;"></div></div>' : '') +
            (!isPreview ? '<div class="voucher-ticket-footer-line" style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;margin-top:3px;"><span>Đã dùng ' + usedPct + '% • ' + hsdDisplay + '</span><span class="voucher-cond-link" data-voucher-cond="' + escapeHtml(coupon.code) + '" style="flex-shrink:0;">Điều kiện</span></div>' : '') +
          '</div>' +
          '<span class="checkout-coupon-option-selected">' + (selected ? 'Đã chọn' : 'Chọn mã') + '</span>' +
        '</div>' +
      '</button>';
    }

    checkoutCouponList.innerHTML = sortedCoupons.map(function (coupon) {
      return buildShopeeVoucherCardHtml(coupon, false);
    }).join("") + '<div class="checkout-coupon-scope-note">Áp dụng cho cả Combo & File lẻ.</div>';

    var previewListEl = document.getElementById("checkoutCouponPreviewList");
    if (previewListEl) {
      var top2 = sortedCoupons.slice(0, 2);
      previewListEl.innerHTML = top2.map(function(c) { return buildShopeeVoucherCardHtml(c, true); }).join("");
      previewListEl.style.display = top2.length ? "flex" : "none";
      Array.prototype.forEach.call(previewListEl.querySelectorAll("[data-coupon-code]"), function (button) {
        button.addEventListener("click", function () {
          applyCheckoutCoupon(button.getAttribute("data-coupon-code") || "");
        });
      });
    }

    updatePromoSheetSummaryUi();

    Array.prototype.forEach.call(checkoutCouponList.querySelectorAll("[data-coupon-code]"), function (button) {
      button.addEventListener("click", function (e) {
        var condTarget = e.target && e.target.closest ? e.target.closest("[data-voucher-cond]") : null;
        if (condTarget) {
          e.stopPropagation();
          var cCode = condTarget.getAttribute("data-voucher-cond") || "";
          showToast("Mã " + cCode + " áp dụng cho đơn hàng hợp lệ (cả Combo & File lẻ).");
          return;
        }
        applyCheckoutCoupon(button.getAttribute("data-coupon-code") || "");
      });
    });

    updateCheckoutCouponSelection();
    renderCouponSectionUi();
  }

  var couponFetchInFlight = null;

  function fetchActiveCouponsFast() {
    if (couponFetchInFlight) return couponFetchInFlight;
    couponFetchInFlight = fetch(apiUrl("/coupons"))
      .then(function(res) {
        if (!res.ok) throw new Error("COUPON_API_ERROR");
        return res.json();
      })
      .then(function(payload) {
        var list = Array.isArray(payload && payload.coupons) ? payload.coupons : [];
        cachedActiveCoupons = list;
        try { localStorage.setItem("filedilam_cached_coupons_v2", JSON.stringify(list)); } catch (e) {}
        return list;
      })
      .catch(function() {
        if (typeof firebase === "undefined" || !firebase.firestore) return [];
        var couponDb = firebase.firestore();
        return couponDb.collection("coupons").where("is_active", "==", true).get().then(function(snapshot) {
          var today = getLocalDateKey();
          var coupons = [];
          snapshot.forEach(function (doc) {
            var coupon = doc.data() || {};
            coupon.id = doc.id;
            coupon.code = String(coupon.code || doc.id).toUpperCase();
            if (coupon.start_date && today < coupon.start_date) return;
            if (coupon.end_date && today > coupon.end_date) return;
            coupons.push(coupon);
          });
          coupons.sort(function (a, b) {
            return String(a.end_date || "9999-12-31").localeCompare(String(b.end_date || "9999-12-31"));
          });
          cachedActiveCoupons = coupons;
          try { localStorage.setItem("filedilam_cached_coupons_v2", JSON.stringify(coupons)); } catch (e) {}
          return coupons;
        });
      })
      .finally(function() {
        couponFetchInFlight = null;
      });
    return couponFetchInFlight;
  }

  async function preloadCouponsBackground() {
    try {
      if (!cachedActiveCoupons.length) {
        var cachedRaw = localStorage.getItem("filedilam_cached_coupons_v2");
        if (cachedRaw) {
          var parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed) && parsed.length) cachedActiveCoupons = parsed;
        }
      }
    } catch (e) {}
    try {
      await fetchActiveCouponsFast();
      if (typeof autoApplyBestCouponIfEligible === "function") autoApplyBestCouponIfEligible();
      if (typeof renderProducts === "function") renderProducts();
      if (typeof renderCart === "function") renderCart();
    } catch (e) {}
  }
  window.setTimeout(preloadCouponsBackground, 150);

  async function loadCheckoutCoupons() {
    checkoutCouponList = document.getElementById("checkoutCouponList");
    checkoutCouponMsg = document.getElementById("checkoutCouponMsg");
    initCheckoutCouponBox();
    if (!checkoutCouponList) return;
    var requestId = ++checkoutCouponLoadId;

    try {
      if (!cachedActiveCoupons.length) {
        var cachedRaw = localStorage.getItem("filedilam_cached_coupons_v2");
        if (cachedRaw) {
          var parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed) && parsed.length) cachedActiveCoupons = parsed;
        }
      }
    } catch (e) {}

    if (cachedActiveCoupons.length > 0) {
      renderLoadedCheckoutCoupons(cachedActiveCoupons);
    } else {
      checkoutCouponList.innerHTML =
        '<div class="skeleton-row-card" aria-hidden="true" style="padding:10px 12px;">' +
          '<div class="skeleton-line skeleton-shimmer" style="width:45%;height:13px;"></div>' +
          '<div class="skeleton-line skeleton-shimmer" style="width:78%;height:11px;margin-top:6px;"></div>' +
        '</div>';
    }

    try {
      var coupons = await fetchActiveCouponsFast();
      if (requestId !== checkoutCouponLoadId) return;
      renderLoadedCheckoutCoupons(coupons);
    } catch (error) {
      if (requestId !== checkoutCouponLoadId) return;
      console.warn("Could not load checkout coupons:", error);
      checkoutCouponList.innerHTML = '<button type="button" class="checkout-coupon-retry" id="checkoutCouponRetry">Chưa tải được mã giảm giá. Thử lại</button>';
      var retryButton = document.getElementById("checkoutCouponRetry");
      if (retryButton) retryButton.addEventListener("click", loadCheckoutCoupons);
      renderCouponSectionUi();
    }
  }

  function showCouponMessage(text, isError) {
    if (!checkoutCouponMsg) return;
    checkoutCouponMsg.textContent = text;
    checkoutCouponMsg.style.display = "block";
    if (isError) {
      checkoutCouponMsg.style.background = "#f8fafc";
      checkoutCouponMsg.style.color = "#475569";
      checkoutCouponMsg.style.border = "1px solid #e2e8f0";
      checkoutCouponMsg.style.fontWeight = "500";
    } else {
      checkoutCouponMsg.style.background = "#ecfdf5";
      checkoutCouponMsg.style.color = "#059669";
      checkoutCouponMsg.style.border = "1px solid #a7f3d0";
      checkoutCouponMsg.style.fontWeight = "600";
    }
  }

  function clearCouponMessage() {
    if (!checkoutCouponMsg) return;
    checkoutCouponMsg.textContent = "";
    checkoutCouponMsg.style.display = "none";
  }

  function updateCheckoutCouponSelection() {
    if (!checkoutCouponList) return;
    checkoutCouponList.querySelectorAll("[data-coupon-code]").forEach(function(button) {
      var code = button.getAttribute("data-coupon-code");
      var selected = state.appliedCoupons.some(function(coupon) {
        return coupon.code === code;
      });
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
      var action = button.querySelector(".checkout-coupon-option-selected");
      if (action) action.textContent = selected ? "Bỏ chọn" : "Chọn mã";
    });
  }

  function invalidateActiveOrderOnCartOrCouponChange(message) {
    if (currentActiveOrderId || localStorage.getItem("filedilam_active_order")) {
      currentActiveOrderId = null;
      try {
        localStorage.removeItem("filedilam_active_order");
        localStorage.removeItem("filedilam_pending_order_id");
      } catch (e) {}
      if (window._orderPollInterval) {
        clearInterval(window._orderPollInterval);
        window._orderPollInterval = null;
      }
      if (checkoutModal) checkoutModal.classList.remove("has-active-order");
      setCheckoutCustomerConfirmed(false);
      currentQrImageUrl = "";
      if (bankTransferNote) bankTransferNote.textContent = "Tạo sau khi đặt hàng";
      if (qrBox) {
        qrBox.innerHTML = '<div class="empty-state" style="padding:40px 16px;"><div style="font-weight:600; font-size:0.95rem; color:#475569; margin-bottom:5px;">Mã thanh toán chưa được tạo</div><div style="font-size:0.8rem; color:#64748b;">' + (message || "Đơn hàng đã thay đổi. Vui lòng bấm Tiếp tục thanh toán để tạo lại mã QR mới.") + '</div></div>';
      }
      var timerDisplay = document.getElementById("qrTimerDisplay");
      if (timerDisplay) timerDisplay.textContent = "--:--";
      resetQrActions();
    }
  }

  async function applyCheckoutCoupon(code, options) {
    options = options || {};
    if (!code) {
      try {
        code = sessionStorage.getItem('filedilam_auto_coupon');
        if (code) sessionStorage.removeItem('filedilam_auto_coupon');
      } catch (e) {}
    }
    if (!code) {
      var promoInput = document.getElementById("privateCouponInput") || document.getElementById("checkoutCouponInput");
      if (promoInput && promoInput.value) {
        code = promoInput.value;
      }
    }
    var rawCode = String(code || "").trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim().toUpperCase();
    if (!rawCode) {
      showCouponMessage("Vui lòng chọn hoặc nhập mã giảm giá.", true);
      return;
    }

    var subtotal = getCartSubtotal();
    if (subtotal <= 0) {
      showCouponMessage("Giỏ hàng chưa có sản phẩm nào.", true);
      return;
    }

    var targetBtn = null;
    if (checkoutCouponList) {
      try {
        var safeSelector = (typeof CSS !== "undefined" && CSS.escape)
          ? CSS.escape(rawCode)
          : rawCode.replace(/["\\]/g, "\\$&");
        targetBtn = checkoutCouponList.querySelector('[data-coupon-code="' + safeSelector + '"]');
      } catch (e) {
        targetBtn = null;
      }
      if (!targetBtn && checkoutCouponList.querySelectorAll) {
        try {
          var optionBtns = checkoutCouponList.querySelectorAll("[data-coupon-code]");
          for (var i = 0; i < optionBtns.length; i++) {
            if (optionBtns[i].getAttribute("data-coupon-code") === rawCode) {
              targetBtn = optionBtns[i];
              break;
            }
          }
        } catch (e2) {}
      }
    }
    var isDomSelected = targetBtn && (
      targetBtn.classList.contains("is-selected") ||
      (targetBtn.querySelector(".checkout-coupon-option-selected") &&
       targetBtn.querySelector(".checkout-coupon-option-selected").textContent.trim() === "Bỏ chọn")
    );
    var alreadySelected = state.appliedCoupons.some(function(coupon) { return coupon.code === rawCode; });

    // Khi người dùng bấm Bỏ chọn (hoặc mã đang hiển thị là đã chọn), hủy áp mã ngay lập tức và ghi nhớ session (trừ khi forceApply từ 1-click checkout)
    if (alreadySelected || isDomSelected) {
      if (options.forceApply) {
        getCartTotal();
        renderCart();
        renderCheckoutSummary();
        updateCheckoutCouponSelection();
        renderCouponSectionUi();
        var bankAmtForce = document.getElementById("bankAmount");
        if (bankAmtForce) bankAmtForce.textContent = formatCurrency(getCartTotal());
        return;
      }
      clearUrlAutoCoupon();
      setCouponDeselectedInSession(true);
      state.appliedCoupons = state.appliedCoupons.filter(function(coupon) { return coupon.code !== rawCode; });
      state.appliedCoupon = state.appliedCoupons[0] || null;
      state.discountAmount = state.appliedCoupons.length ? evaluateCoupon(state.appliedCoupons[0], getCartSubtotal()).amount : 0;
      if (targetBtn) {
        targetBtn.classList.remove("is-selected");
        targetBtn.setAttribute("aria-pressed", "false");
        var actEl = targetBtn.querySelector(".checkout-coupon-option-selected");
        if (actEl) actEl.textContent = "Chọn mã";
      }
      clearCouponMessage();
      invalidateActiveOrderOnCartOrCouponChange("Đơn hàng đã thay đổi. Vui lòng xác nhận lại để tạo mã QR mới.");
      getCartTotal();
      renderCart();
      renderCheckoutSummary();
      updateCheckoutCouponSelection();
      renderCouponSectionUi();
      return;
    }

    if (pendingCouponApplyPromises[rawCode]) {
      return pendingCouponApplyPromises[rawCode];
    }

    var applyTask = (async function() {
    try {
      if (isWebAppCart()) {
        if (!options.silent) {
          showCouponMessage("Mã giảm giá Google Sheets không áp dụng cho gói Web App SaaS.", true);
          showToast("Gói Web App đã áp dụng giá niêm yết ưu đãi, không dùng mã Google Sheets.");
        }
        return;
      }
      var coupon = null;
      if (rawCode === "TRIAN20" || rawCode === "TRIAN") {
        coupon = RETENTION_COUPON || {
          code: "TRIAN20",
          type: "percent",
          value: 20,
          min_order: 0,
          max_discount: 0,
          description: "Ưu đãi tri ân giảm 20%",
          is_active: true
        };
      }

      // 1. Fetch from Firestore collection 'coupons'
      var activeDb = db || ((typeof firebase !== 'undefined' && firebase.firestore) ? firebase.firestore() : null);
      if (!coupon && activeDb && activeDb.collection) {
        try {
          var docSnap = await Promise.race([
            activeDb.collection('coupons').doc(rawCode).get(),
            new Promise(function(_, reject) {
              setTimeout(function() { reject(new Error("COUPON_DOC_TIMEOUT")); }, 3000);
            })
          ]);
          if (docSnap.exists) {
            coupon = docSnap.data();
            coupon.id = docSnap.id;
          } else {
            var querySnap = await Promise.race([
              activeDb.collection('coupons').where('code', '==', rawCode).limit(1).get(),
              new Promise(function(_, reject) {
                setTimeout(function() { reject(new Error("COUPON_QUERY_TIMEOUT")); }, 3000);
              })
            ]);
            if (!querySnap.empty) {
              var fDoc = querySnap.docs[0];
              coupon = fDoc.data();
              coupon.id = fDoc.id;
            }
          }
        } catch (dbErr) {
          console.warn("Firestore coupon fetch warning:", dbErr);
        }
      }

      // 2. Check cachedActiveCoupons
      if (!coupon && cachedActiveCoupons && cachedActiveCoupons.length) {
        var foundCached = cachedActiveCoupons.find(function(c) {
          return String(c.code || c.id || "").toUpperCase() === rawCode;
        });
        if (foundCached) coupon = foundCached;
      }

      // 3. Check default fallback if matching FILEDILAM, MEMBER40 or MEMBER30 (when Firestore is unreachable or offline test)
      if (!coupon && rawCode === "FILEDILAM") {
        coupon = {
          code: "FILEDILAM",
          type: "percent",
          value: 10,
          min_order: 160000,
          max_discount: 0,
          description: "Giảm 10% cho đơn từ 160.000 đ",
          is_active: true
        };
      }
      if (!coupon && rawCode === "MEMBER40") {
        coupon = {
          code: "MEMBER40",
          type: "percent",
          value: 40,
          min_order: 0,
          max_discount: 0,
          description: "Đặc Quyền Thành Viên Đồng Hành (Giảm 40%)",
          is_active: true,
          is_public: false,
          scope: "all"
        };
      }
      if (!coupon && rawCode === "MEMBER30") {
        coupon = {
          code: "MEMBER30",
          type: "percent",
          value: 30,
          min_order: 0,
          max_discount: 0,
          description: "Đặc Quyền Thành Viên Đồng Hành (Giảm 30%)",
          is_active: true,
          is_public: false,
          scope: "all"
        };
      }

      if (!coupon || coupon.is_active === false) {
        if (options.fromAutoUrl) clearUrlAutoCoupon();
        showCouponMessage("Mã giảm giá '" + rawCode + "' không tồn tại hoặc đã hết hạn.", true);
        showToast("Mã '" + rawCode + "' không hợp lệ hoặc đã hết hạn.");
        return;
      }

      // Check date validity
      var nowYMD = getLocalDateKey();
      if (coupon.start_date && nowYMD < coupon.start_date) {
        var msgStart = "Chương trình giảm giá của mã " + coupon.code + " bắt đầu từ ngày " + coupon.start_date.split('-').reverse().join('/') + ".";
        showCouponMessage(msgStart, true);
        showToast(msgStart);
        return;
      }
      if (coupon.end_date && nowYMD > coupon.end_date) {
        var msgEnd = "Mã giảm giá " + coupon.code + " đã hết hạn từ ngày " + coupon.end_date.split('-').reverse().join('/') + ".";
        showCouponMessage(msgEnd, true);
        showToast(msgEnd);
        return;
      }

      if (coupon.type === 'returning') {
        if (!state.user) return showCouponMessage('Vui lòng đăng nhập để kiểm tra ưu đãi lần mua sau.', true);
        const uid = state.user.uid;
        const history = await authFetch('/my-orders');
        const latest = Math.max(0,...history.map(o => Date.parse(o.paid_at || o.created_at)).filter(Number.isFinite));
        coupon.verifiedUser = uid;
        coupon.returnUntil = latest + Number(coupon.return_days) * 86400000;
      }
      const result = evaluateCoupon(coupon, getCartSubtotal());
      if (result.error) {
        showCouponMessage(result.error, true);
        showToast(result.error);
        return;
      }
      if (state.appliedCoupons.some(function(c) { return c.code === rawCode; })) return;

      // User explicitly applied a coupon -> remove deselected flag from session
      setCouponDeselectedInSession(false);
      if (!options.fromAutoUrl) {
        clearUrlAutoCoupon();
      }

      var replacedCode = state.appliedCoupons.length ? state.appliedCoupons[0].code : null;
      state.appliedCoupons = [coupon];
      state.appliedCoupon = coupon;
      state.discountAmount = evaluateCoupon(coupon, getCartSubtotal()).amount;

      // Hủy mã QR cũ ngay lập tức nếu khách đã tạo đơn trước đó
      invalidateActiveOrderOnCartOrCouponChange("Đã áp dụng mã giảm giá mới! Vui lòng bấm Tiếp tục thanh toán để tạo lại mã QR.");

      if (replacedCode && replacedCode !== rawCode && !options.silentSwitch) {
        clearCouponMessage();
        showToast("Đã đổi mã sang " + rawCode + "!");
      } else if (!options.silentSwitch) {
        clearCouponMessage();
        showToast("Đã áp dụng mã " + rawCode + "!");
      } else {
        clearCouponMessage();
      }
      var input = document.getElementById("privateCouponInput") || document.getElementById("checkoutCouponInput");
      if (input) input.value = "";
      if (!(checkoutModal && checkoutModal.classList.contains("is-promo-sheet-open"))) {
        isPromoCollapseOpen = false;
      }

      var newFinalTotal = getCartTotal();
      renderCart();
      renderCheckoutSummary();
      updateCheckoutCouponSelection();
      renderCouponSectionUi();
      var bankAmtUpdated = document.getElementById("bankAmount");
      if (bankAmtUpdated) bankAmtUpdated.textContent = formatCurrency(newFinalTotal);
    } catch (err) {
      console.error("Lỗi áp mã:", err);
      showCouponMessage("Có lỗi khi kiểm tra mã. Vui lòng thử lại.", true);
    } finally {
      delete pendingCouponApplyPromises[rawCode];
    }
    })();
    pendingCouponApplyPromises[rawCode] = applyTask;
    return applyTask;
  }

  // Bind coupon box events and export functions for testing
  initCheckoutCouponBox();
  window.findBestEligibleCoupon = findBestEligibleCoupon;
  window.autoApplyBestCouponIfEligible = autoApplyBestCouponIfEligible;
  window.applyCheckoutCoupon = applyCheckoutCoupon;
  window.renderCouponSectionUi = renderCouponSectionUi;
  window.handleDeselectAppliedCoupon = handleDeselectAppliedCoupon;
  window.togglePromoCollapse = togglePromoCollapse;
  window.handleApplyPrivateCoupon = handleApplyPrivateCoupon;
  window.state = state;
  window.openCheckout = openCheckout;
  window.getCartSubtotal = getCartSubtotal;
  window.getCartTotal = getCartTotal;
  window.renderCart = renderCart;
  window.persistCart = persistCart;

  loadCheckoutCoupons();

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  // Khởi động Animation số chạy mượt mà
  // Khởi động Animation số chạy mượt mà
  function initStatsCounters() {
    // Kích hoạt animation nhấp nháy cho 11 thanh tháng ở Card 1
    var pills = document.querySelectorAll(".cost-pills-bar .cost-pill-item:not(.is-paid)");
    if (pills.length) {
      pills.forEach(function(pill, idx) {
        pill.classList.add("pill-glow");
        pill.style.animationDelay = (idx * 0.12) + "s";
      });
    }

    // Tự động tính thời gian hoạt động từ tháng 04/2023
    var startDate = new Date(2023, 3, 1); // 01/04/2023 (tháng 4, index 3)
    var nowDate = new Date();
    var targetYears = nowDate.getFullYear() - startDate.getFullYear();
    var targetMonths = nowDate.getMonth() - startDate.getMonth();
    if (targetMonths < 0) {
      targetYears -= 1;
      targetMonths += 12;
    }

    var statYearsEl = document.getElementById("statYears");
    var statMonthsEl = document.getElementById("statMonths");
    var statTotalFilesEl = document.getElementById("statTotalFiles");
    var statsSectionEl = document.querySelector(".stats-section");

    var hasAnimated = false;
    function runSmoothStatsReveal() {
      if (hasAnimated) return;
      hasAnimated = true;

      function getTargetFiles() {
        if (data.products && data.products.length > 0) return data.products.length;
        if (statTotalFilesEl) {
          var parsed = parseInt(statTotalFilesEl.getAttribute("data-target"), 10);
          if (parsed && !isNaN(parsed)) return parsed;
        }
        return 30;
      }
      var targetFiles = getTargetFiles();

      // Card fade-in nhẹ
      var cards = document.querySelectorAll(".stats-section .stat-card");
      cards.forEach(function(card, idx) {
        card.style.opacity = "0";
        card.style.transform = "translateY(8px)";
        card.style.transition = "opacity 0.4s ease, transform 0.4s ease";
        setTimeout(function() {
          card.style.opacity = "1";
          card.style.transform = "translateY(0)";
        }, idx * 80);
      });

      // Smooth count-up running on 60fps with ease-out cubic
      var startTime = null;
      var duration = 1400; // 1.4s chạy số mượt mà, lướt êm dần về đích

      function easeOutCubic(t) {
        return 1 - Math.pow(1 - t, 3);
      }

      function animateCounters(timestamp) {
        if (!startTime) startTime = timestamp;
        var progress = Math.min((timestamp - startTime) / duration, 1);
        var eased = easeOutCubic(progress);

        var currentYears = Math.round(eased * targetYears);
        var currentMonths = Math.round(eased * targetMonths);
        var currentFiles = Math.round(eased * targetFiles);

        if (statYearsEl) statYearsEl.textContent = String(currentYears);
        if (statMonthsEl) statMonthsEl.textContent = String(currentMonths);
        if (statTotalFilesEl) statTotalFilesEl.textContent = String(currentFiles);

        if (progress < 1) {
          requestAnimationFrame(animateCounters);
        } else {
          window.__statsAnimationFinished = true;
          if (statYearsEl) statYearsEl.textContent = String(targetYears);
          if (statMonthsEl) statMonthsEl.textContent = String(targetMonths);
          if (statTotalFilesEl) statTotalFilesEl.textContent = String(targetFiles);
        }
      }

      requestAnimationFrame(animateCounters);
    }

    if (statsSectionEl) {
      if ("IntersectionObserver" in window) {
        var obs = new IntersectionObserver(function(entries, observer) {
          entries.forEach(function(entry) {
            if (entry.isIntersecting) {
              runSmoothStatsReveal();
              observer.unobserve(entry.target);
            }
          });
        }, { threshold: 0.1 });
        obs.observe(statsSectionEl);
      } else {
        runSmoothStatsReveal();
      }
    }
  }
  // --- RETENTION POPUP (Đồng bộ trực tiếp từ Firestore coupons/TRIAN20) ---
  var RETENTION_COUPON = null;
  var retentionCouponPromise = null;

  function fetchRetentionCoupon(forceRefresh) {
    if (RETENTION_COUPON && !forceRefresh) return Promise.resolve(RETENTION_COUPON);
    if (retentionCouponPromise && !forceRefresh) return retentionCouponPromise;
    retentionCouponPromise = (async function() {
      try {
        var c = null;
        if (db && db.collection) {
          var docSnap = await db.collection("coupons").doc("TRIAN20").get();
          if (docSnap.exists) {
            c = docSnap.data();
            c.id = docSnap.id;
            c.code = String(c.code || docSnap.id).toUpperCase();
          } else {
            var qSnap = await db.collection("coupons").where("code", "==", "TRIAN20").limit(1).get();
            if (!qSnap.empty) {
              var fDoc = qSnap.docs[0];
              c = fDoc.data();
              c.id = fDoc.id;
              c.code = String(c.code || fDoc.id).toUpperCase();
            }
          }
        }
        if (c) {
          RETENTION_COUPON = c;
          return c;
        }
      } catch (err) {
        console.warn("Could not fetch TRIAN20 from Firestore:", err);
      }
      return RETENTION_COUPON;
    })();
    return retentionCouponPromise;
  }

  function formatRetentionLabel(coupon) {
    if (!coupon) return "";
    if (coupon.type === "fixed") return formatCurrency(coupon.value || 0);
    return String(Number(coupon.value || 0)) + "%";
  }

  function isRetentionCouponCurrentlyValid(coupon) {
    if (!coupon || coupon.is_active === false) return false;
    var today = getLocalDateKey();
    if (coupon.start_date && today < coupon.start_date) return false;
    if (coupon.end_date && today > coupon.end_date) return false;
    return true;
  }

  function isExitIntentSuppressed() {
    if (pendingAutoAddState && !pendingAutoAddState.handled) return true;
    if (cartDrawer && cartDrawer.classList.contains("is-open")) return true;
    if (detailModal && detailModal.classList.contains("is-open")) return true;
    if (checkoutModal && checkoutModal.classList.contains("is-open")) return true;
    if (authModal && authModal.classList.contains("is-open")) return true;
    if (bankPickerModal && bankPickerModal.classList.contains("is-open")) return true;
    if (document.body.classList.contains("checkout-page-open")) return true;
    if (document.body.classList.contains("cart-drawer-open")) return true;
    if (document.body.classList.contains("drawer-open")) return true;
    if (window.__lastDetailCloseTime && (Date.now() - window.__lastDetailCloseTime < 1500)) return true;
    if (window.__lastCheckoutTransitionTime && (Date.now() - window.__lastCheckoutTransitionTime < 3000)) return true;
    if (state.appliedCoupons && state.appliedCoupons.length > 0) return true;
    return false;
  }

  async function showExitIntentModal() {
    var modal = document.getElementById("exitIntentModal");
    if (!modal) return;
    if (isExitIntentSuppressed()) return;
    if (sessionStorage.getItem("filedilam_exit_intent_shown")) return;
    if (state.activeOrder && state.activeOrder.payment_status === "completed") return;

    var coupon = await fetchRetentionCoupon();
    if (!isRetentionCouponCurrentlyValid(coupon) || isExitIntentSuppressed() || sessionStorage.getItem("filedilam_exit_intent_shown")) {
      return;
    }

    var label = formatRetentionLabel(coupon);
    var titleEl = document.getElementById("exitIntentTitle");
    var descEl = document.getElementById("exitIntentDesc");
    var applyTextEl = document.getElementById("exitIntentApplyText");
    if (titleEl) titleEl.textContent = "Món quà tri ân: Giảm ngay " + label;
    if (descEl) {
      descEl.innerHTML = 'Dành riêng cho bạn lúc này: Nhận ngay mã tri ân <strong style="color: #059669; font-family: monospace; background: #f0fdf4; padding: 2px 6px; border-radius: 4px; border: 1px dashed #059669;">' + escapeHtml(coupon.code || "TRIAN20") + '</strong> giảm ' + escapeHtml(label) + ' để sở hữu file ngay hôm nay!';
    }
    if (applyTextEl) applyTextEl.textContent = "Áp mã tri ân " + label + " & Lấy QR ngay";

    modal.classList.remove("hidden");
    modal.classList.add("is-open");
    modal.style.setProperty("display", "flex", "important");
    modal.style.setProperty("z-index", "2000000", "important");
    modal.setAttribute("aria-hidden", "false");
    sessionStorage.setItem("filedilam_exit_intent_shown", "1");
  }

  function closeExitIntentModal() {
    var modal = document.getElementById("exitIntentModal");
    if (modal) {
      modal.classList.add("hidden");
      modal.classList.remove("is-open");
      modal.style.setProperty("display", "none", "important");
      modal.setAttribute("aria-hidden", "true");
    }
  }

  async function applyExitIntentDiscount() {
    closeExitIntentModal();
    // If cart is empty, auto-select product from detail view or first product
    if (!state.cart || !state.cart.length) {
      var prodId = state.selectedProductId || (data.products && data.products[0] ? data.products[0].id : null);
      if (prodId) {
        addToCart(prodId, { openDrawer: false });
      }
    }
    var coupon = await fetchRetentionCoupon(true);
    if (isRetentionCouponCurrentlyValid(coupon)) {
      var res = evaluateCoupon(coupon, getCartSubtotal());
      if (!res.error) {
        state.appliedCoupons = [coupon];
        state.appliedCoupon = coupon;
        invalidateActiveOrderOnCartOrCouponChange("Đã áp dụng mã " + coupon.code + "!");
        renderCart();
        updateCheckoutCouponSelection();
        showToast("Đã áp dụng mã " + coupon.code + ": Giảm " + formatRetentionLabel(coupon) + "!");
      } else {
        showToast(res.error);
      }
    }
    openCheckout();
  }

  function initExitIntentTriggers() {
    // 1. Desktop mouseleave (moving cursor to top address bar / tabs)
    document.addEventListener("mouseleave", function(e) {
      if (e.clientY <= 5 && !isExitIntentSuppressed() && !sessionStorage.getItem("filedilam_exit_intent_shown")) {
        showExitIntentModal();
      }
    });

    // 2. Mobile & Desktop: User switches app/tab (e.g. to TikTok) and returns ("quay lại")
    var lastHiddenTime = 0;
    document.addEventListener("visibilitychange", function() {
      if (document.visibilityState === "hidden") {
        lastHiddenTime = Date.now();
      } else if (document.visibilityState === "visible") {
        var timeAway = lastHiddenTime > 0 ? (Date.now() - lastHiddenTime) : 0;
        var fromTikTok = !!window.__openedTikTokDemo;
        window.__openedTikTokDemo = false;
        // User was away for at least 1 second (switched to TikTok/another app and returned)
        if ((timeAway >= 1000 || fromTikTok) && !isExitIntentSuppressed()) {
          if (!sessionStorage.getItem("filedilam_exit_intent_shown")) {
            setTimeout(function() {
              if (!isExitIntentSuppressed()) {
                showExitIntentModal();
              }
            }, 400);
          }
        }
      }
    });

    // 3. User taps "Xem video demo trên TikTok"
    document.addEventListener("click", function(e) {
      var tiktokLink = e.target.closest("a[href*='tiktok.com']");
      if (tiktokLink) {
        window.__openedTikTokDemo = true;
        // Reset flag so when returning to web, retention voucher is guaranteed to show
        sessionStorage.removeItem("filedilam_exit_intent_shown");
      }
    });

    // 4. Mobile Back Button (Popstate interception)
    try {
      setTimeout(function() {
        var hasDirectHash = !!parseProductDirectHash(window.location.hash);
        var isModalDetailOpen = detailModal && detailModal.classList.contains("is-open");
        var isCheckoutOpen = checkoutModal && checkoutModal.classList.contains("is-open");
        var isCheckoutUrl = window.location.hash === "#thanh-toan" || !!pendingAutoAddState;
        if (!hasDirectHash && !isModalDetailOpen && !isCheckoutOpen && !isCheckoutUrl && !sessionStorage.getItem("filedilam_exit_intent_shown") && window.history && window.history.pushState) {
          window.history.pushState({ filedilam_trap: true }, "");
          window.addEventListener("popstate", function(event) {
            var modal = document.getElementById("exitIntentModal");
            var isModalOpen = modal && modal.classList.contains("is-open");
            if (!isExitIntentSuppressed() && !sessionStorage.getItem("filedilam_exit_intent_shown") && !isModalOpen) {
              showExitIntentModal();
            }
          });
        }
      }, 1500);
    } catch(err) {}

    // 5. Click outside backdrop to close
    var exitModal = document.getElementById("exitIntentModal");
    if (exitModal) {
      exitModal.addEventListener("click", function(e) {
        if (e.target === exitModal) {
          closeExitIntentModal();
        }
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initStatsCounters);
  } else {
    setTimeout(initStatsCounters, 200);
  }
})();


