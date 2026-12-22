// =====================================================================================
// SISTEMA DE CHAT INTEGRADO OGA
//
// ARCHIVO: Chat.gs
// DESCRIPCIÓN:
//  - Módulo dedicado para mensajes y comunicaciones.
//  - Compatible con Forum_Dudas final:
//    Timestamp, Reunion, Registro_Acreditacion, TipoDecision, Usuario, Rol,
//    Mensaje, Tipo, Email, Estado, IP, Prioridad, Responsable, Fecha_Limite,
//    Respuesta, Ultima_Actualizacion, Comentario_Interno, Cerrado
//
// VERSIÓN: 3.0 - Compatible con Kanban + TipoDecision + Seguimiento
// =====================================================================================

// ===================== CONFIGURACIÓN DEL CHAT =====================

var CHAT_CONFIG = {
  get SPREADSHEET_ID() {
    return CONFIG.VOTACIONES;
  },

  CHAT_SHEET_NAME: "Forum_Dudas",

  HEADERS: [
    "Timestamp",
    "Reunion",
    "Registro_Acreditacion",
    "TipoDecision",
    "Usuario",
    "Rol",
    "Mensaje",
    "Tipo",
    "Email",
    "Estado",
    "IP",
    "Prioridad",
    "Responsable",
    "Fecha_Limite",
    "Respuesta",
    "Ultima_Actualizacion",
    "Comentario_Interno",
    "Cerrado"
  ]
};

// ===================== HELPERS INTERNOS =====================

function CHAT_getSS_() {
  return SpreadsheetApp.openById(CHAT_CONFIG.SPREADSHEET_ID);
}

function CHAT_getHeaders_(sheet) {
  if (!sheet || sheet.getLastColumn() < 1) return [];

  return sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getValues()[0]
    .map(function(h) {
      return String(h || "").trim();
    });
}

function CHAT_idx_(headers, name) {
  return headers.indexOf(name);
}

function CHAT_safe_(value) {
  return String(value == null ? "" : value).trim();
}

function CHAT_toIso_(value) {
  try {
    if (value instanceof Date && !isNaN(value.getTime())) {
      return value.toISOString();
    }

    if (value) {
      var parsed = new Date(value);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }
    }
  } catch (e) {}

  return "";
}

function CHAT_formatDate_(value) {
  try {
    var d = value instanceof Date ? value : new Date(value);

    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(
        d,
        Session.getScriptTimeZone(),
        "dd/MM/yyyy HH:mm:ss"
      );
    }
  } catch (e) {}

  return "Sin fecha";
}

function CHAT_defaultResponsable_() {
  return CONFIG.RESPONSABLE_SEGUIMIENTO_NOMBRE || "Estefani Ajuchan";
}

function CHAT_ensureForumDudasFinal_() {
  var ss = CHAT_getSS_();
  var sheet = ss.getSheetByName(CHAT_CONFIG.CHAT_SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(CHAT_CONFIG.CHAT_SHEET_NAME);
    sheet.appendRow(CHAT_CONFIG.HEADERS);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(CHAT_CONFIG.HEADERS);
  }

  var headers = CHAT_getHeaders_(sheet);

  CHAT_CONFIG.HEADERS.forEach(function(nombre) {
    var actuales = CHAT_getHeaders_(sheet);

    if (actuales.indexOf(nombre) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(nombre);
    }
  });

  SpreadsheetApp.flush();

  sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .setFontWeight("bold")
    .setBackground("#1E3A8A")
    .setFontColor("#FFFFFF");

  sheet.setFrozenRows(1);

  return sheet;
}

