import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AddWholesalerBookChargeSchema,
  CreateWholesalerBookAccountSchema,
  ReceiveRetailerCreditSchema,
  type WholesalerLedger,
  type WholesalerLedgerRow,
} from '@optiworld/shared';

import { RecordCard } from '../../components/shared';
import {
  addWholesalerBookCharge,
  createWholesalerBookAccount,
  loadWholesalerLedger,
  receiveRetailerCredit,
} from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { issuesFromZod } from '../../utils/field-issues';
import { nextFieldProps } from '../../utils/next-field';
import { ScreenScaffold, StatTile } from '../shared/ScreenScaffold';

type LedgerFocus = 'ALL' | 'DUES' | 'OVER_30' | 'OVER_60';

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function statusLabel(status: WholesalerLedgerRow['status']): string {
  if (status === 'OVERDUE') {
    return 'Overdue';
  }
  if (status === 'DAYS_31_60') {
    return '31–60 days';
  }
  return 'Current';
}

export function WholesalerBookLedger({ onBack }: { onBack: () => void }): React.ReactElement {
  const [ledger, setLedger] = useState<WholesalerLedger | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<LedgerFocus>('ALL');
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState<WholesalerLedgerRow | null>(null);
  const [charging, setCharging] = useState<WholesalerLedgerRow | null>(null);

  const refresh = useCallback((): void => {
    void loadWholesalerLedger()
      .then((next) => {
        setLedger(next);
        setError(null);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'The ledger could not be loaded'),
      );
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const rows =
    ledger?.rows.filter((row) => {
      if (focus === 'OVER_60') {
        return row.status === 'OVERDUE';
      }
      if (focus === 'OVER_30') {
        return row.status !== 'CURRENT';
      }
      if (focus === 'DUES') {
        return Number(row.creditOutstanding) > 0;
      }
      return true;
    }) ?? [];

  return (
    <ScreenScaffold title="Ledger" onBack={onBack}>
      <Text style={styles.note}>
        Balances each retailer still owes, and how often they clear them. Shops that are not on
        OptiWorld can be kept in this book.
      </Text>
      <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={styles.primary}>
        <Text style={styles.primaryText}>Add retailer</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {ledger ? (
        <>
          <View style={styles.wrap}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setFocus('ALL')}
              style={[styles.cardPress, focus === 'ALL' ? styles.cardOn : null]}
            >
              <StatTile label="Credit outstanding" value={rupee(ledger.creditOutstanding)} />
              <Text style={styles.hint}>Cash received {rupee(ledger.cashReceived)}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setFocus('DUES')}
              style={[styles.cardPress, focus === 'DUES' ? styles.cardOn : null]}
            >
              <StatTile label="Retailers with dues" value={String(ledger.retailersWithDues)} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setFocus((current) => (current === 'OVER_30' ? 'ALL' : 'OVER_30'))}
              style={[styles.cardPress, focus === 'OVER_30' ? styles.cardOn : null]}
            >
              <StatTile label="Overdue 30+" value={String(ledger.overdue30Plus)} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setFocus((current) => (current === 'OVER_60' ? 'ALL' : 'OVER_60'))}
              style={[styles.cardPress, focus === 'OVER_60' ? styles.cardOn : null]}
            >
              <StatTile label="Overdue 60+" value={String(ledger.overdue60Plus)} />
            </Pressable>
          </View>
          {rows.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No retailers in this view</Text>
              <Text style={styles.note}>
                Connected shops appear here. Add a retailer who is not on OptiWorld to keep their
                balance.
              </Text>
            </View>
          ) : (
            rows.map((row) => (
              <RecordCard
                key={row.id}
                title={row.retailerName}
                badge={statusLabel(row.status)}
                tone={
                  row.status === 'OVERDUE' ? 'red' : row.status === 'DAYS_31_60' ? 'amber' : 'teal'
                }
                lines={[
                  row.source === 'MANUAL' ? 'In this book only' : 'On OptiWorld',
                  [row.city, row.phone].filter(Boolean).join(' · '),
                  `Pays every ${row.paymentDays} days`,
                  `Due ${rupee(row.creditOutstanding)}`,
                ].filter((line) => line.length > 0)}
              >
                <View style={styles.actionRow}>
                  {row.source === 'MANUAL' && row.accountId ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setCharging(row)}
                      style={styles.action}
                    >
                      <Text style={styles.actionText}>Add due</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    disabled={Number(row.creditOutstanding) <= 0}
                    onPress={() => setPaying(row)}
                    style={[
                      styles.primary,
                      Number(row.creditOutstanding) <= 0 ? styles.disabled : null,
                    ]}
                  >
                    <Text style={styles.primaryText}>Receive</Text>
                  </Pressable>
                </View>
              </RecordCard>
            ))
          )}
        </>
      ) : error ? null : (
        <Text style={styles.note}>Loading the ledger…</Text>
      )}
      {adding ? (
        <AddRetailerSheet
          onClose={() => setAdding(false)}
          onSaved={(next) => {
            setLedger(next);
            setAdding(false);
          }}
        />
      ) : null}
      {paying ? (
        <ReceiveSheet
          row={paying}
          onClose={() => setPaying(null)}
          onSaved={(next) => {
            setLedger(next);
            setPaying(null);
          }}
        />
      ) : null}
      {charging && charging.accountId ? (
        <ChargeSheet
          accountId={charging.accountId}
          retailerName={charging.retailerName}
          onClose={() => setCharging(null)}
          onSaved={(next) => {
            setLedger(next);
            setCharging(null);
          }}
        />
      ) : null}
    </ScreenScaffold>
  );
}

