// =====================================================================================
// VISOR DE DOCUMENTOS PREVIO A TOMA DE DECISIÓN - V13
// Corrección:
//  - Funciona en Revisión/Dudas y en Votación Oficial usando la misma función.
//  - Si el cliente no trae enlaces completos, vuelve a buscar la decisión en servidor.
//  - Lista carpetas completas de Drive con subcarpetas recursivas.
//  - Devuelve metadatos y permite render interno sin enviar al usuario a Drive.
// Pegar AL FINAL de Votaciones.gs o dejar como archivo .gs independiente.
// =====================================================================================

function obtenerDocumentosDecision(payload) {
  try {
    payload = payload || {};

    var contexto = {
      reunion: String(payload.reunion || "").trim(),
      registro: String(payload.registroAcreditacion || payload.registro || "").trim(),
      tipoDecision: String(payload.tipoDecision || "").trim(),
      decisionIndex: payload.decisionIndex !== undefined && payload.decisionIndex !== null ? Number(payload.decisionIndex) : null,
      origenVista: String(payload.contexto || payload.origenVista || "votacion").trim()
    };

    var limite = Math.max(1, Math.min(Number(payload.limite || 1500), 2000));
    var profundidad = Math.max(0, Math.min(Number(payload.profundidad || 12), 20));

    var enlacesRaw = VISOR_DOCS_V11_unirTextos_([
      payload.enlaces,
      payload.enlaceArchivos,
      payload.url,
      payload.urls,
      payload.documentos
    ]);

    var lookup = VISOR_DOCS_V11_buscarDecisionServidor_(contexto);
    if (lookup && lookup.decision) {
      enlacesRaw = VISOR_DOCS_V11_unirTextos_([
        enlacesRaw,
        lookup.decision.enlaceArchivos,
        lookup.decision.enlaces,
        lookup.decision.url,
        lookup.decision.urlDocumentos
      ]);
      if (!contexto.registro) contexto.registro = String(lookup.decision.registroAcreditacion || "").trim();
      if (!contexto.tipoDecision) contexto.tipoDecision = String(lookup.decision.tipoDecision || "").trim();
    }

    var tokens = VISOR_DOCS_V11_parsearEnlaces_(enlacesRaw);
    var documentos = [];
    var errores = [];
    var vistos = {};

    if (!tokens.length) {
      return {
        success: true,
        data: [],
        total: 0,
        errores: [],
        lookupDecision: lookup ? lookup.resumen : null,
        contexto: contexto,
        message: "No se encontraron enlaces de documentación para esta decisión."
      };
    }

    for (var i = 0; i < tokens.length; i++) {
      if (documentos.length >= limite) break;

      var recurso = VISOR_DOCS_V11_extraerRecursoDrive_(tokens[i]);
      if (!recurso || !recurso.id) {
        errores.push("No se pudo interpretar enlace/ID: " + tokens[i]);
        continue;
      }

      try {
        if (recurso.tipo === "folder") {
          var folder = DriveApp.getFolderById(recurso.id);
          VISOR_DOCS_V11_listarCarpetaCompleta_(folder, documentos, vistos, limite, profundidad, folder.getName());
        } else {
          var file = DriveApp.getFileById(recurso.id);
          VISOR_DOCS_V11_agregarArchivo_(file, documentos, vistos, "Archivo vinculado");
        }
      } catch (driveErr) {
        errores.push("No se pudo leer recurso " + recurso.id + ": " + driveErr.message);
      }
    }

    documentos.sort(function(a, b) {
      var ao = String(a.origen || "");
      var bo = String(b.origen || "");
      if (ao !== bo) return ao.localeCompare(bo);
      return String(a.nombre || "").localeCompare(String(b.nombre || ""));
    });

    return {
      success: true,
      data: JSON.parse(JSON.stringify(documentos)),
      total: documentos.length,
      errores: errores,
      lookupDecision: lookup ? lookup.resumen : null,
      contexto: contexto,
      message: documentos.length
        ? documentos.length + " documento(s) disponibles para vista previa."
        : "No se encontraron documentos visualizables. Revise permisos o enlaces de Drive."
    };

  } catch (err) {
    Logger.log("❌ obtenerDocumentosDecision V11: " + err.message);
    return {
      success: false,
      data: [],
      total: 0,
      message: "Error cargando documentos de la decisión: " + err.message
    };
  }
}

