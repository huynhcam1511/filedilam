import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChefHat,
  ChevronDown,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  MessageSquareText,
  Monitor,
  Palette,
  PhoneCall,
  Printer,
  Settings,
  Sparkles,
  Store,
  User,
} from 'lucide-react';
import { formatUserIdentity, hasPermission } from '../services/quota';
import {
  captureCompressedScreenshot,
  setPendingSupportScreenshot,
} from '../services/errorTelemetry';
import { isGenericOrOtherPresetShopName } from '../services/shopTheme';
import { canAccessNavTab } from './SidebarNav';
import SaaSSelect from './SaaSSelect';

export default function TopNavBar({
  user,
  wsId,
  workspace,
  shopBrand,
  resolvedShopName = '',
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
  rolePermissions = null,
  enableKitchenFlow = false,
  canEnterManagement,
  planSummary,
  staffSession,
  products = [],
  orders = [],
  cashbook = [],
  stockIns = [],
  shifts = [],
  auditLogs = [],
  navItems = [],
  sidebarCollapsed = false,
  onToggleSidebar,
  onGoPos,
  onGoKitchen,
  onBackFromFullpage,
  linkedEmailStatus = null,
  onSendEmailVerification,
  onOpenMobileMenu,
  onOpenGuide,
  onOpenAssistant,
  onOpenFeedback,
  onOpenTicketComposer,
  onOpenAccount,
  onOpenSettings,
  onOpenPricing,
  onOpenThemeSettings,
  onSwitchIndustry,
  onBackToPortal,
  onOpenTrial,
  onSignInGoogle,
  onSignOut,
  onInspectOrder,
}) {
  const [supportOpen, setSupportOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const supportRef = useRef(null);
  const profileRef = useRef(null);

  const isPosMode = tab === 'pos';

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    setLogoError(false);
  }, [shopBrand?.logoUrl, workspace?.logoUrl]);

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

  const activeInd = industryId || preset?.id || 'retail_fnb';
  const rawShopBrandName = String(shopBrand?.shopName || '').trim();
  const rawWorkspaceShopName = String(workspace?.shopName || workspace?.name || '').trim();
  const customShopBrandName =
    rawShopBrandName && !isGenericOrOtherPresetShopName(rawShopBrandName, activeInd)
      ? rawShopBrandName
      : '';
  const customWorkspaceShopName =
    rawWorkspaceShopName && !isGenericOrOtherPresetShopName(rawWorkspaceShopName, activeInd)
      ? rawWorkspaceShopName
      : '';
  const displayShopName =
    String(resolvedShopName || '').trim() ||
    customShopBrandName ||
    customWorkspaceShopName ||
    preset?.defaultShopName ||
    'Cửa hàng của tôi';

  const defaultLogoUrl = `${String(import.meta?.env?.BASE_URL || '/').replace(/\/+$/, '')}/assets/logo.jpg`;
  const shopLogoUrl = shopBrand?.logoUrl || workspace?.logoUrl || defaultLogoUrl;

  useEffect(() => {
    setLogoError(false);
  }, [shopLogoUrl]);

  const shopSubtitle =
    shopBrand?.tagline ||
    workspace?.tagline ||
    preset?.shortDesc ||
    'Quản lý bán hàng, kho và tài chính';

  const roleLabel =
    roleMode === 'owner'
      ? preset?.ownerTitle || 'Chủ cửa hàng'
      : roleMode === 'manager'
      ? 'Quản lý'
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

  const canEnterManagementResolved =
    typeof canEnterManagement === 'boolean'
      ? canEnterManagement
      : roleMode === 'owner' ||
        (roleMode !== 'kitchen' &&
          [
            'view_dashboard',
            'view_reports',
            'manage_inventory',
            'manage_hr',
            'view_cashbook',
            'manage_customers',
            'manage_promotions',
            'manage_bookings',
          ].some((k) => hasPermission(roleMode, k, rolePermissions)));

  const canGoPos =
    !isPosMode &&
    canAccessNavTab('pos', {
      preset,
      roleMode,
    });

  const canGoKitchenPortal = Boolean(
    enableKitchenFlow &&
      (roleMode === 'owner' || hasPermission(roleMode, 'view_kitchen', rolePermissions)) &&
      roleMode !== 'staff'
  );

  return (
    <div className="w-full flex-shrink-0 z-40 bg-white">
      <header className="w-full h-12 shrink-0 border-b border-slate-200 bg-white pl-1.5 pr-3 sm:pr-4 flex items-center justify-between gap-3">
        {/* Left: Desktop [☰ MENU] aligned with Sidebar column + Store Logo + Shop Name + Subtitle */}
        <div className="flex items-center gap-2 min-w-0">
          {!isPosMode && (
            <>
              <button
                type="button"
                onClick={() => onOpenMobileMenu?.()}
                aria-label="Mở menu điều hướng"
                className="lg:hidden w-8 h-8 rounded-md border-0 bg-transparent hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 transition"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div
                className={`hidden lg:flex items-center shrink-0 transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  sidebarCollapsed ? 'w-auto pr-1' : 'w-[210px]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleSidebar?.()}
                  aria-label={sidebarCollapsed ? 'Mở menu trái' : 'Thu gọn menu trái'}
                  aria-expanded={!sidebarCollapsed}
                  title={sidebarCollapsed ? 'Mở menu trái' : 'Thu gọn menu trái'}
                  className="h-8 px-2.5 rounded-lg border-0 bg-transparent hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
                >
                  <Menu className="w-4 h-4 shrink-0" />
                  <span>MENU</span>
                </button>
              </div>
            </>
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

          {!logoError && shopLogoUrl ? (
            <img
              src={shopLogoUrl}
              alt={displayShopName}
              onError={(e) => {
                if (e.currentTarget.dataset.fallbackTried !== '1' && shopLogoUrl !== defaultLogoUrl) {
                  e.currentTarget.dataset.fallbackTried = '1';
                  e.currentTarget.src = defaultLogoUrl;
                  return;
                }
                setLogoError(true);
              }}
              className="w-7 h-7 rounded-md object-cover border border-slate-200/80 shrink-0"
            />
          ) : (
            <div className="w-7 h-7 rounded-md bg-slate-100 border border-slate-200/80 text-slate-600 flex items-center justify-center shrink-0">
              <Store className="w-3.5 h-3.5" strokeWidth={1.6} />
            </div>
          )}

          <div className="min-w-0 leading-tight max-w-[180px] sm:max-w-[300px]">
            <h1 className="text-[13px] font-semibold tracking-tight text-slate-900 truncate">
              {displayShopName}
            </h1>
            {shopSubtitle && (
              <div className="text-[11px] font-light text-slate-900 truncate">
                {shopSubtitle}
              </div>
            )}
          </div>
        </div>

        {/* Right: White+Brand Bán hàng CTA + Support + Clean Account Dropdown */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {canGoPos && (
            <button
              type="button"
              onClick={() => {
                setSupportOpen(false);
                setProfileOpen(false);
                if (onGoPos) onGoPos();
                else handleNavigate('pos');
              }}
              className="h-8 px-2.5 sm:px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition shrink-0"
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" />
              <span>Bán hàng</span>
            </button>
          )}

          {/* Support Dropdown */}
          <div ref={supportRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                setSupportOpen((v) => !v);
              }}
              aria-expanded={supportOpen}
              className={`group h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                supportOpen
                  ? 'border-slate-300 bg-slate-50 text-slate-900'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="hidden md:inline">Hỗ trợ</span>
              <ChevronDown
                className={`w-3 h-3 text-slate-500 hidden md:block shrink-0 transition-all duration-150 ${
                  supportOpen ? 'rotate-180 opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
              />
            </button>

            {supportOpen && (
              <div className="absolute right-0 top-10 z-50 w-64 rounded-xl border border-slate-200 bg-white shadow-lg p-1.5 space-y-0.5 animate-popover-in">
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    onOpenAssistant?.();
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                >
                  <span className="inline-flex items-center gap-2">
                    <MessageSquareText className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                    <span>Hỏi nhanh Trợ lý</span>
                  </span>
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] font-mono font-medium text-slate-600">
                    Ctrl+/
                  </kbd>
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
                  onClick={async () => {
                    setSupportOpen(false);
                    try {
                      sessionStorage.setItem('fdl_chat_center_tab', 'tickets');
                      localStorage.setItem('fdl_chat_center_tab', 'tickets');
                    } catch {}
                    try {
                      if (typeof window !== 'undefined') {
                        await new Promise((resolve) => setTimeout(resolve, 25));
                      }
                      const shot = await captureCompressedScreenshot();
                      if (shot) {
                        setPendingSupportScreenshot(shot);
                      }
                    } catch {}
                    if (typeof window !== 'undefined') {
                      window.dispatchEvent(new CustomEvent('fdl:open-chat-ticket'));
                    }
                    if (typeof onOpenTicketComposer === 'function') {
                      onOpenTicketComposer();
                    } else {
                      handleNavigate('chat_center');
                    }
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Báo lỗi &amp; Góp ý</span>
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
                onClick={() => {
                  if (typeof document !== 'undefined') {
                    document.documentElement.classList.remove('fdl-app-locked');
                    document.body.classList.remove('fdl-app-locked');
                  }
                  if (typeof onBackToPortal === 'function') {
                    onBackToPortal();
                  } else if (typeof window !== 'undefined') {
                    try {
                      localStorage.removeItem('fdl_launch_ctx');
                      localStorage.removeItem('fdl_needs_onboarding');
                    } catch {}
                    window.location.assign('/');
                  }
                }}
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap transition"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>Về trang chủ</span>
              </button>
              <button
                type="button"
                onClick={() => (onOpenTrial ? onOpenTrial() : onSignInGoogle?.())}
                className="h-8 px-2.5 sm:px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition shrink-0"
              >
                <span>Đăng ký</span>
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
                className="group h-9 px-1.5 rounded-lg hover:bg-slate-50 flex items-center gap-2 text-left transition whitespace-nowrap"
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
                <div className="hidden sm:block min-w-0 max-w-[160px] lg:max-w-[250px]">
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
                    profileOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-11 z-50 w-64 rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 space-y-0.5 animate-popover-in">
                  <div className="px-2 py-1.5 space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      {user?.photoURL && !avatarError ? (
                        <img
                          src={user.photoURL}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-bold text-xs flex items-center justify-center shrink-0">
                          {avatarInitials}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {displayName}
                        </div>
                        {cleanIdentity && (
                          <div className="text-[11px] font-light text-slate-900 font-mono truncate">
                            {cleanIdentity}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] font-semibold text-slate-900 truncate">
                        {planSummary?.name || 'Gói Miễn phí'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900 shrink-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: 'var(--fdl-primary, #334155)' }}
                        />
                        <span>{roleLabel}</span>
                      </span>
                    </div>
                  </div>

                  {(canEnterManagementResolved || roleMode !== 'kitchen' || canGoKitchenPortal) && (
                    <div className="border-t border-slate-100 pt-1 space-y-0.5">
                      <div className="px-2 py-0.5 text-[11px] font-light text-slate-900">
                        Chuyển cổng làm việc
                      </div>
                      {canEnterManagementResolved && (
                        <button
                          type="button"
                          onClick={() => handleNavigate('dashboard')}
                          className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-left transition ${
                            !isPosMode && tab !== 'kitchen'
                              ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">Cổng Quản lý</span>
                          </span>
                          {!isPosMode && tab !== 'kitchen' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                              Đang mở
                            </span>
                          )}
                        </button>
                      )}
                      {roleMode !== 'kitchen' && (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            if (onGoPos) onGoPos();
                            else handleNavigate('pos');
                          }}
                          className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-left transition ${
                            isPosMode
                              ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Monitor className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">Cổng POS Bán hàng</span>
                          </span>
                          {isPosMode && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                              Đang mở
                            </span>
                          )}
                        </button>
                      )}
                      {canGoKitchenPortal && (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            if (onGoKitchen) onGoKitchen();
                            else handleNavigate('kitchen');
                          }}
                          className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-left transition ${
                            tab === 'kitchen'
                              ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <ChefHat className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">Cổng Bếp / Bar</span>
                          </span>
                          {tab === 'kitchen' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                              Đang mở
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="border-t border-slate-100 pt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        if (onOpenAccount) onOpenAccount();
                        else handleNavigate('account');
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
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
                          className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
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
                          className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                        >
                          <Palette className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>Chủ đề &amp; Màu thương hiệu</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            if (onOpenPricing) onOpenPricing();
                            else if (onOpenSettings) onOpenSettings('subscription');
                            else handleNavigate('settings');
                          }}
                          className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                          <span>Gói dịch vụ &amp; Hạn mức</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-1">
                    <div className="px-2 py-1 text-[11px] font-light text-slate-900">
                      Ngành shop: <strong className="font-semibold text-slate-900">{preset?.name}</strong>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSignOut?.();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 text-left"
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
