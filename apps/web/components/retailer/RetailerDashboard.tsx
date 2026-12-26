'use client';

import type {
  AlertCategory,
  AlertType,
  RetailerAlert,
  RetailerFeature,
  RetailerInvoiceRow,
} from '@optiworld/shared';
import {
  Ban,
  Banknote,
  BarChart3,
  Bell,
  ClipboardList,
  Clock,
  FileWarning,
  FlaskConical,
  LayoutGrid,
  ListChecks,
  Package,
  Receipt,
  Store,
  Users,
  type LucideIcon,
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

const SHORTCUTS: readonly RetailerNavItem[] = [
  {
    href: '/retailer/customers',
    label: 'Customers',
    icon: Users,
    feature: 'customers',
  },
  {
    href: '/retailer/reports/sales',
    label: 'Sales',
    icon: Banknote,
    feature: 'reports',
  },
  {
    href: '/retailer/reports/sales/reports',
    label: 'Reports',
    icon: BarChart3,
    feature: 'reports',
  },
  {
    href: '/retailer/inventory',
    label: 'Inventory',
    icon: Package,
    feature: 'inventory',
  },
  {
    href: '/retailer/orders',
    label: 'Orders',
    icon: ClipboardList,
    feature: 'orders',
  },
  {
    href: '/retailer/alerts',
    label: 'Alerts',
    icon: Bell,
    feature: 'alerts',
    badge: 'alerts',
  },
  {
    href: '/retailer/lab-jobs',
    label: 'Lab jobs',
    icon: ListChecks,
    feature: 'labJobs',
  },
  {
    href: '/retailer/lab-orders',
    label: 'Orders in Lab',
    icon: Clock,
    feature: 'billing',
  },
  {
    href: '/retailer/laboratories',
    label: 'Laboratories',
    icon: FlaskConical,
    feature: 'laboratories',
  },
  {
    href: '/retailer/wholesalers',
    label: 'Wholesalers',
    icon: Store,
    feature: 'wholesalers',
  },
];

const TONE_CLASS = [
  'bg-action-soft text-action',
  'bg-amber-soft text-amber',
  'bg-[var(--ow-work-soft)] text-[var(--ow-work)]',
  'bg-[var(--ow-sent-soft)] text-[var(--ow-sent)]',
  'bg-[var(--ow-navy-soft)] text-navy',
  'bg-teal-soft text-teal',
] as const;

function shortcutToneIndexes(count: number, columnSets: readonly number[]): number[] {
  const neighbors = Array.from({ length: count }, () => new Set<number>());
  for (const columns of columnSets) {
    for (let index = 0; index < count; index += 1) {
      const column = index % columns;
      if (column + 1 < columns && index + 1 < count) {
        neighbors[index]?.add(index + 1);
        neighbors[index + 1]?.add(index);
      }
      if (index + columns < count) {
        neighbors[index]?.add(index + columns);
        neighbors[index + columns]?.add(index);
      }
    }
  }
  const assigned = Array.from({ length: count }, () => -1);
  for (let index = 0; index < count; index += 1) {
    const used = new Set(
      [...(neighbors[index] ?? [])]
        .map((neighbor) => assigned[neighbor] ?? -1)
        .filter((tone) => tone >= 0),
    );
    let tone = 0;
    while (used.has(tone)) {
      tone += 1;
    }
    assigned[index] = tone;
  }
  return assigned;
}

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
  const shortcutTones = shortcutToneIndexes(shortcuts.length, [2, 4]);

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
    <div className="grid w-full min-w-0 max-w-full gap-3">
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <ShopCard shop={shop} />
      <section className="ow-glass-card-strong p-4">
        <p className="relative text-sm text-ink2">
          {greeting(new Date())}, {firstName(userName)}
        </p>
        <div className="relative mt-3 grid grid-cols-2 gap-3">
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
          className="flex min-h-12 items-center justify-center gap-2 rounded-[18px] bg-action px-4 text-md font-semibold text-white"
        >
          <Receipt size={20} aria-hidden="true" />
          New bill
        </Link>
      ) : features === null && !isOwner ? (
        <div className="ow-glass-card h-12 animate-pulse" aria-busy="true" />
      ) : null}
      <section className="ow-glass-card grid gap-3 p-3">
        <div className="relative">
          <SectionHeading icon={LayoutGrid}>Shortcuts</SectionHeading>
        </div>
        {features === null && !isOwner ? (
          <div className="ow-glass-chip relative h-24 animate-pulse" aria-busy="true" />
        ) : (
          <div className="relative grid grid-cols-2 gap-3 overflow-x-hidden sm:grid-cols-4">
            {shortcuts.map((item, index) => (
              <Shortcut
                key={item.href}
                item={item}
                tone={shortcutTones[index] ?? 0}
                badge={item.badge === 'alerts' ? unread : 0}
              />
            ))}
          </div>
        )}
      </section>
      <section className="ow-glass-card grid gap-3 p-3">
        <div className="relative">
          <SectionHeading icon={Bell}>Recent alerts</SectionHeading>
        </div>
        {dashboard && alerts.length === 0 ? (
          <p className="relative text-sm text-ink2">No unread alerts.</p>
        ) : null}
        {!dashboard && !error ? (
          <div className="ow-glass-chip relative h-20 animate-pulse" aria-busy="true" />
        ) : null}
        {alerts.map((alert) => (
          <AlertCard key={alert.id} alert={alert} token={token} />
        ))}
      </section>
      <section className="ow-glass-card grid gap-3 p-3">
        <div className="relative">
          <SectionHeading icon={Receipt}>Recent invoices</SectionHeading>
        </div>
        {dashboard && invoices.length === 0 ? (
          <p className="relative text-sm text-ink2">No invoices yet.</p>
        ) : null}
        {invoices.map((invoice) => (
          <InvoiceCard key={invoice.id} invoice={invoice} />
        ))}
      </section>
    </div>
  );
}

