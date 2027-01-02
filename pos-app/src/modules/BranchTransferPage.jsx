import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Grid,
  PackageCheck,
  Plus,
  Search,
  Scissors,
  Trash2,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { translateAppError } from '../services/errorMessages';
import {
  confirmTwoStepTransferReceiptTransaction,
  createBranchTransferTransaction,
  dispatchTwoStepTransferTransaction,
  resolveProductBranchStocks,
} from '../services/posStore';
import { getTodayKey } from '../services/quota';

const formatDmy = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{2}\/\d{2}\/\d{4}/.test(s)) return s.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return s;
};

const TRANSFER_STATUS_META = {
  in_transit: { label: 'Đang vận chuyển', dot: 'bg-amber-500', text: 'text-amber-700' },
  received: { label: 'Đã nhận đủ', dot: 'bg-emerald-600', text: 'text-emerald-700' }, // semantic-status
  discrepancy: { label: 'Lệch kiểm đếm', dot: 'bg-rose-500', text: 'text-rose-700' },
  active: { label: 'Hoàn tất ngay', dot: 'bg-emerald-600', text: 'text-emerald-700' }, // semantic-status
};

export default function BranchTransferPage({
  user = null,
  wsId = '',
  isDemoMode = false,
  preset = null,
  products = [],
  branches = [],
  branchTransfers = [],
  stockIns = [],
  activeBranchId = 'KHO-100001',
  onLocalTransferSave,
  onLocalStockInAdd,
  onLocalProductsPatch,
  onToast,
}) {
  const [activeTab, setActiveTab] = useState('outbound'); // 'outbound' | 'inbound'
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [saving, setSaving] = useState(false);

  // Single transfer drawer (1-step or 2-step)
  const [transferDrawerOpen, setTransferDrawerOpen] = useState(false);
  const [transferMode, setTransferMode] = useState('two_step'); // 'two_step' | 'one_step'
  const [fromBranchId, setFromBranchId] = useState(() => branches[0]?.id || 'KHO-100001');
  const [toBranchId, setToBranchId] = useState(() => branches[1]?.id || 'CN-100002');
  const [transferItems, setTransferItems] = useState(() => {
    const first = (products || []).find((p) => p && !p.isMaterial);
    return first ? [{ productId: first.id, qty: '1' }] : [];
  });
  const [transferNote, setTransferNote] = useState('');
  const [drawerError, setDrawerError] = useState('');

  // Bulk Matrix (1 SP x Nhiều CN)
  const [bulkDrawerOpen, setBulkDrawerOpen] = useState(false);
  const [bulkProductId, setBulkProductId] = useState(() => (products || []).find((p) => p && !p.isMaterial)?.id || '');
  const [bulkFromBranchId, setBulkFromBranchId] = useState(() => branches[0]?.id || 'KHO-100001');
  const [bulkBranchQtyMap, setBulkBranchQtyMap] = useState({});
  const [bulkTwoStep, setBulkTwoStep] = useState(true);
  const [bulkNote, setBulkNote] = useState('');

  // 2hand Bale Splitting (Bóc kiện Bale)
  const [baleDrawerOpen, setBaleDrawerOpen] = useState(false);
  const [baleSourceProdId, setBaleSourceProdId] = useState(() => (products || [])[0]?.id || '');
  const [baleWeightKg, setBaleWeightKg] = useState('50');
  const [baleGradeRows, setBaleGradeRows] = useState([
    { label: 'Hàng Tuyển Loại 1', qty: '35', targetBranchId: branches[0]?.id || 'KHO-100001', productId: '' },
    { label: 'Hàng Phổ thông Loại 2', qty: '25', targetBranchId: branches[1]?.id || branches[0]?.id || 'KHO-100001', productId: '' },
    { label: 'Hàng Thanh lý / Lỗi', qty: '10', targetBranchId: branches[0]?.id || 'KHO-100001', productId: '' },
  ]);

  // Confirm receipt drawer (Step 2)
  const [receiptTarget, setReceiptTarget] = useState(null);
  const [receiptQtyMap, setReceiptQtyMap] = useState({});
  const [receiptNote, setReceiptNote] = useState('');

  const effectiveBranches = useMemo(() => {
    if (Array.isArray(branches) && branches.length >= 2) return branches;
    const base = Array.isArray(branches) && branches.length === 1
      ? branches
      : [{ id: 'KHO-100001', name: 'Kho Tổng' }];
    const hasSecond = base.some((b) => b.id === 'CN-100002');
    return hasSecond ? base : [...base, { id: 'CN-100002', name: 'Chi nhánh 2' }];
  }, [branches]);

  const branchNameById = useMemo(() => {
    const map = new Map();
    effectiveBranches.forEach((b) => map.set(b.id, b.name || b.id));
    return map;
  }, [effectiveBranches]);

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
      label: `${p.displayName || p.name} (Tồn: ${Number(p.stock) || 0})`,
    }));
  }, [products]);

  const branchOptions = useMemo(
    () => effectiveBranches.map((b) => ({ value: b.id, label: b.name || b.id })),
    [effectiveBranches]
  );

  // Merge 2-step branchTransfers + legacy 1-step TRF- in stockIns
  const combinedTransfers = useMemo(() => {
    const byId = new Map();
    (branchTransfers || []).forEach((t) => {
      if (!t || t.active === false) return;
      byId.set(t.id, { ...t, flowKind: 'two_step' });
    });
    (stockIns || []).forEach((s) => {
      if (!s || s.slipType !== 'CHUYEN_KHO' || s.active === false) return;
      if (byId.has(s.id)) return;
      byId.set(s.id, {
        ...s,
        status: s.status === 'active' ? 'received' : s.status || 'received',
        flowKind: 'one_step',
        items: Array.isArray(s.items) && s.items.length > 0
          ? s.items.map((it) => ({
              ...it,
              sentQty: it.sentQty ?? it.qty ?? 0,
              receivedQty: it.receivedQty ?? it.qty ?? 0,
            }))
          : [
              {
                productId: s.productId,
                productName: s.productName,
                unit: s.unit || 'Cái',
                sentQty: s.qty || 0,
                receivedQty: s.qty || 0,
              },
            ],
      });
    });
    return Array.from(byId.values());
  }, [branchTransfers, stockIns]);

  const kpiStats = useMemo(() => {
    const inTransit = combinedTransfers.filter((t) => t.status === 'in_transit').length;
    const received = combinedTransfers.filter((t) => t.status === 'received' || t.status === 'active').length;
    const discrepancy = combinedTransfers.filter((t) => t.status === 'discrepancy').length;
    const totalTransitUnits = (products || []).reduce((sum, p) => {
      const map = p?.inTransitStocks;
      if (!map || typeof map !== 'object') return sum;
      return sum + Object.values(map).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
    }, 0);
    return { inTransit, received, discrepancy, totalTransitUnits };
  }, [combinedTransfers, products]);

  const visibleTransfers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return combinedTransfers.filter((t) => {
      if (activeTab === 'inbound') {
        if (t.status !== 'in_transit' && t.toBranchId !== activeBranchId) return false;
      }
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      const itemsText = (t.items || []).map((it) => `${it.productName || ''} ${it.productId || ''}`).join(' ').toLowerCase();
      return (
        String(t.id || '').toLowerCase().includes(q) ||
        String(t.fromBranchName || '').toLowerCase().includes(q) ||
        String(t.toBranchName || '').toLowerCase().includes(q) ||
        itemsText.includes(q)
      );
    });
  }, [combinedTransfers, activeTab, activeBranchId, statusFilter, query]);

  const openTransferDrawer = () => {
    setDrawerError('');
    const first = (products || []).find((p) => p && !p.isMaterial) || products[0];
    setFromBranchId(effectiveBranches[0]?.id || 'KHO-100001');
    setToBranchId(effectiveBranches[1]?.id || 'CN-100002');
    setTransferItems(first ? [{ productId: first.id, qty: '1' }] : []);
    setTransferNote('');
    setTransferDrawerOpen(true);
  };

  const handleSubmitTransfer = async (e) => {
    e.preventDefault();
    if (fromBranchId === toBranchId) {
      setDrawerError('Kho xuất và kho nhận đang trùng nhau.');
      return;
    }
    const cleanItems = transferItems
      .map((row) => {
        const p = productsById.get(row.productId);
        return {
          productId: row.productId,
          productName: p?.displayName || p?.name || 'Sản phẩm',
          unit: p?.unit || 'Cái',
          qty: Number(row.qty) || 0,
          sentQty: Number(row.qty) || 0,
          unitCost: Number(p?.cost) || 0,
          _product: p,
        };
      })
      .filter((it) => it.productId && it.qty > 0);

    if (cleanItems.length === 0) {
      setDrawerError('Vui lòng thêm ít nhất 1 sản phẩm có số lượng > 0.');
      return;
    }

    setSaving(true);
    setDrawerError('');
    try {
      const fromName = branchNameById.get(fromBranchId) || fromBranchId;
      const toName = branchNameById.get(toBranchId) || toBranchId;

      if (transferMode === 'one_step') {
        const res = await createBranchTransferTransaction({
          user,
          wsId,
          items: cleanItems,
          fromBranchId,
          toBranchId,
          fromBranchName: fromName,
          toBranchName: toName,
          transferRecord: {
            note: transferNote,
            _productsById: Object.fromEntries(productsById.entries()),
          },
          isDemoMode,
        });
        onLocalStockInAdd?.(res.record);
        if (Array.isArray(res.updatedProducts) && res.updatedProducts.length > 0) {
          onLocalProductsPatch?.(res.updatedProducts);
        }
        onToast?.(`Đã chuyển kho ngay ${res.record.id}`, 'success');
      } else {
        const res = await dispatchTwoStepTransferTransaction({
          user,
          wsId,
          products,
          transfer: {
            fromBranchId,
            toBranchId,
            fromBranchName: fromName,
            toBranchName: toName,
            items: cleanItems,
            note: transferNote,
            date: getTodayKey(),
          },
          isDemoMode,
        });
        onLocalTransferSave?.(res.transfer);
        if (Array.isArray(res.updatedProducts) && res.updatedProducts.length > 0) {
          onLocalProductsPatch?.(res.updatedProducts);
        }
        onToast?.(`Đã xuất chuyển 2 bước ${res.transfer.id} (Chờ chi nhánh nhận)`, 'success');
      }
      setTransferDrawerOpen(false);
    } catch (err) {
      const msg = translateAppError(err, 'Không thể tạo phiếu chuyển kho.');
      setDrawerError(msg);
      onToast?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitBulkMatrix = async (e) => {
    e.preventDefault();
    const prod = productsById.get(bulkProductId);
    if (!prod) {
      onToast?.('Vui lòng chọn sản phẩm để chia chi nhánh.', 'error');
      return;
    }
    const entries = effectiveBranches
      .filter((b) => b.id !== bulkFromBranchId)
      .map((b) => ({ branch: b, qty: Math.max(0, Number(bulkBranchQtyMap[b.id]) || 0) }))
      .filter((x) => x.qty > 0);

    if (entries.length === 0) {
      onToast?.('Nhập số lượng > 0 cho ít nhất 1 chi nhánh nhận.', 'error');
      return;
    }

    setSaving(true);
    try {
      let workingProducts = (products || []).map((p) => ({ ...p }));
      const fromName = branchNameById.get(bulkFromBranchId) || bulkFromBranchId;
      for (const { branch, qty } of entries) {
        const item = {
          productId: prod.id,
          productName: prod.displayName || prod.name,
          unit: prod.unit || 'Cái',
          qty,
          sentQty: qty,
          unitCost: Number(prod.cost) || 0,
        };
        if (bulkTwoStep) {
          const res = await dispatchTwoStepTransferTransaction({
            user,
            wsId,
            products: workingProducts,
            transfer: {
              fromBranchId: bulkFromBranchId,
              toBranchId: branch.id,
              fromBranchName: fromName,
              toBranchName: branch.name || branch.id,
              items: [item],
              note: bulkNote || `Chia hàng loạt ${prod.name}`,
              date: getTodayKey(),
            },
            isDemoMode,
          });
          onLocalTransferSave?.(res.transfer);
          if (Array.isArray(res.updatedProducts) && res.updatedProducts.length > 0) {
            onLocalProductsPatch?.(res.updatedProducts);
            res.updatedProducts.forEach((up) => {
              const idx = workingProducts.findIndex((p) => p.id === up.id);
              if (idx >= 0) workingProducts[idx] = { ...workingProducts[idx], ...up };
            });
          }
        } else {
          const res = await createBranchTransferTransaction({
            user,
            wsId,
            items: [item],
            fromBranchId: bulkFromBranchId,
            toBranchId: branch.id,
            fromBranchName: fromName,
            toBranchName: branch.name || branch.id,
            transferRecord: {
              note: bulkNote || `Chia hàng loạt ${prod.name}`,
              _productsById: Object.fromEntries(workingProducts.map((p) => [p.id, p])),
            },
            isDemoMode,
          });
          onLocalStockInAdd?.(res.record);
          if (Array.isArray(res.updatedProducts) && res.updatedProducts.length > 0) {
            onLocalProductsPatch?.(res.updatedProducts);
            res.updatedProducts.forEach((up) => {
              const idx = workingProducts.findIndex((p) => p.id === up.id);
              if (idx >= 0) workingProducts[idx] = { ...workingProducts[idx], ...up };
            });
          }
        }
      }
      onToast?.(`Đã chia ${prod.name} tới ${entries.length} chi nhánh`, 'success');
      setBulkDrawerOpen(false);
      setBulkBranchQtyMap({});
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể chia hàng loạt.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitBaleSplit = async (e) => {
    e.preventDefault();
    const validRows = baleGradeRows.filter((r) => Number(r.qty) > 0 && r.targetBranchId);
    if (validRows.length === 0) {
      onToast?.('Nhập số lượng phân loại từ kiện Bale > 0.', 'error');
      return;
    }
    const srcProd = productsById.get(baleSourceProdId);
    setSaving(true);
    try {
      const groupedByBranch = new Map();
      validRows.forEach((r) => {
        const targetId = r.productId || baleSourceProdId;
        const targetProd = productsById.get(targetId) || srcProd;
        if (!groupedByBranch.has(r.targetBranchId)) groupedByBranch.set(r.targetBranchId, []);
        groupedByBranch.get(r.targetBranchId).push({
          productId: targetProd?.id || baleSourceProdId,
          productName: `${r.label}${targetProd ? ` (${targetProd.name})` : ''}`,
          unit: 'Cái',
          sentQty: Number(r.qty) || 0,
          qty: Number(r.qty) || 0,
        });
      });

      const fromId = effectiveBranches[0]?.id || 'KHO-100001';
      for (const [dstId, items] of groupedByBranch.entries()) {
        if (dstId === fromId) continue;
        const res = await dispatchTwoStepTransferTransaction({
          user,
          wsId,
          products,
          transfer: {
            fromBranchId: fromId,
            toBranchId: dstId,
            fromBranchName: branchNameById.get(fromId) || fromId,
            toBranchName: branchNameById.get(dstId) || dstId,
            items,
            note: `Bóc kiện 2hand Bale (${baleWeightKg}kg) • ${srcProd?.name || ''}`,
            baleSplitMeta: {
              sourceProductId: baleSourceProdId,
              baleWeightKg: Number(baleWeightKg) || 0,
              grades: validRows,
            },
            date: getTodayKey(),
          },
          isDemoMode,
        });
        onLocalTransferSave?.(res.transfer);
        if (res.updatedProducts?.length) onLocalProductsPatch?.(res.updatedProducts);
      }
      onToast?.('Đã ghi nhận bóc kiện Bale & phân bổ sang các shop', 'success');
      setBaleDrawerOpen(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể bóc kiện Bale.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openConfirmReceipt = (trf) => {
    const initial = {};
    (trf.items || []).forEach((it) => {
      initial[it.productId] = String(it.sentQty ?? it.qty ?? 0);
    });
    setReceiptQtyMap(initial);
    setReceiptNote('');
    setReceiptTarget(trf);
  };

  const handleConfirmReceipt = async (e) => {
    e.preventDefault();
    if (!receiptTarget) return;
    setSaving(true);
    try {
      const receivedItems = (receiptTarget.items || []).map((it) => ({
        productId: it.productId,
        receivedQty: Math.max(0, Number(receiptQtyMap[it.productId] ?? it.sentQty ?? 0) || 0),
      }));
      const res = await confirmTwoStepTransferReceiptTransaction({
        user,
        wsId,
        transfer: receiptTarget,
        receivedItems,
        note: receiptNote,
        isDemoMode,
      });
      onLocalTransferSave?.(res.transfer);
      if (Array.isArray(res.updatedProducts) && res.updatedProducts.length > 0) {
        onLocalProductsPatch?.(res.updatedProducts);
      }
      if (res.auditRecord) {
        onLocalStockInAdd?.(res.auditRecord);
        onToast?.(
          `Đã nhận hàng ${res.transfer.id} và tự sinh phiếu kiểm kê lệch ${res.auditRecord.id}`,
          'warning'
        );
      } else {
        onToast?.(`Đã xác nhận nhận đủ phiếu ${res.transfer.id}`, 'success');
      }
      setReceiptTarget(null);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể xác nhận nhận hàng.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* 1-Row Sticky Header */}
      <header className="sm:sticky sm:top-0 z-30 shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 min-w-0">
          <ArrowLeftRight className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
          <span className="text-sm font-bold text-slate-900 truncate">
            {preset?.moduleLabels?.branch_transfer || 'Chuyển kho & Chia Chi nhánh'}
          </span>
          <span className="text-xs font-light text-slate-600 shrink-0 tabular-nums">
            &bull; {visibleTransfers.length} phiếu
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã TRF-, kho, sản phẩm..."
              className="h-9 pl-8 pr-3 w-44 sm:w-52 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <FilterDropdown
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            widthClass="w-36"
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              { value: 'in_transit', label: 'Đang vận chuyển' },
              { value: 'received', label: 'Đã nhận đủ' },
              { value: 'discrepancy', label: 'Lệch kiểm đếm' },
            ]}
          />
          <button
            type="button"
            onClick={() => setBaleDrawerOpen(true)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Bóc kiện Bale</span>
          </button>
          <button
            type="button"
            onClick={() => setBulkDrawerOpen(true)}
            className="h-9 px-3 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Chia 1 SP nhiều CN</span>
          </button>
          <button
            type="button"
            onClick={openTransferDrawer}
            className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tạo phiếu chuyển</span>
          </button>
        </div>
      </header>

      {/* Flat Divider 4-KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white">
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Đang trên đường chuyển</div>
          <div className="text-sm font-bold text-amber-700 tabular-nums mt-0.5">{kpiStats.inTransit} phiếu</div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Hàng đang đi (In-Transit)</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{kpiStats.totalTransitUnits} đơn vị</div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Đã xác nhận nhận đủ</div>
          <div className="text-sm font-bold text-emerald-700 tabular-nums mt-0.5">{kpiStats.received} phiếu</div> {/* // semantic-status */}
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Phiếu lệch sinh CHK-</div>
          <div className={`text-sm font-bold tabular-nums mt-0.5 ${kpiStats.discrepancy > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {kpiStats.discrepancy} phiếu
          </div>
        </div>
      </div>

      {/* 2-Tab Mode */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 flex items-center gap-6">
        <button
          type="button"
          onClick={() => setActiveTab('outbound')}
          className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
            activeTab === 'outbound'
              ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Chuyển đi ({combinedTransfers.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('inbound')}
          className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap inline-flex items-center gap-1.5 transition ${
            activeTab === 'inbound'
              ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Chờ nhận</span>
          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[11px] tabular-nums">
            {kpiStats.inTransit}
          </span>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto fdl-thin-scroll bg-white">
        <div className="hidden md:block">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              <tr>
                <th className="py-2.5 px-4">Mã phiếu</th>
                <th className="py-2.5 px-3">Kho xuất / Kho nhận</th>
                <th className="py-2.5 px-3">Chi tiết mặt hàng</th>
                <th className="py-2.5 px-3 text-right">SL Gửi / Nhận</th>
                <th className="py-2.5 px-3">Trạng thái</th>
                <th className="py-2.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {visibleTransfers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500 font-light">
                    Chưa có phiếu chuyển kho nào trong mục này.
                  </td>
                </tr>
              ) : (
                visibleTransfers.map((trf) => {
                  const st = TRANSFER_STATUS_META[trf.status] || TRANSFER_STATUS_META.in_transit;
                  const items = Array.isArray(trf.items) ? trf.items : [];
                  const totalSent = items.reduce((s, it) => s + (Number(it.sentQty ?? it.qty) || 0), 0);
                  const totalRec = items.reduce((s, it) => s + (Number(it.receivedQty) || 0), 0);
                  return (
                    <tr key={trf.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        <div>{trf.id}</div>
                        <div className="text-[11px] font-light text-slate-500">{formatDmy(trf.dateStr || trf.date)}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                          <span>{trf.fromBranchName || branchNameById.get(trf.fromBranchId) || trf.fromBranchId}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{trf.toBranchName || branchNameById.get(trf.toBranchId) || trf.toBranchId}</span>
                        </div>
                        {trf.note && <div className="text-[11px] font-light text-slate-600 mt-0.5">{trf.note}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {items.slice(0, 2).map((it, i) => (
                          <div key={i} className="truncate max-w-xs">
                            {it.productName} ({it.sentQty ?? it.qty} {it.unit || ''})
                          </div>
                        ))}
                        {items.length > 2 && (
                          <div className="text-[11px] text-slate-500">+{items.length - 2} mặt hàng khác</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                        {totalSent} / {trf.status === 'in_transit' ? '—' : totalRec}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${st.text}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                          <span>{st.label}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {trf.status === 'in_transit' ? (
                          <button
                            type="button"
                            onClick={() => openConfirmReceipt(trf)}
                            className="h-7 px-2.5 rounded-md bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>Kiểm đếm &amp; Nhận hàng</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            {trf.receivedAtStr ? `Nhận: ${trf.receivedAtStr}` : 'Đã chốt kho'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <MobileListView
          isEmpty={visibleTransfers.length === 0}
          emptyText="Chưa có phiếu chuyển kho nào."
        >
          {visibleTransfers.map((trf) => {
            const st = TRANSFER_STATUS_META[trf.status] || TRANSFER_STATUS_META.in_transit;
            const items = Array.isArray(trf.items) ? trf.items : [];
            const totalSent = items.reduce((s, it) => s + (Number(it.sentQty ?? it.qty) || 0), 0);
            return (
              <MobileListRow
                key={trf.id}
                title={`${trf.fromBranchName || trf.fromBranchId} - ${trf.toBranchName || trf.toBranchId}`}
                rightTop={`${totalSent} ĐV`}
                subtitle={`${trf.id} • ${items[0]?.productName || ''}`}
                rightBottom={
                  <span className={`inline-flex items-center gap-1 font-medium ${st.text}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                    <span>{st.label}</span>
                  </span>
                }
                footer={
                  trf.status === 'in_transit' ? (
                    <button
                      type="button"
                      onClick={() => openConfirmReceipt(trf)}
                      className="h-8 px-3 rounded-md bg-[var(--fdl-primary)] text-white text-xs font-semibold"
                    >
                      Kiểm đếm &amp; Nhận hàng
                    </button>
                  ) : null
                }
              />
            );
          })}
        </MobileListView>
      </div>

      {/* Create Transfer Drawer (1-step or 2-step) */}
      <SideDrawer
        open={transferDrawerOpen}
        onClose={() => setTransferDrawerOpen(false)}
        title="Lập Phiếu Chuyển kho & Chi nhánh (TRF-)"
        subtitle="Hỗ trợ chuyển 2 bước giữ hàng đang đi đường hoặc chuyển tức thì"
        widthClass="max-w-xl"
        onSubmit={handleSubmitTransfer}
        footer={
          <>
            <button
              type="button"
              onClick={() => setTransferDrawerOpen(false)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {saving ? 'Đang xử lý...' : transferMode === 'two_step' ? 'Xuất chuyển (Chờ nhận)' : 'Chuyển kho ngay'}
            </button>
          </>
        }
      >
        {drawerError && (
          <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-700 font-medium">
            {drawerError}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Quy trình điều chuyển</label>
            <SaasSelect
              size="md"
              value={transferMode}
              onChange={setTransferMode}
              options={[
                { value: 'two_step', label: '2 bước: Xuất đi (Đang giao) - CN nhận kiểm đếm' },
                { value: 'one_step', label: '1 bước: Chuyển tồn kho trực tiếp tức thì' },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Từ Kho / Chi nhánh</label>
              <SaasSelect
                size="md"
                value={fromBranchId}
                onChange={setFromBranchId}
                options={branchOptions}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Đến Kho / Chi nhánh</label>
              <SaasSelect
                size="md"
                value={toBranchId}
                onChange={setToBranchId}
                options={branchOptions}
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">Danh sách hàng điều chuyển</span>
              <button
                type="button"
                onClick={() => {
                  const first = products[0];
                  setTransferItems((prev) => [...prev, { productId: first?.id || '', qty: '1' }]);
                }}
                className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Thêm dòng
              </button>
            </div>

            <div className="divide-y divide-slate-100 border-t border-b border-slate-200">
              {transferItems.map((row, idx) => {
                const prod = productsById.get(row.productId);
                const avail = prod ? resolveProductBranchStocks(prod, fromBranchId)[fromBranchId] ?? 0 : 0;
                return (
                  <div key={idx} className="py-2 grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-7">
                      <SaasSelect
                        value={row.productId}
                        onChange={(val) =>
                          setTransferItems((prev) => prev.map((it, i) => (i === idx ? { ...it, productId: val } : it)))
                        }
                        options={productOptions}
                      />
                      <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        Tồn kho nguồn: {avail} {prod?.unit || ''}
                      </div>
                    </div>
                    <div className="col-span-4">
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={row.qty}
                        onChange={(e) =>
                          setTransferItems((prev) => prev.map((it, i) => (i === idx ? { ...it, qty: e.target.value } : it)))
                        }
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setTransferItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 h-8 flex items-center justify-center text-rose-600 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ghi chú chuyến hàng</label>
            <input
              type="text"
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
              placeholder="VD: Giao mẻ sáng bằng xe tải nhỏ..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
        </div>
      </SideDrawer>

      {/* Bulk Matrix Drawer: 1 SP x Nhiều CN */}
      <SideDrawer
        open={bulkDrawerOpen}
        onClose={() => setBulkDrawerOpen(false)}
        title="Ma trận Chia hàng loạt (1 SP đến Nhiều CN)"
        subtitle="Phân bổ nhanh 1 mẻ bánh hoặc lô hàng ra toàn bộ chi nhánh trong 1 lần"
        widthClass="max-w-lg"
        onSubmit={handleSubmitBulkMatrix}
        footer={
          <>
            <button
              type="button"
              onClick={() => setBulkDrawerOpen(false)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              {saving ? 'Đang chia...' : 'Xác nhận chia chi nhánh'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Kho nguồn xuất đi</label>
            <SaasSelect
              size="md"
              value={bulkFromBranchId}
              onChange={setBulkFromBranchId}
              options={branchOptions}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Sản phẩm cần chia</label>
            <SaasSelect
              size="md"
              value={bulkProductId}
              onChange={setBulkProductId}
              options={productOptions}
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={bulkTwoStep}
              onChange={(e) => setBulkTwoStep(e.target.checked)}
              className="accent-[var(--fdl-primary)] w-4 h-4"
            />
            <span>Dùng quy trình 2 bước (Chi nhánh đích kiểm đếm &amp; xác nhận nhận)</span>
          </label>

          <div className="border-t border-slate-200 divide-y divide-slate-100">
            {effectiveBranches
              .filter((b) => b.id !== bulkFromBranchId)
              .map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">{b.name || b.id}</div>
                    <div className="text-[11px] text-slate-500 font-mono">{b.id}</div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={bulkBranchQtyMap[b.id] || ''}
                    onChange={(e) =>
                      setBulkBranchQtyMap((prev) => ({ ...prev, [b.id]: e.target.value }))
                    }
                    placeholder="SL chia"
                    className="w-28 h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                  />
                </div>
              ))}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ghi chú đợt chia</label>
            <input
              type="text"
              value={bulkNote}
              onChange={(e) => setBulkNote(e.target.value)}
              placeholder="VD: Chia bánh sáng 06:00"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
        </div>
      </SideDrawer>

      {/* 2hand Bale Splitting Drawer */}
      <SideDrawer
        open={baleDrawerOpen}
        onClose={() => setBaleDrawerOpen(false)}
        title="Bóc kiện 2hand (Bale Splitting)"
        subtitle="Phân loại kiện sỉ theo nước hàng (Loại 1 / Loại 2 / Xả) & chia chi nhánh"
        widthClass="max-w-lg"
        onSubmit={handleSubmitBaleSplit}
        footer={
          <>
            <button
              type="button"
              onClick={() => setBaleDrawerOpen(false)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              {saving ? 'Đang xử lý...' : 'Tách kiện & Chuyển shop'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Kiện hàng gốc</label>
              <SaasSelect
                size="md"
                value={baleSourceProdId}
                onChange={setBaleSourceProdId}
                options={productOptions}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Trọng lượng (kg)</label>
              <input
                type="number"
                min="1"
                step="any"
                value={baleWeightKg}
                onChange={(e) => setBaleWeightKg(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 divide-y divide-slate-100">
            {baleGradeRows.map((row, idx) => (
              <div key={idx} className="py-2.5 grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={row.label}
                  onChange={(e) =>
                    setBaleGradeRows((prev) => prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r)))
                  }
                  className="col-span-5 h-8 px-2 rounded-lg border border-slate-200 text-base lg:text-xs"
                />
                <input
                  type="number"
                  min="0"
                  value={row.qty}
                  onChange={(e) =>
                    setBaleGradeRows((prev) => prev.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r)))
                  }
                  className="col-span-3 h-8 px-2 rounded-lg border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                />
                <div className="col-span-4">
                  <SaasSelect
                    value={row.targetBranchId}
                    onChange={(val) =>
                      setBaleGradeRows((prev) => prev.map((r, i) => (i === idx ? { ...r, targetBranchId: val } : r)))
                    }
                    options={branchOptions}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </SideDrawer>

      {/* Step 2 Confirm Receipt Drawer */}
      <SideDrawer
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        title={`Kiểm đếm & Nhận hàng ${receiptTarget?.id || ''}`}
        subtitle="Nếu số thực nhận khác số gửi, hệ thống tự sinh phiếu kiểm kê lệch (CHK-)"
        widthClass="max-w-lg"
        onSubmit={handleConfirmReceipt}
        footer={
          <>
            <button
              type="button"
              onClick={() => setReceiptTarget(null)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              {saving ? 'Đang xác nhận...' : 'Xác nhận nhập kho CN'}
            </button>
          </>
        }
      >
        {receiptTarget && (
          <div className="space-y-3">
            <div className="border-l-2 border-[var(--fdl-primary)] pl-3 text-xs text-slate-700">
              Từ <strong>{receiptTarget.fromBranchName}</strong> đến <strong>{receiptTarget.toBranchName}</strong>
            </div>

            <div className="divide-y divide-slate-100 border-t border-b border-slate-200">
              {(receiptTarget.items || []).map((it, idx) => {
                const sent = Number(it.sentQty ?? it.qty ?? 0);
                const rec = Number(receiptQtyMap[it.productId] ?? sent);
                const diff = Math.round((rec - sent) * 10000) / 10000;
                return (
                  <div key={idx} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 truncate">{it.productName}</div>
                      <div className="text-[11px] text-slate-600 tabular-nums">
                        Số xuất đi: <strong>{sent}</strong> {it.unit || ''}
                        {diff !== 0 && (
                          <span className="ml-2 text-rose-600 font-semibold">
                            (Lệch {diff > 0 ? `+${diff}` : diff})
                          </span>
                        )}
                      </div>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={receiptQtyMap[it.productId] ?? sent}
                      onChange={(e) =>
                        setReceiptQtyMap((prev) => ({ ...prev, [it.productId]: e.target.value }))
                      }
                      className="w-24 h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                    />
                  </div>
                );
              })}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ghi chú kiểm nhận / lý do lệch</label>
              <input
                type="text"
                value={receiptNote}
                onChange={(e) => setReceiptNote(e.target.value)}
                placeholder="VD: Vỡ 1 hộp trong quá trình vận chuyển..."
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
          </div>
        )}
      </SideDrawer>
    </div>
  );
}
