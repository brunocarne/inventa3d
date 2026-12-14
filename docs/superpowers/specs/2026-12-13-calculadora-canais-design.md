# Calculadora com canais de venda (opção A)

## Intenção
A calculadora deve ter as funcionalidades de https://poneko3d.com.br/calculadora-3d sem perder o que o Inventa 3D já faz. Usuário: dono da Inventa 3D, orçando no celular (PWA).

## Objetivos
Canais de venda com taxas, comparativo de canais, margem, regime tributário, lucro líquido, divisão do custo, catálogos de filamentos e impressoras, mão de obra, embalagem, 3 fotos no PDF, 3 exemplos prontos, texto para WhatsApp.

## Não objetivos
Login/nuvem, anúncios, FAQ/guia, outros idiomas, marca, cores ou textos promocionais da Poneko.

## Anti-objetivos
Perder dados salvos; perder placas, purga, reserva de falha, histórico, clientes, backup ou uso offline; custo zero silencioso.

## Restrições
HTML/JS puro, sem build. CSP atual (sem inline script, sem conexões externas). Offline: arquivo novo entra em `ASSETS` do `sw.js` e a versão `C` sobe. Dados em `localStorage`; tudo que entra passa por `cleanDB`.

## Abordagens
- **A (escolhida):** juntar as duas. Ganha tudo sem perder nada; a tela cresce e o modelo de preço muda.
- **B:** copiar a Poneko. Simples; perde placas, purga e falha.
- **C:** segunda aba "simulador rápido". Não mexe na atual; dois preços diferentes para a mesma peça.

## Cálculo
Substitui os modos "hora de máquina" e "custo × multiplicador". Saem `precoHoraMaquina`, `margemMaterial`, `modoPreco`, `multiplicador`.

Por item (placa), com `rep` impressões e `pp` peças por placa:

- material = (gramas × (1 + perda%) × R$/kg ÷ 1000, por filamento, + purga) × rep. A perda não incide na purga.
- energia = horas × W ÷ 1000 × tarifa
- máquina = horas × (depreciação/h + manutenção/h), com os liga/desliga atuais
- mão de obra (se ligada) = (preparo + acabamento) min ÷ 60 × R$/h × rep
- falha = (material + energia + máquina + mão de obra) × falha%
- custo = soma dos itens acima

Venda, com `m` = margem, `c` = comissão, `t` = imposto, `f` = taxa fixa:

- unidades = pp × rep
- preço do item = (custo × (1 + m) + f × unidades) ÷ (1 − c − t)
- embalagem (uma vez por pedido): somada como (embalagem × (1 + m)) ÷ (1 − c − t)
- "Outros custos" (frete etc.): sem margem, outros ÷ (1 − c − t)
- total = itens + embalagem + outros
- taxa do canal = preço × c + f × unidades; imposto = preço × t
- lucro líquido = total − custo − embalagem − outros − taxas − imposto
- Se c + t ≥ 95%, mostrar erro e não gerar preço.

Canais (comissão %, taxa fixa R$ por peça): Pix 0/0; Cartão 4,5/0; Shopee Frete Grátis 20/4; Shopee Padrão 14/4; ML Premium 19/6; ML Clássico 14/6; Elo7 18/2,50; Personalizado (padrão 12/0, editável, comissão 0–50).

Comparativo: total em Pix, Cartão, Shopee (20/4) e ML (19/6), mesmo regime e margem.

Regimes: MEI 0%, Simples Comércio 4%, Simples Indústria 6%, Pessoa Física 0%.

Margem: 20–300%, passo 5, padrão 120%.

Caso de conferência (igual ao site): 75 g, R$125/kg, perda 8%, 3h30, 135 W, R$0,92/kWh, máquina R$5900/5500 h, manutenção R$1/h, preparo 15 + acabamento 20 min a R$30/h, embalagem R$4, margem 120%, Pix, MEI, falha 0 → custo R$39,31, preço R$86,49, lucro R$47,18 (±0,01 por arredondamento).

## Onde cada valor mora
- **Config (padrões):** impressora, watts, tarifa, preço/vida da máquina, manutenção, falha, mão de obra (desligada; 15/20 min; R$30/h), embalagem (R$0), canal, margem, regime, perda (0%), taxa do canal personalizado.
- **Orçamento (salvo junto):** canal, margem, regime, taxas do personalizado, fotos. Os demais seguem a Config, como hoje.

## Catálogos
Novo arquivo `catalogo.js`: filamentos (marca, nome, R$/kg) e impressoras (marca, nome, watts, preço, vida útil, manutenção/h) extraídos do site, sem as descrições.

- **Filamento:** o select da placa tem "Meus filamentos" e o catálogo agrupado por marca. Escolher do catálogo copia para "Meus filamentos" (sem duplicar), onde o preço pode ser editado.
- **Impressora:** marca → modelo na Config e no bloco Equipamento. Escolher preenche watts, preço e vida útil; manutenção/h vira gasto anual = valor × horas/ano. Campos seguem editáveis. Sem escolha, ficam os valores atuais da A1.

## Tela
Cores atuais. Três blocos numerados: (1) Dados do fatiador: cliente, placas, fotos, exemplos; (2) Equipamento e material; (3) Canal e margem. Depois "Custos da oficina" recolhível e "Extras". Painel de resultado: preço no canal, custo, lucro líquido, comparativo, barra de divisão do custo (material, energia, máquina, mão de obra, falha, embalagem), botões Salvar, PDF, WhatsApp, Copiar texto, Novo. Telas ≥ 900 px: duas colunas com painel fixo; menores: uma coluna.

Exemplos (preenchem o 1º item): Chaveiro 25 g 1h20; Vaso 110 g 4h45; Peça técnica 260 g 9h30. Pedem confirmação se o item já tiver dados.

## Fotos, texto e PDF
- Até 3, reduzidas para 600 px, JPEG 0,7. Salvas no orçamento. Falha de cota: avisar e manter o orçamento sem perder os anteriores. Aceitar só `data:image/jpeg;base64` na limpeza. Limite de importação sobe de 5 para 20 MB.
- PDF inclui as fotos; valores por item já com canal.
- "Copiar texto": itens, quantidades, total no Pix e no Cartão, total do canal quando for Shopee/ML/Elo7/Personalizado, prazo e validade. Sem custo nem lucro. O botão WhatsApp atual continua.

## Dados antigos
Orçamentos salvos mantêm o total gravado no histórico. Ao reabrir, são recalculados pela fórmula nova, com canal Pix, margem 120% e regime MEI. Config antiga mantém o que ainda existe.

## Testes
`node --test`, sem dependências: cálculo puro em `calc.js` (arquivo novo, usado por `app.js`) e a limpeza de dados. Conferência visual no navegador.

## Decisões do construtor (conferir)
1. Perda padrão 0% (site: 8%): os gramas do Bambu Studio já incluem suportes, e a purga é informada à parte.
2. Embalagem uma vez por pedido. No site o rótulo diz "por pedido", mas o cálculo cobra por peça.
3. Mão de obra por impressão da placa, não por peça. Com 1 peça por placa é igual ao site.
4. Taxa fixa do canal por peça, como no site.
5. Impressora vale para o app todo, não por orçamento.
