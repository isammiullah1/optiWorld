import { format, parseISO } from 'date-fns';
import { isSameSaleDay } from '@optiworld/shared';

export function safeSameSaleDay(issuedAt: string): boolean {
  const issued = parseISO(issuedAt);
  if (Number.isNaN(issued.getTime())) {
    return false;
  }
  try {
    return isSameSaleDay(issued);
  } catch {
    return issuedAt.slice(0, 10) === new Date().toISOString().slice(0, 10);
  }
}

export function saleDateLabel(issuedAt: string): string {
  const issued = parseISO(issuedAt);
  if (Number.isNaN(issued.getTime())) {
    return issuedAt.slice(0, 10);
  }
  return format(issued, 'd MMM yyyy');
}
