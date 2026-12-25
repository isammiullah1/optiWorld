import { prisma } from '@optiworld/db';
import { labJobNamesForIds } from '@optiworld/shared';

type ReceiptItemSource = {
  id: string;
  prescription: unknown;
};

type NamedJob = {
  prescription: unknown;
  names: string[];
};

/** Lab job names for each prescription summary on a receipt, scoped to this shop. */
export async function receiptLabJobsByItem(
  orgId: string,
  invoiceId: string,
  items: readonly ReceiptItemSource[],
): Promise<Map<string, string[][]>> {
  const readings = items.map((item) => ({
    id: item.id,
    slots: indexedReadings(item.prescription).filter((slot) => prescriptionHasText(slot.value)),
  }));
  const storedIds = readings.flatMap((item) =>
    item.slots.flatMap((slot) => storedServiceIds(slot.value)),
  );
  const [shopServices, labServices, shopExpenses, labJobs] = await Promise.all([
    storedIds.length === 0
      ? Promise.resolve([])
      : prisma.shopLabService.findMany({
          where: { orgId, id: { in: storedIds } },
          select: { id: true, name: true },
        }),
    storedIds.length === 0
      ? Promise.resolve([])
      : prisma.labService.findMany({
          where: {
            id: { in: storedIds },
            lab: { labClients: { some: { linkedOrgId: orgId, status: 'APPROVED' } } },
          },
          select: { id: true, name: true, labOrgId: true },
        }),
    prisma.shopLabExpense.findMany({
      where: { orgId, invoiceId },
      select: { serviceName: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.labJob.findMany({
      where: { retailerOrgId: orgId, retailerInvoiceId: invoiceId },
      select: {
        prescription: true,
        labBill: {
          select: {
            retailerOrgId: true,
            lines: { select: { serviceName: true }, orderBy: { createdAt: 'asc' } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const shopNames = new Map(shopServices.map((service) => [service.id, service.name]));
  const labNames = new Map(labServices.map((service) => [service.id, service.name]));
  const unusedJobs: NamedJob[] = labJobs.map((job) => ({
    prescription: job.prescription,
    names:
      job.labBill && (job.labBill.retailerOrgId === null || job.labBill.retailerOrgId === orgId)
        ? uniqueNames(job.labBill.lines.map((line) => line.serviceName))
        : [],
  }));

  const assigned = new Map<string, string[][]>();
  const unmatched: Array<{ itemId: string; slot: number }> = [];
  for (const item of readings) {
    const jobs = item.slots.map((slot, slotIndex) => {
      const ids = storedServiceIds(slot.value);
      if (ids.length > 0) {
        const labOrgId = storedLabOrgId(slot.value);
        const names = labJobNamesForIds(ids, labOrgId ? labNames : shopNames);
        if (names.length > 0) {
          return names;
        }
        const fallback = labJobNamesForIds(ids, labOrgId ? shopNames : labNames);
        if (fallback.length > 0) {
          return fallback;
        }
      }
      const matched = takeMatchingJob(unusedJobs, slot.value);
      if (matched.length > 0) {
        return matched;
      }
      unmatched.push({ itemId: item.id, slot: slotIndex });
      return [];
    });
    assigned.set(item.id, jobs);
  }

  if (unmatched.length > 0 && shopExpenses.length > 0) {
    const chunks = splitExpenseNames(
      shopExpenses.map((row) => row.serviceName),
      unmatched.length,
    );
    unmatched.forEach((entry, index) => {
      const jobs = assigned.get(entry.itemId);
      if (!jobs) {
        return;
      }
      jobs[entry.slot] = chunks[index] ?? [];
    });
  }

  return assigned;
}

function splitExpenseNames(names: readonly string[], readingCount: number): string[][] {
  const cleaned = names.map((name) => name.trim()).filter((name) => name.length > 0);
  if (readingCount <= 0) {
    return [];
  }
  if (readingCount === 1) {
    return [uniqueNames(cleaned)];
  }
  if (cleaned.length === readingCount) {
    return cleaned.map((name) => [name]);
  }
  if (cleaned.length > 0 && cleaned.length % readingCount === 0) {
    const size = cleaned.length / readingCount;
    return Array.from({ length: readingCount }, (_, index) =>
      uniqueNames(cleaned.slice(index * size, index * size + size)),
    );
  }
  const shared = uniqueNames(cleaned);
  return Array.from({ length: readingCount }, () => [...shared]);
}

function takeMatchingJob(jobs: NamedJob[], reading: unknown): string[] {
  const key = readingKey(reading);
  if (!key) {
    return [];
  }
  const index = jobs.findIndex((job) => readingKey(job.prescription) === key);
  if (index < 0) {
    return [];
  }
  const [matched] = jobs.splice(index, 1);
  return matched?.names ?? [];
}

function storedServiceIds(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return [];
  }
  const ids = (value as { labServiceIds?: unknown }).labServiceIds;
  if (!Array.isArray(ids)) {
    return [];
  }
  return ids.filter((id): id is string => typeof id === 'string' && id.length > 0);
}

function storedLabOrgId(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const labOrgId = (value as { labOrgId?: unknown }).labOrgId;
  return typeof labOrgId === 'string' && labOrgId.length > 0 ? labOrgId : null;
}

function indexedReadings(value: unknown): Array<{ index: number; value: unknown }> {
  if (!value || typeof value !== 'object') {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) =>
      entry && typeof entry === 'object' ? [{ index, value: entry }] : [],
    );
  }
  const record = value as Record<string, unknown>;
  if (Array.isArray(record.readings)) {
    return record.readings.flatMap((entry, index) =>
      entry && typeof entry === 'object' ? [{ index, value: entry }] : [],
    );
  }
  return [{ index: 0, value }];
}

function prescriptionHasText(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.summary === 'string' && record.summary.trim().length > 0) {
    return true;
  }
  return Boolean(eyeKey(record.right) || eyeKey(record.left));
}

function readingKey(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const right = eyeKey(record.right);
  const left = eyeKey(record.left);
  if (!right && !left) {
    return null;
  }
  const add = typeof record.add === 'string' ? record.add.trim() : '';
  const pd = typeof record.pd === 'string' ? record.pd.trim() : '';
  return `${right}|${left}|${add}|${pd}`;
}

function eyeKey(value: unknown): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return '';
  }
  const eye = value as Record<string, unknown>;
  const sphere = typeof eye.sphere === 'string' ? eye.sphere.trim() : '';
  const cylinder = typeof eye.cylinder === 'string' ? eye.cylinder.trim() : '';
  const axis = typeof eye.axis === 'string' ? eye.axis.trim() : '';
  if (!sphere && !cylinder && !axis) {
    return '';
  }
  return `${sphere}/${cylinder}/${axis}`;
}

function uniqueNames(names: readonly string[]): string[] {
  const unique: string[] = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (trimmed.length > 0 && !unique.includes(trimmed)) {
      unique.push(trimmed);
    }
  }
  return unique;
}
