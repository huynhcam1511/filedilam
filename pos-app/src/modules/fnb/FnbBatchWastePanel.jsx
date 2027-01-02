import React, { useMemo, useState } from 'react';
import { Flame, Trash2 } from 'lucide-react';
import ConfirmDialog from '../../components/ConfirmDialog';
import SaasSelect from '../../components/SaaSSelect';
import { translateAppError } from '../../services/errorMessages';
import {
  createLossAdjustmentTransaction,
  generateRecordId,
  saveProductionOrderTransaction,
} from '../../services/posStore';
import { isSoftDeletedRecord } from '../../services/setupProgress';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

const EOD_WASTE_REASONS = [
  { value: 'Hủy mẻ trà / trân châu dư cuối ngày', label: 'Hủy mẻ trà / trân châu dư cuối ngày' },
  { value: 'Sữa tươi / kem béo hết hạn sử dụng', label: 'Sữa tươi / kem béo hết hạn sử dụng' },
  { value: 'Đổ vỡ / pha chế lỗi phải làm lại', label: 'Đổ vỡ / pha chế lỗi phải làm lại' },
];

export function FnbBatchWastePanel({
  user = null,
  wsId = '',
  isDemoMode = false,
  products = [],
  productionOrders = [],
  lossAdjustments = [],
  onLocalOrderSave,
  onLocalLossAdjustmentAdd,
  onLocalProductsPatch,
  onLogAudit,
  onToast,
}) {
  const [subTab, setSubTab] = useState('batch'); // 'batch' | 'waste'

  const activeProducts = useMemo(
    () => (Array.isArray(products) ? products : []).filter((p) => p && !isSoftDeletedRecord(p)),
    [products]
  );

  const semiFinishedCandidates = useMemo(() => {
    const semi = activeProducts.filter(
      (p) =>
        p.isSemiFinished ||
        String(p.id || '').toUpperCase().startsWith('SEM-') ||
        /trà nền|trà sữa nền|trân châu|kem cheese|nước đường|sốt|cốt/i.test(String(p.name || ''))
    );
    return semi.length > 0 ? semi : activeProducts.filter((p) => !p.isMaterial);
  }, [activeProducts]);

  const rawMaterialCandidates = useMemo(
    () =>
      activeProducts.filter(
        (p) =>
          p.isMaterial ||
          String(p.id || '').toUpperCase().startsWith('MAT-') ||
          p.isSemiFinished
      ),
    [activeProducts]
  );

  // Batch (MFG-) state
  const [batchProductId, setBatchProductId] = useState('');
  const [batchQty, setBatchQty] = useState(1);
  const [yieldFactor, setYieldFactor] = useState(10000);
  const [outputUnit, setOutputUnit] = useState('ml');
  const [batchNote, setBatchNote] = useState('');
  const [customMaterials, setCustomMaterials] = useState([]);
  const [confirmBatchOpen, setConfirmBatchOpen] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);

  const selectedBatchProduct = useMemo(() => {
    const tid = batchProductId || semiFinishedCandidates[0]?.id || '';
    return semiFinishedCandidates.find((p) => p.id === tid) || null;
  }, [batchProductId, semiFinishedCandidates]);

  const resolvedBatchMaterials = useMemo(() => {
    if (customMaterials.length > 0) return customMaterials;
    const recipe = Array.isArray(selectedBatchProduct?.recipe) ? selectedBatchProduct.recipe : [];
    const mult = Math.max(0.1, Number(batchQty) || 1);
    return recipe
      .map((r) => {
        const mat = activeProducts.find((p) => p.id === r.materialId);
        const perBatch = Number(r.qty) || 0;
        return {
          materialId: r.materialId,
          materialName: mat?.displayName || mat?.name || r.materialName || r.materialId,
          qtyNeeded: Math.round(perBatch * mult * 10000) / 10000,
          unitCost: Math.max(0, Number(mat?.cost) || 0),
          unit: mat?.unit || r.bomUnit || '',
        };
      })
      .filter((m) => m.materialId && m.qtyNeeded > 0);
  }, [customMaterials, selectedBatchProduct, batchQty, activeProducts]);

  // EOD Waste (ADJ-) state
  const [wasteProductId, setWasteProductId] = useState('');
  const [wasteQty, setWasteQty] = useState(1);
  const [wasteReason, setWasteReason] = useState(EOD_WASTE_REASONS[0].value);
  const [wasteCustomNote, setWasteCustomNote] = useState('');
  const [confirmWasteOpen, setConfirmWasteOpen] = useState(false);
  const [savingWaste, setSavingWaste] = useState(false);

  const selectedWasteProduct = useMemo(() => {
    const tid = wasteProductId || semiFinishedCandidates[0]?.id || activeProducts[0]?.id || '';
    return activeProducts.find((p) => p.id === tid) || null;
  }, [wasteProductId, semiFinishedCandidates, activeProducts]);

  const estimatedWasteCost = useMemo(() => {
    const unitCost = Math.max(0, Number(selectedWasteProduct?.cost) || 0);
    return Math.round((Number(wasteQty) || 0) * unitCost);
  }, [selectedWasteProduct, wasteQty]);

  const recentMfgOrders = useMemo(
    () =>
      (Array.isArray(productionOrders) ? productionOrders : [])
        .filter((o) => o && !isSoftDeletedRecord(o))
        .slice(0, 8),
    [productionOrders]
  );

  const recentWasteAdjustments = useMemo(
    () =>
      (Array.isArray(lossAdjustments) ? lossAdjustments : [])
        .filter((a) => a && !isSoftDeletedRecord(a) && (a.entryType === 'eod_waste' || a.entryType === 'loss'))
        .slice(0, 8),
    [lossAdjustments]
  );

  const handleApplyBatchPreset = (presetKind) => {
    if (presetKind === 'tea_10l') {
      const teaTarget =
        semiFinishedCandidates.find((p) => /trà.*nền|trà sữa/i.test(String(p.name || ''))) ||
        semiFinishedCandidates[0];
      if (teaTarget) setBatchProductId(teaTarget.id);
      setBatchQty(1);
      setYieldFactor(10000);
      setOutputUnit('ml');
      setBatchNote('Nấu 1 nồi trà sữa nền 10L (nhập kho 10.000 ml)');
    } else if (presetKind === 'boba_2kg') {
      const bobaTarget =
        semiFinishedCandidates.find((p) => /trân châu/i.test(String(p.name || ''))) ||
        semiFinishedCandidates[0];
      if (bobaTarget) setBatchProductId(bobaTarget.id);
      setBatchQty(1);
      setYieldFactor(2000);
      setOutputUnit('g');
      setBatchNote('Nấu 1 mẻ trân châu 2kg (nhập kho 2.000 g)');
    }
  };

  const handleCommitBatch = async () => {
    if (!selectedBatchProduct) {
      onToast?.('Chưa chọn bán thành phẩm cần nấu mẻ.', 'error');
      return;
    }
    const q = Math.max(0.01, Number(batchQty) || 0);
    const factor = Math.max(1, Number(yieldFactor) || 1);
    setSavingBatch(true);
    try {
      const mfgPayload = {
        id: generateRecordId('MFG'),
        productId: selectedBatchProduct.id,
        productName: selectedBatchProduct.displayName || selectedBatchProduct.name,
        qty: q,
        yieldConversionFactor: factor,
        outputUnit: outputUnit || selectedBatchProduct.unit || 'ml',
        materials: resolvedBatchMaterials.map((m) => ({
          materialId: m.materialId,
          materialName: m.materialName,
          qtyNeeded: Number(m.qtyNeeded) || 0,
          unitCost: Number(m.unitCost) || 0,
        })),
        status: 'completed',
        note: batchNote.trim() || `Nấu mẻ F&B (${q} × ${factor} ${outputUnit})`,
        staffName: user?.displayName || 'Barista',
      };
      const res = await saveProductionOrderTransaction({
        user,
        wsId,
        order: mfgPayload,
        products: activeProducts,
        isDemoMode,
      });
      if (res?.order) onLocalOrderSave?.(res.order);
      if (Array.isArray(res?.updatedProducts) && res.updatedProducts.length > 0) {
        onLocalProductsPatch?.(res.updatedProducts);
      }
      onLogAudit?.(
        'CREATE',
        'Nấu mẻ F&B',
        `${mfgPayload.id}: ${mfgPayload.productName} (+${Math.round(q * factor)} ${outputUnit})`
      );
      onToast?.(
        `Đã nấu xong ${mfgPayload.productName} (+${Math.round(q * factor).toLocaleString('vi-VN')} ${outputUnit}).`,
        'success'
      );
      setBatchNote('');
      setCustomMaterials([]);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu lệnh nấu mẻ bán thành phẩm.'), 'error');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleCommitWaste = async () => {
    if (!selectedWasteProduct) {
      onToast?.('Chưa chọn món hoặc nguyên liệu cần hủy.', 'error');
      return;
    }
    const q = Math.max(0.01, Number(wasteQty) || 0);
    setSavingWaste(true);
    try {
      const fullReason = wasteCustomNote.trim()
        ? `${wasteReason} • ${wasteCustomNote.trim()}`
        : wasteReason;
      const res = await createLossAdjustmentTransaction({
        user,
        wsId,
        isDemoMode,
        adjustment: {
          entryType: 'eod_waste',
          productId: selectedWasteProduct.id,
          productName: selectedWasteProduct.displayName || selectedWasteProduct.name,
          unit: selectedWasteProduct.unit || 'ml',
          qty: q,
          unitCost: Math.max(0, Number(selectedWasteProduct.cost) || 0),
          costImpact: estimatedWasteCost,
          reason: fullReason,
        },
      });
      if (res?.adjustment) onLocalLossAdjustmentAdd?.(res.adjustment);
      const nextStock = Math.max(
        0,
        Math.round(((Number(selectedWasteProduct.stock) || 0) - q) * 10000) / 10000
      );
      onLocalProductsPatch?.([{ ...selectedWasteProduct, stock: nextStock }]);
      onLogAudit?.(
        'CREATE',
        'Hao hụt cuối ngày',
        `${res?.adjustment?.id || 'ADJ'}: Hủy ${q} ${selectedWasteProduct.unit || ''} ${
          selectedWasteProduct.displayName || selectedWasteProduct.name
        }`
      );
      onToast?.(
        `Đã ghi nhận hủy cuối ngày ${q} ${selectedWasteProduct.unit || ''} (${formatVnd(estimatedWasteCost)}).`,
        'success'
      );
      setWasteCustomNote('');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể ghi nhận phiếu hao hụt cuối ngày.'), 'error');
    } finally {
      setSavingWaste(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Sub-tab header */}
      <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-white">
          <button
            type="button"
            onClick={() => setSubTab('batch')}
            className={`h-7 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              subTab === 'batch'
                ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Nấu mẻ Bán thành phẩm (MFG-)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('waste')}
            className={`h-7 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              subTab === 'waste'
                ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hao hụt cuối ngày (ADJ-)</span>
          </button>
        </div>

        {subTab === 'batch' && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleApplyBatchPreset('tea_10l')}
              className="h-7 px-2.5 rounded border border-slate-200 hover:bg-slate-50 text-[11px] font-medium text-slate-700"
            >
              Mẫu: 1 Nồi Trà sữa 10L
            </button>
            <button
              type="button"
              onClick={() => handleApplyBatchPreset('boba_2kg')}
              className="h-7 px-2.5 rounded border border-slate-200 hover:bg-slate-50 text-[11px] font-medium text-slate-700"
            >
              Mẫu: 1 Mẻ Trân châu 2kg
            </button>
          </div>
        )}
      </div>

      {subTab === 'batch' && (
        <div className="p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Bán thành phẩm tạo ra (Trà nền / Trân châu)
              </label>
              <SaasSelect
                size="md"
                value={selectedBatchProduct?.id || ''}
                onChange={(val) => {
                  setBatchProductId(val);
                  setCustomMaterials([]);
                }}
                options={semiFinishedCandidates.map((p) => ({
                  value: p.id,
                  label: `${p.displayName || p.name} (Tồn: ${Number(p.stock) || 0} ${p.unit || ''})`,
                }))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Số nồi / mẻ nấu
              </label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={batchQty}
                onChange={(e) => setBatchQty(Math.max(0.1, Number(e.target.value) || 1))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Quy đổi nhập kho / mẻ ({outputUnit})
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="1"
                  value={yieldFactor}
                  onChange={(e) => setYieldFactor(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
                <div className="w-20 shrink-0">
                  <SaasSelect
                    size="md"
                    value={outputUnit}
                    onChange={setOutputUnit}
                    options={[
                      { value: 'ml', label: 'ml' },
                      { value: 'g', label: 'g' },
                      { value: 'Lít', label: 'Lít' },
                      { value: 'kg', label: 'kg' },
                    ]}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Nguyên liệu tiêu hao */}
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Nguyên liệu gốc sẽ trừ khi nấu ({resolvedBatchMaterials.length} loại)
              </span>
              {rawMaterialCandidates.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const firstMat = rawMaterialCandidates[0];
                    setCustomMaterials((prev) => [
                      ...(prev.length > 0 ? prev : resolvedBatchMaterials),
                      {
                        materialId: firstMat.id,
                        materialName: firstMat.displayName || firstMat.name,
                        qtyNeeded: 1,
                        unitCost: Number(firstMat.cost) || 0,
                        unit: firstMat.unit || '',
                      },
                    ]);
                  }}
                  className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline"
                >
                  + Thêm nguyên liệu trừ kho
                </button>
              )}
            </div>

            {resolvedBatchMaterials.length > 0 ? (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {resolvedBatchMaterials.map((m, idx) => (
                  <div key={`${m.materialId}_${idx}`} className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs min-w-0">
                    <div className="w-full sm:w-56 min-w-0">
                      <SaasSelect
                        value={m.materialId}
                        onChange={(val) => {
                          const found = rawMaterialCandidates.find((p) => p.id === val);
                          const baseList = customMaterials.length > 0 ? customMaterials : resolvedBatchMaterials;
                          setCustomMaterials(
                            baseList.map((row, rIdx) =>
                              rIdx === idx
                                ? {
                                    ...row,
                                    materialId: val,
                                    materialName: found?.displayName || found?.name || val,
                                    unitCost: Number(found?.cost) || 0,
                                    unit: found?.unit || '',
                                  }
                                : row
                            )
                          );
                        }}
                        options={rawMaterialCandidates.map((p) => ({
                          value: p.id,
                          label: `${p.displayName || p.name} (${p.unit || ''})`,
                        }))}
                      />
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={m.qtyNeeded}
                        onChange={(e) => {
                          const nextVal = Math.max(0, Number(e.target.value) || 0);
                          const baseList = customMaterials.length > 0 ? customMaterials : resolvedBatchMaterials;
                          setCustomMaterials(
                            baseList.map((row, rIdx) => (rIdx === idx ? { ...row, qtyNeeded: nextVal } : row))
                          );
                        }}
                        className="flex-1 sm:w-24 min-w-0 h-8 px-2 rounded border border-slate-200 text-right tabular-nums text-base lg:text-xs"
                      />
                      <span className="text-[11px] text-slate-500 w-10 shrink-0">{m.unit}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Món này chưa khai báo công thức BOM — bấm "+ Thêm nguyên liệu trừ kho" nếu muốn trừ NVL gốc ngay.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ghi chú mẻ nấu</label>
              <input
                type="text"
                value={batchNote}
                onChange={(e) => setBatchNote(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
            <button
              type="button"
              disabled={savingBatch || !selectedBatchProduct}
              onClick={() => setConfirmBatchOpen(true)}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {savingBatch
                ? 'Đang ghi nhận...'
                : `Hoàn tất nấu mẻ (+${Math.round((Number(batchQty) || 1) * (Number(yieldFactor) || 1)).toLocaleString('vi-VN')} ${outputUnit})`}
            </button>
          </div>

          {recentMfgOrders.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <p className="text-[11px] font-semibold text-slate-700 mb-1.5">Lịch sử nấu mẻ gần đây</p>
              <div className="divide-y divide-slate-100 text-xs">
                {recentMfgOrders.map((mfg) => (
                  <div key={mfg.id} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 truncate">
                      {mfg.id} • {mfg.productName}
                    </span>
                    <span className="tabular-nums font-semibold text-[var(--fdl-primary-text)] shrink-0">
                      +{(mfg.producedStockQty || mfg.qty || 0).toLocaleString('vi-VN')} {mfg.outputUnit || ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'waste' && (
        <div className="p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Mẻ trà / Nguyên liệu hủy cuối ngày
              </label>
              <SaasSelect
                size="md"
                value={selectedWasteProduct?.id || ''}
                onChange={setWasteProductId}
                options={activeProducts.map((p) => ({
                  value: p.id,
                  label: `${p.displayName || p.name} (Tồn: ${Number(p.stock) || 0} ${p.unit || ''})`,
                }))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Số lượng hủy ({selectedWasteProduct?.unit || 'đơn vị'})
              </label>
              <input
                type="number"
                min="0.1"
                step="any"
                value={wasteQty}
                onChange={(e) => setWasteQty(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Lý do hao hụt
              </label>
              <SaasSelect
                size="md"
                value={wasteReason}
                onChange={setWasteReason}
                options={EOD_WASTE_REASONS}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Ghi chú chi tiết
              </label>
              <input
                type="text"
                value={wasteCustomNote}
                onChange={(e) => setWasteCustomNote(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
            <div className="text-right">
              <p className="text-[11px] text-slate-500">Giá trị vốn hủy ước tính</p>
              <p className="text-sm font-bold text-rose-600 tabular-nums">{formatVnd(estimatedWasteCost)}</p>
            </div>
            <button
              type="button"
              disabled={savingWaste || !selectedWasteProduct || Number(wasteQty) <= 0}
              onClick={() => setConfirmWasteOpen(true)}
              className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {savingWaste ? 'Đang ghi nhận...' : 'Hủy mẻ dư / Sữa hết hạn cuối ngày'}
            </button>
          </div>

          {recentWasteAdjustments.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <p className="text-[11px] font-semibold text-slate-700 mb-1.5">Phiếu hao hụt gần đây</p>
              <div className="divide-y divide-slate-100 text-xs">
                {recentWasteAdjustments.map((adj) => (
                  <div key={adj.id} className="py-1.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">
                        {adj.id} • {adj.productName} ({adj.qty} {adj.unit || ''})
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{adj.reason}</p>
                    </div>
                    <span className="tabular-nums font-semibold text-rose-600 shrink-0">
                      -{formatVnd(adj.costImpact || 0)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmBatchOpen}
        title="Xác nhận hoàn tất nấu mẻ?"
        description={`Hệ thống sẽ tạo lệnh MFG- mới, cộng +${Math.round((Number(batchQty) || 1) * (Number(yieldFactor) || 1)).toLocaleString('vi-VN')} ${outputUnit} vào tồn "${selectedBatchProduct?.displayName || selectedBatchProduct?.name || ''}" và trừ nguyên liệu tương ứng.`}
        confirmLabel="Xác nhận nấu mẻ"
        tone="primary"
        onConfirm={handleCommitBatch}
        onClose={() => setConfirmBatchOpen(false)}
      />

      <ConfirmDialog
        open={confirmWasteOpen}
        title="Xác nhận hủy hàng hao hụt cuối ngày?"
        description={`Phiếu ADJ- sẽ trừ ${wasteQty} ${selectedWasteProduct?.unit || ''} của "${selectedWasteProduct?.displayName || selectedWasteProduct?.name || ''}" khỏi tồn kho (Giá vốn: ${formatVnd(estimatedWasteCost)}).`}
        confirmLabel="Xác nhận hủy tồn"
        tone="danger"
        onConfirm={handleCommitWaste}
        onClose={() => setConfirmWasteOpen(false)}
      />
    </div>
  );
}

export default FnbBatchWastePanel;
