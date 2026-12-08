# Leads travados no cadastro do Força por ENDEREÇO — para cadastrar à mão no Sankhya

Levantado em 08/12/2026. São **6 lojistas** cujo pedido no Força de Vendas foi recusado pelo
gatilho `TRG_INC_TGFPAR_NIT` do Sankhya (`ORA-20101: O Endereço do parceiro deve ser preenchido`).

**Nenhum dos 6 existe como parceiro no Sankhya** (conferido em `AD_VW_COM_CADCLIENTES`): todos
precisam de cadastro novo.

**Por que não dá para resolver por automação:** a API do Força aceita só `cnpj, contato, email,
whatsapp` e `entrega{cep, numero, complemento}` — **não há campo de logradouro**, e o que vai no
`entrega` alimenta o endereço de ENTREGA do pedido, **não o cadastro do parceiro**, que é o que o
gatilho cobra. Provado em 08/12 no item 5 desta lista: enviamos o número que o lojista deu e o ERP
devolveu o mesmo erro, sem mudar uma vírgula.

**Os 6 CNPJs estão ATIVOS na Receita** (conferido um a um). Nenhum é CNPJ errado.

## Depois de cadastrar, me avise

Com o parceiro criado no Sankhya, a API passa a **aproveitar** o cadastro em vez de criá-lo, o
gatilho não dispara, e eu reabro o pedido com uma chamada — o link de compra sai sozinho em
minutos, pela instância da Nina. Basta me dizer quais foram cadastrados.

---

## 1 · Ryck Mota — Euclides da Cunha/BA

| | |
|---|---|
| **CNPJ** | 45.526.955/0001-15 |
| Razão social | 45.526.955 RICK MATHEUS MIRANDA DA MOTA |
| WhatsApp | (71) 9638-3210 |
| E-mail | ryckvendas@hotmail.com |
| CNAE | 4744-0/99 — material de construção |
| **Endereço a usar** | **Rua Benjamin Constant, 404 — Centro — Euclides da Cunha/BA — CEP 48500-000** |
| De onde veio | **o próprio lojista informou na conversa**, em 08/12 |
| Travado há | poucas horas |

Receita: sem logradouro (só bairro CENTRO). CEP 48500-000 é o CEP único da cidade.

## 2 · Carlos Anderson Rodrigues Pinheiro ("Mercado") — Rio Bonito/RJ

| | |
|---|---|
| **CNPJ** | 69.848.420/0001-29 |
| Razão social | 69.848.420 CARLOS ANDERSON RODRIGUES PINHEIRO |
| WhatsApp | (21) 97226-0122 |
| E-mail | anderson.pin@hotmail.com |
| CNAE | 5612-1/00 |
| **Endereço a usar** | **Rua Pedro Álvares Cabral, 82 — Serra do Sambé — Rio Bonito/RJ — CEP 28800-000** |
| De onde veio | **o próprio lojista informou na conversa** |
| Travado há | **12 dias** (desde 26/11) — o mais antigo da lista |

Receita: sem logradouro (só bairro SERRA DO SAMBE). CEP único da cidade.

## 3 · Christiani Donolato ("Raul da Costa Frias") — Cordeiro/RJ

| | |
|---|---|
| **CNPJ** | 65.383.980/0001-02 |
| Razão social | 65.383.980 CHRISTIANI DONOLATO FIGUEIRA DA SILVA |
| WhatsApp | (22) 98146-5190 |
| E-mail | raulcostafrias@gmail.com |
| CNAE | 4755-5/02 |
| **Endereço a usar** | **Av. Raul Veiga, 97, loja 4 — Centro — Cordeiro/RJ — CEP 28540-000** |
| De onde veio | **o próprio lojista informou na conversa** |
| Travado há | **7 dias** (desde 01/12) |

Receita: sem logradouro (só bairro CENTRO). CEP único da cidade.

## 4 · Felipe Gonzaga de Oliveira Moraes — Campo Magro/PR

| | |
|---|---|
| **CNPJ** | 66.068.067/0001-76 |
| Razão social | 66.068.067 FELIPE GONZAGA DE OLIVEIRA MORAES |
| WhatsApp | (41) 99142-0654 |
| E-mail | promaxcenter.oficial@gmail.com |
| CNAE | 4789-0/99 |
| **Endereço — INCOMPLETO** | número **41**, complemento **TRAVESSA D** — Jardim o Bom Pastor — Campo Magro/PR — CEP 83535-000 |
| De onde veio | número e complemento vieram da landing; **a RUA não existe em nenhuma fonte** |
| Travado há | desde **novembro** — o caso mais antigo |

**Falta a rua.** A Receita não tem e o CEP é da cidade inteira. Ou alguém pergunta a ele, ou
o cadastro vai com o bairro.

## 5 · K M Panos ("Washington") — São José do Egito/PE

