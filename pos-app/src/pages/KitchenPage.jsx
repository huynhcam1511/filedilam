import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  LogOut,
  Printer,
  Search,
  ShoppingCart,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import ReceiptModal from '../components/ReceiptModal';
import { playPosSuccessChime } from '../services/posStore';
import { isSoftDeletedRecord } from '../services/setupProgress';
import {
  getNextKitchenTicketStatus,
  KITCHEN_STATIONS,
  KITCHEN_TICKET_STATUSES,
  resolveItemStation,
} from '../services/kitchenTickets';
import { translateAppError } from '../services/errorMessages';

const STATUS_META = {
  pending: {
    label: 'Chờ làm',
    actionLabel: 'Bắt đầu làm',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-700',
  },
  preparing: {
    label: 'Đang làm',
    actionLabel: 'Xong món',
    dotClass: 'bg-sky-500',
    textClass: 'text-sky-700',
  },
  ready: {
    label: 'Xong món',
    actionLabel: 'Đã ra bàn',
    dotClass: 'bg-[var(--fdl-primary)]',
    textClass: 'text-[var(--fdl-primary-text)]',
  },
  served: {
    label: 'Đã ra bàn',
    actionLabel: '',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600',
  },
  cancelled: {
    label: 'Đã hủy',
    actionLabel: '',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-600',
  },
};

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
  workspace = null,
  shopBrand = null,
  preset = null,
  user = null,
  resolvedShopName = '',
  roleMode = 'owner',
  canEnterManagement = true,
  onSaveSubdoc,
  onDeleteSubdoc,
  onGoPos,
  onExitKitchenToManagement,
  onSignOut,
  onOpenTour,
  onLogAudit,
  onToast,
}) {
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState('tickets'); // 'tickets' | 'items'
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [stationFilter, setStationFilter] = useState('all');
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
  const [printTicket, setPrintTicket] = useState(null);
  const [confirmCancelTicket, setConfirmCancelTicket] = useState(null);

  const seenPendingIdsRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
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
    activeTickets.forEach((t) => {
      const st = String(t.status || 'pending').toLowerCase();
      if (st === 'pending') pending += 1;
      else if (st === 'preparing') preparing += 1;
      else if (st === 'ready') ready += 1;
      else if (st === 'served') served += 1;
    });
    return { pending, preparing, ready, served };
  }, [activeTickets]);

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
            : items.filter((it) => resolveItemStation(it) === stationFilter);
        return { ...t, _visibleItems: stationItems };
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
      const { _visibleItems: _omit, ...cleanTicket } = ticket;
      await onSaveSubdoc?.('kitchen_tickets', {
        ...cleanTicket,
        status: nextStatus,
        items: nextItems,
        updatedAtMs: Date.now(),
      });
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
      const { _visibleItems: _omit, ...cleanTicket } = ticket;
      await onSaveSubdoc?.('kitchen_tickets', {
        ...cleanTicket,
        status: nextTicketStatus,
        items: nextItems,
        updatedAtMs: Date.now(),
      });
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể cập nhật trạng thái món.'), 'error');
    } finally {
      setBusyTicketId('');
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
          itemStatus: it.itemStatus || 'pending',
        });
      });
    });
    return Array.from(map.values()).sort((a, b) => b.totalQty - a.totalQty);
  }, [filteredTickets, statusFilter]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Standalone Full-Screen Kitchen / Bar Header */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap lg:flex-nowrap">
        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap lg:flex-nowrap">
          <div className="hidden sm:inline-flex items-center gap-2 pr-2 mr-1 border-r border-slate-200 shrink-0">
            <img
              src={shopBrand?.logoUrl || '/assets/logo.jpg'}
              alt=""
              className="w-7 h-7 rounded-lg object-cover border border-slate-200"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate max-w-[140px]">
                {resolvedShopName || shopBrand?.shopName || 'Bếp / Bar'}
              </div>
              <div className="text-[11px] font-medium text-[var(--fdl-primary-text)] leading-none">
                Cổng Bếp / Pha chế
              </div>
            </div>
          </div>

          <div className="relative w-44 sm:w-52 min-w-0 shrink">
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

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 shrink-0">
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
              { value: 'served', label: `Đã ra bàn (${kpis.served})` },
              { value: 'ALL', label: 'Tất cả phiếu' },
              { value: 'cancelled', label: 'Đã hủy' },
            ]}
          />

          <FilterDropdown
            label="Quầy"
            value={stationFilter}
            onChange={setStationFilter}
            options={KITCHEN_STATIONS.map((st) => ({ value: st.id, label: st.label }))}
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            title={soundEnabled ? 'Đang bật chuông báo món mới' : 'Đang tắt chuông báo'}
            aria-label="Bật tắt chuông báo bếp"
            className={`h-9 w-9 rounded-lg border inline-flex items-center justify-center transition ${
              soundEnabled
                ? 'border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => onOpenTour?.('kitchen')}
            title="Hướng dẫn nhanh"
            aria-label="Hướng dẫn nhanh"
            className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center transition shrink-0"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {typeof onGoPos === 'function' && roleMode !== 'kitchen' && (
            <button
              type="button"
              onClick={onGoPos}
              className="h-9 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
              <span>Quầy POS</span>
            </button>
          )}

          {canEnterManagement && typeof onExitKitchenToManagement === 'function' && roleMode !== 'kitchen' && (
            <button
              type="button"
              onClick={onExitKitchenToManagement}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
              <span>Quản lý</span>
            </button>
          )}

          {user && typeof onSignOut === 'function' && (
            <button
              type="button"
              onClick={onSignOut}
              title="Đăng xuất"
              aria-label="Đăng xuất"
              className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-xs font-medium text-slate-700 hover:text-rose-700 inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Đăng xuất</span>
            </button>
          )}
        </div>
      </header>

      {/* Flat Divider KPI Strip (4 cols) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Chờ làm</p>
          <p className="text-base font-bold text-amber-700 tabular-nums mt-0.5">{kpis.pending}</p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Đang làm</p>
          <p className="text-base font-bold text-sky-700 tabular-nums mt-0.5">{kpis.preparing}</p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Xong món</p>
          <p className="text-base font-bold text-[var(--fdl-primary-text)] tabular-nums mt-0.5">{kpis.ready}</p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Đã ra bàn</p>
          <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">{kpis.served}</p>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 min-h-0 overflow-auto bg-white">
        {viewMode === 'items' ? (
          <div className="p-4 sm:p-5">
            {groupedItemsList.length === 0 ? (
              <div className="py-16 text-center space-y-2 border-t border-b border-slate-100">
                <ChefHat className="w-8 h-8 mx-auto text-slate-300" />
                <div className="text-xs font-semibold text-slate-900">Không có món đang chờ chế biến</div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {groupedItemsList.map((grp) => (
                  <div key={grp.key} className="rounded-xl border border-slate-200 bg-white flex flex-col overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-2 bg-slate-50/40">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {grp.name}
                          {grp.variantName ? ` (${grp.variantName})` : ''}
                        </div>
                        {grp.note && (
                          <div className="text-[11px] font-medium text-amber-700 mt-0.5">{grp.note}</div>
                        )}
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-bold tabular-nums shrink-0">
                        Tổng {grp.totalQty}
                      </span>
                    </div>
                    <div className="p-3 divide-y divide-slate-100">
                      {grp.occurrences.map((occ, idx) => (
                        <div key={`${grp.key}-${idx}`} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900">{occ.tableName}</span>
                            <span className="text-slate-500 ml-1.5 font-mono text-[11px]">{occ.ticket.id}</span>
                            <span className="ml-2 font-bold text-[var(--fdl-primary-text)] tabular-nums">{occ.qty}×</span>
                          </div>
                          <button
                            type="button"
                            disabled={busyTicketId === occ.ticket.id}
                            onClick={() => handleToggleItemStatus(occ.ticket, occ.itemIndex)}
                            className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 shrink-0"
                          >
                            {occ.itemStatus === 'ready' ? 'Đã xong' : 'Xong phần này'}
                          </button>
                        </div>
                      ))}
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
            const elapsed = formatElapsedMinutes(ticket.createdAtMs, nowMs);
            const timeLabel = formatTimeHm(ticket.createdAtMs || ticket.createdAt);

            return (
              <MobileListRow
                key={`mob-${ticket.id}`}
                title={`${ticket.tableName || 'Tại quầy'} • ${ticket.id}`}
                rightTop={
                  <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                    <span>{meta.label}</span>
                  </span>
                }
                subtitle={`${visibleItems.reduce((s, it) => s + (Number(it.qty) || 0), 0)} món${
                  timeLabel ? ` • ${timeLabel}` : ''
                }${elapsed ? ` (${elapsed})` : ''}`}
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
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPrintTicket(ticket)}
                          className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5 text-slate-500" />
                          <span>In phiếu</span>
                        </button>
                        {!isCancelled && (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelTicket(ticket)}
                            className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-rose-600 inline-flex items-center gap-1"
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
                          className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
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

        {/* Desktop Ticket Grid (md+) */}
        <div className="hidden md:block p-5">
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
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
              {filteredTickets.map((ticket) => {
                const isCancelled = isSoftDeletedRecord(ticket);
                const stKey = isCancelled ? 'cancelled' : String(ticket.status || 'pending').toLowerCase();
                const meta = STATUS_META[stKey] || STATUS_META.pending;
                const visibleItems = ticket._visibleItems || [];
                const elapsed = formatElapsedMinutes(ticket.createdAtMs, nowMs);
                const timeLabel = formatTimeHm(ticket.createdAtMs || ticket.createdAt);
                const totalDishQty = visibleItems.reduce((s, it) => s + (Number(it.qty) || 0), 0);

                return (
                  <div
                    key={ticket.id}
                    className="rounded-lg border border-slate-200 bg-white flex flex-col overflow-hidden"
                  >
                    {/* Card Header */}
                    <div className="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {ticket.tableName || 'Tại quầy'}
                          </span>
                          <span className="font-mono text-xs font-semibold text-slate-700">
                            {ticket.id}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] font-light text-slate-900 tabular-nums">
                          {timeLabel && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-500" />
                              <span>{timeLabel}</span>
                            </span>
                          )}
                          {elapsed && <span>• {elapsed}</span>}
                          {ticket.cashierName && <span>• {ticket.cashierName}</span>}
                        </div>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${meta.textClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        <span>{meta.label}</span>
                      </span>
                    </div>

                    {/* Item List (Zero Prices!) */}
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
                                {modLine && (
                                  <div className="text-[11px] font-light text-slate-900 mt-0.5">
                                    {modLine}
                                  </div>
                                )}
                                {it.note && (
                                  <div className="text-[11px] italic font-medium text-amber-700 mt-0.5">
                                    * {it.note}
                                  </div>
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

                    {/* Card Footer */}
                    <div className="mt-auto px-4 py-2.5 border-t border-slate-100 bg-slate-50/40 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPrintTicket(ticket)}
                          title="In phiếu bếp"
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5 text-slate-500" />
                          <span>In phiếu bếp</span>
                        </button>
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
                        <span className="text-[11px] font-light text-slate-900 tabular-nums">
                          {totalDishQty} món
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </>
        )}
      </div>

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