function CHAT_rowToMessage_(row, headers, rowNumber) {
  var idxTimestamp = CHAT_idx_(headers, "Timestamp");
  var idxReunion = CHAT_idx_(headers, "Reunion");
  var idxRegistro = CHAT_idx_(headers, "Registro_Acreditacion");
  var idxTipoDecision = CHAT_idx_(headers, "TipoDecision");
  var idxUsuario = CHAT_idx_(headers, "Usuario");
  var idxRol = CHAT_idx_(headers, "Rol");
  var idxMensaje = CHAT_idx_(headers, "Mensaje");
  var idxTipo = CHAT_idx_(headers, "Tipo");
  var idxEmail = CHAT_idx_(headers, "Email");
  var idxEstado = CHAT_idx_(headers, "Estado");
  var idxIP = CHAT_idx_(headers, "IP");
  var idxPrioridad = CHAT_idx_(headers, "Prioridad");
  var idxResponsable = CHAT_idx_(headers, "Responsable");
  var idxFechaLimite = CHAT_idx_(headers, "Fecha_Limite");
  var idxRespuesta = CHAT_idx_(headers, "Respuesta");
  var idxUltAct = CHAT_idx_(headers, "Ultima_Actualizacion");
  var idxComentario = CHAT_idx_(headers, "Comentario_Interno");
  var idxCerrado = CHAT_idx_(headers, "Cerrado");

  var registro = idxRegistro >= 0 ? CHAT_safe_(row[idxRegistro]) : "";
  var tipoDecision = idxTipoDecision >= 0 ? CHAT_safe_(row[idxTipoDecision]) : "";

  return {
    id: "MSG-" + rowNumber,
    rowNumber: rowNumber,

    timestamp: idxTimestamp >= 0 ? CHAT_toIso_(row[idxTimestamp]) : "",
    timestampTexto: idxTimestamp >= 0 ? CHAT_formatDate_(row[idxTimestamp]) : "Sin fecha",

    reunion: idxReunion >= 0 ? CHAT_safe_(row[idxReunion]) : "",
    registro: registro,
    tipoDecision: tipoDecision,
    clave: registro + "::" + tipoDecision,

    usuario: idxUsuario >= 0 ? CHAT_safe_(row[idxUsuario]) : "Desconocido",
    rol: idxRol >= 0 ? CHAT_safe_(row[idxRol]) : "Sin rol",
    mensaje: idxMensaje >= 0 ? String(row[idxMensaje] || "") : "",
    tipo: idxTipo >= 0 ? CHAT_safe_(row[idxTipo] || "Pregunta") : "Pregunta",
    email: idxEmail >= 0 ? CHAT_safe_(row[idxEmail]) : "",

    estado: idxEstado >= 0 ? CHAT_safe_(row[idxEstado] || "RECIBIDA") : "RECIBIDA",
    ip: idxIP >= 0 ? CHAT_safe_(row[idxIP]) : "",
    prioridad: idxPrioridad >= 0 ? CHAT_safe_(row[idxPrioridad] || "MEDIA") : "MEDIA",
    responsable: idxResponsable >= 0 ? CHAT_safe_(row[idxResponsable] || CHAT_defaultResponsable_()) : CHAT_defaultResponsable_(),

    fechaLimite: idxFechaLimite >= 0 ? CHAT_toIso_(row[idxFechaLimite]) : "",
    respuesta: idxRespuesta >= 0 ? String(row[idxRespuesta] || "") : "",
    ultimaActualizacion: idxUltAct >= 0 ? CHAT_toIso_(row[idxUltAct]) : "",
    comentarioInterno: idxComentario >= 0 ? String(row[idxComentario] || "") : "",
    cerrado: idxCerrado >= 0 ? String(row[idxCerrado] || "").toUpperCase() === "TRUE" : false
  };
}

// ===================== FUNCIONES PRINCIPALES DEL CHAT =====================

/**
 * Obtiene mensajes de chat por registro.
 *
 * Parámetros:
 * - ticketId: Registro_Acreditacion
 * - reunion: opcional
 * - tipoDecision: opcional
 */
