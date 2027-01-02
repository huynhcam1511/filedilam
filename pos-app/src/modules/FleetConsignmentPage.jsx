import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Package,
  Plus,
  Printer,
  Search,
  Sparkles,
  Truck,
  Upload,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { translateAppError } from '../services/errorMessages';
import {
  FNB_DELIVERY_APP_COMMISSIONS,
  computeFoodAppCommission,
} from '../services/fnbHelpers';
import { resolveWorkspaceEnabledModules } from '../services/industryPresets';
import {
  MAX_CONTRACT_IMAGE_CHARS,
  compressSampleImageToDataUrl,
  createLossAdjustmentTransaction,
  createTripManifestTransaction,
  generateRecordId,
  recordOrderDeliveryBatch,
  saveWaybillTransaction,
  saveWorkspaceSubdoc,
} from '../services/posStore';
import { buildQrSvgDataUrl } from '../services/qrSvg';
import { getTodayKey } from '../services/quota';
import { isSoftDeletedRecord } from '../services/setupProgress';
import {
  buildGhnHeavyWorkbook,
  buildGhnLightWorkbook,
  buildGhtkWorkbook,
  buildJtExpressWorkbook,
  buildVietPostWorkbook,
  computeOrderDeliveryProgress,
  exportDeliveryBatchManifest,
  filterUnpushedCarrierOrders,
  normalizeExcelHeaderKey,
  parseEcommerceOrdersExcel,
} from '../services/shippingExcel';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

function formatIsoToDmy(iso) {
  const s = String(iso || '').trim();
  if (!s) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}

function getDaysSinceOrder(order) {
  const raw = String(order?.date || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!m) return 0;
  const ts = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((today - ts) / 86400000));
}

const TAB_OPTIONS = [
  { value: 'trips', label: 'Chuyến xe & Đội xe (TRP)' },
  { value: 'waybills', label: 'Phiếu Ký gửi (WB)' },
  { value: 'ecommerce', label: 'Sàn TMĐT / Live & Đối soát COD' },
  { value: 'delivery_batches', label: 'Giao nhiều đợt Công trình (DLV)' },
];

const TRIP_STATUS_OPTIONS = [
  { value: 'gathering', label: 'Đang gom hàng' },
  { value: 'in_transit', label: 'Xuất bến' },
  { value: 'arrived', label: 'Đến bến đích' },
  { value: 'completed', label: 'Hoàn thành' },
];

const FREIGHT_PAYER_OPTIONS = [
  { value: 'sender', label: 'Người gửi trả' },
  { value: 'receiver', label: 'Đầu nhận thu hộ' },
  { value: 'monthly', label: 'Công nợ tháng' },
];

const CARRIER_EXPORT_CHOICES = [
  { value: 'vtp', label: 'Viettel Post (22 cột)' },
  { value: 'ghn_light', label: 'GHN - Hàng nhẹ' },
  { value: 'ghn_heavy', label: 'GHN - Hàng nặng' },
  { value: 'ghtk', label: 'GHTK' },
  { value: 'jnt', label: 'J&T Express' },
];

