import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from 'react';
import { BackHandler } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNativeStackNavigator,
  type NativeStackNavigationProp,
} from '@react-navigation/native-stack';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigatorScreenParams,
  type RouteProp,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';

import { MoreMenu } from './MoreMenu';
import { goBackFromMoreScreen, moreTabIsAwayFromMenu } from './more-back';
import { OrgShell } from './OrgShell';
import { useSignedInUser } from './session';
import { TabIcon, tabScreenOptions, tabTone } from './tab-options';
import { wholesalerOrderIsPurchase } from '../services/catalog-orders';
import { loadAllowedFeatures } from '../services/feature-api';
import { loadWholesalerShell } from '../services/mobile-directory';
import { CatalogListScreen } from '../screens/wholesaler/CatalogListScreen';
import { DashboardHomeScreen } from '../screens/wholesaler/DashboardHomeScreen';
import { OrderDetailScreen } from '../screens/wholesaler/OrderDetailScreen';
import { OrdersScreen } from '../screens/wholesaler/OrdersScreen';
import { ActivityScreen } from '../screens/wholesaler/ActivityScreen';
import { RetailersScreen } from '../screens/wholesaler/RetailersScreen';
import { ShopKhaataScreen } from '../screens/shop/ShopKhaataScreen';
import { CustomerListScreen } from '../screens/retailer/CustomerListScreen';
import { CustomerProfileScreen } from '../screens/retailer/CustomerProfileScreen';
import { LabConnectionsScreen } from '../screens/retailer/LabConnectionsScreen';
import { LabJobScreen } from '../screens/retailer/LabJobScreen';
import { LabJobsScreen } from '../screens/retailer/LabJobsScreen';
import { AgingReportScreen, CustomerReportScreen } from '../screens/shop/ShopReports';
import { ShopProfileScreen } from '../screens/shop/ShopProfile';
import { RetailerOrderScreen } from '../screens/retailer/RetailerOrderScreen';
import { RetailerOrdersScreen } from '../screens/retailer/RetailerOrdersScreen';
import { WholesalerCatalogScreen } from '../screens/retailer/WholesalerCatalogScreen';
import { WholesalerListScreen } from '../screens/retailer/WholesalerListScreen';
import { SaleRecordScreen } from '../screens/shop/SaleRecordScreen';
import { InventoryBatchScreen } from '../screens/retailer/InventoryBatchScreen';
import { POSScreen } from '../screens/retailer/POSScreen';
import { ShopLabOrdersScreen } from '../screens/retailer/ShopLabOrdersScreen';
import { PendingOrdersScreen } from '../screens/shop/PendingOrdersScreen';
import { ShopLabServicesScreen } from '../screens/retailer/ShopLabServicesScreen';
import { ReceiptScreen } from '../screens/retailer/ReceiptScreen';
import {
  BillPadScreen,
  BookLedgerScreen,
  DeliveriesScreen,
  BillsScreen,
  LedgerScreen,
  ListingScreen,
  PriceControlScreen,
  SalesReportScreen,
  SalesScreen,
  StockScreen,
  TeamScreen,
} from '../screens/shop/ShopFeatureScreens';
import { AlertsScreen } from '../screens/shared/AlertsScreen';
import { SettingsScreen } from '../screens/shared/SettingsScreen';
import { colors } from '../theme/colors';

export type OrdersStackParamList = {
  Inbox: undefined;
  Detail: { orderId: string };
};

export type WholesalerMoreParamList = {
  Menu: undefined;
  Alerts: undefined;
  Reports: undefined;
  Settings: undefined;
  POS: { draftId?: string; customerId?: string };
  Receipt: { invoiceId?: string; localId?: string; localRef?: string };
  Sales: undefined;
  SalesReports: undefined;
  LabOrders: undefined;
  PendingOrders: undefined;
  LabServices: undefined;
  Sale: { invoiceId: string; intent?: 'view' | 'edit' | 'pay' | 'cancel' };
  SaleReceipt: { invoiceId: string };
  Ledger: undefined;
  Book: undefined;
  Khaata: undefined;
  Stock: undefined;
  Batch: { batchId: string };
  Customers: undefined;
  Customer: { customerId: string };
  BillPad: undefined;
  Price: undefined;
  Listing: undefined;
  Team: undefined;
  CustomerReport: undefined;
  Aging: undefined;
  Deliveries: undefined;
  LabBills: undefined;
  Laboratories: undefined;
  LabJobs: undefined;
  LabJob: { jobId: string };
  ShopProfile: undefined;
  Wholesalers: undefined;
  CatalogShop: { wholesalerId: string };
  Purchases: undefined;
  Purchase: { orderId: string };
};

