# Nina Mood Packing — o que a Nina já é e o que falta para ligar

Levantado em 04/12/2026, lendo o código e o banco (não é plano de memória).
GHL da Mood Packing: location **`uhiDA222WYxSm5q0eUuj`**. Hoje **não existe nada** dela no banco:
nenhum schema, config, skill ou cron com essa location.

## 1. De onde vem o modelo

| Nina | Motor | Serve de base? |
|---|---|---|
| **Roga Village** | `emp-copiloto-responder?empresa=roga` — genérico por schema (`createClient(..., {db:{schema}})`) | **Sim, o motor.** Conta nova = schema novo + crons `?empresa=mood`, sem copiar função |
| **Nitron** | `copiloto-lead` — `LOC` e modelo fixos no código, tabelas de `public` | **Só o conteúdo**: a skill `lead` (lead de anúncio Meta) e o follow-up |
| **Teak** | motor do Leonardo (fora deste banco) | **Só as regras**: `teak_analise/BASE_CONHECIMENTO_NINA.md` e os relatórios de 26–27/11 |

O schema `teak` já tem `config`, `copiloto_config`, `copiloto_skills`, `conversa_estado`: o multi-schema
existe, mas só o Roga roda.

## 2. Ritmo e tempo de resposta (como funciona hoje no motor genérico)

- **Entrada por varredura, não webhook.** Cron a cada **3 min** busca no GHL as conversas com última
  mensagem de entrada (`/conversations/search`, 40 por vez, até 6 vão à IA por volta).
- **Espera antes de responder** (tudo em `copiloto_config`, ajustável sem deploy):
  | situação | chave | Roga hoje |
  |---|---|---|
  | lead sem humano na conversa | `responder_novo_min` | 15 min (0 na instância de autoatendimento) |
  | override por instância | `responder_novo_min:<instância>` | — |
  | mensagem de anúncio (bate em `trafego_frases`) | — | **0 min** |
  | humano falou nas últimas `responder_humano_janela_h` (24 h) | `responder_apos_min` | 60 min |
  | conversa mais velha que | `responder_ate_horas` | 48 h — não responde |
- **Horário:** fora de `responder_hora_inicio`–`responder_hora_fim` (Roga: 8–21h SP) não responde.
  Não há regra própria de fim de semana/feriado no motor — fica na skill de condução.
- **Humano assume:** quando alguém responde pelo número humano (`instancia_humano_assume`), a Nina cala
  por `humano_assume_dias` (30). Handoff aberto também cala.
- **Uma mensagem por resposta**, 2 a 6 linhas, sem markdown (`max_tokens` 1100 fixo). **Não** quebra em
  blocos nem simula digitação. Cada envio leva ~35–60 s (bind da instância Zaptos + checagem de
  entrega de 12 s em `emp-enviar`).
- **Áudio é transcrito** (até 3 por conversa). **Imagem não** — vira "(arquivo sem texto)".

## 3. Follow-up (lead que some)

O motor genérico **não tem**. Quem tem é o `copiloto-lead` da Nitron:
- toque depois de `lead_seguir_min` (Nitron: 600 min), no máximo `lead_toques_max` (2);
- "última chance" se a janela de 24 h do WhatsApp vai fechar em `lead_janela_aviso_min` (90 min);
- toque só em horário comercial (seg–sex 8–18h, sáb 8–13h) com `lead_toque_horario=sim`;
- esgotou → lead `frio`. Cada toque traz ângulo novo e uma pergunta, nunca o mesmo texto.

**Para a Mood: precisa portar essa função `seguir` para o motor genérico** (ou criar o cron dela
parametrizado por schema). Lead de campanha sem retomada é o que fez a Teak perder 47 de 100 conversas
na primeira resposta.

## 4. Passagem para humano

Modelo devolve JSON `{acao: calar|responder|passar_humano|marcar_call, gatilho, ja_sei, falta, resumo, mensagem, nota, etiquetas}`.
`passar_humano` → `emp-handoff`: tarefa no GHL para `handoff_responsavel_id` com prazo interno
`handoff_prazo_horas` (24), linha em `<schema>.handoff`, aviso no WhatsApp de `handoff_fones`,
cobrança a cada `handoff_cobrar_apos_horas` (4) e resumo diário por e-mail. Fecha sozinho quando um
humano responde.

