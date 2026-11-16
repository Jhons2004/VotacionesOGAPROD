// =====================================================================================
// SISTEMA DE VOTACIONES OGA
// ARCHIVO: Votaciones.gs
// AJUSTE: doGet unificado para votación, Kanban y configuración de usuarios.
// VERSIÓN: 4.0 - VOTACIONES PARCIALES + CORREOS + BLOQUEO POR REGISTRO+TIPO+VOTANTE
//
// CARACTERÍSTICAS:
//  ✅ Votación parcial real: 1..N votos por sesión, continuar después
//  ✅ Bloqueo por REGISTRO + TIPO DE DECISIÓN + EMAIL VOTANTE
//  ✅ Correo al votante: confirmación + enlace para continuar
//  ✅ Correo a info@oga.org.gt: detalle de votos recibidos
//  ✅ Tab Resultados: conteos + comentarios en tiempo real
//  ✅ votosPrevios se pasa como mapa "registro::tipoDecision" → {voto,comentario,timestamp}
// =====================================================================================

// ===================== CONFIGURACIÓN GLOBAL =====================


var CONFIG = {
  APP_URL: "https://script.google.com/macros/s/AKfycbyfTZH9vRveT6U9NnvacafGCMB4XHE2XE8yjK5j3C1TqodEljplVGWor9YjvjBCFC5NoA/exec",

  VOTANTES_PROD: "10Z19aLAhMN2eUCbinYe6omdOneT4_mkGwqJqiiU1NHQ",
  VOTANTES_TEST: "1Az5OF8A5F6nb_J-9hU686hGNYuTnZLUy6cbX7KDZ0FY",
  VOTACIONES:    "1ojF7iJ_npGYO4NH6SxqHAmsKCRX-62HTeM6RP1oEWDU",
  AGENDA:        "1ojF7iJ_npGYO4NH6SxqHAmsKCRX-62HTeM6RP1oEWDU",

  HOJA_VOTACIONES:      "Votaciones",
  HOJA_DUDAS:           "Forum_Dudas",
  HOJA_MIEMBROS:        "Miembros",
  HOJA_RESPUESTAS:      "Respuestas de formulario 1",
  HOJA_AGENDA_VOTACION: "Agenda_Votacion",

  ACTAS_CONSEJO_FOLDER_ID: "1N7TDWty7Ud8l5fgqVBUHxRvPOrBOB1Yl",
  ACTAS_CONSEJO_TITULO: "Actas del Consejo",

  EMAIL_NOTIFICACIONES: "info@oga.org.gt",
  EMAIL_FROM_NAME:      "Sistema de Votaciones OGA",
  EMAIL_CONSEJO:        "consejo@oga.org.gt",

  HEADERS_VOTACIONES: [
    "Timestamp", "Correo", "Institución", "Registro Acreditación",
    "Tipo Decisión", "Voto", "Comentarios", "Nombre",
    "Rol", "Nº Reunión", "Nº Resolución"
  ],

  HEADERS_DUDAS: [
    "Timestamp", "Reunion", "Registro_Acreditacion", "TipoDecision",
    "Usuario", "Rol", "Mensaje", "Tipo", "Email", "Estado", "IP",
    "Prioridad", "Responsable", "Fecha_Limite", "Respuesta",
    "Ultima_Actualizacion", "Comentario_Interno", "Cerrado"
  ],

  HOJA_RECORDATORIOS_VOTACION: "Recordatorios_Votacion",
  HOJA_BITACORA_SEGUIMIENTO: "Bitacora_Seguimiento_Votacion",
  HOJA_DUDAS_MENSAJES: "Forum_Dudas_Mensajes",
  HOJA_USUARIOS_KANBAN: "Usuarios_Kanban",
  HOJA_COLA_CORREOS_KANBAN: "Cola_Correos_Kanban",

  ACCESO_SEGUIMIENTO_CORREOS: [
    "eajuchan@oga.org.gt",
    "jalvarado@oga.org.gt",
    "jalvarado.oga@gmail.com",
    "carchila@oga.org.gt",
    "info@oga.org.gt"
  ],

  ADMINISTRADORES: [
    "carchila@oga.org.gt",
    "eajuchan@oga.org.gt",
    "jalvarado@oga.org.gt",
    "jalvarado.oga@gmail.com",
    "info@oga.org.gt"
  ],

  RESPONSABLE_SEGUIMIENTO_NOMBRE: "Estefani Ajuchan",
  RESPONSABLE_SEGUIMIENTO_CORREO: "eajuchan@oga.org.gt"
};


// =====================================================================================
// ROUTER PRINCIPAL V5 - VOTACIONES OGA
// Reemplaza cualquier doGet(e) duplicado por este único bloque.
// Corrige: cuando se abre la URL base o el Kanban sin access, muestra login Kanban
// en vez de caer a "Acceso inválido: faltan email/reunion".
// =====================================================================================
function doGet(e) {
  try {
    var params = e && e.parameter ? e.parameter : {};

    var page = String(params.page || '').trim();
    var access = String(params.access || '').trim();
    var consulta = String(params.consulta || '').trim();
    var mensaje = String(params.mensaje || '').trim();
    var token = String(params.token || '').trim();

    // RUTA 1: configuración de contraseña Kanban
    if (page === 'configurarUsuarioKanban') {
      if (!token) {
        return crearPaginaError('❌ Token inválido', 'El enlace de configuración no contiene token. Solicite un nuevo enlace.');
      }

      var tCfg = HtmlService.createTemplateFromFile('ConfigurarUsuarioKanban');
      tCfg.token = token.replace(/</g, '\\u003c');

      return tCfg.evaluate()
        .setTitle('Configurar acceso Kanban OGA')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    }

    // RUTA 2: Kanban / Seguimiento.
    // Si no trae access, abre login del Kanban.
    // También se usa como fallback cuando abren la URL base sin parámetros.
    if (page === 'seguimientoVotaciones' || (!page && !params.email && !params.reunion)) {
      var acceso = access ? SEG_validarTokenPanelSeguimiento_(access) : { ok: false };

      var tSeg = HtmlService.createTemplateFromFile('SeguimientoVotaciones');
      tSeg.usuarioSeguimientoJSON = JSON.stringify(acceso.ok ? acceso.usuario : {}).replace(/</g, '\\u003c');
      tSeg.consultaDirectaJSON = JSON.stringify(consulta || '').replace(/</g, '\\u003c');
      tSeg.mensajeDirectoJSON = JSON.stringify(mensaje || '').replace(/</g, '\\u003c');
      tSeg.requiereLoginJSON = JSON.stringify(!acceso.ok).replace(/</g, '\\u003c');

      return tSeg.evaluate()
        .setTitle('Seguimiento de Votaciones OGA')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    }

    // RUTA 3: votación del Consejo.
    var email = String(params.email || '').trim();
    var reunion = String(params.reunion || '').trim();

    if (!email || !reunion) {
      return crearPaginaError('❌ Acceso Inválido', 'Faltan parámetros obligatorios. Use: ?email=correo&reunion=MM-YYYY');
    }

    var votante = validarVotante(email);
    if (!votante.autorizado) return crearPaginaError('🚫 No Autorizado', votante.mensaje);

    var vr = validarReunionParaWebapp(reunion);
    if (!vr.disponible) return crearPaginaError('⚠️ Reunión No Disponible', vr.mensaje);

    var decisiones = obtenerDecisiones(reunion);
    if (!decisiones.length) {
      return crearPaginaError('📭 Sin Decisiones', 'No hay decisiones registradas para la reunión ' + reunion);
    }

    var votosPrevios = obtenerVotosPreviosVotante(votante.email, reunion);
    var linkVotacion = construirLinkVotacion_(e, email, reunion);

    return construirPaginaVotacion(votante, reunion, decisiones, votosPrevios, linkVotacion);

  } catch (err) {
    Logger.log('❌ Error en doGet V5: ' + err.message);
    return crearPaginaError('💥 Error del Sistema', 'Error interno: ' + err.message);
  }
}

function construirLinkVotacion_(e, email, reunion) {
  return OGA_getVotingUrl_(email, reunion);
}


// ===================== CONSTRUCCIÓN DE PÁGINA =====================

