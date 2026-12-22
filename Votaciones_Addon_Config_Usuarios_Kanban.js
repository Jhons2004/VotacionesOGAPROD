/*****************************************************************************************
 * VOTACIONES OGA - CONFIGURACIÓN DE USUARIOS KANBAN
 * Complemento seguro para PRODUCCIÓN
 *
 * Qué hace:
 *  - Crea/valida Usuarios_Kanban.
 *  - Siembra directorio inicial de administradores y oficiales.
 *  - Genera tokens de configuración.
 *  - Envía correo individual a cada Oficial para configurar su contraseña.
 *  - Permite validar token y guardar contraseña con hash + salt.
 *
 * IMPORTANTE:
 *  - NO envía contraseñas por correo.
 *  - NO guarda contraseña en texto plano.
 *  - NO depende de Session.getActiveUser().getEmail() para autorización.
 *  - Requiere que doGet tenga la ruta page=configurarUsuarioKanban.
 *****************************************************************************************/

var CFG_USUARIOS_KANBAN = {
  SHEET_NAME: "Usuarios_Kanban",
  TOKEN_DIAS: 7,
  MIN_PASSWORD: 8,
  ADMIN_DEFAULTS: [
    "carchila@oga.org.gt",
    "eajuchan@oga.org.gt",
    "jalvarado@oga.org.gt"
  ],
  HEADERS: [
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
  ]
};

function CFG_getSpreadsheetId_() {
  if (typeof CONFIG !== "undefined" && CONFIG && CONFIG.VOTACIONES) {
    return CONFIG.VOTACIONES;
  }
  throw new Error("No se encontró CONFIG.VOTACIONES.");
}

function CFG_getAppUrl_() {
  try {
    if (
      typeof CONFIG !== "undefined" &&
      CONFIG &&
      CONFIG.APP_URL &&
      String(CONFIG.APP_URL).trim() &&
      String(CONFIG.APP_URL).indexOf("CAMBIAR_URL") === -1
    ) {
      return String(CONFIG.APP_URL).trim().replace(/\/+$/, "");
    }
  } catch (e) {}

  try {
    return ScriptApp.getService().getUrl();
  } catch (err) {
    throw new Error("No se pudo obtener la URL del WebApp. Configure CONFIG.APP_URL con la URL de producción.");
  }
}

function CFG_normalizarCorreo_(correo) {
  return String(correo || "").trim().toLowerCase();
}

function CFG_bool_(value) {
  return value === true || String(value || "").toUpperCase() === "TRUE" || String(value || "").toUpperCase() === "SI";
}

function CFG_getHeaders_(sheet) {
  if (!sheet || sheet.getLastColumn() < 1) return [];
  return sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getValues()[0]
    .map(function(h) { return String(h || "").trim(); });
}

function CFG_idx_(headers, name) {
  return headers.indexOf(name);
}

function CFG_setCell_(row, headers, name, value) {
  var idx = CFG_idx_(headers, name);
  if (idx >= 0) row[idx] = value;
}

