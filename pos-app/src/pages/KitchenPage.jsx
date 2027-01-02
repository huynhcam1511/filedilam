import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Bell,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  Printer,
  Search,
  ShoppingCart,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import AccountPopover from '../components/AccountPopover';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import ReceiptModal from '../components/ReceiptModal';
import SaaSSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { CORE_VERSION } from '../services/appVersion';
import {
  generateRecordId,
  normalizeShiftTemplates,
  playPosSuccessChime,
} from '../services/posStore';
import { computeAttendanceHours, formatUserIdentity, getTodayKey, hasPermission } from '../services/quota';
import { isSoftDeletedRecord } from '../services/setupProgress';
import {
  getNextKitchenTicketStatus,
  resolveItemStation,
  sanitizeKitchenTicketPayload,
} from '../services/kitchenTickets';
import {
  computeEffectiveProductAvailability,
  resolveFnbServiceBadge,
} from '../services/fnbHelpers';
import {
  KITCHEN_STATIONS_4,
  resolveDetailedKitchenStation,
  splitTicketByStations,
} from '../modules/TableKdsQrModule';
import { translateAppError } from '../services/errorMessages';

const SERVICE_BADGE_TONE_CLASSES = {
  qr_menu: {
    box: 'border-indigo-200 bg-indigo-50/70 text-indigo-700',
    dot: 'bg-indigo-500',
  },
  delivery_app: {
    box: 'border-amber-200 bg-amber-50/70 text-amber-800',
    dot: 'bg-amber-500',
  },
  takeaway: {
    box: 'border-sky-200 bg-sky-50/70 text-sky-700',
    dot: 'bg-sky-500',
  },
  dine_in: {
    box: 'border-slate-200 bg-white text-slate-700',
    dot: 'bg-slate-500',
  },
};

const STATUS_META = {
  pending: {
    label: 'Chờ làm',
    actionLabel: 'Bắt đầu làm',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-700',
    headerClass: 'bg-amber-50/80 border-b-amber-200',
  },
  preparing: {
    label: 'Đang làm',
    actionLabel: 'Xong món',
    dotClass: 'bg-sky-500',
    textClass: 'text-sky-700',
    headerClass: 'bg-sky-50/80 border-b-sky-200',
  },
  ready: {
    label: 'Xong món',
    actionLabel: 'Đã ra bàn',
    dotClass: 'bg-[var(--fdl-primary)]',
    textClass: 'text-[var(--fdl-primary-text)]',
    headerClass: 'bg-[var(--fdl-primary-soft)] border-b-[var(--fdl-primary-border)]',
  },
  served: {
    label: 'Đã ra bàn',
    actionLabel: '',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600',
    headerClass: 'bg-slate-50/60 border-b-slate-200',
  },
  cancelled: {
    label: 'Đã hủy',
    actionLabel: '',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-600',
    headerClass: 'bg-rose-50/60 border-b-rose-200',
  },
};

function resolveTimestampMs(val) {
  if (!val) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val?.toDate === 'function') return val.toDate().getTime();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

