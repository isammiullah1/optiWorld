import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { AgingReport, CreditReport, CustomerReport } from '@optiworld/shared';

import { RecordCard } from '../../components/shared';
import { downloadAgingFile, downloadReportFile } from '../../services/download-file';
import { recentUtcRange } from '../../services/mobile-directory';
import {
  loadCreditReport,
  loadCustomerReport,
  loadShopAging,
  sendPaymentReminders,
} from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { nextFieldProps } from '../../utils/next-field';
import { ExportButtons } from '../shared/ExportButtons';
import { ScreenScaffold, StatTile } from '../shared/ScreenScaffold';

function rupee(value: string | null): string {
  if (value === null) {
    return '—';
  }
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function statusLabel(status: 'CURRENT' | 'DAYS_31_60' | 'OVERDUE'): string {
  if (status === 'OVERDUE') {
    return 'Overdue';
  }
  if (status === 'DAYS_31_60') {
    return '31–60 days';
  }
  return 'Current';
}

export function CustomerReportScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const initial = recentUtcRange(30);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [draftFrom, setDraftFrom] = useState(initial.from);
  const [draftTo, setDraftTo] = useState(initial.to);
  const [report, setReport] = useState<CustomerReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (from > to) {
      setError('The start date must be on or before the end date.');
      return;
    }
    setReport(null);
    void loadCustomerReport(from, to)
      .then((next) => {
        setReport(next);
        setError(null);
      })
      .catch((caught: unknown) => {
        setError(
          caught instanceof Error ? caught.message : 'The customer report could not be loaded.',
        );
      });
  }, [from, to]);

  const showBalance = report?.outstanding !== null && report?.outstanding !== undefined;

  return (
    <ScreenScaffold title="Customer report" onBack={onBack}>
      <Text style={styles.note}>
        Who bought in this period, who is new, and who has gone quiet.
      </Text>
      <DateRange
        from={draftFrom}
        to={draftTo}
        onFrom={setDraftFrom}
        onTo={setDraftTo}
        onApply={() => {
          setFrom(draftFrom.trim());
          setTo(draftTo.trim());
        }}
      />
      <ExportButtons
        busy={exporting}
        onExport={(format) => {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
            setError('Use a valid date range before downloading.');
            return;
          }
          setExporting(true);
          setError(null);
          void downloadReportFile({ reportType: 'CUSTOMERS', from, to, format })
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
        <>
          <View style={styles.wrap}>
            <StatTile label="New" value={String(report.acquired.newCount)} />
            <StatTile label="New sale" value={rupee(report.acquired.newSale)} />
            <StatTile label="Returning" value={String(report.acquired.returningCount)} />
            <StatTile label="Returning sale" value={rupee(report.acquired.returningSale)} />
          </View>
          <Text style={styles.section}>Top customers</Text>
          {report.top.length === 0 ? (
            <Text style={styles.note}>No customers bought in this period.</Text>
          ) : null}
          {report.top.map((row) => (
            <RecordCard
              key={row.customerId}
              title={row.customerName}
              badge={`${row.invoiceCount} bills`}
              lines={[
                `Sale ${rupee(row.sale)}`,
                ...(showBalance ? [`Outstanding ${rupee(row.outstanding)}`] : []),
              ]}
            />
          ))}
          <Text style={styles.section}>New customers</Text>
          <Text style={styles.note}>First bill in this period, and their only sale.</Text>
          {report.acquired.newCustomers.map((row) => (
            <RecordCard
              key={`new-${row.customerId}`}
              tone="teal"
              title={row.customerName}
              lines={[`Sale ${rupee(row.sale)}`, `${row.invoiceCount} bills`]}
            />
          ))}
          <Text style={styles.section}>Returning customers</Text>
          {report.acquired.returningCustomers.map((row) => (
            <RecordCard
              key={`back-${row.customerId}`}
              tone="amber"
              title={row.customerName}
              lines={[`Sale ${rupee(row.sale)}`, `${row.invoiceCount} bills`]}
            />
          ))}
          {report.outstanding ? (
            <>
              <Text style={styles.section}>Outstanding balances</Text>
              <Text style={styles.note}>
                Current {rupee(report.outstanding.buckets.current)} · 31–60{' '}
                {rupee(report.outstanding.buckets.days31to60)} · 61–90{' '}
                {rupee(report.outstanding.buckets.days61to90)} · 90+{' '}
                {rupee(report.outstanding.buckets.days90plus)}
              </Text>
              {report.outstanding.rows.map((row) => (
                <RecordCard
                  key={`due-${row.customerId}`}
                  tone="navy"
                  title={row.customerName}
                  badge={statusLabel(row.status)}
                  lines={[
                    `Pending Days ${row.pendingDays === 1 ? '1 Day' : `${row.pendingDays} Days`}`,
                    `Outstanding ${rupee(row.total)}`,
                  ]}
                />
              ))}
            </>
          ) : null}
          <Text style={styles.section}>Inactive customers</Text>
          {report.inactive.map((row) => (
            <RecordCard
              key={`quiet-${row.customerId}`}
              title={row.customerName}
              lines={[
                row.lastVisit ? `Last visit ${row.lastVisit.slice(0, 10)}` : 'Never visited',
                ...(showBalance ? [`Outstanding ${rupee(row.outstanding)}`] : []),
              ]}
            />
          ))}
        </>
      ) : error ? null : (
        <Text style={styles.note}>Loading the report…</Text>
      )}
    </ScreenScaffold>
  );
}

