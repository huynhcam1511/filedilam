import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  FileSpreadsheet,
  HelpCircle,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import BankPicker from '../components/BankPicker';
import ConfirmDialog from '../components/ConfirmDialog';
import PasswordConfirmDialog from '../components/PasswordConfirmDialog';
import SaasSelect from '../components/SaaSSelect';
import FilterDropdown from '../components/FilterDropdown';
import SideDrawer from '../components/SideDrawer';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import { loadSecurityConfig } from '../services/auditLog';
import {
  canCreateProduct,
  canUseProAction,
  computeMaxAssemblableQty,
  computeRecipeCost,
  computeRecipeRetailValue,
  getTodayKey,
  parseItemDate,
} from '../services/quota';
import { resolveWorkspaceEnabledModules } from '../services/industryPresets';
import { translateAppError } from '../services/errorMessages';
import { getDraftStorageKey, useFormDraft } from '../services/draftStorage';
import {
  addOrMergeLot,
  addSerialsToProduct,
  deductLotsFefo,
  formatExpiryDmy,
  generateVariantMatrix,
  getExpiryAlertMeta,
  getNearestExpiryLot,
  normalizeExpiryIso,
  parseSerialBatchInput,
  removeInStockSerials,
  sortLotsFefo,
  sumVariantStocks,
} from '../services/inventoryLots';
import {
  GOLD_PURITY_OPTIONS,
  computeBranchStockTotal,
  formatGoldWeightLabel,
  resolveProductBranchStocks,
} from '../services/posStore';
import {
  DEFAULT_FNB_TOPPING_BOM,
  DEFAULT_SIZE_BOM_MULTIPLIERS,
  FNB_CHANNELS,
  FNB_DELIVERY_APP_COMMISSIONS,
  computeChannelAdjustedPrice,
  computeEffectiveProductAvailability,
} from '../services/fnbHelpers';
import FnbBatchWastePanel from '../modules/fnb/FnbBatchWastePanel';

const fmtVndInput = (val) => {
  const n = Number(String(val ?? '').replace(/[^\d]/g, ''));
  return n > 0 ? new Intl.NumberFormat('vi-VN').format(n) : '';
};

function MoneyInput({ value, onChange, readOnly = false, placeholder = '0', className = '' }) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');
  const [composing, setComposing] = useState(false);

  const rawClean = (v) => String(v ?? '').replace(/[^\d]/g, '');

  return (
    <input
      type="text"
      inputMode="numeric"
      readOnly={readOnly}
      value={readOnly || !focused ? fmtVndInput(value) : draft}
      placeholder={placeholder}
      className={className}
      onFocus={() => {
        if (readOnly) return;
        setFocused(true);
        setDraft(rawClean(value));
      }}
      onCompositionStart={() => setComposing(true)}
      onCompositionEnd={(e) => {
        setComposing(false);
        const clean = rawClean(e.currentTarget.value);
        setDraft(clean);
        onChange?.(clean);
      }}
      onChange={(e) => {
        if (readOnly) return;
        const val = e.target.value;
        setDraft(val);
        if (!composing && !e.nativeEvent?.isComposing) {
          onChange?.(rawClean(val));
        }
      }}
      onBlur={() => {
        if (readOnly) return;
        setFocused(false);
        setComposing(false);
        const clean = rawClean(draft);
        setDraft(clean);
        onChange?.(clean);
      }}
    />
  );
}
import { encryptText } from '../services/crypto';
import { getProductVisual, resizeImageToDataUrl } from '../services/shopTheme';
import {
  computeRentalAvailability,
  deleteWorkspaceCompletely,
  deleteWorkspaceSubdoc,
  generateRecordId,
  isRentalStudioIndustry,
  saveWorkspaceSubdoc,
  trackQuotaHitTelemetry,
} from '../services/posStore';