**Ao cliente a Nina nunca diz prazo** ("já passo para quem cuida disso, para te atender o quanto antes").

## 5. Regras básicas que toda Nina segue (comuns às três)

1. Se apresenta pela empresa; **nunca finge ser humana** se perguntarem.
2. **Uma pergunta por mensagem** em conversa exploratória; 3–4 agrupadas só quando o lead quer orçamento
   ("para não tomar seu tempo, já pergunto de uma vez").
3. **Nunca repete pergunta já respondida**; lê o histórico e o bloco "o que a casa já fez fora do chat".
4. **Nunca inventa preço, prazo, estoque, desconto ou frete.** Preço só se o lead pedir e a regra
   permitir; antes, levantar volume e quanto paga hoje.
5. **Nunca promete quando** a equipe vai responder.
6. Dúvida de fato da empresa → responde o que sabe e deixa nota `DUVIDA:` (vai ao gestor e volta).
7. Recusa → **uma** pergunta de motivo, registra `MOTIVO DA RECUSA:` e para de vender.
8. Lead marca prazo ("te falo sexta") → confirma o dia em uma linha e cala.
9. Sem ângulo de concorrência nem escassez ("sair na frente", "antes que acabe").
10. Português com acento; sem travessão; sem excesso de emoji ou exclamação.
11. Texto variado entre leads — texto idêntico em sequência é o que derruba o número no WhatsApp.
12. Descarta com gentileza quem não é público (consumidor final abaixo do mínimo, currículo, engano).
13. Abertura curta que continua o anúncio que o lead viu, sem anunciar "não passo preço".
14. Tag `nina-pausa` cala a Nina antes de gastar IA.

## 6. O que montar para a Mood (checklist)

**Banco (schema `mood`):** `config`, `copiloto_config`, `copiloto_skills`, `conversa_estado`, `handoff`,
`instancia_ghl`, `fila_envio`, `audio_transcricao`, `duvida`, `contato_vigiado` — copiar estrutura do
`roga`. Começar com `copiloto_ativo = nao` (rascunho) e um contato de teste.

**Crons `?empresa=mood`:** responder (3 min), linha-dono (5), dúvida (4), vigia (5), handoff
cobrar/resumo, fila (1), instância-vigia (10), destrava `processando` (10). Mais o follow-up (seção 3).

**Antes de ligar, tirar o Roga de dentro do código genérico:** `emp-copiloto-responder` tem
"(Atibaia-SP)", "Roga Village" como padrão, "CALL COM O JOAO"; `emp-handoff` fala "telefone do Roga";
`roga-duvida` diz "És a Nina, do Roga Village". Sem isso a Nina da Mood se apresenta com dados do Roga.

**Skills a escrever (conteúdo da Mood):** `identidade`, `sdr-conducao` (adaptada do Roga),
`lead` (adaptada da Nitron, com o anúncio da campanha), `canal-duvida`, `recusa-motivo`,
`promessa-de-data`, catálogo/limites técnicos (no formato da base da Teak).

## 7. Dados que só a Mood pode dar

| # | dado | vai para |
|---|---|---|
| 1 | O que a Mood Packing vende (linhas, materiais, medidas, personalização) e para quem | skill `identidade` + catálogo |
| 2 | Pedido mínimo, se passa preço/tabela e quando | skill `lead` |
| 3 | O anúncio da campanha (criativo, oferta, frase de chegada) | `trafego_frases` + skill `lead` |
| 4 | Quem recebe o lead (usuário GHL, WhatsApp e e-mail para aviso) | `handoff_*` |
| 5 | Número/instância Zaptos de saída da Nina e se é separado do comercial | `instancia_ghl`, `nina_user_id` |
| 6 | Horário de atendimento e se responde fim de semana | `responder_hora_*` |
| 7 | Pipeline e etapas do GHL para o lead | config |
| 8 | Link do catálogo em PDF, site, Instagram | config |
| 9 | Token GHL da location (vai em secret, nunca em tabela) | env + `ghl_token_secret` |

---

## 8. Como ficou montada (04/12/2026)

