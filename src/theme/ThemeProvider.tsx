import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { setBackgroundColorAsync } from 'expo-system-ui';

import { lightTokens, darkTokens, type Theme, type ThemePreference, themePreferenceKey, resolveScheme } from './tokens';

type ThemeContextValue = {
  theme: Theme;
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Tema sağlayıcı.
 * - Tercih `expo-secure-store` içinde `harcama-takip.gorunum` anahtarıyla saklanır.
 * - Sistem teması `useColorScheme()` ile izlenir.
 * - İlk render'da beyaz parlama olmaması için sistem temasından başlar.
 * - Root arkaplan rengi expo-system-ui ile güncellenir.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [loaded, setLoaded] = useState(false);

  // Tercih yükle
  useEffect(() => {
    let mounted = true;
    SecureStore.getItemAsync(themePreferenceKey)
      .then((value) => {
        if (mounted) {
          if (value === 'light' || value === 'dark' || value === 'system') {
            setPreferenceState(value);
          }
          setLoaded(true);
        }
      })
      .catch(() => {
        if (mounted) setLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Tercih değiştiğinde kaydet ve arkaplanı güncelle
  const setPreference = async (newPreference: ThemePreference) => {
    setPreferenceState(newPreference);
    try {
      await SecureStore.setItemAsync(themePreferenceKey, newPreference);
    } catch {
      // Yazma hatası sessizce yutulur, seçim yine de uygulanır
    }
    await applyBackgroundColor(newPreference, systemScheme);
  };

  // Çözülen şema
  const resolvedScheme = resolveScheme(preference, systemScheme);

  // Arkaplan rengini uygula (tema değiştiğinde)
  useEffect(() => {
    if (!loaded) return;
    void applyBackgroundColor(preference, systemScheme);
  }, [preference, systemScheme, loaded]);

  // Tema nesnesi
  const theme = useMemo<Theme>(() => {
    const tokens = resolvedScheme === 'dark' ? darkTokens : lightTokens;
    return {
      colors: tokens.colors as Theme['colors'],
      spacing: tokens.spacing as Theme['spacing'],
      radius: tokens.radius as Theme['radius'],
      font: tokens.font as Theme['font'],
      scheme: resolvedScheme,
    };
  }, [resolvedScheme]);

  if (!loaded) {
    // İlk yüklemede sistem temasıyla başla (beyaz parlama önleme)
    const initialTokens = systemScheme === 'dark' ? darkTokens : lightTokens;
    const initialTheme: Theme = {
      colors: initialTokens.colors as Theme['colors'],
      spacing: initialTokens.spacing as Theme['spacing'],
      radius: initialTokens.radius as Theme['radius'],
      font: initialTokens.font as Theme['font'],
      scheme: systemScheme ?? 'light',
    };
    return (
      <ThemeContext.Provider
        value={{
          theme: initialTheme,
          preference: 'system',
          setPreference: async () => {}, // henüz yüklenmedi
        }}
      >
        {children}
      </ThemeContext.Provider>
    );
  }

  return (
    <ThemeContext.Provider value={{ theme, preference, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

async function applyBackgroundColor(preference: ThemePreference, systemScheme: 'light' | 'dark' | null) {
  const scheme = resolveScheme(preference, systemScheme);
  const backgroundColor = scheme === 'dark' ? darkTokens.colors.background : lightTokens.colors.background;
  try {
    await setBackgroundColorAsync(backgroundColor as string);
  } catch {
    // Sunucu tarafı (SSR/Node) sırasında sistem UI yoksa sessizce atla.
  }
}

/**
 * Tema hook'u.
 * ThemeProvider içinde kullanılmalı.
 */
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme ThemeProvider içinde kullanılmalıdır');
  }
  return context;
}

/**
 * `makeStyles` yardımcı: tema değişince stiller yeniden hesaplanır.
 * Kullanım:
 *   const useStyles = makeStyles((t) => StyleSheet.create({...}))
 */
export function makeStyles<T extends Record<string, any>>(
  createStyles: (theme: Theme) => T
) {
  return () => {
    const { theme } = useTheme();
    return useMemo(() => createStyles(theme), [theme]);
  };
}
