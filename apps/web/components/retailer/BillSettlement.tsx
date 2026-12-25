import { moneyToCents, type PaymentMethod } from '@optiworld/shared';

import { formatRupee, formatShortDate } from './dashboard-format';

export function BillSettlement({
  paymentType,
  amountPaid,
  outstanding,
  payments,
  shaded = false,
  startIndex = 0,
}: {
  paymentType: PaymentMethod;
  amountPaid: string;
  outstanding: string;
  payments?: readonly { amount: string; recordedAt: string; notes: string | null }[];
  shaded?: boolean;
  startIndex?: number;
}): React.ReactElement | null {
  const pending = moneyToCents(outstanding) > 0;
  if (paymentType !== 'CREDIT' && !pending) {
    return null;
  }
  const paidShade = shaded ? receiptRowShade(startIndex) : '';
  const balanceShade = shaded ? receiptRowShade(startIndex + 1) : '';
  return (
    <div className={shaded ? 'grid' : 'grid gap-2 border-t border-action-soft pt-3'}>
      <div
        className={`flex items-center justify-between gap-3 text-ink2 ${
          shaded ? `px-2 py-1.5 ${paidShade}` : ''
        }`}
      >
        <span>Amount paid</span>
        <span className="font-medium text-action">{formatRupee(amountPaid)}</span>
      </div>
      <div
        className={`flex items-center justify-between gap-3 font-medium text-ink ${
          shaded ? `px-2 py-1.5 ${balanceShade}` : ''
        }`}
      >
        <span>Balance</span>
        <span className={pending ? 'text-danger' : 'text-teal'}>
          {pending ? `−${formatRupee(outstanding)}` : formatRupee('0.00')}
        </span>
      </div>
      {payments && payments.length > 0 ? (
        <ul className={`grid text-xs text-ink2 ${shaded ? '' : 'gap-1'}`}>
          {payments.map((payment, index) => (
            <li
              key={`${payment.recordedAt}-${index}`}
              className={shaded ? `px-2 py-1 ${receiptRowShade(startIndex + 2 + index)}` : ''}
            >
              {formatShortDate(payment.recordedAt)} · {formatRupee(payment.amount)}
              {payment.notes ? ` · ${payment.notes}` : ''}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function receiptRowShade(index: number): string {
  return index % 2 === 0 ? 'bg-canvas print:bg-canvas' : 'bg-white print:bg-white';
}
