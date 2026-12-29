
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: "travels-d42c2.firebaseapp.com",
  projectId: "travels-d42c2",
  storageBucket: "travels-d42c2.firebasestorage.app",
  messagingSenderId: "793617755958",
  appId: "1:793617755958:web:b549a08f3c77bf114fcd97",
  measurementId: "G-J6CR0K6SPD"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

const auth = getAuth(app);

const provider = new GoogleAuthProvider()

export {auth , provider}
