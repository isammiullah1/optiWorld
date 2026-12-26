import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  acceptPaymentAmountDraft,
  moneyToCents,
  RecordPaymentSchema,
  UpdateCustomerSchema,
  type CustomerGender,
  type CustomerLedger,
  type CustomerProfile,
  type RecordPaymentRequest,
} from '@optiworld/shared';

import { AppHeader, ShopPhoneField } from '../../components/shared';
import { AppIcon, type AppIconName } from '../../components/shared/AppIcon';
import {
  loadMobileCustomer,
  loadMobileLedger,
  recordMobilePayment,
  updateMobileCustomer,
} from '../../services/customers';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';
import { issuesFromZod } from '../../utils/field-issues';
import { nextFieldProps } from '../../utils/next-field';
import { RevealScrollView, RevealSection } from '../../utils/reveal-section';
import { CustomerPrescriptions } from './CustomerPrescriptions';

type CustomerProfileScreenProps = {
  customerId: string;
  isOwner: boolean;
  onBack: () => void;
  onNewInvoice: () => void;
  onOpenInvoice: (invoiceId: string) => void;
};

const TABS = ['Overview', 'Invoices', 'Ledger', 'Activity'] as const;
const INVOICE_TILE_BACKGROUNDS = [glass.tileAmber, glass.tileWork, glass.tileNavy] as const;
const GENDERS: ReadonlyArray<{ id: CustomerGender; label: string }> = [
  { id: 'MALE', label: 'Male' },
  { id: 'FEMALE', label: 'Female' },
  { id: 'OTHER', label: 'Other' },
];
const PAYMENT_METHODS: ReadonlyArray<{ id: RecordPaymentRequest['method']; label: string }> = [
  { id: 'CASH', label: 'Cash' },
  { id: 'BANK_TRANSFER', label: 'Bank transfer' },
  { id: 'OTHER', label: 'Other' },
];

