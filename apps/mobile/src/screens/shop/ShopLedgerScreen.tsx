import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { format } from 'date-fns';
import {
  acceptPaymentAmountDraft,
  centsToMoney,
  DEFAULT_REMINDER_NOTE,
  moneyToCents,
  readPaymentReminder,
  RecordPaymentSchema,
  titledReceiptPrescriptionText,
  type AgingRow,
  type CustomerCreditBills,
  type LedgerSummary,
  type PosReceipt,
} from '@optiworld/shared';

import { RecordCard, SearchBar } from '../../components/shared';
import { loadMobileCreditBills, recordMobilePayment } from '../../services/customers';
import { downloadAgingFile } from '../../services/download-file';
import { loadShopLedger, sendShopPaymentReminders } from '../../services/feature-api';
import { loadMobileReceipt } from '../../services/pos-billing';
import { colors } from '../../theme/colors';
import { nextFieldProps } from '../../utils/next-field';
import { ScreenScaffold, StatTile } from '../shared/ScreenScaffold';

type LedgerFocus = 'ALL' | 'DUES' | 'OVER_30' | 'OVER_60';

type ShopLedgerScreenProps = {
  onBack: () => void;
  onOpenCustomer?: (customerId: string) => void;
  onOpenInvoice?: (invoiceId: string) => void;
};

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatPendingDays(days: number): string {
  return days === 1 ? '1 Day' : `${days} Days`;
}

function ledgerStatusLabel(status: AgingRow['status']): string {
  if (status === 'OVERDUE') {
    return 'Overdue';
  }
  if (status === 'DAYS_31_60') {
    return '31–60 days';
  }
  return 'Current';
}

function shortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return format(date, 'd MMM yyyy');
}

function reminderHistory(row: AgingRow): string {
  const sent = row.remindersSentAt.map((iso) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? iso : format(date, 'd MMM yyyy, HH:mm');
  });
  if (sent.length === 0) {
    return `No reminder has been sent to ${row.customerName} yet.`;
  }
  if (sent.length === 1) {
    return `Last reminder sent to ${row.customerName} on ${sent[0]}.`;
  }
  return `Reminders sent to ${row.customerName} on ${sent.join(' · ')}.`;
}

