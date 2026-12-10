import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, writeBatch, query, orderBy } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// 1. CONFIGURACIÓN DE FIREBASE
const firebaseConfig = {
  apiKey: "AIzaSyC4PklhwR5Tfko4MiCfhxliC2WhDbcF2iw",
  authDomain: "gestion-tramites-escast.firebaseapp.com",
  projectId: "gestion-tramites-escast",
  storageBucket: "gestion-tramites-escast.firebasestorage.app",
  messagingSenderId: "67048187205",
  appId: "1:67048187205:web:1b521b4b02cfa33e194a2c",
  measurementId: "G-4L86J5VY3J"
};

// 2. URL DE TU IMPLEMENTACIÓN DE GOOGLE APPS SCRIPT (/exec)
const URL_PUENTE_APPS_SCRIPT = "https://script.google.com/macros/s/AKfycbxurLbgd6ON4bN5SQgyreHKQ3oJOBCW9JvYNWkXqrCKz0g-OBAFjrNbRHka_Yp5x_irFQ/exec";

// 3. USUARIOS Y ROLES DEL SISTEMA
const USUARIOS_SISTEMA = {
  "mohernandezh@ipn.mx": { nombre: "Mario Oscar Hernández", rol: "ADMIN" },
  "mgarciat@ipn.mx": { nombre: "Dra María Patricia García Torres", rol: "ADMIN" },
  "agutierrezp@ipn.mx": { nombre: "Aline", rol: "ADMIN" },
  "egenisp@ipn.mx": { nombre: "Elizabeth Genis", rol: "KARDISTA" },
  "fsantiagog@ipn.mx": { nombre: "Francisco", rol: "KARDISTA" },
  "jdramirez@ipn.mx": { nombre: "Daniel Ramirez", rol: "KARDISTA" },
  "itsilvar@ipn.mx": { nombre: "Dana", rol: "KARDISTA" },
  "deyanira.rivera53@gmail.com": { nombre: "Deyanira", rol: "KARDISTA" },
  "ljuarezmu@ipn.mx": { nombre: "Laura", rol: "KARDISTA" },
  "dmonterrubioc@ipn.mx": { nombre: "Daniel Monterrubio", rol: "KARDISTA" },
  "icruzg@ipn.mx": { nombre: "Alejandra Cruz", rol: "KARDISTA" },
  "jabonillar@ipn.mx": { nombre: "Alejandra Bonilla", rol: "KARDISTA" },
  "enmorales@ipn.mx": { nombre: "Enrique", rol: "ARCHIVO" },
  "cagalvez@ipn.mx": { nombre: "Cristian", rol: "ARCHIVO" }
};

