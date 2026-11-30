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

import type { ThemeColors } from '@/src/theme';

function TabIcon({ name, themeColors, color, size }: { name: keyof typeof TAB_ICONS; themeColors: ThemeColors; color: ColorValue; size: number }) {
  return (
    <Ionicons
      name={TAB_ICONS[name]}
      size={size}
      color={typeof color === 'number' || color === null ? themeColors.tabInactive : color}
    />
  );
}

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
          tabBarIcon: ({ color, size }) => <TabIcon name="index" themeColors={theme.colors} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'İşlemler',
          tabBarIcon: ({ color, size }) => <TabIcon name="transactions" themeColors={theme.colors} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="accounts"
        options={{
          title: 'Hesaplar',
          tabBarIcon: ({ color, size }) => <TabIcon name="accounts" themeColors={theme.colors} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: 'Raporlar',
          tabBarIcon: ({ color, size }) => <TabIcon name="reports" themeColors={theme.colors} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="borclar"
        options={{
          title: 'Borçlar',
          tabBarIcon: ({ color, size }) => <TabIcon name="borclar" themeColors={theme.colors} color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}