function construirPaginaVotacion(votante, reunion, decisiones, votosPrevios, linkVotacion) {
  function encode(s) {
    return String(s == null ? "" : s)
      .replace(/&/g,"&amp;").replace(/</g,"&lt;")
      .replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  }

  // Cards de votación
  var cardsHTML = "";
  for (var i = 0; i < decisiones.length; i++) {
    var d = decisiones[i];
    cardsHTML += generarCardVotacion_(d, i, encode);
  }

  // Datos JSON para el frontend
  var votanteJSON    = JSON.stringify(votante)    .replace(/</g,"\\u003c");
  var reunionJSON    = JSON.stringify(reunion)    .replace(/</g,"\\u003c");
  var decisionesJSON = JSON.stringify(decisiones) .replace(/</g,"\\u003c");
  var votosPrevJSON  = JSON.stringify(votosPrevios).replace(/</g,"\\u003c");
  var linkJSON       = JSON.stringify(linkVotacion).replace(/</g,"\\u003c");
  var actasConsejoJSON = JSON.stringify({ folderId: CONFIG.ACTAS_CONSEJO_FOLDER_ID, titulo: CONFIG.ACTAS_CONSEJO_TITULO }).replace(/</g,"\\u003c");

  // Usar template HTML
  try {
    var t = HtmlService.createTemplateFromFile("votacion");
    t.decisionesJSON   = decisionesJSON;
    t.votanteJSON      = votanteJSON;
    t.reunionJSON      = reunionJSON;
    t.votosPreviosJSON = votosPrevJSON;
    t.cardsVotarHTML   = cardsHTML;
    t.linkVotacionJSON = linkJSON;
    t.actasConsejoJSON = actasConsejoJSON;
    return t.evaluate()
      .setTitle("🗳️ Votaciones OGA")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch(templateErr) {
    // Fallback: HTML inline
    Logger.log("⚠️ Template no encontrado, usando HTML inline: " + templateErr.message);
    return crearPaginaError("⚠️ Template no encontrado",
      "Asegúrese de que el archivo votacion.html esté en el proyecto de Apps Script.");
  }
}

function generarCardVotacion_(d, i, encode) {
  var reg  = encode(d.registroAcreditacion);
  var tipo = encode(d.tipoDecision);
  return (
    '<div class="bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 rounded-xl shadow-sm hover:shadow-lg transition-all duration-300 p-6 card-hover" id="card_'+i+'">' +

    // Cabecera
    '<div class="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-6 pb-4 border-b border-gray-200 dark:border-gray-700">' +
      '<div class="flex-1">' +
        '<div class="flex items-center space-x-3 mb-3">' +
          '<span class="inline-flex items-center justify-center w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold text-sm">'+(i+1)+'</span>' +
          '<span class="px-3 py-1 text-sm font-bold bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 rounded-full">'+reg+'</span>' +
        '</div>' +
        '<h3 class="text-xl font-bold text-gray-900 dark:text-white mb-2">'+encode(d.nombreEstablecimiento)+'</h3>' +
        '<div class="space-y-1 text-sm text-gray-600 dark:text-gray-400">' +
          '<p><span class="font-semibold text-gray-900 dark:text-white">Tipo:</span> '+tipo+'</p>' +
          '<p><span class="font-semibold text-gray-900 dark:text-white">Experto:</span> '+encode(d.nombreExperto)+'</p>' +
          '<p><span class="font-semibold text-gray-900 dark:text-white">Esquema:</span> '+encode(d.esquema)+'</p>' +
          (d.resolucion ? '<p><span class="font-semibold text-gray-900 dark:text-white">Resolución:</span> '+encode(d.resolucion)+'</p>' : '') +
        '</div>' +
      '</div>' +
      (d.enlaceArchivos ? '<a href="'+encode(d.enlaceArchivos)+'" target="_blank" class="flex-shrink-0 inline-flex items-center space-x-2 px-4 py-3 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded-lg hover:bg-blue-200 dark:hover:bg-blue-800 transition-colors font-medium"><span>📁</span><span>Ver Documentos</span></a>' : '') +
    '</div>' +

    // Aviso pendiente
    '<div id="required_'+i+'" class="mb-4 p-3 bg-orange-50 dark:bg-orange-900/20 border-l-4 border-orange-400 rounded-r">' +
      '<p class="text-sm font-medium text-orange-700 dark:text-orange-300 flex items-center"><span class="mr-2">⏳</span><span>Pendiente de voto</span></p>' +
    '</div>' +

    // Botones de voto
    '<div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">' +
      '<button class="voto-option p-4 border-2 border-green-300 dark:border-green-700 rounded-xl text-center bg-white dark:bg-gray-700 hover:bg-green-50 dark:hover:bg-green-900/30 transition-all group" ' +
        'onclick="seleccionarVoto('+i+', \'A favor\', this)">' +
        '<div class="text-3xl mb-2 group-hover:scale-110 transition-transform">✅</div>' +
        '<div class="font-bold text-green-700 dark:text-green-300">A Favor</div>' +
      '</button>' +
      '<button class="voto-option p-4 border-2 border-red-300 dark:border-red-700 rounded-xl text-center bg-white dark:bg-gray-700 hover:bg-red-50 dark:hover:bg-red-900/30 transition-all group" ' +
        'onclick="seleccionarVoto('+i+', \'En Contra\', this)">' +
        '<div class="text-3xl mb-2 group-hover:scale-110 transition-transform">❌</div>' +
        '<div class="font-bold text-red-700 dark:text-red-300">En Contra</div>' +
      '</button>' +
      '<button class="voto-option p-4 border-2 border-yellow-300 dark:border-yellow-700 rounded-xl text-center bg-white dark:bg-gray-700 hover:bg-yellow-50 dark:hover:bg-yellow-900/30 transition-all group" ' +
        'onclick="seleccionarVoto('+i+', \'Abstención\', this)">' +
        '<div class="text-3xl mb-2 group-hover:scale-110 transition-transform">🤷</div>' +
        '<div class="font-bold text-yellow-700 dark:text-yellow-300">Abstención</div>' +
      '</button>' +
    '</div>' +

    // Comentarios
    '<div class="mb-4">' +
      '<label for="comentarios_'+i+'" class="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">💬 Comentarios (opcional)</label>' +
      '<textarea id="comentarios_'+i+'" class="w-full text-sm border-2 border-gray-300 dark:border-gray-600 rounded-lg px-4 py-3 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all resize-y" rows="2" placeholder="Agregue observaciones sobre su decisión..."></textarea>' +
    '</div>' +

    // Campo oculto
    '<input type="hidden" id="voto_'+i+'" data-registro="'+reg+'" data-tipo="'+tipo+'">' +

    // Estado
    '<div id="estado_'+i+'" class="mt-4 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-200 dark:border-gray-600">' +
      '<p class="text-sm text-gray-500 dark:text-gray-400 italic flex items-center"><span class="mr-2">⏳</span><span>Sin selección aún</span></p>' +
    '</div>' +

    '</div>'
  );
}

// ===================== VALIDACIONES =====================

function validarReunionParaWebapp(numeroReunion) {
  try {
    var ss    = SpreadsheetApp.openById(CONFIG.AGENDA);
    var sheet = ss.getSheetByName(CONFIG.HOJA_AGENDA_VOTACION);
    if (!sheet) return { disponible: false, mensaje: "No existe la hoja Agenda_Votacion" };

    var reunionB2 = String(sheet.getRange("B2").getDisplayValue()||"").replace(/^'/,"").trim();
    var estadoM2  = String(sheet.getRange("M2").getDisplayValue()||"").trim();
    var fechaK2   = sheet.getRange("K2").getValue();

    if (!reunionB2) return { disponible: false, mensaje: "No hay número de reunión registrado" };
    if (reunionB2 !== numeroReunion) return { disponible: false, mensaje: "La reunión "+numeroReunion+" no coincide con la activa ("+reunionB2+")" };
    if (estadoM2 !== "ARCHIVADA") return { disponible: false, mensaje: "La reunión debe estar ARCHIVADA. Estado: " + estadoM2 };
    if (!fechaK2) return { disponible: false, mensaje: "Falta fecha de aprobación (celda K2)" };

    return { disponible: true, mensaje: "OK" };
  } catch (err) {
    return { disponible: false, mensaje: "Error validando reunión: " + err.message };
  }
}

function validarVotante(email) {
  try {
    var correo = String(email||"").trim().toLowerCase();
    if (!correo) return { autorizado: false, mensaje: "Correo vacío" };

    var fuentes = [
      { id: CONFIG.VOTANTES_PROD, tipo: "PROD" },
      { id: CONFIG.VOTANTES_TEST, tipo: "TEST" }
    ];

    for (var f = 0; f < fuentes.length; f++) {
      var ss    = SpreadsheetApp.openById(fuentes[f].id);
      var sheet = ss.getSheetByName(CONFIG.HOJA_MIEMBROS);
      if (!sheet) continue;

      var datos = sheet.getDataRange().getValues();
      for (var i = 1; i < datos.length; i++) {
        var fila = datos[i];
        var e0   = String(fila[5]||"").trim().toLowerCase();
        var e1   = String(fila[7]||"").trim().toLowerCase();
        var e2   = String(fila[8]||"").trim().toLowerCase();

        if ([e0,e1,e2].indexOf(correo) !== -1) {
          var nombre = [fila[0],fila[1],fila[2],fila[3]]
            .filter(function(x){ return Boolean(x); }).join(" ").trim().replace(/\s+/g," ");
          return {
            autorizado:  true,
            email:       e0 || correo,
            nombre:      nombre,
            rol:         String(fila[6]||""),
            institucion: String(fila[9]||""),
            dpi:         String(fila[10]||""),
            origen:      fuentes[f].tipo
          };
        }
      }
    }
    return { autorizado: false, mensaje: "El correo no está registrado en el padrón" };
  } catch (err) {
    return { autorizado: false, mensaje: "Error validando votante: " + err.message };
  }
}

function validarDPI(dpi, email) {
  try {
    var dpiClean = String(dpi||"").trim();
    var correo   = String(email||"").trim().toLowerCase();
    if (!dpiClean) return { ok: false, message: "Debe ingresar su DPI" };
    if (!correo)   return { ok: false, message: "Correo inválido" };

    var votanteInfo = validarVotante(correo);
    if (!votanteInfo.autorizado) return { ok: false, message: "El correo no está autorizado" };

    var sheetId = votanteInfo.origen === "PROD" ? CONFIG.VOTANTES_PROD : CONFIG.VOTANTES_TEST;
    var datos   = SpreadsheetApp.openById(sheetId).getSheetByName(CONFIG.HOJA_MIEMBROS).getDataRange().getValues();

    for (var i = 1; i < datos.length; i++) {
      var fila    = datos[i];
      var dpiFila = String(fila[10]||"").trim();
      if (dpiFila && dpiFila === dpiClean) {
        var e0 = String(fila[5]||"").trim().toLowerCase();
        var e1 = String(fila[7]||"").trim().toLowerCase();
        var e2 = String(fila[8]||"").trim().toLowerCase();
        if ([e0,e1,e2].indexOf(correo) === -1) {
          return { ok: false, message: "El DPI pertenece a otra persona" };
        }
        var nombre = [fila[0],fila[1],fila[2],fila[3]]
          .filter(function(x){ return Boolean(x); }).join(" ").trim().replace(/\s+/g," ");
        return {
          ok:          true,
          nombre:      nombre,
          rol:         String(fila[6]||""),
          institucion: String(fila[9]||""),
          origen:      votanteInfo.origen,
          dpi:         dpiClean
        };
      }
    }
    return { ok: false, message: "DPI no encontrado en el padrón" };
  } catch (err) {
    return { ok: false, message: "Error validando DPI: " + err.message };
  }
}

// ===================== VOTOS PREVIOS =====================

/**
 * Obtiene los votos ya emitidos por el votante para esta reunión.
 * Clave del mapa: "registro::tipoDecision"
 * Valor: { voto, comentario, timestamp }
 */
function obtenerVotosPreviosVotante(email, reunion) {
  try {
    var correo  = String(email||"").trim().toLowerCase();
    var etiq    = "REU-" + reunion;
    var sheet   = ensureHojaVotaciones_();
    if (sheet.getLastRow() <= 1) return {};

    var datos = sheet.getDataRange().getValues();
    var mapa  = {};

    for (var i = 1; i < datos.length; i++) {
      var rowEmail = String(datos[i][1]||"").trim().toLowerCase();
      var rowReun  = String(datos[i][9]||"").trim();
      if (rowEmail !== correo || rowReun !== etiq) continue;

      var reg    = String(datos[i][3]||"").trim();
      var tipo   = String(datos[i][4]||"").trim();
      var clave  = reg + "::" + tipo;
      var ts     = datos[i][0];
      var tsStr  = "";
      try {
        if (ts instanceof Date && !isNaN(ts.getTime())) tsStr = ts.toISOString();
      } catch(e) {}

      mapa[clave] = {
        voto:       String(datos[i][5]||""),
        comentario: String(datos[i][6]||""),
        timestamp:  tsStr
      };
    }
    return mapa;
  } catch (err) {
    Logger.log("❌ obtenerVotosPreviosVotante: " + err.message);
    return {};
  }
}

// ===================== PROCESAMIENTO DE VOTOS =====================

/**
 * procesarVotos: recibe payload con votante, reunion, linkVotacion y votos[].
 * Devuelve: { success, message, pendientes[], duplicados[], votosPrevios{}, linkContinuar, emailEnviado }
 */
function procesarVotos(payload) {
  var lock = null;
  var lockAcquired = false;

  try {
    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(8000);
    if (!lockAcquired) return { success: false, message: "Sistema ocupado. Intente nuevamente." };

    var votanteP  = payload && payload.votante;
    var reunion   = payload && payload.reunion;
    var votos     = payload && payload.votos;
    var linkVot   = payload && payload.linkVotacion ? String(payload.linkVotacion) : "";

    if (!votanteP || !reunion || !Array.isArray(votos) || !votos.length) {
      return { success: false, message: "Datos incompletos" };
    }

    // Revalidar votante
    var valid = validarVotante(votanteP.email);
    if (!valid.autorizado) return { success: false, message: "Votante no autorizado" };

    // Revalidar reunión
    var vr = validarReunionParaWebapp(reunion);
    if (!vr.disponible) return { success: false, message: vr.mensaje };

    var sheetV       = ensureHojaVotaciones_();
    var etiqueta     = "REU-" + reunion;
    var ts           = new Date();
    var mapaResol    = obtenerMapaResolucionesPorReunion_(reunion);
    var previos      = obtenerVotosPreviosVotante(valid.email, reunion);

    var rows         = [];
    var guardados    = 0;
    var duplicados   = [];
    var votosAEnviar = [];  // Solo los realmente nuevos

    for (var v = 0; v < votos.length; v++) {
      var voto = votos[v];
      if (!voto || !voto.decision || !voto.registroAcreditacion) continue;

      var reg    = String(voto.registroAcreditacion).trim();
      var tipo   = String(voto.tipoDecision||"").trim();
      var clave  = reg + "::" + tipo;

      // Verificar duplicado (ya votó este registro+tipo)
      if (previos[clave]) {
        duplicados.push(reg + " (" + tipo + ")");
        continue;
      }

      var resol = mapaResol[reg] || "";
      rows.push([
        ts,
        valid.email,
        valid.institucion,
        reg,
        tipo,
        String(voto.decision),
        String(voto.comentarios||""),
        valid.nombre,
        valid.rol,
        etiqueta,
        resol
      ]);
      votosAEnviar.push({
        registro:  reg,
        tipo:      tipo,
        decision:  voto.decision,
        comentario: String(voto.comentarios||""),
        resolucion: resol
      });
      guardados++;
    }

    if (rows.length) {
      sheetV.getRange(sheetV.getLastRow()+1, 1, rows.length, CONFIG.HEADERS_VOTACIONES.length)
        .setValues(rows);
      SpreadsheetApp.flush();
      try { OGA_limpiarCacheRevisionRapida_(reunion); } catch(cacheErr) {}
    }

    // Actualizar previos tras guardar
    var previosActualizados = obtenerVotosPreviosVotante(valid.email, reunion);

    // Calcular pendientes (decisiones sin voto de este votante)
    var pendientes = calcularPendientes_(reunion, previosActualizados);

    // Enviar correos (no crítico)
    var emailEnviado = false;
    if (guardados > 0) {
      try {
        enviarCorreoVotante_(valid, reunion, votosAEnviar, pendientes, linkVot);
        enviarCorreoAdmin_(valid, reunion, votosAEnviar, pendientes);
        emailEnviado = true;
        Logger.log("✉️ Correos enviados");
      } catch (mailErr) {
        Logger.log("⚠️ Error enviando correos (no crítico): " + mailErr.message);
      }
    }

    var msg = guardados > 0
      ? "Se guardaron " + guardados + " voto(s) correctamente."
      : "No se guardaron nuevos votos (todos ya habían sido enviados).";

    return {
      success:     guardados >= 0,
      message:     msg,
      votosGuardados: guardados,
      duplicados:  duplicados,
      pendientes:  pendientes,
      votosPrevios: JSON.parse(JSON.stringify(previosActualizados)),
      linkContinuar: linkVot,
      emailEnviado: emailEnviado
    };

  } catch (err) {
    Logger.log("❌ procesarVotos: " + err.message);
    return { success: false, message: "Error al procesar votos: " + err.message };
  } finally {
    if (lock && lockAcquired) { try { lock.releaseLock(); } catch(e) {} }
  }
}

/**
 * Calcula las decisiones pendientes de voto para el votante.
 */
function calcularPendientes_(reunion, previosActualizados) {
  try {
    var decisiones = obtenerDecisiones(reunion);
    var pendientes = [];
    for (var i = 0; i < decisiones.length; i++) {
      var d     = decisiones[i];
      var clave = String(d.registroAcreditacion).trim() + "::" + String(d.tipoDecision||"").trim();
      if (!previosActualizados[clave]) {
        pendientes.push(String(d.registroAcreditacion));
      }
    }
    return pendientes;
  } catch (err) {
    Logger.log("⚠️ calcularPendientes_: " + err.message);
    return [];
  }
}

// ===================== CORREOS =====================

/**
 * Correo al votante: confirmación de votos recibidos + enlace para continuar.
 */
function enviarCorreoVotante_(votante, reunion, votosEnviados, pendientes, linkVotacion) {
  var asunto = "✅ Confirmación de votos – Reunión " + reunion + " | Sistema OGA";

  var filaVotos = votosEnviados.map(function(v) {
    var ico = v.decision==="A favor"?"✅":v.decision==="En Contra"?"❌":"🤷";
    return "<tr>" +
      "<td style='padding:8px;border-bottom:1px solid #e2e8f0;font-weight:bold;color:#4a5568'>"+safeEscape_(v.registro)+"</td>" +
      "<td style='padding:8px;border-bottom:1px solid #e2e8f0;color:#718096'>"+safeEscape_(v.tipo)+"</td>" +
      "<td style='padding:8px;border-bottom:1px solid #e2e8f0;font-weight:bold'>"+ ico + " " + safeEscape_(v.decision)+"</td>" +
      "<td style='padding:8px;border-bottom:1px solid #e2e8f0;color:#718096;font-style:italic'>"+safeEscape_(v.comentario||"—")+"</td>" +
      "</tr>";
  }).join("");

  var pendHtml = pendientes.length > 0
    ? "<div style='margin-top:20px;padding:15px;background:#EBF8FF;border-left:4px solid #3182CE;border-radius:4px'>" +
        "<p style='margin:0;font-weight:bold;color:#2C5282'>📌 Decisiones pendientes (" + pendientes.length + ")</p>" +
        "<p style='margin:6px 0 0 0;color:#2C5282'>" + pendientes.join(", ") + "</p>" +
        (linkVotacion ?
          "<p style='margin:12px 0 0 0'><a href='"+safeEscape_(linkVotacion)+"' style='display:inline-block;padding:10px 20px;background:#3182CE;color:white;text-decoration:none;border-radius:6px;font-weight:bold'>→ Continuar votando</a></p>"
          : "") +
      "</div>"
    : "<div style='margin-top:20px;padding:15px;background:#F0FFF4;border-left:4px solid #38A169;border-radius:4px'>" +
        "<p style='margin:0;font-weight:bold;color:#276749'>🎉 ¡Ha completado todos sus votos para esta reunión!</p>" +
      "</div>";

  var cuerpo =
    "<div style='font-family:Arial,sans-serif;max-width:680px;margin:0 auto'>" +
    "<div style='background:linear-gradient(135deg,#667eea,#764ba2);padding:24px;border-radius:8px 8px 0 0;color:white'>" +
      "<h2 style='margin:0'>🗳️ Sistema de Votaciones OGA</h2>" +
      "<p style='margin:4px 0 0 0;opacity:.9'>Confirmación de votos recibidos</p>" +
    "</div>" +
    "<div style='background:#f7fafc;padding:24px;border:1px solid #e2e8f0'>" +
      "<p>Estimado/a <strong>" + safeEscape_(votante.nombre) + "</strong>,</p>" +
      "<p>Sus votos han sido registrados exitosamente en el sistema. A continuación el detalle:</p>" +
      "<table style='width:100%;border-collapse:collapse;margin:16px 0'>" +
        "<tr style='background:#edf2f7'>" +
          "<th style='padding:8px;text-align:left;font-size:12px;color:#718096'>REGISTRO</th>" +
          "<th style='padding:8px;text-align:left;font-size:12px;color:#718096'>TIPO DE DECISIÓN</th>" +
          "<th style='padding:8px;text-align:left;font-size:12px;color:#718096'>VOTO</th>" +
          "<th style='padding:8px;text-align:left;font-size:12px;color:#718096'>COMENTARIO</th>" +
        "</tr>" +
        filaVotos +
      "</table>" +
      "<table style='width:100%;border-collapse:collapse;margin:8px 0'>" +
        "<tr><td style='padding:6px;color:#718096;font-weight:bold;width:160px'>📅 Reunión:</td><td style='padding:6px'>" + safeEscape_(reunion) + "</td></tr>" +
        "<tr><td style='padding:6px;color:#718096;font-weight:bold'>🏛️ Institución:</td><td style='padding:6px'>" + safeEscape_(votante.institucion) + "</td></tr>" +
        "<tr><td style='padding:6px;color:#718096;font-weight:bold'>🎓 Rol:</td><td style='padding:6px'>" + safeEscape_(votante.rol) + "</td></tr>" +
      "</table>" +
      pendHtml +
    "</div>" +
    "<div style='background:#edf2f7;padding:16px;text-align:center;font-size:12px;color:#718096;border-radius:0 0 8px 8px'>" +
      "<p style='margin:0'>Mensaje automático – Sistema de Votaciones OGA<br><strong>Organismo Guatemalteco de Acreditación</strong></p>" +
    "</div>" +
    "</div>";

  MailApp.sendEmail({
    to:       votante.email,
    subject:  asunto,
    htmlBody: cuerpo,
    name:     CONFIG.EMAIL_FROM_NAME
  });
  Logger.log("✉️ Correo enviado al votante: " + votante.email);
}

/**
 * Correo a info@oga.org.gt: detalle de votos recibidos de este votante.
 */
function enviarCorreoAdmin_(votante, reunion, votosEnviados, pendientes) {
  var asunto = "🗳️ Nuevos votos recibidos – Reunión " + reunion + " – " + votante.nombre;

  var filaVotos = votosEnviados.map(function(v) {
    var ico = v.decision==="A favor"?"✅":v.decision==="En Contra"?"❌":"🤷";
    return "<tr>" +
      "<td style='padding:8px;border-bottom:1px solid #e2e8f0;font-weight:bold'>"+safeEscape_(v.registro)+"</td>" +
      "<td style='padding:8px;border-bottom:1px solid #e2e8f0;color:#718096'>"+safeEscape_(v.tipo)+"</td>" +
      "<td style='padding:8px;border-bottom:1px solid #e2e8f0;font-weight:bold'>"+ico+" "+safeEscape_(v.decision)+"</td>" +
      "<td style='padding:8px;border-bottom:1px solid #e2e8f0;font-style:italic;color:#718096'>"+safeEscape_(v.comentario||"—")+"</td>" +
      "</tr>";
  }).join("");

  var cuerpo =
    "<div style='font-family:Arial,sans-serif;max-width:680px;margin:0 auto'>" +
    "<div style='background:linear-gradient(135deg,#2D3748,#4A5568);padding:24px;border-radius:8px 8px 0 0;color:white'>" +
      "<h2 style='margin:0'>🗳️ Sistema de Votaciones OGA</h2>" +
      "<p style='margin:4px 0 0 0;opacity:.9'>Notificación de votos recibidos</p>" +
    "</div>" +
    "<div style='background:#f7fafc;padding:24px;border:1px solid #e2e8f0'>" +
      "<h3 style='color:#2D3748;margin-top:0'>📋 Información del Votante</h3>" +
      "<table style='width:100%;border-collapse:collapse;margin-bottom:20px'>" +
        "<tr><td style='padding:6px;font-weight:bold;width:160px;color:#718096'>Nombre:</td><td style='padding:6px'>"+safeEscape_(votante.nombre)+"</td></tr>" +
        "<tr><td style='padding:6px;font-weight:bold;color:#718096'>Institución:</td><td style='padding:6px'>"+safeEscape_(votante.institucion)+"</td></tr>" +
        "<tr><td style='padding:6px;font-weight:bold;color:#718096'>Correo:</td><td style='padding:6px'>"+safeEscape_(votante.email)+"</td></tr>" +
        "<tr><td style='padding:6px;font-weight:bold;color:#718096'>Rol:</td><td style='padding:6px'>"+safeEscape_(votante.rol)+"</td></tr>" +
        "<tr><td style='padding:6px;font-weight:bold;color:#718096'>Reunión:</td><td style='padding:6px'>"+safeEscape_(reunion)+"</td></tr>" +
        "<tr><td style='padding:6px;font-weight:bold;color:#718096'>Fecha/Hora:</td><td style='padding:6px'>"+new Date().toLocaleString("es-GT")+"</td></tr>" +
      "</table>" +
      "<h3 style='color:#2D3748'>📊 Votos Registrados (" + votosEnviados.length + ")</h3>" +
      "<table style='width:100%;border-collapse:collapse;margin:0 0 16px'>" +
        "<tr style='background:#edf2f7'>" +
          "<th style='padding:8px;text-align:left;font-size:12px;color:#718096'>REGISTRO</th>" +
          "<th style='padding:8px;text-align:left;font-size:12px;color:#718096'>TIPO DE DECISIÓN</th>" +
          "<th style='padding:8px;text-align:left;font-size:12px;color:#718096'>VOTO</th>" +
          "<th style='padding:8px;text-align:left;font-size:12px;color:#718096'>COMENTARIO</th>" +
        "</tr>" +
        filaVotos +
      "</table>" +
      (pendientes.length > 0
        ? "<div style='padding:12px;background:#EBF8FF;border-left:4px solid #3182CE;border-radius:4px'>" +
            "<p style='margin:0;font-weight:bold;color:#2C5282'>📌 Pendientes del votante: " + pendientes.join(", ") + "</p>" +
          "</div>"
        : "<div style='padding:12px;background:#F0FFF4;border-left:4px solid #38A169;border-radius:4px'>" +
            "<p style='margin:0;font-weight:bold;color:#276749'>🎉 Votante completó TODOS sus votos</p>" +
          "</div>") +
    "</div>" +
    "<div style='background:#edf2f7;padding:16px;text-align:center;font-size:12px;color:#718096;border-radius:0 0 8px 8px'>" +
      "<p style='margin:0'>Mensaje automático – Sistema de Votaciones OGA</p>" +
    "</div>" +
    "</div>";

  MailApp.sendEmail({
    to:       CONFIG.EMAIL_NOTIFICACIONES,
    subject:  asunto,
    htmlBody: cuerpo,
    name:     CONFIG.EMAIL_FROM_NAME
  });
  Logger.log("✉️ Correo admin enviado a: " + CONFIG.EMAIL_NOTIFICACIONES);
}

// ===================== OBTENCIÓN DE DATOS =====================

function obtenerDecisiones(numeroReunion) {
  try {
    var ss        = SpreadsheetApp.openById(CONFIG.AGENDA);
    var dataSheet = ss.getSheetByName(CONFIG.HOJA_RESPUESTAS);
    if (!dataSheet || dataSheet.getLastRow() <= 1) return [];

    var datos     = dataSheet.getRange(2, 1, dataSheet.getLastRow()-1, 15).getValues();
    var decisiones = [];

    for (var idx = 0; idx < datos.length; idx++) {
      var fila = datos[idx];
      if (fila.every(function(c){ return !c; })) continue;

      var solicitudCNA = String(fila[3]||"").trim();
      var acta         = String(fila[10]||"").trim();
      if (solicitudCNA !== "DECISION" || acta.indexOf(numeroReunion) === -1) continue;

      var adj1   = String(fila[6]||"").trim();
      var adj2   = String(fila[9]||"").trim();
      var enlaces = [];
      if (adj1) enlaces = enlaces.concat(adj1.split(",").map(function(e){ return e.trim(); }));
      if (adj2) enlaces = enlaces.concat(adj2.split(",").map(function(e){ return e.trim(); }));
      enlaces = enlaces.filter(function(v,i,a){ return a.indexOf(v)===i; });

      decisiones.push({
        id:                  idx+1,
        registroAcreditacion: String(fila[2]||""),
        solicitudCNA:         solicitudCNA,
        nombreExperto:        String(fila[4]||""),
        tipoDecision:         String(fila[5]||""),
        acta:                 acta,
        esquema:              String(fila[12]||"No especificado"),
        nombreEstablecimiento: String(fila[13]||"No especificado"),
        enlaceArchivos:       enlaces.join(" | "),
        resolucion:           String(fila[11]||"")
      });
    }
    return decisiones;
  } catch (err) {
    Logger.log("❌ obtenerDecisiones: " + err.message);
    return [];
  }
}

function obtenerDatosVisualizacion(reunion) {
  try {
    if (!reunion) return { success: false, message: "Parámetro reunión obligatorio", stats: [], dudas: {} };

    var stats = [];
    try {
      var est = obtenerEstadisticasDetalladasPorRegistro(reunion);
      stats   = (est && est.success && Array.isArray(est.registros)) ? est.registros : [];
    } catch(e) { Logger.log("❌ stats: " + e.message); }

    var dudas = {};
    try {
      dudas = obtenerDudasPorReunion(reunion) || {};
    } catch(e) { Logger.log("❌ dudas: " + e.message); }

    return {
      success: true,
      stats:   JSON.parse(JSON.stringify(stats)),
      dudas:   JSON.parse(JSON.stringify(dudas)),
      actasConsejo: obtenerActasConsejo(),
      message: "Datos cargados"
    };
  } catch (err) {
    return { success: false, message: "Error: " + err.message, stats: [], dudas: {} };
  }
}

function obtenerEstadisticasDetalladasPorRegistro(reunionNumero) {
  try {
    var etiqueta = "REU-" + reunionNumero;
    var sheet    = ensureHojaVotaciones_();
    if (sheet.getLastRow() <= 1) return { success: true, registros: [] };

    var datos  = sheet.getDataRange().getValues();
    var regMap = {};

    for (var i = 1; i < datos.length; i++) {
      if (String(datos[i][9]||"").trim() !== etiqueta) continue;

      var reg    = String(datos[i][3]||"").trim();
      var tipo   = String(datos[i][4]||"").trim();
      var vOrig  = String(datos[i][5]||"").trim();
      var voto   = vOrig.toLowerCase();
      var com    = String(datos[i][6]||"").trim();
      var inst   = String(datos[i][2]||"").trim();
      var nombre = String(datos[i][7]||"").trim();

      // ✅ Clave compuesta: registro + tipoDecision → cada combinación es independiente
      var clave = reg + "::" + tipo;

      if (!regMap[clave]) regMap[clave] = {
        clave:        clave,
        registro:     reg,
        tipoDecision: tipo,
        votos:        { aFavor: 0, enContra: 0, abstencion: 0 },
        comentarios:  [],
        votantes:     []
      };

      if      (voto === "a favor")              regMap[clave].votos.aFavor++;
      else if (voto === "en contra")            regMap[clave].votos.enContra++;
      else if (voto.indexOf("abst") !== -1)     regMap[clave].votos.abstencion++;

      if (com) regMap[clave].comentarios.push({ comentario: com, institucion: inst, nombre: nombre, voto: vOrig });
      regMap[clave].votantes.push({ nombre: nombre, institucion: inst, voto: vOrig });
    }

    var registros = Object.keys(regMap).map(function(clave) {
      var r = regMap[clave];
      r.totalVotos       = r.votos.aFavor + r.votos.enContra + r.votos.abstencion;
      r.porcentajeAFavor = r.totalVotos > 0 ? Math.round((r.votos.aFavor / r.totalVotos) * 100) : 0;
      return r;
    });

    return { success: true, registros: registros };
  } catch (err) {
    Logger.log("❌ estadísticas: " + err.message);
    return { success: false, message: err.message, registros: [] };
  }
}

function obtenerDudasPorReunion(reunion) {
  try {
    SEG_validarForumDudasFinal();

    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);

    if (!sheet || sheet.getLastRow() <= 1) {
      return {};
    }

    var headers = SEG_getHeaders_(sheet);

    var idxTimestamp = headers.indexOf("Timestamp");
    var idxReunion = headers.indexOf("Reunion");
    var idxRegistro = headers.indexOf("Registro_Acreditacion");
    var idxTipoDecision = headers.indexOf("TipoDecision");
    var idxUsuario = headers.indexOf("Usuario");
    var idxRol = headers.indexOf("Rol");
    var idxMensaje = headers.indexOf("Mensaje");
    var idxTipo = headers.indexOf("Tipo");
    var idxEmail = headers.indexOf("Email");
    var idxEstado = headers.indexOf("Estado");
    var idxPrioridad = headers.indexOf("Prioridad");
    var idxResponsable = headers.indexOf("Responsable");
    var idxRespuesta = headers.indexOf("Respuesta");
    var idxComentario = headers.indexOf("Comentario_Interno");
    var idxCerrado = headers.indexOf("Cerrado");

    var datos = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
      .getValues();

    var mapa = {};

    for (var i = 0; i < datos.length; i++) {
      if (String(datos[i][idxReunion] || "").trim() !== String(reunion || "").trim()) {
        continue;
      }

      var reg = String(datos[i][idxRegistro] || "").trim();
      var tipoDecision = String(datos[i][idxTipoDecision] || "").trim();
      var clave = reg + "::" + tipoDecision;

      if (!mapa[clave]) {
        mapa[clave] = [];
      }

      var ts = datos[i][idxTimestamp];
      var tsStr = "";

      try {
        if (ts instanceof Date && !isNaN(ts.getTime())) {
          tsStr = ts.toISOString();
        } else if (ts) {
          var p = new Date(ts);
          tsStr = !isNaN(p.getTime()) ? p.toISOString() : "";
        }
      } catch(e) {}

      mapa[clave].push({
        timestamp: tsStr,
        registro: reg,
        tipoDecision: tipoDecision,
        usuario: String(datos[i][idxUsuario] || "").trim(),
        rol: String(datos[i][idxRol] || "").trim(),
        mensaje: String(datos[i][idxMensaje] || "").trim(),
        tipo: String(datos[i][idxTipo] || "Pregunta").trim(),
        email: idxEmail >= 0 ? String(datos[i][idxEmail] || "").trim() : "",
        estado: idxEstado >= 0 ? String(datos[i][idxEstado] || "RECIBIDA").trim() : "RECIBIDA",
        prioridad: idxPrioridad >= 0 ? String(datos[i][idxPrioridad] || "MEDIA").trim() : "MEDIA",
        responsable: idxResponsable >= 0 ? String(datos[i][idxResponsable] || "Estefani Ajuchan").trim() : "Estefani Ajuchan",
        respuesta: idxRespuesta >= 0 ? String(datos[i][idxRespuesta] || "").trim() : "",
        comentarioInterno: idxComentario >= 0 ? String(datos[i][idxComentario] || "").trim() : "",
        cerrado: idxCerrado >= 0 ? String(datos[i][idxCerrado] || "").toUpperCase() === "TRUE" : false
      });
    }

    return mapa;
  } catch (err) {
    Logger.log("❌ obtenerDudasPorReunion: " + err.message);
    return {};
  }
}


// ===================== ACTAS DEL CONSEJO =====================

/**
 * Obtiene los documentos de Google Docs ubicados en la carpeta de actas del Consejo.
 * Se devuelve únicamente metadata segura para visualización en el HTML.
 * NOTA: el sistema no entrega URL de descarga; solo URL de preview embebible.
 */
function obtenerActasConsejo() {
  try {
    var folderId = String(CONFIG.ACTAS_CONSEJO_FOLDER_ID || "").trim();
    if (!folderId) {
      return {
        success: false,
        data: [],
        message: "No se configuró la carpeta de actas del Consejo."
      };
    }

    var folder = DriveApp.getFolderById(folderId);
    var files = folder.getFiles();
    var docs = [];

    while (files.hasNext()) {
      var file = files.next();
      var mime = file.getMimeType();

      // Solo documentos nativos de Google Docs, como fue solicitado.
      if (mime !== MimeType.GOOGLE_DOCS && mime !== "application/vnd.google-apps.document") {
        continue;
      }

      var id = file.getId();
      var name = file.getName();
      var updated = file.getLastUpdated();

      docs.push({
        id: id,
        nombre: name,
        mimeType: mime,
        actualizadoISO: updated ? updated.toISOString() : "",
        actualizadoTexto: updated ? Utilities.formatDate(updated, Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm") : "",
        previewUrl: "https://docs.google.com/document/d/" + encodeURIComponent(id) + "/preview"
      });
    }

    docs.sort(function(a, b) {
      return String(b.actualizadoISO || "").localeCompare(String(a.actualizadoISO || ""));
    });

    return {
      success: true,
      data: JSON.parse(JSON.stringify(docs)),
      total: docs.length,
      folderId: folderId,
      titulo: CONFIG.ACTAS_CONSEJO_TITULO || "Actas del Consejo",
      message: docs.length + " acta(s) encontrada(s)"
    };

  } catch (err) {
    Logger.log("❌ obtenerActasConsejo: " + (err && err.message ? err.message : err));
    return {
      success: false,
      data: [],
      message: "No fue posible cargar las actas del Consejo: " + String(err && err.message ? err.message : err)
    };
  }
}

/**
 * Prueba rápida desde el editor de Apps Script.
 */
function testActasConsejo() {
  var res = obtenerActasConsejo();
  Logger.log(JSON.stringify(res, null, 2));
  return res;
}


// ===================== DUDAS =====================

function registrarDuda(payload) {
  var lock = null;
  var lockAcquired = false;

  try {
    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(5000);

    if (!lockAcquired) {
      return { success: false, message: "Sistema ocupado. Intente de nuevo." };
    }

    payload = payload || {};
    SEG_validarForumDudasFinal();

    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
    var headers = SEG_getHeaders_(sheet);

    var ts = new Date();
    var tsStr = ts.toISOString();

    var row = new Array(headers.length).fill("");

    row[headers.indexOf("Timestamp")] = ts;
    row[headers.indexOf("Reunion")] = String(payload.reunion || "");
    row[headers.indexOf("Registro_Acreditacion")] = String(payload.registro || "");
    row[headers.indexOf("TipoDecision")] = String(payload.tipoDecision || "");
    row[headers.indexOf("Usuario")] = String(payload.usuario || "");
    row[headers.indexOf("Rol")] = String(payload.rol || "");
    row[headers.indexOf("Mensaje")] = String(payload.mensaje || "");
    row[headers.indexOf("Tipo")] = String(payload.tipo || "Pregunta");
    row[headers.indexOf("Email")] = String(payload.email || "");
    row[headers.indexOf("Estado")] = "RECIBIDA";
    row[headers.indexOf("IP")] = Session.getActiveUser().getEmail() || "";
    row[headers.indexOf("Prioridad")] = "MEDIA";
    row[headers.indexOf("Responsable")] = CONFIG.RESPONSABLE_SEGUIMIENTO_NOMBRE || "Estefani Ajuchan";
    row[headers.indexOf("Fecha_Limite")] = "";
    row[headers.indexOf("Respuesta")] = "";
    row[headers.indexOf("Ultima_Actualizacion")] = ts;
    row[headers.indexOf("Comentario_Interno")] = "";
    row[headers.indexOf("Cerrado")] = false;

    sheet.appendRow(row);
    SpreadsheetApp.flush();

    try { OGA_limpiarCacheRevisionRapida_(payload.reunion); } catch(cacheErr) {}

    try {
      enviarNotificacionDuda_(payload, ts);
    } catch(mailErr) {
      Logger.log("⚠️ Correo duda (no crítico): " + mailErr.message);
    }

    return {
      success: true,
      duda: {
        timestamp: tsStr,
        registro: String(payload.registro || ""),
        tipoDecision: String(payload.tipoDecision || ""),
        usuario: String(payload.usuario || ""),
        rol: String(payload.rol || ""),
        mensaje: String(payload.mensaje || ""),
        tipo: String(payload.tipo || "Pregunta"),
        estado: "RECIBIDA",
        prioridad: "MEDIA",
        responsable: CONFIG.RESPONSABLE_SEGUIMIENTO_NOMBRE || "Estefani Ajuchan"
      }
    };
  } catch (err) {
    Logger.log("❌ registrarDuda: " + err.message);
    return { success: false, message: "Error: " + err.message };
  } finally {
    if (lock && lockAcquired) { try { lock.releaseLock(); } catch(e) {} }
  }
}

function enviarNotificacionDuda_(payload, timestamp) {
  var asunto = "🔔 Nueva Consulta OGA – Reunión " + payload.reunion + " – " + payload.registro;
  var cuerpo =
    "<div style='font-family:Arial,sans-serif;max-width:600px;margin:0 auto'>" +
    "<div style='background:linear-gradient(135deg,#667eea,#764ba2);padding:20px;border-radius:8px 8px 0 0;color:white'>" +
      "<h2 style='margin:0'>🗳️ Sistema de Votaciones OGA</h2>" +
      "<p style='margin:4px 0 0 0;opacity:.9'>Nueva Consulta Registrada</p>" +
    "</div>" +
    "<div style='background:#f7fafc;padding:20px;border:1px solid #e2e8f0'>" +
      "<table style='width:100%;border-collapse:collapse'>" +
        "<tr><td style='padding:6px;font-weight:bold;width:150px;color:#4a5568'>📅 Reunión:</td><td style='padding:6px'><strong>"+safeEscape_(payload.reunion)+"</strong></td></tr>" +
        "<tr><td style='padding:6px;font-weight:bold;color:#4a5568'>📋 Registro:</td><td style='padding:6px'><strong>"+safeEscape_(payload.registro)+"</strong></td></tr>" +
        "<tr><td style='padding:6px;font-weight:bold;color:#4a5568'>👤 Usuario:</td><td style='padding:6px'>"+safeEscape_(payload.usuario)+"</td></tr>" +
        "<tr><td style='padding:6px;font-weight:bold;color:#4a5568'>🎯 Rol:</td><td style='padding:6px'>"+safeEscape_(payload.rol)+"</td></tr>" +
        "<tr><td style='padding:6px;font-weight:bold;color:#4a5568'>📧 Correo:</td><td style='padding:6px'>"+safeEscape_(payload.email)+"</td></tr>" +
        "<tr><td style='padding:6px;font-weight:bold;color:#4a5568'>🕐 Hora:</td><td style='padding:6px'>"+Utilities.formatDate(timestamp,Session.getScriptTimeZone(),"dd/MM/yyyy HH:mm:ss")+"</td></tr>" +
      "</table>" +
      "<div style='margin-top:16px;padding:12px;background:white;border-left:4px solid #667eea;border-radius:4px'>" +
        "<p style='margin:0;font-weight:bold;color:#4a5568'>💬 Consulta:</p>" +
        "<p style='margin:8px 0 0 0'>"+safeEscape_(payload.mensaje)+"</p>" +
      "</div>" +
      "<p style='margin-top:16px;padding:12px;background:#fff3cd;border-left:4px solid #ffc107;border-radius:4px;font-size:13px'>" +
        "<strong>⚠️ Acción requerida:</strong> Responda directamente a <strong>"+safeEscape_(payload.email)+"</strong>." +
      "</p>" +
    "</div>" +
    "<div style='background:#edf2f7;padding:12px;text-align:center;font-size:12px;color:#718096;border-radius:0 0 8px 8px'>" +
      "<p style='margin:0'>Mensaje automático – Sistema de Votaciones OGA</p>" +
    "</div>" +
    "</div>";

  MailApp.sendEmail({
    to:       CONFIG.EMAIL_NOTIFICACIONES,
    cc:       payload.email,
    subject:  asunto,
    htmlBody: cuerpo,
    name:     CONFIG.EMAIL_FROM_NAME
  });
}

// ===================== AUXILIARES =====================

function ensureHojaVotaciones_() {
  var ss    = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_VOTACIONES);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.HOJA_VOTACIONES);
    sheet.appendRow(CONFIG.HEADERS_VOTACIONES);
    sheet.getRange(1,1,1,CONFIG.HEADERS_VOTACIONES.length)
      .setFontWeight("bold").setBackground("#2D3748").setFontColor("#FFFFFF");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function obtenerMapaResolucionesPorReunion_(numeroReunion) {
  var map = {};
  try {
    var sheet = SpreadsheetApp.openById(CONFIG.AGENDA).getSheetByName(CONFIG.HOJA_RESPUESTAS);
    if (!sheet || sheet.getLastRow() <= 1) return map;
    var values = sheet.getRange(2,1,sheet.getLastRow()-1,14).getValues();
    for (var i = 0; i < values.length; i++) {
      var f = values[i];
      if (String(f[3]||"").trim()==="DECISION" && String(f[10]||"").trim().indexOf(numeroReunion)!==-1) {
        var reg = String(f[2]||"").trim();
        if (reg) map[reg] = String(f[11]||"").trim();
      }
    }
  } catch(e) { Logger.log("⚠️ mapaResol: " + e.message); }
  return map;
}

function construirLinkVotacion_(e, email, reunion) {
  try {
    if (typeof OGA_getVotingUrl_ === "function") {
      var url = OGA_getVotingUrl_(email, reunion);
      if (url) return url;
    }
  } catch (ogaUrlErr) {
    Logger.log("⚠️ construirLinkVotacion_ usando fallback: " + ogaUrlErr.message);
  }

  try {
    var base = ScriptApp.getService().getUrl();
    return base +
      "?email=" + encodeURIComponent(email || "") +
      "&reunion=" + encodeURIComponent(reunion || "");
  } catch (err) {
    Logger.log("❌ construirLinkVotacion_: " + err.message);
    return "";
  }
}

function safeEscape_(s) {
  return String(s||"")
    .replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

function crearPaginaError(titulo, mensaje) {
  var html = "<!DOCTYPE html><html lang='es'><head><meta charset='UTF-8'>" +
    "<meta name='viewport' content='width=device-width,initial-scale=1'>" +
    "<title>"+titulo+"</title>" +
    "<script src='https://cdn.tailwindcss.com'></script></head>" +
    "<body class='bg-gradient-to-br from-red-50 to-red-100 min-h-screen flex items-center justify-center p-6'>" +
    "<div class='max-w-md w-full bg-white rounded-2xl shadow-2xl p-8 text-center'>" +
    "<div class='inline-flex items-center justify-center w-20 h-20 bg-red-100 rounded-full mb-6'><span class='text-5xl'>❌</span></div>" +
    "<h1 class='text-2xl font-bold text-gray-900 mb-4'>"+titulo+"</h1>" +
    "<p class='text-gray-600 mb-8 leading-relaxed'>"+mensaje+"</p>" +
    "<button onclick='window.close()' class='w-full bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-lg'>Cerrar</button>" +
    "<p class='mt-4 text-xs text-gray-400'>Si el problema persiste, contacte al administrador</p>" +
    "</div></body></html>";
  return HtmlService.createHtmlOutput(html)
    .setTitle(titulo)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function autorizarPermisosVotacionesOGA() {
  const folderId = '1N7TDWty7Ud8l5fgqVBUHxRvPOrBOB1Yl';

  const resultado = {
    drive: false,
    spreadsheet: false,
    email: false,
    carpeta: '',
    archivos: 0,
    message: ''
  };

  try {
    // Fuerza permiso de Drive
    const folder = DriveApp.getFolderById(folderId);
    resultado.drive = true;
    resultado.carpeta = folder.getName();

    const files = folder.getFiles();
    let total = 0;

    while (files.hasNext()) {
      const file = files.next();
      Logger.log('Archivo encontrado: ' + file.getName() + ' | ' + file.getMimeType());
      total++;
    }

    resultado.archivos = total;

    // Fuerza permiso de Spreadsheet
    SpreadsheetApp.getActiveSpreadsheet();
    resultado.spreadsheet = true;

    // Fuerza permiso de correo
    MailApp.getRemainingDailyQuota();
    resultado.email = true;

    resultado.message = 'Permisos autorizados correctamente.';
    Logger.log(JSON.stringify(resultado, null, 2));

    return resultado;

  } catch (error) {
    resultado.message = 'Error autorizando permisos: ' + error.message;
    Logger.log(resultado.message);
    return resultado;
  }
}

// =====================================================================================
// SEGUIMIENTO VOTACIONES OGA - KANBAN + ACCESO OCULTO + RECORDATORIOS
// =====================================================================================

function SEG_getHeaders_(sheet) {
  return sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getValues()[0]
    .map(function(h) {
      return String(h || "").trim();
    });
}

function SEG_idx_(headers, name) {
  return headers.indexOf(name);
}

function SEG_response_(success, data, message) {
  return {
    success: success,
    data: data || null,
    message: message || ""
  };
}

function SEG_safeDateIso_(value) {
  try {
    if (value instanceof Date && !isNaN(value.getTime())) {
      return value.toISOString();
    }

    if (value) {
      var d = new Date(value);
      if (!isNaN(d.getTime())) {
        return d.toISOString();
      }
    }
  } catch(e) {}

  return "";
}

function SEG_uuid_(prefix) {
  return prefix + "-" + Utilities.getUuid().slice(0, 8).toUpperCase();
}

function SEG_usuarioActivo_() {
  try {
    return Session.getActiveUser().getEmail() || "webapp";
  } catch(e) {
    return "webapp";
  }
}

function SEG_validarForumDudasFinal() {
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);

  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.HOJA_DUDAS);
    sheet.appendRow(CONFIG.HEADERS_DUDAS);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(CONFIG.HEADERS_DUDAS);
  }

  CONFIG.HEADERS_DUDAS.forEach(function(nombre) {
    var actuales = sheet
      .getRange(1, 1, 1, sheet.getLastColumn())
      .getValues()[0]
      .map(function(h) {
        return String(h || "").trim();
      });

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

  return {
    success: true,
    message: "Forum_Dudas validado correctamente.",
    columnas: sheet.getLastColumn(),
    filas: sheet.getLastRow()
  };
}

function SEG_ensureRecordatoriosVotacion_() {
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_RECORDATORIOS_VOTACION);

  var headers = [
    "ID_Recordatorio",
    "Activo",
    "Reunion",
    "Titulo",
    "URL_Votacion",
    "Asunto",
    "Mensaje",
    "Cada_Horas",
    "Hora_Referencia",
    "Ultimo_Envio",
    "Proximo_Envio",
    "Total_Enviados",
    "Estado",
    "CC"
  ];

  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.HOJA_RECORDATORIOS_VOTACION);
    sheet.appendRow(headers);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  }

  headers.forEach(function(nombre) {
    var actuales = sheet
      .getRange(1, 1, 1, sheet.getLastColumn())
      .getValues()[0]
      .map(function(h) {
        return String(h || "").trim();
      });

    if (actuales.indexOf(nombre) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(nombre);
    }
  });

  sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .setFontWeight("bold")
    .setBackground("#1E3A8A")
    .setFontColor("#FFFFFF");

  sheet.setFrozenRows(1);

  return sheet;
}

function SEG_bitacoraSeguimiento_(accion, detalle, referencia) {
  try {
    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_BITACORA_SEGUIMIENTO);

    if (!sheet) {
      sheet = ss.insertSheet(CONFIG.HOJA_BITACORA_SEGUIMIENTO);
      sheet.appendRow([
        "Timestamp",
        "Usuario",
        "Accion",
        "Detalle",
        "Referencia"
      ]);

      sheet
        .getRange(1, 1, 1, 5)
        .setFontWeight("bold")
        .setBackground("#1E3A8A")
        .setFontColor("#FFFFFF");

      sheet.setFrozenRows(1);
    }

    sheet.appendRow([
      new Date(),
      SEG_usuarioActivo_(),
      accion,
      detalle,
      referencia || ""
    ]);
  } catch(e) {
    Logger.log("⚠️ SEG_bitacoraSeguimiento_: " + e.message);
  }
}

// =====================================================================================
// ACCESO OCULTO AL PANEL DE SEGUIMIENTO
// Se activa en votacion.html con Ctrl + L.
// El DPI no viaja en URL: solo valida, genera token temporal y redirige.
// =====================================================================================

