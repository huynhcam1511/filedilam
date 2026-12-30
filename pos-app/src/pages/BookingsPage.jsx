import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  HelpCircle,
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
import {
  createBookingWithDepositTransaction,
  deleteWorkspaceSubdoc,
  generateRecordId,
  saveWorkspaceSubdoc,
} from '../services/posStore';
import { getTodayKey } from '../services/quota';
import { isSoftDeletedRecord } from '../services/setupProgress';
import { translateAppError } from '../services/errorMessages';
import { getDraftStorageKey, useFormDraft } from '../services/draftStorage';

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
  roleMode = 'owner',
  onSaveSubdoc,
  onDeleteSubdoc,
  onCreateBookingWithDeposit,
  onCreateOrderFromBooking,
  onOpenTour,
  onLogAudit,
  onToast,
}) {
  const canHardDelete = roleMode === 'owner' || isDemoMode;
  const [statusTab, setStatusTab] = useState('all'); // 'all' | 'pending' | 'confirmed' | 'arrived' | 'cancelled'
  const [query, setQuery] = useState('');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [depositFilter, setDepositFilter] = useState('ALL'); // 'ALL' | 'has_deposit' | 'no_deposit'
  const [openMenuId, setOpenMenuId] = useState(null);
  const [saving, setSaving] = useState(false);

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

      if (!q) return true;
      const itemsText = (b.items || []).map((it) => it.name || '').join(' ').toLowerCase();
      return (
        String(b.id || '').toLowerCase().includes(q) ||
        String(b.customerName || '').toLowerCase().includes(q) ||
        String(b.customerPhone || '').toLowerCase().includes(q) ||
        String(b.staffName || '').toLowerCase().includes(q) ||
        itemsText.includes(q)
      );
    });
  }, [activeBookings, statusTab, staffFilter, depositFilter, query]);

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
      isDemo: editingBooking?.isDemo !== undefined ? editingBooking.isDemo : false,
      customerId: formCustomerId || '',
      customerName: cleanName,
      customerPhone: formCustomerPhone.trim(),
      bookingDate: cleanDate,
      bookingTime: formTime.trim() || '09:00',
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
      onCreateOrderFromBooking(booking);
      onLogAudit?.(
        'UPDATE',
        'Đặt lịch & Lịch hẹn',
        `Chuyển lịch hẹn ${booking.id} (${booking.customerName}) sang Quầy POS`
      );
    } else {
      onToast?.('Chức năng chuyển sang Quầy POS chưa được kết nối.', 'error');
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Unified Sticky Toolbar */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap lg:flex-nowrap">
        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap lg:flex-nowrap">
          <div className="relative w-44 xl:w-56 min-w-0 shrink">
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
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 bg-white flex-shrink-0">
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

      {/* Full-Bleed Table (Desktop) + Flat Mobile List View (< md) */}
      <div className="flex-1 min-h-0 overflow-auto">
        <MobileListView
          isEmpty={filtered.length === 0}
          emptyText="Chưa có lịch hẹn nào phù hợp bộ lọc."
        >
          {filtered.map((b) => {
            const stKey = isSoftDeletedRecord(b) ? 'cancelled' : b.status || 'confirmed';
            const stMeta = STATUS_META[stKey] || STATUS_META.confirmed;
            return (
              <MobileListRow
                key={`mob-${b.id}`}
                dimmed={stKey === 'cancelled'}
                onClick={() => openEditDrawer(b)}
                title={`${b.customerName || 'Khách đặt lịch'} • ${(b.items || []).map((it) => it.name).join(', ') || b.note || 'Đặt lịch'}`}
                rightTop={formatVnd(b.depositAmount || 0)}
                subtitle={`${b.id} • ${b.bookingDate || b.dateStr || ''} ${b.bookingTime || b.timeStr || ''}${b.staffName ? ` • ${b.staffName}` : ''}`}
                rightBottom={stMeta.label}
              />
            );
          })}
        </MobileListView>
        <table className="hidden md:table w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700">
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-28">
                Mã lịch
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-36">
                Ngày &amp; Giờ hẹn
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">
                Khách hàng
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">
                Dịch vụ / Món đặt trước
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">
                Phụ trách
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right">
                Tiền cọc
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">
                Trạng thái
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right w-48">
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
                      <div className="font-mono text-[11px] font-light text-slate-900 tabular-nums">
                        {b.bookingTime || b.timeStr || '—'}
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
                      {b.staffName || '—'}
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
                            <span>Chuyển sang Đơn POS</span>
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
                  <span>Chuyển sang Đơn POS</span>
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