export function FleetConsignmentPage({
  user = null,
  wsId = '',
  workspace = null,
  shopBrand = null,
  isDemoMode = false,
  orders = [],
  products = [],
  partners = [],
  staffList = [],
  tripManifests = [],
  waybills = [],
  vehicleProfiles = [],
  cashbook = [],
  onSaveSubdoc,
  onSaveOrder,
  onCreateTripManifest,
  onRecordDeliveryBatch,
  onToast,
  onOpenTour,
}) {
  const enabledModuleSet = useMemo(
    () => new Set(resolveWorkspaceEnabledModules(workspace) || []),
    [workspace]
  );
  const availableTabOptions = useMemo(() => {
    const filtered = TAB_OPTIONS.filter((opt) => {
      if (opt.value === 'trips') return enabledModuleSet.has('fleet_transport');
      if (opt.value === 'waybills') return enabledModuleSet.has('waybill_consignment') || enabledModuleSet.has('fleet_transport');
      if (opt.value === 'delivery_batches') return enabledModuleSet.has('delivery_batches');
      return true;
    });
    return filtered.length > 0 ? filtered : [{ value: 'ecommerce', label: 'Sàn TMĐT / Live & Đối soát COD' }];
  }, [enabledModuleSet]);

  const [activeTab, setActiveTab] = useState(() => availableTabOptions[0]?.value || 'ecommerce');
  useEffect(() => {
    if (!availableTabOptions.some((t) => t.value === activeTab)) {
      setActiveTab(availableTabOptions[0]?.value || 'ecommerce');
    }
  }, [availableTabOptions, activeTab]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [tripViewMode, setTripViewMode] = useState('table'); // 'table' | 'kanban'

  const [localTrips, setLocalTrips] = useState(tripManifests);
  const [localWaybills, setLocalWaybills] = useState(waybills);
  const [localOrders, setLocalOrders] = useState(orders);
  const [localVehicles, setLocalVehicles] = useState(vehicleProfiles);

  useEffect(() => setLocalTrips(tripManifests), [tripManifests]);
  useEffect(() => setLocalWaybills(waybills), [waybills]);
  useEffect(() => setLocalOrders(orders), [orders]);
  useEffect(() => setLocalVehicles(vehicleProfiles), [vehicleProfiles]);

  const activeTrips = useMemo(
    () => (localTrips || []).filter((t) => t && !isSoftDeletedRecord(t)),
    [localTrips]
  );
  const activeWaybills = useMemo(
    () => (localWaybills || []).filter((w) => w && !isSoftDeletedRecord(w)),
    [localWaybills]
  );
  const activeOrders = useMemo(
    () => (localOrders || []).filter((o) => o && !isSoftDeletedRecord(o)),
    [localOrders]
  );
  const activeVehicles = useMemo(
    () => (localVehicles || []).filter((v) => v && !isSoftDeletedRecord(v)),
    [localVehicles]
  );

  // Confirm Dialog state
  const [confirmState, setConfirmState] = useState(null);

  // Trip Drawer State
  const [tripDrawerOpen, setTripDrawerOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState(null);
  const [tripForm, setTripForm] = useState({
    driverName: '',
    vehiclePlate: '',
    routeName: '',
    capacityKg: 2500,
    loadedKg: 0,
    status: 'gathering',
    fuelCost: 0,
    tollCost: 0,
    otherCost: 0,
    driverAdvance: 0,
    collectedCod: 0,
    containerNo: '',
    sealNo: '',
    temperatureC: '',
    crateIssuedQty: 0,
    crateReturnedQty: 0,
    crateNote: '',
    podPhotoUrl: '',
    orderIds: [],
    note: '',
  });
  const [savingTrip, setSavingTrip] = useState(false);

  // Waybill Drawer & Print Modal State
  const [wbDrawerOpen, setWbDrawerOpen] = useState(false);
  const [editingWb, setEditingWb] = useState(null);
  const [wbForm, setWbForm] = useState({
    senderPhone: '',
    senderName: '',
    receiverPhone: '',
    receiverName: '',
    destination: '',
    packageCount: 1,
    weightKg: 5,
    volumeM3: 0.1,
    freightFee: 50000,
    freightPayer: 'sender',
    codAmount: 0,
    tripId: '',
    status: 'at_origin',
    arrivedDepotDate: '',
    crateCount: 0,
    crateReturnedCount: 0,
    codSettledToSender: false,
    note: '',
  });
  const [savingWb, setSavingWb] = useState(false);
  const [printWb, setPrintWb] = useState(null);

  // Ecommerce & Livestream & COD Reconciliation State
  const [carrierExportType, setCarrierExportType] = useState('vtp');
  const [liveInputText, setLiveInputText] = useState('');
  const [ecomImportResult, setEcomImportResult] = useState(null);
  const [codReconRows, setCodReconRows] = useState([]);
  const [importingEcom, setImportingEcom] = useState(false);

  // Food App Commission Reconciliation State (PHASE 1.5)
  const [foodAppDefaultPct, setFoodAppDefaultPct] = useState(22);
  const [reconcilingFoodAppId, setReconcilingFoodAppId] = useState('');

  // Packaging BOM Deduction State (PHASE 6.5)
  const [packMaterialId, setPackMaterialId] = useState('');
  const [packQtyPerOrder, setPackQtyPerOrder] = useState(1);
  const [packOrderCount, setPackOrderCount] = useState(1);
  const [deductingPack, setDeductingPack] = useState(false);

  // Delivery Batch Drawer State (DLV-)
  const [dlvDrawerOpen, setDlvDrawerOpen] = useState(false);
  const [dlvTargetOrder, setDlvTargetOrder] = useState(null);
  const [dlvDriverName, setDlvDriverName] = useState('');
  const [dlvNote, setDlvNote] = useState('');
  const [dlvQtyMap, setDlvQtyMap] = useState({});
  const [savingDlv, setSavingDlv] = useState(false);
  const [projectFilter, setProjectFilter] = useState('ALL');

  const kpis = useMemo(() => {
    const tripExpenses = activeTrips.reduce(
      (s, t) =>
        s +
        (Number(t.totalExpenses) ||
          (Number(t.fuelCost) || 0) + (Number(t.tollCost) || 0) + (Number(t.otherCost) || 0)),
      0
    );
    const wbFreightSum = activeWaybills.reduce((s, w) => s + (Number(w.freightFee) || 0), 0);
    const wbCodPayable = activeWaybills
      .filter((w) => !w.codSettledToSender && Number(w.codAmount) > 0)
      .reduce((s, w) => s + (Number(w.codAmount) || 0), 0);
    const codOverdue7d = activeOrders.filter(
      (o) =>
        o.paymentMethod === 'cod' &&
        o.codStatus !== 'received' &&
        o.shippingStatus !== 'cancelled' &&
        o.shippingStatus !== 'returned' &&
        getDaysSinceOrder(o) > 7
    ).length;
    return {
      tripsCount: activeTrips.length,
      tripExpenses,
      wbFreightSum,
      wbCodPayable,
      codOverdue7d,
    };
  }, [activeTrips, activeWaybills, activeOrders]);

  const filteredTrips = useMemo(() => {
    const q = String(query || '').trim().toLowerCase();
    return activeTrips.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (q) {
        const hay = `${t.id || ''} ${t.driverName || ''} ${t.vehiclePlate || ''} ${t.routeName || ''} ${t.containerNo || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTrips, statusFilter, query]);

  const filteredWaybills = useMemo(() => {
    const q = String(query || '').trim().toLowerCase();
    return activeWaybills.filter((w) => {
      if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
      if (q) {
        const hay = `${w.id || ''} ${w.senderName || ''} ${w.senderPhone || ''} ${w.receiverName || ''} ${w.receiverPhone || ''} ${w.destination || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeWaybills, statusFilter, query]);

  const deliveryOrders = useMemo(() => {
    const q = String(query || '').trim().toLowerCase();
    return activeOrders.filter((o) => {
      if (o.shippingStatus === 'cancelled') return false;
      const pName = String(o.projectName || o.note || '').trim();
      if (projectFilter !== 'ALL' && pName !== projectFilter) return false;
      if (q) {
        const hay = `${o.id || ''} ${o.customerName || ''} ${o.customerPhone || ''} ${o.projectName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeOrders, projectFilter, query]);

  const projectOptions = useMemo(() => {
    const set = new Set(
      activeOrders.map((o) => String(o.projectName || '').trim()).filter(Boolean)
    );
    return [
      { value: 'ALL', label: 'Tất cả công trình' },
      ...Array.from(set).map((p) => ({ value: p, label: p })),
    ];
  }, [activeOrders]);

  const ctvCommissionRows = useMemo(() => {
    const map = new Map();
    activeOrders.forEach((o) => {
      if (o.status === 'cancelled' || o.shippingStatus === 'cancelled') return;
      const ctvName = String(o.ctvName || o.dropshipPartner || '').trim();
      const matchedPartner = (partners || []).find(
        (p) =>
          p &&
          (p.id === o.customerId || (o.customerPhone && p.phone === o.customerPhone)) &&
          String(p.group || '').toLowerCase().includes('ctv')
      );
      const label = ctvName || matchedPartner?.name || '';
      if (!label) return;
      const ratePct = Number(o.ctvCommissionPct || matchedPartner?.commissionPct || 10) || 10;
      const total = Number(o.total) || 0;
      const comm = Math.round((total * ratePct) / 100);
      const cur = map.get(label) || { name: label, ordersCount: 0, salesTotal: 0, commissionTotal: 0, ratePct };
      cur.ordersCount += 1;
      cur.salesTotal += total;
      cur.commissionTotal += comm;
      map.set(label, cur);
    });
    return Array.from(map.values());
  }, [activeOrders, partners]);

  const foodAppOrders = useMemo(
    () =>
      activeOrders.filter((o) =>
        /grabfood|shopeefood|xanh\s*sm|befood/i.test(String(o.channel || ''))
      ),
    [activeOrders]
  );

  const packagingMaterialOptions = useMemo(() => {
    const mats = (products || []).filter(
      (p) =>
        p &&
        !isSoftDeletedRecord(p) &&
        (p.isMaterial || /hộp|carton|túi|băng keo|chống sốc|bao bì|thùng|xốp/i.test(String(p.name || '')))
    );
    return mats.map((m) => ({
      value: m.id,
      label: `${m.displayName || m.name} (Tồn: ${Number(m.stock) || 0} ${m.unit || 'Cái'})`,
    }));
  }, [products]);

  const handleReconcileFoodAppOrder = async (ord) => {
    if (!ord?.id || reconcilingFoodAppId) return;
    setReconcilingFoodAppId(ord.id);
    try {
      const channelDefault =
        FNB_DELIVERY_APP_COMMISSIONS[String(ord.channel || '').trim()] ?? foodAppDefaultPct;
      const pct = Math.max(0, Math.min(90, Number(ord.platformCommissionPct ?? channelDefault) || 0));
      const { gross, platformFee: fee, netRevenue: net } = computeFoodAppCommission(
        ord.total,
        pct
      );
      const updated = {
        ...ord,
        total: gross,
        platformCommissionPct: pct,
        platformFee: fee,
        netRevenue: net,
        foodAppReconciled: true,
        foodAppReconciledDateStr: formatIsoToDmy(getTodayKey()),
      };
      if (typeof onSaveOrder === 'function') {
        await onSaveOrder(updated);
      } else if (typeof onSaveSubdoc === 'function') {
        await onSaveSubdoc('orders', updated, { isUpdate: true });
      } else {
        await saveWorkspaceSubdoc(wsId, 'orders', updated, { isDemoMode, isUpdate: true });
      }
      setLocalOrders((prev) => prev.map((o) => (o.id === ord.id ? updated : o)));
      onToast?.(`Đã đối soát đơn App ${ord.platformOrderId || ord.id} (Thực nhận ${formatVnd(net)})`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể đối soát đơn App giao đồ ăn.'), 'error');
    } finally {
      setReconcilingFoodAppId('');
    }
  };

  const handleDeductPackagingBom = async () => {
    const targetId = packMaterialId || packagingMaterialOptions[0]?.value;
    const mat = (products || []).find((p) => p && p.id === targetId);
    if (!mat) {
      onToast?.('Chưa có vật tư bao bì (Hộp / Túi / Băng keo) trong kho.', 'error');
      return;
    }
    const totalUsed = Math.max(0, (Number(packQtyPerOrder) || 0) * (Number(packOrderCount) || 0));
    if (totalUsed <= 0) {
      onToast?.('Số lượng vật tư đóng gói cần trừ phải > 0.', 'error');
      return;
    }
    setDeductingPack(true);
    try {
      const nextStock = Math.max(0, Math.round(((Number(mat.stock) || 0) - totalUsed) * 10000) / 10000);
      await saveWorkspaceSubdoc(
        wsId,
        'products',
        { ...mat, stock: nextStock },
        { isDemoMode, isUpdate: true }
      );
      await createLossAdjustmentTransaction({
        user,
        wsId,
        adjustment: {
          entryType: 'packaging_bom',
          productId: mat.id,
          productName: mat.displayName || mat.name,
          unit: mat.unit || 'Cái',
          qty: totalUsed,
          costImpact: Math.round(totalUsed * (Number(mat.cost) || 0)),
          reason: `Trừ vật tư đóng gói cho ${packOrderCount} đơn giao hàng`,
        },
        isDemoMode,
      });
      onToast?.(`Đã trừ ${totalUsed} ${mat.unit || 'Cái'} ${mat.name} vào chi phí đóng gói`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể trừ kho bao bì đóng gói.'), 'error');
    } finally {
      setDeductingPack(false);
    }
  };

  const inspectionAlerts = useMemo(() => {
    const todayIso = getTodayKey();
    const out = [];
    activeVehicles.forEach((v) => {
      const dueStr = String(v.nextServiceDate || v.inspectionDueDate || '').trim();
      if (!dueStr) return;
      out.push({
        id: v.id,
        plate: v.plate,
        model: v.model || 'Xe tải / Vận chuyển',
        dueStr,
        todayIso,
      });
    });
    return out;
  }, [activeVehicles]);

  // Open Trip Drawer
  const openTripDrawer = (trip = null) => {
    if (trip) {
      setEditingTrip(trip);
      setTripForm({
        driverName: trip.driverName || '',
        vehiclePlate: trip.vehiclePlate || '',
        routeName: trip.routeName || '',
        capacityKg: Number(trip.capacityKg) || 2500,
        loadedKg: Number(trip.loadedKg) || 0,
        status: trip.status || 'gathering',
        fuelCost: Number(trip.fuelCost) || 0,
        tollCost: Number(trip.tollCost) || 0,
        otherCost: Number(trip.otherCost) || 0,
        driverAdvance: Number(trip.driverAdvance) || 0,
        collectedCod: Number(trip.collectedCod) || 0,
        containerNo: trip.containerNo || '',
        sealNo: trip.sealNo || '',
        temperatureC: trip.temperatureC ?? '',
        crateIssuedQty: Number(trip.crateIssuedQty) || 0,
        crateReturnedQty: Number(trip.crateReturnedQty) || 0,
        crateNote: trip.crateNote || '',
        podPhotoUrl: trip.podPhotoUrl || '',
        orderIds: Array.isArray(trip.orderIds) ? trip.orderIds : [],
        note: trip.note || '',
      });
    } else {
      setEditingTrip(null);
      setTripForm({
        driverName: staffList[0]?.name || '',
        vehiclePlate: activeVehicles[0]?.plate || '51C-888.99',
        routeName: 'Tuyến nội thành - Liên tỉnh',
        capacityKg: 2500,
        loadedKg: 0,
        status: 'gathering',
        fuelCost: 0,
        tollCost: 0,
        otherCost: 0,
        driverAdvance: 0,
        collectedCod: 0,
        containerNo: '',
        sealNo: '',
        temperatureC: '',
        crateIssuedQty: 0,
        crateReturnedQty: 0,
        crateNote: '',
        podPhotoUrl: '',
        orderIds: activeOrders.slice(0, 2).map((o) => o.id),
        note: '',
      });
    }
    setTripDrawerOpen(true);
  };

  const handleSaveTrip = async (e) => {
    e?.preventDefault?.();
    setSavingTrip(true);
    try {
      const trpId = editingTrip?.id || generateRecordId('TRP');
      const totalExpenses =
        Math.max(0, Number(tripForm.fuelCost) || 0) +
        Math.max(0, Number(tripForm.tollCost) || 0) +
        Math.max(0, Number(tripForm.otherCost) || 0);
      const selectedOrderIds =
        Array.isArray(tripForm.orderIds) && tripForm.orderIds.length > 0
          ? tripForm.orderIds
          : activeOrders.slice(0, 1).map((o) => o.id);

      if (!editingTrip && selectedOrderIds.length > 0) {
        const res =
          typeof onCreateTripManifest === 'function'
            ? await onCreateTripManifest({
                manifestId: trpId,
                driverName: tripForm.driverName,
                vehiclePlate: tripForm.vehiclePlate,
                routeName: tripForm.routeName,
                orderIds: selectedOrderIds,
                tripExpenses: {
                  fuel: Number(tripForm.fuelCost) || 0,
                  toll: Number(tripForm.tollCost) || 0,
                  other: Number(tripForm.otherCost) || 0,
                },
                note: tripForm.note,
              })
            : await createTripManifestTransaction({
                user,
                wsId,
                manifestId: trpId,
                driverName: tripForm.driverName,
                vehiclePlate: tripForm.vehiclePlate,
                routeName: tripForm.routeName,
                orderIds: selectedOrderIds,
                tripExpenses: {
                  fuel: Number(tripForm.fuelCost) || 0,
                  toll: Number(tripForm.tollCost) || 0,
                  other: Number(tripForm.otherCost) || 0,
                },
                note: tripForm.note,
                isDemoMode,
              });
        if (res?.tripManifestId) {
          // Persist full trip_manifests subdoc as well
          const tripDoc = {
            ...tripForm,
            id: res.tripManifestId,
            totalExpenses,
            orderIds: selectedOrderIds,
            dateStr: formatIsoToDmy(getTodayKey()),
            active: true,
            isDemo: false,
          };
          if (typeof onSaveSubdoc === 'function') {
            await onSaveSubdoc('trip_manifests', tripDoc, { isUpdate: false });
          } else {
            await saveWorkspaceSubdoc(wsId, 'trip_manifests', tripDoc, { isDemoMode });
          }
          setLocalTrips((prev) => [tripDoc, ...prev]);
        }
      } else {
        const tripDoc = {
          ...(editingTrip || {}),
          ...tripForm,
          id: trpId,
          totalExpenses,
          orderIds: selectedOrderIds,
          dateStr: editingTrip?.dateStr || formatIsoToDmy(getTodayKey()),
          active: true,
          isDemo: false,
        };
        if (typeof onSaveSubdoc === 'function') {
          await onSaveSubdoc('trip_manifests', tripDoc, { isUpdate: Boolean(editingTrip?.id) });
        } else {
          await saveWorkspaceSubdoc(wsId, 'trip_manifests', tripDoc, {
            isDemoMode,
            isUpdate: Boolean(editingTrip?.id),
          });
        }
        setLocalTrips((prev) => {
          const exists = prev.some((x) => x.id === tripDoc.id);
          return exists ? prev.map((x) => (x.id === tripDoc.id ? tripDoc : x)) : [tripDoc, ...prev];
        });
      }
      onToast?.(`Đã lưu chuyến xe ${trpId}`, 'success');
      setTripDrawerOpen(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu chuyến xe.'), 'error');
    } finally {
      setSavingTrip(false);
    }
  };

  // Waybill 10s Form Save
  const openWaybillDrawer = (wb = null) => {
    if (wb) {
      setEditingWb(wb);
      setWbForm({
        senderPhone: wb.senderPhone || '',
        senderName: wb.senderName || '',
        receiverPhone: wb.receiverPhone || '',
        receiverName: wb.receiverName || '',
        destination: wb.destination || '',
        packageCount: Number(wb.packageCount) || 1,
        weightKg: Number(wb.weightKg) || 1,
        volumeM3: Number(wb.volumeM3) || 0,
        freightFee: Number(wb.freightFee) || 0,
        freightPayer: wb.freightPayer || 'sender',
        codAmount: Number(wb.codAmount) || 0,
        tripId: wb.tripId || '',
        status: wb.status || 'at_origin',
        arrivedDepotDate: wb.arrivedDepotDate || '',
        crateCount: Number(wb.crateCount) || 0,
        crateReturnedCount: Number(wb.crateReturnedCount) || 0,
        codSettledToSender: Boolean(wb.codSettledToSender),
        note: wb.note || '',
      });
    } else {
      setEditingWb(null);
      setWbForm({
        senderPhone: '',
        senderName: '',
        receiverPhone: '',
        receiverName: '',
        destination: '',
        packageCount: 1,
        weightKg: 5,
        volumeM3: 0.1,
        freightFee: 60000,
        freightPayer: 'sender',
        codAmount: 0,
        tripId: activeTrips[0]?.id || '',
        status: 'at_origin',
        arrivedDepotDate: '',
        crateCount: 0,
        crateReturnedCount: 0,
        codSettledToSender: false,
        note: '',
      });
    }
    setWbDrawerOpen(true);
  };

  const handleSaveWaybill = async (e) => {
    e?.preventDefault?.();
    if (!String(wbForm.senderPhone || wbForm.senderName).trim() || !String(wbForm.destination).trim()) {
      onToast?.('Vui lòng nhập người gửi và bến đích.', 'error');
      return;
    }
    setSavingWb(true);
    try {
      const payload = {
        ...(editingWb || {}),
        ...wbForm,
        id: editingWb?.id || generateRecordId('WB'),
        packageCount: Math.max(1, Number(wbForm.packageCount) || 1),
        weightKg: Math.max(0, Number(wbForm.weightKg) || 0),
        volumeM3: Math.max(0, Number(wbForm.volumeM3) || 0),
        freightFee: Math.max(0, Number(wbForm.freightFee) || 0),
        codAmount: Math.max(0, Number(wbForm.codAmount) || 0),
        dateStr: editingWb?.dateStr || formatIsoToDmy(getTodayKey()),
        active: true,
      };
      const res = await saveWaybillTransaction({ wsId, waybill: payload, isDemoMode });
      const saved = res?.waybill || payload;
      setLocalWaybills((prev) => {
        const exists = prev.some((x) => x.id === saved.id);
        return exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev];
      });
      onToast?.(`Đã lưu phiếu ký gửi ${saved.id}`, 'success');
      setWbDrawerOpen(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu phiếu ký gửi.'), 'error');
    } finally {
      setSavingWb(false);
    }
  };

  const handleSettleWaybillCod = async (wb) => {
    try {
      const updated = {
        ...wb,
        codSettledToSender: true,
        codSettledDateStr: formatIsoToDmy(getTodayKey()),
      };
      await saveWaybillTransaction({ wsId, waybill: updated, isDemoMode });
      const txn = {
        id: generateRecordId('TXN'),
        isDemo: false,
        active: true,
        type: 'out',
        source: 'waybill_cod_payout',
        includeInPnl: false,
        category: 'Trả tiền thu hộ COD chủ hàng',
        refWaybillId: wb.id,
        title: `Trả COD chủ hàng phiếu ${wb.id}`,
        partner: wb.senderName || wb.senderPhone || 'Chủ hàng',
        phone: wb.senderPhone || '',
        paymentMethod: 'cash',
        amount: Math.max(0, Number(wb.codAmount) || 0),
        date: getTodayKey(),
        dateStr: formatIsoToDmy(getTodayKey()),
      };
      if (typeof onSaveSubdoc === 'function') {
        await onSaveSubdoc('cashbook', txn, { isUpdate: false });
      } else {
        await saveWorkspaceSubdoc(wsId, 'cashbook', txn, { isDemoMode });
      }
      setLocalWaybills((prev) => prev.map((x) => (x.id === wb.id ? updated : x)));
      onToast?.(`Đã trả COD ${formatVnd(wb.codAmount)} cho phiếu ${wb.id}`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể quyết toán COD chủ hàng.'), 'error');
    }
  };

  // Ecommerce Excel Import
  const handleUploadEcomExcel = async (file) => {
    if (!file) return;
    setImportingEcom(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
      const parsed = parseEcommerceOrdersExcel(rows, {
        products,
        existingOrders: activeOrders,
      });
      setEcomImportResult(parsed);
      onToast?.(
        `Đọc được ${parsed.newOrders.length} đơn mới (${parsed.duplicateOrders.length} đơn trùng)`,
        'success'
      );
    } catch (err) {
      onToast?.(translateAppError(err, 'Không đọc được file Excel sàn TMĐT.'), 'error');
    } finally {
      setImportingEcom(false);
    }
  };

  const handleConfirmImportEcomOrders = async () => {
    if (!ecomImportResult?.newOrders?.length) return;
    try {
      const created = [];
      for (const ord of ecomImportResult.newOrders) {
        const newOrd = {
          ...ord,
          id: generateRecordId('POS'),
          isDemo: false,
        };
        if (typeof onSaveOrder === 'function') {
          await onSaveOrder(newOrd);
        } else if (typeof onSaveSubdoc === 'function') {
          await onSaveSubdoc('orders', newOrd, { isUpdate: false });
        } else {
          await saveWorkspaceSubdoc(wsId, 'orders', newOrd, { isDemoMode });
        }
        created.push(newOrd);
      }
      setLocalOrders((prev) => [...created, ...prev]);
      setEcomImportResult(null);
      onToast?.(`Đã nhập ${created.length} đơn từ sàn TMĐT`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Lỗi nhập đơn sàn TMĐT.'), 'error');
    }
  };

  // Export 2-Way Carrier Excel
  const handleExportCarrierExcel = () => {
    const unpushed = filterUnpushedCarrierOrders(activeOrders);
    const targetList = unpushed.length > 0 ? unpushed : activeOrders.slice(0, 20);
    if (targetList.length === 0) {
      onToast?.('Chưa có đơn giao hàng nào để xuất.', 'error');
      return;
    }
    const opts = { products, shopName: workspace?.shopName || shopBrand?.shopName || '' };
    const wb =
      carrierExportType === 'ghn_light'
        ? buildGhnLightWorkbook(targetList, opts)
        : carrierExportType === 'ghn_heavy'
        ? buildGhnHeavyWorkbook(targetList, opts)
        : carrierExportType === 'ghtk'
        ? buildGhtkWorkbook(targetList, opts)
        : carrierExportType === 'jnt'
        ? buildJtExpressWorkbook(targetList, opts)
        : buildVietPostWorkbook(targetList, opts);
    XLSX.writeFile(wb, `DayDon_${carrierExportType}_${getTodayKey()}.xlsx`);
    onToast?.(`Đã xuất ${targetList.length} đơn chuẩn ${carrierExportType.toUpperCase()}`, 'success');
  };

  // Livestream Comment Parser (#A1 0909123456)
  const handleParseLivestreamComment = async () => {
    const lines = String(liveInputText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      onToast?.('Nhập comment dạng: #A1 0909123456 Tên khách', 'error');
      return;
    }
    const created = [];
    for (const line of lines) {
      const phoneMatch = line.match(/(0\d{8,10})/);
      const codeMatch = line.match(/#([A-Za-z0-9_-]+)/);
      const code = codeMatch ? codeMatch[1].toUpperCase() : '';
      const prod =
        (products || []).find(
          (p) =>
            p &&
            !isSoftDeletedRecord(p) &&
            (String(p.sku || '').toUpperCase() === code ||
              String(p.name || '').toUpperCase().includes(code))
        ) || (products || []).find((p) => p && !isSoftDeletedRecord(p) && !p.isMaterial);

      const heldQty = activeOrders
        .filter((o) => o.shippingStatus === 'new' || o.shippingStatus === 'shipping')
        .reduce(
          (s, o) =>
            s +
            (o.items || [])
              .filter((it) => it.productId === prod?.id || it.id === prod?.id)
              .reduce((si, it) => si + (Number(it.qty) || 0), 0),
          0
        );
      const available = (Number(prod?.stock) || 0) - heldQty;
      if (prod && available < 1) {
        onToast?.(`Cảnh báo hết tồn khả dụng cho ${prod.name} (đang giữ ${heldQty})`, 'error');
        continue;
      }

      const ord = {
        id: generateRecordId('POS'),
        isDemo: false,
        orderMode: 'delivery',
        channel: 'Livestream',
        customerPhone: phoneMatch ? phoneMatch[1] : '',
        customerName: line.replace(phoneMatch?.[0] || '', '').replace(codeMatch?.[0] || '', '').trim() || 'Khách Live',
        items: prod
          ? [{ id: prod.id, productId: prod.id, name: prod.name, qty: 1, price: Number(prod.price) || 0 }]
          : [{ id: 'LIVE-ITEM', name: `Mã Live #${code || 'SP'}`, qty: 1, price: 199000 }],
        total: Number(prod?.price) || 199000,
        subtotal: Number(prod?.price) || 199000,
        paymentMethod: 'cod',
        codAmount: Number(prod?.price) || 199000,
        codStatus: 'pending',
        shippingStatus: 'new',
        status: 'paid',
        date: getTodayKey(),
        dateStr: formatIsoToDmy(getTodayKey()),
      };
      if (typeof onSaveSubdoc === 'function') {
        await onSaveSubdoc('orders', ord, { isUpdate: false });
      } else {
        await saveWorkspaceSubdoc(wsId, 'orders', ord, { isDemoMode });
      }
      created.push(ord);
    }
    if (created.length > 0) {
      setLocalOrders((prev) => [...created, ...prev]);
      setLiveInputText('');
      onToast?.(`Đã chốt nhanh ${created.length} đơn Livestream`, 'success');
    }
  };

  // COD Reconciliation Excel Upload
  const handleUploadCodReconFile = async (file) => {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      const parsed = rows.map((row, idx) => {
        const normMap = {};
        Object.entries(row).forEach(([k, v]) => {
          normMap[normalizeExcelHeaderKey(k)] = v;
        });
        const trackingOrOrder = String(
          normMap['ma van don'] ||
            normMap['ma don hang'] ||
            normMap['ma don'] ||
            normMap['order id'] ||
            ''
        ).trim();
        const settledCod = Number(normMap['tien cod'] || normMap['cod'] || normMap['thuc nhan'] || 0) || 0;
        const settledFee = Number(normMap['phi ship'] || normMap['phi san'] || normMap['cuoc'] || 0) || 0;
        const matched = activeOrders.find(
          (o) =>
            trackingOrOrder &&
            (String(o.trackingCode || '').toUpperCase() === trackingOrOrder.toUpperCase() ||
              String(o.id || '').toUpperCase() === trackingOrOrder.toUpperCase() ||
              String(o.platformOrderId || '').toUpperCase() === trackingOrOrder.toUpperCase())
        );
        const feeDiff = matched ? Math.abs(settledFee - (Number(matched.platformFee || matched.shippingFee) || 0)) : 0;
        const unreturnedStock = Boolean(matched && matched.shippingStatus === 'returned' && !matched.stockRestored);
        const codLate7d = Boolean(
          matched && matched.paymentMethod === 'cod' && matched.codStatus !== 'received' && getDaysSinceOrder(matched) > 7
        );
        return {
          rowIdx: idx + 1,
          code: trackingOrOrder || `Dòng ${idx + 1}`,
          matchedOrderId: matched?.id || '',
          settledCod,
          settledFee,
          feeDiff,
          unreturnedStock,
          codLate7d,
        };
      });
      setCodReconRows(parsed);
      onToast?.(`Đã đối soát ${parsed.length} dòng từ file ĐVVC/Sàn`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể đọc file đối soát COD.'), 'error');
    }
  };

  // Multi-Batch Delivery Drawer
  const openDeliveryBatchDrawer = (order) => {
    const progress = computeOrderDeliveryProgress(order);
    const init = {};
    progress.itemProgress.forEach((it) => {
      init[it.key] = it.remainingQty > 0 ? it.remainingQty : 0;
    });
    setDlvTargetOrder(order);
    setDlvQtyMap(init);
    setDlvDriverName(staffList[0]?.name || '');
    setDlvNote('');
    setDlvDrawerOpen(true);
  };

  const handleSaveDeliveryBatch = async (e) => {
    e?.preventDefault?.();
    if (!dlvTargetOrder?.id) return;
    const progress = computeOrderDeliveryProgress(dlvTargetOrder);
    const items = progress.itemProgress
      .map((it) => ({
        productId: it.productId,
        name: it.name,
        variantName: it.variantName,
        qty: Math.max(0, Number(dlvQtyMap[it.key]) || 0),
      }))
      .filter((it) => it.qty > 0);
    if (items.length === 0) {
      onToast?.('Vui lòng nhập số lượng giao ít nhất 1 món.', 'error');
      return;
    }
    setSavingDlv(true);
    try {
      const res =
        typeof onRecordDeliveryBatch === 'function'
          ? await onRecordDeliveryBatch({
              order: dlvTargetOrder,
              batch: { driverName: dlvDriverName, note: dlvNote, items },
            })
          : await recordOrderDeliveryBatch({
              user,
              wsId,
              order: dlvTargetOrder,
              batch: { driverName: dlvDriverName, note: dlvNote, items },
              isDemoMode,
            });
      setLocalOrders((prev) =>
        prev.map((o) =>
          o.id === dlvTargetOrder.id
            ? {
                ...o,
                deliveryBatches: res?.deliveryBatches || o.deliveryBatches,
                shippingStatus: res?.shippingStatus || o.shippingStatus,
              }
            : o
        )
      );
      onToast?.(`Đã ghi nhận đợt giao ${res?.batch?.id || 'DLV'} cho đơn ${dlvTargetOrder.id}`, 'success');
      setDlvDrawerOpen(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể ghi nhận đợt giao.'), 'error');
    } finally {
      setSavingDlv(false);
    }
  };

  const handleCompressImage = async (file, onDone) => {
    if (!file) return;
    try {
      const dataUrl = await compressSampleImageToDataUrl(file, MAX_CONTRACT_IMAGE_CHARS);
      onDone(dataUrl);
    } catch (err) {
      onToast?.(err?.message || 'Không thể nén ảnh.', 'error');
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng */}
      <header className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex flex-nowrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <div className="relative w-40 sm:w-44 xl:w-52 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã TRP, WB, SĐT, biển số..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            )}
          </div>

          <FilterDropdown
            label="Nghiệp vụ"
            options={availableTabOptions}
            value={activeTab}
            onChange={(v) => {
              setActiveTab(v);
              setStatusFilter('ALL');
            }}
            widthClass="w-auto min-w-[140px] max-w-[215px] shrink-0"
          />

          {activeTab === 'trips' && (
            <FilterDropdown
              label="Trạng thái"
              options={[{ value: 'ALL', label: 'Tất cả trạng thái' }, ...TRIP_STATUS_OPTIONS]}
              value={statusFilter}
              onChange={setStatusFilter}
            />
          )}

          {activeTab === 'delivery_batches' && (
            <FilterDropdown
              label="Công trình"
              options={projectOptions}
              value={projectFilter}
              onChange={setProjectFilter}
            />
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {typeof onOpenTour === 'function' && (
            <button
              type="button"
              onClick={onOpenTour}
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center text-slate-600 shrink-0"
              title="Hướng dẫn nhanh"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          {activeTab === 'trips' && (
            <>
              <button
                type="button"
                onClick={() => setTripViewMode((m) => (m === 'table' ? 'kanban' : 'table'))}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
              >
                {tripViewMode === 'table' ? 'Xem Kanban' : 'Xem Bảng'}
              </button>
              <button
                type="button"
                onClick={() => openTripDrawer(null)}
                className="h-9 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                Lập Chuyến xe (TRP)
              </button>
            </>
          )}
          {activeTab === 'waybills' && (
            <button
              type="button"
              onClick={() => openWaybillDrawer(null)}
              className="h-9 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              Phiếu Ký gửi 10s (WB)
            </button>
          )}
          {activeTab === 'ecommerce' && (
            <button
              type="button"
              onClick={handleExportCarrierExcel}
              className="h-9 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              Xuất Excel Đẩy ĐVVC
            </button>
          )}
        </div>
      </header>

      {/* Flat Divider KPI Strip (3-tier SaaS with comparison) */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-4 py-3 flex flex-col justify-center gap-1 min-w-0">
          <div className="text-[11px] font-light text-slate-900 truncate">Chuyến xe &amp; Chi phí vận tải</div>
          <div className="text-base font-bold font-heading text-slate-900 tabular-nums whitespace-nowrap">
            {kpis.tripsCount} chuyến • {formatVnd(kpis.tripExpenses)}
          </div>
          <div className="text-[11px] font-light text-slate-500 tabular-nums truncate">
            {kpis.tripsCount > 0
              ? `TB ${formatVnd(Math.round(kpis.tripExpenses / kpis.tripsCount))}/chuyến`
              : 'Chưa có chuyến phát sinh'}
          </div>
        </div>
        <div className="px-4 py-3 flex flex-col justify-center gap-1 min-w-0">
          <div className="text-[11px] font-light text-slate-900 truncate">Cước ký gửi (WB)</div>
          <div className="text-base font-bold font-heading text-emerald-700 // semantic-status tabular-nums whitespace-nowrap">
            {formatVnd(kpis.wbFreightSum)}
          </div>
          <div className="text-[11px] font-light text-slate-500 tabular-nums truncate">
            {activeWaybills.length > 0
              ? `Trên ${activeWaybills.length} phiếu ký gửi`
              : 'Chưa có phiếu ký gửi'}
          </div>
        </div>
        <div className="px-4 py-3 flex flex-col justify-center gap-1 min-w-0">
          <div className="text-[11px] font-light text-slate-900 truncate">COD phải trả Chủ hàng</div>
          <div className="text-base font-bold font-heading text-amber-700 tabular-nums whitespace-nowrap">
            {formatVnd(kpis.wbCodPayable)}
          </div>
          <div className="text-[11px] font-light text-slate-500 tabular-nums truncate">
            {kpis.wbFreightSum > 0
              ? `So cước ký gửi: ${Math.round((kpis.wbCodPayable / kpis.wbFreightSum) * 100)}%`
              : 'Chờ đối soát đầu nhận'}
          </div>
        </div>
        <div className="px-4 py-3 flex flex-col justify-center gap-1 min-w-0">
          <div className="text-[11px] font-light text-slate-900 truncate">COD quá 7 ngày chưa về</div>
          <div className="text-base font-bold font-heading text-rose-600 tabular-nums whitespace-nowrap">
            {kpis.codOverdue7d} đơn
          </div>
          <div className="text-[11px] font-light text-slate-500 tabular-nums truncate">
            {activeOrders.length > 0
              ? `So tổng đơn: ${Math.round((kpis.codOverdue7d / activeOrders.length) * 100)}%`
              : '0% quá hạn'}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-auto fdl-thin-scroll bg-white">
        {activeTab === 'trips' && (
          <div className="space-y-4">
            {inspectionAlerts.length > 0 && (
              <div className="mx-5 mt-4 border-l-2 border-amber-500 pl-3 py-1 space-y-0.5">
                <div className="text-xs font-semibold text-slate-900">
                  Nhắc hạn Đăng kiểm / Bảo dưỡng đội xe ({inspectionAlerts.length})
                </div>
                <div className="text-[11px] font-light text-slate-900">
                  {inspectionAlerts.map((a) => `${a.plate} (${a.model}): hạn ${a.dueStr}`).join(' • ')}
                </div>
              </div>
            )}

            {tripViewMode === 'kanban' ? (
              <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                {TRIP_STATUS_OPTIONS.map((st) => {
                  const colTrips = filteredTrips.filter((t) => (t.status || 'gathering') === st.value);
                  return (
                    <div key={st.value} className="border border-slate-200 rounded-lg bg-white p-3 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-xs font-semibold text-slate-900">{st.label}</span>
                        <span className="font-mono text-xs font-semibold text-slate-600">{colTrips.length}</span>
                      </div>
                      {colTrips.map((trp) => {
                        const cap = Math.max(1, Number(trp.capacityKg) || 1500);
                        const loaded = Math.max(0, Number(trp.loadedKg) || 0);
                        const pct = Math.min(100, Math.round((loaded / cap) * 100));
                        return (
                          <div
                            key={trp.id}
                            onClick={() => openTripDrawer(trp)}
                            className="cursor-pointer rounded border border-slate-200 hover:border-[var(--fdl-primary)] p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-xs font-semibold text-slate-700">{trp.id}</span>
                              <span className="text-[11px] font-medium text-slate-900">{trp.vehiclePlate}</span>
                            </div>
                            <div className="text-xs font-medium text-slate-900 truncate">{trp.routeName}</div>
                            <div className="text-[11px] font-light text-slate-900">
                              Tài xế: {trp.driverName || '—'} • {(trp.orderIds || []).length} đơn
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded overflow-hidden">
                              <div
                                className="h-full bg-[var(--fdl-primary)]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="text-[11px] font-light text-slate-900 tabular-nums">
                              {(loaded / 1000).toFixed(2)} / {(cap / 1000).toFixed(2)} tấn ({pct}%)
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ) : (
              <>
                <div className="hidden md:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                          Mã chuyến
                        </th>
                        <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                          Tài xế & Xe / Container
                        </th>
                        <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                          Tuyến & Tải trọng
                        </th>
                        <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                          Vỏ bình 20L / Thùng xốp
                        </th>
                        <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 text-right">
                          Chi phí & Lãi ròng
                        </th>
                        <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                          Trạng thái
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTrips.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-xs font-light text-slate-900">
                            Chưa có chuyến xe nào.
                          </td>
                        </tr>
                      ) : (
                        filteredTrips.map((trp) => {
                          const cap = Math.max(1, Number(trp.capacityKg) || 1500);
                          const loaded = Math.max(0, Number(trp.loadedKg) || 0);
                          const pct = Math.min(100, Math.round((loaded / cap) * 100));
                          const exp =
                            Number(trp.totalExpenses) ||
                            (Number(trp.fuelCost) || 0) + (Number(trp.tollCost) || 0) + (Number(trp.otherCost) || 0);
                          const estRevenue = activeWaybills
                            .filter((w) => w.tripId === trp.id)
                            .reduce((s, w) => s + (Number(w.freightFee) || 0), 0);
                          const netProfit = estRevenue - exp;
                          const stLabel =
                            TRIP_STATUS_OPTIONS.find((s) => s.value === trp.status)?.label || 'Đang gom hàng';
                          return (
                            <tr
                              key={trp.id}
                              onClick={() => openTripDrawer(trp)}
                              className="cursor-pointer group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                            >
                              <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-700">
                                {trp.id}
                                <div className="text-[11px] font-light text-slate-900 font-sans">
                                  {trp.dateStr || ''}
                                </div>
                              </td>
                              <td className="px-3.5 py-2.5">
                                <div className="text-xs font-semibold text-slate-900">
                                  {trp.driverName || '—'} • {trp.vehiclePlate || '—'}
                                </div>
                                {(trp.containerNo || trp.temperatureC !== '') && (
                                  <div className="text-[11px] font-light text-slate-900">
                                    Cont: {trp.containerNo || '—'} • Seal: {trp.sealNo || '—'} •{' '}
                                    {trp.temperatureC !== '' && trp.temperatureC !== undefined
                                      ? `${trp.temperatureC}°C`
                                      : ''}
                                  </div>
                                )}
                              </td>
                              <td className="px-3.5 py-2.5 w-60">
                                <div className="text-xs text-slate-900 truncate">{trp.routeName}</div>
                                <div className="mt-1 w-44 h-1.5 bg-slate-100 rounded overflow-hidden">
                                  <div
                                    className={`h-full ${pct > 95 ? 'bg-rose-500' : 'bg-[var(--fdl-primary)]'}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <div className="text-[11px] font-light text-slate-900 tabular-nums mt-0.5">
                                  {(loaded / 1000).toFixed(2)} / {(cap / 1000).toFixed(2)} tấn • {pct}%
                                </div>
                              </td>
                              <td className="px-3.5 py-2.5 text-xs tabular-nums text-slate-900">
                                Giao: {Number(trp.crateIssuedQty) || 0} • Thu hồi:{' '}
                                {Number(trp.crateReturnedQty) || 0}
                              </td>
                              <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                                <div className="text-xs font-semibold text-rose-600 whitespace-nowrap">Chi: {formatVnd(exp)}</div>
                                <div
                                  className={`text-[11px] font-semibold whitespace-nowrap ${
                                    netProfit >= 0
                                      ? 'text-emerald-700' // semantic-status
                                      : 'text-rose-600'
                                  }`}
                                >
                                  Lãi ròng: {formatVnd(netProfit)}
                                </div>
                              </td>
                              <td className="px-3.5 py-2.5 text-xs font-medium text-slate-900 whitespace-nowrap">{stLabel}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <MobileListView isEmpty={filteredTrips.length === 0} emptyText="Chưa có chuyến xe nào.">
                  {filteredTrips.map((trp) => (
                    <MobileListRow
                      key={trp.id}
                      onClick={() => openTripDrawer(trp)}
                      title={`${trp.id} • ${trp.routeName || ''}`}
                      rightTop={trp.vehiclePlate}
                      subtitle={`Tài xế: ${trp.driverName || '—'} • ${(trp.loadedKg || 0) / 1000} / ${(trp.capacityKg || 1500) / 1000} tấn`}
                      rightBottom={formatVnd(trp.totalExpenses || 0)}
                    />
                  ))}
                </MobileListView>
              </>
            )}
          </div>
        )}

        {activeTab === 'waybills' && (
          <>
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Mã vận đơn
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Người gửi & Người nhận
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Bến đích & Kiện
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 text-right">
                      Cước & Trả cước
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 text-right">
                      COD Chủ hàng
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 text-right">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWaybills.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-xs font-light text-slate-900">
                        Chưa có phiếu ký gửi nào.
                      </td>
                    </tr>
                  ) : (
                    filteredWaybills.map((wb) => {
                      const payerLabel =
                        FREIGHT_PAYER_OPTIONS.find((f) => f.value === wb.freightPayer)?.label || 'Người gửi trả';
                      const isDepotAging = wb.status === 'arrived_depot';
                      return (
                        <tr
                          key={wb.id}
                          onClick={() => openWaybillDrawer(wb)}
                          className="cursor-pointer group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                        >
                          <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-700">
                            {wb.id}
                            <div className="text-[11px] font-light text-slate-900 font-sans">
                              {wb.dateStr || ''}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="text-xs font-medium text-slate-900 flex items-center gap-1">
                              <span>{wb.senderName || wb.senderPhone}</span>
                              <ArrowRight className="w-3 h-3 text-slate-400" />
                              <span>{wb.receiverName || wb.receiverPhone}</span>
                            </div>
                            <div className="text-[11px] font-light text-slate-900">
                              {wb.senderPhone} / {wb.receiverPhone}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="text-xs font-semibold text-slate-900">{wb.destination}</div>
                            <div className="text-[11px] font-light text-slate-900 tabular-nums">
                              {wb.packageCount || 1} kiện • {wb.weightKg || 0} kg • {wb.volumeM3 || 0} m³
                            </div>
                            {isDepotAging && (
                              <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
                                Tồn bến chưa lấy (cảnh báo phí lưu kho)
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-right tabular-nums">
                            <div className="text-xs font-bold text-slate-900">{formatVnd(wb.freightFee || 0)}</div>
                            <div className="text-[11px] font-light text-slate-900">{payerLabel}</div>
                          </td>
                          <td className="px-3.5 py-2.5 text-right tabular-nums">
                            <div className="text-xs font-semibold text-slate-900">
                              {formatVnd(wb.codAmount || 0)}
                            </div>
                            {Number(wb.codAmount) > 0 && (
                              <div
                                className={`text-[11px] font-semibold ${
                                  wb.codSettledToSender
                                    ? 'text-emerald-700' // semantic-status
                                    : 'text-amber-700'
                                }`}
                              >
                                {wb.codSettledToSender ? 'Đã trả chủ hàng' : 'Chờ trả chủ hàng'}
                              </div>
                            )}
                          </td>
                          <td
                            className="px-3.5 py-2.5 text-right space-x-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setPrintWb(wb)}
                              className="h-7 px-2.5 rounded border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                            >
                              <Printer className="w-3 h-3" />
                              In tem & A5
                            </button>
                            {Number(wb.codAmount) > 0 && !wb.codSettledToSender && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    tone: 'primary',
                                    title: 'Trả tiền thu hộ COD cho Chủ hàng',
                                    description: `Xác nhận chi trả ${formatVnd(wb.codAmount)} tiền thu hộ phiếu ${wb.id} cho ${wb.senderName || wb.senderPhone}?`,
                                    confirmLabel: 'Xác nhận trả COD',
                                    onConfirm: () => handleSettleWaybillCod(wb),
                                  })
                                }
                                className="h-7 px-2.5 rounded border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold"
                              >
                                Trả COD
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <MobileListView isEmpty={filteredWaybills.length === 0} emptyText="Chưa có phiếu ký gửi nào.">
              {filteredWaybills.map((wb) => (
                <MobileListRow
                  key={wb.id}
                  onClick={() => openWaybillDrawer(wb)}
                  title={`${wb.id} • ${wb.destination}`}
                  rightTop={formatVnd(wb.freightFee || 0)}
                  subtitle={`${wb.senderName || wb.senderPhone} - ${wb.receiverName || wb.receiverPhone} (${wb.packageCount || 1} kiện)`}
                  rightBottom={Number(wb.codAmount) > 0 ? `COD ${formatVnd(wb.codAmount)}` : ''}
                />
              ))}
            </MobileListView>
          </>
        )}

        {activeTab === 'ecommerce' && (
          <div className="p-5 space-y-6">
            {/* Import Shopee/TikTok/Live & 2-Way Carrier Export */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white">
                <h3 className="text-xs font-bold text-slate-900">
                  1. Nhập đơn Sàn TMĐT Shopee / TikTok & Xuất ĐVVC 2 chiều
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="h-9 px-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {importingEcom ? 'Đang đọc...' : 'Nhập Excel Shopee / TikTok'}
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={(e) => handleUploadEcomExcel(e.target.files?.[0])}
                    />
                  </label>
                  <div className="w-48">
                    <SaasSelect
                      size="md"
                      value={carrierExportType}
                      onChange={setCarrierExportType}
                      options={CARRIER_EXPORT_CHOICES}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportCarrierExcel}
                    className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Xuất Excel Đẩy đơn
                  </button>
                </div>

                {ecomImportResult && (
                  <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-900">
                      Mẫu nhận diện: {ecomImportResult.detectedTemplate} • {ecomImportResult.newOrders.length} đơn mới •{' '}
                      {ecomImportResult.duplicateOrders.length} đơn trùng • Tổng thực nhận:{' '}
                      {formatVnd(ecomImportResult.totalNetRevenue)}
                    </div>
                    {ecomImportResult.newOrders.length > 0 && (
                      <button
                        type="button"
                        onClick={handleConfirmImportEcomOrders}
                        className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
                      >
                        Lưu {ecomImportResult.newOrders.length} đơn mới vào hệ thống
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-white">
                <h3 className="text-xs font-bold text-slate-900">
                  2. Chốt đơn nhanh Comment Livestream (Kiểm tra tồn khả dụng chống oversell)
                </h3>
                <textarea
                  rows={2}
                  value={liveInputText}
                  onChange={(e) => setLiveInputText(e.target.value)}
                  placeholder="Mỗi dòng 1 comment: #A1 0909123456 Chị Lan"
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={handleParseLivestreamComment}
                  className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold"
                >
                  Chốt đơn Livestream
                </button>
              </div>
            </div>

            {/* COD Reconciliation */}
            <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    3. Đối soát COD tự động & Cảnh báo Đơn hoàn chưa nhập kho / Lệch phí / Quá 7 ngày
                  </h3>
                </div>
                <label className="h-9 px-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Tải file đối soát ĐVVC / Sàn
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => handleUploadCodReconFile(e.target.files?.[0])}
                  />
                </label>
              </div>

              {codReconRows.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="px-3 py-2 text-xs font-semibold text-slate-700">Mã đơn / Vận đơn</th>
                        <th className="px-3 py-2 text-xs font-semibold text-slate-700">Khớp hệ thống</th>
                        <th className="px-3 py-2 text-xs font-semibold text-slate-700 text-right">COD đối soát</th>
                        <th className="px-3 py-2 text-xs font-semibold text-slate-700 text-right">Phí sàn / Ship</th>
                        <th className="px-3 py-2 text-xs font-semibold text-slate-700">Cảnh báo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {codReconRows.map((r) => (
                        <tr key={`${r.rowIdx}_${r.code}`} className="border-b border-slate-100 text-xs">
                          <td className="px-3 py-2 font-mono font-semibold text-slate-800">{r.code}</td>
                          <td className="px-3 py-2">{r.matchedOrderId || 'Chưa khớp'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatVnd(r.settledCod)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatVnd(r.settledFee)}</td>
                          <td className="px-3 py-2">
                            {r.unreturnedStock && (
                              <span className="text-rose-600 font-semibold mr-2">Đơn hoàn chưa nhập kho</span>
                            )}
                            {r.feeDiff > 0 && (
                              <span className="text-amber-700 font-semibold mr-2">
                                Lệch phí {formatVnd(r.feeDiff)}
                              </span>
                            )}
                            {r.codLate7d && (
                              <span className="text-rose-600 font-semibold mr-2">COD quá 7 ngày</span>
                            )}
                            {!r.unreturnedStock && r.feeDiff === 0 && !r.codLate7d && (
                              <span className="text-emerald-700 font-medium">Khớp sạch</span> /* // semantic-status */
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* CTV / Dropship Commissions */}
            <div className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-white">
              <h3 className="text-xs font-bold text-slate-900">4. Bảng Hoa hồng CTV & Dropship</h3>
              {ctvCommissionRows.length === 0 ? (
                <div className="text-xs font-light text-slate-900">
                  Chưa có đơn hàng gắn CTV / nhóm khách CTV trong kỳ.
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="px-3 py-2 text-xs font-semibold text-slate-700">Cộng tác viên</th>
                      <th className="px-3 py-2 text-xs font-semibold text-slate-700 text-right">Số đơn</th>
                      <th className="px-3 py-2 text-xs font-semibold text-slate-700 text-right">Doanh số</th>
                      <th className="px-3 py-2 text-xs font-semibold text-slate-700 text-right">Tỷ lệ %</th>
                      <th className="px-3 py-2 text-xs font-semibold text-slate-700 text-right">Hoa hồng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ctvCommissionRows.map((c) => (
                      <tr key={c.name} className="border-b border-slate-100 text-xs">
                        <td className="px-3 py-2 font-semibold text-slate-900">{c.name}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{c.ordersCount}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatVnd(c.salesTotal)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{c.ratePct}%</td>
                        <td className="px-3 py-2 text-right tabular-nums font-bold text-emerald-700"> {/* // semantic-status */}
                          {formatVnd(c.commissionTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* 5. Đối soát Hoa hồng App Giao đồ ăn & 6. Trừ kho Bao bì đóng gói */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900">
                    5. Đối soát Hoa hồng App (GrabFood / ShopeeFood / Xanh SM)
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-600">Chiết khấu sàn %:</span>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      value={foodAppDefaultPct}
                      onChange={(e) => setFoodAppDefaultPct(Math.max(0, Number(e.target.value) || 0))}
                      className="w-16 h-8 px-2 rounded border border-slate-200 text-right tabular-nums text-base lg:text-xs"
                    />
                  </div>
                </div>
                {foodAppOrders.length === 0 ? (
                  <div className="text-xs font-light text-slate-900">
                    Chưa có đơn GrabFood / ShopeeFood / Xanh SM trong danh sách.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200">
                          <th className="px-2 py-1.5 text-xs font-semibold text-slate-700">Mã đơn app</th>
                          <th className="px-2 py-1.5 text-xs font-semibold text-slate-700 text-right">Tổng đơn</th>
                          <th className="px-2 py-1.5 text-xs font-semibold text-slate-700 text-right">Hoa hồng sàn %</th>
                          <th className="px-2 py-1.5 text-xs font-semibold text-slate-700 text-right">Phí sàn</th>
                          <th className="px-2 py-1.5 text-xs font-semibold text-slate-700 text-right">Tiền thực nhận</th>
                          <th className="px-2 py-1.5 text-xs font-semibold text-slate-700 text-right">Đối soát</th>
                        </tr>
                      </thead>
                      <tbody>
                        {foodAppOrders.slice(0, 12).map((ord) => {
                          const channelDefault =
                            FNB_DELIVERY_APP_COMMISSIONS[String(ord.channel || '').trim()] ??
                            foodAppDefaultPct;
                          const pct = Number(ord.platformCommissionPct ?? channelDefault) || 0;
                          const calc = computeFoodAppCommission(ord.total, pct);
                          const fee =
                            ord.platformFee !== undefined && ord.platformFee !== null && Number(ord.platformFee) > 0
                              ? Number(ord.platformFee)
                              : calc.platformFee;
                          const net =
                            ord.netRevenue !== undefined && ord.netRevenue !== null
                              ? Number(ord.netRevenue) || 0
                              : calc.netRevenue;
                          return (
                            <tr key={ord.id} className="border-b border-slate-100 text-xs">
                              <td className="px-2 py-1.5">
                                <div className="font-semibold text-slate-900">{ord.platformOrderId || ord.id}</div>
                                <div className="text-[11px] text-slate-500">{ord.channel}</div>
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums">{formatVnd(ord.total || 0)}</td>
                              <td className="px-2 py-1.5 text-right tabular-nums">{pct}%</td>
                              <td className="px-2 py-1.5 text-right tabular-nums text-rose-600">
                                -{formatVnd(fee)}
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums font-semibold text-slate-900">
                                {formatVnd(net)}
                              </td>
                              <td className="px-2 py-1.5 text-right">
                                {ord.foodAppReconciled ? (
                                  <span className="text-emerald-700 font-medium">Đã khớp</span> /* // semantic-status */
                                ) : (
                                  <button
                                    type="button"
                                    disabled={reconcilingFoodAppId === ord.id}
                                    onClick={() => handleReconcileFoodAppOrder(ord)}
                                    className="h-7 px-2 rounded border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold"
                                  >
                                    {reconcilingFoodAppId === ord.id ? 'Đang lưu...' : 'Khớp tiền'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white">
                <h3 className="text-xs font-bold text-slate-900">
                  6. Trừ kho Bao bì / Vật tư Đóng gói (Hộp Carton / Túi / Băng keo)
                </h3>
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Chọn vật tư bao bì đóng gói
                    </label>
                    <SaasSelect
                      size="md"
                      value={packMaterialId || packagingMaterialOptions[0]?.value || ''}
                      onChange={setPackMaterialId}
                      options={
                        packagingMaterialOptions.length > 0
                          ? packagingMaterialOptions
                          : [{ value: '', label: 'Chưa có vật tư bao bì' }]
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Định mức / Đơn</label>
                      <input
                        type="number"
                        min="0.1"
                        step="any"
                        value={packQtyPerOrder}
                        onChange={(e) => setPackQtyPerOrder(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số đơn giao hàng</label>
                      <input
                        type="number"
                        min="1"
                        value={packOrderCount}
                        onChange={(e) => setPackOrderCount(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={deductingPack || packagingMaterialOptions.length === 0}
                    onClick={handleDeductPackagingBom}
                    className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] disabled:opacity-50 text-xs font-semibold"
                  >
                    {deductingPack ? 'Đang trừ kho...' : 'Trừ kho bao bì & Tính chi phí đóng gói'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'delivery_batches' && (
          <>
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Mã đơn
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Khách / Công trình
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Tiến độ giao (DLV)
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 text-right">
                      Giá trị & Công nợ
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 text-right">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {deliveryOrders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-xs font-light text-slate-900">
                        Chưa có đơn hàng giao nhiều đợt.
                      </td>
                    </tr>
                  ) : (
                    deliveryOrders.map((ord) => {
                      const prog = computeOrderDeliveryProgress(ord);
                      return (
                        <tr
                          key={ord.id}
                          className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                        >
                          <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-700">
                            {ord.id}
                            <div className="text-[11px] font-light text-slate-900 font-sans">
                              {ord.dateStr || ''}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="text-xs font-semibold text-slate-900">
                              {ord.customerName || 'Khách công trình'}
                            </div>
                            <div className="text-[11px] font-light text-slate-900">
                              {ord.projectName || ord.shippingAddress || '—'}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 text-xs tabular-nums">
                            <div>
                              Đã giao <span className="font-bold">{prog.totalDelivered}</span> / {prog.totalOrdered} (Còn{' '}
                              {prog.totalRemaining})
                            </div>
                            <div className="text-[11px] font-light text-slate-900">
                              {prog.batches.length} đợt giao
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 text-right tabular-nums">
                            <div className="text-xs font-bold text-slate-900">{formatVnd(ord.total || 0)}</div>
                            {Number(ord.debtAmount) > 0 && (
                              <div className="text-[11px] font-semibold text-rose-600">
                                Nợ: {formatVnd(ord.debtAmount)}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-right space-x-1.5">
                            <button
                              type="button"
                              onClick={() => exportDeliveryBatchManifest(ord, 'all', { shopBrand })}
                              className="h-7 px-2.5 rounded border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                            >
                              Xuất bảng kê
                            </button>
                            {!prog.isFullyDelivered && (
                              <button
                                type="button"
                                onClick={() => openDeliveryBatchDrawer(ord)}
                                className="h-7 px-2.5 rounded border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold"
                              >
                                Giao thêm đợt
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <MobileListView isEmpty={deliveryOrders.length === 0} emptyText="Chưa có đơn giao nhiều đợt.">
              {deliveryOrders.map((ord) => {
                const prog = computeOrderDeliveryProgress(ord);
                return (
                  <MobileListRow
                    key={ord.id}
                    onClick={() => !prog.isFullyDelivered && openDeliveryBatchDrawer(ord)}
                    title={`${ord.id} • ${ord.customerName || 'Khách công trình'}`}
                    rightTop={formatVnd(ord.total || 0)}
                    subtitle={`Đã giao ${prog.totalDelivered}/${prog.totalOrdered} • Còn ${prog.totalRemaining}`}
                    rightBottom={prog.isFullyDelivered ? 'Giao đủ' : 'Giao thêm đợt'}
                  />
                );
              })}
            </MobileListView>
          </>
        )}
      </div>

      {/* Trip Manifest SideDrawer */}
      <SideDrawer
        open={tripDrawerOpen}
        onClose={() => setTripDrawerOpen(false)}
        title={editingTrip ? `Chuyến xe ${editingTrip.id}` : 'Lập Bảng kê Chuyến xe (TRP)'}
        subtitle="Gom vận đơn, thanh tải trọng, container/hàng lạnh, tạm ứng tài xế và hạch toán lãi ròng."
        widthClass="max-w-2xl"
        onSubmit={handleSaveTrip}
        footer={
          <>
            <button
              type="button"
              onClick={() => setTripDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={savingTrip}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold disabled:opacity-50"
            >
              {savingTrip ? 'Đang lưu...' : 'Lưu chuyến xe'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tài xế phụ trách</label>
            <input
              type="text"
              value={tripForm.driverName}
              onChange={(e) => setTripForm((p) => ({ ...p, driverName: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Biển số xe</label>
            <input
              type="text"
              value={tripForm.vehiclePlate}
              onChange={(e) => setTripForm((p) => ({ ...p, vehiclePlate: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tuyến đường</label>
            <input
              type="text"
              value={tripForm.routeName}
              onChange={(e) => setTripForm((p) => ({ ...p, routeName: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Trạng thái chuyến</label>
            <SaasSelect
              size="md"
              value={tripForm.status}
              onChange={(v) => setTripForm((p) => ({ ...p, status: v }))}
              options={TRIP_STATUS_OPTIONS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tải trọng xe (kg)</label>
            <input
              type="number"
              value={tripForm.capacityKg}
              onChange={(e) => setTripForm((p) => ({ ...p, capacityKg: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Khối lượng đã xếp (kg)</label>
            <input
              type="number"
              value={tripForm.loadedKg}
              onChange={(e) => setTripForm((p) => ({ ...p, loadedKg: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Chi phí dầu</label>
            <input
              type="number"
              value={tripForm.fuelCost}
              onChange={(e) => setTripForm((p) => ({ ...p, fuelCost: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Cầu đường / Phà</label>
            <input
              type="number"
              value={tripForm.tollCost}
              onChange={(e) => setTripForm((p) => ({ ...p, tollCost: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Bốc xếp / Phụ cấp</label>
            <input
              type="number"
              value={tripForm.otherCost}
              onChange={(e) => setTripForm((p) => ({ ...p, otherCost: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tạm ứng tài xế</label>
            <input
              type="number"
              value={tripForm.driverAdvance}
              onChange={(e) => setTripForm((p) => ({ ...p, driverAdvance: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">COD & Cước đã thu hộ</label>
            <input
              type="number"
              value={tripForm.collectedCod}
              onChange={(e) => setTripForm((p) => ({ ...p, collectedCod: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div className="flex items-end">
            <label className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs inline-flex items-center gap-1.5 cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              {tripForm.podPhotoUrl ? 'Đã chụp ảnh POD' : 'Ảnh ký nhận POD'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) =>
                  handleCompressImage(e.target.files?.[0], (url) =>
                    setTripForm((p) => ({ ...p, podPhotoUrl: url }))
                  )
                }
              />
            </label>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số Container</label>
            <input
              type="text"
              value={tripForm.containerNo}
              onChange={(e) => setTripForm((p) => ({ ...p, containerNo: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số Seal</label>
            <input
              type="text"
              value={tripForm.sealNo}
              onChange={(e) => setTripForm((p) => ({ ...p, sealNo: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Nhiệt độ lạnh (°C)</label>
            <input
              type="number"
              value={tripForm.temperatureC}
              onChange={(e) => setTripForm((p) => ({ ...p, temperatureC: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Vỏ bình 20L / Thùng giao đi</label>
            <input
              type="number"
              value={tripForm.crateIssuedQty}
              onChange={(e) => setTripForm((p) => ({ ...p, crateIssuedQty: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Vỏ bình 20L / Thùng thu hồi</label>
            <input
              type="number"
              value={tripForm.crateReturnedQty}
              onChange={(e) => setTripForm((p) => ({ ...p, crateReturnedQty: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ghi chú vỏ ký gửi</label>
            <input
              type="text"
              value={tripForm.crateNote}
              onChange={(e) => setTripForm((p) => ({ ...p, crateNote: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
        </div>
      </SideDrawer>

      {/* Waybill 10s SideDrawer */}
      <SideDrawer
        open={wbDrawerOpen}
        onClose={() => setWbDrawerOpen(false)}
        title={editingWb ? `Phiếu ký gửi ${editingWb.id}` : 'Tạo Phiếu Ký gửi 10s (WB)'}
        subtitle="Nhập SĐT gửi, SĐT nhận, bến đích, số kiện, ai trả cước và COD thu hộ chủ hàng."
        widthClass="max-w-xl"
        onSubmit={handleSaveWaybill}
        footer={
          <>
            <button
              type="button"
              onClick={() => setWbDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={savingWb}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold disabled:opacity-50"
            >
              {savingWb ? 'Đang lưu...' : 'Lưu phiếu ký gửi'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">SĐT người gửi *</label>
            <input
              type="text"
              value={wbForm.senderPhone}
              onChange={(e) => setWbForm((p) => ({ ...p, senderPhone: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tên người gửi</label>
            <input
              type="text"
              value={wbForm.senderName}
              onChange={(e) => setWbForm((p) => ({ ...p, senderName: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">SĐT người nhận</label>
            <input
              type="text"
              value={wbForm.receiverPhone}
              onChange={(e) => setWbForm((p) => ({ ...p, receiverPhone: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tên người nhận</label>
            <input
              type="text"
              value={wbForm.receiverName}
              onChange={(e) => setWbForm((p) => ({ ...p, receiverName: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Bến đích / Điểm giao *</label>
            <input
              type="text"
              value={wbForm.destination}
              onChange={(e) => setWbForm((p) => ({ ...p, destination: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Gắn chuyến xe</label>
            <SaasSelect
              size="md"
              value={wbForm.tripId}
              onChange={(v) => setWbForm((p) => ({ ...p, tripId: v }))}
              options={[
                { value: '', label: 'Chưa xếp chuyến' },
                ...activeTrips.map((t) => ({ value: t.id, label: `${t.id} • ${t.vehiclePlate}` })),
              ]}
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số kiện</label>
            <input
              type="number"
              min="1"
              value={wbForm.packageCount}
              onChange={(e) => setWbForm((p) => ({ ...p, packageCount: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Trọng lượng (kg)</label>
            <input
              type="number"
              step="0.5"
              value={wbForm.weightKg}
              onChange={(e) => setWbForm((p) => ({ ...p, weightKg: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Thể tích (m³)</label>
            <input
              type="number"
              step="0.05"
              value={wbForm.volumeM3}
              onChange={(e) => setWbForm((p) => ({ ...p, volumeM3: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Cước vận chuyển</label>
            <input
              type="number"
              value={wbForm.freightFee}
              onChange={(e) => setWbForm((p) => ({ ...p, freightFee: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ai trả cước</label>
            <SaasSelect
              size="md"
              value={wbForm.freightPayer}
              onChange={(v) => setWbForm((p) => ({ ...p, freightPayer: v }))}
              options={FREIGHT_PAYER_OPTIONS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Thu hộ COD chủ hàng</label>
            <input
              type="number"
              value={wbForm.codAmount}
              onChange={(e) => setWbForm((p) => ({ ...p, codAmount: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Trạng thái bến</label>
            <SaasSelect
              size="md"
              value={wbForm.status}
              onChange={(v) => setWbForm((p) => ({ ...p, status: v }))}
              options={[
                { value: 'at_origin', label: 'Mới nhận tại bến gửi' },
                { value: 'in_transit', label: 'Đang trên xe' },
                { value: 'arrived_depot', label: 'Đã xuống bến đích (Tồn bến)' },
                { value: 'delivered', label: 'Đã giao khách' },
              ]}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ghi chú hàng hóa</label>
            <input
              type="text"
              value={wbForm.note}
              onChange={(e) => setWbForm((p) => ({ ...p, note: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
        </div>
      </SideDrawer>

      {/* Multi-Batch Delivery SideDrawer (DLV-) */}
      <SideDrawer
        open={dlvDrawerOpen}
        onClose={() => setDlvDrawerOpen(false)}
        title={`Giao thêm đợt — ${dlvTargetOrder?.id || ''}`}
        subtitle={`Khách: ${dlvTargetOrder?.customerName || 'Công trình'}`}
        widthClass="max-w-lg"
        onSubmit={handleSaveDeliveryBatch}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDlvDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={savingDlv}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold disabled:opacity-50"
            >
              {savingDlv ? 'Đang lưu...' : 'Chốt đợt giao (DLV)'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tài xế / Người giao</label>
            <input
              type="text"
              value={dlvDriverName}
              onChange={(e) => setDlvDriverName(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ghi chú chuyến</label>
            <input
              type="text"
              value={dlvNote}
              onChange={(e) => setDlvNote(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
        </div>

        {dlvTargetOrder && (
          <div className="pt-3 border-t border-slate-100 divide-y divide-slate-100">
            {computeOrderDeliveryProgress(dlvTargetOrder).itemProgress.map((it) => (
              <div key={it.key} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">{it.name}</div>
                  <div className="text-[11px] font-light text-slate-900 tabular-nums">
                    Đặt: {it.orderedQty} • Đã giao: {it.deliveredQty} • Còn lại: {it.remainingQty}
                  </div>
                </div>
                <input
                  type="number"
                  min="0"
                  max={it.remainingQty}
                  step="any"
                  value={dlvQtyMap[it.key] ?? 0}
                  onChange={(e) => setDlvQtyMap((p) => ({ ...p, [it.key]: e.target.value }))}
                  className="w-24 h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums text-right"
                />
              </div>
            ))}
          </div>
        )}
      </SideDrawer>

      {/* Printable Waybill Package Labels & A5 Receipt Modal */}
      {printWb && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setPrintWb(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Biên nhận A5 & Tem kiện {printWb.id} ({printWb.packageCount || 1} kiện)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => typeof window !== 'undefined' && window.print?.()}
                  className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  In ngay
                </button>
                <button
                  type="button"
                  onClick={() => setPrintWb(null)}
                  className="h-8 px-3 rounded-lg border border-slate-200 text-xs font-medium"
                >
                  Đóng
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto fdl-thin-scroll space-y-5">
              {/* A5 Receipt */}
              <div className="border border-slate-300 rounded-lg p-4 space-y-2 text-xs">
                <div className="flex items-start justify-between border-b border-slate-200 pb-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900">BIÊN NHẬN KÝ GỬI HÀNG HÓA (A5)</div>
                    <div className="text-[11px] text-slate-700">
                      {workspace?.shopName || shopBrand?.shopName || 'CHÀNH XE / VẬN TẢI'}
                    </div>
                  </div>
                  <div className="text-right font-mono font-bold text-slate-900">{printWb.id}</div>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="font-semibold text-slate-900">
                      Người gửi: {printWb.senderName || '—'} ({printWb.senderPhone})
                    </div>
                    <div className="text-slate-700">
                      Người nhận: {printWb.receiverName || '—'} ({printWb.receiverPhone})
                    </div>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900">Bến đích: {printWb.destination}</div>
                    <div className="text-slate-700 tabular-nums">
                      Số kiện: {printWb.packageCount || 1} • {printWb.weightKg || 0} kg • {printWb.volumeM3 || 0} m³
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between font-bold">
                  <span>
                    Cước ({FREIGHT_PAYER_OPTIONS.find((f) => f.value === printWb.freightPayer)?.label}):{' '}
                    {formatVnd(printWb.freightFee || 0)}
                  </span>
                  <span>Thu hộ COD: {formatVnd(printWb.codAmount || 0)}</span>
                </div>
              </div>

              {/* Package Labels Kiện i/N */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {Array.from({ length: Math.min(20, Math.max(1, Number(printWb.packageCount) || 1)) }).map(
                  (_, idx) => {
                    const totalPkg = Math.max(1, Number(printWb.packageCount) || 1);
                    const qrUrl = buildQrSvgDataUrl(`${printWb.id}|${idx + 1}/${totalPkg}|${printWb.destination}`, {
                      size: 80,
                    });
                    return (
                      <div
                        key={idx}
                        className="border border-slate-300 rounded-lg p-3 flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1 text-xs min-w-0">
                          <div className="font-mono font-bold text-slate-900">{printWb.id}</div>
                          <div className="text-sm font-bold text-slate-900">
                            Kiện {idx + 1}/{totalPkg}
                          </div>
                          <div className="font-semibold text-slate-900 truncate">{printWb.destination}</div>
                          <div className="text-[11px] text-slate-700 truncate">
                            Nhận: {printWb.receiverName || printWb.receiverPhone}
                          </div>
                        </div>
                        <img src={qrUrl} alt={`QR ${printWb.id}`} className="w-16 h-16 shrink-0" />
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        tone={confirmState?.tone || 'primary'}
        title={confirmState?.title || 'Xác nhận'}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Xác nhận'}
        onConfirm={() => confirmState?.onConfirm?.()}
        onClose={() => setConfirmState(null)}
      />
    </div>
  );
}

export default FleetConsignmentPage;