function SEG_validarAccesoPanelSeguimiento(payload) {
  try {
    payload = payload || {};

    var email = String(payload.email || "").trim().toLowerCase();
    var dpi = String(payload.dpi || "").trim();

    if (!email) {
      return {
        success: false,
        message: "Debe ingresar el correo registrado en el padrón."
      };
    }

    if (!dpi) {
      return {
        success: false,
        message: "Debe ingresar el DPI registrado en el padrón."
      };
    }

    var validDpi = validarDPI(dpi, email);

    if (!validDpi || !validDpi.ok) {
      return {
        success: false,
        message: validDpi && validDpi.message ? validDpi.message : "DPI inválido."
      };
    }

    var permitido = SEG_esUsuarioSeguimientoAutorizado_(email, validDpi.nombre);

    if (!permitido) {
      return {
        success: false,
        message: "El DPI fue validado, pero este usuario no tiene permiso para entrar al panel de seguimiento."
      };
    }

    var token = Utilities.getUuid();

    var usuario = {
      email: email,
      nombre: validDpi.nombre,
      rol: validDpi.rol,
      institucion: validDpi.institucion,
      origen: validDpi.origen
    };

    CacheService
      .getScriptCache()
      .put(
        "SEG_PANEL_" + token,
        JSON.stringify(usuario),
        21600
      );

    var url = ScriptApp.getService().getUrl() +
      "?page=seguimientoVotaciones&access=" +
      encodeURIComponent(token);

    SEG_bitacoraSeguimiento_(
      "LOGIN_PANEL_SEGUIMIENTO",
      "Acceso autorizado para " + email,
      email
    );

    return {
      success: true,
      url: url,
      usuario: usuario,
      message: "Acceso autorizado."
    };

  } catch(err) {
    return {
      success: false,
      message: "Error validando acceso: " + err.message
    };
  }
}

function SEG_validarTokenPanelSeguimiento_(token) {
  try {
    token = String(token || "").trim();

    if (!token) {
      return {
        ok: false,
        message: "Token vacío."
      };
    }

    var raw = CacheService
      .getScriptCache()
      .get("SEG_PANEL_" + token);

    if (!raw) {
      return {
        ok: false,
        message: "Token vencido o inválido."
      };
    }

    var usuario = JSON.parse(raw);

    if (!usuario || !usuario.email) {
      return {
        ok: false,
        message: "Token inválido."
      };
    }

    return {
      ok: true,
      usuario: usuario
    };

  } catch(err) {
    return {
      ok: false,
      message: err.message
    };
  }
}

function SEG_esUsuarioSeguimientoAutorizado_(email, nombre) {
  email = String(email || "").trim().toLowerCase();
  nombre = String(nombre || "").trim().toLowerCase();

  var permitidos = CONFIG.ACCESO_SEGUIMIENTO_CORREOS || [];

  for (var i = 0; i < permitidos.length; i++) {
    if (email === String(permitidos[i] || "").trim().toLowerCase()) {
      return true;
    }
  }

  // Respaldo por nombre exacto en padrón para administradores principales.
  var nombreOk =
    (nombre.indexOf("estefani") !== -1 && nombre.indexOf("ajuchan") !== -1) ||
    (nombre.indexOf("carlos") !== -1 && nombre.indexOf("archila") !== -1) ||
    (nombre.indexOf("jonatan") !== -1 && nombre.indexOf("alvarado") !== -1);

  return nombreOk === true;
}

// =====================================================================================
// KANBAN DE CONSULTAS
// =====================================================================================

function SEG_inicializarSeguimientoVotaciones() {
  try {
    SEG_validarForumDudasFinal();
    SEG_ensureRecordatoriosVotacion_();

    MailApp.getRemainingDailyQuota();
    ScriptApp.getProjectTriggers();
    CacheService.getScriptCache().put("TEST_SEG", "OK", 60);

    SEG_bitacoraSeguimiento_(
      "INICIALIZAR_SEGUIMIENTO",
      "Se inicializaron hojas de seguimiento.",
      ""
    );

    return SEG_response_(
      true,
      null,
      "Seguimiento inicializado correctamente."
    );
  } catch(err) {
    return SEG_response_(false, null, err.message);
  }
}

function SEG_listarConsultasKanban(reunion) {
  try {
    SEG_validarForumDudasFinal();

    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);

    if (!sheet || sheet.getLastRow() <= 1) {
      return SEG_response_(true, [], "Sin consultas registradas.");
    }

    var headers = SEG_getHeaders_(sheet);
    var values = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
      .getValues();

    var idxTimestamp = headers.indexOf("Timestamp");
    var idxReunion = headers.indexOf("Reunion");
    var idxRegistro = headers.indexOf("Registro_Acreditacion");
    var idxTipoDecision = headers.indexOf("TipoDecision");
    var idxUsuario = headers.indexOf("Usuario");
    var idxRol = headers.indexOf("Rol");
    var idxMensaje = headers.indexOf("Mensaje");
    var idxTipo = headers.indexOf("Tipo");
    var idxEmail = headers.indexOf("Email");
    var idxEstado = headers.indexOf("Estado");
    var idxPrioridad = headers.indexOf("Prioridad");
    var idxResponsable = headers.indexOf("Responsable");
    var idxFechaLimite = headers.indexOf("Fecha_Limite");
    var idxRespuesta = headers.indexOf("Respuesta");
    var idxUltima = headers.indexOf("Ultima_Actualizacion");
    var idxComentario = headers.indexOf("Comentario_Interno");
    var idxCerrado = headers.indexOf("Cerrado");

    var filtroReunion = String(reunion || "").trim();
    var data = [];

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var rowNumber = i + 2;
      var rowReunion = String(row[idxReunion] || "").trim();

      if (filtroReunion && rowReunion !== filtroReunion) {
        continue;
      }

      var estado = idxEstado >= 0 ? String(row[idxEstado] || "").trim() : "";

      if (!estado) {
        if (idxCerrado >= 0 && String(row[idxCerrado] || "").toUpperCase() === "TRUE") {
          estado = "CERRADA";
        } else if (idxRespuesta >= 0 && String(row[idxRespuesta] || "").trim()) {
          estado = "RESPONDIDA";
        } else {
          estado = "RECIBIDA";
        }
      }

      data.push({
        id: "ROW-" + rowNumber,
        rowNumber: rowNumber,
        timestamp: SEG_safeDateIso_(row[idxTimestamp]),
        reunion: rowReunion,
        registro: String(row[idxRegistro] || "").trim(),
        tipoDecision: String(row[idxTipoDecision] || "").trim(),
        usuario: String(row[idxUsuario] || "").trim(),
        rol: String(row[idxRol] || "").trim(),
        mensaje: String(row[idxMensaje] || "").trim(),
        tipo: String(row[idxTipo] || "Pregunta").trim(),
        email: String(row[idxEmail] || "").trim(),
        estado: estado,
        prioridad: idxPrioridad >= 0 ? String(row[idxPrioridad] || "MEDIA").trim() : "MEDIA",
        responsable: idxResponsable >= 0 ? String(row[idxResponsable] || CONFIG.RESPONSABLE_SEGUIMIENTO_NOMBRE || "Estefani Ajuchan").trim() : "Estefani Ajuchan",
        fechaLimite: idxFechaLimite >= 0 ? SEG_safeDateIso_(row[idxFechaLimite]) : "",
        respuesta: idxRespuesta >= 0 ? String(row[idxRespuesta] || "").trim() : "",
        ultimaActualizacion: idxUltima >= 0 ? SEG_safeDateIso_(row[idxUltima]) : "",
        comentarioInterno: idxComentario >= 0 ? String(row[idxComentario] || "").trim() : "",
        cerrado: idxCerrado >= 0 ? String(row[idxCerrado] || "").toUpperCase() === "TRUE" : false,
        clave: String(row[idxRegistro] || "").trim() + "::" + String(row[idxTipoDecision] || "").trim()
      });
    }

    data.sort(function(a, b) {
      return new Date(b.timestamp || 0) - new Date(a.timestamp || 0);
    });

    return SEG_response_(true, data, "Consultas cargadas.");

  } catch(err) {
    return SEG_response_(false, [], err.message);
  }
}

function SEG_crearConsultaKanban(payload) {
  var lock = null;
  var lockAcquired = false;

  try {
    payload = payload || {};

    if (!payload.reunion) {
      return SEG_response_(false, null, "Debe indicar la reunión.");
    }

    if (!payload.registro) {
      return SEG_response_(false, null, "Debe indicar el registro de acreditación.");
    }

    if (!payload.mensaje) {
      return SEG_response_(false, null, "Debe ingresar la consulta.");
    }

    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(5000);

    if (!lockAcquired) {
      return SEG_response_(false, null, "Sistema ocupado. Intente nuevamente.");
    }

    SEG_validarForumDudasFinal();

    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
    var headers = SEG_getHeaders_(sheet);
    var ts = new Date();

    var row = new Array(headers.length).fill("");

    row[headers.indexOf("Timestamp")] = ts;
    row[headers.indexOf("Reunion")] = String(payload.reunion || "");
    row[headers.indexOf("Registro_Acreditacion")] = String(payload.registro || "");
    row[headers.indexOf("TipoDecision")] = String(payload.tipoDecision || "");
    row[headers.indexOf("Usuario")] = String(payload.usuario || "Usuario interno");
    row[headers.indexOf("Rol")] = String(payload.rol || "Seguimiento");
    row[headers.indexOf("Mensaje")] = String(payload.mensaje || "");
    row[headers.indexOf("Tipo")] = String(payload.tipo || "Pregunta");
    row[headers.indexOf("Email")] = String(payload.email || "");
    row[headers.indexOf("Estado")] = "RECIBIDA";
    row[headers.indexOf("IP")] = SEG_usuarioActivo_();
    row[headers.indexOf("Prioridad")] = String(payload.prioridad || "MEDIA");
    row[headers.indexOf("Responsable")] = String(payload.responsable || CONFIG.RESPONSABLE_SEGUIMIENTO_NOMBRE || "Estefani Ajuchan");
    row[headers.indexOf("Fecha_Limite")] = payload.fechaLimite || "";
    row[headers.indexOf("Respuesta")] = "";
    row[headers.indexOf("Ultima_Actualizacion")] = ts;
    row[headers.indexOf("Comentario_Interno")] = "";
    row[headers.indexOf("Cerrado")] = false;

    sheet.appendRow(row);
    SpreadsheetApp.flush();

    var rowNumber = sheet.getLastRow();

    try {
      SEG_notificarNuevaConsultaKanban_(payload, rowNumber);
    } catch(e) {
      Logger.log("⚠️ No se pudo notificar consulta Kanban: " + e.message);
    }

    SEG_bitacoraSeguimiento_(
      "CREAR_CONSULTA_KANBAN",
      "Consulta creada para reunión " + payload.reunion + ", registro " + payload.registro,
      "ROW-" + rowNumber
    );

    return SEG_response_(
      true,
      { rowNumber: rowNumber },
      "Consulta registrada correctamente."
    );

  } catch(err) {
    return SEG_response_(false, null, err.message);
  } finally {
    if (lock && lockAcquired) {
      try { lock.releaseLock(); } catch(e) {}
    }
  }
}

function SEG_actualizarEstadoConsulta(rowNumber, nuevoEstado) {
  try {
    rowNumber = Number(rowNumber);
    nuevoEstado = String(nuevoEstado || "").trim();

    if (!rowNumber || rowNumber < 2) {
      return SEG_response_(false, null, "Fila inválida.");
    }

    var estados = ["RECIBIDA", "EN_REVISION", "RESPONDIDA", "CERRADA"];

    if (estados.indexOf(nuevoEstado) === -1) {
      return SEG_response_(false, null, "Estado no permitido.");
    }

    SEG_validarForumDudasFinal();

    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
    var headers = SEG_getHeaders_(sheet);

    sheet.getRange(rowNumber, headers.indexOf("Estado") + 1).setValue(nuevoEstado);
    sheet.getRange(rowNumber, headers.indexOf("Responsable") + 1).setValue(CONFIG.RESPONSABLE_SEGUIMIENTO_NOMBRE || "Estefani Ajuchan");
    sheet.getRange(rowNumber, headers.indexOf("Ultima_Actualizacion") + 1).setValue(new Date());

    if (nuevoEstado === "CERRADA") {
      sheet.getRange(rowNumber, headers.indexOf("Cerrado") + 1).setValue(true);
    }

    SEG_bitacoraSeguimiento_(
      "MOVER_CONSULTA_KANBAN",
      "Consulta movida a " + nuevoEstado,
      "ROW-" + rowNumber
    );

    return SEG_response_(true, null, "Estado actualizado.");

  } catch(err) {
    return SEG_response_(false, null, err.message);
  }
}

function SEG_responderConsultaKanban(payload) {
  var lock = null;
  var lockAcquired = false;

  try {
    payload = payload || {};

    var rowNumber = Number(payload.rowNumber || payload.fila || 0);
    var respuesta = String(payload.respuesta || "").trim();
    var cerrar = payload.cerrar === true || String(payload.cerrar || "").toUpperCase() === "TRUE";

    if (!rowNumber || rowNumber < 2) {
      return {
        success: false,
        message: "No se recibió una fila válida para responder."
      };
    }

    if (!respuesta) {
      return {
        success: false,
        message: "Debe escribir una respuesta antes de enviar."
      };
    }

    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(8000);

    if (!lockAcquired) {
      return {
        success: false,
        message: "Sistema ocupado. Intente nuevamente."
      };
    }

    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);

    if (!sheet) {
      return {
        success: false,
        message: "No existe la hoja Forum_Dudas."
      };
    }

    var headers = sheet
      .getRange(1, 1, 1, sheet.getLastColumn())
      .getValues()[0]
      .map(function(h) {
        return String(h || "").trim();
      });

    function idx(nombre) {
      return headers.indexOf(nombre);
    }

    var idxTimestamp = idx("Timestamp");
    var idxReunion = idx("Reunion");
    var idxRegistro = idx("Registro_Acreditacion");
    var idxTipoDecision = idx("TipoDecision");
    var idxUsuario = idx("Usuario");
    var idxRol = idx("Rol");
    var idxMensaje = idx("Mensaje");
    var idxTipo = idx("Tipo");
    var idxEmail = idx("Email");
    var idxEstado = idx("Estado");
    var idxPrioridad = idx("Prioridad");
    var idxResponsable = idx("Responsable");
    var idxRespuesta = idx("Respuesta");
    var idxUltima = idx("Ultima_Actualizacion");
    var idxComentario = idx("Comentario_Interno");
    var idxCerrado = idx("Cerrado");

    if (idxEmail === -1) {
      return {
        success: false,
        message: "No existe la columna Email en Forum_Dudas."
      };
    }

    if (idxRespuesta === -1) {
      return {
        success: false,
        message: "No existe la columna Respuesta en Forum_Dudas."
      };
    }

    var row = sheet
      .getRange(rowNumber, 1, 1, sheet.getLastColumn())
      .getValues()[0];

    var correoDestino = String(row[idxEmail] || "").trim();
    var usuarioConsulta = idxUsuario >= 0 ? String(row[idxUsuario] || "").trim() : "";
    var reunion = idxReunion >= 0 ? String(row[idxReunion] || "").trim() : "";
    var registro = idxRegistro >= 0 ? String(row[idxRegistro] || "").trim() : "";
    var tipoDecision = idxTipoDecision >= 0 ? String(row[idxTipoDecision] || "").trim() : "";
    var mensajeOriginal = idxMensaje >= 0 ? String(row[idxMensaje] || "").trim() : "";
    var rol = idxRol >= 0 ? String(row[idxRol] || "").trim() : "";

    if (!correoDestino) {
      return {
        success: false,
        message: "La consulta no tiene correo registrado. No se puede enviar la respuesta."
      };
    }

    var nuevoEstado = cerrar ? "CERRADA" : "RESPONDIDA";
    var ahora = new Date();

    sheet.getRange(rowNumber, idxRespuesta + 1).setValue(respuesta);

    if (idxEstado >= 0) {
      sheet.getRange(rowNumber, idxEstado + 1).setValue(nuevoEstado);
    }

    if (idxResponsable >= 0) {
      sheet.getRange(rowNumber, idxResponsable + 1).setValue(
        CONFIG.RESPONSABLE_SEGUIMIENTO_NOMBRE || "Estefani Ajuchan"
      );
    }

    if (idxUltima >= 0) {
      sheet.getRange(rowNumber, idxUltima + 1).setValue(ahora);
    }

    if (idxCerrado >= 0) {
      sheet.getRange(rowNumber, idxCerrado + 1).setValue(cerrar);
    }

    SpreadsheetApp.flush();

    SEG_enviarCorreoRespuestaConsulta_({
      correoDestino: correoDestino,
      usuarioConsulta: usuarioConsulta,
      rol: rol,
      reunion: reunion,
      registro: registro,
      tipoDecision: tipoDecision,
      mensajeOriginal: mensajeOriginal,
      respuesta: respuesta,
      estado: nuevoEstado,
      fechaRespuesta: ahora
    });

    try {
      SEG_bitacoraSeguimiento_(
        "RESPUESTA_CONSULTA",
        "Respuesta enviada a " + correoDestino + " | Registro: " + registro + " | Estado: " + nuevoEstado,
        registro + "::" + tipoDecision
      );
    } catch (e) {
      Logger.log("Bitácora no crítica: " + e.message);
    }

    return {
      success: true,
      message: "Respuesta guardada y enviada correctamente a " + correoDestino + ".",
      data: {
        rowNumber: rowNumber,
        email: correoDestino,
        estado: nuevoEstado,
        respuesta: respuesta,
        cerrado: cerrar
      }
    };

  } catch (err) {
    Logger.log("❌ SEG_responderConsultaKanban: " + err.message);

    return {
      success: false,
      message: "Error al responder consulta: " + err.message
    };

  } finally {
    if (lock && lockAcquired) {
      try {
        lock.releaseLock();
      } catch (e) {}
    }
  }
}

function SEG_enviarCorreoRespuestaConsulta_(data) {
  data = data || {};

  var correoDestino = String(data.correoDestino || "").trim();

  if (!correoDestino) {
    throw new Error("No se recibió correo destino para enviar la respuesta.");
  }

  var asunto = "Respuesta a su consulta - Reunión " + data.reunion + " - " + data.registro;

  var cuerpo =
    "<div style='font-family:Arial,sans-serif;max-width:680px;margin:0 auto'>" +

      "<div style='background:linear-gradient(135deg,#1E3A8A,#2563EB);padding:24px;border-radius:10px 10px 0 0;color:white'>" +
        "<h2 style='margin:0'>💬 Respuesta a consulta</h2>" +
        "<p style='margin:6px 0 0 0;opacity:.9'>Sistema de Votaciones OGA</p>" +
      "</div>" +

      "<div style='background:#f8fafc;padding:24px;border:1px solid #e2e8f0'>" +

        "<p>Estimado/a <strong>" + safeEscape_(data.usuarioConsulta || "usuario") + "</strong>,</p>" +

        "<p>Se ha registrado una respuesta a la consulta realizada dentro del sistema de votaciones.</p>" +

        "<table style='width:100%;border-collapse:collapse;margin:18px 0;background:white;border:1px solid #e5e7eb'>" +
          "<tr>" +
            "<td style='padding:10px;font-weight:bold;color:#475569;width:180px;border-bottom:1px solid #e5e7eb'>Reunión:</td>" +
            "<td style='padding:10px;border-bottom:1px solid #e5e7eb'>" + safeEscape_(data.reunion) + "</td>" +
          "</tr>" +
          "<tr>" +
            "<td style='padding:10px;font-weight:bold;color:#475569;border-bottom:1px solid #e5e7eb'>Registro:</td>" +
            "<td style='padding:10px;border-bottom:1px solid #e5e7eb'>" + safeEscape_(data.registro) + "</td>" +
          "</tr>" +
          "<tr>" +
            "<td style='padding:10px;font-weight:bold;color:#475569;border-bottom:1px solid #e5e7eb'>Tipo de decisión:</td>" +
            "<td style='padding:10px;border-bottom:1px solid #e5e7eb'>" + safeEscape_(data.tipoDecision || "No especificado") + "</td>" +
          "</tr>" +
          "<tr>" +
            "<td style='padding:10px;font-weight:bold;color:#475569'>Estado:</td>" +
            "<td style='padding:10px'><strong>" + safeEscape_(data.estado) + "</strong></td>" +
          "</tr>" +
        "</table>" +

        "<div style='margin-top:18px;padding:16px;background:white;border-left:4px solid #64748b;border-radius:6px'>" +
          "<p style='margin:0 0 8px 0;font-weight:bold;color:#334155'>Consulta original:</p>" +
          "<p style='margin:0;color:#475569;line-height:1.5'>" + safeEscape_(data.mensajeOriginal || "") + "</p>" +
        "</div>" +

        "<div style='margin-top:18px;padding:18px;background:#eff6ff;border-left:4px solid #2563eb;border-radius:6px'>" +
          "<p style='margin:0 0 8px 0;font-weight:bold;color:#1e3a8a'>Respuesta:</p>" +
          "<p style='margin:0;color:#1e40af;line-height:1.6;white-space:pre-line'>" + safeEscape_(data.respuesta || "") + "</p>" +
        "</div>" +

        "<p style='margin-top:20px;font-size:13px;color:#64748b'>" +
          "Fecha de respuesta: " +
          Utilities.formatDate(data.fechaRespuesta || new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm:ss") +
        "</p>" +

      "</div>" +

      "<div style='background:#e2e8f0;padding:14px;text-align:center;font-size:12px;color:#64748b;border-radius:0 0 10px 10px'>" +
        "<p style='margin:0'>Mensaje automático - Sistema de Votaciones OGA</p>" +
      "</div>" +

    "</div>";

  MailApp.sendEmail({
    to: correoDestino,
    cc: CONFIG.EMAIL_NOTIFICACIONES || "",
    subject: asunto,
    htmlBody: cuerpo,
    name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA"
  });
}

function SEG_agregarComentarioInternoKanban(payload) {
  try {
    payload = payload || {};

    var rowNumber = Number(payload.rowNumber);
    var comentario = String(payload.comentario || "").trim();

    if (!rowNumber || rowNumber < 2) {
      return SEG_response_(false, null, "Fila inválida.");
    }

    if (!comentario) {
      return SEG_response_(false, null, "Debe ingresar un comentario.");
    }

    SEG_validarForumDudasFinal();

    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
    var headers = SEG_getHeaders_(sheet);

    var idxComentario = headers.indexOf("Comentario_Interno");
    var actual = String(sheet.getRange(rowNumber, idxComentario + 1).getValue() || "");

    var nuevo =
      "[" +
      Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm") +
      "] " +
      SEG_usuarioActivo_() +
      ": " +
      comentario;

    sheet
      .getRange(rowNumber, idxComentario + 1)
      .setValue(actual ? actual + "\n" + nuevo : nuevo);

    sheet
      .getRange(rowNumber, headers.indexOf("Ultima_Actualizacion") + 1)
      .setValue(new Date());

    SEG_bitacoraSeguimiento_(
      "COMENTARIO_INTERNO_KANBAN",
      comentario,
      "ROW-" + rowNumber
    );

    return SEG_response_(true, null, "Comentario agregado.");

  } catch(err) {
    return SEG_response_(false, null, err.message);
  }
}

function SEG_notificarNuevaConsultaKanban_(payload, rowNumber) {
  if (!CONFIG.RESPONSABLE_SEGUIMIENTO_CORREO) return;

  var asunto =
    "🔔 Nueva consulta previa a votación - Reunión " +
    payload.reunion +
    " - " +
    payload.registro;

  var html =
    "<div style='font-family:Arial,sans-serif;max-width:680px;margin:auto;color:#0f172a'>" +
    "<div style='background:#1E3A8A;color:white;padding:20px;border-radius:12px 12px 0 0'>" +
    "<h2 style='margin:0'>Seguimiento de Votaciones OGA</h2>" +
    "<p style='margin:4px 0 0'>Nueva consulta asignada a " + safeEscape_(CONFIG.RESPONSABLE_SEGUIMIENTO_NOMBRE || "Estefani Ajuchan") + "</p>" +
    "</div>" +
    "<div style='border:1px solid #dbeafe;padding:20px;border-radius:0 0 12px 12px'>" +
    "<p><b>Reunión:</b> " + safeEscape_(payload.reunion) + "</p>" +
    "<p><b>Registro:</b> " + safeEscape_(payload.registro) + "</p>" +
    "<p><b>Tipo decisión:</b> " + safeEscape_(payload.tipoDecision) + "</p>" +
    "<p><b>Usuario:</b> " + safeEscape_(payload.usuario) + "</p>" +
    "<p><b>Correo:</b> " + safeEscape_(payload.email) + "</p>" +
    "<p><b>Prioridad:</b> " + safeEscape_(payload.prioridad || "MEDIA") + "</p>" +
    "<div style='background:#f8fafc;border-left:4px solid #1E3A8A;padding:12px;margin-top:12px'>" +
    "<b>Consulta:</b><br>" + safeEscape_(payload.mensaje) +
    "</div>" +
    "<p style='font-size:12px;color:#64748b;margin-top:20px'>Referencia interna: ROW-" + rowNumber + "</p>" +
    "</div>" +
    "</div>";

  MailApp.sendEmail({
    to: CONFIG.RESPONSABLE_SEGUIMIENTO_CORREO,
    subject: asunto,
    htmlBody: html,
    name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA"
  });
}

function SEG_enviarRespuestaConsulta_(to, reunion, registro, tipoDecision, mensajeOriginal, respuesta) {
  var asunto =
    "Respuesta a consulta previa a votación - Reunión " +
    reunion +
    " - " +
    registro;

  var html =
    "<div style='font-family:Arial,sans-serif;max-width:680px;margin:auto;color:#0f172a'>" +
    "<div style='background:#2563EB;color:white;padding:20px;border-radius:12px 12px 0 0'>" +
    "<h2 style='margin:0'>Respuesta a consulta</h2>" +
    "<p style='margin:4px 0 0'>Sistema de Votaciones OGA</p>" +
    "</div>" +
    "<div style='border:1px solid #dbeafe;padding:20px;border-radius:0 0 12px 12px'>" +
    "<p><b>Reunión:</b> " + safeEscape_(reunion) + "</p>" +
    "<p><b>Registro:</b> " + safeEscape_(registro) + "</p>" +
    "<p><b>Tipo decisión:</b> " + safeEscape_(tipoDecision) + "</p>" +
    "<div style='background:#f8fafc;border-left:4px solid #94a3b8;padding:12px;margin-top:12px'>" +
    "<b>Consulta original:</b><br>" + safeEscape_(mensajeOriginal) +
    "</div>" +
    "<div style='background:#ecfdf5;border-left:4px solid #16a34a;padding:12px;margin-top:12px'>" +
    "<b>Respuesta:</b><br>" + safeEscape_(respuesta) +
    "</div>" +
    "</div>" +
    "</div>";

  MailApp.sendEmail({
    to: to,
    cc: CONFIG.RESPONSABLE_SEGUIMIENTO_CORREO || CONFIG.EMAIL_NOTIFICACIONES,
    subject: asunto,
    htmlBody: html,
    name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA"
  });
}

// =====================================================================================
// RECORDATORIOS DE VOTACIÓN CADA 48 HORAS
// =====================================================================================

function SEG_listarRecordatoriosVotacion() {
  try {
    var sheet = SEG_ensureRecordatoriosVotacion_();

    if (sheet.getLastRow() <= 1) {
      return SEG_response_(true, [], "Sin recordatorios.");
    }

    var headers = SEG_getHeaders_(sheet);

    var values = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
      .getValues();

    var data = values.map(function(row, i) {
      return {
        rowNumber: i + 2,
        id: String(row[headers.indexOf("ID_Recordatorio")] || ""),
        activo: row[headers.indexOf("Activo")] === true || String(row[headers.indexOf("Activo")]).toUpperCase() === "TRUE",
        reunion: String(row[headers.indexOf("Reunion")] || ""),
        titulo: String(row[headers.indexOf("Titulo")] || ""),
        url: String(row[headers.indexOf("URL_Votacion")] || ""),
        asunto: String(row[headers.indexOf("Asunto")] || ""),
        mensaje: String(row[headers.indexOf("Mensaje")] || ""),
        cadaHoras: Number(row[headers.indexOf("Cada_Horas")] || 48),
        horaReferencia: Number(row[headers.indexOf("Hora_Referencia")] || 10),
        ultimoEnvio: SEG_safeDateIso_(row[headers.indexOf("Ultimo_Envio")]),
        proximoEnvio: SEG_safeDateIso_(row[headers.indexOf("Proximo_Envio")]),
        totalEnviados: Number(row[headers.indexOf("Total_Enviados")] || 0),
        estado: String(row[headers.indexOf("Estado")] || "ACTIVO"),
        cc: String(row[headers.indexOf("CC")] || "")
      };
    });

    return SEG_response_(true, data, "Recordatorios cargados.");

  } catch(err) {
    return SEG_response_(false, [], err.message);
  }
}

function SEG_crearRecordatorioVotacion(payload) {
  try {
    payload = payload || {};

    if (!payload.reunion) {
      return SEG_response_(false, null, "Debe indicar la reunión.");
    }

    var sheet = SEG_ensureRecordatoriosVotacion_();
    var headers = SEG_getHeaders_(sheet);

    var id = SEG_uuid_("REM");
    var cadaHoras = Number(payload.cadaHoras || 48);
    var hora = Number(payload.horaReferencia || 10);
    var proximo = SEG_calcularProximoEnvio_(new Date(), hora, 0);

    var row = new Array(headers.length).fill("");

    row[headers.indexOf("ID_Recordatorio")] = id;
    row[headers.indexOf("Activo")] = true;
    row[headers.indexOf("Reunion")] = String(payload.reunion || "");
    row[headers.indexOf("Titulo")] = String(payload.titulo || ("Votación reunión " + payload.reunion));
    row[headers.indexOf("URL_Votacion")] = String(payload.url || "");
    row[headers.indexOf("Asunto")] = String(payload.asunto || ("Recordatorio de votación pendiente - Reunión " + payload.reunion));
    row[headers.indexOf("Mensaje")] = String(payload.mensaje || "Tiene una votación pendiente. Por favor ingrese al sistema y emita su voto.");
    row[headers.indexOf("Cada_Horas")] = cadaHoras;
    row[headers.indexOf("Hora_Referencia")] = hora;
    row[headers.indexOf("Ultimo_Envio")] = "";
    row[headers.indexOf("Proximo_Envio")] = proximo;
    row[headers.indexOf("Total_Enviados")] = 0;
    row[headers.indexOf("Estado")] = "ACTIVO";
    row[headers.indexOf("CC")] = String(payload.cc || "");

    sheet.appendRow(row);

    SEG_bitacoraSeguimiento_(
      "CREAR_RECORDATORIO_VOTACION",
      "Recordatorio creado para reunión " + payload.reunion,
      id
    );

    return SEG_response_(true, { id: id }, "Recordatorio creado correctamente.");

  } catch(err) {
    return SEG_response_(false, null, err.message);
  }
}

function SEG_cambiarEstadoRecordatorio(rowNumber, activo) {
  try {
    rowNumber = Number(rowNumber);

    if (!rowNumber || rowNumber < 2) {
      return SEG_response_(false, null, "Fila inválida.");
    }

    var sheet = SEG_ensureRecordatoriosVotacion_();
    var headers = SEG_getHeaders_(sheet);

    sheet.getRange(rowNumber, headers.indexOf("Activo") + 1).setValue(Boolean(activo));
    sheet.getRange(rowNumber, headers.indexOf("Estado") + 1).setValue(activo ? "ACTIVO" : "PAUSADO");

    return SEG_response_(true, null, "Recordatorio actualizado.");

  } catch(err) {
    return SEG_response_(false, null, err.message);
  }
}

function SEG_instalarTriggerRecordatorios48h() {
  try {
    SEG_eliminarTriggerRecordatorios48h();

    ScriptApp
      .newTrigger("SEG_jobRecordatoriosVotacion")
      .timeBased()
      .everyDays(1)
      .atHour(10)
      .nearMinute(0)
      .inTimezone("America/Guatemala")
      .create();

    SEG_bitacoraSeguimiento_(
      "INSTALAR_TRIGGER_RECORDATORIOS",
      "Trigger instalado diario a las 10:00. Valida 48 horas internamente.",
      ""
    );

    return SEG_response_(
      true,
      null,
      "Trigger instalado. Revisará todos los días cerca de las 10:00 a. m. y enviará solo si corresponden 48 horas."
    );

  } catch(err) {
    return SEG_response_(false, null, err.message);
  }
}

function SEG_eliminarTriggerRecordatorios48h() {
  var triggers = ScriptApp.getProjectTriggers();

  triggers.forEach(function(t) {
    if (t.getHandlerFunction() === "SEG_jobRecordatoriosVotacion") {
      ScriptApp.deleteTrigger(t);
    }
  });

  return SEG_response_(true, null, "Triggers de recordatorio eliminados.");
}

function SEG_ejecutarRecordatoriosManual() {
  SEG_jobRecordatoriosVotacion();

  return SEG_response_(
    true,
    null,
    "Ejecución manual finalizada. Revise la bitácora."
  );
}

function SEG_jobRecordatoriosVotacion() {
  var lock = null;
  var lockAcquired = false;

  try {
    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(30000);

    if (!lockAcquired) {
      Logger.log("⚠️ No se pudo obtener lock para recordatorios.");
      return;
    }

    var sheet = SEG_ensureRecordatoriosVotacion_();

    if (sheet.getLastRow() <= 1) {
      return;
    }

    var headers = SEG_getHeaders_(sheet);

    var values = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
      .getValues();

    var now = new Date();

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var rowNumber = i + 2;

      var activo = row[headers.indexOf("Activo")] === true || String(row[headers.indexOf("Activo")]).toUpperCase() === "TRUE";
      var estado = String(row[headers.indexOf("Estado")] || "").toUpperCase();

      if (!activo || estado === "FINALIZADO" || estado === "PAUSADO") {
        continue;
      }

      var proximo = row[headers.indexOf("Proximo_Envio")]
        ? new Date(row[headers.indexOf("Proximo_Envio")])
        : null;

      if (proximo && now < proximo) {
        continue;
      }

      var reunion = String(row[headers.indexOf("Reunion")] || "").trim();

      if (!reunion) {
        continue;
      }

      var rec = {
        rowNumber: rowNumber,
        id: String(row[headers.indexOf("ID_Recordatorio")] || ""),
        reunion: reunion,
        titulo: String(row[headers.indexOf("Titulo")] || ""),
        url: String(row[headers.indexOf("URL_Votacion")] || ""),
        asunto: String(row[headers.indexOf("Asunto")] || ""),
        mensaje: String(row[headers.indexOf("Mensaje")] || ""),
        cadaHoras: Number(row[headers.indexOf("Cada_Horas")] || 48),
        horaReferencia: Number(row[headers.indexOf("Hora_Referencia")] || 10),
        cc: String(row[headers.indexOf("CC")] || "")
      };

      var enviados = SEG_enviarRecordatoriosPendientes_(rec);

      var totalActual = Number(row[headers.indexOf("Total_Enviados")] || 0);
      var siguiente = SEG_calcularProximoEnvio_(now, rec.horaReferencia, rec.cadaHoras);

      sheet.getRange(rowNumber, headers.indexOf("Ultimo_Envio") + 1).setValue(now);
      sheet.getRange(rowNumber, headers.indexOf("Proximo_Envio") + 1).setValue(siguiente);
      sheet.getRange(rowNumber, headers.indexOf("Total_Enviados") + 1).setValue(totalActual + enviados);

      SEG_bitacoraSeguimiento_(
        "EJECUTAR_RECORDATORIO",
        "Reunión " + reunion + ". Correos enviados: " + enviados,
        rec.id
      );
    }

  } catch(err) {
    SEG_bitacoraSeguimiento_(
      "ERROR_JOB_RECORDATORIOS",
      err.message,
      ""
    );
  } finally {
    if (lock && lockAcquired) {
      try { lock.releaseLock(); } catch(e) {}
    }
  }
}