export function ShopLedgerScreen({
  onBack,
  onOpenCustomer,
  onOpenInvoice,
}: ShopLedgerScreenProps): React.ReactElement {
  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [focus, setFocus] = useState<LedgerFocus>('ALL');
  const [query, setQuery] = useState('');
  const [exporting, setExporting] = useState(false);
  const [openBillsId, setOpenBillsId] = useState<string | null>(null);
  const [updateId, setUpdateId] = useState<string | null>(null);
  const [bills, setBills] = useState<CustomerCreditBills | null>(null);
  const [billError, setBillError] = useState<string | null>(null);
  const [dialogIds, setDialogIds] = useState<string[] | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const refresh = useCallback(async (showBusy: boolean): Promise<void> => {
    if (showBusy) {
      setLoading(true);
    }
    setError(null);
    try {
      setSummary(await loadShopLedger());
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The ledger could not be loaded');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh(true);
  }, [refresh]);

  const rows = summary?.rows ?? [];
  const focusedRows = rows.filter((row) => {
    if (focus === 'OVER_60') {
      return row.status === 'OVERDUE';
    }
    if (focus === 'OVER_30') {
      return row.status !== 'CURRENT';
    }
    return true;
  });
  const needle = query.trim().toLowerCase();
  const visibleRows = needle
    ? focusedRows.filter((row) => row.customerName.toLowerCase().includes(needle))
    : focusedRows;
  const clearBooks = summary?.totalOutstanding === '0.00';

  async function showBills(customerId: string): Promise<void> {
    if (openBillsId === customerId) {
      setOpenBillsId(null);
      setBills(null);
      setBillError(null);
      return;
    }
    setOpenBillsId(customerId);
    setUpdateId(null);
    setBills(null);
    setBillError(null);
    try {
      setBills(await loadMobileCreditBills(customerId));
    } catch (caught: unknown) {
      setBillError(caught instanceof Error ? caught.message : 'The bills could not be loaded');
    }
  }

  return (
    <ScreenScaffold title="Ledger" onBack={onBack}>
      <Text style={styles.note}>Customer balances and payments for this shop.</Text>
      <View style={styles.wrap}>
        <Pressable
          accessibilityRole="button"
          disabled={exporting}
          onPress={() => {
            setExporting(true);
            setError(null);
            void downloadAgingFile('xlsx')
              .catch((caught: unknown) =>
                setError(
                  caught instanceof Error ? caught.message : 'The export could not be downloaded',
                ),
              )
              .finally(() => setExporting(false));
          }}
          style={styles.secondary}
        >
          <Text style={styles.secondaryText}>{exporting ? 'Saving…' : 'Export Excel'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={exporting}
          onPress={() => {
            setExporting(true);
            setError(null);
            void downloadAgingFile('pdf')
              .catch((caught: unknown) =>
                setError(
                  caught instanceof Error ? caught.message : 'The PDF could not be downloaded',
                ),
              )
              .finally(() => setExporting(false));
          }}
          style={styles.secondary}
        >
          <Text style={styles.secondaryText}>{exporting ? 'Saving…' : 'Export PDF'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setSendError(null);
            setDialogIds(rows.map((row) => row.customerId));
          }}
          style={styles.primary}
        >
          <Text style={styles.primaryText}>Send all reminders</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {loading ? <Text style={styles.note}>Loading the ledger…</Text> : null}
      {summary ? (
        <>
          <View style={styles.wrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: focus === 'ALL' }}
              onPress={() => setFocus('ALL')}
              style={[styles.cardPress, focus === 'ALL' ? styles.cardOn : null]}
            >
              <StatTile label="Total outstanding" value={rupee(summary.totalOutstanding)} />
              <Text style={styles.hint}>
                {clearBooks
                  ? 'Nothing owed'
                  : `Credit bills ${rupee(summary.creditBilled)} · Received ${rupee(summary.creditReceived)}`}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: focus === 'DUES' }}
              onPress={() => setFocus('DUES')}
              style={[styles.cardPress, focus === 'DUES' ? styles.cardOn : null]}
            >
              <StatTile label="Customers with dues" value={String(summary.customersWithDues)} />
              <Text style={styles.hint}>Tap to show every balance</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: focus === 'OVER_30' }}
              onPress={() => setFocus((current) => (current === 'OVER_30' ? 'ALL' : 'OVER_30'))}
              style={[styles.cardPress, focus === 'OVER_30' ? styles.cardOn : null]}
            >
              <StatTile label="Overdue 30+" value={String(summary.overdue30Plus)} />
              <Text style={styles.hint}>Past the first month</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: focus === 'OVER_60' }}
              onPress={() => setFocus((current) => (current === 'OVER_60' ? 'ALL' : 'OVER_60'))}
              style={[styles.cardPress, focus === 'OVER_60' ? styles.cardOn : null]}
            >
              <StatTile label="Overdue 60+" value={String(summary.overdue60Plus)} />
              <Text style={styles.hint}>Needs a reminder</Text>
            </Pressable>
          </View>
          <SearchBar value={query} onChange={setQuery} placeholder="Search customers" />
          {rows.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No outstanding dues</Text>
              <Text style={styles.note}>Credit invoices with a balance will appear here.</Text>
            </View>
          ) : visibleRows.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No customers in this group</Text>
              <Text style={styles.note}>Choose another summary card to see those balances.</Text>
            </View>
          ) : (
            visibleRows.map((row) => (
              <RecordCard
                key={row.customerId}
                title={row.customerName}
                badge={ledgerStatusLabel(row.status)}
                tone={
                  row.status === 'OVERDUE' ? 'red' : row.status === 'DAYS_31_60' ? 'amber' : 'teal'
                }
                lines={[
                  `Pending Days ${formatPendingDays(row.pendingDays)}`,
                  `Total ${rupee(row.total)}`,
                  `Due ${row.dueOn}`,
                ]}
              >
                {onOpenCustomer ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onOpenCustomer(row.customerId)}
                    style={styles.action}
                  >
                    <Text style={styles.actionText}>Open customer</Text>
                  </Pressable>
                ) : null}
                {openBillsId === row.customerId ? (
                  <BillSummary bills={bills} error={billError} onOpenInvoice={onOpenInvoice} />
                ) : null}
                {updateId === row.customerId ? (
                  <CreditUpdate
                    customerId={row.customerId}
                    customerName={row.customerName}
                    onSaved={() => {
                      void refresh(false);
                    }}
                  />
                ) : null}
                <View style={styles.actionRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void showBills(row.customerId);
                    }}
                    style={styles.action}
                  >
                    <Text style={styles.actionText}>View</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setOpenBillsId(null);
                      setBills(null);
                      setBillError(null);
                      setUpdateId((current) =>
                        current === row.customerId ? null : row.customerId,
                      );
                    }}
                    style={[styles.action, styles.actionUpdate]}
                  >
                    <Text style={styles.actionUpdateText}>Update</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setSendError(null);
                      setDialogIds([row.customerId]);
                    }}
                    style={[styles.action, styles.actionRemind]}
                  >
                    <Text style={styles.actionText}>Remind</Text>
                  </Pressable>
                </View>
              </RecordCard>
            ))
          )}
        </>
      ) : null}
      {dialogIds && summary ? (
        <ReminderSheet
          rows={rows}
          initialIds={dialogIds}
          sending={sending}
          error={sendError}
          onClose={() => setDialogIds(null)}
          onSend={async (customerIds, note) => {
            setSending(true);
            setSendError(null);
            try {
              const result = await sendShopPaymentReminders(customerIds, note);
              const sent = result.results.filter((item) => item.sent);
              if (sent.length === 0) {
                setSendError(result.results[0]?.message ?? 'No reminders were sent.');
                return result;
              }
              setNotice(
                sent.length === 1
                  ? 'Reminder sent on WhatsApp.'
                  : `${sent.length} reminders sent on WhatsApp.`,
              );
              await refresh(false);
              return result;
            } catch (caught: unknown) {
              setSendError(
                caught instanceof Error ? caught.message : 'The reminders could not be sent',
              );
              return undefined;
            } finally {
              setSending(false);
            }
          }}
        />
      ) : null}
    </ScreenScaffold>
  );
}

