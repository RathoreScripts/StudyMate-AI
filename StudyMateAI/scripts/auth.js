// Firebase config & initialization
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.5.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.5.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.5.0/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/11.5.0/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyCsqgNgmeDXZk0BRLTiBzMARnNkYVPjGXQ",
  authDomain: "studymate-ai-2071c.firebaseapp.com",
  projectId: "studymate-ai-2071c",
  storageBucket: "studymate-ai-2071c.appspot.com",
  messagingSenderId: "906337810427",
  appId: "1:906337810427:web:22bdf234ce73cf5f13bd5e",
  measurementId: "G-SD12712VGD"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