export type WholesalerTabParamList = {
  Dashboard: undefined;
  Orders: NavigatorScreenParams<OrdersStackParamList>;
  Catalog: undefined;
  Retailers: undefined;
  More: NavigatorScreenParams<WholesalerMoreParamList>;
};

const RefreshPending = createContext<() => void>(() => undefined);
const Tabs = createBottomTabNavigator<WholesalerTabParamList>();
const Orders = createNativeStackNavigator<OrdersStackParamList>();
const More = createNativeStackNavigator<WholesalerMoreParamList>();
const stackOptions = { headerShown: false } as const;

function freshDraftId(): string {
  return `${Date.now()}`;
}

export function WholesalerTabs(): ReactElement {
  const [pending, setPending] = useState(0);
  const refresh = useCallback(() => {
    void loadWholesalerShell()
      .then((shell) => setPending(shell.pendingOrderCount))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <RefreshPending.Provider value={refresh}>
      <OrgShell>
        <Tabs.Navigator backBehavior="history" screenOptions={tabScreenOptions}>
          <Tabs.Screen
            name="Dashboard"
            component={DashboardRoute}
            options={{
              tabBarActiveTintColor: tabTone('dashboard').solid,
              tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="dashboard" />,
            }}
          />
          <Tabs.Screen
            name="Orders"
            component={OrdersStack}
            options={{
              tabBarBadge: pending > 0 ? pending : undefined,
              tabBarBadgeStyle: { backgroundColor: colors.blue, color: colors.white, fontSize: 12 },
              tabBarActiveTintColor: tabTone('orders').solid,
              tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="orders" />,
            }}
          />
          <Tabs.Screen
            name="Catalog"
            component={CatalogListScreen}
            options={{
              tabBarActiveTintColor: tabTone('catalog').solid,
              tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="catalog" />,
            }}
          />
          <Tabs.Screen
            name="Retailers"
            component={RetailersScreen}
            options={{
              tabBarActiveTintColor: tabTone('retailers').solid,
              tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="retailers" />,
            }}
          />
          <Tabs.Screen
            name="More"
            component={MoreStack}
            listeners={({ navigation }) => ({
              tabPress: (event) => {
                const route = navigation
                  .getState()
                  .routes.find((item: { name: string }) => item.name === 'More');
                if (moreTabIsAwayFromMenu(route)) {
                  event.preventDefault();
                  navigation.navigate('More', {
                    state: { index: 0, routes: [{ name: 'Menu' }] },
                  });
                }
              },
            })}
            options={{
              tabBarActiveTintColor: tabTone('more').solid,
              tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="more" />,
            }}
          />
        </Tabs.Navigator>
      </OrgShell>
    </RefreshPending.Provider>
  );
}

function DashboardRoute(): ReactElement {
  const navigation = useNavigation<BottomTabNavigationProp<WholesalerTabParamList>>();
  const [allowed, setAllowed] = useState<Set<string> | null>(null);
  useEffect(() => {
    void loadAllowedFeatures()
      .then((features) => setAllowed(new Set(features)))
      .catch(() => setAllowed(null));
  }, []);
  const canOpenPendingOrders = allowed === null || allowed.has('billing');
  return (
    <DashboardHomeScreen
      canOpenPendingOrders={canOpenPendingOrders}
      onOpenOrder={(orderId) =>
        navigation.navigate('Orders', { screen: 'Detail', params: { orderId } })
      }
      onNewOrder={() => navigation.navigate('Orders', { screen: 'Inbox' })}
      onNewSale={() =>
        navigation.navigate('More', {
          state: {
            index: 0,
            routes: [{ name: 'POS', params: { draftId: freshDraftId() } }],
          },
        })
      }
      onOpenPendingOrders={() =>
        navigation.navigate('More', {
          state: {
            index: 0,
            routes: [{ name: 'PendingOrders' }],
          },
        })
      }
    />
  );
}

function OrdersStack(): ReactElement {
  return (
    <Orders.Navigator screenOptions={stackOptions}>
      <Orders.Screen name="Inbox" component={InboxRoute} />
      <Orders.Screen name="Detail" component={DetailRoute} />
    </Orders.Navigator>
  );
}

function InboxRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<OrdersStackParamList>>();
  const refresh = useContext(RefreshPending);
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  return <OrdersScreen onOpen={(orderId) => navigation.navigate('Detail', { orderId })} />;
}

function DetailRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<OrdersStackParamList, 'Detail'>>();
  const route = useRoute<RouteProp<OrdersStackParamList, 'Detail'>>();
  return <OrderDetailScreen orderId={route.params.orderId} onBack={() => navigation.goBack()} />;
}

function MoreStack(): ReactElement {
  return (
    <More.Navigator screenOptions={stackOptions}>
      <More.Screen name="Menu" component={MoreMenuRoute} />
      <More.Screen name="Alerts" component={AlertsRoute} />
      <More.Screen name="Reports" component={ActivityRoute} />
      <More.Screen name="Settings" component={SettingsRoute} />
      <More.Screen name="POS" component={PosRoute} />
      <More.Screen name="Receipt" component={ReceiptRoute} options={{ gestureEnabled: false }} />
      <More.Screen name="Sales" component={SalesRoute} />
      <More.Screen name="PendingOrders" component={PendingOrdersRoute} />
      <More.Screen name="LabOrders" component={LabOrdersRoute} />
      <More.Screen name="LabServices" component={LabServicesRoute} />
      <More.Screen name="SalesReports" component={SalesReportsRoute} />
      <More.Screen name="Sale" component={SaleRoute} />
      <More.Screen name="SaleReceipt" component={SaleReceiptRoute} />
      <More.Screen name="Ledger" component={LedgerRoute} />
      <More.Screen name="Book" component={BookRoute} />
      <More.Screen name="Khaata" component={KhaataRoute} />
      <More.Screen name="CustomerReport" component={CustomerReportRoute} />
      <More.Screen name="Aging" component={AgingRoute} />
      <More.Screen name="Deliveries" component={DeliveriesRoute} />
      <More.Screen name="LabBills" component={LabBillsRoute} />
      <More.Screen name="Laboratories" component={LaboratoriesRoute} />
      <More.Screen name="LabJobs" component={LabJobsRoute} />
      <More.Screen name="LabJob" component={LabJobRoute} />
      <More.Screen name="ShopProfile" component={ShopProfileRoute} />
      <More.Screen name="Wholesalers" component={WholesalersRoute} />
      <More.Screen name="CatalogShop" component={CatalogShopRoute} />
      <More.Screen name="Purchases" component={PurchasesRoute} />
      <More.Screen name="Purchase" component={PurchaseRoute} />
      <More.Screen name="Stock" component={StockRoute} />
      <More.Screen name="Batch" component={StockBatchRoute} />
      <More.Screen name="Customers" component={CustomersRoute} />
      <More.Screen name="Customer" component={CustomerRoute} />
      <More.Screen name="BillPad" component={BillPadRoute} />
      <More.Screen name="Price" component={PriceRoute} />
      <More.Screen name="Listing" component={ListingRoute} />
      <More.Screen name="Team" component={TeamRoute} />
    </More.Navigator>
  );
}

function AlertsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  const tabs = navigation.getParent<BottomTabNavigationProp<WholesalerTabParamList>>();
  return (
    <AlertsScreen
      onBack={() => goBackFromMoreScreen(navigation)}
      onAction={(alert) => {
        if (alert.type === 'LOW_STOCK') {
          if (alert.relatedEntityId) {
            navigation.navigate('Batch', { batchId: alert.relatedEntityId });
          } else {
            navigation.navigate('Stock');
          }
          return;
        }
        if (
          (alert.type === 'PAYMENT_DUE' || alert.type === 'PAYMENT_OVERDUE') &&
          alert.relatedEntityType === 'Customer' &&
          alert.relatedEntityId
        ) {
          navigation.navigate('Customer', { customerId: alert.relatedEntityId });
          return;
        }
        if (alert.type.startsWith('ORDER_') && alert.relatedEntityId) {
          const orderId = alert.relatedEntityId;
          void wholesalerOrderIsPurchase(orderId)
            .then((purchase) => {
              if (purchase) {
                navigation.navigate('Purchase', { orderId });
                return;
              }
              tabs?.navigate('Orders', {
                screen: 'Detail',
                params: { orderId },
              });
            })
            .catch(() => {
              tabs?.navigate('Orders', {
                screen: 'Detail',
                params: { orderId },
              });
            });
          return;
        }
        if (alert.type.startsWith('LAB_') && alert.relatedEntityId) {
          navigation.navigate('LabJob', { jobId: alert.relatedEntityId });
        }
      }}
    />
  );
}

function MoreMenuRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  const user = useSignedInUser();
  const [allowed, setAllowed] = useState<Set<string> | null>(null);
  useEffect(() => {
    void loadAllowedFeatures()
      .then((features) => setAllowed(new Set(features)))
      .catch(() => setAllowed(null));
  }, []);
  const show = (feature: string): boolean => allowed === null || allowed.has(feature);
  const items = [
    show('notifications')
      ? {
          section: 'Overview',
          icon: 'alerts' as const,
          label: 'Alerts',
          onPress: () => navigation.navigate('Alerts'),
        }
      : null,
    show('billing')
      ? {
          section: 'Shop',
          icon: 'billing' as const,
          label: 'POS billing',
          onPress: () => navigation.navigate('POS', { draftId: freshDraftId() }),
        }
      : null,
    show('billing')
      ? {
          section: 'Shop',
          icon: 'orders' as const,
          label: 'Pending orders',
          onPress: () => navigation.navigate('PendingOrders'),
        }
      : null,
    show('billing')
      ? {
          section: 'Shop',
          icon: 'laboratories' as const,
          label: 'Orders in Lab',
          onPress: () => navigation.navigate('LabOrders'),
        }
      : null,
    show('billing')
      ? {
          section: 'Shop',
          icon: 'services' as const,
          label: 'Lab services',
          onPress: () => navigation.navigate('LabServices'),
        }
      : null,
    show('sales')
      ? {
          section: 'Shop',
          icon: 'sales' as const,
          label: 'Sales',
          onPress: () => navigation.navigate('Sales'),
        }
      : null,
    show('sales')
      ? {
          section: 'Shop',
          icon: 'reports' as const,
          label: 'Sales reports',
          onPress: () => navigation.navigate('SalesReports'),
        }
      : null,
    user.role === 'ADMIN'
      ? {
          section: 'Shop',
          icon: 'ledger' as const,
          label: 'Ledger',
          onPress: () => navigation.navigate('Ledger'),
        }
      : null,
    show('sales')
      ? {
          section: 'Shop',
          icon: 'customers' as const,
          label: 'Customer report',
          onPress: () => navigation.navigate('CustomerReport'),
        }
      : null,
    user.role === 'ADMIN'
      ? {
          section: 'Shop',
          icon: 'ledger' as const,
          label: 'Aging report',
          onPress: () => navigation.navigate('Aging'),
        }
      : null,
    show('billing')
      ? {
          section: 'Shop',
          icon: 'labJobs' as const,
          label: 'Lab jobs',
          onPress: () => navigation.navigate('LabJobs'),
        }
      : null,
    show('billing')
      ? {
          section: 'Shop',
          icon: 'deliveries' as const,
          label: 'Deliveries',
          onPress: () => navigation.navigate('Deliveries'),
        }
      : null,
    show('billing')
      ? {
          section: 'Shop',
          icon: 'laboratories' as const,
          label: 'Laboratories',
          onPress: () => navigation.navigate('Laboratories'),
        }
      : null,
    show('billing')
      ? {
          section: 'Shop',
          icon: 'billing' as const,
          label: 'Lab bills',
          onPress: () => navigation.navigate('LabBills'),
        }
      : null,
    show('orders')
      ? {
          section: 'Catalog',
          icon: 'wholesalers' as const,
          label: 'Wholesalers',
          onPress: () => navigation.navigate('Wholesalers'),
        }
      : null,
    show('orders')
      ? {
          section: 'Catalog',
          icon: 'orders' as const,
          label: 'Purchases',
          onPress: () => navigation.navigate('Purchases'),
        }
      : null,
    show('ledger')
      ? {
          section: 'Catalog',
          icon: 'ledger' as const,
          label: 'Retailer accounts',
          onPress: () => navigation.navigate('Book'),
        }
      : null,
    user.role === 'ADMIN'
      ? {
          section: 'Shop',
          icon: 'ledger' as const,
          label: 'Khaata',
          onPress: () => navigation.navigate('Khaata'),
        }
      : null,
    show('inventory')
      ? {
          section: 'Shop',
          icon: 'inventory' as const,
          label: 'Shop stock',
          onPress: () => navigation.navigate('Stock'),
        }
      : null,
    show('customers')
      ? {
          section: 'Shop',
          icon: 'customers' as const,
          label: 'Customers',
          onPress: () => navigation.navigate('Customers'),
        }
      : null,
    show('billPad')
      ? {
          section: 'Shop',
          icon: 'billPad' as const,
          label: 'Bill pad',
          onPress: () => navigation.navigate('BillPad'),
        }
      : null,
    show('priceControl')
      ? {
          section: 'Catalog',
          icon: 'price' as const,
          label: 'Price control',
          onPress: () => navigation.navigate('Price'),
        }
      : null,
    show('reports')
      ? {
          section: 'Insights',
          icon: 'reports' as const,
          label: 'Order activity',
          onPress: () => navigation.navigate('Reports'),
        }
      : null,
    {
      section: 'Account',
      icon: 'profile' as const,
      label: 'Shop profile',
      onPress: () => navigation.navigate('ShopProfile'),
    },
    {
      section: 'Insights',
      icon: 'profile' as const,
      label: 'Listing profile',
      onPress: () => navigation.navigate('Listing'),
    },
    user.role === 'ADMIN'
      ? {
          section: 'Account',
          icon: 'team' as const,
          label: 'Team',
          onPress: () => navigation.navigate('Team'),
        }
      : null,
    {
      section: 'Account',
      icon: 'settings' as const,
      label: 'Settings',
      onPress: () => navigation.navigate('Settings'),
    },
  ].filter((item): item is NonNullable<typeof item> => item !== null);
  return <MoreMenu items={items} />;
}