function SEG_enviarRecordatoriosPendientes_(rec) {
  var pendientes = SEG_obtenerPendientesPorVotante_(rec.reunion);
  var enviados = 0;

  pendientes.forEach(function(item) {
    try {
      SEG_enviarCorreoRecordatorioPendiente_(item, rec);
      enviados++;
      Utilities.sleep(250);
    } catch(e) {
      SEG_bitacoraSeguimiento_(
        "ERROR_ENVIO_RECORDATORIO",
        e.message,
        rec.reunion + " / " + item.email
      );
    }
  });

  return enviados;
}

function SEG_obtenerPendientesPorVotante_(reunion) {
  var decisiones = obtenerDecisiones(reunion);

  if (!decisiones || decisiones.length === 0) {
    return [];
  }

  var miembros = SEG_obtenerMiembrosAutorizados_();
  var result = [];

  miembros.forEach(function(m) {
    var previos = obtenerVotosPreviosVotante(m.email, reunion);
    var pendientes = [];

    decisiones.forEach(function(d) {
      var clave =
        String(d.registroAcreditacion || "").trim() +
        "::" +
        String(d.tipoDecision || "").trim();

      if (!previos[clave]) {
        pendientes.push({
          registro: String(d.registroAcreditacion || ""),
          tipoDecision: String(d.tipoDecision || ""),
          establecimiento: String(d.nombreEstablecimiento || "")
        });
      }
    });

    if (pendientes.length > 0) {
      result.push({
        email: m.email,
        nombre: m.nombre,
        rol: m.rol,
        institucion: m.institucion,
        pendientes: pendientes
      });
    }
  });

  return result;
}

function SEG_obtenerMiembrosAutorizados_() {
  var fuentes = [
    CONFIG.VOTANTES_PROD,
    CONFIG.VOTANTES_TEST
  ];

  var mapa = {};

  fuentes.forEach(function(id) {
    try {
      var ss = SpreadsheetApp.openById(id);
      var sheet = ss.getSheetByName(CONFIG.HOJA_MIEMBROS);

      if (!sheet || sheet.getLastRow() <= 1) {
        return;
      }

      var data = sheet.getDataRange().getValues();

      for (var i = 1; i < data.length; i++) {
        var fila = data[i];

        var emailPrincipal = String(fila[5] || "").trim().toLowerCase();
        var emailAlt1 = String(fila[7] || "").trim().toLowerCase();
        var emailAlt2 = String(fila[8] || "").trim().toLowerCase();

        var email = emailPrincipal || emailAlt1 || emailAlt2;

        if (!email || email.indexOf("@") === -1) {
          continue;
        }

        var nombre = [
          fila[0],
          fila[1],
          fila[2],
          fila[3]
        ].filter(function(x) {
          return Boolean(x);
        }).join(" ").replace(/\s+/g, " ").trim();

        if (!mapa[email]) {
          mapa[email] = {
            email: email,
            nombre: nombre,
            rol: String(fila[6] || ""),
            institucion: String(fila[9] || "")
          };
        }
      }

    } catch(e) {
      Logger.log("⚠️ Error leyendo miembros: " + e.message);
    }
  });

  return Object.keys(mapa).map(function(k) {
    return mapa[k];
  });
}

function SEG_enviarCorreoRecordatorioPendiente_(item, rec) {
  var link = rec.url;

  if (!link) {
    link =
      ScriptApp.getService().getUrl() +
      "?email=" +
      encodeURIComponent(item.email) +
      "&reunion=" +
      encodeURIComponent(rec.reunion);
  }

  var filas = item.pendientes.map(function(p) {
    return (
      "<tr>" +
      "<td style='padding:8px;border-bottom:1px solid #e5e7eb;font-weight:bold'>" + safeEscape_(p.registro) + "</td>" +
      "<td style='padding:8px;border-bottom:1px solid #e5e7eb'>" + safeEscape_(p.tipoDecision) + "</td>" +
      "<td style='padding:8px;border-bottom:1px solid #e5e7eb'>" + safeEscape_(p.establecimiento) + "</td>" +
      "</tr>"
    );
  }).join("");

  var html =
    "<div style='font-family:Arial,sans-serif;max-width:720px;margin:auto;color:#0f172a'>" +
    "<div style='background:#1E3A8A;color:white;padding:22px;border-radius:12px 12px 0 0'>" +
    "<h2 style='margin:0'>Recordatorio de votación pendiente</h2>" +
    "<p style='margin:4px 0 0'>Sistema de Votaciones OGA</p>" +
    "</div>" +
    "<div style='border:1px solid #dbeafe;padding:22px;border-radius:0 0 12px 12px'>" +
    "<p>Estimado/a <b>" + safeEscape_(item.nombre || item.email) + "</b>,</p>" +
    "<p>" + safeEscape_(rec.mensaje) + "</p>" +
    "<p><b>Reunión:</b> " + safeEscape_(rec.reunion) + "</p>" +
    "<p><b>Total pendiente:</b> " + item.pendientes.length + "</p>" +
    "<table style='width:100%;border-collapse:collapse;margin-top:14px'>" +
    "<tr style='background:#eff6ff'>" +
    "<th style='padding:8px;text-align:left'>Registro</th>" +
    "<th style='padding:8px;text-align:left'>Tipo decisión</th>" +
    "<th style='padding:8px;text-align:left'>Establecimiento</th>" +
    "</tr>" +
    filas +
    "</table>" +
    "<p style='margin-top:20px'>" +
    "<a href='" + safeEscape_(link) + "' style='background:#2563EB;color:white;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold'>Ingresar a votar</a>" +
    "</p>" +
    "<p style='font-size:12px;color:#64748b;margin-top:20px'>Este mensaje se genera automáticamente cada 48 horas mientras existan votos pendientes.</p>" +
    "</div>" +
    "</div>";

  var options = {
    to: item.email,
    subject: rec.asunto || ("Recordatorio de votación pendiente - Reunión " + rec.reunion),
    htmlBody: html,
    name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA"
  };

  if (rec.cc) {
    options.cc = rec.cc;
  }

  MailApp.sendEmail(options);
}

function SEG_calcularProximoEnvio_(baseDate, hora, horasExtra) {
  var d = new Date(baseDate);

  if (horasExtra && horasExtra > 0) {
    d = new Date(d.getTime() + horasExtra * 60 * 60 * 1000);
  }

  d.setHours(Number(hora || 10), 0, 0, 0);

  if (d <= baseDate) {
    d.setDate(d.getDate() + 1);
    d.setHours(Number(hora || 10), 0, 0, 0);
  }

  return d;
}

// =====================================================================================
// AUTORIZACIÓN COMPLETA
// Ejecutar una vez desde el editor después de pegar el archivo.
// =====================================================================================

function SEG_autorizarSeguimientoVotaciones() {
  SEG_inicializarSeguimientoVotaciones();

  MailApp.getRemainingDailyQuota();
  ScriptApp.getProjectTriggers();
  CacheService.getScriptCache().put("TEST_SEG", "OK", 60);

  return "Permisos de seguimiento autorizados correctamente.";
}

// =====================================================================================
// AUTORIZACIÓN MANUAL DE TRIGGERS Y PERMISOS SCRIPTAPP
// Ejecutar desde el editor de Apps Script después de actualizar appsscript.json.
// =====================================================================================

function FORZAR_AUTORIZACION_TRIGGER_SEGUIMIENTO() {
  var resultado = {
    spreadsheet: false,
    mail: false,
    scriptApp: false,
    cache: false,
    triggerPrueba: false,
    message: ""
  };

  try {
    SpreadsheetApp.openById(CONFIG.VOTACIONES).getName();
    resultado.spreadsheet = true;

    MailApp.getRemainingDailyQuota();
    resultado.mail = true;

    CacheService.getScriptCache().put("AUTH_TEST_SEGUIMIENTO", "OK", 60);
    resultado.cache = true;

    ScriptApp.getProjectTriggers();
    resultado.scriptApp = true;

    var tempTrigger = ScriptApp
      .newTrigger("SEG_jobRecordatoriosVotacion")
      .timeBased()
      .after(60 * 60 * 1000)
      .create();

    ScriptApp.deleteTrigger(tempTrigger);
    resultado.triggerPrueba = true;

    resultado.message = "Permisos autorizados correctamente. Ya puede instalar el trigger real.";
    Logger.log(JSON.stringify(resultado, null, 2));
    return resultado;

  } catch (error) {
    resultado.message = "Error autorizando permisos: " + error.message;
    Logger.log(JSON.stringify(resultado, null, 2));
    return resultado;
  }
}

function INSTALAR_TRIGGER_RECORDATORIOS_MANUAL() {
  try {
    var nombreFuncion = "SEG_jobRecordatoriosVotacion";
    var triggers = ScriptApp.getProjectTriggers();

    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === nombreFuncion) {
        ScriptApp.deleteTrigger(triggers[i]);
      }
    }

    var trigger = ScriptApp
      .newTrigger(nombreFuncion)
      .timeBased()
      .everyDays(1)
      .atHour(10)
      .inTimezone("America/Guatemala")
      .create();

    return {
      success: true,
      message: "Trigger instalado correctamente. Revisará recordatorios diariamente cerca de las 10:00 a. m.",
      triggerFunction: nombreFuncion,
      triggerId: trigger.getUniqueId()
    };

  } catch (error) {
    return {
      success: false,
      message: "Error instalando trigger manual: " + error.message
    };
  }
}


// =====================================================================================
// CAPA V2 - SUGERENCIAS INTERNAS ADMIN → OFICIAL + HILO PUBLICO/INTERNO + URL KANBAN
// Fecha integración QA: 2026-08-28
// Esta capa evoluciona el sistema existente sin eliminar la arquitectura previa.
// =====================================================================================

// --------------------- CONFIG V2 IDPOTENTE ---------------------
CONFIG.APP_URL = CONFIG.APP_URL || "https://script.google.com/macros/s/AKfycbyfTZH9vRveT6U9NnvacafGCMB4XHE2XE8yjK5j3C1TqodEljplVGWor9YjvjBCFC5NoA/exec";
CONFIG.EMAIL_CONSEJO = CONFIG.EMAIL_CONSEJO || "consejo@oga.org.gt";
CONFIG.HOJA_DUDAS_MENSAJES = CONFIG.HOJA_DUDAS_MENSAJES || "Forum_Dudas_Mensajes";
CONFIG.HOJA_USUARIOS_KANBAN = CONFIG.HOJA_USUARIOS_KANBAN || "Usuarios_Kanban";
CONFIG.ADMINISTRADORES = CONFIG.ADMINISTRADORES || [
  "carchila@oga.org.gt",
  "eajuchan@oga.org.gt",
  "jalvarado@oga.org.gt",
  "jalvarado.oga@gmail.com",
  "info@oga.org.gt"
];
CONFIG.DIRECTORIO_OGA = CONFIG.DIRECTORIO_OGA || [
  { nombre: "Addy Campos", correo: "acampos@oga.org.gt", rol: "OFICIAL" },
  { nombre: "Alberto Melendez", correo: "amelendez@oga.org.gt", rol: "OFICIAL" },
  { nombre: "Alex Pineda", correo: "ppineda@oga.org.gt", rol: "OFICIAL" },
  { nombre: "Boris Juárez", correo: "bjuarez@oga.org.gt", rol: "OFICIAL" },
  { nombre: "Carlos Archila", correo: "carchila@oga.org.gt", rol: "ADMINISTRADOR" },
  { nombre: "Duberly Barillas", correo: "dbarillas@oga.org.gt", rol: "OFICIAL" },
  { nombre: "Estefani Ajuchán", correo: "eajuchan@oga.org.gt", rol: "ADMINISTRADOR" },
  { nombre: "Gabriela Quevedo", correo: "gquevedo@oga.org.gt", rol: "OFICIAL" },
  { nombre: "Karla Santizo", correo: "ksantizo@oga.org.gt", rol: "OFICIAL" },
  { nombre: "Lidia Sanchez", correo: "lsanchez@oga.org.gt", rol: "OFICIAL" },
  { nombre: "Sindy Ochoa", correo: "sochoa@oga.org.gt", rol: "OFICIAL" },
  { nombre: "Michelle Menendez", correo: "mmenendez@oga.org.gt", rol: "OFICIAL" },
  { nombre: "Jonatan Alvarado", correo: "jalvarado@oga.org.gt", rol: "ADMINISTRADOR" },
  { nombre: "Info", correo: "info@oga.org.gt", rol: "ADMINISTRADOR" }
];

function OGA_getAppUrl_() {
  var url = String(CONFIG.APP_URL || "").trim();
  if (url && url.indexOf("CAMBIAR_URL_WEBAPP_AQUI") === -1) {
    return url.replace(/\/+$/, "");
  }
  try {
    return String(ScriptApp.getService().getUrl() || "").trim().replace(/\/+$/, "");
  } catch (e) {
    return "";
  }
}

function OGA_getKanbanUrl_(consultaId, mensajeId) {
  var url = OGA_getAppUrl_();
  var q = "?page=seguimientoVotaciones";
  if (consultaId) q += "&consulta=" + encodeURIComponent(consultaId);
  if (mensajeId) q += "&mensaje=" + encodeURIComponent(mensajeId);
  return url + q;
}

function OGA_getVotingUrl_(email, reunion) {
  return OGA_getAppUrl_() + "?email=" + encodeURIComponent(email || "") + "&reunion=" + encodeURIComponent(reunion || "");
}

function OGA_normalizar_(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function OGA_esAdministrador_(email) {
  email = String(email || "").trim().toLowerCase();
  var admins = CONFIG.ADMINISTRADORES || [];
  for (var i = 0; i < admins.length; i++) {
    if (email === String(admins[i] || "").trim().toLowerCase()) return true;
  }
  return false;
}

function OGA_buscarUsuarioDirectorio_(valor) {
  var q = OGA_normalizar_(valor);
  if (!q) return null;
  var dir = CONFIG.DIRECTORIO_OGA || [];
  for (var i = 0; i < dir.length; i++) {
    var u = dir[i];
    if (String(u.correo || "").trim().toLowerCase() === String(valor || "").trim().toLowerCase()) return u;
    if (OGA_normalizar_(u.nombre).indexOf(q) !== -1 || q.indexOf(OGA_normalizar_(u.nombre)) !== -1) return u;
  }
  return null;
}

function OGA_dedupEmails_(arr) {
  var seen = {};
  var out = [];
  (arr || []).forEach(function(email) {
    email = String(email || "").trim().toLowerCase();
    if (!email || seen[email]) return;
    seen[email] = true;
    out.push(email);
  });
  return out;
}

function OGA_adminEmails_(excluir) {
  excluir = OGA_dedupEmails_(excluir || []);
  var ex = {};
  excluir.forEach(function(e) { ex[e] = true; });
  var admins = CONFIG.ADMINISTRADORES || [];
  return OGA_dedupEmails_(admins).filter(function(e) { return !ex[e]; });
}

function OGA_pad_(num, len) {
  var s = String(num);
  while (s.length < len) s = "0" + s;
  return s;
}

function OGA_nextSequence_(key) {
  var props = PropertiesService.getScriptProperties();
  var n = Number(props.getProperty(key) || 0) + 1;
  props.setProperty(key, String(n));
  return n;
}

function OGA_generarConsultaId_() {
  return "CON-" + OGA_pad_(OGA_nextSequence_("OGA_CONSULTA_SEQ_V2"), 6);
}

function OGA_generarHiloId_() {
  return "HILO-" + Utilities.getUuid().slice(0, 8).toUpperCase();
}

function OGA_generarMensajeId_() {
  return "MSG-" + OGA_pad_(OGA_nextSequence_("OGA_MENSAJE_SEQ_V2"), 8);
}

function OGA_dudasHeadersV2_() {
  var base = CONFIG.HEADERS_DUDAS || [];
  var extras = [
    "Consulta_ID",
    "Hilo_ID",
    "Responsable_Email",
    "Responsable_Rol",
    "URL_Votacion",
    "Ultimo_Autor",
    "Ultimo_Autor_Email",
    "Respondido_Por",
    "Respondido_Por_Email",
    "Respondido_Por_Rol",
    "Cantidad_Mensajes",
    "Cantidad_Sugerencias",
    "Fecha_Ultima_Respuesta",
    "Fecha_Ultima_Sugerencia"
  ];
  var map = {};
  var out = [];
  base.concat(extras).forEach(function(h) {
    h = String(h || "").trim();
    if (h && !map[h]) { map[h] = true; out.push(h); }
  });
  return out;
}

function OGA_mensajesHeadersV2_() {
  return [
    "Mensaje_ID",
    "Consulta_ID",
    "Hilo_ID",
    "Timestamp",
    "Autor",
    "Autor_Email",
    "Autor_Rol",
    "Tipo_Mensaje",
    "Visibilidad",
    "Destinatario",
    "Destinatario_Email",
    "Mensaje",
    "Origen",
    "Estado",
    "Row_Consulta",
    "Leido",
    "Fecha_Lectura"
  ];
}

function OGA_usuariosKanbanHeaders_() {
  return [
    "ID_USUARIO",
    "NOMBRE",
    "CORREO",
    "PASSWORD_HASH",
    "SALT",
    "ROL",
    "ACTIVO",
    "PRIMER_ACCESO",
    "TOKEN_CONFIGURACION",
    "TOKEN_EXPIRA",
    "FECHA_CREACION",
    "ULTIMO_ACCESO",
    "ULTIMA_MODIFICACION"
  ];
}

function OGA_idx_(headers, name) { return headers.indexOf(name); }

function OGA_get_(row, headers, name) {
  var i = OGA_idx_(headers, name);
  return i >= 0 ? row[i] : "";
}

function OGA_setCell_(sheet, rowNumber, headers, name, value) {
  var i = OGA_idx_(headers, name);
  if (i >= 0) sheet.getRange(rowNumber, i + 1).setValue(value);
}

function OGA_ensureHeaders_(sheet, headers, bg) {
  if (!sheet) throw new Error("Hoja no válida para asegurar encabezados.");
  if (sheet.getLastRow() === 0) sheet.appendRow(headers);
  headers.forEach(function(nombre) {
    var actuales = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0]
      .map(function(h) { return String(h || "").trim(); });
    if (actuales.indexOf(nombre) === -1) sheet.getRange(1, sheet.getLastColumn() + 1).setValue(nombre);
  });
  sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .setFontWeight("bold")
    .setBackground(bg || "#1E3A8A")
    .setFontColor("#FFFFFF");
  sheet.setFrozenRows(1);
  SpreadsheetApp.flush();
  return sheet;
}

// Reemplaza/actualiza la función previa con estructura V2.
function SEG_validarForumDudasFinal() {
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
  if (!sheet) sheet = ss.insertSheet(CONFIG.HOJA_DUDAS);
  OGA_ensureHeaders_(sheet, OGA_dudasHeadersV2_(), "#1E3A8A");
  return {
    success: true,
    message: "Forum_Dudas validado correctamente con estructura V2.",
    columnas: sheet.getLastColumn(),
    filas: sheet.getLastRow()
  };
}

function SEG_ensureForumMensajes_() {
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS_MENSAJES);
  if (!sheet) sheet = ss.insertSheet(CONFIG.HOJA_DUDAS_MENSAJES);
  return OGA_ensureHeaders_(sheet, OGA_mensajesHeadersV2_(), "#334155");
}

function SEG_ensureUsuariosKanban_() {
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_USUARIOS_KANBAN);
  if (!sheet) sheet = ss.insertSheet(CONFIG.HOJA_USUARIOS_KANBAN);
  OGA_ensureHeaders_(sheet, OGA_usuariosKanbanHeaders_(), "#0F766E");

  var headers = SEG_getHeaders_(sheet);
  var idxCorreo = headers.indexOf("CORREO");
  var existentes = {};
  if (sheet.getLastRow() > 1) {
    var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    vals.forEach(function(r) { existentes[String(r[idxCorreo] || "").trim().toLowerCase()] = true; });
  }

  (CONFIG.DIRECTORIO_OGA || []).forEach(function(u) {
    var correo = String(u.correo || "").trim().toLowerCase();
    if (!correo || existentes[correo]) return;
    var row = new Array(headers.length).fill("");
    row[headers.indexOf("ID_USUARIO")] = "USR-" + Utilities.getUuid().slice(0, 8).toUpperCase();
    row[headers.indexOf("NOMBRE")] = u.nombre;
    row[headers.indexOf("CORREO")] = correo;
    row[headers.indexOf("PASSWORD_HASH")] = "";
    row[headers.indexOf("SALT")] = "";
    row[headers.indexOf("ROL")] = OGA_esAdministrador_(correo) ? "ADMINISTRADOR" : (u.rol || "OFICIAL");
    row[headers.indexOf("ACTIVO")] = true;
    row[headers.indexOf("PRIMER_ACCESO")] = true;
    row[headers.indexOf("FECHA_CREACION")] = new Date();
    row[headers.indexOf("ULTIMA_MODIFICACION")] = new Date();
    sheet.appendRow(row);
  });
  return sheet;
}

function OGA_obtenerResponsableExpediente_(reunion, registro, tipoDecision, payload) {
  payload = payload || {};
  if (payload.responsableEmail) {
    var u0 = OGA_buscarUsuarioDirectorio_(payload.responsableEmail);
    return { ok: true, nombre: payload.responsable || (u0 ? u0.nombre : payload.responsableEmail), correo: String(payload.responsableEmail).trim().toLowerCase(), rol: u0 ? u0.rol : "OFICIAL" };
  }
  if (payload.responsable) {
    var u1 = OGA_buscarUsuarioDirectorio_(payload.responsable);
    if (u1) return { ok: true, nombre: u1.nombre, correo: u1.correo, rol: u1.rol || "OFICIAL" };
  }

  try {
    var sheet = SpreadsheetApp.openById(CONFIG.AGENDA).getSheetByName(CONFIG.HOJA_RESPUESTAS);
    if (sheet && sheet.getLastRow() > 1) {
      var values = sheet.getDataRange().getValues();
      var dir = CONFIG.DIRECTORIO_OGA || [];
      for (var i = 1; i < values.length; i++) {
        var rowText = values[i].join(" ");
        var rowNorm = OGA_normalizar_(rowText);
        var coincideRegistro = rowNorm.indexOf(OGA_normalizar_(registro)) !== -1;
        var coincideReunion = !reunion || rowNorm.indexOf(OGA_normalizar_(reunion)) !== -1;
        var coincideTipo = !tipoDecision || rowNorm.indexOf(OGA_normalizar_(tipoDecision)) !== -1;
        if (coincideRegistro && coincideReunion && coincideTipo) {
          for (var d = 0; d < dir.length; d++) {
            var u = dir[d];
            if (rowNorm.indexOf(OGA_normalizar_(u.correo)) !== -1 || rowNorm.indexOf(OGA_normalizar_(u.nombre)) !== -1) {
              return { ok: true, nombre: u.nombre, correo: u.correo, rol: u.rol || "OFICIAL" };
            }
          }
        }
      }
    }
  } catch (err) {
    Logger.log("⚠️ OGA_obtenerResponsableExpediente_: " + err.message);
  }

  return { ok: false, nombre: "", correo: "", rol: "", message: "No se pudo identificar Responsable_Email para el expediente." };
}

function SEG_crearMensajeHilo_(msg) {
  msg = msg || {};
  var sheet = SEG_ensureForumMensajes_();
  var headers = SEG_getHeaders_(sheet);
  var mensajeId = msg.mensajeId || OGA_generarMensajeId_();
  var row = new Array(headers.length).fill("");
  row[headers.indexOf("Mensaje_ID")] = mensajeId;
  row[headers.indexOf("Consulta_ID")] = String(msg.consultaId || "");
  row[headers.indexOf("Hilo_ID")] = String(msg.hiloId || "");
  row[headers.indexOf("Timestamp")] = msg.timestamp || new Date();
  row[headers.indexOf("Autor")] = String(msg.autor || "");
  row[headers.indexOf("Autor_Email")] = String(msg.autorEmail || "").trim().toLowerCase();
  row[headers.indexOf("Autor_Rol")] = String(msg.autorRol || "");
  row[headers.indexOf("Tipo_Mensaje")] = String(msg.tipoMensaje || "PREGUNTA");
  row[headers.indexOf("Visibilidad")] = String(msg.visibilidad || "PUBLICA");
  row[headers.indexOf("Destinatario")] = String(msg.destinatario || "");
  row[headers.indexOf("Destinatario_Email")] = String(msg.destinatarioEmail || "").trim().toLowerCase();
  row[headers.indexOf("Mensaje")] = String(msg.mensaje || "");
  row[headers.indexOf("Origen")] = String(msg.origen || "KANBAN");
  row[headers.indexOf("Estado")] = String(msg.estado || "ACTIVO");
  row[headers.indexOf("Row_Consulta")] = msg.rowConsulta || "";
  row[headers.indexOf("Leido")] = false;
  row[headers.indexOf("Fecha_Lectura")] = "";
  sheet.appendRow(row);
  SpreadsheetApp.flush();
  return mensajeId;
}

function SEG_existeMensajeTipo_(consultaId, tipoMensaje) {
  var sheet = SEG_ensureForumMensajes_();
  if (sheet.getLastRow() <= 1) return false;
  var headers = SEG_getHeaders_(sheet);
  var idxConsulta = headers.indexOf("Consulta_ID");
  var idxTipo = headers.indexOf("Tipo_Mensaje");
  var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][idxConsulta] || "") === String(consultaId || "") && String(vals[i][idxTipo] || "") === String(tipoMensaje || "")) return true;
  }
  return false;
}

function SEG_obtenerHiloConsulta_(consultaId, includeInternal) {
  var sheet = SEG_ensureForumMensajes_();
  if (sheet.getLastRow() <= 1) return [];
  var headers = SEG_getHeaders_(sheet);
  var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    if (String(OGA_get_(r, headers, "Consulta_ID") || "") !== String(consultaId || "")) continue;
    var vis = String(OGA_get_(r, headers, "Visibilidad") || "PUBLICA").trim();
    if (!includeInternal && vis !== "PUBLICA") continue;
    out.push({
      mensajeId: String(OGA_get_(r, headers, "Mensaje_ID") || ""),
      consultaId: String(OGA_get_(r, headers, "Consulta_ID") || ""),
      hiloId: String(OGA_get_(r, headers, "Hilo_ID") || ""),
      timestamp: SEG_safeDateIso_(OGA_get_(r, headers, "Timestamp")),
      autor: String(OGA_get_(r, headers, "Autor") || ""),
      autorEmail: String(OGA_get_(r, headers, "Autor_Email") || ""),
      autorRol: String(OGA_get_(r, headers, "Autor_Rol") || ""),
      tipoMensaje: String(OGA_get_(r, headers, "Tipo_Mensaje") || ""),
      visibilidad: vis,
      destinatario: String(OGA_get_(r, headers, "Destinatario") || ""),
      destinatarioEmail: String(OGA_get_(r, headers, "Destinatario_Email") || ""),
      mensaje: String(OGA_get_(r, headers, "Mensaje") || ""),
      origen: String(OGA_get_(r, headers, "Origen") || ""),
      estado: String(OGA_get_(r, headers, "Estado") || "ACTIVO")
    });
  }
  out.sort(function(a, b) { return new Date(a.timestamp || 0) - new Date(b.timestamp || 0); });
  return out;
}