function CFG_ensureUsuariosKanban_() {
  var ss = SpreadsheetApp.openById(CFG_getSpreadsheetId_());
  var sheet = ss.getSheetByName(CFG_USUARIOS_KANBAN.SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(CFG_USUARIOS_KANBAN.SHEET_NAME);
    sheet.appendRow(CFG_USUARIOS_KANBAN.HEADERS);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(CFG_USUARIOS_KANBAN.HEADERS);
  }

  CFG_USUARIOS_KANBAN.HEADERS.forEach(function(header) {
    var actuales = CFG_getHeaders_(sheet);
    if (actuales.indexOf(header) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(header);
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

function CFG_directorioUsuariosKanban_() {
  return [
    { nombre: "Carlos Archila", correo: "carchila@oga.org.gt", rol: "ADMINISTRADOR" },
    { nombre: "Estefani Ajuchán", correo: "eajuchan@oga.org.gt", rol: "ADMINISTRADOR" },
    { nombre: "Jonatan Alvarado", correo: "jalvarado@oga.org.gt", rol: "ADMINISTRADOR" },
    { nombre: "Info OGA", correo: "info@oga.org.gt", rol: "ADMINISTRADOR" },

    { nombre: "Addy Campos", correo: "acampos@oga.org.gt", rol: "OFICIAL" },
    { nombre: "Alberto Melendez", correo: "amelendez@oga.org.gt", rol: "OFICIAL" },
    { nombre: "Alex Pineda", correo: "ppineda@oga.org.gt", rol: "OFICIAL" },
    { nombre: "Boris Juárez", correo: "bjuarez@oga.org.gt", rol: "OFICIAL" },
    { nombre: "Duberly Barillas", correo: "dbarillas@oga.org.gt", rol: "OFICIAL" },
    { nombre: "Gabriela Quevedo", correo: "gquevedo@oga.org.gt", rol: "OFICIAL" },
    { nombre: "Karla Santizo", correo: "ksantizo@oga.org.gt", rol: "OFICIAL" },
    { nombre: "Lidia Sanchez", correo: "lsanchez@oga.org.gt", rol: "OFICIAL" },
    { nombre: "Sindy Ochoa", correo: "sochoa@oga.org.gt", rol: "OFICIAL" },
    { nombre: "Michelle Menendez", correo: "mmenendez@oga.org.gt", rol: "OFICIAL" }
  ];
}

function CFG_generarToken_() {
  return Utilities.getUuid() + "-" + Utilities.getUuid().slice(0, 8);
}

function CFG_fechaExpiracionToken_() {
  var d = new Date();
  d.setDate(d.getDate() + CFG_USUARIOS_KANBAN.TOKEN_DIAS);
  return d;
}

function CFG_sha256Hex_(text) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(text || ""),
    Utilities.Charset.UTF_8
  );

  return bytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
}

function CFG_hashPassword_(password, salt) {
  return CFG_sha256Hex_(String(salt || "") + "::" + String(password || "") + "::KANBAN_OGA_V2");
}

function CFG_validarPassword_(password) {
  password = String(password || "");

  if (password.length < CFG_USUARIOS_KANBAN.MIN_PASSWORD) {
    return { ok: false, message: "La contraseña debe tener al menos " + CFG_USUARIOS_KANBAN.MIN_PASSWORD + " caracteres." };
  }

  if (!/[A-ZÁÉÍÓÚÑ]/.test(password)) {
    return { ok: false, message: "La contraseña debe incluir al menos una letra mayúscula." };
  }

  if (!/[a-záéíóúñ]/.test(password)) {
    return { ok: false, message: "La contraseña debe incluir al menos una letra minúscula." };
  }

  if (!/[0-9]/.test(password)) {
    return { ok: false, message: "La contraseña debe incluir al menos un número." };
  }

  return { ok: true, message: "Contraseña válida." };
}

function CFG_getAdminCorreos_() {
  var base = [];

  try {
    if (typeof CONFIG !== "undefined" && CONFIG && Array.isArray(CONFIG.ADMINISTRADORES)) {
      base = base.concat(CONFIG.ADMINISTRADORES);
    }
  } catch (e) {}

  base = base.concat(CFG_USUARIOS_KANBAN.ADMIN_DEFAULTS);

  var map = {};
  base.forEach(function(c) {
    c = CFG_normalizarCorreo_(c);
    if (c) map[c] = true;
  });

  return Object.keys(map);
}

function CFG_urlConfiguracionUsuario_(token) {
  return CFG_getAppUrl_() + "?page=configurarUsuarioKanban&token=" + encodeURIComponent(String(token || ""));
}

function CFG_urlKanbanLogin_() {
  return CFG_getAppUrl_() + "?page=seguimientoVotaciones";
}

function CFG_rowToUsuario_(row, headers, rowNumber) {
  return {
    ok: true,
    rowNumber: rowNumber,
    idUsuario: String(row[CFG_idx_(headers, "ID_USUARIO")] || ""),
    nombre: String(row[CFG_idx_(headers, "NOMBRE")] || ""),
    correo: CFG_normalizarCorreo_(row[CFG_idx_(headers, "CORREO")]),
    passwordHash: String(row[CFG_idx_(headers, "PASSWORD_HASH")] || ""),
    salt: String(row[CFG_idx_(headers, "SALT")] || ""),
    rol: String(row[CFG_idx_(headers, "ROL")] || ""),
    activo: CFG_bool_(row[CFG_idx_(headers, "ACTIVO")]),
    primerAcceso: CFG_bool_(row[CFG_idx_(headers, "PRIMER_ACCESO")]),
    tokenConfiguracion: String(row[CFG_idx_(headers, "TOKEN_CONFIGURACION")] || ""),
    tokenExpira: row[CFG_idx_(headers, "TOKEN_EXPIRA")],
    fechaCreacion: row[CFG_idx_(headers, "FECHA_CREACION")],
    ultimoAcceso: row[CFG_idx_(headers, "ULTIMO_ACCESO")],
    ultimaModificacion: row[CFG_idx_(headers, "ULTIMA_MODIFICACION")]
  };
}

function CFG_getUsuarioPorCorreo_(correo) {
  var sheet = CFG_ensureUsuariosKanban_();
  correo = CFG_normalizarCorreo_(correo);

  if (!correo) {
    return { ok: false, message: "Correo vacío." };
  }

  if (sheet.getLastRow() <= 1) {
    return { ok: false, message: "No hay usuarios registrados." };
  }

  var headers = CFG_getHeaders_(sheet);
  var idxCorreo = CFG_idx_(headers, "CORREO");
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();

  for (var i = 0; i < data.length; i++) {
    if (CFG_normalizarCorreo_(data[i][idxCorreo]) === correo) {
      return CFG_rowToUsuario_(data[i], headers, i + 2);
    }
  }

  return { ok: false, message: "Usuario no encontrado: " + correo };
}

function CFG_getUsuarioPorToken_(token) {
  var sheet = CFG_ensureUsuariosKanban_();
  token = String(token || "").trim();

  if (!token) {
    return { ok: false, message: "Token vacío." };
  }

  if (sheet.getLastRow() <= 1) {
    return { ok: false, message: "No hay usuarios registrados." };
  }

  var headers = CFG_getHeaders_(sheet);
  var idxToken = CFG_idx_(headers, "TOKEN_CONFIGURACION");
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();

  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idxToken] || "").trim() === token) {
      return CFG_rowToUsuario_(data[i], headers, i + 2);
    }
  }

  return { ok: false, message: "Token inválido o no encontrado." };
}

