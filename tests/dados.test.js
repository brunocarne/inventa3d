"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const Dados=require('../dados.js'),CATALOGO=require('../catalogo.js');
const {DEF_CFG,cleanDB,cleanQuote,novoFilamentoDoCatalogo,aplicarImpressora}=Dados;

// banco como a versão anterior grava
const antigo=()=>({cfg:{tarifa:1.1,potencia:100,precoHoraMaquina:8,margemMaterial:10,modoPreco:'mult',multiplicador:3,seq:4,
    filamentos:[{id:'pla',nome:'PLA Básico',preco:95},{id:'abc123',nome:'ABS',preco:130}]},
  quotes:[{id:'q1',numero:'3',data:'2026-11-01T10:00:00.000Z',cliente:{nome:'Ana',tel:'11 9999'},pecas:[{id:'p1',nome:'Vaso',pp:1,rep:2,h:3,m:30,fil:[{fid:'abc123',g:75}]}],outros:5,total:123}],
  clientes:[{nome:'Ana',tel:'11 9999'}]});
const foto='data:image/jpeg;base64,AA==';

test('banco antigo abre com padrões, sem perder orçamentos nem filamentos',()=>{const d=cleanDB(antigo()),q=d.quotes[0];
  assert.equal(q.total,123);assert.equal(q.numero,'3');assert.equal(q.pecas[0].rep,2);
  assert.deepEqual([q.canal,q.margem,q.regime,q.taxaC,q.taxaF,q.fotos],['PIX',120,'MEI',12,0,[]]);
  assert.deepEqual(d.cfg.filamentos,antigo().cfg.filamentos);
  assert.equal(d.cfg.tarifa,1.1);assert.equal(d.cfg.seq,4);assert.equal(d.clientes.length,1);
  for(const k of ['precoHoraMaquina','margemMaterial','modoPreco','multiplicador'])assert.ok(!(k in d.cfg),k);
  assert.deepEqual([d.cfg.perda,d.cfg.usaMO,d.cfg.moPreparo,d.cfg.moAcabamento,d.cfg.moHora,d.cfg.embalagem,d.cfg.canal,d.cfg.margem,d.cfg.regime,d.cfg.taxaC,d.cfg.taxaF,d.cfg.impressora],
    [0,false,15,20,30,0,'PIX',120,'MEI',12,0,''])});

test('campo novo vazio ou ausente vira o padrão, não o limite mínimo',()=>{
  for(const v of ['','  ',null,undefined]){
    const c=cleanDB({cfg:{margem:v,perda:v,moPreparo:v,moAcabamento:v,moHora:v,embalagem:v,taxaC:v,taxaF:v}}).cfg;
    assert.deepEqual([c.margem,c.perda,c.moPreparo,c.moAcabamento,c.moHora,c.embalagem,c.taxaC,c.taxaF],[120,0,15,20,30,0,12,0],`cfg ${JSON.stringify(v)}`);
    const q=cleanQuote({margem:v,taxaC:v,taxaF:v},{...DEF_CFG,margem:150,taxaC:9,taxaF:2});
    assert.deepEqual([q.margem,q.taxaC,q.taxaF],[150,9,2],`quote ${JSON.stringify(v)}`)}
  assert.equal(cleanDB({cfg:{moPreparo:0}}).cfg.moPreparo,0)});

test('limites em cfg e orçamento',()=>{
  const d=cleanDB({cfg:{margem:9999,taxaC:80,perda:90,taxaF:5000},quotes:[{margem:1,taxaC:-1,taxaF:'2,5'}]});
  assert.deepEqual([d.cfg.margem,d.cfg.taxaC,d.cfg.perda,d.cfg.taxaF],[300,50,50,1000]);
  assert.deepEqual([d.quotes[0].margem,d.quotes[0].taxaC,d.quotes[0].taxaF],[20,0,2.5]);
  assert.equal(cleanQuote({margem:9999}).margem,300);assert.equal(cleanDB({cfg:{margem:1}}).cfg.margem,20)});

test('canal e regime só chaves próprias; orçamento sem eles herda a cfg',()=>{
  for(const k of ['__proto__','toString','nada']){
    const d=cleanDB(JSON.parse(`{"cfg":{"canal":"${k}","regime":"${k}"},"quotes":[{"canal":"${k}","regime":"${k}"}]}`));
    assert.deepEqual([d.cfg.canal,d.cfg.regime,d.quotes[0].canal,d.quotes[0].regime],['PIX','MEI','PIX','MEI'],k)}
  const d=cleanDB({cfg:{canal:'ELO7',regime:'SIMPLES_4',margem:200},quotes:[{},{canal:'CARD',regime:'ISENTO'}]});
  assert.deepEqual(d.quotes.map(q=>[q.canal,q.regime,q.margem]),[['ELO7','SIMPLES_4',200],['CARD','ISENTO',200]])});