function getChatMessages_(ticketId, reunion, tipoDecision) {
  Logger.log("=== getChatMessages_ v3 ===");
  Logger.log("ticketId: " + ticketId + ", reunion: " + reunion + ", tipoDecision: " + tipoDecision);

  if (!ticketId || String(ticketId).trim() === "") {
    return {
      success: false,
      data: [],
      message: "ID de registro requerido"
    };
  }

  try {
    var sheet = CHAT_ensureForumDudasFinal_();

    var lastRow = sheet.getLastRow();

    if (lastRow <= 1) {
      return {
        success: true,
        data: [],
        message: "Sin mensajes"
      };
    }

    var headers = CHAT_getHeaders_(sheet);
    var data = sheet
      .getRange(2, 1, lastRow - 1, sheet.getLastColumn())
      .getValues();

    var targetRegistro = CHAT_safe_(ticketId);
    var targetReunion = reunion ? CHAT_safe_(reunion) : "";
    var targetTipoDecision = tipoDecision ? CHAT_safe_(tipoDecision) : "";

    var messages = [];

    for (var i = 0; i < data.length; i++) {
      var rowNumber = i + 2;
      var msg = CHAT_rowToMessage_(data[i], headers, rowNumber);

      var matchRegistro = msg.registro === targetRegistro;
      var matchReunion = !targetReunion || msg.reunion === targetReunion;
      var matchTipo = !targetTipoDecision || msg.tipoDecision === targetTipoDecision;

      if (matchRegistro && matchReunion && matchTipo) {
        messages.push(msg);
      }
    }

    messages.sort(function(a, b) {
      return new Date(a.timestamp || 0) - new Date(b.timestamp || 0);
    });

    return {
      success: true,
      data: JSON.parse(JSON.stringify(messages)),
      message: messages.length + " mensajes encontrados"
    };

  } catch (error) {
    Logger.log("❌ Error en getChatMessages_: " + error.message);

    return {
      success: false,
      data: [],
      message: "Error: " + String(error.message || error)
    };
  }
}

/**
 * Enviar mensaje de chat.
 * Guarda usando los encabezados reales de Forum_Dudas para no desordenar columnas.
 */
function sendChatMessage_(payload) {
  Logger.log("📤 === sendChatMessage_ v3 ===");
  Logger.log("Payload recibido: " + JSON.stringify(payload));

  var lock = null;
  var lockAcquired = false;

  try {
    if (!payload || !payload.registro || !payload.usuario || !payload.mensaje) {
      return {
        success: false,
        message: "Parámetros requeridos: registro, usuario, mensaje"
      };
    }

    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(5000);

    if (!lockAcquired) {
      Logger.log("⚠️ No se pudo obtener el lock");

      return {
        success: false,
        message: "Sistema ocupado. Intente nuevamente."
      };
    }

    var sheet = CHAT_ensureForumDudasFinal_();
    var headers = CHAT_getHeaders_(sheet);

    var ts = new Date();
    var tsString = ts.toISOString();

    var row = new Array(headers.length).fill("");

    row[CHAT_idx_(headers, "Timestamp")] = ts;
    row[CHAT_idx_(headers, "Reunion")] = String(payload.reunion || "");
    row[CHAT_idx_(headers, "Registro_Acreditacion")] = String(payload.registro || "");
    row[CHAT_idx_(headers, "TipoDecision")] = String(payload.tipoDecision || "");
    row[CHAT_idx_(headers, "Usuario")] = String(payload.usuario || "");
    row[CHAT_idx_(headers, "Rol")] = String(payload.rol || "");
    row[CHAT_idx_(headers, "Mensaje")] = String(payload.mensaje || "");
    row[CHAT_idx_(headers, "Tipo")] = String(payload.tipo || "Pregunta");
    row[CHAT_idx_(headers, "Email")] = String(payload.email || "");
    row[CHAT_idx_(headers, "Estado")] = String(payload.estado || "RECIBIDA");
    row[CHAT_idx_(headers, "IP")] = Session.getActiveUser().getEmail() || "";
    row[CHAT_idx_(headers, "Prioridad")] = String(payload.prioridad || "MEDIA");
    row[CHAT_idx_(headers, "Responsable")] = String(payload.responsable || CHAT_defaultResponsable_());
    row[CHAT_idx_(headers, "Fecha_Limite")] = payload.fechaLimite || "";
    row[CHAT_idx_(headers, "Respuesta")] = String(payload.respuesta || "");
    row[CHAT_idx_(headers, "Ultima_Actualizacion")] = ts;
    row[CHAT_idx_(headers, "Comentario_Interno")] = String(payload.comentarioInterno || "");
    row[CHAT_idx_(headers, "Cerrado")] = false;

    sheet.appendRow(row);
    SpreadsheetApp.flush();

    Logger.log("✅ Mensaje guardado correctamente");

    return {
      success: true,
      duda: {
        timestamp: tsString,
        usuario: String(payload.usuario || ""),
        rol: String(payload.rol || ""),
        mensaje: String(payload.mensaje || ""),
        tipo: String(payload.tipo || "Pregunta"),
        tipoDecision: String(payload.tipoDecision || ""),
        estado: String(payload.estado || "RECIBIDA"),
        prioridad: String(payload.prioridad || "MEDIA"),
        responsable: String(payload.responsable || CHAT_defaultResponsable_())
      },
      message: "Mensaje guardado correctamente"
    };

  } catch (error) {
    Logger.log("❌ Error en sendChatMessage_: " + error.message);

    return {
      success: false,
      message: "Error al enviar mensaje: " + String(error.message || error)
    };

  } finally {
    if (lock && lockAcquired) {
      try {
        lock.releaseLock();
        Logger.log("🔓 Lock liberado");
      } catch (lockError) {
        Logger.log("⚠️ Error liberando lock: " + lockError.message);
      }
    }
  }
}