function CFG_tokenVigente_(usuario) {
  if (!usuario || !usuario.tokenExpira) return false;

  try {
    var expira = usuario.tokenExpira instanceof Date ? usuario.tokenExpira : new Date(usuario.tokenExpira);
    return !isNaN(expira.getTime()) && expira.getTime() >= new Date().getTime();
  } catch (e) {
    return false;
  }
}

function CFG_registrarBitacora_(accion, detalle, referencia) {
  try {
    if (typeof SEG_bitacoraSeguimiento_ === "function") {
      SEG_bitacoraSeguimiento_(accion, detalle, referencia || "");
      return;
    }
  } catch (e) {}

  try {
    var ss = SpreadsheetApp.openById(CFG_getSpreadsheetId_());
    var sheet = ss.getSheetByName("Bitacora_Seguimiento_Votacion");
    if (!sheet) {
      sheet = ss.insertSheet("Bitacora_Seguimiento_Votacion");
      sheet.appendRow(["Timestamp", "Usuario", "Accion", "Detalle", "Referencia"]);
    }
    sheet.appendRow([new Date(), "sistema", accion, detalle, referencia || ""]);
  } catch (err) {}
}

function SEG_sembrarUsuariosKanbanIniciales() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { success: false, message: "Sistema ocupado. Intente nuevamente." };
  }

  try {
    var sheet = CFG_ensureUsuariosKanban_();
    var headers = CFG_getHeaders_(sheet);
    var idxCorreo = CFG_idx_(headers, "CORREO");
    var existentes = {};

    if (sheet.getLastRow() > 1) {
      var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
      for (var i = 0; i < data.length; i++) {
        var correoExistente = CFG_normalizarCorreo_(data[i][idxCorreo]);
        if (correoExistente) existentes[correoExistente] = i + 2;
      }
    }

    var usuarios = CFG_directorioUsuariosKanban_();
    var creados = 0;
    var actualizados = 0;
    var ahora = new Date();

    usuarios.forEach(function(u) {
      var correo = CFG_normalizarCorreo_(u.correo);
      if (!correo) return;

      if (existentes[correo]) {
        var rowNumber = existentes[correo];
        sheet.getRange(rowNumber, CFG_idx_(headers, "NOMBRE") + 1).setValue(u.nombre);
        sheet.getRange(rowNumber, CFG_idx_(headers, "ROL") + 1).setValue(u.rol);
        sheet.getRange(rowNumber, CFG_idx_(headers, "ACTIVO") + 1).setValue(true);
        sheet.getRange(rowNumber, CFG_idx_(headers, "ULTIMA_MODIFICACION") + 1).setValue(ahora);
        actualizados++;
      } else {
        var row = new Array(headers.length).fill("");
        CFG_setCell_(row, headers, "ID_USUARIO", "USR-" + Utilities.getUuid().slice(0, 8).toUpperCase());
        CFG_setCell_(row, headers, "NOMBRE", u.nombre);
        CFG_setCell_(row, headers, "CORREO", correo);
        CFG_setCell_(row, headers, "PASSWORD_HASH", "");
        CFG_setCell_(row, headers, "SALT", Utilities.getUuid());
        CFG_setCell_(row, headers, "ROL", u.rol);
        CFG_setCell_(row, headers, "ACTIVO", true);
        CFG_setCell_(row, headers, "PRIMER_ACCESO", true);
        CFG_setCell_(row, headers, "TOKEN_CONFIGURACION", CFG_generarToken_());
        CFG_setCell_(row, headers, "TOKEN_EXPIRA", CFG_fechaExpiracionToken_());
        CFG_setCell_(row, headers, "FECHA_CREACION", ahora);
        CFG_setCell_(row, headers, "ULTIMO_ACCESO", "");
        CFG_setCell_(row, headers, "ULTIMA_MODIFICACION", ahora);
        sheet.appendRow(row);
        creados++;
      }
    });

    SpreadsheetApp.flush();
    CFG_registrarBitacora_("USUARIOS_KANBAN_SEMBRADOS", "Creados: " + creados + " | Actualizados: " + actualizados, "Usuarios_Kanban");

    return {
      success: true,
      creados: creados,
      actualizados: actualizados,
      totalDirectorio: usuarios.length,
      message: "Usuarios_Kanban validada. Creados: " + creados + ", actualizados: " + actualizados + "."
    };
  } catch (err) {
    return { success: false, message: "Error sembrando usuarios: " + err.message };
  } finally {
    try { lock.releaseLock(); } catch(e) {}
  }
}

