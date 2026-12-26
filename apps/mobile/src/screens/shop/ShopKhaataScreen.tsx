import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import {
  isShopPhone,
  KHAATA_CUSTOMER_NAME_MAX,
  KHAATA_REFERRED_BY_MAX,
  khaataOpeningAsMoney,
  khaataOpeningNeedsKind,
  keepKhaataOpeningDigits,
  shopPhoneMessage,
  type CustomerGender,
  type KhaataOpeningKind,
  type KhaataStatement,
  type KhaataStatementLine,
  type KhaataSummary,
  type KhaataUnopenedCustomer,
} from '@optiworld/shared';

import { RecordCard, SearchBar, ShopPhoneField } from '../../components/shared';
import {
  downloadKhaataFile,
  loadKhaataStatement,
  loadKhaataSummary,
  loadUnopenedKhaataCustomers,
  openShopKhaata,
  recordShopKhaataDue,
  recordShopKhaataPayment,
  sendKhaataReminders,
} from '../../services/khaata-api';
import { colors } from '../../theme/colors';
import { nextFieldProps } from '../../utils/next-field';
import { ScreenScaffold, StatTile } from '../shared/ScreenScaffold';

type Filter = 'ALL' | 'DUE' | 'SETTLED';
type KhaataGender = CustomerGender | '';

const KHAATA_GENDERS: ReadonlyArray<{
  id: CustomerGender;
  label: string;
  color: string;
  soft: string;
}> = [
  { id: 'MALE', label: 'Male', color: colors.blue, soft: colors.blueSoft },
  { id: 'FEMALE', label: 'Female', color: colors.red, soft: colors.redSoft },
  { id: 'OTHER', label: 'Other', color: colors.teal, soft: colors.tealSoft },
];

function khaataGenderLabel(gender: CustomerGender | null): string | null {
  if (gender === 'MALE') {
    return 'Male';
  }
  if (gender === 'FEMALE') {
    return 'Female';
  }
  if (gender === 'OTHER') {
    return 'Other';
  }
  return null;
}

function khaataRecordLine(customer: KhaataUnopenedCustomer): string | null {
  const parts = [khaataGenderLabel(customer.gender), customer.referredBy?.trim() || null].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(' · ') : null;
}

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function khaataBalanceLabel(balance: string): string {
  const amount = Number(balance);
  if (Number.isFinite(amount) && amount < 0) {
    return `Credit ${rupee(String(Math.abs(amount)))}`;
  }
  return rupee(balance);
}

function khaataDetailStyle(detail: string): StyleProp<TextStyle> {
  if (detail === 'Payment received') {
    return styles.entryPayment;
  }
  if (detail === 'Udhaar given') {
    return styles.entryUdhaar;
  }
  return null;
}

function khaataGivenStyle(line: KhaataStatementLine): StyleProp<TextStyle> {
  return line.detail === 'Udhaar given' ? styles.entryUdhaar : null;
}

function khaataReceivedStyle(line: KhaataStatementLine): StyleProp<TextStyle> {
  return line.detail === 'Payment received' ? styles.entryPayment : null;
}