/**
 * Obtener dudas por reunión.
 * Devuelve mapa por clave:
 * Registro_Acreditacion::TipoDecision
 */
function obtenerDudasPorReunionChat_(reunion) {
  try {
    Logger.log("📋 Obteniendo dudas para reunión: " + reunion);

    var sheet = CHAT_ensureForumDudasFinal_();

    if (!sheet || sheet.getLastRow() <= 1) {
      return {};
    }

    var headers = CHAT_getHeaders_(sheet);
    var data = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
      .getValues();

    var mapaDudas = {};
    var targetReunion = CHAT_safe_(reunion);

    for (var i = 0; i < data.length; i++) {
      var msg = CHAT_rowToMessage_(data[i], headers, i + 2);

      if (msg.reunion !== targetReunion) {
        continue;
      }

      var clave = msg.registro + "::" + msg.tipoDecision;

      if (!mapaDudas[clave]) {
        mapaDudas[clave] = [];
      }

      mapaDudas[clave].push({
        timestamp: msg.timestamp,
        registro: msg.registro,
        tipoDecision: msg.tipoDecision,
        usuario: msg.usuario,
        rol: msg.rol,
        mensaje: msg.mensaje,
        tipo: msg.tipo,
        email: msg.email,
        estado: msg.estado,
        prioridad: msg.prioridad,
        responsable: msg.responsable,
        respuesta: msg.respuesta,
        comentarioInterno: msg.comentarioInterno,
        cerrado: msg.cerrado
      });
    }

    Logger.log("✅ Dudas obtenidas: " + Object.keys(mapaDudas).length + " claves");

    return JSON.parse(JSON.stringify(mapaDudas));

  } catch (error) {
    Logger.log("❌ Error obteniendo dudas: " + error.message);
    return {};
  }
}

/**
 * Obtener estadísticas del chat.
 */
function obtenerEstadisticasChat_() {
  try {
    var sheet = CHAT_ensureForumDudasFinal_();

    if (!sheet || sheet.getLastRow() <= 1) {
      return {
        success: true,
        totalMensajes: 0,
        registrosConChat: 0,
        mensajesHoy: 0,
        porEstado: {}
      };
    }

    var headers = CHAT_getHeaders_(sheet);
    var data = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
      .getValues();

    var hoy = new Date().toDateString();
    var registrosUnicos = {};
    var mensajesHoy = 0;
    var porEstado = {};

    for (var i = 0; i < data.length; i++) {
      var msg = CHAT_rowToMessage_(data[i], headers, i + 2);

      var clave = msg.registro + "::" + msg.tipoDecision;
      registrosUnicos[clave] = true;

      porEstado[msg.estado] = (porEstado[msg.estado] || 0) + 1;

      try {
        var fechaMensaje = new Date(msg.timestamp).toDateString();

        if (fechaMensaje === hoy) {
          mensajesHoy++;
        }
      } catch (e) {}
    }

    return {
      success: true,
      totalMensajes: data.length,
      registrosConChat: Object.keys(registrosUnicos).length,
      mensajesHoy: mensajesHoy,
      porEstado: porEstado
    };

  } catch (error) {
    Logger.log("❌ Error estadísticas: " + error.message);

    return {
      success: false,
      message: "Error: " + error.message
    };
  }
}

/**
 * Exportar historial de chat de un registro.
 */
