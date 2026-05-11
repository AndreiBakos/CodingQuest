import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUserProfile } from '../../src/hooks/useUserProfile';
import { useI18n } from '../../src/i18n/useI18n';
import { useAuth } from '../../src/services/AuthContext';
import { useTheme } from '../../src/theme/useTheme';

export default function TabsLayout() {
  const router = useRouter();
  const { user } = useAuth();
  const { isComplete, loading: profileLoading } = useUserProfile(user?.uid ?? null);
  const { colors, isReady: themeReady } = useTheme();
  const { t, isReady: i18nReady } = useI18n();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!user || profileLoading) return;
    if (!isComplete) {
      router.replace('/(auth)/profile-setup');
    }
  }, [isComplete, profileLoading, router, user]);

  if (!themeReady || !i18nReady || profileLoading) {
    return null;
  }

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 55 + insets.bottom,
          paddingBottom: insets.bottom,
        },
        tabBarSafeAreaInsets: { bottom: 0 },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarIcon: ({ color, size, focused }) => {
          let iconName: keyof typeof Ionicons.glyphMap = 'home';
          switch (route.name) {
            case 'index':
              iconName = focused ? 'home' : 'home-outline';
              break;
            case 'worlds':
              iconName = focused ? 'planet' : 'planet-outline';
              break;
            case 'quest-lab':
              iconName = focused ? 'flask' : 'flask-outline';
              break;
            case 'profile':
              iconName = focused ? 'person' : 'person-outline';
              break;
            default:
              iconName = 'ellipse';
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tabs.Screen name="index" options={{ title: t('homeDeckLabel') }} />
      <Tabs.Screen name="worlds" options={{ title: t('worldsTabTitle') }} />
      <Tabs.Screen name="quest-lab" options={{ title: t('questLabTabTitle') }} />
      <Tabs.Screen name="profile" options={{ title: t('captainProfile') }} />
    </Tabs>
  );
}
