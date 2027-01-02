import React, { useEffect, useState } from 'react';
import {
  ChefHat,
  Menu,
  Monitor,
  Settings,
  Store,
} from 'lucide-react';
import { formatUserIdentity, hasPermission } from '../services/quota';
import { isGenericOrOtherPresetShopName } from '../services/shopTheme';
import { canAccessNavTab } from './SidebarNav';
import AccountPopover from './AccountPopover';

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
  quotaSummary = null,
  planLabel = '',
  trialState = null,
  quotaItems = null,
  staffSession,
  products = [],
  orders = [],
  cashbook = [],
  stockIns = [],
  shifts = [],
  auditLogs = [],
  navItems = [],
  sidebarCollapsed = false,
  sidebarHoverExpanded = false,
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
  onOpenWhatsNew,
  onInstallPwa,
  onSwitchIndustry,
  onBackToPortal,
  onOpenTrial,
  onSignInGoogle,
  onSignOut,
  onInspectOrder,
}) {
  const [logoError, setLogoError] = useState(false);

  const isPosMode = tab === 'pos';
  const isSidebarExpanded = !sidebarCollapsed || sidebarHoverExpanded;

  useEffect(() => {
    setLogoError(false);
  }, [shopBrand?.logoUrl, workspace?.logoUrl]);

  const handleNavigate = (nextTab) => {
    const normalized = nextTab === 'stockin' ? 'stock_in' : nextTab;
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

  const resolvedTrialState =
    trialState ||
    (typeof planSummary === 'object' && planSummary !== null ? planSummary.trialState : null) ||
    null;

  const resolvedPlanLabel =
    String(planLabel || '').trim() ||
    (typeof planSummary === 'object' && planSummary?.topbarLabel ? String(planSummary.topbarLabel).trim() : '') ||
    (resolvedTrialState?.isTrialActive && Number(resolvedTrialState?.daysLeft) > 0
      ? `Dùng thử • Còn ${resolvedTrialState.daysLeft} ngày`
      : typeof planSummary === 'string'
      ? /^gói\s+/i.test(planSummary)
        ? planSummary
        : `Gói ${planSummary}`
      : planSummary?.name
      ? /^gói\s+/i.test(planSummary.name)
        ? planSummary.name
        : `Gói ${planSummary.name}`
      : 'Gói Miễn phí 0đ');

  const resolvedQuotaItems = Array.isArray(quotaItems)
    ? quotaItems
    : Array.isArray(quotaSummary?.items)
    ? quotaSummary.items
    : null;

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
      <header className="w-full h-12 shrink-0 border-b border-slate-200 bg-white pl-1.5 md:pl-0 pr-3 sm:pr-4 flex items-center justify-between gap-3">
        {/* Left: Desktop/iPad [☰ MENU] locked X-axis with Sidebar column + Store Logo + Shop Name + Subtitle */}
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
                className={`hidden lg:flex items-center shrink-0 overflow-hidden px-1.5 transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isSidebarExpanded ? 'w-56' : 'w-14'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleSidebar?.()}
                  aria-label={sidebarCollapsed ? 'Mở menu trái' : 'Thu gọn menu trái'}
                  aria-expanded={isSidebarExpanded}
                  title={sidebarCollapsed ? 'Mở menu trái' : 'Thu gọn menu trái'}
                  className="w-full h-9 pl-[14px] pr-2.5 rounded-lg border-0 bg-transparent hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-2.5 shrink-0 transition"
                >
                  <Menu className="w-4 h-4 shrink-0" />
                  <span
                    className={`whitespace-nowrap overflow-hidden transition-opacity duration-200 ${
                      isSidebarExpanded ? 'opacity-100' : 'opacity-0 w-0'
                    }`}
                  >
                    MENU
                  </span>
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
            {unifiedShopSubtitle && (
              <div className="text-[11px] font-light text-slate-900 truncate">
                {unifiedShopSubtitle}
              </div>
            )}
          </div>
        </div>

        {/* Right: White+Brand Bán hàng CTA + Clean Account Dropdown */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {canGoPos && (
            <button
              type="button"
              onClick={() => {
                if (onGoPos) onGoPos();
                else handleNavigate('pos');
              }}
              className="hidden lg:inline-flex h-8 px-2.5 sm:px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold items-center gap-1.5 whitespace-nowrap transition shrink-0"
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" />
              <span>Bán hàng</span>
            </button>
          )}

          {/* Account / Guest Controls */}
          {!user ? (
            <div className="flex items-center gap-1.5 shrink-0">
              {canGoKitchenPortal && (
                <button
                  type="button"
                  onClick={() => {
                    if (onGoKitchen) onGoKitchen();
                    else handleNavigate('kitchen');
                  }}
                  title="Mở màn hình Bếp / Bar"
                  className="inline-flex items-center gap-1.5 h-8 px-2 sm:px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 hover:text-slate-900 whitespace-nowrap transition"
                >
                  <ChefHat className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="hidden sm:inline">Bếp / Bar</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Cài đặt"
                title="Cài đặt"
                onClick={() => {
                  if (onOpenSettings) onOpenSettings('hub');
                  else handleNavigate('settings');
                }}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 inline-flex items-center justify-center shrink-0 transition"
              >
                <Settings className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              </button>
              <button
                type="button"
                aria-label="Về trang chủ"
                title="Về trang chủ"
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
            <AccountPopover
              user={user}
              displayName={displayName}
              cleanIdentity={cleanIdentity}
              avatarInitials={avatarInitials}
              planSummary={planSummary}
              quotaSummary={quotaSummary}
              planLabel={resolvedPlanLabel}
              trialState={resolvedTrialState}
              quotaItems={resolvedQuotaItems}
              roleMode={roleMode}
              roleLabel={roleLabel}
              activePortal={isPosMode ? 'pos' : tab === 'kitchen' ? 'kitchen' : 'management'}
              canEnterManagement={canEnterManagementResolved}
              canAccessPos={roleMode !== 'kitchen'}
              canAccessKitchen={canGoKitchenPortal}
              onGoManagement={() => handleNavigate('dashboard')}
              onGoPos={() => {
                if (onGoPos) onGoPos();
                else handleNavigate('pos');
              }}
              onGoKitchen={() => {
                if (onGoKitchen) onGoKitchen();
                else handleNavigate('kitchen');
              }}
              onOpenPricing={() => {
                if (onOpenPricing) onOpenPricing();
                else if (onOpenSettings) onOpenSettings('subscription');
                else handleNavigate('settings');
              }}
              onOpenSettings={(subTab) => {
                if (onOpenSettings) onOpenSettings(subTab || 'hub');
                else handleNavigate('settings');
              }}
              onOpenWhatsNew={onOpenWhatsNew}
              onOpenFeedback={() => {
                if (typeof onOpenTicketComposer === 'function') onOpenTicketComposer();
                else if (typeof onOpenFeedback === 'function') onOpenFeedback();
                else handleNavigate('chat_center');
              }}
              onInstallPwa={onInstallPwa}
              onSignOut={onSignOut}
            />
          )}
        </div>
      </header>
    </div>
  );
}
