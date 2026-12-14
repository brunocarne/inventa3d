"use strict";
/* Cálculo puro (sem DOM): custo por placa, preço por canal de venda, taxas, imposto e lucro. */
(function(g){
// com e taxa em %; fixa em R$ por peça
const CANAIS={PIX:{nome:'Pix',com:0,fixa:0},CARD:{nome:'Cartão',com:4.5,fixa:0},
  SHOPEE_FRETE_GRATIS:{nome:'Shopee Frete Grátis',com:20,fixa:4},SHOPEE_PADRAO:{nome:'Shopee Padrão',com:14,fixa:4},
  ML_PREMIUM:{nome:'Mercado Livre Premium',com:19,fixa:6},ML_CLASSICO:{nome:'Mercado Livre Clássico',com:14,fixa:6},
  ELO7:{nome:'Elo7',com:18,fixa:2.5},CUSTOM:{nome:'Personalizado',com:12,fixa:0}};
const REGIMES={MEI:{nome:'MEI',taxa:0},SIMPLES_4:{nome:'Simples Comércio',taxa:4},SIMPLES_6:{nome:'Simples Indústria',taxa:6},ISENTO:{nome:'Pessoa Física',taxa:0}};
const COMPARA={PIX:'PIX',CARD:'CARD',SHOPEE:'SHOPEE_FRETE_GRATIS',ML:'ML_PREMIUM'};

const n=v=>{const x=parseFloat(String(v).replace(',','.'));return isFinite(x)?x:0};
const lim=(v,min,max=Infinity)=>Math.min(max,Math.max(min,n(v)));
const depHora=c=>c.usaDep&&n(c.vidaUtil)>0?n(c.valorImpressora)/n(c.vidaUtil):0;
const manHora=c=>c.usaMan&&n(c.horasAno)>0?n(c.manutAnual)/n(c.horasAno):0;

/* Modelo: cada item = uma PLACA do Bambu Studio.
   tempo e gramas = da placa inteira; pp = peças na placa; rep = quantas vezes imprime a placa.
   multi = placa com mais de 1 cor/filamento (AMS Lite) -> habilita filamentos extras e purga. */
function calcular(q,c){
  // filamento inexistente (vazio ou removido do catálogo) cai no 1º do catálogo — nunca custo zero silencioso
  const filById=id=>c.filamentos.find(f=>f.id===id)||c.filamentos[0];
  const fal=lim(c.falha,0)/100,perda=lim(c.perda,0,50)/100,depH=depHora(c),manH=manHora(c);
  const moImp=c.usaMO?(lim(c.moPreparo,0)+lim(c.moAcabamento,0))/60*lim(c.moHora,0):0;
  const avgG=(c.filamentos.reduce((a,f)=>a+n(f.preco),0)/Math.max(1,c.filamentos.length))/1000;
  const canal=Object.hasOwn(CANAIS,q.canal)?q.canal:'PIX';
  const imp=(Object.hasOwn(REGIMES,q.regime)?REGIMES[q.regime]:REGIMES.MEI).taxa/100;
  const margem=lim(q.margem??120,20,300)/100;
  // comissão sem teto aqui: c+t >= 95% precisa virar erro (o limite de 0–50 é da limpeza de dados)
  const taxasDe=id=>id==='CUSTOM'?{c:lim(q.taxaC,0)/100,f:lim(q.taxaF,0)}:{c:CANAIS[id].com/100,f:CANAIS[id].fixa};
  const tot={energia:0,dep:0,man:0,mo:0,mat:0,purga:0,purgaG:0,fal:0,custo:0,unidades:0,gramas:0,horas:0};
  const base=q.pecas.map(p=>{
    const rep=lim(p.rep,0),pp=Math.max(1,n(p.pp)),hp=n(p.h)+n(p.m)/60,fils=p.multi?p.fil:p.fil.slice(0,1);
    let gp=0,mp=0;for(const f of fils){const gr=n(f.g),fi=filById(f.fid);gp+=gr;mp+=gr/1000*(fi?n(fi.preco):0)}
    const horas=hp*rep,gramas=gp*rep,unidades=pp*rep;
    const purgaG=p.multi?n(p.purga)*rep:0,purga=purgaG*(gp>0?mp/gp:avgG);   // perda não incide na purga
    const matC=mp*(1+perda)*rep,mat=matC+purga,energia=horas*n(c.potencia)/1000*n(c.tarifa),dep=horas*depH,man=horas*manH,mo=moImp*rep;
    const sub=energia+dep+man+mo+mat,falC=sub*fal,custo=sub+falC;
    Object.entries({energia,dep,man,mo,mat,purga,purgaG,fal:falC,custo,unidades,gramas,horas}).forEach(([k,v])=>tot[k]+=v);
    return{custo,item:{nome:p.nome||'Peça',qtd:unidades,horas,gramas,purgaG,matC,purgaC:purga,hp,gp,multi:p.multi}}});
  const embalagem=lim(c.embalagem,0),out=lim(q.outros,0),custo=tot.custo+embalagem;
  // venda no canal: null quando comissão + imposto inviabilizam o preço
  const vender=id=>{const{c:com,f}=taxasDe(id),div=1-com-imp;
    if(div<=0.05+1e-9)return null;
    const itens=base.map(b=>(b.custo*(1+margem)+f*b.item.qtd)/div);
    const preco=itens.reduce((a,v)=>a+v,embalagem*(1+margem)/div+out/div);
    return{itens,preco,taxas:preco*com+f*tot.unidades,imposto:preco*imp}};
  const v=vender(canal);
  const itens=base.map(({item},i)=>{const total=v?v.itens[i]:0;return{...item,unit:item.qtd?total/item.qtd:0,total}});
  const preco=v?v.preco:0,taxas=v?v.taxas:0,imposto=v?v.imposto:0;
  return{horas:tot.horas,gramas:tot.gramas,purgaG:tot.purgaG,purga:tot.purga,kwh:tot.horas*n(c.potencia)/1000,energia:tot.energia,mat:tot.mat-tot.purga,dep:tot.dep,man:tot.man,mo:tot.mo,falCusto:tot.fal,embalagem,out,custo,
    preco,taxas,imposto,lucro:v?preco-custo-out-taxas-imposto:0,erro:v?'':'Comissão + imposto precisam ficar abaixo de 95%.',canal,
    comparativo:Object.fromEntries(Object.entries(COMPARA).map(([k,id])=>[k,vender(id)?.preco??0])),itens};
}

const Calc={CANAIS,REGIMES,n,depHora,manHora,calcular};
g.Calc=Calc;
if(typeof module!=='undefined')module.exports=Calc;
})(globalThis);
