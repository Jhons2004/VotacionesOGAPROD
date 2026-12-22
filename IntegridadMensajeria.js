/** V8.4 — integridad referencial. Funciones privadas: solo editor de Apps Script. */
function OGA_parV84_(id,hilo){
  id=String(id||'').trim();hilo=String(hilo||'').trim();return id&&hilo?JSON.stringify([id,hilo]):'';
}
function OGA_uuidV84_(prefix,used){
  for(var i=0;i<10;i++){var id=prefix+'-'+Utilities.getUuid().toUpperCase();if(!used[id]){used[id]=true;return id;}}
  throw Error('No fue posible generar un identificador único.');
}
function OGA_idUnicoV84_(prefix,hoja,columna){
  var sh=SpreadsheetApp.openById(CONFIG.VOTACIONES).getSheetByName(hoja),used=Object.create(null);
  if(!sh)throw Error('No existe '+hoja);
  var c=SEG_getHeaders_(sh).indexOf(columna)+1;if(!c)throw Error('Falta '+columna);
  if(sh.getLastRow()>1)sh.getRange(2,c,sh.getLastRow()-1,1).getValues().forEach(function(r){used[String(r[0]||'').trim()]=true;});
  return OGA_uuidV84_(prefix,used);
}
function OGA_planIntegridadV84_(d,m,q){
  var dh=d[0]||[],mh=m[0]||[],qh=q[0]||[],changes=[],problemas=[],avisos=[],mapa=[],ids=Object.create(null),pairs=Object.create(null),mids=Object.create(null),used=Object.create(null),usedM=Object.create(null);
  function val(row,h,k){return String(row[h.indexOf(k)]||'').trim();}
  function required(h,ks,name){ks.forEach(function(k){if(h.indexOf(k)<0)throw Error('Falta '+k+' en '+name);});}
  required(dh,['Consulta_ID','Hilo_ID','Reunion','Registro_Acreditacion','TipoDecision'],'Forum_Dudas');
  required(mh,['Consulta_ID','Hilo_ID','Mensaje_ID','Row_Consulta'],'Forum_Dudas_Mensajes');
  required(qh,['Estado','Referencia'],'Cola_Correos_Kanban');
  function change(tab,row,h,col,old,nuevo){if(old!==nuevo)changes.push({tab:tab,row:row,col:h.indexOf(col)+1,old:old,nuevo:nuevo});}
  d.slice(1).forEach(function(r,i){if(!r.some(function(x){return String(x||'').trim();}))return;
    var id=val(r,dh,'Consulta_ID'),hilo=val(r,dh,'Hilo_ID'),par=OGA_parV84_(id,hilo),n=i+2;
    if(!par){problemas.push('Consulta sin identidad completa: fila '+n);return;}
    if(!val(r,dh,'Reunion')||!val(r,dh,'Registro_Acreditacion')||!val(r,dh,'TipoDecision'))problemas.push('Expediente incompleto: fila '+n);
    var c={row:n,id:id,hilo:hilo,reunion:val(r,dh,'Reunion'),registro:val(r,dh,'Registro_Acreditacion'),decision:val(r,dh,'TipoDecision')};
    (ids[id]||(ids[id]=[])).push(c);(pairs[par]||(pairs[par]=[])).push(c);used[id]=true;
  });
  Object.keys(pairs).forEach(function(p){if(pairs[p].length!==1)problemas.push('Par Consulta_ID + Hilo_ID duplicado: filas '+pairs[p].map(function(c){return c.row;}).join(', '));});
  Object.keys(ids).forEach(function(id){if(ids[id].length>1)ids[id].forEach(function(c){c.nuevo=OGA_uuidV84_('CON',used);mapa.push({fila:c.row,anterior:id,nuevo:c.nuevo,hilo:c.hilo,reunion:c.reunion,registro:c.registro,decision:c.decision});change('d',c.row,dh,'Consulta_ID',id,c.nuevo);});});
  m.slice(1).forEach(function(r,i){if(!r.some(function(x){return String(x||'').trim();}))return;var id=val(r,mh,'Mensaje_ID');if(id){(mids[id]||(mids[id]=[])).push(i+2);usedM[id]=true;}});
  m.slice(1).forEach(function(r,i){if(!r.some(function(x){return String(x||'').trim();}))return;
    var id=val(r,mh,'Consulta_ID'),hilo=val(r,mh,'Hilo_ID'),mid=val(r,mh,'Mensaje_ID'),n=i+2,match=pairs[OGA_parV84_(id,hilo)]||[];
    if(match.length!==1){avisos.push('Mensaje sin padre inequívoco: fila '+n+' (no se reasigna)');return;}
    var c=match[0],ref=val(r,mh,'Row_Consulta');
    if(ref&&Number(ref)!==c.row){problemas.push('Referencia de fila contradictoria: mensaje '+n+', padre '+c.row);return;}
    if(c.nuevo)change('m',n,mh,'Consulta_ID',id,c.nuevo);
    if(!mid||mids[mid].length>1)change('m',n,mh,'Mensaje_ID',mid,OGA_uuidV84_('MSG',usedM));
  });
  q.slice(1).forEach(function(r,i){var estado=val(r,qh,'Estado').toUpperCase(),id=val(r,qh,'Referencia');if(['PENDIENTE','ERROR_REINTENTAR'].indexOf(estado)>=0&&ids[id]&&ids[id].length>1)problemas.push('Correo pendiente con referencia ambigua: fila '+(i+2));});
  return {problemas:problemas,avisos:avisos,mapa:mapa,cambios:changes,gruposConsultaDuplicados:Object.keys(ids).filter(function(k){return ids[k].length>1;}).length,gruposMensajeDuplicados:Object.keys(mids).filter(function(k){return mids[k].length>1;}).length};
}
function OGA_tablasIntegridadV84_(){
  var ss=SpreadsheetApp.openById(CONFIG.VOTACIONES),sh={d:ss.getSheetByName(CONFIG.HOJA_DUDAS),m:ss.getSheetByName(CONFIG.HOJA_DUDAS_MENSAJES),q:ss.getSheetByName(CONFIG.HOJA_COLA_CORREOS_KANBAN)};
  if(!sh.d||!sh.m||!sh.q)throw Error('Faltan hojas de mensajería o cola.');
  var p=OGA_planIntegridadV84_(sh.d.getDataRange().getValues(),sh.m.getDataRange().getValues(),sh.q.getDataRange().getValues());
  return {ss:ss,sh:sh,plan:p};
}
/** Solo lectura. Los UUID propuestos se recalculan al aplicar. */
function OGA_auditarIntegridadV84_(){var p=OGA_tablasIntegridadV84_().plan;Logger.log(JSON.stringify(p,null,2));return p;}
/** Ejecutar una vez en ventana de mantenimiento, DESPUÉS de publicar V8.4.
 * Respalda ambas hojas antes de cambiar identificadores. Nunca envía correos.
 * Si un par es ambiguo o una referencia de fila contradice el hilo, se detiene.
 */
