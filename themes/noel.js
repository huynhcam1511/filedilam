// Standalone Noel Frost & Bling-Bling Theme (auto-active through 2026-12-25)
(function initNoelThemePlugin() {
  try {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    var d = String(now.getDate()).padStart(2, '0');
    var todayKey = y + '-' + m + '-' + d;
    if (todayKey > '2026-12-25') return;

    // 1. Inject Frost & Bling-Bling CSS
    if (!document.getElementById('noelThemeStyle')) {
      var style = document.createElement('style');
      style.id = 'noelThemeStyle';
      style.textContent = [
        '.noel-bg-layer{position:fixed;inset:0;z-index:9989;pointer-events:none;background:radial-gradient(ellipse 80% 45% at 50% 0%,rgba(186,230,253,0.22) 0%,rgba(224,242,254,0.08) 55%,transparent 100%),radial-gradient(ellipse 65% 35% at 15% 100%,rgba(167,243,208,0.16) 0%,transparent 70%),radial-gradient(ellipse 65% 35% at 85% 100%,rgba(186,230,253,0.18) 0%,transparent 70%);}',
        '.noel-bg-layer::after{content:"";position:absolute;inset:0;opacity:0.08;background-image:url("data:image/svg+xml,%3Csvg viewBox=\'0 0 180 180\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'g\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.85\' numOctaves=\'2\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23g)\' opacity=\'0.9\'/%3E%3C/svg%3E");background-size:180px 180px;}',
        '.noel-snow-layer{position:fixed;inset:0;z-index:9990;pointer-events:none;overflow:hidden;}',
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

    // 3. Inject 18 SVG crystal snowflakes + 4-point bling-bling sparkles (no plain round dots)
    if (!document.getElementById('noelSnowLayer')) {
      var snow = document.createElement('div');
      snow.className = 'noel-snow-layer';
      snow.id = 'noelSnowLayer';
      snow.setAttribute('aria-hidden', 'true');
      var crystalSvg = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="22"/><line x1="3.34" y1="7" x2="20.66" y2="17"/><line x1="20.66" y1="7" x2="3.34" y2="17"/><polyline points="9 4.5 12 7 15 4.5"/><polyline points="9 19.5 12 17 15 19.5"/><polyline points="5.5 10.5 7.5 9.5 6.5 6.5"/><polyline points="18.5 13.5 16.5 14.5 17.5 17.5"/></svg>';
      var blingSvg = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M12 1L14.4 9.6L23 12L14.4 14.4L12 23L9.6 14.4L1 12L9.6 9.6L12 1Z"/></svg>';
      var frag = document.createDocumentFragment();
      var seeds = [
        { x: 5, s: 10, t: 15, d: -2, drift: 18, op: 0.55, bling: false },
        { x: 11, s: 8, t: 13, d: -6, drift: -16, op: 0.7, bling: true },
        { x: 17, s: 14, t: 18, d: -1, drift: 24, op: 0.65, bling: false },
        { x: 23, s: 7, t: 14, d: -9, drift: -14, op: 0.65, bling: true },
        { x: 29, s: 12, t: 19, d: -4, drift: 26, op: 0.6, bling: false },
        { x: 35, s: 9, t: 12, d: -7, drift: 12, op: 0.72, bling: true },
        { x: 42, s: 15, t: 17, d: -11, drift: -22, op: 0.58, bling: false },
        { x: 48, s: 7, t: 14, d: -3, drift: 20, op: 0.75, bling: true },
        { x: 55, s: 11, t: 18, d: -8, drift: -16, op: 0.62, bling: false },
        { x: 61, s: 8, t: 12.5, d: -5, drift: 24, op: 0.7, bling: true },
        { x: 67, s: 13, t: 20, d: -12, drift: -28, op: 0.6, bling: false },
        { x: 73, s: 7, t: 13.5, d: -2, drift: 15, op: 0.68, bling: true },
        { x: 79, s: 14, t: 16, d: -10, drift: -18, op: 0.55, bling: false },
        { x: 85, s: 9, t: 17.5, d: -6, drift: 22, op: 0.72, bling: true },
        { x: 91, s: 11, t: 13, d: -4, drift: -14, op: 0.6, bling: false },
        { x: 96, s: 8, t: 15, d: -7, drift: 16, op: 0.7, bling: true }
      ];
      seeds.forEach(function(cfg, idx) {
        var f = document.createElement('span');
        f.className = 'noel-flake ' + (cfg.bling ? 'noel-flake--bling' : 'noel-flake--crystal');
        f.style.width = cfg.s + 'px';
        f.style.height = cfg.s + 'px';
        f.style.left = cfg.x + '%';
        f.style.animationDuration = cfg.t + 's';
        f.style.animationDelay = cfg.d + 's';
        f.style.setProperty('--flake-drift', cfg.drift + 'px');
        f.style.setProperty('--flake-op', String(cfg.op));
        f.style.setProperty('--flake-rot', ((idx % 2 === 0 ? 1 : -1) * 220) + 'deg');
        f.innerHTML = cfg.bling ? blingSvg : crystalSvg;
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
