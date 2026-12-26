'use client';

import type { AlertType, WholesalerDashboard as DashboardData } from '@optiworld/shared';
import {
  ArrowUpRight,
  Banknote,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  Check,
  ClipboardList,
  Clock,
  FlaskConical,
  Package,
  PackageCheck,
  Plus,
  Receipt,
  ScrollText,
  Tags,
  Truck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { firstName, greeting } from '@/components/retailer/dashboard-format';

import { OrderTable } from './OrderTable';
import { loadWholesalerDashboard } from './wholesaler-api';

const PIPELINE = [
  {
    status: 'PENDING',
    label: 'Pending',
    icon: Clock,
    card: 'ow-glass-card-strong',
    mark: 'bg-amber-soft text-amber',
  },
  {
    status: 'CONFIRMED',
    label: 'Confirmed',
    icon: Check,
    card: 'ow-glass-card-strong',
    mark: 'bg-action-soft text-action',
  },
  {
    status: 'DISPATCHED',
    label: 'Dispatched',
    icon: Truck,
    card: 'ow-glass-card-strong',
    mark: 'bg-teal-soft text-teal',
  },
  {
    status: 'DELIVERED',
    label: 'Delivered',
    icon: PackageCheck,
    card: 'ow-glass-card-strong',
    mark: 'bg-[var(--ow-navy-soft)] text-navy',
  },
] as const;

const SHOP_SHORTCUTS: readonly {
  href: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}[] = [
  { href: '/wholesaler/customers', label: 'Customers', icon: Users },
  { href: '/wholesaler/sales', label: 'Sales', icon: Banknote },
  { href: '/wholesaler/sales/reports', label: 'Reports', icon: BarChart3 },
  { href: '/wholesaler/inventory', label: 'Inventory', icon: Package },
  { href: '/wholesaler/ledger', label: 'Ledger', icon: BookOpen, adminOnly: true },
  { href: '/wholesaler/alerts', label: 'Alerts', icon: Bell },
  { href: '/wholesaler/deliveries', label: 'Deliveries', icon: Truck },
  { href: '/wholesaler/khaata', label: 'Khaata', icon: ScrollText, adminOnly: true },
  { href: '/wholesaler/lab-orders', label: 'Orders in Lab', icon: Clock },
];

export function WholesalerDashboard(): React.ReactElement {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback((): void => {
    const token = session?.accessToken;
    if (!token) {
      return;
    }
    void loadWholesalerDashboard(token)
      .then((dashboard) => {
        setData(dashboard);
        setError('');
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'Could not load the dashboard');
      });
  }, [session?.accessToken]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (status === 'loading' || (status === 'authenticated' && !data && !error)) {
    return <DashboardSkeleton />;
  }
  if (error || !data) {
    return (
      <div className="ow-glass-card p-6" role="alert">
        <p className="text-md font-medium text-ink">Dashboard unavailable</p>
        <p className="mt-1 text-sm text-ink2">{error || 'Try again in a moment.'}</p>
        <button
          type="button"
          className="mt-3 min-h-11 text-sm font-medium text-action"
          onClick={refresh}
        >
          Try again
        </button>
      </div>
    );
  }

  const userName = session?.user.name ?? '';

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="ow-glass-card-strong px-4 py-3 text-sm text-ink2">
          {userName ? `${greeting(new Date())}, ${firstName(userName)}` : greeting(new Date())}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/wholesaler/orders?new=1"
            className="inline-flex min-h-16 items-center gap-3 rounded-[18px] bg-amber px-3 pr-5 text-md font-semibold text-white"
          >
            <span className="grid h-12 w-12 place-items-center rounded-lg bg-white text-amber">
              <ClipboardList size={22} aria-hidden="true" />
            </span>
            <Plus size={22} aria-hidden="true" />
            New order
          </Link>
          <Link
            href="/wholesaler/billing/new"
            className="inline-flex min-h-16 items-center gap-3 rounded-[18px] bg-navy px-3 pr-5 text-md font-semibold text-white"
          >
            <span className="grid h-12 w-12 place-items-center rounded-lg bg-white text-navy">
              <Receipt size={22} aria-hidden="true" />
            </span>
            <Plus size={22} aria-hidden="true" />
            New sale
          </Link>
        </div>
      </div>
      <section className="ow-glass-card grid gap-3 p-3" aria-label="Shop shortcuts">
        <p className="text-sm font-medium text-ink">Shop</p>
        <div className="grid grid-cols-3 gap-3">
          {SHOP_SHORTCUTS.filter((item) => !item.adminOnly || session?.user.role === 'ADMIN').map(
            (item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex min-h-[5.5rem] flex-col items-center justify-center gap-2 rounded-xl border border-line bg-white px-2 py-3 text-center"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-action-soft text-action">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="text-sm font-medium text-ink">{item.label}</span>
                </Link>
              );
            },
          )}
        </div>
      </section>
      <section className="grid gap-2" aria-label="Order book">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {PIPELINE.map((stage) => {
            const Icon = stage.icon;
            return (
              <button
                key={stage.status}
                type="button"
                onClick={() => router.push(`/wholesaler/orders?status=${stage.status}`)}
                className={`${stage.card} flex min-h-[5.25rem] min-w-0 items-center gap-3 px-3 py-3 text-left`}
              >
                <span
                  className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-xl ${stage.mark}`}
                >
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="relative min-w-0">
                  <span className="block text-2xl font-semibold leading-none text-navy">
                    {data.pipeline[stage.status]}
                  </span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-sm text-ink2">
                    {stage.label}
                    <Delta value={data.pipelineDelta[stage.status]} />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <LedgerLink
            label="Retailers"
            value={String(data.activeConnections)}
            icon={Users}
            card="ow-glass-card"
            mark="bg-action-soft text-action"
            onClick={() => router.push('/wholesaler/retailers')}
          />
          <LedgerLink
            label="Catalog"
            value={String(data.catalogProducts)}
            icon={Tags}
            card="ow-glass-card"
            mark="bg-teal-soft text-teal"
            note={
              data.outOfStockProducts > 0 ? `${data.outOfStockProducts} out of stock` : undefined
            }
            onClick={() => router.push('/wholesaler/catalog')}
          />
          <LedgerLink
            label="Today"
            value={String(data.ordersToday)}
            icon={Calendar}
            card="ow-glass-card"
            mark="bg-amber-soft text-amber"
            delta={data.ordersTodayDelta}
            onClick={() => router.push('/wholesaler/orders')}
          />
        </div>
      </section>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_22.5rem]">
        <div className="grid gap-4">
          <NoticeBoard notices={data.notices} />
          <StockBoard notes={data.stockNotes} />
        </div>
        <OrderTable orders={data.recentOrders} onChanged={refresh} />
      </div>
    </div>
  );
}

function Delta({ value }: { value: number }): React.ReactElement {
  if (value > 0) {
    return <span className="font-medium text-teal">↑ {value}</span>;
  }
  if (value < 0) {
    return <span className="font-medium text-danger">↓ {Math.abs(value)}</span>;
  }
  return <span className="text-ink3">—</span>;
}

function LedgerLink({
  label,
  value,
  note,
  icon: Icon,
  card,
  mark,
  delta,
  onClick,
}: {
  label: string;
  value: string;
  note?: string;
  icon: typeof Users;
  card: string;
  mark: string;
  delta?: number;
  onClick: () => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${card} flex min-h-[4.5rem] min-w-0 items-center gap-3 px-3 py-2.5 text-left`}
    >
      <span className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-xl ${mark}`}>
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className="relative min-w-0">
        <span className="block text-xl font-semibold leading-none text-navy">{value}</span>
        <span className="mt-1 flex items-center gap-1.5 text-sm text-ink2">
          {label}
          {delta === undefined ? null : <Delta value={delta} />}
        </span>
        {note ? <span className="block text-xs leading-tight text-amber">{note}</span> : null}
      </span>
    </button>
  );
}

function noticeTone(type: AlertType): {
  label: string;
  row: string;
  mark: string;
  labelClass: string;
  icon: typeof Bell;
} {
  switch (type) {
    case 'LOW_STOCK':
      return {
        label: 'Stock',
        row: 'bg-amber-soft',
        mark: 'bg-white text-amber',
        labelClass: 'text-amber',
        icon: Package,
      };
    case 'PAYMENT_DUE':
    case 'PAYMENT_OVERDUE':
      return {
        label: 'Payment',
        row: 'bg-danger-soft',
        mark: 'bg-white text-danger',
        labelClass: 'text-danger',
        icon: Clock,
      };
    case 'ORDER_PLACED':
      return {
        label: 'New order',
        row: 'bg-action-soft',
        mark: 'bg-white text-action',
        labelClass: 'text-action',
        icon: ClipboardList,
      };
    case 'ORDER_CONFIRMED':
      return {
        label: 'Confirmed',
        row: 'bg-action-soft',
        mark: 'bg-white text-action',
        labelClass: 'text-action',
        icon: Check,
      };
    case 'ORDER_DISPATCHED':
      return {
        label: 'Dispatched',
        row: 'bg-teal-soft',
        mark: 'bg-white text-teal',
        labelClass: 'text-teal',
        icon: Truck,
      };
    case 'ORDER_DELIVERED':
      return {
        label: 'Delivered',
        row: 'bg-[color-mix(in_srgb,var(--ow-navy)_8%,white)]',
        mark: 'bg-white text-navy',
        labelClass: 'text-navy',
        icon: PackageCheck,
      };
    case 'INVOICE_REVIEW':
      return {
        label: 'Sale',
        row: 'bg-teal-soft',
        mark: 'bg-white text-teal',
        labelClass: 'text-teal',
        icon: Receipt,
      };
    case 'CONNECTION_REQUEST':
      return {
        label: 'Retailer',
        row: 'bg-[color-mix(in_srgb,var(--ow-navy)_8%,white)]',
        mark: 'bg-white text-navy',
        labelClass: 'text-navy',
        icon: Users,
      };
    case 'LAB_JOB_STATUS':
    case 'LAB_JOB_READY':
      return {
        label: 'Laboratory',
        row: 'bg-teal-soft',
        mark: 'bg-white text-teal',
        labelClass: 'text-teal',
        icon: FlaskConical,
      };
    default:
      return {
        label: 'Notice',
        row: 'bg-white',
        mark: 'bg-canvas text-navy',
        labelClass: 'text-ink3',
        icon: Bell,
      };
  }
}

function NoticeBoard({ notices }: { notices: DashboardData['notices'] }): React.ReactElement {
  return (
    <section className="ow-glass-card">
      <header className="relative flex items-center justify-between gap-3 border-b border-[var(--ow-glass-edge-soft)] px-4 py-3">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-navy">
          <Bell size={16} aria-hidden="true" />
          Notifications
        </h2>
        <Link
          href="/wholesaler/notifications"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-action px-3 text-xs font-medium text-white"
        >
          Open
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </header>
      {notices.length === 0 ? (
        <p className="relative px-4 py-6 text-sm text-ink2">No new notifications.</p>
      ) : (
        <ul className="relative grid gap-2 p-3">
          {notices.map((notice) => {
            const tone = noticeTone(notice.type);
            const Icon = tone.icon;
            return (
              <li key={notice.id} className="ow-glass-chip flex items-start gap-3 px-3 py-3">
                <span
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${tone.mark}`}
                >
                  <Icon size={16} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span
                    className={`block text-xs font-medium uppercase tracking-wide ${tone.labelClass}`}
                  >
                    {tone.label}
                  </span>
                  <span className="mt-0.5 block text-sm font-medium text-ink">{notice.title}</span>
                  <span className="mt-0.5 block text-xs text-ink2">{notice.body}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function StockBoard({ notes }: { notes: DashboardData['stockNotes'] }): React.ReactElement {
  return (
    <section className="ow-glass-card">
      <header className="relative flex items-center justify-between gap-3 border-b border-[var(--ow-glass-edge-soft)] px-4 py-3">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-navy">
          <Package size={16} aria-hidden="true" />
          Stock
        </h2>
        <Link href="/wholesaler/inventory" className="text-xs font-medium text-action">
          Inventory
        </Link>
      </header>
      {notes.length === 0 ? (
        <p className="relative px-4 py-6 text-sm text-ink2">Stock levels look steady.</p>
      ) : (
        <ul className="relative">
          {notes.map((note) => (
            <li
              key={`${note.kind}-${note.id}`}
              className="flex items-center justify-between gap-3 border-b border-[var(--ow-glass-edge-soft)] px-4 py-3 last:border-0"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink">
                  {note.productName}
                </span>
                <span className="block text-xs text-ink2">{note.priceCode}</span>
              </span>
              <span
                className={`shrink-0 text-xs font-medium ${note.kind === 'LOW' ? 'text-amber' : 'text-teal'}`}
              >
                {note.kind === 'LOW'
                  ? `${note.stockQty} left · threshold ${note.lowStockThreshold}`
                  : `Added · ${note.stockQty} in stock`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DashboardSkeleton(): React.ReactElement {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.25fr)_22.5rem]">
        <div className="ow-glass-card h-96 animate-pulse" />
        <div className="ow-glass-card h-64 animate-pulse" />
      </div>
      <div className="ow-glass-card h-48 animate-pulse" />
    </div>
  );
}
