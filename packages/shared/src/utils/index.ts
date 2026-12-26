import { moneyToCents } from '../sync/pos.js';
import type { AuthSessionUser } from '../types/index.js';

const PAYMENT_AMOUNT_DRAFT = /^(?:\d{0,10}(?:\.\d{0,2})?|\.\d{0,2})$/;

function paymentDraftCents(value: string): number {
  if (value === '.' || value.length === 0) {
    return 0;
  }
  const withoutDot = value.endsWith('.') ? value.slice(0, -1) : value;
  const normalized = withoutDot.startsWith('.') ? `0${withoutDot}` : withoutDot;
  return moneyToCents(normalized.length === 0 ? '0' : normalized);
}

/**
 * Keep a Record payment amount draft only while it is still a possible money
 * value that does not exceed the customer's outstanding balance.
 * Empty input, a trailing decimal point, and shorter edits stay allowed.
 */
export function acceptPaymentAmountDraft(
  nextValue: string,
  outstanding: string,
  previousValue: string,
): string {
  if (nextValue.length === 0) {
    return '';
  }
  if (!PAYMENT_AMOUNT_DRAFT.test(nextValue)) {
    return previousValue;
  }
  const limit = moneyToCents(outstanding);
  if (!Number.isFinite(limit) || paymentDraftCents(nextValue) > limit) {
    return previousValue;
  }
  return nextValue;
}

const DASHBOARD_PATH = {
  RETAILER: '/retailer/dashboard',
  WHOLESALER: '/wholesaler/dashboard',
  LABORATORY: '/laboratory/dashboard',
} as const;

export function dashboardPathForSession(user: Pick<AuthSessionUser, 'role' | 'orgType'>): string {
  if (user.role === 'SUPER_ADMIN' || user.orgType === null) {
    return '/admin/dashboard';
  }

  return DASHBOARD_PATH[user.orgType];
}

const SALE_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function isSameSaleDay(issuedAt: Date, now: Date = new Date()): boolean {
  return SALE_DAY.format(issuedAt) === SALE_DAY.format(now);
}

export function receiptContactNumber(
  phone: string | null | undefined,
  whatsapp: string | null | undefined,
): string {
  const primary = phone?.trim() ?? '';
  if (primary.length > 0) {
    return primary;
  }
  const fallback = whatsapp?.trim() ?? '';
  if (fallback.length > 0) {
    return fallback;
  }
  return '—';
}

/** Digits to send a receipt on WhatsApp. Prefer the saved WhatsApp number, then phone. */
export function receiptSendDigits(
  phone: string | null | undefined,
  whatsapp: string | null | undefined,
): string {
  const whatsappDigits = (whatsapp ?? '').replace(/\D/g, '');
  if (whatsappDigits.length > 0) {
    return whatsappDigits;
  }
  return (phone ?? '').replace(/\D/g, '');
}

/** Prefix a stored prescription title in round brackets. Leave the text unchanged when the title is missing. */
export function withReceiptPrescriptionTitle(
  title: string | null | undefined,
  summary: string | null | undefined,
): string | null {
  const text = summary?.trim() ?? '';
  if (text.length === 0) {
    return summary == null ? null : text;
  }
  const name = title?.trim() ?? '';
  if (name.length === 0) {
    return text;
  }
  const marker = `(${name})`;
  return text
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.length === 0) {
        return trimmed;
      }
      const labeled = /^(Prescription \d+: )(.*)$/.exec(trimmed);
      if (labeled) {
        const rest = labeled[2] ?? '';
        return rest.startsWith(marker) ? trimmed : `${labeled[1]}${marker} ${rest}`;
      }
      return trimmed.startsWith(marker) ? trimmed : `${marker} ${trimmed}`;
    })
    .join('\n');
}

type ReceiptPrescriptionItem = {
  prescriptionSummary: string | null;
  prescriptionSummaries: readonly string[];
  prescription: { title?: string | null } | null;
};

function receiptItemTitle(item: ReceiptPrescriptionItem): string | null {
  return item.prescription?.title ?? null;
}