export function AgingReportScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const [report, setReport] = useState<AgingReport | null>(null);
  const [credit, setCredit] = useState<CreditReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    void Promise.all([loadShopAging(), loadCreditReport()])
      .then(([aging, creditReport]) => {
        setReport(aging);
        setCredit(creditReport);
        setError(null);
      })
      .catch((caught: unknown) => {
        setError(
          caught instanceof Error ? caught.message : 'The aging report could not be loaded.',
        );
      });
  }, []);

  return (
    <ScreenScaffold title="Aging report" onBack={onBack}>
      <Text style={styles.note}>Outstanding customer balances by age.</Text>
      <ExportButtons
        busy={exporting}
        onExport={(format) => {
          setExporting(true);
          setError(null);
          void downloadAgingFile(format)
            .catch((caught: unknown) =>
              setError(
                caught instanceof Error ? caught.message : 'The file could not be downloaded',
              ),
            )
            .finally(() => setExporting(false));
        }}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.note}>{notice}</Text> : null}
      {report ? (
        <>
          <View style={styles.wrap}>
            <StatTile label="Current" value={rupee(report.buckets.current)} />
            <StatTile label="31–60" value={rupee(report.buckets.days31to60)} />
            <StatTile label="61–90" value={rupee(report.buckets.days61to90)} />
            <StatTile label="90+" value={rupee(report.buckets.days90plus)} />
          </View>
          {report.rows.map((row) => (
            <RecordCard
              key={row.customerId}
              title={row.customerName}
              badge={statusLabel(row.status)}
              tone={
                row.status === 'OVERDUE' ? 'red' : row.status === 'DAYS_31_60' ? 'amber' : 'teal'
              }
              lines={[
                `Pending Days ${row.pendingDays === 1 ? '1 Day' : `${row.pendingDays} Days`}`,
                `Total ${rupee(row.total)} · due ${row.dueOn}`,
              ]}
            >
              <View style={styles.actionRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void sendPaymentReminders([row.customerId])
                      .then(() => setNotice(`Reminder sent to ${row.customerName}.`))
                      .catch((caught: unknown) =>
                        setError(
                          caught instanceof Error
                            ? caught.message
                            : 'The reminder could not be sent.',
                        ),
                      );
                  }}
                  style={styles.remind}
                >
                  <Text style={styles.remindText}>Remind</Text>
                </Pressable>
              </View>
            </RecordCard>
          ))}
        </>
      ) : error ? null : (
        <Text style={styles.note}>Loading the report…</Text>
      )}
      {credit ? (
        <>
          <Text style={styles.section}>Credit</Text>
          {credit.rows.map((row) => (
            <RecordCard
              key={row.customerId}
              title={row.customerName}
              badge={row.risk}
              lines={[`Total ${rupee(row.total)}`]}
            />
          ))}
        </>
      ) : null}
    </ScreenScaffold>
  );
}

function DateRange({
  from,
  to,
  onFrom,
  onTo,
  onApply,
}: {
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  onApply: () => void;
}): React.ReactElement {
  const fromRef = useRef<TextInput>(null);
  const toRef = useRef<TextInput>(null);
  return (
    <View style={styles.range}>
      <TextInput
        ref={fromRef}
        accessibilityLabel="From"
        onChangeText={onFrom}
        placeholder="From YYYY-MM-DD"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={from}
        {...nextFieldProps(toRef)}
      />
      <TextInput
        ref={toRef}
        accessibilityLabel="To"
        onChangeText={onTo}
        placeholder="To YYYY-MM-DD"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={to}
        {...nextFieldProps()}
      />
      <Pressable accessibilityRole="button" onPress={onApply} style={styles.apply}>
        <Text style={styles.applyText}>Apply</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.ink2, fontSize: 14 },
  error: { color: colors.red, fontSize: 14 },
  section: { color: colors.ink, fontSize: 16, fontWeight: '700', marginTop: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  range: { gap: 8 },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.ink,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  apply: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
  },
  applyText: { color: colors.white, fontWeight: '700' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  remind: {
    alignSelf: 'flex-start',
    backgroundColor: colors.white,
    borderColor: colors.blue,
    borderRadius: 8,
    borderWidth: 2,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  remindText: { color: colors.blue, fontWeight: '700' },
});
