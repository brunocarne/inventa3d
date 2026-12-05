"use strict";
const $=id=>document.getElementById(id);
const brl=v=>(isFinite(v)?v:0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const n=v=>{const x=parseFloat(String(v).replace(',','.'));return isFinite(x)?x:0};
const uid=()=>Math.random().toString(36).slice(2,10);
const hfmt=h=>{const t=Math.round(h*60);return Math.floor(t/60)+'h'+String(t%60).padStart(2,'0')};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- armazenamento ---------- */
const LS='inventa3d.v1';
const DEF_CFG={tarifa:0.9832,potencia:100,valorImpressora:4500,vidaUtil:5000,usaDep:true,usaMan:true,manutAnual:300,horasAno:1200,falha:10,precoHoraMaquina:8,margemMaterial:0,modoPreco:'hora',multiplicador:2.5,validade:7,empresa:'Inventa 3D',contato:'',seq:1,
  filamentos:[{id:'pla',nome:'PLA Básico',preco:100},{id:'petg',nome:'PETG',preco:110},{id:'silk',nome:'PLA Silk',preco:120}]};
let db={cfg:structuredClone(DEF_CFG),quotes:[],clientes:[]};
/* ---------- guardrails de dados: tipagem, limites e saneamento (localStorage e backup importado) ---------- */
const S=(v,max=200)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,max);
const NUM=(v,min=0,max=1e7)=>Math.min(max,Math.max(min,n(v)));
const ID=v=>/^[a-z0-9_-]{1,32}$/i.test(String(v))?String(v):uid();
const ISO=v=>{const d=new Date(v);return isNaN(d)?new Date().toISOString():d.toISOString()};
function cleanPeca(p){p=p||{};const old=p.pp==null;
  return{id:ID(p.id),nome:S(p.nome,120),pp:NUM(old?1:p.pp,1,10000),rep:NUM(old?(p.qtd??1):p.rep,0,10000),h:NUM(p.h,0,1000),m:NUM(p.m,0,59),
    multi:!!p.multi,purga:NUM(p.purga,0,100000),fil:(Array.isArray(p.fil)&&p.fil.length?p.fil:[{}]).slice(0,8).map(f=>({fid:S(f.fid,32),g:NUM(f.g,0,100000)}))}}
function cleanQuote(q){q=q||{};const pecas=(Array.isArray(q.pecas)?q.pecas:[]).slice(0,50).map(cleanPeca);if(!pecas.length)pecas.push(cleanPeca({}));
  // migração: purga global antiga vai para o 1º item, marcado como multicolor
  if(n(q.purga)>0&&!pecas.some(p=>p.multi)){pecas[0].multi=true;pecas[0].purga=NUM(q.purga,0,100000)/Math.max(1,pecas[0].rep)}
  return{id:ID(q.id),numero:q.numero?S(q.numero,12).replace(/\D/g,''):null,data:ISO(q.data),cliente:{nome:S(q.cliente?.nome,120),tel:S(q.cliente?.tel,30).replace(/[^\d()+\- ]/g,'')},
    pecas,outros:NUM(q.outros,0,1e6),prazo:S(q.prazo,80),obs:S(q.obs,1000),total:NUM(q.total,0,1e9),atualizado:q.atualizado?ISO(q.atualizado):undefined}}
function cleanDB(d){d=d||{};const c={...DEF_CFG};const dc=d.cfg||{};
  for(const k of Object.keys(DEF_CFG)){if(k==='filamentos')continue;const def=DEF_CFG[k];if(dc[k]==null)continue;
    c[k]=typeof def==='boolean'?dc[k]===true:typeof def==='number'?NUM(dc[k],0,1e7):S(dc[k],120)}
  if(dc.manutHora!=null&&dc.manutAnual==null)c.manutAnual=NUM(dc.manutHora,0,1000)*c.horasAno;
  if(c.modoPreco!=='mult')c.modoPreco='hora';
  if(Array.isArray(dc.filamentos)&&dc.filamentos.length)c.filamentos=dc.filamentos.slice(0,50).map(f=>({id:ID(f.id),nome:S(f.nome,60),preco:NUM(f.preco,0,10000)}));
  return{cfg:c,quotes:(Array.isArray(d.quotes)?d.quotes:[]).slice(0,5000).map(cleanQuote),
    clientes:(Array.isArray(d.clientes)?d.clientes:[]).slice(0,5000).map(x=>({nome:S(x?.nome,120),tel:S(x?.tel,30).replace(/[^\d()+\- ]/g,'')})).filter(x=>x.nome)}}
