// Wira: sambungan Firebase kelompok, langsung dari browser.
// Semua modul memakai versi SDK yang sama. Tidak memerlukan bundler.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Konfigurasi dari Firebase kelompok yang baru. Bukan CerePresence pribadi.
const firebaseConfig = {
  apiKey: "AIzaSyDpD96NRaArhtJeSR5-Dd1MBj7WaNTo4rg",
  authDomain: "absensi-pkl-absensiyadika.firebaseapp.com",
  projectId: "absensi-pkl-absensiyadika",
  storageBucket: "absensi-pkl-absensiyadika.firebasestorage.app",
  messagingSenderId: "793003890432",
  appId: "1:793003890432:web:236d8838f33d317e73c5e5",
  measurementId: "G-1548KBXB8P"
};

const app = initializeApp(firebaseConfig);

// export agar auth.js, presensi.js, jurnal.js dan modul lain dapat memakainya.
export const auth = getAuth(app);
export const db = getFirestore(app);
