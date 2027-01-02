import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Car,
  Check,
  CheckCircle2,
  FlaskConical,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Shirt,
  Smartphone,
  Watch,
  Wrench,
  X,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { parseSerialBatchInput } from '../services/inventoryLots';
import {
  generateRecordId,
  sanitizeModuleImageUrl,
  saveProductSerialTransaction,
  saveVehicleProfileTransaction,
  saveWarrantyOrRepairTransaction,
} from '../services/posStore';
import { getTodayKey } from '../services/quota';
import { isSoftDeletedRecord } from '../services/setupProgress';
import { resizeImageToDataUrl } from '../services/shopTheme';
import { translateAppError } from '../services/errorMessages';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0)) + ' đ';

const WRT_STEPS = [
  { id: 'received', label: 'Tiếp nhận' },
  { id: 'quoted', label: 'Báo giá' },
  { id: 'repairing', label: 'Đang sửa' },
  { id: 'ready', label: 'Chờ lấy' },
  { id: 'returned', label: 'Đã trả' },
];

const LND_STEPS = [
  { id: 'received', label: 'Đã nhận' },
  { id: 'washing', label: 'Đang giặt / Hấp' },
  { id: 'folded', label: 'Đã sấy gấp' },
  { id: 'delivered', label: 'Đã giao' },
];

function getInitialTabByIndustry(industryId = '') {
  const ind = String(industryId || '').toLowerCase();
  if (ind === 'garage') return 'garage';
  if (ind === 'laundry_cleaning') return 'laundry';
  if (ind === 'medical_clinic') return 'warranty';
  return 'serials';
}