function exportarHistorialChat_(registro, reunion, tipoDecision) {
  try {
    var historial = getChatMessages_(registro, reunion, tipoDecision);

    if (!historial.success || historial.data.length === 0) {
      return {
        success: false,
        message: "No hay mensajes para exportar"
      };
    }

    var contenido = "HISTORIAL DE CONSULTAS - REGISTRO " + registro + "\n";
    contenido += "================================================\n\n";

    if (reunion) {
      contenido += "Reunión: " + reunion + "\n";
    }

    if (tipoDecision) {
      contenido += "Tipo de decisión: " + tipoDecision + "\n";
    }

    contenido += "\nMENSAJES (" + historial.data.length + " total):\n";
    contenido += "================================================\n\n";

    historial.data.forEach(function(mensaje) {
      try {
        var fecha = new Date(mensaje.timestamp).toLocaleString("es-GT");

        contenido += "[" + fecha + "] " +
          mensaje.usuario +
          " (" + mensaje.tipo + " / " + mensaje.estado + "):\n";

        contenido += mensaje.mensaje + "\n";

        if (mensaje.respuesta) {
          contenido += "Respuesta: " + mensaje.respuesta + "\n";
        }

        if (mensaje.comentarioInterno) {
          contenido += "Comentario interno: " + mensaje.comentarioInterno + "\n";
        }

        contenido += "\n";

      } catch (e) {
        contenido += "[Sin fecha] " + mensaje.usuario + ": " + mensaje.mensaje + "\n\n";
      }
    });

    contenido += "\nExportado el: " + new Date().toLocaleString("es-GT") + "\n";

    return {
      success: true,
      contenido: contenido,
      nombreArchivo: "Chat_" + registro + "_" + new Date().toISOString().split("T")[0],
      message: "Chat exportado exitosamente"
    };

  } catch (error) {
    Logger.log("❌ Error exportando: " + error.message);

    return {
      success: false,
      message: "Error: " + error.message
    };
  }
}

/**
 * Buscar en mensajes de chat.
 */
function buscarEnChat_(terminoBusqueda, reunion) {
  try {
    if (!terminoBusqueda || terminoBusqueda.trim().length < 2) {
      return {
        success: false,
        message: "El término debe tener al menos 2 caracteres"
      };
    }

    var sheet = CHAT_ensureForumDudasFinal_();

    if (!sheet || sheet.getLastRow() <= 1) {
      return {
        success: true,
        data: [],
        message: "No hay mensajes"
      };
    }

    var headers = CHAT_getHeaders_(sheet);
    var data = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
      .getValues();

    var termino = terminoBusqueda.toLowerCase().trim();
    var targetReunion = reunion ? CHAT_safe_(reunion) : "";
    var resultados = [];

    for (var i = 0; i < data.length; i++) {
      var msg = CHAT_rowToMessage_(data[i], headers, i + 2);

      if (targetReunion && msg.reunion !== targetReunion) {
        continue;
      }

      var textoBusqueda = [
        msg.reunion,
        msg.registro,
        msg.tipoDecision,
        msg.usuario,
        msg.rol,
        msg.mensaje,
        msg.tipo,
        msg.email,
        msg.estado,
        msg.prioridad,
        msg.responsable,
        msg.respuesta,
        msg.comentarioInterno
      ].join(" ").toLowerCase();

      if (textoBusqueda.indexOf(termino) !== -1) {
        resultados.push({
          reunion: msg.reunion,
          registro: msg.registro,
          tipoDecision: msg.tipoDecision,
          usuario: msg.usuario,
          mensaje: msg.mensaje,
          timestamp: msg.timestampTexto,
          tipo: msg.tipo,
          estado: msg.estado,
          prioridad: msg.prioridad,
          responsable: msg.responsable
        });
      }
    }

    return {
      success: true,
      data: JSON.parse(JSON.stringify(resultados)),
      message: resultados.length + " mensajes encontrados"
    };

  } catch (error) {
    Logger.log("❌ Error búsqueda: " + error.message);

    return {
      success: false,
      message: "Error: " + error.message
    };
  }
}

/**
 * Limpiar mensajes antiguos.
 */
