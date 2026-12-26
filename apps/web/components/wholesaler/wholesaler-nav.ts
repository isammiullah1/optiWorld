import type { WholesalerFeature } from '@optiworld/shared';
import type { LucideIcon } from 'lucide-react';
import {
  Banknote,
  BarChart3,
  Bell,
  Clock,
  Scissors,
  BookOpen,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  ListChecks,
  Package,
  Receipt,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Store,
  Tags,
  Truck,
  Users,
} from 'lucide-react';

export type WholesalerNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  section: 'Overview' | 'Shop' | 'Catalog' | 'Insights';
  badge?: 'pending';
  feature: WholesalerFeature | null;
};

export const WHOLESALER_NAV = [
  {
    href: '/wholesaler/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    section: 'Overview',
    feature: null,
  },
  {
    href: '/wholesaler/orders',
    label: 'Orders',
    icon: ClipboardList,
    section: 'Overview',
    badge: 'pending',
    feature: 'orders',
  },
  {
    href: '/wholesaler/notifications',
    label: 'Notifications',
    icon: Bell,
    section: 'Overview',
    feature: 'notifications',
  },
  {
    href: '/wholesaler/billing/new',
    label: 'POS',
    icon: Receipt,
    section: 'Shop',
    feature: 'billing',
  },
  {
    href: '/wholesaler/pending-orders',
    label: 'Pending orders',
    icon: ClipboardList,
    section: 'Shop',
    feature: 'billing',
  },
  {
    href: '/wholesaler/lab-orders',
    label: 'Orders in Lab',
    icon: Clock,
    section: 'Shop',
    feature: 'billing',
  },
  {
    href: '/wholesaler/deliveries',
    label: 'Deliveries',
    icon: Truck,
    section: 'Shop',
    feature: 'billing',
  },
  {
    href: '/wholesaler/lab-services',
    label: 'Lab services',
    icon: Scissors,
    section: 'Shop',
    feature: 'billing',
  },
  { href: '/wholesaler/sales', label: 'Sales', icon: Banknote, section: 'Shop', feature: 'sales' },
  {
    href: '/wholesaler/sales/reports',
    label: 'Sales reports',
    icon: BarChart3,
    section: 'Shop',
    feature: 'sales',
  },
  {
    href: '/wholesaler/reports/customers',
    label: 'Customer report',
    icon: Users,
    section: 'Shop',
    feature: 'sales',
  },
  {
    href: '/wholesaler/reports/aging',
    label: 'Aging report',
    icon: Clock,
    section: 'Shop',
    feature: 'ledger',
  },
  {
    href: '/wholesaler/ledger',
    label: 'Ledger',
    icon: BookOpen,
    section: 'Shop',
    feature: 'ledger',
  },
  {
    href: '/wholesaler/retailer-accounts',
    label: 'Retailer accounts',
    icon: Users,
    section: 'Catalog',
    feature: 'ledger',
  },
  {
    href: '/wholesaler/khaata',
    label: 'Khaata',
    icon: ScrollText,
    section: 'Shop',
    feature: 'customers',
  },
  {
    href: '/wholesaler/inventory',
    label: 'Inventory',
    icon: Package,
    section: 'Shop',
    feature: 'inventory',
  },
  {
    href: '/wholesaler/customers',
    label: 'Customers',
    icon: Users,
    section: 'Shop',
    feature: 'customers',
  },
  {
    href: '/wholesaler/bill-pad',
    label: 'Bill pad',
    icon: ScrollText,
    section: 'Shop',
    feature: 'billPad',
  },
  {
    href: '/wholesaler/catalog',
    label: 'Catalog',
    icon: Tags,
    section: 'Catalog',
    feature: 'catalog',
  },
  {
    href: '/wholesaler/retailers',
    label: 'Retailers',
    icon: Users,
    section: 'Catalog',
    feature: 'retailers',
  },
  {
    href: '/wholesaler/wholesalers',
    label: 'Wholesalers',
    icon: Store,
    section: 'Catalog',
    feature: 'orders',
  },
  {
    href: '/wholesaler/purchases',
    label: 'Purchases',
    icon: ClipboardList,
    section: 'Catalog',
    feature: 'orders',
  },
  {
    href: '/wholesaler/laboratories',
    label: 'Laboratories',
    icon: FlaskConical,
    section: 'Shop',
    feature: 'billing',
  },
  {
    href: '/wholesaler/lab-jobs',
    label: 'Lab jobs',
    icon: ListChecks,
    section: 'Shop',
    feature: 'billing',
  },
  {
    href: '/wholesaler/lab-bills',
    label: 'Lab bills',
    icon: Receipt,
    section: 'Shop',
    feature: 'billing',
  },
  {
    href: '/wholesaler/alerts',
    label: 'Alerts',
    icon: Bell,
    section: 'Overview',
    feature: 'notifications',
  },
  {
    href: '/wholesaler/price-control',
    label: 'Price Control',
    icon: SlidersHorizontal,
    section: 'Catalog',
    feature: 'priceControl',
  },
  {
    href: '/wholesaler/reports',
    label: 'Reports',
    icon: BarChart3,
    section: 'Insights',
    feature: 'reports',
  },
  {
    href: '/wholesaler/shop-profile',
    label: 'Shop profile',
    icon: Store,
    section: 'Insights',
    feature: null,
  },
  {
    href: '/wholesaler/profile',
    label: 'Listing profile',
    icon: Store,
    section: 'Insights',
    feature: null,
  },
] as const satisfies readonly WholesalerNavItem[];