function SEG_previsualizarCorreosConfiguracionOficiales() {
  return SEG_enviarCorreosConfiguracionKanban_({ enviar: false, roles: ["OFICIAL"], reenviarConfigurados: false });
}

function SEG_enviarCorreosConfiguracionOficiales_PRODUCCION() {
  return SEG_enviarCorreosConfiguracionKanban_({ enviar: true, roles: ["OFICIAL"], reenviarConfigurados: false });
}

function SEG_enviarCorreosConfiguracionTodosKanban_PREVIEW() {
  return SEG_enviarCorreosConfiguracionKanban_({ enviar: false, roles: ["ADMINISTRADOR", "OFICIAL"], reenviarConfigurados: false });
}

function SEG_enviarCorreosConfiguracionTodosKanban_PRODUCCION() {
  return SEG_enviarCorreosConfiguracionKanban_({ enviar: true, roles: ["ADMINISTRADOR", "OFICIAL"], reenviarConfigurados: false });
}

function SEG_enviarCorreosConfiguracionKanban_(opciones) {
  opciones = opciones || {};
  var enviar = opciones.enviar === true;
  var roles = Array.isArray(opciones.roles) && opciones.roles.length ? opciones.roles : ["OFICIAL"];
  var reenviarConfigurados = opciones.reenviarConfigurados === true;

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { success: false, message: "Sistema ocupado. Intente nuevamente." };
  }

  try {
    SEG_sembrarUsuariosKanbanIniciales();

    var sheet = CFG_ensureUsuariosKanban_();
    var headers = CFG_getHeaders_(sheet);

    if (sheet.getLastRow() <= 1) {
      return { success: false, message: "No hay usuarios registrados en Usuarios_Kanban." };
    }

    var idxRol = CFG_idx_(headers, "ROL");
    var idxActivo = CFG_idx_(headers, "ACTIVO");
    var idxPass = CFG_idx_(headers, "PASSWORD_HASH");
    var idxToken = CFG_idx_(headers, "TOKEN_CONFIGURACION");
    var idxTokenExpira = CFG_idx_(headers, "TOKEN_EXPIRA");
    var idxMod = CFG_idx_(headers, "ULTIMA_MODIFICACION");

    var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    var enviados = 0;
    var omitidos = 0;
    var errores = 0;
    var detalle = [];
    var ahora = new Date();

    for (var i = 0; i < data.length; i++) {
      var rowNumber = i + 2;
      var usuario = CFG_rowToUsuario_(data[i], headers, rowNumber);
      var rol = String(usuario.rol || "").toUpperCase();

      if (roles.indexOf(rol) === -1) {
        omitidos++;
        continue;
      }

      if (!usuario.activo) {
        detalle.push({ correo: usuario.correo, nombre: usuario.nombre, rol: rol, estado: "OMITIDO_INACTIVO" });
        omitidos++;
        continue;
      }

      if (usuario.passwordHash && !reenviarConfigurados) {
        detalle.push({ correo: usuario.correo, nombre: usuario.nombre, rol: rol, estado: "OMITIDO_YA_CONFIGURADO" });
        omitidos++;
        continue;
      }

      var token = usuario.tokenConfiguracion;
      if (!token || !CFG_tokenVigente_(usuario)) {
        token = CFG_generarToken_();
        sheet.getRange(rowNumber, idxToken + 1).setValue(token);
        sheet.getRange(rowNumber, idxTokenExpira + 1).setValue(CFG_fechaExpiracionToken_());
        sheet.getRange(rowNumber, idxMod + 1).setValue(ahora);
      }

      var url = CFG_urlConfiguracionUsuario_(token);

      if (!enviar) {
        detalle.push({
          correo: usuario.correo,
          nombre: usuario.nombre,
          rol: rol,
          estado: "PREVIEW",
          urlConfiguracion: url
        });
        continue;
      }

      try {
        CFG_enviarCorreoConfiguracionUsuario_(usuario, url);
        enviados++;
        detalle.push({ correo: usuario.correo, nombre: usuario.nombre, rol: rol, estado: "ENVIADO" });
        CFG_registrarBitacora_("EMAIL_CONFIG_USUARIO_ENVIADO", "Correo de configuración enviado a " + usuario.correo + " | Rol: " + rol, usuario.idUsuario);
      } catch (mailErr) {
        errores++;
        detalle.push({ correo: usuario.correo, nombre: usuario.nombre, rol: rol, estado: "ERROR", error: mailErr.message });
        CFG_registrarBitacora_("EMAIL_CONFIG_USUARIO_ERROR", "No se pudo enviar a " + usuario.correo + ": " + mailErr.message, usuario.idUsuario);
      }
    }

    SpreadsheetApp.flush();

    return {
      success: errores === 0,
      modo: enviar ? "ENVIO_REAL" : "PREVIEW_SIN_ENVIO",
      enviados: enviados,
      omitidos: omitidos,
      errores: errores,
      totalDetalle: detalle.length,
      data: detalle,
      message: enviar
        ? "Proceso finalizado. Enviados: " + enviados + ", omitidos: " + omitidos + ", errores: " + errores + "."
        : "Vista previa generada. No se envió ningún correo. Usuarios listados: " + detalle.length + "."
    };
  } catch (err) {
    return { success: false, message: "Error preparando correos de configuración: " + err.message };
  } finally {
    try { lock.releaseLock(); } catch(e) {}
  }
}

