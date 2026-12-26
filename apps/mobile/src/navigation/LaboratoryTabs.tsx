import { useEffect, useState, type ReactElement } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNativeStackNavigator,
  type NativeStackNavigationProp,
} from '@react-navigation/native-stack';
import {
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
import { loadAllowedFeatures } from '../services/feature-api';
import { ClientsScreen } from '../screens/laboratory/ClientsScreen';
import { InventoryScreen } from '../screens/laboratory/InventoryScreen';
import { LabItemScreen } from '../screens/laboratory/LabItemScreen';
import { JobsScreen } from '../screens/laboratory/JobsScreen';
import { ReportsScreen } from '../screens/laboratory/ReportsScreen';
import { AlertsScreen } from '../screens/shared/AlertsScreen';
import { SettingsScreen } from '../screens/shared/SettingsScreen';
import {
  BillsScreen,
  LabHomeScreen,
  ServicesScreen,
  TeamScreen,
} from '../screens/shop/ShopFeatureScreens';

export type LaboratoryMoreParamList = {
  Menu: undefined;
  Alerts: undefined;
  Settings: undefined;
  Workshop: undefined;
  Bills: undefined;
  Services: undefined;
  Team: undefined;
};

export type LabInventoryParamList = {
  List: undefined;
  Item: { itemId: string };
};

export type LaboratoryTabParamList = {
  Dashboard: undefined;
  Jobs: undefined;
  Inventory: NavigatorScreenParams<LabInventoryParamList>;
  Clients: undefined;
  Reports: undefined;
  More: NavigatorScreenParams<LaboratoryMoreParamList>;
};

const Tabs = createBottomTabNavigator<LaboratoryTabParamList>();
const Inventory = createNativeStackNavigator<LabInventoryParamList>();
const More = createNativeStackNavigator<LaboratoryMoreParamList>();
const stackOptions = { headerShown: false } as const;

export function LaboratoryTabs(): ReactElement {
  return (
    <OrgShell>
      <Tabs.Navigator backBehavior="history" screenOptions={tabScreenOptions}>
        <Tabs.Screen
          name="Dashboard"
          component={DashboardRoute}
          options={{
            tabBarLabel: 'Home',
            tabBarActiveTintColor: tabTone('dashboard').solid,
            tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="dashboard" />,
          }}
        />
        <Tabs.Screen
          name="Jobs"
          component={JobsScreen}
          options={{
            tabBarActiveTintColor: tabTone('jobs').solid,
            tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="jobs" />,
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
          name="Clients"
          component={ClientsScreen}
          options={{
            tabBarActiveTintColor: tabTone('customers').solid,
            tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="customers" />,
          }}
        />
        <Tabs.Screen
          name="Reports"
          component={ReportsScreen}
          options={{
            tabBarActiveTintColor: tabTone('reports').solid,
            tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="reports" />,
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
  );
}

function InventoryStack(): ReactElement {
  return (
    <Inventory.Navigator screenOptions={stackOptions}>
      <Inventory.Screen name="List" component={InventoryListRoute} />
      <Inventory.Screen name="Item" component={LabItemRoute} />
    </Inventory.Navigator>
  );
}

function InventoryListRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<LabInventoryParamList>>();
  return <InventoryScreen onOpen={(itemId) => navigation.navigate('Item', { itemId })} />;
}

function LabItemRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<LabInventoryParamList, 'Item'>>();
  const route = useRoute<RouteProp<LabInventoryParamList, 'Item'>>();
  return <LabItemScreen itemId={route.params.itemId} onBack={() => navigation.goBack()} />;
}

function MoreStack(): ReactElement {
  return (
    <More.Navigator screenOptions={stackOptions}>
      <More.Screen name="Menu" component={MoreMenuRoute} />
      <More.Screen name="Alerts" component={AlertsRoute} />
      <More.Screen name="Settings" component={SettingsRoute} />
      <More.Screen name="Workshop" component={WorkshopRoute} />
      <More.Screen name="Bills" component={BillsRoute} />
      <More.Screen name="Services" component={ServicesRoute} />
      <More.Screen name="Team" component={TeamRoute} />
    </More.Navigator>
  );
}

function AlertsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<LaboratoryMoreParamList>>();
  const tabs = navigation.getParent<BottomTabNavigationProp<LaboratoryTabParamList>>();
  return (
    <AlertsScreen
      onBack={() => goBackFromMoreScreen(navigation)}
      onAction={(alert) => {
        if (alert.type === 'LOW_STOCK') {
          tabs?.navigate('Inventory');
          return;
        }
        if (alert.type.startsWith('LAB_')) {
          tabs?.navigate('Jobs');
        }
      }}
    />
  );
}

function MoreMenuRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<LaboratoryMoreParamList>>();
  const user = useSignedInUser();
  const [allowed, setAllowed] = useState<Set<string> | null>(null);
  useEffect(() => {
    void loadAllowedFeatures()
      .then((features) => setAllowed(new Set(features)))
      .catch(() => setAllowed(null));
  }, []);
  const show = (feature: string): boolean => allowed === null || allowed.has(feature);
  const items = [
    show('jobs')
      ? {
          section: 'Workshop',
          icon: 'jobs' as const,
          label: 'Dashboard',
          onPress: () => navigation.navigate('Workshop'),
        }
      : null,
    show('jobs')
      ? {
          section: 'Workshop',
          icon: 'billing' as const,
          label: 'Bills',
          onPress: () => navigation.navigate('Bills'),
        }
      : null,
    show('jobs')
      ? {
          section: 'Workshop',
          icon: 'services' as const,
          label: 'Services',
          onPress: () => navigation.navigate('Services'),
        }
      : null,
    show('notifications')
      ? {
          section: 'Connected',
          icon: 'alerts' as const,
          label: 'Alerts',
          onPress: () => navigation.navigate('Alerts'),
        }
      : null,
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

function DashboardRoute(): ReactElement {
  const navigation = useNavigation<BottomTabNavigationProp<LaboratoryTabParamList>>();
  return (
    <LabHomeScreen
      onOpenAlerts={() =>
        navigation.navigate('More', {
          state: { index: 0, routes: [{ name: 'Alerts' }] },
        })
      }
      onOpenJobs={() => navigation.navigate('Jobs')}
    />
  );
}

function WorkshopRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<LaboratoryMoreParamList>>();
  const tabs = navigation.getParent<BottomTabNavigationProp<LaboratoryTabParamList>>();
  return (
    <LabHomeScreen
      onBack={() => goBackFromMoreScreen(navigation)}
      onOpenAlerts={() => navigation.navigate('Alerts')}
      onOpenJobs={() => tabs?.navigate('Jobs')}
    />
  );
}

function BillsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<LaboratoryMoreParamList>>();
  const user = useSignedInUser();
  return (
    <BillsScreen
      canExport={user.role === 'ADMIN'}
      kind="lab"
      onBack={() => goBackFromMoreScreen(navigation)}
    />
  );
}

function ServicesRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<LaboratoryMoreParamList>>();
  const user = useSignedInUser();
  return (
    <ServicesScreen
      canEdit={user.role === 'ADMIN'}
      onBack={() => goBackFromMoreScreen(navigation)}
    />
  );
}

function TeamRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<LaboratoryMoreParamList>>();
  return <TeamScreen kind="lab" onBack={() => goBackFromMoreScreen(navigation)} />;
}

function SettingsRoute(): ReactElement {
  const navigation = useNavigation<NativeStackNavigationProp<LaboratoryMoreParamList>>();
  return <SettingsScreen onBack={() => goBackFromMoreScreen(navigation)} />;
}
