// ============================================================
// DATAK Inmobiliaria · Captación — lógica de la aplicación
// ============================================================

const STORAGE_KEY = "datak_clientes_v1";
const DRIVE_TOKEN_KEY = "datak_drive_token";
const DRIVE_FILEID_KEY = "datak_drive_fileid";

// ---------- Estado en memoria ----------
let clientes = [];           // lista de fichas guardadas
let currentClientId = null;  // id de la ficha actualmente abierta en el formulario
let segValues = {};          // valores de los controles Sí/No
let mapInstance = null;
let mapMarker = null;
let mapCoords = null;        // { lat, lng } seleccionadas

// ============================================================
// Utilidades generales
// ============================================================
function uid() {
  return "c_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

function showToast(msg, ms = 2200) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => t.classList.remove("show"), ms);
}

function val(id) {
  const el = document.getElementById(id);
  if (!el) return "";
  return el.value != null ? el.value.trim() : "";
}

function setVal(id, v) {
  const el = document.getElementById(id);
  if (el) el.value = v != null ? v : "";
}

function loadClientes() {
  try {
    clientes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch (e) {
    clientes = [];
  }
}

function persistClientes() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clientes));
}

// ============================================================
// Navegación entre vistas (Captación / Clientes / Ajustes)
// ============================================================
function switchView(name) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-" + name).classList.add("active");
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.view === name));
  document.getElementById("formActionBar").style.display = (name === "form") ? "flex" : "none";
  if (name === "list") renderClientList();
  if (name === "settings") renderSettings();
  if (name === "form") setTimeout(() => { if (mapInstance) mapInstance.invalidateSize(); }, 50);
}

document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

document.getElementById("btnNewFromHeader").addEventListener("click", () => {
  resetForm();
  switchView("form");
  showToast("Nueva captación lista");
});

// ============================================================
// Controles Sí/No (segmented)
// ============================================================
document.querySelectorAll(".seg").forEach(seg => {
  const group = seg.dataset.group;
  segValues[group] = "";
  seg.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", () => {
      const already = btn.classList.contains("on");
      seg.querySelectorAll("button").forEach(b => b.classList.remove("on"));
      if (!already) {
        btn.classList.add("on");
        segValues[group] = btn.dataset.val;
      } else {
        segValues[group] = "";
      }
      onSegChange(group, segValues[group]);
    });
  });
});

function setSeg(group, value) {
  const seg = document.querySelector(`.seg[data-group="${group}"]`);
  if (!seg) return;
  segValues[group] = value || "";
  seg.querySelectorAll("button").forEach(b => {
    b.classList.toggle("on", b.dataset.val === value);
  });
  onSegChange(group, value, true);
}

function onSegChange(group, value, silent) {
  // Habilita/deshabilita el campo "cantidad de autos" según Estacionamiento Sí/No
  if (group === "estacionamiento") {
    const cantidadInput = document.getElementById("estacionamiento_cantidad");
    if (value === "Sí") {
      cantidadInput.disabled = false;
    } else {
      cantidadInput.disabled = true;
      cantidadInput.value = "";
    }
  }
}

// ============================================================
// Chip groups (single / multi select tipo checkbox-pill)
// ============================================================
function getChipGroupValue(groupSelector, mode) {
  const group = document.querySelector(groupSelector);
  if (!group) return mode === "multi" ? [] : "";
  const inputs = group.querySelectorAll("input");
  if (mode === "multi") {
    return Array.from(inputs).filter(i => i.checked).map(i => i.value);
  } else {
    const checked = Array.from(inputs).find(i => i.checked);
    return checked ? checked.value : "";
  }
}

function setChipGroupValue(groupSelector, mode, value) {
  const group = document.querySelector(groupSelector);
  if (!group) return;
  const inputs = group.querySelectorAll("input");
  if (mode === "multi") {
    const arr = Array.isArray(value) ? value : [];
    inputs.forEach(i => { i.checked = arr.includes(i.value); });
  } else {
    inputs.forEach(i => { i.checked = (i.value === value); });
  }
}

