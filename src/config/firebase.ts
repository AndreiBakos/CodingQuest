import type { Persistence } from "@firebase/auth";
import {
  getAuth,
  getReactNativePersistence as getReactNativePersistenceFromPkg,
  initializeAuth,
} from "@firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApps, initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || "",
};

const apps = getApps();
const app = apps.length === 0 ? initializeApp(firebaseConfig) : apps[0];

// Use React Native AsyncStorage so auth state persists across sessions.
// Prefer the package export (selected via Metro "react-native" condition), but
// fall back to the RN dist entry if the bundler ever resolves the web build.
const resolvePersistence = (): Persistence => {
  if (typeof getReactNativePersistenceFromPkg === "function") {
    return getReactNativePersistenceFromPkg(AsyncStorage);
  }

  // Fallback for environments that didn't honor the "react-native" export.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const rnBuild = require("@firebase/auth/dist/rn/index.js");
  if (typeof rnBuild?.getReactNativePersistence === "function") {
    return rnBuild.getReactNativePersistence(AsyncStorage);
  }

  throw new Error(
    "getReactNativePersistence is unavailable from @firebase/auth",
  );
};

const auth =
  apps.length === 0
    ? initializeAuth(app, {
        persistence: resolvePersistence(),
      })
    : getAuth(app);
const firestore = getFirestore(app);

export { app, auth, firestore };
