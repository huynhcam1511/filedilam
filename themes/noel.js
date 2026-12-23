// Standalone Noel Frost & Bling-Bling Theme (auto-active through 2026-12-25)
(function initNoelThemePlugin() {
  try {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    var d = String(now.getDate()).padStart(2, '0');
    var todayKey = y + '-' + m + '-' + d;
    if (todayKey > '2026-12-25') return;

    // 1. Inject Frost & Bling-Bling CSS (Snow sits strictly BEHIND all opaque text/product/checkout cards)
    if (!document.getElementById('noelThemeStyle')) {
      var style = document.createElement('style');
      style.id = 'noelThemeStyle';
      style.textContent = [
        '.noel-bg-layer{position:fixed;top:0;left:0;width:100%;height:100lvh;z-index:0;pointer-events:none;background:url("./assets/noel-bg.jpg") center top / cover no-repeat;opacity:0.22;}',
        '.noel-bg-layer::after{content:"";position:absolute;inset:0;background:transparent;}',
        'body{background:transparent!important;}',

        // Global & modal-scoped snow layers sit between frost background (z-index:0) and content cards (z-index:2+)
        '.noel-snow-layer{position:fixed;inset:0;z-index:1;pointer-events:none;overflow:hidden;}',

        // Transparent structural wrappers do NOT establish a z-index stacking context so cards inside them can rise above z-index:1 snow
        '#catalog,#catalog.catalog-section-wrap,main,#detailModal .detail-fullpage-card,#detailModal .detail-modal-body,#checkoutModal .checkout-card,#checkoutModal .checkout-modal-body-split{background:transparent!important;}',
        '#detailModal .detail-fullpage-card,#checkoutModal .checkout-card{position:relative;z-index:2;}',

        // Fullscreen modals get their own frost background (z-index:0) and dedicated snow layer (z-index:1)
        '#detailModal.modal-backdrop.detail-modal-backdrop,#checkoutModal.checkout-page{background:#ffffff!important;}',
        '#detailModal.modal-backdrop.detail-modal-backdrop::before,#checkoutModal.checkout-page::before{content:"";position:fixed;inset:0;background:url("./assets/noel-bg.jpg") center top / cover no-repeat;opacity:0.22;pointer-events:none;z-index:0;}',

        // Product cards & category chips: 100% solid opaque surfaces above snow
        '#catalog .horizontal-filter-row,#catalog .category-list-horizontal{position:relative;z-index:2;}',
        '#catalog .product-card,#detailModal .product-card,#checkoutModal .product-card{position:relative;z-index:2;background:#ffffff!important;border:none!important;border-radius:12px!important;padding:0!important;overflow:hidden!important;}',
        '#catalog .product-thumb,#detailModal .product-thumb,#checkoutModal .product-thumb{border:none!important;border-radius:12px 12px 0 0!important;}',
        '#catalog .product-info,#detailModal .product-info,#checkoutModal .product-info{padding:8px 10px 10px!important;}',

        // Headers, footers, checkout cards, detail cards & subpage text cards: 100% solid white (#ffffff) above snow
        '.top-nav{position:fixed!important;top:0!important;left:0!important;right:0!important;z-index:60!important;background:#ffffff!important;}',
        'footer,footer.footer,#checkoutModal .checkout-form-card,#checkoutModal .checkout-qr-card,#checkoutModal .checkout-summary-card,#checkoutModal .checkout-related-section,#detailModal .detail-related-section,#detailModal .checkout-delivery,.faq-container,.faq-page-wrap,.custom-page-main,.custom-hero-banner,.problem-card,.process-item-card,.custom-bottom-banner,.policy-content-wrap,.policy-sidebar,main#app>section,main#app>div{position:relative;z-index:2;}',
        'footer.footer,#checkoutModal .checkout-form-card,#checkoutModal .checkout-qr-card,#checkoutModal .checkout-related-section,.faq-container,.custom-page-main,.policy-content-wrap,.policy-sidebar{background:#ffffff!important;}',
        '.custom-container .section-title-wrap{position:relative;z-index:2;}',
        '#detailModal .checkout-delivery{background:#ffffff!important;border-radius:20px!important;}',
        '.policy-content-wrap,.policy-sidebar{border-radius:16px;padding:24px;border:none!important;}',
        '#detailModal .detail-fullpage-layout{position:relative;z-index:2;background:#ffffff!important;border:none!important;border-radius:20px!important;padding:24px 32px 40px!important;margin-top:12px!important;margin-bottom:24px!important;}',
        '#detailModal .detail-related-section{background:#ffffff!important;border-radius:20px!important;}',
        '#checkoutModal .checkout-summary-card{background:#ffffff!important;border:none!important;border-radius:16px!important;padding:24px!important;}',
        '.faq-page-wrap{background:#ffffff!important;border:none!important;border-radius:20px!important;margin-top:24px!important;margin-bottom:40px!important;padding:40px 36px 56px!important;}',
        '@media(max-width:768px){#detailModal .detail-fullpage-layout{border-radius:0!important;padding:0 0 104px!important;margin-top:0!important;background:#ffffff!important;}#checkoutModal .checkout-summary-card{padding:18px 16px!important;}.faq-page-wrap{border-radius:16px!important;margin:12px 12px 32px!important;padding:24px 18px 36px!important;}}',

        // Snowflake & sparkle visuals (unchanged motifs, colors & animations)
        '.noel-flake{position:absolute;top:-24px;display:inline-flex;align-items:center;justify-content:center;animation:noelSnowFall linear infinite;will-change:transform,opacity;}',
        '.noel-flake--crystal{color:#7dd3fc;filter:drop-shadow(0 0 4px rgba(56,189,248,0.45));}',
        '.noel-flake--bling{color:#38bdf8;filter:drop-shadow(0 0 5px rgba(125,211,252,0.85));animation:noelSnowFall linear infinite,noelBlingTwinkle 2.2s ease-in-out infinite;}',
        '@keyframes noelSnowFall{0%{transform:translate3d(0,-14px,0) rotate(0deg);opacity:0;}12%{opacity:var(--flake-op,0.75);}88%{opacity:var(--flake-op,0.65);}100%{transform:translate3d(var(--flake-drift,22px),102vh,0) rotate(var(--flake-rot,180deg));opacity:0;}}',
        '@keyframes noelBlingTwinkle{0%,100%{filter:drop-shadow(0 0 2px rgba(125,211,252,0.4));}50%{filter:drop-shadow(0 0 8px rgba(56,189,248,0.95));}}',
        '@media (prefers-reduced-motion:reduce){.noel-snow-layer{display:none!important;}}'
      ].join('');
      document.head.appendChild(style);
    }

    // 2. Inject subtle icy-frost atmosphere behind everything
    if (!document.getElementById('noelBgLayer')) {
      var bg = document.createElement('div');
      bg.className = 'noel-bg-layer';
      bg.id = 'noelBgLayer';
      bg.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(bg, document.body.firstChild);
    }

    // 3. Build SVG crystal snowflakes + 4-point bling-bling sparkles layer
    var motifMap = {
      crystal: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="22"/><line x1="3.34" y1="7" x2="20.66" y2="17"/><line x1="20.66" y1="7" x2="3.34" y2="17"/><polyline points="9 4.5 12 7 15 4.5"/><polyline points="9 19.5 12 17 15 19.5"/><polyline points="5.5 10.5 7.5 9.5 6.5 6.5"/><polyline points="18.5 13.5 16.5 14.5 17.5 17.5"/></svg>',
      crystalDot: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><line x1="12" y1="4" x2="12" y2="20"/><line x1="5" y1="8" x2="19" y2="16"/><line x1="19" y1="8" x2="5" y2="16"/><circle cx="12" cy="3" r="1.3" fill="currentColor"/><circle cx="12" cy="21" r="1.3" fill="currentColor"/><circle cx="4.2" cy="7.5" r="1.3" fill="currentColor"/><circle cx="19.8" cy="16.5" r="1.3" fill="currentColor"/><circle cx="19.8" cy="7.5" r="1.3" fill="currentColor"/><circle cx="4.2" cy="16.5" r="1.3" fill="currentColor"/></svg>',
      octagram: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="4.9" y1="4.9" x2="19.1" y2="19.1"/><line x1="19.1" y1="4.9" x2="4.9" y2="19.1"/></svg>',
      star: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><line x1="4.2" y1="7.5" x2="19.8" y2="16.5"/><line x1="19.8" y1="7.5" x2="4.2" y2="16.5"/></svg>',
      star5: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><polygon points="12 2 14.9 8.6 22 9.3 16.6 14 18.2 21 12 17.3 5.8 21 7.4 14 2 9.3 9.1 8.6 12 2"/></svg>',
      bling: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M12 1L14.4 9.6L23 12L14.4 14.4L12 23L9.6 14.4L1 12L9.6 9.6L12 1Z"/></svg>',
      crossSparkle: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>',
      diamondOutline: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><polygon points="12 3 21 12 12 21 3 12"/></svg>',
      iceRing: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/></svg>',
      pineNeedle: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="4" x2="12" y2="20"/><polyline points="7 9 12 5 17 9"/><polyline points="6 14 12 9.5 18 14"/></svg>',
      ornament: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 4h4"/><line x1="12" y1="2" x2="12" y2="4"/><circle cx="12" cy="13" r="7"/></svg>',
      cluster: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><circle cx="12" cy="6" r="2.2"/><circle cx="7" cy="15" r="2.2"/><circle cx="17" cy="15" r="2.2"/></svg>',
      cluster4: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="12" cy="19" r="2"/><circle cx="5" cy="12" r="2"/></svg>',
      dot: '<svg viewBox="0 0 12 12" width="100%" height="100%" fill="currentColor"><circle cx="6" cy="6" r="4"/></svg>',
      bokehSoft: '<svg viewBox="0 0 16 16" width="100%" height="100%" fill="currentColor"><circle cx="8" cy="8" r="6"/></svg>'
    };
    var seeds = [
      { x: 4, s: 10, t: 15, d: -2, drift: 18, op: 0.55, kind: 'crystal' },
      { x: 9, s: 7, t: 13, d: -6, drift: -16, op: 0.7, kind: 'bling' },
      { x: 14, s: 11, t: 18, d: -1, drift: 24, op: 0.6, kind: 'crystalDot' },
      { x: 19, s: 8, t: 14, d: -9, drift: -14, op: 0.65, kind: 'diamondOutline' },
      { x: 24, s: 9, t: 19, d: -4, drift: 26, op: 0.6, kind: 'octagram' },
      { x: 29, s: 5, t: 12, d: -7, drift: 12, op: 0.65, kind: 'dot' },
      { x: 34, s: 8, t: 16, d: -11, drift: -22, op: 0.65, kind: 'star5' },
      { x: 39, s: 9, t: 14, d: -3, drift: 20, op: 0.7, kind: 'crossSparkle' },
      { x: 44, s: 7, t: 18, d: -8, drift: -16, op: 0.55, kind: 'iceRing' },
      { x: 49, s: 10, t: 12.5, d: -5, drift: 24, op: 0.6, kind: 'pineNeedle' },
      { x: 54, s: 9, t: 20, d: -12, drift: -28, op: 0.6, kind: 'ornament' },
      { x: 59, s: 8, t: 13.5, d: -2, drift: 15, op: 0.68, kind: 'cluster4' },
      { x: 64, s: 10, t: 16, d: -10, drift: -18, op: 0.45, kind: 'bokehSoft' },
      { x: 69, s: 8, t: 17.5, d: -6, drift: 22, op: 0.72, kind: 'bling' },
      { x: 74, s: 9, t: 13, d: -4, drift: -14, op: 0.6, kind: 'cluster' },
      { x: 79, s: 10, t: 15, d: -7, drift: 16, op: 0.62, kind: 'star' },
      { x: 85, s: 8, t: 16.5, d: -13, drift: -18, op: 0.6, kind: 'diamondOutline' },
      { x: 91, s: 11, t: 14.5, d: -3, drift: 20, op: 0.58, kind: 'crystalDot' },
      { x: 96, s: 7, t: 18.5, d: -9, drift: -14, op: 0.7, kind: 'crossSparkle' }
    ];

    function buildSnowLayer(layerId) {
      var snow = document.createElement('div');
      snow.className = 'noel-snow-layer';
      if (layerId) snow.id = layerId;
      snow.setAttribute('aria-hidden', 'true');
      var frag = document.createDocumentFragment();
      seeds.forEach(function(cfg, idx) {
        var f = document.createElement('span');
        var isBling = cfg.kind === 'bling' || cfg.kind === 'star' || cfg.kind === 'octagram' || cfg.kind === 'crossSparkle' || cfg.kind === 'star5';
        f.className = 'noel-flake ' + (isBling ? 'noel-flake--bling' : 'noel-flake--crystal');
        f.style.width = cfg.s + 'px';
        f.style.height = cfg.s + 'px';
        f.style.left = cfg.x + '%';
        f.style.animationDuration = cfg.t + 's';
        f.style.animationDelay = cfg.d + 's';
        f.style.setProperty('--flake-drift', cfg.drift + 'px');
        f.style.setProperty('--flake-op', String(cfg.op));
        f.style.setProperty('--flake-rot', ((idx % 2 === 0 ? 1 : -1) * 220) + 'deg');
        if (cfg.kind === 'bokehSoft') f.style.filter = 'blur(1.4px)';
        f.innerHTML = motifMap[cfg.kind] || motifMap.crystal;
        frag.appendChild(f);
      });
      snow.appendChild(frag);
      return snow;
    }

    // Main page snow layer (behind all page cards)
    if (!document.getElementById('noelSnowLayer')) {
      document.body.appendChild(buildSnowLayer('noelSnowLayer'));
    }

    // Dedicated snow layers inside fullscreen modals (#detailModal & #checkoutModal)
    // so snow still falls on their icy backgrounds while staying strictly behind their white content cards
    var detailModalEl = document.getElementById('detailModal');
    if (detailModalEl && !document.getElementById('noelSnowLayerDetail')) {
      detailModalEl.insertBefore(buildSnowLayer('noelSnowLayerDetail'), detailModalEl.firstChild);
    }
    var checkoutModalEl = document.getElementById('checkoutModal');
    if (checkoutModalEl && !document.getElementById('noelSnowLayerCheckout')) {
      checkoutModalEl.insertBefore(buildSnowLayer('noelSnowLayerCheckout'), checkoutModalEl.firstChild);
    }

    // 4. Register NOEL25 voucher (25% off, max 20k, single files only, expires 2026-12-25)
    if (typeof cachedActiveCoupons !== 'undefined' && Array.isArray(cachedActiveCoupons)) {
      var hasNoel = cachedActiveCoupons.some(function(c) {
        return c && String(c.code || c.id || '').toUpperCase() === 'NOEL25';
      });
      if (!hasNoel) {
        cachedActiveCoupons.push({
          id: 'NOEL25',
          code: 'NOEL25',
          type: 'percent',
          value: 25,
          max_discount: 20000,
          min_order: 0,
          scope: 'all',
          start_date: '2026-12-01',
          end_date: '2026-12-25',
          is_active: true,
          is_public: true,
          description: 'Ưu đãi Noel giảm 25% tối đa 20.000đ (không áp dụng Combo)'
        });
      }
    }
  } catch (e) {}
})();
