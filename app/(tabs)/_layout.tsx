import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { useTheme } from '@/src/theme';

const TAB_ICONS = {
  index: 'home-outline',
  transactions: 'list-outline',
  accounts: 'wallet-outline',
  reports: 'pie-chart-outline',
  borclar: 'people-outline',
} as const;

export default function TabLayout() {
  const { theme } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.tabInactive,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
        },
        headerStyle: {
          backgroundColor: theme.colors.surface,
        },
        headerTintColor: theme.colors.text,
        headerShadowVisible: false,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Özet',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name={TAB_ICONS.index}
              size={size}
              color={typeof color === 'number' || color === null ? theme.colors.tabInactive : color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'İşlemler',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name={TAB_ICONS.transactions}
              size={size}
              color={typeof color === 'number' || color === null ? theme.colors.tabInactive : color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="accounts"
        options={{
          title: 'Hesaplar',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name={TAB_ICONS.accounts}
              size={size}
              color={typeof color === 'number' || color === null ? theme.colors.tabInactive : color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: 'Raporlar',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name={TAB_ICONS.reports}
              size={size}
              color={typeof color === 'number' || color === null ? theme.colors.tabInactive : color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="borclar"
        options={{
          title: 'Borçlar',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name={TAB_ICONS.borclar}
              size={size}
              color={typeof color === 'number' || color === null ? theme.colors.tabInactive : color}
            />
          ),
        }}
      />
    </Tabs>
  );
}