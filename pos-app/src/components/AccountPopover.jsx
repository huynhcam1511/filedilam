import React, { useEffect, useRef, useState } from 'react';
import {
  ChefHat,
  ChevronDown,
  ChevronRight,
  Clock,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MessageSquarePlus,
  Monitor,
  PhoneCall,
  Settings,
  Sparkles,
} from 'lucide-react';

export default function AccountPopover({
  user,
  displayName = '',
  cleanIdentity = '',
  avatarInitials = 'U',
  planSummary = null,
  quotaSummary = null,
  planLabel = '',
  trialState = null,
  quotaItems = null,
  roleMode = 'owner',
  roleLabel = 'Chủ cửa hàng',
  activePortal = 'management', // 'management' | 'pos' | 'kitchen'
  canEnterManagement = true,
  canAccessPos = true,
  canAccessKitchen = false,
  pendingKitchenCount = 0,
  onBeforeSwitchPortal,
  onGoManagement,
  onGoPos,
  onGoKitchen,
  onOpenPricing,
  onOpenSettings,
  onOpenWhatsNew,
  onOpenFeedback,
  onInstallPwa,
  onSignOut,
  mobileExtraActions = [],
  onOpenStateChange,
  compactTrigger = false,
}) {
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [flyoutSide, setFlyoutSide] = useState('left'); // 'left' | 'right'
  const [avatarError, setAvatarError] = useState(false);
  const containerRef = useRef(null);
  const popoverRef = useRef(null);
  const onOpenStateChangeRef = useRef(onOpenStateChange);

  useEffect(() => {
    onOpenStateChangeRef.current = onOpenStateChange;
  }, [onOpenStateChange]);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!open) {
      setHelpOpen(false);
    } else if (typeof window !== 'undefined' && popoverRef.current) {
      const rect = popoverRef.current.getBoundingClientRect();
      setFlyoutSide(rect.left < 260 ? 'right' : 'left');
    }
    onOpenStateChangeRef.current?.(open);
  }, [open]);

  useEffect(() => {
    const onDocDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const runWithPortalGuard = (fn) => {
    setOpen(false);
    if (typeof fn !== 'function') return;
    if (typeof onBeforeSwitchPortal === 'function') {
      onBeforeSwitchPortal(fn);
    } else {
      fn();
    }
  };

  const resolvedTrialState =
    trialState ||
    (typeof planSummary === 'object' && planSummary !== null ? planSummary.trialState : null) ||
    null;

  const planName =
    typeof planSummary === 'string'
      ? planSummary
      : planSummary?.name || 'Miễn phí';

  const normalizedPlanLabel = /^gói\s+/i.test(planName) ? planName : `Gói ${planName}`;
  const resolvedPlanLabel =
    String(planLabel || '').trim() ||
    (typeof planSummary === 'object' && planSummary?.topbarLabel ? String(planSummary.topbarLabel).trim() : '') ||
    (resolvedTrialState?.isTrialActive && Number(resolvedTrialState?.daysLeft) > 0
      ? `Dùng thử • Còn ${resolvedTrialState.daysLeft} ngày`
      : normalizedPlanLabel);

  const isTrialHiddenQuota =
    resolvedTrialState?.phase === 'trial_early' ||
    resolvedTrialState?.phase === 'trial_warning';

  const rawQuotaItems = Array.isArray(quotaItems)
    ? quotaItems
    : Array.isArray(quotaSummary?.items)
    ? quotaSummary.items
    : [];

  const displayQuotaItems = (() => {
    if (isTrialHiddenQuota || rawQuotaItems.length === 0) return [];
    const preferred = rawQuotaItems.filter((it) => it && (it.key === 'products' || it.key === 'orders'));
    return (preferred.length > 0 ? preferred : rawQuotaItems).slice(0, 2);
  })();

  const portals = [];
  if (canEnterManagement) {
    portals.push({
      id: 'management',
      label: 'Quản lý',
      icon: LayoutDashboard,
      onClick: () => {
        setOpen(false);
        if (activePortal === 'management') return;
        runWithPortalGuard(onGoManagement);
      },
    });
  }
  if (canAccessPos) {
    portals.push({
      id: 'pos',
      label: 'POS',
      icon: Monitor,
      onClick: () => {
        setOpen(false);
        if (activePortal === 'pos') return;
        onGoPos?.();
      },
    });
  }
  if (canAccessKitchen) {
    portals.push({
      id: 'kitchen',
      label: 'Bếp',
      icon: ChefHat,
      badge: pendingKitchenCount > 0 ? pendingKitchenCount : 0,
      onClick: () => {
        setOpen(false);
        if (activePortal === 'kitchen') return;
        runWithPortalGuard(onGoKitchen);
      },
    });
  }

  const quotaPct = Math.max(0, Math.min(100, Number(quotaSummary?.pct) || 0));
  const quotaBarColor =
    quotaSummary?.isExhausted
      ? 'bg-rose-500'
      : quotaSummary?.isWarning || quotaPct >= 80
      ? 'bg-amber-500'
      : 'bg-[var(--fdl-primary)]';

  const expiryText =
    typeof planSummary === 'object' &&
    planSummary?.expiryLabel &&
    !resolvedPlanLabel.includes(planSummary.expiryLabel)
      ? planSummary.expiryLabel
      : '';

  const helpFlyoutPositionClass =
    flyoutSide === 'right' ? 'left-full top-0 ml-1.5' : 'right-full top-0 mr-1.5';
  const helpBridgePositionClass =
    flyoutSide === 'right' ? '-left-2.5 inset-y-0 w-3' : '-right-2.5 inset-y-0 w-3';

  const renderHelpMenuItems = (isMobile = false) => (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          onOpenFeedback?.();
        }}
        className={`w-full flex items-center gap-2 rounded-lg ${
          isMobile ? 'px-2 py-1.5' : 'px-2.5 py-2'
        } text-xs font-medium text-slate-700 hover:bg-slate-50 text-left`}
      >
        <MessageSquarePlus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        <span>Báo lỗi &amp; Góp ý</span>
      </button>

      <a
        href="https://www.ultraviewer.net/vi/download.html"
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => setOpen(false)}
        className={`w-full flex items-center gap-2 rounded-lg ${
          isMobile ? 'px-2 py-1.5' : 'px-2.5 py-2'
        } text-xs font-medium text-slate-700 hover:bg-slate-50`}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#0EA5E9" />
          <path d="M7.5 7v5.2a4.5 4.5 0 0 0 9 0V7" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M9.5 11.5l2.5 2.5 2.5-2.5" fill="none" stroke="#BAE6FD" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>UltraViewer</span>
      </a>

      <a
        href="https://anydesk.com/en/downloads"
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => setOpen(false)}
        className={`w-full flex items-center gap-2 rounded-lg ${
          isMobile ? 'px-2 py-1.5' : 'px-2.5 py-2'
        } text-xs font-medium text-slate-700 hover:bg-slate-50`}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#EF443B" />
          <path d="M9.2 7.5L4.7 12l4.5 4.5 4.5-4.5-4.5-4.5zm5.6 0l-1.4 1.4L16.5 12l-3.1 3.1 1.4 1.4 4.5-4.5-4.5-4.5z" fill="#fff" />
        </svg>
        <span>AnyDesk</span>
      </a>

      <a
        href="https://zalo.me/0938134576"
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => setOpen(false)}
        className={`w-full flex items-center gap-2 rounded-lg ${
          isMobile ? 'px-2 py-1.5' : 'px-2.5 py-2'
        } text-xs font-medium text-slate-700 hover:bg-slate-50`}
      >
        <PhoneCall className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
        <span>Nhắn Zalo hỗ trợ</span>
      </a>
    </>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Tài khoản và điều hướng nhanh"
        className={`group h-9 ${
          compactTrigger ? 'px-1' : 'px-1.5'
        } rounded-lg hover:bg-slate-50 flex items-center gap-2 text-left transition whitespace-nowrap`}
      >
        {user?.photoURL && !avatarError ? (
          <img
            src={user.photoURL}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={() => setAvatarError(true)}
            className="w-8 h-8 rounded-full object-cover shrink-0"
          />
        ) : (
          <div
            aria-hidden="true"
            className="w-8 h-8 rounded-full bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-bold text-xs flex items-center justify-center shrink-0"
          >
            {avatarInitials}
          </div>
        )}
        {!compactTrigger && (
          <div className="hidden sm:block min-w-0 max-w-[160px] lg:max-w-[230px]">
            <div className="text-xs font-medium text-slate-900 truncate leading-tight">
              {displayName || cleanIdentity}
            </div>
            {resolvedPlanLabel && (
              <div className="text-[11px] font-light text-slate-900 truncate leading-tight">
                {resolvedPlanLabel}
              </div>
            )}
          </div>
        )}
        <ChevronDown
          className={`${compactTrigger ? 'hidden md:block' : 'hidden sm:block'} w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          ref={popoverRef}
          className="absolute right-0 top-11 z-50 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 space-y-1 animate-popover-in"
        >
          {/* Header: Plan & Role + Post-trial/Paid 2-Row Quota Summary */}
          <div className="px-2.5 py-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 truncate">
                {String(resolvedPlanLabel || '').includes('Dùng thử')
                  ? roleLabel
                  : `${resolvedPlanLabel} • ${roleLabel}`}
              </span>
              {expiryText && (
                <span className="text-[11px] font-light text-slate-600 tabular-nums shrink-0">
                  {expiryText}
                </span>
              )}
            </div>

            {!isTrialHiddenQuota && displayQuotaItems.length > 0 && (
              <div className="space-y-1.5 pt-0.5">
                {displayQuotaItems.map((qItem, idx) => {
                  const pct = Math.max(0, Math.min(100, Number(qItem.pct) || 0));
                  const barTone = qItem.isExhausted
                    ? 'bg-rose-500'
                    : qItem.isWarning || pct >= 80
                    ? 'bg-amber-500'
                    : 'bg-[var(--fdl-primary)]';
                  return (
                    <div key={qItem.key || idx} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-normal text-slate-700 truncate">
                          {qItem.label}
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                          {qItem.ratioText}
                        </span>
                      </div>
                      <div className="h-1 w-full rounded-sm bg-slate-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-sm transition-all ${barTone}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {!isTrialHiddenQuota && displayQuotaItems.length === 0 && quotaSummary && (
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-normal text-slate-600 truncate">
                    {quotaSummary.label || 'Hạn mức gói'}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                    {quotaSummary.ratioText}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-sm transition-all ${quotaBarColor}`}
                    style={{ width: `${quotaPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* 3-Portal Segmented Pill */}
            {portals.length > 0 && (
              <div
                role="group"
                aria-label="Chuyển cổng làm việc"
                className={`grid ${
                  portals.length >= 3
                    ? 'grid-cols-3'
                    : portals.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-1'
                } gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5`}
              >
                {portals.map((portal) => {
                  const Icon = portal.icon;
                  const isActive = activePortal === portal.id;
                  return (
                    <button
                      key={portal.id}
                      type="button"
                      onClick={portal.onClick}
                      aria-current={isActive ? 'page' : undefined}
                      className={`h-7 px-2 rounded-md text-xs inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                        isActive
                          ? 'bg-white text-[var(--fdl-primary-text)] font-semibold shadow-sm'
                          : 'text-slate-600 hover:text-slate-900 font-medium'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{portal.label}</span>
                      {portal.badge > 0 && (
                        <span className="px-1 py-0.5 rounded bg-[var(--fdl-primary)] text-white text-[11px] leading-none tabular-nums">
                          {portal.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mobile extra actions (POS < md: Mở/Chốt ca, Hóa đơn cũ, Hướng dẫn nhanh POS) */}
          {Array.isArray(mobileExtraActions) && mobileExtraActions.length > 0 && (
            <div className="md:hidden border-t border-slate-100 pt-1 space-y-0.5">
              {mobileExtraActions.map((act) => {
                const Icon = act.icon || Clock;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      act.onClick?.();
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Icon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">{act.label}</span>
                    </span>
                    {act.hasIndicator && (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: 'var(--fdl-primary, #334155)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Core 4-Item Menu: Trợ giúp >, Cài đặt, Nâng cấp gói, Đăng xuất */}
          <div className="border-t border-slate-100 pt-1 space-y-0.5">
            {/* Trợ giúp > (Desktop: side flyout with hover bridge; Mobile: accordion) */}
            <div
              className="relative"
              onMouseEnter={() => {
                if (typeof window !== 'undefined' && window.innerWidth >= 768) {
                  setHelpOpen(true);
                }
              }}
              onMouseLeave={() => {
                if (typeof window !== 'undefined' && window.innerWidth >= 768) {
                  setHelpOpen(false);
                  setDownloadOpen(false);
                }
              }}
            >
              <button
                type="button"
                aria-expanded={helpOpen}
                onClick={() => setHelpOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
              >
                <span className="inline-flex items-center gap-2">
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Trợ giúp</span>
                </span>
                <ChevronRight
                  className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform duration-150 ${
                    helpOpen ? 'md:rotate-0 rotate-90' : ''
                  }`}
                />
              </button>

              {helpOpen && (
                <>
                  {/* Desktop Side Flyout */}
                  <div
                    className={`hidden md:block absolute ${helpFlyoutPositionClass} z-50 w-60 rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 space-y-0.5 animate-popover-in`}
                  >
                    <div aria-hidden="true" className={`absolute ${helpBridgePositionClass}`} />
                    {renderHelpMenuItems(false)}
                  </div>

                  {/* Mobile Accordion */}
                  <div className="md:hidden ml-3 pl-2 border-l border-slate-100 space-y-0.5 py-0.5">
                    {renderHelpMenuItems(true)}
                  </div>
                </>
              )}
            </div>

            {roleMode === 'owner' && (
              <button
                type="button"
                onClick={() => runWithPortalGuard(() => onOpenSettings?.('hub'))}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>Cài đặt</span>
              </button>
            )}

            {roleMode === 'owner' && typeof onOpenPricing === 'function' && (
              <button
                type="button"
                onClick={() => runWithPortalGuard(onOpenPricing)}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                <span>Nâng cấp gói</span>
              </button>
            )}
          </div>

          {typeof onSignOut === 'function' && (
            <div className="border-t border-slate-100 pt-1">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onSignOut();
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 text-left"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Đăng xuất</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
