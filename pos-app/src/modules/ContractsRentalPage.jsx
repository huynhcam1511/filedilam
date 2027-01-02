import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Layers,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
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
  MAX_CONTRACT_PAYLOAD_BYTES,
  checkRentalDateConflict,
  compressSampleImageToDataUrl,
  deleteWorkspaceSubdoc,
  estimateOrderPayloadBytes,
  generateRecordId,
  saveContractTransaction,
  saveRentalHandoverTransaction,
  saveWorkspaceSubdoc,
  validateContractPayloadSize,
} from '../services/posStore';
import { getTodayKey } from '../services/quota';
import { isSoftDeletedRecord } from '../services/setupProgress';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

function formatIsoToDmy(iso) {
  const s = String(iso || '').trim();
  if (!s) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}

function addDaysIso(baseIso, deltaDays) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(baseIso || getTodayKey()));
  const dt = m
    ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays))
    : new Date();
  return dt.toISOString().slice(0, 10);
}

function getReturnDeadlineState(returnIso) {
  const s = String(returnIso || '').trim();
  if (!s) return null;
  const today = getTodayKey();
  if (s < today) return 'overdue';
  if (s === today) return 'today';
  return 'ok';
}

const MODE_OPTIONS = [
  { value: 'contracts', label: 'Hợp đồng (CONT)' },
  { value: 'schedule', label: 'Ma trận Lịch đồ & Giao thu hồi (RNT)' },
  { value: 'post_production', label: 'Pipeline Hậu kỳ / In ấn (PST)' },
];

const CONTRACT_TYPE_OPTIONS = [
  { value: 'SERVICE', label: 'Dịch vụ / Cho thuê (SERVICE)' },
  { value: 'SALES', label: 'Bán hàng / Thi công trọn gói (SALES)' },
];

const CONTRACT_FILTER_TYPES = [
  { value: 'ALL', label: 'Tất cả loại HĐ' },
  { value: 'SERVICE', label: 'Dịch vụ / Cho thuê' },
  { value: 'SALES', label: 'Bán hàng / Thi công' },
];

const PAYMENT_METHOD_OPTIONS = [
  { value: 'cash', label: 'Tiền mặt' },
  { value: 'vietqr', label: 'Chuyển khoản / VietQR' },
  { value: 'card', label: 'Quẹt thẻ' },
];

const MILESTONE_STATUS_OPTIONS = [
  { value: 'pending', label: 'Chưa thu' },
  { value: 'paid', label: 'Đã thu' },
];

const DEPOSIT_STATUS_OPTIONS = [
  { value: 'held', label: 'Đã nhận' },
  { value: 'returned', label: 'Đã trả cọc' },
];

const ID_DOC_OPTIONS = [
  { value: 'CCCD', label: 'CCCD' },
  { value: 'Bằng lái', label: 'Bằng lái' },
  { value: 'Hộ chiếu', label: 'Hộ chiếu' },
];

const RENTAL_RATE_PLAN_OPTIONS = [
  { value: '4h', label: 'Thuê 4 giờ (50% giá ngày)' },
  { value: '1d', label: 'Theo ngày (100% / ngày)' },
  { value: '3d_discount', label: 'Từ ngày thứ 3 giảm 20%' },
  { value: 'month', label: 'Thuê theo tháng (22x ngày)' },
];

const PST_STAGES = [
  { id: 'waiting_select', label: 'Chờ chọn ảnh / Nhận file' },
  { id: 'retouching', label: 'Retouch / Thiết kế Maket' },
  { id: 'client_review', label: 'Chờ duyệt' },
  { id: 'printing', label: 'Đang in / Gia công' },
  { id: 'in_studio', label: 'Đã về Studio / Kho' },
  { id: 'delivered', label: 'Đã giao khách' },
];

export function computeProgressiveRentalFee(dailyRate = 0, days = 1, plan = '1d') {
  const rate = Math.max(0, Number(dailyRate) || 0);
  const d = Math.max(1, Math.round(Number(days) || 1));
  if (plan === '4h') return Math.round(rate * 0.5);
  if (plan === 'month') return Math.round(rate * 22);
  if (plan === '3d_discount' && d >= 3) {
    return Math.round(rate * 2 + (d - 2) * rate * 0.8);
  }
  return Math.round(rate * d);
}

function emptyContractForm(staffList = []) {
  const today = getTodayKey();
  return {
    contractType: 'SERVICE',
    paperNo: '',
    signedDate: today,
    customerId: '',
    customerPhone: '',
    customerName: '',
    salesName: staffList[0]?.name || '',
    drawingAttachmentNote: '',
    events: [
      {
        id: 'EVT-1',
        name: 'Sự kiện chính',
        eventDate: addDaysIso(today, 7),
        pickupDate: addDaysIso(today, 5),
        returnDate: addDaysIso(today, 9),
        location: '',
      },
    ],
    albumSpec: {
      size: '',
      pages: '',
      material: '',
      shootDate: '',
      deliveryDate: '',
      shootLocation: '',
    },
    giftNote: '',
    generalNote: '',
    items: [
      {
        id: 'LINE-1',
        eventId: 'EVT-1',
        groupName: 'Dịch vụ chính',
        productId: '',
        name: '',
        note: '',
        qty: 1,
        price: 0,
        total: 0,
      },
    ],
    paymentMilestones: [
      { id: 'MS-1', name: 'Đợt 1 - Đặt cọc', dueDate: today, paymentMethod: 'vietqr', status: 'pending', proofImage: '', amount: 0 },
      { id: 'MS-2', name: 'Đợt 2 - Bàn giao', dueDate: addDaysIso(today, 7), paymentMethod: 'cash', status: 'pending', proofImage: '', amount: 0 },
    ],
    cashDeposits: [
      { id: 'DEP-1', date: today, method: 'cash', status: 'held', proofImage: '', amount: 0 },
    ],
    idDeposits: [
      { id: 'IDP-1', date: today, docType: 'CCCD', status: 'held', note: '', photoUrl: '' },
    ],
  };
}

