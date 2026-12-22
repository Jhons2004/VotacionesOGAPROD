// =====================================================================================
// ADDON LOGIN KANBAN POR CONTRASEÑA - VOTACIONES OGA
// Archivo: Addon_LoginPassword_Kanban.gs
// Versión V4: devuelve token y evita depender de redirecciones internas del iframe.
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
        message: 'Este usuario todavía no tiene contraseña configurada. Use el correo de configuración enviado por el sistema.'
      };
    }

    var hashCalculado = SEG_LOGIN_hashPassword_(password, usuario.salt);

    if (hashCalculado !== usuario.passwordHash) {
      return { success: false, message: 'Contraseña incorrecta.' };
    }

    var token = Utilities.getUuid();

    var sesion = {
      email: usuario.correo,
      nombre: usuario.nombre,
      rol: usuario.rol,
      institucion: 'OGA',
      origen: 'USUARIOS_KANBAN'
    };

    CacheService
      .getScriptCache()
      .put('SEG_PANEL_' + token, JSON.stringify(sesion), 21600); // 6 horas

    SEG_LOGIN_actualizarUltimoAcceso_(usuario);
    SEG_LOGIN_bitacora_('LOGIN_KANBAN_PASSWORD', 'Acceso autorizado por contraseña para ' + usuario.correo, usuario.idUsuario || usuario.correo);

    var relativeUrl = SEG_LOGIN_buildRelativeKanbanUrl_(token);
    var absoluteUrl = SEG_LOGIN_buildAbsoluteKanbanUrl_(token);

    return {
      success: true,
      usuario: sesion,
      // IMPORTANTE V3:
      // En HtmlService la página corre dentro de un iframe de googleusercontent.
      // Por eso NO se debe navegar con window.location.href a una URL relativa,
      // porque puede dejar el iframe en blanco o generar 404.
      // El HTML debe abrir esta URL absoluta con window.open(url, '_top').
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

  // Usa el helper del addon de configuración si ya existe.
  try {
    if (typeof CFG_getUsuarioPorCorreo_ === 'function') {
      var usuarioCfg = CFG_getUsuarioPorCorreo_(correo);
      if (usuarioCfg && usuarioCfg.ok) return usuarioCfg;
    }
  } catch (e) {}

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

    return {
      ok: true,
      rowNumber: i + 2,
      idUsuario: idx('ID_USUARIO') >= 0 ? String(row[idx('ID_USUARIO')] || '') : '',
      nombre: idx('NOMBRE') >= 0 ? String(row[idx('NOMBRE')] || '') : '',
      correo: rowCorreo,
      passwordHash: idx('PASSWORD_HASH') >= 0 ? String(row[idx('PASSWORD_HASH')] || '') : '',
      salt: idx('SALT') >= 0 ? String(row[idx('SALT')] || '') : '',
      rol: idx('ROL') >= 0 ? String(row[idx('ROL')] || '') : '',
      activo: idx('ACTIVO') >= 0 ? boolValue(row[idx('ACTIVO')]) : true
    };
  }

  return { ok: false, message: 'Usuario no encontrado en Usuarios_Kanban: ' + correo };
}

