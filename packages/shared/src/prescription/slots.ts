/** Resizes the slot list to the line quantity and drops readings past that quantity. */
export function fitPrescriptionSlots<T>(
  slots: readonly (T | null | undefined)[],
  quantity: number,
): (T | null)[] {
  const count = Math.min(10_000, Math.max(1, Math.trunc(quantity) || 1));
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
  const count = Math.min(10_000, Math.max(1, Math.trunc(quantity) || 1));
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
