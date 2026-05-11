import { Slot } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WorldProvider } from '../src/context/WorldContext';
import { I18nProvider } from '../src/i18n/I18nProvider';
import { CosmeticsProvider } from '../src/contexts/CosmeticsContext';
import { AuthProvider } from '../src/services/AuthContext';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';

function Shell() {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <Slot />
    </SafeAreaView>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <CosmeticsProvider>
        <ThemeProvider>
          <I18nProvider>
            <WorldProvider>
              <Shell />
            </WorldProvider>
          </I18nProvider>
        </ThemeProvider>
      </CosmeticsProvider>
    </AuthProvider>
  );
}
