import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { JOB_STATUS_LABEL, type LabBill } from '@optiworld/shared';

import { RecordCard } from '../../components/shared';
import { downloadLabBillFile } from '../../services/download-file';
import { loadLabBills, loadRetailerLabBills } from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { ExportButtons } from '../shared/ExportButtons';
import { ScreenScaffold } from '../shared/ScreenScaffold';
import { nextFieldProps } from '../../utils/next-field';
import { RevealSection } from '../../utils/reveal-section';

const STATUS_LABEL: Record<LabBill['status'], string> = {
  OPEN: 'Open',
  ISSUED: 'Issued',
  CLEARED: 'Paid',
  VOID: 'Rejected',
};

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function LabBillList({
  kind,
  onBack,
  canExport = false,
}: {
  kind: 'retailer' | 'lab';
  onBack: () => void;
  canExport?: boolean;
}): React.ReactElement {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [applied, setApplied] = useState<{ from?: string; to?: string }>({});
  const [rows, setRows] = useState<LabBill[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const fromRef = useRef<TextInput>(null);
  const toRef = useRef<TextInput>(null);

  useEffect(() => {
    const load = kind === 'lab' ? loadLabBills(applied) : loadRetailerLabBills(applied);
    void load
      .then((bills) => {
        setRows(bills);
        setError(null);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'Lab bills could not be loaded.');
      });
  }, [applied, kind]);

  return (
    <ScreenScaffold title="Lab bills" onBack={onBack}>
      <Text style={styles.note}>
        {kind === 'lab'
          ? 'Bills for shops and walk-in work. Paid means this laboratory marked the bill clear.'
          : 'Charges from laboratories. An issued bill is an expense. Paid means the laboratory marked it clear.'}
      </Text>
      <TextInput
        ref={fromRef}
        accessibilityLabel="From"
        onChangeText={setFrom}
        placeholder="From YYYY-MM-DD"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={from}
        {...nextFieldProps(toRef)}
      />
      <TextInput
        ref={toRef}
        accessibilityLabel="To"
        onChangeText={setTo}
        placeholder="To YYYY-MM-DD"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={to}
        {...nextFieldProps()}
      />
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if ((from.trim() && !to.trim()) || (!from.trim() && to.trim())) {
            setError('Choose both a start date and an end date.');
            return;
          }
          setApplied({
            ...(from.trim() ? { from: from.trim() } : {}),
            ...(to.trim() ? { to: to.trim() } : {}),
          });
        }}
        style={styles.apply}
      >
        <Text style={styles.applyText}>Apply</Text>
      </Pressable>
      {canExport ? (
        <ExportButtons
          busy={exporting}
          onExport={(format) => {
            setExporting(true);
            setError(null);
            void downloadLabBillFile(kind, format, applied)
              .catch((caught: unknown) =>
                setError(
                  caught instanceof Error ? caught.message : 'The file could not be downloaded',
                ),
              )
              .finally(() => setExporting(false));
          }}
        />
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {rows === null && !error ? <Text style={styles.note}>Loading lab bills…</Text> : null}
      {rows?.length === 0 ? <Text style={styles.note}>No lab bills in this view.</Text> : null}
      {rows?.map((bill) => {
        const party =
          kind === 'lab' ? (bill.retailerName ?? bill.clientName ?? 'Walk-in') : bill.labName;
        const services =
          bill.lines.map((line) => `${line.serviceName} × ${line.quantity}`).join(', ') || '—';
        const open = openId === bill.id;
        return (
          <RecordCard
            key={bill.id}
            badge={STATUS_LABEL[bill.status]}
            onPress={() => setOpenId(open ? null : bill.id)}
            title={bill.referenceNumber}
            tone={bill.status === 'VOID' ? 'red' : bill.status === 'CLEARED' ? 'teal' : 'amber'}
            lines={[
              bill.patientName,
              party,
              services,
              `${rupee(bill.total)} · opened ${bill.createdAt.slice(0, 10)}`,
              `Job ${JOB_STATUS_LABEL[bill.jobStatus]}`,
            ]}
          >
            <RevealSection open={open}>
              <View style={styles.detail}>
                <Text style={styles.detailText}>{bill.jobSummary || 'No job summary.'}</Text>
                <Text style={styles.detailText}>Phone {bill.patientPhone || '—'}</Text>
                <Text style={styles.detailText}>
                  Discount {rupee(bill.discount)}
                  {bill.discountReason ? ` · ${bill.discountReason}` : ''}
                </Text>
                <Text style={styles.detailText}>Paid {rupee(bill.amountPaid)}</Text>
                {bill.lines.map((line) => (
                  <Text key={line.id} style={styles.detailText}>
                    {line.serviceName} · {line.quantity} × {rupee(line.unitPrice)} ={' '}
                    {rupee(line.lineTotal)}
                  </Text>
                ))}
                {bill.adjustments.map((adjustment) => (
                  <Text key={adjustment.id} style={styles.detailText}>
                    {adjustment.note} · {rupee(adjustment.amount)}
                  </Text>
                ))}
              </View>
            </RevealSection>
          </RecordCard>
        );
      })}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.ink2, fontSize: 14 },
  error: { color: colors.red, fontSize: 14 },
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
  detail: { gap: 4, marginTop: 8 },
  detailText: { color: colors.ink2, fontSize: 14 },
});