function ProductThumbnail({ product, large = false }) {
  const src = product?.imageUrl || product?.image || '';
  const [imgError, setImgError] = useState(false);
  const sizeClass = large ? 'w-12 h-12 rounded-lg' : 'w-9 h-9 rounded-md';

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={product?.displayName || product?.name || ''}
        onError={() => setImgError(true)}
        className={`${sizeClass} object-cover border border-slate-200 shrink-0`}
      />
    );
  }

  const visual = getProductVisual(product);
  if (visual.colorHex) {
    return (
      <div
        className={`${sizeClass} border border-slate-200 flex items-center justify-center text-xs font-semibold shrink-0`}
        style={{ backgroundColor: `${visual.colorHex}18`, color: visual.colorHex }}
        title={product?.displayName || product?.name || ''}
      >
        {visual.initials}
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center text-xs font-semibold shrink-0`}
      title={product?.displayName || product?.name || ''}
    >
      {visual.initials}
    </div>
  );
}

function FefoLotsEditor({
  trackExpiry,
  onToggleTrackExpiry,
  lots = [],
  onChangeLots,
  baseCost = 0,
  todayIso = '',
}) {
  const safeLots = Array.isArray(lots) ? lots : [];
  const activeCount = safeLots.filter((l) => l && l.active !== false && l.status !== 'cancelled').length;

  const handleAddLot = () => {
    const nextId = `LOT-${String((Date.now() + safeLots.length * 11) % 1000000).padStart(6, '0')}`;
    onChangeLots([
      ...safeLots,
      {
        id: nextId,
        lotCode: '',
        expiryDate: '',
        expiryDisplay: '',
        qty: 0,
        cost: Math.max(0, Number(baseCost) || 0),
        active: true,
        createdAtMs: Date.now(),
      },
    ]);
    if (!trackExpiry) onToggleTrackExpiry(true);
  };

  const updateLotAt = (idx, patch) => {
    onChangeLots(safeLots.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const orderedEntries = useMemo(() => {
    const indexed = safeLots.map((lot, idx) => ({ lot, idx }));
    const activePositive = sortLotsFefo(
      indexed.filter(({ lot }) => lot && lot.active !== false && lot.status !== 'cancelled' && Number(lot.qty) > 0).map(({ lot, idx }) => ({ ...lot, _origIdx: idx }))
    );
    const usedIndices = new Set(activePositive.map((l) => l._origIdx));
    const rest = indexed.filter(({ idx }) => !usedIndices.has(idx));
    return [...activePositive.map((l) => ({ lot: l, idx: l._origIdx })), ...rest];
  }, [safeLots]);

  return (
    <div className="pt-3 border-t border-slate-100 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={Boolean(trackExpiry)}
            onChange={(e) => onToggleTrackExpiry(e.target.checked)}
            className="accent-[var(--fdl-primary)] w-4 h-4"
          />
          <span className="text-xs font-semibold text-slate-900">
            Theo dõi Số lô &amp; Hạn sử dụng (FEFO)
          </span>
        </label>
        {(trackExpiry || safeLots.length > 0) && (
          <button
            type="button"
            onClick={handleAddLot}
            className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3 h-3" /> Thêm lô
          </button>
        )}
      </div>

      {(trackExpiry || safeLots.length > 0) && (
        <div className="space-y-2">
          {orderedEntries.length === 0 ? (
            <div className="text-[11px] font-light text-slate-900">
              Chưa có lô hàng nào. Bấm &ldquo;Thêm lô&rdquo; hoặc nhập kho kèm Số lô &amp; HSD để tự động trừ kho theo FEFO.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {orderedEntries.map(({ lot, idx }) => {
                const isArchived = lot.active === false || lot.status === 'cancelled';
                const dispVal = lot.expiryDisplay !== undefined ? lot.expiryDisplay : formatExpiryDmy(lot.expiryDate);
                const isoVal = normalizeExpiryIso(dispVal || lot.expiryDate);
                const alert = getExpiryAlertMeta(isoVal, todayIso, 30);
                return (
                  <div key={lot.id || idx} className={`py-2 space-y-1.5 ${isArchived ? 'opacity-50' : ''}`}>
                    <div className="grid grid-cols-12 gap-1.5 items-center">
                      <input
                        type="text"
                        disabled={isArchived}
                        value={lot.lotCode || ''}
                        onChange={(e) => updateLotAt(idx, { lotCode: e.target.value })}
                        placeholder="Số lô (VD: L01)"
                        className="col-span-4 h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs font-mono disabled:bg-slate-50"
                      />
                      <input
                        type="text"
                        disabled={isArchived}
                        value={dispVal}
                        onChange={(e) => updateLotAt(idx, { expiryDisplay: e.target.value })}
                        onBlur={() => {
                          const norm = normalizeExpiryIso(dispVal);
                          if (norm) {
                            updateLotAt(idx, { expiryDate: norm, expiryDisplay: formatExpiryDmy(norm) });
                          }
                        }}
                        placeholder="dd/mm/yyyy"
                        className="col-span-4 h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs font-mono disabled:bg-slate-50"
                      />
                      <input
                        type="number"
                        min="0"
                        step="any"
                        disabled={isArchived}
                        value={lot.qty ?? 0}
                        onChange={(e) => updateLotAt(idx, { qty: Math.max(0, Number(e.target.value) || 0) })}
                        placeholder="SL"
                        className="col-span-3 h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs text-right tabular-nums disabled:bg-slate-50"
                      />
                      <button
                        type="button"
                        title={isArchived ? 'Khôi phục lô' : 'Hủy lô'}
                        onClick={() =>
                          updateLotAt(
                            idx,
                            isArchived
                              ? { active: true, status: 'active' }
                              : { active: false, status: 'cancelled' }
                          )
                        }
                        className={`col-span-1 h-8 rounded-lg flex items-center justify-center ${
                          isArchived ? 'text-slate-600 hover:bg-slate-100' : 'text-rose-600 hover:bg-rose-50'
                        }`}
                      >
                        {isArchived ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {!isArchived && alert.level !== 'none' && (
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            alert.level === 'expired'
                              ? 'bg-rose-500'
                              : alert.level === 'expiring_soon'
                              ? 'bg-amber-500'
                              : 'bg-emerald-600' // semantic-status
                          }`}
                        />
                        <span
                          className={
                            alert.level === 'expired'
                              ? 'text-rose-600 font-semibold'
                              : alert.level === 'expiring_soon'
                              ? 'text-amber-700 font-semibold'
                              : 'text-emerald-700' // semantic-status
                          }
                        >
                          {alert.label}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {activeCount > 0 && (
            <div className="text-[11px] font-light text-slate-900">
              Hệ thống tự động ưu tiên xuất bán lô có hạn sử dụng gần nhất trước (FEFO).
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function VariantsMatrixEditor({
  variants = [],
  onChangeVariants,
  matrixSizes = '',
  onChangeMatrixSizes,
  matrixColors = '',
  onChangeMatrixColors,
  basePrice = 0,
  baseCost = 0,
  baseSku = '',
  variantPlaceholder = 'VD: Size M / Trắng',
}) {
  const safeVariants = Array.isArray(variants) ? variants : [];
  const isMatrixMode = safeVariants.some(
    (v) => v && (Boolean(v.size) || Boolean(v.color) || v.stock !== undefined)
  );
  const totalVariantStock = isMatrixMode ? sumVariantStocks(safeVariants) : 0;

  const handleGenerateMatrix = () => {
    if (!String(matrixSizes || '').trim() && !String(matrixColors || '').trim()) return;
    const generated = generateVariantMatrix({
      sizes: matrixSizes,
      colors: matrixColors,
      basePrice: Number(basePrice) || 0,
      baseCost: Number(baseCost) || 0,
      baseSku,
      existingVariants: safeVariants,
    });
    onChangeVariants(generated);
  };

  return (
    <div className="space-y-2.5 pt-3 border-t border-slate-100">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-xs font-bold text-slate-800">Size, Màu &amp; Biến thể</span>
          {isMatrixMode && (
            <span className="ml-2 text-[11px] font-semibold text-[var(--fdl-primary-text)] tabular-nums">
              Tổng tồn: {totalVariantStock}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() =>
            onChangeVariants([
              ...safeVariants,
              isMatrixMode
                ? {
                    id: `VAR-${String((Date.now() + safeVariants.length * 13) % 1000000).padStart(6, '0')}`,
                    name: '',
                    size: '',
                    color: '',
                    sku: '',
                    barcode: '',
                    price: Math.max(0, Number(basePrice) || 0),
                    extraPrice: 0,
                    cost: Math.max(0, Number(baseCost) || 0),
                    stock: 0,
                    active: true,
                  }
                : { name: '', extraPrice: 5000, active: true },
            ])
          }
          className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1 shrink-0"
        >
          <Plus className="w-3 h-3" /> Thêm biến thể
        </button>
      </div>

      <div className="grid grid-cols-12 gap-1.5 items-end">
        <div className="col-span-4">
          <label className="block text-[11px] font-medium text-slate-700 mb-1">Size</label>
          <input
            type="text"
            value={matrixSizes}
            onChange={(e) => onChangeMatrixSizes(e.target.value)}
            placeholder="S, M, L, XL"
            className="w-full h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs"
          />
        </div>
        <div className="col-span-5">
          <label className="block text-[11px] font-medium text-slate-700 mb-1">Màu sắc</label>
          <input
            type="text"
            value={matrixColors}
            onChange={(e) => onChangeMatrixColors(e.target.value)}
            placeholder="Đen, Trắng"
            className="w-full h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs"
          />
        </div>
        <button
          type="button"
          onClick={handleGenerateMatrix}
          className="col-span-3 h-8 px-2 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold whitespace-nowrap"
        >
          Tạo ma trận
        </button>
      </div>

      {safeVariants.length > 0 && (
        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {safeVariants.map((v, i) => {
            const isArchived = v.active === false || v.status === 'cancelled';
            const rowIsMatrix =
              Boolean(v.size) || Boolean(v.color) || v.stock !== undefined || Boolean(v.sku) || Boolean(v.barcode);
            if (!rowIsMatrix) {
              return (
                <div key={v.id || i} className={`py-2 grid grid-cols-12 gap-2 items-center ${isArchived ? 'opacity-50' : ''}`}>
                  <input
                    type="text"
                    disabled={isArchived}
                    value={v.name || ''}
                    onChange={(e) =>
                      onChangeVariants(safeVariants.map((it, idx) => (idx === i ? { ...it, name: e.target.value } : it)))
                    }
                    placeholder={variantPlaceholder}
                    className="col-span-6 h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs"
                  />
                  <input
                    type="number"
                    disabled={isArchived}
                    value={v.extraPrice ?? 0}
                    onChange={(e) =>
                      onChangeVariants(safeVariants.map((it, idx) => (idx === i ? { ...it, extraPrice: e.target.value } : it)))
                    }
                    placeholder="+đ"
                    className="col-span-4 h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs text-right tabular-nums"
                  />
                  <button
                    type="button"
                    title={isArchived ? 'Khôi phục' : 'Ngừng áp dụng'}
                    onClick={() =>
                      onChangeVariants(
                        safeVariants.map((it, idx) =>
                          idx === i
                            ? isArchived
                              ? { ...it, active: true, status: 'active' }
                              : { ...it, active: false, status: 'cancelled' }
                            : it
                        )
                      )
                    }
                    className={`col-span-2 h-8 rounded-lg flex items-center justify-center ${
                      isArchived ? 'text-slate-600 hover:bg-slate-100' : 'text-rose-600 hover:bg-rose-50'
                    }`}
                  >
                    {isArchived ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              );
            }

            return (
              <div key={v.id || i} className={`py-2 space-y-1.5 ${isArchived ? 'opacity-50' : ''}`}>
                <div className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    type="text"
                    disabled={isArchived}
                    value={v.size || ''}
                    onChange={(e) => {
                      const nextSize = e.target.value;
                      onChangeVariants(
                        safeVariants.map((it, idx) =>
                          idx === i
                            ? { ...it, size: nextSize, name: [nextSize.trim(), String(it.color || '').trim()].filter(Boolean).join(' / ') || it.name }
                            : it
                        )
                      );
                    }}
                    placeholder="Size"
                    className="col-span-3 h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs"
                  />
                  <input
                    type="text"
                    disabled={isArchived}
                    value={v.color || ''}
                    onChange={(e) => {
                      const nextColor = e.target.value;
                      onChangeVariants(
                        safeVariants.map((it, idx) =>
                          idx === i
                            ? { ...it, color: nextColor, name: [String(it.size || '').trim(), nextColor.trim()].filter(Boolean).join(' / ') || it.name }
                            : it
                        )
                      );
                    }}
                    placeholder="Màu"
                    className="col-span-3 h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs"
                  />
                  <input
                    type="number"
                    min="0"
                    disabled={isArchived}
                    value={v.price ?? basePrice}
                    onChange={(e) =>
                      onChangeVariants(safeVariants.map((it, idx) => (idx === i ? { ...it, price: Math.max(0, Number(e.target.value) || 0) } : it)))
                    }
                    placeholder="Giá bán"
                    className="col-span-3 h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs text-right tabular-nums"
                  />
                  <input
                    type="number"
                    min="0"
                    disabled={isArchived}
                    value={v.stock ?? 0}
                    onChange={(e) =>
                      onChangeVariants(safeVariants.map((it, idx) => (idx === i ? { ...it, stock: Math.max(0, Number(e.target.value) || 0) } : it)))
                    }
                    placeholder="Tồn"
                    className="col-span-2 h-8 px-2 rounded-lg border border-slate-200 text-base md:text-xs text-right font-semibold tabular-nums"
                  />
                  <button
                    type="button"
                    title={isArchived ? 'Khôi phục biến thể' : 'Ẩn / Ngừng bán biến thể'}
                    onClick={() =>
                      onChangeVariants(
                        safeVariants.map((it, idx) =>
                          idx === i
                            ? isArchived
                              ? { ...it, active: true, status: 'active' }
                              : { ...it, active: false, status: 'cancelled' }
                            : it
                        )
                      )
                    }
                    className={`col-span-1 h-8 rounded-lg flex items-center justify-center ${
                      isArchived ? 'text-slate-600 hover:bg-slate-100' : 'text-rose-600 hover:bg-rose-50'
                    }`}
                  >
                    {isArchived ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    disabled={isArchived}
                    value={v.sku || ''}
                    onChange={(e) =>
                      onChangeVariants(safeVariants.map((it, idx) => (idx === i ? { ...it, sku: e.target.value } : it)))
                    }
                    placeholder="SKU biến thể"
                    className="h-7 px-2 rounded border border-slate-200 text-base md:text-[11px] font-mono"
                  />
                  <input
                    type="text"
                    disabled={isArchived}
                    value={v.barcode || ''}
                    onChange={(e) =>
                      onChangeVariants(safeVariants.map((it, idx) => (idx === i ? { ...it, barcode: e.target.value } : it)))
                    }
                    placeholder="Mã vạch biến thể"
                    className="h-7 px-2 rounded border border-slate-200 text-base md:text-[11px] font-mono"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SerialWarrantyEditor({
  trackSerial,
  onToggleTrackSerial,
  warrantyMonths,
  onChangeWarrantyMonths,
  serials = [],
  onChangeSerials,
  batchInput = '',
  onChangeBatchInput,
}) {
  const safeSerials = Array.isArray(serials) ? serials : [];
  const inStockCount = safeSerials.filter((s) => s && (s.status || 'in_stock') === 'in_stock').length;
  const soldCount = safeSerials.filter((s) => s && s.status === 'sold').length;
  const rentedCount = safeSerials.filter((s) => s && s.status === 'rented').length;

  const handleAddBatch = () => {
    const parsed = parseSerialBatchInput(batchInput);
    if (parsed.length === 0) return;
    const next = addSerialsToProduct(safeSerials, parsed, {
      warrantyMonths: Math.max(0, Number(warrantyMonths) || 0),
    });
    onChangeSerials(next);
    onChangeBatchInput?.('');
    if (!trackSerial) onToggleTrackSerial?.(true);
  };

  return (
    <div className="pt-3 border-t border-slate-100 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={Boolean(trackSerial)}
            onChange={(e) => onToggleTrackSerial(e.target.checked)}
            className="accent-[var(--fdl-primary)] w-4 h-4"
          />
          <span className="text-xs font-semibold text-slate-900">
            Theo dõi IMEI / Serial &amp; Bảo hành
          </span>
        </label>
        {safeSerials.length > 0 && (
          <span className="text-xs font-medium text-slate-600 tabular-nums">
            Sẵn bán: {inStockCount} • Đã bán: {soldCount}{rentedCount > 0 ? ` • Đang thuê: ${rentedCount}` : ''}
          </span>
        )}
      </div>

      {(trackSerial || safeSerials.length > 0 || Number(warrantyMonths) > 0) && (
        <div className="space-y-2">
          <div className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-5">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Bảo hành (tháng)</label>
              <input
                type="number"
                min="0"
                max="120"
                value={warrantyMonths ?? ''}
                onChange={(e) => onChangeWarrantyMonths?.(e.target.value)}
                placeholder="VD: 12"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base md:text-xs tabular-nums"
              />
            </div>
            <div className="col-span-7 flex items-end justify-end">
              <button
                type="button"
                onClick={handleAddBatch}
                disabled={!String(batchInput || '').trim()}
                className="h-8 px-3 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus className="w-3 h-3" /> Thêm IMEI / Serial
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Nhập hàng loạt IMEI / Serial (cách nhau bằng dấu phẩy hoặc xuống dòng)
            </label>
            <textarea
              rows={2}
              value={batchInput}
              onChange={(e) => onChangeBatchInput?.(e.target.value)}
              placeholder={'VD: SN-1001, SN-1002\nhoặc mỗi dòng 1 mã IMEI'}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-base md:text-xs font-mono"
            />
          </div>

          {safeSerials.length === 0 ? (
            <div className="text-[11px] font-light text-slate-900">
              Chưa có mã IMEI / Serial nào. Dán danh sách mã ở trên hoặc nhập khi tạo phiếu Nhập kho.
            </div>
          ) : (
            <div className="max-h-44 overflow-auto divide-y divide-slate-100 border-t border-slate-100">
              {safeSerials.map((s) => {
                const st = s.status || 'in_stock';
                const statusLabel =
                  st === 'sold' ? 'Đã bán' : st === 'rented' ? 'Đang thuê' : 'Sẵn bán';
                const statusTone =
                  st === 'sold'
                    ? 'text-slate-600'
                    : st === 'rented'
                    ? 'text-amber-700'
                    : 'text-[var(--fdl-primary-text)]';
                return (
                  <div key={s.code} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-slate-900">{s.code}</span>
                      {s.orderId && (
                        <span className="ml-2 text-[11px] text-slate-500">
                          {s.orderId}
                          {s.warrantyExpiresAt ? ` • BH đến ${formatExpiryDmy(s.warrantyExpiresAt)}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-[11px] font-semibold ${statusTone}`}>{statusLabel}</span>
                      {st === 'in_stock' && (
                        <button
                          type="button"
                          title="Xóa mã IMEI / Serial"
                          onClick={() => onChangeSerials(removeInStockSerials(safeSerials, { codes: [s.code] }))}
                          className="p-1 rounded text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function InventoryPage({
  mode = 'commerce', // 'commerce' | 'materials'
  isLoading = false,
  user,
  wsId,
  workspace,
  products,
  orders = [],
  enabledModules = null,
  usage = null,
  limits,
  privacyPin,
  setPrivacyPin,
  preset,
  catalogs,
  securityConfig = null,
  staffSession = null,
  isDemoMode = false,
  roleMode = 'owner',
  initialSubTab = 'all',
  productCategories = [],
  optionGroups = [],
  combos = [],
  priceBooks = [],
  productionOrders = [],
  lossAdjustments = [],
  onGoStockIn,
  onGoProduction,
  onNavigate = null,
  onNavigateTab,
  onSaveSubdoc,
  onDeleteSubdoc,
  onOpenTour,
  onToast,
  onOpenPricing,
  onIncrementProAction,
  onLocalImageUpdate,
  onLocalProductAdd,
  onLocalProductPatch,
  onLocalProductsPatch,
  onLocalProductDelete,
  onLocalOrderSave,
  onLocalLossAdjustmentAdd,
  onLogAudit,
}) {
  const resolvedSecurityConfig = useMemo(
    () => securityConfig || loadSecurityConfig(wsId, user?.email || ''),
    [securityConfig, wsId, user?.email]
  );
  const isMaterialsMode = mode === 'materials';
  const navigateTarget = onNavigate || onNavigateTab;
  const effectiveEnabledModules = useMemo(
    () =>
      Array.isArray(enabledModules)
        ? enabledModules
        : resolveWorkspaceEnabledModules(preset, workspace),
    [enabledModules, preset, workspace]
  );
  const moduleShortcuts = useMemo(() => {
    if (typeof navigateTarget !== 'function') return [];
    const list = [];
    if (effectiveEnabledModules.includes('variants_matrix')) {
      list.push({ id: 'variants_matrix', label: 'Ma trận Biến thể' });
    }
    if (effectiveEnabledModules.includes('lot_expiry')) {
      list.push({ id: 'lot_expiry', label: 'Lô hàng & HSD' });
    }
    if (effectiveEnabledModules.includes('production_orders')) {
      list.push({ id: 'production_orders', label: 'Lệnh sản xuất' });
    }
    if (effectiveEnabledModules.includes('branch_transfer')) {
      list.push({ id: 'branch_transfer', label: 'Chuyển kho CN' });
    }
    return list;
  }, [effectiveEnabledModules, navigateTarget]);
  const lastSoldMsByProdId = useMemo(() => {
    const map = {};
    (orders || []).forEach((o) => {
      if (!o || o.status === 'cancelled' || o.status === 'refunded' || o.shippingStatus === 'cancelled') {
        return;
      }
      const d = parseItemDate(o);
      const ts = d ? d.getTime() : Number(o.createdAtMs) || 0;
      if (!ts) return;
      (o.items || []).forEach((it) => {
        const pid = it?.id || it?.productId;
        if (!pid) return;
        if (!map[pid] || ts > map[pid]) map[pid] = ts;
      });
    });
    return map;
  }, [orders]);
  const isSlowMovingProduct = (prod) => {
    if (!prod || Number(prod.stock) <= 0) return false;
    const nowMs = Date.now();
    const lastSoldMs = lastSoldMsByProdId[prod.id] || 0;
    if (lastSoldMs > 0) return nowMs - lastSoldMs > 60 * 86400000;
    if (Number(prod.createdAtMs) > 0) return nowMs - Number(prod.createdAtMs) > 60 * 86400000;
    return false;
  };
  const [activeTab, setActiveTab] = useState(() =>
    ['all', 'categories', 'options', 'combos', 'price_books'].includes(initialSubTab) ? initialSubTab : 'all'
  ); // 'all' | 'categories' | 'options' | 'combos' | 'price_books'
  useEffect(() => {
    if (['all', 'categories', 'options', 'combos', 'price_books'].includes(initialSubTab)) {
      setActiveTab(initialSubTab);
    }
  }, [initialSubTab]);
  const [priceBookChannelFilter, setPriceBookChannelFilter] = useState('ALL');
  const [confirmDeleteAllOpen, setConfirmDeleteAllOpen] = useState(false);
  const [confirmDeleteSubdoc, setConfirmDeleteSubdoc] = useState(null); // { subcol, item, label }
  const excelImportInputRef = useRef(null);

  // Local fallbacks when App doesn't pass subcollection state/callbacks yet
  const [localCategories, setLocalCategories] = useState([]);
  const [localOptionGroups, setLocalOptionGroups] = useState([]);
  const [localCombos, setLocalCombos] = useState([]);
  const [localPriceBooks, setLocalPriceBooks] = useState([]);

  // Sub-tab Drawers (Categories / OptionGroups / Combos / PriceBooks)
  const [catDrawerOpen, setCatDrawerOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState({ name: '', description: '', sortOrder: '1', active: true });

  const [optDrawerOpen, setOptDrawerOpen] = useState(false);
  const [editingOpt, setEditingOpt] = useState(null);
  const [optForm, setOptForm] = useState({
    name: '',
    selectionType: 'single',
    required: false,
    active: true,
    options: [{ name: '', extraPrice: '0' }],
  });

  const [comboDrawerOpen, setComboDrawerOpen] = useState(false);
  const [editingCombo, setEditingCombo] = useState(null);
  const [comboForm, setComboForm] = useState({
    name: '',
    category: 'Combo',
    price: '',
    active: true,
    items: [],
  });

  const [pbDrawerOpen, setPbDrawerOpen] = useState(false);
  const [editingPb, setEditingPb] = useState(null);
  const [pbForm, setPbForm] = useState({
    name: '',
    channel: '',
    adjustPercent: '',
    commissionPercent: '',
    note: '',
    active: true,
    items: [],
  });
  const [subSaving, setSubSaving] = useState(false);
  const [subFormError, setSubFormError] = useState('');
  const catalogCategoryOptions = useMemo(() => {
    const base = Array.isArray(catalogs?.productCategories) && catalogs.productCategories.length
      ? catalogs.productCategories
      : ['Đồ uống', 'Đồ ăn', 'Đóng chai', 'Topping', 'Combo'];
    const merged = [...base];
    if (!merged.includes('Nguyên liệu')) merged.push('Nguyên liệu');
    if (!merged.includes('Bán thành phẩm')) merged.push('Bán thành phẩm');
    return merged;
  }, [catalogs]);
  const [query, setQuery] = useState('');
  const [stockKindFilter, setStockKindFilter] = useState('all'); // 'all' | 'prd' | 'sem' | 'mat'
  const [expiryFilter, setExpiryFilter] = useState('ALL'); // 'ALL' | 'expired' | 'expiring_soon' | 'ok'
  const [rentalFilter, setRentalFilter] = useState('ALL'); // 'ALL' | 'rented'
  const [statusFilter, setStatusFilter] = useState('active'); // 'active' | 'cancelled' | 'all'
  const [drawerMode, setDrawerMode] = useState(null); // null | 'product' | 'edit' | 'settings' | 'recipe' | 'waste' | 'prep' | 'stocktake'
  const [prepTargetId, setPrepTargetId] = useState('');
  const [prepQty, setPrepQty] = useState('5');
  const [stocktakeId, setStocktakeId] = useState('');
  const [stocktakeActual, setStocktakeActual] = useState('');
  const [stocktakeNote, setStocktakeNote] = useState('');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsRef = useRef(null);

  useEffect(() => {
    if (!actionsOpen && !openMenuId) return undefined;
    const handleOutside = (e) => {
      if (actionsOpen && actionsRef.current && !actionsRef.current.contains(e.target)) {
        setActionsOpen(false);
      }
      if (openMenuId && !e.target?.closest?.('[data-row-menu]')) {
        setOpenMenuId(null);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setActionsOpen(false);
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [actionsOpen, openMenuId]);
  const [editTarget, setEditTarget] = useState(null);
  const [editOutOfStock, setEditOutOfStock] = useState(false);
  const [editAvailabilityStatus, setEditAvailabilityStatus] = useState('available');
  const [editDailyCap, setEditDailyCap] = useState('');
  const [editVariants, setEditVariants] = useState([]);
  const [editTrackExpiry, setEditTrackExpiry] = useState(false);
  const [editLots, setEditLots] = useState([]);
  const [editTrackSerial, setEditTrackSerial] = useState(false);
  const [editWarrantyMonths, setEditWarrantyMonths] = useState('');
  const [editSerials, setEditSerials] = useState([]);
  const [editSerialBatchInput, setEditSerialBatchInput] = useState('');
  const [editMatrixSizes, setEditMatrixSizes] = useState('');
  const [editMatrixColors, setEditMatrixColors] = useState('');
  const [editBranchStocks, setEditBranchStocks] = useState({});
  const [editGoldWeightChi, setEditGoldWeightChi] = useState('');
  const [editGoldPurity, setEditGoldPurity] = useState('');
  const [editCraftFee, setEditCraftFee] = useState('');
  const [editIsTester, setEditIsTester] = useState(false);
  const [editTesterStock, setEditTesterStock] = useState('');
  const warehouseOptions = useMemo(() => {
    const activeWh = (Array.isArray(catalogs?.warehouses) ? catalogs.warehouses : []).filter(
      (w) => w && w.active !== false && w.status !== 'cancelled' && !w.deletedAt && !w.deletedAtMs
    );
    return activeWh.length ? activeWh : [{ id: 'KHO-100001', name: 'Kho chính cửa hàng' }];
  }, [catalogs]);
  const formatBranchStockBreakdown = (prod) => {
    if (!prod?.branchStocks || typeof prod.branchStocks !== 'object') return '';
    const entries = Object.entries(prod.branchStocks).filter(([k]) => Boolean(k));
    if (entries.length === 0) return '';
    return entries
      .map(([whId, qty]) => {
        const wh = warehouseOptions.find((w) => w.id === whId);
        return `${wh?.name || whId}: ${Number(qty) || 0}`;
      })
      .join(' • ');
  };
  const [recipeTarget, setRecipeTarget] = useState(null);
  const [recipeIsMaterial, setRecipeIsMaterial] = useState(false);
  const [recipeRows, setRecipeRows] = useState([]);
  const [recipeSizeMultipliers, setRecipeSizeMultipliers] = useState({
    M: String(DEFAULT_SIZE_BOM_MULTIPLIERS.M),
    L: String(DEFAULT_SIZE_BOM_MULTIPLIERS.L),
    XL: String(DEFAULT_SIZE_BOM_MULTIPLIERS.XL),
  });
  const [recipeToppingRows, setRecipeToppingRows] = useState([]);
  const [wasteProductId, setWasteProductId] = useState('');
  const [wasteQty, setWasteQty] = useState('1');
  const [wasteReason, setWasteReason] = useState('Hết hạn cuối ngày');
  const [wasteNote, setWasteNote] = useState('');

  const [itemKind, setItemKind] = useState('PRD'); // 'PRD' | 'SEM' | 'MAT'
  const [name, setName] = useState('');
  const [category, setCategory] = useState(() => catalogCategoryOptions[0] || 'Sản phẩm');
  const [unitName, setUnitName] = useState(() => (Array.isArray(catalogs?.units) && catalogs.units[0]) || 'Cái');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [brand, setBrand] = useState('');
  const [price, setPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('20');
  const [minStock, setMinStock] = useState('5');
  const [maxStock, setMaxStock] = useState('100');
  const [allowDirectSale, setAllowDirectSale] = useState(true);
  const [shelfLocation, setShelfLocation] = useState('');
  const [weightGram, setWeightGram] = useState(() => (isMaterialsMode ? '0' : '250'));
  const [prodNote, setProdNote] = useState('');
  const [sessionCount, setSessionCount] = useState('');
  const [sessionValidityDays, setSessionValidityDays] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [newRecipeRows, setNewRecipeRows] = useState([]);
  const [deductMode, setDeductMode] = useState('recipe'); // 'recipe' | 'finished'
  const [showCreateTier2, setShowCreateTier2] = useState(false);
  const [showEditTier2, setShowEditTier2] = useState(false);
  const [createFeedback, setCreateFeedback] = useState('');
  const [createPhotoError, setCreatePhotoError] = useState('');
  const [editPhotoError, setEditPhotoError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [pwdExportOpen, setPwdExportOpen] = useState(false);
  const keepCreateOpenRef = useRef(false);

  const unitOptions = useMemo(
    () => (Array.isArray(catalogs?.units) && catalogs.units.length ? catalogs.units : ['Cái', 'Hộp', 'Bó', 'kg', 'g', 'ml', 'Chai', 'Lon']),
    [catalogs]
  );

  const defaultProductCreateDraft = useMemo(() => {
    const kind = isMaterialsMode ? 'MAT' : 'PRD';
    return {
      itemKind: kind,
      category:
        kind === 'MAT'
          ? 'Nguyên liệu'
          : kind === 'SEM'
          ? 'Bán thành phẩm'
          : catalogCategoryOptions[0] || 'Sản phẩm',
      unitName: unitOptions[0] || 'Cái',
      name: '',
      sku: '',
      barcode: '',
      brand: '',
      price: '',
      wholesalePrice: '',
      cost: '',
      stock: '20',
      minStock: '5',
      maxStock: '100',
      allowDirectSale: kind === 'PRD',
      shelfLocation: '',
      weightGram: kind === 'PRD' ? '250' : '0',
      prodNote: '',
      sessionCount: '',
      sessionValidityDays: '',
      imageUrl: '',
      newRecipeRows: [],
      deductMode: kind === 'MAT' ? 'recipe' : 'finished',
      trackExpiry: false,
      lots: [],
      trackSerial: false,
      warrantyMonths: '',
      serials: [],
      serialBatchInput: '',
      variants: [],
      matrixSizes: '',
      matrixColors: '',
      goldWeightChi: '',
      goldPurity: '',
      craftFee: '',
      isTester: false,
      testerStock: '',
      availabilityStatus: 'available',
      dailyCap: '',
    };
  }, [isMaterialsMode, catalogCategoryOptions, unitOptions]);

  const productCreateScope = isMaterialsMode
    ? 'inventory_material_create'
    : 'inventory_product_create';
  const {
    value: createDraft,
    setValue: setCreateDraft,
    hasDraft: hasCreateDraft,
    clearDraft: clearCreateDraft,
  } = useFormDraft(
    getDraftStorageKey(productCreateScope, wsId || 'demo'),
    defaultProductCreateDraft,
    { enabled: drawerMode === 'product', debounceMs: 0 }
  );

  const updateCreateDraft = (patchOrFn) => {
    setCreateDraft((prev) =>
      typeof patchOrFn === 'function' ? patchOrFn(prev) : { ...prev, ...patchOrFn }
    );
  };

  const cItemKind = createDraft.itemKind || (isMaterialsMode ? 'MAT' : 'PRD');
  const cCategory = createDraft.category || catalogCategoryOptions[0] || 'Sản phẩm';
  const cUnitName = createDraft.unitName || unitOptions[0] || 'Cái';
  const cName = createDraft.name || '';
  const cSku = createDraft.sku || '';
  const cBarcode = createDraft.barcode || '';
  const cBrand = createDraft.brand || '';
  const cPrice = createDraft.price ?? '';
  const cWholesalePrice = createDraft.wholesalePrice ?? '';
  const cCost = createDraft.cost ?? '';
  const cStock = createDraft.stock ?? '20';
  const cMinStock = createDraft.minStock ?? '5';
  const cMaxStock = createDraft.maxStock ?? '100';
  const cAllowDirectSale = createDraft.allowDirectSale !== false;
  const cShelfLocation = createDraft.shelfLocation || '';
  const cWeightGram = createDraft.weightGram ?? (isMaterialsMode ? '0' : '250');
  const cProdNote = createDraft.prodNote || '';
  const cSessionCount = createDraft.sessionCount ?? '';
  const cSessionValidityDays = createDraft.sessionValidityDays ?? '';
  const cImageUrl = createDraft.imageUrl || '';
  const cNewRecipeRows = Array.isArray(createDraft.newRecipeRows) ? createDraft.newRecipeRows : [];
  const cDeductMode = createDraft.deductMode || 'finished';
  const cTrackExpiry = Boolean(createDraft.trackExpiry);
  const cLots = Array.isArray(createDraft.lots) ? createDraft.lots : [];
  const cTrackSerial = Boolean(createDraft.trackSerial);
  const cWarrantyMonths = createDraft.warrantyMonths ?? '';
  const cSerials = Array.isArray(createDraft.serials) ? createDraft.serials : [];
  const cSerialBatchInput = createDraft.serialBatchInput || '';
  const cVariants = Array.isArray(createDraft.variants) ? createDraft.variants : [];
  const cMatrixSizes = createDraft.matrixSizes || '';
  const cMatrixColors = createDraft.matrixColors || '';
  const cGoldWeightChi = createDraft.goldWeightChi ?? '';
  const cGoldPurity = createDraft.goldPurity || '';
  const cCraftFee = createDraft.craftFee ?? '';
  const cIsTester = Boolean(createDraft.isTester);
  const cTesterStock = createDraft.testerStock ?? '';
  const cAvailabilityStatus = createDraft.availabilityStatus || 'available';
  const cDailyCap = createDraft.dailyCap ?? '';
  const isJewelryIndustry = preset?.id === 'jewelry_watch';
  const todayIso = getTodayKey();

  const [shopName, setShopName] = useState(workspace?.shopName || '');
  const [bankBin, setBankBin] = useState(workspace?.bankBin || '970422');
  const [accountNo, setAccountNo] = useState(workspace?.accountNo || '');
  const [accountName, setAccountName] = useState(workspace?.accountName || '');
  const [pinInput, setPinInput] = useState(privacyPin || '');
  const [msg, setMsg] = useState('');
  const rowPhotoTargetRef = useRef(null);
  const rowPhotoInputRef = useRef(null);

  const getKindFlags = (prod) => {
    const idStr = String(prod?.id || '').toUpperCase();
    const catLow = String(prod?.category || '').toLowerCase();
    const isMat = Boolean(prod?.isMaterial || idStr.startsWith('MAT-') || catLow === 'nguyên liệu');
    const isSem = Boolean(prod?.isSemiFinished || idStr.startsWith('SEM-') || catLow === 'bán thành phẩm');
    return { isMat, isSem };
  };

  const resetCreateForm = (kind = isMaterialsMode ? 'MAT' : 'PRD') => {
    setItemKind(kind);
    setCategory(
      kind === 'MAT'
        ? 'Nguyên liệu'
        : kind === 'SEM'
        ? 'Bán thành phẩm'
        : catalogCategoryOptions[0] || 'Sản phẩm'
    );
    setUnitName((Array.isArray(catalogs?.units) && catalogs.units[0]) || 'Cái');
    setName('');
    setSku('');
    setBarcode('');
    setBrand('');
    setPrice('');
    setWholesalePrice('');
    setCost('');
    setStock('20');
    setMinStock('5');
    setMaxStock('100');
    setAllowDirectSale(kind === 'PRD');
    setShelfLocation('');
    setWeightGram(kind === 'PRD' ? '250' : '0');
    setProdNote('');
    setSessionCount('');
    setSessionValidityDays('');
    setImageUrl('');
    setNewRecipeRows([]);
    setDeductMode(kind === 'MAT' ? 'recipe' : 'finished');
    setShowCreateTier2(false);
  };

  const openEditDrawer = (prod) => {
    setOpenMenuId(null);
    const { isMat, isSem } = getKindFlags(prod);
    setEditTarget(prod);
    setName(prod.displayName || prod.name || '');
    setCategory(prod.category || 'Đồ uống');
    setUnitName(prod.unit || unitOptions[0] || 'Cái');
    setSku(prod.sku || '');
    setBarcode(prod.barcode || '');
    setBrand(prod.brand || '');
    setPrice(String(prod.price ?? 0));
    setWholesalePrice(prod.wholesalePrice ? String(prod.wholesalePrice) : '');
    setCost(String(prod.cost ?? 0));
    setStock(String(prod.stock ?? 0));
    setMinStock(String(prod.minStock ?? 5));
    setMaxStock(String(prod.maxStock ?? 100));
    setAllowDirectSale(prod.allowDirectSale !== undefined ? Boolean(prod.allowDirectSale) : (!isMat && !isSem));
    setShelfLocation(prod.shelfLocation || '');
    setWeightGram(
      prod.weightGram !== undefined && prod.weightGram !== null && prod.weightGram !== ''
        ? String(prod.weightGram)
        : isMat || isSem
        ? '0'
        : '250'
    );
    setProdNote(prod.note || '');
    setSessionCount(Number(prod.sessionCount) > 0 ? String(prod.sessionCount) : '');
    setSessionValidityDays(Number(prod.sessionValidityDays) > 0 ? String(prod.sessionValidityDays) : '');
    setImageUrl(prod.imageUrl || prod.image || '');
    const effAv = computeEffectiveProductAvailability(prod, todayIso);
    setEditOutOfStock(effAv.availabilityStatus === 'out_of_stock');
    setEditAvailabilityStatus(effAv.availabilityStatus);
    setEditDailyCap(Number(prod.dailyCap) > 0 ? String(prod.dailyCap) : '');
    const loadedVariants = Array.isArray(prod.variants)
      ? prod.variants.map((v) => ({ ...v }))
      : [];
    const loadedLots = Array.isArray(prod.lots)
      ? prod.lots.map((l) => ({
          ...l,
          expiryDisplay: l.expiryDisplay ?? formatExpiryDmy(l.expiryDate),
        }))
      : [];
    setEditVariants(loadedVariants);
    setEditTrackExpiry(Boolean(prod.trackExpiry || loadedLots.length > 0));
    setEditLots(loadedLots);
    const loadedSerials = Array.isArray(prod.serials) ? prod.serials.map((s) => ({ ...s })) : [];
    setEditTrackSerial(Boolean(prod.trackSerial || loadedSerials.length > 0 || Number(prod.warrantyMonths) > 0));
    setEditWarrantyMonths(Number(prod.warrantyMonths) > 0 ? String(prod.warrantyMonths) : '');
    setEditSerials(loadedSerials);
    setEditSerialBatchInput('');
    setEditMatrixSizes(
      Array.from(new Set(loadedVariants.map((v) => String(v.size || '').trim()).filter(Boolean))).join(', ')
    );
    setEditMatrixColors(
      Array.from(new Set(loadedVariants.map((v) => String(v.color || '').trim()).filter(Boolean))).join(', ')
    );
    const hasBranchMap = Boolean(
      (prod.branchStocks && Object.keys(prod.branchStocks).length > 0) || warehouseOptions.length > 1
    );
    if (hasBranchMap) {
      const resolved = resolveProductBranchStocks(prod, warehouseOptions[0]?.id || 'KHO-100001');
      warehouseOptions.forEach((w) => {
        if (resolved[w.id] === undefined) resolved[w.id] = 0;
      });
      setEditBranchStocks(resolved);
    } else {
      setEditBranchStocks({});
    }
    setEditGoldWeightChi(Number(prod.goldWeightChi) > 0 ? String(prod.goldWeightChi) : '');
    setEditGoldPurity(prod.goldPurity ? String(prod.goldPurity) : '');
    setEditCraftFee(Number(prod.craftFee) > 0 ? String(prod.craftFee) : '');
    setEditIsTester(Boolean(prod.isTester || Number(prod.testerStock) > 0));
    setEditTesterStock(Number(prod.testerStock) > 0 ? String(prod.testerStock) : '');
    setEditPhotoError('');
    setShowEditTier2(
      Boolean(
        prod.trackExpiry ||
          loadedLots.length > 0 ||
          prod.trackSerial ||
          loadedSerials.length > 0 ||
          Number(prod.warrantyMonths) > 0 ||
          Number(prod.goldWeightChi) > 0 ||
          prod.goldPurity ||
          Number(prod.craftFee) > 0 ||
          prod.isTester ||
          Number(prod.testerStock) > 0 ||
          loadedVariants.some((v) => v.size || v.color || v.stock !== undefined)
      )
    );
    setDrawerMode('edit');
  };

  const normalizeEditableLots = (rawLots = []) =>
    (Array.isArray(rawLots) ? rawLots : [])
      .filter((l) => l && (String(l.lotCode || '').trim() || String(l.expiryDisplay || l.expiryDate || '').trim() || Number(l.qty) > 0))
      .map((l, idx) => {
        const expIso = normalizeExpiryIso(l.expiryDisplay ?? l.expiryDate);
        const lotCode =
          String(l.lotCode || '').trim() ||
          (expIso ? `LOT-${expIso.replace(/-/g, '')}` : `LOT-${String((Date.now() + idx) % 1000000).padStart(6, '0')}`);
        return {
          id: l.id || `LOT-${String((Date.now() + idx * 13) % 1000000).padStart(6, '0')}`,
          lotCode,
          expiryDate: expIso,
          mfgDate: normalizeExpiryIso(l.mfgDate),
          qty: Math.max(0, Number(l.qty) || 0),
          cost: Math.max(0, Number(l.cost) || 0),
          stockInId: l.stockInId || '',
          active: l.active !== false && l.status !== 'cancelled',
          ...(l.status === 'cancelled' ? { status: 'cancelled' } : {}),
          createdAtMs: Number(l.createdAtMs) || Date.now(),
        };
      });

  const normalizeEditableVariants = (rawVariants = []) =>
    (Array.isArray(rawVariants) ? rawVariants : [])
      .filter((v) => v && (String(v.name || '').trim() || String(v.size || '').trim() || String(v.color || '').trim()))
      .map((v, idx) => {
        const size = String(v.size || '').trim();
        const color = String(v.color || '').trim();
        const composedName = String(v.name || '').trim() || [size, color].filter(Boolean).join(' / ');
        const hasStockMatrix =
          Boolean(size || color) ||
          v.stock !== undefined ||
          Boolean(v.sku) ||
          Boolean(v.barcode) ||
          v.price !== undefined;
        if (!hasStockMatrix) {
          return {
            name: composedName,
            extraPrice: Number(v.extraPrice) || 0,
            active: v.active !== false && v.status !== 'cancelled',
          };
        }
        return {
          id: v.id || `VAR-${String((Date.now() + idx * 17) % 1000000).padStart(6, '0')}`,
          name: composedName,
          size,
          color,
          sku: String(v.sku || '').trim(),
          barcode: String(v.barcode || '').trim(),
          price: Math.max(0, Number(v.price ?? price) || 0),
          extraPrice: Math.max(0, Number(v.extraPrice) || 0),
          cost: Math.max(0, Number(v.cost ?? cost) || 0),
          stock: Math.max(0, Number(v.stock) || 0),
          active: v.active !== false && v.status !== 'cancelled',
          ...(v.status === 'cancelled' ? { status: 'cancelled' } : {}),
        };
      });

  const hasVariantMatrixStock = (variantsList = []) =>
    Array.isArray(variantsList) &&
    variantsList.some((v) => v && (Boolean(v.size) || Boolean(v.color) || v.stock !== undefined));

  const handleSaveEditProduct = async (e) => {
    e.preventDefault();
    if (!editTarget || !name.trim()) return;
    const { isMat } = getKindFlags(editTarget);
    const cleanVariants = isMat ? [] : normalizeEditableVariants(editVariants);
    const cleanLots = normalizeEditableLots(editLots);
    const parsedWarrantyMonths = isMat ? 0 : Math.max(0, Math.floor(Number(editWarrantyMonths) || 0));
    const mergedSerials = isMat
      ? []
      : addSerialsToProduct(editSerials, parseSerialBatchInput(editSerialBatchInput), {
          warrantyMonths: parsedWarrantyMonths,
        });
    const parsedSessionCount = isMat
      ? 0
      : Math.max(0, Math.min(200, Math.floor(Number(sessionCount) || 0)));
    const parsedSessionValidity = isMat
      ? 0
      : Math.max(0, Math.floor(Number(sessionValidityDays) || 0));
    const hasBranchEntries =
      editBranchStocks &&
      typeof editBranchStocks === 'object' &&
      Object.keys(editBranchStocks).length > 0 &&
      (warehouseOptions.length > 1 || Boolean(editTarget?.branchStocks));
    const cleanBranchStocks = hasBranchEntries
      ? Object.fromEntries(
          Object.entries(editBranchStocks).map(([k, v]) => [
            k,
            Math.max(0, Math.round((Number(v) || 0) * 10000) / 10000),
          ])
        )
      : null;
    const resolvedStock = hasVariantMatrixStock(cleanVariants)
      ? sumVariantStocks(cleanVariants)
      : cleanBranchStocks
      ? computeBranchStockTotal(cleanBranchStocks)
      : Number(stock) || 0;
    const patch = {
      name: name.trim(),
      displayName: name.trim(),
      category: category.trim() || 'Sản phẩm',
      unit: unitName || 'Cái',
      sku: sku.trim(),
      barcode: barcode.trim(),
      brand: brand.trim(),
      price: Number(price) || 0,
      wholesalePrice: Number(wholesalePrice) || 0,
      cost: Number(cost) || 0,
      stock: resolvedStock,
      ...(cleanBranchStocks ? { branchStocks: cleanBranchStocks } : {}),
      minStock: minStock === '' ? 5 : Math.max(0, Number(minStock) || 0),
      maxStock: maxStock === '' ? 100 : Math.max(0, Number(maxStock) || 0),
      allowDirectSale: isMat ? false : Boolean(allowDirectSale),
      shelfLocation: shelfLocation.trim(),
      weightGram: Math.max(0, Number(weightGram) || 0),
      sessionCount: parsedSessionCount,
      sessionValidityDays: parsedSessionValidity,
      note: prodNote.trim(),
      imageUrl: imageUrl || '',
      isOutOfStock: isMat ? false : editAvailabilityStatus === 'out_of_stock' || editOutOfStock,
      availabilityStatus: isMat ? 'available' : editAvailabilityStatus || (editOutOfStock ? 'out_of_stock' : 'available'),
      dailyCap: isMat ? 0 : Math.max(0, Math.floor(Number(editDailyCap) || 0)),
      trackExpiry: Boolean(editTrackExpiry || cleanLots.length > 0),
      lots: cleanLots,
      trackSerial: !isMat && Boolean(editTrackSerial || mergedSerials.length > 0 || parsedWarrantyMonths > 0),
      warrantyMonths: parsedWarrantyMonths,
      serials: mergedSerials,
      variants: cleanVariants,
      goldWeightChi: !isMat ? Math.max(0, Math.round((Number(editGoldWeightChi) || 0) * 1000) / 1000) : 0,
      goldPurity: !isMat ? String(editGoldPurity || '').trim() : '',
      craftFee: !isMat ? Math.max(0, Math.round(Number(editCraftFee) || 0)) : 0,
      isTester: !isMat && Boolean(editIsTester),
      testerStock: !isMat ? Math.max(0, Number(editTesterStock) || 0) : 0,
    };
    if (typeof onLocalProductPatch === 'function') {
      onLocalProductPatch(editTarget.id, patch);
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', editTarget.id),
        { id: editTarget.id, ...patch, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    setDrawerMode(null);
    setEditTarget(null);
    setMsg(`Đã cập nhật thông tin "${patch.name}".`);
  };

  const openWasteDrawer = (prod = null) => {
    setOpenMenuId(null);
    setWasteProductId(prod?.id || activeProducts[0]?.id || '');
    setWasteQty('1');
    setWasteReason('Hết hạn cuối ngày');
    setWasteNote('');
    setDrawerMode('waste');
  };

  const handleSaveWaste = async (e) => {
    e.preventDefault();
    const prod = activeProducts.find((p) => p.id === wasteProductId) || products.find((p) => p.id === wasteProductId);
    const qty = Number(wasteQty) || 0;
    if (!prod || qty <= 0) return;
    const nextStock = Math.max(0, Math.round(((Number(prod.stock) || 0) - qty) * 10000) / 10000);
    const hasLots = Boolean(prod.trackExpiry || (Array.isArray(prod.lots) && prod.lots.length > 0));
    const nextLots = hasLots ? deductLotsFefo(prod.lots || [], qty).nextLots : null;
    const wastePatch = {
      stock: nextStock,
      ...(nextLots ? { lots: nextLots } : {}),
    };
    if (typeof onLocalProductPatch === 'function') {
      onLocalProductPatch(prod.id, wastePatch);
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', prod.id),
        { id: prod.id, ...wastePatch, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
      const lossAmount = Math.round((Number(prod.cost) || 0) * qty);
      if (lossAmount > 0) {
        const txnId = `TXN-${Date.now().toString().slice(-6)}`;
        setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', txnId), {
          id: txnId,
          isDemo: false,
          type: 'expense',
          category: 'Xuất hủy / Hao hụt',
          amount: lossAmount,
          partner: prod.displayName || prod.name,
          note: `Xuất hủy ${qty} ${prod.displayName || prod.name} (${wasteReason}${wasteNote ? ` • ${wasteNote}` : ''})`,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        }).catch(() => {});
      }
    }
    setDrawerMode(null);
    setMsg(`Đã xuất hủy ${qty} "${prod.displayName || prod.name}" (tồn còn ${nextStock}).`);
    setTimeout(() => setMsg(''), 3500);
  };

  const handleToggleOutOfStock = (prod) => {
    setOpenMenuId(null);
    const next = !prod.isOutOfStock;
    if (typeof onLocalProductPatch === 'function') {
      onLocalProductPatch(prod.id, { isOutOfStock: next });
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', prod.id),
        { id: prod.id, name: prod.name || prod.displayName || 'Sản phẩm', isOutOfStock: next, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    setMsg(next ? `Đã báo tạm hết "${prod.displayName || prod.name}".` : `Đã mở bán lại "${prod.displayName || prod.name}".`);
  };

  const openRecipeDrawer = (prod) => {
    setOpenMenuId(null);
    setRecipeTarget(prod);
    setRecipeIsMaterial(!!prod.isMaterial);
    setRecipeRows(
      Array.isArray(prod.recipe)
        ? prod.recipe.map((r) => {
            const mat = products.find((p) => p.id === r.materialId);
            return {
              ...r,
              bomUnit: r.bomUnit || mat?.unit || 'g',
              conversionFactor:
                Number(r.conversionFactor ?? r.bomConversionFactor) > 0
                  ? String(r.conversionFactor ?? r.bomConversionFactor)
                  : '1',
            };
          })
        : []
    );
    const sz = prod.sizeBomMultipliers || DEFAULT_SIZE_BOM_MULTIPLIERS;
    setRecipeSizeMultipliers({
      M: String(sz.M ?? DEFAULT_SIZE_BOM_MULTIPLIERS.M),
      L: String(sz.L ?? DEFAULT_SIZE_BOM_MULTIPLIERS.L),
      XL: String(sz.XL ?? DEFAULT_SIZE_BOM_MULTIPLIERS.XL),
    });
    const rawTopMap = prod.toppingBomMap && typeof prod.toppingBomMap === 'object' ? prod.toppingBomMap : {};
    setRecipeToppingRows(
      Object.entries(rawTopMap).map(([key, val]) => ({
        id: val?.id || key,
        name: val?.name || key,
        materialId: val?.materialId || '',
        bomQty: String(val?.bomQty ?? val?.qty ?? 0.04),
        bomUnit: val?.bomUnit || 'g',
        conversionFactor: String(val?.conversionFactor ?? 1),
      }))
    );
    setDrawerMode('recipe');
  };

  const handleSaveRecipe = async (e) => {
    e.preventDefault();
    if (!recipeTarget) return;
    const cleanRecipe = recipeIsMaterial
      ? []
      : recipeRows
          .filter((r) => r.materialId && Number(r.qty) > 0)
          .map((r) => {
            const conv = Number(r.conversionFactor);
            return {
              materialId: r.materialId,
              qty: Number(r.qty),
              ...(r.bomUnit ? { bomUnit: String(r.bomUnit).trim() } : {}),
              ...(Number.isFinite(conv) && conv > 0 ? { conversionFactor: conv } : { conversionFactor: 1 }),
            };
          });
    const cleanSizeMultipliers = {
      M: Math.max(0.1, Number(recipeSizeMultipliers.M) || DEFAULT_SIZE_BOM_MULTIPLIERS.M),
      L: Math.max(0.1, Number(recipeSizeMultipliers.L) || DEFAULT_SIZE_BOM_MULTIPLIERS.L),
      XL: Math.max(0.1, Number(recipeSizeMultipliers.XL) || DEFAULT_SIZE_BOM_MULTIPLIERS.XL),
    };
    const cleanToppingBomMap = {};
    if (!recipeIsMaterial) {
      recipeToppingRows.forEach((row) => {
        const key = String(row.id || row.name || '').trim();
        const tName = String(row.name || row.id || '').trim();
        const matId = String(row.materialId || '').trim();
        const bomQtyNum = Math.max(0, Number(row.bomQty) || 0);
        const convNum = Math.max(0.0001, Number(row.conversionFactor) || 1);
        if (!key || !matId || bomQtyNum <= 0) return;
        cleanToppingBomMap[key] = {
          id: key,
          name: tName || key,
          materialId: matId,
          bomQty: bomQtyNum,
          bomUnit: String(row.bomUnit || 'g').trim(),
          conversionFactor: convNum,
        };
      });
    }
    const autoCost = cleanRecipe.length > 0 ? computeRecipeCost(cleanRecipe, products) : Number(recipeTarget.cost || 0);
    const patch = {
      isMaterial: recipeIsMaterial,
      recipe: cleanRecipe,
      sizeBomMultipliers: cleanSizeMultipliers,
      toppingBomMap: cleanToppingBomMap,
      cost: autoCost,
    };
    if (typeof onLocalProductPatch === 'function') {
      onLocalProductPatch(recipeTarget.id, patch);
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', recipeTarget.id),
        {
          id: recipeTarget.id,
          name: recipeTarget.name || recipeTarget.displayName || 'Sản phẩm',
          category: recipeTarget.category || 'Sản phẩm',
          price: Number(recipeTarget.price) || 0,
          stock: Number(recipeTarget.stock ?? 20),
          ...patch,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }
    setDrawerMode(null);
    setMsg(`Đã lưu ${preset?.recipeLabel || 'định lượng'} cho "${recipeTarget.displayName || recipeTarget.name}".`);
  };

  const internalSalesChannels = useMemo(() => {
    const base =
      Array.isArray(catalogs?.salesChannels) && catalogs.salesChannels.length > 0
        ? catalogs.salesChannels
        : ['Tại quán (POS)', 'Mang đi', 'Giao tận nơi', 'Đặt lịch', 'Online', 'Khách sỉ'];
    return Array.from(new Set([...FNB_CHANNELS, ...base]));
  }, [catalogs]);

  const allCategories = useMemo(() => {
    const src = Array.isArray(productCategories) && productCategories.length > 0 ? productCategories : localCategories;
    return src.filter(Boolean);
  }, [productCategories, localCategories]);

  const allOptionGroups = useMemo(() => {
    const src = Array.isArray(optionGroups) && optionGroups.length > 0 ? optionGroups : localOptionGroups;
    return src.filter(Boolean);
  }, [optionGroups, localOptionGroups]);

  const allCombos = useMemo(() => {
    const src = Array.isArray(combos) && combos.length > 0 ? combos : localCombos;
    return src.filter(Boolean);
  }, [combos, localCombos]);

  const allPriceBooks = useMemo(() => {
    const src = Array.isArray(priceBooks) && priceBooks.length > 0 ? priceBooks : localPriceBooks;
    return src.filter(Boolean);
  }, [priceBooks, localPriceBooks]);

  const effectiveCategories = useMemo(
    () => allCategories.filter((c) => c.active !== false && c.status !== 'cancelled' && !c.deletedAt && !c.deletedAtMs),
    [allCategories]
  );

  const effectiveOptionGroups = useMemo(
    () => allOptionGroups.filter((g) => g.active !== false && g.status !== 'cancelled' && !g.deletedAt && !g.deletedAtMs),
    [allOptionGroups]
  );

  const effectiveCombos = useMemo(
    () => allCombos.filter((c) => c.active !== false && c.status !== 'cancelled' && !c.deletedAt && !c.deletedAtMs),
    [allCombos]
  );

  const effectivePriceBooks = useMemo(
    () => allPriceBooks.filter((b) => b.active !== false && b.status !== 'cancelled' && !b.deletedAt && !b.deletedAtMs),
    [allPriceBooks]
  );

  const matchSubStatus = (item) => {
    const isCancelled = item?.active === false || item?.status === 'cancelled' || Boolean(item?.deletedAt || item?.deletedAtMs);
    if (statusFilter === 'active') return !isCancelled;
    if (statusFilter === 'cancelled') return isCancelled;
    return true;
  };

  const isSoftDeletedRecord = (p) =>
    !p || p.active === false || p.status === 'cancelled' || Boolean(p.deletedAt || p.deletedAtMs);

  const activeProducts = useMemo(
    () => (products || []).filter((p) => !isSoftDeletedRecord(p)),
    [products]
  );

  const sellableProducts = useMemo(
    () =>
      activeProducts.filter(
        (p) =>
          !p.isMaterial &&
          !p.isSemiFinished &&
          !String(p.id || '').startsWith('MAT-') &&
          !String(p.id || '').startsWith('SEM-')
      ),
    [activeProducts]
  );

  const persistSubdoc = async (subcol, payload) => {
    if (typeof onSaveSubdoc === 'function') {
      return onSaveSubdoc(subcol, payload);
    }
    const saved = await saveWorkspaceSubdoc(wsId, subcol, payload, { isDemoMode });
    const updater = (prev) => {
      const exists = prev.some((x) => x.id === saved.id);
      return exists ? prev.map((x) => (x.id === saved.id ? { ...x, ...saved } : x)) : [saved, ...prev];
    };
    if (subcol === 'productCategories') setLocalCategories(updater);
    else if (subcol === 'optionGroups') setLocalOptionGroups(updater);
    else if (subcol === 'combos') setLocalCombos(updater);
    else if (subcol === 'priceBooks') setLocalPriceBooks(updater);
    return saved;
  };

  const removeSubdoc = async (subcol, docId) => {
    const softArchive = true;
    if (typeof onDeleteSubdoc === 'function') {
      return onDeleteSubdoc(subcol, docId, { softArchive });
    }
    await deleteWorkspaceSubdoc(wsId, subcol, docId, { isDemoMode, softArchive });
    const updater = (prev) =>
      prev.map((x) => (x.id === docId ? { ...x, active: false, status: 'cancelled', deletedAtMs: Date.now() } : x));
    if (subcol === 'productCategories') setLocalCategories(updater);
    else if (subcol === 'optionGroups') setLocalOptionGroups(updater);
    else if (subcol === 'combos') setLocalCombos(updater);
    else if (subcol === 'priceBooks') setLocalPriceBooks(updater);
  };

  const handleSeedCategoriesFromCatalog = async () => {
    const baseNames = Array.isArray(catalogs?.productCategories) && catalogs.productCategories.length
      ? catalogs.productCategories
      : ['Đồ uống', 'Đồ ăn', 'Đóng chai', 'Topping', 'Combo'];
    setSubSaving(true);
    try {
      for (let i = 0; i < baseNames.length; i += 1) {
        const cname = String(baseNames[i] || '').trim();
        if (!cname) continue;
        await persistSubdoc('productCategories', {
          id: generateRecordId('CAT'),
          name: cname,
          description: '',
          sortOrder: i + 1,
          active: true,
          status: 'active',
          isDemo: false,
        });
      }
      setMsg(`Đã khởi tạo ${baseNames.length} danh mục từ bộ chuẩn.`);
      onToast?.(`Đã khởi tạo ${baseNames.length} danh mục.`, 'success');
    } catch (err) {
      setMsg(`Không thể khởi tạo danh mục: ${translateAppError(err)}`);
    } finally {
      setSubSaving(false);
    }
  };

  const openCatDrawer = (cat = null) => {
    setEditingCat(cat);
    setCatForm({
      name: cat?.name || '',
      description: cat?.description || '',
      sortOrder: String(cat?.sortOrder ?? effectiveCategories.length + 1),
      active: cat?.active !== false,
    });
    setSubFormError('');
    setCatDrawerOpen(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (subSaving) return;
    const cleanName = catForm.name.trim();
    if (!cleanName) {
      setSubFormError('Vui lòng nhập tên danh mục.');
      return;
    }
    setSubSaving(true);
    setSubFormError('');
    try {
      const catId = editingCat?.id || generateRecordId('CAT');
      await persistSubdoc('productCategories', {
        ...(editingCat || {}),
        id: catId,
        name: cleanName,
        description: catForm.description.trim(),
        sortOrder: Math.max(0, Number(catForm.sortOrder) || 0),
        active: Boolean(catForm.active),
        status: catForm.active ? 'active' : 'cancelled',
        isDemo: false,
      });
      onLogAudit?.(editingCat ? 'UPDATE' : 'CREATE', 'Danh mục hàng hóa', `${editingCat ? 'Cập nhật' : 'Thêm'} danh mục "${cleanName}" (${catId})`);
      setMsg(editingCat ? `Đã cập nhật danh mục "${cleanName}".` : `Đã thêm danh mục "${cleanName}".`);
      setCatDrawerOpen(false);
    } catch (err) {
      setSubFormError(`Không thể lưu danh mục: ${translateAppError(err)}`);
    } finally {
      setSubSaving(false);
    }
  };

  const openOptDrawer = (grp = null) => {
    setEditingOpt(grp);
    setOptForm({
      name: grp?.name || '',
      selectionType: grp?.selectionType === 'multi' ? 'multi' : 'single',
      required: Boolean(grp?.required),
      active: grp?.active !== false,
      options:
        Array.isArray(grp?.options) && grp.options.length > 0
          ? grp.options.map((o) => ({ name: o.name || '', extraPrice: String(Number(o.extraPrice) || 0) }))
          : [{ name: '', extraPrice: '0' }],
    });
    setSubFormError('');
    setOptDrawerOpen(true);
  };

  const handleSaveOptionGroup = async (e) => {
    e.preventDefault();
    if (subSaving) return;
    const cleanName = optForm.name.trim();
    if (!cleanName) {
      setSubFormError('Vui lòng nhập tên nhóm lựa chọn.');
      return;
    }
    const cleanOpts = (optForm.options || [])
      .filter((o) => String(o.name || '').trim())
      .map((o) => ({ name: String(o.name).trim(), extraPrice: Math.max(0, Number(o.extraPrice) || 0) }));
    if (cleanOpts.length === 0) {
      setSubFormError('Vui lòng nhập ít nhất 1 lựa chọn (VD: Size L, Trân châu trắng...).');
      return;
    }
    setSubSaving(true);
    setSubFormError('');
    try {
      const optId = editingOpt?.id || generateRecordId('OPT');
      await persistSubdoc('optionGroups', {
        ...(editingOpt || {}),
        id: optId,
        name: cleanName,
        selectionType: optForm.selectionType === 'multi' ? 'multi' : 'single',
        required: Boolean(optForm.required),
        options: cleanOpts,
        active: Boolean(optForm.active),
        status: optForm.active ? 'active' : 'cancelled',
        isDemo: false,
      });
      onLogAudit?.(editingOpt ? 'UPDATE' : 'CREATE', 'Nhóm lựa chọn', `${editingOpt ? 'Cập nhật' : 'Thêm'} nhóm "${cleanName}" (${optId})`);
      setMsg(editingOpt ? `Đã cập nhật nhóm "${cleanName}".` : `Đã thêm nhóm lựa chọn "${cleanName}".`);
      setOptDrawerOpen(false);
    } catch (err) {
      setSubFormError(`Không thể lưu nhóm lựa chọn: ${translateAppError(err)}`);
    } finally {
      setSubSaving(false);
    }
  };

  const openComboDrawer = (cmb = null) => {
    setEditingCombo(cmb);
    const firstProd = sellableProducts[0];
    setComboForm({
      name: cmb?.name || '',
      category: cmb?.category || 'Combo',
      price: cmb?.price !== undefined ? String(cmb.price) : '',
      active: cmb?.active !== false,
      items:
        Array.isArray(cmb?.items) && cmb.items.length > 0
          ? cmb.items.map((it) => ({
              productId: it.productId || it.id,
              name: it.name || '',
              qty: String(Math.max(1, Number(it.qty) || 1)),
            }))
          : firstProd
          ? [{ productId: firstProd.id, name: firstProd.displayName || firstProd.name, qty: '1' }]
          : [],
    });
    setSubFormError('');
    setComboDrawerOpen(true);
  };

  const handleSaveCombo = async (e) => {
    e.preventDefault();
    if (subSaving) return;
    const cleanName = comboForm.name.trim();
    if (!cleanName) {
      setSubFormError('Vui lòng nhập tên Combo.');
      return;
    }
    const cleanItems = (comboForm.items || [])
      .filter((it) => it.productId && Number(it.qty) > 0)
      .map((it) => {
        const prod = sellableProducts.find((p) => p.id === it.productId);
        return {
          productId: it.productId,
          name: prod?.displayName || prod?.name || it.name || it.productId,
          unitPrice: Number(prod?.price) || 0,
          qty: Math.max(1, Number(it.qty) || 1),
        };
      });
    if (cleanItems.length === 0) {
      setSubFormError('Vui lòng chọn ít nhất 1 mặt hàng thành phần cho Combo.');
      return;
    }
    const retailTotal = cleanItems.reduce((s, it) => s + it.unitPrice * it.qty, 0);
    setSubSaving(true);
    setSubFormError('');
    try {
      const cmbId = editingCombo?.id || generateRecordId('CMB');
      await persistSubdoc('combos', {
        ...(editingCombo || {}),
        id: cmbId,
        name: cleanName,
        category: comboForm.category.trim() || 'Combo',
        price: Math.max(0, Number(comboForm.price) || 0),
        retailTotal,
        items: cleanItems,
        active: Boolean(comboForm.active),
        status: comboForm.active ? 'active' : 'cancelled',
        isDemo: false,
      });
      onLogAudit?.(editingCombo ? 'UPDATE' : 'CREATE', 'Combo', `${editingCombo ? 'Cập nhật' : 'Thêm'} Combo "${cleanName}" (${cmbId})`);
      setMsg(editingCombo ? `Đã cập nhật Combo "${cleanName}".` : `Đã thêm Combo "${cleanName}".`);
      setComboDrawerOpen(false);
    } catch (err) {
      setSubFormError(`Không thể lưu Combo: ${translateAppError(err)}`);
    } finally {
      setSubSaving(false);
    }
  };

  const openPriceBookDrawer = (pb = null) => {
    setEditingPb(pb);
    const firstProd = sellableProducts[0];
    const initChannel = pb?.channel || internalSalesChannels[0] || 'Tại quán';
    const defComm = FNB_DELIVERY_APP_COMMISSIONS[initChannel];
    setPbForm({
      name: pb?.name || '',
      channel: initChannel,
      adjustPercent:
        pb?.adjustPercent !== undefined && pb?.adjustPercent !== null && pb?.adjustPercent !== ''
          ? String(pb.adjustPercent)
          : '',
      commissionPercent:
        pb?.commissionPercent !== undefined && pb?.commissionPercent !== null && pb?.commissionPercent !== ''
          ? String(pb.commissionPercent)
          : defComm !== undefined
          ? String(defComm)
          : '',
      note: pb?.note || '',
      active: pb?.active !== false,
      items:
        Array.isArray(pb?.items) && pb.items.length > 0
          ? pb.items.map((it) => ({
              productId: it.productId,
              name: it.name || '',
              customPrice: String(Number(it.customPrice ?? it.price) || 0),
            }))
          : firstProd
          ? [{ productId: firstProd.id, name: firstProd.displayName || firstProd.name, customPrice: String(Number(firstProd.price) || 0) }]
          : [],
    });
    setSubFormError('');
    setPbDrawerOpen(true);
  };

  const handleApplyChannelAdjustToAllMenu = () => {
    const pct = Number(pbForm.adjustPercent) || 0;
    const nextItems = sellableProducts.map((p) => ({
      productId: p.id,
      name: p.displayName || p.name,
      customPrice: String(computeChannelAdjustedPrice(Number(p.price) || 0, { adjustPercent: pct }, p.id)),
    }));
    setPbForm((f) => ({ ...f, items: nextItems }));
  };

  const handleSavePriceBook = async (e) => {
    e.preventDefault();
    if (subSaving) return;
    const cleanName = pbForm.name.trim();
    if (!cleanName) {
      setSubFormError('Vui lòng nhập tên bảng giá / thực đơn.');
      return;
    }
    const cleanItems = (pbForm.items || [])
      .filter((it) => it.productId)
      .map((it) => {
        const prod = sellableProducts.find((p) => p.id === it.productId);
        return {
          productId: it.productId,
          name: prod?.displayName || prod?.name || it.name || it.productId,
          basePrice: Number(prod?.price) || 0,
          customPrice: Math.max(0, Number(it.customPrice) || 0),
        };
      });
    const pricesMap = {};
    cleanItems.forEach((it) => {
      pricesMap[it.productId] = it.customPrice;
    });
    const adjustPctNum = pbForm.adjustPercent !== '' ? Number(pbForm.adjustPercent) || 0 : 0;
    const commPctNum = pbForm.commissionPercent !== '' ? Math.max(0, Math.min(100, Number(pbForm.commissionPercent) || 0)) : 0;
    setSubSaving(true);
    setSubFormError('');
    try {
      const pbId = editingPb?.id || generateRecordId('PRB');
      await persistSubdoc('priceBooks', {
        ...(editingPb || {}),
        id: pbId,
        name: cleanName,
        channel: pbForm.channel || internalSalesChannels[0] || 'Tại quán',
        adjustPercent: adjustPctNum,
        commissionPercent: commPctNum,
        prices: pricesMap,
        note: pbForm.note.trim(),
        items: cleanItems,
        active: Boolean(pbForm.active),
        status: pbForm.active ? 'active' : 'cancelled',
        isDemo: false,
      });
      onLogAudit?.(editingPb ? 'UPDATE' : 'CREATE', 'Bảng giá / Thực đơn', `${editingPb ? 'Cập nhật' : 'Thêm'} bảng giá "${cleanName}" (${pbId})`);
      setMsg(editingPb ? `Đã cập nhật bảng giá "${cleanName}".` : `Đã thêm bảng giá "${cleanName}".`);
      setPbDrawerOpen(false);
    } catch (err) {
      setSubFormError(`Không thể lưu bảng giá: ${translateAppError(err)}`);
    } finally {
      setSubSaving(false);
    }
  };

  const handleImportExcelFile = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        setMsg('File Excel không có dữ liệu.');
        return;
      }
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheetName], { defval: '' });
      if (!Array.isArray(rows) || rows.length === 0) {
        setMsg('Không tìm thấy dòng sản phẩm nào trong file Excel.');
        return;
      }
      let importedCount = 0;
      let skippedQuota = 0;
      const prefix = isMaterialsMode ? 'MAT' : 'PRD';
      for (let i = 0; i < rows.length; i += 1) {
        const r = rows[i] || {};
        const rawName = String(
          r.TenSanPham || r['Tên sản phẩm'] || r['Ten'] || r['Tên'] || r.name || r.Name || ''
        ).trim();
        if (!rawName) continue;
        if (!canCreateProduct(products.length + importedCount, limits)) {
          skippedQuota += 1;
          continue;
        }
        const rawCat = String(
          r.DanhMuc || r['Danh mục'] || r.category || r.Category || (isMaterialsMode ? 'Nguyên liệu' : 'Sản phẩm')
        ).trim();
        const rawUnit = String(r.DonVi || r['Đơn vị'] || r.unit || r.Unit || 'Cái').trim() || 'Cái';
        const rawPrice = Number(String(r.GiaBan ?? r['Giá bán'] ?? r.price ?? 0).replace(/[^\d.-]/g, '')) || 0;
        const rawCost = Number(String(r.GiaVon ?? r['Giá vốn'] ?? r.cost ?? 0).replace(/[^\d.-]/g, '')) || 0;
        const rawStock = Number(String(r.TonKho ?? r['Tồn kho'] ?? r.stock ?? 0).replace(/[^\d.-]/g, '')) || 0;
        const rawBarcode = String(r.MaVach || r['Mã vạch'] || r.barcode || '').trim();
        const rawSku = String(r.SKU || r.sku || r.Ma || '').trim();
        const rawWeightCell =
          r.TrongLuongGram ?? r['Trọng lượng (gram)'] ?? r['Trọng lượng'] ?? r.weightGram ?? r.WeightGram;
        const parsedWeight = Number(String(rawWeightCell ?? '').replace(/[^\d.-]/g, ''));
        const resolvedWeightGram =
          rawWeightCell !== undefined && String(rawWeightCell).trim() !== '' && Number.isFinite(parsedWeight)
            ? Math.max(0, parsedWeight)
            : isMaterialsMode
            ? 0
            : 250;

        const rawLotCode = String(r.SoLo ?? r['Số lô'] ?? r.lotCode ?? r.LotCode ?? '').trim();
        const rawExpiryCell = r.HanSuDung ?? r['Hạn sử dụng'] ?? r.expiryDate ?? r.ExpiryDate ?? '';
        const normExpiry = normalizeExpiryIso(rawExpiryCell);
        const rawSizeCell = String(r.Size ?? r.size ?? '').trim();
        const rawColorCell = String(r.MauSac ?? r['Màu sắc'] ?? r.color ?? r.Color ?? '').trim();

        const hasLots = Boolean(rawLotCode || normExpiry);
        const initialLots = hasLots
          ? addOrMergeLot([], {
              lotCode: rawLotCode,
              expiryDate: normExpiry,
              qty: Math.max(0, rawStock),
              cost: Math.max(0, rawCost),
            })
          : [];
        const hasMatrix = !isMaterialsMode && Boolean(rawSizeCell || rawColorCell);
        const initialVariants = hasMatrix
          ? generateVariantMatrix({
              sizes: rawSizeCell,
              colors: rawColorCell,
              basePrice: Math.max(0, rawPrice),
              baseCost: Math.max(0, rawCost),
              baseSku: rawSku,
            }).map((v, vIdx, arr) => {
              const totalStk = Math.max(0, rawStock);
              if (arr.length <= 1 || totalStk <= 0) {
                return { ...v, stock: vIdx === 0 ? totalStk : 0 };
              }
              const variantStk = Number.isInteger(totalStk)
                ? Math.floor(totalStk / arr.length) + (vIdx === 0 ? totalStk % arr.length : 0)
                : vIdx === 0
                ? totalStk
                : 0;
              return { ...v, stock: variantStk };
            })
          : [];

        const id = generateRecordId(prefix);
        const storedName = privacyPin ? await encryptText(rawName, privacyPin) : rawName;
        const newProd = {
          id,
          name: storedName,
          category: isMaterialsMode ? 'Nguyên liệu' : rawCat || 'Sản phẩm',
          unit: rawUnit,
          sku: rawSku,
          barcode: rawBarcode,
          price: Math.max(0, rawPrice),
          cost: Math.max(0, rawCost),
          stock: Math.max(0, rawStock),
          minStock: 5,
          maxStock: 100,
          weightGram: resolvedWeightGram,
          allowDirectSale: !isMaterialsMode,
          isMaterial: isMaterialsMode,
          isSemiFinished: false,
          isDemo: false,
          ...(hasLots ? { trackExpiry: true, lots: initialLots } : {}),
          ...(initialVariants.length > 0 ? { variants: initialVariants } : {}),
        };
        onLocalProductAdd?.({ ...newProd, displayName: rawName });
        if (user?.uid && wsId) {
          await setDoc(doc(db, 'webapp_workspaces', wsId, 'products', id), {
            ...newProd,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        importedCount += 1;
      }
      if (skippedQuota > 0 && user?.uid) {
        await trackQuotaHitTelemetry(user.uid).catch(() => {});
      }
      onLogAudit?.('CREATE', 'Nhập Excel hàng hóa', `Nhập ${importedCount} mặt hàng từ "${file.name}"`);
      const summary =
        skippedQuota > 0
          ? `Đã nhập ${importedCount} mặt hàng (${skippedQuota} dòng vượt hạn mức gói).`
          : `Đã nhập thành công ${importedCount} mặt hàng từ Excel.`;
      setMsg(summary);
      onToast?.(summary, skippedQuota > 0 ? 'error' : 'success');
    } catch (err) {
      const errMsg = `Không thể đọc file Excel: ${translateAppError(err, 'Vui lòng kiểm tra định dạng tệp Excel.')}`;
      setMsg(errMsg);
      onToast?.(errMsg, 'error');
    }
  };

  const handleRowPhotoSelect = async (e) => {
    const inputEl = e.target;
    const f = inputEl?.files?.[0];
    if (inputEl) inputEl.value = '';
    const target = rowPhotoTargetRef.current;
    if (!f || !target) return;
    setMsg('');
    try {
      const dataUrl = await resizeImageToDataUrl(f, 280);
      if (typeof onLocalImageUpdate === 'function') {
        onLocalImageUpdate(target.id, dataUrl);
      }
      if (user?.uid && wsId) {
        if (!workspace) {
          await setDoc(
            doc(db, 'webapp_workspaces', wsId),
            {
              ownerUid: user.uid,
              appId: 'pos',
              name: 'Cửa hàng của tôi',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
        await setDoc(
          doc(db, 'webapp_workspaces', wsId, 'products', target.id),
          {
            id: target.id,
            name: target.name || target.displayName || 'Sản phẩm',
            category: target.category || 'Sản phẩm',
            price: Number(target.price) || 0,
            cost: Number(target.cost) || 0,
            stock: Number(target.stock ?? 20),
            imageUrl: dataUrl,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      const okMsg = `Đã cập nhật ảnh cho "${target.displayName || target.name}".`;
      setMsg(okMsg);
      onToast?.(okMsg, 'success');
    } catch (err) {
      const errMsg = translateAppError(err, 'Không thể cập nhật ảnh.');
      setMsg(errMsg);
      onToast?.(errMsg, 'error');
    }
  };

  const isRentalStudio = useMemo(() => isRentalStudioIndustry(preset), [preset]);
  const rentalAvailability = useMemo(
    () => computeRentalAvailability(products, orders),
    [products, orders]
  );
  const hasAnyRentedItems = useMemo(
    () => Object.values(rentalAvailability.byProductId || {}).some((info) => info.rentedQty > 0),
    [rentalAvailability]
  );
  const showRentalMode = !isMaterialsMode && (isRentalStudio || hasAnyRentedItems);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      const isCancelled = p.active === false || p.status === 'cancelled' || Boolean(p.deletedAt || p.deletedAtMs);
      if (statusFilter === 'active' && isCancelled) return false;
      if (statusFilter === 'cancelled' && !isCancelled) return false;
      const idStr = String(p.id || '').toUpperCase();
      const isMat = Boolean(p.isMaterial) || idStr.startsWith('MAT-');
      const isSem = Boolean(p.isSemiFinished) || idStr.startsWith('SEM-');
      const hasRecipe = Array.isArray(p.recipe) && p.recipe.length > 0;
      const isCombo = !isMat && !isSem && hasRecipe && p.deductMode !== 'finished';
      const isManufactured = !isMat && !isSem && hasRecipe && p.deductMode === 'finished';

      if (isMaterialsMode) {
        if (!isMat && !isSem) return false;
        const matchMatTab =
          stockKindFilter === 'all' ||
          (stockKindFilter === 'mat' && isMat) ||
          (stockKindFilter === 'sem' && isSem);
        if (!matchMatTab) return false;
      } else {
        if (isMat || isSem) return false;
        const matchComTab =
          stockKindFilter === 'all' ||
          (stockKindFilter === 'trade' && !hasRecipe) ||
          (stockKindFilter === 'mfg' && isManufactured) ||
          (stockKindFilter === 'combo' && isCombo);
        if (!matchComTab) return false;
        if (showRentalMode && rentalFilter === 'rented') {
          const rInfo = rentalAvailability.byProductId[p.id];
          if (!rInfo || rInfo.rentedQty <= 0) return false;
        }
      }

      if (expiryFilter !== 'ALL') {
        const nearestLot = getNearestExpiryLot(p.lots);
        const alert = getExpiryAlertMeta(nearestLot?.expiryDate, todayIso, 30);
        if (expiryFilter === 'expired' && alert.level !== 'expired') return false;
        if (expiryFilter === 'expiring_soon' && alert.level !== 'expiring_soon') return false;
        if (expiryFilter === 'ok' && alert.level !== 'ok') return false;
      }

      const matchQ =
        !q ||
        (p.displayName || p.name || '').toLowerCase().includes(q) ||
        (p.id || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q);
      return matchQ;
    });
  }, [products, query, stockKindFilter, expiryFilter, rentalFilter, showRentalMode, rentalAvailability, statusFilter, isMaterialsMode, todayIso]);

  const semiFinishedItems = useMemo(
    () =>
      products.filter(
        (p) =>
          p.active !== false &&
          p.status !== 'cancelled' &&
          (p.isSemiFinished ||
            String(p.id || '').toUpperCase().startsWith('SEM-') ||
            String(p.category || '').toLowerCase() === 'bán thành phẩm')
      ),
    [products]
  );

  const handleConfirmPrep = async (e) => {
    e.preventDefault();
    const target = semiFinishedItems.find((p) => p.id === prepTargetId) || semiFinishedItems[0];
    if (!target) return;
    const qtyNum = Math.max(0.1, Number(prepQty) || 1);
    const nextSemStock = Number(((Number(target.stock) || 0) + qtyNum).toFixed(2));
    onLocalProductPatch?.(target.id, { stock: nextSemStock });
    if (user?.uid && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'products', target.id), { stock: nextSemStock, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    }
    const recipe = Array.isArray(target.recipe) ? target.recipe : [];
    recipe.forEach((r) => {
      const mat = products.find((p) => p.id === r.materialId);
      if (!mat) return;
      const used = Math.max(0, Number(r.qty) || 0) * qtyNum;
      const nextMatStock = Math.max(0, Number(((Number(mat.stock) || 0) - used).toFixed(2)));
      onLocalProductPatch?.(mat.id, { stock: nextMatStock });
      if (user?.uid && wsId) {
        setDoc(doc(db, 'webapp_workspaces', wsId, 'products', mat.id), { stock: nextMatStock, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
      }
    });
    setDrawerMode(null);
    setMsg(`Đã sơ chế +${qtyNum} "${target.displayName || target.name}" và tự động trừ nguyên liệu.`);
  };

  const handleConfirmStocktake = async (e) => {
    e.preventDefault();
    const target = products.find((p) => p.id === stocktakeId) || products[0];
    if (!target) return;
    const bookQty = Number(target.stock || 0);
    const actualNum = Math.max(0, Number(stocktakeActual) || 0);
    const diffQty = Number((actualNum - bookQty).toFixed(3));
    const diffValue = Math.round(diffQty * (Number(target.cost) || 0));
    const noteText = stocktakeNote.trim();
    const patch = {
      stock: actualNum,
      lastStocktakeDiffQty: diffQty,
      lastStocktakeDiffValue: diffValue,
      ...(noteText ? { lastStocktakeNote: noteText } : {}),
    };
    onLocalProductPatch?.(target.id, patch);
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', target.id),
        { ...patch, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    onLogAudit?.(
      'UPDATE',
      'Kiểm kho',
      `Kiểm kho "${target.displayName || target.name}" (${target.id}): Tồn máy ${bookQty}, Thực tế ${actualNum}, SL lệch ${diffQty > 0 ? `+${diffQty}` : diffQty}, Giá trị lệch ${diffValue > 0 ? '+' : ''}${formatVnd(diffValue)}${noteText ? ` (${noteText})` : ''}`
    );
    setDrawerMode(null);
    setStocktakeNote('');
    setMsg(`Đã cập nhật tồn kho thực tế "${target.displayName || target.name}" thành ${actualNum} (Lệch ${diffQty > 0 ? `+${diffQty}` : diffQty}).`);
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    const keepOpen = keepCreateOpenRef.current;
    keepCreateOpenRef.current = false;
    const trimmedName = cName.trim();
    if (!trimmedName) return;
    if (!canCreateProduct(products.length, limits)) {
      if (user?.uid) await trackQuotaHitTelemetry(user.uid);
      const limitMsg = 'Đã chạm giới hạn số sản phẩm của gói hiện tại.';
      setMsg(limitMsg);
      if (keepOpen) setCreateFeedback(limitMsg);
      return;
    }

    const prefix = cItemKind === 'MAT' ? 'MAT' : cItemKind === 'SEM' ? 'SEM' : 'PRD';
    const id = generateRecordId(prefix);
    const cleanRecipe =
      cItemKind !== 'MAT'
        ? cNewRecipeRows
            .filter((r) => r.materialId && Number(r.qty) > 0)
            .map((r) => ({ materialId: r.materialId, qty: Number(r.qty) }))
        : [];
    const autoCost = cleanRecipe.length > 0 ? computeRecipeCost(cleanRecipe, products) : 0;
    const finalCost = cleanRecipe.length > 0 ? autoCost : (Number(cCost) || 0);
    // Thành phẩm SX & Combo không cho nhập tồn tay lúc tạo (tránh tạo tồn ảo khi NVL chưa đủ)
    const isManufacturedOrCombo = cItemKind === 'PRD' && cleanRecipe.length > 0;
    const cleanVariants = cItemKind !== 'MAT' ? normalizeEditableVariants(cVariants) : [];
    const cleanLots = normalizeEditableLots(cLots);
    const parsedWarrantyMonths = cItemKind === 'MAT' ? 0 : Math.max(0, Math.floor(Number(cWarrantyMonths) || 0));
    const mergedCreateSerials = cItemKind === 'MAT'
      ? []
      : addSerialsToProduct(cSerials, parseSerialBatchInput(cSerialBatchInput), {
          warrantyMonths: parsedWarrantyMonths,
        });
    const hasMatrixStock = hasVariantMatrixStock(cleanVariants);
    const finalInitialStock = isManufacturedOrCombo
      ? 0
      : hasMatrixStock
      ? sumVariantStocks(cleanVariants)
      : Number(cStock) || 0;
    const storedName = privacyPin ? await encryptText(trimmedName, privacyPin) : trimmedName;
    const parsedSessionCount = cItemKind === 'MAT'
      ? 0
      : Math.max(0, Math.min(200, Math.floor(Number(cSessionCount) || 0)));
    const parsedSessionValidity = cItemKind === 'MAT'
      ? 0
      : Math.max(0, Math.floor(Number(cSessionValidityDays) || 0));
    const baseProduct = {
      id,
      name: storedName,
      category: cItemKind === 'MAT' ? 'Nguyên liệu' : cItemKind === 'SEM' ? 'Bán thành phẩm' : (cCategory.trim() || 'Sản phẩm'),
      unit: cUnitName || 'Cái',
      sku: cSku.trim(),
      barcode: cBarcode.trim(),
      brand: cBrand.trim(),
      price: Number(cPrice) || 0,
      wholesalePrice: Number(cWholesalePrice) || 0,
      cost: finalCost,
      stock: finalInitialStock,
      minStock: cMinStock === '' ? 5 : Math.max(0, Number(cMinStock) || 0),
      maxStock: cMaxStock === '' ? 100 : Math.max(0, Number(cMaxStock) || 0),
      allowDirectSale: cItemKind === 'MAT' ? false : Boolean(cAllowDirectSale),
      shelfLocation: cShelfLocation.trim(),
      weightGram: Math.max(0, Number(cWeightGram) || 0),
      sessionCount: parsedSessionCount,
      sessionValidityDays: parsedSessionValidity,
      isMaterial: cItemKind === 'MAT',
      isSemiFinished: cItemKind === 'SEM',
      isDemo: false,
      createdAtMs: Date.now(),
      trackExpiry: Boolean(cTrackExpiry || cleanLots.length > 0),
      lots: cleanLots,
      trackSerial: cItemKind !== 'MAT' && Boolean(cTrackSerial || mergedCreateSerials.length > 0 || parsedWarrantyMonths > 0),
      warrantyMonths: parsedWarrantyMonths,
      serials: mergedCreateSerials,
      variants: cleanVariants,
      goldWeightChi: cItemKind !== 'MAT' ? Math.max(0, Math.round((Number(cGoldWeightChi) || 0) * 1000) / 1000) : 0,
      goldPurity: cItemKind !== 'MAT' ? String(cGoldPurity || '').trim() : '',
      craftFee: cItemKind !== 'MAT' ? Math.max(0, Math.round(Number(cCraftFee) || 0)) : 0,
      isTester: cItemKind !== 'MAT' && Boolean(cIsTester),
      testerStock: cItemKind !== 'MAT' ? Math.max(0, Number(cTesterStock) || 0) : 0,
      availabilityStatus: cItemKind === 'MAT' ? 'available' : cAvailabilityStatus || 'available',
      isOutOfStock: cItemKind !== 'MAT' && cAvailabilityStatus === 'out_of_stock',
      dailyCap: cItemKind === 'MAT' ? 0 : Math.max(0, Math.floor(Number(cDailyCap) || 0)),
      ...(cleanRecipe.length > 0 ? { recipe: cleanRecipe, deductMode: cDeductMode } : {}),
      note: cProdNote.trim(),
      imageUrl: cImageUrl || '',
    };

    onLocalProductAdd?.({ ...baseProduct, displayName: trimmedName });
    if (user?.uid && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'products', id), {
        ...baseProduct,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        const errMsg = `Không thể lưu sản phẩm "${trimmedName}" lên máy chủ: ${translateAppError(err, 'Vui lòng kiểm tra kết nối mạng.')}`;
        setMsg(errMsg);
        onToast?.(errMsg, 'error');
      });
    }

    const savedKind = cItemKind;
    if (keepOpen) {
      clearCreateDraft({
        resetTo: {
          ...defaultProductCreateDraft,
          itemKind: savedKind,
          category:
            savedKind === 'MAT'
              ? 'Nguyên liệu'
              : savedKind === 'SEM'
              ? 'Bán thành phẩm'
              : catalogCategoryOptions[0] || 'Sản phẩm',
          allowDirectSale: savedKind === 'PRD',
          weightGram: savedKind === 'PRD' ? '250' : '0',
          deductMode: savedKind === 'MAT' ? 'recipe' : 'finished',
        },
      });
    } else {
      clearCreateDraft();
    }
    setShowCreateTier2(false);
    onLogAudit?.('CREATE', 'Sản phẩm & Định lượng', `Thêm ${savedKind === 'MAT' ? 'nguyên liệu' : savedKind === 'SEM' ? 'bán thành phẩm' : 'sản phẩm'} "${trimmedName}" (${id})`);
    const okMsg = `Đã thêm "${trimmedName}" (${id}).`;
    setMsg(okMsg);
    if (keepOpen) {
      setCreateFeedback(okMsg);
    } else {
      setCreateFeedback('');
      setDrawerMode(null);
    }
  };

  const handleDeleteProduct = async (id) => {
    setOpenMenuId(null);
    const nowMs = Date.now();
    onLocalProductPatch?.(id, { active: false, status: 'cancelled', deletedAtMs: nowMs });
    onLogAudit?.('ARCHIVE', 'Sản phẩm & Định lượng', `Ngừng kinh doanh / Hủy mặt hàng ${id}`);
    if (user?.uid && wsId && !isDemoMode) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', id),
        { active: false, status: 'cancelled', deletedAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    setMsg(`Đã chuyển ${id} sang Ngừng kinh doanh / Đã hủy.`);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (user?.uid && wsId) {
      await setDoc(
        doc(db, 'webapp_workspaces', wsId),
        {
          shopName: shopName.trim() || 'Cửa hàng của tôi',
          bankBin: bankBin.trim(),
          accountNo: accountNo.trim(),
          accountName: accountName.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    setPrivacyPin(pinInput);
    setDrawerMode(null);
    setMsg('Đã lưu thông tin cửa hàng, VietQR & Mã hóa.');
  };

  const runExportExcel = () => {
    const usedExports = Number(usage?.proActionsCount || 0);
    if (!canUseProAction(usedExports, limits)) {
      const limitMsg = `Đã hết ${limits?.monthlyProActions || 30} lượt xuất Excel / tháng của gói hiện tại. Vui lòng nâng cấp để xuất tiếp.`;
      setMsg(limitMsg);
      onToast?.(limitMsg, 'error');
      return;
    }
    const wb = XLSX.utils.book_new();
    const prodRows = products.map((p) => {
      const { isMat, isSem } = getKindFlags(p);
      const wVal =
        p.weightGram !== undefined && p.weightGram !== null && p.weightGram !== ''
          ? Math.max(0, Number(p.weightGram) || 0)
          : isMat || isSem
          ? 0
          : 250;
      const nearestLot = getNearestExpiryLot(p.lots);
      const activeVariants = Array.isArray(p.variants)
        ? p.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled')
        : [];
      const sizeList = Array.from(new Set(activeVariants.map((v) => String(v.size || '').trim()).filter(Boolean)));
      const colorList = Array.from(new Set(activeVariants.map((v) => String(v.color || '').trim()).filter(Boolean)));
      return {
        Ma: p.id,
        TenSanPham: p.displayName || p.name,
        DanhMuc: p.category || '',
        'Mã vạch': p.barcode || '',
        GiaBan: p.price || 0,
        GiaVon: p.cost || 0,
        TonKho: p.stock || 0,
        TrongLuongGram: wVal,
        SoLo: nearestLot?.lotCode || '',
        HanSuDung: nearestLot ? formatExpiryDmy(nearestLot.expiryDate) : '',
        Size: sizeList.join(', '),
        MauSac: colorList.join(', '),
      };
    });
    const orderRows = (orders || []).map((o) => ({
      MaDon: o.id,
      TongTien: o.total || 0,
      GiamGia: o.discount || 0,
      PhuongThuc: o.paymentMethod || 'cash',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodRows), 'SanPham');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(orderRows), 'DonHang');
    XLSX.writeFile(wb, `FileDiLam_POS_${new Date().toISOString().slice(0, 10)}.xlsx`);
    Promise.resolve(onIncrementProAction?.()).catch(() => {});
    const okMsg = 'Đã xuất file Excel sản phẩm và đơn hàng.';
    setMsg(okMsg);
    onToast?.(okMsg, 'success');
  };

  const handleExportExcel = () => {
    const usedExports = Number(usage?.proActionsCount || 0);
    if (!canUseProAction(usedExports, limits)) {
      const limitMsg = `Đã hết ${limits?.monthlyProActions || 30} lượt xuất Excel / tháng của gói hiện tại. Vui lòng nâng cấp để xuất tiếp.`;
      setMsg(limitMsg);
      onToast?.(limitMsg, 'error');
      return;
    }
    if (resolvedSecurityConfig?.requirePwdOnExcelExport && user) {
      setPwdExportOpen(true);
      return;
    }
    runExportExcel();
  };

  const handleDeleteAll = async () => {
    setConfirmDeleteAllOpen(true);
  };

  const executeDeleteAll = async () => {
    await deleteWorkspaceCompletely(user);
    window.location.reload();
  };

  const handleOpenNewMaterialOrProduct = () => {
    setCreateFeedback('');
    setShowCreateTier2(false);
    setDrawerMode('product');
  };

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Unified Sticky Toolbar */}
      <header data-tour="inv-toolbar" className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <div className="relative w-40 sm:w-44 xl:w-56 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                !isMaterialsMode && activeTab === 'categories'
                  ? 'Tìm tên, mã danh mục...'
                  : !isMaterialsMode && activeTab === 'options'
                  ? 'Tìm nhóm lựa chọn...'
                  : !isMaterialsMode && activeTab === 'combos'
                  ? 'Tìm tên, mã Combo...'
                  : !isMaterialsMode && activeTab === 'price_books'
                  ? 'Tìm tên bảng giá, kênh...'
                  : 'Tìm tên, mã SP, mã vạch...'
              }
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa từ khóa"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {(isMaterialsMode || activeTab === 'all') && (
            <>
              <FilterDropdown
                label="Loại hàng"
                value={stockKindFilter}
                onChange={setStockKindFilter}
                options={
                  isMaterialsMode
                    ? [
                        { value: 'all', label: 'Tất cả nguyên liệu & bán thành phẩm' },
                        { value: 'mat', label: 'Nguyên liệu' },
                        { value: 'sem', label: 'Bán thành phẩm' },
                      ]
                    : [
                        { value: 'all', label: 'Tất cả' },
                        { value: 'trade', label: 'Hàng mua bán' },
                        { value: 'mfg', label: 'Hàng tự sản xuất' },
                        { value: 'combo', label: 'Combo / Set' },
                      ]
                }
              />
              <FilterDropdown
                label="Hạn sử dụng"
                value={expiryFilter}
                onChange={setExpiryFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả' },
                  { value: 'expired', label: 'Đã hết hạn' },
                  { value: 'expiring_soon', label: 'Cận date ≤ 30 ngày' },
                  { value: 'ok', label: 'Còn hạn' },
                ]}
              />
              {showRentalMode && (
                <FilterDropdown
                  label="Cho thuê"
                  value={rentalFilter}
                  onChange={setRentalFilter}
                  options={[
                    { value: 'ALL', label: 'Tất cả kho' },
                    { value: 'rented', label: 'Đang cho thuê' },
                  ]}
                />
              )}
            </>
          )}
          {!isMaterialsMode && activeTab === 'price_books' && (
            <FilterDropdown
              label="Kênh áp dụng"
              value={priceBookChannelFilter}
              onChange={setPriceBookChannelFilter}
              options={[
                { value: 'ALL', label: 'Tất cả kênh' },
                ...internalSalesChannels.map((ch) => ({ value: ch, label: ch })),
              ]}
            />
          )}
          <FilterDropdown
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'active', label: 'Đang hoạt động' },
              { value: 'cancelled', label: 'Đã hủy' },
              { value: 'all', label: 'Tất cả' },
            ]}
          />
          {msg && <span className="text-xs font-semibold text-[var(--fdl-primary-text)] truncate">{msg}</span>}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={() =>
                onOpenTour(
                  isMaterialsMode
                    ? 'materials'
                    : activeTab === 'categories'
                    ? 'product_categories'
                    : activeTab === 'options'
                    ? 'product_options'
                    : activeTab === 'combos'
                    ? 'product_combos'
                    : activeTab === 'price_books'
                    ? 'product_price_books'
                    : 'inventory'
                )
              }
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          {(isMaterialsMode || activeTab === 'all') && (
            <>
              {semiFinishedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPrepTargetId(semiFinishedItems[0]?.id || '');
                    setPrepQty('5');
                    setDrawerMode('prep');
                  }}
                  className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1 transition whitespace-nowrap"
                >
                  Sơ chế BTP
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const first = activeProducts[0];
                  setStocktakeId(first?.id || '');
                  setStocktakeActual(String(first?.stock ?? 0));
                  setDrawerMode('stocktake');
                }}
                className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1 transition whitespace-nowrap"
              >
                Kiểm kho
              </button>
              {(isMaterialsMode || preset?.id === 'retail_fnb') && (
                <button
                  type="button"
                  onClick={() => setDrawerMode('fnb_batch_waste')}
                  className="hidden md:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary-border)] text-slate-700 hover:text-[var(--fdl-primary-text)] text-xs font-semibold items-center gap-1 transition whitespace-nowrap"
                >
                  Nấu mẻ &amp; Hủy
                </button>
              )}
              <button
                type="button"
                onClick={() => openWasteDrawer(null)}
                className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 text-xs font-semibold items-center gap-1 transition whitespace-nowrap"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-500" /> Xuất hủy
              </button>
              <button
                type="button"
                title="Nhập Excel"
                aria-label="Nhập Excel"
                onClick={() => excelImportInputRef.current?.click()}
                className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1 transition whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-slate-500" /> Nhập
              </button>
              <button
                type="button"
                title="Xuất Excel"
                aria-label="Xuất Excel"
                onClick={handleExportExcel}
                className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1 transition whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" /> Xuất
              </button>
              {isMaterialsMode && onGoStockIn && (
                <button
                  type="button"
                  onClick={onGoStockIn}
                  className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1 transition whitespace-nowrap"
                >
                  Nhập mua NVL
                </button>
              )}
              {moduleShortcuts.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => navigateTarget(sc.id)}
                  className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary-border)] text-slate-700 hover:text-[var(--fdl-primary-text)] text-xs font-semibold items-center gap-1 transition whitespace-nowrap"
                >
                  {sc.label}
                </button>
              ))}

              <div ref={actionsRef} className="relative 2xl:hidden">
                <button
                  type="button"
                  onClick={() => setActionsOpen((o) => !o)}
                  className="group h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                >
                  <span>Thao tác</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-all duration-150 ${
                      actionsOpen ? 'rotate-180 opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  />
                </button>
                {actionsOpen && (
                  <div className="absolute right-0 top-10 z-50 w-48 rounded-lg border border-slate-200 bg-white shadow-[0_10px_28px_-6px_rgba(15,23,42,0.14)] py-1 animate-popover-in">
                    {semiFinishedItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionsOpen(false);
                          setPrepTargetId(semiFinishedItems[0]?.id || '');
                          setPrepQty('5');
                          setDrawerMode('prep');
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        Sơ chế BTP
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setActionsOpen(false);
                        const first = activeProducts[0];
                        setStocktakeId(first?.id || '');
                        setStocktakeActual(String(first?.stock ?? 0));
                        setDrawerMode('stocktake');
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      Kiểm kho
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActionsOpen(false);
                        setDrawerMode('fnb_batch_waste');
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] flex items-center gap-2"
                    >
                      <span>Nấu mẻ &amp; Hủy cuối ngày</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActionsOpen(false);
                        openWasteDrawer(null);
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-rose-700 hover:bg-rose-50 flex items-center gap-2"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      <span>Xuất hủy</span>
                    </button>
                    <button
                      type="button"
                      title="Nhập Excel"
                      onClick={() => {
                        setActionsOpen(false);
                        excelImportInputRef.current?.click();
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Upload className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Nhập</span>
                    </button>
                    <button
                      type="button"
                      title="Xuất Excel"
                      onClick={() => {
                        setActionsOpen(false);
                        handleExportExcel();
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
                      <span>Xuất</span>
                    </button>
                    {isMaterialsMode && onGoStockIn && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionsOpen(false);
                          onGoStockIn();
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        Nhập mua NVL
                      </button>
                    )}
                    {moduleShortcuts.length > 0 && (
                      <div className="my-1 border-t border-slate-100" />
                    )}
                    {moduleShortcuts.map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => {
                          setActionsOpen(false);
                          navigateTarget(sc.id);
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-medium text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] flex items-center gap-2"
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
          {(() => {
            const addLabel = isMaterialsMode
              ? 'Thêm nguyên liệu'
              : activeTab === 'categories'
              ? 'Thêm danh mục'
              : activeTab === 'options'
              ? 'Thêm nhóm lựa chọn'
              : activeTab === 'combos'
              ? 'Thêm Combo'
              : activeTab === 'price_books'
              ? 'Thêm bảng giá'
              : 'Thêm sản phẩm';
            return (
              <button
                type="button"
                data-tour="inv-add-btn"
                onClick={() => {
                  if (!isMaterialsMode && activeTab === 'categories') openCatDrawer(null);
                  else if (!isMaterialsMode && activeTab === 'options') openOptDrawer(null);
                  else if (!isMaterialsMode && activeTab === 'combos') openComboDrawer(null);
                  else if (!isMaterialsMode && activeTab === 'price_books') openPriceBookDrawer(null);
                  else handleOpenNewMaterialOrProduct();
                }}
                title={addLabel}
                aria-label={addLabel}
                className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
              </button>
            );
          })()}
        </div>
      </header>

      <input
        ref={excelImportInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleImportExcelFile}
        className="hidden"
      />

      {(isMaterialsMode || activeTab === 'all') && (
        <>
          {/* KPI Strip */}
          {(() => {
            const kpiSource = products.filter((p) => {
              if (p.active === false || p.status === 'cancelled' || p.deletedAt || p.deletedAtMs) return false;
              const idStr = String(p.id || '').toUpperCase();
              const isMatOrSem =
                Boolean(p.isMaterial) ||
                Boolean(p.isSemiFinished) ||
                idStr.startsWith('MAT-') ||
                idStr.startsWith('SEM-');
              return isMaterialsMode ? isMatOrSem : !isMatOrSem;
            });
            const lowCount = kpiSource.filter((p) => Number(p.stock ?? 0) <= Number(p.minStock ?? 5)).length;
            const totalVal = kpiSource.reduce((s, p) => s + (Number(p.cost) || 0) * Math.max(0, Number(p.stock) || 0), 0);
            const totalRentedQty = showRentalMode
              ? kpiSource.reduce((s, p) => s + (rentalAvailability.byProductId[p.id]?.rentedQty || 0), 0)
              : 0;
            return (
              <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
                <div className="px-5 py-3">
                  <p className="text-[11px] font-light text-slate-900">
                    {isMaterialsMode ? 'Tổng mã NVL & BTP' : 'Tổng mã sản phẩm'}
                  </p>
                  <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">{kpiSource.length} mã</p>
                </div>
                <div className="px-5 py-3">
                  <p className="text-[11px] font-light text-slate-900">
                    {isMaterialsMode ? 'Nguyên liệu' : showRentalMode ? 'Đang cho thuê' : 'Đang bán trên POS'}
                  </p>
                  <p className="text-base font-bold font-heading text-[var(--fdl-primary-text)] tabular-nums mt-0.5">
                    {isMaterialsMode
                      ? `${kpiSource.filter((p) => p.isMaterial || String(p.id || '').startsWith('MAT-')).length} NL`
                      : showRentalMode
                      ? `${totalRentedQty} đang thuê`
                      : `${kpiSource.filter((p) => !p.isOutOfStock).length} SP`}
                  </p>
                </div>
                <div className="px-5 py-3">
                  <p className="text-[11px] font-light text-slate-900">
                    {isMaterialsMode ? 'NVL sắp hết' : 'Sắp hết hàng'}
                  </p>
                  <p className={`text-base font-bold font-heading tabular-nums mt-0.5 ${lowCount > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
                    {lowCount} mã
                  </p>
                </div>
                <div className="px-5 py-3">
                  <p className="text-[11px] font-light text-slate-900">
                    {isMaterialsMode ? 'Giá trị tồn NVL' : 'Giá trị tồn kho'}
                  </p>
                  <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">
                    {formatVnd(totalVal)}
                  </p>
                </div>
              </div>
            );
          })()}

      {/* Full-Bleed Table (Desktop) + Flat Mobile List View (< md) */}
      <div data-tour="inv-list" className="flex-1 min-h-0 overflow-auto">
        <MobileListView
          isEmpty={filtered.length === 0}
          emptyText="Không có sản phẩm nào phù hợp bộ lọc."
        >
          {filtered.map((p) => {
            const isCancelled = p.active === false || p.status === 'cancelled' || Boolean(p.deletedAt || p.deletedAtMs);
            const nearestLot = getNearestExpiryLot(p.lots);
            const expiryDmy = nearestLot ? formatExpiryDmy(nearestLot.expiryDate) : '';
            const activeVarCount = Array.isArray(p.variants)
              ? p.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled').length
              : 0;
            const rentalInfo = rentalAvailability.byProductId[p.id];
            const firstHolder = rentalInfo?.holders?.[0];
            const rentalSub =
              rentalInfo && rentalInfo.rentedQty > 0 && firstHolder
                ? ` • Đang thuê ${rentalInfo.rentedQty}: ${firstHolder.customerName} (${firstHolder.orderId}${firstHolder.returnDate ? ` • Trả ${firstHolder.returnDate}` : ''})`
                : '';
            const branchBreakdown = formatBranchStockBreakdown(p);
            const goldBadge = [
              p.goldPurity ? `Vàng ${p.goldPurity}` : '',
              Number(p.goldWeightChi) > 0 ? formatGoldWeightLabel(p.goldWeightChi) : '',
              Number(p.craftFee) > 0 ? `Công ${formatVnd(p.craftFee)}` : '',
            ]
              .filter(Boolean)
              .join(' • ');
            const isSlowMoving = isSlowMovingProduct(p);
            const hasTester = Boolean(p.isTester || Number(p.testerStock) > 0);
            return (
              <MobileListRow
                key={p.id}
                dimmed={isCancelled}
                onClick={() => openEditDrawer(p)}
                title={p.displayName || p.name}
                rightTop={formatVnd(p.price)}
                subtitle={`${p.id} • ${p.category || 'Sản phẩm'}${hasTester ? ` • Tester${Number(p.testerStock) > 0 ? `: ${p.testerStock}` : ''}` : ''}${isSlowMoving ? ' • Tồn chậm > 60 ngày' : ''}${goldBadge ? ` • ${goldBadge}` : ''}${expiryDmy ? ` • HSD: ${expiryDmy}` : ''}${activeVarCount > 0 ? ` • ${activeVarCount} biến thể` : ''}${branchBreakdown ? ` • ${branchBreakdown}` : ''}${rentalSub}`}
                rightBottom={
                  isCancelled
                    ? 'Đã hủy'
                    : p.isOutOfStock
                    ? 'Tạm hết'
                    : showRentalMode && rentalInfo
                    ? `Còn ${rentalInfo.availableQty}/${rentalInfo.totalOwned}`
                    : (() => {
                        const isComboItem = !p.isMaterial && !p.isSemiFinished && Array.isArray(p.recipe) && p.recipe.length > 0 && p.deductMode !== 'finished';
                        if (isComboItem) {
                          const canMake = computeMaxAssemblableQty(p.recipe, products);
                          if (canMake > 0 || Number(p.stock || 0) <= 0) {
                            return `Ghép được ${canMake}`;
                          }
                        }
                        return `Tồn: ${Number(p.stock) || 0}`;
                      })()
                }
              />
            );
          })}
        </MobileListView>
        <table className="hidden md:table w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Mã SP</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Tên sản phẩm</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Danh mục</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Giá bán</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Tồn kho</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => {
              const isCancelled = p.active === false || p.status === 'cancelled' || Boolean(p.deletedAt || p.deletedAtMs);
              const nearestLot = getNearestExpiryLot(p.lots);
              const expiryAlert = nearestLot ? getExpiryAlertMeta(nearestLot.expiryDate, todayIso, 30) : null;
              const expiryDmy = nearestLot ? formatExpiryDmy(nearestLot.expiryDate) : '';
              const activeVariants = Array.isArray(p.variants)
                ? p.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled')
                : [];
              const rentalInfo = rentalAvailability.byProductId[p.id];
              const rentalHolders = rentalInfo?.holders || [];
              return (
              <tr
                key={p.id}
                onClick={() => openEditDrawer(p)}
                className={`group cursor-pointer align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${isCancelled ? 'opacity-60' : ''}`}
              >
                <td className="px-3.5 py-2.5 font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                  <div>{p.id}</div>
                  {isCancelled && (
                    <div className="font-sans text-[11px] font-semibold text-rose-600">Đã hủy</div>
                  )}
                </td>
                <td className="px-3.5 py-2.5 text-[13px] font-normal text-slate-900">
                  <div className="flex items-center gap-2.5">
                    <ProductThumbnail product={p} large={isRentalStudio} />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-slate-900">{p.displayName || p.name}</span>
                        {!p.isMaterial && p.allowDirectSale === false && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 text-[11px] font-medium text-slate-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            <span>Ẩn POS</span>
                          </span>
                        )}
                        {(p.isTester || Number(p.testerStock) > 0) && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--fdl-primary-soft)] text-[11px] font-semibold text-[var(--fdl-primary-text)] tabular-nums">
                            Tester{Number(p.testerStock) > 0 ? `: ${p.testerStock}` : ''}
                          </span>
                        )}
                        {isSlowMovingProduct(p) && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 text-[11px] font-medium text-amber-800 border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            <span>Tồn chậm &gt; 60 ngày</span>
                          </span>
                        )}
                      </div>
                      {(p.barcode || p.brand) && (
                        <div className="text-[11px] font-light text-slate-900">
                          {p.brand ? <span>{p.brand}</span> : null}
                          {p.brand && p.barcode ? <span> &bull; </span> : null}
                          {p.barcode ? <span className="font-mono">{p.barcode}</span> : null}
                        </div>
                      )}
                      {expiryDmy && expiryAlert && expiryAlert.level !== 'none' && (
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium mr-2">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              expiryAlert.level === 'expired'
                                ? 'bg-rose-500'
                                : expiryAlert.level === 'expiring_soon'
                                ? 'bg-amber-500'
                                : 'bg-emerald-600' // semantic-status
                            }`}
                          />
                          <span
                            className={`font-mono ${
                              expiryAlert.level === 'expired'
                                ? 'text-rose-600'
                                : expiryAlert.level === 'expiring_soon'
                                ? 'text-amber-700'
                                : 'text-emerald-700' // semantic-status
                            }`}
                          >
                            HSD: {expiryDmy}
                          </span>
                          {expiryAlert.level !== 'ok' && (
                            <span
                              className={
                                expiryAlert.level === 'expired' ? 'text-rose-600' : 'text-amber-700'
                              }
                            >
                              ({expiryAlert.label})
                            </span>
                          )}
                        </div>
                      )}
                      {activeVariants.length > 0 && (
                        <div className="text-[11px] font-light text-slate-900">
                          {activeVariants.length} biến thể: {activeVariants.slice(0, 3).map((v) => v.name).join(', ')}
                          {activeVariants.length > 3 ? ` +${activeVariants.length - 3}` : ''}
                        </div>
                      )}
                      {Array.isArray(p.serials) && p.serials.length > 0 && (
                        <div className="text-[11px] font-light text-slate-900 tabular-nums">
                          Serial/IMEI sẵn bán: {p.serials.filter((s) => s && (s.status || 'in_stock') === 'in_stock').length}/{p.serials.length}
                          {Number(p.warrantyMonths) > 0 ? ` • BH ${p.warrantyMonths} tháng` : ''}
                        </div>
                      )}
                      {(p.goldPurity || Number(p.goldWeightChi) > 0 || Number(p.craftFee) > 0) && (
                        <div className="text-[11px] font-light text-[var(--fdl-primary-text)] tabular-nums">
                          {[
                            p.goldPurity ? `Tuổi vàng: ${p.goldPurity}` : '',
                            Number(p.goldWeightChi) > 0 ? `Trọng lượng: ${formatGoldWeightLabel(p.goldWeightChi)}` : '',
                            Number(p.craftFee) > 0 ? `Tiền công: ${formatVnd(p.craftFee)}` : '',
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      )}
                      {preset?.enableRecipe && (p.isMaterial || (Array.isArray(p.recipe) && p.recipe.length > 0)) && (
                        <div className="text-[11px] font-light text-slate-900">
                          {p.isMaterial
                            ? (preset?.id === 'ecom' ? 'Vật tư / Nguyên liệu đóng gói' : 'Nguyên liệu (ẩn quầy bán)')
                            : `${preset?.id === 'ecom' ? 'Combo đóng gói' : 'Định lượng'}: ${p.recipe.length} thành phần`}
                        </div>
                      )}
                      {rentalHolders.length > 0 && (
                        <div className="mt-0.5 space-y-0.5">
                          {rentalHolders.slice(0, 2).map((h, idx) => (
                            <div key={`${h.orderId}_${idx}`} className="text-[11px] font-medium text-amber-700 flex items-center gap-1.5 flex-wrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                              <span>
                                Đang thuê {h.qty}: {h.customerName} ({h.orderId}
                                {h.returnDate ? ` • Trả ${h.returnDate}` : ''})
                              </span>
                            </div>
                          ))}
                          {rentalHolders.length > 2 && (
                            <div className="text-[11px] font-light text-slate-900">
                              +{rentalHolders.length - 2} đơn thuê khác
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-3.5 py-2.5 text-xs font-light text-slate-900">
                  {p.category || 'Sản phẩm'}
                </td>
                <td className="px-3.5 py-2.5 text-right text-xs font-normal text-slate-800 tabular-nums whitespace-nowrap">
                  {formatVnd(p.price)}
                </td>
                <td className="px-3.5 py-2.5 text-right text-xs font-medium tabular-nums whitespace-nowrap">
                  {(() => {
                    const isComboItem = !p.isMaterial && !p.isSemiFinished && Array.isArray(p.recipe) && p.recipe.length > 0 && p.deductMode !== 'finished';
                    if (isComboItem) {
                      const canMake = computeMaxAssemblableQty(p.recipe, products);
                      if (canMake > 0 || Number(p.stock || 0) <= 0) {
                        return (
                          <span className={p.isOutOfStock ? 'text-slate-400 line-through' : canMake <= 5 ? 'text-amber-600' : 'text-[var(--fdl-primary-text)]'}>
                            {p.isOutOfStock ? 'Tạm hết' : `Ghép được ${canMake}`}
                          </span>
                        );
                      }
                    }
                    if (showRentalMode && rentalInfo && !p.isMaterial && !p.isSemiFinished) {
                      const availQty = rentalInfo.availableQty;
                      const totalOwned = rentalInfo.totalOwned;
                      return (
                        <div>
                          <span className={p.isOutOfStock ? 'text-slate-400 line-through' : availQty <= 0 ? 'text-rose-600' : availQty <= 2 ? 'text-amber-600' : 'text-slate-900'}>
                            {p.isOutOfStock ? 'Tạm hết' : `Còn ${availQty}/${totalOwned}`}
                          </span>
                          {rentalInfo.rentedQty > 0 && (
                            <div className="text-[11px] font-light text-amber-700">
                              Đang thuê {rentalInfo.rentedQty}
                            </div>
                          )}
                        </div>
                      );
                    }
                    return (
                      <div>
                        <span className={p.isOutOfStock ? 'text-slate-400 line-through' : Number(p.stock ?? 0) <= 5 ? 'text-rose-500' : 'text-slate-900'}>
                          {p.isOutOfStock ? 'Tạm hết' : (p.stock ?? 0)}
                        </span>
                        {p.branchStocks && Object.keys(p.branchStocks).length > 0 && (
                          <div className="text-[11px] font-light text-slate-600 mt-0.5 max-w-[200px] ml-auto truncate" title={formatBranchStockBreakdown(p)}>
                            {formatBranchStockBreakdown(p)}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </td>
                <td data-row-menu className="px-3.5 py-2.5 text-right relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label={`Thao tác ${p.id}`}
                    onClick={() => setOpenMenuId(openMenuId === p.id ? null : p.id)}
                    className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-700 hover:bg-slate-100 transition"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {openMenuId === p.id && (
                    <div className="absolute right-4 top-10 z-40 w-max min-w-[196px] rounded-2xl border border-slate-200/90 bg-white shadow-xl p-1.5 text-left whitespace-nowrap animate-popover-in">
                      <button
                        type="button"
                        onClick={() => openEditDrawer(p)}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80"
                      >
                        <Settings className="w-3.5 h-3.5 text-slate-400" />
                        <span>Xem / Sửa (Đổi tên)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openWasteDrawer(p)}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Xuất hủy / Hao hụt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleOutOfStock(p)}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{p.isOutOfStock ? 'Mở bán lại' : 'Tạm ngưng bán'}</span>
                      </button>
                      {preset?.enableRecipe && (
                        <button
                          type="button"
                          onClick={() => openRecipeDrawer(p)}
                          className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{preset.recipeLabel || 'Định lượng món'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          rowPhotoTargetRef.current = p;
                          if (rowPhotoInputRef.current) {
                            rowPhotoInputRef.current.value = '';
                            rowPhotoInputRef.current.click();
                          }
                        }}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80"
                      >
                        <Camera className="w-3.5 h-3.5 text-slate-400" />
                        <span>Đổi hình ảnh</span>
                      </button>
                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setDeleteTarget(p);
                          }}
                          className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Ngừng kinh doanh / Hủy</span>
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
              );
            })}
            {isLoading && filtered.length === 0 &&
              [0, 1, 2, 3, 4].map((rowIdx) => (
                <tr key={`inv-skel-${rowIdx}`} className="border-b border-slate-100">
                  <td className="px-3.5 py-3"><div className="h-3.5 w-20 rounded bg-slate-100 animate-pulse" /></td>
                  <td className="px-3.5 py-3"><div className="h-3.5 w-44 rounded bg-slate-100 animate-pulse" /></td>
                  <td className="px-3.5 py-3"><div className="h-3.5 w-24 rounded bg-slate-100 animate-pulse" /></td>
                  <td className="px-3.5 py-3"><div className="h-3.5 w-20 rounded bg-slate-100 animate-pulse ml-auto" /></td>
                  <td className="px-3.5 py-3"><div className="h-3.5 w-14 rounded bg-slate-100 animate-pulse ml-auto" /></td>
                  <td className="px-3.5 py-3"><div className="h-3.5 w-6 rounded bg-slate-100 animate-pulse ml-auto" /></td>
                </tr>
              ))}
            {!isLoading && filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                  Không tìm thấy sản phẩm phù hợp.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
        </>
      )}

      {/* Tab 2: Danh mục */}
      {!isMaterialsMode && activeTab === 'categories' && (() => {
        const q = query.trim().toLowerCase();
        const rows = allCategories.filter(
          (c) =>
            matchSubStatus(c) &&
            (!q ||
              String(c.name || '').toLowerCase().includes(q) ||
              String(c.id || '').toLowerCase().includes(q) ||
              String(c.description || '').toLowerCase().includes(q))
        );
        return (
          <div data-tour="inv-list" className="flex-1 min-h-0 overflow-auto">
            {effectiveCategories.length === 0 && (
              <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3 flex-wrap">
                <p className="text-xs font-light text-slate-900">
                  Chưa có danh mục tùy chỉnh — có thể khởi tạo nhanh từ bộ danh mục chuẩn ngành hàng.
                </p>
                <button
                  type="button"
                  disabled={subSaving}
                  onClick={handleSeedCategoriesFromCatalog}
                  className="h-8 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold transition"
                >
                  Khởi tạo từ bộ chuẩn
                </button>
              </div>
            )}
            <MobileListView
              isEmpty={rows.length === 0}
              emptyText="Chưa có danh mục phù hợp."
            >
              {rows.map((cat) => {
                const isCancelled = cat.active === false || cat.status === 'cancelled';
                const itemCount = sellableProducts.filter(
                  (p) => String(p.category || '').trim().toLowerCase() === String(cat.name || '').trim().toLowerCase()
                ).length;
                return (
                  <MobileListRow
                    key={`mob-cat-${cat.id}`}
                    dimmed={isCancelled}
                    onClick={() => openCatDrawer(cat)}
                    title={cat.name}
                    rightTop={`${itemCount} SP`}
                    subtitle={`${cat.id}${cat.description ? ` • ${cat.description}` : ''}`}
                    rightBottom={isCancelled ? 'Đã hủy' : `Thứ tự: ${cat.sortOrder ?? 0}`}
                  />
                );
              })}
            </MobileListView>
            <table className="hidden md:table w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-700">
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Mã DM</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Tên danh mục</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Mô tả</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 text-right">Số mặt hàng</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 text-right">Thứ tự</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((cat) => {
                  const isCancelled = cat.active === false || cat.status === 'cancelled';
                  const menuOpen = openMenuId === `cat_${cat.id}`;
                  const itemCount = sellableProducts.filter(
                    (p) => String(p.category || '').trim().toLowerCase() === String(cat.name || '').trim().toLowerCase()
                  ).length;
                  return (
                    <tr
                      key={cat.id}
                      onClick={() => openCatDrawer(cat)}
                      className={`group cursor-pointer align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${isCancelled ? 'opacity-60' : ''}`}
                    >
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        <div>{cat.id}</div>
                        {isCancelled && <div className="font-sans text-[11px] font-semibold text-rose-600">Đã hủy</div>}
                      </td>
                      <td className="px-4 py-2.5 text-[13px] font-medium text-slate-900">{cat.name}</td>
                      <td className="px-4 py-2.5 text-xs font-light text-slate-900">{cat.description || '—'}</td>
                      <td className="px-4 py-2.5 text-right text-xs font-semibold text-[var(--fdl-primary-text)] tabular-nums">{itemCount} SP</td>
                      <td className="px-4 py-2.5 text-right text-xs font-normal text-slate-700 tabular-nums">{cat.sortOrder ?? 0}</td>
                      <td data-row-menu className="px-4 py-2.5 text-right whitespace-nowrap relative" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={`Thao tác ${cat.id}`}
                          onClick={() => setOpenMenuId(menuOpen ? null : `cat_${cat.id}`)}
                          className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-700 hover:bg-slate-100 transition"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        {menuOpen && (
                          <div className="absolute right-4 top-10 z-40 w-max min-w-[176px] rounded-xl border border-slate-200/90 bg-white shadow-xl p-1 text-left whitespace-nowrap animate-popover-in">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                openCatDrawer(cat);
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Pencil className="w-3.5 h-3.5 text-slate-500" />
                              <span>Xem / Sửa (Đổi tên)</span>
                            </button>
                            {!isCancelled && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setConfirmDeleteSubdoc({ subcol: 'productCategories', item: cat, label: cat.name });
                                }}
                                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hủy / Ngừng áp dụng</span>
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                      Chưa có danh mục phù hợp. Bấm “Thêm danh mục” để tạo mới.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );
      })()}

      {/* Tab 3: Nhóm lựa chọn (Topping / Biến thể) */}
      {!isMaterialsMode && activeTab === 'options' && (() => {
        const q = query.trim().toLowerCase();
        const rows = allOptionGroups.filter(
          (g) =>
            matchSubStatus(g) &&
            (!q ||
              String(g.name || '').toLowerCase().includes(q) ||
              String(g.id || '').toLowerCase().includes(q) ||
              (Array.isArray(g.options) && g.options.some((o) => String(o.name || '').toLowerCase().includes(q))))
        );
        return (
          <div data-tour="inv-list" className="flex-1 min-h-0 overflow-auto">
            <MobileListView
              isEmpty={rows.length === 0}
              emptyText="Chưa có nhóm lựa chọn phù hợp."
            >
              {rows.map((grp) => {
                const isCancelled = grp.active === false || grp.status === 'cancelled';
                return (
                  <MobileListRow
                    key={`mob-opt-${grp.id}`}
                    dimmed={isCancelled}
                    onClick={() => openOptDrawer(grp)}
                    title={grp.name}
                    rightTop={grp.selectionType === 'multi' ? 'Chọn nhiều' : 'Chọn 1'}
                    subtitle={`${grp.id} • ${(grp.options || []).map((o) => o.name).join(', ') || '—'}`}
                    rightBottom={isCancelled ? 'Đã hủy' : grp.required ? 'Bắt buộc' : 'Tùy chọn'}
                  />
                );
              })}
            </MobileListView>
            <table className="hidden md:table w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-700">
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Mã nhóm</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Tên nhóm lựa chọn</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Kiểu chọn</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Các lựa chọn &amp; Giá cộng thêm</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((grp) => {
                  const isCancelled = grp.active === false || grp.status === 'cancelled';
                  const menuOpen = openMenuId === `opt_${grp.id}`;
                  return (
                  <tr
                    key={grp.id}
                    onClick={() => openOptDrawer(grp)}
                    className={`group cursor-pointer align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${isCancelled ? 'opacity-60' : ''}`}
                  >
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      <div>{grp.id}</div>
                      {isCancelled && <div className="font-sans text-[11px] font-semibold text-rose-600">Đã hủy</div>}
                    </td>
                    <td className="px-4 py-2.5 text-[13px] font-medium text-slate-900">
                      <div>{grp.name}</div>
                      {grp.required && <div className="text-[11px] font-medium text-amber-700">Bắt buộc chọn</div>}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-normal text-slate-700 whitespace-nowrap">
                      {grp.selectionType === 'multi' ? 'Chọn nhiều' : 'Chọn 1'}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-light text-slate-900">
                      {(grp.options || []).map((o) => `${o.name}${Number(o.extraPrice) > 0 ? ` (+${formatVnd(o.extraPrice)})` : ''}`).join(' • ') || '—'}
                    </td>
                    <td data-row-menu className="px-4 py-2.5 text-right whitespace-nowrap relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        aria-label={`Thao tác ${grp.id}`}
                        onClick={() => setOpenMenuId(menuOpen ? null : `opt_${grp.id}`)}
                        className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-700 hover:bg-slate-100 transition"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {menuOpen && (
                        <div className="absolute right-4 top-10 z-40 w-max min-w-[176px] rounded-xl border border-slate-200/90 bg-white shadow-xl p-1 text-left whitespace-nowrap animate-popover-in">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              openOptDrawer(grp);
                            }}
                            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-500" />
                            <span>Xem / Sửa (Đổi tên)</span>
                          </button>
                          {!isCancelled && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setConfirmDeleteSubdoc({ subcol: 'optionGroups', item: grp, label: grp.name });
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hủy / Ngừng áp dụng</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                      Chưa có nhóm lựa chọn nào (VD: Size ly, Topping, Mức đường đá...).
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );
      })()}

      {/* Tab 4: Combo */}
      {!isMaterialsMode && activeTab === 'combos' && (() => {
        const q = query.trim().toLowerCase();
        const rows = allCombos.filter(
          (c) =>
            matchSubStatus(c) &&
            (!q ||
              String(c.name || '').toLowerCase().includes(q) ||
              String(c.id || '').toLowerCase().includes(q) ||
              (Array.isArray(c.items) && c.items.some((it) => String(it.name || '').toLowerCase().includes(q))))
        );
        return (
          <div data-tour="inv-list" className="flex-1 min-h-0 overflow-auto">
            <MobileListView
              isEmpty={rows.length === 0}
              emptyText="Chưa có Combo phù hợp."
            >
              {rows.map((cmb) => {
                const isCancelled = cmb.active === false || cmb.status === 'cancelled';
                return (
                  <MobileListRow
                    key={`mob-cmb-${cmb.id}`}
                    dimmed={isCancelled}
                    onClick={() => openComboDrawer(cmb)}
                    title={cmb.name}
                    rightTop={formatVnd(cmb.price || 0)}
                    subtitle={`${cmb.id} • ${(cmb.items || []).map((it) => `${it.qty}× ${it.name}`).join(' + ') || '—'}`}
                    rightBottom={isCancelled ? 'Đã hủy' : `Giá lẻ: ${formatVnd(cmb.retailTotal || 0)}`}
                  />
                );
              })}
            </MobileListView>
            <table className="hidden md:table w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-700">
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Mã Combo</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Tên Combo</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Thành phần</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 text-right">Tổng giá lẻ</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 text-right">Giá Combo</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((cmb) => {
                  const isCancelled = cmb.active === false || cmb.status === 'cancelled';
                  const menuOpen = openMenuId === `cmb_${cmb.id}`;
                  return (
                  <tr
                    key={cmb.id}
                    onClick={() => openComboDrawer(cmb)}
                    className={`group cursor-pointer align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${isCancelled ? 'opacity-60' : ''}`}
                  >
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      <div>{cmb.id}</div>
                      {isCancelled && <div className="font-sans text-[11px] font-semibold text-rose-600">Đã hủy</div>}
                    </td>
                    <td className="px-4 py-2.5 text-[13px] font-medium text-slate-900">{cmb.name}</td>
                    <td className="px-4 py-2.5 text-xs font-light text-slate-900">
                      {(cmb.items || []).map((it) => `${it.qty}× ${it.name}`).join(' + ') || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs font-normal text-slate-500 line-through tabular-nums whitespace-nowrap">
                      {formatVnd(cmb.retailTotal || 0)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums whitespace-nowrap">
                      {formatVnd(cmb.price || 0)}
                    </td>
                    <td data-row-menu className="px-4 py-2.5 text-right whitespace-nowrap relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        aria-label={`Thao tác ${cmb.id}`}
                        onClick={() => setOpenMenuId(menuOpen ? null : `cmb_${cmb.id}`)}
                        className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-700 hover:bg-slate-100 transition"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {menuOpen && (
                        <div className="absolute right-4 top-10 z-40 w-max min-w-[176px] rounded-xl border border-slate-200/90 bg-white shadow-xl p-1 text-left whitespace-nowrap animate-popover-in">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              openComboDrawer(cmb);
                            }}
                            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-500" />
                            <span>Xem / Sửa (Đổi tên)</span>
                          </button>
                          {!isCancelled && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setConfirmDeleteSubdoc({ subcol: 'combos', item: cmb, label: cmb.name });
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hủy / Ngừng áp dụng</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                      Chưa có Combo nào. Bấm “Thêm Combo” để đóng gói nhiều mặt hàng với giá ưu đãi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );
      })()}

      {/* Tab 5: Bảng giá / Thực đơn */}
      {!isMaterialsMode && activeTab === 'price_books' && (() => {
        const q = query.trim().toLowerCase();
        const rows = allPriceBooks.filter((b) => {
          if (!matchSubStatus(b)) return false;
          const matchChannel = priceBookChannelFilter === 'ALL' || b.channel === priceBookChannelFilter;
          const matchQ =
            !q ||
            String(b.name || '').toLowerCase().includes(q) ||
            String(b.id || '').toLowerCase().includes(q) ||
            String(b.channel || '').toLowerCase().includes(q);
          return matchChannel && matchQ;
        });
        return (
          <div data-tour="inv-list" className="flex-1 min-h-0 overflow-auto">
            <MobileListView
              isEmpty={rows.length === 0}
              emptyText="Chưa có bảng giá riêng phù hợp."
            >
              {rows.map((pb) => {
                const isCancelled = pb.active === false || pb.status === 'cancelled';
                return (
                  <MobileListRow
                    key={`mob-pb-${pb.id}`}
                    dimmed={isCancelled}
                    onClick={() => openPriceBookDrawer(pb)}
                    title={pb.name}
                    rightTop={`${(pb.items || []).length} món`}
                    subtitle={`${pb.id} • ${pb.channel || internalSalesChannels[0]}`}
                    rightBottom={isCancelled ? 'Đã hủy' : pb.note || 'Đang áp dụng'}
                  />
                );
              })}
            </MobileListView>
            <table className="hidden md:table w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-700">
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Mã bảng giá</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Tên bảng giá / Thực đơn</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Kênh áp dụng</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 text-right">Số món điều chỉnh giá</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Ghi chú</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((pb) => {
                  const isCancelled = pb.active === false || pb.status === 'cancelled';
                  const menuOpen = openMenuId === `pb_${pb.id}`;
                  return (
                  <tr
                    key={pb.id}
                    onClick={() => openPriceBookDrawer(pb)}
                    className={`group cursor-pointer align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${isCancelled ? 'opacity-60' : ''}`}
                  >
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      <span className="font-mono">{pb.id}</span>
                      {Number(pb.adjustPercent) > 0 && (
                        <div className="font-sans text-[11px] font-medium text-slate-700">
                          +{Number(pb.adjustPercent)}% bù sàn
                          {Number(pb.commissionPercent) > 0 ? ` • HH ${Number(pb.commissionPercent)}%` : ''}
                        </div>
                      )}
                      {isCancelled && <div className="font-sans text-[11px] font-semibold text-rose-600">Đã hủy</div>}
                    </td>
                    <td className="px-4 py-2.5 text-[13px] font-medium text-slate-900">{pb.name}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-[var(--fdl-primary-text)] whitespace-nowrap">{pb.channel || internalSalesChannels[0]}</td>
                    <td className="px-4 py-2.5 text-right text-xs font-semibold text-slate-900 tabular-nums">{(pb.items || []).length} món</td>
                    <td className="px-4 py-2.5 text-xs font-light text-slate-900">{pb.note || '—'}</td>
                    <td data-row-menu className="px-4 py-2.5 text-right whitespace-nowrap relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        aria-label={`Thao tác ${pb.id}`}
                        onClick={() => setOpenMenuId(menuOpen ? null : `pb_${pb.id}`)}
                        className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-700 hover:bg-slate-100 transition"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {menuOpen && (
                        <div className="absolute right-4 top-10 z-40 w-max min-w-[176px] rounded-xl border border-slate-200/90 bg-white shadow-xl p-1 text-left whitespace-nowrap animate-popover-in">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              openPriceBookDrawer(pb);
                            }}
                            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-500" />
                            <span>Xem / Sửa (Đổi tên)</span>
                          </button>
                          {!isCancelled && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setConfirmDeleteSubdoc({ subcol: 'priceBooks', item: pb, label: pb.name });
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hủy / Ngừng áp dụng</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                      Chưa có bảng giá riêng nào (VD: Giá khách sỉ, Giá mang đi, Thực đơn cuối tuần).
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );
      })()}

      <input
        ref={rowPhotoInputRef}
        type="file"
        accept="image/*"
        onChange={handleRowPhotoSelect}
        className="hidden"
      />

      {/* Side Drawer Thêm sản phẩm */}
      <SideDrawer
        open={drawerMode === 'product'}
        onClose={() => {
          setCreateFeedback('');
          setCreatePhotoError('');
          setDrawerMode(null);
        }}
        title={`Thêm sản phẩm (${products.length}${limits.maxProducts === -1 ? '' : `/${limits.maxProducts}`})`}
        onSubmit={handleAddProduct}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setCreateFeedback('');
                setCreatePhotoError('');
                setDrawerMode(null);
              }}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              onClick={() => {
                keepCreateOpenRef.current = true;
              }}
              className="h-9 px-4 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold"
            >
              Lưu &amp; Tạo thêm
            </button>
            <button
              type="submit"
              onClick={() => {
                keepCreateOpenRef.current = false;
              }}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              Lưu Sản Phẩm
            </button>
          </>
        }
      >
        {hasCreateDraft && (
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
              <span>Đã lưu nháp</span>
            </span>
            <button
              type="button"
              onClick={() => {
                clearCreateDraft();
                setCreateFeedback('');
              }}
              className="text-[11px] font-semibold text-rose-600 hover:underline"
            >
              Xóa nháp
            </button>
          </div>
        )}
        {createFeedback && (
          <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs font-medium text-slate-900">
            {createFeedback}
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Loại mặt hàng</label>
          <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-slate-100 p-0.5">
            {[
              { id: 'PRD', label: 'Thành phẩm' },
              { id: 'SEM', label: 'Bán thành phẩm' },
              { id: 'MAT', label: 'Nguyên liệu' },
            ].map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => {
                  updateCreateDraft((prev) => {
                    if (k.id === 'MAT') {
                      return {
                        ...prev,
                        itemKind: 'MAT',
                        category: 'Nguyên liệu',
                        allowDirectSale: false,
                        weightGram: '0',
                        sessionCount: '',
                        sessionValidityDays: '',
                      };
                    }
                    if (k.id === 'SEM') {
                      return {
                        ...prev,
                        itemKind: 'SEM',
                        category: 'Bán thành phẩm',
                        allowDirectSale: false,
                        weightGram: '0',
                      };
                    }
                    const nextCat =
                      prev.category === 'Nguyên liệu' || prev.category === 'Bán thành phẩm'
                        ? catalogCategoryOptions[0] || 'Sản phẩm'
                        : prev.category;
                    return {
                      ...prev,
                      itemKind: 'PRD',
                      category: nextCat,
                      allowDirectSale: true,
                      weightGram: prev.weightGram === '0' || prev.weightGram === '' ? '250' : prev.weightGram,
                    };
                  });
                }}
                className={`h-8 rounded-md text-xs font-semibold transition ${
                  cItemKind === k.id
                    ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tên mặt hàng *</label>
          <input
            type="text"
            required
            value={cName}
            onChange={(e) => updateCreateDraft({ name: e.target.value })}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Danh mục</label>
            <SaasSelect
              value={cCategory}
              size="md"
              onChange={(v) => updateCreateDraft({ category: v })}
              options={[
                ...(!catalogCategoryOptions.includes(cCategory) && cCategory ? [{ value: cCategory, label: cCategory }] : []),
                ...catalogCategoryOptions.map((c) => ({ value: c, label: c })),
              ]}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị tính</label>
            <SaasSelect
              value={cUnitName}
              size="md"
              onChange={(v) => updateCreateDraft({ unitName: v })}
              options={[
                ...(!unitOptions.includes(cUnitName) && cUnitName ? [{ value: cUnitName, label: cUnitName }] : []),
                ...unitOptions.map((u) => ({ value: u, label: u })),
              ]}
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {cItemKind === 'MAT' ? 'Giá bán' : 'Giá bán lẻ'}
            </label>
            <MoneyInput
              value={cPrice}
              onChange={(v) => updateCreateDraft({ price: v })}
              placeholder="0"
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {cNewRecipeRows.length > 0 ? 'Giá vốn (BOM)' : 'Giá vốn'}
            </label>
            <MoneyInput
              readOnly={cNewRecipeRows.length > 0}
              value={cNewRecipeRows.length > 0 ? computeRecipeCost(cNewRecipeRows, products) : cCost}
              onChange={(v) => updateCreateDraft({ cost: v })}
              placeholder="0"
              className={`w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums ${
                cNewRecipeRows.length > 0 ? 'bg-slate-50 text-[var(--fdl-primary-text)]' : ''
              }`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {cItemKind === 'PRD' && cNewRecipeRows.length > 0
                ? (cDeductMode === 'recipe' ? 'Có thể ghép' : 'Tồn ban đầu')
                : 'Tồn ban đầu'}
            </label>
            {cItemKind === 'PRD' && cNewRecipeRows.length > 0 ? (
              <div className="h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-end text-xs font-semibold tabular-nums text-slate-600">
                {cDeductMode === 'recipe'
                  ? `${computeMaxAssemblableQty(cNewRecipeRows, products)} bộ`
                  : '0 (qua Lệnh SX)'}
              </div>
            ) : (
              <input
                type="number"
                value={cStock}
                onChange={(e) => updateCreateDraft({ stock: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
              />
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mã vạch (Barcode)</label>
            <input
              type="text"
              value={cBarcode}
              onChange={(e) => updateCreateDraft({ barcode: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
              placeholder="VD: 893..."
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Thương hiệu / Hãng</label>
            <input
              type="text"
              value={cBrand}
              onChange={(e) => updateCreateDraft({ brand: e.target.value })}
              placeholder="VD: Vinamilk..."
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
            />
          </div>
        </div>
        {cItemKind !== 'MAT' && isJewelryIndustry && (
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Trọng lượng (chỉ)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={cGoldWeightChi}
                onChange={(e) => updateCreateDraft({ goldWeightChi: e.target.value })}
                placeholder="VD: 1.5"
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tuổi vàng</label>
              <SaasSelect
                size="md"
                value={cGoldPurity}
                onChange={(v) => updateCreateDraft({ goldPurity: v })}
                options={[
                  { value: '', label: 'Chọn tuổi vàng' },
                  ...GOLD_PURITY_OPTIONS.map((gp) => ({ value: gp, label: gp })),
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tiền công (đ)</label>
              <MoneyInput
                value={cCraftFee}
                onChange={(v) => updateCreateDraft({ craftFee: v })}
                placeholder="0"
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
              />
            </div>
          </div>
        )}
        {cItemKind !== 'MAT' && (
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <label className="flex items-center justify-between gap-2.5 cursor-pointer">
              <span className="text-xs font-semibold text-slate-900">Cho phép bán trực tiếp tại POS</span>
              <input
                type="checkbox"
                checked={cAllowDirectSale}
                onChange={(e) => updateCreateDraft({ allowDirectSale: e.target.checked })}
                className="accent-[var(--fdl-primary)] w-4 h-4"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái bán (POS &amp; QR)</label>
                <SaasSelect
                  size="md"
                  value={cAvailabilityStatus}
                  onChange={(v) => updateCreateDraft({ availabilityStatus: v })}
                  options={[
                    { value: 'available', label: 'Đang bán' },
                    { value: 'out_of_stock', label: 'Hết món' },
                    { value: 'off_online', label: 'Tắt QR/Online' },
                  ]}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Giới hạn SL bán/ngày</label>
                <input
                  type="number"
                  min="0"
                  value={cDailyCap}
                  onChange={(e) => updateCreateDraft({ dailyCap: e.target.value })}
                  placeholder="0 = không giới hạn"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-mono tabular-nums"
                />
              </div>
            </div>
          </div>
        )}

        {/* Tier 2: Thông tin mở rộng */}
        <div className="pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setShowCreateTier2((v) => !v)}
            className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
          >
            <span className="inline-flex items-center gap-1.5">
              <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${showCreateTier2 ? 'rotate-180' : '-rotate-90'}`} />
              <span>Thông tin mở rộng</span>
            </span>
            <span className="text-[11px] font-light text-slate-900">
              Định mức tồn, trọng lượng, kệ kho, BOM, ảnh...
            </span>
          </button>

          {showCreateTier2 && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn tối thiểu (cảnh báo)</label>
                  <input
                    type="number"
                    min="0"
                    value={cMinStock}
                    onChange={(e) => updateCreateDraft({ minStock: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn tối đa</label>
                  <input
                    type="number"
                    min="0"
                    value={cMaxStock}
                    onChange={(e) => updateCreateDraft({ maxStock: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {cItemKind !== 'MAT' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Giá sỉ</label>
                    <MoneyInput
                      value={cWholesalePrice}
                      onChange={(v) => updateCreateDraft({ wholesalePrice: v })}
                      placeholder="0"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                    />
                  </div>
                )}
                <div className={cItemKind === 'MAT' ? 'col-span-2' : ''}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã SKU nội bộ</label>
                  <input
                    type="text"
                    value={cSku}
                    onChange={(e) => updateCreateDraft({ sku: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vị trí kệ kho</label>
                  <input
                    type="text"
                    value={cShelfLocation}
                    onChange={(e) => updateCreateDraft({ shelfLocation: e.target.value })}
                    placeholder="VD: Kệ A2 - Tầng 1"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Trọng lượng (gram)</label>
                  <input
                    type="number"
                    min="0"
                    value={cWeightGram}
                    onChange={(e) => updateCreateDraft({ weightGram: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quy cách / Ghi chú</label>
                <input
                  type="text"
                  value={cProdNote}
                  onChange={(e) => updateCreateDraft({ prodNote: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              {cItemKind !== 'MAT' && !isJewelryIndustry && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Trọng lượng (chỉ)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={cGoldWeightChi}
                      onChange={(e) => updateCreateDraft({ goldWeightChi: e.target.value })}
                      placeholder="VD: 1.5"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tuổi vàng</label>
                    <SaasSelect
                      size="md"
                      value={cGoldPurity}
                      onChange={(v) => updateCreateDraft({ goldPurity: v })}
                      options={[
                        { value: '', label: 'Không áp dụng' },
                        ...GOLD_PURITY_OPTIONS.map((gp) => ({ value: gp, label: gp })),
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tiền công (đ)</label>
                    <MoneyInput
                      value={cCraftFee}
                      onChange={(v) => updateCreateDraft({ craftFee: v })}
                      placeholder="0"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
                    />
                  </div>
                </div>
              )}

              {cItemKind !== 'MAT' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Số buổi thẻ/gói</label>
                    <input
                      type="number"
                      min="0"
                      max="200"
                      value={cSessionCount}
                      onChange={(e) => updateCreateDraft({ sessionCount: e.target.value })}
                      placeholder="0"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hạn dùng gói (ngày)</label>
                    <input
                      type="number"
                      min="0"
                      value={cSessionValidityDays}
                      onChange={(e) => updateCreateDraft({ sessionValidityDays: e.target.value })}
                      placeholder="0 = không hạn"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                    />
                  </div>
                </div>
              )}

              {cItemKind !== 'MAT' && (
                <div className="grid grid-cols-12 gap-2.5 items-center pt-2 border-t border-slate-100">
                  <label className="col-span-7 flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={cIsTester}
                      onChange={(e) => updateCreateDraft({ isTester: e.target.checked })}
                      className="accent-[var(--fdl-primary)] w-4 h-4"
                    />
                    <span className="text-xs font-semibold text-slate-900">Hàng dùng thử (Tester)</span>
                  </label>
                  <div className="col-span-5">
                    <input
                      type="number"
                      min="0"
                      disabled={!cIsTester}
                      value={cTesterStock}
                      onChange={(e) => updateCreateDraft({ testerStock: e.target.value })}
                      placeholder="SL Tester"
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums disabled:bg-slate-50"
                    />
                  </div>
                </div>
              )}

              {cItemKind !== 'MAT' && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        {preset?.recipeLabel || 'Định lượng / Thành phần Combo'}
                      </div>
                      <div className="text-[11px] font-light text-slate-900">
                        {cNewRecipeRows.length === 0
                          ? 'Để trống = bán trừ thẳng tồn kho thành phẩm này.'
                          : 'Khi bán sẽ tự động trừ tồn kho từng nguyên liệu bên dưới.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={activeProducts.length === 0}
                      onClick={() =>
                        updateCreateDraft((prev) => ({
                          ...prev,
                          newRecipeRows: [
                            ...(Array.isArray(prev.newRecipeRows) ? prev.newRecipeRows : []),
                            { materialId: activeProducts[0]?.id || '', qty: 1 },
                          ],
                        }))
                      }
                      className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-[11px] font-semibold text-slate-700 shrink-0"
                    >
                      + Gắn NL
                    </button>
                  </div>
                  {cNewRecipeRows.length > 0 && (
                    <div className="space-y-1.5">
                      {cNewRecipeRows.map((row, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <div className="flex-1 min-w-0">
                            <SaasSelect
                              value={row.materialId}
                              onChange={(v) =>
                                updateCreateDraft((prev) => ({
                                  ...prev,
                                  newRecipeRows: (prev.newRecipeRows || []).map((r, i) =>
                                    i === idx ? { ...r, materialId: v } : r
                                  ),
                                }))
                              }
                              options={activeProducts.map((p) => ({
                                value: p.id,
                                label: `${p.displayName || p.name} (${p.unit || 'đv'})`,
                              }))}
                            />
                          </div>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={row.qty}
                            onChange={(e) =>
                              updateCreateDraft((prev) => ({
                                ...prev,
                                newRecipeRows: (prev.newRecipeRows || []).map((r, i) =>
                                  i === idx ? { ...r, qty: e.target.value } : r
                                ),
                              }))
                            }
                            className="w-16 h-7 px-2 rounded border border-slate-200 text-xs text-right tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateCreateDraft((prev) => ({
                                ...prev,
                                newRecipeRows: (prev.newRecipeRows || []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <div className="pt-1.5 space-y-1.5 text-[11px] border-t border-slate-100">
                        <div className="flex items-center justify-between text-slate-900">
                          <span className="font-light">Giá vốn theo định lượng:</span>
                          <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">
                            {formatVnd(computeRecipeCost(cNewRecipeRows, products))}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-900">
                          <span className="font-light">Tổng giá bán tham chiếu (từ NL):</span>
                          <span className="font-semibold text-slate-900 tabular-nums">
                            {formatVnd(computeRecipeRetailValue(cNewRecipeRows, products))}
                          </span>
                        </div>
                        <div className="pt-1">
                          <div className="text-[11px] font-semibold text-slate-700 mb-1">Cách trừ kho khi bán</div>
                          <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-slate-100 p-0.5">
                            <button
                              type="button"
                              onClick={() => updateCreateDraft({ deductMode: 'recipe' })}
                              className={`h-7 rounded-md text-[11px] font-semibold transition ${
                                cDeductMode !== 'finished' ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs' : 'text-slate-600'
                              }`}
                            >
                              Trừ Nguyên liệu khi bán
                            </button>
                            <button
                              type="button"
                              onClick={() => updateCreateDraft({ deductMode: 'finished' })}
                              className={`h-7 rounded-md text-[11px] font-semibold transition ${
                                cDeductMode === 'finished' ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs' : 'text-slate-600'
                              }`}
                            >
                              Trừ tồn TP đã sản xuất
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ảnh sản phẩm (hiển thị ngoài quầy POS)</label>
                <div className="flex items-center gap-3">
                  {cImageUrl ? (
                    <img src={cImageUrl} alt="" className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0" />
                  ) : (
                    <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400 shrink-0">
                      <Camera className="w-4 h-4" />
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-slate-500" />
                    <span>{cImageUrl ? 'Đổi ảnh' : 'Chọn ảnh'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const inputEl = e.target;
                        const f = inputEl.files?.[0];
                        inputEl.value = '';
                        if (!f) return;
                        setCreatePhotoError('');
                        try {
                          const dataUrl = await resizeImageToDataUrl(f, 260);
                          updateCreateDraft({ imageUrl: dataUrl });
                        } catch (err) {
                          const errMsg = translateAppError(err, 'Không thể tải ảnh sản phẩm.');
                          setCreatePhotoError(errMsg);
                          setMsg(errMsg);
                          onToast?.(errMsg, 'error');
                        }
                      }}
                    />
                  </label>
                </div>
                {createPhotoError && (
                  <div className="mt-1.5 border-l-2 border-rose-600 pl-2.5 py-0.5 text-xs text-rose-600">
                    {createPhotoError}
                  </div>
                )}
              </div>

              <FefoLotsEditor
                trackExpiry={cTrackExpiry}
                onToggleTrackExpiry={(val) => updateCreateDraft({ trackExpiry: val })}
                lots={cLots}
                onChangeLots={(nextLots) => updateCreateDraft({ lots: nextLots })}
                baseCost={cCost}
                todayIso={todayIso}
              />

              {cItemKind !== 'MAT' && (
                <VariantsMatrixEditor
                  variants={cVariants}
                  onChangeVariants={(nextVariants) =>
                    updateCreateDraft((prev) => ({
                      ...prev,
                      variants: nextVariants,
                      ...(hasVariantMatrixStock(nextVariants)
                        ? { stock: String(sumVariantStocks(nextVariants)) }
                        : {}),
                    }))
                  }
                  matrixSizes={cMatrixSizes}
                  onChangeMatrixSizes={(val) => updateCreateDraft({ matrixSizes: val })}
                  matrixColors={cMatrixColors}
                  onChangeMatrixColors={(val) => updateCreateDraft({ matrixColors: val })}
                  basePrice={cPrice}
                  baseCost={cCost}
                  baseSku={cSku}
                  variantPlaceholder={preset?.variantPlaceholder || 'VD: Size M / Trắng'}
                />
              )}

              {cItemKind !== 'MAT' && (
                <SerialWarrantyEditor
                  trackSerial={cTrackSerial}
                  onToggleTrackSerial={(val) => updateCreateDraft({ trackSerial: val })}
                  warrantyMonths={cWarrantyMonths}
                  onChangeWarrantyMonths={(val) => updateCreateDraft({ warrantyMonths: val })}
                  serials={cSerials}
                  onChangeSerials={(nextSerials) => updateCreateDraft({ serials: nextSerials })}
                  batchInput={cSerialBatchInput}
                  onChangeBatchInput={(val) => updateCreateDraft({ serialBatchInput: val })}
                />
              )}
            </div>
          )}
        </div>
      </SideDrawer>

      {/* Side Drawer Cài đặt VietQR & Bảo mật */}
      <SideDrawer
        open={drawerMode === 'settings'}
        onClose={() => setDrawerMode(null)}
        title="Cài đặt VietQR & Bảo mật"
        onSubmit={handleSaveSettings}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerMode(null)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Đóng
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              Lưu Cài Đặt
            </button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tên cửa hàng in phiếu</label>
          <input
            type="text"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ngân hàng nhận QR</label>
            <BankPicker value={bankBin} onChange={setBankBin} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Số tài khoản</label>
            <input
              type="text"
              value={accountNo}
              onChange={(e) => setAccountNo(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Chủ tài khoản (không dấu)</label>
          <input
            type="text"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Shield className="w-4 h-4 text-[var(--fdl-primary)]" />
            <span>Mã hóa Riêng tư (Zero-Knowledge AES-GCM)</span>
          </div>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Nhập mã PIN bí mật"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
          <span className="text-xs font-light text-slate-900">Nghỉ sử dụng?</span>
          <button
            type="button"
            onClick={handleDeleteAll}
            className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1"
          >
            <AlertTriangle className="w-3.5 h-3.5" /> Xóa vĩnh viễn dữ liệu
          </button>
        </div>
      </SideDrawer>

      <SideDrawer
        open={drawerMode === 'edit' && Boolean(editTarget)}
        onClose={() => setDrawerMode(null)}
        title="Chỉnh sửa thông tin"
        subtitle={editTarget?.id}
        onSubmit={handleSaveEditProduct}
        footer={
          <>
            <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50">Hủy</button>
            <button type="submit" className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold">Lưu Thay Đổi</button>
          </>
        }
      >
        {(() => {
          const { isMat: editIsMat } = getKindFlags(editTarget);
          const editRentalInfo = editTarget?.id ? rentalAvailability.byProductId[editTarget.id] : null;
          return (
            <>
              {editRentalInfo && editRentalInfo.holders.length > 0 && (
                <div className="border-l-2 border-amber-500 pl-3 py-1 space-y-1">
                  <div className="text-xs font-semibold text-slate-900">
                    Đang cho thuê: Còn {editRentalInfo.availableQty}/{editRentalInfo.totalOwned} (đang xuất {editRentalInfo.rentedQty})
                  </div>
                  <div className="space-y-0.5">
                    {editRentalInfo.holders.map((h, idx) => (
                      <div key={`${h.orderId}_${idx}`} className="text-[11px] font-light text-slate-900">
                        <span className="font-mono font-medium">{h.orderId}</span> • {h.customerName}
                        {h.customerPhone ? ` (${h.customerPhone})` : ''} • SL {h.qty}
                        {h.returnDate ? ` • Hẹn trả: ${h.returnTime ? `${h.returnTime} ` : ''}${h.returnDate}` : ''}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên sản phẩm *</label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Danh mục</label>
                  <SaasSelect
                    value={category}
                    size="md"
                    onChange={setCategory}
                    options={[
                      ...(!catalogCategoryOptions.includes(category) && category ? [{ value: category, label: category }] : []),
                      ...catalogCategoryOptions.map((c) => ({ value: c, label: c })),
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị tính</label>
                  <SaasSelect
                    value={unitName}
                    size="md"
                    onChange={setUnitName}
                    options={[
                      ...(!unitOptions.includes(unitName) && unitName ? [{ value: unitName, label: unitName }] : []),
                      ...unitOptions.map((u) => ({ value: u, label: u })),
                    ]}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {editIsMat ? 'Giá bán' : 'Giá bán *'}
                  </label>
                  <MoneyInput
                    value={price}
                    onChange={setPrice}
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giá vốn</label>
                  <MoneyInput
                    value={cost}
                    onChange={setCost}
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn kho</label>
                  <input
                    type="number"
                    value={stock}
                    readOnly={Object.keys(editBranchStocks || {}).length > 0 && (warehouseOptions.length > 1 || Boolean(editTarget?.branchStocks))}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
              </div>
              {Object.keys(editBranchStocks || {}).length > 0 && (warehouseOptions.length > 1 || Boolean(editTarget?.branchStocks)) && (
                <div className="pt-2.5 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">Tồn kho theo từng chi nhánh / kho</span>
                    <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">
                      Tổng: {computeBranchStockTotal(editBranchStocks)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Array.from(new Set([...warehouseOptions.map((w) => w.id), ...Object.keys(editBranchStocks || {})])).map((whId) => {
                      const wh = warehouseOptions.find((w) => w.id === whId);
                      return (
                        <div key={whId} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                          <span className="text-[11px] font-medium text-slate-700 truncate">{wh?.name || whId}</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={editBranchStocks[whId] ?? 0}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              const nextMap = { ...editBranchStocks, [whId]: val };
                              setEditBranchStocks(nextMap);
                              setStock(String(computeBranchStockTotal(nextMap)));
                            }}
                            className="w-24 h-8 px-2 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã vạch (Barcode)</label>
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.preventDefault();
                    }}
                    placeholder="VD: 893..."
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Thương hiệu / Hãng</label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="VD: Vinamilk..."
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              </div>
              {!editIsMat && isJewelryIndustry && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Trọng lượng (chỉ)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editGoldWeightChi}
                      onChange={(e) => setEditGoldWeightChi(e.target.value)}
                      placeholder="VD: 1.5"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tuổi vàng</label>
                    <SaasSelect
                      size="md"
                      value={editGoldPurity}
                      onChange={setEditGoldPurity}
                      options={[
                        { value: '', label: 'Chọn tuổi vàng' },
                        ...GOLD_PURITY_OPTIONS.map((gp) => ({ value: gp, label: gp })),
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tiền công (đ)</label>
                    <MoneyInput
                      value={editCraftFee}
                      onChange={setEditCraftFee}
                      placeholder="0"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
                    />
                  </div>
                </div>
              )}
              {!editIsMat && (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <label className="flex items-center justify-between gap-2.5 cursor-pointer">
                    <span className="text-xs font-semibold text-slate-900">Cho phép bán trực tiếp tại POS</span>
                    <input
                      type="checkbox"
                      checked={allowDirectSale}
                      onChange={(e) => setAllowDirectSale(e.target.checked)}
                      className="accent-[var(--fdl-primary)] w-4 h-4"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái bán (POS &amp; QR)</label>
                      <SaasSelect
                        size="md"
                        value={editAvailabilityStatus}
                        onChange={(v) => {
                          setEditAvailabilityStatus(v);
                          setEditOutOfStock(v === 'out_of_stock');
                        }}
                        options={[
                          { value: 'available', label: 'Đang bán' },
                          { value: 'out_of_stock', label: 'Hết món' },
                          { value: 'off_online', label: 'Tắt QR/Online' },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Giới hạn SL bán/ngày</label>
                      <input
                        type="number"
                        min="0"
                        value={editDailyCap}
                        onChange={(e) => setEditDailyCap(e.target.value)}
                        placeholder="0 = không giới hạn"
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Tier 2: Thông tin mở rộng */}
              <div className="pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowEditTier2((v) => !v)}
                  className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${showEditTier2 ? 'rotate-180' : '-rotate-90'}`} />
                    <span>Thông tin mở rộng</span>
                  </span>
                  <span className="text-[11px] font-light text-slate-900">
                    Định mức tồn, trọng lượng, kệ kho, ảnh, phân loại...
                  </span>
                </button>

                {showEditTier2 && (
                  <div className="mt-3 space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn tối thiểu</label>
                        <input
                          type="number"
                          min="0"
                          value={minStock}
                          onChange={(e) => setMinStock(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn tối đa</label>
                        <input
                          type="number"
                          min="0"
                          value={maxStock}
                          onChange={(e) => setMaxStock(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {!editIsMat && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Giá sỉ</label>
                          <MoneyInput
                            value={wholesalePrice}
                            onChange={setWholesalePrice}
                            placeholder="0"
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                          />
                        </div>
                      )}
                      <div className={editIsMat ? 'col-span-2' : ''}>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Mã SKU nội bộ</label>
                        <input
                          type="text"
                          value={sku}
                          onChange={(e) => setSku(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Vị trí kệ kho</label>
                        <input
                          type="text"
                          value={shelfLocation}
                          onChange={(e) => setShelfLocation(e.target.value)}
                          placeholder="VD: Kệ A2 - Tầng 1"
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Trọng lượng (gram)</label>
                        <input
                          type="number"
                          min="0"
                          value={weightGram}
                          onChange={(e) => setWeightGram(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Quy cách / Ghi chú</label>
                      <input
                        type="text"
                        value={prodNote}
                        onChange={(e) => setProdNote(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                      />
                    </div>
                    {!editIsMat && !isJewelryIndustry && (
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Trọng lượng (chỉ)</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={editGoldWeightChi}
                            onChange={(e) => setEditGoldWeightChi(e.target.value)}
                            placeholder="VD: 1.5"
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Tuổi vàng</label>
                          <SaasSelect
                            size="md"
                            value={editGoldPurity}
                            onChange={setEditGoldPurity}
                            options={[
                              { value: '', label: 'Không áp dụng' },
                              ...GOLD_PURITY_OPTIONS.map((gp) => ({ value: gp, label: gp })),
                            ]}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Tiền công (đ)</label>
                          <MoneyInput
                            value={editCraftFee}
                            onChange={setEditCraftFee}
                            placeholder="0"
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
                          />
                        </div>
                      </div>
                    )}
                    {!editIsMat && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Số buổi thẻ/gói</label>
                          <input
                            type="number"
                            min="0"
                            max="200"
                            value={sessionCount}
                            onChange={(e) => setSessionCount(e.target.value)}
                            placeholder="0"
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Hạn dùng gói (ngày)</label>
                          <input
                            type="number"
                            min="0"
                            value={sessionValidityDays}
                            onChange={(e) => setSessionValidityDays(e.target.value)}
                            placeholder="0 = không hạn"
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                          />
                        </div>
                      </div>
                    )}
                    {!editIsMat && (
                      <div className="grid grid-cols-12 gap-2.5 items-center pt-2 border-t border-slate-100">
                        <label className="col-span-7 flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={editIsTester}
                            onChange={(e) => setEditIsTester(e.target.checked)}
                            className="accent-[var(--fdl-primary)] w-4 h-4"
                          />
                          <span className="text-xs font-semibold text-slate-900">Hàng dùng thử (Tester)</span>
                        </label>
                        <div className="col-span-5">
                          <input
                            type="number"
                            min="0"
                            disabled={!editIsTester}
                            value={editTesterStock}
                            onChange={(e) => setEditTesterStock(e.target.value)}
                            placeholder="SL Tester"
                            className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums disabled:bg-slate-50"
                          />
                        </div>
                      </div>
                    )}
                    {moduleShortcuts.length > 0 && (
                      <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                        {moduleShortcuts.map((sc) => (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => {
                              setDrawerMode(null);
                              navigateTarget(sc.id);
                            }}
                            className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold text-slate-700 hover:text-[var(--fdl-primary-text)] transition"
                          >
                            Mở {sc.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ảnh sản phẩm</label>
                      <div className="flex items-center gap-3">
                        {imageUrl ? (
                          <img src={imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0" />
                        ) : (
                          <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400 shrink-0">
                            <Camera className="w-4 h-4" />
                          </div>
                        )}
                        <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                          <Camera className="w-3.5 h-3.5 text-slate-500" />
                          <span>{imageUrl ? 'Đổi ảnh' : 'Chọn ảnh'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const inputEl = e.target;
                              const f = inputEl.files?.[0];
                              inputEl.value = '';
                              if (!f) return;
                              setEditPhotoError('');
                              try {
                                const dataUrl = await resizeImageToDataUrl(f, 260);
                                setImageUrl(dataUrl);
                              } catch (err) {
                                const errMsg = translateAppError(err, 'Không thể tải ảnh sản phẩm.');
                                setEditPhotoError(errMsg);
                                setMsg(errMsg);
                                onToast?.(errMsg, 'error');
                              }
                            }}
                          />
                        </label>
                      </div>
                      {editPhotoError && (
                        <div className="mt-1.5 border-l-2 border-rose-600 pl-2.5 py-0.5 text-xs text-rose-600">
                          {editPhotoError}
                        </div>
                      )}
                    </div>
                    <FefoLotsEditor
                      trackExpiry={editTrackExpiry}
                      onToggleTrackExpiry={setEditTrackExpiry}
                      lots={editLots}
                      onChangeLots={setEditLots}
                      baseCost={cost}
                      todayIso={todayIso}
                    />
                    {!editIsMat && (
                      <VariantsMatrixEditor
                        variants={editVariants}
                        onChangeVariants={(nextVariants) => {
                          setEditVariants(nextVariants);
                          if (hasVariantMatrixStock(nextVariants)) {
                            setStock(String(sumVariantStocks(nextVariants)));
                          }
                        }}
                        matrixSizes={editMatrixSizes}
                        onChangeMatrixSizes={setEditMatrixSizes}
                        matrixColors={editMatrixColors}
                        onChangeMatrixColors={setEditMatrixColors}
                        basePrice={price}
                        baseCost={cost}
                        baseSku={sku}
                        variantPlaceholder={preset?.variantPlaceholder || 'VD: Size M / Trắng'}
                      />
                    )}
                    {!editIsMat && (
                      <SerialWarrantyEditor
                        trackSerial={editTrackSerial}
                        onToggleTrackSerial={setEditTrackSerial}
                        warrantyMonths={editWarrantyMonths}
                        onChangeWarrantyMonths={setEditWarrantyMonths}
                        serials={editSerials}
                        onChangeSerials={setEditSerials}
                        batchInput={editSerialBatchInput}
                        onChangeBatchInput={setEditSerialBatchInput}
                      />
                    )}
                  </div>
                )}
              </div>
            </>
          );
        })()}
      </SideDrawer>

      <SideDrawer
        open={drawerMode === 'recipe' && Boolean(recipeTarget)}
        onClose={() => setDrawerMode(null)}
        title={preset?.recipeLabel || 'Định lượng & Nguyên liệu'}
        subtitle={recipeTarget ? recipeTarget.displayName || recipeTarget.name : ''}
        onSubmit={handleSaveRecipe}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerMode(null)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Đóng
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              Lưu Định Lượng
            </button>
          </>
        }
      >
        <label className="flex items-center gap-2.5 pb-3 border-b border-slate-100 cursor-pointer">
          <input
            type="checkbox"
            checked={recipeIsMaterial}
            onChange={(e) => setRecipeIsMaterial(e.target.checked)}
            className="accent-[var(--fdl-primary)] w-4 h-4"
          />
          <span className="text-xs font-semibold text-slate-900">
            Đây là Nguyên liệu / Vật tư (ẩn khỏi Quầy bán hàng)
          </span>
        </label>

        {!recipeIsMaterial && recipeTarget && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Thành phần trừ kho &amp; Quy đổi đơn vị BOM</span>
                <button
                  type="button"
                  onClick={() => {
                    const firstMat = products.find((p) => p.id !== recipeTarget.id);
                    const stockUnit = String(firstMat?.unit || '').toLowerCase();
                    const defaultBomUnit = stockUnit === 'kg' ? 'g' : stockUnit === 'lít' || stockUnit === 'l' ? 'ml' : firstMat?.unit || 'g';
                    const defaultConv = (stockUnit === 'kg' && defaultBomUnit === 'g') || ((stockUnit === 'lít' || stockUnit === 'l') && defaultBomUnit === 'ml') ? '1000' : '1';
                    setRecipeRows((prev) => [
                      ...prev,
                      {
                        materialId: firstMat?.id || '',
                        qty: 1,
                        bomUnit: defaultBomUnit,
                        conversionFactor: defaultConv,
                      },
                    ]);
                  }}
                  className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm thành phần
                </button>
              </div>

              {recipeRows.map((row, idx) => {
                const selectedMat = activeProducts.find((p) => p.id === row.materialId);
                const matStockUnit = String(selectedMat?.unit || 'đv');
                return (
                  <div key={idx} className="py-2 border-b border-slate-100 space-y-1.5">
                    <div className="grid grid-cols-12 gap-1.5 items-center">
                      <SaasSelect
                        size="md"
                        className="col-span-6"
                        value={row.materialId}
                        placeholder="-- Chọn nguyên liệu --"
                        onChange={(val) => {
                          const mat = activeProducts.find((p) => p.id === val);
                          const stU = String(mat?.unit || '').toLowerCase();
                          const nextBu = stU === 'kg' ? 'g' : stU === 'lít' || stU === 'l' ? 'ml' : mat?.unit || row.bomUnit || 'g';
                          const nextConv = (stU === 'kg' && nextBu === 'g') || ((stU === 'lít' || stU === 'l') && nextBu === 'ml') ? '1000' : '1';
                          setRecipeRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, materialId: val, bomUnit: nextBu, conversionFactor: nextConv } : r
                            )
                          );
                        }}
                        options={[
                          { value: '', label: '-- Chọn nguyên liệu --' },
                          ...activeProducts
                            .filter((p) => p.id !== recipeTarget.id)
                            .map((m) => ({
                              value: m.id,
                              label: `${m.displayName || m.name} (${m.unit || 'đv'} • ${m.stock ?? 0})`,
                            })),
                        ]}
                      />
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={row.qty}
                        onChange={(e) =>
                          setRecipeRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r))
                          )
                        }
                        placeholder="SL"
                        className="col-span-2 h-9 px-2 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                      />
                      <SaasSelect
                        size="md"
                        className="col-span-3"
                        value={row.bomUnit || 'g'}
                        onChange={(bu) => {
                          const stLow = matStockUnit.toLowerCase();
                          const buLow = String(bu || '').toLowerCase();
                          const autoConv =
                            (stLow === 'kg' && buLow === 'g') || ((stLow === 'lít' || stLow === 'l') && buLow === 'ml')
                              ? '1000'
                              : row.conversionFactor || '1';
                          setRecipeRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, bomUnit: bu, conversionFactor: autoConv } : r))
                          );
                        }}
                        options={['g', 'ml', 'cái', 'kg', 'Lít', 'Hộp', 'Viên']
                          .concat(row.bomUnit && !['g', 'ml', 'cái', 'kg', 'Lít', 'Hộp', 'Viên'].includes(row.bomUnit) ? [row.bomUnit] : [])
                          .map((u) => ({ value: u, label: u }))}
                      />
                      <button
                        type="button"
                        onClick={() => setRecipeRows((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 h-9 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-light text-slate-900">
                      <span>Quy đổi: 1 {matStockUnit} kho =</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          value={row.conversionFactor ?? '1'}
                          onChange={(e) =>
                            setRecipeRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, conversionFactor: e.target.value } : r))
                            )
                          }
                          className="w-20 h-7 px-2 rounded border border-slate-200 text-xs text-right font-mono tabular-nums"
                        />
                        <span>{row.bomUnit || 'đv BOM'}</span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {recipeRows.length === 0 && (
                <div className="py-4 border-t border-b border-slate-100 text-center text-xs font-light text-slate-900">
                  Chưa gắn công thức. Khi bán mặt hàng này, hệ thống sẽ trừ tồn kho trực tiếp.
                </div>
              )}

              {recipeRows.length > 0 && (
                <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">Giá vốn ước tính (Size chuẩn M):</span>
                  <span className="font-extrabold text-[var(--fdl-primary-text)] tabular-nums">
                    {formatVnd(
                      computeRecipeCost(
                        recipeRows.map((r) => ({
                          ...r,
                          conversionFactor: Number(r.conversionFactor) > 0 ? Number(r.conversionFactor) : 1,
                        })),
                        products
                      )
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Hệ số định lượng theo Size (M / L / XL) */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-bold text-slate-700">Hệ số trừ BOM theo Size ly (M / L / XL)</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: 'M', label: 'Size M' },
                  { key: 'L', label: 'Size L' },
                  { key: 'XL', label: 'Size XL' },
                ].map((sz) => (
                  <div key={sz.key}>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">{sz.label} (×)</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.1"
                      value={recipeSizeMultipliers[sz.key] ?? '1'}
                      onChange={(e) =>
                        setRecipeSizeMultipliers((prev) => ({ ...prev, [sz.key]: e.target.value }))
                      }
                      className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs text-right font-mono tabular-nums"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Liên kết Topping BOM */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-700">Định lượng Topping (toppingBomMap)</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const defaults = Object.values(DEFAULT_FNB_TOPPING_BOM);
                      const firstMat = activeProducts.find((p) => p.isMaterial || String(p.id).startsWith('MAT-')) || activeProducts[0];
                      setRecipeToppingRows((prev) => {
                        const existingKeys = new Set(prev.map((r) => r.id));
                        const toAdd = defaults
                          .filter((d) => !existingKeys.has(d.id))
                          .map((d) => {
                            const matchedMat =
                              activeProducts.find((p) =>
                                String(p.displayName || p.name || '').toLowerCase().includes(d.name.toLowerCase())
                              ) || firstMat;
                            return {
                              id: d.id,
                              name: d.name,
                              materialId: matchedMat?.id || '',
                              bomQty: String(d.bomQty || 0.04),
                              bomUnit: d.bomUnit || matchedMat?.unit || 'g',
                              conversionFactor: String(d.conversionFactor || 1),
                            };
                          });
                        return [...prev, ...toAdd];
                      });
                    }}
                    className="h-7 px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                  >
                    + Nạp Topping F&amp;B
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const firstMat = activeProducts.find((p) => p.id !== recipeTarget.id);
                      setRecipeToppingRows((prev) => [
                        ...prev,
                        {
                          id: `top_${Date.now().toString().slice(-4)}`,
                          name: '',
                          materialId: firstMat?.id || '',
                          bomQty: '40',
                          bomUnit: 'g',
                          conversionFactor: '1000',
                        },
                      ]);
                    }}
                    className="h-7 px-2 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Thêm Topping
                  </button>
                </div>
              </div>

              {recipeToppingRows.length === 0 ? (
                <div className="text-[11px] font-light text-slate-900">
                  Chưa liên kết Topping vào nguyên liệu kho. Bấm &ldquo;+ Nạp Topping F&amp;B&rdquo; để gán nhanh Trân châu, Kem cheese, Thạch...
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {recipeToppingRows.map((tRow, tIdx) => (
                    <div key={tRow.id || tIdx} className="py-2 space-y-1.5">
                      <div className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          type="text"
                          value={tRow.name || ''}
                          onChange={(e) =>
                            setRecipeToppingRows((prev) =>
                              prev.map((r, i) => (i === tIdx ? { ...r, name: e.target.value } : r))
                            )
                          }
                          placeholder="Tên topping"
                          className="col-span-5 h-8 px-2 rounded-lg border border-slate-200 text-xs"
                        />
                        <SaasSelect
                          size="xs"
                          className="col-span-6"
                          value={tRow.materialId || ''}
                          placeholder="-- Nguyên liệu --"
                          onChange={(val) =>
                            setRecipeToppingRows((prev) =>
                              prev.map((r, i) => (i === tIdx ? { ...r, materialId: val } : r))
                            )
                          }
                          options={[
                            { value: '', label: '-- Nguyên liệu --' },
                            ...activeProducts
                              .filter((p) => p.id !== recipeTarget.id)
                              .map((m) => ({
                                value: m.id,
                                label: `${m.displayName || m.name} (${m.unit || 'đv'})`,
                              })),
                          ]}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRecipeToppingRows((prev) => prev.filter((_, i) => i !== tIdx))
                          }
                          className="col-span-1 h-8 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 items-center text-[11px]">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={tRow.bomQty ?? ''}
                          onChange={(e) =>
                            setRecipeToppingRows((prev) =>
                              prev.map((r, i) => (i === tIdx ? { ...r, bomQty: e.target.value } : r))
                            )
                          }
                          placeholder="SL/ly"
                          className="h-7 px-2 rounded border border-slate-200 text-xs text-right font-mono tabular-nums"
                        />
                        <input
                          type="text"
                          value={tRow.bomUnit || ''}
                          onChange={(e) =>
                            setRecipeToppingRows((prev) =>
                              prev.map((r, i) => (i === tIdx ? { ...r, bomUnit: e.target.value } : r))
                            )
                          }
                          placeholder="ĐVT (g/ml)"
                          className="h-7 px-2 rounded border border-slate-200 text-xs"
                        />
                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          value={tRow.conversionFactor ?? '1'}
                          onChange={(e) =>
                            setRecipeToppingRows((prev) =>
                              prev.map((r, i) => (i === tIdx ? { ...r, conversionFactor: e.target.value } : r))
                            )
                          }
                          placeholder="Hệ số quy đổi"
                          className="h-7 px-2 rounded border border-slate-200 text-xs text-right font-mono tabular-nums"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SideDrawer>

      {/* Side Drawer Xuất hủy / Hao hụt cuối ngày */}
      <SideDrawer
        open={drawerMode === 'waste'}
        onClose={() => setDrawerMode(null)}
        title="Phiếu Xuất hủy / Hao hụt"
        onSubmit={handleSaveWaste}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerMode(null)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Xác nhận Xuất hủy
            </button>
          </>
        }
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Sản phẩm / Nguyên liệu</label>
          <SaasSelect
            size="md"
            value={wasteProductId}
            onChange={setWasteProductId}
            options={activeProducts.map((p) => ({
              value: p.id,
              label: `${p.displayName || p.name} • Tồn ${p.stock ?? 0}`,
            }))}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Số lượng hủy</label>
            <input
              type="number"
              min="0.1"
              step="any"
              required
              value={wasteQty}
              onChange={(e) => setWasteQty(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-right font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Lý do xuất hủy</label>
            <SaasSelect
              size="md"
              value={wasteReason}
              onChange={setWasteReason}
              options={[
                'Hết hạn cuối ngày',
                'Đổ vỡ / Pha hỏng',
                'Hư hỏng bảo quản',
                'Hao hụt khác',
              ]}
            />
          </div>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Ghi chú thêm</label>
          <input
            type="text"
            value={wasteNote}
            onChange={(e) => setWasteNote(e.target.value)}
            placeholder="VD: Hàng lỗi, hư hỏng hoặc hết hạn..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200"
          />
        </div>
        <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs font-light text-slate-900">
          Hệ thống sẽ trừ tồn kho ngay lập tức và tự động ghi nhận giá trị hao hụt (theo giá vốn) vào Sổ Thu–Chi để báo cáo Lời/Lỗ chính xác.
        </div>
      </SideDrawer>

      <SideDrawer
        open={drawerMode === 'prep'}
        onClose={() => setDrawerMode(null)}
        title="Phiếu sơ chế bán thành phẩm"
        subtitle="Xuất nguyên liệu theo công thức để cộng tồn bán thành phẩm."
        onSubmit={handleConfirmPrep}
        footer={
          <>
            <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50">
              Hủy
            </button>
            <button type="submit" className="h-9 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
              Xác nhận Sơ chế
            </button>
          </>
        }
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Chọn Bán thành phẩm</label>
          <SaasSelect
            size="md"
            value={prepTargetId}
            onChange={setPrepTargetId}
            options={semiFinishedItems.map((s) => ({
              value: s.id,
              label: `${s.id} — ${s.displayName || s.name} • Tồn ${s.stock}`,
            }))}
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Số lượng sơ chế thêm</label>
          <input
            type="number"
            min="0.1"
            step="0.1"
            required
            value={prepQty}
            onChange={(e) => setPrepQty(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 font-bold text-right tabular-nums"
          />
        </div>
      </SideDrawer>

      <SideDrawer
        open={drawerMode === 'stocktake'}
        onClose={() => setDrawerMode(null)}
        title="Kiểm kho & Điều chỉnh tồn thực tế"
        subtitle="Cân bằng tồn kho phần mềm với số đếm thực tế tại cửa hàng."
        onSubmit={handleConfirmStocktake}
        footer={
          <>
            <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50">
              Hủy
            </button>
            <button type="submit" className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold">
              Lưu tồn thực tế
            </button>
          </>
        }
      >
        {(() => {
          const target = activeProducts.find((p) => p.id === stocktakeId) || activeProducts[0];
          const bookQty = Number(target?.stock || 0);
          const actualQty = stocktakeActual === '' ? bookQty : Math.max(0, Number(stocktakeActual) || 0);
          const diffQty = Number((actualQty - bookQty).toFixed(3));
          const diffValue = Math.round(diffQty * (Number(target?.cost) || 0));
          return (
            <>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Chọn mặt hàng kiểm kê</label>
                <SaasSelect
                  size="md"
                  value={stocktakeId}
                  onChange={(id) => {
                    setStocktakeId(id);
                    const found = activeProducts.find((p) => p.id === id);
                    setStocktakeActual(String(found?.stock ?? 0));
                  }}
                  options={activeProducts.map((p) => ({
                    value: p.id,
                    label: `${p.id} — ${p.displayName || p.name} • Phần mềm ${p.stock ?? 0}`,
                  }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tồn máy</label>
                  <input
                    type="text"
                    readOnly
                    value={bookQty}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-right tabular-nums text-slate-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tồn thực tế</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    required
                    value={stocktakeActual}
                    onChange={(e) => setStocktakeActual(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 font-bold text-right tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100">
                <div>
                  <div className="text-[11px] font-light text-slate-900">SL lệch</div>
                  <div className={`text-sm font-bold tabular-nums mt-0.5 ${diffQty < 0 ? 'text-rose-600' : diffQty > 0 ? 'text-[var(--fdl-primary-text)]' : 'text-slate-700'}`}>
                    {diffQty > 0 ? `+${diffQty}` : diffQty}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-light text-slate-900">Giá trị lệch (VNĐ)</div>
                  <div className={`text-sm font-bold tabular-nums mt-0.5 ${diffValue < 0 ? 'text-rose-600' : diffValue > 0 ? 'text-[var(--fdl-primary-text)]' : 'text-slate-700'}`}>
                    {diffValue > 0 ? `+${formatVnd(diffValue)}` : formatVnd(diffValue)}
                  </div>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ghi chú kiểm kho</label>
                <input
                  type="text"
                  value={stocktakeNote}
                  onChange={(e) => setStocktakeNote(e.target.value)}
                  placeholder="VD: Kiểm kho cuối tuần..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200"
                />
              </div>
            </>
          );
        })()}
      </SideDrawer>

      {/* SideDrawer Danh mục */}
      <SideDrawer
        open={catDrawerOpen}
        onClose={() => !subSaving && setCatDrawerOpen(false)}
        title={editingCat ? `Sửa danh mục ${editingCat.id}` : 'Thêm danh mục hàng hóa'}
        onSubmit={handleSaveCategory}
        footer={
          <>
            <button
              type="button"
              disabled={subSaving}
              onClick={() => setCatDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={subSaving}
              className="h-9 px-5 rounded-lg border border-[var(--fdl-primary)] bg-white text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold transition disabled:opacity-60"
            >
              {subSaving ? 'Đang lưu...' : editingCat ? 'Lưu danh mục' : 'Tạo danh mục'}
            </button>
          </>
        }
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Tên danh mục *</label>
          <input
            type="text"
            required
            value={catForm.name}
            onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="VD: Trà sữa, Cà phê, Món ăn vặt..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Thứ tự hiển thị</label>
          <input
            type="number"
            min="0"
            value={catForm.sortOrder}
            onChange={(e) => setCatForm((f) => ({ ...f, sortOrder: e.target.value }))}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Mô tả ngắn</label>
          <input
            type="text"
            value={catForm.description}
            onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Ghi chú hiển thị nội bộ..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        {subFormError && <p className="text-xs font-semibold text-rose-600">{subFormError}</p>}
      </SideDrawer>

      {/* SideDrawer Nhóm lựa chọn (Topping / Biến thể) */}
      <SideDrawer
        open={optDrawerOpen}
        onClose={() => !subSaving && setOptDrawerOpen(false)}
        title={editingOpt ? `Sửa nhóm ${editingOpt.id}` : 'Thêm nhóm lựa chọn'}
        subtitle="Thiết lập các biến thể (Size, Mức đá/đường) hoặc Topping đi kèm món."
        onSubmit={handleSaveOptionGroup}
        footer={
          <>
            <button
              type="button"
              disabled={subSaving}
              onClick={() => setOptDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={subSaving}
              className="h-9 px-5 rounded-lg border border-[var(--fdl-primary)] bg-white text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold transition disabled:opacity-60"
            >
              {subSaving ? 'Đang lưu...' : editingOpt ? 'Lưu nhóm' : 'Tạo nhóm lựa chọn'}
            </button>
          </>
        }
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Tên nhóm lựa chọn *</label>
          <input
            type="text"
            required
            value={optForm.name}
            onChange={(e) => setOptForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="VD: Size ly, Topping thêm, Mức đường..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Kiểu chọn</label>
            <SaasSelect
              size="md"
              value={optForm.selectionType}
              onChange={(val) => setOptForm((f) => ({ ...f, selectionType: val }))}
              options={[
                { value: 'single', label: 'Chọn 1' },
                { value: 'multi', label: 'Chọn nhiều' },
              ]}
            />
          </div>
          <label className="flex items-center gap-2 pt-6 cursor-pointer text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={optForm.required}
              onChange={(e) => setOptForm((f) => ({ ...f, required: e.target.checked }))}
              className="accent-[var(--fdl-primary)] w-4 h-4"
            />
            <span>Bắt buộc chọn</span>
          </label>
        </div>
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Danh sách lựa chọn</span>
            <button
              type="button"
              onClick={() =>
                setOptForm((f) => ({
                  ...f,
                  options: [...(f.options || []), { name: '', extraPrice: '0' }],
                }))
              }
              className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
            >
              + Thêm lựa chọn
            </button>
          </div>
          {(optForm.options || []).map((opt, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={opt.name}
                onChange={(e) =>
                  setOptForm((f) => ({
                    ...f,
                    options: f.options.map((o, i) => (i === idx ? { ...o, name: e.target.value } : o)),
                  }))
                }
                placeholder="VD: Size L / Trân châu..."
                className="col-span-6 h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
              />
              <MoneyInput
                value={opt.extraPrice}
                onChange={(val) =>
                  setOptForm((f) => ({
                    ...f,
                    options: f.options.map((o, i) => (i === idx ? { ...o, extraPrice: val } : o)),
                  }))
                }
                placeholder="Phụ thu"
                className="col-span-4 h-8 px-2 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  setOptForm((f) => ({
                    ...f,
                    options: f.options.filter((_, i) => i !== idx),
                  }))
                }
                className="col-span-2 h-8 text-rose-600 hover:bg-rose-50 rounded-lg inline-flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        {subFormError && <p className="text-xs font-semibold text-rose-600">{subFormError}</p>}
      </SideDrawer>

      {/* SideDrawer Combo */}
      <SideDrawer
        open={comboDrawerOpen}
        onClose={() => !subSaving && setComboDrawerOpen(false)}
        title={editingCombo ? `Sửa Combo ${editingCombo.id}` : 'Tạo Combo / Gói ưu đãi'}
        onSubmit={handleSaveCombo}
        footer={
          <>
            <button
              type="button"
              disabled={subSaving}
              onClick={() => setComboDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={subSaving}
              className="h-9 px-5 rounded-lg border border-[var(--fdl-primary)] bg-white text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold transition disabled:opacity-60"
            >
              {subSaving ? 'Đang lưu...' : editingCombo ? 'Lưu Combo' : 'Tạo Combo'}
            </button>
          </>
        }
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Tên Combo *</label>
          <input
            type="text"
            required
            value={comboForm.name}
            onChange={(e) => setComboForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="VD: Combo Bữa Sáng, Combo Nhóm 2 người..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Giá bán Combo (đ) *</label>
            <MoneyInput
              required
              value={comboForm.price}
              onChange={(val) => setComboForm((f) => ({ ...f, price: val }))}
              placeholder="0"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nhóm / Danh mục</label>
            <input
              type="text"
              value={comboForm.category}
              onChange={(e) => setComboForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
            />
          </div>
        </div>
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Mặt hàng trong Combo</span>
            <button
              type="button"
              onClick={() => {
                const firstProd = sellableProducts[0];
                if (!firstProd) return;
                setComboForm((f) => ({
                  ...f,
                  items: [
                    ...(f.items || []),
                    { productId: firstProd.id, name: firstProd.displayName || firstProd.name, qty: '1' },
                  ],
                }));
              }}
              className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
            >
              + Thêm món
            </button>
          </div>
          {(comboForm.items || []).map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <SaasSelect
                size="xs"
                className="col-span-7"
                value={it.productId}
                onChange={(pid) => {
                  const found = sellableProducts.find((p) => p.id === pid);
                  setComboForm((f) => ({
                    ...f,
                    items: f.items.map((row, i) =>
                      i === idx
                        ? { ...row, productId: pid, name: found?.displayName || found?.name || pid }
                        : row
                    ),
                  }));
                }}
                options={sellableProducts.map((p) => ({
                  value: p.id,
                  label: `${p.displayName || p.name} • ${formatVnd(p.price)}`,
                }))}
              />
              <input
                type="number"
                min="1"
                value={it.qty}
                onChange={(e) =>
                  setComboForm((f) => ({
                    ...f,
                    items: f.items.map((row, i) => (i === idx ? { ...row, qty: e.target.value } : row)),
                  }))
                }
                className="col-span-3 h-8 px-2 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  setComboForm((f) => ({
                    ...f,
                    items: f.items.filter((_, i) => i !== idx),
                  }))
                }
                className="col-span-2 h-8 text-rose-600 hover:bg-rose-50 rounded-lg inline-flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        {subFormError && <p className="text-xs font-semibold text-rose-600">{subFormError}</p>}
      </SideDrawer>

      {/* SideDrawer Bảng giá / Thực đơn */}
      <SideDrawer
        open={pbDrawerOpen}
        onClose={() => !subSaving && setPbDrawerOpen(false)}
        title={editingPb ? `Sửa bảng giá ${editingPb.id}` : 'Thêm bảng giá / Thực đơn'}
        subtitle="Thiết lập giá bán riêng theo kênh bán nội bộ (Tại quán, Mang đi, Giao tận nơi, Khách sỉ)."
        onSubmit={handleSavePriceBook}
        footer={
          <>
            <button
              type="button"
              disabled={subSaving}
              onClick={() => setPbDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={subSaving}
              className="h-9 px-5 rounded-lg border border-[var(--fdl-primary)] bg-white text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold transition disabled:opacity-60"
            >
              {subSaving ? 'Đang lưu...' : editingPb ? 'Lưu bảng giá' : 'Tạo bảng giá'}
            </button>
          </>
        }
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Tên bảng giá / Thực đơn *</label>
          <input
            type="text"
            required
            value={pbForm.name}
            onChange={(e) => setPbForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="VD: Bảng giá Khách sỉ, Thực đơn Mang đi..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Kênh bán áp dụng</label>
          <SaasSelect
            size="md"
            value={pbForm.channel}
            onChange={(val) => {
              const defComm = FNB_DELIVERY_APP_COMMISSIONS[val];
              setPbForm((f) => ({
                ...f,
                channel: val,
                ...(defComm !== undefined && !f.commissionPercent
                  ? { commissionPercent: String(defComm) }
                  : {}),
              }));
            }}
            options={internalSalesChannels}
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Cộng bù chiết khấu sàn (+%)</label>
            <input
              type="number"
              step="0.5"
              value={pbForm.adjustPercent}
              onChange={(e) => setPbForm((f) => ({ ...f, adjustPercent: e.target.value }))}
              placeholder="VD: 25"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Hoa hồng sàn (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={pbForm.commissionPercent}
              onChange={(e) => setPbForm((f) => ({ ...f, commissionPercent: e.target.value }))}
              placeholder="VD: 25"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right font-mono tabular-nums"
            />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-light text-slate-900">
            Tự tính giá bán trên kênh theo tỷ lệ bù sàn (+%)
          </span>
          <button
            type="button"
            onClick={handleApplyChannelAdjustToAllMenu}
            className="h-8 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold shrink-0"
          >
            Áp dụng cho toàn menu
          </button>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Ghi chú</label>
          <input
            type="text"
            value={pbForm.note}
            onChange={(e) => setPbForm((f) => ({ ...f, note: e.target.value }))}
            placeholder="VD: Áp dụng từ thứ 2 – thứ 6..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Mặt hàng áp dụng giá riêng</span>
            <button
              type="button"
              onClick={() => {
                const firstProd = sellableProducts[0];
                if (!firstProd) return;
                setPbForm((f) => ({
                  ...f,
                  items: [
                    ...(f.items || []),
                    { productId: firstProd.id, name: firstProd.displayName || firstProd.name, customPrice: String(Number(firstProd.price) || 0) },
                  ],
                }));
              }}
              className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
            >
              + Thêm món
            </button>
          </div>
          {(pbForm.items || []).map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <SaasSelect
                size="xs"
                className="col-span-6"
                value={it.productId}
                onChange={(pid) => {
                  const found = sellableProducts.find((p) => p.id === pid);
                  setPbForm((f) => ({
                    ...f,
                    items: f.items.map((row, i) =>
                      i === idx
                        ? {
                            ...row,
                            productId: pid,
                            name: found?.displayName || found?.name || pid,
                            customPrice: String(Number(found?.price) || 0),
                          }
                        : row
                    ),
                  }));
                }}
                options={sellableProducts.map((p) => ({
                  value: p.id,
                  label: `${p.displayName || p.name} • ${formatVnd(p.price)}`,
                }))}
              />
              <MoneyInput
                value={it.customPrice}
                onChange={(val) =>
                  setPbForm((f) => ({
                    ...f,
                    items: f.items.map((row, i) => (i === idx ? { ...row, customPrice: val } : row)),
                  }))
                }
                placeholder="Giá mới"
                className="col-span-4 h-8 px-2 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  setPbForm((f) => ({
                    ...f,
                    items: f.items.filter((_, i) => i !== idx),
                  }))
                }
                className="col-span-2 h-8 text-rose-600 hover:bg-rose-50 rounded-lg inline-flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        {subFormError && <p className="text-xs font-semibold text-rose-600">{subFormError}</p>}
      </SideDrawer>

      <SideDrawer
        open={drawerMode === 'fnb_batch_waste'}
        onClose={() => setDrawerMode(null)}
        title="Nấu mẻ Bán thành phẩm & Hủy cuối ngày"
        subtitle="Quy đổi mẻ Trà nền / Trân châu (MFG-) và ghi nhận hao hụt cuối ngày (ADJ-)"
        widthClass="max-w-3xl"
        footer={
          <button
            type="button"
            onClick={() => setDrawerMode(null)}
            className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Đóng
          </button>
        }
      >
        <FnbBatchWastePanel
          user={user}
          wsId={wsId}
          isDemoMode={isDemoMode}
          products={products}
          productionOrders={productionOrders}
          lossAdjustments={lossAdjustments}
          onLocalOrderSave={onLocalOrderSave}
          onLocalLossAdjustmentAdd={onLocalLossAdjustmentAdd}
          onLocalProductsPatch={
            onLocalProductsPatch ||
            ((updates) => {
              (Array.isArray(updates) ? updates : []).forEach((u) => {
                if (u?.id) onLocalProductPatch?.(u.id, u);
              });
            })
          }
          onLogAudit={onLogAudit}
          onToast={onToast}
        />
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Ngừng kinh doanh / Hủy mặt hàng"
        description={
          deleteTarget
            ? `Mặt hàng "${deleteTarget.displayName || deleteTarget.name}" (${deleteTarget.id}) sẽ chuyển sang trạng thái Đã hủy và ẩn khỏi danh sách đang bán (bảo toàn lịch sử đơn hàng & báo cáo).`
            : ''
        }
        confirmLabel="Xác nhận hủy"
        cancelLabel="Hủy"
        onConfirm={() => {
          if (deleteTarget) handleDeleteProduct(deleteTarget.id);
        }}
        onClose={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteSubdoc)}
        tone="danger"
        title="Hủy / Ngừng áp dụng cấu hình"
        description={
          confirmDeleteSubdoc
            ? `"${confirmDeleteSubdoc.label}" (${confirmDeleteSubdoc.item?.id}) sẽ chuyển sang trạng thái Đã hủy và ẩn khỏi danh sách mặc định.`
            : ''
        }
        confirmLabel="Xác nhận hủy"
        cancelLabel="Hủy"
        onConfirm={async () => {
          if (!confirmDeleteSubdoc) return;
          const { subcol, item, label } = confirmDeleteSubdoc;
          setConfirmDeleteSubdoc(null);
          try {
            await removeSubdoc(subcol, item.id);
            onLogAudit?.('CANCEL', subcol, `Hủy / Ngừng áp dụng "${label}" (${item.id})`);
            setMsg(`Đã hủy "${label}".`);
          } catch (err) {
            setMsg(`Không thể hủy: ${translateAppError(err)}`);
          }
        }}
        onClose={() => setConfirmDeleteSubdoc(null)}
      />

      <ConfirmDialog
        open={confirmDeleteAllOpen}
        tone="danger"
        title="Xóa toàn bộ dữ liệu cửa hàng"
        description="CẢNH BÁO: Toàn bộ sản phẩm, đơn hàng và lịch sử thu chi của cửa hàng sẽ bị xóa sạch vĩnh viễn và không thể khôi phục!"
        confirmLabel="Xóa toàn bộ"
        cancelLabel="Hủy"
        onConfirm={() => {
          setConfirmDeleteAllOpen(false);
          executeDeleteAll();
        }}
        onClose={() => setConfirmDeleteAllOpen(false)}
      />

      <PasswordConfirmDialog
        open={pwdExportOpen}
        title="Xác nhận xuất Excel"
        description="Nhập mật khẩu tài khoản để tải xuống dữ liệu sản phẩm và đơn hàng dạng Excel."
        user={user}
        staffSession={staffSession}
        isDemoMode={isDemoMode}
        onVerified={() => {
          setPwdExportOpen(false);
          runExportExcel();
        }}
        onCancel={() => setPwdExportOpen(false)}
      />
    </div>
  );
}