function CFG_enviarCorreoConfiguracionUsuario_(usuario, url) {
  var asunto = "[Consejo OGA] Configuración de acceso al Kanban";

  var cuerpo =
    "<div style='font-family:Arial,sans-serif;max-width:680px;margin:0 auto'>" +
      "<div style='background:linear-gradient(135deg,#1E3A8A,#2563EB);padding:24px;border-radius:10px 10px 0 0;color:white'>" +
        "<h2 style='margin:0'>Oficina Guatemalteca de Acreditación</h2>" +
        "<p style='margin:6px 0 0 0;opacity:.9'>Configuración de acceso al Kanban de consultas</p>" +
      "</div>" +
      "<div style='background:#f8fafc;padding:24px;border:1px solid #e2e8f0'>" +
        "<p>Estimado/a <strong>" + safeEscape_(usuario.nombre) + "</strong>,</p>" +
        "<p>Se ha habilitado su usuario para ingresar al panel de seguimiento de consultas del sistema de Votaciones OGA.</p>" +
        "<table style='width:100%;border-collapse:collapse;margin:18px 0;background:white;border:1px solid #e5e7eb'>" +
          "<tr><td style='padding:10px;font-weight:bold;color:#475569;width:180px;border-bottom:1px solid #e5e7eb'>Usuario:</td><td style='padding:10px;border-bottom:1px solid #e5e7eb'>" + safeEscape_(usuario.correo) + "</td></tr>" +
          "<tr><td style='padding:10px;font-weight:bold;color:#475569'>Rol:</td><td style='padding:10px'>" + safeEscape_(usuario.rol) + "</td></tr>" +
        "</table>" +
        "<div style='margin:20px 0;text-align:center'>" +
          "<a href='" + safeEscape_(url) + "' style='display:inline-block;background:#2563EB;color:white;text-decoration:none;padding:14px 22px;border-radius:8px;font-weight:bold'>Configurar contraseña</a>" +
        "</div>" +
        "<div style='margin-top:18px;padding:14px;background:#eff6ff;border-left:4px solid #2563EB;border-radius:6px;color:#1e3a8a'>" +
          "<p style='margin:0'><strong>Importante:</strong> este enlace es personal y temporal. No debe ser compartido.</p>" +
        "</div>" +
        "<p style='font-size:13px;color:#64748b;margin-top:18px'>Si el botón no abre correctamente, solicite apoyo al administrador del sistema.</p>" +
      "</div>" +
      "<div style='background:#e2e8f0;padding:14px;text-align:center;font-size:12px;color:#64748b;border-radius:0 0 10px 10px'>" +
        "<p style='margin:0'>Mensaje automático - Sistema de Votaciones OGA</p>" +
      "</div>" +
    "</div>";

  MailApp.sendEmail({
    to: usuario.correo,
    subject: asunto,
    htmlBody: cuerpo,
    name: (typeof CONFIG !== "undefined" && CONFIG.EMAIL_FROM_NAME) ? CONFIG.EMAIL_FROM_NAME : "Sistema de Votaciones OGA"
  });
}

