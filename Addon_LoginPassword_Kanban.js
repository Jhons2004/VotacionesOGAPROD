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

function QA_44_validarFuncionLoginPasswordKanban() {
  return {
    success: typeof SEG_loginUsuarioKanbanConPassword === 'function',
    funcion: 'SEG_loginUsuarioKanbanConPassword',
    message: 'Función de login por contraseña Kanban disponible.'
  };
}

function QA_45_probarLoginJonatanKanban(password) {
  return SEG_loginUsuarioKanbanConPassword({
    email: 'jalvarado@oga.org.gt',
    password: password || ''
  });
}

function QA_46_debugUrlLoginKanban() {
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


function QA_47_probarTokenUrlJonatan() {
  var usuario = SEG_LOGIN_getUsuarioKanbanPorCorreo_('jalvarado@oga.org.gt');
  return {
    success: !!(usuario && usuario.ok),
    usuario: usuario && usuario.ok ? { correo: usuario.correo, nombre: usuario.nombre, rol: usuario.rol, tienePassword: !!usuario.passwordHash, tieneSalt: !!usuario.salt } : usuario,
    appUrl: SEG_LOGIN_getAppUrl_(),
    ejemploRelativo: SEG_LOGIN_buildRelativeKanbanUrl_('TOKEN_QA'),
    ejemploAbsoluto: SEG_LOGIN_buildAbsoluteKanbanUrl_('TOKEN_QA')
  };
}
