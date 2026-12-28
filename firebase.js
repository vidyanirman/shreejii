// Shreeji Food Corner — Firebase client configuration
// Firebase web config is public by design. Never put service-account keys here.
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDj6j2GefUTgyS8cAaBVE5T3p2HJPiOKXU",
  authDomain: "shreeji-food-corner-ac777.firebaseapp.com",
  projectId: "shreeji-food-corner-ac777",
  storageBucket: "shreeji-food-corner-ac777.firebasestorage.app",
  messagingSenderId: "284612642713",
  appId: "1:284612642713:web:b07be7f3ba3f5e14afb508"
};

const app = initializeApp(firebaseConfig);
// Persist the admin session in IndexedDB, with browser local storage as fallback.
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
export const db = getFirestore(app);