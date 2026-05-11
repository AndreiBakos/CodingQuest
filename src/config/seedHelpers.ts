import { collection, doc, getDocs, serverTimestamp, writeBatch } from "firebase/firestore";
import { firestore } from "./firebase";
import { LESSONS, WORLDS } from "./lessonSeedData";
import { QUEST_SEED_DATA } from "./questData";
import { PRACTICE_QUEST_SEED_DATA } from "./practiceQuestData";
import { SECRET_OPS_SEED_DATA } from "./secretOpsData";
import { MYSTERY_CRATE_SEED_DATA } from "./mysteryCrateData";
import { SIGNAL_PUZZLE_SEED_DATA } from "./signalPuzzleData";
import { COSMETICS } from "./cosmeticsCatalog";

const BATCH_SIZE_LIMIT = 450; // keep under Firestore's 500 op cap

const clearCollection = async (collectionName: string) => {
  let batch = writeBatch(firestore);
  let opCount = 0;

  const commitBatch = async () => {
    if (opCount === 0) return;
    await batch.commit();
    batch = writeBatch(firestore);
    opCount = 0;
  };

  const snap = await getDocs(collection(firestore, collectionName));
  for (const docSnap of snap.docs) {
    batch.delete(docSnap.ref);
    opCount += 1;

    if (opCount >= BATCH_SIZE_LIMIT) {
      await commitBatch();
    }
  }

  await commitBatch();
};

const clearUserInventories = async () => {
  let batch = writeBatch(firestore);
  let opCount = 0;

  const commitBatch = async () => {
    if (opCount === 0) return;
    await batch.commit();
    batch = writeBatch(firestore);
    opCount = 0;
  };

  const snap = await getDocs(collection(firestore, "users"));
  for (const userDoc of snap.docs) {
    batch.set(
      userDoc.ref,
      {
        ownedCosmeticIds: [],
        equipped: { badgeId: null, borderId: null, mascotSkinId: null, consoleThemeId: null },
        lastCosmeticUpdate: serverTimestamp(),
      },
      { merge: true }
    );
    opCount += 1;

    if (opCount >= BATCH_SIZE_LIMIT) {
      await commitBatch();
    }
  }

  await commitBatch();
};

export const seedInitialData = async (): Promise<void> => {
  const batch = writeBatch(firestore);

  try {
    // Worlds: merge to avoid overwriting existing fields while ensuring base data exists.
    WORLDS.forEach((world) => {
      const worldRef = doc(collection(firestore, "worlds"), world.id);
      batch.set(worldRef, world); // full overwrite to pick up latest seed
    });

    // Lessons: merge behavior to update or create foundational content safely.
    LESSONS.forEach((lesson) => {
      const lessonRef = doc(collection(firestore, "lessons"), lesson.id);
      batch.set(lessonRef, lesson); // full overwrite to pick up latest seed
    });

    await batch.commit();
    await seedQuests();
    await seedPracticeQuests();
    await seedOperationsHub();
    await seedCosmetics();
    console.log("Seed data written successfully");
  } catch (error) {
    console.error("Error seeding data", error);
    throw error;
  }
};

export const seedQuests = async (): Promise<void> => {
  const batch = writeBatch(firestore);

  QUEST_SEED_DATA.forEach((quest) => {
    const questRef = doc(collection(firestore, "quests"), quest.id);
    batch.set(questRef, { ...quest, updatedAt: serverTimestamp() });
  });

  await batch.commit();
};

export const seedPracticeQuests = async (): Promise<void> => {
  const batch = writeBatch(firestore);

  PRACTICE_QUEST_SEED_DATA.forEach((quest) => {
    const questRef = doc(collection(firestore, "practiceQuests"), quest.id);
    batch.set(questRef, { ...quest, updatedAt: serverTimestamp() });
  });

  await batch.commit();
};