function BillSummary({
  bills,
  error,
  onOpenInvoice,
}: {
  bills: CustomerCreditBills | null;
  error: string | null;
  onOpenInvoice?: (invoiceId: string) => void;
}): React.ReactElement {
  const [openId, setOpenId] = useState<string | null>(null);
  if (error) {
    return <Text style={styles.error}>{error}</Text>;
  }
  if (!bills) {
    return <Text style={styles.note}>Loading the bill summary…</Text>;
  }
  if (bills.bills.length === 0) {
    return <Text style={styles.note}>This customer has no open credit bills.</Text>;
  }
  const billed = bills.bills.reduce((sum, bill) => sum + Math.round(Number(bill.total) * 100), 0);
  const received = bills.bills.reduce(
    (sum, bill) => sum + Math.round(Number(bill.amountPaid) * 100),
    0,
  );
  return (
    <View style={styles.billList}>
      <Text style={styles.note}>
        Credit bills {rupee((billed / 100).toFixed(2))} · Received{' '}
        {rupee((received / 100).toFixed(2))} · Remaining {rupee(bills.outstanding)}
      </Text>
      {bills.bills.map((bill) => {
        const open = openId === bill.id;
        return (
          <View key={bill.id} style={styles.billCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() => setOpenId(open ? null : bill.id)}
              style={styles.billToggle}
            >
              <Text style={styles.billTitle}>{bill.label}</Text>
              <Text style={styles.note}>{shortDate(bill.issuedAt)}</Text>
              <Text style={styles.note}>Total {rupee(bill.total)}</Text>
              <Text style={styles.received}>Received {rupee(bill.amountPaid)}</Text>
              <Text style={styles.billTitle}>Remaining {rupee(bill.outstanding)}</Text>
            </Pressable>
            {open ? <InvoiceDrop invoiceId={bill.id} onOpenInvoice={onOpenInvoice} /> : null}
          </View>
        );
      })}
    </View>
  );
}