const LISTA_KARDISTAS = [
  "Sin Asignar",
  "Elizabeth Genis",
  "Francisco",
  "Daniel Ramirez",
  "Dana",
  "Deyanira",
  "Laura",
  "Daniel Monterrubio",
  "Alejandra Cruz",
  "Alejandra Bonilla"
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let todosLosTramites = [];
let ultimosFiltrados = [];
let perfilActual = null;
let estadoVentanilla = { abierta: true, mensajeCierre: "" };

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
    errDiv.textContent = "Error al iniciar sesión: " + err.message;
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

    if (perfilActual.rol !== "ADMIN") {
      document.getElementById("bloqueAsignarAdmin").classList.add("hidden");
      document.getElementById("bloqueBotonesAdmin").classList.add("hidden");

      if (perfilActual.rol === "KARDISTA") {
        document.getElementById("filtroKardista").value = perfilActual.nombre;
      } else if (perfilActual.rol === "ARCHIVO") {
        const selArchivo = document.getElementById("filtroArchivo");
        if (selArchivo) selArchivo.value = "Solicitado a Archivo";
      }
    } else {
      await cargarEstadoVentanilla();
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

// --- CONTROL DE PERIODO VACACIONAL / VENTANILLA ---
async function cargarEstadoVentanilla() {
  const snap = await getDoc(doc(db, "configuracion", "ventanilla"));
  if (snap.exists()) {
    estadoVentanilla = snap.data();
  }
  actualizarBotonVentanilla();
}

function actualizarBotonVentanilla() {
  const btn = document.getElementById("btnToggleVentanilla");
  if (!btn) return;
  if (estadoVentanilla.abierta !== false) {
    btn.className = "bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 rounded text-xs font-bold";
    btn.textContent = "🟢 Ventanilla Abierta";
  } else {
    btn.className = "bg-red-700 hover:bg-red-800 text-white px-3 py-1.5 rounded text-xs font-bold";
    btn.textContent = "🔴 Cerrada (Vacaciones)";
  }
}

window.alternarVentanilla = async () => {
  const actualmenteAbierta = estadoVentanilla.abierta !== false;
  if (actualmenteAbierta) {
    const aviso = prompt(
      "Escribe el aviso que verán los alumnos durante el cierre vacacional:",
      "Por periodo vacacional del IPN, la recepción de nuevas solicitudes está temporalmente suspendida. Reanudamos labores el 7 de enero."
    );
    if (!aviso) return;
    estadoVentanilla = { abierta: false, mensajeCierre: aviso.trim() };
  } else {
    if (!confirm("¿Deseas REABRIR la ventanilla virtual para que los alumnos registren nuevas solicitudes?")) return;
    estadoVentanilla = { abierta: true, mensajeCierre: "" };
  }
  await setDoc(doc(db, "configuracion", "ventanilla"), estadoVentanilla);
  actualizarBotonVentanilla();
};

// --- CARGA DE DATOS DESDE FIRESTORE ---
window.cargarTramites = async () => {
  const tbody = document.getElementById("cuerpoTabla");
  tbody.innerHTML = '<tr><td colspan="9" class="p-6 text-center text-slate-500">Actualizando registros...</td></tr>';

  try {
    const q = query(collection(db, "tramites"), orderBy("Folio", "desc"));
    const snapshot = await getDocs(q);

    todosLosTramites = [];
    snapshot.forEach(docSnap => {
      todosLosTramites.push({ id: docSnap.id, ...docSnap.data() });
    });

    actualizarEstadisticas();
    renderizarTabla();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center text-red-600">Error al leer datos: ${err.message}</td></tr>`;
  }
};

function actualizarEstadisticas() {
  let rec = 0, rev = 0, lis = 0, env = 0, canc = 0;
  todosLosTramites.forEach(t => {
    if (t.Estatus === "Recibido") rec++;
    else if (t.Estatus === "En Revisión") rev++;
    else if (t.Estatus === "Listo para Enviar") lis++;
    else if (t.Estatus === "Enviado") env++;
    else if (t.Estatus === "Cancelado") canc++;
  });
  document.getElementById("statTotal").textContent = todosLosTramites.length - env - canc;
  document.getElementById("statRecibido").textContent = rec;
  document.getElementById("statRevision").textContent = rev;
  document.getElementById("statListo").textContent = lis;
  document.getElementById("statEnviado").textContent = env;
}

function formatearFechaExcel(valor) {
  if (!valor) return "";
  const num = Number(valor);
  if (!isNaN(num) && num > 20000) {
    const fecha = new Date(Math.round((num - 25569) * 86400 * 1000));
    return fecha.toLocaleDateString("es-MX", { timeZone: "UTC" });
  }
  return String(valor);
}

// --- RENDERIZADO Y FILTRADO INSTANTÁNEO ---
window.renderizarTabla = () => {
  const txt = document.getElementById("filtroTexto").value.trim().toLowerCase();
  const kardista = document.getElementById("filtroKardista").value;
  const estatus = document.getElementById("filtroEstatus").value;
  const tipo = document.getElementById("filtroTipo").value;
  const selArchivo = document.getElementById("filtroArchivo");
  const estatusArchivo = selArchivo ? selArchivo.value : "";

  ultimosFiltrados = todosLosTramites.filter(t => {
    if (estatus === "ACTIVOS" && (t.Estatus === "Enviado" || t.Estatus === "Cancelado")) return false;
    if (estatus && estatus !== "ACTIVOS" && t.Estatus !== estatus) return false;
    if (kardista && t.Responsable !== kardista) return false;
    if (tipo && !String(t.Folio).startsWith(tipo)) return false;
    if (estatusArchivo && (t.EstatusArchivo || "Sin Solicitar") !== estatusArchivo) return false;
    if (txt) {
      const bloque = `${t.Folio} ${t.Boleta} ${t.NombreAlumno}`.toLowerCase();
      if (!bloque.includes(txt)) return false;
    }
    return true;
  });

  const tbody = document.getElementById("cuerpoTabla");
  document.getElementById("chkTodos").checked = false;

  if (ultimosFiltrados.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="p-6 text-center text-slate-500">No se encontraron trámites con esos filtros.</td></tr>';
    actualizarContadorSeleccionados();
    return;
  }

  tbody.innerHTML = ultimosFiltrados.map(t => {
    const linkReq = t.RequisitoUrl
      ? `<button type="button" onclick="abrirVisorPDF('${t.RequisitoUrl}', 'Requisito • ${t.Folio} (${t.Boleta || ""})')" class="inline-block mt-1 mr-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold hover:bg-blue-100">📄 Ver Requisito</button>`
      : "";
    const linkExtra = t.DocumentoExtraUrl
      ? `<button type="button" onclick="abrirVisorPDF('${t.DocumentoExtraUrl}', 'Documento Extra • ${t.Folio} (${t.Boleta || ""})')" class="inline-block mt-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[11px] font-semibold hover:bg-emerald-100">📎 Ver Doc. Extra</button>`
      : "";
    const notaObs = t.Observacion
      ? `<div class="mt-1 text-[11px] text-red-700 bg-red-50 px-2 py-0.5 rounded border border-red-200"><strong>Obs:</strong> ${t.Observacion}</div>`
      : "";

    const filaCancelada = t.Estatus === "Cancelado" ? "bg-red-50/60" : "hover:bg-slate-50";

    return `
      <tr class="${filaCancelada}">
        <td class="p-3"><input type="checkbox" class="chk-folio" value="${t.id}" onchange="actualizarContadorSeleccionados()"></td>
        <td class="p-3 font-bold text-guinda whitespace-nowrap">${t.Folio || ""}</td>
        <td class="p-3 text-slate-500 whitespace-nowrap">${formatearFechaExcel(t.FechaRecepcion)}</td>
        <td class="p-3 font-mono">
          <button type="button" onclick="abrirFichaAlumno('${t.id}')" title="Ver tarjeta de contacto" class="text-left font-semibold text-slate-800 hover:text-[#6B1434] underline decoration-dotted underline-offset-2">
            ${t.Boleta || ""}
          </button>
        </td>
        <td class="p-3 font-medium">
          <button type="button" onclick="abrirFichaAlumno('${t.id}')" title="Ver tarjeta de contacto" class="text-left hover:text-[#6B1434] hover:underline">
            ${t.NombreAlumno || ""}
          </button>
        </td>
        <td class="p-3">
          <div>${t.Tramite || ""}</div>
          <div>${linkReq}${linkExtra}</div>
          ${notaObs}
        </td>
        <td class="p-3"><span class="px-2 py-0.5 bg-slate-100 rounded border text-slate-700 whitespace-nowrap">${t.Responsable || "Sin Asignar"}</span></td>
        <td class="p-3 whitespace-nowrap">${badgeArchivo(t.EstatusArchivo, t.BitacoraArchivo)}</td>
        <td class="p-3 whitespace-nowrap">${badgeEstatus(t.Estatus)}</td>
      </tr>
    `;
  }).join("");

  actualizarContadorSeleccionados();
};

function badgeArchivo(estArch, bitacora) {
  const est = estArch || "Sin Solicitar";
  if (est === "Sin Solicitar") {
    return `<span class="text-[11px] text-slate-400">Sin Solicitar</span>`;
  }
  const estilos = {
    "Solicitado a Archivo": "bg-amber-100 text-amber-800 border border-amber-300 font-semibold",
    "En Préstamo": "bg-orange-100 text-orange-800 border border-orange-300 font-bold",
    "Devuelto a Archivo": "bg-teal-100 text-teal-800 border border-teal-300",
    "No Localizado": "bg-red-600 text-white font-bold"
  };
  const info = bitacora ? `<div class="text-[10px] text-slate-500 mt-0.5">${bitacora}</div>` : "";
  return `<span class="px-2 py-0.5 rounded text-[11px] ${estilos[est] || 'bg-slate-100'}">${est}</span>${info}`;
}

function badgeEstatus(est) {
  const colores = {
    "Recibido": "bg-amber-100 text-amber-800",
    "En Revisión": "bg-blue-100 text-blue-800",
    "En Firma": "bg-indigo-100 text-indigo-800",
    "Con Observaciones": "bg-orange-100 text-orange-800 border border-orange-300 font-bold",
    "Listo para Enviar": "bg-emerald-100 text-emerald-800 font-bold",
    "Enviado": "bg-purple-100 text-purple-800",
    "Cancelado": "bg-red-600 text-white font-bold shadow-sm"
  };
  return `<span class="px-2.5 py-1 rounded-full text-[11px] ${colores[est] || 'bg-slate-100'}">${est || 'Recibido'}</span>`;
}

// --- SELECCIÓN MÚLTIPLE Y CAMBIOS EN LOTE ---
window.toggleSeleccionarTodos = (master) => {
  document.querySelectorAll(".chk-folio").forEach(chk => chk.checked = master.checked);
  actualizarContadorSeleccionados();
};

window.actualizarContadorSeleccionados = () => {
  const count = document.querySelectorAll(".chk-folio:checked").length;
  document.getElementById("contadorSeleccionados").textContent = `${count} seleccionados:`;
};

window.aplicarCambioEstatusLote = async () => {
  const nuevoEstatus = document.getElementById("accionNuevoEstatus").value;
  const seleccionados = Array.from(document.querySelectorAll(".chk-folio:checked")).map(c => c.value);

  if (!nuevoEstatus) return alert("Selecciona el nuevo estatus en el desplegable.");
  if (seleccionados.length === 0) return alert("Marca al menos un folio con la casilla de verificación.");

  let observacionTexto = "";
  if (nuevoEstatus === "Con Observaciones") {
    observacionTexto = prompt("Escribe qué documento o corrección debe subir el alumno (ej. 'Subir hoja de asignación firmada'):");
    if (!observacionTexto) return;
  } else if (nuevoEstatus === "Cancelado") {
    observacionTexto = prompt("Indica el motivo de la CANCELACIÓN (quedará registrado en la observación del folio):");
    if (!observacionTexto) return;
  } else {
    if (!confirm(`¿Cambiar el estatus de ${seleccionados.length} folios a "${nuevoEstatus}"?`)) return;
  }

  const batch = writeBatch(db);
  seleccionados.forEach(idDoc => {
    const ref = doc(db, "tramites", idDoc);
    const cambios = { Estatus: nuevoEstatus };
    if (nuevoEstatus === "Con Observaciones") {
      cambios.Observacion = observacionTexto.trim();
    } else if (nuevoEstatus === "Cancelado") {
      cambios.Observacion = `CANCELADO: ${observacionTexto.trim()}`;
    }
    batch.update(ref, cambios);
  });

  await batch.commit();
  document.getElementById("accionNuevoEstatus").value = "";
  await cargarTramites();
};

// --- CONTROL DE PRÉSTAMO DE EXPEDIENTES (ARCHIVO) ---
window.aplicarEstatusArchivoLote = async () => {
  const nuevoEstArchivo = document.getElementById("accionEstatusArchivo").value;
  const seleccionados = Array.from(document.querySelectorAll(".chk-folio:checked")).map(c => c.value);

  if (!nuevoEstArchivo) return alert("Selecciona una acción de Archivo en el desplegable.");
  if (seleccionados.length === 0) return alert("Marca al menos un folio con la casilla de verificación.");

  const fechaHoy = new Date().toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit" });
  const marcaMovimiento = `${perfilActual.nombre} (${fechaHoy})`;

  const batch = writeBatch(db);
  seleccionados.forEach(idDoc => {
    const ref = doc(db, "tramites", idDoc);
    batch.update(ref, {
      EstatusArchivo: nuevoEstArchivo,
      BitacoraArchivo: marcaMovimiento
    });
  });

  await batch.commit();
  document.getElementById("accionEstatusArchivo").value = "";
  await cargarTramites();
};

window.aplicarAsignacionLote = async () => {
  const nuevoKardista = document.getElementById("accionNuevoKardista").value;
  const seleccionados = Array.from(document.querySelectorAll(".chk-folio:checked")).map(c => c.value);

  if (!nuevoKardista) return alert("Selecciona un kardista para asignar.");
  if (seleccionados.length === 0) return alert("Marca al menos un folio.");

  const batch = writeBatch(db);
  seleccionados.forEach(idDoc => {
    const ref = doc(db, "tramites", idDoc);
    batch.update(ref, { Responsable: nuevoKardista, Estatus: "En Revisión" });
  });

  await batch.commit();
  document.getElementById("accionNuevoKardista").value = "";
  await cargarTramites();
};

// --- BOTÓN 1: CARGAR EXCEL DE FOLIOS INTERNOS (INT-) ---
window.importarExcelINT = async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data);
  const hoja = workbook.Sheets[workbook.SheetNames[0]];
  const filas = XLSX.utils.sheet_to_json(hoja);

  const foliosExistentes = new Set(todosLosTramites.map(t => String(t.Folio).trim().toUpperCase()));
  const limpiar = (val, def = "") => (!val || String(val).trim() === "(vacío)" || String(val).trim() === "null") ? def : String(val).trim();

  const registrosNuevos = [];
  filas.forEach(row => {
    let folioRaw = limpiar(row.Folio || row.FOLIO || row.FolioInterno || row.Folio_INT || row.Consecutivo);
    if (!folioRaw) return;

    let folio = folioRaw.toUpperCase();
    // Fuerza prefijo INT- si el número viene sin prefijo
    if (!folio.startsWith("INT-") && !folio.startsWith("TR-")) {
      folio = `INT-${folio}`;
    }

    if (foliosExistentes.has(folio)) return;
    foliosExistentes.add(folio);

    const responsable = limpiar(row.Responsable || row.Kardista, "Sin Asignar");
    const estatusInicial = limpiar(row.Estatus, responsable !== "Sin Asignar" ? "En Revisión" : "Recibido");

    registrosNuevos.push({
      Folio: folio,
      FechaRecepcion: limpiar(row.FechaRecepcion || row.Fecha || row.MarcaTemporal, new Date().toLocaleDateString("es-MX")),
      Boleta: limpiar(row.Boleta || row.BOLETA),
      NombreAlumno: limpiar(row.NombreAlumno || row.Alumno || row.Nombre).toUpperCase(),
      Correo: limpiar(row.Correo || row.Email).toLowerCase(),
      Programa: limpiar(row.Programa || row.Carrera),
      Tramite: limpiar(row.Tramite || row.Solicitud || row.Asunto),
      Estatus: estatusInicial,
      EstatusArchivo: limpiar(row.EstatusArchivo, "Sin Solicitar"),
      Responsable: responsable,
      Telefono: limpiar(row.Telefono || row.Celular),
      Observacion: limpiar(row.Observacion),
      Notificado: estatusInicial === "Enviado"
    });
  });

  if (registrosNuevos.length === 0) {
    alert("No se encontraron folios INT- nuevos en el Excel (todos ya estaban cargados).");
    event.target.value = "";
    return;
  }

  const TAMANO_LOTE = 450;
  for (let i = 0; i < registrosNuevos.length; i += TAMANO_LOTE) {
    const bloque = registrosNuevos.slice(i, i + TAMANO_LOTE);
    const batch = writeBatch(db);
    bloque.forEach(reg => {
      batch.set(doc(db, "tramites", reg.Folio), reg);
    });
    await batch.commit();
  }

  alert(`Se cargaron ${registrosNuevos.length} folios internos (INT-) correctamente.`);
  event.target.value = "";
  await cargarTramites();
};