function load(){try{const s=localStorage.getItem(LS);if(s)db=cleanDB(JSON.parse(s))}catch(e){}}
function persist(){try{localStorage.setItem(LS,JSON.stringify(db))}catch(e){flash('Aviso: armazenamento indisponível neste modo.')}}
load();
const cfg=()=>db.cfg;

/* ---------- orçamento atual ---------- */
const novaPeca=()=>cleanPeca({fil:[{fid:cfg().filamentos[0]?.id||'',g:0}],pp:1,rep:1});
const novoQuote=()=>cleanQuote({});
let Q=novoQuote();

// filamento inexistente (vazio ou removido do catálogo) cai no 1º do catálogo — nunca custo zero silencioso
function filById(id){const L=cfg().filamentos;return L.find(f=>f.id===id)||L[0]}
const depHora=c=>c.usaDep&&n(c.vidaUtil)>0?n(c.valorImpressora)/n(c.vidaUtil):0;
const manHora=c=>c.usaMan&&n(c.horasAno)>0?n(c.manutAnual)/n(c.horasAno):0;

/* Modelo: cada item = uma PLACA do Bambu Studio.
   tempo e gramas = da placa inteira; pp = peças na placa; rep = quantas vezes imprime a placa.
   multi = placa com mais de 1 cor/filamento (AMS Lite) -> habilita filamentos extras e purga. */
function calc(q=Q){
  const c=cfg(),fal=n(c.falha)/100,mm=n(c.margemMaterial)/100,depH=depHora(c),manH=manHora(c);
  const avgG=(c.filamentos.reduce((a,f)=>a+n(f.preco),0)/Math.max(1,c.filamentos.length))/1000;
  const tot={energia:0,dep:0,man:0,mat:0,purga:0,purgaG:0,fal:0,precoHora:0,precoMult:0,gramas:0,horas:0};
  const itens=q.pecas.map(p=>{
    const rep=Math.max(0,n(p.rep)),pp=Math.max(1,n(p.pp)),hp=n(p.h)+n(p.m)/60,fils=p.multi?p.fil:p.fil.slice(0,1);
    let gp=0,mp=0;for(const f of fils){const g=n(f.g),fi=filById(f.fid);gp+=g;mp+=g/1000*(fi?n(fi.preco):0)}
    const horas=hp*rep,gramas=gp*rep,unidades=pp*rep;
    const purgaG=p.multi?n(p.purga)*rep:0,purga=purgaG*(gp>0?mp/gp:avgG);
    const mat=mp*rep+purga,energia=horas*n(c.potencia)/1000*n(c.tarifa),dep=horas*depH,man=horas*manH;
    const base=energia+dep+man+mat,falC=base*fal;
    const pHora=horas*n(c.precoHoraMaquina)+mat*(1+mm)+falC;      // falha entra uma vez, como custo repassado
    const pMult=(base+falC)*n(c.multiplicador);
    Object.entries({energia,dep,man,mat,purga,purgaG,fal:falC,precoHora:pHora,precoMult:pMult,gramas,horas}).forEach(([k,v])=>tot[k]+=v);
    const total=c.modoPreco==='mult'?pMult:pHora;
    return{nome:p.nome||'Peça',qtd:unidades,horas,gramas,purgaG,matC:mp*rep,purgaC:purga,unit:unidades?total/unidades:0,total,hp,gp,multi:p.multi}});
  const mo=0,out=n(q.outros);
  const custo=tot.energia+tot.dep+tot.man+tot.mat+tot.fal+mo+out;
  const precoHora=tot.precoHora+mo+out,precoMult=tot.precoMult+mo+out,preco=c.modoPreco==='mult'?precoMult:precoHora;
  return{horas:tot.horas,gramas:tot.gramas,purgaG:tot.purgaG,purga:tot.purga,kwh:tot.horas*n(c.potencia)/1000,energia:tot.energia,mat:tot.mat-tot.purga,dep:tot.dep,man:tot.man,falCusto:tot.fal,mo,out,custo,preco,precoHora,precoMult,lucro:preco-custo,itens};
}