function SEG_actualizarContadoresConsulta_(rowNumber) {
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
  if (!sheet || rowNumber < 2) return;
  var headers = SEG_getHeaders_(sheet);
  var row = sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()).getValues()[0];
  var consultaId = String(OGA_get_(row, headers, "Consulta_ID") || "");
  if (!consultaId) return;
  var hilo = SEG_obtenerHiloConsulta_(consultaId, true);
  var sugerencias = hilo.filter(function(m) { return m.tipoMensaje === "SUGERENCIA_ADMIN"; });
  OGA_setCell_(sheet, rowNumber, headers, "Cantidad_Mensajes", hilo.length);
  OGA_setCell_(sheet, rowNumber, headers, "Cantidad_Sugerencias", sugerencias.length);
  if (hilo.length) {
    var last = hilo[hilo.length - 1];
    OGA_setCell_(sheet, rowNumber, headers, "Ultimo_Autor", last.autor);
    OGA_setCell_(sheet, rowNumber, headers, "Ultimo_Autor_Email", last.autorEmail);
    OGA_setCell_(sheet, rowNumber, headers, "Ultima_Actualizacion", new Date(last.timestamp));
  }
}

function SEG_actualizarEstructuraConsultasV2() {
  SEG_validarForumDudasFinal();
  SEG_ensureForumMensajes_();
  SEG_ensureUsuariosKanban_();

  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
  if (!sheet || sheet.getLastRow() <= 1) return SEG_response_(true, { migradas: 0 }, "Estructura V2 validada. Sin consultas para migrar.");

  var headers = SEG_getHeaders_(sheet);
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var migradas = 0;

  for (var i = 0; i < values.length; i++) {
    var rowNumber = i + 2;
    var row = values[i];
    var consultaId = String(OGA_get_(row, headers, "Consulta_ID") || "").trim();
    var hiloId = String(OGA_get_(row, headers, "Hilo_ID") || "").trim();
    var reunion = String(OGA_get_(row, headers, "Reunion") || "").trim();
    var registro = String(OGA_get_(row, headers, "Registro_Acreditacion") || "").trim();
    var tipoDecision = String(OGA_get_(row, headers, "TipoDecision") || "").trim();
    var usuario = String(OGA_get_(row, headers, "Usuario") || "").trim();
    var email = String(OGA_get_(row, headers, "Email") || "").trim().toLowerCase();
    var mensaje = String(OGA_get_(row, headers, "Mensaje") || "").trim();
    var respuesta = String(OGA_get_(row, headers, "Respuesta") || "").trim();
    var responsable = String(OGA_get_(row, headers, "Responsable") || "").trim();
    var responsableEmail = String(OGA_get_(row, headers, "Responsable_Email") || "").trim().toLowerCase();

    if (!consultaId) { consultaId = OGA_generarConsultaId_(); OGA_setCell_(sheet, rowNumber, headers, "Consulta_ID", consultaId); }
    if (!hiloId) { hiloId = OGA_generarHiloId_(); OGA_setCell_(sheet, rowNumber, headers, "Hilo_ID", hiloId); }
    if (!responsableEmail && responsable) {
      var u = OGA_buscarUsuarioDirectorio_(responsable);
      if (u) {
        responsableEmail = u.correo;
        OGA_setCell_(sheet, rowNumber, headers, "Responsable_Email", u.correo);
        OGA_setCell_(sheet, rowNumber, headers, "Responsable_Rol", u.rol || "OFICIAL");
      }
    }
    if (!String(OGA_get_(row, headers, "URL_Votacion") || "").trim()) {
      OGA_setCell_(sheet, rowNumber, headers, "URL_Votacion", OGA_getVotingUrl_(email, reunion));
    }
    if (!SEG_existeMensajeTipo_(consultaId, "PREGUNTA") && mensaje) {
      SEG_crearMensajeHilo_({
        consultaId: consultaId,
        hiloId: hiloId,
        timestamp: OGA_get_(row, headers, "Timestamp") || new Date(),
        autor: usuario,
        autorEmail: email,
        autorRol: String(OGA_get_(row, headers, "Rol") || "CONSEJO"),
        tipoMensaje: "PREGUNTA",
        visibilidad: "PUBLICA",
        destinatario: responsable,
        destinatarioEmail: responsableEmail,
        mensaje: mensaje,
        origen: "VOTACION",
        estado: "ACTIVO",
        rowConsulta: rowNumber
      });
    }
    if (!SEG_existeMensajeTipo_(consultaId, "RESPUESTA") && respuesta) {
      SEG_crearMensajeHilo_({
        consultaId: consultaId,
        hiloId: hiloId,
        timestamp: OGA_get_(row, headers, "Fecha_Ultima_Respuesta") || OGA_get_(row, headers, "Ultima_Actualizacion") || new Date(),
        autor: String(OGA_get_(row, headers, "Respondido_Por") || responsable || CONFIG.RESPONSABLE_SEGUIMIENTO_NOMBRE || "OGA"),
        autorEmail: String(OGA_get_(row, headers, "Respondido_Por_Email") || responsableEmail || ""),
        autorRol: String(OGA_get_(row, headers, "Respondido_Por_Rol") || "OFICIAL"),
        tipoMensaje: "RESPUESTA",
        visibilidad: "PUBLICA",
        destinatario: usuario,
        destinatarioEmail: email,
        mensaje: respuesta,
        origen: "KANBAN",
        estado: "ACTIVO",
        rowConsulta: rowNumber
      });
    }
    SEG_actualizarContadoresConsulta_(rowNumber);
    migradas++;
  }

  SEG_bitacoraSeguimiento_("MIGRACION_CONSULTAS_V2", "Estructura V2 validada/migrada. Filas: " + migradas, "Forum_Dudas");
  return SEG_response_(true, { migradas: migradas }, "Estructura V2 validada. Consultas revisadas: " + migradas);
}


// Router unificado: definido una sola vez en la sección ENTRYPOINT.



// construirLinkVotacion_ unificado: definido una sola vez en auxiliares.


function SEG_serializarConsultaV2_(row, headers, rowNumber, includeInternal) {
  var estado = String(OGA_get_(row, headers, "Estado") || "").trim();
  var cerrado = String(OGA_get_(row, headers, "Cerrado") || "").toUpperCase() === "TRUE";
  var respuesta = String(OGA_get_(row, headers, "Respuesta") || "").trim();
  if (!estado) estado = cerrado ? "CERRADA" : (respuesta ? "RESPONDIDA" : "RECIBIDA");
  var consultaId = String(OGA_get_(row, headers, "Consulta_ID") || "").trim();
  return {
    id: consultaId || ("ROW-" + rowNumber),
    consultaId: consultaId,
    hiloId: String(OGA_get_(row, headers, "Hilo_ID") || ""),
    rowNumber: rowNumber,
    timestamp: SEG_safeDateIso_(OGA_get_(row, headers, "Timestamp")),
    reunion: String(OGA_get_(row, headers, "Reunion") || "").trim(),
    registro: String(OGA_get_(row, headers, "Registro_Acreditacion") || "").trim(),
    tipoDecision: String(OGA_get_(row, headers, "TipoDecision") || "").trim(),
    usuario: String(OGA_get_(row, headers, "Usuario") || "").trim(),
    rol: String(OGA_get_(row, headers, "Rol") || "").trim(),
    mensaje: String(OGA_get_(row, headers, "Mensaje") || "").trim(),
    tipo: String(OGA_get_(row, headers, "Tipo") || "Pregunta").trim(),
    email: String(OGA_get_(row, headers, "Email") || "").trim().toLowerCase(),
    estado: estado,
    prioridad: String(OGA_get_(row, headers, "Prioridad") || "MEDIA").trim(),
    responsable: String(OGA_get_(row, headers, "Responsable") || "").trim(),
    responsableEmail: String(OGA_get_(row, headers, "Responsable_Email") || "").trim().toLowerCase(),
    responsableRol: String(OGA_get_(row, headers, "Responsable_Rol") || "OFICIAL").trim(),
    urlVotacion: String(OGA_get_(row, headers, "URL_Votacion") || "").trim(),
    respuesta: respuesta,
    comentarioInterno: String(OGA_get_(row, headers, "Comentario_Interno") || "").trim(),
    cerrado: cerrado,
    ultimaActualizacion: SEG_safeDateIso_(OGA_get_(row, headers, "Ultima_Actualizacion")),
    ultimoAutor: String(OGA_get_(row, headers, "Ultimo_Autor") || "").trim(),
    ultimoAutorEmail: String(OGA_get_(row, headers, "Ultimo_Autor_Email") || "").trim().toLowerCase(),
    respondidoPor: String(OGA_get_(row, headers, "Respondido_Por") || "").trim(),
    respondidoPorEmail: String(OGA_get_(row, headers, "Respondido_Por_Email") || "").trim().toLowerCase(),
    respondidoPorRol: String(OGA_get_(row, headers, "Respondido_Por_Rol") || "").trim(),
    cantidadMensajes: Number(OGA_get_(row, headers, "Cantidad_Mensajes") || 0),
    cantidadSugerencias: Number(OGA_get_(row, headers, "Cantidad_Sugerencias") || 0),
    fechaUltimaRespuesta: SEG_safeDateIso_(OGA_get_(row, headers, "Fecha_Ultima_Respuesta")),
    fechaUltimaSugerencia: SEG_safeDateIso_(OGA_get_(row, headers, "Fecha_Ultima_Sugerencia")),
    hilo: consultaId ? SEG_obtenerHiloConsulta_(consultaId, includeInternal) : []
  };
}

function SEG_getConsultaByRowOrId_(payload) {
  payload = payload || {};
  SEG_actualizarEstructuraConsultasV2();
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
  var headers = SEG_getHeaders_(sheet);
  var rowNumber = Number(payload.rowNumber || 0);
  var consultaId = String(payload.consultaId || "").trim();

  if (rowNumber && rowNumber >= 2) {
    var row = sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()).getValues()[0];
    return { ok: true, sheet: sheet, headers: headers, row: row, rowNumber: rowNumber, consulta: SEG_serializarConsultaV2_(row, headers, rowNumber, true) };
  }

  if (consultaId && sheet.getLastRow() > 1) {
    var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    var idxConsulta = headers.indexOf("Consulta_ID");
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][idxConsulta] || "").trim() === consultaId) {
        return { ok: true, sheet: sheet, headers: headers, row: vals[i], rowNumber: i + 2, consulta: SEG_serializarConsultaV2_(vals[i], headers, i + 2, true) };
      }
    }
  }
  return { ok: false, message: "Consulta no encontrada." };
}

function SEG_listarConsultasKanban(reunion) {
  try {
    SEG_actualizarEstructuraConsultasV2();
    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
    if (!sheet || sheet.getLastRow() <= 1) return SEG_response_(true, [], "Sin consultas registradas.");
    var headers = SEG_getHeaders_(sheet);
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    var filtroReunion = String(reunion || "").trim();
    var data = [];
    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var rowReunion = String(OGA_get_(row, headers, "Reunion") || "").trim();
      if (filtroReunion && rowReunion !== filtroReunion) continue;
      data.push(SEG_serializarConsultaV2_(row, headers, i + 2, true));
    }
    data.sort(function(a, b) { return new Date(b.ultimaActualizacion || b.timestamp || 0) - new Date(a.ultimaActualizacion || a.timestamp || 0); });
    return SEG_response_(true, JSON.parse(JSON.stringify(data)), data.length + " consulta(s) cargada(s).");
  } catch (err) {
    return SEG_response_(false, null, "Error listando Kanban V2: " + err.message);
  }
}

function registrarDuda(payload) {
  var lock = null;
  var lockAcquired = false;
  try {
    payload = payload || {};
    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(5000);
    if (!lockAcquired) return { success: false, message: "Sistema ocupado. Intente de nuevo." };

    SEG_actualizarEstructuraConsultasV2();
    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
    var headers = SEG_getHeaders_(sheet);
    var ts = new Date();
    var consultaId = OGA_generarConsultaId_();
    var hiloId = OGA_generarHiloId_();
    var responsable = OGA_obtenerResponsableExpediente_(payload.reunion, payload.registro, payload.tipoDecision, payload);
    var urlVotacion = OGA_getVotingUrl_(payload.email, payload.reunion);
    var row = new Array(headers.length).fill("");

    row[headers.indexOf("Timestamp")] = ts;
    row[headers.indexOf("Reunion")] = String(payload.reunion || "");
    row[headers.indexOf("Registro_Acreditacion")] = String(payload.registro || "");
    row[headers.indexOf("TipoDecision")] = String(payload.tipoDecision || "");
    row[headers.indexOf("Usuario")] = String(payload.usuario || "");
    row[headers.indexOf("Rol")] = String(payload.rol || "");
    row[headers.indexOf("Mensaje")] = String(payload.mensaje || "");
    row[headers.indexOf("Tipo")] = String(payload.tipo || "Pregunta");
    row[headers.indexOf("Email")] = String(payload.email || "").trim().toLowerCase();
    row[headers.indexOf("Estado")] = "RECIBIDA";
    row[headers.indexOf("IP")] = Session.getActiveUser().getEmail() || "";
    row[headers.indexOf("Prioridad")] = String(payload.prioridad || "MEDIA");
    row[headers.indexOf("Responsable")] = responsable.ok ? responsable.nombre : "RESPONSABLE_NO_ENCONTRADO";
    row[headers.indexOf("Fecha_Limite")] = "";
    row[headers.indexOf("Respuesta")] = "";
    row[headers.indexOf("Ultima_Actualizacion")] = ts;
    row[headers.indexOf("Comentario_Interno")] = "";
    row[headers.indexOf("Cerrado")] = false;
    row[headers.indexOf("Consulta_ID")] = consultaId;
    row[headers.indexOf("Hilo_ID")] = hiloId;
    row[headers.indexOf("Responsable_Email")] = responsable.ok ? responsable.correo : "";
    row[headers.indexOf("Responsable_Rol")] = responsable.ok ? responsable.rol : "";
    row[headers.indexOf("URL_Votacion")] = urlVotacion;
    row[headers.indexOf("Ultimo_Autor")] = String(payload.usuario || "");
    row[headers.indexOf("Ultimo_Autor_Email")] = String(payload.email || "").trim().toLowerCase();
    row[headers.indexOf("Cantidad_Mensajes")] = 1;
    row[headers.indexOf("Cantidad_Sugerencias")] = 0;

    sheet.appendRow(row);
    var rowNumber = sheet.getLastRow();

    SEG_crearMensajeHilo_({
      consultaId: consultaId,
      hiloId: hiloId,
      timestamp: ts,
      autor: String(payload.usuario || ""),
      autorEmail: String(payload.email || "").trim().toLowerCase(),
      autorRol: String(payload.rol || "CONSEJO"),
      tipoMensaje: "PREGUNTA",
      visibilidad: "PUBLICA",
      destinatario: responsable.ok ? responsable.nombre : "",
      destinatarioEmail: responsable.ok ? responsable.correo : "",
      mensaje: String(payload.mensaje || ""),
      origen: "VOTACION",
      estado: "ACTIVO",
      rowConsulta: rowNumber
    });

    if (responsable.ok && payload.modoQaNoEnviar !== true) {
      try { SEG_notificarNuevaConsultaOficial_(payload, consultaId, rowNumber, responsable); }
      catch (mailErr) { SEG_bitacoraSeguimiento_("EMAIL_ERROR", "No se pudo notificar nueva consulta al Oficial: " + mailErr.message, consultaId); }
    } else {
      SEG_bitacoraSeguimiento_("RESPONSABLE_NO_ENCONTRADO", "No se identificó responsable para " + payload.registro + " / " + payload.tipoDecision, consultaId);
      try { SEG_notificarResponsableNoEncontrado_(payload, consultaId); } catch (e) {}
    }

    SEG_bitacoraSeguimiento_("CONSULTA_CREADA", "Consulta creada desde votacion.html: " + consultaId, consultaId);

    return {
      success: true,
      duda: {
        consultaId: consultaId,
        hiloId: hiloId,
        timestamp: ts.toISOString(),
        registro: String(payload.registro || ""),
        tipoDecision: String(payload.tipoDecision || ""),
        usuario: String(payload.usuario || ""),
        rol: String(payload.rol || ""),
        mensaje: String(payload.mensaje || ""),
        tipo: String(payload.tipo || "Pregunta"),
        estado: "RECIBIDA",
        prioridad: String(payload.prioridad || "MEDIA"),
        responsable: responsable.ok ? responsable.nombre : "RESPONSABLE_NO_ENCONTRADO"
      }
    };
  } catch (err) {
    Logger.log("❌ registrarDuda V2: " + err.message);
    return { success: false, message: "Error: " + err.message };
  } finally {
    if (lock && lockAcquired) { try { lock.releaseLock(); } catch (e) {} }
  }
}

function SEG_notificarNuevaConsultaOficial_(payload, consultaId, rowNumber, responsable) {
  var to = responsable.correo;
  var cc = OGA_adminEmails_([to, payload.email]).join(",");
  var url = OGA_getKanbanUrl_(consultaId, "");
  var asunto = "[Consejo OGA][" + consultaId + "] Nueva consulta - " + String(payload.registro || "");
  var html =
    "<div style='font-family:Arial,sans-serif;max-width:700px;margin:0 auto;color:#0f172a'>" +
    "<div style='background:#1E3A8A;color:#fff;padding:24px;border-radius:12px 12px 0 0'>" +
    "<h2 style='margin:0'>OFICINA GUATEMALTECA DE ACREDITACIÓN</h2>" +
    "<p style='margin:6px 0 0'>Nueva consulta del Consejo</p>" +
    "</div>" +
    "<div style='border:1px solid #dbeafe;padding:24px;border-radius:0 0 12px 12px;background:#f8fafc'>" +
    "<p>Estimado/a <b>" + safeEscape_(responsable.nombre) + "</b>,</p>" +
    "<p>Se recibió una consulta relacionada con el expediente asignado.</p>" +
    OGA_emailTablaRef_({ Consulta: consultaId, Registro: payload.registro, Reunión: payload.reunion, "Tipo de decisión": payload.tipoDecision, "Oficial responsable": responsable.nombre, "Correo responsable": responsable.correo }) +
    "<div style='background:#fff;border-left:4px solid #2563eb;padding:14px;border-radius:6px;margin-top:16px'><b>Consulta original:</b><br>" + safeEscape_(payload.mensaje) + "</div>" +
    "<p style='margin-top:24px'><a href='" + safeEscape_(url) + "' style='background:#2563EB;color:white;text-decoration:none;padding:13px 18px;border-radius:8px;font-weight:bold'>VER Y RESPONDER CONSULTA</a></p>" +
    "</div></div>";
  var options = { to: to, subject: asunto, htmlBody: html, name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA" };
  if (cc) options.cc = cc;
  MailApp.sendEmail(options);
  SEG_bitacoraSeguimiento_("EMAIL_ENVIADO", "Nueva consulta enviada a Oficial: " + to, consultaId);
}

function SEG_notificarResponsableNoEncontrado_(payload, consultaId) {
  var to = OGA_adminEmails_([]).join(",");
  if (!to) return;
  MailApp.sendEmail({
    to: to,
    subject: "[Consejo OGA][" + consultaId + "] Responsable no encontrado - " + String(payload.registro || ""),
    htmlBody: "<p>No se pudo identificar el Oficial responsable para la consulta <b>" + safeEscape_(consultaId) + "</b>.</p>" + OGA_emailTablaRef_({ Registro: payload.registro, Reunión: payload.reunion, "Tipo de decisión": payload.tipoDecision }) + "<p>La consulta se conservó en el Kanban y requiere asignación manual.</p>",
    name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA"
  });
}

function OGA_emailTablaRef_(obj) {
  var html = "<table style='width:100%;border-collapse:collapse;margin:16px 0;background:#fff;border:1px solid #e2e8f0'>";
  Object.keys(obj).forEach(function(k) {
    html += "<tr><td style='padding:10px;font-weight:bold;color:#475569;width:190px;border-bottom:1px solid #e2e8f0'>" + safeEscape_(k) + ":</td><td style='padding:10px;border-bottom:1px solid #e2e8f0'>" + safeEscape_(obj[k] || "") + "</td></tr>";
  });
  html += "</table>";
  return html;
}

function obtenerDudasPorReunion(reunion) {
  try {
    SEG_actualizarEstructuraConsultasV2();
    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
    if (!sheet || sheet.getLastRow() <= 1) return {};
    var headers = SEG_getHeaders_(sheet);
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    var mapa = {};
    var filtro = String(reunion || "").trim();
    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      if (String(OGA_get_(row, headers, "Reunion") || "").trim() !== filtro) continue;
      var reg = String(OGA_get_(row, headers, "Registro_Acreditacion") || "").trim();
      var tipoDecision = String(OGA_get_(row, headers, "TipoDecision") || "").trim();
      var consultaId = String(OGA_get_(row, headers, "Consulta_ID") || "").trim();
      var clave = reg + "::" + tipoDecision;
      if (!mapa[clave]) mapa[clave] = [];
      var hiloPublico = consultaId ? SEG_obtenerHiloConsulta_(consultaId, false) : [];
      if (!hiloPublico.length) {
        hiloPublico = [{
          timestamp: SEG_safeDateIso_(OGA_get_(row, headers, "Timestamp")),
          autor: String(OGA_get_(row, headers, "Usuario") || ""),
          autorRol: String(OGA_get_(row, headers, "Rol") || ""),
          mensaje: String(OGA_get_(row, headers, "Mensaje") || ""),
          tipoMensaje: "PREGUNTA"
        }];
      }
      hiloPublico.forEach(function(m) {
        mapa[clave].push({
          timestamp: m.timestamp,
          registro: reg,
          tipoDecision: tipoDecision,
          consultaId: consultaId,
          usuario: m.autor || String(OGA_get_(row, headers, "Usuario") || ""),
          rol: m.autorRol || String(OGA_get_(row, headers, "Rol") || ""),
          mensaje: m.mensaje,
          tipo: m.tipoMensaje === "RESPUESTA" ? "Respuesta" : (m.tipoMensaje || "Pregunta"),
          email: String(OGA_get_(row, headers, "Email") || ""),
          estado: String(OGA_get_(row, headers, "Estado") || "RECIBIDA"),
          prioridad: String(OGA_get_(row, headers, "Prioridad") || "MEDIA"),
          responsable: String(OGA_get_(row, headers, "Responsable") || ""),
          respuesta: String(OGA_get_(row, headers, "Respuesta") || ""),
          comentarioInterno: "",
          cerrado: String(OGA_get_(row, headers, "Cerrado") || "").toUpperCase() === "TRUE"
        });
      });
    }
    return mapa;
  } catch (err) {
    Logger.log("❌ obtenerDudasPorReunion V2: " + err.message);
    return {};
  }
}

function SEG_crearConsultaKanban(payload) {
  payload = payload || {};
  payload.rol = payload.rol || "Seguimiento";
  if (!payload.email) payload.email = payload.autorEmail || "";
  return registrarDuda(payload);
}

function SEG_responderConsultaKanban(payload) {
  var lock = null;
  var lockAcquired = false;
  try {
    payload = payload || {};
    var respuesta = String(payload.respuesta || "").trim();
    var cerrar = payload.cerrar === true || String(payload.cerrar || "").toUpperCase() === "TRUE";
    if (!respuesta) return SEG_response_(false, null, "Debe escribir una respuesta antes de enviar.");
    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(8000);
    if (!lockAcquired) return SEG_response_(false, null, "Sistema ocupado. Intente nuevamente.");

    var found = SEG_getConsultaByRowOrId_(payload);
    if (!found.ok) return SEG_response_(false, null, found.message);
    var sheet = found.sheet, headers = found.headers, rowNumber = found.rowNumber, c = found.consulta;
    var correoDestino = c.email;
    if (!correoDestino) return SEG_response_(false, null, "La consulta no tiene correo del miembro del Consejo.");

    var autorNombre = String(payload.autorNombre || payload.autor || SEG_usuarioActivo_() || "OGA");
    var autorEmail = String(payload.autorEmail || SEG_usuarioActivo_() || "").trim().toLowerCase();
    var autorRol = OGA_esAdministrador_(autorEmail) ? "ADMINISTRADOR" : "OFICIAL";
    var nuevoEstado = cerrar ? "CERRADA" : "RESPONDIDA";
    var ahora = new Date();

    OGA_setCell_(sheet, rowNumber, headers, "Respuesta", respuesta);
    OGA_setCell_(sheet, rowNumber, headers, "Estado", nuevoEstado);
    OGA_setCell_(sheet, rowNumber, headers, "Ultima_Actualizacion", ahora);
    OGA_setCell_(sheet, rowNumber, headers, "Cerrado", cerrar);
    OGA_setCell_(sheet, rowNumber, headers, "Respondido_Por", autorNombre);
    OGA_setCell_(sheet, rowNumber, headers, "Respondido_Por_Email", autorEmail);
    OGA_setCell_(sheet, rowNumber, headers, "Respondido_Por_Rol", autorRol);
    OGA_setCell_(sheet, rowNumber, headers, "Fecha_Ultima_Respuesta", ahora);

    var msgId = SEG_crearMensajeHilo_({
      consultaId: c.consultaId,
      hiloId: c.hiloId,
      timestamp: ahora,
      autor: autorNombre,
      autorEmail: autorEmail,
      autorRol: autorRol,
      tipoMensaje: "RESPUESTA",
      visibilidad: "PUBLICA",
      destinatario: c.usuario,
      destinatarioEmail: c.email,
      mensaje: respuesta,
      origen: "KANBAN",
      estado: "ACTIVO",
      rowConsulta: rowNumber
    });
    SEG_actualizarContadoresConsulta_(rowNumber);

    var emailEnviado = false;
    try {
      SEG_enviarCorreoRespuestaConsejoV2_(c, respuesta, autorNombre, autorEmail, autorRol);
      emailEnviado = true;
      SEG_bitacoraSeguimiento_(autorRol === "ADMINISTRADOR" ? "RESPUESTA_ADMIN_ENVIADA" : "RESPUESTA_OFICIAL_ENVIADA", "Respuesta formal enviada al Consejo por " + autorNombre, c.consultaId);
    } catch (mailErr) {
      SEG_bitacoraSeguimiento_("EMAIL_ERROR", "Respuesta guardada pero falló correo al Consejo: " + mailErr.message, c.consultaId);
      return SEG_response_(true, { emailEnviado: false, mensajeId: msgId }, "Respuesta registrada correctamente, pero no fue posible enviar el correo al Consejo.");
    }

    return SEG_response_(true, { emailEnviado: emailEnviado, mensajeId: msgId }, "Respuesta guardada y enviada correctamente al Consejo.");
  } catch (err) {
    Logger.log("❌ SEG_responderConsultaKanban V2: " + err.message);
    return SEG_response_(false, null, "Error al responder consulta: " + err.message);
  } finally {
    if (lock && lockAcquired) { try { lock.releaseLock(); } catch (e) {} }
  }
}

