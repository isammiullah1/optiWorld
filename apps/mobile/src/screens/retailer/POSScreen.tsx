import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NavigationAction } from '@react-navigation/native';
import { format } from 'date-fns';
import {
  billPrescriptionSlotCount,
  cartFitsStockFloor,
  categoryRequiresPrescription,
  centsToMoney,
  fitPrescriptionSlots,
  labQuantityIssue,
  nextOpenPrescriptionSlot,
  maxLineQuantityForStock,
  moneyToCents,
  REPEAT_PRESCRIPTION_AND_LAB_LABEL,
  isShopPhone,
  nationalPhoneDigits,
  outOfStockPrompt,
  customerSearchHitFromCache,
  phoneNumberMatches,
  stockFloorDialogCopy,
  unitsBeforeStockFloor,
  resolveDiscountCents,
  type ConnectedLab,
  type CustomerSearchHit,
  type InventorySearchHit,
  type ItemPrescription,
  type RetailerSettings,
  type SavedPrescription,
  type ShopLabService,
} from '@optiworld/shared';

import { QuantityInput } from '../../components/retailer/QuantityInput';
import { AppHeader, ConfirmSheet } from '../../components/shared';
import { GlassCard, PastelWash } from '../../components/shared/PastelGlass';
import {
  createMobileCustomer,
  loadAllMobileCustomers,
  loadMobileCustomer,
  loadMobilePrescriptions,
  saveMobilePrescription,
  updateMobileCustomer,
  updateMobilePrescription,
} from '../../services/customers';
import { loadBillPad, loadShopLabServices } from '../../services/feature-api';
import {
  createMobileInvoice,
  loadMobileLabRateCard,
  loadMobileLabs,
  searchMobileCustomers,
  searchMobileInventory,
} from '../../services/pos-billing';
import { readLocalCatalog, recordCartSale, syncShopData } from '../../services/pos-sync';
import { useSessionValue } from '../../navigation/session';
import { useConnectivityStore } from '../../store/connectivity.store';
import { colors } from '../../theme/colors';
import { billFieldBorder, glass } from '../../theme/glass';
import { nextFieldProps } from '../../utils/next-field';
import { RevealScrollView, RevealSection } from '../../utils/reveal-section';
import {
  BillCustomerFields,
  customerFieldIssues,
  draftFromHit,
  EMPTY_BILL_CUSTOMER,
  type BillCustomerDraft,
} from './BillCustomerFields';
import {
  hasFilledPrescription,
  linePrescription,
  LinePrescriptionPanel,
  prescriptionLabel,
  type BillLinePrescription,
} from './BillPrescription';
import { ShopLabJobs, shopJobPrices } from './ShopLabJobs';
import { type CartLine } from './CartScreen';

type PosScreenProps = {
  onReceipt: (target: { invoiceId?: string; localId?: string; localRef?: string }) => void;
  onBack: () => void;
  presetCustomerId?: string;
};