// ============================================================
// Autocompletado de Colonia / Ciudad
// ============================================================
function setupAutocomplete(inputId, listId, options, onPick, onNotFoundHint) {
  const input = document.getElementById(inputId);
  const list = document.getElementById(listId);

  function render(query) {
    const q = query.trim().toLowerCase();
    list.innerHTML = "";
    if (!q) { list.classList.remove("show"); return; }
    const matches = options.filter(o => o.label.toLowerCase().includes(q)).slice(0, 8);
    if (matches.length === 0) {
      const div = document.createElement("div");
      div.className = "ac-empty";
      div.textContent = onNotFoundHint
        ? onNotFoundHint(query.trim())
        : `Sin coincidencias para "${query.trim()}".`;
      list.appendChild(div);
      list.classList.add("show");
      return;
    }
    matches.forEach(m => {
      const div = document.createElement("div");
      let label = m.ciudad ? `${m.label} — ${m.ciudad}` : m.label;
      if (m.pendiente) label += " (pendiente de validar)";
      div.textContent = label;
      div.addEventListener("mousedown", (e) => {
        e.preventDefault();
        input.value = m.label;
        list.classList.remove("show");
        if (onPick) onPick(m);
      });
      list.appendChild(div);
    });
    list.classList.add("show");
  }

  input.addEventListener("input", () => render(input.value));
  input.addEventListener("focus", () => { if (input.value) render(input.value); });
  input.addEventListener("blur", () => {
    setTimeout(() => list.classList.remove("show"), 150);
  });
}

function initAutocompletes() {
  const coloniaIndex = buildColoniaIndex();
  setupAutocomplete(
    "colonia", "ac-colonia", coloniaIndex,
    (m) => { if (m.ciudad && !val("ciudad")) setVal("ciudad", m.ciudad); },
    (q) => `Sin coincidencias para "${q}". Usa "+ Agregar nueva colonia" abajo.`
  );
  const ciudadIndex = CIUDADES_BASE.map(c => ({ label: c, ciudad: "" }));
  setupAutocomplete("ciudad", "ac-ciudad", ciudadIndex, null);
}

// ============================================================
// Modal: Agregar nueva colonia
// ============================================================
function openAddColoniaModal() {
  setVal("newColoniaNombre", val("colonia"));
  setVal("newColoniaCiudad", val("ciudad"));
  setVal("newColoniaEstado", "");
  document.getElementById("modalAddColonia").classList.add("show");
  setTimeout(() => document.getElementById("newColoniaNombre").focus(), 50);
}

function closeAddColoniaModal() {
  document.getElementById("modalAddColonia").classList.remove("show");
}

document.getElementById("btnAddColonia").addEventListener("click", openAddColoniaModal);
document.getElementById("btnCancelAddColonia").addEventListener("click", closeAddColoniaModal);
document.getElementById("modalAddColonia").addEventListener("click", (e) => {
  if (e.target.id === "modalAddColonia") closeAddColoniaModal();
});

document.getElementById("btnConfirmAddColonia").addEventListener("click", () => {
  const nombre = val("newColoniaNombre");
  const ciudad = val("newColoniaCiudad");
  const estado = val("newColoniaEstado");
  if (!nombre || !ciudad) {
    showToast("Falta el nombre o la ciudad de la colonia");
    return;
  }
  const nuevo = addColoniaExtra(nombre, ciudad, estado);
  setVal("colonia", nombre);
  setVal("ciudad", ciudad);
  closeAddColoniaModal();
  initAutocompletes(); // refresca el índice con la nueva colonia
  showToast(nuevo ? "Colonia agregada (pendiente de validación)" : "Esa colonia ya existía en el catálogo");
});

// ============================================================
// Mapa interactivo (Leaflet + OpenStreetMap) + link automático
// ============================================================
const DEFAULT_MAP_CENTER = [25.6866, -103.4936]; // Comarca Lagunera (Gómez Palacio / Torreón)