function back(navigation: NativeStackNavigationProp<WholesalerMoreParamList>): () => void {
  return () => goBackFromMoreScreen(navigation);
}

function SettingsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <SettingsScreen onBack={back(navigation)} />;
}

function ActivityRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <ActivityScreen onBack={back(navigation)} />;
}

function PosRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList, 'POS'>>();
  const route = useRoute<RouteProp<WholesalerMoreParamList, 'POS'>>();
  const leaveBill = useCallback((): void => {
    goBackFromMoreScreen(navigation);
    navigation.setParams({ draftId: freshDraftId() });
  }, [navigation]);
  return (
    <POSScreen
      key={`${route.params?.draftId ?? 'bill'}-${route.params?.customerId ?? ''}`}
      presetCustomerId={route.params?.customerId}
      onBack={leaveBill}
      onReceipt={(target) =>
        navigation.reset({
          index: 2,
          routes: [
            { name: 'Menu' },
            { name: 'POS', params: { draftId: freshDraftId() } },
            { name: 'Receipt', params: target },
          ],
        })
      }
    />
  );
}

function ReceiptRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList, 'Receipt'>>();
  const tabs = navigation.getParent<BottomTabNavigationProp<WholesalerTabParamList>>();
  const route = useRoute<RouteProp<WholesalerMoreParamList, 'Receipt'>>();
  const leavingReceipt = useRef(false);
  const goHome = useCallback((): void => {
    leavingReceipt.current = true;
    tabs?.navigate('Dashboard');
    navigation.reset({ index: 0, routes: [{ name: 'Menu' }] });
  }, [navigation, tabs]);
  const startNewInvoice = useCallback((): void => {
    leavingReceipt.current = true;
    navigation.reset({
      index: 1,
      routes: [{ name: 'Menu' }, { name: 'POS', params: { draftId: freshDraftId() } }],
    });
  }, [navigation]);
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (leavingReceipt.current) {
        return;
      }
      event.preventDefault();
      goHome();
    });
    return unsubscribe;
  }, [goHome, navigation]);
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        goHome();
        return true;
      });
      return () => subscription.remove();
    }, [goHome]),
  );
  return (
    <ReceiptScreen
      invoiceId={route.params.invoiceId}
      localId={route.params.localId}
      localRef={route.params.localRef}
      onBack={goHome}
      onNewInvoice={startNewInvoice}
    />
  );
}

function SalesReportsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <SalesReportScreen title="Sales reports" onBack={back(navigation)} />;
}

function LabServicesRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  const user = useSignedInUser();
  return <ShopLabServicesScreen canEdit={user.role === 'ADMIN'} onBack={back(navigation)} />;
}

function PendingOrdersRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return (
    <PendingOrdersScreen
      onBack={back(navigation)}
      onOpenBill={(invoiceId, intent) => navigation.navigate('Sale', { invoiceId, intent })}
    />
  );
}

function LabOrdersRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <ShopLabOrdersScreen onBack={back(navigation)} />;
}

function SalesRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  const user = useSignedInUser();
  return (
    <SalesScreen
      canEdit={user.role === 'ADMIN'}
      onBack={back(navigation)}
      onOpenInvoice={(invoiceId, intent) => navigation.navigate('Sale', { invoiceId, intent })}
      onOpenReceipt={(invoiceId) => navigation.navigate('SaleReceipt', { invoiceId })}
    />
  );
}

function SaleRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList, 'Sale'>>();
  const route = useRoute<RouteProp<WholesalerMoreParamList, 'Sale'>>();
  const user = useSignedInUser();
  return (
    <SaleRecordScreen
      canEdit={user.role === 'ADMIN'}
      intent={route.params.intent}
      invoiceId={route.params.invoiceId}
      onBack={back(navigation)}
      onChanged={() => undefined}
      onOpenEdit={() =>
        navigation.push('Sale', { invoiceId: route.params.invoiceId, intent: 'edit' })
      }
      onOpenReceipt={(invoiceId) => navigation.navigate('SaleReceipt', { invoiceId })}
    />
  );
}

function SaleReceiptRoute(): ReactElement {
  const navigation =
    useNavigation<NativeStackNavigationProp<WholesalerMoreParamList, 'SaleReceipt'>>();
  const route = useRoute<RouteProp<WholesalerMoreParamList, 'SaleReceipt'>>();
  return (
    <ReceiptScreen
      invoiceId={route.params.invoiceId}
      onBack={() => goBackFromMoreScreen(navigation)}
      onNewInvoice={() => goBackFromMoreScreen(navigation)}
    />
  );
}

function KhaataRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <ShopKhaataScreen onBack={back(navigation)} />;
}

function LedgerRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return (
    <LedgerScreen
      onBack={back(navigation)}
      onOpenCustomer={(customerId) => navigation.navigate('Customer', { customerId })}
      onOpenInvoice={(invoiceId) => navigation.navigate('Sale', { invoiceId, intent: 'view' })}
    />
  );
}

function BookRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <BookLedgerScreen onBack={back(navigation)} />;
}

function CustomerReportRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <CustomerReportScreen onBack={back(navigation)} />;
}

function AgingRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <AgingReportScreen onBack={back(navigation)} />;
}

function DeliveriesRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <DeliveriesScreen onBack={back(navigation)} />;
}

function LabBillsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  const user = useSignedInUser();
  return (
    <BillsScreen canExport={user.role === 'ADMIN'} kind="retailer" onBack={back(navigation)} />
  );
}

function ShopProfileRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <ShopProfileScreen onBack={back(navigation)} />;
}

function LaboratoriesRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <LabConnectionsScreen onBack={back(navigation)} />;
}

function LabJobsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return (
    <LabJobsScreen
      onBack={back(navigation)}
      onLabs={() => navigation.navigate('Laboratories')}
      onOpen={(jobId) => navigation.navigate('LabJob', { jobId })}
    />
  );
}

function LabJobRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList, 'LabJob'>>();
  const route = useRoute<RouteProp<WholesalerMoreParamList, 'LabJob'>>();
  return <LabJobScreen jobId={route.params.jobId} onBack={back(navigation)} />;
}

function WholesalersRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return (
    <WholesalerListScreen
      onBack={back(navigation)}
      onOpen={(wholesalerId) => navigation.navigate('CatalogShop', { wholesalerId })}
    />
  );
}

function CatalogShopRoute(): ReactElement {
  const navigation =
    useNavigation<NativeStackNavigationProp<WholesalerMoreParamList, 'CatalogShop'>>();
  const route = useRoute<RouteProp<WholesalerMoreParamList, 'CatalogShop'>>();
  return (
    <WholesalerCatalogScreen
      wholesalerId={route.params.wholesalerId}
      onBack={back(navigation)}
      onOrdered={(orderId) => navigation.navigate('Purchase', { orderId })}
    />
  );
}

function PurchasesRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return (
    <RetailerOrdersScreen
      onBack={back(navigation)}
      onOpen={(orderId) => navigation.navigate('Purchase', { orderId })}
    />
  );
}

function PurchaseRoute(): ReactElement {
  const navigation =
    useNavigation<NativeStackNavigationProp<WholesalerMoreParamList, 'Purchase'>>();
  const route = useRoute<RouteProp<WholesalerMoreParamList, 'Purchase'>>();
  return <RetailerOrderScreen orderId={route.params.orderId} onBack={back(navigation)} />;
}

function StockRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return (
    <StockScreen
      onBack={back(navigation)}
      onOpen={(batchId) => navigation.navigate('Batch', { batchId })}
    />
  );
}

function StockBatchRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList, 'Batch'>>();
  const route = useRoute<RouteProp<WholesalerMoreParamList, 'Batch'>>();
  const user = useSignedInUser();
  return (
    <InventoryBatchScreen
      batchId={route.params.batchId}
      isOwner={user.role === 'ADMIN'}
      onBack={back(navigation)}
    />
  );
}

function CustomersRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return (
    <CustomerListScreen
      onBack={back(navigation)}
      onOpen={(customerId) => navigation.navigate('Customer', { customerId })}
      onNewInvoice={(customerId) =>
        navigation.navigate('POS', { draftId: freshDraftId(), customerId })
      }
    />
  );
}

function CustomerRoute(): ReactElement {
  const navigation =
    useNavigation<NativeStackNavigationProp<WholesalerMoreParamList, 'Customer'>>();
  const route = useRoute<RouteProp<WholesalerMoreParamList, 'Customer'>>();
  const user = useSignedInUser();
  return (
    <CustomerProfileScreen
      customerId={route.params.customerId}
      isOwner={user.role === 'ADMIN'}
      onBack={back(navigation)}
      onNewInvoice={() =>
        navigation.navigate('POS', {
          draftId: freshDraftId(),
          customerId: route.params.customerId,
        })
      }
      onOpenInvoice={(invoiceId) => navigation.navigate('Sale', { invoiceId, intent: 'view' })}
    />
  );
}

function BillPadRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <BillPadScreen onBack={back(navigation)} />;
}

function PriceRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <PriceControlScreen onBack={back(navigation)} />;
}

function ListingRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <ListingScreen onBack={back(navigation)} />;
}

function TeamRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<WholesalerMoreParamList>>();
  return <TeamScreen kind="wholesaler" onBack={back(navigation)} />;
}