test('fotos: só jpeg base64 de até 1e6 chars, no máximo 3',()=>{
  const grande='data:image/jpeg;base64,'+'A'.repeat(1e6);
  assert.deepEqual(cleanQuote({fotos:['javascript:x','data:image/png;base64,AA',grande,[foto],foto+'" onerror="x',foto]}).fotos,[foto]);
  assert.equal(cleanQuote({fotos:[foto,foto,foto,foto,foto]}).fotos.length,3);
  assert.deepEqual(cleanQuote({fotos:'x'}).fotos,[])});

test('filamento do catálogo entra uma vez, com marca no nome, sem alterar preço',()=>{const c=cleanDB({}).cfg;
  const id=novoFilamentoDoCatalogo(c,{marca:'Voolt3D',nome:'PLA Glitter',preco:115});
  assert.equal(novoFilamentoDoCatalogo(c,{marca:'Voolt3D',nome:'PLA Glitter',preco:999}),id);
  assert.deepEqual(c.filamentos.filter(f=>f.nome==='Voolt3D PLA Glitter'),[{id,nome:'Voolt3D PLA Glitter',preco:115}]);
  novoFilamentoDoCatalogo(c,{marca:'Anycubic',nome:'Anycubic PETG',preco:105});
  assert.equal(c.filamentos.at(-1).nome,'Anycubic PETG');assert.equal(c.filamentos.length,5);
  assert.equal(DEF_CFG.filamentos.length,3);assert.equal(cleanDB({}).cfg.filamentos.length,3)});

test('catálogo inteiro sobrevive a salvar e reabrir',()=>{const c=cleanDB({}).cfg;
  const ids=CATALOGO.filamentos.map(f=>novoFilamentoDoCatalogo(c,f));
  const r=cleanDB(JSON.parse(JSON.stringify({cfg:c}))).cfg;
  assert.deepEqual(r.filamentos,c.filamentos);
  assert.deepEqual(CATALOGO.filamentos.map(f=>novoFilamentoDoCatalogo(r,f)),ids)});

test('aplicarImpressora preenche equipamento e gasto anual',()=>{const c={...cleanDB({}).cfg,horasAno:1200};
  aplicarImpressora(c,{marca:'X',nome:'Impressora X',watts:135,preco:5900,vida:5500,manutH:1});
  assert.deepEqual([c.potencia,c.valorImpressora,c.vidaUtil,c.manutAnual,c.impressora],[135,5900,5500,1200,'Impressora X']);
  assert.equal(cleanDB({cfg:c}).cfg.impressora,'Impressora X')});

test('canal/regime que não seja string cai no padrão',()=>{
  const d=Dados.cleanDB({cfg:{canal:['SHOPEE_PADRAO'],regime:['SIMPLES_4']},quotes:[{canal:['SHOPEE_PADRAO'],regime:['SIMPLES_4']}]});
  for(const o of [d.cfg,d.quotes[0]]){assert.strictEqual(o.canal,'PIX');assert.strictEqual(o.regime,'MEI')}
});
test('cleanDB não quebra com filamentos:[null]',()=>{
  assert.doesNotThrow(()=>Dados.cleanDB({cfg:{filamentos:[null]}}));
});
test('cleanDB não quebra com fil:[null]',()=>{
  assert.doesNotThrow(()=>Dados.cleanDB({quotes:[{pecas:[{fil:[null]}]}]}));
});
test('cleanDB não quebra com canal:{toString:1}',()=>{
  assert.doesNotThrow(()=>Dados.cleanDB({cfg:{canal:{toString:1}},quotes:[{canal:{toString:1},regime:{toString:1}}]}));
});
test('impressora sem horas por ano mantém o gasto anual de manutenção',()=>{
  for(const h of [0,'']){const c={...cleanDB({}).cfg,horasAno:h,manutAnual:300};
    aplicarImpressora(c,{marca:'X',nome:'Impressora X',watts:135,preco:5900,vida:5500,manutH:1});
    assert.deepEqual([c.manutAnual,c.potencia,c.impressora],[300,135,'Impressora X'],`horasAno ${JSON.stringify(h)}`)}});
