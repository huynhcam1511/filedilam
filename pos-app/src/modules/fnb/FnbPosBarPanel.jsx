import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BellRing,
  CalendarCheck,
  Gift,
  KeyRound,
  MoreHorizontal,
  Printer,
  Search,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import ConfirmDialog from '../../components/ConfirmDialog';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

const getPkgRemaining = (pkg) =>
  Math.max(
    0,
    Number(
      pkg?.remainingSessions ??
        pkg?.remaining ??
        (Number(pkg?.totalSessions) || 0) - (Number(pkg?.usedSessions) || 0)
    ) || 0
  );

export function BookingPickerButton({
  bookings = [],
  selectedBookingId = '',
  selectedBookingCode = '',
  usedBookingIds = [],
  onApplyBooking,
  onClearBooking,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDocDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const usedSet = useMemo(
    () =>
      new Set(
        (Array.isArray(usedBookingIds) ? usedBookingIds : Array.from(usedBookingIds || []))
          .map((x) => String(x || '').trim().toUpperCase())
          .filter(Boolean)
      ),
    [usedBookingIds]
  );

  const activeBookings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (Array.isArray(bookings) ? bookings : [])
      .filter((b) => {
        if (!b || b.active === false || b.deletedAt || b.deletedAtMs) return false;
        const st = String(b.status || '').toLowerCase();
        if (st === 'cancelled' || st === 'completed' || st === 'seated') return false;
        if (!q) return true;
        const hay = `${b.id || ''} ${b.bookingCode || ''} ${b.customerName || ''} ${b.customerPhone || ''} ${b.tableName || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 10);
  }, [bookings, query]);

  const activeLabel = selectedBookingCode || selectedBookingId;

  return (
    <div ref={wrapRef} className="relative inline-flex items-center gap-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition ${
          activeLabel
            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
        }`}
      >
        <CalendarCheck className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
        <span>{activeLabel ? `Booking: ${activeLabel}` : 'Nhập mã Booking'}</span>
      </button>
      {activeLabel && typeof onClearBooking === 'function' && (
        <button
          type="button"
          onClick={() => onClearBooking()}
          aria-label="Gỡ mã Booking"
          className="h-8 w-7 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 inline-flex items-center justify-center shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      {open && (
        <div className="absolute left-0 top-full mt-1.5 w-[min(20rem,calc(100vw-2rem))] sm:w-80 rounded-lg border border-slate-200 bg-white shadow-xl z-50 p-2.5 space-y-2 animate-popover-in">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-700">Tra cứu lịch hẹn / Booking</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng tra cứu Booking"
              className="p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nhập mã BOK, SĐT hoặc tên khách..."
              className="w-full h-9 lg:h-8 pl-8 pr-2.5 rounded border border-slate-200 text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
            {activeBookings.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-slate-500">
                Không tìm thấy lịch đặt phù hợp.
              </p>
            ) : (
              activeBookings.map((b) => {
                const bIdKey = String(b.id || '').trim().toUpperCase();
                const bCodeKey = String(b.bookingCode || '').trim().toUpperCase();
                const isUsedElsewhere =
                  (bIdKey && usedSet.has(bIdKey)) || (bCodeKey && usedSet.has(bCodeKey));
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={isUsedElsewhere}
                    onClick={() => {
                      if (isUsedElsewhere) return;
                      onApplyBooking?.(b);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full py-2 px-1.5 text-left rounded flex items-center justify-between gap-2 transition ${
                      isUsedElsewhere
                        ? 'opacity-45 cursor-not-allowed bg-slate-50'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {b.bookingCode || b.id} • {b.customerName || 'Khách đặt lịch'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {isUsedElsewhere
                          ? 'Đang áp dụng ở đơn khác'
                          : `${b.customerPhone || '—'}${b.tableName ? ` • ${b.tableName}` : ''}${
                              b.timeSlot ? ` • ${b.timeSlot}` : ''
                            }`}
                      </p>
                    </div>
                    {Number(b.depositAmount) > 0 && (
                      <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)] tabular-nums shrink-0">
                        Cọc {formatVnd(b.depositAmount)}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function FnbPosBarPanel({
  showKitchenBar = false,
  showSplitMerge = false,
  canPrintCupStickers = false,
  onSendBarRound,
  onPrintCupStickers,
  onOpenCashDrawer,
  onOpenSplitMerge,
  onOpenSplitBill,
  canSendBar = false,
  roundCount = 0,
  loyaltyConfig = null,
  availablePoints = 0,
  redeemFreeDrink = false,
  redeemPoints = false,
  onToggleRedeemFreeDrink,
  prepaidPackages = [],
  onRedeemPrepaidCup,
}) {
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [cashDrawerConfirmOpen, setCashDrawerConfirmOpen] = useState(false);
  const [cashDrawerReason, setCashDrawerReason] = useState('');
  const menuWrapRef = useRef(null);

  useEffect(() => {
    if (!actionsMenuOpen) return undefined;
    const onDocDown = (e) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setActionsMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setActionsMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [actionsMenuOpen]);

  const freeDrinkPoints = Math.max(1, Number(loyaltyConfig?.freeDrinkPoints) || 100);
  const freeDrinkMaxValue = Math.max(0, Number(loyaltyConfig?.freeDrinkMaxValue) || 45000);
  const canRedeemFreeDrink =
    loyaltyConfig?.enabled !== false &&
    availablePoints >= freeDrinkPoints &&
    (!redeemPoints || redeemFreeDrink);

  const usablePrepaidPackages = useMemo(
    () =>
      (Array.isArray(prepaidPackages) ? prepaidPackages : []).filter(
        (pkg) => pkg && pkg.status !== 'expired' && getPkgRemaining(pkg) > 0
      ),
    [prepaidPackages]
  );

  const showFreeDrinkAction = availablePoints > 0 || redeemFreeDrink;
  const showPrepaidAction = usablePrepaidPackages.length > 0;

  const handleConfirmOpenCashDrawer = () => {
    const cleanReason = cashDrawerReason.trim() || 'Mở két kiểm tiền / đổi tiền lẻ';
    onOpenCashDrawer?.(cleanReason);
    setCashDrawerReason('');
  };

  return (
    <div className="border-b border-slate-100 bg-white px-3.5 py-1.5 flex items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-1.5 min-w-0">
        {showKitchenBar && (
          <button
            type="button"
            disabled={!canSendBar}
            onClick={() => onSendBarRound?.()}
            className={`min-h-[36px] lg:min-h-0 h-8 lg:h-7 px-2.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
              canSendBar
                ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] hover:opacity-90'
                : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
            }`}
          >
            <BellRing className="w-3.5 h-3.5 shrink-0" />
            <span>Báo Bếp / Bar</span>
            {roundCount > 0 && (
              <span className="px-1 py-0.5 rounded bg-white text-[11px] font-bold tabular-nums border border-[var(--fdl-primary-border)]">
                L{roundCount}
              </span>
            )}
          </button>
        )}
      </div>

      <div ref={menuWrapRef} className="relative ml-auto shrink-0">
        <button
          type="button"
          onClick={() => setActionsMenuOpen((v) => !v)}
          aria-expanded={actionsMenuOpen}
          className="min-h-[36px] lg:min-h-0 h-8 lg:h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap transition"
        >
          <MoreHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Thao tác</span>
        </button>

        {actionsMenuOpen && (
          <div className="absolute right-0 top-full mt-1 w-56 rounded-xl border border-slate-200 bg-white shadow-xl z-40 p-1 space-y-0.5 animate-popover-in">
            {showSplitMerge && typeof onOpenSplitMerge === 'function' && (
              <button
                type="button"
                onClick={() => {
                  setActionsMenuOpen(false);
                  onOpenSplitMerge();
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-2 text-left"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>Tách / Gộp bàn</span>
              </button>
            )}

            {canPrintCupStickers && typeof onPrintCupStickers === 'function' && (
              <button
                type="button"
                disabled={!canSendBar}
                onClick={() => {
                  setActionsMenuOpen(false);
                  onPrintCupStickers();
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 disabled:opacity-45 text-xs font-medium text-slate-800 flex items-center gap-2 text-left"
              >
                <Printer className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>In tem ly</span>
              </button>
            )}

            {typeof onOpenSplitBill === 'function' && (
              <button
                type="button"
                onClick={() => {
                  setActionsMenuOpen(false);
                  onOpenSplitBill();
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-2 text-left"
              >
                <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>Chia bill</span>
              </button>
            )}

            {showFreeDrinkAction && typeof onToggleRedeemFreeDrink === 'function' && (
              <button
                type="button"
                disabled={!canRedeemFreeDrink && !redeemFreeDrink}
                title={
                  redeemPoints && !redeemFreeDrink
                    ? 'Đang bật trừ tiền bằng điểm — tắt trừ tiền để dùng Đổi ly 0đ'
                    : `Đổi ${freeDrinkPoints} điểm lấy 1 ly tối đa ${formatVnd(freeDrinkMaxValue)}`
                }
                onClick={() => {
                  setActionsMenuOpen(false);
                  onToggleRedeemFreeDrink();
                }}
                className={`w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 text-left disabled:opacity-45 ${
                  redeemFreeDrink
                    ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                    : 'hover:bg-slate-50 text-slate-800'
                }`}
              >
                <Gift className="w-3.5 h-3.5 shrink-0" />
                <span>{redeemFreeDrink ? 'Bỏ Đổi ly 0đ' : `Đổi ly 0đ (${freeDrinkPoints}đ)`}</span>
              </button>
            )}

            {showPrepaidAction && typeof onRedeemPrepaidCup === 'function' && (
              <button
                type="button"
                onClick={() => {
                  setActionsMenuOpen(false);
                  onRedeemPrepaidCup(usablePrepaidPackages[0]);
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold text-[var(--fdl-primary-text)] flex items-center gap-2 text-left"
              >
                <Ticket className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Dùng thẻ 10 ly (0đ) • Còn {getPkgRemaining(usablePrepaidPackages[0])}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setActionsMenuOpen(false);
                setCashDrawerConfirmOpen(true);
              }}
              className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-2 text-left"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Mở két</span>
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={cashDrawerConfirmOpen}
        title="Mở két tiền ngoài giao dịch?"
        description={
          <div className="space-y-2">
            <p className="text-xs text-slate-700">
              Thao tác mở két không gắn hóa đơn sẽ được ghi nhận vào Nhật ký kiểm tra ca (`OPEN_CASH_DRAWER`).
            </p>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Lý do mở két
              </label>
              <input
                type="text"
                value={cashDrawerReason}
                onChange={(e) => setCashDrawerReason(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>
        }
        confirmLabel="Xác nhận mở két"
        tone="primary"
        onConfirm={handleConfirmOpenCashDrawer}
        onClose={() => {
          setCashDrawerConfirmOpen(false);
          setCashDrawerReason('');
        }}
      />
    </div>
  );
}

export default FnbPosBarPanel;