export const seedOperationsHub = async (): Promise<void> => {
  const batch = writeBatch(firestore);

  SECRET_OPS_SEED_DATA.forEach((op) => {
    const ref = doc(collection(firestore, "secretOps"), op.id);
    batch.set(ref, { ...op, updatedAt: serverTimestamp() });
  });

  MYSTERY_CRATE_SEED_DATA.forEach((crate) => {
    const ref = doc(collection(firestore, "mysteryCrates"), crate.id);
    batch.set(ref, { ...crate, updatedAt: serverTimestamp() });
  });

  SIGNAL_PUZZLE_SEED_DATA.forEach((puzzle) => {
    const ref = doc(collection(firestore, "signalPuzzles"), puzzle.id);
    batch.set(ref, { ...puzzle, updatedAt: serverTimestamp() });
  });

  await batch.commit();
};

export const seedCosmetics = async (): Promise<void> => {
  const batch = writeBatch(firestore);

  COSMETICS.forEach((cosmetic) => {
    const ref = doc(collection(firestore, "cosmetics"), cosmetic.id);
    // Format cosmetic for Firestore with required fields
    const cosmeticData: any = {
      type: cosmetic.type,
      name: cosmetic.name,
      description: cosmetic.description,
      rarity: cosmetic.rarity,
      preview: cosmetic.preview,
      status: "published" as const,
      archived: false,
      updatedAt: serverTimestamp(),
    };
    
    // Add assetName for mascot skins if they match known asset names
    if (cosmetic.type === "mascotSkin") {
      // Map cosmetic IDs to asset names if they exist
      const assetNameMap: Record<string, string> = {
        "skin_mascot_1": "mascot_skin_1",
        "skin_mascot_2": "mascot_skin_2",
        "skin_mascot_3": "mascot_skin_3",
      };
      if (assetNameMap[cosmetic.id]) {
        cosmeticData.metadata = { assetName: assetNameMap[cosmetic.id] };
      }
    }
    
    batch.set(ref, cosmeticData);
  });

  await batch.commit();
  console.log(`Seeded ${COSMETICS.length} cosmetics to Firestore`);
};

export const removeSeedData = async (): Promise<void> => {
  try {
    // Keep user profiles so reseeding content does not force people back through onboarding.
    const collectionsToWipe = [
      "worlds",
      "lessons",
      "quests",
      "practiceQuests",
      "secretOps",
      "mysteryCrates",
      "signalPuzzles",
      "cosmetics",
      "userProgress",
      "questProgress",
      "practiceQuestProgress",
      "dailyChallenges",
      "dailyChallengeClaims",
      "questAnalytics",
      "userWorldUnlocks",
      "userSecretOps",
      "userPuzzles",
      "userCosmetics",
    ];
    for (const colName of collectionsToWipe) {
      await clearCollection(colName);
    }

    // Explicitly clear cosmetics inside user documents so inventories reset.
    await clearUserInventories();

    console.log("Seed data removed successfully");
  } catch (error) {
    console.error("Error removing seed data", error);
    throw error;
  }
};

export const eraseAllData = async (): Promise<void> => {
  const collectionsToWipe = [
    "worlds",
    "lessons",
    "quests",
    "practiceQuests",
    "secretOps",
    "mysteryCrates",
    "signalPuzzles",
    "cosmetics",
    "questProgress",
    "practiceQuestProgress",
    "userProgress",
    "userSecretOps",
    "userPuzzles",
    "userCosmetics",
    "users",
    "dailyChallenges",
    "dailyChallengeClaims",
    "questAnalytics",
  ];

  try {
    for (const colName of collectionsToWipe) {
      await clearCollection(colName);
    }
    console.log("All data (including users) removed successfully");
  } catch (error) {
    console.error("Error erasing all data", error);
    throw error;
  }
};

export const resetSeedData = async (): Promise<void> => {
  try {
    await removeSeedData();
    await seedInitialData();
    console.log("Seed data reset successfully");
  } catch (error) {
    console.error("Error resetting seed data", error);
    throw error;
  }
};
