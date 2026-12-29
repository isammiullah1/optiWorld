import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { centsToMoney, moneyToCents, type SalesReport } from '@optiworld/shared';

import { saleDateLabel } from '../../services/sale-day';

import { RecordCard, ShopIdentity } from '../../components/shared';
import { downloadReportFile } from '../../services/download-file';
import { recentUtcRange } from '../../services/mobile-directory';
import { loadShopSales } from '../../services/feature-api';
import { removeMobileSale } from '../../services/pos-billing';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';
import { nextFieldProps, type NextFieldTarget } from '../../utils/next-field';
import { ExportButtons } from '../shared/ExportButtons';
import { ScreenScaffold, StatTile } from '../shared/ScreenScaffold';
import { SaleMenuButton, SaleMenuSheet, type SaleMenuAction } from './SaleMenu';

type Sale = SalesReport['invoices'][number];
type PaymentFilter = '' | 'CASH' | 'CREDIT';
type GenderFilter = '' | 'MALE' | 'FEMALE' | 'OTHER';
export type SaleOpenIntent = 'view' | 'edit' | 'pay' | 'cancel';

const PAGE_SIZES = [10, 20, 30, 40] as const;
const GENDER_FILTERS: ReadonlyArray<{ id: GenderFilter; label: string }> = [
  { id: '', label: 'Anyone' },
  { id: 'MALE', label: 'Male' },
  { id: 'FEMALE', label: 'Female' },
  { id: 'OTHER', label: 'Other' },
];
const REMOVAL_REASONS = [
  'Entered by mistake',
  'Duplicate bill',
  'Customer returned the goods',
  'Wrong customer',
] as const;

type SalesPromptFilters = {
  from: string;
  to: string;
  gender: GenderFilter;
  minAmount: string;
  maxAmount: string;
  showDeleted: boolean;
};

