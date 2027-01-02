import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Heart,
  Layers,
  Pause,
  Play,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  Square,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { getBookingDeadlineAlert, sanitizeModuleImageUrl } from '../services/posStore';
import { getTodayKey } from '../services/quota';
import { isSoftDeletedRecord } from '../services/setupProgress';
import { resizeImageToDataUrl } from '../services/shopTheme';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0)) + ' đ';

const HOURS_SLOTS = Array.from({ length: 16 }, (_, idx) => {
  const h = 7 + idx;
  return `${String(h).padStart(2, '0')}:00`;
});

function isoToDmy(iso) {
  const parts = String(iso || '').split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function normalizeDateToIso(val) {
  const s = String(val || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return getTodayKey();
}

function parseHourSlot(timeStr) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(timeStr || '').trim());
  if (!m) return '09:00';
  const hh = Math.max(7, Math.min(22, Number(m[1]) || 9));
  return `${String(hh).padStart(2, '0')}:00`;
}

function resolveIndustryColumns(industryId = '', staffList = [], workspace = null) {
  const ind = String(industryId || '').toLowerCase();
  const activeStaff = (staffList || []).filter((s) => s && !isSoftDeletedRecord(s));

  if (ind === 'sports_fitness') {
    return {
      mode: 'sport',
      label: 'Sân / Bàn Bida',
      columns:
        Array.isArray(workspace?.sportCourts) && workspace.sportCourts.length > 0
          ? workspace.sportCourts
          : [
              { id: 'COURT-1', name: 'Sân 1 (Cầu lông)', peakRate: 120000, offPeakRate: 60000 },
              { id: 'COURT-2', name: 'Sân 2 (Pickleball)', peakRate: 140000, offPeakRate: 70000 },
              { id: 'BIDA-1', name: 'Bàn Bida Lỗ #1', peakRate: 80000, offPeakRate: 50000 },
              { id: 'YOGA-1', name: 'Phòng Lớp nhóm', peakRate: 0, offPeakRate: 0 },
            ],
    };
  }
  if (ind === 'garage') {
    return {
      mode: 'garage',
      label: 'Cầu nâng / Khoang',
      columns: [
        { id: 'BAY-1', name: 'Cầu nâng số 1 (Máy/Gầm)' },
        { id: 'BAY-2', name: 'Cầu nâng số 2 (Bảo dưỡng)' },
        { id: 'BAY-3', name: 'Khoang Sơn / Đồng' },
        { id: 'BAY-4', name: 'Khoang Rửa & Detailing' },
      ],
    };
  }
  if (ind === 'medical_clinic') {
    const docs = activeStaff.map((s) => ({ id: s.id, name: `BS/KTV ${s.name}` }));
    return {
      mode: 'clinic',
      label: 'Bác sĩ / Ghế nha',
      columns:
        docs.length > 0
          ? docs
          : [
              { id: 'DOC-1', name: 'BS. Minh Khôi (Ghế 1)' },
              { id: 'DOC-2', name: 'BS. Thanh Hà (Ghế 2)' },
              { id: 'LAB-ROOM', name: 'Phòng XN / Siêu âm' },
            ],
    };
  }
  if (ind === 'education_tutoring') {
    const teachers = activeStaff.map((s) => ({ id: s.id, name: `GV ${s.name}` }));
    return {
      mode: 'education',
      label: 'Phòng học / Giáo viên',
      columns:
        teachers.length > 0
          ? teachers
          : [
              { id: 'ROOM-A1', name: 'Phòng A1 • IELTS' },
              { id: 'ROOM-A2', name: 'Phòng A2 • Giao tiếp' },
              { id: 'TUTOR-11', name: 'Gia sư 1-1 / Online' },
            ],
    };
  }
  if (ind === 'pet_agri') {
    return {
      mode: 'pet',
      label: 'Groomer / Chuồng Pet',
      columns:
        activeStaff.length > 0
          ? activeStaff.map((s) => ({ id: s.id, name: s.name }))
          : [
              { id: 'GRM-1', name: 'Bàn Tỉa lông 1' },
              { id: 'GRM-2', name: 'Bàn Tắm Spa 2' },
              { id: 'PET-HTL', name: 'Khách sạn Chuồng Pet' },
            ],
    };
  }
  if (ind === 'wedding') {
    return {
      mode: 'wedding',
      label: 'Ekip Sự kiện',
      columns: [
        { id: 'EKIP-PHOTO', name: 'Thợ chụp chính' },
        { id: 'EKIP-MAKEUP', name: 'Makeup & Tóc' },
        { id: 'EKIP-VIDEO', name: 'Quay phim / Đèn' },
        { id: 'EKIP-FITTING', name: 'Thử váy (Fitting)' },
      ],
    };
  }
  if (ind === 'central_kitchen' || ind === 'flower_gift') {
    return {
      mode: 'delivery_slot',
      label: 'Khung giao Bánh / Hoa',
      columns: [
        { id: 'SLOT-MORNING', name: 'Ca Sáng (07:00 - 11:30)' },
        { id: 'SLOT-NOON', name: 'Ca Trưa (11:30 - 14:00)' },
        { id: 'SLOT-AFTERNOON', name: 'Ca Chiều (14:00 - 18:00)' },
        { id: 'SLOT-EVENING', name: 'Ca Tối (18:00 - 22:00)' },
      ],
    };
  }
  const salonCols = activeStaff.map((s, idx) => ({
    id: s.id || `KTV-${idx + 1}`,
    name: `${s.name}${s.role ? ` • ${s.role}` : ''}`,
    bedName: `Giường ${idx + 1}`,
  }));
  return {
    mode: 'salon',
    label: 'KTV / Giường',
    columns:
      salonCols.length > 0
        ? salonCols
        : [
            { id: 'KTV-1', name: 'KTV Minh Anh (Giường 1)', bedName: 'Giường 1' },
            { id: 'KTV-2', name: 'KTV Thảo Vy (Giường 2)', bedName: 'Giường 2' },
            { id: 'KTV-3', name: 'Giường VIP Đôi', bedName: 'Giường VIP' },
          ],
  };
}