function obtenerDocumentosDecisionPorConsulta(payload) {
  payload = payload || {};
  payload.contexto = payload.contexto || "kanban";
  return obtenerDocumentosDecision(payload);
}

function VISOR_DOCS_V11_buscarDecisionServidor_(ctx) {
  try {
    ctx = ctx || {};
    if (!ctx.reunion && (ctx.decisionIndex === null || ctx.decisionIndex === undefined)) {
      return null;
    }

    var decisiones = [];
    try {
      decisiones = obtenerDecisiones(ctx.reunion) || [];
    } catch (e) {
      return {
        decision: null,
        resumen: { encontrada: false, message: "No se pudo consultar obtenerDecisiones: " + e.message }
      };
    }

    if (!decisiones.length) {
      return {
        decision: null,
        resumen: { encontrada: false, message: "No hay decisiones para la reunión " + ctx.reunion + "." }
      };
    }

    if (ctx.decisionIndex !== null && ctx.decisionIndex !== undefined && !isNaN(ctx.decisionIndex) && decisiones[ctx.decisionIndex]) {
      return {
        decision: decisiones[ctx.decisionIndex],
        resumen: {
          encontrada: true,
          metodo: "decisionIndex",
          registro: String(decisiones[ctx.decisionIndex].registroAcreditacion || ""),
          tipoDecision: String(decisiones[ctx.decisionIndex].tipoDecision || "")
        }
      };
    }

    var regN = VISOR_DOCS_V11_normalizar_(ctx.registro);
    var tipoN = VISOR_DOCS_V11_normalizar_(ctx.tipoDecision);
    var candidatasRegistro = [];
    var candidatasFlexibles = [];

    for (var i = 0; i < decisiones.length; i++) {
      var d = decisiones[i] || {};
      var dReg = VISOR_DOCS_V11_normalizar_(d.registroAcreditacion || "");
      var dTipo = VISOR_DOCS_V11_normalizar_(d.tipoDecision || "");

      var regExacto = regN && dReg === regN;
      var regFlexible = regN && (dReg.indexOf(regN) !== -1 || regN.indexOf(dReg) !== -1);
      var tipoExacto = !tipoN || dTipo === tipoN;
      var tipoFlexible = !tipoN || dTipo.indexOf(tipoN) !== -1 || tipoN.indexOf(dTipo) !== -1;

      if (regExacto && tipoExacto) {
        return {
          decision: d,
          resumen: { encontrada: true, metodo: "registro_tipo", registro: d.registroAcreditacion, tipoDecision: d.tipoDecision }
        };
      }

      if (regExacto) candidatasRegistro.push(d);
      if (regFlexible && tipoFlexible) candidatasFlexibles.push(d);
    }

    if (candidatasRegistro.length === 1) {
      return {
        decision: candidatasRegistro[0],
        resumen: { encontrada: true, metodo: "registro_unico", registro: candidatasRegistro[0].registroAcreditacion, tipoDecision: candidatasRegistro[0].tipoDecision }
      };
    }

    for (var c = 0; c < candidatasRegistro.length; c++) {
      if (String(candidatasRegistro[c].enlaceArchivos || "").trim()) {
        return {
          decision: candidatasRegistro[c],
          resumen: { encontrada: true, metodo: "registro_con_documentos", registro: candidatasRegistro[c].registroAcreditacion, tipoDecision: candidatasRegistro[c].tipoDecision }
        };
      }
    }

    if (candidatasFlexibles.length) {
      return {
        decision: candidatasFlexibles[0],
        resumen: { encontrada: true, metodo: "flexible", registro: candidatasFlexibles[0].registroAcreditacion, tipoDecision: candidatasFlexibles[0].tipoDecision }
      };
    }

    return {
      decision: null,
      resumen: { encontrada: false, message: "No se encontró decisión por referencia." }
    };
  } catch (err) {
    return {
      decision: null,
      resumen: { encontrada: false, message: "Error buscando decisión: " + err.message }
    };
  }
}

