const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || '',
};

export function isFirebaseClientConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId
  );
}

/**
 * Opens Firebase Google Sign-In popup lazily (keeping initial login bundle tiny)
 * and returns the signed Firebase ID Token (RS256 JWT) for server verification.
 */
export async function signInWithFirebaseGooglePopup(): Promise<string> {
  if (!isFirebaseClientConfigured()) {
    throw new Error('Konfigurasi Firebase Google Sign-In belum lengkap.');
  }

  const [{ getApps, initializeApp }, { GoogleAuthProvider, getAuth, signInWithPopup }] =
    await Promise.all([import('firebase/app'), import('firebase/auth')]);

  const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const credential = await signInWithPopup(auth, provider);
  return credential.user.getIdToken(true);
}
