export function resolveBiPalette(shopBrand = null) {
  let cssPrimary = '';
  if (
    typeof document !== 'undefined' &&
    document.documentElement &&
    typeof getComputedStyle === 'function'
  ) {
    try {
      cssPrimary = String(
        getComputedStyle(document.documentElement).getPropertyValue('--fdl-primary') || ''
      ).trim();
    } catch {}
  }

  const primary =
    cssPrimary ||
    (shopBrand?.themeId && !String(shopBrand.themeId).startsWith('custom:#')
      ? ''
      : '') ||
    '#334155';

  return {
    primary,
    navy: '#1e293b',
    slateDark: '#334155',
    slateMid: '#64748b',
    slateSoft: '#94a3b8',
    slateMuted: '#cbd5e1',
    slateTrack: '#f1f5f9',
    danger: '#e11d48',
    dangerSoft: '#fecdd3',
    amber: '#d97706',
  };
}

export function baseBiTooltip(overrides = {}) {
  return {
    trigger: 'axis',
    backgroundColor: '#0f172a',
    borderWidth: 0,
    textStyle: { color: '#ffffff', fontSize: 11 },
    ...overrides,
  };
}

export function cleanAxisLine() {
  return { lineStyle: { color: '#e2e8f0' } };
}