function limpiarMensajesAntiguos_(diasAntiguedad) {
  if (!diasAntiguedad) diasAntiguedad = 180;

  try {
    Logger.log("🧹 Limpiando mensajes de más de " + diasAntiguedad + " días...");

    var sheet = CHAT_ensureForumDudasFinal_();

    if (!sheet) {
      return {
        success: false,
        message: "Hoja de chat no encontrada"
      };
    }

    var lastRow = sheet.getLastRow();

    if (lastRow <= 1) {
      return {
        success: true,
        message: "No hay mensajes para limpiar"
      };
    }

    var headers = CHAT_getHeaders_(sheet);
    var idxTimestamp = CHAT_idx_(headers, "Timestamp");

    if (idxTimestamp === -1) {
      return {
        success: false,
        message: "No existe columna Timestamp"
      };
    }

    var data = sheet
      .getRange(2, 1, lastRow - 1, sheet.getLastColumn())
      .getValues();

    var fechaLimite = new Date();
    fechaLimite.setDate(fechaLimite.getDate() - diasAntiguedad);

    var filasEliminadas = 0;

    for (var i = data.length - 1; i >= 0; i--) {
      var timestamp = data[i][idxTimestamp];

      if (timestamp instanceof Date && timestamp < fechaLimite) {
        sheet.deleteRow(i + 2);
        filasEliminadas++;
      }
    }

    return {
      success: true,
      filasEliminadas: filasEliminadas,
      message: filasEliminadas + " mensajes antiguos eliminados"
    };

  } catch (error) {
    Logger.log("❌ Error limpiando mensajes: " + error.message);

    return {
      success: false,
      message: "Error: " + error.message
    };
  }
}

/**
 * Test del sistema de chat.
 */
function testSistemaChat_() {
  Logger.log("🧪 === TEST SISTEMA CHAT v3 ===");

  var testResults = {
    spreadsheetAccess: false,
    sheetAccess: false,
    sendMessage: false,
    getMessage: false,
    testId: "TEST-" + Date.now()
  };

  try {
    var ss = SpreadsheetApp.openById(CHAT_CONFIG.SPREADSHEET_ID);
    testResults.spreadsheetAccess = true;
    Logger.log("✅ Spreadsheet accesible");

    var chatSheet = CHAT_ensureForumDudasFinal_();

    if (chatSheet) {
      testResults.sheetAccess = true;
      Logger.log("✅ Hoja de chat accesible");
    }

    var sendResult = sendChatMessage_({
      reunion: "00-0000",
      registro: testResults.testId,
      tipoDecision: "TEST_DECISION",
      usuario: "Test Usuario",
      rol: "Tester",
      mensaje: "Mensaje de prueba - " + new Date().toISOString(),
      tipo: "Pregunta",
      email: "test@test.com",
      prioridad: "MEDIA"
    });

    if (sendResult && sendResult.success) {
      testResults.sendMessage = true;
      Logger.log("✅ Envío de mensaje OK");

      if (sendResult.duda && typeof sendResult.duda.timestamp === "string") {
        Logger.log("✅ Timestamp es string: " + sendResult.duda.timestamp);
      }
    }

    var getResult = getChatMessages_(testResults.testId, "00-0000", "TEST_DECISION");

    if (getResult && getResult.success && getResult.data && getResult.data.length > 0) {
      testResults.getMessage = true;
      Logger.log("✅ Obtener mensajes OK");

      var primerMensaje = getResult.data[0];

      if (typeof primerMensaje.timestamp === "string") {
        Logger.log("✅ Timestamp respuesta es string: " + primerMensaje.timestamp);
      }
    }

    var allPassed =
      testResults.spreadsheetAccess &&
      testResults.sheetAccess &&
      testResults.sendMessage &&
      testResults.getMessage;

    return {
      success: allPassed,
      tests: testResults,
      message: allPassed ? "Todos los tests pasaron" : "Algunos tests fallaron"
    };

  } catch (error) {
    Logger.log("❌ Error en test: " + error.message);

    return {
      success: false,
      tests: testResults,
      message: "Error: " + error.message
    };
  }
}

/**
 * Debug de la hoja de chat.
 */
