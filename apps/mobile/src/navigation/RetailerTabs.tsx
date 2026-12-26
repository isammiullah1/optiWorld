import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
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

import { SyncStatusIcon } from '../components/shared';
import { MoreMenu } from './MoreMenu';
import { OrgShell } from './OrgShell';
import { useSignedInUser } from './session';
import { TabIcon, tabScreenOptions, tabTone } from './tab-options';
import { useConnectivityStore } from '../store/connectivity.store';
import { CustomerListScreen } from '../screens/retailer/CustomerListScreen';
import { CustomerProfileScreen } from '../screens/retailer/CustomerProfileScreen';
import { DashboardScreen, type DashboardTarget } from '../screens/retailer/DashboardScreen';
import { SaleRecordScreen } from '../screens/shop/SaleRecordScreen';
import { InventoryBatchScreen } from '../screens/retailer/InventoryBatchScreen';
import { InventoryScreen } from '../screens/retailer/InventoryScreen';
import { LabConnectionsScreen } from '../screens/retailer/LabConnectionsScreen';
import { LabJobScreen } from '../screens/retailer/LabJobScreen';
import { LabJobsScreen } from '../screens/retailer/LabJobsScreen';
import { ShopLabOrdersScreen } from '../screens/retailer/ShopLabOrdersScreen';
import { ShopLabServicesScreen } from '../screens/retailer/ShopLabServicesScreen';
import { AgingReportScreen, CustomerReportScreen } from '../screens/shop/ShopReports';
import { POSScreen } from '../screens/retailer/POSScreen';
import { ReceiptScreen } from '../screens/retailer/ReceiptScreen';
import { RetailerOrderScreen } from '../screens/retailer/RetailerOrderScreen';
import { RetailerOrdersScreen } from '../screens/retailer/RetailerOrdersScreen';
import { AlertsScreen } from '../screens/shared/AlertsScreen';
import { WholesalerCatalogScreen } from '../screens/retailer/WholesalerCatalogScreen';
import { WholesalerListScreen } from '../screens/retailer/WholesalerListScreen';
import { SettingsScreen } from '../screens/shared/SettingsScreen';
import { loadAllowedFeatures } from '../services/feature-api';
import { ShopProfileScreen } from '../screens/shop/ShopProfile';
import {
  BillPadScreen,
  BillsScreen,
  DeliveriesScreen,
  LedgerScreen,
  SalesReportScreen,
  SalesScreen,
  StockScreen,
  TeamScreen,
} from '../screens/shop/ShopFeatureScreens';

export type BillsStackParamList = {
  POS: { draftId?: string; customerId?: string };
  Receipt: { invoiceId?: string; localId?: string; localRef?: string };
};

export type CustomersStackParamList = {
  List: undefined;
  Profile: { customerId: string };
};

export type RetailerMoreParamList = {
  Menu: undefined;
  Alerts: undefined;
  Settings: undefined;
  Wholesalers: undefined;
  Catalog: { wholesalerId: string };
  Orders: undefined;
  Order: { orderId: string };
  Laboratories: undefined;
  LabJobs: undefined;
  LabJob: { jobId: string };
  Sales: undefined;
  SalesReports: undefined;
  CustomerReport: undefined;
  Aging: undefined;
  LabOrders: undefined;
  LabServices: undefined;
  Sale: { invoiceId: string; intent?: 'view' | 'edit' | 'pay' | 'cancel' };
  SaleReceipt: { invoiceId: string };
  Batch: { batchId: string };
  Ledger: undefined;
  Stock: undefined;
  BillPad: undefined;
  Deliveries: undefined;
  LabBills: undefined;
  Team: undefined;
  ShopProfile: undefined;
};

export type InventoryStackParamList = {
  List: undefined;
  Batch: { batchId: string };
};

export type RetailerTabParamList = {
  Home: undefined;
  Bills: NavigatorScreenParams<BillsStackParamList>;
  Customers: NavigatorScreenParams<CustomersStackParamList>;
  Inventory: NavigatorScreenParams<InventoryStackParamList>;
  More: NavigatorScreenParams<RetailerMoreParamList>;
};