function InvoiceDrop({
  invoiceId,
  onOpenInvoice,
}: {
  invoiceId: string;
  onOpenInvoice?: (invoiceId: string) => void;
}): React.ReactElement {
  const [receipt, setReceipt] = useState<PosReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadMobileReceipt(invoiceId)
      .then((next) => {
        if (active) {
          setReceipt(next);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'This invoice could not be loaded');
        }
      });
    return () => {
      active = false;
    };
  }, [invoiceId]);

  if (error) {
    return <Text style={styles.error}>{error}</Text>;
  }
  if (!receipt) {
    return <Text style={styles.note}>Loading this bill…</Text>;
  }
  return (
    <View style={styles.drop}>
      {receipt.items.map((item, index) => (
        <View key={item.id} style={styles.line}>
          <Text style={styles.note}>
            {index + 1}. {item.productName} {item.priceCode}
          </Text>
          {titledReceiptPrescriptionText(item) ? (
            <Text style={styles.hint}>{titledReceiptPrescriptionText(item)}</Text>
          ) : null}
          <Text style={styles.note}>
            Qty {item.quantity} · Rate {rupee(item.unitPrice)} · {rupee(item.lineTotal)}
          </Text>
        </View>
      ))}
      <Text style={styles.note}>Subtotal {rupee(receipt.subtotal)}</Text>
      <Text style={styles.note}>Discount {rupee(receipt.discount)}</Text>
      {receipt.deliveryAddress ? (
        <Text style={styles.note}>Delivery {rupee(receipt.deliveryCharge)}</Text>
      ) : null}
      <Text style={styles.billTitle}>Total {rupee(receipt.total)}</Text>
      <Text style={styles.received}>Received {rupee(receipt.amountPaid)}</Text>
      <Text style={styles.billTitle}>Remaining {rupee(receipt.outstanding)}</Text>
      {receipt.activity?.map((entry) => (
        <Text key={`${entry.at}-${entry.kind}`} style={styles.hint}>
          {shortDate(entry.at)} · {entry.kind}
          {entry.userName ? ` · ${entry.userName}` : ''}
        </Text>
      ))}
      {onOpenInvoice ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onOpenInvoice(invoiceId)}
          style={styles.action}
        >
          <Text style={styles.actionText}>Open bill</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function CreditUpdate({
  customerId,
  customerName,
  onSaved,
}: {
  customerId: string;
  customerName: string;
  onSaved: () => void;
}): React.ReactElement {
  const [bills, setBills] = useState<CustomerCreditBills | null>(null);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void loadMobileCreditBills(customerId)
      .then((next) => {
        if (active) {
          setBills(next);
          setError(null);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'The open bills could not be loaded');
        }
      });
    return () => {
      active = false;
    };
  }, [customerId]);

  async function save(): Promise<void> {
    if (!bills) {
      return;
    }
    const entered = amount.trim();
    const received = /^\d{1,10}(\.\d{1,2})?$/.test(entered) ? moneyToCents(entered) : null;
    const due = moneyToCents(bills.outstanding);
    if (received === null || received <= 0 || received > due) {
      setError('Enter an amount up to the balance.');
      setNotice(null);
      return;
    }
    const parsed = RecordPaymentSchema.safeParse({
      amount: centsToMoney(received),
      recordedAt: new Date().toISOString(),
      method: 'CASH',
      notes: 'Amount received',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter an amount up to the balance.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await recordMobilePayment(customerId, parsed.data);
      setBills(await loadMobileCreditBills(customerId));
      setAmount('');
      setNotice('Amount received was saved.');
      onSaved();
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The payment could not be saved');
    } finally {
      setBusy(false);
    }
  }

  if (!bills && !error) {
    return <Text style={styles.note}>Loading credit…</Text>;
  }

  const pending = bills ? moneyToCents(bills.outstanding) > 0 : false;

  return (
    <View style={styles.updateBox}>
      <Text style={styles.billTitle}>Update credit for {customerName}</Text>
      <Text style={styles.hint}>
        Amount received is applied to the oldest open bill first and kept on that sale.
      </Text>
      {bills ? <Text style={styles.due}>Balance −{rupee(bills.outstanding)}</Text> : null}
      {bills && pending ? (
        <>
          <Text style={styles.note}>Amount received</Text>
          <TextInput
            accessibilityLabel={`Amount received for ${customerName}`}
            keyboardType="decimal-pad"
            onChangeText={(value) =>
              setAmount((current) => acceptPaymentAmountDraft(value, bills.outstanding, current))
            }
            style={styles.input}
            value={amount}
            {...nextFieldProps()}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              void save();
            }}
            style={[styles.actionUpdate, styles.record]}
          >
            <Text style={styles.actionUpdateText}>{busy ? 'Saving…' : 'Record payment'}</Text>
          </Pressable>
        </>
      ) : null}
      {bills && !pending ? (
        <Text style={styles.received}>This customer has no pending balance.</Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.received}>{notice}</Text> : null}
      {bills?.bills.map((bill) => (
        <View key={bill.id} style={styles.billCard}>
          <Text style={styles.billTitle}>
            {bill.label} · {shortDate(bill.issuedAt)}
          </Text>
          <Text style={styles.note}>Total {rupee(bill.total)}</Text>
          <Text style={styles.received}>Amount paid {rupee(bill.amountPaid)}</Text>
          <Text style={styles.due}>Balance −{rupee(bill.outstanding)}</Text>
          {bill.payments.length > 0 ? (
            bill.payments.map((payment, index) => (
              <Text key={`${payment.recordedAt}-${index}`} style={styles.hint}>
                {shortDate(payment.recordedAt)} · {rupee(payment.amount)}
                {payment.notes ? ` · ${payment.notes}` : ''}
              </Text>
            ))
          ) : (
            <Text style={styles.hint}>No payment has been recorded on this bill yet.</Text>
          )}
        </View>
      ))}
    </View>
  );
}