function initMap() {
  if (mapInstance) return;
  const mapEl = document.getElementById("propertyMap");
  if (!mapEl || typeof L === "undefined") return;

  mapInstance = L.map(mapEl, { attributionControl: true }).setView(DEFAULT_MAP_CENTER, 12);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "© OpenStreetMap",
  }).addTo(mapInstance);

  mapInstance.on("click", (e) => {
    setMarker(e.latlng.lat, e.latlng.lng);
  });
}

function setMarker(lat, lng) {
  mapCoords = { lat, lng };
  if (!mapMarker) {
    mapMarker = L.marker([lat, lng], { draggable: true }).addTo(mapInstance);
    mapMarker.on("dragend", () => {
      const pos = mapMarker.getLatLng();
      mapCoords = { lat: pos.lat, lng: pos.lng };
      updateMapLink();
    });
  } else {
    mapMarker.setLatLng([lat, lng]);
  }
  updateMapLink();
}

function updateMapLink() {
  const row = document.getElementById("mapLinkRow");
  const link = document.getElementById("mapLinkOut");
  if (!mapCoords) { row.style.display = "none"; return; }
  const url = `https://www.google.com/maps?q=${mapCoords.lat.toFixed(6)},${mapCoords.lng.toFixed(6)}`;
  link.href = url;
  link.textContent = url;
  row.style.display = "flex";
}

document.getElementById("btnLocateMe").addEventListener("click", () => {
  if (!navigator.geolocation) {
    showToast("Tu navegador no permite obtener ubicación");
    return;
  }
  showToast("Obteniendo tu ubicación…");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      mapInstance.setView([latitude, longitude], 16);
      setMarker(latitude, longitude);
      showToast("Ubicación encontrada");
    },
    () => showToast("No se pudo obtener tu ubicación"),
    { enableHighAccuracy: true, timeout: 8000 }
  );
});

// ============================================================
// Recolectar / Rellenar datos del formulario
// ============================================================
const FIELD_IDS = [
  "nombre_completo", "estado_civil", "telefono",
  "colonia", "calle_numero", "ciudad", "tipo_propiedad_otro",
  "mts_terreno", "mts_construccion", "pisos", "cuartos", "banos",
  "estacionamiento_cantidad",
  "otro_propiedad",
  "observaciones_estado",
  "anio_adquisicion", "saldo_aproximado", "tiempo_sin_pagar",
  "nss", "infonavit_password",
  "motivo_venta_otro",
];

function collectFormData() {
  const data = {};
  FIELD_IDS.forEach(id => { data[id] = val(id); });

  data.habita = segValues["habita"] || "";
  data.vitropiso = segValues["vitropiso"] || "";
  data.estacionamiento = segValues["estacionamiento"] || "";
  data.patio = segValues["patio"] || "";
  data.jardin = segValues["jardin"] || "";
  data.agua_adeudo = segValues["agua_adeudo"] || "";
  data.luz_adeudo = segValues["luz_adeudo"] || "";
  data.predial_adeudo = segValues["predial_adeudo"] || "";
  data.infonavit_acceso = segValues["infonavit_acceso"] || "";

  data.tipo_propiedad = getChipGroupValue('[data-group="tipo_propiedad"]', "single");
  data.caracteristicas = getChipGroupValue('[data-group="caracteristicas"]', "multi");
  data.escrituras = getChipGroupValue('[data-group="escrituras"]', "single");
  data.estado_vivienda = getChipGroupValue('[data-group="estado_vivienda"]', "single");
  data.motivo_venta = getChipGroupValue('[data-group="motivo_venta"]', "single");

  data.ubicacion_lat = mapCoords ? mapCoords.lat.toFixed(6) : "";
  data.ubicacion_lng = mapCoords ? mapCoords.lng.toFixed(6) : "";
  data.ubicacion_link = mapCoords
    ? `https://www.google.com/maps?q=${mapCoords.lat.toFixed(6)},${mapCoords.lng.toFixed(6)}`
    : "";

  return data;
}

