import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  HelpCircle,
  Link2,
  Minus,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import BookingsDayTimeline from '../modules/BookingsTimelineModule';
import {
  createBookingWithDepositTransaction,
  deleteWorkspaceSubdoc,
  ensureWorkspaceShopCode,
  fetchPublicBookingInfo,
  generateRecordId,
  getBookingDeadlineAlert,
  isValidShopCode,
  saveWorkspaceSubdoc,
  submitPublicBooking,
} from '../services/posStore';
import { getTodayKey } from '../services/quota';
import { isSoftDeletedRecord } from '../services/setupProgress';
import { translateAppError } from '../services/errorMessages';
import { getDraftStorageKey, useFormDraft, writeDraft } from '../services/draftStorage';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

const parseDigits = (raw) => String(raw || '').replace(/[^\d]/g, '');

const formatDigits = (raw) => {
  const num = Number(parseDigits(raw)) || 0;
  return num > 0 ? new Intl.NumberFormat('vi-VN').format(num) : '';
};

function getTodayDmy() {
  const iso = getTodayKey();
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function parseDmyStrict(val) {
  const s = String(val || '').trim();
  if (!s) return null;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const dt = new Date(year, month - 1, day);
    if (dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return null;
  }
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const dt = new Date(year, month - 1, day);
    if (dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return null;
  }
  return null;
}

function getEnhancedBookingDeadlineBadge(booking, nowMs = Date.now()) {
  const dlAlert = getBookingDeadlineAlert(booking, nowMs);
  const isCakeFlower =
    String(booking?.id || '').startsWith('BKG-') ||
    booking?.bookingType === 'cake_flower' ||
    Boolean(booking?.cardBannerText);
  if (!isCakeFlower || dlAlert.diffMs === null) return dlAlert;
  const minsLeft = Math.round(dlAlert.diffMs / 60000);
  if (minsLeft < 0) {
    return { ...dlAlert, level: 'overdue', label: `Trễ ${Math.abs(minsLeft)}p` };
  }
  if (minsLeft <= 60) {
    return { ...dlAlert, level: 'overdue', label: `Gấp < 60p (${minsLeft}p)` };
  }
  if (minsLeft <= 180) {
    return { ...dlAlert, level: 'due_soon', label: `Đẩy KDS < 3h (${Math.round(minsLeft / 60)}g)` };
  }
  return dlAlert;
}

const BOOKING_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'pending', label: 'Chờ xác nhận' },
  { id: 'confirmed', label: 'Chưa đến' },
  { id: 'arrived', label: 'Đã đến' },
  { id: 'cancelled', label: 'Đã hủy' },
];

const STATUS_META = {
  pending: { label: 'Chờ xác nhận', dot: 'bg-amber-500', text: 'text-amber-700' },
  confirmed: { label: 'Chưa đến', dot: 'bg-sky-500', text: 'text-sky-700' },
  arrived: { label: 'Đã đến', dot: 'bg-[var(--fdl-primary)]', text: 'text-[var(--fdl-primary-text)]' },
  completed: { label: 'Hoàn tất', dot: 'bg-[var(--fdl-primary)]', text: 'text-[var(--fdl-primary-text)]' },
  cancelled: { label: 'Đã hủy', dot: 'bg-rose-500', text: 'text-rose-600' },
};

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Chờ xác nhận' },
  { value: 'confirmed', label: 'Đã xác nhận (Chưa đến)' },
  { value: 'arrived', label: 'Khách đã đến' },
  { value: 'completed', label: 'Hoàn tất' },
  { value: 'cancelled', label: 'Đã hủy' },
];

