import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#050816' },
        headerTintColor: '#E5E7EB',
        headerShadowVisible: false,
        contentStyle: { backgroundColor: '#050816' },
      }}
    >
      <Stack.Screen name="login" options={{ title: 'Login', headerShown: false }} />
      <Stack.Screen name="register" options={{ title: 'Register', headerShown: false }} />
      <Stack.Screen name="profile-setup" options={{ title: 'Profile Setup', headerShown: false }} />
    </Stack>
  );
}
