import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  HelpCircle,
  KeyRound,
  Plus,
  Printer,
  QrCode,
  Search,
  Sparkles,
  Trash2,
  Wallet,
  Zap,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { translateAppError } from '../services/errorMessages';
import {
  MAX_CONTRACT_IMAGE_CHARS,
  compressSampleImageToDataUrl,
  computeUtilityMeterReading,
  deleteWorkspaceSubdoc,
  generateRecordId,
  saveUtilityBillsBatchTransaction,
  saveWorkspaceSubdoc,
} from '../services/posStore';
import { buildQrSvgDataUrl } from '../services/qrSvg';
import { buildVietQrUrl, getMonthKey, getTodayKey } from '../services/quota';
import { isSoftDeletedRecord } from '../services/setupProgress';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

function formatIsoToDmy(iso) {
  const s = String(iso || '').trim();
  if (!s) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}

function getDaysUntilIso(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '').trim());
  if (!m) return null;
  const target = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

const VIEW_MODE_OPTIONS = [
  { value: 'rooms', label: 'Sơ đồ Phòng / Ki-ốt / Pallet' },
  { value: 'meters', label: 'Chốt Điện – Nước & VietQR' },
];

const ROOM_STATUS_OPTIONS = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'vacant', label: 'Trống' },
  { value: 'occupied', label: 'Đang thuê' },
  { value: 'cleaning', label: 'Chờ dọn' },
  { value: 'checkout_soon', label: 'Sắp trả' },
  { value: 'overdue', label: 'Quá hạn tiền' },
];

const ROOM_STATUS_META = {
  vacant: { label: 'Trống', dot: 'bg-slate-400', text: 'text-slate-700' },
  occupied: { label: 'Đang thuê', dot: 'bg-[var(--fdl-primary)]', text: 'text-[var(--fdl-primary-text)]' },
  cleaning: { label: 'Chờ dọn', dot: 'bg-amber-500', text: 'text-amber-700' },
  checkout_soon: { label: 'Sắp trả', dot: 'bg-sky-500', text: 'text-sky-700' },
  overdue: { label: 'Quá hạn tiền', dot: 'bg-rose-500', text: 'text-rose-600' },
};

const HOUSEKEEPING_OPTIONS = [
  { value: 'dirty', label: 'Chờ dọn' },
  { value: 'cleaning', label: 'Đang dọn' },
  { value: 'clean', label: 'Đã sạch' },
];

const RATE_MODE_OPTIONS = [
  { value: 'monthly', label: 'Theo tháng' },
  { value: 'nightly', label: 'Theo đêm (Homestay)' },
  { value: 'hourly', label: 'Theo giờ' },
  { value: 'pallet_daily', label: 'Pallet / ngày (Fulfillment)' },
];

const DEFAULT_ASSETS = ['Tivi', 'Máy lạnh', 'Tủ lạnh', 'Chìa khóa / Thẻ từ', 'Bình nóng lạnh'];