function SEG_validarTokenConfiguracionUsuarioKanban(token) {
  try {
    var usuario = CFG_getUsuarioPorToken_(token);

    if (!usuario.ok) {
      return { success: false, message: usuario.message };
    }

    if (!usuario.activo) {
      return { success: false, message: "El usuario está inactivo. Contacte al administrador." };
    }

    if (!CFG_tokenVigente_(usuario)) {
      return { success: false, message: "El enlace de configuración venció. Solicite un nuevo enlace." };
    }

    return {
      success: true,
      usuario: {
        idUsuario: usuario.idUsuario,
        nombre: usuario.nombre,
        correo: usuario.correo,
        rol: usuario.rol,
        primerAcceso: usuario.primerAcceso
      },
      message: "Token válido. Puede configurar su contraseña."
    };
  } catch (err) {
    return { success: false, message: "Error validando token: " + err.message };
  }
}

function SEG_guardarPasswordConfiguracionUsuarioKanban(payload) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { success: false, message: "Sistema ocupado. Intente nuevamente." };
  }

  try {
    payload = payload || {};
    var token = String(payload.token || "").trim();
    var password = String(payload.password || "");
    var confirmacion = String(payload.confirmacion || "");

    if (!token) {
      return { success: false, message: "Token requerido." };
    }

    if (password !== confirmacion) {
      return { success: false, message: "Las contraseñas no coinciden." };
    }

    var validPass = CFG_validarPassword_(password);
    if (!validPass.ok) {
      return { success: false, message: validPass.message };
    }

    var usuario = CFG_getUsuarioPorToken_(token);
    if (!usuario.ok) {
      return { success: false, message: usuario.message };
    }

    if (!usuario.activo) {
      return { success: false, message: "El usuario está inactivo." };
    }

    if (!CFG_tokenVigente_(usuario)) {
      return { success: false, message: "El enlace de configuración venció. Solicite uno nuevo." };
    }

    var sheet = CFG_ensureUsuariosKanban_();
    var headers = CFG_getHeaders_(sheet);
    var salt = Utilities.getUuid();
    var hash = CFG_hashPassword_(password, salt);
    var ahora = new Date();

    sheet.getRange(usuario.rowNumber, CFG_idx_(headers, "PASSWORD_HASH") + 1).setValue(hash);
    sheet.getRange(usuario.rowNumber, CFG_idx_(headers, "SALT") + 1).setValue(salt);
    sheet.getRange(usuario.rowNumber, CFG_idx_(headers, "PRIMER_ACCESO") + 1).setValue(false);
    sheet.getRange(usuario.rowNumber, CFG_idx_(headers, "TOKEN_CONFIGURACION") + 1).setValue("");
    sheet.getRange(usuario.rowNumber, CFG_idx_(headers, "TOKEN_EXPIRA") + 1).setValue("");
    sheet.getRange(usuario.rowNumber, CFG_idx_(headers, "ULTIMA_MODIFICACION") + 1).setValue(ahora);

    SpreadsheetApp.flush();

    CFG_registrarBitacora_("USUARIO_KANBAN_PASSWORD_CONFIGURADO", "Usuario configuró contraseña: " + usuario.correo + " | Rol: " + usuario.rol, usuario.idUsuario);

    try {
      CFG_enviarCorreoConfirmacionPassword_(usuario);
    } catch (mailErr) {
      CFG_registrarBitacora_("EMAIL_CONFIRMACION_PASSWORD_ERROR", mailErr.message, usuario.idUsuario);
    }

    return {
      success: true,
      redirectUrl: CFG_urlKanbanLogin_(),
      message: "Contraseña configurada correctamente. Ya puede ingresar al panel Kanban."
    };
  } catch (err) {
    return { success: false, message: "Error guardando contraseña: " + err.message };
  } finally {
    try { lock.releaseLock(); } catch(e) {}
  }
}

