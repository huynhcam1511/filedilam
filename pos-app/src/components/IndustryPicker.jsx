import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, PenLine, Search, X } from 'lucide-react';
import {
  INDUSTRY_CATEGORIES_L1,
  INDUSTRY_CATEGORIES_L1_MAP,
  INDUSTRY_CATALOG_L2,
  INDUSTRY_CATALOG_L2_MAP,
  LEGACY_INDUSTRY_ALIAS,
  UI_MERGED_INDUSTRY_ALIAS,
  getL2IndustriesByL1,
  resolveIndustryPreset,
} from '../services/industryPresets';

function normalizeVi(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function parseIndustryValue(val, customName = '') {
  const clean = String(val || '').trim().toLowerCase();
  const hasCustomText = Boolean(String(customName || '').trim());

  if (clean === 'custom' || (!clean && hasCustomText)) {
    return { mode: 'custom', l1Id: null, l2Id: null, selectedId: 'custom' };
  }
  if (INDUSTRY_CATALOG_L2_MAP[clean]) {
    const l2 = INDUSTRY_CATALOG_L2_MAP[clean];
    return { mode: 'l2', l1Id: l2.l1Id, l2Id: l2.id, selectedId: l2.id };
  }
  if (INDUSTRY_CATEGORIES_L1_MAP[clean]) {
    return { mode: 'l1', l1Id: clean, l2Id: null, selectedId: clean };
  }
  if (UI_MERGED_INDUSTRY_ALIAS[clean] && INDUSTRY_CATEGORIES_L1_MAP[UI_MERGED_INDUSTRY_ALIAS[clean]]) {
    const mapped = UI_MERGED_INDUSTRY_ALIAS[clean];
    return { mode: 'l1', l1Id: mapped, l2Id: null, selectedId: mapped };
  }
  const legacyTarget = LEGACY_INDUSTRY_ALIAS[clean];
  if (legacyTarget) {
    if (INDUSTRY_CATALOG_L2_MAP[legacyTarget]) {
      const l2 = INDUSTRY_CATALOG_L2_MAP[legacyTarget];
      return { mode: 'l2', l1Id: l2.l1Id, l2Id: l2.id, selectedId: l2.id };
    }
    if (INDUSTRY_CATEGORIES_L1_MAP[legacyTarget]) {
      return { mode: 'l1', l1Id: legacyTarget, l2Id: null, selectedId: legacyTarget };
    }
    if (
      UI_MERGED_INDUSTRY_ALIAS[legacyTarget] &&
      INDUSTRY_CATEGORIES_L1_MAP[UI_MERGED_INDUSTRY_ALIAS[legacyTarget]]
    ) {
      const mapped = UI_MERGED_INDUSTRY_ALIAS[legacyTarget];
      return { mode: 'l1', l1Id: mapped, l2Id: null, selectedId: mapped };
    }
  }
  return { mode: 'none', l1Id: null, l2Id: null, selectedId: '' };
}

export default function IndustryPicker({
  value,
  customName = '',
  onChange,
  onCustomNameChange,
  visibleIndustryIds = null,
  compact = false,
  disabled = false,
}) {
  const parsed = useMemo(() => parseIndustryValue(value, customName), [value, customName]);

  const [query, setQuery] = useState('');
  const [browseL1Id, setBrowseL1Id] = useState(() =>
    parsed.mode === 'l2' ? parsed.l1Id : null
  );
  const [customMode, setCustomMode] = useState(() => parsed.mode === 'custom');
  const [localCustomName, setLocalCustomName] = useState(customName || '');

  useEffect(() => {
    setLocalCustomName(customName || '');
  }, [customName]);

  useEffect(() => {
    if (parsed.mode === 'custom') {
      setCustomMode(true);
      setBrowseL1Id(null);
    } else if (parsed.mode === 'l2') {
      setCustomMode(false);
      setBrowseL1Id(parsed.l1Id);
    } else {
      setCustomMode(false);
      setBrowseL1Id(null);
    }
  }, [value, parsed.mode, parsed.l1Id]);

  const visibleL1Set = useMemo(() => {
    if (Array.isArray(visibleIndustryIds)) {
      return new Set(visibleIndustryIds);
    }
    const catalogIndustries =
      typeof window !== 'undefined' &&
      window.FILEDILAM_SHARED_CATALOG &&
      Array.isArray(window.FILEDILAM_SHARED_CATALOG.industries)
        ? window.FILEDILAM_SHARED_CATALOG.industries
        : null;
    if (catalogIndustries) {
      return new Set(
        catalogIndustries
          .filter((ind) => ind && ind.id && ind.readyForOnboarding === true)
          .map((ind) => ind.id)
      );
    }
    return new Set(
      INDUSTRY_CATEGORIES_L1.filter((l1) => l1.readyForOnboarding === true).map((l1) => l1.id)
    );
  }, [visibleIndustryIds]);

  const indexedL1 = useMemo(
    () =>
      INDUSTRY_CATEGORIES_L1.filter((l1) => visibleL1Set.has(l1.id)).map((l1) => ({
        ...l1,
        l2Count: getL2IndustriesByL1(l1.id).length,
        _normName: normalizeVi(l1.name),
        _normDesc: normalizeVi(l1.shortDesc),
      })),
    [visibleL1Set]
  );

  const indexedL2 = useMemo(
    () =>
      INDUSTRY_CATALOG_L2.filter((l2) => visibleL1Set.has(l2.l1Id)).map((l2) => {
        const parent = INDUSTRY_CATEGORIES_L1_MAP[l2.l1Id];
        return {
          ...l2,
          l1Name: parent?.name || '',
          _normName: normalizeVi(l2.name),
          _normKeywords: normalizeVi(l2.keywords),
          _normL1Name: normalizeVi(parent?.name || ''),
        };
      }),
    [visibleL1Set]
  );

  const normalizedQuery = normalizeVi(query);
  const isSearching = normalizedQuery.length > 0;

  const searchResults = useMemo(() => {
    if (!isSearching) return [];
    return indexedL2.filter(
      (item) =>
        item._normName.includes(normalizedQuery) ||
        item._normKeywords.includes(normalizedQuery) ||
        item._normL1Name.includes(normalizedQuery)
    );
  }, [indexedL2, isSearching, normalizedQuery]);

  const activeL1 =
    browseL1Id && visibleL1Set.has(browseL1Id)
      ? INDUSTRY_CATEGORIES_L1_MAP[browseL1Id]
      : null;
  const activeL2List = useMemo(
    () => (browseL1Id ? getL2IndustriesByL1(browseL1Id) : []),
    [browseL1Id]
  );

  const listMaxHeightClass = compact ? 'max-h-60' : 'max-h-[420px]';

  const handleSelectL2 = (l2) => {
    setCustomMode(false);
    setLocalCustomName('');
    onCustomNameChange?.('');
    onChange?.(l2.id, {
      l1Id: l2.l1Id,
      l2Id: l2.id,
      name: l2.name,
      preset: resolveIndustryPreset(l2.id),
      isCustom: false,
      customIndustryName: '',
    });
  };

  const emitCustomChange = (nextRaw) => {
    const cleanVal = String(nextRaw || '').trim();
    const preset = resolveIndustryPreset('custom', cleanVal);
    onCustomNameChange?.(nextRaw);
    onChange?.('custom', {
      l1Id: 'retail_fnb',
      l2Id: null,
      name: cleanVal,
      preset,
      isCustom: true,
      customIndustryName: nextRaw,
    });
  };

  const handleOpenCustom = (prefill = '') => {
    const nextVal = prefill || localCustomName || '';
    setQuery('');
    setBrowseL1Id(null);
    setCustomMode(true);
    setLocalCustomName(nextVal);
    emitCustomChange(nextVal);
  };

  const handleBackToL1 = () => {
    setCustomMode(false);
    setBrowseL1Id(null);
  };

  if (disabled) {
    const resolvedPreset = resolveIndustryPreset(
      value === 'custom' ? 'custom' : parsed.selectedId || value || 'retail_fnb',
      customName
    );
    const parentL1 = parsed.l1Id ? INDUSTRY_CATEGORIES_L1_MAP[parsed.l1Id] : null;
    const displayTitle =
      parsed.mode === 'custom' && String(customName || '').trim()
        ? String(customName).trim()
        : resolvedPreset?.name || 'Cửa hàng';

    return (
      <div className="space-y-2.5">
        <div className="px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">{displayTitle}</div>
            <div className="text-[11px] font-light text-slate-900 truncate mt-0.5">
              {parentL1 && parentL1.name !== displayTitle ? `${parentL1.name} • ` : ''}
              Đơn vị mặc định: {resolvedPreset?.unitDefault || 'Cái'}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            <span>Đã cố định</span>
          </span>
        </div>
        <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900 leading-relaxed">
          Cửa hàng đã có sản phẩm hoặc đơn hàng thực tế nên tạm khóa đổi ngành nghề để bảo toàn dữ liệu. Liên hệ Zalo/Hotline{' '}
          <strong className="font-semibold">0938.134.576</strong> nếu cần hỗ trợ.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Instant search input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm ngành nghề (VD: trà sữa, tạp hóa, nha khoa, gara...)"
          aria-label="Tìm ngành nghề kinh doanh"
          className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Xóa từ khóa tìm ngành"
            className="w-6 h-6 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : null}
      </div>

      {/* Search mode */}
      {isSearching ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px] font-light text-slate-900 px-0.5">
            <span>Tìm thấy {searchResults.length} ngành phù hợp</span>
            <button
              type="button"
              onClick={() => handleOpenCustom(query.trim())}
              className="font-semibold text-[var(--fdl-primary-text)] hover:underline"
            >
              Ngành khác (tự nhập)
            </button>
          </div>

          <div className={`${listMaxHeightClass} overflow-y-auto pr-1 border-t border-b border-slate-100 py-2 bg-white`}>
            {searchResults.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {searchResults.map((l2) => {
                  const selected = parsed.l2Id === l2.id && !customMode;
                  return (
                    <button
                      key={l2.id}
                      type="button"
                      onClick={() => handleSelectL2(l2)}
                      className={`text-left px-3 py-2.5 rounded-lg border transition flex items-center justify-between gap-2 ${
                        selected
                          ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-slate-900'
                          : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {l2.name}
                        </div>
                        <div className="text-[11px] font-light text-slate-900 truncate mt-0.5">
                          {l2.l1Name} • {l2.unitDefault}
                        </div>
                      </div>
                      {selected ? (
                        <Check className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-5 text-center space-y-2.5">
                <p className="text-xs font-light text-slate-900">
                  Không tìm thấy ngành khớp với &ldquo;{query.trim()}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => handleOpenCustom(query.trim())}
                  className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1.5 transition"
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Dùng &ldquo;{query.trim()}&rdquo; làm ngành riêng</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ) : customMode ? (
        /* Custom input mode */
        <div className="space-y-3 border-t border-b border-slate-100 py-3 bg-white">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleBackToL1}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại {indexedL1.length} nhóm ngành</span>
            </button>
            <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)]">
              Tự nhập ngành nghề
            </span>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="industry-picker-custom-input"
              className="block text-xs font-semibold text-slate-900"
            >
              Tên ngành nghề của cửa hàng
            </label>
            <input
              id="industry-picker-custom-input"
              type="text"
              value={localCustomName}
              onChange={(e) => {
                const nextVal = e.target.value;
                setLocalCustomName(nextVal);
                emitCustomChange(nextVal);
              }}
              placeholder="VD: Tiệm sửa đồng hồ cổ, Cửa hàng nhạc cụ..."
              className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            <p className="text-[11px] font-light text-slate-900">
              Hệ thống vẫn mở đầy đủ 8 Core (Bán hàng, Kho BOM, Dịch vụ &amp; Sổ quỹ) cho ngành bạn tự nhập.
            </p>
          </div>
        </div>
      ) : activeL1 ? (
        /* Level 2 view */
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleBackToL1}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại {indexedL1.length} nhóm ngành</span>
            </button>
            <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)] truncate">
              {activeL1.name}
            </span>
          </div>

          <div className={`${listMaxHeightClass} overflow-y-auto pr-1 border-t border-b border-slate-100 py-2 bg-white`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeL2List.map((l2) => {
                const selected = parsed.l2Id === l2.id;
                return (
                  <button
                    key={l2.id}
                    type="button"
                    onClick={() => handleSelectL2(l2)}
                    className={`text-left px-3 py-2.5 rounded-lg border transition flex items-center justify-between gap-2 ${
                      selected
                        ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-slate-900'
                        : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {l2.name}
                      </div>
                      <div className="text-[11px] font-light text-slate-900 truncate mt-0.5">
                        Đơn vị: {l2.unitDefault}
                      </div>
                    </div>
                    {selected ? (
                      <Check className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
                    ) : null}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => handleOpenCustom('')}
                className="text-left px-3 py-2.5 rounded-lg border border-dashed border-slate-300 bg-white hover:border-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-soft)] transition flex items-center justify-between gap-2 sm:col-span-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <PenLine className="w-4 h-4 text-slate-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      Ngành khác (tự nhập)
                    </div>
                    <div className="text-[11px] font-light text-slate-900 truncate">
                      Không thấy ngành phù hợp trong nhóm này? Nhập tên ngành riêng
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Level 1 view (27 groups) */
        <div className={`${listMaxHeightClass} overflow-y-auto pr-1 border-t border-b border-slate-100 py-2 bg-white`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {indexedL1.map((l1) => {
              const selected = parsed.l1Id === l1.id;
              return (
                <button
                  key={l1.id}
                  type="button"
                  onClick={() => setBrowseL1Id(l1.id)}
                  className={`text-left px-3 py-2.5 rounded-lg border transition flex items-center justify-between gap-2 ${
                    selected
                      ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-slate-900'
                      : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {l1.name}
                    </div>
                    <div className="text-[11px] font-light text-slate-900 truncate mt-0.5">
                      {l1.l2Count} ngành cụ thể • {l1.unitDefault}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {selected ? (
                      <Check className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
                    ) : null}
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => handleOpenCustom('')}
              className="text-left px-3 py-2.5 rounded-lg border border-dashed border-slate-300 bg-white hover:border-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-soft)] transition flex items-center justify-between gap-2 sm:col-span-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <PenLine className="w-4 h-4 text-slate-600 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    Ngành khác (tự nhập)
                  </div>
                  <div className="text-[11px] font-light text-slate-900 truncate">
                    Tự nhập tên ngành nghề kinh doanh riêng của bạn
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
