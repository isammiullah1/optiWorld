import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { SalesReport } from '@optiworld/shared';

import { safeSameSaleDay, saleDateLabel } from '../../services/sale-day';

import { RecordCard, ShopIdentity } from '../../components/shared';
import { recentUtcRange } from '../../services/mobile-directory';
import { loadShopSales } from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { ScreenScaffold, StatTile } from '../shared/ScreenScaffold';

type Sale = SalesReport['invoices'][number];
type PaymentFilter = '' | 'CASH' | 'CREDIT';
type GenderFilter = '' | 'MALE' | 'FEMALE' | 'OTHER';

export function SalesScreen({
  onBack,
  onOpenInvoice,
  canEdit,
}: {
  onBack: () => void;
  onOpenInvoice: (invoiceId: string) => void;
  canEdit: boolean;
}): React.ReactElement {
  const initial = recentUtcRange(30);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [draftFrom, setDraftFrom] = useState(initial.from);
  const [draftTo, setDraftTo] = useState(initial.to);
  const [query, setQuery] = useState('');
  const [payment, setPayment] = useState<PaymentFilter>('');
  const [gender, setGender] = useState<GenderFilter>('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [report, setReport] = useState<SalesReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReport(null);
    void loadShopSales(from, to)
      .then((next) => {
        setReport(next);
        setError(null);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Sales could not be loaded'),
      );
  }, [from, to]);

  const rows = useMemo(() => {
    const list = (report?.invoices ?? []).filter((invoice) => invoice.removed === showDeleted);
    return list
      .filter((invoice) => matches(invoice, { query, payment, gender, minAmount, maxAmount }))
      .slice()
      .sort((left, right) => right.issuedAt.localeCompare(left.issuedAt));
  }, [gender, maxAmount, minAmount, payment, query, report, showDeleted]);

  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pageCount);
  const visible = rows.slice((current - 1) * pageSize, current * pageSize);

  return (
    <ScreenScaffold title="Sales" onBack={onBack}>
      <ShopIdentity />
      <TextInput
        accessibilityLabel="Search sales"
        onChangeText={(value) => {
          setQuery(value);
          setPage(1);
        }}
        placeholder="Name, invoice number, or product"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={query}
      />
      <View style={styles.row}>
        <DateField label="From" onChange={setDraftFrom} value={draftFrom} />
        <DateField label="To" onChange={setDraftTo} value={draftTo} />
      </View>
      <Pressable
        accessibilityRole="button"
        style={styles.apply}
        onPress={() => {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(draftFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(draftTo)) {
            setError('Use dates as YYYY-MM-DD.');
            return;
          }
          if (draftFrom > draftTo) {
            setError('The start date must be on or before the end date.');
            return;
          }
          setError(null);
          setPage(1);
          setFrom(draftFrom);
          setTo(draftTo);
        }}
      >
        <Text style={styles.applyText}>Apply dates</Text>
      </Pressable>
      <ChipRow
        label="Payment"
        options={[
          { id: '', label: 'All bills' },
          { id: 'CASH', label: 'Cash' },
          { id: 'CREDIT', label: 'Credit' },
        ]}
        value={payment}
        onChange={(value) => {
          setPayment(value as PaymentFilter);
          setPage(1);
        }}
      />
      <ChipRow
        label="Customer"
        options={[
          { id: '', label: 'Anyone' },
          { id: 'MALE', label: 'Male' },
          { id: 'FEMALE', label: 'Female' },
          { id: 'OTHER', label: 'Other' },
        ]}
        value={gender}
        onChange={(value) => {
          setGender(value as GenderFilter);
          setPage(1);
        }}
      />
      <View style={styles.row}>
        <TextInput
          keyboardType="decimal-pad"
          onChangeText={(value) => {
            setMinAmount(value);
            setPage(1);
          }}
          placeholder="Amount from"
          placeholderTextColor={colors.ink3}
          style={[styles.input, styles.grow]}
          value={minAmount}
        />
        <TextInput
          keyboardType="decimal-pad"
          onChangeText={(value) => {
            setMaxAmount(value);
            setPage(1);
          }}
          placeholder="Amount up to"
          placeholderTextColor={colors.ink3}
          style={[styles.input, styles.grow]}
          value={maxAmount}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setShowDeleted((current) => !current);
          setPage(1);
        }}
        style={[styles.chip, showDeleted ? styles.chipOn : null]}
      >
        <Text style={showDeleted ? styles.chipOnText : styles.chipText}>Deleted bills</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {visible.map((invoice) => (
        <RecordCard
          key={invoice.id}
          badge={invoice.cancelled || invoice.removed ? 'Removed' : invoice.status}
          lines={[
            saleDateLabel(invoice.issuedAt),
            `${invoice.paymentType} · ${rupee(invoice.total)}`,
            invoice.products.join(', ') || 'No products',
            invoice.outstanding !== '0.00' ? `Outstanding ${rupee(invoice.outstanding)}` : 'Paid',
          ]}
          onPress={() => onOpenInvoice(invoice.id)}
          title={`#${invoice.invoiceNumber} · ${invoice.customerName}`}
          tone={invoice.paymentType === 'CREDIT' ? 'amber' : 'teal'}
        >
          {canEdit && safeSameSaleDay(invoice.issuedAt) && !invoice.removed ? (
            <Text style={styles.hint}>Open to edit this sale</Text>
          ) : (
            <Text style={styles.hint}>Open the sale</Text>
          )}
        </RecordCard>
      ))}
      <View style={styles.pager}>
        <Pressable
          accessibilityRole="button"
          disabled={current <= 1}
          onPress={() => setPage(current - 1)}
          style={styles.chip}
        >
          <Text style={styles.chipText}>Previous</Text>
        </Pressable>
        <Text style={styles.hint}>
          {visible.length} of {rows.length}
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={current >= pageCount}
          onPress={() => setPage(current + 1)}
          style={styles.chip}
        >
          <Text style={styles.chipText}>Next</Text>
        </Pressable>
      </View>
    </ScreenScaffold>
  );
}