function CFG_enviarCorreoConfirmacionPassword_(usuario) {
  var asunto = "[Consejo OGA] Contraseña configurada correctamente";
  var cuerpo =
    "<div style='font-family:Arial,sans-serif;max-width:620px;margin:0 auto'>" +
      "<div style='background:#1E3A8A;color:white;padding:20px;border-radius:10px 10px 0 0'>" +
        "<h2 style='margin:0'>Acceso Kanban configurado</h2>" +
      "</div>" +
      "<div style='background:#f8fafc;padding:22px;border:1px solid #e2e8f0'>" +
        "<p>Estimado/a <strong>" + safeEscape_(usuario.nombre) + "</strong>,</p>" +
        "<p>Su contraseña para el panel Kanban de consultas fue configurada correctamente.</p>" +
        "<p>Si usted no realizó esta acción, informe inmediatamente al administrador del sistema.</p>" +
      "</div>" +
    "</div>";

  MailApp.sendEmail({
    to: usuario.correo,
    subject: asunto,
    htmlBody: cuerpo,
    name: (typeof CONFIG !== "undefined" && CONFIG.EMAIL_FROM_NAME) ? CONFIG.EMAIL_FROM_NAME : "Sistema de Votaciones OGA"
  });
}

function SEG_regenerarTokenConfiguracionKanban(correo) {
  try {
    correo = CFG_normalizarCorreo_(correo);
    var usuario = CFG_getUsuarioPorCorreo_(correo);

    if (!usuario.ok) {
      return { success: false, message: usuario.message };
    }

    var sheet = CFG_ensureUsuariosKanban_();
    var headers = CFG_getHeaders_(sheet);
    var token = CFG_generarToken_();

    sheet.getRange(usuario.rowNumber, CFG_idx_(headers, "TOKEN_CONFIGURACION") + 1).setValue(token);
    sheet.getRange(usuario.rowNumber, CFG_idx_(headers, "TOKEN_EXPIRA") + 1).setValue(CFG_fechaExpiracionToken_());
    sheet.getRange(usuario.rowNumber, CFG_idx_(headers, "ULTIMA_MODIFICACION") + 1).setValue(new Date());

    SpreadsheetApp.flush();

    return {
      success: true,
      correo: usuario.correo,
      nombre: usuario.nombre,
      rol: usuario.rol,
      urlConfiguracion: CFG_urlConfiguracionUsuario_(token),
      message: "Token regenerado correctamente."
    };
  } catch (err) {
    return { success: false, message: "Error regenerando token: " + err.message };
  }
}

