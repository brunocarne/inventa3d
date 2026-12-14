# Calculadora com canais de venda — Plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkbox syntax.

**Goal:** Adicionar ao PWA as funcionalidades da calculadora da Poneko sem perder as atuais.

**Architecture:** Cálculo puro em `calc.js`, dados/limpeza em `dados.js`, catálogo em `catalogo.js`; `app.js` fica só com DOM. Cada arquivo novo expõe um global no navegador e `module.exports` no Node.

**Tech Stack:** HTML/JS puro, `node --test` (Node 24), jsPDF local.

**Spec:** `docs/superpowers/specs/2026-12-13-calculadora-canais-design.md` (fórmulas, canais, caso de conferência, textos). Ler inteiro.

## Global Constraints
- Sem build e sem dependências novas. CSP do `index.html` não muda: nada de script inline nem atributo `on*=`.
- Todo texto renderizado passa por `esc`; tudo que vem de `localStorage`/backup passa por `cleanDB`.
- Script clássico, ordem no HTML: `jspdf`, `catalogo.js`, `calc.js`, `dados.js`, `app.js`. Sem nomes globais duplicados entre eles (embrulhar cada módulo em IIFE).
- UI em pt-BR, cores atuais. Nada de marca/textos da Poneko.
- Manter estilo do código existente (compacto). Comentários existentes ficam.
- Commit ao fim de cada task, mensagem terminando em `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Não fazer push.

## Review Focus
1. Banco salvo pela versão atual (sem campos novos) abre com padrões e sem perder orçamentos (Task 2).
2. Cota do `localStorage` estourada por fotos: aviso, dados anteriores intactos (Task 4).
3. Vírgula decimal em qualquer campo numérico (Task 1).
4. Backup adulterado: foto que não é `data:image/jpeg;base64`, canal `"__proto__"`/desconhecido (Task 2).
5. Margem, comissão, perda fora da faixa: limitar; `c+t ≥ 95%` dá erro (Tasks 1 e 2).

---

### Task 1: `catalogo.js` e `calc.js`

**Files:** Create `catalogo.js`, `calc.js`, `tests/calc.test.js`.

**Interfaces (Produces):**
- `CATALOGO = {filamentos:[{marca,nome,preco}], impressoras:[{marca,nome,watts,preco,vida,manutH}]}`
- `Calc = {CANAIS, REGIMES, n(v), depHora(c), manHora(c), calcular(q,c)}`
- `CANAIS[id] = {nome, com, fixa}`; ids `PIX, CARD, SHOPEE_FRETE_GRATIS, SHOPEE_PADRAO, ML_PREMIUM, ML_CLASSICO, ELO7, CUSTOM`. `REGIMES[id] = {nome, taxa}`; ids `MEI, SIMPLES_4, SIMPLES_6, ISENTO`.
- `q = {pecas:[{nome,pp,rep,h,m,multi,purga,fil:[{fid,g}]}], outros, canal, margem, regime, taxaC, taxaF}` (`taxaC/taxaF` só valem em `CUSTOM`).
- `c` = `{filamentos:[{id,nome,preco}], tarifa, potencia, valorImpressora, vidaUtil, usaDep, usaMan, manutAnual, horasAno, falha, perda, usaMO, moPreparo, moAcabamento, moHora, embalagem}`
- `calcular` retorna `{horas,gramas,purgaG,purga,kwh,energia,mat,dep,man,mo,falCusto,embalagem,out,custo,preco,taxas,imposto,lucro,erro,canal,comparativo:{PIX,CARD,SHOPEE,ML},itens:[{nome,qtd,horas,gramas,purgaG,matC,purgaC,unit,total,hp,gp,multi}]}`. `mat` exclui purga; `custo` = itens + embalagem (sem outros); `lucro = preco − custo − out − taxas − imposto`; `erro` é `''` ou mensagem (então `preco`, `taxas`, `imposto`, `lucro` e comparativo afetado = 0).
- Regras de purga e filamento inexistente (cai no 1º) iguais às de `app.js` atual (`calc`, `filById`).

- [ ] **Step 1:** Gerar `catalogo.js` a partir de `https://poneko3d.com.br/assets/index-BRkpvqBj.js` (arrays `iR` = filamentos: `brand,name,pricePerKg`; `rR` = impressoras: `brand,model,avgPowerWatts,estimatedNewPriceBRL,estimatedLifespanHours,maintenancePerHourBRL`). Script de extração no scratchpad, não no repo. Sem descrições. Esperado: 94 filamentos, 62 impressoras.
- [ ] **Step 2:** Testes que falham em `tests/calc.test.js`:
  - `caso do site`: entradas da spec ("Caso de conferência"; `manutAnual:1200, horasAno:1200`) → `custo` 39.31, `preco` 86.49, `lucro` 47.18 (±0.01); comparativo CARD 90.57, SHOPEE 113.11, ML 114.19.
  - `canal com taxa`: mesmo caso em `SHOPEE_FRETE_GRATIS` → `preco` 113.11, `taxas` = preco×0.2+4.
  - `taxa fixa por peça e embalagem uma vez`: `pp:4, rep:2, embalagem:10` → `taxas` inclui 8×fixa; `embalagem === 10`.
  - `outros sem margem`: `outros:50`, PIX → `preco` sobe exatamente 50.
  - `mão de obra por impressão`: `rep:3` → `mo` = 3× a de `rep:1`; `pp` não altera; `usaMO:false` → 0.
  - `perda não incide na purga`; `falha` sobre material+energia+máquina+mão de obra.
  - `c+t≥95%`: CUSTOM `taxaC:96` → `erro` não vazio, `preco` 0.
  - `vírgula decimal`: `g:'75,5'` = `g:75.5`.
  - `canal desconhecido` (`'__proto__'`) → usa PIX.
  - `soma`: Σ `itens.total` + embalagem e outros vendidos = `preco`.
  - `catálogo`: 94 e 62 itens, todo preço/watts/vida > 0.
