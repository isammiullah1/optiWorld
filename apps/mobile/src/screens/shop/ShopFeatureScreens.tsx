import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { InventoryBatchRecord } from '@optiworld/shared';
import type { WholesalerRetailerConnection } from '@optiworld/shared';
import {
  LAB_FEATURE_LABELS,
  LAB_FEATURES,
  RETAILER_FEATURE_LABELS,
  RETAILER_FEATURES,
  WHOLESALER_FEATURE_LABELS,
  WHOLESALER_FEATURES,
} from '@optiworld/shared';

import { recentUtcRange } from '../../services/mobile-directory';
import { loadWholesalerRetailers } from '../../services/mobile-directory';
import {
  createStaff,
  createWholesalerBookAccount,
  loadBillPad,
  loadListingProfile,
  loadQuoteRequests,
  removeShopLogo,
  uploadShopLogo,
  loadShopAging,
  loadShopLedger,
  loadShopStock,
  loadStaff,
  loadWholesalerLedger,
  saveBillTerms,
  saveListingProfile,
  setConnectionVisibility,
  type StaffRow,
} from '../../services/feature-api';
import { mobileOrgType } from '../../services/shop-scope';
import { useSignedInUser } from '../../navigation/session';
import { BillLogoControls } from './BillLogo';
import { colors } from '../../theme/colors';
import { RecordCard, ShopIdentity } from '../../components/shared';
import { InfoCard, ScreenScaffold, StatTile } from '../shared/ScreenScaffold';

export { SalesReportScreen, SalesScreen } from './SalesBrowser';

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function LedgerScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const wholesaler = mobileOrgType() === 'WHOLESALER';
  const [tiles, setTiles] = useState<Array<{ label: string; value: string }>>([]);
  const [rows, setRows] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [paymentDays, setPaymentDays] = useState('30');
  const [opening, setOpening] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  function applyWholesaler(ledger: Awaited<ReturnType<typeof loadWholesalerLedger>>): void {
    setTiles([
      { label: 'Credit outstanding', value: `₨ ${ledger.creditOutstanding}` },
      { label: 'Retailers with dues', value: String(ledger.retailersWithDues) },
      { label: 'Overdue 30+', value: String(ledger.overdue30Plus) },
      { label: 'Overdue 60+', value: String(ledger.overdue60Plus) },
    ]);
    setRows(
      ledger.rows.map(
        (row) =>
          `${row.retailerName} · every ${row.paymentDays} days · due ₨ ${row.creditOutstanding} · ${row.source === 'MANUAL' ? 'In this book' : 'On OptiWorld'}`,
      ),
    );
  }
  useEffect(() => {
    const load = wholesaler
      ? loadWholesalerLedger().then(applyWholesaler)
      : Promise.all([loadShopLedger(), loadShopAging()]).then(([summary, aging]) => {
          setTiles([
            { label: 'Outstanding', value: `₨ ${summary.totalOutstanding}` },
            { label: 'Customers with dues', value: String(summary.customersWithDues) },
            { label: 'Overdue 30+', value: String(summary.overdue30Plus) },
            { label: 'Current bucket', value: `₨ ${aging.buckets.current}` },
          ]);
          setRows(
            summary.rows.map((row) => `${row.customerName} · ₨ ${row.total} · ${row.status}`),
          );
        });
    void load.catch((caught: unknown) =>
      setError(caught instanceof Error ? caught.message : 'The ledger could not be loaded'),
    );
  }, [wholesaler]);
  return (
    <ScreenScaffold title="Ledger" onBack={onBack}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.wrap}>
        {tiles.map((tile) => (
          <StatTile key={tile.label} label={tile.label} value={tile.value} />
        ))}
      </View>
      {rows.map((row) => (
        <InfoCard key={row} title={row} lines={[]} />
      ))}
      {wholesaler ? (
        <>
          <Text style={styles.note}>Add a retailer who is not on OptiWorld.</Text>
          <TextInput
            onChangeText={setName}
            placeholder="Retailer name"
            placeholderTextColor={colors.ink3}
            style={styles.input}
            value={name}
          />
          <TextInput
            keyboardType="number-pad"
            onChangeText={setPaymentDays}
            placeholder="Pays every (days)"
            placeholderTextColor={colors.ink3}
            style={styles.input}
            value={paymentDays}
          />
          <TextInput
            keyboardType="decimal-pad"
            onChangeText={setOpening}
            placeholder="Opening balance"
            placeholderTextColor={colors.ink3}
            style={styles.input}
            value={opening}
          />
          <Pressable
            accessibilityRole="button"
            style={styles.button}
            onPress={() => {
              void createWholesalerBookAccount({
                name: name.trim(),
                paymentDays: Number(paymentDays) || 30,
                openingBalance: opening.trim() || '0.00',
              })
                .then((ledger) => {
                  applyWholesaler(ledger);
                  setName('');
                  setOpening('');
                  setNotice('Retailer added.');
                })
                .catch((caught: unknown) =>
                  setNotice(
                    caught instanceof Error ? caught.message : 'The retailer could not be added',
                  ),
                );
            }}
          >
            <Text style={styles.buttonText}>Add retailer</Text>
          </Pressable>
          {notice ? <Text style={styles.note}>{notice}</Text> : null}
        </>
      ) : null}
    </ScreenScaffold>
  );
}

