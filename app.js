"use strict";
const $=id=>document.getElementById(id);
const brl=v=>(isFinite(v)?v:0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const{CANAIS,REGIMES,n,depHora,manHora}=Calc;
const{S,NUM,uid,cleanPeca,cleanQuote,cleanDB}=Dados;
const hfmt=h=>{const t=Math.round(h*60);return Math.floor(t/60)+'h'+String(t%60).padStart(2,'0')};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- armazenamento ---------- */
const LS='inventa3d.v1';
let db=cleanDB({});
function load(){try{const s=localStorage.getItem(LS);if(s)db=cleanDB(JSON.parse(s))}catch(e){}}
function persist(){try{localStorage.setItem(LS,JSON.stringify(db));return true}catch(e){flash('Aviso: armazenamento indisponível neste modo.');return false}}
load();
const cfg=()=>db.cfg;

/* ---------- orçamento atual ---------- */
const novaPeca=()=>cleanPeca({fil:[{fid:cfg().filamentos[0]?.id||'',g:0}],pp:1,rep:1});
const novoQuote=()=>cleanQuote({},cfg());
let Q=novoQuote();

/* ---------- render peças ---------- */
const optFil=(v,t,preco,sel)=>`<option value="${esc(v)}"${sel?' selected':''}>${esc(t)} — ${brl(n(preco))}/kg</option>`;
function filOptions(sel){const marcas={};CATALOGO.filamentos.forEach((f,i)=>(marcas[f.marca]??=[]).push(optFil('cat:'+i,f.nome,f.preco)));
  return `<optgroup label="Meus filamentos">${cfg().filamentos.map(f=>optFil(f.id,f.nome,f.preco,f.id===sel)).join('')}</optgroup>`+
    Object.entries(marcas).map(([m,o])=>`<optgroup label="${esc(m)}">${o.join('')}</optgroup>`).join('')}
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
  const pe=e.target.closest('.peca');if(!pe||e.target.dataset.ff==='fid')return;const p=Q.pecas[+pe.dataset.i];const f=e.target.dataset.f;
  if(f==='multi'){p.multi=e.target.checked;renderPecas();update();return}
  if(f)p[f]=f==='nome'?S(e.target.value,120):e.target.value;
  if(e.target.dataset.ff){const fi=p.fil[+e.target.closest('.fil').dataset.j];fi[e.target.dataset.ff]=e.target.value}
  update();
});
$('pecas').addEventListener('change',e=>{if(e.target.dataset.f==='multi'){const p=Q.pecas[+e.target.closest('.peca').dataset.i];if(p.multi!==e.target.checked){p.multi=e.target.checked;renderPecas();update()}}});
$('pecas').addEventListener('change',e=>{if(e.target.dataset.ff!=='fid')return;
  const fi=Q.pecas[+e.target.closest('.peca').dataset.i].fil[+e.target.closest('.fil').dataset.j],v=e.target.value;
  if(!v.startsWith('cat:')){fi.fid=v;update();return}
  fi.fid=Dados.novoFilamentoDoCatalogo(cfg(),CATALOGO.filamentos[+v.slice(4)]);persist();renderFilCat();renderPecas();update()});
$('pecas').addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');if(!b)return;const pe=b.closest('.peca');const p=Q.pecas[+pe.dataset.i];
  if(b.dataset.act==='delPeca')Q.pecas.splice(+pe.dataset.i,1);
  if(b.dataset.act==='addFil')p.fil.push({fid:cfg().filamentos[0]?.id||'',g:0});
  if(b.dataset.act==='delFil')p.fil.splice(+b.closest('.fil').dataset.j,1);
  renderPecas();update();
});
$('addPeca').onclick=()=>{Q.pecas.push(novaPeca());renderPecas();update()};

/* ---------- exemplos prontos ---------- */
const EXEMPLOS=[{nome:'Chaveiro / Miniatura',g:25,h:1,m:20},{nome:'Vaso Decorativo / Estatueta',g:110,h:4,m:45},{nome:'Peça Técnica / Protótipo',g:260,h:9,m:30}];
$('exemplos').addEventListener('click',e=>{const x=EXEMPLOS[e.target.dataset.ex];if(!x)return;const p=Q.pecas[0];
  const usar=()=>{Object.assign(p,{nome:x.nome,h:x.h,m:x.m,pp:1,rep:1,multi:false,purga:0,fil:[{fid:p.fil[0].fid,g:x.g}]});renderPecas();update()};
  if(p.nome||n(p.h)||n(p.m)||p.fil.some(f=>n(f.g)))ask('Substituir os dados da 1ª placa pelo exemplo?',usar);else usar()});

