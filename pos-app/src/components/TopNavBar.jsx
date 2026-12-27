import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  LogOut,
  Menu,
  MessageSquarePlus,
  Monitor,
  Palette,
  PhoneCall,
  Printer,
  Settings,
  Sparkles,
  User,
} from 'lucide-react';
import { formatUserIdentity } from '../services/quota';
import { getPageTitleByTab } from './SidebarNav';
import MasterSearch from './MasterSearch';
import SaaSSelect from './SaaSSelect';

export default function TopNavBar({
  user,
  workspace,
  shopBrand,
  activeTheme,
  preset,
  industryId,
  launchContext,
  tab,
  ordersPreset = 'all',
  customersInitialKind = 'customer',
  settingsInitialTab = 'brand',
  onSelectTab,
  roleMode = 'owner',
  planSummary,
  staffSession,
  products = [],
  orders = [],
  cashbook = [],
  stockIns = [],
  shifts = [],
  auditLogs = [],
  navItems = [],
  onOpenMobileMenu,
  onOpenGuide,
  onOpenFeedback,
  onOpenAccount,
  onOpenSettings,
  onOpenThemeSettings,
  onSwitchIndustry,
  onBackToPortal,
  onSignInGoogle,
  onSignOut,
  onInspectOrder,
}) {
  const [supportOpen, setSupportOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const supportRef = useRef(null);
  const profileRef = useRef(null);

  const isPosMode = tab === 'pos';

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    const onDocDown = (e) => {
      if (supportRef.current && !supportRef.current.contains(e.target)) setSupportOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSupportOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleNavigate = (nextTab) => {
    const normalized = nextTab === 'stockin' ? 'stock_in' : nextTab;
    setSupportOpen(false);
    setProfileOpen(false);
    onSelectTab?.(normalized);
  };

  const activePageTitle = useMemo(
    () =>
      getPageTitleByTab({
        tab,
        ordersPreset,
        customersInitialKind,
        settingsInitialTab,
        preset,
      }),
    [tab, ordersPreset, customersInitialKind, settingsInitialTab, preset]
  );

  const displayShopName =
    shopBrand?.shopName && shopBrand.shopName !== 'Cửa hàng của tôi'
      ? shopBrand.shopName
      : workspace?.shopName && workspace.shopName !== 'Cửa hàng của tôi'
      ? workspace.shopName
      : preset?.defaultShopName || 'File Đi Làm';

  const roleLabel =
    roleMode === 'owner'
      ? preset?.ownerTitle || 'Chủ cửa hàng'
      : roleMode === 'manager'
      ? 'Quản lý'
      : 'Thu ngân';

  const cleanIdentity = formatUserIdentity(user?.email);
  const displayName = user?.displayName || cleanIdentity || roleLabel;
  const avatarInitial = (displayName || 'U')[0].toUpperCase();

  return (
    <div className="flex-shrink-0 z-40 bg-white">
      <header className="h-12 border-b border-slate-200 bg-white px-4 flex items-center justify-between gap-3">
        {/* Left: Mobile Drawer Trigger (< lg) + Shop Name + Active Page Subtitle */}
        <div className="flex items-center gap-2.5 min-w-0">
          {!isPosMode && (
            <button
              type="button"
              onClick={() => onOpenMobileMenu?.()}
              aria-label="Mở menu điều hướng"
              className="lg:hidden w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center shrink-0 transition"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}

          {isPosMode && (
            <button
              type="button"
              onClick={() => handleNavigate('dashboard')}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Quản lý</span>
            </button>
          )}

          <div className="min-w-0 leading-tight max-w-[190px] sm:max-w-[280px]">
            <h1 className="text-[13px] font-semibold tracking-tight text-slate-900 truncate">
              {displayShopName}
            </h1>
            <div className="text-[11px] font-light text-slate-900 truncate">
              {isPosMode ? 'Quầy thu ngân (POS)' : activePageTitle}
            </div>
          </div>
        </div>

        {/* Center: Master Search (Ctrl+K) */}
        <MasterSearch
          products={products}
          orders={orders}
          cashbook={cashbook}
          stockIns={stockIns}
          shifts={shifts}
          auditLogs={auditLogs}
          navItems={navItems}
          preset={preset}
          onSelectTab={handleNavigate}
          onInspectOrder={onInspectOrder}
        />

        {/* Right: Support + Clean 2-Line Avatar Trigger */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Support Dropdown */}
          <div ref={supportRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                setSupportOpen((v) => !v);
              }}
              aria-expanded={supportOpen}
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                supportOpen
                  ? 'border-slate-300 bg-slate-50 text-slate-900'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="hidden md:inline">Hỗ trợ</span>
              <ChevronDown className="w-3 h-3 text-slate-500 hidden md:block shrink-0" />
            </button>

            {supportOpen && (
              <div className="absolute right-0 top-10 z-50 w-64 rounded-xl border border-slate-200 bg-white shadow-lg p-1.5 space-y-0.5 animate-popover-in">
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    onOpenGuide?.();
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                >
                  <span className="inline-flex items-center gap-2">
                    <HelpCircle className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                    <span>Hướng dẫn sử dụng</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                </button>
                <a
                  href="https://zalo.me/0938134576"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setSupportOpen(false)}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span className="inline-flex items-center gap-2">
                    <PhoneCall className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                    <span>Zalo 0938 134 576</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)]">Trực tiếp</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    onOpenFeedback?.();
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                >
                  <span className="inline-flex items-center gap-2">
                    <MessageSquarePlus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Gửi góp ý cải tiến</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                </button>
                <div className="my-1 border-t border-slate-100" />
                <a
                  href="https://www.ultraviewer.net/vi/download.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setSupportOpen(false)}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Monitor className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Tải UltraViewer</span>
                </a>
                <a
                  href="https://anydesk.com/en/downloads"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setSupportOpen(false)}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Monitor className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span>Tải AnyDesk</span>
                </a>
                {roleMode === 'owner' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSupportOpen(false);
                      if (onOpenSettings) onOpenSettings('payment');
                      else handleNavigate('settings');
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Cài máy in hóa đơn K58 / K80</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Account / Guest Controls */}
          {!user ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onBackToPortal?.()}
                className="hidden xl:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap transition"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>Về trang chủ</span>
              </button>
              <button
                type="button"
                onClick={() => onSignInGoogle?.()}
                className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition"
              >
                <span>Đăng nhập</span>
              </button>
            </div>
          ) : (
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setSupportOpen(false);
                  setProfileOpen((v) => !v);
                }}
                aria-expanded={profileOpen}
                className="h-9 px-1.5 rounded-lg hover:bg-slate-50 flex items-center gap-2 text-left transition whitespace-nowrap"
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
                  <div className="w-8 h-8 rounded-full bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-bold text-xs flex items-center justify-center shrink-0">
                    {avatarInitial}
                  </div>
                )}
                <div className="hidden sm:block min-w-0 max-w-[160px]">
                  <div className="text-xs font-medium text-slate-900 truncate leading-tight">
                    {displayName}
                  </div>
                  {cleanIdentity && (
                    <div className="text-[11px] font-light text-slate-900 font-mono truncate leading-tight">
                      {cleanIdentity}
                    </div>
                  )}
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-2 space-y-1.5 animate-popover-in">
                  <div className="px-2.5 py-2 space-y-1.5">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {displayName}
                      </div>
                      {cleanIdentity && (
                        <div className="text-[11px] font-light text-slate-900 font-mono truncate">
                          {cleanIdentity}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-xs font-semibold text-slate-900">
                        {planSummary?.name || 'Gói Miễn phí'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: 'var(--fdl-primary, #059669)' }}
                        />
                        <span>{roleLabel}</span>
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        if (onOpenAccount) onOpenAccount();
                        else handleNavigate('account');
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                    >
                      <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Tài khoản của tôi</span>
                    </button>

                    {roleMode === 'owner' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            if (onOpenSettings) onOpenSettings('profile');
                            else handleNavigate('settings');
                          }}
                          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                        >
                          <Settings className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>Cài đặt cửa hàng</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            if (onOpenThemeSettings) onOpenThemeSettings();
                            else if (onOpenSettings) onOpenSettings('theme');
                            else handleNavigate('settings');
                          }}
                          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                        >
                          <Palette className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>Chủ đề &amp; Màu thương hiệu</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            if (onOpenSettings) onOpenSettings('subscription');
                            else handleNavigate('settings');
                          }}
                          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                          <span>Gói dịch vụ &amp; Hạn mức</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-1.5">
                    {!staffSession ? (
                      <div className="px-2 py-1">
                        <label className="block text-[11px] font-light text-slate-900 mb-1">
                          Ngành đang sử dụng
                        </label>
                        <SaaSSelect
                          size="md"
                          value={industryId}
                          accentColor={activeTheme?.primary || 'var(--fdl-primary, #059669)'}
                          onChange={(nextInd) => {
                            onSwitchIndustry?.(nextInd);
                            setProfileOpen(false);
                          }}
                          options={(planSummary?.allowedIndustries || []).map((ind) => ({
                            value: ind.id,
                            label: ind.name,
                          }))}
                        />
                      </div>
                    ) : (
                      <div className="px-2.5 py-1 text-[11px] font-light text-slate-900">
                        Ngành shop: <strong className="font-semibold text-slate-900">{preset?.name}</strong>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSignOut?.();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 text-left"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </header>
    </div>
  );
}