const DEFAULT_PET_CAGES = [
  { id: 'CAGE-S1', code: 'Chuồng S1', sizeTier: '< 5kg', dailyRate: 150000, status: 'vacant', petName: '', ownerName: '' },
  { id: 'CAGE-S2', code: 'Chuồng S2', sizeTier: '< 5kg', dailyRate: 150000, status: 'occupied', petName: 'Poodle Bông', ownerName: 'Chị Ngọc' },
  { id: 'CAGE-M1', code: 'Chuồng M1', sizeTier: '5 - 15kg', dailyRate: 220000, status: 'occupied', petName: 'Corgi Milo', ownerName: 'Anh Huy' },
  { id: 'CAGE-M2', code: 'Chuồng M2', sizeTier: '5 - 15kg', dailyRate: 220000, status: 'vacant', petName: '', ownerName: '' },
  { id: 'CAGE-L1', code: 'Phòng VIP L1', sizeTier: '> 15kg', dailyRate: 320000, status: 'vacant', petName: '', ownerName: '' },
];

const DEFAULT_GYM_CLASSES = [
  { id: 'CLS-1', title: 'Yoga Hatha Sáng', time: '08:00 - 09:00', coach: 'HLV Mai Anh', capacity: 15, enrolled: 12, checkedInCount: 8 },
  { id: 'CLS-2', title: 'Pilates Core', time: '17:30 - 18:30', coach: 'HLV Minh Thư', capacity: 12, enrolled: 11, checkedInCount: 0 },
  { id: 'CLS-3', title: 'Kickboxing Nhóm', time: '19:00 - 20:00', coach: 'HLV Quốc Bảo', capacity: 20, enrolled: 14, checkedInCount: 0 },
];