| | |
|---|---|
| **CNPJ** | 32.016.587/0001-13 |
| Razão social | K M PANOS LTDA (fantasia: KM PANOS) |
| WhatsApp | (87) 9945-3346 |
| E-mail | washferreirasje@gmail.com |
| CNAE | 4641-9/02 |
| **Endereço (da Receita)** | Rua **Ana Maria**, nº **00** — Pajeú — São José do Egito/PE — CEP 56700-000 |
| Travado há | poucas horas |

**O ERP cobra aqui o NÚMERO**, não o endereço inteiro — a rua existe na Receita, mas o número
está cadastrado como `00`.

**TESTADO EM 08/12, E MANDAR O NÚMERO NÃO RESOLVE.** O gestor obteve o número com o lojista
(**7**); gravei, reabri e a `forca-cadastro` refez o cadastro com `entrega.numero = "7"`
(conferido no retrato `forca_enviado`). **O ERP devolveu exatamente o mesmo erro**
(`ORA-20101: O Nº endereço do parceiro deve ser preenchido`), protocolo ORC-6QDFXVL4.

É um teste limpo: mesmo CNPJ, mesmo CEP, minutos de diferença, **única variável o número**.
Antes vazio → erro; depois preenchido → o mesmo erro.

**A conclusão vale para a lista inteira:** o objeto `entrega{cep, numero, complemento}` alimenta o
endereço de ENTREGA do pedido e **não escreve no cadastro do parceiro**, que é o que o gatilho
cobra. Isso confirma o que já tinha sido medido no lead 751 em 23/11, agora pelos dois lados —
nem número, nem logradouro chegam ao parceiro. **Nenhum dos seis se resolve pela API; os seis
dependem do cadastro manual no Sankhya.**

## 6 · BIDS CENTER LTDA ("Amanda Neres") — Brasília/DF

| | |
|---|---|
| **CNPJ** | 50.283.826/0001-83 |
| Razão social | BIDS CENTER LTDA (fantasia: BIDS CENTER) |
| WhatsApp | (61) 9948-4519 |
| E-mail | bidscenter.net@gmail.com |
| CNAE | 4649-4/99 |
| **Endereço (da Receita, completo)** | Quadra **12 Módulo 3 Lote**, nº **02**, **Loja 04** — Setor Habitacional Mestre D'Armas (Planaltina) — Brasília/DF — CEP 73401-086 |
| Na conversa ele disse | "Quadra 12 módulo 03 lote 02" — bate com a Receita |
| Travado há | 1 dia (desde 07/12) |

**Atenção:** este é o único em que a Receita tem o endereço completo e o cadastro travou mesmo
assim. A causa não foi apurada — pode ser o formato do logradouro ("12 MODULO 3 LOTE"). Vale
cadastrar e ver.

---

## Resumo em uma linha por lojista

| # | lojista | CNPJ | endereço | o que falta |
|---|---|---|---|---|
| 1 | Ryck Mota | 45.526.955/0001-15 | R. Benjamin Constant, 404, Centro, Euclides da Cunha/BA, 48500-000 | **nada — dá para cadastrar** |
| 2 | Carlos Anderson | 69.848.420/0001-29 | R. Pedro Álvares Cabral, 82, Serra do Sambé, Rio Bonito/RJ, 28800-000 | **nada — dá para cadastrar** |
| 3 | Christiani Donolato | 65.383.980/0001-02 | Av. Raul Veiga, 97, loja 4, Centro, Cordeiro/RJ, 28540-000 | **nada — dá para cadastrar** |
| 4 | Felipe Gonzaga | 66.068.067/0001-76 | nº 41, Travessa D, Jardim o Bom Pastor, Campo Magro/PR, 83535-000 | **a rua** |
| 5 | K M Panos | 32.016.587/0001-13 | **R. Ana Maria, 7, Pajeú, S. José do Egito/PE, 56700-000** | **nada — dá para cadastrar** |
| 6 | BIDS CENTER | 50.283.826/0001-83 | Q. 12 Mód. 3 Lote, 02, Loja 04, Setor Hab. Mestre D'Armas, Brasília/DF, 73401-086 | **nada — dá para cadastrar** |

**Cinco dão para cadastrar agora** — o número da K M Panos (7) foi obtido com o lojista em 08/12.
Só o Felipe Gonzaga depende de perguntar um dado (a rua).

**E os cinco precisam MESMO de cadastro manual:** o teste do item 5 provou que mandar o dado pela
API não adianta, porque o `entrega` não escreve no cadastro do parceiro.

---

## A pergunta que encerra isso de vez

Para o time da `vendas.nitron.com.br`: **como mandar o endereço do CADASTRO do parceiro?**
Hoje o corpo aceita CEP, número e complemento em `entrega`, e está medido que esses campos não
chegam ao parceiro — mandamos o número e o gatilho continuou cobrando o número. Ou a API passa a
aceitar o endereço do cadastro (logradouro, número, bairro), ou todo lojista de cidade com CEP
único vai depender de cadastro manual. São 6 em três semanas, e a Nina já colhe o endereço na
conversa de graça.