function fillFormFromData(data) {
  FIELD_IDS.forEach(id => setVal(id, data[id] || ""));
  setSeg("habita", data.habita || "");
  setSeg("vitropiso", data.vitropiso || "");
  setSeg("estacionamiento", data.estacionamiento || "");
  setSeg("patio", data.patio || "");
  setSeg("jardin", data.jardin || "");
  setSeg("agua_adeudo", data.agua_adeudo || "");
  setSeg("luz_adeudo", data.luz_adeudo || "");
  setSeg("predial_adeudo", data.predial_adeudo || "");
  setSeg("infonavit_acceso", data.infonavit_acceso || "");

  setChipGroupValue('[data-group="tipo_propiedad"]', "single", data.tipo_propiedad || "");
  setChipGroupValue('[data-group="caracteristicas"]', "multi", data.caracteristicas || []);
  setChipGroupValue('[data-group="escrituras"]', "single", data.escrituras || "");
  setChipGroupValue('[data-group="estado_vivienda"]', "single", data.estado_vivienda || "");
  setChipGroupValue('[data-group="motivo_venta"]', "single", data.motivo_venta || "");

  if (data.ubicacion_lat && data.ubicacion_lng && mapInstance) {
    const lat = Number(data.ubicacion_lat), lng = Number(data.ubicacion_lng);
    mapInstance.setView([lat, lng], 16);
    setMarker(lat, lng);
  } else {
    mapCoords = null;
    if (mapMarker) { mapInstance.removeLayer(mapMarker); mapMarker = null; }
    updateMapLink();
  }
}

function resetForm() {
  currentClientId = null;
  document.getElementById("leadForm").reset();
  Object.keys(segValues).forEach(g => setSeg(g, ""));
  document.querySelectorAll('.chip-group input').forEach(i => i.checked = false);
  FIELD_IDS.forEach(id => setVal(id, ""));
  document.getElementById("estacionamiento_cantidad").disabled = true;
  mapCoords = null;
  if (mapMarker && mapInstance) { mapInstance.removeLayer(mapMarker); mapMarker = null; }
  if (mapInstance) mapInstance.setView(DEFAULT_MAP_CENTER, 12);
  updateMapLink();
}

// ============================================================
// Guardar ficha (local) + intentar respaldo en Drive
// ============================================================
function saveCurrentClient() {
  const nombre = val("nombre_completo");
  if (!nombre) {
    showToast("Falta el nombre del propietario");
    document.getElementById("nombre_completo").focus();
    return null;
  }
  const colonia = val("colonia");
  if (colonia) addColoniaExtra(colonia, val("ciudad"));

  const data = collectFormData();
  const now = new Date().toISOString();

  let record;
  if (currentClientId) {
    record = clientes.find(c => c.id === currentClientId);
    if (record) {
      record.data = data;
      record.updatedAt = now;
      record.synced = false;
    }
  }
  if (!record) {
    record = { id: uid(), createdAt: now, updatedAt: now, synced: false, data };
    clientes.push(record);
    currentClientId = record.id;
  }
  persistClientes();
  showToast("Captación guardada en el teléfono");

  // Respaldo automático a Drive si ya está conectado
  if (getDriveToken()) {
    syncDatabaseToDrive().catch(() => {
      showToast("No se pudo sincronizar con Drive (revisa tu conexión)");
    });
  }
  return record;
}

document.getElementById("btnSaveDraft").addEventListener("click", saveCurrentClient);

document.getElementById("btnClearForm").addEventListener("click", () => {
  if (confirm("¿Limpiar el formulario actual? Si no lo has guardado, se perderá.")) {
    resetForm();
  }
});

