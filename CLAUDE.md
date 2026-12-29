# Máquina de Vendas Nitron — o que qualquer sessão precisa saber antes de mexer

Projeto Supabase `integracao-crm-sankhya` (`bwbeieumxcuomtrvlqxs`).
Painel do gestor: https://gestordecampanhas.marketing-da5.workers.dev/ (arquivo `app/gestor.html`).

## Vocabulário — não é preferência, é precisão

**O canal de saída chama-se ZAPTOS, não WhatsApp.** A Nitron não usa o WhatsApp Business
diretamente: manda pelo ZaptosWPP, acoplado ao GHL. Ao falar de mandar comunicação — no chat, nos
rótulos da tela, nos textos que a operação lê — o canal é **Zaptos**.

Continua sendo "WhatsApp" só onde é verdade que se fala da plataforma ou do aparelho de quem
recebe, e trocar seria mentira:

| diz WhatsApp | por que |
|---|---|
| "número fixo — sem WhatsApp" | é o app do destinatário que não existe num fixo |
| "template aprovado pela Meta para WhatsApp frio" | quem aprova template é a Meta |
| "a Teak usa o WhatsApp nativo do GHL" | outro canal, não o Zaptos |
| "revalidar WhatsApp/e-mail/Instagram do contato" | são os canais do contato |

Os valores internos seguem `whatsapp` (coluna `fila_envio.canal`, `fila_config.wpp_ativo`,
`wpp_max_min`). **Não renomeie isso**: são dados e chaves de configuração, com histórico gravado —
renomear exigiria migrar linhas e funções sem ganho para quem lê a tela.

## Regras permanentes da operação (o gestor pediu, valem até ele desdizer)

1. **A chave de e-mail (`fila_config.email_ativo`) NUNCA é desligada.** Nem "por segurança", nem
   durante investigação, nem ao parar uma campanha de Zaptos.
2. **Não desligar a chave de Zaptos (`wpp_ativo`) por hábito.** Ela não é ferramenta de
   diagnóstico. Quando algo precisa parar, pare *o que está errado* — a campanha, a instância —
   não a fila inteira.
3. **NÃO travar campanha no painel.** Dito em 28/08: não cancelar linha, não desligar chave, não
   marcar campanha como inativa por conta própria. Achou problema? **Reporta e deixa correndo** —
   quem decide parar é o gestor. Continuam automáticos e permitidos apenas: a trava de duplicidade
   no enfileirar e a pausa da instância que cai (o GHL aceita e o Zaptos não entrega — sem isso a
   linha viraria "enviado" mentindo).
4. **Campanha de cliente não vai para representante.** A aba aberta manda no público
   (`publicoAtivo()`); nenhum representante nasce marcado.
5. **Teto de 2 mensagens por minuto por instância** (`fila_config.wpp_max_min`).
6. **Horários da tela são de São Paulo**, fixo, não do navegador (`hl()`).

## NADA FALA SOZINHO — ordem do gestor em 16/09

Ele encontrou a Nina respondendo a um representante por cima da assistente e dando uma informação
errada de logística (detalhe abaixo, em "A Nina atropelou o atendimento"). A ordem que veio disso:

> "com os outros representantes nunca ficar respondendo sozinho sem necessidade, apenas quando
> mandarmos novamente por aqui (…) a partir de hoje não é para falar mais sozinho (…) Outras coisas
> a partir de agora ficam sob comando para você fazer."

**O que continua permitido falar sozinho, porque foi combinado antes:**

| rotina | o que faz | por que continua |
|---|---|---|
| `copiloto-lead` + `copiloto-repasse` | lead do anúncio META: a Nina qualifica e repassa | "as campanhas que vem do meta diretamente para a Nina cuidar é para fazer como foi combinado e **não deve parar**" |
| `copiloto-feedback` | pergunta ao cliente, 3 dias depois do repasse | parte do mesmo combinado (14/09) |
| `campanhas-reativacao` | e-mail de reativação | "campanhas de emails você pode ir continuando" |
| campanhas do painel Gestor | o que ele dispara na tela | são dele |
| `nina_outreach` (4 crons, 24h) | 2ª máquina de reativação, fora da fila | ele viu os números e decidiu **deixar rodando** em 16/09 |

**O que foi DESARMADO em 16/09, e só volta por ordem dele:**

| desligado | o que fazia |
|---|---|
| `copiloto_config.piloto_apenas = 'sim'` | a Nina volta a responder **só ao MILTON** (`copiloto_piloto`). Estava em `nao`, e com isso ela respondia a qualquer número que casasse com um rep do `snap_rep` — 477 mensagens de 79 números num dia |
| cron `voz-discador` (jobid 92) | discador de voz: 189 ligações feitas, fila prevista de ~3.178 clientes, cadência "ligar de novo até vender" |
| cron `copiloto-proativo-diario` (106) | plano do dia por Zaptos para **todo** representante, 7h30 |
| crons `vigia-detectar/resolver/avisar/digest` (93–96) | varredura de conversa travada, com aviso por Zaptos |

As chaves `proativo_ativo=nao` e `vigia_avisar=nao` já calavam as duas últimas; o cron foi desligado
**além** da chave, de propósito: uma linha de configuração não pode ser a única coisa entre o
silêncio e 84 representantes recebendo mensagem.

**Outros projetos não se tocam.** `roga`, `teak` e `constelacao` têm schema e funções próprias
(`emp-*`, `constelacao-*`) — a ordem acima é de Nitron e não vale para eles.

## A Nina atropelou o atendimento (16/09) — as quatro regras que permitiram

Às 11:44 ela respondeu ao representante Roberto Gravinez *"Sim, pode retirar amanhã. O pedido da AMD
Hospitalar (…) já está faturado e não precisa de agendamento pra retirada."* O rep confirmou com o
cliente; a entrega era **sexta**. Um humano teve de desmentir três horas depois.

1. **`piloto_apenas='nao'`** tirava a trava de quem ela atende (corrigido).
2. **`modo=ia`**, que o workflow do GHL passa na chamada, **inverte o horário**: a linha 246 do
   `copiloto-conversa` faz ela pular só FORA do expediente — ou seja, ela fala justamente quando as
   assistentes estão atendendo. Sem a flag, a linha seguinte faria o contrário ("assistente primeiro").
3. **Não existe trava de humano na conversa.** O código olha piloto e horário, e mais nada: não vê
   que a @Camyla foi marcada 6 minutos antes, nem que a conversa tem dono.
4. **Nada proíbe AUTORIZAR.** A ferramenta `entrega_cliente` devolve o campo `NECESSITA_AGEND` e
   avisa "você REFLETE o status" — mas é conselho, não trava. Ela virou um campo de cadastro em
   permissão ("pode retirar amanhã") e inventou a data. Falta a mesma regra dura que já existe para
   CNPJ e preço: **status ela reflete; compromisso vira tarefa**.

Os itens 2, 3 e 4 continuam **em aberto** no código.

## Coisas que já custaram caro — não redescubra

- **"Aceito pelo GHL" ≠ "entregue".** O GHL responde `status: sent` e o ZaptosWPP escreve
  `[System]: <instância> - The instance is disconnected.` na conversa 2–8s depois. Esse é o
  **único** sinal observável: não há campo no CRM nem status de contato. `campanhas-enviar` espera
  ~12s e checa (`ENTREGA_CHECK_MS`); em 26/08, sem isso, 8 mensagens viraram "enviado" sem chegar.
- **O número de saída é o `assignedTo` do contato.** `fromNumber` **não funciona** (testado 26/08).
  `#contact_instance:<token>` governa só a entrada. Sem dono, a mensagem não sai.
- **`SUPABASE_SERVICE_ROLE_KEY` vem com valor `sb_secret_`** que o PostgREST recusa (PGRST303).
  Toda função usa `const srvKey = () => Deno.env.get("SRV_JWT") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";`
- **O copiloto (Nina) mora aqui desde 10/09** — `supabase/functions/copiloto-*`, nove funções, com
  `docs/copiloto.md` explicando cada uma, as tabelas `copiloto_*`, os crons e como está regulada.
  Antes disso o código **só existia publicado**: não havia de onde voltar se alguém publicasse por
  cima. Este arquivo dizia que `copiloto-*` era de outra empresa do grupo — **não é, é Nitron**
  (Sankhya ao vivo, `snap_rep`, `ghl_cliente`, aplica as campanhas do Gestor). De outra empresa é o
  `emp-copiloto-responder` (Roga Village), que continua fora do repositório. **O fonte daqui e o
  publicado divergem** na linha da chave (ver abaixo) até alguém publicar — e publicar mexe em IA
  que está atendendo, então é decisão do gestor.
- **Chave de serviço escrita no código: já não há em `campanhas-saldo`, `campanhas-keyaccounts` nem
  `cross-sell-abc`.** As duas carregavam um JWT `service_role` literal como fallback do
  SRV_JWT — chave de administrador do banco, no fonte, válida por anos. Retiradas em 31/08; as duas
  usam `srvKey()` como todo o resto. Se aparecer outra, tire: a variável SRV_JWT existe e funciona.
  **Nos `copiloto-*` apareceram mais sete** (cinco funções com a chave chumbada, duas com ela como
  fallback do SRV_JWT), retiradas do fonte em 10/09. **Conferido em 06/11: o `copiloto-lead` que
  estava no ar era BYTE A BYTE igual ao do repositório** (versão 28, 90.646 bytes) — ou seja, nessa
  função já não há chave chumbada no ar, e o fonte daqui é a verdade. As outras `copiloto-*` não
  foram reconferidas, e conferir é barato: o `get_edge_function` devolve o conteúdo **em arquivo**
  quando é grande, então dá para comparar com `md5sum` sem carregar 90 KB na conversa. Não afirme
  divergência sem comparar.
- **Tarefa que a Nina abre e ninguém vê não conta.** `copiloto_tarefas` é a nossa fila: uma tabela
  que alguém precisa abrir, e que **não avisa ninguém**. Em 10/09 o gestor abriu o painel do contato
  do lead qualificado e leu "Ainda não há tarefas" — "isso não pode passar de jeito nenhum". Desde
  então o `copiloto-entrega` (cron a cada 5 min) abre a tarefa **no CRM, no contato**, com dono no
  `assignedTo`, marca dono e acompanha como **seguidores** do contato, e manda o resumo do lead para
  quem tem `avisar=true`. Quem responde por cada área mora em `copiloto_responsaveis` (`area`,
  `papel`), não em constante.
- **Ser avisado não é ser dono da tarefa.** O gestor corrigiu isso em 10/09, ao ver a tarefa no nome
  dele: "marcar o Leonardo" era para ele **ficar sabendo** — o resumo do lead por Zaptos — e o
  fechamento continua sendo do comercial. Hoje: dona da tarefa **Camyla Castro** (`papel='dono'` da
  área comercial, vira o `assignedTo`), e **Leonardo Lucas** é `acompanha` + dono da área `gestor`,
  com `avisar=true`. Quem só acompanha aparece nomeado no corpo e como seguidor, nunca no
  `assignedTo` — uma tarefa do GHL aceita **um** dono.
- **Contato INTERNO cujo Zaptos não sai: troque o dono, de preferência para a Camyla.** Autorizado
  pelo gestor em 10/09, e vale de agora em diante. O número de saída é o `assignedTo` do contato, e
  o GHL **recusa contato duplicado** nesta location (testado:
  `"This location does not allow duplicated contacts"`), então o número só pode viver no contato que
  já existe — não dá para criar um contato dedicado e escapar do dono errado. Quando esse dono é
  instância morta, passe o contato para a **Camyla** (`CPmJ2iQ1eFHwS15bIxNJ`, `ativa`, enviando
  todo dia) ou, em segunda opção, para a **Nina** (`zEMc7K35JO8eUGghqHMN`), e dispare pelo número
  dela. Já feito: `WM5WMybpxqmGP7zoqwZt` (gestor, era da Isadora) → Nina; `4jsZMX5rdT6EygxtPiN4`
  (CASSIO, era da Beatriz `ativa=false`) → Camyla. **Isto vale para contato interno — rep e gestor.
  Não é licença para mexer no dono de contato de CLIENTE**, onde trocar o dono tira o cliente da
  vista do consultor dele. `entrega_canal` segue cadeia (`whatsapp,email`): se o Zaptos recusar, o
  resumo cai no e-mail em vez de se perder calado.
- **Um rep pode ter DOIS contatos no CRM, e o número do Sankhya pode ser o errado.** O CASSIO
  (codvend 30) tem `TGFVEN.AD_CELULAR` = 98 98853-0899, que **não tem WhatsApp** (o ZaptosWPP
  escreveu `This number does not have WhatsApp` e o contato levou a tag `non-whatsapp-number`). O
  que funciona é o 98 98121-4422, que vive noutro contato — o que tem foto de perfil do WhatsApp e
  histórico de Zaptos entregue. Antes de concluir "o rep não tem WhatsApp", procure o outro contato
  pelo e-mail dele.
- **Sem o `campanhas-enviar` não existe checagem de entrega — então faça o bind à mão e confira.**
  Mandar Zaptos direto pela API do GHL (quando o Supabase está fora) exige repetir o que a função
  faz: SMS `#contact_instance:<instância>`, esperar o ack `[System]: Contact Instance Updated!`,
  mandar o texto, e só então conferir na conversa se apareceu
  `[System]: <instância> - The instance is disconnected.` Sem essas três etapas a mensagem vira
  "enviado" mentindo — foi o que custou 8 mensagens em 26/08.
- **Número de casa nunca é lead** (`copiloto-lead` v9). O contato do gestor tem `source` preenchido
  no CRM ("Form 38"), que é sinal de lead tão bom quanto a tag `ads` — e agora o Zaptos da Nina fala
  com ele. Sem trava, a resposta dele ("ok, obrigado") entraria pela porta da frente e a Nina
  tentaria qualificar o próprio gestor. Os números vêm de `copiloto_responsaveis.fone`, ao lado da
  trava que já existia para representante.
- **O lead qualificado nao espera mais em silencio** (`copiloto-repasse`, cron `*/15 11-22 * * 1-6`).
  Pedido do gestor em 14/09. Tres movimentos, nessa ordem: **saúda o lead** ("um representante fala
  com você ainda hoje" — sem isso ele fica olhando uma conversa que morreu), **classifica** loja
  física × e-commerce/marketplace, e **sorteia quem atende**. Loja física vai para representante da
  praça; online vai para as **vendedoras internas** (`copiloto_venda_interna`: Mônica e Valeria).
  Online não tem praça — mandar para o rep da praça é mandar para ninguém.
- **A venda interna tem expediente; o representante não** (`copiloto-repasse` v4, 18/09). Seg–qui 8h
  às 18h, sex 8h às 17h, sem fim de semana, com margem de `interna_margem_min` (45 min) antes de
  fechar — tudo em `copiloto_config` (`interna_ini`, `interna_fim`, `interna_fim_sex`). Perto do fim
  do expediente a Nina **não promete hoje**: diz ao lead que um atendente fala com ele no próximo dia
  útil, e o repasse à vendedora espera a janela abrir. O erro que originou a regra foi meu: em 17/09,
  às 18h46, a Nina disse ao A M COMERCIO que o contato sairia "ainda hoje". Ao representante pode ir
  a qualquer hora — ele é que decide quando trabalha.
- **O aviso de lead sai pela instância da NINA, mesmo que o contato tenha outro dono no CRM**
  (`repasse_forcar_inst=sim`). Como o número de saída **é** o `assignedTo`, honrar isso significa
  trocar o dono do contato — e por isso vale só para contato **interno** (representante e time),
  nunca para contato de cliente.
- **`#switch:<instância>` manda por outra instância SEM trocar o dono do contato.** Ensinado pelo
  gestor em 21/09. É o irmão do `#contact_instance:<instância>` (que governa a entrada): manda-se o
  `#switch:Nina` como mensagem e a próxima sai pelo número da Nina, mesmo que o contato seja de
  outra pessoa no CRM. Hoje o `copiloto-repasse` resolve isso **trocando o `assignedTo`**
  (`repasse_forcar_inst`), o que funciona mas mexe no cadastro; o `#switch` seria mais limpo.
  **Ainda não está no código** — usar exige testar o ack do ZaptosWPP como se faz com o
  `#contact_instance`, e trocar isso mexe em função que está atendendo.
- **O nome do lead vem da PESSOA, não do perfil do WhatsApp** (`copiloto-lead` v11, 22/09). Ordem do
  gestor: a Nina pergunta **nome e sobrenome**, de leve e uma vez, cedo na conversa. O que vem do
  perfil é apelido, emoji ("🙂", "😜"), versículo ("Deus E Fiel") ou o nome da loja — 55 dos 157 leads
  com nome estavam assim, 16 deles **já repassados**, e o consultor recebia sem saber com quem ia
  falar. Só vira `nome_confirmado=true` o que a pessoa escreveu e passa por `nomePlausivel()` (duas
  palavras, sem número, sem emoji); nesse momento o **contato do CRM é atualizado**
  (`PUT /contacts/{id}` com `firstName`/`lastName`, testado em 22/09). Enquanto não confirmado, a
  tarefa ao comercial marca "(nome do perfil do WhatsApp — não confirmado com ele)". A regra também
  está em `copiloto_licoes` (id 204), que entra no prompt sem deploy.
- **O lead do Google se identifica sozinho — na mensagem, porque a landing não grava nada**
  (`copiloto-lead` v12). A landing "Acelera Nitron" (a campanha de Search) não cria contato, não
  escreve `source` no CRM e não carrega gclid nem UTM: o formulário monta um texto e abre o `wa.me`
  da Nina. O **único** lugar onde existe a prova de que o lead veio do Google é a primeira mensagem
  dele, que traz `Origem: Campanha Acelera Nitron` junto com o nome, o CNPJ e o e-mail que ele
  digitou. Até aqui contar lead do Google era varrer conversa a mão (25, 28 e 29/09) e esses três
  dados morriam no texto — a Nina pedia tudo de novo, que é o erro da Natalie. Agora a assinatura
  vira `copiloto_lead.origem='google-acelera'`, o CNPJ entra como CNPJ já informado (e é conferido
  contra `ghl_cliente` como o do formulário do META) e o nome digitado no formulário vale como
  confirmado **se passar por `nomePlausivel()`** — "Ray" sozinho não passa, e a Nina continua
  perguntando o sobrenome. Os quatro leads já existentes (202, 204, 233, 272) foram marcados à mão;
  estavam todos com `origem='WhatsApp'`, que é o que o GHL escreve e não diz nada. **Isso não mede
  a campanha no Google** — quem mede é tag de conversão na landing, que continua não existindo.
- **O nome confirmado não pode ser sobrescrito pelo do perfil.** Duas linhas regravavam `nome` a cada
  rodada (o upsert do CRM e o patch de depois do envio) — era o mesmo vão que fazia o `status` voltar
  atrás na v4. Hoje o upsert do CRM só grava nome quando `nome_confirmado` é falso, e o patch de
  depois do envio não toca mais no nome.
- **Sem representante possível, o lead vai para a VENDA INTERNA** (`copiloto-repasse` v5, 18/09).
  Ordem do gestor. Vale quando a Nina não apurou cidade/UF, quando não há representante elegível na
  praça ou quando o escolhido não tem telefone utilizável no Sankhya: cai para Mônica/Valeria pelo
  mesmo sorteio com memória (alterna quem recebeu menos), com `escopo='venda interna (sem
  representante)'`, e a mensagem à vendedora **diz por que** caiu nela. Antes disso, esses três casos
  faziam a função **voltar sem gravar nada**: o lead ficava `passado` para sempre, o motivo morria na
  resposta HTTP que ninguém lê, e o gestor recebia a tarefa sem nunca saber que ninguém fora
  escolhido. Foi o que prendeu o **Comercial Leonel** (3 dias) e a **Distak/GO** (8 dias). Se nem a
  venda interna resolver, o motivo vai para `repasse_erro` e o gestor e a Camyla recebem "Lead
  qualificado SEM DESTINO".
- **Uma mensagem por lead, e ela diz quem está cuidando** (`copiloto-entrega` v4, 18/09). A tarefa
  nasce na **qualificação**, quando ninguém foi escolhido ainda — era ela que chegava primeiro, sem
  destino ("não sei quem está cuidando deles"). Agora, enquanto o lead espera repasse, a tarefa é
  aberta no CRM normalmente mas o Zaptos não sai: quem avisa é o **espelho do repasse**, que traz
  loja, CNPJ, telefone, resumo, o nome de quem recebeu e o número da tarefa. Chave:
  `entrega_aviso_so_com_destino`.
- **`copiloto-repasse?lead=<id>` NÃO TEM TRAVA: ele repassa de novo um lead já repassado.** O modo
  manual existe para destravar lead, e por isso ignora `repasse_em`. Em 18/09 eu disparei uma segunda
  chamada para o lead 2 achando que a primeira tinha morrido no timeout — ela estava viva, e a
  segunda sorteou **outro** representante e sobrescreveu `repasse_para`. Ninguém recebeu mensagem
  duplicada só porque o segundo sorteado tinha telefone fixo e o envio foi recusado. O registro foi
  corrigido à mão (GOIANDY, codvend 13). **Antes de chamar `?lead=`, confira `repasse_ok`** — e a
  chamada demora ~90s (GHL + checagem de entrega de 12s por mensagem), então esperar não é travar.
- **Lead que esperou não recebe um "oi" como se nada tivesse acontecido.** `diasEspera() >= 2` põe
  "Desculpa a demora em te dar retorno" na saudação — os dois leads presos voltaram depois de 3 e 8
  dias, e fingir que era normal seria pior que o atraso.
- **Todo repasse é espelhado para o gestor (11970399053) e para a Camyla** — `avisar=true` em
  `copiloto_responsaveis`, deduplicado por telefone. Ordem do gestor em 18/09: "ISSO SEMPRE DEVE
  ACONTECER". Vale para o repasse e para a transferência por falta de atendimento. Antes, o repasse
  só existia no CRM e numa tabela, e ninguém abria.
- **Telefone do lead: grave o número INTEIRO, nunca "os últimos N dígitos".** Até a `copiloto-lead`
  v9 a coluna `copiloto_lead.fone` guardava `d10()` — os últimos 10 dígitos de um número que vem do
  CRM com DDI. `+55 (11) 98240-8982` virava `(19) 8240-8982`: o `55` saiu levando junto o primeiro
  dígito do DDD, e o nono dígito do celular tomou o lugar dele. Quebra **todo** celular de 11 dígitos
  (DDD 11 a 28); número de 12 dígitos (sem o nono) passa ileso — foi por isso que demorou a aparecer.
  **5 dos 8 leads repassados foram entregues ao vendedor com número inexistente**, e dois deles
  — (49) 9186-5299 e (99) 9794-1046 — *existem*, de desconhecidos. O EDSON escreveu em 15/09: "estou
  tentando contato desde ontem mas acusa número inexistente". Hoje: `foneNac()` (tira o 55 só quando
  o que sobra é número brasileiro plausível) na `copiloto-lead` v10, telefone da tarefa lido do CRM
  na `copiloto-feedback` v2, `foneDoCrm()` já na `copiloto-repasse` v3 — **não desfazer nenhum dos
  três**. `fk8()` continua nos últimos 8 dígitos de propósito: ela casa representante e número
  interno independentemente de DDI e nono dígito, e está certa. Reparo de dado:
  `copiloto-lead?acao=fone_crm` (com `&dry=1` para ver antes).
- **Reativação virou campanha de E-MAIL ao cliente** (`campanhas-reativacao`, campanha
  `reativacao_email_cliente`, cron `reativacao-email-3min`). Pedido do gestor em 15/09: "tentei
  primeiro pelo WhatsApp, mas não deu muito certo". Audiência na view `reativacao_email_apto`, não na
  função — mesma razão do `roteiro_cliente_apto`. Travas dela: **um e-mail recebe uma vez só** mesmo
  atendendo várias lojas do grupo, **e-mail de representante nunca entra** (a lição do
  `rep_contato_extra`), título vencido fica fora (reativar quem nos deve é conversa de cobrança), e
  só quem já comprou alguma vez.
- **Contexto de quem parou há mais de um ano NÃO EXISTE.** `contato_enriquecido` calcula
  `compra_linhas`, `ticket_medio` e faturamento em janela de **12 meses**: de 4.814 inativos com
  e-mail, só os **495 da faixa 180–364d** têm o que ele comprava (489 deles). Nos outros 4.319 a
  única coisa que sabemos é a data da última nota. Por isso a campanha é disparada **por faixa** e a
  IA está proibida de preencher esse buraco — mandar "senti falta das suas compras de organização"
  para quem parou há três anos é invenção. Alargar exige puxar 24–36 meses do Sankhya.
- **O lote da reativação (12) é limite de INFRAESTRUTURA.** Cada e-mail custa uma chamada ao modelo
  (~6s) e a edge function corta em 150s de ociosidade. Com 40 por rodada ela morria no meio e **não
  enfileirava nada** — o trabalho das 40 chamadas ia junto.
- **A agenda não precisa de código para mostrar campanha nova.** O painel lê `agenda_realizado`, que
  é um `group by` de `fila_envio` por (dia de São Paulo, campanha): basta enfileirar com o `campanha`
  certo e o dia aparece com total/enviado/erro/pendente ao vivo. A linha de `agenda_campanha` é o
  outro lado (objetivo, alvo, status) — e o `status` **tem de ser** `planejado`, `em_andamento`,
  `concluido` ou `cancelado` (`agenda_status_chk`). "rodando" não entra, e o erro do upsert vinha
  sendo engolido: a campanha disparava e o dia ficava sem dono.
- **A Nina é 24h, mas só fala das 6h às 22h de São Paulo.** Pedido do gestor em 15/09. O toque de
  iniciativa dela já tinha trava própria (`foraHorarioComercial()`, 8–18 seg–sex e 8–13 sáb); o
  limite externo entrou no **cron** (`copiloto-lead-5min` → `*/5 0,9-23 * * *`), não no código, para
  valer nas duas passadas sem publicar função que está atendendo. Se o lead responder dentro dessa
  janela ela continua a conversa normalmente.
- **Sorteio puro empilha; o daqui tem memória.** Na primeira prévia os três leads online caíram
  todos na mesma pessoa e a outra ficou sem nenhum. Agora embaralha e traz para a frente quem
  recebeu menos (`copiloto_venda_interna.repasses`, e a contagem de `copiloto_lead.repasse_codvend`
  para os reps). Continua aleatório — o desempate entre quem tem a mesma carga é que é sorteio.
  Quem estava no chapéu se confere em SQL: `select * from repasse_candidatos('Bauru','SP','{...}')`.
- **O rep da praça vem de quem tem cliente NA CIDADE; só se não houver é que abre para a UF.** O
  retorno traz `escopo='cidade'` ou `escopo='uf'`, e no `escopo='uf'` a mensagem avisa o rep de que
  ele entrou como representante do estado e pede que devolva se a praça não for dele. Cordeiro/RJ
  caiu nesse caso: não temos cliente na cidade.
- **Instância caída não pode continuar tentando — e tem de avisar na hora** (02/10). O Zaptos da
  **Nina** (a dos leads, `zEMc7K35JO8eUGghqHMN`, não a Nina Financeiro) caiu às 08:02 e ninguém
  soube até o gestor abrir o CRM às 12:30. Nesse meio tempo o copiloto tocou de 5 em 5 min: **200
  envios recusados em 8 conversas**, e no lead Martins **41 mensagens DIFERENTES** escritas pelo
  modelo, uma por passada, cada uma puxando assunto de novo. O lead recebeu a primeira e nada mais —
  as outras 40 ficaram no CRM sem sair, então a bagunça era só nossa; mas quem abrisse a conversa
  via a Nina monologando. Três causas:
  1. **O contador de toques só avançava depois do envio dar certo** (`if (!env?.ok) continue` antes
     do update). Com a instância morta ele ficava em 0 para sempre, e "está na hora de tocar?" dava
     sim em toda passada — o teto de 2 toques nunca chegava a valer.
  2. **Nada pausava a instância.** O `pausada_em` é escrito por quem passa pela FILA
     (`fila-processar`, `fila-acao`, `copiloto-repasse`, `copiloto-feedback`); a resposta ao lead
     chama o `campanhas-enviar` direto e nunca encostava nessa coluna. O caminho que a Nina mais usa
     era o único sem trava. A Isadora, que caiu em 28/09 **pela fila**, foi pausada na 1ª falha.
  3. **O `pausada_em` também não era LIDO** pelo copiloto: o `campanhas-enviar` filtra por `ativa`,
     não por pausa.
  Hoje: `copiloto-lead` v13 pausa na primeira queda e aborta a rodada, lê `pausada_em` antes de
  tentar qualquer coisa, e põe o lead de molho (`lead_erro_espera_min`, 120) depois de qualquer
  recusa — assim um fixo ou um dono errado no CRM também não gera mensagem nova a cada 5 min. O
  aviso mora no **`vigia-instancia`**, função nova que varre as conversas atrás de
  `[System]: <inst> - The instance is disconnected.`, pausa, e avisa quem tem `avisar=true` **por
  uma instância viva** (preferindo a Camyla — avisar pela que caiu seria dar recado pelo telefone
  quebrado), com e-mail de reserva e dedupe em `instancia_queda`. **Nasce desligada e sem cron**
  (`vigia_inst_ativo='nao'`).
  **Tirar a pausa é ato de quem religou a sessão** — o vigia não tira sozinho, senão volta a bater
  numa sessão morta.
- **`instancia_ghl.pausada_em` E UMA TRAVA MANUAL, NAO O ESTADO DE HOJE.** Ela e escrita na
  PRIMEIRA recusa e **nunca se solta sozinha** — a sessao volta no app e a coluna continua dizendo
  que a instancia esta morta. Em 03/11 o gestor desconfiou ("essas instancias estao conectadas sim,
  verifique novamente") e mandou testar; das CINCO pausadas, **tres estavam no ar**: Bianca (parada
  no papel havia 15 dias), Karla (19 dias) e Estevany (6 dias). Eu tinha reportado as cinco como
  "fora" lendo so a coluna. **Nao afirme que uma instancia esta fora sem mandar uma mensagem por
  ela.**
  **Como testar** (foi o que ele pediu e o que funcionou): o numero de saida e o `assignedTo` do
  contato, entao troca-se o dono do contato INTERNO para o usuario daquela instancia, chama-se o
  `campanhas-enviar` com `instancia` igual, e le-se a conversa. Sao tres respostas possiveis, e elas
  querem dizer coisas diferentes:
  | o que aparece | significa | conserto |
  |---|---|---|
  | `[System]: Contact Instance Updated!` e a mensagem entregue | sessao viva | limpar `pausada_em` |
  | `[System]: <inst> - The instance is disconnected.` | sessao caiu de verdade | religar no app |
  | `[System]: The specified instance does not exist.` | o NOME mudou no app | renomear em `instancia_ghl` |
  No fim, **devolver o dono do contato**. Em 03/11: Bianca, Karla e Estevany liberadas; Nina
  Financeiro confirmada caida (desde 25/09); Campanhas Nitron e nome inexistente, nao restricao.
- **O vigia so sabe PAUSAR, ninguem sabe DESPAUSAR.** E por isso que a coluna vira cemiterio: o
  `copiloto-lead` e o `vigia-instancia` escrevem a pausa, e tirar e ato humano. Proposto ao gestor
  em 03/11 um ping diario que solta a pausa sozinho quando a sessao responde — **aguardando ordem**.

- **Contato de lead SEM DONO recebe Zaptos normalmente; com dono de outra instância, não.** Os
  contatos que a Nina atende nascem sem `assignedTo` (quem cria é o inbound do ZaptosWPP) e o
  `#contact_instance` resolve a saída. Mas quando alguém do time **assume** o contato (o dono passa
  a ser aquela pessoa), o `campanhas-enviar` recusa a saudação da Nina — e isso é bom: significa que
  um humano já está falando com o lead, e a saudação automática atropelaria a conversa dele. Foi o
  que aconteceu com o Lr Shop em 14/09, já assumido pela Valeria.
- **Do representante nao vem retorno — do cliente vem** (`copiloto-feedback`, crons
  `copiloto-feedback-perguntar` e `-ler`). Quando o lead vai para representante, a conversa continua
  no WhatsApp **pessoal** dele, fora do nosso CRM: não dá para ver se ligou, se marcou, se vendeu.
  Então a Nina pergunta **ao próprio cliente** se o representante falou com ele. A resposta é
  classificada (`atendido` / `nao_atendido` / `comprou` / `sem_interesse` / `indefinido` /
  `sem_resposta`) e gravada em `copiloto_lead.feedback_*`.
- **A pergunta é no FIM do segundo dia — a hora faz parte do pedido.** Ordem do gestor em 18/09:
  `feedback_dias=2`, e o envio só sai entre `feedback_hora_ini` (16h) e `feedback_hora_fim` (21h) de
  São Paulo, com o cron `copiloto-feedback-perguntar` em `20,50 20 * * 1-5` (17h20 e 17h50 SP).
  Perguntar às 10h do segundo dia é perguntar antes de o dia ter acontecido: o representante ainda
  tem a tarde inteira para ligar.
- **"Ninguém falou comigo" vira TAREFA, não coluna** — e, desde 18/09, vira **transferência**. A
  tarefa em `copiloto_tarefas` (`origem='nina-lead'`, varrida pela `copiloto-entrega`) continua sendo
  o registro para o gestor, mas ela não conserta nada sozinha. Com `nao_atendido` a
  `copiloto-feedback` v4: avisa o representante de que, por não ter atendido, o lead sai dele (e
  abre a porta — "se você falou e o cliente não lembrou, me avisa que eu seguro"); sorteia a
  vendedora interna com menos repasses; manda o lead a ela; avisa o cliente de quem vai falar com
  ele; e **espelha tudo para quem tem `avisar=true`** (o gestor e a Camyla). A pergunta ao cliente
  **diz** isso antes: quem lê precisa saber que responder "não" resolve alguma coisa.
- **Quando o cliente cala, o silêncio do representante não pode ficar invisível** (`copiloto-feedback`
  v5, 28/09). Até a v4 o representante só era procurado se o CLIENTE reclamasse — e 4 dos 9 primeiros
  clientes perguntados não responderam nada. A régua agora tem três degraus: **dia 2** pergunta ao
  cliente (`feedback_dias`), **dia 3** pergunta ao REPRESENTANTE (`rep_cobra_dias`) e só quando o
  cliente não respondeu, **dia 5** escala para o gestor (`rep_escala_dias`). Uma mensagem por
  representante com **todos** os leads parados dele, CNPJ em linha própria em cada um. Ao
  representante pode ir a qualquer hora — a janela de hora vale só para o cliente.
- **A resposta do representante tem categoria própria, e "tentou" não tira o lead dele.**
  `classificarRep()` devolve `falou` / `tentou` / `nao_falou` / `nao_rolou` / `indefinido`. Só
  `nao_falou` dispara transferência — e aí quem disse foi ele. "Tentei e não atenderam, deixei
  recado" foi a resposta real do EDSON em 21/09: tirar o lead de quem está correndo atrás seria punir
  o certo.
- **A escalação ao gestor NÃO transfere nada.** Duas perguntas sem resposta não são um fato, são
  silêncio — e transferir em cima de silêncio é chute. A mensagem lista os leads e devolve a decisão
  ao gestor.
- **A régua do representante nasce desligada, e sem cron.** `rep_cobra_ativo='nao'` **e** nenhum cron
  novo: é a lição de 16/09 — uma linha de configuração não pode ser a única coisa entre o silêncio e
  84 representantes recebendo mensagem. Ligar exige as duas coisas, e é decisão do gestor.
- **O expediente da venda interna vale na transferência como vale no repasse.** O aviso ao
  representante sai na hora, sempre — ele pode receber a qualquer hora. A vendedora só recebe dentro
  da janela (`interna_*`: seg–qui até 18h, sex até 17h, sem fim de semana); fora dela a
  transferência fica **pendente** em `copiloto_lead.repasse_historico` (`acao='transferencia'`) e sai
  na próxima rodada do `?acao=transferir`, que o cron `-ler` já dispara a cada 30 min.
- **A Nina não escreve "há dois dias" na mão.** O tempo decorrido é calculado de `repasse_em`
  (`haDias()`): o lead 23 estava com o representante havia quatro dias quando a transferência saiu.
  Número errado na boca da Nina é a mesma doença de 16/09, em escala menor.
- **Feedback só para lead que foi a REPRESENTANTE** (`feedback_tipos='fisica'`). Quando vai para a
  venda interna, a conversa acontece nas nossas instâncias e dá para ler no CRM: perguntar ali é
  redundante e incomoda o cliente. Lead do canal nativo também fica fora — passados 3 dias a janela
  de 24h da Meta já fechou e só template passa.
- **O preço da página de pedido é a TABELA GESTOR do Sankhya (CODTAB 194) DIVIDIDA POR 0,90, e o
  desconto é UMA faixa só: 10% a partir de R$ 5.000.** Ordem do gestor em 23/10; a conta foi
  corrigida em 26/10, por ele. **Dividir por 0,90 não é o mesmo que somar 10%** — e era isso que
  estava no ar: x1,10 seguido de −10% devolve 99, não 100, então cada item saía **1% abaixo da 194**
  assim que o desconto entrava. Com /0,90 (+11,11%) o desconto pousa exatamente no preço da 194:
  100 → 111,11 → 100,00, conferido nos 1.104 produtos, todos voltando ao centavo. Quem compra abaixo
  de R$ 5.000 paga 11,11% acima da 194 — é a regra, não defeito. A faixa de 15% acima de
  R$ 15.000 **não existe mais** — e o percentual mora em **seis lugares**, porque a Nina o repete de
  boca: `discountRate()` e duas frases de promoção no `app/pedido/order_app.html`, o
  `DESCONTO_PAGINA` e o contorno do toque de seguimento no `copiloto-lead`, e as lições 326, 335 e
  347. Mudar um e esquecer os outros faz a Nina prometer o que a tela não cumpre — é o erro de 16/09
  em escala menor. Cuidado com a **CODTAB 195 ("GESTOR RED 194")**: ela é exatamente metade da 194,
  é tabela derivada, e usá-la publica a página inteira pela metade do preço. Os preços puxados ficam
  em `pedido_preco_gestor` (1.104 linhas, `preco_gestor` e `preco_novo`); quando a 194 mudar, repuxe
  para lá e regere o `app_data.js` em vez de recalcular a margem à mão. **Publicar a página:**
  `POST host-upload?path=pedido.html` com o HTML cru no corpo — o bundle sai do
  `app/pedido/montar.py` (order_app.html + app_data.js + app_img.js, 3,8 MB). O Worker só serve o
  arquivo: mudar preço **não** exige deploy de Worker. Confira o md5 publicado antes de subir.
- **O e-mail do pedido leva o LEAD INTEIRO, nao so o pedido** (26/10, ordem do gestor: "no email
  nao devia vir apenas a informacao do pedido, devia vir o resumo e as informacoes reais do
  cliente"). Os seis primeiros pedidos sairam anonimos porque o corpo so tinha o que o lojista
  digitasse no formulario da pagina — e ele nao digita nada: loja, CNPJ, cidade e telefone vieram
  VAZIOS nos seis. **A causa nao era o `replaceState` apagando a marca:** `MARCA` ja era lida no
  topo do `order_app.html`, antes dele (o `pedido-visita` sempre usou). Ela so nunca tinha entrado
  no `pedidoJSON()`. Com `leadIdDaMarca()` o POST passou a levar `lead_id`, e o
  `nina-pedido-recebido` busca o resto em `copiloto_lead` + contato do CRM: nome (marcado quando e
  so o do perfil do WhatsApp), loja, CNPJ, e-mail, telefone, cidade/UF, endereco, CEP, forma de
  pagamento, tipo de loja, interesse, origem, numero do lead, link da conversa e o resumo da Nina.
  O que falta aparece como **"NAO INFORMADO ainda"**, e pedido sem marca diz **"CLIENTE NAO
  IDENTIFICADO"** — "(nao informada)" calado foi o que deixou tres pedidos sem dono. O mesmo
  enriquecimento entra na linha gravada e no aviso por Zaptos. Conferido em 26/10 com dois pedidos
  de teste (leads 529 e 345), e as linhas de teste foram apagadas depois.
- **`nina-pedido-recebido` sobe com `verify_jwt: false`, e a ferramenta de deploy assume `true`.**
  A pagina de pedido e publica e nao carrega chave: publicar essa funcao sem passar `verify_jwt`
  explicitamente como `false` derruba TODO pedido que entrar. Conferir no retorno do deploy.
- **O aviso de pedido por Zaptos existia no repositorio e NUNCA tinha sido publicado.** O que estava
  no ar era a versao 2, sem o bloco inteiro — os numeros de `pedido_avisar_fones` nunca tinham
  recebido nada. Subiu em 26/10. Desligar: esvaziar `copiloto_config.pedido_avisar_fones` (a chave
  `pedido_aviso_ativo` derruba o e-mail junto, entao nao serve para isso).
- **Quem recebe o pedido por e-mail mora em `copiloto_config.pedido_email_para`**, separado por
  virgula: Camyla, marketing e, desde 26/10, `leonardo.lucas@hyakgroup.com.br`. Um e-mail por
  destino, porque o `campanhas-enviar` resolve um contato do CRM por endereco e nao tem copia.
- **Pedido minimo = R$ 3.500 desde 26/10** (era 2.500). Ordem do gestor. O numero vive em TRES
  lugares e os tres tem de mudar juntos, senao a Nina promete o que a tela nao faz: a chave
  `copiloto_config.pedido_minimo` (de onde a Nina, o `copiloto-feedback` e o `copiloto-repasse`
  leem), o `MINIMO` e o texto visivel do `app/pedido/order_app.html` (exige republicar a pagina), e
  as licoes **280, 281, 316, 320, 323 e 356**. Os `app/pedido/*-1X-10.py` sao scripts de uma vez so,
  ja executados, e ficam como registro — nao sao lidos por nada.
- **O frete CIF tem tabela propria no Sankhya, e o percentual VARIA de 0% a 17%.** Views
  `AD_VW_COM_REGIOES` e `AD_VW_COM_REGIOES_CIDADES`, liberadas pelo TI em 26/10 (a `TGFREG` e a
  tabela de regras, nao serve). Copia em `pedido_frete_regiao` (94 regioes com %, conferida contra a
  origem por seis somatorios) e `pedido_frete_cidade` (chave **COD_IBGE**, que vem do CEP — nome de
  cidade NAO serve de chave: a base tem "Guarulhoss" sem IBGE e nomes com e sem acento). SP
  metropolitano, capital, litoral, Campinas, ABC, Sorocaba e S.J. Campos sao **0%**; o interior
  profundo de SP e 8%; MG 6,8–8,9; RJ 7–11; Sul 8–11; Centro-Oeste 9–17; Nordeste 14,3–15; Norte
  15–17. Cada regiao traz tambem uma `venda_min_cif` propria (2.500 em SP, 3.570 no interior
  paulista, 5.000 no resto) — **o gestor decidiu em 26/10 que o minimo que a Nina fala e 3.500 para
  todo mundo**, entao a `venda_min_cif` fica como dado, nao como regra de conversa.
  **A conta do CIF nao e ambigua, e e o mesmo erro de 23/10 esperando acontecer:** o preco de tela e
  `194 / 0,90 x (1 + perc)`, e so assim o desconto de 10% devolve `194 x (1 + perc)` — ou seja, o
  frete chega INTEIRO e quem leva o desconto e o produto. Multiplicar a 194 por (1+perc) e depois
  tirar 10% direto comeria o frete.
- **Dois numeros de minimo, com papeis diferentes** (26/10). `MINIMO` (R$ 3.500) e o que a Nina
  anuncia e o que a tela cobra; `PISO` (R$ 2.500) e o que a tela RECUSA. Entre os dois o pedido
  passa com a confirmacao de sempre, de proposito — ordem do gestor: "sei que e 1000 reais a menos,
  mas dependendo do caso podemos fazer ele comprar 1000 reais a mais". Abaixo do PISO nao ha
  confirmacao: o envio nao acontece. O que fez a regra foi o PED-0011, de R$ 705,60, que passou
  porque a tela so perguntava "quer enviar assim mesmo?" e o lojista disse que sim.
- **O pedido abaixo do minimo avisa em tres lugares** (`nina-pedido-recebido` v4): `[ABAIXO DO
  MINIMO]` no assunto, um bloco no corpo do e-mail e o titulo do Zaptos trocado. Antes chegava
  escrito "PEDIDO NOVO" como qualquer outro e o gestor abriu achando que era pedido para faturar.
- **A planilha do pedido vai ANEXA no e-mail** (`nina-pedido-recebido` v4, ordem do gestor em
  26/10). CSV com `;` e decimal com virgula mais BOM — e o que o Excel em pt-BR abre com dois
  cliques e com os acentos certos. Colunas: CNPJ, PEDIDO, **EAN** (a nossa referencia interna, nao
  codigo de barras), **QUANTIDADE** (em UNIDADES: 2 fardos de 12 = 24), **PRECO** (unitario de tela,
  com margem e CIF), FOB e TRANSPORTADORA em branco para o comercial preencher. O arquivo sobe em
  `storage/app/pedidos/<codigo>.csv` e vai como URL: o GHL so aceita anexo por URL, nunca no corpo.
  Quem repassa e o `campanhas-enviar` v30, por um `anexos` **opcional** — campanha que nao manda
  esse campo monta exatamente o mesmo corpo de antes.
- **O cliente agora sabe que o pedido chegou** (`pedido_aviso_cliente`). Ate 26/10 ninguem respondia
  a quem mandava pedido: o Luis Carlos concluiu as 08:33 e as 08:44 a Nina pediu que ele
  "concluisse o pedido" — ela nao sabia que ja tinha chegado. A confirmacao sai pela instancia da
  Nina, diz o codigo e o valor, e quando o pedido esta abaixo do minimo oferece ajuda para completar.
- **Pedido sem a marca do lead ainda pode ser identificado pela VISITA.** A pagina tem 3,8 MB e o
  celular guarda a versao antiga em cache — foi o que fez o PED-0009 e o PED-0011 chegarem anonimos
  mesmo depois de a marca passar a ser enviada. O `pedido-visita` grava a marca quando a pagina
  abre, entao o `nina-pedido-recebido` procura ali: mesma cesta, janela de 6h, visita mais recente.
  O e-mail **diz** que foi identificado assim e pede conferir o CNPJ — adivinhacao apresentada como
  certeza seria pior do que o anonimato.
- **O frete CIF entra no PRECO DE CADA ITEM, na pagina, pela marca `~F<perc>` do link** (26/10,
  ordem do gestor: "tinha que mostrar ja no valor final"). O link passou a aceitar mais de um
  pedaco: `#Sudeste-R01~L123~F8.9`. O `aplicaFreteCIF()` multiplica `preco` de todo item de
  `D.catalogo` e de `D.segs[*].itens` uma vez so, no carregamento — mexer no DADO e nao em cada
  lugar que soma e o que faz tela, PDF, texto do WhatsApp, pedido gravado e planilha anexa dizerem
  o mesmo numero. **Cuidado com o `pedido-visita`:** ele so reconhece a marca quando ela e
  exatamente `L<id>`, entao a pagina manda `MARCA_LEAD` (so o pedaco do lead) e nao a marca
  inteira; sem isso a visita passaria a gravar `lead_id` vazio e perderia o resgate do pedido de
  quem esta com a pagina velha em cache.
  **A conta arredonda POR ITEM, nao no subtotal.** A cesta Sudeste-R01 com 8,9%: subtotal
  R$ 8.111,06 e total R$ 7.299,95 — quem calcula pelo subtotal (7.448,63 x 1,089) chega a
  R$ 7.300,40, 45 centavos a mais. O certo e o da tela, que e o que o lojista paga linha a linha.
- **Quem poe o frete CIF no link e a NINA, e a chave e o CEP** (`copiloto-lead` v19, 27/10). A
  pagina sabia aplicar `~F<perc>` desde 26/10, mas ninguem punha a marca no link: a Nina mandava
  `#Sudeste-R01~L562` e o lojista via o preco SEM frete — a ordem do gestor ("tinha que mostrar ja
  no valor final") estava cumprida so na metade que aparecia na tela dele. Agora `freteCIF()` faz
  CEP → ViaCEP → **COD_IBGE** → `pedido_frete_cidade` → `perc_cif`, e o link sai
  `#Sudeste-R01~L562~F6.8`. A chave e o IBGE, nunca o nome: o nome da cidade e so a segunda opcao e
  vale apenas quando devolve UMA linha na UF (o ViaCEP sai do ar e limita chamada — a queda dele e
  o motivo de a segunda opcao existir). **perc 0 nao leva marca** (SP capital, metropolitano,
  litoral, Campinas, ABC, Sorocaba, S.J. Campos): a pagina ja trata `F0` como "sem frete".
  **Sem praca resolvida o link NAO sai** (`link_exige_frete='sim'`, afrouxar e UPDATE): pedir o CEP
  custa uma mensagem, mandar preco que a gente nao cumpre custa o pedido, e o erro so aparece no
  faturamento. De brinde o ViaCEP devolve cidade e UF, que passam a ser gravadas — o repasse precisa
  da praca e ate aqui ela so existia se o lead a tivesse escrito.
  **A Nina pode dizer que o preco da tela ja e o final, com entrega. NAO diz o percentual, nem
  quanto do preco e frete, nem prazo** — mesma regra do CNPJ e do preco: ela reflete, nao abre a
  conta.
- **Mandou o link e nao pediu em 3h, a Nina pergunta** (`nina-poslink`, cron `nina-poslink-30min`,
  28/10). Ordem do gestor. O que a motivou: em 28/10, ate as 15h30, **9 leads abriram a pagina de
  pedido e nenhum concluiu** — e **seis nao receberam mensagem nenhuma depois de abrir**. O Erick
  abriu as 08h39 com a ultima fala da Nina das 06h02; o Janjao abriu as 12h59 com a ultima das
  08h50. Abrir a pagina e o sinal mais quente que existe aqui, e **nada lia isso**: o `seguir` do
  `copiloto-lead` conta tempo desde a ULTIMA MENSAGEM, nao desde o link nem desde a visita, entao
  quem abriu ha quatro horas era tratado igual a quem nunca clicou. Funcao SEPARADA de proposito:
  o `copiloto-lead` ja esta no limite de tamanho que o deploy aceita, e regra nova que fala sozinha
  tem de poder ser desligada (`poslink_ativo`, mais o cron) sem publicar por cima da funcao que
  esta atendendo. O modelo roda **sem ferramenta**: produz uma frase, nao uma rodada de
  qualificacao, entao nao tem como inventar preco, praca nem compromisso. Ele sabe se o lead abriu
  a pagina e esta **proibido de dizer isso** — serve so para escolher entre "ficou alguma duvida no
  que voce viu" e "conseguiu abrir o link".
- **O lote do pos-link e 3, e e limite de INFRAESTRUTURA.** Cada lead custa duas chamadas ao GHL,
  uma ao modelo e um envio com 12s de checagem de entrega — uns 30s. Com lote 5 a primeira rodada
  real (28/10, 16h) mandou 3 e morreu em `IDLE_TIMEOUT` aos 150s. Nao se perdeu nada porque cada
  lead e gravado logo depois do proprio envio, nao no fim da rodada — mas e a mesma lição do lote
  de 12 da reativacao: o corte de 150s manda no tamanho do lote, nao o gosto.
- **O teto do pos-link conta mensagem ESPONTANEA, nao toda mensagem nossa.** A primeira versao
  contava tudo e calou 8 dos 10 candidatos da previa: lead em conversa viva acumula 5 ou 6
  mensagens nossas por dia que sao RESPOSTAS. **Responder nao e insistir.** Espontanea e a mensagem
  cuja anterior na conversa tambem e nossa. O Erick tinha 4 mensagens nossas em 24h e **zero**
  espontaneas — e exatamente quem a regra deve procurar; o teto errado o calaria.
- **O `toques` do `copiloto_lead` MENTE, e o `seguir` manda mensagem repetida.** Na StarLuz (lead
  564) a coluna marcava 2 enquanto a conversa tinha **tres** mensagens espontaneas em 12h — duas
  delas as 08h23 e 08h26, com 3 minutos de diferenca e texto quase igual ("a partir de R$ 5.000 os
  10% ja entram sozinhos"). E corrida entre duas rodadas do cron de 5 em 5 min: uma le o contador
  antes de a outra gravar, porque o `toques` so e escrito DEPOIS do envio (que leva 12s de checagem
  de entrega). **Continua em aberto** — o conserto e gravar antes de mandar, e mexe em funcao que
  esta atendendo. Por isso todo teto novo conta **na conversa do CRM**, nao num contador nosso.
- **`lastOutboundMessageAction` do GHL NAO distingue humano de IA.** Vem `manual` em tudo, inclusive
  no que a Nina escreveu pela API. Nao serve de trava de "tem humano na conversa" — conferido em
  28/10, em 20 conversas seguidas. Quem protege disso continua sendo o dono do contato: quando
  alguem do time assume, o `campanhas-enviar` recusa o envio da Nina.

## Cadencia Nitron-Mob por e-mail — o 2o e-mail (04/11)

- **Os 5.511 e-mails da onda 1 NAO EXISTEM em nenhum relatorio do GHL.** Sairam pela API, um a um
  (`nitronmob-disparar`), entao vivem so na conversa de cada contato e na tabela
  `nitronmob_envio`. As campanhas `Lançamento NitronMob` e `Lançamento NitronMob Att` continuam
  em **rascunho** no GHL ate hoje: foram usadas como modelo do texto, nunca disparadas por la.
  Quem procurar abertura/clique na tela de campanhas nao acha nada — foi o que o gestor procurou
  em 04/11. **Campanha do GHL tem relatorio; envio por API nao tem** — e por isso que a onda 2
  roda com `?status=1` e `?entrega=1` em vez de uma tela.
- **A onda 1 fechou em 4,15% de rejeicao, que e zona de atencao.** 5.032 aceitos, **209 `failed`**
  de verdade, mais 479 que o GHL recusou no envio (348 e-mail invalido, 87 DND, 44 avulsos).
  Acima de 5% o provedor pune o dominio. O teto por dia continua **500**, e so sobe se a rejeicao
  do dia ficar abaixo de 2% — em 04/11 o gestor entendeu o contrario ("agora podemos mandar
  mais"), e a correcao importa: o que derrubou a cadencia foi o 4o dia, que saltou de 507 para
  **4.240 de uma vez**.
- **O 2o e-mail e funcao SEPARADA** (`nitronmob-disparar2`, tabela `nitronmob_envio2`, view
  `nitronmob_apto2`). Nao e parametro dentro da `nitronmob-disparar`: aquela funcao tem indice
  unico em `lower(email)` e e **ele** que impede reenvio dentro da onda 1. Mexer nele para caber
  a onda 2 tiraria a trava da onda 1.
- **A audiencia da onda 2 exclui quem ja voltou.** 4.823 = os aceitos da onda 1 menos os 209
  bounces; os 479 recusados nunca chegaram a ser destino valido. Insistir em endereco que voltou
  e o jeito mais rapido de queimar `crm.nitron.com.br`, que continua sendo dominio novo.
- **A ordem e por ENGAJAMENTO MEDIDO, nao por faturamento**: clicou (6) > abriu (662) > entregue
  (4.110) > resto (45). Quem abriu o primeiro abre o segundo, e abertura e o que constroi
  reputacao. Faturamento so desempata dentro da mesma faixa.
- **Dois tetos, e o que manda e o do dia.** `TETO`=40 por chamada (a edge function corta em 150s
  de ociosidade, e cada envio custa ~2,5s) e `nitronmob2_dia_max`=500 por dia, contado na propria
  tabela, em dia de **Sao Paulo**. O cron pode ter mais disparos agendados do que o necessario:
  passado o teto, cada chamada devolve "teto do dia atingido" e nao manda nada.
- **O modelo do GHL deixou o descadastro como TEXTO CRU** (`...essas mensagens:
  {{email.unsubscribe_link}}`). Na onda 1 ele era `<a href="{{email.unsubscribe_link}}">clique
  aqui</a>` e funcionou. Texto cru vira uma URL de 400 caracteres escrita no meio da frase do
  rodape. A arte guardada em `nitronmob_arte` tem o conserto; **o modelo no GHL continua como
  estava** — disparar por la traz o defeito de volta. Conferido em 04/11 mandando um e-mail de
  teste de verdade e lendo o corpo entregue (`get-email-by-id`): `status: delivered`, remetente
  `comercial@crm.nitron.com.br`, descadastro resolvido em URL real.
- **A arte mora no BANCO** (`nitronmob_arte`, nome `email2`), nao no fonte: trocar o HTML e um
  UPDATE, sem deploy. A onda 1 guardava em storage pela mesma razao; a tabela so evita precisar
  de chave de servico para publicar o arquivo.
- **ONDA 1 DO 2o E-MAIL: 500 enviados em 04/11, e o numero que decide o proximo dia e a
  REJEICAO.** 14h31 as 15h10, 497 aceitos pelo GHL, 3 recusados (endereco que ele nao aceita mais).
  Entrega conferida nos 497: **2 `failed` = 0,40%** — contra os 4,15% da onda 1 do 1o e-mail. E
  **88 aberturas/cliques em 1h20 (17,7%)**. A diferenca nao e sorte: a onda 1 mandava para a base
  bruta, e esta manda so para quem o GHL ja entregou antes, com os 209 bounces e os 479 recusados
  fora. **Limpar a lista vale mais do que qualquer ajuste de texto.**
  Com 0,40% o teto de 500 pode dobrar; a regra e so subir enquanto a rejeicao do dia ficar abaixo
  de 2%, e o que derrubou a cadencia anterior foi pular de 507 para 4.240 de uma vez.
  **Como foi tocada:** dois crons temporarios (`nitronmob2-rampa` e `-rampa-b`), 40 a cada 3 min,
  **removidos assim que o teto fechou**. O teto de `nitronmob2_dia_max` e que parou o envio, nao o
  cron — e por isso o cron pode ser mais largo do que o necessario.
- **O ritmo real e ~9 e-mails/min, nao 13.** Entre o cron disparar e a funcao comecar passa ate
  1 minuto: a fila do `pg_net` tem atraso proprio, e ele e maior que o tempo da propria funcao.
  Quem planejar lote por "40 a cada 3 min" tem de contar com isso — os 500 levaram 39 min, nao 30.
- **O MCP do Supabase corta comando em 60s, entao nao da para encadear chamadas com `pg_sleep`.**
  Para as ~8 leituras de entrega (60 por chamada) o caminho que funcionou foi um **cron temporario
  de 1 em 1 minuto** so com `?entrega=1` — que nao manda e-mail, so le status — removido no fim.
- **Teste de arte se faz pelo caminho real.** Para conferir antes dos 500, a linha de teste entra
  em `nitronmob_envio` com `entrega='clicked'` e o codparc de maior faturamento (assim ela sai
  primeiro na ordem da view), roda-se `?n=1`, le-se o corpo entregue pelo GHL — e **apagam-se as
  duas linhas depois**, a de `nitronmob_envio` e a de `nitronmob_envio2`.
- **ONDA 2 DO 2o E-MAIL: 1.000 em 05/11, rejeicao 0,91% — o dobro do volume NAO piorou a
  entrega.** 994 aceitos pelo GHL, **9 `failed`**, 115 aberturas/cliques ate o fim da tarde. Os 6
  que ficaram sem leitura nao eram leitura pendente: sao recusa no proprio envio (2 descadastrados,
  3 sem contactId, 1 `429 Too Many Requests` do GHL — esse ultimo da para repetir). Com 500 deu
  0,40% e com 1.000 deu 0,91%: os dois abaixo dos 2%, entao o teto pode subir de novo. **A regra
  continua sendo dobrar, nao pular** — o que derrubou a cadencia do 1o e-mail foi saltar de 507
  para 4.240 num dia.
- **A leitura de entrega nao precisa de cron depois que a onda fecha.** O `nitronmob2-entrega`
  (`* 19-20 * * *`) era temporario e foi **removido em 05/11**: um cron de minuto em minuto por
  duas horas disputa as mesmas 60 conexoes do banco. Quando `?entrega=1` devolve `faltam: 0`,
  acabou — o que sobra com `entrega` vazia e linha com `ok=false`, que nunca teve mensagem para ler.

## A cadencia Nitron-Mob migrou para o CRM (12/11)

- **O 3o e-mail e a tabela de precos, e todo numero dele ja existia.** Os 13 itens com valor de
  fabrica sao a **Tabela Gestor 194 (NUTAB 663, vigente desde 02/09)**, conferida ao vivo; as 13
  revendas sugeridas sao as que o **1o e-mail ja publicou** em 20/10. Fonte do HTML:
  `app/nitronmob-email3.html`.
  **Os precos nao mudaram em nenhum dos tres e-mails** — 13 de 13 batem ao centavo entre o 1o, o 2o
  e a 194. O 1o e-mail **nao fala** de pedido minimo, 10% nem R$ 5.000, entao nao existe e-mail
  antigo circulando com o minimo velho de R$ 2.500.
- **O nome de catalogo diverge do Sankhya em duas refs, e quem manda e o catalogo.** A `851.004.N03`
  e a `852.004.N03` sao "SAPATEIRA PEQUENA" e "SAPATEIRA GRANDE" no Sankhya, mas os e-mails 1 e 2
  publicaram **"Organizador Multiuso P"** e **"Organizador Multiuso G"**. Os dois e-mails concordam
  entre si; usar o nome do Sankhya foi erro meu no rascunho do 3o, corrigido.
- **Um fardo de cada item = 52 pecas = R$ 5.212,60**, que na pagina da subtotal de R$ 5.791,78 e,
  por passar dos R$ 5.000, leva os 10% e volta exatamente aos R$ 5.212,60. E o gancho do 3o e-mail,
  e e conta fechada, nao promessa.
- **A tag `nitronmob-comunicacao` marca o publico no CRM** (`nitronmob-tag`, tabela `nitronmob_tag`).
  Ordem do gestor em 12/11: concentrar o disparo no GHL, que tem relatorio de abertura e clique — o
  envio por API, que e como as duas ondas sairam, **nao tem**.
  **Criterio: entrega CONFIRMADA no 1o e-mail** (delivered/opened/clicked). Ficam de fora os 214
  `failed`, os **50 `sent` sem confirmacao** (aceito nao e entregue — a licao de 26/08) e os 20 que
  falharam ou foram recusados no 2o. Sobram **4.808**, dos quais 4.806 tem contato no CRM.
- **`contains_set` resolve 80 e-mails numa chamada so.** A primeira versao da funcao buscava um a
  um: 4.808 chamadas ao GHL, ~100 por rodada de cron, horas de trabalho. O `POST /contacts/search`
  com `filters:[{field:"email",operator:"contains_set",value:[...]}]` devolve todos de uma vez, e a
  busca inteira caiu para ~60 chamadas. Vale para qualquer cruzamento de lista com o CRM.
  Para marcar existe o irmao: `POST /contacts/bulk/tags/update/add`, 100 contatos por chamada.
- **PostgREST corta em 1.000 linhas por leitura**, entao `limit=2500` na funcao devolve 1.000 e a
  rodada faz 1.000 — nao adianta pedir mais num `select` so.
- **O `pg_net` estava com timeout de DNS em massa em 12/11** (`DNS time: 60000ms`), derrubando cron
  de todos os projetos do banco, nao so os da Nitron. Quando um cron "roda e nada acontece", olhar
  `net._http_response.error_msg` antes de culpar a funcao.

## O 4o e-mail da Nitron-Mob, e tres coisas que o registro dizia errado (19/11)

- **O 3o e-mail FOI disparado, pelo CRM — e eu afirmei que nao.** Procurei em `fila_envio` e numa
  tabela de envio daqui, e **campanha do GHL nao passa por nenhum dos dois**: foi exatamente o que
  o gestor mandou fazer em 12/11 (concentrar no CRM, que tem relatorio de abertura e clique). O
  erro de metodo e o que vale guardar: **procurei onde eu saberia olhar, nao onde ele mandou
  disparar.** Quando a resposta for "nao ha registro", a primeira pergunta e por qual caminho a
  coisa saiu — nao se ela saiu.
  **Medido depois, e e assim que se acha disparo de campanha daqui:** o
  `export-messages-by-location` do GHL (`channel=Email`, `startDate`/`endDate`) devolve as
  mensagens e um `total` por janela. O 3o e-mail saiu em **12/11 as 14:49** (quinta, o mesmo dia
  em que a tag foi aplicada), assunto *"Nitron-Mob | A linha inteira, com a conta na mao"*,
  remetente `Nitron <comercial@crm.nitron.com.br>`, e cada mensagem traz **`source: "campaign"`** —
  e esse campo que distingue campanha de envio por API. Volume: **5.147 e-mails no dia 12**, contra
  ~1.200 num dia normal, o que bate com os 4.806 da tag.
  **Cuidado com o `status` do export: vem `sent` em todas.** Nao e entrega — e a mesma licao de
  26/08. Entrega real so pelo `get-email-by-id` ou pelo relatorio da campanha no CRM.
- **O 1o e-mail NUNCA PAROU de sair.** O cron `nitronmob-rampa-5min` (jobid 194, `*/5 12-20 * * 1-5`)
  continua ativo e goteja para quem ainda entra na `nitronmob_apto`. O total ja nao e 5.511, e
  **5.607**, com envios em 09, 10, 11, 13, 16, 17 e 18/11. Volume baixo (1 a 25 por dia) e rejeicao
  boa, entao nao e incendio — mas quem for medir a cadencia tem de saber que a onda 1 nao fechou.
- **Existe um cron `nitronmob-nina-10min` (jobid 196) ATIVO** que nao estava em lugar nenhum deste
  arquivo: a Nina respondendo quem responde ao e-mail do Mob. Documentar ou desligar e decisao do
  gestor.

### A linha VENDE, e o numero nao se publica

Medido no Sankhya em 19/11 (`AD_VW_COM_VENDAS`, as 13 refs): **22 clientes, 24 notas, 400 pecas,
R$ 35.491,04** desde 20/08, com venda no proprio dia 19/11. Recorte por janela:

| janela | clientes | faturamento |
|---|---|---|
| antes do 1o e-mail (20/08 a 19/10) | 13 | R$ 24.841,76 |
| entre o 1o e o 2o (20/10 a 03/11) | 3 | R$ 2.295,00 |
| do 2o e-mail para ca (04/11 a 19/11) | 6 | R$ 8.354,28 |

**22 em ~4.800 nao se publica** — e a mesma regra do Nitron Conecta: dizer o numero real conta ao
cliente que quase ninguem comprou. E **nao da para atribuir** a venda ao e-mail: atribuicao envio →
pedido continua nao existindo (pendencia 4). O que o recorte permite dizer e so que a cadencia nao
travou nada.

### `nitronmob-disparar4` — a maquina do 4o e-mail

Tabela `nitronmob_envio4`, view `nitronmob_apto4`, mesmo padrao provado do 2o. **Nasce desligada e
sem cron** (`nitronmob4_ativo='nao'`).

- **A audiencia parte da TAG, nao da tabela de envio**, e isso e medido: a onda 2 so alcancou 1.500
  dos ~4.823 elegiveis, entao **3.300 clientes receberam o 1o e nunca o 2o**. Encadear por envio os
  deixaria de fora do 4o tambem. Sao **4.806 aptos** — 7 que clicaram, 726 que abriram, 4.073 so
  entregues — fora quem deu `failed` em qualquer uma das duas ondas.
- **Nao existe `nitronmob-disparar3` de proposito.** O 3o saiu pela campanha do GHL e nunca teve
  funcao aqui. O numero segue o **E-MAIL**, nao a funcao.
- **Duas recusas novas, e as duas valem na previa:** sem assunto definido (`nitronmob4_assunto`
  ainda e `<<DEFINIR>>`) e sem arte em `nitronmob_arte` nome `email4`, a funcao nao manda. E a licao
  do `raspagem_assinatura_fone` — placeholder chegando em 4.800 caixas nao tem desfazimento.
- Teto do dia **1.000**, o ultimo degrau provado (0,91% de rejeicao). A regra continua sendo
  **dobrar, nao pular**.

### O texto do 4o: `app/nitronmob-email4.html`

**A CADENCIA E SEMANAL, E O E-MAIL NAO CONTA E-MAIL.** Ordem do gestor em 19/11, em dois passos:
primeiro *"e apenas uma sequencia, mas nao ultimo"*, depois *"nao precisa citar a quantidade de
emails, pois vao ser bem mais, possivelmente ate o final do ano (...) pensando que e uma
comunicacao semanal"*.

Isso mata duas tentacoes de uma vez. **Nada de "fechando a serie"** — e **nada de numerar**, nem
para brincar com o numero anterior. Meu primeiro rascunho abria com "Eu disse que eram tres
e-mails. Ficou faltando a parte pratica": era elegante e seria uma divida, porque o 4o vira 10o ate
dezembro. Numero de e-mail envelhece; a cadencia, nao.

**Como fica:** o titulo vende o beneficio, o corpo ancora no tempo e nao na contagem ("entao ESTA
SEMANA..."), e o fecho sustenta o habito sem prometer pauta: *"Toda semana a gente manda uma coisa pratica da linha. Semana que vem
tem mais."* Conteudo prometido e divida; quem define a pauta e o gestor.

O recap do que ele ja viu continua — "voce ja viu a linha, viu onde ela cabe na loja e recebeu a
tabela" —, e isso **nao** e contar e-mail: e dizer o que ele ja sabe, que e o que da continuidade.

**ESTE ARQUIVO DESCREVIA O 4o E-MAIL ERRADO ate 24/11, e o conserto e a licao.** O que estava escrito
aqui — "tres combinacoes fechadas (A, B, C)", com totais de R$ 5.212,60, R$ 5.359,36 e R$ 5.251,28 —
era um **rascunho substituido no mesmo dia**: o ultimo commit de 19/11 e `4o e-mail Nitron-Mob: o
angulo volta a ser a LINHA, nao o desconto`. O `app/nitronmob-email4.html` que esta no disco e
**"Qual tamanho para cada cliente"**, o guia das NOVE Prateleiras Multiuso. Eu atualizei o registro
quando escrevi o rascunho e nunca voltei depois de troca-lo.
**Antes de citar o conteudo de um e-mail deste repositorio, abra o arquivo** — o commit e a verdade;
o paragrafo aqui pode descrever um rascunho morto. As combinacoes A/B/C **nao existem em e-mail
nenhum** e os numeros delas nunca foram publicados a cliente.

O que vale do rascunho, porque continua verdade: **um fardo de cada um dos 13 itens = 52 pecas =
R$ 5.212,60**, as revendas sugeridas sao as do 1o e-mail, e nenhum preco mudou entre o 1o, o 3o e a
Tabela Gestor 194.

**O 4o que foi escrito de verdade:** o angulo e COMO ESCOLHER O TAMANHO. Nove das treze referencias
sao a Prateleira Multiuso, e quem decide o tamanho e o espaco que o cliente tem em casa, nao o
catalogo. Tres blocos (P "para o canto que sobrou", M "o que serve para quase tudo", G), cada um com
as tres opcoes de niveis, preco de fabrica e revenda. Nao fala de desconto, de pedido minimo nem dos
R$ 5.000 — o rodape remete a confirmacao com o representante, que e o certo agora que o pedido passa
pelo Forca de Vendas.

- **A miniatura NAO pode herdar o `.stack img {width:100%}` do e-mail anterior.** Aquela regra serve
  para foto de hero; num selo de 200px ela inflava a imagem para a largura inteira e o e-mail ia a
  **3.795px de altura**. Com `.thumb {max-width:220px}` caiu para **2.976px**.
- **O LAYOUT NAO PODE DEPENDER DO BLOCO `<style>` — e o do 3o e-mail dependia.** O editor de
  campanha do CRM as vezes remove o `<style>`, e e nele que moram as media queries. Testado: com o
  container em `width="640"` fixo, **sem o `<style>` o e-mail ESTOURA na horizontal** num painel de
  555px — exatamente o defeito de 20/10, por outra porta. O conserto nao e CSS melhor, e tirar a
  dependencia: container `width="100%"` com `max-width:640px`, respiro lateral de 24px fixo no
  proprio `style=` da celula, e colunas em `inline-block` com `max-width`, que **quebram sozinhas**
  sem media query. A media query fica como enfeite.
  **Conferido nos quatro cenarios**, todos sem estouro horizontal: com `<style>` a 640px e a 555px,
  e **sem `<style>`** a 555px e a 380px (celular). Quem for montar e-mail novo testa os quatro.
- **`R$ 5.212,60` quebra entre o simbolo e o numero em tela estreita.** Em 380px o "R$" ia para uma
  linha e o valor para outra. `R$&nbsp;5.212,60` resolve, e vale para todo preco em e-mail.

## Nitron Conecta — a ultima chamada por e-mail (16/11)

- **O convite JA tinha ido por e-mail duas vezes antes de alguem pedir "manda por e-mail tambem".**
  585 clientes em 09/11 (`nitronconecta`) e 575 em 11/11 (`nitronconecta_arte`) — **584 enderecos
  unicos**, os dois em HTML de verdade, nao o texto do Zaptos colado. O que saiu so por Zaptos foram
  os 243 de 12/11, e esses sao subconjunto dos mesmos 584. Antes de montar "o e-mail que falta",
  conferir `fila_envio` por campanha E canal: a leitura de que um canal nao foi usado estava errada.
- **A audiencia do evento e `nitronconecta_apto`: 922 clientes, TODOS em SP, raio de 0 a 60 km de
  Guarulhos.** E evento presencial — quem mora longe nao e publico, por mais que fature.
- **O evento rendeu 11 inscricoes para 45 vagas** (15/dia em 16, 17 e 18/11), 27 pessoas com
  acompanhantes. Tres e-mails e um Zaptos para 584 clientes deram 11 confirmacoes: **~1,9%**. Serve
  de regua para o proximo evento — nao superestimar conversao de convite presencial.
- **Campanha de ultima chamada NAO reconvida para o dia que ja acabou.** O dia 16 terminava as 17h e
  a fila foi enfileirada as 18h; o texto abre dizendo que o evento comecou e que restam terca (17) e
  quarta (18). Mandar "venha hoje" depois do fim do expediente e o erro mais caro que esse e-mail
  podia ter.
- **Nao se publica o numero de vagas livres.** "Ultimas vagas" com 23 de 30 livres e mentira; dizer
  o numero real conta ao cliente que ninguem foi. Fica o "apenas 15 empresas por data", que e
  verdade e ja estava aprovado. A urgencia honesta e a data acabar, nao a vaga faltar.
- **As tres travas do publico, e por que cada uma existe:** fora as linhas de TESTE (o e-mail do
  gestor entra na contagem de `publico='cliente'` porque os testes foram gravados assim — 584 vira
  583), fora quem tambem aparece como `publico='rep'` (regra permanente: campanha de cliente nao vai
  para representante), e fora quem **ja se inscreveu** (`conecta_inscricao`), que sao 2 dos 11. Alvo
  final: **581**, um por endereco.
- **Sem link de descadastro, igual aos dois anteriores.** O marcador `{{email.unsubscribe_link}}` ja
  saiu cru numa campanha, e nao da para confirmar que ele resolve por este caminho sem um envio de
  teste. Com 581 destinos, nao se arrisca o marcador quebrado por um rodape.
- **Conferir o teste pelo `get-email-by-id`, nao pelo `resultado` da fila.** `resultado='ok email'`
  so diz que o GHL aceitou. O teste de 16/11 (mensagem `8SUFAbMnQoDppRH3Y8JT`) voltou
  `status: delivered`, remetente `Nitron <comercial@crm.nitron.com.br>`, provider **mailgun**, e o
  corpo entregue identico ao enviado. E a mesma licao de 26/08, no canal e-mail.
- **A previa da conversa no CRM mostra o ALT da imagem, nao o assunto.** O `lastMessageBody` comecava
  com "Nitron Conecta — 16, 17 ou 18 de novembro", que e o texto alternativo da arte — parecia que o
  assunto novo nao tinha pegado. Nao confundir previa com assunto; o assunto esta em
  `meta.email.subject`.
- **A lista de topicos sai grudada na versao TEXTO PURO** (`•Bate-Papo...•Tendencias...`), porque e
  montada em tabela. No HTML sai certo. Vale para os e-mails de 11/11 e 16/11 igual — nao e defeito
  novo, mas se um dia o texto puro importar, a lista precisa de `\n` proprio.
- Fonte do HTML: `app/conecta-email3.html`, com marcadores de INICIO/FIM do que vai em
  `fila_envio.corpo`. Campanha: `nitronconecta_ultima`.

## O FLUXO NOVO: do lead ao pedido no FORÇA DE VENDAS (17–18/11) — substitui a página de pedido

Ordem do gestor em 17/11: *"o cliente vem da campanha, manda os dados da LP para o força e lá ele
vai fazer tudo"* e, no fim do dia, *"a partir de agora a nina tem que fazer o fluxo que falamos
hoje, apenas isso, o que tinha mudamos tudo a partir de hoje"*. **Este é o caminho único.**

```
META / Google ──► LANDING (campanhas.nitron.com.br) ──┐
              └─► Nina (Zaptos) ─────────────────────┤  CNPJ + CEP + E-MAIL numa frase só
                                                      ▼
                      `forca-cadastro` → POST vendas.nitron.com.br/api/crm/orcamento
                                                      ▼
                      PEDIDO DE VERDADE no ERP (nº + link, validade 7 dias)
                                                      ▼
                      link entregue por Zaptos pela instância da NINA
                                                      ▼
                      45 min sem resposta → `forca-cutucar` pergunta o que houve
```

### O que mudou em cada peça

| peça | o que faz hoje |
|---|---|
| `link_pedido` (ferramenta da Nina) | **não devolve mais URL.** Marca `copiloto_lead.forca_pedir_em` e manda a Nina dizer que o acesso está sendo preparado |
| `forca-cadastro` | abre o pedido, acha o e-mail, **entrega o link por Zaptos** |
| `forca-cutucar` | pergunta 45 min depois, só a quem não respondeu |
| `camp-pipeline` | move o card no pipeline **Leads das Campanhas** |

**Voltar atrás é UPDATE, sem deploy:** `copiloto_config.link_pagina_antiga='sim'` faz o
`link_pedido` voltar a montar a URL da página de hoje.

### A API de pedidos, e o que ela cobra

`POST /api/crm/auth` (token 60 min) → `POST /api/crm/orcamento` → `GET /api/crm/orcamento/{protocolo}`.

- **O POST responde 202 NOS DOIS CASOS** (`processando` e `pronto`): quem manda é o campo `status`,
  **nunca o código HTTP**. Ler o HTTP faz "processando" parecer conclusão.
- **Cada GET EMPURRA o processamento do outro lado.** É por isso que a varredura existe: ela volta e
  termina o que ficou pela metade. Uma chamada inline tem uma janela só e desiste.
- **Grave o `protocolo` ANTES de qualquer outra coisa.** Sem ele o trabalho já feito do lado deles
  fica órfão e não há como terminar depois.
- `verify_jwt` continua **true** aqui — quem chama é cron com chave de serviço, não o lojista.

### As três proteções da API, e por que NÃO são perda

`CLIENTE_COM_REPRESENTANTE`, `CLIENTE_CLUBE` e `CADASTRO_RECUSADO`. Nos quatro testes com cliente
antigo, **4 de 4** caíram nas duas primeiras, em 0,8 a 2,9 s, sem abrir pedido. **A página de hoje
não tem nenhuma trava dessas** — 5 clientes com representante já receberam link de compra direta por
ela. Jogar esses casos em "perdido" no funil esconderia que a trava funciona; por isso eles têm
etapa própria.

- **A regra do Clube é a CODTAB do cadastro, não o contrato.** Tabelas 153 (CLUBE NITRON VAREJO 8%),
  155 (ATACADO 6%) e 159 (RED 153). **544 clientes PJ ativos estão em tabela de Clube e a nossa base
  só conhece 108 contratos** — cinco vezes menos. Isso afeta toda campanha que usa `clube_vig_dias`.
  Medido em `AD_VW_COM_CADCLIENTES`. Eu errei duas vezes aqui: previ que a LOJAS PRADO abriria pedido
  (voltou `CLIENTE_CLUBE`) e depois expliquei por "o contrato está na matriz" — a BSC VARIEDADES
  desmentiu. **A CODTAB é que manda.**

### `ERRO_ERP: Insc. Estadual, deve ser informada` — 4 leads travados, e NÃO temos campo para isso

Quatro cadastros pararam aí em 09–15/11, todos MEI/firma individual ("64.738.629 ROSELI VERGANI
RITTER"). O corpo que a API aceita é `cnpj, contato, email, whatsapp` (+ `entrega`) — **não há onde
mandar a IE nem "ISENTO"**. Enquanto não houver, esses leads não viram pedido. Pendente com o time
da `vendas.nitron.com.br`.

### O lead barrado na Inscrição Estadual recebe resposta (`forca-avisar`, 18/11)

Ordem do gestor: *"quando acontecer de barrar na Inscrição Estadual tem que mandar para o lead que
não consegue continuar com o pedido"*. Antes disso ele ficava em **silêncio**: a varredura passava a
pulá-lo e a Nina seguia dizendo "já estou preparando o seu acesso" a cada chamada do `link_pedido`.

- **O texto é escrito em CÓDIGO.** Ele diz "não consigo seguir com o pedido" — motivo improvisado ou
  prazo inventado ali é o erro de 16/09.
- **Ele PERGUNTA em vez de acusar.** Dos quatro primeiros barrados, **três eram empresa de serviço**
  (contabilidade 6920-6/01, consultoria 7020-4/00, apoio administrativo 8219-9/99) e **um era
  lojista de verdade** (comércio varejista, 4789-0/05). Empresa de serviço não tem IE porque não
  comercializa mercadoria — ali o ERP está certo. A mesma frase serve aos dois sem mentir.
- **SÓ CLIENTE NOVO**, dito pelo gestor na mesma conversa: *"não é para fazer teste nem disparo
  desse novo link para esses clientes que já vieram"*. Duas travas: a janela de 36h **e** um corte
  fixo por data (`forca_aviso_desde`, 18/11 18h09). A janela anda com o relógio; o corte é linha no
  chão, e nem o `?lead=` fura. Alargar para trás é UPDATE, e é decisão do gestor.
- **Função própria, não um bloco na `forca-cadastro`**: aquela roda de 5 em 5 min abrindo pedido de
  verdade no ERP, e 38 KB de transcrição por cima dela para acrescentar uma mensagem é risco sem
  motivo. Cron `forca-avisar-20min` (jobid 261), 9h–20h de SP, sem domingo.
- **Quando ele responder com a IE, a Nina abre tarefa** (lição 445): ela repete o número para ele
  conferir, chama `passar_comercial` com o dado no resumo — porque quem refaz o cadastro é uma
  pessoa e o número não pode morrer na conversa — e **não promete hora**.
- **A API não tem campo de Inscrição Estadual.** O corpo aceito é `cnpj, contato, email, whatsapp`
  (+ `entrega`). Enquanto não houver, o lojista legítimo barrado depende de alguém refazer o
  cadastro à mão. Pendente com o time da `vendas.nitron.com.br`.

### O e-mail: era o pedágio do fluxo, e agora tem TRÊS fontes

A API exige e-mail — *"não pode ser opcional, até para cadastrar no CRM"* (gestor, 17/11). Medido:
dos leads da Nina, **268 tinham CNPJ, 75 tinham CEP e ZERO tinham e-mail**; no CRM, **5 contatos de
anúncio em 100**. Sem procurar o dado, a maioria do fluxo parava.

Hoje ele é procurado em: a linha do lead → o contato do CRM → **a conversa** (`emailDaConversa`, só
mensagem `inbound`), e o que for achado é gravado **nos dois** (`copiloto_lead.email` e o contato do
CRM). `email_origem` guarda de onde veio.

**O `copiloto-lead` já EXTRAÍA o e-mail da assinatura da landing do Google e JOGAVA FORA** — a
`acelera()` montava `acl.email` e só `acl.cnpj` e `acl.nome` eram consumidos. Corrigido em 18/11 com
`emailDoTexto()`, ao lado do `cepDoTexto()` e do `cnpjDoTexto()`. Domínio nosso nunca conta como
e-mail de cliente: senão o cadastro nasceria no nosso próprio endereço.

### O custo de pedir mais um dado é conhecido — e a cura é a FRASE ÚNICA

Link em **49%** dos leads sem trava, **40%** com CNPJ+endereço, **22%** com o CEP junto. O que fez o
Cassio (lead 617) ir embora **não foi a quantidade de dados, foi a VOLTA** — ele entregou quatro e
ainda ouviu outra pergunta. Por isso os três vão numa frase só (lição 441).

### O texto do link é escrito em CÓDIGO, não pelo modelo

`textoDoLink()` carrega pedido mínimo, os 10% acima de R$ 5.000 e a validade. É a mesma lição de
16/09 e de 23/10: número na boca da IA sem conta atrás vira promessa que ninguém cumpre. A Nina
**não repete número nenhum** depois (lição 442).

### Os 5% do PIX: promessa com data, e SEM tela que a cumpra

| chave | valor | para quê |
|---|---|---|
| `pix_desconto_ativo` | `nao` | **nasce desligada** |
| `pix_desconto_pct` | `5` | o percentual |
| `pix_desconto_ate` | `2026-11-21` | a frase some sozinha passada a data |
| `pix_desconto_min` | `5000` | o pedido, já com os 10%, tem de passar disso |

Conferido na página do pedido 1711837: **os 5% não existem na tela**; o −10% aparece por item. O PIX
com desconto é gerado **à mão**. Ligar a chave cria obrigação manual que hoje ninguém é avisado de
cumprir — por isso ela está `nao`, e ligar é decisão do gestor. Quando ligada, cada promessa fica
carimbada em `copiloto_lead.forca_pix_em`, para quem receber o pedido saber que ela foi feita.

### As travas do envio do link, e o motivo medido de cada uma

- **`forca_link_enviar`** nasceu `nao` e foi **ligada em 18/11**, depois de a prévia mostrar que
  nada entrava na janela — ou seja, ligar não disparou nada para ninguém, só abriu o caminho para
  os leads novos. Desligar é UPDATE.
- **`forca_link_janela_h` (36h)** conta do **maior entre `criado` e `forca_pedir_em`** — um lead de
  semanas atrás que a Nina acabou de atender **é** o fluxo novo e não pode ser calado pela janela.
  Sem a janela, a primeira rodada mandaria mensagem para **21 leads parados há até uma semana de uma
  vez só**: isso não é o fluxo novo, é disparo frio.
- **`forca_link_em` é gravado ANTES do envio** — lição do `toques` (02/10) e do `reativa_em` (03/11).
  O erro vai para `forca_link_erro`.
- **`forca-cutucar` nasceu desligada e sem cron** (a regra de 16/09: uma linha de configuração não
  pode ser a única coisa entre o silêncio e um disparo). Em 18/11 as DUAS foram ligadas:
  `forca_cutuca_ativo='sim'` e o cron `forca-cutucar-15min` (jobid 260, `*/15 12-22 * * 1-6`).
  A audiência dela é fechada por construção — só quem recebeu o link do Força nas últimas 48h e
  não respondeu — e o teto é **uma** mensagem por lead.
- **A cutucada NÃO afirma que ele não pediu.** Não dá para saber: o sinal seria o `AD_STATUFORCA` do
  Sankhya (`ELAB_CLIENTE` = montando; qualquer outro = enviou), e **edge function não alcança o
  Sankhya**. Então ela só toca em quem **não respondeu nada** depois do link, e pergunta se conseguiu
  abrir — pergunta que continua verdadeira mesmo se ele já tiver enviado o pedido.

### Pipeline **Leads das Campanhas** (`Ddc2boEemLbeixx6xmIA`)

Criado pelo gestor em 17/11; 29 cards migrados do "Novos Clientes". **Só existe etapa que algum
sinal move sozinho** — etapa que depende de alguém arrastar card morre em duas semanas.

| etapa | chave em `copiloto_config` | o que move |
|---|---|---|
| Lead Novo | `camp_etapa_lead_novo` | a linha existe |
| Dados completos | `camp_etapa_dados` | CNPJ (14) + e-mail |
| Pedido aberto no Força | `camp_etapa_pedido_aberto` | `forca_pedido` |
| Link entregue | `camp_etapa_link` | `forca_link_em` |
| Representante ou Clube | `camp_etapa_rep_clube` | `forca_erro` com as duas recusas |
| Montando / Enviado / Faturado | `camp_etapa_montando/enviado/faturado` | **ainda sem sinal** — dependem do `AD_STATUFORCA` |

### GHL: três armadilhas medidas em 17/11

- **`/opportunities/search` é snake_case: `location_id` e `contact_id`.** A própria API diz, em 422:
  *"property locationId should not exist / location_id must be a string"*. **Não se guie pelo
  `meta.nextPageUrl`** que ela devolve — ele vem com `locationId=` e é **pista falsa**. Foi por ele
  que eu troquei o certo pelo errado.
- **`sd?.opportunities || []` transforma erro em fato.** Com o parâmetro errado a busca voltava lista
  vazia, a função concluía "este contato não tem card" e criaria **29 duplicatas**. Só a prévia
  impediu. **Quando uma busca volta vazia e isso não bate com o que se sabe do sistema, o próximo
  passo é MOSTRAR O HTTP, não trocar um palpite por outro.**
- **`/opportunities/upsert` casa por (pipeline, contato)** — chamar com pipeline novo cria card novo
  e deixa o antigo órfão. Para MOVER: `PUT /opportunities/{id}` com `pipelineId` + `pipelineStageId`.
  Para abandonar: `PUT /opportunities/{id}/status` com `{status:"abandoned"}`.

### Publicar o `copiloto-lead`: não existe CLI aqui, e o arquivo tem 97 KB

Não há `supabase` CLI nesta sessão — a única porta é o `deploy_edge_function`, que exige mandar o
arquivo **inteiro** numa chamada. Por isso: **feche o cron (`copiloto-lead-5min`, jobid 147) antes
de publicar e reabra depois**, e **confira o md5 do publicado contra o do repositório** logo em
seguida (`get_edge_function` devolve o conteúdo em arquivo quando é grande). Sem a janela fechada,
um erro de transcrição fica no ar atendendo lead até alguém notar — e não há rollback barato.

**Em 18/11 o publicado era a v31 (90.646 bytes) e o repositório tinha 92.471: duas correções de
06/11 nunca tinham subido** — a precedência do CNPJ (o que a pessoa digitou vence o `CF_CNPJ` velho
do CRM) e a soltura do `ultima_msg_id` quando o envio é recusado por motivo técnico. **Confira
sempre antes de publicar**: o que está no ar pode ser mais velho do que o repositório.

### A Nina fala de MIX, nao de "acesso" (18/11)

Ordem do gestor: *"nessa parte, ja estou preparando seu acesso, mude o contexto e fale que ja esta
preparando o mix do cliente e vem com a resposta num instante."* O lojista nao quer saber do nosso
processo — ele quer saber que a lista de produtos DA LOJA DELE esta sendo montada.

Mora em **quatro lugares, e os quatro mudaram juntos** (e o mesmo cuidado dos R$ 3.500 e dos 10%):
a licao **442** (banco, entra sem deploy), a descricao da ferramenta `link_pedido`, o `o_que_fazer`
que ela devolve e as duas linhas de prompt do `copiloto-lead` (a do fluxo e a do toque de
seguimento). Texto da ferramenta e licao discordando e o modelo escolhendo um dos dois.

### O gestor e avisado quando um lead trava na Inscricao Estadual (18/11)

Ordem dele: *"alem de avisar o cliente o que planejou ai de resposta, voce pode me avisar tambem
quando esse lead travar."* O aviso interno vive na propria `forca-avisar`, com chave propria
(`forca_aviso_gestor`, nasce `sim`) e marca propria (`copiloto_lead.forca_aviso_gestor_em`, gravada
ANTES do envio). Vai para quem tem `avisar=true` em `copiloto_responsaveis`, deduplicado por
telefone, com o **CNPJ em linha propria** como toda comunicacao interna daqui.

- **E independente do aviso ao lojista.** Se `forca_aviso_ativo` for desligada, ou se o lead cair
  fora da janela de 36h, o aviso interno sai do mesmo jeito: saber que um lead travou nao tem prazo
  de validade. A mensagem **diz** se o lojista ja foi respondido ou se esta em silencio — e a
  primeira pergunta de quem recebe.
- **O que ele NAO fura e o corte fixo `forca_aviso_desde`** (18/11 18h09). Os quatro que ja estavam
  barrados antes da regra nascer foram reportados a mao e nao viram disparo retroativo. Conferido na
  previa: `barrados_na_ie: 4`, `a_avisar: 0` nas duas filas.

### Os 22 orcamentos de 17/11: EU NAO CONSIGO APAGAR, e so UM virou pedido

Pedido do gestor em 18/11 ("apague todos que fizeram"). **Nao da, por nenhuma das duas portas:** o
MCP do Sankhya e somente leitura ("Comandos de escrita/DDL sao bloqueados") e a API do Forca so tem
`auth`, `POST orcamento` e `GET orcamento/{protocolo}` — nao ha endpoint de cancelar.

Conferido em `AD_VW_COM_PEDIDOS`: dos 22 numeros, **so o 1711837 existe como pedido de venda**
(COSTA & SILVA, codparc 230368, vendedor 67 AUTO ATEND., PENDENTE, 56 itens, R$ 10.071,44). Os
outros 21 nao aparecem na view, o que bate com orcamento ainda em elaboracao do lado do Forca — mas
**isso nao da para confirmar daqui**: `AD_STATUFORCA` nao esta em view liberada.

**Nenhum deles e CNPJ inventado** — sao leads reais da landing do Google. O que foi teste foi a
RODADA, nao o cliente. E **ninguem recebeu link** (`forca_link_em` vazio nos 22). A lista com
numero, CNPJ e loja esta em `docs/forca-pedidos-abertos-17-11.md`. Depois de cancelados, limpar
`forca_pedido`/`forca_protocolo` na `copiloto_lead`, senao a varredura segue achando que aqueles
leads ja tem pedido aberto.

### Publicar o `copiloto-lead` sem CLI: duas armadilhas medidas em 18/11

1. **O `\uXXXX` que eu escrevo no deploy chega como o CARACTERE, nao como a sequencia.** O
   `norm()` e o `semAcento()` usam `/[\u0300-\u036f]/` — combinantes literais no fonte. Trocar por
   escapes para transcrever com seguranca funcionou do meu lado e **a ferramenta de deploy desfez a
   troca**: o publicado voltou a ter os caracteres literais. Nao e defeito (o resultado e o mesmo
   regex), mas explica md5 diferente sem nenhum erro de transcricao.
2. **`\"` dentro de string Python vira `"` — e quebra a string do TypeScript.** Editando a
   descricao da `link_pedido` por script, `Fale de MIX, nao de \"acesso\"` virou `nao de "acesso"`
   DENTRO de uma string de aspas duplas: TypeScript invalido. O **repositorio** ficou quebrado e o
   publicado ficou certo, porque no JSON do deploy o escape sobreviveu. So a comparacao byte a byte
   apareceu com isso. Depois do deploy, **alinhe o fonte ao publicado**, nao o contrario.

O ritual continua o mesmo e nao se pula nenhum passo: fechar o cron 147
(`select cron.alter_job(147, active := false);` — `update cron.job` da `permission denied`),
publicar, comparar md5 do `get_edge_function` com o do arquivo, rodar `?dry=1&limite=1` pelo
`pg_net` para ver se a funcao sobe, e so entao reabrir o cron. Em 18/11 o publicado virou a **v33**
(98.161 bytes, md5 `967a027b1b555f7c5f7467e4865636d9`).

### O estado em que isto ficou (18/11)

| cron | jobid | quando | o que faz |
|---|---|---|---|
| `copiloto-lead-5min` | 147 | `*/5 0,9-23 * * *` | a Nina atende e dá o toque de seguimento |
| `forca-cadastro-5min` | 258 | `*/5 * * * *` | abre o pedido no Força e **entrega o link** |
| `camp-pipeline-hora` | 259 | `17 * * * *` | move os cards |
| `forca-cutucar-15min` | 260 | `*/15 12-22 * * 1-6` | a cutucada de 45 min |
| `forca-avisar-20min` | 261 | `*/20 12-22 * * 1-6` | responde a quem barrou na Inscrição Estadual |

Chaves ligadas: `forca_ativo`, `forca_link_enviar`, `forca_cutuca_ativo`, `link_exige_email`,
`forca_aviso_gestor`.
Chaves desligadas de propósito: `pix_desconto_ativo` (`nao`), `link_pagina_antiga` (`nao`).
Lições novas no prompt (entram sem deploy): **441** (os três dados numa frase só), **442** (a Nina
não monta mais o link), **443** (cliente da casa não recebe acesso, e isso não é erro), **444** (ela
não oferece desconto por PIX — isso é falado à mão, quando faz parte da estratégia) e **445** (o que
fazer quando o lojista mandar a Inscrição Estadual).

## Landing "Nitron Direto" (campanhas.nitron.com.br) — o lead ja chega com CNPJ e CEP (05/11)

- **A LP mora no Replit** (app "Nitron Campaign Landing", publicada em `campanhas.nitron.com.br`) e
  pede num formulario so: nome e sobrenome, e-mail, WhatsApp, **CNPJ com digito verificador
  conferido**, **CEP** e o **ramo em R01..R10** — os mesmos codigos daqui. Quem a montou usou a
  nossa penetracao real por ramo.
- **Ate 05/11 o cadastro MORRIA no Postgres do Replit.** Nao criava contato no CRM, nao avisava
  ninguem: o lojista recebia um numero de protocolo e ficava esperando um contato que ninguem
  sabia que tinha de fazer.
- **A ponte e a `lp-lead`** (`verify_jwt: false`, header `x-lp-token` contra o segredo `LP_TOKEN`,
  que existe nos DOIS lados — Supabase e Replit). Ela confere tudo de novo no servidor, roda as
  duas cadeias em paralelo (CNPJ → BrasilAPI → CNAE → `cnae_ramo` → R01..R10, e CEP → ViaCEP →
  COD_IBGE → `pedido_frete_cidade`), acha ou cria o contato pelo `lookup` do `campanhas-enviar`,
  marca tag e `source`, e grava a linha de `copiloto_lead` ja preenchida.
- **O gancho que faz a Nina atender e a propria linha de `copiloto_lead`.** O `copiloto-lead` pula
  quem nao tem tag, nao tem `source` e cuja mensagem nao parece abertura — mas **nao pula quem ja
  tem linha**. Criar a linha na ponte evita publicar a funcao de lead, que esta atendendo gente.
- **A ponte NAO manda mensagem**, de proposito: quem fala e a Nina, quando o lojista escrever.
  Assim um POST forjado nao vira Zaptos para um terceiro. E **nao define dono do contato** —
  contato de lead sem dono recebe Zaptos normalmente.
- **O texto do WhatsApp mora na `lp-lead`**, nao na LP: a pagina so redireciona para a URL que a
  funcao devolve. Mudar a mensagem nao exige mexer no Replit.
- **O `jaSei` do `copiloto-lead` NAO LISTA O CEP** — ele escreve "CNPJ ja informado" e
  "praca: Cidade/UF", mas nunca o CEP com todas as letras. Com isso a Nina tem o dado salvo e
  ainda assim pode pedir de novo, que e exatamente o que fez o Cassio ir embora. Tapado em 05/11
  pelas licoes **402 e 403** (entram no prompt sem deploy). **O conserto de verdade e uma linha no
  `jaSei`** (`leadRow.cep && "CEP ja informado"`), e vale para TODO lead, nao so os da landing —
  mas mexe em funcao que esta atendendo, entao e decisao do gestor.
- **A LP valida o link de WhatsApp antes de usar** (so aceita `wa.me` / `whatsapp.com` em https).
  Se a ponte fosse comprometida, nao daria para redirecionar o lojista para outro lugar.
- **A PONTE ESTA NO AR E FUNCIONANDO, desde 05/11** — e para chegar la foram DUAS publicacoes e
  dois defeitos. Vale guardar como se conferiu, porque nada disso aparece sem cadastro real.
  **1) O site no ar nao era o codigo novo.** Com o `LP_TOKEN` ja certo nos dois lados, um cadastro
  de teste voltou **201 sem `whatsappUrl`** e nenhuma linha em `copiloto_lead`: o servidor
  publicado nao tinha o `forwardLeadToNitron`. Enquanto nao se republica, lead da LP morre no
  Postgres do Replit. **Como saber qual build esta no ar sem criar lead:** a rota tem DUAS
  mensagens de 400 — a do schema ("Confira os campos obrigatorios") e a da checagem seguinte
  ("Informe nome e sobrenome, um CNPJ valido"). Um POST com CNPJ de digito errado e sem
  `ramo_codigo` diz qual das duas responde.
  **2) O lookup do CRM era recusado ANTES de procurar o contato.** O `campanhas-enviar` exige
  `instancia` para canal WhatsApp e recusa (`sem_instancia`) antes de qualquer busca — e a ponte
  chamava sem ela. Resultado: lead gravado inteiro (CNPJ, CEP, cidade, CNAE, cesta) e
  **`contact_id` vazio** — ou seja, **sem contato no CRM e portanto SEM TAG**, que era justamente o
  que o gestor tinha pedido. A recusa vinha sendo engolida por um `catch`. Hoje a ponte manda
  `instancia: "Nina"` e grava o motivo no resumo do lead quando o CRM diz nao.
  **Efeito colateral aceito e desejado:** com a instancia no lookup, o contato NOVO nasce com a
  Nina como `assignedTo`. O numero de saida E o dono, entao dono indefinido seria numero de saida
  indefinido. **Contato que ja existe nao tem o dono mexido** (conferido).
  **3) Lead sem contato virava linha DUPLICADA no cadastro seguinte.** O upsert procurava so por
  `contact_id`; quem tivesse nascido sem contato nao era encontrado e virava linha nova com o mesmo
  telefone. Hoje procura por `contact_id` e depois por `fone`.
  **Conferido no fim, com dois cadastros seguidos pelo site:** contato criado do zero com as tags
  `lead` e `campanha-lp-direto`, dono a Nina, `source` gravado, uma unica linha de lead com cidade,
  UF, CNAE 8550301 e cesta R01 — e o segundo cadastro **nao** duplicou.
- **A CESTA GERAL EXISTE DESDE 05/11 — e ate aqui a pagina errava CALADA quando nao tinha cesta.**
  O `pickSeg()` escolhia a cesta pelo pedaco antes do `~` no link e, quando esse pedaco nao era uma
  cesta conhecida, caia em `segIds[0]` — que e o **Sudeste-R01**, a cesta de Casa de Utilidades do
  Sudeste. Uma farmacia no Para via exatamente ela. E nao e caso raro: o CNAE pode nao cair em
  R01..R10, e ha combinacao regiao x ramo que **nao existe** (o Norte nao tem R03, R07, R08, R09
  nem R10; o Centro-Oeste nao tem R08 nem R09). Hoje existem seis cestas novas — `Geral` e
  `Geral-<Regiao>` para as cinco regioes — e o fallback aponta para `Geral`.
  **Como ela e montada:** pela mesma regua das outras, penetracao real na base de clientes. Para
  cada regiao, a penetracao de cada produto e a media ponderada das cestas de ramo daquela regiao,
  com peso igual ao numero de clientes de cada ramo; produto fora da cesta de um ramo conta 0 ali.
  Preco, descricao, embalagem e foto saem do CATALOGO da propria pagina — **a cesta geral nao
  inventa numero nenhum**, e por isso o `~F<perc>` continua valendo nela igual. Subtotais medidos:
  Sudeste 8.282,63 · Sul 9.116,80 · Centro-Oeste 8.835,10 · Nordeste 11.720,53 · Norte 15.673,15 ·
  Geral 8.237,45. Conferido no navegador: `#Geral-Sudeste` da R$ 7.454,37 e `#Geral-Sudeste~F8.9`
  da R$ 8.117,05 (fator 1,0889, arredondando item a item), e `#Farmacia-R99~F8.9` cai em `Geral`.
  **Publicar e a funcao `pedido-publicar`**, chamada por SQL com a chave do cofre
  (`vault.decrypted_secrets`): ela LE a pagina publicada, recalcula as cestas gerais a partir das de
  ramo que estao la dentro, aplica os dois patches de codigo e regrava. E idempotente, nao exige
  chave no chat (o gestor proibiu) e nao sobrescreve a pagina com uma copia local — o que tambem
  protege do caso de duas sessoes publicarem uma por cima da outra.
  **O que falta:** o `link_pedido` do `copiloto-lead` ainda tem `if (!/^R\d{2}$/.test(ramo)) ramo =
  "R01"` e uma cadeia de fallback que termina em `Sudeste-R01` rotulada "cesta geral" — mentira,
  agora que a geral existe. Apontar para `Geral-<Regiao>` e `Geral` **exige publicar o
  `copiloto-lead`**, que esta atendendo gente.
- **O LEAD DA LANDING CAI NO FUNIL, e a tag inteligente diz o que ele e** (`lp-lead` v6, 05/11,
  ordem do gestor). Pipeline **Novos Clientes** (`DPcneonoDqReGwLhnwan`), etapa **Novo Lead**
  (`b7df7683-...`), ids em `copiloto_config` (`lp_pipeline_id`, `lp_stage_id`) — sem eles a
  oportunidade NAO e criada e o motivo vai para o resumo do lead; chutar um pipeline seria pior.
  E **upsert**, nao create: casa por (pipeline, contato), entao quem preencher o formulario duas
  vezes nao vira dois cards. Alem da tag fixa `campanha-lp-direto` (que diz DE ONDE ele veio), vao
  as tags **inteligentes** (que dizem O QUE ELE E): `lp-ramo-<R0x>` do CNAE e `lp-uf-<UF>` do CEP.
  O molde mora em `copiloto_config.lp_tags_inteligentes`. **Tag com buraco nao vai** (`lp-uf-`
  sozinho) — tag, no GHL, ninguem apaga depois. O GHL grava tudo em minusculas.
- **A PONTE RESPONDE PRIMEIRO E ENRIQUECE DEPOIS — e isso custou uma regressao para aprender.**
  O servidor da LP desiste em **8 segundos** e, sem resposta, devolve o protocolo **sem o link do
  WhatsApp**: o lojista termina o cadastro e nao e levado para a conversa, que e o passo que
  converte. Quando a ponte passou a abrir tambem a oportunidade, a soma (BrasilAPI ate 9s + ViaCEP
  + lookup no GHL + tags + PUT + upsert) estourou o limite — medido: o cadastro completou no
  servidor e mesmo assim voltou sem link. Hoje a ordem e: grava a linha do lead com o essencial do
  formulario, resolve a praca com teto de 3s, **responde**, e roda CNAE + CRM + tags + funil em
  `EdgeRuntime.waitUntil`. Medido depois: **3,3s** com link. `?sync=1` espera o enriquecimento e
  devolve o resultado — e assim que se confere a ponte inteira sem depender da tela da LP.
  **Efeito colateral a conhecer:** sem CEP resolvido, `cidade`/`uf` caem no endereco do CNPJ na
  Receita, que pode ser outra praca (num teste, CEP do Acre e cidade gravada no RS). O preco nao
  erra por isso — o frete e calculado do `cep` —, mas o repasse pode. Falta avisar isso no resumo.
- **LEAD QUE PASSA DE 48h SEM RESPOSTA CAI NUM BURACO ENTRE AS DUAS FUNCOES — e nada o tira de la.**
  Medido em 06/11. O `copiloto-lead` so olha conversa cuja ultima mensagem tem entre
  `lead_espera_min` (2 min) e **`lead_ate_horas` (48h)** — e o `naJanela()` da linha 996 corta
  ANTES de qualquer outra coisa. A `nina-reativa` pula de proposito quem tem a ultima mensagem
  **inbound** (linha 219: *"a ultima mensagem e DELE — o copiloto-lead e que tem de responder"*).
  As duas regras estao certas uma a uma: a janela evita a Nina acordar conversa velha, e a
  reativacao nao deve atropelar quem escreveu. **Juntas, elas deixam um vao:** quem escreve e nao e
  respondido em 48h nunca mais e olhado por nenhuma das duas.
  **Nao e caso raro: 35 conversas na instancia da Nina**, lidas 600 das 852 da location (15/09 a
  06/11), com a ultima palavra do cliente e mais de 48h — 10 sao lead dizendo *"Olá! Posso ter mais
  informações sobre isso?"* e esperando de 5 a 41 dias; 8 sao de **recrutamento de representante**
  que responderam e levaram silencio (*"Satisfação conhecê-la"*, *"Forte abraço e vamos nos
  falando!"*); e ~14 sao `[Undecryptable]` de meados de setembro, que e outro defeito.
  **Trocar o dono do contato NAO basta** — foi o que eu errei ao destravar o Vinicius Sorgi (612) e
  a Angelica Tereza (578) achando que a Nina responderia na rodada seguinte. O dono resolve a
  RECUSA do envio; a janela de 48h resolve se ela sequer olha. Sao travas independentes.
  **Alargar `lead_ate_horas` nao e conserto** — varreria todas as conversas velhas de uma vez, que e
  exatamente a licao de 16/09. O conserto e uma passada propria, com lote e lista conferida.
- **"O contato e da Mara" quase nunca quer dizer que a Mara assumiu a conversa.** O usuario
  `WlHZT90d36qnnXFbKzbl` e a caixa COMPARTILHADA, e e o mesmo que assina todo o fluxo de SDR da
  **Isadora** de 2025 — por isso herdou centenas de contatos de anuncio daquela epoca. Num dia
  normal ela tem conversa respondida por Mara, Bianca, Camyla, Marcos, Julie e Logistica. Entao
  `dono_divergente` apontando "Mara" pode ser humano de verdade (o Luiz Carlos 547, que ela atendeu
  a mao em 26/10) ou ninguem (o Vinicius 612 e a Angelica 578, cuja conversa inteira e robo de
  2025). **Antes de decidir puxar, leia a conversa** — a coluna do dono nao distingue os dois.
- **ENVIO RECUSADO DEIXA A NINA ACHANDO QUE RESPONDEU — e ela nunca mais volta naquele lead.**
  Descoberto em 06/11, no Getulio (lead 648). A trava e a linha 625 do `copiloto-lead`:
  `if (leadRow?.ultima_msg_id === ultima.id) return pular "ja respondi esta mensagem"`. O
  `ultima_msg_id` e carimbado quando ela MONTA a resposta, nao quando o envio e confirmado — entao
  uma recusa do `campanhas-enviar` (dono divergente, instancia caida, fixo) a trava **para sempre**
  naquela mensagem. Ele escreveu as 07h29, o envio foi recusado as 07h35, e ele ficou 4 horas sem
  resposta enquanto o cron rodava a cada 5 min dizendo "ja respondi".
  **E a mesma doenca do `toques` de 02/10 e do `reativa_em`:** contador escrito antes do envio
  confirmado mente. Aqui e pior, porque nao ha teto — e silencio permanente.
  **Destravar a mao:** `update copiloto_lead set ultima_msg_id = null where id = <id>` e rodar o
  `copiloto-lead`.
  **MAS O CONSERTO OBVIO ESTA ERRADO, e so a medicao mostrou.** "Limpar o carimbo em toda recusa"
  faz a Nina voltar a tentar de 2 em 2 horas (`lead_erro_espera_min`) tambem quando a recusa e
  `dono_divergente` — e ali a recusa esta CERTA: significa que alguem do time assumiu a conversa.
  Medido em 06/11: dos **10 leads** com o carimbo preso, **7 eram exatamente isso** (Mara 3,
  Monica 2, Valeria 1, Camyla 1), parados **6,5 dias em media**. Os outros 3 eram tecnicos (bind
  nao aceito, troca de instancia nao confirmada, instancia `ghl-nativo` fora do cadastro) e foram
  destravados a mao. O conserto no fonte limpa o carimbo **so quando `!env.dono_divergente`**.
  **E o que falta para os 7 nao e reenvio, e AVISO:** sao leads esperando uma pessoa, e nada
  avisa ninguem de que eles estao la. Decisao do gestor — pulled para a Nina so faz sentido quando
  o dono e instancia de assistente (Mara/Camyla) e ninguem falou de verdade; tirar da Monica ou da
  Valeria seria tirar o lead de quem recebeu o repasse de proposito.
- **O CNPJ VELHO DO CRM VENCE O QUE O LOJISTA ACABOU DE DIGITAR.** Linha 663 do `copiloto-lead`:
  `const cnpjForm = crm.cnpj || acl?.cnpj || cnpjDito || ""`. O campo `CF_CNPJ` do contato tem
  precedencia sobre o que veio da landing. No Getulio, contato de out/2025, o CRM guardava
  `612421018/0004-85` (15 digitos, invalido) e isso sobrescreveu o `61242108000185` correto que ele
  digitou no formulario. Afeta todo lead que ja tenha ficha antiga no CRM — 1 em 4 ate agora.
  Corrigido a mao nos dois lugares (tabela e campo do CRM). **Inverter a precedencia exige publicar
  o `copiloto-lead`** — autorizado pelo gestor em 06/11 ("se for possivel subscrever com o CNPJ
  novo, pode seguir assim"), ainda nao feito.
- **A MASCARA DE TELEFONE DA LP CORTA O FIM DE QUEM DIGITA O 55.** `maskPhone` guarda os 11
  primeiros digitos, entao `5531980100473` vira `55319801004` — numero que nao existe. Pegou **2
  dos 4** primeiros cadastros (`55319801004` e `55119929251`). Estrago medido: o Rogerio virou
  DOIS leads e DOIS contatos (a ponte gravou o numero torto; quando ele escreveu do numero real o
  sistema nao reconheceu e abriu outro registro), e **a Nina pediu de novo o CNPJ e o CEP que ele ja
  tinha digitado** — exatamente o que a ponte existe para evitar. Conserto mandado ao Replit em
  06/11: tirar o 55 do inicio **so quando ha mais de 11 digitos**. O DDD 55 existe (Santa Maria/RS),
  entao um numero de 11 digitos comecando com 55 e legitimo e nao pode ser tocado.
- **LEAD PERDIDO SE RESGATA A MAO, e o caminho e este** (Doralice, 06/11). Quem se cadastrou antes
  de a ponte existir nao tem contato, nem lead, nem aviso — fica so no Postgres do Replit. Para
  trazer: `campanhas-enviar` em modo `lookup` com `instancia: Nina` (cria o contato ja com a Nina
  como dona), `POST /contacts/{id}/tags` com as tags fixas e as inteligentes, `POST
  /opportunities/upsert` no pipeline Novos Clientes, e a linha de `copiloto_lead` com CNPJ, CEP,
  cidade/UF e `cnae_em` carimbado. **CNPJ que a Receita nao conhece (404) nao impede nada**: a
  cesta cai no ramo que a pessoa marcou no formulario, e o `cnae_em` fica preenchido para a Nina
  nao ficar perguntando de novo.
- **TESTE DA PONTE: nao use numero obvio, e confira ANTES se ele existe no CRM.** Usei
  `11999999999` e ele **casou com um contato que ja existia** ("Teste Turno" / "Loja Teste", mas
  carregando dados reais do codparc 9214, E PIANHO - CURITIBA). O cadastro de teste gravou nele as
  tags `lead` e `campanha-lp-direto` (desfeitas), o `source` e o `email`. **O `source` nao se
  desfaz: o GHL ignora string vazia no PUT**, entao ele ficou com `teste-ponte-claude` — e `source`
  preenchido e sinal de lead para o `copiloto-lead`. O jeito certo e o que funcionou depois:
  `lookup-contact` por telefone primeiro, usar so numero que devolve lista vazia, e **apagar o
  contato** (`delete-contact`) junto com a linha de lead no fim.
- **A LP valida o link de WhatsApp antes de usar** (so aceita `wa.me` / `whatsapp.com` em https).
  Se a ponte fosse comprometida, nao daria para redirecionar o lojista para outro lugar.
- **A PONTE ESTA PRONTA DOS DOIS LADOS E MESMO ASSIM NAO RODA: o site no ar e um build ANTIGO.**
  Medido em 05/11, depois de o gestor configurar o `LP_TOKEN`. O segredo esta certo no Supabase (a
  funcao passou a responder `401 nao autorizado` em vez de `500 LP_TOKEN nao configurado`), e o
  workspace do Replit esta coerente (o formulario manda `ramo_codigo` em `R01..R10`, que e o que o
  schema exige). Mas um cadastro de teste pelo endereco real devolveu **201 sem `whatsappUrl`** e
  **nenhuma linha** apareceu em `copiloto_lead`: o servidor publicado nao tem o
  `forwardLeadToNitron`. **Enquanto nao for publicado, todo lead da LP continua morrendo no
  Postgres do Replit** — o lojista recebe protocolo e ninguem e avisado. Publicar e `publish_app`,
  que exige autorizacao do gestor (a ferramenta recusa como "Production Deploy").
  **Como conferir sem criar lead:** a rota tem DUAS mensagens de 400 — a do schema ("Confira os
  campos obrigatorios") e a da checagem seguinte ("Informe nome e sobrenome, um CNPJ valido"). Um
  POST com CNPJ de digito errado diz qual das duas responde, e portanto qual build esta no ar.

## Acao "raspagem onda 1" — prospeccao de distribuidoras (27/10)

Acao NOVA, pedida pelo Dan em `docs/` e autorizada pelo gestor no mesmo dia. **Nao se mistura com
o fluxo de lead do anuncio** — ordem explicita: "e como se fosse uma campanha nova (...) nao e para
confundir com as outras, inclusive porque estamos mandando apenas para a galera que tem a TAG".

- **Publico:** 29 contatos com a tag `raspagem-onda1`, raspados da base publica da Receita. Sao
  **distribuidores/atacadistas**, nao lojistas — o roteiro de loja ("sua loja esta preparada...")
  esta proibido. Nunca compraram da Nitron.
- **Funcao `nina-raspagem`** (`?acao=enviar|responder|tarefas|relatorio`, `&dry=1` em tudo),
  tabelas `raspagem_contato` e `raspagem_evento`. **Nasce desligada e sem cron**
  (`raspagem_ativo='nao'`): a licao de 16/09 vale aqui igual.
- **Canal pela secao 3 do documento**, conferido contra o CRM: 4 WhatsApp, 18 e-mail, 7 so ligacao.
  Nunca mandar WhatsApp para o campo Telefone — sao fixos.
- **3 em espera** (Favorito, Prado, J.J.), todos `Regiao Central SP` = area da Modenuti: so saem
  com liberacao do Sebastiao. A regra e pela PRACA, nao por nome na lista.
- **O MINIMO AQUI E OUTRO: 2.500, ou 3.570 em Extremo de Campinas e Extremo de Sorocaba.** E a
  `venda_min_cif` do Sankhya, e **nao** os R$ 3.500 que a Nina fala ao LOJISTA. Publico diferente,
  regua diferente — o gestor confirmou em 27/10 que o documento manda nesta acao. Se um dia tiver
  de ser igual, muda nos dois lugares juntos.
- **"Frete CIF sem adicional" e verdade**: as 22 cidades da lista estao com `perc_cif` 0,00.
- **O e-mail NAO SAI com `raspagem_assinatura_fone` vazia.** O modelo do documento tem
  "[WhatsApp comercial]" como placeholder; manda-lo para 17 empresas seria pior que nao mandar, e
  inventar um numero e pior ainda. O numero da Nina nao esta gravado em lugar nenhum do projeto.
- **O nome na mensagem e o de FANTASIA, nao a razao social.** "a LAR UTENSILIOS COMERCIO DE
  UTILIDADES LTDA chamou nossa atencao" grita robo e e a primeira frase que a empresa le. A coluna
  `empresa` guarda o nome curto (os da secao 9 do documento) e `razao_social` guarda o legal.
- **Os dois seguimentos (dia 3 e dia 7 uteis) sao TEXTO FIXO**, nao passam pelo modelo: ninguem
  deve acordar com a Nina reescrevendo a cadencia de uma acao fria. Dia util conta dia UTIL —
  seguimento no sabado e toque queimado.
- **`copiloto-lead` tem de pular quem tem a tag `raspagem`/`raspagem-onda1`.** Sem esse desvio as
  duas IAs disputam a mesma conversa e a de lead aplica o roteiro de lojista num distribuidor.

- **Publicar o painel:** `POST host-upload?path=gestor.html` com o **HTML cru no corpo** e o caminho
  na query — não JSON. **Confira o md5 publicado antes de subir:** há outro chat editando o mesmo
  arquivo, e sobrescrever o trabalho dele já aconteceu.
- **SUPERADO EM 17/11 — ver "O FLUXO NOVO: do lead ao pedido no FORÇA DE VENDAS". A ferramenta
  `link_pedido` não monta mais URL nenhuma; o que segue vale como história da regra e do CEP.**
- **O link de pedido só sai com CNPJ E ENDEREÇO** (`copiloto-lead` v18, 26/10). Ordem do gestor, e
  ela **inverte** a de 20/10 ("mande o link — não espere ele pedir e não espere o CNPJ"), que a Nina
  cumpria à risca: o Luís Carlos (lead 529) pediu "catálogo com os preços", recebeu o link, abriu e
  mandou um pedido de R$ 10.168,99 em 10 segundos — o CNPJ dele chegou 6 minutos **depois**. Cada
  dado resolve uma coisa: o **CNPJ** escolhe o MIX (pelo CNAE) e o **ENDEREÇO** escolhe o PREÇO (há
  tabelas CIF por região no Sankhya — 168 Nordeste, 98 Nordeste especial, 172 Sul, 30 ES, 32 MG).
  A trava mora na **ferramenta** `link_pedido`, não no prompt: ela recusa e devolve o que pedir.
  Texto no prompt o modelo pondera; recusa de ferramenta ele não contorna. Afrouxar é UPDATE, sem
  deploy: `copiloto_config.link_exige_cnpj` / `link_exige_endereco`. Colunas novas em
  `copiloto_lead`: `endereco`, `cep`, `pagamento`. **A regra do CIF ainda não existe** — o gestor
  disse que passa a informação; por ora o endereço é só colhido.
- **A CESTA DEIXOU DE SER NOSSA EM 17/11: quem monta o mix é a tela do Força de Vendas.** O CNAE
  continua sendo apurado e gravado (`ramo_cnae`), e o CEP continua resolvendo cidade/UF e frete —
  o que saiu de cena foi a cesta de `pedido_base` no link. O resto deste item segue valendo.
- **O CNAE DO CNPJ DECIDE A CESTA, e os dois dados são pedidos JUNTOS** (`copiloto-lead` v21,
  03/11). Ordem do gestor depois de ler a conversa do Cassio (lead 617) inteira: *"o CNPJ tem que
  ser pedido para consultar o tipo de empresa que é e depois passar o mix correto, depois disso o
  CEP você pode consultar apenas a cidade/estado (…) não precisa ficar fazendo volta para mandar o
  link pra ele, basta colher os dois em uma mensagem só."* Três defeitos, cada um medido:
  1. **O CNPJ era pedido e jogado fora para esse fim.** Servia só para ver se já havia cadastro; a
     cesta saía do **palpite da Nina na conversa**. A Villa Nova recebeu `Sudeste-R01` tendo CNAE
     4713-0/02 (magazine, R02); o Cassio teria recebido R01 por ter dito "variedades", tendo CNAE
     4729-6/99 (mercearia, R04). Pedir o dado e não usar é o pior dos mundos — tem o custo da
     pergunta e nenhum benefício. Hoje a cadeia é CNPJ → **BrasilAPI** → `cnae_fiscal` →
     `cnae_ramo` (258 linhas, montada da base real de clientes) → R01..R10, consultada **uma vez
     por lead** (`cnae_em` marca que já foi, inclusive quando a Receita não respondeu). Conferida
     em 8 CNPJs reais de leads parados: 8 resolveram. Só **R01..R10** têm cesta em `pedido_base`:
     CNAE que cai noutro ramo devolve vazio e a cesta geral vale.
  2. **O código não gravava o que o lead escreveu.** A Nina respondeu *"Peguei seu CEP aí!"* e a
     coluna ficou VAZIA — e a trava lê a **coluna**, então ela pediria o mesmo dado para sempre.
     Agora `cepDoTexto()` e `cnpjDoTexto()` varrem o que o lead escreveu na conversa inteira e
     gravam sozinhos, sem depender de o modelo lembrar de chamar `salvar_lead`.
  3. **A volta do endereço não existe mais.** O CEP já traz rua, bairro, cidade e UF: pedir os três
     de novo foi o que fez o Cassio ir embora (*"Meu Deus / pode deixa / obrigado"*) depois de ter
     entregado quatro dados. A trava aceita **CEP sozinho**, o prompt manda pedir os dois numa
     mensagem só e mandar o link na sequência, e proíbe perguntar o que ele já disse ("variedades"
     está respondido — não se pergunta de qual linha ele precisa).
  Custo da trava, medido antes: link em **49%** dos leads sem trava, **40%** com CNPJ+endereço,
  **22%** com CEP junto; dos 33 leads sem link, **28 travados no CNPJ**.
- **A reativação dos leads em aberto é função PRÓPRIA** (`nina-reativa`, 03/11). Ordem do gestor:
  *"Os leads que estão em aberto preciso que reativem os mesmos falando do desconto disponível e
  falando para passarem o restante dos dados para definir o melhor mix pra eles."* Separada do
  `copiloto-lead` pelas duas razões da `nina-poslink` — a função de lead já está no limite de
  tamanho que o deploy aceita, e regra nova que fala sozinha com **~590 leads** tem de poder ser
  desligada sem publicar por cima da função que está atendendo. **Nasce desligada e sem cron**
  (`reativa_ativo='nao'`): quem dispara é uma pessoa, lote a lote. O modelo roda **sem ferramenta**
  — escreve uma frase de reabertura, não uma rodada de qualificação, então não tem como inventar
  preço, praça nem compromisso. **O que falta (CNPJ/CEP) é conta de código**, não palpite do
  modelo. Três travas de respeito: pula quem tem a **última mensagem inbound** (quem escreveu e
  não foi respondido é trabalho do `copiloto-lead`, não de campanha), pula conversa viva
  (`reativa_silencio_h`, 48h) e só sai entre 9h e 19h de SP, sem domingo. `?acao=fila` mostra o
  público sem mandar nada.
- **`reativa_em` é gravado ANTES do envio** — é o conserto da corrida do `toques`, aplicado aqui.
  Contador escrito **depois** do envio (que leva 12s de checagem de entrega) mente quando duas
  rodadas se cruzam: foi o que deu duas mensagens quase iguais à StarLuz com 3 minutos de
  diferença. O lead sai da fila no instante em que é escolhido; se o envio falhar, o motivo fica em
  `reativa_erro` e quem decide tentar de novo é uma pessoa.
- **A BrasilAPI LIMITA CHAMADA, e um 429 não é resposta** (`copiloto-lead` v22). Medido em 03/11:
  25 CNPJs em sequência e os últimos vieram **HTTP 429**. A v21 gravava `cnae_em` em qualquer falha,
  então um 429 marcava o lead como consultado **para sempre** e a cesta dele voltava ao palpite — o
  inverso do que a versão veio consertar. Hoje `ramoDoCnpj()` tem **três** retornos: objeto (a
  Receita respondeu), `{fim:true}` (404 ou sem CNAE — encerra) e `null` (429/5xx/timeout — **não**
  encerra, pergunta de novo na rodada seguinte). Como a consulta só roda no lead que está sendo
  atendido naquela passada, isso não vira martelada na API pública.
- **Contato com DONO não recebe reativação, e quem já é CLIENTE não é lead.** As duas travas vêm
  **antes** da chamada ao modelo e antes de gravar `reativa_em` — se viessem depois, o lead gastaria
  a única tentativa dele numa recusa, e os travados por dono estão todos **na frente da fila** por
  serem os mais recentes. São 7 com dono (Mara 3, Mônica 2, Camyla 1, Valeria 1) e 7 que já têm
  cadastro: a **MIRAIYAA** (codparc 171123, com a Mônica) e a **Casa Útil** (codparc 196774,
  situação "Reativação") estavam marcadas como lead. Mexer no dono desses contatos está **proibido**
  — é contato de cliente, e trocar o dono tira o cliente da vista de quem o atende.
- **A onda sai POR FAIXA, e o teto é trava dura** (`reativa_max_dias`). Em 03/11 o gestor liberou
  *"os 96 mais quentes primeiro"* — os parados até 7 dias. Sem teto a fila escorregaria sozinha para
  os **444 leads mais velhos** assim que os 100 da faixa acabassem: a ordenação é "mais recente
  primeiro", mas ela **não pára onde a autorização pára**. Alargar a faixa é UPDATE nessa chave, e é
  decisão do gestor. Medido na largada: 100 elegíveis (2 a 7 dias), 48 fora por conversa viva,
  nenhum deles já cliente.
- **O cron `nina-reativa-onda1` existiu por 1 hora em 03/11 e JÁ FOI REMOVIDO.** `*/3 12-21 * * 1-6`,
  lote 3. Ele entregou **13 leads das 17:32 às 17:48 e parou sozinho** — nada nos 45 minutos
  seguintes, sem erro gravado em `reativa_erro`. Não consegui diagnosticar porque o banco começou a
  recusar conexões na mesma janela. Removido com `select cron.unschedule('nina-reativa-onda1');`.
  **Não recriar sem entender a parada de 17:48**: enquanto a causa for desconhecida, a onda anda com
  lotes manuais, que é lento mas observável. `reativa_ativo` continua `sim` e a fila está íntegra.
- **ONDA 1 DA REATIVAÇÃO: ENTREGUE em 04/11, e o número que importa não é quantas saíram.**
  49 leads reativados, **zero erros de envio**, faixa de 2 a 7 dias zerada. Resultado em menos de
  24h: **5 responderam e 3 já receberam o link** da página de pedido — Aelda (Vianópolis/GO, R01),
  Agrocamp (S. Sebastião da Grama/SP, R10) e Murilo Barizon (Campinas/SP, R10). Nos três a cadeia
  inteira da v21/v22 funcionou sozinha: resposta → CEP → ViaCEP → IBGE → frete CIF → CNAE → cesta →
  link com preço final. A Aelda recebeu `#Centro-Oeste-R01~L596~F13`.
  **O contraste é a prova da janela:** 13 envios em 16 min na tarde de 03/11 (e aí a janela abriu e
  matou o cron), contra **36 envios em 33 min na manhã de 04/11, sem uma falha**. Mesma função,
  mesmo lote, mesma instância — só mudou a hora.
  **Como foi tocada:** lotes manuais de 4–5 por chamada, `nina-reativa?limite=N`, das 9h30 às 10h,
  sem cron. `reativa_ativo` segue `sim` e **sem cron nada sai sozinho** — é seguro deixar assim.
  A fila é dinâmica (lead entra e sai da faixa conforme `atualizado`), então sobra sempre um resto
  pequeno; tocar é repetir a chamada dentro de 9h–16h.
- **A INSTABILIDADE DE TRÊS DIAS ERA O SPEND CAP, E A RESPOSTA NÃO ESTAVA NO BANCO** (resolvido em
  05/11). A organização é **Pro com spend cap LIGADO**, e o **Cached Egress** estourou a cota:
  **260,5 GB de 250 (104%)**. Com o cap ligado o Supabase não cobra excedente — ele **degrada o
  projeto**. O próprio painel diz: *"your projects could become unresponsive or enter read only
  mode if you exceed the included quota"*. O gestor desligou o cap por volta das 15h e **tudo
  voltou no mesmo minuto**: banco, página de pedido, painel, e os crons retomaram sozinhos.

  **Eu errei o diagnóstico três vezes, e o padrão do erro é o que vale registrar:**
  1. 03/11 — "não é carga, só há 18 conexões". Eu não sabia que o teto era 60.
  2. 04/11 de manhã — `29 + cron.max_running_jobs(32) > max_connections(60)`. Hipótese, não medida.
  3. 04/11 de tarde — "é uma janela diária das 17h à 1h20". Padrão real, causa errada: a hora
     mudava (17h no dia 3, 16h08 no dia 4, 10h13 no dia 5) porque o que apertava era o **consumo
     do mês acumulando**, não um horário.

  **O erro de método, nos três: procurei a explicação DENTRO do banco.** Conexões, workers, crons,
  horários. A resposta estava no **painel de billing**, que o MCP não expõe — não há ferramenta de
  consumo nem de fatura. Quando os números internos não explicam, a causa pode estar fora do que
  se consegue medir, e aí a saída é **pedir a tela a quem tem acesso**, não refinar a hipótese.

  **O sintoma que entregou o jogo, e que serve de atalho da próxima vez:** o Storage devolvia
  `544 DatabaseTimeout` **só em arquivo GRANDE**. `pedido.html` (3,8 MB) falhava; `gestor.html`
  (300 KB) e a arte do e-mail (39 KB) passavam. Não é "o banco está fora" — é "o banco está
  estrangulado". Leitura simples respondia e ESCRITA estourava, o que é fácil confundir com lock.

  **Como conferir, se repetir:** o badge `EXCEEDING USAGE LIMITS` no topo do dashboard, e
  `https://supabase.com/dashboard/org/<org>/usage`. Desligar o cap custa **US$ 0,03/GB** de cached
  egress excedente — na largada eram 10,5 GB (US$ 0,32), com projeção de ~US$ 7 no ciclo. O preço
  de manter o cap ligado era o projeto fora do ar.

- **O QUE COME A COTA É `comando/index.html`, NÃO a página de pedido** (medido em 05/11 nos
  `edge_logs`, que o MCP expõe e que dizem o que o painel de billing não diz).

  | | |
  |---|---|
  | arquivo | `storage/v1/object/public/comando/index.html` — "Comando Central Nitron", 177 KB |
  | requisições em 24h | **136.187** (51% de TODAS as do projeto) |
  | tráfego em 24h | **24,1 GB** |
  | origem | um serviço no **Cloudflare, em Singapura** — `cf.city=Singapore`, `asOrganization=Cloudflare, Inc.` |
  | cache | 100% `HIT` — é exatamente a métrica que estourou |

  24 GB/dia dá **~720 GB/mês**, quase 3x a cota de 250 GB. Tudo da Nitron somado — fila, Nina,
  campanhas, e-mails, reativação — é menos de 15% das requisições. O pico de **35.134 numa hora**
  caiu às 10h de SP em 05/11, o minuto em que o banco colapsou.

  **A suspeita anterior (a página de pedido de 3,8 MB) estava ERRADA** — fica registrado porque
  era plausível e me custou tempo: 260 GB ÷ 3,8 MB daria 68 mil aberturas, e o volume de leads
  não chega perto. A conta não fechava, e isso deveria ter me feito medir antes de supor.

  **O que não dá para ver daqui:** qual Worker do Cloudflare faz isso. Está fora do Supabase.
  Nenhuma pessoa abre uma página 136 mil vezes por dia — é um laço. **Pendente com o gestor.**

  **Como medir de novo** (vale para qualquer investigação de egress):
  `select log_attributes['request.path'], count(*) from logs where source='edge_logs' group by 1`
  e depois, no caminho suspeito, agrupar por `request.cf.city`, `request.cf.asOrganization`,
  `response.headers.cf_cache_status` e somar `response.headers.content_length`.

- **O que a Nitron perde nessa janela** (24h): `fila-processar-1min` 402 rodadas de 1.440,
  `copiloto-lead-5min` 49 de 192, `copiloto-entrega-5min` 81 de 288, `copiloto-feedback-perguntar`
  1 de 2, `nina-relatorio-diario` 1 de 1. **Nada avisa** — o cron marca `failed` numa tabela que
  ninguém abre.

- **Afeta TODOS os projetos, proporcionalmente ao número de crons**: Nitron 2.413 rodadas perdidas
  por dia (27,6%), roga 1.246 (28,9%), constelação 447 (29,5%), teak 59 (13,9%).

- **A perda de histórico do TEAK não vem daqui** (conferido em 04/11, a pedido do gestor).
  `teak.conversa_evento` tem série **contínua** de 14/10 a 04/11, com vales só em fim de semana. E
  os três crons do Teak são **idempotentes**: `teak-conversas-10min` e `teak-fila-2min` processam
  FILA com lote (rodada perdida atrasa, não apaga) e `teak.sincronizar_contatos()` é um UPSERT
  completo de `public.snap_lead` (a rodada seguinte refaz tudo). Rodada perdida no Teak **não
  apaga histórico**. Se houver perda real lá, a causa é outra e precisa ser dita qual tabela.

- **O BANCO É COMPARTILHADO, e o maior consumidor não é a Nitron.** Schemas: `public` (Nitron,
  339 MB), `roga` (106 MB), `seguranca_bkp` (76 MB), `cron` (66 MB), `constelacao`, `teak`,
  `nitronceo`. A consulta mais cara do banco inteiro é do **roga** (`roga.fila_envio`: 19.812
  chamadas, média 1.073 ms, **21.255 s acumulados** — 3x a segunda colocada). Mexer em
  `cron.max_running_jobs` ou no tier afeta os cinco projetos, então **não é decisão de uma sessão
  da Nitron**.

- **São 157 crons ATIVOS, não 74** (170 cadastrados). 14 execuções por minuto, 80.958 em 4 dias.
  Este arquivo dizia 74 e ninguém reconferiu. Antes de criar cron novo, lembrar que cada um disputa
  as mesmas 60 conexões.
- **NUNCA consultar `cron.job_run_details` sem filtro indexado.** Em 03/11 eu disparei três
  varreduras completas nela para diagnosticar o cron da reativação; cada uma segurou uma conexão
  por 60s e o pool esgotou — e eu passei a atribuir ao cron uma lentidão que **eu** tinha causado.
  Diagnóstico que derruba o que ele está medindo não é diagnóstico.
- **A fila da reativação precisa ANDAR, e isso é filtro de SQL.** Na primeira prévia real a função
  leu 24 candidatos e **pulou os 24**: a ordem é "mais recente primeiro" e os mais recentes estão
  todos em conversa viva, mas o corte de silêncio só era aplicado depois, em código. Todo lote relia
  os mesmos 24 e nenhum lead antigo era alcançado. Hoje o silêncio é `.lt("atualizado", …)` na
  própria consulta, e quem é pulado por motivo **estrutural** fica marcado 24h em
  `reativa_pulado_em` — não em `reativa_em`, de propósito: o dono pode sair do contato, e aí o lead
  volta a ser avaliado amanhã em vez de ter queimado a tentativa.
- **Primeira compra: à vista ou 6x no cartão sem juros** (ordem do gestor, 26/10). A Nina pergunta
  como o lead pretende pagar e diz isso — nada além. Antes ela respondia "quem fecha forma de
  pagamento é o vendedor que assume o pedido", que empurrava a pergunta para frente e travava o
  lead. Nada de boleto, 30/60/90 nem condição especial pela boca dela.
- **Contato de teste em `rep_contato_extra` sai caro.** Números e e-mails internos foram cadastrados
  a mão (`rotulo='manual'`) em 11–24/08 e ficaram ativos: toda campanha ao rep mandava também para
  eles. Em 27/08, 6 dos 10 Zaptos e 4 dos 11 e-mails do Clube a vencer foram para contato interno.
  Regra que os identifica: **o mesmo valor em mais de um rep não é contato daquele rep.** Todos os
  manuais estão desligados desde 28/08.
- **Todo cliente citado ao representante leva o CNPJ, em linha própria.** Pedido do gestor em
  28/08: por nome fantasia ou razão social o rep não acha o cliente no sistema dele; pelo CNPJ acha.
  Vale em **toda** comunicação interna, não só nas campanhas — o gestor cobrou isso explicitamente
  ("em todas as comunicações que mandamos para os representantes"). Onde está: `campanhas-disparar`
  (Clube, voucher, giro, motor), `campanhas-roteiro`, `campanhas-preview` (a prévia da tela),
  `campanhas-bulk` (os cinco pipes operáveis), `campanhas-saldo`, `campanhas-prep`,
  `campanhas-cobranca`, `campanhas-retorno`, `campanhas-agendar`, `campanhas-redes` e
  `campanhas-keyaccounts`. **Na mensagem AO CLIENTE não entra**: ali seria o documento dele mesmo.
  O documento vem de `contato_enriquecido.cnpj` (ou `roteiro_cliente_apto.cnpj` / `ghl_cliente.cnpj`)
  — 14 dígitos crus, alguns cadastros são CPF e um cliente do Uruguai tem RUT de 12; `fmtDoc()`
  rotula cada caso e omite a linha quando não há documento.
- **A IA NUNCA escreve o CNPJ, e não escreve mais a lista de clientes.** Onde a mensagem era escrita
  inteira pela IA a partir do contexto (cobrança, retorno, agendar), ela reescrevia nome, valor e
  número de pedido — com CNPJ isso passa a ser inaceitável: um dígito trocado manda o rep para outra
  empresa. Agora a IA escreve só o texto em volta e o marcador `[LISTA]`; a lista entra depois,
  montada em código, e sem o marcador cai no modelo fixo. Efeito colateral bom: os nomes das lojas
  pararam de sair abreviados ("Suzano" onde é "SUPER SHOPPING DA UTILIDADE SUZANO"). No
  `campanhas-keyaccounts`, que é texto corrido sobre uma conta só, a identificação vai **anexada** no
  fim e o prompt proíbe a IA de escrever documento.
- **A prévia da tela e a mensagem leem a MESMA regra.** Em 31/08 o gestor conferiu a prévia e não viu
  CNPJ: a mensagem já trazia, mas a prévia monta a lista com regra própria (`bulletEx()` no painel) e
  o `campanhas-preview` não devolvia o dado. Agora o preview devolve `doc` **pronto** — máscara e
  sufixo incluídos — e a tela só imprime. Se o sufixo mudar na função, a tela acompanha sozinha.
- **Nome e CNPJ são sempre da mesma loja.** As listas consolidam por matriz, mas a matriz nem sempre
  está na lista (5 dos 13 grupos do giro vencido): usar o codparc da matriz dava nome de uma loja com
  o documento de outra. Quando a linha resume mais de uma loja, o texto marca `(desta loja)`. No
  Clube o CNPJ é o da **matriz do contrato**, e esse sufixo só aparece nos 18 dos 68 grupos que de
  fato têm mais de uma loja — dizê-lo nos outros 50 mandaria o rep procurar uma rede que não existe.
- **Cada campanha de produto tem sua PRÓPRIA fonte.** O `crosssell` do `cross-sell-abc` sempre foi
  uma mistura: curva A do canal que o cliente não compra **+** lançamentos marcados
  `(lançamento)`. Isso fez "Sugestão de produtos p/ a visita" e "Lançamentos — produtos novos"
  mandarem a mesma mensagem, com os mesmos produtos: dos 529 clientes da audiência (`situacao='Em
  dia'`), **528 não tinham nenhuma curva A em falta** — já compram tudo o que o canal deles compra.
  Sobrava só lançamento nas duas. Agora:
  | campanha | campo | audiência |
  |---|---|---|
  | Sugestão de produtos p/ a visita (`rep_sugestao_produto`) | `ghl_cliente.curva_a` | 149 clientes, 35 reps |
  | Lançamentos — produtos novos (`recompra_novo_produto`) | `ghl_cliente.novidades`, cada linha marcada `(Lançamento)` | 528 clientes, 51 reps |
  | Aumento de ticket — cross-sell (`recompra_cross_sell`) | `ghl_cliente.crosssell` (a mistura) | 529 clientes |
  `curva_a` é escrito pelo `cross-sell-abc` (é o `abcGap` que já existia lá dentro, agora gravado em
  vez de só concatenado). **`recompra_cross_sell` é hoje a união das outras duas** — se voltar a
  incomodar, é decisão de negócio: ou vira só curva A, ou é retirada.
- **O texto da campanha de lançamentos é o formato que o gestor aprovou em 01/09.** Ele comparou as
  duas mensagens e preferiu a da sugestão: levantamento para a visita, benefício pelo lado do
  lojista, "nada é obrigatório — você decide", de onde saiu a sugestão, oferta concreta (material de
  PDV, amostra, argumento, informação antes do contato) e pergunta aberta no fim. O `CTX` da
  `recompra_novo_produto` pede esse roteiro em seis passos. E **proíbe o ângulo de concorrência**: a
  IA escreveu "chegar antes da concorrência", que o `TOM_REP` já vetava — agora está vetado também
  no contexto da campanha, nome por nome ("sair na frente", "antes que outro leve").
- **O bloco de contatos do representante é UM só, e mora no painel.** `repContatosHTML()` monta
  telefone e e-mail agrupados por canal, com rótulo de origem (Sankhya, CRM, CRM·casado, manual),
  ✕ para excluir o manual e "+ telefone / + email". Ele se alimenta de
  `{telefones:[{valor,rotulo}], emails:[...]}` — formato que só o `campanhas-preview` devolvia, e por
  isso o roteiro de visitas tinha uma listinha própria e pobre. O `campanhas-roteiro` passou a
  devolver o mesmo formato (as três funções são cópia deliberada do preview: mesma fonte, mesmos
  rótulos). **O container tem de se chamar `repct-<codvend>`** — é nele que `removeRepContato()`
  redesenha o bloco depois de excluir um contato manual.
- **A fila barra duplicidade** (`fila-enfileirar` v18): mesmo `(campanha, canal, destino)` no mesmo
  pedido, ou já pendente/entregue nas últimas `ANTI_DUP_HORAS` (12). O destino é normalizado —
  `11970399053` e `+5511970399053` são o mesmo WhatsApp. Antes, três cliques mandavam três vezes.
- **Parâmetro de negócio mora no banco, não em constante.** Janela do Clube a vencer:
  `campanhas.filtros_padrao->>'clube_venc_dias'`. Textos de trava: tabela `fila_trava_motivo`.
  Motivo: mudaram duas vezes num dia, e duplicar em duas funções deixa tela e disparo discordando.

## Roteiro de visitas — regras que vieram da operação

- **Uma semana, no máximo** (`DIAS_SEMANA = 5`). **4 a 6 visitas/dia** — `MIN_VIS_DIA = 4` é piso:
  dia com menos de 4 não vira dia. Rota de 20 dias ninguém executa; viagem por 2 clientes também não.
- **O dia se enche pelos MAIS PRÓXIMOS, não pelos mais valiosos.** A prioridade decide *para onde ir*
  (a semente/região); chegando lá, visita-se quem está ao lado. Preencher por prioridade dava dias
  cheios e horríveis: 6 visitas espalhadas em 150km. Depois da mudança, raio médio em SP caiu de
  ~135km para 4–6km.
- **Rep sem cluster de 4 não recebe rota** (`rota_possivel:false` + `aviso`, mensagem vazia). São 32
  dos 84 reps — a carteira apta existe mas está espalhada. Para eles visita não é o instrumento.
  O painel mostra o motivo e **não** oferece caixa de texto nem botão de envio.
- **Os números da rota moram no banco**, não em constante: `campanhas.filtros_padrao` de
  `rep_roteiro_visitas` → `roteiro_max_km` (raio do dia, **100**), `roteiro_min_dia` (4),
  `roteiro_vis_dia` (6), `roteiro_dias_semana` (5), `roteiro_raio_semana_km` (300). Ajustar por
  UPDATE, sem deploy. O raio já mudou de 150 → 100 e o piso nasceu inexistente: é parâmetro de
  operação. Corte 150→100km custou 1.236→1.127 pontos com dia viável e 52→50 reps.
- **DENIZE (codvend 116) é agência de representantes, não rep de rua.** O objetivo com ela é
  levantar informação de cliente sem compra e repassar — não montar rota. Deixar como está; não
  "consertar" as contas dela que ficam fora da região.
- **A semana mora numa região só**: mesma UF e dentro de `RAIO_SEMANA_KM` da âncora, e cada dia
  começa onde o anterior terminou. Segunda em SP, terça no RJ e quarta em SP de novo não é rota.
- **A âncora é o centro da melhor semana, não o maior cliente.** Escolher pelo faturamento dava
  semana de 9 visitas para quem tem carteira espalhada (DENIZE: 181 contas em 19 UFs).
- **Quem entra é quem fechou o PRÓPRIO ciclo** (`dias >= contato_enriquecido.giro`, 30 a 90 dias
  conforme o cliente) — não um limite fixo. Fora: pedido em aberto (`saldo_entregar > 0`),
  inadimplente, título vencido e **bloqueado no Sankhya** (`parc_bloqueado`, de `TGFPAR.BLOQUEAR`).
- **PEDIDO conta como compra, não só o faturamento.** O `dias` do snapshot vinha só de nota emitida
  (`TGFCAB` `TIPMOV='V'`, `STATUSNOTA='L'`): quem *pediu* e ainda não foi faturado aparecia como quem
  parou de comprar — 163 dos 2.071 aptos tinham pedido no sistema, **142 com o pedido travado
  aguardando liberação interna nossa**, e o rep ia visitar quem acabou de comprar. O filtro que
  existia (`ce.saldo_entregar > 0`) não pega esses: `saldo_entregar` só é preenchido quando o pedido
  foi *parcialmente* entregue; nos 163 vinha NULL. Agora `roteiro-refresh` grava `ult_pedido` e
  `dias_pedido` (`TIPMOV='P'`, faturado ou não, 24 meses) e a view expõe `dias` como o **menor entre
  faturamento e pedido** — faturar é etapa nossa, não dele. `dias_fat` continua exposto para
  auditoria. **Conta todo tipo de pedido de venda, inclusive bonificado e troca** (198 e 179 notas em
  60 dias) — se o gestor quiser tirar esses dois, é filtro de `CODTIPOPER` nas subqueries `ped`/`ab`.
- **Pedido EM ABERTO recente também exclui.** `pedido_aberto_dias` (o `TIPMOV='P'` com `PENDENTE='S'`
  mais recente) tem de ser >= `filtros_padrao->>'roteiro_pedido_aberto_dias'` (**120**). Sem isso
  sobravam 32 clientes com pedido parado há ~1 mês: pediram, está travado na liberação, e o ciclo
  venceu de novo. Acima de 120 dias o pedido é abandonado, não compra — por isso 282 dos aptos ainda
  têm pedido em aberto. Efeito das duas regras: **2.065 → 1.790 aptos** e 50 → 47 reps com rota.
- **`roteiro_cliente.uf` é o CODUF numérico do Sankhya** (1=SP, 2=MG, 7=RJ, 9=PA…), não a sigla.
- O filtro mora na **view** `roteiro_cliente_apto`, não na função, para tela e disparo contarem a
  mesma audiência.
- **Tom ao representante:** ele já atende esses clientes e conhece a praça melhor que nós. A
  mensagem se apresenta como sugestão montada de fora, diz que ele pode ignorar, e oferece apoio.
  Nunca cobra visita, prazo ou resultado.

## Segurança — restrições dadas pelo gestor

- **Nunca colar chave de API no chat.**
- **Nunca clicar "Disable JWT-based API keys"** em Settings → API Keys → Legacy: o painel depende
  da anon key legada embutida no HTML.
- Não regenerar nem apagar chaves; não trocar senhas.

## Estado conhecido (28/08/2026)

- **"Campanhas Nitron" NÃO está restringida pelo WhatsApp — o NOME não existe mais no ZaptosWPP.**
  Esta linha dizia "RESTRINGIDO pelo WhatsApp, sem previsão" desde 28/08 e ninguém reconferiu por
  **dois meses**. No teste de 03/11 o app respondeu `[System]: The specified instance does not
  exist.` — é o caso da Isadora→Mara outra vez: renomearam o aparelho e o cadastro daqui ficou para
  trás. Conserto é descobrir o token atual no app e renomear em `instancia_ghl`, não esperar
  restrição cair. A fila segue LIGADA.
- **Clube a vencer / distrato está em STAND BY** (`ativa=false`) desde 28/08, por decisão do gestor.
- **Reativação 180 dias** só volta quando o gestor mandar; as 43 linhas restantes estão canceladas.
- 9 das 13 campanhas ativas são só Zaptos; 4 aceitam e-mail. 77 de 79 representantes têm e-mail,
  e 5.969 clientes também.

## Onde o repositório mora (e por que há dois rótulos na barra lateral)

O repositório é **`Nitron-mkt/CampanhasNitron`** — foi renomeado de `whatsapp` em 03/09. O GitHub
mantém redirecionamento, então sessões antigas com a URL `.../whatsapp` gravada continuam
empurrando certo, e é só por isso que a barra lateral mostra os dois nomes: o grupo é montado pelo
nome da URL que a sessão guardou ao nascer, não pelo repositório de verdade. **Não há repositório
duplicado.** A branch padrão é `claude/supabase-access-8190et`.

**Uma sessão de cada vez editando `app/gestor.html`.** Duas já sobrescreveram trabalho uma da outra.
Ao abrir sessão nova, encerre as antigas.

## Campanha Gestor de Carteira (arquivada em 03/09)

Regulamento rev5 + apresentação final em `docs/campanha-gestor-de-carteira/` (originais, texto
extraído e o relatório de validação no `README.md`). Mecânica: o rep recebe a Tabela Gestor (prazo
médio 45d, 60 no N/NE, pedido mínimo R$ 3.500) e a mantém positivando **50% da carteira congelada**
e atingindo **90% da meta**, as duas juntas, por ciclo de 4 meses. Ciclo 1 = 01/09 a 31/12/2026, o
único confirmado.

O que isso cobra de nós (item 10 do regulamento: apuração automática do Sankhya, painel mensal):
- **A foto da carteira de 01/09/2026 não existe.** O prazo de 30 dias de contestação já corre.
- **`rep_carteira` usa as mesmas palavras com outra conta** — `clientes` é a base inteira do rep
  (869 na DENIZE), não a carteira de 12 meses do regulamento (263). Painel sobre ela mentiria.
- O regulamento consolida por **CNPJ raiz**; o pipeline agrupa por `parc_matriz`. Discordam sempre
  que o cadastro não amarrou a filial.
- **Key Account tem de sair do numerador e do denominador** (`ka_grupo`, 128 grupos / 1.221 CNPJs).
  Nenhuma função de campanha usa essa exclusão hoje.
- `67` (AUTO ATEND.) e `116` (DENIZE, agência) não são reps de rua e não deveriam entrar na apuração.

**Backtest da régua no ciclo anterior (mai–ago/2026), pela definição do próprio regulamento:
positivação mediana de 16,1% e ZERO dos 45 reps com carteira ≥15 bateria os 50%.** 34 dos 45
precisariam dobrar. Reportado ao gestor; a régua é decisão dele.

## Pendências esperando decisão do gestor (03/09/2026)

1. **Bonificado e Troca contam como compra no roteiro?** O filtro novo conta **todo** `TIPMOV='P'`,
   inclusive Pedido Bonificado (198 notas em 60 dias) e Pedido de Troca (179). Se não devem valer
   como compra, é filtro de `CODTIPOPER` nas subqueries `ped`/`ab` do `roteiro-refresh`.
2. **Anon key com permissão de escrita.** A chave anônima embutida no painel tem
   INSERT/UPDATE/DELETE em 188 de 197 objetos, 145 deles sem RLS. Medido: o painel **só lê** — tirar
   a escrita é invisível para a tela e reversível. É a recomendação de maior retorno da lista.
3. **21 e-mails de representante que o GHL recusa** — endereço malformado ou domínio morto.
4. **Atribuição envio → pedido** não existe: não sabemos qual campanha gerou venda.
5. **`parc_bloqueado` está congelado em 28/08** — nenhum dos 74 crons atualiza a tabela.
6. **O painel lê `erro`, mas o motivo da trava está em `resultado`** — a tela mostra vazio.
7. **`recompra_cross_sell` é hoje a união das outras duas campanhas de produto** — decisão de
   negócio: ou vira só curva A, ou é retirada.
8. **Audiência da "Sugestão de produtos p/ a visita" é pequena** (149 clientes, 35 reps) — alargar ou
   deixar.
9. **DENIZE (codvend 116)**: entregar lista de clientes sem compra em vez de rota. Combinado que
   fica como está até o gestor pedir.

## O FLUXO DO FORÇA DESTRAVOU (19 a 23/11) — e o que isso mostrou

De 17/11 até a tarde de 19/11 o fluxo novo não tinha produzido **nada**: `forca_pedir_em` nulo em
todas as linhas, nenhum link entregue. De 19/11 (quinta, 18h45) a 23/11 (segunda, 05h45):

| marco | quantidade |
|---|---|
| leads novos | 72 |
| a Nina pediu o mix (`forca_pedir_em`) | 11 |
| **pedido aberto no ERP** | **15** (o total saiu de 22 para 37) |
| **link entregue por Zaptos** | **15** (era zero) |
| cutucada de 45 min | 3 |
| aviso de lead travado | 1 ao lojista + 1 ao gestor |
| erros | 2 |

**Os 15 viraram cadastro de verdade**: conferido em `AD_VW_COM_CADCLIENTES`, 15 codparc novos
criados entre 19 e 23/11 (230856 a 231298), todos na CODTAB 0 (padrão). Zero falhas de cron no
período — 953 rodadas da `forca-cadastro`, 608 do `copiloto-lead`, todas `succeeded`.

- **A LANDING CONVERTE 10x MAIS QUE O ORGÂNICO, e isso é medido.** Dos 72 leads novos: a landing
  Nitron Direto trouxe **7, e 6 viraram pedido (86%)** — os sete chegaram com CNPJ e e-mail já
  preenchidos pela ponte. O WhatsApp/orgânico trouxe **64, e 9 viraram pedido (14%)**: só 12 dos 64
  chegaram a ter CNPJ. O gargalo não é a Nina, é o dado — quando ele vem pronto do formulário, o
  fluxo inteiro anda sozinho.
- **ERRO NOVO: `ERRO_ERP: A Nitron recusou o cadastro ou o pedido por uma regra interna (o texto
  está em `detalhe`). Reenviar não resolve: a Nitron vai acertar e retomar.`** Dois casos (leads
  735 Neide/SP e 751 Felipe Gonzaga/PR). Não é a Inscrição Estadual e não traz o motivo — o
  `detalhe` fica do lado deles. Na `forca-avisar` v5 cai na categoria `nosso`, que é exatamente a
  rede que essa versão criou: até a v4 esses dois teriam ficado em silêncio.
- **A v5 funcionou, e o segundo caso prova a regra do domingo.** O lead 735 travou 21/11 16h40 e foi
  avisado às 17h00, com espelho ao gestor. O 751 travou **domingo** 22/11 17h10 e **não** foi
  avisado: o cron é `1-6` e a função pula domingo e só fala das 9h às 20h. Na prévia de segunda às
  8h ele aparece na fila (`a_avisar: 1`, tipo `nosso`) para sair às 9h. **Não é defeito — é a regra
  desenhada**, e o custo dela é ~16h de silêncio para quem trava num domingo. Alargar é decisão do
  gestor.
- **O LINK DO FORÇA NÃO TEM TRAVA DE HORÁRIO — e saiu às 05h45, 06h10 e 07h00.** A cutucada
  (`forca_cutuca_hora_*`) e o aviso de travamento respeitam 9h–20h de São Paulo e pulam domingo; a
  **entrega do link não respeita nada**. O lead 756 recebeu o acesso de compra às 05h45 de uma
  segunda-feira, o 718 às 06h10 de um sábado. É defensável (ele pediu e está esperando) e é também
  notificação no celular de madrugada. Nunca foi decidido — é decisão do gestor.
- **Campanhas: só cobrança saiu pela fila.** 23 + 43 + 84 linhas de `cobranca_*` em 19, 20 e 23/11
  (sábado e domingo zerados, como esperado), com 1 erro em 43. Nenhuma campanha do painel Gestor foi
  disparada. A reativação mandou **1**. O 1º e-mail do Mob gotejou **1** (20/11 14h50, total 5.608);
  o 2º está parado desde 05/11; **o 4º nunca saiu** — `nitronmob_envio4` vazio e `nitronmob4_ativo`
  continua `nao`.
- **E não houve disparo de massa pelo CRM.** O `export-messages-by-location` devolve **5.226**
  e-mails na janela 19–24/11, ou ~1.045/dia, que é a linha de base normal; o 3º e-mail, quando saiu
  por campanha, fez 5.147 **num dia só**. As dez mensagens mais recentes são todas cobrança de
  boleto, com `source: "app"` e não `"campaign"`. A leitura por volume diário é o atalho barato para
  essa pergunta — varrer mensagem a mensagem atrás de `source: "campaign"` custa caro e não foi
  preciso.
- **O canal Acelera vendeu R$ 245.631,45 no período (36 pedidos), e NENHUM é dos 15.** Os números de
  pedido do Força continuam sem aparecer em `AD_VW_COM_PEDIDOS` — os 15 de agora, como o 1711837 de
  17/11. A view responde no período (traz os 36), então o zero é real e a explicação é a já medida:
  **orçamento em elaboração não está em view liberada**. Logo, **não dá para dizer daqui quais dos
  15 lojistas concluíram o pedido** — nem atribuir os 36 ao fluxo. É a pendência 4 (atribuição
  envio → pedido), agora com nome e sobrenome.

## "A Nitron recusou por uma regra interna": são DUAS causas, e nós jogamos o motivo fora (23/11)

O gestor perguntou qual é a regra. A resposta mora no campo **`detalhe`** da resposta de erro — e a
`forca-cadastro` grava só `erro` + `mensagem` (`const msg = \`${e.erro}: ${e.mensagem}\``) e
**descarta o `detalhe`**. Ou seja: o único campo que diz O QUE travou é o que não guardamos.

**Dá para recuperar, porque o protocolo fica gravado.** `GET /api/crm/orcamento/{protocolo}` devolve
o erro inteiro, com `detalhe`, mesmo dias depois. Foi assim que os dois casos foram lidos
(`forca-teste` v6, que agora é **só leitura**: faz GET de protocolo e nada mais).

### Caso 1 — lead 735 (Neide): CNPJ INVÁLIDO, e o erro só aparece no fim

`detalhe`: *"Receita Federal: O número do CNPJ informado não é um número válido."* · `etapa: cadastro`

O CNPJ `54518587000130` **não passa no dígito verificador** — o correto seria `...0154`, não
`...0130`. A Receita recusou, e o cadastro nunca foi criado (conferido: o CNPJ não existe em
`AD_VW_COM_CADCLIENTES`).

**A causa é nossa, e é medida: a Nina não valida o dígito verificador; a landing valida.**

| por onde entrou | leads com CNPJ | CNPJ inválido |
|---|---|---|
| landing Nitron Direto | 35 | **0 (0,0%)** |
| orgânico / WhatsApp | 283 | **6 (2,1%)** |

Os seis: 110 (Loja É 10), 128 (Rodrigo Ribeiro), 143 (Ponto do Real), 425 (Carlos Eduardo/Shopee),
566 (Loja Mundo 5 a 20) e 735 (Neide). **Só o 735 chegou a tentar o Força** — os outros cinco ainda
não completaram os dados. É bomba armada: no dia em que completarem, dão o mesmo erro.

O `cnpjDoTexto()` do `copiloto-lead` aceita qualquer 14 dígitos. Validar o DV ali custa seis linhas
e evita abrir protocolo para um número que a Receita vai recusar — mas **mexe na função que está
atendendo**, então é decisão do gestor. O remendo barato, sem deploy, é uma lição mandando a Nina
reconferir o número com o lojista.

### Caso 2 — lead 751 (Felipe Gonzaga): o ERP exige endereço que NINGUÉM TEM

`detalhe`: *"ORA-20101: O Endereço do parceiro deve ser preenchido. ORA-06512: em
`NITRONPLASTPRD.TRG_INC_TGFPAR_NIT`, line 234. ORA-04088: erro durante a execução do gatilho"*

É um **gatilho do Sankhya** (`TRG_INC_TGFPAR_NIT`) que barra o INSERT do parceiro sem endereço.
E aqui o lojista não tem culpa nenhuma:

- o CNPJ `66068067000176` é **válido** e está **ATIVO** na Receita;
- o lead veio **da landing**, com CEP `83535000`, número `41` e complemento `TRAVESSA D` — ou seja,
  a `forca-cadastro` **mandou** o objeto `entrega` (ela manda quando há CEP de 8 dígitos e número);
- **o cadastro da Receita desse CNPJ tem `logradouro` VAZIO** — só bairro ("JARDIM O BOM PASTOR"),
  CEP, município e UF. Conferido na BrasilAPI;
- **o CEP é de cidade inteira**: o ViaCEP devolve `logradouro: ""` para 83535-000 (Campo Magro/PR).

Então a rua não existe em nenhuma fonte automática, e o `entrega` que mandamos serve ao endereço de
ENTREGA do pedido — **não preenche o endereço do cadastro do parceiro**, que é o que o gatilho
cobra. Só perguntando a rua ao lojista, e hoje **a LP não pede rua** (pede CEP, número e
complemento).

### O que isso ensina, e o que é decisão do gestor

1. **Guardar o `detalhe`.** Sem ele, toda recusa vira "regra interna" e cada investigação custa
   republicar função e reconsultar protocolo. Gravar numa coluna `forca_erro_detalhe` é o conserto
   que evita repetir tudo isto — e mexe na `forca-cadastro`, que abre pedido de 5 em 5 min.
2. **`resolve: "nitron"` não quer dizer que a bola é nossa.** Nos dois casos o contrato diz
   "a Nitron vai acertar e retomar" — e em nenhum dos dois alguém da Nitron vai acertar sozinho: um
   depende do lojista corrigir o CNPJ, o outro de alguém digitar a rua. A mensagem ao lojista
   (categoria `nosso` da `forca-avisar` v5) diz "já está com a nossa equipe", o que é verdade só
   porque a `forca-cadastro` abre tarefa — mas ninguém pede o dado que falta.
3. **Pedir a rua na landing** resolveria o caso 2 na origem, para MEI de cidade com CEP único.

### O detalhe passou a ser guardado, e o pedido REABRE quando o lojista corrige (23/11)

Ordem do gestor: *"guarde o detalhe sim"* e *"tem como passar essa resposta novamente pro força de
vendas de novo?"*. As duas coisas moram numa função nova, **`forca-detalhe`** (cron
`forca-detalhe-10min`, jobid 272), e **a `forca-cadastro` não foi tocada**.

**Por que não gravar o detalhe lá, na hora.** A `forca-cadastro` abre pedido de verdade de 5 em 5
min e tem 32 KB; sem CLI, publicar exige transcrever o arquivo inteiro numa chamada, e em 18/11 isso
já rendeu duas armadilhas de transcrição. O que destravou a decisão foi medir que **o GET do
protocolo devolve o `detalhe` de novo, dias depois** — então o dado não se perde e pode ser buscado
num segundo momento. Troquei risco alto de deploy por atraso de minutos num campo de diagnóstico.
**De quebra isso preencheu o passado:** na primeira passada ela recuperou o motivo dos **seis**
leads travados, incluindo os quatro da Inscrição Estadual, cujo texto exato é
`Insc. Estadual, deve ser informada.`

Colunas novas em `copiloto_lead`: `forca_erro_cod`, `forca_erro_detalhe`, `forca_erro_etapa`,
`forca_erro_resolve`, `forca_enviado` (jsonb), `forca_retomado_em`, `forca_retomadas`.

**A RETOMADA SÓ ACONTECE QUANDO UM DADO QUE A API ACEITA MUDOU — e essa condição é o que separa
conserto de laço.** Reabrir é só limpar `forca_erro` e `forca_protocolo`: a `forca-cadastro` pula
quem tem erro, então sem a coluna o lead volta para a fila de "nunca enviados" e o cron abre pedido
novo. Se reabrisse sem checar o dado, o lead voltaria à fila a cada 5 minutos para receber **a mesma
recusa** — no CNPJ inválido a Receita recusaria de novo, e no lead 751 o gatilho do endereço também,
porque ali o que falta é a RUA e **a API não tem campo para ela**.

Por isso o `forca_enviado`: um retrato de `cnpj`, `email`, `whatsapp`, `cep` e `numero` — as cinco
coisas que o corpo aceita. A retomada compara o retrato com os dados de hoje; mudou alguma, reabre.

- **Lead sem retrato não é reaberto**, de propósito. Sem saber o que foi enviado, "mudou" seria
  chute. Os seis de agora ganharam o retrato na primeira passada e passam a participar daqui para a
  frente.
- **Teto `forca_retomar_max` = 2.** Se o lojista corrige duas vezes e não passa, o problema não é o
  dado — e alguém tem de olhar.
- **`?acao=retomar` é prévia pura**, nunca escreve. `?lead=N` dispensa a comparação e é o destravar
  à mão.
- `forca_retomar_ativo` nasce **`sim`**, e aqui isso é defensável contra a regra de 16/09 porque
  **esta função não manda mensagem nenhuma**: ela grava diagnóstico e limpa colunas. A mensagem que
  sai depois é o link, que tem as travas dele (`forca_link_enviar`, janela de 36h).

**A cadeia fecha sem a Nina precisar saber de nada**, e é por isso que o `copiloto-lead` não
precisou ser publicado: o `cnpjDoTexto()` **já grava sozinho** o CNPJ que o lojista escrever na
conversa. Então lojista corrige → a Nina grava → a `forca-detalhe` vê que mudou → reabre → a
`forca-cadastro` abre o pedido → o link sai. **Lição 469** cobre o lado dela: receber, repetir o
número para conferência, e **parar** — não chamar `link_pedido` de novo, não prometer hora, e nos
dois casos sem campo na API (Inscrição Estadual e endereço) chamar `passar_comercial` em vez de
prometer reenvio.

**O que continua sem solução, e é pergunta para o time da `vendas.nitron.com.br`:** o corpo aceito é
`cnpj, contato, email, whatsapp` + `entrega{cep, numero, complemento}`. **Não há logradouro e não há
Inscrição Estadual.** Enquanto não houver, o MEI de cidade com CEP único (lead 751) e os quatro
barrados na IE dependem de alguém concluir o cadastro à mão — nenhuma automação resolve.

**Nota de encoding:** a mensagem da Receita chega em latin1 e grava `O n?mero do CNPJ`. A do Oracle
vem em UTF-8 correta. É da origem, não nossa; o sentido se lê, mas não é bom para colar em e-mail.

### O aviso ao lojista passou a ler o DETALHE — e a Isenção não tem como ser mandada (23/11)

Duas perguntas do gestor no mesmo minuto: *"Tem como eu mandar por aqui quando for Isento para
continuar o pedido?"* e *"E esse que o CNPJ ou Endereço esta errado, sabendo do erro tem que passar
para o cliente"*.

**A segunda era um furo meu, e ele estava na `forca-avisar` v5.** O `classificar()` lia só o
`forca_erro` — e nas duas causas do ERP esse campo traz sempre o mesmo texto genérico ("A Nitron
recusou o cadastro ou o pedido por uma regra interna"). Resultado: as duas caíam em **`nosso`**, a
categoria do "é do nosso lado, já está com a nossa equipe". O lead 735 recebeu exatamente isso
quando bastava ele conferir um dígito do CNPJ. Com o `forca_erro_detalhe` gravado pela
`forca-detalhe`, a v7 lê **erro + detalhe** e ganhou duas categorias:

| categoria | o que o detalhe diz | o que a Nina manda |
|---|---|---|
| `cnpj_dv` | `Receita Federal: O n?mero do CNPJ informado n?o ? um n?mero v?lido.` | "parece faltar ou sobrar um dígito, me manda de novo" |
| `endereco` | `ORA-20101: O Endereço do parceiro deve ser preenchido` (gatilho `TRG_INC_TGFPAR_NIT`) | "o CEP é de uma região inteira, não veio a rua — me manda rua, número e bairro" |

**A chave `forca_aviso_tipos` tinha a lista velha no banco e teria filtrado as duas categorias
novas.** O padrão no código não vale quando a linha existe — mudar a lista é UPDATE, e foi feito.
Vale para toda chave que é lista: o código novo não alcança o banco antigo.

**Os dois foram reavisados com o texto certo** (735 `cnpj_dv`, 751 `endereco`), limpando
`forca_aviso_em` e chamando `?lead=`. Foi segunda mensagem na mesma conversa, de propósito: sem ela
o 735 nunca corrige o CNPJ e o 751 nunca manda a rua.

**E dois textos prometiam o que o sistema não cumpre — consertados antes de sairem.** `ie` e
`endereco` diziam "me manda que eu retomo o pedido de onde a gente parou". Nos dois casos **a API
não tem campo** para o dado, então quem conclui é uma pessoa: era promessa sem nada atrás, o erro de
16/09 em escala menor. Hoje dizem "eu já encaminho para completarem o seu cadastro", que é o que de
fato acontece. **No `cnpj_dv` a promessa de retomada é verdadeira** e por isso a frase lá é outra: o
`cnpjDoTexto` grava sozinho e a `forca-detalhe` reabre o pedido. Nenhum lead de IE chegou a receber
o texto velho — os quatro estão fora do corte `forca_aviso_desde`.

### A sonda de campo: a API ACEITA campo extra, e é por isso que o teste não prova nada

Para responder "tem como mandar a Isenção?", a `forca-teste` v7 ganhou uma sonda em `teste: true`:
manda um corpo com o campo de interesse (`inscricao_estadual`, `ie`, `ie_isento`,
`entrega.logradouro`) e **outro com um campo que certamente não existe** (`zzz_campo_que_nao_existe`).
A leitura só fecha com o controle: se o controle fosse recusado e o candidato passasse, a API
validaria campos extras e conheceria o candidato.

**Medido em 23/11: o controle PASSOU** (`passaria: true`). Ou seja, a API aceita qualquer campo a
mais **em silêncio** — então mandar `inscricao_estadual` não prova nada e, muito provavelmente, é
descartado. **Não dá para mandar a IE pela API, e não dá para provar o contrário daqui.** Confirmar
é pergunta para o time da `vendas.nitron.com.br`, não teste nosso.

**De brinde, um achado que muda como se lê uma recusa: `CNPJ_NAO_ENCONTRADO` é intermitente.** Nas
duas rodadas da sonda o **mesmo CNPJ** passou três vezes e foi recusado na quarta, com
*"Este CNPJ não existe na Receita Federal"* — é a consulta à Receita falhando por excesso de
chamadas, como a BrasilAPI em 03/11. O aviso interno da categoria `cnpj` passou a dizer isso com
todas as letras: **antes de cobrar o lojista, reconferir**. O `cnpj_dv` não tem esse problema — ali
a conta do dígito é local e determinística.

### O caminho que EXISTE para o lead travado na IE, e ele passa por uma pessoa

A API recusa criar o parceiro sem IE, mas **não recusa aproveitar um parceiro que já existe**: em
cliente antigo ela devolve `cadastro: "aproveita"` e o gatilho do Oracle nunca dispara, porque não
há INSERT. Então a sequência que funciona é:

1. alguém cria/completa o cadastro **no Sankhya**, com a IE (ou ISENTO) e o endereço — o MCP daqui é
   somente leitura, e a API não tem os campos, então **esta etapa é humana e não tem como ser
   automatizada**;
2. o gestor avisa, e eu reabro com `forca-detalhe?lead=N`, que dispensa a comparação de dados;
3. a `forca-cadastro` abre o pedido na rodada seguinte (5 min) e o link sai sozinho.

**Conferido em 23/11: nenhum dos CNPJs travados existe em `AD_VW_COM_CADCLIENTES`** — o cadastro
manual não foi feito para nenhum dos quatro da IE nem para o lead 751.

**As lições da Nina já cobriam os dois casos novos e não precisaram mudar:** a **445** manda receber
a IE (inclusive "é isenta"), repetir para conferência, chamar `passar_comercial` com o dado no resumo
e **não** prometer hora; a **469** separa o que reabre sozinho (CNPJ, CEP, e-mail) do que depende de
pessoa (IE e endereço) e proíbe prometer reenvio nesses dois; a **451** cobre a continuação da
conversa. Foi o primeiro caso em que a regra nova chegou e o prompt já estava certo.

### O reenvio do aviso corrigido mandou DUAS mensagens contraditórias ao mesmo lojista (23/11)

Erro meu, e a mecânica merece registro porque se repete em qualquer reenvio.

Ao reavisar os dois com o texto certo eu limpei `forca_aviso_em` e disparei `?lead=`. O que eu não
conferi foi **quando** aquela marca tinha sido escrita. No lead 751 ela era das **09h00 daquela
mesma manhã** — o cron `forca-avisar-20min` abre às 9h de SP e tinha acabado de mandar o texto
genérico da categoria `nosso`. Então ele recebeu:

| hora | o que chegou |
|---|---|
| 23/11 09h00 | *"o nosso sistema nao conseguiu concluir o cadastro. Isso e do nosso lado, **nao do que voce me mandou**"* |
| 23/11 10h27 | *"faltou o endereco completo: **o CEP que voce me passou** e de uma regiao inteira"* |

As duas se contradizem, com 1h27 de intervalo. No lead 735 o mesmo reenvio foi inofensivo porque a
marca dele era de **21/11**, dois dias antes.

**A regra que faltou: antes de limpar uma marca de envio para reenviar, leia a marca.** Ela diz se o
sistema acabou de falar. O reenvio só é seguro quando a mensagem anterior é antiga o bastante para
não parecer correção de si mesma na mesma tela — ou quando o texto novo assume a anterior.

### O lojista da landing que NUNCA escreveu também recebe o aviso — e para ele é a primeira palavra

Conferido na conversa inteira do 751: **não há uma única mensagem `inbound`**. Ele preencheu o
formulário, a ponte criou contato e lead, o pedido foi tentado e barrou — e as **duas** mensagens
acima são tudo o que já existiu naquela conversa. "Vim te dar um retorno" como primeira frase, sobre
um problema, para quem nunca falou com a gente.

Não é defeito do aviso: calar seria pior, e foi justamente a ordem de 18/11. Mas é um caso que o
texto não previu — ele foi escrito para quem está esperando o mix depois de conversar. **Decisão do
gestor:** ou o aviso ganha uma abertura própria para lead que nunca escreveu, ou segue assim.

## "Por que não teve venda nenhuma?" — medido em 24/11, e o funil quebra em DOIS lugares

Pergunta do gestor. O funil inteiro, contado:

| etapa | quantos |
|---|---|
| pedido aberto no ERP pelo Força | **50** (22 da rodada de 17/11 + 28 do fluxo real) |
| link entregue por Zaptos | **28** |
| CNPJ virou cadastro de verdade no Sankhya | **49 de 50** (o que falta é o CNPJ inválido da Neide) |
| cliente com PEDIDO no Sankhya | **3** |
| cliente com NOTA | **0** |

### Quebra 1 — ninguém concluiu na tela do Força, e os 3 pedidos vieram por OUTRO caminho

Os 3 que têm pedido são **DOMA CONCEPT (10/11, R$ 6.087,36)**, **VIANA DISTRIBUIÇÃO (18/11,
R$ 9.045,15)** e **SIMONI GRÁFICA (23/11, R$ 8.061,00)** — e os três estão com a **vendedora MONICA
(codvend 178)**, TOP 3100, tabela 194. Nenhum é pedido montado pelo lojista na tela.

**A prova de que ninguém concluiu sozinho:** o vendedor **AUTO ATEND. (codvend 67)**, que é como o
pedido de autoatendimento entra, tem **2 pedidos desde 01/10, somando R$ 178,68**, os dois no
dia 01/10. Depois disso, nada. Os 137 pedidos de novembro nas tabelas 194/195 estão todos com
representante ou vendedor interno com nome.

**Duas correções ao que este arquivo dizia, e as duas eram minhas:**
1. **O 1711837 NÃO existe como pedido de venda.** Eu escrevi em 18/11 que ele estava em
   `AD_VW_COM_PEDIDOS` como "COSTA & SILVA, codparc 230368, PENDENTE, 56 itens, R$ 10.071,44".
   Conferido em 24/11: o número não aparece na view, nem por `NUNOTA`, nem por data, **e o codparc
   230368 não tem pedido nenhum** — só o cadastro, de 17/11. Aquele detalhe veio da resposta da API
   do Força, não da view, e eu o registrei como se fosse do Sankhya.
2. **O GET do protocolo NÃO devolve `situacao`.** Lido em 10 protocolos: volta `status: "pronto"`,
   `pedido`, `validade` e um objeto `tempos` — e `situacao` vem **null** em todos. Então **continua
   não havendo como saber daqui se o lojista abriu o link**, e as etapas Montando/Enviado/Faturado
   do pipeline seguem sem sinal. A linha que dizia o contrário está errada.

### Quebra 2 — o pedido que ENTRA não é faturado, e isso não é do nosso fluxo

Novembro inteiro, tabelas 194/195:

| situação | pedidos | valor |
|---|---|---|
| **PENDENTE** | **137** | **R$ 731.441,54** |
| FATURADO | 37 | R$ 206.125,37 |
| encerrado sem faturar | 4 | R$ 908,64 |

**79% dos pedidos do canal estão parados sem nota.** Os 3 do nosso fluxo (R$ 23.193,51, faturado
zero) estão nessa fila, inclusive o da DOMA CONCEPT, que é de **10/11 e já tem 14 dias**. Logo,
"não teve venda" tem uma causa que não é do lead e nem da Nina: **o pedido entra e não vira nota.**
Isso é conversa com o comercial, e é o maior número desta página.

### O que acontece na conversa depois do link: ele cala

Lidas as conversas dos quatro links mais antigos. O do **Evandro (lead 693)** é o retrato:

- 19/11 18h27 ele escreve; 18h30 a Nina pede CNPJ + CEP + e-mail **numa frase só**;
- 18h38 ele manda **os três**, completos, sem reclamar;
- 18h55 o link sai, com mínimo, 10% e validade — **28 minutos** do primeiro "oi" ao acesso;
- 20/11 08h06 *"Conseguiu abrir direitinho?"* · 21/11 08h06 *"Ficou alguma dúvida de como montar?"*
  · 24/11 09h06 mais uma.
- **Ele nunca respondeu nada depois do link.**

Império Celca e Pedro Carvalho: igual. Só a Livraria Universitária respondeu, e para dizer que ia
ver com calma. **É amostra de 4, não contagem dos 28** — mas os quatro têm a mesma forma: o dado
chega fácil, o link sai rápido, e o silêncio começa exatamente ali.

- **A NINA NÃO SABE QUE O LINK JÁ SAIU — e isso aparece na cara do lojista.** Hoje ela escreveu ao
  Evandro *"já consigo montar aqui a lista de preço único pro seu ramo (...) Quer que eu te mande?"*
  — **cinco dias depois de ter mandado o acesso**. E ao Carlos: *"o pedido #1714500 já tá ali montado
  do seu jeito"*. O toque de seguimento **não lê `forca_link_em`**: ele conta tempo desde a última
  mensagem e improvisa a oferta. Oferecer o que já foi entregue ensina o lojista que aquilo que ele
  tem na mão não é o que ele precisa. Consertar mexe no `copiloto-lead`.
- **O que eu quase reportei como defeito e NÃO é:** o "monta do seu jeito, quando você conclui entra
  um vendedor nosso que abre tabela e condição que eu não libero" é a **lição 347**, palavra por
  palavra, ordem do gestor em 22/10. Conferido antes de falar — e por isso não virou acusação.

### Os "137 pendentes" eram meu erro de leitura — e o resíduo real é UM pedido de rede (24/11)

O gestor perguntou do que eram. Medindo direito, **duas coisas que eu disse na mensagem anterior
estavam erradas**, e as duas pelo mesmo motivo: li a view sem lembrar do que ela é.

1. **`SITUACAO` em `AD_VW_COM_PEDIDOS` é POR ITEM, não por pedido.** Um pedido com parte faturada e
   parte pendente conta nas duas linhas. Agrupando por `NUNOTA` em vez de por item, novembro na
   tabela Gestor tem **153 pedidos, não 178**: 37 já faturaram (todo ou parte), 116 nunca faturaram.
   Toda contagem de pedido nessa view tem de ser `GROUP BY NUNOTA` primeiro.
2. **"79% parado sem nota" é leitura errada do mesmo número.** Pendente é o estado NORMAL de pedido
   recente. A prova está na idade: **nenhum pedido com menos de 8 dias tem um centavo faturado**, e
   a idade média dos faturados (14,6 d) é o DOBRO da dos pendentes (7,5 d). Não é fila parada — é
   carteira andando, com um piso de ~8 dias até a primeira nota.

**E o pendente resolve.** Medido nos meses que já maturaram, tabela Gestor:

| mês | pedidos | faturaram | nunca faturaram | valor parado |
|---|---|---|---|---|
| set/26 | 96 | **96 (100%)** | 0 | R$ 0 |
| out/26 | 173 | 145 (84%) | **28** | **R$ 253.954,10** |
| nov/26 | 153 | 37 | 116 | (ainda maturando) |

**O resíduo de outubro tem dono, e é quase tudo UM pedido só.** Dos 28: **22 são do vendedor COSTA,
todos lançados em 31/10, todos para a mesma rede** — AKI TEM Utilidades / AKI TEM Bem Barato / DM
Minimercado, loja por loja, somando **R$ 188.522,72** (74% de todo o valor parado). Os outros seis
são avulsos: BUYSELL (R$ 44.804,52, Paulo Dresch, 22/10), Quase Tudo Para Ti, GEGE, DB Meteoro,
Itaquera e Adriana Pinheiro.

**Não é trava de crédito:** dos 116 pendentes de novembro, **zero cliente bloqueado** e só **2 com
título vencido**. Os pendentes estão espalhados por 15+ representantes (Edson 22, Carlinhos 15,
Costa 13), que é carteira de rua normal.

**O que isso muda na resposta sobre "não teve venda nenhuma":** a quebra 2 que eu descrevi como
"o pedido entra e não vira nota" é **menor e mais específica** do que eu disse. O faturamento
funciona; o que existe é um piso de 8 dias e **um lote de rede de 31/10 parado há 24 dias**. Essa é
a pergunta para o comercial — não "por que 137 pedidos estão parados", e sim **"o que aconteceu com
o pedido da rede AKI TEM de 31/10"**.

**A lição de método, que é a terceira vez que aparece:** número grande e redondo que explica tudo
merece um controle antes de virar diagnóstico. Aqui o controle foi comparar com o resto da empresa
(246 pendentes contra 168 faturados — mesmíssima forma) e com os meses já fechados. Sem isso eu
teria entregue ao gestor um incêndio que não existe.

### Onde os leads do link pararam, por que, e o que NÃO dá para ver (24/11)

Pergunta do gestor sobre a coorte do link do Força: onde pararam, por quê, viraram oportunidade.

**Viraram oportunidade — todos.** Pipeline **Leads das Campanhas**, 64 cards:

| etapa | cards |
|---|---|
| Lead Novo | 3 |
| Dados completos | 7 |
| Pedido aberto no Força | 22 |
| **Link entregue** | **32** |
| Montando o pedido · Pedido enviado · Ganho — faturado · Representante ou Clube | **0 em todas** |

**A fila inteira para em "Link entregue" — e isso é metade medição, metade cegueira.** As três etapas
seguintes **não têm sinal nenhum** (já estava escrito aqui, e agora dói): dependem do `AD_STATUFORCA`
do Sankhya, que não está em view liberada, e o GET do protocolo devolve `situacao: null`. O card não
avança porque **nada o empurra**, não porque sabemos que o lojista parou.

**6 dos 34 com link NUNCA escreveram uma única mensagem** — 5 da landing e 1 orgânico, contado em
`ultima_msg_id is null`. A **Karla (lead 727)** é o retrato: cadastro na landing 21/11 10h20, link
entregue 10h30, e **a última mensagem da conversa é o próprio link**. Para esse grupo o link não é
"o passo seguinte da conversa" — é a primeira e única coisa que a Nitron já lhes disse. Mesma forma
do lead 751. Na landing isso é **5 em 11**; no orgânico, 1 em 23.

**Os outros 28 conversaram, e o padrão é um só** (lidas 7 conversas): entregam CNPJ + CEP + e-mail
sem reclamar, recebem o link em minutos, e o silêncio começa exatamente ali. Só a Livraria
Universitária respondeu, para dizer que ia ver com calma.

**12 foram cutucados com "conseguiu abrir?" e ninguém respondeu** — nos que li. A Maria (709) tem a
cutucada de 21/11 como última mensagem da conversa; o Regis (729) levou mais um toque hoje de manhã
e segue mudo desde 21/11.

**O QUE NÃO DÁ PARA VER, E É O BURACO QUE IMPORTA: se eles abriram o link.** A página é do domínio
deles (`vendas.nitron.com.br/link/<hash>`), não passa por nada nosso; o GET do protocolo devolve
`situacao: null`; o `AD_STATUFORCA` não está liberado. Então **não dá para distinguir "não abriu" de
"abriu e desistiu na tela"** — e as duas causas pedem conserto oposto: a primeira é problema de
mensagem, a segunda é problema de página. Qualquer mexida antes de ter esse sinal é chute.
**É a única coisa que vale pedir ao time da `vendas.nitron.com.br`:** o `situacao` no GET, ou a view
com o `AD_STATUFORCA`. Com isso o pipeline também destrava as três etapas mortas.

**O "já tá valendo no seu carrinho" NÃO é defeito — eu reportei como se fosse, e o gestor
desfez na hora.** Eu tinha escrito aqui que a Nina estava afirmando estado que não conhece, citando
o *"esse desconto de 10% acima de R$ 5.000 já tá valendo no seu carrinho, somando sozinho"* dito ao
Regis. A resposta dele em 24/11: *"Ela pode falar isso sim, é real, se o mix da pessoa dar mais de
5mil, ele tem os 10% de desconto (...) Ela pode continuar falando normal."*
**E ele está certo: a regra é verdadeira independente de a página ter sido aberta.** Quem compra
acima de R$ 5.000 leva os 10%, e dizer isso não é afirmar que existe carrinho montado — é descrever
a condição. Confundi *a regra de desconto* (que ela conhece e pode repetir) com *o estado da tela*
(que ela não conhece). A regra que continua valendo é a estreita: **não afirmar que ele ABRIU, que
MONTOU ou que o pedido está pronto**; falar dos 10% é permitido e está em seis lugares do sistema
de propósito.
O que **sobra** do achado é só isto, e é real: o toque de seguimento não lê `forca_link_em`, então
ela pode oferecer o que já foi entregue ("quer que eu te mande?" cinco dias depois de mandar).
Consertar mexe no `copiloto-lead`.

## A reabordagem de quem recebeu o link e não fechou (`forca-perguntar`, 24/11)

Ordem do gestor, depois de ler a medição da coorte: *"Quero que volte a reativar essa galera por
mensagem perguntando o motivo do não fechamento, se precisa de algo ou não. Qualquer um que
responder você deve me informar no whatsapp que eles responderam (...) Talvez perguntar se ele quer
o contato de um vendedor?"*

Função nova, **duas passadas numa só** (`?acao=perguntar|ler|tudo`, `&dry=1` em qualquer uma), tabela
de apoio nenhuma — tudo em colunas novas de `copiloto_lead` (`forca_perg_em`, `forca_perg_vezes`,
`forca_perg_texto`, `forca_perg_erro`, `forca_perg_resp_em`, `forca_perg_resp`,
`forca_perg_aviso_em`). Cron `forca-perguntar-20min` (jobid **274**, `*/20 12-22 * * 1-6`) chama
`?acao=tudo`: **lê primeiro, pergunta depois**, que é um cron a menos disputando as 60 conexões.

- **Por que não é a `forca-cutucar`, que cutuca este mesmo público.** São dois relógios e duas
  perguntas. A cutucada é de **45 minutos** e pergunta "conseguiu abrir o link?" — é sobre a tela.
  Esta é de **dias** e pergunta "o que pesou pra não fechar, precisa de alguma coisa?" — é sobre a
  venda. E só esta avisa o gestor. Misturar faria um teto corromper o outro, e a cutucada está no ar
  atendendo lead desde 18/11.
- **A pergunta NÃO afirma que ele não pediu**, e isso não é preciosismo: não dá para saber. O sinal
  seria o `AD_STATUFORCA` ou o `situacao` do GET do protocolo, que volta null. Então ela pergunta
  **se** ele chegou a fechar — frase que continua verdadeira se ele já tiver enviado o pedido.
- **O vendedor é OFERTA, não promessa de hora.** Quem aceitar cai na `passar_comercial`
  (**lições 474 e 475**, que entram sem deploy): ela abre a tarefa, diz que passou, e **não** marca
  hora nem promete nome de vendedor. A 475 trata o motivo que ele der como informação, não como
  objeção para rebater — e proíbe oferecer desconto ou condição que não existe.
- **As travas, e o que cada uma segurou na prévia real de 24/11** (19 candidatos, 10 avaliados):
  `forca_perg_espera_h` (24h) tira quem recebeu o link hoje — são 8 dos 35, e esses estão com a
  cutucada; `forca_perg_silencio_h` (24h) tirou **2** cuja conversa estava viva (quem atende ali é o
  `copiloto-lead`); o **teto de 2 espontâneas em 24h, contado na conversa do CRM**, tirou outros
  **2** (Pedro 718 e Katiani 722, com 3 cada); `forca_perg_max`=1 garante uma pergunta por lead; e
  o **dedupe por CNPJ** existe porque o mesmo lojista tem duas linhas (765 e 766, Lucas Moraes,
  mesmo CNPJ e mesmo pedido 1715623).
- **`forca_perg_pular` nasce com o 689** (SIMONI) — o único da coorte que já comprou. Perguntar a
  quem comprou por que não comprou é o pior erro possível aqui, e a função não tem como saber:
  pedido concluído não aparece em view liberada do Sankhya.
- **O teto de varredura da leitura (`forca_perg_ler_scan`, 15) é limite de INFRAESTRUTURA.** O
  contador de lote só anda quando ACHA resposta, então sem ele uma fila de 40 leads custa 80
  chamadas ao GHL e a rodada morre em `IDLE_TIMEOUT` (150s). A leitura olha do mais recente para o
  mais velho, porque resposta quase sempre chega nas primeiras horas.
- **O aviso ao gestor leva a pergunta E a resposta, com o CNPJ em linha própria**, para quem tem
  `avisar=true` em `copiloto_responsaveis`, deduplicado por telefone — o mesmo molde da
  `forca-avisar`. Chave própria (`forca_perg_aviso_ativo`, nasce `sim`), independente da pergunta.
- **O texto de reserva saiu de verdade, e por isso ganhou acento.** Na primeira rodada a chamada ao
  modelo falhou no lead 706 e o lojista recebeu *"Voce chegou a fechar"* sem acento. O reserva
  existe para falha do modelo não virar silêncio — mas ele é texto que chega na tela de alguém, não
  log.

**Primeira rodada real: 3 perguntas em 24/11, 14h47–14h49, zero recusas** (Carlos 706, Maria 709,
Andrey 712). Restam ~16 na fila, que o cron drena a 3 por rodada.

Ligadas: `forca_perg_ativo='sim'` (ordem explícita do gestor) e o cron 274 — **as duas**, que é a
regra de 16/09. Desligar qualquer uma é UPDATE ou `cron.alter_job(274, active := false)`.

### A primeira rodada do cron achou DOIS defeitos meus, e os dois já eram lição deste arquivo

15h00 de 24/11, 17 candidatos avaliados, **1 envio e ele foi recusado**:

1. **"Sem conversa no CRM" era o GHL falhando, não a realidade** — `conversa()` devolvia `null` tanto
   quando o GHL dizia que não há conversa quanto quando ele **não respondia**. Os leads 702 e 722
   vieram "sem conversa no CRM" na mesma tarde em que a prévia das 14h47 tinha lido a conversa dos
   dois. É palavra por palavra a lição de 17/11 (`sd?.opportunities || []` transforma erro em fato),
   cometida de novo 7 dias depois. Hoje a função separa `{erro}` de `null` e o motivo do pulo diz
   `o GHL nao respondeu (HTTP n)`. O `try/catch` entrou junto: sem ele, um timeout de 20s num lead
   abortava a **rodada inteira** pelo catch de fora.
2. **Recusa TÉCNICA queimava a única pergunta.** O lead 721 levou `bind nao aceito — texto nao
   enviado`; como a marca é gravada ANTES do envio e o teto é 1, ele sairia da fila **para sempre
   sem ter recebido nada**. É a doença do `ultima_msg_id` (06/11) na direção oposta. E o conserto
   óbvio ("limpar em toda recusa") continua errado pelo mesmo motivo de lá: `dono_divergente`
   significa que alguém do time assumiu a conversa, e ali a recusa está CERTA. Hoje só a recusa
   técnica volta para a fila, com contador próprio (`forca_perg_tent`, teto
   `forca_perg_tent_max`=3) para não virar laço. O 721 foi devolvido à mão, com a tentativa contada.

**Também medido na mesma hora: o `pg_net` está com timeout de DNS de novo** — 46 de 491 requisições
(9%) em 30 min, o mesmo sintoma de 12/11. Não derrubou a rodada, mas é a explicação mais provável
das duas falhas acima e vale olhar antes de culpar função.

## O 5o e-mail da Nitron-Mob: as outras quatro referencias (24/11)

Pedido do gestor: *"lembra do email no nitron mob que falamos na semana passada? Quero criar uma
sequencia daquele email, faca e gere o HTML para podermos dar sequencia"*. Fonte:
`app/nitronmob-email5.html`.

**O angulo fecha as treze.** O 4o explicou as NOVE prateleiras; este explica **as outras quatro**, que
nao sao prateleira: a Arara de Roupas (850), os dois Organizadores Multiuso (851 e 852) e o Kit
Suporte Decorativo M (853). Tres blocos, porque os dois Organizadores vao no mesmo card — o P e o G
sao a mesma peca em duas alturas.

- **Olhei as quatro FOTOS antes de escrever a copia.** Descrever peca que nao se viu e como se
  inventa caracteristica. A arara tem barra de cabide em cima e prateleira vazada embaixo; o
  Organizador P tem dois niveis na altura de um banco e o G tem quatro na vertical; o Kit Suporte sao
  duas bases com pe alto e pegada pequena. Nada disso estava escrito em lugar nenhum do projeto.
- **O nome publicado vence o do Sankhya, de novo.** No ERP a 851 e a 852 sao `SAPATEIRA PEQUENA` e
  `SAPATEIRA GRANDE`; os e-mails 1 e 3 publicaram **Organizador Multiuso P e G**, e e isso que vale.
  O calcado entra como o USO (que e verdade e esta na foto), nao como o nome.
- **Nenhum numero e novo.** Os oito valores (preco de fabrica e revenda das quatro) sao os do 1o e do
  3o e-mail, conferidos linha a linha. Os dois unicos numeros calculados sao a soma: **um fardo de
  cada uma das quatro = 16 pecas = R$ 1.431,92, contra R$ 2.839,84 na etiqueta sugerida** (1,98x).
  Nao fala de desconto, de R$ 5.000 nem de pedido minimo — o pedido passa pelo Forca de Vendas e
  quem confirma condicao e o representante, igual ao 4o.
- **O recap diz "no e-mail passado voce viu como escolher o tamanho"**, e isso so entrou depois de
  o gestor confirmar que o 4o saiu. A primeira versao evitava a continuidade porque eu achava que o
  4o estava parado — ficava correta e mais fraca. **"No e-mail passado" em vez de "semana passada"**
  de proposito: eu nao consegui datar o disparo, e a frase precisa continuar verdadeira sem a data.
- **As cinco conferencias do 19/11, todas feitas:** descadastro aparece **uma vez e dentro do
  `href`**; maior palavra visivel **14 caracteres**; os unicos valores em R$ no texto sao os dez
  conferidos; as quatro imagens respondem **200**; e os **quatro cenarios de render** passam sem
  estouro horizontal e sem imagem quebrada — com `<style>` a 640 e 555px, e **sem o bloco `<style>`**
  a 555 e 380px (2.632 a 2.940px de altura, contra 2.976 do 4o).

**EU DISSE QUE O 4o NAO TINHA SAIDO. SAIU — PELO CRM, E E A SEGUNDA VEZ QUE EU ERRO ESSA MESMA
PERGUNTA.** O gestor corrigiu em 24/11: *"Foi enviado o 4 pelo CRM sim"*. Em 19/11 eu tinha afirmado
o mesmo sobre o 3o e tambem estava errado. **A regra que sai daqui e dura: nunca afirmar que uma
campanha do CRM nao saiu.** Nenhum instrumento daqui prova isso.

O que eu tinha, e por que nao bastava:
- `nitronmob_envio4` **vazio** e `nitronmob4_ativo='nao'` — correto, e **irrelevante**: essa tabela e
  dessa chave so sabem do envio por API. Campanha do CRM nao passa por elas **de proposito**, por
  ordem do proprio gestor em 12/11.
- **nenhum pico de volume** no `export-messages-by-location` na janela 19–24/11 (~1.045/dia, a linha
  de base, contra os 5.147 num dia que o 3o fez). Foi isso que me convenceu — e e exatamente o erro:
  **tratei ausencia de pico como prova de ausencia de envio**. Nao sei por que o pico nao apareceu;
  nao achar nao e o mesmo que nao haver, e enquanto a causa for desconhecida o volume diario **nao
  serve de prova negativa** (como atalho para confirmar um envio que se sabe que houve, continua
  valendo).
- Conferido depois na conversa de um contato com a tag: os campos de data discordam entre si
  (`lastMessageDate` de 05/11 e `lastChannelAccountAt` de ~19/11 no mesmo contato), entao nem a
  conversa data campanha com seguranca.

**Como perguntar certo da proxima vez:** quem dispara pelo CRM e o gestor — a pergunta e para ele, em
uma linha, antes de qualquer varredura. Medir serve para saber **quanto** e **com que resultado**
(abertura e clique, que so a campanha do CRM tem), nao para saber **se**.

**Para disparar o 5o faltam tres coisas**, nenhuma delas feita: assunto, a arte em `nitronmob_arte`
(nome `email5`) e a maquina — ou um `nitronmob-disparar5` no padrao provado do 2o, ou a tag no CRM
como o 3o fez. **Campanha do CRM tem relatorio de abertura e clique; envio por API nao tem** (a ordem
de 12/11), entao o caminho do CRM continua sendo o melhor para medir.

### A PRIMEIRA RESPOSTA DA REABORDAGEM, e ela nao e sobre preco (24/11)

8 perguntas no ar, **1 resposta em 28 minutos**: o lead 744, NLALFA IMPORTS LTDA (CNPJ
57.263.141/0001-14, Sao Paulo/SP, pedido 1715011, veio da landing do Google). Ele tinha levado a
cutucada em 23/11 e ficado mudo; a reabordagem saiu 24/11 15h22 e as 15h50 ele escreveu quatro
mensagens seguidas:

> "boa tarde" · "olá" · **"estive comparando valores e fazendo pesquisa de mercado, mas vi que vcs ja
> vendem em mkt"** · **"ai nao consigo competir"**

**A objecao NAO e "o preco esta caro" — e CONFLITO DE CANAL:** ele diz que a propria Nitron vende em
marketplace e que por isso ele nao tem como competir. Isso nao e pessoal dele e vai voltar; e
pergunta de estrategia, e quem responde e o gestor.

**O que da para medir daqui, e o controle que valida a medicao:** em `AD_VW_COM_VENDAS`, as 13 refs
do Mob tem **ZERO venda com `TIPO_NEGOCIACAO = 'VENDA SITE'`** desde 20/08 — as 11 formas que
aparecem sao todas B2B (30-60-90 e afins) mais `VENDA CLUBE NITRON`. **E o zero e real**: o controle
mostra que `VENDA SITE` existe e e enorme na mesma view — **3.903 notas e 5.083 pecas so em
novembro**, em outros produtos. Ou seja, a Nitron vende MUITO no varejo pelo site, **mas nao a linha
Mob**.
Logo: **"voces ja vendem o Mob em marketplace" nao se confirma nos nossos dados de venda** — mas a
impressao dele tem raiz plausivel (a Nitron vende varejo online em geral), e **nao da para saber
daqui** se o que ele viu era anuncio de um revendedor, outra linha, ou um canal que nao passa por
esta view. Nao afirmar nenhuma das tres.

**A Nina respondeu sozinha, e e o `copiloto-lead` fazendo o que deve** (a conversa voltou a ficar
viva, entao e dele). Ela mandou as 15h55, entregue. O texto diz: *"o preco que voce ve no marketplace
e canal varejo, outro publico e outra tabela — nao e o preco que voce pagaria comprando no atacado
pra revender"*, e no fim oferece o vendedor. Duas observacoes:
- a explicacao e **plausivel e nao tem numero inventado**, mas ela **afirma** uma coisa que nos nao
  medimos (que existe preco de marketplace do Mob e que ele e de outra tabela);
- o fecho *"ver a melhor condicao junto com voce"* roca na licao 475, que proibe oferecer condicao
  que nao existe. Nao prometeu desconto, mas sugere que ha uma condicao melhor esperando.
**Decisao do gestor**, e a razao de estar escrito aqui em vez de eu mexer: nos dois casos de hoje em
que reportei texto da Nina como defeito, um era ordem dele e o outro ele desfez.

O aviso interno saiu para **Leonardo Lucas e Camyla Castro**, os dois `ok: true`, com a pergunta, a
resposta, o CNPJ em linha propria e o link da conversa — a maquina da reabordagem fez exatamente o
que foi pedida para fazer.

### A objecao de marketplace vira ARGUMENTO, e o motivo do preco continua proibido (24/11)

Ordem do gestor, lendo a resposta do NLALFA: *"A nina realmente deve falar de marketplace, mas
incentivar o cliente comprar pois sabemos que temos o menor preco... Numa dessas falar que o produto
no marketplace esta passando por uma queima de estoque do lojista talvez.... algo que faca sentido
para ela realmente finalizar"*.

**Licoes 476 e 477** (entram no prompt sem deploy, e nasceram em par de proposito — uma manda
argumentar, a outra diz com o que):

- **476 — ela fala de marketplace e PUXA O FECHAMENTO.** E a **excecao explicita a licao 475**, que
  manda acolher o motivo em vez de rebater; sem dizer isso com todas as letras, o modelo escolheria
  uma das duas (o erro dos "quatro lugares" dos R$ 3.500). A ordem e: reconhece a pesquisa de preco,
  diz que o preco dele e **de fabrica** (o menor da linha, autorizado pelo gestor) com os 10% acima
  de R$ 5.000, e **vira para a conta DELE** — a revenda sugerida e praticamente o dobro do custo,
  entao ele anuncia ate abaixo do que viu e ainda ganha. Fecha convidando a montar o pedido.
- **O "praticamente o dobro" e MEDIDO, nao retorica:** nas 13 referencias o fator revenda/custo vai
  de **1,896 a 2,011** (media 1,971) — **13 de 13** entre 1,9x e 2,0x. Sao os precos que o 1o e o 3o
  e-mail ja publicaram, entao ela nao esta abrindo numero novo.
- **477 — o MOTIVO do preco que ele viu continua proibido.** O gestor sugeriu a Nina dizer que o
  anuncio e "queima de estoque do lojista". **Nao coloquei**, e a razao e uma so: nos nao sabemos.
  Nao medimos aquele anuncio, nao sabemos quem anuncia nem por que. Se ele conferir e for outra
  coisa, a Nina mentiu para um lojista que ja chegou desconfiado — e e exatamente a forma do erro de
  16/09 (campo de cadastro virando permissao). Pelo mesmo motivo ela tambem nao diz que e revendedor,
  que a Nitron nao vende la, nem que e "outra tabela" (que foi o que ela improvisou sozinha as
  15h55).
  **O que eu medi, e que NAO autoriza a frase:** as 13 refs do Mob tem zero venda com
  `TIPO_NEGOCIACAO='VENDA SITE'` desde 20/08, com controle (VENDA SITE existe e fez 3.903 notas em
  novembro, noutros produtos). Isso diz que **a Nitron nao vende Mob no varejo pelo nosso ERP** — nao
  diz quem e o anunciante, e nao cobre canal que nao passe por nota nossa.
  **Para liberar a frase basta o gestor responder uma coisa: a Nitron vende a linha Mob em
  marketplace, sim ou nao?** Se nao vende, a Nina ganha um argumento MUITO mais forte do que a queima
  de estoque, e verdadeiro: *"esse anuncio nao e nosso; a Nitron nao vende essa linha no varejo"*.
  Enquanto a resposta nao vier, ela argumenta so com o preco de fabrica e a margem dele.

### O TOQUE DUPLICADO DE 28/10 ESTA VIVO, E HOJE ELE SAIU DUAS VEZES — medido em 24/11

A fila da reabordagem parou de andar: 8 perguntadas, **29 na fila e sete rodadas do cron 274 sem
mandar nenhuma**. O motivo nao e defeito da funcao — e a trava dela segurando o que vinha antes.
Na rodada das 17h20 (SP), dos 14 candidatos avaliados:

| motivo do pulo | quantos |
|---|---|
| **ja mandamos 3 a 6 mensagens espontaneas nas ultimas 24h (teto 2)** | **11** |
| ele escreveu ha menos de 24h — conversa viva, quem atende e o `copiloto-lead` | 2 |
| esta em `forca_perg_pular` (o 689, que ja comprou) | 1 |

**Tres leads apareceram com SEIS espontaneas em 24h** (733 Livraria Universitaria, 729 Regis, 762
Pauluck) — e ler a conversa explicou: **sao PARES de mensagem quase igual, com minutos de
diferenca.**

| lead | 1a mensagem | 2a mensagem | intervalo |
|---|---|---|---|
| 729 Regis | 23/11 08h33 *"a partir de R$ 5.000 esse desconto de 10% ja soma sozinho"* | 23/11 08h37 *"so emendando: da pra montar ja pensando em passar um pouco de R$ 5.000"* | **4 min** |
| 729 Regis | 24/11 09h10 *"Conseguiu deixar o carrinho do jeito que queria?"* | 24/11 09h11 *"ainda ta por ai? Lembrando que esse desconto de 10%..."* | **1 min** |
| 762 Pauluck | 24/11 09h03 *"com o pedido fechado a partir de R$ 5.000 aquele desconto de 10% ja entra sozinho"* | 24/11 09h08 *"ainda dou aquele toque: se preferir montar so com o que faz sentido"* | **5 min** |

**E exatamente o defeito que este arquivo registra como aberto desde 28/10** (StarLuz, lead 564, duas
mensagens com 3 minutos de diferenca): o `toques` do `copiloto_lead` so e gravado **depois** do
envio, que leva 12s de checagem de entrega, entao duas rodadas do cron de 5 em 5 min leem o contador
antes de a outra gravar. Nao era um caso isolado de outubro — **aconteceu duas vezes hoje de manha**,
em dois leads diferentes, e teria acontecido num terceiro.

O que isso muda na leitura: **a fila parada e a trava funcionando**, nao uma falha. Se o teto da
reabordagem contasse o nosso proprio contador em vez da conversa do CRM, esses 11 teriam recebido a
setima e a oitava mensagem. **Por isso todo teto novo conta na conversa do CRM** — e hoje foi a
primeira vez que essa escolha pagou sozinha.

**O conserto continua sendo gravar o `toques` ANTES de mandar, e continua mexendo no
`copiloto-lead`** (98 KB, atendendo lead, sem CLI). Decisao do gestor.

- **O `HTTP 429` do GHL na busca de conversa deixou de ser intermitente — virou CONTINUO.** As
  17h40 eu registrei "12 dos 15 numa rodada, zero em outras"; conferido as 19h20, as **cinco**
  rodadas seguintes tiveram 429 (7 a 9 por rodada, mais um `HTTP 503`). **Nao e o GHL inteiro:** a
  `forca-cutucar` das 19h15 leu as 16 conversas dela sem um 429. O que diferencia e o VOLUME — a
  `forca-perguntar` varre ate 15 leads com 2 chamadas cada, de 20 em 20 min, por cima do
  `copiloto-lead` (5 min), da cutucada (15 min) e das outras. A funcao trata isso como "o GHL nao
  respondeu (HTTP 429)" e **nao** queima a pergunta do lead; e a v4 fazendo o que foi consertada
  para fazer. Se persistir, o ajuste barato e baixar o `forca_perg_ler_scan` (UPDATE, sem deploy) —
  nao e decisao a tomar com uma tarde de medicao.
- **A fila da reabordagem NAO andou um unico lead em toda a tarde:** 8 perguntadas, a ultima as
  **15h41**, e a fila cresceu de 29 para **31** (links novos entrando). O cron fecha as 19h de SP,
  entao o dia acabou assim. **O que esperar de amanha:** dos 31, **10 ja estao com `toques`=2** e
  por isso nao levam toque novo — as mensagens de hoje vencem as 24h de manha e esses devem
  destravar. Os outros **21 ainda podem levar toque** (0 ou 1), entao a colisao com o teto se
  repete para eles. Nao e preciso mexer em nada para medir isso: basta conferir depois das 9h.
- **O Pauluck (762) disse "vendo so no marketplace" e NAO e a objecao do NLALFA.** Ele vende EM
  marketplace (e canal dele, nao queixa de concorrencia nossa) e a Nina respondeu certo: o mix serve
  para revenda em marketplace tambem. Nao confundir os dois casos ao responder a pergunta de
  estrategia que esta em aberto.

## A FILA NAO ANDAVA PORQUE EU CONTAVA O ENCANAMENTO COMO MENSAGEM (25/11)

Defeito meu, na funcao que eu escrevi na vespera, e ele explica os dois sintomas de ontem de uma
vez. **Cada envio real deixa TRES linhas `outbound` na conversa do CRM:** o `#contact_instance:Nina`,
o ack `[System]: Contact Instance Updated!` e o texto. Mais as linhas de atividade do funil
("Opportunity created/updated", `type: 28`), que tambem vem como outbound. O `espontaneasEm24h`
contava tudo — entao **UMA mensagem nossa ja marcava 2 ou 3 e estourava o teto de 2 sozinha.**

| o que o log dizia | o que era de verdade |
|---|---|
| Karla (727): teto estourado | UMA resposta nossa |
| Regis (729): "6 espontaneas" | 2 textos de verdade (os toques duplicados) + 4 linhas de encanamento |
| Jairo (783): "18 espontaneas" | ~6 mensagens de verdade |

**E os dois problemas se alimentavam.** Sem nada passar no teto, a rodada ia avaliando candidato
atras de candidato — 34 na fila x 2 chamadas ao GHL cada — ate o GHL devolver `HTTP 429` em 17 de
20. Ou seja: **o excesso de leitura cegava a propria rodada**, e eu tinha registrado o 429 como
causa quando ele era sintoma. O 429 que eu chamei de "continuo" nas cinco rodadas de ontem era isto.

**O que mudou (v5, publicada em 25/11):**
- `ehCano()` tira o `#contact_instance`, o `#switch`, o `[System]:` e as linhas de atividade da
  contagem. O teto de 2 volta a significar 2 mensagens de verdade.
- **`forca_perg_max_nossas` (3) e trava NOVA e separada**, e nasceu de um controle: pela regra de
  predecessor os dois toques duplicados do Regis contam como UMA espontanea so, porque o primeiro
  veio depois de um "Obrigado" dele e *parece* resposta. A regra esta certa no que mede
  ("responder nao e insistir"), mas ela nao mede CARGA. Esta mede, e e ela que impede a reabordagem
  de virar a terceira mensagem do mesmo dia.
- **`forca_perg_scan` (12)**: teto de conversas LIDAS por rodada, igual ao da leitura. Pulo barato
  (lista, CNPJ repetido) nao gasta chamada e nao conta.

**Conferido na previa real, logo depois de publicar:** 18 candidatos, **3 lidos**, 3 passando com
`espontaneas_24h: 0` e `nossas_24h: 0` (Evandro 693, Pedro 718, Antonio 702) — os mesmos que ontem
vinham "ja mandamos 3 espontaneas".

**O CONSERTO DESTRAVOU A FILA, MAS O 429 NAO SUMIU — e eu afirmei que tinha sumido.** A previa que
me convenceu rodava `?acao=perguntar` sozinha, com lote 3: ela leu 3 conversas e nao levou 429
nenhum. **O cron chama `?acao=tudo`**, que faz a LEITURA antes (ate 15 conversas) e so depois
pergunta (ate 12) — ate 27 leituras, ~54 chamadas ao GHL por rodada, de 20 em 20 min. Medido as
13h: **13 a 20 `HTTP 429` em TODAS as rodadas** da manha e do inicio da tarde.
**O erro de metodo e o mesmo de sempre, numa variante nova: eu medi com a ferramenta de prévia e
concluí sobre a rodada de produção, que faz mais do que a prévia.** Previa de uma passada nao prova
rodada de duas.

**O que o 429 custa, medido:** nada ate agora. A fila andou (11 -> 17 perguntadas, 6 no dia, **zero
erros de envio**) e **as tres respostas que existiram foram todas capturadas em horas** — NLALFA em
28 min, Alex em 2h, Karla em 15h. E degradacao da leitura, nao falha.
**Onde esta o desperdicio, e e estrutural:** das 15 vagas da passada de leitura, **14 sao leads ja
perguntados que nunca responderam**, relidos de 20 em 20 minutos durante **7 dias**
(`forca_perg_ler_dias`). Os dois ajustes possiveis sao UPDATE, sem deploy, e cada um tem um custo:
baixar `forca_perg_ler_dias` (7 -> 2) para de reler quem foi perguntado ha dias, mas **estreita a
janela do aviso ao gestor** — quem responder no 3o dia deixa de ser notado pela maquina (a Nina
responde do mesmo jeito, quem perde o aviso e o gestor); baixar `forca_perg_ler_scan` (15 -> 8)
corta chamadas, mas como a ordem e fixa (`forca_perg_em desc`) os mais VELHOS da fila **nunca** seriam
lidos. Por isso nenhum dos dois foi mexido: e escolha do gestor, e enquanto as respostas estiverem
sendo capturadas o preco de nao mexer e zero.

**A licao de metodo, e ela e irma da dos "137 pendentes":** numero que parece absurdo (18 mensagens
num dia) merece ser conferido na fonte antes de virar diagnostico. Eu li "6 espontaneas" ontem e
acreditei no numero porque ele batia com um defeito que EXISTE (o toque duplicado, que eu confirmei
lendo a conversa). O defeito era real; a contagem, nao. **Ter achado uma causa verdadeira nao
dispensa conferir a medicao que levou ate ela.**

### A primeira resposta por AUDIO, e o aviso ao gestor saiu escrito "ptt"

A Karla (727) — a lojista da landing que **nunca tinha escrito uma linha**, e para quem o link foi a
primeira e unica coisa que a Nitron disse — respondeu a reabordagem em 25/11 as **06h17**. Duas
mensagens, com 11 segundos de diferenca: o texto *"Quero saber mais sobre os produtos da Nitron."* e
**um audio**. A leitura pegava so a mensagem MAIS RECENTE, entao o aviso que saiu ao gestor as 09h00
trazia a resposta dela escrita **`ptt`** — que e como o ZaptosWPP marca nota de voz, e que nao diz
nada a quem le.

- Hoje o aviso leva **todas** as entradas depois da pergunta, e midia vai nomeada com o link para
  ouvir (`ehMidia` + `textoDaEntrada`). O registro do 727 foi corrigido a mao.
- **O fallback que ja existia nao pegava**: ele so trocava o texto quando o corpo vinha VAZIO, e
  `ptt` nao e vazio. Corpo curto, sem espaco e com anexo e o sinal de midia.
- **A Nina respondeu certo sozinha** (09h20, 3 min depois): ela leu o TEXTO e explicou a linha, sem
  inventar nada sobre o audio — que ninguem ouviu ate agora. O conteudo real do pedido dela pode
  estar no audio, e **so uma pessoa pode ouvir**: nao ha transcricao em lugar nenhum deste projeto.

### A terceira resposta diz que ele ESTA OLHANDO — e e o sinal que nenhum instrumento nosso da

**Alex de Jesus da Silva (lead 792)**, Hortolandia/SP, CNPJ 44.895.750/0001-44, pedido 1716354.
Perguntado 25/11 09h20, respondeu **11h17**, aviso interno as 11h20:

> *"Ola bom dia, ainda nao terminei de olhar, estou vendo o que melhor se enquadra para meus
> clientes"*

**Isso e a unica evidencia direta que ja tivemos de que um lojista ABRIU e esta percorrendo o
catalogo.** O `situacao` do GET do protocolo volta null e o `AD_STATUFORCA` nao esta em view
liberada — ou seja, "abriu" e exatamente o que nao da para medir daqui. Veio pela boca dele, numa
resposta a reabordagem. Vale anotar o que isso muda na leitura dos outros: **silencio depois do
link nao e prova de desistencia**; pelo menos um deles estava trabalhando no pedido em silencio.

**Nota sobre o que o `forca_perg_aviso_em` prova:** ele e gravado ANTES do envio (a regra de toda
marca daqui), entao ele diz que a maquina TENTOU avisar as 11h20, nao que o Zaptos entregou. Para
confirmar entrega e preciso ler a conversa do destinatario.

### O DIA FECHOU COM 7 RESPOSTAS EM 29 PERGUNTAS, E NENHUMA DELAS E "NAO QUERO" (25/11, 18h40)

Depois do conserto do contador a fila andou de verdade: **21 perguntas no dia** (29 no total), 20
ainda na fila, **zero erros de envio** e **7 respostas**. As quatro que chegaram a tarde:

| lead | praca | o que disse | respondeu em |
|---|---|---|---|
| 771 Wellison | Sao Paulo/SP | **dois audios** — ninguem ouviu | 3 min |
| 766 Lucas Moraes | Bom Jesus do Itabapoana/RJ | *"Produto muito caro / Frasqueira 6,2 litros"* | 15 min |
| 805 Osvaldo Grigoli | S.J. dos Pinhais/PR | *"Estamos analisando e assim que possivel seremos um retorno"* | **1 min** |
| 729 Regis | Bauru/SP | *"Ainda nao estou conseguindo atingir o minimo da compra"* | 2h19 |

**O achado nao e nenhuma resposta isolada — e o conjunto: NINGUEM disse que nao quer.** Nas sete,
os motivos sao ainda analisando (2), nao chega ao minimo (1), preco de UM item (1), conflito de
canal (1) e dois audios nao ouvidos. **Zero "nao tenho interesse".** O silencio depois do link,
que ate 24/11 este arquivo tratava como possivel desistencia, nao era recusa em nenhum dos sete
casos que falaram.

- **O Regis e a pergunta comercial do dia, e ela nao e de mensagem nem de tela.** Ele quer comprar
  e nao fecha os R$ 3.500. **A Nina respondeu certo** (conferido na conversa as 15h45): *"Ficou
  abaixo dos R$ 3.500 mesmo tirando e ajustando quantidade? Me diz o que e carro-chefe ai na sua
  loja que eu te ajudo a engrossar o mix"* — ela nao ofereceu baixar o minimo, que nao e dela para
  oferecer, e tratou o motivo como informacao (licao 475). **Se existe folga abaixo de R$ 3.500 no
  Forca, isso e regua comercial e e decisao do gestor** — o `PISO` de R$ 2.500 que este arquivo
  registra e da PAGINA DE PEDIDO antiga, superada em 17/11; **nao se sabe daqui** se o Forca tem
  equivalente.
- **DOIS dos sete responderam por AUDIO** (Karla e Wellison), e ninguem os ouviu. Nao e caso
  isolado: e 29% das respostas. O conserto de hoje fez o aviso **nomear** a midia com o link
  (conferido em producao no 771: saiu `(audio — ouvir/abrir na conversa: ...)`, nao `ptt`), mas
  nomear nao e transcrever. **Nao ha transcricao em lugar nenhum deste projeto**, entao toda
  resposta por voz depende de uma pessoa abrir e ouvir.
- **O 429 caiu mas nao sumiu:** 1 a 13 por rodada a tarde, contra 13 a 20 ao meio-dia. E as sete
  respostas foram capturadas entre **1 e 17 minutos** depois de chegarem. Continua degradacao sem
  custo medido — os dois ajustes possiveis seguem descritos acima, e seguem sem ser mexidos.

### O 429 NAO ERA "degradacao sem custo": ele ZEROU a fila, e a causa e o MINUTO do cron (26/11)

Em 25/11 eu registrei o `HTTP 429` como "degradacao da leitura, nao falha", porque as respostas
estavam sendo capturadas em minutos e a fila andava. **Na manha de 26/11 ele passou a custar tudo:**
cinco rodadas do cron 274 (9h, 9h20, 9h40, 10h e 10h20 de SP), todas `succeeded`, **zero perguntas**,
fila subindo de 20 para 27.

**A medicao que fecha o caso — e ela nao precisou de instrumento novo.** O cron chama por `pg_net`,
entao **a resposta inteira de cada rodada real fica gravada em `net._http_response`**. E so ler:

```sql
select id, created,
  (select count(*) from jsonb_array_elements((content::jsonb)->'leitura'->'feito') x
    where x->>'motivo' like '%429%') as leit_429,
  (select count(*) from jsonb_array_elements((content::jsonb)->'pergunta'->'feito') x
    where x->>'motivo' like '%429%') as perg_429
from net._http_response
where created > now() - interval '110 minutes' and content like '%"acao": "tudo"%'
order by created desc;
```

| rodada | leitura 429 | pergunta 429 | perguntas |
|---|---|---|---|
| 12:00 UTC (cron) | 9 de 15 | **12 de 12** | 0 |
| 12:20 (cron) | 4 de 15 | **12 de 12** | 0 |
| 12:40 (cron) | 3 de 15 | **12 de 12** | 0 |
| 13:00 (cron) | 7 de 15 | **12 de 12** | 0 |
| 13:20 (cron) | 7 de 15 | **12 de 12** | 0 |
| **13:35 (previa minha, minuto :35)** | **0 de 15** | **0 de 4** | 3 passariam |

**A passada de pergunta vem 100% cega nas rodadas do cron e 100% limpa fora delas.** Mesma funcao,
mesmo codigo, 15 minutos de diferenca.

**A causa e colisao de minuto, e o par e obvio depois de visto:** o `forca-perguntar-20min` (274) e
o `forca-avisar-20min` (261) tinham **o mesmo `*/20 12-22 * * 1-6`** — disparavam juntos, sempre, e
nos mesmos minutos redondos estao tambem o `copiloto-lead-5min` (147), o `forca-cadastro-5min` (258),
o `forca-detalhe-10min` (272) e, as :00, o `forca-cutucar-15min` (260). **Seis funcoes batendo no
GHL no mesmo segundo**; o 429 e consequencia. As :35 so havia duas, e nao houve um 429 sequer.
**Conserto: `cron.alter_job(274, schedule := '7,27,47 12-22 * * 1-6')`** — mesma cadencia, mesma
janela, so o minuto. Nao muda o que e enviado, para quem, nem quantos; e uma chamada e se desfaz com
outra. Os minutos 7, 27 e 47 nao batem com nenhum `*/5`, `*/10`, `*/15` nem `*/20`.

**O erro de leitura que isso corrige, e ele e meu:** em 25/11 eu concluí "o preco de nao mexer e
zero" porque as respostas estavam sendo capturadas. Estavam — mas a mesma cota que a leitura gastava
era a que faltava para a pergunta, e **a passada de leitura roda PRIMEIRO**. Ou seja, o custo do 429
nao aparecia onde eu estava olhando: aparecia na fila que nao andava. **Numero que nao se move por
cinco rodadas seguidas e falha, nao ritmo** — e a pergunta certa nao era "o 429 subiu?", era "a fila
andou?".

**E uma licao de metodo que ja estava escrita aqui, numa variante nova:** eu media com previa (`?acao=
perguntar` ou `?acao=tudo&dry=1`) rodada em minuto livre, e concluia sobre a rodada do cron, que roda
no minuto cheio. Previa no minuto errado nao prova rodada nenhuma. **Quando houver cron chamando por
`pg_net`, leia a resposta REAL em `net._http_response` em vez de reproduzir a rodada** — ela esta
gravada, e e de graca.

### Os dois cortes de campo do `forca-cadastro` estavam LARGOS, e cada um matou um cadastro (16/12)

Corrigido e publicado (v14). O corpo que vai para a API carregava dois limites nossos maiores do
que os do ERP, entao o campo passava daqui e era recusado la:

| campo | cortavamos em | o Sankhya aceita | quem morreu |
|---|---|---|---|
| `contato` | 100 | **40** | IBIZA (lead 1084): `Propriedade 'Contato.NOMECONTATO' com largura acima do limite: (52 > 40)` |
| `entrega.numero` | 10 | **6** | Geraldo (lead 1510): `ComplementoParc.NUMENTREGA ... (7 > 6)` |

**O numero nao e so truncado, e isso importa.** No formulario da LP numero e complemento cabem no
mesmo campo — o Geraldo digitou `161casa` e a Maiara `31 31 AVEN`. Cortar em 6 faria `161cas`, um
endereco errado entregue calado. Hoje a parte numerica vai para `numero` e o resto se junta ao
`complemento` (`161casa` -> numero `161` + complemento `casa`). Sem digito nenhum (`S/N`) o campo
vai como esta, cortado em 6.

**Medido antes de mexer:** 108 leads com numero preenchido e **1** passando de 6; 5 nomes acima de
40, 3 deles ainda sem tentativa. Ou seja, e defeito raro e caro — nao aparece em volume, aparece
num lojista de cada vez.

**Nao confundir com o nome do lead:** o 1509 tem nome de 42 caracteres e passou. O limite so morde
quando o ERP precisa CRIAR o contato; em cadastro que ja existe (`cadastro: "aproveita"`) ele nem e
avaliado.

**O repositorio estava com um paragrafo de cabecalho FALSO que o publicado nao tinha** — dizia que
o objeto `entrega` ainda nao era enviado, mentira desde a v5. Alinhado ao publicado antes do deploy.
E a mesma armadilha de 18/11, invertida: ali o publicado era mais velho; aqui era o fonte.

**O erro da Maiara (lead 934) NAO era esse, e so apareceu ao reabrir.** O `forca_erro_detalhe` dela
era a URL opaca do receitaws (o caso do lead 837); refeito o pedido em 16/12, a API respondeu
**`CNPJ_INATIVO: Este CNPJ nao esta ativo na Receita Federal`**. Ela foi avisada em 27/11 com o
texto generico de `nosso` ("e do nosso lado") — e nao e: o CNPJ dela esta baixado e so ela resolve.
**Reabrir pedido recusado e tambem um instrumento de diagnostico:** a recusa opaca de ontem pode
voltar legivel hoje.

### O detalhe OPACO derrota o classificador, e o lojista ouve "e do nosso lado" quando nao e (26/11)

Lead **837 (Cicero Ryan Silva Sousa**, CNPJ 70.237.098/0001-80). O `forca_erro_detalhe` que o Forca
devolveu e **so uma URL**:

```
Receita Federal: http://www.receitaws.com.br/v1/cnpj/70237098000180
```

Nenhum dos regexes do `classificar()` casa com isso — nao ha `CNPJ_NAO_ENCONTRADO`, nao ha "do CNPJ
informado", nao ha `ORA-`. Entao ele caiu em **`nosso`**, e as 09h00 de 25/11 o lojista recebeu
*"isso e do nosso lado, nao do que voce me mandou (...) ja esta com a nossa equipe"*.

**Conferido nas duas pontas, e a mensagem esta errada no que importa:**
- o CNPJ **passa no digito verificador** (conta local, deterministica) — por isso nao e `cnpj_dv`;
- e a **BrasilAPI devolve `not_found`**: `{"message":"CNPJ 70.237.098/0001-80 nao encontrado."}`.

Ou seja, o numero e bem formado mas **nao existe na base da Receita**. **Digito verificador valido
nao prova que o CNPJ existe** — sao duas conferencias diferentes, e so a segunda depende de rede.
A categoria certa era `cnpj` ("a Receita nao reconhece o numero, me confirma"), e o efeito do erro
e que ninguem na Nitron pode consertar: ele vai esperar para sempre por uma equipe que nao tem o
que fazer. **E o mesmo estrago do lead 735 (23/11), por outra porta** — la o detalhe era legivel e o
classificador nao o lia; aqui o classificador le e o detalhe e que nao diz nada.

**O conserto durável e uma linha**: fazer o `RE_CNPJ_NAO` casar tambem com `receitaws\.com\.br` —
quando o ERP devolve so a URL da consulta, foi a consulta de CNPJ que falhou ou nao achou.
**Nao foi feito**: mexe em funcao que fala com lojista, e a segunda mensagem contradiria a primeira
na mesma conversa — a regra de 23/11 manda **ler a marca de envio antes de reenviar**. Decisao do
gestor, com a observacao de que hoje e **1 lead**, nao uma fila.

**E o que NAO se deve fazer e retomar por `forca-detalhe?lead=837`**: a retomada so faz sentido
quando um dado que a API aceita mudou, e aqui nada mudou — o pedido reabriria para bater na mesma
recusa. Quem tem de mandar outro numero e ele.

**Confirmado na primeira rodada do minuto novo (13:47 UTC, 10h47 SP): `leitura 429 = 0`,
`pergunta 429 = 0`, e TRES perguntas enviadas** (762 Pauluck, 772 Mailson, 685 Vania), zero recusas
— contra 12 de 12 recusadas em cada uma das cinco rodadas da manha. Mesma funcao, mesmo lote, so o
minuto do cron. **Antes de culpar cota, conferir com quem a rodada divide o minuto.**

## EXISTE UMA MAQUINA DE RECRUTAMENTO DE REPRESENTANTE, E ELA VAZA PARA A NINA DE VENDAS (26/11)

Pergunta do gestor: *"Tem alguma campanha que esta trazendo representante, voce consegue
identificar qual e?"*

**Sim, e ela nao estava em lugar nenhum deste arquivo** — como o `nitronmob-nina-10min` (jobid 196),
e pelo mesmo motivo: ninguem a documentou. Tabela **`recrut_candidato`**, tag `recrutamento` +
`recrut-lote<N>` no CRM, e **dois crons ATIVOS**: `recrut-atende-5min` (`*/5 11-22 * * 1-6`) e
`recrut-pipe-10min` (`3-59/10 11-22 * * 1-6`).

| lote | candidatos | responderam | entregues |
|---|---|---|---|
| lote1 (29/10) | 10 | 4 | 4 |
| lote2 (30/10) | 15 | 0 | 5 |
| **lote3 (25/11)** | **20** | 0 | 4 |

### O vazamento, e ele e exatamente a licao da `raspagem`

O `copiloto-lead` pula contato com tag `raspagem`/`raspagem-onda1` (linha 662) — justamente para
duas IAs nao disputarem a mesma conversa e o roteiro de lojista nao cair num publico que nao e
lojista. **`recrutamento` nao esta nessa linha.** A trava de representante que existe (linha 643,
`opts.reps`) le o `snap_rep`, ou seja, quem **ja e** representante — e candidato nao e.

Resultado medido: dos 45 candidatos, **3 viraram lead de venda** (672, 864 e 873), e o 873 estava
`qualificando` as 11h26 de hoje. Dois dos tres entraram em 25/11, o dia do lote3 — ou seja, o
vazamento acompanha o disparo, e os outros 16 do lote ainda podem responder.

**O 873 (MAGA DECOR, 47 99185-1414) e a prova, lida na conversa.** A `recrut-atende` estava
qualificando ele como representante — *"Ja temos parceiros atuando em SC, entao o que eu preciso e
entender bem onde voce soma sem cruzar com eles. Me passa uns 10 clientes principais que voce atende
hoje"* —, ele respondeu "Havan, Giassi, Koerich, Koch", e **hoje as 10h37 a Nina de VENDAS entrou
por cima**:

> *"Oi! Enquanto a Camyla da sequencia, ja consigo ir montando teu mix com preco certinho na tela —
> so preciso do CNPJ, do CEP de entrega e do seu e-mail."*

E a licao 441 (os tres dados numa frase so) aplicada a um candidato a representante. Ele respondeu
*"preciso ver primeiro os teus produtos, o q fabrica pra mim trocar uma ideia com o pessoal aqui"* —
fala de representante, nao de lojista — e levou o catalogo com *"a Camyla segue com voce pra fechar
os detalhes"*. **Duas maquinas na mesma conversa, com dois objetivos diferentes.**

**O conserto e UMA LINHA** (acrescentar `recrutamento` a linha 662), e custa publicar o
`copiloto-lead` — 98 KB, sem CLI, atendendo lead. Decisao do gestor, com o ritual de sempre (fechar
o cron 147, publicar, conferir md5, reabrir).

### Os outros 6 vieram do ANUNCIO, e nao ha anuncio culpado

Nove leads no total chegaram se identificando como representante comercial, e **a Nina descartou os
nove corretamente** (`descartar_lead`, com o motivo escrito). Os dois de novembro que nao sao do
recrutamento vieram do META, e de **anuncios DIFERENTES**:

| lead | anuncio | texto |
|---|---|---|
| 798 Wps Representacoes | `120249979621760567` | *"Chega de comprar no escuro e deixar dinheiro parado no estoque"* |
| 710 Ricobenigno | `120248926911180567` | *"Sua loja esta preparada para nao perder vendas?"* |

Os dois sao copy de LOJISTA. **Nao ha concentracao num anuncio** — e representante comercial
respondendo a anuncio de loja, que e ruido normal de prospeccao, nao campanha errada. Com 2 casos em
2 anuncios, afirmar que um anuncio "traz representante" seria ler padrao em amostra de dois.

**O `origem` do `copiloto_lead` nao serve para essa pergunta:** 800 dos 870 leads tem
`origem='WhatsApp'`, que e o que o GHL escreve e nao diz nada. Quem responde "de qual campanha veio"
e o **contato do CRM** — as tags e os custom fields do anuncio (id, plataforma e o texto do criativo).

### DE ONDE VEM: a campanha e `recrutamento_reps_t1`, e ela foi montada FORA deste repositorio

Pergunta do gestor: *"preciso saber a origem que esta vindo esses leads, talvez seja de outro
projeto, alguma raspagem ou algo assim"*.

**A campanha tem nome e passa pela nossa fila:** `fila_envio.campanha='recrutamento_reps_t1'`,
`publico='recrutamento'`, canal Zaptos pela instancia da **Nina** — **45 linhas, todas enviadas**,
de 29/10 a 25/11. Existe tambem a `recrutamento_aviso` (`publico='interno'`, 17 linhas), que e o
aviso a **Camyla** quando um candidato responde (`copiloto_config.recrut_aviso_nome`).
Como passa pela fila, ela **aparece na agenda do painel** — e e por isso que era achavel.

**A maquina sao tres funcoes e dois crons, e NENHUMA esta no repositorio:**

| peca | o que e |
|---|---|
| `recrut-vigia` (v14) | vigia a resposta do candidato e avisa a Camyla; **nao responde nada** |
| `recrut-atende` (v17) | a IA que AQUECE o candidato e entrega a Camyla quando esquenta |
| `recrut-pipe` (v13) | move o card no funil |
| crons **227** `recrut-atende-5min` e **228** `recrut-pipe-10min` | `*/5` e `3-59/10`, 11h–22h, sem domingo |

Ou seja, e a situacao do `copiloto-*` antes de 10/09 outra vez: **o codigo so existe publicado**, e
quem publicar por cima nao tem de onde voltar. Vale baixar as tres para ca.

**NAO e a raspagem, e isso e medido:** `raspagem_contato` tem 31 linhas, publico de
distribuidor/atacadista com CNPJ e razao social; `recrut_candidato` tem 45, sao agencias de
representacao com fone/nome/empresa/cidade/UF e **sem CNPJ**. Cruzando as duas: **0 telefones e 0
empresas em comum**. Sao acoes diferentes, de publicos diferentes.

**A ORIGEM DOS NOMES NAO ESTA NESTE PROJETO, e o que existe sao tres rastros:**
1. O cabecalho da `recrut-atende` diz **"Ordem do Ricardo"** — nao do gestor — e
   **"Roteiro = skill `recrutamento-representantes`"**. Essa skill **nao existe** nas skills desta
   conta (conferido).
2. A migration `20261029175333 recrut_candidato` aponta para
   **`docs/recrutamento-representantes/lista_bloqueio_reps_casa.json`** — caminho que **nunca
   existiu neste repositorio** (nem no historico do git).
3. **Nao ha funcao importadora nem tabela de staging**: as 45 linhas entraram por INSERT direto.
   A `ficha` que algumas tem foi escrita pela IA na conversa, nao e a fonte.

Logo: a lista foi montada **em outra sessao/projeto**, com skill e docs proprios, e so o lado do
banco aterrissou aqui. **De onde os nomes foram tirados nao da para recuperar daqui** — quem sabe e
o Ricardo, ou a sessao que rodou a skill. Nao inventar: o que ha e "base de prospeccao", escrito no
proprio prompt da funcao.

### A TRAVA QUE DUAS FUNCOES DIZEM EXISTIR NAO EXISTE — conferido no publicado

Isto e o que explica o vazamento, e e pior do que "faltou a tag". **Dois lugares afirmam, por
escrito, que o `copiloto-lead` pula estes telefones:**

- a migration: *"O copiloto-lead (v22) le o telefone daqui e nunca responde a estes contatos com o
  roteiro de lojista"*;
- o cabecalho da `recrut-vigia`: *"A Nina de lead (copiloto-lead v22) salta estes telefones de
  proposito — entao, sem este vigia, a resposta do candidato ficaria parada na caixa da Nina sem
  ninguem ver"*.

**Conferido no `copiloto-lead` PUBLICADO (v36, 98.161 bytes): a palavra `recrut` aparece ZERO
vezes.** O que existe e so a trava da `raspagem` (linha 662) e a de rep da casa (`snap_rep`, que
candidato nao e). A trava descrita nunca foi escrita — ou foi retirada e as duas descricoes ficaram.

**A licao e de metodo, e e a mesma de sempre numa roupa nova: comentario nao e codigo.** Duas
funcoes e uma migration concordavam entre si, e as tres estavam erradas. Conferir custou um
`get_edge_function` e um grep. **Antes de confiar numa trava descrita em comentario, procure a
linha que a implementa.**

**Nota de versao:** o publicado e a **v36**, e este arquivo dizia v33 (18/11). Os bytes sao os
mesmos (98.161), entao foram republicacoes do mesmo conteudo, nao divergencia.

### O MINUTO NOVO SE SUSTENTOU, E A TARDE TROUXE CINCO RESPOSTAS (26/11, 17h30)

**18 rodadas do cron 274 entre 11h47 e 17h27 de SP, e ZERO 429 em todas** — nas duas passadas,
leitura e pergunta. Contra 12 de 12 recusadas em cada rodada da manha. O conserto era o minuto, e
ele segurou o dia inteiro.

Fila no fim da tarde: **41 perguntados** (11 no dia), **12 respostas**, **23 na fila**, **zero erros
de envio**. A fila cai devagar porque links novos entram todo dia — 64 leads ja receberam link.

**As cinco respostas novas de hoje:**

| lead | o que disse |
|---|---|
| 685 Vania (VKBI) | *"nao recebi o link habilitado para eu conferir os produtos"* |
| 762 Pauluck | *"o pedido minimo ficou alto para um investimento inicial e nao consegui encontrar um equilibrio na concorrencia dentro do mercado livre"* |
| 782 Ricardo | mandou uma imagem |
| **850 Leandro** | *"Nao .. Ainda nao vou fazer pedido quando eu precisar entro em contato"* |
| 854 Sergio | *"Como faco pra saber valores"* |

**O 850 e o PRIMEIRO "nao" em 12 respostas** — e ainda assim nao e recusa do produto: e "nao agora".
O registro de 25/11 dizia "ninguem disse que nao quer"; isso deixou de ser verdade hoje, e a forma
exata importa.

**O 762 Pauluck e a SEGUNDA voz dizendo que os R$ 3.500 sao altos** (o Regis foi a primeira), e ele
junta as duas objecoes abertas numa so: minimo alto **e** concorrencia no Mercado Livre. Nao e mais
caso isolado, sao 2 de 12.

### O LINK DA VANIA EXPIROU NO MESMO DIA EM QUE FOI ENTREGUE — e "reenviar" nao existe

Lida a conversa inteira. **A validade do acesso venceu no proprio dia do envio:**

- lead criado 16/11, **pedido 1712245 aberto na leva de ~17/11**;
- o link so foi entregue em **24/11 as 10h50**, com o texto *"O acesso fica aberto ate 24/11/2026"* —
  ou seja, os 7 dias de validade correram **antes** de ela receber o link;
- **24/11 12h19** ela responde com um print: *"Nao foi possivel abrir este link"*.

**Nao e defeito de frota, e isso e o controle que evita o alarme falso:** dos **64 leads com link**,
**so a Vania** tem pedido da leva antiga (`forca_pedido < 1713000`). Os outros 63 estao entre
1714249 e 1718354, com link entregue de 19 a 26/11. O caso e UM.

**O que e sistemico e pior: a Nina prometeu reenviar o link TRES vezes e nada reenviou.**

| quando | o que ela disse |
|---|---|
| 24/11 12h25 | *"deixa eu rodar de novo aqui pro seu mix — ja volto com o acesso certinho"* |
| 24/11 14h00 | *"Ja pedi pra rodar de novo. Em instantes o link certinho do seu mix chega aqui"* |
| 24/11 21h12 | *"ja coloquei pra rodar de novo o mix da sua loja. Em instantes o link certinho chega"* |

**Nenhuma das tres tinha maquina atras.** O `forca_link_em` e gravado ANTES do envio e tira o lead da
fila do link para sempre; a ferramenta `link_pedido` so marca `forca_pedir_em` (ela marcou, 24/11
21h11) e a `forca-cadastro` pula quem ja tem pedido aberto. **Nao existe caminho de REENVIO de link
neste fluxo** — nem para link que expirou, nem para envio que falhou. E o erro de 16/09 na forma
mais pura: promessa sem nada atras, repetida tres vezes, para uma lojista que queria comprar.

**O que a Nina fez CERTO, e eu quase reportei como invencao:** em 26/11 as 11h02 ela disse *"ja abri
um chamado aqui com nossa equipe"* — e **abriu mesmo**: `copiloto_tarefas` id 490, area comercial,
`entrega_ok=true`, criada 11h02, o minuto exato. **Conferi antes de acusar.** A ressalva real e outra
e e menor: a tarefa nasce com o tipo generico `lead-anuncio` e a acao *"Fechar lead do anuncio"*, com
o resumo do lead no detalhe — quem recebe le "feche este lead", nao "o link dela nao abre". O chamado
existe; o motivo dele e que nao viaja.

**Ainda na conversa dela, as 13h38 de hoje saiu `https://vendas.nitron.com.br` sozinho** — o dominio
cru, sem o caminho do link, por `source: "app"` (alguem pela tela do CRM, nao a API). Nao resolve:
sem o `/link/<hash>` nao ha acesso nenhum.

**O 854 Sergio pode ser o mesmo sintoma por outra porta** (*"Como faco pra saber valores"*, com link
entregue em 25/11), mas o pedido dele e novo e eu **nao li a conversa dele** — entao isso e
observacao para conferir, nao diagnostico.

**O conserto nao e so de codigo:** mesmo com uma rota de reenvio, o pedido 1712245 esta vencido e
quem reabre orcamento no Forca e o lado deles. Para a Vania, hoje, o caminho que existe e humano — e
e por isso que o chamado foi aberto. Decisao do gestor: se vale criar o reenvio (`forca-detalhe`
ja sabe limpar coluna e reabrir, e seria o lugar natural), e o que fazer com ela agora.

### A ORIGEM DOS 45 NOMES NAO EXISTE NESTE BANCO — procurado nos quatro lugares possiveis (27/11)

O gestor insistiu na pergunta (*"talvez seja de outro projeto, alguma raspagem ou algo assim"*), e a
hipotese dele merecia ser testada em vez de respondida com o que eu ja sabia. Testei, e **todas as
quatro portas vieram vazias**:

| onde procurei | resultado |
|---|---|
| repositorio, todas as branches (`git log --all -- docs/recrutamento-representantes*`) | nada; o caminho nunca existiu |
| **storage** (11 buckets) — `storage.objects` com `name ~* 'recrut|represent|bloqueio|lista'` | **0 arquivos** |
| **todos os schemas** do banco compartilhado (`roga`, `teak`, `constelacao`, `nitronceo`) | nenhuma tabela de recrutamento fora de `public.recrut_candidato` |
| cruzamento dos 45 telefones (por `fk8`) com `lead_contato`, `lead_pesquisa` e `teak_rep_candidato` | **0 casamentos nos tres** |

**E a propria tabela nao guarda procedencia:** `obs` esta **vazia nos 45**, nao ha coluna de fonte, e
os tres lotes entraram em **tres instantes unicos** (29/10 17h59, 29/10 18h19, 25/11 18h08) — ou seja,
tres INSERTs em bloco, sem importador e sem staging.

**O formato dos dados diz como foram colhidos, e sao DUAS colheitas diferentes dentro do mesmo
lote3:** lote1 tem nome + empresa + cidade + UF em caixa mista; os 10 ultimos do lote3 (ids 36–45)
vem em CAIXA ALTA e **sem cidade**. Lista colada de duas fontes, nao exportada de um lugar so.

Logo, o que da para afirmar sem inventar: **a lista foi montada fora deste projeto** e so o lado do
banco aterrissou aqui. Quem sabe de onde e o **Ricardo** (o cabecalho da `recrut-atende` diz "Ordem
do Ricardo") ou a sessao que rodou a skill `recrutamento-representantes` — que **nao existe** nas
skills desta conta. Nenhum instrumento daqui recupera isso.

### De brinde: existe uma MAQUINA DE PROSPECCAO PAGA em `public`, parada desde 07/08

Achada ao varrer os schemas, e **nao estava em lugar nenhum deste arquivo**. Nao tem nada a ver com o
recrutamento (o cruzamento acima deu zero), mas e grande e custa dinheiro de verdade:

`lead` (6.289), `lead_fonte` (19.422), `lead_contato` (8.710), `lead_facto` (3.534), `lead_socio`
(2.203), `lead_digital` (1.251), `lead_pesquisa` (482), mais `lead_abordagem`, `lead_interacao`,
`lead_sinal`, `lead_social`, `lead_reativar`, `lead_parado`, `lead_fonte_agregada`, `lead_ficha`
(vazia). A `lead` tem `canal_provavel`, `segmento_ia`, `faturamento_presumido`, `maps_nota`,
`score`, `ja_cliente`, `codparc_sankhya`, `ghl_contact_id` e `custo_acumulado_brl`.

- **Fornecedores pagos, nomeados na propria tabela:** APIFY, APIFY/DNS, SCRAPEGRAPHAI,
  SCRAPEGRAPHAI+OPENAI, OPENAI, BRASILAPI, GHL. Custo acumulado **R$ 284,12**, com
  `url_evidencia` por linha.
- **Esta PARADA:** ultimo lead em **07/08**, zero nos ultimos 30 dias, R$ 0 de custo no periodo.
  Conferido que **nenhum cron ativo a toca** — os tres que casam com o nome sao outros
  (`ghl-leads-refresh-teak-2h`, `copiloto-lead-5min`, `roga-lead-aviso-10min`).
- Os mesmos `lead_*` existem em `roga` e `teak`, entao e um padrao de pipeline do grupo, nao algo
  so da Nitron.

**Nao mexi em nada** — esta parada e nao incomoda ninguem. Fica registrado para (a) ninguem a
redescobrir do zero, e (b) o gestor decidir se vale religar: 6.289 leads com CNAE, score e contato
ja apurados e pagos estao parados ha quase quatro meses.

## A CARTEIRA DO CANDIDATO VIROU REGRA DE QUALIFICACAO (`recrut-atende` v18, 27/11)

Ordem do gestor: *"so preciso mesmo acrescentar uma etapa antes de passar para a Camyla, que seria o
representante mandar a lista dos seus clientes antes de passar pra ela.... Ele passando essa lista,
tem que bater com os nossos clientes do sanchya pra ver se estao ativos ou algo assim e a instrucao e
se mais de 70% da carteira estiver ativa, o lead nao esta qualificado"*.

**Metade disso ja existia e a outra metade nao.** O passo 3 do roteiro ja pedia os 10 clientes e o
`checar_conflito` ja cruzava com o Sankhya — mas era **informativo**: a IA dizia "esse ja e parceiro
nosso" e seguia, e o `passar_camyla` nao tinha pre-condicao nenhuma. O que entrou e a DECISAO.

### Por que NAO dava para usar o `recrut_conflito` como regua — e e um falso positivo medido

O campo `situacao` dele diz `JA E CLIENTE NITRON` casando **pedaco de nome**, sem olhar UF nem
atividade. Testado com a lista real do MAGA DECOR/SC (*Havan, Giassi, Koerich, Koch*):

| o que ele dizia | o que era |
|---|---|
| "Koch" → **JA E CLIENTE NITRON** | casou com **BARBOSA & KOCHEN LTDA**, do **PR**, que nao compra ha **445 dias** |

Tres erros numa linha so: pedaco de nome, outra UF, e "cliente" sem ser ativo. Construir a
desqualificacao em cima disso seria desqualificar representante por ruido.

### A RPC nova: `recrut_carteira_aval(uf, clientes, dias, min_lista, pct_limite)`

- **ATIVO = comprou nos ultimos 365 dias**, que e a mesma definicao que o resto da funcao ja usava
  (`praca_reps_ativos`, `reps_ativos_no_estado`). Nao inventei regua nova.
- **Casamento por PALAVRA INTEIRA**, nao por pedaco — e o que mata o caso "Koch" ⊂ "KOCHEN".
- **So conta sobreposicao na UF DELE.** Casamento noutra UF vira `fora_da_uf`: aparece no relatorio
  para a Camyla ler e **nao desqualifica**.
- **A assimetria e deliberada e vale registrar:** reprovar um bom representante e perda definitiva;
  aprovar um duvidoso custa uma ligacao da Camyla. **Na duvida a regra NAO desqualifica.**
- Veredito: `qualificado`, `nao_qualificado` (acima de 70%) ou `lista_curta` (menos de 5 nomes — com
  3 nomes, 2 casamentos ja dariam 67% e qualquer ruido virava decisao).

**Os tres controles, rodados antes de publicar:**

| caso | resultado |
|---|---|
| lista real do MAGA DECOR (4 nomes) | `lista_curta`, e o falso positivo do "Koch" sumiu |
| 5 clientes ATIVOS nossos de SC | **100% → nao_qualificado** |
| 3 ativos nossos + 2 de fora | **60% → qualificado** |

### A trava mora na FERRAMENTA, nao no prompt

E a licao de 26/10 aplicada aqui: *texto no prompt o modelo pondera; recusa de ferramenta ele nao
contorna.* O `passar_camyla` com motivo **`quente`** e RECUSADO enquanto `avaliar_carteira` nao tiver
devolvido `qualificado`, e a recusa diz a ela o que fazer (pedir mais clientes, ou encerrar).

- **Os outros motivos continuam passando** (`nao_sei_responder`, `pediu_condicoes`, `grande_conta`,
  `conversa_tensa`, `limite_turnos`, midia). Sao a saida para um HUMANO: travar uma conversa tensa
  ou uma pergunta que a IA nao sabe responder seria pior do que o problema que a regra resolve.
- **Quando a entrega sai por uma dessas portas sem carteira avaliada, o aviso a Camyla DIZ isso**
  (`Carteira dele: NAO AVALIADA`) — senao o `limite_turnos` viraria a porta dos fundos silenciosa.
- `MAX_TURNOS` foi de **8 para 10**: sem isso o passo novo empurraria a conversa para o
  `limite_turnos` antes da avaliacao, que e exatamente o desvio acima.
- Desqualificado vira `encerrar` com motivo novo **`carteira_ja_atendida`** → status `descartado`.

**A Nina NAO diz o numero.** Nem percentual, nem quantos clientes dele sao nossos, nem que ele foi
avaliado por um sistema. Ela agradece e diz que a carteira dele se sobrepoe demais a quem a Nitron ja
atende na regiao. Abrir a conta seria entregar inteligencia comercial a um candidato recusado.

**Chaves (afrouxar e UPDATE, sem deploy):** `recrut_carteira_trava` (sim), `recrut_carteira_pct` (70),
`recrut_carteira_min` (5), `recrut_carteira_dias` (365).

**A funcao entrou para o repositorio** (`supabase/functions/recrut-atende/index.ts`) — ela so existia
publicada, como as outras duas (`recrut-vigia`, `recrut-pipe`), que **continuam fora**. Ritual de
sempre: cron 227 fechado, publicado, conteudo conferido contra o repositorio, previa pelo `pg_net`,
cron reaberto.

## O `CNPJ_NAO_ENCONTRADO` do Forca E INTERMITENTE, e agora ha prova definitiva (27/11)

Caso pedido pelo gestor: **lead 895, Pedro de Lira Silva / EL CANA UTILIDADES PARA O LAR E PAPELARIA
LTDA**, CNPJ 52.962.942/0001-54. *"nao esta encontrando o CNPJ desse lead, mas com apenas uma
pesquisa na internet eu consigo encontrar normalmente"*. Ele estava certo.

**A prova, nas tres pontas:**
- o **digito verificador bate** (conta local, deterministica);
- a **BrasilAPI devolve ATIVA**, com endereco completo (Estrada do Itanhanga, 2717, FT LT 3, Rio de
  Janeiro/RJ);
- e — o que mais importa — **a nossa propria linha ja tinha a prova**: `razao_social` e
  `cnae` (4759-8/99) estavam preenchidos, e eles **so podem ter vindo da consulta a Receita**.

**Reaberto com `forca-detalhe?lead=895` e refeito sem mudar UM dado: passou.** Protocolo novo
`ORC-AKB9J2K5`, pedido **1718811**, link entregue 27/11 10h54, validade 04/12, `status: delivered`
conferido na conversa. Mesmo CNPJ, mesmo e-mail, mesmo CEP — **a unica diferenca foi a hora**.

Isso fecha o que em 23/11 era so suspeita (o mesmo CNPJ passou tres vezes e foi recusado na quarta
na sonda da `forca-teste`). **`CNPJ_NAO_ENCONTRADO` nao quer dizer que o CNPJ nao existe: quer dizer
que a consulta DELES falhou naquele instante.**

### O conserto barato, e ele evita uma mensagem errada ao lojista

A categoria `cnpj` da `forca-avisar` manda o lojista reconferir o numero. **No Pedro isso saiu em
26/11 16h20** — *"o CNPJ que voce me passou nao aparece na base da Receita Federal. Pode ser so um
digito trocado"* — e ele reenviou **o mesmo numero** 11 minutos depois, porque estava certo desde o
inicio. Custou um dia inteiro do lead.

**A guarda que falta e de graca:** antes de mandar essa mensagem, olhar se a propria linha tem
`razao_social` ou `cnae` preenchidos. Se tem, a Receita ja respondeu por esse CNPJ alguma vez, e
entao a recusa e falha de consulta — o certo e **retomar**, nao cobrar o lojista. Melhor ainda:
deixar o `CNPJ_NAO_ENCONTRADO` **retomar sozinho uma vez** (o teto `forca_retomar_max`=2 ja existe
para segurar laco). As duas mexem em funcao que fala com lojista — decisao do gestor.
**Nao confundir com o `cnpj_dv`**, que e conta local e deterministica: ali cobrar esta certo.

### O `numero` do endereco NAO e obrigatorio — medido

**71 de 75 leads SEM numero abriram pedido normalmente** (28 de 28 com numero tambem). O caso 751,
que exigiu endereco, e outro: ali o gatilho do Oracle disparou porque **a Receita nao tinha
logradouro** para aquele CNPJ. Quando a Receita tem o endereco, como no Pedro, o `entrega` vazio nao
atrapalha. **Entao nao peca o numero ao lojista por precaucao** — e uma pergunta a mais num fluxo em
que cada pergunta custa 9 pontos de conversao.

### A INSCRICAO ESTADUAL foi pedida por ENGANO, e quem pediu foi a TERCEIRA VOZ

Este e o primeiro dano medido da mensagem-template que apareceu em 27/11 (emoji, asteriscos,
"Nitron. Toda casa tem.", `source: "app"`, que **nao e a Nina e nao e funcao nenhuma daqui**).

| quando | o que aconteceu |
|---|---|
| 26/11 17h43 | **o template** pede a Inscricao Estadual: *"Precisamos dessa informacao para finalizar seu cadastro"* |
| 27/11 09h20 | **a Nina adota o pedido**: *"assim que voce me mandar a Inscricao Estadual eu ja retomo o seu cadastro"* |
| 27/11 10h42–10h46 | ele manda 14168436, corrige para **14168435** |

**E o erro dele nunca foi a IE** — era `CNPJ_NAO_ENCONTRADO`. **A API do Forca nao tem campo para
Inscricao Estadual** (conferido em 23/11 com sonda e controle), entao a Nina prometeu uma retomada
que dependia de um dado que o sistema nao sabe receber. E o erro de 16/09 outra vez, e desta vez
**a origem foi uma voz de fora do nosso codigo entrando no historico da conversa que a Nina le**.

**A licao de arquitetura: o prompt da Nina le a conversa INTEIRA, entao qualquer coisa que um humano
ou um workflow do GHL escreva ali vira instrucao para ela.** Nao ha trava contra isso — nem podia
haver, porque ler a conversa e o que a faz funcionar. O controle possivel e humano: **quem escreve
na conversa de um lead do fluxo novo precisa saber que a IA vai continuar a partir dali.**

**O que a Nina fez CERTO**, e vale registrar porque e a licao 445 funcionando sozinha: as 10h50 ela
respondeu *"Perfeito, Pedro, anotei certinho: 14168435. Vou repassar esse numero pra nossa equipe"* —
repetiu o numero para conferencia, **nao prometeu hora** e gravou no `resumo` do lead
(*"ele informou IE 14168436, depois corrigiu para 14168435"*). O dado nao se perdeu, embora nao
fosse necessario.

### A VANIA, dia 5: a promessa parou e virou outra coisa pior (28/11)

A tarefa 490 continua **`status='nova'`** — dois dias, ninguem encostou. E a Nina mudou o texto
sozinha, do jeito errado:

| dia | o que ela disse |
|---|---|
| 24/11 (3x) | *"ja volto com o acesso certinho"* — promessa de REENVIO, sem maquina atras |
| 27/11 08h47 | *"quando esse acesso abrir (...) assim que o link chegar"* — ainda promessa |
| **28/11 08h10** | *"quando voce **concluir o pedido pela pagina**"* e *"o desconto (...) ja soma sozinho **na tela**"* |

**Ela parou de prometer o link e passou a falar como se a Vania JA TIVESSE a pagina.** O link dela
esta vencido e nao abre — ela mandou print disso em 24/11. Ou seja, a quinta mensagem trata como
feito o que a lojista nao consegue fazer.

**Cuidado para nao ler isto errado:** falar dos 10% acima de R$ 5.000 **e permitido** (ordem do
gestor em 24/11, e a regra e verdadeira independente da tela). O defeito e estreito e e o mesmo ja
registrado: **o toque de seguimento nao le `forca_link_em` nem sabe que o link falhou**, entao
improvisa em cima de um estado que nao existe. Conserto mexe no `copiloto-lead`.

**O caso dela nao anda sozinho** — o pedido 1712245 esta vencido e quem reabre orcamento e o lado
do Forca. Decisao do gestor, e ela ja esta em aberto ha tres dias.

## Os 12 links parados: destravados em 16/12, e tres coisas que so apareceram ao mexer

Autorizado pelo gestor ("SIM"). O `forca_link_erro` tinha **12** leads, nao 8 — quatro entraram no
mesmo dia. Tres causas, e cada uma pede conserto diferente:

| causa | leads | o que e |
|---|---|---|
| `troca de instancia nao confirmada` | 1300, 893, 1444, 1480, 1032, 1503 | o ack `[System]: Contact Instance Updated!` nao voltou a tempo — tecnico, basta reenviar |
| `bind nao aceito` | 1333, 1188 | o SMS de bind foi recusado — tecnico |
| `o contato e da Mara no CRM` | 1185, 1438, 1530, 1548 | dono divergente: o `campanhas-enviar` recusa sair pela Nina |

**Resultado: 10 links entregues** (1548, 1530, 1503, 1480, 1444, 1438, 1300, 1188, 1084, 1032),
entrega confirmada na conversa (`status: delivered` + ack, e o card movido para "Link entregue").
O **IBIZA (1084)** abriu pedido pela primeira vez — pedido **1733818** —, que e o corte de 40
caracteres do `contato` funcionando.

- **"O contato e da Mara" NAO e um grupo homogeneo, e ler a conversa mudou a decisao em 1 dos 4.**
  O **1185 (Jose Vicente)** ja nao era da Mara: o dono de hoje e a **Monica**, e a ultima mensagem e
  um **audio dela**, `lastOutboundMessageAction: manual`. Um humano assumiu — contato nao tocado, e
  o unico que segue com `forca_link_erro`. Os outros tres eram robo puro (o 1530 e contato de
  ago/2025 com as tags `sdr flow 2`/`sdr 5d`, o fluxo da Isadora que o CLAUDE.md ja descreve), e so
  nesses o `assignedTo` foi passado para a Nina (`zEMc7K35JO8eUGghqHMN`). **A coluna do dono conta o
  cadastro, nao quem esta falando** — e o erro gravado pode ser de dez dias atras.
- **O Felipe (1438) estava reclamando da demora** e a Nina pedindo desculpas em loop: a promessa
  dela dependia de um envio que o dono do contato bloqueava. Esse e o custo real da trava.
- **REFAZER O PEDIDO SO RENOVA A VALIDADE SE O ORCAMENTO ANTIGO JA EXPIROU.** Limpando
  `forca_pedido`/`forca_protocolo`/`forca_link`/`forca_validade`, a API do Forca **devolveu o mesmo
  numero** nos que ainda valiam (893 → 1728145, 1333 → 1727682, 1188 → 1728853) e abriu **pedido
  novo de 7 dias** so no vencido (1300: 1727078 → **1733801**). Nao ha endpoint de renovacao.
- **Por isso o Anuar (893) e o Merinaldo (1333) foram SEGURADOS**, com o motivo escrito no proprio
  `forca_link_erro` (`SEGURADO em 16/12 ...`): o orcamento deles vencia **naquele dia**, e mandar um
  acesso que morre em horas fabrica o caso Vania — link que nao abre, com a Nina prometendo reenvio
  que nao existe. Reabrir em 17/12 (lembrete agendado) rende os 7 dias cheios.
- **A rodada das 19:15 UTC deu `IDLE_TIMEOUT` (504) e NAO perdeu nada.** Com 5 pedidos a abrir mais
  3 links na mesma passada, os 150s estouraram — mas cada lead e gravado logo depois do proprio
  envio, entao a rodada seguinte continuou de onde parou. E a mesma licao do lote de 12 da
  reativacao e do lote 3 do pos-link: **o corte de 150s manda no tamanho do lote**.
- **Quem entrega o link e a acao PADRAO, nao um cron proprio.** Nao existe cron de
  `?acao=enviar_links`: o `forca-cadastro-5min` (258) chama `?limite=3` e a funcao entrega os links
  no fim da mesma rodada ("Abriu pedido? Entao entrega o link na mesma rodada"). Quem for procurar
  "o cron do link" nao acha, e conclui errado que nada entrega.

**Fica em aberto, e e decisao do gestor: 22 leads tem link pronto que NUNCA foi entregue, e os 22
estao com validade vencida** (24 a 30/11). Sao os que a janela de `forca_link_janela_h` (36h) cala —
o mesmo vao que a janela existe para evitar (disparo frio de uma vez so). Destravar significa
reabrir 22 pedidos e mandar 22 mensagens para quem parou de falar ha tres semanas.

### O terceiro sinal de falha do Zaptos: `This number does not have WhatsApp` (16/12)

Entregue a leva dos 22, fui conferir UMA entrega na conversa e o fio puxou um defeito que vale mais
do que a leva. O link do **Rogerio Passos (lead 646)** saiu `status: sent`, com ack, sem linha de
desconexao — e para o numero **`+55 55 11992-9251`**, que nao existe: e a **mascara da LP** cortando
quem digita o 55 na frente (o defeito ja registrado de 06/11, que o Replit consertou depois). Ele
tem DOIS leads com o mesmo CNPJ: o 646 com o numero torto e o **647 com o numero real**
(11992925133).

**O `campanhas-enviar` so conhece DUAS respostas ruins do ZaptosWPP:** `The instance is
disconnected.` e `The specified instance does not exist.` A terceira — `[System]: <inst> - This
number does not have WhatsApp.` — **nao e lida por nada**, embora o CRM ate marque o contato com a
tag `non-whatsapp-number`. Resultado: `forca_link_em` gravado, card movido para "Link entregue",
e o lojista sem nada.

**Medido, e o estrago e pequeno — mas o numero mente:** **103 contatos** da location tem a tag
`non-whatsapp-number`; cruzando com os 305 que constam como "link entregue", sao **4**:

| lead | o que era | desfecho |
|---|---|---|
| 646 Rogerio Passos | numero torto da LP | link do pedido 1733906 redirecionado ao lead 647, `delivered` 17h40 |
| 985 Cristiane Grisolia | numero sem WhatsApp | pedido refeito (1733907) no lead 449, `delivered` 17h45 |
| 1479 Alexandre Florencio | numero sem WhatsApp | ja resolvido pelo lead 1480 no destravamento do mesmo dia |
| 919 Clesiane dos Santos | numero sem WhatsApp, link vencido em 04/12 | **sem saida automatica** — nao ha outro contato, so o e-mail |

**Como redirecionar um link para o contato certo** (foi o que funcionou nos dois): copiar
`forca_pedido`, `forca_protocolo`, `forca_link` e `forca_validade` do lead torto para o lead do
numero real, zerar `forca_link_em`/`forca_link_erro` e marcar `forca_pedir_em = now()` — a rodada
seguinte entrega. **Se a validade ja venceu, nao copie o link:** zere tambem `forca_pedido`,
`forca_protocolo`, `forca_link` e `forca_validade`, que a `forca-cadastro` abre um pedido novo de 7
dias (foi o caso da Cristiane, cujo 1719590 vencera em 06/12). E copie o que faltar para a API
aceitar — no lead 449 faltavam `email` e `numero`, que estavam so no lead da LP.

**O conserto durável e simbolico ao de 02/10:** o `campanhas-enviar` ler tambem
`This number does not have WhatsApp` como recusa, em vez de deixar passar como entrega. Enquanto
nao existe, o atalho de auditoria e barato e esta provado: buscar os contatos com a tag
`non-whatsapp-number` (`POST /contacts/search`, filtro `tags contains`) e cruzar com
`forca_link_em is not null`.

**E a licao de metodo, que e a mesma de 26/08 numa roupa nova: "aceito pelo GHL" nao e "entregue", e
"entregue" tambem nao e "entregue a pessoa certa".** O `delivered` do Rogerio era verdadeiro — a
mensagem foi entregue ao numero que pedimos. O numero e que estava errado, e nenhuma camada daqui
olhava para isso.

## A cadencia Nitron-Mob: o registro pulou o 6o e o 7o, e o Natal entra pelo 26 (17/12)

**Este arquivo documentava a sequencia so ate o 5o e-mail, e existem SETE no disco.** O
`app/nitronmob-email6.html` ("Na caixa ela nao vende", 03/12) e o `app/nitronmob-email7.html`
("Quanto sobra em cada peca", 10/12) foram escritos e commitados sem nunca entrar aqui. E a mesma
licao de 24/11 por outra porta: **antes de citar o conteudo de um e-mail deste repositorio, abra o
arquivo** — e, agora, antes de dizer qual e o proximo da serie, conte os arquivos.

| arquivo | angulo |
|---|---|
| `nitronmob-email6.html` | **monte uma do fardo e deixe no salao**; a conta do Organizador G (fardo R$ 408,92 → 3 revendas R$ 599,97 → sobra R$ 191,05) e onde deixar cada peca na loja |
| `nitronmob-email7.html` | **a margem peca por peca**: as 13 refs com custo, revenda sugerida e sobra |

### Os precos sao a Tabela Gestor 194, e isso foi reconferido AO VIVO em 17/12

Os 13 "custos" do 7o e-mail batem **ao centavo** com a `CODTAB 194` (NUTAB 663, vigente desde
02/09), lida em `AD_VW_COM_PRECOS`. A view certa e essa: **`TGFEXC` e `TGFPRO` nao estao liberadas**
no perfil do MCP Sankhya, e tentar por elas custa uma rodada perdida. Cuidado com a **CODTAB 204
("TABELA CIF EDSON INTERIOR")**, que devolve exatamente os mesmos 13 valores: ela empata com a 194
e nao e a 194 — filtre por `CODTAB = 194` em vez de reconhecer os numeros.

Contas derivadas, todas conferidas: **fardo = 4 pecas**, e em **13 de 13** refs tres revendas
passam do custo do fardo (fator revenda/custo de 1,896 a 2,011).

### O 8o e o 9o: o Natal e GANCHO, janeiro e a venda

Pedido do gestor em 17/12: *"faca a sequencia agora dos emails falando algo da linha Mob com
natal"*. **Hoje e dia 17 e o Natal e em 8 dias** — o lojista ja montou o estoque de Natal ha
semanas, e o que ele pedir agora nao chega para o dia 25. Um e-mail "compre Mob para o Natal" seria
promessa que ninguem cumpre, o erro de 16/09 em escala de campanha.

Por isso o angulo nao e a data, e **a semana depois dela**:

- **`app/nitronmob-email8.html` — "O Natal e o dia 25. A sua semana comeca no 26."** Abre dizendo
  com todas as letras que *nao* e sobre o Natal. Tres motivos concretos do dia 26 (presente sem
  lugar, enfeite para guardar, casa arrumada antes da virada), a peca montada no salao (liga com o
  6o) e a conta do fardo que o 6o ja publicou. Fala aos **dois publicos**: quem ja tem a linha
  monta uma hoje; quem nao tem, o bloco amarelo manda para **janeiro**, sem prometer entrega.
- **`app/nitronmob-email9.html` — "Em janeiro, tres procuras diferentes param na mesma
  prateleira."** Casa reorganizada, volta as aulas e mudanca; qual peca para cada motivo (liga com
  o 4o, sem repetir a tabela); e o custo do fardo + etiqueta de quatro refs.

**O que NAO entrou, e o motivo de cada:**
- **nenhum prazo de entrega.** Quem confirma prazo e o representante — o CTA e o rodape dizem isso.
- **nenhum total de grade fechada.** As quatro refs do 9o somam ~R$ 1.486 em fardo, **abaixo do
  minimo de R$ 3.500**: publicar uma grade que nao fecha o minimo e mandar o lojista bater numa
  trava que a gente mesmo pos.
- **nenhuma contagem de e-mail e nenhum "ultimo da serie"** (ordem de 19/11). O fecho do 8o diz
  "Boas festas — e na semana que vem tem mais", que e cadencia, nao pauta.
- **nenhum numero novo.** Todo valor sai da 194 reconferida ou das revendas que o 1o, o 3o e o 7o
  ja publicaram.

**As conferencias, todas feitas:** descadastro aparece **uma vez e dentro do `href`**; maior
palavra visivel 14 ("eletrodomestico", com 15, foi trocado por "air fryer" — a palavra longa e o
que estoura o celular); todo preco com `R$&nbsp;`; as 5 imagens respondem **200**; e os **quatro
cenarios de render** passam nos dois arquivos, sem estouro horizontal e sem imagem quebrada.

**A tabela de 3 colunas gruda numero com numero a 380px, e so a captura mostra.** No 9o o
cabecalho saiu `FARDO C/ 4ETIQUETA` e os valores `R$ 416,24R$ 199,99`: celula alinhada a direita
sem respiro a esquerda. Conserto e `padding-left:12px` em cada `align="right"`. **O teste
automatico nao pega isso** — ele mede estouro horizontal, e aqui nao havia estouro, havia texto
ilegivel. Toda tabela de tres colunas em e-mail precisa ser OLHADA a 380px.

**Para disparar faltam tres coisas em cada um**, nenhuma feita: assunto, a arte em `nitronmob_arte`
e o caminho (campanha do CRM, como o 3o e o 4o, que e o unico com relatorio de abertura e clique —
ordem de 12/11). **Nao existe `nitronmob-disparar` 3 a 9**: do 3o em diante a serie saiu pelo CRM.

### Reescritos em 17/12: "ta enorme, e enfeite um pouco mais"

Ordem do gestor na mesma tarde, com a abertura para arte propria (*"qualquer coisa eu subo a
imagem no nosso midia drive"*). Os dois foram refeitos **mais curtos e mais visuais**, sem perder
nenhum numero:

| | antes | depois |
|---|---|---|
| 8o, altura no celular (380px, sem `<style>`) | 2.542px | **1.990px** |
| 9o | 2.668px | **2.033px** |
| palavras no corpo | ~470 e ~430 | **270 e 252** |

**O que encurtou foi TEXTO, nao conteudo.** Os tres motivos viraram card de uma frase cada; os
paragrafos de ligacao sairam; no 9o o bloco de "qual peca" e a tabela deixaram de repetir um ao
outro. Os 12 valores publicados continuam os mesmos, e continuam saindo da 194 reconferida e das
revendas ja publicadas.

**O que enfeitou, e cada peca tem motivo de sobreviver ao editor do CRM** (tudo com `bgcolor` +
`style`, nada que dependa do bloco `<style>`): faixa amarela de 5px sob o logo, **hero escuro**
(`#113c46`) com selo amarelo de data ("26 A 31 DE DEZEMBRO", "JANEIRO") e titulo branco, cards
cinza-claro com numeral grande ciano, cabecalho escuro na caixa de preco, filete amarelo acima do
total, **tabela zebrada** com miniatura do produto em cada linha, e caixa de recado com borda
amarela a esquerda.

**O slot da arte esta pronto e nao e um placeholder.** Logo abaixo do hero ha uma imagem com
comentario dizendo o que fazer: trocar a URL pela arte do media drive e subir o `max-width` para
640px. **Ate la sai foto de produto de verdade** — a licao do `raspagem_assinatura_fone` vale aqui
igual: imagem quebrada chegando em 4.800 caixas nao tem desfazimento.

**A foto quadrada custa 380px de altura no celular se for a 640 de largura.** As fotos de
`produto.nitron.com.br` sao 1080x1080 com fundo branco: em largura total elas sozinhas valiam
quase um quinto do e-mail. Por isso o padrao e `max-width:300px` centralizado — **arte horizontal
pode ir a 640, foto de produto nao deve**.

### O 8o virou DECORACAO DE NATAL, e saiu todo preco dele (17/12)

Terceira volta no mesmo e-mail, e a ordem do gestor foi curta: *"Nao to vendo muito natal nesse
email, nao precisa ficar falando de valores sempre... Talvez como posicionar na loja para
decoracao de natal"*. Ele estava certo: o texto anterior falava de **dezembro** (o movimento do
dia 26), nao de **Natal**. A data aparecia como calendario, nunca como vitrine.

**O angulo novo e o duplo papel da peca**: ela EXPOE a decoracao de Natal e ela mesma esta a
venda. Tres usos, um por peca, cada um com a foto:
- **na vitrine**, a Prateleira P — estreita, tres alturas no espaco de uma, pisca-pisca passando
  entre as ripas;
- **na ponta de gondola**, o Kit Suporte — coluna de pegada pequena com tampo inteiro, que vira a
  mesa de cesta e panetone;
- **no corredor**, a Arara — pijama de familia, avental, jogo de toalha.

O fecho e o argumento que so existe nesta linha: **o enfeite vai para a caixa em janeiro e ela
nao** — e a decoracao de Natal da loja de que o cliente pode levar uma peca para casa.

- **ZERO valores no 8o**, conferido por varredura: nao ha um `R$` no corpo. A tabela do fardo saiu
  inteira. **O 9o manteve a dele de proposito** — ele e o e-mail de montar a grade de janeiro, e
  alternar faz a cadencia nao virar lista de preco semanal.
- **Olhei a foto do Kit Suporte antes de escrever** (`853_004_N03-02.jpg`): o tampo e madeira
  **inteira**, nao ripada como as prateleiras — e e isso que sustenta cesta e panetone. Detalhe que
  nao estava escrito em lugar nenhum do projeto, e que so a imagem da.
- **Troquei a foto da 863 pela 862 porque o TEXTO dizia "tres alturas".** A 863 e de quatro niveis
  e eu nao a tinha aberto; a 862 eu ja tinha conferido. **Nao descreva peca que voce nao viu** — e
  quando o numero estiver na copia, a foto tem de bater com ele.
- **`<br />` no titulo quebra mal no celular.** "Monte o Natal da sua loja<br />em cima dela" punha
  "loja" sozinha numa linha a 380px. Virou uma frase so, que o navegador quebra onde couber.
- Altura: **2.289px** a 380px sem `<style>`; os quatro cenarios passam, 6 imagens, todas 200.

### Anuar e Merinaldo entregues, e o que a conferencia revelou de pior (17/12)

Os dois segurados em 16/12 (orcamento vencendo no proprio dia) foram reabertos as 12h10 de 17/12.
A API abriu **pedido novo** nos dois, porque desta vez o antigo ja tinha expirado — **1734254**
(Anuar) e **1734253** (Merinaldo), validade **24/12**. Entrega confirmada na conversa nos dois:
ack `[System]: Contact Instance Updated!`, link `status: delivered`, sem linha de desconexao e sem
`This number does not have WhatsApp`. Confirma a regra de 16/12: **refazer o pedido so renova a
validade se o orcamento antigo ja expirou.**

**A CUTUCADA E A REABORDAGEM PERGUNTAM POR UM LINK QUE NUNCA CHEGOU.** Na conversa do Anuar, em
10/12, antes de ele ter recebido coisa alguma:

| hora | o que saiu |
|---|---|
| 19h45 | *"conseguiu abrir aquele link que te mandei pra montar o pedido?"* (`forca-cutucar`) |
| 20h07 | *"Te mandei o acesso pra montar o pedido e fiquei sem retorno (...) Voce chegou a fechar?"* (`forca-perguntar`) |

O link dele estava em `forca_link_erro` desde o dia 9 e **so saiu hoje**. As duas funcoes leem
`forca_link_em` — que e gravado **ANTES** do envio, de proposito — e **nenhuma le
`forca_link_erro`**. Para elas, lead com envio recusado e indistinguivel de lead que recebeu.

**Medido, nao e caso isolado:** dos 10 leads com `forca_link_erro` hoje, **4 ja foram perguntados**
(919, 985, 1185, 1479) e **2 desses tambem cutucados** (919 e 985). Com o Anuar, sao **5** lojistas
que ouviram "voce chegou a fechar?" sem nunca ter recebido o acesso. E a mesma familia do caso
Vania: a maquina fala de um estado que nao existe.

**O conserto e barato e e uma linha em cada:** `and forca_link_erro is null` na audiencia da
`forca-cutucar` e da `forca-perguntar`. As duas sao funcoes pequenas, nenhuma e o `copiloto-lead`.
Decisao do gestor.

**E dois leads NOVOS travaram no mesmo dia, os dois por causa tecnica e com pedido VALIDO:**
1511 (Cicero, pedido 1734257, vale ate 24/12) e 1556 (Leticia, 1734047, ate 23/12). Nesses o
link antigo ainda serve — destravar e so limpar `forca_link_em`/`forca_link_erro` e marcar
`forca_pedir_em = now()`, sem refazer pedido. **O `forca_link_erro` volta a encher sozinho a cada
poucos dias**, entao ou alguem olha a coluna de tempos em tempos, ou a recusa tecnica deveria
voltar para a fila sozinha (com teto, como o `forca_perg_tent`).

## A Nina chamou a lojista pelo nome da DONA DO CNPJ (18/12)

O gestor viu a Nina tratando o contato **11 91511-2506** por "Roberta" e mandou corrigir: *"O nome
nao e Roberta precisa corrigir"*. Nem o lead nem o contato do CRM dizem Roberta — os dois dizem
**Beli Variedades** (lead 654, CNPJ 52.397.359/0001-48, S. Bernardo do Campo/SP, veio da landing).

**A origem e a RAZAO SOCIAL, e o defeito estava no PROMPT.** O CNPJ e de MEI, e em MEI a razao
social e o numero do CNPJ seguido do nome do TITULAR: `52.397.359 ROBERTA DE ALMEIDA FRANCO`.
A `forca-cutucar` e a `forca-perguntar` montavam o contexto do modelo assim:

```
Lojista: Beli Variedades (52.397.359 ROBERTA DE ALMEIDA FRANCO)
```

Dois nomes lado a lado, um deles de gente, nenhum rotulado. O modelo escolheu o de gente.
Ate 16/12 ela acertava ("Prontinho, Beli!" — esse texto e escrito em CODIGO, com `nome`); o
"Roberta" comeca em **17/12 20h31**, na cutucada, e se repete as 21h49 na reabordagem.

**E o erro se AUTO-PROPAGA, que e a parte que assusta.** Em 18/12 as 11h12 quem escreveu
"Bom dia, Roberta!" foi o **`copiloto-lead`**, que nao recebe `empresa` sem rotulo — ele leu
"Roberta" nas duas mensagens anteriores da propria Nina e seguiu. Mesma mecanica da terceira voz
de 27/11: **o que entra na conversa vira instrucao para quem le a conversa depois.**

**Alcance medido:** 52 leads tem razao social no padrao MEI, 44 ja passaram pela cutucada ou pela
reabordagem. Cruzando com `forca_perg_texto` (a reabordagem grava o texto; a cutucada nao),
**3 saidas confirmadas** usaram o nome da razao — e so UMA e erro: no 660 (Vitrine Ultidades) e no
1332 (DM Materiais) a razao social **e** a pessoa que conversa, entao "Douglas" e "Merinaldo"
estavam certos. **Chamar pela razao social acerta por acaso** — e e por isso que nao se faz.

**O filtro do padrao MEI SUBESTIMA o problema**, e a propria previa mostrou: o lead 1510 e
"Geraldo Pereira" com empresa `LILIAN CRISTINA DA SILVA PEREIRA ARMARINHOS` — firma individual sem
o numero na frente, mesmo risco, fora da contagem.

### O conserto, em duas camadas

1. **Licao 587** (entra no prompt sem deploy, e por isso foi a primeira coisa feita): nunca tratar
   a pessoa pelo nome da razao social; sem o nome que a PROPRIA PESSOA escreveu, usar o nome da
   loja ou nome nenhum. Vale para as tres funcoes de uma vez, inclusive o `copiloto-lead`, que e
   quem estava atendendo a Beli naquela manha.
2. **Trava no contexto** — `forca-cutucar` **v10** e `forca-perguntar` **v11**. O campo virou
   `Trate por: <nome>` e a razao social foi para uma linha propria, rotulada
   `Razao social do CNPJ (dado de cadastro, NAO e o nome de quem fala)`, mais uma regra dura no
   bloco de REGRAS. **O rotulo e o conserto de verdade**; a licao e o reforco.

Ritual cumprido nos dois: crons 260 e 274 fechados, publicado, previa pelo `pg_net` (HTTP 200, as
duas funcoes sobem e decidem certo), crons reabertos.

**Alinhar o fonte ao publicado, de novo** (a armadilha de 18/11): o `forca-cutucar` no ar tinha
`Ofereca` e o repositorio tinha `Ofereça`. Um caractere, sem efeito nenhum, e md5 diferente sem
erro de transcricao. O publicado e a verdade.

**O que NAO foi consertado, e e decisao do gestor:** a conversa da Beli ja tem "Roberta" escrito
tres vezes, e a Nina continua lendo aquele historico. A licao 587 deve segurar, mas o unico
conserto limpo e gravar o nome certo em `copiloto_lead.nome` — **e nos nao sabemos qual e**: ela
nunca escreveu o nome dela nesta conversa, so "Olá, bom dia! Muito obrigada pelo envio".

### E o nome CERTO ninguem sabe — porque a landing marca nome de LOJA como confirmado

O gestor respondeu *"Nao sei o nome"*, e a lojista nunca o escreveu. Procurando por que a Nina nao
tinha perguntado, apareceu a causa: a **`lp-lead` grava `nome_confirmado: true`** com o que vier no
campo nome do formulario, **sem passar pelo `nomePlausivel()`** — e o formulario pede "nome e
sobrenome", mas o lojista digita o nome da loja.

Com `nome_confirmado=true` o prompt do `copiloto-lead` diz *"NOME JA CONFIRMADO por ele: Beli
Variedades. Use esse e NAO pergunte de novo."* — ou seja, **a regra de 22/09 (perguntar nome e
sobrenome, de leve e uma vez) fica desarmada exatamente nos leads em que ela mais faz falta.**

**E caso raro, e o numero importa para nao consertar demais: 4 em 136** leads da landing com nome
confirmado (3%) — 654 Beli Variedades, 988 "Central da construção Home Center LtDA", 1096 "DAVÓ
UTILIDADES" e 1297 "Cupertino Distribuidora". Os quatro ja receberam link. Nenhum tem nome de uma
palavra so.

**Conserto aplicado, sem deploy:** `nome_confirmado = false` nos quatro. Isso nao dispara nada — so
devolve a pergunta ao roteiro, para a Nina colher o nome na proxima vez que ela JA for responder.
O `nome` nao corre risco de ser trocado: o upsert regrava com o `nomeCrm`, que e o mesmo texto.

**O `nomePlausivel()` NAO resolveria isto, e e bom saber:** ele exige duas palavras, sem numero e
sem emoji — e "Beli Variedades" passa. Nome de loja com duas palavras e indistinguivel de nome de
pessoa por essa regra.

**O conserto durável, e e decisao do gestor** porque mexe na ponte que recebe os cadastros ao vivo
(quebrar a `lp-lead` faz o lead morrer no Postgres do Replit, como em 05/11): na `lp-lead`, nao
marcar `nome_confirmado` quando o nome traz marcador claro de empresa (LTDA, ME, MEI, `&`,
Comercio, Distribuidora, Variedades, Utilidades, Loja, Home Center). **Filtro estreito de
proposito** — marcar todos os 136 como nao confirmados custaria uma pergunta a mais em 100% dos
cadastros da landing para consertar 3%, e cada pergunta a mais ja foi medida em pontos de
conversao perdidos.

## O CEP com um dígito trocado derruba o pedido, e o lojista ouve "a culpa é nossa" (18/12)

O gestor perguntou por que o **Jackson Emídio de Lima Lima** (lead 1519, TH COMERCIO DE ULITIDADES
PARA O LAR LTDA, CNPJ 57.169.597/0001-10, Brasília/DF) não recebeu o link. O pedido foi recusado
pelo ERP com um `forca_erro_detalhe` que diz exatamente o que houve:

```
Erro ao obter dados do CEP: Não foi possivel resolver o CEP 72820603
```

**Ele digitou `72820-603` na landing; o CEP da loja é `71820-603`** — um 2 no lugar do 1. E a prova
não é dedução: a Receita traz o endereço do CNPJ como *QS 6 CONJUNTO 3 LOTE 41 LOJA*, e o ViaCEP
devolve para 71820-603 exatamente *QS 6 Conjunto 3, Riacho Fundo I, Brasília/DF*. Mesmo endereço.
O 72820-603 não existe em lugar nenhum (72820 é faixa de Luziânia/GO).

**A categoria certa EXISTE na `forca-avisar` e o regex não a alcança.** `RE_CEP` é
`/CEP_NAO_ENCONTRADO/i` — o **código** da API —, e o ERP devolveu a **frase**. Sem casar, caiu em
`nosso`, e às 09h00 de 16/12 (SP) o lojista recebeu:

> *"o nosso sistema nao conseguiu concluir o cadastro. Isso e do nosso lado, **nao do que voce me
> mandou**."*

A mensagem da categoria `cep`, que já está escrita e nunca foi usada, dizia o certo: *"o CEP que
voce me passou nao esta na nossa base (...) me confirma o CEP da loja"*. **É o mesmo estrago do
lead 837 (26/11) por outra porta:** lá o detalhe era opaco; aqui o detalhe diz tudo e o
classificador é que está estreito.

### O lojista TENTOU responder quatro vezes, e tudo era áudio

Depois do aviso ele mandou **1 vídeo e 3 áudios** em 20 minutos (12h03, 12h21, 12h21 UTC). A Nina
respondeu duas vezes que não abre áudio e pediu texto. **Ele parou ali** — silêncio desde 16/12.
É a falta de transcrição (já registrada) custando um lead que estava respondendo na hora.

### Não é um caso: 7 lojistas ouviram "é do nosso lado" quando o dado era deles

Varridos os 31 leads com `forca_erro`:

| o que o detalhe diz | leads | classificado como |
|---|---|---|
| CEP que não resolve | 1519, 1219 | **`nosso`** (errado) |
| só a URL do receitaws | 837, 993, 1253, 1372 | **`nosso`** (errado) |
| e-mail inválido (`ribeirocomercialracing@.com.br`) | 1053 | **`nosso`** (errado) |
| cadastro inativo na Nitron · erro técnico do Sankhya | 1220, 1272 | `nosso` (certo) |
| IE · endereço · CNPJ DV · CNPJ inativo · casa | 18 | reconhecidos |

A **Erika (1219)**, Ponta Grossa/PR, é gêmea do Jackson: digitou `84071-540` e a loja é
`84070-540` — um dígito. Avisada em 05/12 com "a falha é nossa", parada há 13 dias.

**O conserto é alargar dois regexes**, e os dois textos de resposta já existem:
`RE_CEP` casar também `obter dados do CEP|resolver o CEP`, e `RE_CNPJ_NAO` casar `receitaws`.
Um terceiro, `/E-?Mail .* n.o . um endere.o v.lido/`, resolveria o 1053. Mexe em função que fala
com lojista, e o reenvio contradiria a primeira mensagem na mesma conversa (regra de 23/11: ler a
marca antes de reenviar) — decisão do gestor.

**E a lição de método é nova: categoria morta é pior que categoria ausente.** A `cep` existia desde
sempre, com texto escrito e revisado, e nunca disparou uma vez. Ninguém notou porque a ausência não
aparece em lugar nenhum — o lead travado parece atendido. Vale conferir, para toda categoria de
classificador, se ela já casou alguma vez na vida.

### Destravado em 18/12, e a sequência que funcionou

Autorizado pelo gestor ("SIM"). CEP corrigido para `71820603` (cidade/UF ajustadas junto, que
estavam `BRASILIA`/`DF` vindas do endereço da Receita), **mais `forca_pedir_em = now()`** — sem
isso a janela de `forca_link_janela_h` (36h) calaria o lead, que foi criado em 16/12. Depois
`forca-detalhe?lead=1519`, que dispensa a comparação de dados e limpou `forca_erro` e
`forca_protocolo`.

Daí a cadeia andou sozinha, em duas rodadas do cron 258: a primeira gravou o protocolo novo
`ORC-MF6PYXYQ` **sem pedido** (é o `status: processando`, não erro — o POST responde 202 nos dois
casos), e a seguinte, cujo GET empurrou o processamento, fechou o **pedido 1735075**, validade
**25/12**. Link entregue 12h27 UTC, `status: delivered` conferido na conversa, com ack e sem linha
de desconexão.

**O lead ficou 2 dias parado por um dígito, e 9 minutos para destravar depois que se soube qual.**


### A Erika entregue — e no caminho apareceu o QUARTO sinal de falha do Zaptos (18/12)

Mesma receita do Jackson, autorizada pelo gestor ("SIM"): CEP `84071540` → **`84070540`** (o
endereço do CNPJ na Receita é Rua Octaviano Macedo Ribas 125, e o ViaCEP confirma esse CEP para
essa rua), `forca_pedir_em = now()` e `forca-detalhe?lead=1219`. Pedido **1735084**, validade
25/12.

**Mas o primeiro envio do link NÃO chegou, e o sistema achou que tinha chegado.** Às 12h45:29 o
link saiu `status: sent`, com o ack `[System]: Contact Instance Updated!` antes — e **29 segundos
depois** apareceu na conversa:

```
[System]: Nina - Network error while sending the message.
```

**É um sinal novo, o quarto, e nenhuma camada daqui o lê:**

| sinal | desde | lido por |
|---|---|---|
| `The instance is disconnected.` | 26/08 | `campanhas-enviar` |
| `The specified instance does not exist.` | 03/11 | `campanhas-enviar` |
| `This number does not have WhatsApp.` | 16/12 | **ninguém** |
| **`Network error while sending the message.`** | **18/12** | **ninguém** |

O estrago é idêntico ao do Rogerio: `forca_link_em` gravado, `forca_link_erro` nulo, card em "Link
entregue", lojista sem nada. **A checagem de 12s do `ENTREGA_CHECK_MS` não alcança este caso** —
o erro veio aos 29s, com a janela já fechada.

**Reenvio resolveu, e isso diz que a falha é transitória:** limpando `forca_link_em` e marcando
`forca_pedir_em = now()` (sem refazer o pedido, que estava válido), a rodada seguinte entregou às
12h50:29 com `status: delivered` e nenhuma linha de erro depois. **Mesmo número, mesma instância,
5 minutos de diferença.**

**O conserto é a mesma linha que o de 16/12 pede**, agora com dois textos: o `campanhas-enviar`
tratar `This number does not have WhatsApp` **e** `Network error while sending the message` como
recusa. O segundo pede também **nova tentativa**, porque é transitório — o primeiro não (número
errado não melhora sozinho).

**E a lição de método: eu só vi isto porque fui conferir a entrega na conversa.** O banco dizia
entregue, o pipeline dizia entregue, e os dois estavam errados. **"Aceito pelo GHL" não é
"entregue", "entregue" não é "entregue à pessoa certa" — e agora: o sinal de falha pode chegar
DEPOIS de a função ter desistido de olhar.**

**O Jackson foi reconferido no mesmo minuto** e está limpo: `delivered`, sem linha de erro 20
minutos depois do envio.

### O `campanhas-enviar` passou a ler os QUATRO sinais (v36, 18/12)

Autorizado pelo gestor no mesmo dia em que o quarto apareceu. A funcao esta no ar como **version
61**, e o fonte daqui voltou a bater com ela byte a byte.

| sinal do ZaptosWPP | desde | o que a v36 devolve | retenta? |
|---|---|---|---|
| `The instance is disconnected.` | 26/08 | `instancia_caiu` | pausa a instancia |
| `The specified instance does not exist.` | 03/11 | (nome errado no cadastro) | nao |
| `This number does not have WhatsApp.` | 16/12 | **`numero_sem_whatsapp`** | **nao** — numero errado nao melhora sozinho |
| `Network error while sending the message.` | 18/12 | **`erro_rede` + `pode_retentar`** | **sim** — provado passageiro |

- **O REPOSITORIO ESTAVA NA v30 E O PUBLICADO NA v35** — a armadilha de 18/11 ao contrario, e ela
  quase custou quatro versoes. Partir do fonte daqui teria apagado a v31 (queda que le o NOME da
  instancia), a v32/v33 (modo aviso) e a v34 (anexo de e-mail). **Antes de publicar, compare o
  cabecalho dos dois**: o fonte pode ser mais velho que o ar, e o deploy nao avisa.
- **`outra` continua carregando SO queda, de proposito.** E o campo que o `fila-processar` le para
  PAUSAR a instancia nomeada. Numero sem WhatsApp e erro de rede de outra instancia vao em
  `outro_sinal`, informativo — numero errado e problema do DESTINATARIO, nao da sessao, e pausar por
  isso calaria uma assistente inteira, que foi o estrago de 03/09 com outras palavras.
- **O LIMITE QUE FICA: a janela e de 12s e o erro de rede da Erika chegou aos 29s.** Dentro da
  janela a v36 pega; fora, nao. Subir `ENTREGA_CHECK_MS` custa os mesmos segundos em **todo** envio
  bem-sucedido, e a `forca-cadastro` ja morre em `IDLE_TIMEOUT` com lote 3 — entao quem manda
  mensagem unica e cara (o link do Forca, um aviso) pede mais com `checar_ms` na propria chamada.
  Mudar o padrao e decisao do gestor, e **nao foi feita**.
- **Como conferir qual versao esta no ar, sem mandar nada:** `{"diag":true}`. A v36 devolve
  `versao`, `recursos` e, novo, `sinais_lidos` com as tres frases.
- **Sem `deno` nesta sessao, o `tsc` serve de controle de transcricao.** `tsc --noEmit --skipLibCheck
  --target es2022 --lib es2022,dom,dom.iterable` acusa erro de sintaxe e de tipo; o unico ruido e
  `Cannot find name 'Deno'` e o `req` implicitamente any, que o runtime Deno tipa. Depois disso,
  conferir os IDs fixos (LOC, RENATO, FID_*) com grep antes de publicar.
- **EU CRIEI UM CONTATO DE TESTE SEM QUERER, e a licao ja estava escrita aqui.** Chamei `lookup` com
  um numero inventado para validar o caminho do contato; o `garantirPorFone` **cria** quando nao
  acha, e nasceu um contato com a Nina como dona. Apagado em seguida (`delete-contact`). **`lookup`
  nao e leitura** — ele garante o contato. Para so conferir, use numero que ja existe, ou
  `lookup-contact` do GHL.

### O link preso NAO e silencio: ele vira a Nina prometendo e o lojista cobrando (18/12)

O lead **1511 (Cicero Ferreira da Silva**, 88 9381-9027, Vianopolis/GO) e o caso completo do defeito
que em 17/12 estava registrado so em tese. O link dele existia desde **17/12 12:20** e nunca saiu:
o ack `[System]: Contact Instance Updated!` nao voltou na janela e o `campanhas-enviar` recusou o
texto para nao sair pela instancia antiga — **a protecao funcionou**, e foi exatamente ela que
ninguem leu depois.

O que aconteceu nas 26 horas seguintes, na ordem:

| quando | o que |
|---|---|
| 17/12 12:12 | a Nina promete: *"ja estou montando o mix (...) ja te volto com isso aqui mesmo"* |
| 17/12 12:20 | o envio do link e RECUSADO (`forca_link_erro`) |
| **17/12 13:17** | o `camp-pipeline` move o card para **"Link entregue"** |
| 18/12 12:28 | a `forca-perguntar` pergunta *"o que pesou pra ainda nao ter fechado o pedido?"* |
| 18/12 12:37 | ele responde **"O orcamento nao veio"** |
| 18/12 12:39 | *"Mande as fotos das coisas e o preco"* |
| 18/12 13:06 | a **Roberta** entra a mao: *"ja estou verificando o que esta travando"* |
| 18/12 13:12 | ele: **"Eu so posso comprar vendo o preco"** |
| 18/12 13:15 | a Nina: *"a Roberta ja ta cuidando (...) assim que liberar, volto com o link"* |

**Tres camadas mentiram ao mesmo tempo, e cada uma por ler `forca_link_em` em vez de
`forca_link_erro`:** o pipeline marcou "Link entregue", a reabordagem cobrou um pedido que nao
podia existir, e a Nina prometeu um link que ja estava pronto e preso. **A marca e gravada ANTES do
envio de proposito** (licao do `toques`) — entao ela prova TENTATIVA, nunca entrega. Quem quiser
saber se o lojista recebeu tem de ler `forca_link_erro` junto, e so a conversa prova de verdade.

**O conserto continua sendo uma linha em cada uma** (`and forca_link_erro is null` na audiencia da
`forca-cutucar` e da `forca-perguntar`, e a mesma leitura no `camp-pipeline`) — proposto em 17/12,
e agora com dano medido: o lojista cobrou, um humano teve de entrar, e o lead passou por
`status='frio'` sem nunca ter recebido nada.

**Destravar e barato quando o pedido ainda vale:** limpar `forca_link_em` e `forca_link_erro` e
marcar `forca_pedir_em = now()` (sem este ultimo a janela de 36h cala o lead). Entregue as 14:20 de
18/12, `delivered` com ack conferido na conversa. **Nao refazer o pedido** — o 1734257 valia ate
24/12, e refazer so renova validade depois de expirado.

**A fila nao se esvazia sozinha:** `forca_link_erro` volta a encher a cada poucos dias. Em 18/12
sobravam tres com pedido VALIDO e erro puramente tecnico — 1535 (Monica, 1734338), 1549 (Israel,
1734277, **ja cutucado sem ter recebido**) e 1556 (Leticia, 1734047).

**Os tres restantes sairam em 18/12 14h25 UTC**, com ack e `delivered` conferidos um a um na
conversa. Nos tres a Nina estava com promessa em aberto — Monica *"assim que o mix estiver pronto
eu te mando"* (07h15 SP), Israel *"ja to montando de novo o mix da Bebely Make"* (09h50), Leticia
*"to rodando a montagem do seu mix de novo agora"* (17/12 18h41) — e o Israel ja tinha escrito
**"Nao veio nada"** as 09h47. Link preso nao fica quieto: ele vira promessa repetida.

**E a conversa do Israel trouxe a 2a medicao do `Network error while sending the message`, de novo
FORA da janela de 12s:** a cutucada saiu 12:45:38 UTC e o erro apareceu **12:46:04 — 26 segundos
depois**. Com a Erika (18/12 de manha) foram 29s. **Duas de duas ocorrencias chegaram depois dos
12s do `ENTREGA_CHECK_MS`**, entao na pratica a v36 do `campanhas-enviar` **nao alcanca este sinal**
pelo caminho normal — ela so o pegaria com `checar_ms` maior na propria chamada. Subir o padrao
custa os mesmos segundos em TODO envio bem-sucedido e a `forca-cadastro` ja morre em `IDLE_TIMEOUT`
com lote 3; o ajuste barato e passar `checar_ms` maior so na entrega do link, que e mensagem unica
e cara. **Decisao do gestor, e ainda nao foi feita.**
(No Israel o erro foi transitorio: a mensagem apareceu entregue logo depois e ele respondeu.)

### "Nao recebeu o link" que RECEBEU: o caso Arline, e a reabordagem prometendo o que nao existe (18/12)

Lead **1540, ARLINE NATALY BARROSO LEAO / PRICE SOLUTIONS LTDA**, CNPJ 56.099.142/0001-02, Sao
Paulo/SP, 11 91308-7474. O gestor mandou verificar porque ela "nao recebeu o link". **Recebeu** —
16/12 14:16:10, `status: delivered`, com ack antes e nenhuma das quatro linhas de falha depois. O
pedido 1733515 vale ate **23/12** e o link continua bom.

**O que ela nao recebeu foi o ORCAMENTO, e ele foi prometido por DUAS vozes.** A linha do tempo
explica melhor que qualquer diagnostico:

| 16/12 | o que |
|---|---|
| 14:09 | cadastro na landing Nitron Direto (veio do **Google**: `gclid` + `gad_campaignid`) |
| 14:16 | **o link sai sozinho**, 6 min depois do cadastro, antes de ela ter escrito uma linha |
| 14:19 | a primeira coisa que ela escreve: **"Preciso falar com um vendedor"** |
| 14:20 | **a Roberta assume** (`source: "app"`) e atende a mao o dia inteiro |
| 19:31 | ela da as quantidades: **43 gaveteiros de 4 gavetas + 51 pasta maleta** |
| 19:32 | a Roberta pede os dados; ela manda razao social, CNPJ, **IE**, e-mail e endereco completos |
| 19:33 | *"so um momento ta"* — **e o orcamento nunca saiu** |

**O lead que vem da landing ja chega com o link entregue — e isso nem sempre e o que ele quer.** Ela
nao queria catalogo: queria dois itens. O envio automatico chegou certo, no numero certo, e mesmo
assim a conversa comecou com "preciso falar com um vendedor". **Link entregue nao e demanda
atendida**, e o card em "Link entregue" escondia exatamente isso.

### A `forca-perguntar` prometeu entregar o mix, e ela NAO TEM COMO

Em 17/12 19:47 a reabordagem escreveu:

> *"Com o CNPJ da Price Solutions ja estou montando o mix certo pra sua loja, com os itens que voce
> pediu (gaveteiro 4 gavetas e pasta maleta) — ja volto com isso em instantes"*

**Essa funcao roda SEM FERRAMENTA, de proposito**: ela produz uma frase, nao uma rodada de
qualificacao. Nao existe nada atras daquela promessa — e o lead ja tinha `forca_link_em` gravado
desde 16/12, entao nenhuma maquina reenvia nada. O modelo leu a conversa, viu a Roberta prometendo
orcamento, e **adotou a promessa em vez de fazer a pergunta que e o trabalho dele**. E a terceira
voz de 27/11 de novo, agora contaminando uma funcao minha: o prompt le a conversa inteira, entao o
que um humano escreve ali vira instrucao para a IA que passa depois.

**O controle antes de chamar de epidemia:** varridos os 322 leads com `forca_perg_texto`, cinco
casam com palavras de promessa e **quatro sao falso positivo** — "voce ainda esta montando o
pedido?" e justamente a pergunta certa. **E 1 em 322**, nao 5. Numero pequeno conferido na fonte
continua valendo mais do que numero grande suposto.

**A conta que ela esta esperando** (SP capital, **frete CIF 0%**, preco de tela = 194 / 0,90):

| item | ref | 194 | tela |
|---|---|---|---|
| GAVETEIRO COM 4 GAVETAS (004/4, branca/preta/rosa) | 004.006.002/003/012 | R$ 27,60 | **R$ 30,67** |
| MALETA ORGANIZA TUDO C/ DIVISORIAS MOVEIS (164) | 164.006.001 | R$ 34,62 | **R$ 38,47** |

**O multiplo de venda e 6 nos dois, e 43 e 51 nao sao multiplos** — e o mesmo detalhe que pegou o
gaveteiro do Danilo. Arredondando para baixo (42 + 48) da **R$ 3.134,70, abaixo do minimo de
R$ 3.500**; para cima (48 + 54) da **R$ 3.549,54**, que passa o minimo e nao chega aos R$ 5.000 do
desconto. Estoque cobre: gaveteiros com milhares disponiveis, maleta com 153.

### O CNPJ com 12 digitos trava tudo — e os 2 que faltam sao CONTA, nao palpite (18/12)

Lead **1545, Neto Salviano / Casa Neto Salviano**, 64 8155-0141, Planaltina/DF, veio do **anuncio
META** (tags `whatsapp`, `nina`, `ads` — nao e da landing). O gestor mandou verificar porque "nao
recebeu o link ja enviou os dados". **Ele enviou quase tudo**: e-mail, CEP, endereco escrito,
telefone de contato e o ramo. **Faltam os 2 ultimos digitos do CNPJ** — ele escreveu
`63.111.229 0001`, que sao 12 de 14.

Sem CNPJ a ferramenta `link_pedido` recusa (`link_exige_cnpj`), entao **nunca houve
`forca_pedir_em`, nunca houve pedido e nunca houve link**. Nao e falha de envio: e falta de dado.
A coluna `cnpj` esta NULL, e **a Nina fez certo** — pediu os digitos que faltam as 12h02 de SP de
18/12, com todas as letras ("ele tem 14 ao todo, veio so 63.111.229/0001"). Ele ainda nao respondeu.

**Mas nao e preciso esperar: o digito verificador do CNPJ e deterministico.** `631112290001` da
**13**, e a Receita confirma que o numero e exatamente a loja dele:

| campo | valor |
|---|---|
| CNPJ | **63.111.229/0001-13** |
| razao social | A. & M. CASAS NETO SALVIANO JESUS LIBERTA LTDA |
| nome fantasia | **CASAS NETO SALVIANO** |
| situacao | **ATIVA** (aberta 09/10/2025, micro empresa) |
| CNAE | 4759-8/99 — varejista de artigos de uso domestico |
| municipio | PLANALTINA |

Tres conferencias independentes batem: o nome fantasia e o que ele disse, o municipio e o dele, e o
CNAE e de lojista. **Deduzir o DV so e seguro assim** — a conta sozinha prova que o numero e
VALIDO, nunca que e DELE (a licao do lead 837: digito verificador valido nao prova que o CNPJ
existe, e existir nao prova que e o certo).

- **O endereco da Receita e Planaltina/GO e o CEP dele e Planaltina/DF**, e isso esta explicado na
  propria conversa: *"era em Planaltina de Goias, mas mudamos para o DF"*. O ViaCEP resolve o
  73340-606 em Quadra 6 Conjunto 6F, Jardim Roriz, Brasilia/DF — exatamente o endereco que ele
  escreveu. **A Receita tem logradouro preenchido** ("7 MR 12"), entao o gatilho do lead 751 nao
  deve disparar.
- **Frete CIF de Brasilia = 9%** (`DF - Capital`), e o CNPJ **nao e cliente** em
  `AD_VW_COM_CADCLIENTES` — sem trava de representante nem de Clube a esperar.
- **Destravar e uma linha**: gravar o `cnpj` e marcar `forca_pedir_em = now()`. A `forca-cadastro`
  abre o pedido e entrega o link na mesma rodada.

**E ele e a TERCEIRA voz sobre o pedido minimo, desta vez com concorrente e numero:** *"o pedido
muito alto, a PlasUtil 2.000 pelo site 3.000 pelo o representante com a entrega!"* (18/12 13h12
UTC). Regis e Pauluck foram as duas primeiras. A Nina respondeu certo — *"e minimo de fabrica, nao
da pra baixar"* — e emendou os 10% acima de R$ 5.000, que e o que ela pode dizer.

### O lead 1545 entregue — e o meu update foi REDUNDANTE (18/12)

Pedido **1735257**, protocolo `ORC-3E48DTFQ`, validade **25/12**, link entregue 15:55:54 UTC com
ack `[System]: Contact Instance Updated!` antes, `status: delivered` e nenhuma das quatro linhas de
falha depois. A cadeia inteira levou **5min28s** do `forca_pedir_em` ao link na mao dele.

**Mas eu gravei o CNPJ as 15:50:02 e ele ja o tinha mandado as 15:45:11** — `63.111.229 0001-13`,
com o mesmo digito 13 que eu havia calculado. O `cnpjDoTexto()` pega isso sozinho, e pegou: as
15:51 a Nina ja estava pedindo so o e-mail. Ou seja, **a conta do DV estava certa e o update nao
era necessario** — o unico efeito util dele foi o `forca_pedir_em`, que a janela de 36h exige.

**A licao e de metodo, e e barata: antes de completar um dado a mao, releia a conversa.** Entre o
diagnostico e a autorizacao do gestor passaram minutos, e nesse intervalo o lojista respondeu. Eu
reportei "ele ainda nao respondeu" com base numa leitura que ja tinha envelhecido. Nao houve dano
(o valor era o mesmo), mas podia ter havido: se ele tivesse mandado outro numero, o meu palpite
teria sobrescrito o dado dele.

**De brinde, a prova independente do DV:** o 13 que a conta local deu e exatamente o que ele
digitou. Isso **nao** generaliza — DV correto continua provando so que o numero e bem formado, nao
que e o dele (licao do lead 837). Aqui a confirmacao veio da Receita (fantasia CASAS NETO SALVIANO,
ATIVA, CNAE 4759-8/99) e depois dele proprio.

**E o nome dele nao e "Neto Salviano Filho"** — e **Antonio Salviano da Silva**, dito por ele as
15:46 e gravado com `nome_confirmado=true`. "Neto Salviano" e o nome da LOJA. E a mesma familia do
caso Beli/Roberta de hoje de manha, por outra porta: o campo `nome` do lead nasceu com o nome do
negocio. A Nina ja o trata por Antonio.

### "Ja e cliente, solta o link" — e ser cliente e exatamente o que BARRA (18/12)

Lead **1568, Margarete Baldo / BONA GENTE COMERCIAL LTDA**, CNPJ 01.150.822/0001-11,
Joinville/SC. Ela escreveu em 17/12 pedindo orcamento de caixa plastica para revenda em pregoes.
O gestor mandou soltar o link ("ja e cliente nitron"), eu reportei a trava, ele reafirmou, e o
disparo foi feito.

**A API recusou, como previsto:** `CLIENTE_COM_REPRESENTANTE`, protocolo `ORC-F4XSGBHW`, **nenhum
pedido aberto e nenhum link**. Terceiro caso registrado desse codigo (os outros: 670 POLYPUS,
16 LUISA MESQUITA).

| | |
|---|---|
| codparc | **107124**, ativo, nao bloqueado |
| **representante** | **CODVEND 58, ROBERTO** (contato em `snap_rep`) |
| tabela | **172** — Especial CIF Regiao Sul (**nao** e Clube: 153/155/159) |
| historico | **uma** compra, 03/07/2026, **R$ 16.811,32** |
| hoje | **168 dias sem comprar**, situacao PERDIDO |

**A inversao que vale guardar: "ja e cliente" nao facilita o link — e o que o impede.** A trava
existe para nao tirar o cliente do representante dele, e ela nao tem chave do nosso lado: a conta
e do Forca. Nao ha como "montar o link" daqui enquanto o CODVEND estiver no cadastro.

**O que dava para fazer, e foi feito: impedir que a recusa virasse a mensagem CONTRARIA.** A
categoria `casa` estava em `forca_aviso_tipos`, entao a recusa faria a Nina dizer a ela que o
atendimento dela e por representante — o oposto do que o gestor pediu. Tirei `casa` da lista
antes de disparar, **devolvi a chave logo depois** e marquei `forca_aviso_em` so no 1568, que
segura o aviso naquele lead sem mexer em mais ninguem. Conferido na conversa: **nada saiu depois
do disparo** (ultimo outbound 18:46, disparo 19:17).

**E a Nina ja tinha resolvido isso sozinha, bem, as 18h00** — antes do disparo: *"esse CNPJ ja e
cadastrado com a gente (...) Ja acionei o time responsavel por esse cadastro pra retomar com
voce."* Ela respondeu "Ok certo". E a licao 443 funcionando. **Entao a lojista nao esta no escuro:
ela esta esperando o time, nao o link.**

**O unico caminho que resta e HUMANO e e no Sankhya:** tirar o CODVEND 58 do cadastro 107124 (ou
passar para AUTO ATEND. 67). O MCP daqui e somente leitura. Feito isso, reabrir e um
`forca-detalhe?lead=1568` e o link sai na rodada seguinte. **Aguardando decisao do gestor** —
porque isso tira uma cliente de R$ 16,8 mil de ticket do representante dela.

### E o caminho humano funcionou no mesmo dia — link entregue (18/12)

O gestor trocou o vendedor no Sankhya (codparc 107124 passou para **CODVEND 67, AUTO ATEND.**) e
mandou soltar. Conferi o cadastro ANTES de reabrir — custa uma consulta e evita gastar uma
tentativa do teto `forca_retomar_max` numa trava que ainda estivesse de pe.

`forca-detalhe?lead=1568` limpou `forca_erro` e `forca_protocolo` (`forca_retomadas: 1`,
`mudou: ["(manual)"]`), e dai a cadeia andou sozinha em duas rodadas do cron 258: a primeira
gravou o protocolo novo `ORC-Y7NVRAM7` **sem pedido** (o `status: processando`, nao erro), e a
seguinte fechou o **pedido 1735504**, validade **25/12**. Link entregue 20:11:30 UTC, conferido
na conversa: ack `[System]: Contact Instance Updated!` as 20:11:08, `status: delivered`, nenhuma
das quatro linhas de falha. **Do "cadastro alterado" ao link na mao dela: 13 minutos.**

- **`forca_aviso_em` que eu tinha marcado para segurar o aviso foi LIMPO depois.** Ela e marca de
  supressao, nao de historico: deixada preenchida, caloria o aviso do PROXIMO erro desse lead.
  Quem silencia um aviso a mao e dono de desfazer o silencio quando o motivo acaba.
- **O segredo da chave de servico no vault chama-se `supabase_service_role`, nao `SRV_JWT`.**
  Chamei o `pg_net` com o nome errado e o `'Bearer ' || null` virou NULL — o `jsonb_build_object`
  manda o header vazio e a funcao responde `401 UNAUTHORIZED_NO_AUTH_HEADER`. Nao e a funcao: e o
  header que nao existiu. `select name from vault.decrypted_secrets` antes de montar a chamada.

## A Nina pediu um dado que ja tinhamos e prometeu um mix ja entregue (lead 1620, 20/12)

O gestor apontou um contato com quem a Nina *"ficou devendo uma resposta"*. Ficou mesmo, e a
conversa inteira cabe em 16 minutos de sabado. Lead **1620**, supermercado/mercearia no interior
do CE, vindo da landing Nitron Direto:

| hora (SP) | o que |
|---|---|
| 16:44 | o lead chega pela landing, com CNPJ, CEP, e-mail e ramo ja preenchidos |
| **16:50:38** | a `forca-cadastro` **ENTREGA O LINK** (pedido 1736197, validade 27/12), `status: delivered` |
| **16:50:42** | **4 segundos depois**, o `copiloto-lead` manda: *"Pra eu ja montar sua lista com os precos certinhos, so preciso do seu e-mail"* |
| 16:56 | ele responde com o e-mail |
| 17:00:45 | a Nina: *"Com seu CNPJ ja estou montando o mix certo pra sua loja (...) **Ja volto com a resposta por aqui**"* |
| 17:17 | o `camp-pipeline` move o card para **"Link entregue"** |
| — | **e nunca mais nada** |

**Sao DOIS defeitos em sequencia, e o segundo e o que o gestor viu.**

1. **O e-mail ja era nosso quando ela o pediu.** `email_origem = "contato do CRM"` — a ponte da
   landing gravou o endereco as 16:44, e foi com ele que a `forca-cadastro` abriu o pedido as
   16:50. Ou seja, o dado foi pedido **seis minutos depois de ja ter sido usado**. E a licao do
   Cassio por outra porta: o `jaSei` nao conta ao modelo o que ja esta na linha do lead.
2. **"Ja volto com a resposta" nao tinha maquina atras.** O `link_pedido` marcou
   `forca_pedir_em` as 17:00:17, mas a `forca-cadastro` **pula quem ja tem `forca_pedido`** — e
   nao existe reenvio de link neste fluxo (a licao da Vania, 26/11). A promessa morreu ali.

**A corrida e nova e vale guardar:** em lead da landing as duas maquinas falam quase juntas. A
`forca-cadastro` (cron 258) entrega o link e o `copiloto-lead` (cron 147) responde a mensagem de
abertura na mesma janela de segundos — **nenhuma das duas sabe o que a outra acabou de mandar**.
Com 4 segundos de diferenca o lojista recebeu o acesso e, logo abaixo, um pedido de dado para
"montar a lista" que ele ja tinha recebido.

**E nada o resgata sozinho**, por tres travas que estao certas uma a uma: a ultima mensagem e
NOSSA (entao o `copiloto-lead` nao tem o que responder), o toque de seguimento nao fala sabado
depois das 13h nem domingo (`foraHorarioComercial()`), e a `forca-cutucar` e a `forca-perguntar`
perguntam *"conseguiu abrir?"*, nao *"aqui esta o que eu prometi"*.

**O link esta VIVO** (`delivered`, validade 27/12), entao o conserto para ele nao e refazer pedido:
e uma mensagem que cumpre a promessa e aponta o link que ja esta na conversa dele.

**O conserto durável e o mesmo ja proposto e ainda nao feito:** o toque de seguimento e o prompt
lerem `forca_link_em`. Enquanto nao lerem, todo lead da landing corre o risco de ouvir a Nina
oferecer o que ele ja tem na mao.

**A mensagem que cumpre a promessa saiu em 21/12 (domingo), autorizada pelo gestor**, pela
instancia da Nina, apontando o link que ja estava na conversa. Entrega conferida: ack
`[System]: Contact Instance Updated!` as 11:47:45 (bind confirmado em 1,9s), texto as 11:48:06 com
`status: delivered`, e **nenhuma das quatro linhas de falha** nos tres minutos seguintes — a espera
longa e de proposito, porque as duas ocorrencias medidas do `Network error while sending the
message` chegaram aos 26s e 29s, fora da janela de 12s do `ENTREGA_CHECK_MS`. Pedido **nao** foi
refeito: refazer so renova validade depois de expirado.

**E a mensagem saiu SEM ACENTO, por reflexo meu de montar o texto em SQL.** "ja esta montado",
"organizacao", "preco", "regiao", "sabado" — enquanto a mensagem da Nina logo acima, na mesma
conversa, tem todos os acentos. Nao muda o sentido e nao justifica uma segunda mensagem (a regra de
23/11: reenvio na mesma tela parece correcao de si mesmo), mas o lojista ve a diferenca. **Texto
montado a mao em `jsonb_build_object` e texto que chega na tela de alguem, nao log** — e a mesma
licao do texto de reserva da `forca-perguntar`, que precisou ganhar acento depois de sair de
verdade. Escrever sem acento e seguro em nome de coluna e em log; em corpo de mensagem, nao.

## A REATIVACAO JA ESTA EM PRODUCAO DIARIA, e o registro dizia que nao (21/12)

Pedido do gestor: *"pedir para Nina reiniciar uma conversa com os contatos que nao responderam
sabado 19/12 e domingo 20/12, tem muitos que nao interagiram com ela"*. Antes de montar qualquer
disparo, medi — e o que apareceu foi uma maquina que este arquivo dava como desligada.

**Existe o cron `nina-reativa-onda2` (jobid 248), ATIVO**, `*/4 12-18 * * 1-6` — de 4 em 4 minutos,
**9h as 15h de SP, segunda a sabado**. Este arquivo dizia, desde 03/11, que o cron da reativacao
tinha sido removido e que *"`reativa_ativo` continua `sim` e sem cron nada sai sozinho"*. **Isso
deixou de ser verdade em algum momento e ninguem registrou** — e a chave `reativa_max_dias` tambem
foi de 7 para **60**, ou seja, a faixa autorizada em 03/11 ("os 96 mais quentes") virou dois meses.

Estado medido em 21/12 de manha: **1.187 leads ja reativados no total**, 244 na fila, e **16
mensagens entre 09h00 e 09h13 de hoje**, com a rodada seguindo ate as 15h. E o terceiro caso da
mesma familia (`nitronmob-nina-10min` jobid 196 e os tres crons do recrutamento): **cron ativo que
nao esta em lugar nenhum da documentacao**. Antes de propor rotina nova, listar `cron.job`.

### O publico que ele descreveu e exatamente o que a trava de 48h segura

No fim de semana **47 leads** receberam mensagem nossa: 26 reativacoes e 1 cutucada no sabado, 12
reabordagens, 7 links no sabado e 5 no domingo. Desses, **29 tem link entregue e pedido aberto** e
**7 nunca escreveram uma linha**.

**Mas eles nao entram na fila de hoje**, e a razao e a trava certa: `reativa_silencio_h` = 48h conta
de `atualizado`, entao quem foi tocado no sabado so abre hoje a noite e quem foi tocado no domingo
abre amanha. Sao **84 leads presos pelo silencio** hoje de manha. A fila de 244 que esta andando e
de gente parada ha mais tempo — nao e esse grupo.

**E 26 dos 47 JA RECEBERAM a reativacao no proprio sabado.** O teto da `nina-reativa` e **uma por
lead**, de proposito. Mandar outra hoje seria a segunda mensagem espontanea em dois dias, que e
exatamente a forma do toque duplicado de 28/10 e de 24/11 — e o teto de espontaneas conta na
conversa do CRM justamente para isso.

### EU TROQUEI OS DIAS DA SEMANA, E O ERRO FOI PARA A TELA DO LOJISTA

**19/12 foi sabado, 20/12 foi domingo e hoje 21/12 e segunda** — o gestor escreveu certo e eu e que
vinha chamando o dia 20 de sabado desde ontem. O registro do lead 1620 diz "16 minutos de sabado" e
esta errado: a conversa dele foi **domingo**. Pior: a mensagem que saiu para ele hoje as 11h48 diz
*"naquele link que te mandei sabado"*, e o link foi entregue no **domingo**.

Nao justifica uma segunda mensagem (a regra de 23/11), e um lojista provavelmente nem repara. Mas e
a mesma doenca de 16/09 em escala minima: **numero ou data na boca da Nina sem conta atras**. O
`haDias()` existe no `copiloto-repasse` exatamente porque escrever "ha dois dias" a mao erra.
**Quando a data entrar num texto que vai para fora, calcule-a — nao a escreva de cabeca.**

## SUFRAMA: o fluxo inteiro NAO SABE o que e isso, e o beneficio vale 6,5% medidos (21/12)

Pergunta do gestor sobre um lead de **Macapa/AP** (lead 1609, veio da landing pelo Google):
*"tem o beneficio suframa, referente ao link de vendas, como fica esse caso? voce ja gera um link
com esse desconto de beneficiario?"*

**NAO, e nao ha como gerar — por tres motivos independentes, todos medidos:**

1. **A palavra SUFRAMA nao existe em lugar nenhum do projeto.** Zero ocorrencias no repositorio
   (grep recursivo), zero em `copiloto_config`, zero nas licoes da Nina. Nao ha chave, percentual
   nem regra. As quatro licoes que falam de IPI (560, 565, 566, 576) sao sobre **como consultar o
   Sankhya**, nao sobre o que dizer ao lojista.
2. **A API do Forca nao tem campo para isso.** O corpo aceito continua `cnpj, contato, email,
   whatsapp` + `entrega{cep, numero, complemento}` — nao ha inscricao SUFRAMA nem regime fiscal. E
   mandar assim mesmo nao resolve: a sonda de 23/11 provou que **a API aceita campo extra em
   silencio e o descarta** (o controle `zzz_campo_que_nao_existe` passou).
3. **SUFRAMA nao e desconto, e regime fiscal.** Isencao de IPI — e, conforme o caso, ICMS e
   PIS/COFINS — muda a NOTA, nao o preco de tabela, e depende de inscricao ativa e da internacao
   comprovada da mercadoria. Nao e um `~F<perc>` que se pendura no link: e TOP fiscal + cadastro
   no ERP, e quem faz isso e pessoa.

### O tamanho do beneficio, medido — e por que ele NAO aparece na tela

`AD_VW_COM_CADPRODUTOS`, produtos ativos: **2.682 com `PERC_IPI` = 6,5%**, 730 com zero, e 7 casos
soltos (9,75 · 15 · 1,3). Ou seja, **a isencao de IPI vale 6,5% na esmagadora maioria da linha** —
e dinheiro de verdade, nao detalhe.

**Mas ela nao muda o preco do link, e isso e estrutural:** o preco de tabela e sem IPI (a propria
view diz `FATURAMENTO_ITEM` = valor do item **sem IPI/ST**, enquanto `VALOR_NOTA` = total **com**
IPI/ST/frete). O IPI e somado no faturamento. Logo **a tela esta certa como esta**, e o beneficio
aparece depois, na nota. Dizer ao lojista que "o link ja vem com o desconto" seria falso nos dois
sentidos: nao vem, e nao e ali que ele entra.

### A Nitron ATENDE Zona Franca, e com volume

Ultimos 12 meses, clientes PJ de **AM, AP, RR, AC e RO**: dezenas de notas pelas TOPs **3200,
3213, 3214, 3218, 3246 e 3247**, quase todas a prazo longo (30-40-50…120 dias, 60-90-120). So no
AP ha uma nota de **R$ 222.024,30**. Entao "trabalhamos com SUFRAMA" — o que a Roberta respondeu ao
lojista — **e verdade e tem lastro**.

**O que NAO da para ver deste perfil, e e preciso dizer em vez de supor:** qual dessas TOPs e a de
Zona Franca. A descricao da TOP nao esta em nenhuma view liberada (so a de DEVOLUCOES tem
`TOP_DESCRICAO`), e a **inscricao SUFRAMA do cliente mora na `TGFPAR`**, que este perfil nao
alcanca. Para medir isso direito falta uma coluna na `AD_VW_COM_CADCLIENTES` (inscricao SUFRAMA) ou
uma view de TOPs — pergunta para o TI, nao teste nosso.

### Dois numeros da praca dele que ninguem olhou, e um deles conflita com o que a Nina fala

| | |
|---|---|
| frete CIF de Macapa (`AP - CAPITAL`) | **15%** — o patamar mais alto da tabela |
| **venda minima CIF da regiao** | **R$ 5.000** |

**O minimo CIF da praca dele e R$ 5.000, e a Nina anuncia R$ 3.500 para todo mundo** (ordem do
gestor em 26/10, e a `venda_min_cif` ficou como dado, nao como regra de conversa). Ele perguntou
exatamente *"para pedido minimo tem desconto?"* e ouviu os 3.500. Nao e erro da Nina — e a regra
em vigor —, mas e um lojista do Norte montando pedido contra um minimo que a regiao dele pode nao
aceitar. **Decisao do gestor.**

### A Nina fez CERTO, e isso e o contrario do caso de 27/11

Quando ele escreveu *"temos o beneficio suframa somos isentos de IPI e descontos"*, ela respondeu:
*"Ja registrei aqui o seu beneficio de Suframa, isencao de IPI e desconto — isso e condicao
especial que o vendedor confirma certinho com voce, ja encaminhei junto com seu caso."* Ela **nao
prometeu aplicar**, nao inventou percentual, e gravou no `resumo` do lead. No boleto faturado que
ele pediu em seguida, repetiu a regra certa (a vista ou 6x no cartao na primeira compra, licao de
26/10). **Sem lição nenhuma sobre SUFRAMA, ela acertou por disciplina de nao prometer.**

A **Roberta assumiu as 10h42** (*"aqui na Nitron trabalhamos com SUFRAMA (...) voce ja possui
cadastro ativo na SUFRAMA?"* e *"vou verificar os descontos e ja te retorno"*) — entao o caso esta
com humano, que e exatamente onde ele tem de estar.

**Propus uma licao de SUFRAMA para a Nina e o gestor disse NAO** (21/12). Nao insistir: a
decisao e dele e foi tomada. Fica so o registro de que **hoje ela improvisa** — acertou neste caso
por disciplina de nao prometer, e a proxima depende disso continuar valendo. Se um dia o assunto
voltar, o conteudo seria: reconhecer que a Nitron atende SUFRAMA, dizer que a isencao entra na
NOTA mediante inscricao ativa, e passar ao comercial **sem citar percentual**.

## "SEM E-MAIL" VIROU BECO SEM SAIDA, e o e-mail estava na conversa havia 13 minutos (21/12)

Caso pedido pelo gestor. Lead **1598**, Serranopolis/GO, veio da landing em **19/12**. A conversa
inteira dura 2h10 de sexta, e o fim dela e uma promessa que faz dois dias que nao se cumpre:

| hora (SP) | o que |
|---|---|
| 09:35 | cadastro na landing; card criado no funil |
| 09:46 | a Nina pede o e-mail (o cadastro chegou sem) |
| **11:27** | **ela manda o e-mail**, mensagem `inbound`, texto limpo |
| 11:30 | a Nina: *"Perfeito, recebido! (...) Volto com a resposta aqui num instante"* |
| 11:33 | ela: **"Estou aguardando"** |
| **11:40:29** | a `forca-avisar` manda: *"Faltou so o seu e-mail (...) Me manda por aqui"* |
| **11:40:36** | **7 segundos depois**, a Nina: *"Ja esta tudo rodando, so mais um instante"* |
| 11:41 | ela: **"Ok. Estou aguardando"** |
| 11:45 | a Nina: *"So mais um instante, ja ja o link do seu mix chega aqui"* |
| 12:17 | o card anda para **"Dados completos"** |
| — | **e nada mais, ate hoje** |

### Tres defeitos, e o terceiro e o que prende o lead para sempre

1. **A `forca-cadastro` passou 13 minutos DEPOIS do e-mail chegar e gravou "nao achei na
   conversa".** O `emailDaConversa` le as 60 ultimas mensagens, filtra `inbound` e aplica o
   `RE_EMAIL` — que casa com maiuscula e casaria com aquele endereco. O codigo esta certo; o que
   falhou foi a LEITURA. E **a funcao nao distingue os dois casos**: `if (!rc.ok) return ""` e
   `catch { return "" }` devolvem a mesma string vazia de quando realmente nao ha e-mail, e o texto
   gravado **afirma** ter procurado nos tres lugares.
   **E a licao de 17/11 e 24/11 pela terceira vez, em funcao diferente:** `sd?.opportunities || []`
   transformava erro em fato; `conversa()` devolvendo `null` para falha e para ausencia fez o mesmo;
   agora o `emailDaConversa`. **Busca que volta vazia tem de dizer se foi vazia ou se nao respondeu.**
   A causa provavel da falha de leitura e a colisao de minuto ja medida em 26/11: **11:40 e minuto
   redondo**, onde disparam juntos o `copiloto-lead-5min` (147), o `forca-cadastro-5min` (258), o
   `forca-detalhe-10min` (272) e o `forca-avisar-20min` (261) — quatro funcoes no GHL no mesmo
   segundo, que e exatamente a receita do `HTTP 429`. **Nao da para provar**: o `net._http_response`
   nao guarda 19/12. Fica como a explicacao mais plausivel, nao como fato.
2. **O aviso e a promessa sairam com 7 SEGUNDOS de diferenca, dizendo o contrario um do outro.**
   "Faltou o seu e-mail" e "ja esta tudo rodando" na mesma tela, no mesmo minuto. Nao e o reenvio
   contraditorio de 23/11 (la foram 1h27): aqui sao duas maquinas diferentes falando no mesmo
   segundo, e e a mesma familia da corrida de 20/12 entre a `forca-cadastro` e o `copiloto-lead`.
3. **O ERRO LOCAL NAO TEM QUEM O REABRA — e esse e o achado estrutural.** A `forca-cadastro` pula
   quem tem `forca_erro`, entao o e-mail gravado as 11:45 nunca mais foi usado. E a `forca-detalhe`
   **nao alcanca este caso**: ela so reabre quando um dado mudou em relacao ao `forca_enviado`, e
   aqui o retrato e **NULL** porque o erro aconteceu ANTES do POST — nao houve chamada, nao houve
   protocolo, nao houve retrato. **A rede de 23/11 cobre erro da API; erro NOSSO cai fora dela.**

### Quantos estao nesse beco: CINCO, e so UM e mentira

`forca_erro ilike 'sem e-mail%'` devolve 5 leads, todos com `forca_enviado` NULL:

| lead | tem e-mail hoje? | ja escreveu? |
|---|---|---|
| **1598** (19/12) | **SIM** — o erro e falso ha dois dias | sim, mandou o e-mail |
| 1564 (17/12) | nao | **nunca escreveu**, e nem tem contato no CRM |
| 666 (09/11) · 659 (07/11) · 650 (06/11) | nao | **nunca escreveram uma linha** |

Ou seja: **nos outros quatro o erro e VERDADE** — sao cadastros da landing que nunca conversaram,
entao nao ha e-mail em conversa que nao existe. So o 1598 esta preso por um motivo que deixou de
valer. **Isso e o controle que impede o alarme falso:** o beco existe, mas hoje ele aprisiona um,
nao cinco.

### O conserto de cada camada

- **Para o lead 1598, agora:** limpar `forca_erro` e marcar `forca_pedir_em = now()` (sem este
  ultimo a janela de 36h cala um lead de 19/12). Nao usar a `forca-detalhe` — nao ha protocolo para
  consultar nem retrato para comparar; e so a coluna. A `forca-cadastro` abre o pedido e entrega o
  link na rodada seguinte.
- **Durável, em duas linhas:** o `emailDaConversa` devolver `{erro}` em vez de `""` quando o GHL nao
  responde, e a `forca-cadastro` **nao gravar `forca_erro` nesse caso** — lead que nao pode ser lido
  tem de voltar para a fila, nao sair dela. Enquanto isso nao existe, toda falha de leitura num
  minuto cheio pode prender um lojista de vez.
- **E o `forca_erro` local merece um varredor**, como o `forca_link_erro` ja merece: a coluna enche
  sozinha e nada a esvazia. O atalho barato ja esta provado — `forca_erro ilike 'sem e-mail%'`
  cruzado com `email is not null` acha o caso em uma consulta.

### Destravado em 21/12 — e a API casa por CNPJ, nao por lead

`forca_erro = null` + `forca_pedir_em = now()` as 14h18:57 SP. A rodada seguinte do cron 258 abriu
o pedido as 14h20:06 e entregou o link as 14h20:14 — **96 segundos** do UPDATE ao link na mao dela.
Entrega conferida na conversa: ack `[System]: Contact Instance Updated!` as 14h20:17, texto
`status: delivered` as 14h20:39, e **nenhuma das quatro linhas de falha** sete minutos depois.
Ela tinha escrito "Ok. Estou aguardando" **dois dias e tres horas** antes.

**O numero do pedido entregou o resto da historia, e so por ser BAIXO demais.** Os pedidos abertos
nesta semana estao em 1734xxx–1736xxx; este voltou **1730635**, de ~13/12. Medindo: a mesma loja
tem **DOIS leads, com DOIS telefones e DOIS contatos no CRM** — um de 13/12, que veio do organico,
e o de 19/12, que veio da landing. Mesmo CNPJ, mesmo e-mail.

- **A API do Forca casa o orcamento por CNPJ, nao por lead.** O POST de hoje, que era o PRIMEIRO
  desse lead, devolveu o orcamento que ja existia do outro — e **renovou a validade** (20/12 →
  26/12) porque o anterior tinha expirado. Isso completa a regra de 16/12: refazer so renova
  depois de expirado, **e quando o CNPJ ja tem orcamento volta o MESMO numero, nao um novo**. Ali
  o numero mudou (1727078 → 1733801) porque eu havia limpado `forca_pedido`; aqui nao havia o que
  limpar.
- **Ela ja tinha recebido o link em 13/12 — no OUTRO numero.** Ou seja, nao estava no escuro: o
  acesso foi entregue, venceu em 20/12, e ela voltou pela landing com outro telefone. No contato
  novo a Nina nao tinha como saber disso, porque o historico mora no contato antigo.
- **Dois contatos para a mesma loja quebram toda contagem por lead.** A reabordagem ja tinha
  perguntado ao lead velho em 14/12; o lead novo nasceu com a fila zerada. O dedupe por CNPJ da
  `forca-perguntar` existe exatamente para isso e cobre a pergunta — mas o link, a cutucada e o
  funil continuam contando por lead.

## O `HTTP 429` tambem derruba a NINA, e agora ha prova gravada (21/12)

Lead **1627**, do anuncio META, chegou 20/12 a noite. Ele pediu com todas as letras
*"Gostaria de ter acesso ao catalogo e tabela de precos"* as **08h35 SP** e ficou **sete horas**
sem resposta. A conversa, em ordem:

| hora (SP) | o que |
|---|---|
| 06:01 | a Nina abre: *"que bom que voce viu nosso video la no Instagram (...) que tipo de loja voce tem?"* — `delivered` |
| 08:18 | a **Roberta** entra a mao (`source: "app"`, o template com emoji) |
| 08:35 | ele: **"Gostaria de ter acesso ao catalogo e tabela de precos"** |
| **08:40:09** | sai o `#contact_instance:Nina`, ack as 08:40:10 — **e nenhum texto** |
| **08:40:31** | `copiloto_lead.envio_erro` = **`GHL 429: {"statusCode":429,"message":"Too Many Requests"}`** |
| 15:30 | ele cobra: **"?"** |
| 15:35:51 | a Nina responde de verdade, `delivered` |

**O 429 das 08h40 e 11h40 UTC — minuto redondo.** E a colisao medida em 26/11, agora apanhada
numa funcao diferente: nos minutos multiplos de 5 disparam juntos o `copiloto-lead-5min` (147), o
`forca-cadastro-5min` (258), o `forca-detalhe-10min` (272) e, nos multiplos de 20, o
`forca-avisar-20min` (261) e o `forca-perguntar` — mais o resto. Ali a cota do GHL acaba.
**E isso eleva a hipotese do lead 1598 (19/12):** la o `emailDaConversa` falhou e gravou "nao achei
na conversa" tambem as **11:40 UTC**, e eu registrei a colisao como "explicacao plausivel, nao
fato" porque o `net._http_response` nao guardava o dia. Dois dias diferentes, o mesmo minuto, e
agora um deles com o 429 gravado em coluna.

**O que custou as 7 horas nao foi o 429 — foi o carimbo.** O `ultima_msg_id` e gravado quando ela
MONTA a resposta, e a soltura em recusa tecnica (a correcao de 06/11, publicada em 18/11) nao
devolveu este lead a fila: passados os 120 min de `lead_erro_espera_min` ele nao voltou. **Quem o
destravou foi o proprio lojista**, mandando "?" — uma mensagem com `id` novo, que o carimbo velho
nao cobria. Sem esse "?" ele seguiria em silencio.

**O conserto barato e o mesmo de 26/11, e e so o minuto do cron:** tirar o 147 dos multiplos de 5
(`2-57/5 0,9-23 * * *`) o separa do 258, do 272, do 260 e do 261. Nao muda o que e enviado nem para
quem; custa ate 2 minutos de atraso na resposta e se desfaz com uma chamada. **Decisao do gestor.**

### E o alarme que eu quase dei: `da_instancia_na_janela: 0` NAO era parada geral

A previa do `copiloto-lead` devolveu `inbound_sem_resposta: 100` e **`da_instancia_na_janela: 0`**
em duas rodadas, minutos diferentes. Lido sozinho, parecia a Nina ter parado de atender todo mundo.
**Nao era**: medido na tabela, hoje ela tocou **107 leads, 89 com carimbo** — o maior volume da
semana (20/12: 12; 19/12: 48; 18/12: 61). Os 100 sao conversas fora da janela ou de outras
instancias, e o zero so dizia que **naquele instante** nao havia ninguem elegivel.
**E a licao dos "137 pendentes" outra vez: numero que explica tudo sozinho merece um controle antes
de virar diagnostico.** O controle custou uma consulta.

### O minuto do cron 147 foi mudado, e o segundo lojista do 429 esta esperando ha 7h30 (21/12)

Autorizado pelo gestor. `select cron.alter_job(147, schedule := '3-58/5 0,9-23 * * *');` — minutos
3, 8, 13, 18, 23, 28, 33, 38, 43, 48, 53, 58. Mesma cadencia de 5 em 5, mesma janela de hora.

**Eu ia usar `2-57/5` e isso teria recriado a colisao**: esse padrao cai em 7, 27 e 47, que sao
exatamente os minutos do `forca-perguntar` (274), movidos para la em 26/11 pelo mesmo motivo. O
`3-58/5` nao bate com nenhum `*/5`, `*/10`, `*/15`, `*/20`, nem com o 274, nem com o `17 * * * *`
do `camp-pipeline`. **Ao espalhar um cron, confira os minutos dos que ja foram espalhados antes** —
senao o conserto de hoje desfaz o de ontem.

**Medido nas duas primeiras rodadas do minuto novo: 3 leads tocados, ZERO 429** — contra 2 leads
com 429 gravado hoje de manha. **E amostra de duas rodadas**, nao prova de que acabou; o que vale
conferir amanha e `envio_erro ilike '%429%'` por dia.

### O 429 pegou DOIS lojistas hoje, e o segundo e o caso mais caro

O 1627 destravou sozinho porque ele mandou "?". O **1621** nao teve essa sorte:

| quando (SP) | o que |
|---|---|
| 20/12 20:00 | a Nina: *"Com seu CNPJ ja estou montando o mix (...) Ja volto aqui com a resposta"* |
| 20/12 20:10 | **link entregue**, `delivered`, validade **27/12** |
| **21/12 08:20:32** | o template de fora (`source: "app"`) pergunta se ele analisou o mix |
| **21/12 08:20:54** | **o MESMO template de novo, 22 segundos depois** |
| **08:25:06** | **ele responde**: *"Ainda temos q analisar e nao sei se vamos conseguir ate dia 27/12, pq vamos entrar em recesso"* |
| 08:30:11 | bind + ack — **e nenhum texto** |
| 08:30:36 | `envio_erro` = `GHL 429` |
| — | **silencio ate agora** |

**Tres coisas novas aqui, e nenhuma e o 429:**

1. **Ele respondeu uma pergunta nossa e levou silencio.** Isso e pior do que o 1627, que pedia
   catalogo: este ja tem o link, ja esta avaliando, e **avisou de um risco de prazo**. A validade
   vence 27/12 e ele diz que o recesso pode atrapalhar — e ninguem respondeu que **isso nao e
   problema**, porque orcamento expirado se refaz (provado no Anuar e no Merinaldo em 17/12).
2. **Sem carimbo, ele deveria ter voltado sozinho e NAO voltou.** O `ultima_msg_id` esta NULL e o
   `atualizado` parou em 08:30:36 — passados os 120 min de `lead_erro_espera_min` nenhuma rodada o
   pegou de novo. A soltura existe; o retorno a fila, na pratica, nao aconteceu. **Isso e defeito
   em aberto e nao e o mesmo do 1627** (la o carimbo prendeu; aqui nao ha carimbo e ele sumiu
   igual).
3. **O template de fora saiu DUAS VEZES em 22 segundos, e chamou o lojista pelo nome da RAZAO
   SOCIAL.** O contato se chama uma coisa e a razao social do MEI e outra — o template usou o nome
   da razao no primeiro disparo e no segundo saiu `Bom dia !`, sem nome nenhum. **E o caso
   Beli/Roberta de 18/12 outra vez, agora fora do nosso codigo**: a licao 587 e o rotulo que eu
   pus na `forca-cutucar` e na `forca-perguntar` nao alcancam o que o CRM dispara. Quem mantem esse
   template precisa saber disso.

**O 1621 foi respondido em 21/12, 16h09 SP**, pela instancia da Nina, autorizado pelo gestor. Ack
as 16:08:54 (bind em 1,9s), texto `status: delivered` as 16:09:15, e nenhuma das quatro linhas de
falha nos dois minutos seguintes — a espera longa de novo de proposito, pelos 26–29s do erro de
rede. Mandado com `checar_ms: 45000`.

- **Com acentos**, que e a licao da mensagem de hoje de manha ao 1620. Texto montado em SQL
  continua sendo texto que chega na tela de alguem.
- **SEM NOME**, e isso foi escolha: o contato do CRM tem um nome e a razao social do MEI tem outro,
  e **ele nunca se identificou** nesta conversa. A licao 587 manda usar o nome da loja ou nome
  nenhum quando a propria pessoa nao escreveu o dela — com dois nomes em conflito, nenhum e a unica
  saida honesta. Foi exatamente aqui que o template do CRM errou de manha.
- **A mensagem CRIA UMA PENDENCIA, e ela e humana:** ela diz que, se o acesso vencer no recesso,
  da para gerar um link novo *"e so me avisar por aqui"*. Isso e verdade (refazer depois de
  expirado rende 7 dias novos — provado no Anuar, no Merinaldo e no 1300), mas **nao ha automacao
  que faca**: quem reabre e uma pessoa, com `forca-detalhe?lead=1621` depois de limpar
  `forca_pedido`/`forca_protocolo`/`forca_link`/`forca_validade`. **Se ele voltar depois de 27/12,
  alguem tem de executar** — senao isto vira o caso Vania com outro nome.

## REABRIR a fila do fim de semana exigiu SOLTAR TETO A MAO — nao havia via automatica (22/12)

Ordem do gestor, repetida de 21/12 e agora explicita: *"manda um comando para a Nina entrar em
contato novamente com o pessoal de sabado e domingo ate os que nao responderam mais entre sabado e
domingo"*.

**O obstaculo nao era a janela de 48h — era o TETO DE UMA MENSAGEM POR LEAD, e ele ja estava
gasto.** Medido: 51 leads tocados em 19 e 20/12, dos quais **7 responderam** (nao se mexe) e 44
nao. Desses 44, **um** tinha via automatica livre; os outros 43 ja tinham usado o teto da maquina
que os alcanca.

| grupo | quantos | o que ja tinham usado | o que os alcanca |
|---|---|---|---|
| com link, ja reabordados | 25 | `forca_perg_vezes` = 1 (teto `forca_perg_max`) | `forca-perguntar` |
| sem link, ja reativados | 18 | `reativa_em` preenchido | `nina-reativa` |
| livre | 1 | nada | ja entrava sozinho |

**As duas filtram por campo diferente, e so o codigo diz qual** (conferido antes de mexer, nao
suposto): a `forca-perguntar` corta em `forca_perg_vezes=lt.<max>` e **exige `forca_link_em` nao
nulo** — por isso ela nao alcanca os 18 sem link; a `nina-reativa` corta em `.is("reativa_em",
null)`. Entao reabrir e zerar **`forca_perg_vezes`** num grupo e **`reativa_em`** no outro.

- **Zerar `forca_perg_vezes` preserva o historico**; zerar `reativa_em` APAGA a data. Por isso o
  comando de reversao, com as 18 datas originais, foi gravado ANTES em
  `/tmp/claude-0/s/432931926489/scratchpad/reverter-reabertura-22-12.sql`. **Marca que e filtro e
  historico ao mesmo tempo nao se limpa sem copia.**
- **A guarda `forca_perg_resp_em is null` tirou 2 dos 25** (1444 e 1511): quem ja respondeu alguma
  vez nao pode levar de novo um "por que voce nao fechou?". Foram 23, nao 25.
- **As travas de CARGA ficaram todas de pe**, e e isso que torna a reabertura segura: silencio de
  24h/48h, horario, teto de 2 espontaneas e 3 nossas em 24h **contado na conversa do CRM**, lote 3,
  dedupe por CNPJ e o `forca_perg_pular`. Conferido na previa logo depois: o 689 (o unico da coorte
  que ja comprou) foi pulado por estar na lista, e os candidatos que passaram vinham com
  `espontaneas_24h: 0` e `nossas_24h: 0`.
- **Previa depois de soltar:** `forca-perguntar` com **26 candidatos** (era residual) e
  `nina-reativa` com a fila em **367** e 27 na faixa. Quem drena sao os crons 274 e 248 — nao houve
  disparo manual.
- **O volume nao e anormal:** a reativacao ja vinha mandando 8 a 44 por dia (41 em 21/12, 11 hoje
  antes disto). Os 18 entram nesse ritmo em vez de somar uma onda.

**A leitura de 21/12 continua certa e nao se contradiz:** a janela de 48h segurava **aquele grupo**,
nao a fila inteira — a maquina estava rodando normalmente o tempo todo para outros leads.

## A ATIVIDADE DE FUNIL CALA A NINA — e a nossa propria funcao e uma das que calam (28/12)

Caso trazido pelo gestor: um contato do anuncio escreveu e nao foi atendido. A causa nao e a
instancia, nem o 429, nem o carimbo: e **linha de ATIVIDADE DE OPORTUNIDADE contando como mensagem
nossa**.

O `atender()` do `copiloto-lead` (linhas 624-628) monta a conversa assim:

```ts
const msgs = arr.slice().reverse().filter((m) => String(m?.body || "").trim());
const ultima = msgs[msgs.length - 1];
if (ultima.direction !== "inbound") return pular "a ultima e nossa — alguem respondeu";
```

O filtro so exige `body` nao vazio. E **"Opportunity created" / "Opportunity updated" vem com
`body` preenchido, `direction: "outbound"`, `messageType: TYPE_ACTIVITY_OPPORTUNITY`, `type: 28`**.
Ou seja: mover um card no funil **responde a conversa**, do ponto de vista do copiloto.

**E a mesma doenca que a `forca-perguntar` v5 ja tinha consertado em 25/11** — la o `ehCano()`
tirou `#contact_instance`, `#switch`, `[System]:` e as linhas de atividade da CONTAGEM de
espontaneas. Aqui as mesmas linhas quebram outra coisa: a decisao de **quem falou por ultimo**.
O conserto e irmao e nunca foi aplicado deste lado.

### Dois casos medidos no mesmo dia, de TRES candidatos elegiveis

A previa (`?dry=1&acao=inbound`) devolveu `da_instancia_na_janela: 3` e **2 pularam por "a ultima e
nossa"**. Os dois foram conferidos na conversa, um a um — nenhum tinha humano respondendo:

| contato | o que ele escreveu | o que calou |
|---|---|---|
| cliente de Sertaozinho/SP (codparc 54432) | 09h04 SP, *"Quero saber mais sobre os produtos da Nitron."* (clique no anuncio) | automacao do pipeline **Entregas** criando oportunidade **a cada ~2h30, 24h por dia** |
| lead da campanha, Sao Paulo/SP | 11h12 SP, *"Bom dia"* + *"Vou verificar"* | o **nosso `camp-pipeline`** (cron 259), que 5 min depois moveu o card de "Dados completos" para "Link entregue" |

**O primeiro nunca seria atendido**: a automacao dele escreve na conversa mais rapido do que a
janela de 48h, entao a ultima linha e sempre uma atividade.

**E o segundo e a nossa funcao cegando a outra.** O `camp-pipeline` roda de hora em hora e existe
para mostrar o lead andando no funil; o efeito colateral e silenciar o `copiloto-lead` naquela
conversa.

### Nao e incendio, e vazamento — e o controle importa

A Nina **nao parou**: 58 leads tocados em 28/12, o maior volume da semana (27: 18 · 26: 51 ·
25: 44 · 22: 43). O defeito morde caso a caso, so quando uma atividade cai entre o inbound do
lojista e a rodada seguinte de 5 min. Sem esse controle o numero "2 de 3" viraria um alarme falso
de maquina parada.

**O que NAO da para medir daqui:** ha quanto tempo isso acontece. O `camp-pipeline` existe desde
17/11 e as automacoes do CRM sao mais antigas; varrer o historico de conversa do GHL atras de
"atividade por ultimo" custa uma chamada por conversa. Fica o que foi medido: dois casos hoje,
nenhum deles com humano na conversa.

### A segunda trava do primeiro caso, e essa esta CERTA

O contato de Sertaozinho **nao e lead**: e cliente ativo (codparc 54432), **representante
SEBASTIAO (codvend 25)**, tabela **155 — CLUBE NITRON ATACADO**, ultima compra 05/11. Mesmo que o
copiloto passasse, o `campanhas-enviar` recusaria o envio: o dono do contato no CRM e a **Bianca**
(`prFUPJJkIIvN6OwykAKU`, instancia de cobranca), nao a Nina. E o link do Forca bateria nas duas
recusas conhecidas (`CLIENTE_COM_REPRESENTANTE` e `CLIENTE_CLUBE`).

**A tag `inadimplente-cobranca` do CRM esta VELHA:** medido em `AD_VW_COM_TITULOS`, ele tem **zero
titulos vencidos** e 1 a vencer. Nao afirmar inadimplencia por tag do CRM — a conta esta no Sankhya.

### O conserto

Uma funcao auxiliar irma do `ehCano()`, aplicada antes de escolher a `ultima`: descartar
`type: 28` / `messageType` comecando em `TYPE_ACTIVITY_`, o `#contact_instance`, o `#switch` e as
linhas `[System]:`. Mexe no `copiloto-lead` (98 KB, atendendo lead, sem CLI) — **decisao do
gestor**, com o ritual de sempre (fechar o cron 147, publicar, conferir md5, previa, reabrir).

**Enquanto nao houver conserto, nao existe destravamento por coluna:** a trava le a conversa do
CRM, nao uma marca nossa. O lead so volta a ser visto se ELE escrever de novo — ou se um humano
responder a mao.

### Encaminhado ao representante, e a instancia certa e a do ASSISTENTE dele (28/12)

Ordem do gestor: *"encaminhe o Sertaozinho ao sebastiao"*. Mensagem entregue as 14:55:19 UTC,
`status: delivered`, ack `[System]: Contact Instance Updated!` as 14:54:57 (bind em 3,6s), e
nenhuma das quatro linhas de falha passado um minuto — a espera longa de proposito, pelos 26–29s
do `Network error while sending the message`.

**A instancia nao e a Nina nem a Camyla: e a MARA.** O `snap_rep` do codvend 25 traz
`assistente: Mara`, e o contato dele no CRM tem `assignedTo` da Mara (`WlHZT90d36qnnXFbKzbl`) —
o numero de saida E o dono, entao mandar pela Nina seria recusado por dono divergente. **Antes de
avisar um representante, leia o `assistente` do `snap_rep` e confirme com o `assignedTo` do
contato**; os dois bateram aqui.

A mensagem leva o **CNPJ em linha propria** (a regra de 28/08) e o telefone do lojista, diz que a
Nitron **nao respondeu** para nao atropelar o atendimento dele, e **nao cobra contato nem prazo** —
e o `TOM_REP` de sempre. Com acentos, que e a licao de 21/12 para texto montado em SQL.

**O que isso NAO resolve:** o lojista continua sem resposta na conversa dele, e o defeito da
atividade de funil segue de pe. O encaminhamento transfere o atendimento a quem tem a conta; nao
destrava a Nina.

### Mais um link preso, e desta vez o LOJISTA desmentiu a maquina (lead 1528, 28/12)

O gestor mandou verificar o 11 94865-0639. Mesmo defeito do Cicero (18/12), com uma prova nova e
melhor: **o proprio lojista disse, sem saber, que nunca tinha recebido nada.**

| quando (SP) | o que |
|---|---|
| 21/12 11:58 | ele manda CNPJ + CEP |
| 21/12 12:10 | manda o e-mail — **12 minutos do primeiro dado ao ultimo** |
| 21/12 12:15 | a Nina: *"ja estou montando o mix (...) Ja volto aqui com a resposta"* |
| **21/12 12:25** | o envio do link e RECUSADO: `troca de instancia nao confirmada` |
| 22/12 12:31 | a cutucada: *"bateu um dia desde que te passei o link do pedido"* |
| 22/12 14:28 | a reabordagem: *"o que acabou pesando pra nao fechar ainda?"* |
| **23/12 11:53** | **ele: "Bom dia, tem alugm catalogo com preço?"** |
| 23/12 11:59 | a Nina: *"o acesso que te mandei ja e o catalogo com preco"* |

**A pergunta dele de 23/12 e o controle que faltava nos casos anteriores.** No Cicero a prova veio
de ele cobrar ("O orcamento nao veio"); aqui e mais sutil e mais forte: depois de DUAS mensagens
nossas afirmando que o link tinha sido mandado, ele pergunta se existe catalogo com preco — e
leva de volta a afirmacao de que ja recebeu. **Tres camadas falando de um estado que nunca
existiu**, pela mesma causa de sempre: todas leem `forca_link_em` (gravado ANTES do envio) e
nenhuma le `forca_link_erro` ao lado.

**O conserto continua sendo a mesma linha proposta em 17/12 e ainda nao feita** — `and
forca_link_erro is null` na audiencia da `forca-cutucar` e da `forca-perguntar`, e a mesma leitura
no `camp-pipeline`. Este e o terceiro caso medido.

### A VALIDADE VENCIA NO PROPRIO DIA, e a escolha foi do gestor

O pedido 1736964 tinha validade **28/12** — o dia do destravamento. As duas saidas se excluem:

| caminho | o que rende | o que custa |
|---|---|---|
| soltar hoje | ele ve o catalogo hoje, respondendo a pergunta de 23/12 | validade de horas |
| esperar expirar e refazer amanha | 7 dias cheios | mais um dia de silencio, depois de uma semana |

**Refazer HOJE nao era opcao**, e isso ja estava medido: a API so renova depois de expirado — antes
disso devolve o mesmo numero com a mesma data (893, 1333 e 1188 em 16/12).

Autorizado pelo gestor ("sim"), foi feito **o par**: link entregue agora **e** lembrete agendado
para 29/12 09h30 SP para refazer, caso ele nao tenha concluido. **A pendencia de renovacao virou
tarefa agendada em vez de promessa** — e e exatamente o que faltou no 1621 de 21/12, onde a mesma
promessa ficou dependendo de alguem lembrar.

Entrega conferida na conversa: ack `[System]: Contact Instance Updated!` as 16:30:06 UTC, link
`status: delivered` as 16:30:28, e nenhuma das quatro linhas de falha **quatro minutos depois** —
bem alem dos 26–29s em que o `Network error while sending the message` apareceu nas duas medicoes.

**Conferir o cadastro ANTES de reabrir custou uma consulta e tirou a duvida toda:** o codparc
236803 foi criado pelo proprio fluxo em 21/12, com **AUTO ATEND. (67)** e tabela **0** — sem
representante e sem Clube, entao nao havia recusa a esperar. E barato e evita o caso 1568.

## O detalhe OPACO do receitaws tem um PADRAO, e ele e o PREFIXO DO CNPJ (28/12)

O gestor mandou verificar o 70.746.996/0001-64 (lead **1706**, Vilmar, Piraquara/PR, abrindo loja
online de cama, mesa e banho). E o caso do lead 837 (26/11) pela quinta vez — mesmo
`forca_erro_detalhe`, so a URL da consulta:

```
Receita Federal: http://www.receitaws.com.br/v1/cnpj/70746996000164
```

Nenhum regex do `classificar()` casa, entao caiu em **`nosso`** e as 11h00 de 24/12 ele ouviu
*"Isso e do nosso lado, nao do que voce me mandou. Ja esta com a nossa equipe para resolver."*
**Ninguem na Nitron tem o que fazer** — o `resumo` do lead ate repete a frase errada, porque a Nina
leu o aviso na conversa e o adotou (a terceira voz de 27/11 outra vez, agora contaminando o resumo).

### E depois do aviso errado ele ficou esperando DUAS vezes

| quando (SP) | o que |
|---|---|
| 24/12 11h00 | o aviso errado ("e do nosso lado") |
| 24/12 11h03 | ele responde: **"Por aqui mesmo"** (como preferia ser contatado) |
| 24/12 11h09 | o envio seguinte e RECUSADO (`troca de instancia nao confirmada`) — **ele nao teve resposta** |
| 26/12 11h20 | a **`nina-reativa`** entra: *"voltei com boa noticia (...) Quer que eu mande?"* |
| 26/12 11h21 | ele: **"Sim"** |
| 26/12 11h28 | a Nina: *"Ja to colocando o mix (...) Te mando assim que ficar pronto"* |
| — | **nada, ate 28/12** |

A promessa de 26/12 morreu pelo mesmo vao do lead 1620: o `link_pedido` marca `forca_pedir_em`, mas
a **`forca-cadastro` pula quem tem `forca_erro`** — e ele tem. **A reativacao alcanca lead travado
e promete o que o fluxo nao pode cumprir**: ela le `reativa_em`, nao `forca_erro`. E a mesma
familia das travas que leem `forca_link_em` e ignoram `forca_link_erro`.

### O CNPJ e bem formado e NAO existe nas bases publicas — quatro conferencias

| conferencia | resultado |
|---|---|
| digito verificador (conta local, deterministica) | **passa** — logo nao e `cnpj_dv` |
| BrasilAPI em 24/12, pela propria funcao (`cnae_em` gravado, `razao_social`/`cnae` NULL) | nao achou |
| BrasilAPI agora | `not_found` |
| **minhareceita.org agora, COM CONTROLE** | `not_found` — e o mesmo endpoint devolveu ficha completa para o CNPJ do lead 1528 |

O controle importa: sem ele, "nao achou" podia ser a API fora do ar.

### O PADRAO: todos os travados comecam com 70, e isso e medido

Varridos os ~550 leads com CNPJ de 14 digitos, agrupados pelos dois primeiros digitos:

| prefixo | leads | travaram no receitaws | a Receita respondeu |
|---|---|---|---|
| **70** | **26** | **5 (19%)** | 8 de 26 (31%) |
| 68 · 69 · 67 · 66 · 64 · 63 · … (67 outros prefixos) | ~520 | **ZERO** | ~60 a 70% |

**Os cinco travados sao os unicos travados do projeto inteiro, e os cinco estao na faixa 70** — que
tem so 26 dos 550 leads. Dentro da propria faixa a direcao se mantem:

| grupo (prefixo 70) | n | bloco medio | a Receita respondeu |
|---|---|---|---|
| abriu pedido | 17 | 70.233.723 | **8 (47%)** |
| **TRAVOU** | **5** | **70.423.867** | **0 (0%)** |

Os travados sao, em media, **190 mil blocos mais novos** que os que passaram, e **nenhum** deles
teve resposta da Receita. A faixa 70 e a que a Receita esta emitindo agora, entao a explicacao mais
provavel e **CNPJ recem-aberto que ainda nao propagou para as bases publicas** — nao erro de
digitacao do lojista.

**Mas isso NAO e fato fechado, e a ressalva e honesta:** a amostra e de 5 contra 17, e as faixas se
sobrepoem (o 70.234.603 travou e o 70.493.371 passou). E, sobretudo, **a propagacao nao resolveu em
quatro dias**: a retomada de 28/12 (abaixo) bateu na mesma recusa.

### Reabrir e tambem diagnostico — e desta vez a resposta foi NAO

`forca-detalhe?lead=1706` reabriu (`forca_retomadas: 1` de 2), e **mais o `forca_pedir_em = now()`**,
sem o qual a janela de 36h calaria o lead (o `forca_pedir_em` dele era de 26/12). Duas rodadas do
cron 258 depois: protocolo novo **`ORC-BS6SBN5Y`**, **mesmo `ERRO_ERP`, mesmo detalhe do receitaws**,
nenhum pedido.

Ou seja, quatro dias nao bastaram. **Resta UMA tentativa** no teto `forca_retomar_max`.

### O que o conserto durável resolveria, e o que NAO resolveria

Fazer o `RE_CNPJ_NAO` casar `receitaws\.com\.br` (a linha proposta em 26/11) poria estes cinco na
categoria **`cnpj`**, cujo texto manda o lojista reconferir o numero — **e isso continua sendo o
certo**, mesmo que a causa seja propagacao: so ele pode confirmar se o CNPJ e esse e desde quando
existe. O que o conserto nao faz e abrir o pedido: se o CNPJ e novo demais para a Receita, o Forca
vai recusar de novo.

**Entao o caminho para os cinco tem duas pernas, e so a primeira e nossa:** trocar a mensagem
(codigo) e, para quem confirmar o numero, concluir o cadastro **a mao no Sankhya** — que e o mesmo
caminho humano dos barrados na Inscricao Estadual.

### O lojista CONFIRMOU em 63 segundos, e a hipotese do CNPJ novo esta provada (28/12)

Ordem do gestor ao autorizar a mensagem: *"envie a mensagem, mas nao tire a 'culpa e nossa'"*.
**Ele estava certo, e a razao fica registrada:** mesmo sendo o CNPJ dele que a Receita nao
reconhece, a falha **nao e dele** — ele digitou o numero certo da propria empresa. Quem nao
consegue ler e a nossa consulta. Entao o texto manteve *"continua travado aqui do nosso lado — nao
e nada que voce tenha feito errado"* e so acrescentou a pergunta que **so ele** pode responder.

Mensagem entregue 17:15:45 UTC (`delivered`, ack as 17:15:24, nenhuma das quatro linhas de falha).
**Resposta dele as 17:16:48 — 63 segundos depois:**

> *"Eu abri ele a menos de uma mes, e esse CNPJ"*

**Isso fecha o padrao do prefixo 70 com a palavra do proprio lojista.** As quatro conferencias
tecnicas diziam "bem formado e inexistente nas bases"; a quinta, que nenhuma API da, veio dele:
**empresa aberta ha menos de um mes**. A leitura que eu tinha registrado como "explicacao mais
provavel, nao fato" passou a ter confirmacao direta no caso que a originou.

**A licao de redacao que o gestor ensinou aqui:** "a culpa e nossa" e "preciso que voce confirme um
dado" **nao sao excludentes**. O texto velho errava por parar na primeira metade — dizia que estava
com a equipe e nao pedia nada, entao o lojista nao tinha o que fazer. O texto novo mantem a
responsabilidade **e** abre a unica porta que existe. Resposta em 63 segundos, depois de 4 dias de
silencio, e a medida disso.

**O dado foi gravado no `resumo` do lead** (a licao 445 aplicada a mim): confirmacao dele, a data,
o que ja foi tentado e o caminho que resta. Sem isso a confirmacao morreria na conversa.

**O que resta e humano e e no Sankhya:** criar o cadastro do parceiro a mao, porque a API recusa
criar o que a Receita nao confirma. Feito isso, `forca-detalhe?lead=1706` (resta **1** tentativa do
teto) reabre e o link sai sozinho na rodada seguinte — o mesmo caminho dos barrados na Inscricao
Estadual.

**E os outros quatro do prefixo 70 continuam com a mensagem errada**, porque o conserto do
classificador (`RE_CNPJ_NAO` casar `receitaws`) nao foi feito — segue como decisao do gestor.

### Os quatro do prefixo 70 destravados — e o conserto certo NAO era o que eu tinha proposto (28/12)

Ordem do gestor: *"corrija os outros quatro"*. Eu ia alargar o `RE_CNPJ_NAO` para casar `receitaws`
e reenviar o aviso na categoria `cnpj`, que manda o lojista **reconferir o numero**. **Medir antes
mostrou que essa mensagem estaria errada nos quatro.**

Consultados os CNPJs na base publica hoje, com a data de abertura:

| lead | CNPJ aberto em | travou em | ja aparece hoje? |
|---|---|---|---|
| 837 | **20/11** | 25/11 | **sim** |
| 993 | **01/12** | 02/12 | **sim** |
| 1253 | **19/11** | 07/12 | **sim** |
| 1372 | **07/12** | 10/12 | **sim** |

**Quatro de quatro travaram poucos dias depois de a empresa abrir, e quatro de quatro ja propagaram.**
Somado ao 1706, que confirmou por escrito que abrira a empresa havia menos de um mes, a hipotese do
prefixo 70 deixa de ser leitura de padrao e vira causa medida: **nao e erro de digitacao, e tempo de
propagacao.** Pedir ao lojista que "reconfira o numero" seria cobra-lo por um dado que sempre esteve
certo — o mesmo enquadramento que o gestor mandou nao usar no 1706.

**Entao o conserto foi reabrir, nao escrever.** `forca-detalhe?lead=N` nos quatro (todos com
`forca_retomadas` 0 de 2) + `forca_pedir_em = now()` nos que iam receber link, sem o qual a janela
de 36h os calaria. Resultado, em 20 minutos e **sem uma linha de codigo publicada**:

| lead | pedido | validade | link |
|---|---|---|---|
| 837 | 1741263 | 04/01 | entregue 17:50, `delivered` |
| 993 | 1741256 | 04/01 | entregue 17:42, `delivered` |
| 1372 | 1741254 | 04/01 | entregue 17:41, `delivered` |
| 1253 | 1741255 | 04/01 | **de proposito, nao enviado** |

- **O 1253 ficou sem link porque a MONICA assumiu a conversa** — o contato esta com ela e a ultima
  mensagem e dela, de hoje. Reabrir o pedido da a ela um orcamento pronto; mandar o link da Nina por
  cima seria atropelar quem esta atendendo. **Ler a conversa antes mudou a decisao em 1 dos 4, pela
  terceira vez** (16/12 e 28/12 de manha foram as outras). A coluna do dono nao distingue robo de
  humano; a conversa distingue.
- **Duas promessas em aberto foram cumpridas no mesmo ato:** no 993 a Nina tinha dito em 04/12 que o
  link vinha "daqui a pouquinho" (24 dias), e no 1372 em 18/12 que chamaria "assim que resolver"
  (10 dias). Nenhuma delas tinha maquina atras — e a familia do caso Vania.
- **`sent` nao e falha: o 993 ficou `sent` por 11 minutos e virou `delivered`.** Reconferir antes de
  alarmar; o que prova falha sao as quatro linhas de sistema, e nenhuma apareceu.
- **Dois alarmes falsos meus na mesma meia hora, e os dois por ler cedo demais:** achei que o 837
  estava fora da fila por `status='frio'` (a `forca-cadastro` **nao filtra status**) e depois pelo
  `limit=50` da consulta de novos (a fila tinha **zero**). Ele estava simplesmente em `processando`,
  com protocolo novo ja gravado — o 202 que a API devolve nos dois casos. **Lead que "nao anda" entre
  duas leituras pode estar a meio caminho, nao travado.**

**O conserto durável mudou de forma por causa disto.** Alargar o regex continua valendo — detalhe
opaco caindo em `nosso` e o que fez cinco lojistas ouvirem "ja esta com a nossa equipe" sem ninguem
ter o que fazer. Mas a categoria de destino **nao** deve ser a `cnpj` que cobra o numero: para
`CNPJ_NAO_ENCONTRADO` e para a URL do receitaws o certo e **retomar sozinho depois de alguns dias**,
calado, e so falar com o lojista se a retomada falhar com o teto esgotado. O `forca_retomar_max`=2
ja existe para segurar laco, e a `forca-detalhe` ja sabe reabrir. **Decisao do gestor** — e agora
com numero: 4 de 4 resolveram sozinhos entre 18 e 34 dias, sem o lojista fazer nada.

### A retomada por CNPJ recem-aberto virou codigo (`forca-detalhe` v10, 28/12)

Ordem do gestor: avisar a vendedora do lead 1253 e **implementar a retomada automatica**.

**O aviso a vendedora saiu pela instancia da NINA, nao pela dela.** O contato interno da Monica
tem `assignedTo` da Nina — e o numero de saida E o dono, entao mandar "pela Monica" seria mandar
dela para ela mesma. Molde do `copiloto-repasse`: CNPJ em linha propria, praca, contato, o numero
do pedido e a validade. E diz **por que o link nao foi mandado ao lojista**, que e a informacao que
ela nao teria de outro jeito. Entregue 19:15:39, `delivered`, com acentos.

**A porta 2 da retomada.** A regra antiga so reabria quando MUDAVA um dado que a API aceita — e no
CNPJ recem-aberto nada muda e nada ha para o lojista corrigir, entao esses leads ficavam presos
para sempre. Agora `ehCnpjNaoAchado()` reconhece as duas formas da recusa (o codigo
`CNPJ_NAO_ENCONTRADO` e a URL opaca do receitaws) e tenta de novo a cada `forca_retomar_cnpj_dias`
(**7**), ate `forca_retomar_cnpj_max` (**5**) vezes — cobrindo ~35 dias, que e a janela medida
(4 de 4 resolveram entre 18 e 34 dias).

- **`diasParado()` conta do maior entre `forca_em` e `forca_retomado_em`**, nao do erro original.
  Sem isso as cinco tentativas sairiam todas na primeira rodada elegivel.
- **Teto proprio, separado do `forca_retomar_max`** (2). A query usa o maior dos dois e a decisao
  e por porta: quem reabre por dado mudado continua com 2, quem espera a Receita tem 5. Misturar
  faria um teto corromper o outro.
- **Ela NAO manda mensagem nenhuma** — grava diagnostico e limpa colunas. E por isso que nascer
  ligada nao fere a regra de 16/09: o que sai depois e o link, com as travas dele.

**A PREVIA ACHOU UM DEFEITO MEU ANTES DE ELE CUSTAR ALGUMA COISA, e ele e de uma linha.**
`Number(x) || padrao` trata **zero como ausente** — entao `forca_retomar_cnpj_max = 0`, que e
exatamente como se desliga a porta por UPDATE, viraria o padrao **5** em silencio. A regra de 16/09
(tem de dar para desligar) ficaria so no papel. Hoje um `num()` proprio usa `Number.isFinite`.
**Descobri porque a previa devolveu `espera_cnpj_dias: 7` depois de eu ter posto 0 para testar** —
o teste nao fazia o que eu pensava, e o motivo era o defeito. **Previa que nao reage ao parametro
que voce acabou de mudar esta dizendo alguma coisa.**

**Os tres controles, todos em previa (`dry=1`, que nao escreve nada):**

| teste | esperado | medido |
|---|---|---|
| espera 7 dias, lead travado hoje | nao entra | `reabertos: 0` |
| espera 0 dias | entra pela porta nova | `via: "cnpj novo"`, `tentativa: 2` |
| `forca_retomar_cnpj_max = 0` | porta desligada | `reabertos: 0` |

Ritual cumprido: cron 272 fechado, publicado (v9, depois v10 com o conserto do zero), `tsc` limpo
nas duas, tres previas pelo `pg_net`, valores devolvidos a 7 e 5, cron reaberto.

**O que isso NAO faz:** nao abre pedido para quem a Receita ainda nao publicou — so volta a tentar.
O lead 1706 tem a proxima tentativa em ~7 dias, e se nem as 5 resolverem, o caminho continua sendo
o cadastro a mao no Sankhya.

## O campo `contato` tambem quebra por ser PEQUENO demais (`forca-cadastro` v15, 29/12)

Em 16/12 dois cadastros morreram por campo GRANDE demais. Em 29/12 um lead ficou **tres dias**
travado pelo contrario: `POST 400: contato e obrigatorio (ate 100 caracteres).`

A causa era a linha 336: `contato: L.nome.slice(0, 40)`. O `nome` daquele lead era **um ponto** —
o que o perfil do WhatsApp dele mostrava —, e a API recusa isso como nome de gente. Ele tinha
mandado CNPJ, CEP e e-mail em 22 minutos. O nome ainda vazou para a tela dele: o aviso automatico
da `forca-avisar` saiu comecando com `Oi, .!`. Ele desistiu na mesma noite.

**Nao era caso unico: SETE leads com CNPJ completo esperavam a mesma recusa** — tres com emoji, um
com `**` e dois com o proprio telefone no lugar do nome. So um tinha chegado a tentar.

### O conserto NAO e gravar a razao social no `nome`, e e isso que importa

O `nome` do lead e TAMBEM como a Nina trata a pessoa na conversa. Gravar a razao social de uma
empresa ali faria ela abrir a mensagem com o nome da pessoa juridica — o erro de 18/12 (licao 587)
por outra porta. **Por isso o fallback vive so no corpo que vai para o ERP:**
`nome` -> `razao_social` -> `empresa` -> `"Responsavel"`, exigindo 2 letras para valer, e tirando o
numero do CNPJ da frente da razao social de MEI.

**Conferido em SQL nos sete, reproduzindo o fallback publicado:** 3 resolvem pela razao social de
MEI (virando o titular), 2 pela razao social de empresa, 1 pelo campo `empresa` e 1 pelo `nome` ja
corrigido. **Nenhum cai em `"Responsavel"`** — a fonte existia nos sete e so nao estava sendo usada.

### Duas conferencias antes de reabrir, e uma delas nao dava para prever

O CNPJ estava **ATIVO**, mas **o logradouro da Receita vinha VAZIO** — o padrao que travou o lead
751 no gatilho do Oracle. O CEP, porem, tinha rua. Nao havia como decidir no papel: tentou e passou.
Pedido aberto, link entregue, `delivered` com ack e nenhuma das quatro linhas de falha.

**Nota de versao:** o `tsc` acusa quatro `TS2783` na `?acao=avulso` (chaves repetidas num objeto que
ja vem do `...reg`). **E pre-existente, nao regressao** — estava igual no publicado v14. Limpo na
v15, e o fonte daqui foi alinhado ao publicado depois do deploy, como manda a licao de 18/11.

### "Troca de instancia nao confirmada" quer dizer ATRASO, nao falha (29/12)

Medido no mesmo dia, ao renovar um acesso vencido: o envio foi recusado as 13:05 com
`troca de instancia nao confirmada`, e o ack `[System]: Contact Instance Updated!` apareceu na
conversa as **13:06:32 — 87 segundos depois**, sozinho, sem texto nenhum atras. Ou seja, a troca
TINHA acontecido; o que nao coube foi a janela de espera da funcao.

E a mesma familia dos 26–29s do `Network error while sending the message`: **o sinal do ZaptosWPP
pode chegar depois de a funcao ter desistido de olhar**. Reenviar resolveu na rodada seguinte, sem
refazer o pedido. Por isso a recusa tecnica nao deve ser lida como "o bind falhou", e sim como
"nao deu tempo de confirmar" — e por isso ela merece voltar para a fila sozinha, com teto.

### O lembrete agendado funcionou, e e o modelo para a pendencia de renovacao

Um acesso entregue em 28/12 vencia **no proprio dia**. Em vez de prometer renovar, ficou um lembrete
agendado para o dia seguinte. Ele disparou, a conversa foi lida primeiro (nenhum sinal de que o
lojista concluiu), o pedido foi refeito — **validade de 7 dias cheios, confirmando a regra de 16/12:
refazer so renova depois de expirado** — e o link saiu. **Pendencia que vira tarefa agendada se
cumpre; pendencia que vira promessa na conversa e o caso Vania.**

## "CNPJ inativo" sem MOTIVO e sem DATA faz o lojista devolver o mesmo numero (29/12)

Dois contatos verificados a pedido do gestor, e eles sao o par que separa as duas causas que vinham
sendo tratadas como uma so. Nos dois o Forca recusou por CNPJ; **num deles o nosso sistema e que nao
enxergava, no outro a Receita esta certa** — e a resposta certa e oposta em cada caso.

| | CNPJ recem-aberto | CNPJ INAPTO |
|---|---|---|
| o que a Receita diz | nao encontrado | INAPTA, com data e motivo |
| de quem e o conserto | de ninguem — e esperar | **da contabilidade do lojista** |
| o que a Nina deve dizer | "e do nosso lado, ja esta encaminhado" | o motivo, a data e o que fazer |
| ja tem maquina atras? | **sim**, a porta 2 da `forca-detalhe` v10 | **nao, e nunca vai ter** |

### O caso INAPTO: a recusa estava CERTA e a conversa e que mentiu

Lead da landing, MEI de padaria/confeitaria aberto em 2022. A base publica da Receita devolve
**INAPTA desde 02/09/2024, motivo 63 — OMISSAO DE DECLARACOES**. Dois anos e quatro meses. O
`CNPJ_INATIVO` do Forca nao e falha de consulta: e verdade.

**O que custou dez dias foi o texto do aviso, que diz so "inativo".** Sem motivo e sem data, o
lojista le aquilo como engano nosso — e o comportamento dela prova:

| quando | o que ela fez |
|---|---|
| 19/12 | recebe o aviso: "a Receita esta mostrando esse CNPJ como inativo" |
| 22/12 | o **template do CRM** (a terceira voz) pede "CNPJ ativo, e-mail e CEP" |
| 26/12 | **se cadastra DE NOVO pela landing**, como se a primeira vez tivesse falhado |
| 26/12 | manda **exatamente o mesmo CNPJ** de volta |
| 28/12 | manda o e-mail e **pede desculpa pela demora** |

Quem sabe que esta inapto nao reenvia o numero. Quem acha que o sistema do fornecedor errou,
reenvia — e ainda se desculpa.

**E entao a Nina transformou a recusa correta numa promessa que ninguem pode cumprir:** *"deixei
registrado pra nossa equipe confirmar isso direitinho e destravar o cadastro. Assim que isso
resolver, eu volto com o acesso."* Nao existe equipe que destrave uma inaptidao na Receita. E o
caso Vania aplicado a um problema que **nem e nosso** — pior, porque ali ao menos a promessa era
tecnicamente possivel.

### INAPTA nao e BAIXADA, e e por isso que ha o que dizer

Inaptidao por omissao de declaracoes **se regulariza**: entregues as declaracoes em atraso, a
situacao volta a ATIVA e o cadastro passa. Entao a mensagem util existe e tem tres partes — **o
motivo, a data, e de quem e a bola** —, e nenhuma delas estava sendo dita.

Mensagem enviada em 29/12 (entregue, conferida na conversa): motivo e data com todas as letras,
que quem resolve e a contabilidade dela, que **nao adianta reenviar o mesmo numero**, e que e so
avisar aqui quando regularizar. Sem prazo e sem dizer que alguem daqui resolve.

**O resumo do lead foi reescrito junto, e isso e metade do conserto.** O prompt le o `resumo`, e o
antigo dizia so que o CNPJ "esta aparecendo como inativo, travando o mix" — vago o bastante para a
Nina reconstruir a promessa na proxima mensagem. O novo diz que a recusa esta correta, que ninguem
na Nitron pode destravar, e proibe prometer validacao da equipe. **Entra sem deploy.**

### O conserto duravel, e ele e diferente do que eu vinha propondo

Para o `CNPJ_NAO_ENCONTRADO` a conclusao de 28/12 foi **retomar calado**, porque o dado do lojista
esta certo. Aqui e o inverso: o lojista precisa ser avisado, **e com mais informacao do que temos
hoje**. O texto da categoria deveria trazer a situacao, a data e o motivo — que **nao estao no
`forca_erro_detalhe`** (ele diz so "CNPJ nao esta ativo na Receita Federal") e sim na base publica,
a uma consulta de distancia. Decisao do gestor, e mexe em funcao que fala com lojista.

### De brinde, duas ocorrencias que confirmam defeitos ja registrados

- **A terceira voz entrou nessa conversa duas vezes** (22 e 28/12), pedindo dados que a Nina ja
  estava pedindo. Mais um caso do template do CRM escrevendo na conversa que a IA le depois.
- **No outro contato, a recusa tecnica calou uma resposta de verdade:** ele respondeu a uma pergunta
  nossa em 24/12 e o envio seguinte foi recusado por `troca de instancia nao confirmada` — ficou
  **dois dias** sem resposta, ate a reativacao alcanca-lo. Sabendo desde hoje que esse sinal e
  ATRASO do ack e nao falha, o caso reforca que a recusa tecnica precisa voltar para a fila sozinha,
  com teto.
