'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  acceptPaymentAmountDraft,
  RecordPaymentSchema,
  type RecordPaymentRequest,
} from '@optiworld/shared';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

function nextAmountFromEdit(current: string, start: number, end: number, inserted: string): string {
  return `${current.slice(0, start)}${inserted}${current.slice(end)}`;
}

export function PaymentDialog({
  open,
  outstanding,
  saving,
  error,
  onClose,
  onSave,
}: {
  open: boolean;
  outstanding: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (input: RecordPaymentRequest) => Promise<void>;
}): React.ReactElement | null {
  const form = useForm<RecordPaymentRequest>({
    resolver: zodResolver(RecordPaymentSchema),
    defaultValues: {
      amount: outstanding,
      recordedAt: new Date().toISOString(),
      method: 'CASH',
      notes: '',
    },
  });
  useEffect(() => {
    if (open) {
      form.reset({
        amount: outstanding,
        recordedAt: new Date().toISOString(),
        method: 'CASH',
        notes: '',
      });
    }
  }, [open, outstanding, form]);
  const amount = form.watch('amount');
  if (!open) {
    return null;
  }
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center"
      role="presentation"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-payment-title"
        className="grid w-full max-w-md overflow-hidden rounded-t-xl border-2 border-navy bg-white sm:rounded-xl"
        onSubmit={form.handleSubmit((values) => {
          void onSave(values);
        })}
      >
        <h2
          id="record-payment-title"
          className="bg-navy px-4 py-3 text-lg font-semibold text-white"
        >
          Record payment
        </h2>
        <div className="grid gap-3 p-4">
          <label className="grid gap-1 text-sm text-ink2">
            Amount
            <input
              aria-label="Amount"
              inputMode="decimal"
              className={inputClass}
              value={amount}
              onBeforeInput={(event) => {
                const inserted = event.data ?? '';
                if (inserted.length === 0) {
                  return;
                }
                const input = event.currentTarget;
                const start = input.selectionStart ?? input.value.length;
                const end = input.selectionEnd ?? input.value.length;
                const next = nextAmountFromEdit(input.value, start, end, inserted);
                if (acceptPaymentAmountDraft(next, outstanding, input.value) !== next) {
                  event.preventDefault();
                }
              }}
              onPaste={(event) => {
                event.preventDefault();
                const input = event.currentTarget;
                const start = input.selectionStart ?? input.value.length;
                const end = input.selectionEnd ?? input.value.length;
                const next = nextAmountFromEdit(
                  input.value,
                  start,
                  end,
                  event.clipboardData.getData('text'),
                );
                form.setValue('amount', acceptPaymentAmountDraft(next, outstanding, amount), {
                  shouldDirty: true,
                });
              }}
              onChange={(event) => {
                form.setValue(
                  'amount',
                  acceptPaymentAmountDraft(event.target.value, outstanding, amount),
                  { shouldDirty: true },
                );
              }}
            />
          </label>
          <label className="grid gap-1 text-sm text-ink2">
            Date
            <input
              aria-label="Date"
              type="date"
              className={inputClass}
              defaultValue={new Date().toISOString().slice(0, 10)}
              onChange={(event) => {
                const date = event.target.value;
                form.setValue('recordedAt', date ? new Date(`${date}T12:00:00`).toISOString() : '');
              }}
            />
          </label>
          <label className="grid gap-1 text-sm text-ink2">
            Method
            <select aria-label="Method" className={inputClass} {...form.register('method')}>
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm text-ink2">
            Notes
            <textarea
              aria-label="Payment notes"
              className={inputClass}
              rows={2}
              {...form.register('notes')}
            />
          </label>
          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-lg border border-line text-sm text-ink2"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] flex-1 rounded-lg bg-action text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save payment'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

const inputClass =
  'rounded-lg border border-line px-3 py-2 text-base text-ink outline-none focus:border-action';
