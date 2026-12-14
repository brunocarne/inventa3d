"use strict";
/* Padrões, limpeza de dados (localStorage e backup) e inclusão de itens do catálogo. Sem DOM. */
(function(g){
const{CANAIS,REGIMES,n}=g.Calc||require('./calc.js');
const uid=()=>Math.random().toString(36).slice(2,10);
const DEF_CFG={tarifa:0.9832,potencia:100,valorImpressora:4500,vidaUtil:5000,usaDep:true,usaMan:true,manutAnual:300,horasAno:1200,falha:10,validade:7,empresa:'Inventa 3D',contato:'',seq:1,
  perda:0,usaMO:false,moPreparo:15,moAcabamento:20,moHora:30,embalagem:0,canal:'PIX',margem:120,regime:'MEI',taxaC:12,taxaF:0,impressora:'',
  filamentos:[{id:'pla',nome:'PLA Básico',preco:100},{id:'petg',nome:'PETG',preco:110},{id:'silk',nome:'PLA Silk',preco:120}]};
// nomes do catálogo passam de 60 chars e ele tem ~100 itens: limites menores cortariam filamentos ao reabrir
const MAX_NOME_FIL=100,MAX_FIL=200;
/* ---------- guardrails de dados: tipagem, limites e saneamento (localStorage e backup importado) ---------- */
const S=(v,max=200)=>String(typeof v==='object'?'':v??'').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,max);
const NUM=(v,min=0,max=1e7)=>Math.min(max,Math.max(min,n(v)));
const ID=v=>/^[a-z0-9_-]{1,32}$/i.test(String(v))?String(v):uid();
const ISO=v=>{const d=new Date(v);return isNaN(d)?new Date().toISOString():d.toISOString()};
const LIM={margem:[20,300],perda:[0,50],taxaC:[0,50],taxaF:[0,1000]};
// campos em que vazio significa "usar o padrão", não zero/mínimo
const VAZIO_E_PADRAO=['perda','moPreparo','moAcabamento','moHora','embalagem','margem','taxaC','taxaF'];
const vazio=v=>v==null||String(v).trim()==='';
const num=(k,v,def)=>NUM(vazio(v)?def:v,...(LIM[k]||[]));
const chave=(obj,k,def)=>typeof k==='string'&&Object.hasOwn(obj,k)?k:def;
const FOTO=/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
function cleanPeca(p){p=p||{};const old=p.pp==null;
  return{id:ID(p.id),nome:S(p.nome,120),pp:NUM(old?1:p.pp,1,10000),rep:NUM(old?(p.qtd??1):p.rep,0,10000),h:NUM(p.h,0,1000),m:NUM(p.m,0,59),
    multi:!!p.multi,purga:NUM(p.purga,0,100000),fil:(Array.isArray(p.fil)&&p.fil.length?p.fil:[{}]).slice(0,8).map(f=>f||{}).map(f=>({fid:S(f.fid,32),g:NUM(f.g,0,100000)}))}}
function cleanQuote(q,cfg=DEF_CFG){q=q||{};const pecas=(Array.isArray(q.pecas)?q.pecas:[]).slice(0,50).map(cleanPeca);if(!pecas.length)pecas.push(cleanPeca({}));
  // migração: purga global antiga vai para o 1º item, marcado como multicolor
  if(n(q.purga)>0&&!pecas.some(p=>p.multi)){pecas[0].multi=true;pecas[0].purga=NUM(q.purga,0,100000)/Math.max(1,pecas[0].rep)}
  return{id:ID(q.id),numero:q.numero?S(q.numero,12).replace(/\D/g,''):null,data:ISO(q.data),cliente:{nome:S(q.cliente?.nome,120),tel:S(q.cliente?.tel,30).replace(/[^\d()+\- ]/g,'')},
    pecas,outros:NUM(q.outros,0,1e6),prazo:S(q.prazo,80),obs:S(q.obs,1000),total:NUM(q.total,0,1e9),atualizado:q.atualizado?ISO(q.atualizado):undefined,
    canal:chave(CANAIS,q.canal,cfg.canal),margem:num('margem',q.margem,cfg.margem),regime:chave(REGIMES,q.regime,cfg.regime),
    taxaC:num('taxaC',q.taxaC,cfg.taxaC),taxaF:num('taxaF',q.taxaF,cfg.taxaF),
    fotos:(Array.isArray(q.fotos)?q.fotos:[]).filter(f=>typeof f==='string'&&f.length<=1e6&&FOTO.test(f)).slice(0,3)}}
function cleanDB(d){d=d||{};const c=structuredClone(DEF_CFG);const dc=d.cfg||{};
  for(const k of Object.keys(DEF_CFG)){if(k==='filamentos')continue;const def=DEF_CFG[k];if(dc[k]==null||(VAZIO_E_PADRAO.includes(k)&&vazio(dc[k])))continue;
    c[k]=typeof def==='boolean'?dc[k]===true:typeof def==='number'?num(k,dc[k],def):S(dc[k],120)}
  if(dc.manutHora!=null&&dc.manutAnual==null)c.manutAnual=NUM(dc.manutHora,0,1000)*c.horasAno;
  c.canal=chave(CANAIS,c.canal,DEF_CFG.canal);c.regime=chave(REGIMES,c.regime,DEF_CFG.regime);
  if(Array.isArray(dc.filamentos)&&dc.filamentos.length)c.filamentos=dc.filamentos.slice(0,MAX_FIL).map(f=>f||{}).map(f=>({id:ID(f.id),nome:S(f.nome,MAX_NOME_FIL),preco:NUM(f.preco,0,10000)}));
  return{cfg:c,quotes:(Array.isArray(d.quotes)?d.quotes:[]).slice(0,5000).map(q=>cleanQuote(q,c)),
    clientes:(Array.isArray(d.clientes)?d.clientes:[]).slice(0,5000).map(x=>({nome:S(x?.nome,120),tel:S(x?.tel,30).replace(/[^\d()+\- ]/g,'')})).filter(x=>x.nome)}}
// copia do catálogo para "Meus filamentos"; nome repetido reaproveita o item e mantém o preço do usuário
function novoFilamentoDoCatalogo(cfg,item){
  const nome=S(item.nome.startsWith(item.marca)?item.nome:item.marca+' '+item.nome,MAX_NOME_FIL);
  let f=cfg.filamentos.find(x=>x.nome===nome);
  if(!f){f={id:uid(),nome,preco:NUM(item.preco,0,10000)};cfg.filamentos.push(f)}
  return f.id}
function aplicarImpressora(cfg,imp){
  Object.assign(cfg,{potencia:imp.watts,valorImpressora:imp.preco,vidaUtil:imp.vida,impressora:imp.nome});
  if(n(cfg.horasAno)>0)cfg.manutAnual=imp.manutH*cfg.horasAno}

const Dados={DEF_CFG,S,NUM,ID,ISO,uid,cleanPeca,cleanQuote,cleanDB,novoFilamentoDoCatalogo,aplicarImpressora};
g.Dados=Dados;
if(typeof module!=='undefined')module.exports=Dados;
})(globalThis);
