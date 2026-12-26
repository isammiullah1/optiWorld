import type { AppIconName } from './AppIcon';

const TITLE_ICONS: Record<string, AppIconName> = {
  sales: 'sales',
  reports: 'reports',
  'sales reports': 'reports',
  customers: 'customers',
  customer: 'customers',
  'customer report': 'customers',
  clients: 'customers',
  inventory: 'inventory',
  'shop stock': 'inventory',
  stock: 'inventory',
  'stock item': 'inventory',
  ledger: 'ledger',
  'bill pad': 'billPad',
  'lab bills': 'billing',
  bills: 'billing',
  'new bill': 'billing',
  receipt: 'billing',
  invoice: 'billing',
  bill: 'billing',
  pos: 'billing',
  'pos billing': 'billing',
  'lab jobs': 'labJobs',
  'lab job': 'labJobs',
  jobs: 'jobs',
  'add new job': 'jobs',
  orders: 'orders',
  'orders in lab': 'orders',
  order: 'orders',
  'order activity': 'orders',
  laboratories: 'laboratories',
  laboratory: 'dashboard',
  'lab services': 'services',
  'our services': 'services',
  wholesalers: 'wholesalers',
  retailers: 'retailers',
  catalog: 'catalog',
  alerts: 'alerts',
  notifications: 'alerts',
  settings: 'settings',
  profile: 'profile',
  'listing profile': 'profile',
  team: 'team',
  'price control': 'price',
  deliveries: 'deliveries',
  dashboard: 'dashboard',
  more: 'more',
  income: 'reports',
  'aging report': 'ledger',
  'inventory movement': 'inventory',
  'stock movement': 'inventory',
};

export function headingIconForTitle(title: string): AppIconName | null {
  const key = title.trim().toLowerCase();
  if (!key) {
    return null;
  }
  const exact = TITLE_ICONS[key];
  if (exact) {
    return exact;
  }
  if (key.startsWith('sale #') || key.startsWith('edit bill') || key === 'sale') {
    return 'billing';
  }
  if (key.startsWith('order #')) {
    return 'orders';
  }
  if (key.startsWith('invoice')) {
    return 'billing';
  }
  return null;
}
