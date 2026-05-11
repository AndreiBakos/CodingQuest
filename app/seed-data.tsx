// DEV-ONLY: Seed initial Firestore data. Remove or protect this before production.
import React, { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { eraseAllData, removeSeedData, seedInitialData } from "../src/config/seedHelpers";
import { useAuth } from "../src/services/AuthContext";
import { resetUserEconomyForDev } from "../src/services/firestoreService";
import { fetchCosmeticsCatalog } from "../src/services/cosmeticsService";
import { grantCosmetic } from "../src/services/userCosmeticsService";

const SeedDataScreen: React.FC = () => {
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "seeded" | "removed" | "erased" | "granted" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [grantedCount, setGrantedCount] = useState(0);

  const handleSeed = async () => {
    setIsLoading(true);
    setStatus("idle");
    setErrorMessage(null);

    try {
      await removeSeedData();
      await seedInitialData();
      if (user?.uid) {
        await resetUserEconomyForDev(user.uid);
      } else {
        Alert.alert("Log in to reset profile stats");
      }
      setStatus("seeded");
    } catch (error) {
      console.error("Resetting seed data failed", error);
      setStatus("error");
      setErrorMessage(
        error instanceof Error ? error.message : "Something went wrong while resetting data."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemove = async () => {
    setIsLoading(true);
    setStatus("idle");
    setErrorMessage(null);

    try {
      await removeSeedData();
      setStatus("removed");
    } catch (error) {
      console.error("Removing seed failed", error);
      setStatus("error");
      setErrorMessage(
        error instanceof Error ? error.message : "Something went wrong while removing data."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleEraseAll = async () => {
    setIsLoading(true);
    setStatus("idle");
    setErrorMessage(null);

    try {
      await eraseAllData();
      setStatus("erased");
    } catch (error) {
      console.error("Erasing all data failed", error);
      setStatus("error");
      setErrorMessage(
        error instanceof Error ? error.message : "Something went wrong while erasing everything."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleGrantAllCosmetics = async () => {
    if (!user?.uid) {
      Alert.alert("Login Required", "Sign in to grant cosmetics to your account.");
      return;
    }
    setIsLoading(true);
    setStatus("idle");
    setErrorMessage(null);
    setGrantedCount(0);

    try {
      const catalog = await fetchCosmeticsCatalog();
      console.log(`Granting ${catalog.length} cosmetics to user ${user.uid}`);
      let granted = 0;
      for (const cosmetic of catalog) {
        try {
          await grantCosmetic(user.uid, cosmetic.id);
          granted++;
        } catch (e) {
          // Cosmetic might already be owned, continue
          console.debug(`Could not grant ${cosmetic.id}:`, e);
        }
      }
      setGrantedCount(granted);
      setStatus("granted");
    } catch (error) {
      console.error("Granting cosmetics failed", error);
      setStatus("error");
      setErrorMessage(
        error instanceof Error ? error.message : "Something went wrong while granting cosmetics."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          <Text style={styles.title}>Seed Data</Text>
          <Text style={styles.subtitle}>
            Clear data (worlds, lessons, quests, userProgress, questProgress) then reseed the
            latest mock data (worlds, lessons, quests). User profiles stay intact; only run this
            in development.
          </Text>

          <Pressable
            disabled={isLoading}
            onPress={handleSeed}
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, isLoading && styles.buttonDisabled]}
          >
            {isLoading ? (
              <ActivityIndicator color="#E5E7FF" />
            ) : (
              <Text style={styles.buttonText}>Remove and seed initial data</Text>
            )}
          </Pressable>

          <Pressable
            disabled={isLoading}
            onPress={handleRemove}
            style={({ pressed }) => [styles.button, styles.dangerButton, pressed && styles.buttonPressed, isLoading && styles.buttonDisabled]}
          >
            {isLoading ? (
              <ActivityIndicator color="#FCD34D" />
            ) : (
              <Text style={styles.buttonText}>Remove seed data</Text>
            )}
          </Pressable>

          <Pressable
            disabled={isLoading}
            onPress={handleEraseAll}
            style={({ pressed }) => [
              styles.button,
              styles.nuclearButton,
              pressed && styles.buttonPressed,
              isLoading && styles.buttonDisabled,
            ]}
          >
            {isLoading ? (
              <ActivityIndicator color="#FEE2E2" />
            ) : (
              <Text style={styles.buttonText}>Full erase (all data + users)</Text>
            )}
          </Pressable>

          <View style={styles.divider} />

          <Text style={styles.sectionTitle}>Debug Tools</Text>

          <Pressable
            disabled={isLoading}
            onPress={handleGrantAllCosmetics}
            style={({ pressed }) => [
              styles.button,
              styles.debugButton,
              pressed && styles.buttonPressed,
              isLoading && styles.buttonDisabled,
            ]}
          >
            {isLoading ? (
              <ActivityIndicator color="#A7F3D0" />
            ) : (
              <Text style={styles.buttonText}>Grant All Cosmetics (from catalog)</Text>
            )}
          </Pressable>

          {status === "granted" && (
            <Text style={styles.success}>Granted {grantedCount} cosmetics to your account.</Text>
          )}
          {status === "seeded" && (
            <Text style={styles.success}>Data cleared and re-seeded successfully.</Text>
          )}
          {status === "removed" && <Text style={styles.removed}>Seed data removed successfully.</Text>}
          {status === "erased" && (
            <Text style={styles.nuclearText}>Everything was wiped (including users).</Text>
          )}
          {status === "error" && (
            <View style={styles.errorBox}>
              <Text style={styles.errorTitle}>Operation failed</Text>
              {errorMessage ? <Text style={styles.errorMessage}>{errorMessage}</Text> : null}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#050816",
  },
  scrollContent: {
    flexGrow: 1,
    padding: 16,
    justifyContent: "center",
  },
  card: {
    backgroundColor: "#0A0F1F",
    borderRadius: 16,
    padding: 20,
    gap: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#F4F6FF",
  },
  subtitle: {
    fontSize: 16,
    color: "#A5B4FC",
    lineHeight: 22,
  },
  button: {
    backgroundColor: "#5B5AE6",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPressed: {
    opacity: 0.9,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: "#E5E7FF",
    fontSize: 16,
    fontWeight: "700",
  },
  dangerButton: {
    backgroundColor: "#DC2626",
  },
  nuclearButton: {
    backgroundColor: "#7F1D1D",
    borderWidth: 1,
    borderColor: "rgba(254,226,226,0.6)",
  },
  debugButton: {
    backgroundColor: "#059669",
  },
  divider: {
    height: 1,
    backgroundColor: "#374151",
    marginVertical: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#A7F3D0",
  },
  success: {
    color: "#34D399",
    fontWeight: "600",
  },
  removed: {
    color: "#FCD34D",
    fontWeight: "600",
  },
  nuclearText: {
    color: "#FEE2E2",
    fontWeight: "700",
  },
  errorBox: {
    backgroundColor: "#1F2937",
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  errorTitle: {
    color: "#F87171",
    fontWeight: "700",
  },
  errorMessage: {
    color: "#FBBF24",
    lineHeight: 20,
  },
});

export default SeedDataScreen;
