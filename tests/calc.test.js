"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const Calc=require('../calc.js'),CATALOGO=require('../catalogo.js');

const CFG={filamentos:[{id:'pla',nome:'PLA',preco:125},{id:'petg',nome:'PETG',preco:200}],tarifa:0.92,potencia:135,valorImpressora:5900,vidaUtil:5500,
  usaDep:true,usaMan:true,manutAnual:1200,horasAno:1200,falha:0,perda:8,usaMO:true,moPreparo:15,moAcabamento:20,moHora:30,embalagem:4};
const peca=(o={})=>({nome:'Vaso',pp:1,rep:1,h:3,m:30,multi:false,purga:0,fil:[{fid:'pla',g:75}],...o});
const orc=(o={},p={})=>({pecas:[peca(p)],outros:0,canal:'PIX',margem:120,regime:'MEI',taxaC:12,taxaF:0,...o});
const run=(q={},c={},p={})=>Calc.calcular(orc(q,p),{...CFG,...c});
const perto=(a,b,tol=0.01)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);

test('caso do site',()=>{const r=run();
  perto(r.custo,39.31);perto(r.preco,86.49);perto(r.lucro,47.18);assert.equal(r.erro,'');assert.equal(r.canal,'PIX');
  perto(r.comparativo.PIX,86.49);perto(r.comparativo.CARD,90.57);perto(r.comparativo.SHOPEE,113.11);perto(r.comparativo.ML,114.19)});

test('canal com taxa',()=>{const r=run({canal:'SHOPEE_FRETE_GRATIS'});
  perto(r.preco,113.11);perto(r.taxas,r.preco*0.2+4,1e-9);perto(r.lucro,47.18)});

test('regime cobra imposto sobre o preço',()=>{const r=run({regime:'SIMPLES_6'});
  perto(r.preco,86.49/0.94);perto(r.imposto,r.preco*0.06,1e-9);perto(r.lucro,47.18)});

test('taxa fixa por peça e embalagem uma vez',()=>{const r=run({canal:'SHOPEE_FRETE_GRATIS'},{embalagem:10},{pp:4,rep:2});
  perto(r.taxas,r.preco*0.2+8*4,1e-9);assert.equal(r.embalagem,10);assert.equal(r.itens[0].qtd,8);perto(r.itens[0].unit,r.itens[0].total/8,1e-9);
  perto(run({pecas:[peca(),peca()]},{embalagem:10}).custo-2*run({},{embalagem:0}).custo,10,1e-9)});

test('outros sem margem',()=>{const a=run(),b=run({outros:50});
  perto(b.preco-a.preco,50,1e-9);assert.equal(b.out,50);assert.equal(b.custo,a.custo);perto(b.lucro,a.lucro,1e-9)});

test('mão de obra por impressão',()=>{const a=run(),b=run({},{},{rep:3});
  perto(a.mo,17.5,1e-9);perto(b.mo,52.5,1e-9);perto(run({},{},{pp:4}).mo,a.mo,1e-9);assert.equal(run({},{usaMO:false}).mo,0)});

test('perda não incide na purga',()=>{const p={multi:true,purga:20},a=run({},{perda:0},p),b=run({},{perda:10},p);
  perto(a.purga,2.5,1e-9);perto(b.purga,a.purga,1e-9);perto(b.mat,a.mat*1.1,1e-9);assert.equal(b.gramas,75);assert.equal(b.purgaG,20);
  perto(b.itens[0].matC,b.mat,1e-9);perto(b.itens[0].purgaC,b.purga,1e-9)});

test('falha sobre material+energia+máquina+mão de obra',()=>{const r=run({},{falha:10},{multi:true,purga:20});
  perto(r.falCusto,(r.mat+r.purga+r.energia+r.dep+r.man+r.mo)*0.1,1e-9);
  perto(r.custo,(r.mat+r.purga+r.energia+r.dep+r.man+r.mo)*1.1+4,1e-9)});

