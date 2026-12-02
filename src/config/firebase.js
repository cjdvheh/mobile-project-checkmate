import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, getReactNativePersistence, initializeAuth } from "firebase/auth";
import { getFirestore, initializeFirestore } from "firebase/firestore";
import { Platform } from "react-native";

// 번들러가 값을 넣을 수 있도록 process.env.EXPO_PUBLIC_... 를 하나씩 리터럴로 읽는다.
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

// 값이 하나라도 없으면 앱은 로컬 저장만으로 동작한다.
export const isFirebaseConfigured = Object.values(config).every(Boolean);

function init() {
  if (!isFirebaseConfigured) return { auth: null, db: null };
  const app = getApps().length ? getApp() : initializeApp(config);

  let auth;
  try {
    // 웹은 브라우저 저장소를 쓰는 getAuth, 앱은 AsyncStorage에 로그인 상태를 유지한다.
    auth = Platform.OS === "web"
      ? getAuth(app)
      : initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    auth = getAuth(app); // 이미 초기화됨(빠른 새로고침)
  }

  let db;
  try {
    db = initializeFirestore(app, { experimentalForceLongPolling: true });
  } catch {
    db = getFirestore(app);
  }
  return { auth, db };
}

export const { auth, db } = init();
