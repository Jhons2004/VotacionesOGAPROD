/** OGA V8: sesión del Consejo y visor documental. No altera asignaciones ni cola. */
var OGA_CONSEJO_TTL_ = 3600;
var OGA_DOC_MAX_ = 12 * 1024 * 1024;
function OGA_iniciarConsejo(dpi,email,reunion) {
  var v=validarDPI_(dpi,email);
  if(!v.ok)return v;
  var miembro=validarVotante_(email), r=validarReunionParaWebapp(reunion);
  if(!miembro.autorizado||!r.disponible)return {ok:false,message:r.mensaje||'Acceso no autorizado'};
  var token=Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');
  var ses={email:miembro.email,reunion:OGA86_reu_(reunion),nombre:miembro.nombre,rol:miembro.rol};
  var modelo86;try{modelo86=OGA86_model_(ses.reunion,ses.email,false);}catch(err){Logger.log('Continuidad V8.7: '+err.message);return {ok:false,message:'No se pudo validar la continuidad de la reunión. Contacte al administrador.'};}
  var activas=modelo86.decisiones.filter(function(d){return !modelo86.context.cases[OGA86_key_(d.registroAcreditacion,d.tipoDecision)].outgoing;});
  if(!activas.length)return {ok:false,message:"Los expedientes fueron trasladados. Ingrese a la reunión de destino."};
  ses.claves86=activas.map(function(d){return OGA86_key_(d.registroAcreditacion,d.tipoDecision);});
  CacheService.getScriptCache().put('oga8:s:'+token,JSON.stringify(ses),OGA_CONSEJO_TTL_);
  var decisiones=activas.map(function(d){
    return {id:d.id,registroAcreditacion:d.registroAcreditacion,tipoDecision:d.tipoDecision,nombreEstablecimiento:d.nombreEstablecimiento,nombreExperto:d.nombreExperto,esquema:d.esquema,resolucion:d.resolucion,tieneDocumentos:OGA_docRaices_(d.enlaceArchivos).length>0};
  });
  return {ok:true,token:token,nombre:v.nombre,rol:v.rol,institucion:v.institucion,origen:v.origen,decisiones:decisiones,votosPrevios:OGA86_filtrarMapa_(modelo86.previos,ses.claves86)};
}
function OGA_sesionConsejo_(token){
  if(!/^[a-f0-9]{64}$/i.test(String(token||'')))throw new Error('Sesión no válida. Recargue e ingrese su DPI.');
  var cache=CacheService.getScriptCache(), raw=cache.get('oga8:s:'+token);
  if(!raw)throw new Error('Sesión vencida. Recargue e ingrese su DPI.');
  var s=JSON.parse(raw), r=validarReunionParaWebapp(s.reunion);
  if(!r.disponible||!validarVotante_(s.email).autorizado)throw new Error('Acceso ya no autorizado.');
  return s;
}
function OGA_revisionConsejo(token,forzar){
  var s=OGA_sesionConsejo_(token),m=OGA86_model_(s.reunion,s.email,true);
  var keys=Object.keys(m.context.cases).filter(function(k){return !m.context.cases[k].outgoing;});
  if(JSON.stringify(keys.slice().sort())!==JSON.stringify((s.claves86||[]).slice().sort()))throw Error('La agenda cambió. Recargue e ingrese nuevamente.');
  return {success:true,stats:m.stats.filter(function(st){return keys.indexOf(st.clave)>=0;}),dudas:OGA86_filtrarMapa_(obtenerDudasPublicasPorReunionRapida_(s.reunion),keys),continuidad:OGA86_filtrarMapa_(m.history,keys),votosPrevios:OGA86_filtrarMapa_(m.previos,keys)};
}
function OGA_decisionConsejo_(ses,reg,tipo){
  var ds=obtenerDecisiones_(ses.reunion).filter(function(d){return String(d.registroAcreditacion).trim()===String(reg).trim()&&String(d.tipoDecision).trim()===String(tipo).trim();});
  if(ds.length!==1||!(ses.claves86||[]).includes(OGA86_key_(reg,tipo)))throw new Error('Decisión no autorizada o ambigua. Recargue e ingrese nuevamente.');
  if((OGA86_graph_().outgoing[OGA86_node_(ses.reunion,OGA86_key_(reg,tipo))]||[]).length)throw Error('El expediente fue trasladado. Ingrese a la reunión de destino.');
  return ds[0];
}
function OGA_consultaConsejo(token,payload){
  var s=OGA_sesionConsejo_(token), p=payload||{}, d=OGA_decisionConsejo_(s,p.registro,p.tipoDecision), m=String(p.mensaje||'').trim();
  if((OGA86_graph_().outgoing[OGA86_node_(s.reunion,OGA86_key_(d.registroAcreditacion,d.tipoDecision))]||[]).length)throw Error('El expediente fue trasladado. Envíe la consulta desde la reunión vigente.');
  if(!m||m.length>10000)return {success:false,message:'Escriba una consulta de hasta 10,000 caracteres.'};
  var r=registrarDuda_({reunion:s.reunion,registro:d.registroAcreditacion,tipoDecision:d.tipoDecision,usuario:s.nombre,rol:s.rol,email:s.email,mensaje:m,tipo:'Pregunta'});
  if(r.success)OGA_limpiarCacheRevisionRapida_(s.reunion);return r;
}
function OGA_votarConsejo(token,payload){
  var s=OGA_sesionConsejo_(token), votes=(payload||{}).votos;
  if(!Array.isArray(votes)||!votes.length)return {success:false,message:'Seleccione al menos un voto.'};
  var ds=obtenerDecisiones_(s.reunion), keys={}, seen={};
  ds.forEach(function(d){var k=String(d.registroAcreditacion).trim()+'::'+String(d.tipoDecision).trim();keys[k]=(keys[k]||0)+1;});
  var clean=votes.map(function(v){var reg=String(v.registroAcreditacion||'').trim(),tipo=String(v.tipoDecision||'').trim(),k=reg+'::'+tipo;
    if(keys[k]!==1||!(s.claves86||[]).includes(k)||seen[k]||['A favor','En Contra','Abstención'].indexOf(v.decision)<0)throw new Error('Voto inválido, repetido o decisión no autorizada.');seen[k]=true;
    return {registroAcreditacion:reg,tipoDecision:tipo,decision:v.decision,comentarios:String(v.comentarios||'').slice(0,10000)};
  });
  return procesarVotos_({votante:{email:s.email},reunion:s.reunion,linkVotacion:OGA_getVotingUrl_(s.email,s.reunion),votos:clean});
}
/** Solo enlaces Drive/Docs válidos de los campos existentes, nunca enlaces arbitrarios del cliente. */
function OGA_docRaices_(links){
  var out=[];String(links||'').split(/\s*\|\s*|\s*,\s*|\n/).forEach(function(u){
    var host=u.match(/^https:\/\/(drive|docs)\.google\.com\//i);if(!host)return;
    var m=u.match(/\/folders\/([\w-]{10,})/i), folder=!!m;
    if(!m)m=u.match(/\/d\/([\w-]{10,})/i)||u.match(/[?&]id=([\w-]{10,})/i);
    if(!m)return; if(!out.some(function(x){return x.id===m[1];}))out.push({id:m[1],folder:folder});
  });return out;
}
function OGA_docContexto_(s,contexto){
  if(contexto&&contexto.actas===true)return [{id:CONFIG.ACTAS_CONSEJO_FOLDER_ID,folder:true}];
  var d=OGA_decisionConsejo_(s,contexto&&contexto.registro,contexto&&contexto.tipoDecision);return OGA_docRaices_(d.enlaceArchivos);
}
function OGA_docHandle_(token,path){var h=Utilities.getUuid().replace(/-/g,'');CacheService.getScriptCache().put('oga8:d:'+token+':'+h,JSON.stringify(path),1800);return h;}
function OGA_docPath_(token,h){if(!/^[a-f0-9]{32}$/i.test(String(h||'')))throw new Error('Documento no autorizado.');var raw=CacheService.getScriptCache().get('oga8:d:'+token+':'+h);if(!raw)throw new Error('Actualice el explorador documental.');return JSON.parse(raw);}
function OGA_docObjeto_(id,folder){if(folder)return {obj:DriveApp.getFolderById(id),folder:true};try{return {obj:DriveApp.getFileById(id),folder:false};}catch(e){return {obj:DriveApp.getFolderById(id),folder:true};}}
function OGA_docResolver_(roots,path){
  if(!Array.isArray(path)||!path.length||path.length>30)throw new Error('Ruta inválida.');
  var root=roots.filter(function(r){return r.id===path[0].id;})[0];if(!root)throw new Error('Documento no autorizado.');
  var node=OGA_docObjeto_(root.id,root.folder);
  for(var i=1;i<path.length;i++){
    if(!node.folder)throw new Error('Ruta inválida.');var child=OGA_docObjeto_(path[i].id,path[i].folder), parents=child.obj.getParents(), ok=false;
    while(parents.hasNext()){if(parents.next().getId()===node.obj.getId()){ok=true;break;}}
    if(!ok)throw new Error('El documento ya no pertenece a esta carpeta.');node=child;
  }
  if(!node.folder&&node.obj.getMimeType()==='application/vnd.google-apps.shortcut')throw new Error('Los accesos directos no están permitidos.');return node;
}
function OGA_docItem_(token,node,path){return {handle:OGA_docHandle_(token,path),nombre:node.obj.getName(),carpeta:node.folder,mime:node.folder?'folder':node.obj.getMimeType()};}
function OGA_listarDocumentos(token,contexto,handle){
  var s=OGA_sesionConsejo_(token), roots=OGA_docContexto_(s,contexto), items=[], avisos=0, truncado=false, path=[], titulo='Documentación vinculada';
  if(!handle){roots.forEach(function(r){try{var n=OGA_docResolver_(roots,[r]);items.push(OGA_docItem_(token,n,[{id:r.id,folder:n.folder}]));}catch(e){avisos++;}});}
  else {path=OGA_docPath_(token,handle);var n=OGA_docResolver_(roots,path);if(!n.folder)throw new Error('No es una carpeta.');titulo=n.obj.getName();
    var its=[{it:n.obj.getFolders(),folder:true},{it:n.obj.getFiles(),folder:false}];
    its.forEach(function(group){while(group.it.hasNext()){if(items.length>=200){truncado=true;break;}var obj=group.it.next();if(!group.folder&&obj.getMimeType()==='application/vnd.google-apps.shortcut')continue;items.push(OGA_docItem_(token,{obj:obj,folder:group.folder},path.concat([{id:obj.getId(),folder:group.folder}])));}});
  }
  items.sort(function(a,b){return Number(b.carpeta)-Number(a.carpeta)||a.nombre.localeCompare(b.nombre,'es');});
  return {items:items,titulo:titulo,avisos:avisos,truncado:truncado};
}
/** V8.1: representación interna de Office, texto y multimedia.
 * La autorización de la V8 se mantiene antes de abrir cualquier contenido.
 */
function OGA_docFormato_(mime,nombre){
  var ext=String(nombre||'').toLowerCase().split('.').pop();
  var map={doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',docm:'application/vnd.ms-word.document.macroenabled.12',odt:'application/vnd.oasis.opendocument.text',rtf:'application/rtf',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xlsm:'application/vnd.ms-excel.sheet.macroenabled.12',ods:'application/vnd.oasis.opendocument.spreadsheet',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',pptm:'application/vnd.ms-powerpoint.presentation.macroenabled.12',odp:'application/vnd.oasis.opendocument.presentation',csv:'text/csv',tsv:'text/tab-separated-values',txt:'text/plain',log:'text/plain',md:'text/plain',json:'application/json',xml:'application/xml',html:'text/html',htm:'text/html',pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',bmp:'image/bmp',svg:'image/svg+xml',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',mp4:'video/mp4',webm:'video/webm'};
  mime=String(mime||'').toLowerCase();
  if(!mime||mime==='application/octet-stream'||mime==='application/zip'||((ext==='csv'||ext==='tsv')&&(mime==='text/plain'||mime==='application/vnd.ms-excel')))mime=map[ext]||mime;
  var target='';
  if(/^(application\/msword|application\/rtf|text\/rtf|application\/vnd\.(openxmlformats-officedocument\.wordprocessingml|ms-word\.document|oasis\.opendocument\.text))/.test(mime))target='application/vnd.google-apps.document';
  else if(/^(application\/vnd\.(ms-excel|openxmlformats-officedocument\.spreadsheetml|oasis\.opendocument\.spreadsheet)|text\/(csv|tab-separated-values))/.test(mime))target='application/vnd.google-apps.spreadsheet';
  else if(/^application\/vnd\.(ms-powerpoint|openxmlformats-officedocument\.presentationml|oasis\.opendocument\.presentation)/.test(mime))target='application/vnd.google-apps.presentation';
  return {mime:mime,target:target};
}
function OGA_docBinario_(nombre,mime,blob){
  var bytes=blob.getBytes();if(bytes.length>OGA_DOC_MAX_)throw new Error('La versión de lectura supera 12 MiB. Solicite una versión optimizada.');
  return {nombre:nombre,mime:mime,base64:Utilities.base64Encode(bytes)};
}
/** Vista de lectura de las hojas: valores mostrados, no fórmulas ni edición. */
function OGA_docHojas_(id,nombre){
  var sheets=SpreadsheetApp.openById(id).getSheets().filter(function(sh){return !sh.isSheetHidden();}), budget=30000, chars=0, out=[], truncated=false;
  sheets.forEach(function(sh,i){
    if(i>=12||budget<=0||chars>=750000){truncated=true;return;}
    var nr=sh.getLastRow(),nc=sh.getLastColumn(),cols=Math.min(nc,80),rows=cols?Math.min(nr,300,Math.floor(budget/cols)):0;
    var values=rows&&cols?sh.getRange(1,1,rows,cols).getDisplayValues():[];
    var cut=false;values=values.map(function(row){return row.map(function(v){v=String(v);if(v.length>600){v=v.slice(0,600)+'…';cut=true;}if(chars+v.length>750000){cut=true;return '…';}chars+=v.length;return v;});});
    budget-=rows*cols;var limited=rows<nr||cols<nc||cut;truncated=truncated||limited;
    out.push({nombre:sh.getName(),filas:nr,columnas:nc,datos:values,limitado:limited});
  });
  return {nombre:nombre,mime:'application/vnd.oga.sheet-preview+json',hojas:out,limitado:truncated,totalHojas:sheets.length};
}
/** Convierte solamente una copia temporal, en Mi unidad del ejecutor.
 * Requiere servicio avanzado Drive v3 y scope drive.file. El original es de solo lectura.
 */
function OGA_docPermisosV871_(){
  if(typeof Drive==='undefined'||!Drive.Files||typeof Drive.Files.create!=='function')throw new Error('OGA_VISOR_CONFIG');
  var auth=ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL,['https://www.googleapis.com/auth/drive.file','https://www.googleapis.com/auth/spreadsheets']);
  if(auth.getAuthorizationStatus()===ScriptApp.AuthorizationStatus.REQUIRED)throw new Error('OGA_VISOR_AUTH');
}
function OGA_docConvertirOffice_(f,format,impresion){
  OGA_docPermisosV871_();
  var tempId='';
  try{
    var blob=f.getBlob().setContentType(format.mime), extension=String(f.getName()).split('.').pop().replace(/[^a-zA-Z0-9]/g,'').slice(0,10);
    var created=Drive.Files.create({name:'OGA_PREVIEW_'+Utilities.getUuid()+'.'+extension,mimeType:format.target,appProperties:{ogaPreview:'1'}},blob,{fields:'id'});
    tempId=created&&created.id;if(!tempId)throw new Error('No se obtuvo la copia de lectura.');
    // No publicar, no compartir, no usar la carpeta del expediente.
    var permisos=Drive.Permissions.list(tempId,{fields:'nextPageToken,permissions(type,role)',pageSize:100});
    if(permisos.nextPageToken||(permisos.permissions||[]).some(function(p){return p.role!=='owner';}))throw new Error('La política de compartición no permite una copia temporal privada.');
    if(format.target==='application/vnd.google-apps.spreadsheet'&&!impresion){
      try{return OGA_docHojas_(tempId,f.getName());}catch(e){console.warn('Vista de celdas no disponible; usando PDF.');}
    }
    return OGA_docBinario_(f.getName(),'application/pdf',DriveApp.getFileById(tempId).getAs(MimeType.PDF));
  }finally{
    if(tempId){try{Drive.Files.remove(tempId);}catch(e){console.error('OGA: no se pudo eliminar copia temporal privada '+tempId+'; revisar en Drive.');}}
  }
}
function OGA_abrirDocumento(token,contexto,handle,modo){
  var s=OGA_sesionConsejo_(token), n=OGA_docResolver_(OGA_docContexto_(s,contexto),OGA_docPath_(token,handle));if(n.folder)throw new Error('Seleccione un archivo.');
  var f=n.obj,nombre=f.getName(),format=OGA_docFormato_(f.getMimeType(),nombre),mime=format.mime,impresion=modo==='impresion';
  if(f.getSize()>OGA_DOC_MAX_)throw new Error('El archivo supera el límite de 12 MiB del visor. Solicite una versión optimizada.');
  if(mime==='application/vnd.google-apps.spreadsheet'&&!impresion){try{return OGA_docHojas_(f.getId(),nombre);}catch(e){console.warn('Vista de celdas no disponible; usando PDF.');}}
  if(['application/vnd.google-apps.document','application/vnd.google-apps.spreadsheet','application/vnd.google-apps.presentation','application/vnd.google-apps.drawing'].indexOf(mime)>=0)return OGA_docBinario_(nombre,'application/pdf',f.getAs(MimeType.PDF));
  if(format.target){
    try{return OGA_docConvertirOffice_(f,format,impresion);}
    catch(e){
      var detail=String(e&&e.message||e), code=/OGA_VISOR_AUTH|drive\.file|insufficient authentication scopes|authorization|autorizaci[oó]n|permiso/i.test(detail)?'AUTORIZACION':/OGA_VISOR_CONFIG/.test(detail)?'CONFIGURACION':'CONVERSION';
      console.error('OGA VISOR '+code+': '+detail);
      return {nombre:nombre,mime:'application/vnd.oga.preview-error+json',codigo:code,mensaje:code==='AUTORIZACION'||code==='CONFIGURACION'?'El visor requiere una autorización administrativa.':'No se pudo preparar la vista de lectura.'};
    }
  }
  if(mime==='application/pdf'||['image/jpeg','image/png','image/gif','image/webp','image/bmp','image/svg+xml','audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4','video/mp4','video/webm','video/ogg'].indexOf(mime)>=0)return OGA_docBinario_(nombre,mime,f.getBlob());
  if(['text/plain','text/html','text/markdown','text/xml','application/xml','application/json'].indexOf(mime)>=0){
    var text=f.getBlob().getDataAsString('UTF-8');return {nombre:nombre,mime:'text/plain',texto:text.slice(0,350000),limitado:text.length>350000};
  }
  return {nombre:nombre,mime:'application/vnd.oga.unsupported',formato:mime||'desconocido',mensaje:'No hay un renderizador seguro para este formato. Solicite una versión compatible al oficial.'};
}
