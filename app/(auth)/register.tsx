import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import { FirebaseError } from 'firebase/app';
import { useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/services/AuthContext';

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [emailExists, setEmailExists] = useState(false);

  const handleRegister = async () => {
    setError('');
    setEmailExists(false);
    setLoading(true);
    try {
      await signUp(email.trim(), password);
      router.replace({ pathname: '/', params: { resume: '1', onboarding: '1' } });
    } catch (err: unknown) {
      if (err instanceof FirebaseError && err.code === 'auth/email-already-in-use') {
        setEmailExists(true);
        setError('This email is already registered. Please log in instead.');
      } else {
        const message = err instanceof Error ? err.message : 'Failed to create account. Please try again.';
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <Text style={styles.title}>Create your CodeQuest account</Text>
        <Text style={styles.subtitle}>Start your adventure today</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Join the quest</Text>
          <Text style={styles.cardSubtitle}>Learn JavaScript with interactive missions</Text>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor="#6B7280"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Create a strong password"
                placeholderTextColor="#6B7280"
                value={showPassword ? password : '⦁'.repeat(password.length)}
                onChangeText={(text) => {
                  if (!showPassword) {
                    // When hidden, handle the masked input
                    const bullets = '⦁'.repeat(password.length);
                    if (text.length > bullets.length) {
                      // User added characters
                      const newChars = text.slice(bullets.length);
                      setPassword(password + newChars);
                    } else if (text.length < bullets.length) {
                      // User deleted characters
                      setPassword(password.slice(0, text.length));
                    }
                  } else {
                    setPassword(text);
                  }
                }}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
              />
              <Pressable
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeButton}
                hitSlop={8}
              >
                <Ionicons
                  name={showPassword ? 'eye-off' : 'eye'}
                  size={22}
                  color="#9CA3AF"
                />
              </Pressable>
            </View>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          {emailExists ? (
            <Pressable
              onPress={() => router.replace('/(auth)/login')}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.secondaryButtonPressed]}
            >
              <Text style={styles.secondaryButtonText}>Go to login</Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={handleRegister}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryButtonPressed]}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#F9FAFB" />
            ) : (
              <Text style={styles.primaryButtonText}>Sign up</Text>
            )}
          </Pressable>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <Link href="/(auth)/login" style={styles.linkText}>
              Login
            </Link>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#050816',
  },
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  title: {
    color: '#E5E7EB',
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 24,
  },
  card: {
    backgroundColor: '#0B1021',
    borderRadius: 16,
    padding: 20,
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  cardTitle: {
    color: '#E5E7EB',
    fontSize: 22,
    fontWeight: '700',
  },
  cardSubtitle: {
    color: '#9CA3AF',
    fontSize: 14,
  },
  formGroup: {
    marginTop: 6,
  },
  label: {
    color: '#9CA3AF',
    marginBottom: 6,
    fontSize: 14,
  },
  input: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 14,
    color: '#E5E7EB',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  passwordInput: {
    flex: 1,
    padding: 14,
    color: '#E5E7EB',
  },
  eyeButton: {
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  primaryButton: {
    marginTop: 8,
    backgroundColor: '#3B82F6',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonPressed: {
    transform: [{ scale: 0.98 }],
    backgroundColor: '#2563EB',
  },
  primaryButtonText: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '700',
  },
  footerRow: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  footerText: {
    color: '#9CA3AF',
  },
  linkText: {
    color: '#8B5CF6',
    fontWeight: '700',
  },
  errorText: {
    color: '#FCA5A5',
    marginTop: 4,
  },
  secondaryButton: {
    marginTop: 6,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#8B5CF6',
    backgroundColor: 'rgba(11,16,33,0.65)',
  },
  secondaryButtonPressed: { opacity: 0.92 },
  secondaryButtonText: { color: '#E5E7EB', fontWeight: '700' },
});
