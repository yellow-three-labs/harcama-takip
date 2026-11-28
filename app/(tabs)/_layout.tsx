import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

const TAB_ICONS = {
  index: 'home-outline',
  transactions: 'list-outline',
  accounts: 'wallet-outline',
  reports: 'pie-chart-outline',
  borclar: 'people-outline',
} as const;

function tabBarIcon(name: keyof typeof TAB_ICONS) {
  return ({ color, size }: { color: ColorValue | null; size: number }) => (
    <Ionicons
      name={TAB_ICONS[name]}
      size={size}
      color={typeof color === 'number' || color === null ? '#6b7280' : color}
    />
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: '#2563eb',
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Özet', tabBarIcon: tabBarIcon('index') }}
      />
      <Tabs.Screen
        name="transactions"
        options={{ title: 'İşlemler', tabBarIcon: tabBarIcon('transactions') }}
      />
      <Tabs.Screen
        name="accounts"
        options={{ title: 'Hesaplar', tabBarIcon: tabBarIcon('accounts') }}
      />
      <Tabs.Screen
        name="reports"
        options={{ title: 'Raporlar', tabBarIcon: tabBarIcon('reports') }}
      />
      <Tabs.Screen
        name="borclar"
        options={{ title: 'Borçlar', tabBarIcon: tabBarIcon('borclar') }}
      />
    </Tabs>
  );
}