Conta: **MOOD FRUITS BRASIL COMERCIO EXPORTACAO LTDA** (`uhiDA222WYxSm5q0eUuj`), token no secret
`GHL_TOKEN_MOOD` (nunca em tabela). Motor: **`emp-nina?empresa=mood`** — genérico, todo o texto vem do schema `mood`.

| peça | valor |
|---|---|
| Pipeline | "Vendas de Limão (Mercado Interno e Exportação)" `nojmkx6CoCKq2B4lLGVm` — interno e exportação no mesmo pipe |
| Etapa onde a Nina cria | **Lead identificado** `811bd9da-…` (a primeira). A Nina **só cria**; oportunidade que já existe não muda de etapa nem de dono — quem move o funil é a Camila |
| Responsável | Camila Costa `0V8Lzu25O2ju1ohiNMAD` (tarefa da passagem e dono do contato sem dono, que é o que faz o Zaptos sair pelo número certo) |
| Instância Zaptos | **"Atendimento Camila" = 55 11 96776-8143**, a mesma do anúncio (confirmado pelo gestor em 04/12, status connected). Entrada e saída por ela; mensagens chegam como `TYPE_SMS`. Registrada em `mood.instancia_ghl` |
| Campos do contato | Segmento (comprador) — já existia · criados em 04/12: Volume de compra (limão), Frequência de compra (limão), Região de atuação e compra, Calibre do limão, Mercado (interno ou exportação). Ids em `mood.config.ghl_fid_*` |
| Frases do anúncio | `trafego_frases`: "voce compra limao taiti pra revenda", "fale com a mood fruits"… → resposta sem espera |

### A armadilha desta conta: a prospecção ativa da Camila

A Mood já faz prospecção ativa **pelo mesmo número**: todo dia contatos novos são criados e recebem
"Olá, tudo bem? Aqui é a Camila, da Mood Fruits…" pela API, com oportunidade criada. Pela regra antiga
("contato com menos de 7 dias = lead"), a Nina entraria nessas conversas. Agora contato novo só conta como
lead do anúncio se **ninguém da equipe falou antes**; e o "ads" só é etiquetado nesse caso. Na primeira
prévia (04/12), as 24 conversas recentes eram todas prospecção ou fornecedor — a Nina calou nas 24.

Também na amostra: respostas automáticas de supermercado ("agradece seu contato! No que podemos ajudar?") e
uma instância **"Vendas" desconectada** que já recusou envio da Camila — a checagem de 12 s do envio pega isso.

### Ligada em 04/12/2026

- `copiloto_ativo = sim`; cron **`mood-nina-3min`** (`*/3 * * * *`) chama `emp-nina?empresa=mood`. Horário 6h–22h.
  Primeira volta automática: 24 conversas, 24 caladas (todas prospecção), nada enviado.
- **Só entra lead do Meta** (`entrada_so_anuncio = sim`): o cliente tem de ter mandado a frase do botão
  do anúncio — "Olá, quero saber mais como posso comprar limões!" (`trafego_frases`, comparado sem acento
  e sem pontuação, em qualquer mensagem do cliente, não só na última) — ou o GHL ter marcado atribuição
  paga. Etiqueta e "contato novo" não bastam. Depois que a Nina entrou, ela segue a conversa até a Camila assumir.
- **Abertura variada:** `aberturas` tem 6 ideias de primeira frase (separadas por `|`); cada conversa nova
  sorteia uma e a IA reescreve também a redação das três perguntas. Texto repetido para muitos leads é o
  que derruba número no WhatsApp. Para mudar ou acrescentar: UPDATE em `mood.copiloto_config`, sem deploy.

Desligar sem deploy: `copiloto_ativo='nao'`, ou etiqueta `nina-pausa` num contato só.
- **Aviso de lead pronto** (`handoff_fones` = 5511970399053, 5511983776720 — gestor e Ricardo): sai **pela
  própria instância Atendimento Camila**. Cada número vira contato interno no CRM da Mood (etiquetas
  `aviso-interno` e `nina-pausa`, dono Camila — o dono decide o número de saída) e a mensagem vai na conversa
  dele. Teste de 04/12 para o gestor: aceito pelo GHL (201). Teste avulso:
  `POST emp-nina?empresa=mood {"aviso_teste":"55119..."}`.
