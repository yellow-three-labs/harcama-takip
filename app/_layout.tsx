import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';

import migrations from '@/drizzle/migrations';
import AppButton from '@/src/components/AppButton';
import { ThemeProvider, useTheme } from '@/src/theme';
import { getDatabase, type AppDatabase } from '@/src/db/client';
import { seedCategories, seedDefaultAccount } from '@/src/db/seed';
import { processDueRules } from '@/src/db/repositories/recurring';
import { toUserMessage } from '@/src/lib/errors';
import { DatabaseContext } from '@/src/features/bootstrap/DatabaseContext';
import { useBiometricGate } from '@/src/features/bootstrap/useBiometricGate';

function Mesaj({ children, style }: { children: React.ReactNode; style?: any }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: theme.colors.background }, style]}>
      <Text style={[styles.message, { color: theme.colors.text }]}>{children}</Text>
    </View>
  );
}

function LoadingScreen({ message }: { message: string }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
      <ActivityIndicator color={theme.colors.primary} />
      <Text style={[styles.message, { color: theme.colors.textMuted }]}>{message}</Text>
    </View>
  );
}

function LockedScreen({ onRetry, error }: { onRetry: () => void; error?: string | null }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
      <Text style={[styles.title, { color: theme.colors.text }]}>Uygulama kilitli</Text>
      {error ? <Text style={[styles.message, { color: theme.colors.danger }]}>{error}</Text> : null}
      <AppButton title="Kilidi aç" primary onPress={onRetry} />
    </View>
  );
}

function HazirUygulama({ db }: { db: AppDatabase }) {
  const { success, error: migrationError } = useMigrations(db, migrations);
  const [seedError, setSeedError] = useState<Error | null>(null);
  const [seeded, setSeeded] = useState(false);
  const { theme } = useTheme();

  useEffect(() => {
    if (!success) return;
    void seedCategories(db)
      .then(() => seedDefaultAccount(db))
      .then(async () => {
        try {
          await processDueRules(db, new Date());
        } catch (cause) {
          console.warn('Tekrarlayan kurallar işlenemedi:', toUserMessage(cause));
        }
      })
      .then(() => setSeeded(true))
      .catch((cause: unknown) => setSeedError(cause instanceof Error ? cause : new Error(String(cause))));
  }, [db, success]);

  useEffect(() => {
    if (!seeded) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void processDueRules(db, new Date()).catch((cause: unknown) => {
          console.warn('Tekrarlayan kurallar işlenemedi:', toUserMessage(cause));
        });
      }
    });
    return () => sub.remove();
  }, [db, seeded]);

  if (migrationError) return <Mesaj>Migration hatası: {migrationError.message}</Mesaj>;
  if (seedError) return <Mesaj>Varsayılan veriler yüklenemedi: {seedError.message}</Mesaj>;
  if (!success || !seeded) {
    return <LoadingScreen message="Veritabanı hazırlanıyor…" />;
  }

  return (
    <DatabaseContext.Provider value={db}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.surface },
          headerTintColor: theme.colors.text,
          headerTitleStyle: { color: theme.colors.text },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.colors.background },
        }}>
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
        <Stack.Screen name="more" options={{ title: 'Daha fazla' }} />
        <Stack.Screen name="settings" options={{ title: 'Ayarlar' }} />
        <Stack.Screen name="trash" options={{ title: 'Silinenler' }} />
        <Stack.Screen name="categories" options={{ title: 'Kategoriler' }} />
        <Stack.Screen name="recurring/index" options={{ title: 'Tekrarlayanlar ve şablonlar' }} />
        <Stack.Screen name="recurring/new" options={{ title: 'Yeni kural', presentation: 'modal' }} />
        <Stack.Screen name="recurring/[id]" options={{ title: 'Kuralı düzenle', presentation: 'modal' }} />
      </Stack>
    </DatabaseContext.Provider>
  );
}

function InnerRootLayout() {
  const gate = useBiometricGate();
  const [db, setDb] = useState<AppDatabase | null>(null);
  const [dbError, setDbError] = useState<Error | null>(null);
  const { theme } = useTheme();

  useEffect(() => {
    if (gate.status !== 'unlocked') return;
    void getDatabase()
      .then(setDb)
      .catch((cause: unknown) => setDbError(cause instanceof Error ? cause : new Error(String(cause))));
  }, [gate.status]);

  // StatusBar - tema içinde render et
  const statusBarStyle = theme.scheme === 'dark' ? 'light' : 'dark';

  if (gate.status === 'checking' || (gate.status === 'unlocked' && !db && !dbError)) {
    return (
      <>
        <StatusBar style={statusBarStyle} animated />
        <LoadingScreen message="Harcama Takip açılıyor…" />
      </>
    );
  }

  if (gate.status === 'locked') {
    return (
      <>
        <StatusBar style={statusBarStyle} animated />
        <LockedScreen onRetry={() => void gate.retry()} error={gate.error} />
      </>
    );
  }

  if (dbError) {
    return (
      <>
        <StatusBar style={statusBarStyle} animated />
        <Mesaj>Veritabanı açılamadı: {dbError.message}</Mesaj>
      </>
    );
  }

  return (
    <>
      <StatusBar style={statusBarStyle} animated />
      <HazirUygulama db={db!} />
    </>
  );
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
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
  },
  message: {
    fontSize: 15,
    textAlign: 'center',
  },
});