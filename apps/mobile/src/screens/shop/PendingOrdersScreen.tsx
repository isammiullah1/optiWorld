import { useCallback, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { moneyToCents, type PendingOrderRow } from '@optiworld/shared';

import { ScreenScaffold } from '../shared/ScreenScaffold';
import { handOverPendingOrder, loadPendingOrders } from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';
import { nextFieldProps } from '../../utils/next-field';

export function PendingOrdersScreen({
  onBack,
  onOpenBill,
}: {
  onBack: () => void;
  onOpenBill: (invoiceId: string, intent?: 'view' | 'pay') => void;
}): ReactElement {
  const [orders, setOrders] = useState<PendingOrderRow[]>([]);
  const [creditDue, setCreditDue] = useState('0.00');
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [handedOver, setHandedOver] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const list = await loadPendingOrders();
      setOrders(list.orders);
      setCreditDue(list.creditDue);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Pending orders could not be loaded');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  async function handOver(order: PendingOrderRow): Promise<void> {
    const due = order.outstanding !== '0.00';
    setBusyId(order.id);
    setError(null);
    try {
      await handOverPendingOrder(order.id, {
        ...(due && amount.trim().length > 0 ? { amountReceived: amount.trim() } : {}),
      });
      setOpenId(null);
      setAmount('');
      setHandedOver(
        `Invoice #${order.invoiceNumber} is in Sales. Search Sales by that invoice number.`,
      );
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The order could not be handed over');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ScreenScaffold title="Pending orders" onBack={onBack}>
      <Text style={styles.lead}>
        Bills that are not handed over yet. Each one is already a sale. After handover, find it in
        Sales by invoice number. Credit still due {creditDue}.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {handedOver ? <Text style={styles.lead}>{handedOver}</Text> : null}
      {orders.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.title}>No pending orders</Text>
          <Text style={styles.meta}>
            Tick Not handed over yet on a bill to keep it in this queue.
          </Text>
        </View>
      ) : (
        orders.map((order) => {
          const open = openId === order.id;
          return (
            <View key={order.id} style={styles.card}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setOpenId(open ? null : order.id);
                  setAmount(order.outstanding === '0.00' ? '' : order.outstanding);
                }}
                style={styles.row}
              >
                <View style={styles.grow}>
                  <Text style={styles.title}>
                    #{order.invoiceNumber} {order.customerName}
                  </Text>
                  <Text style={styles.meta}>{order.holdLabel}</Text>
                </View>
                <View>
                  <Text style={styles.title}>{order.total}</Text>
                  <Text style={order.outstanding === '0.00' ? styles.paid : styles.due}>
                    {order.outstanding === '0.00' ? 'Paid' : `Due ${order.outstanding}`}
                  </Text>
                </View>
              </Pressable>
              {open ? (
                <View style={styles.open}>
                  <Text style={styles.meta}>
                    {order.blockedReason ??
                      'Hand over when the customer collects the order. A remaining balance can stay on credit.'}
                  </Text>
                  {order.canHandOver && order.outstanding !== '0.00' ? (
                    <TextInput
                      accessibilityLabel="Amount received now"
                      keyboardType="decimal-pad"
                      onChangeText={setAmount}
                      placeholder="Amount received now"
                      placeholderTextColor={colors.ink3}
                      style={styles.input}
                      value={amount}
                      {...nextFieldProps()}
                    />
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onOpenBill(order.id, 'view')}
                    style={styles.secondary}
                  >
                    <Text style={styles.secondaryText}>Open bill</Text>
                  </Pressable>
                  {order.outstanding !== '0.00' ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => onOpenBill(order.id, 'pay')}
                      style={styles.secondary}
                    >
                      <Text style={styles.secondaryText}>Collect balance</Text>
                    </Pressable>
                  ) : null}
                  {order.canHandOver ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busyId === order.id || !validAmount(amount, order.outstanding)}
                      onPress={() => {
                        void handOver(order);
                      }}
                      style={styles.button}
                    >
                      <Text style={styles.buttonText}>
                        {busyId === order.id ? 'Saving…' : 'Mark handed over'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </ScreenScaffold>
  );
}

function validAmount(amount: string, outstanding: string): boolean {
  const value = amount.trim();
  if (value.length === 0) {
    return true;
  }
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) {
    return false;
  }
  return moneyToCents(value) <= moneyToCents(outstanding);
}

const styles = StyleSheet.create({
  lead: { color: colors.ink2, fontSize: 14 },
  error: { color: colors.red, fontSize: 14 },
  card: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  row: { alignItems: 'flex-start', flexDirection: 'row', gap: 12, minHeight: 44 },
  grow: { flex: 1, minWidth: 0 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.ink2, fontSize: 13 },
  due: { color: colors.amber, fontSize: 12, fontWeight: '600', textAlign: 'right' },
  paid: { color: colors.teal, fontSize: 12, fontWeight: '600', textAlign: 'right' },
  open: { gap: 8 },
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
  secondary: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  secondaryText: { color: colors.ink2, fontSize: 15, fontWeight: '600' },
  button: {
    alignItems: 'center',
    backgroundColor: colors.teal,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '600' },
});