export function SerialTradeInHelper({
  products = [],
  onSelectSerial,
  onApplyTradeIn,
}) {
  const [open, setOpen] = useState(false);
  const [tradeModel, setTradeModel] = useState('');
  const [tradeImei, setTradeImei] = useState('');
  const [tradeValue, setTradeValue] = useState(0);
  const [selectedProdId, setSelectedProdId] = useState('');

  const serialProducts = useMemo(
    () => (products || []).filter((p) => p && !isSoftDeletedRecord(p) && Array.isArray(p.serials) && p.serials.length > 0),
    [products]
  );

  const activeProd = serialProducts.find((p) => p.id === selectedProdId) || serialProducts[0] || null;
  const inStockSerials = useMemo(
    () => (activeProd?.serials || []).filter((s) => s && s.status === 'in_stock'),
    [activeProd]
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span>IMEI / Thu cũ</span>
      </button>

      <SideDrawer
        open={open}
        onClose={() => setOpen(false)}
        title="Chọn IMEI xuất bán & Thu cũ Đổi mới"
        subtitle="Chọn mã IMEI từ kho hoặc định giá máy cũ trừ thẳng vào hóa đơn"
        widthClass="max-w-md"
        footer={
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
          >
            Đóng
          </button>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-900">1. Chọn IMEI / Serial trong kho</p>
            {serialProducts.length > 0 ? (
              <>
                <SaasSelect
                  size="md"
                  value={activeProd?.id || ''}
                  onChange={setSelectedProdId}
                  options={serialProducts.map((p) => ({ value: p.id, label: p.displayName || p.name }))}
                />
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-40 overflow-auto">
                  {inStockSerials.map((s) => (
                    <button
                      key={s.code}
                      type="button"
                      onClick={() => {
                        onSelectSerial?.(activeProd, s);
                        setOpen(false);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-slate-900 tabular-nums">{s.code}</span>
                      <span className="text-[11px] text-slate-500">{s.conditionNote || 'Mới 100%'}</span>
                    </button>
                  ))}
                  {inStockSerials.length === 0 && (
                    <p className="p-3 text-xs text-slate-500 text-center">Không còn Serial tồn kho cho mã này.</p>
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">Chưa có sản phẩm nào khai báo danh sách Serial/IMEI.</p>
            )}
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <p className="text-xs font-bold text-slate-900">2. Thu cũ Đổi mới (Trade-in)</p>
            <input
              type="text"
              value={tradeModel}
              onChange={(e) => setTradeModel(e.target.value)}
              placeholder="Tên máy cũ thu vào (VD: iPhone 13 Pro 128GB)"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={tradeImei}
                onChange={(e) => setTradeImei(e.target.value)}
                placeholder="IMEI / Serial máy cũ"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
              <input
                type="number"
                min="0"
                step="100000"
                value={tradeValue}
                onChange={(e) => setTradeValue(Math.max(0, Number(e.target.value) || 0))}
                placeholder="Giá thu lại (đ)"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!tradeModel.trim() || tradeValue <= 0) return;
                onApplyTradeIn?.({
                  model: tradeModel.trim(),
                  imei: tradeImei.trim(),
                  valuation: tradeValue,
                });
                setOpen(false);
              }}
              className="w-full h-9 rounded-lg border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold"
            >
              Áp dụng trừ tiền Thu cũ ({formatVnd(tradeValue)})
            </button>
          </div>
        </div>
      </SideDrawer>
    </>
  );
}

export default function SerialWarrantyPage({
  user = null,
  wsId = '',
  workspace = null,
  isDemoMode = false,
  preset = null,
  industryId = '',
  products = [],
  partners = [],
  staffList = [],
  moduleCollections = null,
  onSaveSubdoc,
  onOpenTour,
  onLogAudit,
  onToast,
}) {
  const effectiveIndustry = industryId || workspace?.industryId || workspace?.industry || '';
  const [activeTab, setActiveTab] = useState(() => getInitialTabByIndustry(effectiveIndustry));
  const [lookupQuery, setLookupQuery] = useState('');
  const [saving, setSaving] = useState(false);

  // Tab 1: Serials / Trade-in / Consignment drawers
  const [bulkSerialDrawer, setBulkSerialDrawer] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    productId: '',
    rawCodes: '',
    condition: 'new',
    warrantyMonths: 12,
    consignmentFeePct: 10,
    consignorName: '',
  });
  const [tradeInDrawer, setTradeInDrawer] = useState(false);
  const [tradeInForm, setTradeInForm] = useState({
    productId: '',
    modelName: '',
    imei: '',
    batteryPct: '92%',
    valuationAmount: 6500000,
    note: '',
  });

  // Tab 2: Warranty WRT- & Labo LAB-
  const [wrtDrawer, setWrtDrawer] = useState(false);
  const [wrtForm, setWrtForm] = useState({
    id: '',
    subMode: 'repair', // 'repair' | 'labo' | 'stringing'
    customerName: '',
    customerPhone: '',
    productName: '',
    serialCode: '',
    passcodeNote: '',
    issueNote: '',
    status: 'received',
    partProductId: '',
    partQty: 1,
    laborFee: 150000,
    warrantyCovered: false,
    scratchPhotoUrl: '',
    labName: '',
    refractionSpec: '',
    racketStringType: 'BG65',
    racketTensionKg: '10.5',
  });

  // Tab 3: Garage RO-
  const [roDrawer, setRoDrawer] = useState(false);
  const [roForm, setRoForm] = useState({
    id: '',
    customerName: '',
    customerPhone: '',
    vehiclePlate: '',
    vehicleModel: '',
    odoKm: 30000,
    fuelLevel: '50%',
    customerRequest: '',
    status: 'received',
    partProductId: '',
    partQty: 1,
    laborTitle: 'Công kiểm tra & bảo dưỡng',
    laborFee: 250000,
    mechanicId: '',
    mechanicCommPct: 15,
    insuranceCoverAmount: 0,
    cornerPhotos: { front: '', back: '', left: '', right: '' },
  });

  // Tab 4: Laundry LND-
  const [lndDrawer, setLndDrawer] = useState(false);
  const [lndForm, setLndForm] = useState({
    id: '',
    customerName: '',
    customerPhone: '',
    mode: 'kg', // 'kg' | 'piece' | 'b2b'
    weightKg: 4,
    itemCount: 1,
    pricePerUnit: 18000,
    dueDate: getTodayKey(),
    dueTime: '17:30',
    status: 'received',
    damagePhotoUrl: '',
    b2bTowelsSent: 0,
    b2bSheetsSent: 0,
    note: '',
  });
  const [tagPreviewLnd, setTagPreviewLnd] = useState(null);
  const [incidentConfirm, setIncidentConfirm] = useState(null);

  const serialDocs = useMemo(
    () => (moduleCollections?.product_serials || []).filter((x) => x && !isSoftDeletedRecord(x)),
    [moduleCollections?.product_serials]
  );
  const warrantyDocs = useMemo(
    () => (moduleCollections?.warranty_tickets || []).filter((x) => x && !isSoftDeletedRecord(x)),
    [moduleCollections?.warranty_tickets]
  );
  const laboDocs = useMemo(
    () => (moduleCollections?.labo_orders || []).filter((x) => x && !isSoftDeletedRecord(x)),
    [moduleCollections?.labo_orders]
  );
  const repairOrders = useMemo(
    () => (moduleCollections?.repair_orders || []).filter((x) => x && !isSoftDeletedRecord(x)),
    [moduleCollections?.repair_orders]
  );
  const vehicleProfiles = useMemo(
    () => (moduleCollections?.vehicle_profiles || []).filter((x) => x && !isSoftDeletedRecord(x)),
    [moduleCollections?.vehicle_profiles]
  );
  const laundryTickets = useMemo(
    () => (moduleCollections?.laundry_tickets || []).filter((x) => x && !isSoftDeletedRecord(x)),
    [moduleCollections?.laundry_tickets]
  );

  const sellableProducts = useMemo(
    () => (products || []).filter((p) => p && !isSoftDeletedRecord(p) && !p.isMaterial && !p.isSemiFinished),
    [products]
  );
  const activeStaff = useMemo(
    () => (staffList || []).filter((s) => s && !isSoftDeletedRecord(s)),
    [staffList]
  );

  // Merge product_serials + product.serials
  const allSerials = useMemo(() => {
    const map = new Map();
    serialDocs.forEach((s) => map.set(s.code || s.id, s));
    (products || []).forEach((p) => {
      (p?.serials || []).forEach((s) => {
        if (!s?.code) return;
        if (!map.has(s.code)) {
          map.set(s.code, {
            id: s.id || s.code,
            ...s,
            productId: p.id,
            productName: p.displayName || p.name,
          });
        }
      });
    });
    return Array.from(map.values());
  }, [serialDocs, products]);

  const qLow = lookupQuery.trim().toLowerCase();

  const filteredSerials = useMemo(() => {
    if (!qLow) return allSerials;
    return allSerials.filter((s) =>
      `${s.id} ${s.code} ${s.productName} ${s.customerName} ${s.customerPhone} ${s.conditionNote || ''}`
        .toLowerCase()
        .includes(qLow)
    );
  }, [allSerials, qLow]);

  const filteredWarranties = useMemo(() => {
    const combined = [
      ...warrantyDocs.map((w) => ({ ...w, _subcol: 'warranty_tickets' })),
      ...laboDocs.map((l) => ({
        ...l,
        customerName: l.patientName,
        customerPhone: l.patientPhone,
        productName: l.labName,
        issueNote: l.spec,
        _subcol: 'labo_orders',
      })),
    ];
    if (!qLow) return combined;
    return combined.filter((w) =>
      `${w.id} ${w.customerName} ${w.customerPhone} ${w.serialCode || ''} ${w.productName} ${w.issueNote || ''}`
        .toLowerCase()
        .includes(qLow)
    );
  }, [warrantyDocs, laboDocs, qLow]);

  const filteredRos = useMemo(() => {
    if (!qLow) return repairOrders;
    return repairOrders.filter((r) =>
      `${r.id} ${r.vehiclePlate} ${r.vehicleModel} ${r.customerName} ${r.customerPhone}`
        .toLowerCase()
        .includes(qLow)
    );
  }, [repairOrders, qLow]);

  const filteredLaundries = useMemo(() => {
    if (!qLow) return laundryTickets;
    return laundryTickets.filter((l) =>
      `${l.id} ${l.customerName} ${l.customerPhone} ${l.note || ''}`.toLowerCase().includes(qLow)
    );
  }, [laundryTickets, qLow]);

  const handleBulkSaveSerials = async (e) => {
    e?.preventDefault?.();
    const codes = parseSerialBatchInput(bulkForm.rawCodes);
    if (codes.length === 0) {
      onToast?.('Vui lòng nhập hoặc quét ít nhất 1 mã IMEI / Serial.', 'error');
      return;
    }
    const prod = sellableProducts.find((p) => p.id === bulkForm.productId) || sellableProducts[0];
    const condLabels = {
      new: 'Mới 100%',
      like_new: 'Like-new',
      display: 'Trưng bày',
      consignment: `Ký gửi (Phí ${bulkForm.consignmentFeePct}%)`,
    };
    setSaving(true);
    try {
      const guestOrDemo = !user || isDemoMode || !wsId;
      for (const code of codes) {
        const serObj = {
          id: generateRecordId('SER'),
          code,
          productId: prod?.id || '',
          productName: prod?.displayName || prod?.name || 'Sản phẩm Serial',
          status: 'in_stock',
          condition: bulkForm.condition,
          conditionNote: condLabels[bulkForm.condition] || 'Mới 100%',
          warrantyMonths: Number(bulkForm.warrantyMonths) || 12,
          ...(bulkForm.condition === 'consignment'
            ? {
                consignmentFeePct: Number(bulkForm.consignmentFeePct) || 10,
                consignorName: bulkForm.consignorName.trim(),
              }
            : {}),
        };
        await saveProductSerialTransaction({
          wsId,
          serial: serObj,
          productId: prod?.id || '',
          isDemoMode: guestOrDemo,
        });
        await onSaveSubdoc?.('product_serials', serObj);
      }
      onToast?.(`Đã nhập ${codes.length} mã IMEI/Serial vào kho.`, 'success');
      setBulkSerialDrawer(false);
      setBulkForm((p) => ({ ...p, rawCodes: '' }));
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu danh sách IMEI/Serial.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTradeIn = async (e) => {
    e?.preventDefault?.();
    if (!tradeInForm.modelName.trim() || !tradeInForm.imei.trim()) {
      onToast?.('Vui lòng nhập tên máy và mã IMEI thu cũ.', 'error');
      return;
    }
    const serObj = {
      id: generateRecordId('SER'),
      code: tradeInForm.imei.trim(),
      productId: tradeInForm.productId || '',
      productName: `${tradeInForm.modelName.trim()} (Thu cũ)`,
      status: 'in_stock',
      condition: 'like_new',
      conditionNote: `Thu cũ • Pin ${tradeInForm.batteryPct} • Giá thu ${formatVnd(tradeInForm.valuationAmount)}`,
      tradeInValuation: Math.max(0, Number(tradeInForm.valuationAmount) || 0),
      warrantyMonths: 6,
    };
    await saveProductSerialTransaction({
      wsId,
      serial: serObj,
      productId: tradeInForm.productId || '',
      isDemoMode: !user || isDemoMode || !wsId,
    });
    await onSaveSubdoc?.('product_serials', serObj);
    onToast?.(`Đã nhập kho máy thu cũ ${serObj.code} (${formatVnd(serObj.tradeInValuation)}).`, 'success');
    setTradeInDrawer(false);
  };

  const handleSaveWarrantyOrLabo = async (e) => {
    e?.preventDefault?.();
    if (!wrtForm.customerName.trim()) {
      onToast?.('Vui lòng nhập tên khách hàng.', 'error');
      return;
    }
    setSaving(true);
    try {
      const guestOrDemo = !user || isDemoMode || !wsId;
      const partProd = sellableProducts.find((p) => p.id === wrtForm.partProductId);
      const partsUsed =
        partProd && Number(wrtForm.partQty) > 0
          ? [{ productId: partProd.id, name: partProd.displayName || partProd.name, qty: Number(wrtForm.partQty), price: Number(partProd.price) || 0 }]
          : [];
      const partTotal = partsUsed.reduce((s, x) => s + x.qty * x.price, 0);
      const totalCost = partTotal + Math.max(0, Number(wrtForm.laborFee) || 0);

      if (wrtForm.subMode === 'labo') {
        const labRec = {
          id: wrtForm.id || generateRecordId('LAB'),
          patientName: wrtForm.customerName.trim(),
          patientPhone: wrtForm.customerPhone.trim(),
          labName: wrtForm.labName.trim() || 'Xưởng Labo / Mài kính',
          spec: wrtForm.refractionSpec.trim() || wrtForm.issueNote.trim(),
          sentDate: getTodayKey(),
          labCost: totalCost,
          status: wrtForm.status === 'returned' ? 'delivered' : 'in_lab',
        };
        await saveWarrantyOrRepairTransaction({
          user,
          wsId,
          subcol: 'labo_orders',
          record: labRec,
          isDemoMode: guestOrDemo,
        });
        await onSaveSubdoc?.('labo_orders', labRec);
        onToast?.(`Đã lưu phiếu Labo ${labRec.id}.`, 'success');
      } else {
        const wrtRec = {
          id: wrtForm.id || generateRecordId('WRT'),
          customerName: wrtForm.customerName.trim(),
          customerPhone: wrtForm.customerPhone.trim(),
          productName:
            wrtForm.subMode === 'stringing'
              ? `Căng vợt (${wrtForm.racketStringType} - ${wrtForm.racketTensionKg}kg)`
              : wrtForm.productName.trim() || 'Thiết bị bảo hành',
          serialCode: wrtForm.serialCode.trim(),
          passcodeNote: wrtForm.passcodeNote.trim(),
          issueNote: wrtForm.issueNote.trim(),
          scratchPhotoUrl: sanitizeModuleImageUrl(wrtForm.scratchPhotoUrl),
          status: wrtForm.status,
          estimatedCost: totalCost,
          warrantyCovered: Boolean(wrtForm.warrantyCovered),
          dateStr: getTodayKey().split('-').reverse().join('/'),
        };
        await saveWarrantyOrRepairTransaction({
          user,
          wsId,
          subcol: 'warranty_tickets',
          record: wrtRec,
          partsUsed,
          collectAmount: wrtForm.status === 'returned' && !wrtForm.warrantyCovered ? totalCost : 0,
          isDemoMode: guestOrDemo,
        });
        await onSaveSubdoc?.('warranty_tickets', wrtRec);
        onToast?.(`Đã lưu phiếu ${wrtRec.id}.`, 'success');
      }
      setWrtDrawer(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu phiếu bảo hành.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRepairOrder = async (e) => {
    e?.preventDefault?.();
    if (!roForm.vehiclePlate.trim()) {
      onToast?.('Vui lòng nhập biển số xe.', 'error');
      return;
    }
    setSaving(true);
    try {
      const guestOrDemo = !user || isDemoMode || !wsId;
      const partProd = sellableProducts.find((p) => p.id === roForm.partProductId);
      const partsUsed =
        partProd && Number(roForm.partQty) > 0
          ? [{ productId: partProd.id, name: partProd.displayName || partProd.name, qty: Number(roForm.partQty), price: Number(partProd.price) || 0 }]
          : [];
      const partsTotal = partsUsed.reduce((s, x) => s + x.qty * x.price, 0);
      const laborAmt = Math.max(0, Number(roForm.laborFee) || 0);
      const totalAmt = partsTotal + laborAmt;
      const insAmt = Math.min(totalAmt, Math.max(0, Number(roForm.insuranceCoverAmount) || 0));
      const custAmt = Math.max(0, totalAmt - insAmt);
      const mechanic = activeStaff.find((s) => s.id === roForm.mechanicId);

      const roRec = {
        id: roForm.id || generateRecordId('RO'),
        customerName: roForm.customerName.trim() || 'Chủ xe',
        customerPhone: roForm.customerPhone.trim(),
        vehiclePlate: roForm.vehiclePlate.trim().toUpperCase(),
        vehicleModel: roForm.vehicleModel.trim(),
        odoKm: Math.max(0, Number(roForm.odoKm) || 0),
        fuelLevel: roForm.fuelLevel,
        customerRequest: roForm.customerRequest.trim(),
        status: roForm.status,
        parts: partsUsed,
        laborItems: [
          {
            title: roForm.laborTitle.trim() || 'Công sửa chữa',
            mechanicName: mechanic?.name || 'KTV Gara',
            commPct: Number(roForm.mechanicCommPct) || 15,
            amount: laborAmt,
          },
        ],
        insuranceAmount: insAmt,
        customerPayAmount: custAmt,
        totalAmount: totalAmt,
        cornerPhotos: roForm.cornerPhotos,
        dateStr: getTodayKey().split('-').reverse().join('/'),
      };

      await saveWarrantyOrRepairTransaction({
        user,
        wsId,
        subcol: 'repair_orders',
        record: roRec,
        partsUsed,
        collectAmount: roForm.status === 'completed' ? custAmt : 0,
        isDemoMode: guestOrDemo,
      });
      await onSaveSubdoc?.('repair_orders', roRec);

      const vehRec = {
        id: generateRecordId('VEH'),
        plate: roRec.vehiclePlate,
        model: roRec.vehicleModel,
        ownerName: roRec.customerName,
        ownerPhone: roRec.customerPhone,
        currentOdoKm: roRec.odoKm,
        nextServiceOdoKm: roRec.odoKm + 5000,
      };
      await saveVehicleProfileTransaction({ wsId, vehicle: vehRec, isDemoMode: guestOrDemo });
      await onSaveSubdoc?.('vehicle_profiles', vehRec);

      onToast?.(`Đã lưu phiếu sửa xe ${roRec.id} (${roRec.vehiclePlate}).`, 'success');
      setRoDrawer(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu phiếu sửa xe.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLaundry = async (e) => {
    e?.preventDefault?.();
    if (!lndForm.customerName.trim()) {
      onToast?.('Vui lòng nhập tên khách / khách sạn gửi đồ.', 'error');
      return;
    }
    setSaving(true);
    try {
      const guestOrDemo = !user || isDemoMode || !wsId;
      const qtyBasis = lndForm.mode === 'kg' ? Number(lndForm.weightKg) || 0 : Number(lndForm.itemCount) || 1;
      const totalAmt = Math.round(qtyBasis * Math.max(0, Number(lndForm.pricePerUnit) || 0));
      const lndRec = {
        id: lndForm.id || generateRecordId('LND'),
        customerName: lndForm.customerName.trim(),
        customerPhone: lndForm.customerPhone.trim(),
        mode: lndForm.mode,
        weightKg: Math.max(0, Number(lndForm.weightKg) || 0),
        itemCount: Math.max(1, Number(lndForm.itemCount) || 1),
        pricePerUnit: Math.max(0, Number(lndForm.pricePerUnit) || 0),
        totalAmount: totalAmt,
        dueDate: lndForm.dueDate,
        dueTime: lndForm.dueTime,
        status: lndForm.status,
        damagePhotoUrl: sanitizeModuleImageUrl(lndForm.damagePhotoUrl),
        b2bTowelsSent: Number(lndForm.b2bTowelsSent) || 0,
        b2bSheetsSent: Number(lndForm.b2bSheetsSent) || 0,
        note: lndForm.note.trim(),
      };
      await saveWarrantyOrRepairTransaction({
        user,
        wsId,
        subcol: 'laundry_tickets',
        record: lndRec,
        collectAmount: lndRec.status === 'delivered' ? totalAmt : 0,
        isDemoMode: guestOrDemo,
      });
      await onSaveSubdoc?.('laundry_tickets', lndRec);
      onToast?.(`Đã lưu phiếu giặt ${lndRec.id}.`, 'success');
      setLndDrawer(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu phiếu giặt sấy.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmLaundryIncident = async () => {
    const ticket = incidentConfirm;
    setIncidentConfirm(null);
    if (!ticket) return;
    const compAmt = 100000;
    const txnRec = {
      id: generateRecordId('TXN'),
      isDemo: false,
      active: true,
      type: 'out',
      source: 'laundry_incident',
      includeInPnl: true,
      category: 'Bồi thường sự cố giặt đồ',
      title: `Bồi thường sự cố ${ticket.id} • ${ticket.customerName}`,
      partner: ticket.customerName,
      amount: compAmt,
      date: getTodayKey(),
      dateStr: getTodayKey().split('-').reverse().join('/'),
    };
    await onSaveSubdoc?.('cashbook', txnRec);
    onLogAudit?.('CREATE', 'Sự cố Giặt sấy', `Ghi nhận bồi thường ${formatVnd(compAmt)} cho ${ticket.id}`);
    onToast?.(`Đã ghi nhận phiếu chi bồi thường ${formatVnd(compAmt)} vào Sổ quỹ.`, 'success');
  };

  const uploadImageField = async (setter, key, file) => {
    if (!file) return;
    try {
      const url = await resizeImageToDataUrl(file, 240);
      setter(url);
      onToast?.('Đã tải ảnh tình trạng.', 'success');
    } catch {
      onToast?.('Không thể đọc ảnh đã chọn.', 'error');
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Sticky Toolbar with 1s Lookup */}
      <header className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <div className="relative w-44 sm:w-52 xl:w-72 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Tra cứu 1s: SĐT, IMEI, Biển số, Mã phiếu..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {lookupQuery && (
              <button
                type="button"
                onClick={() => setLookupQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-800"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0 flex-wrap">
            {[
              { id: 'serials', label: `IMEI / Serial (${allSerials.length})` },
              { id: 'warranty', label: `Bảo hành / Labo (${filteredWarranties.length})` },
              { id: 'garage', label: `Sửa xe RO (${filteredRos.length})` },
              { id: 'laundry', label: `Giặt sấy LND (${filteredLaundries.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition whitespace-nowrap ${
                  activeTab === t.id
                    ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeTab === 'serials' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setTradeInForm((p) => ({ ...p, productId: sellableProducts[0]?.id || '' }));
                  setTradeInDrawer(true);
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                Thu cũ Đổi mới
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulkForm((p) => ({ ...p, productId: sellableProducts[0]?.id || '' }));
                  setBulkSerialDrawer(true);
                }}
                className="h-9 px-3 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Nạp IMEI
              </button>
            </>
          )}
          {activeTab === 'warranty' && (
            <button
              type="button"
              onClick={() =>
                setWrtForm({
                  id: '',
                  subMode: effectiveIndustry === 'medical_clinic' ? 'labo' : effectiveIndustry === 'sports_fitness' ? 'stringing' : 'repair',
                  customerName: '',
                  customerPhone: '',
                  productName: '',
                  serialCode: '',
                  passcodeNote: '',
                  issueNote: '',
                  status: 'received',
                  partProductId: '',
                  partQty: 1,
                  laborFee: 150000,
                  warrantyCovered: false,
                  scratchPhotoUrl: '',
                  labName: '',
                  refractionSpec: '',
                  racketStringType: 'BG65',
                  racketTensionKg: '10.5',
                }) || setWrtDrawer(true)
              }
              className="h-9 px-3 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Nhận Bảo hành / Labo
            </button>
          )}
          {activeTab === 'garage' && (
            <button
              type="button"
              onClick={() => {
                setRoForm({
                  id: '',
                  customerName: '',
                  customerPhone: '',
                  vehiclePlate: '',
                  vehicleModel: '',
                  odoKm: 30000,
                  fuelLevel: '50%',
                  customerRequest: '',
                  status: 'received',
                  partProductId: '',
                  partQty: 1,
                  laborTitle: 'Công kiểm tra & bảo dưỡng',
                  laborFee: 250000,
                  mechanicId: activeStaff[0]?.id || '',
                  mechanicCommPct: 15,
                  insuranceCoverAmount: 0,
                  cornerPhotos: { front: '', back: '', left: '', right: '' },
                });
                setRoDrawer(true);
              }}
              className="h-9 px-3 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Tiếp nhận xe RO-
            </button>
          )}
          {activeTab === 'laundry' && (
            <button
              type="button"
              onClick={() => {
                setLndForm({
                  id: '',
                  customerName: '',
                  customerPhone: '',
                  mode: 'kg',
                  weightKg: 4,
                  itemCount: 1,
                  pricePerUnit: 18000,
                  dueDate: getTodayKey(),
                  dueTime: '17:30',
                  status: 'received',
                  damagePhotoUrl: '',
                  b2bTowelsSent: 0,
                  b2bSheetsSent: 0,
                  note: '',
                });
                setLndDrawer(true);
              }}
              className="h-9 px-3 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Nhận đồ Giặt LND-
            </button>
          )}
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">IMEI / Serial trong kho</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">
            {allSerials.filter((s) => s.status === 'in_stock').length} / {allSerials.length} máy
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Phiếu Bảo hành & Labo</p>
          <p className="text-base font-bold font-heading text-[var(--fdl-primary-text)] tabular-nums mt-0.5">
            {filteredWarranties.filter((w) => !['returned', 'delivered'].includes(w.status)).length} đang xử lý
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Xe đang tại Gara (RO-)</p>
          <p className="text-base font-bold font-heading text-amber-700 tabular-nums mt-0.5">
            {repairOrders.filter((r) => r.status !== 'completed').length} xe • {vehicleProfiles.length} hồ sơ
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Giỏ đồ Giặt sấy (LND-)</p>
          <p className="text-base font-bold font-heading text-sky-700 tabular-nums mt-0.5">
            {laundryTickets.filter((l) => l.status !== 'delivered').length} giỏ đang xử lý
          </p>
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 overflow-auto">
        {activeTab === 'serials' && (
          <>
            <MobileListView isEmpty={filteredSerials.length === 0} emptyText="Chưa có mã IMEI / Serial nào.">
              {filteredSerials.map((s) => (
                <MobileListRow
                  key={`mob-ser-${s.code || s.id}`}
                  title={`${s.code} • ${s.productName || 'Thiết bị'}`}
                  rightTop={s.status === 'in_stock' ? 'Sẵn kho' : 'Đã xuất'}
                  subtitle={`${s.conditionNote || 'Mới 100%'}${s.customerName ? ` • ${s.customerName}` : ''}`}
                />
              ))}
            </MobileListView>
            <table className="hidden md:table w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-700">
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-36">IMEI / Serial</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Sản phẩm</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Tình trạng / Ký gửi</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Khách hàng / Hạn BH</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-28">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredSerials.map((s) => (
                  <tr key={s.id || s.code} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-bold text-slate-900 tabular-nums">{s.code}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{s.productName || '—'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{s.conditionNote || 'Mới 100%'}</td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {s.customerName ? `${s.customerName} (${s.customerPhone || ''})` : `BH ${s.warrantyMonths || 12} tháng`}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`text-[11px] font-semibold ${
                          s.status === 'in_stock' ? 'text-[var(--fdl-primary-text)]' : 'text-slate-600'
                        }`}
                      >
                        {s.status === 'in_stock' ? 'Sẵn kho' : 'Đã bán / Xuất'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {activeTab === 'warranty' && (
          <div className="p-4 xl:p-5 space-y-4">
            {/* 5-step Repair Kanban */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              {WRT_STEPS.map((step) => {
                const colItems = filteredWarranties.filter(
                  (w) => (w.status || 'received') === step.id || (step.id === 'returned' && w.status === 'delivered')
                );
                return (
                  <div key={step.id} className="rounded-xl border border-slate-200 bg-white flex flex-col">
                    <div className="px-3 py-2 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{step.label}</span>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">{colItems.length}</span>
                    </div>
                    <div className="p-2 space-y-2 flex-1">
                      {colItems.map((item) => {
                        const nextIdx = WRT_STEPS.findIndex((x) => x.id === step.id) + 1;
                        const nextStep = WRT_STEPS[nextIdx];
                        return (
                          <div key={item.id} className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-slate-900 tabular-nums">{item.id}</span>
                              {item.warrantyCovered && (
                                <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)]">BH 0đ</span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-slate-900 truncate">{item.customerName}</p>
                            <p className="text-[11px] text-slate-600 line-clamp-2">
                              {item.productName} • {item.issueNote}
                            </p>
                            {nextStep && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const nextSt = item._subcol === 'labo_orders' && nextStep.id === 'returned' ? 'delivered' : nextStep.id;
                                  await onSaveSubdoc?.(item._subcol, { ...item, status: nextSt });
                                  onToast?.(`Chuyển ${item.id} sang ${nextStep.label}.`, 'success');
                                }}
                                className="w-full h-7 rounded bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold"
                              >
                                Chuyển {nextStep.label}
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {colItems.length === 0 && (
                        <p className="py-4 text-center text-[11px] text-slate-400">Trống</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'garage' && (
          <>
            <MobileListView isEmpty={filteredRos.length === 0} emptyText="Chưa có phiếu sửa xe RO- nào.">
              {filteredRos.map((ro) => (
                <MobileListRow
                  key={`mob-ro-${ro.id}`}
                  title={`${ro.vehiclePlate} • ${ro.vehicleModel || ro.id}`}
                  rightTop={formatVnd(ro.totalAmount)}
                  subtitle={`${ro.customerName} • Odo ${ro.odoKm?.toLocaleString('vi-VN')} km`}
                  rightBottom={ro.status === 'completed' ? 'Đã nghiệm thu' : 'Đang sửa'}
                />
              ))}
            </MobileListView>
            <table className="hidden md:table w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-700">
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-28">Mã RO</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Biển số & Dòng xe</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Phụ tùng vs Công thợ</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-40 text-right">Bảo hiểm / Khách trả</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-36 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRos.map((ro) => (
                  <tr key={ro.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-bold text-slate-900 tabular-nums">{ro.id}</td>
                    <td className="px-4 py-2.5">
                      <p className="font-bold text-slate-900">{ro.vehiclePlate} {ro.vehicleModel ? `• ${ro.vehicleModel}` : ''}</p>
                      <p className="text-[11px] text-slate-500">
                        {ro.customerName} • Odo {Number(ro.odoKm || 0).toLocaleString('vi-VN')} km • Xăng {ro.fuelLevel || '50%'}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      <p>Phụ tùng: {(ro.parts || []).map((p) => `${p.qty}x ${p.name}`).join(', ') || 'Không'}</p>
                      <p className="text-[11px] text-slate-500">
                        Công thợ: {(ro.laborItems || []).map((l) => `${l.title} (${l.mechanicName})`).join(', ')}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <p className="font-bold text-slate-900">{formatVnd(ro.totalAmount)}</p>
                      {Number(ro.insuranceAmount) > 0 && (
                        <p className="text-[11px] text-sky-700">BH trả: {formatVnd(ro.insuranceAmount)}</p>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {ro.status !== 'completed' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onSaveSubdoc?.('repair_orders', { ...ro, status: 'completed' });
                            onToast?.(`Đã nghiệm thu phiếu ${ro.id}.`, 'success');
                          }}
                          className="h-7 px-2.5 rounded bg-[var(--fdl-primary)] text-white text-[11px] font-semibold"
                        >
                          Nghiệm thu
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)]">Hoàn tất</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {activeTab === 'laundry' && (
          <div className="p-4 xl:p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              {LND_STEPS.map((step) => {
                const items = filteredLaundries.filter((l) => (l.status || 'received') === step.id);
                return (
                  <div key={step.id} className="rounded-xl border border-slate-200 bg-white flex flex-col">
                    <div className="px-3 py-2 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{step.label}</span>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">{items.length}</span>
                    </div>
                    <div className="p-2 space-y-2 flex-1">
                      {items.map((l) => {
                        const nextIdx = LND_STEPS.findIndex((x) => x.id === step.id) + 1;
                        const nextStep = LND_STEPS[nextIdx];
                        return (
                          <div key={l.id} className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-slate-900 tabular-nums">{l.id}</span>
                              <span className="text-[11px] font-bold text-[var(--fdl-primary-text)] tabular-nums">
                                {formatVnd(l.totalAmount)}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-900 truncate">{l.customerName}</p>
                            <p className="text-[11px] text-slate-600">
                              {l.mode === 'kg' ? `${l.weightKg} kg` : `${l.itemCount} cái`} • Hẹn {l.dueTime || '17:30'}
                            </p>
                            {(l.b2bTowelsSent > 0 || l.b2bSheetsSent > 0) && (
                              <p className="text-[11px] text-sky-700">
                                B2B: {l.b2bTowelsSent} khăn • {l.b2bSheetsSent} ga
                              </p>
                            )}
                            <div className="flex items-center gap-1 pt-0.5">
                              <button
                                type="button"
                                onClick={() => setTagPreviewLnd(l)}
                                className="h-7 px-2 rounded border border-slate-200 text-[11px] font-medium text-slate-700"
                              >
                                In Tag
                              </button>
                              <button
                                type="button"
                                onClick={() => setIncidentConfirm(l)}
                                className="h-7 px-2 rounded border border-rose-200 text-[11px] font-medium text-rose-600"
                              >
                                Sự cố
                              </button>
                              {nextStep && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onSaveSubdoc?.('laundry_tickets', { ...l, status: nextStep.id });
                                    onToast?.(`Chuyển ${l.id} sang ${nextStep.label}.`, 'success');
                                  }}
                                  className="flex-1 h-7 rounded bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold"
                                >
                                  {nextStep.label}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {items.length === 0 && (
                        <p className="py-4 text-center text-[11px] text-slate-400">Trống</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bulk Serial Drawer */}
      <SideDrawer
        open={bulkSerialDrawer}
        onClose={() => setBulkSerialDrawer(false)}
        title="Nhập kho IMEI / Serial hàng loạt"
        subtitle="Quét súng barcode hoặc dán mỗi mã 1 dòng"
        onSubmit={handleBulkSaveSerials}
        footer={
          <>
            <button type="button" onClick={() => setBulkSerialDrawer(false)} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold">
              Lưu IMEI/Serial
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">Sản phẩm</label>
            <SaasSelect
              size="md"
              value={bulkForm.productId}
              onChange={(v) => setBulkForm((p) => ({ ...p, productId: v }))}
              options={sellableProducts.map((p) => ({ value: p.id, label: p.displayName || p.name }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Tình trạng</label>
              <SaasSelect
                size="md"
                value={bulkForm.condition}
                onChange={(v) => setBulkForm((p) => ({ ...p, condition: v }))}
                options={[
                  { value: 'new', label: 'Mới 100%' },
                  { value: 'like_new', label: 'Like-new' },
                  { value: 'display', label: 'Trưng bày' },
                  { value: 'consignment', label: 'Ký gửi (% phí)' },
                ]}
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Bảo hành (tháng)</label>
              <input
                type="number"
                min="0"
                value={bulkForm.warrantyMonths}
                onChange={(e) => setBulkForm((p) => ({ ...p, warrantyMonths: Number(e.target.value) || 0 }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
          </div>
          {bulkForm.condition === 'consignment' && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={bulkForm.consignorName}
                onChange={(e) => setBulkForm((p) => ({ ...p, consignorName: e.target.value }))}
                placeholder="Tên chủ ký gửi"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
              <input
                type="number"
                min="0"
                max="50"
                value={bulkForm.consignmentFeePct}
                onChange={(e) => setBulkForm((p) => ({ ...p, consignmentFeePct: Number(e.target.value) || 0 }))}
                placeholder="% Phí ký gửi"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
          )}
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">Danh sách IMEI / Serial</label>
            <textarea
              rows={5}
              value={bulkForm.rawCodes}
              onChange={(e) => setBulkForm((p) => ({ ...p, rawCodes: e.target.value }))}
              placeholder="Mỗi dòng 1 mã IMEI hoặc Serial..."
              className="w-full p-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
          </div>
        </div>
      </SideDrawer>

      {/* Trade-in Valuation Drawer */}
      <SideDrawer
        open={tradeInDrawer}
        onClose={() => setTradeInDrawer(false)}
        title="Định giá Thu cũ Đổi mới (Trade-in)"
        subtitle="Nhập máy cũ thu vào kho Like-new để trừ tiền khi khách lên đời máy mới"
        onSubmit={handleSaveTradeIn}
        footer={
          <>
            <button type="button" onClick={() => setTradeInDrawer(false)} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700">
              Hủy
            </button>
            <button type="submit" className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold">
              Nhập kho Thu cũ
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <input
            type="text"
            value={tradeInForm.modelName}
            onChange={(e) => setTradeInForm((p) => ({ ...p, modelName: e.target.value }))}
            placeholder="Tên máy / Đồng hồ cũ thu vào *"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={tradeInForm.imei}
              onChange={(e) => setTradeInForm((p) => ({ ...p, imei: e.target.value }))}
              placeholder="IMEI / Serial *"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
            <input
              type="text"
              value={tradeInForm.batteryPct}
              onChange={(e) => setTradeInForm((p) => ({ ...p, batteryPct: e.target.value }))}
              placeholder="Pin / Ngoại hình"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">Giá định giá thu vào (đ)</label>
            <input
              type="number"
              min="0"
              step="100000"
              value={tradeInForm.valuationAmount}
              onChange={(e) => setTradeInForm((p) => ({ ...p, valuationAmount: Number(e.target.value) || 0 }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
            />
          </div>
        </div>
      </SideDrawer>

      {/* Warranty / Labo / Racket Stringing Drawer */}
      <SideDrawer
        open={wrtDrawer}
        onClose={() => setWrtDrawer(false)}
        title="Tiếp nhận Bảo hành / Sửa chữa / Labo"
        subtitle="Hỗ trợ Bảo hành WRT-, Labo Nha khoa/Kính LAB-, và Căng vợt cầu lông"
        onSubmit={handleSaveWarrantyOrLabo}
        footer={
          <>
            <button type="button" onClick={() => setWrtDrawer(false)} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold">
              Lưu phiếu
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <SaasSelect
            size="md"
            value={wrtForm.subMode}
            onChange={(v) => setWrtForm((p) => ({ ...p, subMode: v }))}
            options={[
              { value: 'repair', label: 'Bảo hành & Sửa chữa (WRT-)' },
              { value: 'labo', label: 'Đặt xưởng Labo Răng / Mài kính (LAB-)' },
              { value: 'stringing', label: 'Phiếu Căng vợt Cầu lông (WRT-)' },
            ]}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={wrtForm.customerName}
              onChange={(e) => setWrtForm((p) => ({ ...p, customerName: e.target.value }))}
              placeholder="Tên khách hàng *"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
            <input
              type="tel"
              value={wrtForm.customerPhone}
              onChange={(e) => setWrtForm((p) => ({ ...p, customerPhone: e.target.value }))}
              placeholder="Số điện thoại"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
          </div>
          {wrtForm.subMode === 'repair' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={wrtForm.productName}
                  onChange={(e) => setWrtForm((p) => ({ ...p, productName: e.target.value }))}
                  placeholder="Tên thiết bị / Model"
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
                />
                <input
                  type="text"
                  value={wrtForm.serialCode}
                  onChange={(e) => setWrtForm((p) => ({ ...p, serialCode: e.target.value }))}
                  placeholder="IMEI / Serial"
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
                />
              </div>
              <input
                type="text"
                value={wrtForm.passcodeNote}
                onChange={(e) => setWrtForm((p) => ({ ...p, passcodeNote: e.target.value }))}
                placeholder="Passcode màn hình / Tình trạng trầy xước"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
              <label className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                Ảnh tình trạng máy khi nhận
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    uploadImageField(
                      (url) => setWrtForm((p) => ({ ...p, scratchPhotoUrl: url })),
                      'scratchPhotoUrl',
                      e.target.files?.[0]
                    )
                  }
                />
              </label>
            </>
          )}
          {wrtForm.subMode === 'labo' && (
            <>
              <input
                type="text"
                value={wrtForm.labName}
                onChange={(e) => setWrtForm((p) => ({ ...p, labName: e.target.value }))}
                placeholder="Tên xưởng Labo"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
              <input
                type="text"
                value={wrtForm.refractionSpec}
                onChange={(e) => setWrtForm((p) => ({ ...p, refractionSpec: e.target.value }))}
                placeholder="Thông số Răng sứ / Khúc xạ Cầu-Trụ-Trục-PD"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </>
          )}
          {wrtForm.subMode === 'stringing' && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={wrtForm.racketStringType}
                onChange={(e) => setWrtForm((p) => ({ ...p, racketStringType: e.target.value }))}
                placeholder="Loại lưới (VD: Yonex BG65)"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
              <input
                type="text"
                value={wrtForm.racketTensionKg}
                onChange={(e) => setWrtForm((p) => ({ ...p, racketTensionKg: e.target.value }))}
                placeholder="Số kg căng (VD: 10.5)"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
          )}
          <input
            type="text"
            value={wrtForm.issueNote}
            onChange={(e) => setWrtForm((p) => ({ ...p, issueNote: e.target.value }))}
            placeholder="Mô tả lỗi / Yêu cầu xử lý"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <SaasSelect
              size="md"
              value={wrtForm.partProductId}
              onChange={(v) => setWrtForm((p) => ({ ...p, partProductId: v }))}
              options={[{ value: '', label: 'Không dùng linh kiện kho' }, ...sellableProducts.map((p) => ({ value: p.id, label: p.displayName || p.name }))]}
            />
            <input
              type="number"
              min="0"
              step="10000"
              value={wrtForm.laborFee}
              onChange={(e) => setWrtForm((p) => ({ ...p, laborFee: Number(e.target.value) || 0 }))}
              placeholder="Tiền công (đ)"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={wrtForm.warrantyCovered}
              onChange={(e) => setWrtForm((p) => ({ ...p, warrantyCovered: e.target.checked }))}
              className="accent-[var(--fdl-primary)]"
            />
            Miễn phí theo hạn Bảo hành
          </label>
        </div>
      </SideDrawer>

      {/* Garage RO- 2-Part Drawer */}
      <SideDrawer
        open={roDrawer}
        onClose={() => setRoDrawer(false)}
        title="Phiếu Sửa chữa Xe (RO-)"
        subtitle="Tách Phụ tùng kho vs Tiền công thợ • Phân tách Bảo hiểm vs Khách trả"
        widthClass="max-w-lg"
        onSubmit={handleSaveRepairOrder}
        footer={
          <>
            <button type="button" onClick={() => setRoDrawer(false)} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold">
              Lưu phiếu RO-
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[11px] font-bold text-slate-900">Phần 1: Tiếp nhận xe & Ảnh 4 góc</p>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={roForm.vehiclePlate}
              onChange={(e) => setRoForm((p) => ({ ...p, vehiclePlate: e.target.value }))}
              placeholder="Biển số xe * (51A-888.99)"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
            <input
              type="text"
              value={roForm.vehicleModel}
              onChange={(e) => setRoForm((p) => ({ ...p, vehicleModel: e.target.value }))}
              placeholder="Hãng / Dòng xe"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
            <input
              type="text"
              value={roForm.customerName}
              onChange={(e) => setRoForm((p) => ({ ...p, customerName: e.target.value }))}
              placeholder="Tên chủ xe"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
            <input
              type="tel"
              value={roForm.customerPhone}
              onChange={(e) => setRoForm((p) => ({ ...p, customerPhone: e.target.value }))}
              placeholder="Số điện thoại"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
            <input
              type="number"
              min="0"
              value={roForm.odoKm}
              onChange={(e) => setRoForm((p) => ({ ...p, odoKm: Number(e.target.value) || 0 }))}
              placeholder="Số Km (Odo)"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
            />
            <SaasSelect
              size="md"
              value={roForm.fuelLevel}
              onChange={(v) => setRoForm((p) => ({ ...p, fuelLevel: v }))}
              options={['25%', '50%', '75%', '100%'].map((f) => ({ value: f, label: `Mức xăng ${f}` }))}
            />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { key: 'front', label: 'Góc Trước' },
              { key: 'back', label: 'Góc Sau' },
              { key: 'left', label: 'Hông Trái' },
              { key: 'right', label: 'Hông Phải' },
            ].map((c) => (
              <label key={c.key} className="h-8 px-2 rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-700 flex items-center justify-center gap-1 cursor-pointer">
                <Camera className="w-3 h-3" />
                {roForm.cornerPhotos[c.key] ? 'Đã chụp' : c.label}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    uploadImageField(
                      (url) =>
                        setRoForm((p) => ({
                          ...p,
                          cornerPhotos: { ...p.cornerPhotos, [c.key]: url },
                        })),
                      c.key,
                      e.target.files?.[0]
                    )
                  }
                />
              </label>
            ))}
          </div>

          <p className="text-[11px] font-bold text-slate-900 border-t border-slate-100 pt-3">
            Phần 2: Phụ tùng kho, Công thợ & Bảo hiểm thân vỏ
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <SaasSelect
                size="md"
                value={roForm.partProductId}
                onChange={(v) => setRoForm((p) => ({ ...p, partProductId: v }))}
                options={[{ value: '', label: 'Chọn phụ tùng xuất kho' }, ...sellableProducts.map((p) => ({ value: p.id, label: `${p.displayName || p.name} (${formatVnd(p.price)})` }))]}
              />
            </div>
            <input
              type="number"
              min="1"
              value={roForm.partQty}
              onChange={(e) => setRoForm((p) => ({ ...p, partQty: Number(e.target.value) || 1 }))}
              className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={roForm.laborTitle}
              onChange={(e) => setRoForm((p) => ({ ...p, laborTitle: e.target.value }))}
              placeholder="Hạng mục công thợ"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
            <input
              type="number"
              min="0"
              step="50000"
              value={roForm.laborFee}
              onChange={(e) => setRoForm((p) => ({ ...p, laborFee: Number(e.target.value) || 0 }))}
              placeholder="Tiền công thợ (đ)"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
            />
            <SaasSelect
              size="md"
              value={roForm.mechanicId}
              onChange={(v) => setRoForm((p) => ({ ...p, mechanicId: v }))}
              options={[{ value: '', label: 'Chọn thợ sửa' }, ...activeStaff.map((s) => ({ value: s.id, label: s.name }))]}
            />
            <input
              type="number"
              min="0"
              step="100000"
              value={roForm.insuranceCoverAmount}
              onChange={(e) => setRoForm((p) => ({ ...p, insuranceCoverAmount: Number(e.target.value) || 0 }))}
              placeholder="Bảo hiểm chi trả (đ)"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
            />
          </div>
        </div>
      </SideDrawer>

      {/* Laundry LND- Drawer */}
      <SideDrawer
        open={lndDrawer}
        onClose={() => setLndDrawer(false)}
        title="Nhận đồ Giặt sấy & Giặt ủi (LND-)"
        subtitle="Hỗ trợ Cân kg, Tính cái (Vest/Giày) và Đếm khăn ga Khách sạn B2B"
        onSubmit={handleSaveLaundry}
        footer={
          <>
            <button type="button" onClick={() => setLndDrawer(false)} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold">
              Lưu phiếu LND-
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={lndForm.customerName}
              onChange={(e) => setLndForm((p) => ({ ...p, customerName: e.target.value }))}
              placeholder="Tên khách / Khách sạn B2B *"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
            <input
              type="tel"
              value={lndForm.customerPhone}
              onChange={(e) => setLndForm((p) => ({ ...p, customerPhone: e.target.value }))}
              placeholder="Số điện thoại"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
          </div>
          <SaasSelect
            size="md"
            value={lndForm.mode}
            onChange={(v) => setLndForm((p) => ({ ...p, mode: v }))}
            options={[
              { value: 'kg', label: 'Giặt sấy tính theo Kg' },
              { value: 'piece', label: 'Giặt hấp / Spa Giày tính theo Cái' },
              { value: 'b2b', label: 'Giặt công nghiệp B2B (Khách sạn / Spa)' },
            ]}
          />
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">{lndForm.mode === 'kg' ? 'Số Kg' : 'Số Cái'}</label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={lndForm.mode === 'kg' ? lndForm.weightKg : lndForm.itemCount}
                onChange={(e) =>
                  setLndForm((p) =>
                    p.mode === 'kg'
                      ? { ...p, weightKg: Number(e.target.value) || 0 }
                      : { ...p, itemCount: Number(e.target.value) || 1 }
                  )
                }
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">Đơn giá (đ)</label>
              <input
                type="number"
                min="0"
                step="1000"
                value={lndForm.pricePerUnit}
                onChange={(e) => setLndForm((p) => ({ ...p, pricePerUnit: Number(e.target.value) || 0 }))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">Giờ hẹn trả</label>
              <input
                type="time"
                value={lndForm.dueTime}
                onChange={(e) => setLndForm((p) => ({ ...p, dueTime: e.target.value }))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
          </div>
          {lndForm.mode === 'b2b' && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                value={lndForm.b2bTowelsSent}
                onChange={(e) => setLndForm((p) => ({ ...p, b2bTowelsSent: Number(e.target.value) || 0 }))}
                placeholder="Số lượng Khăn nhận"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
              <input
                type="number"
                min="0"
                value={lndForm.b2bSheetsSent}
                onChange={(e) => setLndForm((p) => ({ ...p, b2bSheetsSent: Number(e.target.value) || 0 }))}
                placeholder="Số lượng Ga trải giường"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
          )}
          <input
            type="text"
            value={lndForm.note}
            onChange={(e) => setLndForm((p) => ({ ...p, note: e.target.value }))}
            placeholder="Ghi chú vết bẩn, tách đồ trắng/màu..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
          />
          <label className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
            <Camera className="w-3.5 h-3.5" />
            Ảnh tình trạng vết bẩn / rách trước khi giặt
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) =>
                uploadImageField(
                  (url) => setLndForm((p) => ({ ...p, damagePhotoUrl: url })),
                  'damagePhotoUrl',
                  e.target.files?.[0]
                )
              }
            />
          </label>
        </div>
      </SideDrawer>

      {/* Waterproof Tag Preview Drawer */}
      <SideDrawer
        open={Boolean(tagPreviewLnd)}
        onClose={() => setTagPreviewLnd(null)}
        title={`Tem chống nước túi đồ • ${tagPreviewLnd?.id || ''}`}
        subtitle="Dán lên túi giặt / đôi giày để không nhầm giỏ đồ"
        footer={
          <button
            type="button"
            onClick={() => {
              window?.print?.();
              onToast?.(`Đã gửi lệnh in Tag chống nước ${tagPreviewLnd?.id || ''}.`, 'success');
            }}
            className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            In Tag chống nước
          </button>
        }
      >
        {tagPreviewLnd && (
          <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-2 space-y-1 text-xs">
            <p className="text-sm font-bold text-slate-900">{tagPreviewLnd.id}</p>
            <p className="font-semibold text-slate-800">{tagPreviewLnd.customerName} ({tagPreviewLnd.customerPhone || '—'})</p>
            <p className="text-slate-600">
              {tagPreviewLnd.mode === 'kg' ? `${tagPreviewLnd.weightKg} kg` : `${tagPreviewLnd.itemCount} cái`} • Hẹn trả {tagPreviewLnd.dueTime || '17:30'}
            </p>
            <p className="font-bold text-slate-900 tabular-nums">Tổng: {formatVnd(tagPreviewLnd.totalAmount)}</p>
          </div>
        )}
      </SideDrawer>

      {/* Incident & Compensation Confirmation */}
      <ConfirmDialog
        open={Boolean(incidentConfirm)}
        title="Ghi nhận sự cố & Bồi thường vào Sổ quỹ?"
        description={`Xác nhận lập phiếu chi bồi thường 100.000 đ cho giỏ đồ ${incidentConfirm?.id || ''} (${incidentConfirm?.customerName || ''}) vào Sổ quỹ.`}
        confirmLabel="Xác nhận ghi chi"
        tone="danger"
        onConfirm={handleConfirmLaundryIncident}
        onClose={() => setIncidentConfirm(null)}
      />
    </div>
  );
}