function debugHojaChat_() {
  try {
    var ss = SpreadsheetApp.openById(CHAT_CONFIG.SPREADSHEET_ID);

    var allSheets = ss.getSheets().map(function(s) {
      return {
        name: s.getName(),
        rows: s.getLastRow(),
        columns: s.getLastColumn()
      };
    });

    var chatSheet = CHAT_ensureForumDudasFinal_();

    if (!chatSheet) {
      return {
        success: false,
        message: "No hay hoja de chat",
        availableSheets: allSheets
      };
    }

    var lastRow = chatSheet.getLastRow();
    var headers = CHAT_getHeaders_(chatSheet);

    var sampleData = lastRow > 1
      ? chatSheet
          .getRange(2, 1, Math.min(3, lastRow - 1), chatSheet.getLastColumn())
          .getValues()
      : [];

    return {
      success: true,
      sheetName: chatSheet.getName(),
      lastRow: lastRow,
      lastColumn: chatSheet.getLastColumn(),
      headers: headers,
      sampleData: sampleData,
      totalMessages: lastRow > 1 ? lastRow - 1 : 0,
      availableSheets: allSheets
    };

  } catch (error) {
    Logger.log("❌ Error debug: " + error.message);

    return {
      success: false,
      error: error.message
    };
  }
}

// =====================================================================================
// CHAT V2 - SERVICIO CENTRAL DE HILO PUBLICO/INTERNO
// Compatible con Forum_Dudas_Mensajes.
// =====================================================================================

function CHAT_v2_getConsultaByRegistro_(registro, reunion, tipoDecision) {
  SEG_ensureEstructuraConsultasV2Fast_();
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
  if (!sheet || sheet.getLastRow() <= 1) return null;
  var headers = SEG_getHeaders_(sheet);
  var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  registro = String(registro || "").trim();
  reunion = String(reunion || "").trim();
  tipoDecision = String(tipoDecision || "").trim();
  if (!registro || !reunion || !tipoDecision) return null;
  var matches=[];
  for (var i=0;i<vals.length;i++) {
    var r=vals[i];
    if (String(OGA_get_(r,headers,'Reunion')||'').trim()!==reunion || String(OGA_get_(r,headers,'TipoDecision')||'').trim()!==tipoDecision) continue;
    if (String(OGA_get_(r,headers,'Registro_Acreditacion')||'').trim()===registro || String(OGA_get_(r,headers,'Consulta_ID')||'').trim()===registro) matches.push(i);
  }
  if(matches.length===1) return SEG_serializarConsultaV2_(vals[matches[0]],headers,matches[0]+2,true);
  return null;
}

function getChatMessages_(ticketId, reunion, tipoDecision, includeInternal) {
  try {
    var consulta = CHAT_v2_getConsultaByRegistro_(ticketId, reunion, tipoDecision);
    if (!consulta || !consulta.consultaId) return { success: true, data: [], message: "Sin mensajes" };
    var hilo = SEG_obtenerHiloConsulta_(consulta.consultaId, includeInternal === true, consulta.hiloId);
    var data = hilo.map(function(m) {
      return {
        id: m.mensajeId,
        mensajeId: m.mensajeId,
        consultaId: m.consultaId,
        hiloId: m.hiloId,
        reunion: consulta.reunion,
        registro: consulta.registro,
        tipoDecision: consulta.tipoDecision,
        usuario: m.autor,
        rol: m.autorRol,
        mensaje: m.mensaje,
        tipo: m.tipoMensaje,
        visibilidad: m.visibilidad,
        email: m.autorEmail,
        timestamp: m.timestamp,
        estado: m.estado
      };
    });
    return { success: true, data: JSON.parse(JSON.stringify(data)), message: data.length + " mensajes encontrados" };
  } catch (err) {
    return { success: false, data: [], message: "Error Chat V2: " + err.message };
  }
}

