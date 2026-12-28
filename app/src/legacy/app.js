// Telas do ERP migradas do protótipo (expedicao-app.html v11).
// As regras de negócio vivem em ../domain; este arquivo é a camada de telas, mantida na ordem
// original do protótipo (cada bloco "vN" ajusta o anterior). Será desmontado por área nas etapas 4–6.
import { linhasRM, obsRM } from '../domain/rmdoc.js';
import { st, fix as fixState, seedState, CO0, aplicarCache } from '../state.js';
import { CHAVES_LOCAIS } from '../store/chaves.js';
import { criarPresenca, cruzar, transporteLocal, transporteSupabase } from '../store/presenca.js';
import { esc, jsv, urlSegura, nz, fz, smart, subseq, buscar } from '../domain/text.js';
import { DAY, td, fd, hm, isoD, dias, addDays, d8, dmm, dAgo } from '../domain/dates.js';
import { eqf, ovl, isExt, rk, RESA, kitOf, isMode, units, findU, rawUnit, quar, quarAll, cancS, use, livreTrava, saemJunto, where, preInfo, exByKey, hojeLista, livreSufixo, livreLinha } from '../domain/stock.js';
import { late, pendRM, rmStatEx, rmStat, sem, busy } from '../domain/status.js';
import { acessorios, TIPOS_AC } from '../domain/acessorios.js';
import { lerPeca, acharPecas, contaPeca, problemas, mudancas, copiaveis, fixaKits } from '../domain/kits.js';
import { sitBusca, emBusca, foraDoEstoque, contagem, ondeOlhar } from '../domain/procurar.js';
import { TIPOS_EQ, TIPOS_PRINCIPAIS, ESPECIES, tipoTxt, tipoNome, tipoChave, classificar, definirTipos, novaChave, tipoRepetido } from '../domain/tipos.js';
import { MESES_MIN, lerBusca, faixa, faixaTxt, diasDoMes, noPeriodo, combina, destacar } from '../domain/buscas.js';
import { TIPOS_CONFLITO, conflitos, conflitosDoEquip, sugerirNome, porEquipamento, chaveLinha } from '../domain/conflitos.js';
import { lerPedido, associar, chaveApelido, termosBusca, ehPeca, parecidos } from '../domain/pedido.js';
import { ligacao, periodo, itensDe, estadoPre, jaExiste, aplicarPre, tercDe } from '../domain/prereserva.js';
import { LV, UR, URC, SLA, urg, poOpen, poSla, unseenPO } from '../domain/urgency.js';
import { CATS, catOf, docNo, TIPOS_FICHA, fichaLigada, nomeChave } from '../domain/catalog-rules.js';
import { linkQR, lerEtiqueta, vereditoUnidade, vereditoModelo, motivosAtencao, ficha, partesVisiveis, PARTES, SETORES_QR, QR_PADRAO, outraRMcom } from '../domain/qr.js';
import { resumoAnalises } from '../domain/analises.js';
import { faseBO, statusFrente, ativa, podeFechar, analiseRM, TIPOS, SETOR_PADRAO } from '../domain/bo.js';
import { ABAS, abaDoItem, resumoAbas, retirado } from '../domain/abas.js';
import { analisar, textoModelo, aplicarAjuste, bemParecido } from '../domain/analise.js';
import { LOGO1, LOGO2 } from '../pdf/logos.js';
import { DL } from '../ui/download.js';
import { senhaInvalida } from '../auth.js';
import { lib } from '../ui/libs.js';
import { podeLiberar as acPode, alvosLiberacao as acAlvos, PRAZOS as AC_PRAZOS, PRAZO_PADRAO as AC_PADRAO, conferirLiberacao as acConferir, prazoTxt as acPrazo, quandoTxt as acQuando, haTxt as acHa, PERIODOS as AC_PER, MOSTRAR as AC_MOS, PAGINA as AC_PAG, eventoInfo as acEv, ondeTxt as acOnde } from '../domain/acessos.js';

const DATA = st.DATA, EQ = st.EQ, RES = st.RES;

const $=s=>document.querySelector(s);
const IC={dash:'<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>',av:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M9 15l2 2 4-4"/>',res:'<path d="M6 3h12v18l-6-4-6 4z"/>',exp:'<path d="M2 6h12v10H2zM14 9h5l3 3v4h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',eq:'<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',mt:'<path d="M14 6a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 0-2-2z"/>',ind:'<circle cx="12" cy="12" r="9"/><path d="M5 5l14 14"/>',chk:'<path d="M4 6l2 2 3-3M4 14l2 2 3-3M13 7h8M13 15h8"/>',chat:'<path d="M4 5h16v11H9l-5 4z"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',moon:'<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/>',out:'<path d="M9 21H5V3h4M16 7l5 5-5 5M21 12H9"/>',orc:'<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6"/>',cal:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',po:'<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11l2-8H6"/>',rep:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',qr:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v3M14 20h3M20 20v1"/>',key:'<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M17 5a3.5 3.5 0 0 1 0 6M22 20c0-3-1.5-5-4-5.5"/>'};
const ic=k=>`<svg viewBox="0 0 24 24">${IC[k]}</svg>`;
const PPL=DATA.ppl,KEY='nm-v2',PH=['SEPARACAO','CONFERINDO_SAIDA','EM_CAMPO','CONFERINDO_RETORNO','ENCERRADA'],PL=['Separação','Conferência de saída','Alugado','Conferência de retorno','Devolvido'];
const MS=['Entrada','Em reparo','Aguardando peça','Concluído'],CH=['Geral','Locação','Expedição','Estoque','Manutenção','Compras'];
const SF=[['v','Voltagem'],['m','Modos de cor'],['w','Potência (W)'],['t','Temperatura de cor'],['c','Conectividade'],['ip','Classificação IP'],['kg','Peso (kg)']];
let M=[],P=[],EI={},U=null,view='dash',cx=null,Q='',T='',EXT='a',RF='r',CHN='Geral',PCH='Geral',syncTxt='Só neste aparelho',ref=null,CDB=null,PDB=null,IDB=null,pt,cur={},AV={n:'',a:'',b:'',q:1,s:''},seen=+(localStorage.getItem(KEY+'seen')||0);
let USERS=[],UTS=0,UREF=null,SES=null,LOCK=false,READY=false,FAIL=0,LOCKT=0;try{SES=localStorage.getItem(KEY+'s')}catch(e){}
const isG=()=>U&&(U.f=='Gestão'||U.admin);
function seed(){return seedState()}
function fix(){fixState(S)}
function load(){try{S=JSON.parse(localStorage.getItem(KEY))}catch(e){}if(!S)S=seed();fix();try{M=JSON.parse(localStorage.getItem(KEY+'m'))||[];P=JSON.parse(localStorage.getItem(KEY+'p'))||[]}catch(e){}
  try{const t=localStorage.getItem(KEY+'t');if(t)document.documentElement.dataset.theme=t;if(localStorage.getItem(KEY+'c')=='1')document.body.classList.add('col')}catch(e){}}
function local(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function save(){S.ts=Date.now();local();push()}
function setSync(t){syncTxt=t;document.querySelectorAll('.sy').forEach(e=>e.textContent=t)}
function push(){if(!ref)return;clearTimeout(pt);pt=setTimeout(()=>{setSync('Sincronizando…');ref.set({ts:S.ts,state:S}).then(()=>setSync('Sincronizado'),()=>setSync('Falha ao sincronizar'))},600)}
async function initSync(){
  try{const db=await claude.use('db');if(!db){setReady();return}
  ref=db.doc('ops2/state');CDB=db.collection('ops2-chat');PDB=db.collection('ops2-photos');IDB=db.collection('ops2-eqimg');UREF=db.doc('ops2/users');uSync();
  const to=setTimeout(()=>setSync('Sem conexão com a nuvem'),10000);
  ref.onSnapshot(snap=>{if(snap.metadata.hasPendingWrites)return;
    if(!snap.exists){if(snap.metadata.fromCache)return;clearTimeout(to);S.ts=S.ts||Date.now();local();push();return}
    clearTimeout(to);const r=snap.data();
    if(r&&r.state&&r.ts>(S.ts||0)){S=r.state;fix();S.ts=r.ts;local();if(!$('#dlg').open)render();setSync('Sincronizado')}
    else if(r&&r.ts<(S.ts||0))push();else setSync('Sincronizado')},()=>setSync('Sincronização indisponível'));
  CDB.orderBy('ts','desc').limit(400).onSnapshot(s=>{M=s.docs.map(d=>d.data()).reverse();ml()});
  PDB.orderBy('ts','desc').limit(300).onSnapshot(s=>{P=s.docs.map(d=>d.data());if($('#dlg').open&&cur.item)itemDlg(cur.item);else if(view=='exd')render()});
  IDB.orderBy('ts','desc').limit(300).onSnapshot(s=>{EI={};s.docs.map(d=>d.data()).reverse().forEach(o=>EI[o.k]=o.d);if(!$('#dlg').open&&view=='eq')eqRefresh()});
  }catch(e){}if(!UREF)setReady()}
function say(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(say.t);say.t=setTimeout(()=>t.classList.remove('on'),2400)}
function dlg(h){const d=$('#dlg');d.innerHTML=h;if(!d.open)d.showModal()}
function close_(){$('#dlg').close()}
// fecha só com toque fora da janela (no fundo escuro): a borda interna da janela também é o próprio #dlg,
// e arrastar de dentro para fora (ex.: selecionar texto) não conta como toque fora
const dlgFora=e=>{const d=$('#dlg'),r=d.getBoundingClientRect();return e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};let DLGDN=false;
$('#dlg').addEventListener('pointerdown',e=>{DLGDN=dlgFora(e)});
$('#dlg').addEventListener('click',e=>{const ok=DLGDN&&dlgFora(e);DLGDN=false;if(ok&&!LOCK)close_()});$('#dlg').addEventListener('cancel',e=>{if(LOCK)e.preventDefault()});
const me=()=>U?U.n:'Anônimo';
function ev(eq,txt){S.ev.unshift({ts:Date.now(),eq,txt,by:me()});S.ev=S.ev.slice(0,400)}
/* derivados */
const chipS=s=>`<span class="chip ${s=='OK'?'ok':s?'bad':'n'}">${s||'Pendente'}</span>`;
// trilha das fases, igual na lista e dentro da RM: concluída verde, atual pulsando na cor do status (vermelha só se atrasada), próxima cinza
const fasesHtml=x=>{const i=PH.indexOf(x.phase),fim=x.phase=='ENCERRADA',pn=fim?pendRM(x).length:0;return PL.map((p,k)=>`<span class="chip fs ${k<i||fim?'ok':k==i?'at '+rmStatEx(x).c:'n'}"${k==i?' aria-current="step"':''}${k==i&&pn?` data-pend="${esc(x.id)}" tabindex="0" role="button" aria-label="${esc(p)}, ${pn} pendência${pn>1?'s':''}: ver prévia"`:''}>${k==i&&!fim?'<i class="seta" aria-hidden="true"></i>':''}${p}</span>`).join('')};
const phChip=x=>{const st=rmStatEx(x);return `<span class="chip ${st.c}">${esc(st.t)}</span>`};
const EX=id=>S.ex.find(x=>x.id==id);
const spec=n=>Object.assign({},DATA.spec[n]||{},S.spec[n]||{});
const thumb=n=>EI[n]?`<img class="th" src="${esc(urlSegura(EI[n]))}" alt="">`:`<div class="th">${esc(eqf(n).t.slice(0,3))}</div>`;
const bar=(l,v,t,c)=>`<div class="bl"><span title="${esc(l)}">${esc(l)}</span><div class="bt"><i data-w="${t?Math.min(100,Math.round(v/t*100)):0}" style="${c?'background:'+c:''}"></i></div><b>${v}</b></div>`;
function donut(sg){const C=2*Math.PI*42,t=sg.reduce((a,s)=>a+s.v,0)||1;let acc=0;
  return `<div class="dn"><svg viewBox="0 0 100 100">${sg.map(s=>{const l=s.v/t*C,o=`<circle cx="50" cy="50" r="42" stroke="${s.c}" stroke-dasharray="0 ${C}" data-d="${l} ${C-l}" stroke-dashoffset="${-acc}"/>`;acc+=l;return o}).join('')}</svg><div class="lg">${sg.map(s=>`<div><i style="background:${s.c}"></i>${s.l} · <b>${s.v}</b></div>`).join('')}</div></div>`}
function anim(){requestAnimationFrame(()=>setTimeout(()=>{document.querySelectorAll('[data-w]').forEach(e=>e.style.width=e.dataset.w+'%');document.querySelectorAll('circle[data-d]').forEach(e=>e.setAttribute('stroke-dasharray',e.dataset.d));
  document.querySelectorAll('[data-n]').forEach(e=>{const t=+e.dataset.n,s=e.dataset.s||'',t0=performance.now();(function f(n){const p=Math.min(1,(n-t0)/700);e.textContent=Math.round(t*(1-Math.pow(1-p,3)))+s;if(p<1)requestAnimationFrame(f)})(t0)})},30))}
const kp=(l,n,s,h,note)=>`<div class="k ${h?'hero':''}"><small>${l}</small><b data-n="${n}" data-s="${s||''}">0</b><em>${note||''}</em></div>`;
const V={
adm(){return admView()},cal(){return calView()},po(){return poView()},rep(){return repView()},dash(){return dashView()},bo(){return mtTabs()+boView()},mt(){return mtTabs()+V.mtq()},ind(){return mtTabs()+V.indv()},
dash_old(){
  const T0=td(),us=EQ.map(e=>({e,u:use(e.n,T0,T0)})),tot=us.reduce((a,x)=>a+x.u.q,0),H=us.reduce((a,x)=>a+x.u.h,0),Mn=us.reduce((a,x)=>a+x.u.man,0),I=us.reduce((a,x)=>a+x.u.ind,0),F=Math.max(0,tot-H-Mn-I);
  const act=S.ex.filter(x=>x.phase!='ENCERRADA'),overdue=RESA().filter(r=>r.s=='ALUGADO'&&r.d&&r.d<T0);
  const types=[...new Set(EQ.map(e=>e.t))].map(t=>{const l=us.filter(x=>x.e.t==t),q=l.reduce((a,x)=>a+x.u.q,0),h=l.reduce((a,x)=>a+x.u.h,0);return{t,q,h,p:q?Math.round(h/q*100):0}}).filter(x=>x.q).sort((a,b)=>b.p-a.p);
  const cnt={};RESA().forEach(r=>{if(r.s!='CANCELADO')cnt[r.eq]=(cnt[r.eq]||0)+r.q});const top=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const ph=PH.slice(0,4).map((p,i)=>[PL[i],act.filter(x=>x.phase==p).length]);
  return `<div class="hd"><div><h1>Painel</h1><div class="sub">Visão de hoje · <span class="sy">${syncTxt}</span></div></div><div><button class="btn" onclick="go('av')">Checar disponibilidade</button> <button class="btn p" onclick="exDlg()">Nova expedição</button></div></div>
  <div class="kpis">${kp('Ocupação hoje',tot?Math.round(H/tot*100):0,'%',1,H+' de '+tot+' unidades')}${kp('Unidades livres',F,'',0,'disponíveis agora')}${kp('Em manutenção ou indisponível',Mn+I,'',0,Mn+' em manutenção · '+I+' indisponível')}${kp('Devoluções vencidas',overdue.length,'',0,'locações com data passada')}</div>
  <div class="g2"><div class="card h"><h3>Status do estoque</h3>${donut([{l:'Disponível',v:F,c:'#12A37A'},{l:'Alugado/reservado',v:H,c:'#3A3A40'},{l:'Manutenção',v:Mn,c:'#E09A2B'},{l:'Indisponível',v:I,c:'#D9483B'}])}</div>
  <div class="card h"><h3>Ocupação por tipo</h3>${types.slice(0,7).map(x=>bar(x.t,x.p,100)).join('').replace(/<b>(\d+)<\/b>/g,'<b>$1%</b>')}</div></div>
  <div class="g2"><div class="card h"><h3>Equipamentos mais locados</h3>${top.map(x=>bar(x[0],x[1],top[0][1])).join('')}</div>
  <div class="card h"><h3>Expedições por fase (${act.length} ativas)</h3>${ph.map(x=>bar(x[0],x[1],Math.max(1,act.length),'#12A37A')).join('')}${act.slice(0,4).map(exRow).join('')}</div></div>
  <div class="g2"><div class="card h"><h3>Atenção: devoluções vencidas</h3>${overdue.slice(0,6).map(r=>`<div class="row"><div class="m"><b>${esc(r.eq)}</b><span>${esc(r.job)} · RM ${esc(r.rm)} · devolver em ${fd(r.d)}</span></div><span class="chip bad">${r.q} un</span></div>`).join('')||'<div class="empty">Nenhuma pendência.</div>'}</div>
  <div class="card h"><h3>Últimas movimentações</h3>${S.ev.slice(0,6).map(e=>`<div class="row"><div class="m"><b>${esc(e.txt)}</b><span>${esc(e.eq)} · ${esc(e.by)} · ${hm(e.ts)}</span></div></div>`).join('')}</div></div>`},
av(){
  return `<div class="hd"><div><h1>Disponibilidade</h1><div class="sub">Varredura por período: onde está e se haverá equipamento</div></div></div>
  <div class="card"><div class="g3"><div><label>Cliente / job</label><input value="${esc(AV.n)}" oninput="AV.n=this.value"></div><div><label>Quantidade</label><input type="number" min="1" value="${AV.q}" oninput="AV.q=Math.max(1,+this.value||1);avl()"></div>
  <div><label>Data de carregamento</label><input type="date" value="${AV.a}" onchange="AV.a=this.value;avl()"></div><div><label>Data de devolução</label><input type="date" value="${AV.b}" onchange="AV.b=this.value;avl()"></div></div>
  <label>Equipamento</label><input placeholder="Buscar por nome ou patrimônio" value="${esc(AV.s)}" oninput="AV.s=this.value.toLowerCase();avl()"></div>
  <div class="card" id="avl">${avRows()}</div>`},
res(){
  const f=["ALUGADO","RESERVADO"],L=RESA().filter(r=>f.includes(r.s)&&(!Q||(r.eq+r.job+r.rm).toLowerCase().includes(Q))).sort((a,b)=>(b.c||'').localeCompare(a.c||''));
  return `<div class="hd"><div><h1>Reservas</h1><div class="sub">${L.length} registros</div></div><button class="btn p" onclick="resDlg()">Nova reserva</button></div>
  <div class="tabs">${resTabs()}</div>
  <div class="f"><input placeholder="Buscar equipamento, job ou RM" value="${esc(Q)}" oninput="Q=this.value.toLowerCase();$('#rl').innerHTML=resRows()"></div><div class="card" id="rl">${resRows()}</div>`},
exp(){
  const L=S.ex.filter(x=>(x.phase!='ENCERRADA')==(EXT=='a'));
  return `<div class="hd"><div><h1>Expedição</h1><div class="sub">Saída e retorno por RM</div></div><button class="btn p" onclick="exDlg()">Nova expedição</button></div>
  <div class="tabs"><button class="${EXT=='a'?'on':''}" onclick="EXT='a';render()">Ativas</button><button class="${EXT=='e'?'on':''}" onclick="EXT='e';render()">Devolvidas</button></div>
  <div class="card">${L.map(exRow).join('')||'<div class="empty">Nada por aqui.</div>'}</div>`},
exd(){
  const x=EX(cx);if(!x){view='exp';return V.exp()}
  const i=PH.indexOf(x.phase),nx=PL[i+1],can=['SEPARACAO','CONFERINDO_SAIDA'].includes(x.phase);
  return `<div class="hd"><div><h1>RM ${esc(x.rm)}</h1><div class="sub">${esc(x.job)} · ${esc(x.cli)} · saída ${fd(x.sp)} · retorno ${fd(x.rp)}</div></div><button class="btn" onclick="go('exp')">Voltar</button></div>
  <div class="card"><div class="steps fases">${fasesHtml(x)}</div>
  ${x.ret_by?`<div class="sub">Retirou: ${esc(x.ret_by)} (${esc(x.ret_doc)})</div>`:''}${x.dev_by?`<div class="sub">Devolveu: ${esc(x.dev_by)} (${esc(x.dev_doc)})</div>`:''}
  <div class="act" style="justify-content:flex-start">${can?`<button class="btn s" onclick="itemAdd()">Adicionar item</button><button class="btn s" onclick="scanDlg(1)">Escanear QR</button>`:''}${i<4?`<button class="btn p s" onclick="advance()">Avançar para ${nx}</button>`:''}</div></div>
  <div class="card"><h3>Itens (${x.items.length})</h3>${x.items.map(t=>`<div class="row c" onclick="itemDlg(${jsv(t.id)})">${thumb(t.eq)}<div class="m"><b>${t.qty}× ${nm(t.eq)}</b><span>${t.unit?'Série '+(esc((rawUnit(t.unit)||{}).sn)||'pendente'):'Patrimônio '+(esc(eqf(t.eq).p)||'—')} ${t.os_o?'· '+esc(t.os_o):''}</span></div>${chipS(t.es)}${chipS(t.er)}<span class="chip n">${P.filter(p=>p.item==t.id&&p.ex==x.id).length} fotos</span></div>`).join('')||'<div class="empty">Adicione os equipamentos desta saída.</div>'}</div>
  <div class="card"><h3>Chat desta expedição</h3>${chatBox('RM '+x.rm,'x')}</div>`},
eq(){
  return `<div class="hd"><div><h1>Equipamentos</h1><div class="sub">${EQ.length} modelos · fotos, ficha técnica e rastreabilidade</div></div>${quarAll().length?`<button class="btn" onclick="quarDlg()">Aguardando conferência (${quarAll().length})</button>`:''}</div>
  <div class="f"><input placeholder="Buscar nome ou patrimônio" value="${esc(Q)}" oninput="Q=this.value.toLowerCase();eqRefresh()"><select aria-label="Filtrar por tipo" onchange="T=this.value;eqRefresh()"><option value="">Todos os tipos</option>${[...new Set(EQ.map(e=>e.t))].map(t=>`<option ${t==T?'selected':''} value="${esc(t)}">${esc(t)}</option>`).join('')}</select></div>
  <div class="card" id="eql">${eqRows()}</div>`},
mtq(){
  const L=S.mt.filter(m=>(m.st!='Concluído')==(EXT=='a'));
  return `<div class="hd"><div><h1>Manutenção</h1><div class="sub">Defeitos, reparos e peças</div></div><button class="btn p" onclick="mtDlg()">Registrar entrada</button></div>
  <div class="tabs"><button class="${EXT=='a'?'on':''}" onclick="EXT='a';render()">Abertas</button><button class="${EXT=='e'?'on':''}" onclick="EXT='e';render()">Concluídas</button></div>
  <div class="card">${L.map(m=>`<div class="row">${thumb(m.eq)}<div class="m"><b>${m.qty}× ${nm(m.eq)}</b><span>${esc(m.obs)||'Sem observação'} · entrada ${fd(m.ent)}${m.rm?' · RM '+esc(m.rm):''}${m.st!='Concluído'?' · '+urg(m.eq,m.ent||td()).txt:''}</span></div><button class="btn s" onclick="mtPedirPeca(${jsv(m.id)})">Pedir peça</button><select style="width:auto" aria-label="Situação da manutenção" onchange="mtSet(${jsv(m.id)},this.value)">${MS.map(s=>`<option ${s==m.st?'selected':''}>${s}</option>`).join('')}</select></div>`).join('')||'<div class="empty">Nenhum item.</div>'}</div>`},
indv(){
  return `<div class="hd"><div><h1>Indisponíveis</h1><div class="sub">Perda, guardados e retirados da locação</div></div><button class="btn p" onclick="indDlg()">Registrar</button></div>
  <div class="card">${S.ind.map((m,i)=>`<div class="row">${thumb(m.eq)}<div class="m"><b>${m.q||1}× ${esc(m.eq)}</b><span>${esc(m.motivo)||'—'} · ${esc(m.local)||'sem local'} · desde ${fd(m.ent)}</span></div><button class="btn s" onclick="indDel(${i})">Liberar</button></div>`).join('')||'<div class="empty">Nenhum equipamento indisponível.</div>'}</div>`},
chk(){
  const d=new Date(),wk=new Date(d);wk.setDate(d.getDate()-((d.getDay()+6)%7));const ks={'Diário':td(),'Semanal':wk.toISOString().slice(0,10),'Mensal':td().slice(0,7)};
  return `<div class="hd"><div><h1>Checklists</h1><div class="sub">Rotina operacional</div></div></div><div class="g2">${Object.keys(DATA.chk).map(p=>{const L=DATA.chk[p],k=p+ks[p],dn=S.chk[k]||{},c=L.filter((_,i)=>dn[i]).length;
  return `<div class="card h"><h3>${p} · ${c}/${L.length}</h3><div class="bt" style="margin-bottom:8px"><i data-w="${Math.round(c/L.length*100)}" style="background:#12A37A"></i></div>${L.map((t,i)=>`<label class="row" style="margin:0;cursor:pointer;color:var(--ink);font-size:14px"><input type="checkbox" style="width:auto" ${dn[i]?'checked':''} onchange="chkSet(${jsv(k)},${i},this.checked)"> <span style="${dn[i]?'text-decoration:line-through;color:var(--mut)':''}">${esc(t)}</span></label>`).join('')}</div>`}).join('')}</div>`},
chat(){return `<div class="hd"><div><h1>Chat</h1><div class="sub">Todos os setores, no mesmo lugar</div></div></div>
  <div class="tabs">${CH.map(c=>`<button class="${c==CHN?'on':''}" onclick="CHN=${jsv(c)};render()">${c}</button>`).join('')}</div><div class="card">${chatBox(CHN,'g')}</div>`}
};
function exRow(x){return `<div class="row c" onclick="openEx(${jsv(x.id)})"><div class="m"><b>RM ${esc(x.rm)} · ${esc(x.job)}</b><span>${esc(x.cli)} · ${fd(x.sp)} → ${fd(x.rp)} · ${x.items.length} itens</span></div>${late(x)?'<span class="chip bad">Atrasado</span>':''}${phChip(x)}</div>`}
function eqList(){return EQ.filter(e=>(!T||e.t==T)&&(!Q||e.n.toLowerCase().includes(Q)||String(e.p).includes(Q)))}
function eqRows(){const L=eqList();return L.slice(0,maisLim('eq',60)).map(e=>{const u=use(e.n,td(),td());return `<div class="row c" onclick="eqDlg(${EQ.indexOf(e)})">${thumb(e.n)}<div class="m"><b>${nm(e.n)}</b><span>Patrimônio ${esc(e.p)||'—'} · ${esc(tpRot(e))}${isMode(e.n)?' · por unidade':''}</span></div><span class="chip ${u.free<=0?'bad':'ok'}">${u.free} de ${e.q}${livreSufixo(e.n)}</span></div>`}).join('')||'<div class="empty">Nenhum equipamento encontrado.</div>'}
function eqRefresh(){$('#eql').innerHTML=eqRows()}
function avRows(){
  const a=AV.a||td(),b=AV.b||a,per=AV.a&&AV.b;
  if(per&&b<a)return '<div class="empty">A devolução precisa ser depois do carregamento.</div>';
  const L=EQ.filter(e=>!AV.s||e.n.toLowerCase().includes(AV.s)||String(e.p).includes(AV.s)).map(e=>({e,u:use(e.n,a,b)}));
  L.sort((x,y)=>(y.u.free>=AV.q)-(x.u.free>=AV.q)||y.u.free-x.u.free);
  return `<div class="sub" style="margin-bottom:6px">${per?'Período '+fd(a)+' → '+fd(b):'Sem datas: mostrando a situação de hoje'} · pedido: ${AV.q} un</div>`+L.slice(0,50).map(({e,u})=>`<div class="row c" onclick="avDlg(${EQ.indexOf(e)})">${thumb(e.n)}<div class="m"><b>${nm(e.n)}</b><span>${esc(where(e.n))}</span></div>${u.sf?`<span class="chip n">${u.sf} pré-res.</span>`:''}<span class="chip ${u.free>=AV.q?'ok':'bad'}">${u.free>=AV.q?'Disponível':'Indisponível'} · ${u.free}/${u.q}</span></div>`).join('')}
function avl(){$('#avl').innerHTML=avRows()}
function avDlg(i){const e=EQ[i],a=AV.a||td(),b=AV.b||a,u=use(e.n,a,b),ok=u.free>=AV.q,
  pd=(c,d)=>fd(c)+(d&&d!=c?' → '+fd(d):''),jb=r=>(r.rm?'RM '+esc(r.rm)+' · ':'')+esc(r.job||'(sem job)'),
  ln=(m,q,dt,s)=>`<div class="avl"><span class="avm">${m}</span><span class="avq">${q} un</span><span class="avd">${dt}</span><span class="avs">${s||''}</span></div>`,
  ct=(t,v,c)=>`<div class="avc${c?' '+c:''}"><span>${t}</span><b>${v}</b></div>`;
  dlg(`<h2>${esc(e.n)}</h2><div class="sub">Patrimônio ${esc(e.p)||'—'} · ${esc(tpRot(e))}</div>
  <div class="avres ${ok?'ok':'bad'}"><b>${ok?'✔ Dá para reservar '+AV.q+' un':'✖ Faltam '+(AV.q-u.free)+' un'}</b><span>Período ${pd(a,b)}${AV.a?'':' (hoje)'}</span></div>
  <label>Conta do período</label><div class="avconta">${ct('Estoque total',u.q)}${u.h?ct('− Reservado / na rua',u.h):''}${u.man+u.ind?ct('− Manutenção / indisp.',u.man+u.ind):''}${ct('= Livre',u.free,'tot')}</div>
  <label>Quem está usando no período</label><div class="avuso">${u.hard.map(r=>ln(jb(r),r.q,pd(r.c,r.d),(r.s=='EXPEDIÇÃO'?'Alugado':'Reservado')+(r.via?' com '+esc(r.via):''))).join('')||'<div class="sub">Ninguém</div>'}</div>${juntoHtml([[e.n,AV.q]],a,b,'deste pedido')}
  ${u.soft.length?`<div class="avpre"><div class="avh">Pré-reservas (não descontam do estoque)</div>${u.soft.map(r=>ln(jb(r),r.q,pd(r.c,r.d),'Pré-reserva')).join('')}</div>`:''}
  <label>Hoje (${fd(td())})</label><div class="avhoje">${hojeLista(e.n).map(h=>h.job!=null?ln(jb(h),h.q,h.ate?'até '+fd(h.ate):fd(h.de)+(h.mais?' (+'+h.mais+')':''),h.k):ln(h.k,h.q,'','')).join('')||'<div class="sub">Sem estoque cadastrado</div>'}</div>
  <div class="act"><button class="btn" onclick="close_()">Fechar</button>${!ok?`<button class="btn" onclick="demAdd(${i})">Registrar pedido não atendido</button>`:''}${ok&&AV.a&&AV.b&&AV.n?`<button class="btn p" onclick="avRes(${i})">Pré-reservar ${AV.q} para ${esc(AV.n)}</button>`:''}</div>${ok&&!(AV.a&&AV.b&&AV.n)?'<div class="sub" style="text-align:right;margin-top:6px">Preencha nome e datas para pré-reservar.</div>':''}`)}
function avRes(i){const e=EQ[i];S.res.push({s:'PRÉ-RESERVA',rm:'',job:AV.n,v:me(),eq:e.n,q:AV.q,c:AV.a,d:AV.b});ev(e.n,'Pré-reserva de '+AV.q+' un para '+AV.n);save();close_();avl();say('Pré-reserva criada')}
function resAdd(){const j=$('#rj').value.trim(),c=$('#rc').value,d=$('#rd').value;if(!j||!c||!d){say('Informe job e as duas datas');return}
  const n=$('#re').value,q=Math.max(1,+$('#rq').value||1),s=$('#rs').value,f=livreTrava(n,c,d);if(s!='PRÉ-RESERVA'&&f<q){say('Só há '+Math.max(0,f)+' disponível no período');return}
  S.res.push({s,rm:$('#rr').value.trim(),job:j,v:me(),eq:n,q,c,d});ev(n,s+' de '+q+' un · '+j);save();close_();render();say('Reserva salva')}
const NAV=[['dash','Painel','dash'],['cal','Calendário','cal'],['av','Disponibilidade','av'],['res','Reservas','res'],['exp','Expedição','exp'],['eq','Equipamentos','eq'],['mt','Manutenção','mt'],['po','Compras','po'],['chk','Checklists','chk'],['rep','Relatório','rep'],['chat','Chat','chat'],['adm','Administração','users']];
function render(){
  if(!U)return;if(!allow(view=='exd'?'exp':(view=='bo'||view=='ind'||view=='pro')?'mt':view=='orcd'?'orc':view))view='dash';
  const v=view=='exd'?'exp':(view=='bo'||view=='ind'||view=='pro')?'mt':view=='orcd'?'orc':view;
  $('#nav').innerHTML=`<div class="logo"><i></i><span>Naymovie</span></div>`+NAV.filter(n=>allow(n[0])).map(n=>`<button class="nb ${v==n[0]?'on':''}" onclick="go(${jsv(n[0])})" title="${n[1]}">${ic(n[2])}<span>${n[1]}</span></button>`).join('')+`<div class="foot"><span class="sy">${syncTxt}</span></div>`;
  const dk=document.documentElement.dataset.theme?document.documentElement.dataset.theme=='dark':matchMedia('(prefers-color-scheme:dark)').matches;
  $('#top').innerHTML=`<button class="ib" onclick="menuT()" title="Menu" aria-label="Menu">${ic('menu')}</button><div class="who"><span>${esc(me())} · ${esc(U?U.f:'')}</span><button class="ib" onclick="scanDlg(0)" title="Escanear QR" aria-label="Escanear QR">${ic('qr')}</button><button class="ib" onclick="pwDlg()" title="Alterar minha senha" aria-label="Alterar minha senha">${ic('key')}</button><button class="ib" onclick="theme()" title="${dk?'Tema claro':'Tema escuro'}" aria-label="Alternar tema">${ic(dk?'sun':'moon')}</button><button class="ib sair" onclick="logout()" title="Sair da conta" aria-label="Sair da conta">${ic('out')}</button></div>`;
  $('#v').innerHTML=V[view]();ml();anim();fab()}
function go(v){view=v;EXT='a';Q='';document.body.classList.remove('open');render();scrollTo(0,0)}
function openEx(id){cx=id;view='exd';render();scrollTo(0,0)}
function menuT(){if(innerWidth<=820)document.body.classList.toggle('open');else{document.body.classList.toggle('col');try{localStorage.setItem(KEY+'c',document.body.classList.contains('col')?'1':'0')}catch(e){}}}
function theme(){const r=document.documentElement,d=r.dataset.theme?r.dataset.theme=='dark':matchMedia('(prefers-color-scheme:dark)').matches;r.dataset.theme=d?'light':'dark';try{localStorage.setItem(KEY+'t',r.dataset.theme)}catch(e){}render()}
function whoDlg(){dlg(`<h2>Quem está usando?</h2><label>Seu nome</label><select id="w">${PPL.map((p,i)=>`<option value="${i}">${esc(p.n)} · ${esc(p.f)}</option>`).join('')}</select><div class="act"><button class="btn p" onclick="setU()">Entrar</button></div>`)}
function setU(){U=PPL[+$('#w').value];try{localStorage.setItem(KEY+'u',JSON.stringify(U))}catch(e){}PCH=({'Locação':'Locação','Expedição':'Expedição','Estoque':'Estoque','Manutenção':'Manutenção'})[U.f]||'Geral';close_();render();say('Olá, '+U.n)}
function chkSet(k,i,v){S.chk[k]=S.chk[k]||{};S.chk[k][i]=v;save();render()}
/* expedição */
function exDlg(){dlg(`<h2>Nova expedição</h2><label>RM</label><input id="rm" inputmode="numeric"><label>Job / projeto</label><input id="jb"><label>Cliente ou vendedor</label><input id="cl"><div class="g3"><div><label>Saída prevista</label><input id="sp" type="date" value="${td()}"></div><div><label>Retorno previsto</label><input id="rp" type="date"></div></div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="exAdd()">Criar expedição</button></div>`)}
function exAdd(){const rm=$('#rm').value.trim(),jb=$('#jb').value.trim();if(!rm||!jb){say('Informe RM e job');return}
  const x={id:'EXP-'+Date.now(),rm,job:jb,cli:$('#cl').value.trim(),sp:$('#sp').value,rp:$('#rp').value,phase:'SEPARACAO',items:[]};
  S.ex.unshift(x);ev('RM '+rm,'Expedição criada');save();close_();openEx(x.id);say('Expedição criada')}
function itemAdd_old(){const x=EX(cx);dlg(`<h2>Adicionar item</h2><label>Equipamento</label><select id="ie">${EQ.map(e=>`<option value="${esc(e.n)}">${esc(e.n)} (${Math.max(0,use(e.n,x.sp||td(),x.rp||x.sp||td()).free)} disp.)</option>`).join('')}</select><label>Quantidade</label><input id="iq" type="number" min="1" value="1"><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="itemSave()">Adicionar</button></div>`)}
function itemSave_old(){const x=EX(cx),n=$('#ie').value,q=Math.max(1,+$('#iq').value||1),d=livreTrava(n,x.sp||td(),x.rp||x.sp||td());
  if(q>d){say('Só há '+Math.max(0,d)+' disponível de '+n);return}
  x.items.push({id:Date.now(),eq:n,qty:q,es:'',er:'',os_o:'',or_o:''});ev(n,q+' un separada(s) para RM '+x.rm);save();close_();render();say('Item adicionado')}
function itemDlg_old(id){cur={item:id};const x=EX(cx),t=x.items.find(i=>i.id==id),out=['SEPARACAO','CONFERINDO_SAIDA'].includes(x.phase),k=out?'saida':'retorno',v=out?t.es:t.er,o=out?t.os_o:t.or_o;
  dlg(`<h2>${t.qty}× ${esc(t.eq)}</h2><div class="sub">Patrimônio ${esc(eqf(t.eq).p)||'—'} · ${out?'conferência de saída':'conferência de retorno'}</div>
  <label>Estado</label><select id="st">${['','OK','Avaria','Falta peça'].map(s=>`<option ${s==v?'selected':''} value="${s}">${s||'Selecione'}</option>`).join('')}</select>
  <label>Observação</label><textarea id="ob">${esc(o)}</textarea>
  <label>Fotos (${k})</label><input type="file" accept="image/*" capture="environment" onchange="addPhoto(${jsv(id)},${jsv(k)},this)">
  <div class="ph">${P.filter(p=>p.item==id&&p.ex==x.id).map(p=>`<img src="${esc(urlSegura(p.d))}" alt="${esc(p.kind)}" onclick="window.open(this.src)">`).join('')}</div>
  <div class="act"><button class="btn" onclick="close_()">Fechar</button><button class="btn p" onclick="itemOk(${jsv(id)},${jsv(out)})">Salvar conferência</button></div>`)}
function itemOk_old(id,out){const x=EX(cx),t=x.items.find(i=>i.id==id),s=$('#st').value,o=$('#ob').value.trim();
  if(out){t.es=s;t.os_o=o}else{t.er=s;t.or_o=o}
  ev(t.eq,(out?'Saída':'Retorno')+' conferido: '+(s||'pendente')+(o?' · '+o:'')+' (RM '+x.rm+')');save();close_();render();say('Conferência salva')}
function shrink(f,m,q){return new Promise(r=>{const rd=new FileReader();rd.onload=()=>{const i=new Image();i.onload=()=>{const k=Math.min(1,m/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=i.width*k;c.height=i.height*k;c.getContext('2d').drawImage(i,0,0,c.width,c.height);r(c.toDataURL('image/jpeg',q))};i.src=rd.result};rd.readAsDataURL(f)})}
async function addPhoto_old(id,k,inp){const f=inp.files[0];if(!f)return;say('Enviando foto…');const d=await shrink(f,720,.6),o={ex:cx,item:id,kind:k,d,by:me(),ts:Date.now()};
  if(PDB){try{await PDB.add(o)}catch(e){say('Falha ao enviar foto');return}}else{P.push(o);try{localStorage.setItem(KEY+'p',JSON.stringify(P))}catch(e){}itemDlg(id)}
  const x=EX(cx),t=x.items.find(i=>i.id==id);ev(t.eq,'Foto de '+k+' adicionada (RM '+x.rm+')');save();say('Foto salva')}
function advance(){const x=EX(cx),i=PH.indexOf(x.phase);
  if(x.phase=='SEPARACAO'&&!x.items.length){say('Adicione ao menos um item');return}
  if(x.phase=='CONFERINDO_SAIDA'){if(x.items.some(t=>!t.es)){say('Confira o estado de saída de todos os itens');return}return pessoaDlg('Quem está retirando?','ret')}
  if(x.phase=='EM_CAMPO')return pessoaDlg('Quem está devolvendo?','dev');
  if(x.phase=='CONFERINDO_RETORNO'){if(x.items.some(t=>!t.er)){say('Confira o estado de retorno de todos os itens');return}
    x.items.forEach(t=>retItem(x,t))}
  x.phase=PH[i+1];ev('RM '+x.rm,'Fase: '+PL[i+1]);save();render();say(PL[i+1])}
function pessoaDlg(t,k){dlg(`<h2>${t}</h2><label>Nome</label><input id="pn"><label>Documento</label><input id="pd"><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="pessoa(${jsv(k)})">Confirmar</button></div>`)}
function pessoa(k){const n=$('#pn').value.trim(),d=$('#pd').value.trim();if(!n||!d){say('Informe nome e documento');return}
  const x=EX(cx);x[k+'_by']=n;x[k+'_doc']=d;x.phase=k=='ret'?'EM_CAMPO':'CONFERINDO_RETORNO';ev('RM '+x.rm,(k=='ret'?'Saída liberada para ':'Retorno trazido por ')+n);save();close_();render();say('Fase atualizada')}
/* equipamento: foto, ficha, rastreabilidade */
function trace(n){const L=[];
  RESA().filter(r=>r.eq==n&&r.c).forEach(r=>L.push({d:r.c,t:`Reserva · ${r.s} · ${r.job} (RM ${r.rm||'—'}) · ${fd(r.c)} → ${fd(r.d)}`}));
  DATA.bo.filter(b=>b.eq==n).forEach(b=>L.push({d:b.ent||'',t:`Manutenção · ${b.obsE||''} ${b.obsR?'· '+b.obsR:''}${b.sai?' · saída '+fd(b.sai):''}`}));
  S.mt.filter(m=>m.eq==n).forEach(m=>L.push({d:m.ent||'',t:`Manutenção atual · ${m.st} · ${m.obs||''}`}));
  S.ind.filter(m=>m.eq==n).forEach(m=>L.push({d:m.ent||'',t:`Indisponível · ${m.motivo||''} ${m.local?'· '+m.local:''}`}));
  S.ev.filter(v=>v.eq==n).forEach(v=>L.push({d:new Date(v.ts).toISOString().slice(0,10),t:`${v.txt} · ${v.by}`}));
  return L.sort((a,b)=>b.d.localeCompare(a.d)).slice(0,14)}
function eqDlg(i){const e=EQ[i],n=e.n,u=use(n,td(),td()),sp=spec(n);cur={eq:i};
  dlg(`<h2>${nm(n)}</h2><div class="sub">Patrimônio ${esc(e.p)||'—'} · ${esc(tpRot(e))}</div>
  ${EI[n]?`<img class="hero-img" src="${esc(urlSegura(EI[n]))}" alt="">`:`<div class="hero-img th" style="width:100%;height:90px;margin-top:8px">Sem imagem</div>`}
  <input type="file" accept="image/*" aria-label="Foto do equipamento" onchange="setImg(${i},this)">
  <div class="steps" style="margin-top:10px"><span class="chip ok">Livre ${Math.max(0,u.free)}</span><span class="chip wr">Alugado ${u.h}</span><span class="chip bad">Manut./indisp. ${u.man+u.ind}</span><span class="chip n">Total ${e.q}</span></div>${livreLinha(n)}
  <div class="sub">${esc(where(n))}</div>
  ${eqExtra(i)}<label style="margin-top:14px;color:var(--ink)">Ficha técnica</label><div class="g3">${SF.map(f=>`<div><label>${f[1]}</label><input id="sf_${f[0]}" value="${esc(sp[f[0]]||'')}"></div>`).join('')}</div>
  <label style="margin-top:14px;color:var(--ink)">Rastreabilidade</label><div class="tl">${trace(n).map(x=>`<div><b>${fd(x.d)}</b> · ${esc(x.t)}</div>`).join('')||'<div>Sem histórico</div>'}</div>
  <div class="act"><button class="btn" onclick="close_()">Fechar</button><button class="btn p" onclick="specSave(${i})">Salvar ficha</button></div>`)}
function specSave(i){const n=EQ[i].n;S.spec[n]={};SF.forEach(f=>S.spec[n][f[0]]=$('#sf_'+f[0]).value.trim());ev(n,'Ficha técnica atualizada');save();close_();say('Ficha salva')}
async function setImg(i,inp){const f=inp.files[0];if(!f)return;const n=EQ[i].n;say('Enviando imagem…');const d=await shrink(f,640,.7);
  if(IDB){try{await IDB.add({k:n,d,ts:Date.now()})}catch(e){say('Falha ao enviar');return}}else EI[n]=d;eqDlg(i);say('Imagem salva')}
/* manutenção e indisponíveis */
function mtDlg(){dlg(`<h2>Registrar entrada</h2><label>Equipamento</label><select id="me">${EQ.map(e=>`<option value="${esc(e.n)}">${esc(e.n)}</option>`).join('')}</select><label>Quantidade</label><input id="mq" type="number" min="1" value="1"><label>O que aconteceu?</label><textarea id="mo"></textarea><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="mtAdd()">Registrar</button></div>`)}
function mtAdd(){const n=$('#me').value;S.mt.unshift({id:Date.now(),eq:n,qty:Math.max(1,+$('#mq').value||1),obs:$('#mo').value.trim(),st:'Entrada',ent:td(),rm:''});ev(n,'Entrada em manutenção');save();close_();render();say('Registrado')}
function mtSet(id,s){const m=S.mt.find(m=>m.id==id);m.st=s;if(m.bo){const b=S.bo.find(x=>x.id==m.bo);if(b&&s=='Concluído'&&['Aberto','Em manutenção'].includes(b.st)){b.st='Reparado';b.hist.unshift({ts:Date.now(),st:'Reparado',by:me()})}else if(b&&s=='Em reparo'&&b.st=='Aberto'){b.st='Em manutenção';b.hist.unshift({ts:Date.now(),st:'Em manutenção',by:me()})}}ev(m.eq,'Manutenção: '+s);save();render();say(s)}
function indDlg(){dlg(`<h2>Registrar indisponível</h2><label>Equipamento</label><select id="ne">${EQ.map(e=>`<option value="${esc(e.n)}">${esc(e.n)}</option>`).join('')}</select><div class="g3"><div><label>Quantidade</label><input id="nq" type="number" min="1" value="1"></div><div><label>Local</label><input id="nl"></div></div><label>Motivo</label><input id="nm"><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="indAdd()">Registrar</button></div>`)}
function indAdd(){const n=$('#ne').value;S.ind.unshift({eq:n,q:Math.max(1,+$('#nq').value||1),motivo:$('#nm').value.trim(),local:$('#nl').value.trim(),ent:td()});ev(n,'Marcado como indisponível');save();close_();render();say('Registrado')}
function indDel(i){const m=S.ind.splice(i,1)[0];ev(m.eq,'Liberado da indisponibilidade');save();render();say('Liberado')}
/* chat */
function msgsHtml(ch){const L=M.filter(m=>m.ch==ch);return L.map(m=>`<div class="mb ${m.by==me()?'me':''}"><small>${esc(m.by)} · ${esc(m.f||'')} · ${hm(m.ts)}</small>${esc(m.t)}</div>`).join('')||'<div class="empty">Sem mensagens.</div>'}
function chatBox(ch,s){return `<div class="chat"><div class="ml" data-ch="${esc(ch)}">${msgsHtml(ch)}</div><div class="cin"><input id="cm${s}" placeholder="Mensagem para ${esc(ch)}" onkeydown="if(event.key=='Enter')send(${jsv(ch)},${jsv(s)})"><button class="btn p" onclick="send(${jsv(ch)},${jsv(s)})">Enviar</button></div></div>`}
function ml(){document.querySelectorAll('.ml').forEach(e=>{e.innerHTML=msgsHtml(e.dataset.ch);e.scrollTop=e.scrollHeight});badge()}
function send(ch,s){const i=$('#cm'+s),t=i.value.trim();if(!t)return;const m={ch,t,by:me(),f:U?U.f:'',ts:Date.now()};i.value='';
  if(CDB)CDB.add(m).catch(()=>say('Falha ao enviar'));else{M.push(m);try{localStorage.setItem(KEY+'m',JSON.stringify(M))}catch(e){}ml()}}
function fab(){const f=$('#fab');f.hidden=isG();if(isG())return;$('#fb').innerHTML=ic('chat')+'<b id="bg" hidden></b>';$('#fp').innerHTML=`<select style="margin-bottom:8px" onchange="PCH=this.value;fab();fabT(1)">${CH.map(c=>`<option ${c==PCH?'selected':''}>${c}</option>`).join('')}</select>${chatBox(PCH,'p')}`;badge()}
function fabT(k){const f=$('#fab');if(k)f.classList.add('o');else f.classList.toggle('o');if(f.classList.contains('o')){seen=Date.now();try{localStorage.setItem(KEY+'seen',seen)}catch(e){}ml()}}
function badge(){const b=$('#bg');if(!b)return;const n=$('#fab').classList.contains('o')?0:M.filter(m=>m.ts>seen&&m.by!=me()).length;b.hidden=!n;b.textContent=n}
/* usuários, senhas e acesso */
const TABS=NAV.map(n=>[n[0],n[1]]).filter(n=>n[0]!='chat'&&n[0]!='adm'&&n[0]!='dash'),FUN=['Gestão','Locação','Expedição','Estoque','Manutenção','Compras','Diretoria','Financeiro','Comercial','Outro'];
let allow=id=>{if(!U)return false;if(id=='dash')return true;if(id=='chat')return isG();if(id=='adm')return !!U.admin;if(id=='rep')return isG();return U.admin||!U.tabs||U.tabs.includes(id)};
async function hash(p,s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s+':'+p));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const rnd=()=>[...crypto.getRandomValues(new Uint8Array(8))].map(x=>x.toString(16).padStart(2,'0')).join('');
async function mkUser(u,n,f,admin,pw,must,tabs){const s=rnd();return{u:u.toLowerCase(),n,f,admin:!!admin,s,h:await hash(pw,s),must:!!must,on:true,tabs:tabs||null}}
function uLocal(){}
function uSave(){UTS=Date.now();uLocal();if(UREF)UREF.set({t:UTS,l:USERS}).catch(()=>say('Falha ao sincronizar usuários'))}
function uSync(){UREF.onSnapshot(s=>{if(s.metadata.hasPendingWrites)return;
  if(!s.exists){if(s.metadata.fromCache)return;UTS=Date.now();uLocal();UREF.set({t:UTS,l:USERS});setReady();return}
  const r=s.data();if(r.t>UTS){USERS=r.l;UTS=r.t;uLocal();chkSes()}else if(r.t<UTS)UREF.set({t:UTS,l:USERS});setReady()})}
async function loadUsers(){USERS=[];UTS=0}
function setReady(){if(READY)return;READY=true;if(!U&&!$('#lg').hidden)lgView()}
function chkSes(){const u=USERS.find(x=>x.u==SES&&x.on);
  if(u){const first=!U;U={u:u.u,n:u.n,f:u.f,admin:u.admin,tabs:u.tabs,must:u.must};if(first)start();else if(!$('#dlg').open)render()}
  else if(U)logout()}
function start(){$('#lg').hidden=true;document.body.style.overflow='';PCH=({'Locação':'Locação','Expedição':'Expedição','Estoque':'Estoque','Manutenção':'Manutenção'})[U.f]||'Geral';render();if(U.must)pwDlg(true)}
function lgView(){const l=$('#lg');l.hidden=false;document.body.style.overflow='hidden';
  l.innerHTML=`<div class="lc"><div class="logo" style="padding:0"><i></i><span>Naymovie</span></div><h2>Entrar</h2><div class="sub">Controle de equipamentos</div>
  <label>Login</label><input id="lu" autocomplete="username" autocapitalize="none"><label>Senha</label><input id="lp" type="password" autocomplete="current-password" onkeydown="if(event.key=='Enter')doLogin()">
  <div id="le">${READY?'':'Conectando…'}</div><button class="btn p" style="width:100%;margin-top:8px" onclick="doLogin()">Entrar</button></div>`;setTimeout(()=>{const e=$('#lu');if(e)e.focus()},50)}
async function doLogin(){if(!READY){say('Conectando… aguarde um instante');return}
  if(Date.now()<LOCKT){$('#le').textContent='Muitas tentativas. Aguarde alguns segundos.';return}
  const u=USERS.find(x=>x.u==$('#lu').value.trim().toLowerCase()),p=$('#lp').value;
  if(!u||!u.on||(await hash(p,u.s))!==u.h){FAIL++;if(FAIL>=5){LOCKT=Date.now()+30000;FAIL=0}$('#le').textContent='Login ou senha inválidos';return}
  FAIL=0;SES=u.u;try{localStorage.setItem(KEY+'s',SES)}catch(e){}chkSes()}
function logout(){SES=null;U=null;LOCK=false;try{localStorage.removeItem(KEY+'s')}catch(e){}if($('#dlg').open)close_();$('#fab').hidden=true;$('#fab').classList.remove('o');lgView()}
function pwDlg(f){LOCK=!!f;dlg(`<h2>${f?'Defina sua nova senha':'Alterar minha senha'}</h2>${f?'<div class="sub">Por segurança, troque a senha do primeiro acesso.</div>':'<label>Senha atual</label><input id="p0" type="password" autocomplete="current-password">'}<label>Nova senha (mín. 6 caracteres)</label><input id="p1" type="password" autocomplete="new-password"><label>Repita a nova senha</label><input id="p2" type="password" autocomplete="new-password"><div class="act">${f?'':'<button class="btn" onclick="close_()">Voltar</button>'}<button class="btn p" onclick="pwSave(${!!f})">Salvar senha</button></div>`)}
async function pwSave(f){const u=USERS.find(x=>x.u==U.u),b=$('#p1').value;
  if(!f&&(await hash($('#p0').value,u.s))!==u.h){say('Senha atual incorreta');return}
  if(b.length<6||b!==$('#p2').value){say('Use 6+ caracteres e repita igual');return}
  if(['admin123','trocar123','123456'].includes(b)){say('Escolha uma senha menos óbvia');return}
  u.s=rnd();u.h=await hash(b,u.s);u.must=false;U.must=false;LOCK=false;uSave();close_();say('Senha atualizada')}
function admView(){return `<div class="hd"><div><h1>Administração</h1><div class="sub">Usuários, senhas e acessos</div></div><div><button class="btn" onclick="usImport()">Importar equipe da planilha</button> <button class="btn p" onclick="usDlg()">Novo usuário</button></div></div>
  <div class="card h"><h3>${USERS.length} usuários</h3>${USERS.map((x,i)=>`<div class="row"><div class="m"><b>${esc(x.n)} ${x.admin?'<span class="chip">Admin</span>':''}</b><span>login: ${esc(x.u)} · ${esc(x.f)} · ${x.tabs?x.tabs.length+' abas':'todas as abas'}</span></div>${x.must?'<span class="chip wr">Trocar senha</span>':''}${x.on?'':'<span class="chip bad">Bloqueado</span>'}<button class="btn s" onclick="usDlg(${i})">Editar</button></div>`).join('')}</div>
  <div class="card"><h3>Sobre a segurança</h3><div class="sub">As senhas ficam guardadas apenas como hash, nunca em texto. Este login controla o acesso dentro do app; quem abre o link também precisa estar autorizado na conta Claude. Compartilhe o link só com pessoas de confiança.</div></div>`}
function usDlg(i){const x=i==null?{u:'',n:'',f:'Locação',admin:false,on:true,tabs:null}:USERS[i];
  dlg(`<h2>${i==null?'Novo usuário':'Editar usuário'}</h2><div class="g3"><div><label>Nome</label><input id="un" value="${esc(x.n)}"></div><div><label>Login</label><input id="uu" value="${esc(x.u)}" ${i==null?'':'disabled'}></div><div><label>Função</label><select id="uf">${FUN.map(f=>`<option ${f==x.f?'selected':''}>${f}</option>`).join('')}</select></div><div><label>Perfil</label><select id="ua"><option value="0">Usuário</option><option value="1" ${x.admin?'selected':''}>Administrador</option></select></div></div>
  <label>${i==null?'Senha inicial (será trocada no primeiro acesso)':'Nova senha (vazio = manter; será trocada no próximo acesso)'}</label><input id="up" autocomplete="off">
  <label>Abas liberadas</label><div class="steps">${TABS.map(t=>`<label class="chip n" style="cursor:pointer;margin:0"><input type="checkbox" style="width:auto;vertical-align:middle" class="ut" value="${t[0]}" ${!x.tabs||x.tabs.includes(t[0])?'checked':''}> ${t[1]}</label>`).join('')}</div>
  ${i==null?'':`<label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" id="uo" ${x.on?'checked':''} style="width:auto"> Acesso ativo</label>`}
  <div class="act">${i!=null&&x.u!=U.u?`<button class="btn s tbad" onclick="usDel(${i})">Excluir</button>`:''}<button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="usSave(${i==null?-1:i})">Salvar</button></div>`)}
async function usSave(i){const n=$('#un').value.trim(),u=$('#uu').value.trim().toLowerCase(),pw=$('#up').value,tb=[...document.querySelectorAll('.ut:checked')].map(c=>c.value),tabs=tb.length==TABS.length?null:tb;
  if(!n||!u){say('Informe nome e login');return}
  if(i<0){if(USERS.some(x=>x.u==u)){say('Esse login já existe');return}if(pw.length<6){say('Senha inicial com 6+ caracteres');return}USERS.push(await mkUser(u,n,$('#uf').value,$('#ua').value=='1',pw,true,tabs))}
  else{const x=USERS[i];x.n=n;x.f=$('#uf').value;x.admin=$('#ua').value=='1';x.tabs=tabs;x.on=$('#uo').checked;if(x.u==U.u){x.admin=true;x.on=true}
    if(pw){if(pw.length<6){say('Senha com 6+ caracteres');return}x.s=rnd();x.h=await hash(pw,x.s);x.must=true}}
  uSave();close_();render();say('Usuário salvo')}
function usDel(i){if(USERS[i].u==U.u)return;USERS.splice(i,1);uSave();close_();render();say('Usuário excluído')}
async function usImport(){let c=0;for(const p of PPL){if(p.n=='Gestor logístico')continue;const u=p.n.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'');if(!u||USERS.some(x=>x.u==u))continue;USERS.push(await mkUser(u,p.n,FUN.includes(p.f)?p.f:'Outro',false,'trocar123',true));c++}
  uSave();render();say(c+' importados · senha inicial: trocar123')}
/* ===== v3: kits, unidades, QR, ocorrências, compras, calendário, relatório, backup ===== */
const PS=['Solicitado','Em análise','Aguardando aprovação','Aprovado','Cartão liberado','Comprado','Recebido'];
const BS=['Aberto','Em manutenção','Reparado','Conferido','Fechado'];
const mkId=()=>'NM'+Date.now().toString(36).toUpperCase()+Math.random().toString(36).slice(2,5).toUpperCase();
const QRL='qr',JQL='jsqr',XLL='xlsx';
const kb=n=>kitOf(n)?'<span class="kt">KIT</span>':'';
const nm=n=>esc(n)+kb(n);
function uev(u,t){u.hist=u.hist||[];u.hist.unshift({ts:Date.now(),txt:t,by:me()});u.hist=u.hist.slice(0,30)}
function postSys(ch,t){const m={ch,t,by:'Sistema',f:'',ts:Date.now()};if(LNK5)m.lnk=LNK5;if(CDB)CDB.add(m).catch(()=>{});else{M.push(m);try{localStorage.setItem(KEY+'m',JSON.stringify(M))}catch(e){}ml()}}
/* urgência inteligente */
function pend(){const L=[];
  S.bo.filter(b=>b.st!='Fechado').forEach(b=>L.push({k:'Ocorrência',eq:b.eq,t:faseBO(b,S)+' · '+(b.desc||''),u:urg(b.eq,b.ts),act:"go('bo')"}));
  S.mt.filter(m=>m.st!='Concluído'&&!m.bo).forEach(m=>L.push({k:'Manutenção',eq:m.eq,t:m.st+(m.obs?' · '+m.obs:''),u:urg(m.eq,m.ent||td()),act:"go('mt')"}));
  S.po.filter(p=>!['Recebido','Recusado'].includes(p.st)).forEach(p=>L.push({k:'Compra',eq:p.eq,t:p.piece+' · '+p.st+(p.mot?' ('+p.mot+')':''),u:urg(p.eq,p.hist[0].ts),act:"go('po')"}));
  quarAll().forEach(q=>L.push({k:'Conferência',eq:q.eq,t:'Retornou, aguardando conferência',u:urg(q.eq,q.u.ts||Date.now()),act:'quarDlg()'}));
  return L.sort((a,b)=>b.u.sc-a.u.sc)}
/* painel */
function snapT(){const T0=td(),us=EQ.map(e=>({e,u:use(e.n,T0,T0)}));return{us,tot:us.reduce((a,x)=>a+x.u.q,0),H:us.reduce((a,x)=>a+x.u.h,0),Mn:us.reduce((a,x)=>a+x.u.man,0),I:us.reduce((a,x)=>a+x.u.ind,0)}}
let CE=[];
function dashView(){
  const s=snapT(),F=Math.max(0,s.tot-s.H-s.Mn-s.I),P=pend(),T0=td(),n7=new Date();n7.setDate(n7.getDate()+7);const lim=n7.toISOString().slice(0,10);
  CE=calEvents();const prox=[];CE.forEach((e,i)=>{if(e.c>=T0&&e.c<=lim)prox.push({d:e.c,t:'Saída',i,e});if(e.d>=T0&&e.d<=lim&&e.d!=e.c)prox.push({d:e.d,t:'Devolução',i,e})});prox.sort((a,b)=>a.d.localeCompare(b.d));
  const cnt={};RESA().forEach(r=>{if(r.s!='CANCELADO')cnt[r.eq]=(cnt[r.eq]||0)+r.q});const top=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const bk=U.admin&&(!S.lastBackup||dAgo(S.lastBackup)>90);
  return `<div class="hd"><div><h1>Painel</h1><div class="sub">Visão de hoje · <span class="sy">${syncTxt}</span></div></div><div><button class="btn" onclick="go('av')">Checar disponibilidade</button> <button class="btn p" onclick="exDlg()">Nova expedição</button></div></div>
  ${bk?`<div class="card" style="background:var(--wrs);color:var(--wr);cursor:pointer" onclick="go('adm')"><b>Backup trimestral pendente.</b> ${S.lastBackup?'Último há '+dAgo(S.lastBackup)+' dias.':'Nenhum backup feito ainda.'} Toque para abrir.</div>`:''}
  <div class="kpis">${kp('Ocupação hoje',s.tot?Math.round(s.H/s.tot*100):0,'%',1,s.H+' de '+s.tot+' unidades')}${kp('Unidades livres',F,'',0,'disponíveis agora')}${kp('Parados',s.Mn+s.I,'',0,'manutenção e indisponíveis')}${kp('Pendências',P.length,'',0,P.filter(p=>p.u.lvl=='bad').length+' críticas')}</div>
  <div class="g2"><div class="card h"><h3>Pendências por urgência</h3>${P.slice(0,6).map(p=>`<div class="row c" onclick="${p.act}"><div class="m"><b>${nm(p.eq)}</b><span>${esc(p.k)} · ${esc(p.t)} · ${p.u.txt}</span></div><span class="chip ${p.u.lvl}">${LV[p.u.lvl]}</span></div>`).join('')||'<div class="empty">Nenhuma pendência.</div>'}</div>
  <div class="card h"><h3>Próximos 7 dias</h3>${prox.slice(0,7).map(x=>`<div class="row c" onclick="calDlg(${x.i})"><div class="m"><b>${esc(x.e.job)}</b><span>${fd(x.d)} · ${x.e.items.length} itens</span></div><span class="chip ${x.t=='Saída'?'':'wr'}">${x.t}</span></div>`).join('')||'<div class="empty">Nada agendado.</div>'}</div></div>
  <div class="g2"><div class="card h"><h3>Status do estoque</h3>${donut([{l:'Disponível',v:F,c:'#12A37A'},{l:'Alugado/reservado',v:s.H,c:'#2F5BFF'},{l:'Manutenção',v:s.Mn,c:'#E09A2B'},{l:'Indisponível',v:s.I,c:'#D9483B'}])}</div>
  <div class="card h"><h3>Mais locados</h3>${top.map(x=>bar(x[0],x[1],top[0][1])).join('')}</div></div>`}
/* calendário */
let CALV='w',CALD=new Date();
function calEvents(){const g={};
  RESA().filter(r=>['ALUGADO','RESERVADO','PRÉ-RESERVA'].includes(r.s)&&r.c).forEach(r=>{const k=(r.rm||'')+'|'+r.job+'|'+r.c+'|'+r.d;(g[k]=g[k]||{job:r.job,rm:r.rm,v:r.v,c:r.c,d:r.d||r.c,s:r.s,items:[]}).items.push({eq:r.eq,q:r.q})});
  S.ex.forEach(x=>{if(x.phase=='ENCERRADA'||RES.some(r=>r.rm==x.rm))return;const k=x.rm+'|'+x.job+'|'+x.sp+'|'+x.rp;g[k]=g[k]||{job:x.job,rm:x.rm,v:x.cli,c:x.sp,d:x.rp||x.sp,s:'EXPEDIÇÃO',items:x.items.map(i=>({eq:i.eq,q:i.qty}))}});
  return Object.values(g)}
function calView(){
  CE=calEvents();const base=new Date(CALD);let start,n;
  if(CALV=='w'){const d=new Date(base);d.setDate(d.getDate()-((d.getDay()+6)%7));start=d;n=7}else{const f=new Date(base.getFullYear(),base.getMonth(),1);f.setDate(f.getDate()-((f.getDay()+6)%7));start=f;n=42}
  const T0=td(),mo=base.getMonth(),by={};CE.forEach((e,i)=>{(by[e.c]=by[e.c]||[]).push({t:'s',i,e});if(e.d!=e.c)(by[e.d]=by[e.d]||[]).push({t:'d',i,e})});
  const cells=[...Array(n)].map((_,k)=>{const d=new Date(start);d.setDate(start.getDate()+k);const s=isoD(d),L=by[s]||[],mx=CALV=='w'?30:3;
    return `<div class="cd ${s==T0?'t':''} ${CALV=='m'&&d.getMonth()!=mo?'o':''}" data-d="${s}" ${CALV=='m'?`onclick="if(matchMedia('(max-width:820px)').matches)calDia('${s}')"`:''}><h4>${['seg','ter','qua','qui','sex','sáb','dom'][k%7]} ${d.getDate()}</h4>${L.slice(0,mx).map(x=>`<button class="ev ${x.t=='d'?'r':''}" onclick="calDlg(${x.i})" title="${esc(x.e.job)}">${x.t=='s'?'↑':'↓'} ${esc(x.e.job)}</button>`).join('')}${L.length>mx?`<button class="evm" onclick="event.stopPropagation();calDia('${s}')" aria-label="Ver os ${L.length} jobs do dia">+${L.length-mx}</button>`:''}${CALV=='m'&&L.length?`<span class="evn" aria-hidden="true">${L.length}</span>`:''}</div>`}).join('');
  const lbl=CALV=='w'?fd(isoD(start))+' – '+fd(isoD(new Date(start.getTime()+6*DAY))):base.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
  return `<div class="hd"><div><h1>Calendário</h1><div class="sub">↑ saída · ↓ devolução · toque para ver o job</div></div><div class="tabs" style="margin:0"><button class="${CALV=='w'?'on':''}" onclick="CALV='w';render()">Semana</button><button class="${CALV=='m'?'on':''}" onclick="CALV='m';render()">Mês</button></div></div>
  <div class="f" style="align-items:center"><button class="btn s" style="flex:none;min-width:0" onclick="calMove(-1)" aria-label="Período anterior" title="Período anterior">‹</button><b style="flex:2;text-align:center">${lbl.charAt(0).toUpperCase()+lbl.slice(1)}</b><button class="btn s" style="flex:none;min-width:0" onclick="calMove(1)" aria-label="Próximo período" title="Próximo período">›</button><button class="btn s" style="flex:none;min-width:0" onclick="CALD=new Date();render()">Hoje</button></div>
  <div class="cal ${CALV=='w'?'cw':'cm'}">${cells}</div>`}
// C1/C3: lista dos jobs de um dia (no celular, tocar no dia do mês; em qualquer tela, o "+N")
function calDia(s){const L=[];CE.forEach((e,i)=>{if(e.c==s)L.push({t:'s',i,e});else if(e.d==s)L.push({t:'d',i,e})});
  dlg(`<h2>${fd(s)}</h2><div class="sub">${L.length} job${L.length==1?'':'s'} · ↑ saída · ↓ devolução</div><div class="evl">${L.map(x=>`<button class="row c" onclick="calDlg(${x.i})"><div class="m"><b>${x.t=='s'?'↑ Saída':'↓ Devolução'} · ${esc(x.e.job)}</b><span>${x.e.rm?'RM '+esc(x.e.rm)+' · ':''}${esc(x.e.v||'')}</span></div></button>`).join('')||'<div class="empty">Nenhum job neste dia.</div>'}</div><div class="act"><button class="btn" onclick="close_()">Fechar</button></div>`)}
function calMove(k){const d=new Date(CALD);if(CALV=='w')d.setDate(d.getDate()+7*k);else d.setMonth(d.getMonth()+k,1);CALD=d;render()}
function calDlg(i){const e=CE[i];if(!e)return;
  dlg(`<h2>${esc(e.job)}</h2><div class="sub">${e.rm?'RM '+esc(e.rm)+' · ':''}${esc(e.v||'')} · saída ${fd(e.c)} · devolução ${fd(e.d)}</div><div class="steps"><span class="chip">${esc(e.s)}</span></div>
  <label>Equipamentos (${e.items.length})</label>${e.items.map(t=>{const k=kitOf(t.eq,t);return k?`<details style="padding:6px 0;border-top:1px solid var(--ln)"><summary style="cursor:pointer">${t.q}× ${nm(t.eq)}</summary>${k.map(a=>`<div class="sub" style="padding-left:14px">${a[1]}× ${esc(a[0])}</div>`).join('')}</details>`:`<div style="padding:6px 0;border-top:1px solid var(--ln)">${t.q}× ${nm(t.eq)}</div>`}).join('')}
  <div class="act"><button class="btn" onclick="close_()">Fechar</button></div>`)}
/* kits */
let K=null;
/* montar o kit (2026-12-18): busca em Equipamentos, quantidade antes de adicionar, aviso de repetida, copiar de outro.
   K.l = peças em edição; K.base = como estava ao abrir; K.ren = nomes corrigidos */
const kitCopia=n=>(kitOf(n)||[]).map(x=>[x[0],x[1]]);
const kitEq=()=>EQ[K.i].n,kitMud=()=>K?mudancas(K.base,K.l):[];
const kitServe=p=>tpMapa().get(p)?.serve||TPV.serve,kitAces=p=>tpMapa().get(p)?.tp[0]=='acessorio';
const kitConta=(p,q)=>contaPeca(p,q,kitEq(),EQ,kitOf,n=>foraDoEstoque(S,n));
const semKit=()=>{const M=tpMapa();return EQ.filter(e=>!e.sk&&!(kitOf(e.n)||[]).length&&M.get(e.n)?.tp[0]!='acessorio').map(e=>({e,s:kitSug(e.n,[]).length})).sort((a,b)=>b.s-a.s||a.e.n.localeCompare(b.e.n,'pt')).map(x=>x.e)};
function kitSug(n,l){const tem=new Set(l.map(a=>a[0]));return EQ.filter(e=>e.n!=n&&!tem.has(e.n)&&kitAces(e.n)&&kitServe(e.n).has(n))}
function kitDlg(i,msg){const e=EQ[i];if(!e)return;
  if(!canCad()){const k=kitOf(e.n)||[];dlg(`<h2>Acessórios e kit</h2><div class="sub">${esc(e.n)} · peças que acompanham cada unidade</div>${k.map(a=>`<div class="row"><div class="m"><b>${esc(a[0])}</b></div><span>${a[1]}×</span></div>`).join('')||'<div class="empty">Nenhuma peça cadastrada ainda.</div>'}<div class="sub">Só Estoque e Gestão mudam o kit.</div><div class="act"><button class="btn" onclick="eqDlg(${i})">Voltar</button></div>`);return}
  // fechou sem salvar: volta o que estava montando
  const volta=!msg&&K&&K.i==i&&kitMud().length;
  if(!volta)K={i,l:kitCopia(e.n),base:kitCopia(e.n),ren:{},q:'',modo:'',src:'',cp:[],troca:-1,rep:'',desf:null,novaP:'',mais:false};
  K.msg=msg||(volta?'Você parou no meio deste kit. Nada foi perdido.':'');K.volta=!!volta;kitR()}
function kitDescarta(){const i=K.i;K=null;kitDlg(i)}
function kitR(){const e=EQ[K.i];
  dlg(`<div class="kd"><h2>Acessórios e kit</h2><div class="sub"><b>${esc(e.n)}</b> · ${e.q} no estoque · as quantidades são por unidade</div>${K.msg?`<div class="kdm" role="status"><span>${esc(K.msg)}</span>${K.volta?'<button class="btn s" onclick="kitDescarta()">Começar de novo</button>':''}</div>`:''}
  <div class="kdg${K.l.length?' tem':''}"><section><div id="kdt"></div><label for="kdq">Procurar peça</label><div class="kdb"><input id="kdq" type="search" autocomplete="off" placeholder="Ex.: 2 garra, cabo ac, case" value="${esc(K.q)}" oninput="kitBusca(this.value)" onkeydown="if(event.key=='Enter'){event.preventDefault();kitEnter()}"><button class="btn" onclick="kitModo('copia')">Copiar de outro</button></div><div id="kdr"></div></section><section id="kdk"></section></div></div>`);kitPinta()}
function kitPinta(){const d=$('#kdr');if(!d||!K)return;const a=document.activeElement,f=a&&a.dataset&&a.dataset.kf;
  // o nome que está sendo digitado na peça nova não se perde ao mexer no kit
  if(!(K.modo=='nova'&&$('#kdn')))d.innerHTML=K.modo=='copia'?kitCopiaHtml():K.modo=='nova'?kitNovaHtml():kitRes();$('#kdk').innerHTML=kitLista();
  $('#kdt').innerHTML=K.troca>=0?`<div class="kdm"><span>Escolha a peça certa para <b>${esc(K.l[K.troca][0])}</b></span><button class="btn s" onclick="kitTroca(-1)">Voltar</button></div>`:'';K.novaP='';
  if(f){const b=[...document.querySelectorAll('#dlg [data-kf]')].find(x=>x.dataset.kf==f&&!x.disabled);if(b)b.focus({preventScroll:true})}}
// no celular o foco na busca abriria o teclado por cima da lista
function kitFoco(){const q=$('#kdq');if(q&&matchMedia('(hover:hover)').matches){q.focus({preventScroll:true});q.select()}}
function kitBusca(v){K.q=v;K.modo='';K.rep='';$('#kdr').innerHTML=kitRes()}
const kitAcha=t=>acharPecas(t,EQ,{eq:kitEq(),serve:p=>kitServe(p).has(kitEq()),acessorio:kitAces});
function kitEnter(){const l=lerPeca(K.q),e=l.t&&!K.modo&&kitAcha(l.t)[0];if(e)kitPoe(e.n)}
function kitPeca(e,t,n){const ja=K.troca<0&&K.l.find(a=>a[0]==e.n),rep=ja&&K.rep==e.n,c=kitConta(e.n,n),ac=kitAces(e.n);
  return `<div class="kdp${rep?' rep':''}"><div><b>${destacar(e.n,t,esc)}</b><div class="sub">${[ac?tpDe(e).esp:'É um equipamento, não um acessório',ac&&kitServe(e.n).has(kitEq())?'serve neste equipamento':''].filter(Boolean).map(esc).join(' · ')}</div>
    <div class="kdc"><span class="chip n">${c.total} no total</span><span class="sub">${c.outros?`outros kits usam ${c.outros}, sobram ${c.sobra}`:'nenhum outro kit usa'} · este precisa de ${c.precisa}${c.falta?` · <b class="ft">faltam ${c.falta}</b>`:''}</span></div></div>
    ${ja?'<span class="chip ok">Já está no kit</span>':''}${rep?`<div class="kda" role="alert"><p><b>Esta peça já está neste kit, com ${ja[1]} por unidade.</b> Nada foi adicionado.</p><div class="steps"><button class="btn s" data-kf="soma" onclick="kitSoma(${jsv(e.n)},${n})">Aumentar para ${ja[1]+n}</button><button class="btn s" onclick="kitDeixa()">Deixar como está</button></div></div>`
    :`<button class="btn s${ja?'':' p'}" data-kf="p${esc(e.n)}" aria-label="${K.troca>=0?'Usar':'Adicionar'} ${esc(e.n)}" onclick="kitPoe(${jsv(e.n)})">${K.troca>=0?'Usar esta':n>1?'Adicionar '+n:'Adicionar'}</button>`}</div>`}
function kitRes(){const l=lerPeca(K.q),n=kitEq();
  if(!l.t){const s=K.troca<0?kitSug(n,K.l):[],V=K.mais?s:s.slice(0,4);
    return s.length?`<div class="ach"><h3>Sugestões para este equipamento</h3><button class="btn s" onclick="kitTodas()">Adicionar ${s.length==1?'a sugestão':'as '+s.length}</button></div><div class="sub">O nome da peça cita este equipamento. Confira antes de adicionar.</div>${V.map(e=>kitPeca(e,'',1)).join('')}${s.length>V.length?`<button class="btn s" onclick="K.mais=true;kitPinta()">Ver mais ${s.length-V.length}</button>`:''}`
      :`<div class="sub kdv">${K.troca>=0?'Digite parte do nome da peça certa.':'Digite parte do nome da peça. Para colocar mais de uma por unidade, escreva o número antes: <b>2 garra</b>.'}</div>`}
  const L=kitAcha(l.t),V=L.slice(0,8);
  return (V.length?`<div class="sub">${l.n>1?`Quantidade: <b>${l.n} por unidade</b>. `:''}Enter ${K.troca>=0?'usa':'adiciona'} a primeira.</div>${V.map(e=>kitPeca(e,l.t,l.n)).join('')}${L.length>V.length?`<div class="sub kdv">Mostrando 8 de ${L.length}. Escreva mais uma palavra para chegar na certa.</div>`:''}`
    :`<div class="kdv"><b>Nenhuma peça parecida com “${esc(l.t)}”.</b></div>`)+`<div class="kdn"><span class="sub">Não existe em Equipamentos?</span><button class="btn s" onclick="kitModo('nova')">Cadastrar “${esc(l.t)}”</button></div>`}
function kitPoe(p){if(K.troca>=0){kitTrocar(p);return}
  if(K.l.some(a=>a[0]==p)){K.rep=p;kitPinta();return}
  K.rep='';K.l.push([p,lerPeca(K.q).n]);K.novaP=p;K.desf=null;kitPinta();kitFoco()}
function kitSoma(p,n){const a=K.l.find(x=>x[0]==p);if(a)a[1]+=n;K.rep='';K.novaP=p;kitPinta();kitFoco()}
function kitDeixa(){K.rep='';kitPinta();kitFoco()}
function kitTodas(){kitSug(kitEq(),K.l).forEach(e=>K.l.push([e.n,1]));kitPinta()}
function kitLista(){const pr=problemas(K.l,kitEq(),EQ),np=pr.filter(Boolean).length,m=kitMud(),prox=semKit().some(e=>e.n!=kitEq()),RX=S.ex.filter(x=>ANTES_SAIDA.includes(x.phase)&&x.items.some(t=>t.eq==kitEq()));
  return `<div class="ach"><h3>Neste kit (${K.l.length})</h3>${np?`<span class="chip bad">${np} a corrigir</span>`:''}</div>${K.desf?`<div class="kdm"><span>${esc(K.desf.a[0])} saiu do kit</span><button class="btn s" onclick="kitVolta()">Desfazer</button></div>`:''}
  ${K.l.map((a,j)=>{const e=pr[j],c=e?null:kitConta(a[0],a[1]),x=esc(a[0]);
    return `<div class="kdl${K.troca==j?' sel':''}${K.novaP==a[0]?' ent':''}"><div class="nm"><b>${x}</b>${e?`<div class="av">${e=='fora'?'Este nome não existe em Equipamentos':e=='rep'?'Peça repetida neste kit':'É o próprio equipamento'}</div>`:`<div class="sub">Precisa de ${c.precisa}${c.outros?' aqui e '+c.outros+' em outros kits':''} · ${c.total} no total${c.falta?` · <b class="ft">faltam ${c.falta}</b>`:''}</div>`}</div>
    ${e=='fora'?`<button class="btn s" data-kf="c${j}" onclick="kitTroca(${j})">Escolher a certa</button>`:e=='rep'?`<button class="btn s" data-kf="c${j}" onclick="kitJunta(${j})">Juntar em uma</button>`:e?'<span></span>':`<div class="kdq"><button data-kf="-${j}" onclick="kitQtd(${j},-1)" aria-label="Menos ${x}" ${a[1]<2?'disabled':''}>−</button><span aria-label="${a[1]} por unidade">${a[1]}</span><button data-kf="+${j}" onclick="kitQtd(${j},1)" aria-label="Mais ${x}">+</button></div>`}
    <button class="kdx" data-kf="x${j}" onclick="kitTira(${j})" aria-label="Tirar ${x} do kit">✕</button></div>`}).join('')||'<div class="empty">Nenhuma peça ainda. O que você adicionar aparece aqui.</div>'}
  ${m.length?`<details class="kdd" ${K.ab?'open':''} ontoggle="K.ab=this.open"><summary>O que muda ao salvar (${m.length})</summary>${m.map(x=>`<div><span class="chip ${x[0]=='Sai'?'bad':x[0]=='Muda'?'wr':'ok'}">${x[0]}</span> ${esc(x[1])}</div>`).join('')}</details>`:''}
  ${RX.length&&m.length?`<div class="sub">Está ${RX.length==1?'na RM':'nas RMs'} ${esc(RX.map(x=>x.rm).join(', '))}, antes da saída. O que já foi conferido lá continua marcado, e peça nova aparece para conferir.</div>`:''}${np?'<div class="av">Corrija o que está marcado para poder salvar.</div>':''}
  <div class="act"><button class="btn" onclick="eqDlg(${K.i})">Voltar</button><button class="btn${prox?'':' p'}" data-kf="ok" onclick="kitSave()" ${m.length&&!np?'':'disabled'}>Salvar</button>${prox?`<button class="btn p" data-kf="px" onclick="kitSave(true)" ${m.length&&!np?'':'disabled'}>Salvar e ir para o próximo sem kit</button>`:''}</div>`}
function kitQtd(j,d){const a=K.l[j];if(!a)return;a[1]=Math.min(999,Math.max(1,a[1]+d));kitPinta()}
function kitTira(j){const a=K.l.splice(j,1)[0];if(!a)return;K.desf={a,j};K.troca=-1;K.rep='';kitPinta()}
function kitVolta(){const d=K.desf;K.desf=null;if(d)K.l.splice(d.j,0,d.a);kitPinta()}
function kitJunta(j){const a=K.l.splice(j,1)[0],b=K.l.find(x=>x[0]==a[0]);if(b)b[1]=Math.max(a[1],b[1]);K.troca=-1;K.desf=null;kitPinta()}
function kitTroca(j){K.troca=j;K.modo='';K.rep='';K.desf=null;K.q=j<0?'':K.l[j][0].split(' ').slice(0,2).join(' ').toLowerCase();$('#kdq').value=K.q;kitPinta();if(j>=0){$('#kdt').scrollIntoView({block:'nearest'});kitFoco()}}
function kitTrocar(p){const a=K.l[K.troca];if(K.l.some(x=>x[0]==p))K.l.splice(K.troca,1);else{K.ren[a[0]]=p;a[0]=p}K.novaP=p;kitTroca(-1)}
function kitModo(m){K.modo=m;K.src='';K.troca=m=='copia'?-1:K.troca;K.rep='';kitPinta();if(m=='nova'){kitNovaVe();$('#kdn').focus()}}
/* copiar de outro kit */
function kitCopiaHtml(){const n=kitEq(),v=(t,c)=>`<div class="ach"><h3>${t}</h3><button class="btn s" onclick="${c}">Voltar</button></div>`;
  if(!K.src){const P=new Set(nz(n).split(/[^a-z0-9]+/).filter(w=>w.length>2)),pt=x=>nz(x).split(/[^a-z0-9]+/).filter(w=>P.has(w)).length,L=EQ.filter(e=>e.n!=n&&(kitOf(e.n)||[]).length).map(e=>({n:e.n,p:pt(e.n)})).sort((a,b)=>b.p-a.p||a.n.localeCompare(b.n,'pt'));
    return v('Copiar o kit de qual equipamento?',"kitModo('')")+`<div class="kdo">${L.map(x=>`<div class="kdp"><div><b>${esc(x.n)}</b><div class="sub">${kitOf(x.n).length} ${kitOf(x.n).length==1?'peça':'peças'}${x.p?' · nome parecido':''}</div></div><button class="btn s" data-kf="o${esc(x.n)}" onclick="kitSrc(${jsv(x.n)})">Ver peças</button></div>`).join('')||'<div class="empty">Nenhum outro kit ainda.</div>'}</div>`}
  const L=kitOf(K.src)||[],C=copiaveis(L,n,K.l,EQ,kitServe);
  return v('Peças de '+esc(K.src),"kitModo('copia')")+`<div class="sub">Só entram as marcadas. As que são próprias do outro equipamento vêm desmarcadas.</div>${L.map((a,j)=>`<label class="kdk"><input type="checkbox" data-kf="k${j}" ${K.cp.includes(j)?'checked':''} ${C[j]=='ja'||C[j]=='fora'?'disabled':''} onchange="kitMarca(${j},this.checked)"><span><b>${a[1]}× ${esc(a[0])}</b><span class="sub">${{ja:'Já está no kit',fora:'Não existe em Equipamentos',propria:'Própria de '+esc(K.src),sim:'Serve em mais de um equipamento'}[C[j]]}</span></span></label>`).join('')}<button class="btn p" onclick="kitCopiaOk()" ${K.cp.length?'':'disabled'}>Adicionar ${K.cp.length} ${K.cp.length==1?'peça':'peças'}</button>`}
function kitSrc(n){K.src=n;const L=kitOf(n)||[],C=copiaveis(L,kitEq(),K.l,EQ,kitServe),vi=new Set();K.cp=L.map((_,j)=>j).filter(j=>C[j]=='sim'&&!vi.has(L[j][0])&&vi.add(L[j][0]));kitPinta()}
function kitMarca(j,on){K.cp=on?[...K.cp,j].sort((a,b)=>a-b):K.cp.filter(x=>x!=j);kitPinta()}
function kitCopiaOk(){const L=kitOf(K.src)||[];K.cp.forEach(j=>{const a=L[j];if(a&&!K.l.some(x=>x[0]==a[0]))K.l.push([a[0],a[1]])});K.modo='';K.src='';K.q='';$('#kdq').value='';kitPinta()}
/* peça que ainda não existe em Equipamentos */
function kitNovaHtml(){const l=lerPeca(K.q);return `<div class="ach"><h3>Cadastrar peça nova</h3><button class="btn s" onclick="kitModo('')">Voltar</button></div><div class="sub">Ela entra em Equipamentos agora e já vem para este kit.</div><label for="kdn">Nome</label><input id="kdn" autocomplete="off" value="${esc(l.t.toUpperCase())}" oninput="kitNovaVe()"><div id="kdj" class="av" role="status"></div><div id="kdqt"><label for="kdnq">Quantas existem no estoque?</label><input id="kdnq" type="number" min="0" step="1"></div><button class="btn p" id="kdno" onclick="kitNovaOk()">Cadastrar e adicionar</button>`}
function kitNovaVe(){const r=eqRepetido(eqNomeLimpo($('#kdn').value),-1);$('#kdj').textContent=r?'Já existe em Equipamentos: '+r.n+', '+r.q+' no total. Vamos usar a que já existe.':'';$('#kdqt').hidden=!!r;$('#kdno').textContent=r?'Usar a que já existe':'Cadastrar e adicionar'}
function kitNovaOk(){if(!canCad())return;const n=eqNomeLimpo($('#kdn').value);if(!n){say('Informe o nome da peça');return}
  const r=eqRepetido(n,-1);if(r){if(r.n==kitEq()){say('Este é o próprio equipamento');return}K.modo='';kitPoe(r.n);return}
  const q=eqQtdOk($('#kdnq').value);if(q==null){say('Informe quantas existem: um número inteiro, zero ou mais');return}
  EQ.push({n,p:'',t:'Acessório',tp:['acessorio'],q,ft:false});TPC=null;ev(n,'Equipamento criado ao montar o kit de '+kitEq());save();render();
  K.modo='';kitPoe(n);K.q='';$('#kdq').value='';kitPinta();say('Peça cadastrada')}
// a RM que já usa o kit não perde o que foi conferido (domain/kits.js)
function kitAplica(n,novo,ren){const e=EQ.find(x=>x.n==n);if(e)fixaKits(S.ex,e,kitOf(n),novo,ren);S.kitx[n]=novo}
function kitNomeRM(de,para){let k=0;EQ.forEach(e=>{if(e.kv&&e.kv.l.some(L=>L.some(a=>a[0]==de))){e.kv={l:e.kv.l.map(L=>L.map(a=>[a[0]==de?para:a[0],a[1]])),m:e.kv.m};k++}});return k}
function kitSave(prox){if(!canCad()||!K)return;const e=EQ[K.i],n=e.n,novo=K.l.map(a=>[a[0],a[1]]);
  if(problemas(novo,n,EQ).some(Boolean)){kitPinta();say('Corrija o que está marcado para poder salvar');return}
  const agora=kitCopia(n);if(JSON.stringify(agora)!=JSON.stringify(K.base)){K.base=agora;kitPinta();say('Este kit mudou em outro aparelho. Confira o que muda e salve de novo');return}
  const m=kitMud();if(!m.length)return;
  kitAplica(n,novo,K.ren);S.fk.forEach(f=>{if(f.eq==n&&Object.hasOwn(K.ren,f.name))f.name=K.ren[f.name]});if(novo.length)delete e.sk;
  const tx=m.map(x=>x[0].toLowerCase()+' '+x[1]).join('; ');ev(n,'Composição do kit atualizada: '+(tx.length>280?tx.slice(0,277)+'…':tx));
  const i=K.i;K=null;save();render();const p=prox===true&&semKit().find(x=>x.n!=n);
  if(p){kitDlg(EQ.indexOf(p),'Kit de '+n+' salvo. Próximo: '+p.n);$('#dlg').scrollTop=0;kitFoco()}else eqDlg(i);say('Kit salvo')}
/* Equipamentos → Acessórios → sem kit */
function skLista(){const q=ACQ.trim(),L=semKit().filter(e=>!q||smart(q,e.n)),N=EQ.filter(e=>e.sk&&!(kitOf(e.n)||[]).length),i=e=>EQ.indexOf(e);
  return `<div class="ach"><h3>Equipamentos sem kit <span class="sub">(${L.length})</span></h3></div>${L.map(e=>{const s=kitSug(e.n,[]).length;return `<div class="acr"><div class="acx"><div class="act1"><button class="lk" onclick="eqDlg(${i(e)})">${esc(e.n)}</button><span class="sub">${e.q} no estoque${s?` · ${s} ${s==1?'sugestão pronta':'sugestões prontas'}`:''}</span></div>${canCad()?`<div class="steps"><button class="btn s p" onclick="kitDlg(${i(e)})">Montar kit</button><button class="btn s" onclick="skMarca(${jsv(e.n)},true)">Não usa acessórios</button></div>`:''}</div></div>`}).join('')||`<div class="empty">${q?'Nada encontrado nesta lista.':'Todos os equipamentos têm kit.'}</div>`}
  ${N.length?`<details class="kdd"><summary>Não usam acessórios (${N.length})</summary>${N.map(e=>`<div class="kdp"><div>${esc(e.n)}</div>${canCad()?`<button class="btn s" onclick="skMarca(${jsv(e.n)},false)">Voltar para a lista</button>`:''}</div>`).join('')}</details>`:''}`}
function skMarca(n,on){const e=EQ.find(x=>x.n==n);if(!e||!canCad())return;if(on)e.sk=true;else delete e.sk;ev(n,on?'Marcado: não usa acessórios':'Voltou para a lista de equipamentos sem kit');save();render()}
/* unidades e QR */
function eqExtra(i){const n=EQ[i].n,k=kitOf(n),u=isMode(n),L=units(n);
  return `<div class="steps" style="margin-top:12px"><button class="btn s" onclick="kitDlg(${i})">Acessórios e kit${k?' ('+k.length+')':''}</button><button class="btn s" onclick="modeSet(${i})">Rastreio: ${u?'por unidade':'por quantidade'}</button></div>`+
  (u?`<label style="color:var(--ink)">Unidades (${L.length} de ${EQ[i].q})</label>`+L.map(x=>{const c=sem(x);return `<div class="row c" onclick="unitDlg(${jsv(x.id)})"><div class="m"><b>${esc(x.sn)||'Série pendente'}</b><span>${c[1]}</span></div><span class="chip ${c[0]}">●</span></div>`}).join('')+`<div class="steps">${L.length<EQ[i].q?`<button class="btn s" onclick="unitGen(${i})">Criar as ${EQ[i].q-L.length} restantes</button>`:''}<button class="btn s" onclick="unitAdd(${i})">Adicionar unidade</button></div>`:'')}
function modeSet(i){const n=EQ[i].n;S.mode[n]=isMode(n)?'q':'u';ev(n,'Rastreio: '+(isMode(n)?'por unidade':'por quantidade'));save();eqDlg(i)}
function unitGen(i){const e=EQ[i];S.units[e.n]=S.units[e.n]||[];const L=S.units[e.n];while(L.length<e.q)L.push({id:mkId(),sn:'',st:'ok',ts:Date.now(),hist:[]});ev(e.n,'Unidades criadas');save();eqDlg(i)}
function unitAdd(i){const n=EQ[i].n;S.units[n]=S.units[n]||[];S.units[n].push({id:mkId(),sn:'',st:'ok',ts:Date.now(),hist:[]});save();eqDlg(i)}
function unitDlg(uid){const f=findU(uid);if(!f)return;const u=f.u,c=sem(u),bz=busy(uid),bos=S.bo.filter(b=>b.unit==uid),ix=EQ.findIndex(e=>e.n==f.eq);
  const add=cur.scanEx&&view=='exd'&&EX(cx)&&['SEPARACAO','CONFERINDO_SAIDA'].includes(EX(cx).phase);
  dlg(`<h2>${nm(f.eq)}</h2><div class="steps"><span class="chip ${c[0]}" style="font-size:14px;padding:6px 14px">${c[1]}</span>${bz?`<span class="chip wr">Em RM ${esc(bz.rm)}</span>`:''}</div>
  <label>Número de série</label><input id="us" value="${esc(u.sn||'')}"><div class="sub" style="margin-top:6px">ID do QR: ${esc(u.id)}</div>
  ${bos.length?`<label>Ocorrências</label>${bos.map(b=>`<div class="sub">${b.st} · ${esc(b.desc)}</div>`).join('')}`:''}
  <label>Histórico</label><div class="tl">${(u.hist||[]).slice(0,6).map(h=>`<div>${hm(h.ts)} · ${esc(h.txt)} · ${esc(h.by)}</div>`).join('')||'<div>Sem registros</div>'}</div>
  <div class="act"><button class="btn" onclick="close_()">Fechar</button><button class="btn" onclick="qrDlg(${jsv(uid)})">QR</button><button class="btn" onclick="boNew(${ix},${jsv(uid)})">Abrir ocorrência</button>
  ${u.st=='quar'?`<button class="btn p" onclick="unitRelease(${jsv(uid)})">Confirmar conferência</button>`:`<button class="btn" onclick="unitLeve(${jsv(uid)})">${u.st=='leve'?'Remover avaria leve':'Marcar avaria leve'}</button>`}
  <button class="btn" onclick="unitSave(${jsv(uid)})">Salvar série</button>${add?`<button class="btn p" onclick="unitToEx(${jsv(uid)})">Adicionar à RM ${esc(EX(cx).rm)}</button>`:''}</div>`)}
function unitSave(uid){const u=rawUnit(uid);u.sn=$('#us').value.trim();uev(u,'Série atualizada');save();say('Série salva')}
function unitRelease(uid){const u=rawUnit(uid),c=sem(u);if(u.st=='quar'&&c[1]!='Aguardando conferência'){say('Há ocorrência ou manutenção aberta');return}u.st='ok';uev(u,'Conferência confirmada');ev(findU(uid).eq,'Unidade liberada após conferência');save();close_();render();say('Unidade liberada')}
function unitLeve(uid){const u=rawUnit(uid);u.st=u.st=='leve'?'ok':'leve';uev(u,u.st=='leve'?'Avaria leve registrada':'Avaria leve removida');save();unitDlg(uid)}
function unitToEx(uid){const x=EX(cx),f=findU(uid),c=sem(f.u),bz=busy(uid);
  if(c[0]=='bad'){say('Bloqueada: '+c[1]);return}if(bz){say('Já está na RM '+bz.rm);return}
  x.items.push({id:Date.now(),eq:f.eq,qty:1,unit:uid,es:'',er:'',os_o:'',or_o:''});uev(f.u,'Separada para RM '+x.rm);ev(f.eq,'Unidade separada para RM '+x.rm);save();close_();render();say(c[0]=='wr'?'Adicionada · avaria leve: confira e fotografe':'Adicionada à RM')}
async function qrDlg(uid){const f=findU(uid);if(!f)return;let img='';try{await lib(QRL);const q=qrcode(0,'M');q.addData(uid);q.make();img=q.createDataURL(6,2)}catch(e){}
  dlg(`<div style="text-align:center"><h2>${esc(f.eq)}</h2>${img?`<img src="${img}" alt="QR" style="width:220px;height:220px;image-rendering:pixelated">`:'<div class="empty">Não foi possível gerar a imagem agora. O código é:</div>'}<div style="font-weight:800;font-size:18px;letter-spacing:.06em">${esc(uid)}</div><div class="sub">Série ${esc(f.u.sn)||'pendente'}</div></div><div class="act noprint"><button class="btn" onclick="eqDlg(${EQ.findIndex(e=>e.n==f.eq)})">Voltar</button><button class="btn p" onclick="printLbl()">Imprimir etiqueta</button></div>`)}
function printLbl(){document.body.classList.add('pl');window.print();setTimeout(()=>document.body.classList.remove('pl'),600)}
let CAM=null,CAMON=false;
function stopCam(){CAMON=false;if(CAM){CAM.getTracks().forEach(t=>t.stop());CAM=null}}
$('#dlg').addEventListener('close',stopCam);
async function scanDlg(ex){cur={scanEx:!!ex};dlg(`<h2>Escanear QR</h2><video id="sv" playsinline muted style="width:100%;border-radius:14px;background:#000;max-height:300px"></video><div class="sub" id="ss">Aponte a câmera para a etiqueta</div><label>Ou digite o código ou a série</label><div class="cin"><input id="sc" onkeydown="if(event.key=='Enter')scanGo($('#sc').value)"><button class="btn p" onclick="scanGo($('#sc').value)">Buscar</button></div><div class="act"><button class="btn" onclick="close_()">Fechar</button></div>`);
  try{CAM=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});const v=$('#sv');if(!v){stopCam();return}v.srcObject=CAM;await v.play();CAMON=true;
    let det=null;if('BarcodeDetector' in window)det=new BarcodeDetector({formats:['qr_code']});else await lib(JQL);
    const cv=document.createElement('canvas'),c2=cv.getContext('2d',{willReadFrequently:true});
    (async function loop(){if(!CAMON)return;try{let code='';if(det){const r=await det.detect(v);if(r[0])code=r[0].rawValue}else if(v.videoWidth){cv.width=v.videoWidth;cv.height=v.videoHeight;c2.drawImage(v,0,0);const d=c2.getImageData(0,0,cv.width,cv.height),r=jsQR(d.data,d.width,d.height);if(r)code=r.data}
      if(code){scanGo(code);return}}catch(e){}setTimeout(loop,250)})()
  }catch(e){const s=$('#ss');if(s)s.textContent='Câmera indisponível. Digite o código abaixo.'}}
function scanGo(c){c=String(c||'').trim();if(!c)return;let f=findU(c);if(!f){for(const n in S.units){const u=S.units[n].find(x=>x.sn&&x.sn.toLowerCase()==c.toLowerCase());if(u){f={u,eq:n};break}}}
  if(!f){say('Código não encontrado');return}const se=cur.scanEx;stopCam();cur={scanEx:se};unitDlg(f.u.id)}
function quarDlg(){const L=quarAll();dlg(`<h2>Aguardando conferência</h2>${L.map(q=>`<div class="row c" onclick="unitDlg(${jsv(q.u.id)})"><div class="m"><b>${nm(q.eq)}</b><span>Série ${esc(q.u.sn)||'pendente'}</span></div><span class="chip bad">Conferir</span></div>`).join('')||'<div class="empty">Nada pendente.</div>'}<div class="act"><button class="btn" onclick="close_()">Fechar</button></div>`)}
/* expedição: itens por unidade, kit e foto obrigatória */
function itemAdd(){const x=EX(cx);dlg(`<h2>Adicionar item</h2><label>Equipamento</label><select id="ie" onchange="itemSel()">${EQ.map(e=>`<option value="${esc(e.n)}">${esc(e.n)}${kitOf(e.n)?' · KIT':''} (${Math.max(0,use(e.n,x.sp||td(),x.rp||x.sp||td()).free)} disp.)</option>`).join('')}</select><div id="iu"></div><div id="iqw"><label>Quantidade</label><input id="iq" type="number" min="1" value="1"></div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="itemSave()">Adicionar</button></div>`);itemSel()}
function itemSel(){const n=$('#ie').value,u=isMode(n),L=units(n);$('#iqw').hidden=u;
  $('#iu').innerHTML=u?`<label>Unidade</label><select id="iun">${L.map(x=>{const c=sem(x),b=busy(x.id);return `<option value="${x.id}" ${c[0]=='bad'||b?'disabled':''}>${esc(x.sn)||'Série pendente'} · ${b?'em RM '+esc(b.rm):c[1]}</option>`}).join('')||'<option value="">Sem unidades cadastradas</option>'}</select>`:''}
function itemSave(){const x=EX(cx),n=$('#ie').value;
  if(isMode(n)){const uid=$('#iun')&&$('#iun').value;if(!uid){say('Escolha uma unidade liberada');return}const f=findU(uid),c=sem(f.u);if(c[0]=='bad'||busy(uid)){say('Unidade indisponível');return}
    x.items.push({id:Date.now(),eq:n,qty:1,unit:uid,es:'',er:'',os_o:'',or_o:''});uev(f.u,'Separada para RM '+x.rm);ev(n,'Unidade separada para RM '+x.rm);save();close_();render();say('Item adicionado');return}
  const q=Math.max(1,+$('#iq').value||1),d=livreTrava(n,x.sp||td(),x.rp||x.sp||td());if(q>d){say('Só há '+Math.max(0,d)+' disponível de '+n);return}
  x.items.push({id:Date.now(),eq:n,qty:q,es:'',er:'',os_o:'',or_o:''});ev(n,q+' un separada(s) para RM '+x.rm);save();close_();render();say('Item adicionado')}
function itemDlg(id){cur={item:id};const x=EX(cx),t=x&&x.items.find(i=>i.id==id);if(!t)return;
  const out=['SEPARACAO','CONFERINDO_SAIDA'].includes(x.phase),k=out?'saida':'retorno',v=out?t.es:t.er,o=out?t.os_o:t.or_o,kit=kitOf(t.eq,t),ck=(out?t.ck_s:t.ck_r)||{},u=t.unit?rawUnit(t.unit):null;
  dlg(`<h2>${t.qty}× ${nm(t.eq)}</h2><div class="sub">${u?'Série '+(esc(u.sn)||'pendente'):'Patrimônio '+(esc(eqf(t.eq).p)||'—')} · ${out?'conferência de saída':'conferência de retorno'}</div>${!out&&(t.es||t.os_o)?`<div class="sub">Na saída: ${esc([t.es,t.os_o].filter(Boolean).join(' · '))}</div>`:''}
  ${fotosPorEtapa(x,t)}
  ${kit?`<label>Acessórios do kit</label>${kit.map((a,j)=>`<label class="row" style="margin:0;cursor:pointer;color:var(--ink);font-size:14px"><input type="checkbox" style="width:auto" ${ck[j]?'checked':''} onchange="ckSet(${jsv(id)},${jsv(out)},${j},this.checked)"> <span>${a[1]}× ${esc(a[0])}</span></label>`).join('')}`:''}
  <label>Estado</label><select id="st">${['','OK','Avaria','Falta peça'].map(s=>`<option ${s==v?'selected':''} value="${s}">${s||'Selecione'}</option>`).join('')}</select>
  <label>Observação</label><textarea id="ob">${esc(o)}</textarea>
  <label>Fotos (${k})${u?' · obrigatória':''}</label><input type="file" accept="image/*" capture="environment" onchange="addPhoto(${jsv(id)},${jsv(k)},this)">
  <div class="act"><button class="btn" onclick="close_()">Fechar</button><button class="btn p" onclick="itemOk(${jsv(id)},${jsv(out)})">Salvar conferência</button></div>`)}
function ckSet(id,out,j,v){const t=EX(cx).items.find(i=>i.id==id),key=out?'ck_s':'ck_r';t[key]=t[key]||{};t[key][j]=v}
function itemOk(id,out){const x=EX(cx),t=x.items.find(i=>i.id==id),s=$('#st').value,o=$('#ob').value.trim(),k=out?'saida':'retorno',kit=kitOf(t.eq,t),ck=(out?t.ck_s:t.ck_r)||{};
  if(!out&&noOut(t)){say('Item cancelado antes da saída: só consulta, não entra no retorno');return}
  if(s=='OK'&&kit&&kit.some((_,j)=>!ck[j])){say('Confira todos os acessórios ou marque Falta peça');return}
  if(t.unit&&s&&!P.some(p=>p.item==id&&p.ex==x.id&&p.kind==k)){say('Tire ao menos 1 foto desta conferência');return}
  if(out){t.es=s;t.os_o=o}else{t.er=s;t.or_o=o}
  ev(t.eq,(out?'Saída':'Retorno')+' conferido: '+(s||'pendente')+(o?' · '+o:'')+' (RM '+x.rm+')');save();close_();render();say('Conferência salva')}
async function addPh(inp,ex,item,kind,done){const f=inp.files[0];if(!f)return;say('Enviando foto…');const d=await shrink(f,720,.6),o={ex,item,kind,d,by:me(),ts:Date.now()};
  if(PDB){try{await PDB.add(o)}catch(e){say('Falha ao enviar foto');return}}else{try{localStorage.setItem(KEY+'p',JSON.stringify(P.concat([o])))}catch(e){}}
  P.unshift(o);say('Foto salva');if(done)done()}
function addPhoto(id,k,inp){const x=EX(cx),t=x.items.find(i=>i.id==id);addPh(inp,cx,id,k,()=>{ev(t.eq,'Foto de '+k+' adicionada (RM '+x.rm+')');save();render();itemDlg(id)})}
function retItem(x,t){if(t.er=='Cancelado')return;const u=t.unit?rawUnit(t.unit):null;
  if(t.er!='OK')openBO({eq:t.eq,unit:t.unit,rm:x.rm,qty:t.qty,desc:t.er+(t.or_o?' · '+t.or_o:'')});
  else if(u){u.st='quar';u.ts=Date.now();uev(u,'Retornou da RM '+x.rm+' · aguardando conferência')}}
/* ocorrências (B.O.) */
function openBO(o){const id='BO-'+Date.now().toString(36)+Math.random().toString(36).slice(2,4),b={id,eq:o.eq,unit:o.unit||'',rm:o.rm||'',qty:o.qty||1,desc:o.desc||'',st:'Aberto',ts:Date.now(),by:me(),dev:false,hist:[{ts:Date.now(),st:'Aberto',by:me()}]};
  S.bo.unshift(b);S.mt.unshift({id:Date.now()+Math.floor(Math.random()*999),eq:o.eq,qty:o.qty||1,obs:o.desc||'',st:'Entrada',ent:td(),rm:o.rm||'',bo:id,unit:o.unit||''});
  const u=o.unit?rawUnit(o.unit):null;if(u){u.st='bo';uev(u,'Ocorrência aberta: '+(o.desc||''))}
  ev(o.eq,'Ocorrência aberta'+(o.rm?' (RM '+o.rm+')':''));postSys('Manutenção','Ocorrência aberta: '+o.eq+(o.desc?' · '+o.desc:''));postSys('Locação','Equipamento bloqueado: '+o.eq);return id}
function boNew(i,uid){dlg(`<h2>Nova ocorrência</h2><label>Equipamento</label><select id="bq" onchange="boSel()">${EQ.map((e,j)=>`<option value="${j}" ${j==i?'selected':''}>${esc(e.n)}</option>`).join('')}</select><div id="bu"></div><label>RM (opcional)</label><input id="br"><label>O que aconteceu?</label><textarea id="bdsc"></textarea><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="boGo()">Abrir ocorrência</button></div>`);cur.bu=uid||'';boSel()}
function boSel(){const n=EQ[+$('#bq').value].n;$('#bu').innerHTML=isMode(n)&&units(n).length?`<label>Unidade</label><select id="bun">${units(n).map(x=>`<option value="${x.id}" ${x.id==cur.bu?'selected':''}>${esc(x.sn)||'Série pendente'}</option>`).join('')}</select>`:''}
function boGo(){const n=EQ[+$('#bq').value].n,d=$('#bdsc').value.trim();if(!d){say('Descreva o que aconteceu');return}const id=openBO({eq:n,unit:$('#bun')?$('#bun').value:'',rm:$('#br').value.trim(),desc:d});save();boDlg(id);say('Ocorrência aberta')}
function boView(){const L=S.bo.filter(b=>(b.st!='Fechado')==(EXT=='a'));
  return `<div class="hd"><div><h1>Ocorrências</h1><div class="sub">B.O. digital: só fecha quando o equipamento volta completo</div></div><button class="btn p" onclick="boNew(0)">Nova ocorrência</button></div>
  <div class="tabs"><button class="${EXT=='a'?'on':''}" onclick="EXT='a';render()">Abertas</button><button class="${EXT=='e'?'on':''}" onclick="EXT='e';render()">Fechadas</button></div>
  <div class="card">${L.map(b=>`<div class="row c" onclick="boDlg(${jsv(b.id)})">${thumb(b.eq)}<div class="m"><b>${nm(b.eq)}</b><span>${esc(b.desc)||'—'}${b.rm?' · RM '+esc(b.rm):''} · ${dAgo(b.ts)} d</span></div><span class="chip ${b.st=='Fechado'?'ok':b.st=='Aberto'?'bad':'wr'}">${b.st}</span></div>`).join('')||'<div class="empty">Nenhuma ocorrência.</div>'}</div>`}
function boDlg(id){const b=S.bo.find(x=>x.id==id);if(!b)return;const i=BS.indexOf(b.st),nx=BS[i+1],ph=P.filter(p=>p.ex==b.id&&p.kind=='bo'),u=b.unit?rawUnit(b.unit):null;
  dlg(`<h2>${nm(b.eq)}</h2><div class="sub">${esc(b.desc)}${b.rm?' · RM '+esc(b.rm):''}${u?' · série '+(esc(u.sn)||'pendente'):''}</div>
  <div class="steps" style="margin-top:8px">${BS.map((s,k)=>`<span class="chip ${k==i?'etp':k<i?'ok':'n'}">${s}</span>`).join('')}</div>
  <label>Fotos</label><input type="file" accept="image/*" capture="environment" onchange="addPh(this,${jsv(b.id)},0,'bo',()=>boDlg(${jsv(b.id)}))"><div class="ph">${ph.map(p=>`<img src="${esc(urlSegura(p.d))}" alt="" onclick="window.open(this.src)">`).join('')}</div>
  <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" style="width:auto" ${b.dev?'checked':''} onchange="boDev(${jsv(b.id)},this.checked)"> Peças devolvidas e conferidas</label>
  <label>Histórico</label><div class="tl">${b.hist.map(h=>`<div>${hm(h.ts)} · ${h.st} · ${esc(h.by)}</div>`).join('')}</div>
  <div class="act"><button class="btn" onclick="close_()">Fechar</button>${nx?`<button class="btn p" onclick="boSet(${jsv(b.id)},${jsv(nx)})">Avançar para ${nx}</button>`:''}</div>`)}
function boDev(id,v){S.bo.find(x=>x.id==id).dev=v;save()}
function boSet(id,st){const b=S.bo.find(x=>x.id==id),m=S.mt.find(x=>x.bo==id);
  if(st=='Conferido'&&!b.dev){say('Marque: peças devolvidas e conferidas');return}
  if(st=='Fechado'&&!isG()){say('Só a Gestão pode fechar a ocorrência');return}
  b.st=st;b.hist.unshift({ts:Date.now(),st,by:me()});
  if(m){if(st=='Em manutenção')m.st='Em reparo';else if(st=='Reparado'||st=='Conferido'||st=='Fechado')m.st='Concluído'}
  if(st=='Fechado'){const u=b.unit?rawUnit(b.unit):null;if(u){u.st='ok';uev(u,'Ocorrência fechada · liberada')}postSys('Locação','Liberado: '+b.eq+' (ocorrência fechada)')}
  else postSys('Manutenção','Ocorrência '+b.eq+': '+st);
  ev(b.eq,'Ocorrência: '+st);save();boDlg(id);render();say(st)}
function mtTabs(){return `<div class="tabs" style="margin-top:8px">${[['mt','Fila'],['bo','Ocorrências'],['ind','Indisponíveis'],['pro','Procurar'+(proN()?` (${proN()})`:'')]].map(t=>`<button class="${view==t[0]?'on':''}" onclick="go(${jsv(t[0])})">${t[1]}</button>`).join('')}</div>`}
/* compras */
const isC=()=>U&&(U.f=='Compras'||U.admin),isA=()=>U&&(U.f=='Diretoria'||U.admin);
const PN={'Solicitado':['Em análise','c'],'Em análise':['Aguardando aprovação','c'],'Aguardando aprovação':['Aprovado','a'],'Aprovado':['Cartão liberado','a'],'Cartão liberado':['Comprado','c'],'Comprado':['Recebido','*']};
const WHO={'Solicitado':'Compras','Em análise':'Compras','Aguardando aprovação':'Diretoria','Aprovado':'Diretoria','Cartão liberado':'Compras','Comprado':'Estoque'};
const canPo=p=>{const n=PN[p.st];return !!n&&(n[1]=='*'||(n[1]=='c'&&isC())||(n[1]=='a'&&isA()))};
let POT='a';
function poView(){const A=['Recebido','Recusado'],L=S.po.filter(p=>POT=='a'?!A.includes(p.st):POT=='p'?p.st=='Aguardando aprovação':A.includes(p.st));
  return `<div class="hd"><div><h1>Compras</h1><div class="sub">Pedidos de peças com etapa, prazo e responsável</div></div><button class="btn p" onclick="poNew()">Novo pedido</button></div>
  <div class="tabs"><button class="${POT=='a'?'on':''}" onclick="POT='a';render()">Abertos</button><button class="${POT=='p'?'on':''}" onclick="POT='p';render()">Para aprovar (${S.po.filter(p=>p.st=='Aguardando aprovação').length})</button><button class="${POT=='c'?'on':''}" onclick="POT='c';render()">Concluídos</button></div>
  <div class="card">${L.map(p=>{const u=urg(p.eq,p.hist[0].ts);return `<div class="row c" onclick="poDet(${jsv(p.id)})"><div class="m"><b>${esc(p.piece)} ×${p.qty}</b><span>${nm(p.eq)} · ${dAgo(p.hist[0].ts)} d nesta etapa${p.mot?' · '+esc(p.mot):''}${p.val?' · R$ '+esc(p.val):''}</span></div>${p.urg=='Alta'?'<span class="chip bad">Alta</span>':''}${!A.includes(p.st)?`<span class="chip ${u.lvl}">${LV[u.lvl]}</span>`:''}<span class="chip ${p.st=='Recebido'?'ok':p.st=='Recusado'?'bad':''}">${p.st}</span>${POT=='p'&&isA()?`<button class="btn s p" onclick="event.stopPropagation();poAct(${jsv(p.id)},'Aprovado')">Aprovar</button><button class="btn s" onclick="event.stopPropagation();poAct(${jsv(p.id)},'Recusado')">Recusar</button>`:''}</div>`}).join('')||'<div class="empty">Nada por aqui.</div>'}</div>`}
function poNew(i){dlg(`<h2>Novo pedido de compra</h2><label>Equipamento</label><select id="pe">${EQ.map((e,j)=>`<option value="${j}" ${j==i?'selected':''}>${esc(e.n)}</option>`).join('')}</select><div class="g3"><div><label>Peça ou item</label><input id="pp"></div><div><label>Quantidade</label><input id="pq" type="number" min="1" value="1"></div></div><label>Urgência</label><select id="pu">${UR.map(u=>`<option ${u=='Normal'?'selected':''}>${u}</option>`).join('')}</select><label>Descrição</label><textarea id="pd"></textarea><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="poGo()">Criar pedido</button></div>`)}
function poGo(){const pc=$('#pp').value.trim();if(!pc){say('Informe a peça ou o item');return}const e=EQ[+$('#pe').value],id='PO-'+Date.now().toString(36);
  S.po.unshift({id,eq:e.n,piece:pc,qty:Math.max(1,+$('#pq').value||1),urg:$('#pu').value,desc:$('#pd').value.trim(),st:'Solicitado',mot:'',val:'',by:me(),hist:[{ts:Date.now(),st:'Solicitado',by:me()}]});
  ev(e.n,'Pedido de compra: '+pc);postSys('Compras','Novo pedido: '+pc+' ×'+$('#pq').value+' · '+e.n+(['Alta','Urgente','Crítica'].includes($('#pu').value)?' · '+$('#pu').value.toUpperCase():''));save();poDet(id);say('Pedido criado')}
function poDet(id){const p=S.po.find(x=>x.id==id);if(!p)return;const n=PN[p.st],ph=P.filter(x=>x.ex==p.id&&x.kind=='po');
  dlg(`<h2>${esc(p.piece)} ×${p.qty}</h2><div class="sub">${nm(p.eq)} · pedido por ${esc(p.by)}${p.urg=='Alta'?' · urgência alta':''}</div>${p.desc?`<div class="sub" style="margin-top:6px">${esc(p.desc)}</div>`:''}
  <div class="steps" style="margin-top:8px">${PS.map(s=>`<span class="chip ${s==p.st?'etp':PS.indexOf(s)<PS.indexOf(p.st)?'ok':'n'}">${s}</span>`).join('')}${p.st=='Recusado'?'<span class="chip bad">Recusado</span>':''}</div>
  ${WHO[p.st]?`<div class="sub">Pendente com: ${WHO[p.st]}</div>`:''}${poOpen(p)?`<label>Urgência</label><select onchange="poUrg(${jsv(p.id)},this.value)">${UR.map(u=>`<option ${u==(p.urg||'Normal')?'selected':''}>${u}</option>`).join('')}</select><div class="sub">${poSla(p).txt}</div>`:''}
  <label>Fotos</label><input type="file" accept="image/*" capture="environment" onchange="addPh(this,${jsv(p.id)},0,'po',()=>poDet(${jsv(p.id)}))"><div class="ph">${ph.map(x=>`<img src="${esc(urlSegura(x.d))}" alt="" onclick="window.open(this.src)">`).join('')}</div>
  ${n&&canPo(p)?`<div class="g3"><div><label>Motivo de espera (opcional)</label><select id="pm"><option value="">—</option>${['Aguardando aprovação','Aguardando cartão','Sem fornecedor','Em cotação','Aguardando prazo do fornecedor'].map(m=>`<option ${m==p.mot?'selected':''}>${m}</option>`).join('')}</select></div><div><label>Valor estimado (R$)</label><input id="pv" value="${esc(p.val||'')}"></div></div>`:''}
  <label>Histórico</label><div class="tl">${p.hist.map(h=>`<div>${hm(h.ts)} · ${h.st}${h.mot?' ('+esc(h.mot)+')':''} · ${esc(h.by)}</div>`).join('')}</div>
  <div class="act"><button class="btn" onclick="close_()">Fechar</button>${p.st=='Aguardando aprovação'&&isA()?`<button class="btn" onclick="poAct(${jsv(p.id)},'Recusado')">Recusar</button>`:''}${n&&canPo(p)?`<button class="btn p" onclick="poAct(${jsv(p.id)},${jsv(n[0])})">Avançar para ${n[0]}</button>`:''}</div>${n&&!canPo(p)?`<div class="sub" style="text-align:right;margin-top:6px">Esta etapa é de ${WHO[p.st]||'outro setor'}.</div>`:''}`)}
function poAct(id,st){const p=S.po.find(x=>x.id==id),n=PN[p.st];
  if(st=='Recusado'){if(!isA()){say('Só a Gestão recusa');return}}else if(!n||n[0]!=st||!canPo(p)){say('Você não pode avançar esta etapa');return}
  const m=$('#pm')?$('#pm').value:'',v=$('#pv')?$('#pv').value.trim():'';if(v)p.val=v;p.mot=m;p.st=st;p.hist.unshift({ts:Date.now(),st,by:me(),mot:m});
  ev(p.eq,'Compra '+p.piece+': '+st);postSys('Compras',p.piece+' ×'+p.qty+' · '+st+(m?' ('+m+')':''));save();close_();render();say(st)}
/* relatório */
function repView(){const P0=pend(),bo=S.bo.filter(b=>b.st!='Fechado'),po=S.po.filter(p=>!['Recebido','Recusado'].includes(p.st));
  const tm={};S.po.forEach(p=>{const h=p.hist.slice().reverse();h.forEach((x,k)=>{if(h[k+1]){(tm[x.st]=tm[x.st]||[]).push((h[k+1].ts-x.ts)/DAY)}})});
  return `<div class="hd"><div><h1>Relatório</h1><div class="sub">Pendências e gargalos · ${new Date().toLocaleDateString('pt-BR')}</div></div><button class="btn p noprint" onclick="window.print()">Imprimir ou salvar PDF</button></div>
  <div class="kpis">${kp('Ocorrências abertas',bo.length,'',1,bo.filter(b=>faseBO(b,S)=='Em triagem').length+' em triagem')}${kp('Pedidos em aberto',po.length,'',0,'')}${kp('Críticas',P0.filter(p=>p.u.lvl=='bad').length,'',0,'')}${kp('Aguardando conferência',quarAll().length,'',0,'')}</div>
  <div class="card"><h3>Equipamentos parados</h3>${P0.map(p=>`<div class="row"><div class="m"><b>${nm(p.eq)}</b><span>${esc(p.k)} · ${esc(p.t)} · ${p.u.txt}</span></div><span class="chip ${p.u.lvl}">${LV[p.u.lvl]}</span></div>`).join('')||'<div class="empty">Nada parado.</div>'}</div>
  <div class="card"><h3>Pedidos de compra em aberto</h3>${po.map(p=>`<div class="row"><div class="m"><b>${esc(p.piece)} ×${p.qty} · ${esc(p.eq)}</b><span>${p.st}${p.mot?' ('+esc(p.mot)+')':''} · ${dAgo(p.hist[0].ts)} d nesta etapa · com ${WHO[p.st]||'—'}</span></div></div>`).join('')||'<div class="empty">Nenhum pedido em aberto.</div>'}</div>
  <div class="card"><h3>Tempo médio por etapa (dias)</h3>${Object.keys(tm).map(k=>`<div class="bl"><span style="width:150px">${k}</span><b style="width:auto">${(tm[k].reduce((a,b)=>a+b,0)/tm[k].length).toFixed(1)}</b></div>`).join('')||'<div class="empty">Ainda sem etapas concluídas.</div>'}</div>`}
/* reservas: cancelamento com motivo e pedido não atendido */
function resCanc(i){dlg(`<h2>Cancelar reserva</h2><label>Motivo</label><select id="cm2"><option>Sem disponibilidade</option><option>Cliente desistiu</option><option>Preço</option><option>Outro</option></select><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p bad" onclick="resCancGo(${i})">Cancelar reserva</button></div>`)}
function resCancGo(i){const r=S.res[i],m=$('#cm2').value;r.s='CANCELADO';r.mot=m;if(m=='Sem disponibilidade')S.dem.push({ts:Date.now(),eq:r.eq,q:r.q,mot:m,job:r.job});ev(r.eq,'Reserva cancelada: '+m);save();close_();render();say('Reserva cancelada')}
function demAdd(i){S.dem.push({ts:Date.now(),eq:EQ[i].n,q:AV.q,mot:'Sem disponibilidade',job:AV.n,a:AV.a,b:AV.b});ev(EQ[i].n,'Pedido não atendido ('+AV.q+' un)');save();close_();say('Pedido registrado para a análise de demanda')}
/* administração: backup, arquivamento e vínculo de kits */
function elig(){return S.ex.filter(x=>x.phase=='ENCERRADA'&&x.items.length&&x.items.every(t=>t.er)&&!S.bo.some(b=>b.rm==x.rm&&b.st!='Fechado')&&!S.mt.some(m=>m.rm==x.rm&&m.st!='Concluído'))}
function bkView(){const E=elig();
  return `<div class="card"><h3>Backup e arquivamento</h3><div class="sub">${S.lastBackup?'Último backup há '+dAgo(S.lastBackup)+' dias.':'Nenhum backup feito ainda.'} ${E.length} RM(s) aptas: encerradas, itens conferidos e sem ocorrência aberta.</div>
  ${E.slice(0,6).map(x=>`<div class="row"><div class="m"><b>RM ${esc(x.rm)} · ${esc(x.job)}</b><span>${fd(x.sp)} → ${fd(x.rp)} · ${x.items.length} itens</span></div></div>`).join('')}${E.length>6?`<div class="sub">+${E.length-6} RMs</div>`:''}
  <div class="act" style="justify-content:flex-start"><button class="btn p" onclick="bkGen()" ${E.length?'':'disabled'}>Gerar backup</button>${S.pend?`<button class="btn" onclick="bkConfirm()">Concluir arquivamento</button>`:''}</div>
  ${S.pend?`<div class="sub">Backup gerado em ${hm(S.pend.ts)} para ${S.pend.ids.length} RM(s). Abra os arquivos baixados e confira antes de concluir.</div>`:''}</div>
  <div class="card"><h3>Registro de arquivamentos</h3>${S.arch.map(a=>`<details style="padding:8px 0;border-top:1px solid var(--ln)"><summary style="cursor:pointer">${hm(a.ts)} · ${esc(a.by)} · ${a.rms.length} RMs · ${esc(a.file)}</summary>${a.rms.map(r=>`<div class="sub" style="padding-left:14px">RM ${esc(r.rm)} · ${esc(r.job)} · ${esc(r.cli)} · ${fd(r.sp)} → ${fd(r.rp)}</div>`).join('')}</details>`).join('')||'<div class="empty">Nenhum arquivamento ainda.</div>'}</div>`}
async function bkGen(){const E=elig();if(!E.length)return;let dl=null;try{dl=DL}catch(e){}if(!dl){say('Download indisponível neste ambiente');return}
  const stamp=new Date().toISOString().slice(0,10),ids=E.map(x=>x.id);
  const ex=E.map(x=>({RM:x.rm,Job:x.job,Cliente:x.cli,Saida:x.sp,Retorno:x.rp,Retirou:x.ret_by||'',Devolveu:x.dev_by||''})),it=[];
  E.forEach(x=>x.items.forEach(t=>{const u=t.unit?rawUnit(t.unit):null;it.push({RM:x.rm,Equipamento:t.eq,Qtd:t.qty,Serie:u?u.sn:'',EstadoSaida:t.es,ObsSaida:t.os_o||'',EstadoRetorno:t.er,ObsRetorno:t.or_o||''})}));
  const bo=S.bo.filter(b=>E.some(x=>x.rm==b.rm)).map(b=>({RM:b.rm,Equipamento:b.eq,Descricao:b.desc,Status:b.st,Abertura:new Date(b.ts).toISOString()}));
  const fotos=[];for(const id of ids){if(PDB){try{const s=await PDB.where('ex','==',id).get();s.docs.forEach(d=>fotos.push(Object.assign({_id:d.id},d.data())))}catch(e){}}else P.filter(p=>p.ex==id).forEach(p=>fotos.push(p))}
  try{await lib(XLL);const wb=XLSX.utils.book_new();[['Expedicoes',ex],['Itens',it],['Ocorrencias',bo]].forEach(a=>XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(a[1].length?a[1]:[{}]),a[0]));
    await dl.save({filename:'backup-rms-'+stamp+'.xlsx',data:XLSX.write(wb,{type:'array',bookType:'xlsx'})})}catch(e){if(e&&e.code=='declined')return;say('Não consegui gerar o Excel');return}
  try{await dl.save({filename:'backup-fotos-'+stamp+'.json',data:JSON.stringify({rms:ids,fotos})})}catch(e){}
  S.pend={ts:Date.now(),ids,file:'backup-rms-'+stamp+'.xlsx'};save();render();say('Backup gerado. Confira os arquivos.')}
function bkConfirm(){dlg(`<h2>Concluir arquivamento</h2><div class="sub">As ${S.pend.ids.length} RM(s) e suas fotos serão apagadas do sistema. Isso não pode ser desfeito.</div><label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" id="bk1" style="width:auto"> Baixei e abri os arquivos do backup</label><label>Digite ARQUIVAR para autorizar</label><input id="bk2" autocomplete="off"><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p bad" onclick="bkDo()">Autorizar e apagar</button></div>`)}
async function bkDo(){if(!$('#bk1').checked||$('#bk2').value.trim()!='ARQUIVAR'){say('Confirme o download e digite ARQUIVAR');return}
  const ids=S.pend.ids,rms=S.ex.filter(x=>ids.includes(x.id)).map(x=>({rm:x.rm,job:x.job,cli:x.cli,sp:x.sp,rp:x.rp,n:x.items.length}));
  if(PDB){for(const id of ids){try{const s=await PDB.where('ex','==',id).get();for(const d of s.docs)await PDB.doc(d.id).delete()}catch(e){}}}
  P=P.filter(p=>!ids.includes(p.ex));S.ex=S.ex.filter(x=>!ids.includes(x.id));
  S.arch.unshift({id:mkId(),ts:Date.now(),by:me(),file:S.pend.file,rms});S.lastBackup=Date.now();S.pend=null;ev('Sistema','Arquivamento de '+rms.length+' RM(s)');save();close_();render();say('Arquivamento concluído e registrado')}
function kmView(){const L=Object.keys(DATA.unm).filter(k=>!S.kmap[k]);if(!L.length)return '';
  return `<div class="card"><h3>Kits sem equipamento vinculado (${L.length})</h3><div class="sub">Nomes da planilha que não bateram com o catálogo. Escolha o equipamento certo para cada um.</div><details><summary style="cursor:pointer;padding:8px 0">Abrir lista</summary>${L.map((k,j)=>`<div class="row"><div class="m"><b>${esc(k)}</b><span>${DATA.unm[k].length} peças</span></div><select id="km${j}" style="width:200px"><option value="">Escolher…</option>${EQ.map((e,x)=>`<option value="${x}">${esc(e.n)}</option>`).join('')}</select><button class="btn s" onclick="kmGo(${j})">Vincular</button></div>`).join('')}</details></div>`}
function kmGo(j){const L=Object.keys(DATA.unm).filter(k=>!S.kmap[k]),k=L[j],v=$('#km'+j).value;if(v===''){say('Escolha o equipamento');return}const n=EQ[+v].n;kitAplica(n,(kitOf(n)||[]).concat(DATA.unm[k]));S.kmap[k]=n;ev(n,'Kit vinculado: '+k);save();render();say('Kit vinculado')}
const admView0=admView;
admView=function(){return admView0()+bkView()+kmView()};


/* ===== v4: busca inteligente, editar/cancelar, reservas agrupadas, terceiros e parceiros ===== */
const SQ={};
function sbox(k,ph,fn){return `<div class="f"><input id="sq_${k}" type="search" placeholder="${ph}" value="${esc(SQ[k]||'')}" oninput="SQ.${k}=this.value;${fn}"></div>`}
function sfocus(k){const e=$('#sq_'+k);if(e){e.focus();const l=e.value.length;try{e.setSelectionRange(l,l)}catch(x){}}}
const ORIG=['PRÓPRIO','TERCEIRO','PARCEIRO'];
/* estoque: terceiros e parceiros nunca entram na conta do estoque próprio */
/* reservas agrupadas por RM / job */
let RGR={};
// abas na ordem em que a reserva anda; RM com parte alugada e parte reservada fica inteira em Alugadas
const RABAS=[['p','Pré-reservas'],['r','Reservadas'],['a','Alugadas'],['d','Devolvidas'],['c','Canceladas']];
const resAbaDe=r=>r.s=='PRÉ-RESERVA'?'p':r.s=='DEVOLVIDO'?'d':r.s=='CANCELADO'?'c':RESA().some(x=>x.s=='ALUGADO'&&rk(x)==rk(r))?'a':'r';
// busca de reservas: RPER = período escolhido no calendário ({modo,ref}); data escrita no texto vale mais que ele
let RPER=null,RQD='uso',RCM='mes',RCR='',RCV=false;
const RQDT={uso:'Fora em',sai:'Sai em',volta:'Volta em'};
function resLer(){const l=lerBusca(SQ.res,{hoje:td(),nomes:[...new Set(RESA().flatMap(r=>[r.job,r.v]))].filter(Boolean)});return{...l,per:l.per||RPER,qd:l.qd||RQD,escrita:!!l.per}}
function resBase(){const g={},n={p:[],r:[],a:[],d:[],c:[]};
  RESA().forEach(r=>{const a=r.s=='PRÉ-RESERVA'?'p':r.s=='DEVOLVIDO'?'d':r.s=='CANCELADO'?'c':'r',k=rk(r),G=g[a+k]=g[a+k]||{aba:a,k,rm:r.rm,job:r.job,v:r.v,c:r.c,d:r.d,s:r.s,o:r.o||'PRÓPRIO',items:[],mine:true};
    G.items.push(r);if(r.s=='ALUGADO'){G.s='ALUGADO';G.aba='a'}if(S.res.indexOf(r)<0)G.mine=false});
  Object.values(g).forEach(G=>n[G.aba].push(G));return n}
let RAC=null;   // vale só durante um desenho da tela: lista, abas e calendário usam a mesma conta
function resAcha(){if(RAC)return RAC;const l=resLer(),n=resBase(),fx=l.per&&faixa(l.per),hoje=td();
  if(l.txt){const T=Object.values(n).flat(),jaVi=new Map();T.forEach(G=>{const c=[G.rm,G.job,G.v,...new Set(G.items.map(i=>i.eq))],k=c.join('|');if(!jaVi.has(k))jaVi.set(k,combina(l.txt,c));G.nt=jaVi.get(k)});
    const min=T.some(G=>G.nt==2)?2:1;for(const a in n)n[a]=n[a].filter(G=>G.nt>=min)}   // parecido só quando nada combina de verdade
  const livres=[...n.p,...n.r,...n.a,...n.d];
  for(const a in n){if(fx)n[a]=n[a].filter(G=>noPeriodo(G,fx,l.qd,hoje));n[a].sort((x,y)=>fx?(x.c||'').localeCompare(y.c||''):(y.c||'').localeCompare(x.c||''))}
  return{l,abas:n,livres}}
const resGroups=(a=RF)=>resAcha().abas[a];
function resTabs(A=resAcha()){return RABAS.map(t=>`<button class="${RF==t[0]?'on':''}" onclick="RF=${jsv(t[0])};render()">${t[1]} (${A.abas[t[0]].length})</button>`).join('')}
// zera texto e período, para abrir uma reserva certa
function resLimpa(){SQ.res='';RPER=null;RQD='uso'}
// mexer no calendário vale mais que a data escrita: ela sai do texto
function resSolta(){const l=resLer();if(!l.escrita)return;SQ.res=l.txt;RPER=l.per;RQD=l.qd;const e=$('#sq_res');if(e)e.value=SQ.res}
function resPer(modo,ref){resSolta();RPER=modo?{modo,ref}:null;if(modo){RCM=modo;RCR=ref}else RQD='uso';resPinta()}
function resDia(d){resSolta();resPer(RCM=='mes'?'dia':RCM,d)}
function resMes(n){resSolta();const d=new Date((RCR||td())+'T12:00:00'),x=isoD(new Date(d.getFullYear(),d.getMonth()+n,1,12));if(RCM=='mes')return resPer('mes',x);RCR=x;resPinta()}
function resQd(k){resSolta();RQD=k;resPinta()}
function resEx(t){SQ.res=t;const e=$('#sq_res');if(e)e.value=t;resDigita();const A=resAcha();if(!A.abas[RF].length){const a=RABAS.find(x=>A.abas[x[0]].length);if(a){RF=a[0];resPinta()}}}
function resDigita(){const l=resLer();if(l.escrita){RCM=l.per.modo;RCR=l.per.ref}resPinta()}
function resSemTxt(){const l=resLer();if(l.escrita){RPER=l.per;RQD=l.qd}SQ.res='';const e=$('#sq_res');if(e)e.value='';resPinta()}
function resEnt({l}){const h=[];if(l.per)h.push(`<button data-rk="per" onclick="resPer()">${RQDT[l.qd]} ${faixaTxt(l.per)} ✕</button>`);if(l.txt)h.push(`<button data-rk="txt" onclick="resSemTxt()">Contém “${esc(l.txt)}” ✕</button>`);
  return h.length?'<span class="sub">Buscando:</span>'+h.join(''):'<span class="sub">Experimente:</span>'+[MESES_MIN[+td().slice(5,7)%12],'sai amanhã','volta semana que vem'].map(x=>`<button onclick="resEx(${jsv(x)})">${x}</button>`).join('')}
function resCal({l,livres}){const ref=RCR||(l.per&&l.per.ref)||td(),fx=l.per&&faixa(l.per),hoje=td(),b=(k,t,on,c)=>`<button class="fc${on?' on':''}" data-rk="${k}" aria-pressed="${!!on}" onclick="${c}">${t}</button>`;
  return `<button class="btn rsab" data-rk="cv" aria-expanded="${RCV}" onclick="RCV=!RCV;resPinta()">${RCV?'Fechar calendário':l.per?'Calendário: '+faixaTxt(l.per):'Escolher no calendário'}</button><section class="card rscal${RCV?' ab':''}" aria-label="Calendário da busca">
  <div class="rseg">${[['mes','Mês'],['semana','Semana'],['dia','Dia']].map(([k,t])=>`<button data-rk="m${k}" class="${RCM==k?'on':''}" aria-pressed="${RCM==k}" onclick="resPer('${k}',${jsv(ref)})">${t}</button>`).join('')}</div>
  <div class="rsnav"><button data-rk="ant" aria-label="Mês anterior" onclick="resMes(-1)">‹</button><b aria-live="polite">${MESES_MIN[+ref.slice(5,7)-1]} de ${ref.slice(0,4)}</b><button data-rk="pro" aria-label="Próximo mês" onclick="resMes(1)">›</button></div>
  <div class="rsdd">${['S','T','Q','Q','S','S','D'].map(x=>`<span aria-hidden="true">${x}</span>`).join('')}${diasDoMes(ref).map(d=>{const n=livres.filter(G=>noPeriodo(G,[d,d],l.qd,hoje)).length,dn=fx&&d>=fx[0]&&d<=fx[1];
    return `<button data-rk="${d}" class="${d.slice(0,7)!=ref.slice(0,7)?'x ':''}${d==hoje?'h ':''}${dn?d==fx[0]||d==fx[1]?'u ':'in ':''}${n>2?'m2':''}" aria-label="${dmm(d)}, ${n} reserva${n==1?'':'s'}"${dn?' aria-current="date"':''} onclick="resDia('${d}')">${+d.slice(8)}${n?'<i></i>':''}</button>`}).join('')}</div>
  <div class="sub rsqt" id="rsqd">Nesse período, a reserva</div><div class="fcs" role="group" aria-labelledby="rsqd">${b('qu','Está fora',l.qd=='uso',"resQd('uso')")}${b('qs','Sai',l.qd=='sai',"resQd('sai')")}${b('qv','Volta',l.qd=='volta',"resQd('volta')")}</div>
  <div class="fcs"><button class="btn s" data-rk="hj" onclick="resPer(RCM,td())">Hoje</button>${l.per?'<button class="btn s" data-rk="qq" onclick="resPer()">Qualquer data</button>':''}</div></section>`}
const resNum=A=>{const n=A.abas[RF].length;return `${n} reserva${n==1?'':'s'} · agrupadas por RM e job`};
function resPinta(){if(view!='res'||!$('#rl'))return;const A=RAC=resAcha(),f=document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.rk;
  $('#rsn').textContent=resNum(A);$('#rse').innerHTML=resEnt(A);$('#rst').innerHTML=resTabs(A);try{$('#rl').innerHTML=resRows()}finally{RAC=null}$('#rsc').innerHTML=resCal(A);
  if(f){const e=document.querySelector(`#v [data-rk="${f}"]`);if(e)e.focus({preventScroll:true})}}
function resRows(){const L=resGroups();
  return L.slice(0,60).map(G=>`<div class="rg"><div class="row c" onclick="RGR[${jsv(G.k)}]=!RGR[${jsv(G.k)}];$('#rl').innerHTML=resRows()"><div class="m"><b>${G.rm?'RM '+esc(G.rm)+' · ':''}${esc(G.job)}</b><span>${esc(G.v||'')} · ${fd(G.c)} → ${fd(G.d)} · ${G.items.length} equipamento${G.items.length>1?'s':''}</span></div>${G.o!='PRÓPRIO'?`<span class="chip n">${G.o=='TERCEIRO'?'Terceiro':'Parceiro'}</span>`:''}<span class="chip ${G.s=='ALUGADO'?'wr':G.s=='DEVOLVIDO'?'ok':''}">${G.s}</span></div>
  ${RGR[G.k]?`<div style="padding:0 0 10px 14px">${G.items.map(r=>`<div class="sub" style="padding:3px 0">${r.q}× ${nm(r.eq)}${isExt(r)?' · '+(r.o=='TERCEIRO'?'terceiro':'parceiro')+(r.fn?' ('+esc(r.fn)+')':''):''}</div>`).join('')}
  ${G.mine&&G.s!='CANCELADO'?`<div class="steps"><button class="btn s" onclick="resEdit(${jsv(G.k)})">Editar</button><button class="btn s" onclick="resCancG(${jsv(G.k)})">Cancelar reserva</button></div>`:'<div class="sub">Reserva importada da planilha: só leitura.</div>'}</div>`:''}</div>`).join('')||'<div class="empty">Nenhuma reserva encontrada.</div>'}
/* nova reserva com vários equipamentos */
let RN=null;
function resDlg(){RN={rm:'',job:'',c:td(),d:'',s:'RESERVADO',o:'PRÓPRIO',fn:'',l:[{eq:EQ[0].n,q:1}],edit:null};resR()}
function resR(){const E=!!RN.edit;
  dlg(`<h2>${E?'Editar reserva':'Nova reserva'}</h2><div class="g3"><div><label>RM</label><input value="${esc(RN.rm)}" oninput="RN.rm=this.value"></div><div><label>Job / cliente</label><input value="${esc(RN.job)}" oninput="RN.job=this.value"></div><div><label>Carregamento</label><input type="date" value="${RN.c}" onchange="RN.c=this.value;resR()"></div><div><label>Devolução</label><input type="date" value="${RN.d}" onchange="RN.d=this.value;resR()"></div><div><label>Status</label><select onchange="RN.s=this.value"><option ${RN.s=='RESERVADO'?'selected':''}>RESERVADO</option><option ${RN.s=='PRÉ-RESERVA'?'selected':''}>PRÉ-RESERVA</option><option ${RN.s=='ALUGADO'?'selected':''}>ALUGADO</option></select></div><div><label>Origem</label><select onchange="RN.o=this.value;resR()">${ORIG.map(o=>`<option ${o==RN.o?'selected':''} value="${o}">${o=='PRÓPRIO'?'Estoque próprio':o=='TERCEIRO'?'Terceiro':'Parceiro'}</option>`).join('')}</select></div></div>
  ${RN.o!='PRÓPRIO'?`<label>Fornecedor</label><input value="${esc(RN.fn)}" oninput="RN.fn=this.value"><div class="sub" style="margin-top:6px">Não altera a contagem do seu estoque.</div>`:''}
  <label>Equipamentos</label>${RN.l.map((x,j)=>{const free=RN.o=='PRÓPRIO'&&RN.c&&RN.d&&!RN.edit?Math.max(0,use(x.eq,RN.c,RN.d).free):null;
   return `<div style="display:flex;gap:6px;margin-top:6px"><select style="flex:1" onchange="RN.l[${j}].eq=this.value;resR()">${RN.o=='PRÓPRIO'?EQ.map(e=>`<option value="${esc(e.n)}" ${e.n==x.eq?'selected':''}>${esc(e.n)}</option>`).join(''):`<option>${esc(x.eq)}</option>`}</select>${RN.o!='PRÓPRIO'?`<input style="flex:1" placeholder="Nome do equipamento" value="${esc(x.eq)}" oninput="RN.l[${j}].eq=this.value">`:''}<input style="width:70px" type="number" min="1" value="${x.q}" oninput="RN.l[${j}].q=Math.max(1,+this.value||1)">${RN.l.length>1?`<button class="btn s" onclick="RN.l.splice(${j},1);resR()" aria-label="Remover">✕</button>`:''}</div>${free!=null?`<div class="sub">${free} livre(s) no período</div>`:''}`}).join('')}
  <div class="steps" style="margin-top:8px"><button class="btn s" onclick="RN.l.push({eq:${RN.o=='PRÓPRIO'?'EQ[0].n':"''"},q:1});resR()">Adicionar equipamento</button></div>
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="resSave()">${E?'Salvar alterações':'Salvar reserva'}</button></div>`)}
function resSave(){const R=RN;if(!R.job.trim()||!R.c||!R.d){say('Informe job e as duas datas');return}if(R.d<R.c){say('A devolução precisa ser depois do carregamento');return}
  const ls=R.l.filter(x=>x.eq&&String(x.eq).trim());if(!ls.length){say('Adicione ao menos um equipamento');return}
  if(R.edit)S.res=S.res.filter(r=>!R.edit.includes(r));
  const tot={};ls.forEach(x=>tot[x.eq]=(tot[x.eq]||0)+x.q);
  if(R.o=='PRÓPRIO'&&R.s!='PRÉ-RESERVA'){for(const n in tot){const f=livreTrava(n,R.c,R.d);if(f<tot[n]){if(R.edit)S.res=S.res.concat(R.edit);say('Só há '+Math.max(0,f)+' de '+n+' no período');return}}}
  const novos=ls.map(x=>({s:R.s,rm:R.rm.trim(),job:R.job.trim(),v:me(),eq:x.eq,q:x.q,c:R.c,d:R.d,o:R.o,fn:R.fn}));S.res=S.res.concat(novos);
  ev('Reservas',(R.edit?'Reserva editada: ':'Reserva criada: ')+R.job+' · '+ls.length+' equip.');save();close_();render();say(R.edit?'Reserva atualizada':'Reserva salva')}
function resFind(k){return S.res.filter(r=>((r.rm||'')+'|'+r.job+'|'+r.c+'|'+r.d)==k)}
function resEdit(k){const L=resFind(k);if(!L.length)return;const r=L[0];RN={rm:r.rm||'',job:r.job,c:r.c,d:r.d,s:r.s,o:r.o||'PRÓPRIO',fn:r.fn||'',l:L.map(x=>({eq:x.eq,q:x.q})),edit:L};resR()}
function resCancG(k){dlg(`<h2>Cancelar reserva</h2><label>Motivo</label><select id="cm3"><option>Sem disponibilidade</option><option>Cliente desistiu</option><option>Preço</option><option>Outro</option></select><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p bad" onclick="resCancGG(${jsv(k)})">Cancelar reserva</button></div>`)}
function resCancGG(k){const m=$('#cm3').value;resFind(k).forEach(r=>{r.s='CANCELADO';r.mot=m;if(m=='Sem disponibilidade'&&!isExt(r))S.dem.push({ts:Date.now(),eq:r.eq,q:r.q,mot:m,job:r.job})});ev('Reservas','Reserva cancelada: '+m);save();close_();render();say('Reserva cancelada')}
V.res=function(){const A=RAC=resAcha();try{return resTela(A)}finally{RAC=null}};
function resTela(A){
  return `<div class="hd"><div><h1>Reservas</h1><div class="sub" id="rsn">${resNum(A)}</div></div><button class="btn p" onclick="resDlg()">Nova reserva</button></div>
  <div class="f rsf"><input id="sq_res" type="search" aria-label="Buscar reserva" placeholder="RM, job, cliente, equipamento ou data" value="${esc(SQ.res||'')}" oninput="SQ.res=this.value;resDigita()"></div><div class="rse" id="rse">${resEnt(A)}</div>
  <div class="tabs" id="rst">${resTabs(A)}</div>
  <div class="rsg"><div class="card" id="rl">${resRows()}</div><div id="rsc">${resCal(A)}</div></div>`}


/* ===== v4b: busca em todas as abas, editar/cancelar manutenção e expedição, painel só admin, sem checklist ===== */
/* expedição: busca + editar + cancelar */
V.exp=function(){const L=S.ex.filter(x=>(x.phase!='ENCERRADA')==(EXT=='a')&&(!SQ.exp||smart(SQ.exp,x.rm+' '+x.job+' '+x.cli+' '+x.items.map(i=>i.eq).join(' '))));
  return `<div class="hd"><div><h1>Expedição</h1><div class="sub">Saída e retorno por RM</div></div><button class="btn p" onclick="exDlg()">Nova expedição</button></div>
  <div class="tabs"><button class="${EXT=='a'?'on':''}" onclick="EXT='a';render()">Ativas</button><button class="${EXT=='e'?'on':''}" onclick="EXT='e';render()">Devolvidas</button></div>
  ${sbox('exp','Buscar por RM, job, cliente ou equipamento',"$('#exl').innerHTML=exList()")}<div class="card" id="exl">${exList()}</div>`};
function exList(){const L=S.ex.filter(x=>(x.phase!='ENCERRADA')==(EXT=='a')&&(!SQ.exp||smart(SQ.exp,x.rm+' '+x.job+' '+x.cli+' '+x.items.map(i=>i.eq).join(' '))));return L.map(exRow).join('')||'<div class="empty">Nada por aqui.</div>'}
const _exd=V.exd;
V.exd=function(){let h=_exd();const x=EX(cx);if(!x)return h;
  return h.replace('<button class="btn" onclick="go(\'exp\')">Voltar</button>',`<div><button class="btn" onclick="go('exp')">Voltar</button> <button class="btn" onclick="exEdit()">Editar</button> ${['ENCERRADA'].includes(x.phase)?'':'<button class="btn tbad" onclick="exCanc()">Cancelar expedição</button>'}</div>`)};
function exEdit(){const x=EX(cx);dlg(`<h2>Editar expedição</h2><label>RM</label><input id="er" value="${esc(x.rm)}"><label>Job / projeto</label><input id="ej" value="${esc(x.job)}"><label>Cliente ou vendedor</label><input id="ec" value="${esc(x.cli)}"><div class="g3"><div><label>Saída prevista</label><input id="es" type="date" value="${x.sp||''}"></div><div><label>Retorno previsto</label><input id="ee" type="date" value="${x.rp||''}"></div></div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="exEditGo()">Salvar alterações</button></div>`)}
function exEditGo(){const x=EX(cx),rm=$('#er').value.trim(),jb=$('#ej').value.trim();if(!rm||!jb){say('Informe RM e job');return}x.rm=rm;x.job=jb;x.cli=$('#ec').value.trim();x.sp=$('#es').value;x.rp=$('#ee').value;ev('RM '+rm,'Expedição editada');save();close_();render();say('Expedição atualizada')}
function exCanc(){const x=EX(cx);dlg(`<h2>Cancelar expedição</h2><div class="sub">RM ${esc(x.rm)} · ${esc(x.job)}. Os equipamentos separados voltam a ficar livres. Não dá para desfazer.</div><label>Motivo</label><select id="ex_m"><option>Cliente desistiu</option><option>Erro de lançamento</option><option>Sem disponibilidade</option><option>Outro</option></select><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p bad" onclick="exCancGo()">Cancelar expedição</button></div>`)}
function exCancGo(){const x=EX(cx),m=$('#ex_m').value;x.items.forEach(t=>{const u=t.unit?rawUnit(t.unit):null;if(u&&u.st=='ok')uev(u,'Expedição RM '+x.rm+' cancelada')});S.ex=S.ex.filter(y=>y.id!=x.id);S.exc=S.exc||[];S.exc.unshift({ts:Date.now(),rm:x.rm,job:x.job,mot:m,by:me()});ev('RM '+x.rm,'Expedição cancelada: '+m);save();close_();go('exp');say('Expedição cancelada')}
/* manutenção: busca + editar + cancelar */
V.mtq=function(){const L=S.mt.filter(m=>(m.st!='Concluído')==(EXT=='a')&&(!SQ.mt||smart(SQ.mt,m.eq+' '+(m.obs||'')+' '+(m.rm||''))));
  return `<div class="hd"><div><h1>Manutenção</h1><div class="sub">Defeitos, reparos e peças</div></div><button class="btn p" onclick="mtDlg()">Registrar entrada</button></div>
  <div class="tabs"><button class="${EXT=='a'?'on':''}" onclick="EXT='a';render()">Abertas</button><button class="${EXT=='e'?'on':''}" onclick="EXT='e';render()">Concluídas</button></div>
  ${sbox('mt','Buscar equipamento, defeito ou RM',"$('#mtl').innerHTML=mtList()")}<div class="card" id="mtl">${mtList()}</div>`};
function mtList(){const L=S.mt.filter(m=>(m.st!='Concluído')==(EXT=='a')&&(!SQ.mt||smart(SQ.mt,m.eq+' '+(m.obs||'')+' '+(m.rm||''))));
  return L.map(m=>`<div class="row">${thumb(m.eq)}<div class="m"><b>${m.qty}× ${nm(m.eq)}</b><span>${esc(m.obs)||'Sem observação'} · entrada ${fd(m.ent)}${m.rm?' · RM '+esc(m.rm):''}${m.st!='Concluído'?' · '+urg(m.eq,m.ent||td()).txt:''}</span></div><button class="btn s" onclick="mtPedirPeca(${jsv(m.id)})">Pedir peça</button><button class="btn s" onclick="mtEdit(${jsv(m.id)})">Editar</button>${m.st!='Concluído'?`<button class="btn s tbad" onclick="mtCanc(${jsv(m.id)})">Cancelar manutenção</button>`:''}<select style="width:auto" aria-label="Situação da manutenção" onchange="mtSet(${jsv(m.id)},this.value)">${MS.map(s=>`<option ${s==m.st?'selected':''}>${s}</option>`).join('')}</select></div>`).join('')||'<div class="empty">Nenhum item.</div>'}
function mtEdit(id){const m=S.mt.find(x=>x.id==id);dlg(`<h2>Editar manutenção</h2><div class="sub">${esc(m.eq)}</div><div class="g3"><div><label>Quantidade</label><input id="mq2" type="number" min="1" value="${m.qty}"></div><div><label>RM</label><input id="mr2" value="${esc(m.rm||'')}"></div></div><label>O que aconteceu?</label><textarea id="mo2">${esc(m.obs||'')}</textarea><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="mtEditGo(${jsv(id)})">Salvar alterações</button></div>`)}
function mtEditGo(id){const m=S.mt.find(x=>x.id==id);m.qty=Math.max(1,+$('#mq2').value||1);m.rm=$('#mr2').value.trim();m.obs=$('#mo2').value.trim();ev(m.eq,'Manutenção editada');save();close_();render();say('Manutenção atualizada')}
function mtCanc(id){const m=S.mt.find(x=>x.id==id);if(m.bo){say('Esta manutenção faz parte de um B.O.: abra o B.O. em Manutenção → Ocorrências e cancele a frente de Manutenção.');return}dlg(`<h2>Cancelar manutenção</h2><div class="sub">${esc(m.eq)} volta a ficar disponível. Use quando o registro foi lançado por engano.</div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p bad" onclick="mtCancGo(${jsv(id)})">Cancelar manutenção</button></div>`)}
function mtCancGo(id){const m=S.mt.find(x=>x.id==id);S.mt=S.mt.filter(x=>x.id!=id);ev(m.eq,'Manutenção cancelada');save();close_();render();say('Manutenção cancelada')}
/* equipamentos, disponibilidade, compras, ocorrências, indisponíveis: busca inteligente */
eqList=function(){return EQ.filter(e=>(!T||e.t==T)&&(!SQ.eq||smart(SQ.eq,e.n+' '+e.p+' '+e.t+' '+units(e.n).map(u=>u.sn).join(' '))))};
V.eq=function(){return `<div class="hd"><div><h1>Equipamentos</h1><div class="sub">${EQ.length} modelos · fotos, ficha técnica e rastreabilidade</div></div>${quarAll().length?`<button class="btn" onclick="quarDlg()">Aguardando conferência (${quarAll().length})</button>`:''}</div>
  <div class="f"><input id="sq_eq" type="search" placeholder="Buscar nome, patrimônio, série ou tipo" value="${esc(SQ.eq||'')}" oninput="SQ.eq=this.value;eqRefresh()"><select aria-label="Filtrar por tipo" onchange="T=this.value;eqRefresh()"><option value="">Todos os tipos</option>${TIPOS_EQ.filter(x=>x.k==T||EQ.some(e=>tpDe(e).tp.includes(x.k))).map(x=>`<option ${x.k==T?'selected':''} value="${x.k}">${x.t}</option>`).join('')}</select></div><div class="card" id="eql">${eqRows()}</div>`};
avRows=function(){const a=AV.a||td(),b=AV.b||a,per=AV.a&&AV.b;
  if(per&&b<a)return '<div class="empty">A devolução precisa ser depois do carregamento.</div>';
  const L=EQ.filter(e=>!AV.s||smart(AV.s,e.n+' '+e.p+' '+e.t)).map(e=>({e,u:use(e.n,a,b)}));
  L.sort((x,y)=>(y.u.free>=AV.q)-(x.u.free>=AV.q)||y.u.free-x.u.free);
  return `<div class="sub" style="margin-bottom:6px">${per?'Período '+fd(a)+' → '+fd(b):'Sem datas: mostrando a situação de hoje'} · pedido: ${AV.q} un</div>`+L.slice(0,50).map(({e,u})=>`<div class="row c" onclick="avDlg(${EQ.indexOf(e)})">${thumb(e.n)}<div class="m"><b>${nm(e.n)}</b><span>${esc(where(e.n))}</span></div>${u.sf?`<span class="chip n">${u.sf} pré-res.</span>`:''}<span class="chip ${u.free>=AV.q?'ok':'bad'}">${u.free>=AV.q?'Disponível':'Indisponível'} · ${u.free}/${u.q}</span></div>`).join('')};
V.po=function(){const A=['Recebido','Recusado'],L=S.po.filter(p=>(POT=='a'?!A.includes(p.st):POT=='p'?p.st=='Aguardando aprovação':A.includes(p.st))&&(!SQ.po||smart(SQ.po,p.piece+' '+p.eq+' '+p.st+' '+(p.mot||''))));
  return `<div class="hd"><div><h1>Compras</h1><div class="sub">Pedidos de peças com etapa, prazo e responsável</div></div><button class="btn p" onclick="poNew()">Novo pedido</button></div>
  <div class="tabs"><button class="${POT=='a'?'on':''}" onclick="POT='a';render()">Abertos</button><button class="${POT=='p'?'on':''}" onclick="POT='p';render()">Para aprovar (${S.po.filter(p=>p.st=='Aguardando aprovação').length})</button><button class="${POT=='c'?'on':''}" onclick="POT='c';render()">Concluídos</button></div>
  ${sbox('po','Buscar peça, equipamento ou etapa',"render();sfocus('po')")}<div class="card">${L.map(p=>{const u=urg(p.eq,p.hist[0].ts);return `<div class="row c" onclick="poDet(${jsv(p.id)})"><div class="m"><b>${esc(p.piece)} ×${p.qty}</b><span>${nm(p.eq)} · ${dAgo(p.hist[0].ts)} d nesta etapa${p.mot?' · '+esc(p.mot):''}${p.val?' · R$ '+esc(p.val):''}</span></div>${p.urg=='Alta'?'<span class="chip bad">Alta</span>':''}${!A.includes(p.st)?`<span class="chip ${u.lvl}">${LV[u.lvl]}</span>`:''}<span class="chip ${p.st=='Recebido'?'ok':p.st=='Recusado'?'bad':''}">${p.st}</span>${POT=='p'&&isA()?`<button class="btn s p" onclick="event.stopPropagation();poAct(${jsv(p.id)},'Aprovado')">Aprovar</button><button class="btn s" onclick="event.stopPropagation();poAct(${jsv(p.id)},'Recusado')">Recusar</button>`:''}</div>`}).join('')||'<div class="empty">Nada por aqui.</div>'}</div>`};
boView=function(){const L=S.bo.filter(b=>(b.st!='Fechado')==(EXT=='a')&&(!SQ.bo||smart(SQ.bo,b.eq+' '+b.desc+' '+(b.rm||''))));
  return `<div class="hd"><div><h1>Ocorrências</h1><div class="sub">B.O. digital: só fecha quando o equipamento volta completo</div></div><button class="btn p" onclick="boNew(0)">Nova ocorrência</button></div>
  <div class="tabs"><button class="${EXT=='a'?'on':''}" onclick="EXT='a';render()">Abertas</button><button class="${EXT=='e'?'on':''}" onclick="EXT='e';render()">Fechadas</button></div>
  ${sbox('bo','Buscar equipamento, RM ou descrição',"render();sfocus('bo')")}<div class="card">${L.map(b=>`<div class="row c" onclick="boDlg(${jsv(b.id)})">${thumb(b.eq)}<div class="m"><b>${nm(b.eq)}</b><span>${esc(b.desc)||'—'}${b.rm?' · RM '+esc(b.rm):''} · ${dAgo(b.ts)} d</span></div><span class="chip ${b.st=='Fechado'?'ok':b.st=='Aberto'?'bad':'wr'}">${b.st}</span></div>`).join('')||'<div class="empty">Nenhuma ocorrência.</div>'}</div>`};
V.indv=function(){const L=S.ind.map((m,i)=>({m,i})).filter(x=>!SQ.ind||smart(SQ.ind,x.m.eq+' '+(x.m.motivo||'')+' '+(x.m.local||'')));
  return `<div class="hd"><div><h1>Indisponíveis</h1><div class="sub">Perda, guardados e retirados da locação</div></div><button class="btn p" onclick="indDlg()">Registrar</button></div>
  ${sbox('ind','Buscar equipamento, motivo ou local',"render();sfocus('ind')")}<div class="card">${L.map(({m,i})=>`<div class="row">${thumb(m.eq)}<div class="m"><b>${m.q||1}× ${nm(m.eq)}</b><span>${esc(m.motivo)||'—'} · ${esc(m.local)||'sem local'} · desde ${fd(m.ent)}</span></div><button class="btn s" onclick="indDel(${i})">Liberar</button></div>`).join('')||'<div class="empty">Nenhum equipamento indisponível.</div>'}</div>`};
/* calendário: busca */
const _calView=calView;
calEvents=(function(old){return function(){let L=old();if(SQ.cal)L=L.filter(e=>smart(SQ.cal,e.job+' '+(e.rm||'')+' '+(e.v||'')+' '+e.items.map(i=>i.eq).join(' ')));return L}})(calEvents);
V.cal=function(){return _calView().replace('<div class="f" style="align-items:center">',sbox('cal','Buscar job, RM ou equipamento',"render();sfocus('cal')")+'<div class="f" style="align-items:center">')};
/* relatório: busca */
const _repView=repView;
V.rep=function(){return _repView().replace('<div class="kpis">',sbox('rep','Filtrar o relatório por equipamento, setor ou etapa',"render();sfocus('rep')")+'<div class="kpis">')};
pend=(function(old){return function(){let L=old();if(SQ.rep)L=L.filter(p=>smart(SQ.rep,p.eq+' '+p.k+' '+p.t));return L}})(pend);
/* checklists removidos */
NAV.splice(NAV.findIndex(n=>n[0]=='chk'),1);
TABS.splice(0,TABS.length,...NAV.map(n=>[n[0],n[1]]).filter(n=>n[0]!='chat'&&n[0]!='adm'&&n[0]!='dash'));
V.chk=function(){go('dash');return ''};
/* painel só para administrador */
allow=id=>{if(!U)return false;if(id=='dash')return !!U.admin;if(id=='chat')return isG();if(id=='adm')return !!U.admin;if(id=='rep')return isG();if(id=='chk')return false;return U.admin||!U.tabs||U.tabs.includes(id)};
const homeOf=()=>U.admin?'dash':(NAV.find(n=>allow(n[0]))||['av'])[0];
const _start=start;
start=function(){$('#lg').hidden=true;document.body.style.overflow='';PCH=({'Locação':'Locação','Expedição':'Expedição','Estoque':'Estoque','Manutenção':'Manutenção','Compras':'Compras'})[U.f]||'Geral';view=homeOf();render();if(U.must)pwDlg(true)};
const _render=render;
render=function(){if(U&&!allow(view=='exd'?'exp':(view=='bo'||view=='ind'||view=='pro')?'mt':view=='orcd'?'orc':view)&&view!='exd')view=homeOf();_render()};


/* ===== v4c: administração de usuários revisada ===== */
usDlg=function(i){const x=i==null?{u:'',n:'',f:'Locação',admin:false,on:true,tabs:null}:USERS[i];
  dlg(`<h2>${i==null?'Novo usuário':'Editar usuário'}</h2><div class="g3"><div><label>Nome</label><input id="un" value="${esc(x.n)}"></div><div><label>Login</label><input id="uu" value="${esc(x.u)}" autocapitalize="none"></div><div><label>Função</label><select id="uf">${FUN.map(f=>`<option ${f==x.f?'selected':''}>${f}</option>`).join('')}</select></div><div><label>Perfil</label><select id="ua"><option value="0">Usuário</option><option value="1" ${x.admin?'selected':''}>Administrador</option></select></div></div>
  <label>${i==null?'Senha inicial (será trocada no primeiro acesso)':'Nova senha (vazio = manter; será trocada no próximo acesso)'}</label><input id="up" autocomplete="off">
  <label>Abas liberadas</label><div class="steps">${TABS.map(t=>`<label class="chip n" style="cursor:pointer;margin:0"><input type="checkbox" style="width:auto;vertical-align:middle" class="ut" value="${t[0]}" ${!x.tabs||x.tabs.includes(t[0])?'checked':''}> ${t[1]}</label>`).join('')}</div>
  ${i==null?'':`<label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" id="uo" ${x.on?'checked':''} style="width:auto"> Acesso ativo</label>`}
  <div class="act">${i!=null&&x.u!=U.u?`<button class="btn s tbad" onclick="usDelAsk(${i})">Excluir</button>`:''}<button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="usSave(${i==null?-1:i})">Salvar</button></div>`)};
usSave=async function(i){const n=$('#un').value.trim(),u=$('#uu').value.trim().toLowerCase().replace(/\s+/g,''),pw=$('#up').value,tb=[...document.querySelectorAll('.ut:checked')].map(c=>c.value),tabs=tb.length==TABS.length?null:tb;
  if(!n||!u){say('Informe nome e login');return}
  if(USERS.some((x,k)=>x.u==u&&k!=i)){say('Esse login já existe');return}
  if(i<0){if(pw.length<6){say('Senha inicial com 6+ caracteres');return}USERS.push(await mkUser(u,n,$('#uf').value,$('#ua').value=='1',pw,true,tabs))}
  else{const x=USERS[i],eu=x.u==U.u;
    if(pw&&pw.length<6){say('Senha com 6+ caracteres');return}
    const antigo=x.u;x.n=n;x.u=u;x.f=$('#uf').value;x.admin=eu?true:$('#ua').value=='1';x.tabs=eu?null:tabs;x.on=eu?true:$('#uo').checked;
    if(pw){x.s=rnd();x.h=await hash(pw,x.s);x.must=!eu}
    if(eu){U.n=n;U.u=u;U.f=x.f;if(antigo!=u){SES=u;try{localStorage.setItem(KEY+'s',u)}catch(e){}}}}
  uSave();close_();render();say('Usuário salvo')};
var usDelAsk=function(i){const x=USERS[i];if(!x||x.u==U.u){say('Você não pode excluir a si mesmo');return}
  dlg(`<h2>Excluir usuário</h2><div class="sub">${esc(x.n)} (${esc(x.u)}) perde o acesso na hora. Não dá para desfazer.</div><div class="act"><button class="btn" onclick="usEdit(${i})">Voltar</button><button class="btn p bad" onclick="usDel(${i})">Excluir usuário</button></div>`)};
var usEdit=function(i){usDlg(i)};
usDel=function(i){const x=USERS[i];if(!x||x.u==U.u)return;if(x.admin&&USERS.filter(y=>y.admin&&y.on).length<2){say('Mantenha ao menos um administrador ativo');return}USERS.splice(i,1);uSave();close_();render();say('Usuário excluído')};

/* ===== v5: manutenção completa, alertas de compras, busca por semelhança, reservas em pop-up ===== */
EQ.forEach(e=>{if(!e.t||e.t=='nan')e.t='Sem tipo'});
/* seletor de equipamento: digite algumas letras e escolha */
function epAttach(inp,getOpts,onpick){
  const box=document.createElement('div');box.className='el';box.hidden=true;inp.parentNode.appendChild(box);
  const show=()=>{const L=buscar(inp.value,getOpts()).map(o=>({o}));
    box.innerHTML=L.map((x,k)=>`<button type="button" data-k="${k}"><span style="display:block">${esc(x.o.t)}${kitOf(x.o.t)?'<span class="kt">KIT</span>':''}</span><small>${esc(x.o.sub||'')}</small></button>`).join('')||'<div class="sub" style="padding:10px">Nada parecido</div>';box._L=L;box.hidden=false};
  inp.addEventListener('input',show);inp.addEventListener('focus',()=>{try{inp.select()}catch(e){}show()});
  box.addEventListener('mousedown',e=>e.preventDefault());
  box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const o=box._L[+b.dataset.k].o;box.hidden=true;onpick(o)});
  inp.addEventListener('blur',()=>setTimeout(()=>{box.hidden=true},180));
  inp.addEventListener('keydown',e=>{if(e.key=='Enter'&&!box.hidden&&box._L&&box._L[0]){e.preventDefault();box.hidden=true;onpick(box._L[0].o)}})}
const eqOpts=()=>EQ.map(e=>({v:e.n,t:e.n,sub:(e.p?'Patrimônio '+e.p+' · ':'')+e.t}));
function upSel(id,cb){const s=$('#'+id);if(!s||s.tagName!='SELECT')return;const idx=s.options.length&&/^\d+$/.test(s.options[0].value),clean=t=>t.replace(/\s*·\s*KIT/,'').replace(/\s*\(\d+ disp\.\)$/,'');
  const nameOf=o=>idx?EQ[+o.value].n:o.value,exp=[...s.options].find(o=>o.hasAttribute('selected'));
  const h=document.createElement('input');h.type='hidden';h.id=id;h.value=exp?exp.value:'';
  const w=document.createElement('div');w.className='ep';const v=document.createElement('input');v.className='epi';v.id='ep_'+id;v.autocomplete='off';{const lb=document.querySelector('label[for="'+id+'"]');v.setAttribute('aria-label',s.getAttribute('aria-label')||(lb&&lb.textContent.trim())||'Equipamento')}v.placeholder='Digite parte do nome…';v.value=exp?nameOf(exp):'';
  w.appendChild(v);s.parentNode.insertBefore(w,s);s.parentNode.insertBefore(h,s);s.remove();
  epAttach(v,()=>[...document.querySelectorAll('#'+id)].length?EQ.map((e,j)=>({v:idx?String(j):e.n,t:e.n,sub:(e.p?'Patrimônio '+e.p+' · ':'')+e.t})):[],o=>{h.value=o.v;v.value=o.t;if(cb)cb()});
  v.addEventListener('input',()=>{h.value=''})}
const _itemAdd=itemAdd;itemAdd=function(){_itemAdd();upSel('ie',()=>itemSel());itemSel()};
const _itemSel=itemSel;itemSel=function(){_itemSel();const n=$('#ie')&&$('#ie').value,x=EX(cx),l=$('#iqw label');if(n&&l&&x)l.textContent='Quantidade · '+Math.max(0,use(n,x.sp||td(),x.rp||x.sp||td()).free)+' disponíveis'};
const _itemSave=itemSave;itemSave=function(){if(!$('#ie').value){say('Digite e escolha o equipamento');return}_itemSave()};
const _poNew=poNew;poNew=function(i){_poNew(i);upSel('pe')};
const _poGo=poGo;poGo=function(){if($('#pe').value===''){say('Digite e escolha o equipamento');return}_poGo()};
const _boNew=boNew;boNew=function(i,uid){_boNew(i,uid);upSel('bq',()=>boSel());boSel()};
const _boSel=boSel;boSel=function(){const q=$('#bq');if(!q||q.value===''){if($('#bu'))$('#bu').innerHTML='';return}_boSel()};
const _boGo=boGo;boGo=function(){if($('#bq').value===''){say('Digite e escolha o equipamento');return}_boGo()};
const _indDlg=indDlg;indDlg=function(){_indDlg();upSel('ne')};
const _indAdd=indAdd;indAdd=function(){if(!$('#ne').value){say('Digite e escolha o equipamento');return}_indAdd()};
/* listas ordenadas por semelhança */
eqList=function(){const q=SQ.eq||'';let L=EQ.filter(e=>!T||tpDe(e).tp.includes(T));if(!q)return L;return buscar(q,L.map(e=>({t:e.n,sub:e.p+' '+tpBusca(e)+' '+units(e.n).map(u=>u.sn).join(' '),e})),Infinity).map(o=>o.e)};
avRows=function(){const a=AV.a||td(),b=AV.b||a,per=AV.a&&AV.b;
  if(per&&b<a)return '<div class="empty">A devolução precisa ser depois do carregamento.</div>';
  let L=(AV.s?buscar(AV.s,EQ.map(e=>({t:e.n,sub:e.p+' '+e.t,e})),Infinity).map(o=>o.e):EQ).map(e=>({e,u:use(e.n,a,b)}));
  if(!AV.s)L.sort((x,y)=>(y.u.free>=AV.q)-(x.u.free>=AV.q)||y.u.free-x.u.free);
  return `<div class="sub" style="margin-bottom:6px">${per?'Período '+fd(a)+' → '+fd(b):'Sem datas: mostrando a situação de hoje'} · pedido: ${AV.q} un</div>`+L.slice(0,maisLim('av',50)).map(({e,u})=>`<div class="row c" onclick="avDlg(${EQ.indexOf(e)})">${thumb(e.n)}<div class="m"><b>${nm(e.n)}</b><span>${esc(where(e.n))}</span></div>${u.sf?`<span class="chip n">${u.sf} pré-res.</span>`:''}<span class="chip ${u.free>=AV.q?'ok':'bad'}">${u.free>=AV.q?'Disponível':'Indisponível'} · ${u.free}/${u.q}</span></div>`).join('')+maisBtn('av',L.length,50,'avl()')};
/* ===== manutenção ===== */
const nomes=()=>[...new Set(USERS.map(u=>u.n).concat(PPL.map(p=>p.n)))].filter(Boolean);
const dlN=()=>`<datalist id="dl_n">${nomes().map(n=>`<option value="${esc(n)}">`).join('')}</datalist>`;
function mtApply(m,st){if(m.st==st)return;m.st=st;m.hist=m.hist||[];m.hist.unshift({ts:Date.now(),st,by:me()});if(st=='Em reparo'&&!m.d_rep)m.d_rep=td();if(st=='Concluído')m.d_fim=td();
  if(m.bo){const b=S.bo.find(x=>x.id==m.bo);if(b&&st=='Concluído'&&['Aberto','Em manutenção'].includes(b.st)){b.st='Reparado';b.hist.unshift({ts:Date.now(),st:'Reparado',by:me()})}else if(b&&st=='Em reparo'&&b.st=='Aberto'){b.st='Em manutenção';b.hist.unshift({ts:Date.now(),st:'Em manutenção',by:me()})}}
  ev(m.eq,'Manutenção: '+st)}
mtSet=function(id,s){const m=S.mt.find(x=>x.id==id);if(!m)return;if(s=='Concluído'&&(!m.serv||!m.lib)){render();mtEdit(id,true);return}mtApply(m,s);save();render();say(s)};
mtDlg=function(){dlg(`<h2>Registrar entrada</h2>${dlN()}<label>Equipamento</label><select id="me">${EQ.map(e=>`<option value="${esc(e.n)}">${esc(e.n)}</option>`).join('')}</select>
  <div class="g3"><div><label>Quantidade</label><input id="mq" type="number" min="1" value="1"></div><div></div><div><label>Quem entregou</label><input id="mpe" list="dl_n" autocomplete="off"></div><div><label>Quem recebeu</label><input id="mpr" list="dl_n" value="${esc(me())}" autocomplete="off"></div></div>
  <label>Ocorrido na entrada</label><textarea id="mo" placeholder="O que aconteceu com o equipamento?"></textarea><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="mtAdd()">Registrar</button></div>`);upSel('me')};
mtAdd=function(){const n=$('#me').value;if(!n){say('Digite e escolha o equipamento');return}
  S.mt.unshift({id:Date.now()+Math.floor(Math.random()*999),eq:n,qty:Math.max(1,+$('#mq').value||1),obs:$('#mo').value.trim(),st:'Entrada',ent:td(),rm:'',by_in:$('#mpe').value.trim(),rec:$('#mpr').value.trim(),hist:[{ts:Date.now(),st:'Entrada',by:me()}]});
  ev(n,'Entrada em manutenção');save();close_();render();say('Registrado')};
mtEdit=function(id,need){const m=S.mt.find(x=>x.id==id);if(!m)return;
  dlg(`<h2>Editar manutenção</h2><div class="sub">${nm(m.eq)}${m.unit?' · série '+(esc((rawUnit(m.unit)||{}).sn)||'pendente'):''}</div>
  ${need?'<div class="chip bad" style="margin:8px 0;white-space:normal">Para concluir, preencha a manutenção realizada e quem liberou.</div>':''}${dlN()}
  <div class="g3"><div><label>Status</label><select id="mst">${MS.map(s=>`<option ${s==m.st?'selected':''}>${s}</option>`).join('')}</select></div><div><label>Quantidade</label><input id="mq2" type="number" min="1" value="${m.qty}"></div>
  <div><label>RM</label><input id="mr2" value="${esc(m.rm||'')}"></div><div><label>Data de entrada</label><input id="mde" type="date" value="${m.ent||''}"></div>
  <div><label>Início do reparo</label><input id="mdr" type="date" value="${m.d_rep||''}"></div><div><label>Conclusão</label><input id="mdf" type="date" value="${m.d_fim||''}"></div>
  <div><label>Quem entregou</label><input id="mpe" list="dl_n" value="${esc(m.by_in||'')}" autocomplete="off"></div><div><label>Quem recebeu</label><input id="mpr" list="dl_n" value="${esc(m.rec||'')}" autocomplete="off"></div><div><label>Quem liberou</label><input id="mpl" list="dl_n" value="${esc(m.lib||'')}" autocomplete="off"></div></div>
  <label>Ocorrido na entrada</label><textarea id="mo2">${esc(m.obs||'')}</textarea><label>Manutenção realizada (saída)</label><textarea id="ms2" placeholder="O que foi feito para resolver?">${esc(m.serv||'')}</textarea>
  <label>Histórico de etapas</label><div class="tl">${(m.hist||[]).map(h=>`<div>${hm(h.ts)} · ${h.st} · ${esc(h.by)}</div>`).join('')||`<div>Entrada em ${fd(m.ent)}</div>`}</div>
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="mtEditGo(${jsv(id)})">Salvar alterações</button></div>`)};
mtEditGo=function(id){const m=S.mt.find(x=>x.id==id),st=$('#mst').value,serv=$('#ms2').value.trim(),lib=$('#mpl').value.trim();
  if(st=='Concluído'&&(!serv||!lib)){say('Para concluir, informe a manutenção realizada e quem liberou');return}
  m.qty=Math.max(1,+$('#mq2').value||1);m.rm=$('#mr2').value.trim();m.ent=$('#mde').value||m.ent;m.d_rep=$('#mdr').value;m.d_fim=$('#mdf').value;m.by_in=$('#mpe').value.trim();m.rec=$('#mpr').value.trim();m.lib=lib;m.obs=$('#mo2').value.trim();m.serv=serv;
  const dr=m.d_rep,df=m.d_fim;mtApply(m,st);if(dr)m.d_rep=dr;if(df)m.d_fim=df;ev(m.eq,'Manutenção editada');save();close_();render();say('Manutenção atualizada')};
mtList=function(){const L=S.mt.filter(m=>(m.st!='Concluído')==(EXT=='a')&&(!SQ.mt||smart(SQ.mt,m.eq+' '+(m.obs||'')+' '+(m.rm||'')+' '+(m.serv||''))));
  return L.map(m=>{const pp=[m.by_in?'Entregue por '+esc(m.by_in):'',m.rec?'recebido por '+esc(m.rec):'',m.lib?'liberado por '+esc(m.lib):''].filter(Boolean).join(' · ');
  return `<div class="row">${thumb(m.eq)}<div class="m"><b>${m.qty}× ${nm(m.eq)}</b><span>${esc(m.obs)||'Sem observação'} · entrada ${fd(m.ent)}${m.d_rep?' · reparo '+fd(m.d_rep):''}${m.d_fim?' · conclusão '+fd(m.d_fim):''}${m.rm?' · RM '+esc(m.rm):''}${m.st!='Concluído'?' · '+urg(m.eq,m.ent||td()).txt:''}</span>${pp?`<span>${pp}</span>`:''}${m.serv?`<span>Feito: ${esc(m.serv)}</span>`:''}</div><button class="btn s" onclick="mtPedirPeca(${jsv(m.id)})">Pedir peça</button><button class="btn s" onclick="mtEdit(${jsv(m.id)})">Editar</button>${m.st!='Concluído'?`<button class="btn s tbad" onclick="mtCanc(${jsv(m.id)})">Cancelar manutenção</button>`:''}<select style="width:auto" aria-label="Situação da manutenção" onchange="mtSet(${jsv(m.id)},this.value)">${MS.map(s=>`<option ${s==m.st?'selected':''}>${s}</option>`).join('')}</select></div>`}).join('')||'<div class="empty">Nenhum item.</div>'};
const _boSet=boSet;boSet=function(id,st){_boSet(id,st);const m=S.mt.find(x=>x.bo==id);if(m&&m.st=='Concluído'){let ch=false;if(!m.d_fim){m.d_fim=td();ch=true}if(!m.lib){m.lib=me();ch=true}if(!m.serv&&S.bo.find(b=>b.id==id).st=='Fechado'){m.serv='Conferido e fechado pela ocorrência';ch=true}if(ch)save()}};
/* ===== compras: urgência e alertas de demora ===== */
function poCheck(){let ch=false;S.po.filter(poOpen).forEach(p=>{const s=poSla(p),k=p.st+':'+s.st;if(s.st!='ok'&&p.al!=k){p.al=k;postSys('Compras',(s.st=='bad'?'ATRASADO: ':'Atenção: ')+p.piece+' ('+p.eq+') · '+p.st+' · '+s.txt);ch=true}});if(ch)save()}
function poUrg(id,v){const p=S.po.find(x=>x.id==id);p.urg=v;p.al='';ev(p.eq,'Urgência do pedido: '+v);save();poDet(id);say('Urgência: '+v)}
V.po=function(){const A=['Recebido','Recusado'];let L=S.po.filter(p=>(POT=='a'?poOpen(p):POT=='p'?p.st=='Aguardando aprovação':!poOpen(p))&&(!SQ.po||smart(SQ.po,p.piece+' '+p.eq+' '+p.st+' '+(p.mot||'')+' '+(p.urg||''))));
  const late=S.po.filter(p=>poOpen(p)&&poSla(p).st=='bad').length;if(POT=='a')L=L.map(p=>{const s=poSla(p);return{p,r:s.t/s.lim}}).sort((a,b)=>b.r-a.r).map(x=>x.p);
  return `<div class="hd"><div><h1>Compras</h1><div class="sub">Pedidos de peças com etapa, prazo e responsável</div></div><button class="btn p" onclick="poNew()">Novo pedido</button></div>
  ${late?`<div class="card" style="background:var(--bads);color:var(--bad)"><b>${late} pedido(s) atrasado(s)</b> pelo prazo da urgência. Os mais atrasados vêm primeiro.</div>`:''}
  <div class="tabs"><button class="${POT=='a'?'on':''}" onclick="POT='a';render()">Abertos</button><button class="${POT=='p'?'on':''}" onclick="POT='p';render()">Para aprovar (${S.po.filter(p=>p.st=='Aguardando aprovação').length})</button><button class="${POT=='c'?'on':''}" onclick="POT='c';render()">Concluídos</button></div>
  <div class="sub" style="margin-bottom:8px">Prazo por etapa: Crítica 1 d · Urgente 2 d · Alta 3 d · Normal 5 d · Baixa 10 d. Encurta quando o equipamento sai muito ou gera pedidos perdidos.</div>
  ${sbox('po','Buscar peça, equipamento ou etapa',"render();sfocus('po')")}<div class="card">${L.map(p=>{const s=poSla(p);return `<div class="row c" onclick="poDet(${jsv(p.id)})"><div class="m"><b>${esc(p.piece)} ×${p.qty}</b><span>${nm(p.eq)} · ${dAgo(p.hist[0].ts)} d nesta etapa${p.mot?' · '+esc(p.mot):''}${p.val?' · R$ '+esc(p.val):''}</span></div><span class="chip ${URC[p.urg]||'n'}">${esc(p.urg||'Normal')}</span>${poOpen(p)?`<span class="chip ${s.st}">${s.st=='bad'?'Atrasado':s.st=='wr'?'Perto do prazo':'No prazo'}</span>`:''}<span class="chip ${p.st=='Recebido'?'ok':p.st=='Recusado'?'bad':''}">${p.st}</span>${POT=='p'&&isA()?`<button class="btn s p" onclick="event.stopPropagation();poAct(${jsv(p.id)},'Aprovado')">Aprovar</button><button class="btn s" onclick="event.stopPropagation();poAct(${jsv(p.id)},'Recusado')">Recusar</button>`:''}</div>`}).join('')||'<div class="empty">Nada por aqui.</div>'}</div>`};
pend=(function(old){return function(){const SQr=SQ.rep;SQ.rep='';const L=old().filter(p=>p.k!='Compra');SQ.rep=SQr;
  S.po.filter(poOpen).forEach(p=>{const s=poSla(p),u=urg(p.eq,p.hist[0].ts),sc=u.sc+(s.st=='bad'?2:s.st=='wr'?1:0);L.push({k:'Compra',eq:p.eq,t:p.piece+' · '+p.st+' · '+p.urg+' · '+s.txt,u:Object.assign({},u,{sc,lvl:s.st=='bad'?'bad':s.st=='wr'?'wr':u.lvl,txt:(u.n?'costuma sair a cada '+u.gap+' d':'pouca saída')}),act:"go('po')"})});
  let R=L.sort((a,b)=>b.u.sc-a.u.sc);if(SQr)R=R.filter(p=>smart(SQr,p.eq+' '+p.k+' '+p.t));return R}})(pend);
const _render2=render;render=function(){_render2();if(U&&(isC()||U.admin))poCheck()};
/* ===== reservas: pop-up completo ===== */
const RSTAT=['PRÉ-RESERVA','RESERVADO','ALUGADO','DEVOLVIDO','CANCELADO'];
let RGL=[];
resRows=function(){const A=resAcha(),L=A.abas[RF],tx=A.l.txt,hl=x=>destacar(x,tx,esc);RGL=L.slice(0,maisLim('res',80));
  if(!L.length&&(tx||A.l.per)){const O=RABAS.filter(t=>A.abas[t[0]].length);return `<div class="empty"><b>Nada em ${RABAS.find(t=>t[0]==RF)[1]} com essa busca.</b>${O.length?`<div>Mas achei em:</div><div class="fcs">${O.map(t=>`<button class="btn s p" onclick="RF=${jsv(t[0])};render()">${t[1]} (${A.abas[t[0]].length})</button>`).join('')}</div>`:'<div>Nenhuma aba tem reserva assim. Mude o período ou o texto.</div>'}</div>`}
  return RGL.map((G,i)=>{const ext=G.items.filter(isExt),own=G.items.length-ext.length;
  const ac=tx?G.items.filter(r=>tx.split(' ').some(t=>combina(t,['',r.eq])==2)):[];
  return `<div class="row c" onclick="resOpen(${i})"><div class="m"><b>${G.rm?'RM '+hl(G.rm)+' · ':''}${hl(G.job)}</b><span>${hl(G.v||'')} · ${fd(G.c)} → ${fd(G.d)} · ${dias(G.c,G.d)} dia(s) · ${G.items.length} equipamento${G.items.length>1?'s':''}${G.s=='CANCELADO'&&G.items.some(r=>r.mot)?' · Motivo: '+esc(G.items.find(r=>r.mot).mot):''}</span>${ac.length?`<span class="rsa">${ac.slice(0,3).map(r=>r.q+'× '+hl(r.eq)).join(', ')}${ac.length>3?' e mais '+(ac.length-3):''}</span>`:''}</div>${ext.length?`<span class="chip n">${own?'Misto':ext[0].o=='TERCEIRO'?'Terceiro':'Parceiro'}</span>`:''}<span class="chip ${G.s=='ALUGADO'?'wr':G.s=='DEVOLVIDO'?'ok':G.s=='CANCELADO'?'bad':''}">${G.s}</span></div>`}).join('')||'<div class="empty">Nenhuma reserva encontrada.</div>'};
function resOpen(i){const G=RGL[i];if(!G)return;const rows=RESA().filter(r=>rk(r)==G.k),r0=rows[0];
  RN={rm:r0.rm||'',job:r0.job,v:r0.v||'',c:r0.c,d:r0.d||r0.c,s:r0.s,mot:r0.mot||'',l:rows.map(r=>({eq:r.eq,q:r.q,o:r.o&&r.o!='PRÓPRIO'?r.o.toUpperCase():'PRÓPRIO',fn:r.fn||''})),orig:{key:G.k,mot:r0.mot||'',imp:rows.some(r=>RES.includes(r)),own:rows.some(r=>S.res.includes(r))}};resR()}
resDlg=function(){RN={rm:'',job:'',v:'',c:td(),d:td(),s:'RESERVADO',l:[{eq:'',q:1,o:'PRÓPRIO',fn:''}],orig:null,fx:true};resR()};
function tmpOut(fn){const o=RN.orig;if(!o)return fn();const keep=S.res,had=S.rx.includes(o.key);S.res=S.res.filter(r=>rk(r)!=o.key);if(!had)S.rx.push(o.key);try{return fn()}finally{S.res=keep;if(!had)S.rx.splice(S.rx.indexOf(o.key),1)}}
resR=function(){const E=!!RN.orig,d=dias(RN.c,RN.d),act=['RESERVADO','ALUGADO'].includes(RN.s);
  dlg(`<h2>${E?'Reserva'+(RN.rm?' · RM '+esc(RN.rm):''):'Nova reserva'}</h2>
  <div class="g3"><div><label>RM</label><input value="${esc(RN.rm)}" oninput="RN.rm=this.value"></div><div><label>Job / cliente</label><input value="${esc(RN.job)}" oninput="RN.job=this.value"></div>
  <div><label>Carregamento</label><input type="date" value="${RN.c||''}" onchange="RN.c=this.value;resR()"></div><div><label>Devolução</label><input type="date" value="${RN.d||''}" onchange="RN.d=this.value;resR()"></div>
  <div><label>Dias alugados</label><input type="number" min="1" value="${d||''}" onchange="if(RN.c)RN.d=addDays(RN.c,Math.max(1,+this.value||1));resR()"></div>
  <div><label>Status</label><select onchange="RN.s=this.value;resR()">${RSTAT.map(s=>`<option ${s==RN.s?'selected':''}>${s}</option>`).join('')}</select></div></div>
  <datalist id="eqdl">${EQ.map(e=>`<option value="${esc(e.n)}">`).join('')}</datalist>
  <label>Equipamentos (${RN.l.length})</label>${RN.l.map((x,j)=>{const ext=x.o!='PRÓPRIO',kit=kitOf(x.eq),f=!ext&&act&&RN.c&&RN.d&&EQ.some(e=>e.n==x.eq)?tmpOut(()=>use(x.eq,RN.c,RN.d).free):null;
   return `<div style="padding:6px 0;border-top:1px solid var(--ln)"><div style="display:flex;gap:6px;flex-wrap:wrap"><div class="ep" style="flex:2;min-width:180px"><input class="epl" data-j="${j}" ${ext?'list="eqdl"':''} autocomplete="off" value="${esc(x.eq)}" placeholder="${ext?'Nome do equipamento':'Digite parte do nome…'}"></div><input class="rq" style="width:64px" type="number" min="1" value="${x.q}" oninput="RN.l[${j}].q=Math.max(1,+this.value||1);resLiv()" aria-label="Quantidade"><select style="width:auto" onchange="RN.l[${j}].o=this.value;resR()" aria-label="Origem">${ORIG.map(o=>`<option value="${o}" ${o==x.o?'selected':''}>${o=='PRÓPRIO'?'Nosso':o=='TERCEIRO'?'Terceiro':'Parceiro'}</option>`).join('')}</select>${RN.l.length>1?`<button class="btn s" onclick="RN.l.splice(${j},1);resR()" aria-label="Remover">✕</button>`:''}</div>
   ${ext?`<input style="margin-top:6px" placeholder="Fornecedor" value="${esc(x.fn||'')}" oninput="RN.l[${j}].fn=this.value"><div class="sub">Não entra na contagem do seu estoque.</div>`:`<div class="rlv" data-j="${j}">${rlvTxt(j)}</div>`}
   ${kit?`<details><summary class="sub" style="cursor:pointer">Acessórios do kit (${kit.length})</summary>${kit.map(a=>`<div class="sub" style="padding-left:12px">${a[1]*x.q}× ${esc(a[0])}</div>`).join('')}</details>`:''}</div>`}).join('')}
  <div class="steps" style="margin-top:8px"><button class="btn s" onclick="RN.l.push({eq:'',q:1,o:'PRÓPRIO',fn:''});RN.fx=true;resR()">Adicionar equipamento</button></div><div id="rfj"></div>
  <div class="act"><button class="btn" onclick="close_()">Fechar</button><button class="btn p" id="rfSave" onclick="resSave()">${E?'Salvar alterações':'Salvar reserva'}</button></div>`);
  document.querySelectorAll('.epl').forEach(inp=>{const j=+inp.dataset.j;inp.addEventListener('input',()=>{RN.l[j].eq=inp.value});if(RN.l[j].o!='PRÓPRIO')return;epAttach(inp,eqOpts,o=>{RN.l[j].eq=o.v;resR()})});
  if(RN.fx){RN.fx=false;const e=[...document.querySelectorAll('.epl')].pop();if(e&&!e.value)e.focus()}};
resSave=function(){const R=RN;if(!R.job.trim()||!R.c||!R.d){say('Informe job e as duas datas');return}if(R.d<R.c){say('A devolução precisa ser depois do carregamento');return}
  const ls=R.l.filter(x=>String(x.eq||'').trim());if(!ls.length){say('Adicione ao menos um equipamento');return}
  // fechar a reserva (DEVOLVIDO/CANCELADO) não mexe no estoque: nome antigo da planilha não barra
  const fecha=R.orig&&['DEVOLVIDO','CANCELADO'].includes(R.s);
  if(!fecha)for(const x of ls){if(x.o=='PRÓPRIO'&&!EQ.some(e=>e.n==x.eq)){say('Escolha na lista o equipamento: '+x.eq);return}}
  if(['RESERVADO','ALUGADO'].includes(R.s)){const tot={};ls.filter(x=>x.o=='PRÓPRIO').forEach(x=>tot[x.eq]=(tot[x.eq]||0)+x.q);for(const n in tot){const f=tmpOut(()=>livreTrava(n,R.c,R.d));if(f<tot[n]){say('Só há '+Math.max(0,f)+' de '+n+' no período');return}}}
  const o=R.orig,lig=o&&RESA().find(r=>r.orc&&rk(r)==o.key);if(o){if(o.own)S.res=S.res.filter(r=>rk(r)!=o.key);if(o.imp&&!S.rx.includes(o.key))S.rx.push(o.key)}
  ls.forEach(x=>S.res.push({s:R.s,rm:R.rm.trim(),job:R.job.trim(),v:R.v||me(),eq:x.eq,q:x.q,c:R.c,d:R.d,o:x.o,fn:x.o=='PRÓPRIO'?'':(x.fn||''),...(lig?{orc:lig.orc}:{}),...(R.s=='CANCELADO'&&R.mot?{mot:R.mot}:{})}));
  if(R.s=='CANCELADO'&&R.mot=='Sem disponibilidade'&&!(o&&o.mot))ls.filter(x=>x.o=='PRÓPRIO').forEach(x=>S.dem.push({ts:Date.now(),eq:x.eq,q:x.q,mot:R.mot,job:R.job.trim()}));
  ev('Reservas',(o?'Reserva editada: ':'Reserva criada: ')+R.job.trim()+' · '+ls.length+' equip.');if(view=='res'&&!fecha&&R.s!='CANCELADO'&&R.s!='DEVOLVIDO')RF=resAbaDe({s:R.s,rm:R.rm.trim(),job:R.job.trim(),c:R.c,d:R.d});save();close_();render();say(o?'Reserva atualizada':'Reserva salva')};

/* ===== v6: Orçamentos (RM) com PDF no modelo da empresa ===== */
const PDFL='pdf-lib';
const MESES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
let OC=null,OCF=false;
const O=()=>S.orc.find(x=>x.id==OC);
function orcBlank(){return{id:'RM-'+Date.now().toString(36)+Math.random().toString(36).slice(2,4),num:'',rev:'A',cli:'',cliTel:'',job:'',dirProd:'',dirFoto:'',dirCena:'',produtor:'',prodTel:'',eletric:'',maquin:'',resp:'',ini:td(),fim:td(),car:'',uti:'',dev:'',apres:'',obs:'',cliEnd:'',cliCnpj:'',cliIe:'',rep:'',acomp:'',acc:false,items:[{q:1,d:''}],ts:Date.now(),by:me()}}
function orcOpen(id){OC=id;view='orcd';render();scrollTo(0,0)}
function orcNew(){const o=orcBlank();S.orc.unshift(o);save();OCF=true;orcOpen(o.id)}
function orcSet(k,v){const o=O();if(!o)return;o[k]=k=='num'?(v===''?'':Math.max(0,parseInt(v)||0)):v;o.ts=Date.now();save();if(k=='num'||k=='rev'||k=='cli'||k=='job')render()}
function orcItem(j,k,v){const o=O();o.items[j][k]=k=='q'?Math.max(1,parseInt(v)||1):v;save()}
function orcAdd(){O().items.push({q:1,d:''});OCF=true;save();render()}
function orcRm(j){const o=O();o.items.splice(j,1);if(!o.items.length)o.items.push({q:1,d:''});save();render()}
function orcRev(){const o=O(),n=JSON.parse(JSON.stringify(o));n.id='RM-'+Date.now().toString(36);n.raiz=ligacao(o);n.rev=String.fromCharCode((o.rev||'A').charCodeAt(0)+1);n.ts=Date.now();S.orc.unshift(n);ev('RM '+docNo(n),'Nova revisão criada');save();orcOpen(n.id);say('Revisão '+n.rev+' criada')}
function orcDup(){const o=O(),n=JSON.parse(JSON.stringify(o));n.id='RM-'+Date.now().toString(36);n.num='';n.rev='A';delete n.raiz;n.ts=Date.now();S.orc.unshift(n);save();orcOpen(n.id);say('Duplicado. Informe o novo número da RM')}
function orcDelAsk(){const o=O();dlg(`<h2>Excluir RM</h2><div class="sub">RM ${docNo(o)} · ${esc(o.cli||'sem cliente')}. Não dá para desfazer.</div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p bad" onclick="orcDel()">Excluir</button></div>`)}
function orcDel(){const o=O();S.orc=S.orc.filter(x=>x.id!=o.id);ev('RM '+docNo(o),'RM excluída');save();close_();go('orc');say('RM excluída')}
function orcFromRN(){const o=orcBlank();o.num=parseInt(RN.rm)||'';o.job=RN.job||'';o.ini=RN.c||td();o.fim=RN.d||o.ini;o.car=RN.c||'';o.uti=RN.c||'';o.dev=RN.d||'';o.items=RN.l.filter(l=>String(l.eq||'').trim()).map(l=>({q:l.q,d:l.eq}));if(!o.items.length)o.items=[{q:1,d:''}];S.orc.unshift(o);ev('Orçamentos','RM gerada a partir da reserva '+(RN.job||''));save();close_();orcOpen(o.id);say('RM criada. Complete os dados do cliente')}
function orcFromEx(){const x=EX(cx),o=orcBlank(),g={};x.items.forEach(t=>{g[t.eq]=(g[t.eq]||0)+t.qty});o.num=parseInt(x.rm)||'';o.job=x.job||'';o.cli=x.cli||'';o.ini=x.sp||td();o.fim=x.rp||o.ini;o.car=x.sp||'';o.uti=x.sp||'';o.dev=x.rp||'';o.items=Object.keys(g).map(k=>({q:g[k],d:k}));if(!o.items.length)o.items=[{q:1,d:''}];S.orc.unshift(o);save();orcOpen(o.id);say('RM criada a partir da expedição')}
V.orc=function(){const L=S.orc.filter(o=>!SQ.orc||smart(SQ.orc,docNo(o)+' '+o.cli+' '+o.job+' '+o.items.map(i=>i.d).join(' '))).sort((a,b)=>b.ts-a.ts);
  return `<div class="hd"><div><h1>Orçamentos</h1><div class="sub">Remessa de equipamentos em locação, pronta para PDF</div></div><button class="btn p" onclick="orcNew()">Nova RM</button></div>
  ${sbox('orc','Buscar RM, cliente, job ou equipamento',"render();sfocus('orc')")}<div class="card">${L.map(o=>`<div class="row c" onclick="orcOpen(${jsv(o.id)})"><div class="m"><b>RM ${docNo(o)} · ${esc(o.job||o.cli||'Sem título')}</b><span>${esc(o.cli)} · ${fd(o.ini)} → ${fd(o.fim)} · ${o.items.filter(i=>i.d).length} equipamento(s)</span></div><span class="chip">Rev ${esc(o.rev||'A')}</span></div>`).join('')||'<div class="empty">Nenhuma RM ainda. Crie a primeira.</div>'}</div>`};
const OF=(o,l,k,t)=>`<div><label>${l}</label><input ${t?'type="'+t+'"':''} value="${esc(o[k]==null?'':o[k])}" onchange="orcSet(${jsv(k)},this.value)"></div>`;
V.orcd=function(){const o=O();if(!o){view='orc';return V.orc()}
  return `<div class="hd"><div><h1>RM ${docNo(o)}</h1><div class="sub">${esc(o.cli||'Sem cliente')}${o.job?' · '+esc(o.job):''}</div></div><div><button class="btn" onclick="go('orc')">Voltar</button> <button class="btn p" onclick="orcPdf()">Baixar PDF</button></div></div>
  <div class="card"><h3>Documento</h3><div class="g3">${OF(o,'Número da RM','num','number')}${OF(o,'Revisão','rev')}${OF(o,'Início da locação','ini','date')}${OF(o,'Fim da locação','fim','date')}</div></div>
  <div class="card"><h3>Cliente e produção</h3><div class="g3">${OF(o,'Cliente (razão social)','cli')}${OF(o,'Telefone','cliTel')}${OF(o,'Filme / job','job')}${OF(o,'Produtor','produtor')}${OF(o,'Telefone do produtor','prodTel')}${OF(o,'Dir. Produção','dirProd')}${OF(o,'Dir. Fotografia','dirFoto')}${OF(o,'Dir. Cena','dirCena')}${OF(o,'Eletricista','eletric')}${OF(o,'Maquinista','maquin')}${OF(o,'Responsável','resp')}</div></div>
  <div class="card"><h3>Equipamentos (${o.items.filter(i=>i.d).length})</h3>${o.items.map((it,j)=>`<div style="display:flex;gap:6px;margin-top:6px;align-items:center"><input style="width:70px" type="number" min="1" value="${it.q}" onchange="orcItem(${j},'q',this.value)" aria-label="Quantidade"><div class="ep" style="flex:1"><input class="oepl" data-j="${j}" autocomplete="off" value="${esc(it.d)}" placeholder="Digite parte do nome…"></div>${kitOf(it.d)?'<span class="kt">KIT</span>':''}<button class="btn s" onclick="orcRm(${j})" aria-label="Remover">✕</button></div>`).join('')}
  <div class="steps" style="margin-top:10px"><button class="btn s" onclick="orcAdd()">Adicionar equipamento</button></div>
  <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" style="width:auto" ${o.acc?'checked':''} onchange="orcSet('acc',this.checked)"> Listar os acessórios dos kits no documento</label></div>
  <div class="card"><h3>Observações do documento</h3><div class="g3">${OF(o,'Carregamento','car','date')}${OF(o,'Utilização','uti','date')}${OF(o,'Devolução','dev','date')}${OF(o,'Apresentação','apres')}</div><label>Outras observações (uma por linha)</label><textarea onchange="orcSet('obs',this.value)">${esc(o.obs||'')}</textarea><label>Acompanha os equipamentos (um por linha: vai junto, fora da lista)</label><textarea onchange="orcSet('acomp',this.value)" placeholder="01 KIT DE DEMONSTRAÇÃO">${esc(o.acomp||'')}</textarea></div>
  <details class="card"><summary style="cursor:pointer;font-weight:700">Dados do termo de remessa (gerado na expedição, depois da conferência de saída)</summary><div class="g3">${OF(o,'Endereço do cliente','cliEnd')}${OF(o,'CNPJ do cliente','cliCnpj')}${OF(o,'Inscrição estadual do cliente','cliIe')}${OF(o,'Representante legal','rep')}</div></details>
  <div class="steps"><button class="btn" onclick="orcRev()">Nova revisão</button><button class="btn" onclick="orcDup()">Duplicar</button><button class="btn tbad" onclick="orcDelAsk()">Excluir</button></div>`};
const _render4=render;render=function(){_render4();if(view=='orcd'){document.querySelectorAll('.oepl').forEach(inp=>{const j=+inp.dataset.j;inp.addEventListener('change',()=>{O().items[j].d=inp.value;save()});epAttach(inp,eqOpts,o=>{O().items[j].d=o.v;save();render()})});if(OCF){OCF=false;const e=document.querySelector('.oepl:last-of-type'),L=[...document.querySelectorAll('.oepl')].pop();if(L&&!L.value)L.focus()}}};
/* ligações: reserva e expedição */
const _resR2=resR;resR=function(){_resR2();if(RN&&RN.orig){const a=document.querySelector('#dlg .act');if(a){const b=document.createElement('button');b.className='btn';b.textContent='Gerar RM';b.onclick=orcFromRN;a.insertBefore(b,a.firstChild)}}};
const _exd2=V.exd;V.exd=function(){return _exd2().replace('<button class="btn" onclick="exEdit()">Editar</button>','<button class="btn" onclick="exEdit()">Editar</button> <button class="btn" onclick="orcFromEx()">Gerar RM</button>')};
/* administração: dados da empresa */
function coSet(k,v){S.co[k]=v.trim();save();say('Dado da empresa salvo')}
const _adm3=admView;admView=function(){const c=S.co;return _adm3()+`<div class="card"><h3>Dados da empresa nos documentos</h3><div class="sub">Aparecem no rodapé e no termo da RM em PDF.</div><div class="g3">${[['nome','Razão social'],['end','Endereço completo (termo)'],['cnpj','CNPJ'],['ie','Inscrição estadual'],['cidade','Cidade (data do termo)'],['rodape','Rodapé das páginas']].map(a=>`<div><label>${a[1]}</label><input value="${esc(c[a[0]]||'')}" onchange="coSet(${jsv(a[0])},this.value)"></div>`).join('')}</div></div>`};
/* menu */
NAV.splice(NAV.findIndex(n=>n[0]=='res'),0,['orc','Orçamentos','orc']);
TABS.splice(0,TABS.length,...NAV.map(n=>[n[0],n[1]]).filter(n=>n[0]!='chat'&&n[0]!='adm'&&n[0]!='dash'));
/* ===== gerador de PDF no modelo da RM ===== */
const WAX=new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
const wa=s=>String(s==null?'':s).replace(/[\r\n\t]+/g,' ').split('').map(c=>{const k=c.charCodeAt(0);return(k>=32&&k<=255&&k!=127)||WAX.has(c)?(k==160?' ':c):'?'}).join('');
const TERMO=[
 "{LOC}, com sede à {LOCEND}, inscrita no C.N.P.J. MF n° {LOCCNPJ} - Inscrição Estadual n° {LOCIE} neste ato intitulada LOCADORA, e {CLI}, com sede à {CLIEND}, inscrita no C.N.P.J. MF n° {CLICNPJ} - Inscrição Estadual n° {CLIIE} de ora em diante denominada LOCATÁRIA, neste ato representada por {REP} têm entre si CONTRATO DE LOCAÇÃO ajustado.",
 "A LOCADORA, pelo presente, declara para os devidos fins, e nos termos da Lei, que conforme disposto em seu CONTRATO, tem por objeto social, locação de bens móveis próprios não equipados ou compreendidos na Lei 6.099/74.",
 "Desta forma, por tratar-se única e exclusivamente de atividade destinada à locação de equipamentos de bem móveis pertencentes a seu ativo imobilizado, não é o contribuinte do ICMS, conforme disposto no artigo Lei nº 6.374, de 01 03 1.989 (DOE 02 03 1.989), artigo 4º, veja-se:",
 "CAPÍTULO II - dos benefícios fiscais - SEÇÃO I da não incidência.",
 "Artigo 4º - o imposto não incide sobre: (redação dada ao artigo pela Lei 10.619/00, de 19/07/2000; doe 20/07/2000):",
 "(...)",
 "VIII - a saída de máquinas, equipamentos, ferramentas ou objetos de uso do contribuinte, bem como de suas partes e peças, com destino a outro estabelecimento para lubrificação, limpeza, revisão, conserto, restauração ou recondicionamento ou em razão de empréstimo ou locação, desde que os referidos bens voltem ao estabelecimento de origem. (destacamos)",
 "Nesse sentido, está dispensada da inscrição estadual, bem com da emissão da respectiva nota fiscal, quando a realização das operações descritas acima.",
 "Assim, DECLARA para os devidos fins que os bens relacionados na Remessa de Equipamentos de Locação de número {DOC}, serão transportados para o destinatário abaixo qualificado, a título de locação, devendo retornar ao estabelecimento da locadora, ora o remetente, na data e no prazo determinado."];
async function rmPdf(o,soTermo){
  const{PDFDocument,StandardFonts,rgb}=PDFLib,doc=await PDFDocument.create(),F=await doc.embedFont(StandardFonts.Helvetica),B=await doc.embedFont(StandardFonts.HelveticaBold);
  const u8=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0)),L1=await doc.embedJpg(u8(LOGO1)),L2=await doc.embedJpg(u8(LOGO2));
  const co=S.co,W=595.32,H=841.92,K=rgb(0,0,0),no=docNo(o),now=new Date(),dd=now.toLocaleDateString('pt-BR'),tt=now.toLocaleTimeString('pt-BR',{hour12:false});let pg,pn=0;const LIM=772;
  const tw=(t,sz,b)=>(b?B:F).widthOfTextAtSize(wa(t),sz);
  const T=(t,x,base,sz,b)=>{t=wa(t);if(!t.trim())return;pg.drawText(t,{x,y:H-base,size:sz,font:b?B:F,color:K})};
  const TC=(t,cx,base,sz,b)=>T(t,cx-tw(t,sz,b)/2,base,sz,b),TR=(t,rx,base,sz,b)=>T(t,rx-tw(t,sz,b),base,sz,b);
  const R=(x0,t,x1,b)=>pg.drawRectangle({x:x0,y:H-b,width:x1-x0,height:b-t,borderColor:K,borderWidth:.7});
  const LN=(x0,y0,x1,y1)=>pg.drawLine({start:{x:x0,y:H-y0},end:{x:x1,y:H-y1},thickness:.7,color:K});
  const fit=(t,mw,sz,b)=>{t=wa(t);if(tw(t,sz,b)<=mw)return t;while(t.length>1&&tw(t+'…',sz,b)>mw)t=t.slice(0,-1);return t+'…'};
  const wrap=(t,mw,sz,b)=>{const out=[];wa(t).split(/\s+/).filter(Boolean).forEach(w=>{const l=out.length?out[out.length-1]:null;if(l!=null&&tw(l+' '+w,sz,b)<=mw)out[out.length-1]=l+' '+w;else out.push(w)});return out.length?out:['']};
  const foot=()=>TC(co.rodape,298.1,796.2,8.6);
  function head1(){pg=doc.addPage([W,H]);pn++;R(28.4,17.9,567.8,93.7);R(30.6,20,149.9,91.6);R(151.2,20,490.6,91.6);R(492,20,565.8,91.6);
    pg.drawImage(L1,{x:33.4,y:H-88.7,width:113.5,height:65.8});TC('Remessa de Equipamentos em Locação',320.9,47.9,12.9,1);TC(no,320.9,73.7,12.9,1);
    TC(dd,528.6,48.6,7.2);TC(tt,528.6,58,7.2);TC('Pág. '+pn,528.6,67.2,7.2);foot()}
  const thead=top=>{R(28.4,top,567.8,top+18.5);LN(66.4,top,66.4,top+18.5);T('Qtde.',33.4,top+12.7,10.6,1);TC('Descrição do Equipamento',316.9,top+12.7,10.6,1);return top+18.5};
  if(!soTermo){head1();
  R(28.4,109.8,567.8,219.7);
  const cl=wrap(o.cli||'',203,10.6,1).slice(0,2),b0=131.05-(cl.length-1)*6.35;cl.forEach((t,i)=>T(t,93,b0+i*12.7,10.6,1));T('Cliente:',33.4,131,10.6,1);
  [['Telefone:',o.cliTel,153],['Filme:',o.job,168],['Dir Prod.:',o.dirProd,182.9],['Dir Foto.:',o.dirFoto,197.8],['Dir Cena:',o.dirCena,212.6]].forEach(a=>{T(a[0],33.4,a[2],10.6);T(fit(a[1]||'',205,10.6),93,a[2],10.6)});
  [['Produtor:',o.produtor,131],['Telefone:',o.prodTel,145.9],['Eletric.:',o.eletric,175.8],['Maquin.:',o.maquin,190.7],['Resp Res.:',o.resp,205.6]].forEach(a=>{T(a[0],301.7,a[2],10.6);T(fit(a[1]||'',200,10.6),361.3,a[2],10.6)});
  T('Período da Locação:',29.2,240.2,10.6,1);T(d8(o.ini)+' a '+d8(o.fim),163.9,240.2,10.6);T('Equipamentos',28.4,263.6,10.6,1);
  // modelo 2026-12-23: ordem alfabética, acessórios (se listados) como linhas normais, nomes iguais somam
  let ty=thead(276.5);const rows=linhasRM(o.items,{acc:!!o.acc,kitOf});
  rows.forEach(r=>{if(ty+17>LIM){head1();ty=thead(109.8)}R(28.4,ty,567.8,ty+17);LN(66.4,ty,66.4,ty+17);TR(String(r.q),r.sub?64.1:64.1,ty+12,r.sub?9.2:10.6);T(fit(r.d,r.sub?478:488,r.sub?9.2:10.6),r.sub?78:68.9,ty+12,r.sub?9.2:10.6);ty+=17});
  const p1=wrap('Os equipamentos encontram-se segurados dentro de nossa sede, somente serão liberados mediante confirmação da locação por e-mail, em transporte adequado de forma a serem bem acondicionados, para evitar danos. Sujeito a análise da expedição.',530,10.6),p2=wrap('É responsabilidade do cliente o seguro contra roubo e acidentes durante todo o prazo da locação.',530,10.6);
  // quadro das observações: blocos separados por linha em branco; continua na página seguinte se não couber
  const LH=12.05,N=[],add=(t,dy,bo)=>N.push({t,dy,bo});p1.forEach((l,i)=>add(l,i?LH:16.2));p2.forEach((l,i)=>add(l,i?LH:22));
  const blocos=obsRM(o);if(blocos.length){add('Observações:',22.1,1);blocos.forEach((bl,j)=>bl.forEach((x,i)=>wrap(x,526,10.6).forEach((l,k)=>add(l,i||k?LH:j?LH*2:12.7))))}
  let top=ty+24.1;if(top+16.2+8.6>LIM){head1();top=109.8}let y=top,pri=true;
  for(const n of N){let ny=y+(pri?16.2:n.dy);if(ny+8.6>LIM){R(28.4,top,567.8,y+8.6);head1();top=109.8;ny=top+16.2}T(n.t,34.8,ny,10.6,n.bo);y=ny;pri=false}
  R(28.4,top,567.8,y+8.6);let st=y+8.6+9.8;if(st+190.1>LIM){head1();st=109.8}
R(28.4,st,567.8,st+190.1);
  T('Devolução: ____/____/________, ______ hs',326.5,st+15.5,10.6,1);T('Retirada: ____/____/________, ______ hs',63.8,st+31.1,10.6,1);
  T('Declaro que o equipamento acima descrito foi devolvido:',302.4,st+38.3,10.6);T('Declaro ter retirado todo o equipamento acima descrito,',34.1,st+53.9,10.6);T('em perfeito estado de funcionamento.',34.1,st+65.9,10.6);
  T('[__] Completo e em perfeito estado.',302.4,st+60.3,10.6);T('[__] Com as ressalvas descritas na D.E.I.',302.4,st+72.3,10.6);
  T('______________________________________',56,st+97.8,10.6);T('______________________________________',324.4,st+104.2,10.6);
  [['Nome:',121.9,128.3],['RG:',143.9,150.3],['VEÍCULO:_____________PLACA:_____________',165.9,172.3]].forEach(a=>{T(a[0],34.1,st+a[1],10.6);T(a[0],302.4,st+a[2],10.6)});
  }
  /* termo de remessa: documento à parte, gerado na expedição depois da conferência de saída (2026-12-23) */
  if(soTermo){pg=doc.addPage([W,H]);R(28.4,9.7,567.8,80.5);LN(136.65,9.7,136.65,80.5);LN(459.6,9.7,459.6,54.7);LN(136.65,54.7,567.8,54.7);
  pg.drawImage(L2,{x:50.4,y:H-76.9,width:63.8,height:63.7});TC('Página :',513.9,24.5,8.5,1);TC('Termo de Declaração de Remessa de Locação',298.1,36.6,11.3,1);TC('N° Doc.: '+no,513.5,45.7,8.5,1);
  const iss=new Date();T(' '+co.cidade+', '+String(iss.getDate()).padStart(2,'0')+' de '+MESES[iss.getMonth()]+' de '+iss.getFullYear(),142.6,70.6,9.2);
  const tl='DECLARAÇÃO DE REMESSA DE LOCAÇÃO DE BENS MÓVEIS',tx=298.05-tw(tl,9.2)/2;T(tl,tx,109.6,9.2);LN(tx,110.9,tx+tw(tl,9.2),110.9);
  const blank=s=>String(s||'').trim()||'________________';
  const map={LOC:co.nome,LOCEND:co.end,LOCCNPJ:co.cnpj,LOCIE:co.ie,CLI:o.cli,CLIEND:o.cliEnd,CLICNPJ:o.cliCnpj,CLIIE:o.cliIe,REP:o.rep,DOC:no};
  let tb=130.8;TERMO.forEach(p=>{const t=p.replace(/\{(\w+)\}/g,(m,k)=>blank(map[k]));const L=wrap(t,539,9.2);L.forEach((l,i)=>T(l,28.4,tb+i*11.35,9.2));tb+=(L.length-1)*11.35+21.2});
  T(co.nome,28.4,tb+11.5,9.2);foot()}
  return await doc.save()}
async function orcPdf(){const o=O();if(!o)return;if(!String(o.cli||'').trim()||!o.items.some(i=>String(i.d||'').trim())){say('Informe o cliente e ao menos um equipamento');return}
  let dl=null;try{dl=DL}catch(e){}if(!dl){say('Download indisponível neste ambiente');return}
  say('Gerando PDF…');try{await lib(PDFL)}catch(e){say('Não consegui carregar o gerador de PDF');return}
  let bytes;try{bytes=await rmPdf(o)}catch(e){say('Falha ao montar o PDF: '+(e&&e.message?e.message.slice(0,60):''));return}
  try{await dl.save({filename:'RM-'+docNo(o).replace('/','-')+'.pdf',data:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)});say('PDF gerado');ev('RM '+docNo(o),'PDF gerado');save()}catch(e){if(e&&e.code=='declined')return;say('Falha ao salvar o PDF')}}

/* ===== v7: chat por setor, conferência por linha (cores e categorias), alertas de compra pulsantes ===== */
/* ---- chat exclusivo por setor ---- */
const SEC=['Locação','Expedição','Estoque','Manutenção','Compras','Diretoria','Gestão'];
CH.length=0;SEC.forEach(c=>CH.push(c));
const mySec=()=>U.admin?'Gestão':U.f;
function convMsgs(ch){const me_=mySec();
  if(ch=='Tudo')return U.admin?M.slice():[];
  if(ch=='Avisos')return M.filter(m=>m.by=='Sistema'&&(U.admin||m.ch==me_));
  if(U.admin)return M.filter(m=>m.ch==ch||m.f==ch);
  return M.filter(m=>m.by!='Sistema'&&((m.f==me_&&m.ch==ch)||(m.f==ch&&m.ch==me_)))}
msgsHtml=function(ch){const rm=ch.startsWith('RM '),L=rm?M.filter(m=>m.ch==ch):convMsgs(ch);
  return L.map(m=>`<div class="mb ${m.by==me()?'me':''}"><small>${esc(m.by)}${m.f?' · '+esc(m.f):''}${U&&U.admin&&!rm?' → '+esc(m.ch):''} · ${hm(m.ts)}</small>${esc(m.t)}</div>`).join('')||'<div class="empty">Sem mensagens.</div>'};
chatBox=function(ch,s){const ro=ch=='Avisos'||ch=='Tudo';
  return `<div class="chat"><div class="ml" data-ch="${esc(ch)}">${msgsHtml(ch)}</div>${ro?'':`<div class="cin"><input id="cm${s}" placeholder="Mensagem para ${esc(ch)}" onkeydown="if(event.key=='Enter')send(${jsv(ch)},${jsv(s)})"><button class="btn p" onclick="send(${jsv(ch)},${jsv(s)})">Enviar</button></div>`}</div>`};
send=function(ch,s){const i=$('#cm'+s);if(!i)return;const t=i.value.trim();if(!t||ch=='Avisos'||ch=='Tudo')return;const m={ch,t,by:me(),f:mySec(),ts:Date.now()};i.value='';
  if(CDB)CDB.add(m).catch(()=>say('Falha ao enviar'));else{M.push(m);try{localStorage.setItem(KEY+'m',JSON.stringify(M))}catch(e){}ml()}};
fab=function(){const f=$('#fab');f.hidden=isG();if(isG())return;const opts=SEC.filter(c=>c!=mySec()).concat(['Avisos']);if(!opts.includes(PCH))PCH=opts[0];
  $('#fb').innerHTML=ic('chat')+'<b id="bg" hidden></b>';$('#fp').innerHTML=`<select style="margin-bottom:8px" onchange="PCH=this.value;fab();fabT(1)">${opts.map(c=>`<option ${c==PCH?'selected':''}>${c}</option>`).join('')}</select>${chatBox(PCH,'p')}`;badge()};
badge=function(){const b=$('#bg');if(!b||!U)return;const n=$('#fab').classList.contains('o')?0:M.filter(m=>m.ts>seen&&m.by!=me()&&m.ch==mySec()).length;b.hidden=!n;b.textContent=n};
V.chat=function(){const tabs=U.admin?['Tudo'].concat(SEC,['Avisos']):SEC.filter(c=>c!=mySec()).concat(['Avisos']);if(!tabs.includes(CHN))CHN=tabs[0];
  return `<div class="hd"><div><h1>Chat</h1><div class="sub">${U.admin?'Você vê as conversas de todos os setores':'Conversas do seu setor com os demais'}</div></div></div><div class="tabs">${tabs.map(c=>`<button class="${c==CHN?'on':''}" onclick="CHN=${jsv(c)};render()">${c}</button>`).join('')}</div><div class="card">${chatBox(CHN,'g')}</div>`};
/* ---- categorias ---- */
/* ---- conferência por linha ---- */
const LSN={conf:'Confirmado',qtd:'Quantidade alterada',canc:'Cancelado',obs:'Observação'};
const phk=x=>x.phase=='SEPARACAO'?'p':(x.phase=='CONFERINDO_RETORNO'||x.phase=='ENCERRADA')?'r':'s',lnEdit=x=>['SEPARACAO','CONFERINDO_SAIDA','CONFERINDO_RETORNO'].includes(x.phase);
function getL(t,idx,k){return idx=='m'?((t.cf||{})[k]||null):(((t.ac||{})[idx]||{})[k]||null)}
function putL(t,idx,k,o){if(idx=='m'){t.cf=t.cf||{};if(o)t.cf[k]=o;else delete t.cf[k]}else{t.ac=t.ac||{};t.ac[idx]=t.ac[idx]||{};if(o)t.ac[idx][k]=o;else delete t.ac[idx][k]}}
function lines(x,k){const out=[];x.items.forEach(t=>{const m=getL(t,'m',k);out.push({t,idx:'m',L:m});if(m&&m.st=='canc')return;(kitOf(t.eq,t)||[]).forEach((a,j)=>out.push({t,idx:String(j),L:getL(t,String(j),k)}))});return out}
const countPend=(x,k)=>lines(x,k).filter(l=>!l.L).length;
function lnCtx(tid,idx){const x=EX(cx),t=x.items.find(i=>i.id==tid);return{x,t,k:phk(x),L:getL(t,idx,phk(x)),idx}}
function lnPhoto(t,x,k){return !t.unit||P.some(p=>p.item==t.id&&p.ex==x.id&&p.kind==(k=='s'?'saida':'retorno'))}
function lnApply(x,t,idx,k,o){const prev=getL(t,idx,k);putL(t,idx,k,o);
  if(idx=='m'){if(prev&&prev.st=='canc'&&(!o||o.st!='canc')){if(t.es=='Cancelado')t.es='';if(t.er=='Cancelado')t.er=''}
    if(o){const E=k=='s'?'es':'er';
      if(o.st=='canc'){if(k=='s'){t.es='Cancelado';t.er='Cancelado'}else t.er=({'Faltante':'Falta peça','Manutenção':'Avaria'})[o.m]||'Cancelado'}
      else if(!t[E])t[E]='OK';
      if(o.st=='obs'&&o.o){t[k=='s'?'os_o':'or_o']=o.o}}}
  else{const key=k=='s'?'ck_s':'ck_r';t[key]=t[key]||{};t[key][idx]=!!(o&&o.st=='conf')}
  ev(t.eq,(idx=='m'?'Item':'Acessório '+((kitOf(t.eq,t)||[])[+idx]||[''])[0])+' '+(k=='s'?'(saída)':'(retorno)')+': '+(o?LSN[o.st]+(o.m?' · '+o.m:''):'limpo')+' · RM '+x.rm);save();render()}
function lnConf(tid,idx){const c=lnCtx(tid,idx);if(!lnEdit(c.x))return;
  if(c.L&&c.L.st=='conf'){lnApply(c.x,c.t,idx,c.k,null);return}
  if(idx=='m'&&!lnPhoto(c.t,c.x,c.k)){say('Unidade rastreada: tire ao menos 1 foto antes de confirmar');itemDlg(tid);return}
  lnApply(c.x,c.t,idx,c.k,{st:'conf',by:me(),ts:Date.now()})}
function lnQtd(tid,idx){const c=lnCtx(tid,idx);if(!lnEdit(c.x))return;if(idx=='m'&&c.t.unit){say('Item rastreado por unidade: a quantidade é sempre 1');return}
  const q0=idx=='m'?c.t.qty:accQ(c.x,c.t,idx),cur=c.L&&c.L.st=='qtd'?c.L.q:q0,nm_=idx=='m'?c.t.eq:kitOf(c.t.eq,c.t)[+idx][0];
  dlg(`<h2>Alterar quantidade</h2><div class="sub">${esc(nm_)} · quantidade prevista: ${c.L&&c.L.q0!=null?c.L.q0:q0}</div><label>Nova quantidade</label><input id="lq" type="number" min="0" value="${cur}"><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="lnQtdGo(${jsv(tid)},${jsv(idx)})">Salvar</button></div>`)}
function lnQtdGo(tid,idx){const c=lnCtx(tid,idx),q=Math.max(0,parseInt($('#lq').value)||0);
  if(idx=='m'){const old=c.t.qty,base=c.L&&c.L.q0!=null?c.L.q0:old;if(q<1){say('Para tirar o item, use Retirar (antes da saída) ou Cancelado (com motivo)');return}
    if(q>old){const f=livreTrava(c.t.eq,c.x.sp||td(),c.x.rp||c.x.sp||td());if(f+old<q){say('Só há '+Math.max(0,f+old)+' disponível');return}}
    c.t.oq=c.t.oq||old;c.t.qty=q;lnApply(c.x,c.t,idx,c.k,{st:'qtd',q0:base,q,by:me(),ts:Date.now()})}
  else{const base=c.L&&c.L.q0!=null?c.L.q0:accQ(c.x,c.t,idx);lnApply(c.x,c.t,idx,c.k,{st:'qtd',q0:base,q,by:me(),ts:Date.now()})}
  close_();say('Quantidade alterada')}
function lnCanc(tid,idx){const c=lnCtx(tid,idx);if(!lnEdit(c.x))return;const n=idx=='m'?c.t.eq:kitOf(c.t.eq,c.t)[+idx][0];
  dlg(`<h2>Cancelar item</h2><div class="sub">${esc(n)}</div><div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">${['Cancelado pelo cliente','Faltante','Manutenção'].map(m=>`<button class="btn" style="text-align:left;padding:12px 16px" onclick="lnCancGo(${jsv(tid)},${jsv(String(idx))},${jsv(m)})">${m}</button>`).join('')}</div><div class="act"><button class="btn" onclick="close_()">Voltar</button></div>`)}
function lnCancGo(tid,idx,m){const c=lnCtx(tid,idx),n=idx=='m'?c.t.eq:kitOf(c.t.eq,c.t)[+idx][0];
  lnApply(c.x,c.t,idx,c.k,{st:'canc',m,by:me(),ts:Date.now()});
  const msg='RM '+c.x.rm+' · '+n+(idx!='m'?' (acessório de '+c.t.eq+')':'')+' · '+m;
  if(m=='Cancelado pelo cliente')postSys('Locação','Cancelado pelo cliente: '+msg);
  else if(m=='Faltante'){postSys('Estoque','Faltante: '+msg);postSys('Locação','Faltante: '+msg)}
  else{postSys('Manutenção','Enviado à manutenção: '+msg);
    if(idx=='m'&&!S.mt.some(x=>x.eq==c.t.eq&&x.rm==c.x.rm&&x.st!='Concluído'))S.mt.unshift({id:Date.now()+Math.floor(Math.random()*999),eq:c.t.eq,qty:c.t.qty,obs:'Retirado da RM '+c.x.rm+' na conferência',st:'Entrada',ent:td(),rm:c.x.rm,by_in:me(),rec:'',hist:[{ts:Date.now(),st:'Entrada',by:me()}]})}
  save();close_();say(m)}
function lnObs(tid,idx){const c=lnCtx(tid,idx);if(!lnEdit(c.x))return;const n=idx=='m'?c.t.eq:kitOf(c.t.eq,c.t)[+idx][0];
  dlg(`<h2>Observações</h2><div class="sub">${esc(n)}</div><textarea id="lo" style="margin-top:10px" placeholder="Ex.: arranhão na lateral, cabo curto…">${esc(c.L&&c.L.o||'')}</textarea><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="lnObsGo(${jsv(tid)},${jsv(idx)})">Salvar</button></div>`)}
function lnObsGo(tid,idx){const c=lnCtx(tid,idx),o=$('#lo').value.trim();if(!o){say('Escreva a observação');return}lnApply(c.x,c.t,idx,c.k,{st:'obs',o,by:me(),ts:Date.now()});close_();say('Observação salva')}
function bulkConf(items,onlyMain){const x=EX(cx),k=phk(x);let skip=0,n=0;items.forEach(t=>{const m=getL(t,'m',k);if(m&&m.st=='canc')return;
  if(!m){if(!lnPhoto(t,x,k)){skip++;return}putL(t,'m',k,{st:'conf',by:me(),ts:Date.now()});const E=k=='s'?'es':'er';if(!t[E])t[E]='OK';n++}
  if(!onlyMain)(kitOf(t.eq,t)||[]).forEach((a,j)=>{if(!getL(t,String(j),k)){putL(t,String(j),k,{st:'conf',by:me(),ts:Date.now()});const key=k=='s'?'ck_s':'ck_r';t[key]=t[key]||{};t[key][j]=true;n++}})});
  ev('RM '+x.rm,n+' linha(s) confirmadas em lote');save();render();say(n+' confirmada(s)'+(skip?' · '+skip+' sem foto obrigatória':''))}
function lnConfAll(tid){const x=EX(cx);bulkConf(x.items.filter(t=>t.id==tid),false)}
function catConf(c){const x=EX(cx);bulkConf(x.items.filter(t=>catOf(t.eq,eqf(t.eq).t)==c),false)}
function confPend(){bulkConf(EX(cx).items,false)}
let EXCAT='';
const LIC=(o=>{for(const k in o)o[k]=`<svg viewBox="0 0 24 24" aria-hidden="true">${o[k]}</svg>`;return o})({conf:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',qtd:'<path d="M12 4v8M8 8h8M8 18h8"/>',canc:'<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',obs:'<path d="M4 5h16v11H9.5L5 20v-4H4z"/>',foto:'<path d="M4 8.5h3.2L9 6h6l1.8 2.5H20V19H4z"/><circle cx="12" cy="13.5" r="3.2"/>'});
const cfProg=c=>{const tot=c.conf+c.qtd+c.canc+c.obs+c.pend,dec=tot-c.pend,ex=[[c.qtd,'qtd alterada'],[c.canc,'cancelado(s)'],[c.obs,'com observação']].filter(e=>e[0]).map(e=>e[0]+' '+e[1]);
  return `<div class="cfp"><span class="cfb" aria-hidden="true"><i style="width:${tot?Math.round(dec*100/tot):0}%"></i></span><span><b>${dec} de ${tot} decididos</b>${ex.length?' · '+ex.join(' · '):''}</span></div>`};
function lnRow(x,t,idx,k,ed){const isM=idx=='m',a=isM?null:kitOf(t.eq,t)[+idx],L=getL(t,idx,k)||{},st=L.st||'',q=isM?t.qty:(L.st=='qtd'&&L.q0!=null?L.q0:accQ(x,t,idx));
  return `<div class="li ${st} ${isM?'':'sub'}"><div class="lh"><span class="nmx">${isM?q+'× '+nm(t.eq):q+'× '+esc(a[0])}</span>${st&&st!='conf'?`<span class="lt ${st}">${LSN[st]}</span>`:''}${isM&&st!='canc'?[t.es,t.er].filter(v=>v&&v!='OK'&&v!='Cancelado').map(v=>chipS(v)).join('')+((n=>n?`<span class="chip n">${n} foto${n>1?'s':''}</span>`:'')(P.filter(p=>p.item==t.id&&p.ex==x.id).length)):''}</div>
  ${st=='qtd'?`<div class="sub">Quantidade: ${L.q0} → <b>${L.q}</b></div>`:''}${st=='canc'&&L.m?`<div class="sub">${esc(L.m)}</div>`:''}${L.o?`<div class="sub">${esc(L.o)}</div>`:''}
  ${ed||isM?`<div class="lb">${ed?[['conf','lnConf','Confirmado'],['qtd','lnQtd','Alterar quantidade'],['canc','lnCanc','Cancelado'],['obs','lnObs','Observações']].map(([c,f,n])=>`<button class="b-${c} ${st==c?'on':''}" onclick="${f}(${jsv(t.id)},${jsv(idx)})" aria-label="${n}" title="${n}">${LIC[c]}</button>`).join(''):''}${isM?`<button class="b-foto" onclick="itemDlg(${jsv(t.id)})" aria-label="Estado e fotos" title="Estado e fotos">${LIC.foto}</button>`:''}</div>`:''}</div>`}
function itemsCard(x){const k=phk(x),ed=lnEdit(x),all=lines(x,k),cnt={conf:0,qtd:0,canc:0,obs:0,pend:0};all.forEach(l=>{cnt[l.L?l.L.st:'pend']++});
  const groups={};x.items.forEach(t=>{const c=catOf(t.eq,eqf(t.eq).t);(groups[c]=groups[c]||[]).push(t)});const cats=CATS.filter(c=>groups[c]);
  const pendIn=ts=>lines(Object.assign({},x,{items:ts}),k).filter(l=>!l.L).length;
  const show=cats.filter(c=>!EXCAT||(EXCAT=='#p'?pendIn(groups[c])>0:EXCAT==c));
  const chips=[['','Todas'],['#p','Pendentes ('+cnt.pend+')']].concat(cats.map(c=>[c,c+' ('+groups[c].length+')']));
  return `<div class="card"><h3>Conferência ${k=='r'&&x.phase=='CONFERINDO_RETORNO'?'de retorno':'de saída'} · ${x.items.length} equipamento(s)</h3>
  ${cfProg(cnt)}
  ${x.phase=='EM_CAMPO'?'<div class="sub">Alugado: a conferência de saída fica registrada e só pode ser alterada no retorno.</div>':''}
  <div class="steps" style="margin:10px 0">${chips.map(c=>`<button class="btn s ${EXCAT==c[0]?'p':''}" onclick="EXCAT=${jsv(c[0])};render()">${esc(c[1])}</button>`).join('')}${ed&&cnt.pend?'<button class="btn s" onclick="confPend()">Confirmar todos os pendentes</button>':''}</div>
  ${show.map(c=>{const ts=groups[c],tot=lines(Object.assign({},x,{items:ts}),k),done=tot.filter(l=>l.L).length;
   return `<div class="cath"><b>${c}</b><span class="sub">${done}/${tot.length} decididos</span>${ed&&done<tot.length?`<button class="btn s" onclick="catConf(${jsv(c)})">Confirmar categoria</button>`:''}</div>`+ts.map(t=>{const kit=kitOf(t.eq,t),mc=getL(t,'m',k),mainCanc=mc&&mc.st=='canc';
    return `<div class="lg">${lnRow(x,t,'m',k,ed)}${kit&&!mainCanc?`<button class="acb" onclick="accDlg(${jsv(t.id)})">Acessórios ${kit.filter((_,j)=>getL(t,String(j),k)).length}/${kit.length} <span aria-hidden="true">›</span></button>`:''}${kit?trilhaAcc(t,kit,k):''}</div>`}).join('')}).join('')||'<div class="empty">Nenhum item nesta categoria.</div>'}
  ${!x.items.length?'<div class="empty">Adicione os equipamentos desta saída.</div>':''}</div>`}
const _exd7=V.exd;V.exd=function(){const s=_exd7(),x=EX(cx);if(!x)return s;const a=s.indexOf('<div class="card"><h3>Itens ('),b=s.indexOf('<div class="card"><h3>Chat desta');if(a<0||b<0)return s;return s.slice(0,a)+itemsCard(x)+s.slice(b)};
const _adv7=advance;advance=function(){const x=EX(cx);if(x&&(x.phase=='CONFERINDO_SAIDA'||x.phase=='CONFERINDO_RETORNO')){const n=countPend(x,x.phase=='CONFERINDO_SAIDA'?'s':'r');if(n){say(n+' linha(s) sem decisão: confirme, altere, cancele ou observe');return}}_adv7()};
/* ---- alertas de compra pulsantes ---- */
poCheck=function(){let ch=false;S.po.filter(poOpen).forEach(p=>{const s=poSla(p),k=p.st+':'+s.st;if(s.st!='ok'&&p.al!=k){p.al=k;const m=(s.st=='bad'?'ATRASO DE COMPRA: ':'Atenção, compra perto do prazo: ')+p.piece+' ×'+p.qty+' ('+p.eq+') · '+p.st+' · '+s.txt;postSys('Compras',m);if(s.st=='bad'){postSys('Expedição',m);postSys('Manutenção',m)}ch=true}});if(ch)save()};
const _poV=V.po;V.po=function(){let s=_poV();const n=unseenPO().length;
  s=s.replace(/<div class="card" style="background:var\(--bads\);color:var\(--bad\)"><b>\d+ pedido\(s\) atrasado\(s\)<\/b>[^<]*<\/div>/,n?`<div class="card pulse" style="background:var(--bads);color:var(--bad);cursor:pointer" onclick="poSeenDlg()"><b>${n} atraso(s) de compra sem visualização</b> · toque para confirmar que viu</div>`:(S.po.some(p=>poOpen(p)&&poSla(p).st=='bad')?'<div class="card" style="background:var(--bads);color:var(--bad)"><b>Há pedidos atrasados</b> já visualizados. Os mais atrasados vêm primeiro.</div>':''));
  unseenPO().forEach(p=>{s=s.replace(new RegExp('(<div class="row c" onclick="poDet\\(\''+p.id+'\'\\)">[\\s\\S]*?)<span class="chip bad">Atrasado</span>'),'$1<span class="chip bad pulse" onclick="event.stopPropagation();poSeenDlg()" style="cursor:pointer">Atrasado · marcar visto</span>')});return s};
const _render7=render;render=function(){_render7();if(U){const nb=document.querySelector('#nav button[onclick=\'go("po")\']');if(nb&&unseenPO().length)nb.classList.add('pulse')}};

/* ===== v8: assistente de ajuda, harmonia visual e acessibilidade ===== */
let LID=0;
const A11={z:1,hc:0,rm:0};try{Object.assign(A11,JSON.parse(localStorage.getItem(KEY+'a11')||'{}'))}catch(e){}
function a11Apply(){const r=document.documentElement;r.style.setProperty('--z',A11.z);r.classList.toggle('hc',!!A11.hc);r.classList.toggle('rmo',!!A11.rm)}
function a11Set(k,v){A11[k]=v;try{localStorage.setItem(KEY+'a11',JSON.stringify(A11))}catch(e){}a11Apply();hpAcc()}
a11Apply();
/* seletor de equipamento com teclado (setas, Enter, Esc) */
epAttach=function(inp,getOpts,onpick){
  const box=document.createElement('div'),bid='el'+(++LID);box.className='el';box.id=bid;box.setAttribute('role','listbox');box.hidden=true;inp.parentNode.appendChild(box);
  inp.setAttribute('role','combobox');inp.setAttribute('aria-autocomplete','list');inp.setAttribute('aria-controls',bid);inp.setAttribute('aria-expanded','false');let act=-1;
  const hide=()=>{box.hidden=true;inp.setAttribute('aria-expanded','false');inp.removeAttribute('aria-activedescendant')};
  const setAct=k=>{act=k;const bs=[...box.querySelectorAll('button')];bs.forEach((b,i)=>{b.classList.toggle('act',i==k);b.setAttribute('aria-selected',i==k?'true':'false')});if(bs[k]){inp.setAttribute('aria-activedescendant',bs[k].id);bs[k].scrollIntoView({block:'nearest'})}};
  const show=()=>{const L=buscar(inp.value,getOpts()).map(o=>({o}));
    box.innerHTML=L.map((x,k)=>`<button type="button" role="option" id="${bid}-${k}" data-k="${k}"><span style="display:block">${esc(x.o.t)}${kitOf(x.o.t)?'<span class="kt">KIT</span>':''}</span><small>${esc(x.o.sub||'')}</small></button>`).join('')||'<div class="sub" style="padding:10px">Nada parecido</div>';
    box._L=L;box.hidden=false;inp.setAttribute('aria-expanded','true');act=-1};
  inp.addEventListener('input',show);inp.addEventListener('focus',()=>{try{inp.select()}catch(e){}show()});
  box.addEventListener('mousedown',e=>e.preventDefault());
  box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const o=box._L[+b.dataset.k].o;hide();onpick(o)});
  inp.addEventListener('blur',()=>setTimeout(hide,180));
  inp.addEventListener('keydown',e=>{const n=(box._L||[]).length;
    if(e.key=='ArrowDown'){e.preventDefault();if(box.hidden)show();setAct(Math.min((box._L||[]).length-1,act+1))}
    else if(e.key=='ArrowUp'&&!box.hidden){e.preventDefault();setAct(Math.max(0,act-1))}
    else if(e.key=='Enter'&&!box.hidden&&n){e.preventDefault();const o=box._L[act>=0?act:0].o;hide();onpick(o)}
    else if(e.key=='Escape'&&!box.hidden){e.preventDefault();e.stopPropagation();hide()}})};
/* harmonia: ações das linhas, grupos do menu, rótulos e ARIA */
function harmonize(root){(root||document).querySelectorAll('.row').forEach(r=>{if(r.dataset.h)return;r.dataset.h='1';if(!r.querySelector(':scope>.m'))return;
  const acts=[...r.children].filter(c=>c.matches('button.btn,select'));if(!acts.length)return;const ra=document.createElement('div');ra.className='ra';acts.forEach(a=>ra.appendChild(a));r.appendChild(ra)})}
function linkLabels(root){(root||document).querySelectorAll('label').forEach(l=>{if(l.htmlFor||l.querySelector('input,select,textarea'))return;let c=null,n=l.nextElementSibling;
  if(n){if(n.matches('input,select,textarea'))c=n;else c=n.querySelector&&n.querySelector('input:not([type=hidden]),select,textarea')}
  if(c){if(!c.id)c.id='f'+(++LID);l.htmlFor=c.id}});
  (root||document).querySelectorAll('input:not([type=hidden]),select,textarea').forEach(i=>{if(i.getAttribute('aria-label')||i.getAttribute('aria-labelledby'))return;const lab=i.id&&document.querySelector('label[for="'+i.id+'"]');if(lab||i.closest('label'))return;const t=i.placeholder||i.title;if(t)i.setAttribute('aria-label',t)})}
const NG={dash:'Início',cal:'Planejar',av:'Planejar',orc:'Planejar',res:'Planejar',exp:'Operar',eq:'Operar',mt:'Operar',po:'Gestão',rep:'Gestão',chat:'Gestão',adm:'Gestão'};
function navGroups(){const nav=$('#nav');if(!nav)return;nav.setAttribute('aria-label','Menu principal');nav.querySelectorAll('.ng').forEach(e=>e.remove());let last='';
  nav.querySelectorAll('.nb').forEach(b=>{const m=/go\('(\w+)'\)/.exec(b.getAttribute('onclick')||'');if(!m)return;const g=NG[m[1]];if(g&&g!=last){const d=document.createElement('div');d.className='ng';d.setAttribute('aria-hidden','true');d.textContent=g;nav.insertBefore(d,b);last=g}
    if(b.classList.contains('on'))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});const on=nav.querySelector('.nb.on');if(on){const r=on.getBoundingClientRect(),n=nav.getBoundingClientRect();if(r.bottom>n.bottom-8)nav.scrollTop+=r.bottom-n.bottom+16;else if(r.top<n.top+8)nav.scrollTop-=n.top-r.top+16}}
let DLGOP=null,DT=0;
function dlgA11y(){const d=$('#dlg'),h=d.querySelector('h2');if(h){if(!h.id)h.id='dt'+(++DT);d.setAttribute('aria-labelledby',h.id)}harmonize(d);linkLabels(d)}
const _dlg8=dlg;dlg=function(h){const d=$('#dlg');if(!d.open)DLGOP=document.activeElement;_dlg8(h);dlgA11y()};
$('#dlg').addEventListener('close',()=>{const o=DLGOP;DLGOP=null;if(o&&o!==document.body&&document.contains(o)&&o.focus){try{o.focus()}catch(e){}}});
const _render8=render;render=function(){_render8();harmonize($('#v'));navGroups();linkLabels($('#v'));const m=$('#v');m.setAttribute('tabindex','-1');if(!$('.skip')){const a=document.createElement('a');a.className='skip';a.href='#v';a.textContent='Pular para o conteúdo';a.onclick=e=>{e.preventDefault();$('#v').focus()};document.body.prepend(a)}};
/* ===== assistente de ajuda ===== */
const HELP=[
{id:'inicio',t:'Entrar, trocar senha e sair',k:'login senha entrar acesso primeiro acesso trocar senha sair conta usuario esqueci',a:'<ol><li>Digite seu login e senha na tela inicial.</li><li>No primeiro acesso o sistema pede uma nova senha.</li><li>Para trocar depois, toque no ícone da chave (canto superior direito).</li><li>Para sair, toque no ícone da porta.</li></ol>Esqueceu a senha? Peça ao administrador em Administração → Editar usuário.'},
{id:'menu',t:'Menu lateral, tema e leitor de QR',k:'menu lateral recolher esconder tema escuro claro icone qr camera escanear',a:'O botão ☰ recolhe o menu para só ícones. O ícone de lua ou sol troca entre tema claro e escuro. O ícone de QR abre o leitor de etiquetas.'},
{id:'painel',t:'Painel (administrador)',k:'painel inicio kpi indicadores ocupacao pendencias proximos dias resumo',a:'O Painel mostra a ocupação de hoje, unidades livres, itens parados e as pendências por urgência, além das saídas e devoluções dos próximos 7 dias. Toque numa pendência para ir direto à tela. Só o administrador vê o Painel.',go:'dash'},
{id:'calendario',t:'Calendário de saídas e devoluções',k:'calendario semana mes saida devolucao agenda job preparar volta quando volta retorna voltar data prevista saindo',a:'Veja saídas (↑) e devoluções (↓) por semana ou mês. Toque num job para abrir o resumo com equipamentos e acessórios do kit. A busca filtra por job, RM ou equipamento.',go:'cal'},
{id:'disp',t:'Disponibilidade por período',k:'disponibilidade disponivel periodo data conflito estoque verificar checar onde esta',a:'<ol><li>Informe cliente/job, quantidade e as datas de carregamento e devolução.</li><li>Digite parte do nome do equipamento.</li><li>A lista mostra Disponível ou Indisponível no período e onde o item está hoje.</li><li>Toque no item para ver os conflitos e reservar. Se faltar, use "Registrar pedido não atendido".</li></ol>',go:'av'},
{id:'orc',t:'Orçamentos e RM em PDF',k:'orcamento rm pdf remessa documento termo imprimir baixar revisao gerar',a:'<ol><li>Orçamentos → Nova RM.</li><li>Preencha cliente, job, período, equipamentos e observações.</li><li>Em "Dados do termo" complete endereço, CNPJ e representante do cliente.</li><li>Toque em Baixar PDF: saem a remessa e o termo no modelo da empresa.</li></ol>Dica: dentro de uma Reserva ou Expedição use "Gerar RM" para trazer os dados prontos. "Nova revisão" cria a letra seguinte (B, C…).',go:'orc'},
{id:'reservas',t:'Reservas: abrir, editar e cancelar',k:'reserva reservas editar cancelar abrir popup rm job status alugado pre reserva canceladas reabrir',a:'Cada reserva aparece numa linha por RM/job. Toque nela para abrir o pop-up: altere dados, equipamentos, dias e status e veja os acessórios. Para cancelar, mude o status para CANCELADO. A aba Canceladas mostra as reservas canceladas com o motivo; só a Gestão edita ou reabre uma reserva cancelada. A busca do topo acha por RM, job ou equipamento.',go:'res'},
{id:'novaReserva',t:'Nova reserva com vários equipamentos',k:'nova reserva varios equipamentos terceiro parceiro nosso origem dias alugados estoque fornecedor',a:'<ol><li>Reservas → Nova reserva.</li><li>Informe RM, job, datas (ou os dias alugados) e o status.</li><li>Em cada equipamento escolha a origem: Nosso, Terceiro ou Parceiro. Terceiros e parceiros não mexem no seu estoque.</li><li>Use "Adicionar equipamento" quantas vezes precisar e salve.</li></ol>',go:'res'},
{id:'exp',t:'Expedição: as fases',k:'expedicao fases saida retorno separacao retirada devolucao encerrar avancar rm adicionar item',a:'A expedição segue: Separação → Conferência de saída → Em campo → Conferência de retorno → Encerrada. Use "Adicionar item" ou "Escanear QR", confira cada linha, avance a fase e registre quem retirou e quem devolveu (nome e documento). Também dá para Editar, Cancelar e Gerar RM.',go:'exp'},
{id:'conf',t:'Conferência: botões e cores',k:'conferencia botoes cores confirmado alterar quantidade cancelado observacoes verde amarelo vermelho laranja categoria confirmar pendentes acessorios',a:'Cada equipamento e acessório tem 4 botões: <b>Confirmado</b> (verde), <b>Alterar quantidade</b> (amarelo), <b>Cancelado</b> (vermelho, nome riscado) e <b>Observações</b> (laranja). Os itens ficam agrupados por categoria; use "Confirmar categoria" ou "Confirmar todos os pendentes" para agilizar. A fase só avança quando nenhuma linha estiver pendente.',go:'exp'},
{id:'cancelItem',t:'Cancelar um item na conferência',k:'cancelar item cancelado motivo cliente faltante manutencao riscado retirar',a:'Toque em Cancelado e escolha o motivo: <b>Cancelado pelo cliente</b>, <b>Faltante</b> ou <b>Manutenção</b>. O item fica vermelho e riscado, libera o equipamento no estoque e avisa o setor responsável. Em Manutenção, o registro já é aberto na aba Manutenção.'},
{id:'equip',t:'Equipamentos: busca, foto e ficha técnica',k:'equipamento equipamentos buscar foto imagem ficha tecnica caracteristicas historico patrimonio novo criar cadastrar cadastro editar renomear nome tipo quantidade ligar desligar',a:'Digite algumas letras (o sistema entende erros leves). Toque num equipamento para ver foto, ficha técnica, acessórios, rastreio e histórico. Dá para anexar uma imagem e editar as características.<br><b>Novo equipamento</b> (Gestão e Estoque): o botão no topo da tela pede nome, patrimônio, tipo, quantidade e se tem ficha técnica. O nome não pode repetir outro, nem com maiúsculas ou espaços diferentes.<br><b>Editar cadastro</b> (Gestão e Estoque): no equipamento, troque nome, patrimônio, tipo ou quantidade. O nome novo vale em todo o sistema (reservas, RMs, BOs, kits e histórico). Em item por unidade, a quantidade não fica menor que as unidades cadastradas.<br><b>Ficha técnica: ligada/desligada</b>: o botão mostra ou esconde a ficha do equipamento. Desligar não apaga o que foi preenchido; ao ligar de novo, os valores voltam.',go:'eq'},
{id:'kit',t:'Kits e acessórios (selo KIT)',k:'montar copiar buscar peca repetida kit acessorios pecas selo composicao cabo ballast case',a:'O selo KIT indica que o equipamento tem acessórios. Abra o equipamento e toque em <b>Acessórios e kit</b> para montar: escreva parte do nome da peça (<b>2 garra</b> já põe duas por unidade), veja quantas existem e quantas os outros kits usam, e adicione. Também dá para copiar de outro kit. Peça que já está no kit gera um aviso, e nome que não existe em Equipamentos precisa ser corrigido antes de salvar. Só Estoque e Gestão mudam kits. RM que já saiu fica com o jogo que saiu. Em <b>Equipamentos → Acessórios → Equipamentos sem kit</b> fica a lista do que falta montar.'},
{id:'unidades',t:'Rastreio por unidade e QR code',k:'unidade unidades serial numero serie qr etiqueta imprimir escanear rastreio quantidade',a:'Em Equipamentos, toque no item → "Rastreio: por unidade" → "Criar as unidades". Cada unidade ganha número de série e QR próprio. Use "QR" para imprimir a etiqueta e o ícone de QR (topo) para escanear. Itens baratos podem ficar "por quantidade".',go:'eq'},
{id:'semaforo',t:'Semáforo e quarentena',k:'semaforo verde amarelo vermelho quarentena bloqueada liberada conferencia unidade',a:'<b>Verde</b>: liberada. <b>Amarelo</b>: avaria leve conhecida (exige foto e atenção). <b>Vermelho</b>: bloqueada por ocorrência, manutenção ou conferência pendente. Ao voltar da rua, a unidade entra em quarentena até alguém confirmar a conferência.'},
{id:'manut',t:'Manutenção: entrada, edição e conclusão',k:'manutencao entrada editar entregou recebeu liberou ocorrido servico realizado concluir fila pedir peca',a:'<ol><li>Manutenção → Registrar entrada (equipamento, quem entregou, quem recebeu, ocorrido).</li><li>Editar: status, datas de cada etapa, quem liberou e a manutenção realizada.</li><li>Para concluir é obrigatório informar a manutenção realizada e quem liberou.</li><li>"Pedir peça" abre um pedido em Compras.</li></ol>',go:'mt'},
{id:'bo',t:'Ocorrências (B.O. digital)',k:'ocorrencia ocorrencias bo boletim avaria dano fechar ciclo reparado conferido',a:'A ocorrência segue: Aberto → Em manutenção → Reparado → Conferido → Fechado. Só fecha depois de marcar "peças devolvidas e conferidas", e só a Gestão fecha. Enquanto aberta, o equipamento fica bloqueado.',go:'bo'},
{id:'indisp',t:'Equipamentos indisponíveis',k:'indisponivel indisponiveis perda guardado retirado liberar',a:'A aba Indisponíveis lista equipamentos fora da locação (perda, guardados). Eles saem da contagem de disponibilidade até você tocar em Liberar.',go:'ind'},
{id:'compras',t:'Compras: pedidos, urgência e prazos',k:'compras pedido comprar peca urgencia prazo aprovacao cartao etapa angelica diretoria',a:'<ol><li>Compras → Novo pedido (equipamento, peça, quantidade, urgência).</li><li>O pedido passa por: Solicitado → Em análise → Aguardando aprovação → Aprovado → Cartão liberado → Comprado → Recebido.</li><li>Urgência: Baixa, Normal, Alta, Urgente ou Crítica. Quanto maior, menor o prazo por etapa.</li></ol>Quem aprova é a Diretoria; Compras avança as demais etapas.',go:'po'},
{id:'alertaCompra',t:'Alerta de atraso de compra piscando',k:'alerta atraso compra piscando pulsando visualizado atrasado vermelho parar',a:'Quando um pedido passa do prazo, o aviso fica pulsando em vermelho. Toque nele e marque como <b>Visualizado</b> para parar. Fica registrado como mensagem para Expedição e Manutenção.',go:'po'},
{id:'relatorio',t:'Relatório de pendências',k:'relatorio pendencias parados gargalo imprimir pdf chefe tempo medio',a:'O Relatório (gestão) reúne equipamentos parados, pedidos de compra em aberto, tempo médio por etapa e ocorrências. Use "Imprimir ou salvar PDF" para levar à reunião.',go:'rep'},
{id:'chat',t:'Chat por setor e avisos',k:'chat mensagem conversa setor avisos privado administrador',a:'Cada setor só vê as conversas em que participa. Escolha o setor de destino e escreva. "Avisos" traz os alertas automáticos do sistema. O administrador vê tudo na aba "Tudo". Cada expedição também tem um chat próprio.',go:'chat'},
{id:'admin',t:'Administração: usuários, abas e backup',k:'administracao admin usuario usuarios senha permissao abas backup arquivamento empresa kits vincular excluir',a:'Na Administração você cria usuários e senhas iniciais, escolhe as abas liberadas, bloqueia ou exclui acessos, faz backup e arquivamento de RMs encerradas, edita os dados da empresa e vincula kits da planilha.',go:'adm'},
{id:'busca',t:'Busca inteligente',k:'busca buscar procurar pesquisar letras parecido erro errado digitacao filtro achar nome equipamento errado aputre',a:'Em qualquer lista digite algumas letras: o sistema aceita erros leves e mostra primeiro o que mais se parece. Nos pop-ups de equipamento, use as setas do teclado e Enter para escolher.'},
{id:'sync',t:'Sincronização e dados',k:'sincronizado sincronizar nuvem aparelho offline celular dados salvar',a:'"Sincronizado" mostra que os dados estão na nuvem e iguais em todos os aparelhos. "Só neste aparelho" significa que a nuvem não respondeu.'},
{id:'acess',t:'Acessibilidade e botão de ajuda',k:'acessibilidade texto maior contraste animacao teclado mover ajuda arrastar leitor tela',a:'Abra "Acessibilidade e aparência" aqui embaixo: texto maior, alto contraste, reduzir animações e tema. Este botão de ajuda pode ser arrastado, movido pelas setas do teclado (com ele selecionado) ou pelos botões de canto.'},
{id:'perm',t:'Não vejo uma aba',k:'permissao aba abas nao vejo consigo ver aparece sumiu acesso liberar painel relatorio administracao',a:'O administrador define as abas de cada pessoa em Administração → Editar usuário. O Painel, o Relatório e a Administração têm acesso restrito.'},
{id:'pdfErro',t:'O PDF não baixa',k:'pdf nao baixa erro download falha baixar',a:'Confirme que preencheu o cliente e ao menos um equipamento, aceite a janela de download e tente de novo. Se persistir, avise o administrador.'}];
const HCTX={dash:'painel',cal:'calendario',av:'disp',orc:'orc',orcd:'orc',res:'reservas',exp:'exp',exd:'conf',eq:'equip',mt:'manut',bo:'bo',ind:'indisp',po:'compras',rep:'relatorio',chat:'chat',adm:'admin'};
const HVN={dash:'no Painel',cal:'no Calendário',av:'na Disponibilidade',orc:'nos Orçamentos',orcd:'numa RM',res:'nas Reservas',exp:'na Expedição',exd:'numa Expedição',eq:'nos Equipamentos',mt:'na Manutenção',bo:'nas Ocorrências',ind:'nos Indisponíveis',po:'nas Compras',rep:'no Relatório',chat:'no Chat',adm:'na Administração'};
const HSTOP=new Set('ver como para faco fazer que uma uns com por dos das nos nas esta esse essa onde qual quais quando posso preciso quero sistema tela aba ainda tem tenho vou foi sao sua seu mais menos muito pode podem'.split(' '));
function hscore(q,e){const toks=nz(q).split(/[^a-z0-9]+/).filter(t=>t.length>=3&&!HSTOP.has(t));if(!toks.length)return 0;const kw=nz(e.k+' '+e.t),tt=nz(e.t);let s=0;
  toks.forEach(t=>{const st=t.length>5?t.slice(0,t.length-2):(t.length>4?t.slice(0,t.length-1):t);if(st.startsWith('equipamen')){if(kw.includes(st))s+=.7;return}if(tt.includes(st))s+=3;else if(kw.includes(st))s+=2;else if(t.length>=4&&subseq(t,kw))s+=.5});return s}
const HP={x:null,y:null,open:false,lastView:null,drag:false};
const hpKey=KEY+'hp';
function hpCtx(){return HELP.find(e=>e.id==HCTX[view])}
function hpMsg(html,who){const lg=$('#hlog');if(!lg)return;const d=document.createElement('div');d.className='hm '+(who||'bot');d.innerHTML=html;lg.appendChild(d);lg.scrollTop=lg.scrollHeight}
function hpChips(list){const c=$('#hchips');if(!c)return;c.innerHTML=list.map(x=>`<button type="button" class="hch" data-q="${esc(x[1])}">${esc(x[0])}</button>`).join('')}
function hpAnswer(e){hpMsg(`<b>${esc(e.t)}</b><div class="hb">${e.a}</div>${e.go&&allow(e.go=='bo'||e.go=='ind'?'mt':e.go)?`<button type="button" class="hgo" data-go="${e.go}">Abrir ${esc(({bo:'Ocorrências',ind:'Indisponíveis',dash:'Painel'})[e.go]||(NAV.find(n=>n[0]==e.go)||[0,'tela'])[1])}</button>`:''}`);
  const rel=HELP.filter(x=>x.id!=e.id).map(x=>({x,s:hscore(e.k,x)})).sort((a,b)=>b.s-a.s).slice(0,3).map(r=>[r.x.t,'#'+r.x.id]);hpChips(rel.concat([['Outra dúvida','']]))}
function hpAsk(q){q=String(q||'').trim();if(!q)return;if(q[0]=='#'){const e=HELP.find(x=>x.id==q.slice(1));if(e){hpMsg(esc(e.t),'me');hpAnswer(e)}return}
  if(q=='ctx'){const e=hpCtx();hpMsg('Explicar esta tela','me');if(e)hpAnswer(e);else hpMsg('Não tenho uma explicação para esta tela, mas pergunte o que quiser.');return}
  hpMsg(esc(q),'me');const R=HELP.map(e=>({e,s:hscore(q,e)})).sort((a,b)=>b.s-a.s);
  if(R[0].s>=2)hpAnswer(R[0].e);else{hpMsg('Não achei uma resposta exata. Você quis dizer algum destes temas?');hpChips(R.filter(r=>r.s>0).slice(0,3).concat(R.slice(0,3)).filter((r,i,a)=>a.findIndex(z=>z.e.id==r.e.id)==i).slice(0,4).map(r=>[r.e.t,'#'+r.e.id]))}}
function hpPanelPos(){const b=$('#hb'),p=$('#hpp');if(!b||!p)return;const r=b.getBoundingClientRect(),vw=innerWidth,vh=innerHeight,w=Math.min(380,vw-24),up=r.top+r.height/2>vh/2;
  p.style.width=w+'px';let left=Math.min(Math.max(12,r.left+r.width/2-w/2),vw-w-12);p.style.left=left+'px';
  const avail=Math.max(280,(up?r.top:vh-r.bottom)-24),mh=Math.min(580,avail);p.style.maxHeight=mh+'px';
  if(up){p.style.top='auto';p.style.bottom=(vh-r.top+12)+'px'}else{p.style.bottom='auto';p.style.top=(r.bottom+12)+'px'}}
function hpToggle(open){const p=$('#hpp'),b=$('#hb');HP.open=open==null?!HP.open:open;p.hidden=!HP.open;b.setAttribute('aria-expanded',HP.open?'true':'false');b.setAttribute('aria-label',HP.open?'Fechar ajuda':'Abrir ajuda');
  if(HP.open){try{localStorage.setItem(KEY+'hs','1')}catch(e){}$('#hp').classList.remove('att');hpPanelPos();const lg=$('#hlog');
    if(!lg.children.length){hpMsg('Olá! Eu explico cada função do sistema. Pergunte do seu jeito ou escolha um tema abaixo.');const c=hpCtx();if(c)hpMsg('Você está <b>'+HVN[view]+'</b>. Quer que eu explique esta tela?');HP.lastView=view}
    else if(HP.lastView!=view){hpMsg('Agora você está <b>'+(HVN[view]||'em outra tela')+'</b>.');HP.lastView=view}
    hpChips([['Explicar esta tela','ctx'],['Como reservar vários equipamentos?','#novaReserva'],['Como conferir uma expedição?','#conf'],['Como cancelar um item?','#cancelItem'],['Alerta de compra piscando','#alertaCompra'],['Acessibilidade','#acess']]);
    setTimeout(()=>{const i=$('#hq');if(i)i.focus()},50)}else b.focus()}
function hpAcc(){const a=$('#hacc');if(!a)return;const dk=document.documentElement.dataset.theme?document.documentElement.dataset.theme=='dark':matchMedia('(prefers-color-scheme:dark)').matches;
  a.innerHTML=`<div class="hr"><span>Tamanho do texto</span><span><button type="button" onclick="a11Set('z',Math.max(.9,+(A11.z-.1).toFixed(2)))" aria-label="Diminuir texto">A−</button> <b>${Math.round(A11.z*100)}%</b> <button type="button" onclick="a11Set('z',Math.min(1.4,+(A11.z+.1).toFixed(2)))" aria-label="Aumentar texto">A+</button></span></div>
  <div class="hr"><span>Alto contraste</span><button type="button" role="switch" aria-checked="${A11.hc?'true':'false'}" onclick="a11Set('hc',${A11.hc?0:1})">${A11.hc?'Ligado':'Desligado'}</button></div>
  <div class="hr"><span>Reduzir animações</span><button type="button" role="switch" aria-checked="${A11.rm?'true':'false'}" onclick="a11Set('rm',${A11.rm?0:1})">${A11.rm?'Ligado':'Desligado'}</button></div>
  <div class="hr"><span>Tema</span><button type="button" onclick="theme();hpAcc()">${dk?'Escuro (trocar)':'Claro (trocar)'}</button></div>`}
function hpMove(c){const w=innerWidth,h=innerHeight,s=64,m=12;({tl:()=>{HP.x=m;HP.y=m},tr:()=>{HP.x=w-s-m;HP.y=m},bl:()=>{HP.x=m;HP.y=h-s-m},br:()=>{HP.x=w-s-m;HP.y=h-s-m-72}})[c]();hpPlace(true)}
function hpClamp(){const w=innerWidth,h=innerHeight;HP.x=Math.min(Math.max(8,HP.x),w-64);HP.y=Math.min(Math.max(8,HP.y),h-64)}
function hpPlace(save){hpClamp();const e=$('#hp');e.style.left=HP.x+'px';e.style.top=HP.y+'px';if(HP.open)hpPanelPos();if(save){try{localStorage.setItem(hpKey,JSON.stringify({x:HP.x,y:HP.y}))}catch(x){}}}
function hpInit(){if($('#hp'))return;const el=document.createElement('div');el.id='hp';
  el.innerHTML=`<button type="button" id="hb" aria-label="Abrir ajuda" aria-expanded="false" aria-controls="hpp" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 17.2v.1"/></svg><span class="hl">Ajuda</span></button>
  <div id="hpp" role="dialog" aria-label="Assistente de ajuda" hidden><div class="hh"><div><b>Assistente de ajuda</b><small>Tire dúvidas sobre o sistema</small></div><button type="button" class="hx" aria-label="Fechar ajuda" onclick="hpToggle(false)">✕</button></div>
  <div class="hmv" role="group" aria-label="Mover o botão de ajuda"><span>Mover para</span><button type="button" onclick="hpMove('tl')" aria-label="Canto superior esquerdo">↖</button><button type="button" onclick="hpMove('tr')" aria-label="Canto superior direito">↗</button><button type="button" onclick="hpMove('bl')" aria-label="Canto inferior esquerdo">↙</button><button type="button" onclick="hpMove('br')" aria-label="Canto inferior direito">↘</button></div>
  <div id="hlog" aria-live="polite"></div><div id="hchips"></div>
  <div class="hin"><input id="hq" aria-label="Sua dúvida" placeholder="Ex.: como cancelar um item?" autocomplete="off"><button type="button" id="hs">Enviar</button></div>
  <details class="hd2"><summary>Acessibilidade e aparência</summary><div id="hacc"></div></details></div>`;
  document.body.appendChild(el);hpAcc();
  let seen=false;try{seen=localStorage.getItem(KEY+'hs')=='1'}catch(e){}if(!seen)el.classList.add('att');
  try{const p=JSON.parse(localStorage.getItem(hpKey));if(p&&typeof p.x=='number'){HP.x=p.x;HP.y=p.y}}catch(e){}
  if(HP.x==null){HP.x=innerWidth-76;HP.y=innerHeight-176}hpPlace();
  const b=$('#hb');let st=null;
  b.addEventListener('pointerdown',e=>{if(e.button>0)return;const r=el.getBoundingClientRect();st={px:e.clientX,py:e.clientY,ox:e.clientX-r.left,oy:e.clientY-r.top,moved:false};try{b.setPointerCapture(e.pointerId)}catch(x){}});
  b.addEventListener('pointermove',e=>{if(!st)return;if(!st.moved&&Math.hypot(e.clientX-st.px,e.clientY-st.py)>6){st.moved=true;el.classList.add('drag')}if(st.moved){HP.x=e.clientX-st.ox;HP.y=e.clientY-st.oy;hpPlace()}});
  const end=()=>{if(!st)return;const m=st.moved;st=null;el.classList.remove('drag');if(m){hpPlace(true);HP.drag=true;setTimeout(()=>{HP.drag=false},60)}};
  b.addEventListener('pointerup',end);b.addEventListener('pointercancel',end);
  b.addEventListener('click',e=>{if(HP.drag){e.preventDefault();return}hpToggle()});
  b.addEventListener('keydown',e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(d){e.preventDefault();const s=e.shiftKey?80:20;HP.x+=d[0]*s;HP.y+=d[1]*s;hpPlace(true)}});
  $('#hs').addEventListener('click',()=>{const i=$('#hq');const v=i.value;i.value='';hpAsk(v)});
  $('#hq').addEventListener('keydown',e=>{if(e.key=='Enter'){e.preventDefault();$('#hs').click()}if(e.key=='Escape'){e.preventDefault();hpToggle(false)}});
  $('#hchips').addEventListener('click',e=>{const c=e.target.closest('.hch');if(!c)return;const q=c.dataset.q;if(q==='')$('#hq').focus();else hpAsk(q)});
  $('#hlog').addEventListener('click',e=>{const g=e.target.closest('.hgo');if(g){go(g.dataset.go);hpMsg('Abri a tela para você.');HP.lastView=view}});
  $('#hpp').addEventListener('keydown',e=>{if(e.key=='Escape'){e.preventDefault();hpToggle(false)}});
  addEventListener('resize',()=>hpPlace())}
const _render9=render;render=function(){_render9();hpInit();$('#hp').hidden=!U};

const _logout8=logout;logout=function(){_logout8();const h=$('#hp');if(h){h.hidden=true;if(HP.open)hpToggle(false)}};

/* ===== v9: itinerário e acompanhamento por trecho ===== */
const TRE=['Saiu do depósito','Chegou ao local','Equipamento entregue','Coletado no local','Chegou ao depósito'];
const ITF=[['local','Local / produção'],['end','Endereço'],['ref','Ponto de referência'],['contato','Contato no local'],['tel','Telefone do contato'],['acesso','Acesso (doca, escada, restrição)'],['veic','Veículo'],['placa','Placa'],['mot','Motorista'],['equipe','Equipe de apoio'],['hsai','Saída prevista (hora)'],['hche','Chegada prevista (hora)'],['hcol','Coleta prevista (hora)']];
const itOf=x=>{x.it=x.it||{trechos:[]};x.it.trechos=x.it.trechos||[];return x.it};
function itSet(k,v){const x=EX(cx);if(!x)return;itOf(x)[k]=String(v).trim();save();say('Itinerário salvo')}
function itMark(){const x=EX(cx),it=itOf(x),n=it.trechos.length;if(n>=TRE.length)return;
  it.trechos.push({k:TRE[n],ts:Date.now(),by:me()});ev('RM '+x.rm,'Trecho: '+TRE[n]);
  if(n==2)postSys('Locação','RM '+x.rm+' ('+x.job+'): equipamento entregue no local');
  if(n==4)postSys('Estoque','RM '+x.rm+' ('+x.job+'): equipamento voltou ao depósito, conferir o retorno');
  save();render();say(TRE[n])}
function itUndo(){const x=EX(cx),it=itOf(x);if(!it.trechos.length)return;const u=it.trechos.pop();ev('RM '+x.rm,'Trecho desfeito: '+u.k);save();render();say('Último trecho desfeito')}
function itCard(x){const it=itOf(x),n=it.trechos.length,fld=ITF.filter(f=>it[f[0]]).length,
  late_=x.rp&&n<5&&x.rp<td()&&x.phase!='ENCERRADA';
  return `<div class="card"><h3>Itinerário e acompanhamento</h3>
  <ol class="itl" aria-label="Trechos da entrega">${TRE.map((t,i)=>{const d=it.trechos[i],cur=i==n;return `<li class="${d?'done':cur?'cur':''}"><span class="itd" aria-hidden="true">${d?'✓':i+1}</span><div class="m"><b>${t}</b><span>${d?hm(d.ts)+' · '+esc(d.by):cur?'Próximo trecho':'Aguardando'}</span></div>${cur?`<button class="btn s p" onclick="itMark()">Marcar agora</button>`:''}</li>`}).join('')}</ol>
  ${late_?'<div class="chip bad" style="white-space:normal">Retorno previsto para '+fd(x.rp)+' e o equipamento ainda não voltou ao depósito.</div>':''}
  <div class="steps" style="margin-top:8px">${n?'<button class="btn s" onclick="itUndo()">Desfazer último trecho</button>':''}</div>
  <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700;min-height:32px;display:flex;align-items:center">Dados da entrega <span class="sub" style="font-weight:500;margin-left:6px">${fld} de ${ITF.length} preenchidos</span></summary>
  <div class="g3">${ITF.map(f=>`<div><label>${f[1]}</label><input value="${esc(it[f[0]]||'')}" onchange="itSet(${jsv(f[0])},this.value)"></div>`).join('')}</div></details></div>`}
const _exd9=V.exd;V.exd=function(){const s=_exd9(),x=EX(cx);if(!x)return s;const a=s.indexOf('<div class="card"><h3>Conferência');if(a<0)return s;return s.slice(0,a)+itCard(x)+s.slice(a)};
const _exRow9=exRow;exRow=function(x){const s=_exRow9(x),t=(x.it&&x.it.trechos||[]).slice(-1)[0];return t?s.replace(/<\/div>$/,`<span class="chip n">${esc(t.k)}</span></div>`):s};
const _ofe9=orcFromEx;orcFromEx=function(){_ofe9();const o=O(),x=EX(cx);if(!o||!x||!x.it)return;const it=x.it,L=[];
  if(it.local)L.push('LOCAL: '+it.local);if(it.end)L.push('ENDEREÇO: '+it.end+(it.ref?' ('+it.ref+')':''));if(it.contato||it.tel)L.push('CONTATO: '+[it.contato,it.tel].filter(Boolean).join(' - '));
  if(it.acesso)L.push('ACESSO: '+it.acesso);if(it.veic||it.placa)L.push('VEÍCULO: '+[it.veic,it.placa?'PLACA '+it.placa:''].filter(Boolean).join(' - '));if(it.mot)L.push('MOTORISTA: '+it.mot);
  if(L.length){o.obs=L.join('\n');save();render()}};
HELP.push({id:'itinerario',t:'Itinerário e acompanhamento da entrega',k:'itinerario entrega trecho acompanhamento saiu deposito chegou local entregue coletado motorista veiculo placa endereco contato horario rota',a:'Dentro de uma expedição, o cartão <b>Itinerário e acompanhamento</b> mostra 5 trechos: Saiu do depósito → Chegou ao local → Equipamento entregue → Coletado no local → Chegou ao depósito. Toque em "Marcar agora" a cada passo: fica registrado quem marcou e a hora. Em "Dados da entrega" preencha local, endereço, contato, acesso, veículo, placa, motorista e horários. Ao usar "Gerar RM", esses dados vão para as observações do documento.',go:'exp'});

/* ===== v10: fluxo da RM (reserva → expedição → retorno), status, retorno parcial, B.O. lembrete, falta conhecida, identificação de unidade ===== */
const canExp=()=>!!U&&(U.f=='Expedição'||U.f=='Gestão'||!!U.admin);
function exNeed(){if(canExp())return true;say('Só o setor Expedição (ou a Gestão) pode iniciar ou avançar uma expedição');return false}
function xlog(x,t){x.log=x.log||[];x.log.push({ts:Date.now(),by:me(),t:t+(U&&U.f!='Expedição'?' · autorizado pela Gestão':'')})}
/* estoque: usa a expedição vinculada (com retorno parcial) no lugar da reserva */
function syncRes(){S.ex.forEach(x=>{if(!x.rk)return;const s=x.phase=='EM_CAMPO'||x.phase=='CONFERINDO_RETORNO'?'ALUGADO':x.phase=='ENCERRADA'?'DEVOLVIDO':null;if(s)S.res.forEach(r=>{if(rk(r)==x.rk&&r.s!='CANCELADO'&&r.s!=s)r.s=s})})}
const _save10=save;save=function(){syncRes();_save10()};
const _resSave10=resSave;resSave=function(){const R=RN,o=R&&R.orig,ok=o&&o.key,nk=R?(R.rm||'').trim()+'|'+(R.job||'').trim()+'|'+R.c+'|'+R.d:'';_resSave10();
  if(ok&&ok!=nk&&S.res.some(r=>rk(r)==nk))S.ex.forEach(x=>{if(x.rk==ok)x.rk=nk})};
/* ---- nova expedição: sempre a partir de uma reserva ---- */
let EXD='s',EXDQ='';
function exGroups(){const g={};RESA().forEach(r=>{if(isExt(r)||!['RESERVADO','ALUGADO'].includes(r.s))return;const k=rk(r),G=g[k]=g[k]||{k,rm:r.rm,job:r.job,v:r.v,c:r.c,d:r.d,s:r.s,n:0};G.n++});
  return Object.values(g).sort((a,b)=>(a.c||'').localeCompare(b.c||''))}
exDlg=function(){if(!exNeed())return;EXDQ='';exDlg2()};
function exDlg2(){const sa=EXD=='s';
  dlg(`<h2>Nova expedição</h2><div class="sub">Toda expedição nasce de uma reserva. Escolha o tipo e a RM.</div>
  <div class="tabs" style="margin:10px 0"><button class="${sa?'on':''}" onclick="EXD='s';exDlg2()">Saída</button><button class="${sa?'':'on'}" onclick="EXD='r';exDlg2()">Retorno</button></div>
  <input placeholder="Buscar RM ou job" value="${esc(EXDQ)}" oninput="EXDQ=this.value;$('#exdl').innerHTML=exdRows()" aria-label="Buscar"><div id="exdl" style="max-height:48vh;overflow:auto;margin-top:8px">${exdRows()}</div>
  <div class="act"><button class="btn" onclick="close_()">Fechar</button></div>`)}
function exdRows(){const sa=EXD=='s',q=EXDQ;let L=[];
  if(sa){L=exGroups().filter(G=>!exByKey(G.k)&&!S.ex.some(e=>e.rk==G.k)).map(G=>({t:(G.rm?'RM '+G.rm+' · ':'')+G.job,s:(G.v||'')+' · '+fd(G.c)+' → '+fd(G.d)+' · '+G.n+' equip.',go:`exFromRes(${jsv(G.k)},'s')`,st:'Aguardando saída'}))}
  else{S.ex.filter(x=>x.phase=='EM_CAMPO'||x.phase=='CONFERINDO_RETORNO').forEach(x=>L.push({t:'RM '+x.rm+' · '+x.job,s:fd(x.sp)+' → '+fd(x.rp)+' · '+x.items.length+' itens',go:`exRet(${jsv(x.id)})`,st:rmStatEx(x).t}));
    exGroups().filter(G=>G.s=='ALUGADO'&&!exByKey(G.k)&&!S.ex.some(e=>e.rk==G.k)).forEach(G=>L.push({t:(G.rm?'RM '+G.rm+' · ':'')+G.job,s:(G.v||'')+' · '+fd(G.c)+' → '+fd(G.d)+' · alugada',go:`exFromRes(${jsv(G.k)},'r')`,st:'Na rua'}))}
  if(q)L=L.filter(r=>smart(q,r.t+' '+r.s));
  return L.slice(0,maisLim('exd',60)).map(r=>`<div class="row c" onclick="${r.go}"><div class="m"><b>${esc(r.t)}</b><span>${esc(r.s)}</span></div><span class="chip n">${r.st}</span></div>`).join('')+maisBtn('exd',L.length,60,"$('#exdl').innerHTML=exdRows()")||`<div class="empty">${sa?'Nenhuma reserva aguardando saída. Crie ou confirme uma reserva primeiro.':'Nenhuma RM na rua para retorno.'}</div>`}
function exFromRes(k,mode){if(!exNeed())return;let x=S.ex.find(e=>e.rk==k&&e.phase!='ENCERRADA');
  if(!x){const rows=RESA().filter(r=>rk(r)==k&&!isExt(r)&&r.s!='CANCELADO');if(!rows.length){say('Reserva sem equipamentos próprios');return}
    const r0=rows[0],tot={};rows.forEach(r=>tot[r.eq]=(tot[r.eq]||0)+r.q);
    x={id:'EXP-'+Date.now(),rk:k,rm:r0.rm||'',job:r0.job,cli:r0.v||'',sp:r0.c,rp:r0.d,phase:mode=='r'?'EM_CAMPO':'SEPARACAO',items:[],log:[],rets:[]};
    let seq=0,faltaU=0;const mk=o=>Object.assign({id:Date.now()+(seq++),es:mode=='r'?'OK':'',er:'',os_o:'',or_o:''},o);
    Object.keys(tot).forEach(n=>{if(isMode(n)){const used=new Set();for(let i=0;i<tot[n];i++){const u=units(n).find(z=>!used.has(z.id)&&sem(z)[0]!='bad'&&!busy(z.id));if(!u){faltaU++;continue}used.add(u.id);x.items.push(mk({eq:n,qty:1,unit:u.id}));uev(u,'Separada para RM '+x.rm)}}
      else x.items.push(mk({eq:n,qty:tot[n]}))});
    S.ex.unshift(x);xlog(x,mode=='r'?'Retorno iniciado a partir da reserva':'Expedição iniciada a partir da reserva');ev('RM '+x.rm,'Expedição criada da reserva');save();
    if(faltaU)say(faltaU+' unidade(s) sem liberação: escolha em Adicionar item')}
  close_();if(mode=='r'&&x.phase=='EM_CAMPO'){openEx(x.id);pessoaDlg('Quem está devolvendo?','dev');return}
  openEx(x.id);if(!x.log||x.log.length<2)say('Expedição iniciada')}
function exRet(id){if(!exNeed())return;const x=EX(id);if(!x)return;close_();openEx(id);if(x.phase=='EM_CAMPO')pessoaDlg('Quem está devolvendo?','dev')}
const _pessoa10=pessoa;pessoa=function(k){if(!exNeed())return;const x=EX(cx),b=x&&x.phase;_pessoa10(k);if(x&&x.phase!=b)xlog(x,k=='ret'?'Saída liberada · retirado por '+x.ret_by:'Retorno iniciado · trazido por '+x.dev_by),save()};
const advBase=advance;
advance=function(){const x=EX(cx);if(!x)return;if(!exNeed())return;if(x.phase=='CONFERINDO_RETORNO'){exClose();return}const b=x.phase;advBase();if(x.phase!=b){xlog(x,'Fase: '+PL[PH.indexOf(x.phase)]);save()}};
/* ---- lista de expedição recolhida ---- */
let EXO={},EXI={};
exList=function(){const L=S.ex.filter(x=>(x.phase!='ENCERRADA')==(EXT=='a')&&(!SQ.exp||smart(SQ.exp,x.rm+' '+x.job+' '+x.cli+' '+x.items.map(i=>i.eq).join(' '))));
  return L.map(x=>{const o=EXO[x.id],st=rmStatEx(x);return `<div class="rg rgx ${st.c.startsWith('s-')?st.c:'r-'+st.c}">${exRow(x).replace(phChip(x),'')}<div class="steps fases">${fasesHtml(x)}</div><div class="steps" style="padding:0 0 8px 4px"><span class="chip ${st.c}">${st.t}</span><button class="btn s" onclick="EXO[${jsv(x.id)}]=!EXO[${jsv(x.id)}];$('#exl').innerHTML=exList()" aria-expanded="${!!o}">${o?'Recolher itens':'Mostrar itens ('+x.items.length+')'}</button></div>${o?`<div style="padding:0 0 10px 14px">${x.items.map(t=>`<div class="sub" style="padding:2px 0">${t.qty}× ${nm(t.eq)}</div>`).join('')||'<div class="sub">Sem itens</div>'}</div>`:''}</div>`}).join('')||'<div class="empty">Nada por aqui.</div>'};
V.exp=function(){return `<div class="hd"><div><h1>Expedição</h1><div class="sub">Saída e retorno por RM · sempre a partir de uma reserva</div></div><button class="btn p" onclick="exDlg()">Nova expedição</button></div>
  <div class="tabs"><button class="${EXT=='a'?'on':''}" onclick="EXT='a';render()">Ativas</button><button class="${EXT=='e'?'on':''}" onclick="EXT='e';render()">Devolvidas</button></div>
  ${sbox('exp','Buscar por RM, job, cliente ou equipamento',"$('#exl').innerHTML=exList()")}<div class="card" id="exl">${exList()}</div>`};
/* conferência recolhida por padrão */
const _itemsCard10=itemsCard;
itemsCard=function(x){const k=phk(x),all=lines(x,k),c={conf:0,qtd:0,canc:0,obs:0,pend:0};all.forEach(l=>{c[l.L?l.L.st:'pend']++});
  if(!EXI[x.id])return `<div class="card"><h3>Conferência ${x.phase=='CONFERINDO_RETORNO'?'de retorno':'de saída'} · ${x.items.length} equipamento(s)</h3>${cfProg(c)}<div class="act" style="justify-content:flex-start"><button class="btn s p" onclick="EXI[${jsv(x.id)}]=true;render()">Mostrar itens</button>${x.phase=='CONFERINDO_RETORNO'?'<button class="btn s" onclick="exRetDlg()">Registrar retorno</button>':''}</div></div>`;
  let h=_itemsCard10(x);h=h.replace('</h3>',`</h3><div class="steps" style="margin-bottom:6px"><button class="btn s" onclick="EXI[${jsv(x.id)}]=false;render()">Recolher itens</button>${x.phase=='CONFERINDO_RETORNO'?'<button class="btn s p" onclick="exRetDlg()">Registrar retorno</button>':''}</div>`);return h};
/* status e histórico na RM */
function rmHist(x){const L=[];(x.log||[]).forEach(l=>L.push({ts:l.ts,t:l.t+' · '+l.by}));
  (x.rets||[]).forEach(r=>L.push({ts:r.ts,t:'Retorno'+(r.final?' final':' parcial')+' · trouxe '+(r.trouxe||'—')+' · recebeu '+(r.recebeu||'—')+' · '+(r.early?'antes do prazo':'no prazo')+' · '+r.lines.filter(l=>l.miss>0).length+' item(ns) faltando',det:r.lines}));
  return L.sort((a,b)=>a.ts-b.ts)}
function histHtml(x){const L=rmHist(x);if(!L.length)return '';
  return `<details class="card"><summary style="cursor:pointer"><b>Histórico da RM</b> <span class="sub">· ${L.length} registro(s)</span></summary>${L.map(l=>`<div class="sub" style="padding:4px 0">${hm(l.ts)} · ${esc(l.t)}${l.det?`<details style="margin-left:8px"><summary class="sub" style="cursor:pointer">Detalhe por item</summary>${l.det.map(d=>`<div class="sub">${d.got}/${d.exp} · ${esc(d.name)}${d.miss?' · <b>faltou '+d.miss+'</b>':''}${d.m?' · '+esc(d.m):''}${d.o?' · '+esc(d.o):''}</div>`).join('')}</details>`:''}</div>`).join('')}</details>`}
function boRmHtml(x){const L=S.bo.filter(b=>b.exid==x.id);if(!L.length)return '';
  return `<div class="card"><h3>Ocorrências desta RM · ${L.filter(b=>b.st!='Fechado').length} em aberto</h3>${L.map(b=>`<div class="row c" onclick="boDlg(${jsv(b.id)})"><div class="m"><b>${nm(b.eq)}</b><span>${esc(b.desc)||'—'}</span></div><span class="chip ${b.st=='Fechado'?'ok':'bad'}">${b.st=='Fechado'?'Fechado':'Pendente'}</span></div>`).join('')}<div class="sub">Lembrete: não trava a expedição e fica aberto até o fechamento.</div></div>`}
const _exd10=V.exd;V.exd=function(){const s=_exd10(),x=EX(cx);if(!x)return s;const st=rmStatEx(x);
  return s.replace('<div class="card"><div class="steps fases">',`<div class="rmb ${st.c}" role="status"><b>${st.t}</b><span class="sub">${esc(st.d)}</span></div>`+histHtml(x)+boRmHtml(x)+'<div class="card"><div class="steps fases">')};
/* reservas: chip na lista, faixa e botões no pop-up */
const _resRows10=resRows;resRows=function(){const h=_resRows10();
  return h.replace(/(<div class="row c" onclick="resOpen\((\d+)\)">[\s\S]*?)<\/div>(?=<div class="row c" onclick="resOpen|$)/g,(m,a,i)=>{const G=RGL[+i];if(!G)return m;const st=rmStat(G.k,G.s);return a+`<span class="chip ${st.c}"${cancAttr(G.k,G.s)}>${st.t}</span></div>`})};
function rmBar(k,s){const x=exByKey(k),st=rmStat(k,s);
  let btn='';if(['RESERVADO','ALUGADO'].includes(s)||x){
    if(!x&&s=='RESERVADO'&&canExp())btn=`<button class="btn p s" onclick="exFromRes(${jsv(k)},'s')">Iniciar expedição</button>`;
    else if(!x&&s=='ALUGADO'&&canExp())btn=`<button class="btn p s" onclick="exFromRes(${jsv(k)},'r')">Iniciar retorno</button>`;
    else if(x&&x.phase=='EM_CAMPO'&&canExp())btn=`<button class="btn p s" onclick="exRet(${jsv(x.id)})">Iniciar retorno</button>`;
    if(x)btn+=` <button class="btn s" onclick="close_();openEx(${jsv(x.id)})">Abrir expedição</button>`}
  const hist=x?histHtml(x).replace('class="card"',''):'';
  return `<div class="rmb ${st.c}" role="status"${cancAttr(k,s)}${s=='CANCELADO'&&!x?' tabindex="0"':''}><b>${st.t}</b><span class="sub">${esc(st.d)}</span>${btn?`<span style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap">${btn}</span>`:''}</div>${hist}`}
const _resR10=resR;resR=function(){_resR10();if(!RN||!RN.orig)return;const h2=document.querySelector('#dlg h2');if(!h2)return;h2.insertAdjacentHTML('afterend',rmBar(RN.orig.key,RN.s))};
// Reservas: tocar na reserva abre a prévia (só leitura); "Editar reserva" abre o formulário de antes.
let resEditar=resOpen;
resOpen=function(i){const G=RGL[i];if(!G)return;const rows=RESA().filter(r=>rk(r)==G.k),r0=rows[0];if(!r0)return;
  const tot=rows.reduce((t,r)=>t+(+r.q||0),0),d=dias(r0.c,r0.d||r0.c),
   org=r=>isExt(r)?(String(r.o).toUpperCase()=='TERCEIRO'?'Terceiro':'Parceiro')+(r.fn?' · '+esc(r.fn):''):'Nosso estoque',
   it=r=>{const kit=!isExt(r)&&kitOf(r.eq);return `<div class="avl"><span class="avm">${esc(r.eq)}</span><span class="avq">${r.q} un</span><span class="avd">${org(r)}</span><span class="avs"></span></div>${kit?`<details class="rvk"><summary class="sub">Acessórios do kit (${kit.length})</summary>${kit.map(a=>`<div class="sub">${a[1]*r.q}× ${esc(a[0])}</div>`).join('')}</details>`:''}`};
  dlg(`<h2>${r0.rm?'RM '+esc(r0.rm)+' · ':''}${esc(r0.job||'(sem job)')}</h2>${r0.v?`<div class="sub">Criada por ${esc(r0.v)}</div>`:''}
  ${rmBar(G.k,r0.s)}
  <div class="rvg"><div><span>Status</span><b>${esc(r0.s)}</b></div><div><span>Carregamento</span><b>${fd(r0.c)}</b></div><div><span>Devolução</span><b>${fd(r0.d||r0.c)}</b></div><div><span>Duração</span><b>${d} dia${d==1?'':'s'}</b></div></div>
  <label>Equipamentos (${rows.length} ${rows.length==1?'item':'itens'} · ${tot} un)</label><div class="rvi">${rows.map(it).join('')}</div>
  ${rows.some(r=>r.mot)?`<label>Motivo do cancelamento</label><div class="sub">${esc(rows.find(r=>r.mot).mot)}</div>`:''}
  <div class="act"><button class="btn" onclick="close_()">Fechar</button><button class="btn" onclick="resGerarRM(${i})">Gerar RM</button><button class="btn p" onclick="resEditar(${i})">Editar reserva</button></div>`)};
function resGerarRM(i){const G=RGL[i];if(!G)return;const rows=RESA().filter(r=>rk(r)==G.k),r0=rows[0];if(!r0)return;RN={rm:r0.rm||'',job:r0.job,c:r0.c,d:r0.d||r0.c,l:rows.map(r=>({eq:r.eq,q:r.q}))};orcFromRN()}
/* ---- retorno parcial e encerramento ---- */
const retLines=x=>lines(x,'r').filter(l=>l.L&&!l.L.rd);
const _retItem10=retItem;retItem=function(x,t){if(t.retDone||t.boDone)return;_retItem10(x,t)};
function fkAdd(eq,idx,name,q,x,rid){S.fk.push({id:'FK'+Date.now().toString(36)+Math.random().toString(36).slice(2,4),eq,idx:String(idx),name,q,rm:x.rm,by:me(),ts:Date.now(),open:true,rid})}
// pelo nome da peça: a posição dela muda quando o kit muda
const fkFor=(eq,nome)=>S.fk.filter(f=>emBusca(f,S.po)&&f.eq==eq&&f.name==nome&&f.idx!='est');
function remBO(o){const id='BO-'+Date.now().toString(36)+Math.random().toString(36).slice(2,4);S.bo.unshift({id,eq:o.eq,unit:'',rm:o.rm||'',qty:o.qty||1,desc:o.desc||'',st:'Aberto',ts:Date.now(),by:me(),dev:false,rem:true,exid:o.exid,hist:[{ts:Date.now(),st:'Aberto',by:me()}]});return id}
function retRegister(x,trouxe,recebeu,final){const L=retLines(x);if(!L.length&&!final)return null;
  const id='R'+Date.now().toString(36),r={id,ts:Date.now(),trouxe,recebeu,early:!!(x.rp&&td()<x.rp),final:!!final,lines:[]};
  L.forEach(l=>{const t=l.t,idx=l.idx,ln=l.L,main=idx=='m',a=main?null:kitOf(t.eq,t)[+idx],name=main?t.eq:a[0];
    const exp=ln.q0!=null?ln.q0:(main?t.qty:accQ(x,t,idx)),client=ln.st=='canc'&&ln.m=='Cancelado pelo cliente';
    const got=client?exp:ln.st=='canc'?0:ln.st=='qtd'?ln.q:exp,miss=Math.max(0,exp-got);
    r.lines.push({eq:t.eq,idx,name,exp,got,miss,st:ln.st,m:ln.m||'',o:ln.o||''});ln.rd=id;
    if(main){t.ret=t.qty;
      if(ln.st=='canc'&&!client){t.boDone=true;openBO({eq:t.eq,unit:t.unit,rm:x.rm,qty:t.qty,desc:(ln.m||'Não devolvido')+' · RM '+x.rm});S.bo[0].exid=x.id}
      else if(!client){t.retDone=true;_retItem10(x,t);if(miss>0){openBO({eq:t.eq,qty:miss,rm:x.rm,desc:'Faltou na devolução ('+miss+' un) · RM '+x.rm});S.bo[0].exid=x.id}}}
    else if(!client&&(miss>0||(ln.st=='canc'))){const m=ln.m=='Manutenção';remBO({eq:t.eq,rm:x.rm,qty:Math.max(1,miss),exid:x.id,desc:(m?'Acessório avariado: ':'Acessório faltando: ')+name+(miss?' ('+miss+')':'')});if(!m)fkAdd(t.eq,idx,name,Math.max(1,miss),x,id)}});
  x.rets=x.rets||[];x.rets.push(r);xlog(x,'Retorno '+(final?'final':'parcial')+' registrado · '+r.lines.length+' linha(s)');ev('RM '+x.rm,'Retorno '+(final?'final':'parcial')+' · trouxe '+(trouxe||'—')+' · recebeu '+(recebeu||'—'));save();return r}
function exRetDlg(){const x=EX(cx);if(!x||!exNeed())return;const L=retLines(x);if(!L.length){say('Confirme ao menos uma linha antes de registrar o retorno');return}
  dlg(`<h2>Registrar retorno</h2><div class="sub">${L.length} linha(s) conferida(s) · ${x.rp&&td()<x.rp?'antes do prazo ('+fd(x.rp)+')':'dentro do prazo'}</div><label>Quem trouxe</label><input id="rt" value="${esc(x.dev_by||'')}"><label>Quem recebeu</label><input id="rr2" value="${esc(me())}"><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="exRetGo()">Registrar</button></div>`)}
function exRetGo(){const x=EX(cx),t=$('#rt').value.trim(),r=$('#rr2').value.trim();if(!t||!r){say('Informe quem trouxe e quem recebeu');return}retRegister(x,t,r,false);close_();render();say('Retorno registrado')}
function exClose(){const x=EX(cx);if(!x||!exNeed())return;const pend=lines(x,'r').filter(l=>!l.L),bos=S.bo.filter(b=>b.exid==x.id&&b.st!='Fechado');
  dlg(`<h2>Encerrar RM ${esc(x.rm)}</h2>${pend.length?`<div class="sub"><b>${pend.length} linha(s) sem conferência</b> serão registradas como não devolvidas.</div><details><summary class="sub" style="cursor:pointer">Ver linhas</summary>${pend.slice(0,40).map(l=>`<div class="sub">${esc(l.idx=='m'?l.t.eq:kitOf(l.t.eq,l.t)[+l.idx][0])}</div>`).join('')}</details>`:'<div class="sub">Todos os itens foram conferidos.</div>'}
  ${bos.length?`<label>Ocorrências em aberto (${bos.length})</label>${bos.map(b=>`<div class="row c" onclick="boDlg(${jsv(b.id)})"><div class="m"><b>${nm(b.eq)}</b><span>${esc(b.desc)}</span></div><span class="chip bad">Pendente</span></div>`).join('')}<div class="sub">Você pode encerrar a RM com essas pendências: elas continuam abertas até serem resolvidas.</div>`:''}
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="exCloseGo()">${pend.length||bos.length?'Encerrar com pendências':'Encerrar RM'}</button></div>`)}
function exCloseGo(){const x=EX(cx);if(!x)return;lines(x,'r').filter(l=>!l.L).forEach(l=>{putL(l.t,l.idx,'r',{st:'canc',m:'Faltante',pend:true,by:me(),ts:Date.now()});if(l.idx=='m')l.t.er='Falta peça';else{l.t.ck_r=l.t.ck_r||{};l.t.ck_r[l.idx]=false}});
  retRegister(x,x.dev_by||'',me(),true);x.items.forEach(t=>{if(!t.er)t.er='OK'});close_();advBase();xlog(x,'RM encerrada'+(S.bo.some(b=>b.exid==x.id&&b.st!='Fechado')?' com pendências':''));save();render()}
const _lnRow10=lnRow;lnRow=function(x,t,idx,k,ed){const L=getL(t,idx,k),done=k=='r'&&L&&L.rd;let h=_lnRow10(x,t,idx,k,done?false:ed);
  const nf=idx=='m'?t.eq:((kitOf(t.eq,t)||[])[+idx]||[''])[0],f=fkFor(t.eq,nf);const tag=(done?'<span class="chip ok">Devolvido</span>':'')+(f.length?`<button class="fkb" onclick="fkDlg(${EQ.findIndex(e=>e.n==t.eq)},${jsv(nf)})" aria-label="Falta registrada em ocorrência anterior" title="Falta registrada">! Falta registrada</button>`:'');
  return tag?h.replace(/(<div class="lh">[\s\S]*?)<\/div>/,'$1'+tag+'</div>'):h};
function fkDlg(ei,nome){const e=EQ[ei];if(!e)return;const L=fkFor(e.n,nome);if(!L.length){close_();return}
  dlg(`<h2>Falta conhecida</h2><div class="sub">${nm(e.n)} · ${esc(L[0].name)}</div>${L.map(f=>`<div class="row"><div class="m"><b>Faltam ${f.q}</b><span>RM ${esc(f.rm)} · anotado por ${esc(f.by)} · ${hm(f.ts)}</span></div><button class="btn s" onclick="fkOk(${jsv(f.id)})">Encontrei</button></div>`).join('')}<div class="sub">A lista completa está em Manutenção → Procurar.</div><div class="act"><button class="btn" onclick="close_()">Fechar</button></div>`)}
function fkOk(id){proAchei(id)}
/* B.O. lembrete: resolução, patrimônio, PDF */
const _boSet10=boSet;boSet=function(id,st){const b=S.bo.find(x=>x.id==id);if(b&&b.rem){if(st=='Fechado'&&!isG()){say('Só a Gestão pode fechar a ocorrência');return}b.st=st;b.hist.unshift({ts:Date.now(),st,by:me()});if(st=='Fechado'){S.fk.filter(f=>f.open&&!f.lk&&!f.po&&f.eq==b.eq&&f.rm==b.rm).forEach(f=>{f.open=false;f.ok=Date.now()});postSys('Locação','Ocorrência fechada: '+b.eq)}ev(b.eq,'Ocorrência '+st);save();boDlg(id);return}_boSet10(id,st)};
const _boDlg10=boDlg;boDlg=function(id){_boDlg10(id);const b=S.bo.find(x=>x.id==id),a=document.querySelector('#dlg .act');if(!b||!a)return;const r=b.res||{};
  a.insertAdjacentHTML('beforebegin',`<label>Resolução</label><div class="steps">${[['rest','Restaurado'],['mant','Passou por manutenção'],['rec','Recuperado']].map(z=>`<label class="chip n" style="cursor:pointer;margin:0"><input type="checkbox" style="width:auto;vertical-align:middle" ${r[z[0]]?'checked':''} onchange="boRes(${jsv(b.id)},${jsv(z[0])},this.checked)"> ${z[1]}</label>`).join('')}</div>
  <label>Patrimônio ou nº de série ${b.unit||b.pat?'':'<span class="chip wr">a identificar</span>'}</label><input value="${esc(b.pat||'')}" placeholder="${b.unit?'Unidade já vinculada':'Informe quando souber'}" onchange="boPat(${jsv(b.id)},this.value)">
  <div class="steps" style="margin-top:8px"><button class="btn s" onclick="boPdf(${jsv(b.id)})">Gerar PDF da ocorrência</button><button class="btn s" onclick="boCopy(${jsv(b.id)})">Copiar resumo</button></div>`)};
function boRes(id,k,v){const b=S.bo.find(x=>x.id==id);b.res=b.res||{};b.res[k]=v;ev(b.eq,'Resolução da ocorrência: '+k+' '+(v?'sim':'não'));save()}
function boPat(id,v){const b=S.bo.find(x=>x.id==id);b.pat=v.trim();ev(b.eq,'Patrimônio/série informado na ocorrência: '+b.pat);save();boDlg(id)}
const boTxt=b=>'OCORRÊNCIA '+b.id+'\nEquipamento: '+b.eq+(b.pat?' ('+b.pat+')':'')+'\nRM: '+(b.rm||'—')+'\nDescrição: '+(b.desc||'—')+'\nSituação: '+faseBO(b,S)+'\nAberta em '+hm(b.ts)+' por '+b.by+(b.lib?'\nEquipamento liberado em '+hm(b.lib)+(b.libBy?' por '+b.libBy:''):'')+(b.motivo?'\nMotivo do fechamento: '+b.motivo:'')+'\nParecer da Gestão: '+(b.parecer||'—')+'\nFrentes: '+((b.fr||[]).map(f=>'\n  - '+f.tipo+(f.titulo?' ('+f.titulo+')':'')+' · '+f.setor+' · '+statusFrente(f,S)+(f.valor!=null?' · R$ '+Number(f.valor).toFixed(2).replace('.',','):'')).join('')||'nenhuma');
function boCopy(id){const b=S.bo.find(x=>x.id==id);try{navigator.clipboard.writeText(boTxt(b)).then(()=>say('Resumo copiado'),()=>say('Não consegui copiar'))}catch(e){say('Não consegui copiar')}}
async function boPdf(id){const b=S.bo.find(x=>x.id==id);let dl=null;try{dl=DL}catch(e){}if(!dl){say('Download indisponível neste ambiente');return}
  try{await lib(PDFL)}catch(e){say('Não consegui carregar o gerador de PDF');return}
  try{const{PDFDocument,StandardFonts,rgb}=PDFLib,doc=await PDFDocument.create(),F=await doc.embedFont(StandardFonts.Helvetica),B=await doc.embedFont(StandardFonts.HelveticaBold),pg=doc.addPage([595,842]);let y=800;
    const w=(t,f,s)=>{String(t).split('\n').forEach(l=>{pg.drawText(l.replace(/[^\x20-\xFF]/g,'?').slice(0,95),{x:50,y,size:s,font:f,color:rgb(0,0,0)});y-=s+8})};
    w('Naymovie - Boletim de ocorrência',B,16);y-=6;w(boTxt(b),F,11);y-=8;w('Histórico',B,12);b.hist.slice().reverse().forEach(h=>w(hm(h.ts)+' - '+h.st+' - '+h.by,F,10));
    const bytes=await doc.save();await dl.save({filename:b.id+'.pdf',data:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)});say('PDF gerado')}catch(e){if(e&&e.code=='declined')return;say('Falha ao gerar o PDF')}}
/* ---- unidades a identificar (B.O., manutenção, indisponíveis) ---- */
function idList(kind){if(kind=='bo')return S.bo.filter(b=>b.st!='Fechado'&&!b.unit&&!b.pat).map(b=>({k:b.id,eq:b.eq,txt:b.desc||'',q:b.qty}));
  if(kind=='mt')return S.mt.filter(m=>m.st!='Concluído'&&!m.unit&&!m.pat&&!m.bo).map(m=>({k:m.id,eq:m.eq,txt:m.obs||'',q:m.qty}));
  return S.ind.map((m,i)=>({k:i,eq:m.eq,txt:m.motivo||'',q:m.q||1,u:m.unit||m.pat})).filter(r=>!r.u)}
function idCard(kind){const L=idList(kind);if(!L.length)return '';
  return `<details class="card"><summary style="cursor:pointer"><b>Unidades a identificar</b> <span class="chip wr">${L.length}</span></summary><div class="sub" style="margin:6px 0">Hoje esses registros estão só por quantidade. Informe o patrimônio ou o nº de série quando souber.</div>${L.slice(0,60).map(r=>`<div class="row"><div class="m"><b>${r.q}× ${nm(r.eq)}</b><span>${esc(String(r.txt).slice(0,80))}</span></div><button class="btn s" onclick="idDlg(${jsv(kind)},${jsv(r.k)})">Identificar</button></div>`).join('')}</details>`}
function idRec(kind,k){return kind=='bo'?S.bo.find(b=>b.id==k):kind=='mt'?S.mt.find(m=>m.id==k):S.ind[+k]}
function idDlg(kind,k){const r=idRec(kind,k);if(!r)return;const n=r.eq,us=units(n);
  dlg(`<h2>Identificar unidade</h2><div class="sub">${nm(n)}</div>${isMode(n)&&us.length?`<label>Unidade cadastrada</label><select id="idu"><option value="">Escolher…</option>${us.map(u=>`<option value="${u.id}">${esc(u.sn)||'Série pendente'}</option>`).join('')}</select>`:''}<label>Patrimônio ou nº de série</label><input id="idp" placeholder="Digite e salve; o cadastro é feito aos poucos"><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="idGo(${jsv(kind)},${jsv(k)})">Salvar</button></div>`)}
function idGo(kind,k){const r=idRec(kind,k),u=$('#idu')&&$('#idu').value,p=$('#idp').value.trim();if(!u&&!p){say('Escolha a unidade ou informe o patrimônio/série');return}
  if(u)r.unit=u;if(p)r.pat=p;ev(r.eq,'Unidade identificada: '+(p||u));save();close_();render();say('Unidade identificada')}
['mt','ind','bo'].forEach(k=>{const f=V[k];V[k]=function(){const h=f.apply(this,arguments),c=idCard(k),i=h.indexOf('<div class="card"');return c?(i>=0?h.slice(0,i)+c+h.slice(i):h+c):h}});
/* ---- pré-reserva visível ---- */
const _eqRows10=eqRows;eqRows=function(){const h=_eqRows10(),L=eqList().slice(0,60);
  return h.replace(/(<div class="row c" onclick="eqDlg\((\d+)\)">[\s\S]*?)<\/div>(?=<div class="row c" onclick="eqDlg|$)/g,(m,a,i)=>{const e=EQ[+i],p=e&&preInfo(e.n);return p?a+`<span class="chip n" title="Pré-reserva: não desconta do estoque">Pré-reserva ${p.q} · ${fd(p.first.c)}</span></div>`:m})};
(function(){const s=document.createElement('style');s.textContent='.rmb{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 14px;border-radius:12px;margin:10px 0;border:1px solid var(--ln);background:var(--bg)}.rmb.wr{background:var(--wrs);color:var(--wr);border-color:transparent}.rmb.ok{background:var(--oks);color:var(--ok);border-color:transparent}.rmb.bad{background:var(--bads);color:var(--bad);border-color:transparent}.rmb .sub{color:inherit;opacity:.85}.fkb{border:0;border-radius:999px;min-width:24px;min-height:24px;background:var(--wrs);color:var(--wr);font-weight:800;cursor:pointer;margin-left:6px}details.card>summary{list-style:revert}';document.head.appendChild(s)})();

/* ===== v11: chat privado por setor (gestão intervém) e alertas de compra sem enxurrada ===== */
const pk=(a,b)=>[a,b].sort().join('|');
const dedup=L=>{const s=new Set();return L.filter(m=>{if(!m.key)return true;if(s.has(m.key))return false;s.add(m.key);return true})};
convMsgs=function(ch){const me_=mySec();
  if(ch=='Tudo')return isG()?M.slice():[];
  if(ch=='Avisos')return M.filter(m=>m.by=='Sistema'&&(isG()||m.ch==me_));
  if(ch.startsWith('PAIR:')){if(!isG())return [];const [a,b]=ch.slice(5).split('|');return M.filter(m=>m.by!='Sistema'&&((m.f==a&&m.ch==b)||(m.f==b&&m.ch==a)||m.pair==pk(a,b)))}
  if(isG())return M.filter(m=>m.ch==ch||m.f==ch);
  return M.filter(m=>m.by!='Sistema'&&((!m.pair&&((m.f==me_&&m.ch==ch)||(m.f==ch&&m.ch==me_)))||m.pair==pk(me_,ch)))};
msgsHtml=function(ch){const rm=ch.startsWith('RM '),pr=ch.startsWith('PAIR:'),L=dedup(rm?M.filter(m=>m.ch==ch):convMsgs(ch));
  return L.map(m=>`<div class="mb ${m.by==me()?'me':''}"><small>${esc(m.by)}${m.f?' · '+esc(m.f):''}${isG()&&!rm&&!pr&&ch!='Avisos'?' → '+esc(m.ch):''}${m.pair&&m.f=='Gestão'?' · intervenção':''} · ${hm(m.ts)}</small>${esc(m.t)}</div>`).join('')||'<div class="empty">Sem mensagens.</div>'};
const _send11=send;send=function(ch,s){if(!ch.startsWith('PAIR:'))return _send11(ch,s);const i=$('#cm'+s);if(!i||!isG())return;const t=i.value.trim();if(!t)return;
  const [a,b]=ch.slice(5).split('|'),m={ch:a=='Gestão'?b:a,t,by:me(),f:'Gestão',ts:Date.now()};if(a!='Gestão'&&b!='Gestão')m.pair=pk(a,b);i.value='';
  if(CDB)CDB.add(m).catch(()=>say('Falha ao enviar'));else{M.push(m);try{localStorage.setItem(KEY+'m',JSON.stringify(M))}catch(e){}ml()}};
chatBox=function(ch,s){const ro=ch=='Avisos'||ch=='Tudo',pr=ch.startsWith('PAIR:');
  return `<div class="chat"><div class="ml" data-ch="${esc(ch)}">${msgsHtml(ch)}</div>${ro?'':`<div class="cin"><input id="cm${s}" placeholder="${pr?'Intervir nesta conversa':'Mensagem para '+esc(ch)}" onkeydown="if(event.key=='Enter')send(${jsv(ch)},${jsv(s)})"><button class="btn p" onclick="send(${jsv(ch)},${jsv(s)})">Enviar</button></div>`}</div>`};
badge=function(){const b=$('#bg');if(!b||!U)return;const me_=mySec(),n=$('#fab').classList.contains('o')?0:M.filter(m=>m.ts>seen&&m.by!=me()&&(m.ch==me_||(m.pair&&m.pair.split('|').includes(me_)))).length;b.hidden=!n;b.textContent=n};
let CHP='';
function chPairs(){const g={};M.forEach(m=>{if(m.by=='Sistema'||!m.f||!m.ch||m.f==m.ch||m.ch.startsWith('RM '))return;const k=m.pair||pk(m.f,m.ch);g[k]=Math.max(g[k]||0,m.ts)});return Object.keys(g).sort((a,b)=>g[b]-g[a])}
V.chat=function(){const g=isG(),tabs=g?['Conversas','Tudo'].concat(SEC,['Avisos']):SEC.filter(c=>c!=mySec()).concat(['Avisos']);if(!tabs.includes(CHN))CHN=tabs[0];
  let body;if(g&&CHN=='Conversas'){const P_=chPairs();if(!P_.includes(CHP))CHP=P_[0]||'';
    body=P_.length?`<select aria-label="Conversa" onchange="CHP=this.value;render()" style="margin-bottom:8px">${P_.map(k=>`<option value="${esc(k)}" ${k==CHP?'selected':''}>${esc(k.split('|').join(' ↔ '))}</option>`).join('')}</select>${chatBox('PAIR:'+CHP,'g')}`:'<div class="empty">Ainda não há conversas entre setores.</div>'}
  else body=chatBox(CHN,'g');
  return `<div class="hd"><div><h1>Chat</h1><div class="sub">${g?'Gestão: você vê todas as conversas e pode intervir':'Você vê só as conversas do seu setor com os demais'}</div></div></div><div class="tabs">${tabs.map(c=>`<button class="${c==CHN?'on':''}" onclick="CHN=${jsv(c)};render()">${c}</button>`).join('')}</div><div class="card">${body}</div>`};
/* ---- alertas de compra: 1 mensagem por dia, confirmação única, visual constante ---- */
function postKey(ch,t,key){const m={ch,t,by:'Sistema',f:'',ts:Date.now(),key:key+'|'+ch};if(LNK5)m.lnk=LNK5;if(CDB)CDB.add(m).catch(()=>{});else{M.push(m);try{localStorage.setItem(KEY+'m',JSON.stringify(M))}catch(e){}ml()}}
// o dia do último alerta fica só neste aparelho (não altera o pedido: dois aparelhos não entram em conflito); a chave única no banco evita repetir entre aparelhos
let ALD5={};try{ALD5=JSON.parse(localStorage.getItem(KEY+'ald'))||{}}catch(e){}
poCheck=function(){let ch=false;S.po.filter(poOpen).forEach(p=>{const s=poSla(p);if(s.st!='bad'||p.seen==p.st+':bad')return;const day=td();if(ALD5[p.id]==day||p.alD==day)return;ALD5[p.id]=day;
  const m='ATRASO DE COMPRA: '+p.piece+' ×'+p.qty+' ('+p.eq+') · '+p.st+' · '+s.txt+' · aguardando visualização de Compras';
  ['Compras','Expedição','Manutenção'].forEach(c=>postKey(c,m,'po-'+p.id+'-'+day));ch=true});if(ch)try{localStorage.setItem(KEY+'ald',JSON.stringify(ALD5))}catch(e){}};
function poSeenDlg(){const L=unseenPO();dlg(`<h2>Atrasos de compra</h2><div class="sub">Confirmar que viu é obrigatório. O parecer é opcional. Expedição e Manutenção recebem uma única mensagem de retorno.</div>${L.map(p=>`<div style="padding:8px 0;border-top:1px solid var(--ln)"><div class="m"><b>${esc(p.piece)} ×${p.qty}</b><div class="sub">${nm(p.eq)} · ${p.st} · ${poSla(p).txt}</div></div><input id="pp_${p.id}" placeholder="Parecer (opcional)" style="margin:6px 0" aria-label="Parecer"><button class="btn s p" onclick="poSeen(${jsv(p.id)})">Visualizado</button></div>`).join('')||'<div class="empty">Nenhum alerta pendente.</div>'}<div class="act"><button class="btn" onclick="close_()">Fechar</button>${L.length>1?'<button class="btn p" onclick="poSeenAll()">Marcar todos como visualizados</button>':''}</div>`)}
function poMark(p,par){p.seen=p.st+':bad';p.seenBy=me();p.seenTs=Date.now();if(par)p.parecer=par;ev(p.eq,'Atraso de compra visualizado: '+p.piece);const m='Compras VISUALIZOU o atraso ('+me()+'): '+p.piece+' ×'+p.qty+' ('+p.eq+') · '+p.st+(par?' · Parecer: '+par:'');['Expedição','Manutenção','Compras'].forEach(c=>postKey(c,m,'poseen-'+p.id+'-'+p.seen))}
function poSeen(id){const p=S.po.find(x=>x.id==id);if(!p)return;const i=$('#pp_'+id);poMark(p,i?i.value.trim():'');save();render();if(unseenPO().length)poSeenDlg();else close_();say('Alerta visualizado')}
function poSeenAll(){unseenPO().forEach(p=>{const i=$('#pp_'+p.id);poMark(p,i?i.value.trim():'')});save();render();close_();say('Alertas visualizados')}
const _render11=render;render=function(){_render11();if(!U||!(isC()||U.admin))return;const n=unseenPO().length,v=$('#v');if(!v)return;const old=document.getElementById('poBan');if(old)old.remove();
  if(n&&view!='po')v.insertAdjacentHTML('afterbegin',`<div id="poBan" class="card pulse" role="alert" style="background:var(--bads);color:var(--bad);cursor:pointer" onclick="poSeenDlg()"><b>${n} atraso(s) de compra sem visualização</b> · toque para confirmar que viu</div>`)};

/* ===== etapa 3: login real (Supabase Auth) ou perfis de teste no desenvolvimento ===== */
const AU=st.auth;
let USOK=false,USERR='';
lgView=function(){const l=$('#lg');l.hidden=false;document.body.style.overflow='hidden';
  if(AU.telaTeste){l.innerHTML=AU.telaTeste(esc);return}
  l.innerHTML=`<div class="lc"><div class="logo" style="padding:0"><i></i><span>Naymovie</span></div><h2>Entrar</h2><div class="sub">Controle de equipamentos</div>
  <label for="lu">Login</label><input id="lu" autocomplete="username" autocapitalize="none" spellcheck="false" onkeydown="if(event.key=='Enter'){event.preventDefault();$('#lp').value?doLogin():$('#lp').focus()}"><label for="lp">Senha</label><input id="lp" type="password" autocomplete="current-password" onkeydown="if(event.key=='Enter')doLogin()">
  <div id="le" role="alert" style="min-height:20px;color:var(--bad);font-weight:600;margin-top:6px"></div><button class="btn p" id="lb" style="width:100%;margin-top:8px" onclick="doLogin()">Entrar</button></div>`;setTimeout(()=>{const e=$('#lu');if(e)e.focus()},50)};
let LGIN=false;
doLogin=async function(){const le=$('#le'),bt=$('#lb');if(LGIN)return;if(Date.now()<LOCKT){le.textContent='Muitas tentativas. Aguarde alguns segundos.';return}
  const l=$('#lu').value.trim().toLowerCase(),p=$('#lp').value;if(!l||!p){le.textContent='Informe login e senha';return}
  le.textContent='';LGIN=true;bt.disabled=true;bt.textContent='Entrando…';
  try{U=await AU.entrar(l,p);FAIL=0;USOK=false;start()}
  catch(e){if(/inválidos/.test(e.message)){FAIL++;if(FAIL>=5){LOCKT=Date.now()+30000;FAIL=0}}le.textContent=e.message}
  finally{LGIN=false;bt.disabled=false;bt.textContent='Entrar'}};
/* troca obrigatória: a janela não fecha (nem com Esc repetido) até a senha ser trocada */
document.getElementById('dlg').addEventListener('keydown',e=>{if(LOCK&&e.key=='Escape'){e.preventDefault();e.stopPropagation()}},true);
document.getElementById('dlg').addEventListener('close',()=>{if(LOCK&&U&&U.must)setTimeout(()=>{if(LOCK&&U&&U.must&&!$('#dlg').open)pwDlg(true)},0)});
/* própria conta: sem opções que seriam ignoradas */
const _usDlg15=usDlg;usDlg=function(i){_usDlg15(i);const x=i==null?null:USERS[i];if(!x||x.id!=U.id)return;const a=$('#ua');if(a){a.value='1';a.disabled=true;a.title='Você não pode tirar seu próprio acesso de administrador'}const o=$('#uo');if(o)o.closest('label').remove()};
async function devLogin(u){try{U=await AU.entrar(u,'');USOK=false;start()}catch(e){say(e.message)}}
const _logout15=logout;logout=function(){AU.sair().catch(()=>{});USERS=[];USOK=false;_logout15()};
AU.aoSair(()=>{if(U)logout()});
pwSave=async function(f){const b=$('#p1').value;if(b!==$('#p2').value){say('As duas senhas não conferem');return}
  const bt=document.querySelector('#dlg .act .btn.p');if(bt)bt.disabled=true;
  try{await AU.trocarSenha(f?null:$('#p0').value,b,U.u);U.must=false;LOCK=false;close_();say('Senha atualizada')}
  catch(e){say(e.message)}finally{if(bt)bt.disabled=false}};
async function usLoad(){try{USERS=await AU.usuarios();USERR=''}catch(e){USERS=[];USERR=e.message}USOK=true;if(view=='adm')render()}
const _admV15=admView;admView=function(){if(!USOK){usLoad();return `<div class="hd"><div><h1>Administração</h1><div class="sub">Usuários, senhas e acessos</div></div></div><div class="card"><div class="empty">Carregando usuários…</div></div>`}
  let h=_admV15().replace(/<div class="card"><h3>Sobre a segurança<\/h3><div class="sub">[\s\S]*?<\/div><\/div>/,`<div class="card"><h3>Sobre a segurança</h3><div class="sub">Cada pessoa entra com o próprio login e senha. As senhas ficam só no servidor de autenticação do Supabase, nunca neste aparelho. Usuários bloqueados perdem o acesso na hora, e só administradores criam ou alteram usuários.</div></div>`);
  return USERR?h.replace('<div class="card h">',`<div class="card" role="alert" style="color:var(--bad)">Não consegui carregar os usuários: ${esc(USERR)} <button class="btn s" onclick="USOK=false;render()">Tentar de novo</button></div><div class="card h">`):h};
usSave=async function(i){const n=$('#un').value.trim(),u=$('#uu').value.trim().toLowerCase().replace(/\s+/g,''),pw=$('#up').value,tb=[...document.querySelectorAll('.ut:checked')].map(c=>c.value),tabs=tb.length==TABS.length?null:tb;
  if(!n||!u){say('Informe nome e login');return}
  if(i<0&&pw.length<6){say('Senha inicial com 6+ caracteres');return}
  const x0=i>=0?USERS[i]:null,eu=x0&&x0.id==U.id,ao=$('#uo');
  const x={id:x0?x0.id:null,u,n,f:$('#uf').value,admin:eu?true:$('#ua').value=='1',on:eu?true:(ao?ao.checked:true),tabs:eu?null:tabs,senha:pw||''};
  const bt=document.querySelector('#dlg .act .btn.p');if(bt)bt.disabled=true;
  try{await AU.salvarUsuario(x);if(eu){U.n=n;U.u=u;U.f=x.f}close_();say('Usuário salvo');USOK=false;render()}
  catch(e){say(e.message)}finally{if(bt)bt.disabled=false}};
usDel=async function(i){const x=USERS[i];if(!x||x.id==U.id){say('Você não pode excluir a si mesmo');return}
  try{await AU.excluirUsuario(x.id);close_();say('Usuário excluído');USOK=false;render()}catch(e){say(e.message)}};
usImport=function(){const L=PPL.filter(p=>p.n!='Gestor logístico').map(p=>({n:p.n,f:FUN.includes(p.f)?p.f:'Outro',u:p.n.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'')})).filter(p=>p.u.length>=2&&!USERS.some(x=>x.u==p.u));
  if(!L.length){say('Toda a equipe da planilha já tem usuário');return}
  dlg(`<h2>Importar equipe da planilha</h2><div class="sub">${L.length} pessoa(s) ganharão usuário. Todos começam com a mesma senha inicial e trocam no primeiro acesso.</div><div style="max-height:30vh;overflow:auto;margin:8px 0">${L.map(p=>`<div class="sub">${esc(p.n)} · login <b>${esc(p.u)}</b> · ${esc(p.f)}</div>`).join('')}</div><label>Senha inicial (6+ caracteres)</label><input id="ui0" autocomplete="off"><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="usImportGo()">Criar usuários</button></div>`);USIMP=L};
let USIMP=[];
async function usImportGo(){const pw=$('#ui0').value,ruim=senhaInvalida(pw);if(ruim){say(ruim);return}let c=0,err='';
  for(const p of USIMP){try{await AU.salvarUsuario({id:null,u:p.u,n:p.n,f:p.f,admin:false,on:true,tabs:null,senha:pw});c++}catch(e){err=e.message}}
  close_();say(c+' usuário(s) criado(s)'+(err?' · último erro: '+err:''));USOK=false;render()}

/* ===== ajustes 2026-12-02: chat e ajuda abrem pelo topo em janela no centro; aviso de mensagem nova ===== */
let NTS=Date.now(),ACX=null,NTT=0;const TTL=document.title;
const relMsg=m=>{if(!U)return false;const s=mySec();return m.by!=me()&&(m.ch==s||(m.pair&&m.pair.split('|').includes(s)))};
const HPSVG='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 17.2v.1"/></svg>';
function tbIcons(){const q=document.querySelector('#top .who button[aria-label="Escanear QR"]');if(!q||$('#tbChat')||!U)return;
  q.insertAdjacentHTML('beforebegin',`<button class="ib tbi" id="tbHelp" onclick="hpOpenTop()" title="Ajuda" aria-label="Ajuda" aria-haspopup="dialog">${HPSVG}</button><button class="ib tbi" id="tbChat" onclick="chatTop()" title="Chat" aria-label="Chat" aria-haspopup="dialog">${ic('chat')}<b class="tbn" hidden></b></button>`)}
const chatIsOpen=()=>!!$('#fab')&&$('#fab').classList.contains('o');
const chatOpen=()=>chatIsOpen()&&!document.hidden;
function chatShow(){if(HP.open)hpToggle(false);fab();fabT(1);setTimeout(()=>{const i=$('#cmp');if(i)i.focus()},50)}
function chatTop(){ntfHide();if(chatIsOpen())chatClose();else chatShow()}
function chatClose(){$('#fab').classList.remove('o');badge();const t=$('#tbChat');if(t)t.focus()}
function hpOpenTop(){if(!HP.open&&chatIsOpen())$('#fab').classList.remove('o');hpToggle();if(!HP.open){const t=$('#tbHelp');if(t)t.focus()}}
let DRG={};try{DRG=JSON.parse(localStorage.getItem(KEY+'drg')||'{}')||{}}catch(e){}
function drgPlace(el){if(!el)return;const p=DRG[el.id];if(!p){el.style.translate='';el.style.left='50%';el.style.top='50%';return}
  const r=el.getBoundingClientRect(),x=Math.min(Math.max(0,p.x),Math.max(0,innerWidth-r.width)),y=Math.min(Math.max(0,p.y),Math.max(0,innerHeight-60));
  el.style.translate='none';el.style.left=x+'px';el.style.top=y+'px'}
addEventListener('pointerdown',e=>{const h=e.target.closest('#fp .pph,#hpp .hh');if(!h||e.button>0||e.target.closest('button,select,input,a'))return;
  const el=h.closest('#fp,#hpp'),r=el.getBoundingClientRect(),ox=e.clientX-r.left,oy=e.clientY-r.top;e.preventDefault();el.classList.add('drg');
  const mv=ev=>{DRG[el.id]={x:ev.clientX-ox,y:ev.clientY-oy};drgPlace(el)};
  const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);el.classList.remove('drg');
    const q=el.getBoundingClientRect();DRG[el.id]={x:q.left,y:q.top};try{localStorage.setItem(KEY+'drg',JSON.stringify(DRG))}catch(x){}};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up)});
addEventListener('resize',()=>{if(chatIsOpen())drgPlace($('#fp'));if(HP.open)drgPlace($('#hpp'))});
hpPanelPos=function(){const p=$('#hpp');if(!p)return;p.style.width=Math.min(420,innerWidth-24)+'px';p.style.bottom='auto';p.style.maxHeight=Math.min(640,innerHeight-40)+'px';drgPlace(p)};
let RD={};try{RD=JSON.parse(localStorage.getItem(KEY+'rd')||'{}')||{}}catch(e){}
const cvOf=m=>m.by=='Sistema'?'Avisos':(m.f||'');
const RD0=+seen||0,rdOf=c=>RD[(U?U.u:'')+'|'+c]??RD0;
const unread=c=>M.filter(m=>relMsg(m)&&cvOf(m)==c&&m.ts>rdOf(c)).length;
function rdMark(){if(!U||!chatOpen())return;RD[U.u+'|'+PCH]=Date.now();try{localStorage.setItem(KEY+'rd',JSON.stringify(RD))}catch(e){}}
function cvSel(c){PCH=c;fab();fabT(1)}
fab=function(){const f=$('#fab');f.hidden=!U;if(!U)return;const opts=SEC.filter(c=>c!=mySec()).concat(['Avisos']);if(!opts.includes(PCH))PCH=opts[0];
  rdMark();
  $('#fb').innerHTML=ic('chat')+'<b id="bg" hidden></b>';
  $('#fp').innerHTML=`<div class="pph"><div><b>Chat</b><small>Converse com os outros setores</small></div><button type="button" class="hx" aria-label="Fechar chat" onclick="chatClose()">✕</button></div><div class="ppb"><div class="cvl" role="tablist" aria-label="Conversas">${opts.map(c=>{const n=c==PCH&&chatOpen()?0:unread(c);return `<button type="button" role="tab" class="cv${c==PCH?' on':''}${n?' nw':''}" aria-selected="${c==PCH}" onclick="cvSel(${jsv(c)})">${esc(c)}${n?`<b class="cvn" aria-label="${n} não lida${n>1?'s':''}">${n}</b>`:''}</button>`}).join('')}</div>${chatBox(PCH,'p')}</div>`;badge()};
const _fabT12=fabT;fabT=function(k){const was=chatIsOpen();_fabT12(k);if(!was&&chatIsOpen()){fab();drgPlace($('#fp'))}try{if(chatIsOpen()&&'Notification' in window&&Notification.permission=='default')Notification.requestPermission().catch(()=>{})}catch(e){}};
const _badge12=badge;badge=function(){_badge12();const n=U?M.filter(m=>relMsg(m)&&m.ts>rdOf(cvOf(m))&&!(chatOpen()&&cvOf(m)==PCH)).length:0;
  const t=$('#tbChat .tbn');if(t){t.hidden=!n;t.textContent=n}$('#tbChat')?.classList.toggle('pulse',!!n);document.title=(n?'('+n+') ':'')+TTL};
function beep(){try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;ACX=ACX||new A();if(ACX.state=='suspended')ACX.resume();const t=ACX.currentTime;
  [[880,0],[1320,.17]].forEach(([f,d])=>{const o=ACX.createOscillator(),g=ACX.createGain();o.type='sine';o.frequency.setValueAtTime(f,t+d);g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.3,t+d+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d+.15);o.connect(g);g.connect(ACX.destination);o.start(t+d);o.stop(t+d+.16)})}catch(e){}}
addEventListener('pointerdown',()=>{if(ACX)return;try{const A=window.AudioContext||window.webkitAudioContext;if(A)ACX=new A()}catch(e){}},{once:true});
function ntfHide(){const b=$('#ntf');if(b)b.hidden=true;clearTimeout(NTT)}
function ntfShow(m,n){let b=$('#ntf');if(!b){b=document.createElement('button');b.type='button';b.id='ntf';b.setAttribute('role','status');b.setAttribute('aria-live','polite');b.onclick=()=>ntfOpen();document.body.appendChild(b)}
  const de=m.by=='Sistema'?'Aviso do sistema':esc(m.by)+(m.f?' · '+esc(m.f):'');b.dataset.f=m.by=='Sistema'?'Avisos':(m.f||'');
  b.innerHTML=`${ic('chat')}<span>Nova mensagem${n>1?' (+'+(n-1)+')':''} — ${de}<small>${esc(m.t)}</small></span>`;b.hidden=false;clearTimeout(NTT);NTT=setTimeout(ntfHide,9000)}
function ntfOpen(){const b=$('#ntf'),f=b&&b.dataset.f;ntfHide();if(f&&f!=mySec())PCH=f;chatShow()}
function ntfCheck(){if(!U)return;const L=M.filter(m=>m.ts>NTS&&relMsg(m));if(!L.length)return;NTS=Math.max(NTS,...L.map(m=>m.ts));beep();
  if(chatOpen()){const o=L.filter(m=>cvOf(m)!=PCH);fab();if(!o.length)return;L.splice(0,L.length,...o)}
  const m=L[L.length-1];ntfShow(m,L.length);
  try{if(document.hidden&&'Notification' in window&&Notification.permission=='granted'){const x=new Notification('Naymovie · nova mensagem',{body:(m.by=='Sistema'?'':m.by+': ')+m.t,tag:'nm-chat'});x.onclick=()=>{focus();ntfOpen();x.close()}}}catch(e){}}
const _logout12=logout;logout=function(){_logout12();ntfHide();NTS=Date.now();document.title=TTL};
addEventListener('keydown',e=>{if(e.key=='Escape'&&chatIsOpen()&&!$('#dlg').open){e.preventDefault();chatClose()}});
const _ml12=ml;ml=function(){_ml12();ntfCheck()};
addEventListener('storage',e=>{if(e.key==KEY+'m'&&!CDB){try{M=JSON.parse(e.newValue||'[]')}catch(x){return}ml()}});
const _render12=render;render=function(){_render12();tbIcons();badge()};

/* ===== itinerário: recolher e transporte nosso x do cliente (2026-12-02) ===== */
let ITC=true;try{const v=localStorage.getItem(KEY+'itc');if(v!=null)ITC=v=='1'}catch(e){}
function itTog(){ITC=!ITC;try{localStorage.setItem(KEY+'itc',ITC?'1':'0')}catch(e){}render()}
function itTr(v){const x=EX(cx);if(!x)return;itOf(x).tr=v;ev('RM '+x.rm,v=='cliente'?'Transporte: do cliente':'Transporte: nosso');save();render();say(v=='cliente'?'Transporte do cliente: sem rastreamento de trajeto':'Nosso transporte: acompanhe os trechos')}
const ITFC=[['contato','Quem retira'],['tel','Telefone de quem retira'],['placa','Placa do veículo'],['hsai','Retirada prevista (hora)'],['hcol','Devolução prevista (hora)']];
const _itCard13=itCard;itCard=function(x){const it=itOf(x),cl=it.tr=='cliente',n=it.trechos.length;
  const sum=cl?'Transporte do cliente':'Nosso transporte · '+(n?it.trechos[n-1].k+' ('+n+'/'+TRE.length+')':'nenhum trecho marcado');
  const head=`<div class="ith"><h3>Itinerário e acompanhamento</h3><span class="its">${esc(sum)}</span>${ITC&&!cl&&n<TRE.length?'<button class="btn s p" onclick="itMark()">Marcar agora</button>':''}<button type="button" class="btn s" aria-expanded="${!ITC}" onclick="itTog()">${ITC?'Expandir':'Recolher'}</button></div>`;
  if(ITC)return `<div class="card itc">${head}</div>`;
  const tr=`<div class="itr" role="radiogroup" aria-label="Transporte"><label><input type="radio" name="itr" ${cl?'':'checked'} onchange="itTr('nosso')"> Nosso transporte</label><label><input type="radio" name="itr" ${cl?'checked':''} onchange="itTr('cliente')"> Transporte do cliente</label></div>`;
  if(!cl)return _itCard13(x).replace('<div class="card"><h3>Itinerário e acompanhamento</h3>',`<div class="card itc">${head}${tr}`);
  return `<div class="card itc">${head}${tr}<div class="sub" style="margin:8px 0">O cliente retira e devolve no depósito. Não há rastreamento de trajeto: a saída e o retorno ficam registrados nas conferências.</div><div class="g3">${ITFC.map(f=>`<div><label for="itf_${f[0]}">${f[1]}</label><input id="itf_${f[0]}" value="${esc(it[f[0]]||'')}" onchange="itSet(${jsv(f[0])},this.value)"></div>`).join('')}</div></div>`};
const _exRow13=exRow;exRow=function(x){const s=_exRow13(x);return x.it&&x.it.tr=='cliente'?s.replace(/<\/div>$/,'<span class="chip n">Transporte do cliente</span></div>'):s};
const _ofe13=orcFromEx;orcFromEx=function(){_ofe13();const o=O(),x=EX(cx);if(!o||!x||!x.it||x.it.tr!='cliente')return;o.obs=['TRANSPORTE: POR CONTA DO CLIENTE (RETIRA E DEVOLVE NO DEPÓSITO)'].concat(o.obs?[o.obs]:[]).join('\n');save();render()};
(()=>{const h=HELP.find(e=>e.id=='itinerario');if(h){h.k+=' recolher expandir transporte cliente retira nosso';h.a+=' No topo do cartão escolha <b>Nosso transporte</b> (com os 5 trechos) ou <b>Transporte do cliente</b> (o cliente retira e devolve; não há rastreamento). O botão <b>Recolher</b> esconde o cartão e mostra só o resumo.'}})();

/* ===== três conferências: separação → saída → Alugado → retorno → Encerrado (2026-12-02) ===== */
PL.splice(0,PL.length,'Conferência de separação','Conferência de saída','Alugado','Conferência de retorno','Devolvido');
const STG={p:'Separação',s:'Saída',r:'Retorno'};
const lnName=(t,idx)=>idx=='m'?t.eq:((kitOf(t.eq,t)||[])[+idx]||[''])[0]+' (acessório de '+t.eq+')';
const lnKey=(x,t,idx,k)=>x.id+'|'+t.id+'|'+idx+'|'+k;
const lnTxt=o=>o?LSN[o.st]+(o.st=='qtd'?' ('+o.q0+' → '+o.q+')':'')+(o.m?' · '+o.m:'')+(o.o?' · '+o.o:''):'desmarcado';
function lnUndoNotes(x,t,idx,k){const L=getL(t,idx,k);if(L&&L.from&&L.from!=k)lnUndoNotes(x,t,idx,L.from);
  const key=lnKey(x,t,idx,k),mb=S.mt.length;S.mt=S.mt.filter(m=>!(m.lnk==key&&m.st=='Entrada'));const nm_=mb-S.mt.length,keepMt=S.mt.some(m=>m.lnk==key);
  const b=M.length;M=M.filter(m=>m.lnk!=key||(keepMt&&m.ch=='Manutenção'));const n=b-M.length;
  if(n){if(CHAT5)CHAT5.apagarAvisos(key,keepMt?'Manutenção':null);else try{localStorage.setItem(KEY+'m',JSON.stringify(M))}catch(e){}ml()}
  if(n||nm_)xlog(x,STG[k]+': '+lnName(t,idx)+' · avisos desfeitos ('+n+' aviso(s)'+(nm_?', entrada na manutenção removida':'')+')')}
const _lnPhoto13=lnPhoto;lnPhoto=function(t,x,k){return k=='p'||_lnPhoto13(t,x,k)};
const _lines13=lines;lines=function(x,k){const L=_lines13(x,k);if(k!='r')return L;
  return L.filter(l=>{const sm=getL(l.t,'m','s'),sl=getL(l.t,l.idx,'s');return !(sm&&sm.st=='canc')&&!(sl&&sl.st=='canc')})};
const _lnApply13=lnApply;lnApply=function(x,t,idx,k,o){const prev=getL(t,idx,k);
  if(prev&&prev.st=='canc'&&(!o||o.st!='canc'))lnUndoNotes(x,t,idx,k);
  xlog(x,STG[k]+': '+lnName(t,idx)+' → '+lnTxt(o));
  if(k!='p')return _lnApply13(x,t,idx,k,o);
  putL(t,idx,k,o);
  if(idx=='m'){if(prev&&prev.st=='canc'&&(!o||o.st!='canc')){if(t.es=='Cancelado')t.es='';if(t.er=='Cancelado')t.er=''}if(o&&o.st=='canc'){t.es='Cancelado';t.er='Cancelado'}}
  ev(t.eq,(idx=='m'?'Item':'Acessório '+((kitOf(t.eq,t)||[])[+idx]||[''])[0])+' (separação): '+lnTxt(o)+' · RM '+x.rm);save();render()};
const _lnCancGo13=lnCancGo;lnCancGo=function(tid,idx,m){const c=lnCtx(tid,idx);if(!c.t)return;const key=lnKey(c.x,c.t,idx,c.k);
  if(c.L&&c.L.st=='canc')lnUndoNotes(c.x,c.t,idx,c.k);
  const b=M.length,mb=new Set(S.mt.map(z=>z.id));LNK5=key;try{_lnCancGo13(tid,idx,m)}finally{LNK5=null}
  M.slice(b).forEach(z=>{if(z.by=='Sistema')z.lnk=key});try{localStorage.setItem(KEY+'m',JSON.stringify(M))}catch(e){}
  S.mt.forEach(z=>{if(!mb.has(z.id))z.lnk=key});save()};
const _bulkConf13=bulkConf;bulkConf=function(items,onlyMain){const x=EX(cx),k=phk(x),er=x.items.map(t=>[t.er,t.ck_r&&Object.assign({},t.ck_r)]),d0=lines(x,k).filter(l=>l.L).length;
  _bulkConf13(items,onlyMain);if(k=='p')x.items.forEach((t,i)=>{t.er=er[i][0];if(er[i][1])t.ck_r=er[i][1];else delete t.ck_r});
  const n=lines(x,k).filter(l=>l.L).length-d0;if(n>0){xlog(x,STG[k]+': '+n+' linha(s) confirmadas em lote');save()}};
const _lnRow13=lnRow;lnRow=function(x,t,idx,k,ed){const h=_lnRow13(x,t,idx,k,ed),prevK=k=='s'?['p']:k=='r'?['p','s']:[];
  const tr=prevK.map(pk=>{const L=getL(t,idx,pk);if(!L||L.st=='conf'||L.from)return '';
    return `<div class="ltr"><b>${STG[pk]}</b> · ${LSN[L.st]}${L.st=='qtd'?' '+L.q0+' → '+L.q:''}${L.m?' · '+esc(L.m):''}${L.o?' · '+esc(L.o):''}${L.by?' · '+esc(L.by):''}</div>`}).join('');
  return tr?h.replace(/(<div class="lh">[\s\S]*?<\/div>)/,'$1'+tr):h};
const cfTitle=x=>x.phase=='SEPARACAO'?'Conferência de separação':(x.phase=='CONFERINDO_RETORNO'||x.phase=='ENCERRADA')?'Conferência de retorno':'Conferência de saída';
const _itemsCard13=itemsCard;itemsCard=function(x){return _itemsCard13(x).replace(/<h3>Conferência (de saída|de retorno)/,'<h3>'+cfTitle(x)).replace('Em campo: a conferência de saída','Alugado: a conferência de saída')};
const _adv13=advance;advance=function(){const x=EX(cx);if(!x)return;
  if(x.phase!='SEPARACAO')return _adv13();
  if(!exNeed())return;if(!x.items.length){say('Adicione ao menos um item');return}
  const n=countPend(x,'p');if(n){say(n+' linha(s) sem decisão na separação: confirme, altere, cancele ou observe');return}
  lines(x,'p').forEach(l=>{if(l.L&&(l.L.st=='canc'||l.L.st=='qtd')&&!getL(l.t,l.idx,'s')){putL(l.t,l.idx,'s',Object.assign({},l.L,{from:'p'}));if(l.idx=='m'&&l.L.st=='qtd'&&!l.t.es)l.t.es='OK'}});
  x.phase='CONFERINDO_SAIDA';xlog(x,'Separação conferida · Fase: '+PL[1]);ev('RM '+x.rm,'Fase: '+PL[1]);save();render();say(PL[1])};
const ADVL={'Avançar para Conferência de saída':'Confirmar separação','Avançar para Alugado':'Confirmar saída','Avançar para Conferência de retorno':'Iniciar retorno','Avançar para Devolvido':'Finalizar retorno'};
const _exd13=V.exd;V.exd=function(){let s=_exd13();for(const k in ADVL)s=s.replace('>'+k+'<','>'+ADVL[k]+'<');return s};
(()=>{const h=HELP.find(e=>e.id=='exp');if(h){h.k+=' conferencia separacao alugado encerrado';h.a='A expedição segue: <b>Conferência de separação</b> → <b>Conferência de saída</b> → <b>Alugado</b> → <b>Conferência de retorno</b> → <b>Devolvido</b>. Em cada conferência decida cada linha (Confirmado, Alterar quantidade, Cancelado ou Observações) e use o botão de confirmar a fase. O que a separação cancelou ou mudou de quantidade já chega pronto na saída, e as observações de cada fase continuam aparecendo até o retorno. Tudo fica no Histórico da RM. Se você desfizer um cancelamento, os avisos que ele gerou são apagados.'}})();

/* ===== correções da verificação das conferências (2026-12-02) ===== */
function accQ(x,t,idx){const a=(kitOf(t.eq,t)||[])[+idx],base=a?a[1]*t.qty:0,ph=x&&x.phase;
  const prev=ph=='CONFERINDO_RETORNO'||ph=='ENCERRADA'?['s','p']:ph=='CONFERINDO_SAIDA'||ph=='EM_CAMPO'?['p']:[];
  for(const k of prev){const L=getL(t,idx,k);if(L&&L.st=='qtd')return L.q}return base}
const noOut=t=>{const s_=getL(t,'m','s');return !!(s_&&s_.st=='canc')};
const _itemsCard14=itemsCard;itemsCard=function(x){if(x.phase!='CONFERINDO_RETORNO'&&x.phase!='ENCERRADA')return _itemsCard14(x);
  const out=x.items.filter(t=>!noOut(t)),n=x.items.length-out.length;const h=_itemsCard14(Object.assign({},x,{items:out}));
  return n?h.replace('</h3>',()=>`</h3><details class="cansai"><summary class="sub">${n} item(ns) cancelado(s) antes da saída não entram no retorno.</summary>${x.items.filter(noOut).map(t=>`<div class="lg">${lnRow(x,t,'m','s',false)}</div>`).join('')}</details>`):h};
const lnGuard=f=>function(...a){if(!canExp()){say('Só o setor Expedição (ou a Gestão) pode conferir as linhas');return}return f.apply(this,a)};
lnConf=lnGuard(lnConf);lnQtd=lnGuard(lnQtd);lnCanc=lnGuard(lnCanc);lnObs=lnGuard(lnObs);bulkConf=lnGuard(bulkConf);
const _lnRow14=lnRow;lnRow=function(x,t,idx,k,ed){return _lnRow14(x,t,idx,k,ed&&canExp())};
const _itemsCard15=itemsCard;itemsCard=function(x){const h=_itemsCard15(x);return canExp()?h:h.replace(/<button class="btn s" onclick="(confPend|catConf\([^)]*\))\(?\)?"[^>]*>[^<]*<\/button>/g,'').replace(/ · <a href="#" onclick="event\.preventDefault\(\);lnConfAll\(\d+\)"[^>]*>confirmar todos<\/a>/g,'')};

/* ===== administração leve: kits sem vínculo com busca por nome (em vez de 44 listas de 723 opções) ===== */
let KMV={},KMO=false;
kmView=function(){const L=Object.keys(DATA.unm).filter(k=>!S.kmap[k]);if(!L.length)return '';
  return `<div class="card"><h3>Kits sem equipamento vinculado (${L.length})</h3><div class="sub">Nomes da planilha que não bateram com o catálogo. Escolha o equipamento certo para cada um.</div><details ${KMO?'open':''} ontoggle="if(KMO!=this.open){KMO=this.open;render()}"><summary style="cursor:pointer;padding:8px 0">Abrir lista</summary>${KMO?L.map((k,j)=>`<div class="row"><div class="m"><b>${esc(k)}</b><span>${DATA.unm[k].length} peças</span></div><div class="ep" style="width:min(260px,45vw)"><input class="kmi" data-j="${j}" autocomplete="off" placeholder="Digite parte do nome…" aria-label="Equipamento para ${esc(k)}" value="${esc(KMV[j]||'')}"></div><button class="btn s" onclick="kmGo(${j})">Vincular</button></div>`).join(''):''}</details></div>`};
kmGo=function(j){const L=Object.keys(DATA.unm).filter(k=>!S.kmap[k]),k=L[j],n=KMV[j];if(!k)return;if(!n||!EQ.some(e=>e.n==n)){say('Escolha o equipamento na lista');return}
  kitAplica(n,(kitOf(n)||[]).concat(DATA.unm[k]));S.kmap[k]=n;KMV={};ev(n,'Kit vinculado: '+k);save();render();say('Kit vinculado')};
const _render16=render;render=function(){_render16();if(view=='adm'&&KMO)document.querySelectorAll('.kmi').forEach(inp=>{const j=+inp.dataset.j;inp.addEventListener('input',()=>{KMV[j]=''});epAttach(inp,eqOpts,o=>{KMV[j]=o.v;inp.value=o.t})})};

/* ===== etapa 4: dados no Supabase (st.store existe só com login Supabase; no modo teste nada muda) =====
   O store compara S/EQ com a última cópia do servidor e grava só as linhas alteradas.
   Só o backup gerado e ainda não confirmado fica neste aparelho (CHAVES_LOCAIS). */
const DB4=st.store;
if(DB4)syncTxt='Carregando dados…';
function usarCache(C){aplicarCache(C);EI=C.EI||{};fix()}
const _local4=local;local=function(){if(!DB4)return _local4();try{const o={};CHAVES_LOCAIS.forEach(k=>{if(S[k]!==undefined)o[k]=S[k]});localStorage.setItem(KEY,JSON.stringify(o))}catch(e){}};
const _push4=push;push=function(){if(!DB4)return _push4();if(U)DB4.salvar(S,EQ)};
const _start4=start;start=async function(){if(!DB4)return _start4();
  $('#lg').hidden=true;document.body.style.overflow='';$('#v').innerHTML='<div class="card" style="margin:40px">Carregando dados…</div>';
  try{usarCache(await DB4.carregar())}catch(e){$('#v').innerHTML='<div class="card" style="margin:40px">Não foi possível carregar os dados. Verifique a internet e recarregue a página.</div>';return}
  _start4()};
// mudanças de outros aparelhos (ou recarga após conflito): aplica quando não há janela aberta
let PEND4=null;
async function aplicar4(){if(!PEND4||!U||$('#dlg').open)return;const ap=PEND4;PEND4=null;try{usarCache(await ap());render()}catch(e){}}
if(DB4){DB4.aoMudar(ap=>{PEND4=ap;aplicar4()});$('#dlg').addEventListener('close',()=>setTimeout(aplicar4,0))}
// antes de conferir a disponibilidade, traz as reservas mais recentes do servidor
async function frescas4(){if(!DB4)return true;try{usarCache(await DB4.atualizar(['reservas','reserva_itens']));return true}catch(e){say('Sem conexão: não foi possível conferir a disponibilidade agora.');return false}}
const _resSave4=resSave;resSave=async function(){if(!await frescas4())return;_resSave4();if(DB4)DB4.descarregar().catch(()=>{})};
// "Pré-reservar para…" na Disponibilidade: confere de novo com as reservas mais recentes antes de gravar
const _avRes4=avRes;avRes=async function(i){if(!await frescas4())return;if(DB4){const e=EQ[i],f=livreTrava(e.n,AV.a,AV.b);if(f<AV.q){close_();say('Só há '+Math.max(0,f)+' de '+e.n+' no período');return}}_avRes4(i);if(DB4)DB4.descarregar().catch(()=>{})};
const _setImg4=setImg;setImg=async function(i,inp){if(!DB4)return _setImg4(i,inp);const f=inp.files[0];if(!f)return;const n=EQ[i].n;say('Enviando imagem…');
  try{const d=await shrink(f,640,.7),b=await (await fetch(d)).blob();EI[n]=await DB4.enviarImagem(n,b)}catch(e){say('Falha ao enviar');return}eqDlg(i);say('Imagem salva')};
const _logout4=logout;logout=async function(){if(DB4){try{await DB4.descarregar()}catch(e){}DB4.parar()}_logout4()};
// celular que dormiu ou aba escondida pode ter perdido avisos do tempo real: relê ao voltar
document.addEventListener('visibilitychange',()=>{if(DB4&&U&&document.visibilityState=='visible')DB4.ressincronizar()});
addEventListener('beforeunload',e=>{if(DB4&&DB4.pendente()){e.preventDefault();e.returnValue=''}});

/* ===== buscas: listas longas com "Mostrar mais" (antes cortavam em 50–80 sem aviso) ===== */
const MAIS={};
function maisLim(k,n){return MAIS[k]||n}
function maisBtn(k,total,n,acao){const lim=maisLim(k,n);return total>lim?`<div class="steps mais" style="justify-content:center;margin-top:8px"><button class="btn s" onclick="MAIS[${jsv(k)}]=${lim+n};${acao}">Mostrar mais (${total-lim} restantes)</button></div>`:''}
const _eqRowsM=eqRows;eqRows=function(){return _eqRowsM()+maisBtn('eq',eqList().length,60,'eqRefresh()')};
const _resRowsM=resRows;resRows=function(){return _resRowsM()+maisBtn('res',resGroups().length,80,'render()')};

/* ===== ponte com o HTML: os onclick="..." gerados pelas telas leem e gravam nomes globais.
   Cada nome deste módulo vira uma propriedade de window que lê/grava a variável do módulo. ===== */
/* ===== etapa 5: chat no Supabase (compras vão pelo store: pedidos_compra) =====
   As telas já sabiam mandar mensagem por CDB.add(m) e receber a lista M de fora; no modo Supabase, CDB é o módulo de chat. */
var LNK5=null,SEND5=null;
const CHAT5=st.chat;
if(CHAT5){
  CDB={add:m=>{const sv=SEND5;SEND5=null;return CHAT5.enviar(m).then(ok=>{if(!ok&&sv&&sv.i.isConnected&&!sv.i.value)sv.i.value=sv.v})}};
  CHAT5.aoMudar(L=>{M=L;ml()})}
// se a mensagem não for enviada, o texto volta para o campo
const _send5=send;send=function(ch,s){const i=$('#cm'+s);SEND5=i&&i.value.trim()?{i,v:i.value}:null;try{return _send5(ch,s)}finally{SEND5=null}};
const _start5=start;start=async function(){await _start5();if(!CHAT5||!U)return;try{M=await CHAT5.carregar();NTS=Date.now();ml()}catch(e){say('Não foi possível carregar o chat. Verifique a internet.')}};
const _logout5=logout;logout=async function(){if(CHAT5){CHAT5.parar();M=[]}return _logout5()};

/* ===== etapa 6: fotos no Supabase (expedição, B.O., faltas, arquivamentos e checklists vão pelo store) =====
   As telas já sabiam usar uma coleção de fotos na nuvem (PDB.add, PDB.where('ex','==',id).get(), PDB.doc(id).delete())
   e receber a lista P de fora; no modo Supabase, PDB é o módulo de fotos. */
const FOTOS6=st.fotos;let BK6=null;
if(FOTOS6){
  PDB={add:o=>FOTOS6.add(o),doc:id=>FOTOS6.doc(id),
    where:(c,op,v)=>{const q=FOTOS6.where(c,op,v);return{get:()=>q.get().catch(e=>{if(BK6)BK6.erro=true;throw e})}}};
  FOTOS6.aoMudar(L=>{P=L;if(view=='exd')render();if($('#dlg').open&&cur.item&&$('#dlg [onclick^="itemOk("]'))itemDlg(cur.item)})}
// a foto entra na lista P pelo módulo (já com o link do Storage); aqui só envia e avisa
const _addPh6=addPh;addPh=async function(inp,ex,item,kind,done){if(!FOTOS6)return _addPh6(inp,ex,item,kind,done);
  const f=inp.files[0];if(!f)return;say('Enviando foto…');const d=await shrink(f,720,.6);
  try{await FOTOS6.add({ex,item,kind,d,by:me(),ts:Date.now()})}catch(e){return}say('Foto salva');if(done)done()};
// backup trimestral: as fotos vão dentro do arquivo; se alguma não baixar, o backup não vale (elas seriam apagadas ao concluir)
const _bkGen6=bkGen;bkGen=async function(){if(!FOTOS6)return _bkGen6();BK6={erro:false};say('Baixando fotos para o backup…');
  try{await _bkGen6()}finally{const e=BK6.erro;BK6=null;if(e){S.pend=null;save();render();say('Algumas fotos não baixaram: backup incompleto. Verifique a internet e gere de novo.')}}};
const _start6=start;start=async function(){await _start6();if(!FOTOS6||!U)return;try{P=await FOTOS6.carregar();if(view=='exd')render()}catch(e){say('Não foi possível carregar as fotos. Verifique a internet.')}};
const _logout6=logout;logout=async function(){if(FOTOS6){FOTOS6.parar();P=[]}return _logout6()};

/* ===== expedição: acessórios num pop-up (2026-12-03) ===== */
let ACCD=null,ACCU=false;  // ACCU: lista aberta pelo QR (um a um, sem "Confirmar todos"; a câmera volta ao fechar)
function accDlg(tid,umAUm){const x=EX(cx),t=x&&x.items.find(i=>i.id==tid),kit=t&&kitOf(t.eq,t);if(!kit){ACCD=null;ACCU=false;return}ACCD=tid;ACCU=!!umAUm;
  const k=phk(x),ed=lnEdit(x)&&canExp(),dec=kit.filter((_,j)=>getL(t,String(j),k)).length;
  dlg(`<div class="accp"><h2>Acessórios</h2><div class="sub">${t.qty}× ${esc(t.eq)} · ${dec} de ${kit.length} decididos</div>${ed&&!ACCU&&dec<kit.length?`<div class="steps" style="margin:10px 0 4px"><button class="btn s" onclick="lnConfAll(${jsv(t.id)})">Confirmar todos</button></div>`:''}<div class="accl">${kit.map((a,j)=>lnRow(x,t,String(j),k,ed)).join('')}</div><div class="act"><button class="btn" onclick="close_()">Fechar</button></div></div>`)}
$('#dlg').addEventListener('close',()=>{if(ACCD==null)return;if($('#dlg .accp')){const u=ACCU;ACCD=null;ACCU=false;if(u)setTimeout(()=>{if(!$('#dlg').open&&view=='exd')scanDlg(1)},0);return}setTimeout(()=>{if(ACCD!=null&&!$('#dlg').open&&view=='exd')accDlg(ACCD,ACCU)},0)});
const _renderAcc=render;render=function(){_renderAcc();if(ACCD==null)return;if(view!='exd'||!EX(cx)){ACCD=null;ACCU=false;return}if($('#dlg').open&&$('#dlg .accp'))accDlg(ACCD,ACCU)};
/* ===== vendas simultâneas: quem salvar primeiro como RESERVADO garante; no outro formulário o item fica travado ===== */
const rfAberto=()=>!!($('#dlg').open&&$('#rfSave'));
const kitAberto=()=>!!(K&&$('#dlg').open&&$('#kdk'));
const rfLivre=n=>tmpOut(()=>use(n,RN.c,RN.d).free);
function resPede(){const t={};if(!RN||!['RESERVADO','ALUGADO'].includes(RN.s)||!RN.c||!RN.d)return t;RN.l.forEach(x=>{if(x.o=='PRÓPRIO'&&EQ.some(e=>e.n==x.eq))t[x.eq]=(t[x.eq]||0)+x.q});return t}
// equipamento → quantos há livres, só para os que o formulário pede além do livre (RN.trav: número que o banco mandou)
function resTravas(){const t=resPede(),o={};for(const n in t){let f=Math.max(0,tmpOut(()=>livreTrava(n,RN.c,RN.d)));if(RN.trav&&RN.trav[n]!=null)f=Math.min(f,RN.trav[n]);if(t[n]>f)o[n]=f}return o}
function rlvTxt(j){const x=RN&&RN.l[j];if(!x||x.o!='PRÓPRIO'||!['RESERVADO','ALUGADO'].includes(RN.s)||!RN.c||!RN.d||!EQ.some(e=>e.n==x.eq))return '';
  const tv=resTravas();if(x.eq in tv)return `<div class="rtrav" role="alert">🔒 Travado — só há ${tv[x.eq]} livre(s) no período. Diminua a quantidade, tire o item ou salve como PRÉ-RESERVA.</div>`+presRow(x.eq);
  const f=Math.max(0,rfLivre(x.eq)),p=resPede()[x.eq]||0;   // aqui só passa do livre a peça que já sai junto com outros equipamentos
  return `<div class="sub">${f} livre(s) no período</div>${p>f?`<div class="junf" role="status">Faltam ${p-f}: outros equipamentos já levam esta peça nestas datas. É só um aviso: dá para continuar.</div>`:''}`+presRow(x.eq)}
function resLiv(){if(!RN)return;document.querySelectorAll('#dlg .rlv').forEach(e=>{e.innerHTML=rlvTxt(+e.dataset.j)});const b=$('#rfSave');if(b)b.classList.toggle('trv',Object.keys(resTravas()).length>0);const j=$('#rfj');if(j)j.innerHTML=rfJunto()}
function resTravar(r){if(!RN)return;RN.trav=Object.assign({},RN.trav,{[r.eq]:r.livre});resLiv()}
const _resRV=resR;resR=function(){_resRV();resLiv()};
// salvar: trava antes de tudo; no Supabase, o formulário só fecha depois que o banco aceita
const _resSaveV=resSave;resSave=async function(){if(!RN)return;
  if(DB4&&!await frescas4())return;
  const tv=resTravas(),k=Object.keys(tv);
  if(k.length){resLiv();say('Item travado: '+k[0]+' — só há '+tv[k[0]]+' livre(s). Diminua a quantidade, tire o item ou salve como PRÉ-RESERVA.');return}
  if(!DB4)return _resSaveV();
  const cp=JSON.parse(JSON.stringify(RN)),b=$('#rfSave'),c0=close_;let fechou=false;
  if(b){b.disabled=true;b.textContent='Salvando…'}
  close_=function(){fechou=true};try{_resSave4()}finally{close_=c0}
  if(!fechou){if(b){b.disabled=false;b.textContent=cp.orig?'Salvar alterações':'Salvar reserva'}return}
  const rec=await DB4.descarregar().catch(()=>[]),t=(rec||[]).find(x=>x.tipo=='estoque');
  if(!t){close_();return}
  await frescas4();render();RN=cp;resR();resTravar(t)};
// com o formulário da reserva aberto, as mudanças de outros aparelhos entram na hora (os "livres" se atualizam)
aplicar4=async function(){if(!PEND4||!U)return;const rf=rfAberto();if($('#dlg').open&&!rf&&!kitAberto())return;const ap=PEND4;PEND4=null;
  try{usarCache(await ap());if(rf&&RN){RN.trav=null;resLiv()}render()}catch(e){}};
/* ===== vendas simultâneas: quem está online e alerta quando outra pessoa olha o mesmo equipamento ===== */
// Só avisa (não bloqueia nada): quem garante o estoque é o banco, ao salvar como RESERVADO.
const VENDAS=['Locação','Comercial','Gestão'];
let PRES=null,PRESE={online:[],outros:[]},PRESA=[],PRESH='',PRESL='',PREST=null,AVI=null;const PRESX=new Set();
const _avDlgV=avDlg;avDlg=function(i){_avDlgV(i);AVI=i};
// o que esta aba está olhando: formulário da reserva, item aberto na Disponibilidade ou orçamento aberto
function presFoco(){if(!U)return[];const L=[],dl=$('#dlg'),ok=n=>EQ.some(e=>e.n==n);
  if(dl.open&&$('#rfSave')&&RN)RN.l.forEach(x=>{if(x.o=='PRÓPRIO'&&ok(x.eq))L.push({eq:x.eq,q:x.q,c:RN.c||'',d:RN.d||RN.c||'',onde:'reserva'})});
  else if(dl.open&&$('#dlg .avres')&&AVI!=null&&EQ[AVI])L.push({eq:EQ[AVI].n,q:AV.q,c:AV.a||td(),d:AV.b||AV.a||td(),onde:'disponibilidade'});
  if(view=='orcd'){const o=O();if(o)(o.items||[]).forEach(it=>{if(ok(it.d))L.push({eq:it.d,q:+it.q||1,c:o.ini||'',d:o.fim||o.ini||'',onde:'orçamento'})})}
  return L}
const presK=a=>[a.uid,a.eq,a.q,a.c,a.d].join('|');
function presRow(n){const L=PRESA.filter(a=>a.eq==n);return L.length?`<div class="pres-row">👀 ${L.map(a=>esc(a.nome)+' também ('+a.q+' un)').join(' · ')}</div>`:''}
function presOnline(){const w=document.querySelector('#top .who');if(!w||!U)return;let e=$('#tbOn');
  if(!VENDAS.includes(U.f)&&!U.admin){if(e)e.remove();return}
  if(!e){w.insertAdjacentHTML('afterbegin','<div id="tbOn" class="tbon" role="status" aria-live="polite"></div>');e=$('#tbOn')}
  const L=PRESE.online.filter(p=>p.eu||VENDAS.includes(p.setor)),t=L.map(p=>p.eu?p.nome+' (você)':p.nome);
  const h=`<i class="ondot" aria-hidden="true"></i><span class="onl">Online: ${t.map(esc).join(', ')}</span><b class="onn">${L.length}</b>`;
  if(e.innerHTML!=h){e.innerHTML=h;e.title='Online agora: '+t.join(', ')}}
function presMostrar(){if(!U)return;PRESA=cruzar(presFoco(),PRESE.outros,(n,a,b)=>use(n,a,b).free);
  // com uma janela aberta, o alerta vai para dentro dela (a janela fica por cima de tudo e bloqueia o resto da tela)
  const dl=$('#dlg'),alvo=dl.open?dl:document.body;let box=$('#presAl');
  if(!box){box=document.createElement('div');box.id='presAl';box.setAttribute('aria-live','polite');PRESH=''}
  if(box.parentNode!==alvo)alvo.appendChild(box);
  const V=PRESA.map((a,i)=>({a,i})).filter(({a})=>!PRESX.has(presK(a))).slice(0,3);
  const h=V.map(({a,i})=>`<div class="pal${a.risco?' bad':''}" role="status"><i class="pdot" aria-hidden="true"></i><div class="pt"><b>${esc(a.nome)} também está olhando ${esc(a.eq)}</b><span>${a.q} un · ${fd(a.c)}${a.d&&a.d!=a.c?'–'+fd(a.d):''} · ${esc(a.onde)}${a.risco?` · Juntas pedem ${a.junto}, há ${Math.max(0,a.livre)} livre(s) — quem salvar primeiro como RESERVADO garante`:''}</span></div><button class="ib" onclick="presFechar(${i})" aria-label="Fechar aviso" title="Fechar">✕</button></div>`).join('');
  if(h!=PRESH){PRESH=h;box.innerHTML=h}
  const r=PRESA.map(presK).join(';');if(r!=PRESL){PRESL=r;if(rfAberto())resLiv()}
  presOnline()}
function presFechar(i){const a=PRESA[i];if(a)PRESX.add(presK(a));presMostrar()}
function presTick(){if(!PRES)return;PRES.foco(presFoco());presMostrar()}
function presEntrar(){if(PRES||!U)return;
  const tr=st.auth&&st.auth.modo==='supabase'?transporteSupabase(st.auth.client):transporteLocal('nm-presenca');
  PRES=criarPresenca({transporte:tr,eu:{uid:U.id||U.u,nome:U.n,setor:U.f}});
  PRES.aoMudar(e=>{PRESE=e;presMostrar()});PRES.entrar();PRES.foco(presFoco());PREST=setInterval(presTick,1000)}
function presSair(){clearInterval(PREST);PREST=null;if(PRES)PRES.sair();PRES=null;PRESE={online:[],outros:[]};PRESA=[];PRESX.clear();PRESH='';const b=$('#presAl');if(b)b.innerHTML='';const e=$('#tbOn');if(e)e.remove()}
const _startV=start;start=async function(){await _startV();presEntrar()};
const _logoutV=logout;logout=async function(){presSair();return _logoutV()};
const _renderV=render;render=function(){_renderV();if(PRES)presOnline()};
addEventListener('pagehide',()=>{if(PRES)PRES.sair()});
const _dlgV=dlg;dlg=function(h){_dlgV(h);if(PRES)presMostrar()};
$('#dlg').addEventListener('close',()=>{if(PRES)presMostrar()});
/* ===== triagem de B.O.: o B.O. espera a Gestão; frentes com setor responsável; liberar; fechar só com tudo concluído =====
   Substitui a cadeia antiga Aberto → Em manutenção → Reparado → Conferido → Fechado (BS/boSet/boRes) e a entrada
   automática na manutenção. Mudanças numa frente não tocam o B.O. (setores diferentes trabalham ao mesmo tempo). */
let BOT='t',FRS='',PES=[];
async function pesLoad(){try{PES=await AU.pessoas()}catch(e){PES=[]}}
const pesNome=id=>{const p=PES.find(x=>x.id==id);return p?p.nome:'pessoa do setor'};
const frSt=f=>statusFrente(f,S);
const frCor=s=>s=='Concluída'?'ok':s=='Cancelada'||s=='Aberta'?'n':s=='Em andamento'?'wr':'bad';
const brl=v=>'R$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
function frDe(k,id){if(!id)return null;for(const b of S.bo)for(const f of b.fr||[])if(f[k]==id)return {b,f};return null}
function boLog(b,t){b.hist=b.hist||[];b.hist.unshift({ts:Date.now(),st:t,by:me()})}
function boSoltar(b){const u=b.unit?rawUnit(b.unit):null;if(u&&u.st=='bo'){u.st='ok';u.ts=Date.now();uev(u,'Liberado para locação (B.O. '+b.id+')')}}

openBO=function(o){const id='BO-'+Date.now().toString(36)+Math.random().toString(36).slice(2,4),
  b={id,eq:o.eq,unit:o.unit||'',rm:o.rm||'',qty:o.qty||1,desc:o.desc||'',st:'Aberto',ts:Date.now(),by:me(),dev:false,hist:[{ts:Date.now(),st:'Aberto',by:me()}]};
  S.bo.unshift(b);const u=o.unit?rawUnit(o.unit):null;if(u){u.st='bo';uev(u,'Ocorrência aberta: '+(o.desc||''))}
  ev(o.eq,'Ocorrência aberta'+(o.rm?' (RM '+o.rm+')':''));
  postSys('Gestão','Novo B.O. para triagem: '+o.eq+(o.desc?' · '+o.desc:'')+(o.rm?' · RM '+o.rm:''));postSys('Locação','Equipamento bloqueado: '+o.eq);return id};
const _remBOT=remBO;remBO=function(o){const id=_remBOT(o);postSys('Gestão','Novo B.O. para triagem: '+(o.desc||o.eq)+(o.rm?' · RM '+o.rm:''));return id};
boSet=function(id,st){if(st=='Fechado')boFechar(id)};
mtApply=function(m,st){if(m.st==st)return;m.st=st;m.hist=m.hist||[];m.hist.unshift({ts:Date.now(),st,by:me()});if(st=='Em reparo'&&!m.d_rep)m.d_rep=td();if(st=='Concluído')m.d_fim=td();
  ev(m.eq,'Manutenção: '+st);if(st=='Concluído'){const x=frDe('mt',m._id);if(x)postSys('Gestão','Frente concluída: Manutenção · '+m.eq+' · '+x.b.id)}};
const _poActT=poAct;poAct=function(id,st){_poActT(id,st);const p=S.po.find(x=>x.id==id);if(!p||p.st!=st||!['Recebido','Recusado'].includes(st))return;const x=frDe('po',p._id);
  if(x)postSys('Gestão',(st=='Recebido'?'Frente concluída: Compras · ':'Pedido recusado na frente de Compras · ')+p.eq+' · '+x.b.id)};
mtCanc=function(id){const m=S.mt.find(x=>x.id==id);if(!m)return;const x=frDe('mt',m._id);
  if(x&&frSt(x.f)!='Cancelada'){say('Esta manutenção faz parte de um B.O.: abra o B.O. em Manutenção → Ocorrências e cancele a frente de Manutenção.');return}
  dlg(`<h2>Cancelar manutenção</h2><div class="sub">${esc(m.eq)} volta a ficar disponível. Use quando o registro foi lançado por engano.</div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p bad" onclick="mtCancGo(${jsv(id)})">Cancelar manutenção</button></div>`)};

boView=function(){const K={t:'Em triagem',a:'Em andamento',e:'Fechado'},L=S.bo.filter(b=>(faseBO(b,S)==K[BOT]||BOT=='a'&&faseBO(b,S)=='Pronto para fechar')&&(!SQ.bo||smart(SQ.bo,b.eq+' '+b.desc+' '+(b.rm||'')+' '+b.id)));
  return `<div class="hd"><div><h1>Ocorrências</h1><div class="sub">O B.O. espera a Gestão decidir; cada frente tem um setor responsável e o B.O. só fecha com todas concluídas</div></div><button class="btn p" onclick="boNew(0)">Nova ocorrência</button></div>
  <div class="tabs">${[['t','Em triagem'],['a','Em andamento'],['e','Fechadas']].map(([c,t])=>`<button class="${BOT==c?'on':''}" onclick="BOT=${jsv(c)};render()">${t}</button>`).join('')}</div>
  ${sbox('bo','Buscar equipamento, RM, código ou descrição',"render();sfocus('bo')")}<div class="card">${L.map(b=>{const n=(b.fr||[]).filter(f=>ativa(f,S)).length,fa=faseBO(b,S);
    return `<div class="row c" onclick="boDlg(${jsv(b.id)})">${thumb(b.eq)}<div class="m"><b>${nm(b.eq)}</b><span>${esc(b.desc)||'—'}${b.rm?' · RM '+esc(b.rm):''} · ${dAgo(b.ts)} d${n?` · ${n} frente${n>1?'s':''} em aberto`:''}${b.lib&&b.st!='Fechado'?' · equipamento liberado':''}</span></div><span class="chip ${fa=='Fechado'||fa=='Pronto para fechar'?'ok':fa=='Em triagem'?'bad':'wr'}">${fa}</span></div>`}).join('')||'<div class="empty">Nenhuma ocorrência.</div>'}</div>`};

function boAnaliseHtml(A){if(A.semRM)return '<details class="rvk"><summary class="sub">Análise da RM</summary><div class="sub">Sem RM ligada a este B.O.</div></details>';
  const it=A.it||{},FS={p:'Separação',s:'Saída',r:'Retorno'},ST={conf:'Confirmado',qtd:'Quantidade alterada',canc:'Cancelado',obs:'Observação'},dados=[['Local',it.local],['Endereço',it.end],['Contato',[it.contato,it.tel].filter(Boolean).join(' - ')],['Veículo',[it.veic,it.placa].filter(Boolean).join(' · ')],['Motorista',it.mot],['Transporte',it.tr=='cliente'?'do cliente':'']].filter(x=>x[1]);
  return `<details class="rvk boan"><summary class="sub"><b>Análise da RM ${esc(A.rm)}</b> · ${esc(A.job||'')}</summary>
  <div class="sub">Cliente: ${esc(A.cli)||'—'} · saída prevista ${A.sp?fd(A.sp):'—'} · retorno previsto ${A.rp?fd(A.rp):'—'}</div>
  <div class="sub"><b>Quem liberou:</b> retirou ${esc(A.liberou.nome)||'—'}${A.liberou.doc?' (doc. '+esc(A.liberou.doc)+')':''}${A.liberou.conferiu?' · conferência de saída por '+esc(A.liberou.conferiu)+(A.liberou.em?' em '+hm(A.liberou.em):''):''}</div>
  <div class="sub"><b>Quem recebeu:</b> ${A.retornos.map(r=>`${r.final?'retorno final':'retorno parcial'}${r.ts?' em '+hm(r.ts):''}: trouxe ${esc(r.trouxe)||'—'}, recebeu ${esc(r.recebeu)||'—'}${r.early?' (antes do prazo)':''}`).join(' · ')||'sem retorno registrado'}</div>
  ${(it.trechos||[]).length?`<div class="sub"><b>Itinerário:</b> ${it.trechos.map(t=>`${esc(t.k)} ${t.ts?hm(t.ts):''}${t.by?' ('+esc(t.by)+')':''}`).join(' → ')}</div>`:''}
  ${dados.map(([k,v])=>`<div class="sub">${k}: ${esc(v)}</div>`).join('')}
  ${A.linhas.length?`<div class="sub" style="margin-top:6px"><b>Conferências deste equipamento</b></div>${A.linhas.map(l=>`<div class="sub">${FS[l.fase]} · ${esc(l.nome)} · ${ST[l.st]||esc(l.st)}${l.q!=null?' ('+l.q+(l.q0!=null?' de '+l.q0:'')+')':''}${l.m?' · '+esc(l.m):''}${l.o?' · '+esc(l.o):''}${l.by?' · '+esc(l.by):''}${l.ts?' '+hm(l.ts):''}</div>`).join('')}`:''}
  ${A.fotos.length?`<div class="ph">${A.fotos.map(p=>`<img src="${esc(urlSegura(p.d))}" alt="Foto de ${esc(p.kind)}" onclick="window.open(this.src)">`).join('')}</div>`:''}
  ${A.resumo.length?`<div class="sub" style="margin-top:6px"><b>Análises do sistema</b></div>${A.resumo.map(s=>`<div class="sub">${esc(s)}</div>`).join('')}`:''}</details>`}
function frRow(b,f){const s=frSt(f),h=(f.hist||[])[0];
  return `<div class="row c frl" data-fr="${f._id}" onclick="frDlg(${jsv(b.id)},${jsv(f._id)})"><div class="m"><b>${esc(f.tipo)}${f.titulo?' · '+esc(f.titulo):''}</b><span>${esc(f.setor)}${f.pessoa?' · '+esc(pesNome(f.pessoa)):''}${f.valor!=null?' · '+brl(f.valor):''}${h?' · '+esc(h.t||h.st||''):''}</span></div><span class="chip ${frCor(s)}">${s}</span></div>`}
function boHist(b){const L=(b.hist||[]).map(h=>({ts:h.ts,t:h.st,by:h.by}));(b.fr||[]).forEach(f=>(f.hist||[]).forEach(h=>L.push({ts:h.ts,t:f.tipo+': '+(h.t||h.st||''),by:h.by})));return L.sort((a,c)=>(c.ts||0)-(a.ts||0))}
boDlg=function(id){const b=S.bo.find(x=>x.id==id);if(!b)return;const g=isG(),ab=b.st!='Fechado',fa=faseBO(b,S),u=b.unit?rawUnit(b.unit):null,ph=P.filter(p=>p.ex==b.id&&p.kind=='bo'),
  A=analiseRM(b,{ex:S.ex,P,kitOf,resumo:o=>resumoAnalises({rm:o.rm,exps:S.ex,bos:S.bo,kitOf})}),F=b.fr||[];
  dlg(`<h2>${nm(b.eq)}</h2><div class="sub">${esc(b.id)}${b.rm?' · RM '+esc(b.rm):''}${u?' · série '+(esc(u.sn)||'pendente'):''}${b.qty>1?' · '+b.qty+' un':''} · aberto por ${esc(b.by||'—')} em ${hm(b.ts)}</div>
  <div class="steps" style="margin-top:8px"><span class="chip ${fa=='Fechado'||fa=='Pronto para fechar'?'ok':fa=='Em triagem'?'bad':'wr'}">${fa}</span>${b.rem?'<span class="chip n">Lembrete: não bloqueia</span>':''}</div>
  <div class="sub" style="margin-top:6px">${esc(b.desc)||'—'}</div>
  ${b.lib?`<div class="sub">Liberado por ${esc((b.libPor&&PES.find(p=>p.id==b.libPor)||{}).nome||b.libBy||'—')} em ${hm(b.lib)}</div>`:''}${!ab?`<div class="sub">Fechado${b.fechado?' em '+hm(b.fechado):''}${b.motivo?' · motivo: '+esc(b.motivo):''}</div>`:''}
  ${boAnaliseHtml(A)}
  <label>Parecer da Gestão</label>${g&&ab?`<textarea id="boPar" placeholder="O que foi analisado e o que está em processo" onchange="boParecer(${jsv(b.id)},this.value)">${esc(b.parecer||'')}</textarea>`:`<div class="sub">${esc(b.parecer)||'Ainda sem parecer.'}</div>`}
  <label>Frentes de trabalho (${F.length})</label><div class="frs">${F.map(f=>frRow(b,f)).join('')||'<div class="sub">Nenhuma frente ainda.</div>'}</div>${g&&ab?`<button class="btn s" id="frNova" onclick="frNova(${jsv(b.id)})">+ Nova frente</button>`:''}
  <label>Fotos</label>${ab?`<input type="file" accept="image/*" capture="environment" onchange="addPh(this,${jsv(b.id)},0,'bo',()=>boDlg(${jsv(b.id)}))">`:''}<div class="ph">${ph.map(p=>`<img src="${esc(urlSegura(p.d))}" alt="" onclick="window.open(this.src)">`).join('')}</div>
  <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" style="width:auto" ${b.dev?'checked':''} ${ab?'':'disabled'} onchange="boDev(${jsv(b.id)},this.checked)"> Peças devolvidas e conferidas</label>
  <label>Patrimônio ou nº de série ${b.unit||b.pat?'':'<span class="chip wr">a identificar</span>'}</label><input value="${esc(b.pat||'')}" placeholder="${b.unit?'Unidade já vinculada':'Informe quando souber'}" onchange="boPat(${jsv(b.id)},this.value)">
  <label>Histórico</label><div class="tl">${boHist(b).map(h=>`<div>${hm(h.ts)} · ${esc(h.t||'')} · ${esc(h.by||'')}</div>`).join('')}</div>
  <div class="steps" style="margin-top:8px"><button class="btn s" onclick="boPdf(${jsv(b.id)})">Gerar PDF da ocorrência</button><button class="btn s" onclick="boCopy(${jsv(b.id)})">Copiar resumo</button></div>
  <div class="act"><button class="btn" onclick="close_()">Fechar janela</button>${g&&ab&&!b.lib&&!b.rem?`<button class="btn" onclick="boLiberar(${jsv(b.id)})">Liberar equipamento</button>`:''}${g&&ab?`<button class="btn p" onclick="boFechar(${jsv(b.id)})">Fechar B.O.</button>`:''}</div>`)};
function boParecer(id,v){const b=S.bo.find(x=>x.id==id);if(!b||!isG())return;const t=v.trim();if(t==(b.parecer||''))return;b.parecer=t;boLog(b,'Parecer da Gestão atualizado');save();say('Parecer salvo')}
function boLiberar(id){const b=S.bo.find(x=>x.id==id);if(!b||!isG()||b.st=='Fechado'||b.lib)return;b.lib=Date.now();b.libBy=me();boSoltar(b);boLog(b,'Equipamento liberado para locação');
  ev(b.eq,'Liberado para locação com o B.O. '+b.id+' aberto');postSys('Locação','Liberado: '+b.eq+' (B.O. '+b.id+' ainda aberto)');save();boDlg(id);render();say('Equipamento liberado')}
function boFechar(id){const b=S.bo.find(x=>x.id==id);if(!b)return;if(!isG()){say('Só a Gestão fecha o BO');return}if(b.st=='Fechado')return;
  const r=podeFechar(b,S);if(!r.ok){say(r.texto);return}
  if(r.motivo){const mo=$('#boMot');if(!mo){dlg(`<h2>Fechar B.O.</h2><div class="sub">${nm(b.eq)} · ${esc(b.id)}. Nenhuma frente foi concluída: diga por que o B.O. pode ser fechado.</div><label>Motivo</label><textarea id="boMot" placeholder="Ex.: o item apareceu no estoque"></textarea><div class="act"><button class="btn" onclick="boDlg(${jsv(b.id)})">Voltar</button><button class="btn p" onclick="boFechar(${jsv(b.id)})">Fechar B.O.</button></div>`);return}
    const t=mo.value.trim();if(!t){say('Informe o motivo');return}b.motivo=t}
  b.st='Fechado';b.fechado=Date.now();if(!b.lib){b.lib=Date.now();b.libBy=me()}boSoltar(b);boLog(b,'Fechado'+(b.motivo?': '+b.motivo:''));
  if(b.rem)S.fk.filter(f=>f.open&&!f.lk&&!f.po&&f.eq==b.eq&&f.rm==b.rm).forEach(f=>{f.open=false;f.ok=Date.now()});
  ev(b.eq,'Ocorrência fechada');postSys('Locação','Liberado: '+b.eq+' (B.O. fechado)');save();close_();render();say('BO fechado')}

async function frNova(id){const b=S.bo.find(x=>x.id==id);if(!b||!isG())return;if(!PES.length)await pesLoad();
  dlg(`<h2>Nova frente</h2><div class="sub">${nm(b.eq)} · ${esc(b.id)}</div>
  <label>Tipo</label><select id="frT" onchange="frCampos()">${TIPOS.map(t=>`<option>${t}</option>`).join('')}</select>
  <label>Setor responsável</label><select id="frS" onchange="frPes()">${FUN.map(s=>`<option>${s}</option>`).join('')}</select>
  <label>Pessoa (opcional)</label><select id="frP"></select><div id="frX"></div>
  <label>Observação</label><textarea id="frO" placeholder="O que precisa ser feito"></textarea>
  <div class="act"><button class="btn" onclick="boDlg(${jsv(b.id)})">Voltar</button><button class="btn p" onclick="frCriar(${jsv(b.id)})">Criar frente</button></div>`);FRB=b;frCampos()}
let FRB=null;
function frCampos(){const t=$('#frT').value;$('#frS').value=SETOR_PADRAO[t]||'Gestão';
  $('#frX').innerHTML=t=='Outra'?'<label>O que é a frente</label><input id="frTi">':t=='Compras'?`<label>Peça ou item</label><input id="frPeca"><label>Quantidade</label><input id="frQ" type="number" min="1" value="1"><label>Urgência</label><select id="frU">${UR.map(u=>`<option ${u=='Normal'?'selected':''}>${u}</option>`).join('')}</select>`:t=='Cobrar do cliente'?'<label>Valor (R$, opcional)</label><input id="frV" inputmode="decimal" placeholder="0,00">':'';
  if(t=='Compras'&&FRB){const pe=$('#frPeca'),qe=$('#frQ'),ac=boAcc(FRB);if(pe&&ac)pe.value=ac;if(qe&&FRB.qty)qe.value=FRB.qty}   // a peça do B.O., sem "1×" no nome
  frPes()}
function frPes(){const s=$('#frS').value;$('#frP').innerHTML='<option value="">— qualquer pessoa do setor —</option>'+PES.filter(p=>p.setor==s).map(p=>`<option value="${p.id}">${esc(p.nome)}</option>`).join('')}
function frCriar(id){const b=S.bo.find(x=>x.id==id);if(!b||!isG()||b.st=='Fechado')return;const t=$('#frT').value,s=$('#frS').value,p=$('#frP').value,o=$('#frO').value.trim(),ti=$('#frTi')?$('#frTi').value.trim():'';
  if(t=='Outra'&&!ti){say('Diga o que é a frente');return}
  const pc=$('#frPeca')?$('#frPeca').value.trim():'';if(t=='Compras'&&!pc){say('Informe a peça ou o item');return}
  const f={_id:crypto.randomUUID(),tipo:t,setor:s,st:'Aberta',ts:Date.now(),hist:[{ts:Date.now(),by:me(),t:'Frente criada'+(o?': '+o:'')}]};if(ti)f.titulo=ti;if(p)f.pessoa=p;
  if(t=='Cobrar do cliente'){const v=parseFloat(($('#frV').value||'').replace(/\./g,'').replace(',','.'));if(!isNaN(v))f.valor=v}
  if(t=='Manutenção'){const ac=boAcc(b),m={id:Date.now()+Math.floor(Math.random()*999),_id:crypto.randomUUID(),eq:ac||b.eq,qty:b.qty||1,obs:(ac?'acessório de '+b.eq+' · ':'')+(b.desc||''),st:'Entrada',ent:td(),rm:b.rm||'',bo:b.id,by_in:me(),rec:'',hist:[{ts:Date.now(),st:'Entrada',by:me()}]};
    if(b.unit&&!ac)m.unit=b.unit;S.mt.unshift(m);f.mt=m._id;ev(m.eq,'Entrada em manutenção pelo B.O. '+b.id)}
  if(t=='Compras'){const q={id:'PO-'+Date.now().toString(36),_id:crypto.randomUUID(),eq:b.eq,piece:pc,qty:Math.max(1,+$('#frQ').value||1),urg:$('#frU').value,desc:'BO '+b.id+(o?' · '+o:''),st:'Solicitado',mot:'',val:'',by:me(),hist:[{ts:Date.now(),st:'Solicitado',by:me()}]};
    S.po.unshift(q);f.po=q._id;ev(b.eq,'Compra '+pc+': Solicitado (B.O. '+b.id+')')}
  b.fr=b.fr||[];b.fr.push(f);boLog(b,'Frente criada: '+t+' · '+s);
  postSys(s,'Nova frente: '+t+(ti?' ('+ti+')':'')+' · '+b.eq+' · '+b.id+(o?' · '+o:''));save();boDlg(b.id);render();say('Frente criada')}
const frPode=f=>isG()||(U&&U.f==f.setor);
function frDlg(id,fid){const b=S.bo.find(x=>x.id==id),f=b&&(b.fr||[]).find(x=>x._id==fid);if(!f)return;const s=frSt(f),g=isG(),meu=frPode(f)&&b.st!='Fechado',lig=f.mt||f.po,ph=P.filter(p=>p.ex==f._id&&p.kind=='bf');
  dlg(`<h2>${esc(f.tipo)}${f.titulo?' · '+esc(f.titulo):''}</h2><div class="sub">${nm(b.eq)} · ${esc(b.id)}${b.rm?' · RM '+esc(b.rm):''} · ${esc(f.setor)}${f.pessoa?' · '+esc(pesNome(f.pessoa)):''}${f.valor!=null?' · '+brl(f.valor):''}</div>
  <div class="steps" style="margin-top:8px"><span class="chip ${frCor(s)}">${s}</span></div>
  ${lig?`<div class="sub">Esta frente segue ${f.mt?'a manutenção: conclui sozinha quando o conserto for concluído':'o pedido de compra: conclui sozinha quando o pedido for recebido'}.</div><button class="btn s" onclick="${f.mt?"close_();go('mt')":`frPo('${f.po}')`}">${f.mt?'Abrir manutenção':'Abrir pedido'}</button>`:''}
  ${b.parecer?`<label>Parecer da Gestão</label><div class="sub">${esc(b.parecer)}</div>`:''}
  ${g&&b.st!='Fechado'&&s!='Cancelada'?`<label>Redistribuir</label><div style="display:flex;gap:6px;flex-wrap:wrap"><select id="frRS" aria-label="Novo setor" onchange="frPesR('')">${FUN.map(x=>`<option ${x==f.setor?'selected':''}>${x}</option>`).join('')}</select><select id="frRP" aria-label="Nova pessoa"></select><button class="btn s" onclick="frRedist(${jsv(b.id)},${jsv(f._id)})">Redistribuir</button></div>`:''}
  ${meu?'<label>Anotação</label><textarea id="frN" placeholder="O que foi feito, o que falta"></textarea>':''}
  <label>Anexos (foto ou PDF)</label>${meu?`<input type="file" accept="image/*,application/pdf" onchange="frAnexo(this,${jsv(b.id)},${jsv(f._id)})">`:''}<div class="ph">${ph.map(x=>/^data:application\/pdf|\.pdf(\?|$)/.test(x.d)?`<button type="button" class="btn s" data-u="${esc(x.d)}" onclick="abrirAnexo(this.dataset.u)">PDF${x.by?' · '+esc(x.by):''}</button>`:`<img src="${esc(urlSegura(x.d))}" alt="" onclick="window.open(this.src)">`).join('')||'<div class="sub">Nenhum anexo.</div>'}</div>
  <label>Histórico da frente</label><div class="tl">${(f.hist||[]).map(h=>`<div>${hm(h.ts)} · ${esc(h.t||h.st||'')} · ${esc(h.by||'')}</div>`).join('')}</div>
  <div class="act"><button class="btn" onclick="boDlg(${jsv(b.id)})">Voltar ao B.O.</button>${meu?`<button class="btn" onclick="frNota(${jsv(b.id)},${jsv(f._id)})">Anotar</button>`:''}${meu&&!lig&&s!='Cancelada'?['Em andamento','Concluída'].filter(x=>x!=s).map(x=>`<button class="btn p" onclick="frSit(${jsv(b.id)},${jsv(f._id)},${jsv(x)})">${x}</button>`).join(''):''}${g&&b.st!='Fechado'&&s!='Cancelada'?`<button class="btn" onclick="frSit(${jsv(b.id)},${jsv(f._id)},'Cancelada')">Cancelar frente</button>`:''}</div>`);
  if($('#frRP')){if(PES.length)frPesR(f.pessoa||'');else pesLoad().then(()=>frPesR(f.pessoa||''))}}
function frPesR(sel){const e=$('#frRP');if(!e)return;const s=$('#frRS').value;e.innerHTML='<option value="">— qualquer pessoa do setor —</option>'+PES.filter(p=>p.setor==s).map(p=>`<option value="${p.id}" ${p.id==sel?'selected':''}>${esc(p.nome)}</option>`).join('')}
function frRedist(id,fid){const b=S.bo.find(x=>x.id==id),f=b&&(b.fr||[]).find(x=>x._id==fid);if(!f||!isG()||b.st=='Fechado')return;const s=$('#frRS').value,p=$('#frRP').value;
  if(s==f.setor&&p==(f.pessoa||'')){say('Nada mudou');return}const de=f.setor;f.setor=s;if(p)f.pessoa=p;else delete f.pessoa;
  f.hist=f.hist||[];f.hist.unshift({ts:Date.now(),by:me(),t:'Redistribuída: '+de+' → '+s+(p?' ('+pesNome(p)+')':'')});
  postSys(s,'Frente redistribuída: '+f.tipo+' · '+b.eq+' · '+b.id);save();frDlg(id,fid);render();say('Frente redistribuída')}
function abrirAnexo(u){if(!/^data:/.test(u)){if(urlSegura(u))window.open(u,'_blank','noopener');return}
  const [cab,b64]=u.split(','),bin=atob(b64),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
  window.open(URL.createObjectURL(new Blob([a],{type:(cab.match(/^data:([^;]+)/)||[])[1]||'application/pdf'})),'_blank')}
function frPo(pid){const p=S.po.find(x=>x._id==pid);if(!p){say('Pedido não encontrado');return}close_();go('po');poDet(p.id)}
function frSit(id,fid,st){const b=S.bo.find(x=>x.id==id),f=b&&(b.fr||[]).find(x=>x._id==fid);if(!f||b.st=='Fechado')return;
  if(st=='Cancelada'?!isG():!frPode(f)){say(st=='Cancelada'?'Só a Gestão cancela uma frente':'Esta frente é do setor '+f.setor);return}
  const n=$('#frN')?$('#frN').value.trim():'';f.st=st;f.hist=f.hist||[];f.hist.unshift({ts:Date.now(),by:me(),st,t:st+(n?': '+n:'')});
  if(st=='Concluída')postSys('Gestão','Frente concluída: '+f.tipo+' · '+b.eq+' · '+b.id+(n?' · '+n:''));
  save();frDlg(id,fid);render();say(st)}
function frNota(id,fid){const b=S.bo.find(x=>x.id==id),f=b&&(b.fr||[]).find(x=>x._id==fid);if(!f||!frPode(f))return;const n=$('#frN').value.trim();if(!n){say('Escreva a anotação');return}
  f.hist=f.hist||[];f.hist.unshift({ts:Date.now(),by:me(),t:n});save();frDlg(id,fid);say('Anotado')}
async function frAnexo(inp,id,fid){const a=inp.files[0];if(!a)return;
  if(a.type!='application/pdf'){addPh(inp,fid,null,'bf',()=>frDlg(id,fid));return}
  if(a.size>5242880){say('Arquivo maior que 5 MB');return}
  say('Enviando arquivo…');const d=await new Promise((ok,er)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=er;r.readAsDataURL(a)}),o={ex:fid,item:null,kind:'bf',d,by:me(),ts:Date.now()};
  if(PDB){try{await PDB.add(o)}catch(e){say('Falha ao enviar arquivo');return}}else{try{localStorage.setItem(KEY+'p',JSON.stringify(P.concat([o])))}catch(e){}}
  P.unshift(o);say('Arquivo salvo');frDlg(id,fid)}

V.fr=function(){const g=isG(),L=[];S.bo.filter(b=>b.st!='Fechado').forEach(b=>(b.fr||[]).forEach(f=>{if(ativa(f,S)&&(g?(!FRS||f.setor==FRS):f.setor==U.f))L.push({b,f})}));
  return `<div class="hd"><div><h1>Minhas frentes</h1><div class="sub">${g?'Frentes de B.O. em aberto, de todos os setores':'Frentes de B.O. com o setor '+esc(U.f)}</div></div></div>
  ${g?`<div class="f"><select aria-label="Filtrar por setor" onchange="FRS=this.value;render()"><option value="">Todos os setores</option>${FUN.map(s=>`<option ${FRS==s?'selected':''}>${s}</option>`).join('')}</select></div>`:''}
  ${['Aberta','Pedido recusado','Em andamento'].map(s=>{const G=L.filter(x=>frSt(x.f)==s);return G.length?`<div class="card"><h3>${s} (${G.length})</h3>${G.map(({b,f})=>`<div class="row c frl" onclick="frDlg(${jsv(b.id)},${jsv(f._id)})">${thumb(b.eq)}<div class="m"><b>${esc(f.tipo)}${f.titulo?' · '+esc(f.titulo):''} · ${nm(b.eq)}</b><span>${esc(b.id)}${b.rm?' · RM '+esc(b.rm):''} · ${esc(f.setor)}${f.pessoa?' · '+esc(pesNome(f.pessoa)):''} · ${dAgo(f.ts||b.ts)} d</span></div><span class="chip ${frCor(s)}">${s}</span></div>`).join('')}</div>`:''}).join('')||'<div class="card"><div class="empty">Nenhuma frente em aberto.</div></div>'}`};
IC.fr='<path d="M9 5h11M9 12h11M9 19h11"/><path d="M4 5l1 1 2-2M4 12l1 1 2-2M4 19l1 1 2-2"/>';
NAV.splice(NAV.findIndex(n=>n[0]=='mt')+1,0,['fr','Minhas frentes','fr']);NG.fr='Operar';
const _allowT=allow;allow=id=>id=='fr'?!!U:_allowT(id);
const _startT=start;start=async function(){await _startT();pesLoad()};
{const h=HELP.find(x=>x.id=='bo');if(h){h.k+=' triagem frente frentes parecer liberar garantia fornecedor cobranca cobrar reposicao minhas';
  h.a='Todo B.O. novo fica <b>Em triagem</b>: não vai sozinho para a Manutenção e o equipamento fica bloqueado. A Gestão abre o B.O., vê a análise da RM (itinerário, quem liberou, quem recebeu, conferências e fotos), escreve o parecer e cria <b>frentes</b>: Manutenção, Compras, Reposição de peças, Análise com fornecedor, Garantia, Cobrar do cliente ou Outra, cada uma com um setor responsável. Cada setor vê as suas em <b>Minhas frentes</b>. Frentes de Manutenção e Compras concluem sozinhas quando o conserto termina ou o pedido chega. A Gestão pode <b>liberar o equipamento</b> antes, e só fecha o B.O. quando todas as frentes terminam.'}}
/* cancelar pelo formulário (status CANCELADO) também pede o motivo */
const _resSaveMot=resSave;resSave=function(){if(RN&&RN.s=='CANCELADO'&&!RN.mot){resMotDlg();return}return _resSaveMot()};
let RNM=null;
function resMotDlg(){RNM=RN;dlg(`<h2>Cancelar reserva</h2><div class="sub">${esc(RN.job||'')}</div><label for="cm4">Motivo</label><select id="cm4"><option>Sem disponibilidade</option><option>Cliente desistiu</option><option>Preço</option><option>Outro</option></select><div class="act"><button class="btn" onclick="resMotVolta()">Voltar</button><button class="btn p bad" onclick="resMotGo()">Cancelar reserva</button></div>`)}
function resMotVolta(){RN=RNM;resR()}
function resMotGo(){RN=RNM;RN.mot=$('#cm4').value;resR();resSave()}

/* ===== QR do equipamento (2026-12-09) ===== */
const qrBase=()=>location.origin+location.pathname;
const qrEqId=i=>EQ[i]._id||encodeURIComponent(EQ[i].n);
async function qrImg(link){try{await lib(QRL);const q=qrcode(0,'M');q.addData(link);q.make();return q.createDataURL(6,2)}catch(e){return ''}}
const qrEtq=(img,tit,cod,link,sub,volta)=>dlg(`<div style="text-align:center"><h2>${esc(tit)}</h2>${img?`<img src="${img}" alt="QR" style="width:220px;height:220px;image-rendering:pixelated">`:'<div class="empty">Não foi possível gerar a imagem agora. O código é:</div>'}<div style="font-weight:800;font-size:18px;letter-spacing:.06em">${esc(cod)}</div><div style="font-size:11px;word-break:break-all;color:var(--mut,#666)">${esc(link)}</div><div class="sub">${esc(sub)}</div></div><div class="act noprint"><button class="btn" onclick="${volta}">Voltar</button><button class="btn p" onclick="printLbl()">Imprimir etiqueta</button></div>`);
qrDlg=async function(uid){const f=findU(uid);if(!f)return;const link=linkQR(qrBase(),'u',uid),img=await qrImg(link);
  qrEtq(img,f.eq,uid,link,'Série '+(f.u.sn||'pendente'),`eqDlg(${EQ.findIndex(e=>e.n==f.eq)})`)};
async function qrEqDlg(i){if(!EQ[i])return;const link=linkQR(qrBase(),'e',qrEqId(i)),img=await qrImg(link);
  qrEtq(img,EQ[i].n,'Modelo',link,'Etiqueta coletiva do equipamento',`eqDlg(${i})`)}
const _eqExtraQ=eqExtra;eqExtra=function(i){let h=_eqExtraQ(i);if(!isMode(EQ[i].n))h=h.replace('</div>',`<button class="btn s" onclick="qrEqDlg(${i})">QR do modelo</button></div>`);return h};
/* ficha por assunto: selo da situação, um cartão por assunto (só os liberados ao setor), toque abre a lista */
let QFA=null;
const qrFicha=a=>ficha(a,partesVisiveis(U,S.co&&S.co.qrv));
function fichaDlg(alvo){QFA=alvo;const f=qrFicha(alvo),t=f.topo,u=alvo.tipo=='u'?alvo.u:null;
  const sub=u?'Série '+esc(qrSn(u))+(u.pat?' · Patrimônio '+esc(u.pat):''):'Etiqueta do modelo';
  const det=u?`<button class="btn p" onclick="unitDlg(${jsv(u.id)})">Detalhes da unidade</button>`:`<button class="btn p" onclick="eqDlg(EQ.findIndex(e=>e.n==${jsv(alvo.eq)}))">Detalhes do equipamento</button>`;
  dlg(`<div class="qrv"><div class="qrh"><h2>${nm(alvo.eq)}</h2><div class="sub">${sub}</div><div class="qrs"><span class="chip ${t.cor}">${esc(t.txt)}</span><span class="sub">${esc(t.onde)}</span></div></div>
  <div class="qrcs">${f.cartoes.map(c=>`<button class="qrc ${c.cor}" onclick="fichaLista(${jsv(c.k)})"><span class="qrcm"><b class="qrct">${esc(c.titulo)}</b><span>${esc(c.ultimo)}</span></span><span class="qrcn">${esc(c.n)}</span></button>`).join('')}</div>
  <div class="act"><button class="btn" onclick="close_()">Fechar</button>${det}</div></div>`)}
function fichaLista(k){const a=QFA;if(!a)return;const c=qrFicha(a).cartoes.find(c=>c.k==k);if(!c){fichaDlg(a);return}
  dlg(`<div class="qrv"><h2>${esc(c.titulo)}</h2><div class="sub">${nm(a.eq)}${a.tipo=='u'?' · Série '+esc(qrSn(a.u)):''}</div>
  <div class="qrl">${c.itens.length?c.itens.map(i=>`<div class="qrk n"><div class="m"><b>${esc(i.t)}</b>${i.s?`<span>${esc(i.s)}</span>`:''}${i.d?`<span>${esc(i.d)}</span>`:''}</div></div>`).join(''):'<div class="empty">Nada registrado</div>'}</div>
  <div class="act"><button class="btn" onclick="fichaDlg(QFA)">Voltar</button></div></div>`)}
/* quadro "Ficha do QR" (Administração): quais setores veem cada assunto */
function qrVerSet(setor,parte,on){if(!U||!U.admin||!SETORES_QR.includes(setor)||!PARTES.some(p=>p[0]==parte)||parte=='agora')return;
  const m={};SETORES_QR.forEach(s=>{m[s]=((S.co&&S.co.qrv&&S.co.qrv[s])||QR_PADRAO[s]||['agora']).slice()});
  const L=m[setor].filter(p=>p!=parte);if(on)L.push(parte);m[setor]=PARTES.map(p=>p[0]).filter(p=>L.includes(p));
  S.co.qrv=m;save()}
function qrQuadro(){const m=(S.co&&S.co.qrv)||QR_PADRAO;
  return `<div class="card"><h3>Ficha do QR</h3><div class="sub">Quais setores veem cada assunto ao escanear uma peça. Gestão e administradores veem tudo; "Situação agora" é sempre visível.</div>
  <div class="qrq"><table><thead><tr><th></th>${SETORES_QR.map(s=>`<th>${esc(s)}</th>`).join('')}</tr></thead><tbody>${PARTES.map(([k,t])=>`<tr><th>${esc(t)}</th>${SETORES_QR.map(s=>`<td><input type="checkbox" data-s="${esc(s)}" data-p="${k}" aria-label="${esc(t+' para '+s)}" ${k=='agora'||(m[s]||['agora']).includes(k)?'checked':''} ${k=='agora'?'disabled':''} onchange="qrVerSet(${jsv(s)},${jsv(k)},this.checked)"></td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`}
const _admQ=admView;admView=function(){const h=_admQ();return U&&U.admin?h+qrQuadro():h};
function abrirQR(txt){const alvo=lerEtiqueta(txt);if(!alvo){say('Etiqueta não reconhecida');return}
  const x=U&&view=='exd'&&EX(cx),rm=!!(cur&&cur.scanEx&&x&&['SEPARACAO','CONFERINDO_SAIDA'].includes(x.phase)&&canExp());
  cur={scanEx:rm};if(rm)vereditoDlg(alvo);else fichaDlg(alvo)}
scanGo=function(c){c=String(c||'').trim();if(!c)return;const se=cur&&cur.scanEx;stopCam();cur={scanEx:se};abrirQR(c)};
function lerHashQR(){const h=location.hash;if(!U||!/^#qr\//.test(h))return;history.replaceState(null,'',location.pathname+location.search);cur={};abrirQR(h)}
const _startQ=start;start=async function(){await _startQ();lerHashQR()};
addEventListener('hashchange',lerHashQR);
/* veredito da separação: verde separa, amarelo pede "Confirmo", vermelho trava (só a Gestão força, com motivo) */
let QRA=null;
const qrGestao=()=>!!U&&(U.f=='Gestão'||!!U.admin);
const QRI={ok:'✓',wr:'!',bad:'✕'},QRF={ok:'Pode sair',wr:'Atenção',bad:'Não pode sair'};
const QRK={bo:'Ocorrência (B.O.)',mt:'Manutenção',conf:'Conferência',ind:'Indisponível',avaria:'Avaria',outraRM:'Outra RM',periodo:'Período',nestaRM:'Pertence a esta RM'};
const qrRmOk=x=>!!(x&&view=='exd'&&['SEPARACAO','CONFERINDO_SAIDA'].includes(x.phase)&&canExp());
const qrSn=u=>u.sn||'série pendente';
function qrVer(a,x,q){return a.tipo=='u'?vereditoUnidade(a.u.id,x):vereditoModelo(a.eq,x,q)}
const qrQ=()=>{const e=$('#qq');return e?Math.floor(+e.value):1};
function qrTopo(a,x,v){return `<div class="qrf ${v.cor}" role="status"><b>${QRF[v.cor]}</b><span>${esc(a.eq)} · ${a.tipo=='u'?'Série '+esc(qrSn(a.u)):'Etiqueta do modelo'} · RM ${esc(x.rm)}</span></div>`}
function qrLinhas(a,v){const ck=v.checks.map(c=>c.ok=='ok'?`<div class="qrk ok"><i aria-hidden="true">✓</i><div class="m"><b>${esc(c.txt)}</b></div></div>`
    :`<div class="qrk ${c.ok}"><i aria-hidden="true">${QRI[c.ok]}</i><div class="m"><b>${esc(QRK[c.k]||c.k)}</b><span>${esc(c.txt)}</span></div></div>`).join('');
  if(a.tipo=='u')return ck;
  const inf=[`Livres no período desta RM: ${Math.max(0,v.livre)}`,`Nesta RM: separados ${v.sep} de ${v.pedido}`].concat(v.info||[]);
  return inf.map(t=>`<div class="qrk n"><i aria-hidden="true">·</i><div class="m"><b>${esc(t)}</b></div></div>`).join('')+ck}
function qrRodape(a,v){const uid=a.tipo=='u'?a.u.id:null,q=a.tipo=='u'?'1':"+$('#qq').value";
  if(v.cor!='bad')return `<button class="btn p qrgo" onclick="qrSeparar(${jsv(uid)},${jsv(a.eq)},${q},null)">${v.cor=='wr'?'Confirmo, separar':'Separar'}</button>`;
  if(qrGestao())return `<label for="qmot">Motivo para forçar (obrigatório)</label><textarea id="qmot" placeholder="Ex.: cliente aceitou a peça assim"></textarea><button class="btn p qrgo" onclick="qrForcar()">Forçar com motivo</button>`;
  return `<button class="btn p qrgo" onclick="qrPedir()">Pedir liberação à Gestão</button>`}
function vereditoDlg(alvo){const x=EX(cx);if(!qrRmOk(x)){fichaDlg(alvo);return}QRA=alvo;
  const fim=`<div class="act"><button class="btn" onclick="close_()">Fechar</button><button class="btn" onclick="scanDlg(1)">Escanear outra</button></div>`;
  if(alvo.tipo=='e'&&isMode(alvo.eq)){dlg(`<div class="qrv"><div class="qrf wr" role="status"><b>Etiqueta da peça</b><span>${esc(alvo.eq)} é rastreado por unidade: escaneie a etiqueta da peça.</span></div>${fim}</div>`);return}
  const v=qrVer(alvo,x,1);
  dlg(`<div class="qrv"><div id="qvt">${qrTopo(alvo,x,v)}</div>${alvo.tipo=='e'?`<label for="qq">Quantidade</label><input id="qq" type="number" min="1" value="1" inputmode="numeric" oninput="qrAtualiza()">`:''}<div id="qvc">${qrLinhas(alvo,v)}${qrRodape(alvo,v)}</div>${fim}</div>`)}
function qrAtualiza(){const x=EX(cx),a=QRA;if(!a||!x||!$('#qvt'))return;const q=qrQ();if(!(q>=1))return;const v=qrVer(a,x,q);$('#qvt').innerHTML=qrTopo(a,x,v);$('#qvc').innerHTML=qrLinhas(a,v)+qrRodape(a,v)}
// itens vivos do modelo nesta RM (mesma regra do veredito)
const qrItens=(x,n)=>x.items.filter(t=>t.eq==n&&!cancS(t)&&!(getL(t,'m','p')&&getL(t,'m','p').st=='canc'));
// Separa a peça (uid) ou q unidades do modelo n. Refaz o veredito aqui: o vermelho não tem outro caminho.
function qrSeparar(uid,n,q,forcado){const x=EX(cx);if(!qrRmOk(x)){say('Abra a RM em separação para separar');return}
  const f=uid!=null?findU(uid):null;if(uid!=null&&!f){say('Etiqueta não reconhecida');return}
  if(f)n=f.eq;else{q=Math.floor(+q);if(!(q>=1)){say('Informe a quantidade');return}if(!EQ.some(e=>e.n==n)){say('Etiqueta não reconhecida');return}
    if(isMode(n)){say('Equipamento rastreado por unidade: escaneie a etiqueta da peça');return}}
  const v=f?vereditoUnidade(uid,x):vereditoModelo(n,x,q);
  if(v.cor=='bad'){if(!qrGestao()){say('Peça bloqueada: só a Gestão pode forçar');return}
    forcado=String(forcado||'').trim();if(!forcado){say('Escreva o motivo para forçar');return}}
  else forcado=null;
  const lib=forcado&&f?qrLib(x,uid):null;
  const nota=forcado?'Liberação forçada por '+me()+': '+forcado:v.cor=='wr'?'separada com atenção: '+motivosAtencao(v.checks):'';
  const peca=f?n+' '+qrSn(f.u):q+'× '+n,conf=x.phase=='SEPARACAO',L=[];let t0=null;
  if(f){const a=v.acao;let t=a.tid!=null?x.items.find(i=>i.id==a.tid):null;
    if(a.tipo=='nesta'){const Lk=getL(t,'m',phk(x));
      if(Lk&&Lk.st=='conf'&&!qrTrava(x,t).length){say('Já separada nesta RM');qrDepois(t);return}
      if(!conf&&!lnPhoto(t,x,phk(x))){close_();say('Unidade rastreada: tire ao menos 1 foto antes de confirmar');itemDlg(t.id);return}}
    else{if(a.tipo=='preencher')t.unit=uid;
      else if(a.tipo=='trocar'){const o=findU(t.unit);t.unit=uid;if(o){uev(o.u,'Trocada na separação pela unidade '+qrSn(f.u));ev(n,'Unidade '+qrSn(o.u)+' trocada por '+qrSn(f.u)+' na RM '+x.rm)}}
      else{t={id:Date.now(),eq:n,qty:1,unit:uid,es:'',er:'',os_o:'',or_o:''};x.items.push(t)}
      uev(f.u,'Separada para RM '+x.rm);ev(n,'Unidade separada para RM '+x.rm)}
    if(nota)uev(f.u,nota);L.push(t);t0=t}
  else{const its=qrItens(x,n);let rest=q;
    for(const t of its){if(!rest)break;const room=(t.qty||0)-(t.sep||0);if(room<=0)continue;const a=Math.min(room,rest);t.sep=(t.sep||0)+a;rest-=a;L.push(t)}
    if(rest){let t=L[L.length-1]||its.find(i=>i.id==v.tid)||its[its.length-1];
      if(!t){t={id:Date.now(),eq:n,qty:0,sep:0,es:'',er:'',os_o:'',or_o:''};x.items.push(t)}
      t.sep=(t.sep||0)+rest;t.qty=Math.max(t.qty||0,t.sep);if(!L.includes(t))L.push(t)}
    ev(n,q+' un. separada(s) para RM '+x.rm);t0=L[0]}
  if(forcado){ev(n,nota);postSys('Gestão',nota+' · RM '+x.rm+' · '+peca+(f?' · código '+uid:'')+' · '+v.checks.filter(c=>c.ok=='bad').map(c=>c.txt).join('; '))}
  xlog(x,'QR: '+peca+' separado'+(nota?' · '+nota:''));
  // unidade: confere a linha da fase atual (o forçar regrava, guardando o que liberou); modelo: só na separação, quando completa
  const k=phk(x),feita=t=>{const Lk=getL(t,'m',k);return !!(Lk&&Lk.st=='conf')};
  const ok=f?(forcado||!feita(t0))&&(conf||lnPhoto(t0,x,k))?[t0]:[]:L.filter(t=>conf&&(t.sep||0)>=t.qty&&!feita(t));
  if(ok.length)ok.forEach(t=>{const o={st:'conf',by:me(),ts:Date.now()};if(nota)o.o=nota;if(lib)o.lib=lib;lnApply(x,t,'m',k,o)});else{save();render()}
  if(!conf&&f){close_();if(!feita(t0)){say('Unidade rastreada: tire ao menos 1 foto antes de confirmar');itemDlg(t0.id);return}
    say(forcado?'Separada com liberação forçada':'Conferida na saída');scanDlg(1);return}
  say(forcado?'Separada com liberação forçada':'Separada');qrDepois(t0)}
// depois de separar: acessórios um a um (a câmera volta quando a lista fecha) ou a câmera direto
function qrDepois(t){if(t&&kitOf(t.eq,t))accDlg(t.id,true);else scanDlg(1)}
function qrForcar(){const a=QRA;if(!a)return;qrSeparar(a.tipo=='u'?a.u.id:null,a.eq,qrQ(),$('#qmot')?$('#qmot').value:'')}
function qrPedir(){const a=QRA,x=EX(cx);if(!a||!qrRmOk(x))return;const v=qrVer(a,x,qrQ());if(v.cor!='bad'){qrAtualiza();return}
  const mot=v.checks.filter(c=>c.ok=='bad').map(c=>c.txt).join('; ');
  const peca=a.tipo=='u'?a.eq+' '+qrSn(a.u)+' · código '+a.u.id:qrQ()+'× '+a.eq+' · código #qr/e/'+qrEqId(EQ.findIndex(e=>e.n==a.eq));
  postSys('Gestão','Pedido de liberação · RM '+x.rm+' · '+peca+' · '+mot);xlog(x,'Pedido de liberação à Gestão: '+peca+' · '+mot);save();say('Pedido enviado à Gestão')}
// conferência manual (✓ ou em lote) de uma peça rastreada: o vermelho do estado da peça (B.O., manutenção, quarentena, outra RM) também trava
const QRTRAVA=['bo','mt','conf','ind','outraRM'];
const QRFORCA='Liberação forçada por ';
// o vermelho de agora da peça, com os ids de cada B.O. bloqueante, manutenção aberta e registro de indisponível (id e _id, os dois estáveis)
const qrIds=r=>[r.id,r._id].filter(v=>v!=null&&v!=='').map(String);
function qrAgora(x,uid){const f=findU(uid),b=outraRMcom(uid,x);
  return {bo:(S.bo||[]).filter(o=>o.unit==uid&&o.st!='Fechado'&&!o.lib&&!o.rem).map(qrIds),mt:(S.mt||[]).filter(m=>m.unit==uid&&m.st!='Concluído').map(qrIds),
    ind:(S.ind||[]).filter(m=>m.unit==uid).map(qrIds),conf:!!(f&&f.u.st=='quar'),outraRM:b?String(b.rm):null}}
// o que o forçar libera: gravado na linha conferida (o.lib), com a unidade que a Gestão viu
function qrLib(x,uid){const a=qrAgora(x,uid);return {uid,bo:a.bo.flat(),mt:a.mt.flat(),ind:a.ind.flat(),conf:a.conf,outraRM:a.outraRM}}
// um forçar cobre a checagem só se já via exatamente esse vermelho (todo B.O. / manutenção / indisponível de agora estava na lista dele)
function qrCobre(c,lib,a){if(!lib)return false;const tem=(L,ids)=>ids.some(i=>(L||[]).map(String).includes(i));
  if(c.k=='bo'||c.k=='mt'||c.k=='ind')return a[c.k].every(ids=>tem(lib[c.k],ids));
  if(c.k=='conf')return !!lib.conf;
  if(c.k=='outraRM')return a.outraRM!=null&&String(lib.outraRM)==a.outraRM;return false}
// checagens vermelhas que travam a linha principal de t nesta fase (vazio = pode conferir/avançar): as que nenhum forçar desta peça (separação ou saída) cobre;
// um forçar gravado para outra unidade (lib.uid diferente da unidade atual do item) não vale
function qrTrava(x,t){if(!x||!t||!t.unit||!['SEPARACAO','CONFERINDO_SAIDA'].includes(x.phase)||!findU(t.unit))return [];
  const bad=vereditoUnidade(t.unit,x).checks.filter(c=>QRTRAVA.includes(c.k)&&c.ok=='bad');if(!bad.length)return bad;
  const libs=['p','s'].map(k=>getL(t,'m',k)).filter(L=>L&&L.st=='conf'&&L.lib&&String(L.lib.uid)==String(t.unit)&&String(L.o||'').startsWith(QRFORCA)).map(L=>L.lib);
  if(!libs.length)return bad;const a=qrAgora(x,t.unit);return bad.filter(c=>!libs.some(l=>qrCobre(c,l,a)))}
const _lnConfQ=lnConf;lnConf=function(tid,idx){const x=EX(cx),t=x&&x.items.find(i=>i.id==tid);
  if(!canExp()||idx!='m'||!t)return _lnConfQ(tid,idx);
  const L=getL(t,'m',phk(x));if(L&&L.st=='conf')return _lnConfQ(tid,idx);
  const bad=qrTrava(x,t);if(!bad.length)return qrConfAmarela(x,t)||_lnConfQ(tid,idx);
  if(!qrGestao()){say('Peça bloqueada: '+bad.map(c=>c.txt).join('; ')+'. Só a Gestão libera (Escanear QR → Forçar com motivo).');return}
  const f=findU(t.unit);cur={scanEx:true};vereditoDlg({tipo:'u',u:f.u,eq:f.eq})};
// ✓ manual de peça amarela na separação ou na saída: confirma com a nota "separada com atenção: <motivos>" (mesma regra da foto na saída)
function qrConfAmarela(x,t){if(!t.unit||!['SEPARACAO','CONFERINDO_SAIDA'].includes(x.phase)||!findU(t.unit))return false;
  const v=vereditoUnidade(t.unit,x);if(v.cor!='wr')return false;const k=phk(x);
  if(!lnPhoto(t,x,k)){say('Unidade rastreada: tire ao menos 1 foto antes de confirmar');itemDlg(t.id);return true}
  lnApply(x,t,'m',k,{st:'conf',by:me(),ts:Date.now(),o:'separada com atenção: '+motivosAtencao(v.checks)});return true}
// em lote (Confirmar todos os pendentes, por categoria, Confirmar todos do item): a peça bloqueada fica pendente, para todos (a Gestão força uma a uma)
const _bulkConfQ=bulkConf;bulkConf=function(items,onlyMain){const x=EX(cx);if(!canExp()||!x)return _bulkConfQ(items,onlyMain);
  const k=phk(x),trav=items.filter(t=>!getL(t,'m',k)&&qrTrava(x,t).length);
  _bulkConfQ(items.filter(t=>!trav.includes(t)),onlyMain);
  if(trav.length)say(trav.length+' peça(s) bloqueada(s) ficaram pendentes: só a Gestão libera (Escanear QR → Forçar com motivo).')};
// avançar a fase (Confirmar separação / Confirmar saída): peça bloqueada só sai cancelada ou forçada pela Gestão (vale para todos)
function qrTravadas(x){if(!x||!['SEPARACAO','CONFERINDO_SAIDA'].includes(x.phase))return [];const k=phk(x);
  return x.items.filter(t=>{const L=getL(t,'m',k);return !(L&&L.st=='canc')&&qrTrava(x,t).length})}
function qrAvisoTrava(x){const n=qrTravadas(x).length;if(n)say(n+' peça(s) bloqueada(s) na RM: cancele a linha ou peça à Gestão para liberar (Escanear QR → Forçar com motivo).');return n>0}
const _advQ=advance;advance=function(){if(qrAvisoTrava(EX(cx)))return;return _advQ()};
const _pessoaQ=pessoa;pessoa=function(k){if(k=='ret'&&qrAvisoTrava(EX(cx))){close_();return}return _pessoaQ(k)};

/* ===== ajuda atualizada (2026-12-09): reservas, travas, sincronização, permissões, QR ===== */
{const ajuda=(id,k,a,t)=>{const h=HELP.find(x=>x.id==id);if(!h)return;h.k+=' '+k;h.a=a;if(t)h.t=t};
const nova=(id,t,k,a,go)=>{if(!HELP.some(x=>x.id==id))HELP.push(go?{id,t,k,a,go}:{id,t,k,a})};
ajuda('menu','qr etiqueta veredito ficha','O botão ☰ recolhe o menu para só ícones. O ícone de lua ou sol troca entre tema claro e escuro. O ícone <b>Escanear QR</b> abre o leitor de etiquetas: fora de uma RM em separação ele abre a ficha da peça; dentro da separação mostra se a peça pode sair.');
ajuda('reservas','motivo desistiu preco sem disponibilidade cancelamento canceladas cancelada reabrir reaberta','Cada reserva aparece numa linha por RM/job. Toque nela para abrir o pop-up: altere dados, equipamentos, dias e status e veja os acessórios. Para cancelar, mude o status para <b>CANCELADO</b> e salve: o sistema pergunta o <b>motivo</b> (Sem disponibilidade, Cliente desistiu, Preço ou Outro) e ele fica registrado. A aba <b>Canceladas</b> mostra as reservas canceladas com o motivo. Só a Gestão edita ou reabre uma reserva cancelada: no pop-up, <b>Reabrir</b> volta a reserva como Pré-reserva ou Reservado (Reservado confere o estoque). Os outros setores só veem a reserva cancelada. A busca do topo acha por RM, job ou equipamento.');
ajuda('novaReserva','travado trava lock livre pre-reserva reservado estoque recusa outra pessoa reservou antes','<ol><li>Reservas → Nova reserva.</li><li>Informe RM, job, datas (ou os dias alugados) e o status.</li><li>Em cada equipamento escolha a origem: Nosso, Terceiro ou Parceiro. Terceiros e parceiros não mexem no seu estoque.</li><li>Use "Adicionar equipamento" quantas vezes precisar e salve.</li></ol><b>Estoque:</b> só <b>RESERVADO</b> (e ALUGADO) garante o equipamento. <b>PRÉ-RESERVA</b> não desconta do estoque. Se no período não há quantidade livre, o item mostra <b>🔒 Travado — só há N livre(s) no período</b> e a reserva não salva: diminua a quantidade, tire o item ou salve como PRÉ-RESERVA. Se outra pessoa reservou na frente, o sistema recusa e avisa quantos ainda estavam livres. Quando alguém olha o mesmo equipamento, aparece <b>👀 nome também (N un)</b>.');
ajuda('exp','retorno parcial cancelar expedicao bloqueada bloqueio gestao libera','A expedição segue: <b>Conferência de separação</b> → <b>Conferência de saída</b> → <b>Alugado</b> → <b>Conferência de retorno</b> → <b>Devolvido</b>. Em cada conferência decida cada linha (Confirmado, Alterar quantidade, Cancelado ou Observações) e use o botão de confirmar a fase. O que a separação cancelou ou mudou de quantidade já chega pronto na saída, e as observações de cada fase continuam aparecendo até o retorno. Tudo fica no Histórico da RM. Se você desfizer um cancelamento, os avisos que ele gerou são apagados.<br><b>Retorno parcial:</b> se só parte volta, use <b>Registrar retorno</b> (quem trouxe e quem recebeu) e depois <b>Encerrar RM</b> quando acabar. <b>Cancelar:</b> o botão Cancelar da expedição pede o motivo, apaga a expedição e libera os equipamentos; a reserva pode ser expedida de novo. <b>Peça bloqueada:</b> a RM não avança de fase enquanto houver peça bloqueada que não foi cancelada nem liberada pela Gestão.');
ajuda('conf','acessorios popup decididos confirmar todos bloqueada pendente','Cada equipamento e acessório tem 4 botões: <b>Confirmado</b> (verde), <b>Alterar quantidade</b> (amarelo), <b>Cancelado</b> (vermelho, nome riscado) e <b>Observações</b> (laranja). Os itens ficam agrupados por categoria; use "Confirmar categoria" ou "Confirmar todos os pendentes" para agilizar. Os acessórios de cada item abrem num pop-up ("N de M decididos"), com o botão <b>Confirmar todos</b>. Uma peça bloqueada (vermelha) não é confirmada em lote: fica pendente e só a Gestão libera. A fase só avança quando nenhuma linha estiver pendente.');
ajuda('unidades','unidade modelo etiqueta link camera celular forcar forçar qr motivo veredito separar confirmo pedir liberacao ficha cartoes matriz antigas','<b>Criar:</b> em Equipamentos, toque no item → "Rastreio: por unidade" → "Criar as unidades". Cada unidade ganha número de série e QR próprio. Itens baratos podem ficar "por quantidade".<br><b>Etiquetas:</b> na unidade, o botão <b>QR</b> imprime a etiqueta da peça. Para itens "por quantidade", o botão <b>QR do modelo</b> (no equipamento) imprime uma etiqueta coletiva. A etiqueta traz um link: qualquer câmera de celular abre o sistema. As etiquetas antigas continuam valendo.<br><b>Na separação:</b> abra a RM em separação e toque em <b>Escanear QR</b>. O sistema mostra o resultado: <b>verde</b> (Separar), <b>amarelo</b> (atenção: toque em "Confirmo, separar") ou <b>vermelho</b> (bloqueada). Ao separar, a linha já fica confirmada e os acessórios abrem um a um. Para modelo, informe a quantidade. Vermelho: a Gestão escreve o motivo e toca em <b>Forçar com motivo</b>; os outros setores tocam em <b>Pedir liberação à Gestão</b>. Etiqueta que o sistema não conhece avisa "Etiqueta não reconhecida".<br><b>Fora da separação:</b> escanear abre a <b>ficha</b> da peça: a situação agora e um cartão por assunto (reservas, orçamentos, manutenções, ocorrências, itinerários, indicadores). Cada setor vê só os assuntos liberados pela Administração (quadro "Ficha do QR").',  'Rastreio por unidade e etiquetas QR');
ajuda('semaforo','foto obrigatoria saida retorno bloqueada separacao gestao libera motivo amarelo vermelho indisponivel atencao','<b>Verde</b>: liberada. <b>Amarelo</b>: avaria leve conhecida; no veredito do QR também ocorrência (B.O.) já liberada pela Gestão, volta da manutenção há 7 dias ou menos e, dentro da RM, modelo fora da lista da RM (entra como item extra). O amarelo pede atenção: na separação você confirma com "Confirmo, separar" e a linha fica anotada "separada com atenção". <b>Vermelho</b>: bloqueada por ocorrência aberta, manutenção, conferência pendente, unidade marcada como <b>Indisponível</b> ou por já estar em outra RM; no veredito da RM também quando não há quantidade livre no período. Ao voltar da rua, a unidade entra em quarentena até alguém confirmar a conferência. Na separação a peça vermelha não sai: só a Gestão libera, e precisa escrever o motivo. Todo item rastreado por unidade precisa de pelo menos 1 foto para confirmar a saída e o retorno.');
ajuda('chat','menu topo icone aba','Cada setor só vê as conversas em que participa. Escolha o setor de destino e escreva. "Avisos" traz os alertas automáticos do sistema. O administrador vê tudo na aba "Tudo". A aba Chat do menu é só da Gestão; os outros setores abrem o chat pelo <b>ícone de balão no topo</b>. Cada expedição também tem um chat próprio.');
ajuda('admin','qr ficha matriz setores quadro','Na Administração você cria usuários e senhas iniciais, escolhe as abas liberadas, bloqueia ou exclui acessos, faz backup e arquivamento de RMs encerradas, edita os dados da empresa e vincula kits da planilha. No quadro <b>Ficha do QR</b> (no fim da tela) você marca quais assuntos cada setor vê ao escanear uma peça. Gestão e administradores veem tudo; "Situação agora" aparece sempre.');
ajuda('sync','salvando falha tentando de novo carregando conflito alguem alterou permissao dado invalido recusado','O canto da tela mostra o estado: <b>Carregando dados…</b>, <b>Salvando…</b>, <b>Sincronizado</b> (tudo na nuvem, igual em todos os aparelhos) ou <b>Falha ao salvar — tentando de novo</b> (sem internet; o sistema tenta sozinho). "Só neste aparelho" aparece quando se usa sem a nuvem. Avisos de recusa: "Você não tem permissão para alterar isto." (seu setor não faz isso), "Alguém alterou isto ao mesmo tempo. Os dados foram atualizados — confira." (veja de novo e repita), "Não foi possível salvar: dado inválido" (as informações foram recarregadas) e, em reservas, o aviso de que outra pessoa reservou antes.');
ajuda('perm','qr','O administrador define as abas de cada pessoa em Administração → Editar usuário. O Painel, o Relatório e a Administração têm acesso restrito. Se a aba aparece mas você não consegue alterar ou apagar algo, veja "Não consigo alterar ou apagar algo".');
nova('permSetor','Não consigo alterar ou apagar algo','permissao permissoes apagar excluir alterar editar nao consigo setor gestao estoque orcamento bo fechado pedido compra foto locacao somente leitura criar equipamento renomear','Algumas ações dependem do setor. Gestão e administradores podem tudo.<ul><li><b>Equipamentos:</b> só Gestão e Estoque criam, renomeiam ou apagam; ao renomear, o nome muda em todo o sistema. Os outros setores atualizam foto, ficha técnica e rastreio.</li><li><b>Orçamento:</b> só a Gestão ou quem o criou apaga.</li><li><b>Ocorrência (B.O.):</b> depois de fechada, só a Gestão altera. Só a Gestão apaga BOs e pedidos de compra.</li><li><b>Fotos:</b> só a Gestão ou quem tirou a foto troca ou apaga.</li><li><b>Conferência da RM:</b> só Expedição e Gestão conferem e avançam as fases; Locação abre a RM só para consultar, sem os botões de conferência.</li><li><b>Peça bloqueada:</b> só a Gestão libera.</li></ul>Se aparecer "Você não tem permissão para alterar isto.", peça a quem tem acesso.');
nova('frentes','Minhas frentes','frente frentes minhas bo setor trabalho manutencao compras concluir automatica','Cada Ocorrência (B.O.) pode gerar <b>frentes</b> de trabalho para os setores. Em <b>Minhas frentes</b> você vê as do seu setor. As frentes de Manutenção e de Compras concluem sozinhas quando o conserto termina ou o pedido chega. A Gestão acompanha tudo no B.O.','fr');
nova('presenca','Quem está online e quem olha o mesmo item','online presenca outra pessoa mesmo equipamento reserva ver quem esta','Para Locação, Comercial, Gestão e administradores, o topo da tela mostra <b>Online:</b> com quem está com o sistema aberto. Na reserva, se outra pessoa está olhando o mesmo equipamento, aparece <b>👀 nome também (N un)</b> abaixo do item: combine antes de salvar, para não reservarem a mesma peça.');
HCTX.fr='frentes'}

/* ===== cadastro de equipamento (2026-12-10) ===== */
// Gestão, administradores e Estoque criam e editam o cadastro (nome, patrimônio, tipo, quantidade) e ligam ou desligam a ficha técnica.
const canCad=()=>!!U&&(U.admin||['Gestão','Estoque'].includes(U.f));
const eqNomeLimpo=s=>String(s==null?'':s).trim().replace(/\s+/g,' ');   // igual ao gatilho tg_equip_nome do banco
const eqRepetido=(nome,i)=>EQ.find((e,j)=>j!==i&&nomeChave(e.n)==nomeChave(nome));
const eqQtdOk=v=>{const q=Number(v);return String(v).trim()!==''&&Number.isInteger(q)&&q>=0?q:null};
const eqRenErro=e=>e&&e.renomeado?e.message:e&&(('tipo' in e)||['42501','23505','23514','P0002'].includes(String(e.code)))&&e.message?e.message:'Não foi possível renomear agora. Confira a conexão e tente de novo.';
const _vEqCad=V.eq;V.eq=function(){const h=_vEqCad();if(!canCad())return h;
  return h.replace(/^(<div class="hd">[\s\S]*?<\/div><\/div>)/,'$1<button class="btn p" onclick="eqNovoDlg()">Novo equipamento</button>')};
function eqNovoDlg(){if(!canCad())return;
  dlg(`<h2>Novo equipamento</h2><label>Nome</label><input id="cn_n" autocomplete="off"><label>Patrimônio</label><input id="cn_p" autocomplete="off">
  <label for="cn_t">Tipo</label>${eqTipoSel('cn_t','',1)}
  <label>Quantidade</label><input id="cn_q" type="number" min="0" step="1" value="1">
  <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" id="cn_ft" style="width:auto"> Tem ficha técnica</label>
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="eqNovoSalvar()">Criar</button></div>`)}
function eqNovoSalvar(){if(!canCad())return;const n=eqNomeLimpo($('#cn_n').value),q=eqQtdOk($('#cn_q').value);
  if(!n){say('Informe o nome do equipamento');return}
  const r=eqRepetido(n,-1);if(r){say('Já existe um equipamento chamado '+r.n);return}
  if(q==null){say('Informe a quantidade: um número inteiro, zero ou mais');return}
  EQ.push({n,p:$('#cn_p').value.trim(),t:tpValor('cn_t'),q,ft:$('#cn_ft').checked});tpMao(EQ[EQ.length-1]);
  ev(n,'Equipamento criado');save();render();eqDlg(EQ.length-1);say('Equipamento criado')}
const _eqDlgCad=eqDlg;eqDlg=function(i){_eqDlgCad(i);const e=EQ[i];if(!e)return;const d=$('#dlg'),on=fichaLigada(e,spec(e.n));
  if(!on){const g=d.querySelector('#sf_v')?.closest('.g3');if(g){const l=g.previousElementSibling;if(l&&l.tagName=='LABEL')l.remove();g.remove()}
    d.querySelectorAll('button').forEach(b=>{if(/^specSave\(/.test(b.getAttribute('onclick')||''))b.remove()})}
  if(canCad()){const s=d.querySelector('h2+.sub');if(s)s.insertAdjacentHTML('afterend',`<div class="steps" style="margin-top:8px"><button class="btn s" onclick="eqCadDlg(${i})">Editar cadastro</button><button class="btn s" type="button" role="switch" aria-checked="${on}" onclick="fichaToggle(${i})">Ficha técnica: ${on?'ligada':'desligada'}</button></div>`)}};
function fichaToggle(i){const e=EQ[i];if(!e||!canCad())return;e.ft=!fichaLigada(e,spec(e.n));ev(e.n,'Ficha técnica '+(e.ft?'ligada':'desligada'));save();eqDlg(i)}
function eqCadDlg(i){const e=EQ[i];if(!e||!canCad())return;
  dlg(`<h2>Editar cadastro</h2><div class="sub">${esc(e.n)}</div>
  <label>Nome</label><input id="cc_n" autocomplete="off" value="${esc(e.n)}" ${DB4?'':'disabled'}>${DB4?'':'<div class="sub">Renomear só com o banco conectado</div>'}
  <label>Patrimônio</label><input id="cc_p" autocomplete="off" value="${esc(e.p||'')}">
  <label for="cc_t">Tipo</label>${eqTipoSel('cc_t',e.t)}${tpGere()?`<button class="lk" type="button" style="margin-top:8px" onclick="tpGerDlg(${i})">Gerenciar tipos</button>`:''}
  <label>Quantidade</label><input id="cc_q" type="number" min="0" step="1" value="${e.q}">
  <div class="act"><button class="btn" onclick="eqDlg(${i})">Voltar</button><button class="btn p" id="ccSalvar" onclick="eqCadSalvar(${i})">Salvar</button></div>`)}
async function eqCadSalvar(i){const e=EQ[i];if(!e||!canCad())return;
  const novo=eqNomeLimpo($('#cc_n').value),q=eqQtdOk($('#cc_q').value),mudou=!!DB4&&novo!==e.n;
  if(mudou&&!novo){say('Informe o nome do equipamento');return}
  if(mudou){const r=eqRepetido(novo,i);if(r){say('Já existe um equipamento chamado '+r.n);return}}
  if(q==null){say('Informe a quantidade: um número inteiro, zero ou mais');return}
  if(isMode(e.n)&&q<units(e.n).length){say('Este equipamento tem '+units(e.n).length+' unidades cadastradas');return}
  const p=$('#cc_p').value.trim(),t=tpValor('cc_t',e.t),outros=p!==(e.p||'')||t!==e.t||q!==e.q;
  if(outros){e.p=p;if(t!==e.t){e.t=t;tpMao(e)}e.q=q;ev(e.n,'Cadastro atualizado');save()}
  if(!mudou){eqDlg(i);say('Cadastro salvo');return}
  const b=$('#ccSalvar');if(b)b.disabled=true;say('Renomeando…');let id=e._id;const velho=e.n;
  try{if(!id){await DB4.descarregar();id=e._id}   // recém-criado: o id só nasce ao gravar
    usarCache(await DB4.renomear(id,novo))}catch(x){if(x&&x.renomeado){close_();say(eqRenErro(x));return}
    if(b)b.disabled=false;const msg=eqRenErro(x);say(msg+(outros?(/[.!]$/.test(msg)?'':'.')+' Os outros campos foram salvos.':''));return}
  if(kitNomeRM(velho,novo))save();render();const j=EQ.findIndex(x=>x._id==id);if(j>=0)eqDlg(j);else close_();say('Nome alterado')}
// Troca de nome vinda de outro aparelho: a reserva ou o kit abertos passam ao nome novo (pelo _id), para não gravarem o velho de volta.
function renomearAbertos(m){let n=0;const t=x=>Object.prototype.hasOwnProperty.call(m,x)?(n++,m[x]):x;
  if(RN&&Array.isArray(RN.l))RN.l.forEach(r=>{r.eq=t(r.eq)});
  if(K&&Array.isArray(K.l)){K.l.forEach(a=>{a[0]=t(a[0])});K.base.forEach(a=>{a[0]=t(a[0])});K.src=t(K.src)}
  return n}
const _usarCacheR=usarCache;usarCache=function(C){const antes=new Map(EQ.filter(e=>e._id).map(e=>[e._id,e.n])),kid=K&&EQ[K.i]?EQ[K.i]._id:null,rf=rfAberto(),ka=kitAberto();
  _usarCacheR(C);
  const m={};EQ.forEach(e=>{const v=antes.get(e._id);if(v!=null&&v!==e.n)m[v]=e.n});
  let ki=false;if(kid){const j=EQ.findIndex(e=>e._id==kid);if(j>=0&&j!==K.i){K.i=j;ki=true}}
  const mudou=Object.keys(m).length>0,n=mudou?renomearAbertos(m):0;
  if(rf&&n)resR();
  if(ka&&(mudou||ki))kitR()};
/* ===== reservas canceladas: aba Canceladas, leitura e Reabrir (só a Gestão edita ou reabre; o banco confere o mesmo) ===== */
const RCANC='Reserva cancelada: só a Gestão edita ou reabre.';
function resCancelada(k){return RESA().some(r=>rk(r)==k&&r.s=='CANCELADO')}
// pop-up: na cancelada, a Gestão vê Editar e Reabrir; os outros setores só leem
const _resOpenC=resOpen;resOpen=function(i){_resOpenC(i);const G=RGL[i];if(!G||!resCancelada(G.k))return;
  const a=document.querySelector('#dlg .act');if(!a)return;const e=[...a.querySelectorAll('button')].find(b=>/^resEditar\(/.test(b.getAttribute('onclick')||''));
  if(isG()){if(e){e.textContent='Editar';e.classList.remove('p')}a.insertAdjacentHTML('beforeend',`<button class="btn p" onclick="resReabrirDlg(${jsv(G.k)})">Reabrir</button>`)}
  else{if(e)e.remove();a.insertAdjacentHTML('beforebegin',`<div class="sub" role="note">${RCANC}</div>`)}};
// formulário de uma reserva cancelada: só a Gestão grava (o banco recusa os outros com 42501)
const _resSaveC=resSave;resSave=function(){const o=RN&&RN.orig;if(o&&!isG()&&resCancelada(o.key)){say(RCANC);return}return _resSaveC()};
function resReabrirDlg(k){if(!isG())return;const r0=RESA().find(r=>rk(r)==k);if(!r0)return;
  dlg(`<h2>Reabrir reserva</h2><div class="sub">${r0.rm?'RM '+esc(r0.rm)+' · ':''}${esc(r0.job||'')} · ${fd(r0.c)} → ${fd(r0.d||r0.c)}</div>
  <label for="rbs">Reabrir como</label><select id="rbs"><option value="PRÉ-RESERVA">Pré-reserva</option><option value="RESERVADO">Reservado</option></select>
  <div class="sub">Reservado confere o estoque do período.</div>
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="resReabrirGo(${jsv(k)})">Reabrir</button></div>`)}
async function resReabrirGo(k){if(!isG())return;const s=$('#rbs').value;
  if(DB4&&!await frescas4())return;   // confere com as reservas mais recentes do servidor
  const rows=RESA().filter(r=>rk(r)==k&&r.s=='CANCELADO');if(!rows.length){close_();render();return}
  if(s=='RESERVADO'){const r0=rows[0],tot={};rows.filter(r=>!isExt(r)).forEach(r=>tot[r.eq]=(tot[r.eq]||0)+(+r.q||0));
    for(const n in tot){const f=livreTrava(n,r0.c,r0.d||r0.c);if(f<tot[n]){say('Só há '+Math.max(0,f)+' de '+n+' no período');return}}}
  // linha da planilha (fora de S.res): passa para S.res e a original sai da lista por S.rx, como na edição
  if(rows.some(r=>!S.res.includes(r))&&!S.rx.includes(k))S.rx.push(k);
  rows.forEach(r=>{if(!S.res.includes(r)){r={...r};S.res.push(r)}r.s=s;delete r.mot});
  ev('Reservas','Reserva reaberta como '+s);save();close_();render();say('Reserva reaberta');
  if(DB4)DB4.descarregar().catch(()=>{})};

/* ===== duplicar equipamento (2026-12-11) ===== */
// Copia nome (cópia), tipo, quantidade, ficha técnica e, se marcado, as peças do kit. Não copia patrimônio, foto, unidades, histórico nem reservas.
const _eqDlgDup=eqDlg;eqDlg=function(i){_eqDlgDup(i);if(!canCad()||!EQ[i])return;const b=$('#dlg').querySelector('button[onclick^="eqCadDlg("]');
  if(b)b.insertAdjacentHTML('afterend',`<button class="btn s" onclick="eqDupDlg(${i})">Duplicar</button>`)};
function eqDupDlg(i){const e=EQ[i];if(!e||!canCad())return;const k=kitOf(e.n),nk=k?k.length:0;
  dlg(`<h2>Duplicar equipamento</h2><label>Nome</label><input id="cn_n" autocomplete="off" value="${esc(e.n+' (cópia)')}"><label>Patrimônio</label><input id="cn_p" autocomplete="off">
  <label for="cn_t">Tipo</label>${eqTipoSel('cn_t',e.t,1)}
  <label>Quantidade</label><input id="cn_q" type="number" min="0" step="1" value="${e.q}">
  <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" id="cn_ft" style="width:auto"${fichaLigada(e,spec(e.n))?' checked':''}> Tem ficha técnica</label>
  ${nk?`<label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" id="cn_kit" style="width:auto" checked> Copiar acessórios do kit (${nk})</label>`:''}
  <div class="act"><button class="btn" onclick="eqDlg(${i})">Voltar</button><button class="btn p" onclick="eqDupSalvar(${i})">Criar</button></div>`);
  const c=$('#cn_n');c.focus();c.select()}
function eqDupSalvar(i){const o=EQ[i];if(!o||!canCad())return;const n=eqNomeLimpo($('#cn_n').value),q=eqQtdOk($('#cn_q').value);
  if(!n){say('Informe o nome do equipamento');return}
  const r=eqRepetido(n,-1);if(r){say('Já existe um equipamento chamado '+r.n);return}
  if(q==null){say('Informe a quantidade: um número inteiro, zero ou mais');return}
  const on=o.n,sp={...spec(on)},kit=$('#cn_kit')&&$('#cn_kit').checked?(kitOf(on)||[]).map(a=>[a[0],a[1]]):null;
  EQ.push({n,p:$('#cn_p').value.trim(),t:tpValor('cn_t'),q,ft:$('#cn_ft').checked});tpMao(EQ[EQ.length-1]);
  S.spec[n]=sp;if(kit&&kit.length)S.kitx[n]=kit;   // o kit segue ao banco por salvar_kit quando o equipamento novo ganha _id
  ev(n,'Equipamento criado como cópia de '+on);save();render();eqDlg(EQ.length-1);say('Equipamento duplicado')};
/* ===== expedição em abas (2026-12-11) =====
   A RM mostra cada item na aba da sua etapa: Separação · Conferência de saída · Alugado · Retorno · Devolvido.
   A aba Separação grava a marca p e a aba Saída grava a marca s, seja qual for a fase da RM (abaK). */
let EXA=null,EXAK='';   // EXA: aba aberta; EXAK: RM e fase em que foi escolhida (abrir a RM ou mudar a fase escolhe de novo)
const ANTES_SAIDA=['SEPARACAO','CONFERINDO_SAIDA'];
const abaDe=(x,t)=>abaDoItem(x,t,kitOf(t.eq,t)||[],td());
function abaK(x,t){const a=abaDe(x,t);return a=='sep'?'p':a=='sai'?'s':phk(x)}
// fase em que as telas antigas (que usam phk) desenham ou gravam a aba: antes da saída, a da aba; depois, a da RM
const abaFase=(x,a)=>ANTES_SAIDA.includes(x.phase)&&(a=='sep'||a=='sai')?(a=='sep'?'SEPARACAO':'CONFERINDO_SAIDA'):x.phase;
const abaItens=(x,a)=>x.items.filter(t=>abaDe(x,t)==a);
// pendente: retirado a guardar ou alguma linha sem decisão na marca da aba
const abaPend=(x,t)=>retirado(t)||lines(Object.assign({},x,{items:[t]}),abaK(x,t)).some(l=>!l.L);
function abaInicial(x){const a=ABAS.find(([k])=>abaItens(x,k).some(t=>abaPend(x,t)));
  return a?a[0]:({SEPARACAO:'sep',CONFERINDO_SAIDA:'sai',EM_CAMPO:'alu',CONFERINDO_RETORNO:'ret',ENCERRADA:'dev'})[x.phase]||'sep'}
function abaGarante(x){const k=x.id+'|'+x.phase;if(EXAK!==k||!ABAS.some(([a])=>a==EXA)){EXA=abaInicial(x);EXAK=k}}
// roda f com a RM na fase da aba (as camadas antigas leem phk(x)); salva e redesenha uma vez, já na fase verdadeira
function abaComFase(x,ph,f){const p0=x.phase,sv=save,rd=render;x.phase=ph;save=()=>{};render=()=>{};
  try{return f()}finally{x.phase=p0;save=sv;render=rd;save();render()}}
const abaHora=ts=>ts?new Date(ts).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
function abasCard(x){abaGarante(x);const r=resumoAbas(x,kitOf,td()),dot=r.novos+r.retirados+r.aguardando>0,its=abaItens(x,EXA);
  const tabs=`<div class="tabs abas" role="tablist" aria-label="Etapas da RM">${ABAS.map(([k,n])=>`<button role="tab" aria-selected="${EXA==k}" class="${EXA==k?'on':''}" onclick="EXA=${jsv(k)};render()">${n}<b>${r[k]}</b>${dot&&(k=='sep'||k=='sai')?'<span class="dot" role="img" aria-label="há item novo, retirado ou aguardando"></span>':''}</button>`).join('')}</div>`;
  let h=itemsCard(Object.assign({},x,{phase:abaFase(x,EXA),items:its}));
  if(!its.length&&x.items.length)h=h.replace('<div class="empty">Nenhum item nesta categoria.</div>','').replace('Adicione os equipamentos desta saída.','Nenhum item nesta aba.');
  return h.replace('<div class="card">','<div class="card">'+tabs)}
const _exdA=V.exd;V.exd=function(){const s=_exdA(),x=EX(cx);if(!x)return s;const ic=itemsCard(x),i=s.indexOf(ic);return i<0?s:s.slice(0,i)+abasCard(x)+exJunto(x)+s.slice(i+ic.length)};
const _openExA=openEx;openEx=function(id){EXAK='';return _openExA(id)};
// linha: NOVO com quem acrescentou; RETIRADO riscado, sem decisões, com "Guardei na prateleira"
const _lnRowA=lnRow;lnRow=function(x,t,idx,k,ed){const rt=retirado(t);let h=_lnRowA(x,t,idx,k,ed&&!rt);
  if(rt)h=h.replace('<div class="li ','<div class="li retirado ');if(idx!='m')return h;
  const tag=(t.add?'<span class="chip">NOVO</span>':'')+(rt?'<span class="chip bad">RETIRADO</span>':'');
  if(tag)h=h.replace('<span class="nmx">',tag+'<span class="nmx">');
  if(rt)h=h.replace('<div class="lb">',()=>`<div class="lb"><button class="btn s" onclick="guardei(${jsv(t.id)})">Guardei na prateleira</button>`);
  return t.add?h.replace(/<div class="lh">[\s\S]*?<\/div>/,m=>m+`<div class="sub">acrescentado por ${esc(t.add.por||'')} · ${abaHora(t.add.em)}</div>`):h};
// gravação por item: a linha grava a marca da aba do item
lnCtx=function(tid,idx){const x=EX(cx),t=x.items.find(i=>i.id==tid),k=t?abaK(x,t):phk(x);return{x,t,k,L:t?getL(t,idx,k):null,idx}};
// cópia p→s que "Confirmar separação" faz, só para este item (cancelado e quantidade da separação já chegam na saída)
function abaCopiaPS(x,t){let n=0;lines(Object.assign({},x,{items:[t]}),'p').forEach(l=>{if(l.L&&(l.L.st=='canc'||l.L.st=='qtd')&&!getL(t,l.idx,'s')){
  putL(t,l.idx,'s',Object.assign({},l.L,{from:'p'}));if(l.idx=='m'&&l.L.st=='qtd'&&!t.es)t.es='OK';n++}});return n}
// itens que saíram da Separação agora: cópia p→s; Separação vazia pela primeira vez (sem peça bloqueada): a fase passa para Conferência de saída
function abaSaiuSep(x,ts){if(!x||!ANTES_SAIDA.includes(x.phase))return;let mud=0;ts.forEach(t=>{if(abaDe(x,t)=='sai')mud+=abaCopiaPS(x,t)});
  if(x.phase=='SEPARACAO'&&x.items.length&&!resumoAbas(x,kitOf,td()).sep&&!qrTravadas(x).length){x.phase='CONFERINDO_SAIDA';xlog(x,'Separação conferida · Fase: Conferência de saída');ev('RM '+x.rm,'Fase: '+PL[1]);mud++}
  if(mud){save();render()}}
// peça bloqueada (QR) só passa cancelada na marca da aba dela; com uma assim, a fase não anda sozinha
qrTravadas=function(x){if(!x||!ANTES_SAIDA.includes(x.phase))return [];return x.items.filter(t=>{const L=getL(t,'m',abaK(x,t));return !(L&&L.st=='canc')&&qrTrava(x,t).length})};
const _lnApplyA=lnApply;lnApply=function(x,t,idx,k,o){const r=_lnApplyA(x,t,idx,k,o);if(k=='p')abaSaiuSep(x,[t]);return r};
// em lote: cada item com a marca da sua aba (retirado não se confirma)
const _bulkA=bulkConf;bulkConf=function(items,onlyMain){const x=EX(cx);if(!x||!canExp()||!ANTES_SAIDA.includes(x.phase))return _bulkA(items,onlyMain);
  const L=items.filter(t=>!retirado(t)),g={p:L.filter(t=>abaK(x,t)=='p'),s:L.filter(t=>abaK(x,t)=='s')};
  if(!g.p.length&&!g.s.length)return _bulkA([],onlyMain);
  [['p','SEPARACAO'],['s','CONFERINDO_SAIDA']].forEach(([k,ph])=>{if(!g[k].length)return;if(ph==x.phase)_bulkA(g[k],onlyMain);else abaComFase(x,ph,()=>_bulkA(g[k],onlyMain))});
  abaSaiuSep(x,g.p)};
// "Confirmar todos os pendentes" e "Confirmar categoria": só a aba aberta
const _confPendA=confPend;confPend=function(){const x=EX(cx);if(!x||!ANTES_SAIDA.includes(x.phase))return _confPendA();abaGarante(x);bulkConf(abaItens(x,EXA),false)};
const _catConfA=catConf;catConf=function(c){const x=EX(cx);if(!x||!ANTES_SAIDA.includes(x.phase))return _catConfA(c);abaGarante(x);bulkConf(abaItens(x,EXA).filter(t=>catOf(t.eq,eqf(t.eq).t)==c),false)};
// acessórios do item na marca da aba dele
const _accDlgA=accDlg;accDlg=function(tid,umAUm){const x=EX(cx),t=x&&x.items.find(i=>i.id==tid);if(!t)return _accDlgA(tid,umAUm);
  const ph=abaFase(x,abaDe(x,t));if(ph==x.phase)return _accDlgA(tid,umAUm);const p0=x.phase;x.phase=ph;try{return _accDlgA(tid,umAUm)}finally{x.phase=p0}};
// "Confirmar saída" só com a aba Separação vazia e sem pedido aguardando a Locação
function saidaBloqueio(x){if(!x||x.phase!='CONFERINDO_SAIDA')return null;const r=resumoAbas(x,kitOf,td());
  if(r.sep)return 'Separe ou guarde os itens da aba Separação antes de confirmar a saída';
  if(r.aguardando)return 'Há item aguardando a Locação: aprove ou recuse antes da saída';return null}
const _advA=advance;advance=function(){const m=saidaBloqueio(EX(cx));if(m){say(m);return}return _advA()};
const _pessoaA=pessoa;pessoa=function(k){const m=k=='ret'&&saidaBloqueio(EX(cx));if(m){close_();say(m);return}return _pessoaA(k)};
/* ===== acrescentar, retirar, guardar e parceiro (2026-12-11) ===== */
const canLoc=()=>isG()||['Locação','Comercial'].includes(U&&U.f);
const canAcr=()=>canExp()||['Locação','Comercial'].includes(U&&U.f);
const acrNeed=()=>{if(canAcr())return true;say('Só o setor Expedição (ou a Gestão) pode acrescentar ou retirar item');return false};
const locNeed=()=>{if(canLoc())return true;say('Só a Locação (ou a Gestão) aprova parceiro');return false};
const abaPer=x=>'de '+dmm(x.sp)+' a '+dmm(x.rp||x.sp);
// linha da reserva desta RM: soma q (ou desconta, com d negativo; apaga a linha em zero)
function resMexe(x,eq,d,o,fn){const L=S.res.filter(r=>rk(r)==x.rk&&r.eq==eq&&(r.o||'PRÓPRIO')==o&&(o!='PARCEIRO'||(r.fn||'')==(fn||'')));
  if(L.length){const r=L[0];r.q+=d;if(r.q<=0)S.res=S.res.filter(z=>z!==r);return}
  if(d<=0)return;const b=S.res.find(r=>rk(r)==x.rk);if(!b)return;
  S.res.push({s:b.s,rm:b.rm,job:b.job,v:b.v,eq,q:d,c:b.c,d:b.d,o,fn:o=='PARCEIRO'?fn:b.fn&&o==(b.o||'PRÓPRIO')?b.fn:''})}
let ACRQ=null;   // equipamento e quantidade sem estoque, enquanto o diálogo pede o parceiro
function acrDlg(sem){if(!acrNeed())return;const x=EX(cx);if(!x)return;const s=sem||ACRQ,eq0=s?s.eq:'',q0=s?s.q:1;
  const sm=sem?`<div class="sub" style="color:var(--bad)">Sem estoque próprio ${abaPer(x)}</div><label>Parceiro</label><input id="acr_fn" placeholder="Fornecedor parceiro">`:'';
  const bt=sem?(canLoc()?`<button class="btn p" onclick="parcGo(ACRQ.eq,ACRQ.q,$('#acr_fn').value)">Pegar de parceiro</button>`:`<button class="btn p" onclick="parcRecomendar(ACRQ.eq,ACRQ.q)">Recomendar parceiro</button>`):'<button class="btn p" onclick="acrGo()">Acrescentar</button>';
  ACRQ=s||null;
  dlg(`<h2>Acrescentar item</h2><div class="sub">RM ${esc(x.rm)} · ${esc(x.job)}</div><label>Equipamento</label><input id="acr_eq" list="acr_dl" value="${esc(eq0)}" ${sem?'readonly':''}><datalist id="acr_dl">${EQ.map(e=>`<option value="${esc(e.n)}">`).join('')}</datalist><label>Quantidade</label><input id="acr_q" type="number" min="1" value="${q0}" ${sem?'readonly':''}>${sm}<div class="act"><button class="btn" onclick="ACRQ=null;close_()">Voltar</button>${bt}</div>`)}
function acrGo(){if(!acrNeed())return;const x=EX(cx);if(!x)return;const eq=($('#acr_eq').value||'').trim(),q=Math.max(1,Math.floor(+$('#acr_q').value||1));
  if(!EQ.some(e=>e.n==eq)){say('Digite e escolha o equipamento');return}
  const f=livreTrava(eq,x.sp,x.rp||x.sp);
  if(f<q){acrDlg({eq,q});return}
  const t0=Date.now(),add={por:me(),em:t0},n=[];
  if(isMode(eq)){const used=new Set(x.items.map(i=>i.unit));
    for(let i=0;i<q;i++){const u=units(eq).find(z=>!used.has(z.id)&&sem(z)[0]!='bad'&&!busy(z.id));if(!u){say('Unidade sem liberação: escolha uma unidade liberada');return}used.add(u.id);n.push({id:t0+i,eq,qty:1,unit:u.id,es:'',er:'',os_o:'',or_o:'',add})}
    n.forEach(t=>uev(rawUnit(t.unit),'Separada para RM '+x.rm))}
  else n.push({id:t0,eq,qty:q,es:'',er:'',os_o:'',or_o:'',add});
  const fr=resFalta(x,eq);x.items.push(...n);if(q>fr)resMexe(x,eq,q-fr,'PRÓPRIO');
  xlog(x,'Item acrescentado: '+eq+' ×'+q);ev(eq,q+' un acrescentada(s) à RM '+x.rm);ACRQ=null;save();close_();render();say('Item acrescentado')}
// parceiro: só a linha da reserva (como as reservas de parceiro de hoje); não cria item na expedição
function parcLinha(x,eq,q,fn){resMexe(x,eq,q,'PARCEIRO',fn)}
function parcGo(eq,q,fn){if(!locNeed())return;const x=EX(cx);if(!x)return;fn=String(fn||'').trim();if(!fn){say('Informe o parceiro');return}
  parcLinha(x,eq,q,fn);xlog(x,'Parceiro '+fn+': '+eq+' ×'+q);ev(eq,q+' un de parceiro ('+fn+') para RM '+x.rm);ACRQ=null;save();close_();render();say('Reserva de parceiro criada')}
function parcRecomendar(eq,q){if(!canExp()){say('Só o setor Expedição (ou a Gestão) pode recomendar parceiro');return}const x=EX(cx);if(!x)return;(x.pend=x.pend||[]).push({eq,q,por:me(),em:Date.now()});
  xlog(x,'Recomendou parceiro: '+eq+' ×'+q);ev(eq,'Parceiro recomendado para RM '+x.rm+': '+q+' un');ACRQ=null;save();close_();render();say('Pedido enviado à Locação')}
// cada pedido é achado pela chave (hora|equipamento), não pela posição: uma sincronização entre desenhar e tocar não troca o pedido
const pendK=p=>String(p&&p.em)+'|'+String(p&&p.eq);
const pendQ=p=>Math.max(0,Math.floor(+(p&&p.q))||0);
function pendAcha(x,k){const i=(x&&x.pend||[]).findIndex(p=>pendK(p)===String(k));if(i<0){say('Esse pedido já foi resolvido: a tela foi atualizada');close_();render()}return i}
function parcAprovar(k,fn){if(!locNeed())return;const x=EX(cx),i=pendAcha(x,k);if(i<0)return;const p=x.pend[i];
  if(fn===undefined){dlg(`<h2>Aprovar parceiro</h2><div class="sub">${pendQ(p)}× ${esc(p.eq)} · pedido de ${esc(p.por||'')}</div><label>Parceiro</label><input id="pa_fn" placeholder="Fornecedor parceiro"><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="parcAprovar(${jsv(pendK(p))},$('#pa_fn').value)">Aprovar parceiro</button></div>`);return}
  fn=String(fn).trim();if(!fn){say('Informe o parceiro');return}const q=pendQ(p);
  if(q)parcLinha(x,p.eq,q,fn);x.pend.splice(i,1);xlog(x,'Aprovou parceiro '+fn+': '+p.eq+' ×'+q);ev(p.eq,'Parceiro aprovado ('+fn+') para RM '+x.rm);save();close_();render();say('Parceiro aprovado')}
function parcRecusar(k){if(!locNeed())return;const x=EX(cx),i=pendAcha(x,k);if(i<0)return;const p=x.pend[i];
  x.pend.splice(i,1);xlog(x,'Recusou parceiro: '+p.eq+' ×'+pendQ(p));ev(p.eq,'Pedido de parceiro recusado para RM '+x.rm);save();render();say('Pedido recusado')}
// retirar: sem marca p nem s some e solta; com marca p ou s fica RETIRADO até o "Guardei na prateleira"
const abaMarcado=t=>!!(t.cf&&(t.cf.p||t.cf.s))||!!(t.ac&&Object.values(t.ac).some(a=>a&&(a.p||a.s)));
function itemSolta(x,t){x.items=x.items.filter(i=>i!==t);resMexe(x,t.eq,-t.qty,'PRÓPRIO');if(t.unit){const u=rawUnit(t.unit);if(u)uev(u,'Liberada da RM '+x.rm)}}
function retirar(tid){if(!acrNeed())return;const x=EX(cx),t=x&&x.items.find(i=>i.id==tid);if(!t||retirado(t))return;
  if(!abaMarcado(t)){itemSolta(x,t);xlog(x,'Item retirado: '+t.eq+' ×'+t.qty);ev(t.eq,'Item retirado da RM '+x.rm)}
  else{t.ret={por:me(),em:Date.now()};xlog(x,'Item retirado (já separado): '+t.eq+' ×'+t.qty);ev(t.eq,'Item retirado da RM '+x.rm+', aguardando guardar')}
  save();render();if(canExp())abaSaiuSep(x,[])}
function guardei(tid){if(!canExp()){say('Só o setor Expedição (ou a Gestão) pode guardar item na prateleira');return}const x=EX(cx),t=x&&x.items.find(i=>i.id==tid);if(!t||!retirado(t))return;
  itemSolta(x,t);xlog(x,'Guardado na prateleira: '+t.eq+' ×'+t.qty);ev(t.eq,'Guardado na prateleira · RM '+x.rm);save();render();abaSaiuSep(x,[])}
// botão Retirar na linha (abas Separação e Conferência de saída, antes da saída)
const _lnRowR=lnRow;lnRow=function(x,t,idx,k,ed){const h=_lnRowR(x,t,idx,k,ed);
  if(idx!='m'||retirado(t)||!canAcr()||!ANTES_SAIDA.includes(x.phase)||!h.includes('<div class="lb">'))return h;
  return h.replace('<div class="lb">',()=>`<div class="lb"><button class="btn s" onclick="retirar(${jsv(t.id)})">Retirar</button>`)};
// pedidos de parceiro e botão "+ Acrescentar item"
const _abasCardR=abasCard;abasCard=function(x){let h=_abasCardR(x);
  const pd=(x.pend||[]).map(p=>`<div class="rmb bad" role="status"><b>Aguardando Locação: pegar de parceiro</b><span class="sub">${pendQ(p)}× ${esc(p.eq)} · pedido de ${esc(p.por||'')}</span>${canLoc()?`<div class="act" style="justify-content:flex-start"><button class="btn s p" onclick="parcAprovar(${jsv(pendK(p))})">Aprovar parceiro</button><button class="btn s" onclick="parcRecusar(${jsv(pendK(p))})">Recusar</button></div>`:''}</div>`).join('');
  const bt=canAcr()&&ANTES_SAIDA.includes(x.phase)&&(EXA=='sep'||EXA=='sai')?'<div class="act" style="justify-content:flex-start"><button class="btn s" onclick="acrDlg()">+ Adicionar item</button></div>':'';
  return pd+h.replace(/<\/div>\s*$/,m=>bt+m)};
/* ===== trava da Gestão depois da saída e complemento N°/B (2026-12-11) ===== */
const TRAVA_SAIU='RM já saiu: só a Gestão edita ou cancela.';
const rmSaiu=x=>!!x&&['EM_CAMPO','CONFERINDO_RETORNO','ENCERRADA'].includes(x.phase);
const rmTrava=x=>{if(rmSaiu(x)&&!isG()){say(TRAVA_SAIU);return true}return false};
const _exEditT=exEdit;exEdit=function(){if(rmTrava(EX(cx)))return;return _exEditT()};
const _exCancT=exCanc;exCanc=function(){if(rmTrava(EX(cx)))return;return _exCancT()};
const _acrDlgT=acrDlg;acrDlg=function(s){if(rmTrava(EX(cx)))return;return _acrDlgT(s)};
const _retirarT=retirar;retirar=function(t){if(rmTrava(EX(cx)))return;return _retirarT(t)};
const _parcGoT=parcGo;parcGo=function(a,b,c){if(rmTrava(EX(cx)))return;return _parcGoT(a,b,c)};
const _parcRecT=parcRecomendar;parcRecomendar=function(a,b){if(rmTrava(EX(cx)))return;return _parcRecT(a,b)};
const _parcAprT=parcAprovar;parcAprovar=function(i,fn){if(rmTrava(EX(cx)))return;return _parcAprT(i,fn)};
const _parcRecuT=parcRecusar;parcRecusar=function(i){if(rmTrava(EX(cx)))return;return _parcRecuT(i)};
// reserva que já saiu (ALUGADO ou DEVOLVIDO): só a Gestão edita
const resSaiu=G=>!!G&&['ALUGADO','DEVOLVIDO'].includes(G.s);
const _resEditarT=resEditar;resEditar=function(i){if(resSaiu(RGL[i])&&!isG()){say(TRAVA_SAIU);return}return _resEditarT(i)};
const _resOpenT=resOpen;resOpen=function(i){_resOpenT(i);if(!resSaiu(RGL[i])||isG())return;
  const e=[...document.querySelectorAll('#dlg .act button')].find(b=>/^resEditar\(/.test(b.getAttribute('onclick')||''));if(e)e.remove()};
// botões: Editar, Cancelar e os pedidos de parceiro somem para quem não é Gestão
const _exdT=V.exd;V.exd=function(){const x=EX(cx),h=_exdT();if(!x||!rmSaiu(x)||isG())return h;
  return h.replace(/ ?<button class="btn" onclick="exEdit\(\)">Editar<\/button>/,'').replace(/ ?<button class="btn[^"]*" onclick="exCanc\(\)">[^<]*<\/button>/,'')};
// complemento: RM <N>/B, /C… (nova reserva da Locação, com a mesma base)
const compBase=rm=>String(rm||'').split('/')[0];
const compSuf=rm=>/\/[B-Z]$/.test(String(rm||''));   // a planilha usa /A: só /B a /Z é complemento (igual ao índice da 0015)
function compRMs(rm){const b=compBase(rm),p=b+'/',v=new Set(),de=r=>{r=String(r||'');if(r.startsWith(p)&&compSuf(r)&&r.length==p.length+1)v.add(r)};
  RESA().forEach(r=>de(r.rm));S.ex.forEach(e=>de(e.rm));return [...v].sort()}
function compLetra(rm){const u=compRMs(rm).map(r=>r.split('/')[1]);let c=66;while(u.includes(String.fromCharCode(c)))c++;return c>90?'':String.fromCharCode(c)}
function compDlg(){const x=EX(cx);if(!x||!canLoc())return;
  if(!compLetra(x.rm)){say('Acabaram as letras de complemento desta RM (B a Z)');return}
  RN={rm:compBase(x.rm)+'/'+compLetra(x.rm),job:x.job,v:x.cli||'',c:td(),d:x.rp&&x.rp>=td()?x.rp:td(),s:'RESERVADO',l:[{eq:'',q:1,o:'PRÓPRIO',fn:''}],orig:null,fx:true,compDe:x.id};resR()}
function compAbre(rm){const e=S.ex.find(z=>String(z.rm)==rm);if(e){openEx(e.id);return}
  const r=RESA().find(z=>String(z.rm)==rm);if(!r)return;resLimpa();RF=resAbaDe(r);RGL=resGroups();const i=RGL.findIndex(g=>String(g.rm)==rm);if(i>=0)resOpen(i)}
const _abasCardT=abasCard;abasCard=function(x){let h=_abasCardT(x);
  const lk=r=>`<a href="#" onclick="compAbre(${jsv(r)});return false">RM ${esc(r)}</a>`,b=compBase(x.rm),sf=compSuf(x.rm);
  let t='';
  if(sf)t=`<div class="sub">Complemento de ${lk(b)}</div>`;
  else{const L=compRMs(x.rm);if(L.length)t=`<div class="sub">Complementos: ${L.map(lk).join(', ')}</div>`}
  const bt=rmSaiu(x)&&x.phase!='ENCERRADA'&&canLoc()&&compLetra(x.rm)?`<div class="act" style="justify-content:flex-start"><button class="btn s" onclick="compDlg()">+ Criar complemento RM ${esc(b)}/${compLetra(x.rm)}</button></div>`:'';
  const lock=rmSaiu(x)&&!isG();
  if(lock)h=h.replace(/<div class="act" style="justify-content:flex-start"><button class="btn s p" onclick="parcAprovar\([^"]*\)">Aprovar parceiro<\/button><button class="btn s" onclick="parcRecusar\([^"]*\)">Recusar<\/button><\/div>/g,'');
  return t+bt+h};
/* ===== prévia ao vivo na lista de expedições e chat com online e "digitando" (2026-12-11) ===== */
const PREV_ABA={sep:'Separação',sai:'Saída',alu:'Alugado',ret:'Retorno',dev:'Devolvido'};
// segunda linha da lista: resumo das abas, quem está na RM e a última alteração
function exPrevia(x){const r=resumoAbas(x,kitOf,td()),L=[];
  for(const k of ['sep','sai','alu','ret','dev']){if(!r[k])continue;
    if(k=='sep')L.push(PREV_ABA.sep+' '+r.sep+(r.novos?` (● ${r.novos} ${r.novos==1?'novo':'novos'})`:''));
    else if(k=='sai')L.push(`${PREV_ABA.sai} ${r.saiConf} de ${r.sai} conferidos`);
    else L.push(PREV_ABA[k]+' '+r[k])}
  const q=(PRESE.naRm||[]).filter(p=>String(p.id)==String(x.id));
  const lg=(x.log||[]).slice(-1)[0];
  return (L.length?`<div class="prv">${esc(L.join(' · '))}</div>`:'')
    +(q.length?`<div class="prv on">${q.map(p=>'● '+esc(p.nome)+(p.setor?' ('+esc(p.setor)+')':'')+' '+esc(p.acao||'olhando')).join('   ')}</div>`:'')
    +(lg?`<div class="prv">Última alteração: ${esc(lg.by)} ${esc(lg.t)}${lg.ts?' · há '+Math.max(0,Math.floor((Date.now()-lg.ts)/60000))+' min':''}</div>`:'')}
const _exRowP=exRow;exRow=function(x){const s=_exRowP(x);return s.replace('</span></div>','</span>'+exPrevia(x)+'</div>')};
// em que RM estou: avisa a presença a cada desenho da tela
function presRm(){if(!PRES)return;const x=view=='exd'&&U?EX(cx):null;
  if(!x){PRES.rm(null);return}
  const a=EXA,ac=canExp()&&['sep','sai','ret'].includes(a)?'conferindo a aba '+PREV_ABA[a]:'olhando';
  PRES.rm({id:x.id,rm:x.rm,aba:a,acao:ac})}
const _renderP=render;render=function(){_renderP();presRm()};
// chat: bolinha de online, cabeçalho e "digitando"
const presOn=()=>PRES?PRESE.online.map(p=>p.nome):[];
const _msgsHtmlP=msgsHtml;msgsHtml=function(ch){const on=new Set(presOn().map(esc));return _msgsHtmlP(ch).replace(/<small>(.*?)( · | → |<\/small>)/g,(a,n,r)=>on.has(n)?'<small>'+n+'<span class="on"></span>'+r:a)};
const presOnTxt=()=>PRES?'● '+presOn().length+' online':'';
// a conversa entre dois setores tem o mesmo nome para os dois lados (cada um vê o canal pelo nome do outro)
const presCanal=ch=>ch.startsWith('PAIR:')?ch.slice(5):SEC.includes(ch)&&mySec()?pk(mySec(),ch):ch;
const presDigHtml=ch=>(PRESE.digitando||[]).filter(d=>d.canal==presCanal(ch)).map(d=>`<div>${esc(d.nome)} está digitando…</div>`).join('');
const _chatBoxP=chatBox;chatBox=function(ch,s){return _chatBoxP(ch,s)
  .replace('<div class="chat">',`<div class="chat"><div class="chon" data-ch="${esc(ch)}">${presOnTxt()}</div>`)
  .replace('<div class="cin">',`<div class="dig" data-ch="${esc(ch)}" aria-live="polite">${presDigHtml(ch)}</div><div class="cin">`)
  .replace(`<input id="cm${s}"`,`<input id="cm${s}" oninput="presDig(${jsv(ch)},this.value)"`)};
let PRESDT=null;
function presDig(ch,v){if(!PRES)return;clearTimeout(PRESDT);
  if(!v){PRES.digitando(null);return}
  PRES.digitando(presCanal(ch));PRESDT=setTimeout(()=>{if(PRES)PRES.digitando(null)},3000)}
const _sendP=send;send=function(ch,s){clearTimeout(PRESDT);if(PRES)PRES.digitando(null);return _sendP(ch,s)};
let PRESVS='',PRESOS='';
function presChat(){document.querySelectorAll('.chon').forEach(e=>{e.textContent=presOnTxt()});
  document.querySelectorAll('.dig').forEach(e=>{const h=presDigHtml(e.dataset.ch);if(e.innerHTML!=h)e.innerHTML=h});
  const o=presOn().slice().sort().join('|');if(o!=PRESOS){PRESOS=o;if(document.querySelector('.ml'))ml()}}
// presença mudou: a prévia da lista e o chat se atualizam sem redesenhar a tela (não perde o que se digita)
function presVivo(){if(!U)return;
  const sg=JSON.stringify([PRESE.naRm||[],PRESE.digitando||[],presOn().slice().sort(),view=='exp'?Math.floor(Date.now()/60000):0]);
  if(sg==PRESVS)return;PRESVS=sg;
  if(view=='exp'&&!$('#dlg').open){const e=$('#exl');if(e)e.innerHTML=exList()}
  presChat()}
const _presMostrarP=presMostrar;presMostrar=function(){_presMostrarP();presVivo()};
/* ===== revisão final (2026-12-14): caminhos antigos de acrescentar, trava nas reservas e histórico do complemento ===== */
// reserva própria desta RM para o equipamento, e quanto dela ainda não virou item (unidade que faltou ao iniciar a expedição, por exemplo)
function resQ(x,eq){if(!x||!x.rk)return 0;return RESA().filter(z=>rk(z)==x.rk&&z.eq==eq&&!isExt(z)&&z.s!='CANCELADO').reduce((s,z)=>s+(+z.q||0),0)}
const itensQ=(x,eq)=>x.items.filter(t=>t.eq==eq&&!t.ext).reduce((s,t)=>s+(+t.qty||0),0);
function resFalta(x,eq){return Math.max(0,resQ(x,eq)-itensQ(x,eq))}
// a conferência já começou: fase de saída, item marcado na separação ou na saída, ou item acrescentado
const abaIniciada=x=>x.phase!='SEPARACAO'||x.items.some(t=>t.add||abaMarcado(t));
// "Adicionar item", "Adicionar à RM" e a separação por QR seguem a regra do acréscimo: o que entra depois de começada a conferência
// (ou além da reserva) ganha a etiqueta NOVO e vai para a aba Separação; a reserva cresce pelo que passa do reservado.
// A lista que monta a expedição nova (antes de qualquer conferência, dentro da reserva) não vira NOVO.
function abaAntes(x){if(!x||!ANTES_SAIDA.includes(x.phase))return null;const iq={};
  x.items.forEach(t=>{if(!t.ext)iq[t.eq]=(iq[t.eq]||0)+(+t.qty||0)});
  return {ini:abaIniciada(x),its:new Set(x.items),q:new Map(x.items.map(t=>[t,+t.qty||0])),iq}}
function abaDepois(x,a){if(!a||!x||!ANTES_SAIDA.includes(x.phase))return;const cresce={},novos=[],alem={};
  x.items.forEach(t=>{if(t.ext)return;const d=(+t.qty||0)-(a.its.has(t)?a.q.get(t):0);if(d>0)cresce[t.eq]=(cresce[t.eq]||0)+d;if(!a.its.has(t))novos.push(t)});
  if(!novos.length&&!Object.keys(cresce).length)return;
  for(const eq in cresce){const d=cresce[eq]-Math.max(0,resQ(x,eq)-(a.iq[eq]||0));if(d>0&&x.rk){alem[eq]=d;resMexe(x,eq,d,'PRÓPRIO')}}
  const em=Date.now();
  novos.forEach(t=>{if(t.add||!(a.ini||alem[t.eq]))return;t.add={por:me(),em};xlog(x,'Item acrescentado: '+t.eq+' ×'+t.qty)});
  save();render()}
// sem estoque próprio no período: o mesmo caminho do "+ Acrescentar item" (parceiro)
function abaSemEstoque(x,eq,q){if(!x.rk||!EQ.some(e=>e.n==eq)||livreTrava(eq,x.sp||td(),x.rp||x.sp||td())>=q)return false;close_();acrDlg({eq,q});return true}
const _itemSaveV=itemSave;itemSave=function(){const x=EX(cx);if(!x||!ANTES_SAIDA.includes(x.phase))return _itemSaveV();if(!acrNeed())return;
  const n=$('#ie')&&$('#ie').value;if(n&&abaSemEstoque(x,n,isMode(n)?1:Math.max(1,+($('#iq')&&$('#iq').value)||1)))return;
  const b=abaAntes(x);_itemSaveV();abaDepois(x,b)};
const _unitToExV=unitToEx;unitToEx=function(uid){const x=EX(cx);if(!x||!ANTES_SAIDA.includes(x.phase))return _unitToExV(uid);if(!acrNeed())return;
  const f=findU(uid);if(f&&abaSemEstoque(x,f.eq,1))return;const b=abaAntes(x);_unitToExV(uid);abaDepois(x,b)};
const _qrSepV=qrSeparar;qrSeparar=function(uid,n,q,forcado){const x=EX(cx),b=abaAntes(x);const r=_qrSepV(uid,n,q,forcado);if(b&&EX(cx)===x)abaDepois(x,b);return r};
// "Adicionar item" do cabeçalho: só monta a lista antes de começar a conferência; depois disso, é o "+ Acrescentar item"
const _itemAddV=itemAdd;itemAdd=function(){const x=EX(cx);if(x&&ANTES_SAIDA.includes(x.phase)){if(!acrNeed())return;if(abaIniciada(x)){acrDlg();return}}return _itemAddV()};
const _exdV=V.exd;V.exd=function(){const h=_exdV(),x=EX(cx);if(!x||!ANTES_SAIDA.includes(x.phase)||(canAcr()&&!abaIniciada(x)))return h;
  return h.replace('<button class="btn s" onclick="itemAdd()">Adicionar item</button>','')};
// reserva que já saiu (ALUGADO ou DEVOLVIDO): editar e cancelar pela lista antiga também são só da Gestão
const resSaiuK=k=>resFind(k).some(r=>['ALUGADO','DEVOLVIDO'].includes(r.s));
const _resEditS=resEdit;resEdit=function(k){if(resSaiuK(k)&&!isG()){say(TRAVA_SAIU);return}return _resEditS(k)};
const _resCancGS=resCancG;resCancG=function(k){if(resSaiuK(k)&&!isG()){say(TRAVA_SAIU);return}return _resCancGS(k)};
const _resCancGGS=resCancGG;resCancGG=function(k){if(resSaiuK(k)&&!isG()){close_();say(TRAVA_SAIU);return}return _resCancGGS(k)};
const _resRowsS=resRows;resRows=function(){const h=_resRowsS();if(isG())return h;
  return h.replace(/<div class="steps"><button class="btn s" onclick="resEdit\(([^"]*)\)">Editar<\/button><button class="btn s" onclick="resCancG\([^"]*\)">Cancelar reserva<\/button><\/div>/g,(m,k)=>{
    const t=document.createElement('textarea');t.innerHTML=k;let key='';try{key=JSON.parse(t.value)}catch(e){}return resSaiuK(key)?'':m})};
// complemento gravado: fica no histórico da RM de origem
const _resSaveK=resSave;resSave=async function(){const c=RN&&RN.compDe,rm=RN?String(RN.rm||'').trim():'';const r=await _resSaveK();
  if(c&&compSuf(rm)&&RESA().some(z=>String(z.rm||'').trim()==rm)){const x=S.ex.find(e=>e.id==c);
    if(x&&!(x.log||[]).some(l=>String(l.t||'').startsWith('Complemento criado: RM '+rm))){xlog(x,'Complemento criado: RM '+rm);ev('RM '+x.rm,'Complemento RM '+rm+' criado');save();render()}}
  return r};
/* ===== conflitos em Equipamentos (2026-12-15): só mostra; tocar abre a reserva ou a ficha ===== */
let EQA='mod',EQF='todos',EQV='tipo',EQQ='',CFL=[];
const CFN={critico:['bad','crítico'],atencao:['wr','atenção'],aviso:['n','aviso']};
function eqAba(a){EQA=a;render()}
function eqFiltro(f){EQF=f;render()}
function confVista(v){EQV=v;render()}
function confBusca(v){EQQ=v;const e=$('#cfl');if(e)e.innerHTML=confLista()}
// texto que a busca inteligente compara: modelos, RM, job e o motivo
const confTxt=c=>[c.eq,...(c.eqs||[]),c.rm,c.job,c.motivo].filter(Boolean).join(' ');
function confHtml(){
  const fl=[['todos','Todos'],['critico','Críticos'],['atencao','Atenção'],['aviso','Avisos']].map(f=>`<button class="btn s ${EQF==f[0]?'p':''}" onclick="eqFiltro(${jsv(f[0])})">${f[1]}</button>`).join('');
  const vs=[['tipo','Por tipo'],['equip','Por equipamento']].map(v=>`<button class="${EQV==v[0]?'on':''}" onclick="confVista(${jsv(v[0])})">${v[1]}</button>`).join('');
  return `<div class="tabs cfv">${vs}</div><div class="f"><input id="cfq" type="search" placeholder="Buscar equipamento, RM ou job" value="${esc(EQQ)}" oninput="confBusca(this.value)"></div>
  <div class="act cff" style="justify-content:flex-start;flex-wrap:wrap">${fl}</div><div id="cfl">${confLista()}</div>`}
function confLista(){CFL=conflitos();const q=EQQ.trim();
  const L=CFL.map((c,i)=>({c,i})).filter(o=>(EQF=='todos'||o.c.nivel==EQF)&&(!q||smart(q,confTxt(o.c))));
  let sec;
  if(EQV=='equip')sec=porEquipamento(L.map(o=>({...o.c,i:o.i}))).map(g=>`<div class="card cfsec"><h3>${esc(g.eq)} <span class="sub">(${g.itens.length})</span></h3>${g.itens.map(c=>confRow(c,c.i)).join('')}</div>`).join('');
  else sec=TIPOS_CONFLITO.map(t=>{const M=L.filter(o=>o.c.k==t.k);if(!M.length)return '';
    return `<div class="card cfsec"><h3>${esc(t.t)} <span class="sub">(${M.length})</span></h3>${M.map(o=>confRow(o.c,o.i)).join('')}</div>`}).join('');
  return sec||'<div class="card"><div class="empty">Nenhum conflito encontrado.</div></div>'}
// o que cada conflito resolve com um clique ('' = abre a reserva, a ficha ou a expedição)
function confTipo(c){if(c.exId)return '';
  return c.k=='vencida'&&c.chave?'dev':c.k=='saida'?'alu':c.k=='duplicada'?'jun':c.k=='cadastro'&&sugerirNome(c.eq)?'nom':''}
function confBotao(c,i){if(!isG())return '';const t=confTipo(c),
  r=t=='dev'?'Marcar devolvido':t=='alu'?'Marcar alugado':t=='jun'?'Juntar (fica uma)':t=='nom'?'Trocar para "'+sugerirNome(c.eq)+'"':c.exId?'Abrir RM':c.k=='acima'?'Abrir ficha':'Abrir reserva';
  return `<button class="btn s ${t?'p':''}" onclick="confAcao(${i})">${esc(r)}</button>`}
function confRow(c,i){const t=c.eq&&['acima','cadastro','pre','duplicada'].includes(c.k)?c.eq:'RM '+(c.rm||'—')+(c.job?' · '+c.job:''),
  per=c.k=='acima'?'':(c.c||c.d?(c.c?fd(c.c):'—')+' → '+(c.d?fd(c.d):'—')+' · ':''),porEq=c.eq&&['cadastro','pre','duplicada'].includes(c.k),sub=(porEq?'RM '+esc(c.rm||'—')+(c.job?' · '+esc(c.job):'')+' · ':c.k=='acima'||!c.eq?'':esc(c.eq)+' · ')+per+esc(c.motivo),n=CFN[c.nivel];
  return `<div class="row c"><div class="m" onclick="confAbre(${i})"><b>${esc(t)}</b><span>${sub}</span></div>${confBotao(c,i)}<span class="chip ${n[0]}">${n[1]}</span></div>`}
// linhas da RM em S.res; as que só existem na planilha local (modo sem nuvem) viram linhas do app, como no Editar
function confLinhas(k){const imp=RESA().filter(r=>rk(r)==k&&S.res.indexOf(r)<0);
  if(imp.length){if(!S.rx.includes(k))S.rx.push(k);imp.forEach(r=>S.res.push({...r}))}
  return S.res.filter(r=>rk(r)==k)}
let CFU=null,CFT=0;
function confAcao(i){const c=CFL[i];if(!c)return;if(!isG()){say('Só a Gestão resolve conflitos');return}
  if(Date.now()-CFT<600)return;                                  // clique duplo: a lista já andou e o botão debaixo é de outra RM
  const t=confTipo(c);if(!t){confAbre(i);return}
  const L=confLinhas(c.chave),volta=[];let msg='';
  const muda=(r,campo,v)=>{r._id=r._id||crypto.randomUUID();volta.push({id:r._id,campo,de:r[campo],para:v});r[campo]=v};
  // só as linhas da situação do conflito: canceladas, devolvidas e pré-reservas da mesma RM ficam como estão
  if(t=='dev'){L.filter(r=>r.s=='ALUGADO').forEach(r=>muda(r,'s','DEVOLVIDO'));msg='RM '+c.rm+' marcada DEVOLVIDO'}
  else if(t=='alu'){L.filter(r=>r.s=='RESERVADO').forEach(r=>muda(r,'s','ALUGADO'));msg='RM '+c.rm+' marcada ALUGADO'}
  else if(t=='nom'){const n=sugerirNome(c.eq);L.filter(r=>r.eq==c.eq&&!isExt(r)&&r.s!='CANCELADO'&&r.s!='DEVOLVIDO').forEach(r=>muda(r,'eq',n));msg='Nome trocado para '+n}
  else{const vi=new Set();L.filter(r=>r.eq==c.eq&&r.s!='CANCELADO'&&r.s!='DEVOLVIDO').forEach(r=>{const k=chaveLinha(r);if(!vi.has(k)){vi.add(k);return}
      r._id=r._id||crypto.randomUUID();const p=S.res.indexOf(r);volta.push({id:r._id,linha:{...r},pos:p});S.res.splice(p,1)});msg='Linha repetida removida'}
  if(!volta.length){say('Nada a mudar');return}
  ev('Reservas','Conflito resolvido: '+msg+' (RM '+(c.rm||'—')+')');
  CFT=Date.now();CFU={volta,msg,chave:c.chave};save();render();confDesfazerMostra(msg)}
function confDesfazerMostra(msg){let b=$('#cfdesf');if(!b){b=document.createElement('div');b.id='cfdesf';b.className='cfdesf';b.setAttribute('role','status');document.body.appendChild(b)}
  b.innerHTML=`<span>${esc(msg)}</span><button class="btn s" onclick="confDesfazer()">Desfazer</button>`;b.hidden=false;
  clearTimeout(confDesfazerMostra.t);confDesfazerMostra.t=setTimeout(()=>{b.hidden=true;CFU=null},10000)}
// acha as linhas pelo id (uma atualização pode ter trocado os objetos) e só volta o que continua como o clique deixou
function confDesfazer(){const u=CFU;CFU=null;const b=$('#cfdesf');if(b)b.hidden=true;if(!u)return;let n=0;
  [...u.volta].reverse().forEach(v=>{const r=S.res.find(x=>x._id==v.id);
    if(v.campo){if(r&&r[v.campo]==v.para){r[v.campo]=v.de;n++}}
    else if(r)n++;                                                // o banco recusou apagar: a linha já voltou
    else if(S.res.some(x=>rk(x)==u.chave)){S.res.splice(Math.min(v.pos,S.res.length),0,{...v.linha});n++}});
  if(n){ev('Reservas','Desfeito: '+u.msg);save();render()}
  say(n==u.volta.length?'Desfeito':n?'Desfeito em parte: a reserva mudou nesse meio tempo. Confira':'Não deu para desfazer: a reserva mudou nesse meio tempo')}
function confAbre(i){const c=CFL[i];if(!c)return;
  if(['acima','cadastro'].includes(c.k)&&c.eq&&EQ.some(e=>e.n==c.eq)){eqDlg(EQ.findIndex(e=>e.n==c.eq));return}
  if(c.exId){openEx(c.exId);return}
  const r=RESA().find(z=>rk(z)==c.chave);if(!r){say('Reserva não encontrada');return}
  resAbrir(r)}
function resAbrir(r){RF=resAbaDe(r);resLimpa();go('res');RGL=resGroups();const g=RGL.findIndex(G=>G.k==rk(r));
  if(g<0){say('Reserva não encontrada');return}resOpen(g)}
const _vEqC=V.eq;V.eq=function(){const h=_vEqC();const n=conflitos().filter(c=>c.nivel!='aviso').length,AP=acPend(acTodosL()),na=AP.length,nt=tpPend().length;if(EQA=='tp'&&!canCad())EQA='mod';
  const tabs=`<div class="tabs"><button class="${EQA=='mod'?'on':''}" onclick="eqAba('mod')">Modelos</button><button class="${EQA=='conf'?'on':''}" onclick="eqAba('conf')">Conflitos (${n})</button><button class="${EQA=='ac'?'on':''}" onclick="eqAba('ac')">Acessórios${na?` (${na})`:''}</button>${canCad()&&(nt||EQA=='tp')?`<button class="${EQA=='tp'?'on':''}" onclick="eqAba('tp')">Tipos${nt?` (${nt})`:''}</button>`:''}</div>`;
  const i=h.indexOf('<div class="f">');if(i<0)return h;
  return h.slice(0,i)+tabs+(EQA=='conf'?confHtml():EQA=='ac'?acHtml():EQA=='tp'?tpHtml():acAviso(AP.filter(a=>a.sit!='sem').length)+h.slice(i))};
/* ===== acessórios em Equipamentos (2026-12-18): quantidade de cada um comparada com o jogo completo de quem usa ===== */
let ACF='acertar',ACQ='',ACU=null;const ACM=new Set(),ACL=50;   // filtro, busca, desfazer, marcados; até 50 por vez
const acTodosL=()=>acessorios(EQ,kitOf,n=>foraDoEstoque(S,n)),acPend=L=>L.filter(a=>a.sit!='ok');
const acUm=n=>acTodosL().find(a=>a.n==n);
const acAviso=n=>n&&canCad()?`<div class="card acav" role="status"><span><b>${n} acessório${n==1?'':'s'} com quantidade defasada.</b> O estoque tem menos do que os equipamentos precisam.</span><button class="btn s p" onclick="acFil('acertar');eqAba('ac')">Ver e acertar</button></div>`:'';
function acFil(k){ACF=k;ACM.clear();if(view=='eq'&&EQA=='ac')render()}
function acBusca(v){ACQ=v;ACM.clear();acPinta()}
function acPinta(){const e=$('#acl');if(e)e.innerHTML=acLista()}
const acPassa=(a,k)=>k=='comp'?a.usos.length>1:a.sit==k;
const acVe=()=>{const q=ACQ.trim();return acTodosL().filter(a=>acPassa(a,ACF)&&(!q||smart(q,a.n+' '+a.usos.map(u=>u.eq).join(' '))))};
function acHtml(){const T=acTodosL(),F=[...TIPOS_AC.slice(0,3),{k:'comp',t:'Usados em mais de um'},TIPOS_AC[3],{k:'semkit',t:'Equipamentos sem kit'}];
  return `<div class="acn">${F.map(f=>{const n=f.k=='semkit'?semKit().length:T.filter(a=>acPassa(a,f.k)).length;return `<button class="${ACF==f.k?'on':''}" aria-pressed="${ACF==f.k}" onclick="acFil(${jsv(f.k)})"><b class="${n&&['acertar','falta','sem'].includes(f.k)?'ruim':''}">${n}</b>${f.t}</button>`}).join('')}</div>
  <div class="f"><input id="acq" type="search" aria-label="Buscar acessório" placeholder="Buscar acessório ou equipamento que usa" value="${esc(ACQ)}" oninput="acBusca(this.value)"></div><div class="card" id="acl">${acLista()}</div>`}
function acLista(){if(ACF=='semkit')return skLista();const L=acVe(),V=L.slice(0,ACL),lote=ACF=='acertar'&&canCad()&&V.length,f=[...TIPOS_AC,{k:'comp',t:'Usados em mais de um'}].find(x=>x.k==ACF);
  return `<div class="ach"><h3>${f.t} <span class="sub">(${L.length})</span></h3>${lote?`<div class="steps"><button class="btn s" onclick="acTodos()">${V.every(a=>ACM.has(a.n))?'Desmarcar todos':V.length<L.length?`Marcar estes ${V.length}`:'Marcar todos'}</button><button class="btn s p" onclick="acLote()">Aceitar jogo completo (${ACM.size})</button></div>`:''}</div>
  ${V.map(a=>acRow(a,lote)).join('')||`<div class="empty">${ACQ.trim()?'Nada encontrado nesta lista.':ACF=='ok'?'Nenhum acessório certo ainda.':'Nada pendente aqui.'}</div>`}${L.length>V.length?`<div class="sub acm">Mostrando ${V.length} de ${L.length}. Acerte estes e os próximos aparecem, ou use a busca.</div>`:''}`}
function acRow(a,lote){const i=EQ.findIndex(e=>e.n==a.n),b=(t,c,x='')=>`<button class="btn s${x}" onclick="${c}">${t}</button>`,j=jsv(a.n),sug=a.sit=='sem'?sugerirNome(a.n):'',
    chip=a.sit=='sem'?['bad','Não está em Equipamentos']:a.sit=='ok'?['ok',a.conferido?'Conferido':'Quantidade suficiente']:a.sit=='falta'?['bad','Conferido: faltam '+a.falta]:['wr','Defasado: faltam '+a.falta];
  const ac=!canCad()?'':a.sit=='sem'?(sug?b('Usar '+esc(sug),`acTroca(${j},${jsv(sug)})`,' p'):'')+b('Ligar a um equipamento',`acLigar(${j})`)+b('Cadastrar com '+a.precisa,`acCadastrar(${j})`)
    :a.sit=='ok'?b('Corrigir quantidade',`acContar(${j})`):a.sit=='falta'&&a.fora>=a.falta?b('Corrigir quantidade',`acContar(${j})`):a.sit=='falta'?b('Procurar '+(a.falta-a.fora),`acProcurar(${j})`,' p')+b('Corrigir quantidade',`acContar(${j})`):b('Jogo completo: '+a.precisa,`acUmOk(${j})`)+b('Contei outro número',`acContar(${j})`);
  return `<div class="acr">${lote?`<input type="checkbox" data-ac="${esc(a.n)}" aria-label="Marcar ${esc(a.n)}" ${ACM.has(a.n)?'checked':''} onchange="acMarca(this.dataset.ac,this.checked)">`:''}<div class="acx"><div class="act1"><b>${i<0?esc(a.n):`<button class="lk" onclick="eqDlg(${i})">${esc(a.n)}</button>`}</b>${a.usos.length>1?'<span class="chip n">Compartilhado</span>':''}<span class="acqt"><b>${a.tem==null?'—':a.tem}</b> de ${a.precisa}</span></div>
    <div class="acu">${a.usos.map(u=>`<span>${esc(u.eq)}: ${u.por>1?`${u.qtd} × ${u.por} = ${u.total}`:u.total}</span>`).join('')}</div><div class="steps"><span class="chip ${chip[0]}">${chip[1]}</span>${a.fora?`<button class="btn s" onclick="proDe(${j})">${a.fora} em busca ou compra: ver</button>`:''}${ac}</div></div></div>`}
function acMarca(n,on){on?ACM.add(n):ACM.delete(n);acPinta();const e=[...document.querySelectorAll('#acl [data-ac]')].find(x=>x.dataset.ac==n);if(e)e.focus({preventScroll:true})}
function acTodos(){const V=acVe().slice(0,ACL);V.every(a=>ACM.has(a.n))?ACM.clear():V.forEach(a=>ACM.add(a.n));acPinta()}
// só o que continua a acertar: a lista pode ter mudado em outro aparelho
const acMarcados=()=>acTodosL().filter(a=>ACM.has(a.n)&&a.sit=='acertar');
function acLote(){if(!canCad())return;const L=acMarcados();if(!L.length){say('Marque os acessórios que têm o jogo completo');return}
  dlg(`<h2>Aceitar ${L.length} acessório${L.length==1?'':'s'}?</h2><div class="sub">A quantidade no estoque passa a ser a do jogo completo. Aceite só o que existe de verdade.</div><div class="aclt">${L.map(a=>`<div class="row"><div class="m"><b>${esc(a.n)}</b></div><span>${a.tem} → <b>${a.precisa}</b></span></div>`).join('')}</div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="acLoteOk()">Aceitar</button></div>`)}
function acLoteOk(){const L=acMarcados();close_();ACM.clear();acGrava(L.map(a=>({n:a.n,q:a.precisa})))}
function acUmOk(n){const a=acUm(n);if(a&&a.tem!=null)acGrava([{n,q:a.precisa}])}
function acGrava(L,x={}){if(!canCad())return;const T=new Map(acTodosL().map(a=>[a.n,a])),volta=[];
  L.forEach(({n,q})=>{const e=EQ.find(x=>x.n==n),a=T.get(n);if(!e||!a)return;volta.push({n,de:e.q,ac:e.ac,para:q});
    if(x.txt)ev(n,x.txt);else if(e.q!=q)ev(n,'Quantidade do acessório: '+e.q+' → '+q+(q==a.precisa?' (jogo completo)':' (contada)'));e.q=q;e.ac={nec:a.precisa,ts:Date.now(),by:me()}});
  if(!volta.length)return;volta.fk=x.fk;save();render();ACU=volta;
  let b=$('#acdesf');if(!b){b=document.createElement('div');b.id='acdesf';b.className='cfdesf';b.setAttribute('role','status');document.body.appendChild(b)}
  b.innerHTML=`<span>${x.msg||(volta.length==1?'Quantidade acertada':volta.length+' quantidades acertadas')}</span><button class="btn s" onclick="acDesfaz()">Desfazer</button>`;b.hidden=false;clearTimeout(acGrava.t);acGrava.t=setTimeout(()=>{b.hidden=true;ACU=null},10000)}
function acDesfaz(){const u=ACU;ACU=null;const b=$('#acdesf');if(b)b.hidden=true;if(!u||!canCad())return;let k=0;
  u.forEach(v=>{const e=EQ.find(x=>x.n==v.n);if(!e||e.q!=v.para)return;k++;if(v.de!=v.para)ev(v.n,'Quantidade do acessório desfeita: '+v.para+' → '+v.de);e.q=v.de;if(v.ac)e.ac=v.ac;else delete e.ac});
  if(k&&u.fk)u.fk.forEach(a=>{const f=S.fk.find(z=>z.id==a.id);if(!f)return;if(a.novo){if(sitBusca(f,S.po)=='procurando'){f.open=false;f.des=true}}else{f.q=a.q;f.open=true;delete f.ok;delete f.okBy}});
  if(k){save();render()}say(k==u.length?'Desfeito':'Desfeito em parte: a quantidade mudou nesse meio tempo. Confira')}
function acContar(n){const a=acUm(n);if(!a||!canCad())return;
  dlg(`<h2>${esc(n)}</h2><div class="sub">O jogo completo pede ${a.precisa}. Quantos você contou de verdade?</div><label for="ac_q">Quantidade contada</label><input id="ac_q" type="number" min="0" step="1" value="${a.tem}" onkeydown="if(event.key=='Enter')acContarOk(${jsv(n)})"><div class="sub">Se contar menos, a diferença abre um alerta para a equipe procurar.</div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="acContarOk(${jsv(n)})">Salvar contagem</button></div>`);const i=$('#ac_q');i.focus();i.select()}
function acContarOk(n){const q=eqQtdOk($('#ac_q').value);if(q==null){say('Informe a quantidade: um número inteiro, zero ou mais');return}acContagem(n,q)}
function acProcurar(n){const a=acUm(n);if(a&&a.tem!=null)acContagem(n,a.tem)}
// contou menos que o jogo completo: o cadastro guarda o jogo completo e a diferença fica em busca
function acContagem(n,cont){const a=acUm(n);if(!a||a.tem==null||!canCad())return;
  const A=S.fk.filter(f=>f.name==n&&emBusca(f,S.po)),P0=A.filter(f=>sitBusca(f,S.po)=='procurando').sort((x,y)=>(y.idx=='est')-(x.idx=='est')),soma=L=>L.reduce((t,f)=>t+(+f.q||1),0),
    r=contagem(cont,a.precisa,soma(A)-soma(P0)),fk=P0.map(f=>({id:f.id,q:f.q}));
  if(isMode(n)&&r.q<units(n).length){say('Este equipamento tem '+units(n).length+' unidades cadastradas');return}
  let d=r.buscar-soma(P0);for(const f of P0){if(d>=0)break;const k=Math.min(f.q,-d);d+=k;if(k==f.q){f.open=false;f.ok=Date.now();f.okBy=me()}else f.q-=k}
  if(d>0){fk.push({id:proNovo({eq:(a.usos[0]||{eq:n}).eq,idx:'est',name:n,q:d}),novo:true});proAvisa(d+'× '+n+' · falta na contagem do estoque',['Estoque','Expedição','Manutenção'])}
  close_();acGrava([{n,q:r.q}],{fk,txt:'Contagem do acessório: '+cont+' de '+a.precisa,msg:d>0?`Contagem salva. ${d} para procurar`:'Contagem salva'})}
// troca o nome da peça em todos os kits que a usam
function acKits(de,para){EQ.forEach(e=>{const k=kitOf(e.n);if(k&&k.some(x=>x[0]==de)){S.kitx[e.n]=k.map(x=>[x[0]==de?para:x[0],x[1]]);ev(e.n,'Acessório do kit: '+de+' → '+para)}});S.fk.forEach(f=>{if(f.name==de)f.name=para});kitNomeRM(de,para)}
function acTroca(de,para){if(!canCad()||!EQ.some(e=>e.n==para))return;acKits(de,para);close_();save();render();say('Acessório ligado a '+para)}
function acLigar(n){if(!canCad())return;dlg(`<h2>Ligar a um equipamento</h2><div class="sub">${esc(n)} está no kit, mas não existe em Equipamentos com este nome. Escolha o certo: o kit passa a usar o nome dele.</div><div class="ep"><input id="ac_l" autocomplete="off" aria-label="Procurar em Equipamentos" placeholder="Procurar em Equipamentos…"></div><div class="act"><button class="btn" onclick="close_()">Voltar</button></div>`);
  epAttach($('#ac_l'),eqOpts,o=>acTroca(n,o.v))}
function acCadastrar(n){const a=acUm(n);if(!a||a.tem!=null||!canCad())return;const l=eqNomeLimpo(n),r=eqRepetido(l,-1);if(r){acTroca(n,r.n);return}
  EQ.push({n:l,p:'',t:'Sem tipo',q:a.precisa,ft:false,ac:{nec:a.precisa,ts:Date.now(),by:me()}});if(l!=n)acKits(n,l);ev(l,'Equipamento criado a partir do kit, com '+a.precisa);save();render();say('Cadastrado em Equipamentos com '+a.precisa)}
// dentro do equipamento: o próprio está defasado, ou os acessórios dele estão
function acNota(n){const T=acTodosL(),a=T.find(x=>x.n==n),M=acPend(T).filter(x=>x.usos.some(u=>u.eq==n)),L=[];
  if(a&&a.sit!='ok')L.push(`Quantidade ${a.sit=='falta'?'conferida abaixo do necessário':'defasada'}: ${a.tem} de ${a.precisa}, usado em ${a.usos.length} equipamento${a.usos.length==1?'':'s'}.`);
  if(M.length)L.push(`${M.length} acessório${M.length==1?' deste equipamento precisa':'s deste equipamento precisam'} de acerto na quantidade ou no cadastro.`);
  return L.length?`<div class="acnt" role="status"><span>${L.join(' ')}</span><button class="btn s" onclick="acDoEq(${jsv(n)},${jsv(a&&a.sit!='ok'?a.sit:M[0].sit)})">Ver</button></div>`:''}
function acDoEq(n,k){close_();ACF=k;ACQ=n;ACM.clear();EQA='ac';go('eq')}
const _eqDlgA=eqDlg;eqDlg=function(i){const x=_eqDlgA(i),e=EQ[i];if(!e)return x;const h=acNota(e.n),s=h&&document.querySelector('#dlg h2+.sub');if(s)s.insertAdjacentHTML('afterend',h);return x};
/* ===== acessório não encontrado: alerta, procurar e, em último caso, comprar (2026-12-18) =====
   O alerta é a própria falta conhecida (S.fk). A quantidade cadastrada não muda: o alerta aberto é que desconta. */
const proN=()=>S.fk.filter(f=>sitBusca(f,S.po)=='procurando').length;
function proNovo(o){const id='FK'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);S.fk.push(Object.assign({id,rm:'',by:me(),ts:Date.now(),open:true},o));return id}
function proAvisa(t,ch){ch.forEach(c=>postSys(c,'Procurar acessório: '+t))}
const lnFalta=o=>!!o&&o.m=='Faltante'&&(o.st=='canc'||o.st=='qtd');
// quantos a conferência espera nesta linha
function lnPrev(x,t,idx,k){const L=getL(t,idx,k);if(L&&L.q0!=null)return L.q0;const p=k=='s'&&getL(t,idx,'p');return p&&p.st=='qtd'?p.q:accQ(x,t,idx)}
const proKeys=(x,t,idx,k,L)=>[lnKey(x,t,idx,k)].concat(L&&L.from&&L.from!=k?[lnKey(x,t,idx,L.from)]:[]);
// separação e saída: o alerta acompanha a linha. No retorno quem abre é o registro do retorno.
const _lnApplyP=lnApply;lnApply=function(x,t,idx,k,o){const prev=getL(t,idx,k);
  if(idx!='m'&&k!='r'){if(o&&o.st=='qtd'&&!o.m&&lnFalta(prev)&&prev.st=='qtd'&&o.q<o.q0)o.m='Faltante';
    if(lnFalta(o)||lnFalta(prev))proLinha(x,t,idx,k,prev,o)}
  return _lnApplyP(x,t,idx,k,o)};
function proLinha(x,t,idx,k,prev,o){const a=(kitOf(t.eq,t)||[])[+idx];if(!a)return;const ks=proKeys(x,t,idx,k,prev),A=S.fk.filter(f=>emBusca(f,S.po)),meu=A.find(f=>ks.includes(f.lk));
  if(meu&&sitBusca(meu,S.po)=='compra')return;                        // já virou pedido: quem decide é Compras
  // a mesma peça já procurada (retorno anterior ou contagem) não conta duas vezes
  const outros=A.filter(f=>f!=meu&&f.name==a[0]&&(f.eq==t.eq||f.idx=='est')).reduce((s,f)=>s+(+f.q||1),0),
    falta=!lnFalta(o)?0:o.st=='qtd'?o.q0-o.q:lnPrev(x,t,idx,k),q=Math.max(0,falta-outros);
  if(meu){if(q)meu.q=q;else{meu.open=false;meu.des=true;meu.ok=Date.now();meu.okBy=me()}return}
  if(!q)return;
  proNovo({eq:t.eq,idx:String(idx),name:a[0],q,rm:x.rm,job:x.job||'',lk:lnKey(x,t,idx,k)});
  const l0=LNK5;LNK5=lnKey(x,t,idx,k);try{proAvisa(q+'× '+a[0]+' · RM '+x.rm,o.st=='qtd'?['Estoque','Expedição','Manutenção']:['Expedição','Manutenção'])}finally{LNK5=l0}}
let lnNao=function(tid,idx){const c=lnCtx(tid,idx);if(!c.t||!lnEdit(c.x))return;const q=lnPrev(c.x,c.t,idx,c.k);if(q<=1){lnCancGo(tid,idx,'Faltante');return}
  dlg(`<h2>Não encontrei</h2><div class="sub">${esc(kitOf(c.t.eq,c.t)[+idx][0])} · a conferência pede ${q}</div><label for="lnf">Quantos faltam?</label><input id="lnf" type="number" min="1" max="${q}" step="1" value="1" onkeydown="if(event.key=='Enter')lnNaoGo(${jsv(tid)},${jsv(idx)})"><div class="sub">A equipe recebe um alerta para procurar. O equipamento continua na RM e pode sair.</div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="lnNaoGo(${jsv(tid)},${jsv(idx)})">Avisar a equipe</button></div>`);const i=$('#lnf');i.focus();i.select()};
lnNao=lnGuard(lnNao);
function lnNaoGo(tid,idx){const c=lnCtx(tid,idx),n=eqQtdOk($('#lnf').value),q=lnPrev(c.x,c.t,idx,c.k);if(!lnEdit(c.x))return;if(!n||n>q){say('Informe de 1 a '+q);return}
  if(n==q){lnCancGo(tid,idx,'Faltante');return}
  lnApply(c.x,c.t,idx,c.k,{st:'qtd',q0:q,q:q-n,m:'Faltante',by:me(),ts:Date.now()});close_();say(n+' não encontrado'+(n>1?'s':''))}
const _lnRowP=lnRow;lnRow=function(x,t,idx,k,ed){let h=_lnRowP(x,t,idx,k,ed);if(idx=='m')return h;const L=getL(t,idx,k);
  if(!lnFalta(L))return h.includes('class="b-conf')?h.replace('<div class="lb">',()=>`<div class="lb"><button class="btn s" onclick="lnNao(${jsv(t.id)},${jsv(idx)})">Não encontrei</button>`):h;
  const f=S.fk.find(f=>proKeys(x,t,idx,k,L).includes(f.lk)),s=f&&sitBusca(f,S.po),
    m=(L.st=='qtd'?(L.q0-L.q)+' não encontrado'+(L.q0-L.q>1?'s':'')+'. ':'')+(s=='encontrado'?'Encontrado por '+(f.okBy||'alguém da equipe')+'. Se vai junto, toque em Confirmado.':s=='reposto'?'Reposto por compra. Se vai junto, toque em Confirmado.':s=='compra'?'Compra pedida.':s=='procurando'?'A equipe foi avisada para procurar.':'');
  return m?h.replace(/<div class="lh">[\s\S]*?<\/div>/,z=>z+`<div class="sub${['encontrado','reposto'].includes(s)?' prok':''}">${esc(m)}</div>`):h};
/* tela Procurar */
let PROT='a';const PRON={procurando:['bad','Procurando'],compra:['wr','Compra pedida'],encontrado:['ok','Encontrado'],reposto:['ok','Reposto'],desfeito:['n','Desfeito']};
function proDe(n){close_();PROT='a';SQ.pro=n;go('pro')}
V.pro=function(){const U0=new Map(acTodosL().map(a=>[a.n,a.usos])),q=SQ.pro,A=S.fk.map(f=>({f,s:sitBusca(f,S.po)})),ab=A.filter(x=>['procurando','compra'].includes(x.s)),
    L=(PROT=='a'?ab.sort((a,b)=>(a.s=='compra')-(b.s=='compra')||a.f.ts-b.f.ts):A.filter(x=>!ab.includes(x)).sort((a,b)=>(b.f.ok||b.f.ts)-(a.f.ok||a.f.ts)).slice(0,40)).filter(({f})=>!q||smart(q,f.name+' '+f.eq+' '+(f.rm||'')+' '+(f.job||'')));
  return mtTabs()+`<div class="hd"><div><h1>Acessórios para procurar</h1><div class="sub">O que não foi encontrado na conferência, no retorno ou na contagem</div></div></div>
  <div class="tabs"><button class="${PROT=='a'?'on':''}" onclick="PROT='a';render()">Em aberto (${ab.length})</button><button class="${PROT=='e'?'on':''}" onclick="PROT='e';render()">Resolvidos</button></div>
  ${sbox('pro','Buscar acessório, equipamento ou RM',"render();sfocus('pro')")}
  ${L.map(({f,s})=>proCard(f,s,U0.get(f.name)||[])).join('')||`<div class="card"><div class="empty">${q?'Nada encontrado nesta busca.':PROT=='a'?'Nenhum acessório perdido. Quando alguém tocar em Não encontrei, ele aparece aqui.':'Nada resolvido ainda.'}</div></div>`}`};
function proCard(f,s,usos){const [c,t]=PRON[s],ab=s=='procurando'||s=='compra',o=ondeOlhar(f,usos,S),j=jsv(f.id),p=f.po&&S.po.find(x=>x.id==f.po);
  const de=f.idx=='est'?'Falta na contagem do estoque':f.lk?'Não encontrado na conferência':'Não voltou no retorno';
  const passo=(n,k)=>`<span class="${k}">${n}</span>`;
  return `<div class="card pro ${c}" data-pro="${esc(f.name)}"><div class="prh"><div><h3>${f.q}× ${esc(f.name)}</h3><div class="sub">${de}${f.rm?' · RM '+esc(f.rm):''}${f.job?' · '+esc(f.job):''} · ${esc(f.by||'')} · ${hm(f.ts)}</div></div><span class="chip ${c}">${t}</span></div>
  ${s=='desfeito'?'':`<div class="prs">${passo('Não encontrado','f')}${passo(s=='encontrado'?'Encontrado':'Procurar',s=='procurando'?'a':'f')}${passo(s=='encontrado'?'De volta ao estoque':s=='reposto'?'Reposto':'Repor, em último caso',s=='compra'?'a':ab?'':'f')}</div>`}
  ${s=='procurando'?`<div class="sub">Onde olhar: ${f.idx=='est'?`cases de ${esc([o.proprio].concat(o.outros).slice(0,4).join(', '))}`:`case de ${esc(o.proprio)}${o.outros.length?`, cases de ${esc(o.outros.slice(0,4).join(', '))}`:''}`}${o.rm?` e a última RM em que saiu (${esc(o.rm)})`:''}.</div>`:''}
  ${p&&s!='procurando'?`<div class="sub">Pedido em Compras: ${esc(p.st)}${p.by?' · pedido por '+esc(p.by):''}</div>`:''}${p&&p.st=='Recusado'&&s=='procurando'?'<div class="sub">O pedido de compra foi recusado. Continue procurando ou peça de novo.</div>':''}
  ${s=='encontrado'&&f.okBy?`<div class="sub">Encontrado por ${esc(f.okBy)} · ${hm(f.ok)}</div>`:''}
  ${ab&&pedPode()?`<div class="steps"><button class="btn s p" onclick="proAchei(${j})">Encontrei</button>${s=='compra'?`<button class="btn s" onclick="poDet(${jsv(f.po)})">Ver o pedido</button>`:canCad()?`<button class="btn s" onclick="proCompra(${j})">Não achamos: pedir compra</button>`:'<span class="sub">Se não achar, o Estoque ou a Gestão pede a compra.</span>'}</div>`:''}</div>`}
const proAb=id=>{const f=S.fk.find(x=>x.id==id);if(f&&emBusca(f,S.po))return f;say('Este alerta já foi resolvido');close_();render();return null};
function proAchei(id){if(!pedPode()){say('Seu setor só consulta');return}const f=proAb(id);if(!f)return;if(f.q<=1){proAcheiOk(id,1);return}
  dlg(`<h2>Encontrei</h2><div class="sub">${esc(f.name)} · ${f.q} em busca</div><label for="pa_q">Quantos você encontrou?</label><input id="pa_q" type="number" min="1" max="${f.q}" step="1" value="${f.q}"><div class="sub">Os que faltarem continuam no alerta.</div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="proAcheiOk(${jsv(id)},eqQtdOk($('#pa_q').value))">Salvar</button></div>`);const i=$('#pa_q');i.focus();i.select()}
function proAcheiOk(id,n){if(!pedPode())return;const f=proAb(id);if(!f)return;const tot=Math.max(1,+f.q||1);if(!n||n>tot){say('Informe de 1 a '+tot);return}
  const compra=sitBusca(f,S.po)=='compra'?f.po:null;
  if(n<tot)f.q=tot-n;else{f.open=false;f.ok=Date.now();f.okBy=me()}
  ev(f.eq,'Acessório encontrado: '+n+'× '+f.name+(f.rm?' · RM '+f.rm:''));if(f.rm)postSys('Expedição','Acessório encontrado: '+n+'× '+f.name+' · RM '+f.rm);
  if(compra)postSys('Compras','Acessório encontrado: '+n+'× '+f.name+'. Confira se o pedido '+compra+' ainda é necessário');
  save();close_();render();say(n<tot?`${n} de volta ao estoque, ${f.q} em busca`:'De volta ao estoque')}
function proCompra(id){if(!canCad()){say('Só o Estoque ou a Gestão pede a compra');return}const f=proAb(id);if(!f)return;
  dlg(`<h2>Pedir compra</h2><div class="sub">${f.q}× ${esc(f.name)} · para ${esc(f.eq)}</div><label for="pc_u">Urgência</label><select id="pc_u">${UR.map(u=>`<option ${u=='Normal'?'selected':''}>${u}</option>`).join('')}</select><label for="pc_d">Descrição</label><textarea id="pc_d">${esc('Repor acessório não encontrado'+(f.rm?' · RM '+f.rm:''))}</textarea><div class="sub">O pedido entra em Compras. Quando for recebido, o acessório volta a contar no estoque sozinho.</div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="proCompraOk(${jsv(id)})">Pedir compra</button></div>`)}
function proCompraOk(id){if(!canCad())return;const f=proAb(id);if(!f)return;if(sitBusca(f,S.po)=='compra'){say('A compra já foi pedida');close_();render();return}
  const u=$('#pc_u').value,p='PO-'+Date.now().toString(36)+Math.random().toString(36).slice(2,4);
  S.po.unshift({id:p,eq:f.eq,piece:f.name,qty:f.q,urg:u,desc:$('#pc_d').value.trim(),st:'Solicitado',mot:'',val:'',by:me(),hist:[{ts:Date.now(),st:'Solicitado',by:me()}]});f.po=p;
  ev(f.eq,'Pedido de compra: '+f.name);postSys('Compras','Novo pedido: '+f.name+' ×'+f.q+' · '+f.eq+' · acessório não encontrado'+(['Alta','Urgente','Crítica'].includes(u)?' · '+u.toUpperCase():''));save();close_();render();say('Compra pedida')}
// aviso para quem procura
const _renderPr=render;render=function(){_renderPr();const old=document.getElementById('proBan');if(old)old.remove();if(!U||!pedPode()||!allow('mt')||!['dash','exp','mt'].includes(view))return;
  const n=proN(),v=$('#v');if(n&&v)v.insertAdjacentHTML('afterbegin',`<div id="proBan" class="card acav" role="status"><span><b>${n} alerta${n==1?'':'s'} de acessório não encontrado.</b> Ajude a procurar.</span><button class="btn s p" onclick="SQ.pro='';PROT='a';go('pro')">Ver</button></div>`)};
HCTX.pro='procurar';HVN.pro='nos Acessórios para procurar';
HELP.push({id:'procurar',t:'Acessório não encontrado: procurar ou comprar',k:'acessorio nao encontrei perdido sumiu faltando procurar encontrei alerta comprar repor compra conferencia contagem',a:'Na conferência, abra os <b>Acessórios</b> do equipamento e toque em <b>Não encontrei</b>. A equipe é avisada, o equipamento continua na RM e o acessório deixa de contar como disponível. Em <b>Manutenção → Procurar</b> estão todos os alertas e onde olhar. Qualquer pessoa da equipe pode tocar em <b>Encontrei</b>. Em último caso, o Estoque ou a Gestão toca em <b>Não achamos: pedir compra</b>; quando a compra é recebida, o alerta se encerra sozinho. Uma contagem menor em <b>Equipamentos → Acessórios</b> também abre alerta.'});
/* ===== acessórios saem junto com o equipamento: mostra o que vai e o que falta; nunca trava ===== */
let JUNA=false;   // lista inteira aberta
function juntoHtml(its,a,b,de,pg){its=its.filter(x=>x[1]>0&&EQ.some(e=>e.n==x[0]));if(!its.length||!a||!b||b<a)return '';
  const o={falta:0,ok:1,nao:2},L=saemJunto(its,a,b).sort((x,y)=>o[x.sit]-o[y.sit]||x.n.localeCompare(y.n,'pt'));if(!L.length)return '';
  const c=k=>L.filter(x=>x.sit==k).length,f=c('falta'),n=c('nao'),chip={falta:x=>['bad','Falta '+x.falta],ok:()=>['ok','Disponível'],nao:()=>['n','Ainda não desconta']};
  return `<div class="jun${JUNA?' tudo':''}"><h4>Saem junto (${L.length})</h4>${f?`<div class="junf" role="status">${f==1?'Falta 1 acessório':`Faltam ${f} acessórios`} para estas datas. É só um aviso: dá para continuar.</div>`:''}
  ${L.map(x=>{const[k,t]=chip[x.sit](x);return `<div class="junl"><div><b>${x.q}× ${esc(x.n)}</b><div class="sub">${x.sit=='nao'?(x.total==null?'Não está em Equipamentos':'Quantidade ainda não conferida no estoque'):`${Math.max(0,x.livre-x.q)} livres depois ${de}, de ${x.total}`}</div></div><span class="chip ${k}">${t}</span></div>`}).join('')}
  ${L.length>6?`<button class="btn s" aria-expanded="${JUNA}" onclick="juntoTudo(this)">${JUNA?'Mostrar menos':`Ver todos (${L.length})`}</button>`:''}${n&&pg&&canCad()?'<button class="btn s" onclick="juntoAcertar()">Acertar as quantidades</button>':''}</div>`}
function juntoTudo(b){JUNA=!JUNA;const j=b.closest('.jun');j.classList.toggle('tudo',JUNA);b.setAttribute('aria-expanded',JUNA);b.textContent=JUNA?'Mostrar menos':`Ver todos (${j.querySelectorAll('.junl').length})`}
function juntoAcertar(){go('eq');acFil('acertar');eqAba('ac')}
function rfJunto(){if(!RN||['DEVOLVIDO','CANCELADO'].includes(RN.s)||!RN.c||!RN.d)return '';return tmpOut(()=>juntoHtml(RN.l.filter(x=>x.o=='PRÓPRIO').map(x=>[x.eq,x.q]),RN.c,RN.d,'desta reserva'))}
function avJunto(){return juntoHtml([...AVS],...avPer(),'deste pedido')}
function pedJunto(){const av=pedAv(),[a,b]=av?avPer():[PI.a,PI.b];return juntoHtml([...PI.L.filter(pedNosso).map(l=>[l.eq,l.q]),...(av?AVS:[])],a,b,'deste pedido')}
// antes da saída, sem contar a própria RM (nem a reserva dela)
function exJunto(x){if(!ANTES_SAIDA.includes(x.phase)||!x.sp)return '';const ex=S.ex,res=S.res;S.ex=ex.filter(y=>y!==x);if(x.rk)S.res=res.filter(r=>rk(r)!=x.rk);const tira=x.rk&&!S.rx.includes(x.rk);if(tira)S.rx.push(x.rk);
  try{const h=juntoHtml(x.items.filter(t=>!t.ext&&!cancS(t)&&!retirado(t)).map(t=>[t.eq,t.qty,t]),x.sp,x.rp||x.sp,'desta RM',1);return h&&`<div class="card">${h}</div>`}finally{S.ex=ex;S.res=res;if(tira)S.rx.splice(S.rx.indexOf(x.rk),1)}}
HELP.push({id:'junto',t:'Acessórios que saem junto com o equipamento',k:'acessorio acessorios saem junto desconta descontar reserva orcamento disponibilidade kit falta livre ainda nao desconta',a:'Ao reservar um equipamento, os acessórios do kit dele ficam reservados junto, nas mesmas datas. O quadro <b>Saem junto</b> aparece na Disponibilidade, no Orçamento, na Reserva e na Expedição. <b>Falta</b> avisa que o acessório não dá para as datas, mas não impede de continuar. <b>Ainda não desconta</b> quer dizer que a quantidade dele no estoque ainda não foi conferida: acerte em <b>Equipamentos → Acessórios</b> e ele passa a descontar sozinho.'});
HELP.push({id:'acessorios',t:'Acertar a quantidade dos acessórios',k:'acessorio acessorios kit jogo completo quantidade defasada estoque falta compartilhado peca contar acertar alerta',a:'Em <b>Equipamentos → Acessórios</b> o sistema compara o que o estoque tem com o que os equipamentos precisam: cada equipamento com o seu jogo completo. Acessório usado em vários soma todos. Marque os que estão completos e toque em <b>Aceitar jogo completo</b>, ou use <b>Contei outro número</b> quando a contagem for diferente. Só Gestão e Estoque corrigem; quem errar tem 10 segundos para <b>Desfazer</b>.'});
const _eqRowsC=eqRows;eqRows=function(){const h=_eqRowsC(),C=conflitos().filter(c=>c.nivel!='aviso'),tem=new Set();C.forEach(c=>{if(c.eq)tem.add(c.eq);(c.eqs||[]).forEach(e=>tem.add(e))});
  if(!tem.size)return h;const box=document.createElement('div');box.innerHTML=h;
  box.querySelectorAll('.row.c[onclick^="eqDlg("]').forEach(r=>{const m=/eqDlg\((\d+)\)/.exec(r.getAttribute('onclick')),e=m&&EQ[+m[1]];
    if(e&&tem.has(e.n)){const ch=r.querySelector(':scope > .chip');const s=document.createElement('span');s.className='chip bad cfx';s.title='Tem conflito';s.textContent='!';(ch?r.insertBefore(s,ch):r.appendChild(s))}});
  return box.innerHTML};
const _eqDlgC=eqDlg;eqDlg=function(i){const r=_eqDlgC(i),e=EQ[i];if(!e)return r;const C=conflitosDoEquip(e.n);if(!C.length)return r;
  const st_=document.querySelector('#dlg .steps');if(st_){const d=document.createElement('div');d.className='sub cfl';d.textContent='Conflito: '+C[0].motivo+(C.length>1?' (+'+(C.length-1)+')':'');st_.after(d)}return r};
/* ===== RM encerrada com pendência: Encerrado verde com anel vermelho pulsando; mouse, toque ou teclado mostra a prévia (2026-12-17) ===== */
function pendPrevHtml(x){const L=pendRM(x),n=L.length;
  return `<b class="pvt">${n} pendência${n>1?'s':''} no retorno</b>`+L.slice(0,4).map(b=>`<div class="pvi"><b>${b.qty>1?esc(b.qty)+'× ':''}${nm(b.eq)}</b><span>${esc(String(b.desc||'Sem descrição').replace(' · RM '+x.rm,''))}</span><small>${esc(faseBO(b,S))}${b.by?' · '+esc(b.by):''}${b.ts?' · '+hm(b.ts):''}</small></div>`).join('')+(n>4?`<small>e mais ${n-4}: abra a RM para ver todas</small>`:'')}
// motivo do cancelamento da reserva, para a etiqueta e a faixa "Cancelada"
function cancAttr(k,s){if(s!='CANCELADO'||exByKey(k))return '';const r=RESA().find(r=>rk(r)==k&&r.mot);return ` data-canc="${esc(r?r.mot:'')}"`}
const cancPrevHtml=m=>`<b class="pvt">Motivo do cancelamento</b><div class="pvi"><span>${esc(m||'Não informado')}</span></div>`;
function pendFecha(){const d=$('#pdv');if(d)d.hidden=true}
function pendMostra(e){const cn=e.dataset.canc!=null,x=cn?null:EX(e.dataset.pend);if(!cn&&(!x||!pendRM(x).length))return;
  let d=$('#pdv');if(!d){d=document.createElement('div');d.id='pdv';d.setAttribute('role','status')}
  (e.closest('dialog')||document.body).append(d);   // janela aberta fica acima de tudo: a prévia precisa estar dentro dela
  d.innerHTML=cn?cancPrevHtml(e.dataset.canc):pendPrevHtml(x);d.hidden=false;
  const r=e.getBoundingClientRect(),w=d.offsetWidth,h=d.offsetHeight;
  d.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';
  d.style.top=(r.top-h-10>=8?r.top-h-10:Math.max(8,Math.min(innerHeight-h-8,r.bottom+10)))+'px'}
const pendAlvo=e=>e.target.closest&&e.target.closest('[data-pend],[data-canc]');
document.addEventListener('mouseover',e=>{const a=pendAlvo(e);a?pendMostra(a):pendFecha()});
document.addEventListener('focusin',e=>{const a=pendAlvo(e);a?pendMostra(a):pendFecha()});
document.addEventListener('click',e=>{const a=pendAlvo(e);a&&!a.closest('[onclick]')?pendMostra(a):pendFecha()});
document.addEventListener('keydown',e=>{if(e.key=='Escape')pendFecha();else if((e.key=='Enter'||e.key==' ')&&pendAlvo(e)){e.preventDefault();pendMostra(pendAlvo(e))}});
addEventListener('scroll',pendFecha,true);
const _renderPd=render;render=function(){pendFecha();_renderPd()};
{const h=HELP.find(e=>e.id=='exp');if(h){h.k+=' encerrado pendencia ocorrencia previa cores fase vermelho rosa azul laranja lilas amarelo verde pulsando trilha';h.a+=' As cinco fases aparecem na lista e dentro da RM: verde é fase concluída, pulsando é onde a RM está agora (rosa-choque separando, azul conferindo a saída, laranja alugado, lilás voltando, amarelo se voltou só uma parte, vermelho só com problema), cinza é o que falta. Com tudo verde, a RM está devolvida; se Devolvido pulsar em vermelho, ficou pendência: passe o mouse (ou toque) para ver quais. Em reserva cancelada, o mouse sobre Cancelada mostra o motivo. O status também tem cor própria: azul bem claro aguardando saída, rosa-choque em separação, azul forte na conferência de saída, laranja alugado, lilás retorno iniciado, amarelo retorno parcial, verde devolvido, vermelho atrasada ou com pendências.'}}
HELP.push({id:'conflitos',t:'Conflitos de reservas e estoque',k:'conflito conflitos estoque acima vencida devolucao atrasada saida nao registrada cadastro duplicada',a:'Em <b>Equipamentos → Conflitos</b> o sistema mostra, na hora, o que não bate entre reservas e estoque: reservado acima do estoque, devolução vencida (o sistema já conta como livre), saída não registrada, nome fora do cadastro, período suspeito, pré-reserva que estoura e linha duplicada. Toque na linha para abrir a reserva ou a ficha do equipamento. Na lista de modelos, o <b>!</b> vermelho marca quem tem conflito.'});
/* ===== importar pedido: arquivo ou texto → conferência → orçamento (2026-12-15) ===== */
// PI = pedido em andamento, só neste aparelho; nada é gravado antes de pedCriar
let PI=null,PIV=null;   // PI.em: 'orc' (Orçamentos) ou 'av' (Disponibilidade); PIV = pedido que volta se a nova importação for cancelada
const pedAv=()=>!!PI&&PI.em=='av',pedVista=()=>pedAv()?'av':'orc';
// na Disponibilidade, escolher o arquivo e ler acontecem numa janela; a conferência é a própria tela
function pedDesenha(){if(pedAv()&&PI.fase!='conferir'){if(view=='av')avpJanela()}else if(view==pedVista())render()}
const pedPend=()=>PI.L.filter(l=>!l.eq&&!l.como).length+PI.dv.length;
const PCAB=[['job','Filme / job'],['cli','Cliente'],['dirFoto','Dir. Fotografia'],['eletric','Eletricista'],['maquin','Maquinista']];
const pedPode=()=>!!U&&(U.admin||['Gestão','Locação','Comercial','Expedição','Estoque','Manutenção','Compras'].includes(U.f));   // = pode_operar no banco
function pedNovo(em='orc',ok){if(!pedPode())return;
  if(PI&&PI.fase=='conferir'&&PI.em!=em&&!ok){dlg(`<h2>Há um pedido aberto</h2><div class="sub">O pedido${PI.cab.job?' <b>'+esc(PI.cab.job)+'</b>':''} está em conferência em ${pedAv()?'Disponibilidade':'Orçamentos'}. Abrir outro descarta aquele.</div><div class="act"><button class="btn" onclick="close_();go('${pedVista()}')">Voltar para ele</button><button class="btn p" onclick="close_();pedNovo('${em}',1)">Abrir outro</button></div>`);return}
  if(em=='av'&&pedAv()&&PI.fase=='conferir'){PIV=PI;PI=null}else pedSair();
  PI={em,par:-1,fase:'entrada',txt:'',erro:'',msg:'',ctl:null,cab:{},a:'',b:'',foto:false,imgs:[],L:[],dv:[],cv:[],dtxt:''};if(em=='av')pedDesenha();else{render();scrollTo(0,0)}}
function pedSair(){if(!PI)return;if(PI.ctl)PI.ctl.abort();PI.imgs.forEach(u=>URL.revokeObjectURL(u));PI=null}
function pedCancelar(){pedSair();PI=PIV;PIV=null;render()}
function pedLerTexto(){const t=$('#pd_txt').value;if(!t.trim()){say('Cole o texto do pedido ou escolha um arquivo');return}PI.txt=t;pedMontar({texto:t,foto:false,imagens:[]})}
async function pedLerArquivos(fs){const p=PI;if(!p||!fs.length)return;p.fase='lendo';p.erro='';p.msg='Lendo…';p.ctl=new AbortController();pedDesenha();
  try{const{lerArquivos}=await import('../ui/leitor.js');const r=await lerArquivos(fs,{sinal:p.ctl.signal,aviso:m=>{p.msg=m;const e=$('#pd_msg');if(e&&PI===p)e.textContent=m}});
    if(PI!==p){r.imagens.forEach(u=>URL.revokeObjectURL(u));return}pedMontar(r)}
  catch(e){if(PI!==p)return;p.fase='entrada';p.erro=e.message;pedDesenha()}}
function pedLinha(q,d,sec,x={}){const a=associar(d,{EQ,apelidos:S.ape||[],foto:PI.foto});return{q,d,sec,equiv:!!x.equiv,como:x.serv&&a.cor=='nao'?'servico':'',...(x.semq?{semq:true}:{}),...a}}
function pedMontar(r){const p=lerPedido(r.texto,{hoje:td()});PI.ctl=null;if(pedAv())avpNomes(p);
  if(!p.itens.length&&!p.duvidas.length){PI.fase='entrada';PI.erro='Não encontrei itens neste pedido. Confira o arquivo ou cole o texto.';r.imagens.forEach(u=>URL.revokeObjectURL(u));pedDesenha();return}
  PI.foto=r.foto;PI.imgs=r.imagens;PI.cab={...p.cab};PI.a=p.datas.a;PI.b=p.datas.b;PI.pa=p.datas.pa||'';PI.pb=p.datas.pb||'';PI.dtxt=p.datas.txt;PI.acomp=p.acomp||[];PI.obs=p.obs||[];const lembra=t=>associar(t,{EQ,apelidos:S.ape||[]}).cor!='nao';PI.cv=p.conversa.filter(t=>!lembra(t));PI.L=p.itens.map(i=>pedLinha(i.q,i.d,i.sec,i));PI.dv=[...p.duvidas,...p.conversa.filter(lembra).map(txt=>({txt,sec:''}))].map(d=>({...d,q:'',d:d.txt}));PI.fase='conferir';if(pedAv())avpMonta();if(view==pedVista()){render();scrollTo(0,0)}}
const pedDatas=()=>!!(PI.a&&PI.b&&PI.b>=PI.a);
const pedNosso=l=>!!l.eq&&!l.como;
function pedFaltas(){const m=new Map(),av=pedAv(),[a,b]=av?avPer():[PI.a,PI.b];if(av?b<a:!pedDatas())return m;PI.L.filter(pedNosso).forEach(l=>m.set(l.eq,{t:(m.get(l.eq)?.t||0)+l.q}));
  if(av)m.forEach((o,n)=>{o.t+=AVS.get(n)||0});
  m.forEach((o,n)=>{o.livre=Math.max(0,use(n,a,b).free);o.falta=Math.max(0,o.t-o.livre)});return m}
// escolher um equipamento vale para todas as linhas com o mesmo nome; "novo" é memorizado quando o orçamento é criado
function pedEscolhe(i,eq){const k=chaveApelido(PI.L[i].d);PI.L.forEach((l,j)=>{if(j==i||chaveApelido(l.d)==k&&!l.como)Object.assign(l,{eq,cor:'ok',como:'',novo:true})});render()}
function pedComo(i,c){PI.L[i].como=c;render()}
function pedQ(i,v){PI.L[i].q=Math.max(1,Math.min(9999,parseInt(v)||1));pedAtualiza()}
let PDT=0;
// só a lista, e um instante depois: o toque que tirou o foco do campo ainda precisa achar o botão no lugar
function pedAtualiza(){clearTimeout(PDT);PDT=setTimeout(()=>{const e=$('#pd_its');if(!e||!PI||e.contains(document.activeElement)&&document.activeElement.matches('input'))return;const h=$('#pd_sem');if(h)h.hidden=pedDatas();e.innerHTML=pedItens();pedLiga();avBarra()},250)}
function pedTrocar(i){const l=PI.L[i];Object.assign(l,{eq:'',como:'',cor:l.sug.length?'duv':'nao',novo:false});render()}
function pedReduz(i,f,terc){const l=PI.L[i],n=Math.min(l.q,f),resto=l.q-n;
  if(!resto){l.como=terc?'terceiro':'fora';render();return}
  l.q=resto;if(terc)PI.L.splice(i+1,0,{...l,q:n,como:'terceiro',novo:false});render()}
function pedDuvida(j,ok){const d=PI.dv[j];if(ok){const q=parseInt(d.q)||0,t=String(d.d||'').trim();if(q<1||!t){say('Informe a quantidade e o equipamento');return}PI.L.push(pedLinha(q,t,d.sec))}PI.dv.splice(j,1);render()}
function pedConversa(j){const t=PI.cv.splice(j,1)[0];PI.dv.push({txt:t,d:t,q:'',sec:''});render()}
function pedCadastrar(i){if(!canCad())return;PI.cad=i;eqNovoDlg();$('#cn_n').value=PI.L[i].d;tpPoe('cn_t',PI.L[i].sec||'')}
const _eqNovoSalvarP=eqNovoSalvar;eqNovoSalvar=function(){const n0=EQ.length;_eqNovoSalvarP();if(!PI||PI.cad==null||EQ.length==n0)return;const i=PI.cad,n=EQ[EQ.length-1].n;PI.cad=null;close_();if(PI.L[i])pedEscolhe(i,n)};
$('#dlg').addEventListener('close',()=>{if(PI)PI.cad=null});
function pedCriar(pre){const p=PI;if(!p)return;if(!pedPode()){say('Seu setor não cria orçamentos');return}
  if(!p.a||!p.b){say('Informe as datas de carregamento e devolução');return}
  if(p.b<p.a){say('A devolução precisa ser depois do carregamento');return}
  const av=pedAv(),pend=pedPend();
  if(pend){if(av){const e=document.querySelector('.pdd,.avp.pend');if(e)e.scrollIntoView({block:'center'})}say('Resolva '+pend+(pend==1?' linha pendente':' linhas pendentes')+': escolha, passe para terceiro ou deixe de fora');return}
  const G=new Map();p.L.filter(l=>l.como!='fora'&&l.como!='servico').forEach(l=>{const o=l.como=='terceiro'?'TERCEIRO':'PRÓPRIO',n=l.eq||l.d,k=o+'|'+n;if(!G.has(k))G.set(k,{eq:n,q:0,o});G.get(k).q+=l.q});
  if(av)AVS.forEach((q,n)=>{if(!EQ.some(e=>e.n==n))return;const k='PRÓPRIO|'+n;if(!G.has(k))G.set(k,{eq:n,q:0,o:'PRÓPRIO'});G.get(k).q+=q});
  const I=[...G.values()],job=String(p.cab.job||'').trim();if(!I.length){say('Nenhum item ficou no pedido');return}
  if(pre){if(!job){say('Informe o job para criar a pré-reserva');return}
    const k=rk({rm:'',job,c:p.a,d:p.b});if(RESA().some(r=>rk(r)==k)){say('Já existe reserva deste job nestas datas. Crie só o orçamento ou mude o nome do job');return}}
  const o=orcBlank();PCAB.forEach(([k])=>{if(p.cab[k])o[k]=String(p.cab[k]).trim()});
  // RM no modelo da empresa: o resto do cabeçalho, o número (se ainda não existe aqui), "Acompanha" e observações (2026-12-23)
  ['cliTel','dirProd','dirCena','produtor','prodTel','resp'].forEach(k=>{if(p.cab[k])o[k]=String(p.cab[k]).trim()});
  Object.assign(o,{ini:p.a,fim:p.b,car:p.a,uti:p.a,dev:p.b,items:I.map(x=>({q:x.q,d:x.eq}))});
  if(p.pa&&p.pb&&p.pb>=p.pa)Object.assign(o,{ini:p.pa,fim:p.pb,uti:''});
  if(p.cab.num&&!S.orc.some(x=>String(x.num)==String(+p.cab.num))){o.num=+p.cab.num;o.rev=p.cab.rev||'A'}
  if((p.acomp||[]).length)o.acomp=p.acomp.join('\n');
  // o que vem de terceiro e existe no cadastro: a pré-reserva precisa saber
  const tc=I.filter(x=>x.o=='TERCEIRO'&&EQ.some(e=>e.n==x.eq));if(tc.length)o.terc=Object.fromEntries(tc.map(x=>[x.eq,x.q]));
  const sv=p.L.filter(l=>l.como=='servico');if(sv.length)o.obs='EQUIPE E SERVIÇOS PEDIDOS: '+sv.map(l=>l.q+'x '+l.d).join('; ');
  if((p.obs||[]).length)o.obs=[o.obs,...p.obs].filter(Boolean).join('\n');
  S.orc.unshift(o);
  if(pre)I.forEach(x=>S.res.push({s:'PRÉ-RESERVA',rm:'',job,v:me(),eq:x.eq,q:x.q,c:p.a,d:p.b,o:x.o,fn:'',orc:ligacao(o)}));
  S.ape=S.ape||[];const vi=new Set();p.L.forEach(l=>{const k=chaveApelido(l.d);if(!l.novo||!l.eq||!k||k.length>200||vi.has(k))return;vi.add(k);
    if(associar(l.d,{EQ,apelidos:S.ape}).eq!=l.eq)S.ape.push({chave:k,eq:l.eq})});
  ev('Orçamentos','RM criada a partir de um pedido'+(job?': '+job:'')+(pre?' (com pré-reserva)':''));
  const f=av?avFaltas():0;pedSair();if(av){AVS.clear();AV.s=''}save();orcOpen(o.id);say(pre?'Orçamento e pré-reserva criados':f?'Orçamento criado. Atenção: '+f+(f==1?' item com falta':' itens com falta'):'Orçamento criado')}
function pedRow(l,i,F){const f=pedNosso(l)?F.get(l.eq):null,fal=f?f.falta:0,b=(t,c)=>`<button class="btn s" onclick="${c}">${t}</button>`;
  const chip=l.como=='fora'?['n','Fora do pedido']:l.como=='terceiro'?['n','Terceiro']:l.como=='servico'?['n','Serviço: vai nas observações']:l.eq?(fal?['wr',`Livres ${f.livre}, faltam ${fal}`]:['ok',f?`Certo · ${f.livre} livres`:'Certo']):l.cor=='duv'?['wr','Confirmar']:['bad','Não temos'];
  let a='';
  if(l.como)a=b('Desfazer',`pedComo(${i},'')`);
  else if(l.eq)a=(fal?b(l.q>fal?`Reduzir para ${l.q-fal}`:'Deixar de fora',`pedReduz(${i},${fal},0)`)+b(`Diferença com terceiro (${Math.min(l.q,fal)})`,`pedReduz(${i},${fal},1)`):'')+b('Trocar',`pedTrocar(${i})`);
  else a=l.sug.map(n=>`<button class="btn s p" onclick="pedEscolhe(${i},${jsv(n)})">${esc(n)}</button>`).join('')+(canCad()?b('Cadastrar',`pedCadastrar(${i})`):'')+b('Terceiro',`pedComo(${i},'terceiro')`)+b('É serviço',`pedComo(${i},'servico')`)+b('Deixar de fora',`pedComo(${i},'fora')`);
  return `<div class="pdl"><div class="pdt1"><input type="number" min="1" value="${l.q}" aria-label="Quantidade" onchange="pedQ(${i},this.value)"><div class="pdn"><b>${esc(l.d)}</b>${l.eq?`<span class="sub">→ ${esc(l.eq)}</span>`:l.sec?`<span class="sub">${esc(l.sec)}</span>`:''}${l.equiv?'<span class="sub">Aceita equivalente</span>':''}</div><span class="chip ${chip[0]}">${esc(chip[1])}</span></div>
    ${!l.eq&&!l.como?`<div class="ep"><input class="pdep" data-i="${i}" autocomplete="off" placeholder="Procurar no cadastro…" aria-label="Procurar no cadastro"></div>`:''}<div class="steps">${a}</div></div>`}
const pedItens=()=>{const F=pedFaltas(),L=pedAv()?avpRow:pedRow;return PI.L.map((l,i)=>L(l,i,F)).join('')+pedJunto()||'<div class="empty">Nenhum item ainda.</div>'};
const pedFotoHtml=p=>p.foto?`<div class="card pdimg"><h3>Confira com o papel</h3><div class="sub">A leitura de foto pode trocar letras ou pular uma linha apagada. Compare antes de criar.</div>${p.imgs.map((u,i)=>`<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Imagem ${i+1} do pedido"></a>`).join('')}</div>`:'';
const pedDvHtml=p=>p.dv.length?`<div class="card"><h3>Linhas não entendidas (${p.dv.length})</h3>${p.dv.map((d,j)=>`<div class="pdd"><div class="sub">No pedido: ${esc(d.txt)}</div><div class="pdt1"><input type="number" min="1" value="${esc(d.q)}" placeholder="Qtd" aria-label="Quantidade" oninput="PI.dv[${j}].q=this.value"><input class="pdt" value="${esc(d.d)}" aria-label="Equipamento" oninput="PI.dv[${j}].d=this.value"></div><div class="steps"><button class="btn s p" onclick="pedDuvida(${j},1)">Pôr na lista</button><button class="btn s" onclick="pedDuvida(${j},0)">Descartar</button></div></div>`).join('')}</div>`:'';
const pedCvHtml=p=>p.cv.length?`<details class="card pdcv"><summary>Texto do e-mail que não entrou no pedido (${p.cv.length})</summary>${p.cv.map((t,j)=>`<div class="pdc"><span>${esc(t)}</span><button class="btn s" onclick="pedConversa(${j})">É um item</button></div>`).join('')}</details>`:'';
function pedHtml(){const p=PI,hd=(s)=>`<div class="hd"><div><h1>Importar pedido</h1><div class="sub">${s}</div></div><button class="btn" onclick="pedCancelar()">Cancelar importação</button></div>`;
  if(p.fase=='lendo')return hd('Lendo o arquivo neste aparelho')+`<div class="card"><div class="empty" id="pd_msg" role="status">${esc(p.msg)}</div></div>`;
  if(p.fase=='entrada')return hd('O sistema lê, você confere, e só então cria o orçamento')+`${p.erro?`<div class="card pderr" role="alert">${esc(p.erro)}</div>`:''}
    <div class="card"><h3>Arquivo ou foto</h3><label for="pd_arq">PDF, planilha, Word, texto ou foto. Pode escolher mais de um.</label><input id="pd_arq" type="file" multiple accept=".pdf,.xlsx,.xls,.ods,.csv,.docx,.txt,image/*" onchange="pedLerArquivos([...this.files])"></div>
    <div class="card"><h3>Ou cole o texto</h3><label for="pd_txt">Mensagem do WhatsApp ou e-mail</label><textarea id="pd_txt" rows="8" placeholder="2 - Skypanel S60&#10;15 - Saco de Areia" oninput="PI.txt=this.value">${esc(p.txt)}</textarea><div class="act"><button class="btn p" onclick="pedLerTexto()">Ler pedido</button></div></div>`;
  const pend=pedPend();
  return hd(`${p.L.length} ${p.L.length==1?'item':'itens'}${pend?` · ${pend} para resolver`:' · tudo resolvido'}`)+`
  ${pedFotoHtml(p)}
  <div class="card"><h3>Pedido</h3><div class="g3">${PCAB.map(([k,t])=>`<div><label for="pd_${k}">${t}</label><input id="pd_${k}" value="${esc(p.cab[k]||'')}" oninput="PI.cab[${jsv(k)}]=this.value"></div>`).join('')}
    <div><label for="pd_a">Carrega</label><input id="pd_a" type="date" value="${esc(p.a)}" onchange="PI.a=this.value;pedAtualiza()"></div><div><label for="pd_b">Devolve</label><input id="pd_b" type="date" value="${esc(p.b)}" onchange="PI.b=this.value;pedAtualiza()"></div></div>
    ${p.dtxt?`<div class="sub" id="pd_lido">Datas lidas do pedido: <b>${esc(p.dtxt)}</b>. Mude se carregar antes ou devolver depois.</div>`:''}${p.cab.num?`<div class="sub" id="pd_rm">RM lida: <b>${esc(String(p.cab.num).padStart(6,'0'))}/${esc(p.cab.rev||'A')}</b>${p.pa?` · período da locação <b>${d8(p.pa)} a ${d8(p.pb)}</b>`:''}</div>`:''}${(p.acomp||[]).length?`<div class="sub" id="pd_acomp">Acompanha os equipamentos (vai para as observações do orçamento, fora da lista): <b>${p.acomp.map(esc).join(' · ')}</b></div>`:''}<div class="sub" id="pd_sem" ${pedDatas()?'hidden':''}>Informe as datas para ver o que está livre.</div></div>
  ${pedDvHtml(p)}
  <div class="card"><h3>Itens (${p.L.length})</h3><div id="pd_its">${pedItens()}</div></div>
  ${pedCvHtml(p)}
  <div class="act pdfim"><button class="btn" onclick="pedCriar(1)">Criar orçamento + pré-reserva</button><button class="btn p" onclick="pedCriar(0)">Criar orçamento</button></div>`}
const _vOrcP=V.orc;V.orc=function(){if(PI&&!pedAv())return pedHtml();const h=_vOrcP();return !pedPode()?h:h.replace('<button class="btn p" onclick="orcNew()">Nova RM</button>','<div class="steps"><button class="btn" onclick="pedNovo()">Importar pedido</button><button class="btn p" onclick="orcNew()">Nova RM</button></div>')};
const pedLiga=()=>document.querySelectorAll('.pdep').forEach(inp=>epAttach(inp,eqOpts,o=>pedEscolhe(+inp.dataset.i,o.v)));
const _renderPed=render;render=function(){_renderPed();if(PI&&PI.fase=='conferir'&&view==pedVista())pedLiga()};
// o que chega de outros aparelhos espera quem está digitando na conferência
const pedDigitando=()=>!!PI&&view==pedVista()&&!!document.activeElement&&document.activeElement.matches('#v input,#v textarea');
const _aplicar4P=aplicar4;aplicar4=async function(){if(pedDigitando())return;return _aplicar4P()};
$('#v').addEventListener('focusout',()=>{if(PEND4)setTimeout(()=>aplicar4(),300)});
const _renomearAbertosP=renomearAbertos;renomearAbertos=function(m){const t=x=>Object.prototype.hasOwnProperty.call(m,x)?m[x]:x;for(const p of [PI,PIV])if(p)p.L.forEach(l=>{l.eq=t(l.eq);l.sug=l.sug.map(t)});return _renomearAbertosP(m)};
const _logoutP=logout;logout=async function(){pedSair();PI=PIV;PIV=null;pedSair();return _logoutP()};
HELP.push({id:'pedido',t:'Importar pedido: orçamento a partir de arquivo ou foto',k:'importar pedido arquivo pdf planilha excel word foto whatsapp email lista cine pro ler orcamento automatico',a:'Em <b>Orçamentos → Importar pedido</b>, escolha o arquivo (PDF, planilha, Word ou foto) ou cole o texto. O sistema separa quantidade e equipamento e mostra a lista: <b>verde</b> está certo, <b>amarelo</b> precisa confirmar ou falta no período, <b>vermelho</b> não existe no cadastro. Informe as datas, confira as datas lidas do pedido, resolva as linhas pendentes e toque em <b>Criar orçamento</b>. O nome que você escolher fica memorizado para os próximos pedidos. Equipe, técnicos e veículo entram como <b>serviço</b> e vão para as observações do orçamento. Saudação, assinatura e avisos do e-mail ficam guardados no fim da tela. Em foto, confira sempre com o papel.'});

/* ===== fotos e sinalizações continuam à vista em todas as fases, até depois do fechamento (2026-12-16) =====
   A cor da linha é a decisão da etapa atual; as etapas já feitas ficam ao lado, cada uma com a sua cor. */
const TRS={conf:'✓',qtd:'±',canc:'✕',obs:'!'},TRK=['p','s','r'];
function trEtapas(k){return k=='p'?[]:TRK.slice(0,TRK.indexOf(k)+1)}
function trilha(t,idx,k){return trEtapas(k).map(e=>{const L=getL(t,idx,e);if(!L)return '';
  const d=[LSN[L.st]+(L.st=='qtd'?' '+L.q0+' → '+L.q:''),L.m,L.o,L.by,L.ts?hm(L.ts):''].filter(Boolean).join(' · ');
  return `<span class="tri ${esc(L.st)}" title="${esc(STG[e]+': '+d)}">${TRS[L.st]||''} ${STG[e]}</span>`}).join('')}
// acessórios do item: por etapa, quantos de cada decisão; a cor é a da decisão que mais pede atenção
function trilhaAcc(t,kit,k){const h=trEtapas(k).map(e=>{const c={};kit.forEach((_,j)=>{const L=getL(t,String(j),e);if(L)c[L.st]=(c[L.st]||0)+1});
  const pior=['canc','qtd','obs','conf'].find(s=>c[s]);if(!pior)return '';
  return `<span class="tri ${pior}" title="${esc(STG[e]+': '+['conf','qtd','canc','obs'].filter(s=>c[s]).map(s=>c[s]+' '+LSN[s]).join(' · '))}">${STG[e]} ${['conf','qtd','canc','obs'].filter(s=>c[s]).map(s=>TRS[s]+c[s]).join(' ')}</span>`}).join('');
  return h?`<button class="tria" onclick="accDlg(${jsv(t.id)})" aria-label="Ver acessórios por etapa">${h}</button>`:''}
const fotosItem=(x,t)=>P.filter(p=>p.item==t.id&&p.ex==x.id);
function fotosPorEtapa(x,t){const F=fotosItem(x,t);return [['saida','Fotos da saída'],['retorno','Fotos do retorno']].map(([k,n])=>{const L=F.filter(p=>p.kind==k);
  return L.length?`<div class="phg"><b>${n} (${L.length})</b><div class="ph">${L.map(p=>`<figure><img src="${esc(urlSegura(p.d))}" alt="${esc(n)}" onclick="window.open(this.src)"><figcaption>${esc(p.by||'')}${p.ts?'<br>'+hm(p.ts):''}</figcaption></figure>`).join('')}</div></div>`:''}).join('')}
function fotosLinha(x,t){const F=fotosItem(x,t);if(!F.length)return '';
  return `<div class="phl">${F.slice(0,4).map(p=>`<img loading="lazy" src="${esc(urlSegura(p.d))}" alt="Foto ${p.kind=='retorno'?'do retorno':'da saída'}" onclick="itemDlg(${jsv(t.id)})">`).join('')}${F.length>4?`<span class="sub">+${F.length-4}</span>`:''}</div>`}
const _lnRowT=lnRow;lnRow=function(x,t,idx,k,ed){const h=_lnRowT(x,t,idx,k,ed),tr=trilha(t,idx,k),ex=(tr?`<div class="trl">${tr}</div>`:'')+(idx=='m'?fotosLinha(x,t):'');
  return ex?h.replace(/<div class="lh">[\s\S]*?<\/div>/,m=>m+ex):h};
// RM antiga: as fotos dela podem estar fora das mais novas que o sistema carrega ao abrir
const _exdFt=V.exd;V.exd=function(){const x=EX(cx);if(x&&FOTOS6)FOTOS6.garantir(x.id);return _exdFt()};

/* ===== da Disponibilidade ao orçamento e à pré-reserva (2026-12-17) ===== */
// AVS = equipamentos marcados (nome → quantidade), só neste aparelho
const AVS=new Map(),AVC=new Map();
const avPode=()=>pedPode()&&allow('orc');
const avPer=()=>{const a=AV.a||td();return[a,AV.b||a]};
// o pedido importado também ocupa o estoque do período
const avPed=n=>pedAv()&&PI.fase=='conferir'?PI.L.reduce((t,l)=>t+(pedNosso(l)&&l.eq==n?l.q:0),0):0;
const avUse=(n,a,b)=>{const u=use(n,a,b),p=avPed(n);return p?{...u,free:Math.max(0,u.free-p)}:u};
function avTermos(){const L=termosBusca(AV.s);return L.length>1?L:null}
// melhores equipamentos para um termo: primeiro o que o importador reconheceria, depois a busca comum
function avAchar(d){const k=d+'|'+EQ.length+'|'+(S.ape||[]).length;
  if(!AVC.has(k)){if(AVC.size>300)AVC.clear();const a=associar(d,{EQ,apelidos:S.ape||[]});AVC.set(k,[...new Set([a.eq,...a.sug,...buscar(d,EQ.map(e=>({t:e.n,sub:e.p+' '+e.t,p:ehPeca(e)})),Infinity).sort((x,y)=>x.p-y.p).map(o=>o.t)].filter(Boolean))])}
  return AVC.get(k).map(n=>EQ.find(e=>e.n==n)).filter(Boolean)}
function avLinha(e,q){const i=EQ.indexOf(e),[a,b]=avPer(),u=avUse(e.n,a,b),sel=AVS.has(e.n),n=sel?AVS.get(e.n):q||AV.q,p=avPode();
  return `<div class="row c avr${sel?' on':''}" onclick="avDlg(${i})">${p?`<label class="avck" title="Selecionar ${esc(e.n)}" onclick="event.stopPropagation()"><input type="checkbox" data-ck="${i}" ${sel?'checked':''} aria-label="Selecionar ${esc(e.n)}" onchange="avMarca(${i},${n},this.checked)"></label>`:''}${thumb(e.n)}<div class="m"><b>${nm(e.n)}</b><span>${esc(where(e.n))}</span></div>${sel?`<input class="avq" type="number" min="1" value="${n}" aria-label="Quantidade de ${esc(e.n)}" onclick="event.stopPropagation()" oninput="avQtd(${i},this.value)">`:''}${u.sf?`<span class="chip n">${u.sf} pré-res.</span>`:''}<span class="chip ${u.free>=n?'ok':'bad'}" data-av="${i}">${avTxt(u,n)}</span></div>`}
const avTxt=(u,n)=>(u.free>=n?'Disponível':u.free>0?'Falta '+(n-u.free):'Indisponível')+' · '+u.free+'/'+u.q;
const _avRowsM=avRows;avRows=function(){const a=AV.a||td(),b=AV.b||a,per=AV.a&&AV.b;
  if(per&&b<a)return _avRowsM();
  const cab=`<div class="sub" style="margin-bottom:6px">${per?'Período '+fd(a)+' → '+fd(b):'Sem datas: mostrando a situação de hoje'} · pedido: ${AV.q} un</div>`,T=avTermos();
  if(T)return cab+T.map((t,j)=>{const L=avAchar(t.d).filter(e=>avfOk(e)),k='avt'+j+t.d;
    return `<div class="avg"><h4>${t.q?t.q+'× ':''}${esc(t.d)}</h4>${L.slice(0,maisLim(k,4)).map(e=>avLinha(e,t.q)).join('')||'<div class="sub">Nada parecido no cadastro.</div>'}${maisBtn(k,L.length,4,'avl()')}</div>`}).join('');
  const F=EQ.filter(e=>avfOk(e)),L=AV.s?buscar(AV.s,F.map(e=>({t:e.n,sub:e.p+' '+tpBusca(e),e})),Infinity).map(o=>o.e):F.map(e=>({e,u:use(e.n,a,b)})).sort((x,y)=>(y.u.free>=AV.q)-(x.u.free>=AV.q)||y.u.free-x.u.free).map(o=>o.e);
  if(!L.length&&avfTem())return cab+`<div class="empty"><b>Nada com esses filtros.</b><div>${AVF.liv?'Pode haver equipamento assim, mas ocupado no período.':'Tire um filtro ou mude o nome.'}</div><div class="fcs">${AVF.liv?'<button class="btn s p" onclick="avfLiv()">Mostrar também os ocupados</button>':''}<button class="btn s" onclick="avfLimpa()">Limpar filtros</button></div></div>`;
  if(AVF.tp.length){const vis=new Set();   // um quadro por tipo; quem tem dois tipos aparece uma vez só
    return cab+TIPOS_EQ.filter(x=>AVF.tp.includes(x.k)).map(x=>{const G=L.filter(e=>!vis.has(e.n)&&tpDe(e).tp.includes(x.k));G.forEach(e=>vis.add(e.n));if(!G.length)return '';const k='avf'+x.k,ok=G.filter(e=>avUse(e.n,a,b).free>=AV.q).length;
      return `<div class="avg"><h4 class="avgt"><span>${x.t}</span><small>${ok} de ${G.length} com ${AV.q>1?AV.q+' livres':'unidade livre'}</small></h4>${G.slice(0,maisLim(k,20)).map(e=>avLinha(e)).join('')}${maisBtn(k,G.length,20,'avl()')}</div>`}).join('')}
  return cab+L.slice(0,maisLim('av',50)).map(e=>avLinha(e)).join('')+maisBtn('av',L.length,50,'avl()')};
avl=function(){const e=$('#avl');if(!e)return;e.hidden=avpOn()&&!AV.s&&!avfTem();avfPinta();if(avpOn()){const l=$('#pd_its');if(l&&!l.contains(document.activeElement)){l.innerHTML=pedItens();pedLiga()}}e.innerHTML=avRows();avBarra()};
function avFaltas(){const[a,b]=avPer(),F=avpOn()?pedFaltas():new Map();return[...F.values()].filter(o=>o.falta).length+[...AVS].filter(([n,q])=>!F.has(n)&&EQ.some(e=>e.n==n)&&use(n,a,b).free<q).length}
function avBarHtml(){const ped=avpOn(),n=AVS.size+(ped?PI.L.filter(pedNosso).length:0),f=avFaltas(),p=ped?pedPend():0;
  return `<b role="status">${n} selecionado${n==1?'':'s'}${f?` · <span class="avfalta">${f} com falta</span>`:''}${p?` · <span class="avpd">${p} para resolver</span>`:''}</b><div class="steps">${AVS.size?`<button class="btn s" onclick="avVer()">${ped?'Ver acrescentados':'Ver'}</button><button class="btn s" onclick="avLimpa()">Limpar</button>`:''}<button class="btn p" onclick="avGerar()">Gerar orçamento</button></div>`}
// a barra fica fora da área que é redesenhada: não sai do lugar no meio do toque
function avBarra(){let b=$('#avbar');if(!b){b=document.createElement('div');b.id='avbar';b.className='avbar';document.body.appendChild(b)}
  const on=!!U&&view=='av'&&(AVS.size>0||avpOn())&&avPode();b.hidden=!on;b.innerHTML=on?avBarHtml():''}
const _renderA=render;render=function(){_renderA();avBarra()};
function avMarca(i,q,on){const n=EQ[i].n;if(on)AVS.set(n,Math.max(1,q));else AVS.delete(n);avl();const c=document.querySelector(`[data-ck="${i}"]`);if(c)c.focus({preventScroll:true})}
function avQtd(i,v){const e=EQ[i],q=Math.max(1,Math.min(9999,parseInt(v)||1)),u=avUse(e.n,...avPer());AVS.set(e.n,q);
  document.querySelectorAll(`[data-av="${i}"]`).forEach(c=>{c.className='chip '+(u.free>=q?'ok':'bad');c.textContent=avTxt(u,q)});const j=$('#avj');if(j)j.innerHTML=avJunto();avBarra()}
function avLimpa(){AVS.clear();if($('#dlg').open)close_();avl()}
function avVer(){const[a,b]=avPer();dlg(`<h2>Selecionados (${AVS.size})</h2>${[...AVS].map(([n,q])=>{const i=EQ.findIndex(e=>e.n==n);if(i<0)return '';const u=avUse(n,a,b);
  return `<div class="row"><div class="m"><b>${nm(n)}</b></div><input class="avq" type="number" min="1" value="${q}" aria-label="Quantidade de ${esc(n)}" oninput="avQtd(${i},this.value)"><span class="chip ${u.free>=q?'ok':'bad'}" data-av="${i}">${avTxt(u,q)}</span><button class="btn s" aria-label="Tirar ${esc(n)}" onclick="AVS.delete(EQ[${i}].n);avl();AVS.size?avVer():close_()">✕</button></div>`}).join('')}<div id="avj">${avJunto()}</div>
  <div class="act"><button class="btn" onclick="close_();avl()">Fechar</button><button class="btn p" onclick="avGerar()">Gerar orçamento</button></div>`)}
function avGerar(){if(!avPode()){say('Seu setor não cria orçamentos');return}
  const foco=(id,t)=>{if($('#dlg').open)close_();say(t);const e=$(id);if(e)e.focus()},job=String(AV.n||'').trim();
  if(!job)return foco('#av_n','Informe o cliente / job');
  if(!AV.a)return foco('#av_a','Informe a data de carregamento');if(!AV.b)return foco('#av_b','Informe a data de devolução');
  if(AV.b<AV.a)return foco('#av_b','A devolução precisa ser depois do carregamento');
  if(avpOn()){PI.cab.job=job;PI.a=AV.a;PI.b=AV.b;if($('#dlg').open)close_();return pedCriar(0)}
  const I=[...AVS].filter(([n])=>EQ.some(e=>e.n==n));if(!I.length){say('Marque ao menos um equipamento');return}
  const f=avFaltas(),o=orcBlank();Object.assign(o,{job,ini:AV.a,fim:AV.b,car:AV.a,uti:AV.a,dev:AV.b,items:I.map(([d,q])=>({q,d}))});S.orc.unshift(o);
  ev('Orçamentos','RM criada a partir da Disponibilidade: '+job);if($('#dlg').open)close_();AVS.clear();AV.s='';save();orcOpen(o.id);say(f?'Orçamento criado. Atenção: '+f+(f==1?' item com falta':' itens com falta'):'Orçamento criado. Complete o cliente')}
V.av=function(){const ped=avpOn(),p=PI;return `<div class="hd"><div><h1>Disponibilidade</h1><div class="sub">${ped?'Pedido do cliente comparado com o nosso estoque':avPode()?'Marque os equipamentos ou importe o pedido do cliente':'Varredura por período: onde está e se haverá equipamento'}</div></div>${ped?'<button class="btn" onclick="avpSair()">Sair do pedido</button>':''}</div>
  <div class="card"><div class="g3"><div><label for="av_n">${ped?'Job':'Cliente / job'}</label><input id="av_n" value="${esc(AV.n)}" oninput="AV.n=this.value"></div>${ped?`<div><label for="av_c">Cliente</label><input id="av_c" value="${esc(p.cab.cli||'')}" oninput="PI.cab.cli=this.value"></div>`:`<div><label for="av_q">Quantidade</label><input id="av_q" type="number" min="1" value="${AV.q}" oninput="AV.q=Math.max(1,+this.value||1);avl()"></div>`}
  <div><label for="av_a">Data de carregamento</label><input id="av_a" type="date" value="${AV.a}" onchange="AV.a=this.value;avl()"></div><div><label for="av_b">Data de devolução</label><input id="av_b" type="date" value="${AV.b}" onchange="AV.b=this.value;avl()"></div></div>
  ${ped&&p.dtxt?`<div class="sub" id="pd_lido">Datas lidas do pedido: <b>${esc(p.dtxt)}</b>. Mude para testar outro período.</div>`:''}
  <label for="av_s">${ped?'Acrescentar equipamentos':'Equipamentos'}</label><div class="avsb"><input id="av_s" placeholder="Buscar por nome ou patrimônio" value="${esc(AV.s)}" oninput="AV.s=this.value.toLowerCase();avl()"><button class="btn avfb" id="avfb" aria-expanded="${AVF.on}" onclick="avfAbre()">${avfBt()}</button>${avPode()?`<button class="btn" onclick="pedNovo('av')">${ped?'Importar outro':'Importar pedido'}</button>`:''}</div><div class="sub">Vários de uma vez: separe por vírgula. Exemplo: evoke 900, titan, ecoflow</div></div>
  <div id="avf">${avfHtml()}</div>
  <div class="card" id="avl" ${ped&&!AV.s&&!avfTem()?'hidden':''}>${avRows()}</div>
  ${ped?`${pedFotoHtml(p)}${pedDvHtml(p)}<div class="card"><div class="hd" style="margin:0 0 6px"><h3>Pedido importado (${p.L.length})</h3></div><div class="avph" aria-hidden="true"><span>Pedido do cliente</span><span>No nosso estoque</span></div><div id="pd_its">${pedItens()}</div></div>${pedCvHtml(p)}`:''}<div class="avesp"></div>`};

/* ===== pedido importado dentro da Disponibilidade (2026-12-17) ===== */
const avpOn=()=>pedAv()&&PI.fase=='conferir';
function avpJanela(){const p=PI;if(p.fase=='lendo'){dlg(`<h2>Lendo o pedido…</h2><div class="sub">A leitura é feita neste aparelho.</div><div class="avplendo"><i></i><b id="pd_msg" role="status">${esc(p.msg)}</b></div><div class="act"><button class="btn" onclick="close_();pedCancelar()">Cancelar importação</button></div>`);return}
  dlg(`<h2>Importar pedido</h2><div class="sub">O sistema lê, você confere com o estoque, e só então gera o orçamento.</div>${p.erro?`<div class="pderr avperr" role="alert">${esc(p.erro)}</div>`:''}
  <div class="avparq"><label for="pd_arq"><b>Arquivo</b><span>PDF, planilha, Word ou texto</span><input id="pd_arq" type="file" multiple accept=".pdf,.xlsx,.xls,.ods,.csv,.docx,.txt,image/*" onchange="pedLerArquivos([...this.files])"></label><label for="pd_foto"><b>Foto da lista</b><span>Papel ou print da conversa</span><input id="pd_foto" type="file" multiple accept="image/*" onchange="pedLerArquivos([...this.files])"></label></div>
  <label for="pd_txt">Ou cole o texto do WhatsApp, do e-mail ou uma lista de nomes</label><textarea id="pd_txt" rows="6" placeholder="2 evoke 900&#10;1 kit titan&#10;4 ecoflow" oninput="PI.txt=this.value">${esc(p.txt)}</textarea>
  <div class="act"><button class="btn" onclick="close_();pedCancelar()">Cancelar importação</button><button class="btn p" onclick="pedLerTexto()">Ler pedido</button></div>`)}
$('#dlg').addEventListener('close',()=>{if(pedAv()&&PI.fase!='conferir'&&!$('#dlg').open)pedCancelar()});
// lista só com nomes ("evoke 900, titan"): aqui vale como pedido, com a quantidade padrão
function avpNomes(p){const so0=!p.itens.length,cor=d=>associar(d,{EQ,apelidos:S.ape||[]}).cor,tira=(L,txt,sec)=>L.filter(x=>{const T=so0?termosBusca(txt(x)):[{d:txt(x),q:0}];
    if(!T.some(t=>cor(t.d)=='ok'||so0&&cor(t.d)=='duv'))return true;T.forEach(t=>p.itens.push({q:t.q||AV.q,d:t.d,sec:sec(x),semq:!t.q}));return false});
  p.duvidas=tira(p.duvidas,d=>d.txt,d=>d.sec);if(so0)p.conversa=tira(p.conversa,t=>t,()=>'')}
function avpMonta(){const p=PI;if(PIV){PIV.imgs.forEach(u=>URL.revokeObjectURL(u));PIV=null}
  if(p.cab.job)AV.n=p.cab.job;if(p.a&&p.b){AV.a=p.a;AV.b=p.b}AV.s='';if($('#dlg').open)close_()}
function avpSair(){pedSair();render()}
function avpMarca(i,on){PI.L[i].como=on?'':'fora';render()}
function avpPar(i){PI.par=PI.par==i?-1:i;render()}
// outros livres no período, já descontando o que este pedido usa
function avpParecidos(eq){const[a,b]=avPer();return parecidos(eq,EQ).map(n=>({n,livre:use(n,a,b).free-avPed(n)-(AVS.get(n)||0)})).filter(x=>x.livre>0).slice(0,4)}
function avpUsa(i,n){const l=PI.L[i],f=pedFaltas().get(l.eq)?.falta||0,x=avpParecidos(l.eq).find(x=>x.n==n),q=Math.min(l.q,f,x?x.livre:0);if(!q)return;
  PI.L.splice(i+1,0,{...l,q,eq:n,cor:'ok',novo:false,ex:'no lugar de '+l.eq});l.q-=q;if(!l.q)PI.L.splice(i,1);PI.par=-1;render()}
function avpRow(l,i,F){const f=pedNosso(l)?F.get(l.eq):null,fal=f?f.falta:0,b=(t,c,x='')=>`<button class="btn s${x}" onclick="${c}">${t}</button>`,pend=!l.eq&&!l.como,
    e=l.eq&&EQ.find(x=>x.n==l.eq),[da,db]=avPer(),u=e&&use(e.n,da,db),nosso=e&&(!l.como||l.como=='fora');
  const chip=l.como=='fora'?['n','Fora do pedido']:l.como=='terceiro'?['n','Pegar com terceiro']:l.como=='servico'?['n','Vai nas observações']:l.eq?(fal?['bad',`Falta ${fal} · ${f.livre}/${u?u.q:0} livres`]:['ok',u?`Disponível · ${Math.max(0,u.free)}/${u.q} livres`:'Certo']):l.cor=='duv'?['wr','Para resolver']:['bad','Não temos no cadastro'];
  const tit=nosso?`<label class="avpck"><input type="checkbox" ${l.como?'':'checked'} onchange="avpMarca(${i},this.checked)"><b>${esc(l.eq)}</b></label>`:`<b>${l.eq?esc(l.eq):l.como=='servico'?'Equipe ou serviço':l.como?esc(l.d):l.sug.length?'Qual destes?':'Escolha ou procure no cadastro'}</b>`;
  let a='';
  if(l.como)a=nosso?'':b('Desfazer',`pedComo(${i},'')`);
  else if(l.eq)a=(fal?(l.q>fal?b(`Reduzir para ${l.q-fal}`,`pedReduz(${i},${fal},0)`):b('Deixar de fora',`pedReduz(${i},${fal},0)`))+b(`${Math.min(l.q,fal)} com terceiro`,`pedReduz(${i},${fal},1)`)+b('Ver parecidos livres',`avpPar(${i})`):'')+b('Trocar',`pedTrocar(${i})`);
  else a=l.sug.map(n=>{const x=avUse(n,da,db);return b(`${esc(n)} · ${Math.max(0,x.free-(AVS.get(n)||0))} livres`,`pedEscolhe(${i},${jsv(n)})`,' p')}).join('')+(canCad()?b('Cadastrar',`pedCadastrar(${i})`):'')+b('Terceiro',`pedComo(${i},'terceiro')`)+b('É serviço',`pedComo(${i},'servico')`)+b('Deixar de fora',`pedComo(${i},'fora')`);
  let par='';if(fal&&PI.par==i){const P=avpParecidos(l.eq);par=`<div class="avppar"><b>Parecidos livres no período</b>${P.map(x=>`<div><span>${esc(x.n)} · <b>${x.livre} livres</b></span>${b(`Usar ${Math.min(l.q,fal,x.livre)} deste`,`avpUsa(${i},${jsv(x.n)})`)}</div>`).join('')||'<div class="sub">Nenhum parecido livre nestas datas. Use terceiro ou troque.</div>'}</div>`}
  return `<div class="avp${pend?' pend':''}"><div class="avpc"><input type="number" min="1" value="${l.q}" aria-label="Quantidade de ${esc(l.d)}" onchange="pedQ(${i},this.value)"><div class="pdn"><b>${esc(l.d)}</b><span class="sub">${[l.ex?esc(l.ex):l.sec?esc(l.sec):'',l.equiv?'Aceita equivalente':'',l.semq?'Sem quantidade no pedido: confira':''].filter(Boolean).join(' · ')}</span></div></div>
    <div class="avpe"><div class="avpt">${tit}<span class="chip ${chip[0]}">${esc(chip[1])}</span></div>${f&&u?`<div class="avpb"><i class="${fal?'f':''}" style="width:${Math.min(100,Math.round(f.t/Math.max(1,f.livre)*100))}%"></i></div>`:''}
    ${pend?`<div class="ep"><input class="pdep" data-i="${i}" autocomplete="off" placeholder="Procurar no cadastro…" aria-label="Procurar no cadastro para ${esc(l.d)}"></div>`:''}${a?`<div class="steps">${a}</div>`:''}${par}</div></div>`}

// orçamento → pré-reserva
const _pede=(n,u,p)=>n+' '+(n==1?u:p);
function orcPreHtml(){const o=O();if(!o||!pedPode())return '';const e=estadoPre(o,RESA()),{c,d}=periodo(o),T=itensDe(o),nosso=[...T].filter(([n])=>EQ.some(x=>x.n==n)),fora=T.size-nosso.length;
  const falta=e.k!='firme'&&c&&d&&d>=c?nosso.map(([n,q])=>[n,q-tercDe(o,n,q)-use(n,c,d).free]).filter(x=>x[1]>0):[],tc=nosso.map(([n,q])=>[n,tercDe(o,n,q)]).filter(x=>x[1]);
  const chip={nova:['n','Ainda não gerada'],igual:['ok','Pré-reserva criada'],mudou:['wr','Orçamento mudou'],firme:['ok','Reserva: '+e.s],cancelada:['bad','Reserva cancelada']}[e.k];
  return `<div class="hd" style="margin:0"><h3>Pré-reserva</h3><span class="chip ${chip[0]}">${esc(chip[1])}</span></div>
  <div class="sub">${c&&d?`Carrega <b>${fd(c)}</b> · devolve <b>${fd(d)}</b> · `:''}${_pede(T.size,'equipamento','equipamentos')}${fora?' · '+fora+' fora do cadastro (entra como terceiro)':''}</div>
  ${tc.length?`<div class="sub">Com terceiro: ${tc.map(([n,q])=>q+'× '+esc(n)).join(', ')}</div>`:''}
  ${falta.length?`<div class="orcft">Falta no período: ${falta.map(([n,q])=>q+'× '+esc(n)).join(', ')}</div>`:''}
  ${e.k!='firme'&&c&&d&&d>=c?juntoHtml(nosso.map(([n,q])=>[n,q-tercDe(o,n,q)]),c,d,'deste orçamento',1):''}
  ${e.k=='firme'?'<div class="sub">A reserva já foi confirmada. Mudanças são feitas em Reservas.</div>':''}
  <div class="steps" style="margin-top:8px">${e.linhas.length?'<button class="btn" onclick="orcPreAbrir(event)">Abrir reserva</button>':''}${e.k=='mudou'?'<button class="btn p" onclick="orcPre()">Atualizar pré-reserva</button>':e.k=='nova'||e.k=='cancelada'?'<button class="btn p" onclick="orcPre()">Gerar pré-reserva</button>':''}</div>`}
let OPB=false,OPT=0;
async function orcPre(){const id=OC;if(OPB)return;if(!pedPode()){say('Seu setor não cria reservas');return}OPB=true;
  try{if(!await frescas4())return;const o=O();if(!o||o.id!=id)return;
    const{c,d}=periodo(o);if(!String(o.job||'').trim()){say('Informe o filme / job');return}if(!c||!d){say('Informe as datas de carregamento e devolução');return}if(d<c){say('A devolução precisa ser depois do carregamento');return}
    if(!itensDe(o).size){say('Adicione ao menos um equipamento');return}
    const e=estadoPre(o,RESA());if(e.k=='firme'||e.k=='igual'){render();return}
    const ja=jaExiste(o,RESA());if(ja){say(ja.s=='CANCELADO'?'Este job tem uma reserva cancelada nestas datas. Reabra em Reservas ou mude o job':'Já existe reserva deste job nestas datas. Veja em Reservas ou mude o job');return}
    S.res=aplicarPre(o,S.res,{cadastro:new Set(EQ.map(x=>x.n)),quem:me()});ev('Reservas',(e.k=='mudou'?'Pré-reserva atualizada pelo orçamento: ':'Pré-reserva criada pelo orçamento: ')+String(o.job).trim());
    OPT=Date.now();save();if(view=='orcd')render();say(e.k=='mudou'?'Pré-reserva atualizada':'Pré-reserva criada');if(DB4)DB4.descarregar().catch(()=>{})}finally{OPB=false}}
// o segundo toque de um toque duplo em Gerar cairia em Abrir
function orcPreAbrir(e){if(e&&e.detail>1||Date.now()-OPT<700)return;   // detail>1: segundo toque do duplo, mesmo que o computador demore a atender
  const o=O(),r=o&&estadoPre(o,RESA()).linhas[0];if(!r){say('Reserva não encontrada');return}resAbrir(r)}
V.orcd=(v=>function(){const h=v(),c=O()?orcPreHtml():'';return c?h.replace('<div class="card"><h3>Documento</h3>',m=>`<div class="card" id="orcpre">${c}</div>`+m):h})(V.orcd);
// redesenhar no meio de um toque engole o clique: espera o dedo (ou o botão do mouse) soltar
let TOQ=false;addEventListener('pointerdown',()=>{TOQ=true},true);['pointerup','pointercancel'].forEach(t=>addEventListener(t,()=>{TOQ=false},true));
function aposToque(fn){if(!TOQ)return fn();const t=setInterval(()=>{if(!TOQ){clearInterval(t);setTimeout(fn,30)}},30)}
orcSet=function(k,v){const o=O();if(!o)return;o[k]=k=='num'?(v===''?'':Math.max(0,parseInt(v)||0)):v;o.ts=Date.now();save();if(['num','rev','cli','job'].includes(k))aposToque(()=>{if(view=='orcd')render()})};
$('#v').addEventListener('change',()=>{if(view=='orcd')aposToque(()=>{const e=$('#orcpre');if(e&&view=='orcd')e.innerHTML=orcPreHtml()})});
const _renomearAbertosA=renomearAbertos;renomearAbertos=function(m){const L=[...AVS];AVS.clear();AVC.clear();L.forEach(([n,q])=>AVS.set(Object.prototype.hasOwnProperty.call(m,n)?m[n]:n,q));return _renomearAbertosA(m)};
const _logoutA=logout;logout=async function(){AVS.clear();avBarra();return _logoutA()};
(()=>{const d=HELP.find(e=>e.id=='disp'),o=HELP.find(e=>e.id=='orc');if(d){d.k+=' importar pedido arquivo foto whatsapp parecidos varios massa lista colar selecionar marcar gerar orcamento';d.a+='<br><b>Vários de uma vez:</b> separe os nomes por vírgula e marque os equipamentos, ajuste as quantidades e toque em <b>Gerar orçamento</b>. Os marcados continuam guardados quando você muda a busca.<br><b>Pedido do cliente:</b> em <b>Importar pedido</b>, escolha o arquivo ou a foto, ou cole o texto. O sistema preenche job, cliente e datas e mostra cada linha ao lado do nosso estoque. Faltou: reduza, pegue a diferença com terceiro ou veja os parecidos livres. Mude a data para testar outro período.'}
  if(o){o.k+=' pre reserva um clique atualizar';o.a+='<br><b>Pré-reserva com um clique:</b> dentro do orçamento, toque em <b>Gerar pré-reserva</b>. Se o orçamento mudar, toque em <b>Atualizar pré-reserva</b>. A pré-reserva não segura o estoque: para garantir, mude a situação para RESERVADO em Reservas.'}})();

/* ===== tipos de equipamento e pesquisa avançada (2026-12-18) ===== */
// o tipo vem do nome do equipamento; o que foi conferido por uma pessoa (e.tp) vale mais
let TPC=null;const TPV={tp:[],conf:false,pend:false,esp:'',marca:'',serve:new Set()};
const tpMapa=()=>TPC||(TPC=classificar(EQ,kitOf)),tpDe=e=>tpMapa().get(e.n)||TPV;
const _renderTp=render;render=function(){tpAplica();TPC=null;_renderTp()};
const tpRot=e=>tpDe(e).tp.map(tipoNome).join(' e ')||e.t||'Sem tipo';
const tpBusca=e=>tpDe(e).tp.map(k=>tipoNome(k)+' '+tipoTxt(k)).join(' ')||String(e.t||'');
// tipo escrito à mão no cadastro já está conferido
function tpMao(e){const k=tipoChave(e.t);if(!e.t||e.t=='Sem tipo')delete e.tp;else e.tp=k?[k]:[];TPC=null}
/* lista de tipos editável (pedido do dono, 2026-12-28). Banco: 0019_tipos_equipamento.sql
   S.tipos vem do banco; sem a tabela (SQL não rodado) fica indefinido, valem os de fábrica e ninguém gere.
   Gestão, Diretoria e admin criam e excluem; Acessório é fixo; tipo com equipamento não sai. */
const tpGere=()=>!!U&&(U.admin||U.f=='Gestão'||U.f=='Diretoria')&&(Array.isArray(S.tipos)||!DB4);
function tpAplica(){definirTipos(Array.isArray(S.tipos)?S.tipos:null)}
const tpUsos=x=>EQ.filter(e=>e.t==x.n||tpDe(e).tp.includes(x.k)).length;
const tpGarante=()=>{if(!Array.isArray(S.tipos))S.tipos=TIPOS_EQ.map((x,o)=>({k:x.k,t:x.t,n:x.n,o}))};
function tpNovo(nome){if(!tpGere())return null;nome=String(nome||'').trim().replace(/\s+/g,' ');
  if(!nome){say('Escreva o nome do novo tipo');return null}
  if(nome.length>60){say('Nome muito longo: até 60 letras');return null}
  const r=tipoRepetido(nome)||(nz(nome)=='sem tipo'&&{n:'Sem tipo'});if(r){say('Já existe o tipo '+r.n);return null}
  tpGarante();const k=novaChave(nome,S.tipos.map(x=>x.k)),o=Math.max(-1,...S.tipos.map(x=>x.o??0))+1;
  S.tipos.push({k,t:nome,n:nome,o});ev('Equipamentos','Tipo criado: '+nome);save();tpAplica();TPC=null;return k}
function tpExclui(k){if(!tpGere())return;const x=TIPOS_EQ.find(y=>y.k==k);if(!x)return;
  if(k=='acessorio'){say('O tipo Acessório é fixo');return}
  const n=tpUsos(x);if(n){say(n+(n==1?' equipamento ainda é ':' equipamentos ainda são ')+x.n+'. Troque o tipo deles antes de excluir.');return}
  if(!confirm('Excluir o tipo '+x.n+'?'))return;
  tpGarante();S.tipos=S.tipos.filter(y=>y.k!=k);if(T==k)T='';AVF.tp=AVF.tp.filter(y=>y!=k);
  ev('Equipamentos','Tipo excluído: '+x.n);save();render();tpGerPinta();say('Tipo excluído')}
let TGV=-1;   // equipamento cujo Editar cadastro abriu a janela (Voltar volta para ele)
function tpGerHtml(){return `<h2>Tipos de equipamento</h2><div class="sub">Aparecem no cadastro, no filtro e na pesquisa avançada. Só dá para excluir um tipo que não tem equipamentos.</div>
  <div id="tgl">${TIPOS_EQ.map(x=>{const n=tpUsos(x);return `<div class="tgr" data-k="${esc(x.k)}"><div><b>${esc(x.t)}</b>${x.t!=x.n?`<div class="sub">No cadastro: ${esc(x.n)}</div>`:''}</div><span class="chip">${n} ${n==1?'equipamento':'equipamentos'}</span>${x.k=='acessorio'?'<span class="sub">Fixo</span>':`<button class="btn s" type="button" onclick="tpExclui(${jsv(x.k)})">Excluir</button>`}</div>`}).join('')}</div>
  <label for="tg_novo">Novo tipo</label><div class="tgn"><input id="tg_novo" autocomplete="off" maxlength="60" onkeydown="if(event.key=='Enter')tpGerAdd()"><button class="btn p" type="button" onclick="tpGerAdd()">Adicionar</button></div>
  <div class="act"><button class="btn" onclick="${TGV>=0?`eqCadDlg(${TGV})`:'close_()'}">${TGV>=0?'Voltar':'Fechar'}</button></div>`}
function tpGerDlg(volta=-1){if(!tpGere())return;TGV=volta;dlg(tpGerHtml())}
function tpGerPinta(){const d=$('#dlg');if(d.open&&d.querySelector('#tgl'))d.innerHTML=tpGerHtml()}
function tpGerAdd(){const i=$('#tg_novo');if(!i||!tpNovo(i.value))return;render();tpGerPinta();say('Tipo criado');$('#tg_novo')?.focus()}
// campo Tipo do cadastro: lista de escolha; tipo antigo fora da lista continua até alguém trocar
function eqTipoSel(id,atual,ficha){const L=TIPOS_EQ.map(x=>x.n),a=atual&&atual!='nan'?atual:'Sem tipo',fora=a!='Sem tipo'&&!L.includes(a),g=tpGere(),f=ficha?',1':'';
  return `<select id="${id}" onchange="eqTipoMuda('${id}'${f})">${fora?`<option value="${esc(a)}" selected>${esc(a)} (fora da lista)</option>`:''}<option value="Sem tipo"${a=='Sem tipo'?' selected':''}>Sem tipo</option>${L.map(n=>`<option value="${esc(n)}"${n==a?' selected':''}>${esc(n)}</option>`).join('')}${g?'<option value="__novo">+ Novo tipo…</option>':''}</select>`
    +(g?`<div id="${id}_nv" class="tgn" hidden><input id="${id}n" aria-label="Nome do novo tipo" autocomplete="off" maxlength="60" placeholder="Nome do novo tipo"><button class="btn s p" type="button" onclick="eqTipoCria('${id}'${f})">Adicionar tipo</button></div>`:'')}
function eqTipoMuda(id,ficha){const s=$('#'+id),nv=$('#'+id+'_nv');if(nv)nv.hidden=s.value!='__novo';if(s.value=='__novo'){$('#'+id+'n').focus();return}if(ficha&&$('#cn_ft'))$('#cn_ft').checked=TIPOS_FICHA.includes(s.value)}
function eqTipoCria(id,ficha){const k=tpNovo($('#'+id+'n').value);if(!k)return;tpPoe(id,tipoNome(k));$('#'+id+'_nv').hidden=true;$('#'+id+'n').value='';eqTipoMuda(id,ficha);say('Tipo criado')}
function tpPoe(id,v){const s=$('#'+id);if(!s)return;v=String(v||'').trim();const k=tipoChave(v),n=k?tipoNome(k):v||'Sem tipo';
  if(![...s.options].some(o=>o.value==n))s.insertBefore(new Option(n,n),s.querySelector('option[value="__novo"]'));s.value=n}
const tpValor=(id,antes)=>{const v=$('#'+id).value;return v=='__novo'?(antes||'Sem tipo'):v||'Sem tipo'};
const _tpHtmlG=tpHtml;tpHtml=function(){const h=_tpHtmlG();return tpGere()?h.replace('</h3>','</h3><button class="btn s" type="button" data-tk="gerir" onclick="tpGerDlg()">Gerenciar tipos</button>'):h};
const _vEqTg=V.eq;V.eq=function(){const h=_vEqTg();return tpGere()&&EQA=='mod'?h.replace(/(<select aria-label="Filtrar por tipo"[\s\S]*?<\/select>)/,'$1<button class="btn s" type="button" style="flex:0 0 auto" onclick="tpGerDlg()">Gerenciar tipos</button>'):h};
HELP.push({id:'tiposger',t:'Criar e excluir tipos de equipamento',k:'tipo tipos criar novo excluir apagar gerenciar lista cadastro equipamento',a:'Em <b>Equipamentos</b>, toque em <b>Gerenciar tipos</b> (em Modelos, na aba Tipos ou no Editar cadastro). Escreva o nome e toque em <b>Adicionar</b>. Para excluir, o tipo não pode ter nenhum equipamento: troque o tipo deles antes. <b>Acessório</b> é fixo. No Editar cadastro, a opção <b>+ Novo tipo…</b> cria e já escolhe. Só a Gestão, a Diretoria e os administradores criam e excluem.'});
const AVF={on:false,tp:[],mais:false,mk:'',esp:'',pa:'',liv:false};
const avfTem=()=>!!(AVF.tp.length||AVF.mk||AVF.liv);
// espécie e "serve em" só valem para acessório; sem = filtro que não conta (para os números dos botões)
function avfOk(e,sem){const x=tpDe(e),ac=x.tp[0]=='acessorio';
  return (sem=='tp'||!AVF.tp.length||x.tp.some(k=>AVF.tp.includes(k)))&&(sem=='mk'||!AVF.mk||x.marca==AVF.mk)&&(!ac||((!AVF.esp||x.esp==AVF.esp)&&(!AVF.pa||x.serve.has(AVF.pa))))&&(!AVF.liv||avUse(e.n,...avPer()).free>=AV.q)}
const avfBt=()=>{const n=AVF.tp.length+(AVF.mk?1:0)+(AVF.liv?1:0);return 'Pesquisa avançada'+(n?` (${n})`:'')};
function avfHtml(){if(!AVF.on)return '';
  const T=avTermos(),q=AV.s.trim(),txt=e=>e.n+' '+e.p+' '+tpBusca(e),B=EQ.filter(e=>!q||(T?T.some(t=>smart(t.d,txt(e))):smart(q,txt(e)))),semT=B.filter(e=>avfOk(e,'tp')),MK=[...new Set(B.filter(e=>avfOk(e,'mk')).map(e=>tpDe(e).marca).filter(Boolean))].sort();
  const ac=AVF.tp.includes('acessorio'),A=ac?EQ.filter(e=>tpDe(e).tp[0]=='acessorio'):[],SV=ac?[...new Set(A.flatMap(e=>[...tpDe(e).serve]))].sort((a,b)=>a.localeCompare(b,'pt')):[];
  const fc=(k,t,on,c)=>`<button class="fc${on?' on':''}" data-fk="${esc(k)}" aria-pressed="${!!on}" onclick="${c}">${esc(t)}</button>`,tipos=TIPOS_EQ.filter((x,i)=>AVF.mais||i<TIPOS_PRINCIPAIS||AVF.tp.includes(x.k));
  return `<div class="card avfc"><div class="hd" style="margin:0"><h3>Que tipo de equipamento?</h3>${avfTem()?'<button class="btn s" data-fk="limpa" onclick="avfLimpa()">Limpar filtros</button>':''}</div>
  <div class="avft">${tipos.map(x=>{const n=semT.filter(e=>tpDe(e).tp.includes(x.k)).length,on=AVF.tp.includes(x.k);return `<button data-fk="${x.k}" class="${on?'on':''}" aria-pressed="${on}" onclick="avfTp('${x.k}')">${x.t}<small>${n} ${n==1?'modelo':'modelos'}</small></button>`}).join('')}<button data-fk="mais" aria-expanded="${AVF.mais}" onclick="AVF.mais=!AVF.mais;avfPinta()">${AVF.mais?'Menos tipos':'Mais tipos'}<small>${AVF.mais?'Só os principais':'Energia, movimento…'}</small></button></div>
  <div class="avfr"><b>Situação</b><div class="fcs">${fc('liv',AV.q>1?'Só com '+AV.q+' livres':'Só o que está livre',AVF.liv,'avfLiv()')}</div>${MK.length>1||AVF.mk?`<b>Marca</b><div class="fcs">${MK.map(m=>fc('mk'+m,m,AVF.mk==m,`avfSet('mk',${jsv(m)})`)).join('')}</div>`:''}
  ${ac?`<b>Tipo de acessório</b><div class="fcs">${ESPECIES.filter(x=>A.some(e=>tpDe(e).esp==x)).map(x=>fc('es'+x,x,AVF.esp==x,`avfSet('esp',${jsv(x)})`)).join('')}</div><label for="avf_pa"><b>Serve em</b></label><select id="avf_pa" data-fk="pa" onchange="AVF.pa=this.value;avl()"><option value="">Qualquer equipamento</option>${SV.map(n=>`<option ${AVF.pa==n?'selected':''} value="${esc(n)}">${esc(n)}</option>`).join('')}</select>`:''}</div></div>`}
function avfPinta(){const d=$('#avf');if(!d)return;const a=document.activeElement,k=a&&d.contains(a)&&a.dataset.fk;d.innerHTML=avfHtml();const b=$('#avfb');if(b){b.textContent=avfBt();b.setAttribute('aria-expanded',AVF.on)}
  if(k){const e=[...d.querySelectorAll('[data-fk]')].find(x=>x.dataset.fk==k);if(e)e.focus({preventScroll:true})}}
function avfAbre(){AVF.on=!AVF.on;avfPinta()}
function avfTp(k){AVF.tp=AVF.tp.includes(k)?AVF.tp.filter(x=>x!=k):[...AVF.tp,k];if(!AVF.tp.includes('acessorio')){AVF.esp='';AVF.pa=''}if(AVF.mk&&!EQ.some(e=>avfOk(e)))AVF.mk='';avl()}
function avfSet(k,v){AVF[k]=AVF[k]==v?'':v;avl()}
function avfLiv(){AVF.liv=!AVF.liv;avl()}
function avfZera(){Object.assign(AVF,{tp:[],mk:'',esp:'',pa:'',liv:false})}
function avfLimpa(){avfZera();avl()}
const _logoutF=logout;logout=async function(){avfZera();AVF.on=false;resLimpa();return _logoutF()};
/* conferir os tipos, em Equipamentos: só onde a planilha diz outra coisa ou o nome não foi reconhecido */
const TPX=new Set(),TPE=new Map(),TPL=60;let TPU=null;   // desmarcados, trocados à mão, até 60 por vez, desfazer
const tpEsc=e=>TPE.has(e.n)?[TPE.get(e.n)]:tpDe(e).tp;
const tpPend=()=>{const o=k=>k?TIPOS_EQ.findIndex(x=>x.k==k):99;return EQ.filter(e=>tpDe(e).pend).sort((a,b)=>o(tpDe(a).tp[0])-o(tpDe(b).tp[0])||a.n.localeCompare(b.n,'pt'))};
const tpMarc=()=>tpPend().slice(0,TPL).filter(e=>!TPX.has(e.n)&&tpEsc(e).length);
function tpHtml(){const P=tpPend(),V=P.slice(0,TPL),m=tpMarc().length;
  return `<div class="card" id="tpl"><div class="ach"><h3>${P.length?`${P.length} ${P.length==1?'tipo':'tipos'} para conferir`:'Tudo conferido'}</h3>${P.length?`<div class="steps"><button class="btn s" data-tk="todos" onclick="tpTodos()">${m?'Desmarcar todos':'Marcar todos'}</button><button class="btn s p" data-tk="ok" onclick="tpAceita()" ${m?'':'disabled'}>Aceitar os marcados (${m})</button></div>`:''}</div>
  <div class="sub">${P.length?'O sistema sugere o tipo pelo nome. Confira, troque o que precisar e aceite. A pesquisa por tipo já usa a sugestão.':'Para trocar um tipo depois, abra o equipamento e toque em Editar cadastro.'}</div>
  ${V.map(e=>{const k=tpEsc(e)[0]||'';return `<div class="tpr"><input type="checkbox" data-tk="c${esc(e.n)}" aria-label="Marcar ${esc(e.n)}" ${k&&!TPX.has(e.n)?'checked':''} ${k?'':'disabled'} onchange="tpMarca(${jsv(e.n)},this.checked)"><div><button class="lk" onclick="eqDlg(${EQ.indexOf(e)})">${esc(e.n)}</button><div class="sub">Na planilha: ${esc(e.t||'Sem tipo')}</div></div><select data-tk="s${esc(e.n)}" aria-label="Tipo de ${esc(e.n)}" onchange="tpTroca(${jsv(e.n)},this.value)">${k?'':'<option value="">Escolha o tipo</option>'}${TIPOS_EQ.map(x=>`<option value="${x.k}" ${x.k==k?'selected':''}>${x.t}</option>`).join('')}</select></div>`}).join('')}${P.length>V.length?`<div class="sub acm">Mostrando ${V.length} de ${P.length}. Aceite estes e os próximos aparecem.</div>`:''}</div>`}
function tpPinta(){const d=$('#tpl'),a=document.activeElement,k=a&&a.dataset&&a.dataset.tk;if(!d)return;d.outerHTML=tpHtml();if(k){const e=[...document.querySelectorAll('#tpl [data-tk]')].find(x=>x.dataset.tk==k);if(e)e.focus({preventScroll:true})}}
function tpMarca(n,on){on?TPX.delete(n):TPX.add(n);tpPinta()}
function tpTroca(n,k){if(!k)return;TPE.set(n,k);TPX.delete(n);tpPinta()}
function tpTodos(){const V=tpPend().slice(0,TPL);tpMarc().length?V.forEach(e=>TPX.add(e.n)):V.forEach(e=>TPX.delete(e.n));tpPinta()}
function tpAceita(){if(!canCad())return;const L=tpMarc().map(e=>({e,k:tpEsc(e)}));if(!L.length)return;
  TPU=L.map(({e,k})=>({n:e.n,t:e.t,tp:e.tp,para:tipoNome(k[0])}));L.forEach(({e,k})=>{e.t=tipoNome(k[0]);e.tp=[...k];TPE.delete(e.n)});
  ev('Equipamentos',L.length==1?'Tipo conferido: '+L[0].e.n+' é '+L[0].e.t:'Tipos conferidos: '+L.length+' equipamentos');save();render();ACU=null;
  let b=$('#acdesf');if(!b){b=document.createElement('div');b.id='acdesf';b.className='cfdesf';b.setAttribute('role','status');document.body.appendChild(b)}
  b.innerHTML=`<span>${L.length==1?'Tipo aceito':L.length+' tipos aceitos'}</span><button class="btn s" onclick="tpDesfaz()">Desfazer</button>`;b.hidden=false;clearTimeout(acGrava.t);acGrava.t=setTimeout(()=>{b.hidden=true;TPU=null},10000)}
function tpDesfaz(){const u=TPU;TPU=null;const b=$('#acdesf');if(b)b.hidden=true;if(!u||!canCad())return;let k=0;
  u.forEach(v=>{const e=EQ.find(x=>x.n==v.n);if(!e||e.t!=v.para)return;k++;e.t=v.t;if(v.tp)e.tp=v.tp;else delete e.tp});
  if(k){ev('Equipamentos','Conferência de tipos desfeita: '+k);save();render()}say(k==u.length?'Desfeito':'Desfeito em parte: o tipo mudou nesse meio tempo. Confira')}
HELP.push({id:'tipos',t:'Pesquisa avançada por tipo de equipamento',k:'pesquisa avancada tipo tipos painel paineis focal focais fresnel hmi tubular tapete acessorio acessorios marca livre serve filtro conferir disponibilidade',a:'Em <b>Disponibilidade → Pesquisa avançada</b>, escolha um ou mais tipos (painéis, focais, fresnéis, HMIs, acessórios…). Dá para juntar com o nome, a marca e mostrar só o que está livre no período. Em acessórios, escolha também em qual equipamento ele serve. O tipo vem do nome do equipamento; em <b>Equipamentos → Tipos</b>, Gestão e Estoque conferem e corrigem as sugestões.'});
HELP.push({id:'buscares',t:'Buscar reservas por mês, semana ou dia',k:'buscar busca reserva reservas calendario mes semana dia data periodo amanha hoje sai volta janeiro procurar',a:'Em <b>Reservas</b>, escolha <b>Mês, Semana ou Dia</b> no calendário e se a reserva está fora, sai ou volta naquele período. Também dá para escrever direto: <b>skypanel janeiro</b>, <b>sai amanhã</b>, <b>volta 23/12</b>. Os números nas abas mostram onde a busca achou. No calendário, o ponto marca dia com reserva; o traço, dia com três ou mais.'});

/* ===== expedição enxuta: Itinerário, Histórico e Chat viram botões com pop-up (2026-12-22) ===== */
// Na página ficam só o status (aviso da fase e etapas) e a conferência. Enquanto a tela é desenhada (EXB),
// itCard e histHtml devolvem vazio e o chat da RM devolve uma marca, retirada no fim.
IC.hist='<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
let EXB=0,EXPOP=null,EXRD={};try{EXRD=JSON.parse(localStorage.getItem(KEY+'exrd'))||{}}catch(e){}
const EXMK='\u0001exchat\u0001',EXPT={it:'Itinerário e acompanhamento',hi:'Histórico da RM',ch:'Chat desta expedição'};
const _itCardB=itCard;itCard=function(x){return EXB?'':_itCardB(x)};
const _histHtmlB=histHtml;histHtml=function(x){return EXB?'':_histHtmlB(x)};
const _chatBoxB=chatBox;chatBox=function(ch,s){return EXB&&s=='x'?EXMK:_chatBoxB(ch,s)};
const exMsgs=x=>M.filter(m=>m.ch=='RM '+x.rm);
const exNovas=x=>exMsgs(x).filter(m=>m.by!=me()&&m.ts>(EXRD[x.rm]||0)).length;
function exLido(x){const L=exMsgs(x);EXRD[x.rm]=Math.max(Date.now(),...L.map(m=>m.ts||0));try{localStorage.setItem(KEY+'exrd',JSON.stringify(EXRD))}catch(e){}}
function itSum(x){const it=itOf(x),n=it.trechos.length;return it.tr=='cliente'?'Transporte do cliente':'Nosso transporte · '+(n?it.trechos[n-1].k+' ('+n+'/'+TRE.length+')':'nenhum trecho marcado')}
function exBar(x){const it=itOf(x),n=it.trechos.length,H=rmHist(x),C=exMsgs(x).length,nv=exNovas(x);
  return `<div id="exbt" class="exbt"><div class="exbg"><button type="button" class="exb" aria-haspopup="dialog" onclick="exPop('it')">${ic('exp')}<span><b>Itinerário</b><small>${esc(itSum(x))}</small></span></button>${it.tr!='cliente'&&n<TRE.length?'<button type="button" class="btn p s exmk" onclick="itMark()">Marcar agora</button>':''}</div>
  <button type="button" class="exb" aria-haspopup="dialog" onclick="exPop('hi')">${ic('hist')}<span><b>Histórico</b><small>${H.length?H.length+' registro'+(H.length>1?'s':'')+' · último '+hm(H[H.length-1].ts):'Sem registros'}</small></span></button>
  <button type="button" class="exb" aria-haspopup="dialog" onclick="exPop('ch')">${ic('chat')}<span><b>Chat</b><small>${C?C+(C>1?' mensagens':' mensagem'):'Sem mensagens'}</small></span>${nv?`<b class="exn" aria-label="${nv} nova${nv>1?'s':''}">${nv}</b>`:''}</button></div>`}
function exPopHtml(k,x){
  if(k=='it'){const c=ITC;ITC=false;let h;try{h=_itCardB(x)}finally{ITC=c}return h.replace(/<div class="ith">[\s\S]*?<\/div>/,'').replace('<div class="card itc">','<div class="expi">')}
  if(k=='hi'){const h=_histHtmlB(x);return h?h.replace(/^<details class="card"><summary[\s\S]*?<\/summary>/,'<div class="exhi">').replace(/<\/details>$/,'</div>'):'<div class="empty">Sem registros.</div>'}
  return _chatBoxB('RM '+x.rm,'x')}
function exPop(k){const x=EX(cx);if(!x||!EXPT[k])return;
  dlg(`<h2>${EXPT[k]}</h2><div id="expb">${exPopHtml(k,x)}</div><div class="act"><button class="btn" onclick="close_()">Fechar</button></div>`);EXPOP=k;
  if(k=='ch'){exLido(x);exBarPinta();const l=$('#dlg .ml');if(l)l.scrollTop=l.scrollHeight}}
function exBarPinta(){if(view!='exd')return;const x=EX(cx),b=$('#exbt');if(x&&b)b.outerHTML=exBar(x)}
const _dlgB=dlg;dlg=function(h){EXPOP=null;_dlgB(h)};
$('#dlg').addEventListener('close',()=>{const k=EXPOP;EXPOP=null;if(k=='ch'){const x=EX(cx);if(x)exLido(x);exBarPinta()}});
const _mlB=ml;ml=function(){_mlB();if(view!='exd')return;const x=EX(cx);if(!x)return;if(EXPOP=='ch'&&$('#dlg').open)exLido(x);exBarPinta()};
// pop-up do itinerário ou do histórico aberto: redesenha junto com a tela (o do chat se atualiza pelo ml)
const _renderB=render;render=function(){_renderB();if(!EXPOP||EXPOP=='ch'||!$('#dlg').open)return;const x=view=='exd'&&EX(cx),b=$('#expb');if(!x){close_();return}if(!b)return;
  const ab=[...b.querySelectorAll('details')].map(d=>d.open),st=$('#dlg').scrollTop;b.innerHTML=exPopHtml(EXPOP,x);b.querySelectorAll('details').forEach((d,i)=>{if(ab[i])d.open=true});
  dlgA11y();$('#dlg').scrollTop=st};
const _exdB=V.exd;V.exd=function(){const x=EX(cx);if(!x)return _exdB();EXB=1;let h;try{h=_exdB()}finally{EXB=0}
  h=h.replace('<div class="card"><h3>Chat desta expedição</h3>'+EXMK+'</div>','').split(EXMK).join('');
  let i=h.indexOf('<div class="rmb');if(i<0)i=h.indexOf('<div class="card');return i<0?h+exBar(x):h.slice(0,i)+exBar(x)+h.slice(i)};
{const h=HELP.find(e=>e.id=='exp');if(h){h.k+=' itinerario historico chat botao botoes topo janela popup';h.a+='<br><b>Itinerário, Histórico e Chat</b> ficam em botões no topo da expedição, antes do status. Cada um abre uma janela. Ao lado do Itinerário, <b>Marcar agora</b> registra o próximo trecho sem abrir a janela. A bolinha no Chat mostra as mensagens novas.'}}

/* mensagens do sistema sempre visíveis, também por cima de um pop-up aberto (2026-12-22) */
// a janela (<dialog>) fica numa camada acima da página e o fundo dela embaça o resto; a mensagem entra
// nessa mesma camada (popover) e, ao abrir uma janela com a mensagem na tela, volta para a frente
function toastTopo(){const t=$('#toast');if(!t||!t.showPopover||!t.classList.contains('on'))return;try{if(t.matches(':popover-open'))t.hidePopover();t.showPopover()}catch(e){}}
const _sayT=say;say=function(m){const t=$('#toast');if(t)t.classList.add('on');toastTopo();_sayT(m)};
const _dlgT=dlg;dlg=function(h){_dlgT(h);toastTopo()};

/* ===== conferência de retorno nova (2026-12-22) =====
   Kit: o equipamento só fica Confirmado com todos os acessórios decididos (separação, saída e retorno).
   Quantidade de volta à da RM desliga o alerta (vira Confirmado). Quantidade só muda até a saída.
   No retorno: Confirmado, Devolução parcial e Registrar B.O. (sem Cancelado, Observações e "Não encontrei").
   Antes do prazo registra um item por vez; na data (ou depois) confere tudo e Finaliza sem pendência.
   Devolução parcial "ainda com o cliente": registrada a parte que voltou, a linha volta a esperar o resto (t.rv). */
const retCedo=x=>!!(x&&x.rp&&td()<x.rp);
const retEsp=(x,t,idx)=>Math.max(0,(idx=='m'?t.qty:accQ(x,t,idx))-((t.rv||{})[idx]||0));
function kitFalta(x,t,k){const L=lines(Object.assign({},x,{items:[t]}),k).filter(l=>l.idx!='m');return{n:L.length,f:L.filter(l=>!l.L).length}}
const kitMsg=f=>'Confira os acessórios antes de confirmar ('+(f.n-f.f)+' de '+f.n+')';
const _lnConfK=lnConf;lnConf=function(tid,idx){if(idx=='m'&&canExp()){const c=lnCtx(tid,idx);
  if(c.t&&lnEdit(c.x)&&!(c.L&&c.L.st=='conf')){const f=kitFalta(c.x,c.t,c.k);if(f.f){say(kitMsg(f));return}}}return _lnConfK(tid,idx)};
// quantidade: só até a saída; de volta à da RM, a linha vira Confirmado (ou pendente, se o kit ainda não foi conferido)
const _lnQtdK=lnQtd;lnQtd=function(tid,idx){const c=lnCtx(tid,idx);if(c.t&&c.k=='r'){say('No retorno a quantidade não muda: use Devolução parcial');return}return _lnQtdK(tid,idx)};
const _lnQtdGoK=lnQtdGo;lnQtdGo=function(tid,idx){const c=lnCtx(tid,idx);if(!c.t)return;if(c.k=='r'){close_();say('No retorno a quantidade não muda: use Devolução parcial');return}
  const q=Math.max(0,parseInt($('#lq').value)||0),base=c.L&&c.L.q0!=null?c.L.q0:idx=='m'?c.t.qty:accQ(c.x,c.t,idx);
  if(q!=base)return _lnQtdGoK(tid,idx);
  if(idx=='m'){if(q>c.t.qty){const f=livreTrava(c.t.eq,c.x.sp||td(),c.x.rp||c.x.sp||td());if(f+c.t.qty<q){say('Só há '+Math.max(0,f+c.t.qty)+' disponível');return}}c.t.qty=q;delete c.t.oq}
  const kf=idx=='m'&&kitFalta(c.x,c.t,c.k).f>0;
  lnApply(c.x,c.t,idx,c.k,kf?null:{st:'conf',by:me(),ts:Date.now()});close_();say(kf?'Quantidade da RM de novo: confira os acessórios para confirmar':'Quantidade da RM de novo: Confirmado')};
const _lnCancK=lnCanc;lnCanc=function(tid,idx){const c=lnCtx(tid,idx);if(c.t&&c.k=='r'){say('No retorno não há Cancelado: use Devolução parcial ou Registrar B.O.');return}return _lnCancK(tid,idx)};
const _lnObsK=lnObs;lnObs=function(tid,idx){const c=lnCtx(tid,idx);if(c.t&&c.k=='r')return retBO(tid,idx);return _lnObsK(tid,idx)};
const _lnNaoK=lnNao;lnNao=function(tid,idx){const c=lnCtx(tid,idx);if(c.t&&c.k=='r'){say('No retorno use Devolução parcial');return}return _lnNaoK(tid,idx)};
/* Devolução parcial */
let RPC='cli';
function retParc(tid,idx){if(!canExp()){say('Só o setor Expedição (ou a Gestão) pode conferir as linhas');return}const c=lnCtx(tid,idx);if(!c.t||!lnEdit(c.x)||c.k!='r')return;
  const tot=retEsp(c.x,c.t,idx),v=(t=>t?t[idx]||0:0)(c.t.rv),cur=c.L&&c.L.parc?c.L.q:Math.max(0,tot-1);RPC=c.L&&c.L.parc||'cli';
  const op=(r,t,s)=>`<button class="btn rpo ${RPC==r?'on':''}" aria-pressed="${RPC==r}" data-r="${r}" onclick="retParcR('${r}')"><b>${t}</b><span>${s}</span></button>`;
  dlg(`<h2>Devolução parcial</h2><div class="sub">${esc(lnName(c.t,idx))} · ${v?'já voltaram '+v+' · ':''}esperado agora: ${tot}</div><label for="pv">Quantos voltaram agora?</label><input id="pv" type="number" min="0" max="${Math.max(0,tot-1)}" step="1" value="${cur}">
  <label>E o que não voltou?</label><div class="rpl">${op('cli','Ainda está com o cliente','Volta depois; fica na aba Retorno esperando.')}${op('falta','Não vai voltar (faltou)','Abre ocorrência, como hoje.')}</div>
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="retParcGo(${jsv(tid)},${jsv(idx)})">Salvar</button></div>`)}
function retParcR(r){RPC=r;document.querySelectorAll('#dlg .rpo').forEach(b=>{const on=b.dataset.r==r;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)})}
function retParcGo(tid,idx){const c=lnCtx(tid,idx);if(!c.t||c.k!='r')return;const tot=retEsp(c.x,c.t,idx),v=parseInt($('#pv').value,10);
  if(!(v>=0&&v<tot)){say(tot>0?'Informe de 0 a '+(tot-1):'Nada a devolver nesta linha');return}const resto=tot-v;
  lnApply(c.x,c.t,idx,'r',{st:'qtd',q0:tot,q:v,parc:RPC,o:'Voltou '+v+' de '+tot+' · '+resto+(RPC=='cli'?' ainda com o cliente':' faltou (ocorrência)'),by:me(),ts:Date.now()});close_();say('Devolução parcial salva')}
/* registro do retorno: só as linhas do item (antes do prazo) ou todas; o resto que ficou com o cliente volta a esperar */
const retBOde=(x,t,idx)=>S.bo.filter(b=>b.ln==lnKey(x,t,idx,'r')&&b.st!='Fechado');
retRegister=function(x,trouxe,recebeu,final,soT){const L=retLines(x).filter(l=>!soT||l.t===soT);if(!L.length&&!final)return null;
  const id='R'+Date.now().toString(36),r={id,ts:Date.now(),trouxe,recebeu,early:retCedo(x),final:!!final,lines:[]};if(soT)r.item=soT.eq;
  L.forEach(l=>{const t=l.t,idx=l.idx,ln=l.L,main=idx=='m',name=main?t.eq:kitOf(t.eq,t)[+idx][0];
    const exp=ln.q0!=null?ln.q0:retEsp(x,t,idx),client=ln.st=='canc'&&ln.m=='Cancelado pelo cliente',cli=ln.st=='qtd'&&ln.parc=='cli';
    const got=client?exp:ln.st=='canc'?0:ln.st=='qtd'?ln.q:exp,resto=Math.max(0,exp-got),miss=cli?0:resto;
    r.lines.push({eq:t.eq,idx,name,exp,got,miss,cli:cli?resto:0,st:ln.st,m:ln.m||'',o:ln.o||''});
    if(cli){t.rv=Object.assign({},t.rv,{[idx]:((t.rv||{})[idx]||0)+got});putL(t,idx,'r',null);if(main)t.ret=t.rv.m;else{t.ck_r=t.ck_r||{};t.ck_r[idx]=false}return}   // o que voltou já conta no estoque
    ln.rd=id;
    if(main){t.ret=t.qty;
      if(ln.st=='canc'&&!client){t.boDone=true;openBO({eq:t.eq,unit:t.unit,rm:x.rm,qty:t.qty,desc:(ln.m||'Não devolvido')+' · RM '+x.rm});S.bo[0].exid=x.id}
      else if(!client){t.retDone=true;if(!retBOde(x,t,idx).length)_retItem10(x,t);if(miss>0){openBO({eq:t.eq,qty:miss,rm:x.rm,desc:'Faltou na devolução ('+miss+' un) · RM '+x.rm});S.bo[0].exid=x.id}}}
    else if(!client&&(miss>0||(ln.st=='canc'))){const m=ln.m=='Manutenção';remBO({eq:t.eq,rm:x.rm,qty:Math.max(1,miss),exid:x.id,desc:(m?'Acessório avariado: ':'Acessório faltando: ')+name+(miss?' ('+miss+')':'')});if(!m)fkAdd(t.eq,idx,name,Math.max(1,miss),x,id)}});
  x.rets=x.rets||[];x.rets.push(r);xlog(x,'Retorno '+(final?'final':'parcial')+' registrado'+(soT?' · '+soT.eq:'')+' · '+r.lines.length+' linha(s)');ev('RM '+x.rm,'Retorno '+(final?'final':'parcial')+' · trouxe '+(trouxe||'—')+' · recebeu '+(recebeu||'—'));save();return r};
// pronto para registrar: equipamento e kit decididos e alguma linha ainda não registrada
function retPronto(x,t){const L=lines(Object.assign({},x,{items:[t]}),'r');return L.length>0&&L.every(l=>l.L)&&L.some(l=>!l.L.rd)}
function retItemDlg(tid){const x=EX(cx),t=x&&x.items.find(i=>i.id==tid);if(!t||!exNeed())return;if(!retPronto(x,t)){say('Confira o equipamento e todos os acessórios antes de registrar');return}
  dlg(`<h2>Registrar devolução</h2><div class="sub">${esc(t.eq)} · ${retCedo(x)?'antes do prazo ('+fd(x.rp)+')':'dentro do prazo'}</div><label for="rt">Quem trouxe</label><input id="rt" value="${esc(x.dev_by||'')}"><label for="rr2">Quem recebeu</label><input id="rr2" value="${esc(me())}"><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="retItemGo(${jsv(tid)})">Registrar</button></div>`)}
function retItemGo(tid){const x=EX(cx),t=x&&x.items.find(i=>i.id==tid),a=$('#rt').value.trim(),b=$('#rr2').value.trim();if(!t)return;if(!a||!b){say('Informe quem trouxe e quem recebeu');return}
  const r=retRegister(x,a,b,false,t);close_();render();if(r){const m=r.lines.find(l=>l.idx=='m');say('Devolução registrada: '+(m?m.got+'× ':'')+t.eq)}}
/* Finalizar: só sem pendência (nada a conferir, nada com o cliente; antes do prazo, tudo registrado). Ocorrências abertas não seguram. */
function retBloq(x){const L=lines(x,'r'),its=[...new Set(L.map(l=>l.t))],
    cli=its.filter(t=>L.some(l=>l.t===t&&(l.L?l.L.parc=='cli'&&!l.L.rd:((t.rv||{})[l.idx]||0)>0))).length,
    pend=its.filter(t=>L.some(l=>l.t===t&&!l.L)).length;
  if(cli)return cli+' item(ns) com parte ainda com o cliente: a RM fica aberta até voltar.';
  if(pend)return 'Faltam '+pend+' item(ns) para conferir (equipamento e acessórios).';
  if(retCedo(x)&&L.some(l=>!l.L.rd))return 'Antes do prazo: registre cada item conferido (Registrar devolução deste item) para finalizar.';
  return ''}
exClose=function(){const x=EX(cx);if(!x||!exNeed())return;const b=retBloq(x);if(b){say(b);return}const bos=S.bo.filter(o=>o.exid==x.id&&o.st!='Fechado');
  dlg(`<h2>Finalizar retorno · RM ${esc(x.rm)}</h2><div class="sub">Todos os itens foram conferidos.</div>
  ${bos.length?`<label>Ocorrências em aberto (${bos.length})</label>${bos.map(o=>`<div class="row c" onclick="boDlg(${jsv(o.id)})"><div class="m"><b>${nm(o.eq)}</b><span>${esc(o.desc)}</span></div><span class="chip bad">Pendente</span></div>`).join('')}<div class="sub">As ocorrências continuam abertas até serem resolvidas.</div>`:''}
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="exCloseGo()">Encerrar RM</button></div>`)};
exCloseGo=function(){const x=EX(cx);if(!x)return;const b=retBloq(x);if(b){close_();say(b);return}
  retRegister(x,x.dev_by||'',me(),true);x.items.forEach(t=>{if(!t.er)t.er='OK'});close_();advBase();xlog(x,'RM encerrada'+(S.bo.some(o=>o.exid==x.id&&o.st!='Fechado')?' com pendências':''));save();render()};
/* Registrar B.O. (no lugar de Observações, no retorno): quantas peças, tipo, descrição, foto; depois confirma e avisa */
let BOR=null;
function retBO(tid,idx){if(!canExp()){say('Só o setor Expedição (ou a Gestão) pode conferir as linhas');return}const c=lnCtx(tid,idx);if(!c.t||!lnEdit(c.x)||c.k!='r')return;
  BOR={tid,idx,tot:Math.max(1,retEsp(c.x,c.t,idx)),q:1,tipo:'Avaria',desc:'',foto:null,passo:1};retBOPinta()}
function retBOLe(){const b=BOR;if(!b||b.passo!=1)return;const q=parseInt(($('#boq')||{}).value,10);b.q=q>=1?Math.min(q,b.tot):1;b.desc=(($('#bod')||{}).value||'').trim();const f=$('#bof');if(f&&f.files&&f.files[0])b.foto=f.files[0]}
const retBOResumo=(b,n)=>b.q+'× '+n+' · '+b.tipo+(b.desc?' · '+b.desc:'')+(b.foto?' · com foto':'');
function retBOPinta(){const b=BOR,c=b&&lnCtx(b.tid,b.idx);if(!c||!c.t)return;const n=lnName(c.t,b.idx);
  const top=`<h2>Registrar B.O.</h2><div class="sub">${esc(n)} · RM ${esc(c.x.rm)} · devolução</div>`;
  if(b.passo==1)dlg(`${top}<label for="boq">Quantas peças com problema?</label><input id="boq" type="number" min="1" max="${b.tot}" step="1" value="${b.q}"><div class="sub">de ${b.tot}</div>
  <label>O que aconteceu?</label><div class="steps bot" role="group" aria-label="Tipo">${['Avaria','Peça faltando','Outro'].map(t=>`<button class="btn s ${b.tipo==t?'p':''}" aria-pressed="${b.tipo==t}" data-t="${t}" onclick="retBOTipo(${jsv(t)})">${t}</button>`).join('')}</div>
  <label for="bod">Descrição</label><textarea id="bod" placeholder="Ex.: lente trincada, cabo cortado">${esc(b.desc)}</textarea>
  <label for="bof">Foto</label><input id="bof" type="file" accept="image/*">${b.foto?`<div class="sub">Foto anexada: ${esc(b.foto.name||'imagem')}</div>`:''}
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="retBOSegue()">Registrar</button></div>`);
  else dlg(`${top}<div class="rmb bad" role="status"><b>${esc(retBOResumo(b,n))}</b></div><div class="sub">Ao confirmar, a Manutenção e a Gestão recebem uma notificação e um alerta. O B.O. entra em Ocorrências como Em triagem.</div>
  <div class="act"><button class="btn" onclick="retBOVolta()">Voltar e corrigir</button><button class="btn p" onclick="retBOGo()">Confirmar e avisar</button></div>`)}
function retBOTipo(t){retBOLe();BOR.tipo=t;document.querySelectorAll('#dlg .bot button').forEach(e=>{const on=e.dataset.t==t;e.classList.toggle('p',on);e.setAttribute('aria-pressed',on)})}
function retBOSegue(){retBOLe();const b=BOR;if(!b)return;if(b.tipo=='Outro'&&!b.desc){say('Descreva o que aconteceu');return}b.passo=2;retBOPinta()}
function retBOVolta(){if(!BOR)return;BOR.passo=1;retBOPinta()}
function retBOGo(){const b=BOR;if(!b)return;const c=lnCtx(b.tid,b.idx);if(!c.t)return;const n=lnName(c.t,b.idx),main=b.idx=='m',
    desc='B.O. na devolução · '+b.tipo+' · '+b.q+'× '+n+(b.desc?' · '+b.desc:'')+' · RM '+c.x.rm;
  const id=main?openBO({eq:c.t.eq,unit:c.t.unit,rm:c.x.rm,qty:b.q,desc}):remBO({eq:c.t.eq,rm:c.x.rm,qty:b.q,exid:c.x.id,desc}),bo=S.bo.find(o=>o.id==id);
  if(bo){bo.exid=c.x.id;bo.ln=lnKey(c.x,c.t,b.idx,'r');bo.tipo=b.tipo;bo.dsc=b.desc;bo.foto=!!b.foto;if(!main)bo.acc=((kitOf(c.t.eq,c.t)||[])[+b.idx]||[''])[0]}
  postSys('Manutenção',desc);   // a Gestão já recebe o aviso de triagem do próprio B.O.
  xlog(c.x,'B.O. registrado: '+desc);const f=b.foto;BOR=null;save();close_();render();say('B.O. registrado: Manutenção e Gestão avisadas');
  if(f)addPh({files:[f]},c.x.id,c.t.id,'retorno',()=>{save();render()})}
/* linha: botões do retorno, trava do kit, devolução parcial, B.O. e "Registrar devolução deste item" */
const RIC={parc:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h10M10 7l5 5-5 5"/><path d="M19 5v14"/></svg>',bo:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l9 16H3z"/><path d="M12 10v4.5M12 17.2v.3"/></svg>'};
const _lnRowK=lnRow;lnRow=function(x,t,idx,k,ed){let h=_lnRowK(x,t,idx,k,ed);const L=getL(t,idx,k);
  if(idx=='m'&&h.includes('class="b-conf')&&!(L&&L.st=='conf')){const f=kitFalta(x,t,k);
    if(f.f)h=h.replace(/<button class="b-conf([^"]*)"([^>]*?)title="Confirmado">/,(m,a,b)=>`<button class="b-conf${a} trv" aria-disabled="true"${b}title="${kitMsg(f)}">`)}
  if(k!='r')return h;
  const sk=t.rv&&t.rv[idx];
  if(L&&L.parc)h=h.replace(/<span class="lt qtd">[^<]*<\/span>/,'<span class="lt qtd">Devolução parcial</span>').replace(/<div class="sub">Quantidade: [^<]*<b>[^<]*<\/b><\/div>/,'');
  if(!(L&&L.rd)){const q=retEsp(x,t,idx);h=h.replace(/<span class="nmx">\d+×/,'<span class="nmx">'+q+'×');
    if(sk)h=h.replace(/(<div class="lh">[\s\S]*?<\/div>)/,'$1'+`<div class="sub">Já voltaram ${sk} · ${q} ainda com o cliente</div>`)}
  h=h.replace(/<button class="b-(qtd|canc|obs)[^"]*"[^>]*>[\s\S]*?<\/button>/g,'').replace(/<button class="btn s" onclick="lnNao\([^)]*\)">Não encontrei<\/button>/,'');
  if(h.includes('class="b-conf'))h=h.replace(/(<button class="b-conf[\s\S]*?<\/button>)/,'$1'+`<button class="b-parc tx ${L&&L.parc?'on':''}" onclick="retParc(${jsv(t.id)},${jsv(idx)})" aria-label="Devolução parcial" title="Devolução parcial">${RIC.parc}<span>Devolução parcial</span></button><button class="b-bo tx" onclick="retBO(${jsv(t.id)},${jsv(idx)})" aria-label="Registrar B.O." title="Registrar B.O.">${RIC.bo}<span>Registrar B.O.</span></button>`);
  const bos=retBOde(x,t,idx);
  if(bos.length)h=h.replace(/(<div class="lh">[\s\S]*?<\/div>)/,'$1'+bos.map(b=>`<div class="sub bor">B.O. registrado: ${b.qty}× ${esc(String(b.tipo||'ocorrência').toLowerCase())}${b.dsc?' ('+esc(b.dsc)+')':''} · Manutenção e Gestão avisadas</div>`).join(''));
  if(idx=='m'&&x.phase=='CONFERINDO_RETORNO'&&canExp()){const X=EX(cx)||x;if(retCedo(X)&&retPronto(X,t))h=h.replace('<div class="lb">',()=>`<div class="lb"><button class="btn s p rgi" onclick="retItemDlg(${jsv(t.id)})">Registrar devolução deste item</button>`)}
  return h};
// cartão: sem o "Registrar retorno" geral; no retorno, a regra do dia e o que falta para finalizar
const _itemsCardK=itemsCard;itemsCard=function(x){let h=_itemsCardK(x).replace(/<button class="btn s( p)?" onclick="exRetDlg\(\)">Registrar retorno<\/button>/g,'');
  if(x.phase!='CONFERINDO_RETORNO')return h;const X=EX(cx)||x,b=retBloq(X);h=h.replace(/(\d+) qtd alterada/g,(m,n)=>n+' devolução parcial');
  return h.replace('</h3>',()=>`</h3><div class="sub retfx" role="status"><b>${retCedo(X)?'Antes do prazo ('+fd(X.rp)+'): confira e registre um item por vez.':'Na data: confira tudo e finalize quando não houver pendência.'}</b> ${esc(b||'Nada pendente: pode finalizar.')}</div>`)};
(()=>{const h=HELP.find(e=>e.id=='exp');if(h){h.k+=' devolucao parcial bo b.o. registrar devolucao kit acessorios cliente';h.a+=' <b>Kit:</b> o equipamento só fica Confirmado depois que todos os acessórios foram decididos. A quantidade só muda até a conferência de saída; se voltar à da RM, a linha fica Confirmada. <b>No retorno</b> cada linha tem Confirmado, <b>Devolução parcial</b> (quantos voltaram e se o resto ainda está com o cliente ou não vai voltar) e <b>Registrar B.O.</b> (avisa Manutenção e Gestão). Antes do prazo, registre um item por vez em "Registrar devolução deste item"; na data, confira tudo e use Finalizar retorno, que só libera sem pendência.'}})();
/* exclusão de item da expedição só pela Gestão ou pela Diretoria (decisão do dono, 2026-12-23). Banco: 0017_exclusao_gestao.sql
   Antes da saída: Retirar, Cancelado e diminuir a quantidade viram "Excluir" (Gestão/Diretoria, 2 passos, explicação obrigatória)
   ou "Pedir exclusão" (Expedição, Locação, Comercial). Pedido em aberto (t.exq[idx]) trava a RM até alguém decidir. */
const exclPode=()=>!!U&&(U.f=='Gestão'||U.f=='Diretoria'||!!U.admin);
const exclPede=()=>!exclPode()&&(canAcr()||canExp());
const EXCL_MOT=['Quebrado ou com defeito','Não está no estoque','Cliente pediu para tirar','Troca por outro equipamento','Outro'];
const exclCanc=m=>({'Quebrado ou com defeito':'Manutenção','Não está no estoque':'Faltante'})[m]||'Cancelado pelo cliente';
const exclAntes=x=>!!x&&ANTES_SAIDA.includes(x.phase);
const exclNome=(t,idx)=>idx=='m'?t.eq:((kitOf(t.eq,t)||[])[+idx]||[''])[0];
function exclQtd(x,t,idx){const L=getL(t,idx,phk(x));if(idx=='m')return t.qty;return L&&L.st=='qtd'&&L.q!=null?L.q:accQ(x,t,idx)}
const exclPedidos=x=>{const L=[];((x&&x.items)||[]).forEach(t=>Object.entries(t.exq||{}).forEach(([idx,p])=>{if(p)L.push({t,idx,p})}));return L};
const exclRadios=(nm,L,v)=>`<div class="exo-l">${L.map(o=>`<label class="exo"><input type="radio" name="${nm}" value="${esc(o)}" ${o==v?'checked':''}> ${esc(o)}</label>`).join('')}</div>`;
const exclVal=nm=>{const r=document.querySelector(`input[name="${nm}"]:checked`);return r?r.value:''};
let EXCD=null,EXCL_CTX=null;
function exclCtx(tid,idx){const x=EX(cx),t=x&&x.items.find(i=>i.id==tid);return x&&t?{x,t,idx:String(idx)}:null}
// pedir exclusão (Expedição, Locação, Comercial)
function exclPedDlg(tid,idx,pre){const c=exclCtx(tid,idx);if(!c)return;if(!exclPede())return say('Sem permissão para pedir exclusão');const tot=exclQtd(c.x,c.t,c.idx);
  dlg(`<h2>Pedir exclusão</h2><div class="sub">RM ${esc(c.x.rm)} · ${esc(exclNome(c.t,c.idx))} · ${tot} na RM. Só a Gestão ou a Diretoria tiram equipamento da expedição: elas recebem o seu pedido e decidem. A RM não sai enquanto o pedido estiver aberto.</div>
  <label for="exq">Quantas tirar (de 1 a ${tot})</label><input id="exq" type="number" min="1" max="${tot}" value="${Math.min(tot,(pre&&pre.q)||tot)}">
  <label>Motivo</label>${exclRadios('exm',EXCL_MOT,'')}
  <label for="exx">Explique o que aconteceu (obrigatório)</label><textarea id="exx" placeholder="Ex.: a lente caiu na separação e o foco travou"></textarea>
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="exclPedGo(${jsv(tid)},${jsv(String(idx))})">Enviar pedido</button></div>`)}
function exclPedGo(tid,idx){const c=exclCtx(tid,idx);if(!c)return;const tot=exclQtd(c.x,c.t,c.idx),q=parseInt($('#exq').value)||0,m=exclVal('exm'),ex=($('#exx').value||'').trim();
  if(q<1||q>tot)return say('Informe de 1 a '+tot);if(!m)return say('Escolha o motivo');if(ex.replace(/\s/g,'').length<15)return say('Explique o que aconteceu com pelo menos 15 letras');
  const nome=exclNome(c.t,c.idx);c.t.exq=c.t.exq||{};c.t.exq[c.idx]={q,m,x:ex,por:me(),setor:U.f,ts:Date.now()};
  xlog(c.x,'Pedido de exclusão: '+q+'× '+nome+' · '+m+' · '+ex+' · por '+me());
  ['Gestão','Diretoria'].forEach(s=>postSys(s,'Pedido de exclusão · RM '+c.x.rm+': '+q+'× '+nome+' · '+m+' — '+ex+' · por '+me()+' ('+U.f+'). A RM não sai até a Gestão ou a Diretoria decidir.'));
  save();close_();render();say('Pedido enviado à Gestão e à Diretoria')}
// excluir (Gestão, Diretoria): passo 1 perguntas, passo 2 resumo e confirmação
function exclDlg(tid,idx,pre,volta){const c=exclCtx(tid,idx);if(!c)return;if(!exclPode())return say('Só a Gestão ou a Diretoria tiram equipamento da expedição: use Pedir exclusão');
  const tot=exclQtd(c.x,c.t,c.idx),p=(c.t.exq||{})[c.idx];EXCD=Object.assign({tid,idx:c.idx,q:p?p.q:tot,m:p?p.m:'',x:'',av:'',sub:''},volta&&EXCD&&EXCD.tid==tid&&EXCD.idx==c.idx?EXCD:{},pre||{});
  dlg(`<h2>Excluir item da expedição</h2><div class="sub">RM ${esc(c.x.rm)} · ${esc(exclNome(c.t,c.idx))} · ${tot} na RM · passo 1 de 2</div>
  ${p?`<div class="exq"><b>Pedido de ${esc(p.por)}</b> (${esc(p.setor||'')}) · ${p.q}× · ${esc(p.m)}<div class="sub">${esc(p.x)}</div></div>`:''}
  <label for="exq">Quantas tirar (de 1 a ${tot})</label><input id="exq" type="number" min="1" max="${tot}" value="${Math.min(tot,EXCD.q||tot)}">
  <label>Motivo</label>${exclRadios('exm',EXCL_MOT,EXCD.m)}
  <label for="exx">Explique o motivo da exclusão (obrigatório)</label><textarea id="exx">${esc(EXCD.x)}</textarea>
  <label>O cliente foi avisado?</label>${exclRadios('exa',['Sim','Não','Não se aplica'],EXCD.av)}
  <label>Precisa de substituto?</label>${exclRadios('exs',['Sim','Não'],EXCD.sub)}
  <div class="act"><button class="btn" onclick="EXCD=null;close_()">Voltar</button><button class="btn p" onclick="exclSegue()">Continuar</button></div>`)}
function exclSegue(){const c=EXCD&&exclCtx(EXCD.tid,EXCD.idx);if(!c)return;const tot=exclQtd(c.x,c.t,c.idx);
  Object.assign(EXCD,{q:parseInt($('#exq').value)||0,m:exclVal('exm'),x:($('#exx').value||'').trim(),av:exclVal('exa'),sub:exclVal('exs')});
  if(EXCD.q<1||EXCD.q>tot)return say('Informe de 1 a '+tot);if(!EXCD.m)return say('Escolha o motivo');
  if(EXCD.x.replace(/\s/g,'').length<15)return say('Explique o motivo da exclusão com pelo menos 15 letras');
  if(!EXCD.av)return say('Responda se o cliente foi avisado');if(!EXCD.sub)return say('Responda se precisa de substituto');
  dlg(`<h2>Confirmar exclusão</h2><div class="sub">RM ${esc(c.x.rm)} · passo 2 de 2. Confira antes de confirmar: fica no histórico da RM e todos os setores são avisados.</div>
  <div class="exres"><div><span>Sai da RM</span><b>${EXCD.q}× ${esc(exclNome(c.t,c.idx))}</b>${EXCD.q<tot?` <span class="sub">(ficam ${tot-EXCD.q})</span>`:''}</div><div><span>Motivo</span><b>${esc(EXCD.m)}</b></div><div><span>Explicação</span><b>${esc(EXCD.x)}</b></div><div><span>Cliente avisado</span><b>${esc(EXCD.av)}</b></div><div><span>Precisa de substituto</span><b>${esc(EXCD.sub)}</b></div></div>
  <div class="act"><button class="btn" onclick="exclDlg(EXCD.tid,EXCD.idx,null,1)">Voltar e corrigir</button><button class="btn p exbad" onclick="exclGo()">Confirmo a exclusão</button></div>`)}
function exclGo(){const c=EXCD&&exclCtx(EXCD.tid,EXCD.idx);if(!c||!exclPode())return;const {x,t,idx}=c,k=phk(x),tot=exclQtd(x,t,idx),q=Math.min(EXCD.q,tot),nome=exclNome(t,idx),D=EXCD;
  const J={m:D.m,x:D.x,av:D.av,sub:D.sub,por:me(),ts:Date.now(),ped:(t.exq||{})[idx]||null};
  EXCL_CTX=J;
  try{
    // item inteiro: quebrado ou em falta fica como Cancelado (manutenção e avisos ao estoque seguem);
    // o resto segue o Retirar: some e solta a reserva, ou, já separado, espera "Guardei na prateleira"
    if(q>=tot&&idx=='m'&&exclCanc(D.m)=='Cancelado pelo cliente'){if(!abaMarcado(t))itemSolta(x,t);else t.ret={por:me(),em:Date.now(),exc:J}}
    else if(q>=tot)lnCancGo(t.id,idx,exclCanc(D.m));
    else{const L=getL(t,idx,k),base=L&&L.q0!=null?L.q0:tot;
      if(idx=='m'){t.oq=t.oq||t.qty;t.qty=t.qty-q;lnApply(x,t,idx,k,{st:'qtd',q0:base,q:t.qty,m:exclCanc(D.m),by:me(),ts:Date.now()})}
      else lnApply(x,t,idx,k,{st:'qtd',q0:base,q:tot-q,m:exclCanc(D.m),by:me(),ts:Date.now()})}
  }finally{EXCL_CTX=null}
  if(t.exq){delete t.exq[idx];if(!Object.keys(t.exq).length)delete t.exq}
  const txt='Exclusão: '+q+'× '+nome+' · motivo: '+D.m+' · '+D.x+' · cliente avisado: '+D.av+' · substituto: '+D.sub+' · por '+me()+' ('+U.f+')';
  xlog(x,txt);ev(t.eq,'Excluído da RM '+x.rm+' ('+q+'×) por '+me());
  ['Gestão','Diretoria','Expedição','Locação'].forEach(s=>postSys(s,txt.replace('Exclusão:','Exclusão na RM '+x.rm+':')));
  EXCD=null;save();close_();render();try{abaSaiuSep(x,[])}catch(e){}say('Item excluído da expedição')}
function exclRecusar(tid,idx){const c=exclCtx(tid,idx);if(!c||!exclPode())return;const p=(c.t.exq||{})[c.idx];if(!p)return;
  dlg(`<h2>Recusar pedido de exclusão</h2><div class="sub">${p.q}× ${esc(exclNome(c.t,c.idx))} · pedido de ${esc(p.por)}: ${esc(p.m)} — ${esc(p.x)}</div>
  <label for="exr">Por que o item fica na RM? (obrigatório)</label><textarea id="exr"></textarea>
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="exclRecusarGo(${jsv(tid)},${jsv(String(idx))})">Recusar pedido</button></div>`)}
function exclRecusarGo(tid,idx){const c=exclCtx(tid,idx);if(!c||!exclPode())return;const p=(c.t.exq||{})[c.idx],r=($('#exr').value||'').trim();if(!p)return;
  if(r.replace(/\s/g,'').length<10)return say('Escreva o motivo da recusa');
  delete c.t.exq[c.idx];if(!Object.keys(c.t.exq).length)delete c.t.exq;
  const txt='Pedido de exclusão recusado: '+p.q+'× '+exclNome(c.t,c.idx)+' fica na RM · '+r+' · por '+me()+' ('+U.f+')';
  xlog(c.x,txt);[...new Set([p.setor||'Expedição','Expedição'])].forEach(s=>postSys(s,txt.replace('recusado:','recusado na RM '+c.x.rm+':')));
  save();close_();render();say('Pedido recusado: o item fica na RM')}
// as portas antigas passam pela regra nova
const _retirarE=retirar;retirar=function(tid){const x=EX(cx);if(exclAntes(x))return exclPode()?exclDlg(tid,'m'):exclPedDlg(tid,'m');return _retirarE(tid)};
const _lnCancE=lnCanc;lnCanc=function(tid,idx){const c=lnCtx(tid,idx);if(c.t&&c.k!='r'&&exclAntes(c.x))return exclPode()?exclDlg(tid,idx):exclPedDlg(tid,idx);return _lnCancE(tid,idx)};
const _lnQtdGoE=lnQtdGo;lnQtdGo=function(tid,idx){const c=lnCtx(tid,idx);
  if(c.t&&c.k!='r'&&exclAntes(c.x)){const q=Math.max(0,parseInt(($('#lq')||{}).value)||0),cur=exclQtd(c.x,c.t,String(idx));
    if(q<cur){close_();if(exclPode())return exclDlg(tid,idx,{q:cur-q});say('Para diminuir a quantidade, use Pedir exclusão');return exclPedDlg(tid,idx,{q:cur-q})}}
  return _lnQtdGoE(tid,idx)};
// "Não encontrei" de tudo registra a falta (quantidade 0), não exclui
const _lnNaoGoE=lnNaoGo;lnNaoGo=function(tid,idx){const c=lnCtx(tid,idx);if(c.t&&exclAntes(c.x)&&lnEdit(c.x)){const n=eqQtdOk($('#lnf').value),q=lnPrev(c.x,c.t,idx,c.k);
  if(n&&n==q){lnApply(c.x,c.t,idx,c.k,{st:'qtd',q0:q,q:0,m:'Faltante',by:me(),ts:Date.now()});close_();say(n+' não encontrado'+(n>1?'s':''));return}}
  return _lnNaoGoE(tid,idx)};
const _lnApplyE=lnApply;lnApply=function(x,t,idx,k,o){if(EXCL_CTX&&o&&(o.st=='canc'||o.st=='qtd'))o=Object.assign({},o,{exc:EXCL_CTX});return _lnApplyE(x,t,idx,k,o)};
const _advanceE=advance;advance=function(){const x=EX(cx),L=exclPedidos(x);
  if(x&&exclAntes(x)&&L.length){say(L.length==1?'Há um pedido de exclusão esperando a Gestão ou a Diretoria: a RM não anda até decidirem.':'Há '+L.length+' pedidos de exclusão esperando a Gestão ou a Diretoria: a RM não anda até decidirem.');return}
  return _advanceE()};
const _lnRowE=lnRow;lnRow=function(x,t,idx,k,ed){let h=_lnRowE(x,t,idx,k,ed);
  if(k=='r'||!exclAntes(x)||retirado(t))return h;
  h=h.replace(/<button class="btn s" onclick="retirar\([^)]*\)">Retirar<\/button>/,'').replace(/<button class="b-canc[^"]*"[^>]*>[\s\S]*?<\/button>/,'');
  const L=getL(t,idx,k);if(L&&L.st=='canc')return h;
  const p=(t.exq||{})[String(idx)],a=`${jsv(t.id)},${jsv(String(idx))}`;
  if(p){const b=`<div class="exq" role="status"><b>Exclusão pedida</b> · ${p.q}× · ${esc(p.m)} · por ${esc(p.por)} às ${abaHora(p.ts)}<div class="sub">${esc(p.x)}</div>${exclPode()?`<div class="act" style="justify-content:flex-start"><button class="btn s p exbad" onclick="exclDlg(${a})">Analisar pedido</button><button class="btn s" onclick="exclRecusar(${a})">Recusar</button></div>`:''}</div>`;
    return h.replace(/(<div class="lh">[\s\S]*?<\/div>)/,m=>m+b)}
  const bt=exclPode()?`<button class="btn s tx exb" onclick="exclDlg(${a})">Excluir</button>`:exclPede()?`<button class="btn s tx exb" onclick="exclPedDlg(${a})">Pedir exclusão</button>`:'';
  if(!bt)return h;if(h.includes('<div class="lb">'))return h.replace('<div class="lb">',m=>m+bt);
  return h.endsWith('</div>')?h.slice(0,-6)+`<div class="lb">${bt}</div></div>`:h};
/* ===== varredura visual 2026-12-23: mensagens do sistema =====
   G1: tempo de leitura proporcional ao texto (mín. 4 s, até 12 s); erro com fundo vermelho e ícone; tocar fecha. say(m,'erro'|'ok') força o tipo. */
const SAY_ERRO=/^(Só |Informe|Confira|Não |Falha|Erro|Use |Peça bloqueada|Bloquead|Faltam|Item travado|Antes do prazo|Descreva|Escreva|Tire ao menos|Selecione|Escolha|Unidade rastreada|Unidade sem|Unidade indisponível|No retorno|Seu setor|Você não|Já existe|Digite|Adicione ao|Reserva não|Reserva sem|Etiqueta não|Download indisponível|Senha com|Senha atual|Sem conexão|Esse login|Este equipamento|Esta manutenção|Resolva|Nada a devolver|Preencha|Nenhum|Quantidade inválida|A devolução)/;
const _sayV=say;say=function(m,tipo){_sayV(m);const t=$('#toast');if(!t)return;const s=String(m),erro=tipo=='erro'||(tipo!='ok'&&SAY_ERRO.test(s));
  t.classList.toggle('erro',erro);t.setAttribute('role',erro?'alert':'status');clearTimeout(say.t);
  say.t=setTimeout(()=>t.classList.remove('on'),Math.min(12000,Math.max(4000,s.length*60)+(erro?2000:0)))};
(()=>{const t=$('#toast');if(t)t.addEventListener('click',()=>{t.classList.remove('on');clearTimeout(say.t)})})();
/* G9 (varredura 2026-12-23): plural certo na tela — "1 linha", "3 linhas" no lugar de "linha(s)" */
const PL_VB={'ganharão':'ganhará','serão':'será','entram':'entra','ficaram':'ficou','foram':'foi','estão':'está','voltaram':'voltou'};
function plFix(s){if(typeof s!='string'||!/\((n?s)\)/.test(s))return s;let o,g=0;
  do{o=s;s=s.replace(/(\d+)([^\d.·:;!?()<>]{0,40}?)([A-Za-zÀ-ú]+)\((n?s)\)/,(m,n,meio,w,suf)=>{const um=+n==1;
    let pal=suf=='ns'?(um?w:w.slice(0,-1)+'ns'):(um?w:w+'s');return n+meio+pal})}while(s!=o&&++g<12);
  s=s.replace(/\b1 ([^\d.·:;!?<>]{0,50}?)\b(ganharão|serão|entram|ficaram|foram|estão|voltaram)\b/g,(m,a,v)=>'1 '+a+PL_VB[v]);
  return s.replace(/\bFaltam 1 /g,'Falta 1 ').replace(/ficou pendentes/g,'ficou pendente')}
const _sayPl=say;say=function(m,t){return _sayPl(plFix(m),t)};
(function(){if(typeof document=='undefined'||typeof MutationObserver=='undefined')return;
  const fx=root=>{const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode()))if(/\((n?s)\)/.test(n.nodeValue)){const v=plFix(n.nodeValue);if(v!=n.nodeValue)n.nodeValue=v}};
  const go=()=>{fx(document.body);new MutationObserver(ms=>{for(const m of ms){if(m.type=='characterData'){if(/\((n?s)\)/.test(m.target.nodeValue))fx(m.target.parentNode||m.target)}else for(const a of m.addedNodes)if(a.nodeType==1||a.nodeType==3)fx(a.nodeType==3?(a.parentNode||a):a)}}).observe(document.body,{childList:true,subtree:true,characterData:true})};
  document.body?go():document.addEventListener('DOMContentLoaded',go)})();
/* agente que confere orçamentos (2026-12-23). Spec: docs/superpowers/specs/2026-12-23-agente-orcamentos-design.md
   A conferência é por regras (domain/analise.js); a IA só reescreve a orientação. A Gestão aprova antes de chegar à equipe.
   o.an = {st:'esp'|'ok', rec, por, ts, res, txt, ia, ed, aprov:{por,ts,txt}, apl:[índices aplicados]} */
const AN_TIPO={falta:['bad','Falta'],esquecido:['wr','Esquecido'],atencao:['wr','Atenção'],livre:['ok','Livre']};
function anHist(o){const L=[];S.orc.forEach(x=>{if(x!==o&&x.items)L.push(x.items.filter(i=>i.d).map(i=>({n:String(i.d).trim(),q:+i.q||1})))});S.ex.forEach(x=>L.push((x.items||[]).filter(i=>!cancS(i)).map(i=>({n:i.eq,q:+i.qty||1}))));return L.filter(h=>h.length)}
function anCalc(o,rec){const a=o.ini,b=o.fim||o.ini;return analisar({itens:o.items,ini:o.ini,fim:o.fim,rec:rec||''},{EQ,livre:n=>use(n,a,b).free,quem:n=>use(n,a,b).hard.filter(r=>r.rm||r.job).map(r=>({rm:r.rm,job:r.job,d:r.d})),junto:it=>saemJunto(it,a,b),hist:anHist(o),parecidos:n=>parecidos(n,EQ)})}
function anEx(o){return S.orc.filter(x=>x!==o&&x.an&&x.an.aprov&&x.an.aprov.txt).sort((a,b)=>b.an.aprov.ts-a.an.aprov.ts).slice(0,3).map(x=>x.an.aprov.txt)}
async function anIA(o){const an=o.an,id=o.id;if(!AU||!AU.orientar)return;
  try{const t=await AU.orientar({achados:an.res.achados,recado:an.rec||'',modelo:textoModelo(an.res),exemplos:anEx(o)});
    const x=S.orc.find(y=>y.id==id);if(!x||!x.an||x.an.ts!=an.ts||x.an.st!='esp'||x.an.ed||!t)return;
    x.an.txt=t;x.an.ia=true;save();if(view=='orcd'&&OC==id)render()}catch(e){/* sem IA: fica o texto-modelo das regras */}}
function anEnviar(){const o=O();if(!o)return;if(!o.items.some(i=>i.d))return say('Coloque os equipamentos antes de enviar para análise');
  dlg(`<h2>Enviar para análise</h2><div class="sub">O agente confere o pedido inteiro (o que está livre, o que falta, substitutos, o que costuma sair junto) e a Gestão aprova a orientação antes de ela chegar a você.</div>
  <label for="anrec">Recado para a Gestão (opcional)</label><textarea id="anrec" placeholder="Ex.: cliente pediu desconto; quer retirar no dia 11 à tarde">${esc((o.an&&o.an.rec)||'')}</textarea>
  <div class="steps" style="margin-top:12px;justify-content:flex-end"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="anEnviarGo()">Enviar para análise</button></div>`)}
function anEnviarGo(){const o=O();if(!o)return;const rec=($('#anrec')||{}).value||'',res=anCalc(o,rec),r=res.resumo;
  o.an={st:'esp',rec:rec.trim(),por:me(),ts:Date.now(),res,txt:textoModelo(res),ia:false,ed:false,apl:[]};o.ts=Date.now();save();close_();
  postSys('Gestão','Orçamento RM '+docNo(o)+' · '+(o.cli||o.job||'sem cliente')+' enviado para análise por '+me()+' · '+r.itens+(r.itens==1?' item, ':' itens, ')+r.faltas+' com falta, '+r.atencoes+(r.atencoes==1?' ponto de atenção.':' pontos de atenção.')+' Abra em Orçamentos.');
  render();say('Enviado para análise. A Gestão foi avisada.');anIA(o)}
function anTxt(v){const o=O();if(!o||!o.an)return;o.an.txt=v;o.an.ed=true;save()}
function anRefazer(){const o=O();if(!o||!o.an)return;const res=anCalc(o,o.an.rec);Object.assign(o.an,{st:'esp',ts:Date.now(),res,txt:textoModelo(res),ia:false,ed:false,apl:[]});delete o.an.aprov;save();render();say('Análise refeita');anIA(o)}
function anAprovar(){const o=O();if(!o||!o.an)return;const t=(($('#antx')||{}).value||o.an.txt||'').trim();
  if(!t)return say('Escreva a orientação antes de aprovar');
  if(t.includes('[SUA DECISÃO]'))return say('Troque [SUA DECISÃO] pela sua decisão (preço ou desconto) antes de aprovar');
  o.an.txt=t;o.an.st='ok';o.an.aprov={por:me(),ts:Date.now(),txt:t};o.ts=Date.now();save();
  postSys('Locação','Orientação da Gestão · RM '+docNo(o)+' · '+(o.cli||o.job||'sem cliente')+':\n'+t);render();say('Orientação aprovada e devolvida à equipe')}
function anAplicar(){const o=O();if(!o||!o.an||!o.an.res)return;const ks=[...document.querySelectorAll('.anaj:checked')].map(c=>+c.value);
  if(!ks.length)return say('Marque os ajustes que quer aplicar');
  ks.forEach(k=>{const a=o.an.res.ajustes[k];if(a&&!(o.an.apl||[]).includes(k))o.items=aplicarAjuste(o.items,a)});
  o.an.apl=[...new Set((o.an.apl||[]).concat(ks))];o.ts=Date.now();save();render();say(ks.length==1?'Ajuste aplicado no orçamento':ks.length+' ajustes aplicados no orçamento')}
function anResp(){CHN='Gestão';go('chat')}
const anAj=a=>a.k=='troca'?'Trocar '+a.q+'× '+a.de+' por '+a.q+'× '+a.para:'Incluir '+a.q+'× '+a.n;
function anCard(o){const an=o.an;
  if(!an)return `<div class="card anc"><h3>Análise da Gestão</h3><div class="sub">O agente confere o pedido e a Gestão devolve a orientação aqui, sem precisar do WhatsApp.</div><div class="steps" style="margin-top:10px"><button class="btn p" onclick="anEnviar()">Enviar para análise</button></div></div>`;
  const r=an.res||{resumo:{},achados:[],ajustes:[]},rs=r.resumo;
  const ach=r.achados.map(a=>`<div class="anl"><span class="chip ${AN_TIPO[a.tipo][0]}">${AN_TIPO[a.tipo][1]}</span><div><b>${esc(a.t)}</b><div class="sub">${esc(a.x)}</div></div></div>`).join('');
  const nums=`<div class="annum"><div><span>Itens</span><b>${rs.itens||0}</b></div><div><span>Livres</span><b class="ok">${rs.livres||0}</b></div><div><span>Com falta</span><b class="bad">${rs.faltas||0}</b></div><div><span>Atenção</span><b class="wr">${(rs.atencoes||0)+(rs.esquecidos||0)}</b></div></div>`;
  if(an.st=='esp'){
    if(!isG())return `<div class="card anc"><h3>Análise da Gestão <span class="chip etp">Em análise</span></h3><div class="sub">Enviado por ${esc(an.por)} em ${hm(an.ts)}.${an.rec?' Recado: '+esc(an.rec):''} Você recebe a orientação aqui e no chat da Locação.</div></div>`;
    return `<div class="card anc ang"><h3>Parecer do agente <span class="chip etp">Esperando sua aprovação</span></h3><div class="sub">Enviado por ${esc(an.por)} em ${hm(an.ts)}${an.rec?' · Recado: '+esc(an.rec):''}</div>${nums}
    <div class="ancol"><div><h4>O que o agente encontrou</h4>${ach||'<div class="sub">Nada a apontar.</div>'}</div>
    <div><h4>Orientação para a equipe</h4><div class="sub">${an.ia?'Escrita pelo agente no seu jeito de orientar.':'Texto feito pelas regras (a IA ainda não está ligada ou não respondeu).'} Mude o que quiser antes de aprovar. O agente nunca decide preço nem desconto.</div>
    <label for="antx">Texto que a equipe vai receber</label><textarea id="antx" class="antx" onchange="anTxt(this.value)">${esc(an.txt||'')}</textarea>
    <div class="steps" style="margin-top:10px"><button class="btn p ok" onclick="anAprovar()">Aprovar e devolver</button><button class="btn" onclick="anRefazer()">Pedir nova análise</button></div></div></div></div>`}
  const aj=(r.ajustes||[]).map((a,k)=>{const f=(an.apl||[]).includes(k);return `<label class="anajl"><input type="checkbox" class="anaj" value="${k}" ${f?'disabled checked':'checked'}> ${esc(anAj(a))}${f?' · aplicado':''}</label>`}).join('');
  const falta=(r.ajustes||[]).some((a,k)=>!(an.apl||[]).includes(k));
  return `<div class="card anc"><h3>Orientação da Gestão <span class="chip ok">Orientação recebida</span></h3><div class="sub">Aprovada por ${esc(an.aprov.por)} em ${hm(an.aprov.ts)}</div><div class="antxt">${esc(an.aprov.txt)}</div>
  ${aj?`<h4>Ajustes sugeridos no orçamento</h4>${aj}`:''}<div class="steps" style="margin-top:10px">${aj&&falta?'<button class="btn p" onclick="anAplicar()">Aplicar ajustes no orçamento</button>':''}<button class="btn" onclick="anResp()">Responder à Gestão</button><button class="btn" onclick="anEnviar()">Enviar de novo para análise</button></div></div>`}
V.orcd=(v=>function(){const h=v(),o=O();return o?h.replace('<div class="card"><h3>Documento</h3>',m=>anCard(o)+m):h})(V.orcd);
V.orc=(v=>function(){const h=v();if(view!='orc'||!h.includes('<h1>Orçamentos</h1>'))return h;
  const esp=S.orc.filter(o=>o.an&&o.an.st=='esp').sort((a,b)=>a.an.ts-b.an.ts),okr=S.orc.filter(o=>o.an&&o.an.st=='ok'&&o.an.aprov&&Date.now()-o.an.aprov.ts<3*DAY).sort((a,b)=>b.an.aprov.ts-a.an.aprov.ts);
  if(!esp.length&&!okr.length)return h;
  const row=(o,c,t)=>`<div class="row c" onclick="orcOpen(${jsv(o.id)})"><div class="m"><b>RM ${docNo(o)} · ${esc(o.job||o.cli||'Sem título')}</b><span>${o.an.res?o.an.res.resumo.itens+(o.an.res.resumo.itens==1?' item':' itens')+' · '+o.an.res.resumo.faltas+' com falta':''} · ${esc(o.an.por)}</span></div><span class="chip ${c}">${t}</span></div>`;
  const card=`<div class="card anfila"><h3>Análises de orçamento</h3>${esp.map(o=>row(o,'etp',isG()?'Esperando você':'Em análise')).join('')}${okr.map(o=>row(o,'ok','Orientação recebida')).join('')}</div>`;
  return h.replace(/(<div class="card">)/,card+'$1')})(V.orc);
/* termo de remessa (2026-12-23): vai ao cliente depois de concluída a conferência de saída; não serve à separação nem à devolução.
   Usa os dados da RM (orçamento com o mesmo número, última revisão); sem RM no sistema, sai com o que a expedição tem. */
function termoOrc(x){const L=(S.orc||[]).filter(o=>String(o.num)==String(parseInt(x.rm)));L.sort((a,b)=>String(b.rev||'').localeCompare(String(a.rev||''))||(b.ts||0)-(a.ts||0));
  return L[0]||Object.assign(orcBlank(),{num:parseInt(x.rm)||'',job:x.job||'',cli:x.cli||'',ini:x.sp||td(),fim:x.rp||x.sp||td()})}
async function termoEx(){const x=EX(cx);if(!x)return;if(x.phase!='EM_CAMPO'){say('O termo de remessa sai depois de concluída a conferência de saída');return}
  let dl=null;try{dl=DL}catch(e){}if(!dl){say('Download indisponível neste ambiente');return}
  const o=termoOrc(x);say('Gerando o termo…');try{await lib(PDFL)}catch(e){say('Não consegui carregar o gerador de PDF');return}
  let bytes;try{bytes=await rmPdf(o,true)}catch(e){say('Falha ao montar o PDF: '+(e&&e.message?e.message.slice(0,60):''));return}
  try{await dl.save({filename:'Termo-RM-'+docNo(o).replace('/','-')+'.pdf',data:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)});xlog(x,'Termo de remessa gerado');save();say('Termo gerado: envie ao cliente')}catch(e){if(e&&e.code=='declined')return;say('Falha ao salvar o PDF')}}
const _exdTermo=V.exd;V.exd=function(){const h=_exdTermo(),x=EX(cx);if(!x||x.phase!="EM_CAMPO")return h;
  const b=`<button class="btn" onclick="termoEx()" title="Termo de Declaração de Remessa de Locação, para enviar ao cliente">Termo de remessa</button>`;
  return h.includes('onclick="orcFromEx()">Gerar RM</button>')?h.replace('onclick="orcFromEx()">Gerar RM</button>',m=>m+' '+b):h.replace('<button class="btn" onclick="go(\'exp\')">Voltar</button>',m=>m+' '+b)};
/* B.O. de acessório (2026-12-23): Manutenção e Compras são do acessório, não do kit inteiro.
   B.O. antigo sem .acc: o nome sai da descrição ("1× PEÇA (acessório de KIT)"). Entradas de manutenção já criadas com o kit são corrigidas. */
function boAcc(b){if(!b)return '';if(b.acc)return b.acc;const m=b.rem&&String(b.desc||'').match(/\d+× (.+?) \(acessório de /);return m?m[1]:''}
function boAccCorrige(){if(!U||!(isG()||U.f=='Manutenção'))return;let ch=0;
  (S.mt||[]).forEach(m=>{if(!m.bo||m.st=='Concluído')return;const b=(S.bo||[]).find(x=>x.id==m.bo),ac=boAcc(b);if(!ac||m.eq!=b.eq)return;
    m.eq=ac;m.obs='acessório de '+b.eq+' · '+(m.obs||'');delete m.unit;(m.hist=m.hist||[]).push({ts:Date.now(),st:m.st,by:'Sistema',t:'Corrigido: a manutenção é do acessório '+ac+', não do kit '+b.eq});ev(ac,'Manutenção corrigida para o acessório (B.O. '+b.id+')');ch++});
  if(ch){save();if(typeof render=='function')render()}}
// "Pedir peça" numa manutenção de acessório: o equipamento é o kit e a peça já vem escrita
function mtPedirPeca(id){const m=S.mt.find(x=>x.id==id);if(!m)return;const b=m.bo&&S.bo.find(x=>x.id==m.bo),kit=b&&b.eq!=m.eq?b.eq:m.eq;poNew(EQ.findIndex(e=>e.n==kit));if(kit!=m.eq){const pp=$('#pp');if(pp)pp.value=m.eq}}
const _startBA=start;start=function(){const r=_startBA.apply(this,arguments);setTimeout(boAccCorrige,0);return r};
const _usarCacheBA=usarCache;usarCache=function(C){const r=_usarCacheBA(C);setTimeout(boAccCorrige,0);return r};
/* ===== acessos (2026-12-24): registro de acessos, liberação de acesso remoto e trava de rede =====
   D1 começa só registrando: o bloqueio fica pronto, mas só o admin liga ("Ligar o bloqueio…", 2 passos).
   D3 admin nunca é barrado · D4 Gestão e Diretoria liberam, ninguém libera a si mesmo · D5 padrão "até o fim do dia"
   D6 Gestão e Diretoria veem todos; cada um vê os seus em "Minha conta" · D11 linha da LGPD no login.
   A falha do registro NUNCA trava o uso: sem resposta da função "acesso", o app segue normalmente. */
const ACS=AU.acessos||null;
let ACSF={busca:'',periodo:'hoje',mostrar:'tudo',lim:AC_PAG},ACSD=null,ACSL=[],ACSH=[],ACSERR='',ACSLD=false,ACSNOVO=false,ACSFORA=false,ACSOK=false,ACSINT=null,ACSVIS=0,ACSULT=null,ACSBT=null,LIBD=null;
IC.shield='<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>';
const acsTempo=(p,ms)=>Promise.race([Promise.resolve(p).catch(()=>null),new Promise(r=>setTimeout(()=>r(null),ms))]);
const acsGere=()=>!!(ACS&&U&&acPode(U));
const acsUA=a=>[a.aparelho,a.navegador,a.sistema].filter(x=>x&&x!='Outro').join(' · ');
if(ACS)ACS.aoAvisar(t=>postKey('Gestão',t,'acs-'+Date.now()));     // modo de teste: no Supabase o aviso sai do servidor
if(ACS){NAV.splice(NAV.findIndex(n=>n[0]=='adm')+1,0,['acs','Acessos','shield']);NG.acs='Gestão'}
const _allowAcs=allow;allow=id=>id=='acs'?acsGere():_allowAcs(id);
V.acs=function(){return acsView()};
HVN.acs='nos Acessos';
const _goAcs=go;go=function(v){if(v=='acs'){ACSD=null;ACSLD=false}return _goAcs(v)};

/* --- login: linha da LGPD; quem entrou agora (entrou) × sessão retomada (pulso) --- */
const _lgViewAcs=lgView;lgView=function(){_lgViewAcs();const c=document.querySelector('#lg .lc');if(c&&!c.querySelector('.lgpd'))c.insertAdjacentHTML('beforeend','<div class="sub lgpd">Por segurança, registramos data, hora, endereço de rede e aparelho de cada acesso.</div>')};
const _doLoginAcs=doLogin;doLogin=function(){ACSNOVO=true;return _doLoginAcs.apply(this,arguments)};
const _devLoginAcs=devLogin;devLogin=function(){ACSNOVO=true;return _devLoginAcs.apply(this,arguments)};
const _startAcs=start;start=async function(){if(!ACS||!U)return _startAcs.apply(this,arguments);
  const ev=ACSNOVO?'entrou':'pulso';ACSNOVO=false;
  let r=await acsTempo(ACS.registrar(ev),6000);
  if(!r){const s=await acsTempo(ACS.situacao(),4000);if(s&&s.liberado===false)r={liberado:false,ip:s.ip}}
  ACSULT=r;acsPulsoLiga();
  if(r&&r.liberado===false){acsForaView(r);return}
  ACSFORA=false;ACSOK=true;return _startAcs.apply(this,arguments)};
const _logoutAcs=logout;logout=async function(){acsPulsoDesliga();if(U&&ACS)await acsTempo(ACS.registrar('saiu'),2500);ACSOK=false;ACSFORA=false;ACSD=null;return _logoutAcs.apply(this,arguments)};

/* --- sinal de vida: a cada ~5 min e ao voltar à aba --- */
function acsPulsoLiga(){acsPulsoDesliga();ACSINT=setInterval(acsPulso,(ACSFORA?1:5)*60e3)}
function acsPulsoDesliga(){if(ACSINT)clearInterval(ACSINT);ACSINT=null}
async function acsPulso(){if(!ACS||!U)return;const r=await acsTempo(ACS.registrar('pulso'),6000);if(!r||!U)return;ACSULT=r;
  if(r.liberado===false&&!ACSFORA)acsForaView(r);else if(r.liberado!==false&&ACSFORA)acsVolta()}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState=='visible'&&U&&ACS&&Date.now()-ACSVIS>30e3){ACSVIS=Date.now();acsPulso()}});
addEventListener('online',()=>{if(U&&ACS)acsPulso()});

/* --- tela "Fora da rede" (só aparece com o bloqueio ligado) --- */
function acsForaView(r){ACSFORA=true;acsPulsoLiga();if($('#dlg').open)close_();const l=$('#lg');l.hidden=false;document.body.style.overflow='hidden';
  const pend=!!(DB4&&DB4.pendente&&DB4.pendente());
  l.innerHTML=`<div class="lc acsfora" role="alert"><div class="logo" style="padding:0"><i></i><span>Naymovie</span></div><h2>Você está fora da rede da empresa</h2>
  <div class="sub">Por segurança, o sistema só abre na rede da empresa. Para usar daqui, peça à Gestão ou à Diretoria para liberar o seu acesso remoto.</div>
  <div class="sub" style="margin-top:10px">Seu endereço agora: <b>${esc(r&&r.ip||'desconhecido')}</b>${r&&r.aparelho?' ('+esc(r.aparelho)+')':''}</div>
  <button class="btn p" id="acsPed" style="width:100%;margin-top:14px" onclick="acsPedir()">Avisar a Gestão que preciso de acesso</button>
  <div class="act"><button class="btn" onclick="acsTentar()">Tentar de novo</button><button class="btn" onclick="logout()">Sair</button></div>
  ${pend?'<div class="sub" style="margin-top:10px">Suas alterações não enviadas ficam guardadas neste aparelho e vão quando o acesso voltar.</div>':''}</div>`}
async function acsPedir(){const b=$('#acsPed');if(b)b.disabled=true;try{await ACS.pedir();say('Pedido enviado à Gestão');if(b)b.textContent='Pedido enviado à Gestão'}catch(e){say(e.message);if(b)b.disabled=false}}
async function acsTentar(){const r=await acsTempo(ACS.registrar('pulso'),6000);if(r&&r.liberado===false){ACSULT=r;say('Ainda fora da rede, sem liberação');acsForaView(r);return}acsVolta()}
function acsVolta(){ACSFORA=false;acsPulsoLiga();$('#lg').hidden=true;document.body.style.overflow='';if(!ACSOK){ACSOK=true;_startAcs()}else render()}

/* --- Administração › Acessos --- */
async function acsLoad(){if(!ACS)return;try{const [d,l,h]=await Promise.all([ACS.painel(),ACS.liberacoes(),ACS.historico(ACSF)]);ACSD=d;ACSL=l||[];ACSH=h||[];ACSERR=''}
  catch(e){ACSD={modo:'registrar',redes:[],agora:[]};ACSL=[];ACSH=[];ACSERR=e.message||'Falha ao carregar'}if(view=='acs')render()}
const acsQ=(t,v)=>`<span class="acsq" role="button" tabindex="0" title="Filtrar o histórico por ${esc(v)}" onclick="acsBusca(${jsv(v)})" onkeydown="if(event.key=='Enter')acsBusca(${jsv(v)})">${esc(t)}</span>`;
function acsLinha(a){const e=acEv(a),pes=a.nome?a.nome+(a.setor?' ('+a.setor+')':''):(a.login?'login "'+a.login+'"':'—'),ua=acsUA(a),onde=acOnde(a);
  const lib=a.evento=='barrado'&&a.user_id&&acsGere()&&(a.user_id!=U.id||U.admin)?`<button class="btn s" onclick="libDlg(${jsv(a.user_id)})">Liberar ${esc((a.nome||'').split(' ')[0])}…</button>`:'';
  return `<div class="row acsr"><div class="m"><b><span class="chip ${e.cor}">${e.ic} ${e.t}</span> ${a.nome||a.login?acsQ(pes,a.nome||a.login):esc(pes)}${a.alvo_nome?' → '+esc(a.alvo_nome):''}</b><span>${esc(acQuando(a.em))}${onde?' · '+esc(onde):''}${a.ip?' · '+acsQ(a.ip,a.ip):''}${ua?' · '+esc(ua):''}${a.detalhe?' · '+esc(a.detalhe):''}</span></div>${lib}</div>`}
function acsHistRows(){return (ACSH.length?ACSH.map(acsLinha).join(''):'<div class="empty">Nenhum acesso com esses filtros.</div>')+(ACSH.length>=ACSF.lim?`<div class="steps mais" style="justify-content:center;margin-top:8px"><button class="btn s" onclick="acsMais()">Mostrar mais 50</button></div>`:'')}
async function acsHist(){try{ACSH=await ACS.historico(ACSF)||[]}catch(e){say(e.message)}const h=$('#acsH');if(h){h.innerHTML=acsHistRows();harmonize(h)}}
function acsFiltro(){const b=$('#acsb'),p=$('#acsp'),m=$('#acsm');ACSF={busca:b?b.value.trim():'',periodo:p?p.value:'hoje',mostrar:m?m.value:'tudo',lim:AC_PAG};acsHist()}
function acsBuscaDig(){clearTimeout(ACSBT);ACSBT=setTimeout(acsFiltro,300)}
function acsBusca(v){const b=$('#acsb');if(b)b.value=v;const p=$('#acsp');if(p&&p.value=='hoje')p.value='30d';acsFiltro();if(b)b.scrollIntoView({block:'center'})}
function acsMais(){ACSF.lim+=AC_PAG;acsHist()}
function acsView(){if(!ACSD){if(!ACSLD){ACSLD=true;acsLoad()}return `<div class="hd"><div><h1>Acessos</h1><div class="sub">Administração › Acessos</div></div></div><div class="card"><div class="empty">Carregando acessos…</div></div>`}
  const d=ACSD,blq=d.modo=='bloquear',adm=!!U.admin;
  const st=`<div class="card acsst"><div class="row" style="border-top:0"><div class="m"><b>Trava de rede: ${blq?'<span class="chip bad">⛔ BLOQUEIO LIGADO</span>':'<span class="chip ok">● SÓ REGISTRANDO</span>'}</b><span>${blq?'Fora da rede da empresa, só entra quem tem acesso remoto liberado. Administradores nunca são barrados.':'Ninguém é barrado: o sistema só anota os acessos.'}</span></div>${adm?(blq?'<button class="btn" onclick="trvDlg(false)">Desligar o bloqueio…</button>':'<button class="btn" onclick="trvDlg(true)">Ligar o bloqueio…</button>'):''}</div>
  <div class="row"><div class="m"><b>Rede da empresa</b><span>${d.redes.length?d.redes.map(r=>`${esc(r.faixa)} · ${esc(r.descricao||'')}${adm?` <button class="btn s" onclick="redeDel(${jsv(r.id)},${jsv(r.faixa)})" aria-label="Remover a rede ${esc(r.faixa)}">Remover</button>`:''}`).join('<br>'):'Nenhuma rede cadastrada ainda.'}</span></div>${adm?'<button class="btn" onclick="redeAqui()">Esta rede é da empresa</button><button class="btn" onclick="redeDlg()">Cadastrar IP fixo…</button>':''}</div></div>`;
  const ag=`<div class="card"><h3>Agora</h3><div class="sub">Sessões com sinal de vida nos últimos ${d.pulso_min*4||20} min.</div>${d.agora.length?d.agora.map(s=>`<div class="row"><div class="m"><b>● ${esc(s.nome||'')} (${esc(s.setor||'')})</b><span>${s.dentro_rede?'<span class="chip ok">Na empresa</span>':s.lib_ate||s.lib_permanente?'<span class="chip">REMOTO ✓</span>':'<span class="chip wr">Fora da rede</span>'} ${esc(acsUA(s))} · ${esc(s.ip||'')} · ${esc(acHa(s.visto_em))}${s.lib_ate||s.lib_permanente?' · liberada '+esc(acPrazo(s.lib_ate))+(s.lib_por?' por '+esc(s.lib_por):''):''}</span></div></div>`).join(''):'<div class="empty">Ninguém com sinal de vida agora.</div>'}</div>`;
  const rem=`<div class="card"><h3>Acessos remotos ativos</h3>${ACSL.length?ACSL.map(l=>`<div class="row"><div class="m"><b>${esc(l.nome||'')} (${esc(l.setor||'')})</b><span>${l.ate?esc(acPrazo(l.ate)):'<span class="chip">PERMANENTE</span>'} · por ${esc(l.por_nome||'—')} · "${esc(l.motivo||'')}"</span></div><button class="btn s" onclick="revDlg(${jsv(l.id)},${jsv(l.nome||'')})">Encerrar</button></div>`).join(''):'<div class="empty">Nenhum acesso remoto liberado.</div>'}</div>`;
  const opt=(L,v)=>L.map(([k,t])=>`<option value="${k}" ${k==v?'selected':''}>${t}</option>`).join('');
  const hi=`<div class="card"><h3>Histórico</h3><div class="g3 acsf"><div><label for="acsb">Buscar pessoa ou IP</label><input id="acsb" value="${esc(ACSF.busca)}" oninput="acsBuscaDig()" autocomplete="off"></div><div class="g3" style="gap:0 8px"><div><label for="acsp">Período</label><select id="acsp" onchange="acsFiltro()">${opt(AC_PER,ACSF.periodo)}</select></div><div><label for="acsm">Mostrar</label><select id="acsm" onchange="acsFiltro()">${opt(AC_MOS,ACSF.mostrar)}</select></div></div></div><div id="acsH">${acsHistRows()}</div></div>`;
  return `<div class="hd"><div><h1>Acessos</h1><div class="sub">Administração › Acessos · Quem entrou, quando e de onde. Guardado por 12 meses.</div></div><div><button class="btn p" onclick="libDlg()">Liberar acesso remoto</button></div></div>`
    +(ACSERR?`<div class="card" role="alert" style="color:var(--bad)">Não consegui carregar os acessos: ${esc(ACSERR)} <button class="btn s" onclick="ACSD=null;ACSLD=false;render()">Tentar de novo</button></div>`:'')+st+ag+rem+hi}
const _admVAcs=admView;admView=function(){const h=_admVAcs();return ACS&&acPode(U)?h.replace('<button class="btn" onclick="usImport()">',`<button class="btn" onclick="go('acs')">Acessos</button> <button class="btn" onclick="usImport()">`):h};

/* --- janela Liberar acesso remoto --- */
async function libDlg(pre){if(!acsGere())return say('Só a Gestão ou a Diretoria liberam acesso remoto');
  let P=[];try{P=await AU.pessoas()}catch(e){}P=acAlvos(P,U);if(!P.length)return say('Nenhuma pessoa para liberar');
  LIBD=Object.assign({alvo:pre||'',prazo:AC_PADRAO,motivo:'',data:'',hora:''},LIBD&&LIBD.volta?LIBD:{},{volta:false,P});
  const fim=new Date();fim.setHours(23,59,0,0);
  dlg(`<h2>Liberar acesso remoto</h2><div class="sub">A pessoa poderá usar o sistema fora da rede da empresa.</div>
  <label for="lbq">Quem</label><select id="lbq" onchange="libJa()"><option value="">Escolha a pessoa…</option>${P.map(p=>`<option value="${esc(p.id)}" ${p.id==LIBD.alvo?'selected':''}>${esc(p.nome)} — ${esc(p.setor)}</option>`).join('')}</select><div id="lbja" class="sub" role="status"></div>
  <label>Por quanto tempo</label><div class="exo-l">${AC_PRAZOS.map(o=>`<label class="exo"><input type="radio" name="lbp" value="${o.id}" ${o.id==LIBD.prazo?'checked':''} onchange="libPz()"> ${esc(o.t)}${o.id=='dia'?' (hoje, 23:59)':o.id=='perm'?' — só para quem trabalha sempre fora':''}</label>`).join('')}</div>
  <div id="lbdh" class="g3" ${LIBD.prazo=='data'?'':'hidden'}><div><label for="lbd">Data</label><input id="lbd" type="date" value="${esc(LIBD.data)}" min="${isoD(new Date())}"></div><div><label for="lbh">Hora</label><input id="lbh" type="time" value="${esc(LIBD.hora||'23:59')}"></div></div>
  <label for="lbm">Motivo (obrigatório)</label><input id="lbm" maxlength="300" value="${esc(LIBD.motivo)}" placeholder="Ex.: vai conferir equipamento no set">
  <div class="sub" style="margin-top:8px">ⓘ Fica registrado no histórico de Acessos e a Gestão recebe um aviso no chat.</div>
  <div class="act"><button class="btn" onclick="LIBD=null;close_()">Voltar</button><button class="btn p" onclick="libGo()">Liberar acesso</button></div>`);libJa()}
function libPz(){const v=(document.querySelector('input[name="lbp"]:checked')||{}).value,b=$('#lbdh');if(b)b.hidden=v!='data'}
function libJa(){const q=$('#lbq'),j=$('#lbja');if(!q||!j)return;const l=ACSL.find(x=>x.user_id==q.value),p=(LIBD&&LIBD.P||[]).find(x=>x.id==q.value);
  j.textContent=l?`${p?p.nome:'Esta pessoa'} já tem acesso remoto ${acPrazo(l.ate)}. A nova liberação substitui a anterior.`:''}
function libLer(){Object.assign(LIBD,{alvo:$('#lbq').value,prazo:(document.querySelector('input[name="lbp"]:checked')||{}).value||'',motivo:$('#lbm').value,data:$('#lbd').value,hora:$('#lbh').value})}
function libGo(){if(!LIBD)return;libLer();const c=acConferir(LIBD,U);if(c.erro)return say(c.erro);LIBD.ok=c;
  if(c.permanente){const p=LIBD.P.find(x=>x.id==LIBD.alvo)||{};
    dlg(`<h2>Liberar para sempre?</h2><div class="sub">Passo 2 de 2. Você pode encerrar a qualquer momento em Acessos remotos ativos.</div>
    <div class="exres"><div><span>Quem</span><b>${esc(p.nome||'')} (${esc(p.setor||'')})</b></div><div><span>Prazo</span><b>Permanente</b></div><div><span>Motivo</span><b>${esc(c.motivo)}</b></div></div>
    <div class="act"><button class="btn" onclick="LIBD.volta=true;libDlg(LIBD.alvo)">Voltar e corrigir</button><button class="btn p" onclick="libEnvia()">Liberar para sempre</button></div>`);return}
  libEnvia()}
async function libEnvia(){if(!LIBD||!LIBD.ok)return;const D=LIBD,p=D.P.find(x=>x.id==D.alvo)||{},bt=document.querySelector('#dlg .act .btn.p');if(bt)bt.disabled=true;
  try{await ACS.liberar(D.alvo,D.ok.ate,D.ok.motivo);LIBD=null;close_();say('Acesso remoto de '+(p.nome||'')+' liberado '+acPrazo(D.ok.ate));acsLoad()}
  catch(e){say(e.message);if(bt)bt.disabled=false}}
function revDlg(id,nome){dlg(`<h2>Encerrar acesso remoto</h2><div class="sub">Encerrar o acesso remoto de ${esc(nome)} agora? Se a pessoa estiver fora da empresa, sai do sistema na próxima ação.</div>
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p exbad" onclick="revGo(${jsv(id)},${jsv(nome)})">Encerrar agora</button></div>`)}
async function revGo(id,nome){try{await ACS.revogar(id);close_();say('Acesso remoto de '+nome+' encerrado');acsLoad()}catch(e){say(e.message)}}

/* --- trava (só admin): ligar em 2 passos --- */
function trvDlg(ligar){if(!U.admin)return;
  if(!ligar)return dlg(`<h2>Desligar o bloqueio</h2><div class="sub">O sistema volta a só registrar os acessos: ninguém é barrado, nem quem estiver fora da rede.</div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="trvGo(false)">Desligar o bloqueio</button></div>`);
  if(!ACSD||!ACSD.redes.length)return say('Cadastre a rede da empresa antes de ligar o bloqueio');
  dlg(`<h2>Ligar o bloqueio</h2><div class="sub">Passo 1 de 2. Com o bloqueio ligado, quem estiver fora da rede da empresa só usa o sistema com acesso remoto liberado.</div>
  <div class="exres"><div><span>Rede da empresa</span><b>${ACSD.redes.map(r=>esc(r.faixa)).join(' · ')}</b></div><div><span>Acessos remotos ativos</span><b>${ACSL.length?ACSL.map(l=>esc(l.nome)).join(', '):'nenhum'}</b></div><div><span>Quem nunca é barrado</span><b>Administradores</b></div></div>
  <div class="sub" style="margin-top:8px">Antes de ligar: libere quem trabalha fora (equipe de campo) e confira no histórico ("Só fora da rede") quem entrou de fora nos últimos dias.</div>
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="trvPasso2()">Continuar</button></div>`)}
function trvPasso2(){dlg(`<h2>Confirmar: ligar o bloqueio</h2><div class="sub">Passo 2 de 2. Quem estiver fora da rede sem liberação vê a tela "Fora da rede" na próxima ação. Você pode desligar a qualquer momento aqui mesmo.</div>
  <div class="act"><button class="btn" onclick="trvDlg(true)">Voltar</button><button class="btn p exbad" onclick="trvGo(true)">Ligar o bloqueio</button></div>`)}
async function trvGo(ligar){try{await ACS.definirTrava(ligar);close_();say(ligar?'Bloqueio ligado':'Bloqueio desligado: só registrando');acsLoad()}catch(e){say(e.message)}}

/* --- rede da empresa (só admin) --- */
async function redeAqui(){let r;try{r=await ACS.redeAtual(false)}catch(e){return say(e.message)}
  dlg(`<h2>Esta rede é da empresa</h2><div class="sub">O servidor vê esta rede como <b>${esc(r.ip)}</b>. Só confirme se você está na rede da empresa agora (não no 4G nem em casa).</div>
  <label for="rdd">Descrição</label><input id="rdd" value="Escritório" maxlength="80">
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="redeAquiGo()">Cadastrar esta rede</button></div>`)}
async function redeAquiGo(){try{const r=await ACS.redeAtual(true,$('#rdd').value.trim());close_();say('Rede da empresa cadastrada: '+(r.faixa||r.ip));acsLoad()}catch(e){say(e.message)}}
function redeDlg(){dlg(`<h2>Cadastrar IP fixo</h2><div class="sub">O endereço fixo que o provedor de internet deu para a empresa. Exemplo: 203.0.113.10</div>
  <label for="rdi">Endereço (IP)</label><input id="rdi" autocomplete="off" inputmode="decimal"><label for="rdd">Descrição</label><input id="rdd" value="Escritório — IP fixo" maxlength="80">
  <div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p" onclick="redeGo()">Cadastrar</button></div>`)}
async function redeGo(){const i=$('#rdi').value.trim();if(!i)return say('Digite o endereço');try{const f=await ACS.cadastrarRede(i,$('#rdd').value.trim());close_();say('Rede da empresa cadastrada: '+f);acsLoad()}catch(e){say(e.message)}}
function redeDel(id,f){dlg(`<h2>Remover rede da empresa</h2><div class="sub">Remover ${esc(f)}? Com o bloqueio ligado, quem estiver nessa rede passa a ficar "fora".</div><div class="act"><button class="btn" onclick="close_()">Voltar</button><button class="btn p exbad" onclick="redeDelGo(${jsv(id)})">Remover</button></div>`)}
async function redeDelGo(id){try{await ACS.removerRede(id);close_();say('Rede removida');acsLoad()}catch(e){say(e.message)}}

/* --- Minha conta: os próprios acessos e a própria liberação --- */
const _renderAcs=render;render=function(){_renderAcs();if(!U||$('#tbConta'))return;const k=document.querySelector('#top .who button[aria-label="Alterar minha senha"]');
  if(k)k.insertAdjacentHTML('beforebegin',`<button class="ib" id="tbConta" onclick="contaDlg()" title="Minha conta" aria-label="Minha conta" aria-haspopup="dialog">${ic('users')}</button>`)};
async function contaDlg(){if(!U)return;let s=null,h=[];
  if(ACS){[s,h]=await Promise.all([acsTempo(ACS.situacao(),5000),acsTempo(ACS.historico({meus:true,periodo:'30d',lim:30}),5000)]);h=h||[]}
  const rem=!ACS?'':!s?'<div class="sub">Não consegui consultar o seu acesso remoto agora.</div>'
    :U.admin?'<div class="sub">Administrador: você nunca é barrado pela trava de rede.</div>'
    :s.ate||s.permanente?`<div class="chip">REMOTO ✓</div> <b>Você tem acesso remoto ${esc(acPrazo(s.ate))}</b><div class="sub">${s.por_nome?'Liberado por '+esc(s.por_nome):''}${s.motivo?' · "'+esc(s.motivo)+'"':''}</div>`
    :'<b>Você não tem acesso remoto liberado.</b><div class="sub">Fora da rede da empresa, peça à Gestão ou à Diretoria.</div>';
  dlg(`<h2>Minha conta</h2><div class="sub">${esc(U.n)} · login ${esc(U.u)} · ${esc(U.f)}</div>
  ${ACS?`<h3 style="margin-top:14px">Acesso remoto</h3>${rem}${s&&s.modo!='bloquear'?'<div class="sub">Hoje o sistema só registra os acessos: ninguém é barrado.</div>':''}
  <h3 style="margin-top:14px">Meus acessos (últimos 30 dias)</h3><div class="acsmeus" style="max-height:40vh;overflow:auto">${h.length?h.map(acsLinha).join(''):'<div class="empty">Nenhum acesso registrado.</div>'}</div>
  <div class="sub" style="margin-top:8px">Por segurança, registramos data, hora, endereço de rede e aparelho de cada acesso. Guardado por 12 meses.</div>`:''}
  <div class="act"><button class="btn" onclick="pwDlg()">Alterar minha senha</button><button class="btn p" onclick="close_()">Fechar</button></div>`)}

/* --- ajuda: acessos, acesso remoto e Minha conta --- */
if(!HELP.some(x=>x.id=='acessos'))HELP.push({id:'acessos',t:'Acessos: quem entrou, quando e de onde',k:'acessos acesso registro historico login entrou saiu falhou barrado ip endereco rede empresa aparelho navegador trava bloqueio registrando lgpd 12 meses filtro periodo mostrar seguranca',
  a:'Em <b>Administração › Acessos</b> (Gestão, Diretoria e administradores) o sistema mostra cada acesso: quem, quando, endereço de rede (IP), aparelho e navegador, e o que aconteceu (entrou, saiu, senha errada, barrado, mudou de rede). <b>Agora</b> lista quem está usando neste momento. No <b>Histórico</b>, busque por pessoa ou IP e use <b>Período</b> e <b>Mostrar</b> (Tudo, Só falhas, Só barrados, Só fora da rede); <b>Mostrar mais 50</b> traz os anteriores. Tocar no nome ou no IP filtra por ele.<br><b>Trava de rede:</b> "Só registrando" anota tudo e não barra ninguém. Com o bloqueio ligado (só o administrador liga, em 2 passos), quem está fora da rede da empresa só entra com acesso remoto liberado. Administradores nunca são barrados.<br><b>Rede da empresa:</b> o administrador toca em <b>Esta rede é da empresa</b> estando no escritório, ou cadastra o IP fixo do provedor. Os registros são guardados por 12 meses e apagados sozinhos depois. Cinco senhas erradas seguidas no mesmo login avisam o chat da Gestão.',go:'acs'});
if(!HELP.some(x=>x.id=='remoto'))HELP.push({id:'remoto',t:'Acesso remoto: liberar, encerrar e "Fora da rede"',k:'acesso remoto liberar liberacao fora da rede casa 4g celular set campo prazo 2 horas fim do dia 7 dias data permanente encerrar motivo pedir avisar gestao diretoria tentar de novo',
  a:'<b>Quem libera:</b> Gestão e Diretoria, em Acessos › <b>Liberar acesso remoto</b>. Escolha a pessoa, o prazo (2 horas, <b>Até o fim do dia</b> — o padrão —, 7 dias, Até a data ou Permanente) e escreva o motivo (obrigatório). Permanente pede uma confirmação. Ninguém libera a si mesmo: o próprio nome não aparece na lista (só o administrador pode). Cada liberação fica no histórico e avisa o chat da Gestão.<br><b>Encerrar:</b> em <b>Acessos remotos ativos</b>, toque em <b>Encerrar</b>.<br><b>Ficou de fora?</b> Com o bloqueio ligado, quem está fora da rede sem liberação vê a tela "Você está fora da rede da empresa". Toque em <b>Avisar a Gestão que preciso de acesso</b> e, depois de liberado, em <b>Tentar de novo</b>. O que você não enviou fica guardado no aparelho.',go:'acs'});
if(!HELP.some(x=>x.id=='minhaconta'))HELP.push({id:'minhaconta',t:'Minha conta: meus acessos',k:'minha conta meus acessos meu acesso remoto historico pessoal senha trocar lgpd dados',
  a:'Toque no ícone de pessoas no canto superior direito (<b>Minha conta</b>). Ali você vê seus acessos dos últimos 30 dias (data, hora, endereço de rede e aparelho), se tem acesso remoto liberado e até quando, e o botão <b>Alterar minha senha</b>. Se aparecer um acesso que não foi você, troque a senha e avise a Gestão.'});
{const h=HELP.find(x=>x.id=='admin');if(h&&!/Acessos/.test(h.a)){h.a+=' Em <b>Acessos</b> você vê quem entrou, quando e de onde, cadastra a rede da empresa e libera o acesso remoto.';h.k+=' acessos acesso remoto rede ip trava bloqueio'}}

/* ===== manutenção: prévia ao tocar no equipamento + histórico detalhado de cada edição (2026-12-24) ===== */
// campos do "Editar" que entram no histórico, com o rótulo da tela; d = data (mostra dd/mm/aaaa)
const MT_CAMPOS=[['qty','Quantidade'],['rm','RM'],['ent','Data de entrada','d'],['d_rep','Início do reparo','d'],['d_fim','Conclusão','d'],['by_in','Quem entregou'],['rec','Quem recebeu'],['lib','Quem liberou'],['obs','Ocorrido na entrada'],['serv','Manutenção realizada']];
const mtVal=(v,t)=>v==null||v===''?'—':t=='d'?fd(v):String(v);
// diferenças entre o registro antes e depois de salvar (só os campos do Editar; a etapa tem a sua própria linha no histórico)
function mtDiff(a,b){return MT_CAMPOS.filter(([k])=>String(a[k]??'')!==String(b[k]??'')).map(([k,c,t])=>({c,de:mtVal(a[k],t),para:mtVal(b[k],t)}))}
function mtHistHtml(m){const H=m.hist||[];if(!H.length)return `<div>Entrada em ${fd(m.ent)}</div>`;
  return H.map(h=>`<div><b>${hm(h.ts)}</b> · ${esc(h.t||h.st||'')} · ${esc(h.by||'—')}${(h.ch||[]).length?`<ul style="margin:4px 0 0 18px;padding:0;color:var(--mut)">${h.ch.map(x=>`<li>${esc(x.c)}: ${esc(x.de)} → <b style="color:var(--ink)">${esc(x.para)}</b></li>`).join('')}</ul>`:''}</div>`).join('')}
mtEditGo=function(id){const m=S.mt.find(x=>x.id==id);if(!m)return;const st=$('#mst').value,serv=$('#ms2').value.trim(),lib=$('#mpl').value.trim();
  if(st=='Concluído'&&(!serv||!lib)){say('Para concluir, informe a manutenção realizada e quem liberou');return}
  const antes={...m},stAntes=m.st;
  m.qty=Math.max(1,+$('#mq2').value||1);m.rm=$('#mr2').value.trim();m.ent=$('#mde').value||m.ent;m.d_rep=$('#mdr').value;m.d_fim=$('#mdf').value;m.by_in=$('#mpe').value.trim();m.rec=$('#mpr').value.trim();m.lib=lib;m.obs=$('#mo2').value.trim();m.serv=serv;
  const dr=m.d_rep,df=m.d_fim;mtApply(m,st);if(dr)m.d_rep=dr;if(df)m.d_fim=df;
  const ch=mtDiff(antes,m);
  if(!ch.length&&st==stAntes){close_();say('Nada foi alterado');return}
  if(ch.length){m.hist=m.hist||[];m.hist.unshift({ts:Date.now(),st:m.st,by:me(),t:'Edição',ch});ev(m.eq,'Manutenção editada: '+ch.map(x=>x.c).join(', '))}
  save();close_();render();say('Manutenção atualizada')};
const _mtEditH=mtEdit;mtEdit=function(id,need){const r=_mtEditH.apply(this,arguments),m=S.mt.find(x=>x.id==id),tl=document.querySelector('#dlg .tl');
  if(m&&tl){tl.innerHTML=mtHistHtml(m);const lb=tl.previousElementSibling;if(lb&&lb.tagName=='LABEL')lb.textContent='Histórico (cada alteração salva)'}return r};
// prévia: tudo o que importa para decidir rápido, sem abrir o Editar
function mtVer(id){const m=S.mt.find(x=>x.id==id);if(!m)return;
  const u=m.unit?rawUnit(m.unit):null,b=m.bo?S.bo.find(x=>x.id==m.bo):null,kit=b&&b.eq!=m.eq?b.eq:m.eq,fim=m.st=='Concluído'&&m.d_fim?m.d_fim:td();
  const parado=m.ent?Math.max(0,Math.round((new Date(fim+'T00:00:00')-new Date(m.ent+'T00:00:00'))/864e5)):null,ug=m.st!='Concluído'?urg(m.eq,m.ent||td()):null;
  const cst=({'Concluído':'ok','Em reparo':'wr','Aguardando peça':'bad','Entrada':'n'})[m.st]||'n';
  const kv=(l,v)=>`<div style="padding:6px 0;border-top:1px solid var(--ln)"><div class="sub" style="margin:0">${l}</div><div>${v}</div></div>`;
  const pecas=S.po.filter(p=>p.eq==kit||p.eq==m.eq).sort((a,c)=>(poOpen(c)?1:0)-(poOpen(a)?1:0)).slice(0,8);
  const ant=S.mt.filter(x=>x.eq==m.eq&&x.id!=m.id).sort((a,c)=>String(c.ent||'').localeCompare(String(a.ent||''))),antV=(DATA.bo||[]).filter(x=>x.eq==m.eq);
  const ph=P.filter(p=>(p.kind=='mt'&&p.ex==m.id)||(b&&p.kind=='bo'&&p.ex==b.id));
  dlg(`<h2>${nm(m.eq)}</h2><div class="sub">${m.qty} un${u?' · série '+(esc(u.sn)||'pendente'):''}${m.rm?' · RM '+esc(m.rm):''}${b?' · B.O. '+esc(b.id):''}${kit!=m.eq?' · acessório de '+esc(kit):''}</div>
  <div class="steps" style="margin-top:8px"><span class="chip ${cst}">${esc(m.st)}</span>${parado!=null?`<span class="chip ${m.st=='Concluído'?'n':parado>14?'bad':parado>5?'wr':'n'}">${m.st=='Concluído'?'Ficou '+parado+' d na manutenção':'Parado há '+parado+' d'}</span>`:''}${ug&&ug.lvl!='n'?`<span class="chip ${ug.lvl}">${ug.lvl=='bad'?'Urgente: faz falta no estoque':'Atenção: costuma sair'}</span>`:''}${pecas.some(poOpen)?`<span class="chip wr">${pecas.filter(poOpen).length} peça(s) a caminho</span>`:''}</div>
  ${ug?`<div class="sub" style="margin-top:6px">${esc(ug.txt)}</div>`:''}
  <label>O que aconteceu (entrada)</label><div class="sub" style="margin:0;color:var(--ink);white-space:pre-wrap">${esc(m.obs)||'Sem observação.'}</div>
  <label>O que foi feito (saída)</label><div class="sub" style="margin:0;color:var(--ink);white-space:pre-wrap">${esc(m.serv)||'Ainda não informado.'}</div>
  <div class="g2" style="margin-top:10px"><div><label>Datas</label>${kv('Entrada',mtVal(m.ent,'d'))}${kv('Início do reparo',mtVal(m.d_rep,'d'))}${kv('Conclusão',mtVal(m.d_fim,'d'))}</div>
  <div><label>Pessoas</label>${kv('Quem entregou',esc(m.by_in)||'—')}${kv('Quem recebeu',esc(m.rec)||'—')}${kv('Quem liberou',esc(m.lib)||'—')}</div></div>
  <label>Peças e compras deste equipamento</label>${pecas.length?pecas.map(p=>`<div class="row c" onclick="poDet(${jsv(p.id)})"><div class="m"><b>${esc(p.piece)} ×${p.qty}</b><span>${esc(p.st)}${poOpen(p)?' · '+esc(poSla(p).txt):''}${p.urg=='Alta'?' · urgência alta':''}</span></div></div>`).join(''):'<div class="sub" style="margin:0">Nenhum pedido de peça.</div>'}
  ${ph.length?`<label>Fotos</label><div class="ph">${ph.map(p=>`<img src="${esc(urlSegura(p.d))}" alt="" onclick="window.open(this.src)">`).join('')}</div>`:''}
  <label>Histórico desta manutenção</label><div class="tl">${mtHistHtml(m)}</div>
  <label>Manutenções anteriores deste equipamento (${ant.length+antV.length})</label>${ant.length||antV.length?`<div class="tl">${ant.slice(0,5).map(x=>`<div><b>${fd(x.ent)}</b> · ${esc(x.st)} · ${esc(x.obs)||'—'}${x.serv?' · feito: '+esc(x.serv):''}</div>`).join('')}${antV.slice(0,Math.max(0,5-ant.length)).map(x=>`<div><b>${fd(x.ent)}</b> · ${esc(x.obsE)||'—'}</div>`).join('')}</div>`:'<div class="sub" style="margin:0">Primeira manutenção registrada.</div>'}
  <label for="mtv_st">Situação da manutenção</label><select id="mtv_st" onchange="mtVerSet(${jsv(m.id)},this.value)">${MS.map(s=>`<option ${s==m.st?'selected':''}>${s}</option>`).join('')}</select>
  <div class="act"><button class="btn" onclick="close_()">Fechar</button>${m.st!='Concluído'?`<button class="btn tbad" onclick="mtCancVer(${jsv(m.id)})">Cancelar manutenção</button>`:''}${b?`<button class="btn" onclick="boDlg(${jsv(b.id)})">Abrir B.O.</button>`:''}<button class="btn" onclick="close_();mtPedirPeca(${jsv(m.id)})">Pedir peça</button><button class="btn p" onclick="mtEdit(${jsv(m.id)})">Editar</button></div>`)}
// ações do pop-up (pedido do dono, 2026-12-28: os botões do equipamento saíram da fila e ficam só aqui)
function mtVerSet(id,s){mtSet(id,s);const d=$('#dlg');if(d.open&&d.querySelector('#mtv_st'))mtVer(id)}   // concluir sem o serviço abre o Editar: aí não volta
function mtCancVer(id){mtCanc(id);const v=[...$('#dlg').querySelectorAll('.act button')].find(x=>x.textContent=='Voltar');if(v&&$('#dlg h2')?.textContent=='Cancelar manutenção')v.setAttribute('onclick',`mtVer(${jsv(id)})`)}
// na fila, tocar na linha abre a prévia; os botões e a situação ficam dentro dela (pedido do dono, 2026-12-28)
mtList=function(){const L=S.mt.filter(m=>(m.st!='Concluído')==(EXT=='a')&&(!SQ.mt||smart(SQ.mt,m.eq+' '+(m.obs||'')+' '+(m.rm||'')+' '+(m.serv||''))));
  return L.map(m=>{const pp=[m.by_in?'Entregue por '+esc(m.by_in):'',m.rec?'recebido por '+esc(m.rec):'',m.lib?'liberado por '+esc(m.lib):''].filter(Boolean).join(' · '),v=`mtVer(${jsv(m.id)})`;
  return `<div class="row c" role="button" tabindex="0" title="Abrir: ver detalhes e ações" onclick="${v}" onkeydown="if(event.key=='Enter'||event.key==' '){event.preventDefault();${v}}">${thumb(m.eq)}<div class="m"><b>${m.qty}× ${nm(m.eq)}</b><span>${esc(m.obs)||'Sem observação'} · entrada ${fd(m.ent)}${m.d_rep?' · reparo '+fd(m.d_rep):''}${m.d_fim?' · conclusão '+fd(m.d_fim):''}${m.rm?' · RM '+esc(m.rm):''}${m.st!='Concluído'?' · '+urg(m.eq,m.ent||td()).txt:''}</span>${pp?`<span>${pp}</span>`:''}${m.serv?`<span>Feito: ${esc(m.serv)}</span>`:''}</div><span class="chip ${({'Concluído':'ok','Em reparo':'wr','Aguardando peça':'bad'})[m.st]||'n'}">${esc(m.st)}</span></div>`}).join('')||'<div class="empty">Nenhum item.</div>'};
{const h=HELP.find(x=>x.id=='manut');if(h){h.k+=' previa prévia detalhes ver resumo historico alteracao alterações registro quem mudou';h.a=h.a.replace('</ol>','<li>Toque na foto ou no nome do equipamento para ver a <b>prévia</b>: situação, dias parado, urgência, o que aconteceu e o que foi feito, datas, pessoas, peças pedidas, fotos, histórico e manutenções anteriores. É ali que ficam os botões do equipamento: <b>Situação</b>, <b>Editar</b>, <b>Pedir peça</b> e <b>Cancelar manutenção</b>.</li><li>Cada vez que alguém salva o Editar, o histórico guarda <b>o que mudou</b> (de → para), quem mudou e quando.</li></ol>')}}
/* ===== buscar e conferir, dentro da conferência da expedição (pedido do dono, 2026-12-28) =====
   Busca inteligente nas linhas desta RM (equipamentos e acessórios do kit, patrimônio, série) e confirma dali, com as regras de sempre (lnConf).
   Spec: docs/superpowers/specs/2026-12-28-buscar-conferir-design.md */
let BCQ='';
const bcPode=x=>!!x&&lnEdit(x)&&canExp();
const bcSt=l=>l.L&&l.L.st||'';
// kit cujos acessórios ainda não foram todos conferidos: a regra de sempre (kitFalta) não deixa confirmar
const bcTrava=(x,l)=>{if(l.idx!='m'||bcSt(l))return null;const f=kitFalta(x,l.t,phk(x));return f.f?f:null};
function bcLinhas(x){return lines(x,phk(x)).map(l=>{const t=l.t,m=l.idx=='m',u=m&&t.unit?rawUnit(t.unit):null,e=eqf(t.eq)||{};
  return {t:lnName(t,l.idx),sub:[m?e.p:'',u&&u.sn,m?'':t.eq].filter(Boolean).join(' '),l}})}
function bcRes(){const x=EX(cx);if(!x)return '';const R=buscar(BCQ,bcLinhas(x),40);
  if(!R.length)return '<div class="empty">Nada nesta RM com esse nome.</div>';
  return R.map(o=>{const {t,idx}=o.l,st=bcSt(o.l),ret=retirado(t),ed=bcPode(x)&&!ret,u=idx=='m'&&t.unit?rawUnit(t.unit):null,a=`${jsv(t.id)},'${idx}'`;
    const chip=ret?'<span class="chip n">Retirado</span>':st?`<span class="chip ${st=='conf'?'ok':'wr'}">${esc(LSN[st]||st)}</span>`:'<span class="chip bad">Pendente</span>';
    const bt=!ed?'':!st?`<button class="btn s p" type="button" onclick="bcConf(${a})">Confirmar</button>`:st=='conf'?`<button class="btn s" type="button" onclick="bcConf(${a})">Desfazer</button>`:`<button class="btn s" type="button" onclick="itemDlg(${jsv(t.id)})">Abrir</button>`;
    const tr=bcTrava(x,o.l);
    return `<div class="row bcr"><div class="m"><b>${esc(o.t)}</b><span>${idx=='m'?(t.qty??t.q??1)+' un'+(u?' · série '+(esc(u.sn)||'pendente'):''):'Acessório do kit'}</span>${tr?`<span>${esc(kitMsg(tr))}</span>`:''}</div>${chip}${bt}</div>`}).join('')}
function bcPinta(){const l=$('#bc_l');if(l)l.innerHTML=bcRes()}
function bcAbre(){if(!bcPode(EX(cx)))return;BCQ='';
  dlg(`<h2>Buscar e conferir</h2><div class="sub">Busque pelo nome (pode ser só um pedaço, mesmo com erro de digitação), pelo patrimônio ou pelo número de série. <b>Enter</b> confirma o primeiro pendente.</div>
  <input id="bc_q" type="search" autocomplete="off" aria-label="Buscar equipamento ou acessório desta RM" placeholder="Ex.: sky s60, 12928" oninput="BCQ=this.value;bcPinta()" onkeydown="if(event.key=='Enter'){event.preventDefault();bcEnter()}">
  <div id="bc_l" class="card" style="margin-top:10px">${bcRes()}</div><div class="act"><button class="btn" onclick="close_()">Fechar</button></div>`);
  setTimeout(()=>$('#bc_q')?.focus(),0)}
function bcConf(tid,idx){lnConf(tid,idx);bcPinta()}   // unidade rastreada sem foto: lnConf abre o item no lugar desta janela
function bcEnter(){const x=EX(cx);if(!bcPode(x)||!BCQ.trim())return;const o=buscar(BCQ,bcLinhas(x),40).find(o=>!bcSt(o.l)&&!retirado(o.l.t)&&!bcTrava(x,o.l));
  if(!o){say('Nenhum item pendente com esse nome');return}lnConf(o.l.t.id,o.l.idx);const i=$('#bc_q');if(i){i.value='';BCQ='';bcPinta();i.focus()}}
const _itemsCardBC=itemsCard;itemsCard=function(x){const h=_itemsCardBC(x);return bcPode(x)?h.replace('</h3>','</h3><button class="btn s p" type="button" style="margin-bottom:6px" onclick="bcAbre()">Buscar e conferir</button>'):h};
HELP.push({id:'buscaconf',t:'Buscar e conferir na expedição',k:'buscar busca pesquisa conferir conferencia confirmar achar equipamento acessorio serie patrimonio expedicao rm',a:'Abra a expedição e, no quadro <b>Conferência</b>, toque em <b>Buscar e conferir</b>. Digite um pedaço do nome (vale com erro de digitação), o patrimônio ou o número de série: aparecem só os itens desta RM, com os acessórios do kit. Toque em <b>Confirmar</b>, ou aperte <b>Enter</b> para confirmar o primeiro pendente e já buscar o próximo. <b>Desfazer</b> tira a confirmação.'});
(function(){const __N=["linhasRM","obsRM","st","fixState","seedState","CO0","aplicarCache","CHAVES_LOCAIS","criarPresenca","cruzar","transporteLocal","transporteSupabase","esc","jsv","urlSegura","nz","fz","smart","subseq","buscar","DAY","td","fd","hm","isoD","dias","addDays","d8","dmm","dAgo","eqf","ovl","isExt","rk","RESA","kitOf","isMode","units","findU","rawUnit","quar","quarAll","cancS","use","livreTrava","saemJunto","where","preInfo","exByKey","hojeLista","livreSufixo","livreLinha","late","pendRM","rmStatEx","rmStat","sem","busy","acessorios","TIPOS_AC","lerPeca","acharPecas","contaPeca","problemas","mudancas","copiaveis","fixaKits","sitBusca","emBusca","foraDoEstoque","contagem","ondeOlhar","TIPOS_EQ","TIPOS_PRINCIPAIS","ESPECIES","tipoTxt","tipoNome","tipoChave","classificar","definirTipos","novaChave","tipoRepetido","MESES_MIN","lerBusca","faixa","faixaTxt","diasDoMes","noPeriodo","combina","destacar","TIPOS_CONFLITO","conflitos","conflitosDoEquip","sugerirNome","porEquipamento","chaveLinha","lerPedido","associar","chaveApelido","termosBusca","ehPeca","parecidos","ligacao","periodo","itensDe","estadoPre","jaExiste","aplicarPre","tercDe","LV","UR","URC","SLA","urg","poOpen","poSla","unseenPO","CATS","catOf","docNo","TIPOS_FICHA","fichaLigada","nomeChave","linkQR","lerEtiqueta","vereditoUnidade","vereditoModelo","motivosAtencao","ficha","partesVisiveis","PARTES","SETORES_QR","QR_PADRAO","outraRMcom","resumoAnalises","faseBO","statusFrente","ativa","podeFechar","analiseRM","TIPOS","SETOR_PADRAO","ABAS","abaDoItem","resumoAbas","retirado","analisar","textoModelo","aplicarAjuste","bemParecido","LOGO1","LOGO2","DL","senhaInvalida","lib","acPode","acAlvos","AC_PRAZOS","AC_PADRAO","acConferir","acPrazo","acQuando","acHa","AC_PER","AC_MOS","AC_PAG","acEv","acOnde","DATA","EQ","RES","$","IC","ic","PPL","KEY","PH","PL","MS","CH","SF","M","P","EI","U","view","cx","Q","T","EXT","RF","CHN","PCH","syncTxt","ref","CDB","PDB","IDB","pt","cur","AV","seen","USERS","UTS","UREF","SES","LOCK","READY","FAIL","LOCKT","isG","seed","fix","load","local","save","setSync","push","initSync","say","dlg","close_","dlgFora","DLGDN","me","ev","chipS","fasesHtml","phChip","EX","spec","thumb","bar","donut","anim","kp","V","exRow","eqList","eqRows","eqRefresh","avRows","avl","avDlg","avRes","resAdd","NAV","render","go","openEx","menuT","theme","whoDlg","setU","chkSet","exDlg","exAdd","itemAdd_old","itemSave_old","itemDlg_old","itemOk_old","shrink","addPhoto_old","advance","pessoaDlg","pessoa","trace","eqDlg","specSave","setImg","mtDlg","mtAdd","mtSet","indDlg","indAdd","indDel","msgsHtml","chatBox","ml","send","fab","fabT","badge","TABS","FUN","allow","hash","rnd","mkUser","uLocal","uSave","uSync","loadUsers","setReady","chkSes","start","lgView","doLogin","logout","pwDlg","pwSave","admView","usDlg","usSave","usDel","usImport","PS","BS","mkId","QRL","JQL","XLL","kb","nm","uev","postSys","pend","snapT","CE","dashView","CALV","CALD","calEvents","calView","calDia","calMove","calDlg","K","kitCopia","kitEq","kitMud","kitServe","kitAces","kitConta","semKit","kitSug","kitDlg","kitDescarta","kitR","kitPinta","kitFoco","kitBusca","kitAcha","kitEnter","kitPeca","kitRes","kitPoe","kitSoma","kitDeixa","kitTodas","kitLista","kitQtd","kitTira","kitVolta","kitJunta","kitTroca","kitTrocar","kitModo","kitCopiaHtml","kitSrc","kitMarca","kitCopiaOk","kitNovaHtml","kitNovaVe","kitNovaOk","kitAplica","kitNomeRM","kitSave","skLista","skMarca","eqExtra","modeSet","unitGen","unitAdd","unitDlg","unitSave","unitRelease","unitLeve","unitToEx","qrDlg","printLbl","CAM","CAMON","stopCam","scanDlg","scanGo","quarDlg","itemAdd","itemSel","itemSave","itemDlg","ckSet","itemOk","addPh","addPhoto","retItem","openBO","boNew","boSel","boGo","boView","boDlg","boDev","boSet","mtTabs","isC","isA","PN","WHO","canPo","POT","poView","poNew","poGo","poDet","poAct","repView","resCanc","resCancGo","demAdd","elig","bkView","bkGen","bkConfirm","bkDo","kmView","kmGo","admView0","SQ","sbox","sfocus","ORIG","RGR","RABAS","resAbaDe","RPER","RQD","RCM","RCR","RCV","RQDT","resLer","resBase","RAC","resAcha","resGroups","resTabs","resLimpa","resSolta","resPer","resDia","resMes","resQd","resEx","resDigita","resSemTxt","resEnt","resCal","resNum","resPinta","resRows","RN","resDlg","resR","resSave","resFind","resEdit","resCancG","resCancGG","resTela","exList","_exd","exEdit","exEditGo","exCanc","exCancGo","mtList","mtEdit","mtEditGo","mtCanc","mtCancGo","_calView","_repView","homeOf","_start","_render","usDelAsk","usEdit","epAttach","eqOpts","upSel","_itemAdd","_itemSel","_itemSave","_poNew","_poGo","_boNew","_boSel","_boGo","_indDlg","_indAdd","nomes","dlN","mtApply","_boSet","poCheck","poUrg","_render2","RSTAT","RGL","resOpen","tmpOut","PDFL","MESES","OC","OCF","O","orcBlank","orcOpen","orcNew","orcSet","orcItem","orcAdd","orcRm","orcRev","orcDup","orcDelAsk","orcDel","orcFromRN","orcFromEx","OF","_render4","_resR2","_exd2","coSet","_adm3","WAX","wa","TERMO","rmPdf","orcPdf","SEC","mySec","convMsgs","LSN","phk","lnEdit","getL","putL","lines","countPend","lnCtx","lnPhoto","lnApply","lnConf","lnQtd","lnQtdGo","lnCanc","lnCancGo","lnObs","lnObsGo","bulkConf","lnConfAll","catConf","confPend","EXCAT","LIC","cfProg","lnRow","itemsCard","_exd7","_adv7","_poV","_render7","LID","A11","a11Apply","a11Set","harmonize","linkLabels","NG","navGroups","DLGOP","DT","dlgA11y","_dlg8","_render8","HELP","HCTX","HVN","HSTOP","hscore","HP","hpKey","hpCtx","hpMsg","hpChips","hpAnswer","hpAsk","hpPanelPos","hpToggle","hpAcc","hpMove","hpClamp","hpPlace","hpInit","_render9","_logout8","TRE","ITF","itOf","itSet","itMark","itUndo","itCard","_exd9","_exRow9","_ofe9","canExp","exNeed","xlog","syncRes","_save10","_resSave10","EXD","EXDQ","exGroups","exDlg2","exdRows","exFromRes","exRet","_pessoa10","advBase","EXO","EXI","_itemsCard10","rmHist","histHtml","boRmHtml","_exd10","_resRows10","rmBar","_resR10","resEditar","resGerarRM","retLines","_retItem10","fkAdd","fkFor","remBO","retRegister","exRetDlg","exRetGo","exClose","exCloseGo","_lnRow10","fkDlg","fkOk","_boSet10","_boDlg10","boRes","boPat","boTxt","boCopy","boPdf","idList","idCard","idRec","idDlg","idGo","_eqRows10","pk","dedup","_send11","CHP","chPairs","postKey","ALD5","poSeenDlg","poMark","poSeen","poSeenAll","_render11","AU","USOK","USERR","LGIN","_usDlg15","devLogin","_logout15","usLoad","_admV15","USIMP","usImportGo","NTS","ACX","NTT","TTL","relMsg","HPSVG","tbIcons","chatIsOpen","chatOpen","chatShow","chatTop","chatClose","hpOpenTop","DRG","drgPlace","RD","cvOf","RD0","rdOf","unread","rdMark","cvSel","_fabT12","_badge12","beep","ntfHide","ntfShow","ntfOpen","ntfCheck","_logout12","_ml12","_render12","ITC","itTog","itTr","ITFC","_itCard13","_exRow13","_ofe13","STG","lnName","lnKey","lnTxt","lnUndoNotes","_lnPhoto13","_lines13","_lnApply13","_lnCancGo13","_bulkConf13","_lnRow13","cfTitle","_itemsCard13","_adv13","ADVL","_exd13","accQ","noOut","_itemsCard14","lnGuard","_lnRow14","_itemsCard15","KMV","KMO","_render16","DB4","usarCache","_local4","_push4","_start4","PEND4","aplicar4","frescas4","_resSave4","_avRes4","_setImg4","_logout4","MAIS","maisLim","maisBtn","_eqRowsM","_resRowsM","LNK5","SEND5","CHAT5","_send5","_start5","_logout5","FOTOS6","BK6","_addPh6","_bkGen6","_start6","_logout6","ACCD","ACCU","accDlg","_renderAcc","rfAberto","kitAberto","rfLivre","resPede","resTravas","rlvTxt","resLiv","resTravar","_resRV","_resSaveV","VENDAS","PRES","PRESE","PRESA","PRESH","PRESL","PREST","AVI","PRESX","_avDlgV","presFoco","presK","presRow","presOnline","presMostrar","presFechar","presTick","presEntrar","presSair","_startV","_logoutV","_renderV","_dlgV","BOT","FRS","PES","pesLoad","pesNome","frSt","frCor","brl","frDe","boLog","boSoltar","_remBOT","_poActT","boAnaliseHtml","frRow","boHist","boParecer","boLiberar","boFechar","frNova","FRB","frCampos","frPes","frCriar","frPode","frDlg","frPesR","frRedist","abrirAnexo","frPo","frSit","frNota","frAnexo","_allowT","_startT","_resSaveMot","RNM","resMotDlg","resMotVolta","resMotGo","qrBase","qrEqId","qrImg","qrEtq","qrEqDlg","_eqExtraQ","QFA","qrFicha","fichaDlg","fichaLista","qrVerSet","qrQuadro","_admQ","abrirQR","lerHashQR","_startQ","QRA","qrGestao","QRI","QRF","QRK","qrRmOk","qrSn","qrVer","qrQ","qrTopo","qrLinhas","qrRodape","vereditoDlg","qrAtualiza","qrItens","qrSeparar","qrDepois","qrForcar","qrPedir","QRTRAVA","QRFORCA","qrIds","qrAgora","qrLib","qrCobre","qrTrava","_lnConfQ","qrConfAmarela","_bulkConfQ","qrTravadas","qrAvisoTrava","_advQ","_pessoaQ","canCad","eqNomeLimpo","eqRepetido","eqQtdOk","eqRenErro","_vEqCad","eqNovoDlg","eqNovoSalvar","_eqDlgCad","fichaToggle","eqCadDlg","eqCadSalvar","renomearAbertos","_usarCacheR","RCANC","resCancelada","_resOpenC","_resSaveC","resReabrirDlg","resReabrirGo","_eqDlgDup","eqDupDlg","eqDupSalvar","EXA","EXAK","ANTES_SAIDA","abaDe","abaK","abaFase","abaItens","abaPend","abaInicial","abaGarante","abaComFase","abaHora","abasCard","_exdA","_openExA","_lnRowA","abaCopiaPS","abaSaiuSep","_lnApplyA","_bulkA","_confPendA","_catConfA","_accDlgA","saidaBloqueio","_advA","_pessoaA","canLoc","canAcr","acrNeed","locNeed","abaPer","resMexe","ACRQ","acrDlg","acrGo","parcLinha","parcGo","parcRecomendar","pendK","pendQ","pendAcha","parcAprovar","parcRecusar","abaMarcado","itemSolta","retirar","guardei","_lnRowR","_abasCardR","TRAVA_SAIU","rmSaiu","rmTrava","_exEditT","_exCancT","_acrDlgT","_retirarT","_parcGoT","_parcRecT","_parcAprT","_parcRecuT","resSaiu","_resEditarT","_resOpenT","_exdT","compBase","compSuf","compRMs","compLetra","compDlg","compAbre","_abasCardT","PREV_ABA","exPrevia","_exRowP","presRm","_renderP","presOn","_msgsHtmlP","presOnTxt","presCanal","presDigHtml","_chatBoxP","PRESDT","presDig","_sendP","PRESVS","PRESOS","presChat","presVivo","_presMostrarP","resQ","itensQ","resFalta","abaIniciada","abaAntes","abaDepois","abaSemEstoque","_itemSaveV","_unitToExV","_qrSepV","_itemAddV","_exdV","resSaiuK","_resEditS","_resCancGS","_resCancGGS","_resRowsS","_resSaveK","EQA","EQF","EQV","EQQ","CFL","CFN","eqAba","eqFiltro","confVista","confBusca","confTxt","confHtml","confLista","confTipo","confBotao","confRow","confLinhas","CFU","CFT","confAcao","confDesfazerMostra","confDesfazer","confAbre","resAbrir","_vEqC","ACF","ACQ","ACU","ACM","ACL","acTodosL","acPend","acUm","acAviso","acFil","acBusca","acPinta","acPassa","acVe","acHtml","acLista","acRow","acMarca","acTodos","acMarcados","acLote","acLoteOk","acUmOk","acGrava","acDesfaz","acContar","acContarOk","acProcurar","acContagem","acKits","acTroca","acLigar","acCadastrar","acNota","acDoEq","_eqDlgA","proN","proNovo","proAvisa","lnFalta","lnPrev","proKeys","_lnApplyP","proLinha","lnNao","lnNaoGo","_lnRowP","PROT","PRON","proDe","proCard","proAb","proAchei","proAcheiOk","proCompra","proCompraOk","_renderPr","JUNA","juntoHtml","juntoTudo","juntoAcertar","rfJunto","avJunto","pedJunto","exJunto","_eqRowsC","_eqDlgC","pendPrevHtml","cancAttr","cancPrevHtml","pendFecha","pendMostra","pendAlvo","_renderPd","PI","PIV","pedAv","pedVista","pedDesenha","pedPend","PCAB","pedPode","pedNovo","pedSair","pedCancelar","pedLerTexto","pedLerArquivos","pedLinha","pedMontar","pedDatas","pedNosso","pedFaltas","pedEscolhe","pedComo","pedQ","PDT","pedAtualiza","pedTrocar","pedReduz","pedDuvida","pedConversa","pedCadastrar","_eqNovoSalvarP","pedCriar","pedRow","pedItens","pedFotoHtml","pedDvHtml","pedCvHtml","pedHtml","_vOrcP","pedLiga","_renderPed","pedDigitando","_aplicar4P","_renomearAbertosP","_logoutP","TRS","TRK","trEtapas","trilha","trilhaAcc","fotosItem","fotosPorEtapa","fotosLinha","_lnRowT","_exdFt","AVS","AVC","avPode","avPer","avPed","avUse","avTermos","avAchar","avLinha","avTxt","_avRowsM","avFaltas","avBarHtml","avBarra","_renderA","avMarca","avQtd","avLimpa","avVer","avGerar","avpOn","avpJanela","avpNomes","avpMonta","avpSair","avpMarca","avpPar","avpParecidos","avpUsa","avpRow","_pede","orcPreHtml","OPB","OPT","orcPre","orcPreAbrir","TOQ","aposToque","_renomearAbertosA","_logoutA","TPC","TPV","tpMapa","tpDe","_renderTp","tpRot","tpBusca","tpMao","tpGere","tpAplica","tpUsos","tpGarante","tpNovo","tpExclui","TGV","tpGerHtml","tpGerDlg","tpGerPinta","tpGerAdd","eqTipoSel","eqTipoMuda","eqTipoCria","tpPoe","tpValor","_tpHtmlG","_vEqTg","AVF","avfTem","avfOk","avfBt","avfHtml","avfPinta","avfAbre","avfTp","avfSet","avfLiv","avfZera","avfLimpa","_logoutF","TPX","TPE","TPL","TPU","tpEsc","tpPend","tpMarc","tpHtml","tpPinta","tpMarca","tpTroca","tpTodos","tpAceita","tpDesfaz","EXB","EXPOP","EXRD","EXMK","EXPT","_itCardB","_histHtmlB","_chatBoxB","exMsgs","exNovas","exLido","itSum","exBar","exPopHtml","exPop","exBarPinta","_dlgB","_mlB","_renderB","_exdB","toastTopo","_sayT","_dlgT","retCedo","retEsp","kitFalta","kitMsg","_lnConfK","_lnQtdK","_lnQtdGoK","_lnCancK","_lnObsK","_lnNaoK","RPC","retParc","retParcR","retParcGo","retBOde","retPronto","retItemDlg","retItemGo","retBloq","BOR","retBO","retBOLe","retBOResumo","retBOPinta","retBOTipo","retBOSegue","retBOVolta","retBOGo","RIC","_lnRowK","_itemsCardK","exclPode","exclPede","EXCL_MOT","exclCanc","exclAntes","exclNome","exclQtd","exclPedidos","exclRadios","exclVal","EXCD","EXCL_CTX","exclCtx","exclPedDlg","exclPedGo","exclDlg","exclSegue","exclGo","exclRecusar","exclRecusarGo","_retirarE","_lnCancE","_lnQtdGoE","_lnNaoGoE","_lnApplyE","_advanceE","_lnRowE","SAY_ERRO","_sayV","PL_VB","plFix","_sayPl","AN_TIPO","anHist","anCalc","anEx","anIA","anEnviar","anEnviarGo","anTxt","anRefazer","anAprovar","anAplicar","anResp","anAj","anCard","termoOrc","termoEx","_exdTermo","boAcc","boAccCorrige","mtPedirPeca","_startBA","_usarCacheBA","ACS","ACSF","ACSD","ACSL","ACSH","ACSERR","ACSLD","ACSNOVO","ACSFORA","ACSOK","ACSINT","ACSVIS","ACSULT","ACSBT","LIBD","acsTempo","acsGere","acsUA","_allowAcs","_goAcs","_lgViewAcs","_doLoginAcs","_devLoginAcs","_startAcs","_logoutAcs","acsPulsoLiga","acsPulsoDesliga","acsPulso","acsForaView","acsPedir","acsTentar","acsVolta","acsLoad","acsQ","acsLinha","acsHistRows","acsHist","acsFiltro","acsBuscaDig","acsBusca","acsMais","acsView","_admVAcs","libDlg","libPz","libJa","libLer","libGo","libEnvia","revDlg","revGo","trvDlg","trvPasso2","trvGo","redeAqui","redeAquiGo","redeDlg","redeGo","redeDel","redeDelGo","_renderAcs","contaDlg","MT_CAMPOS","mtVal","mtDiff","mtHistHtml","_mtEditH","mtVer","mtVerSet","mtCancVer","BCQ","bcPode","bcSt","bcTrava","bcLinhas","bcRes","bcPinta","bcAbre","bcConf","bcEnter","_itemsCardBC"];
  for(const __n of __N){if(__n.startsWith('__'))continue;let __v;try{__v=eval(__n)}catch(e){continue}  // ReferenceError = nome inexistente
    if(__n in globalThis&&globalThis[__n]===__v)continue;
    try{Object.defineProperty(globalThis,__n,{configurable:true,get:()=>eval(__n),set:__x=>{globalThis.__nmv=__x;eval(__n+'=globalThis.__nmv')}})}catch(e){}}})();

load();(async()=>{READY=true;U=await AU.iniciar().catch(()=>null);if(U)start();else lgView()})();


/* ===== ajuda atualizada (2026-12-24): exclusão pela Gestão, análise do agente, RM no modelo da empresa, termo de remessa, importador da RM, B.O. de acessório ===== */
{const h=HELP.find(x=>x.id=='orc');if(h){h.k+=' acompanha acompanham equipamentos alfabetica ordem acessorios somados modelo empresa';h.a='<ol><li>Orçamentos → Nova RM.</li><li>Preencha cliente, job, período, equipamentos e observações. O campo <b>Acompanha os equipamentos</b> diz o que vai junto (ex.: técnico, case, cabos).</li><li>Em "Dados do termo" complete endereço, CNPJ e representante do cliente.</li><li>Toque em Baixar PDF: a RM sai no modelo atual da empresa, com a lista em <b>ordem alfabética</b> e os acessórios como linhas normais, já somados.</li></ol>O <b>termo de remessa</b> não sai mais junto: é um botão à parte na expedição, depois da conferência de saída (veja "Termo de remessa"). Dica: dentro de uma Reserva ou Expedição use "Gerar RM" para trazer os dados prontos. "Nova revisão" cria a letra seguinte (B, C…).'}}
{const h=HELP.find(x=>x.id=='bo');if(h){h.k+=' acessorio acessorios peca manutencao compras kit';h.a+=' <b>B.O. de acessório:</b> quando o problema é num acessório de um kit, a manutenção abre só para a peça (não para o kit inteiro) e o "Pedir peça" já chega em Compras com a peça escrita. Entradas antigas são corrigidas sozinhas.'}}
{const h=HELP.find(x=>x.id=='pedido');if(h){h.k+=' rm remessa numero revisao telefone filme periodo carregamento devolucao acompanha';h.a+=' <b>Importar uma RM:</b> em Disponibilidade e Orçamentos o sistema também lê a RM da empresa: número e revisão, cliente, telefones, filme, período alugado (separado do carregamento e da devolução), "Acompanha os equipamentos" e observações.'}}
{const nova=(o)=>{if(!HELP.some(x=>x.id==o.id))HELP.push(o)};
nova({id:'exclusao',t:'Tirar ou diminuir equipamento da expedição',k:'excluir exclusao retirar tirar diminuir quantidade cancelado cancelar item pedir exclusao recusar analisar pedido substituto cliente avisado gestao diretoria',a:'Só a <b>Gestão</b> e a <b>Diretoria</b> tiram ou diminuem equipamento de uma expedição (Retirar, Cancelado na conferência, diminuir quantidade ou tirar no Editar RM). Acrescentar, aumentar a quantidade e o retorno continuam livres.<ol><li><b>Gestão/Diretoria:</b> toque em <b>Excluir</b> na linha, informe quantidade, motivo e a explicação, responda "Cliente avisado?" e "Precisa de substituto?", confira o resumo e toque em <b>Confirmo a exclusão</b>.</li><li><b>Expedição, Locação e Comercial:</b> toque em <b>Pedir exclusão</b> (quantidade, motivo e explicação). A linha fica marcada <b>Exclusão pedida</b> e a RM não sai até a Gestão ou a Diretoria tocar em <b>Analisar pedido</b> ou <b>Recusar</b> (com motivo).</li></ol>Tudo fica no histórico da RM e os setores são avisados. Depois da saída, o botão <b>Cancelar expedição</b> some.',go:'exp'});
nova({id:'agente',t:'Enviar orçamento para análise (agente e Gestão)',k:'agente analise analisar enviar para analise parecer orientacao aprovar devolver nova analise aplicar ajustes substituto esquecido falta ia inteligencia',a:'<ol><li>No orçamento, toque em <b>Enviar para análise</b> (pode deixar um recado). A etiqueta muda para <b>Em análise</b> e a Gestão é avisada.</li><li>O agente confere o pedido inteiro: o que está livre, o que falta (com substituto), o que costuma sair junto e foi esquecido, e pontos de atenção.</li><li>A <b>Gestão</b> lê o parecer, ajusta a orientação e toca em <b>Aprovar e devolver</b> ou <b>Pedir nova análise</b>. Preço e desconto são sempre decisão da Gestão: troque <b>[SUA DECISÃO]</b> antes de aprovar.</li><li>A equipe recebe a orientação no próprio orçamento e pode tocar em <b>Aplicar ajustes no orçamento</b>.</li></ol>Nada chega à equipe sem aprovação. A fila "Análises de orçamento" fica em Orçamentos.',go:'orc'});
nova({id:'termo',t:'Termo de remessa',k:'termo remessa declaracao cliente enviar conferencia saida pdf',a:'O <b>Termo de remessa</b> vai para o cliente depois da conferência de saída. Abra a expedição em <b>Alugado</b> (em campo) e toque em <b>Termo de remessa</b>: o PDF é gerado com os dados da RM, pronto para enviar. Ele não serve para a separação nem para a devolução.',go:'exp'});}
