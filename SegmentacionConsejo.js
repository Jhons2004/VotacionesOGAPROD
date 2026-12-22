/** V8.2. Identidad exacta del expediente y acceso a consultas basado en sesión.
 * Si los encabezados institucionales difieren, configurar SOLO el campo que
 * identifica al oficial responsable (no el correo de quien envió el formulario).
 */
var OGA_COLUMNAS_OFICIAL_V82_ = [
  'Oficial responsable','Oficial de acreditación','Oficial de acreditación responsable',
  'Nombre del oficial','Nombre del oficial de acreditación','Nombre del oficial responsable',
  'Correo del oficial','Correo electrónico del oficial','Correo del oficial responsable',
  'Correo electrónico del oficial responsable','Correo del oficial de acreditación',
  'Correo electrónico del oficial de acreditación','Responsable_Email','Oficial_Email',
  'Email del oficial','Responsable del expediente','Oficial asignado','Correo oficial asignado'
];
function OGA_textoV82_(x){return String(x==null?'':x).trim();}
function OGA_correoV82_(x){return OGA_textoV82_(x).toLowerCase();}
function OGA_reunionesActaV82_(acta){
  var m=OGA_textoV82_(acta).match(/(?:^|[^0-9])\d{1,3}-\d{4}(?![0-9])/g)||[];
  return Array.from(new Set(m.map(function(x){return x.match(/\d{1,3}-\d{4}$/)[0];})));
}
function OGA_actaCoincideV82_(acta,reunion){
  var r=OGA_reunionesActaV82_(acta);return r.length===1&&!!OGA86_reu_(r[0])&&OGA86_reu_(r[0])===OGA86_reu_(reunion);
}
function OGA_claveExpedienteV82_(r,reg,tipo){return JSON.stringify([OGA86_reu_(r),OGA_textoV82_(reg),OGA_textoV82_(tipo)]);}
function OGA_usuariosV82_(){
  var sh=SpreadsheetApp.openById(CONFIG.VOTACIONES).getSheetByName(CONFIG.HOJA_USUARIOS_KANBAN);
  if(!sh||sh.getLastRow()<2)return [];
  var vals=sh.getDataRange().getValues(),h=vals.shift().map(function(x){return OGA_textoV82_(x).toUpperCase();});
  if(['CORREO','NOMBRE','ACTIVO','ROL'].some(function(x){return h.indexOf(x)<0;}))return [];
  return vals.map(function(r){return {correo:OGA_correoV82_(r[h.indexOf('CORREO')]),nombre:OGA_textoV82_(r[h.indexOf('NOMBRE')]),rol:OGA_textoV82_(r[h.indexOf('ROL')]).toUpperCase(),activo:/^(true|si|sí|1)$/i.test(OGA_textoV82_(r[h.indexOf('ACTIVO')]))};});
}
function OGA_usuarioExactoV82_(usuarios,valor){
  var q=OGA_textoV82_(valor);if(!q)return null;
  var found=usuarios.filter(function(u){return q.indexOf('@')>=0?u.correo===OGA_correoV82_(q):OGA_normalizar_(u.nombre)===OGA_normalizar_(q);});
  return found.length===1&&found[0].activo&&found[0].correo&&['OFICIAL','ADMINISTRADOR'].indexOf(found[0].rol)>=0?found[0]:null;
}
function OGA_indiceAgendaV82_(){
  var sh=SpreadsheetApp.openById(CONFIG.AGENDA).getSheetByName(CONFIG.HOJA_RESPUESTAS);
  if(!sh)throw new Error('Agenda Consejo no disponible.');
  var vals=sh.getDataRange().getDisplayValues(),h=vals.shift()||[], aliases=OGA_COLUMNAS_OFICIAL_V82_.map(OGA_normalizar_);
  var cols=[];h.forEach(function(x,i){if(aliases.indexOf(OGA_normalizar_(x))>=0)cols.push(i);});
  // Agenda 24.2/24.3 escribe el nombre de sesión verificado en B, pese al encabezado histórico. Solo usar esa columna si no existen campos explícitos.
  if(!cols.length&&OGA_normalizar_(h[1])==='direccion de correo electronico'&&OGA_normalizar_(h[2])==='registro de acreditacion'&&OGA_normalizar_(h[3])==='solicitud para consejo nacional de acreditacion')cols=[1];
  var idx=Object.create(null);
  vals.forEach(function(r){
    if(OGA_normalizar_(r[3])!=='decision')return;
    var reus=OGA_reunionesActaV82_(r[10]);if(reus.length!==1||!OGA_textoV82_(r[2])||!OGA_textoV82_(r[5]))return;
    var k=OGA_claveExpedienteV82_(reus[0],r[2],r[5]);(idx[k]||(idx[k]=[])).push(r);
  });
  return {filas:idx,cols:cols,usuarios:OGA_usuariosV82_(),encabezados:h};
}
function OGA_resolverAsignacionV82_(indice,r,reg,tipo){
  function no(m){return {ok:false,nombre:'',correo:'',rol:'',message:m};}
  if(!OGA_textoV82_(r)||!OGA_textoV82_(reg)||!OGA_textoV82_(tipo))return no('Expediente incompleto.');
  var filas=indice.filas[OGA_claveExpedienteV82_(r,reg,tipo)]||[];
  if(filas.length!==1)return no(filas.length?'Decisión duplicada en Agenda.':'Decisión no encontrada en Agenda.');
  if(!indice.cols.length)return no('No se identificó la columna explícita del oficial en Agenda.');
  var valores=indice.cols.map(function(i){return OGA_textoV82_(filas[0][i]);}).filter(Boolean);
  if(!valores.length)return no('Agenda no tiene oficial asignado.');
  var usuarios=valores.map(function(x){return OGA_usuarioExactoV82_(indice.usuarios,x);});
  if(usuarios.some(function(u){return !u;}))return no('Oficial no encontrado, ambiguo o inactivo en Usuarios_Kanban.');
  var u=usuarios[0];if(usuarios.some(function(x){return x.correo!==u.correo;}))return no('Campos de oficial contradictorios en Agenda.');
  return {ok:true,nombre:u.nombre,correo:u.correo,rol:u.rol};
}
function OGA_estadoAsignacionV82_(c,idx){
  var expected=OGA_resolverAsignacionV82_(idx,c.reunion,c.registro,c.tipoDecision);
  if(!expected.ok)return {estado:'REVISAR',motivo:expected.message,esperado:''};
  if(OGA_correoV82_(c.responsableEmail)!==expected.correo || OGA_normalizar_(c.responsable)!==OGA_normalizar_(expected.nombre))return {estado:'REVISAR',motivo:'El responsable guardado no coincide con Agenda.',esperado:expected.correo};
  return {estado:'VALIDA',motivo:'Asignación confirmada',esperado:expected.correo};
}
function OGA_sesionKanbanV82_(token){
  var ses=SEG_validarTokenPanelSeguimiento_(token);
  if(!ses.ok)throw Error('Sesión Kanban vencida o inválida. Inicie sesión nuevamente.');
  var u=OGA_usuarioExactoV82_(OGA_usuariosV82_(),ses.usuario.email);
  if(!u)throw Error('Usuario Kanban no autorizado o inactivo.');
  return {email:u.correo,nombre:u.nombre,rol:OGA_esAdministrador_(u.correo)?'ADMINISTRADOR':u.rol};
}
function OGA_puedeConsultaV82_(actor,c,idx){
  if(actor.rol==='ADMINISTRADOR')return true;
  var a=OGA_estadoAsignacionV82_(c,idx);
  return a.estado==='VALIDA'&&a.esperado===actor.email;
}
function SEG_listarConsultasKanbanSeguro(payload){
  payload=payload||{};return OGA_kanbanConsultaV82(payload.token,'SEG_listarConsultasKanbanSeguro',payload);
}
/** Único acceso público a operaciones de consultas del Kanban. */
function OGA_kanbanConsultaV82(token,operacion,payload){
  try{
    var actor=OGA_sesionKanbanV82_(token),p=payload||{},idx=OGA_indiceAgendaV82_(),admin=actor.rol==='ADMINISTRADOR';
    if(operacion==='SEG_listarConsultasKanbanSeguro'||operacion==='SEG_listarConsultasKanban'){
      var filtro=OGA_textoV82_(typeof p==='string'?p:p.reunion);
      var hist=Object.create(null);
      if(filtro){var ds=obtenerDecisiones_(filtro);if(ds.length){var context=OGA86_context_(filtro,ds);Object.keys(context.cases).forEach(function(k){var c=context.cases[k];c.chain.forEach(function(step){hist[OGA86_node_(step.edge.from,k)]=true;});});}}
      var result=SEG_listarConsultasKanban_(Object.keys(hist).length?'':filtro);if(!result.success)return result;
      var data=(result.data||[]).filter(function(c){var anterior=filtro&&OGA86_reu_(c.reunion)!==OGA86_reu_(filtro);if(anterior&&!hist[OGA86_node_(c.reunion,OGA86_key_(c.registro,c.tipoDecision))])return false;if(!OGA_puedeConsultaV82_(actor,c,idx))return false;if(anterior){if(!admin){var actual=OGA_resolverAsignacionV82_(idx,filtro,c.registro,c.tipoDecision);if(!actual.ok||actual.correo!==actor.email)return false;}c.continuidadDestino=filtro;}return true;});
      data.forEach(function(c){c.asignacionV82=OGA_estadoAsignacionV82_(c,idx);});
      return {success:true,data:data,usuario:actor,message:data.length+' consultas autorizadas.'};
    }
    if(operacion==='SEG_crearConsultaKanban'){
      var a=OGA_resolverAsignacionV82_(idx,p.reunion,p.registro,p.tipoDecision);
      var key=OGA_claveExpedienteV82_(p.reunion,p.registro,p.tipoDecision);
      if((idx.filas[key]||[]).length!==1)throw Error('Seleccione una decisión exacta y no duplicada de Agenda.');
      if(!admin&&(!a.ok||a.correo!==actor.email))throw Error('El expediente no está asignado a su usuario.');
      var mensaje=OGA_textoV82_(p.mensaje);if(!mensaje||mensaje.length>10000)throw Error('Escriba una consulta válida.');
      var autor=admin?OGA_textoV82_(p.usuario)||actor.nombre:actor.nombre;
      var email=admin?OGA_correoV82_(p.email)||actor.email:actor.email;
      return SEG_crearConsultaKanban_({reunion:OGA_textoV82_(p.reunion),registro:OGA_textoV82_(p.registro),tipoDecision:OGA_textoV82_(p.tipoDecision),usuario:autor,email:email,rol:'Seguimiento',mensaje:mensaje,tipo:'Pregunta',prioridad:p.prioridad});
    }
    if(!OGA_textoV82_(p.consultaId))throw Error('Seleccione una consulta con identificador válido.');
    var found=SEG_getConsultaByRowOrIdRapido_({consultaId:p.consultaId,rowNumber:p.rowNumber});
    if(!found.ok||!OGA_puedeConsultaV82_(actor,found.consulta,idx))throw Error('Consulta no autorizada, desplazada o inexistente. Actualice el Kanban.');
    var c=found.consulta,asig=OGA_estadoAsignacionV82_(c,idx),clean={consultaId:c.consultaId,rowNumber:found.rowNumber,autorNombre:actor.nombre,autorEmail:actor.email,autorRol:actor.rol,usuarioEmail:actor.email,actorV82:actor};
    if(operacion==='SEG_obtenerConsultaKanbanDetalle'){
      var detail=SEG_obtenerConsultaKanbanDetalle_(clean);if(detail.success&&detail.data)detail.data.asignacionV82=asig;return detail;
    }
    if(operacion==='OGA_reconciliarConsulta'){
      if(!admin)throw Error('Solo administración puede sincronizar asignaciones.');
      return OGA_reconciliarAsignacionV82_(actor,clean);
    }
    // Una consulta mal asignada no debe generar respuestas/sugerencias hasta ser revisada.
    if(asig.estado!=='VALIDA')throw Error('Revise y sincronice la asignación antes de continuar.');
    var res;
    switch(operacion){
      case 'SEG_actualizarEstadoConsulta':res=SEG_actualizarEstadoConsulta_(clean.rowNumber,p.estado,clean);break;
      case 'SEG_responderConsultaKanban':clean.respuesta=OGA_textoV82_(p.respuesta);clean.cerrar=p.cerrar===true;res=SEG_responderConsultaKanban_(clean);break;
      case 'SEG_agregarComentarioInternoKanban':clean.comentario=OGA_textoV82_(p.comentario);res=SEG_agregarComentarioInternoKanban_(clean);break;
      case 'SEG_sugerirRespuestaConsulta':if(!admin)throw Error('Solo administración puede sugerir respuestas.');clean.sugerencia=OGA_textoV82_(p.sugerencia);res=SEG_sugerirRespuestaConsulta_(clean);break;
      case 'SEG_registrarUsoSugerenciaBorrador':clean.mensajeId=OGA_textoV82_(p.mensajeId);res=SEG_registrarUsoSugerenciaBorrador_(clean);break;
      default:throw Error('Operación no permitida.');
    }
    if(res&&res.success)OGA_limpiarCacheRevisionRapida_(c.reunion);return res;
  }catch(e){return {success:false,data:[],message:e.message};}
}
function OGA_verificarCambioV82_(actor,c){
  var idx=OGA_indiceAgendaV82_(),a=OGA_estadoAsignacionV82_(c,idx);
  if(a.estado!=='VALIDA'||!OGA_puedeConsultaV82_(actor,c,idx))throw Error('La asignación cambió. Actualice el Kanban.');
}
function OGA_reconciliarAsignacionV82_(actor,p){
  var lock=LockService.getScriptLock();if(!lock.tryLock(8000))throw Error('Sistema ocupado.');
  try{
    var f=SEG_getConsultaByRowOrIdRapido_(p);if(!f.ok)throw Error(f.message);
    var c=f.consulta,a=OGA_resolverAsignacionV82_(OGA_indiceAgendaV82_(),c.reunion,c.registro,c.tipoDecision);if(!a.ok)throw Error(a.message);
    OGA_setCell_(f.sheet,f.rowNumber,f.headers,'Responsable',a.nombre);
    OGA_setCell_(f.sheet,f.rowNumber,f.headers,'Responsable_Email',a.correo);
    OGA_setCell_(f.sheet,f.rowNumber,f.headers,'Responsable_Rol',a.rol);
    OGA_setCell_(f.sheet,f.rowNumber,f.headers,'Ultima_Actualizacion',new Date());
    SEG_bitacoraSeguimiento_('REASIGNACION_V82','Por '+actor.email+' | '+c.responsableEmail+' → '+a.correo,c.consultaId);
    OGA_limpiarCacheRevisionRapida_(c.reunion);return {success:true,message:'Asignación sincronizada con Agenda. No se enviaron correos.'};
  }finally{lock.releaseLock();}
}
/** Ejecutar manualmente desde el editor: auditoría solo lectura. */
function OGA_auditarAsignacionesV82_(){
  var idx=OGA_indiceAgendaV82_(),sh=SpreadsheetApp.openById(CONFIG.VOTACIONES).getSheetByName(CONFIG.HOJA_DUDAS),data=[];
  if(sh&&sh.getLastRow()>1){var vals=sh.getDataRange().getValues(),headers=vals.shift().map(OGA_textoV82_);data=vals.map(function(row,i){var c=SEG_serializarConsultaResumenRapido_(row,headers,i+2);return {consultaId:c.consultaId,reunion:c.reunion,registro:c.registro,tipoDecision:c.tipoDecision,guardado:c.responsableEmail,validacion:OGA_estadoAsignacionV82_(c,idx)};});}
  var report={columnasOficial:idx.cols.map(function(i){return idx.encabezados[i];}),encabezadosAgenda:idx.encabezados,total:data.length,porRevisar:data.filter(function(c){return c.validacion.estado!=='VALIDA';})};
  Logger.log(JSON.stringify(report,null,2));return report;
}
