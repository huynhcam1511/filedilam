import React from 'react';
import { LayoutGrid, Menu, Package, ReceiptText, ShoppingBag } from 'lucide-react';
import { canAccessNavTab } from './SidebarNav';

export default function MobileBottomBar({
  tab,
  onSelectTab,
  onOpenMenu,
  roleMode = 'owner',
  rolePermissions = null,
  preset = null,
  industryId = '',
  businessTypes = undefined,
  hiddenNavSet = undefined,
  navPrefs = undefined,
  enableKitchenFlow = false,
}) {
  const accessCtx = {
    roleMode,
    rolePermissions,
    preset,
    industryId,
    businessTypes,
    hiddenNavSet,
    navPrefs,
    hybridMode: true,
    enableKitchenFlow,
  };
  const canOrders = canAccessNavTab('orders', accessCtx);
  const canInventory = canAccessNavTab('inventory', accessCtx);

  const items = [
    {
      id: 'dashboard',
      label: 'Tổng quan',
      icon: LayoutGrid,
      active: tab === 'dashboard',
      onClick: () => onSelectTab?.('dashboard'),
    },
    ...(canOrders
      ? [
          {
            id: 'orders',
            label: 'Đơn hàng',
            icon: ReceiptText,
            active: tab === 'orders',
            onClick: () => onSelectTab?.('orders'),
          },
        ]
      : []),
    {
      id: 'pos',
      label: 'Bán hàng',
      icon: ShoppingBag,
      isPrimary: true,
      active: tab === 'pos',
      onClick: () => onSelectTab?.('pos'),
    },
    ...(canInventory
      ? [
          {
            id: 'inventory',
            label: 'Hàng hóa',
            icon: Package,
            active:
              tab === 'inventory' ||
              tab === 'product_categories' ||
              tab === 'product_options' ||
              tab === 'product_combos' ||
              tab === 'product_price_books',
            onClick: () => onSelectTab?.('inventory'),
          },
        ]
      : []),
    {
      id: 'menu',
      label: 'Menu',
      icon: Menu,
      active: false,
      onClick: () => onOpenMenu?.(),
    },
  ];

  return (
    <nav
      aria-label="Điều hướng nhanh di động"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
    >
      <div
        className="grid items-stretch h-14 px-1"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const Icon = item.icon;
          if (item.isPrimary) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 text-[var(--fdl-primary-text)] font-semibold active:scale-95 transition"
              >
                <span className="w-9 h-7 rounded-lg bg-[var(--fdl-primary)] text-white inline-flex items-center justify-center shadow-xs">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-[11px] leading-none truncate max-w-full">{item.label}</span>
              </button>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 transition ${
                item.active
                  ? 'text-[var(--fdl-primary-text)] font-semibold'
                  : 'text-slate-600 hover:text-slate-900 font-medium'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[11px] leading-none truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
