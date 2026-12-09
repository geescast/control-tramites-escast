import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, collection, getDocs, doc, writeBatch, query, orderBy } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// 1. PEGA AQUÍ TU CONFIGURACIÓN DE FIREBASE
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyC4PklhwR5Tfko4MiCfhxliC2WhDbcF2iw",
  authDomain: "gestion-tramites-escast.firebaseapp.com",
  projectId: "gestion-tramites-escast",
  storageBucket: "gestion-tramites-escast.firebasestorage.app",
  messagingSenderId: "67048187205",
  appId: "1:67048187205:web:1b521b4b02cfa33e194a2c",
  measurementId: "G-4L86J5VY3J"
};

// 2. PEGA AQUÍ LA URL DE TU IMPLEMENTACIÓN DE GOOGLE APPS SCRIPT (/exec)
const URL_PUENTE_APPS_SCRIPT = "PEGA_AQUI_LA_URL_DE_TU_WEBAPP_APPS_SCRIPT";

// 3. USUARIOS Y ROLES DEL SISTEMA
const USUARIOS_SISTEMA = {
  "mohernandezh@ipn.mx": { nombre: "Administrador Gestión Escolar", rol: "ADMIN" },
  "deyanira.rivera53@gmail.com": { nombre: "Deyanira Rivera", rol: "KARDISTA" },
  "ljuarezmu@ipn.mx": { nombre: "L. Juárez", rol: "KARDISTA" },
  "dmonterrubioc@ipn.mx": { nombre: "D. Monterrubio", rol: "KARDISTA" },
  "icruzg@ipn.mx": { nombre: "I. Cruz", rol: "KARDISTA" },
  "agutierrezp@ipn.mx": { nombre: "A. Gutiérrez", rol: "KARDISTA" },
  "itsilvar@ipn.mx": { nombre: "I. Silva", rol: "KARDISTA" },
  "jdramirez@ipn.mx": { nombre: "J. D. Ramírez", rol: "KARDISTA" },
  "fsantiagog@ipn.mx": { nombre: "F. Santiago", rol: "KARDISTA" },
  "egenisp@ipn.mx": { nombre: "E. Genis", rol: "KARDISTA" },
  "enmorales@ipn.mx": { nombre: "E. N. Morales", rol: "KARDISTA" },
  "cagalvez@ipn.mx": { nombre: "C. A. Gálvez", rol: "KARDISTA" },
  "mgarciat@ipn.mx": { nombre: "M. García", rol: "KARDISTA" }
};

const LISTA_KARDISTAS = [
  "Sin Asignar",
  "Deyanira Rivera",
  "L. Juárez",
  "D. Monterrubio",
  "I. Cruz",
  "A. Gutiérrez",
  "I. Silva",
  "J. D. Ramírez",
  "F. Santiago",
  "E. Genis",
  "E. N. Morales",
  "C. A. Gálvez",
  "M. García"
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let todosLosTramites = [];
let perfilActual = null;

// --- AUTENTICACIÓN ---
document.getElementById("formLogin").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value.trim().toLowerCase();
  const pass = document.getElementById("loginPass").value;
  const errDiv = document.getElementById("loginError");
  errDiv.classList.add("hidden");

  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    errDiv.textContent = "Usuario o contraseña incorrectos.";
    errDiv.classList.remove("hidden");
  }
});

onAuthStateChanged(auth, async (user) => {
  if (user) {
    const email = user.email.toLowerCase();
    perfilActual = USUARIOS_SISTEMA[email] || { nombre: email, rol: "KARDISTA" };

    document.getElementById("vistaLogin").classList.add("hidden");
    document.getElementById("vistaApp").classList.remove("hidden");
    document.getElementById("infoUsuarioActivo").textContent = `Usuario: ${perfilActual.nombre} (${perfilActual.rol})`;

    inicializarDesplegables();

    // Si es Kardista, preseleccionar su propio filtro y ocultar botones exclusivos de Admin
    if (perfilActual.rol !== "ADMIN") {
      document.getElementById("bloqueAsignarAdmin").classList.add("hidden");
      document.getElementById("bloqueBotonesAdmin").classList.add("hidden");
      document.getElementById("filtroKardista").value = perfilActual.nombre;
    }

    await cargarTramites();
  } else {
    document.getElementById("vistaLogin").classList.remove("hidden");
    document.getElementById("vistaApp").classList.add("hidden");
  }
});

window.cerrarSesion = () => signOut(auth);

function inicializarDesplegables() {
  const selFiltro = document.getElementById("filtroKardista");
  const selAsignar = document.getElementById("accionNuevoKardista");
  selFiltro.innerHTML = '<option value="">-- Todos los responsables --</option>';
  selAsignar.innerHTML = '<option value="">-- Asignar a kardista... --</option>';

  LISTA_KARDISTAS.forEach(k => {
    selFiltro.innerHTML += `<option value="${k}">${k}</option>`;
    selAsignar.innerHTML += `<option value="${k}">${k}</option>`;
  });
}

// --- CARGA DE DATOS DESDE FIRESTORE ---
window.cargarTramites = async () => {
  const tbody = document.getElementById("cuerpoTabla");
  tbody.innerHTML = '<tr><td colspan="8" class="p-6 text-center text-slate-500">Actualizando registros...</td></tr>';

  const q = query(collection(db, "tramites"), orderBy("Folio", "desc"));
  const snapshot = await getDocs(q);

  todosLosTramites = [];
  snapshot.forEach(docSnap => {
    todosLosTramites.push({ id: docSnap.id, ...docSnap.data() });
  });

  actualizar