/* ---------- render peças ---------- */
function filOptions(sel){return cfg().filamentos.map(f=>`<option value="${esc(f.id)}"${f.id===sel?' selected':''}>${esc(f.nome)} — ${brl(n(f.preco))}/kg</option>`).join('')}
function renderPecas(){
  $('pecas').innerHTML=Q.pecas.map((p,i)=>{const fils=p.multi?p.fil:p.fil.slice(0,1);return `<div class="peca" data-i="${i}">
   <div class="top"><input data-f="nome" value="${esc(p.nome)}" placeholder="Item ${i+1} (ex: chaveiro)" aria-label="Nome do item" maxlength="120">
   ${Q.pecas.length>1?`<button class="x" data-act="delPeca" aria-label="Remover item">×</button>`:''}</div>
   <div class="row r3">
    <div><label>Tempo da placa (h)</label><input data-f="h" type="number" min="0" step="1" inputmode="numeric" value="${esc(p.h)}"></div>
    <div><label>(min)</label><input data-f="m" type="number" min="0" max="59" step="1" inputmode="numeric" value="${esc(p.m)}"></div>
    <div><label>Peças na placa</label><input data-f="pp" type="number" min="1" step="1" inputmode="numeric" value="${esc(p.pp)}"></div>
   </div>
   <label class="chk"><input type="checkbox" data-f="multi"${p.multi?' checked':''}> <span><b>Multicolor</b> — mais de 1 cor/filamento na placa (AMS Lite, gera purga)</span></label>
   <label>${p.multi?'Filamentos da placa inteira (gramas de cada cor, do Bambu Studio)':'Filamento da placa inteira (gramas, do Bambu Studio)'}</label>
   ${fils.map((f,j)=>`<div class="fil" data-j="${j}"><select data-ff="fid" aria-label="Filamento">${filOptions(f.fid)}</select>
     <div class="unit"><input data-ff="g" type="number" min="0" step="0.1" inputmode="decimal" value="${esc(f.g)}" aria-label="Gramas"><span>g</span></div>
     ${fils.length>1?`<button class="x" data-act="delFil" aria-label="Remover filamento">×</button>`:'<span></span>'}</div>`).join('')}
   ${p.multi?`<div class="row" style="margin-top:6px;align-items:end">
     <div><label>Purga da placa ("Flushed")</label><div class="unit"><input data-f="purga" type="number" min="0" step="0.1" inputmode="decimal" value="${esc(p.purga)}"><span>g</span></div></div>
     <div><button type="button" data-act="addFil" style="padding:9px 10px;font-size:13px;width:100%">+ Cor/filamento</button></div></div>`:''}
   <div class="row r1" style="margin-top:6px"><div><label>Quantas vezes imprimir a placa</label><input data-f="rep" type="number" min="1" step="1" inputmode="numeric" value="${esc(p.rep)}"></div></div>
   <div class="sum hint" data-sum></div>
  </div>`}).join('');
}
function renderSums(r){document.querySelectorAll('.peca').forEach((el,i)=>{const it=r.itens[i];if(!it)return;const s=el.querySelector('[data-sum]');
  const warn=(it.hp>24||it.gp>1000)?'<br><b style="color:var(--bad)">Confira: mais de 24 h ou 1 kg por placa é incomum na A1.</b>':'';
  const pg=it.multi?` · purga <b class="num">${Math.round(it.purgaG)} g</b> (${brl(it.purgaC)})`:' · sem purga';
  s.innerHTML=`Total: <b class="num">${it.qtd}</b> peça(s) · <b class="num">${hfmt(it.horas)}</b> · <b class="num">${Math.round(it.gramas)} g</b> = <b class="num">${brl(it.matC)}</b>${pg}<br>Por peça: <b class="num">${hfmt(it.qtd?it.horas/it.qtd:0)}</b> · <b class="num">${(it.qtd?it.gramas/it.qtd:0).toFixed(1).replace('.',',')} g</b> · <b class="num">${brl(it.unit)}</b>${warn}`})}
