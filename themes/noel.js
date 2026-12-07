// Standalone Noel Seasonal Theme (auto-active through 2026-12-25)
(function initNoelThemePlugin() {
  try {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    var d = String(now.getDate()).padStart(2, '0');
    var todayKey = y + '-' + m + '-' + d;
    if (todayKey > '2026-12-25') return;

    // 1. Inject scoped Noel CSS
    if (!document.getElementById('noelThemeStyle')) {
      var style = document.createElement('style');
      style.id = 'noelThemeStyle';
      style.textContent = [
        '.noel-bg-layer{position:fixed;inset:0;z-index:0;pointer-events:none;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;opacity:0.045;}',
        '.noel-bg-layer svg{width:100%;max-width:1600px;height:auto;display:block;}',
        '.noel-snow-layer{position:fixed;inset:0;z-index:9990;pointer-events:none;overflow:hidden;}',
        '.noel-flake{position:absolute;top:-12px;width:4px;height:4px;border-radius:50%;background:rgba(148,163,184,0.55);box-shadow:0 0 4px rgba(255,255,255,0.8);animation:noelSnowFall linear infinite;will-change:transform;}',
        '@keyframes noelSnowFall{0%{transform:translate3d(0,-10px,0);opacity:0;}10%{opacity:0.55;}90%{opacity:0.45;}100%{transform:translate3d(24px,102vh,0);opacity:0;}}',
        '@media (prefers-reduced-motion:reduce){.noel-snow-layer{display:none!important;}}'
      ].join('');
      document.head.appendChild(style);
    }

    // 2. Inject minimalist snow-mountain & pine silhouette behind everything
    if (!document.getElementById('noelBgLayer')) {
      var bg = document.createElement('div');
      bg.className = 'noel-bg-layer';
      bg.id = 'noelBgLayer';
      bg.setAttribute('aria-hidden', 'true');
      bg.innerHTML = '<svg viewBox="0 0 1440 260" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M0 260L180 130L340 210L560 70L760 190L980 95L1200 200L1440 110V260H0Z" fill="#059669"/><path d="M0 260L260 165L460 230L720 120L960 225L1240 145L1440 215V260H0Z" fill="#334155"/><path d="M110 260L128 195L146 260H110ZM155 260L170 210L185 260H155ZM1250 260L1270 185L1290 260H1250ZM1300 260L1316 205L1332 260H1300Z" fill="#047857"/></svg>';
      document.body.insertBefore(bg, document.body.firstChild);
    }

    // 3. Inject 18 sparse, lightweight snowflakes
    if (!document.getElementById('noelSnowLayer')) {
      var snow = document.createElement('div');
      snow.className = 'noel-snow-layer';
      snow.id = 'noelSnowLayer';
      snow.setAttribute('aria-hidden', 'true');
      var frag = document.createDocumentFragment();
      for (var i = 0; i < 18; i++) {
        var f = document.createElement('span');
        f.className = 'noel-flake';
        var size = (3 + (i % 3)) + 'px';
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