function SEG_enviarCorreoRespuestaConsejoV2_(c, respuesta, autorNombre, autorEmail, autorRol) {
  var to = c.email;
  var cc = OGA_adminEmails_([to, autorEmail]).join(",");
  var url = c.urlVotacion || OGA_getVotingUrl_(to, c.reunion);
  var asunto = "[Consejo OGA][" + c.consultaId + "] Respuesta a consulta - " + c.registro;
  var html =
    "<div style='font-family:Arial,sans-serif;max-width:700px;margin:0 auto;color:#0f172a'>" +
    "<div style='background:#1E3A8A;color:#fff;padding:24px;border-radius:12px 12px 0 0'>" +
    "<h2 style='margin:0'>OFICINA GUATEMALTECA DE ACREDITACIÓN</h2>" +
    "<p style='margin:6px 0 0'>Respuesta a consulta del Consejo</p>" +
    "</div>" +
    "<div style='border:1px solid #dbeafe;padding:24px;border-radius:0 0 12px 12px;background:#f8fafc'>" +
    OGA_emailTablaRef_({ Consulta: c.consultaId, Registro: c.registro, Reunión: c.reunion, "Tipo de decisión": c.tipoDecision, "Oficial responsable": c.responsable, "Respuesta atendida por": autorNombre + " (" + autorRol + ")" }) +
    "<div style='background:#fff;border-left:4px solid #64748b;padding:14px;border-radius:6px;margin-top:16px'><b>Consulta original:</b><br>" + safeEscape_(c.mensaje) + "</div>" +
    "<div style='background:#eff6ff;border-left:4px solid #2563eb;padding:14px;border-radius:6px;margin-top:16px'><b>Respuesta:</b><br>" + safeEscape_(respuesta) + "</div>" +
    "<p style='margin-top:24px'><a href='" + safeEscape_(url) + "' style='background:#2563EB;color:white;text-decoration:none;padding:13px 18px;border-radius:8px;font-weight:bold'>VER RESPUESTA Y CONTINUAR CONSULTA</a></p>" +
    "</div></div>";
  var options = { to: to, subject: asunto, htmlBody: html, name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA" };
  if (cc) options.cc = cc;
  MailApp.sendEmail(options);
}

function SEG_sugerirRespuestaConsulta(payload) {
  var lock = null;
  var lockAcquired = false;
  var mensajeId = "";
  try {
    payload = payload || {};
    var sugerencia = String(payload.sugerencia || payload.mensaje || "").trim();
    if (!sugerencia) return SEG_response_(false, null, "Debe escribir la sugerencia para el Oficial.");

    var autorEmail = String(payload.autorEmail || "").trim().toLowerCase();
    var autorNombre = String(payload.autorNombre || payload.autor || autorEmail || "Administrador OGA").trim();
    if (!OGA_esAdministrador_(autorEmail)) return SEG_response_(false, null, "Solo un ADMINISTRADOR puede enviar sugerencias internas al Oficial.");

    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(8000);
    if (!lockAcquired) return SEG_response_(false, null, "Sistema ocupado. Intente nuevamente.");

    var found = SEG_getConsultaByRowOrId_(payload);
    if (!found.ok) return SEG_response_(false, null, found.message);
    var sheet = found.sheet, headers = found.headers, rowNumber = found.rowNumber, c = found.consulta;
    if (c.cerrado || c.estado === "CERRADA") return SEG_response_(false, null, "La consulta está cerrada. No se puede agregar una sugerencia.");
    if (!c.responsableEmail) return SEG_response_(false, null, "La consulta no tiene Responsable_Email. Asigne o complete el Oficial responsable antes de sugerir respuesta.");

    var ahora = new Date();
    mensajeId = SEG_crearMensajeHilo_({
      consultaId: c.consultaId,
      hiloId: c.hiloId,
      timestamp: ahora,
      autor: autorNombre,
      autorEmail: autorEmail,
      autorRol: "ADMINISTRADOR",
      tipoMensaje: "SUGERENCIA_ADMIN",
      visibilidad: "INTERNA_OGA",
      destinatario: c.responsable,
      destinatarioEmail: c.responsableEmail,
      mensaje: sugerencia,
      origen: "KANBAN",
      estado: "ACTIVO",
      rowConsulta: rowNumber
    });

    OGA_setCell_(sheet, rowNumber, headers, "Fecha_Ultima_Sugerencia", ahora);
    OGA_setCell_(sheet, rowNumber, headers, "Ultimo_Autor", autorNombre);
    OGA_setCell_(sheet, rowNumber, headers, "Ultimo_Autor_Email", autorEmail);
    OGA_setCell_(sheet, rowNumber, headers, "Ultima_Actualizacion", ahora);
    SEG_actualizarContadoresConsulta_(rowNumber);

    SEG_bitacoraSeguimiento_("SUGERENCIA_ADMIN_CREADA", "Sugerencia creada por " + autorNombre + " para " + c.responsableEmail, c.consultaId);

    if (payload.forzarErrorCorreo === true) throw new Error("Error de correo simulado para QA.");

    if (payload.modoQaNoEnviar === true) {
      SEG_bitacoraSeguimiento_("EMAIL_SUGERENCIA_SIMULADO", "QA sin envío real a " + c.responsableEmail, c.consultaId);
      return SEG_response_(true, { mensajeId: mensajeId, emailEnviado: false, qaSinEnvio: true, urlKanban: OGA_getKanbanUrl_(c.consultaId, mensajeId) }, "Sugerencia registrada correctamente. Envío de correo omitido por modo QA.");
    }

    try {
      SEG_enviarCorreoSugerenciaOficial_(c, sugerencia, autorNombre, autorEmail, mensajeId);
      SEG_bitacoraSeguimiento_("EMAIL_SUGERENCIA_ENVIADO", "Sugerencia enviada a " + c.responsableEmail + " por " + autorEmail, c.consultaId);
      SEG_bitacoraSeguimiento_("SUGERENCIA_ADMIN_NOTIFICADA", "Oficial notificado: " + c.responsableEmail, c.consultaId);
      return SEG_response_(true, { mensajeId: mensajeId, emailEnviado: true, urlKanban: OGA_getKanbanUrl_(c.consultaId, mensajeId) }, "Sugerencia registrada y enviada correctamente al Oficial responsable.");
    } catch (mailErr) {
      SEG_bitacoraSeguimiento_("EMAIL_SUGERENCIA_ERROR", "Sugerencia guardada, error correo: " + mailErr.message, c.consultaId);
      return SEG_response_(true, { mensajeId: mensajeId, emailEnviado: false, errorCorreo: mailErr.message }, "Sugerencia registrada correctamente, pero no fue posible enviar la notificación al Oficial.");
    }
  } catch (err) {
    if (mensajeId) {
      SEG_bitacoraSeguimiento_("EMAIL_SUGERENCIA_ERROR", "Sugerencia guardada, error posterior: " + err.message, String(payload.consultaId || payload.rowNumber || ""));
      return SEG_response_(true, { mensajeId: mensajeId, emailEnviado: false, errorCorreo: err.message }, "Sugerencia registrada correctamente, pero no fue posible enviar la notificación al Oficial.");
    }
    return SEG_response_(false, null, "Error creando sugerencia: " + err.message);
  } finally {
    if (lock && lockAcquired) { try { lock.releaseLock(); } catch (e) {} }
  }
}

function SEG_enviarCorreoSugerenciaOficial_(c, sugerencia, autorNombre, autorEmail, mensajeId) {
  var to = c.responsableEmail;
  var cc = OGA_adminEmails_([to, autorEmail]).join(",");
  var url = OGA_getKanbanUrl_(c.consultaId, mensajeId);
  var asunto = "[Consejo OGA][" + c.consultaId + "] SUGERENCIA INTERNA de respuesta - " + c.registro;
  var html =
    "<div style='font-family:Arial,sans-serif;max-width:720px;margin:0 auto;color:#0f172a'>" +
    "<div style='background:#1E3A8A;color:white;padding:24px;border-radius:12px 12px 0 0'>" +
    "<h2 style='margin:0'>OFICINA GUATEMALTECA DE ACREDITACIÓN</h2>" +
    "<p style='margin:8px 0 0;font-weight:bold'>Sugerencia interna de respuesta</p>" +
    "</div>" +
    "<div style='border:1px solid #dbeafe;padding:24px;border-radius:0 0 12px 12px;background:#f8fafc'>" +
    OGA_emailTablaRef_({ Consulta: c.consultaId, Registro: c.registro, Reunión: c.reunion, "Tipo de decisión": c.tipoDecision, "Oficial responsable": c.responsable, "Sugerencia realizada por": autorNombre + " / Administrador" }) +
    "<div style='background:#fff;border-left:4px solid #64748b;padding:14px;border-radius:6px;margin-top:16px'><b>Consulta original:</b><br>" + safeEscape_(c.mensaje) + "</div>" +
    "<div style='background:#fff7ed;border-left:4px solid #f59e0b;padding:16px;border-radius:6px;margin-top:16px'><b>💡 Sugerencia:</b><br><div style='white-space:pre-line;margin-top:8px'>" + safeEscape_(sugerencia) + "</div></div>" +
    "<div style='background:#fee2e2;border-left:4px solid #dc2626;padding:12px;border-radius:6px;margin-top:16px;color:#7f1d1d'>" +
    "<b>Importante:</b> Esta sugerencia es únicamente de uso interno de OGA. NO ha sido enviada al miembro del Consejo. Revise, complemente o modifique la propuesta antes de emitir una respuesta oficial." +
    "</div>" +
    "<p style='margin-top:24px'><a href='" + safeEscape_(url) + "' style='background:#2563EB;color:white;text-decoration:none;padding:13px 18px;border-radius:8px;font-weight:bold'>ABRIR CONSULTA EN KANBAN</a></p>" +
    "</div></div>";
  var options = { to: to, subject: asunto, htmlBody: html, name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA" };
  if (cc) options.cc = cc;
  MailApp.sendEmail(options);
}

function SEG_agregarComentarioInternoKanban(payload) {
  try {
    payload = payload || {};
    var rowNumber = Number(payload.rowNumber);
    var comentario = String(payload.comentario || "").trim();
    if (!rowNumber || rowNumber < 2) return SEG_response_(false, null, "Fila inválida.");
    if (!comentario) return SEG_response_(false, null, "Debe ingresar un comentario.");

    var found = SEG_getConsultaByRowOrId_({ rowNumber: rowNumber });
    if (!found.ok) return SEG_response_(false, null, found.message);
    var sheet = found.sheet, headers = found.headers, c = found.consulta;
    var autorNombre = String(payload.autorNombre || payload.autor || SEG_usuarioActivo_() || "OGA");
    var autorEmail = String(payload.autorEmail || SEG_usuarioActivo_() || "").trim().toLowerCase();
    var ahora = new Date();

    var actual = String(sheet.getRange(rowNumber, headers.indexOf("Comentario_Interno") + 1).getValue() || "");
    var nuevo = "[" + Utilities.formatDate(ahora, Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm") + "] " + autorNombre + ": " + comentario;
    sheet.getRange(rowNumber, headers.indexOf("Comentario_Interno") + 1).setValue(actual ? actual + "\n" + nuevo : nuevo);
    OGA_setCell_(sheet, rowNumber, headers, "Ultima_Actualizacion", ahora);

    SEG_crearMensajeHilo_({
      consultaId: c.consultaId,
      hiloId: c.hiloId,
      timestamp: ahora,
      autor: autorNombre,
      autorEmail: autorEmail,
      autorRol: OGA_esAdministrador_(autorEmail) ? "ADMINISTRADOR" : "OFICIAL",
      tipoMensaje: "COMENTARIO_INTERNO",
      visibilidad: "INTERNA_OGA",
      destinatario: "OGA",
      destinatarioEmail: "",
      mensaje: comentario,
      origen: "KANBAN",
      estado: "ACTIVO",
      rowConsulta: rowNumber
    });
    SEG_actualizarContadoresConsulta_(rowNumber);
    SEG_bitacoraSeguimiento_("COMENTARIO_INTERNO", comentario, c.consultaId);
    return SEG_response_(true, null, "Comentario interno agregado.");
  } catch (err) {
    return SEG_response_(false, null, err.message);
  }
}

function SEG_registrarUsoSugerenciaBorrador(payload) {
  payload = payload || {};
  SEG_bitacoraSeguimiento_("SUGERENCIA_USADA_COMO_BORRADOR", "Sugerencia usada como borrador por " + String(payload.usuarioEmail || ""), String(payload.consultaId || ""));
  return SEG_response_(true, null, "Uso como borrador registrado.");
}

// --------------------- QA 26-31 ---------------------
function QA_crearConsultaPruebaSugerencia_() {
  SEG_actualizarEstructuraConsultasV2();
  var payload = {
    reunion: "QA-2026",
    registro: "OGA-QA-SUG-001",
    tipoDecision: "Seguimiento QA",
    prioridad: "MEDIA",
    usuario: "Miembro Consejo QA",
    rol: "Consejo",
    email: "consejo.qa@example.com",
    mensaje: "Consulta QA para validar sugerencia interna al Oficial.",
    tipo: "Pregunta",
    responsable: "Michelle Menendez",
    responsableEmail: "mmenendez@oga.org.gt",
    modoQaNoEnviar: true
  };
  var res = registrarDuda(payload);
  if (!res.success) throw new Error(res.message);
  var found = SEG_getConsultaByRowOrId_({ consultaId: res.duda.consultaId });
  return found.consulta;
}

function QA_26_validarCorreoSugerenciaAlOficial() {
  var c = QA_crearConsultaPruebaSugerencia_();
  var res = SEG_sugerirRespuestaConsulta({ consultaId: c.consultaId, sugerencia: "QA: Se sugiere indicar que la evidencia correspondiente se encuentra documentada.", autorNombre: "Carlos Archila", autorEmail: "carchila@oga.org.gt", modoQaNoEnviar: true });
  return { success: !!res.success, consultaId: c.consultaId, responsableEmail: c.responsableEmail, resultado: res };
}

function QA_27_validarUrlSugerenciaAbreKanban() {
  var url = OGA_getKanbanUrl_("CON-000123", "MSG-00000001");
  return { success: url.indexOf("page=seguimientoVotaciones") !== -1 && url.indexOf("consulta=CON-000123") !== -1, url: url };
}

function QA_28_validarSugerenciaNoEnviaConsejo() {
  var c = QA_crearConsultaPruebaSugerencia_();
  var res = SEG_sugerirRespuestaConsulta({ consultaId: c.consultaId, sugerencia: "QA interna. No debe salir al Consejo.", autorNombre: "Carlos Archila", autorEmail: "carchila@oga.org.gt", modoQaNoEnviar: true });
  var hiloPublico = SEG_obtenerHiloConsulta_(c.consultaId, false);
  var aparece = hiloPublico.some(function(m) { return m.tipoMensaje === "SUGERENCIA_ADMIN"; });
  return { success: res.success && !aparece, consultaId: c.consultaId, sugerenciaVisiblePublica: aparece };
}

function QA_29_validarSugerenciaNoCambiaEstadoRespondida() {
  var c = QA_crearConsultaPruebaSugerencia_();
  var estadoAntes = c.estado;
  SEG_sugerirRespuestaConsulta({ consultaId: c.consultaId, sugerencia: "QA no cambia estado.", autorNombre: "Carlos Archila", autorEmail: "carchila@oga.org.gt", modoQaNoEnviar: true });
  var despues = SEG_getConsultaByRowOrId_({ consultaId: c.consultaId }).consulta;
  return { success: despues.estado === estadoAntes && despues.estado !== "RESPONDIDA", antes: estadoAntes, despues: despues.estado };
}

function QA_30_validarSugerenciaAbreConsultaDirecta() {
  var url = OGA_getKanbanUrl_("CON-000123", "MSG-00000001");
  return { success: url.indexOf("consulta=CON-000123") !== -1 && url.indexOf("mensaje=MSG-00000001") !== -1, url: url };
}

function QA_31_validarErrorCorreoNoPierdeSugerencia() {
  var c = QA_crearConsultaPruebaSugerencia_();
  var res = SEG_sugerirRespuestaConsulta({ consultaId: c.consultaId, sugerencia: "QA error correo no pierde sugerencia.", autorNombre: "Carlos Archila", autorEmail: "carchila@oga.org.gt", forzarErrorCorreo: true });
  var hilo = SEG_obtenerHiloConsulta_(c.consultaId, true);
  var guardada = hilo.some(function(m) { return m.tipoMensaje === "SUGERENCIA_ADMIN" && m.mensaje.indexOf("QA error correo") !== -1; });
  return { success: res.success && guardada && res.data && res.data.emailEnviado === false, resultado: res, sugerenciaGuardada: guardada };
}


// =====================================================================================
// OPTIMIZACIÓN QA V3 - KANBAN RÁPIDO + COLA DE CORREOS + BLOQUEO UI
// Fecha: 2026-08-28
// Objetivo:
//  - Evitar que la vista Kanban cargue el hilo completo de cada consulta.
//  - Evitar que Responder/Sugerir espere a MailApp.sendEmail.
//  - Guardar primero y encolar correos para envío por trigger.
//  - Mantener trazabilidad en Bitacora_Seguimiento_Votacion.
// =====================================================================================

CONFIG.HOJA_COLA_CORREOS_KANBAN = CONFIG.HOJA_COLA_CORREOS_KANBAN || "Cola_Correos_Kanban";

function SEG_ensureEstructuraConsultasV2Fast_() {
  try {
    var cache = CacheService.getScriptCache();
    if (cache.get("SEG_ESTRUCTURA_V2_FAST_OK") === "1") {
      return true;
    }

    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var dudas = ss.getSheetByName(CONFIG.HOJA_DUDAS);
    var mensajes = ss.getSheetByName(CONFIG.HOJA_DUDAS_MENSAJES);
    var usuarios = ss.getSheetByName(CONFIG.HOJA_USUARIOS_KANBAN);
    var cola = ss.getSheetByName(CONFIG.HOJA_COLA_CORREOS_KANBAN);

    if (!dudas || !mensajes || !usuarios) {
      SEG_actualizarEstructuraConsultasV2();
    }

    SEG_ensureColaCorreosKanban_();
    cache.put("SEG_ESTRUCTURA_V2_FAST_OK", "1", 600);
    return true;
  } catch (err) {
    // Si algo falla, usamos la migración completa como respaldo.
    try {
      SEG_actualizarEstructuraConsultasV2();
      SEG_ensureColaCorreosKanban_();
      CacheService.getScriptCache().put("SEG_ESTRUCTURA_V2_FAST_OK", "1", 300);
      return true;
    } catch (e) {
      throw err;
    }
  }
}

function SEG_limpiarCacheEstructuraV2() {
  CacheService.getScriptCache().remove("SEG_ESTRUCTURA_V2_FAST_OK");
  return { success: true, message: "Cache de estructura V2 limpiado." };
}

function SEG_ensureColaCorreosKanban_() {
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_COLA_CORREOS_KANBAN);
  var headers = [
    "EMAIL_ID",
    "Timestamp",
    "Estado",
    "Tipo",
    "Referencia",
    "To",
    "Cc",
    "Bcc",
    "Subject",
    "HtmlBody",
    "Name",
    "Intentos",
    "Ultimo_Error",
    "Fecha_Envio",
    "Creado_Por"
  ];

  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.HOJA_COLA_CORREOS_KANBAN);
    sheet.appendRow(headers);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  }

  OGA_ensureHeaders_(sheet, headers, "#7C2D12");
  return sheet;
}

function SEG_encolarCorreoKanban_(tipo, referencia, options, creadoPor) {
  options = options || {};
  var sheet = SEG_ensureColaCorreosKanban_();
  var headers = SEG_getHeaders_(sheet);
  var row = new Array(headers.length).fill("");
  var id = "MAIL-" + Utilities.getUuid().slice(0, 10).toUpperCase();

  row[headers.indexOf("EMAIL_ID")] = id;
  row[headers.indexOf("Timestamp")] = new Date();
  row[headers.indexOf("Estado")] = "PENDIENTE";
  row[headers.indexOf("Tipo")] = String(tipo || "GENERAL");
  row[headers.indexOf("Referencia")] = String(referencia || "");
  row[headers.indexOf("To")] = String(options.to || "");
  row[headers.indexOf("Cc")] = String(options.cc || "");
  row[headers.indexOf("Bcc")] = String(options.bcc || "");
  row[headers.indexOf("Subject")] = String(options.subject || "");
  row[headers.indexOf("HtmlBody")] = String(options.htmlBody || "");
  row[headers.indexOf("Name")] = String(options.name || CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA");
  row[headers.indexOf("Intentos")] = 0;
  row[headers.indexOf("Ultimo_Error")] = "";
  row[headers.indexOf("Fecha_Envio")] = "";
  row[headers.indexOf("Creado_Por")] = String(creadoPor || "Sistema");

  sheet.appendRow(row);
  SpreadsheetApp.flush();
  return id;
}

function SEG_procesarColaCorreosKanban(maxItems) {
  var lock = null;
  var lockAcquired = false;

  try {
    maxItems = Number(maxItems || 10);
    if (maxItems < 1) maxItems = 10;

    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(5000);
    if (!lockAcquired) {
      return { success: false, message: "La cola de correos ya está siendo procesada." };
    }

    var sheet = SEG_ensureColaCorreosKanban_();
    if (sheet.getLastRow() <= 1) {
      return { success: true, enviados: 0, errores: 0, message: "No hay correos pendientes." };
    }

    var headers = SEG_getHeaders_(sheet);
    function idx(nombre) { return headers.indexOf(nombre); }

    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    var enviados = 0;
    var errores = 0;

    for (var i = 0; i < values.length; i++) {
      if (enviados >= maxItems) break;

      var row = values[i];
      var rowNumber = i + 2;
      var estado = String(row[idx("Estado")] || "").trim().toUpperCase();
      var intentos = Number(row[idx("Intentos")] || 0);

      if (estado !== "PENDIENTE" && estado !== "ERROR_REINTENTAR") continue;
      if (intentos >= 3) continue;

      var to = String(row[idx("To")] || "").trim();
      var subject = String(row[idx("Subject")] || "").trim();
      var htmlBody = String(row[idx("HtmlBody")] || "");
      var cc = String(row[idx("Cc")] || "").trim();
      var bcc = String(row[idx("Bcc")] || "").trim();
      var name = String(row[idx("Name")] || CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA");
      var referencia = String(row[idx("Referencia")] || "");
      var emailId = String(row[idx("EMAIL_ID")] || "");

      try {
        if (!to) throw new Error("Correo destino vacío.");
        if (!subject) throw new Error("Asunto vacío.");
        if (!htmlBody) throw new Error("Cuerpo HTML vacío.");

        sheet.getRange(rowNumber, idx("Estado") + 1).setValue("ENVIANDO");
        SpreadsheetApp.flush();

        var options = { to: to, subject: subject, htmlBody: htmlBody, name: name };
        if (cc) options.cc = cc;
        if (bcc) options.bcc = bcc;

        MailApp.sendEmail(options);

        sheet.getRange(rowNumber, idx("Estado") + 1).setValue("ENVIADO");
        sheet.getRange(rowNumber, idx("Fecha_Envio") + 1).setValue(new Date());
        sheet.getRange(rowNumber, idx("Intentos") + 1).setValue(intentos + 1);
        sheet.getRange(rowNumber, idx("Ultimo_Error") + 1).setValue("");

        SEG_bitacoraSeguimiento_("EMAIL_ENVIADO", "Correo enviado desde cola: " + emailId + " | " + to, referencia);
        enviados++;
      } catch (mailErr) {
        errores++;
        sheet.getRange(rowNumber, idx("Estado") + 1).setValue(intentos + 1 >= 3 ? "ERROR_FINAL" : "ERROR_REINTENTAR");
        sheet.getRange(rowNumber, idx("Intentos") + 1).setValue(intentos + 1);
        sheet.getRange(rowNumber, idx("Ultimo_Error") + 1).setValue(String(mailErr.message || mailErr));
        SEG_bitacoraSeguimiento_("EMAIL_ERROR", "Error en cola " + emailId + ": " + String(mailErr.message || mailErr), referencia);
      }
    }

    return {
      success: true,
      enviados: enviados,
      errores: errores,
      message: "Cola procesada. Enviados: " + enviados + ", errores: " + errores + "."
    };
  } catch (err) {
    return { success: false, message: "Error procesando cola: " + err.message };
  } finally {
    if (lock && lockAcquired) { try { lock.releaseLock(); } catch (e) {} }
  }
}

function SEG_jobColaCorreosKanban() {
  return SEG_procesarColaCorreosKanban(15);
}

function SEG_procesarColaCorreosKanbanManual() {
  return SEG_procesarColaCorreosKanban(25);
}

function SEG_instalarTriggerColaCorreosKanban() {
  try {
    var fn = "SEG_jobColaCorreosKanban";
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === fn) {
        ScriptApp.deleteTrigger(triggers[i]);
      }
    }

    var trigger = ScriptApp
      .newTrigger(fn)
      .timeBased()
      .everyMinutes(5)
      .create();

    return {
      success: true,
      triggerId: trigger.getUniqueId(),
      message: "Trigger de cola de correos instalado. Procesará pendientes cada 5 minutos."
    };
  } catch (err) {
    return { success: false, message: "Error instalando trigger de cola: " + err.message };
  }
}

function SEG_eliminarTriggerColaCorreosKanban() {
  try {
    var fn = "SEG_jobColaCorreosKanban";
    var triggers = ScriptApp.getProjectTriggers();
    var borrados = 0;
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === fn) {
        ScriptApp.deleteTrigger(triggers[i]);
        borrados++;
      }
    }
    return { success: true, borrados: borrados, message: "Triggers de cola eliminados: " + borrados };
  } catch (err) {
    return { success: false, message: "Error eliminando trigger de cola: " + err.message };
  }
}

function SEG_obtenerResumenColaCorreosKanban() {
  try {
    var sheet = SEG_ensureColaCorreosKanban_();
    if (sheet.getLastRow() <= 1) return { success: true, data: {}, message: "Cola vacía." };
    var headers = SEG_getHeaders_(sheet);
    var idxEstado = headers.indexOf("Estado");
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    var resumen = {};
    values.forEach(function(r) {
      var e = String(r[idxEstado] || "SIN_ESTADO").trim();
      resumen[e] = (resumen[e] || 0) + 1;
    });
    return { success: true, data: resumen, message: "Resumen de cola generado." };
  } catch (err) {
    return { success: false, message: err.message };
  }
}

function SEG_serializarConsultaResumenRapido_(row, headers, rowNumber) {
  var consultaId = String(OGA_get_(row, headers, "Consulta_ID") || "").trim();
  var hiloId = String(OGA_get_(row, headers, "Hilo_ID") || "").trim();
  var estado = String(OGA_get_(row, headers, "Estado") || "RECIBIDA").trim() || "RECIBIDA";
  var respuesta = String(OGA_get_(row, headers, "Respuesta") || "").trim();
  var cerrado = String(OGA_get_(row, headers, "Cerrado") || "").toUpperCase() === "TRUE" || OGA_get_(row, headers, "Cerrado") === true;

  return {
    id: consultaId || ("ROW-" + rowNumber),
    rowNumber: rowNumber,
    consultaId: consultaId,
    hiloId: hiloId,
    timestamp: SEG_safeDateIso_(OGA_get_(row, headers, "Timestamp")),
    reunion: String(OGA_get_(row, headers, "Reunion") || "").trim(),
    registro: String(OGA_get_(row, headers, "Registro_Acreditacion") || "").trim(),
    tipoDecision: String(OGA_get_(row, headers, "TipoDecision") || "").trim(),
    usuario: String(OGA_get_(row, headers, "Usuario") || "").trim(),
    rol: String(OGA_get_(row, headers, "Rol") || "").trim(),
    mensaje: String(OGA_get_(row, headers, "Mensaje") || "").trim(),
    tipo: String(OGA_get_(row, headers, "Tipo") || "Pregunta").trim(),
    email: String(OGA_get_(row, headers, "Email") || "").trim().toLowerCase(),
    estado: estado,
    prioridad: String(OGA_get_(row, headers, "Prioridad") || "MEDIA").trim(),
    responsable: String(OGA_get_(row, headers, "Responsable") || "").trim(),
    responsableEmail: String(OGA_get_(row, headers, "Responsable_Email") || "").trim().toLowerCase(),
    responsableRol: String(OGA_get_(row, headers, "Responsable_Rol") || "OFICIAL").trim(),
    urlVotacion: String(OGA_get_(row, headers, "URL_Votacion") || "").trim(),
    respuesta: respuesta,
    comentarioInterno: String(OGA_get_(row, headers, "Comentario_Interno") || "").trim(),
    cerrado: cerrado,
    ultimaActualizacion: SEG_safeDateIso_(OGA_get_(row, headers, "Ultima_Actualizacion")),
    ultimoAutor: String(OGA_get_(row, headers, "Ultimo_Autor") || "").trim(),
    ultimoAutorEmail: String(OGA_get_(row, headers, "Ultimo_Autor_Email") || "").trim().toLowerCase(),
    respondidoPor: String(OGA_get_(row, headers, "Respondido_Por") || "").trim(),
    respondidoPorEmail: String(OGA_get_(row, headers, "Respondido_Por_Email") || "").trim().toLowerCase(),
    respondidoPorRol: String(OGA_get_(row, headers, "Respondido_Por_Rol") || "").trim(),
    cantidadMensajes: Number(OGA_get_(row, headers, "Cantidad_Mensajes") || 0),
    cantidadSugerencias: Number(OGA_get_(row, headers, "Cantidad_Sugerencias") || 0),
    fechaUltimaRespuesta: SEG_safeDateIso_(OGA_get_(row, headers, "Fecha_Ultima_Respuesta")),
    fechaUltimaSugerencia: SEG_safeDateIso_(OGA_get_(row, headers, "Fecha_Ultima_Sugerencia")),
    hilo: []
  };
}

function SEG_getConsultaByRowOrIdRapido_(payload) {
  payload = payload || {};
  SEG_ensureEstructuraConsultasV2Fast_();
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
  var headers = SEG_getHeaders_(sheet);
  var rowNumber = Number(payload.rowNumber || 0);
  var consultaId = String(payload.consultaId || "").trim();

  if (rowNumber && rowNumber >= 2) {
    var row = sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()).getValues()[0];
    return { ok: true, sheet: sheet, headers: headers, row: row, rowNumber: rowNumber, consulta: SEG_serializarConsultaResumenRapido_(row, headers, rowNumber) };
  }

  if (consultaId && sheet.getLastRow() > 1) {
    var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    var idxConsulta = headers.indexOf("Consulta_ID");
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][idxConsulta] || "").trim() === consultaId) {
        return { ok: true, sheet: sheet, headers: headers, row: vals[i], rowNumber: i + 2, consulta: SEG_serializarConsultaResumenRapido_(vals[i], headers, i + 2) };
      }
    }
  }

  return { ok: false, message: "Consulta no encontrada." };
}

// Sobrescribe la lista del Kanban para devolver tarjetas sin hilo.
// El hilo se carga solo cuando se abre una tarjeta.
function SEG_listarConsultasKanban(reunion) {
  try {
    SEG_ensureEstructuraConsultasV2Fast_();
    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);
    if (!sheet || sheet.getLastRow() <= 1) return SEG_response_(true, [], "Sin consultas registradas.");

    var headers = SEG_getHeaders_(sheet);
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    var filtroReunion = String(reunion || "").trim();
    var data = [];

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var rowReunion = String(OGA_get_(row, headers, "Reunion") || "").trim();
      if (filtroReunion && rowReunion !== filtroReunion) continue;
      data.push(SEG_serializarConsultaResumenRapido_(row, headers, i + 2));
    }

    data.sort(function(a, b) {
      return new Date(b.ultimaActualizacion || b.timestamp || 0) - new Date(a.ultimaActualizacion || a.timestamp || 0);
    });

    return SEG_response_(true, JSON.parse(JSON.stringify(data)), data.length + " consulta(s) cargada(s) en modo rápido.");
  } catch (err) {
    return SEG_response_(false, null, "Error listando Kanban rápido: " + err.message);
  }
}

function SEG_obtenerConsultaKanbanDetalle(payload) {
  try {
    var found = SEG_getConsultaByRowOrIdRapido_(payload || {});
    if (!found.ok) return SEG_response_(false, null, found.message);

    var c = found.consulta;
    c.hilo = c.consultaId ? SEG_obtenerHiloConsulta_(c.consultaId, true) : [];

    try {
      SEG_bitacoraSeguimiento_("CONSULTA_ABIERTA", "Consulta abierta en Kanban: " + c.consultaId, c.consultaId);
    } catch (e) {}

    return SEG_response_(true, JSON.parse(JSON.stringify(c)), "Consulta cargada.");
  } catch (err) {
    return SEG_response_(false, null, "Error cargando detalle: " + err.message);
  }
}