function isTodayTicket(ticket, nowMs) {
  const ts =
    resolveTimestampMs(ticket?.updatedAtMs) ||
    resolveTimestampMs(ticket?.updatedAt) ||
    resolveTimestampMs(ticket?.createdAtMs) ||
    resolveTimestampMs(ticket?.createdAt);
  if (!ts) return false;
  const d = new Date(ts);
  const now = new Date(nowMs || Date.now());
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function formatTimeHms(ms) {
  const d = new Date(ms || Date.now());
  if (Number.isNaN(d.getTime())) return '00:00:00';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(
    d.getSeconds()
  ).padStart(2, '0')}`;
}

function formatTimeHm(msOrDate) {
  if (!msOrDate) return '';
  let d = null;
  if (typeof msOrDate === 'number') {
    d = new Date(msOrDate);
  } else if (typeof msOrDate?.toDate === 'function') {
    d = msOrDate.toDate();
  } else if (typeof msOrDate?.seconds === 'number') {
    d = new Date(msOrDate.seconds * 1000);
  } else {
    d = new Date(msOrDate);
  }
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatElapsedMinutes(createdAtMs, nowMs) {
  const ts = Number(createdAtMs) || 0;
  if (!ts) return '';
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60000));
  if (diffMin < 1) return 'Vừa gửi';
  if (diffMin < 60) return `${diffMin} phút`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return `${h}g${m > 0 ? ` ${m}p` : ''}`;
}

export default function KitchenPage({
  kitchenTickets = [],
  products = [],
  workspace = null,
  shopBrand = null,
  preset = null,
  user = null,
  resolvedShopName = '',
  roleMode = 'owner',
  rolePermissions = null,
  enableKitchenFlow = true,
  activePendingKitchenCount = null,
  canEnterManagement = true,
  planSummary = null,
  quotaSummary = null,
  staffList = [],
  staffRecord = null,
  attendance = [],
  onSaveSubdoc,
  onDeleteSubdoc,
  onUpdateProduct,
  onRingKitchenBell,
  onGoPos,
  onExitKitchenToManagement,
  onOpenPricing,
  onOpenSettings,
  onOpenWhatsNew,
  onOpenFeedback,
  onInstallPwa,
  onSignOut,
  onOpenTour,
  onLogAudit,
  onToast,
}) {
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState('tickets'); // 'tickets' | 'items'
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [stationFilter, setStationFilter] = useState('all');
  const [oosDrawerOpen, setOosDrawerOpen] = useState(false);
  const [oosQuery, setOosQuery] = useState('');
  const [busyProductId, setBusyProductId] = useState('');
  const [ringingTicketId, setRingingTicketId] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      const v = localStorage.getItem('fdl_kitchen_sound');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyTicketId, setBusyTicketId] = useState('');
  const [busyGroupKey, setBusyGroupKey] = useState('');
  const [printTicket, setPrintTicket] = useState(null);
  const [confirmCancelTicket, setConfirmCancelTicket] = useState(null);
  const [newTicketIds, setNewTicketIds] = useState(() => new Set());
  const [shiftDrawerOpen, setShiftDrawerOpen] = useState(false);
  const [confirmEndShift, setConfirmEndShift] = useState(false);
  const [shiftBusy, setShiftBusy] = useState(false);

  const shiftStorageKey = useMemo(
    () => `fdl_kitchen_active_shift_${workspace?.id || workspace?.wsId || 'default'}`,
    [workspace?.id, workspace?.wsId]
  );

  const [localKitchenShift, setLocalKitchenShift] = useState(() => {
    try {
      const raw = localStorage.getItem(shiftStorageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.date === getTodayKey() && parsed.status === 'working' && !parsed.checkOut) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });

  const shiftTemplates = useMemo(
    () => normalizeShiftTemplates(workspace?.shiftTemplates),
    [workspace?.shiftTemplates]
  );

  const activeStaffList = useMemo(
    () => (staffList || []).filter((e) => e && !isSoftDeletedRecord(e) && e.status !== 'inactive'),
    [staffList]
  );

  const staffOptions = useMemo(() => {
    const opts = activeStaffList.map((s) => ({
      value: s.id,
      label: s.role ? `${s.name || s.id} (${s.role})` : s.name || s.id,
    }));
    if (staffRecord?.id && !opts.some((o) => o.value === staffRecord.id)) {
      opts.unshift({
        value: staffRecord.id,
        label: staffRecord.name || staffRecord.id,
      });
    }
    if (opts.length === 0) {
      const fallbackName =
        user?.displayName ||
        (user?.email && !/@phone\.filedilam\.vn$/i.test(user.email) ? user.email.split('@')[0] : '') ||
        'Nhân viên Bếp';
      opts.push({ value: 'KITCHEN_STAFF', label: fallbackName });
    }
    return opts;
  }, [activeStaffList, staffRecord, user?.displayName, user?.email]);

  const defaultStaffId = useMemo(() => {
    if (staffRecord?.id) return staffRecord.id;
    const kitchenStaff = activeStaffList.find(
      (s) => s.systemRoleId === 'kitchen' || s.defaultPortal === 'kitchen'
    );
    return kitchenStaff?.id || staffOptions[0]?.value || 'KITCHEN_STAFF';
  }, [staffRecord?.id, activeStaffList, staffOptions]);

  const [shiftForm, setShiftForm] = useState({
    shiftSlot: '',
    staffId: '',
  });

  const activeKitchenShift = useMemo(() => {
    const todayIso = getTodayKey();
    const list = (attendance || []).filter(
      (a) =>
        a &&
        !isSoftDeletedRecord(a) &&
        a.status === 'working' &&
        !a.checkOut &&
        (a.source === 'kitchen' || Boolean(a.kitchenShiftSlot)) &&
        (!a.date || a.date === todayIso)
    );
    if (list.length > 0) {
      if (staffRecord?.id) {
        const matched = list.find((a) => a.staffId === staffRecord.id);
        if (matched) return matched;
      }
      return list[0];
    }
    if (
      localKitchenShift &&
      localKitchenShift.status === 'working' &&
      !localKitchenShift.checkOut &&
      (!localKitchenShift.date || localKitchenShift.date === todayIso)
    ) {
      return localKitchenShift;
    }
    return null;
  }, [attendance, staffRecord?.id, localKitchenShift]);

  const seenPendingIdsRef = useRef(null);
  const newTicketTimersRef = useRef(new Map());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      newTicketTimersRef.current.forEach((t) => clearTimeout(t));
      newTicketTimersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('fdl_kitchen_sound', soundEnabled ? '1' : '0');
    } catch {}
  }, [soundEnabled]);

  useEffect(() => {
    const pendingTickets = (kitchenTickets || []).filter(
      (t) => t && !isSoftDeletedRecord(t) && (t.status || 'pending') === 'pending' && t.id
    );
    if (seenPendingIdsRef.current === null) {
      seenPendingIdsRef.current = new Set(pendingTickets.map((t) => t.id));
      return;
    }
    const newlyArrived = [];
    pendingTickets.forEach((t) => {
      if (!seenPendingIdsRef.current.has(t.id)) {
        seenPendingIdsRef.current.add(t.id);
        newlyArrived.push(t);
      }
    });
    if (newlyArrived.length > 0) {
      setNewTicketIds((prev) => {
        const next = new Set(prev);
        newlyArrived.forEach((t) => next.add(t.id));
        return next;
      });
      newlyArrived.forEach((t) => {
        if (newTicketTimersRef.current.has(t.id)) {
          clearTimeout(newTicketTimersRef.current.get(t.id));
        }
        const timeoutId = setTimeout(() => {
          setNewTicketIds((prev) => {
            if (!prev.has(t.id)) return prev;
            const next = new Set(prev);
            next.delete(t.id);
            return next;
          });
          newTicketTimersRef.current.delete(t.id);
        }, 4000);
        newTicketTimersRef.current.set(t.id, timeoutId);
      });
    }
    if (newlyArrived.length > 0 && soundEnabled) {
      playPosSuccessChime();
      try {
        if (
          typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          typeof window.SpeechSynthesisUtterance === 'function'
        ) {
          const synth = window.speechSynthesis;
          const firstTable =
            newlyArrived.length === 1 ? String(newlyArrived[0]?.tableName || '').trim() : '';
          const speechText =
            firstTable && firstTable.toLowerCase() !== 'tại quầy'
              ? `Có đơn mới, ${firstTable}`
              : 'Có đơn mới';
          const utterance = new window.SpeechSynthesisUtterance(speechText);
          utterance.lang = 'vi-VN';
          utterance.rate = 1;
          const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
          const viVoice = voices.find((v) => /^vi(-|_|$)/i.test(String(v?.lang || '')));
          if (viVoice) utterance.voice = viVoice;
          synth.cancel?.();
          synth.speak(utterance);
        }
      } catch {}
    }
  }, [kitchenTickets, soundEnabled]);

  const activeTickets = useMemo(
    () => (kitchenTickets || []).filter((t) => t && !isSoftDeletedRecord(t)),
    [kitchenTickets]
  );

  const kpis = useMemo(() => {
    let pending = 0;
    let preparing = 0;
    let ready = 0;
    let served = 0;
    let servedTotal = 0;
    activeTickets.forEach((t) => {
      const st = String(t.status || 'pending').toLowerCase();
      if (st === 'pending') pending += 1;
      else if (st === 'preparing') preparing += 1;
      else if (st === 'ready') ready += 1;
      else if (st === 'served') {
        servedTotal += 1;
        if (isTodayTicket(t, nowMs)) served += 1;
      }
    });
    return { pending, preparing, ready, served, servedTotal };
  }, [activeTickets, nowMs]);

  const filteredTickets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source =
      statusFilter === 'cancelled'
        ? (kitchenTickets || []).filter((t) => t && isSoftDeletedRecord(t))
        : activeTickets;

    return source
      .map((t) => {
        const items = Array.isArray(t.items) ? t.items : [];
        const stationItems =
          stationFilter === 'all'
            ? items
            : stationFilter === 'kitchen' || stationFilter === 'bar'
            ? items.filter((it) => resolveItemStation(it) === stationFilter)
            : items.filter((it) => resolveDetailedKitchenStation(it) === stationFilter);
        const stationSplits = splitTicketByStations({ ...t, items: stationItems });
        return { ...t, _visibleItems: stationItems, _stationSplits: stationSplits };
      })
      .filter((t) => {
        if (stationFilter !== 'all' && t._visibleItems.length === 0) return false;
        const st = isSoftDeletedRecord(t) ? 'cancelled' : String(t.status || 'pending').toLowerCase();
        if (statusFilter === 'ACTIVE') {
          if (!['pending', 'preparing', 'ready'].includes(st)) return false;
        } else if (statusFilter !== 'ALL' && statusFilter !== 'cancelled') {
          if (st !== statusFilter) return false;
        }
        if (!q) return true;
        return (
          String(t.id || '').toLowerCase().includes(q) ||
          String(t.tableName || '').toLowerCase().includes(q) ||
          String(t.orderRef || '').toLowerCase().includes(q) ||
          String(t.cashierName || '').toLowerCase().includes(q) ||
          t._visibleItems.some((it) => String(it?.name || '').toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (Number(a.createdAtMs) || 0) - (Number(b.createdAtMs) || 0));
  }, [kitchenTickets, activeTickets, statusFilter, stationFilter, query]);

  const kitchenStamp = useMemo(() => {
    if (!activeKitchenShift) return {};
    const staffName = String(activeKitchenShift.staffName || '').trim().slice(0, 150);
    const shiftSlot = String(activeKitchenShift.kitchenShiftSlot || '').trim().slice(0, 120);
    return {
      ...(staffName ? { kitchenStaffName: staffName } : {}),
      ...(shiftSlot ? { kitchenShiftSlot: shiftSlot } : {}),
    };
  }, [activeKitchenShift]);

  const openStartShiftDrawer = () => {
    setShiftForm({
      shiftSlot: shiftTemplates[0]?.label || shiftTemplates[0]?.name || 'Ca Sáng',
      staffId: defaultStaffId,
    });
    setShiftDrawerOpen(true);
  };

  const handleConfirmStartShift = async (e) => {
    e.preventDefault();
    if (shiftBusy) return;
    setShiftBusy(true);
    try {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const todayIso = getTodayKey();
      const dateStr = `${todayIso.slice(8, 10)}/${todayIso.slice(5, 7)}/${todayIso.slice(0, 4)}`;
      const selectedStaff =
        activeStaffList.find((s) => s.id === shiftForm.staffId) ||
        (staffRecord && staffRecord.id === shiftForm.staffId ? staffRecord : null);
      const selectedOption = staffOptions.find((o) => o.value === shiftForm.staffId);
      const staffName =
        selectedStaff?.name ||
        selectedOption?.label ||
        user?.displayName ||
        (user?.email && !/@phone\.filedilam\.vn$/i.test(user.email) ? user.email.split('@')[0] : '') ||
        'Nhân viên Bếp';
      const staffId = selectedStaff?.id || shiftForm.staffId || 'KITCHEN_STAFF';
      const shiftSlot =
        shiftForm.shiftSlot || shiftTemplates[0]?.label || shiftTemplates[0]?.name || 'Ca Sáng';
      const attId = generateRecordId('ATT');
      const attRecord = {
        id: attId,
        isDemo: false,
        active: true,
        source: 'kitchen',
        staffId,
        staffName: String(staffName).slice(0, 150),
        kitchenShiftSlot: String(shiftSlot).slice(0, 120),
        date: todayIso,
        dateStr,
        checkIn: hhmm,
        checkOut: '',
        hours: 0,
        otHours: 0,
        note: `Vào ca Bếp: ${shiftSlot}`,
        status: 'working',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      if (typeof onSaveSubdoc === 'function') {
        await onSaveSubdoc('attendance', attRecord);
      }
      setLocalKitchenShift(attRecord);
      try {
        localStorage.setItem(shiftStorageKey, JSON.stringify(attRecord));
      } catch {}
      setShiftDrawerOpen(false);
      onLogAudit?.('CREATE', 'Bếp / Bar', `Vào ca bếp ${attId}: ${staffName} (${shiftSlot})`);
      onToast?.(`Đã vào ca bếp: ${staffName} • ${shiftSlot}`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể ghi nhận vào ca bếp.'), 'error');
    } finally {
      setShiftBusy(false);
    }
  };

  const handleConfirmEndShift = async () => {
    if (!activeKitchenShift || shiftBusy) return;
    setConfirmEndShift(false);
    setShiftBusy(true);
    try {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const hours = Math.max(0.5, computeAttendanceHours(activeKitchenShift.checkIn || hhmm, hhmm));
      const autoOt =
        hours > 8 ? Math.round((hours - 8) * 10) / 10 : Number(activeKitchenShift.otHours) || 0;
      const closedRecord = {
        ...activeKitchenShift,
        checkOut: hhmm,
        hours,
        otHours: autoOt,
        status: 'checked_out',
        updatedAtMs: Date.now(),
      };
      if (typeof onSaveSubdoc === 'function') {
        await onSaveSubdoc('attendance', closedRecord);
      }
      setLocalKitchenShift(null);
      try {
        localStorage.removeItem(shiftStorageKey);
      } catch {}
      onLogAudit?.(
        'UPDATE',
        'Bếp / Bar',
        `Ra ca bếp ${activeKitchenShift.id || ''}: ${activeKitchenShift.staffName || ''} (${hours}h)`
      );
      onToast?.(`Đã ra ca bếp (${hours}h).`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể ghi nhận ra ca bếp.'), 'error');
    } finally {
      setShiftBusy(false);
    }
  };

  const handleAdvanceStatus = async (ticket) => {
    if (!ticket?.id || busyTicketId) return;
    const currentStatus = String(ticket.status || 'pending').toLowerCase();
    const nextStatus = getNextKitchenTicketStatus(currentStatus);
    if (!nextStatus) return;

    setBusyTicketId(ticket.id);
    try {
      const nextItems = (ticket.items || []).map((it) => ({
        ...it,
        itemStatus:
          nextStatus === 'ready' || nextStatus === 'served'
            ? 'ready'
            : nextStatus === 'preparing' && it.itemStatus === 'pending'
            ? 'preparing'
            : it.itemStatus || 'pending',
      }));
      const { _visibleItems: _omit, _stationSplits: _omitSplits, ...cleanTicket } = ticket;
      const sanitizedPayload = sanitizeKitchenTicketPayload({
        ...cleanTicket,
        ...kitchenStamp,
        status: nextStatus,
        items: nextItems,
        updatedAtMs: Date.now(),
      });
      await onSaveSubdoc?.('kitchen_tickets', sanitizedPayload);
      onLogAudit?.(
        'UPDATE',
        'Bếp / Bar',
        `Phiếu ${ticket.id} (${ticket.tableName || 'Tại quầy'}) chuyển sang ${STATUS_META[nextStatus]?.label || nextStatus}`
      );
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể cập nhật trạng thái phiếu bếp.'), 'error');
    } finally {
      setBusyTicketId('');
    }
  };

  const handleToggleItemStatus = async (ticket, itemIdx) => {
    if (!ticket?.id || busyTicketId || isSoftDeletedRecord(ticket)) return;
    const items = Array.isArray(ticket.items) ? ticket.items : [];
    const targetItem = ticket._visibleItems?.[itemIdx] || items[itemIdx];
    if (!targetItem) return;

    const targetKey = targetItem.cartKey || targetItem.id || targetItem.name;
    const nextItemStatus = targetItem.itemStatus === 'ready' ? 'pending' : 'ready';
    const nextItems = items.map((it) => {
      const k = it.cartKey || it.id || it.name;
      if (k !== targetKey) return it;
      return { ...it, itemStatus: nextItemStatus };
    });

    const allDone = nextItems.length > 0 && nextItems.every((it) => it.itemStatus === 'ready');
    const anyDone = nextItems.some((it) => it.itemStatus === 'ready');
    const nextTicketStatus =
      ticket.status === 'served'
        ? 'served'
        : allDone
        ? 'ready'
        : anyDone && ticket.status === 'pending'
        ? 'preparing'
        : ticket.status || 'pending';

    setBusyTicketId(ticket.id);
    try {
      const { _visibleItems: _omit, _stationSplits: _omitSplits, ...cleanTicket } = ticket;
      const sanitizedPayload = sanitizeKitchenTicketPayload({
        ...cleanTicket,
        ...kitchenStamp,
        status: nextTicketStatus,
        items: nextItems,
        updatedAtMs: Date.now(),
      });
      await onSaveSubdoc?.('kitchen_tickets', sanitizedPayload);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể cập nhật trạng thái món.'), 'error');
    } finally {
      setBusyTicketId('');
    }
  };

  const handleMarkGroupItemsDone = async (grp) => {
    if (!grp || busyGroupKey || busyTicketId) return;
    const byTicketId = new Map();
    (grp.occurrences || []).forEach((occ) => {
      const t = occ?.ticket;
      if (!t?.id || isSoftDeletedRecord(t)) return;
      if (!byTicketId.has(t.id)) {
        byTicketId.set(t.id, { ticket: t, keys: new Set() });
      }
      const targetItem = t._visibleItems?.[occ.itemIndex] || t.items?.[occ.itemIndex];
      const k = targetItem?.cartKey || targetItem?.id || targetItem?.name || grp.name;
      if (k) byTicketId.get(t.id).keys.add(k);
    });
    if (byTicketId.size === 0) return;

    setBusyGroupKey(grp.key);
    try {
      for (const { ticket, keys } of byTicketId.values()) {
        const items = Array.isArray(ticket.items) ? ticket.items : [];
        const nextItems = items.map((it) => {
          const k = it.cartKey || it.id || it.name;
          if (!keys.has(k)) return it;
          return { ...it, itemStatus: 'ready' };
        });
        const allDone = nextItems.length > 0 && nextItems.every((it) => it.itemStatus === 'ready');
        const nextTicketStatus =
          ticket.status === 'served'
            ? 'served'
            : allDone
            ? 'ready'
            : ticket.status === 'pending'
            ? 'preparing'
            : ticket.status || 'pending';
        const { _visibleItems: _omit, _stationSplits: _omitSplits, ...cleanTicket } = ticket;
        const sanitizedPayload = sanitizeKitchenTicketPayload({
          ...cleanTicket,
          ...kitchenStamp,
          status: nextTicketStatus,
          items: nextItems,
          updatedAtMs: Date.now(),
        });
        await onSaveSubdoc?.('kitchen_tickets', sanitizedPayload);
      }
      onLogAudit?.('UPDATE', 'Bếp / Bar', `Xong hết món "${grp.name}" (${grp.totalQty} phần)`);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể đánh dấu xong món.'), 'error');
    } finally {
      setBusyGroupKey('');
    }
  };

  const handleConfirmCancelTicket = async () => {
    const target = confirmCancelTicket;
    setConfirmCancelTicket(null);
    if (!target?.id) return;
    setBusyTicketId(target.id);
    try {
      await onDeleteSubdoc?.('kitchen_tickets', target.id, { softArchive: true });
      onLogAudit?.(
        'CANCEL',
        'Bếp / Bar',
        `Hủy phiếu bếp ${target.id} (${target.tableName || 'Tại quầy'})`
      );
      onToast?.(`Đã hủy phiếu bếp ${target.id}.`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể hủy phiếu bếp.'), 'error');
    } finally {
      setBusyTicketId('');
    }
  };

  const groupedItemsList = useMemo(() => {
    const map = new Map();
    filteredTickets.forEach((ticket) => {
      if (isSoftDeletedRecord(ticket)) return;
      const st = String(ticket.status || 'pending').toLowerCase();
      if (statusFilter === 'ACTIVE' && st !== 'pending' && st !== 'preparing' && st !== 'ready') return;
      (ticket._visibleItems || []).forEach((it, idx) => {
        if (it.itemStatus === 'ready' && statusFilter === 'ACTIVE') return;
        const key = `${String(it.name || '').trim().toLowerCase()}||${String(it.variantName || '').trim().toLowerCase()}||${String(it.note || '').trim().toLowerCase()}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            name: it.name || 'Món',
            variantName: it.variantName || '',
            note: it.note || '',
            totalQty: 0,
            occurrences: [],
          });
        }
        const entry = map.get(key);
        entry.totalQty += Number(it.qty) || 1;
        entry.occurrences.push({
          ticket,
          itemIndex: idx,
          qty: Number(it.qty) || 1,
          tableName: ticket.tableName || 'Tại quầy',
          variantName: it.variantName || '',
          optionSummary: it.optionSummary || '',
          note: it.note || '',
          itemStatus: it.itemStatus || 'pending',
        });
      });
    });
    return Array.from(map.values()).sort((a, b) => b.totalQty - a.totalQty);
  }, [filteredTickets, statusFilter]);

  const liveClockStr = formatTimeHms(nowMs);

  const sellableProducts = useMemo(
    () =>
      (products || []).filter((p) => {
        if (!p || isSoftDeletedRecord(p)) return false;
        const idStr = String(p.id || '').toUpperCase();
        if (p.isMaterial || p.isSemiFinished || idStr.startsWith('MAT-') || idStr.startsWith('SEM-')) {
          return false;
        }
        return true;
      }),
    [products]
  );

  const todayIso = getTodayKey();
  const [capDraftById, setCapDraftById] = useState({});

  const getProductAvailabilityState = (p) => {
    return computeEffectiveProductAvailability(p, todayIso).availabilityStatus;
  };

  const outOfStockCount = useMemo(
    () => sellableProducts.filter((p) => getProductAvailabilityState(p) !== 'available').length,
    [sellableProducts, todayIso]
  );

  const filteredOosProducts = useMemo(() => {
    const q = oosQuery.trim().toLowerCase();
    const list = !q
      ? sellableProducts
      : sellableProducts.filter(
          (p) =>
            String(p.name || '').toLowerCase().includes(q) ||
            String(p.displayName || '').toLowerCase().includes(q) ||
            String(p.id || '').toLowerCase().includes(q)
        );
    return [...list].sort(
      (a, b) =>
        Number(getProductAvailabilityState(b) !== 'available') -
        Number(getProductAvailabilityState(a) !== 'available')
    );
  }, [sellableProducts, oosQuery, todayIso]);

  const handleSaveProductDailyCap = async (prod, rawCap) => {
    if (!prod?.id || busyProductId) return;
    const nextCap = Math.max(0, Math.floor(Number(rawCap) || 0));
    const currentCap = Math.max(0, Math.floor(Number(prod.dailyCap) || 0));
    if (nextCap === currentCap) return;
    setBusyProductId(prod.id);
    try {
      const av = computeEffectiveProductAvailability({ ...prod, dailyCap: nextCap }, todayIso);
      const nextProduct = {
        ...prod,
        dailyCap: nextCap,
        availabilityStatus: av.availabilityStatus,
        isOutOfStock: av.isOutOfStock,
        updatedAtMs: Date.now(),
      };
      if (typeof onUpdateProduct === 'function') {
        await onUpdateProduct(nextProduct);
      } else {
        await onSaveSubdoc?.('products', nextProduct);
      }
      onLogAudit?.(
        'UPDATE',
        'Bếp / Bar',
        `Cập nhật giới hạn ngày "${prod.displayName || prod.name}" (${prod.id}): ${
          nextCap > 0 ? `${nextCap} món/ngày` : 'Không giới hạn'
        }`
      );
      onToast?.(
        nextCap > 0
          ? `Đã đặt giới hạn ${nextCap} món/ngày cho "${prod.displayName || prod.name}"`
          : `Đã bỏ giới hạn ngày cho "${prod.displayName || prod.name}"`,
        'success'
      );
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu giới hạn bán/ngày.'), 'error');
    } finally {
      setBusyProductId('');
    }
  };

  const handleSetProductAvailability = async (prod, nextState) => {
    if (!prod?.id || busyProductId) return;
    if (getProductAvailabilityState(prod) === nextState) return;
    const nextOos = nextState === 'out_of_stock';
    const av = computeEffectiveProductAvailability(prod, todayIso);
    const shouldResetSoldForReopen =
      nextState === 'available' && av.isCapReached && av.dailyCap > 0;
    setBusyProductId(prod.id);
    try {
      const nextProduct = {
        ...prod,
        availabilityStatus: nextState,
        isOutOfStock: nextOos,
        ...(shouldResetSoldForReopen ? { dailySoldCount: 0, dailySoldDate: todayIso } : {}),
        updatedAtMs: Date.now(),
      };
      if (typeof onUpdateProduct === 'function') {
        await onUpdateProduct(nextProduct);
      } else {
        await onSaveSubdoc?.('products', nextProduct);
      }
      const stateLabel =
        nextState === 'out_of_stock'
          ? 'Hết món'
          : nextState === 'off_online'
          ? 'Tắt QR/Online'
          : 'Đang bán';
      onLogAudit?.(
        'UPDATE',
        'Bếp / Bar',
        `Cập nhật "${prod.displayName || prod.name}" (${prod.id}): ${stateLabel}`
      );
      onToast?.(
        `Đã chuyển "${prod.displayName || prod.name}" sang ${stateLabel}`,
        'success'
      );
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể cập nhật trạng thái món.'), 'error');
    } finally {
      setBusyProductId('');
    }
  };

  const handleRingBell = async (ticket) => {
    if (!ticket?.id || ringingTicketId) return;
    setRingingTicketId(ticket.id);
    try {
      if (typeof onRingKitchenBell === 'function') {
        await onRingKitchenBell(ticket);
      } else {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('fdl_kitchen_bell');
          ch.postMessage({
            ticketId: ticket.id,
            tableName: ticket.tableName || 'Tại quầy',
            ts: Date.now(),
          });
          ch.close?.();
        }
        onLogAudit?.(
          'KITCHEN_BELL',
          'Bếp / Bar',
          `Gọi bưng món: ${ticket.tableName || 'Tại quầy'} (${ticket.id})`
        );
      }
      onToast?.(`Đã bấm chuông gọi bưng món: ${ticket.tableName || ticket.id}`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể gửi chuông gọi bưng món.'), 'error');
    } finally {
      setRingingTicketId('');
    }
  };

  const kanbanGroups = useMemo(() => {
    const pending = [];
    const preparing = [];
    const ready = [];
    const others = [];
    filteredTickets.forEach((t) => {
      const isCancelled = isSoftDeletedRecord(t);
      const st = isCancelled ? 'cancelled' : String(t.status || 'pending').toLowerCase();
      if (st === 'pending') pending.push(t);
      else if (st === 'preparing') preparing.push(t);
      else if (st === 'ready') ready.push(t);
      else others.push(t);
    });
    return { pending, preparing, ready, others };
  }, [filteredTickets]);

  const renderDesktopTicketCard = (ticket, { showStatusBadge = true } = {}) => {
    const isCancelled = isSoftDeletedRecord(ticket);
    const stKey = isCancelled ? 'cancelled' : String(ticket.status || 'pending').toLowerCase();
    const meta = STATUS_META[stKey] || STATUS_META.pending;
    const visibleItems = ticket._visibleItems || [];
    const stationSplits = Array.isArray(ticket._stationSplits) ? ticket._stationSplits : [];
    const createdMs = resolveTimestampMs(ticket.createdAtMs || ticket.createdAt);
    const elapsed = formatElapsedMinutes(createdMs, nowMs);
    const elapsedMins =
      !isCancelled && (stKey === 'pending' || stKey === 'preparing') && createdMs > 0
        ? Math.floor((nowMs - createdMs) / 60000)
        : 0;
    const isUrgentOverdue = elapsedMins > 12;
    const isWarningOverdue = !isUrgentOverdue && elapsedMins > 7;
    const overdueBadgeLabel =
      elapsedMins > 15
        ? 'Quá 15p'
        : isUrgentOverdue
        ? 'Quá 12p'
        : isWarningOverdue
        ? 'Chờ > 7p'
        : '';
    const timeLabel = formatTimeHm(ticket.createdAtMs || ticket.createdAt);
    const totalDishQty = visibleItems.reduce((s, it) => s + (Number(it.qty) || 0), 0);
    const isNewTicket =
      newTicketIds.has(ticket.id) ||
      (stKey === 'pending' && Number(ticket.createdAtMs) > 0 && nowMs - Number(ticket.createdAtMs) <= 8000);
    const canRingBell = !isCancelled && (stKey === 'preparing' || stKey === 'ready');
    const originBadge = resolveFnbServiceBadge(ticket);
    const originTone = SERVICE_BADGE_TONE_CLASSES[originBadge.type] || SERVICE_BADGE_TONE_CLASSES.dine_in;

    return (
      <div
        key={ticket.id}
        className={`rounded-xl border border-slate-200 bg-white flex flex-col overflow-hidden ${
          isUrgentOverdue
            ? 'border-l-2 border-l-rose-500'
            : isWarningOverdue
            ? 'border-l-2 border-l-amber-500'
            : isNewTicket
            ? 'fdl-kds-new ring-1 ring-[var(--fdl-primary-border)]'
            : ''
        }`}
      >
        <div className="px-4 py-3 border-b border-slate-100 bg-white flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${originTone.box}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${originTone.dot}`} />
                <span>{originBadge.label}</span>
              </span>
              <span className="font-mono text-xs font-semibold text-slate-700">{ticket.id}</span>
              {overdueBadgeLabel && (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                    isUrgentOverdue ? 'text-rose-600' : 'text-amber-700'
                  }`}
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>{overdueBadgeLabel}</span>
                </span>
              )}
            </div>
            {stationSplits.length > 0 && (
              <div className="mt-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap">
                {stationSplits.map((sp) => (
                  <span
                    key={`${ticket.id}-st-${sp.stationId}`}
                    className="px-1.5 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[11px] font-medium text-slate-700 shrink-0"
                  >
                    {sp.stationLabel} ({sp.items.reduce((s, it) => s + (Number(it.qty) || 1), 0)})
                  </span>
                ))}
              </div>
            )}
            <div className="mt-1 flex items-center gap-2 flex-wrap text-[11px] font-light text-slate-900 tabular-nums">
              {timeLabel && (
                <span className="inline-flex items-center gap-1">
                  <Clock
                    className={`w-3 h-3 ${
                      isUrgentOverdue ? 'text-rose-600' : isWarningOverdue ? 'text-amber-700' : 'text-slate-500'
                    }`}
                  />
                  <span>{timeLabel}</span>
                </span>
              )}
              {elapsed && (
                <span
                  className={
                    isUrgentOverdue
                      ? 'font-semibold text-rose-600'
                      : isWarningOverdue
                      ? 'font-semibold text-amber-700'
                      : ''
                  }
                >
                  • {elapsed}
                </span>
              )}
              {ticket.cashierName && <span>• {ticket.cashierName}</span>}
              {ticket.kitchenStaffName && (
                <span>
                  • Bếp: {ticket.kitchenStaffName}
                  {ticket.kitchenShiftSlot ? ` (${ticket.kitchenShiftSlot})` : ''}
                </span>
              )}
            </div>
          </div>
          {showStatusBadge && (
            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${meta.textClass}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
              <span>{meta.label}</span>
            </span>
          )}
        </div>

        <div className="divide-y divide-slate-100 px-4">
          {visibleItems.map((it, idx) => {
            const isDone = it.itemStatus === 'ready';
            const modLine = [it.variantName, it.optionSummary].filter(Boolean).join(' • ');
            return (
              <button
                key={`${ticket.id}-it-${idx}`}
                type="button"
                disabled={isCancelled || busyTicketId === ticket.id}
                onClick={() => handleToggleItemStatus(ticket, idx)}
                className="w-full py-2.5 flex items-start justify-between gap-2.5 text-left hover:bg-slate-50/70 transition disabled:cursor-default"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className={`font-mono text-xs font-bold shrink-0 tabular-nums ${
                      isDone ? 'text-slate-400' : 'text-[var(--fdl-primary-text)]'
                    }`}
                  >
                    {it.qty || 1}×
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-semibold leading-snug ${
                        isDone ? 'line-through text-slate-500' : 'text-slate-900'
                      }`}
                    >
                      {it.name}
                    </div>
                    {modLine && <div className="text-[11px] font-light text-slate-900 mt-0.5">{modLine}</div>}
                    {it.note && (
                      <div className="text-[11px] italic font-medium text-amber-700 mt-0.5">* {it.note}</div>
                    )}
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded border inline-flex items-center justify-center shrink-0 mt-0.5 ${
                    isDone
                      ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary)] text-white'
                      : 'border-slate-300 bg-white text-transparent'
                  }`}
                >
                  <Check className="w-3 h-3" />
                </span>
              </button>
            );
          })}
        </div>

        {ticket.note && (
          <div className="mx-4 my-2 border-l-2 border-amber-500 pl-2.5 py-0.5 text-[11px] text-slate-900">
            Ghi chú bàn: {ticket.note}
          </div>
        )}

        <div className="mt-auto px-4 py-2.5 border-t border-slate-100 bg-slate-50/40 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const splitMatch =
                  stationFilter !== 'all'
                    ? stationSplits.find((s) => s.stationId === stationFilter)?.ticket
                    : null;
                setPrintTicket(splitMatch || { ...ticket, items: visibleItems });
              }}
              title="In phiếu bếp"
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>In phiếu bếp</span>
            </button>
            {canRingBell && (
              <button
                type="button"
                disabled={ringingTicketId === ticket.id}
                onClick={() => handleRingBell(ticket)}
                title="Gọi bưng món"
                aria-label="Gọi bưng món"
                className="h-8 px-2.5 rounded-lg border border-amber-200 bg-white hover:bg-amber-50 text-xs font-semibold text-amber-700 inline-flex items-center gap-1 transition disabled:opacity-50"
              >
                <Bell className="w-3.5 h-3.5 shrink-0" />
                <span>Gọi bưng</span>
              </button>
            )}
            {!isCancelled && (
              <button
                type="button"
                onClick={() => setConfirmCancelTicket(ticket)}
                title="Hủy phiếu bếp"
                aria-label={`Hủy phiếu ${ticket.id}`}
                className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 inline-flex items-center justify-center transition"
              >
                <Ban className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!isCancelled && meta.actionLabel ? (
            <button
              type="button"
              disabled={busyTicketId === ticket.id}
              onClick={() => handleAdvanceStatus(ticket)}
              className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{meta.actionLabel}</span>
            </button>
          ) : (
            <span className="text-[11px] font-light text-slate-900 tabular-nums">{totalDishQty} món</span>
          )}
        </div>
      </div>
    );
  };

  const displayShopName =
    String(resolvedShopName || '').trim() ||
    shopBrand?.shopName ||
    workspace?.shopName ||
    workspace?.name ||
    preset?.defaultShopName ||
    'Bếp / Bar';

  const unifiedShopSubtitle =
    shopBrand?.tagline ||
    workspace?.tagline ||
    preset?.shortDesc ||
    preset?.name ||
    'Quản lý bán hàng, kho và tài chính';

  const roleLabel =
    roleMode === 'owner'
      ? preset?.ownerTitle || 'Chủ cửa hàng'
      : roleMode === 'manager'
      ? 'Quản lý'
      : roleMode === 'kitchen'
      ? 'Bếp / Pha chế'
      : 'Thu ngân';

  const cleanIdentity = formatUserIdentity(user?.email);
  const displayName = user?.displayName || cleanIdentity || roleLabel;
  const avatarInitials = (() => {
    const words = String(displayName || cleanIdentity || roleLabel || 'U')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length >= 2) {
      return `${words[0][0] || ''}${words[words.length - 1][0] || ''}`.toUpperCase();
    }
    return (words[0] || 'U').slice(0, 2).toUpperCase();
  })();

  const pendingKitchenBadge =
    typeof activePendingKitchenCount === 'number'
      ? activePendingKitchenCount
      : kpis.pending + kpis.preparing;

  const canEnterManagementResolved =
    Boolean(canEnterManagement) &&
    roleMode !== 'kitchen' &&
    typeof onExitKitchenToManagement === 'function';
  const canAccessPosPortal =
    roleMode !== 'kitchen' && typeof onGoPos === 'function';
  const canAccessKitchenPortal = Boolean(
    enableKitchenFlow &&
      (roleMode === 'owner' ||
        roleMode === 'kitchen' ||
        hasPermission(roleMode, 'view_kitchen', rolePermissions))
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Top Header (h-12): Shop Info + Single Live Dot | Kitchen Actions + AccountPopover */}
      <header className="h-12 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={shopBrand?.logoUrl || '/assets/logo.jpg'}
            alt={displayShopName}
            className="w-7 h-7 rounded-md object-cover border border-slate-200/80 shrink-0"
          />
          <div className="min-w-0 leading-tight max-w-[170px] sm:max-w-[280px]">
            <h1 className="text-[13px] font-semibold tracking-tight text-slate-900 truncate">
              {displayShopName}
            </h1>
            {unifiedShopSubtitle && (
              <div className="text-[11px] font-light text-slate-900 truncate">
                {unifiedShopSubtitle}
              </div>
            )}
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 pl-2.5 ml-1 border-l border-slate-200 text-[11px] font-semibold text-slate-700 tabular-nums shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] animate-pulse" />
            <span className="font-mono">Live {liveClockStr}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setOosDrawerOpen(true)}
            className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
              outOfStockCount > 0
                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100/70'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${outOfStockCount > 0 ? 'text-rose-600' : 'text-slate-500'}`} />
            <span>Báo hết món{outOfStockCount > 0 ? ` (${outOfStockCount})` : ''}</span>
          </button>

          {activeKitchenShift ? (
            <button
              type="button"
              data-tour="kitchen-shift"
              disabled={shiftBusy}
              onClick={() => setConfirmEndShift(true)}
              title={`Đang trong ca: ${activeKitchenShift.staffName || ''} • ${activeKitchenShift.kitchenShiftSlot || ''}`}
              className="h-8 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] hover:opacity-90 text-xs font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline max-w-[140px] truncate">
                {activeKitchenShift.staffName} • {activeKitchenShift.kitchenShiftSlot}
              </span>
              <span className="border-l border-[var(--fdl-primary-border)] pl-1.5 font-bold">
                Ra ca
              </span>
            </button>
          ) : (
            <button
              type="button"
              data-tour="kitchen-shift"
              disabled={shiftBusy}
              onClick={openStartShiftDrawer}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
              <span>Vào ca</span>
            </button>
          )}

          <button
            type="button"
            data-tour="kitchen-sound"
            onClick={() => setSoundEnabled((v) => !v)}
            title={soundEnabled ? 'Đang bật chuông báo món mới' : 'Đang tắt chuông báo'}
            aria-label="Bật tắt chuông báo bếp"
            className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center transition shrink-0 ${
              soundEnabled
                ? 'border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {user ? (
            <AccountPopover
              user={user}
              displayName={displayName}
              cleanIdentity={cleanIdentity}
              avatarInitials={avatarInitials}
              planSummary={planSummary}
              quotaSummary={quotaSummary}
              planLabel={planSummary?.topbarLabel || ''}
              trialState={planSummary?.trialState || null}
              quotaItems={quotaSummary?.items || null}
              roleMode={roleMode}
              roleLabel={roleLabel}
              activePortal="kitchen"
              canEnterManagement={canEnterManagementResolved}
              canAccessPos={canAccessPosPortal}
              canAccessKitchen={canAccessKitchenPortal}
              pendingKitchenCount={pendingKitchenBadge}
              onGoManagement={() => onExitKitchenToManagement?.()}
              onGoPos={() => onGoPos?.()}
              onGoKitchen={() => {}}
              onOpenPricing={onOpenPricing}
              onOpenSettings={onOpenSettings}
              onOpenWhatsNew={onOpenWhatsNew}
              onOpenFeedback={onOpenFeedback}
              onInstallPwa={onInstallPwa}
              onSignOut={onSignOut}
              compactTrigger={true}
            />
          ) : (
            <div className="flex items-center gap-1.5">
              {canAccessPosPortal && (
                <button
                  type="button"
                  onClick={onGoPos}
                  className="h-8 px-2.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                >
                  <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                  <span>Quầy POS</span>
                </button>
              )}
              {canEnterManagementResolved && (
                <button
                  type="button"
                  onClick={onExitKitchenToManagement}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition whitespace-nowrap"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                  <span>Quản lý</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Kitchen Filter Bar */}
      <div className="sm:sticky sm:top-0 z-20 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 py-2 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <div className="relative w-60 sm:w-72 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm bàn, mã phiếu, tên món..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa từ khóa"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div data-tour="kitchen-view-toggle" className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('tickets')}
              className={`h-8 px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition ${
                viewMode === 'tickets'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Theo phiếu</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('items')}
              className={`h-8 px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition ${
                viewMode === 'items'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Theo món</span>
            </button>
          </div>

          <FilterDropdown
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'ACTIVE', label: 'Đang chờ & Làm' },
              { value: 'pending', label: `Chờ làm (${kpis.pending})` },
              { value: 'preparing', label: `Đang làm (${kpis.preparing})` },
              { value: 'ready', label: `Xong món (${kpis.ready})` },
              { value: 'served', label: `Đã ra bàn (${kpis.servedTotal})` },
              { value: 'ALL', label: 'Tất cả phiếu' },
              { value: 'cancelled', label: 'Đã hủy' },
            ]}
          />

          <FilterDropdown
            label="Trạm"
            value={stationFilter}
            onChange={setStationFilter}
            options={KITCHEN_STATIONS_4.map((st) => ({ value: st.id, label: st.label }))}
          />
        </div>

        <button
          type="button"
          onClick={() => onOpenTour?.('kitchen')}
          title="Hướng dẫn nhanh"
          aria-label="Hướng dẫn nhanh"
          className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center transition shrink-0"
        >
          <HelpCircle className="w-4 h-4" />
        </button>
      </div>

      {/* Flat Divider KPI Strip (4 cols) */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Chờ làm</p>
          <p className="text-2xl font-bold text-amber-700 tabular-nums mt-0.5">{kpis.pending}</p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Đang làm</p>
          <p className="text-2xl font-bold text-sky-700 tabular-nums mt-0.5">{kpis.preparing}</p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Xong món</p>
          <p className="text-2xl font-bold text-[var(--fdl-primary-text)] tabular-nums mt-0.5">{kpis.ready}</p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Đã ra bàn</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">{kpis.served}</p>
        </div>
      </div>

      {/* Content Area */}
      <div data-tour="kitchen-board" className="flex-1 min-h-0 overflow-auto bg-white">
        {viewMode === 'items' ? (
          <div className="p-4 sm:p-5">
            {groupedItemsList.length === 0 ? (
              <div className="py-16 text-center space-y-2 border-t border-b border-slate-100">
                <ChefHat className="w-8 h-8 mx-auto text-slate-300" />
                <div className="text-xs font-semibold text-slate-900">Không có món đang chờ chế biến</div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
                {groupedItemsList.map((grp) => (
                  <div key={grp.key} className="rounded-xl border border-slate-200 bg-white flex flex-col overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/40">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate tabular-nums">
                          {grp.totalQty}× {grp.name}
                          {grp.variantName ? ` (${grp.variantName})` : ''}
                        </div>
                        {grp.note && (
                          <div className="text-[11px] font-medium text-amber-700 mt-0.5">{grp.note}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(busyGroupKey === grp.key || busyTicketId)}
                        onClick={() => handleMarkGroupItemsDone(grp)}
                        className="h-7 px-2.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] disabled:opacity-50 text-[11px] font-semibold shrink-0 transition"
                      >
                        Xong hết
                      </button>
                    </div>
                    <div className="p-3 divide-y divide-slate-100">
                      {grp.occurrences.map((occ, idx) => {
                        const isDone = occ.itemStatus === 'ready';
                        const modLine = [occ.variantName, occ.optionSummary, occ.note].filter(Boolean).join(' • ');
                        return (
                          <button
                            key={`${grp.key}-${occ.ticket.id}-${idx}`}
                            type="button"
                            disabled={busyTicketId === occ.ticket.id || busyGroupKey === grp.key}
                            onClick={() => handleToggleItemStatus(occ.ticket, occ.itemIndex)}
                            className="w-full py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-left text-xs hover:bg-slate-50/70 transition disabled:opacity-50"
                          >
                            <div className="min-w-0">
                              <div
                                className={`tabular-nums ${
                                  isDone ? 'line-through text-slate-500 font-medium' : 'font-semibold text-slate-900'
                                }`}
                              >
                                {occ.tableName} • {occ.qty}×
                              </div>
                              {modLine && (
                                <div className="text-[11px] font-light text-slate-900 truncate mt-0.5">
                                  {modLine}
                                </div>
                              )}
                            </div>
                            <span
                              aria-label={isDone ? 'Đã xong' : 'Đánh dấu xong'}
                              className={`w-5 h-5 rounded border inline-flex items-center justify-center shrink-0 transition ${
                                isDone
                                  ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary)] text-white'
                                  : 'border-slate-300 bg-white text-transparent'
                              }`}
                            >
                              <Check className="w-3 h-3" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
        <>
        {/* Mobile List View (< md) */}
        <MobileListView
          isEmpty={filteredTickets.length === 0}
          emptyText="Chưa có phiếu bếp / Bar nào trong trạng thái đang chọn."
        >
          {filteredTickets.map((ticket) => {
            const isCancelled = isSoftDeletedRecord(ticket);
            const stKey = isCancelled ? 'cancelled' : String(ticket.status || 'pending').toLowerCase();
            const meta = STATUS_META[stKey] || STATUS_META.pending;
            const visibleItems = ticket._visibleItems || [];
            const createdMs = resolveTimestampMs(ticket.createdAtMs || ticket.createdAt);
            const elapsed = formatElapsedMinutes(createdMs, nowMs);
            const elapsedMins =
              !isCancelled && (stKey === 'pending' || stKey === 'preparing') && createdMs > 0
                ? Math.floor((nowMs - createdMs) / 60000)
                : 0;
            const overdueTag =
              elapsedMins > 15
                ? 'Quá 15p'
                : elapsedMins > 12
                ? 'Quá 12p'
                : elapsedMins > 7
                ? 'Chờ > 7p'
                : '';
            const timeLabel = formatTimeHm(ticket.createdAtMs || ticket.createdAt);
            const mobOriginBadge = resolveFnbServiceBadge(ticket);

            return (
              <MobileListRow
                key={`mob-${ticket.id}`}
                title={`${mobOriginBadge.label} • ${ticket.id}`}
                rightTop={
                  <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                    <span>{meta.label}</span>
                  </span>
                }
                subtitle={`${visibleItems.reduce((s, it) => s + (Number(it.qty) || 0), 0)} món${
                  timeLabel ? ` • ${timeLabel}` : ''
                }${elapsed ? ` (${elapsed}${overdueTag ? ` • ${overdueTag}` : ''})` : ''}`}
                footer={
                  <div className="w-full space-y-2 pt-1">
                    <div className="space-y-1 border-t border-slate-100 pt-1.5">
                      {visibleItems.map((it, idx) => {
                        const isDone = it.itemStatus === 'ready';
                        return (
                          <button
                            key={`${ticket.id}-m-it-${idx}`}
                            type="button"
                            disabled={isCancelled || busyTicketId === ticket.id}
                            onClick={() => handleToggleItemStatus(ticket, idx)}
                            className="w-full flex items-start justify-between gap-2 text-left text-xs py-1"
                          >
                            <span
                              className={
                                isDone
                                  ? 'line-through text-slate-500'
                                  : 'font-medium text-slate-900'
                              }
                            >
                              <strong className="font-mono">{it.qty}×</strong> {it.name}
                              {it.variantName ? ` (${it.variantName})` : ''}
                              {it.note ? ` • ${it.note}` : ''}
                            </span>
                            {isDone && (
                              <Check className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0 mt-0.5" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPrintTicket(ticket)}
                          className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5 text-slate-500" />
                          <span>In phiếu</span>
                        </button>
                        {!isCancelled && (stKey === 'preparing' || stKey === 'ready') && (
                          <button
                            type="button"
                            disabled={ringingTicketId === ticket.id}
                            onClick={() => handleRingBell(ticket)}
                            className="h-10 px-2.5 rounded-lg border border-amber-200 bg-white text-xs font-semibold text-amber-700 inline-flex items-center gap-1"
                          >
                            <Bell className="w-3.5 h-3.5" />
                            <span>Gọi bưng</span>
                          </button>
                        )}
                        {!isCancelled && (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelTicket(ticket)}
                            className="h-10 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-rose-600 inline-flex items-center gap-1"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Hủy</span>
                          </button>
                        )}
                      </div>
                      {!isCancelled && meta.actionLabel && (
                        <button
                          type="button"
                          disabled={busyTicketId === ticket.id}
                          onClick={() => handleAdvanceStatus(ticket)}
                          className="h-10 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{meta.actionLabel}</span>
                        </button>
                      )}
                    </div>
                  </div>
                }
              />
            );
          })}
        </MobileListView>

        {/* Desktop Ticket Grid / 2-Col Kanban (md+) */}
        <div className="hidden md:block p-5 space-y-5">
          {filteredTickets.length === 0 ? (
            <div className="py-16 text-center space-y-2 border-t border-b border-slate-100">
              <ChefHat className="w-8 h-8 mx-auto text-slate-300" />
              <div className="text-xs font-semibold text-slate-900">
                Chưa có phiếu bếp / Bar nào phù hợp
              </div>
              <div className="text-[11px] font-light text-slate-900">
                Thanh toán đơn tại quầy POS để tự động đẩy phiếu xuống màn hình bếp.
              </div>
            </div>
          ) : statusFilter === 'ACTIVE' || statusFilter === 'ALL' ? (
            <div className="space-y-5">
              {/* 2-Column Flat Kanban: Chờ làm | Đang làm */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
                <section className="space-y-3">
                  <div className="pb-2 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      <span>Chờ làm</span>
                    </span>
                    <span className="text-xs font-bold text-amber-800 tabular-nums">
                      {kanbanGroups.pending.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {kanbanGroups.pending.length === 0 ? (
                      <div className="py-8 text-center text-xs font-light text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        Không có phiếu chờ làm
                      </div>
                    ) : (
                      kanbanGroups.pending.map((t) => renderDesktopTicketCard(t, { showStatusBadge: false }))
                    )}
                  </div>
                </section>

                <section className="space-y-3">
                  <div className="pb-2 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-800">
                      <span className="w-2 h-2 rounded-full bg-sky-500" />
                      <span>Đang làm</span>
                    </span>
                    <span className="text-xs font-bold text-sky-800 tabular-nums">
                      {kanbanGroups.preparing.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {kanbanGroups.preparing.length === 0 ? (
                      <div className="py-8 text-center text-xs font-light text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        Không có phiếu đang làm
                      </div>
                    ) : (
                      kanbanGroups.preparing.map((t) => renderDesktopTicketCard(t, { showStatusBadge: false }))
                    )}
                  </div>
                </section>
              </div>

              {/* Xong món — Chờ ra bàn strip */}
              {kanbanGroups.ready.length > 0 && (
                <section className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--fdl-primary-text)]">
                      <span className="w-2 h-2 rounded-full bg-[var(--fdl-primary)]" />
                      <span>Xong món — Chờ ra bàn ({kanbanGroups.ready.length})</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
                    {kanbanGroups.ready.map((t) => renderDesktopTicketCard(t, { showStatusBadge: true }))}
                  </div>
                </section>
              )}

              {statusFilter === 'ALL' && kanbanGroups.others.length > 0 && (
                <section className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="text-xs font-bold text-slate-700">
                    Đã ra bàn &amp; Đã hủy ({kanbanGroups.others.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
                    {kanbanGroups.others.map((t) => renderDesktopTicketCard(t, { showStatusBadge: true }))}
                  </div>
                </section>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
              {filteredTickets.map((t) => renderDesktopTicketCard(t, { showStatusBadge: true }))}
            </div>
          )}
        </div>
        </>
        )}
      </div>

      <footer className="hidden md:flex border-t border-slate-200 bg-white px-4 h-9 items-center justify-between gap-3 shrink-0">
        <span
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 truncate max-w-[260px]"
          title={`${String(workspace?.customIndustryName || '').trim() || preset?.shortName || preset?.name || preset?.label || 'Bếp / Pha chế'} • ${CORE_VERSION}`}
        >
          <span className="truncate">
            {String(workspace?.customIndustryName || '').trim() || preset?.shortName || preset?.name || preset?.label || 'Bếp / Pha chế'}
          </span>
          <span className="text-slate-300">•</span>
          <span className="font-mono text-slate-500 shrink-0">{CORE_VERSION}</span>
        </span>
      </footer>

      {/* 1-tap Báo hết món / Còn món Drawer synced to products */}
      <SideDrawer
        open={oosDrawerOpen}
        onClose={() => setOosDrawerOpen(false)}
        title="Báo hết món / Mở bán lại"
        subtitle="Đồng bộ tức thì với quầy Thu ngân (POS)"
        footer={
          <button
            type="button"
            onClick={() => setOosDrawerOpen(false)}
            className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            Đóng
          </button>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={oosQuery}
              onChange={(e) => setOosQuery(e.target.value)}
              placeholder="Tìm tên món, mã món..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {oosQuery && (
              <button
                type="button"
                onClick={() => setOosQuery('')}
                aria-label="Xóa tìm món"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {filteredOosProducts.length === 0 ? (
            <div className="py-8 text-center text-xs font-light text-slate-600">
              Không tìm thấy món phù hợp.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
              {filteredOosProducts.map((p) => {
                const effAv = computeEffectiveProductAvailability(p, todayIso);
                const avState = effAv.availabilityStatus;
                const stateLabel =
                  avState === 'out_of_stock'
                    ? effAv.isCapReached
                      ? 'Đạt giới hạn ngày'
                      : 'Hết món'
                    : avState === 'off_online'
                    ? 'Tắt QR/Online'
                    : 'Đang bán';
                const capVal =
                  capDraftById[p.id] !== undefined
                    ? capDraftById[p.id]
                    : effAv.dailyCap > 0
                    ? String(effAv.dailyCap)
                    : '';
                return (
                  <div key={p.id} className="py-2.5 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-semibold truncate ${
                            avState === 'out_of_stock'
                              ? 'text-rose-700'
                              : avState === 'off_online'
                              ? 'text-amber-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {p.displayName || p.name}
                        </div>
                        <div className="text-[11px] font-light text-slate-600 font-mono tabular-nums">
                          {p.id} • {stateLabel}
                          {effAv.dailyCap > 0
                            ? ` • Đã bán ${effAv.dailySoldCount}/${effAv.dailyCap}`
                            : effAv.dailySoldCount > 0
                            ? ` • Đã bán ${effAv.dailySoldCount} hôm nay`
                            : ''}
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5 shrink-0 self-start sm:self-auto">
                        {[
                          { id: 'available', label: 'Đang bán' },
                          { id: 'out_of_stock', label: 'Hết món' },
                          { id: 'off_online', label: 'Tắt QR/Online' },
                        ].map((opt) => {
                          const active = avState === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={busyProductId === p.id}
                              onClick={() => handleSetProductAvailability(p, opt.id)}
                              className={`h-8 px-2 rounded-md text-[11px] font-semibold transition whitespace-nowrap disabled:opacity-50 ${
                                active
                                  ? opt.id === 'out_of_stock'
                                    ? 'bg-rose-50 text-rose-700'
                                    : opt.id === 'off_online'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-light text-slate-900">Giới hạn SL bán/ngày</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            disabled={busyProductId === p.id}
                            value={capVal}
                            onChange={(e) =>
                              setCapDraftById((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            onBlur={() => {
                              if (capDraftById[p.id] !== undefined) {
                                handleSaveProductDailyCap(p, capDraftById[p.id]);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveProductDailyCap(p, capVal);
                              }
                            }}
                            className="w-28 h-7 px-2 rounded-md border border-slate-200 text-xs text-right font-mono tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                          />
                          {capDraftById[p.id] !== undefined &&
                            Number(capDraftById[p.id] || 0) !== effAv.dailyCap && (
                              <button
                                type="button"
                                disabled={busyProductId === p.id}
                                onClick={() => handleSaveProductDailyCap(p, capVal)}
                                className="h-7 px-2 rounded-md border border-[var(--fdl-primary)] bg-white text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold"
                              >
                                Lưu
                              </button>
                            )}
                        </div>
                      </div>
                      <p className="text-[11px] font-light text-slate-900">Nhập 0 nếu không giới hạn</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SideDrawer>

      {printTicket && (
        <ReceiptModal
          docData={printTicket}
          docType="kitchen_ticket"
          workspace={workspace}
          shopBrand={shopBrand}
          preset={preset}
          onClose={() => setPrintTicket(null)}
        />
      )}

      <SideDrawer
        open={shiftDrawerOpen}
        onClose={() => setShiftDrawerOpen(false)}
        title="Vào ca Bếp / Pha chế"
        subtitle="Ghi nhận ca trực bếp và gắn người chế biến lên các phiếu món"
        onSubmit={handleConfirmStartShift}
        footer={
          <>
            <button
              type="button"
              onClick={() => setShiftDrawerOpen(false)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={shiftBusy}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {shiftBusy ? 'Đang lưu...' : 'Xác nhận vào ca'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-900 mb-1.5">
              Khung ca làm việc
            </label>
            <SaaSSelect
              size="md"
              value={shiftForm.shiftSlot}
              onChange={(val) => setShiftForm((prev) => ({ ...prev, shiftSlot: val }))}
              options={shiftTemplates.map((slot) => ({
                value: slot.label || slot.name,
                label: slot.label || slot.name,
              }))}
            />
          </div>
          <div className="pt-3 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-900 mb-1.5">
              Nhân sự phụ trách Bếp / Bar
            </label>
            <SaaSSelect
              size="md"
              value={shiftForm.staffId}
              onChange={(val) => setShiftForm((prev) => ({ ...prev, staffId: val }))}
              options={staffOptions}
            />
          </div>
          <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-[11px] font-light text-slate-900">
            Ca Bếp chỉ ghi nhận giờ vào/ra ca và nhân sự trực bếp, không yêu cầu kiểm đếm tiền két.
          </div>
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={confirmEndShift}
        tone="primary"
        title="Xác nhận ra ca Bếp / Pha chế?"
        description={
          activeKitchenShift
            ? `${activeKitchenShift.staffName || 'Nhân viên Bếp'} • ${activeKitchenShift.kitchenShiftSlot || ''} (Vào lúc ${activeKitchenShift.checkIn || ''}). Hệ thống sẽ ghi nhận giờ ra ca thực tế.`
            : ''
        }
        confirmLabel="Xác nhận ra ca"
        onConfirm={handleConfirmEndShift}
        onClose={() => setConfirmEndShift(false)}
      />

      <ConfirmDialog
        open={Boolean(confirmCancelTicket)}
        tone="danger"
        title="Xác nhận hủy phiếu bếp?"
        description={`Phiếu ${confirmCancelTicket?.id || ''} (${confirmCancelTicket?.tableName || 'Tại quầy'}) sẽ được chuyển sang trạng thái Đã hủy và lưu vết kiểm toán.`}
        confirmLabel="Hủy phiếu bếp"
        onConfirm={handleConfirmCancelTicket}
        onClose={() => setConfirmCancelTicket(null)}
      />
    </div>
  );
}
