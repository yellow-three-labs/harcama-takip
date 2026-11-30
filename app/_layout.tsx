import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import migrations from '@/drizzle/migrations';
import AppButton from '@/src/components/AppButton';
import { ThemeProvider } from '@/src/theme';
import { getDatabase, type AppDatabase } from '@/src/db/client';
import { seedCategories, seedDefaultAccount } from '@/src/db/seed';
import { DatabaseContext } from '@/src/features/bootstrap/DatabaseContext';
import { useBiometricGate } from '@/src/features/bootstrap/useBiometricGate';

function Mesaj({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.center}>
      <Text style={styles.message}>{children}</Text>
    </View>
  );
}

function HazirUygulama({ db }: { db: AppDatabase }) {
  const { success, error: migrationError } = useMigrations(db, migrations);
  const [seedError, setSeedError] = useState<Error | null>(null);
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    if (!success) return;
    void seedCategories(db)
      .then(() => seedDefaultAccount(db))
      .then(() => setSeeded(true))
      .catch((cause: unknown) => setSeedError(cause instanceof Error ? cause : new Error(String(cause))));
  }, [db, success]);

  if (migrationError) return <Mesaj>Migration hatası: {migrationError.message}</Mesaj>;
  if (seedError) return <Mesaj>Varsayılan veriler yüklenemedi: {seedError.message}</Mesaj>;
  if (!success || !seeded) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text style={styles.message}>Veritabanı hazırlanıyor…</Text>
      </View>
    );
  }

  return (
    <DatabaseContext.Provider value={db}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="transaction/new" options={{ title: 'İşlem ekle', presentation: 'modal' }} />
        <Stack.Screen
          name="transaction/[id]"
          options={{ title: 'İşlemi düzenle', presentation: 'modal' }}
        />
        <Stack.Screen
          name="account/[id]"
          options={{ title: 'Hesabı düzenle', presentation: 'modal' }}
        />
        <Stack.Screen name="debts/index" options={{ title: 'Borçlar' }} />
        <Stack.Screen name="debts/[id]" options={{ title: 'Kişi detayı' }} />
        <Stack.Screen
          name="debts/move"
          options={{ title: 'Borç hareketi', presentation: 'modal' }}
        />
        <Stack.Screen
          name="debts/edit"
          options={{ title: 'Kişiyi düzenle', presentation: 'modal' }}
        />
        <Stack.Screen name="settings" options={{ title: 'Ayarlar' }} />
        <Stack.Screen name="trash" options={{ title: 'Silinenler' }} />
        <Stack.Screen name="categories" options={{ title: 'Kategoriler' }} />
      </Stack>
    </DatabaseContext.Provider>
  );
}

function InnerRootLayout() {
  const gate = useBiometricGate();
  const [db, setDb] = useState<AppDatabase | null>(null);
  const [dbError, setDbError] = useState<Error | null>(null);

  useEffect(() => {
    if (gate.status !== 'unlocked') return;
    void getDatabase()
      .then(setDb)
      .catch((cause: unknown) => setDbError(cause instanceof Error ? cause : new Error(String(cause))));
  }, [gate.status]);

  if (gate.status === 'checking' || (gate.status === 'unlocked' && !db && !dbError)) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text style={styles.message}>Harcama Takip açılıyor…</Text>
      </View>
    );
  }

  if (gate.status === 'locked') {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Uygulama kilitli</Text>
        {gate.error ? <Text style={styles.message}>{gate.error}</Text> : null}
        <AppButton title="Kilidi aç" primary onPress={() => void gate.retry()} />
      </View>
    );
  }

  if (dbError) return <Mesaj>Veritabanı açılamadı: {dbError.message}</Mesaj>;
  return <HazirUygulama db={db!} />;
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <InnerRootLayout />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: '#ffffff',
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
  },
  message: {
    fontSize: 15,
    textAlign: 'center',
    color: '#4b5563',
  },
});