export function UtilityBillingPage({
  user = null,
  wsId = '',
  workspace = null,
  shopBrand = null,
  isDemoMode = false,
  roleMode = 'owner',
  roomUnits = [],
  utilityReadings = [],
  contracts = [],
  onSaveSubdoc,
  onDeleteSubdoc,
  onSaveUtilityBillsBatch,
  onCollectUtilityPayment,
  onToast,
  onOpenTour,
}) {
  const [viewMode, setViewMode] = useState('rooms'); // 'rooms' | 'meters'
  const [query, setQuery] = useState('');
  const [floorFilter, setFloorFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [monthKey, setMonthKey] = useState(() => getMonthKey());
  const [defaultElectricRate, setDefaultElectricRate] = useState(3500);
  const [defaultWaterRate, setDefaultWaterRate] = useState(15000);
  const [defaultServiceFee, setDefaultServiceFee] = useState(150000);

  // Local optimistic fallback mirror so standalone mode works smoothly
  const [localRooms, setLocalRooms] = useState(roomUnits);
  const [localReadings, setLocalReadings] = useState(utilityReadings);
  useEffect(() => {
    setLocalRooms(roomUnits);
  }, [roomUnits]);
  useEffect(() => {
    setLocalReadings(utilityReadings);
  }, [utilityReadings]);

  const activeRooms = useMemo(
    () => (localRooms || []).filter((r) => r && !isSoftDeletedRecord(r)),
    [localRooms]
  );

  const activeReadings = useMemo(
    () => (localReadings || []).filter((r) => r && !isSoftDeletedRecord(r)),
    [localReadings]
  );

  const floorOptions = useMemo(() => {
    const set = new Set(activeRooms.map((r) => String(r.floor || 'Tầng 1').trim()).filter(Boolean));
    return [
      { value: 'ALL', label: 'Tất cả tầng / khu' },
      ...Array.from(set).map((f) => ({ value: f, label: f })),
    ];
  }, [activeRooms]);

  const filteredRooms = useMemo(() => {
    const q = String(query || '').trim().toLowerCase();
    return activeRooms.filter((r) => {
      if (floorFilter !== 'ALL' && String(r.floor || 'Tầng 1').trim() !== floorFilter) return false;
      if (statusFilter !== 'ALL' && String(r.status || 'vacant') !== statusFilter) return false;
      if (q) {
        const hay = `${r.id || ''} ${r.code || ''} ${r.name || ''} ${r.tenantName || ''} ${r.tenantPhone || ''} ${r.floor || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeRooms, floorFilter, statusFilter, query]);

  const roomsByFloor = useMemo(() => {
    const map = new Map();
    filteredRooms.forEach((r) => {
      const fl = String(r.floor || 'Tầng 1').trim() || 'Tầng 1';
      if (!map.has(fl)) map.set(fl, []);
      map.get(fl).push(r);
    });
    return Array.from(map.entries());
  }, [filteredRooms]);

  // Room Drawer State
  const [roomDrawerOpen, setRoomDrawerOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [roomForm, setRoomForm] = useState({
    code: '',
    name: '',
    floor: 'Tầng 1',
    status: 'vacant',
    housekeepingStatus: 'clean',
    rateMode: 'monthly',
    hourlyRate: 80000,
    nightlyRate: 450000,
    monthlyRate: 3500000,
    palletDailyRate: 25000,
    pickPackFee: 5000,
    tenantName: '',
    tenantPhone: '',
    cccdNumber: '',
    cccdFrontUrl: '',
    cccdBackUrl: '',
    contractStartDate: getTodayKey(),
    contractEndDate: '',
    depositHeld: 0,
    lastElectricReading: 0,
    lastWaterReading: 0,
    minibarItems: [],
    fixedAssets: DEFAULT_ASSETS.map((n) => ({ name: n, ok: true, note: '' })),
    note: '',
  });
  const [minibarDraftName, setMinibarDraftName] = useState('');
  const [minibarDraftPrice, setMinibarDraftPrice] = useState('');
  const [assetDraftName, setAssetDraftName] = useState('');
  const [savingRoom, setSavingRoom] = useState(false);
  const [confirmState, setConfirmState] = useState(null);

  // Meter Draft Rows (1-screen electric & water grid)
  const [meterDrafts, setMeterDrafts] = useState({});
  const [savingBatch, setSavingBatch] = useState(false);
  const [vietQrModalOpen, setVietQrModalOpen] = useState(false);
  const [vietQrBills, setVietQrBills] = useState([]);

  useEffect(() => {
    const next = {};
    activeRooms.forEach((room) => {
      const existingThisMonth = activeReadings.find(
        (u) => u.roomId === room.id && u.monthKey === monthKey
      );
      const prevReading = activeReadings.find(
        (u) => u.roomId === room.id && u.monthKey !== monthKey
      );
      const eStart = existingThisMonth
        ? Number(existingThisMonth.electricStart) || 0
        : Number(room.lastElectricReading ?? prevReading?.electricEnd ?? 0) || 0;
      const wStart = existingThisMonth
        ? Number(existingThisMonth.waterStart) || 0
        : Number(room.lastWaterReading ?? prevReading?.waterEnd ?? 0) || 0;

      next[room.id] = {
        roomId: room.id,
        roomCode: room.code || '',
        roomName: room.name || room.code || room.id,
        tenantName: room.tenantName || '',
        tenantPhone: room.tenantPhone || '',
        electricStart: eStart,
        electricEnd: existingThisMonth ? Number(existingThisMonth.electricEnd) || eStart : eStart,
        electricRate: existingThisMonth ? Number(existingThisMonth.electricRate) || defaultElectricRate : defaultElectricRate,
        waterStart: wStart,
        waterEnd: existingThisMonth ? Number(existingThisMonth.waterEnd) || wStart : wStart,
        waterRate: existingThisMonth ? Number(existingThisMonth.waterRate) || defaultWaterRate : defaultWaterRate,
        roomFee:
          existingThisMonth?.roomFee !== undefined
            ? Number(existingThisMonth.roomFee) || 0
            : room.status === 'vacant'
            ? 0
            : Number(room.monthlyRate) || 0,
        serviceFee:
          existingThisMonth?.serviceFee !== undefined
            ? Number(existingThisMonth.serviceFee) || 0
            : room.status === 'vacant'
            ? 0
            : defaultServiceFee,
        meterPhotoUrl: existingThisMonth?.meterPhotoUrl || '',
        existingId: existingThisMonth?.id || '',
        orderId: existingThisMonth?.orderId || '',
        paymentStatus: existingThisMonth?.paymentStatus || 'unpaid',
        selected: room.status === 'occupied' || room.status === 'overdue' || room.status === 'checkout_soon',
      };
    });
    setMeterDrafts(next);
  }, [activeRooms, activeReadings, monthKey, defaultElectricRate, defaultWaterRate, defaultServiceFee]);

  const kpis = useMemo(() => {
    const occupiedCount = activeRooms.filter((r) => r.status === 'occupied' || r.status === 'checkout_soon').length;
    const vacantCount = activeRooms.filter((r) => r.status === 'vacant').length;
    const cleaningCount = activeRooms.filter((r) => r.status === 'cleaning' || r.housekeepingStatus === 'dirty').length;
    const expiringCount = activeRooms.filter((r) => {
      const d = getDaysUntilIso(r.contractEndDate);
      return d !== null && d >= 0 && d <= 30;
    }).length;
    const unpaidSum = activeReadings
      .filter((u) => u.paymentStatus !== 'paid')
      .reduce((s, u) => s + (Number(u.totalAmount) || 0), 0);
    return {
      totalRooms: activeRooms.length,
      occupiedCount,
      vacantCount,
      cleaningCount,
      expiringCount,
      unpaidSum,
    };
  }, [activeRooms, activeReadings]);

  const persistRoomDoc = async (docData, isUpdate = false) => {
    if (typeof onSaveSubdoc === 'function') {
      const saved = await onSaveSubdoc('room_units', docData, { isUpdate });
      return saved || docData;
    }
    return saveWorkspaceSubdoc(wsId, 'room_units', docData, { isDemoMode, isUpdate });
  };

  const openRoomDrawer = (room = null) => {
    if (room) {
      setEditingRoom(room);
      setRoomForm({
        code: room.code || '',
        name: room.name || '',
        floor: room.floor || 'Tầng 1',
        status: room.status || 'vacant',
        housekeepingStatus: room.housekeepingStatus || 'clean',
        rateMode: room.rateMode || 'monthly',
        hourlyRate: Number(room.hourlyRate) || 80000,
        nightlyRate: Number(room.nightlyRate) || 450000,
        monthlyRate: Number(room.monthlyRate) || 3500000,
        palletDailyRate: Number(room.palletDailyRate) || 25000,
        pickPackFee: Number(room.pickPackFee) || 5000,
        tenantName: room.tenantName || '',
        tenantPhone: room.tenantPhone || '',
        cccdNumber: room.cccdNumber || '',
        cccdFrontUrl: room.cccdFrontUrl || '',
        cccdBackUrl: room.cccdBackUrl || '',
        contractStartDate: room.contractStartDate || getTodayKey(),
        contractEndDate: room.contractEndDate || '',
        depositHeld: Number(room.depositHeld) || 0,
        lastElectricReading: Number(room.lastElectricReading) || 0,
        lastWaterReading: Number(room.lastWaterReading) || 0,
        minibarItems: Array.isArray(room.minibarItems) ? room.minibarItems : [],
        fixedAssets:
          Array.isArray(room.fixedAssets) && room.fixedAssets.length > 0
            ? room.fixedAssets
            : DEFAULT_ASSETS.map((n) => ({ name: n, ok: true, note: '' })),
        note: room.note || '',
      });
    } else {
      setEditingRoom(null);
      setRoomForm({
        code: `P.${activeRooms.length + 101}`,
        name: `Phòng ${activeRooms.length + 101}`,
        floor: 'Tầng 1',
        status: 'vacant',
        housekeepingStatus: 'clean',
        rateMode: 'monthly',
        hourlyRate: 80000,
        nightlyRate: 450000,
        monthlyRate: 3500000,
        palletDailyRate: 25000,
        pickPackFee: 5000,
        tenantName: '',
        tenantPhone: '',
        cccdNumber: '',
        cccdFrontUrl: '',
        cccdBackUrl: '',
        contractStartDate: getTodayKey(),
        contractEndDate: '',
        depositHeld: 0,
        lastElectricReading: 0,
        lastWaterReading: 0,
        minibarItems: [],
        fixedAssets: DEFAULT_ASSETS.map((n) => ({ name: n, ok: true, note: '' })),
        note: '',
      });
    }
    setMinibarDraftName('');
    setMinibarDraftPrice('');
    setAssetDraftName('');
    setRoomDrawerOpen(true);
  };

  const handleSaveRoom = async (e) => {
    e?.preventDefault?.();
    if (!String(roomForm.name || roomForm.code).trim()) {
      onToast?.('Vui lòng nhập tên hoặc mã phòng / ki-ốt / pallet.', 'error');
      return;
    }
    setSavingRoom(true);
    try {
      const payload = {
        ...(editingRoom || {}),
        id: editingRoom?.id || generateRecordId('ROM'),
        ...roomForm,
        code: String(roomForm.code || roomForm.name).trim(),
        name: String(roomForm.name || roomForm.code).trim(),
        hourlyRate: Math.max(0, Number(roomForm.hourlyRate) || 0),
        nightlyRate: Math.max(0, Number(roomForm.nightlyRate) || 0),
        monthlyRate: Math.max(0, Number(roomForm.monthlyRate) || 0),
        palletDailyRate: Math.max(0, Number(roomForm.palletDailyRate) || 0),
        pickPackFee: Math.max(0, Number(roomForm.pickPackFee) || 0),
        depositHeld: Math.max(0, Number(roomForm.depositHeld) || 0),
        lastElectricReading: Math.max(0, Number(roomForm.lastElectricReading) || 0),
        lastWaterReading: Math.max(0, Number(roomForm.lastWaterReading) || 0),
        active: true,
        isDemo: false,
      };
      const saved = await persistRoomDoc(payload, Boolean(editingRoom?.id));
      setLocalRooms((prev) => {
        const exists = prev.some((x) => x.id === saved.id);
        return exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev];
      });
      onToast?.(`Đã lưu ${saved.name}`, 'success');
      setRoomDrawerOpen(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu thông tin phòng.'), 'error');
    } finally {
      setSavingRoom(false);
    }
  };

  const handleToggleHousekeeping = async (room) => {
    const order = ['dirty', 'cleaning', 'clean'];
    const cur = room.housekeepingStatus || (room.status === 'cleaning' ? 'dirty' : 'clean');
    const nextHk = order[(order.indexOf(cur) + 1) % order.length];
    const nextStatus =
      nextHk === 'clean' && room.status === 'cleaning'
        ? 'vacant'
        : nextHk !== 'clean' && room.status === 'vacant'
        ? 'cleaning'
        : room.status;
    try {
      const updated = { ...room, housekeepingStatus: nextHk, status: nextStatus };
      await persistRoomDoc(updated, true);
      setLocalRooms((prev) => prev.map((r) => (r.id === room.id ? updated : r)));
      const label = HOUSEKEEPING_OPTIONS.find((o) => o.value === nextHk)?.label || nextHk;
      onToast?.(`${room.name}: ${label}`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể cập nhật trạng thái dọn phòng.'), 'error');
    }
  };

  const handleSettleRoomCheckout = async (room) => {
    const minibarSum = (room.minibarItems || []).reduce(
      (s, m) => s + (Number(m.qty) || 1) * (Number(m.price) || 0),
      0
    );
    const refundAmount = Math.max(0, (Number(room.depositHeld) || 0) - minibarSum);
    try {
      const updated = {
        ...room,
        status: 'cleaning',
        housekeepingStatus: 'dirty',
        tenantName: '',
        tenantPhone: '',
        depositHeld: 0,
        minibarItems: [],
        contractEndDate: '',
      };
      await persistRoomDoc(updated, true);
      if (minibarSum > 0 || (Number(room.depositHeld) || 0) > 0) {
        const txn = {
          id: generateRecordId('TXN'),
          isDemo: false,
          active: true,
          type: 'out',
          source: 'utility_deposit_settlement',
          includeInPnl: false,
          category: 'Tất toán trả cọc phòng',
          title: `Hoàn cọc trả phòng ${room.name} (trừ minibar ${formatVnd(minibarSum)})`,
          partner: room.tenantName || room.name,
          phone: room.tenantPhone || '',
          paymentMethod: 'cash',
          amount: refundAmount,
          date: getTodayKey(),
          dateStr: formatIsoToDmy(getTodayKey()),
        };
        if (typeof onSaveSubdoc === 'function') {
          await onSaveSubdoc('cashbook', txn, { isUpdate: false });
        } else {
          await saveWorkspaceSubdoc(wsId, 'cashbook', txn, { isDemoMode });
        }
      }
      setLocalRooms((prev) => prev.map((r) => (r.id === room.id ? updated : r)));
      setRoomDrawerOpen(false);
      onToast?.(`Đã tất toán trả phòng ${room.name} (Hoàn cọc ${formatVnd(refundAmount)})`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể tất toán trả phòng.'), 'error');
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

  const handleMeterChange = (roomId, field, value) => {
    setMeterDrafts((prev) => ({
      ...prev,
      [roomId]: {
        ...(prev[roomId] || {}),
        [field]: value,
      },
    }));
  };

  const meterComputedRows = useMemo(() => {
    return Object.values(meterDrafts).map((row) => {
      const computed = computeUtilityMeterReading({ ...row, monthKey });
      const roomFee = Math.max(0, Math.round(Number(row.roomFee) || 0));
      const serviceFee = Math.max(0, Math.round(Number(row.serviceFee) || 0));
      const grandTotal = roomFee + serviceFee + computed.totalAmount;
      return {
        ...row,
        computed,
        grandTotal,
      };
    });
  }, [meterDrafts, monthKey]);

  const selectedMeterRows = useMemo(
    () => meterComputedRows.filter((r) => r.selected),
    [meterComputedRows]
  );

  const hasInvalidMeterRow = useMemo(
    () => selectedMeterRows.some((r) => !r.computed.valid),
    [selectedMeterRows]
  );

  const handleRunBatchUtilitySave = async () => {
    if (selectedMeterRows.length === 0) {
      onToast?.('Vui lòng chọn ít nhất 1 phòng để chốt chỉ số.', 'error');
      return;
    }
    if (hasInvalidMeterRow) {
      onToast?.('Có phòng có chỉ số mới nhỏ hơn chỉ số cũ. Vui lòng kiểm tra lại.', 'error');
      return;
    }
    setSavingBatch(true);
    try {
      const payloadReadings = selectedMeterRows.map((r) => ({
        id: r.existingId || undefined,
        roomId: r.roomId,
        roomName: r.roomName,
        tenantName: r.tenantName,
        tenantPhone: r.tenantPhone,
        monthKey,
        electricStart: r.electricStart,
        electricEnd: r.electricEnd,
        electricRate: r.electricRate,
        waterStart: r.waterStart,
        waterEnd: r.waterEnd,
        waterRate: r.waterRate,
        roomFee: r.roomFee,
        serviceFee: r.serviceFee,
        meterPhotoUrl: r.meterPhotoUrl || '',
        paymentStatus: r.paymentStatus || 'unpaid',
      }));

      const res =
        typeof onSaveUtilityBillsBatch === 'function'
          ? await onSaveUtilityBillsBatch({ readings: payloadReadings, createDebtOrders: true })
          : await saveUtilityBillsBatchTransaction({
              user,
              wsId,
              readings: payloadReadings,
              createDebtOrders: true,
              isDemoMode,
            });

      const saved = Array.isArray(res?.savedReadings) ? res.savedReadings : [];
      if (saved.length > 0) {
        setLocalReadings((prev) => {
          const map = new Map(prev.map((x) => [x.id, x]));
          saved.forEach((s) => map.set(s.id, s));
          return Array.from(map.values());
        });
        setLocalRooms((prev) =>
          prev.map((rm) => {
            const match = saved.find((s) => s.roomId === rm.id);
            return match
              ? {
                  ...rm,
                  lastElectricReading: match.electricEnd,
                  lastWaterReading: match.waterEnd,
                }
              : rm;
          })
        );
        setVietQrBills(saved);
        setVietQrModalOpen(true);
      }
      onToast?.(`Đã chốt chỉ số & xuất ${saved.length} hóa đơn VietQR kỳ ${monthKey}`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể chốt chỉ số điện nước hàng loạt.'), 'error');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleMarkReadingPaid = async (reading) => {
    if (!reading) return;
    try {
      const updated = { ...reading, paymentStatus: 'paid', paidAtStr: formatIsoToDmy(getTodayKey()) };
      if (typeof onCollectUtilityPayment === 'function') {
        await onCollectUtilityPayment(updated);
      } else {
        await saveWorkspaceSubdoc(wsId, 'utility_readings', updated, { isDemoMode, isUpdate: true });
        const txn = {
          id: generateRecordId('TXN'),
          isDemo: false,
          active: true,
          type: 'in',
          source: 'utility_billing',
          includeInPnl: true,
          category: 'Thu tiền phòng & Điện nước',
          refUtilityId: reading.id,
          refOrderId: reading.orderId || '',
          title: `Thu tiền ${reading.roomName || ''} (${reading.monthKey || monthKey})`,
          partner: reading.tenantName || reading.roomName || 'Khách thuê',
          phone: reading.tenantPhone || '',
          paymentMethod: 'vietqr',
          amount: Math.max(0, Number(reading.totalAmount) || 0),
          date: getTodayKey(),
          dateStr: formatIsoToDmy(getTodayKey()),
        };
        if (typeof onSaveSubdoc === 'function') {
          await onSaveSubdoc('cashbook', txn, { isUpdate: false });
        } else {
          await saveWorkspaceSubdoc(wsId, 'cashbook', txn, { isDemoMode });
        }
      }
      setLocalReadings((prev) => prev.map((r) => (r.id === reading.id ? updated : r)));
      setVietQrBills((prev) => prev.map((r) => (r.id === reading.id ? updated : r)));
      onToast?.(`Đã xác nhận thu CK ${reading.roomName} (${formatVnd(reading.totalAmount)})`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể gạch nợ hóa đơn.'), 'error');
    }
  };

  const handleDeleteRoom = async (room) => {
    if (!room?.id) return;
    try {
      if (typeof onDeleteSubdoc === 'function') {
        await onDeleteSubdoc('room_units', room.id);
      } else {
        await deleteWorkspaceSubdoc(wsId, 'room_units', room.id, { isDemoMode });
      }
      setLocalRooms((prev) => prev.filter((r) => r.id !== room.id));
      onToast?.(`Đã xóa ${room.name}`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể xóa phòng.'), 'error');
    }
  };

  const buildRoomVietQr = (bill) => {
    const bankBin = workspace?.bankBin || shopBrand?.bankBin || '970422';
    const accountNo = workspace?.accountNo || shopBrand?.accountNo || '';
    const accountName = workspace?.accountName || shopBrand?.accountName || workspace?.shopName || '';
    const addInfo = `${bill.roomName || bill.id} ${bill.monthKey || monthKey}`;
    const imgUrl = accountNo
      ? buildVietQrUrl({ bankBin, accountNo, accountName, amount: bill.totalAmount, addInfo })
      : '';
    const fallbackQr = buildQrSvgDataUrl(
      `VIETQR|${bankBin}|${accountNo || 'DEMO'}|${bill.totalAmount}|${addInfo}`,
      { size: 120 }
    );
    return { imgUrl, fallbackQr, addInfo };
  };

  const copyBillZalo = async (bill) => {
    const lines = [
      `THÔNG BÁO TIỀN PHÒNG & ĐIỆN NƯỚC — ${bill.roomName || ''} (${bill.monthKey || monthKey})`,
      bill.tenantName ? `Khách thuê: ${bill.tenantName}` : '',
      `• Tiền phòng: ${formatVnd(bill.roomFee || 0)}`,
      `• Điện: ${bill.electricStart} - ${bill.electricEnd} (${bill.electricUsage || 0} kWh): ${formatVnd(bill.electricAmount || 0)}`,
      `• Nước: ${bill.waterStart} - ${bill.waterEnd} (${bill.waterUsage || 0} m³): ${formatVnd(bill.waterAmount || 0)}`,
      bill.serviceFee ? `• Dịch vụ / Wifi / Rác: ${formatVnd(bill.serviceFee)}` : '',
      `TỔNG CỘNG: ${formatVnd(bill.totalAmount || 0)}`,
    ].filter(Boolean);
    try {
      await navigator.clipboard?.writeText(lines.join('\n'));
      onToast?.(`Đã copy tin nhắn báo tiền ${bill.roomName}`, 'success');
    } catch {
      onToast?.('Không thể copy tự động trên trình duyệt này.', 'error');
    }
  };

  const roomMinibarTotal = useMemo(
    () =>
      (roomForm.minibarItems || []).reduce(
        (s, m) => s + (Number(m.qty) || 1) * (Number(m.price) || 0),
        0
      ),
    [roomForm.minibarItems]
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Sticky 1-Row Toolbar */}
      <div className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm phòng, khách thuê, SĐT..."
              className="w-56 h-9 pl-8 pr-7 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Xóa tìm kiếm"
              >
                ×
              </button>
            )}
          </div>

          <FilterDropdown
            label="Phân hệ"
            options={VIEW_MODE_OPTIONS}
            value={viewMode}
            onChange={setViewMode}
            widthClass="w-52 min-w-[200px]"
          />

          {viewMode === 'rooms' ? (
            <>
              <FilterDropdown
                label="Tầng / Khu"
                options={floorOptions}
                value={floorFilter}
                onChange={setFloorFilter}
              />
              <FilterDropdown
                label="Trạng thái"
                options={ROOM_STATUS_OPTIONS}
                value={statusFilter}
                onChange={setStatusFilter}
              />
            </>
          ) : (
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value || getMonthKey())}
              className="h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs font-medium text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          )}
        </div>

        <div className="flex items-center gap-2">
          {typeof onOpenTour === 'function' && (
            <button
              type="button"
              onClick={onOpenTour}
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center text-slate-600"
              title="Hướng dẫn nhanh"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          {viewMode === 'meters' && activeReadings.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setVietQrBills(activeReadings.filter((r) => r.monthKey === monthKey));
                setVietQrModalOpen(true);
              }}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
            >
              <QrCode className="w-3.5 h-3.5" />
              Xem Bill VietQR ({activeReadings.filter((r) => r.monthKey === monthKey).length})
            </button>
          )}
          {viewMode === 'rooms' ? (
            <button
              type="button"
              onClick={() => openRoomDrawer(null)}
              className="h-9 px-3.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm Phòng / Ki-ốt / Pallet
            </button>
          ) : (
            <button
              type="button"
              disabled={savingBatch}
              onClick={() =>
                setConfirmState({
                  tone: 'primary',
                  title: 'Chốt Điện – Nước & Xuất Bill hàng loạt',
                  description: `Hệ thống sẽ lưu ${selectedMeterRows.length} phiếu chốt chỉ số kỳ ${monthKey}, cập nhật công tơ phòng và sinh phiếu thu công nợ kèm VietQR.`,
                  confirmLabel: 'Lưu & Xuất Bill',
                  onConfirm: handleRunBatchUtilitySave,
                })
              }
              className="h-9 px-3.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" />
              {savingBatch ? 'Đang xử lý...' : `Chốt & Xuất Bill (${selectedMeterRows.length})`}
            </button>
          )}
        </div>
      </div>

      {/* Flat Divider KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-900">Đang thuê / Tổng đơn vị</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
            {kpis.occupiedCount} / {kpis.totalRooms}
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-900">Trống & Chờ dọn</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
            {kpis.vacantCount} trống • {kpis.cleaningCount} chờ dọn
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-900">HĐ sắp hết hạn (&lt; 30 ngày)</div>
          <div className="text-sm font-bold text-amber-700 tabular-nums mt-0.5">
            {kpis.expiringCount} hợp đồng
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-900">Điện – Nước chưa thu</div>
          <div className="text-sm font-bold text-rose-600 tabular-nums mt-0.5">
            {formatVnd(kpis.unpaidSum)}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-auto fdl-thin-scroll bg-white">
        {viewMode === 'rooms' ? (
          <div className="p-5 space-y-6">
            {roomsByFloor.length === 0 ? (
              <div className="py-12 text-center text-xs font-light text-slate-900">
                Chưa có phòng / ki-ốt / kệ pallet nào khớp bộ lọc.
              </div>
            ) : (
              roomsByFloor.map(([floorName, rooms]) => (
                <div key={floorName} className="space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <Building2 className="w-3.5 h-3.5 text-slate-500" />
                      <span>{floorName}</span>
                      <span className="text-[11px] font-light text-slate-900">({rooms.length})</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {rooms.map((room) => {
                      const st = ROOM_STATUS_META[room.status] || ROOM_STATUS_META.vacant;
                      const daysToExpiry = getDaysUntilIso(room.contractEndDate);
                      const isExpiringSoon = daysToExpiry !== null && daysToExpiry >= 0 && daysToExpiry <= 30;
                      const isExpired = daysToExpiry !== null && daysToExpiry < 0;
                      const hkLabel =
                        HOUSEKEEPING_OPTIONS.find((h) => h.value === (room.housekeepingStatus || 'clean'))?.label ||
                        'Đã sạch';
                      const minibarSum = (room.minibarItems || []).reduce(
                        (s, m) => s + (Number(m.qty) || 1) * (Number(m.price) || 0),
                        0
                      );
                      const activeRate =
                        room.rateMode === 'hourly'
                          ? `${formatVnd(room.hourlyRate || 0)}/giờ`
                          : room.rateMode === 'nightly'
                          ? `${formatVnd(room.nightlyRate || 0)}/đêm`
                          : room.rateMode === 'pallet_daily'
                          ? `${formatVnd(room.palletDailyRate || 0)}/ngày`
                          : `${formatVnd(room.monthlyRate || 0)}/tháng`;

                      return (
                        <div
                          key={room.id}
                          onClick={() => openRoomDrawer(room)}
                          className="cursor-pointer rounded-lg border border-slate-200 hover:border-[var(--fdl-primary)] bg-white p-3.5 transition space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-semibold text-slate-700">
                                  {room.code || room.id}
                                </span>
                                <span className="text-xs font-semibold text-slate-900 truncate">
                                  {room.name}
                                </span>
                              </div>
                              <div className="text-[11px] font-light text-slate-900 mt-0.5 tabular-nums">
                                {activeRate}
                              </div>
                            </div>
                            <div className="inline-flex items-center gap-1.5 shrink-0">
                              <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                              <span className={`text-[11px] font-semibold ${st.text}`}>{st.label}</span>
                            </div>
                          </div>

                          {room.tenantName ? (
                            <div className="text-xs text-slate-900 truncate">
                              Khách: <span className="font-medium">{room.tenantName}</span>
                              {room.tenantPhone ? ` • ${room.tenantPhone}` : ''}
                            </div>
                          ) : (
                            <div className="text-[11px] font-light text-slate-900">Chưa có khách thuê</div>
                          )}

                          {(isExpiringSoon || isExpired) && (
                            <div
                              className={`border-l-2 pl-2 py-0.5 text-[11px] font-medium ${
                                isExpired
                                  ? 'border-rose-600 text-rose-600'
                                  : 'border-amber-500 text-amber-700'
                              }`}
                            >
                              {isExpired
                                ? `Quá hạn HĐ ${Math.abs(daysToExpiry)} ngày`
                                : `HĐ còn ${daysToExpiry} ngày`}
                            </div>
                          )}

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleHousekeeping(room);
                              }}
                              className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1"
                            >
                              <Sparkles className="w-3 h-3 text-slate-500" />
                              {hkLabel}
                            </button>
                            <div className="text-slate-900 tabular-nums font-medium">
                              {minibarSum > 0
                                ? `Minibar: ${formatVnd(minibarSum)}`
                                : `Điện ${room.lastElectricReading || 0} • Nước ${room.lastWaterReading || 0}`}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table: 1-Screen Electric & Water Meter Reading */}
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 w-9">
                      Chọn
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Phòng / Khách
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Điện cũ
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Điện mới
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Nước cũ
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Nước mới
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Phòng & DV
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Ảnh đồng hồ
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 text-right">
                      Tổng Bill & Trạng thái
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {meterComputedRows.map((row) => (
                    <tr
                      key={row.roomId}
                      className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                    >
                      <td className="px-3.5 py-2.5">
                        <input
                          type="checkbox"
                          checked={Boolean(row.selected)}
                          onChange={(e) => handleMeterChange(row.roomId, 'selected', e.target.checked)}
                          className="w-4 h-4 accent-[var(--fdl-primary)]"
                        />
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="text-xs font-semibold text-slate-900">{row.roomName}</div>
                        <div className="text-[11px] font-light text-slate-900">
                          {row.tenantName || 'Chưa gắn khách'}
                          {row.tenantPhone ? ` • ${row.tenantPhone}` : ''}
                        </div>
                        {!row.computed.valid && (
                          <div className="text-[11px] font-medium text-rose-600 mt-0.5">
                            {row.computed.error}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 w-24">
                        <input
                          type="number"
                          value={row.electricStart}
                          onChange={(e) => handleMeterChange(row.roomId, 'electricStart', e.target.value)}
                          className="w-20 h-8 px-2 rounded border border-slate-200 text-xs tabular-nums text-slate-900"
                        />
                      </td>
                      <td className="px-3.5 py-2.5 w-28">
                        <input
                          type="number"
                          value={row.electricEnd}
                          onChange={(e) => handleMeterChange(row.roomId, 'electricEnd', e.target.value)}
                          className={`w-20 h-8 px-2 rounded border text-xs tabular-nums text-slate-900 ${
                            Number(row.electricEnd) < Number(row.electricStart)
                              ? 'border-rose-500'
                              : 'border-slate-200'
                          }`}
                        />
                        <div className="text-[11px] font-light text-slate-900 tabular-nums mt-0.5">
                          {row.computed.electricUsage} kWh
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 w-24">
                        <input
                          type="number"
                          value={row.waterStart}
                          onChange={(e) => handleMeterChange(row.roomId, 'waterStart', e.target.value)}
                          className="w-20 h-8 px-2 rounded border border-slate-200 text-xs tabular-nums text-slate-900"
                        />
                      </td>
                      <td className="px-3.5 py-2.5 w-28">
                        <input
                          type="number"
                          value={row.waterEnd}
                          onChange={(e) => handleMeterChange(row.roomId, 'waterEnd', e.target.value)}
                          className={`w-20 h-8 px-2 rounded border text-xs tabular-nums text-slate-900 ${
                            Number(row.waterEnd) < Number(row.waterStart)
                              ? 'border-rose-500'
                              : 'border-slate-200'
                          }`}
                        />
                        <div className="text-[11px] font-light text-slate-900 tabular-nums mt-0.5">
                          {row.computed.waterUsage} m³
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 w-36">
                        <input
                          type="number"
                          step="50000"
                          value={row.roomFee}
                          onChange={(e) => handleMeterChange(row.roomId, 'roomFee', e.target.value)}
                          className="w-28 h-8 px-2 rounded border border-slate-200 text-xs tabular-nums text-slate-900"
                        />
                        <div className="text-[11px] font-light text-slate-900 tabular-nums mt-0.5">
                          +DV {formatVnd(row.serviceFee)}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs text-slate-700 hover:text-slate-900">
                          <Camera className="w-3.5 h-3.5 text-slate-500" />
                          <span>{row.meterPhotoUrl ? 'Đã chụp' : 'Úp ảnh'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleCompressImage(e.target.files?.[0], (url) =>
                                handleMeterChange(row.roomId, 'meterPhotoUrl', url)
                              )
                            }
                          />
                        </label>
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <div className="text-xs font-bold text-slate-900 tabular-nums">
                          {formatVnd(row.grandTotal)}
                        </div>
                        {row.existingId && row.paymentStatus !== 'paid' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                tone: 'primary',
                                title: 'Xác nhận Đã thu chuyển khoản',
                                description: `Gạch nợ ${row.roomName} (${formatVnd(row.grandTotal)}) và ghi phiếu thu vào sổ quỹ.`,
                                confirmLabel: 'Đã thu CK',
                                onConfirm: () =>
                                  handleMarkReadingPaid({
                                    id: row.existingId,
                                    roomId: row.roomId,
                                    roomName: row.roomName,
                                    tenantName: row.tenantName,
                                    tenantPhone: row.tenantPhone,
                                    monthKey,
                                    orderId: row.orderId,
                                    totalAmount: row.grandTotal,
                                  }),
                              })
                            }
                            className="mt-1 px-2 py-0.5 rounded border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] text-[11px] font-semibold hover:bg-[var(--fdl-primary-soft)]"
                          >
                            Đã thu CK
                          </button>
                        )}
                        {row.paymentStatus === 'paid' && (
                          <div className="text-[11px] font-semibold text-emerald-700 // semantic-status mt-0.5">
                            Đã thu
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Meter List */}
            <MobileListView
              isEmpty={meterComputedRows.length === 0}
              emptyText="Chưa có phòng nào để chốt điện nước."
            >
              {meterComputedRows.map((row) => (
                <MobileListRow
                  key={row.roomId}
                  title={row.roomName}
                  rightTop={formatVnd(row.grandTotal)}
                  subtitle={`Điện: ${row.electricStart} - ${row.electricEnd} (${row.computed.electricUsage} kWh) • Nước: ${row.waterStart} - ${row.waterEnd} (${row.computed.waterUsage} m³)`}
                  rightBottom={row.paymentStatus === 'paid' ? 'Đã thu' : 'Chưa thu'}
                  footer={
                    <div className="w-full grid grid-cols-2 gap-2 pt-1">
                      <input
                        type="number"
                        value={row.electricEnd}
                        onChange={(e) => handleMeterChange(row.roomId, 'electricEnd', e.target.value)}
                        aria-label="Chỉ số điện mới"
                        className="h-9 px-2.5 rounded border border-slate-200 text-base lg:text-xs tabular-nums"
                      />
                      <input
                        type="number"
                        value={row.waterEnd}
                        onChange={(e) => handleMeterChange(row.roomId, 'waterEnd', e.target.value)}
                        aria-label="Chỉ số nước mới"
                        className="h-9 px-2.5 rounded border border-slate-200 text-base lg:text-xs tabular-nums"
                      />
                    </div>
                  }
                />
              ))}
            </MobileListView>
          </>
        )}
      </div>

      {/* Room Detail & Assets & Minibar SideDrawer */}
      <SideDrawer
        open={roomDrawerOpen}
        onClose={() => setRoomDrawerOpen(false)}
        title={editingRoom ? `${editingRoom.name} (${editingRoom.code || editingRoom.id})` : 'Thêm Phòng / Ki-ốt / Pallet'}
        subtitle="Cấu hình giá linh hoạt giờ/đêm/tháng/pallet, tạm trú CCCD, minibar và tài sản cố định."
        widthClass="max-w-2xl"
        onSubmit={handleSaveRoom}
        footer={
          <>
            {editingRoom?.id && roleMode === 'owner' && (
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    tone: 'danger',
                    title: 'Xóa phòng / ki-ốt',
                    description: `Bạn có chắc muốn xóa ${editingRoom.name}?`,
                    confirmLabel: 'Xóa',
                    onConfirm: () => {
                      handleDeleteRoom(editingRoom);
                      setRoomDrawerOpen(false);
                    },
                  })
                }
                className="h-9 px-3 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium mr-auto"
              >
                Xóa
              </button>
            )}
            {editingRoom?.status === 'occupied' && (
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    tone: 'primary',
                    title: 'Tất toán trả phòng & Hoàn cọc',
                    description: `Trả phòng ${editingRoom.name}: Cọc đang giữ ${formatVnd(editingRoom.depositHeld || 0)}, trừ minibar ${formatVnd(roomMinibarTotal)}. Hoàn trả ${formatVnd(Math.max(0, (Number(editingRoom.depositHeld) || 0) - roomMinibarTotal))}.`,
                    confirmLabel: 'Xác nhận trả phòng',
                    onConfirm: () => handleSettleRoomCheckout(editingRoom),
                  })
                }
                className="h-9 px-3 rounded-lg border border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-semibold"
              >
                Tất toán trả phòng
              </button>
            )}
            <button
              type="button"
              onClick={() => setRoomDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={savingRoom}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold disabled:opacity-50"
            >
              {savingRoom ? 'Đang lưu...' : 'Lưu thông tin'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Mã phòng / Ô kệ</label>
            <input
              type="text"
              value={roomForm.code}
              onChange={(e) => setRoomForm((p) => ({ ...p, code: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tên hiển thị</label>
            <input
              type="text"
              value={roomForm.name}
              onChange={(e) => setRoomForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tầng / Khu vực</label>
            <input
              type="text"
              value={roomForm.floor}
              onChange={(e) => setRoomForm((p) => ({ ...p, floor: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Trạng thái phòng</label>
            <SaasSelect
              size="md"
              value={roomForm.status}
              onChange={(v) => setRoomForm((p) => ({ ...p, status: v }))}
              options={ROOM_STATUS_OPTIONS.filter((o) => o.value !== 'ALL')}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Buồng phòng (Housekeeping)</label>
            <SaasSelect
              size="md"
              value={roomForm.housekeepingStatus}
              onChange={(v) => setRoomForm((p) => ({ ...p, housekeepingStatus: v }))}
              options={HOUSEKEEPING_OPTIONS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Chế độ tính giá</label>
            <SaasSelect
              size="md"
              value={roomForm.rateMode}
              onChange={(v) => setRoomForm((p) => ({ ...p, rateMode: v }))}
              options={RATE_MODE_OPTIONS}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Giá giờ</label>
            <input
              type="number"
              value={roomForm.hourlyRate}
              onChange={(e) => setRoomForm((p) => ({ ...p, hourlyRate: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Giá đêm</label>
            <input
              type="number"
              value={roomForm.nightlyRate}
              onChange={(e) => setRoomForm((p) => ({ ...p, nightlyRate: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Giá tháng</label>
            <input
              type="number"
              value={roomForm.monthlyRate}
              onChange={(e) => setRoomForm((p) => ({ ...p, monthlyRate: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Pallet / ngày</label>
            <input
              type="number"
              value={roomForm.palletDailyRate}
              onChange={(e) => setRoomForm((p) => ({ ...p, palletDailyRate: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-3">
          <h4 className="text-xs font-semibold text-slate-900">Khách thuê, Hợp đồng & Tạm trú CCCD</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tên khách thuê</label>
              <input
                type="text"
                value={roomForm.tenantName}
                onChange={(e) => setRoomForm((p) => ({ ...p, tenantName: e.target.value }))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">SĐT khách</label>
              <input
                type="text"
                value={roomForm.tenantPhone}
                onChange={(e) => setRoomForm((p) => ({ ...p, tenantPhone: e.target.value }))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tiền cọc giữ chân</label>
              <input
                type="number"
                value={roomForm.depositHeld}
                onChange={(e) => setRoomForm((p) => ({ ...p, depositHeld: e.target.value }))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số CCCD / Tạm trú</label>
              <input
                type="text"
                value={roomForm.cccdNumber}
                onChange={(e) => setRoomForm((p) => ({ ...p, cccdNumber: e.target.value }))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ngày hết hạn HĐ</label>
              <input
                type="text"
                value={roomForm.contractEndDate}
                onChange={(e) => setRoomForm((p) => ({ ...p, contractEndDate: e.target.value }))}
                placeholder="YYYY-MM-DD"
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
            <div className="flex items-end gap-2">
              <label className="h-9 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs inline-flex items-center gap-1 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                {roomForm.cccdFrontUrl ? 'Mặt trước OK' : 'CCCD trước'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleCompressImage(e.target.files?.[0], (url) =>
                      setRoomForm((p) => ({ ...p, cccdFrontUrl: url }))
                    )
                  }
                />
              </label>
              <label className="h-9 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs inline-flex items-center gap-1 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                {roomForm.cccdBackUrl ? 'Mặt sau OK' : 'CCCD sau'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleCompressImage(e.target.files?.[0], (url) =>
                      setRoomForm((p) => ({ ...p, cccdBackUrl: url }))
                    )
                  }
                />
              </label>
            </div>
          </div>
        </div>

        {/* Minibar / Dịch vụ phát sinh */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900">Minibar & Dịch vụ phát sinh tại phòng</h4>
            <span className="text-xs font-semibold tabular-nums text-slate-900">
              {formatVnd(roomMinibarTotal)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={minibarDraftName}
              onChange={(e) => setMinibarDraftName(e.target.value)}
              placeholder="Nước suối, mì gói, giặt ủi, pick-pack..."
              className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
            <input
              type="number"
              value={minibarDraftPrice}
              onChange={(e) => setMinibarDraftPrice(e.target.value)}
              placeholder="Đơn giá"
              className="w-28 h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
            <button
              type="button"
              onClick={() => {
                if (!minibarDraftName.trim()) return;
                setRoomForm((p) => ({
                  ...p,
                  minibarItems: [
                    ...(p.minibarItems || []),
                    {
                      id: generateRecordId('MNB'),
                      name: minibarDraftName.trim(),
                      qty: 1,
                      price: Math.max(0, Number(minibarDraftPrice) || 15000),
                    },
                  ],
                }));
                setMinibarDraftName('');
                setMinibarDraftPrice('');
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium"
            >
              Thêm
            </button>
          </div>
          {(roomForm.minibarItems || []).length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
              {roomForm.minibarItems.map((m) => (
                <div key={m.id} className="px-3 py-1.5 flex items-center justify-between text-xs">
                  <span className="text-slate-900">
                    {m.name} × {m.qty}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-medium">{formatVnd((m.qty || 1) * (m.price || 0))}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setRoomForm((p) => ({
                          ...p,
                          minibarItems: p.minibarItems.filter((x) => x.id !== m.id),
                        }))
                      }
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Fixed Assets Checklist */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <h4 className="text-xs font-semibold text-slate-900">Tài sản cố định trong phòng</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {(roomForm.fixedAssets || []).map((ast, idx) => (
              <label
                key={`${ast.name}_${idx}`}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-slate-200 text-xs cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(ast.ok)}
                  onChange={(e) =>
                    setRoomForm((p) => ({
                      ...p,
                      fixedAssets: p.fixedAssets.map((x, i) => (i === idx ? { ...x, ok: e.target.checked } : x)),
                    }))
                  }
                  className="w-4 h-4 accent-[var(--fdl-primary)]"
                />
                <span className="text-slate-900 truncate">{ast.name}</span>
              </label>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={assetDraftName}
              onChange={(e) => setAssetDraftName(e.target.value)}
              placeholder="Thêm tài sản (VD: Bàn làm việc, Khóa từ)..."
              className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!assetDraftName.trim()) return;
                setRoomForm((p) => ({
                  ...p,
                  fixedAssets: [...(p.fixedAssets || []), { name: assetDraftName.trim(), ok: true, note: '' }],
                }));
                setAssetDraftName('');
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium"
            >
              Thêm TS
            </button>
          </div>
        </div>
      </SideDrawer>

      {/* Bulk VietQR Bills Modal */}
      {vietQrModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setVietQrModalOpen(false)}
        >
          <div
            className="w-full max-w-5xl max-h-[88vh] bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Phiếu báo tiền Phòng & Điện – Nước VietQR ({monthKey})
                </h3>
                <p className="text-[11px] font-light text-slate-900">
                  Copy gửi Zalo từng phòng hoặc in hàng loạt; bấm Đã thu CK để tự gạch nợ vào sổ quỹ.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => typeof window !== 'undefined' && window.print?.()}
                  className="h-8 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  In phiếu
                </button>
                <button
                  type="button"
                  onClick={() => setVietQrModalOpen(false)}
                  className="h-8 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium"
                >
                  Đóng
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto fdl-thin-scroll grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {vietQrBills.map((bill) => {
                const { imgUrl, fallbackQr } = buildRoomVietQr(bill);
                return (
                  <div
                    key={bill.id}
                    className="rounded-lg border border-slate-200 p-3.5 bg-white flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{bill.roomName}</span>
                        <span className="font-mono text-[11px] text-slate-600">{bill.id}</span>
                      </div>
                      <div className="text-[11px] font-light text-slate-900">
                        Khách: {bill.tenantName || '—'} {bill.tenantPhone ? `• ${bill.tenantPhone}` : ''}
                      </div>
                      <div className="text-[11px] text-slate-700 space-y-0.5 pt-1 border-t border-slate-100 tabular-nums">
                        <div className="flex justify-between">
                          <span>Tiền phòng + DV:</span>
                          <span>{formatVnd((bill.roomFee || 0) + (bill.serviceFee || 0))}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>
                            Điện ({bill.electricStart}-{bill.electricEnd} = {bill.electricUsage} kWh):
                          </span>
                          <span>{formatVnd(bill.electricAmount || 0)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>
                            Nước ({bill.waterStart}-{bill.waterEnd} = {bill.waterUsage} m³):
                          </span>
                          <span>{formatVnd(bill.waterAmount || 0)}</span>
                        </div>
                        <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-100">
                          <span>Tổng cộng:</span>
                          <span>{formatVnd(bill.totalAmount || 0)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-center py-2 border-t border-b border-slate-100">
                      <img
                        src={imgUrl || fallbackQr}
                        alt={`VietQR ${bill.roomName}`}
                        onError={(e) => {
                          if (e.currentTarget.src !== fallbackQr) e.currentTarget.src = fallbackQr;
                        }}
                        className="w-28 h-28 object-contain"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => copyBillZalo(bill)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        Copy Zalo
                      </button>
                      {bill.paymentStatus === 'paid' ? (
                        <span className="text-xs font-semibold text-emerald-700 // semantic-status inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đã thu CK
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              tone: 'primary',
                              title: 'Xác nhận Đã thu chuyển khoản',
                              description: `Xác nhận đã nhận ${formatVnd(bill.totalAmount)} từ ${bill.roomName} và ghi vào sổ quỹ?`,
                              confirmLabel: 'Xác nhận đã thu',
                              onConfirm: () => handleMarkReadingPaid(bill),
                            })
                          }
                          className="h-8 px-2.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
                        >
                          Đã thu CK
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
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

export default UtilityBillingPage;