/* ---------- canal, margem e regime: valem no orçamento e viram o padrão ---------- */
function setVenda(k,v){Q[k]=v;cfg()[k]=v;persist();renderVenda();update()}
function renderVenda(){
  $('canais').innerHTML=Object.entries(CANAIS).map(([id,c])=>{const com=id==='CUSTOM'?n(Q.taxaC):c.com,fixa=id==='CUSTOM'?n(Q.taxaF):c.fixa;
    return `<button type="button" data-canal="${id}" aria-pressed="${id===Q.canal}">${esc(c.nome)}<small>${String(com).replace('.',',')}%${fixa?' + '+brl(fixa):''}</small></button>`}).join('');
  $('custom').hidden=Q.canal!=='CUSTOM';$('margem').value=Q.margem;$('margemV').textContent=Q.margem+'%';$('regime').value=Q.regime;
}
$('regime').innerHTML=Object.entries(REGIMES).map(([id,r])=>`<option value="${id}">${esc(r.nome)} (${r.taxa}%)</option>`).join('');
$('canais').addEventListener('click',e=>{const b=e.target.closest('button[data-canal]');if(!b)return;setVenda('canal',b.dataset.canal);$('canais').querySelector('[aria-pressed=true]').focus()});
$('margem').addEventListener('input',e=>setVenda('margem',n(e.target.value)));
$('regime').addEventListener('change',e=>setVenda('regime',e.target.value));
[['taxaC',50],['taxaF',1000]].forEach(([k,max])=>{$(k).addEventListener('input',e=>setVenda(k,NUM(e.target.value,0,max)));
  $(k).addEventListener('change',e=>{e.target.value=Q[k]})});

/* ---------- campos do projeto ---------- */
const bind=[['cNome',v=>Q.cliente.nome=v],['cTel',v=>Q.cliente.tel=v],['outros',v=>Q.outros=v],['prazo',v=>Q.prazo=v],['obs',v=>Q.obs=v]];
bind.forEach(([id,fn])=>$(id).addEventListener('input',e=>{fn(e.target.value);if(id==='cNome')autoTel();update()}));
function autoTel(){const c=db.clientes.find(x=>x.nome.toLowerCase()===Q.cliente.nome.trim().toLowerCase());if(c&&!$('cTel').value){$('cTel').value=c.tel;Q.cliente.tel=c.tel}}
function fillForm(){$('cNome').value=Q.cliente.nome;$('cTel').value=Q.cliente.tel;$('outros').value=Q.outros;$('prazo').value=Q.prazo;$('obs').value=Q.obs;$('taxaC').value=Q.taxaC;$('taxaF').value=Q.taxaF;
  $('qNum').textContent=Q.numero?('Nº '+Q.numero):'novo';renderVenda();renderPecas();renderFotos();update()}
function renderClientes(){$('cliList').innerHTML=db.clientes.map(c=>`<option value="${esc(c.nome)}">${esc(c.tel)}</option>`).join('')}

// embalagem e outros já com as taxas do canal: itens + extras = preço
const extras=r=>r.preco-r.itens.reduce((s,i)=>s+i.total,0);
function waLink(r){
  const d=String(Q.cliente.tel).replace(/\D/g,'');if(d.length<10||r.erro)return null;
  const num=d.length<=11?'55'+d:d;
  const linhas=r.itens.map(i=>`• ${i.qtd}x ${i.nome}: ${brl(i.total)}`).join('\n');
  const t=`Olá ${Q.cliente.nome||''}! Orçamento ${cfg().empresa}${Q.numero?' nº '+Q.numero:''}:\n${linhas}${extras(r)>0.005?'\n• Outros: '+brl(extras(r)):''}\n*Total: ${brl(r.preco)}*${Q.prazo?'\nPrazo: '+Q.prazo:''}\nValidade: ${cfg().validade} dias.`;
  return 'https://wa.me/'+num+'?text='+encodeURIComponent(t);
}

