import React, { useEffect, useRef, useState } from 'react';
import {
  ChefHat,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MessageSquarePlus,
  Monitor,
  Palette,
  PhoneCall,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  User,
} from 'lucide-react';

export default function AccountPopover({
  user,
  displayName = '',
  cleanIdentity = '',
  avatarInitials = 'U',
  planSummary = null,
  quotaSummary = null,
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
  onOpenThemeSettings,
  onOpenAccount,
  onOpenSettings,
  onOpenWhatsNew,
  onOpenFeedback,
  onSignOut,
  mobileExtraActions = [],
  onOpenStateChange,
  compactTrigger = false,
}) {
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!open) {
      setHelpOpen(false);
      setDownloadOpen(false);
    }
    onOpenStateChange?.(open);
  }, [open, onOpenStateChange]);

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
    if (typeof fn !== 'function') return;
    setOpen(false);
    if (typeof onBeforeSwitchPortal === 'function') {
      onBeforeSwitchPortal(fn);
    } else {
      fn();
    }
  };

  const planName =
    typeof planSummary === 'string'
      ? planSummary
      : planSummary?.name || 'Miễn phí';

  const normalizedPlanLabel = /^gói\s+/i.test(planName) ? planName : `Gói ${planName}`;

  const portals = [];
  if (canEnterManagement) {
    portals.push({
      id: 'management',
      label: 'Quản lý',
      icon: LayoutDashboard,
      onClick: () => runWithPortalGuard(onGoManagement),
    });
  }
  if (canAccessPos) {
    portals.push({
      id: 'pos',
      label: 'POS',
      icon: Monitor,
      onClick: () => {
        setOpen(false);
        if (activePortal !== 'pos') onGoPos?.();
      },
    });
  }
  if (canAccessKitchen) {
    portals.push({
      id: 'kitchen',
      label: 'Bếp',
      icon: ChefHat,
      badge: pendingKitchenCount > 0 ? pendingKitchenCount : 0,
      onClick: () => runWithPortalGuard(onGoKitchen),
    });
  }

  const quotaPct = Math.max(0, Math.min(100, Number(quotaSummary?.pct) || 0));
  const quotaBarColor =
    quotaSummary?.isExhausted
      ? 'bg-rose-500'
      : quotaSummary?.isWarning || quotaPct >= 80
      ? 'bg-amber-500'
      : 'bg-[var(--fdl-primary)]';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Tài khoản và điều hướng nhanh"
        className={`group h-9 ${
          compactTrigger ? 'px-1 sm:px-1.5' : 'px-1.5'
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
        <div
          className={`hidden sm:block min-w-0 ${
            compactTrigger ? 'max-w-[140px] lg:max-w-[220px]' : 'max-w-[160px] lg:max-w-[250px]'
          }`}
        >
          <div className="text-xs font-medium text-slate-900 truncate leading-tight">
            {displayName}
          </div>
          {cleanIdentity && (
            <div className="text-[11px] font-light text-slate-900 font-mono truncate leading-tight">
              {cleanIdentity}
            </div>
          )}
        </div>
        <ChevronDown
          className={`hidden sm:block w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-50 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 space-y-1 animate-popover-in">
          {/* Header: Plan & Role + Compact Quota Bar */}
          <div className="px-2.5 py-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 truncate">
                {normalizedPlanLabel} • {roleLabel}
              </span>
              {planSummary?.expiryLabel && (
                <span className="text-[11px] font-light text-slate-600 tabular-nums shrink-0">
                  {planSummary.expiryLabel}
                </span>
              )}
            </div>

            {quotaSummary && (
              <div className="space-y-1">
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

          {/* Mobile extra actions (POS < lg: Mở/Chốt ca, Hóa đơn cũ, Hướng dẫn nhanh POS) */}
          {Array.isArray(mobileExtraActions) && mobileExtraActions.length > 0 && (
            <div className="lg:hidden border-t border-slate-100 pt-1 space-y-0.5">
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

          {/* Core Navigation Actions */}
          <div className="border-t border-slate-100 pt-1 space-y-0.5">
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

            {roleMode === 'owner' && typeof onOpenThemeSettings === 'function' && (
              <button
                type="button"
                onClick={() => runWithPortalGuard(onOpenThemeSettings)}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
              >
                <Palette className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>Cá nhân hóa</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAccount?.();
              }}
              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
            >
              <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Hồ sơ &amp; Tài khoản</span>
            </button>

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

            {/* Collapsible Trợ giúp > submenu */}
            <div>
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
                    helpOpen ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {helpOpen && (
                <div className="ml-3 pl-2 border-l border-slate-100 space-y-0.5 py-0.5">
                  <a
                    href="https://zalo.me/0938134576"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpen(false)}
                    className="w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <span className="inline-flex items-center gap-2">
                      <PhoneCall className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                      <span>Nhắn Zalo hỗ trợ</span>
                    </span>
                  </a>

                  {typeof onOpenWhatsNew === 'function' && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onOpenWhatsNew();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                    >
                      <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Lịch sử cập nhật</span>
                    </button>
                  )}

                  <div>
                    <button
                      type="button"
                      aria-expanded={downloadOpen}
                      onClick={() => setDownloadOpen((v) => !v)}
                      className="w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Store className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>Tải xuống ứng dụng</span>
                      </span>
                      <ChevronRight
                        className={`w-3 h-3 text-slate-500 shrink-0 transition-transform duration-150 ${
                          downloadOpen ? 'rotate-90' : ''
                        }`}
                      />
                    </button>
                    {downloadOpen && (
                      <div className="ml-3 pl-2 border-l border-slate-100 space-y-0.5 py-0.5">
                        <a
                          href="https://www.ultraviewer.net/vi/download.html"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setOpen(false)}
                          className="block rounded-md px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          UltraViewer
                        </a>
                        <a
                          href="https://anydesk.com/en/downloads"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setOpen(false)}
                          className="block rounded-md px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          AnyDesk
                        </a>
                      </div>
                    )}
                  </div>

                  {typeof onOpenFeedback === 'function' && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onOpenFeedback();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Báo lỗi &amp; Góp ý</span>
                    </button>
                  )}

                  <a
                    href="/chinh-sach.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpen(false)}
                    className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Điều khoản &amp; Bảo mật</span>
                  </a>
                </div>
              )}
            </div>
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