- Falta: o número **pessoal** da Camila para ela receber o aviso também (o 96776-8143 é a própria instância;
  mandar dela para ela mesma não funciona).

### 07/12/2026 — passa a atender todo contato novo, não só o do anúncio

Pedido do gestor: "todos contatos novos que chegar, seja de campanha ou não, mande o mesmo contexto das
perguntas". Os contatos novos que respondem vêm da prospecção (raspagem + disparo automático por mensagem
e e-mail), não da campanha. O que mudou:

- `entrada_todos = sim` e `entrada_so_anuncio = nao`. A Nina entra em **qualquer conversa onde nenhuma
  pessoa da equipe falou** — só mensagem automática ou nada. Quem já conversou com a Camila continua com ela.
- `textos_automaticos` (separados por `|`): trechos do disparo automático ("aqui é a Camila da Mood Fruits
  packing house de limão", "uma proposta direta: podemos combinar uma amostra do nosso limão"). Mensagem de
  saída com um deles conta como AUTOMÁTICO, não como "a Camila falou" — senão o próprio disparo calaria a
  Nina por 30 dias. Se o texto da prospecção mudar, **atualize essa chave**, ou a Nina passa a calar nesses contatos.
- Áudio/arquivo enviado pela Camila (mensagem sem texto) agora também conta como ela falando.
- `pipes_fora = cXRjliG8IGvKpZluaaZD` (Captação de Produtores): contato com oportunidade aberta ali é
  fornecedor, a Nina não entra.
- No contexto, a IA sabe se o lead veio do anúncio ou de outra origem; a skill `conducao-limao` tem a seção
  "OUTRAS ORIGENS": agradece o retorno e faz as mesmas perguntas de nível 1; robô de atendimento de empresa
  → calar; produtor oferecendo fruta → passar para a Camila (a Mood também compra); "vou te passar o
  contato" → pergunta quem cuida das compras.
- A etiqueta `ads` só vai para quem veio do anúncio (frase ou atribuição paga), não para todo contato novo.

### 18/12/2026 — a Nina se calava com a própria mensagem (corrigido)

Sintoma: avisos de "lead pronto" sem nenhum campo, e quase nenhuma ficha completa. Em 11 dias: 71 conversas,
30 receberam as perguntas, **0** chegaram ao nível 1 completo; 36 foram marcadas "Camila assumiu".

Causa: o GHL grava a mensagem que a Nina manda pela API com o **userId do dono do contato — a Camila**
(`TYPE_CUSTOM_SMS`, `source: api`, `userId 0V8Lzu25…`). É exatamente o mesmo metadado da Camila digitando no
CRM. O código tratava "tem userId" como pessoa da equipe, então, quando o lead respondia às perguntas, a Nina via
"a Camila falou depois de mim" e calava por 30 dias. Prova: em todas as 30, o horário de "Camila respondeu" é
o minuto exato do envio da Nina. Um lead do Meta (18/12) respondeu "3 vezes na semana, 2 mil quilos,
distribuidora" e ficou sem resposta.

Correção:
- Tabela **`mood.nina_msg`**: o id de cada mensagem que a Nina envia (devolvido pelo GHL no envio). É a única
  marca segura de "isto é da Nina". Também casa pelo texto enviado.
- Para mensagens antigas (antes da tabela): saída pela API até 60 s antes de `assumida_em` conta como da Nina.
- As 30 conversas calada por engano foram liberadas (`humano_motivo = 'liberada 18/12: era a propria Nina'`).
  Nenhuma foi reaberta à força: a Nina volta a falar quando o lead escrever de novo (ou na varredura de 48 h).

Aviso para a equipe, agora:
- **"LEAD QUALIFICADO"** só quando volume, frequência e segmento estão respondidos, com os campos.
- Os demais (fornecedor, "fala com o comprador fulano", quem pediu atendente) chegam como
  **"Contato passado para Camila — NÃO é lead qualificado"**, com o motivo e o próximo passo, sem a lista de
  campos vazios. Para receber só os qualificados: `aviso_so_qualificado = sim` em `mood.copiloto_config`.
- O aviso diz a origem: anúncio (Meta) ou prospecção.