$('pecas').addEventListener('input',e=>{
  const pe=e.target.closest('.peca');if(!pe)return;const p=Q.pecas[+pe.dataset.i];const f=e.target.dataset.f;
  if(f==='multi'){p.multi=e.target.checked;renderPecas();update();return}
  if(f)p[f]=f==='nome'?S(e.target.value,120):e.target.value;
  if(e.target.dataset.ff){const fi=p.fil[+e.target.closest('.fil').dataset.j];fi[e.target.dataset.ff]=e.target.value}
  update();
});
$('pecas').addEventListener('change',e=>{if(e.target.dataset.f==='multi'){const p=Q.pecas[+e.target.closest('.peca').dataset.i];if(p.multi!==e.target.checked){p.multi=e.target.checked;renderPecas();update()}}});
$('pecas').addEventListener('change',e=>{if(e.target.dataset.ff==='fid'){const pe=e.target.closest('.peca');Q.pecas[+pe.dataset.i].fil[+e.target.closest('.fil').dataset.j].fid=e.target.value;update()}});
$('pecas').addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');if(!b)return;const pe=b.closest('.peca');const p=Q.pecas[+pe.dataset.i];
  if(b.dataset.act==='delPeca')Q.pecas.splice(+pe.dataset.i,1);
  if(b.dataset.act==='addFil')p.fil.push({fid:cfg().filamentos[0]?.id||'',g:0});
  if(b.dataset.act==='delFil')p.fil.splice(+b.closest('.fil').dataset.j,1);
  renderPecas();update();
});
$('addPeca').onclick=()=>{Q.pecas.push(novaPeca());renderPecas();update()};

/* ---------- campos do projeto ---------- */
const bind=[['cNome',v=>Q.cliente.nome=v],['cTel',v=>Q.cliente.tel=v],['outros',v=>Q.outros=v],['prazo',v=>Q.prazo=v],['obs',v=>Q.obs=v]];
bind.forEach(([id,fn])=>$(id).addEventListener('input',e=>{fn(e.target.value);if(id==='cNome')autoTel();update()}));
function autoTel(){const c=db.clientes.find(x=>x.nome.toLowerCase()===Q.cliente.nome.trim().toLowerCase());if(c&&!$('cTel').value){$('cTel').value=c.tel;Q.cliente.tel=c.tel}}
function fillForm(){$('cNome').value=Q.cliente.nome;$('cTel').value=Q.cliente.tel;$('outros').value=Q.outros;$('prazo').value=Q.prazo;$('obs').value=Q.obs;
  $('qNum').textContent=Q.numero?('Nº '+Q.numero):'novo';renderPecas();update()}
function renderClientes(){$('cliList').innerHTML=db.clientes.map(c=>`<option value="${esc(c.nome)}">${esc(c.tel)}</option>`).join('')}

function waLink(r){
  const d=String(Q.cliente.tel).replace(/\D/g,'');if(d.length<10)return null;
  const num=d.length<=11?'55'+d:d;
  const linhas=r.itens.map(i=>`• ${i.qtd}x ${i.nome}: ${brl(i.total)}`).join('\n');
  const t=`Olá ${Q.cliente.nome||''}! Orçamento ${cfg().empresa}${Q.numero?' nº '+Q.numero:''}:\n${linhas}${r.out?'\n• Outros: '+brl(r.out):''}\n*Total: ${brl(r.preco)}*${Q.prazo?'\nPrazo: '+Q.prazo:''}\nValidade: ${cfg().validade} dias.`;
  return 'https://wa.me/'+num+'?text='+encodeURIComponent(t);
}

function update(){
  const r=calc();
  $('rPreco').textContent=brl(r.preco);$('rHoras').textContent=hfmt(r.horas);$('rKwh').textContent=r.kwh.toFixed(2).replace('.',',');
  $('rEn').textContent=brl(r.energia);$('rG').textContent=Math.round(r.gramas);$('rMat').textContent=brl(r.mat);$('rPG').textContent=Math.round(r.purgaG);$('rPur').textContent=brl(r.purga);$('rDep').textContent=brl(r.dep);
  $('rMan').textContent=brl(r.man);$('rFal').textContent=brl(r.falCusto);$('rOut').textContent=brl(r.out);
  $('rCusto').textContent=brl(r.custo);$('rCh').textContent=r.horas>0?brl((r.custo-r.out)/r.horas)+'/h':'—';
  const pct=r.preco>0?r.lucro/r.preco*100:0;
  $('rLucro').innerHTML=r.preco>0?`Lucro <b class="num">${brl(r.lucro)}</b> <span class="pill ${r.lucro>=0?'ok':'bad'}">${pct.toFixed(0)}% do preço</span>${r.lucro<0?' — preço/hora abaixo do custo':''}`:'';
  renderSums(r);
  const alt=cfg().modoPreco==='mult'?['hora de máquina',r.precoHora]:['custo × '+String(cfg().multiplicador).replace('.',','),r.precoMult];
  $('rAlt').innerHTML=r.preco>0?`Comparativo pelo modo ${alt[0]}: <b class="num">${brl(alt[1])}</b>`:'';
  const w=waLink(r);const a=$('btnWpp');if(w){a.href=w;a.style.display='inline-block'}else a.style.display='none';
}

