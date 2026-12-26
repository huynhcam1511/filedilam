import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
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

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Bật Firestore Persistent Local Cache & Force Long Polling để tránh treo kết nối QUIC/WebChannel (ERR_QUIC_PROTOCOL_ERROR) trên mạng chập chờn
export const db = initializeFirestore(app, {
  experimentalForceLongPolling: true,
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});