function SEG_LOGIN_hashPassword_(password, salt) {
  // Usa el mismo hash del addon de configuración si existe.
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

function SEG_LOGIN_getAppUrl_() {
  var candidates = [];

  // V3: primero se usa la URL real del deployment activo del WebApp.
  // Esto evita que una CONFIG.APP_URL vieja, /dev, incompleta o escrita a mano
  // mande al usuario a Google Drive/404 o a una versión incorrecta.
  try {
    candidates.push(String(ScriptApp.getService().getUrl() || '').trim());
  } catch (e0) {}

  try {
    if (typeof OGA_getAppUrl_ === 'function') {
      candidates.push(String(OGA_getAppUrl_() || '').trim());
    }
  } catch (e1) {}

  try {
    if (CONFIG && CONFIG.APP_URL) {
      candidates.push(String(CONFIG.APP_URL || '').trim());
    }
  } catch (e2) {}

  for (var i = 0; i < candidates.length; i++) {
    var url = String(candidates[i] || '').trim().replace(/\/+$/, '');
    if (SEG_LOGIN_esWebAppUrlValida_(url)) return url;
  }

  return '';
}

function SEG_LOGIN_esWebAppUrlValida_(url) {
  url = String(url || '').trim();
  if (!url) return false;
  if (url.indexOf('CAMBIAR_URL') !== -1) return false;
  if (url.indexOf('TU_ID_DEPLOYMENT') !== -1) return false;
  if (url.indexOf('drive.google.com') !== -1) return false;
  if (url.indexOf('/macros/s/') === -1) return false;
  if (url.indexOf('/exec') === -1) return false;
  return true;
}

function SEG_LOGIN_bitacora_(accion, detalle, referencia) {
  try {
    if (typeof SEG_bitacoraSeguimiento_ === 'function') {
      SEG_bitacoraSeguimiento_(accion, detalle, referencia || '');
    }
  } catch (e) {}
}

function QA_44_validarFuncionLoginPasswordKanban_() {
  return {
    success: typeof SEG_loginUsuarioKanbanConPassword === 'function',
    funcion: 'SEG_loginUsuarioKanbanConPassword',
    message: 'Función de login por contraseña Kanban disponible.'
  };
}

function QA_45_probarLoginJonatanKanban_(password) {
  return SEG_loginUsuarioKanbanConPassword({
    email: 'jalvarado@oga.org.gt',
    password: password || ''
  });
}

function QA_46_debugUrlLoginKanban_() {
  var configUrl = '';
  var ogaUrl = '';
  var scriptUrl = '';

  try { configUrl = String(CONFIG.APP_URL || ''); } catch (e) {}
  try { if (typeof OGA_getAppUrl_ === 'function') ogaUrl = String(OGA_getAppUrl_() || ''); } catch (e2) { ogaUrl = 'ERROR: ' + e2.message; }
  try { scriptUrl = String(ScriptApp.getService().getUrl() || ''); } catch (e3) { scriptUrl = 'ERROR: ' + e3.message; }

  return {
    success: true,
    configAppUrl: configUrl,
    ogaGetAppUrl: ogaUrl,
    scriptServiceUrl: scriptUrl,
    appUrlUsada: SEG_LOGIN_getAppUrl_(),
    usaUrlAbsolutaTopEnLogin: true,
    ejemploRelativeUrl: SEG_LOGIN_buildRelativeKanbanUrl_('TOKEN_PRUEBA'),
    configAppUrlValida: SEG_LOGIN_esWebAppUrlValida_(configUrl),
    scriptServiceUrlValida: SEG_LOGIN_esWebAppUrlValida_(scriptUrl),
    message: 'El login V3 usa URL absoluta del deployment activo y el HTML navega con window.open(url, _top). CONFIG.APP_URL queda solo como respaldo.'
  };
}


function QA_47_probarTokenUrlJonatan_() {
  var usuario = SEG_LOGIN_getUsuarioKanbanPorCorreo_('jalvarado@oga.org.gt');
  return {
    success: !!(usuario && usuario.ok),
    usuario: usuario && usuario.ok ? { correo: usuario.correo, nombre: usuario.nombre, rol: usuario.rol, tienePassword: !!usuario.passwordHash, tieneSalt: !!usuario.salt } : usuario,
    appUrl: SEG_LOGIN_getAppUrl_(),
    ejemploRelativo: SEG_LOGIN_buildRelativeKanbanUrl_('TOKEN_QA'),
    ejemploAbsoluto: SEG_LOGIN_buildAbsoluteKanbanUrl_('TOKEN_QA')
  };
}

/**
 * 1. CORROBORACIÓN DE CUENTAS KANBAN
 * Revisa la hoja Usuarios_Kanban sin modificar datos y clasifica exactamente
 * quiénes ya crearon su contraseña y quiénes siguen pendientes.
 */
function SEG_corroborarEstadoUsuariosKanban(opciones) {
  opciones = opciones || {};
  var filtroRoles = Array.isArray(opciones.roles) && opciones.roles.length
    ? opciones.roles.map(function(r) { return String(r || "").trim().toUpperCase(); })
    : null;

  var sheet = CFG_ensureUsuariosKanban_();
  if (sheet.getLastRow() <= 1) {
    return {
      success: false,
      message: "La hoja Usuarios_Kanban no tiene usuarios registrados."
    };
  }

  var headers = CFG_getHeaders_(sheet);
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();

  var yaCrearonCuenta = [];
  var aunNoCreanCuenta = [];
  var inactivos = [];

  for (var i = 0; i < data.length; i++) {
    var u = CFG_rowToUsuario_(data[i], headers, i + 2);
    if (!u.correo) continue;

    var rol = String(u.rol || "").trim().toUpperCase();
    if (filtroRoles && filtroRoles.indexOf(rol) === -1) continue;

    var tieneHash = Boolean(String(u.passwordHash || "").trim());
    var tieneSalt = Boolean(String(u.salt || "").trim());
    // Criterio idéntico al del login (Addon_LoginPassword_Kanban.js)
    var cuentaConfigurada = tieneHash && tieneSalt;
    var haIngresado = Boolean(u.ultimoAcceso);
    var tokenVigente = CFG_tokenVigente_(u);

    var registro = {
      fila: u.rowNumber,
      idUsuario: u.idUsuario,
      nombre: u.nombre,
      correo: u.correo,
      rol: rol,
      activo: u.activo,
      cuentaConfigurada: cuentaConfigurada,
      haIngresado: haIngresado,
      ultimoAcceso: u.ultimoAcceso || null,
      tokenVigente: tokenVigente,
      tokenExpira: u.tokenExpira || null
    };

    if (!u.activo) {
      registro.estadoCuenta = "INACTIVO";
      inactivos.push(registro);
      continue;
    }

    if (cuentaConfigurada) {
      registro.estadoCuenta = haIngresado
        ? "CONFIGURADA_CON_ACCESO"
        : "CONFIGURADA_SIN_PRIMER_LOGIN";
      yaCrearonCuenta.push(registro);
    } else {
      registro.estadoCuenta = tokenVigente
        ? "PENDIENTE_ENLACE_VIGENTE"
        : "PENDIENTE_REQUIERE_NUEVO_ENLACE";
      aunNoCreanCuenta.push(registro);
    }
  }

  var resumen = {
    totalEvaluados: yaCrearonCuenta.length + aunNoCreanCuenta.length + inactivos.length,
    totalYaCrearonCuenta: yaCrearonCuenta.length,
    totalAunNoCreanCuenta: aunNoCreanCuenta.length,
    totalInactivos: inactivos.length
  };

  Logger.log("=== RESUMEN CUENTAS KANBAN ===");
  Logger.log(JSON.stringify(resumen, null, 2));
  Logger.log("--- YA CREARON CUENTA (" + yaCrearonCuenta.length + ") ---");
  yaCrearonCuenta.forEach(function(x) {
    Logger.log("✔ [" + x.rol + "] " + x.nombre + " <" + x.correo + "> | " + x.estadoCuenta);
  });
  Logger.log("--- AÚN NO CREAN CUENTA (" + aunNoCreanCuenta.length + ") ---");
  aunNoCreanCuenta.forEach(function(x) {
    Logger.log("⏳ [" + x.rol + "] " + x.nombre + " <" + x.correo + "> | " + x.estadoCuenta);
  });

  return {
    success: true,
    resumen: resumen,
    yaCrearonCuenta: yaCrearonCuenta,
    aunNoCreanCuenta: aunNoCreanCuenta,
    inactivos: inactivos,
    message: "Corroboración completada: " + yaCrearonCuenta.length +
      " con cuenta creada, " + aunNoCreanCuenta.length +
      " pendientes y " + inactivos.length + " inactivos."
  };
}

/**
 * Helper interno para obtener siempre la URL activa y válida del WebApp.
 */
function CFG_obtenerUrlWebAppSegura_() {
  if (typeof SEG_LOGIN_getAppUrl_ === "function") {
    var urlLogin = SEG_LOGIN_getAppUrl_();
    if (urlLogin) return urlLogin;
  }
  try {
    var urlService = String(ScriptApp.getService().getUrl() || "").trim().replace(/\/+$/, "");
    if (urlService.indexOf("/macros/s/") !== -1 && urlService.indexOf("/exec") !== -1) {
      return urlService;
    }
  } catch (e) {}
  return CFG_getAppUrl_();
}

/**
 * 2. ENVÍO SEGURO Y CLARO SOLO A USUARIOS PENDIENTES
 * - Primero corrobora quiénes ya tienen cuenta y quiénes no.
 * - NO sobrescribe usuarios existentes ni reactiva usuarios inactivos.
 * - Solo envía correo a los usuarios activos que aún no crean contraseña.
 */
function SEG_procesarCorreosUsuariosPendientesKanban_(opciones) {
  opciones = opciones || {};
  var enviar = opciones.enviar === true;
  var roles = Array.isArray(opciones.roles) && opciones.roles.length
    ? opciones.roles
    : ["OFICIAL"];
  var forzarNuevoToken = opciones.forzarNuevoToken === true;

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { success: false, message: "Sistema ocupado. Intente nuevamente." };
  }

  try {
    // Paso 1: Corroborar estado real sin alterar la hoja
    var auditoria = SEG_corroborarEstadoUsuariosKanban({ roles: roles });
    if (!auditoria.success) return auditoria;

    var pendientes = auditoria.aunNoCreanCuenta;
    if (pendientes.length === 0) {
      return {
        success: true,
        modo: enviar ? "ENVIO_REAL" : "SIMULACION",
        resumenAuditoria: auditoria.resumen,
        enviados: 0,
        yaConfigurados: auditoria.yaCrearonCuenta,
        pendientesProcesados: [],
        message: "Todos los usuarios activos de los roles seleccionados ya crearon su cuenta."
      };
    }

    var sheet = CFG_ensureUsuariosKanban_();
    var headers = CFG_getHeaders_(sheet);
    var idxToken = CFG_idx_(headers, "TOKEN_CONFIGURACION");
    var idxTokenExpira = CFG_idx_(headers, "TOKEN_EXPIRA");
    var idxMod = CFG_idx_(headers, "ULTIMA_MODIFICACION");

    var baseUrl = CFG_obtenerUrlWebAppSegura_();
    var ahora = new Date();
    var enviados = 0;
    var errores = 0;
    var detallePendientes = [];

    for (var i = 0; i < pendientes.length; i++) {
      var p = pendientes[i];
      var usuario = CFG_getUsuarioPorCorreo_(p.correo);
      if (!usuario.ok || !usuario.activo) continue;

      // Doble verificación de seguridad antes de tocar el registro o enviar correo
      if (usuario.passwordHash && usuario.salt) continue;

      var token = usuario.tokenConfiguracion;
      var tokenRenovado = false;

      if (!token || !CFG_tokenVigente_(usuario) || forzarNuevoToken) {
        token = CFG_generarToken_();
        sheet.getRange(usuario.rowNumber, idxToken + 1).setValue(token);
        sheet.getRange(usuario.rowNumber, idxTokenExpira + 1).setValue(CFG_fechaExpiracionToken_());
        sheet.getRange(usuario.rowNumber, idxMod + 1).setValue(ahora);
        tokenRenovado = true;
      }

      var urlConfig = baseUrl + "?page=configurarUsuarioKanban&token=" + encodeURIComponent(token);

      if (!enviar) {
        detallePendientes.push({
          correo: usuario.correo,
          nombre: usuario.nombre,
          rol: usuario.rol,
          accion: "SIMULACION_PENDIENTE",
          tokenRenovado: tokenRenovado,
          urlConfiguracion: urlConfig
        });
        continue;
      }

      try {
        CFG_enviarCorreoConfiguracionUsuario_(usuario, urlConfig);
        enviados++;
        detallePendientes.push({
          correo: usuario.correo,
          nombre: usuario.nombre,
          rol: usuario.rol,
          accion: "CORREO_ENVIADO",
          tokenRenovado: tokenRenovado
        });
        CFG_registrarBitacora_(
          "EMAIL_CONFIG_PENDIENTE_ENVIADO",
          "Enlace de configuración enviado a usuario pendiente: " + usuario.correo,
          usuario.idUsuario
        );
      } catch (mailErr) {
        errores++;
        detallePendientes.push({
          correo: usuario.correo,
          nombre: usuario.nombre,
          rol: usuario.rol,
          accion: "ERROR_ENVIO",
          error: mailErr.message
        });
        CFG_registrarBitacora_(
          "EMAIL_CONFIG_PENDIENTE_ERROR",
          "Error enviando a " + usuario.correo + ": " + mailErr.message,
          usuario.idUsuario
        );
      }
    }

    SpreadsheetApp.flush();

    return {
      success: errores === 0,
      modo: enviar ? "ENVIO_REAL" : "SIMULACION",
      resumenAuditoria: auditoria.resumen,
      enviados: enviados,
      errores: errores,
      yaConfigurados: auditoria.yaCrearonCuenta,
      pendientesProcesados: detallePendientes,
      message: enviar
        ? "Proceso finalizado. Ya tenían cuenta: " + auditoria.yaCrearonCuenta.length +
          " | Correos enviados a pendientes: " + enviados + " | Errores: " + errores + "."
        : "Simulación lista. Ya tienen cuenta: " + auditoria.yaCrearonCuenta.length +
          " | Pendientes por notificar: " + detallePendientes.length + "."
    };
  } catch (err) {
    return { success: false, message: "Error procesando pendientes Kanban: " + err.message };
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

// --- WRAPPERS LISTOS PARA EJECUTAR DESDE EL EDITOR ---

/** Solo corrobora el estado de todos los usuarios (Administradores y Oficiales) sin enviar correos */
function SEG_corroborarTodosLosUsuariosKanban() {
  return SEG_corroborarEstadoUsuariosKanban({ roles: ["ADMINISTRADOR", "OFICIAL"] });
}

/** Corrobora y simula el envío únicamente a Oficiales sin cuenta creada */
function SEG_simularEnvioOficialesPendientesKanban() {
  return SEG_procesarCorreosUsuariosPendientesKanban_({
    enviar: false,
    roles: ["OFICIAL"]
  });
}

/** Corrobora y envía el correo real únicamente a Oficiales sin cuenta creada */
function SEG_enviarCorreoOficialesPendientesKanban_PRODUCCION() {
  return SEG_procesarCorreosUsuariosPendientesKanban_({
    enviar: true,
    roles: ["OFICIAL"]
  });
}

function enviarCorreoAEstefani() {
  var resultado = SEG_enviarCorreoConfiguracionUsuarioIndividual("eajuchan@oga.org.gt");
  Logger.log(resultado);
}