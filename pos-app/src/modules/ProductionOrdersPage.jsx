import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Factory,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { translateAppError } from '../services/errorMessages';
import { generateRecordId, saveProductionOrderTransaction } from '../services/posStore';
import { getTodayKey } from '../services/quota';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

const formatDmy = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{2}\/\d{2}\/\d{4}/.test(s)) return s.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return s;
};

export const PRODUCTION_STATUS_LIST = [
  { id: 'draft', label: 'Nháp', dot: 'bg-slate-400', text: 'text-slate-700' },
  { id: 'queued', label: 'Chờ nấu/cắt', dot: 'bg-amber-500', text: 'text-amber-700' },
  { id: 'in_progress', label: 'Đang sản xuất', dot: 'bg-sky-500', text: 'text-sky-700' },
  { id: 'qc', label: 'Kiểm tra QC', dot: 'bg-indigo-500', text: 'text-indigo-700' },
  { id: 'completed', label: 'Hoàn thành', dot: 'bg-emerald-600', text: 'text-emerald-700' }, // semantic-status
];

const STATUS_MAP = Object.fromEntries(PRODUCTION_STATUS_LIST.map((s) => [s.id, s]));

const BATCH_SLOT_OPTIONS = [
  { value: 'Mẻ sáng 05:00', label: 'Mẻ sáng 05:00' },
  { value: 'Mẻ trưa 10:30', label: 'Mẻ trưa 10:30' },
  { value: 'Mẻ chiều 14:00', label: 'Mẻ chiều 14:00' },
  { value: 'Mẻ tối 19:00', label: 'Mẻ tối 19:00' },
  { value: 'Theo đơn đặt', label: 'Theo đơn đặt' },
];

const PRODUCTION_MODES = [
  { value: 'batch', label: 'Lệnh sản xuất mẻ' },
  { value: 'perfume_split', label: 'Chiết tách nước hoa 100ml sang 10ml' },
  { value: 'garment_cmt', label: 'Cắt-May CMT/FOB 4 công đoạn' },
  { value: 'herbal_decoct', label: 'Bốc thuốc Đông y & Sắc sẵn' },
  { value: 'flower_gift', label: 'Cắm hoa / Giỏ quà theo công thức' },
  { value: 'alu_cabinet', label: 'Cắt cửa nhôm / Tủ bếp W×H' },
  { value: 'cnc_outsource', label: 'Gia công CNC / Thuê ngoài & Phế liệu' },
];

const CMT_STAGES = [
  '1. Cắt vải theo rập',
  '2. May chuyền / Gia công',
  '3. In DTF / Thêu logo',
  '4. Ủi & Đóng gói QC',
];

function createInitialForm({ products = [], branches = [], staffList = [] }) {
  const targetCandidates = (products || []).filter((p) => p && !p.isMaterial);
  const firstProd = targetCandidates[0] || products[0] || null;
  const firstBranch = branches[0]?.id || 'KHO-100001';
  const defaultStaff = staffList[0]?.name || '';
  return {
    id: '',
    productId: firstProd?.id || '',
    qty: '10',
    mode: 'batch',
    batchSlot: 'Mẻ sáng 05:00',
    status: 'queued',
    branchId: firstBranch,
    staffName: defaultStaff,
    laborCost: '0',
    overheadCost: '0',
    wastageQty: '0',
    scrapRecoveredQty: '0',
    scrapNote: '',
    techPackUrl: '',
    outsourceVendor: '',
    cmtStage: CMT_STAGES[0],
    widthMm: '1200',
    heightMm: '2200',
    sourceFullMl: '100',
    vialMl: '10',
    decoctDueTime: '17:00',
    note: '',
    customMaterials: null,
  };
}