export function StockScreen({
  onBack,
  onOpen,
}: {
  onBack: () => void;
  onOpen: (batchId: string) => void;
}): React.ReactElement {
  const [rows, setRows] = useState<InventoryBatchRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      void loadShopStock()
        .then((list) => setRows(list.rows))
        .catch((caught: unknown) =>
          setError(caught instanceof Error ? caught.message : 'Stock could not be loaded'),
        );
    }, []),
  );
  return (
    <ScreenScaffold title="Shop stock" onBack={onBack}>
      <ShopIdentity />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {rows.map((row) => (
        <RecordCard
          key={row.id}
          badge={row.outOfStock ? 'Out of stock' : row.lowStock ? 'Low' : `${row.stockQty}`}
          lines={[
            `${row.priceCode} · ${rupee(row.salePrice)}`,
            ...(row.outOfStock ? [`Stock ${row.stockQty}`] : []),
          ]}
          onPress={() => onOpen(row.id)}
          title={row.productName}
          tone={row.outOfStock ? 'red' : row.lowStock ? 'amber' : 'teal'}
        />
      ))}
    </ScreenScaffold>
  );
}

export function BillPadScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const user = useSignedInUser();
  const canEditLogo =
    (user.orgType === 'RETAILER' && user.role === 'OWNER') ||
    (user.orgType === 'WHOLESALER' && user.role === 'ADMIN');
  const [terms, setTerms] = useState('');
  const [heading, setHeading] = useState('');
  const [shopName, setShopName] = useState('Shop');
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    void loadBillPad()
      .then((settings) => {
        setTerms(settings.billTerms);
        setHeading(settings.billHeading);
        setShopName(settings.billHeading.trim() || settings.businessName || 'Shop');
        setLogoPath(settings.billLogoUrl);
      })
      .catch((caught: unknown) =>
        setNotice(caught instanceof Error ? caught.message : 'Bill pad could not be loaded'),
      );
  }, []);
  return (
    <ScreenScaffold title="Bill pad" onBack={onBack}>
      <BillLogoControls
        canEdit={canEditLogo}
        logoPath={logoPath}
        shopName={shopName}
        onChange={setLogoPath}
      />
      <Text style={styles.note}>{heading || 'Terms print on every receipt.'}</Text>
      <TextInput
        multiline
        onChangeText={setTerms}
        style={styles.input}
        value={terms}
        placeholder="Terms and conditions"
        placeholderTextColor={colors.ink3}
      />
      <Pressable
        accessibilityRole="button"
        style={styles.button}
        onPress={() => {
          void saveBillTerms(terms)
            .then(() => setNotice('Terms saved.'))
            .catch((caught: unknown) =>
              setNotice(caught instanceof Error ? caught.message : 'Terms could not be saved'),
            );
        }}
      >
        <Text style={styles.buttonText}>Save terms</Text>
      </Pressable>
      {notice ? <Text style={styles.note}>{notice}</Text> : null}
    </ScreenScaffold>
  );
}