- [ ] **Step 3:** `node --test` → falha.
- [ ] **Step 4:** Implementar `calc.js`; `node --test` → passa.
- [ ] **Step 5:** Commit `Catálogo e cálculo com canais de venda`.

### Task 2: `dados.js`

**Files:** Create `dados.js`, `tests/dados.test.js`. (`app.js` passa a usar na Task 3.)

**Interfaces:**
- Consumes: `Calc.CANAIS`, `Calc.REGIMES`, `Calc.n`.
- Produces `Dados = {DEF_CFG, S, NUM, ID, ISO, uid, cleanPeca(p), cleanQuote(q,cfg), cleanDB(d), novoFilamentoDoCatalogo(cfg,item) -> id, aplicarImpressora(cfg,imp)}`.

Mover de `app.js` (copiar, a remoção é na Task 3) `DEF_CFG, S, NUM, ID, ISO, uid, cleanPeca, cleanQuote, cleanDB` com as migrações atuais.
- `DEF_CFG`: saem `precoHoraMaquina, margemMaterial, modoPreco, multiplicador`; entram `perda:0, usaMO:false, moPreparo:15, moAcabamento:20, moHora:30, embalagem:0, canal:'PIX', margem:120, regime:'MEI', taxaC:12, taxaF:0, impressora:''`.
- Limites: `margem` 20–300, `taxaC` 0–50, `perda` 0–50, `taxaF` 0–1000; `canal`/`regime` só chaves próprias de `CANAIS`/`REGIMES`.
- `cleanQuote` ganha `canal, margem, regime, taxaC, taxaF` (ausentes → os de `cfg`) e `fotos` (máx 3, só `^data:image/jpeg;base64,[A-Za-z0-9+/=]+$`, cada ≤ 1e6 chars). `cleanDB` passa a cfg limpa para `cleanQuote`.
- `novoFilamentoDoCatalogo`: nome = `item.nome`, prefixado com `marca + ' '` se não começar pela marca; mesmo nome já existente → devolve o id dele sem alterar preço.
- `aplicarImpressora`: `potencia=watts, valorImpressora=preco, vidaUtil=vida, manutAnual=manutH*horasAno, impressora=nome`.

- [ ] **Step 1:** Testes que falham: banco no formato atual (com `modoPreco:'mult'`, orçamento com `total:123`) → `total` preservado, `canal:'PIX', margem:120, regime:'MEI', fotos:[]`, filamentos preservados, chaves removidas ausentes; `margem:9999`→300, `margem:1`→20; `canal:'__proto__'`→`'PIX'`; fotos `['javascript:x','data:image/png;base64,AA', 'data:image/jpeg;base64,AA==']` → só a última; 5 fotos válidas → 3; catálogo adicionado duas vezes → 1 entrada; `aplicarImpressora` com `horasAno:1200, manutH:1` → `manutAnual:1200`.
- [ ] **Step 2:** `node --test` → falha. **Step 3:** implementar. **Step 4:** passa. **Step 5:** commit `Camada de dados com novos campos`.