// divisão do custo (soma = custo)
const PARTES=[['Material',r=>r.mat+r.purga,'var(--acc)'],['Energia',r=>r.energia,'var(--ok)'],['Máquina',r=>r.dep+r.man,'var(--mut)'],['Mão de obra',r=>r.mo,'var(--ink)'],['Falha',r=>r.falCusto,'var(--bad)'],['Embalagem',r=>r.embalagem,'var(--acc2)']];
function update(){
  const r=Calc.calcular(Q,cfg()),ok=!r.erro,pcs=r.itens.reduce((s,i)=>s+i.qtd,0),din=v=>ok?brl(v):'—';
  $('rCanal').textContent=CANAIS[r.canal].nome;$('rPreco').textContent=din(r.preco);$('rErro').textContent=r.erro;$('rErro').hidden=ok;
  $('rCusto').textContent=brl(r.custo);$('rCustoPc').textContent=pcs?brl(r.custo/pcs):'—';
  $('rLucro').textContent=din(r.lucro);$('rLucro').style.color=r.lucro<0?'var(--bad)':'var(--ok)';
  $('rPct').textContent=ok&&r.custo>0?'('+(r.lucro/r.custo*100).toFixed(0)+'% sobre o custo)':'';
  $('rTaxas').textContent=brl(r.taxas);$('rImposto').textContent=brl(r.imposto);
  document.querySelectorAll('[data-se]').forEach(el=>el.hidden=!(r[el.dataset.se]>0));
  const partes=PARTES.map(([nome,f,cor])=>({nome,v:f(r),cor})).filter(p=>p.v>0);
  $('rBar').innerHTML=partes.map(p=>`<span style="width:${p.v/r.custo*100}%;background:${p.cor}"></span>`).join('');
  $('rLeg').innerHTML=partes.map(p=>`<span><i style="background:${p.cor}"></i>${p.nome} <b class="num">${brl(p.v)}</b></span>`).join('');
  for(const[k,v]of Object.entries(r.comparativo))$('c'+k).textContent=v>0?brl(v):'—';
  $('rHoras').textContent=hfmt(r.horas);$('rKwh').textContent=r.kwh.toFixed(2).replace('.',',');
  $('rEn').textContent=brl(r.energia);$('rG').textContent=Math.round(r.gramas);$('rMat').textContent=brl(r.mat);$('rPG').textContent=Math.round(r.purgaG);$('rPur').textContent=brl(r.purga);$('rDep').textContent=brl(r.dep);
  $('rMan').textContent=brl(r.man);$('rMO').textContent=brl(r.mo);$('rFal').textContent=brl(r.falCusto);$('rEmb').textContent=brl(r.embalagem);$('rOut').textContent=brl(r.out);
  $('rCh').textContent=r.horas>0?brl(r.custo/r.horas)+'/h':'—';
  renderSums(r);
  const w=waLink(r);const a=$('btnWpp');if(w){a.href=bloqueio(r)?'#':w;a.style.display='inline-block'}else a.style.display='none';
}
// Salvar, PDF, WhatsApp e Copiar texto: '' libera, senão o motivo
const bloqueio=r=>r.erro||(r.preco>0&&(r.horas||r.gramas)?'':'Preencha ao menos uma peça.');
$('btnWpp').addEventListener('click',e=>{const m=bloqueio(Calc.calcular(Q,cfg()));if(m){e.preventDefault();flash(m)}});

/* ---------- fotos: até 3, reduzidas, salvas no orçamento ---------- */
function renderFotos(){
  $('fotos').innerHTML=Q.fotos.map((f,i)=>`<div class="foto"><img src="${esc(f)}" alt="Foto ${i+1}"><button type="button" class="x" data-foto="${i}" aria-label="Remover foto ${i+1}">×</button></div>`).join('')+
    (Q.fotos.length<3?'<label class="addFoto">+ Foto<input type="file" accept="image/*" multiple hidden></label>':'');
}
async function reduzirFoto(file){
  const img=await createImageBitmap(file),k=Math.min(1,600/Math.max(img.width,img.height));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);img.close();   // fundo branco: PNG transparente não vira preto
  return c.toDataURL('image/jpeg',0.7);
}
$('fotos').addEventListener('change',async e=>{
  const q=Q,arquivos=[...e.target.files];e.target.value='';let aviso='';
  for(const file of arquivos){
    try{const f=await reduzirFoto(file);if(q.fotos.length<3)q.fotos.push(f);else aviso='No máximo 3 fotos.'}
    catch(_){aviso='Arquivo não é uma imagem.'}}
  if(q===Q){renderFotos();flash(aviso)}
});
$('fotos').addEventListener('click',e=>{const b=e.target.closest('button[data-foto]');if(!b)return;Q.fotos.splice(+b.dataset.foto,1);renderFotos()});

