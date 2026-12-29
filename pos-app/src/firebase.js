import { getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyDBO9kY1C9SXuTLkbIxpVDwu8ynJtt4eQY',
  authDomain: 'filedilam.firebaseapp.com',
  databaseURL: 'https://filedilam-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'filedilam',
  storageBucket: 'filedilam.firebasestorage.app',
  messagingSenderId: '808461994761',
  appId: '1:808461994761:web:filedilam',
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function applyAuthPersistence(rememberMe = true) {
  const mode = rememberMe ? browserLocalPersistence : browserSessionPersistence;
  try {
    await setPersistence(auth, mode);
    return true;
  } catch {
    return false;
  }
}

// Dùng memoryLocalCache + AutoDetectLongPolling (và guard HMR) để tránh lỗi Firestore SDK 10.14.1 INTERNAL ASSERTION FAILED khi mở nhiều tab hoặc Vite HMR
let firestoreDb;
try {
  firestoreDb = initializeFirestore(app, {
    experimentalAutoDetectLongPolling: true,
    localCache: memoryLocalCache(),
  });
} catch {
  firestoreDb = getFirestore(app);
}
export const db = firestoreDb;