export function canSeeWholesalerNav(
  feature: WholesalerFeature | null,
  role: string,
  features: readonly WholesalerFeature[] | null,
  href?: string,
): boolean {
  if (
    (href === '/wholesaler/khaata' ||
      href === '/wholesaler/ledger' ||
      href === '/wholesaler/reports/aging') &&
    role !== 'ADMIN'
  ) {
    return false;
  }
  if (feature === null || role === 'ADMIN') {
    return true;
  }
  return features?.includes(feature) ?? false;
}

export const WHOLESALER_SECTIONS = ['Overview', 'Shop', 'Catalog', 'Insights'] as const;

export function isWholesalerNavActive(pathname: string, href: string): boolean {
  if (href === '/wholesaler/billing/new') {
    return pathname.startsWith('/wholesaler/billing');
  }
  if (href === '/wholesaler/dashboard' || href === '/wholesaler/sales') {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function wholesalerPageTitle(pathname: string): string {
  if (pathname.startsWith('/wholesaler/orders/')) {
    return 'Order';
  }
  if (pathname.startsWith('/wholesaler/billing/new')) {
    return 'POS';
  }
  if (pathname.includes('/receipt')) {
    return 'Receipt';
  }
  if (pathname.startsWith('/wholesaler/billing/')) {
    return 'Bill';
  }
  if (pathname.startsWith('/wholesaler/inventory/')) {
    return 'Stock item';
  }
  if (pathname.startsWith('/wholesaler/customers/')) {
    return 'Customer';
  }
  if (pathname.startsWith('/wholesaler/lab-jobs/')) {
    return 'Lab job';
  }
  if (pathname.startsWith('/wholesaler/purchases/')) {
    return 'Purchase';
  }
  if (pathname.includes('/wholesalers/') && pathname.endsWith('/catalog')) {
    return 'Catalog';
  }
  const match = WHOLESALER_NAV.find((item) => isWholesalerNavActive(pathname, item.href));
  return match?.label ?? 'Wholesaler';
}

export function wholesalerPageIcon(pathname: string): LucideIcon {
  if (pathname.startsWith('/wholesaler/orders')) {
    return ClipboardList;
  }
  if (pathname.startsWith('/wholesaler/billing') || pathname.includes('/receipt')) {
    return Receipt;
  }
  if (pathname.startsWith('/wholesaler/inventory')) {
    return Package;
  }
  if (pathname.startsWith('/wholesaler/customers')) {
    return Users;
  }
  const match = WHOLESALER_NAV.find((item) => isWholesalerNavActive(pathname, item.href));
  if (match) {
    return match.icon;
  }
  if (pathname.startsWith('/wholesaler/settings')) {
    return Settings;
  }
  return LayoutDashboard;
}

export function roleLabel(role: string): string {
  if (role === 'ADMIN') {
    return 'Admin';
  }
  if (role === 'ORDER_HANDLER') {
    return 'Order handler';
  }
  return role;
}
