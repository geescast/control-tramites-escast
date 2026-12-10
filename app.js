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
        // Al entrar personal de Archivo, pre-filtra los expedientes solicitados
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
  let rec = 0, rev = 0, lis = 0, env = 0;
  todosLosTramites.forEach(t => {
    if (t.Estatus === "Recibido") rec++;
    else if (t.Estatus === "En Revisión") rev++;
    else if (t.Estatus === "Listo para Enviar") lis++;
    else if (t.Estatus === "Enviado") env++;
  });
  document.getElementById("statTotal").textContent = todosLosTramites.length - env;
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

  const filtrados = todosLosTramites.filter(t => {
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

  if (filtrados.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="p-6 text-center text-slate-500">No se encontraron trámites con esos filtros.</td></tr>';
    actualizarContadorSeleccionados();
    return;
  }

  tbody.innerHTML = filtrados.map(t => {
    const linkReq = t.RequisitoUrl
      ? `<button type="button" onclick="abrirVisorPDF('${t.RequisitoUrl}', 'Requisito • ${t.Folio} (${t.Boleta || ""})')" class="inline-block mt-1 mr-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold hover:bg-blue-100">📄 Ver Requisito</button>`
      : "";
    const linkExtra = t.DocumentoExtraUrl
      ? `<button type="button" onclick="abrirVisorPDF('${t.DocumentoExtraUrl}', 'Documento Extra • ${t.Folio} (${t.Boleta || ""})')" class="inline-block mt-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[11px] font-semibold hover:bg-emerald-100">📎 Ver Doc. Extra</button>`
      : "";
    const notaObs = t.Observacion
      ? `<div class="mt-1 text-[11px] text-red-700 bg-red-50 px-2 py-0.5 rounded border border-red-200"><strong>Obs:</strong> ${t.Observacion}</div>`
      : "";

    return `
      <tr class="hover:bg-slate-50">
        <td class="p-3"><input type="checkbox" class="chk-folio" value="${t.id}" onchange="actualizarContadorSeleccionados()"></td>
        <td class="p-3 font-bold text-guinda whitespace-nowrap">${t.Folio || ""}</td>
        <td class="p-3 text-slate-500 whitespace-nowrap">${formatearFechaExcel(t.FechaRecepcion)}</td>
        <td class="p-3 font-mono">${t.Boleta || ""}</td>
        <td class="p-3 font-medium">${t.NombreAlumno || ""}</td>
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
    "Con Observaciones": "bg-red-100 text-red-800 font-bold",
    "Listo para Enviar": "bg-emerald-100 text-emerald-800 font-bold",
    "Enviado": "bg-purple-100 text-purple-800"
  };
  return `<span class="px-2 py-1 rounded-full text-[11px] ${colores[est] || 'bg-slate-100'}">${est || 'Recibido'}</span>`;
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
  } else {
    if (!confirm(`¿Cambiar el estatus de ${seleccionados.length} folios a "${nuevoEstatus}"?`)) return;
  }

  const batch = writeBatch(db);
  seleccionados.forEach(idDoc => {
    const ref = doc(db, "tramites", idDoc);
    const cambios = { Estatus: nuevoEstatus };
    if (nuevoEstatus === "Con Observaciones") {
      cambios.Observacion = observacionTexto.trim();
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

// --- IMPORTADOR DIRECTO DE EXCEL ---
window.importarExcelComision = async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data);
  const hoja = workbook.Sheets[workbook.SheetNames[0]];
  const filas = XLSX.utils.sheet_to_json(hoja);

  const foliosExistentes = new Set(todosLosTramites.map(t => String(t.Folio).trim()));
  const limpiar = (val, def = "") => (!val || String(val).trim() === "(vacío)") ? def : String(val).trim();

  const registrosNuevos = [];
  filas.forEach(row => {
    const folio = String(row.Folio || "").trim();
    if (!folio || foliosExistentes.has(folio)) return;

    foliosExistentes.add(folio);
    registrosNuevos.push({
      Folio: folio,
      FechaRecepcion: limpiar(row.FechaRecepcion || row.MarcaTemporal, new Date().toLocaleDateString("es-MX")),
      Boleta: limpiar(row.Boleta),
      NombreAlumno: limpiar(row.NombreAlumno).toUpperCase(),
      Correo: limpiar(row.Correo).toLowerCase(),
      Programa: limpiar(row.Programa),
      Tramite: limpiar(row.Tramite),
      Estatus: limpiar(row.Estatus, "Recibido"),
      EstatusArchivo: "Sin Solicitar",
      Responsable: limpiar(row.Responsable, "Sin Asignar"),
      Telefono: limpiar(row.Telefono),
      Notificado: limpiar(row.Estatus) === "Enviado"
    });
  });

  if (registrosNuevos.length === 0) {
    alert("No se encontraron folios nuevos en el archivo (todos ya existían).");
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

  alert(`Se importaron ${registrosNuevos.length} folios nuevos correctamente.`);
  event.target.value = "";
  await cargarTramites();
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