/* ---------- salvar / histórico ---------- */
function salvar(silent){
  if(!Q.numero){Q.numero=String(cfg().seq).padStart(4,'0');cfg().seq=n(cfg().seq)+1}
  const r=calc();Q.total=r.preco;Q.atualizado=new Date().toISOString();
  const i=db.quotes.findIndex(x=>x.id===Q.id);const copy=structuredClone(Q);if(i>=0)db.quotes[i]=copy;else db.quotes.unshift(copy);
  const nome=Q.cliente.nome.trim();if(nome){const c=db.clientes.find(x=>x.nome.toLowerCase()===nome.toLowerCase());if(c)c.tel=Q.cliente.tel||c.tel;else db.clientes.push({nome,tel:Q.cliente.tel})}
  persist();renderClientes();renderHist();fillCfg();$('qNum').textContent='Nº '+Q.numero;if(!silent)flash('Orçamento nº '+Q.numero+' salvo.');
}
$('btnSalvar').onclick=()=>salvar();
$('btnNovo').onclick=()=>ask('Começar um orçamento novo? O atual não salvo será descartado.',()=>{Q=novoQuote();fillForm();flash('')});
function renderHist(){
  const b=$('hBusca').value.trim().toLowerCase();
  const L=db.quotes.filter(q=>!b||(q.cliente.nome||'').toLowerCase().includes(b)||(q.numero||'').includes(b));
  $('hCount').textContent=db.quotes.length;
  $('histList').innerHTML=L.length?L.map(q=>`<div class="hist" data-id="${esc(q.id)}"><div><div class="t">Nº ${esc(q.numero)} · ${esc(q.cliente.nome||'Sem nome')}</div>
   <div class="s">${new Date(q.data).toLocaleDateString('pt-BR')} · ${q.pecas.length} peça(s) · <span class="num">${brl(q.total)}</span></div></div>
   <div class="actions" style="flex-wrap:nowrap"><button data-h="abrir" style="padding:6px 10px">Abrir</button><button data-h="dup" class="ghost" style="padding:6px 10px">Duplicar</button><button data-h="del" class="x" aria-label="Excluir">×</button></div></div>`).join(''):'<p class="hint">Nenhum orçamento salvo.</p>';
}
$('hBusca').oninput=renderHist;
$('histList').addEventListener('click',e=>{
  const b=e.target.closest('button[data-h]');if(!b)return;const id=b.closest('.hist').dataset.id;const q=db.quotes.find(x=>x.id===id);if(!q)return;
  if(b.dataset.h==='abrir'){Q=cleanQuote(structuredClone(q));fillForm();tab('orc')}
  if(b.dataset.h==='dup'){Q=cleanQuote(structuredClone(q));Q.id=uid();Q.numero=null;Q.data=new Date().toISOString();fillForm();tab('orc');flash('Cópia criada — salve para gerar novo nº.')}
  if(b.dataset.h==='del')ask('Excluir orçamento nº '+q.numero+'?',()=>{db.quotes=db.quotes.filter(x=>x.id!==id);persist();renderHist()});
});

/* ---------- config ---------- */
function fillCfg(){document.querySelectorAll('[data-k]').forEach(el=>{if(el.dataset.t==='b')el.checked=!!cfg()[el.dataset.k];else el.value=cfg()[el.dataset.k]});
  cfgCalc();renderFilCat()}
