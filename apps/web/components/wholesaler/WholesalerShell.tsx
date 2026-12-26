'use client';

import type { WholesalerFeature } from '@optiworld/shared';
import { LayoutDashboard, Menu, Tags, Users, ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';

import { useShopScope } from '@/lib/shop-scope';
import { SignOutButton } from '@/components/auth/SignOutButton';

import { isAppGlassPath } from '@/components/PastelGlass';
import { BackNav } from '@/components/retailer/BackNav';
import { loadWholesalerAccess } from './wholesaler-account-api';
import { WHOLESALER_ORDERS_CHANGED, loadWholesalerShell } from './wholesaler-api';
import { WholesalerSidebar } from './WholesalerSidebar';
import {
  WHOLESALER_NAV,
  canSeeWholesalerNav,
  isWholesalerNavActive,
  wholesalerPageIcon,
  wholesalerPageTitle,
} from './wholesaler-nav';

type WholesalerShellProps = {
  userName: string;
  role: string;
  children: React.ReactNode;
};

export function WholesalerShell({
  userName,
  role,
  children,
}: WholesalerShellProps): React.ReactElement {
  useShopScope('wholesaler');
  const pathname = usePathname();
  const { data: session } = useSession();
  const [orgName, setOrgName] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [pendingOrderCount, setPendingOrderCount] = useState(0);
  const [features, setFeatures] = useState<readonly WholesalerFeature[] | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const refresh = (): void => {
      const token = session?.accessToken;
      if (!token) {
        return;
      }
      void loadWholesalerShell(token)
        .then((shell) => {
          setOrgName(shell.orgName);
          setLogoUrl(shell.logoUrl);
          setPendingOrderCount(shell.pendingOrderCount);
        })
        .catch(() => undefined);
    };
    refresh();
    window.addEventListener(WHOLESALER_ORDERS_CHANGED, refresh);
    return () => window.removeEventListener(WHOLESALER_ORDERS_CHANGED, refresh);
  }, [pathname, session?.accessToken]);

  useEffect(() => {
    const token = session?.accessToken;
    if (!token) {
      return;
    }
    void loadWholesalerAccess(token)
      .then((access) => setFeatures(access.features))
      .catch(() => setFeatures(null));
  }, [session?.accessToken]);

  const allowed = (feature: WholesalerFeature | null): boolean =>
    canSeeWholesalerNav(feature, role, features);
  const PageIcon = wholesalerPageIcon(pathname);
  const dashboardGlass = isAppGlassPath(pathname);

  return (
    <div
      className={
        dashboardGlass ? 'ow-pastel-wash min-h-screen text-ink' : 'min-h-screen bg-canvas text-ink'
      }
    >
      <WholesalerSidebar
        userName={userName}
        role={role}
        orgName={orgName}
        logoUrl={logoUrl}
        pendingOrderCount={pendingOrderCount}
        features={features}
      />
      <div className="min-w-0 md:pl-16 lg:pl-[280px]">
        <header
          className={`flex h-14 items-center px-3 md:px-5 ${
            dashboardGlass ? 'ow-glass-header' : 'border-b border-line bg-white'
          }`}
        >
          <h1 className="flex min-w-0 items-center gap-2 text-lg font-semibold text-ink">
            <PageIcon size={20} className="shrink-0 text-navy" aria-hidden="true" />
            <span className="truncate">{wholesalerPageTitle(pathname)}</span>
          </h1>
        </header>
        <div className="min-w-0 px-3 py-3 pb-24 md:px-5 md:py-4 md:pb-4">
          <BackNav />
          {children}
        </div>
      </div>
      <nav
        className={`fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 md:hidden ${
          dashboardGlass ? 'ow-glass-header' : 'border-t border-line bg-white'
        }`}
        aria-label="Wholesaler"
      >
        <Tab
          href="/wholesaler/dashboard"
          label="Home"
          icon={LayoutDashboard}
          pathname={pathname}
          tone="navy"
        />
        {allowed('orders') ? (
          <Tab
            href="/wholesaler/orders"
            label="Orders"
            icon={ClipboardList}
            pathname={pathname}
            count={pendingOrderCount}
            tone="amber"
          />
        ) : null}
        {allowed('catalog') ? (
          <Tab
            href="/wholesaler/catalog"
            label="Catalog"
            icon={Tags}
            pathname={pathname}
            tone="teal"
          />
        ) : null}
        {allowed('retailers') ? (
          <Tab
            href="/wholesaler/retailers"
            label="Retailers"
            icon={Users}
            pathname={pathname}
            tone="action"
          />
        ) : null}
        <button
          type="button"
          aria-expanded={moreOpen}
          className="flex min-w-0 flex-col items-center justify-center gap-1 px-1"
          onClick={() => setMoreOpen((open) => !open)}
        >
          <span
            className={`grid h-8 w-8 place-items-center rounded-lg ${moreOpen ? 'bg-canvas' : ''}`}
          >
            <Menu size={20} className="text-navy-light" aria-hidden="true" />
          </span>
          <span
            className={`w-full truncate text-center text-[12px] leading-none ${
              moreOpen ? 'font-semibold text-ink' : 'font-medium text-ink2'
            }`}
          >
            More
          </span>
        </button>
      </nav>
      {moreOpen ? (
        <div className="fixed inset-x-0 bottom-16 z-20 border-t border-line bg-white p-3 md:hidden">
          {WHOLESALER_NAV.filter(
            (item) =>
              item.href !== '/wholesaler/dashboard' &&
              item.href !== '/wholesaler/orders' &&
              item.href !== '/wholesaler/catalog' &&
              item.href !== '/wholesaler/retailers' &&
              canSeeWholesalerNav(item.feature, role, features, item.href),
          ).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block min-h-11 py-2 text-sm"
              onClick={() => setMoreOpen(false)}
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/wholesaler/settings"
            className="block min-h-11 py-2 text-sm"
            onClick={() => setMoreOpen(false)}
          >
            Settings
          </Link>
          <SignOutButton variant="menu" />
        </div>
      ) : null}
    </div>
  );
}

const TAB_ICON = {
  navy: 'text-navy',
  amber: 'text-amber',
  teal: 'text-teal',
  action: 'text-action',
} as const;

const TAB_SOFT = {
  navy: 'bg-action-soft',
  amber: 'bg-amber-soft',
  teal: 'bg-teal-soft',
  action: 'bg-action-soft',
} as const;

function Tab({
  href,
  label,
  icon: Icon,
  pathname,
  count = 0,
  tone,
}: {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  pathname: string;
  count?: number;
  tone: keyof typeof TAB_ICON;
}): React.ReactElement {
  const active = isWholesalerNavActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className="flex min-w-0 flex-col items-center justify-center gap-1 px-1"
    >
      <span
        className={`relative grid h-8 w-8 place-items-center rounded-lg ${active ? TAB_SOFT[tone] : ''}`}
      >
        <Icon size={20} className={TAB_ICON[tone]} aria-hidden="true" />
        {count > 0 ? (
          <span className="absolute -right-1.5 -top-1 min-w-[16px] rounded-full bg-amber px-1 text-center text-[11px] font-semibold leading-none text-white">
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </span>
      <span
        className={`w-full truncate text-center text-[12px] leading-none ${
          active ? 'font-semibold text-ink' : 'font-medium text-ink2'
        }`}
      >
        {label}
      </span>
    </Link>
  );
}