const Tabs = createBottomTabNavigator<RetailerTabParamList>();
const Bills = createNativeStackNavigator<BillsStackParamList>();
const Customers = createNativeStackNavigator<CustomersStackParamList>();
const Inventory = createNativeStackNavigator<InventoryStackParamList>();
const More = createNativeStackNavigator<RetailerMoreParamList>();

const stackOptions = { headerShown: false } as const;

function freshDraftId(): string {
  return `${Date.now()}`;
}

export function RetailerTabs(): ReactElement {
  return (
    <OrgShell>
      <Tabs.Navigator screenOptions={tabScreenOptions}>
        <Tabs.Screen
          name="Home"
          component={HomeRoute}
          options={{
            tabBarActiveTintColor: tabTone('dashboard').solid,
            tabBarLabel: 'Dashboard',
            tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="dashboard" />,
          }}
        />
        <Tabs.Screen
          name="Bills"
          component={BillsStack}
          options={{
            tabBarActiveTintColor: tabTone('billing').solid,
            tabBarLabel: 'Billing',
            tabBarIcon: ({ focused }) => <SyncStatusIcon focused={focused} />,
          }}
        />
        <Tabs.Screen
          name="Customers"
          component={CustomersStack}
          options={{
            tabBarActiveTintColor: tabTone('customers').solid,
            tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="customers" />,
          }}
        />
        <Tabs.Screen
          name="Inventory"
          component={InventoryStack}
          options={{
            tabBarActiveTintColor: tabTone('inventory').solid,
            tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="inventory" />,
          }}
        />
        <Tabs.Screen
          name="More"
          component={MoreStack}
          listeners={({ navigation }) => ({
            tabPress: (event) => {
              const route = navigation.getState().routes.find((item) => item.name === 'More');
              const index = route?.state && 'index' in route.state ? (route.state.index ?? 0) : 0;
              if (index > 0) {
                event.preventDefault();
                navigation.navigate('More', { screen: 'Menu' });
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
  );
}

function HomeRoute(): ReactElement {
  const navigation = useNavigation<BottomTabNavigationProp<RetailerTabParamList, 'Home'>>();
  const user = useSignedInUser();
  return (
    <DashboardScreen
      userName={user.name}
      onOpen={(target) => openDashboardTarget(navigation, target)}
    />
  );
}

function openDashboardTarget(
  navigation: BottomTabNavigationProp<RetailerTabParamList, 'Home'>,
  target: DashboardTarget,
): void {
  if (target === 'new-invoice') {
    navigation.navigate('Bills', { screen: 'POS', params: { draftId: freshDraftId() } });
    return;
  }
  if (target === 'customers') {
    navigation.navigate('Customers', { screen: 'List' });
    return;
  }
  if (target === 'inventory') {
    navigation.navigate('Inventory');
    return;
  }
  if (target === 'alerts') {
    navigation.navigate('More', { screen: 'Alerts' });
    return;
  }
  if (target === 'jobs') {
    navigation.navigate('More', { screen: 'LabJobs' });
    return;
  }
  if (target === 'laboratories') {
    navigation.navigate('More', { screen: 'Laboratories' });
    return;
  }
  if (target === 'wholesalers') {
    navigation.navigate('More', { screen: 'Wholesalers' });
    return;
  }
  if (target === 'orders') {
    navigation.navigate('More', { screen: 'Orders' });
    return;
  }
  if (target === 'sales') {
    navigation.navigate('More', { screen: 'Sales' });
    return;
  }
  navigation.navigate('Bills', { screen: 'Receipt', params: { invoiceId: target.invoiceId } });
}

function BillsStack(): ReactElement {
  const refreshPendingCount = useConnectivityStore((state) => state.refreshPendingCount);
  useFocusEffect(
    useCallback(() => {
      void refreshPendingCount();
    }, [refreshPendingCount]),
  );
  return (
    <Bills.Navigator screenOptions={stackOptions}>
      <Bills.Screen name="POS" component={PosRoute} />
      <Bills.Screen name="Receipt" component={ReceiptRoute} options={{ gestureEnabled: false }} />
    </Bills.Navigator>
  );
}

function PosRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<BillsStackParamList, 'POS'>>();
  const route = useRoute<RouteProp<BillsStackParamList, 'POS'>>();
  const tabs = navigation.getParent<BottomTabNavigationProp<RetailerTabParamList>>();
  const leaveBill = useCallback((): void => {
    tabs?.navigate('Home');
    navigation.setParams({ draftId: freshDraftId() });
  }, [navigation, tabs]);
  return (
    <POSScreen
      key={`${route.params?.draftId ?? 'bill'}-${route.params?.customerId ?? ''}`}
      presetCustomerId={route.params?.customerId}
      onBack={leaveBill}
      onReceipt={(receipt) =>
        navigation.reset({
          index: 1,
          routes: [
            { name: 'POS', params: { draftId: freshDraftId() } },
            { name: 'Receipt', params: receipt },
          ],
        })
      }
    />
  );
}

function ReceiptRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<BillsStackParamList, 'Receipt'>>();
  const tabs = navigation.getParent<BottomTabNavigationProp<RetailerTabParamList>>();
  const route = useRoute<RouteProp<BillsStackParamList, 'Receipt'>>();
  const leavingReceipt = useRef(false);
  const goHome = useCallback((): void => {
    leavingReceipt.current = true;
    tabs?.navigate('Home');
    navigation.reset({ index: 0, routes: [{ name: 'POS', params: { draftId: freshDraftId() } }] });
  }, [navigation, tabs]);
  const startNewInvoice = useCallback((): void => {
    leavingReceipt.current = true;
    navigation.reset({ index: 0, routes: [{ name: 'POS', params: { draftId: freshDraftId() } }] });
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
      invoiceId={route.params?.invoiceId}
      localId={route.params?.localId}
      localRef={route.params?.localRef}
      onBack={goHome}
      onNewInvoice={startNewInvoice}
    />
  );
}

function CustomersStack(): ReactElement {
  return (
    <Customers.Navigator screenOptions={stackOptions}>
      <Customers.Screen name="List" component={CustomerListRoute} />
      <Customers.Screen name="Profile" component={CustomerProfileRoute} />
    </Customers.Navigator>
  );
}

function CustomerListRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<CustomersStackParamList>>();
  const tabs = navigation.getParent<BottomTabNavigationProp<RetailerTabParamList>>();
  return (
    <CustomerListScreen
      onBack={() => tabs?.navigate('Home')}
      onNewInvoice={(customerId) =>
        tabs?.navigate('Bills', {
          screen: 'POS',
          params: { draftId: freshDraftId(), customerId },
        })
      }
      onOpen={(customerId) => navigation.navigate('Profile', { customerId })}
    />
  );
}

function CustomerProfileRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<CustomersStackParamList, 'Profile'>>();
  const tabs = navigation.getParent<BottomTabNavigationProp<RetailerTabParamList>>();
  const route = useRoute<RouteProp<CustomersStackParamList, 'Profile'>>();
  const user = useSignedInUser();
  return (
    <CustomerProfileScreen
      customerId={route.params.customerId}
      isOwner={user.role === 'OWNER'}
      onBack={() => navigation.goBack()}
      onNewInvoice={() =>
        tabs?.navigate('Bills', {
          screen: 'POS',
          params: { draftId: freshDraftId(), customerId: route.params.customerId },
        })
      }
      onOpenInvoice={(invoiceId) =>
        tabs?.navigate('More', { screen: 'Sale', params: { invoiceId, intent: 'view' } })
      }
    />
  );
}

function MoreStack(): ReactElement {
  return (
    <More.Navigator screenOptions={stackOptions}>
      <More.Screen name="Menu" component={MoreMenuRoute} />
      <More.Screen name="Alerts" component={AlertsRoute} />
      <More.Screen name="Settings" component={SettingsScreen} />
      <More.Screen name="Wholesalers" component={WholesalersRoute} />
      <More.Screen name="Catalog" component={CatalogRoute} />
      <More.Screen name="Orders" component={OrdersRoute} />
      <More.Screen name="Order" component={OrderRoute} />
      <More.Screen name="Laboratories" component={LaboratoriesRoute} />
      <More.Screen name="LabJobs" component={LabJobsRoute} />
      <More.Screen name="LabJob" component={LabJobRoute} />
      <More.Screen name="Sales" component={SalesRoute} />
      <More.Screen name="LabOrders" component={LabOrdersRoute} />
      <More.Screen name="LabServices" component={LabServicesRoute} />
      <More.Screen name="SalesReports" component={SalesReportsRoute} />
      <More.Screen name="CustomerReport" component={CustomerReportRoute} />
      <More.Screen name="Aging" component={AgingRoute} />
      <More.Screen name="Sale" component={SaleRoute} />
      <More.Screen name="SaleReceipt" component={SaleReceiptRoute} />
      <More.Screen name="Ledger" component={LedgerRoute} />
      <More.Screen name="Stock" component={StockRoute} />
      <More.Screen name="Batch" component={StockBatchRoute} />
      <More.Screen name="BillPad" component={BillPadRoute} />
      <More.Screen name="Deliveries" component={DeliveriesRoute} />
      <More.Screen name="LabBills" component={LabBillsRoute} />
      <More.Screen name="Team" component={TeamRoute} />
      <More.Screen name="ShopProfile" component={ShopProfileRoute} />
    </More.Navigator>
  );
}

function AlertsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  const tabs = navigation.getParent<BottomTabNavigationProp<RetailerTabParamList>>();
  return (
    <AlertsScreen
      onAction={(alert) => {
        if (alert.type === 'LOW_STOCK') {
          tabs?.navigate('Inventory');
          return;
        }
        if (alert.type.startsWith('ORDER_') && alert.relatedEntityId) {
          navigation.navigate('Order', { orderId: alert.relatedEntityId });
          return;
        }
        if (alert.type.startsWith('LAB_') && alert.relatedEntityId) {
          navigation.navigate('LabJob', { jobId: alert.relatedEntityId });
          return;
        }
        if (
          (alert.type === 'PAYMENT_DUE' || alert.type === 'PAYMENT_OVERDUE') &&
          alert.relatedEntityType === 'Customer' &&
          alert.relatedEntityId
        ) {
          tabs?.navigate('Customers', {
            screen: 'Profile',
            params: { customerId: alert.relatedEntityId },
          });
        }
      }}
    />
  );
}

function MoreMenuRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  const user = useSignedInUser();
  const [allowed, setAllowed] = useState<Set<string> | null>(null);
  useEffect(() => {
    void loadAllowedFeatures()
      .then((features) => setAllowed(new Set(features)))
      .catch(() => setAllowed(null));
  }, []);
  const show = (feature: string): boolean => allowed === null || allowed.has(feature);
  const items = [
    show('reports')
      ? {
          section: 'Operations',
          icon: 'sales' as const,
          label: 'Sales',
          onPress: () => navigation.navigate('Sales'),
        }
      : null,
    show('reports')
      ? {
          section: 'Operations',
          icon: 'reports' as const,
          label: 'Reports',
          onPress: () => navigation.navigate('SalesReports'),
        }
      : null,
    show('reports')
      ? {
          section: 'Reports',
          icon: 'customers' as const,
          label: 'Customer report',
          onPress: () => navigation.navigate('CustomerReport'),
        }
      : null,
    user.role === 'OWNER'
      ? {
          section: 'Reports',
          icon: 'ledger' as const,
          label: 'Aging report',
          onPress: () => navigation.navigate('Aging'),
        }
      : null,
    show('billing')
      ? {
          section: 'Operations',
          icon: 'laboratories' as const,
          label: 'Orders in Lab',
          onPress: () => navigation.navigate('LabOrders'),
        }
      : null,
    show('billing')
      ? {
          section: 'Operations',
          icon: 'services' as const,
          label: 'Lab services',
          onPress: () => navigation.navigate('LabServices'),
        }
      : null,
    user.role === 'OWNER'
      ? {
          section: 'Operations',
          icon: 'ledger' as const,
          label: 'Ledger',
          onPress: () => navigation.navigate('Ledger'),
        }
      : null,
    show('inventory')
      ? {
          section: 'Operations',
          icon: 'inventory' as const,
          label: 'Shop stock',
          onPress: () => navigation.navigate('Stock'),
        }
      : null,
    show('billPad')
      ? {
          section: 'Operations',
          icon: 'billPad' as const,
          label: 'Bill pad',
          onPress: () => navigation.navigate('BillPad'),
        }
      : null,
    show('alerts')
      ? {
          section: 'Connected',
          icon: 'alerts' as const,
          label: 'Alerts',
          onPress: () => navigation.navigate('Alerts'),
        }
      : null,
    show('wholesalers')
      ? {
          section: 'Connected',
          icon: 'wholesalers' as const,
          label: 'Wholesalers',
          onPress: () => navigation.navigate('Wholesalers'),
        }
      : null,
    show('orders')
      ? {
          section: 'Connected',
          icon: 'orders' as const,
          label: 'Orders',
          onPress: () => navigation.navigate('Orders'),
        }
      : null,
    show('laboratories')
      ? {
          section: 'Connected',
          icon: 'laboratories' as const,
          label: 'Laboratories',
          onPress: () => navigation.navigate('Laboratories'),
        }
      : null,
    show('labJobs')
      ? {
          section: 'Connected',
          icon: 'labJobs' as const,
          label: 'Lab jobs',
          onPress: () => navigation.navigate('LabJobs'),
        }
      : null,
    show('labJobs')
      ? {
          section: 'Connected',
          icon: 'billing' as const,
          label: 'Lab bills',
          onPress: () => navigation.navigate('LabBills'),
        }
      : null,
    show('labJobs')
      ? {
          section: 'Connected',
          icon: 'deliveries' as const,
          label: 'Deliveries',
          onPress: () => navigation.navigate('Deliveries'),
        }
      : null,
    {
      section: 'Account',
      icon: 'profile' as const,
      label: 'Profile',
      onPress: () => navigation.navigate('ShopProfile'),
    },
    user.role === 'OWNER'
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

function InventoryStack(): ReactElement {
  return (
    <Inventory.Navigator screenOptions={stackOptions}>
      <Inventory.Screen name="List" component={InventoryListRoute} />
      <Inventory.Screen name="Batch" component={InventoryBatchRoute} />
    </Inventory.Navigator>
  );
}

function InventoryListRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<InventoryStackParamList>>();
  const user = useSignedInUser();
  return (
    <InventoryScreen
      canEdit={user.role === 'OWNER'}
      onOpen={(batchId) => navigation.navigate('Batch', { batchId })}
    />
  );
}

function InventoryBatchRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<InventoryStackParamList, 'Batch'>>();
  const route = useRoute<RouteProp<InventoryStackParamList, 'Batch'>>();
  const user = useSignedInUser();
  return (
    <InventoryBatchScreen
      batchId={route.params.batchId}
      isOwner={user.role === 'OWNER'}
      onBack={() => navigation.goBack()}
    />
  );
}

function CustomerReportRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return <CustomerReportScreen onBack={() => navigation.goBack()} />;
}

function AgingRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return <AgingReportScreen onBack={() => navigation.goBack()} />;
}

function SalesReportsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return <SalesReportScreen onBack={() => navigation.goBack()} />;
}

function LabServicesRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  const user = useSignedInUser();
  return (
    <ShopLabServicesScreen canEdit={user.role === 'OWNER'} onBack={() => navigation.goBack()} />
  );
}

function LabOrdersRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return <ShopLabOrdersScreen onBack={() => navigation.goBack()} />;
}

function SalesRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  const user = useSignedInUser();
  return (
    <SalesScreen
      canEdit={user.role === 'OWNER'}
      onBack={() => navigation.goBack()}
      onOpenInvoice={(invoiceId, intent) => navigation.navigate('Sale', { invoiceId, intent })}
      onOpenReceipt={(invoiceId) => navigation.navigate('SaleReceipt', { invoiceId })}
    />
  );
}

function SaleRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList, 'Sale'>>();
  const route = useRoute<RouteProp<RetailerMoreParamList, 'Sale'>>();
  const user = useSignedInUser();
  return (
    <SaleRecordScreen
      canEdit={user.role === 'OWNER'}
      intent={route.params.intent}
      invoiceId={route.params.invoiceId}
      onBack={() => navigation.goBack()}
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
    useNavigation<NativeStackNavigationProp<RetailerMoreParamList, 'SaleReceipt'>>();
  const route = useRoute<RouteProp<RetailerMoreParamList, 'SaleReceipt'>>();
  return (
    <ReceiptScreen
      invoiceId={route.params.invoiceId}
      onBack={() => navigation.goBack()}
      onNewInvoice={() => navigation.goBack()}
    />
  );
}

function LedgerRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return <LedgerScreen onBack={() => navigation.goBack()} />;
}

function StockRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return (
    <StockScreen
      onBack={() => navigation.goBack()}
      onOpen={(batchId) => navigation.navigate('Batch', { batchId })}
    />
  );
}

function StockBatchRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList, 'Batch'>>();
  const route = useRoute<RouteProp<RetailerMoreParamList, 'Batch'>>();
  const user = useSignedInUser();
  return (
    <InventoryBatchScreen
      batchId={route.params.batchId}
      isOwner={user.role === 'OWNER'}
      onBack={() => navigation.goBack()}
    />
  );
}

function BillPadRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return <BillPadScreen onBack={() => navigation.goBack()} />;
}

function DeliveriesRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return <DeliveriesScreen onBack={() => navigation.goBack()} />;
}

function LabBillsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  const user = useSignedInUser();
  return (
    <BillsScreen
      canExport={user.role === 'OWNER'}
      kind="retailer"
      onBack={() => navigation.goBack()}
    />
  );
}

function ShopProfileRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return <ShopProfileScreen onBack={() => navigation.goBack()} />;
}

function TeamRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return <TeamScreen kind="retailer" onBack={() => navigation.goBack()} />;
}

function WholesalersRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return (
    <WholesalerListScreen
      onBack={() => navigation.goBack()}
      onOpen={(wholesalerId) => navigation.navigate('Catalog', { wholesalerId })}
    />
  );
}

function CatalogRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList, 'Catalog'>>();
  const route = useRoute<RouteProp<RetailerMoreParamList, 'Catalog'>>();
  return (
    <WholesalerCatalogScreen
      wholesalerId={route.params.wholesalerId}
      onBack={() => navigation.goBack()}
      onOrdered={(orderId) => navigation.navigate('Order', { orderId })}
    />
  );
}

function OrdersRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return (
    <RetailerOrdersScreen
      onBack={() => navigation.goBack()}
      onOpen={(orderId) => navigation.navigate('Order', { orderId })}
    />
  );
}

function OrderRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList, 'Order'>>();
  const route = useRoute<RouteProp<RetailerMoreParamList, 'Order'>>();
  return <RetailerOrderScreen orderId={route.params.orderId} onBack={() => navigation.goBack()} />;
}

function LaboratoriesRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return <LabConnectionsScreen onBack={() => navigation.goBack()} />;
}

function LabJobsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList>>();
  return (
    <LabJobsScreen
      onBack={() => navigation.goBack()}
      onLabs={() => navigation.navigate('Laboratories')}
      onOpen={(jobId) => navigation.navigate('LabJob', { jobId })}
    />
  );
}

function LabJobRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<RetailerMoreParamList, 'LabJob'>>();
  const route = useRoute<RouteProp<RetailerMoreParamList, 'LabJob'>>();
  return <LabJobScreen jobId={route.params.jobId} onBack={() => navigation.goBack()} />;
}