function SEG_enviarCorreoConfiguracionUsuarioIndividual(correo) {
  try {
    var regenerado = SEG_regenerarTokenConfiguracionKanban(correo);
    if (!regenerado.success) return regenerado;

    var usuario = CFG_getUsuarioPorCorreo_(correo);
    if (!usuario.ok) return { success: false, message: usuario.message };

    CFG_enviarCorreoConfiguracionUsuario_(usuario, regenerado.urlConfiguracion);
    CFG_registrarBitacora_("EMAIL_CONFIG_USUARIO_ENVIADO", "Correo individual enviado a " + usuario.correo, usuario.idUsuario);

    return {
      success: true,
      correo: usuario.correo,
      message: "Correo de configuración enviado correctamente a " + usuario.correo + "."
    };
  } catch (err) {
    return { success: false, message: "Error enviando correo individual: " + err.message };
  }
}

function QA_40_validarUsuariosKanbanProduccion_() {
  var sembrado = SEG_sembrarUsuariosKanbanIniciales();
  var preview = SEG_previsualizarCorreosConfiguracionOficiales();

  return {
    success: sembrado.success === true && preview.success === true,
    sembrado: sembrado,
    preview: preview,
    message: "QA usuarios Kanban ejecutado. Revise preview antes de enviar correos reales."
  };
}

function QA_41_validarTokenConfiguracionJonatan_() {
  var regen = SEG_regenerarTokenConfiguracionKanban("jalvarado@oga.org.gt");
  if (!regen.success) return regen;
  return SEG_validarTokenConfiguracionUsuarioKanban(regen.urlConfiguracion.split("token=")[1]);
}

function QA_42_previewCorreoConfiguracionOficiales_() {
  return SEG_previsualizarCorreosConfiguracionOficiales();
}

// =====================================================================================
// ENVÍO ÚNICO - CONFIGURACIÓN DE CONTRASEÑA KANBAN
// Usuario: Carlos Archila
// Correo: carchila@oga.org.gt
// =====================================================================================

function ENVIAR_CONFIG_KANBAN_CARLOS_ARCHILA() {
  try {
    var correo = "carchila@oga.org.gt";

    // Valida/crea usuarios base si hace falta.
    if (typeof SEG_sembrarUsuariosKanbanIniciales === "function") {
      SEG_sembrarUsuariosKanbanIniciales();
    }

    // Regenera token nuevo y construye URL de configuración.
    var regenerado = SEG_regenerarTokenConfiguracionKanban(correo);

    if (!regenerado || regenerado.success !== true) {
      return {
        success: false,
        message: regenerado && regenerado.message
          ? regenerado.message
          : "No se pudo regenerar el token de configuración para Carlos Archila."
      };
    }

    // Obtiene datos del usuario.
    var usuario = CFG_getUsuarioPorCorreo_(correo);

    if (!usuario || usuario.ok !== true) {
      return {
        success: false,
        message: usuario && usuario.message
          ? usuario.message
          : "No se encontró el usuario Carlos Archila en Usuarios_Kanban."
      };
    }

    // Envía correo usando el mismo motor institucional del módulo.
    CFG_enviarCorreoConfiguracionUsuario_(usuario, regenerado.urlConfiguracion);

    // Bitácora.
    if (typeof CFG_registrarBitacora_ === "function") {
      CFG_registrarBitacora_(
        "EMAIL_CONFIG_CARLOS_ARCHILA_ENVIADO",
        "Correo de configuración reenviado manualmente a " + correo,
        usuario.idUsuario || correo
      );
    }

    return {
      success: true,
      correo: correo,
      nombre: usuario.nombre,
      rol: usuario.rol,
      urlConfiguracion: regenerado.urlConfiguracion,
      message: "Correo de configuración enviado correctamente a Carlos Archila."
    };

  } catch (error) {
    return {
      success: false,
      message: "Error enviando correo a Carlos Archila: " + error.message
    };
  }
}