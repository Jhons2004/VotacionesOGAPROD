/** V8.7 — continuidad exclusiva de cierre anual, no por similitud del expediente.
 * Los votos previos son exclusivamente históricos. Las políticas antiguas de
 * acumulación se rechazan para revisión antes de publicar.
 */
function OGA86_txt_(v){return String(v==null?'':v).trim();}
function OGA86_reu_(v){var m=OGA86_txt_(v).replace(/^'/,'').match(/^(?:REU-|Reuni[oó]n\s+)?(\d{1,3})-(\d{4})$/i);return m&&Number(m[1])>0&&Number(m[1])<=24?Number(m[1])+'-'+m[2]:'';}
function OGA87_anual_(a,b){a=OGA86_reu_(a);b=OGA86_reu_(b);return !!a&&!!b&&parseInt(b,10)===1&&Number(b.split('-')[1])===Number(a.split('-')[1])+1;}
function OGA86_key_(reg,tipo){return OGA86_txt_(reg)+'::'+OGA86_txt_(tipo);}
function OGA86_node_(r,k){return JSON.stringify([OGA86_reu_(r),k]);}
// Los números de reunión son identificadores, no fechas. Sheets puede guardar
// 1-2027 como fecha (m-yyyy); leer su representación visible evita perder el ID.
function OGA86_rows_(ss,name,required,display){var sh=ss.getSheetByName(name);if(!sh){if(required)throw Error('No existe '+name);return [];}if(!sh.getLastRow())return [];var range=sh.getDataRange();return display?range.getDisplayValues():range.getValues();}
function OGA86_graph_(){
  var ss=SpreadsheetApp.openById(CONFIG.AGENDA), raw=OGA86_rows_(ss,'ACV1_Continuidad_Reuniones',true,true), incoming=Object.create(null),outgoing=Object.create(null), ids=Object.create(null);
  if(!raw.length)throw Error('Continuidad: hoja sin encabezados.');
  var h=raw.shift().map(OGA86_txt_), cols=['ID_Traslado','Reunion_Origen','Reunion_Destino','Estado','Snapshot_JSON','Referencia_Autorizacion'];
  cols.forEach(function(c){if(h.indexOf(c)<0)throw Error('Continuidad: falta columna '+c);});
  var issues=[];
  raw.forEach(function(row){var g=function(c){return OGA86_txt_(row[h.indexOf(c)]);};var estado=g('Estado').toUpperCase();if(!estado||['CANCELADO','ANULADO'].indexOf(estado)>=0)return;
    var from=OGA86_reu_(g('Reunion_Origen')),to=OGA86_reu_(g('Reunion_Destino')),id=g('ID_Traslado'),snap;
    function bad(m){issues.push({from:from,to:to,id:id,message:m});}
    if(estado!=='TRASLADADO'){bad('Traslado no completado');return;}
    try{snap=JSON.parse(g('Snapshot_JSON'));}catch(e){bad('Snapshot inválido');return;}
    if(!Array.isArray(snap)||snap.length<15||!id||!g('Referencia_Autorizacion')||!OGA87_anual_(from,to)||!OGA_actaCoincideV82_(snap[10],from)){bad('Traslado incompleto o no anual');return;}
    var solicitud=OGA_normalizar_(snap[3]);if(solicitud==='notificacion'||solicitud==='varios')return;
    if(solicitud!=='decision'||!OGA86_txt_(snap[2])||!OGA86_txt_(snap[5])){bad('Identidad de decisión incompleta');return;}
    var k=OGA86_key_(snap[2],snap[5]), edge={id:id,from:from,to:to,key:k,reg:OGA86_txt_(snap[2]),tipo:OGA86_txt_(snap[5]),resol:OGA86_txt_(snap[11]),nombre:OGA86_txt_(snap[13]),esquema:OGA86_txt_(snap[12]),ref:g('Referencia_Autorizacion')};
    if(ids[id]){bad('ID de traslado duplicado');return;}ids[id]=edge;
    var a=OGA86_node_(from,k),b=OGA86_node_(to,k);(outgoing[a]||(outgoing[a]=[])).push(edge);(incoming[b]||(incoming[b]=[])).push(edge);
  });return {incoming:incoming,outgoing:outgoing,ids:ids,issues:issues};
}
function OGA87_checkGraph_(g,r){r=OGA86_reu_(r);var bad=g.issues.filter(function(x){return !x.from||!x.to||x.from===r||x.to===r;});if(bad.length)throw Error('Continuidad: '+bad[0].message+'; solicite revisión administrativa.');}
function OGA86_policy_(e,props){var raw=props.getProperty('OGA86_TRASLADO_'+e.id);if(raw){var p=JSON.parse(raw);if(p.modo!=='NUEVA_VOTACION'||p.id!==e.id||OGA86_reu_(p.from)!==e.from||OGA86_reu_(p.to)!==e.to||p.key!==e.key||!p.referencia)throw Error('Existe una política anterior incompatible. Revisión administrativa obligatoria.');}return {modo:'NUEVA_VOTACION'};}

function OGA86_context_(reunion,decisiones){
  var g=OGA86_graph_();OGA87_checkGraph_(g,reunion);var props=PropertiesService.getScriptProperties(), cases=Object.create(null),memo=Object.create(null);memo[OGA86_reu_(reunion)]=decisiones;
  function find(r,k){var n=OGA86_reu_(r);if(!memo[n])memo[n]=obtenerDecisiones_(r);return memo[n].filter(function(d){return OGA86_key_(d.registroAcreditacion,d.tipoDecision)===k;});}
  decisiones.forEach(function(d){var k=OGA86_key_(d.registroAcreditacion,d.tipoDecision);if(cases[k])throw Error('Decisión duplicada en Agenda: '+k);var c={key:k,actual:d,chain:[],outgoing:false};cases[k]=c;
    var r=OGA86_reu_(reunion),seen=Object.create(null),n=OGA86_node_(r,k),out=g.outgoing[n]||[];if(out.length>1)throw Error('Traslado de origen ambiguo: '+k);c.outgoing=out.length===1;
    while(true){OGA87_checkGraph_(g,r);n=OGA86_node_(r,k);if(seen[n])throw Error('Ciclo de traslados: '+k);seen[n]=true;var edges=g.incoming[n]||[];if(!edges.length)break;if(edges.length!==1||c.chain.length>=30)throw Error('Continuidad ambigua: '+k);
      var e=edges[0];if((g.outgoing[OGA86_node_(e.from,k)]||[]).length!==1)throw Error('Traslado bifurcado: '+k);
      var origin=find(e.from,k),dest=find(e.to,k);if(origin.length!==1||dest.length!==1)throw Error('Falta decisión única de origen/destino en Agenda: '+k);
      if(OGA86_txt_(origin[0].resolucion)!==e.resol||OGA86_txt_(origin[0].nombreEstablecimiento)!==e.nombre||OGA86_txt_(dest[0].nombreEstablecimiento)!==e.nombre||OGA86_txt_(origin[0].esquema)!==e.esquema||OGA86_txt_(dest[0].esquema)!==e.esquema)throw Error('El traslado no coincide con el expediente de Agenda: '+k);
      c.chain.push({edge:e,policy:OGA86_policy_(e,props)});r=e.from;
    }
  });return {cases:cases,graph:g};
}
function OGA86_voteRows_(){var book=SpreadsheetApp.openById(CONFIG.VOTACIONES),rows=OGA86_rows_(book,CONFIG.HOJA_VOTACIONES,true),display=OGA86_rows_(book,CONFIG.HOJA_VOTACIONES,true,true);rows.forEach(function(r,i){if(i&&display[i]){r[9]=display[i][9];r[10]=display[i][10];}});if(!rows.length)return [];var h=rows.shift().map(OGA86_txt_);CONFIG.HEADERS_VOTACIONES.forEach(function(c,i){if(h[i]!==c)throw Error('Estructura de Votaciones incompatible: '+c);});return rows;}
function OGA86_vote_(row){var v=OGA_normalizar_(row[5]);if(['a favor','en contra','abstencion'].indexOf(v)<0)throw Error('Modalidad de voto histórica no reconocida.');var email=OGA86_txt_(row[1]).toLowerCase();if(!email)throw Error('Voto sin correo. Requiere auditoría.');return {email:email,voto:v==='a favor'?'A favor':v==='en contra'?'En Contra':'Abstención',comentario:OGA86_txt_(row[6]),institucion:OGA86_txt_(row[2]),nombre:OGA86_txt_(row[7]),timestamp:SEG_safeDateIso_(row[0]),reunionOrigen:OGA86_reu_(row[9])};}
function OGA86_tally_(votes){var v={aFavor:0,enContra:0,abstencion:0},comments=[];votes.forEach(function(x){v[x.voto==='A favor'?'aFavor':x.voto==='En Contra'?'enContra':'abstencion']++;if(x.comentario)comments.push({comentario:x.comentario,institucion:x.institucion,nombre:x.nombre,voto:x.voto,reunionOrigen:x.reunionOrigen});});return {votos:v,totalVotos:votes.length,porcentajeAFavor:votes.length?Math.round(v.aFavor/votes.length*100):0,comentarios:comments};}
function OGA86_model_(reunion,email,withHistory){
  reunion=OGA86_reu_(reunion);var ds=obtenerDecisiones_(reunion);if(!ds.length)throw Error('No hay decisiones de la reunión o Agenda no está disponible.');
  var ctx=OGA86_context_(reunion,ds),rows=OGA86_voteRows_(),byNode=Object.create(null),prev=Object.create(null),byEmail=Object.create(null),history=Object.create(null),stats=[],memo=Object.create(null);email=OGA86_txt_(email).toLowerCase();
  rows.forEach(function(row){var r=OGA86_reu_(row[9]);if(!r)return;var k=OGA86_node_(r,OGA86_key_(row[3],row[4]));(byNode[k]||(byNode[k]=[])).push(row);});
  function votesAt(r,k,resol,check){var raw=byNode[OGA86_node_(r,k)]||[];var seen=Object.create(null);return raw.map(function(row){if(check&&OGA86_txt_(row[10])&&OGA86_txt_(row[10])!==resol)throw Error('Voto histórico con resolución distinta: '+k+' / '+r);var v=OGA86_vote_(row);if(seen[v.email])throw Error('Voto duplicado en '+r+' / '+k);seen[v.email]=true;return v;});}
  Object.keys(ctx.cases).forEach(function(k){var c=ctx.cases[k],effective=votesAt(reunion,k,'',false),seen=Object.create(null),rounds=[],carry=true;effective.forEach(function(v){seen[v.email]=true;});
    c.chain.forEach(function(step){var e=step.edge,p=step.policy,vs=votesAt(e.from,k,e.resol,true);carry=carry&&p.modo==='CONTINUIDAD';
      if(carry)vs.forEach(function(v){if(seen[v.email])throw Error('Voto repetido entre rondas autorizadas: '+k);seen[v.email]=true;v.recuperado=true;effective.push(v);});
      if(withHistory){if(!memo[e.from])memo[e.from]=obtenerDudasPublicasPorReunionRapida_(e.from);var hist=OGA86_tally_(vs);hist.reunion=e.from;hist.resolucion=e.resol;hist.incluido=carry;hist.consultas=memo[e.from][k]||[];var mine=vs.find(function(v){return v.email===email;});hist.miVoto=mine?{voto:mine.voto,comentario:mine.comentario,timestamp:mine.timestamp}:null;rounds.push(hist);}
    });
    if(c.chain.length||c.outgoing)history[k]={modo:c.chain.length?c.chain[0].policy.modo:'NUEVA_VOTACION',trasladado:c.outgoing,rondas:rounds,origen:c.chain.length?c.chain[0].edge.from:'',referencia:c.chain.length&&c.chain[0].policy.modo==='CONTINUIDAD'?c.chain[0].policy.referencia:''};
    effective.forEach(function(v){var value={voto:v.voto,comentario:v.comentario,timestamp:v.timestamp,reunionOrigen:v.reunionOrigen,recuperado:!!v.recuperado};(byEmail[v.email]||(byEmail[v.email]=Object.create(null)))[k]=value;if(v.email===email)prev[k]=value;});
    var st=OGA86_tally_(effective);st.clave=k;st.registro=c.actual.registroAcreditacion;st.tipoDecision=c.actual.tipoDecision;stats.push(st);
  });return {decisiones:ds,context:ctx,previos:prev,previosPorEmail:byEmail,stats:stats,history:history};
}
/** Auditoría de lectura desde el editor. Ajustar reunión si se requiere. */
function OGA_auditarContinuidadV86_(){var reunion='1-2027';var m=OGA86_model_(reunion,'',true),res=Object.keys(m.history).map(function(k){var h=m.history[k];return {expediente:k,modo:h.modo,trasladado:h.trasladado,traslados:m.context.cases[k].chain.map(function(x){return {id:x.edge.id,origen:x.edge.from,destino:x.edge.to};}),rondas:h.rondas.map(function(r){return {reunion:r.reunion,votos:r.totalVotos,comentarios:r.comentarios.length,consultas:new Set(r.consultas.map(function(q){return q.hiloId;})).size,incluidos:r.incluido};})};});Logger.log(JSON.stringify(res,null,2));return res;}
/** La política de Agenda 24.3 exige una nueva votación después del cierre anual. */
function OGA_configurarContinuidadV86_(){throw Error('La continuidad acumulativa está deshabilitada. Los votos de origen se conservan solo como antecedentes.');}
function OGA86_setPolicy_(){return OGA_configurarContinuidadV86_();}
function OGA_auditarContinuidadV87_(){return OGA_auditarContinuidadV86_();}

function OGA86_filtrarMapa_(map,keys){var out=Object.create(null);keys.forEach(function(k){if(Object.prototype.hasOwnProperty.call(map,k))out[k]=map[k];});return out;}
