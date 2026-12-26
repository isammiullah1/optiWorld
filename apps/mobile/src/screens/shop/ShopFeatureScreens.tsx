import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { DeliveryRow, InventoryBatchRecord } from '@optiworld/shared';
import type { WholesalerRetailerConnection } from '@optiworld/shared';
import {
  CreateRetailerStaffSchema,
  CreateWholesalerBookAccountSchema,
  JOB_STATUS_LABEL,
  LAB_FEATURE_LABELS,
  LAB_FEATURES,
  RETAILER_FEATURE_LABELS,
  RETAILER_FEATURES,
  UpdateRetailerSettingsSchema,
  UpdateWholesalerListingProfileSchema,
  WHOLESALER_FEATURE_LABELS,
  WHOLESALER_FEATURES,
} from '@optiworld/shared';
import { issuesFromZod } from '../../utils/field-issues';
import { ShopPhoneField } from '../../components/shared';

import { loadOrgAlerts } from '../../services/alerts';
import { loadLaboratoryJobs } from '../../services/laboratory-jobs';
import { recentUtcRange } from '../../services/mobile-directory';
import { loadWholesalerRetailers } from '../../services/mobile-directory';
import {
  createStaff,
  createWholesalerBookAccount,
  loadBillPad,
  loadAllowedFeatures,
  loadLabIncome,
  loadLabServices,
  saveLabService,
  loadListingProfile,
  loadOrgIdentity,
  loadQuoteRequests,
  removeShopLogo,
  uploadShopLogo,
  loadShopAging,
  loadShopLedger,
  loadShopStock,
  loadStaff,
  loadWholesalerLedger,
  saveShopSettings,
  saveListingProfile,
  setConnectionVisibility,
  type StaffRow,
} from '../../services/feature-api';
import { mobileOrgType } from '../../services/shop-scope';
import { useSignedInUser } from '../../navigation/session';
import { BillLogoControls } from './BillLogo';
import { colors } from '../../theme/colors';
import { RecordCard, ShopIdentity } from '../../components/shared';
import { GlassCard } from '../../components/shared/PastelGlass';
import { glass } from '../../theme/glass';
import { InfoCard, ScreenScaffold, StatTile } from '../shared/ScreenScaffold';
import { AddLabJobForm } from '../laboratory/AddLabJobForm';
import { LabBillList } from './LabBillList';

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
  const [bookIssues, setBookIssues] = useState<Record<string, string>>({});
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
            maxLength={160}
            onChangeText={setName}
            placeholder="Retailer name"
            placeholderTextColor={colors.ink3}
            style={[styles.input, bookIssues.name ? styles.inputBad : null]}
            value={name}
          />
          {bookIssues.name ? <Text style={styles.error}>{bookIssues.name}</Text> : null}
          <TextInput
            keyboardType="number-pad"
            onChangeText={setPaymentDays}
            placeholder="Pays every (days)"
            placeholderTextColor={colors.ink3}
            style={[styles.input, bookIssues.paymentDays ? styles.inputBad : null]}
            value={paymentDays}
          />
          {bookIssues.paymentDays ? (
            <Text style={styles.error}>{bookIssues.paymentDays}</Text>
          ) : null}
          <TextInput
            keyboardType="decimal-pad"
            onChangeText={setOpening}
            placeholder="Opening balance"
            placeholderTextColor={colors.ink3}
            style={[styles.input, bookIssues.openingBalance ? styles.inputBad : null]}
            value={opening}
          />
          {bookIssues.openingBalance ? (
            <Text style={styles.error}>{bookIssues.openingBalance}</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            style={styles.button}
            onPress={() => {
              const parsed = CreateWholesalerBookAccountSchema.safeParse({
                name: name.trim(),
                paymentDays,
                openingBalance: opening.trim() || '0.00',
              });
              if (!parsed.success) {
                setBookIssues(issuesFromZod(parsed.error));
                return;
              }
              setBookIssues({});
              void createWholesalerBookAccount(parsed.data)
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
  const [tagline, setTagline] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [shopName, setShopName] = useState('Shop');
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [padIssues, setPadIssues] = useState<Record<string, string>>({});
  useEffect(() => {
    void loadBillPad()
      .then((settings) => {
        setTerms(settings.billTerms);
        setHeading(settings.billHeading);
        setTagline(settings.billTagline);
        setPhone(settings.phone ?? '');
        setCity(settings.city ?? '');
        setAddress(settings.address ?? '');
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
      <Text style={styles.note}>
        The name, tagline, and contact lines at the top of every bill.
      </Text>
      <TextInput
        editable={canEditLogo}
        maxLength={120}
        onChangeText={setHeading}
        placeholder="Header name"
        placeholderTextColor={colors.ink3}
        style={[styles.input, padIssues.billHeading ? styles.inputBad : null]}
        value={heading}
      />
      {padIssues.billHeading ? <Text style={styles.error}>{padIssues.billHeading}</Text> : null}
      <TextInput
        editable={canEditLogo}
        maxLength={160}
        onChangeText={setTagline}
        placeholder="Tagline"
        placeholderTextColor={colors.ink3}
        style={[styles.input, padIssues.billTagline ? styles.inputBad : null]}
        value={tagline}
      />
      {padIssues.billTagline ? <Text style={styles.error}>{padIssues.billTagline}</Text> : null}
      <TextInput
        editable={canEditLogo}
        maxLength={40}
        onChangeText={setPhone}
        placeholder="Phone"
        placeholderTextColor={colors.ink3}
        style={[styles.input, padIssues.phone ? styles.inputBad : null]}
        value={phone}
      />
      {padIssues.phone ? <Text style={styles.error}>{padIssues.phone}</Text> : null}
      <TextInput
        editable={canEditLogo}
        maxLength={80}
        onChangeText={setCity}
        placeholder="City"
        placeholderTextColor={colors.ink3}
        style={[styles.input, padIssues.city ? styles.inputBad : null]}
        value={city}
      />
      {padIssues.city ? <Text style={styles.error}>{padIssues.city}</Text> : null}
      <TextInput
        editable={canEditLogo}
        maxLength={500}
        onChangeText={setAddress}
        placeholder="Address"
        placeholderTextColor={colors.ink3}
        style={[styles.input, padIssues.address ? styles.inputBad : null]}
        value={address}
      />
      {padIssues.address ? <Text style={styles.error}>{padIssues.address}</Text> : null}
      <TextInput
        editable={canEditLogo}
        maxLength={2000}
        multiline
        onChangeText={setTerms}
        style={[styles.input, padIssues.billTerms ? styles.inputBad : null]}
        value={terms}
        placeholder="Terms and conditions"
        placeholderTextColor={colors.ink3}
      />
      {padIssues.billTerms ? <Text style={styles.error}>{padIssues.billTerms}</Text> : null}
      {canEditLogo ? (
        <Pressable
          accessibilityRole="button"
          style={styles.button}
          onPress={() => {
            const parsed = UpdateRetailerSettingsSchema.safeParse({
              billHeading: heading,
              billTagline: tagline,
              billTerms: terms,
              phone,
              city,
              address,
            });
            if (!parsed.success) {
              setPadIssues(issuesFromZod(parsed.error));
              setNotice(null);
              return;
            }
            setPadIssues({});
            void saveShopSettings(parsed.data)
              .then(() =>
                setNotice(
                  'Bill pad saved. New bills, printed receipts, and WhatsApp receipts use this.',
                ),
              )
              .catch((caught: unknown) =>
                setNotice(
                  caught instanceof Error ? caught.message : 'The bill pad could not be saved',
                ),
              );
          }}
        >
          <Text style={styles.buttonText}>Save bill pad</Text>
        </Pressable>
      ) : null}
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
  const [staffIssues, setStaffIssues] = useState<Record<string, string>>({});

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
        maxLength={120}
        onChangeText={setName}
        placeholder="Name"
        placeholderTextColor={colors.ink3}
        style={[styles.input, staffIssues.name ? styles.inputBad : null]}
        value={name}
      />
      {staffIssues.name ? <Text style={styles.error}>{staffIssues.name}</Text> : null}
      <TextInput
        autoCapitalize="none"
        keyboardType="email-address"
        onChangeText={setEmail}
        placeholder="Email"
        placeholderTextColor={colors.ink3}
        style={[styles.input, staffIssues.email ? styles.inputBad : null]}
        value={email}
      />
      {staffIssues.email ? <Text style={styles.error}>{staffIssues.email}</Text> : null}
      <TextInput
        onChangeText={setPassword}
        placeholder="Password"
        placeholderTextColor={colors.ink3}
        secureTextEntry
        style={[styles.input, staffIssues.password ? styles.inputBad : null]}
        value={password}
      />
      {staffIssues.password ? <Text style={styles.error}>{staffIssues.password}</Text> : null}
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
          const parsed = CreateRetailerStaffSchema.pick({
            name: true,
            email: true,
            password: true,
          }).safeParse({
            name,
            email,
            password,
          });
          if (!parsed.success) {
            setStaffIssues(issuesFromZod(parsed.error));
            return;
          }
          setStaffIssues({});
          void createStaff(kind, {
            name: parsed.data.name,
            email: parsed.data.email,
            password: parsed.data.password,
            features,
          })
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
  const [listingIssues, setListingIssues] = useState<Record<string, string>>({});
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
        maxLength={160}
        onChangeText={setBusinessName}
        placeholder="Business name"
        placeholderTextColor={colors.ink3}
        style={[styles.input, listingIssues.businessName ? styles.inputBad : null]}
        value={businessName}
      />
      {listingIssues.businessName ? (
        <Text style={styles.error}>{listingIssues.businessName}</Text>
      ) : null}
      <TextInput
        maxLength={80}
        onChangeText={setCity}
        placeholder="City"
        placeholderTextColor={colors.ink3}
        style={[styles.input, listingIssues.city ? styles.inputBad : null]}
        value={city}
      />
      {listingIssues.city ? <Text style={styles.error}>{listingIssues.city}</Text> : null}
      <TextInput
        maxLength={30}
        onChangeText={setPhone}
        placeholder="Phone"
        placeholderTextColor={colors.ink3}
        style={[styles.input, listingIssues.phone ? styles.inputBad : null]}
        value={phone}
      />
      {listingIssues.phone ? <Text style={styles.error}>{listingIssues.phone}</Text> : null}
      <ShopPhoneField
        label="WhatsApp number"
        accessibilityLabel="WhatsApp number"
        editable={canEdit}
        value={whatsappNumber}
        error={listingIssues.whatsappNumber}
        onChange={setWhatsappNumber}
      />
      <TextInput
        maxLength={1000}
        multiline
        onChangeText={setListingProfileNotes}
        placeholder="About this wholesaler"
        placeholderTextColor={colors.ink3}
        style={[styles.input, listingIssues.listingProfileNotes ? styles.inputBad : null]}
        value={listingProfileNotes}
      />
      {listingIssues.listingProfileNotes ? (
        <Text style={styles.error}>{listingIssues.listingProfileNotes}</Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        style={styles.button}
        onPress={() => {
          const parsed = UpdateWholesalerListingProfileSchema.safeParse({
            businessName,
            city,
            phone,
            whatsappNumber,
            listingProfileNotes,
          });
          if (!parsed.success) {
            setListingIssues(issuesFromZod(parsed.error));
            return;
          }
          setListingIssues({});
          void saveListingProfile(parsed.data)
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

export function LabHomeScreen({
  onBack,
  onOpenJobs,
  onOpenAlerts,
}: {
  onBack?: () => void;
  onOpenJobs?: () => void;
  onOpenAlerts?: () => void;
}): React.ReactElement {
  const [name, setName] = useState('Laboratory');
  const [jobs, setJobs] = useState<import('@optiworld/shared').LabKanbanCard[] | null>(null);
  const [notices, setNotices] = useState<import('@optiworld/shared').RetailerAlert[] | null>(null);
  const [income, setIncome] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canAdd, setCanAdd] = useState(false);
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    void loadAllowedFeatures()
      .then((features) => setCanAdd(features.includes('jobs')))
      .catch(() => setCanAdd(false));
  }, []);
  useEffect(() => {
    const range = recentUtcRange(30);
    void Promise.all([loadLaboratoryJobs(), loadOrgAlerts(), loadOrgIdentity()])
      .then(([board, alerts, identity]) => {
        setJobs(board.jobs);
        setNotices(alerts);
        setName(identity.name);
        setError(null);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'The dashboard could not be loaded'),
      );
    void loadLabIncome(range.from, range.to)
      .then((money) => setIncome(money.summary.income))
      .catch(() => undefined);
  }, [refreshKey]);
  if (adding) {
    return (
      <AddLabJobForm
        onClose={() => setAdding(false)}
        onCreated={(reference) => {
          setCreated(`Job ${reference} added.`);
          setAdding(false);
          setRefreshKey((value) => value + 1);
        }}
      />
    );
  }
  const active = (jobs ?? []).filter(
    (job) =>
      job.status !== 'DISPATCHED' &&
      job.status !== 'CANCELLED' &&
      job.status !== 'REJECTED' &&
      job.status !== 'OUTSOURCED',
  );
  const stages = [
    { label: 'Submitted', count: (jobs ?? []).filter((job) => job.status === 'SUBMITTED').length },
    {
      label: 'In progress',
      count: (jobs ?? []).filter((job) =>
        ['CONFIRMED', 'RECEIVED', 'CUTTING', 'FITTING', 'QC'].includes(job.status),
      ).length,
    },
    { label: 'Ready', count: (jobs ?? []).filter((job) => job.status === 'READY').length },
  ];
  const unread = notices?.filter((notice) => !notice.isRead).length ?? 0;
  return (
    <ScreenScaffold glassLook title={name} onBack={onBack} icon="dashboard">
      <Text style={styles.note}>Jobs in progress and notices from connected shops.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {created ? <Text style={styles.note}>{created}</Text> : null}
      {canAdd ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAdding(true)}
          style={[styles.button, styles.buttonGlass]}
        >
          <Text style={styles.buttonText}>Add New Job</Text>
        </Pressable>
      ) : null}
      <View style={styles.wrap}>
        {stages.map((stage) => (
          <GlassCard key={stage.label} strong style={styles.labTile}>
            <Text style={styles.labValue}>{stage.count}</Text>
            <Text style={styles.labLabel}>{stage.label}</Text>
          </GlassCard>
        ))}
        {income !== null ? (
          <GlassCard strong style={styles.labTile}>
            <Text style={styles.labValue}>{`₨ ${income}`}</Text>
            <Text style={styles.labLabel}>Income, 30 days</Text>
          </GlassCard>
        ) : null}
      </View>
      {onOpenJobs ? (
        <Pressable
          accessibilityRole="button"
          onPress={onOpenJobs}
          style={[styles.button, styles.buttonGlass]}
        >
          <Text style={styles.buttonText}>Open job board</Text>
        </Pressable>
      ) : null}
      <Text style={styles.section}>Active jobs</Text>
      {jobs === null && !error ? <Text style={styles.note}>Loading jobs…</Text> : null}
      {jobs && active.length === 0 ? (
        <Text style={styles.note}>No jobs are in progress.</Text>
      ) : null}
      {active.map((job) => (
        <Pressable
          key={job.id}
          accessibilityRole="button"
          onPress={onOpenJobs}
          style={styles.labCard}
        >
          <Text style={styles.cardTitle}>{job.referenceNumber}</Text>
          <Text style={styles.note}>{job.patientName}</Text>
          <Text style={styles.note}>{job.retailerName ?? 'Walk-in'}</Text>
          <Text style={styles.labBadge}>
            {job.isUrgent ? 'Urgent' : JOB_STATUS_LABEL[job.status]}
          </Text>
        </Pressable>
      ))}
      <Text style={styles.section}>Notifications</Text>
      {onOpenAlerts ? (
        <Pressable
          accessibilityRole="button"
          onPress={onOpenAlerts}
          style={[styles.button, styles.buttonGlass]}
        >
          <Text style={styles.buttonText}>{unread > 0 ? `${unread} unread` : 'View all'}</Text>
        </Pressable>
      ) : null}
      {(notices ?? []).slice(0, 6).map((notice) => (
        <View key={notice.id} style={styles.labCard}>
          <Text style={styles.cardTitle}>{notice.title}</Text>
          <Text style={styles.note}>{notice.body}</Text>
        </View>
      ))}
    </ScreenScaffold>
  );
}

export function BillsScreen({
  kind,
  onBack,
  canExport = false,
}: {
  kind: 'retailer' | 'lab';
  onBack: () => void;
  canExport?: boolean;
}): React.ReactElement {
  return <LabBillList canExport={canExport} kind={kind} onBack={onBack} />;
}

export function ServicesScreen({
  onBack,
  canEdit,
}: {
  onBack: () => void;
  canEdit: boolean;
}): React.ReactElement {
  const [rows, setRows] = useState<import('@optiworld/shared').LabServiceRow[] | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    void loadLabServices()
      .then((services) => {
        setRows(services);
        setError(null);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Services could not be loaded'),
      );
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return (
    <ScreenScaffold title="Our services" onBack={onBack}>
      <Text style={styles.note}>
        These prices are what a connected shop is charged. Turn a service off to hide it.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {(rows ?? []).map((row) => (
        <LabServiceEditor
          key={row.id}
          canEdit={canEdit}
          row={row}
          onSaved={reload}
          onError={setError}
        />
      ))}
      {canEdit ? (
        <>
          <TextInput
            accessibilityLabel="New service"
            onChangeText={(value) => {
              setName(value);
              setNameError(null);
            }}
            placeholder="New service"
            placeholderTextColor={colors.ink3}
            style={[styles.input, nameError ? styles.inputBad : null]}
            value={name}
          />
          {nameError ? <Text style={styles.error}>{nameError}</Text> : null}
          <TextInput
            accessibilityLabel="New service price"
            keyboardType="decimal-pad"
            onChangeText={(value) => {
              setPrice(value);
              setPriceError(null);
            }}
            placeholder="Price"
            placeholderTextColor={colors.ink3}
            style={[styles.input, priceError ? styles.inputBad : null]}
            value={price}
          />
          {priceError ? <Text style={styles.error}>{priceError}</Text> : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (name.trim().length === 0 || !/^\d{1,10}(\.\d{1,2})?$/.test(price.trim())) {
                setNameError(name.trim().length === 0 ? 'Enter a service name and a price.' : null);
                setPriceError(
                  !/^\d{1,10}(\.\d{1,2})?$/.test(price.trim())
                    ? 'Enter a service name and a price.'
                    : null,
                );
                setError('Enter a service name and a price.');
                return;
              }
              void saveLabService(null, { name: name.trim(), price: price.trim(), isActive: true })
                .then(() => {
                  setName('');
                  setPrice('');
                  reload();
                })
                .catch((caught: unknown) =>
                  setError(
                    caught instanceof Error ? caught.message : 'The service could not be added.',
                  ),
                );
            }}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Add service</Text>
          </Pressable>
        </>
      ) : (
        <Text style={styles.note}>A laboratory admin edits these prices.</Text>
      )}
    </ScreenScaffold>
  );
}

function LabServiceEditor({
  row,
  canEdit,
  onSaved,
  onError,
}: {
  row: import('@optiworld/shared').LabServiceRow;
  canEdit: boolean;
  onSaved: () => void;
  onError: (message: string) => void;
}): React.ReactElement {
  const [price, setPrice] = useState(row.price);
  const [priceError, setPriceError] = useState<string | null>(null);
  return (
    <View style={styles.card}>
      <Text style={styles.section}>{row.name}</Text>
      <TextInput
        accessibilityLabel={`${row.name} price`}
        editable={canEdit}
        keyboardType="decimal-pad"
        onChangeText={(value) => {
          setPrice(value);
          setPriceError(null);
        }}
        onBlur={() => {
          if (!canEdit || price === row.price) {
            return;
          }
          if (!/^\d{1,10}(\.\d{1,2})?$/.test(price.trim())) {
            setPriceError('Enter a service name and a price.');
            return;
          }
          setPriceError(null);
          void saveLabService(row.id, {
            name: row.name,
            price: price.trim(),
            isActive: row.isActive,
          })
            .then(onSaved)
            .catch((caught: unknown) =>
              onError(caught instanceof Error ? caught.message : 'The price could not be saved.'),
            );
        }}
        style={[styles.input, priceError ? styles.inputBad : null]}
        value={price}
      />
      {priceError ? <Text style={styles.error}>{priceError}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={!canEdit}
        onPress={() => {
          void saveLabService(row.id, { name: row.name, price, isActive: !row.isActive })
            .then(onSaved)
            .catch((caught: unknown) =>
              onError(
                caught instanceof Error ? caught.message : 'The service could not be updated.',
              ),
            );
        }}
        style={styles.chip}
      >
        <Text style={styles.chipText}>{row.isActive ? 'Offered' : 'Hidden'}</Text>
      </Pressable>
    </View>
  );
}

export function DeliveriesScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const [ready, setReady] = useState<DeliveryRow[]>([]);
  const [done, setDone] = useState<DeliveryRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  function refresh(): void {
    void import('../../services/feature-api')
      .then((api) => api.loadDeliveries())
      .then((list) => {
        setReady(list.ready);
        setDone(list.delivered);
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
          <Text style={styles.cardTitle}>
            #{row.invoiceNumber} {row.customerName} · {row.address}
          </Text>
          <DeliveryStatusMark delivered={Boolean(row.deliveredAt)} />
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
        <View key={row.id} style={styles.card}>
          <Text style={styles.cardTitle}>
            #{row.invoiceNumber} {row.customerName}
          </Text>
          <DeliveryStatusMark delivered={Boolean(row.deliveredAt)} />
        </View>
      ))}
    </ScreenScaffold>
  );
}

function DeliveryStatusMark({ delivered }: { delivered: boolean }): React.ReactElement {
  const label = delivered ? 'Delivered' : 'In process';
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[styles.statusPill, delivered ? styles.statusPillDelivered : styles.statusPillProcess]}
    >
      <View
        style={[styles.statusDot, delivered ? styles.statusDotDelivered : styles.statusDotProcess]}
      />
      <Text
        style={[
          styles.statusText,
          delivered ? styles.statusTextDelivered : styles.statusTextProcess,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { color: colors.ink2, fontSize: 14 },
  section: { color: colors.ink, fontSize: 16, fontWeight: '700', marginTop: 8 },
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
  inputBad: { borderColor: colors.red },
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
    minHeight: 44,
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
  buttonGlass: { borderRadius: 18 },
  labTile: { flexBasis: '46%', flexGrow: 1, minHeight: 72, padding: 12 },
  labValue: { color: colors.navy, fontSize: 20, fontWeight: '700' },
  labLabel: { color: colors.ink2, fontSize: 13, marginTop: 4 },
  labCard: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
  labBadge: { color: colors.navy, fontSize: 13, fontWeight: '600', marginTop: 4 },
  statusPill: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusPillDelivered: { backgroundColor: colors.tealSoft },
  statusPillProcess: { backgroundColor: colors.redSoft },
  statusDot: { borderRadius: 4, height: 8, width: 8 },
  statusDotDelivered: { backgroundColor: colors.teal },
  statusDotProcess: { backgroundColor: colors.red },
  statusText: { fontSize: 13, fontWeight: '600' },
  statusTextDelivered: { color: colors.teal },
  statusTextProcess: { color: colors.red },
});