// --- BOTÓN 2: CARGAR EXCEL DE RESPALDO DESDE ACCESS (INSERTA NUEVOS Y ACTUALIZA EXISTENTES) ---
window.cargarRespaldoAccess = async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data);
  const hoja = workbook.Sheets[workbook.SheetNames[0]];
  const filas = XLSX.utils.sheet_to_json(hoja);

  if (filas.length === 0) {
    alert("El archivo de respaldo está vacío.");
    event.target.value = "";
    return;
  }

  if (!confirm(`Se procesarán ${filas.length} registros desde el respaldo de Access (se insertarán los nuevos y se actualizarán los existentes). ¿Continuar?`)) {
    event.target.value = "";
    return;
  }

  const mapaExistentes = new Map();
  todosLosTramites.forEach(t => mapaExistentes.set(String(t.Folio).trim().toUpperCase(), t));

  const limpiar = (val, def = "") => (!val || String(val).trim() === "(vacío)" || String(val).trim() === "null") ? def : String(val).trim();
  const registrosGuardar = [];
  let nuevos = 0, actualizados = 0;

  filas.forEach(row => {
    const folio = limpiar(row.Folio || row.FOLIO).toUpperCase();
    if (!folio) return;

    const previo = mapaExistentes.get(folio) || {};
    if (mapaExistentes.has(folio)) actualizados++;
    else nuevos++;

    const estatusFinal = limpiar(row.Estatus, previo.Estatus || "Recibido");

    registrosGuardar.push({
      Folio: folio,
      FechaRecepcion: limpiar(row.FechaRecepcion || row.Fecha, previo.FechaRecepcion || new Date().toLocaleDateString("es-MX")),
      Boleta: limpiar(row.Boleta, previo.Boleta || ""),
      NombreAlumno: limpiar(row.NombreAlumno || row.Alumno, previo.NombreAlumno || "").toUpperCase(),
      Correo: limpiar(row.Correo, previo.Correo || "").toLowerCase(),
      Telefono: limpiar(row.Telefono, previo.Telefono || ""),
      Programa: limpiar(row.Programa, previo.Programa || ""),
      Tramite: limpiar(row.Tramite, previo.Tramite || ""),
      Responsable: limpiar(row.Responsable, previo.Responsable || "Sin Asignar"),
      EstatusArchivo: limpiar(row.EstatusArchivo, previo.EstatusArchivo || "Sin Solicitar"),
      BitacoraArchivo: limpiar(row.BitacoraArchivo, previo.BitacoraArchivo || ""),
      Estatus: estatusFinal,
      Observacion: limpiar(row.Observacion, previo.Observacion || ""),
      RequisitoUrl: limpiar(row.RequisitoUrl, previo.RequisitoUrl || ""),
      DocumentoExtraUrl: limpiar(row.DocumentoExtraUrl, previo.DocumentoExtraUrl || ""),
      Notificado: limpiar(row.Notificado).toUpperCase() === "SI" || estatusFinal === "Enviado"
    });
  });

  const TAMANO_LOTE = 450;
  for (let i = 0; i < registrosGuardar.length; i += TAMANO_LOTE) {
    const bloque = registrosGuardar.slice(i, i + TAMANO_LOTE);
    const batch = writeBatch(db);
    bloque.forEach(reg => {
      batch.set(doc(db, "tramites", reg.Folio), reg, { merge: true });
    });
    await batch.commit();
  }

  alert(`Respaldo de Access cargado correctamente:\n- Folios nuevos agregados: ${nuevos}\n- Folios existentes actualizados: ${actualizados}`);
  event.target.value = "";
  await cargarTramites();
};