function ReminderSheet({
  rows,
  initialIds,
  sending,
  error,
  onClose,
  onSend,
}: {
  rows: AgingRow[];
  initialIds: string[];
  sending: boolean;
  error: string | null;
  onClose: () => void;
  onSend: (
    customerIds: string[],
    note: string,
  ) => Promise<{ results: Array<{ sent: boolean; customerName: string }> } | void>;
}): React.ReactElement {
  const single = initialIds.length === 1;
  const [selected, setSelected] = useState<string[]>(initialIds);
  const [listOpen, setListOpen] = useState(false);
  const [note, setNote] = useState(DEFAULT_REMINDER_NOTE);
  const [prompt, setPrompt] = useState<string | null>(null);
  const preview =
    rows.find((row) => row.customerId === selected[0]) ??
    rows.find((row) => selected.includes(row.customerId));

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetFill}
      >
        <Pressable accessibilityLabel="Close reminder" onPress={onClose} style={styles.backdrop} />
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>
              {single ? 'Payment reminder' : 'Send payment reminders'}
            </Text>
            <Pressable
              accessibilityLabel="Close"
              accessibilityRole="button"
              onPress={onClose}
              style={styles.close}
            >
              <Text style={styles.closeMark}>×</Text>
            </Pressable>
          </View>
          {prompt ? (
            <View style={styles.sentBox}>
              <Text style={styles.emptyTitle}>Reminder sent</Text>
              <Text style={styles.note}>{prompt}</Text>
              <Pressable accessibilityRole="button" onPress={onClose} style={styles.primary}>
                <Text style={styles.primaryText}>Done</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.sheetBody}>
              {single && preview ? (
                <View style={styles.previewHead}>
                  <Text style={styles.billTitle}>{preview.customerName}</Text>
                  <Text style={styles.note}>{rupee(preview.total)}</Text>
                </View>
              ) : (
                <View style={styles.billCard}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: listOpen }}
                    onPress={() => setListOpen((open) => !open)}
                    style={styles.billToggle}
                  >
                    <Text style={styles.note}>
                      {selected.length} of {rows.length} customers
                    </Text>
                  </Pressable>
                  {listOpen
                    ? rows.map((row) => {
                        const checked = selected.includes(row.customerId);
                        return (
                          <Pressable
                            key={row.customerId}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked }}
                            onPress={() =>
                              setSelected((current) =>
                                current.includes(row.customerId)
                                  ? current.filter((id) => id !== row.customerId)
                                  : [...current, row.customerId],
                              )
                            }
                            style={styles.checkRow}
                          >
                            <Text style={styles.billTitle}>{checked ? '☑' : '☐'}</Text>
                            <Text style={styles.checkName}>{row.customerName}</Text>
                            <Text style={styles.note}>{rupee(row.total)}</Text>
                          </Pressable>
                        );
                      })
                    : null}
                </View>
              )}
              {preview ? (
                <ReminderPreview message={preview.preview} note={note} onNoteChange={setNote} />
              ) : (
                <Text style={styles.note}>Select a customer to preview the WhatsApp message.</Text>
              )}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Pressable
                accessibilityRole="button"
                disabled={sending || selected.length === 0}
                onPress={() => {
                  const closing = note.trim() || DEFAULT_REMINDER_NOTE;
                  void onSend(selected, closing).then((result) => {
                    if (!result) {
                      return;
                    }
                    const sent = result.results.filter((item) => item.sent);
                    if (sent.length === 0) {
                      return;
                    }
                    const failed = result.results.length - sent.length;
                    const names = sent.map((item) => item.customerName).join(', ');
                    const lead =
                      sent.length === 1
                        ? `Sent on WhatsApp to ${names}.`
                        : `Sent on WhatsApp to ${sent.length} customers.`;
                    setPrompt(failed > 0 ? `${lead} ${failed} could not be sent.` : lead);
                  });
                }}
                style={styles.primary}
              >
                <Text style={styles.primaryText}>
                  {sending
                    ? 'Sending…'
                    : selected.length > 1
                      ? `Send ${selected.length} via WhatsApp`
                      : 'Send via WhatsApp'}
                </Text>
              </Pressable>
              {preview ? <Text style={styles.hint}>{reminderHistory(preview)}</Text> : null}
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ReminderPreview({
  message,
  note,
  onNoteChange,
}: {
  message: string;
  note: string;
  onNoteChange: (value: string) => void;
}): React.ReactElement {
  const slip = readPaymentReminder(message);
  if (!slip) {
    return <Text style={styles.note}>{message}</Text>;
  }
  return (
    <View style={styles.slip}>
      <Text style={styles.billTitle}>{slip.businessName}</Text>
      <Text style={styles.hint}>Payment reminder</Text>
      <Text style={styles.note}>Hello {slip.customerName}</Text>
      <Text style={styles.due}>Outstanding {rupee(slip.outstanding)}</Text>
      <Text style={styles.note}>Due {slip.dueOn}</Text>
      {slip.bills.map((bill, index) => (
        <View key={`${bill.invoiceNumber}-${index}`} style={styles.billCard}>
          <Text style={styles.billTitle}>
            Invoice {bill.invoiceNumber}
            {bill.issuedAt ? ` · ${bill.issuedAt}` : ''}
          </Text>
          <Text style={styles.note}>Total {rupee(bill.total)}</Text>
          <Text style={styles.received}>Received {rupee(bill.paid)}</Text>
          <Text style={styles.billTitle}>Remaining {rupee(bill.remaining)}</Text>
        </View>
      ))}
      {slip.extraBills > 0 ? (
        <Text style={styles.hint}>
          {slip.extraBills} more open {slip.extraBills === 1 ? 'bill remains' : 'bills remain'}.
        </Text>
      ) : null}
      <Text style={styles.note}>Message</Text>
      <TextInput
        accessibilityLabel="Reminder message"
        maxLength={500}
        multiline
        onChangeText={onNoteChange}
        style={[styles.input, styles.noteInput]}
        value={note}
        {...nextFieldProps()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { color: colors.ink2, fontSize: 14 },
  hint: { color: colors.ink3, fontSize: 12 },
  error: { color: colors.red, fontSize: 14 },
  notice: { color: colors.teal, fontSize: 14, fontWeight: '600' },
  received: { color: colors.teal, fontSize: 14 },
  due: { color: colors.red, fontSize: 14, fontWeight: '600' },
  primary: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  secondary: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  secondaryText: { color: colors.ink2, fontSize: 15, fontWeight: '600' },
  cardPress: {
    flexBasis: '46%',
    flexGrow: 1,
    gap: 4,
    minHeight: 44,
    minWidth: 140,
  },
  cardOn: {
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 2,
  },
  empty: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    padding: 16,
  },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  action: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 88,
    paddingHorizontal: 12,
  },
  actionText: { color: colors.blue, fontWeight: '700' },
  actionRemind: {
    borderColor: colors.blue,
    borderWidth: 2,
  },
  actionUpdate: {
    alignItems: 'center',
    backgroundColor: colors.amber,
    borderColor: colors.amber,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 88,
    paddingHorizontal: 12,
  },
  actionUpdateText: { color: colors.white, fontWeight: '700' },
  record: { alignSelf: 'flex-start', marginTop: 4 },
  billList: { gap: 8, marginTop: 8 },
  billCard: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
    padding: 10,
  },
  billToggle: { gap: 2, minHeight: 44, justifyContent: 'center' },
  billTitle: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  drop: { gap: 4, paddingTop: 8 },
  line: { gap: 2, paddingVertical: 4 },
  updateBox: {
    backgroundColor: colors.amberSoft,
    borderRadius: 8,
    gap: 8,
    marginTop: 8,
    padding: 10,
  },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  noteInput: { minHeight: 72, textAlignVertical: 'top' },
  sheetFill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(26, 30, 46, 0.4)' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '92%',
    paddingBottom: 16,
  },
  sheetHead: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  sheetTitle: { color: colors.white, flex: 1, fontSize: 18, fontWeight: '600' },
  close: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 8,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  closeMark: { color: colors.navy, fontSize: 24, fontWeight: '600' },
  sheetBody: { gap: 10, padding: 12 },
  previewHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  checkRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    minHeight: 44,
  },
  checkName: { color: colors.ink, flex: 1, fontSize: 14 },
  slip: { gap: 8 },
  sentBox: { gap: 10, padding: 16 },
});
