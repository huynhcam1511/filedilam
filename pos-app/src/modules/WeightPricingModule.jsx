import React, { useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowRight,
  Barcode,
  Calculator,
  CheckCircle2,
  Droplets,
  Flame,
  Gem,
  Pill,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Scale,
  Search,
  Scissors,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { db } from '../firebase';
import ConfirmDialog from '../components/ConfirmDialog';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import ReceiptModal from '../components/ReceiptModal';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { translateAppError } from '../services/errorMessages';
import { isMedicalPharmacyIndustry } from '../services/industryPresets';
import { getExpiryAlertMeta, normalizeExpiryIso, sortLotsFefo } from '../services/inventoryLots';
import {
  GOLD_PURITY_OPTIONS,
  createLossAdjustmentTransaction,
  formatGoldWeightLabel,
} from '../services/posStore';
import { getTodayKey } from '../services/quota';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

const round4 = (n) => Math.round((Number(n) || 0) * 10000) / 10000;

/**
 * Parse EAN-13 scale barcode printed by electronic scales (prefix 20..29):
 * Format: PP (2 digits) + PLU/SKU (5 digits) + Weight in grams (5 digits) + Check digit (1 digit)
 */
export function parseScaleBarcode(rawCode = '') {
  const digits = String(rawCode || '').replace(/\D/g, '');
  if (digits.length !== 13) return null;
  const prefix = digits.slice(0, 2);
  const prefixNum = Number(prefix);
  if (prefixNum < 20 || prefixNum > 29) return null;
  const pluCode = digits.slice(2, 7);
  const weightGrams = Number(digits.slice(7, 12));
  if (!Number.isFinite(weightGrams) || weightGrams <= 0) return null;
  const weightKg = round4(weightGrams / 1000);
  return {
    prefix,
    pluCode,
    weightGrams,
    weightKg,
    raw: digits,
  };
}

const GOLD_PURITY_FACTOR = {
  '9999': 1,
  '999': 0.999,
  '980': 0.98,
  '750': 0.75,
  '610': 0.61,
  '18K': 0.75,
  '14K': 0.585,
};

/**
 * Reusable POS Safety Banner for Wave B PosPage.jsx mounting:
 * Shows expired-lot FEFO block warnings and customer drug allergy alerts.
 */
export function PosSafetyBanner({
  cart = [],
  products = [],
  selectedCustomer = null,
  blockExpiredLots = false,
  todayIso = '',
}) {
  const refToday = normalizeExpiryIso(todayIso) || getTodayKey();
  const productsById = useMemo(() => {
    const map = new Map();
    (products || []).forEach((p) => {
      if (p?.id) map.set(p.id, p);
    });
    return map;
  }, [products]);

  const expiredLotWarnings = useMemo(() => {
    const list = [];
    (cart || []).forEach((item) => {
      const prod = productsById.get(item?.id || item?.productId);
      if (!prod || !Array.isArray(prod.lots) || prod.lots.length === 0) return;
      const activeLots = sortLotsFefo(prod.lots);
      const validLots = activeLots.filter((l) => {
        const exp = normalizeExpiryIso(l.expiryDate);
        return !exp || exp >= refToday;
      });
      const validQty = validLots.reduce((s, l) => s + Math.max(0, Number(l.qty) || 0), 0);
      const expiredOnly = activeLots.some((l) => {
        const exp = normalizeExpiryIso(l.expiryDate);
        return Boolean(exp && exp < refToday);
      });
      const needQty = Number(item.weightNetQty || item.qty || 1) * Number(item.unitConversionFactor || 1);
      if (expiredOnly && validQty < needQty) {
        list.push({
          productName: prod.displayName || prod.name,
          validQty,
          needQty,
          blocked: blockExpiredLots,
        });
      }
    });
    return list;
  }, [cart, productsById, refToday, blockExpiredLots]);

  const allergyWarnings = useMemo(() => {
    const rawAllergy = String(
      selectedCustomer?.allergyNote || selectedCustomer?.allergies || ''
    ).trim();
    if (!rawAllergy) return [];
    const tokens = rawAllergy
      .split(/[,;\n/|]+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 2);
    const hits = [];
    (cart || []).forEach((item) => {
      const prod = productsById.get(item?.id || item?.productId);
      const haystack = `${item?.name || ''} ${prod?.ingredients || ''} ${prod?.activeIngredient || ''}`.toLowerCase();
      const matched = tokens.filter((tk) => haystack.includes(tk));
      if (matched.length > 0) {
        hits.push({
          productName: item?.name || prod?.name || 'Sản phẩm',
          matched: matched.join(', '),
        });
      }
    });
    return { rawAllergy, hits };
  }, [cart, productsById, selectedCustomer]);

  const hasExpired = expiredLotWarnings.length > 0;
  const hasAllergyNote = Boolean(allergyWarnings?.rawAllergy);
  const hasAllergyHit = Array.isArray(allergyWarnings?.hits) && allergyWarnings.hits.length > 0;

  if (!hasExpired && !hasAllergyNote) return null;

  return (
    <div className="space-y-1.5 px-3 py-2 border-b border-slate-200 bg-white">
      {hasAllergyNote && (
        <div
          className={`border-l-2 pl-2.5 py-0.5 text-xs ${
            hasAllergyHit ? 'border-rose-600 text-rose-700 font-semibold' : 'border-amber-500 text-amber-800'
          }`}
        >
          <div className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>
              Tiền sử dị ứng ({selectedCustomer?.name || 'Khách'}): {allergyWarnings.rawAllergy}
              {hasAllergyHit
                ? ` — CẢNH BÁO TRÙNG HOẠT CHẤT: ${allergyWarnings.hits.map((h) => `${h.productName} (${h.matched})`).join('; ')}`
                : ''}
            </span>
          </div>
        </div>
      )}
      {hasExpired && (
        <div className="border-l-2 border-rose-600 pl-2.5 py-0.5 text-xs text-rose-700 font-semibold">
          <div className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {blockExpiredLots ? 'CHẶN BÁN LÔ HẾT HẠN: ' : 'Cảnh báo lô hết hạn: '}
              {expiredLotWarnings
                .map((w) => `${w.productName} (còn ${w.validQty} hạn tốt / cần ${w.needQty})`)
                .join(' • ')}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Reusable POS Quick Weight / Tare / EAN-13 / Cut-Dose / Print m² / Gold Purity Drawer
 */
export function WeightPricingPopover({
  open,
  onClose,
  item = null,
  product = null,
  preset = null,
  workspace = null,
  initialMode = 'weight', // 'weight' | 'cut_dose' | 'print_sqm' | 'gold'
  onApply,
}) {
  const allowMedicalDosage = isMedicalPharmacyIndustry(preset || workspace);
  const safeInitialMode =
    initialMode === 'cut_dose' && !allowMedicalDosage ? 'weight' : initialMode;
  const [mode, setMode] = useState(safeInitialMode);

  // Mode 1: Weight + Tare + EAN-13
  const [grossKg, setGrossKg] = useState('1.5');
  const [tareGrams, setTareGrams] = useState('50');
  const [scaleCode, setScaleCode] = useState('');
  const [pricePerKg, setPricePerKg] = useState('0');

  // Mode 2: Cut-dose (Bán cắt liều theo ngày)
  const [doseDays, setDoseDays] = useState('3');
  const [doseTimesPerDay, setDoseTimesPerDay] = useState('2');
  const [unitsPerDose, setUnitsPerDose] = useState('1');
  const [doseInstruction, setDoseInstruction] = useState('Uống sau ăn 30 phút (Sáng 1 - Tối 1)');
  const [dosagePrintOpen, setDosagePrintOpen] = useState(false);

  // Mode 3: Print / Photocopy & m² (VLXD / In ấn)
  const [printSubMode, setPrintSubMode] = useState('area_sqm'); // 'area_sqm' | 'photocopy' | 'tile_box'
  const [widthM, setWidthM] = useState('2.4');
  const [heightM, setHeightM] = useState('1.5');
  const [finishingFee, setFinishingFee] = useState('30000');
  const [paperSize, setPaperSize] = useState('A4');
  const [paperSides, setPaperSides] = useState('2');
  const [colorMode, setColorMode] = useState('bw');
  const [bindingFee, setBindingFee] = useState('0');
  const [pageCount, setPageCount] = useState('50');
  const [copyCount, setCopyCount] = useState('1');
  const [tileSqmNeeded, setTileSqmNeeded] = useState('36');
  const [sqmPerBox, setSqmPerBox] = useState('1.44');

  // Mode 4: Gold purity + Craft fee + Trade-in
  const [goldWeightChi, setGoldWeightChi] = useState('1.5');
  const [goldPurity, setGoldPurity] = useState('9999');
  const [goldRatePerChi, setGoldRatePerChi] = useState('8450000');
  const [craftFee, setCraftFee] = useState('450000');
  const [oldGoldTradeInValue, setOldGoldTradeInValue] = useState('0');

  useEffect(() => {
    if (!open) {
      setDosagePrintOpen(false);
      return;
    }
    const nextMode =
      initialMode === 'cut_dose' && !allowMedicalDosage ? 'weight' : initialMode || 'weight';
    setMode(nextMode);
    const basePrice = Number(item?.price ?? product?.price ?? 0) || 0;
    setPricePerKg(String(basePrice));
    if (Number(item?.weightNetQty) > 0) {
      setGrossKg(String(item.weightNetQty));
      setTareGrams('0');
    } else {
      setGrossKg(String(item?.qty || 1));
      setTareGrams('0');
    }
  }, [open, initialMode, allowMedicalDosage, item, product]);

  const parsedScale = useMemo(() => parseScaleBarcode(scaleCode), [scaleCode]);

  useEffect(() => {
    if (parsedScale) {
      setGrossKg(String(parsedScale.weightKg));
      setTareGrams('0');
    }
  }, [parsedScale]);

  const previewResult = useMemo(() => {
    const unitPrice = Math.max(0, Number(pricePerKg) || Number(item?.price) || Number(product?.price) || 0);
    const unitCost = Math.max(0, Number(product?.cost) || 0);

    if (mode === 'weight') {
      const netKg = Math.max(0, round4((Number(grossKg) || 0) - (Number(tareGrams) || 0) / 1000));
      return {
        weightNetQty: netKg,
        unitConversionFactor: 1,
        unitLabel: product?.unit || 'kg',
        computedPrice: Math.round(netKg * unitPrice),
        computedCost: Math.round(netKg * unitCost),
        metaNote: `Cân ${grossKg}kg (Trừ bì ${tareGrams}g) = ${netKg}kg${parsedScale ? ` • Tem cân ${parsedScale.pluCode}` : ''}`,
        dosageNote: '',
      };
    }

    if (mode === 'cut_dose') {
      const days = Math.max(1, Number(doseDays) || 1);
      const times = Math.max(1, Number(doseTimesPerDay) || 1);
      const perDose = Math.max(0.5, Number(unitsPerDose) || 1);
      const totalUnits = round4(days * times * perDose);
      return {
        weightNetQty: totalUnits,
        unitConversionFactor: 1,
        unitLabel: 'Viên/Gói',
        computedPrice: Math.round(totalUnits * unitPrice),
        computedCost: Math.round(totalUnits * unitCost),
        metaNote: `Cắt liều ${days} ngày (${totalUnits} ĐV lẻ)`,
        dosageNote: `${doseInstruction} • Dùng ${days} ngày (${times} lần/ngày, mỗi lần ${perDose})`,
      };
    }

    if (mode === 'print_sqm') {
      if (printSubMode === 'tile_box') {
        const sqm = Math.max(0, Number(tileSqmNeeded) || 0);
        const factor = Math.max(0.1, Number(sqmPerBox) || 1.44);
        const boxes = Math.ceil(sqm / factor);
        return {
          weightNetQty: boxes,
          unitConversionFactor: factor,
          unitLabel: `Hộp (${factor} m²)`,
          computedPrice: Math.round(boxes * unitPrice),
          computedCost: Math.round(boxes * unitCost),
          metaNote: `Cần ${sqm} m² = ${boxes} hộp (${round4(boxes * factor)} m²)`,
          dosageNote: '',
        };
      }
      if (printSubMode === 'photocopy') {
        const pages = Math.max(1, Number(pageCount) || 1);
        const copies = Math.max(1, Number(copyCount) || 1);
        const totalPages = pages * copies;
        const sideMult = paperSides === '2' ? 0.85 : 1;
        const sizeMult = paperSize === 'A3' ? 2 : paperSize === 'A0' ? 8 : 1;
        const colorMult = colorMode === 'color' ? 3 : 1;
        const effRate = unitPrice > 0 ? unitPrice : 500;
        const total = Math.round(totalPages * effRate * sideMult * sizeMult * colorMult + (Number(bindingFee) || 0));
        return {
          weightNetQty: totalPages,
          unitConversionFactor: 1,
          unitLabel: `Trang ${paperSize}`,
          computedPrice: total,
          computedCost: Math.round(totalPages * unitCost),
          metaNote: `In ${paperSize} ${paperSides} mặt (${colorMode === 'color' ? 'Màu' : 'Đen trắng'}) • ${pages}tr × ${copies}bản`,
          dosageNote: '',
        };
      }
      const area = round4(Math.max(0, Number(widthM) || 0) * Math.max(0, Number(heightM) || 0));
      const fin = Math.max(0, Number(finishingFee) || 0);
      return {
        weightNetQty: area,
        unitConversionFactor: 1,
        unitLabel: 'm²',
        computedPrice: Math.round(area * unitPrice + fin),
        computedCost: Math.round(area * unitCost),
        metaNote: `Kích thước ${widthM}m × ${heightM}m = ${area} m²${fin > 0 ? ` (+gia công ${formatVnd(fin)})` : ''}`,
        dosageNote: '',
      };
    }

    // Gold purity mode
    const chi = Math.max(0, round4(Number(goldWeightChi) || 0));
    const factor = GOLD_PURITY_FACTOR[goldPurity] || 1;
    const rate = Math.max(0, Number(goldRatePerChi) || 0);
    const craft = Math.max(0, Number(craftFee) || 0);
    const tradeIn = Math.max(0, Number(oldGoldTradeInValue) || 0);
    const grossGoldPrice = Math.round(chi * rate * factor + craft);
    const finalPrice = Math.max(0, grossGoldPrice - tradeIn);
    return {
      weightNetQty: chi,
      unitConversionFactor: 1,
      unitLabel: 'Chỉ',
      computedPrice: finalPrice,
      computedCost: Math.round(chi * unitCost),
      metaNote: `${formatGoldWeightLabel(chi)} vàng ${goldPurity} + Công ${formatVnd(craft)}${tradeIn > 0 ? ` - Thu cũ ${formatVnd(tradeIn)}` : ''}`,
      dosageNote: '',
    };
  }, [
    mode,
    pricePerKg,
    item,
    product,
    grossKg,
    tareGrams,
    parsedScale,
    doseDays,
    doseTimesPerDay,
    unitsPerDose,
    doseInstruction,
    printSubMode,
    tileSqmNeeded,
    sqmPerBox,
    pageCount,
    copyCount,
    paperSides,
    paperSize,
    colorMode,
    bindingFee,
    widthM,
    heightM,
    finishingFee,
    goldWeightChi,
    goldPurity,
    goldRatePerChi,
    craftFee,
    oldGoldTradeInValue,
  ]);

  const handleApply = (e) => {
    e.preventDefault();
    onApply?.(previewResult);
    onClose?.();
  };

  return (
    <>
    <SideDrawer
      open={open}
      onClose={onClose}
      title={`Định lượng & Tính giá — ${item?.name || product?.name || 'Sản phẩm'}`}
      subtitle="Hỗ trợ Cân ký trừ bì, Quét tem EAN-13, Cắt liều, In ấn m² và Tuổi vàng"
      widthClass="max-w-lg"
      onSubmit={handleApply}
      footer={
        <>
          {mode === 'cut_dose' && allowMedicalDosage && (
            <button
              type="button"
              onClick={() => setDosagePrintOpen(true)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 mr-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              In Tem Liều dùng
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            Hủy
          </button>
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
          >
            Áp vào giỏ hàng ({formatVnd(previewResult.computedPrice)})
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Mode Switcher */}
        <div
          className={`grid grid-cols-2 ${
            allowMedicalDosage ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
          } gap-1.5`}
        >
          {[
            { id: 'weight', label: 'Cân ký & EAN-13' },
            ...(allowMedicalDosage ? [{ id: 'cut_dose', label: 'Bán cắt liều' }] : []),
            { id: 'print_sqm', label: 'In ấn / m² / Gạch' },
            { id: 'gold', label: 'Vàng & Tuổi vàng' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`h-8 px-2 rounded-lg border text-[11px] font-semibold transition ${
                mode === m.id
                  ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {mode === 'weight' && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Quét / Nhập mã vạch cân điện tử EAN-13
              </label>
              <input
                type="text"
                value={scaleCode}
                onChange={(e) => setScaleCode(e.target.value)}
                placeholder="VD: 2000123014505 (tự tách 1.45 kg)"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono text-base lg:text-xs"
              />
              {parsedScale && (
                <div className="text-[11px] text-emerald-700 mt-1 font-medium"> {/* // semantic-status */}
                  Đã nhận tem cân: Mã PLU {parsedScale.pluCode} &bull; {parsedScale.weightKg} kg
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['0.5', '1', '1.5', '2', '5'].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setGrossKg(w)}
                  className="h-7 px-2.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 tabular-nums"
                >
                  {w} kg
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Cân tổng (kg)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={grossKg}
                  onChange={(e) => setGrossKg(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Trừ bì (gram)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={tareGrams}
                  onChange={(e) => setTareGrams(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Đơn giá / kg</label>
                <input
                  type="number"
                  min="0"
                  value={pricePerKg}
                  onChange={(e) => setPricePerKg(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                />
              </div>
            </div>
          </div>
        )}

        {mode === 'cut_dose' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              {['3', '5', '7'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDoseDays(d)}
                  className={`h-8 px-3 rounded-lg border text-xs font-semibold ${
                    doseDays === d
                      ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  Cắt liều {d} ngày
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số ngày</label>
                <input
                  type="number"
                  min="1"
                  value={doseDays}
                  onChange={(e) => setDoseDays(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số lần / ngày</label>
                <input
                  type="number"
                  min="1"
                  value={doseTimesPerDay}
                  onChange={(e) => setDoseTimesPerDay(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">SL / lần uống</label>
                <input
                  type="number"
                  min="0.5"
                  step="any"
                  value={unitsPerDose}
                  onChange={(e) => setUnitsPerDose(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tem hướng dẫn liều dùng</label>
              <input
                type="text"
                value={doseInstruction}
                onChange={(e) => setDoseInstruction(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
          </div>
        )}

        {mode === 'print_sqm' && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Kiểu tính</label>
              <SaasSelect
                size="md"
                value={printSubMode}
                onChange={setPrintSubMode}
                options={[
                  { value: 'area_sqm', label: 'In bạt / Decal / Cắt kính Rộng × Cao (m²)' },
                  { value: 'photocopy', label: 'In ấn / Photocopy (Khổ giấy, 1-2 mặt, Đóng cuốn)' },
                  { value: 'tile_box', label: 'VLXD Quy đổi Gạch lát nền (m² sang Hộp)' },
                ]}
              />
            </div>

            {printSubMode === 'area_sqm' && (
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Rộng (m)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={widthM}
                    onChange={(e) => setWidthM(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Cao (m)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={heightM}
                    onChange={(e) => setHeightM(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Phí gia công</label>
                  <input
                    type="number"
                    min="0"
                    value={finishingFee}
                    onChange={(e) => setFinishingFee(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
              </div>
            )}

            {printSubMode === 'photocopy' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Khổ giấy</label>
                    <SaasSelect
                      size="md"
                      value={paperSize}
                      onChange={setPaperSize}
                      options={['A4', 'A3', 'A0']}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số mặt</label>
                    <SaasSelect
                      size="md"
                      value={paperSides}
                      onChange={setPaperSides}
                      options={[
                        { value: '1', label: '1 mặt' },
                        { value: '2', label: '2 mặt' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Màu sắc</label>
                    <SaasSelect
                      size="md"
                      value={colorMode}
                      onChange={setColorMode}
                      options={[
                        { value: 'bw', label: 'Đen trắng' },
                        { value: 'color', label: 'In màu' },
                      ]}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số trang</label>
                    <input
                      type="number"
                      min="1"
                      value={pageCount}
                      onChange={(e) => setPageCount(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số bản</label>
                    <input
                      type="number"
                      min="1"
                      value={copyCount}
                      onChange={(e) => setCopyCount(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Đóng cuốn</label>
                    <input
                      type="number"
                      min="0"
                      value={bindingFee}
                      onChange={(e) => setBindingFee(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}

            {printSubMode === 'tile_box' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Diện tích cần lát (m²)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={tileSqmNeeded}
                    onChange={(e) => setTileSqmNeeded(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Định mức m² / Hộp</label>
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    value={sqmPerBox}
                    onChange={(e) => setSqmPerBox(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {mode === 'gold' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Trọng lượng (Chỉ)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={goldWeightChi}
                  onChange={(e) => setGoldWeightChi(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tuổi vàng</label>
                <SaasSelect
                  size="md"
                  value={goldPurity}
                  onChange={setGoldPurity}
                  options={GOLD_PURITY_OPTIONS}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Giá vàng / Chỉ</label>
                <input
                  type="number"
                  min="0"
                  value={goldRatePerChi}
                  onChange={(e) => setGoldRatePerChi(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Công chế tác</label>
                <input
                  type="number"
                  min="0"
                  value={craftFee}
                  onChange={(e) => setCraftFee(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Thu đổi vàng cũ</label>
                <input
                  type="number"
                  min="0"
                  value={oldGoldTradeInValue}
                  onChange={(e) => setOldGoldTradeInValue(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
            </div>
          </div>
        )}

        {/* Result Preview */}
        <div className="border-t border-slate-200 pt-3 space-y-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Định lượng trừ kho</span>
            <strong className="text-slate-900 tabular-nums">
              {previewResult.weightNetQty} {previewResult.unitLabel}
              {previewResult.unitConversionFactor !== 1 ? ` (×${previewResult.unitConversionFactor})` : ''}
            </strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Ghi chú hiển thị trên bill</span>
            <span className="text-slate-800 text-right max-w-xs truncate">{previewResult.metaNote}</span>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-slate-100">
            <span className="font-bold text-slate-900">Thành tiền tính lại</span>
            <span className="text-sm font-bold text-[var(--fdl-primary-text)] tabular-nums">
              {formatVnd(previewResult.computedPrice)}
            </span>
          </div>
        </div>
      </div>
    </SideDrawer>
    {dosagePrintOpen && allowMedicalDosage && (
      <ReceiptModal
        open={dosagePrintOpen}
        onClose={() => setDosagePrintOpen(false)}
        docType="dosage_label"
        defaultPaperSize="50x30"
        preset={preset}
        workspace={workspace}
        docData={{
          id: item?.id || product?.id || 'DOSAGE-01',
          dosageItems: [
            {
              name: item?.name || product?.displayName || product?.name || 'Thuốc cắt liều',
              morning: `${unitsPerDose}`,
              noon: Number(doseTimesPerDay) >= 3 ? `${unitsPerDose}` : '—',
              afternoon: Number(doseTimesPerDay) >= 4 ? `${unitsPerDose}` : '—',
              evening: Number(doseTimesPerDay) >= 2 ? `${unitsPerDose}` : '—',
              dosageNote: doseInstruction || `Dùng ${doseDays} ngày`,
            },
          ],
          dosageNote: doseInstruction,
        }}
      />
    )}
    </>
  );
}

/**
 * Default Export: WeightPricingPage (loss_adjustments route — ADJ-XXXXXX)
 */
export default function WeightPricingPage({
  user = null,
  wsId = '',
  isDemoMode = false,
  preset = null,
  products = [],
  lossAdjustments = [],
  onLocalLossAdjustmentAdd,
  onLocalProductsPatch,
  onToast,
}) {
  const [activeTab, setActiveTab] = useState('preprocess'); // 'preprocess' | 'loss' | 'morning_prices'
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  // Preprocess / Loss Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerType, setDrawerType] = useState('preprocess'); // 'preprocess' | 'loss'
  const [sourceProdId, setSourceProdId] = useState(() => (products || [])[0]?.id || '');
  const [sourceQty, setSourceQty] = useState('10');
  const [targetProdId, setTargetProdId] = useState(() => (products || [])[1]?.id || (products || [])[0]?.id || '');
  const [yieldQty, setYieldQty] = useState('7.2');
  const [extraPreprocessCost, setExtraPreprocessCost] = useState('0');
  const [lossReason, setLossReason] = useState('Hao hụt ngót nước / Sơ chế');
  const [tankName, setTankName] = useState('Bể Tôm / Cua #1');
  const [tankAliveQty, setTankAliveQty] = useState('18');
  const [tankWeakQty, setTankWeakQty] = useState('2');
  const [confirmSaveAdj, setConfirmSaveAdj] = useState(null);

  // Morning Market Price Editor (Thời giá buổi sáng)
  const [priceEdits, setPriceEdits] = useState({});

  const productsById = useMemo(() => {
    const map = new Map();
    (products || []).forEach((p) => {
      if (p?.id) map.set(p.id, p);
    });
    return map;
  }, [products]);

  const productOptions = useMemo(() => {
    const list = (products || []).filter((p) => p && p.active !== false);
    if (list.length === 0) return [{ value: '', label: 'Chưa có sản phẩm' }];
    return list.map((p) => ({
      value: p.id,
      label: `${p.displayName || p.name} (Tồn: ${Number(p.stock) || 0} ${p.unit || ''})`,
    }));
  }, [products]);

  const activeAdjustments = useMemo(
    () =>
      (lossAdjustments || []).filter(
        (a) => a && a.active !== false && a.entryType !== 'gpp_log'
      ),
    [lossAdjustments]
  );

  const filteredAdjustments = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeAdjustments.filter((a) => {
      if (activeTab === 'preprocess' && a.entryType !== 'preprocess') return false;
      if (activeTab === 'loss' && a.entryType === 'preprocess') return false;
      if (!q) return true;
      return (
        String(a.id || '').toLowerCase().includes(q) ||
        String(a.productName || '').toLowerCase().includes(q) ||
        String(a.reason || '').toLowerCase().includes(q)
      );
    });
  }, [activeAdjustments, activeTab, query]);

  const kpiStats = useMemo(() => {
    const prepCount = activeAdjustments.filter((a) => a.entryType === 'preprocess').length;
    const lossCount = activeAdjustments.filter((a) => a.entryType !== 'preprocess').length;
    const totalImpact = activeAdjustments.reduce((s, a) => s + (Number(a.costImpact) || 0), 0);
    const totalQty = activeAdjustments.reduce((s, a) => s + (Number(a.qty) || 0), 0);
    return { prepCount, lossCount, totalImpact, totalQty: round4(totalQty) };
  }, [activeAdjustments]);

  const sourceProduct = productsById.get(sourceProdId) || null;
  const targetProduct = productsById.get(targetProdId) || null;

  const computedPreprocessMetrics = useMemo(() => {
    const srcQ = Math.max(0, Number(sourceQty) || 0);
    const yldQ = Math.max(0, Number(yieldQty) || 0);
    const lossQ = Math.max(0, round4(srcQ - yldQ));
    const srcCost = Math.max(0, Number(sourceProduct?.cost) || 0);
    const extra = Math.max(0, Number(extraPreprocessCost) || 0);
    const totalCost = Math.round(srcQ * srcCost + extra);
    const newUnitCost = yldQ > 0 ? Math.round(totalCost / yldQ) : 0;
    const yieldPct = srcQ > 0 ? Math.round((yldQ / srcQ) * 1000) / 10 : 0;
    return { srcQ, yldQ, lossQ, totalCost, newUnitCost, yieldPct };
  }, [sourceQty, yieldQty, sourceProduct, extraPreprocessCost]);

  const openAdjustmentDrawer = (kind) => {
    setDrawerType(kind);
    setDrawerOpen(true);
  };

  const executeAdjustmentSave = async (adjPayload) => {
    setSaving(true);
    try {
      const res = await createLossAdjustmentTransaction({
        user,
        wsId,
        adjustment: adjPayload,
        isDemoMode,
      });
      onLocalLossAdjustmentAdd?.(res.adjustment);

      const patched = [];
      const srcP = productsById.get(adjPayload.productId);
      if (srcP) {
        patched.push({
          ...srcP,
          stock: Math.max(0, round4((Number(srcP.stock) || 0) - (Number(adjPayload.qty) || 0))),
        });
      }
      if (adjPayload.entryType === 'preprocess' && adjPayload.targetProductId) {
        const tgtP = productsById.get(adjPayload.targetProductId);
        if (tgtP) {
          const nextCost = adjPayload.newTargetUnitCost > 0 ? adjPayload.newTargetUnitCost : tgtP.cost;
          if (!isDemoMode && wsId && adjPayload.newTargetUnitCost > 0) {
            await setDoc(
              doc(db, 'webapp_workspaces', wsId, 'products', tgtP.id),
              { cost: nextCost, updatedAt: serverTimestamp() },
              { merge: true }
            ).catch(() => {});
          }
          patched.push({
            ...tgtP,
            stock: round4((Number(tgtP.stock) || 0) + (Number(adjPayload.yieldQty) || 0)),
            cost: nextCost,
          });
        }
      }
      if (patched.length > 0) onLocalProductsPatch?.(patched);

      onToast?.(`Đã ghi nhận phiếu ${res.adjustment.id}`, 'success');
      setDrawerOpen(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể ghi nhận phiếu sơ chế / hao hụt.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitDrawer = (e) => {
    e.preventDefault();
    if (!sourceProdId) {
      onToast?.('Vui lòng chọn sản phẩm nguồn.', 'error');
      return;
    }
    const q = Number(sourceQty);
    if (!Number.isFinite(q) || q <= 0) {
      onToast?.('Số lượng xuất sơ chế / hao hụt phải > 0.', 'error');
      return;
    }
    const srcP = productsById.get(sourceProdId);
    const tgtP = productsById.get(targetProdId);

    if (drawerType === 'preprocess') {
      const yQ = Number(yieldQty);
      if (!targetProdId || !Number.isFinite(yQ) || yQ <= 0) {
        onToast?.('Vui lòng chọn thành phẩm sau sơ chế và sản lượng thu được > 0.', 'error');
        return;
      }
      setConfirmSaveAdj({
        entryType: 'preprocess',
        productId: sourceProdId,
        productName: srcP?.displayName || srcP?.name || 'Nguyên liệu',
        unit: srcP?.unit || 'kg',
        qty: q,
        targetProductId: targetProdId,
        targetProductName: tgtP?.displayName || tgtP?.name || 'Thành phẩm sơ chế',
        yieldQty: yQ,
        lossQty: computedPreprocessMetrics.lossQ,
        newTargetUnitCost: computedPreprocessMetrics.newUnitCost,
        costImpact: Math.round(computedPreprocessMetrics.lossQ * (Number(srcP?.cost) || 0)),
        reason: `Sơ chế ${q} ${srcP?.unit || ''} ${srcP?.name || ''} - ${yQ} ${tgtP?.unit || ''} ${tgtP?.name || ''} (Hao ${computedPreprocessMetrics.lossQ})`,
      });
    } else {
      const alive = Number(tankAliveQty) || 0;
      const weak = Number(tankWeakQty) || 0;
      const survivalPct = alive + weak > 0 ? Math.round((alive / (alive + weak)) * 100) : 100;
      setConfirmSaveAdj({
        entryType: 'loss',
        productId: sourceProdId,
        productName: srcP?.displayName || srcP?.name || 'Sản phẩm',
        unit: srcP?.unit || 'kg',
        qty: q,
        costImpact: Math.round(q * (Number(srcP?.cost) || 0)),
        tankName,
        survivalRatePct: survivalPct,
        reason: `${lossReason}${tankName ? ` • ${tankName} (Tỷ lệ sống ${survivalPct}%)` : ''}`,
      });
    }
  };

  const handleSaveMorningPrices = async () => {
    const entries = Object.entries(priceEdits);
    if (entries.length === 0) {
      onToast?.('Chưa có thay đổi giá nào cần lưu.', 'info');
      return;
    }
    setSaving(true);
    try {
      const patched = [];
      for (const [pid, patch] of entries) {
        const prod = productsById.get(pid);
        if (!prod) continue;
        const nextPrice =
          patch.price !== undefined ? Math.max(0, Math.round(Number(patch.price) || 0)) : prod.price;
        const nextWholesale =
          patch.wholesalePrice !== undefined
            ? Math.max(0, Math.round(Number(patch.wholesalePrice) || 0))
            : prod.wholesalePrice;
        if (!isDemoMode && wsId) {
          await setDoc(
            doc(db, 'webapp_workspaces', wsId, 'products', pid),
            {
              price: nextPrice,
              ...(nextWholesale !== undefined ? { wholesalePrice: nextWholesale } : {}),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
        patched.push({
          ...prod,
          price: nextPrice,
          ...(nextWholesale !== undefined ? { wholesalePrice: nextWholesale } : {}),
        });
      }
      if (patched.length > 0) onLocalProductsPatch?.(patched);
      setPriceEdits({});
      onToast?.(`Đã cập nhật Thời giá buổi sáng cho ${patched.length} mặt hàng`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu bảng thời giá.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const sellableProducts = useMemo(
    () => (products || []).filter((p) => p && !p.isMaterial && p.active !== false),
    [products]
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* 1-Row Sticky Header */}
      <header className="sm:sticky sm:top-0 z-30 shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 min-w-0">
          <Scale className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
          <span className="text-sm font-bold text-slate-900 truncate">
            {preset?.moduleLabels?.weight_pricing || 'Sơ chế, Hao hụt & Thời giá'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã ADJ-, sản phẩm..."
              className="h-9 pl-8 pr-3 w-44 sm:w-52 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          {activeTab === 'morning_prices' ? (
            <button
              type="button"
              disabled={saving || Object.keys(priceEdits).length === 0}
              onClick={handleSaveMorningPrices}
              className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Lưu Bảng Thời giá ({Object.keys(priceEdits).length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAdjustmentDrawer(activeTab === 'preprocess' ? 'preprocess' : 'loss')}
              className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{activeTab === 'preprocess' ? 'Lập phiếu Sơ chế' : 'Ghi nhận Hao hụt'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Flat Divider 4-KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white">
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Phiếu sơ chế / Pha lóc</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{kpiStats.prepCount} phiếu</div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Phiếu hao hụt / Chết bể</div>
          <div className="text-sm font-bold text-amber-700 tabular-nums mt-0.5">{kpiStats.lossCount} phiếu</div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Tổng lượng điều chỉnh</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{kpiStats.totalQty} ĐV</div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Giá trị hao hụt (Giá vốn)</div>
          <div className="text-sm font-bold text-rose-600 tabular-nums mt-0.5">{formatVnd(kpiStats.totalImpact)}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 flex items-center gap-6 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('preprocess')}
          className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
            activeTab === 'preprocess'
              ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Sơ chế &amp; Pha lóc
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('loss')}
          className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
            activeTab === 'loss'
              ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Hao hụt tự nhiên / Chết bể / Hoa héo
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('morning_prices')}
          className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
            activeTab === 'morning_prices'
              ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Bảng Thời giá Buổi sáng ({sellableProducts.length})
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto fdl-thin-scroll bg-white">
        {activeTab !== 'morning_prices' ? (
          <>
            <div className="hidden md:block">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Mã phiếu</th>
                    <th className="py-2.5 px-3">Loại nghiệp vụ</th>
                    <th className="py-2.5 px-3">Sản phẩm gốc</th>
                    <th className="py-2.5 px-3 text-right">SL xuất / hao</th>
                    <th className="py-2.5 px-3">Thành phẩm / Lý do</th>
                    <th className="py-2.5 px-4 text-right">Giá trị vốn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAdjustments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500 font-light">
                        Chưa có phiếu ghi nhận nào trong mục này.
                      </td>
                    </tr>
                  ) : (
                    filteredAdjustments.map((adj) => (
                      <tr key={adj.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          <div>{adj.id}</div>
                          <div className="text-[11px] font-light text-slate-500">{adj.dateStr || adj.date}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-medium text-slate-800">
                            {adj.entryType === 'preprocess'
                              ? 'Sơ chế / Pha lóc'
                              : adj.entryType === 'lot_scrap'
                              ? 'Xuất hủy lô'
                              : 'Hao hụt tự nhiên'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{adj.productName}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold">
                          {adj.qty} {adj.unit || ''}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{adj.reason}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-rose-600 font-semibold">
                          {formatVnd(adj.costImpact || 0)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <MobileListView
              isEmpty={filteredAdjustments.length === 0}
              emptyText="Chưa có phiếu ghi nhận nào."
            >
              {filteredAdjustments.map((adj) => (
                <MobileListRow
                  key={adj.id}
                  title={adj.productName}
                  rightTop={`${adj.qty} ${adj.unit || ''}`}
                  subtitle={`${adj.id} • ${adj.dateStr || ''}`}
                  rightBottom={<span className="text-rose-600">{formatVnd(adj.costImpact || 0)}</span>}
                  footer={<div className="text-[11px] text-slate-600">{adj.reason}</div>}
                />
              ))}
            </MobileListView>
          </>
        ) : (
          <div className="p-4 xl:p-5 space-y-3">
            <div className="border-l-2 border-[var(--fdl-primary)] pl-3 text-xs text-slate-700">
              Sửa nhanh <strong>Giá bán lẻ / Giá sỉ</strong> hàng loạt cho hải sản, rau củ, vàng bạc mỗi sáng trong 1 bảng duy nhất.
            </div>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Sản phẩm</th>
                    <th className="py-2.5 px-3">ĐVT</th>
                    <th className="py-2.5 px-3 text-right">Tồn hiện tại</th>
                    <th className="py-2.5 px-3 text-right">Giá vốn</th>
                    <th className="py-2.5 px-3 text-right">Giá bán lẻ hôm nay</th>
                    <th className="py-2.5 px-4 text-right">Giá sỉ nhà hàng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {sellableProducts
                    .filter((p) => !query.trim() || String(p.name || '').toLowerCase().includes(query.trim().toLowerCase()))
                    .map((p) => {
                      const edit = priceEdits[p.id] || {};
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-4 font-semibold text-slate-900">{p.displayName || p.name}</td>
                          <td className="py-2 px-3 text-slate-600">{p.unit || 'kg'}</td>
                          <td className="py-2 px-3 text-right tabular-nums">{Number(p.stock) || 0}</td>
                          <td className="py-2 px-3 text-right tabular-nums text-slate-600">{formatVnd(p.cost || 0)}</td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min="0"
                              value={edit.price !== undefined ? edit.price : p.price ?? 0}
                              onChange={(e) =>
                                setPriceEdits((prev) => ({
                                  ...prev,
                                  [p.id]: { ...prev[p.id], price: e.target.value },
                                }))
                              }
                              className="w-32 h-8 px-2.5 rounded border border-slate-200 text-right tabular-nums font-bold text-base lg:text-xs"
                            />
                          </td>
                          <td className="py-2 px-4 text-right">
                            <input
                              type="number"
                              min="0"
                              value={edit.wholesalePrice !== undefined ? edit.wholesalePrice : p.wholesalePrice ?? p.price ?? 0}
                              onChange={(e) =>
                                setPriceEdits((prev) => ({
                                  ...prev,
                                  [p.id]: { ...prev[p.id], wholesalePrice: e.target.value },
                                }))
                              }
                              className="w-32 h-8 px-2.5 rounded border border-slate-200 text-right tabular-nums text-base lg:text-xs"
                            />
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Preprocess / Loss SideDrawer */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={drawerType === 'preprocess' ? 'Phiếu Sơ chế & Pha lóc (ADJ-)' : 'Phiếu Hao hụt / Tỷ lệ Sống Chết Bể (ADJ-)'}
        subtitle="Tự động trừ tồn kho gốc, cộng thành phẩm sơ chế và tính lại giá vốn sau hao hụt"
        widthClass="max-w-lg"
        onSubmit={handleSubmitDrawer}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
            >
              {saving ? 'Đang lưu...' : 'Tiếp tục & Xác nhận'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              {drawerType === 'preprocess' ? 'Nguyên liệu / Hàng gốc đưa vào sơ chế' : 'Sản phẩm bị hao hụt'}
            </label>
            <SaasSelect
              size="md"
              value={sourceProdId}
              onChange={setSourceProdId}
              options={productOptions}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              {drawerType === 'preprocess' ? `Số lượng xuất sơ chế (${sourceProduct?.unit || 'kg'})` : `Số lượng hao hụt (${sourceProduct?.unit || 'kg'})`}
            </label>
            <input
              type="number"
              min="0.01"
              step="any"
              value={sourceQty}
              onChange={(e) => setSourceQty(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>

          {drawerType === 'preprocess' ? (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Thành phẩm thu được sau sơ chế (VD: Cá Phi-lê)
                </label>
                <SaasSelect
                  size="md"
                  value={targetProdId}
                  onChange={setTargetProdId}
                  options={productOptions}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Sản lượng thu hồi ({targetProduct?.unit || 'kg'})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={yieldQty}
                    onChange={(e) => setYieldQty(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Phí công sơ chế / Đá ướp
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={extraPreprocessCost}
                    onChange={(e) => setExtraPreprocessCost(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Tỷ lệ thu hồi / Hao hụt</span>
                  <strong className="tabular-nums">
                    {computedPreprocessMetrics.yieldPct}% (Hao {computedPreprocessMetrics.lossQ} {sourceProduct?.unit || ''})
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Giá vốn mới sau sơ chế / 1 {targetProduct?.unit || 'kg'}</span>
                  <strong className="text-[var(--fdl-primary-text)] tabular-nums">
                    {formatVnd(computedPreprocessMetrics.newUnitCost)}
                  </strong>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2.5 border-l-2 border-[var(--fdl-primary)] pl-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Bể / Khu vực</label>
                  <input
                    type="text"
                    value={tankName}
                    onChange={(e) => setTankName(e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Còn sống</label>
                  <input
                    type="number"
                    min="0"
                    value={tankAliveQty}
                    onChange={(e) => setTankAliveQty(e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Ngộp / Yếu</label>
                  <input
                    type="number"
                    min="0"
                    value={tankWeakQty}
                    onChange={(e) => setTankWeakQty(e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Lý do hao hụt</label>
                <SaasSelect
                  size="md"
                  value={lossReason}
                  onChange={setLossReason}
                  options={[
                    'Hao hụt ngót nước / Sơ chế',
                    'Hải sản chết bể / Chuyển thanh lý ngộp',
                    'Hoa héo / Rau củ hỏng cuối ngày',
                    'Bay hơi chiết tách / Bể vỡ',
                  ]}
                />
              </div>
            </>
          )}
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirmSaveAdj)}
        tone="primary"
        title="Xác nhận ghi nhận phiếu Sơ chế / Hao hụt?"
        description={confirmSaveAdj?.reason || ''}
        confirmLabel="Xác nhận cập nhật kho"
        onConfirm={() => {
          if (confirmSaveAdj) executeAdjustmentSave(confirmSaveAdj);
        }}
        onClose={() => setConfirmSaveAdj(null)}
      />
    </div>
  );
}