### Task 3: Interface

**Files:** Modify `index.html`, `app.js`.

**Interfaces:** Consumes `CATALOGO`, `Calc`, `Dados`. Produces em `app.js`: `Q`, `cfg()`, `update()`, `fillForm()`, `salvar(silent)`, `persist() -> boolean`; no HTML, `<div id="fotos"></div>` no bloco 1 e `<button id="btnCopiar">Copiar texto</button>` no painel (Task 4 liga).

Seguir a seção "Tela" da spec.
- [ ] **Step 1:** `app.js` usa `Dados` e `Calc.calcular(Q,cfg())`; apagar as cópias locais e o `calc` antigo.
- [ ] **Step 2:** `index.html`: blocos 1 (cliente, placas, `#fotos`, botões de exemplo), 2 (filamentos das placas via select; impressora marca → modelo; watts, tarifa, perda), 3 (botões dos 8 canais com taxa; campos do personalizado só quando `CUSTOM`; margem em `range` 20–300 passo 5; regime). "Custos da oficina" em `<details>` (mão de obra liga/desliga, preparo, acabamento, R$/h, preço/vida da máquina, manutenção, falha, embalagem) editando a Config. Aba Config perde os campos de modo de preço, hora de máquina, multiplicador e margem de filamento.
- [ ] **Step 3:** Painel: preço no canal, custo (e por peça), lucro líquido (% sobre custo), taxa do canal e imposto quando > 0, comparativo dos 4, barra de divisão do custo com legenda, `erro` visível; botões existentes. ≥900px duas colunas com painel `position:sticky`; abas Histórico/Config continuam funcionando.
- [ ] **Step 4:** Select da placa com optgroup "Meus filamentos" + um por marca do catálogo (valor `cat:<índice>` → `novoFilamentoDoCatalogo`, persistir, re-render).
- [ ] **Step 5:** Exemplos preenchem a 1ª placa (`Chaveiro / Miniatura` 25 g 1h20; `Vaso Decorativo / Estatueta` 110 g 4h45; `Peça Técnica / Protótipo` 260 g 9h30), com `ask()` se ela já tiver nome, tempo ou gramas.
- [ ] **Step 6:** Canal/margem/regime/taxas editam `Q` e também o padrão na Config (persistido). `persist` devolve `false` em falha.
- [ ] **Step 7:** `node --check app.js` e `node --test` → passam. Commit `Tela com canais, equipamento, custos da oficina e comparativo`.

### Task 4: Fotos, texto, PDF, offline

**Files:** Modify `app.js`, `index.html`, `sw.js`, `LEIA-ME.md`.

Seguir "Fotos, texto e PDF" da spec.
- [ ] **Step 1:** `#fotos`: até 3, miniaturas com remover, redução via `createImageBitmap` + canvas (lado maior 600 px, JPEG 0.7); arquivo não-imagem → aviso.
- [ ] **Step 2:** `salvar`: se `persist()` falhar, desfazer a inclusão em `db` e o incremento de `seq`, avisar `Sem espaço para salvar. Remova fotos ou exclua orçamentos antigos.`; PDF segue só se salvou.
- [ ] **Step 3:** `#btnCopiar`: texto conforme spec (sem custo/lucro), `navigator.clipboard.writeText`, confirma com `flash`.
- [ ] **Step 4:** PDF: fotos lado a lado (até 3, proporção mantida) antes das observações, nova página se não couber; embalagem entra na linha "Outros (embalagem, frete)" com o valor vendido (total − Σ itens).
- [ ] **Step 5:** Importação: limite 20 MB (e a checagem de tamanho antes de ler). `sw.js`: `inventa3d-v5` e os 3 arquivos novos em `ASSETS`. `LEIA-ME.md`: atualizar o "máx. 5 MB" e citar `node --test`.
- [ ] **Step 6:** `node --check app.js`, `node --test` → passam. Commit `Fotos, copiar texto, PDF e cache offline`.
