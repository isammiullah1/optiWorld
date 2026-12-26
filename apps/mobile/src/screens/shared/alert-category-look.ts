import type { AlertCategory, OrgType, RetailerAlert } from '@optiworld/shared';

import type { AppIconName } from '../../components/shared/AppIcon';
import { colors } from '../../theme/colors';

export type AlertCategoryLook = {
  fill: string;
  edge: string;
  icon: AppIconName;
};

export type NoticeCategory = {
  id: string;
  label: string;
  empty: string;
  look: AlertCategoryLook;
};

const RETAILER_LOOK: Record<Exclude<AlertCategory, 'ALL'>, AlertCategoryLook> = {
  ORDERS: { fill: colors.blueSoft, edge: colors.blue, icon: 'orders' },
  LAB_JOBS: { fill: colors.tealSoft, edge: colors.teal, icon: 'laboratories' },
  PAYMENTS: { fill: colors.redSoft, edge: colors.red, icon: 'ledger' },
  LOW_STOCK: { fill: colors.amberSoft, edge: colors.amber, icon: 'inventory' },
  REVIEWS: { fill: colors.navySoft, edge: colors.navy, icon: 'billing' },
};

const RETAILER_CATEGORIES: readonly NoticeCategory[] = [
  {
    id: 'ORDERS',
    label: 'Orders',
    empty: 'Wholesaler order updates will show up here.',
    look: RETAILER_LOOK.ORDERS,
  },
  {
    id: 'LAB_JOBS',
    label: 'Lab Jobs',
    empty: 'Laboratory updates will show up here.',
    look: RETAILER_LOOK.LAB_JOBS,
  },
  {
    id: 'PAYMENTS',
    label: 'Payment Dues',
    empty: 'Due and overdue balances will show up here.',
    look: RETAILER_LOOK.PAYMENTS,
  },
  {
    id: 'LOW_STOCK',
    label: 'Low Stock',
    empty: 'Items at or below their threshold will show up here.',
    look: RETAILER_LOOK.LOW_STOCK,
  },
  {
    id: 'REVIEWS',
    label: 'Needs review',
    empty: 'Offline sales that need a check will show up here.',
    look: RETAILER_LOOK.REVIEWS,
  },
];

const WHOLESALER_LOOK = {
  ORDERS: { fill: colors.blueSoft, edge: colors.blue, icon: 'orders' },
  CANCELLATIONS: { fill: colors.redSoft, edge: colors.red, icon: 'alerts' },
  UPDATES: { fill: colors.tealSoft, edge: colors.teal, icon: 'deliveries' },
  CONNECTIONS: { fill: colors.navySoft, edge: colors.navy, icon: 'retailers' },
  STOCK: { fill: colors.amberSoft, edge: colors.amber, icon: 'inventory' },
} as const satisfies Record<string, AlertCategoryLook>;

const WHOLESALER_CATEGORIES: readonly NoticeCategory[] = [
  {
    id: 'ORDERS',
    label: 'Orders',
    empty: 'New orders will show up here.',
    look: WHOLESALER_LOOK.ORDERS,
  },
  {
    id: 'CANCELLATIONS',
    label: 'Cancellations',
    empty: 'Cancellation requests will show up here.',
    look: WHOLESALER_LOOK.CANCELLATIONS,
  },
  {
    id: 'UPDATES',
    label: 'Order updates',
    empty: 'Order updates will show up here.',
    look: WHOLESALER_LOOK.UPDATES,
  },
  {
    id: 'CONNECTIONS',
    label: 'Connections',
    empty: 'Connection requests will show up here.',
    look: WHOLESALER_LOOK.CONNECTIONS,
  },
  {
    id: 'STOCK',
    label: 'Low stock',
    empty: 'Stock warnings will show up here.',
    look: WHOLESALER_LOOK.STOCK,
  },
];

const LAB_LOOK = {
  JOBS: { fill: colors.blueSoft, edge: colors.blue, icon: 'jobs' },
  REQUESTS: { fill: colors.redSoft, edge: colors.red, icon: 'alerts' },
  UPDATES: { fill: colors.tealSoft, edge: colors.teal, icon: 'labJobs' },
  CONNECTIONS: { fill: colors.navySoft, edge: colors.navy, icon: 'customers' },
  STOCK: { fill: colors.amberSoft, edge: colors.amber, icon: 'inventory' },
} as const satisfies Record<string, AlertCategoryLook>;

