import { getApp, getApps, initializeApp } from "firebase/app";
import { getFirestore, initializeFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function getDb() {
  if (getApps().length) return getFirestore(getApp());
  const app = initializeApp(firebaseConfig);
  // Optional fields (e.g. EvidenceSource.publishedDate) are undefined, which Firestore rejects by default.
  return initializeFirestore(app, { ignoreUndefinedProperties: true });
}