function SEG_crearOpcionesCorreoRespuestaConsejoV3_(c, respuesta, autorNombre, autorEmail, autorRol) {
  var to = c.email;
  var cc = OGA_adminEmails_([to, autorEmail]).join(",");
  var url = c.urlVotacion || OGA_getVotingUrl_(to, c.reunion);
  var asunto = "[Consejo OGA][" + c.consultaId + "] Respuesta a consulta - " + c.registro;
  var html =
    "<div style='font-family:Arial,sans-serif;max-width:700px;margin:0 auto;color:#0f172a'>" +
    "<div style='background:#1E3A8A;color:#fff;padding:24px;border-radius:12px 12px 0 0'>" +
    "<h2 style='margin:0'>OFICINA GUATEMALTECA DE ACREDITACIÓN</h2>" +
    "<p style='margin:6px 0 0'>Respuesta a consulta del Consejo</p>" +
    "</div>" +
    "<div style='border:1px solid #dbeafe;padding:24px;border-radius:0 0 12px 12px;background:#f8fafc'>" +
    OGA_emailTablaRef_({ Consulta: c.consultaId, Registro: c.registro, Reunión: c.reunion, "Tipo de decisión": c.tipoDecision, "Oficial responsable": c.responsable, "Respuesta atendida por": autorNombre + " (" + autorRol + ")" }) +
    "<div style='background:#fff;border-left:4px solid #64748b;padding:14px;border-radius:6px;margin-top:16px'><b>Consulta original:</b><br>" + safeEscape_(c.mensaje) + "</div>" +
    "<div style='background:#eff6ff;border-left:4px solid #2563eb;padding:14px;border-radius:6px;margin-top:16px'><b>Respuesta:</b><br>" + safeEscape_(respuesta) + "</div>" +
    "<p style='margin-top:24px'><a href='" + safeEscape_(url) + "' style='background:#2563EB;color:white;text-decoration:none;padding:13px 18px;border-radius:8px;font-weight:bold'>VER RESPUESTA Y CONTINUAR CONSULTA</a></p>" +
    "</div></div>";
  var options = { to: to, subject: asunto, htmlBody: html, name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA" };
  if (cc) options.cc = cc;
  return options;
}

function SEG_crearOpcionesCorreoSugerenciaOficialV3_(c, sugerencia, autorNombre, autorEmail, mensajeId) {
  var to = c.responsableEmail;
  var cc = OGA_adminEmails_([to, autorEmail]).join(",");
  var url = OGA_getKanbanUrl_(c.consultaId, mensajeId);
  var asunto = "[Consejo OGA][" + c.consultaId + "] SUGERENCIA INTERNA de respuesta - " + c.registro;
  var html =
    "<div style='font-family:Arial,sans-serif;max-width:720px;margin:0 auto;color:#0f172a'>" +
    "<div style='background:#1E3A8A;color:white;padding:24px;border-radius:12px 12px 0 0'>" +
    "<h2 style='margin:0'>OFICINA GUATEMALTECA DE ACREDITACIÓN</h2>" +
    "<p style='margin:8px 0 0;font-weight:bold'>Sugerencia interna de respuesta</p>" +
    "</div>" +
    "<div style='border:1px solid #dbeafe;padding:24px;border-radius:0 0 12px 12px;background:#f8fafc'>" +
    OGA_emailTablaRef_({ Consulta: c.consultaId, Registro: c.registro, Reunión: c.reunion, "Tipo de decisión": c.tipoDecision, "Oficial responsable": c.responsable, "Sugerencia realizada por": autorNombre + " / Administrador" }) +
    "<div style='background:#fff;border-left:4px solid #64748b;padding:14px;border-radius:6px;margin-top:16px'><b>Consulta original:</b><br>" + safeEscape_(c.mensaje) + "</div>" +
    "<div style='background:#fff7ed;border-left:4px solid #f59e0b;padding:16px;border-radius:6px;margin-top:16px'><b>💡 Sugerencia:</b><br><div style='white-space:pre-line;margin-top:8px'>" + safeEscape_(sugerencia) + "</div></div>" +
    "<div style='background:#fee2e2;border-left:4px solid #dc2626;padding:12px;border-radius:6px;margin-top:16px;color:#7f1d1d'>" +
    "<b>Importante:</b> Esta sugerencia es únicamente de uso interno de OGA. NO ha sido enviada al miembro del Consejo. Revise, complemente o modifique la propuesta antes de emitir una respuesta oficial." +
    "</div>" +
    "<p style='margin-top:24px'><a href='" + safeEscape_(url) + "' style='background:#2563EB;color:white;text-decoration:none;padding:13px 18px;border-radius:8px;font-weight:bold'>ABRIR CONSULTA EN KANBAN</a></p>" +
    "</div></div>";
  var options = { to: to, subject: asunto, htmlBody: html, name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA" };
  if (cc) options.cc = cc;
  return options;
}

// Sobrescribe respuesta formal: guarda rápido y encola el correo.
function SEG_responderConsultaKanban(payload) {
  var lock = null;
  var lockAcquired = false;
  try {
    payload = payload || {};
    var respuesta = String(payload.respuesta || "").trim();
    var cerrar = payload.cerrar === true || String(payload.cerrar || "").toUpperCase() === "TRUE";
    if (!respuesta) return SEG_response_(false, null, "Debe escribir una respuesta antes de enviar.");

    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(8000);
    if (!lockAcquired) return SEG_response_(false, null, "Sistema ocupado. Intente nuevamente.");

    var found = SEG_getConsultaByRowOrIdRapido_(payload);
    if (!found.ok) return SEG_response_(false, null, found.message);
    var sheet = found.sheet, headers = found.headers, rowNumber = found.rowNumber, c = found.consulta;
    var correoDestino = c.email;
    if (!correoDestino) return SEG_response_(false, null, "La consulta no tiene correo del miembro del Consejo.");

    var autorNombre = String(payload.autorNombre || payload.autor || SEG_usuarioActivo_() || "OGA");
    var autorEmail = String(payload.autorEmail || SEG_usuarioActivo_() || "").trim().toLowerCase();
    var autorRol = OGA_esAdministrador_(autorEmail) ? "ADMINISTRADOR" : "OFICIAL";
    var nuevoEstado = cerrar ? "CERRADA" : "RESPONDIDA";
    var ahora = new Date();

    OGA_setCell_(sheet, rowNumber, headers, "Respuesta", respuesta);
    OGA_setCell_(sheet, rowNumber, headers, "Estado", nuevoEstado);
    OGA_setCell_(sheet, rowNumber, headers, "Ultima_Actualizacion", ahora);
    OGA_setCell_(sheet, rowNumber, headers, "Cerrado", cerrar);
    OGA_setCell_(sheet, rowNumber, headers, "Respondido_Por", autorNombre);
    OGA_setCell_(sheet, rowNumber, headers, "Respondido_Por_Email", autorEmail);
    OGA_setCell_(sheet, rowNumber, headers, "Respondido_Por_Rol", autorRol);
    OGA_setCell_(sheet, rowNumber, headers, "Fecha_Ultima_Respuesta", ahora);
    OGA_setCell_(sheet, rowNumber, headers, "Ultimo_Autor", autorNombre);
    OGA_setCell_(sheet, rowNumber, headers, "Ultimo_Autor_Email", autorEmail);
    OGA_setCell_(sheet, rowNumber, headers, "Cantidad_Mensajes", Number(c.cantidadMensajes || 0) + 1);

    var msgId = SEG_crearMensajeHilo_({
      consultaId: c.consultaId,
      hiloId: c.hiloId,
      timestamp: ahora,
      autor: autorNombre,
      autorEmail: autorEmail,
      autorRol: autorRol,
      tipoMensaje: "RESPUESTA",
      visibilidad: "PUBLICA",
      destinatario: c.usuario,
      destinatarioEmail: c.email,
      mensaje: respuesta,
      origen: "KANBAN",
      estado: "ACTIVO",
      rowConsulta: rowNumber
    });

    var options = SEG_crearOpcionesCorreoRespuestaConsejoV3_(c, respuesta, autorNombre, autorEmail, autorRol);
    var mailId = SEG_encolarCorreoKanban_("RESPUESTA_CONSEJO", c.consultaId, options, autorEmail || autorNombre);

    SEG_bitacoraSeguimiento_(
      autorRol === "ADMINISTRADOR" ? "RESPUESTA_ADMIN_ENVIADA" : "RESPUESTA_OFICIAL_ENVIADA",
      "Respuesta formal guardada y correo encolado: " + mailId + " | Autor: " + autorNombre,
      c.consultaId
    );

    return SEG_response_(true, { emailEncolado: true, mailId: mailId, mensajeId: msgId }, "Respuesta guardada. El correo al Consejo quedó en cola para envío automático.");
  } catch (err) {
    Logger.log("❌ SEG_responderConsultaKanban V3: " + err.message);
    return SEG_response_(false, null, "Error al responder consulta: " + err.message);
  } finally {
    if (lock && lockAcquired) { try { lock.releaseLock(); } catch (e) {} }
  }
}

// Sobrescribe sugerencia: guarda rápido y encola correo al Oficial.
function SEG_sugerirRespuestaConsulta(payload) {
  var lock = null;
  var lockAcquired = false;
  var mensajeId = "";
  try {
    payload = payload || {};
    var sugerencia = String(payload.sugerencia || payload.mensaje || "").trim();
    if (!sugerencia) return SEG_response_(false, null, "Debe escribir la sugerencia para el Oficial.");

    var autorEmail = String(payload.autorEmail || "").trim().toLowerCase();
    var autorNombre = String(payload.autorNombre || payload.autor || autorEmail || "Administrador OGA").trim();
    if (!OGA_esAdministrador_(autorEmail)) return SEG_response_(false, null, "Solo un ADMINISTRADOR puede enviar sugerencias internas al Oficial.");

    lock = LockService.getScriptLock();
    lockAcquired = lock.tryLock(8000);
    if (!lockAcquired) return SEG_response_(false, null, "Sistema ocupado. Intente nuevamente.");

    var found = SEG_getConsultaByRowOrIdRapido_(payload);
    if (!found.ok) return SEG_response_(false, null, found.message);
    var sheet = found.sheet, headers = found.headers, rowNumber = found.rowNumber, c = found.consulta;

    if (c.cerrado || c.estado === "CERRADA") return SEG_response_(false, null, "La consulta está cerrada. No se puede agregar una sugerencia.");
    if (!c.responsableEmail) return SEG_response_(false, null, "La consulta no tiene Responsable_Email. Asigne o complete el Oficial responsable antes de sugerir respuesta.");

    var ahora = new Date();
    mensajeId = SEG_crearMensajeHilo_({
      consultaId: c.consultaId,
      hiloId: c.hiloId,
      timestamp: ahora,
      autor: autorNombre,
      autorEmail: autorEmail,
      autorRol: "ADMINISTRADOR",
      tipoMensaje: "SUGERENCIA_ADMIN",
      visibilidad: "INTERNA_OGA",
      destinatario: c.responsable,
      destinatarioEmail: c.responsableEmail,
      mensaje: sugerencia,
      origen: "KANBAN",
      estado: "ACTIVO",
      rowConsulta: rowNumber
    });

    OGA_setCell_(sheet, rowNumber, headers, "Fecha_Ultima_Sugerencia", ahora);
    OGA_setCell_(sheet, rowNumber, headers, "Ultimo_Autor", autorNombre);
    OGA_setCell_(sheet, rowNumber, headers, "Ultimo_Autor_Email", autorEmail);
    OGA_setCell_(sheet, rowNumber, headers, "Ultima_Actualizacion", ahora);
    OGA_setCell_(sheet, rowNumber, headers, "Cantidad_Mensajes", Number(c.cantidadMensajes || 0) + 1);
    OGA_setCell_(sheet, rowNumber, headers, "Cantidad_Sugerencias", Number(c.cantidadSugerencias || 0) + 1);

    SEG_bitacoraSeguimiento_("SUGERENCIA_ADMIN_CREADA", "Sugerencia creada por " + autorNombre + " para " + c.responsableEmail, c.consultaId);

    if (payload.forzarErrorCorreo === true) {
      throw new Error("Error de correo simulado para QA.");
    }

    if (payload.modoQaNoEnviar === true) {
      SEG_bitacoraSeguimiento_("EMAIL_SUGERENCIA_SIMULADO", "QA sin envío real a " + c.responsableEmail, c.consultaId);
      return SEG_response_(true, { mensajeId: mensajeId, emailEnviado: false, qaSinEnvio: true, urlKanban: OGA_getKanbanUrl_(c.consultaId, mensajeId) }, "Sugerencia registrada correctamente. Envío de correo omitido por modo QA.");
    }

    var options = SEG_crearOpcionesCorreoSugerenciaOficialV3_(c, sugerencia, autorNombre, autorEmail, mensajeId);
    var mailId = SEG_encolarCorreoKanban_("SUGERENCIA_OFICIAL", c.consultaId, options, autorEmail || autorNombre);

    SEG_bitacoraSeguimiento_("SUGERENCIA_ADMIN_NOTIFICADA", "Correo de sugerencia encolado para Oficial: " + c.responsableEmail + " | " + mailId, c.consultaId);

    return SEG_response_(true, { mensajeId: mensajeId, emailEncolado: true, mailId: mailId, urlKanban: OGA_getKanbanUrl_(c.consultaId, mensajeId) }, "Sugerencia registrada. El correo al Oficial quedó en cola para envío automático.");
  } catch (err) {
    if (mensajeId) {
      SEG_bitacoraSeguimiento_("EMAIL_SUGERENCIA_ERROR", "Sugerencia guardada, error posterior: " + err.message, String(payload.consultaId || payload.rowNumber || ""));
      return SEG_response_(true, { mensajeId: mensajeId, emailEnviado: false, errorCorreo: err.message }, "Sugerencia registrada correctamente, pero no fue posible encolar la notificación al Oficial.");
    }
    return SEG_response_(false, null, "Error creando sugerencia: " + err.message);
  } finally {
    if (lock && lockAcquired) { try { lock.releaseLock(); } catch (e) {} }
  }
}

function QA_34_validarKanbanRapidoSinHilos() {
  var t0 = new Date().getTime();
  var res = SEG_listarConsultasKanban("");
  var ms = new Date().getTime() - t0;
  return {
    success: !!(res && res.success),
    milisegundos: ms,
    total: res && res.data ? res.data.length : 0,
    primeraTieneHiloCargado: !!(res && res.data && res.data[0] && res.data[0].hilo && res.data[0].hilo.length),
    message: "Kanban rápido validado. Debe devolver hilo vacío en tarjetas y cargar detalle solo al abrir."
  };
}

function QA_35_validarColaCorreosKanban() {
  SEG_ensureColaCorreosKanban_();
  var id = SEG_encolarCorreoKanban_("QA", "QA_35", {
    to: CONFIG.EMAIL_NOTIFICACIONES || "info@oga.org.gt",
    subject: "[QA] Prueba cola correos Kanban",
    htmlBody: "<b>Prueba de cola de correos Kanban.</b>",
    name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA"
  }, "QA");
  var resumen = SEG_obtenerResumenColaCorreosKanban();
  return { success: true, mailId: id, resumen: resumen, message: "Correo QA encolado correctamente. No se envió todavía." };
}


// =====================================================================================
// OPTIMIZACIÓN V4 - VISTA REVISIÓN / DUDAS RÁPIDA PARA votacion.html
// Objetivo: evitar esperas de 3+ minutos en la pantalla del Consejo.
// - NO carga Actas del Consejo desde Drive en la vista de revisión.
// - NO valida/migra estructura completa en cada lectura.
// - Lee Forum_Dudas y Forum_Dudas_Mensajes en lote.
// - Devuelve solo mensajes PUBLICA para votacion.html.
// - Usa caché corto para evitar recalcular cada intento de vista.
// =====================================================================================

function OGA_cacheKeyRevisionRapida_(reunion) {
  return "OGA_REVISION_FAST_V4_" + String(reunion || "").trim();
}

function OGA_limpiarCacheRevisionRapida_(reunion) {
  try {
    var cache = CacheService.getScriptCache();
    if (reunion) cache.remove(OGA_cacheKeyRevisionRapida_(reunion));
  } catch (e) {
    Logger.log("⚠️ OGA_limpiarCacheRevisionRapida_: " + e.message);
  }
}

/**
 * Función principal usada por votacion.html.
 * Mantiene el mismo contrato que obtenerDatosVisualizacion, pero mucho más rápido.
 */
function obtenerDatosVisualizacionRapida(reunion) {
  var started = new Date().getTime();

  try {
    reunion = String(reunion || "").trim();

    if (!reunion) {
      return {
        success: false,
        message: "Parámetro reunión obligatorio",
        stats: [],
        dudas: {},
        modoRapido: true
      };
    }

    var cache = CacheService.getScriptCache();
    var cacheKey = OGA_cacheKeyRevisionRapida_(reunion);

    try {
      var cached = cache.get(cacheKey);
      if (cached) {
        var parsed = JSON.parse(cached);
        parsed.fromCache = true;
        parsed.tiempoMs = new Date().getTime() - started;
        return parsed;
      }
    } catch (cacheReadErr) {
      Logger.log("⚠️ Cache lectura revisión rápida: " + cacheReadErr.message);
    }

    var stats = [];
    var dudas = {};

    try {
      var est = obtenerEstadisticasDetalladasPorRegistroRapida_(reunion);
      stats = est && est.success && Array.isArray(est.registros) ? est.registros : [];
    } catch (statsErr) {
      Logger.log("⚠️ stats rápida: " + statsErr.message);
    }

    try {
      dudas = obtenerDudasPublicasPorReunionRapida_(reunion) || {};
    } catch (dudasErr) {
      Logger.log("⚠️ dudas rápida: " + dudasErr.message);
    }

    var res = {
      success: true,
      stats: JSON.parse(JSON.stringify(stats)),
      dudas: JSON.parse(JSON.stringify(dudas)),
      actasConsejo: {
        success: true,
        data: [],
        message: "Las actas se cargan únicamente al abrir la pestaña Actas del Consejo."
      },
      modoRapido: true,
      fromCache: false,
      tiempoMs: new Date().getTime() - started,
      message: "Datos de revisión cargados en modo rápido."
    };

    try {
      var raw = JSON.stringify(res);
      // CacheService tiene límite aproximado por valor. Si es muy grande, no cachear.
      if (raw.length < 90000) {
        cache.put(cacheKey, raw, 45); // caché corto para no perder frescura
      }
    } catch (cachePutErr) {
      Logger.log("⚠️ Cache escritura revisión rápida: " + cachePutErr.message);
    }

    return res;

  } catch (err) {
    Logger.log("❌ obtenerDatosVisualizacionRapida: " + err.message);
    return {
      success: false,
      message: "Error en vista rápida: " + err.message,
      stats: [],
      dudas: {},
      modoRapido: true,
      tiempoMs: new Date().getTime() - started
    };
  }
}

/**
 * Sobrescribe el entrypoint anterior para que cualquier llamada vieja use la versión rápida.
 */
function obtenerDatosVisualizacion(reunion) {
  return obtenerDatosVisualizacionRapida(reunion);
}

function obtenerEstadisticasDetalladasPorRegistroRapida_(reunionNumero) {
  try {
    var etiqueta = "REU-" + String(reunionNumero || "").trim();
    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_VOTACIONES);

    if (!sheet || sheet.getLastRow() <= 1) {
      return { success: true, registros: [] };
    }

    var lastRow = sheet.getLastRow();
    // Solo columnas necesarias: A:K
    var datos = sheet.getRange(2, 1, lastRow - 1, 11).getValues();
    var regMap = {};
    var maxComentariosPorRegistro = 5;

    for (var i = 0; i < datos.length; i++) {
      if (String(datos[i][9] || "").trim() !== etiqueta) continue;

      var reg = String(datos[i][3] || "").trim();
      var tipo = String(datos[i][4] || "").trim();
      var vOrig = String(datos[i][5] || "").trim();
      var voto = vOrig.toLowerCase();
      var com = String(datos[i][6] || "").trim();
      var inst = String(datos[i][2] || "").trim();
      var nombre = String(datos[i][7] || "").trim();
      var clave = reg + "::" + tipo;

      if (!regMap[clave]) {
        regMap[clave] = {
          clave: clave,
          registro: reg,
          tipoDecision: tipo,
          votos: { aFavor: 0, enContra: 0, abstencion: 0 },
          comentarios: [],
          votantes: []
        };
      }

      if (voto === "a favor") regMap[clave].votos.aFavor++;
      else if (voto === "en contra") regMap[clave].votos.enContra++;
      else if (voto.indexOf("abst") !== -1) regMap[clave].votos.abstencion++;

      if (com && regMap[clave].comentarios.length < maxComentariosPorRegistro) {
        regMap[clave].comentarios.push({
          comentario: com,
          institucion: inst,
          nombre: nombre,
          voto: vOrig
        });
      }
    }

    var registros = Object.keys(regMap).map(function(clave) {
      var r = regMap[clave];
      r.totalVotos = r.votos.aFavor + r.votos.enContra + r.votos.abstencion;
      r.porcentajeAFavor = r.totalVotos > 0 ? Math.round((r.votos.aFavor / r.totalVotos) * 100) : 0;
      return r;
    });

    return { success: true, registros: registros };

  } catch (err) {
    Logger.log("❌ obtenerEstadisticasDetalladasPorRegistroRapida_: " + err.message);
    return { success: false, message: err.message, registros: [] };
  }
}

function obtenerDudasPublicasPorReunionRapida_(reunion) {
  var mapa = {};

  try {
    reunion = String(reunion || "").trim();

    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheet = ss.getSheetByName(CONFIG.HOJA_DUDAS);

    if (!sheet || sheet.getLastRow() <= 1) {
      return mapa;
    }

    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function(h) {
      return String(h || "").trim();
    });

    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    var consultas = [];
    var consultasPorId = {};
    var maxMensajesPublicosPorConsulta = 8;

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var rowReunion = String(OGA_getFast_(row, headers, "Reunion") || "").trim();
      if (rowReunion !== reunion) continue;

      var reg = String(OGA_getFast_(row, headers, "Registro_Acreditacion") || "").trim();
      var tipoDecision = String(OGA_getFast_(row, headers, "TipoDecision") || "").trim();
      var consultaId = String(OGA_getFast_(row, headers, "Consulta_ID") || "").trim();
      var clave = reg + "::" + tipoDecision;

      var consulta = {
        row: row,
        headers: headers,
        registro: reg,
        tipoDecision: tipoDecision,
        consultaId: consultaId,
        clave: clave,
        mensajes: []
      };

      consultas.push(consulta);
      if (consultaId) consultasPorId[consultaId] = consulta;
    }

    cargarMensajesPublicosRevisionRapida_(ss, consultasPorId);

    consultas.forEach(function(c) {
      if (!mapa[c.clave]) mapa[c.clave] = [];

      var row = c.row;
      var h = c.headers;

      if (!c.mensajes.length) {
        c.mensajes.push({
          timestamp: SEG_safeDateIso_(OGA_getFast_(row, h, "Timestamp")),
          autor: String(OGA_getFast_(row, h, "Usuario") || ""),
          autorRol: String(OGA_getFast_(row, h, "Rol") || ""),
          mensaje: String(OGA_getFast_(row, h, "Mensaje") || ""),
          tipoMensaje: "PREGUNTA"
        });

        var respuesta = String(OGA_getFast_(row, h, "Respuesta") || "").trim();
        if (respuesta) {
          c.mensajes.push({
            timestamp: SEG_safeDateIso_(OGA_getFast_(row, h, "Fecha_Ultima_Respuesta") || OGA_getFast_(row, h, "Ultima_Actualizacion")),
            autor: String(OGA_getFast_(row, h, "Respondido_Por") || OGA_getFast_(row, h, "Responsable") || "OGA"),
            autorRol: String(OGA_getFast_(row, h, "Respondido_Por_Rol") || "OGA"),
            mensaje: respuesta,
            tipoMensaje: "RESPUESTA"
          });
        }
      }

      c.mensajes
        .sort(function(a, b) {
          return new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime();
        })
        .slice(-maxMensajesPublicosPorConsulta)
        .forEach(function(m) {
          mapa[c.clave].push({
            timestamp: m.timestamp,
            registro: c.registro,
            tipoDecision: c.tipoDecision,
            consultaId: c.consultaId,
            usuario: m.autor || String(OGA_getFast_(row, h, "Usuario") || ""),
            rol: m.autorRol || String(OGA_getFast_(row, h, "Rol") || ""),
            mensaje: String(m.mensaje || ""),
            tipo: m.tipoMensaje === "RESPUESTA" ? "Respuesta" : (m.tipoMensaje || "Pregunta"),
            email: String(OGA_getFast_(row, h, "Email") || ""),
            estado: String(OGA_getFast_(row, h, "Estado") || "RECIBIDA"),
            prioridad: String(OGA_getFast_(row, h, "Prioridad") || "MEDIA"),
            responsable: String(OGA_getFast_(row, h, "Responsable") || ""),
            respuesta: String(OGA_getFast_(row, h, "Respuesta") || ""),
            comentarioInterno: "",
            cerrado: String(OGA_getFast_(row, h, "Cerrado") || "").toUpperCase() === "TRUE"
          });
        });
    });

    return mapa;

  } catch (err) {
    Logger.log("❌ obtenerDudasPublicasPorReunionRapida_: " + err.message);
    return mapa;
  }
}

function cargarMensajesPublicosRevisionRapida_(ss, consultasPorId) {
  try {
    var ids = Object.keys(consultasPorId || {});
    if (!ids.length) return;

    var msgSheet = ss.getSheetByName("Forum_Dudas_Mensajes");
    if (!msgSheet || msgSheet.getLastRow() <= 1) return;

    var headers = msgSheet.getRange(1, 1, 1, msgSheet.getLastColumn()).getValues()[0].map(function(h) {
      return String(h || "").trim();
    });

    var idxConsulta = headers.indexOf("Consulta_ID");
    var idxTimestamp = headers.indexOf("Timestamp");
    var idxAutor = headers.indexOf("Autor");
    var idxAutorRol = headers.indexOf("Autor_Rol");
    var idxTipo = headers.indexOf("Tipo_Mensaje");
    var idxVisibilidad = headers.indexOf("Visibilidad");
    var idxMensaje = headers.indexOf("Mensaje");

    if (idxConsulta === -1 || idxMensaje === -1) return;

    var values = msgSheet.getRange(2, 1, msgSheet.getLastRow() - 1, msgSheet.getLastColumn()).getValues();

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var consultaId = String(row[idxConsulta] || "").trim();
      if (!consultasPorId[consultaId]) continue;

      var vis = idxVisibilidad >= 0 ? String(row[idxVisibilidad] || "PUBLICA").trim().toUpperCase() : "PUBLICA";
      var tipo = idxTipo >= 0 ? String(row[idxTipo] || "PREGUNTA").trim().toUpperCase() : "PREGUNTA";

      // votacion.html solo ve conversación pública.
      if (vis !== "PUBLICA") continue;
      if (["SUGERENCIA_ADMIN", "COMENTARIO_INTERNO", "SISTEMA_INTERNO"].indexOf(tipo) !== -1) continue;

      consultasPorId[consultaId].mensajes.push({
        timestamp: idxTimestamp >= 0 ? SEG_safeDateIso_(row[idxTimestamp]) : "",
        autor: idxAutor >= 0 ? String(row[idxAutor] || "") : "",
        autorRol: idxAutorRol >= 0 ? String(row[idxAutorRol] || "") : "",
        tipoMensaje: tipo,
        mensaje: String(row[idxMensaje] || "")
      });
    }
  } catch (err) {
    Logger.log("⚠️ cargarMensajesPublicosRevisionRapida_: " + err.message);
  }
}

function OGA_getFast_(row, headers, name) {
  var idx = headers.indexOf(name);
  return idx >= 0 ? row[idx] : "";
}

function QA_36_validarVistaRevisionRapida(reunion) {
  reunion = reunion || "15-2026";
  var t0 = new Date().getTime();
  var res = obtenerDatosVisualizacionRapida(reunion);
  var ms = new Date().getTime() - t0;
  Logger.log(JSON.stringify({ success: res.success, tiempoMs: ms, stats: (res.stats || []).length, dudasClaves: Object.keys(res.dudas || {}).length, fromCache: res.fromCache }, null, 2));
  return {
    success: res.success === true,
    tiempoMs: ms,
    stats: (res.stats || []).length,
    dudasClaves: Object.keys(res.dudas || {}).length,
    fromCache: res.fromCache === true,
    message: "Vista de revisión rápida validada. Tiempo: " + ms + " ms."
  };
}

function QA_37_validarRevisionNoCargaActas(reunion) {
  reunion = reunion || "15-2026";
  var res = obtenerDatosVisualizacionRapida(reunion);
  var noCargaActas = res && res.actasConsejo && Array.isArray(res.actasConsejo.data) && res.actasConsejo.data.length === 0;
  return {
    success: noCargaActas === true,
    actasConsejo: res.actasConsejo,
    message: noCargaActas ? "OK: la vista de revisión no carga Drive/Actas." : "La vista todavía está cargando actas."
  };
}

function QA_38_limpiarCacheRevisionRapida(reunion) {
  reunion = reunion || "15-2026";
  OGA_limpiarCacheRevisionRapida_(reunion);
  return {
    success: true,
    message: "Cache de revisión rápida eliminado para reunión " + reunion
  };
}

// =====================================================================================
// TEST CONFIGURACIÓN USUARIO ADMIN - JONATAN ALVARADO
// Correo: jalvarado@oga.org.gt
// =====================================================================================

var TEST_JONATAN_ADMIN_EMAIL = "jalvarado@oga.org.gt";
var TEST_JONATAN_ADMIN_NOMBRE = "Jonatan Alvarado";

function TEST_JONATAN_00_verificarModuloConfiguracion() {
  var resultado = {
    success: true,
    message: "",
    funciones: {},
    appUrl: "",
    hojaUsuarios: "",
    recomendaciones: []
  };

  try {
    resultado.funciones.SEG_regenerarTokenConfiguracionKanban =
      typeof SEG_regenerarTokenConfiguracionKanban === "function";

    resultado.funciones.SEG_enviarCorreoConfiguracionUsuarioIndividual =
      typeof SEG_enviarCorreoConfiguracionUsuarioIndividual === "function";

    resultado.funciones.SEG_validarTokenConfiguracionUsuarioKanban =
      typeof SEG_validarTokenConfiguracionUsuarioKanban === "function";

    resultado.funciones.SEG_guardarPasswordConfiguracionUsuarioKanban =
      typeof SEG_guardarPasswordConfiguracionUsuarioKanban === "function";

    resultado.funciones.OGA_getAppUrl_ =
      typeof OGA_getAppUrl_ === "function";

    resultado.appUrl = TEST_JONATAN_getAppUrl_();

    var sheet = TEST_JONATAN_ensureUsuariosKanban_();
    resultado.hojaUsuarios = sheet.getName();

    if (!resultado.appUrl) {
      resultado.success = false;
      resultado.recomendaciones.push("Debe configurar CONFIG.APP_URL o desplegar la WebApp.");
    }

    if (!resultado.funciones.SEG_enviarCorreoConfiguracionUsuarioIndividual) {
      resultado.recomendaciones.push("No se encontró SEG_enviarCorreoConfiguracionUsuarioIndividual. Se usará función de prueba local para enviar correo.");
    }

    resultado.message = resultado.success
      ? "Módulo base validado correctamente."
      : "Hay elementos pendientes por revisar.";

    Logger.log(JSON.stringify(resultado, null, 2));
    return resultado;

  } catch (error) {
    resultado.success = false;
    resultado.message = "Error verificando módulo: " + error.message;
    Logger.log(JSON.stringify(resultado, null, 2));
    return resultado;
  }
}

