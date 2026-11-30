import { getApps, initializeApp, type FirebaseOptions } from "firebase/app"
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithPopup } from "firebase/auth"

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
} satisfies FirebaseOptions

export function getFirebaseAuth() {
  const app = getApps().find(({ name }) => name === "[DEFAULT]") ??
    initializeApp(firebaseConfig)

  const auth = getAuth(app)
  const emulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL
  if (emulator && typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname) && !auth.emulatorConfig) {
    connectAuthEmulator(auth, emulator, { disableWarnings: true })
  }
  return auth
}

export function signInWithGoogle(auth = getFirebaseAuth()) {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: "select_account" })
  return signInWithPopup(auth, provider)
}