const FEATURES = {
  retailer: RETAILER_FEATURES.map((feature) => ({
    id: feature,
    label: RETAILER_FEATURE_LABELS[feature],
  })),
  wholesaler: WHOLESALER_FEATURES.map((feature) => ({
    id: feature,
    label: WHOLESALER_FEATURE_LABELS[feature],
  })),
  lab: LAB_FEATURES.map((feature) => ({ id: feature, label: LAB_FEATURE_LABELS[feature] })),
} as const;

export function TeamScreen({
  kind,
  onBack,
}: {
  kind: 'retailer' | 'wholesaler' | 'lab';
  onBack: () => void;
}): React.ReactElement {
  const [rows, setRows] = useState<StaffRow[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [features, setFeatures] = useState<string[]>(FEATURES[kind].map((feature) => feature.id));
  const [notice, setNotice] = useState<string | null>(null);

  function refresh(): void {
    void loadStaff(kind)
      .then(setRows)
      .catch((caught: unknown) =>
        setNotice(caught instanceof Error ? caught.message : 'Accounts could not be loaded'),
      );
  }

  useEffect(() => {
    refresh();
  }, [kind]);

  return (
    <ScreenScaffold title="Team" onBack={onBack}>
      {rows.map((member) => (
        <InfoCard
          key={member.id}
          title={`${member.name} · ${member.role}`}
          lines={[
            member.email,
            member.isActive ? 'Active' : 'Inactive',
            member.features.join(', '),
          ]}
        />
      ))}
      <Text style={styles.note}>New staff account. Admins keep every section.</Text>
      <TextInput
        onChangeText={setName}
        placeholder="Name"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={name}
      />
      <TextInput
        autoCapitalize="none"
        keyboardType="email-address"
        onChangeText={setEmail}
        placeholder="Email"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={email}
      />
      <TextInput
        onChangeText={setPassword}
        placeholder="Password"
        placeholderTextColor={colors.ink3}
        secureTextEntry
        style={styles.input}
        value={password}
      />
      <View style={styles.wrap}>
        {FEATURES[kind].map((feature) => {
          const on = features.includes(feature.id);
          return (
            <Pressable
              key={feature.id}
              accessibilityRole="button"
              onPress={() =>
                setFeatures((current) =>
                  on ? current.filter((item) => item !== feature.id) : [...current, feature.id],
                )
              }
              style={[styles.chip, on ? styles.chipOn : null]}
            >
              <Text style={styles.chipText}>{feature.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        style={styles.button}
        onPress={() => {
          void createStaff(kind, { name, email, password, features })
            .then(() => {
              setName('');
              setEmail('');
              setPassword('');
              setNotice('Account created.');
              refresh();
            })
            .catch((caught: unknown) =>
              setNotice(
                caught instanceof Error ? caught.message : 'The account could not be saved',
              ),
            );
        }}
      >
        <Text style={styles.buttonText}>Add account</Text>
      </Pressable>
      {notice ? <Text style={styles.note}>{notice}</Text> : null}
    </ScreenScaffold>
  );
}

export function PriceControlScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const [rows, setRows] = useState<WholesalerRetailerConnection[]>([]);
  const [quotes, setQuotes] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    void loadWholesalerRetailers()
      .then((lists) => setRows(lists.connected))
      .catch((caught: unknown) =>
        setNotice(caught instanceof Error ? caught.message : 'Retailers could not be loaded'),
      );
    void loadQuoteRequests()
      .then((items) =>
        setQuotes(
          items.map((item) => `${item.retailerName} · ${item.productName} × ${item.quantity}`),
        ),
      )
      .catch(() => setQuotes([]));
  }, []);
  return (
    <ScreenScaffold title="Price control" onBack={onBack}>
      {notice ? <Text style={styles.error}>{notice}</Text> : null}
      {quotes.map((quote) => (
        <InfoCard key={quote} title="Price on request" lines={[quote]} />
      ))}
      {rows.map((row) => (
        <View key={row.id} style={styles.card}>
          <Text style={styles.cardTitle}>{row.retailerName}</Text>
          <Text style={styles.note}>
            Now {row.visibilityMode.replaceAll('_', ' ').toLowerCase()}
          </Text>
          <View style={styles.wrap}>
            {(['FULL', 'PRICES_HIDDEN', 'CATALOG_HIDDEN'] as const).map((mode) => (
              <Pressable
                key={mode}
                accessibilityRole="button"
                style={styles.chip}
                onPress={() => {
                  void setConnectionVisibility(row.id, mode)
                    .then(() =>
                      setRows((current) =>
                        current.map((item) =>
                          item.id === row.id ? { ...item, visibilityMode: mode } : item,
                        ),
                      ),
                    )
                    .catch((caught: unknown) =>
                      setNotice(
                        caught instanceof Error ? caught.message : 'Visibility could not be saved',
                      ),
                    );
                }}
              >
                <Text style={styles.chipText}>
                  {mode === 'FULL'
                    ? 'Full'
                    : mode === 'PRICES_HIDDEN'
                      ? 'Hide prices'
                      : 'Hide catalog'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </ScreenScaffold>
  );
}

export function ListingScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const user = useSignedInUser();
  const canEdit = user.role === 'ADMIN';
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [listingProfileNotes, setListingProfileNotes] = useState('');
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    void loadListingProfile()
      .then((profile) => {
        setBusinessName(profile.businessName);
        setCity(profile.city ?? '');
        setPhone(profile.phone ?? '');
        setWhatsappNumber(profile.whatsappNumber ?? '');
        setListingProfileNotes(profile.listingProfileNotes ?? '');
        setLogoPath(profile.logoUrl);
      })
      .catch((caught: unknown) =>
        setNotice(caught instanceof Error ? caught.message : 'The listing could not be loaded'),
      );
  }, []);
  return (
    <ScreenScaffold title="Listing profile" onBack={onBack}>
      <BillLogoControls
        canEdit={canEdit}
        help="PNG, JPG, or WebP, under 1 MB. It appears beside the shop name."
        logoPath={logoPath}
        offerBillPad
        shopName={businessName || 'Shop'}
        uploadImage={async (image, useForBillPad) => {
          const result = await uploadShopLogo(image, useForBillPad);
          setNotice(
            useForBillPad ? 'Shop logo saved and copied to the bill pad.' : 'Shop logo saved.',
          );
          return result.logoUrl;
        }}
        removeImage={async () => {
          const result = await removeShopLogo();
          setNotice('Shop logo removed.');
          return result.logoUrl;
        }}
        onChange={setLogoPath}
      />
      <TextInput
        onChangeText={setBusinessName}
        placeholder="Business name"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={businessName}
      />
      <TextInput
        onChangeText={setCity}
        placeholder="City"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={city}
      />
      <TextInput
        onChangeText={setPhone}
        placeholder="Phone"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={phone}
      />
      <TextInput
        onChangeText={setWhatsappNumber}
        placeholder="WhatsApp"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={whatsappNumber}
      />
      <TextInput
        multiline
        onChangeText={setListingProfileNotes}
        placeholder="About this wholesaler"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={listingProfileNotes}
      />
      <Pressable
        accessibilityRole="button"
        style={styles.button}
        onPress={() => {
          void saveListingProfile({
            businessName,
            city,
            phone,
            whatsappNumber,
            listingProfileNotes,
          })
            .then(() => setNotice('Listing saved.'))
            .catch((caught: unknown) =>
              setNotice(
                caught instanceof Error ? caught.message : 'The listing could not be saved',
              ),
            );
        }}
      >
        <Text style={styles.buttonText}>Save listing</Text>
      </Pressable>
      {notice ? <Text style={styles.note}>{notice}</Text> : null}
    </ScreenScaffold>
  );
}

export function LabHomeScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const [tiles, setTiles] = useState<Array<{ label: string; value: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const range = recentUtcRange(30);
    void Promise.all([
      import('../../services/feature-api').then((api) => api.loadLabBoard()),
      import('../../services/feature-api').then((api) => api.loadLabIncome(range.from, range.to)),
    ])
      .then(([board, income]) => {
        setTiles([
          { label: 'Submitted', value: String(board.pending) },
          { label: 'In the workshop', value: String(board.active) },
          { label: 'Ready or sent', value: String(board.ready) },
          { label: 'Income', value: `₨ ${income.summary.income}` },
          { label: 'Collected', value: `₨ ${income.summary.collected}` },
          { label: 'Outstanding', value: `₨ ${income.summary.outstanding}` },
        ]);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'The workshop could not be loaded'),
      );
  }, []);
  return (
    <ScreenScaffold title="Workshop" onBack={onBack}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.wrap}>
        {tiles.map((tile) => (
          <StatTile key={tile.label} label={tile.label} value={tile.value} />
        ))}
      </View>
    </ScreenScaffold>
  );
}

export function BillsScreen({
  kind,
  onBack,
}: {
  kind: 'retailer' | 'lab';
  onBack: () => void;
}): React.ReactElement {
  const [rows, setRows] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const load =
      kind === 'lab'
        ? import('../../services/feature-api').then((api) => api.loadLabBills())
        : import('../../services/feature-api').then((api) => api.loadRetailerLabBills());
    void load
      .then((bills) =>
        setRows(
          bills.map(
            (bill) =>
              `${bill.referenceNumber} · ${bill.patientName} · ${bill.status} · ₨ ${bill.total}`,
          ),
        ),
      )
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Bills could not be loaded'),
      );
  }, [kind]);
  return (
    <ScreenScaffold title="Lab bills" onBack={onBack}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {rows.map((row) => (
        <InfoCard key={row} title={row} lines={[]} />
      ))}
    </ScreenScaffold>
  );
}

export function ServicesScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const [rows, setRows] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void import('../../services/feature-api')
      .then((api) => api.loadLabServices())
      .then((services) =>
        setRows(
          services.map(
            (service) => `${service.name} · ₨ ${service.price}${service.isActive ? '' : ' · off'}`,
          ),
        ),
      )
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Services could not be loaded'),
      );
  }, []);
  return (
    <ScreenScaffold title="Services" onBack={onBack}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {rows.map((row) => (
        <InfoCard key={row} title={row} lines={[]} />
      ))}
    </ScreenScaffold>
  );
}