function AddRetailerSheet({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (ledger: WholesalerLedger) => void;
}): React.ReactElement {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [paymentDays, setPaymentDays] = useState('30');
  const [opening, setOpening] = useState('');
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const cityRef = useRef<TextInput>(null);
  const daysRef = useRef<TextInput>(null);
  const openingRef = useRef<TextInput>(null);

  return (
    <Sheet title="Add a retailer" onClose={onClose}>
      <Text style={styles.note}>
        Use this for a shop that is not on OptiWorld. Their balance stays in your ledger.
      </Text>
      <TextInput
        ref={nameRef}
        maxLength={160}
        onChangeText={setName}
        placeholder="Retailer name"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={name}
        {...nextFieldProps(phoneRef)}
      />
      {issues.name ? <Text style={styles.error}>{issues.name}</Text> : null}
      <TextInput
        ref={phoneRef}
        onChangeText={setPhone}
        placeholder="Phone"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={phone}
        {...nextFieldProps(cityRef)}
      />
      <TextInput
        ref={cityRef}
        onChangeText={setCity}
        placeholder="City"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={city}
        {...nextFieldProps(daysRef)}
      />
      <TextInput
        ref={daysRef}
        keyboardType="number-pad"
        onChangeText={setPaymentDays}
        placeholder="Pays every (days)"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={paymentDays}
        {...nextFieldProps(openingRef)}
      />
      {issues.paymentDays ? <Text style={styles.error}>{issues.paymentDays}</Text> : null}
      <TextInput
        ref={openingRef}
        keyboardType="decimal-pad"
        onChangeText={setOpening}
        placeholder="Opening balance"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={opening}
        {...nextFieldProps()}
      />
      {issues.openingBalance ? <Text style={styles.error}>{issues.openingBalance}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => {
          const parsed = CreateWholesalerBookAccountSchema.safeParse({
            name: name.trim(),
            phone,
            city,
            paymentDays,
            openingBalance: opening.trim() || '0.00',
          });
          if (!parsed.success) {
            setIssues(issuesFromZod(parsed.error));
            return;
          }
          setIssues({});
          setBusy(true);
          void createWholesalerBookAccount(parsed.data)
            .then(onSaved)
            .catch((caught: unknown) => {
              setError(
                caught instanceof Error ? caught.message : 'The retailer could not be added',
              );
              setBusy(false);
            });
        }}
        style={styles.primary}
      >
        <Text style={styles.primaryText}>{busy ? 'Saving…' : 'Add retailer'}</Text>
      </Pressable>
    </Sheet>
  );
}