export default function BookingsPage({
  user = null,
  wsId = '',
  workspace = null,
  isDemoMode = false,
  bookings = [],
  products = [],
  partners = [],
  staffList = [],
  industryId = '',
  preset = null,
  roleMode = 'owner',
  initialFilterPreset = 'all',
  prefillCustomer = null,
  onClearPrefillCustomer,
  onSaveSubdoc,
  onSaveBooking,
  onDeleteSubdoc,
  onCreateBookingWithDeposit,
  onCreateOrderFromBooking,
  onWorkspaceUpdate,
  onOpenTour,
  onLogAudit,
  onToast,
}) {
  const canHardDelete = roleMode === 'owner' || isDemoMode;
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'timeline'
  const [selectedDate] = useState(() => getTodayKey());
  const [statusTab, setStatusTab] = useState('all'); // 'all' | 'pending' | 'confirmed' | 'arrived' | 'cancelled'
  const [query, setQuery] = useState('');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [depositFilter, setDepositFilter] = useState('ALL'); // 'ALL' | 'has_deposit' | 'no_deposit'
  const [deadlineFilter, setDeadlineFilter] = useState(() =>
    initialFilterPreset === 'deadline' ? 'due' : 'ALL'
  );
  const [copyingLink, setCopyingLink] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDeadlineFilter(initialFilterPreset === 'deadline' ? 'due' : 'ALL');
  }, [initialFilterPreset]);

  const customerPartners = useMemo(
    () => (partners || []).filter((p) => p && p.kind !== 'supplier' && !isSoftDeletedRecord(p)),
    [partners]
  );

  const bookableProducts = useMemo(
    () =>
      (products || []).filter(
        (p) =>
          p &&
          !isSoftDeletedRecord(p) &&
          !p.isMaterial &&
          !p.isSemiFinished &&
          !String(p.id || '').startsWith('MAT-') &&
          !String(p.id || '').startsWith('SEM-')
      ),
    [products]
  );

  const activeStaffList = useMemo(
    () => (staffList || []).filter((s) => s && !isSoftDeletedRecord(s)),
    [staffList]
  );

  const tableOptions = useMemo(() => {
    const areas = Array.isArray(workspace?.tableAreas) ? workspace.tableAreas : [];
    const seen = new Set();
    const out = [];
    areas.forEach((a) => {
      (Array.isArray(a?.tables) ? a.tables : []).forEach((t) => {
        const clean = String(t || '').trim();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          out.push(clean);
        }
      });
    });
    return out;
  }, [workspace?.tableAreas]);

  // SideDrawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState(null);
  const [formError, setFormError] = useState('');

  const defaultBookingDraft = useMemo(() => {
    const firstProd = bookableProducts[0];
    return {
      customerId: '',
      customerName: '',
      customerPhone: '',
      bookingDate: getTodayDmy(),
      bookingTime: '09:00',
      tableName: '',
      staffId: activeStaffList[0]?.id || '',
      status: 'confirmed',
      pickProductId: firstProd?.id || '',
      items: firstProd
        ? [
            {
              id: firstProd.id,
              name: firstProd.displayName || firstProd.name,
              price: Number(firstProd.price) || 0,
              qty: 1,
            },
          ]
        : [],
      depositAmount: '',
      depositMethod: 'cash',
      note: '',
    };
  }, [bookableProducts, activeStaffList]);

  const isCreateBookingMode = Boolean(drawerOpen && !editingBooking);
  const {
    value: bookingDraft,
    setValue: setBookingDraft,
    hasDraft: hasBookingDraft,
    clearDraft: clearBookingDraft,
  } = useFormDraft(
    getDraftStorageKey('booking_create', wsId || 'demo'),
    defaultBookingDraft,
    { enabled: isCreateBookingMode, debounceMs: 0 }
  );
  const [editBookingForm, setEditBookingForm] = useState(defaultBookingDraft);

  const activeForm = isCreateBookingMode ? bookingDraft : editBookingForm;
  const formCustomerId = activeForm.customerId || '';
  const formCustomerName = activeForm.customerName || '';
  const formCustomerPhone = activeForm.customerPhone || '';
  const formDate = activeForm.bookingDate || '';
  const formTime = activeForm.bookingTime || '09:00';
  const formTableName = activeForm.tableName || '';
  const formStaffId = activeForm.staffId || '';
  const formStatus = activeForm.status || 'confirmed';
  const formItems = Array.isArray(activeForm.items) ? activeForm.items : [];
  const pickProductId = activeForm.pickProductId || '';
  const formDepositAmount = activeForm.depositAmount || '';
  const formDepositMethod = activeForm.depositMethod || 'cash';
  const formNote = activeForm.note || '';

  const updateActiveForm = (updater) => {
    if (isCreateBookingMode) {
      setBookingDraft((prev) =>
        typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }
      );
    } else {
      setEditBookingForm((prev) =>
        typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }
      );
    }
  };

  useEffect(() => {
    if (!prefillCustomer || (!prefillCustomer.customerName && !prefillCustomer.customerId && !prefillCustomer.customerPhone)) {
      return;
    }
    const parsedDate = parseDmyStrict(prefillCustomer.bookingDate) || getTodayDmy();
    const nextDraft = {
      ...defaultBookingDraft,
      customerId: prefillCustomer.customerId || '',
      customerName: prefillCustomer.customerName || '',
      customerPhone: prefillCustomer.customerPhone || '',
      bookingDate: parsedDate,
      note: prefillCustomer.note || '',
    };
    writeDraft(getDraftStorageKey('booking_create', wsId || 'demo'), nextDraft);
    setEditingBooking(null);
    setFormError('');
    setDrawerOpen(true);
    setBookingDraft(nextDraft);
    onClearPrefillCustomer?.();
  }, [prefillCustomer?.seq]);

  // ConfirmDialog state
  const [confirmAction, setConfirmAction] = useState(null); // { mode: 'cancel', booking }

  useEffect(() => {
    if (!openMenuId) return undefined;
    const onDocDown = (e) => {
      if (!e.target?.closest?.('[data-row-menu]')) {
        setOpenMenuId(null);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);

  const activeBookings = useMemo(
    () => (bookings || []).filter(Boolean),
    [bookings]
  );

  const kpiSummary = useMemo(() => {
    let totalActive = 0;
    let upcomingCount = 0;
    let arrivedCount = 0;
    let totalDeposit = 0;
    activeBookings.forEach((b) => {
      const isDeleted = isSoftDeletedRecord(b);
      const st = isDeleted ? 'cancelled' : b.status || 'confirmed';
      if (!isDeleted && st !== 'cancelled') {
        totalActive += 1;
        totalDeposit += Math.max(0, Number(b.depositAmount) || 0);
      }
      if (st === 'pending' || st === 'confirmed') upcomingCount += 1;
      if (st === 'arrived' || st === 'completed') arrivedCount += 1;
    });
    return {
      total: totalActive,
      upcomingCount,
      arrivedCount,
      totalDeposit,
    };
  }, [activeBookings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nowMs = Date.now();
    return activeBookings.filter((b) => {
      const st = isSoftDeletedRecord(b) ? 'cancelled' : b.status || 'confirmed';
      if (statusTab === 'all' && st === 'cancelled') return false;
      if (statusTab === 'pending' && st !== 'pending') return false;
      if (statusTab === 'confirmed' && st !== 'confirmed') return false;
      if (statusTab === 'arrived' && st !== 'arrived' && st !== 'completed') return false;
      if (statusTab === 'cancelled' && st !== 'cancelled') return false;

      if (staffFilter !== 'ALL') {
        const matchStaff =
          (b.staffId && b.staffId === staffFilter) ||
          (b.staffName && b.staffName === staffFilter);
        if (!matchStaff) return false;
      }

      const dep = Number(b.depositAmount) || 0;
      if (depositFilter === 'has_deposit' && dep <= 0) return false;
      if (depositFilter === 'no_deposit' && dep > 0) return false;

      if (deadlineFilter === 'due') {
        const dl = getEnhancedBookingDeadlineBadge(b, nowMs);
        if (dl.level !== 'overdue' && dl.level !== 'due_soon') return false;
      }

      if (!q) return true;
      const itemsText = (b.items || []).map((it) => it.name || '').join(' ').toLowerCase();
      return (
        String(b.id || '').toLowerCase().includes(q) ||
        String(b.bookingCode || '').toLowerCase().includes(q) ||
        String(b.tableName || '').toLowerCase().includes(q) ||
        String(b.customerName || '').toLowerCase().includes(q) ||
        String(b.customerPhone || '').toLowerCase().includes(q) ||
        String(b.staffName || '').toLowerCase().includes(q) ||
        itemsText.includes(q)
      );
    });
  }, [activeBookings, statusTab, staffFilter, depositFilter, deadlineFilter, query]);

  const persistBooking = async (payload, hasNewDeposit) => {
    if (hasNewDeposit) {
      if (typeof onCreateBookingWithDeposit === 'function') {
        return onCreateBookingWithDeposit(payload);
      }
      return createBookingWithDepositTransaction({
        user,
        wsId,
        booking: payload,
        isDemoMode,
      });
    }
    if (typeof onSaveBooking === 'function') {
      return onSaveBooking(payload);
    }
    if (typeof onSaveSubdoc === 'function') {
      return onSaveSubdoc('bookings', payload);
    }
    return saveWorkspaceSubdoc(wsId, 'bookings', payload, { isDemoMode });
  };

  const openCreateDrawer = () => {
    setEditingBooking(null);
    setFormError('');
    setDrawerOpen(true);
  };

  const openEditDrawer = (b) => {
    if (!b) return;
    setOpenMenuId(null);
    setEditingBooking(b);
    setEditBookingForm({
      customerId: b.customerId || '',
      customerName: b.customerName || '',
      customerPhone: b.customerPhone || '',
      bookingDate: parseDmyStrict(b.bookingDate || b.dateStr || b.date) || getTodayDmy(),
      bookingTime: b.bookingTime || b.timeStr || '09:00',
      tableName: b.tableName || '',
      staffId: b.staffId || '',
      status: b.status || 'confirmed',
      pickProductId: bookableProducts[0]?.id || '',
      items: Array.isArray(b.items)
        ? b.items.map((it) => ({
            id: it.id || it.productId,
            name: it.name || '',
            price: Number(it.price) || 0,
            qty: Math.max(1, Number(it.qty) || 1),
          }))
        : [],
      depositAmount: Number(b.depositAmount) > 0 ? String(b.depositAmount) : '',
      depositMethod: b.depositMethod || 'cash',
      note: b.note || '',
    });
    setFormError('');
    setDrawerOpen(true);
  };

  const handleAddServiceItem = () => {
    const prod = bookableProducts.find((p) => p.id === pickProductId);
    if (!prod) return;
    updateActiveForm((prev) => {
      const prevItems = Array.isArray(prev.items) ? prev.items : [];
      const idx = prevItems.findIndex((x) => x.id === prod.id);
      const nextItems =
        idx >= 0
          ? prevItems.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x))
          : [
              ...prevItems,
              {
                id: prod.id,
                name: prod.displayName || prod.name,
                price: Number(prod.price) || 0,
                qty: 1,
              },
            ];
      return { ...prev, items: nextItems };
    });
  };

  const estimatedTotal = useMemo(
    () => formItems.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 1), 0),
    [formItems]
  );

  const handleSaveBooking = async (e) => {
    e.preventDefault();
    if (saving) return;
    setFormError('');

    const cleanName = formCustomerName.trim();
    if (!cleanName) {
      setFormError('Vui lòng nhập tên khách hàng.');
      return;
    }
    const cleanDate = parseDmyStrict(formDate);
    if (!cleanDate) {
      setFormError('Ngày hẹn phải đúng định dạng dd/mm/yyyy.');
      return;
    }

    const depositNum = Math.max(0, Number(parseDigits(formDepositAmount)) || 0);
    const matchedStaff = (staffList || []).find((s) => s.id === formStaffId);
    const bookingId = editingBooking?.id || generateRecordId('BOK');
    const alreadyHadDepositTxn = Boolean(editingBooking?.depositTxnId);
    const shouldCreateDepositTxn = depositNum > 0 && !alreadyHadDepositTxn;

    const isCancelledStatus = formStatus === 'cancelled';
    const payload = {
      ...(editingBooking || {}),
      id: bookingId,
      bookingCode: editingBooking?.bookingCode || bookingId,
      isDemo: editingBooking?.isDemo !== undefined ? editingBooking.isDemo : false,
      customerId: formCustomerId || '',
      customerName: cleanName,
      customerPhone: formCustomerPhone.trim(),
      bookingDate: cleanDate,
      bookingTime: formTime.trim() || '09:00',
      tableName: formTableName.trim(),
      staffId: matchedStaff?.id || formStaffId || '',
      staffName: matchedStaff?.name || editingBooking?.staffName || '',
      status: formStatus || 'confirmed',
      items: formItems.map((it) => ({
        id: it.id,
        productId: it.id,
        name: it.name,
        price: Number(it.price) || 0,
        qty: Math.max(1, Number(it.qty) || 1),
      })),
      estimatedTotal,
      depositAmount: alreadyHadDepositTxn ? Number(editingBooking.depositAmount) || 0 : depositNum,
      depositMethod: alreadyHadDepositTxn
        ? editingBooking.depositMethod || 'cash'
        : formDepositMethod,
      ...(editingBooking?.depositTxnId ? { depositTxnId: editingBooking.depositTxnId } : {}),
      note: formNote.trim(),
      active: !isCancelledStatus,
      ...(isCancelledStatus
        ? { deletedAt: new Date().toISOString(), deletedAtMs: Date.now() }
        : { deletedAt: null, deletedAtMs: null }),
    };

    setSaving(true);
    try {
      await persistBooking(payload, shouldCreateDepositTxn);
      onLogAudit?.(
        editingBooking ? 'UPDATE' : 'CREATE',
        'Đặt lịch & Lịch hẹn',
        `${editingBooking ? 'Cập nhật' : 'Tạo'} lịch hẹn ${bookingId} • ${cleanName} (${cleanDate} ${payload.bookingTime})${
          shouldCreateDepositTxn ? ` • Đặt cọc ${formatVnd(depositNum)}` : ''
        }`
      );
      onToast?.(
        shouldCreateDepositTxn
          ? `Đã lưu lịch hẹn ${bookingId} và ghi nhận cọc ${formatVnd(depositNum)} vào Sổ Quỹ.`
          : editingBooking
          ? `Đã cập nhật lịch hẹn ${bookingId}.`
          : `Đã tạo lịch hẹn ${bookingId}.`,
        'success'
      );
      if (!editingBooking) {
        clearBookingDraft();
      }
      setDrawerOpen(false);
    } catch (err) {
      setFormError(`Không thể lưu lịch hẹn: ${translateAppError(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (booking, nextStatus) => {
    if (!booking || saving) return;
    setOpenMenuId(null);
    setSaving(true);
    try {
      const payload = { ...booking, status: nextStatus };
      await persistBooking(payload, false);
      onLogAudit?.(
        'UPDATE',
        'Đặt lịch & Lịch hẹn',
        `Chuyển trạng thái lịch hẹn ${booking.id} sang ${STATUS_META[nextStatus]?.label || nextStatus}`
      );
      onToast?.(
        `Đã cập nhật trạng thái lịch hẹn ${booking.id}: ${STATUS_META[nextStatus]?.label || nextStatus}.`,
        'success'
      );
    } catch (err) {
      onToast?.(`Lỗi cập nhật lịch hẹn: ${translateAppError(err)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction?.booking || saving) return;
    const { booking } = confirmAction;
    setSaving(true);
    try {
      if (typeof onDeleteSubdoc === 'function') {
        await onDeleteSubdoc('bookings', booking.id, { softArchive: true });
      } else {
        await deleteWorkspaceSubdoc(wsId, 'bookings', booking.id, { isDemoMode, softArchive: true });
      }
      onLogAudit?.('CANCEL', 'Đặt lịch & Lịch hẹn', `Hủy lịch hẹn ${booking.id} (${booking.customerName})`);
      onToast?.(`Đã hủy lịch hẹn ${booking.id}.`, 'success');
    } catch (err) {
      onToast?.(`Không thể xử lý lịch hẹn: ${translateAppError(err)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConvertToPos = (booking) => {
    if (!booking) return;
    setOpenMenuId(null);
    if (typeof onCreateOrderFromBooking === 'function') {
      const normalizedPayload = {
        ...booking,
        bookingCode: booking.bookingCode || booking.id,
        tableName: String(booking.tableName || '').trim(),
        depositAmount: Math.max(0, Number(booking.depositAmount) || 0),
        items: Array.isArray(booking.items) ? booking.items : [],
      };
      onCreateOrderFromBooking(normalizedPayload);
      onLogAudit?.(
        'UPDATE',
        'Đặt lịch & Lịch hẹn',
        `Chuyển lịch hẹn ${normalizedPayload.bookingCode} (${booking.customerName})${
          normalizedPayload.tableName ? ` vào ${normalizedPayload.tableName}` : ''
        } sang Quầy POS`
      );
    } else {
      onToast?.('Chức năng chuyển sang Quầy POS chưa được kết nối.', 'error');
    }
  };

  const handleCopyPublicBookingLink = async () => {
    if (copyingLink) return;
    if (isDemoMode || !user?.uid || !wsId) {
      onToast?.('Vui lòng đăng nhập tài khoản cửa hàng để sao chép link đặt lịch công khai.', 'info');
      return;
    }
    setCopyingLink(true);
    try {
      let code = isValidShopCode(workspace?.shopCode) ? workspace.shopCode.trim() : '';
      if (!code) {
        code = await ensureWorkspaceShopCode(user, wsId, workspace || {});
        if (code) {
          onWorkspaceUpdate?.({ shopCode: code });
        }
      }
      if (!code) {
        onToast?.('Chưa lấy được mã cửa hàng để tạo link đặt lịch. Vui lòng thử lại.', 'error');
        return;
      }
      const bookingUrl = `https://filedilam.web.app/?s=${encodeURIComponent(code)}&booking=1`;
      let copied = false;
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(bookingUrl);
          copied = true;
        } catch {
          copied = false;
        }
      }
      if (!copied && typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = bookingUrl;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      }
      if (copied) {
        onToast?.('Đã sao chép link đặt lịch công khai cho khách hàng.', 'success');
      } else {
        onToast?.(`Link đặt lịch: ${bookingUrl}`, 'info');
      }
    } catch (err) {
      onToast?.(`Không thể tạo link đặt lịch: ${translateAppError(err)}`, 'error');
    } finally {
      setCopyingLink(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Unified Sticky Toolbar */}
      <header data-tour="bookings-toolbar" className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <div className="relative w-40 sm:w-44 xl:w-52 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã lịch, khách, SĐT, dịch vụ..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <FilterDropdown
            label="Trạng thái"
            value={statusTab}
            onChange={setStatusTab}
            options={BOOKING_TABS.map((t) => ({ value: t.id, label: t.label }))}
          />

          <FilterDropdown
            label="Phụ trách"
            value={staffFilter}
            onChange={setStaffFilter}
            options={[
              { value: 'ALL', label: 'Tất cả' },
              ...activeStaffList.map((s) => ({ value: s.id || s.name, label: s.name })),
            ]}
          />

          <FilterDropdown
            label="Tiền cọc"
            value={depositFilter}
            onChange={setDepositFilter}
            options={[
              { value: 'ALL', label: 'Tất cả' },
              { value: 'has_deposit', label: 'Đã đặt cọc' },
              { value: 'no_deposit', label: 'Chưa đặt cọc' },
            ]}
          />

          <FilterDropdown
            label="Hạn lịch"
            value={deadlineFilter}
            onChange={setDeadlineFilter}
            options={[
              { value: 'ALL', label: 'Tất cả lịch' },
              { value: 'due', label: 'Sắp đến hạn / Trễ hạn' },
            ]}
          />

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0">
            {[
              { id: 'list', label: 'Danh sách' },
              { id: 'timeline', label: 'Lịch Timeline' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition whitespace-nowrap ${
                  viewMode === mode.id
                    ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={() => onOpenTour('bookings')}
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            disabled={copyingLink}
            onClick={handleCopyPublicBookingLink}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
          >
            <Link2 className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
            <span className="hidden sm:inline">{copyingLink ? 'Đang tạo link...' : 'Sao chép link đặt lịch'}</span>
            <span className="sm:hidden">{copyingLink ? 'Đang tạo...' : 'Link đặt lịch'}</span>
          </button>
          <button
            type="button"
            onClick={openCreateDrawer}
            title="Tạo lịch hẹn"
            aria-label="Tạo lịch hẹn"
            className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Tổng lịch hẹn</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">
            {kpiSummary.total} lịch
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Chờ xác nhận / Chưa đến</p>
          <p className="text-base font-bold font-heading text-sky-700 tabular-nums mt-0.5">
            {kpiSummary.upcomingCount} lịch
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Khách đã đến</p>
          <p className="text-base font-bold font-heading text-[var(--fdl-primary-text)] tabular-nums mt-0.5">
            {kpiSummary.arrivedCount} lịch
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Tổng tiền cọc</p>
          <p className="text-base font-bold font-heading text-[var(--fdl-primary-text)] tabular-nums mt-0.5">
            {formatVnd(kpiSummary.totalDeposit)}
          </p>
        </div>
      </div>

      {/* Timeline or List View */}
      {viewMode === 'timeline' ? (
        <div className="flex-1 min-h-0 overflow-hidden">
          <BookingsDayTimeline
            bookings={filtered}
            staffList={activeStaffList}
            products={bookableProducts}
            workspace={workspace}
            industryId={industryId || preset?.id || workspace?.industryId || workspace?.industry || ''}
            selectedDate={selectedDate}
            onSelectBooking={openEditDrawer}
            onQuickReschedule={async (booking, patch) => {
              const target = patch || booking;
              if (typeof onSaveBooking === 'function') {
                await onSaveBooking(target);
              } else {
                await persistBooking(target, false);
              }
            }}
            onCreateBooking={(prefill) => {
              const nextDraft = {
                ...defaultBookingDraft,
                bookingDate: parseDmyStrict(prefill?.bookingDate) || getTodayDmy(),
                bookingTime: prefill?.bookingTime || '09:00',
                staffId: prefill?.staffId || defaultBookingDraft.staffId,
              };
              writeDraft(getDraftStorageKey('booking_create', wsId || 'demo'), nextDraft);
              setEditingBooking(null);
              setFormError('');
              setDrawerOpen(true);
              setBookingDraft(nextDraft);
            }}
            onCreateOrderFromBooking={handleConvertToPos}
            onSaveSubdoc={onSaveSubdoc}
            onToast={onToast}
            onLogAudit={onLogAudit}
          />
        </div>
      ) : (
      <div data-tour="bookings-list" className="flex-1 min-h-0 overflow-auto">
        <MobileListView
          isEmpty={filtered.length === 0}
          emptyText="Chưa có lịch hẹn nào phù hợp bộ lọc."
        >
          {filtered.map((b) => {
            const stKey = isSoftDeletedRecord(b) ? 'cancelled' : b.status || 'confirmed';
            const stMeta = STATUS_META[stKey] || STATUS_META.confirmed;
            const dlAlert = getEnhancedBookingDeadlineBadge(b);
            return (
              <MobileListRow
                key={`mob-${b.id}`}
                dimmed={stKey === 'cancelled'}
                onClick={() => openEditDrawer(b)}
                title={`${b.customerName || 'Khách đặt lịch'} • ${(b.items || []).map((it) => it.name).join(', ') || b.cardBannerText || b.note || 'Đặt lịch'}`}
                rightTop={formatVnd(b.depositAmount || 0)}
                subtitle={`${b.id} • ${b.bookingDate || b.dateStr || ''} ${b.bookingTime || b.timeStr || ''}${b.tableName ? ` • ${b.tableName}` : ''}${b.staffName ? ` • ${b.staffName}` : ''}`}
                rightBottom={
                  <span className="inline-flex items-center gap-2 flex-wrap justify-end">
                    {(dlAlert.level === 'overdue' || dlAlert.level === 'due_soon') && (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          dlAlert.level === 'overdue' ? 'text-rose-600' : 'text-amber-700'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            dlAlert.level === 'overdue' ? 'bg-rose-500' : 'bg-amber-500'
                          }`}
                        />
                        {dlAlert.label}
                      </span>
                    )}
                    <span>{stMeta.label}</span>
                  </span>
                }
                footer={
                  stKey !== 'cancelled' && !b.convertedOrderId ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConvertToPos(b);
                      }}
                      className="h-8 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                      <span>{b.tableName || industryId === 'retail_fnb' || preset?.id === 'retail_fnb' ? 'Chuyển vào bàn' : 'Chuyển vào POS'}</span>
                    </button>
                  ) : null
                }
              />
            );
          })}
        </MobileListView>
        <table className="hidden md:table w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-28 whitespace-nowrap">
                Mã lịch
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-36 whitespace-nowrap">
                Ngày &amp; Giờ hẹn
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">
                Khách hàng
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">
                Dịch vụ / Món đặt trước
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">
                Phụ trách
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">
                Tiền cọc
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">
                Trạng thái
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right w-48 whitespace-nowrap">
                Thao tác
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-12 text-center text-xs font-light text-slate-900">
                  {activeBookings.length === 0
                    ? 'Chưa có lịch hẹn nào. Bấm "Tạo lịch hẹn" để ghi nhận khách đặt lịch và tiền cọc.'
                    : 'Không tìm thấy lịch hẹn phù hợp với bộ lọc hiện tại.'}
                </td>
              </tr>
            ) : (
              filtered.map((b) => {
                const stKey = isSoftDeletedRecord(b) ? 'cancelled' : b.status || 'confirmed';
                const stMeta = STATUS_META[stKey] || STATUS_META.confirmed;
                const dlAlert = getEnhancedBookingDeadlineBadge(b);
                const dep = Math.max(0, Number(b.depositAmount) || 0);
                const itemSummary = (b.items || []).map((it) => `${it.name} (x${it.qty || 1})`).join(', ');
                const isCancelled = stKey === 'cancelled';
                return (
                  <tr
                    key={b.id}
                    onClick={() => openEditDrawer(b)}
                    className={`group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${
                      isCancelled ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                      {b.id}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                        {b.bookingDate || b.dateStr || '—'}
                      </div>
                      <div className="font-mono text-[11px] font-light text-slate-900 tabular-nums flex items-center gap-2">
                        <span>{b.bookingTime || b.timeStr || '—'}</span>
                        {(dlAlert.level === 'overdue' || dlAlert.level === 'due_soon') && (
                          <span
                            className={`font-sans inline-flex items-center gap-1 text-[11px] font-semibold ${
                              dlAlert.level === 'overdue' ? 'text-rose-600' : 'text-amber-700'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                dlAlert.level === 'overdue' ? 'bg-rose-500' : 'bg-amber-500'
                              }`}
                            />
                            <span>{dlAlert.label}</span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <div className="text-[13px] font-medium text-slate-900">{b.customerName || 'Khách đặt lịch'}</div>
                      {b.customerPhone && (
                        <div className="font-mono text-[11px] font-light text-slate-900 tabular-nums">
                          {b.customerPhone}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-900 max-w-[260px]">
                      <div className="truncate font-normal" title={itemSummary}>
                        {itemSummary || 'Chưa chọn dịch vụ'}
                      </div>
                      {b.note && (
                        <div className="text-[11px] font-light text-slate-900 truncate">{b.note}</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-light text-slate-900 whitespace-nowrap">
                      <div>{b.staffName || '—'}</div>
                      {b.tableName && (
                        <div className="text-[11px] font-medium text-[var(--fdl-primary-text)]">{b.tableName}</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      {dep > 0 ? (
                        <div>
                          <div className="text-xs font-semibold text-[var(--fdl-primary-text)] tabular-nums">
                            {formatVnd(dep)}
                          </div>
                          <div className="text-[11px] font-light text-slate-900">
                            {b.depositMethod === 'vietqr' ? 'VietQR' : 'Tiền mặt'}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs font-light text-slate-900">—</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${stMeta.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${stMeta.dot}`} />
                        <span>{stMeta.label}</span>
                      </span>
                    </td>
                    <td
                      className="px-3.5 py-2.5 text-right whitespace-nowrap relative"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        {!isCancelled && !b.convertedOrderId && (
                          <button
                            type="button"
                            onClick={() => handleConvertToPos(b)}
                            className="h-7 px-2.5 rounded-md border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold inline-flex items-center gap-1 transition"
                          >
                            <ShoppingCart className="w-3 h-3 shrink-0" />
                            <span>{b.tableName || industryId === 'retail_fnb' || preset?.id === 'retail_fnb' ? 'Chuyển vào bàn' : 'Chuyển vào POS'}</span>
                          </button>
                        )}
                        {b.convertedOrderId && (
                          <span className="font-mono text-[11px] font-medium text-[var(--fdl-primary-text)]">
                            {b.convertedOrderId}
                          </span>
                        )}
                        <div data-row-menu className="relative inline-block">
                          <button
                            type="button"
                            onClick={() => setOpenMenuId((cur) => (cur === b.id ? null : b.id))}
                            aria-label={`Thao tác ${b.id}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 opacity-80 group-hover:opacity-100 transition"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                          {openMenuId === b.id && (
                            <div className="absolute right-0 top-8 z-40 w-48 rounded-xl border border-slate-200 bg-white shadow-lg py-1 text-xs text-left animate-popover-in">
                              <button
                                type="button"
                                onClick={() => openEditDrawer(b)}
                                className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                              >
                                <Pencil className="w-3.5 h-3.5 text-slate-500" />
                                <span>Xem / Chỉnh sửa</span>
                              </button>
                              {stKey === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickStatus(b, 'confirmed')}
                                  className="w-full px-3 py-1.5 text-left text-sky-700 hover:bg-sky-50 flex items-center gap-2"
                                >
                                  <CalendarClock className="w-3.5 h-3.5" />
                                  <span>Xác nhận lịch hẹn</span>
                                </button>
                              )}
                              {(stKey === 'pending' || stKey === 'confirmed') && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickStatus(b, 'arrived')}
                                  className="w-full px-3 py-1.5 text-left text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] flex items-center gap-2"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Đánh dấu Khách đã đến</span>
                                </button>
                              )}
                              {!isCancelled && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setConfirmAction({ mode: 'cancel', booking: b });
                                  }}
                                  className="w-full px-3 py-1.5 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Hủy lịch hẹn</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      )}

      {/* SideDrawer Tạo / Sửa Lịch hẹn */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => !saving && setDrawerOpen(false)}
        title={editingBooking ? `Lịch hẹn ${editingBooking.id}` : 'Tạo lịch hẹn mới'}
        subtitle="Ghi nhận đặt lịch trước, tiền cọc và chuyển 1 chạm sang Quầy POS"
        widthClass="max-w-lg"
        onSubmit={handleSaveBooking}
        footer={
          <div className="w-full flex items-center justify-between gap-2 flex-wrap">
            <div>
              {editingBooking && editingBooking.status !== 'cancelled' && !editingBooking.convertedOrderId && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    handleConvertToPos(editingBooking);
                  }}
                  className="h-9 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>{editingBooking.tableName || industryId === 'retail_fnb' || preset?.id === 'retail_fnb' ? 'Chuyển vào bàn' : 'Chuyển vào POS'}</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDrawerOpen(false)}
                className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold transition"
              >
                {saving ? 'Đang lưu...' : editingBooking ? 'Lưu thay đổi' : 'Lưu lịch hẹn'}
              </button>
            </div>
          </div>
        }
      >
        {isCreateBookingMode && hasBookingDraft && (
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
              <span>Đã lưu nháp</span>
            </span>
            <button
              type="button"
              onClick={() => clearBookingDraft()}
              className="text-[11px] font-semibold text-rose-600 hover:underline"
            >
              Xóa nháp
            </button>
          </div>
        )}

        {editingBooking && (() => {
          const editDlAlert = getBookingDeadlineAlert(editingBooking);
          if (editDlAlert.level !== 'overdue' && editDlAlert.level !== 'due_soon') return null;
          return (
            <div
              className={`border-l-2 pl-3 py-1 text-xs font-semibold flex items-center gap-1.5 ${
                editDlAlert.level === 'overdue'
                  ? 'border-rose-500 text-rose-600'
                  : 'border-amber-500 text-amber-700'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  editDlAlert.level === 'overdue' ? 'bg-rose-500' : 'bg-amber-500'
                }`}
              />
              <span>
                {editDlAlert.label} lịch hẹn ({editingBooking.bookingDate || editingBooking.dateStr || ''}{' '}
                {editingBooking.bookingTime || editingBooking.timeStr || ''})
              </span>
            </div>
          );
        })()}

        {formError && (
          <div role="alert" className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-600">
            {formError}
          </div>
        )}

        {customerPartners.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Chọn từ danh bạ khách quen</label>
            <SaasSelect
              size="md"
              value={formCustomerId}
              placeholder="Chọn khách hàng có sẵn..."
              onChange={(pid) => {
                const found = customerPartners.find((p) => p.id === pid);
                updateActiveForm((prev) => ({
                  ...prev,
                  customerId: pid,
                  ...(found
                    ? {
                        customerName: found.name || '',
                        customerPhone: found.phone || '',
                      }
                    : {}),
                }));
              }}
              options={[
                { value: '', label: '-- Nhập khách mới --' },
                ...customerPartners.map((p) => ({
                  value: p.id,
                  label: `${p.name}${p.phone ? ` (${p.phone})` : ''}`,
                })),
              ]}
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tên khách hàng *</label>
            <input
              type="text"
              required
              value={formCustomerName}
              onChange={(e) => updateActiveForm({ customerName: e.target.value })}
              placeholder="VD: Chị Lan"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Số điện thoại</label>
            <input
              type="tel"
              value={formCustomerPhone}
              onChange={(e) => updateActiveForm({ customerPhone: e.target.value })}
              placeholder="0909..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ngày hẹn (dd/mm/yyyy) *</label>
            <input
              type="text"
              required
              maxLength={10}
              value={formDate}
              onChange={(e) => updateActiveForm({ bookingDate: e.target.value })}
              onBlur={() => {
                const parsed = parseDmyStrict(formDate);
                if (parsed) updateActiveForm({ bookingDate: parsed });
              }}
              placeholder="dd/mm/yyyy"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono tabular-nums text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Giờ hẹn (24h)</label>
            <input
              type="time"
              value={formTime}
              onChange={(e) => updateActiveForm({ bookingTime: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="block text-xs font-medium text-slate-700 mb-1">Trạng thái</label>
            <SaasSelect
              size="md"
              value={formStatus}
              onChange={(v) => updateActiveForm({ status: v })}
              options={STATUS_OPTIONS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bàn đặt</label>
            <input
              type="text"
              value={formTableName}
              onChange={(e) => updateActiveForm({ tableName: e.target.value })}
              placeholder="VD: Bàn 04, VIP 01..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {tableOptions.length > 0 && (
              <div className="mt-1.5">
                <SaasSelect
                  size="xs"
                  value={tableOptions.includes(formTableName) ? formTableName : ''}
                  placeholder="Chọn nhanh bàn có sẵn..."
                  onChange={(val) => {
                    if (val) updateActiveForm({ tableName: val });
                  }}
                  options={[
                    { value: '', label: '-- Chọn nhanh bàn --' },
                    ...tableOptions.map((t) => ({ value: t, label: t })),
                  ]}
                />
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nhân viên / KTV phụ trách</label>
            <SaasSelect
              size="md"
              value={formStaffId}
              placeholder="Chọn nhân viên phụ trách..."
              onChange={(v) => updateActiveForm({ staffId: v })}
              options={[
                { value: '', label: '-- Chưa phân công --' },
                ...activeStaffList.map((s) => ({
                  value: s.id,
                  label: `${s.name}${s.role ? ` (${s.role})` : ''}`,
                })),
              ]}
            />
          </div>
        </div>

        {/* Dịch vụ / Món / Tài sản đặt trước */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-900">Dịch vụ / Món / Tài sản đặt trước</label>
            <span className="text-xs font-semibold text-[var(--fdl-primary-text)] tabular-nums">
              Dự kiến: {formatVnd(estimatedTotal)}
            </span>
          </div>

          {bookableProducts.length > 0 && (
            <div className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0">
                <SaasSelect
                  size="md"
                  value={pickProductId}
                  onChange={(v) => updateActiveForm({ pickProductId: v })}
                  options={bookableProducts.map((p) => ({
                    value: p.id,
                    label: `${p.displayName || p.name} • ${formatVnd(p.price)}`,
                  }))}
                />
              </div>
              <button
                type="button"
                onClick={handleAddServiceItem}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0"
              >
                + Thêm
              </button>
            </div>
          )}

          {formItems.length > 0 && (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {formItems.map((it) => (
                <div key={it.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-slate-900 truncate">{it.name}</div>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums">{formatVnd(it.price)}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveForm((prev) => ({
                          ...prev,
                          items: (prev.items || [])
                            .map((x) => (x.id === it.id ? { ...x, qty: x.qty - 1 } : x))
                            .filter((x) => x.qty > 0),
                        }))
                      }
                      className="w-6 h-6 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-semibold"
                    >
                      -
                    </button>
                    <span className="w-6 text-center text-xs font-semibold tabular-nums">{it.qty}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveForm((prev) => ({
                          ...prev,
                          items: (prev.items || []).map((x) =>
                            x.id === it.id ? { ...x, qty: x.qty + 1 } : x
                          ),
                        }))
                      }
                      className="w-6 h-6 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-semibold"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveForm((prev) => ({
                          ...prev,
                          items: (prev.items || []).filter((x) => x.id !== it.id),
                        }))
                      }
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tiền cọc */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">Tiền cọc giữ lịch</span>
            {editingBooking?.depositTxnId && (
              <span className="font-mono text-[11px] font-medium text-[var(--fdl-primary-text)]">
                Đã ghi sổ quỹ: {editingBooking.depositTxnId}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Số tiền cọc (đ)</label>
              <input
                type="text"
                inputMode="numeric"
                disabled={Boolean(editingBooking?.depositTxnId)}
                value={formatDigits(formDepositAmount)}
                onChange={(e) => updateActiveForm({ depositAmount: parseDigits(e.target.value) })}
                placeholder="0"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white disabled:bg-slate-50 text-xs text-right font-semibold tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hình thức nhận cọc</label>
              <SaasSelect
                size="md"
                value={formDepositMethod}
                onChange={(v) => {
                  if (!editingBooking?.depositTxnId) updateActiveForm({ depositMethod: v });
                }}
                options={[
                  { value: 'cash', label: 'Tiền mặt tại két' },
                  { value: 'vietqr', label: 'Chuyển khoản / VietQR' },
                ]}
              />
            </div>
          </div>
          {!editingBooking?.depositTxnId && Number(parseDigits(formDepositAmount)) > 0 && (
            <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-[11px] font-light text-slate-900">
              Hệ thống sẽ tự động ghi phiếu thu Đặt cọc vào Sổ Quỹ và trừ phần cọc này khi chuyển sang Đơn POS.
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Ghi chú lịch hẹn</label>
          <input
            type="text"
            value={formNote}
            onChange={(e) => updateActiveForm({ note: e.target.value })}
            placeholder="Yêu cầu bàn, KTV hoặc lưu ý riêng..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
      </SideDrawer>

      {/* ConfirmDialog Hủy */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        tone="danger"
        title="Xác nhận hủy lịch hẹn?"
        description={
          confirmAction?.booking
            ? `Lịch hẹn ${confirmAction.booking.id} của khách "${confirmAction.booking.customerName}" sẽ chuyển sang trạng thái Đã hủy và ẩn khỏi danh sách mặc định.`
            : ''
        }
        confirmLabel="Xác nhận hủy"
        cancelLabel="Đóng"
        onConfirm={handleConfirmAction}
        onClose={() => setConfirmAction(null)}
      />
    </div>
  );
}

const PUBLIC_BOOKING_TIME_SLOTS = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
  '16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30',
  '20:00', '20:30',
];

function getVnDateIso(offsetDays = 0) {
  const now = new Date(Date.now() + 7 * 3600 * 1000 + offsetDays * 86400000);
  return now.toISOString().slice(0, 10);
}

function getVnNowHm() {
  const now = new Date(Date.now() + 7 * 3600 * 1000);
  return `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
}

function formatIsoToDmy(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
  if (!m) return String(iso || '');
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function parseDmyOrIsoToIso(val) {
  const s = String(val || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);
  if (!dmy) return '';
  const d = Number(dmy[1]);
  const m = Number(dmy[2]);
  const y = Number(dmy[3]);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function PublicBookingView({ shopCode = '', shopSlug = '', onBackToHome }) {
  const todayIso = getVnDateIso(0);
  const [selectedDateIso, setSelectedDateIso] = useState(todayIso);
  const [dateInputText, setDateInputText] = useState(() => formatIsoToDmy(todayIso));
  const [selectedTime, setSelectedTime] = useState('');
  const [serviceSearch, setServiceSearch] = useState('');
  const [cartQtyById, setCartQtyById] = useState({});
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [note, setNote] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [shopInfo, setShopInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdResult, setCreatedResult] = useState(null);

  const quickDates = useMemo(
    () =>
      Array.from({ length: 7 }).map((_, idx) => {
        const iso = getVnDateIso(idx);
        const dmy = formatIsoToDmy(iso);
        return {
          iso,
          shortLabel: idx === 0 ? 'Hôm nay' : idx === 1 ? 'Ngày mai' : dmy.slice(0, 5),
          dmy,
        };
      }),
    []
  );

  useEffect(() => {
    let cancelled = false;
    async function loadInfo() {
      if (!shopCode && !shopSlug) {
        setLoadError('Đường dẫn đặt lịch không hợp lệ (thiếu mã cửa hàng).');
        setLoading(false);
        return;
      }
      setLoading(true);
      setLoadError('');
      try {
        const data = await fetchPublicBookingInfo({
          shopCode,
          shopSlug,
          date: selectedDateIso,
        });
        if (!cancelled) {
          setShopInfo(data);
        }
      } catch (err) {
        if (!cancelled) {
          const code = String(err?.code || err?.message || '');
          if (code === 'SHOP_NOT_FOUND') {
            setLoadError('Không tìm thấy cửa hàng hoặc đường dẫn đặt lịch đã thay đổi.');
          } else {
            setLoadError(translateAppError(err, 'Không thể tải lịch trống lúc này. Vui lòng thử lại.'));
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadInfo();
    return () => {
      cancelled = true;
    };
  }, [shopCode, shopSlug, selectedDateIso]);

  const bookedTimeSet = useMemo(() => {
    const set = new Set();
    (shopInfo?.bookedSlots || []).forEach((s) => {
      if (s && s.date === selectedDateIso && s.time) {
        set.add(String(s.time).trim());
      }
    });
    return set;
  }, [shopInfo?.bookedSlots, selectedDateIso]);

  const nowVnHm = selectedDateIso === todayIso ? getVnNowHm() : '';

  useEffect(() => {
    if (selectedTime && (bookedTimeSet.has(selectedTime) || (nowVnHm && selectedTime < nowVnHm))) {
      setSelectedTime('');
    }
  }, [bookedTimeSet, nowVnHm, selectedTime]);

  const services = Array.isArray(shopInfo?.services) ? shopInfo.services : [];
  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q) return services;
    return services.filter(
      (sv) =>
        String(sv.name || '').toLowerCase().includes(q) ||
        String(sv.category || '').toLowerCase().includes(q)
    );
  }, [services, serviceSearch]);

  const selectedItems = useMemo(
    () =>
      services
        .filter((sv) => Number(cartQtyById[sv.id] || 0) > 0)
        .map((sv) => ({
          id: sv.id,
          name: sv.name,
          price: Number(sv.price) || 0,
          qty: Number(cartQtyById[sv.id] || 1),
        })),
    [services, cartQtyById]
  );

  const estimatedTotal = useMemo(
    () => selectedItems.reduce((s, it) => s + it.price * it.qty, 0),
    [selectedItems]
  );

  const handleSelectDateIso = (iso) => {
    setSelectedDateIso(iso);
    setDateInputText(formatIsoToDmy(iso));
    setSelectedTime('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    if (!cleanName) {
      setSubmitError('Vui lòng nhập họ tên của bạn.');
      return;
    }
    if (!cleanPhone) {
      setSubmitError('Vui lòng nhập số điện thoại để cửa hàng xác nhận lịch.');
      return;
    }
    if (!selectedTime) {
      setSubmitError('Vui lòng chọn khung giờ còn trống.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPublicBooking({
        shopCode,
        shopSlug,
        customerName: cleanName,
        customerPhone: cleanPhone,
        bookingDate: selectedDateIso,
        bookingTime: selectedTime,
        items: selectedItems.map((it) => ({ id: it.id, qty: it.qty })),
        note: note.trim(),
      });
      setCreatedResult({
        bookingId: res.bookingId,
        bookingDate: res.bookingDate || formatIsoToDmy(selectedDateIso),
        bookingTime: res.bookingTime || selectedTime,
        estimatedTotal: Number(res.estimatedTotal ?? estimatedTotal) || 0,
        items: selectedItems,
        customerName: cleanName,
        customerPhone: cleanPhone,
      });
    } catch (err) {
      const code = String(err?.code || err?.message || '');
      if (code === 'INVALID_PHONE') {
        setSubmitError('Số điện thoại Việt Nam chưa đúng định dạng (10 số bắt đầu bằng 0).');
      } else if (code === 'SLOT_ALREADY_BOOKED') {
        setSubmitError('Khung giờ này vừa có khách đặt trước. Vui lòng chọn giờ khác.');
        const refreshed = await fetchPublicBookingInfo({ shopCode, shopSlug, date: selectedDateIso }).catch(() => null);
        if (refreshed) setShopInfo(refreshed);
        setSelectedTime('');
      } else if (code === 'TOO_MANY_PENDING_BOOKINGS') {
        setSubmitError('Số điện thoại này đang có nhiều lịch chờ duyệt. Vui lòng liên hệ trực tiếp cửa hàng.');
      } else if (code === 'INVALID_BOOKING_DATE') {
        setSubmitError('Ngày đặt lịch không hợp lệ hoặc đã qua.');
      } else {
        setSubmitError(translateAppError(err, 'Không thể gửi yêu cầu đặt lịch. Vui lòng thử lại.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        '--fdl-primary': '#0f172a',
        '--fdl-primary-hover': '#1e293b',
        '--fdl-primary-soft': '#f1f5f9',
        '--fdl-primary-text': '#0f172a',
      }}
      className="min-h-[100dvh] w-full bg-white text-slate-900 flex flex-col font-sans"
    >
      {/* Topbar gọn sạch */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {shopInfo?.logoUrl ? (
            <img
              src={shopInfo.logoUrl}
              alt={shopInfo.shopName || 'Cửa hàng'}
              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
              {(shopInfo?.shopName || 'F').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-slate-900 truncate">
              {shopInfo?.shopName || 'Đặt lịch hẹn trực tuyến'}
            </h1>
            <p className="text-[11px] font-light text-slate-900 truncate">
              {shopInfo?.tagline || 'Chọn ngày, khung giờ trống và dịch vụ phù hợp'}
            </p>
          </div>
        </div>
        {typeof onBackToHome === 'function' && (
          <button
            type="button"
            onClick={onBackToHome}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0"
          >
            Trang chủ
          </button>
        )}
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6">
        {loading && !shopInfo ? (
          <div className="space-y-4 py-8">
            <div className="h-6 w-48 rounded bg-slate-100 animate-pulse" />
            <div className="h-24 rounded-lg bg-slate-100 animate-pulse" />
            <div className="h-48 rounded-lg bg-slate-100 animate-pulse" />
          </div>
        ) : loadError ? (
          <div className="py-12 space-y-3 border-l-2 border-rose-500 pl-4">
            <h2 className="text-sm font-semibold text-slate-900">Không thể mở trang đặt lịch</h2>
            <p className="text-xs font-light text-slate-900">{loadError}</p>
            {typeof onBackToHome === 'function' && (
              <button
                type="button"
                onClick={onBackToHome}
                className="h-9 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                Về trang chủ File Đi Làm
              </button>
            )}
          </div>
        ) : createdResult ? (
          <div className="py-6 space-y-5 border-t border-slate-100">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-900 flex items-center justify-center shrink-0">
                <Check className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold font-heading text-slate-900">
                  Đã gửi yêu cầu đặt lịch thành công
                </h2>
                <p className="text-xs font-light text-slate-900">
                  Cửa hàng <span className="font-medium">{shopInfo?.shopName}</span> đã nhận thông tin và sẽ liên hệ xác nhận với bạn.
                </p>
              </div>
            </div>

            <div className="border-y border-slate-200 divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="font-light text-slate-900">Mã lịch hẹn</span>
                <span className="font-mono font-semibold text-slate-900">{createdResult.bookingId}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="font-light text-slate-900">Trạng thái</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  Chờ xác nhận
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="font-light text-slate-900">Thời gian hẹn</span>
                <span className="font-mono font-semibold text-slate-900">
                  {createdResult.bookingTime} • {createdResult.bookingDate}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="font-light text-slate-900">Khách hàng</span>
                <span className="font-medium text-slate-900">
                  {createdResult.customerName} • <span className="font-mono">{createdResult.customerPhone}</span>
                </span>
              </div>
              {createdResult.items.length > 0 && (
                <div className="py-2.5 flex items-start justify-between gap-3">
                  <span className="font-light text-slate-900 shrink-0">Dịch vụ đã chọn</span>
                  <div className="text-right space-y-0.5">
                    {createdResult.items.map((it) => (
                      <div key={it.id} className="font-medium text-slate-900">
                        {it.name} ×{it.qty}
                      </div>
                    ))}
                    <div className="text-[11px] font-semibold text-slate-900 tabular-nums">
                      Ước tính: {formatVnd(createdResult.estimatedTotal)}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  setCreatedResult(null);
                  setSelectedTime('');
                  const refreshed = await fetchPublicBookingInfo({
                    shopCode,
                    shopSlug,
                    date: selectedDateIso,
                  }).catch(() => null);
                  if (refreshed) setShopInfo(refreshed);
                }}
                className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                Đặt thêm lịch khác
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Bước 1: Chọn ngày & khung giờ trống */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-semibold font-heading text-slate-900">
                  1. Chọn ngày và khung giờ trống
                </h2>
                <div className="flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <input
                    type="text"
                    maxLength={10}
                    value={dateInputText}
                    onChange={(e) => setDateInputText(e.target.value)}
                    onBlur={() => {
                      const iso = parseDmyOrIsoToIso(dateInputText);
                      if (iso && iso >= todayIso) {
                        handleSelectDateIso(iso);
                      } else {
                        setDateInputText(formatIsoToDmy(selectedDateIso));
                      }
                    }}
                    placeholder="dd/mm/yyyy"
                    aria-label="Ngày đặt lịch dd/mm/yyyy"
                    className="w-28 h-9 px-2.5 rounded-lg border border-slate-200 text-base md:text-xs font-mono text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {quickDates.map((d) => {
                  const active = d.iso === selectedDateIso;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => handleSelectDateIso(d.iso)}
                      className={`min-h-[44px] px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition shrink-0 ${
                        active
                          ? 'border-slate-900 bg-slate-100 text-slate-900 font-semibold'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {d.shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-7 gap-2">
                {PUBLIC_BOOKING_TIME_SLOTS.map((slot) => {
                  const isBooked = bookedTimeSet.has(slot);
                  const isPast = Boolean(nowVnHm && slot < nowVnHm);
                  const disabled = isBooked || isPast;
                  const active = selectedTime === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={disabled}
                      onClick={() => setSelectedTime(slot)}
                      className={`min-h-[44px] px-2 py-2 rounded-lg border text-xs font-mono tabular-nums flex flex-col items-center justify-center transition ${
                        disabled
                          ? 'border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed line-through'
                          : active
                          ? 'border-slate-900 bg-slate-900 text-white font-semibold'
                          : 'border-slate-200 bg-white text-slate-900 hover:border-slate-400'
                      }`}
                    >
                      <span>{slot}</span>
                      {isBooked && <span className="font-sans text-[11px] no-underline">Đã đặt</span>}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Bước 2: Chọn dịch vụ / trang phục */}
            {services.length > 0 && (
              <section className="pt-5 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-sm font-semibold font-heading text-slate-900">
                    2. Chọn dịch vụ hoặc sản phẩm quan tâm
                  </h2>
                  {services.length > 6 && (
                    <div className="relative w-56 max-w-full">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={serviceSearch}
                        onChange={(e) => setServiceSearch(e.target.value)}
                        placeholder="Tìm dịch vụ..."
                        className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredServices.map((sv) => {
                    const qty = Number(cartQtyById[sv.id] || 0);
                    return (
                      <div
                        key={sv.id}
                        className={`rounded-lg border p-2.5 flex items-center justify-between gap-3 transition ${
                          qty > 0 ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {sv.imageUrl ? (
                            <img
                              src={sv.imageUrl}
                              alt={sv.name}
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-semibold text-slate-600 shrink-0">
                              {(sv.name || 'D').slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900 line-clamp-2">{sv.name}</div>
                            <div className="text-[11px] font-semibold text-slate-900 tabular-nums mt-0.5">
                              {formatVnd(sv.price)}
                              {sv.unit ? <span className="font-light text-slate-700"> / {sv.unit}</span> : null}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {qty > 0 ? (
                            <>
                              <button
                                type="button"
                                aria-label={`Giảm ${sv.name}`}
                                onClick={() =>
                                  setCartQtyById((prev) => ({
                                    ...prev,
                                    [sv.id]: Math.max(0, (prev[sv.id] || 0) - 1),
                                  }))
                                }
                                className="w-9 h-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-700"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center text-xs font-semibold tabular-nums">{qty}</span>
                              <button
                                type="button"
                                aria-label={`Tăng ${sv.name}`}
                                onClick={() =>
                                  setCartQtyById((prev) => ({
                                    ...prev,
                                    [sv.id]: Math.min(20, (prev[sv.id] || 0) + 1),
                                  }))
                                }
                                className="w-9 h-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-900"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setCartQtyById((prev) => ({ ...prev, [sv.id]: 1 }))
                              }
                              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-900"
                            >
                              Chọn
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Bước 3: Thông tin liên hệ */}
            <section className="pt-5 border-t border-slate-100 space-y-3">
              <h2 className="text-sm font-semibold font-heading text-slate-900">
                {services.length > 0 ? '3.' : '2.'} Thông tin liên hệ của bạn
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="VD: Nguyễn Thu Hà"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Số điện thoại *</label>
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0909..."
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-base md:text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ghi chú thêm</label>
                <input
                  type="text"
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Yêu cầu riêng hoặc lời nhắn cho cửa hàng"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                />
              </div>

              {submitError && (
                <div role="alert" className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-600">
                  {submitError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
                <div className="text-xs font-light text-slate-900">
                  {selectedTime ? (
                    <span>
                      Đã chọn: <strong className="font-semibold font-mono">{selectedTime} • {formatIsoToDmy(selectedDateIso)}</strong>
                      {selectedItems.length > 0 ? ` • ${selectedItems.length} dịch vụ (${formatVnd(estimatedTotal)})` : ''}
                    </span>
                  ) : (
                    <span>Vui lòng chọn khung giờ trống ở trên</span>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submitting || !selectedTime}
                  className="h-11 px-6 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold transition"
                >
                  {submitting ? 'Đang gửi yêu cầu...' : 'Xác nhận đặt lịch'}
                </button>
              </div>
            </section>
          </form>
        )}
      </main>
    </div>
  );
}