export function CustomerProfileScreen({
  customerId,
  isOwner,
  onBack,
  onNewInvoice,
  onOpenInvoice,
}: CustomerProfileScreenProps): React.ReactElement {
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [ledger, setLedger] = useState<CustomerLedger | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');
  const [amount, setAmount] = useState('');
  const [recordedDate, setRecordedDate] = useState(todayDate());
  const [method, setMethod] = useState<RecordPaymentRequest['method']>('CASH');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [noBalanceOpen, setNoBalanceOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const nameRef = useRef<TextInput>(null);
  const whatsappRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const dobRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const addressRef = useRef<TextInput>(null);
  const creditRef = useRef<TextInput>(null);
  const notesRef = useRef<TextInput>(null);
  const payAmountRef = useRef<TextInput>(null);
  const payDateRef = useRef<TextInput>(null);
  const payNotesRef = useRef<TextInput>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<'' | CustomerGender>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [notes, setNotes] = useState('');
  const [issues, setIssues] = useState<Record<string, string>>({});
  const tabs = isOwner ? TABS : TABS.filter((item) => item !== 'Ledger');

  useEffect(() => {
    void loadMobileCustomer(customerId)
      .then((next) => {
        applyProfile(next);
        setError(null);
      })
      .catch(() => setError('Customer was not found'));
    if (isOwner) {
      void loadMobileLedger(customerId)
        .then(setLedger)
        .catch(() => setLedger(null));
    }
  }, [customerId, isOwner]);

  function applyProfile(next: CustomerProfile): void {
    setProfile(next);
    setAmount(next.outstanding);
    setName(next.name);
    setPhone(next.phone ?? '');
    setWhatsappNumber(next.whatsappNumber ?? '');
    setEmail(next.email ?? '');
    setGender(next.gender ?? '');
    setDateOfBirth(next.dateOfBirth ?? '');
    setAddress(next.address ?? '');
    setCreditLimit(next.creditLimit);
    setNotes(next.notes ?? '');
  }

  function saveEdit(): void {
    const parsed = UpdateCustomerSchema.safeParse({
      name,
      phone,
      whatsappNumber,
      email: email.trim(),
      ...(gender ? { gender } : {}),
      dateOfBirth,
      address,
      creditLimit,
      notes,
    });
    if (!parsed.success) {
      setIssues(issuesFromZod(parsed.error));
      return;
    }
    setIssues({});
    void updateMobileCustomer(customerId, parsed.data)
      .then(() => loadMobileCustomer(customerId))
      .then((next) => {
        applyProfile(next);
        setEditing(false);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'The customer could not be saved'),
      );
  }

  function openPayment(): void {
    const outstanding = ledger?.outstanding ?? profile?.outstanding ?? '0';
    if (moneyToCents(outstanding) <= 0) {
      setPaymentOpen(false);
      setPayError(null);
      setNoBalanceOpen(true);
      return;
    }
    setAmount(profile?.outstanding ?? outstanding);
    setRecordedDate(todayDate());
    setMethod('CASH');
    setPaymentNotes('');
    setPayError(null);
    setPaymentOpen(true);
  }

  function savePayment(): void {
    const outstanding = profile?.outstanding ?? '0';
    if (moneyToCents(outstanding) <= 0) {
      setPaymentOpen(false);
      setNoBalanceOpen(true);
      return;
    }
    const recordedAt = recordedDate ? new Date(`${recordedDate}T12:00:00`).toISOString() : '';
    const parsed = RecordPaymentSchema.safeParse({
      amount: amount.trim(),
      recordedAt,
      method,
      notes: paymentNotes,
    });
    if (!parsed.success) {
      setPayError(parsed.error.issues[0]?.message ?? 'Enter an amount.');
      return;
    }
    setPayError(null);
    setSavingPayment(true);
    void recordMobilePayment(customerId, parsed.data)
      .then(() => Promise.all([loadMobileCustomer(customerId), loadMobileLedger(customerId)]))
      .then(([nextProfile, nextLedger]) => {
        applyProfile(nextProfile);
        setLedger(nextLedger);
        setPaymentOpen(false);
      })
      .catch((caught: unknown) =>
        setPayError(caught instanceof Error ? caught.message : 'The payment could not be saved'),
      )
      .finally(() => setSavingPayment(false));
  }

  const details = profile
    ? [
        profile.gender === 'MALE'
          ? 'Male'
          : profile.gender === 'FEMALE'
            ? 'Female'
            : profile.gender === 'OTHER'
              ? 'Other'
              : null,
        profile.dateOfBirth ? `Born ${profile.dateOfBirth}` : null,
        profile.referredBy ? `Referred by ${profile.referredBy}` : null,
      ]
        .filter((part) => part !== null)
        .join(' · ')
    : '';

  return (
    <View style={styles.screen}>
      <AppHeader title={profile?.name ?? 'Customer'} onBack={onBack} icon="customers" />
      <RevealScrollView style={styles.screen} contentContainerStyle={styles.content}>
        {error && !profile ? (
          <View style={styles.sectionCard} accessibilityRole="alert">
            <Text style={styles.sectionTitle}>Customer unavailable</Text>
            <Text style={styles.bodyMuted}>{error}</Text>
          </View>
        ) : null}
        {!profile && !error ? <View style={styles.skeleton} /> : null}
        {profile ? (
          <>
            <View style={styles.identity}>
              <Text style={styles.identityPhone}>{profile.phone ?? 'No phone'}</Text>
              <View style={styles.identityMetaRow}>
                {profile.whatsappNumber ? (
                  <View style={styles.whatsapp}>
                    <View style={styles.whatsappMark}>
                      <Text style={styles.whatsappMarkText}>W</Text>
                    </View>
                    <Text style={styles.identityMeta}>{profile.whatsappNumber}</Text>
                  </View>
                ) : null}
                <Text style={styles.identityMeta}>
                  {details || (profile.whatsappNumber ? '' : 'No extra details yet')}
                </Text>
              </View>
            </View>
            <Pressable onPress={onNewInvoice} style={styles.primary}>
              <Text style={styles.primaryText}>New invoice</Text>
            </Pressable>
          </>
        ) : null}
        <View style={styles.row}>
          {tabs.map((item) => (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === item }}
              onPress={() => setTab(item)}
              style={[styles.chip, tab === item && styles.chipOn]}
            >
              <Text style={tab === item ? styles.chipOnText : styles.meta}>{item}</Text>
            </Pressable>
          ))}
        </View>
        {error && profile ? <Text style={styles.error}>{error}</Text> : null}
        {profile && tab === 'Overview' ? (
          <View style={styles.overview}>
            <View style={styles.statGrid}>
              <StatTile
                label="Total spent"
                value={formatRupee(profile.totalSpent)}
                fill={colors.tealSoft}
                edge={colors.teal}
                markFill={colors.tealSoft}
                markColor={colors.teal}
                icon="billing"
              />
              <StatTile
                label="Outstanding"
                value={formatRupee(profile.outstanding)}
                fill={colors.amberSoft}
                edge={colors.amber}
                markFill={colors.amberSoft}
                markColor={colors.amber}
                icon="alerts"
              />
              <StatTile
                label="Credit limit"
                value={formatRupee(profile.creditLimit)}
                fill={colors.blueSoft}
                edge={colors.blue}
                markFill={colors.blueSoft}
                markColor={colors.blue}
                icon="ledger"
              />
              <StatTile
                label="Invoices"
                value={String(profile.invoiceCount)}
                fill={colors.white}
                edge={colors.navy}
                markFill={colors.navySoft}
                markColor={colors.navy}
                icon="sales"
              />
            </View>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Prescriptions</Text>
              <CustomerPrescriptions customerId={profile.id} />
            </View>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Notes</Text>
              <Text style={styles.bodyMuted}>{profile.notes ?? 'No notes yet.'}</Text>
            </View>
            <View style={styles.sectionCard}>
              <Pressable onPress={() => setEditing((current) => !current)} style={styles.secondary}>
                <Text style={styles.link}>{editing ? 'Close edit' : 'Edit customer'}</Text>
              </Pressable>
              <RevealSection open={editing}>
                <View style={styles.edit}>
                  <Text style={styles.label}>Name</Text>
                  <TextInput
                    ref={nameRef}
                    maxLength={120}
                    onChangeText={setName}
                    style={[styles.input, issues.name ? styles.inputBad : null]}
                    value={name}
                    {...nextFieldProps(whatsappRef)}
                  />
                  {issues.name ? <Text style={styles.error}>{issues.name}</Text> : null}
                  <ShopPhoneField
                    label="WhatsApp"
                    required
                    accessibilityLabel="WhatsApp number"
                    value={whatsappNumber}
                    error={issues.whatsappNumber}
                    inputRef={whatsappRef}
                    nextField={phoneRef}
                    onChange={setWhatsappNumber}
                  />
                  <ShopPhoneField
                    label="Phone"
                    accessibilityLabel="Phone number"
                    value={phone}
                    error={issues.phone}
                    inputRef={phoneRef}
                    nextField={dobRef}
                    onChange={setPhone}
                  />
                  <Text style={styles.label}>Gender</Text>
                  <View style={styles.row}>
                    {GENDERS.map((option) => (
                      <Pressable
                        key={option.id}
                        accessibilityRole="button"
                        onPress={() => setGender(option.id)}
                        style={[styles.chip, gender === option.id ? styles.chipOn : null]}
                      >
                        <Text style={gender === option.id ? styles.chipOnText : styles.meta}>
                          {option.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.label}>Date of birth</Text>
                  <TextInput
                    ref={dobRef}
                    maxLength={10}
                    onChangeText={setDateOfBirth}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.ink3}
                    style={[styles.input, issues.dateOfBirth ? styles.inputBad : null]}
                    value={dateOfBirth}
                    {...nextFieldProps(emailRef)}
                  />
                  {issues.dateOfBirth ? (
                    <Text style={styles.error}>{issues.dateOfBirth}</Text>
                  ) : null}
                  <Text style={styles.label}>Email</Text>
                  <TextInput
                    ref={emailRef}
                    keyboardType="email-address"
                    maxLength={160}
                    onChangeText={setEmail}
                    style={[styles.input, issues.email ? styles.inputBad : null]}
                    value={email}
                    {...nextFieldProps(addressRef)}
                  />
                  {issues.email ? <Text style={styles.error}>{issues.email}</Text> : null}
                  <Text style={styles.label}>Address</Text>
                  <TextInput
                    ref={addressRef}
                    maxLength={500}
                    multiline
                    onChangeText={setAddress}
                    style={[styles.input, styles.area, issues.address ? styles.inputBad : null]}
                    value={address}
                    {...nextFieldProps(creditRef)}
                  />
                  {issues.address ? <Text style={styles.error}>{issues.address}</Text> : null}
                  <Text style={styles.label}>Credit limit</Text>
                  <TextInput
                    ref={creditRef}
                    keyboardType="decimal-pad"
                    onChangeText={setCreditLimit}
                    style={[styles.input, issues.creditLimit ? styles.inputBad : null]}
                    value={creditLimit}
                    {...nextFieldProps(notesRef)}
                  />
                  {issues.creditLimit ? (
                    <Text style={styles.error}>{issues.creditLimit}</Text>
                  ) : null}
                  <Text style={styles.label}>Notes</Text>
                  <TextInput
                    ref={notesRef}
                    maxLength={2000}
                    multiline
                    onChangeText={setNotes}
                    style={[styles.input, styles.area, issues.notes ? styles.inputBad : null]}
                    value={notes}
                    {...nextFieldProps()}
                  />
                  {issues.notes ? <Text style={styles.error}>{issues.notes}</Text> : null}
                  <Pressable onPress={saveEdit} style={styles.primary}>
                    <Text style={styles.primaryText}>Save customer</Text>
                  </Pressable>
                </View>
              </RevealSection>
            </View>
          </View>
        ) : null}
        {profile && tab === 'Invoices' ? (
          profile.invoices.length === 0 ? (
            <View style={styles.sectionCard}>
              <Text style={styles.bodyMuted}>No invoices yet.</Text>
            </View>
          ) : (
            <View style={styles.invoiceList}>
              <View style={styles.invoiceHead}>
                <Text style={styles.invoiceHeadText}>Invoice number</Text>
                <Text style={styles.invoiceHeadText}>Date</Text>
                <Text style={styles.invoiceHeadText}>Status</Text>
                <Text style={styles.invoiceHeadText}>Total</Text>
              </View>
              {profile.invoices.map((invoice, index) => {
                const look = invoiceStatusLook(invoice.status);
                return (
                  <Pressable
                    key={invoice.id}
                    accessibilityRole="button"
                    onPress={() => onOpenInvoice(invoice.id)}
                    style={[
                      styles.invoiceTile,
                      {
                        backgroundColor:
                          INVOICE_TILE_BACKGROUNDS[index % INVOICE_TILE_BACKGROUNDS.length],
                      },
                    ]}
                  >
                    <View style={styles.invoiceTileHead}>
                      <Text style={styles.invoiceNumber}>#{invoice.invoiceNumber}</Text>
                      <View style={[styles.statusPill, { backgroundColor: look.fill }]}>
                        <Text style={[styles.statusText, { color: look.text }]}>{look.label}</Text>
                      </View>
                    </View>
                    <Text style={styles.invoiceDate}>{formatShortDate(invoice.issuedAt)}</Text>
                    <Text style={styles.invoiceTotal}>{formatRupee(invoice.total)}</Text>
                  </Pressable>
                );
              })}
            </View>
          )
        ) : null}
        {tab === 'Ledger' && isOwner ? (
          <View style={styles.ledgerBlock}>
            <View style={styles.ledgerHead}>
              <Text style={styles.bodyMuted}>
                Outstanding {ledger ? formatRupee(ledger.outstanding) : '—'}
              </Text>
              <Pressable accessibilityRole="button" onPress={openPayment} style={styles.payButton}>
                <Text style={styles.primaryText}>Record payment</Text>
              </Pressable>
            </View>
            {!ledger || ledger.entries.length === 0 ? (
              <View style={styles.sectionCard}>
                <Text style={styles.bodyMuted}>No ledger entries yet.</Text>
              </View>
            ) : (
              ledgerDays(ledger.entries).map((day) => (
                <View key={day.label} style={styles.ledgerDay}>
                  <Text style={styles.ledgerDayTitle}>{day.label}</Text>
                  <View style={styles.ledgerDayBody}>
                    {day.rows.map((entry, index) => {
                      const look = ledgerEntryLook(index);
                      return (
                        <View
                          key={entry.id}
                          style={[
                            styles.ledgerEntry,
                            { backgroundColor: look.fill, borderColor: look.edge },
                          ]}
                        >
                          <View style={styles.ledgerEntryHead}>
                            <Text style={styles.ledgerEntryLabel}>{entry.label}</Text>
                            <Text
                              style={
                                entry.kind === 'DEBIT' ? styles.ledgerDebit : styles.ledgerCredit
                              }
                            >
                              {entry.kind === 'DEBIT' ? 'Debit' : 'Credit'}{' '}
                              {formatRupee(entry.amount)}
                            </Text>
                          </View>
                          <Text style={styles.ledgerMeta}>
                            {formatLedgerDateTime(entry.at)} · Handled by {entry.handledBy ?? '—'}
                          </Text>
                          <Text style={styles.ledgerMeta}>
                            Balance {formatRupee(entry.balance)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}
        {profile && tab === 'Activity' ? (
          profile.activity.length === 0 ? (
            <View style={styles.sectionCard}>
              <Text style={styles.bodyMuted}>No activity yet.</Text>
            </View>
          ) : (
            <View style={styles.activityList}>
              {profile.activity.map((event, index) => {
                const look = activityTileLook(index);
                return (
                  <View
                    key={event.id}
                    style={[
                      styles.activityTile,
                      { backgroundColor: look.fill, borderColor: look.edge },
                    ]}
                  >
                    <Text style={styles.activityTitle}>{event.title}</Text>
                    <Text style={styles.activityMeta}>
                      {formatShortDate(event.at)} · {event.detail}
                    </Text>
                  </View>
                );
              })}
            </View>
          )
        ) : null}
      </RevealScrollView>
      {noBalanceOpen ? (
        <View style={styles.promptFill}>
          <Pressable
            accessibilityLabel="Close no outstanding balance prompt"
            onPress={() => setNoBalanceOpen(false)}
            style={styles.promptBackdrop}
          />
          <View accessibilityRole="alert" accessibilityViewIsModal style={styles.promptCard}>
            <Text style={styles.promptTitle}>No Outstanding Balance</Text>
            <View style={styles.promptBody}>
              <Text style={styles.promptMessage}>
                This customer has nothing due, so a payment cannot be recorded.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setNoBalanceOpen(false)}
                style={styles.primary}
              >
                <Text style={styles.primaryText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
      {paymentOpen ? (
        <View style={styles.promptFill}>
          <Pressable
            accessibilityLabel="Close payment form"
            onPress={() => setPaymentOpen(false)}
            style={styles.promptBackdrop}
          />
          <View accessibilityViewIsModal style={styles.paymentCard}>
            <Text style={styles.paymentTitle}>Record payment</Text>
            <View style={styles.paymentBody}>
              <Text style={styles.label}>Amount</Text>
              <TextInput
                ref={payAmountRef}
                accessibilityLabel="Amount"
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={(value) => {
                  setAmount((current) =>
                    acceptPaymentAmountDraft(value, profile?.outstanding ?? '0', current),
                  );
                }}
                style={[styles.input, payError ? styles.inputBad : null]}
                {...nextFieldProps(payDateRef)}
              />
              <Text style={styles.label}>Date</Text>
              <TextInput
                ref={payDateRef}
                accessibilityLabel="Date"
                value={recordedDate}
                onChangeText={setRecordedDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.ink3}
                maxLength={10}
                style={styles.input}
                {...nextFieldProps(payNotesRef)}
              />
              <Text style={styles.label}>Method</Text>
              <View style={styles.row}>
                {PAYMENT_METHODS.map((option) => (
                  <Pressable
                    key={option.id}
                    accessibilityRole="button"
                    onPress={() => setMethod(option.id)}
                    style={[styles.chip, method === option.id && styles.chipOn]}
                  >
                    <Text style={method === option.id ? styles.chipOnText : styles.meta}>
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.label}>Notes</Text>
              <TextInput
                ref={payNotesRef}
                accessibilityLabel="Payment notes"
                value={paymentNotes}
                onChangeText={setPaymentNotes}
                multiline
                style={[styles.input, styles.area]}
                {...nextFieldProps()}
              />
              {payError ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {payError}
                </Text>
              ) : null}
              <View style={styles.paymentActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPaymentOpen(false)}
                  style={styles.cancelPay}
                >
                  <Text style={styles.cancelPayText}>Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={savingPayment}
                  onPress={savePayment}
                  style={styles.savePay}
                >
                  <Text style={styles.primaryText}>
                    {savingPayment ? 'Saving…' : 'Save payment'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const ACTIVITY_TILE_LOOK = [
  { fill: 'rgba(229, 242, 247, 0.84)', edge: colors.blue },
  { fill: 'rgba(231, 243, 244, 0.84)', edge: colors.teal },
  { fill: glass.tileAmber, edge: colors.amber },
  { fill: glass.tileNavy, edge: colors.navy },
] as const;

function activityTileLook(index: number): (typeof ACTIVITY_TILE_LOOK)[number] {
  return ACTIVITY_TILE_LOOK[index % ACTIVITY_TILE_LOOK.length] ?? ACTIVITY_TILE_LOOK[0];
}

const LEDGER_ENTRY_LOOK = [
  { fill: 'rgba(229, 242, 247, 0.84)', edge: colors.blue },
  { fill: 'rgba(231, 243, 244, 0.84)', edge: colors.teal },
  { fill: glass.tileAmber, edge: colors.amber },
  { fill: glass.tileNavy, edge: colors.navy },
  { fill: glass.tileWork, edge: colors.work },
  { fill: 'rgba(246, 239, 232, 0.86)', edge: colors.sent },
] as const;

function ledgerEntryLook(index: number): (typeof LEDGER_ENTRY_LOOK)[number] {
  return LEDGER_ENTRY_LOOK[index % LEDGER_ENTRY_LOOK.length] ?? LEDGER_ENTRY_LOOK[0];
}

function ledgerDays(
  entries: CustomerLedger['entries'],
): { label: string; rows: CustomerLedger['entries'] }[] {
  const days: { label: string; rows: CustomerLedger['entries'] }[] = [];
  for (const entry of entries) {
    const label = formatLedgerDate(entry.at);
    const last = days.at(-1);
    if (last && last.label === label) {
      last.rows.push(entry);
    } else {
      days.push({ label, rows: [entry] });
    }
  }
  return days;
}

function StatTile({
  label,
  value,
  fill,
  edge,
  markFill,
  markColor,
  icon,
}: {
  label: string;
  value: string;
  fill: string;
  edge: string;
  markFill: string;
  markColor: string;
  icon: AppIconName;
}): React.ReactElement {
  return (
    <View style={[styles.statTile, { backgroundColor: fill, borderColor: edge }]}>
      <View style={[styles.statMark, { backgroundColor: markFill }]}>
        <AppIcon name={icon} color={markColor} size={16} />
      </View>
      <View style={styles.statCopy}>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={styles.statValue}>{value}</Text>
      </View>
    </View>
  );
}

function invoiceStatusLook(status: CustomerProfile['invoices'][number]['status']): {
  label: string;
  fill: string;
  text: string;
} {
  if (status === 'PAID') {
    return { label: 'Paid', fill: colors.tealSoft, text: colors.teal };
  }
  if (status === 'CREDIT') {
    return { label: 'Credit', fill: colors.redSoft, text: colors.red };
  }
  return { label: status, fill: colors.amberSoft, text: colors.amber };
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatRupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return `₨ ${value}`;
  }
  return `₨ ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function formatLedgerDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function formatLedgerDateTime(iso: string): string {
  const date = new Date(iso);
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  label: { color: colors.ink2, fontSize: 12, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  chipOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  chipOnText: { color: colors.white, fontSize: 14 },
  edit: { gap: 8, marginTop: 8 },
  bodyMuted: { color: colors.ink2, fontSize: 14 },
  meta: { color: colors.ink2, fontSize: 14 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    paddingHorizontal: 12,
    color: colors.ink,
    backgroundColor: colors.white,
  },
  inputBad: { borderColor: colors.red },
  area: { minHeight: 88, paddingVertical: 8, textAlignVertical: 'top' },
  primary: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: colors.white, fontSize: 16, fontWeight: '600' },
  secondary: { minHeight: 44, justifyContent: 'center' },
  link: { color: colors.blue, fontSize: 16 },
  error: { color: colors.red, fontSize: 14 },
  skeleton: {
    height: 160,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  ledgerBlock: { gap: 12 },
  ledgerHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  payButton: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.blue,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ledgerDay: {
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.navy,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  ledgerDayTitle: {
    backgroundColor: colors.navy,
    color: colors.white,
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  ledgerDayBody: { padding: 8, gap: 8 },
  ledgerEntry: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 4,
  },
  ledgerEntryHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  ledgerEntryLabel: { color: colors.ink, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  ledgerDebit: { color: colors.amber, fontSize: 14, fontWeight: '600' },
  ledgerCredit: { color: colors.teal, fontSize: 14, fontWeight: '600' },
  ledgerMeta: { color: colors.ink2, fontSize: 14 },
  identity: { gap: 4 },
  identityPhone: { color: colors.ink2, fontSize: 14 },
  identityMetaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  identityMeta: { color: colors.ink2, fontSize: 14 },
  whatsapp: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  whatsappMark: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#25D366',
    alignItems: 'center',
    justifyContent: 'center',
  },
  whatsappMarkText: { color: colors.white, fontSize: 9, fontWeight: '700' },
  overview: { gap: 12 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statTile: {
    borderRadius: 12,
    borderWidth: 1,
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 72,
    minWidth: 0,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statMark: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statCopy: { flex: 1, minWidth: 0 },
  statLabel: { color: colors.ink3, fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
  statValue: { color: colors.navy, fontSize: 18, fontWeight: '700', marginTop: 2 },
  sectionCard: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  invoiceList: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  invoiceHead: {
    backgroundColor: colors.navy,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  invoiceHeadText: {
    color: colors.white,
    flexGrow: 1,
    fontSize: 11,
    fontWeight: '600',
    minWidth: 70,
    textTransform: 'uppercase',
  },
  invoiceTile: {
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  invoiceTileHead: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  invoiceNumber: { color: colors.blue, flexShrink: 1, fontSize: 14, fontWeight: '600' },
  invoiceDate: { color: colors.ink2, fontSize: 14 },
  invoiceTotal: { color: colors.ink, fontSize: 14 },
  statusPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  statusText: { fontSize: 14, fontWeight: '600' },
  activityList: { gap: 8 },
  activityTile: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  activityTitle: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  activityMeta: { color: colors.ink2, fontSize: 12 },
  promptFill: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    padding: 16,
  },
  promptBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(26, 30, 46, 0.4)',
  },
  promptCard: {
    overflow: 'hidden',
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
  },
  promptTitle: {
    backgroundColor: colors.navy,
    color: colors.white,
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  promptBody: { gap: 12, padding: 16 },
  promptMessage: { color: colors.ink2, fontSize: 14 },
  paymentCard: {
    overflow: 'hidden',
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderWidth: 2,
    borderRadius: 12,
  },
  paymentTitle: {
    backgroundColor: colors.navy,
    color: colors.white,
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  paymentBody: { gap: 8, padding: 16 },
  paymentActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cancelPay: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelPayText: { color: colors.ink2, fontSize: 14 },
  savePay: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