export default function ProductionOrdersPage({
  user = null,
  wsId = '',
  isDemoMode = false,
  preset = null,
  products = [],
  productionOrders = [],
  branches = [],
  staffList = [],
  onLocalOrderSave,
  onLocalOrderDelete,
  onLocalProductsPatch,
  onLocalCashbookAdd,
  onToast,
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [slotFilter, setSlotFilter] = useState('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState(() => createInitialForm({ products, branches, staffList }));
  const [confirmCompleteOrder, setConfirmCompleteOrder] = useState(null);
  const [confirmDeleteOrder, setConfirmDeleteOrder] = useState(null);
  const [printOrder, setPrintOrder] = useState(null);

  const productsById = useMemo(() => {
    const map = new Map();
    (products || []).forEach((p) => {
      if (p?.id) map.set(p.id, p);
    });
    return map;
  }, [products]);

  const targetProductOptions = useMemo(() => {
    const list = (products || []).filter((p) => p && !p.isMaterial && p.active !== false);
    if (list.length === 0) return [{ value: '', label: 'Chưa có sản phẩm' }];
    return list.map((p) => ({
      value: p.id,
      label: `${p.displayName || p.name}${p.isSemiFinished ? ' (Bán thành phẩm)' : ''}`,
    }));
  }, [products]);

  const materialOptions = useMemo(() => {
    return (products || [])
      .filter((p) => p && p.active !== false)
      .map((p) => ({
        value: p.id,
        label: `${p.displayName || p.name} (Tồn: ${Number(p.stock) || 0} ${p.unit || ''})`,
      }));
  }, [products]);

  const branchOptions = useMemo(() => {
    if (!Array.isArray(branches) || branches.length === 0) {
      return [{ value: 'KHO-100001', label: 'Kho Tổng' }];
    }
    return branches.map((b) => ({ value: b.id, label: b.name || b.id }));
  }, [branches]);

  const activeOrders = useMemo(
    () => (productionOrders || []).filter((o) => o && o.active !== false && o.status !== 'cancelled'),
    [productionOrders]
  );

  const kpiStats = useMemo(() => {
    const queued = activeOrders.filter((o) => o.status === 'draft' || o.status === 'queued').length;
    const running = activeOrders.filter((o) => o.status === 'in_progress' || o.status === 'qc').length;
    const completed = activeOrders.filter((o) => o.status === 'completed').length;
    let shortageCount = 0;
    activeOrders.forEach((o) => {
      if (o.status === 'completed') return;
      const mats = Array.isArray(o.materials) ? o.materials : [];
      const hasMissing = mats.some((m) => {
        const p = productsById.get(m.materialId);
        return (Number(p?.stock) || 0) < (Number(m.qtyNeeded) || 0);
      });
      if (hasMissing) shortageCount += 1;
    });
    return { queued, running, completed, shortageCount };
  }, [activeOrders, productsById]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeOrders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (slotFilter !== 'ALL' && (o.batchSlot || '') !== slotFilter) return false;
      if (!q) return true;
      return (
        String(o.id || '').toLowerCase().includes(q) ||
        String(o.productName || '').toLowerCase().includes(q) ||
        String(o.staffName || '').toLowerCase().includes(q) ||
        String(o.outsourceVendor || '').toLowerCase().includes(q)
      );
    });
  }, [activeOrders, query, statusFilter, slotFilter]);

  const selectedProduct = productsById.get(form.productId) || null;

  const computedBomRows = useMemo(() => {
    const batchQty = Math.max(0, Number(form.qty) || 0);
    if (Array.isArray(form.customMaterials)) {
      return form.customMaterials.map((m) => {
        const prod = productsById.get(m.materialId);
        const perUnit = Number(m.perUnitQty);
        const qtyNeeded =
          Number.isFinite(perUnit) && perUnit > 0
            ? Math.round(perUnit * Math.max(1, batchQty) * 10000) / 10000
            : Math.round((Number(m.qtyNeeded) || 0) * 10000) / 10000;
        const stockAvail = Math.max(0, Number(prod?.stock) || 0);
        return {
          materialId: m.materialId,
          materialName: prod?.displayName || prod?.name || m.materialName || m.materialId,
          unit: prod?.unit || m.unit || '',
          perUnitQty: Number.isFinite(perUnit) ? perUnit : batchQty > 0 ? qtyNeeded / batchQty : qtyNeeded,
          qtyNeeded,
          unitCost: Number(prod?.cost ?? m.unitCost ?? 0) || 0,
          stockAvail,
          shortage: Math.max(0, Math.round((qtyNeeded - stockAvail) * 10000) / 10000),
        };
      });
    }

    const recipe = Array.isArray(selectedProduct?.recipe) ? selectedProduct.recipe : [];
    const areaSqm =
      form.mode === 'alu_cabinet'
        ? Math.max(0.01, ((Number(form.widthMm) || 0) * (Number(form.heightMm) || 0)) / 1000000)
        : 1;
    const multiplier = form.mode === 'alu_cabinet' ? batchQty * areaSqm : batchQty;

    return recipe.map((r) => {
      const mat = productsById.get(r.materialId);
      const perUnit = Math.max(0, Number(r.qty) || 0);
      const qtyNeeded = Math.round(perUnit * multiplier * 10000) / 10000;
      const stockAvail = Math.max(0, Number(mat?.stock) || 0);
      return {
        materialId: r.materialId,
        materialName: mat?.displayName || mat?.name || r.materialId,
        unit: mat?.unit || '',
        perUnitQty: perUnit,
        qtyNeeded,
        unitCost: Number(mat?.cost) || 0,
        stockAvail,
        shortage: Math.max(0, Math.round((qtyNeeded - stockAvail) * 10000) / 10000),
      };
    });
  }, [form.customMaterials, form.qty, form.mode, form.widthMm, form.heightMm, selectedProduct, productsById]);

  const bomShortageCount = useMemo(
    () => computedBomRows.filter((r) => r.shortage > 0).length,
    [computedBomRows]
  );

  const previewUnitCost = useMemo(() => {
    const qty = Math.max(0, Number(form.qty) || 0);
    if (qty <= 0) return 0;
    const matTotal = computedBomRows.reduce((s, r) => s + r.qtyNeeded * r.unitCost, 0);
    const labor = Math.max(0, Number(form.laborCost) || 0);
    const overhead = Math.max(0, Number(form.overheadCost) || 0);
    return Math.round((matTotal + labor + overhead) / qty);
  }, [computedBomRows, form.qty, form.laborCost, form.overheadCost]);

  const openCreateDrawer = () => {
    setFormError('');
    setForm(createInitialForm({ products, branches, staffList }));
    setDrawerOpen(true);
  };

  const openEditDrawer = (order) => {
    setFormError('');
    setForm({
      id: order.id || '',
      productId: order.productId || '',
      qty: String(order.qty ?? 1),
      mode: order.mode || 'batch',
      batchSlot: order.batchSlot || 'Mẻ sáng 05:00',
      status: order.status || 'queued',
      branchId: order.branchId || branches[0]?.id || 'KHO-100001',
      staffName: order.staffName || '',
      laborCost: String(order.laborCost ?? 0),
      overheadCost: String(order.overheadCost ?? 0),
      wastageQty: String(order.wastageQty ?? 0),
      scrapRecoveredQty: String(order.scrapRecoveredQty ?? 0),
      scrapNote: order.scrapNote || '',
      techPackUrl: order.techPackUrl || '',
      outsourceVendor: order.outsourceVendor || '',
      cmtStage: order.cmtStage || CMT_STAGES[0],
      widthMm: String(order.widthMm ?? 1200),
      heightMm: String(order.heightMm ?? 2200),
      sourceFullMl: String(order.sourceFullMl ?? 100),
      vialMl: String(order.vialMl ?? 10),
      decoctDueTime: order.decoctDueTime || '17:00',
      note: order.note || '',
      customMaterials: Array.isArray(order.materials)
        ? order.materials.map((m) => ({
            materialId: m.materialId,
            materialName: m.materialName,
            qtyNeeded: m.qtyNeeded,
            perUnitQty: Number(order.qty) > 0 ? Number(m.qtyNeeded) / Number(order.qty) : Number(m.qtyNeeded),
            unitCost: m.unitCost,
          }))
        : null,
      stockApplied: Boolean(order.stockApplied),
    });
    setDrawerOpen(true);
  };

  const handleAddBomMaterial = () => {
    const firstMat = products.find((p) => p && p.isMaterial) || products[0];
    if (!firstMat) return;
    const base = Array.isArray(form.customMaterials)
      ? form.customMaterials
      : computedBomRows.map((r) => ({
          materialId: r.materialId,
          materialName: r.materialName,
          perUnitQty: r.perUnitQty,
          qtyNeeded: r.qtyNeeded,
          unitCost: r.unitCost,
        }));
    setForm((prev) => ({
      ...prev,
      customMaterials: [
        ...base,
        {
          materialId: firstMat.id,
          materialName: firstMat.displayName || firstMat.name,
          perUnitQty: 1,
          qtyNeeded: Math.max(1, Number(prev.qty) || 1),
          unitCost: Number(firstMat.cost) || 0,
        },
      ],
    }));
  };

  const persistOrder = async (payloadOrder) => {
    setSaving(true);
    setFormError('');
    try {
      const res = await saveProductionOrderTransaction({
        user,
        wsId,
        order: payloadOrder,
        products,
        isDemoMode,
      });
      onLocalOrderSave?.(res.order);
      if (Array.isArray(res.updatedProducts) && res.updatedProducts.length > 0) {
        onLocalProductsPatch?.(res.updatedProducts);
      }
      if (res.txnEntry) {
        onLocalCashbookAdd?.(res.txnEntry);
      }
      onToast?.(
        res.order.status === 'completed'
          ? `Đã hoàn thành lệnh ${res.order.id} và tự động cập nhật tồn kho`
          : `Đã lưu lệnh sản xuất ${res.order.id}`,
        'success'
      );
      setDrawerOpen(false);
    } catch (err) {
      const msg = translateAppError(err, 'Không thể lưu lệnh sản xuất. Vui lòng thử lại.');
      setFormError(msg);
      onToast?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    const qtyNum = Number(form.qty);
    if (!form.productId) {
      setFormError('Vui lòng chọn thành phẩm hoặc bán thành phẩm cần sản xuất.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setFormError('Số lượng mẻ sản xuất phải lớn hơn 0.');
      return;
    }
    const targetProd = productsById.get(form.productId);
    const payload = {
      ...(form.id ? { id: form.id } : {}),
      productId: form.productId,
      productName: targetProd?.displayName || targetProd?.name || 'Thành phẩm',
      unit: targetProd?.unit || 'Cái',
      qty: qtyNum,
      mode: form.mode,
      batchSlot: form.batchSlot,
      status: form.status,
      branchId: form.branchId,
      staffName: form.staffName || user?.displayName || 'Tổ sản xuất',
      laborCost: Math.max(0, Number(form.laborCost) || 0),
      overheadCost: Math.max(0, Number(form.overheadCost) || 0),
      wastageQty: Math.max(0, Number(form.wastageQty) || 0),
      scrapRecoveredQty: Math.max(0, Number(form.scrapRecoveredQty) || 0),
      scrapNote: String(form.scrapNote || '').trim(),
      techPackUrl: String(form.techPackUrl || '').trim(),
      outsourceVendor: String(form.outsourceVendor || '').trim(),
      cmtStage: form.mode === 'garment_cmt' ? form.cmtStage : '',
      widthMm: form.mode === 'alu_cabinet' ? Number(form.widthMm) || 0 : undefined,
      heightMm: form.mode === 'alu_cabinet' ? Number(form.heightMm) || 0 : undefined,
      sourceFullMl: form.mode === 'perfume_split' ? Number(form.sourceFullMl) || 100 : undefined,
      vialMl: form.mode === 'perfume_split' ? Number(form.vialMl) || 10 : undefined,
      decoctDueTime: form.mode === 'herbal_decoct' ? form.decoctDueTime : '',
      note: String(form.note || '').trim(),
      stockApplied: Boolean(form.stockApplied),
      materials: computedBomRows.map((r) => ({
        materialId: r.materialId,
        materialName: r.materialName,
        qtyNeeded: r.qtyNeeded,
        unitCost: r.unitCost,
      })),
      date: getTodayKey(),
    };

    if (payload.status === 'completed' && !payload.stockApplied) {
      setConfirmCompleteOrder(payload);
      return;
    }
    await persistOrder(payload);
  };

  const handleQuickComplete = (order) => {
    setConfirmCompleteOrder({ ...order, status: 'completed' });
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* 1-row Sticky Toolbar */}
      <header className="sm:sticky sm:top-0 z-30 shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 min-w-0">
          <Factory className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
          <span className="text-sm font-bold text-slate-900 truncate">
            {preset?.moduleLabels?.production_orders || 'Lệnh sản xuất & Gia công'}
          </span>
          <span className="text-xs font-light text-slate-600 shrink-0 tabular-nums">
            &bull; {filteredOrders.length} lệnh
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã MFG-, tên SP..."
              className="h-9 pl-8 pr-3 w-44 sm:w-56 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <FilterDropdown
            label="Ca / Mẻ"
            value={slotFilter}
            onChange={setSlotFilter}
            widthClass="w-36"
            options={[{ value: 'ALL', label: 'Tất cả ca mẻ' }, ...BATCH_SLOT_OPTIONS]}
          />
          <button
            type="button"
            onClick={openCreateDrawer}
            className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tạo lệnh SX</span>
          </button>
        </div>
      </header>

      {/* Flat Divider 4-KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white">
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Chờ sản xuất / Nháp</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{kpiStats.queued} lệnh</div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Đang làm / Kiểm tra QC</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{kpiStats.running} lệnh</div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Đã hoàn thành</div>
          <div className="text-sm font-bold text-emerald-700 tabular-nums mt-0.5">{kpiStats.completed} lệnh</div> {/* // semantic-status */}
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-600">Cảnh báo thiếu NVL (BOM)</div>
          <div className={`text-sm font-bold tabular-nums mt-0.5 ${kpiStats.shortageCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {kpiStats.shortageCount} lệnh
          </div>
        </div>
      </div>

      {/* 5-Stage Pipeline Filter Tabs */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 flex items-center gap-4 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
            statusFilter === 'ALL'
              ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Tất cả ({activeOrders.length})
        </button>
        {PRODUCTION_STATUS_LIST.map((st) => {
          const cnt = activeOrders.filter((o) => o.status === st.id).length;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap inline-flex items-center gap-1.5 transition ${
                statusFilter === st.id
                  ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
              <span>{st.label} ({cnt})</span>
            </button>
          );
        })}
      </div>

      {/* Body: Desktop Table + Mobile List */}
      <div className="flex-1 min-h-0 overflow-y-auto fdl-thin-scroll bg-white">
        <div className="hidden md:block">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              <tr>
                <th className="py-2.5 px-4">Mã lệnh</th>
                <th className="py-2.5 px-3">Thành phẩm / Mẻ</th>
                <th className="py-2.5 px-3 text-right">Sản lượng</th>
                <th className="py-2.5 px-3">Ca / Công đoạn</th>
                <th className="py-2.5 px-3">Dự trù NVL</th>
                <th className="py-2.5 px-3 text-right">Giá vốn/ĐV</th>
                <th className="py-2.5 px-3">Trạng thái</th>
                <th className="py-2.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 font-light">
                    Chưa có lệnh sản xuất nào. Bấm &ldquo;Tạo lệnh SX&rdquo; để bắt đầu.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => {
                  const st = STATUS_MAP[ord.status] || STATUS_MAP.queued;
                  const mats = Array.isArray(ord.materials) ? ord.materials : [];
                  const missing =
                    ord.status !== 'completed' &&
                    mats.some((m) => (Number(productsById.get(m.materialId)?.stock) || 0) < (Number(m.qtyNeeded) || 0));
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        <div>{ord.id}</div>
                        <div className="text-[11px] font-light text-slate-500">{formatDmy(ord.dateStr || ord.date)}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{ord.productName}</div>
                        <div className="text-[11px] font-light text-slate-600">
                          {ord.staffName || 'Tổ sản xuất'}
                          {ord.outsourceVendor ? ` • Gia công: ${ord.outsourceVendor}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                        {ord.qty} {ord.unit || ''}
                        {Number(ord.wastageQty) > 0 && (
                          <div className="text-[11px] font-light text-rose-600">Hao: {ord.wastageQty}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <div>{ord.batchSlot || 'Mẻ tiêu chuẩn'}</div>
                        {ord.cmtStage && <div className="text-[11px] text-slate-500">{ord.cmtStage}</div>}
                      </td>
                      <td className="py-2.5 px-3">
                        {missing ? (
                          <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" /> Thiếu NVL
                          </span>
                        ) : (
                          <span className="text-slate-700 tabular-nums">{mats.length} loại NVL</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-900">
                        {formatVnd(ord.computedUnitCost || 0)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${st.text}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                          <span>{st.label}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {ord.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => handleQuickComplete(ord)}
                              className="h-7 px-2.5 rounded-md border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold hover:brightness-95 transition"
                            >
                              Hoàn thành
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPrintOrder(ord)}
                            title="In lệnh A4/A5"
                            className="h-7 w-7 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDrawer(ord)}
                            className="h-7 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                          >
                            Sửa
                          </button>
                          {ord.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOrder(ord)}
                              title="Hủy lệnh"
                              className="h-7 w-7 rounded-md border border-slate-200 bg-white hover:bg-rose-50 text-rose-600 inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <MobileListView
          isEmpty={filteredOrders.length === 0}
          emptyText="Chưa có lệnh sản xuất nào. Bấm Tạo lệnh SX để bắt đầu."
        >
          {filteredOrders.map((ord) => {
            const st = STATUS_MAP[ord.status] || STATUS_MAP.queued;
            return (
              <MobileListRow
                key={ord.id}
                title={ord.productName}
                rightTop={`${ord.qty} ${ord.unit || ''}`}
                subtitle={`${ord.id} • ${ord.batchSlot || 'Mẻ chuẩn'}`}
                rightBottom={
                  <span className={`inline-flex items-center gap-1 font-medium ${st.text}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                    <span>{st.label}</span>
                  </span>
                }
                footer={
                  <div className="w-full flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-600 tabular-nums">
                      Vốn/ĐV: {formatVnd(ord.computedUnitCost || 0)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {ord.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleQuickComplete(ord);
                          }}
                          className="h-8 px-2.5 rounded-md bg-[var(--fdl-primary)] text-white text-xs font-semibold"
                        >
                          Hoàn thành
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPrintOrder(ord);
                        }}
                        className="h-8 px-2.5 rounded-md border border-slate-200 text-xs text-slate-700"
                      >
                        In
                      </button>
                    </div>
                  </div>
                }
                onClick={() => openEditDrawer(ord)}
              />
            );
          })}
        </MobileListView>
      </div>

      {/* 2-Column SideDrawer: Left = Batch Info, Right = BOM Shortage Preview */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={form.id ? `Lệnh sản xuất ${form.id}` : 'Tạo Lệnh sản xuất mới (MFG-)'}
        subtitle="Dự trù BOM tự động trước khi chạy mẻ & đồng bộ tồn kho"
        widthClass="max-w-3xl"
        onSubmit={handleSubmitForm}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {saving ? 'Đang lưu...' : form.status === 'completed' ? 'Hoàn thành & Nhập kho' : 'Lưu lệnh sản xuất'}
            </button>
          </>
        }
      >
        {formError && (
          <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-700 font-medium">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Left Column */}
          <div className="md:col-span-6 space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Chế độ / Ngành sản xuất
              </label>
              <SaasSelect
                size="md"
                value={form.mode}
                onChange={(val) => setForm((p) => ({ ...p, mode: val }))}
                options={PRODUCTION_MODES}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Thành phẩm / Bán thành phẩm đầu ra
              </label>
              <SaasSelect
                size="md"
                value={form.productId}
                onChange={(val) => setForm((p) => ({ ...p, productId: val, customMaterials: null }))}
                options={targetProductOptions}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Số lượng đầu ra ({selectedProduct?.unit || 'ĐV'})
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={form.qty}
                  onChange={(e) => setForm((p) => ({ ...p, qty: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Hao hụt / Cháy lỗi
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.wastageQty}
                  onChange={(e) => setForm((p) => ({ ...p, wastageQty: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
            </div>

            {form.mode === 'perfume_split' && (
              <div className="grid grid-cols-2 gap-2.5 border-l-2 border-[var(--fdl-primary)] pl-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Chai gốc (ml)</label>
                  <input
                    type="number"
                    value={form.sourceFullMl}
                    onChange={(e) => setForm((p) => ({ ...p, sourceFullMl: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Ống chiết (ml)</label>
                  <input
                    type="number"
                    value={form.vialMl}
                    onChange={(e) => setForm((p) => ({ ...p, vialMl: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
              </div>
            )}

            {form.mode === 'alu_cabinet' && (
              <div className="grid grid-cols-2 gap-2.5 border-l-2 border-[var(--fdl-primary)] pl-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Rộng W (mm)</label>
                  <input
                    type="number"
                    value={form.widthMm}
                    onChange={(e) => setForm((p) => ({ ...p, widthMm: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Cao H (mm)</label>
                  <input
                    type="number"
                    value={form.heightMm}
                    onChange={(e) => setForm((p) => ({ ...p, heightMm: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
              </div>
            )}

            {form.mode === 'garment_cmt' && (
              <div className="border-l-2 border-[var(--fdl-primary)] pl-3">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Công đoạn CMT/FOB</label>
                <SaasSelect
                  size="md"
                  value={form.cmtStage}
                  onChange={(val) => setForm((p) => ({ ...p, cmtStage: val }))}
                  options={CMT_STAGES}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ca / Khung mẻ</label>
                <SaasSelect
                  size="md"
                  value={form.batchSlot}
                  onChange={(val) => setForm((p) => ({ ...p, batchSlot: val }))}
                  options={BATCH_SLOT_OPTIONS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Trạng thái lệnh</label>
                <SaasSelect
                  size="md"
                  value={form.status}
                  onChange={(val) => setForm((p) => ({ ...p, status: val }))}
                  options={PRODUCTION_STATUS_LIST.map((s) => ({ value: s.id, label: s.label }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Chi phí nhân công / Gia công</label>
                <input
                  type="number"
                  min="0"
                  value={form.laborCost}
                  onChange={(e) => setForm((p) => ({ ...p, laborCost: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Chi phí phụ / Bao bì</label>
                <input
                  type="number"
                  min="0"
                  value={form.overheadCost}
                  onChange={(e) => setForm((p) => ({ ...p, overheadCost: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Kho thực hiện</label>
                <SaasSelect
                  size="md"
                  value={form.branchId}
                  onChange={(val) => setForm((p) => ({ ...p, branchId: val }))}
                  options={branchOptions}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tổ trưởng / Thợ chính</label>
                <input
                  type="text"
                  value={form.staffName}
                  onChange={(e) => setForm((p) => ({ ...p, staffName: e.target.value }))}
                  placeholder="Tên người phụ trách"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Đơn vị gia công ngoài</label>
                <input
                  type="text"
                  value={form.outsourceVendor}
                  onChange={(e) => setForm((p) => ({ ...p, outsourceVendor: e.target.value }))}
                  placeholder="Xưởng xi mạ / Thêu..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Link bản vẽ CNC / Tech Pack</label>
                <input
                  type="text"
                  value={form.techPackUrl}
                  onChange={(e) => setForm((p) => ({ ...p, techPackUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
                />
              </div>
            </div>

            {form.mode === 'cnc_outsource' && (
              <div className="grid grid-cols-2 gap-2.5 border-l-2 border-slate-300 pl-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Phế liệu thu hồi (kg)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.scrapRecoveredQty}
                    onChange={(e) => setForm((p) => ({ ...p, scrapRecoveredQty: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Loại phế liệu</label>
                  <input
                    type="text"
                    value={form.scrapNote}
                    onChange={(e) => setForm((p) => ({ ...p, scrapNote: e.target.value }))}
                    placeholder="Đầu mẩu Inox 304..."
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ghi chú sản xuất</label>
              <textarea
                rows={2}
                value={form.note}
                onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                placeholder="Ghi chú nhiệt độ lò, yêu cầu kiểm tra QC..."
                className="w-full p-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
          </div>

          {/* Right Column: BOM Shortage Preview */}
          <div className="md:col-span-6 space-y-3 border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-900">Bảng Dự trù Nguyên liệu (BOM)</div>
                <div className="text-[11px] font-light text-slate-600">
                  Tự nhân hệ số mẻ và kiểm tra thiếu kho trước khi chạy
                </div>
              </div>
              <button
                type="button"
                onClick={handleAddBomMaterial}
                className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3 h-3" /> Thêm NVL
              </button>
            </div>

            {bomShortageCount > 0 && (
              <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-700 font-medium">
                Cảnh báo: Có {bomShortageCount} nguyên liệu không đủ tồn kho cho mẻ này.
              </div>
            )}

            <div className="divide-y divide-slate-100 border-t border-b border-slate-200">
              {computedBomRows.length === 0 ? (
                <div className="py-6 text-center text-xs font-light text-slate-500">
                  Sản phẩm này chưa có định lượng BOM. Bấm &ldquo;Thêm NVL&rdquo; để khai báo nguyên liệu cho mẻ.
                </div>
              ) : (
                computedBomRows.map((row, idx) => {
                  const isMissing = row.shortage > 0;
                  return (
                    <div
                      key={`${row.materialId}-${idx}`}
                      className={`py-2.5 space-y-1.5 ${isMissing ? 'border-l-2 border-rose-500 pl-2.5' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {Array.isArray(form.customMaterials) ? (
                            <SaasSelect
                              value={row.materialId}
                              onChange={(val) => {
                                const mp = productsById.get(val);
                                setForm((p) => ({
                                  ...p,
                                  customMaterials: p.customMaterials.map((m, i) =>
                                    i === idx
                                      ? {
                                          ...m,
                                          materialId: val,
                                          materialName: mp?.displayName || mp?.name || val,
                                          unitCost: Number(mp?.cost) || 0,
                                        }
                                      : m
                                  ),
                                }));
                              }}
                              options={materialOptions}
                            />
                          ) : (
                            <div className="font-semibold text-slate-900 truncate">{row.materialName}</div>
                          )}
                        </div>
                        {Array.isArray(form.customMaterials) && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                customMaterials: p.customMaterials.filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px] items-center">
                        <div className="text-slate-600 tabular-nums">
                          Tồn kho: <strong className="text-slate-900">{row.stockAvail} {row.unit}</strong>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-slate-600">Cần:</span>
                          {Array.isArray(form.customMaterials) ? (
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.qtyNeeded}
                              onChange={(e) => {
                                const nextNeed = Math.max(0, Number(e.target.value) || 0);
                                const bQty = Math.max(1, Number(form.qty) || 1);
                                setForm((p) => ({
                                  ...p,
                                  customMaterials: p.customMaterials.map((m, i) =>
                                    i === idx ? { ...m, qtyNeeded: nextNeed, perUnitQty: nextNeed / bQty } : m
                                  ),
                                }));
                              }}
                              className="w-16 h-7 px-1.5 rounded border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                            />
                          ) : (
                            <strong className="text-slate-900 tabular-nums">{row.qtyNeeded} {row.unit}</strong>
                          )}
                        </div>
                        <div className="text-right tabular-nums">
                          {isMissing ? (
                            <span className="text-rose-600 font-semibold">Thiếu {row.shortage}</span>
                          ) : (
                            <span className="text-emerald-700 font-medium">Đủ NVL</span> // semantic-status
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Tổng chi phí NVL ước tính</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatVnd(computedBomRows.reduce((s, r) => s + r.qtyNeeded * r.unitCost, 0))}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Nhân công &amp; Gia công + Phụ phí</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatVnd((Number(form.laborCost) || 0) + (Number(form.overheadCost) || 0))}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                <span className="font-bold text-slate-900">Giá vốn thực tế / 1 {selectedProduct?.unit || 'ĐV'}</span>
                <span className="text-sm font-bold text-[var(--fdl-primary-text)] tabular-nums">
                  {formatVnd(previewUnitCost)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </SideDrawer>

      {/* A4/A5 Print Preview Modal */}
      {printOrder && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setPrintOrder(null)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between print:hidden">
              <div className="text-sm font-bold text-slate-900">Phiếu Lệnh Sản Xuất A4/A5 — {printOrder.id}</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-8 px-3.5 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> In phiếu
                </button>
                <button
                  type="button"
                  onClick={() => setPrintOrder(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-xs text-slate-900">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-base font-bold">LỆNH SẢN XUẤT &amp; GIA CÔNG</div>
                  <div className="text-slate-600 mt-0.5">Mã lệnh: <strong className="font-mono">{printOrder.id}</strong></div>
                </div>
                <div className="text-right">
                  <div>Ngày: {formatDmy(printOrder.dateStr || printOrder.date)}</div>
                  <div>{printOrder.batchSlot || 'Mẻ tiêu chuẩn'}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>Thành phẩm: <strong>{printOrder.productName}</strong></div>
                <div>Sản lượng: <strong className="tabular-nums">{printOrder.qty} {printOrder.unit || ''}</strong></div>
                <div>Phụ trách: <strong>{printOrder.staffName || 'Tổ sản xuất'}</strong></div>
                <div>Trạng thái: <strong>{STATUS_MAP[printOrder.status]?.label || printOrder.status}</strong></div>
              </div>
              <table className="w-full border-collapse border border-slate-200 text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="border border-slate-200 px-2.5 py-1.5 text-left">Nguyên vật liệu (BOM)</th>
                    <th className="border border-slate-200 px-2.5 py-1.5 text-right">Định mức xuất</th>
                    <th className="border border-slate-200 px-2.5 py-1.5 text-right">Đơn giá vốn</th>
                  </tr>
                </thead>
                <tbody>
                  {(printOrder.materials || []).map((m, i) => (
                    <tr key={i}>
                      <td className="border border-slate-200 px-2.5 py-1.5">{m.materialName || m.materialId}</td>
                      <td className="border border-slate-200 px-2.5 py-1.5 text-right tabular-nums">{m.qtyNeeded}</td>
                      <td className="border border-slate-200 px-2.5 py-1.5 text-right tabular-nums">{formatVnd(m.unitCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {printOrder.note && <div className="text-slate-700">Ghi chú: {printOrder.note}</div>}
              <div className="grid grid-cols-2 gap-8 pt-6 text-center">
                <div>
                  <div className="font-semibold">Người lập lệnh</div>
                  <div className="text-[11px] text-slate-500 mt-10">(Ký, ghi rõ họ tên)</div>
                </div>
                <div>
                  <div className="font-semibold">Tổ sản xuất / QC nhận</div>
                  <div className="text-[11px] text-slate-500 mt-10">(Ký, ghi rõ họ tên)</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmCompleteOrder)}
        tone="primary"
        title={`Xác nhận hoàn thành ${confirmCompleteOrder?.id || 'lệnh sản xuất'}?`}
        description={`Hệ thống sẽ tự động cộng ${confirmCompleteOrder?.qty || 0} ${confirmCompleteOrder?.unit || ''} thành phẩm vào kho, trừ toàn bộ nguyên liệu theo BOM và cập nhật giá vốn mới.`}
        confirmLabel="Hoàn thành & Cập nhật kho"
        onConfirm={() => {
          if (confirmCompleteOrder) persistOrder(confirmCompleteOrder);
        }}
        onClose={() => setConfirmCompleteOrder(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteOrder)}
        tone="danger"
        title={`Hủy lệnh sản xuất ${confirmDeleteOrder?.id || ''}?`}
        description="Lệnh sản xuất sẽ được đánh dấu đã hủy và không thể hoàn tác."
        confirmLabel="Xác nhận hủy"
        onConfirm={() => {
          if (confirmDeleteOrder) {
            onLocalOrderDelete?.(confirmDeleteOrder.id);
            onToast?.(`Đã hủy lệnh ${confirmDeleteOrder.id}`, 'info');
          }
        }}
        onClose={() => setConfirmDeleteOrder(null)}
      />
    </div>
  );
}
