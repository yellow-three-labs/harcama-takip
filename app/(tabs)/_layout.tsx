import { Tabs } from 'expo-router';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: '#2563eb',
      }}>
      <Tabs.Screen name="index" options={{ title: 'Özet' }} />
      <Tabs.Screen name="transactions" options={{ title: 'İşlemler' }} />
      <Tabs.Screen name="accounts" options={{ title: 'Hesaplar' }} />
      <Tabs.Screen name="reports" options={{ title: 'Raporlar' }} />
    </Tabs>
  );
}