function SectionHeading({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: string;
}): React.ReactElement {
  return (
    <h2 className="flex min-w-0 items-center gap-2 text-md font-semibold text-ink">
      <Icon size={18} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </h2>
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
    return <div className="ow-glass-card h-20 animate-pulse" aria-busy="true" />;
  }
  const contact = [shop.city, shop.phone]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
  return (
    <article className="ow-glass-card-strong flex items-start gap-3 p-3">
      <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-navy text-sm font-semibold text-white">
        {initials(shop.name)}
      </span>
      <span className="relative min-w-0">
        <span className="block truncate text-md font-semibold text-ink">{shop.name}</span>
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
      <p className="text-xs uppercase tracking-wide text-ink2">{label}</p>
      <p className="mt-1 whitespace-nowrap text-xl font-semibold text-ink sm:text-2xl">{value}</p>
    </div>
  );
}

function Shortcut({
  item,
  tone,
  badge,
}: {
  item: (typeof SHORTCUTS)[number];
  tone: number;
  badge: number;
}): React.ReactElement {
  const Icon = item.icon;
  const toneClass = TONE_CLASS[tone % TONE_CLASS.length] ?? TONE_CLASS[0];
  return (
    <Link
      href={item.href}
      className="ow-glass-chip relative flex min-h-[88px] min-w-0 flex-col justify-center gap-2 p-3"
    >
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${toneClass}`}>
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0 break-words text-sm font-medium text-ink">{item.label}</span>
      {badge > 0 ? (
        <span className="absolute right-2 top-2 max-w-[calc(100%-1rem)] truncate rounded-full bg-action px-1.5 py-0.5 text-xs font-semibold text-white">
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
  const look = alertCategoryLook(alert.type);
  const Icon = look.icon;
  return (
    <Link
      href={alertHref(alert)}
      onClick={() => {
        if (token && !alert.isRead) {
          void markAlertRead(token, alert.id).catch(() => undefined);
        }
      }}
      className={`ow-glass-card-strong relative flex min-h-11 min-w-0 items-start gap-3 border-l-[5px] p-3 ${look.card}`}
    >
      <Icon size={18} className={`relative mt-0.5 shrink-0 ${look.iconClass}`} aria-hidden="true" />
      <span className="relative min-w-0">
        <span className="block break-words text-sm font-medium text-ink">{alert.title}</span>
        <span className="mt-1 block text-sm text-ink3">{formatRelativeTime(alert.createdAt)}</span>
      </span>
    </Link>
  );
}

function InvoiceCard({ invoice }: { invoice: RetailerInvoiceRow }): React.ReactElement {
  const look = invoiceCategoryLook(invoice);
  const Icon = look.icon;
  return (
    <Link
      href={`/retailer/billing/${invoice.id}`}
      aria-label={`${look.label} invoice ${invoice.invoiceNumber}, ${invoice.customerName}`}
      className={`ow-glass-card-strong relative flex min-h-11 min-w-0 items-center justify-between gap-3 border-l-[5px] p-3 ${look.card}`}
    >
      <span className="relative flex min-w-0 items-start gap-2">
        <Icon size={18} className={`mt-0.5 shrink-0 ${look.iconClass}`} aria-hidden="true" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-ink">
            {invoice.customerName}
          </span>
          <span className="mt-1 block truncate text-sm text-ink2">
            #{invoice.invoiceNumber} · {formatShortDate(invoice.issuedAt)}
          </span>
        </span>
      </span>
      <span className="relative shrink-0 text-sm font-medium text-ink">
        {formatRupee(invoice.amount)}
      </span>
    </Link>
  );
}

const INVOICE_CATEGORY_LOOK: Record<
  'PAID' | 'CREDIT' | 'CANCELLED',
  { card: string; iconClass: string; icon: LucideIcon; label: string }
> = {
  PAID: {
    card: 'border-l-teal',
    iconClass: 'text-teal',
    icon: Banknote,
    label: 'Paid',
  },
  CREDIT: {
    card: 'border-l-action',
    iconClass: 'text-action',
    icon: Clock,
    label: 'Credit',
  },
  CANCELLED: {
    card: 'border-l-danger',
    iconClass: 'text-danger',
    icon: Ban,
    label: 'Cancelled',
  },
};

function invoiceCategory(invoice: RetailerInvoiceRow): 'PAID' | 'CREDIT' | 'CANCELLED' {
  if (invoice.cancelled) {
    return 'CANCELLED';
  }
  return invoice.status;
}

function invoiceCategoryLook(invoice: RetailerInvoiceRow): {
  card: string;
  iconClass: string;
  icon: LucideIcon;
  label: string;
} {
  return INVOICE_CATEGORY_LOOK[invoiceCategory(invoice)];
}

const ALERT_CATEGORY_LOOK: Record<
  Exclude<AlertCategory, 'ALL'>,
  { card: string; iconClass: string; icon: LucideIcon }
> = {
  ORDERS: {
    card: 'border-l-action',
    iconClass: 'text-action',
    icon: ClipboardList,
  },
  LAB_JOBS: {
    card: 'border-l-teal',
    iconClass: 'text-teal',
    icon: FlaskConical,
  },
  PAYMENTS: {
    card: 'border-l-danger',
    iconClass: 'text-danger',
    icon: Banknote,
  },
  LOW_STOCK: {
    card: 'border-l-amber',
    iconClass: 'text-amber',
    icon: Package,
  },
  REVIEWS: {
    card: 'border-l-navy',
    iconClass: 'text-navy',
    icon: FileWarning,
  },
};

function alertCategory(type: AlertType): Exclude<AlertCategory, 'ALL'> {
  if (type === 'LOW_STOCK') {
    return 'LOW_STOCK';
  }
  if (type === 'PAYMENT_DUE' || type === 'PAYMENT_OVERDUE') {
    return 'PAYMENTS';
  }
  if (type === 'LAB_JOB_STATUS' || type === 'LAB_JOB_READY' || type === 'CONNECTION_REQUEST') {
    return 'LAB_JOBS';
  }
  if (type === 'INVOICE_REVIEW') {
    return 'REVIEWS';
  }
  return 'ORDERS';
}

function alertCategoryLook(type: AlertType): {
  card: string;
  iconClass: string;
  icon: LucideIcon;
} {
  return ALERT_CATEGORY_LOOK[alertCategory(type)];
}