/* ---------- copiar texto: sem custo nem lucro ---------- */
function textoOrcamento(r){
  const t=[`Orçamento ${cfg().empresa}${Q.numero?' nº '+Q.numero:''}`,...r.itens.map(i=>`• ${i.qtd}x ${i.nome}`),
    'Total no Pix: '+brl(r.comparativo.PIX),'Total no Cartão: '+brl(r.comparativo.CARD)];
  if(r.canal!=='PIX'&&r.canal!=='CARD')t.push(`Total ${CANAIS[r.canal].nome}: ${brl(r.preco)}`);
  if(Q.prazo)t.push('Prazo: '+Q.prazo);
  t.push(`Validade: ${cfg().validade} dias.`);
  return t.join('\n');
}
$('btnCopiar').onclick=async()=>{
  const r=Calc.calcular(Q,cfg()),m=bloqueio(r);if(m){flash(m);return}
  try{await navigator.clipboard.writeText(textoOrcamento(r));flash('Texto copiado.')}catch(_){flash('Não foi possível copiar o texto.')}
};

/* ---------- salvar / histórico ---------- */
const SEM_ESPACO='Sem espaço para salvar. Remova fotos ou exclua orçamentos antigos.';
function salvar(silent){
  const r=Calc.calcular(Q,cfg()),m=bloqueio(r);if(m){flash(m);return false}
  const antes={quotes:[...db.quotes],clientes:db.clientes.map(c=>({...c})),seq:cfg().seq,numero:Q.numero};
  if(!Q.numero){Q.numero=String(cfg().seq).padStart(4,'0');cfg().seq=n(cfg().seq)+1}
  Q.total=r.preco;Q.atualizado=new Date().toISOString();
  const i=db.quotes.findIndex(x=>x.id===Q.id);const copy=structuredClone(Q);if(i>=0)db.quotes[i]=copy;else db.quotes.unshift(copy);
  const nome=Q.cliente.nome.trim();if(nome){const c=db.clientes.find(x=>x.nome.toLowerCase()===nome.toLowerCase());if(c)c.tel=Q.cliente.tel||c.tel;else db.clientes.push({nome,tel:Q.cliente.tel})}
  if(!persist()){db.quotes=antes.quotes;db.clientes=antes.clientes;cfg().seq=antes.seq;Q.numero=antes.numero;flash(SEM_ESPACO);return false}
  renderClientes();renderHist();fillCfg();$('qNum').textContent='Nº '+Q.numero;if(!silent)flash('Orçamento nº '+Q.numero+' salvo.');return true;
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
  if(b.dataset.h==='abrir'){Q=cleanQuote(structuredClone(q),cfg());fillForm();tab('orc')}
  if(b.dataset.h==='dup'){Q=cleanQuote(structuredClone(q),cfg());Q.id=uid();Q.numero=null;Q.data=new Date().toISOString();fillForm();tab('orc');flash('Cópia criada — salve para gerar novo nº.')}
  if(b.dataset.h==='del')ask('Excluir orçamento nº '+q.numero+'?',()=>{db.quotes=db.quotes.filter(x=>x.id!==id);persist();renderHist()});
});

/* ---------- config ---------- */
function fillCampo(el){if(el.dataset.t==='b')el.checked=!!cfg()[el.dataset.k];else el.value=cfg()[el.dataset.k]}
function fillCfg(){document.querySelectorAll('[data-k]').forEach(fillCampo);renderImp();cfgCalc();renderFilCat()}
function cfgCalc(){$('depH').textContent=cfg().usaDep?brl(depHora(cfg())):'R$ 0,00 (desligada)';$('manH').textContent=cfg().usaMan?brl(manHora(cfg())):'R$ 0,00 (desligada)'}
// o mesmo campo existe na aba Orçamento e na Config: atualiza o gêmeo
document.querySelectorAll('[data-k]').forEach(el=>['input','change'].forEach(ev=>el.addEventListener(ev,()=>{const k=el.dataset.k;
  cfg()[k]=el.dataset.t==='b'?el.checked:el.dataset.t==='s'?S(el.value,120):NUM(el.value,0,el.max?+el.max:1e7);persist();
  document.querySelectorAll('[data-k="'+k+'"]').forEach(o=>{if(o!==el)fillCampo(o)});
  if(ev==='change'&&el.type==='number')fillCampo(el);
  cfgCalc();update()})));
