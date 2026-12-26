'use client';

import type { WholesalerFeature } from '@optiworld/shared';
import { Settings } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { SignOutButton } from '@/components/auth/SignOutButton';
import { SidebarShopMark } from '@/components/retailer/SidebarShopMark';

import {
  WHOLESALER_NAV,
  WHOLESALER_SECTIONS,
  canSeeWholesalerNav,
  isWholesalerNavActive,
  roleLabel,
} from './wholesaler-nav';

type WholesalerSidebarProps = {
  userName: string;
  role: string;
  orgName: string;
  logoUrl: string | null;
  pendingOrderCount: number;
  features: readonly WholesalerFeature[] | null;
};

export function WholesalerSidebar({
  userName,
  role,
  orgName,
  logoUrl,
  pendingOrderCount,
  features,
}: WholesalerSidebarProps): React.ReactElement {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-16 flex-col bg-navy text-white md:flex lg:w-[280px]">
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-4 lg:px-4">
        <SidebarShopMark logoUrl={logoUrl} />
        <span className="hidden min-w-0 lg:block">
          {orgName ? (
            <span className="block truncate text-md font-semibold text-white">{orgName}</span>
          ) : (
            <span className="block h-4 w-28 rounded bg-white/10" />
          )}
          <span className="block text-xs uppercase tracking-wide text-white/60">Wholesaler</span>
        </span>
      </div>
      <nav className="flex-1 overflow-y-auto px-2" aria-label="Wholesaler">
        {WHOLESALER_SECTIONS.map((section) => {
          const items = WHOLESALER_NAV.filter(
            (item) =>
              item.section === section &&
              canSeeWholesalerNav(item.feature, role, features, item.href),
          );
          if (items.length === 0) {
            return null;
          }
          return (
            <div key={section} className="mb-3">
              <p className="hidden px-2 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-white/40 lg:block">
                {section}
              </p>
              <ul className="space-y-1">
                {items.map((item) => {
                  const active = isWholesalerNavActive(pathname, item.href);
                  const Icon = item.icon;
                  const count = 'badge' in item && item.badge === 'pending' ? pendingOrderCount : 0;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        title={item.label}
                        className={`relative flex min-h-11 items-center gap-2 rounded-lg px-2 text-base lg:px-3 ${
                          active
                            ? 'ow-nav-active text-white'
                            : 'text-white/75 hover:bg-white/[0.08] hover:text-white'
                        }`}
                      >
                        <Icon size={18} aria-hidden="true" />
                        <span className="hidden truncate lg:inline">{item.label}</span>
                        <CountBadge count={count} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-white/10 px-2 py-3 lg:px-3">
        <div className="flex items-center gap-2">
          <Link
            href="/wholesaler/profile"
            aria-label="Open profile"
            title="Profile"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-1 hover:bg-white/[0.08]"
          >
            <span
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-medium text-white"
              aria-hidden="true"
            >
              {initials(userName)}
            </span>
            <span className="hidden min-w-0 flex-1 lg:block">
              <span className="block truncate text-sm font-medium text-white">{userName}</span>
              <span className="block truncate text-xs text-white/60">{roleLabel(role)}</span>
            </span>
          </Link>
          <Link
            href="/wholesaler/settings"
            aria-label="Settings"
            title="Settings"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/[0.08] hover:text-white"
          >
            <Settings size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className="border-t border-white/10 p-2 lg:p-3">
        <p className="hidden px-2 text-center text-[12px] leading-4 text-white/60 lg:block">
          Powered by OptiWorld
        </p>
        <SignOutButton variant="sidebar" />
      </div>
    </aside>
  );
}

function CountBadge({ count }: { count: number }): React.ReactElement | null {
  if (count <= 0) {
    return null;
  }
  const label = count > 99 ? '99+' : String(count);
  return (
    <span className="absolute right-1 top-1 rounded-full bg-action px-1.5 py-0.5 text-xs font-medium leading-none text-white lg:static lg:ml-auto">
      {label}
    </span>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  const letters = parts.map((part) => part[0] ?? '').join('');
  return letters.toUpperCase() || 'OW';
}
