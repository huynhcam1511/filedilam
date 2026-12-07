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
        '.noel-flake{position:absolute;top:-20px;animation:noelSnowFall linear infinite;will-change:transform;}',
        '.noel-flake--dot{border-radius:50%;background:#ffffff;box-shadow:0 0 5px rgba(186,230,253,0.95),0 0 2px rgba(56,189,248,0.4);}',
        '.noel-flake--crystal{display:inline-flex;align-items:center;justify-content:center;color:#ffffff;filter:drop-shadow(0 0 4px rgba(125,211,252,0.85));}',
        '@keyframes noelSnowFall{0%{transform:translate3d(0,-12px,0) rotate(0deg);opacity:0;}12%{opacity:var(--flake-op,0.85);}88%{opacity:var(--flake-op,0.75);}100%{transform:translate3d(var(--flake-drift,22px),102vh,0) rotate(var(--flake-rot,180deg));opacity:0;}}',
        '@media (prefers-reduced-motion:reduce){.noel-snow-layer{display:none!important;}}'
      ].join('');
      document.head.appendChild(style);
    }

    // 2. Inject real snowy mountain background behind everything
    if (!document.getElementById('noelBgLayer')) {
      var bg = document.createElement('div');
      bg.className = 'noel-bg-layer';
      bg.id = 'noelBgLayer';
      bg.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(bg, document.body.firstChild);
    }

    // 3. Inject 20 varied-size snow dots + delicate SVG crystal snowflakes
    if (!document.getElementById('noelSnowLayer')) {
      var snow = document.createElement('div');
      snow.className = 'noel-snow-layer';
      snow.id = 'noelSnowLayer';
      snow.setAttribute('aria-hidden', 'true');
      var crystalSvg = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="22"/><line x1="3.34" y1="7" x2="20.66" y2="17"/><line x1="20.66" y1="7" x2="3.34" y2="17"/><polyline points="9 4.5 12 7 15 4.5"/><polyline points="9 19.5 12 17 15 19.5"/><polyline points="5.5 10.5 7.5 9.5 6.5 6.5"/><polyline points="18.5 13.5 16.5 14.5 17.5 17.5"/></svg>';
      var frag = document.createDocumentFragment();
      var seeds = [
        { x: 4, s: 2.5, t: 13, d: -2, drift: 18, op: 0.7, crystal: false },
        { x: 9, s: 11, t: 17, d: -6, drift: -26, op: 0.85, crystal: true },
        { x: 15, s: 4, t: 11, d: -1, drift: 14, op: 0.8, crystal: false },
        { x: 21, s: 3, t: 15, d: -9, drift: -15, op: 0.65, crystal: false },
        { x: 27, s: 13, t: 19, d: -4, drift: 28, op: 0.9, crystal: true },
        { x: 33, s: 2, t: 12, d: -7, drift: 12, op: 0.6, crystal: false },
        { x: 39, s: 5.5, t: 16, d: -11, drift: -22, op: 0.75, crystal: false },
        { x: 45, s: 9.5, t: 14, d: -3, drift: 20, op: 0.85, crystal: true },
        { x: 52, s: 3, t: 18, d: -8, drift: -16, op: 0.7, crystal: false },
        { x: 58, s: 4.5, t: 12.5, d: -5, drift: 24, op: 0.8, crystal: false },
        { x: 64, s: 12, t: 20, d: -12, drift: -28, op: 0.88, crystal: true },
        { x: 70, s: 2.5, t: 13.5, d: -2, drift: 15, op: 0.65, crystal: false },
        { x: 76, s: 6, t: 15.5, d: -10, drift: -18, op: 0.72, crystal: false },
        { x: 82, s: 10, t: 17.5, d: -6, drift: 22, op: 0.85, crystal: true },
        { x: 88, s: 3.5, t: 11.5, d: -4, drift: -14, op: 0.75, crystal: false },
        { x: 94, s: 5, t: 14.5, d: -7, drift: 19, op: 0.8, crystal: false },
        { x: 12, s: 2.5, t: 16.5, d: -13, drift: 16, op: 0.6, crystal: false },
        { x: 48, s: 3.5, t: 13, d: -14, drift: -12, op: 0.7, crystal: false },
        { x: 73, s: 8.5, t: 18.5, d: -1, drift: 25, op: 0.82, crystal: true },
        { x: 91, s: 2.5, t: 15, d: -9, drift: -20, op: 0.65, crystal: false }
      ];
      seeds.forEach(function(cfg, idx) {
        var f = document.createElement('span');
        f.className = 'noel-flake ' + (cfg.crystal ? 'noel-flake--crystal' : 'noel-flake--dot');
        f.style.width = cfg.s + 'px';
        f.style.height = cfg.s + 'px';
        f.style.left = cfg.x + '%';
        f.style.animationDuration = cfg.t + 's';
        f.style.animationDelay = cfg.d + 's';
        f.style.setProperty('--flake-drift', cfg.drift + 'px');
        f.style.setProperty('--flake-op', String(cfg.op));
        f.style.setProperty('--flake-rot', (cfg.crystal ? ((idx % 2 === 0 ? 1 : -1) * 240) : 0) + 'deg');
        if (cfg.crystal) {
          f.innerHTML = crystalSvg;
        } else if (cfg.s >= 5) {
          f.style.filter = 'blur(0.7px)';
        }
        frag.appendChild(f);
      });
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