export function SalesScreen({
  onBack,
  onOpenInvoice,
  onOpenReceipt,
  canEdit,
}: {
  onBack: () => void;
  onOpenInvoice: (invoiceId: string, intent?: SaleOpenIntent) => void;
  onOpenReceipt: (invoiceId: string) => void;
  canEdit: boolean;
}): React.ReactElement {
  const initial = recentUtcRange(30);
  const initialFilters: SalesPromptFilters = {
    from: initial.from,
    to: initial.to,
    gender: '',
    minAmount: '',
    maxAmount: '',
    showDeleted: false,
  };
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [query, setQuery] = useState('');
  const [payment, setPayment] = useState<PaymentFilter>('');
  const [gender, setGender] = useState<GenderFilter>('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const [draft, setDraft] = useState<SalesPromptFilters>(initialFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(10);
  const [report, setReport] = useState<SalesReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menuSale, setMenuSale] = useState<Sale | null>(null);
  const [removing, setRemoving] = useState<Sale | null>(null);
  const [removeReason, setRemoveReason] = useState('');
  const [busy, setBusy] = useState(false);
  const minAmountRef = useRef<TextInput>(null);
  const maxAmountRef = useRef<TextInput>(null);
  const screen = useWindowDimensions();
  const promptMaxHeight = Math.max(320, screen.height - 48);

  const reload = useCallback((): void => {
    void loadShopSales(from, to, { includeOpenHandover: true, q: query })
      .then((next) => {
        setReport(next);
        setError(null);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Sales could not be loaded'),
      );
  }, [from, query, to]);

  useEffect(() => {
    const handle = setTimeout(
      () => {
        reload();
      },
      query.trim().length > 0 ? 250 : 0,
    );
    return () => clearTimeout(handle);
  }, [query, reload]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const rows = useMemo(() => {
    const list = (report?.invoices ?? []).filter((invoice) => invoice.removed === showDeleted);
    return list
      .filter((invoice) => matches(invoice, { query, payment, gender, minAmount, maxAmount }))
      .slice()
      .sort((left, right) => right.issuedAt.localeCompare(left.issuedAt));
  }, [gender, maxAmount, minAmount, payment, query, report, showDeleted]);

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pageCount);
  const visible = rows.slice((current - 1) * pageSize, current * pageSize);

  function menuActions(invoice: Sale): SaleMenuAction[] {
    const live = !invoice.cancelled && !invoice.removed;
    const due = Number(invoice.outstanding) > 0;
    const actions: SaleMenuAction[] = [{ id: 'view', label: 'View' }];
    if (canEdit && live) {
      actions.push({ id: 'edit', label: 'Edit', tone: 'amber' });
    }
    if (canEdit && live && !showDeleted) {
      actions.push({ id: 'delete', label: 'Delete', tone: 'danger' });
    }
    actions.push({ id: 'receipt', label: 'Receipt' }, { id: 'whatsapp', label: 'WhatsApp' });
    if (canEdit && live && due) {
      actions.push({ id: 'pay', label: 'Record payment', tone: 'amber' });
    }
    if (canEdit && live) {
      actions.push({ id: 'cancel', label: 'Cancel bill', tone: 'danger' });
    }
    return actions;
  }

  function appliedFilters(): SalesPromptFilters {
    return { from, to, gender, minAmount, maxAmount, showDeleted };
  }

  function openFilters(): void {
    setDraft(appliedFilters());
    setFilterError(null);
    setFiltersOpen(true);
  }

  function closeFilters(): void {
    setDraft(appliedFilters());
    setFilterError(null);
    setFiltersOpen(false);
  }

  function applyDraft(): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.from) || !/^\d{4}-\d{2}-\d{2}$/.test(draft.to)) {
      setFilterError('Use dates as YYYY-MM-DD.');
      return;
    }
    if (draft.from > draft.to) {
      setFilterError('The start date must be on or before the end date.');
      return;
    }
    setFilterError(null);
    setError(null);
    setPage(1);
    setFrom(draft.from);
    setTo(draft.to);
    setGender(draft.gender);
    setMinAmount(draft.minAmount);
    setMaxAmount(draft.maxAmount);
    setShowDeleted(draft.showDeleted);
    setFiltersOpen(false);
  }

  async function confirmRemove(): Promise<void> {
    if (!removing || removeReason.trim().length === 0) {
      setError('Enter the reason.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await removeMobileSale(removing.id, removeReason.trim());
      setRemoving(null);
      setRemoveReason('');
      reload();
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The sale could not be removed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screenGlass}>
      <ScreenScaffold glassLook title="Sales" onBack={onBack}>
        <ShopIdentity glassLook />
        <TextInput
          accessibilityLabel="Search sales"
          onChangeText={(value) => {
            setQuery(value);
            setPage(1);
          }}
          placeholder="Name, invoice number, or product"
          placeholderTextColor={colors.ink2}
          style={[styles.input, styles.inputGlass]}
          value={query}
          {...nextFieldProps()}
        />
        <View style={styles.paymentLine}>
          <View style={styles.paymentTags}>
            {(
              [
                { id: '', label: 'All bills' },
                { id: 'CASH', label: 'Cash' },
                { id: 'CREDIT', label: 'Credit' },
              ] as const
            ).map((option) => {
              const on = option.id === payment;
              return (
                <Pressable
                  key={option.label}
                  accessibilityRole="button"
                  onPress={() => {
                    setPayment(option.id);
                    setPage(1);
                  }}
                  style={[styles.chip, styles.chipGlass, on ? styles.chipOnGlass : null]}
                >
                  <Text style={on ? styles.chipOnText : styles.chipText}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filters"
            onPress={openFilters}
            style={[styles.filtersButton, styles.filtersButtonGlass]}
          >
            <View style={styles.hamburger}>
              <View style={styles.hamburgerLine} />
              <View style={styles.hamburgerLine} />
              <View style={styles.hamburgerLine} />
            </View>
            <Text style={styles.filtersButtonText}>Filters</Text>
          </Pressable>
        </View>
        {report ? <SalesSummaryTags report={report} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.hint}>
          Bills waiting for handover stay in this list. Search by invoice number to find a sale from
          another date.
        </Text>
        {rows.length === 0 && report ? (
          <Text style={styles.hint}>
            No sales match these filters. Search by invoice number to find a bill from another date.
          </Text>
        ) : null}
        {visible.map((invoice, index) => {
          const paid = paidOf(invoice.total, invoice.outstanding);
          return (
            <View
              key={invoice.id}
              style={[
                styles.saleCard,
                styles.saleCardGlass,
                index % 2 === 0 ? styles.saleCardOdd : styles.saleCardEven,
              ]}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => onOpenInvoice(invoice.id, 'view')}
                style={styles.saleBody}
              >
                <Text style={styles.saleTitle}>
                  #{invoice.invoiceNumber} · {invoice.customerName}
                </Text>
                <Text style={styles.hint}>
                  {saleDateLabel(invoice.issuedAt)} ·{' '}
                  {invoice.paymentType === 'CREDIT' ? 'Credit' : 'Cash'} ·{' '}
                  {invoice.removed ? 'Removed' : invoice.cancelled ? 'Cancelled' : invoice.status}
                  {invoice.handoverPending ? ' · Waiting for handover' : ''}
                </Text>
                <Text style={styles.hint}>{invoice.products.join(', ') || 'No products'}</Text>
                <Text style={styles.hint}>
                  Total {rupee(invoice.total)} · paid {rupee(paid)} · balance{' '}
                  {Number(invoice.outstanding) > 0 ? rupee(invoice.outstanding) : rupee('0.00')}
                </Text>
                {showDeleted ? (
                  <Text style={styles.hint}>
                    {invoice.removalReason ?? 'No reason'} · {invoice.removedBy ?? '—'}
                  </Text>
                ) : null}
              </Pressable>
              <SaleMenuButton
                label={`Actions for invoice ${invoice.invoiceNumber}`}
                onPress={() => setMenuSale(invoice)}
              />
            </View>
          );
        })}
        <View style={styles.row}>
          {PAGE_SIZES.map((size) => (
            <Pressable
              key={size}
              accessibilityRole="button"
              onPress={() => {
                setPageSize(size);
                setPage(1);
              }}
              style={[styles.chip, styles.chipGlass, pageSize === size ? styles.chipOnGlass : null]}
            >
              <Text style={pageSize === size ? styles.chipOnText : styles.chipText}>{size}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.pager}>
          <Pressable
            accessibilityRole="button"
            disabled={current <= 1}
            onPress={() => setPage(current - 1)}
            style={[styles.chip, styles.chipGlass]}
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
            style={[styles.chip, styles.chipGlass]}
          >
            <Text style={styles.chipText}>Next</Text>
          </Pressable>
        </View>
        <SaleMenuSheet
          actions={menuSale ? menuActions(menuSale) : []}
          onChoose={(id) => {
            const invoice = menuSale;
            setMenuSale(null);
            if (!invoice) {
              return;
            }
            if (id === 'view') {
              onOpenInvoice(invoice.id, 'view');
              return;
            }
            if (id === 'edit') {
              onOpenInvoice(invoice.id, 'edit');
              return;
            }
            if (id === 'delete') {
              setRemoving(invoice);
              setRemoveReason('');
              return;
            }
            if (id === 'receipt' || id === 'whatsapp') {
              onOpenReceipt(invoice.id);
              return;
            }
            if (id === 'pay') {
              onOpenInvoice(invoice.id, 'pay');
              return;
            }
            if (id === 'cancel') {
              onOpenInvoice(invoice.id, 'cancel');
            }
          }}
          onClose={() => setMenuSale(null)}
          title={menuSale ? `Invoice #${menuSale.invoiceNumber}` : 'Sale'}
          visible={menuSale !== null}
        />
        {removing ? (
          <View style={[styles.removeBox, styles.removeBoxGlass]}>
            <Text style={styles.saleTitle}>Remove invoice #{removing.invoiceNumber}?</Text>
            <Text style={styles.hint}>
              The bill stays in Deleted bills, and stock from this sale goes back to the shelf.
            </Text>
            <View style={styles.row}>
              {REMOVAL_REASONS.map((suggestion) => (
                <Pressable
                  key={suggestion}
                  accessibilityRole="button"
                  onPress={() => setRemoveReason(suggestion)}
                  style={[
                    styles.chip,
                    styles.chipGlass,
                    removeReason === suggestion ? styles.chipOnGlass : null,
                  ]}
                >
                  <Text style={removeReason === suggestion ? styles.chipOnText : styles.chipText}>
                    {suggestion}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              onChangeText={setRemoveReason}
              placeholder="Write the reason"
              placeholderTextColor={colors.ink2}
              style={[styles.input, styles.inputGlass]}
              value={removeReason}
              {...nextFieldProps()}
            />
            <View style={styles.row}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  setRemoving(null);
                  setRemoveReason('');
                }}
                style={[styles.chip, styles.chipGlass, styles.grow]}
              >
                <Text style={styles.chipText}>Keep</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy || removeReason.trim().length === 0}
                onPress={() => {
                  void confirmRemove();
                }}
                style={[styles.danger, styles.grow]}
              >
                <Text style={styles.dangerText}>{busy ? 'Saving…' : 'Remove sale'}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScreenScaffold>
      <Modal animationType="fade" onRequestClose={closeFilters} transparent visible={filtersOpen}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.promptFill}
        >
          <Pressable
            accessibilityLabel="Close filters"
            onPress={closeFilters}
            style={styles.promptBackdrop}
          />
          <View
            accessibilityViewIsModal
            style={[styles.promptCard, styles.promptCardGlass, { maxHeight: promptMaxHeight }]}
          >
            <Text style={[styles.promptTitle, styles.promptTitleGlass]}>Filters</Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.promptBody}
            >
              <View style={styles.row}>
                <DateField
                  glassLook
                  label="From"
                  nextField={minAmountRef}
                  onChange={(fromDate) => setDraft((current) => ({ ...current, from: fromDate }))}
                  value={draft.from}
                />
                <DateField
                  glassLook
                  label="To"
                  nextField={minAmountRef}
                  onChange={(toDate) => setDraft((current) => ({ ...current, to: toDate }))}
                  value={draft.to}
                />
              </View>
              <Text style={styles.filterLabel}>Gender</Text>
              <View style={styles.row}>
                {GENDER_FILTERS.map((option) => (
                  <Pressable
                    key={option.label}
                    accessibilityRole="button"
                    onPress={() => setDraft((current) => ({ ...current, gender: option.id }))}
                    style={[
                      styles.chip,
                      styles.chipGlass,
                      draft.gender === option.id ? styles.chipOnGlass : null,
                    ]}
                  >
                    <Text style={draft.gender === option.id ? styles.chipOnText : styles.chipText}>
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.row}>
                <TextInput
                  ref={minAmountRef}
                  accessibilityLabel="Amount from"
                  keyboardType="decimal-pad"
                  onChangeText={(value) =>
                    setDraft((current) => ({ ...current, minAmount: value }))
                  }
                  placeholder="Amount from"
                  placeholderTextColor={colors.ink2}
                  style={[styles.input, styles.inputGlass, styles.grow]}
                  value={draft.minAmount}
                  {...nextFieldProps(maxAmountRef)}
                />
                <TextInput
                  ref={maxAmountRef}
                  accessibilityLabel="Amount up to"
                  keyboardType="decimal-pad"
                  onChangeText={(value) =>
                    setDraft((current) => ({ ...current, maxAmount: value }))
                  }
                  placeholder="Amount up to"
                  placeholderTextColor={colors.ink2}
                  style={[styles.input, styles.inputGlass, styles.grow]}
                  value={draft.maxAmount}
                  {...nextFieldProps()}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setDraft((current) => ({ ...current, showDeleted: !current.showDeleted }))
                }
                style={[
                  styles.chip,
                  styles.chipGlass,
                  draft.showDeleted ? styles.chipOnGlass : null,
                ]}
              >
                <Text style={draft.showDeleted ? styles.chipOnText : styles.chipText}>
                  Deleted bills
                </Text>
              </Pressable>
              {filterError ? <Text style={styles.error}>{filterError}</Text> : null}
              <View style={styles.promptActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={closeFilters}
                  style={[styles.closeFilters, styles.closeFiltersGlass]}
                >
                  <Text style={styles.closeFiltersText}>Close</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={applyDraft}
                  style={styles.applyFilters}
                >
                  <Text style={styles.applyFiltersText}>Apply filters</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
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
  const [exporting, setExporting] = useState(false);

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
      <ExportButtons
        busy={exporting}
        onExport={(format) => {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
            setError('Use a valid date range before downloading.');
            return;
          }
          setExporting(true);
          setError(null);
          void downloadReportFile({ reportType: 'SALES', from, to, format })
            .catch((caught: unknown) =>
              setError(
                caught instanceof Error ? caught.message : 'The file could not be downloaded',
              ),
            )
            .finally(() => setExporting(false));
        }}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {report ? (
        <View style={styles.tiles}>
          <StatTile label="Total sale" value={rupee(report.revenue)} tone={colors.tealSoft} />
          <StatTile label="Invoices" value={String(report.invoiceCount)} tone={colors.blueSoft} />
          <StatTile label="Average bill" value={rupee(report.averageValue)} />
          <StatTile label="Cash" value={rupee(report.cashTotal)} tone={colors.tealSoft} />
          <StatTile label="Credit" value={rupee(report.creditTotal)} tone={colors.amberSoft} />
          <StatTile label="To receive" value={rupee(report.toReceive)} tone={colors.amberSoft} />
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

function SalesSummaryTags({ report }: { report: SalesReport }): React.ReactElement {
  const profitNegative = report.profit !== null && moneyToCents(report.profit) < 0;
  return (
    <View style={styles.summaryTags}>
      <View style={styles.summaryRow}>
        <View
          style={[
            styles.summaryTag,
            styles.summaryTagGlass,
            styles.summaryLead,
            styles.summaryTeal,
          ]}
        >
          <Text style={styles.summaryLabel}>Total sale</Text>
          <Text style={styles.summaryValue}>{rupee(report.revenue)}</Text>
          {report.profit !== null ? (
            <Text
              style={[
                styles.summaryDetail,
                profitNegative ? styles.summaryLoss : styles.summaryProfit,
              ]}
            >
              Profit {rupee(report.profit)}
            </Text>
          ) : null}
          {report.labExpense !== null ? (
            <Text style={[styles.summaryDetail, styles.summaryLab]}>
              Lab expense {rupee(report.labExpense)}
            </Text>
          ) : null}
        </View>
        <View
          style={[
            styles.summaryTag,
            styles.summaryTagGlass,
            styles.summaryCount,
            styles.summaryBlue,
          ]}
        >
          <Text style={styles.summaryLabel}>Invoices</Text>
          <Text style={styles.summaryValue}>{String(report.invoiceCount)}</Text>
        </View>
        <View
          style={[
            styles.summaryTag,
            styles.summaryTagGlass,
            styles.summaryAverage,
            styles.summaryNavy,
          ]}
        >
          <Text style={styles.summaryLabel}>Average bill</Text>
          <Text style={styles.summaryValue}>{rupee(report.averageValue)}</Text>
        </View>
      </View>
      <View style={styles.summaryRow}>
        <View
          style={[
            styles.summaryTag,
            styles.summaryTagGlass,
            styles.summaryHalf,
            styles.summaryAmber,
          ]}
        >
          <Text style={styles.summaryLabel}>Cash vs credit</Text>
          <Text style={[styles.summaryDetail, styles.summaryProfit]}>
            Cash {rupee(report.cashTotal)}
          </Text>
          <Text style={[styles.summaryDetail, styles.summaryLab]}>
            Credit {rupee(report.creditTotal)}
          </Text>
        </View>
        <View
          style={[
            styles.summaryTag,
            styles.summaryTagGlass,
            styles.summaryHalf,
            styles.summaryAmber,
          ]}
        >
          <Text style={styles.summaryLabel}>To receive</Text>
          <Text style={styles.summaryValue}>{rupee(report.toReceive)}</Text>
          <Text style={styles.summaryHint}>Credit still unpaid</Text>
        </View>
      </View>
    </View>
  );
}

function DateField({
  label,
  value,
  onChange,
  glassLook = false,
  nextField,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  glassLook?: boolean;
  nextField?: NextFieldTarget;
}): React.ReactElement {
  return (
    <View style={styles.grow}>
      <Text style={styles.hint}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        onChangeText={onChange}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={glassLook ? colors.ink2 : colors.ink3}
        style={[styles.input, glassLook ? styles.inputGlass : null]}
        value={value}
        {...nextFieldProps(nextField)}
      />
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
        title="Invoices"
        tone="navy"
        note="Each active bill in this period. Sale is the bill total. Cash and credit use the same split as Daily summary. Profit is that sale, minus item cost, minus issued lab bills."
        empty="No sales in this period."
        rows={report.invoices
          .filter((invoice) => !invoice.cancelled)
          .map((invoice) => ({
            key: invoice.id,
            title: `#${invoice.invoiceNumber} · ${invoice.customerName}`,
            lines: [
              `${invoice.status === 'PAID' ? 'Paid' : 'Credit'} · ${invoice.issuedAt.slice(0, 10)} · sale ${rupee(invoice.total)}`,
              `Discount ${rupee(invoice.discount)} · cash ${rupee(invoice.cash)} · credit ${rupee(invoice.credit)}`,
              ...(owner
                ? [
                    `Cost ${moneyOrDash(invoice.cost)}${invoice.costMissing ? ' · no cost price' : ''} · lab ${moneyOrDash(invoice.labExpense)}`,
                    `Profit ${moneyOrDash(invoice.profit)} · margin ${percent(invoice.margin)}`,
                  ]
                : []),
            ],
          }))}
      />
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
      {report.labExpenseRows ? (
        <ReportBlock
          title="Lab expenses"
          tone="amber"
          note={labExpenseNote(report)}
          empty="No lab expenses in this period."
          rows={report.labExpenseRows.map((row) => ({
            key: row.id,
            title: `#${row.invoiceNumber} · ${row.customerName}`,
            lines: [
              `${row.issuedAt.slice(0, 10)} · ${row.laboratoryName}${row.reference ? ` · ${row.reference}` : ''}`,
              row.services || 'No services recorded',
              `${moneyOrDash(row.amount)} · ${labExpenseStatusLabel(row.status)}${
                row.countsInProfit ? '' : ' · not in profit yet'
              }`,
            ],
          }))}
        />
      ) : null}
      {report.labExpenseRows && report.labExpenseRows.length > 0 ? (
        <RecordCard
          tone="amber"
          title="Issued lab expense"
          lines={[
            rupee(report.labExpense ?? '0.00'),
            ...(report.labExpensePending && report.labExpensePending !== '0.00'
              ? [`Pending ${rupee(report.labExpensePending)} · not in profit yet`]
              : []),
          ]}
        />
      ) : null}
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

function labExpenseNote(report: SalesReport): string {
  const pending =
    report.labExpensePending && report.labExpensePending !== '0.00'
      ? ` Pending lab bills total ${rupee(report.labExpensePending)} and stay out of profit until they are issued.`
      : '';
  return `Each lab bill or shop lab charge on a sale in this period, with the sale invoice number. Issued amounts match Lab expense ${rupee(report.labExpense ?? '0.00')}.${pending}`;
}

function labExpenseStatusLabel(status: 'PENDING' | 'ISSUED' | 'PAID'): string {
  if (status === 'PENDING') {
    return 'Pending';
  }
  if (status === 'PAID') {
    return 'Paid';
  }
  return 'Issued';
}

function moneyOrDash(value: string | null): string {
  return value === null ? '—' : rupee(value);
}

function percent(value: string | null): string {
  return value === null ? '—' : `${value}%`;
}

function paidOf(total: string, outstanding: string): string {
  return centsToMoney(Math.max(0, moneyToCents(total) - moneyToCents(outstanding)));
}

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: 'transparent', flex: 1 },
  screenGlass: { backgroundColor: 'transparent', flex: 1 },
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
  inputGlass: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radiusInner,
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
  paymentLine: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  paymentTags: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filtersButton: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    flexShrink: 0,
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  filtersButtonGlass: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 16,
  },
  hamburger: { gap: 3, justifyContent: 'center', width: 18 },
  hamburgerLine: { backgroundColor: colors.navy, borderRadius: 1, height: 2 },
  filtersButtonText: { color: colors.navy, fontSize: 16, fontWeight: '600' },
  promptFill: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  promptBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(26, 30, 46, 0.4)',
  },
  promptCard: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 2,
    overflow: 'hidden',
  },
  promptCardGlass: {
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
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
  promptTitleGlass: {
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
    color: colors.ink,
  },
  promptBody: { gap: 8, padding: 16, paddingBottom: 20 },
  promptActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  closeFilters: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  closeFiltersGlass: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 16,
  },
  closeFiltersText: { color: colors.ink2, fontSize: 14, fontWeight: '600' },
  applyFilters: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  applyFiltersText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  filterLabel: { color: colors.ink2, fontSize: 12, fontWeight: '600' },
  chip: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  chipGlass: {
    backgroundColor: glass.chip,
    borderColor: glass.edge,
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipOnGlass: { backgroundColor: glass.chipOn, borderColor: colors.navy },
  chipText: { color: colors.ink2, fontSize: 14, fontWeight: '600' },
  chipOnText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryTags: { gap: 6 },
  summaryRow: { flexDirection: 'row', flexWrap: 'nowrap', gap: 6 },
  summaryTag: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 0,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  summaryTagGlass: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 16,
  },
  summaryLead: { flex: 1.55 },
  summaryCount: { flex: 0.7 },
  summaryAverage: { flex: 1 },
  summaryHalf: { flex: 1 },
  summaryTagTeal: { backgroundColor: colors.tealSoft, borderColor: colors.teal },
  summaryTagBlue: { backgroundColor: colors.blueSoft, borderColor: colors.blue },
  summaryTagAmber: { backgroundColor: colors.amberSoft, borderColor: colors.amber },
  summaryLabel: {
    color: colors.ink2,
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  summaryValue: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  summaryDetail: { fontSize: 12, fontWeight: '600' },
  summaryProfit: { color: colors.teal },
  summaryLoss: { color: colors.red },
  summaryLab: { color: colors.amber },
  summaryHint: { color: colors.ink2, fontSize: 11, fontWeight: '500' },
  section: { color: colors.navy, fontSize: 18, fontWeight: '700', marginTop: 8 },
  reports: { gap: 12 },
  report: { gap: 8 },
  reportTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  hint: { color: colors.ink2, fontSize: 13 },
  error: { color: colors.red, fontSize: 14 },
  pager: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  saleCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    paddingLeft: 12,
    paddingVertical: 8,
  },
  saleCardGlass: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
  },
  saleCardOdd: { backgroundColor: glass.rowOdd },
  saleCardEven: { backgroundColor: glass.rowEven },
  summaryTeal: { backgroundColor: glass.summaryTeal, borderColor: colors.teal },
  summaryBlue: { backgroundColor: glass.summaryBlue, borderColor: colors.blue },
  summaryNavy: { backgroundColor: glass.summaryNavy, borderColor: colors.navy },
  summaryAmber: { backgroundColor: glass.summaryAmber, borderColor: colors.amber },
  saleBody: { flex: 1, gap: 4, minHeight: 44, paddingVertical: 4 },
  saleTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  removeBox: {
    backgroundColor: colors.redSoft,
    borderColor: colors.red,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  removeBoxGlass: {
    backgroundColor: 'rgba(253, 234, 234, 0.72)',
    borderRadius: glass.radius,
  },
  danger: {
    alignItems: 'center',
    backgroundColor: colors.red,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  dangerText: { color: colors.white, fontSize: 15, fontWeight: '700' },
});
