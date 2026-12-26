import type { AuthSessionUser } from '@optiworld/shared';

let orgType: AuthSessionUser['orgType'] | null = null;

export function setMobileOrg(next: AuthSessionUser['orgType'] | null): void {
  orgType = next;
}

export function mobileOrgType(): AuthSessionUser['orgType'] | null {
  return orgType;
}

/** Shop routes. Wholesaler counter mirrors the retailer shop API. */
export function shopApi(path: string): string {
  const root = orgType === 'WHOLESALER' ? '/api/v1/wholesaler/counter' : '/api/v1/retailer';
  return `${root}${path.startsWith('/') ? path : `/${path}`}`;
}

export function shopLabJobPath(jobId: string): string {
  if (orgType === 'WHOLESALER') {
    return `/api/v1/wholesaler/counter/lab-jobs/${jobId}`;
  }
  return `/api/v1/lab-jobs/${jobId}`;
}

export function shopInvoiceLabJobPath(): string {
  if (orgType === 'WHOLESALER') {
    return '/api/v1/wholesaler/counter/invoice-lab-jobs';
  }
  return '/api/v1/lab-jobs';
}
