import { resolveScheme, type ThemePreference } from '../tokens';

describe('resolveScheme', () => {
  const testCases: Array<{
    preference: ThemePreference;
    systemScheme: 'light' | 'dark' | null;
    expected: 'light' | 'dark';
    description: string;
  }> = [
    { preference: 'system', systemScheme: 'dark', expected: 'dark', description: 'system + dark → dark' },
    { preference: 'system', systemScheme: 'light', expected: 'light', description: 'system + light → light' },
    { preference: 'system', systemScheme: null, expected: 'light', description: 'system + null → light (fallback)' },
    { preference: 'light', systemScheme: 'dark', expected: 'light', description: 'light preference overrides dark system' },
    { preference: 'light', systemScheme: 'light', expected: 'light', description: 'light preference with light system' },
    { preference: 'light', systemScheme: null, expected: 'light', description: 'light preference with null system' },
    { preference: 'dark', systemScheme: 'light', expected: 'dark', description: 'dark preference overrides light system' },
    { preference: 'dark', systemScheme: 'dark', expected: 'dark', description: 'dark preference with dark system' },
    { preference: 'dark', systemScheme: null, expected: 'dark', description: 'dark preference with null system' },
  ];

  testCases.forEach(({ preference, systemScheme, expected, description }) => {
    it(description, () => {
      expect(resolveScheme(preference, systemScheme)).toBe(expected);
    });
  });
});