function cfgCalc(){$('depH').textContent=cfg().usaDep?brl(depHora(cfg())):'R$ 0,00 (desligada)';$('manH').textContent=cfg().usaMan?brl(manHora(cfg())):'R$ 0,00 (desligada)'}
document.querySelectorAll('[data-k]').forEach(el=>['input','change'].forEach(ev=>el.addEventListener(ev,()=>{cfg()[el.dataset.k]=el.dataset.t==='b'?el.checked:el.dataset.t==='s'?S(el.value,120):n(el.value);persist();
  cfgCalc();update()})));
function renderFilCat(){
  $('filCat').innerHTML=cfg().filamentos.map((f,i)=>`<div class="fil" data-i="${i}" style="grid-template-columns:minmax(0,1fr) 100px 34px">
   <input data-c="nome" value="${esc(f.nome)}" aria-label="Nome do filamento"><input data-c="preco" type="number" step="1" inputmode="decimal" value="${esc(f.preco)}" aria-label="R$/kg">
   ${cfg().filamentos.length>1?'<button class="x" data-c="del" aria-label="Remover">×</button>':'<span></span>'}</div>`).join('');
}
$('filCat').addEventListener('input',e=>{const r=e.target.closest('.fil');const f=cfg().filamentos[+r.dataset.i];
  if(e.target.dataset.c==='nome')f.nome=e.target.value;if(e.target.dataset.c==='preco')f.preco=n(e.target.value);persist();renderPecas();update()});
$('filCat').addEventListener('click',e=>{if(e.target.dataset.c!=='del')return;const i=+e.target.closest('.fil').dataset.i;const f=cfg().filamentos[i];
  ask('Remover "'+f.nome+'" do catálogo?',()=>{cfg().filamentos.splice(i,1);persist();renderFilCat();renderPecas();update()})});
$('addFil').onclick=()=>{cfg().filamentos.push({id:uid(),nome:'Novo filamento',preco:100});persist();renderFilCat();renderPecas()};

/* ---------- arquivos: folha de compartilhar (iOS) ou download ---------- */
async function saveFile(filename,data,mime){
  const blob=data instanceof Blob?data:new Blob([data],{type:mime});
  try{const file=new File([blob],filename,{type:mime});if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:filename});return true}}catch(e){if(e&&e.name==='AbortError')return false}
  try{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);return true}catch(e){flash('Não foi possível salvar o arquivo aqui.');return false}
}
$('btnExp').onclick=()=>saveFile('inventa3d-backup-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(db,null,1),'application/json');
$('fileImp').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(f.size>5e6)throw 0;if(!d||typeof d!=='object'||!d.cfg||!Array.isArray(d.quotes))throw 0;
  ask('Substituir todos os dados deste aparelho pelo backup?',()=>{db=cleanDB(d);persist();fillCfg();renderHist();renderClientes();Q=novoQuote();fillForm();flash('Backup importado.')})}
  catch(_){flash('Arquivo de backup inválido.')}e.target.value=''};