export function SalesReportScreen({
  onBack,
  title = 'Reports',
}: {
  onBack: () => void;
  title?: string;
}): React.ReactElement {
  const initial = recentUtcRange(30);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [draftFrom, setDraftFrom] = useState(initial.from);
  const [draftTo, setDraftTo] = useState(initial.to);
  const [report, setReport] = useState<SalesReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReport(null);
    void loadShopSales(from, to)
      .then((next) => {
        setReport(next);
        setError(null);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Reports could not be loaded'),
      );
  }, [from, to]);

  return (
    <ScreenScaffold title={title} onBack={onBack}>
      <ShopIdentity />
      <View style={styles.row}>
        <DateField label="From" onChange={setDraftFrom} value={draftFrom} />
        <DateField label="To" onChange={setDraftTo} value={draftTo} />
      </View>
      <Pressable
        accessibilityRole="button"
        style={styles.apply}
        onPress={() => {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(draftFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(draftTo)) {
            setError('Use dates as YYYY-MM-DD.');
            return;
          }
          if (draftFrom > draftTo) {
            setError('The start date must be on or before the end date.');
            return;
          }
          setError(null);
          setFrom(draftFrom);
          setTo(draftTo);
        }}
      >
        <Text style={styles.applyText}>Apply dates</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {report ? (
        <View style={styles.tiles}>
          <StatTile label="Total sale" value={rupee(report.revenue)} tone={colors.tealSoft} />
          <StatTile label="Invoices" value={String(report.invoiceCount)} tone={colors.blueSoft} />
          <StatTile label="Average bill" value={rupee(report.averageValue)} />
          <StatTile label="Cash" value={rupee(report.cashTotal)} tone={colors.tealSoft} />
          <StatTile label="Credit" value={rupee(report.creditTotal)} tone={colors.amberSoft} />
          {report.profit !== null ? (
            <StatTile label="Profit" value={rupee(report.profit)} tone={colors.tealSoft} />
          ) : null}
          {report.costIncurred !== null ? (
            <StatTile label="Cost" value={rupee(report.costIncurred)} />
          ) : null}
          {report.labExpense !== null ? (
            <StatTile
              label="Lab expense"
              value={rupee(report.labExpense)}
              tone={colors.amberSoft}
            />
          ) : null}
        </View>
      ) : null}
      {report ? <SalesReports report={report} /> : null}
    </ScreenScaffold>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}): React.ReactElement {
  return (
    <View style={styles.grow}>
      <Text style={styles.hint}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        onChangeText={onChange}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={value}
      />
    </View>
  );
}

function ChipRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}): React.ReactElement {
  return (
    <View style={styles.filters}>
      <Text style={styles.hint}>{label}</Text>
      <View style={styles.row}>
        {options.map((option) => {
          const on = option.id === value;
          return (
            <Pressable
              key={option.label}
              accessibilityRole="button"
              onPress={() => onChange(option.id)}
              style={[styles.chip, on ? styles.chipOn : null]}
            >
              <Text style={on ? styles.chipOnText : styles.chipText}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function matches(
  invoice: Sale,
  filters: {
    query: string;
    payment: PaymentFilter;
    gender: GenderFilter;
    minAmount: string;
    maxAmount: string;
  },
): boolean {
  if (filters.gender && invoice.gender !== filters.gender) {
    return false;
  }
  if (filters.payment === 'CREDIT' && invoice.paymentType !== 'CREDIT') {
    return false;
  }
  if (filters.payment === 'CASH' && invoice.paymentType === 'CREDIT') {
    return false;
  }
  const total = Number(invoice.total);
  const min = filters.minAmount.trim() ? Number(filters.minAmount) : null;
  const max = filters.maxAmount.trim() ? Number(filters.maxAmount) : null;
  if (min !== null && Number.isFinite(min) && total < min) {
    return false;
  }
  if (max !== null && Number.isFinite(max) && total > max) {
    return false;
  }
  const query = filters.query.trim().toLowerCase();
  if (!query) {
    return true;
  }
  return [invoice.customerName, String(invoice.invoiceNumber), ...invoice.products]
    .join(' ')
    .toLowerCase()
    .includes(query);
}

function SalesReports({ report }: { report: SalesReport }): React.ReactElement {
  const owner = report.profit !== null;
  return (
    <View style={styles.reports}>
      <Text style={styles.section}>Reports</Text>
      <ReportBlock
        title="Daily summary"
        tone="blue"
        note="Sale is the bill total. Profit is that sale, minus item cost, minus issued lab bills."
        empty="No sales in this period."
        rows={report.dailySummary.map((row) => ({
          key: row.date,
          title: row.date,
          lines: [
            `${row.invoiceCount} bills · sale ${rupee(row.sale)}`,
            `Discount ${rupee(row.discount)} · cash ${rupee(row.cash)} · credit ${rupee(row.credit)}`,
            ...(owner
              ? [
                  `Cost ${moneyOrDash(row.cost)}${row.costMissing ? ' · no cost price' : ''} · lab ${moneyOrDash(row.labExpense)}`,
                  `Profit ${moneyOrDash(row.profit)} · margin ${percent(row.margin)}`,
                ]
              : []),
          ],
        }))}
      />
      <ReportBlock
        title="By product"
        tone="teal"
        note="Sale is the line price before the bill discount."
        empty="No products sold in this period."
        rows={report.byProduct.map((row, index) => ({
          key: `${index}-${row.productName}-${row.category}`,
          title: row.productName,
          lines: [
            `${row.category} · ${row.quantity} · sale ${rupee(row.sale)} · discount ${rupee(row.discount)}`,
            ...(owner
              ? [
                  `Cost ${moneyOrDash(row.cost)}${row.costMissing ? ' · no cost price' : ''} · profit ${moneyOrDash(row.profit)} · margin ${percent(row.margin)}`,
                ]
              : []),
          ],
        }))}
      />
      <ReportBlock
        title="By category"
        tone="amber"
        empty="No categories in this period."
        rows={report.byCategory.map((row, index) => ({
          key: `${index}-${row.category}`,
          title: row.category,
          lines: [
            `${row.quantity} · sale ${rupee(row.sale)} · discount ${rupee(row.discount)}`,
            ...(owner
              ? [
                  `Cost ${moneyOrDash(row.cost)} · profit ${moneyOrDash(row.profit)} · margin ${percent(row.margin)}`,
                ]
              : []),
          ],
        }))}
      />
      <ReportBlock
        title="By payment method"
        tone="navy"
        empty="No payments in this period."
        rows={report.byPayment.map((row) => ({
          key: row.method,
          title: row.label,
          lines: [`${row.invoiceCount} bills · ${rupee(row.sale)}`],
        }))}
      />
      <ReportBlock
        title="By cashier"
        tone="blue"
        note="The cashier is the person who prepared the bill."
        empty="No cashier is recorded for these bills."
        rows={report.byCashier.map((row, index) => ({
          key: `${index}-${row.name}`,
          title: row.name,
          lines: [`${row.invoiceCount} bills · ${rupee(row.sale)}`],
        }))}
      />
      <ReportBlock
        title="Discounts"
        tone="amber"
        empty="No discounts in this period."
        rows={report.discounts.map((row) => ({
          key: row.invoiceId,
          title: `#${row.invoiceNumber} · ${row.customerName}`,
          lines: [`Discount ${rupee(row.discount)} · bill ${rupee(row.total)}`],
        }))}
      />
      <ReportBlock
        title="Returns"
        tone="red"
        note="Cancelled and removed bills. These amounts are already out of the period sale."
        empty="No cancelled or removed bills in this period."
        rows={report.returns.map((row) => ({
          key: `${row.kind}-${row.invoiceId}`,
          title: `#${row.invoiceNumber} · ${row.customerName}`,
          lines: [
            `${row.kind === 'REMOVED' ? 'Removed' : 'Cancelled'} · ${rupee(row.amount)}`,
            `${row.reason ?? 'No reason'} · ${row.by ?? '—'}`,
          ],
        }))}
      />
    </View>
  );
}

function ReportBlock({
  title,
  tone,
  note,
  empty,
  rows,
}: {
  title: string;
  tone: 'blue' | 'teal' | 'amber' | 'navy' | 'red';
  note?: string;
  empty: string;
  rows: Array<{ key: string; title: string; lines: string[] }>;
}): React.ReactElement {
  return (
    <View style={styles.report}>
      <Text style={styles.reportTitle}>{title}</Text>
      {note ? <Text style={styles.hint}>{note}</Text> : null}
      {rows.length === 0 ? <Text style={styles.hint}>{empty}</Text> : null}
      {rows.map((row) => (
        <RecordCard key={row.key} lines={row.lines} title={row.title} tone={tone} />
      ))}
    </View>
  );
}

function moneyOrDash(value: string | null): string {
  return value === null ? '—' : rupee(value);
}

function percent(value: string | null): string {
  return value === null ? '—' : `${value}%`;
}

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flexGrow: 1, minWidth: 140 },
  apply: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  applyText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  filters: { gap: 6 },
  chip: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { color: colors.ink2, fontSize: 14, fontWeight: '600' },
  chipOnText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  section: { color: colors.navy, fontSize: 18, fontWeight: '700', marginTop: 8 },
  reports: { gap: 12 },
  report: { gap: 8 },
  reportTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  hint: { color: colors.ink2, fontSize: 13 },
  error: { color: colors.red, fontSize: 14 },
  pager: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
});