function TEST_JONATAN_01_prepararUsuarioAdmin() {
  try {
    var sheet = TEST_JONATAN_ensureUsuariosKanban_();
    var headers = TEST_JONATAN_getHeaders_(sheet);
    var rowNumber = TEST_JONATAN_findUsuarioRow_(sheet, TEST_JONATAN_ADMIN_EMAIL);

    var ahora = new Date();
    var token = Utilities.getUuid();
    var salt = Utilities.getUuid();

    var tokenExpira = new Date();
    tokenExpira.setDate(tokenExpira.getDate() + 7);

    if (!rowNumber) {
      var row = new Array(headers.length).fill("");

      TEST_JONATAN_setArrayValue_(row, headers, "ID_USUARIO", "USR-" + Utilities.getUuid().slice(0, 8).toUpperCase());
      TEST_JONATAN_setArrayValue_(row, headers, "NOMBRE", TEST_JONATAN_ADMIN_NOMBRE);
      TEST_JONATAN_setArrayValue_(row, headers, "CORREO", TEST_JONATAN_ADMIN_EMAIL);
      TEST_JONATAN_setArrayValue_(row, headers, "PASSWORD_HASH", "");
      TEST_JONATAN_setArrayValue_(row, headers, "SALT", salt);
      TEST_JONATAN_setArrayValue_(row, headers, "ROL", "ADMINISTRADOR");
      TEST_JONATAN_setArrayValue_(row, headers, "ACTIVO", true);
      TEST_JONATAN_setArrayValue_(row, headers, "PRIMER_ACCESO", true);
      TEST_JONATAN_setArrayValue_(row, headers, "TOKEN_CONFIGURACION", token);
      TEST_JONATAN_setArrayValue_(row, headers, "TOKEN_EXPIRA", tokenExpira);
      TEST_JONATAN_setArrayValue_(row, headers, "FECHA_CREACION", ahora);
      TEST_JONATAN_setArrayValue_(row, headers, "ULTIMO_ACCESO", "");
      TEST_JONATAN_setArrayValue_(row, headers, "ULTIMA_MODIFICACION", ahora);

      sheet.appendRow(row);
      rowNumber = sheet.getLastRow();

    } else {
      TEST_JONATAN_setCell_(sheet, rowNumber, headers, "NOMBRE", TEST_JONATAN_ADMIN_NOMBRE);
      TEST_JONATAN_setCell_(sheet, rowNumber, headers, "CORREO", TEST_JONATAN_ADMIN_EMAIL);
      TEST_JONATAN_setCell_(sheet, rowNumber, headers, "ROL", "ADMINISTRADOR");
      TEST_JONATAN_setCell_(sheet, rowNumber, headers, "ACTIVO", true);

      var passwordHash = TEST_JONATAN_getCell_(sheet, rowNumber, headers, "PASSWORD_HASH");
      var saltActual = TEST_JONATAN_getCell_(sheet, rowNumber, headers, "SALT");

      if (!saltActual) {
        TEST_JONATAN_setCell_(sheet, rowNumber, headers, "SALT", salt);
      }

      if (!passwordHash) {
        TEST_JONATAN_setCell_(sheet, rowNumber, headers, "PRIMER_ACCESO", true);
      }

      TEST_JONATAN_setCell_(sheet, rowNumber, headers, "TOKEN_CONFIGURACION", token);
      TEST_JONATAN_setCell_(sheet, rowNumber, headers, "TOKEN_EXPIRA", tokenExpira);
      TEST_JONATAN_setCell_(sheet, rowNumber, headers, "ULTIMA_MODIFICACION", ahora);
    }

    SpreadsheetApp.flush();

    var link = TEST_JONATAN_construirUrlConfiguracion_(token);

    var resultado = {
      success: true,
      message: "Usuario administrador Jonatan preparado correctamente.",
      rowNumber: rowNumber,
      nombre: TEST_JONATAN_ADMIN_NOMBRE,
      correo: TEST_JONATAN_ADMIN_EMAIL,
      rol: "ADMINISTRADOR",
      tokenGenerado: true,
      tokenExpira: tokenExpira,
      urlConfiguracion: link
    };

    Logger.log(JSON.stringify(resultado, null, 2));
    return resultado;

  } catch (error) {
    return {
      success: false,
      message: "Error preparando usuario administrador Jonatan: " + error.message
    };
  }
}

function TEST_JONATAN_02_generarLinkConfiguracion() {
  try {
    var preparado = TEST_JONATAN_01_prepararUsuarioAdmin();

    if (!preparado.success) {
      return preparado;
    }

    return {
      success: true,
      message: "Link de configuración generado correctamente.",
      correo: TEST_JONATAN_ADMIN_EMAIL,
      urlConfiguracion: preparado.urlConfiguracion,
      tokenExpira: preparado.tokenExpira
    };

  } catch (error) {
    return {
      success: false,
      message: "Error generando link de configuración: " + error.message
    };
  }
}

function TEST_JONATAN_03_enviarCorreoConfiguracionAdmin() {
  try {
    var preparado = TEST_JONATAN_01_prepararUsuarioAdmin();

    if (!preparado.success) {
      return preparado;
    }

    var asunto = "[Consejo OGA] Configuración de acceso al Kanban - Administrador";

    var htmlBody =
      "<div style='font-family:Arial,sans-serif;max-width:680px;margin:0 auto'>" +

        "<div style='background:linear-gradient(135deg,#1E3A8A,#2563EB);padding:24px;border-radius:12px 12px 0 0;color:white'>" +
          "<h2 style='margin:0'>Oficina Guatemalteca de Acreditación</h2>" +
          "<p style='margin:6px 0 0 0;opacity:.92'>Configuración de acceso al Panel Kanban</p>" +
        "</div>" +

        "<div style='background:#f8fafc;border:1px solid #e2e8f0;padding:24px'>" +
          "<p>Estimado <strong>" + TEST_JONATAN_escapeHtml_(TEST_JONATAN_ADMIN_NOMBRE) + "</strong>,</p>" +

          "<p>Se ha generado su acceso como <strong>ADMINISTRADOR</strong> para el Panel Kanban de seguimiento de consultas del Consejo OGA.</p>" +

          "<div style='background:white;border:1px solid #e5e7eb;border-radius:10px;padding:16px;margin:18px 0'>" +
            "<p style='margin:0 0 8px 0'><strong>Usuario:</strong> " + TEST_JONATAN_escapeHtml_(TEST_JONATAN_ADMIN_EMAIL) + "</p>" +
            "<p style='margin:0'><strong>Rol:</strong> ADMINISTRADOR</p>" +
          "</div>" +

          "<p>Para configurar su contraseña, presione el siguiente botón:</p>" +

          "<p style='text-align:center;margin:26px 0'>" +
            "<a href='" + TEST_JONATAN_escapeHtml_(preparado.urlConfiguracion) + "' " +
              "style='display:inline-block;background:#2563EB;color:white;text-decoration:none;padding:14px 24px;border-radius:10px;font-weight:bold'>" +
              "Configurar contraseña" +
            "</a>" +
          "</p>" +

          "<div style='background:#eff6ff;border-left:4px solid #2563eb;padding:14px;border-radius:6px;color:#1e3a8a'>" +
            "<p style='margin:0'><strong>Importante:</strong> este enlace es personal y temporal. No debe compartirse.</p>" +
          "</div>" +

          "<p style='font-size:12px;color:#64748b;margin-top:18px'>El enlace vence en 7 días.</p>" +
        "</div>" +

        "<div style='background:#e2e8f0;padding:14px;text-align:center;font-size:12px;color:#64748b;border-radius:0 0 12px 12px'>" +
          "Mensaje automático - Sistema de Votaciones OGA" +
        "</div>" +

      "</div>";

    MailApp.sendEmail({
      to: TEST_JONATAN_ADMIN_EMAIL,
      subject: asunto,
      htmlBody: htmlBody,
      name: CONFIG.EMAIL_FROM_NAME || "Sistema de Votaciones OGA"
    });

    try {
      if (typeof SEG_bitacoraSeguimiento_ === "function") {
        SEG_bitacoraSeguimiento_(
          "EMAIL_CONFIG_USUARIO_ADMIN_ENVIADO",
          "Correo de configuración enviado a " + TEST_JONATAN_ADMIN_EMAIL,
          "Usuarios_Kanban"
        );
      }
    } catch (e) {}

    return {
      success: true,
      message: "Correo de configuración enviado correctamente a " + TEST_JONATAN_ADMIN_EMAIL,
      correo: TEST_JONATAN_ADMIN_EMAIL,
      urlConfiguracion: preparado.urlConfiguracion
    };

  } catch (error) {
    try {
      if (typeof SEG_bitacoraSeguimiento_ === "function") {
        SEG_bitacoraSeguimiento_(
          "EMAIL_CONFIG_USUARIO_ADMIN_ERROR",
          "Error enviando correo a " + TEST_JONATAN_ADMIN_EMAIL + ": " + error.message,
          "Usuarios_Kanban"
        );
      }
    } catch (e) {}

    return {
      success: false,
      message: "Error enviando correo de configuración a Jonatan: " + error.message
    };
  }
}

function TEST_JONATAN_04_validarEstadoUsuarioAdmin() {
  try {
    var sheet = TEST_JONATAN_ensureUsuariosKanban_();
    var headers = TEST_JONATAN_getHeaders_(sheet);
    var rowNumber = TEST_JONATAN_findUsuarioRow_(sheet, TEST_JONATAN_ADMIN_EMAIL);

    if (!rowNumber) {
      return {
        success: false,
        message: "No existe el usuario Jonatan en Usuarios_Kanban."
      };
    }

    var passwordHash = TEST_JONATAN_getCell_(sheet, rowNumber, headers, "PASSWORD_HASH");
    var salt = TEST_JONATAN_getCell_(sheet, rowNumber, headers, "SALT");
    var token = TEST_JONATAN_getCell_(sheet, rowNumber, headers, "TOKEN_CONFIGURACION");
    var tokenExpira = TEST_JONATAN_getCell_(sheet, rowNumber, headers, "TOKEN_EXPIRA");

    var resultado = {
      success: true,
      rowNumber: rowNumber,
      idUsuario: TEST_JONATAN_getCell_(sheet, rowNumber, headers, "ID_USUARIO"),
      nombre: TEST_JONATAN_getCell_(sheet, rowNumber, headers, "NOMBRE"),
      correo: TEST_JONATAN_getCell_(sheet, rowNumber, headers, "CORREO"),
      rol: TEST_JONATAN_getCell_(sheet, rowNumber, headers, "ROL"),
      activo: TEST_JONATAN_getCell_(sheet, rowNumber, headers, "ACTIVO"),
      primerAcceso: TEST_JONATAN_getCell_(sheet, rowNumber, headers, "PRIMER_ACCESO"),
      tienePasswordHash: !!passwordHash,
      tieneSalt: !!salt,
      tieneTokenConfiguracion: !!token,
      tokenExpira: tokenExpira,
      ultimoAcceso: TEST_JONATAN_getCell_(sheet, rowNumber, headers, "ULTIMO_ACCESO"),
      ultimaModificacion: TEST_JONATAN_getCell_(sheet, rowNumber, headers, "ULTIMA_MODIFICACION"),
      message: "Estado de usuario administrador validado."
    };

    Logger.log(JSON.stringify(resultado, null, 2));
    return resultado;

  } catch (error) {
    return {
      success: false,
      message: "Error validando estado de Jonatan: " + error.message
    };
  }
}

function TEST_JONATAN_05_validarTokenActual() {
  try {
    var sheet = TEST_JONATAN_ensureUsuariosKanban_();
    var headers = TEST_JONATAN_getHeaders_(sheet);
    var rowNumber = TEST_JONATAN_findUsuarioRow_(sheet, TEST_JONATAN_ADMIN_EMAIL);

    if (!rowNumber) {
      return {
        success: false,
        message: "Usuario no encontrado."
      };
    }

    var token = String(TEST_JONATAN_getCell_(sheet, rowNumber, headers, "TOKEN_CONFIGURACION") || "").trim();

    if (!token) {
      return {
        success: false,
        message: "El usuario no tiene TOKEN_CONFIGURACION activo."
      };
    }

    if (typeof SEG_validarTokenConfiguracionUsuarioKanban === "function") {
      return SEG_validarTokenConfiguracionUsuarioKanban(token);
    }

    var expira = TEST_JONATAN_getCell_(sheet, rowNumber, headers, "TOKEN_EXPIRA");
    var expDate = expira instanceof Date ? expira : new Date(expira);

    if (!expira || isNaN(expDate.getTime())) {
      return {
        success: false,
        message: "El token existe, pero no tiene fecha de expiración válida."
      };
    }

    if (expDate < new Date()) {
      return {
        success: false,
        message: "El token ya expiró.",
        tokenExpira: expDate
      };
    }

    return {
      success: true,
      message: "Token actual válido.",
      correo: TEST_JONATAN_ADMIN_EMAIL,
      tokenExpira: expDate,
      urlConfiguracion: TEST_JONATAN_construirUrlConfiguracion_(token)
    };

  } catch (error) {
    return {
      success: false,
      message: "Error validando token actual: " + error.message
    };
  }
}

// =====================================================================================
// HELPERS TEST JONATAN
// =====================================================================================

function TEST_JONATAN_ensureUsuariosKanban_() {
  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheetName = CONFIG.HOJA_USUARIOS_KANBAN || "Usuarios_Kanban";
  var sheet = ss.getSheetByName(sheetName);

  var headers = [
    "ID_USUARIO",
    "NOMBRE",
    "CORREO",
    "PASSWORD_HASH",
    "SALT",
    "ROL",
    "ACTIVO",
    "PRIMER_ACCESO",
    "TOKEN_CONFIGURACION",
    "TOKEN_EXPIRA",
    "FECHA_CREACION",
    "ULTIMO_ACCESO",
    "ULTIMA_MODIFICACION"
  ];

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.appendRow(headers);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  }

  var actuales = TEST_JONATAN_getHeaders_(sheet);

  headers.forEach(function(h) {
    if (actuales.indexOf(h) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(h);
    }
  });

  SpreadsheetApp.flush();

  sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .setFontWeight("bold")
    .setBackground("#0F766E")
    .setFontColor("#FFFFFF");

  sheet.setFrozenRows(1);

  return sheet;
}

function TEST_JONATAN_getHeaders_(sheet) {
  return sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getValues()[0]
    .map(function(h) {
      return String(h || "").trim();
    });
}

function TEST_JONATAN_idx_(headers, name) {
  return headers.indexOf(name);
}

function TEST_JONATAN_findUsuarioRow_(sheet, correo) {
  correo = String(correo || "").trim().toLowerCase();

  if (sheet.getLastRow() <= 1) {
    return 0;
  }

  var headers = TEST_JONATAN_getHeaders_(sheet);
  var idxCorreo = TEST_JONATAN_idx_(headers, "CORREO");

  if (idxCorreo === -1) {
    return 0;
  }

  var values = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
    .getValues();

  for (var i = 0; i < values.length; i++) {
    var rowCorreo = String(values[i][idxCorreo] || "").trim().toLowerCase();

    if (rowCorreo === correo) {
      return i + 2;
    }
  }

  return 0;
}

function TEST_JONATAN_setArrayValue_(row, headers, name, value) {
  var idx = TEST_JONATAN_idx_(headers, name);
  if (idx >= 0) {
    row[idx] = value;
  }
}

function TEST_JONATAN_setCell_(sheet, rowNumber, headers, name, value) {
  var idx = TEST_JONATAN_idx_(headers, name);
  if (idx >= 0) {
    sheet.getRange(rowNumber, idx + 1).setValue(value);
  }
}

function TEST_JONATAN_getCell_(sheet, rowNumber, headers, name) {
  var idx = TEST_JONATAN_idx_(headers, name);

  if (idx === -1) {
    return "";
  }

  return sheet.getRange(rowNumber, idx + 1).getValue();
}

function TEST_JONATAN_getAppUrl_() {
  try {
    if (typeof OGA_getAppUrl_ === "function") {
      var appUrl = String(OGA_getAppUrl_() || "").trim();

      if (appUrl) {
        return appUrl;
      }
    }
  } catch (e) {}

  try {
    return String(ScriptApp.getService().getUrl() || "").trim();
  } catch (e2) {
    return "";
  }
}

function TEST_JONATAN_construirUrlConfiguracion_(token) {
  var appUrl = TEST_JONATAN_getAppUrl_();

  if (!appUrl) {
    throw new Error("No se pudo obtener APP_URL. Configure CONFIG.APP_URL o despliegue la WebApp.");
  }

  return appUrl +
    "?page=configurarUsuarioKanban" +
    "&token=" + encodeURIComponent(token);
}

function TEST_JONATAN_escapeHtml_(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
} 

// =====================================================================================
// QA V6 - URLS FINALES DEL SISTEMA
// =====================================================================================
function QA_50_urlFinalesVotacionesKanban() {
  var base = OGA_getAppUrl_();
  return {
    success: true,
    baseUrl: base,
    kanbanUrl: base + "?page=seguimientoVotaciones",
    configuracionEjemplo: base + "?page=configurarUsuarioKanban&token=TOKEN_AQUI",
    votacionEjemplo: base + "?email=correo@oga.org.gt&reunion=15-2026"
  };
}


// =====================================================================================
// PATCH V7 - LOGIN KANBAN + LISTADO SEGURO POR ROL
// Corrige consola: runner[functionName] is not a function.
// Causa: SeguimientoVotaciones.html llama SEG_listarConsultasKanbanSeguro,
// pero esa función estaba en el addon separado y no dentro de Votaciones.gs.
// =====================================================================================

function SEG_loginUsuarioKanbanConPassword(payload) {
  try {
    payload = payload || {};

    var email = String(payload.email || '').trim().toLowerCase();
    var password = String(payload.password || '');

    if (!email) {
      return { success: false, message: 'Debe ingresar el correo institucional.' };
    }

    if (!password) {
      return { success: false, message: 'Debe ingresar la contraseña Kanban.' };
    }

    try { if (typeof SEG_ensureUsuariosKanban_ === 'function') SEG_ensureUsuariosKanban_(); } catch (e0) {}

    var usuario = SEG_LOGIN_getUsuarioKanbanPorCorreo_(email);

    if (!usuario || !usuario.ok) {
      return {
        success: false,
        message: usuario && usuario.message ? usuario.message : 'Usuario no encontrado en Usuarios_Kanban.'
      };
    }

    if (!usuario.activo) {
      return { success: false, message: 'El usuario está inactivo. Contacte al administrador.' };
    }

    if (!usuario.passwordHash || !usuario.salt) {
      return {
        success: false,
        code: 'PASSWORD_NO_CONFIGURADA',
        message: 'Este usuario todavía no tiene contraseña configurada. Use el correo de configuración enviado por el sistema o ingrese con DPI como respaldo.'
      };
    }

    var hashCalculado = SEG_LOGIN_hashPassword_(password, usuario.salt);

    if (hashCalculado !== usuario.passwordHash) {
      return { success: false, message: 'Contraseña incorrecta.' };
    }

    var token = Utilities.getUuid();

    var rolFinal = OGA_esAdministrador_(usuario.correo) ? 'ADMINISTRADOR' : String(usuario.rol || 'OFICIAL').trim().toUpperCase();

    var sesion = {
      email: usuario.correo,
      nombre: usuario.nombre,
      rol: rolFinal,
      institucion: 'OGA',
      origen: 'USUARIOS_KANBAN'
    };

    CacheService
      .getScriptCache()
      .put('SEG_PANEL_' + token, JSON.stringify(sesion), 21600);

    SEG_LOGIN_actualizarUltimoAcceso_(usuario);
    SEG_LOGIN_bitacora_('LOGIN_KANBAN_PASSWORD', 'Acceso autorizado por contraseña para ' + usuario.correo, usuario.idUsuario || usuario.correo);

    var relativeUrl = SEG_LOGIN_buildRelativeKanbanUrl_(token);
    var absoluteUrl = SEG_LOGIN_buildAbsoluteKanbanUrl_(token);

    return {
      success: true,
      usuario: sesion,
      token: token,
      url: absoluteUrl || relativeUrl,
      redirectUrl: absoluteUrl || relativeUrl,
      absoluteUrl: absoluteUrl,
      relativeUrl: relativeUrl,
      message: 'Acceso autorizado.'
    };

  } catch (err) {
    return { success: false, message: 'Error validando acceso Kanban: ' + err.message };
  }
}

function SEG_LOGIN_buildRelativeKanbanUrl_(token) {
  return '?page=seguimientoVotaciones&access=' + encodeURIComponent(String(token || ''));
}

function SEG_LOGIN_buildAbsoluteKanbanUrl_(token) {
  var appUrl = SEG_LOGIN_getAppUrl_();
  if (!appUrl) return '';
  return appUrl + SEG_LOGIN_buildRelativeKanbanUrl_(token);
}

function SEG_LOGIN_getUsuarioKanbanPorCorreo_(correo) {
  correo = String(correo || '').trim().toLowerCase();

  if (!correo) {
    return { ok: false, message: 'Correo vacío.' };
  }

  try {
    if (typeof CFG_getUsuarioPorCorreo_ === 'function') {
      var usuarioCfg = CFG_getUsuarioPorCorreo_(correo);
      if (usuarioCfg && usuarioCfg.ok) return usuarioCfg;
    }
  } catch (e) {}

  try { if (typeof SEG_ensureUsuariosKanban_ === 'function') SEG_ensureUsuariosKanban_(); } catch (e2) {}

  var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
  var sheetName = CONFIG.HOJA_USUARIOS_KANBAN || 'Usuarios_Kanban';
  var sheet = ss.getSheetByName(sheetName);

  if (!sheet || sheet.getLastRow() <= 1) {
    return { ok: false, message: 'No existe Usuarios_Kanban o no tiene usuarios.' };
  }

  var headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getValues()[0]
    .map(function(h) { return String(h || '').trim(); });

  function idx(name) { return headers.indexOf(name); }
  function boolValue(value) {
    return value === true || String(value || '').toUpperCase() === 'TRUE' || String(value || '').toUpperCase() === 'SI';
  }

  var idxCorreo = idx('CORREO');
  if (idxCorreo === -1) {
    return { ok: false, message: 'La hoja Usuarios_Kanban no tiene columna CORREO.' };
  }

  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var rowCorreo = String(row[idxCorreo] || '').trim().toLowerCase();

    if (rowCorreo !== correo) continue;

    var rol = idx('ROL') >= 0 ? String(row[idx('ROL')] || '') : '';
    if (OGA_esAdministrador_(rowCorreo)) rol = 'ADMINISTRADOR';

    return {
      ok: true,
      rowNumber: i + 2,
      idUsuario: idx('ID_USUARIO') >= 0 ? String(row[idx('ID_USUARIO')] || '') : '',
      nombre: idx('NOMBRE') >= 0 ? String(row[idx('NOMBRE')] || '') : '',
      correo: rowCorreo,
      passwordHash: idx('PASSWORD_HASH') >= 0 ? String(row[idx('PASSWORD_HASH')] || '') : '',
      salt: idx('SALT') >= 0 ? String(row[idx('SALT')] || '') : '',
      rol: rol || 'OFICIAL',
      activo: idx('ACTIVO') >= 0 ? boolValue(row[idx('ACTIVO')]) : true
    };
  }

  var dir = null;
  try { dir = OGA_buscarUsuarioDirectorio_(correo); } catch (e3) { dir = null; }
  if (dir) {
    return {
      ok: true,
      rowNumber: 0,
      idUsuario: '',
      nombre: dir.nombre || correo,
      correo: correo,
      passwordHash: '',
      salt: '',
      rol: OGA_esAdministrador_(correo) ? 'ADMINISTRADOR' : (dir.rol || 'OFICIAL'),
      activo: true
    };
  }

  if (OGA_esAdministrador_(correo)) {
    return {
      ok: true,
      rowNumber: 0,
      idUsuario: '',
      nombre: correo,
      correo: correo,
      passwordHash: '',
      salt: '',
      rol: 'ADMINISTRADOR',
      activo: true
    };
  }

  return { ok: false, message: 'Usuario no encontrado en Usuarios_Kanban: ' + correo };
}

function SEG_LOGIN_hashPassword_(password, salt) {
  try {
    if (typeof CFG_hashPassword_ === 'function') {
      return CFG_hashPassword_(password, salt);
    }
  } catch (e) {}

  var raw = String(salt || '') + '::' + String(password || '') + '::KANBAN_OGA_V2';
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    raw,
    Utilities.Charset.UTF_8
  );

  return bytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function SEG_LOGIN_actualizarUltimoAcceso_(usuario) {
  try {
    var ss = SpreadsheetApp.openById(CONFIG.VOTACIONES);
    var sheetName = CONFIG.HOJA_USUARIOS_KANBAN || 'Usuarios_Kanban';
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet || !usuario.rowNumber) return;

    var headers = sheet
      .getRange(1, 1, 1, sheet.getLastColumn())
      .getValues()[0]
      .map(function(h) { return String(h || '').trim(); });

    var idxUltimo = headers.indexOf('ULTIMO_ACCESO');
    var idxMod = headers.indexOf('ULTIMA_MODIFICACION');
    var ahora = new Date();

    if (idxUltimo >= 0) sheet.getRange(usuario.rowNumber, idxUltimo + 1).setValue(ahora);
    if (idxMod >= 0) sheet.getRange(usuario.rowNumber, idxMod + 1).setValue(ahora);
  } catch (err) {
    Logger.log('SEG_LOGIN_actualizarUltimoAcceso_: ' + err.message);
  }
}

function SEG_LOGIN_normalizarAppUrl_(url) {
  url = String(url || '').trim();
  if (!url) return '';
  url = url.split('#')[0].split('?')[0];
  url = url.replace(/\/dev$/, '/exec');
  if (url.indexOf('/macros/s/') !== -1 && !/\/exec$/.test(url)) {
    url = url.replace(/\/+$/, '') + '/exec';
  }
  return url.replace(/\/+$/, '');
}

function SEG_LOGIN_getAppUrl_() {
  try {
    var serviceUrl = SEG_LOGIN_normalizarAppUrl_(ScriptApp.getService().getUrl());
    if (serviceUrl && serviceUrl.indexOf('/exec') !== -1) return serviceUrl;
  } catch (e0) {}

  try {
    if (typeof OGA_getAppUrl_ === 'function') {
      var appUrl = SEG_LOGIN_normalizarAppUrl_(OGA_getAppUrl_());
      if (appUrl && appUrl.indexOf('CAMBIAR_URL') === -1 && appUrl.indexOf('/exec') !== -1) return appUrl;
    }
  } catch (e1) {}

  try {
    if (CONFIG && CONFIG.APP_URL && String(CONFIG.APP_URL).indexOf('CAMBIAR_URL') === -1) {
      var cfgUrl = SEG_LOGIN_normalizarAppUrl_(CONFIG.APP_URL);
      if (cfgUrl && cfgUrl.indexOf('/exec') !== -1) return cfgUrl;
    }
  } catch (e2) {}

  return '';
}

function SEG_LOGIN_bitacora_(accion, detalle, referencia) {
  try {
    if (typeof SEG_bitacoraSeguimiento_ === 'function') {
      SEG_bitacoraSeguimiento_(accion, detalle, referencia || '');
    }
  } catch (e) {}
}

// ADMINISTRADOR: ve todas las consultas.
// OFICIAL: ve únicamente consultas asignadas a su Responsable_Email, o donde participó.
function SEG_listarConsultasKanbanSeguro(payload) {
  try {
    payload = payload || {};
    var reunion = String(payload.reunion || '').trim();
    var email = String(payload.usuarioEmail || payload.email || '').trim().toLowerCase();
    var rolPayload = String(payload.usuarioRol || payload.rol || '').trim().toUpperCase();

    if (!email) {
      return { success: false, data: [], message: 'Sesión Kanban inválida. Inicie sesión nuevamente.' };
    }

    try { if (typeof SEG_ensureUsuariosKanban_ === 'function') SEG_ensureUsuariosKanban_(); } catch (e0) {}

    var usuario = SEG_LOGIN_getUsuarioKanbanPorCorreo_(email);
    if (!usuario || !usuario.ok) {
      return { success: false, data: [], message: usuario && usuario.message ? usuario.message : ('Usuario no encontrado: ' + email) };
    }

    if (!usuario.activo) {
      return { success: false, data: [], message: 'Usuario inactivo. Contacte al administrador.' };
    }

    var rol = String(usuario.rol || rolPayload || '').trim().toUpperCase();
    if (OGA_esAdministrador_(email)) rol = 'ADMINISTRADOR';
    if (!rol) rol = 'OFICIAL';

    var res = SEG_listarConsultasKanban(reunion);
    if (!res || res.success === false) {
      return res || { success: false, data: [], message: 'No fue posible cargar el Kanban.' };
    }

    var data = Array.isArray(res.data) ? res.data : [];

    if (rol === 'ADMINISTRADOR') {
      return {
        success: true,
        data: JSON.parse(JSON.stringify(data)),
        usuario: { email: email, nombre: usuario.nombre || email, rol: rol },
        message: 'Kanban cargado como ADMINISTRADOR. Total consultas: ' + data.length + '.'
      };
    }

    var filtradas = data.filter(function(c) {
      var responsableEmail = String(c.responsableEmail || '').trim().toLowerCase();
      var respondidoPorEmail = String(c.respondidoPorEmail || '').trim().toLowerCase();
      var ultimoAutorEmail = String(c.ultimoAutorEmail || '').trim().toLowerCase();
      return responsableEmail === email || respondidoPorEmail === email || ultimoAutorEmail === email;
    });

    return {
      success: true,
      data: JSON.parse(JSON.stringify(filtradas)),
      usuario: { email: email, nombre: usuario.nombre || email, rol: rol },
      message: 'Kanban cargado como OFICIAL. Consultas asignadas: ' + filtradas.length + '.'
    };

  } catch (err) {
    return { success: false, data: [], message: 'Error cargando Kanban seguro: ' + err.message };
  }
}

function QA_44_validarFuncionLoginPasswordKanban() {
  return {
    success: typeof SEG_loginUsuarioKanbanConPassword === 'function',
    funcion: 'SEG_loginUsuarioKanbanConPassword',
    message: 'Función de login por contraseña Kanban disponible.'
  };
}

function QA_48_debugUrlLoginKanbanV7() {
  var appUrl = SEG_LOGIN_getAppUrl_();
  return {
    success: !!(appUrl && appUrl.indexOf('/exec') !== -1),
    appUrl: appUrl,
    ejemplo: appUrl ? appUrl + '?page=seguimientoVotaciones&access=TOKEN_PRUEBA' : '',
    message: appUrl && appUrl.indexOf('/exec') !== -1
      ? 'URL del WebApp normalizada correctamente.'
      : 'No se pudo obtener una URL /exec válida. Revise el despliegue.'
  };
}

function QA_49_validarKanbanSeguroJonatan() {
  return SEG_listarConsultasKanbanSeguro({
    reunion: '',
    usuarioEmail: 'jalvarado@oga.org.gt',
    usuarioRol: 'ADMINISTRADOR'
  });
}

function QA_51_validarFuncionesKanbanV7() {
  return {
    success:
      typeof SEG_loginUsuarioKanbanConPassword === 'function' &&
      typeof SEG_listarConsultasKanbanSeguro === 'function' &&
      typeof SEG_obtenerConsultaKanbanDetalle === 'function',
    loginPassword: typeof SEG_loginUsuarioKanbanConPassword === 'function',
    listarSeguro: typeof SEG_listarConsultasKanbanSeguro === 'function',
    detalleConsulta: typeof SEG_obtenerConsultaKanbanDetalle === 'function',
    message: 'Funciones Kanban V7 disponibles. Si todo está true, el error runner[functionName] desaparece al desplegar nueva versión.'
  };
}