/* ---------- PDF ---------- */
function gerarPDF(){
  if(!window.jspdf){flash('Biblioteca de PDF não carregou (sem internet?).');return}
  const r=calc();if(!r.itens.length||r.preco<=0){flash('Preencha ao menos uma peça.');return}
  salvar(true);
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4'});const c=cfg();
  const W=210,M=16;let y=18;const ORG=[255,106,26];
  doc.setFillColor(...ORG);doc.rect(0,0,W,30,'F');
  doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(22);doc.text(c.empresa||'Inventa 3D',M,y+2);
  doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text('Impressão 3D sob medida'+(c.contato?'  |  '+c.contato:''),M,y+9);
  doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text('ORÇAMENTO Nº '+Q.numero,W-M,y+2,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(10);const dt=new Date(Q.data);doc.text('Emissão: '+dt.toLocaleDateString('pt-BR'),W-M,y+9,{align:'right'});
  y=42;doc.setTextColor(30);doc.setFontSize(10);doc.setFont('helvetica','bold');doc.text('CLIENTE',M,y);doc.setFont('helvetica','normal');
  doc.text(Q.cliente.nome||'-',M,y+6);doc.text(Q.cliente.tel?'Telefone: '+Q.cliente.tel:'',M,y+11);
  const val=new Date(dt.getTime()+n(c.validade)*864e5);doc.setFont('helvetica','bold');doc.text('VALIDADE',W-M,y,{align:'right'});doc.setFont('helvetica','normal');
  doc.text(val.toLocaleDateString('pt-BR')+' ('+c.validade+' dias)',W-M,y+6,{align:'right'});if(Q.prazo)doc.text('Prazo: '+Q.prazo,W-M,y+11,{align:'right'});
  y=62;const cols=[M,M+84,M+102,M+128,W-M];
  doc.setFillColor(245,244,241);doc.rect(M,y-5,W-2*M,8,'F');doc.setFont('helvetica','bold');doc.setFontSize(9);
  doc.text('DESCRIÇÃO',cols[0]+2,y);doc.text('QTD',cols[1]+8,y,{align:'center'});doc.text('TEMPO/UN',cols[2]+12,y,{align:'center'});doc.text('VALOR UN.',cols[3]+20,y,{align:'right'});doc.text('TOTAL',cols[4]-2,y,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(10);y+=9;
  const line=(desc,qtd,tempo,un,tot)=>{if(y>260){doc.addPage();y=20}const d=doc.splitTextToSize(desc,78);doc.text(d,cols[0]+2,y);doc.text(String(qtd),cols[1]+8,y,{align:'center'});
    doc.text(tempo,cols[2]+12,y,{align:'center'});doc.text(un,cols[3]+20,y,{align:'right'});doc.text(tot,cols[4]-2,y,{align:'right'});y+=5*d.length+2;doc.setDrawColor(227,223,216);doc.line(M,y-4,W-M,y-4)};
  r.itens.forEach(i=>line(i.nome,i.qtd,hfmt(i.qtd?i.horas/i.qtd:0),brl(i.unit),brl(i.total)));
  if(r.out>0)line('Outros (embalagem, frete)','-','-','-',brl(r.out));
  y+=4;doc.setFillColor(...ORG);doc.roundedRect(W-M-80,y-6,80,13,2,2,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(13);
  doc.text('TOTAL',W-M-76,y+2.5);doc.text(brl(r.preco),W-M-4,y+2.5,{align:'right'});doc.setTextColor(30);y+=18;
  doc.setFontSize(9);doc.setFont('helvetica','normal');
  if(Q.obs){doc.setFont('helvetica','bold');doc.text('OBSERVAÇÕES',M,y);doc.setFont('helvetica','normal');const o=doc.splitTextToSize(Q.obs,W-2*M);doc.text(o,M,y+5);y+=5*o.length+8}
  doc.setTextColor(110);const cond=doc.splitTextToSize('Condições: valores válidos até a data indicada. Cores e acabamento podem variar levemente conforme o filamento. Produção iniciada após confirmação do pedido.',W-2*M);
  doc.text(cond,M,Math.max(y,270));
  saveFile('Orcamento '+(c.empresa||'Inventa 3D').replace(/[^\w ]/g,'')+' '+Q.numero+' '+(Q.cliente.nome||'').replace(/[^\p{L}\d ]/gu,'').trim()+'.pdf',doc.output('blob'),'application/pdf')
   .then(ok=>flash(ok?'PDF gerado (nº '+Q.numero+').':'PDF não salvo.'));
}
$('btnPdf').onclick=gerarPDF;

/* ---------- UI util ---------- */
function flash(t){$('msg').textContent=t}
let dlgFn=null;function ask(t,fn){$('dlgTxt').textContent=t;dlgFn=fn;$('dlg').classList.add('on')}
$('dlgNo').onclick=()=>$('dlg').classList.remove('on');$('dlgYes').onclick=()=>{$('dlg').classList.remove('on');dlgFn&&dlgFn()};
function tab(t){document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===t));
  $('tab-orc').hidden=t!=='orc';$('tab-res').hidden=t!=='orc';$('tab-hist').hidden=t!=='hist';$('tab-cfg').hidden=t!=='cfg';if(t==='hist')renderHist();scrollTo(0,0)}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
document.querySelectorAll('[data-goto]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();tab(a.dataset.goto)}));

fillCfg();renderClientes();fillForm();renderHist();

/* ---------- PWA: só registra fora do sandbox (GitHub Pages etc.) ---------- */
try{if('serviceWorker' in navigator&&location.protocol==='https:'&&window.top===window.self){navigator.serviceWorker.register('sw.js').catch(()=>{})}}catch(e){}