export function POSScreen({ onReceipt, onBack, presetCustomerId }: PosScreenProps): ReactElement {
  const orgType = useSessionValue().user?.orgType ?? null;
  const offline = !useConnectivityStore((state) => state.isOnline);
  const scrollRef = useRef<ScrollView>(null);
  const itemsOffset = useRef(0);
  const refreshPendingCount = useConnectivityStore((state) => state.refreshPendingCount);
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<InventorySearchHit[]>([]);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [stockPrompt, setStockPrompt] = useState<StockPrompt | null>(null);
  const stockRef = useRef(new Map<string, number>());
  const [draft, setDraft] = useState<BillCustomerDraft>(EMPTY_BILL_CUSTOMER);
  const [customers, setCustomers] = useState<CustomerSearchHit[]>([]);
  const [customerLookup, setCustomerLookup] = useState('');
  const [match, setMatch] = useState<CustomerSearchHit | null>(null);
  const [ignoredMatch, setIgnoredMatch] = useState<string | null>(null);
  const [customerIssues, setCustomerIssues] = useState<{
    name?: string;
    whatsapp?: string;
    phone?: string;
    gender?: string;
    dateOfBirth?: string;
  }>({});
  const [payment, setPayment] = useState<'CASH' | 'CREDIT'>('CASH');
  const [amountReceived, setAmountReceived] = useState('0');
  const [discountMode, setDiscountMode] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [discountValue, setDiscountValue] = useState('');
  const [deliverNow, setDeliverNow] = useState(false);
  const [handoverPending, setHandoverPending] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryCharge, setDeliveryCharge] = useState('');
  const deliveryAddressRef = useRef<TextInput>(null);
  const deliveryChargeRef = useRef<TextInput>(null);
  const queryRef = useRef<TextInput>(null);
  const discountRef = useRef<TextInput>(null);
  const amountReceivedRef = useRef<TextInput>(null);
  const [assignAll, setAssignAll] = useState(false);
  const [billLabId, setBillLabId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [labs, setLabs] = useState<ConnectedLab[]>([]);
  const [labsReady, setLabsReady] = useState(false);
  const [sendOwnLab, setSendOwnLab] = useState(false);
  const [shopServices, setShopServices] = useState<ShopLabService[]>([]);
  const [servicesByLab, setServicesByLab] = useState<
    Record<string, Array<{ id: string; name: string; price: string }>>
  >({});
  const [rxTarget, setRxTarget] = useState<{ lineId: string; slot: number } | null>(null);
  const [savedPrescriptions, setSavedPrescriptions] = useState<SavedPrescription[]>([]);
  const [shop, setShop] = useState<RetailerSettings | null>(null);
  const [catalogReady, setCatalogReady] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const navigation = useNavigation();
  const dirtyRef = useRef(false);
  const allowLeaveRef = useRef(false);
  const confirmLeaveRef = useRef(false);
  const pendingActionRef = useRef<NavigationAction | null>(null);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  confirmLeaveRef.current = confirmLeave;

  useEffect(() => {
    let cancelled = false;
    void syncShopData(orgType)
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) {
          setCatalogReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [orgType]);

  useEffect(() => {
    if (!presetCustomerId) {
      return;
    }
    void loadMobileCustomer(presetCustomerId)
      .then((profile) => {
        setDraft({
          id: profile.id,
          name: profile.name,
          phone: profile.phone ?? '',
          whatsappNumber: profile.whatsappNumber ?? '',
          gender: profile.gender ?? '',
          dateOfBirth: profile.dateOfBirth ?? '',
          age: '',
          referredBy: profile.referredBy ?? '',
          creditLimit: profile.creditLimit,
          outstanding: profile.outstanding,
        });
      })
      .catch(() => undefined);
  }, [presetCustomerId]);

  useEffect(() => {
    if (!draft.id || offline) {
      setSavedPrescriptions([]);
      return;
    }
    void loadMobilePrescriptions(draft.id)
      .then(setSavedPrescriptions)
      .catch(() => setSavedPrescriptions([]));
  }, [draft.id, offline]);

  useEffect(() => {
    if (!catalogReady || offline) {
      return;
    }
    void loadMobileLabs()
      .then((rows) => {
        setLabs(rows);
        setLabsReady(true);
        if (rows.length === 0) {
          void loadShopLabServices()
            .then((services) => setShopServices(services.filter((row) => row.isActive)))
            .catch(() => setShopServices([]));
        } else {
          void Promise.all(
            rows.map(async (lab) => {
              const services = await loadMobileLabRateCard(lab.id).catch(() => []);
              return [lab.id, services] as const;
            }),
          ).then((entries) => {
            const next: Record<string, Array<{ id: string; name: string; price: string }>> = {};
            for (const [labId, services] of entries) {
              next[labId] = services.map((service) => ({
                id: service.id,
                name: service.name,
                price: service.price,
              }));
            }
            setServicesByLab(next);
          });
        }
      })
      .catch(() => {
        setLabs([]);
        setLabsReady(false);
      });
    void loadBillPad()
      .then(setShop)
      .catch(() => setShop(null));
  }, [catalogReady, offline]);

  useEffect(() => {
    if (!catalogReady) {
      return;
    }
    void loadCatalog(query, offline).then(setProducts);
  }, [catalogReady, query, offline]);

  useEffect(() => {
    for (const product of products) {
      stockRef.current.set(product.id, product.stockQty);
    }
  }, [products]);

  const totals = useMemo(() => {
    const subtotal = lines.reduce(
      (sum, line) => sum + moneyToCents(line.unitPrice || '0') * line.quantity,
      0,
    );
    const discount = resolveDiscountCents(subtotal, discountMode, discountValue);
    const chargeOk = /^\d{1,10}(\.\d{1,2})?$/.test(deliveryCharge.trim());
    const delivery = deliverNow && chargeOk ? moneyToCents(deliveryCharge.trim()) : 0;
    return {
      subtotal: centsToMoney(subtotal),
      discount: centsToMoney(discount),
      delivery: centsToMoney(delivery),
      total: centsToMoney(Math.max(0, subtotal - discount) + delivery),
    };
  }, [deliverNow, deliveryCharge, discountMode, discountValue, lines]);

  const results = query.trim().length > 0 ? products.slice(0, 6) : [];
  const customerMatches = draft.id ? [] : customers.slice(0, 6);
  const labLines = lines.filter((line) =>
    categoryRequiresPrescription(line.category, line.productName, line.prescriptionRequired),
  );
  const saleBlock =
    lines
      .map((line) =>
        lineCompleteIssue(line, {
          sendOwnLab: labsReady && labs.length === 0 && sendOwnLab,
          assignAllToLab: assignAll,
        }),
      )
      .find((issue) => issue !== null) ??
    (labsReady && labs.length === 0 && sendOwnLab ? shopServiceProblem(lines, shopServices) : null);
  const chargeOk = /^\d{1,10}(\.\d{1,2})?$/.test(deliveryCharge.trim());
  const handoverLocked =
    sendOwnLab ||
    assignAll ||
    deliverNow ||
    lines.some((line) => line.prescriptions.some((slot) => Boolean(slot?.labOrgId)));
  const holdHandover = handoverPending || handoverLocked;
  dirtyRef.current = billHasEnteredContent({
    query,
    draft,
    lines,
    payment,
    amountReceived,
    discountValue,
    deliverNow,
    deliveryAddress,
    deliveryCharge,
    sendOwnLab,
    assignAll,
    billLabId,
    stockPromptOpen: stockPrompt !== null,
  });

  const stayOnBill = useCallback((): void => {
    setConfirmLeave(false);
    pendingActionRef.current = null;
  }, []);

  const leaveBillNow = useCallback((): void => {
    setConfirmLeave(false);
    allowLeaveRef.current = true;
    const pending = pendingActionRef.current;
    pendingActionRef.current = null;
    if (pending) {
      navigation.dispatch(pending);
      return;
    }
    onBackRef.current();
  }, [navigation]);

  const requestLeave = useCallback((): void => {
    if (confirmLeaveRef.current) {
      stayOnBill();
      return;
    }
    if (!dirtyRef.current) {
      allowLeaveRef.current = true;
      onBackRef.current();
      return;
    }
    pendingActionRef.current = null;
    setConfirmLeave(true);
  }, [stayOnBill]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (!dirtyRef.current || allowLeaveRef.current) {
        return;
      }
      event.preventDefault();
      pendingActionRef.current = event.data.action;
      setConfirmLeave(true);
    });
    return unsubscribe;
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        requestLeave();
        return true;
      });
      return () => subscription.remove();
    }, [requestLeave]),
  );

  useEffect(() => {
    if (!deliverNow) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      deliveryAddressRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [deliverNow]);

  useEffect(() => {
    if (draft.id || draft.name.trim().length === 0 || !catalogReady) {
      return;
    }
    const needle = draft.name;
    const handle = setTimeout(() => {
      void loadCustomers(needle, offline, orgType).then((rows) => {
        setCustomers(rows);
        setCustomerLookup(needle);
      });
    }, 200);
    return () => clearTimeout(handle);
  }, [catalogReady, draft.id, draft.name, offline, orgType]);

  function commitProduct(product: InventorySearchHit): void {
    const lineId = newLocalId();
    setLines((current) => [
      ...current,
      {
        lineId,
        inventoryBatchId: product.id,
        priceCode: product.priceCode,
        productName: product.productName,
        category: product.category,
        prescriptionRequired: product.prescriptionRequired,
        unitPrice: product.salePrice,
        quantity: 1,
        prescriptions: [null],
      },
    ]);
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, itemsOffset.current - 8), animated: true });
    }, 60);
  }

  function addProduct(product: InventorySearchHit): void {
    Keyboard.dismiss();
    setQuery('');
    stockRef.current.set(product.id, product.stockQty);
    const already = lines.reduce(
      (sum, line) => (line.inventoryBatchId === product.id ? sum + line.quantity : sum),
      0,
    );
    const available = product.stockQty - already;
    const decision = outOfStockPrompt(available, 1);
    if (decision === 'none') {
      commitProduct(product);
      return;
    }
    setStockPrompt({
      mode: decision,
      productName: product.productName,
      stock: product.stockQty,
      allowance: unitsBeforeStockFloor(available),
      ...(decision === 'confirm' ? { accept: () => commitProduct(product) } : {}),
    });
  }

  function writeSlot(
    id: string,
    slot: number,
    prescription: ReturnType<typeof linePrescription> | null,
  ): void {
    setLines((current) =>
      current.map((line) => {
        if (line.lineId !== id) {
          return line;
        }
        const prescriptions = fitPrescriptionSlots(line.prescriptions, lineSlotCount(line));
        prescriptions[slot] = prescription;
        return { ...line, prescriptions };
      }),
    );
    setRxTarget(null);
  }

  function attachLinePrescription(
    id: string,
    slot: number,
    value: SavedPrescription | ItemPrescription,
    labOrgId: string,
  ): void {
    const savedId = 'source' in value ? value.id : undefined;
    const chosenLab = labOrgId.length > 0 ? labOrgId : undefined;
    const apply = (prescription: ReturnType<typeof linePrescription>): void => {
      writeSlot(id, slot, prescription);
    };
    if (savedId || !draft.id || offline) {
      apply(linePrescription(value, savedId, chosenLab));
      return;
    }
    void saveMobilePrescription(draft.id, value)
      .then((created) => {
        setSavedPrescriptions((current) => [
          created,
          ...current.filter((entry) => entry.id !== created.id),
        ]);
        apply(linePrescription(created, created.id, chosenLab));
      })
      .catch((reason: unknown) => {
        apply(linePrescription(value, undefined, chosenLab));
        setError(reason instanceof Error ? reason.message : 'The prescription could not be saved.');
      });
  }

  function fillSavedCustomer(entry: CustomerSearchHit): void {
    setDraft(draftFromHit(entry));
    setMatch(null);
    setIgnoredMatch(null);
    setCustomerIssues({});
    if (offline) {
      return;
    }
    void loadMobileCustomer(entry.id)
      .then((profile) => {
        setDraft((current) =>
          current.id === profile.id
            ? {
                id: profile.id,
                name: profile.name,
                phone: profile.phone ?? '',
                whatsappNumber: profile.whatsappNumber ?? '',
                gender: profile.gender ?? '',
                dateOfBirth: profile.dateOfBirth ?? '',
                age: '',
                referredBy: profile.referredBy ?? '',
                creditLimit: profile.creditLimit,
                outstanding: profile.outstanding,
              }
            : current,
        );
      })
      .catch(() => undefined);
  }

  function considerContact(number: string, linkedId: string | null): void {
    void findSavedContact(number, offline).then((found) => {
      const key = `${found?.id ?? ''}:${nationalPhoneDigits(number)}`;
      if (!found || linkedId === found.id || ignoredMatch === key) {
        return;
      }
      setMatch(found);
    });
  }

  async function resolveCustomerId(): Promise<string> {
    if (draft.id) {
      if (!offline) {
        await updateMobileCustomer(draft.id, {
          ...(draft.gender ? { gender: draft.gender } : {}),
          ...(draft.dateOfBirth ? { dateOfBirth: draft.dateOfBirth } : {}),
          ...(draft.referredBy.trim() ? { referredBy: draft.referredBy.trim() } : {}),
          whatsappNumber: draft.whatsappNumber.trim(),
        });
      }
      return draft.id;
    }
    const found =
      (await findSavedContact(draft.phone, offline)) ??
      (await findSavedContact(draft.whatsappNumber, offline));
    const contactKey = nationalPhoneDigits(draft.phone || draft.whatsappNumber);
    if (found && ignoredMatch !== `${found.id}:${contactKey}`) {
      setMatch(found);
      throw new Error('This contact is already on file.');
    }
    if (offline) {
      throw new Error('Connect to the internet to add a customer.');
    }
    const created = await createMobileCustomer({
      name: draft.name.trim(),
      ...(draft.phone.trim() ? { phone: draft.phone.trim() } : {}),
      whatsappNumber: draft.whatsappNumber.trim(),
      ...(draft.gender ? { gender: draft.gender } : {}),
      ...(draft.dateOfBirth ? { dateOfBirth: draft.dateOfBirth } : {}),
      ...(draft.referredBy.trim() ? { referredBy: draft.referredBy.trim() } : {}),
      creditLimit: draft.creditLimit || '0.00',
      currentCredit: '0.00',
    });
    setDraft((current) => ({
      ...current,
      id: created.id,
      outstanding: created.outstanding,
      creditLimit: created.creditLimit,
    }));
    return created.id;
  }

  function setRepeatPrescription(id: string, repeat: boolean): void {
    setLines((current) =>
      current.map((line) => {
        if (line.lineId !== id) {
          return line;
        }
        if (repeat && line.quantity > 1) {
          const first =
            line.prescriptions.find((slot) => slot !== null && hasFilledPrescription(slot)) ??
            line.prescriptions[0] ??
            null;
          return {
            ...line,
            repeatPrescriptionAndLab: true,
            prescriptions: [first],
          };
        }
        return {
          ...line,
          repeatPrescriptionAndLab: false,
          prescriptions: fitPrescriptionSlots(line.prescriptions, line.quantity),
        };
      }),
    );
    setRxTarget((current) => (current?.lineId === id ? null : current));
  }

  function toggleShopService(lineId: string, slot: number, serviceId: string): void {
    setLines((current) =>
      current.map((line) => {
        const reading = line.prescriptions[slot];
        if (line.lineId !== lineId || !reading) {
          return line;
        }
        const selected = reading.labServiceIds ?? [];
        const labServiceIds = selected.includes(serviceId)
          ? selected.filter((id) => id !== serviceId)
          : [...selected, serviceId];
        const prescriptions = [...line.prescriptions];
        prescriptions[slot] = { ...reading, labServiceIds };
        return { ...line, prescriptions };
      }),
    );
  }

  function setShopServicePrice(
    lineId: string,
    slot: number,
    serviceId: string,
    price: string,
  ): void {
    setLines((current) =>
      current.map((line) => {
        const reading = line.prescriptions[slot];
        if (line.lineId !== lineId || !reading) {
          return line;
        }
        const labServicePrices = [
          ...(reading.labServicePrices ?? []).filter((row) => row.serviceId !== serviceId),
          { serviceId, price },
        ];
        const prescriptions = [...line.prescriptions];
        prescriptions[slot] = { ...reading, labServicePrices };
        return { ...line, prescriptions };
      }),
    );
  }

  async function complete(): Promise<void> {
    if (busy) {
      return;
    }
    if (lines.length === 0) {
      return;
    }
    const issues = customerFieldIssues(draft);
    if (issues) {
      setCustomerIssues(issues);
      setError(null);
      return;
    }
    setCustomerIssues({});
    if (match) {
      setError('Confirm the customer already on file, or edit this as a new customer.');
      return;
    }
    const address = deliveryAddress.trim();
    const chargeText = deliveryCharge.trim();
    if (deliverNow && !address) {
      setError('Enter the delivery address.');
      return;
    }
    if (deliverNow && !/^\d{1,10}(\.\d{1,2})?$/.test(chargeText)) {
      setError('Enter the delivery charges.');
      return;
    }
    const badRate = lines.find((line) => !/^\d{1,10}(\.\d{1,2})?$/.test(line.unitPrice.trim()));
    if (badRate) {
      setError(`Enter a rate for ${badRate.productName}.`);
      return;
    }
    const receivedText = amountReceived.trim();
    const receivedCents = /^\d{1,10}(\.\d{1,2})?$/.test(receivedText)
      ? moneyToCents(receivedText)
      : null;
    if (
      payment === 'CREDIT' &&
      (receivedCents === null || receivedCents > moneyToCents(totals.total))
    ) {
      setError('Enter an amount from zero up to the bill total.');
      return;
    }
    const labLines = lines.filter((line) =>
      categoryRequiresPrescription(line.category, line.productName, line.prescriptionRequired),
    );
    const ownLab = labsReady && labs.length === 0;
    const ownReady = lines.some((line) =>
      line.prescriptions.some((slot) => hasFilledPrescription(slot)),
    );
    const sendOwn = ownLab && sendOwnLab && ownReady;
    const blocked = lines
      .map((line) =>
        lineCompleteIssue(line, {
          sendOwnLab: ownLab && sendOwnLab,
          assignAllToLab: assignAll,
        }),
      )
      .find((issue) => issue !== null);
    if (blocked) {
      const missing = labLines.find((line) => missingSlot(line) !== null);
      const slot = missing ? missingSlot(missing) : null;
      if (missing && slot !== null) {
        setRxTarget({ lineId: missing.lineId, slot });
      }
      setError(blocked);
      return;
    }
    if (ownLab && sendOwnLab && !ownReady) {
      setError('Add a prescription before sending this bill to a lab.');
      return;
    }
    if (sendOwn) {
      const problem = shopServiceProblem(lines, shopServices);
      if (problem) {
        setError(problem);
        return;
      }
    }
    const sendToLab =
      !ownLab &&
      assignAll &&
      billLabId.length > 0 &&
      labLines.length > 0 &&
      labLines.every((line) => missingSlot(line) === null);
    if (!ownLab && labLines.length === 0 && assignAll) {
      setAssignAll(false);
    } else if (!ownLab && assignAll && !sendToLab) {
      const missing = labLines.find((line) => missingSlot(line) !== null);
      const slot = missing ? missingSlot(missing) : null;
      if (missing && slot !== null) {
        setRxTarget({ lineId: missing.lineId, slot });
        setError(
          missing.quantity > 1 && missing.repeatPrescriptionAndLab !== true
            ? `Add a prescription for each quantity of ${missing.productName} before sending this bill to a lab.`
            : `Add a prescription for ${missing.productName} before sending this bill to a lab.`,
        );
      } else {
        setError('Choose a laboratory for this bill, or leave the lab tick unmarked.');
      }
      return;
    }
    const deliveryFields = deliverNow
      ? { deliveryAddress: address, deliveryCharge: centsToMoney(moneyToCents(chargeText)) }
      : {};
    const floor = cartFitsStockFloor(lines, (batchId) => stockRef.current.get(batchId));
    if (!floor.ok) {
      const batchId = lines.find(
        (line) => line.productName === floor.productName,
      )?.inventoryBatchId;
      const stock = batchId ? (stockRef.current.get(batchId) ?? 0) : 0;
      setStockPrompt({
        mode: 'stop',
        productName: floor.productName,
        stock,
        allowance: unitsBeforeStockFloor(stock),
      });
      return;
    }
    const localId = newLocalId();
    const localRef = `LOC-${Date.now()}`;
    const items = lines.map((line) => {
      const slots = fitPrescriptionSlots(line.prescriptions, lineSlotCount(line)).map((slot) =>
        slot && hasFilledPrescription(slot) ? slot : null,
      );
      const first = slots.find((slot) => slot !== null);
      return {
        inventoryBatchId: line.inventoryBatchId,
        quantity: line.quantity,
        unitPrice: centsToMoney(moneyToCents(line.unitPrice || '0')),
        ...(first ? { prescription: first } : {}),
        ...(slots.some((slot) => slot !== null) ? { prescriptions: slots } : {}),
        ...(line.repeatPrescriptionAndLab === true && line.quantity > 1
          ? { repeatPrescriptionAndLab: true }
          : {}),
      };
    });
    setBusy(true);
    setError(null);
    try {
      const customerId = await resolveCustomerId();
      if (!offline) {
        const receipt = await createMobileInvoice({
          localId,
          customerId,
          paymentType: payment,
          discount: totals.discount,
          items,
          ...(payment === 'CREDIT' && receivedCents !== null
            ? { amountReceived: centsToMoney(receivedCents) }
            : {}),
          ...(sendOwn ? { sendPrescriptionToLab: true } : {}),
          ...(sendToLab ? { assignAllToLab: true, billLabOrgId: billLabId } : {}),
          ...(holdHandover ? { handoverPending: true } : {}),
          ...deliveryFields,
        });
        allowLeaveRef.current = true;
        dirtyRef.current = false;
        onReceipt({ invoiceId: receipt.id });
        return;
      }
      await recordCartSale({
        customerId,
        items,
        discount: totals.discount,
        status: payment === 'CREDIT' ? 'CREDIT' : 'PAID',
        localId,
        ...(sendOwn ? { sendPrescriptionToLab: true } : {}),
        ...(sendToLab ? { assignAllToLab: true, billLabOrgId: billLabId } : {}),
        ...(holdHandover ? { handoverPending: true } : {}),
        ...deliveryFields,
      });
      await refreshPendingCount();
      allowLeaveRef.current = true;
      dirtyRef.current = false;
      onReceipt({ localId, localRef });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The sale could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <PastelWash>
      <View style={styles.screen}>
        <AppHeader title="New bill" onBack={requestLeave} glassLook />
        <RevealScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          style={styles.screen}
        >
          {offline ? (
            <Text style={styles.banner}>Offline — invoice will sync when connected</Text>
          ) : null}
          <GlassCard strong style={styles.pad}>
            <View style={styles.padInner}>
              <View style={styles.billHead}>
                <View style={styles.mark}>
                  <Text style={styles.markText}>
                    {shopInitials(shop?.billHeading || shop?.businessName || 'Shop')}
                  </Text>
                </View>
                <View style={styles.billCopy}>
                  <Text numberOfLines={1} style={styles.billName}>
                    {shop?.billHeading || shop?.businessName || 'Shop'}
                  </Text>
                  <Text numberOfLines={1} style={styles.billTag}>
                    {shop?.billTagline || 'Optical bill'}
                  </Text>
                  <Text numberOfLines={1} style={styles.billContact}>
                    {shopContact(shop)}
                  </Text>
                </View>
                <View style={styles.billDate}>
                  <Text style={styles.billDateLabel}>DATE</Text>
                  <Text style={styles.billDateValue}>{format(new Date(), 'd MMM yyyy')}</Text>
                </View>
              </View>
              <BillCustomerFields
                compact={false}
                dateError={customerIssues.dateOfBirth}
                draft={draft}
                genderError={customerIssues.gender}
                match={match}
                nameError={customerIssues.name}
                onAge={(age) => setDraft((current) => ({ ...current, age }))}
                onDateOfBirth={(dateOfBirth) => {
                  setCustomerIssues((current) => ({ ...current, dateOfBirth: undefined }));
                  setDraft((current) => ({ ...current, dateOfBirth }));
                }}
                onEditMatch={() => {
                  if (!match) {
                    return;
                  }
                  setIgnoredMatch(
                    `${match.id}:${nationalPhoneDigits(draft.phone || draft.whatsappNumber)}`,
                  );
                  setMatch(null);
                  setDraft((current) => ({ ...current, id: null, outstanding: null }));
                }}
                onGender={(gender) => {
                  if (gender) {
                    setCustomerIssues((current) => ({ ...current, gender: undefined }));
                  }
                  setDraft((current) => ({ ...current, gender }));
                }}
                onName={(value) => {
                  if (value.trim().length > 0) {
                    setCustomerIssues((current) => ({ ...current, name: undefined }));
                  }
                  setError(null);
                  setDraft((current) => {
                    if (current.id && value !== current.name) {
                      return { ...current, name: value, id: null, outstanding: null };
                    }
                    return { ...current, name: value };
                  });
                }}
                onPhone={(value) => {
                  setMatch(null);
                  setCustomerIssues((current) => ({
                    ...current,
                    phone:
                      value.trim().length === 0 || isShopPhone(value) ? undefined : current.phone,
                  }));
                  setDraft((current) =>
                    current.phone === value
                      ? current
                      : { ...current, phone: value, id: null, outstanding: null },
                  );
                }}
                onPhoneBlur={() => {
                  const issues = customerFieldIssues(draft);
                  setCustomerIssues((current) => ({
                    ...current,
                    phone: draft.phone.trim().length === 0 ? undefined : issues?.phone,
                  }));
                  if (!draft.id) {
                    void considerContact(draft.phone, null);
                  }
                }}
                onPick={(entry) => {
                  fillSavedCustomer(entry);
                  setError(null);
                }}
                onUseMatch={() => {
                  if (!match) {
                    return;
                  }
                  fillSavedCustomer(match);
                }}
                onWhatsapp={(value) => {
                  setCustomerIssues((current) => ({
                    ...current,
                    whatsapp:
                      value.trim().length > 0 && isShopPhone(value) ? undefined : current.whatsapp,
                  }));
                  setDraft((current) => ({ ...current, whatsappNumber: value }));
                }}
                onWhatsappBlur={() => {
                  const issues = customerFieldIssues(draft);
                  setCustomerIssues((current) => ({
                    ...current,
                    whatsapp:
                      draft.whatsappNumber.trim().length === 0
                        ? current.whatsapp
                        : issues?.whatsapp,
                  }));
                  if (!draft.id) {
                    void considerContact(draft.whatsappNumber, draft.id);
                  }
                }}
                phoneError={customerIssues.phone}
                showEmpty={
                  !draft.id &&
                  draft.name.trim().length > 0 &&
                  customerLookup.trim() === draft.name.trim() &&
                  customerMatches.length === 0 &&
                  catalogReady
                }
                suggestions={customerMatches}
                whatsappError={customerIssues.whatsapp}
              />
              <View
                onLayout={(event) => {
                  itemsOffset.current = event.nativeEvent.layout.y;
                }}
                style={styles.table}
              >
                <View style={styles.tableHead}>
                  <Text style={[styles.headCell, styles.colNo]}>No.</Text>
                  <Text style={[styles.headCell, styles.colItem]}>Item</Text>
                  <Text style={[styles.headCell, styles.colQty]}>Qty</Text>
                  <Text style={[styles.headCell, styles.colRate]}>Rate</Text>
                  <Text style={[styles.headCell, styles.colAmount]}>Amount</Text>
                </View>
                {lines.map((line, index) => (
                  <View key={line.lineId}>
                    <View style={styles.tableRow}>
                      <Text style={[styles.cellNo, styles.colNo]}>{index + 1}</Text>
                      <View style={styles.colItem}>
                        <Text style={styles.itemName}>
                          {line.productName} {line.priceCode}
                        </Text>
                        <View style={styles.lineActions}>
                          {categoryRequiresPrescription(
                            line.category,
                            line.productName,
                            line.prescriptionRequired,
                          ) ? (
                            <PrescriptionActions
                              addSlot={nextOpenPrescriptionSlot(
                                line.prescriptions,
                                lineSlotCount(line),
                                hasFilledPrescription,
                              )}
                              line={line}
                              openSlot={rxTarget?.lineId === line.lineId ? rxTarget.slot : null}
                              onToggle={(slot) =>
                                setRxTarget((current) =>
                                  current?.lineId === line.lineId && current.slot === slot
                                    ? null
                                    : { lineId: line.lineId, slot },
                                )
                              }
                            />
                          ) : null}
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              setLines((current) =>
                                current.filter((entry) => entry.lineId !== line.lineId),
                              );
                              setRxTarget((current) =>
                                current?.lineId === line.lineId ? null : current,
                              );
                            }}
                          >
                            <Text style={styles.removeAction}>Remove</Text>
                          </Pressable>
                        </View>
                      </View>
                      <View style={styles.colQty}>
                        <QuantityInput
                          label={`Quantity for ${line.productName}`}
                          nextField={queryRef}
                          quantity={line.quantity}
                          maxQuantity={maxLineQuantityForStock(
                            stockRef.current.get(line.inventoryBatchId),
                            lines.reduce(
                              (sum, entry) =>
                                entry.inventoryBatchId === line.inventoryBatchId &&
                                entry.lineId !== line.lineId
                                  ? sum + entry.quantity
                                  : sum,
                              0,
                            ),
                          )}
                          onOverMax={() => {
                            const stock = stockRef.current.get(line.inventoryBatchId);
                            const others = lines.reduce(
                              (sum, entry) =>
                                entry.inventoryBatchId === line.inventoryBatchId &&
                                entry.lineId !== line.lineId
                                  ? sum + entry.quantity
                                  : sum,
                              0,
                            );
                            const available = (stock ?? 0) - others;
                            setStockPrompt({
                              mode: 'stop',
                              productName: line.productName,
                              stock: stock ?? 0,
                              allowance: unitsBeforeStockFloor(available),
                            });
                          }}
                          style={styles.cellInput}
                          onChange={(quantity) => {
                            if (!Number.isInteger(quantity) || quantity < 1) {
                              return;
                            }
                            const others = lines.reduce(
                              (sum, entry) =>
                                entry.inventoryBatchId === line.inventoryBatchId &&
                                entry.lineId !== line.lineId
                                  ? sum + entry.quantity
                                  : sum,
                              0,
                            );
                            const ceiling = maxLineQuantityForStock(
                              stockRef.current.get(line.inventoryBatchId),
                              others,
                            );
                            const next = Math.min(quantity, ceiling, 9999);
                            if (next < 1) {
                              return;
                            }
                            if (quantity > ceiling) {
                              const stock = stockRef.current.get(line.inventoryBatchId);
                              const available = (stock ?? 0) - others;
                              setStockPrompt({
                                mode: 'stop',
                                productName: line.productName,
                                stock: stock ?? 0,
                                allowance: unitsBeforeStockFloor(available),
                              });
                            }
                            setLines((current) =>
                              current.map((entry) =>
                                entry.lineId === line.lineId
                                  ? {
                                      ...entry,
                                      quantity: next,
                                      prescriptions: fitPrescriptionSlots(
                                        entry.prescriptions,
                                        next === 1
                                          ? 1
                                          : billPrescriptionSlotCount(
                                              next,
                                              entry.repeatPrescriptionAndLab === true,
                                            ),
                                      ),
                                      repeatPrescriptionAndLab:
                                        next > 1 ? entry.repeatPrescriptionAndLab === true : false,
                                    }
                                  : entry,
                              ),
                            );
                            setRxTarget((current) =>
                              current &&
                              current.lineId === line.lineId &&
                              current.slot >=
                                billPrescriptionSlotCount(
                                  next,
                                  line.repeatPrescriptionAndLab === true,
                                )
                                ? null
                                : current,
                            );
                          }}
                        />
                      </View>
                      <TextInput
                        accessibilityLabel={`Rate for ${line.productName}`}
                        keyboardType="decimal-pad"
                        onChangeText={(value) =>
                          setLines((current) =>
                            current.map((entry) =>
                              entry.lineId === line.lineId ? { ...entry, unitPrice: value } : entry,
                            ),
                          )
                        }
                        style={[styles.cellInput, styles.colRate]}
                        value={line.unitPrice}
                        {...nextFieldProps(queryRef)}
                      />
                      <Text style={[styles.amount, styles.colAmount]}>
                        {rupee(centsToMoney(moneyToCents(line.unitPrice || '0') * line.quantity))}
                      </Text>
                    </View>
                    <RevealSection
                      open={
                        line.quantity > 1 &&
                        categoryRequiresPrescription(
                          line.category,
                          line.productName,
                          line.prescriptionRequired,
                        )
                      }
                    >
                      <CheckRow
                        checked={line.repeatPrescriptionAndLab === true}
                        label={REPEAT_PRESCRIPTION_AND_LAB_LABEL}
                        onChange={(next) => setRepeatPrescription(line.lineId, next)}
                      />
                    </RevealSection>
                    {line.prescriptions.map((reading, slot) => (
                      <RevealSection
                        key={slot}
                        open={Boolean(reading && hasFilledPrescription(reading))}
                      >
                        {reading && hasFilledPrescription(reading) ? (
                          <View style={styles.rxBlock}>
                            <Text style={styles.meta}>
                              {lineSlotCount(line) > 1 ? `Prescription ${slot + 1}: ` : ''}
                              {reading.title ? `${reading.title} · ` : ''}
                              {prescriptionLabel(reading)}
                            </Text>
                            <RevealSection open={labsReady && labs.length === 0 && sendOwnLab}>
                              <ShopLabJobs
                                services={shopServices}
                                selected={reading.labServiceIds ?? []}
                                prices={shopJobPrices(reading, shopServices)}
                                title={
                                  lineSlotCount(line) > 1
                                    ? `Prescription ${slot + 1} jobs`
                                    : 'Lab jobs'
                                }
                                onToggle={(serviceId) =>
                                  toggleShopService(line.lineId, slot, serviceId)
                                }
                                onPrice={(serviceId, price) =>
                                  setShopServicePrice(line.lineId, slot, serviceId, price)
                                }
                              />
                            </RevealSection>
                            {(() => {
                              const labId = assignAll ? billLabId : (reading.labOrgId ?? '');
                              const showJobs = labsReady && labs.length > 0 && labId.length > 0;
                              const services = showJobs
                                ? (servicesByLab[labId] ?? []).map((service) => ({
                                    ...service,
                                    isActive: true,
                                  }))
                                : [];
                              return (
                                <RevealSection open={showJobs}>
                                  <ShopLabJobs
                                    services={services}
                                    selected={reading.labServiceIds ?? []}
                                    prices={shopJobPrices(reading, services)}
                                    title={
                                      lineSlotCount(line) > 1
                                        ? `Prescription ${slot + 1} jobs`
                                        : 'Lab jobs'
                                    }
                                    onToggle={(serviceId) =>
                                      toggleShopService(line.lineId, slot, serviceId)
                                    }
                                    onPrice={(serviceId, price) =>
                                      setShopServicePrice(line.lineId, slot, serviceId, price)
                                    }
                                  />
                                </RevealSection>
                              );
                            })()}
                          </View>
                        ) : null}
                      </RevealSection>
                    ))}
                    <RevealSection open={rxTarget?.lineId === line.lineId}>
                      {rxTarget?.lineId === line.lineId ? (
                        <LinePrescriptionPanel
                          key={`${line.lineId}:${rxTarget.slot}`}
                          billLines={billPrescriptions(lines, line.lineId, rxTarget.slot)}
                          customerName={draft.name.trim() || null}
                          initialLabId={line.prescriptions[rxTarget.slot]?.labOrgId ?? ''}
                          initialPrescription={line.prescriptions[rxTarget.slot] ?? null}
                          labs={labs}
                          productName={
                            lineSlotCount(line) > 1
                              ? `${line.productName} · Prescription ${rxTarget.slot + 1}`
                              : line.productName
                          }
                          saved={savedPrescriptions}
                          onClose={() => setRxTarget(null)}
                          onSaveNew={(value, labOrgId) => {
                            attachLinePrescription(line.lineId, rxTarget.slot, value, labOrgId);
                          }}
                          onSkip={() => writeSlot(line.lineId, rxTarget.slot, null)}
                          onUpdate={async (record, value, labOrgId) => {
                            if (!draft.id || offline) {
                              throw new Error(
                                'Connect to the internet to update a saved prescription.',
                              );
                            }
                            const updated = await updateMobilePrescription(
                              draft.id,
                              record.id,
                              value,
                            );
                            setSavedPrescriptions((current) =>
                              current.map((entry) =>
                                entry.id === updated.id && entry.source === 'SAVED'
                                  ? updated
                                  : entry,
                              ),
                            );
                            attachLinePrescription(line.lineId, rxTarget.slot, updated, labOrgId);
                          }}
                          onUse={(record, labOrgId) => {
                            attachLinePrescription(line.lineId, rxTarget.slot, record, labOrgId);
                          }}
                        />
                      ) : null}
                    </RevealSection>
                  </View>
                ))}
                <View style={styles.addRow}>
                  <View style={styles.plus}>
                    <Text style={styles.plusText}>+</Text>
                  </View>
                  <View style={styles.addCopy}>
                    <Text style={styles.addLabel}>Add an item</Text>
                    <TextInput
                      ref={queryRef}
                      accessibilityLabel="Add an item by name or code"
                      onChangeText={setQuery}
                      placeholder="Name or code"
                      placeholderTextColor={colors.ink3}
                      style={styles.search}
                      value={query}
                      {...nextFieldProps(discountRef)}
                    />
                    {!catalogReady ? (
                      <Text style={styles.meta}>Syncing customers and stock…</Text>
                    ) : null}
                    <RevealSection
                      open={query.trim().length > 0 && catalogReady}
                      revision={`${query.trim()}|${results.map((product) => product.id).join(',')}`}
                    >
                      <View style={styles.matches}>
                        {results.length === 0 ? (
                          <Text style={styles.meta}>No item matches that name or code.</Text>
                        ) : null}
                        {results.map((product) => (
                          <Pressable
                            key={product.id}
                            accessibilityRole="button"
                            onPress={() => addProduct(product)}
                            style={styles.match}
                          >
                            <Text style={styles.matchName}>
                              + {product.productName} {product.priceCode}
                            </Text>
                            <Text style={styles.meta}>
                              {rupee(product.salePrice)} · {product.stockQty}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </RevealSection>
                  </View>
                </View>
              </View>
              <View style={styles.totals}>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Subtotal</Text>
                  <Text style={styles.totalValue}>{rupee(totals.subtotal)}</Text>
                </View>
                <View style={styles.discountHead}>
                  <Text style={styles.totalLabel}>
                    {discountMode === 'AMOUNT' ? 'Discount Amount' : 'Discount %'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      discountMode === 'AMOUNT'
                        ? 'Switch discount to percent'
                        : 'Switch discount to amount'
                    }
                    onPress={() =>
                      setDiscountMode(discountMode === 'AMOUNT' ? 'PERCENT' : 'AMOUNT')
                    }
                    style={styles.mode}
                  >
                    <Text style={styles.modeText}>
                      {discountMode === 'AMOUNT' ? '%' : 'Amount'}
                    </Text>
                  </Pressable>
                </View>
                <View style={styles.discountRow}>
                  <TextInput
                    ref={discountRef}
                    accessibilityLabel={
                      discountMode === 'AMOUNT' ? 'Discount Amount' : 'Discount percent'
                    }
                    keyboardType="decimal-pad"
                    onChangeText={setDiscountValue}
                    style={styles.discountInput}
                    value={discountValue}
                    {...nextFieldProps(payment === 'CREDIT' ? amountReceivedRef : undefined)}
                  />
                  <Text style={styles.totalValue}>{rupee(totals.discount)}</Text>
                </View>
                <RevealSection open={deliverNow}>
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Delivery</Text>
                    <Text style={styles.totalValue}>{rupee(totals.delivery)}</Text>
                  </View>
                </RevealSection>
                <View style={styles.grandRow}>
                  <Text style={styles.grandLabel}>Total</Text>
                  <Text style={styles.grandLabel}>{rupee(totals.total)}</Text>
                </View>
                <View style={styles.payRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setPayment('CASH')}
                    style={[styles.pay, payment === 'CASH' && styles.payCash]}
                  >
                    <Text style={payment === 'CASH' ? styles.payOnText : styles.payText}>Cash</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setPayment('CREDIT')}
                    style={[styles.pay, payment === 'CREDIT' && styles.payCredit]}
                  >
                    <Text style={payment === 'CREDIT' ? styles.payOnText : styles.payText}>
                      On Credit
                    </Text>
                  </Pressable>
                </View>
                <RevealSection open={payment === 'CREDIT'}>
                  <View style={styles.optionBlock}>
                    <Text style={styles.meta}>Amount received</Text>
                    <TextInput
                      ref={amountReceivedRef}
                      accessibilityLabel="Amount received"
                      keyboardType="decimal-pad"
                      onChangeText={setAmountReceived}
                      placeholder="0.00"
                      placeholderTextColor={colors.ink3}
                      style={styles.optionInput}
                      value={amountReceived}
                      {...nextFieldProps(deliverNow ? deliveryAddressRef : undefined)}
                    />
                    {amountReceived.trim().length > 0 &&
                    (!/^\d{1,10}(\.\d{1,2})?$/.test(amountReceived.trim()) ||
                      moneyToCents(amountReceived.trim()) > moneyToCents(totals.total)) ? (
                      <Text style={styles.error}>
                        Enter an amount from zero up to the bill total.
                      </Text>
                    ) : null}
                  </View>
                </RevealSection>
                {labsReady && labs.length === 0 ? (
                  lines.some((line) =>
                    line.prescriptions.some((slot) => hasFilledPrescription(slot)),
                  ) ? (
                    <>
                      <CheckRow
                        checked={sendOwnLab}
                        label="Send Prescription to Lab"
                        onChange={setSendOwnLab}
                      />
                      <RevealSection open={sendOwnLab}>
                        <Text style={styles.meta}>
                          Every prescription on this bill needs at least one lab job. The price is
                          kept as lab expense and stays off the customer total.
                        </Text>
                      </RevealSection>
                    </>
                  ) : null
                ) : (
                  <CheckRow
                    checked={labLines.length > 0 && assignAll}
                    disabled={labLines.length === 0}
                    label="Send every prescription on this bill to one lab"
                    onChange={(next) => {
                      setAssignAll(next);
                      if (!next) {
                        setBillLabId('');
                        return;
                      }
                      const chosen = billLabId || labs[0]?.id || '';
                      if (chosen && !billLabId) {
                        setBillLabId(chosen);
                      }
                    }}
                  />
                )}
                {labsReady && labs.length === 0 ? null : (
                  <>
                    <RevealSection open={labLines.length > 0 && assignAll}>
                      <View style={styles.optionBlock}>
                        <Text style={styles.meta}>Laboratory</Text>
                        {labs.length > 0 ? (
                          <View style={styles.labChoices}>
                            {labs.map((lab) => {
                              const selected = billLabId === lab.id;
                              return (
                                <Pressable
                                  key={lab.id}
                                  accessibilityRole="button"
                                  onPress={() => setBillLabId(lab.id)}
                                  style={[styles.labChoice, selected ? styles.labChoiceOn : null]}
                                >
                                  <Text
                                    style={selected ? styles.labChoiceOnText : styles.labChoiceText}
                                  >
                                    {lab.name}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        ) : (
                          <Text style={styles.meta}>No laboratory is connected.</Text>
                        )}
                        <Text style={styles.meta}>
                          This laboratory receives every prescription on the bill.
                        </Text>
                      </View>
                    </RevealSection>
                    {labLines.length > 0 && assignAll ? null : (
                      <Text style={styles.meta}>
                        {labLines.length === 0
                          ? 'Add a lens or frame before sending this bill to a lab.'
                          : 'Each prescription keeps the laboratory chosen on that line.'}
                      </Text>
                    )}
                  </>
                )}
                <CheckRow
                  checked={holdHandover}
                  disabled={handoverLocked}
                  label="Not handed over yet"
                  onChange={setHandoverPending}
                />
                <Text style={styles.meta}>
                  Keep this bill in Pending orders until the customer collects it or the shop
                  delivers it.
                </Text>
                <CheckRow
                  checked={deliverNow}
                  label="Make Delivery"
                  onChange={(next) => {
                    setDeliverNow(next);
                    if (!next) {
                      setError(null);
                    }
                  }}
                />
                <RevealSection open={deliverNow}>
                  <View style={styles.optionBlock}>
                    <Text style={styles.meta}>Address</Text>
                    <TextInput
                      ref={deliveryAddressRef}
                      accessibilityLabel="Delivery address"
                      maxLength={300}
                      onChangeText={setDeliveryAddress}
                      placeholder="Delivery address"
                      placeholderTextColor={colors.ink3}
                      style={styles.optionInput}
                      value={deliveryAddress}
                      {...nextFieldProps(deliveryChargeRef)}
                    />
                    <Text style={styles.meta}>Delivery charges</Text>
                    <TextInput
                      ref={deliveryChargeRef}
                      accessibilityLabel="Delivery charges"
                      keyboardType="decimal-pad"
                      onChangeText={setDeliveryCharge}
                      placeholder="0.00"
                      placeholderTextColor={colors.ink3}
                      style={styles.optionInput}
                      value={deliveryCharge}
                      {...nextFieldProps()}
                    />
                    {deliveryCharge.trim().length > 0 && !chargeOk ? (
                      <Text style={styles.error}>Enter the delivery charges.</Text>
                    ) : null}
                  </View>
                </RevealSection>
                <View style={styles.terms}>
                  <Text style={styles.termsTitle}>Terms & Conditions</Text>
                  <Text style={styles.meta}>
                    {shop?.billTerms?.trim()
                      ? shop.billTerms
                      : 'No terms yet. Set them on the bill pad. They are added to every printed bill and WhatsApp receipt.'}
                  </Text>
                </View>
                {error || (lines.length > 0 && saleBlock) ? (
                  <Text style={styles.error}>{error ?? saleBlock}</Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || lines.length === 0 || saleBlock !== null}
                  onPress={() => {
                    void complete();
                  }}
                  style={[
                    styles.complete,
                    (busy || lines.length === 0 || saleBlock !== null) && styles.disabled,
                  ]}
                >
                  <Text style={styles.completeText}>{busy ? 'Saving…' : 'Complete sale'}</Text>
                  {busy ? null : <Text style={styles.completeText}>{rupee(totals.total)}</Text>}
                </Pressable>
              </View>
            </View>
          </GlassCard>
        </RevealScrollView>
        {stockPrompt ? (
          <StockFloorSheet
            mode={stockPrompt.mode}
            productName={stockPrompt.productName}
            stock={stockPrompt.stock}
            allowance={stockPrompt.allowance}
            onRemove={() => setStockPrompt(null)}
            onAdd={() => {
              const accept = stockPrompt.mode === 'confirm' ? stockPrompt.accept : undefined;
              setStockPrompt(null);
              accept?.();
            }}
          />
        ) : null}
        <ConfirmSheet
          cancelLabel="Stay on bill"
          confirmLabel="Leave bill"
          message="Leaving will reset the filled bill."
          onCancel={stayOnBill}
          onConfirm={leaveBillNow}
          title="Leave this bill?"
          visible={confirmLeave}
        />
      </View>
    </PastelWash>
  );
}

type StockPrompt = {
  mode: 'stop' | 'confirm';
  productName: string;
  stock: number;
  allowance: number;
  accept?: () => void;
};

function OutOfStockIcon(): ReactElement {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.stockIcon}
    >
      <View style={styles.stockIconBox} />
      <View style={[styles.stockIconBar, styles.stockIconBarForward]} />
      <View style={[styles.stockIconBar, styles.stockIconBarBack]} />
    </View>
  );
}

function StockFloorSheet({
  mode,
  productName,
  stock,
  allowance,
  onRemove,
  onAdd,
}: {
  mode: 'stop' | 'confirm';
  productName: string;
  stock: number;
  allowance: number;
  onRemove: () => void;
  onAdd: () => void;
}): ReactElement {
  return (
    <View style={styles.sheetBackdrop}>
      <View accessibilityLabel="OUT OF STOCK" accessibilityRole="alert" style={styles.sheet}>
        <View style={styles.sheetHeader}>
          <OutOfStockIcon />
          <Text style={styles.sheetHeading}>OUT OF STOCK</Text>
        </View>
        <View style={styles.sheetContent}>
          <Text style={styles.sheetProduct}>{productName}</Text>
          <Text style={styles.sheetCopy}>
            {stockFloorDialogCopy(mode, productName, stock, allowance)}
          </Text>
          {mode === 'stop' ? (
            <Pressable accessibilityRole="button" onPress={onRemove} style={styles.sheetClose}>
              <Text style={styles.sheetCloseText}>Close</Text>
            </Pressable>
          ) : (
            <View style={styles.sheetActions}>
              <Pressable accessibilityRole="button" onPress={onRemove} style={styles.sheetRemove}>
                <Text numberOfLines={1} style={styles.sheetActionText}>
                  Remove item from bill
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={onAdd} style={styles.sheetAdd}>
                <Text numberOfLines={1} style={styles.sheetActionText}>
                  Add item in the bill
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

function lineSlotCount(line: CartLine): number {
  return billPrescriptionSlotCount(line.quantity, line.repeatPrescriptionAndLab === true);
}

function lineCompleteIssue(
  line: CartLine,
  flags: { sendOwnLab: boolean; assignAllToLab: boolean },
): string | null {
  return labQuantityIssue(
    {
      quantity: line.quantity,
      prescriptions: fitPrescriptionSlots(line.prescriptions, lineSlotCount(line)).map((slot) =>
        slot && hasFilledPrescription(slot) ? slot : null,
      ),
      repeatPrescriptionAndLab: line.repeatPrescriptionAndLab,
    },
    line.productName,
    categoryRequiresPrescription(line.category, line.productName, line.prescriptionRequired),
    { sendPrescriptionToLab: flags.sendOwnLab, assignAllToLab: flags.assignAllToLab },
    { requireJobs: true, requirePrescription: true },
  );
}

function missingSlot(line: CartLine): number | null {
  const slots = fitPrescriptionSlots(line.prescriptions, lineSlotCount(line));
  const empty = slots.findIndex((slot) => !slot || !hasFilledPrescription(slot));
  return empty === -1 ? null : empty;
}

function PrescriptionActions({
  line,
  addSlot,
  openSlot,
  onToggle,
}: {
  line: CartLine;
  addSlot: number | null;
  openSlot: number | null;
  onToggle: (slot: number) => void;
}): ReactElement {
  const filled = line.prescriptions.flatMap((reading, slot) =>
    reading && hasFilledPrescription(reading) ? [slot] : [],
  );
  return (
    <>
      {filled.map((slot) => {
        const open = openSlot === slot;
        const label =
          lineSlotCount(line) > 1
            ? open
              ? `Hide ${slot + 1}`
              : `Prescription ${slot + 1}`
            : open
              ? 'Hide'
              : 'Edit prescription';
        return (
          <Pressable
            key={slot}
            accessibilityRole="button"
            onPress={() => onToggle(slot)}
            style={styles.rxButton}
          >
            <Text style={styles.linkAction}>{label}</Text>
          </Pressable>
        );
      })}
      {addSlot === null ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={() => onToggle(addSlot)}
          style={styles.rxButton}
        >
          <Text style={styles.linkAction}>
            {openSlot === addSlot
              ? 'Hide'
              : filled.length === 0
                ? 'Add prescription'
                : 'Add Another Prescription'}
          </Text>
        </Pressable>
      )}
    </>
  );
}

function billPrescriptions(
  rows: readonly CartLine[],
  currentId: string,
  currentSlot: number,
): BillLinePrescription[] {
  return rows.flatMap((line) =>
    fitPrescriptionSlots(line.prescriptions, lineSlotCount(line)).flatMap((reading, slot) => {
      if (
        (line.lineId === currentId && slot === currentSlot) ||
        !reading ||
        !hasFilledPrescription(reading)
      ) {
        return [];
      }
      return [
        {
          lineId: `${line.lineId}:${slot}`,
          productName:
            lineSlotCount(line) > 1
              ? `${line.productName} · Prescription ${slot + 1}`
              : line.productName,
          savedId: reading.savedId,
          labOrgId: reading.labOrgId ?? '',
          prescription: reading,
        },
      ];
    }),
  );
}

const SERVICE_PRICE = /^\d{1,10}(\.\d{1,2})?$/;

function billHasEnteredContent(input: {
  query: string;
  draft: BillCustomerDraft;
  lines: CartLine[];
  payment: 'CASH' | 'CREDIT';
  amountReceived: string;
  discountValue: string;
  deliverNow: boolean;
  deliveryAddress: string;
  deliveryCharge: string;
  sendOwnLab: boolean;
  assignAll: boolean;
  billLabId: string;
  stockPromptOpen: boolean;
}): boolean {
  if (input.query.trim().length > 0 || input.stockPromptOpen) {
    return true;
  }
  if (
    input.draft.id !== null ||
    input.draft.name.trim().length > 0 ||
    input.draft.phone.trim().length > 0 ||
    input.draft.whatsappNumber.trim().length > 0 ||
    input.draft.gender !== '' ||
    input.draft.dateOfBirth.trim().length > 0 ||
    input.draft.age.trim().length > 0 ||
    input.draft.referredBy.trim().length > 0 ||
    (input.draft.creditLimit.trim().length > 0 &&
      input.draft.creditLimit !== EMPTY_BILL_CUSTOMER.creditLimit) ||
    input.draft.outstanding !== null
  ) {
    return true;
  }
  if (input.lines.length > 0) {
    return true;
  }
  if (
    input.payment !== 'CASH' ||
    (input.amountReceived.trim().length > 0 && input.amountReceived.trim() !== '0') ||
    input.discountValue.trim().length > 0 ||
    input.deliverNow ||
    input.deliveryAddress.trim().length > 0 ||
    input.deliveryCharge.trim().length > 0
  ) {
    return true;
  }
  return input.sendOwnLab || input.assignAll || input.billLabId.length > 0;
}

function shopServiceProblem(
  lines: readonly CartLine[],
  services: readonly ShopLabService[],
): string | null {
  const filled = lines.flatMap((line) =>
    line.prescriptions.filter(
      (slot): slot is NonNullable<(typeof line.prescriptions)[number]> =>
        slot !== null && hasFilledPrescription(slot),
    ),
  );
  if (filled.length === 0) {
    return 'Add a prescription before sending this bill to a lab.';
  }
  if (services.length === 0) {
    return 'Lab jobs are still loading.';
  }
  for (const reading of filled) {
    const ids = reading.labServiceIds ?? [];
    if (ids.length === 0) {
      return 'Choose at least one lab service for each prescription.';
    }
    for (const id of ids) {
      const service = services.find((row) => row.id === id);
      const raw = (
        reading.labServicePrices?.find((row) => row.serviceId === id)?.price ??
        service?.price ??
        ''
      ).trim();
      if (!SERVICE_PRICE.test(raw) || moneyToCents(raw) <= 0) {
        return 'Enter a price above zero for each lab service.';
      }
    }
  }
  return null;
}

function CheckRow({
  checked,
  disabled = false,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}): ReactElement {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[styles.checkRow, disabled ? styles.disabled : null]}
    >
      <View style={[styles.box, checked ? styles.boxOn : null]}>
        {checked ? <Text style={styles.tick}>✓</Text> : null}
      </View>
      <Text style={[styles.checkLabel, disabled ? styles.checkMuted : null]}>{label}</Text>
    </Pressable>
  );
}

function shopInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  const letters = parts.slice(0, 2).map((part) => part.slice(0, 1).toUpperCase());
  return letters.join('') || 'S';
}

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return `₨ ${value}`;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function shopContact(shop: RetailerSettings | null): string {
  if (!shop) {
    return 'Shop contact';
  }
  const parts = [shop.phone, shop.city, shop.address].filter((part): part is string =>
    Boolean(part && part.trim()),
  );
  return parts.length > 0 ? parts.join(' · ') : 'Add phone and address in bill pad settings';
}

async function loadCatalog(query: string, offline: boolean): Promise<InventorySearchHit[]> {
  const catalog = await readLocalCatalog().catch(() => ({ customers: [], batches: [] }));
  if (catalog.batches.length === 0 && !offline) {
    return searchMobileInventory(query).catch(() => []);
  }
  const needle = query.trim().toLowerCase();
  return catalog.batches
    .filter((batch) => {
      if (!needle) {
        return true;
      }
      return (
        batch.productName.toLowerCase().includes(needle) ||
        batch.priceCode.toLowerCase().includes(needle) ||
        batch.category.toLowerCase().includes(needle)
      );
    })
    .map((batch) => ({
      id: batch.id,
      priceCode: batch.priceCode,
      productName: batch.productName,
      brand: null,
      category: batch.category,
      salePrice: batch.salePrice,
      stockQty: batch.stockQty,
      lowStock: batch.stockQty <= batch.lowStockThreshold,
      prescriptionRequired: null,
    }));
}

async function loadCustomers(
  query: string,
  offline: boolean,
  orgType: 'RETAILER' | 'WHOLESALER' | 'LABORATORY' | null,
): Promise<CustomerSearchHit[]> {
  if (!offline && query.trim().length > 0) {
    return searchMobileCustomers(query).catch(() => []);
  }
  if (!offline) {
    const rows = await loadAllMobileCustomers({
      q: '',
      dues: 'ALL',
      sort: 'NAME',
      page: 1,
      limit: 100,
    }).catch(async () => {
      await syncShopData(orgType).catch(() => undefined);
      return [];
    });
    if (rows.length > 0) {
      const catalog = await readLocalCatalog().catch(() => ({ customers: [], batches: [] }));
      return rows.map((entry) => {
        const cached = catalog.customers.find((customer) => customer.id === entry.id);
        return {
          id: entry.id,
          name: entry.name,
          phone: entry.phone,
          whatsappNumber: cached?.whatsappNumber ?? null,
          gender: entry.gender,
          dateOfBirth: entry.dateOfBirth,
          referredBy: cached?.referredBy ?? null,
          creditLimit: cached?.creditLimit ?? '0.00',
          outstanding: entry.outstanding,
          lastPurchaseAt: entry.lastInvoice?.issuedAt ?? null,
        };
      });
    }
  }
  const catalog = await readLocalCatalog().catch(() => ({ customers: [], batches: [] }));
  const needle = query.trim().toLowerCase();
  return catalog.customers
    .filter((entry) => {
      if (!needle) {
        return true;
      }
      return (
        entry.name.toLowerCase().includes(needle) ||
        phoneNumberMatches(entry.phone, query) ||
        phoneNumberMatches(entry.whatsappNumber ?? null, query)
      );
    })
    .map(customerSearchHitFromCache);
}

async function findSavedContact(
  number: string,
  offline: boolean,
): Promise<CustomerSearchHit | null> {
  if (nationalPhoneDigits(number).length < 10) {
    return null;
  }
  if (!offline) {
    const hits = await searchMobileCustomers(number).catch(() => []);
    return (
      hits.find(
        (hit) => sameContact(hit.phone, number) || sameContact(hit.whatsappNumber, number),
      ) ?? null
    );
  }
  const catalog = await readLocalCatalog().catch(() => ({ customers: [], batches: [] }));
  const found = catalog.customers.find(
    (entry) => sameContact(entry.phone, number) || sameContact(entry.whatsappNumber, number),
  );
  if (!found) {
    return null;
  }
  return customerSearchHitFromCache(found);
}

function sameContact(stored: string | null | undefined, query: string): boolean {
  const left = nationalPhoneDigits(stored ?? '');
  const right = nationalPhoneDigits(query);
  return left.length >= 10 && right.length >= 10 && left === right;
}

function newLocalId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

const styles = StyleSheet.create({
  screen: { backgroundColor: 'transparent', flex: 1 },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(26, 30, 46, 0.4)',
    justifyContent: 'flex-end',
    zIndex: 20,
  },
  sheet: {
    backgroundColor: glass.cardStrong,
    borderColor: colors.red,
    borderTopLeftRadius: glass.radius,
    borderTopRightRadius: glass.radius,
    borderWidth: 2,
    overflow: 'hidden',
  },
  sheetHeader: {
    alignItems: 'center',
    backgroundColor: colors.redSoft,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  stockIcon: { height: 22, width: 22 },
  stockIconBox: {
    borderColor: colors.red,
    borderRadius: 4,
    borderWidth: 2,
    height: 22,
    width: 22,
  },
  stockIconBar: {
    backgroundColor: colors.red,
    height: 2,
    left: 4,
    position: 'absolute',
    top: 10,
    width: 14,
  },
  stockIconBarForward: { transform: [{ rotate: '45deg' }] },
  stockIconBarBack: { transform: [{ rotate: '-45deg' }] },
  sheetHeading: { color: colors.red, fontSize: 20, fontWeight: '700' },
  sheetContent: { gap: 12, padding: 16 },
  sheetProduct: { color: colors.ink, fontSize: 14, fontWeight: '500' },
  sheetCopy: { color: colors.ink2, fontSize: 14 },
  sheetActions: { flexDirection: 'row', gap: 8 },
  sheetRemove: {
    alignItems: 'center',
    backgroundColor: colors.red,
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 6,
  },
  sheetAdd: {
    alignItems: 'center',
    backgroundColor: colors.teal,
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 6,
  },
  sheetActionText: { color: colors.white, fontSize: 12, fontWeight: '600' },
  sheetClose: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  sheetCloseText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  content: { gap: 12, padding: 12, paddingBottom: 28 },
  pad: {
    padding: 8,
  },
  padInner: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    overflow: 'hidden',
  },
  mark: {
    alignItems: 'center',
    backgroundColor: glass.chipOn,
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  markText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  table: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    marginHorizontal: 12,
    overflow: 'hidden',
  },
  tableHead: {
    backgroundColor: glass.chip,
    borderBottomColor: glass.edgeSoft,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  headCell: {
    color: colors.ink3,
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  tableRow: {
    alignItems: 'flex-start',
    borderBottomColor: glass.edgeSoft,
    borderBottomWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  colNo: { width: 22 },
  colItem: { flex: 1, minWidth: 0 },
  colQty: { minWidth: 56, width: 72 },
  colRate: { flexShrink: 1, minWidth: 52, width: 64 },
  colAmount: { flexShrink: 1, minWidth: 56, width: 72 },
  cellNo: { color: colors.ink2, fontSize: 12, paddingTop: 8 },
  itemName: { color: colors.ink, fontSize: 13, lineHeight: 17 },
  lineActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  rxButton: { justifyContent: 'center', minHeight: 44 },
  linkAction: { color: colors.blue, fontSize: 12, fontWeight: '600' },
  removeAction: { color: colors.red, fontSize: 12, fontWeight: '600', minHeight: 44 },
  cellInput: {
    backgroundColor: glass.cardStrong,
    ...billFieldBorder,
    borderRadius: 12,
    color: colors.ink,
    fontSize: 12,
    minHeight: 44,
    paddingHorizontal: 2,
    paddingVertical: 4,
    textAlign: 'center',
  },
  amount: { color: colors.ink, fontSize: 11, lineHeight: 14, paddingTop: 8 },
  addRow: {
    backgroundColor: glass.chip,
    flexDirection: 'row',
    gap: 8,
    padding: 8,
  },
  plus: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 14,
    height: 28,
    justifyContent: 'center',
    marginTop: 18,
    width: 28,
  },
  plusText: { color: colors.white, fontSize: 16, fontWeight: '700', lineHeight: 18 },
  addCopy: { flex: 1, gap: 4, minWidth: 0 },
  addLabel: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  search: {
    backgroundColor: glass.cardStrong,
    ...billFieldBorder,
    borderRadius: glass.radiusInner,
    color: colors.ink,
    fontSize: 14,
    minHeight: 44,
    paddingHorizontal: 10,
  },
  matches: { gap: 4 },
  match: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    gap: 2,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  matchName: { color: colors.ink, fontSize: 14 },
  totals: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    gap: 8,
    margin: 12,
    padding: 12,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  totalLabel: { color: colors.ink2, fontSize: 14 },
  totalValue: { color: colors.ink, fontSize: 14 },
  discountHead: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  discountRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mode: {
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  modeText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  discountInput: {
    backgroundColor: glass.cardStrong,
    borderColor: colors.ink3,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    flex: 1,
    fontSize: 14,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  grandRow: {
    borderTopColor: glass.edgeSoft,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  grandLabel: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  payRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  checkRow: { alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 44 },
  box: {
    alignItems: 'center',
    backgroundColor: glass.cardStrong,
    borderColor: colors.blue,
    borderRadius: 4,
    borderWidth: 1.5,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  boxOn: { backgroundColor: colors.blue },
  tick: { color: colors.white, fontSize: 14, fontWeight: '700', lineHeight: 16 },
  checkLabel: { color: colors.ink, flex: 1, fontSize: 15 },
  checkMuted: { color: colors.ink3 },
  optionBlock: { gap: 6 },
  optionInput: {
    backgroundColor: glass.cardStrong,
    ...billFieldBorder,
    borderRadius: 12,
    color: colors.ink,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  labChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  labChoice: {
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  labChoiceOn: { backgroundColor: glass.chipOn, borderColor: colors.navy },
  labChoiceText: { color: colors.ink2, fontWeight: '600' },
  labChoiceOnText: { color: colors.white, fontWeight: '700' },
  pay: {
    alignItems: 'center',
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  payCash: { backgroundColor: colors.blue, borderColor: colors.blue },
  payCredit: { backgroundColor: colors.amber, borderColor: colors.amber },
  payOnText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  terms: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
    padding: 10,
  },
  termsTitle: { color: colors.ink, fontSize: 14, fontStyle: 'italic' },
  complete: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 16,
    justifyContent: 'center',
    minHeight: 48,
    paddingVertical: 6,
  },
  completeText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.5 },
  back: { justifyContent: 'center', minHeight: 44 },
  link: { color: colors.blue, fontSize: 16 },
  heading: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  lede: { color: colors.ink2, fontSize: 15 },
  billHead: {
    alignItems: 'flex-start',
    backgroundColor: glass.chip,
    flexDirection: 'row',
    gap: 10,
    padding: 12,
  },
  billCopy: { flex: 1, gap: 2 },
  billName: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  billTag: { color: colors.ink2, fontSize: 14, fontStyle: 'italic' },
  billContact: { color: colors.ink2, fontSize: 13 },
  billDate: {
    alignItems: 'flex-end',
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  billDateLabel: { color: colors.ink2, fontSize: 11, fontWeight: '700' },
  billDateValue: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  fieldLabel: { color: colors.ink3, fontSize: 12, fontWeight: '600' },
  section: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  line: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    padding: 12,
  },
  add: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 72,
  },
  addText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  rxBlock: { gap: 6, paddingBottom: 10, paddingHorizontal: 8, paddingTop: 2 },
  banner: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    color: colors.amber,
    fontSize: 14,
    padding: 12,
  },
  customer: {
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  chipDue: {
    backgroundColor: colors.amberSoft,
    borderRadius: 999,
    color: colors.amber,
    fontSize: 13,
    fontWeight: '600',
    overflow: 'hidden',
    paddingHorizontal: 8,
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingVertical: 4,
  },
  chipClear: {
    alignSelf: 'flex-start',
    backgroundColor: colors.tealSoft,
    borderRadius: 999,
    color: colors.teal,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  chips: { gap: 8 },
  chip: {
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  card: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
  code: { color: colors.blue, fontSize: 16, fontWeight: '600' },
  name: { color: colors.ink, fontSize: 15 },
  meta: { color: colors.ink3, fontSize: 14 },
  low: { color: colors.amber, fontSize: 14 },
  error: { color: colors.red, fontSize: 14 },
  secondary: {
    alignItems: 'center',
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  payText: { color: colors.ink2, fontSize: 15 },
  step: { justifyContent: 'center', minHeight: 44 },
  input: {
    backgroundColor: glass.cardStrong,
    ...billFieldBorder,
    borderRadius: 12,
    color: colors.ink,
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  row: { flexDirection: 'row', gap: 8 },
});