export function ShopKhaataScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const [summary, setSummary] = useState<KhaataSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [statement, setStatement] = useState<KhaataStatement | null>(null);
  const [openCustomerId, setOpenCustomerId] = useState<string | null>(null);
  const [openingForm, setOpeningForm] = useState(false);
  const statementLoadId = useRef(0);

  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      setSummary(await loadKhaataSummary({ q: query, filter }));
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The khaata could not be loaded');
    } finally {
      setLoading(false);
    }
  }, [query, filter]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const closeStatement = (): void => {
    statementLoadId.current += 1;
    setOpenCustomerId(null);
    setStatement(null);
    void refresh();
  };

  const showStatement = (customerId: string): void => {
    const loadId = statementLoadId.current + 1;
    statementLoadId.current = loadId;
    setOpenCustomerId(customerId);
    void loadKhaataStatement(customerId)
      .then((next) => {
        if (statementLoadId.current !== loadId) {
          return;
        }
        setStatement(next);
      })
      .catch((caught: unknown) => {
        if (statementLoadId.current !== loadId) {
          return;
        }
        setOpenCustomerId(null);
        setStatement(null);
        setError(caught instanceof Error ? caught.message : 'The statement could not be loaded');
      });
  };

  const toggleStatement = (customerId: string): void => {
    if (openCustomerId === customerId) {
      closeStatement();
      return;
    }
    showStatement(customerId);
  };

  if (statement) {
    return (
      <KhaataStatementView statement={statement} onBack={closeStatement} onChanged={setStatement} />
    );
  }

  const rows = summary?.rows ?? [];
  const dueIds = rows.filter((row) => row.status === 'DUE').map((row) => row.customerId);

  return (
    <ScreenScaffold title="Khaata" onBack={onBack} icon="ledger">
      <Text style={styles.note}>Customer account books. Ledger stays separate.</Text>
      <View style={styles.wrap}>
        <StatTile
          label="Total outstanding"
          value={summary ? rupee(summary.totalOutstanding) : '—'}
        />
        <StatTile
          label="Customers with dues"
          value={summary ? String(summary.customersWithDues) : '—'}
        />
        <StatTile label="Overdue 30+" value={summary ? String(summary.overdue30Plus) : '—'} />
        <StatTile label="Overdue 60+" value={summary ? String(summary.overdue60Plus) : '—'} />
      </View>
      <SearchBar value={query} onChange={setQuery} placeholder="Search name or phone" />
      <View style={styles.wrap}>
        {(['ALL', 'DUE', 'SETTLED'] as const).map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            onPress={() => setFilter(value)}
            style={[styles.chip, filter === value ? styles.chipOn : null]}
          >
            <Text style={styles.chipText}>
              {value === 'ALL' ? 'All' : value === 'DUE' ? 'Balance due' : 'Settled'}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.wrap}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New khaata"
          style={styles.newKhaata}
          onPress={() => setOpeningForm(true)}
        >
          <Text style={styles.newKhaataText}>+ New khaata</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => {
            void downloadKhaataFile('xlsx', { q: query, filter }).catch((caught: unknown) => {
              setError(
                caught instanceof Error ? caught.message : 'The export could not be downloaded',
              );
            });
          }}
        >
          <Text style={styles.secondaryText}>Export Excel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => {
            void downloadKhaataFile('pdf', { q: query, filter }).catch((caught: unknown) => {
              setError(
                caught instanceof Error ? caught.message : 'The PDF could not be downloaded',
              );
            });
          }}
        >
          <Text style={styles.secondaryText}>Export PDF</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => {
            if (dueIds.length === 0) {
              setError('Remind only customers who still owe money.');
              return;
            }
            void sendKhaataReminders(dueIds)
              .then((result) => setNotice(result.results[0]?.message ?? 'Reminders attempted.'))
              .catch((caught: unknown) => {
                setError(caught instanceof Error ? caught.message : 'Reminders could not be sent');
              });
          }}
        >
          <Text style={styles.secondaryText}>Send all reminders</Text>
        </Pressable>
      </View>
      {openingForm ? (
        <OpenKhaataForm
          onCancel={() => setOpeningForm(false)}
          onOpened={(opened) => {
            setOpeningForm(false);
            setOpenCustomerId(opened.customerId);
            setStatement(opened);
          }}
          onError={setError}
        />
      ) : null}
      {loading ? <Text style={styles.note}>Loading khaata…</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {rows.length === 0 && !loading ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No khaatas yet</Text>
          <Text style={styles.note}>Open a khaata. A new book starts at Rs 0.00.</Text>
        </View>
      ) : (
        rows.map((row) => (
          <RecordCard
            key={row.customerId}
            title={row.customerName}
            badge={row.status === 'DUE' ? 'Balance due' : 'Settled'}
            tone={row.status === 'DUE' ? 'red' : 'teal'}
            lines={[
              row.phone ?? 'No phone',
              `Balance ${khaataBalanceLabel(row.balance)}`,
              `Pending ${row.pendingDays} days`,
              row.lastEntryDetail ?? 'No entries yet',
            ]}
            onPress={() => toggleStatement(row.customerId)}
          >
            <View style={styles.wrap}>
              {row.status === 'DUE' ? (
                <Pressable
                  accessibilityRole="button"
                  style={[styles.secondary, styles.remind]}
                  onPress={() => {
                    void sendKhaataReminders([row.customerId]).then((result) => {
                      setNotice(result.results[0]?.message ?? 'Reminder attempted.');
                    });
                  }}
                >
                  <Text style={styles.remindText}>Remind</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Update khaata for ${row.customerName}`}
                style={styles.update}
                onPress={() => showStatement(row.customerId)}
              >
                <Text style={styles.updateText}>Update</Text>
              </Pressable>
            </View>
          </RecordCard>
        ))
      )}
    </ScreenScaffold>
  );
}

function OpenKhaataForm({
  onCancel,
  onOpened,
  onError,
}: {
  onCancel: () => void;
  onOpened: (statement: KhaataStatement) => void;
  onError: (message: string) => void;
}): React.ReactElement {
  const [mode, setMode] = useState<'NEW' | 'EXISTING'>('NEW');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<KhaataGender>('');
  const [referredBy, setReferredBy] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();
  const [phoneError, setPhoneError] = useState<string | undefined>();
  const [genderError, setGenderError] = useState<string | undefined>();
  const [referredByError, setReferredByError] = useState<string | undefined>();
  const [customerError, setCustomerError] = useState<string | undefined>();
  const [opening, setOpening] = useState('0');
  const [openingError, setOpeningError] = useState<string | undefined>();
  const [openingKind, setOpeningKind] = useState<KhaataOpeningKind | ''>('');
  const [openingKindError, setOpeningKindError] = useState<string | undefined>();
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<KhaataUnopenedCustomer[]>([]);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const nameRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const referredByRef = useRef<TextInput>(null);
  const searchRef = useRef<TextInput>(null);
  const openingRef = useRef<TextInput>(null);

  useEffect(() => {
    if (mode !== 'EXISTING') {
      return;
    }
    void loadUnopenedKhaataCustomers(search)
      .then(setMatches)
      .catch((caught: unknown) => {
        onError(caught instanceof Error ? caught.message : 'Customers could not be loaded');
      });
  }, [mode, onError, search]);

  return (
    <View style={styles.panel}>
      <Text style={styles.emptyTitle}>Open a khaata</Text>
      <View style={styles.wrap}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('NEW')}
          style={[styles.chip, mode === 'NEW' ? styles.chipOn : null]}
        >
          <Text style={styles.chipText}>New customer</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('EXISTING')}
          style={[styles.chip, mode === 'EXISTING' ? styles.chipOn : null]}
        >
          <Text style={styles.chipText}>Existing customer</Text>
        </Pressable>
      </View>
      {mode === 'NEW' ? (
        <>
          <TextInput
            ref={nameRef}
            value={name}
            maxLength={KHAATA_CUSTOMER_NAME_MAX}
            onChangeText={(value) => {
              const nextName = value.slice(0, KHAATA_CUSTOMER_NAME_MAX);
              setName(nextName);
              if (nextName.trim().length > 0) {
                setNameError(undefined);
              }
            }}
            placeholder="New customer name"
            style={[styles.input, nameError ? styles.inputError : null]}
            {...nextFieldProps(phoneRef)}
          />
          {nameError ? <Text style={styles.error}>{nameError}</Text> : null}
          <ShopPhoneField
            label="Phone"
            required
            accessibilityLabel="Customer phone"
            value={phone}
            error={phoneError}
            inputRef={phoneRef}
            nextField={referredByRef}
            onChange={(value) => {
              setPhone(value);
              setPhoneError((current) =>
                value.trim().length > 0 && isShopPhone(value) ? undefined : current,
              );
            }}
            onBlur={() => {
              if (phone.trim().length === 0) {
                return;
              }
              setPhoneError(isShopPhone(phone) ? undefined : shopPhoneMessage(phone));
            }}
          />
          <Text style={styles.label}>Gender *</Text>
          <View accessibilityRole="radiogroup" style={styles.genders}>
            {KHAATA_GENDERS.map((option) => {
              const selected = gender === option.id;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setGender(option.id);
                    setGenderError(undefined);
                  }}
                  style={[
                    styles.gender,
                    selected ? { backgroundColor: option.soft, borderColor: option.color } : null,
                  ]}
                >
                  <Text style={[styles.genderText, selected ? { color: option.color } : null]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {genderError ? <Text style={styles.error}>{genderError}</Text> : null}
          <TextInput
            ref={referredByRef}
            value={referredBy}
            maxLength={KHAATA_REFERRED_BY_MAX}
            onChangeText={(value) => {
              setReferredBy(value.slice(0, KHAATA_REFERRED_BY_MAX));
              setReferredByError(undefined);
            }}
            placeholder="Shop / reference"
            style={[styles.input, referredByError ? styles.inputError : null]}
            {...nextFieldProps(openingRef)}
          />
          {referredByError ? <Text style={styles.error}>{referredByError}</Text> : null}
        </>
      ) : (
        <>
          <TextInput
            ref={searchRef}
            value={search}
            onChangeText={setSearch}
            placeholder="Search existing customers"
            style={styles.input}
            {...nextFieldProps(openingRef)}
          />
          <ScrollView
            nestedScrollEnabled
            style={styles.matchList}
            contentContainerStyle={styles.matchListContent}
          >
            {matches.length === 0 ? (
              <Text style={styles.note}>No existing customer matches this search.</Text>
            ) : (
              matches.map((customer, index) => {
                const selected = customerId === customer.id;
                const record = khaataRecordLine(customer);
                return (
                  <Pressable
                    key={customer.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setCustomerId(customer.id);
                      setCustomerError(undefined);
                    }}
                    style={[
                      styles.matchRow,
                      index % 2 === 0 ? styles.matchRowOdd : styles.matchRowEven,
                      selected ? styles.matchRowOn : null,
                    ]}
                  >
                    <View style={styles.matchHead}>
                      <Text style={[styles.matchName, selected ? styles.matchNameOn : null]}>
                        {customer.name}
                      </Text>
                      {selected ? <Text style={styles.matchSelected}>Selected</Text> : null}
                    </View>
                    <Text style={styles.matchMeta}>{customer.phone ?? 'No phone'}</Text>
                    {record ? <Text style={styles.matchRecord}>{record}</Text> : null}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
          {customerError ? <Text style={styles.error}>{customerError}</Text> : null}
        </>
      )}
      <TextInput
        ref={openingRef}
        value={opening}
        onChangeText={(value) => {
          const nextOpening = keepKhaataOpeningDigits(value);
          setOpening(nextOpening);
          setOpeningError(undefined);
          if (!khaataOpeningNeedsKind(nextOpening)) {
            setOpeningKind('');
            setOpeningKindError(undefined);
          }
        }}
        placeholder="Opening balance"
        keyboardType="number-pad"
        style={[styles.input, openingError ? styles.inputError : null]}
        {...nextFieldProps()}
      />
      {openingError ? <Text style={styles.error}>{openingError}</Text> : null}
      {khaataOpeningNeedsKind(opening) ? (
        <View style={styles.kindBlock}>
          <Text style={styles.label}>Is this opening balance udhaar or payment received?</Text>
          <View style={styles.wrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: openingKind === 'UDHAAR' }}
              onPress={() => {
                setOpeningKind('UDHAAR');
                setOpeningKindError(undefined);
              }}
              style={[styles.chip, openingKind === 'UDHAAR' ? styles.chipOn : styles.kindChip]}
            >
              <Text style={styles.chipText}>Udhaar</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: openingKind === 'PAYMENT_RECEIVED' }}
              onPress={() => {
                setOpeningKind('PAYMENT_RECEIVED');
                setOpeningKindError(undefined);
              }}
              style={[
                styles.chip,
                openingKind === 'PAYMENT_RECEIVED' ? styles.chipOn : styles.kindChip,
              ]}
            >
              <Text style={styles.chipText}>Payment received</Text>
            </Pressable>
          </View>
          {openingKindError ? <Text style={styles.error}>{openingKindError}</Text> : null}
        </View>
      ) : null}
      <View style={styles.wrap}>
        <Pressable
          accessibilityRole="button"
          style={styles.primary}
          onPress={() => {
            const openingMoney = khaataOpeningAsMoney(opening);
            const nextOpeningError = openingMoney
              ? undefined
              : 'Enter the opening balance as a whole number.';
            const nextOpeningKindError =
              khaataOpeningNeedsKind(opening) && !openingKind
                ? 'Choose whether this opening balance is udhaar or payment received.'
                : undefined;
            setOpeningError(nextOpeningError);
            setOpeningKindError(nextOpeningKindError);
            if (mode === 'NEW') {
              const nextNameError =
                name.trim().length === 0
                  ? 'Enter the customer name.'
                  : name.trim().length > KHAATA_CUSTOMER_NAME_MAX
                    ? 'Name must be 35 characters or fewer.'
                    : undefined;
              const trimmedPhone = phone.trim();
              const nextPhoneError =
                trimmedPhone.length === 0
                  ? 'Enter a phone number.'
                  : isShopPhone(trimmedPhone)
                    ? undefined
                    : shopPhoneMessage(trimmedPhone);
              const nextGenderError = gender ? undefined : 'Choose the customer gender.';
              const nextReferredByError =
                referredBy.trim().length > KHAATA_REFERRED_BY_MAX
                  ? 'Shop / reference must be 120 characters or fewer.'
                  : undefined;
              setNameError(nextNameError);
              setPhoneError(nextPhoneError);
              setGenderError(nextGenderError);
              setReferredByError(nextReferredByError);
              if (
                nextNameError ||
                nextPhoneError ||
                nextGenderError ||
                nextReferredByError ||
                nextOpeningError ||
                nextOpeningKindError
              ) {
                return;
              }
            } else {
              const nextCustomerError = customerId ? undefined : 'Choose a customer.';
              setCustomerError(nextCustomerError);
              if (nextCustomerError || nextOpeningError || nextOpeningKindError) {
                return;
              }
            }
            if (!openingMoney) {
              return;
            }
            if (mode === 'NEW') {
              if (!gender) {
                return;
              }
              void openShopKhaata({
                name,
                phone,
                gender,
                referredBy: referredBy.trim() || undefined,
                openingBalance: openingMoney,
                openingBalanceKind: openingKind || undefined,
              })
                .then(onOpened)
                .catch((caught: unknown) => {
                  onError(
                    caught instanceof Error ? caught.message : 'The khaata could not be opened',
                  );
                });
              return;
            }
            void openShopKhaata({
              customerId: customerId ?? undefined,
              openingBalance: openingMoney,
              openingBalanceKind: openingKind || undefined,
            })
              .then(onOpened)
              .catch((caught: unknown) => {
                onError(
                  caught instanceof Error ? caught.message : 'The khaata could not be opened',
                );
              });
          }}
        >
          <Text style={styles.primaryText}>Open khaata</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.secondary} onPress={onCancel}>
          <Text style={styles.secondaryText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

function KhaataStatementView({
  statement,
  onBack,
  onChanged,
}: {
  statement: KhaataStatement;
  onBack: () => void;
  onChanged: (statement: KhaataStatement) => void;
}): React.ReactElement {
  const [dueAmount, setDueAmount] = useState('');
  const [dueNote, setDueNote] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const dueAmountRef = useRef<TextInput>(null);
  const dueNoteRef = useRef<TextInput>(null);
  const payAmountRef = useRef<TextInput>(null);

  return (
    <ScreenScaffold title={statement.customerName} onBack={onBack} icon="ledger">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close statement"
        onPress={onBack}
        style={styles.closeStatement}
      >
        <Text style={styles.closeStatementText}>Close</Text>
      </Pressable>
      <View style={styles.statementHead}>
        <Text style={styles.emptyTitle}>{statement.customerName}</Text>
        <Text style={styles.note}>
          Balance {khaataBalanceLabel(statement.balance)} · {statement.pendingDays} pending days
        </Text>
      </View>
      {statement.lines.length === 0 ? (
        <View style={styles.line}>
          <Text style={styles.note}>No entries yet. This khaata starts at Rs 0.00.</Text>
        </View>
      ) : (
        statement.lines.map((line, index) => (
          <View
            key={line.id}
            style={[styles.entry, index % 2 === 0 ? styles.entryOdd : styles.entryEven]}
          >
            <View style={styles.entryBlock}>
              <Text style={styles.entryLabel}>Date</Text>
              <Text numberOfLines={1} style={styles.entryDate}>
                {line.recordedAt.slice(0, 10)}
              </Text>
            </View>
            <View style={styles.entryBlock}>
              <Text style={styles.entryLabel}>Detail</Text>
              <Text style={[styles.entryValue, khaataDetailStyle(line.detail)]}>{line.detail}</Text>
              {line.note ? <Text style={styles.entryNote}>{line.note}</Text> : null}
            </View>
            <View style={styles.entryBlock}>
              <Text style={styles.entryLabel}>Given</Text>
              <Text style={[styles.entryValue, khaataGivenStyle(line)]}>{line.given}</Text>
            </View>
            <View style={styles.entryBlock}>
              <Text style={styles.entryLabel}>Received</Text>
              <Text style={[styles.entryValue, khaataReceivedStyle(line)]}>{line.received}</Text>
            </View>
            <View style={styles.entryBlock}>
              <Text style={styles.entryLabel}>Balance</Text>
              <Text style={styles.entryValue}>{khaataBalanceLabel(line.balance)}</Text>
            </View>
          </View>
        ))
      )}
      <View style={styles.panel}>
        <Text style={styles.emptyTitle}>Record udhaar given</Text>
        <Text style={styles.label}>Amount</Text>
        <TextInput
          ref={dueAmountRef}
          value={dueAmount}
          onChangeText={setDueAmount}
          placeholder="Amount"
          keyboardType="decimal-pad"
          style={styles.statementInput}
          {...nextFieldProps(dueNoteRef)}
        />
        <Text style={styles.label}>Note</Text>
        <TextInput
          ref={dueNoteRef}
          value={dueNote}
          onChangeText={setDueNote}
          placeholder="Note"
          style={styles.statementInput}
          {...nextFieldProps()}
        />
        <Pressable
          accessibilityRole="button"
          style={styles.statementSave}
          onPress={() => {
            void recordShopKhaataDue(statement.customerId, { amount: dueAmount, note: dueNote })
              .then(onChanged)
              .catch((caught: unknown) => {
                setError(
                  caught instanceof Error ? caught.message : 'The udhaar could not be saved',
                );
              });
          }}
        >
          <Text style={styles.primaryText}>Save udhaar</Text>
        </Pressable>
      </View>
      <View style={styles.panel}>
        <Text style={styles.emptyTitle}>Record payment received</Text>
        <Text style={styles.label}>Amount</Text>
        <TextInput
          ref={payAmountRef}
          value={payAmount}
          onChangeText={setPayAmount}
          placeholder="Amount"
          keyboardType="decimal-pad"
          style={styles.statementInput}
          {...nextFieldProps()}
        />
        <Pressable
          accessibilityRole="button"
          style={styles.statementSave}
          onPress={() => {
            void recordShopKhaataPayment(statement.customerId, {
              amount: payAmount,
              method: 'CASH',
            })
              .then(() => loadKhaataStatement(statement.customerId))
              .then(onChanged)
              .catch((caught: unknown) => {
                setError(
                  caught instanceof Error ? caught.message : 'The payment could not be saved',
                );
              });
          }}
        >
          <Text style={styles.primaryText}>Save payment</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { color: colors.ink2, fontSize: 14 },
  error: { color: colors.red, fontSize: 14 },
  notice: { color: colors.teal, fontSize: 14, fontWeight: '600' },
  primary: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  newKhaata: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    borderColor: colors.blue,
    borderRadius: 12,
    borderWidth: 2,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  newKhaataText: { color: colors.white, fontSize: 16, fontWeight: '700' },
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
  remind: {
    backgroundColor: colors.amber,
    borderColor: colors.amber,
    borderWidth: 2,
  },
  remindText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  update: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderColor: colors.blue,
    borderRadius: 12,
    borderWidth: 2,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  updateText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  kindBlock: { gap: 8 },
  kindChip: { borderColor: colors.ink3, borderWidth: 2 },
  chip: {
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  chipOn: { backgroundColor: colors.blueSoft, borderColor: colors.blue },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '500' },
  empty: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    padding: 16,
  },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  panel: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  input: {
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.ink,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  inputError: { borderColor: colors.red },
  label: { color: colors.ink2, fontSize: 12, fontWeight: '600' },
  genders: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gender: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  genderText: { color: colors.ink2, fontSize: 14, fontWeight: '600' },
  matchList: {
    borderColor: colors.ink3,
    borderRadius: 8,
    borderWidth: 2,
    maxHeight: 280,
  },
  matchListContent: { paddingVertical: 0 },
  matchRow: {
    borderBottomColor: colors.ink3,
    borderBottomWidth: 1,
    gap: 2,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  matchRowOdd: { backgroundColor: colors.white },
  matchRowEven: { backgroundColor: colors.blueSoft },
  matchRowOn: { backgroundColor: colors.blueSoft },
  matchHead: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  matchName: { color: colors.ink, flex: 1, fontSize: 15, fontWeight: '600' },
  matchNameOn: { color: colors.blue },
  matchSelected: { color: colors.blue, fontSize: 12, fontWeight: '600' },
  matchMeta: { color: colors.ink3, fontSize: 13 },
  matchRecord: { color: colors.ink2, fontSize: 13 },
  line: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
  lineTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  closeStatement: {
    alignItems: 'center',
    alignSelf: 'stretch',
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 2,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  closeStatementText: { color: colors.navy, fontSize: 15, fontWeight: '700' },
  statementHead: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
  entry: {
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    padding: 12,
  },
  entryOdd: { backgroundColor: colors.white },
  entryEven: { backgroundColor: colors.blueSoft },
  entryBlock: { gap: 2 },
  entryLabel: {
    color: colors.ink3,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  entryDate: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  entryValue: { color: colors.ink, fontSize: 15 },
  entryPayment: { color: colors.teal, fontWeight: '700' },
  entryUdhaar: { color: colors.red, fontWeight: '700' },
  entryNote: { color: colors.ink3, fontSize: 13 },
  statementInput: {
    alignSelf: 'stretch',
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 2,
    color: colors.ink,
    minHeight: 44,
    paddingHorizontal: 12,
    width: '100%',
  },
  statementSave: {
    alignItems: 'center',
    alignSelf: 'stretch',
    backgroundColor: colors.blue,
    borderColor: colors.blue,
    borderRadius: 12,
    borderWidth: 2,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
    width: '100%',
  },
});