/** Summaries for one receipt item, with the stored title in round brackets when a single reading is shown. */
export function titledReceiptPrescriptionSummaries(item: ReceiptPrescriptionItem): string[] {
  if (item.prescriptionSummaries.length === 1) {
    const titled = withReceiptPrescriptionTitle(
      receiptItemTitle(item),
      item.prescriptionSummaries[0] ?? '',
    );
    return titled ? [titled] : [];
  }
  return item.prescriptionSummaries
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/** Fallback prescription text for one receipt item, titled when a single reading is shown. */
export function titledReceiptPrescriptionFallback(item: ReceiptPrescriptionItem): string | null {
  if (item.prescriptionSummaries.length > 1) {
    return item.prescriptionSummary;
  }
  return withReceiptPrescriptionTitle(receiptItemTitle(item), item.prescriptionSummary);
}

/** Combined prescription text printed on a sale view or bill receipt. */
export function titledReceiptPrescriptionText(item: ReceiptPrescriptionItem): string | null {
  if (!item.prescriptionSummary && item.prescriptionSummaries.length === 0) {
    return null;
  }
  if (item.prescriptionSummaries.length > 1) {
    return item.prescriptionSummaries
      .map((summary, index) => `Prescription ${index + 1}: ${summary}`)
      .join('\n');
  }
  const raw = item.prescriptionSummaries[0] ?? item.prescriptionSummary;
  return withReceiptPrescriptionTitle(receiptItemTitle(item), raw);
}

/** Round-bracket suffix for lab jobs on a receipt prescription line. Empty when none were chosen. */
export function receiptLabJobSuffix(jobs: readonly string[] | undefined): string {
  const names = (jobs ?? []).map((name) => name.trim()).filter((name) => name.length > 0);
  if (names.length === 0) {
    return '';
  }
  return ` (${names.join(', ')})`;
}

/** Receipt prescription text with the lab jobs chosen for that prescription. */
export function formatReceiptPrescriptionLine(
  summary: string,
  jobs: readonly string[] | undefined,
  index: number,
  labeled: boolean,
): string {
  const body = `${summary.trim()}${receiptLabJobSuffix(jobs)}`;
  return labeled ? `Prescription ${index + 1}: ${body}` : body;
}

type ReceiptPrescriptionPart = {
  summary: string;
  jobs: readonly string[] | undefined;
};

function receiptPrescriptionKey(summary: string, jobs: readonly string[] | undefined): string {
  return `${summary.trim()}${receiptLabJobSuffix(jobs)}`;
}

function distinctReceiptPrescriptions(
  parts: readonly ReceiptPrescriptionPart[],
): ReceiptPrescriptionPart[] {
  const distinct: ReceiptPrescriptionPart[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const summary = part.summary.trim();
    if (summary.length === 0) {
      continue;
    }
    const key = receiptPrescriptionKey(summary, part.jobs);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    distinct.push({ summary, jobs: part.jobs });
  }
  return distinct;
}

/**
 * Receipt lines for one item. Identical readings with the same lab jobs print once.
 * Labels appear only when more than one distinct prescription is shown.
 */
export function receiptPrescriptionLines(
  summaries: readonly string[],
  jobs: readonly (readonly string[] | undefined)[] | undefined,
  fallbackSummary?: string | null,
): string[] {
  const fromSummaries = summaries.map((summary, index) => ({
    summary,
    jobs: jobs?.[index],
  }));
  const source = fromSummaries.some((part) => part.summary.trim().length > 0)
    ? fromSummaries
    : (fallbackSummary ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .map((summary, index) => ({ summary, jobs: jobs?.[index] }));
  const distinct = distinctReceiptPrescriptions(source);
  const labeled = distinct.length > 1;
  return distinct.map((part, index) =>
    formatReceiptPrescriptionLine(part.summary, part.jobs, index, labeled),
  );
}

/** Names for stored lab job ids, keeping the order the bill saved. */
export function labJobNamesForIds(
  ids: readonly string[] | undefined,
  namesById: ReadonlyMap<string, string>,
): string[] {
  const names: string[] = [];
  for (const id of ids ?? []) {
    const name = namesById.get(id)?.trim() ?? '';
    if (name.length > 0 && !names.includes(name)) {
      names.push(name);
    }
  }
  return names;
}

export function routePrefixForOrgType(orgType: AuthSessionUser['orgType']): string | null {
  if (orgType === null) {
    return '/admin';
  }

  switch (orgType) {
    case 'RETAILER':
      return '/retailer';
    case 'WHOLESALER':
      return '/wholesaler';
    case 'LABORATORY':
      return '/laboratory';
  }
}
