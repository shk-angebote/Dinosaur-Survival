/**
 * Firebase wird nur noch für die Anmeldung (Google) benutzt. Alle Spieldaten laufen über den eigenen Spielserver (Aufgabe 12).
 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

type Unsubscribe = () => void;

const app: FirebaseApp = initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);

export const FIREBASE_DIAGNOSTIC_CONFIG = {
  projectId: firebaseConfig.projectId || 'unbekannt',
  authDomain: firebaseConfig.authDomain || 'unbekannt',
} as const;

// --- Defensive sanitization (Namen, Zahlen, Kennungen) ---

export function sanitizeTribeName(raw: string, fallback = 'Glutstamm'): string {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 28);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function clampInt(val: number, min: number, max: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
}

// --- Auth helpers (Google Popup; Guest play handled gracefully without requiring Anonymous Auth) ---

export function subscribeAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGooglePopup(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}