export function BookingsDayTimeline({
  bookings = [],
  staffList = [],
  products = [],
  workspace = null,
  industryId = '',
  selectedDate: externalDate = '',
  onSelectBooking,
  onQuickReschedule,
  onCreateBooking,
  onCreateOrderFromBooking,
  onSaveSubdoc,
  onToast,
  onLogAudit,
}) {
  const [selectedDateIso, setSelectedDateIso] = useState(() => externalDate || getTodayKey());
  const [subView, setSubView] = useState('timeline'); // 'timeline' | 'resources' | 'cake_flower'
  const [searchQuery, setSearchQuery] = useState('');
  const [draggingBookingId, setDraggingBookingId] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Quick reschedule & detail drawer
  const [activeBooking, setActiveBooking] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    bookingTime: '09:00',
    staffId: '',
    isRequestedStaff: false,
    confirmedPhotoUrl: '',
    cardBannerText: '',
  });
  const [confirmOrderBooking, setConfirmOrderBooking] = useState(null);

  // Salon bed status map: { [colId]: { status: 'empty' | 'busy' | 'cleaning', remainingMins: number } }
  const [bedStatuses, setBedStatuses] = useState({});
  // Badminton/Billiards live timers: { [courtId]: { running: boolean, startedAtMs: number, elapsedSec: number, isPeak: boolean } }
  const [courtTimers, setCourtTimers] = useState({});
  const [gymClasses, setGymClasses] = useState(DEFAULT_GYM_CLASSES);
  const [petCages, setPetCages] = useState(() =>
    Array.isArray(workspace?.petCages) && workspace.petCages.length > 0 ? workspace.petCages : DEFAULT_PET_CAGES
  );

  useEffect(() => {
    if (externalDate) setSelectedDateIso(normalizeDateToIso(externalDate));
  }, [externalDate]);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const resourceCfg = useMemo(
    () => resolveIndustryColumns(industryId || workspace?.industryId || workspace?.industry, staffList, workspace),
    [industryId, workspace, staffList]
  );

  const dayBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (bookings || []).filter((b) => {
      if (!b || isSoftDeletedRecord(b) || b.status === 'cancelled') return false;
      const bIso = normalizeDateToIso(b.bookingDate || b.dateStr || b.date);
      if (subView === 'timeline' && bIso !== selectedDateIso) return false;
      if (!q) return true;
      return (
        String(b.id || '').toLowerCase().includes(q) ||
        String(b.customerName || '').toLowerCase().includes(q) ||
        String(b.customerPhone || '').toLowerCase().includes(q) ||
        String(b.staffName || '').toLowerCase().includes(q) ||
        String(b.cardBannerText || b.note || '').toLowerCase().includes(q)
      );
    });
  }, [bookings, selectedDateIso, subView, searchQuery]);

  const bkgDeadlines = useMemo(() => {
    return (bookings || [])
      .filter(
        (b) =>
          b &&
          !isSoftDeletedRecord(b) &&
          b.status !== 'cancelled' &&
          b.status !== 'completed' &&
          (String(b.id || '').startsWith('BKG-') || b.bookingType === 'cake_flower' || Boolean(b.cardBannerText))
      )
      .map((b) => {
        const meta = getBookingDeadlineAlert(b, nowMs);
        const minsLeft = meta.diffMs !== null ? Math.round(meta.diffMs / 60000) : null;
        let urgency = 'normal';
        let urgencyLabel = 'Đúng tiến độ';
        if (minsLeft !== null) {
          if (minsLeft < 0) {
            urgency = 'overdue';
            urgencyLabel = `Trễ ${Math.abs(minsLeft)}p`;
          } else if (minsLeft <= 60) {
            urgency = 'urgent_60m';
            urgencyLabel = `Gấp < 60p (${minsLeft}p)`;
          } else if (minsLeft <= 180) {
            urgency = 'kds_3h';
            urgencyLabel = `Đẩy KDS < 3h (${Math.round(minsLeft / 60)}g)`;
          }
        }
        return { ...b, minsLeft, urgency, urgencyLabel };
      })
      .sort((a, b) => (a.minsLeft ?? 99999) - (b.minsLeft ?? 99999));
  }, [bookings, nowMs]);

  const resolveColumnIdForBooking = (b) => {
    if (!b) return resourceCfg.columns[0]?.id || '';
    const byId = resourceCfg.columns.find((c) => c.id === b.staffId || c.id === b.resourceId);
    if (byId) return byId.id;
    const byName = resourceCfg.columns.find(
      (c) => b.staffName && c.name.toLowerCase().includes(String(b.staffName).toLowerCase())
    );
    if (byName) return byName.id;
    const hourStr = parseHourSlot(b.bookingTime || b.timeStr || b.time);
    if (resourceCfg.mode === 'delivery_slot') {
      const h = Number(hourStr.slice(0, 2)) || 9;
      if (h < 12) return 'SLOT-MORNING';
      if (h < 14) return 'SLOT-NOON';
      if (h < 18) return 'SLOT-AFTERNOON';
      return 'SLOT-EVENING';
    }
    return resourceCfg.columns[0]?.id || '';
  };

  const openRescheduleDrawer = (b) => {
    setActiveBooking(b);
    setRescheduleForm({
      bookingTime: b.bookingTime || b.timeStr || b.time || '09:00',
      staffId: resolveColumnIdForBooking(b),
      isRequestedStaff: Boolean(b.isRequestedStaff),
      confirmedPhotoUrl: b.confirmedPhotoUrl || '',
      cardBannerText: b.cardBannerText || '',
    });
  };

  const handleApplyReschedule = async (booking, nextTime, nextColId, extraPatch = {}) => {
    const col = resourceCfg.columns.find((c) => c.id === nextColId);
    const patch = {
      ...booking,
      bookingTime: nextTime,
      time: nextTime,
      staffId: col?.id || nextColId || booking.staffId || '',
      staffName: col?.name || booking.staffName || '',
      resourceId: col?.id || nextColId || '',
      ...extraPatch,
    };
    if (typeof onQuickReschedule === 'function') {
      await onQuickReschedule(booking, patch);
    } else if (typeof onSaveSubdoc === 'function') {
      await onSaveSubdoc('bookings', patch);
    }
    onLogAudit?.(
      'UPDATE',
      'Lịch Timeline',
      `Điều chỉnh lịch ${booking.id} sang ${nextTime}${col ? ` • ${col.name}` : ''}`
    );
    onToast?.(`Đã cập nhật lịch ${booking.id} (${nextTime}${col ? ` • ${col.name}` : ''}).`, 'success');
  };

  const handleSaveDrawer = async (e) => {
    e?.preventDefault?.();
    if (!activeBooking) return;
    await handleApplyReschedule(activeBooking, rescheduleForm.bookingTime, rescheduleForm.staffId, {
      isRequestedStaff: rescheduleForm.isRequestedStaff,
      confirmedPhotoUrl: sanitizeModuleImageUrl(rescheduleForm.confirmedPhotoUrl),
      cardBannerText: rescheduleForm.cardBannerText.trim(),
    });
    setActiveBooking(null);
  };

  const handleUploadConfirmedPhoto = async (file) => {
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 260);
      setRescheduleForm((p) => ({ ...p, confirmedPhotoUrl: dataUrl }));
      onToast?.('Đã đính kèm ảnh thành phẩm trước khi giao.', 'success');
    } catch {
      onToast?.('Không thể đọc ảnh đã chọn.', 'error');
    }
  };

  const toggleSalonBedStatus = (colId) => {
    const order = ['empty', 'busy', 'cleaning'];
    setBedStatuses((prev) => {
      const cur = prev[colId]?.status || 'empty';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      return {
        ...prev,
        [colId]: {
          status: next,
          remainingMins: next === 'busy' ? 45 : 0,
        },
      };
    });
  };

  const toggleCourtTimer = (court) => {
    setCourtTimers((prev) => {
      const cur = prev[court.id] || { running: false, startedAtMs: 0, elapsedSec: 0, isPeak: true };
      if (cur.running) {
        const added = Math.max(0, Math.round((Date.now() - cur.startedAtMs) / 1000));
        return {
          ...prev,
          [court.id]: { ...cur, running: false, startedAtMs: 0, elapsedSec: cur.elapsedSec + added },
        };
      }
      return {
        ...prev,
        [court.id]: { ...cur, running: true, startedAtMs: Date.now() },
      };
    });
  };

  const handleCheckInGymClass = (clsId) => {
    setGymClasses((prev) =>
      prev.map((c) => {
        if (c.id !== clsId) return c;
        const nextChecked = Math.min(c.capacity, c.checkedInCount + 1);
        return { ...c, checkedInCount: nextChecked };
      })
    );
    onToast?.('Đã điểm danh 1 học viên vào lớp nhóm.', 'success');
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Sticky Toolbar */}
      <header className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <div className="relative w-40 sm:w-44 xl:w-52 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm khách, KTV, thiệp..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-800"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <input
            type="date"
            value={selectedDateIso}
            onChange={(e) => setSelectedDateIso(e.target.value || getTodayKey())}
            className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-800"
          />

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0">
            {[
              { id: 'timeline', label: 'Lịch Timeline' },
              { id: 'resources', label: 'Giường / Sân / Chuồng' },
              { id: 'cake_flower', label: `Giao giờ BKG (${bkgDeadlines.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubView(t.id)}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition whitespace-nowrap ${
                  subView === t.id
                    ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden xl:inline text-[11px] text-slate-500">
            Cột: <strong className="text-slate-800">{resourceCfg.label}</strong>
          </span>
          {onCreateBooking && (
            <button
              type="button"
              onClick={() =>
                onCreateBooking({
                  bookingDate: isoToDmy(selectedDateIso),
                  bookingTime: '09:00',
                })
              }
              className="h-9 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Đặt lịch
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-auto">
        {subView === 'timeline' && (
          <>
            {/* Mobile Agenda View */}
            <MobileListView
              isEmpty={dayBookings.length === 0}
              emptyText={`Chưa có lịch hẹn nào ngày ${isoToDmy(selectedDateIso)}.`}
            >
              {dayBookings.map((b) => (
                <MobileListRow
                  key={`mob-tl-${b.id}`}
                  onClick={() => openRescheduleDrawer(b)}
                  title={`${b.bookingTime || b.timeStr || '09:00'} • ${b.customerName || 'Khách hẹn'}`}
                  rightTop={
                    b.isRequestedStaff ? (
                      <span className="text-[11px] font-semibold text-amber-700">Request thợ</span>
                    ) : (
                      <span>{b.id}</span>
                    )
                  }
                  subtitle={`${b.staffName || 'Chưa phân công'} • ${(b.items || []).map((i) => i.name).join(', ') || b.serviceSummary || b.note || 'Dịch vụ'}`}
                  footer={
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmOrderBooking(b);
                      }}
                      className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
                    >
                      Lên đơn POS
                    </button>
                  }
                />
              ))}
            </MobileListView>

            {/* Desktop/iPad Google Calendar Day Timeline Grid */}
            <div className="hidden md:block min-w-[780px]">
              {/* Column Headers */}
              <div
                className="sticky top-0 z-20 grid border-b border-slate-200 bg-white"
                style={{ gridTemplateColumns: `76px repeat(${resourceCfg.columns.length}, minmax(170px, 1fr))` }}
              >
                <div className="px-3 py-2.5 text-[11px] font-semibold text-slate-500 border-r border-slate-200">
                  Giờ
                </div>
                {resourceCfg.columns.map((col) => {
                  const bedState = bedStatuses[col.id]?.status || 'empty';
                  return (
                    <div
                      key={col.id}
                      className="px-3 py-2 border-r border-slate-100 flex items-center justify-between gap-1.5"
                    >
                      <span className="text-xs font-bold text-slate-900 truncate">{col.name}</span>
                      {resourceCfg.mode === 'salon' && (
                        <button
                          type="button"
                          onClick={() => toggleSalonBedStatus(col.id)}
                          className={`px-1.5 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                            bedState === 'busy'
                              ? 'bg-amber-50 text-amber-700'
                              : bedState === 'cleaning'
                              ? 'bg-sky-50 text-sky-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {bedState === 'busy' ? 'Đang làm' : bedState === 'cleaning' ? 'Chờ vệ sinh' : 'Trống'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Hour Rows */}
              <div className="divide-y divide-slate-100">
                {HOURS_SLOTS.map((hourStr) => (
                  <div
                    key={hourStr}
                    className="grid min-h-[68px]"
                    style={{ gridTemplateColumns: `76px repeat(${resourceCfg.columns.length}, minmax(170px, 1fr))` }}
                  >
                    <div className="px-3 py-2 text-xs font-semibold text-slate-500 tabular-nums border-r border-slate-200 bg-slate-50/40">
                      {hourStr}
                    </div>
                    {resourceCfg.columns.map((col) => {
                      const slotBookings = dayBookings.filter(
                        (b) =>
                          parseHourSlot(b.bookingTime || b.timeStr || b.time) === hourStr &&
                          resolveColumnIdForBooking(b) === col.id
                      );
                      return (
                        <div
                          key={`${hourStr}-${col.id}`}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            const bId = e.dataTransfer.getData('text/plain') || draggingBookingId;
                            const found = dayBookings.find((x) => x.id === bId);
                            if (found) {
                              handleApplyReschedule(found, hourStr, col.id);
                            }
                            setDraggingBookingId('');
                          }}
                          onDoubleClick={() =>
                            onCreateBooking?.({
                              bookingDate: isoToDmy(selectedDateIso),
                              bookingTime: hourStr,
                              staffId: col.id,
                              staffName: col.name,
                            })
                          }
                          className="p-1.5 border-r border-slate-100 space-y-1 hover:bg-slate-50/60 transition"
                        >
                          {slotBookings.map((b) => {
                            const dl = getBookingDeadlineAlert(b, nowMs);
                            return (
                              <div
                                key={b.id}
                                draggable
                                onDragStart={(e) => {
                                  setDraggingBookingId(b.id);
                                  e.dataTransfer.setData('text/plain', b.id);
                                }}
                                onClick={() => {
                                  openRescheduleDrawer(b);
                                  onSelectBooking?.(b);
                                }}
                                className="rounded-lg border border-slate-200 border-l-2 border-l-[var(--fdl-primary)] bg-white p-2 cursor-pointer hover:shadow-xs transition space-y-1"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-bold text-slate-900 truncate">
                                    {b.bookingTime || hourStr} • {b.customerName || 'Khách hẹn'}
                                  </span>
                                  {b.isRequestedStaff && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[11px] font-semibold shrink-0">
                                      Request
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-600 truncate">
                                  {(b.items || []).map((i) => i.name).join(', ') || b.serviceSummary || b.note || 'Đặt lịch'}
                                </p>
                                <div className="flex items-center justify-between gap-1 pt-0.5">
                                  <span
                                    className={`text-[11px] font-medium ${
                                      dl.level === 'overdue'
                                        ? 'text-rose-600'
                                        : dl.level === 'due_soon'
                                        ? 'text-amber-700'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {dl.label || b.id}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConfirmOrderBooking(b);
                                    }}
                                    className="px-2 py-0.5 rounded bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold hover:brightness-95"
                                  >
                                    Lên đơn
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {subView === 'resources' && (
          <div className="p-4 xl:p-5 space-y-6">
            {/* Salon Bed / Chair Status */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">1. Trạng thái Giường / Ghế Salon & Spa</h3>
                <span className="text-[11px] text-slate-500">Chạm để xoay trạng thái: Trống / Đang làm / Chờ vệ sinh</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {resourceCfg.columns.map((col, idx) => {
                  const st = bedStatuses[col.id]?.status || (idx === 0 ? 'busy' : 'empty');
                  const rem = bedStatuses[col.id]?.remainingMins ?? (idx === 0 ? 28 : 0);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => toggleSalonBedStatus(col.id)}
                      className="text-left p-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">{col.bedName || col.name}</span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            st === 'busy'
                              ? 'bg-amber-500'
                              : st === 'cleaning'
                              ? 'bg-sky-500'
                              : 'bg-[var(--fdl-primary)]'
                          }`}
                        />
                      </div>
                      <p className="text-[11px] text-slate-600 truncate">{col.name}</p>
                      <p className="text-xs font-semibold text-slate-800">
                        {st === 'busy'
                          ? `Đang làm (còn ${rem} phút)`
                          : st === 'cleaning'
                          ? 'Chờ vệ sinh / khử trùng'
                          : 'Đang trống • Sẵn sàng'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Badminton / Billiards Peak vs Off-Peak Pricing & Live Timer */}
            <section className="space-y-2.5 border-t border-slate-200 pt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">2. Đồng hồ Sân Cầu lông / Pickleball & Bàn Bida (Giờ Vàng / Thường)</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  { id: 'COURT-1', name: 'Sân 1 (Cầu lông)', peakRate: 120000, offPeakRate: 60000 },
                  { id: 'COURT-2', name: 'Sân 2 (Pickleball)', peakRate: 140000, offPeakRate: 70000 },
                  { id: 'BIDA-1', name: 'Bàn Bida Lỗ #1', peakRate: 80000, offPeakRate: 50000 },
                ].map((court) => {
                  const timer = courtTimers[court.id] || { running: false, startedAtMs: 0, elapsedSec: 0, isPeak: true };
                  const liveSec =
                    timer.elapsedSec +
                    (timer.running ? Math.max(0, Math.round((nowMs - timer.startedAtMs) / 1000)) : 0);
                  const rate = timer.isPeak ? court.peakRate : court.offPeakRate;
                  const amount = Math.round((liveSec / 3600) * rate);
                  const mm = Math.floor(liveSec / 60);
                  const ss = liveSec % 60;
                  return (
                    <div key={court.id} className="rounded-xl border border-slate-200 p-3.5 bg-white space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">{court.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCourtTimers((p) => ({
                              ...p,
                              [court.id]: { ...(p[court.id] || timer), isPeak: !timer.isPeak },
                            }))
                          }
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            timer.isPeak ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {timer.isPeak ? `Giờ vàng ${formatVnd(court.peakRate)}/h` : `Giờ thường ${formatVnd(court.offPeakRate)}/h`}
                        </button>
                      </div>
                      <div className="flex items-baseline justify-between">
                        <span className="text-base font-bold font-heading text-slate-900 tabular-nums">
                          {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
                        </span>
                        <span className="text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums">
                          {formatVnd(amount)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleCourtTimer(court)}
                          className="flex-1 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1"
                        >
                          {timer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          {timer.running ? 'Tạm dừng' : 'Bắt đầu giờ'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onCreateOrderFromBooking?.({
                              id: court.id,
                              customerName: `Khách ${court.name}`,
                              items: [
                                {
                                  id: court.id,
                                  name: `${court.name} (${Math.max(1, mm)} phút)`,
                                  price: Math.max(rate / 2, amount),
                                  qty: 1,
                                },
                              ],
                            });
                            setCourtTimers((p) => ({
                              ...p,
                              [court.id]: { running: false, startedAtMs: 0, elapsedSec: 0, isPeak: timer.isPeak },
                            }));
                          }}
                          className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
                        >
                          Tính tiền
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Gym Group Classes */}
            <section className="space-y-2.5 border-t border-slate-200 pt-5">
              <h3 className="text-xs font-bold text-slate-900">3. Lớp Tập Nhóm (Yoga / Pilates / Lớp học) & Điểm danh 1 chạm</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {gymClasses.map((cls) => (
                  <div key={cls.id} className="rounded-xl border border-slate-200 p-3.5 bg-white space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{cls.title}</span>
                      <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)] tabular-nums">
                        {cls.enrolled}/{cls.capacity} học viên
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {cls.time} • {cls.coach} • Đã điểm danh: {cls.checkedInCount}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCheckInGymClass(cls.id)}
                      className="w-full h-8 rounded-lg border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold"
                    >
                      Điểm danh +1 học viên
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Pet Hotel Cage Map by weight */}
            <section className="space-y-2.5 border-t border-slate-200 pt-5">
              <h3 className="text-xs font-bold text-slate-900">4. Sơ đồ Chuồng Khách sạn Pet theo cân nặng (&lt;5kg / 5-15kg / &gt;15kg)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {petCages.map((cage) => {
                  const occupied = cage.status === 'occupied';
                  return (
                    <div key={cage.id} className="rounded-xl border border-slate-200 p-3 bg-white space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">{cage.code}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-slate-700">
                          {cage.sizeTier}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 tabular-nums">{formatVnd(cage.dailyRate)}/ngày</p>
                      <p className="text-[11px] font-medium text-slate-800 truncate">
                        {occupied ? `${cage.petName} (${cage.ownerName})` : 'Chuồng trống'}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setPetCages((prev) =>
                            prev.map((c) =>
                              c.id === cage.id
                                ? {
                                    ...c,
                                    status: occupied ? 'vacant' : 'occupied',
                                    petName: occupied ? '' : 'Bé mới nhận',
                                    ownerName: occupied ? '' : 'Khách lưu trú',
                                  }
                                : c
                            )
                          )
                        }
                        className="w-full h-7 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                      >
                        {occupied ? 'Trả chuồng' : 'Nhận Pet'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {subView === 'cake_flower' && (
          <>
            <MobileListView
              isEmpty={bkgDeadlines.length === 0}
              emptyText="Chưa có đơn đặt bánh / hoa BKG- theo giờ giao."
            >
              {bkgDeadlines.map((b) => (
                <MobileListRow
                  key={`mob-bkg-${b.id}`}
                  onClick={() => openRescheduleDrawer(b)}
                  title={`${b.id} • ${b.customerName || 'Khách đặt'}`}
                  rightTop={
                    <span
                      className={`text-[11px] font-bold ${
                        b.urgency === 'overdue' || b.urgency === 'urgent_60m'
                          ? 'text-rose-600'
                          : b.urgency === 'kds_3h'
                          ? 'text-amber-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {b.urgencyLabel}
                    </span>
                  }
                  subtitle={`${b.bookingDate || b.deliveryDate || ''} ${b.bookingTime || b.deliveryTime || ''}${b.cardBannerText ? ` • Thiệp: ${b.cardBannerText}` : ''}`}
                />
              ))}
            </MobileListView>

            <table className="hidden md:table w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-700">
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-28">Mã BKG</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-36">Giờ giao & Cảnh báo</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Khách & Nội dung Thiệp / Băng-rôn</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-32">Ảnh mẫu / Xác nhận</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-36 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {bkgDeadlines.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-slate-900 tabular-nums">{b.id}</td>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900 tabular-nums">
                        {b.bookingDate || b.deliveryDate || ''} {b.bookingTime || b.deliveryTime || ''}
                      </p>
                      <span
                        className={`inline-block mt-0.5 text-[11px] font-semibold ${
                          b.urgency === 'overdue' || b.urgency === 'urgent_60m'
                            ? 'text-rose-600'
                            : b.urgency === 'kds_3h'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {b.urgencyLabel}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900">
                        {b.customerName} {b.customerPhone ? `• ${b.customerPhone}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {b.cardBannerText ? `Thiệp/Băng-rôn: "${b.cardBannerText}"` : b.note || 'Chưa ghi nội dung thiệp'}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        {b.sampleImageUrl && (
                          <img src={b.sampleImageUrl} alt="Mẫu" className="w-9 h-9 rounded border border-slate-200 object-cover" />
                        )}
                        {b.confirmedPhotoUrl && (
                          <img src={b.confirmedPhotoUrl} alt="Thành phẩm" className="w-9 h-9 rounded border border-[var(--fdl-primary)] object-cover" />
                        )}
                        {!b.sampleImageUrl && !b.confirmedPhotoUrl && (
                          <span className="text-[11px] text-slate-400">Chưa có ảnh</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openRescheduleDrawer(b)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                      >
                        Úp ảnh / Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmOrderBooking(b)}
                        className="h-8 px-2.5 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
                      >
                        Lên đơn
                      </button>
                    </td>
                  </tr>
                ))}
                {bkgDeadlines.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-500">
                      Chưa có đơn đặt bánh kem / hoa tươi (BKG-) nào sắp tới giờ giao.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </>
        )}
      </div>

      {/* Quick Reschedule & BKG Photo Drawer */}
      <SideDrawer
        open={Boolean(activeBooking)}
        onClose={() => setActiveBooking(null)}
        title={`Điều chỉnh lịch ${activeBooking?.id || ''}`}
        subtitle={`${activeBooking?.customerName || ''} • ${activeBooking?.customerPhone || ''}`}
        onSubmit={handleSaveDrawer}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                const target = activeBooking;
                setActiveBooking(null);
                if (target) setConfirmOrderBooking(target);
              }}
              className="h-9 px-3 rounded-lg border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] text-xs font-semibold mr-auto"
            >
              Lên đơn POS
            </button>
            <button
              type="button"
              onClick={() => setActiveBooking(null)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
            >
              Lưu thay đổi
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Giờ hẹn</label>
              <input
                type="time"
                value={rescheduleForm.bookingTime}
                onChange={(e) => setRescheduleForm((p) => ({ ...p, bookingTime: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">{resourceCfg.label}</label>
              <SaasSelect
                size="md"
                value={rescheduleForm.staffId}
                onChange={(v) => setRescheduleForm((p) => ({ ...p, staffId: v }))}
                options={resourceCfg.columns.map((c) => ({ value: c.id, label: c.name }))}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={rescheduleForm.isRequestedStaff}
              onChange={(e) => setRescheduleForm((p) => ({ ...p, isRequestedStaff: e.target.checked }))}
              className="accent-[var(--fdl-primary)]"
            />
            Khách chọn thợ cố định (Request)
          </label>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <label className="text-[11px] font-semibold text-slate-700 block">
              Nội dung Thiệp / Chữ viết bánh / Băng-rôn
            </label>
            <input
              type="text"
              value={rescheduleForm.cardBannerText}
              onChange={(e) => setRescheduleForm((p) => ({ ...p, cardBannerText: e.target.value }))}
              placeholder="VD: Chúc mừng khai trương Hồng Phát"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <label className="text-[11px] font-semibold text-slate-700 block">
              Ảnh thành phẩm xác nhận trước khi giao
            </label>
            <div className="flex items-center gap-3">
              {rescheduleForm.confirmedPhotoUrl ? (
                <img
                  src={rescheduleForm.confirmedPhotoUrl}
                  alt="Ảnh xác nhận"
                  className="w-16 h-16 rounded-lg border border-slate-200 object-cover"
                />
              ) : null}
              <label className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                Chọn ảnh thành phẩm
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadConfirmedPhoto(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>
        </div>
      </SideDrawer>

      {/* Confirm 1-Click POS Order */}
      <ConfirmDialog
        open={Boolean(confirmOrderBooking)}
        title="Chuyển lịch hẹn sang Quầy POS?"
        description={`Đẩy lịch hẹn ${confirmOrderBooking?.id || ''} (${confirmOrderBooking?.customerName || ''}) vào Quầy thu tiền POS để tính tiền và trừ tiền cọc (nếu có).`}
        confirmLabel="Mở trên POS"
        tone="primary"
        onConfirm={() => {
          if (confirmOrderBooking) {
            onCreateOrderFromBooking?.(confirmOrderBooking);
          }
        }}
        onClose={() => setConfirmOrderBooking(null)}
      />
    </div>
  );
}

export default BookingsDayTimeline;