function sendChatMessage_(payload) {
  try {
    payload = payload || {};
    var found = null;
    
    // 1. Buscar a qué consulta pertenece el mensaje
    if (payload.rowNumber || payload.consultaId) found = SEG_getConsultaByRowOrId_(payload);
    else {
      var c = CHAT_v2_getConsultaByRegistro_(payload.registro, payload.reunion, payload.tipoDecision);
      if (c) found = SEG_getConsultaByRowOrId_({ consultaId: c.consultaId });
    }
    
    if (!found || !found.ok) return { success: false, message: "Consulta no encontrada para registrar mensaje." };
    
    var c2 = found.consulta;
    var tipo = String(payload.tipoMensaje || payload.tipo || "SEGUIMIENTO").toUpperCase();
    var vis = (tipo === "SUGERENCIA_ADMIN" || tipo === "COMENTARIO_INTERNO") ? "INTERNA_OGA" : "PUBLICA";
    var mensajeTexto = String(payload.mensaje || "");
    
    // 2. Crear y guardar el mensaje en la hoja (Historial)
    var msgId = SEG_crearMensajeHilo_({
      consultaId: c2.consultaId,
      hiloId: c2.hiloId,
      timestamp: new Date(),
      autor: String(payload.usuario || payload.autor || ""),
      autorEmail: String(payload.email || payload.autorEmail || "").trim().toLowerCase(),
      autorRol: String(payload.rol || payload.autorRol || ""),
      tipoMensaje: tipo,
      visibilidad: vis,
      destinatario: String(payload.destinatario || ""),
      destinatarioEmail: String(payload.destinatarioEmail || ""),
      mensaje: mensajeTexto,
      origen: String(payload.origen || "CHAT"),
      estado: "ACTIVO",
      rowConsulta: found.rowNumber
    });
    
    // 3. Actualizar los contadores de la consulta principal
    SEG_actualizarContadoresConsulta_(found.rowNumber);

    // =========================================================================
    // 5. ENVÍO DE CORREO (Notificación tipo WhatsApp)
    // =========================================================================
    // Si el mensaje es público, envía un correo al usuario destino y a los oficiales OGA
    if (vis === "PUBLICA") {
      var appUrl = typeof CFG_getAppUrl_ === "function" ? CFG_getAppUrl_() : ScriptApp.getService().getUrl();
      // Enlace para ingresar directo al panel a responder
      var enlacePanel = appUrl + "?page=seguimientoVotaciones"; 
      
      // Construir correo estilizado
      var htmlMensaje = 
        "<div style='font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden'>" +
          "<div style='background:#1e40af;color:white;padding:15px;text-align:center;'>" +
            "<h3 style='margin:0'>Nuevo Mensaje - Expediente " + c2.registro + "</h3>" +
          "</div>" +
          "<div style='padding:20px;background:#f8fafc'>" +
            "<p><strong>Enviado por:</strong> " + String(payload.usuario || payload.autor) + "</p>" +
            "<p><strong>Reunión:</strong> " + c2.reunion + " | <strong>Decisión:</strong> " + c2.tipoDecision + "</p>" +
            "<div style='background:white;padding:15px;border-left:4px solid #3b82f6;border-radius:5px;margin:15px 0;font-size:15px;'>" +
              "<em>\"" + mensajeTexto + "\"</em>" +
            "</div>" +
            "<div style='text-align:center;margin-top:20px'>" +
              "<a href='" + enlacePanel + "' style='background:#2563eb;color:white;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block;'>Abrir sistema para responder</a>" +
            "</div>" +
          "</div>" +
        "</div>";

      // Quién recibe el correo (Si lo escribe el oficial, se envía al miembro del consejo, y viceversa)
      var emailDestino = "";
      if (OGA_esAdministrador_(payload.email)) {
         emailDestino = c2.email; // Va para el miembro del consejo
      } else {
         emailDestino = CONFIG.ACCESO_SEGUIMIENTO_CORREOS.join(","); // Va para el equipo OGA
      }

      // Enviar correo (Envolver en try/catch para no interrumpir el chat si falla el correo)
      try {
        MailApp.sendEmail({
          to: emailDestino,
          subject: "[Chat Votaciones OGA] Nuevo mensaje: " + c2.registro,
          htmlBody: htmlMensaje,
          name: "Chat OGA"
        });
      } catch(e) {
        Logger.log("Error enviando correo del chat: " + e.message);
      }
    }
    // =========================================================================

    return { 
      success: true, 
      duda: { 
        mensajeId: msgId, 
        timestamp: new Date().toISOString(), 
        usuario: payload.usuario || payload.autor || "", 
        rol: payload.rol || payload.autorRol || "", 
        mensaje: payload.mensaje || "", 
        tipo: tipo, 
        visibilidad: vis 
      }, 
      message: "Mensaje enviado y notificado correctamente" 
    };
    
  } catch (err) {
    return { success: false, message: "Error al enviar mensaje Chat V2: " + err.message };
  }
}