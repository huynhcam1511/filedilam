// Standalone Noel Frost Theme (auto-active through 2026-12-25)
(function initNoelThemePlugin() {
  try {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    var d = String(now.getDate()).padStart(2, '0');
    var todayKey = y + '-' + m + '-' + d;
    if (todayKey > '2026-12-25') return;

    // 1. Inject Frost / Icy Winter CSS
    if (!document.getElementById('noelThemeStyle')) {
      var style = document.createElement('style');
      style.id = 'noelThemeStyle';
      style.textContent = [
        '.noel-bg-layer{position:fixed;inset:0;z-index:0;pointer-events:none;background:radial-gradient(ellipse 80% 45% at 50% 0%,rgba(224,242,254,0.45) 0%,rgba(240,249,255,0.18) 55%,transparent 100%),radial-gradient(ellipse 65% 35% at 15% 100%,rgba(209,250,229,0.28) 0%,transparent 70%),radial-gradient(ellipse 65% 35% at 85% 100%,rgba(224,242,254,0.32) 0%,transparent 70%);}',
        '.noel-snow-layer{position:fixed;inset:0;z-index:9990;pointer-events:none;overflow:hidden;}',
        '.noel-flake{position:absolute;top:-14px;border-radius:50%;background:#ffffff;box-shadow:0 0 6px rgba(186,230,253,0.95),0 0 2px rgba(56,189,248,0.45);animation:noelSnowFall linear infinite;will-change:transform;}',
        '@keyframes noelSnowFall{0%{transform:translate3d(0,-10px,0);opacity:0;}12%{opacity:0.92;}88%{opacity:0.8;}100%{transform:translate3d(20px,102vh,0);opacity:0;}}',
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

    // 3. Inject 18 bright white/icy-blue frost snowflakes
    if (!document.getElementById('noelSnowLayer')) {
      var snow = document.createElement('div');
      snow.className = 'noel-snow-layer';
      snow.id = 'noelSnowLayer';
      snow.setAttribute('aria-hidden', 'true');
      var frag = document.createDocumentFragment();
      for (var i = 0; i < 18; i++) {
        var f = document.createElement('span');
        f.className = 'noel-flake';
        var size = (4 + (i % 3) * 1.5) + 'px';
        f.style.width = size;
        f.style.height = size;
        f.style.left = ((i * 5.7 + (i % 3) * 2.1) % 98).toFixed(1) + '%';
        f.style.animationDuration = (12 + (i % 7) * 1.4).toFixed(1) + 's';
        f.style.animationDelay = (-1 * ((i * 1.3) % 14)).toFixed(1) + 's';
        frag.appendChild(f);
      }
      snow.appendChild(frag);
      document.body.appendChild(snow);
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
