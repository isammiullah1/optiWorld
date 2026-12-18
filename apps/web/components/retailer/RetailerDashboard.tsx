'use client';

import type {
  AlertType,
  RetailerAlert,
  RetailerFeature,
  RetailerInvoiceRow,
} from '@optiworld/shared';
import {
  Banknote,
  BarChart3,
  Bell,
  ClipboardList,
  Clock,
  FlaskConical,
  ListChecks,
  Package,
  Receipt,
  Store,
  Users,
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { alertHref } from './alert-lanes';
import { markAlertRead } from './alerts-api';
import { loadRetailerDashboard, type DashboardPayload } from './dashboard-api';
import {
  firstName,
  formatRelativeTime,
  formatRupee,
  formatShortDate,
  greeting,
} from './dashboard-format';
import { loadRetailerProfile } from './retailer-account-api';
import { canSeeRetailerNav, initials, type RetailerNavItem } from './retailer-nav';

const SHORTCUTS: readonly (RetailerNavItem & {
  tone: 'blue' | 'teal' | 'amber' | 'navy';
})[] = [
  {
    href: '/retailer/customers',
    label: 'Customers',
    icon: Users,
    feature: 'customers',
    tone: 'blue',
  },
  {
    href: '/retailer/reports/sales',
    label: 'Sales',
    icon: Banknote,
    feature: 'reports',
    tone: 'teal',
  },
  {
    href: '/retailer/reports/sales/reports',
    label: 'Reports',
    icon: BarChart3,
    feature: 'reports',
    tone: 'navy',
  },
  {
    href: '/retailer/inventory',
    label: 'Inventory',
    icon: Package,
    feature: 'inventory',
    tone: 'navy',
  },
  {
    href: '/retailer/orders',
    label: 'Orders',
    icon: ClipboardList,
    feature: 'orders',
    tone: 'amber',
  },
  {
    href: '/retailer/alerts',
    label: 'Alerts',
    icon: Bell,
    feature: 'alerts',
    badge: 'alerts',
    tone: 'amber',
  },
  {
    href: '/retailer/lab-jobs',
    label: 'Lab jobs',
    icon: ListChecks,
    feature: 'labJobs',
    tone: 'blue',
  },
  {
    href: '/retailer/lab-orders',
    label: 'Orders in Lab',
    icon: Clock,
    feature: 'billing',
    tone: 'teal',
  },
  {
    href: '/retailer/laboratories',
    label: 'Laboratories',
    icon: FlaskConical,
    feature: 'laboratories',
    tone: 'teal',
  },
  {
    href: '/retailer/wholesalers',
    label: 'Wholesalers',
    icon: Store,
    feature: 'wholesalers',
    tone: 'navy',
  },
];

const TONE_CLASS = {
  blue: 'border-action bg-action-soft text-action',
  teal: 'border-teal bg-teal-soft text-teal',
  amber: 'border-amber bg-amber-soft text-amber',
  navy: 'border-navy bg-canvas text-navy',
} as const;

export function RetailerDashboard({ userName }: { userName: string }): React.ReactElement {
  const { data: session } = useSession();
  const role = session?.user.role ?? 'STAFF';
  const isOwner = role === 'OWNER';
  const [shop, setShop] = useState<Awaited<ReturnType<typeof loadRetailerProfile>>['shop'] | null>(
    null,
  );
  const [features, setFeatures] = useState<RetailerFeature[] | null>(null);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const token = session?.accessToken;
  const canBill = isOwner || features?.includes('billing') === true;
  const shortcuts = SHORTCUTS.filter((item) => canSeeRetailerNav(item, role, features));

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void loadRetailerProfile(token)
      .then((profile) => {
        if (!active) {
          return;
        }
        setShop(profile.shop);
        setFeatures(profile.features);
      })
      .catch(() => undefined);
    void loadRetailerDashboard(token)
      .then((next) => {
        if (active) {
          setDashboard(next);
          setError(null);
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'The dashboard could not be loaded.');
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  const alerts = dashboard?.alerts.slice(0, 3) ?? [];
  const invoices = dashboard?.invoices.slice(0, 3) ?? [];
  const unread = dashboard?.alertMeta.total ?? 0;

  return (
    <div className="mx-auto grid w-full min-w-0 max-w-6xl gap-3">
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <ShopCard shop={shop} />
      <section className="rounded-xl bg-navy p-4 text-white">
        <p className="text-sm text-white/75">
          {greeting(new Date())}, {firstName(userName)}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <HeroStat
            label="Today's sales"
            value={dashboard ? formatRupee(dashboard.stats.todaySales) : '—'}
          />
          <HeroStat
            label="Outstanding"
            value={dashboard ? formatRupee(dashboard.stats.outstandingDues) : '—'}
          />
        </div>
      </section>
      {canBill ? (
        <Link
          href="/retailer/billing/new"
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-action px-4 text-md font-semibold text-white"
        >
          <Receipt size={20} aria-hidden="true" />
          New bill
        </Link>
      ) : features === null && !isOwner ? (
        <div
          className="h-12 animate-pulse rounded-xl border border-line bg-white"
          aria-busy="true"
        />
      ) : null}
      <section className="grid gap-3">
        <h2 className="text-md font-semibold text-ink">Shortcuts</h2>
        {features === null && !isOwner ? (
          <div
            className="h-24 animate-pulse rounded-xl border border-line bg-white"
            aria-busy="true"
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {shortcuts.map((item) => (
              <Shortcut key={item.href} item={item} badge={item.badge === 'alerts' ? unread : 0} />
            ))}
          </div>
        )}
      </section>
      <section className="grid gap-3">
        <h2 className="text-md font-semibold text-ink">Recent alerts</h2>
        {dashboard && alerts.length === 0 ? (
          <p className="text-sm text-ink3">No unread alerts.</p>
        ) : null}
        {!dashboard && !error ? (
          <div
            className="h-20 animate-pulse rounded-xl border border-line bg-white"
            aria-busy="true"
          />
        ) : null}
        {alerts.map((alert) => (
          <AlertCard key={alert.id} alert={alert} token={token} />
        ))}
      </section>
      <section className="grid gap-3">
        <h2 className="text-md font-semibold text-ink">Recent invoices</h2>
        {dashboard && invoices.length === 0 ? (
          <p className="text-sm text-ink3">No invoices yet.</p>
        ) : null}
        {invoices.map((invoice) => (
          <InvoiceCard key={invoice.id} invoice={invoice} />
        ))}
      </section>
    </div>
  );
}

function ShopCard({
  shop,
}: {
  shop: {
    name: string;
    about: string | null;
    city: string | null;
    phone: string | null;
    address: string | null;
  } | null;
}): React.ReactElement | null {
  if (!shop) {
    return (
      <div className="h-20 animate-pulse rounded-xl border border-line bg-white" aria-busy="true" />
    );
  }
  const contact = [shop.city, shop.phone]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
  return (
    <article className="flex items-start gap-3 rounded-xl border border-navy bg-white p-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-navy text-sm font-semibold text-white">
        {initials(shop.name)}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-md font-semibold text-navy">{shop.name}</span>
        {shop.about ? <span className="block text-sm italic text-ink2">{shop.about}</span> : null}
        <span className="block text-sm text-ink2">{contact || 'Contact not set'}</span>
        {shop.address ? <span className="block text-sm text-ink2">{shop.address}</span> : null}
      </span>
    </article>
  );
}

function HeroStat({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-white/60">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function Shortcut({
  item,
  badge,
}: {
  item: (typeof SHORTCUTS)[number];
  badge: number;
}): React.ReactElement {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={`relative flex min-h-[88px] flex-col justify-center gap-2 rounded-xl border p-3 ${TONE_CLASS[item.tone]}`}
    >
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-white">
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="text-sm font-medium text-ink">{item.label}</span>
      {badge > 0 ? (
        <span className="absolute right-2 top-2 rounded-full bg-action px-1.5 py-0.5 text-xs font-semibold text-white">
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
    </Link>
  );
}

function AlertCard({
  alert,
  token,
}: {
  alert: RetailerAlert;
  token: string | undefined;
}): React.ReactElement {
  return (
    <Link
      href={alertHref(alert)}
      onClick={() => {
        if (token && !alert.isRead) {
          void markAlertRead(token, alert.id).catch(() => undefined);
        }
      }}
      className={`block rounded-xl border border-line border-l-[5px] bg-white p-3 ${alertBorder(alert.type)}`}
    >
      <span className="block text-sm font-medium text-ink">{alert.title}</span>
      <span className="mt-1 block text-sm text-ink3">{formatRelativeTime(alert.createdAt)}</span>
    </Link>
  );
}

function InvoiceCard({ invoice }: { invoice: RetailerInvoiceRow }): React.ReactElement {
  return (
    <Link
      href={`/retailer/billing/${invoice.id}`}
      className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-line border-l-[5px] border-l-teal bg-white p-3"
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">{invoice.customerName}</span>
        <span className="mt-1 block text-sm text-ink3">
          #{invoice.invoiceNumber} · {formatShortDate(invoice.issuedAt)}
        </span>
      </span>
      <span className="shrink-0 text-sm font-medium text-ink">{formatRupee(invoice.amount)}</span>
    </Link>
  );
}

function alertBorder(type: AlertType): string {
  if (type === 'PAYMENT_OVERDUE') {
    return 'border-l-danger';
  }
  if (type === 'LOW_STOCK' || type === 'PAYMENT_DUE' || type === 'INVOICE_REVIEW') {
    return 'border-l-amber';
  }
  if (type === 'LAB_JOB_READY' || type === 'ORDER_DELIVERED' || type === 'ORDER_DISPATCHED') {
    return 'border-l-teal';
  }
  return 'border-l-action';
}