/* ---------- impressora: marca -> modelo ---------- */
function renderImp(marca){const L=CATALOGO.impressoras,atual=L.find(i=>i.nome===cfg().impressora);marca=marca??atual?.marca??'';
  const op=(v,t,sel)=>`<option value="${esc(v)}"${v===sel?' selected':''}>${esc(t)}</option>`;
  document.querySelectorAll('[data-imp="marca"]').forEach(el=>el.innerHTML=op('','— escolher —',marca)+[...new Set(L.map(i=>i.marca))].map(m=>op(m,m,marca)).join(''));
  document.querySelectorAll('[data-imp="modelo"]').forEach(el=>{el.disabled=!marca;el.innerHTML=op('','— escolher —',cfg().impressora)+L.filter(i=>i.marca===marca).map(i=>op(i.nome,i.nome,cfg().impressora)).join('')})}
document.querySelectorAll('[data-imp]').forEach(el=>el.addEventListener('change',()=>{
  if(el.dataset.imp==='marca'){renderImp(el.value);return}
  const imp=CATALOGO.impressoras.find(i=>i.nome===el.value);if(!imp)return;Dados.aplicarImpressora(cfg(),imp);persist();fillCfg();update()}));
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
$('fileImp').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>20e6)throw 0;const d=JSON.parse(await f.text());if(!d||typeof d!=='object'||!d.cfg||!Array.isArray(d.quotes))throw 0;
  ask('Substituir todos os dados deste aparelho pelo backup?',()=>{const ant=db;db=cleanDB(d);if(!persist()){db=ant;flash(SEM_ESPACO);return}fillCfg();renderHist();renderClientes();Q=novoQuote();fillForm();flash('Backup importado.')})}
  catch(_){flash('Arquivo de backup inválido.')}e.target.value=''};

/* ---------- PDF ---------- */
function gerarPDF(){
  if(!window.jspdf){flash('Biblioteca de PDF não carregou (sem internet?).');return}
  if(!salvar(true))return;   // bloqueado ou sem espaço: o aviso já está na tela
  const r=Calc.calcular(Q,cfg());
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
  if(extras(r)>0.005)line('Outros (embalagem, frete)','-','-','-',brl(extras(r)));
  y+=4;doc.setFillColor(...ORG);doc.roundedRect(W-M-80,y-6,80,13,2,2,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(13);
  doc.text('TOTAL',W-M-76,y+2.5);doc.text(brl(r.preco),W-M-4,y+2.5,{align:'right'});doc.setTextColor(30);y+=18;
  doc.setFontSize(9);doc.setFont('helvetica','normal');
  // fotos lado a lado, mantendo a proporção; foto ilegível (backup adulterado) fica de fora
  const cel=(W-2*M-8)/3;
  const fotos=Q.fotos.flatMap(f=>{try{const p=doc.getImageProperties(f),k=cel/Math.max(p.width,p.height);return[{f,w:p.width*k,h:p.height*k}]}catch(_){return[]}});
  if(fotos.length){const alt=Math.max(...fotos.map(f=>f.h));if(y+alt>285){doc.addPage();y=20}
    fotos.forEach((f,i)=>doc.addImage(f.f,'JPEG',M+i*(cel+4),y,f.w,f.h));y+=alt+8}
  if(Q.obs){if(y+5*doc.splitTextToSize(Q.obs,W-2*M).length+5>285){doc.addPage();y=20}doc.setFont('helvetica','bold');doc.text('OBSERVAÇÕES',M,y);doc.setFont('helvetica','normal');const o=doc.splitTextToSize(Q.obs,W-2*M);doc.text(o,M,y+5);y+=5*o.length+8}
  if(y>282){doc.addPage();y=20}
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
