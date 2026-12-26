'use client';

import { useEffect, useState, type ReactElement } from 'react';

export const MAX_LINE_QUANTITY = 9999;
export const MIN_LINE_QUANTITY = 1;
const MAX_QUANTITY_DIGITS = 4;

function ceilingFor(maxQuantity: number): number {
  if (!Number.isInteger(maxQuantity) || maxQuantity < 0) {
    return 0;
  }
  return Math.min(maxQuantity, MAX_LINE_QUANTITY);
}

export function QuantityField({
  quantity,
  label,
  onChange,
  maxQuantity = MAX_LINE_QUANTITY,
  onOverMax,
  inputClassName = 'w-16 min-h-[44px] rounded-lg px-1 text-center text-sm text-ink',
  showMessage = true,
}: {
  quantity: number;
  label: string;
  onChange: (quantity: number) => void;
  maxQuantity?: number;
  onOverMax?: () => void;
  inputClassName?: string;
  showMessage?: boolean;
}): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const [emptyError, setEmptyError] = useState(false);
  const [belowMinError, setBelowMinError] = useState(false);

  useEffect(() => {
    setDraft(null);
    setEmptyError(false);
    setBelowMinError(false);
  }, [quantity]);

  const invalid = (emptyError && draft === '') || belowMinError;
  const borderClass = invalid
    ? 'border-2 border-danger focus:border-danger'
    : 'border border-line focus:border-action';

  function commitParsed(parsed: number): void {
    if (!Number.isInteger(parsed) || parsed < MIN_LINE_QUANTITY) {
      setBelowMinError(true);
      return;
    }
    const ceiling = ceilingFor(maxQuantity);
    if (parsed > ceiling) {
      onOverMax?.();
      if (ceiling >= MIN_LINE_QUANTITY) {
        setDraft(null);
        setBelowMinError(false);
        onChange(ceiling);
      }
      return;
    }
    setDraft(null);
    setBelowMinError(false);
    onChange(parsed);
  }

  return (
    <div className="grid gap-0.5">
      <input
        aria-label={label}
        aria-invalid={invalid}
        inputMode="numeric"
        maxLength={MAX_QUANTITY_DIGITS}
        value={draft !== null ? draft : String(quantity)}
        onFocus={(event) => {
          const input = event.currentTarget;
          requestAnimationFrame(() => input.select());
        }}
        onClick={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '').slice(0, MAX_QUANTITY_DIGITS);
          if (digits === '') {
            setDraft('');
            setEmptyError(false);
            setBelowMinError(false);
            return;
          }
          const parsed = Number(digits);
          if (!Number.isInteger(parsed)) {
            return;
          }
          if (parsed < MIN_LINE_QUANTITY) {
            setDraft(digits);
            setEmptyError(false);
            setBelowMinError(true);
            return;
          }
          setEmptyError(false);
          commitParsed(parsed);
        }}
        onBlur={() => {
          if (draft === '') {
            setEmptyError(true);
            setBelowMinError(false);
            return;
          }
          if (draft !== null) {
            const parsed = Number(draft);
            if (!Number.isInteger(parsed) || parsed < MIN_LINE_QUANTITY) {
              setDraft(null);
              setBelowMinError(false);
              return;
            }
            commitParsed(parsed);
          }
          setDraft(null);
        }}
        className={`${inputClassName} border outline-none ${borderClass}`}
      />
      {showMessage && invalid ? (
        <span role="alert" className="text-[11px] font-medium leading-tight text-danger">
          Enter QTY
        </span>
      ) : null}
    </div>
  );
}