function OGA_repararIntegridadV84_(){
  var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw Error('Sistema ocupado; no se realizaron cambios.');
  var applied=[],t,backups=[],log;
  try{
    t=OGA_tablasIntegridadV84_();var p=t.plan;
    if(p.problemas.length)throw Error('Reparación detenida: '+p.problemas.join(' | '));
    if(!p.cambios.length)return {ok:true,message:'No hay identificadores que reparar.',avisos:p.avisos};
    var stamp=Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyyMMdd_HHmmss')+'_'+Utilities.getUuid().slice(0,6);
    ['d','m'].forEach(function(k){var name='BK84_'+k+'_'+stamp;var b=t.sh[k].copyTo(t.ss).setName(name);backups.push(name);b.hideSheet();});
    log=t.ss.insertSheet('MAP84_'+stamp);log.appendRow(['Hoja','Fila','Columna','Valor anterior','Valor nuevo','Estado']);
    // Guardar el mapa completo antes de escribir. Conserva referencias de correos ya enviados y bitácora.
    log.getRange(2,1,p.cambios.length,6).setValues(p.cambios.map(function(c){return [t.sh[c.tab].getName(),c.row,c.col,c.old,c.nuevo,'PLANIFICADO'];}));
    SpreadsheetApp.flush();
    p.cambios.forEach(function(c){var cell=t.sh[c.tab].getRange(c.row,c.col);if(String(cell.getValue()||'').trim()!==c.old)throw Error('Datos cambiaron durante la reparación: '+c.tab+' fila '+c.row);applied.push(c);cell.setValue(c.nuevo);});
    SpreadsheetApp.flush();
    var check=OGA_tablasIntegridadV84_().plan;
    if(check.problemas.length||check.gruposConsultaDuplicados)throw Error('Verificación posterior no satisfactoria.');
    log.getRange(2,6,p.cambios.length,1).setValues(p.cambios.map(function(){return ['APLICADO'];}));
    Array.from(new Set(p.mapa.map(function(c){return c.reunion;}))).forEach(OGA_limpiarCacheRevisionRapida_);
    // También invalidar reuniones con duplicados solo en mensajes.
    var data=t.sh.d.getDataRange().getValues(),ix=data[0].indexOf('Reunion');Array.from(new Set(data.slice(1).map(function(r){return String(r[ix]||'').trim();}).filter(Boolean))).forEach(OGA_limpiarCacheRevisionRapida_);
    var out={ok:true,consultasReidentificadas:p.mapa.length,celdasActualizadas:p.cambios.length,respaldo:backups,mapa:log.getName(),avisos:check.avisos};Logger.log(JSON.stringify(out,null,2));return out;
  }catch(e){
    var failed=[];if(t)applied.reverse().forEach(function(c){try{t.sh[c.tab].getRange(c.row,c.col).setValue(c.old);}catch(err){failed.push(c.tab+':'+c.row+':'+c.col);}});
    try{SpreadsheetApp.flush();if(log)log.getRange(2,6,log.getLastRow()-1,1).setValue(failed.length?'REVISAR_RESPALDO':'REVERTIDO');}catch(err){}
    throw Error(e.message+' | Respaldo: '+backups.join(', ')+' | Reversión fallida: '+failed.join(', '));
  }finally{lock.releaseLock();}
}