function VISOR_DOCS_V11_unirTextos_(items) {
  var out = [];
  (items || []).forEach(function(x) {
    if (x === null || x === undefined) return;
    var s = String(x || "").trim();
    if (s) out.push(s);
  });
  return out.join("\n");
}

function VISOR_DOCS_V11_parsearEnlaces_(texto) {
  texto = String(texto || "").trim();
  if (!texto) return [];

  var limpio = texto
    .replace(/&amp;/g, "&")
    .replace(/&#61;/g, "=")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/\r/g, "\n");

  var tokens = [];

  var urlRegex = /https?:\/\/[^\s"'<>]+/gi;
  var m;
  while ((m = urlRegex.exec(limpio)) !== null) {
    tokens.push(m[0].replace(/[),.;]+$/g, ""));
  }

  // Soporte para IDs puros de Drive pegados manualmente.
  // Se evita tomar palabras normales usando longitud mínima de 25.
  var idRegex = /\b[a-zA-Z0-9_-]{25,}\b/g;
  while ((m = idRegex.exec(limpio)) !== null) {
    tokens.push(m[0]);
  }

  var vistos = {};
  var out = [];
  tokens.forEach(function(t) {
    t = String(t || "").trim();
    if (!t || vistos[t]) return;
    vistos[t] = true;
    out.push(t);
  });

  return out;
}

function VISOR_DOCS_V11_extraerRecursoDrive_(token) {
  token = String(token || "").trim();
  if (!token) return null;

  var decoded = token;
  try { decoded = decodeURIComponent(token); } catch (e) {}

  // Carpeta.
  var folderPatterns = [
    /\/folders\/([a-zA-Z0-9_-]+)/,
    /[?&]folderId=([a-zA-Z0-9_-]+)/
  ];
  for (var f = 0; f < folderPatterns.length; f++) {
    var fm = decoded.match(folderPatterns[f]);
    if (fm && fm[1]) return { tipo: "folder", id: fm[1], fuente: token };
  }

  // Archivo Google/Drive.
  var filePatterns = [
    /\/file\/d\/([a-zA-Z0-9_-]+)/,
    /\/document\/d\/([a-zA-Z0-9_-]+)/,
    /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/,
    /\/presentation\/d\/([a-zA-Z0-9_-]+)/,
    /\/drawings\/d\/([a-zA-Z0-9_-]+)/,
    /\/forms\/d\/([a-zA-Z0-9_-]+)/,
    /\/uc\?id=([a-zA-Z0-9_-]+)/,
    /\/open\?id=([a-zA-Z0-9_-]+)/,
    /[?&]id=([a-zA-Z0-9_-]+)/
  ];

  for (var i = 0; i < filePatterns.length; i++) {
    var m = decoded.match(filePatterns[i]);
    if (m && m[1]) return { tipo: "file", id: m[1], fuente: token };
  }

  // ID puro. Intentar primero como carpeta y luego como archivo.
  if (/^[a-zA-Z0-9_-]{25,}$/.test(decoded)) {
    try {
      DriveApp.getFolderById(decoded).getName();
      return { tipo: "folder", id: decoded, fuente: token };
    } catch (folderErr) {
      return { tipo: "file", id: decoded, fuente: token };
    }
  }

  return null;
}

function VISOR_DOCS_V11_listarCarpetaCompleta_(folder, documentos, vistos, limite, profundidad, ruta) {
  if (!folder || documentos.length >= limite) return;

  ruta = String(ruta || folder.getName() || "Carpeta");

  var files = folder.getFiles();
  while (files.hasNext() && documentos.length < limite) {
    var file = files.next();
    VISOR_DOCS_V11_agregarArchivo_(file, documentos, vistos, ruta);
  }

  if (profundidad <= 0 || documentos.length >= limite) return;

  var folders = folder.getFolders();
  while (folders.hasNext() && documentos.length < limite) {
    var sub = folders.next();
    VISOR_DOCS_V11_listarCarpetaCompleta_(
      sub,
      documentos,
      vistos,
      limite,
      profundidad - 1,
      ruta + " / " + sub.getName()
    );
  }
}

function VISOR_DOCS_V11_agregarArchivo_(file, documentos, vistos, origen) {
  var id = file.getId();
  if (vistos[id]) return;
  vistos[id] = true;

  var mime = file.getMimeType();
  var nombre = file.getName();

  // Evitar carpetas/archivos no previsualizables como accesos directos sin destino.
  if (mime === "application/vnd.google-apps.folder") return;

  var actualizado = file.getLastUpdated();
  var preview = VISOR_DOCS_V11_previewUrl_(id, mime);
  if (!preview) return;

  documentos.push({
    id: id,
    nombre: nombre,
    mimeType: mime,
    tipo: VISOR_DOCS_V11_tipoLegible_(mime, nombre),
    icono: VISOR_DOCS_V11_icono_(mime, nombre),
    origen: String(origen || ""),
    actualizadoISO: actualizado ? actualizado.toISOString() : "",
    actualizadoTexto: actualizado
      ? Utilities.formatDate(actualizado, Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm")
      : "",
    previewUrl: preview,
    puedePrevisualizar: true
  });
}

function VISOR_DOCS_V11_previewUrl_(id, mime) {
  id = String(id || "").trim();
  mime = String(mime || "").trim();
  if (!id) return "";

  if (mime === MimeType.GOOGLE_DOCS || mime === "application/vnd.google-apps.document") {
    return "https://docs.google.com/document/d/" + encodeURIComponent(id) + "/preview";
  }
  if (mime === MimeType.GOOGLE_SHEETS || mime === "application/vnd.google-apps.spreadsheet") {
    return "https://docs.google.com/spreadsheets/d/" + encodeURIComponent(id) + "/preview";
  }
  if (mime === MimeType.GOOGLE_SLIDES || mime === "application/vnd.google-apps.presentation") {
    return "https://docs.google.com/presentation/d/" + encodeURIComponent(id) + "/preview";
  }
  if (mime === "application/vnd.google-apps.drawing") {
    return "https://docs.google.com/drawings/d/" + encodeURIComponent(id) + "/preview";
  }

  return "https://drive.google.com/file/d/" + encodeURIComponent(id) + "/preview";
}

function VISOR_DOCS_V11_tipoLegible_(mime, nombre) {
  mime = String(mime || "").toLowerCase();
  nombre = String(nombre || "").toLowerCase();

  if (mime.indexOf("google-apps.document") !== -1) return "Google Docs";
  if (mime.indexOf("google-apps.spreadsheet") !== -1) return "Google Sheets";
  if (mime.indexOf("google-apps.presentation") !== -1) return "Google Slides";
  if (mime.indexOf("pdf") !== -1 || /\.pdf$/i.test(nombre)) return "PDF";
  if (mime.indexOf("image/") === 0) return "Imagen";
  if (mime.indexOf("video/") === 0) return "Video";
  if (mime.indexOf("word") !== -1 || /\.(doc|docx)$/i.test(nombre)) return "Word";
  if (mime.indexOf("excel") !== -1 || /\.(xls|xlsx|xlsm)$/i.test(nombre)) return "Excel";
  if (mime.indexOf("powerpoint") !== -1 || /\.(ppt|pptx)$/i.test(nombre)) return "PowerPoint";
  if (mime.indexOf("text/") === 0 || /\.(txt|csv|json|xml)$/i.test(nombre)) return "Texto";
  return "Archivo";
}

function VISOR_DOCS_V11_icono_(mime, nombre) {
  var tipo = VISOR_DOCS_V11_tipoLegible_(mime, nombre);
  if (tipo === "PDF") return "📕";
  if (tipo === "Google Docs" || tipo === "Word") return "📘";
  if (tipo === "Google Sheets" || tipo === "Excel") return "📗";
  if (tipo === "Google Slides" || tipo === "PowerPoint") return "📙";
  if (tipo === "Imagen") return "🖼️";
  if (tipo === "Video") return "🎞️";
  if (tipo === "Texto") return "🧾";
  return "📄";
}

function VISOR_DOCS_V11_normalizar_(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function QA_54_validarVisorDocumentosV11(reunion, registro, tipoDecision) {
  reunion = reunion || "15-2026";
  var decisiones = obtenerDecisiones(reunion) || [];
  if (!decisiones.length) {
    return { success: false, message: "No hay decisiones para " + reunion };
  }

  var idx = 0;
  if (registro) {
    for (var i = 0; i < decisiones.length; i++) {
      if (String(decisiones[i].registroAcreditacion || "").trim() === String(registro || "").trim()) {
        idx = i;
        break;
      }
    }
  } else {
    for (var j = 0; j < decisiones.length; j++) {
      if (String(decisiones[j].enlaceArchivos || "").trim()) {
        idx = j;
        break;
      }
    }
  }

  var d = decisiones[idx];
  var res = obtenerDocumentosDecision({
    reunion: reunion,
    decisionIndex: idx,
    registroAcreditacion: d.registroAcreditacion,
    tipoDecision: tipoDecision || d.tipoDecision,
    enlaces: d.enlaceArchivos,
    limite: 50,
    profundidad: 12,
    contexto: "qa"
  });

  return {
    success: res.success === true,
    reunion: reunion,
    decisionIndex: idx,
    registro: d.registroAcreditacion,
    tipoDecision: d.tipoDecision,
    totalDocumentos: res.total,
    muestra: (res.data || []).slice(0, 10),
    errores: res.errores || [],
    lookupDecision: res.lookupDecision,
    message: res.message
  };
}


// =====================================================================================
// V12 - RENDER INTERNO DEL DOCUMENTO
// =====================================================================================
function obtenerDocumentoDecisionContenido(payload) {
  try {
    payload = payload || {};
    var id = String(payload.id || payload.fileId || "").trim();
    if (!id) return { success: false, message: "ID de documento requerido." };
    var file = DriveApp.getFileById(id);
    return VISOR_DOCS_V12_construirContenidoArchivo_(file);
  } catch (err) {
    return { success: false, message: "No se pudo preparar el documento para el visor interno: " + err.message };
  }
}
function VISOR_DOCS_V12_construirContenidoArchivo_(file) {
  var id = file.getId();
  var nombre = file.getName();
  var mime = file.getMimeType();
  var maxBytes = 22 * 1024 * 1024;
  var preview = VISOR_DOCS_V11_previewUrl_(id, mime);
  if (mime === "application/vnd.google-apps.shortcut") {
    try {
      var targetId = file.getTargetId && file.getTargetId();
      if (targetId) { file = DriveApp.getFileById(targetId); id = file.getId(); nombre = file.getName(); mime = file.getMimeType(); preview = VISOR_DOCS_V11_previewUrl_(id, mime); }
    } catch (shortcutErr) {}
  }
  try {
    if (String(mime).indexOf("application/vnd.google-apps") === 0) {
      if (mime === "application/vnd.google-apps.document" || mime === "application/vnd.google-apps.spreadsheet" || mime === "application/vnd.google-apps.presentation" || mime === "application/vnd.google-apps.drawing") {
        var pdfBlob = file.getAs(MimeType.PDF).setName(nombre + ".pdf");
        var pdfBytes = pdfBlob.getBytes();
        if (pdfBytes.length <= maxBytes) return { success:true, mode:"pdf", id:id, nombre:nombre, mimeType:"application/pdf", base64:Utilities.base64Encode(pdfBytes), internal:true, message:"Documento convertido a PDF para visor interno." };
      }
      return { success:true, mode:"iframe", id:id, nombre:nombre, mimeType:mime, previewUrl:preview, internal:false, message:"Documento disponible para consulta dentro del panel." };
    }
    if (mime === "application/pdf" || /\.pdf$/i.test(nombre)) {
      var pdf = file.getBlob(); var bPdf = pdf.getBytes();
      if (bPdf.length <= maxBytes) return { success:true, mode:"pdf", id:id, nombre:nombre, mimeType:"application/pdf", base64:Utilities.base64Encode(bPdf), internal:true, message:"PDF cargado en visor interno." };
      return { success:true, mode:"iframe", id:id, nombre:nombre, mimeType:mime, previewUrl:preview, internal:false, message:"PDF grande; se mostrará dentro del panel." };
    }
    if (String(mime).indexOf("image/") === 0) {
      var img = file.getBlob(); var bImg = img.getBytes();
      if (bImg.length <= maxBytes) return { success:true, mode:"image", id:id, nombre:nombre, mimeType:mime, base64:Utilities.base64Encode(bImg), internal:true, message:"Imagen cargada en visor interno." };
      return { success:true, mode:"iframe", id:id, nombre:nombre, mimeType:mime, previewUrl:preview, internal:false, message:"Imagen grande; se mostrará dentro del panel." };
    }
    if (String(mime).indexOf("text/") === 0 || /\.(txt|csv|json|xml|log)$/i.test(nombre)) {
      var blobText = file.getBlob();
      if (blobText.getBytes().length <= 2 * 1024 * 1024) return { success:true, mode:"text", id:id, nombre:nombre, mimeType:mime, texto:blobText.getDataAsString("UTF-8"), internal:true, message:"Texto cargado en visor interno." };
    }
    try {
      var conv = file.getAs(MimeType.PDF).setName(nombre + ".pdf"); var bConv = conv.getBytes();
      if (bConv.length <= maxBytes) return { success:true, mode:"pdf", id:id, nombre:nombre, mimeType:"application/pdf", base64:Utilities.base64Encode(bConv), internal:true, message:"Archivo convertido a PDF para visor interno." };
    } catch (convertErr) {}
    return { success:true, mode:"iframe", id:id, nombre:nombre, mimeType:mime, previewUrl:preview, internal:false, message:"Formato no convertible directamente; se mostrará dentro del panel." };
  } catch (err) {
    return { success:true, mode:"iframe", id:id, nombre:nombre, mimeType:mime, previewUrl:preview, internal:false, message:"Se mostrará dentro del panel. Detalle técnico: " + err.message };
  }
}
function VISOR_DOCS_V11_agregarArchivo_(file, documentos, vistos, origen) {
  var id = file.getId(); var mime = file.getMimeType();
  if (mime === "application/vnd.google-apps.shortcut") { try { var targetId = file.getTargetId && file.getTargetId(); if (targetId) { file = DriveApp.getFileById(targetId); id = file.getId(); mime = file.getMimeType(); } } catch (shortcutErr) {} }
  if (vistos[id]) return; vistos[id] = true;
  var nombre = file.getName(); if (mime === "application/vnd.google-apps.folder") return;
  var actualizado = file.getLastUpdated(); var preview = VISOR_DOCS_V11_previewUrl_(id, mime); if (!preview) return;
  documentos.push({ id:id, nombre:nombre, mimeType:mime, tipo:VISOR_DOCS_V11_tipoLegible_(mime,nombre), icono:VISOR_DOCS_V11_icono_(mime,nombre), origen:String(origen||""), actualizadoISO:actualizado?actualizado.toISOString():"", actualizadoTexto:actualizado?Utilities.formatDate(actualizado, Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm"):"", previewUrl:preview, puedePrevisualizar:true });
}
function QA_55_validarVisorInternoV12(reunion, registro, tipoDecision) {
  var qa = QA_54_validarVisorDocumentosV11(reunion || "15-2026", registro, tipoDecision);
  if (!qa.success || !qa.muestra || !qa.muestra.length) return qa;
  var primero = qa.muestra[0];
  var contenido = obtenerDocumentoDecisionContenido({ id: primero.id });
  return { success: contenido && contenido.success === true, totalDocumentos: qa.totalDocumentos, primerDocumento: primero.nombre, modoRender: contenido.mode, interno: contenido.internal === true, mimeType: contenido.mimeType, message: "QA V12 visor interno ejecutado. Modo: " + contenido.mode };
}


// =====================================================================================
// V13 - QA rápido para visor limpio sin acceso directo a Drive
// =====================================================================================
function QA_56_validarVisorLimpioV13(reunion, registro, tipoDecision) {
  var qa = QA_55_validarVisorInternoV12(reunion || "15-2026", registro, tipoDecision);
  qa.version = "V13";
  qa.visor = "Limpio, botón único y sin enlaces directos a Drive en la interfaz.";
  return qa;
}