export function ContractsRentalPage({
  user = null,
  wsId = '',
  workspace = null,
  shopBrand = null,
  isDemoMode = false,
  roleMode = 'owner',
  mode = 'contracts',
  contracts = [],
  rentalHandovers = [],
  postProduction = [],
  products = [],
  partners = [],
  staffList = [],
  cashbook = [],
  onSaveContract,
  onSaveHandover,
  onSaveSubdoc,
  onDeleteSubdoc,
  onToast,
  onOpenTour,
}) {
  const [activeTab, setActiveTab] = useState(
    mode === 'rental_schedule' || mode === 'schedule'
      ? 'schedule'
      : mode === 'post_production'
      ? 'post_production'
      : 'contracts'
  );
  useEffect(() => {
    if (mode === 'rental_schedule' || mode === 'schedule') setActiveTab('schedule');
    else if (mode === 'post_production') setActiveTab('post_production');
    else if (mode === 'rental_contracts' || mode === 'contracts') setActiveTab('contracts');
  }, [mode]);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [matrixStartIso, setMatrixStartIso] = useState(() => getTodayKey());
  const [confirmState, setConfirmState] = useState(null);

  const [localContracts, setLocalContracts] = useState(contracts);
  const [localHandovers, setLocalHandovers] = useState(rentalHandovers);
  const [localPst, setLocalPst] = useState(postProduction);

  useEffect(() => setLocalContracts(contracts), [contracts]);
  useEffect(() => setLocalHandovers(rentalHandovers), [rentalHandovers]);
  useEffect(() => setLocalPst(postProduction), [postProduction]);

  const activeContracts = useMemo(
    () => (localContracts || []).filter((c) => c && !isSoftDeletedRecord(c)),
    [localContracts]
  );
  const activeHandovers = useMemo(
    () => (localHandovers || []).filter((h) => h && !isSoftDeletedRecord(h)),
    [localHandovers]
  );
  const activePst = useMemo(
    () => (localPst || []).filter((p) => p && !isSoftDeletedRecord(p)),
    [localPst]
  );
  const activeProducts = useMemo(
    () => (products || []).filter((p) => p && !isSoftDeletedRecord(p) && !p.isMaterial),
    [products]
  );
  const activeCustomers = useMemo(
    () => (partners || []).filter((p) => p && p.kind !== 'supplier' && !isSoftDeletedRecord(p)),
    [partners]
  );

  // Contract Drawer (CAMA 6-part 2-col)
  const [contDrawerOpen, setContDrawerOpen] = useState(false);
  const [editingContract, setEditingContract] = useState(null);
  const [contForm, setContForm] = useState(() => emptyContractForm(staffList));
  const [savingContract, setSavingContract] = useState(false);
  const [contError, setContError] = useState('');
  const [printContract, setPrintContract] = useState(null);

  // Rental Handover Drawer (RNT-)
  const [rntDrawerOpen, setRntDrawerOpen] = useState(false);
  const [editingRnt, setEditingRnt] = useState(null);
  const [rntForm, setRntForm] = useState({
    contractId: '',
    customerName: '',
    customerPhone: '',
    productId: '',
    productName: '',
    pickupDate: getTodayKey(),
    returnDate: addDaysIso(getTodayKey(), 2),
    ratePlan: '1d',
    dailyRate: 500000,
    rentalFee: 1000000,
    depositHeld: 500000,
    accessoriesChecklist: [
      { name: 'Lúp / Mấn / Tùng / Phụ kiện kèm', checkedOut: true, checkedIn: false },
      { name: '2 Pin + 1 Sạc + Thẻ nhớ / 2 Mũ BH', checkedOut: true, checkedIn: false },
    ],
    preConditionPhotoUrl: '',
    odoStart: 0,
    odoEnd: 0,
    kmLimitPerDay: 250,
    excessKmRate: 5000,
    damageFee: 0,
    lateFee: 0,
    trafficFineNote: '',
    trafficFineHoldUntil: '',
    ekipAdvanceAmount: 0,
    ekipAdvanceNote: '',
    depositSettled: false,
    status: 'rented',
    note: '',
  });
  const [savingRnt, setSavingRnt] = useState(false);
  const [rntError, setRntError] = useState('');

  // Post-Production Drawer (PST-)
  const [pstDrawerOpen, setPstDrawerOpen] = useState(false);
  const [editingPst, setEditingPst] = useState(null);
  const [pstForm, setPstForm] = useState({
    contractId: '',
    customerName: '',
    customerPhone: '',
    title: '',
    stage: 'waiting_select',
    assigneeName: '',
    workshopName: '',
    specText: '',
    dueDate: addDaysIso(getTodayKey(), 5),
    note: '',
  });
  const [savingPst, setSavingPst] = useState(false);

  const kpis = useMemo(() => {
    const totalValue = activeContracts.reduce((s, c) => s + (Number(c.totalAmount) || 0), 0);
    const paidSum = activeContracts.reduce((s, c) => s + (Number(c.paidAmount) || 0), 0);
    const debtSum = activeContracts.reduce((s, c) => s + (Number(c.debtAmount) || 0), 0);
    const overdueRentals = activeHandovers.filter(
      (h) => h.status !== 'returned' && h.status !== 'cancelled' && getReturnDeadlineState(h.returnDate) === 'overdue'
    ).length;
    return {
      count: activeContracts.length,
      totalValue,
      paidSum,
      debtSum,
      overdueRentals,
    };
  }, [activeContracts, activeHandovers]);

  const filteredContracts = useMemo(() => {
    const q = String(query || '').trim().toLowerCase();
    return activeContracts.filter((c) => {
      if (typeFilter !== 'ALL' && c.contractType !== typeFilter) return false;
      if (q) {
        const hay = `${c.id || ''} ${c.paperNo || ''} ${c.customerName || ''} ${c.customerPhone || ''} ${c.salesName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeContracts, typeFilter, query]);

  const contractExpenseById = useMemo(() => {
    const map = new Map();
    (cashbook || []).forEach((t) => {
      if (!t || t.type !== 'out' || !t.refContractId) return;
      map.set(t.refContractId, (map.get(t.refContractId) || 0) + (Number(t.amount) || 0));
    });
    return map;
  }, [cashbook]);

  // Open Contract Drawer
  const openContractDrawer = (cont = null) => {
    setContError('');
    if (cont) {
      setEditingContract(cont);
      setContForm({
        contractType: cont.contractType === 'SALES' ? 'SALES' : 'SERVICE',
        paperNo: cont.paperNo || '',
        signedDate: cont.signedDate || getTodayKey(),
        customerId: cont.customerId || '',
        customerPhone: cont.customerPhone || '',
        customerName: cont.customerName || '',
        salesName: cont.salesName || '',
        drawingAttachmentNote: cont.drawingAttachmentNote || '',
        events:
          Array.isArray(cont.events) && cont.events.length > 0
            ? cont.events.slice(0, 3)
            : emptyContractForm(staffList).events,
        albumSpec: {
          size: cont.albumSpec?.size || '',
          pages: cont.albumSpec?.pages || '',
          material: cont.albumSpec?.material || '',
          shootDate: cont.albumSpec?.shootDate || '',
          deliveryDate: cont.albumSpec?.deliveryDate || '',
          shootLocation: cont.albumSpec?.shootLocation || '',
        },
        giftNote: cont.giftNote || '',
        generalNote: cont.generalNote || '',
        items:
          Array.isArray(cont.items) && cont.items.length > 0
            ? cont.items.slice(0, 15)
            : emptyContractForm(staffList).items,
        paymentMilestones:
          Array.isArray(cont.paymentMilestones) && cont.paymentMilestones.length > 0
            ? cont.paymentMilestones.slice(0, 5)
            : emptyContractForm(staffList).paymentMilestones,
        cashDeposits:
          Array.isArray(cont.cashDeposits) && cont.cashDeposits.length > 0
            ? cont.cashDeposits.slice(0, 2)
            : emptyContractForm(staffList).cashDeposits,
        idDeposits:
          Array.isArray(cont.idDeposits) && cont.idDeposits.length > 0
            ? cont.idDeposits.slice(0, 2)
            : emptyContractForm(staffList).idDeposits,
      });
    } else {
      setEditingContract(null);
      setContForm(emptyContractForm(staffList));
    }
    setContDrawerOpen(true);
  };

  const handlePhoneAutoMatch = (phoneVal) => {
    const cleanDigits = String(phoneVal || '').replace(/\D/g, '');
    const matched =
      cleanDigits.length >= 6
        ? activeCustomers.find((c) => String(c.phone || '').replace(/\D/g, '') === cleanDigits)
        : null;
    setContForm((p) => ({
      ...p,
      customerPhone: phoneVal,
      ...(matched ? { customerId: matched.id, customerName: matched.name || p.customerName } : {}),
    }));
  };

  const contTotals = useMemo(() => {
    const totalAmount = (contForm.items || []).reduce(
      (s, it) => s + Math.max(0, (Number(it.qty) || 1) * (Number(it.price) || 0)),
      0
    );
    const paidAmount = (contForm.paymentMilestones || [])
      .filter((m) => m.status === 'paid')
      .reduce((s, m) => s + Math.max(0, Number(m.amount) || 0), 0);
    const debtAmount = Math.max(0, totalAmount - paidAmount);
    const cashDepTotal = (contForm.cashDeposits || [])
      .filter((d) => d.status === 'held')
      .reduce((s, d) => s + Math.max(0, Number(d.amount) || 0), 0);
    const payloadBytes = estimateOrderPayloadBytes(contForm);
    return { totalAmount, paidAmount, debtAmount, cashDepTotal, payloadBytes };
  }, [contForm]);

  const handleCompressImage = async (file, onDone) => {
    if (!file) return;
    try {
      const dataUrl = await compressSampleImageToDataUrl(file, MAX_CONTRACT_IMAGE_CHARS);
      onDone(dataUrl);
    } catch (err) {
      onToast?.(err?.message || 'Không thể nén ảnh.', 'error');
    }
  };

  const handleSaveContractForm = async (e) => {
    e?.preventDefault?.();
    setContError('');
    if (!String(contForm.customerPhone).trim() || !String(contForm.customerName).trim()) {
      setContError('Vui lòng nhập đầy đủ SĐT và Tên khách hàng.');
      return;
    }
    const validItems = (contForm.items || []).filter((it) => String(it.name || it.groupName).trim());
    if (validItems.length === 0) {
      setContError('Vui lòng nhập ít nhất 1 dòng dịch vụ / sản phẩm.');
      return;
    }
    setSavingContract(true);
    try {
      const normalizedItems = validItems.slice(0, 15).map((it) => {
        const qty = Math.max(1, Number(it.qty) || 1);
        const price = Math.max(0, Number(it.price) || 0);
        return {
          ...it,
          qty,
          price,
          total: Math.round(qty * price),
        };
      });
      const candidate = {
        ...(editingContract || {}),
        ...contForm,
        items: normalizedItems,
      };
      validateContractPayloadSize(candidate, MAX_CONTRACT_PAYLOAD_BYTES);

      const res =
        typeof onSaveContract === 'function'
          ? await onSaveContract({
              contract: candidate,
              existingHandovers: activeHandovers,
            })
          : await saveContractTransaction({
              user,
              wsId,
              contract: candidate,
              existingHandovers: activeHandovers,
              autoCreatePrepOrder: true,
              isDemoMode,
            });
      const saved = res?.contract || candidate;
      setLocalContracts((prev) => {
        const exists = prev.some((c) => c.id === saved.id);
        return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
      });
      onToast?.(
        `Đã lưu hợp đồng ${saved.id}${res?.prepOrder ? ` và tự động sinh đơn soạn đồ ${res.prepOrder.id}` : ''}`,
        'success'
      );
      setContDrawerOpen(false);
    } catch (err) {
      const msg =
        err?.message === 'CONTRACT_PAYLOAD_TOO_LARGE'
          ? 'Dung lượng hồ sơ hợp đồng vượt 700 KB. Vui lòng giảm bớt ảnh đính kèm.'
          : err?.message === 'RENTAL_DATE_CONFLICT'
          ? `Trùng lịch giữ đồ (${err.conflicts?.[0]?.contractId || err.conflicts?.[0]?.id || ''}) trong khoảng ngày đã chọn!`
          : translateAppError(err, 'Không thể lưu hợp đồng.');
      setContError(msg);
      onToast?.(msg, 'error');
    } finally {
      setSavingContract(false);
    }
  };

  // Matrix Dates (7 days)
  const matrixDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(matrixStartIso, i)),
    [matrixStartIso]
  );

  const matrixItems = useMemo(() => {
    const byId = new Map();
    activeProducts.forEach((p) => {
      byId.set(p.id, { id: p.id, name: p.displayName || p.name, price: Number(p.price) || 500000 });
    });
    activeHandovers.forEach((h) => {
      if (h.productId && !byId.has(h.productId)) {
        byId.set(h.productId, { id: h.productId, name: h.productName || h.productId, price: 500000 });
      }
    });
    return Array.from(byId.values()).slice(0, 25);
  }, [activeProducts, activeHandovers]);

  const openRntDrawer = (handover = null, prefill = {}) => {
    setRntError('');
    if (handover) {
      setEditingRnt(handover);
      setRntForm({
        contractId: handover.contractId || '',
        customerName: handover.customerName || '',
        customerPhone: handover.customerPhone || '',
        productId: handover.productId || '',
        productName: handover.productName || '',
        pickupDate: handover.pickupDate || getTodayKey(),
        returnDate: handover.returnDate || addDaysIso(getTodayKey(), 2),
        ratePlan: handover.ratePlan || '1d',
        dailyRate: Number(handover.dailyRate) || 500000,
        rentalFee: Number(handover.rentalFee) || 1000000,
        depositHeld: Number(handover.depositHeld) || 500000,
        accessoriesChecklist:
          Array.isArray(handover.accessoriesChecklist) && handover.accessoriesChecklist.length > 0
            ? handover.accessoriesChecklist
            : [{ name: 'Túi bảo quản & Phụ kiện kèm', checkedOut: true, checkedIn: false }],
        preConditionPhotoUrl: handover.preConditionPhotoUrl || '',
        odoStart: Number(handover.odoStart) || 0,
        odoEnd: Number(handover.odoEnd) || 0,
        kmLimitPerDay: Number(handover.kmLimitPerDay) || 250,
        excessKmRate: Number(handover.excessKmRate) || 5000,
        damageFee: Number(handover.damageFee) || 0,
        lateFee: Number(handover.lateFee) || 0,
        trafficFineNote: handover.trafficFineNote || '',
        trafficFineHoldUntil: handover.trafficFineHoldUntil || '',
        ekipAdvanceAmount: Number(handover.ekipAdvanceAmount) || 0,
        ekipAdvanceNote: handover.ekipAdvanceNote || '',
        depositSettled: Boolean(handover.depositSettled),
        status: handover.status || 'rented',
        note: handover.note || '',
      });
    } else {
      const prod = activeProducts.find((p) => p.id === prefill.productId) || activeProducts[0];
      const pDate = prefill.pickupDate || getTodayKey();
      const rDate = prefill.returnDate || addDaysIso(pDate, 2);
      const daily = Number(prod?.price) || 500000;
      setEditingRnt(null);
      setRntForm({
        contractId: activeContracts[0]?.id || '',
        customerName: '',
        customerPhone: '',
        productId: prod?.id || '',
        productName: prod?.displayName || prod?.name || 'Trang phục / Thiết bị',
        pickupDate: pDate,
        returnDate: rDate,
        ratePlan: '1d',
        dailyRate: daily,
        rentalFee: computeProgressiveRentalFee(daily, 3, '1d'),
        depositHeld: 500000,
        accessoriesChecklist: [
          { name: 'Túi bảo quản & Phụ kiện kèm', checkedOut: true, checkedIn: false },
          { name: '2 Pin + 1 Sạc + Thẻ nhớ / 2 Mũ BH', checkedOut: true, checkedIn: false },
        ],
        preConditionPhotoUrl: '',
        odoStart: 0,
        odoEnd: 0,
        kmLimitPerDay: 250,
        excessKmRate: 5000,
        damageFee: 0,
        lateFee: 0,
        trafficFineNote: '',
        trafficFineHoldUntil: addDaysIso(rDate, 10),
        ekipAdvanceAmount: 0,
        ekipAdvanceNote: '',
        depositSettled: false,
        status: 'rented',
        note: '',
      });
    }
    setRntDrawerOpen(true);
  };

  const rntComputedFees = useMemo(() => {
    const startMs = Date.parse(rntForm.pickupDate || getTodayKey()) || Date.now();
    const endMs = Date.parse(rntForm.returnDate || rntForm.pickupDate || getTodayKey()) || startMs;
    const days = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
    const excessKm =
      Number(rntForm.odoEnd) > Number(rntForm.odoStart)
        ? Math.max(0, Number(rntForm.odoEnd) - Number(rntForm.odoStart) - days * (Number(rntForm.kmLimitPerDay) || 250))
        : 0;
    const excessKmFee = Math.round(excessKm * (Number(rntForm.excessKmRate) || 0));
    const totalDeduction =
      excessKmFee + (Number(rntForm.damageFee) || 0) + (Number(rntForm.lateFee) || 0);
    const refundDeposit = Math.max(0, (Number(rntForm.depositHeld) || 0) - totalDeduction);
    return { days, excessKm, excessKmFee, totalDeduction, refundDeposit };
  }, [rntForm]);

  const handleSaveRnt = async (e, settleDepositNow = false) => {
    e?.preventDefault?.();
    setRntError('');
    if (!rntForm.productId) {
      setRntError('Vui lòng chọn mã đồ / thiết bị / xe.');
      return;
    }
    setSavingRnt(true);
    try {
      const payload = {
        ...(editingRnt || {}),
        ...rntForm,
        id: editingRnt?.id || undefined,
        ...(settleDepositNow ? { status: 'returned', depositSettled: true } : {}),
      };
      const res =
        typeof onSaveHandover === 'function'
          ? await onSaveHandover({ handover: payload, existingHandovers: activeHandovers })
          : await saveRentalHandoverTransaction({
              wsId,
              handover: payload,
              existingHandovers: activeHandovers,
              isDemoMode,
            });
      const saved = res?.handover || payload;
      setLocalHandovers((prev) => {
        const exists = prev.some((x) => x.id === saved.id);
        return exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev];
      });

      if (Number(rntForm.ekipAdvanceAmount) > 0 && !editingRnt?.ekipAdvanceTxnId) {
        const txn = {
          id: generateRecordId('TXN'),
          isDemo: false,
          active: true,
          type: 'out',
          source: 'contract_ekip_advance',
          includeInPnl: true,
          category: 'Tạm ứng Ekip / Xe theo show',
          refContractId: rntForm.contractId || '',
          title: `Chi tạm ứng Ekip ${rntForm.contractId || saved.id}`,
          partner: rntForm.customerName || 'Ekip sự kiện',
          paymentMethod: 'cash',
          amount: Number(rntForm.ekipAdvanceAmount),
          note: rntForm.ekipAdvanceNote || '',
          date: getTodayKey(),
          dateStr: formatIsoToDmy(getTodayKey()),
        };
        if (typeof onSaveSubdoc === 'function') await onSaveSubdoc('cashbook', txn, { isUpdate: false });
        else await saveWorkspaceSubdoc(wsId, 'cashbook', txn, { isDemoMode });
      }

      onToast?.(
        settleDepositNow
          ? `Đã thu hồi đồ & tất toán trả cọc ${formatVnd(rntComputedFees.refundDeposit)}`
          : `Đã lưu phiếu giao đồ ${saved.id}`,
        'success'
      );
      setRntDrawerOpen(false);
    } catch (err) {
      const msg =
        err?.message === 'RENTAL_DATE_CONFLICT'
          ? `Trùng lịch đặt với phiếu ${err.conflicts?.[0]?.id || ''} (${formatIsoToDmy(err.conflicts?.[0]?.pickupDate)} - ${formatIsoToDmy(err.conflicts?.[0]?.returnDate)}). Không thể đặt trùng ngày!`
          : translateAppError(err, 'Không thể lưu phiếu giao – thu hồi đồ.');
      setRntError(msg);
      onToast?.(msg, 'error');
    } finally {
      setSavingRnt(false);
    }
  };

  // Post-Production Kanban Handlers
  const openPstDrawer = (pst = null) => {
    if (pst) {
      setEditingPst(pst);
      setPstForm({
        contractId: pst.contractId || '',
        customerName: pst.customerName || '',
        customerPhone: pst.customerPhone || '',
        title: pst.title || '',
        stage: pst.stage || 'waiting_select',
        assigneeName: pst.assigneeName || '',
        workshopName: pst.workshopName || '',
        specText: pst.specText || '',
        dueDate: pst.dueDate || addDaysIso(getTodayKey(), 5),
        note: pst.note || '',
      });
    } else {
      setEditingPst(null);
      const firstCont = activeContracts[0];
      setPstForm({
        contractId: firstCont?.id || '',
        customerName: firstCont?.customerName || '',
        customerPhone: firstCont?.customerPhone || '',
        title: '',
        stage: 'waiting_select',
        assigneeName: staffList[0]?.name || '',
        workshopName: '',
        specText: firstCont?.albumSpec?.size ? `${firstCont.albumSpec.size} • ${firstCont.albumSpec.pages} trang` : '',
        dueDate: firstCont?.albumSpec?.deliveryDate || addDaysIso(getTodayKey(), 5),
        note: '',
      });
    }
    setPstDrawerOpen(true);
  };

  const handleSavePst = async (e) => {
    e?.preventDefault?.();
    if (!String(pstForm.title).trim()) {
      onToast?.('Vui lòng nhập tên hạng mục hậu kỳ / in ấn.', 'error');
      return;
    }
    setSavingPst(true);
    try {
      const payload = {
        ...(editingPst || {}),
        ...pstForm,
        id: editingPst?.id || generateRecordId('PST'),
        active: true,
        isDemo: false,
      };
      const saved =
        typeof onSaveSubdoc === 'function'
          ? (await onSaveSubdoc('post_production', payload, { isUpdate: Boolean(editingPst?.id) })) || payload
          : await saveWorkspaceSubdoc(wsId, 'post_production', payload, {
              isDemoMode,
              isUpdate: Boolean(editingPst?.id),
            });
      setLocalPst((prev) => {
        const exists = prev.some((x) => x.id === saved.id);
        return exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev];
      });
      onToast?.(`Đã lưu thẻ hậu kỳ ${saved.id}`, 'success');
      setPstDrawerOpen(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu thẻ hậu kỳ.'), 'error');
    } finally {
      setSavingPst(false);
    }
  };

  const handleMovePstStage = async (pst, nextStage) => {
    const updated = { ...pst, stage: nextStage };
    try {
      if (typeof onSaveSubdoc === 'function') {
        await onSaveSubdoc('post_production', updated, { isUpdate: true });
      } else {
        await saveWorkspaceSubdoc(wsId, 'post_production', updated, { isDemoMode, isUpdate: true });
      }
      setLocalPst((prev) => prev.map((x) => (x.id === pst.id ? updated : x)));
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể chuyển bước hậu kỳ.'), 'error');
    }
  };

  const handleDeleteContract = async (cont) => {
    try {
      if (typeof onDeleteSubdoc === 'function') {
        await onDeleteSubdoc('contracts', cont.id);
      } else {
        await deleteWorkspaceSubdoc(wsId, 'contracts', cont.id, { isDemoMode });
      }
      setLocalContracts((prev) => prev.filter((c) => c.id !== cont.id));
      onToast?.(`Đã xóa hợp đồng ${cont.id}`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể xóa hợp đồng.'), 'error');
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Sticky Toolbar */}
      <div className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã CONT, RNT, SĐT, tên khách..."
              className="w-56 h-9 pl-8 pr-7 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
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
            label="Phân hệ"
            options={MODE_OPTIONS}
            value={activeTab}
            onChange={setActiveTab}
            widthClass="w-60 min-w-[220px]"
          />

          {activeTab === 'contracts' && (
            <FilterDropdown
              label="Loại HĐ"
              options={CONTRACT_FILTER_TYPES}
              value={typeFilter}
              onChange={setTypeFilter}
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
          {activeTab === 'contracts' && (
            <button
              type="button"
              onClick={() => openContractDrawer(null)}
              className="h-9 px-3.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Lập Hợp đồng (CONT)
            </button>
          )}
          {activeTab === 'schedule' && (
            <button
              type="button"
              onClick={() => openRntDrawer(null)}
              className="h-9 px-3.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Phiếu Giao – Thu hồi (RNT)
            </button>
          )}
          {activeTab === 'post_production' && (
            <button
              type="button"
              onClick={() => openPstDrawer(null)}
              className="h-9 px-3.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm thẻ Hậu kỳ (PST)
            </button>
          )}
        </div>
      </div>

      {/* Flat Divider KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-900">Hợp đồng đang theo dõi</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
            {kpis.count} HĐ • {formatVnd(kpis.totalValue)}
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-900">Đã thanh toán</div>
          <div className="text-sm font-bold text-emerald-700 // semantic-status tabular-nums mt-0.5">
            {formatVnd(kpis.paidSum)}
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-900">Còn phải thu</div>
          <div className="text-sm font-bold text-amber-700 tabular-nums mt-0.5">
            {formatVnd(kpis.debtSum)}
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-light text-slate-900">Phiếu thuê quá hạn trả</div>
          <div className="text-sm font-bold text-rose-600 tabular-nums mt-0.5">
            {kpis.overdueRentals} phiếu
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-auto fdl-thin-scroll bg-white">
        {activeTab === 'contracts' && (
          <>
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Mã HĐ & Loại
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Khách hàng & Sale
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      Sự kiện & Hạn trả đồ
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 text-right">
                      Tổng HĐ & Đã thu
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 text-right">
                      Cọc giữ chân & P&L
                    </th>
                    <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 text-right">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredContracts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-xs font-light text-slate-900">
                        Chưa có hợp đồng nào.
                      </td>
                    </tr>
                  ) : (
                    filteredContracts.map((cont) => {
                      const firstEvt = Array.isArray(cont.events) ? cont.events[0] : null;
                      const deadlineState = getReturnDeadlineState(firstEvt?.returnDate);
                      const cashDep = (cont.cashDeposits || [])
                        .filter((d) => d.status === 'held')
                        .reduce((s, d) => s + (Number(d.amount) || 0), 0);
                      const idDepCount = (cont.idDeposits || []).filter((d) => d.status === 'held').length;
                      const costSpent = contractExpenseById.get(cont.id) || 0;
                      const projectProfit = (Number(cont.totalAmount) || 0) - costSpent;
                      return (
                        <tr
                          key={cont.id}
                          onClick={() => openContractDrawer(cont)}
                          className="cursor-pointer group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                        >
                          <td className="px-3.5 py-2.5">
                            <div className="font-mono text-xs font-semibold text-slate-700">{cont.id}</div>
                            <div className="text-[11px] font-light text-slate-900">
                              {cont.contractType === 'SALES' ? 'Bán hàng (SALES)' : 'Dịch vụ / Thuê (SERVICE)'}
                              {cont.paperNo ? ` • ${cont.paperNo}` : ''}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="text-xs font-semibold text-slate-900">{cont.customerName}</div>
                            <div className="text-[11px] font-light text-slate-900">
                              {cont.customerPhone} {cont.salesName ? `• Sale: ${cont.salesName}` : ''}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            {cont.contractType === 'SALES' ? (
                              <div className="text-xs text-slate-700">Xuất bán / Thi công</div>
                            ) : (
                              <>
                                <div className="text-xs font-medium text-slate-900">
                                  {firstEvt?.name || 'Sự kiện'} ({formatIsoToDmy(firstEvt?.eventDate)})
                                </div>
                                {firstEvt?.returnDate && (
                                  <div
                                    className={`text-[11px] font-semibold ${
                                      deadlineState === 'overdue'
                                        ? 'text-rose-600'
                                        : deadlineState === 'today'
                                        ? 'text-amber-700'
                                        : 'text-slate-600'
                                    }`}
                                  >
                                    Trả đồ: {formatIsoToDmy(firstEvt.returnDate)}
                                    {deadlineState === 'overdue'
                                      ? ' (Quá hạn!)'
                                      : deadlineState === 'today'
                                      ? ' (Hạn hôm nay!)'
                                      : ''}
                                  </div>
                                )}
                              </>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-right tabular-nums">
                            <div className="text-xs font-bold text-slate-900">{formatVnd(cont.totalAmount || 0)}</div>
                            <div className="text-[11px] font-light text-slate-900">
                              Thu: {formatVnd(cont.paidAmount || 0)} • Nợ: {formatVnd(cont.debtAmount || 0)}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 text-right tabular-nums">
                            <div className="text-xs text-slate-900">
                              Cọc: {formatVnd(cashDep)} {idDepCount > 0 ? `+ ${idDepCount} GT` : ''}
                            </div>
                            <div className="text-[11px] font-semibold text-emerald-700 // semantic-status">
                              Lãi CT: {formatVnd(projectProfit)}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 text-right space-x-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => setPrintContract(cont)}
                              className="h-7 px-2.5 rounded border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                            >
                              <Printer className="w-3 h-3" />
                              In A4
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <MobileListView isEmpty={filteredContracts.length === 0} emptyText="Chưa có hợp đồng nào.">
              {filteredContracts.map((cont) => (
                <MobileListRow
                  key={cont.id}
                  onClick={() => openContractDrawer(cont)}
                  title={`${cont.id} • ${cont.customerName}`}
                  rightTop={formatVnd(cont.totalAmount || 0)}
                  subtitle={`${cont.customerPhone} • Đã thu ${formatVnd(cont.paidAmount || 0)}`}
                  rightBottom={`Nợ ${formatVnd(cont.debtAmount || 0)}`}
                />
              ))}
            </MobileListView>
          </>
        )}

        {activeTab === 'schedule' && (
          <div className="p-5 space-y-5">
            {/* Anti-Double-Booking Date x Item Matrix */}
            <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Ma trận Lịch đồ & Thiết bị 7 ngày (Chặn đặt trùng ngày)
                  </h3>
                  <p className="text-[11px] font-light text-slate-900">
                    Bấm vào ô trống để tạo phiếu giữ đồ (RNT) hoặc bấm vào lịch đang khóa để kiểm tra phụ kiện / tất toán cọc.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMatrixStartIso((d) => addDaysIso(d, -7))}
                    className="h-8 w-8 rounded border border-slate-200 hover:bg-slate-50 inline-flex items-center justify-center"
                    aria-label="Tuần trước"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-medium text-slate-900 px-2 tabular-nums">
                    {formatIsoToDmy(matrixDates[0])} - {formatIsoToDmy(matrixDates[6])}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMatrixStartIso((d) => addDaysIso(d, 7))}
                    className="h-8 w-8 rounded border border-slate-200 hover:bg-slate-50 inline-flex items-center justify-center"
                    aria-label="Tuần sau"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left min-w-[680px]">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="px-3 py-2 text-xs font-semibold text-slate-700 w-52">
                        Mã đồ / Thiết bị / Xe
                      </th>
                      {matrixDates.map((dIso) => (
                        <th key={dIso} className="px-2 py-2 text-xs font-semibold text-slate-700 text-center">
                          {formatIsoToDmy(dIso).slice(0, 5)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrixItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-xs font-light text-slate-900">
                          Chưa có sản phẩm cho thuê trong kho.
                        </td>
                      </tr>
                    ) : (
                      matrixItems.map((item) => (
                        <tr key={item.id} className="border-b border-slate-100">
                          <td className="px-3 py-2 text-xs font-medium text-slate-900 truncate max-w-[210px]">
                            {item.name}
                          </td>
                          {matrixDates.map((dIso) => {
                            const hit = activeHandovers.find(
                              (h) =>
                                h.productId === item.id &&
                                h.status !== 'returned' &&
                                h.status !== 'cancelled' &&
                                h.pickupDate <= dIso &&
                                (h.returnDate || h.pickupDate) >= dIso
                            );
                            return (
                              <td key={dIso} className="p-1 text-center">
                                {hit ? (
                                  <button
                                    type="button"
                                    onClick={() => openRntDrawer(hit)}
                                    className="w-full px-1.5 py-1 rounded bg-[var(--fdl-primary-soft)] border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] text-[11px] font-semibold truncate"
                                    title={`${hit.id} • ${hit.customerName || 'Đang thuê'}`}
                                  >
                                    {hit.customerName || hit.id}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openRntDrawer(null, {
                                        productId: item.id,
                                        pickupDate: dIso,
                                        returnDate: addDaysIso(dIso, 2),
                                      })
                                    }
                                    className="w-full py-1 rounded border border-transparent hover:border-slate-200 hover:bg-slate-50 text-[11px] text-slate-400"
                                  >
                                    Trống
                                  </button>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Active Handovers Table */}
            <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 text-xs font-bold text-slate-900">
                Danh sách Phiếu Giao – Thu hồi đồ ({activeHandovers.length})
              </div>
              <div className="hidden md:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="px-3.5 py-2 text-xs font-semibold text-slate-700">Mã RNT</th>
                      <th className="px-3.5 py-2 text-xs font-semibold text-slate-700">Thiết bị / Váy / Xe</th>
                      <th className="px-3.5 py-2 text-xs font-semibold text-slate-700">Khách & HĐ</th>
                      <th className="px-3.5 py-2 text-xs font-semibold text-slate-700">Nhận - Trả</th>
                      <th className="px-3.5 py-2 text-xs font-semibold text-slate-700 text-right">Cọc & Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeHandovers.map((h) => {
                      const dl = h.status !== 'returned' ? getReturnDeadlineState(h.returnDate) : 'ok';
                      return (
                        <tr
                          key={h.id}
                          onClick={() => openRntDrawer(h)}
                          className="cursor-pointer group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100"
                        >
                          <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-700">{h.id}</td>
                          <td className="px-3.5 py-2.5 text-xs font-semibold text-slate-900">{h.productName}</td>
                          <td className="px-3.5 py-2.5 text-xs text-slate-900">
                            {h.customerName || '—'} {h.contractId ? `• ${h.contractId}` : ''}
                          </td>
                          <td className="px-3.5 py-2.5 text-xs tabular-nums">
                            <span>
                              {formatIsoToDmy(h.pickupDate)} - {formatIsoToDmy(h.returnDate)}
                            </span>
                            {dl === 'overdue' && (
                              <span className="ml-2 text-[11px] font-semibold text-rose-600">Quá hạn!</span>
                            )}
                            {dl === 'today' && (
                              <span className="ml-2 text-[11px] font-semibold text-amber-700">Hạn hôm nay!</span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-xs tabular-nums">
                            <span className="font-semibold text-slate-900">{formatVnd(h.depositHeld || 0)}</span>
                            <div className="text-[11px] font-light text-slate-900">
                              {h.status === 'returned'
                                ? h.depositSettled
                                  ? 'Đã trả cọc'
                                  : 'Đã thu hồi'
                                : 'Đang giữ đồ'}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <MobileListView isEmpty={activeHandovers.length === 0} emptyText="Chưa có phiếu giao đồ.">
                {activeHandovers.map((h) => (
                  <MobileListRow
                    key={h.id}
                    onClick={() => openRntDrawer(h)}
                    title={`${h.id} • ${h.productName}`}
                    rightTop={formatVnd(h.depositHeld || 0)}
                    subtitle={`${h.customerName || '—'} • ${formatIsoToDmy(h.pickupDate)} - ${formatIsoToDmy(h.returnDate)}`}
                    rightBottom={h.status === 'returned' ? 'Đã trả' : 'Đang thuê'}
                  />
                ))}
              </MobileListView>
            </div>
          </div>
        )}

        {activeTab === 'post_production' && (
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {PST_STAGES.map((st) => {
              const cards = activePst.filter((p) => (p.stage || 'waiting_select') === st.id);
              return (
                <div key={st.id} className="border border-slate-200 rounded-lg bg-white p-3 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-semibold text-slate-900">{st.label}</span>
                    <span className="font-mono text-xs font-semibold text-slate-600">{cards.length}</span>
                  </div>
                  {cards.length === 0 ? (
                    <div className="py-6 text-center text-[11px] font-light text-slate-900">Trống</div>
                  ) : (
                    cards.map((card) => {
                      const dl = card.stage !== 'delivered' ? getReturnDeadlineState(card.dueDate) : 'ok';
                      return (
                        <div
                          key={card.id}
                          onClick={() => openPstDrawer(card)}
                          className="cursor-pointer rounded border border-slate-200 hover:border-[var(--fdl-primary)] p-2.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[11px] font-semibold text-slate-700">{card.id}</span>
                            {card.contractId && (
                              <span className="text-[11px] font-light text-slate-900">{card.contractId}</span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-slate-900">{card.title}</div>
                          <div className="text-[11px] font-light text-slate-900">
                            {card.customerName || '—'} • {card.assigneeName || card.workshopName || 'Chưa giao'}
                          </div>
                          {card.dueDate && (
                            <div
                              className={`text-[11px] font-semibold ${
                                dl === 'overdue'
                                  ? 'text-rose-600'
                                  : dl === 'today'
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              Hẹn giao: {formatIsoToDmy(card.dueDate)}
                            </div>
                          )}
                          <div onClick={(e) => e.stopPropagation()} className="pt-1">
                            <SaasSelect
                              value={card.stage}
                              onChange={(v) => handleMovePstStage(card, v)}
                              options={PST_STAGES.map((s) => ({ value: s.id, label: s.label }))}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CAMA 6-Part 2-Column Contract Drawer */}
      <SideDrawer
        open={contDrawerOpen}
        onClose={() => setContDrawerOpen(false)}
        title={editingContract ? `Hợp đồng ${editingContract.id}` : 'Lập Hợp đồng Dịch vụ / Thi công (CONT)'}
        subtitle={`Chuẩn CAMA 6 phần • Dung lượng ${(contTotals.payloadBytes / 1024).toFixed(1)} KB / 700 KB`}
        widthClass="max-w-5xl"
        onSubmit={handleSaveContractForm}
        footer={
          <>
            {editingContract?.id && roleMode === 'owner' && (
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    tone: 'danger',
                    title: 'Xóa hợp đồng',
                    description: `Xóa hợp đồng ${editingContract.id}?`,
                    confirmLabel: 'Xóa',
                    onConfirm: () => {
                      handleDeleteContract(editingContract);
                      setContDrawerOpen(false);
                    },
                  })
                }
                className="h-9 px-3 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium mr-auto"
              >
                Xóa HĐ
              </button>
            )}
            {editingContract?.id && (
              <button
                type="button"
                onClick={() => setPrintContract(editingContract)}
                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                In A4 2 bên
              </button>
            )}
            <button
              type="button"
              onClick={() => setContDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={savingContract}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold disabled:opacity-50"
            >
              {savingContract ? 'Đang lưu...' : 'Lưu hợp đồng & Sinh đơn soạn đồ'}
            </button>
          </>
        }
      >
        {contError && (
          <div className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-600">
            {contError}
          </div>
        )}

        {/* Top Contract Type Switch */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Phân loại Hợp đồng (SERVICE vs SALES)
            </label>
            <SaasSelect
              size="md"
              value={contForm.contractType}
              onChange={(v) => setContForm((p) => ({ ...p, contractType: v }))}
              options={CONTRACT_TYPE_OPTIONS}
            />
          </div>
          <div className="lg:col-span-7 flex flex-wrap items-center justify-end gap-3 text-xs">
            <span>
              Tổng HĐ: <strong className="tabular-nums">{formatVnd(contTotals.totalAmount)}</strong>
            </span>
            <span className="text-emerald-700 // semantic-status">
              Đã TT: <strong className="tabular-nums">{formatVnd(contTotals.paidAmount)}</strong>
            </span>
            <span className="text-rose-600">
              Còn nợ: <strong className="tabular-nums">{formatVnd(contTotals.debtAmount)}</strong>
            </span>
            <span className="text-amber-700">
              Cọc giữ chân: <strong className="tabular-nums">{formatVnd(contTotals.cashDepTotal)}</strong>
            </span>
          </div>
        </div>

        {/* 2-Column CAMA Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-3 border-t border-slate-100">
          {/* Left Column: Mục 1 & Mục 2 */}
          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-slate-900">Mục 1 — Thông tin khách hàng</h4>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ngày lập HĐ</label>
                  <input
                    type="text"
                    value={contForm.signedDate}
                    onChange={(e) => setContForm((p) => ({ ...p, signedDate: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số HĐ giấy</label>
                  <input
                    type="text"
                    value={contForm.paperNo}
                    onChange={(e) => setContForm((p) => ({ ...p, paperNo: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">SĐT khách *</label>
                  <input
                    type="text"
                    value={contForm.customerPhone}
                    onChange={(e) => handlePhoneAutoMatch(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tên khách *</label>
                  <input
                    type="text"
                    value={contForm.customerName}
                    onChange={(e) => setContForm((p) => ({ ...p, customerName: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Nhân viên Sale phụ trách</label>
                  <input
                    type="text"
                    value={contForm.salesName}
                    onChange={(e) => setContForm((p) => ({ ...p, salesName: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
                  />
                </div>
              </div>
            </div>

            {contForm.contractType === 'SERVICE' && (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900">
                    Mục 2 — Lịch trình sự kiện (Tối đa 3 sự kiện)
                  </h4>
                  {(contForm.events || []).length < 3 && (
                    <button
                      type="button"
                      onClick={() =>
                        setContForm((p) => ({
                          ...p,
                          events: [
                            ...(p.events || []),
                            {
                              id: `EVT-${(p.events || []).length + 1}`,
                              name: `Sự kiện ${(p.events || []).length + 1}`,
                              eventDate: getTodayKey(),
                              pickupDate: getTodayKey(),
                              returnDate: addDaysIso(getTodayKey(), 2),
                              location: '',
                            },
                          ],
                        }))
                      }
                      className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
                    >
                      + Thêm sự kiện
                    </button>
                  )}
                </div>

                {(contForm.events || []).map((evt, idx) => {
                  const dl = getReturnDeadlineState(evt.returnDate);
                  return (
                    <div key={evt.id} className="border border-slate-200 rounded-lg p-2.5 space-y-2 bg-white">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={evt.name}
                          onChange={(e) =>
                            setContForm((p) => ({
                              ...p,
                              events: p.events.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                            }))
                          }
                          className="flex-1 h-8 px-2 rounded border border-slate-200 text-xs font-semibold"
                        />
                        {contForm.events.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setContForm((p) => ({
                                ...p,
                                events: p.events.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[11px] text-slate-600">Ngày diễn ra</label>
                          <input
                            type="text"
                            value={evt.eventDate}
                            onChange={(e) =>
                              setContForm((p) => ({
                                ...p,
                                events: p.events.map((x, i) => (i === idx ? { ...x, eventDate: e.target.value } : x)),
                              }))
                            }
                            className="w-full h-8 px-2 rounded border border-slate-200 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600">Ngày nhận đồ</label>
                          <input
                            type="text"
                            value={evt.pickupDate}
                            onChange={(e) =>
                              setContForm((p) => ({
                                ...p,
                                events: p.events.map((x, i) => (i === idx ? { ...x, pickupDate: e.target.value } : x)),
                              }))
                            }
                            className="w-full h-8 px-2 rounded border border-slate-200 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600">Ngày trả đồ</label>
                          <input
                            type="text"
                            value={evt.returnDate}
                            onChange={(e) =>
                              setContForm((p) => ({
                                ...p,
                                events: p.events.map((x, i) => (i === idx ? { ...x, returnDate: e.target.value } : x)),
                              }))
                            }
                            className="w-full h-8 px-2 rounded border border-slate-200 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600">Địa điểm</label>
                          <input
                            type="text"
                            value={evt.location}
                            onChange={(e) =>
                              setContForm((p) => ({
                                ...p,
                                events: p.events.map((x, i) => (i === idx ? { ...x, location: e.target.value } : x)),
                              }))
                            }
                            className="w-full h-8 px-2 rounded border border-slate-200 text-xs"
                          />
                        </div>
                      </div>
                      {dl === 'today' && (
                        <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs font-semibold text-amber-700">
                          Hạn trả đồ hôm nay!
                        </div>
                      )}
                      {dl === 'overdue' && (
                        <div className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-semibold text-rose-600">
                          Đã quá hạn trả đồ!
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Album Spec + Mặc định + Quà tặng */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">Thông tin Chụp / Album & Quà tặng</span>
                    <button
                      type="button"
                      onClick={() =>
                        setContForm((p) => ({
                          ...p,
                          albumSpec: {
                            size: '30×30 cm',
                            pages: '20 trang',
                            material: 'Photobook Laminate',
                            shootDate: p.events?.[0]?.pickupDate || getTodayKey(),
                            deliveryDate: addDaysIso(p.events?.[0]?.eventDate || getTodayKey(), 14),
                            shootLocation: 'Phim trường + Ngoại cảnh',
                          },
                          giftNote: 'Tặng 1 Ảnh cổng 60×90 Ép gỗ + Slide trình chiếu',
                        }))
                      }
                      className="h-7 px-2.5 rounded border border-slate-200 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Zap className="w-3 h-3" />
                      Mặc định
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Khổ (30x30)"
                      value={contForm.albumSpec?.size || ''}
                      onChange={(e) =>
                        setContForm((p) => ({ ...p, albumSpec: { ...p.albumSpec, size: e.target.value } }))
                      }
                      className="h-8 px-2 rounded border border-slate-200 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Số trang"
                      value={contForm.albumSpec?.pages || ''}
                      onChange={(e) =>
                        setContForm((p) => ({ ...p, albumSpec: { ...p.albumSpec, pages: e.target.value } }))
                      }
                      className="h-8 px-2 rounded border border-slate-200 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Chất liệu"
                      value={contForm.albumSpec?.material || ''}
                      onChange={(e) =>
                        setContForm((p) => ({ ...p, albumSpec: { ...p.albumSpec, material: e.target.value } }))
                      }
                      className="h-8 px-2 rounded border border-slate-200 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Ngày chụp"
                      value={contForm.albumSpec?.shootDate || ''}
                      onChange={(e) =>
                        setContForm((p) => ({ ...p, albumSpec: { ...p.albumSpec, shootDate: e.target.value } }))
                      }
                      className="h-8 px-2 rounded border border-slate-200 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Ngày giao"
                      value={contForm.albumSpec?.deliveryDate || ''}
                      onChange={(e) =>
                        setContForm((p) => ({ ...p, albumSpec: { ...p.albumSpec, deliveryDate: e.target.value } }))
                      }
                      className="h-8 px-2 rounded border border-slate-200 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Địa điểm chụp"
                      value={contForm.albumSpec?.shootLocation || ''}
                      onChange={(e) =>
                        setContForm((p) => ({ ...p, albumSpec: { ...p.albumSpec, shootLocation: e.target.value } }))
                      }
                      className="h-8 px-2 rounded border border-slate-200 text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Quà tặng bổ sung..."
                    value={contForm.giftNote}
                    onChange={(e) => setContForm((p) => ({ ...p, giftNote: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded border border-slate-200 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Ghi chú chung (Sale & Khách)..."
                    value={contForm.generalNote}
                    onChange={(e) => setContForm((p) => ({ ...p, generalNote: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded border border-slate-200 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Mục 3 & Mục 4.1 & Mục 4.2 */}
          <div className="lg:col-span-6 space-y-4">
            {/* Mục 3 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900">
                  Mục 3 — Dịch vụ & Sản phẩm (Tối đa 15 dòng)
                </h4>
                {(contForm.items || []).length < 15 && (
                  <button
                    type="button"
                    onClick={() =>
                      setContForm((p) => ({
                        ...p,
                        items: [
                          ...(p.items || []),
                          {
                            id: `LINE-${(p.items || []).length + 1}`,
                            eventId: p.events?.[0]?.id || 'EVT-1',
                            groupName: 'Dịch vụ',
                            productId: '',
                            name: '',
                            note: '',
                            qty: 1,
                            price: 0,
                            total: 0,
                          },
                        ],
                      }))
                    }
                    className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
                  >
                    + Thêm dòng
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto fdl-thin-scroll pr-1">
                {(contForm.items || []).map((it, idx) => (
                  <div key={it.id || idx} className="border border-slate-200 rounded-lg p-2 space-y-1.5 bg-white">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      {contForm.contractType === 'SERVICE' && (
                        <SaasSelect
                          value={it.eventId || contForm.events?.[0]?.id || 'EVT-1'}
                          onChange={(v) =>
                            setContForm((p) => ({
                              ...p,
                              items: p.items.map((x, i) => (i === idx ? { ...x, eventId: v } : x)),
                            }))
                          }
                          options={(contForm.events || []).map((ev) => ({
                            value: ev.id,
                            label: `${ev.name} (${formatIsoToDmy(ev.eventDate)})`,
                          }))}
                        />
                      )}
                      <SaasSelect
                        value={it.productId || ''}
                        onChange={(pid) => {
                          const prod = activeProducts.find((pr) => pr.id === pid);
                          setContForm((p) => ({
                            ...p,
                            items: p.items.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    productId: pid,
                                    name: prod ? prod.displayName || prod.name : x.name,
                                    price: prod ? Number(prod.price) || 0 : x.price,
                                  }
                                : x
                            ),
                          }));
                        }}
                        options={[
                          { value: '', label: 'Nhập tay / Chọn SP kho' },
                          ...activeProducts.map((pr) => ({
                            value: pr.id,
                            label: `${pr.displayName || pr.name} (${formatVnd(pr.price || 0)})`,
                          })),
                        ]}
                      />
                      <input
                        type="text"
                        placeholder="Tên hạng mục / Nhóm DV *"
                        value={it.name}
                        onChange={(e) =>
                          setContForm((p) => ({
                            ...p,
                            items: p.items.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                          }))
                        }
                        className="h-7 px-2 rounded border border-slate-200 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-12 gap-1.5 items-center">
                      <input
                        type="text"
                        placeholder="Ghi chú"
                        value={it.note}
                        onChange={(e) =>
                          setContForm((p) => ({
                            ...p,
                            items: p.items.map((x, i) => (i === idx ? { ...x, note: e.target.value } : x)),
                          }))
                        }
                        className="col-span-5 h-7 px-2 rounded border border-slate-200 text-xs"
                      />
                      <input
                        type="number"
                        min="1"
                        value={it.qty}
                        onChange={(e) =>
                          setContForm((p) => ({
                            ...p,
                            items: p.items.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)),
                          }))
                        }
                        className="col-span-2 h-7 px-2 rounded border border-slate-200 text-xs tabular-nums"
                      />
                      <input
                        type="number"
                        step="10000"
                        value={it.price}
                        onChange={(e) =>
                          setContForm((p) => ({
                            ...p,
                            items: p.items.map((x, i) => (i === idx ? { ...x, price: e.target.value } : x)),
                          }))
                        }
                        className="col-span-4 h-7 px-2 rounded border border-slate-200 text-xs tabular-nums text-right"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setContForm((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }))
                        }
                        className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Mục 4.1 — Tiến độ thanh toán (5 đợt) */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-900">
                  Mục 4.1 — Tiến độ thanh toán (Tối đa 5 đợt)
                </h4>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const tot = contTotals.totalAmount || 10000000;
                      const today = getTodayKey();
                      setContForm((p) => ({
                        ...p,
                        paymentMilestones: [
                          { id: 'MS-1', name: 'Đợt 1 - Cọc thiết kế (20%)', dueDate: today, paymentMethod: 'vietqr', status: 'pending', proofImage: '', amount: Math.round(tot * 0.2) },
                          { id: 'MS-2', name: 'Đợt 2 - Duyệt 3D / Sản xuất (40%)', dueDate: addDaysIso(today, 5), paymentMethod: 'vietqr', status: 'pending', proofImage: '', amount: Math.round(tot * 0.4) },
                          { id: 'MS-3', name: 'Đợt 3 - Giao lắp đặt (30%)', dueDate: addDaysIso(today, 14), paymentMethod: 'vietqr', status: 'pending', proofImage: '', amount: Math.round(tot * 0.3) },
                          { id: 'MS-4', name: 'Đợt 4 - Nghiệm thu bàn giao (10%)', dueDate: addDaysIso(today, 20), paymentMethod: 'cash', status: 'pending', proofImage: '', amount: Math.round(tot * 0.1) },
                        ],
                      }));
                    }}
                    className="text-[11px] font-medium text-slate-700 hover:underline"
                  >
                    Mẫu 4 đợt Nội thất
                  </button>
                  {(contForm.paymentMilestones || []).length < 5 && (
                    <button
                      type="button"
                      onClick={() =>
                        setContForm((p) => ({
                          ...p,
                          paymentMilestones: [
                            ...(p.paymentMilestones || []),
                            {
                              id: `MS-${(p.paymentMilestones || []).length + 1}`,
                              name: `Đợt ${(p.paymentMilestones || []).length + 1}`,
                              dueDate: getTodayKey(),
                              paymentMethod: 'cash',
                              status: 'pending',
                              proofImage: '',
                              amount: 0,
                            },
                          ],
                        }))
                      }
                      className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
                    >
                      + Thêm đợt
                    </button>
                  )}
                </div>
              </div>

              {(contForm.paymentMilestones || []).map((ms, idx) => (
                <div key={ms.id || idx} className="grid grid-cols-12 gap-1.5 items-center border-b border-slate-100 pb-1.5">
                  <input
                    type="text"
                    value={ms.name}
                    onChange={(e) =>
                      setContForm((p) => ({
                        ...p,
                        paymentMilestones: p.paymentMilestones.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                      }))
                    }
                    className="col-span-3 h-7 px-2 rounded border border-slate-200 text-xs"
                  />
                  <div className="col-span-3">
                    <SaasSelect
                      value={ms.paymentMethod || 'cash'}
                      onChange={(v) =>
                        setContForm((p) => ({
                          ...p,
                          paymentMilestones: p.paymentMilestones.map((x, i) => (i === idx ? { ...x, paymentMethod: v } : x)),
                        }))
                      }
                      options={PAYMENT_METHOD_OPTIONS}
                    />
                  </div>
                  <div className="col-span-2">
                    <SaasSelect
                      value={ms.status || 'pending'}
                      onChange={(v) =>
                        setContForm((p) => ({
                          ...p,
                          paymentMilestones: p.paymentMilestones.map((x, i) => (i === idx ? { ...x, status: v } : x)),
                        }))
                      }
                      options={MILESTONE_STATUS_OPTIONS}
                    />
                  </div>
                  <input
                    type="number"
                    value={ms.amount}
                    onChange={(e) =>
                      setContForm((p) => ({
                        ...p,
                        paymentMilestones: p.paymentMilestones.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)),
                      }))
                    }
                    className="col-span-3 h-7 px-2 rounded border border-slate-200 text-xs tabular-nums text-right"
                  />
                  <label className="col-span-1 flex justify-center cursor-pointer text-slate-500 hover:text-slate-900" title="Úp ảnh chứng từ">
                    <Camera className={`w-3.5 h-3.5 ${ms.proofImage ? 'text-[var(--fdl-primary)]' : ''}`} />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleCompressImage(e.target.files?.[0], (url) =>
                          setContForm((p) => ({
                            ...p,
                            paymentMilestones: p.paymentMilestones.map((x, i) => (i === idx ? { ...x, proofImage: url } : x)),
                          }))
                        )
                      }
                    />
                  </label>
                </div>
              ))}
            </div>

            {/* Mục 4.2 — Cọc giữ chân (Tách biệt hoàn toàn Đã thanh toán) */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900">
                  Mục 4.2 — Cọc giữ chân (Tách biệt Đã thanh toán)
                </h4>
                {(contForm.cashDeposits || []).length < 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      setContForm((p) => ({
                        ...p,
                        cashDeposits: [
                          ...(p.cashDeposits || []),
                          { id: `DEP-${(p.cashDeposits || []).length + 1}`, date: getTodayKey(), method: 'cash', status: 'held', proofImage: '', amount: 0 },
                        ],
                      }))
                    }
                    className="text-xs font-semibold text-[var(--fdl-primary-text)]"
                  >
                    + Cọc Tiền
                  </button>
                )}
              </div>

              {(contForm.cashDeposits || []).map((dep, idx) => (
                <div key={dep.id || idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <span className="col-span-3 text-xs text-slate-700">Cọc Tiền {idx + 1}</span>
                  <div className="col-span-4">
                    <SaasSelect
                      value={dep.status || 'held'}
                      onChange={(v) =>
                        setContForm((p) => ({
                          ...p,
                          cashDeposits: p.cashDeposits.map((x, i) => (i === idx ? { ...x, status: v } : x)),
                        }))
                      }
                      options={DEPOSIT_STATUS_OPTIONS}
                    />
                  </div>
                  <input
                    type="number"
                    value={dep.amount}
                    onChange={(e) =>
                      setContForm((p) => ({
                        ...p,
                        cashDeposits: p.cashDeposits.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)),
                      }))
                    }
                    className="col-span-4 h-7 px-2 rounded border border-slate-200 text-xs tabular-nums text-right"
                  />
                  <label className="col-span-1 flex justify-center cursor-pointer text-slate-500">
                    <Camera className={`w-3.5 h-3.5 ${dep.proofImage ? 'text-[var(--fdl-primary)]' : ''}`} />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleCompressImage(e.target.files?.[0], (url) =>
                          setContForm((p) => ({
                            ...p,
                            cashDeposits: p.cashDeposits.map((x, i) => (i === idx ? { ...x, proofImage: url } : x)),
                          }))
                        )
                      }
                    />
                  </label>
                </div>
              ))}

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-slate-700">Cọc Giấy tờ (Tối đa 2 dòng)</span>
                {(contForm.idDeposits || []).length < 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      setContForm((p) => ({
                        ...p,
                        idDeposits: [
                          ...(p.idDeposits || []),
                          { id: `IDP-${(p.idDeposits || []).length + 1}`, date: getTodayKey(), docType: 'CCCD', status: 'held', note: '', photoUrl: '' },
                        ],
                      }))
                    }
                    className="text-xs font-semibold text-[var(--fdl-primary-text)]"
                  >
                    + Giấy tờ
                  </button>
                )}
              </div>
              {(contForm.idDeposits || []).map((idp, idx) => (
                <div key={idp.id || idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <div className="col-span-4">
                    <SaasSelect
                      value={idp.docType || 'CCCD'}
                      onChange={(v) =>
                        setContForm((p) => ({
                          ...p,
                          idDeposits: p.idDeposits.map((x, i) => (i === idx ? { ...x, docType: v } : x)),
                        }))
                      }
                      options={ID_DOC_OPTIONS}
                    />
                  </div>
                  <div className="col-span-3">
                    <SaasSelect
                      value={idp.status || 'held'}
                      onChange={(v) =>
                        setContForm((p) => ({
                          ...p,
                          idDeposits: p.idDeposits.map((x, i) => (i === idx ? { ...x, status: v } : x)),
                        }))
                      }
                      options={DEPOSIT_STATUS_OPTIONS}
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Ghi chú số GT..."
                    value={idp.note}
                    onChange={(e) =>
                      setContForm((p) => ({
                        ...p,
                        idDeposits: p.idDeposits.map((x, i) => (i === idx ? { ...x, note: e.target.value } : x)),
                      }))
                    }
                    className="col-span-4 h-7 px-2 rounded border border-slate-200 text-xs"
                  />
                  <label className="col-span-1 flex justify-center cursor-pointer text-slate-500">
                    <Camera className={`w-3.5 h-3.5 ${idp.photoUrl ? 'text-[var(--fdl-primary)]' : ''}`} />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleCompressImage(e.target.files?.[0], (url) =>
                          setContForm((p) => ({
                            ...p,
                            idDeposits: p.idDeposits.map((x, i) => (i === idx ? { ...x, photoUrl: url } : x)),
                          }))
                        )
                      }
                    />
                  </label>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SideDrawer>

      {/* Rental Handover & Return Checklist SideDrawer (RNT-) */}
      <SideDrawer
        open={rntDrawerOpen}
        onClose={() => setRntDrawerOpen(false)}
        title={editingRnt ? `Phiếu Giao – Thu hồi ${editingRnt.id}` : 'Tạo Phiếu Giao – Thu hồi đồ (RNT)'}
        subtitle="Chống đặt trùng ngày, giá thuê lũy tiến 4h/1d/3d+, checklist phụ kiện, Odo/phạt nguội và tất toán cọc."
        widthClass="max-w-2xl"
        onSubmit={(e) => handleSaveRnt(e, false)}
        footer={
          <>
            {editingRnt?.status !== 'returned' && (
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    tone: 'primary',
                    title: 'Thu hồi đồ & Tất toán Trả cọc',
                    description: `Cọc giữ: ${formatVnd(rntForm.depositHeld)} • Phí phát sinh (quá km/trễ/hư hỏng): ${formatVnd(rntComputedFees.totalDeduction)}. Hoàn trả khách ${formatVnd(rntComputedFees.refundDeposit)}?`,
                    confirmLabel: 'Đã trả cọc & Thu hồi',
                    onConfirm: () => handleSaveRnt(null, true),
                  })
                }
                className="h-9 px-3.5 rounded-lg border border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-semibold mr-auto"
              >
                Đã trả cọc ({formatVnd(rntComputedFees.refundDeposit)})
              </button>
            )}
            <button
              type="button"
              onClick={() => setRntDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={savingRnt}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold disabled:opacity-50"
            >
              {savingRnt ? 'Đang lưu...' : 'Lưu phiếu giao đồ'}
            </button>
          </>
        }
      >
        {rntError && (
          <div className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-600">
            {rntError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Đồ / Thiết bị / Xe cho thuê *</label>
            <SaasSelect
              size="md"
              value={rntForm.productId}
              onChange={(pid) => {
                const prod = activeProducts.find((p) => p.id === pid);
                const daily = Number(prod?.price) || rntForm.dailyRate;
                setRntForm((p) => ({
                  ...p,
                  productId: pid,
                  productName: prod ? prod.displayName || prod.name : p.productName,
                  dailyRate: daily,
                  rentalFee: computeProgressiveRentalFee(daily, rntComputedFees.days, p.ratePlan),
                }));
              }}
              options={activeProducts.map((p) => ({ value: p.id, label: p.displayName || p.name }))}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Gắn Hợp đồng (CONT)</label>
            <SaasSelect
              size="md"
              value={rntForm.contractId}
              onChange={(cid) => {
                const cont = activeContracts.find((c) => c.id === cid);
                setRntForm((p) => ({
                  ...p,
                  contractId: cid,
                  ...(cont ? { customerName: cont.customerName, customerPhone: cont.customerPhone } : {}),
                }));
              }}
              options={[
                { value: '', label: 'Thuê lẻ không qua HĐ' },
                ...activeContracts.map((c) => ({ value: c.id, label: `${c.id} • ${c.customerName}` })),
              ]}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tên khách thuê</label>
            <input
              type="text"
              value={rntForm.customerName}
              onChange={(e) => setRntForm((p) => ({ ...p, customerName: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">SĐT khách</label>
            <input
              type="text"
              value={rntForm.customerPhone}
              onChange={(e) => setRntForm((p) => ({ ...p, customerPhone: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ngày nhận đồ</label>
            <input
              type="text"
              value={rntForm.pickupDate}
              onChange={(e) => setRntForm((p) => ({ ...p, pickupDate: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ngày trả đồ</label>
            <input
              type="text"
              value={rntForm.returnDate}
              onChange={(e) => setRntForm((p) => ({ ...p, returnDate: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
        </div>

        {/* Progressive Pricing */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Bảng giá thuê lũy tiến</label>
            <SaasSelect
              size="md"
              value={rntForm.ratePlan}
              onChange={(plan) =>
                setRntForm((p) => ({
                  ...p,
                  ratePlan: plan,
                  rentalFee: computeProgressiveRentalFee(p.dailyRate, rntComputedFees.days, plan),
                }))
              }
              options={RENTAL_RATE_PLAN_OPTIONS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tiền thuê ({rntComputedFees.days} ngày)</label>
            <input
              type="number"
              value={rntForm.rentalFee}
              onChange={(e) => setRntForm((p) => ({ ...p, rentalFee: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Cọc giữ chân</label>
            <input
              type="number"
              value={rntForm.depositHeld}
              onChange={(e) => setRntForm((p) => ({ ...p, depositHeld: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
        </div>

        {/* Accessories & Pre-handover Photo */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900">Checklist Phụ kiện giao & thu hồi</h4>
            <label className="text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              {rntForm.preConditionPhotoUrl ? 'Đã chụp ảnh trước giao' : 'Ảnh tình trạng trước giao'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) =>
                  handleCompressImage(e.target.files?.[0], (url) =>
                    setRntForm((p) => ({ ...p, preConditionPhotoUrl: url }))
                  )
                }
              />
            </label>
          </div>
          {(rntForm.accessoriesChecklist || []).map((acc, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 pb-1.5">
              <span className="text-slate-900 flex-1">{acc.name}</span>
              <label className="inline-flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={Boolean(acc.checkedOut)}
                  onChange={(e) =>
                    setRntForm((p) => ({
                      ...p,
                      accessoriesChecklist: p.accessoriesChecklist.map((x, i) =>
                        i === idx ? { ...x, checkedOut: e.target.checked } : x
                      ),
                    }))
                  }
                  className="accent-[var(--fdl-primary)]"
                />
                Giao đủ
              </label>
              <label className="inline-flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={Boolean(acc.checkedIn)}
                  onChange={(e) =>
                    setRntForm((p) => ({
                      ...p,
                      accessoriesChecklist: p.accessoriesChecklist.map((x, i) =>
                        i === idx ? { ...x, checkedIn: e.target.checked } : x
                      ),
                    }))
                  }
                  className="accent-[var(--fdl-primary)]"
                />
                Trả đủ
              </label>
            </div>
          ))}
        </div>

        {/* Odo / Excess Km / Damage / Traffic Fine / Ekip Advance */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Odo giao (km)</label>
            <input
              type="number"
              value={rntForm.odoStart}
              onChange={(e) => setRntForm((p) => ({ ...p, odoStart: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Odo trả (km)</label>
            <input
              type="number"
              value={rntForm.odoEnd}
              onChange={(e) => setRntForm((p) => ({ ...p, odoEnd: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Phí hư hỏng / thiếu đồ</label>
            <input
              type="number"
              value={rntForm.damageFee}
              onChange={(e) => setRntForm((p) => ({ ...p, damageFee: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Phí trễ giờ / ngày</label>
            <input
              type="number"
              value={rntForm.lateFee}
              onChange={(e) => setRntForm((p) => ({ ...p, lateFee: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
          <div className="col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Theo dõi Phạt nguội / ETC (7–15 ngày sau trả xe)
            </label>
            <input
              type="text"
              value={rntForm.trafficFineNote}
              onChange={(e) => setRntForm((p) => ({ ...p, trafficFineNote: e.target.value }))}
              placeholder="Ghi chú biển số / hạn đối soát..."
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div className="col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Chi tạm ứng Ekip theo show (đẩy Sổ quỹ)
            </label>
            <input
              type="number"
              value={rntForm.ekipAdvanceAmount}
              onChange={(e) => setRntForm((p) => ({ ...p, ekipAdvanceAmount: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
            />
          </div>
        </div>
      </SideDrawer>

      {/* Post-Production Kanban SideDrawer (PST-) */}
      <SideDrawer
        open={pstDrawerOpen}
        onClose={() => setPstDrawerOpen(false)}
        title={editingPst ? `Thẻ hậu kỳ ${editingPst.id}` : 'Thêm thẻ Hậu kỳ / In ấn / Gia công (PST)'}
        subtitle="Theo dõi tiến độ thiết kế, duyệt maket, xưởng in và cảnh báo trễ hạn giao trên hợp đồng."
        widthClass="max-w-lg"
        onSubmit={handleSavePst}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPstDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={savingPst}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold disabled:opacity-50"
            >
              {savingPst ? 'Đang lưu...' : 'Lưu thẻ hậu kỳ'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tên công việc / Album / Ấn phẩm *</label>
            <input
              type="text"
              value={pstForm.title}
              onChange={(e) => setPstForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Gắn Hợp đồng (CONT)</label>
              <SaasSelect
                size="md"
                value={pstForm.contractId}
                onChange={(cid) => {
                  const cont = activeContracts.find((c) => c.id === cid);
                  setPstForm((p) => ({
                    ...p,
                    contractId: cid,
                    ...(cont
                      ? {
                          customerName: cont.customerName,
                          customerPhone: cont.customerPhone,
                          dueDate: cont.albumSpec?.deliveryDate || p.dueDate,
                        }
                      : {}),
                  }));
                }}
                options={[
                  { value: '', label: 'Không gắn HĐ' },
                  ...activeContracts.map((c) => ({ value: c.id, label: `${c.id} • ${c.customerName}` })),
                ]}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Bước Kanban</label>
              <SaasSelect
                size="md"
                value={pstForm.stage}
                onChange={(v) => setPstForm((p) => ({ ...p, stage: v }))}
                options={PST_STAGES.map((s) => ({ value: s.id, label: s.label }))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Nhân sự Retouch / Thiết kế</label>
              <input
                type="text"
                value={pstForm.assigneeName}
                onChange={(e) => setPstForm((p) => ({ ...p, assigneeName: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Hạn giao khách</label>
              <input
                type="text"
                value={pstForm.dueDate}
                onChange={(e) => setPstForm((p) => ({ ...p, dueDate: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
          </div>
        </div>
      </SideDrawer>

      {/* A4 2-Party Contract Print Preview Modal */}
      {printContract && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setPrintContract(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Xem trước Bản in Hợp đồng A4 — {printContract.id}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => typeof window !== 'undefined' && window.print?.()}
                  className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  In Hợp đồng (A4)
                </button>
                <button
                  type="button"
                  onClick={() => setPrintContract(null)}
                  className="h-8 px-3 rounded-lg border border-slate-200 text-xs font-medium"
                >
                  Đóng
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto fdl-thin-scroll space-y-4 text-xs text-slate-900 leading-relaxed">
              <div className="text-center space-y-1 border-b border-slate-200 pb-3">
                <div className="font-bold text-sm">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div className="text-[11px]">Độc lập - Tự do - Hạnh phúc</div>
                <div className="font-bold text-base pt-2">
                  HỢP ĐỒNG {printContract.contractType === 'SALES' ? 'MUA BÁN / THI CÔNG' : 'DỊCH VỤ & CHO THUÊ'}
                </div>
                <div className="text-xs font-mono">
                  Mã hợp đồng: {printContract.id} {printContract.paperNo ? `• Số giấy: ${printContract.paperNo}` : ''} • Ngày lập:{' '}
                  {formatIsoToDmy(printContract.signedDate)}
                </div>
              </div>

              <div>
                <h4 className="font-bold">I. THÔNG TIN HAI BÊN</h4>
                <p>
                  <strong>Bên A (Bên cung cấp):</strong> {workspace?.shopName || shopBrand?.shopName || 'Cửa hàng'} • ĐT:{' '}
                  {workspace?.phone || shopBrand?.phone || '0938134576'}
                </p>
                <p>
                  <strong>Bên B (Khách hàng):</strong> {printContract.customerName} • SĐT: {printContract.customerPhone}
                </p>
              </div>

              {printContract.contractType !== 'SALES' && (printContract.events || []).length > 0 && (
                <div>
                  <h4 className="font-bold">II. LỊCH TRÌNH SỰ KIỆN & BÀN GIAO</h4>
                  {(printContract.events || []).map((ev, i) => (
                    <p key={ev.id || i}>
                      {i + 1}. {ev.name}: Ngày diễn ra {formatIsoToDmy(ev.eventDate)} • Nhận đồ{' '}
                      {formatIsoToDmy(ev.pickupDate)} • Trả đồ {formatIsoToDmy(ev.returnDate)} • Địa điểm:{' '}
                      {ev.location || 'Tại cửa hàng'}
                    </p>
                  ))}
                </div>
              )}

              <div>
                <h4 className="font-bold">III. CHI TIẾT DỊCH VỤ & SẢN PHẨM</h4>
                <table className="w-full border-collapse border border-slate-300 mt-1">
                  <thead>
                    <tr className="bg-slate-50">
                      <th className="border border-slate-300 px-2 py-1 text-left">Hạng mục</th>
                      <th className="border border-slate-300 px-2 py-1 text-center">SL</th>
                      <th className="border border-slate-300 px-2 py-1 text-right">Đơn giá</th>
                      <th className="border border-slate-300 px-2 py-1 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(printContract.items || []).map((it, idx) => (
                      <tr key={idx}>
                        <td className="border border-slate-300 px-2 py-1">
                          {it.name || it.groupName} {it.note ? `(${it.note})` : ''}
                        </td>
                        <td className="border border-slate-300 px-2 py-1 text-center tabular-nums">{it.qty}</td>
                        <td className="border border-slate-300 px-2 py-1 text-right tabular-nums">{formatVnd(it.price)}</td>
                        <td className="border border-slate-300 px-2 py-1 text-right tabular-nums">
                          {formatVnd(it.total ?? it.qty * it.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <h4 className="font-bold">IV. THANH TOÁN & CỌC GIỮ CHÂN</h4>
                <p>
                  Tổng giá trị hợp đồng: <strong>{formatVnd(printContract.totalAmount)}</strong> • Đã thanh toán:{' '}
                  <strong>{formatVnd(printContract.paidAmount)}</strong> • Còn lại:{' '}
                  <strong>{formatVnd(printContract.debtAmount)}</strong>
                </p>
                <p>
                  Cọc giữ chân riêng:{' '}
                  {formatVnd(
                    (printContract.cashDeposits || [])
                      .filter((d) => d.status === 'held')
                      .reduce((s, d) => s + (Number(d.amount) || 0), 0)
                  )}{' '}
                  • Giấy tờ giữ chân: {(printContract.idDeposits || []).map((d) => d.docType).join(', ') || 'Không'}
                </p>
              </div>

              <div>
                <h4 className="font-bold">V. QUY ĐỊNH BẢO QUẢN & BỒI THƯỜNG</h4>
                <p>
                  Bên B có trách nhiệm kiểm tra đầy đủ số lượng, phụ kiện khi nhận bàn giao và hoàn trả đúng thời hạn đã
                  thỏa thuận. Mọi hư hỏng, mất mát hoặc quá hạn trả sẽ được đối trừ theo thỏa thuận trên tiền cọc giữ chân.
                </p>
              </div>

              <div>
                <h4 className="font-bold">VI. CAM KẾT CHUNG & CHỮ KÝ HAI BÊN</h4>
                <div className="grid grid-cols-2 gap-6 pt-4 text-center">
                  <div>
                    <div className="font-bold">ĐẠI DIỆN BÊN A</div>
                    <div className="text-[11px] font-light">(Ký, ghi rõ họ tên)</div>
                  </div>
                  <div>
                    <div className="font-bold">ĐẠI DIỆN BÊN B</div>
                    <div className="text-[11px] font-light">(Ký, ghi rõ họ tên)</div>
                  </div>
                </div>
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

export default ContractsRentalPage;
