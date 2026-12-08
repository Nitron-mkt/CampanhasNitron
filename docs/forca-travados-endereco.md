# Por que o cadastro do Força trava no ENDEREÇO — e o que foi medido (08/12/2026)

Registro técnico. **Os dados dos lojistas não estão aqui de propósito:** nome, CNPJ, telefone,
e-mail e endereço são dados pessoais e vivem em `copiloto_lead`. Esta página guarda a causa, o
teste e o caminho de conserto; a lista operacional sai por consulta.

## Como listar os casos

```sql
select id, coalesce(empresa, nome) quem, cnpj, cep, numero, endereco, cidade, uf,
       forca_erro_detalhe,
       case when forca_erro_detalhe like '%Nº endereço%' then 'o ERP cobra o NUMERO'
            else 'o ERP cobra o ENDERECO inteiro' end cobranca
from copiloto_lead
where forca_erro_detalhe like '%ORA-20101%'
order by forca_pedir_em;
```

Em 08/12 eram **6 leads**. Nenhum dos seis existe como parceiro em `AD_VW_COM_CADCLIENTES` —
todos precisam de cadastro novo. Os seis CNPJs estão **ATIVOS na Receita**: não há CNPJ errado
na lista.

## A causa

O gatilho `TRG_INC_TGFPAR_NIT` do Sankhya recusa o INSERT do parceiro sem endereço
(`ORA-20101`). O ERP monta esse endereço a partir do CEP, e **em quatro dos seis o CEP é único
da cidade inteira** — o ViaCEP devolve logradouro vazio, e a Receita também não tem a rua desse
CNPJ. Não existe fonte automática.

Dois casos fogem desse padrão e merecem nota:

- um lead tem o endereço **completo na Receita** e travou mesmo assim (causa não apurada; o
  logradouro tem formato de quadra/módulo);
- outro recebeu a mensagem **"O Nº endereço"** em vez de "O Endereço" — a rua existia na Receita,
  com o número cadastrado como `00`.

## O TESTE QUE FECHA O ASSUNTO: o `entrega` NÃO escreve no cadastro do parceiro

A API aceita `cnpj, contato, email, whatsapp` + `entrega{cep, numero, complemento}`. **Não há
campo de logradouro.** A leitura tentadora era que o caso do "O Nº" se resolveria só mandando o
número, já que *esse* campo existe.

**Em 08/12 isso foi testado e não se confirmou.** O gestor obteve o número com o lojista, foi
gravado, o pedido reaberto, e a `forca-cadastro` refez o cadastro com o número preenchido —
conferido no retrato `forca_enviado`. **O ERP devolveu exatamente o mesmo erro.**

Teste limpo: mesmo CNPJ, mesmo CEP, minutos de diferença, única variável o número. Antes vazio →
erro; depois preenchido → o mesmo erro.

**Conclusão:** o objeto `entrega` alimenta o endereço de ENTREGA do pedido e não escreve no
cadastro do parceiro, que é o que o gatilho cobra. Isso confirma pelos dois lados o que o lead 751
já tinha mostrado em 23/11 pelo lado do logradouro. **Nenhum dos seis se resolve pela API.**

**Não retomar sem que algo mude** — reabrir com o mesmo corpo bate na mesma recusa, e o teto
`forca_retomar_max` é 2.

## O caminho que funciona

1. alguém cria o parceiro **no Sankhya**, com o endereço (o MCP daqui é somente leitura e a API
   não tem os campos, então esta etapa é humana);
2. avisado, eu reabro com `forca-detalhe?lead=N`, que dispensa a comparação de dados;
3. a `forca-cadastro` encontra o parceiro já existente, **aproveita** em vez de criar, o gatilho
   não dispara, e o link sai sozinho na rodada seguinte.

Em 08/12 os seis já tinham endereço completo: quatro vieram da conversa com a Nina, um da Receita,
e os dois últimos dados que faltavam (um número e uma rua) foram obtidos com os lojistas no mesmo
dia, a pedido do gestor.

## Um irmão desta falha: o NOME com mais de 40 caracteres

`Propriedade 'Contato.NOMECONTATO' com largura acima do limite: (N > 40)`. Acontece quando o
lojista digita a razão social no campo de nome do formulário da landing.

**Aqui o conserto é nosso e cabe na API**, ao contrário do endereço: encurtar o nome no contato do
CRM e em `copiloto_lead.nome` (a razão social fica preservada em `empresa`/`razao_social` e no
campo de empresa do contato) e reabrir com `forca-detalhe?lead=N`.

```sql
select id, nome, length(nome) n, forca_erro_cod from copiloto_lead
where length(coalesce(nome,'')) > 40;
```

## A pergunta para o time da `vendas.nitron.com.br`

**Como mandar o endereço do CADASTRO do parceiro?** Está medido que `entrega{cep, numero,
complemento}` não chega lá. Ou a API passa a aceitar o endereço do cadastro (logradouro, número,
bairro), ou todo lojista de cidade com CEP único vai depender de cadastro manual — foram 6 em três
semanas, e a Nina já colhe o endereço na conversa de graça.