// --- BOTÓN 3: DESCARGAR RESPALDO COMPLETO PARA MICROSOFT ACCESS (.XLSX) ---
window.exportarRespaldoAccess = () => {
  if (todosLosTramites.length === 0) {
    return alert("No hay registros cargados para exportar.");
  }

  const filasAccess = todosLosTramites.map(t => ({
    Folio: t.Folio || "",
    TipoTramite: String(t.Folio || "").startsWith("INT-") ? "INTERNO" : "EXTERNO",
    FechaRecepcion: formatearFechaExcel(t.FechaRecepcion),
    Boleta: t.Boleta || "",
    NombreAlumno: t.NombreAlumno || "",
    Correo: t.Correo || "",
    Telefono: t.Telefono || "",
    Programa: t.Programa || "",
    Tramite: t.Tramite || "",
    Responsable: t.Responsable || "Sin Asignar",
    EstatusArchivo: t.EstatusArchivo || "Sin Solicitar",
    BitacoraArchivo: t.BitacoraArchivo || "",
    Estatus: t.Estatus || "Recibido",
    Observacion: t.Observacion || "",
    RequisitoUrl: t.RequisitoUrl || "",
    DocumentoExtraUrl: t.DocumentoExtraUrl || "",
    Notificado: t.Notificado ? "SI" : "NO"
  }));

  const hoja = XLSX.utils.json_to_sheet(filasAccess);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "RespaldoTramites");

  const hoy = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(libro, `Respaldo_Access_ESCA_${hoy}.xlsx`);
};