test('multicolor soma os filamentos; sem multi só o 1º',()=>{const fil=[{fid:'pla',g:10},{fid:'petg',g:10}];
  perto(run({},{perda:0},{multi:true,fil}).mat,3.25,1e-9);perto(run({},{perda:0},{fil}).mat,1.25,1e-9)});

test('filamento inexistente cai no 1º',()=>{for(const fid of['','sumiu'])perto(run({},{},{fil:[{fid,g:75}]}).custo,39.31)});

test('c+t>=95% dá erro sem preço',()=>{const r=run({canal:'CUSTOM',taxaC:96});
  assert.notEqual(r.erro,'');for(const k of['preco','taxas','imposto','lucro'])assert.equal(r[k],0,k);
  assert.equal(r.itens[0].total,0);assert.equal(r.itens[0].unit,0);perto(r.custo,39.31);perto(r.comparativo.CARD,90.57);
  assert.notEqual(run({canal:'CUSTOM',taxaC:89,regime:'SIMPLES_6'}).erro,'');assert.equal(run({canal:'CUSTOM',taxaC:88,regime:'SIMPLES_6'}).erro,'')});

test('taxas do personalizado só valem em CUSTOM',()=>{perto(run({taxaC:40,taxaF:9}).preco,86.49);
  const r=run({canal:'CUSTOM',taxaC:'10',taxaF:'1,5'});perto(r.preco,(86.49+1.5)/0.9);perto(r.taxas,r.preco*0.1+1.5,1e-9)});

test('vírgula decimal',()=>{assert.deepEqual(run({},{},{fil:[{fid:'pla',g:'75,5'}]}),run({},{},{fil:[{fid:'pla',g:75.5}]}));
  assert.deepEqual(run({margem:'120',outros:'2,5'},{tarifa:'0,92'}),run({outros:2.5}))});

test('canal desconhecido usa PIX; regime desconhecido usa MEI',()=>{for(const canal of['__proto__','toString',undefined]){
    const r=run({canal});assert.equal(r.canal,'PIX');perto(r.preco,86.49)}
  perto(run({regime:'__proto__'}).preco,86.49)});

test('margem e perda fora da faixa são limitadas',()=>{
  perto(run({margem:9999}).preco,39.3142*4);perto(run({margem:1}).preco,39.3142*1.2);perto(run({margem:undefined}).preco,86.49);
  assert.equal(run({},{perda:999}).mat,run({},{perda:50}).mat);assert.equal(run({},{perda:-5}).mat,run({},{perda:0}).mat)});

test('soma: itens + embalagem + outros = preço',()=>{const r=run({canal:'ML_PREMIUM',regime:'SIMPLES_4',outros:12,pecas:[peca(),peca({pp:3,rep:2,h:1})]},{falha:10});
  const div=1-0.19-0.04;
  perto(r.itens.reduce((a,i)=>a+i.total,0)+4*2.2/div+12/div,r.preco,1e-9);perto(r.lucro,r.preco-r.custo-r.out-r.taxas-r.imposto,1e-9)});

test('canais e regimes',()=>{
  assert.deepEqual(Object.entries(Calc.CANAIS).map(([k,v])=>[k,v.com,v.fixa]),[['PIX',0,0],['CARD',4.5,0],['SHOPEE_FRETE_GRATIS',20,4],['SHOPEE_PADRAO',14,4],['ML_PREMIUM',19,6],['ML_CLASSICO',14,6],['ELO7',18,2.5],['CUSTOM',12,0]]);
  assert.deepEqual(Object.entries(Calc.REGIMES).map(([k,v])=>[k,v.taxa]),[['MEI',0],['SIMPLES_4',4],['SIMPLES_6',6],['ISENTO',0]])});

test('catálogo',()=>{const{filamentos:f,impressoras:i}=CATALOGO;assert.equal(f.length,94);assert.equal(i.length,62);
  for(const x of f){assert.ok(x.marca&&x.nome,x.nome);assert.ok(x.preco>0,x.nome)}
  for(const x of i){assert.ok(x.marca&&x.nome,x.nome);assert.ok(x.watts>0&&x.preco>0&&x.vida>0,x.nome);assert.ok(x.manutH>=0,x.nome)}});
