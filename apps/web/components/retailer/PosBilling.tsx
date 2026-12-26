'use client';

import {
  billPrescriptionSlotCount,
  cartFitsStockFloor,
  centsToMoney,
  fitPrescriptionSlots,
  labQuantityIssue,
  maxLineQuantityForStock,
  moneyToCents,
  outOfStockPrompt,
  resolveDiscountCents,
  unitsBeforeStockFloor,
  customerSearchHitFromCache,
  type CustomerSearchHit,
  type InventorySearchHit,
  type ItemPrescription,
  type LinePrescriptionInput,
  type SavedPrescription,
} from '@optiworld/shared';
import { z } from 'zod';
import { useSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

import { readPosSnapshot, writePosMeta } from '@/lib/offline/pos-db';
import { shopPagePath, shopScope } from '@/lib/shop-scope';
import { markCheckoutReceipt } from './BackNav';
import { recordCartSale, registerInvoiceSync, syncPos } from '@/lib/offline/sync-client';

import {
  BillCustomerSection,
  contactDigits,
  draftFromHit,
  EMPTY_BILL_CUSTOMER,
  matchingCustomer,
  type BillCustomerDraft,
} from './BillCustomerSection';
import {
  createCustomerRecord,
  loadCustomerPrescriptions,
  loadCustomerProfile,
  saveCustomerPrescription,
  updateCustomerPrescription,
  updateCustomerRecord,
} from './customers-api';
import { BillingPad } from './BillingPad';
import { StockFloorDialog } from './PosDialogs';
import { hasFilledPrescription, linePrescription, needsPrescription } from './item-prescription';
import { LinePrescriptionDialog } from './LinePrescriptionDialog';
import type { CartLine } from './SaleCart';
import { loadRetailerSettings } from './inventory-api';
import { loadShopLabServices } from './lab-api';
import { resolveBillLogoUrl } from './ShopMark';
import {
  createPosInvoice,
  loadConnectedLabs,
  loadShopExpenseServices,
  searchPosCustomers,
  searchPosInventory,
} from './pos-api';

export function PosBilling({
  stacked = false,
  dense = false,
}: {
  stacked?: boolean;
  dense?: boolean;
}): React.ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const presetCustomerId = searchParams.get('customer');
  const { data: session } = useSession();
  const token = session?.accessToken;
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<InventorySearchHit[]>([]);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [draft, setDraft] = useState<BillCustomerDraft>(EMPTY_BILL_CUSTOMER);
  const [customerQuery, setCustomerQuery] = useState('');
  const [customers, setCustomers] = useState<CustomerSearchHit[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const [match, setMatch] = useState<CustomerSearchHit | null>(null);
  const [ignoredMatch, setIgnoredMatch] = useState<string | null>(null);
  const [customerPrompt, setCustomerPrompt] = useState<string | null>(null);
  const [customerIssues, setCustomerIssues] = useState<{
    name?: string;
    whatsapp?: string;
    gender?: string;
  }>({});
  const [pendingProduct, setPendingProduct] = useState<InventorySearchHit | null>(null);
  const [savedPrescriptions, setSavedPrescriptions] = useState<SavedPrescription[]>([]);
  const [rxTarget, setRxTarget] = useState<{ lineId: string; slot: number } | null>(null);
  const [labs, setLabs] = useState<Array<{ id: string; name: string }>>([]);
  const [labsReady, setLabsReady] = useState(false);
  const [sendOwnLab, setSendOwnLab] = useState(false);
  const [servicesByLab, setServicesByLab] = useState<
    Record<string, Array<{ id: string; name: string; price: string }>>
  >({});
  const [shopServices, setShopServices] = useState<
    Array<{ id: string; name: string; price: string }>
  >([]);
  const [billLabId, setBillLabId] = useState('');
  const [assignAllToLab, setAssignAllToLab] = useState(false);
  const [shopName, setShopName] = useState('');
  const [billHeading, setBillHeading] = useState('');
  const [billTagline, setBillTagline] = useState('');
  const [billTerms, setBillTerms] = useState('');
  const [billLogoUrl, setBillLogoUrl] = useState<string | null>(null);
  const [headerContact, setHeaderContact] = useState<string | null>(null);
  const [paymentType, setPaymentType] = useState<'CASH' | 'CREDIT'>('CASH');
  const [amountReceived, setAmountReceived] = useState('0');
  const [makeDelivery, setMakeDelivery] = useState(false);
  const [handoverPending, setHandoverPending] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryCharge, setDeliveryCharge] = useState('');
  const [discountMode, setDiscountMode] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [discountInput, setDiscountInput] = useState('');
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stockPrompt, setStockPrompt] = useState<StockPrompt | null>(null);
  const stockRef = useRef(new Map<string, number>());

  useEffect(() => {
    setOffline(!navigator.onLine);
    const onOnline = (): void => setOffline(false);
    const onOffline = (): void => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js');
    }
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!token || offline) {
      void readPosSnapshot().then((snapshot) => {
        setProducts(
          snapshot.batches
            .filter((batch) => matches(batch.productName, batch.priceCode, query))
            .map((batch) => ({
              id: batch.id,
              priceCode: batch.priceCode,
              productName: batch.productName,
              brand: null,
              category: batch.category,
              prescriptionRequired: batch.prescriptionRequired ?? null,
              salePrice: batch.salePrice,
              stockQty: batch.stockQty,
              lowStock: batch.stockQty <= batch.lowStockThreshold,
            })),
        );
        setCustomers(
          snapshot.customers
            .filter((entry) =>
              entry.name.toLowerCase().includes(customerQuery.trim().toLowerCase()),
            )
            .map(customerSearchHitFromCache),
        );
      });
      return;
    }
    const handle = window.setTimeout(() => {
      void searchPosInventory(token, query)
        .then(setProducts)
        .catch(() => setProducts([]));
    }, 250);
    return () => window.clearTimeout(handle);
  }, [token, query, offline, customerQuery]);

  useEffect(() => {
    for (const product of products) {
      stockRef.current.set(product.id, product.stockQty);
    }
  }, [products]);

  useEffect(() => {
    if (!token || offline || !menuOpen) {
      return;
    }
    const handle = window.setTimeout(() => {
      void searchPosCustomers(token, customerQuery)
        .then(setCustomers)
        .catch(() => setCustomers([]));
    }, 250);
    return () => window.clearTimeout(handle);
  }, [token, customerQuery, menuOpen, offline]);

  useEffect(() => {
    if (!token || offline || !draft.id) {
      setSavedPrescriptions([]);
      return;
    }
    void loadCustomerPrescriptions(token, draft.id)
      .then(setSavedPrescriptions)
      .catch(() => setSavedPrescriptions([]));
  }, [token, offline, draft.id]);

  useEffect(() => {
    if (!token || !presetCustomerId) {
      return;
    }
    void loadCustomerProfile(token, presetCustomerId)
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
        setCustomerQuery(profile.name);
      })
      .catch(() => undefined);
  }, [token, presetCustomerId]);

  useEffect(() => {
    if (!token || offline) {
      return;
    }
    void syncPos(token).catch(() => undefined);
    void loadConnectedLabs(token)
      .then((rows) => {
        setLabs(rows);
        setLabsReady(true);
        if (rows.length === 0) {
          void loadShopExpenseServices(token)
            .then((rows) => setShopServices(rows.filter((row) => row.isActive)))
            .catch(() => setShopServices([]));
        }
      })
      .catch(() => {
        setLabs([]);
        setLabsReady(false);
      });
    void loadShopLabServices(token)
      .then((groups) => {
        const next: Record<string, Array<{ id: string; name: string; price: string }>> = {};
        for (const group of groups) {
          next[group.labOrgId] = group.services;
        }
        setServicesByLab(next);
      })
      .catch(() => setServicesByLab({}));
    void loadRetailerSettings(token)
      .then((settings) => {
        const contact = [settings.phone, settings.address, settings.city]
          .map((part) => part?.trim() ?? '')
          .filter((part) => part.length > 0)
          .join(' · ');
        setShopName(settings.businessName);
        setBillHeading(settings.billHeading);
        setBillTagline(settings.billTagline);
        setBillTerms(settings.billTerms);
        setBillLogoUrl(resolveBillLogoUrl(settings.billLogoUrl));
        setHeaderContact(contact.length > 0 ? contact : null);
        void writePosMeta(
          'billPad',
          JSON.stringify({
            heading: settings.billHeading,
            tagline: settings.billTagline,
            terms: settings.billTerms,
            logoUrl: resolveBillLogoUrl(settings.billLogoUrl),
            phone: settings.phone,
            address: [settings.address, settings.city]
              .filter((part) => part && part.length > 0)
              .join(', '),
            shopName: settings.businessName,
          }),
        );
      })
      .catch(() => undefined);
    void fetch(
      `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'}${
        shopScope() === 'wholesaler' ? '/api/v1/wholesaler/shell' : '/api/v1/retailer/shell'
      }`,
      {
        headers: { authorization: `Bearer ${token}` },
      },
    )
      .then((response) => response.json())
      .then((payload: unknown) => {
        const parsed = z
          .object({ success: z.literal(true), data: z.object({ orgName: z.string() }) })
          .safeParse(payload);
        if (parsed.success) {
          void writePosMeta('orgName', parsed.data.data.orgName);
        }
      })
      .catch(() => undefined);
  }, [token, offline]);

  const deliverNow = makeDelivery;
  const handoverLocked =
    sendOwnLab ||
    assignAllToLab ||
    deliverNow ||
    lines.some((line) => line.prescriptions.some((slot) => Boolean(slot?.labOrgId)));
  const holdHandover = handoverPending || handoverLocked;
  const totals = useMemo(
    () => priceCart(lines, discountMode, discountInput, deliverNow ? deliveryCharge : ''),
    [lines, discountMode, discountInput, deliverNow, deliveryCharge],
  );

  function addProduct(product: InventorySearchHit): void {
    if (!draft.id && draft.name.trim().length === 0) {
      setPendingProduct(product);
      setCustomerPrompt('Choose a saved customer, or type a new name.');
      setCustomerQuery('');
      setMenuOpen(true);
      setFocusTick((current) => current + 1);
      return;
    }
    setQuery('');
    insertProduct(product);
  }

  function commitProduct(product: InventorySearchHit): void {
    const lineId = crypto.randomUUID();
    if (
      shopScope() !== 'wholesaler' &&
      needsPrescription(product.category, product.productName, product.prescriptionRequired)
    ) {
      setRxTarget({ lineId, slot: 0 });
    }
    setLines((current) => [
      ...current,
      {
        lineId,
        inventoryBatchId: product.id,
        priceCode: product.priceCode,
        productName: product.productName,
        category: product.category,
        prescriptionRequired: product.prescriptionRequired ?? null,
        unitPrice: product.salePrice,
        quantity: 1,
        prescriptions: [null],
      },
    ]);
  }

  function insertProduct(product: InventorySearchHit): void {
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

  function applyCustomer(next: CustomerSearchHit): void {
    setDraft(draftFromHit(next));
    setCustomerQuery(next.name);
    setMenuOpen(false);
    setMatch(null);
    setIgnoredMatch(null);
    setCustomerPrompt(null);
    setCustomerIssues({});
    if (token && !offline) {
      void loadCustomerProfile(token, next.id)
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
          setCustomerQuery(profile.name);
        })
        .catch(() => undefined);
    }
    if (!pendingProduct) {
      return;
    }
    const product = pendingProduct;
    setPendingProduct(null);
    setQuery('');
    insertProduct(product);
  }

  async function lookupMatch(number: string): Promise<CustomerSearchHit | null> {
    if (contactDigits(number).length < 10) {
      return null;
    }
    if (!token || offline) {
      const snapshot = await readPosSnapshot();
      return matchingCustomer(snapshot.customers.map(customerSearchHitFromCache), number);
    }
    const hits = await searchPosCustomers(token, number).catch(() => []);
    return matchingCustomer(hits, number);
  }

  function considerMatch(number: string, linkedId: string | null = draft.id): void {
    void lookupMatch(number).then((found) => {
      if (
        !found ||
        linkedId === found.id ||
        ignoredMatch === `${found.id}:${contactDigits(number)}`
      ) {
        return;
      }
      setMatch(found);
    });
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

  function toggleLabService(lineId: string, slot: number, serviceId: string): void {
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

  function writeSlot(id: string, slot: number, prescription: LinePrescriptionInput | null): void {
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

  function attachLinePrescription(
    id: string,
    slot: number,
    value: SavedPrescription | ItemPrescription,
    labOrgId: string,
  ): void {
    const savedId = 'source' in value ? value.id : undefined;
    const chosenLab = labOrgId.length > 0 ? labOrgId : undefined;
    if (savedId || !draft.id || !token || offline) {
      writeSlot(id, slot, linePrescription(value, savedId, chosenLab));
      return;
    }
    void saveCustomerPrescription(token, draft.id, value)
      .then((created) => {
        setSavedPrescriptions((current) => [
          created,
          ...current.filter((entry) => entry.id !== created.id),
        ]);
        writeSlot(id, slot, linePrescription(created, created.id, chosenLab));
      })
      .catch((reason: unknown) => {
        writeSlot(id, slot, linePrescription(value, undefined, chosenLab));
        setError(reason instanceof Error ? reason.message : 'The prescription could not be saved.');
      });
  }

  const saleBlock =
    lines
      .map((line) =>
        lineCompleteIssue(line, {
          sendOwnLab: labsReady && labs.length === 0 && sendOwnLab,
          assignAllToLab,
        }),
      )
      .find((issue) => issue !== null) ??
    shopServiceProblem(lines, shopServices, labsReady && labs.length === 0 && sendOwnLab);

  const rxLine = lines.find((line) => line.lineId === rxTarget?.lineId) ?? null;
  const rxSlot = rxTarget?.slot ?? 0;
  const rxReading = rxLine
    ? (fitPrescriptionSlots(rxLine.prescriptions, lineSlotCount(rxLine))[rxSlot] ?? null)
    : null;

  async function resolveCustomerId(): Promise<string> {
    if (match) {
      throw new Error('Confirm the customer already on file, or edit this as a new customer.');
    }
    if (draft.id) {
      if (token && !offline) {
        await updateCustomerRecord(token, draft.id, {
          ...(draft.gender ? { gender: draft.gender } : {}),
          dateOfBirth: draft.dateOfBirth,
          referredBy: draft.referredBy,
          whatsappNumber: draft.whatsappNumber,
        });
      }
      return draft.id;
    }
    const found = (await lookupMatch(draft.phone)) ?? (await lookupMatch(draft.whatsappNumber));
    if (
      found &&
      ignoredMatch !== `${found.id}:${contactDigits(draft.phone || draft.whatsappNumber)}`
    ) {
      setMatch(found);
      throw new Error('This contact is already on file.');
    }
    const phone = draft.phone.trim();
    if (draft.name.trim().length === 0 || draft.whatsappNumber.trim().length === 0) {
      throw new Error('Enter the customer name and WhatsApp number.');
    }
    if (!token || offline) {
      throw new Error('Connect to the internet to add a customer.');
    }
    const created = await createCustomerRecord(token, {
      name: draft.name.trim(),
      ...(phone ? { phone } : {}),
      whatsappNumber: draft.whatsappNumber,
      ...(draft.gender ? { gender: draft.gender } : {}),
      ...(draft.dateOfBirth ? { dateOfBirth: draft.dateOfBirth } : {}),
      referredBy: draft.referredBy,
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

  async function complete(): Promise<void> {
    if (lines.length === 0) {
      return;
    }
    const nextIssues: { name?: string; whatsapp?: string; gender?: string } = {};
    if (draft.name.trim().length === 0) {
      nextIssues.name = 'Enter the customer name.';
    }
    if (draft.whatsappNumber.trim().length === 0) {
      nextIssues.whatsapp = 'Enter the WhatsApp number.';
    }
    if (!draft.gender) {
      nextIssues.gender = 'Choose the customer gender.';
    }
    if (nextIssues.name || nextIssues.whatsapp || nextIssues.gender) {
      setCustomerIssues(nextIssues);
      setError(null);
      return;
    }
    setCustomerIssues({});
    const labLines = lines.filter((line) =>
      needsPrescription(line.category, line.productName, line.prescriptionRequired),
    );
    const ownLab = labsReady && labs.length === 0;
    const ownReady = lines.some((line) =>
      line.prescriptions.some((slot) => slot !== null && hasFilledPrescription(slot)),
    );
    const sendOwn = ownLab && sendOwnLab && ownReady;
    const blocked = lines
      .map((line) =>
        lineCompleteIssue(line, {
          sendOwnLab: ownLab && sendOwnLab,
          assignAllToLab,
        }),
      )
      .find((issue) => issue !== null);
    if (blocked) {
      const missing = labLines.find((line) => missingPrescription(line) !== null);
      const slot = missing ? missingPrescription(missing) : null;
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
      assignAllToLab &&
      billLabId.length > 0 &&
      labLines.length > 0 &&
      labLines.every((line) => missingPrescription(line) === null);
    if (!ownLab && labLines.length === 0 && assignAllToLab) {
      setAssignAllToLab(false);
      setBillLabId('');
    } else if (!ownLab && assignAllToLab && !sendToLab) {
      const missing = labLines.find((line) => missingPrescription(line) !== null);
      const slot = missing ? missingPrescription(missing) : null;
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
    const deliveryFields = deliverNow
      ? { deliveryAddress: address, deliveryCharge: centsToMoney(moneyToCents(chargeText)) }
      : {};
    const totalCents = moneyToCents(totals.total);
    const receivedText = amountReceived.trim();
    const receivedCents = /^\d{1,10}(\.\d{1,2})?$/.test(receivedText)
      ? moneyToCents(receivedText)
      : null;
    if (paymentType === 'CREDIT' && (receivedCents === null || receivedCents > totalCents)) {
      setError('Enter an amount from zero up to the bill total.');
      return;
    }
    const floor = cartFitsStockFloor(lines, (batchId) => stockRef.current.get(batchId));
    if (!floor.ok) {
      const stock = stockRef.current.get(
        lines.find((line) => line.productName === floor.productName)?.inventoryBatchId ?? '',
      );
      setStockPrompt({
        mode: 'stop',
        productName: floor.productName,
        stock: stock ?? 0,
        allowance: unitsBeforeStockFloor(stock ?? 0),
      });
      return;
    }
    const settledCents =
      paymentType === 'CREDIT' && receivedCents !== null ? receivedCents : totalCents;
    setBusy(true);
    setError(null);
    try {
      const customerId = await resolveCustomerId();
      const localId = crypto.randomUUID();
      const payload = {
        localId,
        customerId,
        paymentType,
        ...(paymentType === 'CREDIT' ? { amountReceived: centsToMoney(settledCents) } : {}),
        discount: totals.discount,
        items: lines.map((line) => {
          const slots = fitPrescriptionSlots(line.prescriptions, lineSlotCount(line)).map((slot) =>
            slot && hasFilledPrescription(slot) ? slot : null,
          );
          const first = slots.find((slot) => slot !== null);
          return {
            inventoryBatchId: line.inventoryBatchId,
            quantity: line.quantity,
            unitPrice: normalizePrice(line.unitPrice),
            ...(first ? { prescription: first } : {}),
            ...(slots.some((slot) => slot !== null) ? { prescriptions: slots } : {}),
            ...(line.repeatPrescriptionAndLab === true && line.quantity > 1
              ? { repeatPrescriptionAndLab: true }
              : {}),
          };
        }),
        ...(sendOwn ? { sendPrescriptionToLab: true } : {}),
        ...(sendToLab ? { assignAllToLab: true, billLabOrgId: billLabId } : {}),
        ...(holdHandover ? { handoverPending: true } : {}),
        ...deliveryFields,
      };
      if (!offline && token) {
        const receipt = await createPosInvoice(token, payload);
        markCheckoutReceipt();
        router.replace(shopPagePath(`/retailer/billing/${receipt.id}/receipt`));
        return;
      }
      await recordCartSale({
        customerId,
        items: payload.items,
        discount: totals.discount,
        status: paymentType === 'CREDIT' && settledCents < totalCents ? 'CREDIT' : 'PAID',
        paymentType,
        ...(paymentType === 'CREDIT' ? { amountReceived: centsToMoney(settledCents) } : {}),
        localId,
        ...(sendOwn ? { sendPrescriptionToLab: true } : {}),
        ...(sendToLab ? { assignAllToLab: true, billLabOrgId: billLabId } : {}),
        ...(holdHandover ? { handoverPending: true } : {}),
        ...deliveryFields,
      });
      await registerInvoiceSync();
      markCheckoutReceipt();
      router.replace(shopPagePath(`/retailer/billing/local/${localId}/receipt`));
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'The sale could not be completed.';
      if (message === 'Enter the customer name and WhatsApp number.') {
        setCustomerIssues({
          ...(draft.name.trim().length === 0 ? { name: 'Enter the customer name.' } : {}),
          ...(draft.whatsappNumber.trim().length === 0
            ? { whatsapp: 'Enter the WhatsApp number.' }
            : {}),
        });
        setError(null);
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3">
      {error || (lines.length > 0 && saleBlock) ? (
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
          {error ?? saleBlock}
        </p>
      ) : null}
      {customerPrompt && !menuOpen ? (
        <p className="rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber" role="status">
          {customerPrompt}
        </p>
      ) : null}
      <BillingPad
        stacked={stacked}
        dense={dense}
        shopName={shopName}
        billHeading={billHeading}
        billTagline={billTagline}
        billTerms={billTerms}
        billLogoUrl={billLogoUrl}
        headerContact={headerContact}
        canComplete={
          (paymentType !== 'CREDIT' ||
            (/^\d{1,10}(\.\d{1,2})?$/.test(amountReceived.trim()) &&
              moneyToCents(amountReceived.trim()) <= moneyToCents(totals.total))) &&
          (!deliverNow ||
            (deliveryAddress.trim().length > 0 &&
              /^\d{1,10}(\.\d{1,2})?$/.test(deliveryCharge.trim()))) &&
          saleBlock === null
        }
        servicesByLab={servicesByLab}
        onToggleLabService={toggleLabService}
        shopServices={shopServices}
        onToggleShopService={toggleShopService}
        onShopServicePrice={setShopServicePrice}
        customer={
          <BillCustomerSection
            compact={false}
            draft={draft}
            suggestions={customers}
            menuOpen={menuOpen}
            focusTick={focusTick}
            match={match}
            nameError={customerIssues.name}
            whatsappError={customerIssues.whatsapp}
            genderError={customerIssues.gender}
            onName={(value) => {
              if (value.trim().length > 0) {
                setCustomerIssues((current) => ({ ...current, name: undefined }));
              }
              setCustomerQuery(value);
              setMenuOpen(true);
              setDraft((current) => {
                if (current.id && value !== current.name) {
                  considerMatch(current.phone || current.whatsappNumber, null);
                  return { ...current, name: value, id: null, outstanding: null };
                }
                return { ...current, name: value };
              });
            }}
            onPhone={(value) => {
              setMatch(null);
              setDraft((current) =>
                current.phone === value
                  ? current
                  : { ...current, phone: value, id: null, outstanding: null },
              );
            }}
            onWhatsapp={(value) => {
              if (value.trim().length > 0) {
                setCustomerIssues((current) => ({ ...current, whatsapp: undefined }));
              }
              setDraft((current) => ({ ...current, whatsappNumber: value }));
            }}
            onGender={(gender) => {
              if (gender) {
                setCustomerIssues((current) => ({ ...current, gender: undefined }));
              }
              setDraft((current) => ({ ...current, gender }));
            }}
            onDateOfBirth={(dateOfBirth) => setDraft((current) => ({ ...current, dateOfBirth }))}
            onAge={(age) => setDraft((current) => ({ ...current, age }))}
            onMenu={(open) => {
              setMenuOpen(open);
              if (open) {
                setCustomerQuery(draft.name);
              }
            }}
            onPick={applyCustomer}
            onPhoneBlur={() => {
              if (!draft.id) {
                considerMatch(draft.phone);
              }
            }}
            onWhatsappBlur={() => {
              if (!draft.id) {
                considerMatch(draft.whatsappNumber);
              }
            }}
            onUseMatch={() => {
              if (match) {
                applyCustomer(match);
              }
            }}
            onEditMatch={() => {
              if (!match) {
                return;
              }
              setIgnoredMatch(`${match.id}:${contactDigits(draft.phone || draft.whatsappNumber)}`);
              setMatch(null);
              setDraft((current) => ({ ...current, id: null, outstanding: null }));
              setFocusTick((current) => current + 1);
            }}
          />
        }
        lines={lines}
        labs={labs}
        query={query}
        products={products}
        discountMode={discountMode}
        discountInput={discountInput}
        subtotal={totals.subtotal}
        discount={totals.discount}
        total={totals.total}
        paymentType={paymentType}
        amountReceived={amountReceived}
        makeDelivery={makeDelivery}
        deliveryAddress={deliveryAddress}
        deliveryCharge={deliveryCharge}
        handoverPending={holdHandover}
        handoverLocked={handoverLocked}
        assignAllToLab={assignAllToLab}
        ownLab={labsReady && labs.length === 0}
        ownLabChecked={sendOwnLab}
        ownLabReady={lines.some((line) =>
          line.prescriptions.some((slot) => slot !== null && hasFilledPrescription(slot)),
        )}
        onOwnLab={setSendOwnLab}
        billLabId={billLabId}
        busy={busy}
        prescriptionLineId={rxLine?.lineId ?? null}
        prescriptionSlot={rxSlot}
        prescriptionPanel={
          rxLine ? (
            <LinePrescriptionDialog
              key={`${rxLine.lineId}:${rxSlot}`}
              productName={
                lineSlotCount(rxLine) > 1
                  ? `${rxLine.productName} · Prescription ${rxSlot + 1}`
                  : rxLine.productName
              }
              customerName={draft.name.trim() || null}
              saved={savedPrescriptions}
              billLines={lines.flatMap((line) =>
                fitPrescriptionSlots(line.prescriptions, lineSlotCount(line)).flatMap(
                  (reading, slot) => {
                    if (
                      (line.lineId === rxLine.lineId && slot === rxSlot) ||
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
                  },
                ),
              )}
              labs={labs}
              initialLabId={rxReading?.labOrgId ?? ''}
              initialPrescription={rxReading}
              onClose={() => setRxTarget(null)}
              onSkip={() => writeSlot(rxLine.lineId, rxSlot, null)}
              onUse={(record, labOrgId) =>
                attachLinePrescription(rxLine.lineId, rxSlot, record, labOrgId)
              }
              onSaveNew={(value, labOrgId) =>
                attachLinePrescription(rxLine.lineId, rxSlot, value, labOrgId)
              }
              onUpdate={async (record, value, labOrgId) => {
                if (!token || !draft.id || offline) {
                  throw new Error('Connect to the internet to update a saved prescription.');
                }
                const updated = await updateCustomerPrescription(token, draft.id, record.id, value);
                setSavedPrescriptions((current) =>
                  current.map((entry) =>
                    entry.id === updated.id && entry.source === 'SAVED' ? updated : entry,
                  ),
                );
                attachLinePrescription(rxLine.lineId, rxSlot, updated, labOrgId);
              }}
            />
          ) : null
        }
        onQuery={setQuery}
        onAdd={addProduct}
        maxQuantityForLine={(line) => {
          const others = lines.reduce(
            (sum, entry) =>
              entry.inventoryBatchId === line.inventoryBatchId && entry.lineId !== line.lineId
                ? sum + entry.quantity
                : sum,
            0,
          );
          return maxLineQuantityForStock(stockRef.current.get(line.inventoryBatchId), others);
        }}
        onQuantityOverMax={(line) => {
          const stock = stockRef.current.get(line.inventoryBatchId);
          const others = lines.reduce(
            (sum, entry) =>
              entry.inventoryBatchId === line.inventoryBatchId && entry.lineId !== line.lineId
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
        onQuantity={(id, quantity) => {
          if (!Number.isInteger(quantity) || quantity < 1) {
            return;
          }
          const line = lines.find((entry) => entry.lineId === id);
          if (!line) {
            return;
          }
          const others = lines.reduce(
            (sum, entry) =>
              entry.inventoryBatchId === line.inventoryBatchId && entry.lineId !== line.lineId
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
              entry.lineId === id
                ? {
                    ...entry,
                    quantity: next,
                    prescriptions: fitPrescriptionSlots(
                      entry.prescriptions,
                      next === 1
                        ? 1
                        : billPrescriptionSlotCount(next, entry.repeatPrescriptionAndLab === true),
                    ),
                    repeatPrescriptionAndLab:
                      next > 1 ? entry.repeatPrescriptionAndLab === true : false,
                  }
                : entry,
            ),
          );
          setRxTarget((current) =>
            current &&
            current.lineId === id &&
            current.slot >=
              billPrescriptionSlotCount(
                next,
                lines.find((entry) => entry.lineId === id)?.repeatPrescriptionAndLab === true,
              )
              ? null
              : current,
          );
        }}
        onPrice={(id, unitPrice) =>
          setLines((current) =>
            current.map((line) => (line.lineId === id ? { ...line, unitPrice } : line)),
          )
        }
        onRemove={(id) => {
          setLines((current) => current.filter((line) => line.lineId !== id));
          setRxTarget((current) => (current?.lineId === id ? null : current));
        }}
        onRepeatPrescription={setRepeatPrescription}
        onLinePrescription={(lineId, slot = 0) => {
          setRxTarget((current) =>
            current?.lineId === lineId && current.slot === slot
              ? null
              : lineId
                ? { lineId, slot }
                : null,
          );
        }}
        onDiscountMode={setDiscountMode}
        onDiscountInput={setDiscountInput}
        onPayment={setPaymentType}
        onAmountReceived={setAmountReceived}
        onMakeDelivery={setMakeDelivery}
        onDeliveryAddress={setDeliveryAddress}
        onDeliveryCharge={setDeliveryCharge}
        onHandoverPending={setHandoverPending}
        onAssignAll={(next) => {
          const labLines = lines.filter((line) =>
            needsPrescription(line.category, line.productName, line.prescriptionRequired),
          );
          if (labLines.length === 0) {
            setAssignAllToLab(false);
            setBillLabId('');
            return;
          }
          if (!next) {
            setAssignAllToLab(false);
            return;
          }
          const missing = labLines.find((line) => missingPrescription(line) !== null);
          const slot = missing ? missingPrescription(missing) : null;
          if (missing && slot !== null) {
            setAssignAllToLab(true);
            setRxTarget({ lineId: missing.lineId, slot });
            setError(
              missing.quantity > 1 && missing.repeatPrescriptionAndLab !== true
                ? `Add a prescription for each quantity of ${missing.productName} before sending this bill to a lab.`
                : `Add a prescription for ${missing.productName} before sending this bill to a lab.`,
            );
            return;
          }
          setError(null);
          setAssignAllToLab(true);
        }}
        onBillLab={setBillLabId}
        onComplete={() => {
          void complete();
        }}
      />
      {stockPrompt ? (
        <StockFloorDialog
          mode={stockPrompt.mode}
          productName={stockPrompt.productName}
          stock={stockPrompt.stock}
          allowance={stockPrompt.allowance}
          onRemove={() => setStockPrompt(null)}
          onAdd={() => {
            const accept = stockPrompt.mode === 'confirm' ? stockPrompt.accept : null;
            setStockPrompt(null);
            accept?.();
          }}
        />
      ) : null}
    </div>
  );
}

type StockPrompt = {
  mode: 'stop' | 'confirm';
  productName: string;
  stock: number;
  allowance: number;
  accept?: () => void;
};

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
    needsPrescription(line.category, line.productName, line.prescriptionRequired),
    { sendPrescriptionToLab: flags.sendOwnLab, assignAllToLab: flags.assignAllToLab },
    { requireJobs: true, requirePrescription: true },
  );
}

function missingPrescription(line: CartLine): number | null {
  const slots = fitPrescriptionSlots(line.prescriptions, lineSlotCount(line));
  const empty = slots.findIndex((slot) => !slot || !hasFilledPrescription(slot));
  return empty === -1 ? null : empty;
}

const SERVICE_PRICE = /^\d{1,10}(\.\d{1,2})?$/;

function shopServiceProblem(
  lines: readonly CartLine[],
  services: readonly { id: string; price: string }[],
  required = true,
): string | null {
  if (!required) {
    return null;
  }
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

function priceCart(
  lines: readonly CartLine[],
  mode: 'AMOUNT' | 'PERCENT',
  input: string,
  deliveryCharge: string,
): { subtotal: string; discount: string; total: string } {
  const subtotal = lines.reduce(
    (sum, line) => sum + moneyToCents(normalizePrice(line.unitPrice)) * line.quantity,
    0,
  );
  const discount = resolveDiscountCents(subtotal, mode, input);
  const charge = /^\d{1,10}(\.\d{1,2})?$/.test(deliveryCharge.trim())
    ? moneyToCents(deliveryCharge.trim())
    : 0;
  return {
    subtotal: centsToMoney(subtotal),
    discount: centsToMoney(discount),
    total: centsToMoney(subtotal - discount + charge),
  };
}

function normalizePrice(value: string): string {
  return /^\d{1,10}(\.\d{1,2})?$/.test(value) ? value : '0.00';
}

function matches(name: string, code: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) {
    return true;
  }
  return name.toLowerCase().includes(q) || code.toLowerCase().includes(q);
}