function ReceiveSheet({
  row,
  onClose,
  onSaved,
}: {
  row: WholesalerLedgerRow;
  onClose: () => void;
  onSaved: (ledger: WholesalerLedger) => void;
}): React.ReactElement {
  const [amount, setAmount] = useState(row.creditOutstanding);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const amountRef = useRef<TextInput>(null);
  const notesRef = useRef<TextInput>(null);

  return (
    <Sheet title={`Receive from ${row.retailerName}`} onClose={onClose}>
      <Text style={styles.note}>
        Outstanding {rupee(row.creditOutstanding)}. This reduces the credit. They pay every{' '}
        {row.paymentDays} days.
      </Text>
      <TextInput
        ref={amountRef}
        accessibilityLabel="Amount received"
        keyboardType="decimal-pad"
        onChangeText={setAmount}
        style={styles.input}
        value={amount}
        {...nextFieldProps(notesRef)}
      />
      <TextInput
        ref={notesRef}
        onChangeText={setNotes}
        placeholder="Notes"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={notes}
        {...nextFieldProps()}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => {
          const parsed = ReceiveRetailerCreditSchema.safeParse({
            ...(row.source === 'MANUAL' && row.accountId
              ? { accountId: row.accountId }
              : { retailerOrgId: row.retailerOrgId ?? undefined }),
            amount,
            ...(notes.trim() ? { notes: notes.trim() } : {}),
          });
          if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? 'Enter an amount.');
            return;
          }
          setBusy(true);
          void receiveRetailerCredit(parsed.data)
            .then(onSaved)
            .catch((caught: unknown) => {
              setError(
                caught instanceof Error ? caught.message : 'The payment could not be recorded',
              );
              setBusy(false);
            });
        }}
        style={styles.primary}
      >
        <Text style={styles.primaryText}>{busy ? 'Saving…' : 'Record payment'}</Text>
      </Pressable>
    </Sheet>
  );
}

function ChargeSheet({
  accountId,
  retailerName,
  onClose,
  onSaved,
}: {
  accountId: string;
  retailerName: string;
  onClose: () => void;
  onSaved: (ledger: WholesalerLedger) => void;
}): React.ReactElement {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const amountRef = useRef<TextInput>(null);
  const noteRef = useRef<TextInput>(null);

  return (
    <Sheet title={`Add due for ${retailerName}`} onClose={onClose}>
      <Text style={styles.note}>
        This is credit they still have to pay. It is not a sale on OptiWorld.
      </Text>
      <TextInput
        ref={amountRef}
        accessibilityLabel="Amount due"
        keyboardType="decimal-pad"
        onChangeText={setAmount}
        style={styles.input}
        value={amount}
        {...nextFieldProps(noteRef)}
      />
      <TextInput
        ref={noteRef}
        onChangeText={setNote}
        placeholder="Note"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={note}
        {...nextFieldProps()}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => {
          const parsed = AddWholesalerBookChargeSchema.safeParse({
            amount,
            ...(note.trim() ? { note: note.trim() } : {}),
          });
          if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? 'Enter an amount.');
            return;
          }
          setBusy(true);
          void addWholesalerBookCharge(accountId, parsed.data)
            .then(onSaved)
            .catch((caught: unknown) => {
              setError(caught instanceof Error ? caught.message : 'The amount could not be added');
              setBusy(false);
            });
        }}
        style={styles.navy}
      >
        <Text style={styles.primaryText}>{busy ? 'Saving…' : 'Add due'}</Text>
      </Pressable>
    </Sheet>
  );
}

function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetFill}
      >
        <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.backdrop} />
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable
              accessibilityLabel="Close"
              accessibilityRole="button"
              onPress={onClose}
              style={styles.close}
            >
              <Text style={styles.closeMark}>×</Text>
            </Pressable>
          </View>
          <View style={styles.sheetBody}>{children}</View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { color: colors.ink2, fontSize: 14 },
  hint: { color: colors.ink3, fontSize: 12 },
  error: { color: colors.red, fontSize: 14 },
  primary: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  navy: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.navy,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  cardPress: { flexBasis: '46%', flexGrow: 1, gap: 4, minHeight: 44, minWidth: 140 },
  cardOn: { borderColor: colors.navy, borderRadius: 12, borderWidth: 2 },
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
    paddingHorizontal: 12,
  },
  actionText: { color: colors.ink, fontWeight: '700' },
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
});