const LAB_CATEGORIES: readonly NoticeCategory[] = [
  {
    id: 'JOBS',
    label: 'New jobs',
    empty: 'New jobs from shops will show up here.',
    look: LAB_LOOK.JOBS,
  },
  {
    id: 'REQUESTS',
    label: 'Shop requests',
    empty: 'Cancellation or prescription requests will show up here.',
    look: LAB_LOOK.REQUESTS,
  },
  {
    id: 'UPDATES',
    label: 'Job updates',
    empty: 'Job updates will show up here.',
    look: LAB_LOOK.UPDATES,
  },
  {
    id: 'CONNECTIONS',
    label: 'Connections',
    empty: 'Connection requests will show up here.',
    look: LAB_LOOK.CONNECTIONS,
  },
  {
    id: 'STOCK',
    label: 'Low stock',
    empty: 'Stock warnings will show up here.',
    look: LAB_LOOK.STOCK,
  },
];

export function noticeCategories(orgType: OrgType): readonly NoticeCategory[] {
  if (orgType === 'WHOLESALER') {
    return [
      ...WHOLESALER_CATEGORIES,
      {
        id: 'LAB_JOBS',
        label: 'Lab Jobs',
        empty: 'Laboratory updates will show up here.',
        look: RETAILER_LOOK.LAB_JOBS,
      },
      {
        id: 'PAYMENTS',
        label: 'Payment Dues',
        empty: 'Due and overdue balances will show up here.',
        look: RETAILER_LOOK.PAYMENTS,
      },
      {
        id: 'REVIEWS',
        label: 'Needs review',
        empty: 'Offline sales that need a check will show up here.',
        look: RETAILER_LOOK.REVIEWS,
      },
    ];
  }
  if (orgType === 'LABORATORY') {
    return LAB_CATEGORIES;
  }
  return RETAILER_CATEGORIES;
}

export function retailerAlertCategory(type: RetailerAlert['type']): Exclude<AlertCategory, 'ALL'> {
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

export function retailerAlertCategoryLook(type: RetailerAlert['type']): AlertCategoryLook {
  return RETAILER_LOOK[retailerAlertCategory(type)];
}

export function noticeCategoryId(orgType: OrgType, alert: RetailerAlert): string {
  if (orgType === 'WHOLESALER') {
    const shop = retailerAlertCategory(alert.type);
    if (shop === 'LAB_JOBS' || shop === 'PAYMENTS' || shop === 'REVIEWS') {
      return shop;
    }
    return wholesalerLane(alert);
  }
  if (orgType === 'LABORATORY') {
    return labLane(alert);
  }
  return retailerAlertCategory(alert.type);
}

export function noticeCategoryLook(orgType: OrgType, alert: RetailerAlert): AlertCategoryLook {
  const id = noticeCategoryId(orgType, alert);
  const match = noticeCategories(orgType).find((category) => category.id === id);
  return match?.look ?? RETAILER_LOOK.ORDERS;
}

export function noticeNeedsReply(orgType: OrgType, alert: RetailerAlert): boolean {
  if (alert.type === 'CONNECTION_REQUEST') {
    return true;
  }
  if (orgType === 'RETAILER') {
    return false;
  }
  return /request/i.test(alert.title);
}

function wholesalerLane(alert: RetailerAlert): string {
  if (alert.type === 'LOW_STOCK') {
    return 'STOCK';
  }
  if (alert.type === 'CONNECTION_REQUEST') {
    return 'CONNECTIONS';
  }
  if (/cancel/i.test(alert.title)) {
    return 'CANCELLATIONS';
  }
  if (alert.type === 'ORDER_DISPATCHED' || alert.type === 'ORDER_DELIVERED') {
    return 'UPDATES';
  }
  if (alert.type.startsWith('ORDER_')) {
    return 'ORDERS';
  }
  return 'UPDATES';
}

function labLane(alert: RetailerAlert): string {
  if (alert.type === 'LOW_STOCK') {
    return 'STOCK';
  }
  if (alert.type === 'CONNECTION_REQUEST') {
    return 'CONNECTIONS';
  }
  if (alert.title === 'New job assigned') {
    return 'JOBS';
  }
  if (/request/i.test(alert.title)) {
    return 'REQUESTS';
  }
  return 'UPDATES';
}
