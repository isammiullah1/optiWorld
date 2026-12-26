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

export function saleDateTimeLabel(iso: string): string {
  const date = parseISO(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
