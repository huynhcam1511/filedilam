import React, { useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Barcode,
  Boxes,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Scissors,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import ConfirmDialog from '../components/ConfirmDialog';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { translateAppError } from '../services/errorMessages';
import {
  generateVariantMatrix,
  hasTrackedVariantStocks,
  sumVariantStocks,
} from '../services/inventoryLots';
import { generateRecordId, saveProductVariantsTransaction } from '../services/posStore';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

const UNIT_CONVERSION_PRESETS = [
  {
    id: 'fmcg_24',
    label: '1 Thùng = 6 Lốc = 24 Lon',
    items: [
      { level: 1, unitName: 'Lon', factor: 1, barcode: '', price: 0 },
      { level: 2, unitName: 'Lốc (4 Lon)', factor: 4, barcode: '', price: 0 },
      { level: 3, unitName: 'Thùng (24 Lon)', factor: 24, barcode: '', price: 0 },
    ],
  },
  {
    id: 'pharma_100',
    label: '1 Hộp = 10 Vỉ = 100 Viên',
    items: [
      { level: 1, unitName: 'Viên', factor: 1, barcode: '', price: 0 },
      { level: 2, unitName: 'Vỉ (10 Viên)', factor: 10, barcode: '', price: 0 },
      { level: 3, unitName: 'Hộp (100 Viên)', factor: 100, barcode: '', price: 0 },
    ],
  },
  {
    id: 'agri_50',
    label: '1 Bao 50kg = 50 Kg',
    items: [
      { level: 1, unitName: 'Kg lẻ', factor: 1, barcode: '', price: 0 },
      { level: 2, unitName: 'Nửa bao (25kg)', factor: 25, barcode: '', price: 0 },
      { level: 3, unitName: 'Bao (50kg)', factor: 50, barcode: '', price: 0 },
    ],
  },
  {
    id: 'tile_144',
    label: '1 Hộp gạch = 1.44 m²',
    items: [
      { level: 1, unitName: 'm²', factor: 1, barcode: '', price: 0 },
      { level: 2, unitName: 'Hộp (1.44 m²)', factor: 1.44, barcode: '', price: 0 },
    ],
  },
];

function computeEan13Checksum(digits12) {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const d = Number(digits12[i]) || 0;
    sum += i % 2 === 0 ? d : d * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${digits12}${check}`;
}

function makeAutoBarcode(seedNum = 1) {
  const body = String(100000000 + ((Date.now() + seedNum * 97) % 899999999)).slice(0, 9);
  return computeEan13Checksum(`893${body}`);
}

export default function VariantsMatrixPage({
  wsId = '',
  isDemoMode = false,
  preset = null,
  products = [],
  onLocalProductsPatch,
  onToast,
}) {
  const sellableProducts = useMemo(
    () => (products || []).filter((p) => p && !p.isMaterial && p.active !== false),
    [products]
  );

  const [selectedProductId, setSelectedProductId] = useState(
    () => sellableProducts.find((p) => Array.isArray(p.variants) && p.variants.length > 0)?.id || sellableProducts[0]?.id || ''
  );
  const [subTab, setSubTab] = useState('matrix'); // 'matrix' | 'units' | 'fabric' | 'labels'
  const [searchQuery, setSearchQuery] = useState('');

  // Matrix generator inputs
  const [sizesInput, setSizesInput] = useState('S, M, L, XL');
  const [colorsInput, setColorsInput] = useState('Đen, Trắng, Kem, Xanh');
  const [materialInput, setMaterialInput] = useState('');
  const [variantsDraft, setVariantsDraft] = useState([]);
  const [unitConversionsDraft, setUnitConversionsDraft] = useState([]);
  const [fabricRollsDraft, setFabricRollsDraft] = useState([]);
  const [testerStockDraft, setTesterStockDraft] = useState('0');
  const [saving, setSaving] = useState(false);

  // Label printing tray state
  const [labelSize, setLabelSize] = useState('35x22'); // '35x22' | '50x30'
  const [labelStyle, setLabelStyle] = useState('hangtag'); // 'hangtag' | 'shelf' | 'sublabel'
  const [subLabelOrigin, setSubLabelOrigin] = useState('Nhập khẩu chính hãng • Bảo quản nơi khô ráo');
  const [subLabelDistributor, setSubLabelDistributor] = useState('PP bởi Cửa hàng đối tác');
  const [labelPreviewOpen, setLabelPreviewOpen] = useState(false);

  // Confirm delete variant
  const [confirmRemoveIdx, setConfirmRemoveIdx] = useState(null);

  const selectedProduct = useMemo(
    () => sellableProducts.find((p) => p.id === selectedProductId) || sellableProducts[0] || null,
    [sellableProducts, selectedProductId]
  );

  useEffect(() => {
    if (!selectedProduct) return;
    setVariantsDraft(
      Array.isArray(selectedProduct.variants)
        ? selectedProduct.variants.map((v) => ({ ...v }))
        : []
    );
    setUnitConversionsDraft(
      Array.isArray(selectedProduct.unitConversions)
        ? selectedProduct.unitConversions.map((u) => ({ ...u }))
        : []
    );
    setFabricRollsDraft(
      Array.isArray(selectedProduct.fabricRolls)
        ? selectedProduct.fabricRolls.map((r) => ({ ...r }))
        : []
    );
    setTesterStockDraft(String(Number(selectedProduct.testerStock) || 0));
  }, [selectedProduct?.id]);

  const productOptions = useMemo(() => {
    if (sellableProducts.length === 0) return [{ value: '', label: 'Chưa có sản phẩm' }];
    return sellableProducts.map((p) => {
      const vCnt = Array.isArray(p.variants) ? p.variants.length : 0;
      return {
        value: p.id,
        label: `${p.displayName || p.name}${vCnt > 0 ? ` (${vCnt} biến thể)` : ''}`,
      };
    });
  }, [sellableProducts]);

  const filteredVariants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return variantsDraft
      .map((v, idx) => ({ v, idx }))
      .filter(({ v }) => {
        if (!q) return true;
        return (
          String(v.name || '').toLowerCase().includes(q) ||
          String(v.sku || '').toLowerCase().includes(q) ||
          String(v.barcode || '').toLowerCase().includes(q) ||
          String(v.size || '').toLowerCase().includes(q) ||
          String(v.color || '').toLowerCase().includes(q) ||
          String(v.materialTone || '').toLowerCase().includes(q)
        );
      });
  }, [variantsDraft, searchQuery]);

  const totalVariantStock = useMemo(() => sumVariantStocks(variantsDraft), [variantsDraft]);
  const totalFabricMeters = useMemo(
    () => fabricRollsDraft.reduce((s, r) => s + Math.max(0, Number(r.remainMeters ?? r.meters) || 0), 0),
    [fabricRollsDraft]
  );

  const handleGenerateMatrix = () => {
    if (!selectedProduct) return;
    const matTokens = String(materialInput || '')
      .split(/[,;\n/|]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const baseMatrix = generateVariantMatrix({
      sizes: sizesInput,
      colors: colorsInput,
      basePrice: Number(selectedProduct.price) || 0,
      baseCost: Number(selectedProduct.cost) || 0,
      baseSku: selectedProduct.sku || selectedProduct.id || 'SKU',
      existingVariants: variantsDraft,
    });

    let finalMatrix = baseMatrix;
    if (matTokens.length > 0) {
      finalMatrix = [];
      let seq = 1;
      baseMatrix.forEach((v) => {
        matTokens.forEach((mat) => {
          const matCode = mat.replace(/\s+/g, '').toUpperCase().slice(0, 6);
          const fullName = [v.size, v.color, mat].filter(Boolean).join(' / ');
          const existingMatch = variantsDraft.find(
            (ev) => String(ev.name || '').toLowerCase() === fullName.toLowerCase()
          );
          finalMatrix.push({
            ...v,
            id: existingMatch?.id || generateRecordId('VAR'),
            name: fullName,
            materialTone: mat,
            sku: existingMatch?.sku || `${v.sku || selectedProduct.id}-${matCode}`,
            barcode: existingMatch?.barcode || makeAutoBarcode(seq++),
            stock: existingMatch?.stock ?? v.stock ?? 0,
          });
        });
      });
    } else {
      finalMatrix = baseMatrix.map((v, i) => ({
        ...v,
        barcode: v.barcode || makeAutoBarcode(i + 1),
      }));
    }

    setVariantsDraft(finalMatrix);
    onToast?.(`Đã tạo ma trận ${finalMatrix.length} SKU cho ${selectedProduct.name}`, 'success');
  };

  const handleAutoGenerateBarcodes = () => {
    setVariantsDraft((prev) =>
      prev.map((v, idx) => ({
        ...v,
        barcode: v.barcode && String(v.barcode).trim() ? v.barcode : makeAutoBarcode(idx + 1),
        sku:
          v.sku && String(v.sku).trim()
            ? v.sku
            : `${selectedProduct?.id || 'SKU'}-${String(idx + 1).padStart(2, '0')}`,
      }))
    );
    onToast?.('Đã tự động sinh mã vạch EAN-13 cho các biến thể còn trống', 'success');
  };

  const handleSaveAll = async () => {
    if (!selectedProduct) return;
    setSaving(true);
    try {
      const cleanUnits = unitConversionsDraft
        .filter((u) => String(u.unitName || '').trim() && Number(u.factor) > 0)
        .map((u, idx) => ({
          level: idx + 1,
          unitName: String(u.unitName || '').trim(),
          factor: Math.round(Number(u.factor) * 10000) / 10000,
          barcode: String(u.barcode || '').trim(),
          price: Math.max(0, Math.round(Number(u.price) || 0)),
        }));

      const res = await saveProductVariantsTransaction({
        wsId,
        productId: selectedProduct.id,
        variants: variantsDraft,
        unitConversions: cleanUnits,
        isDemoMode,
      });

      const extraPatch = {
        fabricRolls: fabricRollsDraft,
        testerStock: Math.max(0, Number(testerStockDraft) || 0),
      };
      if (!isDemoMode && wsId) {
        await setDoc(
          doc(db, 'webapp_workspaces', wsId, 'products', selectedProduct.id),
          { ...extraPatch, updatedAt: serverTimestamp() },
          { merge: true }
        );
      }

      onLocalProductsPatch?.([
        {
          ...selectedProduct,
          ...res,
          ...extraPatch,
        },
      ]);
      onToast?.(`Đã lưu cấu hình biến thể & quy đổi cho ${selectedProduct.name}`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu biến thể sản phẩm.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddFabricRoll = () => {
    const nextNo = String(fabricRollsDraft.length + 1).padStart(2, '0');
    setFabricRollsDraft((prev) => [
      ...prev,
      {
        id: `ROLL-${Date.now().toString().slice(-5)}`,
        rollCode: `Cây #${nextNo}`,
        color: colorsInput.split(',')[0]?.trim() || 'Mặc định',
        initialMeters: 50,
        remainMeters: 50,
        weightKg: 12.5,
        status: 'active',
      },
    ]);
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* 1-Row Sticky Toolbar */}
      <header className="sm:sticky sm:top-0 z-30 shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
          <span className="text-sm font-bold text-slate-900 truncate">
            {preset?.moduleLabels?.variants_matrix || 'Biến thể Size/Màu & Quy đổi ĐVT'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-60 sm:w-72">
            <SaasSelect
              size="md"
              value={selectedProduct?.id || ''}
              onChange={setSelectedProductId}
              options={productOptions}
            />
          </div>
          <button
            type="button"
            onClick={() => setLabelPreviewOpen(true)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In tem 35×22 / 50×30</span>
          </button>
          <button
            type="button"
            disabled={saving || !selectedProduct}
            onClick={handleSaveAll}
            className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
          </button>
        </div>
      </header>

      {/* Flat Divider 4-KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white">
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Tổng SKU biến thể</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{variantsDraft.length} SKU</div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Tổng tồn biến thể (Bán)</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
            {hasTrackedVariantStocks(variantsDraft) ? totalVariantStock : Number(selectedProduct?.stock) || 0}{' '}
            {selectedProduct?.unit || ''}
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Hàng Test tại quầy (Tester)</div>
          <div className="text-sm font-bold text-amber-700 tabular-nums mt-0.5">
            {Number(testerStockDraft) || 0} mẫu thử
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Cấp quy đổi &amp; Vải cây</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
            {unitConversionsDraft.length} ĐVT &bull; {totalFabricMeters.toFixed(1)}m vải
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 flex items-center gap-5 overflow-x-auto no-scrollbar">
        {[
          { id: 'matrix', label: `Ma trận Size × Màu (${variantsDraft.length})` },
          { id: 'units', label: `Quy đổi 3 cấp ĐVT (${unitConversionsDraft.length})` },
          ...(['fashion', 'textile_garment', 'beauty_cosmetics'].includes(String(preset?.id || ''))
            ? [{ id: 'fabric', label: `Vải cây & Hàng Tester (${fabricRollsDraft.length})` }]
            : []),
          { id: 'labels', label: 'Khay In Tem Mác & Tem Phụ' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
              subTab === t.id
                ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto fdl-thin-scroll bg-white p-4 xl:p-5 space-y-4">
        {subTab === 'matrix' && (
          <>
            {/* Matrix Generator Controls */}
            <div className="border border-slate-200 rounded-lg p-4 bg-white space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-xs font-bold text-slate-900">Tạo nhanh Ma trận Size × Màu × Chất liệu/Dung tích</div>
                  <div className="text-[11px] font-light text-slate-600">
                    Sinh hàng loạt 20–50 SKU trong 1 lần bấm, giữ nguyên tồn kho các mã đang có
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoGenerateBarcodes}
                    className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
                  >
                    <Barcode className="w-3.5 h-3.5" />
                    <span>Sinh Barcode tự động</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateMatrix}
                    className="h-8 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Tạo ma trận SKU</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Size / Dung tích (cách bằng dấu phẩy)
                  </label>
                  <input
                    type="text"
                    value={sizesInput}
                    onChange={(e) => setSizesInput(e.target.value)}
                    placeholder="S, M, L, XL hoặc 30ml, 50ml, 100ml"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Màu sắc / Tông màu
                  </label>
                  <input
                    type="text"
                    value={colorsInput}
                    onChange={(e) => setColorsInput(e.target.value)}
                    placeholder="Đen, Trắng, Đỏ đất"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Chất liệu / Thuộc tính thứ 3
                  </label>
                  <input
                    type="text"
                    value={materialInput}
                    onChange={(e) => setMaterialInput(e.target.value)}
                    placeholder="Cotton, Linen hoặc để trống"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tìm trong ma trận</label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Lọc size, màu, barcode..."
                      className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 text-base lg:text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Matrix Table */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    <tr>
                      <th className="py-2.5 px-3">Biến thể (Size / Màu)</th>
                      <th className="py-2.5 px-3">Mã SKU</th>
                      <th className="py-2.5 px-3">Barcode (EAN-13)</th>
                      <th className="py-2.5 px-3 text-right">Giá bán</th>
                      <th className="py-2.5 px-3 text-right">Giá vốn</th>
                      <th className="py-2.5 px-3 text-right">Tồn kho</th>
                      <th className="py-2.5 px-3 text-right">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredVariants.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500 font-light">
                          Chưa có biến thể. Nhập Size &amp; Màu rồi bấm &ldquo;Tạo ma trận SKU&rdquo;.
                        </td>
                      </tr>
                    ) : (
                      filteredVariants.map(({ v, idx }) => (
                        <tr key={v.id || idx} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={v.name || ''}
                              onChange={(e) =>
                                setVariantsDraft((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it))
                                )
                              }
                              className="w-full h-8 px-2 rounded border border-slate-200 font-semibold text-slate-900 text-base lg:text-xs"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={v.sku || ''}
                              onChange={(e) =>
                                setVariantsDraft((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, sku: e.target.value } : it))
                                )
                              }
                              className="w-36 h-8 px-2 rounded border border-slate-200 font-mono text-base lg:text-xs"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={v.barcode || ''}
                              onChange={(e) =>
                                setVariantsDraft((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, barcode: e.target.value } : it))
                                )
                              }
                              className="w-36 h-8 px-2 rounded border border-slate-200 font-mono text-base lg:text-xs"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min="0"
                              value={v.price ?? 0}
                              onChange={(e) =>
                                setVariantsDraft((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, price: Math.max(0, Number(e.target.value) || 0) } : it))
                                )
                              }
                              className="w-28 h-8 px-2 rounded border border-slate-200 text-right tabular-nums text-base lg:text-xs"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min="0"
                              value={v.cost ?? 0}
                              onChange={(e) =>
                                setVariantsDraft((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, cost: Math.max(0, Number(e.target.value) || 0) } : it))
                                )
                              }
                              className="w-24 h-8 px-2 rounded border border-slate-200 text-right tabular-nums text-base lg:text-xs"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={v.stock ?? 0}
                              onChange={(e) =>
                                setVariantsDraft((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, stock: Math.max(0, Number(e.target.value) || 0) } : it))
                                )
                              }
                              className="w-20 h-8 px-2 rounded border border-slate-200 text-right tabular-nums font-bold text-base lg:text-xs"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveIdx(idx)}
                              className="h-8 w-8 rounded inline-flex items-center justify-center text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <MobileListView
                isEmpty={filteredVariants.length === 0}
                emptyText="Chưa có biến thể. Bấm Tạo ma trận SKU ở trên."
              >
                {filteredVariants.map(({ v, idx }) => (
                  <MobileListRow
                    key={v.id || idx}
                    title={v.name || 'Biến thể'}
                    rightTop={`Tồn: ${v.stock ?? 0}`}
                    subtitle={`SKU: ${v.sku || '—'} • ${formatVnd(v.price ?? 0)}`}
                    footer={
                      <div className="w-full grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={v.price ?? 0}
                          onChange={(e) =>
                            setVariantsDraft((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, price: Math.max(0, Number(e.target.value) || 0) } : it))
                            )
                          }
                          className="h-8 px-2 rounded border border-slate-200 text-base lg:text-xs tabular-nums"
                        />
                        <input
                          type="number"
                          value={v.stock ?? 0}
                          onChange={(e) =>
                            setVariantsDraft((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, stock: Math.max(0, Number(e.target.value) || 0) } : it))
                            )
                          }
                          className="h-8 px-2 rounded border border-slate-200 text-base lg:text-xs tabular-nums"
                        />
                      </div>
                    }
                  />
                ))}
              </MobileListView>
            </div>
          </>
        )}

        {subTab === 'units' && (
          <div className="space-y-4">
            <div className="border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-xs font-bold text-slate-900">Quy đổi 3 Cấp Đơn vị tính (trừ chung 1 tồn kho gốc)</div>
                  <div className="text-[11px] font-light text-slate-600">
                    Ví dụ: 1 Thùng = 6 Lốc = 24 Lon, hoặc 1 Hộp = 10 Vỉ = 100 Viên, hoặc 1 Hộp gạch = 1.44 m²
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setUnitConversionsDraft((prev) => [
                      ...prev,
                      {
                        level: prev.length + 1,
                        unitName: '',
                        factor: 1,
                        barcode: makeAutoBarcode(prev.length + 10),
                        price: Number(selectedProduct?.price) || 0,
                      },
                    ])
                  }
                  className="h-8 px-3 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm cấp ĐVT
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {UNIT_CONVERSION_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      const baseP = Number(selectedProduct?.price) || 10000;
                      setUnitConversionsDraft(
                        p.items.map((it, idx) => ({
                          ...it,
                          barcode: makeAutoBarcode(idx + 50),
                          price: Math.round(baseP * it.factor),
                        }))
                      );
                      onToast?.(`Đã áp mẫu quy đổi: ${p.label}`, 'info');
                    }}
                    className="h-7 px-2.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-slate-100 border-t border-slate-200">
                {unitConversionsDraft.length === 0 ? (
                  <div className="py-8 text-center text-xs font-light text-slate-500">
                    Chưa khai báo quy đổi đơn vị tính. Chọn nhanh 1 mẫu bên trên hoặc bấm &ldquo;Thêm cấp ĐVT&rdquo;.
                  </div>
                ) : (
                  unitConversionsDraft.map((u, idx) => (
                    <div key={idx} className="py-2.5 grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-3">
                        <label className="block text-[11px] text-slate-500 mb-0.5">Tên ĐVT cấp {idx + 1}</label>
                        <input
                          type="text"
                          value={u.unitName || ''}
                          onChange={(e) =>
                            setUnitConversionsDraft((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, unitName: e.target.value } : it))
                            )
                          }
                          placeholder="Viên / Vỉ / Hộp"
                          className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] text-slate-500 mb-0.5">Hệ số quy đổi</label>
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={u.factor ?? 1}
                          onChange={(e) =>
                            setUnitConversionsDraft((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, factor: Number(e.target.value) || 0 } : it))
                            )
                          }
                          className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                        />
                      </div>
                      <div className="col-span-3">
                        <label className="block text-[11px] text-slate-500 mb-0.5">Giá bán theo ĐVT</label>
                        <input
                          type="number"
                          min="0"
                          value={u.price ?? 0}
                          onChange={(e) =>
                            setUnitConversionsDraft((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, price: Number(e.target.value) || 0 } : it))
                            )
                          }
                          className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                        />
                      </div>
                      <div className="col-span-3">
                        <label className="block text-[11px] text-slate-500 mb-0.5">Barcode riêng</label>
                        <input
                          type="text"
                          value={u.barcode || ''}
                          onChange={(e) =>
                            setUnitConversionsDraft((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, barcode: e.target.value } : it))
                            )
                          }
                          className="w-full h-8 px-2.5 rounded-lg border border-slate-200 font-mono text-base lg:text-xs"
                        />
                      </div>
                      <div className="col-span-1 pt-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setUnitConversionsDraft((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="h-8 w-8 rounded inline-flex items-center justify-center text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {subTab === 'fabric' && (
          <div className="space-y-4">
            {/* Tester vs Sale stock separation */}
            <div className="border border-slate-200 rounded-lg p-4 flex items-center justify-between gap-4 flex-wrap">
              <div>
                <div className="text-xs font-bold text-slate-900">Tách tồn kho Hàng bán vs Hàng Mở nắp dùng thử (Tester)</div>
                <div className="text-[11px] font-light text-slate-600">
                  Số lượng Tester trưng bày tại quầy sẽ tách khỏi tồn bán để không sai lệch giá vốn bán lẻ
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-700">SL Tester tại quầy:</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={testerStockDraft}
                  onChange={(e) => setTesterStockDraft(e.target.value)}
                  className="w-24 h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs text-right tabular-nums font-semibold"
                />
              </div>
            </div>

            {/* Fabric Rolls Tracking */}
            <div className="border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">Quản lý Vải Cây theo Mã Cây (Mét / Kg)</div>
                  <div className="text-[11px] font-light text-slate-600">
                    Theo dõi từng cây vải (VD: Cây #01: 48.5m / 12.2kg) và phần vải khúc đầu cây
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddFabricRoll}
                  className="h-8 px-3 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm cây vải
                </button>
              </div>

              <div className="divide-y divide-slate-100 border-t border-slate-200">
                {fabricRollsDraft.length === 0 ? (
                  <div className="py-8 text-center text-xs font-light text-slate-500">
                    Chưa có mã cây vải nào. Bấm &ldquo;Thêm cây vải&rdquo; để nhập số mét và số kg từng cây.
                  </div>
                ) : (
                  fabricRollsDraft.map((roll, idx) => (
                    <div key={roll.id || idx} className="py-2.5 grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={roll.rollCode || ''}
                        onChange={(e) =>
                          setFabricRollsDraft((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, rollCode: e.target.value } : r))
                          )
                        }
                        placeholder="Cây #01"
                        className="col-span-3 h-8 px-2.5 rounded-lg border border-slate-200 font-semibold text-base lg:text-xs"
                      />
                      <input
                        type="text"
                        value={roll.color || ''}
                        onChange={(e) =>
                          setFabricRollsDraft((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, color: e.target.value } : r))
                          )
                        }
                        placeholder="Màu vải"
                        className="col-span-3 h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
                      />
                      <div className="col-span-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={roll.remainMeters ?? 0}
                          onChange={(e) =>
                            setFabricRollsDraft((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, remainMeters: Number(e.target.value) || 0 } : r))
                            )
                          }
                          className="w-full h-8 px-2 rounded-lg border border-slate-200 text-right tabular-nums text-base lg:text-xs"
                        />
                        <div className="text-[11px] text-slate-500 text-right">Mét còn</div>
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={roll.weightKg ?? 0}
                          onChange={(e) =>
                            setFabricRollsDraft((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, weightKg: Number(e.target.value) || 0 } : r))
                            )
                          }
                          className="w-full h-8 px-2 rounded-lg border border-slate-200 text-right tabular-nums text-base lg:text-xs"
                        />
                        <div className="text-[11px] text-slate-500 text-right">Kg</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFabricRollsDraft((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-2 h-8 text-rose-600 hover:bg-rose-50 rounded text-xs font-medium"
                      >
                        Xóa cây
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {subTab === 'labels' && (
          <div className="border border-slate-200 rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="text-xs font-bold text-slate-900">Khay In Tem Nhãn (35×22mm / 50×30mm)</div>
                <div className="text-[11px] font-light text-slate-600">
                  Hỗ trợ tem giá kệ siêu thị, hangtag Size+Màu+Barcode thời trang và tem phụ tiếng Việt mỹ phẩm
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLabelPreviewOpen(true)}
                className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Mở khay xem &amp; in tem
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Khổ tem in</label>
                <SaasSelect
                  size="md"
                  value={labelSize}
                  onChange={setLabelSize}
                  options={[
                    { value: '35x22', label: 'Tem đôi / Tem mác 35×22mm' },
                    { value: '50x30', label: 'Tem kệ / Tem phụ 50×30mm' },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Mẫu nội dung tem</label>
                <SaasSelect
                  size="md"
                  value={labelStyle}
                  onChange={setLabelStyle}
                  options={[
                    { value: 'hangtag', label: 'Hangtag (Tên + Size/Màu + Barcode + Giá)' },
                    { value: 'shelf', label: 'Tem giá kệ (Tên SP + ĐVT + Giá lớn)' },
                    { value: 'sublabel', label: 'Tem phụ tiếng Việt (Xuất xứ + PP)' },
                  ]}
                />
              </div>
            </div>

            {labelStyle === 'sublabel' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Thông tin xuất xứ / Bảo quản</label>
                  <input
                    type="text"
                    value={subLabelOrigin}
                    onChange={(e) => setSubLabelOrigin(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Đơn vị nhập khẩu / Phân phối</label>
                  <input
                    type="text"
                    value={subLabelDistributor}
                    onChange={(e) => setSubLabelDistributor(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Print Label Preview Dialog */}
      {labelPreviewOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setLabelPreviewOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between print:hidden">
              <div className="text-sm font-bold text-slate-900">
                Khay In Tem ({labelSize === '35x22' ? '35×22mm' : '50×30mm'}) &bull; {selectedProduct?.name || ''}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-8 px-3.5 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> In ngay
                </button>
                <button
                  type="button"
                  onClick={() => setLabelPreviewOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(variantsDraft.length > 0
                ? variantsDraft
                : [{ name: selectedProduct?.unit || 'Chuẩn', sku: selectedProduct?.id || 'SP', barcode: '8936001000017', price: selectedProduct?.price || 0 }]
              ).map((v, i) => (
                <div
                  key={v.id || i}
                  className={`border border-dashed border-slate-400 rounded p-2.5 text-center space-y-1 ${
                    labelSize === '50x30' ? 'min-h-[108px]' : 'min-h-[84px]'
                  }`}
                >
                  <div className="text-[11px] font-bold text-slate-900 truncate">
                    {selectedProduct?.displayName || selectedProduct?.name}
                  </div>
                  <div className="text-[11px] text-slate-700 truncate">{v.name}</div>
                  {labelStyle === 'sublabel' ? (
                    <div className="text-[11px] text-slate-600 leading-tight">
                      <div>{subLabelOrigin}</div>
                      <div>{subLabelDistributor}</div>
                    </div>
                  ) : (
                    <div className="font-mono text-[11px] tracking-wider text-slate-800">
                      *{v.barcode || v.sku || '893600000000'}*
                    </div>
                  )}
                  <div className="text-xs font-bold text-slate-900 tabular-nums">
                    {formatVnd(v.price ?? selectedProduct?.price ?? 0)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmRemoveIdx !== null}
        tone="danger"
        title="Xóa biến thể khỏi ma trận?"
        description="Biến thể này sẽ bị loại khỏi bảng cấu hình sau khi bạn bấm Lưu thay đổi."
        confirmLabel="Xóa biến thể"
        onConfirm={() => {
          if (confirmRemoveIdx !== null) {
            setVariantsDraft((prev) => prev.filter((_, i) => i !== confirmRemoveIdx));
          }
        }}
        onClose={() => setConfirmRemoveIdx(null)}
      />
    </div>
  );
}
