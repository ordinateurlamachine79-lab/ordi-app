import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getAnalytics } from "firebase/analytics";

const firebaseConfig = {
  apiKey: "AIzaSyBGehAu39vrRyi1LZKa0YsC1zR7U86uBCI",
  authDomain: "ordiapp-30f9f.firebaseapp.com",
  projectId: "ordiapp-30f9f",
  storageBucket: "ordiapp-30f9f.firebasestorage.app",
  messagingSenderId: "86644779151",
  appId: "1:86644779151:web:1877a24338a89272e1a8fa",
  measurementId: "G-83Z54TEXS8"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

export const firebaseAuth = getAuth(app);
export const firestoreDb = getFirestore(app);