export function DeliveriesScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const [ready, setReady] = useState<Array<{ id: string; label: string }>>([]);
  const [done, setDone] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  function refresh(): void {
    void import('../../services/feature-api')
      .then((api) => api.loadDeliveries())
      .then((list) => {
        setReady(
          list.ready.map((row) => ({
            id: row.id,
            label: `#${row.invoiceNumber} ${row.customerName} · ${row.address}`,
          })),
        );
        setDone(list.delivered.map((row) => `#${row.invoiceNumber} ${row.customerName}`));
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Deliveries could not be loaded'),
      );
  }
  useEffect(() => {
    refresh();
  }, []);
  return (
    <ScreenScaffold title="Deliveries" onBack={onBack}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {ready.map((row) => (
        <View key={row.id} style={styles.card}>
          <Text style={styles.cardTitle}>{row.label}</Text>
          <Pressable
            accessibilityRole="button"
            style={styles.button}
            onPress={() => {
              void import('../../services/feature-api')
                .then((api) => api.markDelivered(row.id))
                .then(refresh)
                .catch((caught: unknown) =>
                  setError(caught instanceof Error ? caught.message : 'Could not mark delivered'),
                );
            }}
          >
            <Text style={styles.buttonText}>Mark delivered</Text>
          </Pressable>
        </View>
      ))}
      {done.map((row) => (
        <InfoCard key={row} title={row} lines={['Delivered']} />
      ))}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { color: colors.ink2, fontSize: 14 },
  error: { color: colors.red, fontSize: 14 },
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
  button: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  chip: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 12,
  },
  chipOn: { backgroundColor: colors.blueSoft, borderColor: colors.blue },
  chipText: { color: colors.ink, fontSize: 13 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  cardTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
});