// --- GENERADOR DE LISTADO PARA IMPRIMIR SEGÚN FILTROS ACTIVOS ---
window.imprimirListadoFiltrado = () => {
  if (ultimosFiltrados.length === 0) {
    return alert("No hay trámites visibles en la tabla actual para imprimir. Ajusta los filtros primero.");
  }

  const respFiltro = document.getElementById("filtroKardista").value || "Todos los responsables";
  const estFiltro = document.getElementById("filtroEstatus").options[document.getElementById("filtroEstatus").selectedIndex].text;
  const tipoFiltro = document.getElementById("filtroTipo").value || "Todos (TR- e INT-)";
  const archFiltro = document.getElementById("filtroArchivo").value || "Todos";
  const fechaImpresion = new Date().toLocaleString("es-MX");

  const filasHtml = ultimosFiltrados.map((t, idx) => `
    <tr>
      <td style="text-align:center;">${idx + 1}</td>
      <td><strong>${t.Folio || ""}</strong></td>
      <td>${formatearFechaExcel(t.FechaRecepcion)}</td>
      <td style="font-family:monospace;">${t.Boleta || ""}</td>
      <td>${t.NombreAlumno || ""}</td>
      <td>${t.Tramite || ""}${t.Observacion ? `<br><small style="color:#991b1b;">Obs: ${t.Observacion}</small>` : ""}</td>
      <td>${t.Responsable || "Sin Asignar"}</td>
      <td>${t.EstatusArchivo || "Sin Solicitar"}</td>
      <td><strong>${t.Estatus || ""}</strong></td>
      <td style="width:70px;"></td>
    </tr>
  `).join("");

  const ventanaPrint = window.open("", "_blank", "width=1050,height=750");
  ventanaPrint.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>Listado de Trámites - ESCA Santo Tomás</title>
      <style>
        body { font-family: Arial, sans-serif; color: #1e293b; margin: 20px; font-size: 11px; }
        .header { border-bottom: 3px solid #6B1434; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
        .header h1 { margin: 0; font-size: 16px; color: #6B1434; }
        .header p { margin: 2px 0 0 0; font-size: 11px; color: #475569; }
        .meta { background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 12px; border-radius: 4px; margin-bottom: 14px; display: flex; flex-wrap: wrap; gap: 18px; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #6B1434; color: #fff; text-align: left; padding: 6px; font-size: 10px; text-transform: uppercase; border: 1px solid #6B1434; }
        td { border: 1px solid #cbd5e1; padding: 5px 6px; vertical-align: top; }
        tr:nth-child(even) { background: #f8fafc; }
        .firmas { margin-top: 35px; display: flex; justify-content: space-around; text-align: center; }
        .linea-firma { width: 230px; border-top: 1px solid #334155; padding-top: 5px; font-size: 10px; }
        @media print {
          @page { size: landscape; margin: 12mm; }
          body { margin: 0; }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>INSTITUTO POLITÉCNICO NACIONAL • ESCA UNIDAD SANTO TOMÁS</h1>
          <p>Departamento de Gestión Escolar • Relación de Control de Trámites</p>
        </div>
        <div style="text-align:right; font-size:10px;">
          <strong>Fecha de corte:</strong> ${fechaImpresion}<br>
          <strong>Generado por:</strong> ${perfilActual ? perfilActual.nombre : ""} (${perfilActual ? perfilActual.rol : ""})
        </div>
      </div>

      <div class="meta">
        <span><strong>Responsable:</strong> ${respFiltro}</span>
        <span><strong>Estatus:</strong> ${estFiltro}</span>
        <span><strong>Tipo:</strong> ${tipoFiltro}</span>
        <span><strong>Archivo:</strong> ${archFiltro}</span>
        <span><strong>Total registros:</strong> ${ultimosFiltrados.length}</span>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width:28px; text-align:center;">#</th>
            <th style="width:95px;">Folio</th>
            <th style="width:68px;">Fecha</th>
            <th style="width:78px;">Boleta</th>
            <th>Nombre del Alumno</th>
            <th>Trámite</th>
            <th style="width:105px;">Responsable</th>
            <th style="width:95px;">Archivo</th>
            <th style="width:85px;">Estatus</th>
            <th style="width:70px;">Acuse / Firma</th>
          </tr>
        </thead>
        <tbody>
          ${filasHtml}
        </tbody>
      </table>

      <div class="firmas">
        <div class="linea-firma">Elaboró / Entrega<br><strong>${perfilActual ? perfilActual.nombre : ""}</strong></div>
        <div class="linea-firma">Recibió / Validó<br>Nombre y Firma</div>
      </div>

      <script>
        window.onload = function() { window.print(); };
      </script>
    </body>
    </html>
  `);
  ventanaPrint.document.close();
};

// --- NOTIFICAR TRÁMITES LISTOS (SELECCIONADOS O TODOS) ---
window.notificarTramitesListos = async () => {
  const seleccionadosIds = Array.from(document.querySelectorAll(".chk-folio:checked")).map(c => c.value);
  let aProcesar = [];

  if (seleccionadosIds.length > 0) {
    aProcesar = todosLosTramites.filter(t => seleccionadosIds.includes(t.id));
    if (!confirm(`Se enviarán a procesar únicamente los ${aProcesar.length} trámite(s) seleccionado(s). ¿Continuar?`)) return;
  } else {
    aProcesar = todosLosTramites.filter(t => t.Estatus === "Listo para Enviar" && !t.Notificado);
    if (aProcesar.length === 0) return alert("No hay trámites seleccionados ni en estatus 'Listo para Enviar' pendientes de correo.");
    if (!confirm(`No marcaste ningún folio en específico. ¿Deseas procesar TODOS los ${aProcesar.length} trámites en estatus 'Listo para Enviar'?`)) return;
  }

  try {
    const resp = await fetch(URL_PUENTE_APPS_SCRIPT, {
      method: "POST",
      body: JSON.stringify({ accion: "notificarListos", tramites: aProcesar })
    });
    const resultado = await resp.json();

    if (resultado.enviados && resultado.enviados.length > 0) {
      const batch = writeBatch(db);
      resultado.enviados.forEach(folio => {
        batch.update(doc(db, "tramites", folio), { Estatus: "Enviado", Notificado: true });
      });
      await batch.commit();
    }

    alert(resultado.mensaje || "Proceso de notificación finalizado.");
    await cargarTramites();
  } catch (err) {
    alert("Error al conectar con el servicio de envío de correos: " + err.message);
  }
};

// --- VISOR DE DOCUMENTOS EN VENTANA EMERGENTE ---
window.abrirVisorPDF = (url, titulo) => {
  if (!url) return;
  const urlPreview = url.replace("/view?usp=drivesdk", "/preview").replace("/view", "/preview");
  document.getElementById("tituloModalPDF").textContent = "📄 " + titulo;
  document.getElementById("iframeVisorPDF").src = urlPreview;
  document.getElementById("linkAbrirNuevaPestana").href = url;
  document.getElementById("modalVisorPDF").classList.remove("hidden");
};

window.cerrarVisorPDF = () => {
  document.getElementById("modalVisorPDF").classList.add("hidden");
  document.getElementById("iframeVisorPDF").src = "";
};

// --- TARJETA DE CONTACTO Y FICHA DEL ALUMNO ---
window.abrirFichaAlumno = (idDoc) => {
  const t = todosLosTramites.find(item => item.id === idDoc);
  if (!t) return;

  document.getElementById("fichaFolio").textContent = `${t.Folio || ""} • ${t.Estatus || "Recibido"}`;
  document.getElementById("fichaNombre").textContent = t.NombreAlumno || "Sin nombre";
  document.getElementById("fichaBoleta").textContent = t.Boleta || "Sin boleta";
  document.getElementById("fichaPrograma").textContent = t.Programa || "No especificado";
  document.getElementById("fichaCorreo").textContent = t.Correo || "No registrado";
  document.getElementById("fichaTelefono").textContent = t.Telefono || "No registrado";
  document.getElementById("fichaFecha").textContent = formatearFechaExcel(t.FechaRecepcion) || "-";
  document.getElementById("fichaResponsable").textContent = t.Responsable || "Sin Asignar";
  document.getElementById("fichaArchivo").textContent = t.EstatusArchivo || "Sin Solicitar";
  document.getElementById("fichaTramite").textContent = t.Tramite || "-";

  const btnWa = document.getElementById("fichaBtnWhatsApp");
  const soloDigitos = String(t.Telefono || "").replace(/\D/g, "");
  if (soloDigitos.length >= 10) {
    const numeroMx = soloDigitos.length === 10 ? `52${soloDigitos}` : soloDigitos;
    const msg = encodeURIComponent(`Hola ${t.NombreAlumno}, te contactamos del Departamento de Gestión Escolar de la ESCA Santo Tomás respecto a tu trámite con folio ${t.Folio}.`);
    btnWa.href = `https://wa.me/${numeroMx}?text=${msg}`;
    btnWa.classList.remove("hidden");
  } else {
    btnWa.classList.add("hidden");
  }

  const bloqueObs = document.getElementById("fichaBloqueObs");
  if (t.Observacion) {
    document.getElementById("fichaObservacion").textContent = t.Observacion;
    bloqueObs.classList.remove("hidden");
  } else {
    bloqueObs.classList.add("hidden");
  }

  document.getElementById("modalFichaAlumno").classList.remove("hidden");
};

window.cerrarFichaAlumno = () => {
  document.getElementById("modalFichaAlumno").classList.add("hidden");
};

window.copiarDatoFicha = (idElemento, boton) => {
  const texto = document.getElementById(idElemento).textContent.trim();
  if (!texto || texto === "No registrado") return;
  navigator.clipboard.writeText(texto);
  const original = boton.textContent;
  boton.textContent = "✅ ¡Copiado!";
  setTimeout(() => { boton.textContent = original; }, 1500);
};
