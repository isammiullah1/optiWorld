/** Exact checkbox label on a lab line whose quantity is greater than 1. */
export const REPEAT_PRESCRIPTION_AND_LAB_LABEL = 'Use same Prescription and lab jobs for all';

/** Resizes the slot list to the line quantity and drops readings past that quantity. */
export function fitPrescriptionSlots<T>(
  slots: readonly (T | null | undefined)[],
  quantity: number,
): (T | null)[] {
  const count = Math.min(9999, Math.max(1, Math.trunc(quantity) || 1));
  const next = slots.slice(0, count).map((slot) => slot ?? null);
  while (next.length < count) {
    next.push(null);
  }
  return next;
}

/** Next slot the bill can open, or null once the line already has one reading per unit. */
export function nextOpenPrescriptionSlot<T>(
  slots: readonly (T | null | undefined)[],
  quantity: number,
  isFilled: (slot: T) => boolean,
): number | null {
  const count = Math.min(9999, Math.max(1, Math.trunc(quantity) || 1));
  let filled = 0;
  let empty: number | null = null;
  const limit = Math.min(slots.length, count);
  for (let index = 0; index < limit; index += 1) {
    const slot = slots[index];
    if (slot != null && isFilled(slot)) {
      filled += 1;
    } else if (empty === null) {
      empty = index;
    }
  }
  if (filled >= count) {
    return null;
  }
  return empty ?? Math.min(filled, count - 1);
}

/** How many prescriptions the bill collects for this quantity. */
export function billPrescriptionSlotCount(quantity: number, repeatForAll: boolean): number {
  const count = Math.min(9999, Math.max(1, Math.trunc(quantity) || 1));
  return repeatForAll && count > 1 ? 1 : count;
}

export type LabLineReading = {
  labOrgId?: string;
  labServiceIds?: readonly string[];
};

export type LabQuantityItem = {
  quantity: number;
  prescription?: LabLineReading | null;
  prescriptions?: ReadonlyArray<LabLineReading | null> | null;
  repeatPrescriptionAndLab?: boolean;
};

export type LabQuantityFlags = {
  sendPrescriptionToLab?: boolean;
  assignAllToLab?: boolean;
};

/** Readings on a bill line, preferring the per-quantity list when it is present. */
export function itemPrescriptionReadings<T>(item: {
  prescription?: T | null;
  prescriptions?: ReadonlyArray<T | null> | null;
}): Array<T | null> {
  if (item.prescriptions && item.prescriptions.length > 0) {
    return item.prescriptions.map((slot) => slot ?? null);
  }
  return item.prescription ? [item.prescription] : [];
}

/** Whether this line is being sent to a laboratory on the current bill. */
export function itemSentToLab(
  item: LabQuantityItem,
  flags: LabQuantityFlags,
  needsPrescription: boolean,
): boolean {
  if (!needsPrescription) {
    return false;
  }
  if (flags.sendPrescriptionToLab === true || flags.assignAllToLab === true) {
    return true;
  }
  return itemPrescriptionReadings(item).some((reading) => Boolean(reading?.labOrgId));
}

/**
 * When the repeat checkbox is on, copies the first reading onto every unit.
 * Otherwise keeps one slot per quantity.
 */
export function readingsForLabQuantity<T>(item: {
  quantity: number;
  prescription?: T | null;
  prescriptions?: ReadonlyArray<T | null> | null;
  repeatPrescriptionAndLab?: boolean;
}): Array<T | null> {
  const readings = itemPrescriptionReadings(item);
  const quantity = Math.min(9999, Math.max(1, Math.trunc(item.quantity) || 1));
  if (item.repeatPrescriptionAndLab === true && quantity > 1) {
    const first = readings.find((reading) => reading != null) ?? null;
    return Array.from({ length: quantity }, () => first);
  }
  return fitPrescriptionSlots(readings, quantity);
}

/**
 * Returns a message when a prescription item is missing readings for its quantity,
 * or when a line going to a lab is missing lab jobs.
 * `needsPrescription` is false for products that do not need a reading.
 */
export function labQuantityIssue(
  item: LabQuantityItem,
  productName: string,
  needsPrescription: boolean,
  flags: LabQuantityFlags,
  options: { requireJobs?: boolean; requirePrescription?: boolean } = {},
): string | null {
  if (!needsPrescription) {
    return null;
  }
  const quantity = Math.min(9999, Math.max(1, Math.trunc(item.quantity) || 1));
  const repeat = item.repeatPrescriptionAndLab === true && quantity > 1;
  const required = billPrescriptionSlotCount(quantity, repeat);
  const readings = fitPrescriptionSlots(itemPrescriptionReadings(item), required);
  const requirePrescription = options.requirePrescription !== false;
  const sent = itemSentToLab(item, flags, needsPrescription);
  for (let slot = 0; slot < required; slot += 1) {
    const reading = readings[slot];
    if (!reading) {
      if (!requirePrescription) {
        continue;
      }
      if (quantity > 1 && !repeat) {
        return `Add a prescription for each quantity of ${productName}.`;
      }
      return `Add a prescription for ${productName}.`;
    }
    if (sent && options.requireJobs === true && (reading.labServiceIds?.length ?? 0) === 0) {
      return quantity > 1 && !repeat
        ? `Choose lab jobs for each prescription of ${productName}.`
        : 'Choose at least one lab service for each prescription.';
    }
  }
  return null;
}