// ============================================================
// LISTA DE CLIENTES
// ============================================================
function renderClientList(filter = "") {
  const container = document.getElementById("clientList");
  document.getElementById("listCount").textContent =
    `${clientes.length} captación${clientes.length === 1 ? "" : "es"} guardada${clientes.length === 1 ? "" : "s"}`;

  let list = [...clientes].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  if (filter) {
    const f = filter.toLowerCase();
    list = list.filter(c =>
      (c.data.nombre_completo || "").toLowerCase().includes(f) ||
      (c.data.colonia || "").toLowerCase().includes(f)
    );
  }

  if (list.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="glyph">DATAK</div>
      <p>${clientes.length === 0 ? "Aún no hay captaciones guardadas.<br>Llena el formulario y presiona Guardar." : "Sin resultados para esa búsqueda."}</p></div>`;
    return;
  }

  container.innerHTML = "";
  list.forEach(c => {
    const card = document.createElement("div");
    card.className = "client-card";
    const fecha = new Date(c.updatedAt).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
    card.innerHTML = `
      <div class="info">
        <div class="name">${escapeHtml(c.data.nombre_completo || "(Sin nombre)")}</div>
        <div class="meta">${escapeHtml(c.data.colonia || "Sin colonia")} · ${fecha}</div>
      </div>
      <span class="status-dot ${c.synced ? "synced" : "pending"}" title="${c.synced ? "Sincronizado" : "Pendiente de sincronizar"}"></span>
    `;
    card.addEventListener("click", () => openClient(c.id));
    container.appendChild(card);
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function openClient(id) {
  const record = clientes.find(c => c.id === id);
  if (!record) return;
  currentClientId = id;
  switchView("form");
  setTimeout(() => fillFormFromData(record.data), 60);
  showToast(`Captación de ${record.data.nombre_completo || "cliente"} cargada`);
}

document.getElementById("searchClients").addEventListener("input", (e) => {
  renderClientList(e.target.value);
});

// ============================================================
// EXPORTAR A EXCEL (ficha individual y base de datos)
// ============================================================
const EXCEL_COLUMNS = [
  ["createdAt", "Fecha de registro"],
  ["nombre_completo", "Nombre completo"],
  ["estado_civil", "Estado civil"],
  ["telefono", "Teléfono"],
  ["habita", "¿Habita la vivienda?"],
  ["colonia", "Colonia"],
  ["calle_numero", "Calle y número"],
  ["ciudad", "Ciudad"],
  ["ubicacion_link", "Ubicación (mapa)"],
  ["tipo_propiedad", "Tipo de propiedad"],
  ["tipo_propiedad_otro", "Tipo de propiedad (otro)"],
  ["mts_terreno", "Mts de terreno"],
  ["mts_construccion", "Mts de construcción"],
  ["pisos", "Pisos"],
  ["cuartos", "Cuartos"],
  ["banos", "Baños"],
  ["vitropiso", "Vitropiso"],
  ["estacionamiento", "Estacionamiento"],
  ["estacionamiento_cantidad", "Cantidad de autos"],
  ["patio", "Patio"],
  ["jardin", "Jardín"],
  ["caracteristicas", "Características adicionales"],
  ["escrituras", "Escrituras"],
  ["otro_propiedad", "Otro (propiedad)"],
  ["estado_vivienda", "Estado de la vivienda"],
  ["observaciones_estado", "Observaciones"],
  ["anio_adquisicion", "Año de adquisición"],
  ["saldo_aproximado", "Saldo aproximado"],
  ["tiempo_sin_pagar", "Tiempo sin pagar crédito"],
  ["agua_adeudo", "¿Adeudo de agua?"],
  ["luz_adeudo", "¿Adeudo de luz?"],
  ["predial_adeudo", "¿Adeudo de predial?"],
  ["infonavit_acceso", "¿Acceso a Mi Cuenta Infonavit?"],
  ["nss", "Número de Seguro Social"],
  ["infonavit_password", "Contraseña Infonavit"],
  ["motivo_venta", "Motivo de venta"],
  ["motivo_venta_otro", "Motivo de venta (otro)"],
];

function recordToRow(record) {
  const row = {};
  EXCEL_COLUMNS.forEach(([key, label]) => {
    let v = key === "createdAt"
      ? new Date(record.createdAt).toLocaleString("es-MX")
      : record.data[key];
    if (Array.isArray(v)) v = v.join(", ");
    row[label] = v != null ? v : "";
  });
  return row;
}

function buildWorkbookFromRecords(records) {
  const rows = records.map(recordToRow);
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = EXCEL_COLUMNS.map(([key]) => ({
    wch: ["nombre_completo", "observaciones_estado", "otro_propiedad", "ubicacion_link"].includes(key) ? 28 : 16
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Base de datos");
  return wb;
}

function downloadWorkbook(wb, filename) {
  XLSX.writeFile(wb, filename);
}

document.getElementById("btnExportAllExcel").addEventListener("click", () => {
  if (clientes.length === 0) {
    showToast("No hay captaciones guardadas todavía");
    return;
  }
  const wb = buildWorkbookFromRecords(clientes);
  downloadWorkbook(wb, `DATAK_Base_de_Datos_${dateStamp()}.xlsx`);
  showToast("Base de datos exportada");
});

document.getElementById("btnExportClientExcel").addEventListener("click", () => {
  const data = collectFormData();
  if (!data.nombre_completo) {
    showToast("Falta el nombre del propietario");
    return;
  }
  const fakeRecord = { createdAt: new Date().toISOString(), data };
  const wb = buildWorkbookFromRecords([fakeRecord]);
  const safeName = (data.nombre_completo || "cliente")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9 ]/g, "").trim().replace(/\s+/g, "_");
  downloadWorkbook(wb, `DATAK_Ficha_${safeName}_${dateStamp()}.xlsx`);
  showToast("Excel de la ficha generado");
});

document.getElementById("btnExportBackupJSON").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(clientes, null, 2)], { type: "application/json" });
  triggerDownload(blob, `DATAK_Respaldo_${dateStamp()}.json`);
  showToast("Respaldo .json descargado");
});

function dateStamp() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}_${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ============================================================
// EXPORTAR A WORD (ficha individual rellenada, formato imprimible)
// ============================================================
async function exportClientToWord() {
  const data = collectFormData();
  if (!data.nombre_completo) {
    showToast("Falta el nombre del propietario");
    return;
  }
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
          WidthType, ShadingType, AlignmentType, ExternalHyperlink } = docx;

  const SAND = "E8D8B5";

  function sectionHeaderRow(num, title) {
    return new TableRow({
      children: [new TableCell({
        columnSpan: 4,
        shading: { fill: "0D1B2A", type: ShadingType.CLEAR, color: "auto" },
        children: [new Paragraph({
          children: [
            new TextRun({ text: `${num}  `, bold: true, color: "D4A017" }),
            new TextRun({ text: title.toUpperCase(), bold: true, color: "F7F4EE" }),
          ]
        })],
      })],
    });
  }

  function labelRow(label, value, span = 3) {
    return new TableRow({
      children: [
        new TableCell({
          width: { size: 28, type: WidthType.PERCENTAGE },
          shading: { fill: SAND, type: ShadingType.CLEAR, color: "auto" },
          children: [new Paragraph({ children: [new TextRun({ text: label, bold: true, size: 18 })] })],
        }),
        new TableCell({
          columnSpan: span,
          children: [new Paragraph({ children: [new TextRun({ text: value || "—", size: 20 })] })],
        }),
      ],
    });
  }

  function linkRow(label, url, span = 3) {
    if (!url) return labelRow(label, "—", span);
    return new TableRow({
      children: [
        new TableCell({
          width: { size: 28, type: WidthType.PERCENTAGE },
          shading: { fill: SAND, type: ShadingType.CLEAR, color: "auto" },
          children: [new Paragraph({ children: [new TextRun({ text: label, bold: true, size: 18 })] })],
        }),
        new TableCell({
          columnSpan: span,
          children: [new Paragraph({
            children: [new ExternalHyperlink({
              link: url,
              children: [new TextRun({ text: url, size: 18, color: "0D1B2A", underline: {} })],
            })],
          })],
        }),
      ],
    });
  }

  const caracteristicas = (data.caracteristicas || []).join(", ") || "Ninguna";

  const rows = [];
  rows.push(sectionHeaderRow(1, "Datos del propietario"));
  rows.push(labelRow("Nombre completo", data.nombre_completo));
  rows.push(labelRow("Estado civil", data.estado_civil));
  rows.push(labelRow("Teléfono", data.telefono));
  rows.push(labelRow("¿Habita la vivienda?", data.habita));

  rows.push(sectionHeaderRow(2, "Datos de la propiedad"));
  rows.push(labelRow("Colonia", data.colonia));
  rows.push(labelRow("Calle y número", data.calle_numero));
  rows.push(labelRow("Ciudad", data.ciudad));
  rows.push(linkRow("Ubicación en mapa", data.ubicacion_link));
  rows.push(labelRow("Tipo de propiedad", (data.tipo_propiedad || "—") + (data.tipo_propiedad_otro ? ` (${data.tipo_propiedad_otro})` : "")));
  rows.push(labelRow("Mts terreno / construcción", `${data.mts_terreno || "—"} m² / ${data.mts_construccion || "—"} m²`));
  rows.push(labelRow("Pisos / Cuartos / Baños", `${data.pisos || "—"} / ${data.cuartos || "—"} / ${data.banos || "—"}`));
  rows.push(labelRow("Vitropiso", data.vitropiso));
  rows.push(labelRow("Estacionamiento", data.estacionamiento === "Sí" ? `Sí (${data.estacionamiento_cantidad || "—"} autos)` : "No"));
  rows.push(labelRow("Patio / Jardín", `${data.patio || "—"} / ${data.jardin || "—"}`));
  rows.push(labelRow("Características adicionales", caracteristicas));
  rows.push(labelRow("Escrituras", data.escrituras));
  rows.push(labelRow("Otro (observaciones)", data.otro_propiedad));

  rows.push(sectionHeaderRow(3, "Estado de la vivienda"));
  rows.push(labelRow("Estado actual", data.estado_vivienda));
  rows.push(labelRow("Observaciones", data.observaciones_estado));

  rows.push(sectionHeaderRow(4, "Información Infonavit"));
  rows.push(labelRow("Año de adquisición", data.anio_adquisicion));
  rows.push(labelRow("Saldo aproximado", data.saldo_aproximado ? `$${Number(data.saldo_aproximado).toLocaleString("es-MX")}` : "—"));
  rows.push(labelRow("Tiempo sin pagar crédito", data.tiempo_sin_pagar));
  rows.push(labelRow("Adeudo de agua", data.agua_adeudo || "—"));
  rows.push(labelRow("Adeudo de luz", data.luz_adeudo || "—"));
  rows.push(labelRow("Adeudo de predial", data.predial_adeudo || "—"));
  rows.push(labelRow("Acceso a Mi Cuenta Infonavit", data.infonavit_acceso));
  rows.push(labelRow("Número de Seguro Social", data.nss));
  rows.push(labelRow("Contraseña Infonavit", data.infonavit_password));

  rows.push(sectionHeaderRow(5, "Evaluación comercial"));
  rows.push(labelRow("Motivo de venta", (data.motivo_venta || "—") + (data.motivo_venta_otro ? ` (${data.motivo_venta_otro})` : "")));

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
  });

  const doc = new Document({
    sections: [{
      properties: {},
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: "DATAK INMOBILIARIA", bold: true, size: 32, color: "0D1B2A" })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 200 },
          children: [new TextRun({ text: "Ficha de Captación — Comarca Lagunera", italics: true, size: 20, color: "3F5066" })],
        }),
        table,
        new Paragraph({
          spacing: { before: 200 },
          children: [new TextRun({ text: `Generado el ${new Date().toLocaleString("es-MX")}`, size: 16, color: "666666" })],
        }),
      ],
    }],
  });

  const blob = await Packer.toBlob(doc);
  const safeName = (data.nombre_completo || "cliente")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9 ]/g, "").trim().replace(/\s+/g, "_");
  triggerDownload(blob, `DATAK_Ficha_${safeName}_${dateStamp()}.docx`);
  showToast("Documento Word generado");
}

document.getElementById("btnExportClient").addEventListener("click", () => {
  exportClientToWord().catch(err => {
    console.error(err);
    showToast("Ocurrió un error generando el Word");
  });
});

// ============================================================
// AJUSTES — borrar datos, contadores
// ============================================================
function renderSettings() {
  const pendientes = pendientesColoniasCount();
  document.getElementById("colCount").textContent =
    `${totalColoniasCount()} colonias en el catálogo` +
    (pendientes > 0 ? ` (${pendientes} pendientes de validación).` : ".");
  refreshDriveStatusUI();
}

document.getElementById("btnWipe").addEventListener("click", () => {
  if (confirm("Esto eliminará TODAS las captaciones guardadas en este teléfono. ¿Continuar?")) {
    clientes = [];
    persistClientes();
    renderSettings();
    showToast("Datos borrados");
  }
});

// ============================================================
// GOOGLE DRIVE — respaldo automático de la base de datos
// ============================================================
const GOOGLE_CLIENT_ID = ""; // <-- Completar con tu Client ID de Google Cloud
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

function getDriveToken() {
  const raw = localStorage.getItem(DRIVE_TOKEN_KEY);
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    if (obj.expiresAt && Date.now() > obj.expiresAt) return null;
    return obj.token;
  } catch (e) { return null; }
}

function setDriveToken(token, expiresInSec) {
  localStorage.setItem(DRIVE_TOKEN_KEY, JSON.stringify({
    token, expiresAt: Date.now() + (expiresInSec || 3000) * 1000
  }));
}

function refreshDriveStatusUI() {
  const dot = document.getElementById("driveStatus");
  const text = document.getElementById("driveStatusText");
  if (getDriveToken()) {
    dot.classList.add("connected");
    text.textContent = "Conectado a Google Drive";
  } else {
    dot.classList.remove("connected");
    text.textContent = "No conectado";
  }
}

document.getElementById("btnDriveConnect").addEventListener("click", () => {
  if (!GOOGLE_CLIENT_ID) {
    alert(
      "Para activar el respaldo en Google Drive falta un paso único de configuración:\n\n" +
      "1. Crear un proyecto gratuito en Google Cloud Console.\n" +
      "2. Generar un Client ID de OAuth (tipo 'Web').\n" +
      "3. Pegar ese Client ID en el archivo app.js (variable GOOGLE_CLIENT_ID).\n\n" +
      "Esto lo hace una sola vez quien administre la app. Mientras tanto, puedes seguir " +
      "usando 'Descargar base de datos (Excel)' para respaldar manualmente."
    );
    return;
  }
  requestDriveToken();
});

function requestDriveToken() {
  if (!window.google || !window.google.accounts) {
    showToast("Cargando autenticación de Google…");
    return;
  }
  const client = google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: DRIVE_SCOPE,
    callback: (resp) => {
      if (resp.access_token) {
        setDriveToken(resp.access_token, resp.expires_in);
        refreshDriveStatusUI();
        showToast("Google Drive conectado");
        syncDatabaseToDrive();
      }
    },
  });
  client.requestAccessToken();
}

async function syncDatabaseToDrive() {
  const token = getDriveToken();
  if (!token || clientes.length === 0) return;

  const wb = buildWorkbookFromRecords(clientes);
  const wbBinary = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const blob = new Blob([wbBinary], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });

  const fileId = localStorage.getItem(DRIVE_FILEID_KEY);
  const metadata = {
    name: "DATAK_Base_de_Datos.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };

  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(fileId ? {} : metadata)], { type: "application/json" }));
  form.append("file", blob);

  const url = fileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;

  const res = await fetch(url, {
    method: fileId ? "PATCH" : "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (!res.ok) throw new Error("Drive upload failed: " + res.status);
  const json = await res.json();
  if (json.id) localStorage.setItem(DRIVE_FILEID_KEY, json.id);

  clientes.forEach(c => c.synced = true);
  persistClientes();
  showToast("Base de datos sincronizada con Drive");
}

// ============================================================
// Inicialización
// ============================================================
function init() {
  loadClientes();
  initAutocompletes();
  document.getElementById("estacionamiento_cantidad").disabled = true;
  initMap();
  refreshDriveStatusUI();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  }
}

document.addEventListener("DOMContentLoaded", init);
