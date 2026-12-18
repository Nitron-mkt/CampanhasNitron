// emp-nina (v1, 04/12/2026) - a Nina de uma conta GHL, sem texto de empresa dentro do codigo.
//
// PORQUE EXISTE (e nao e so emp-copiloto-responder?empresa=mood)
// O motor do Roga e generico na gaveta, mas o PROMPT nao: "(Atibaia-SP)", "frente empresa/celebracao/
// estadia", "call com o Joao", e-mail do Joao para fornecedor. Rodar a Mood nele faria a Nina se
// apresentar com dados do Roga. Aqui fica so a MECANICA que ja provou funcionar (varredura do GHL,
// espera por tipo de conversa, travas de humano/pausa/duplicidade, audio transcrito, contexto de fora do
// chat) e TODO o conteudo vem de <gaveta>.config, <gaveta>.copiloto_config e <gaveta>.copiloto_skills.
//
// O QUE E NOVO EM RELACAO AO ROGA
// 1. FICHA DE QUALIFICACAO. A IA devolve "ficha" com os campos que a conta define em
//    copiloto_config.ficha_campos (Mood: volume, frequencia, segmento, regiao, calibre, mercado).
//    O codigo grava em <gaveta>.lead_ficha, nos campos personalizados do contato (ghl_fid_<campo>) e numa
//    OPORTUNIDADE do pipeline (pipe_<mercado>_id / pipe_<mercado>_etapa_<etapa>). A IA nao escreve no CRM:
//    ela informa, o codigo grava - assim um campo errado nao vira texto solto numa nota.
// 2. DOIS NIVEIS DE PERGUNTA. Nivel 1 (ficha_nivel1) e o que a Nina pergunta logo de cara. Nivel 2
//    (ficha_nivel2) so entra depois que o nivel 1 esta respondido E o humano (Camila) ainda nao entrou:
//    a Nina espera nivel2_espera_min para dar a vez a ela, e so entao pergunta.
// 3. O HUMANO MANDA. Qualquer mensagem de pessoa da equipe (CRM com userId que nao e a Nina, ou o celular
//    da linha) depois de a Nina ter entrado = humano assumiu: a Nina cala por humano_assume_dias.
// 4. RETOMADA. Lead que parou de responder a uma pergunta da Nina recebe ate toques_max toques, com
//    toque_apos_min de silencio, so em horario comercial (toque_hora_ini/fim, seg-sab) e dentro da janela
//    de 24 h do WhatsApp (toque_janela_h). Era o que faltava no Roga e o que mais perdeu lead na Teak.
// 5. PASSAGEM SEM emp-handoff (que tem texto do Roga): a propria funcao abre tarefa para o responsavel,
//    move a oportunidade para a etapa "qualificado", grava a passagem em <gaveta>.handoff e avisa por
//    WhatsApp (handoff_fones). Ao cliente, nunca prazo.
// 6. ENVIO: envio_modo = "ghl" (responde na propria conversa do GHL, pelo mesmo canal, e confere 12 s
//    depois se o provedor nao escreveu "instance is disconnected" - aceito nao e entregue) ou
//    "emp-enviar" (protocolo Zaptos de bind de instancia, igual ao Roga).
//
// MODO RASCUNHO: copiloto_ativo <> "sim" ou ?previa=1 -> decide e devolve o texto, nao envia nem grava no CRM.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const PROIB = ["public", "graphql_public", "auth", "storage", "extensions", "roga", "teak", "constelacao"];
const S = (x: any) => (x === null || x === undefined || String(x).trim() === "") ? null : String(x).trim();
const lista = (x: any, sep = ",") => String(x || "").split(sep).map((v) => v.trim()).filter(Boolean);
const CHAVES_IA = ["ANTHROPIC_API_KEY", "ANTHROPIC_KEY", "CLAUDE_API_KEY"];
const API = "https://services.leadconnectorhq.com";
const ehComando = (t: string) => t.startsWith("#contact_instance") || t.startsWith("[System]") || /^Opportunity (created|updated)/i.test(t)
  || /^The instance is disconnected\.?$/i.test(t) || /^Falha ao enviar/i.test(t);
const instanciaDe = (c: any) => (String(c?.lastMessageBody || "").match(/Instance Source:\s*([^\n\r]+)/i)?.[1] || "").trim();
const CANAL: Record<string, string> = { TYPE_SMS: "WhatsApp", TYPE_WHATSAPP: "WhatsApp", TYPE_INSTAGRAM: "Instagram", TYPE_FACEBOOK: "Facebook", TYPE_EMAIL: "E-mail", TYPE_CALL: "Ligacao", TYPE_LIVE_CHAT: "Chat do site" };
const TIPO_ENVIO: Record<string, string> = { TYPE_SMS: "SMS", TYPE_WHATSAPP: "WhatsApp", TYPE_INSTAGRAM: "IG", TYPE_FACEBOOK: "FB", TYPE_LIVE_CHAT: "Live_Chat" };
const dataBR = (x: any) => { const d = new Date(x || 0); return (!x || isNaN(d.getTime())) ? "sem data" : d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }); };
const EXT_AUDIO = /\.(mp3|ogg|oga|m4a|wav|opus|amr|aac|mp4a|weba)(\?|$)/i;
const SEM_TEXTO = /^(ptt|audio|voice|sticker|image|video|document)$/i;
const anexoAudio = (m: any) => (Array.isArray(m?.attachments) ? m.attachments : []).find((u: any) => EXT_AUDIO.test(String(u || ""))) || null;
const norm = (x: any) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const sp = new URL(req.url).searchParams;
    const b = await req.json().catch(() => ({} as any));
    const gav = String(sp.get("empresa") || b.empresa || "").toLowerCase().trim();
    if (!/^[a-z][a-z0-9_]{1,30}$/.test(gav) || PROIB.includes(gav)) return j({ ok: false, erro: "gaveta invalida" }, 400);
    const previa = sp.get("previa") === "1" || b.previa === true;

    const BASE = Deno.env.get("SUPABASE_URL")!;
    const SRV = Deno.env.get("SRV_JWT") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(BASE, SRV, { db: { schema: gav } });
    const { data: cf } = await sb.from("config").select("chave,valor");
    const C: Record<string, string> = Object.fromEntries((cf || []).map((r: any) => [r.chave, r.valor]));
    const { data: cp } = await sb.from("copiloto_config").select("chave,valor");
    const P: Record<string, string> = Object.fromEntries((cp || []).map((r: any) => [r.chave, r.valor]));
    const TOKEN = (C.ghl_token_secret ? Deno.env.get(C.ghl_token_secret) : "") || "";
    const LOC = S(C.ghl_location) || "";
    const KEY_IA = CHAVES_IA.map((k) => Deno.env.get(k)).find(Boolean);
    if (!TOKEN || !LOC || !KEY_IA) return j({ ok: false, erro: `config sem token (${C.ghl_token_secret || "ghl_token_secret vazio"}), location ou chave de IA` }, 400);

    const ATIVO = P.copiloto_ativo === "sim";
    const rascunho = previa || !ATIVO;
    const NOME_IA = S(P.nome_assistente) || "Nina";
    const EMPRESA = S(C.empresa_nome) || gav;
    const MODELO = S(P.modelo_ia) || "claude-sonnet-5-5";
    const MIN_NOVO = Math.max(0, Number(P.responder_novo_min ?? 2));
    const MIN_HUMANO = Math.max(0, Number(P.responder_apos_min ?? 60));
    const MAXH = Math.max(1, Number(P.responder_ate_horas ?? 48));
    const H0 = Number(P.responder_hora_inicio ?? 7), H1 = Number(P.responder_hora_fim ?? 21);
    const HUMANO_DIAS = Math.max(1, Number(P.humano_assume_dias ?? 30));
    const NIVEL2_MIN = Math.max(0, Number(P.nivel2_espera_min ?? 10));
    const LIMITE = Math.max(1, Number(b.limite || P.limite_por_volta || 6));
    const TAGS_PAUSA = lista(P.nina_tag_pausa || "nina-pausa").map((x) => x.toLowerCase());
    const SO_CAMPANHA = (S(P.copiloto_wpp_so_campanha) || "sim") === "sim";
    const TAGS_CAMP = lista(P.copiloto_tags_campanha || "ads,campanha,trafego-pago").map((x) => x.toLowerCase());
    const LEAD_NOVO_DIAS = Math.max(1, Number(P.copiloto_lead_novo_dias ?? 7));
    const NINA_USER = S(P.nina_user_id) || "";
    const ENVIO = S(P.envio_modo) || "ghl";
    const CAMPOS = lista(P.ficha_campos || "volume,frequencia,segmento,regiao,calibre,mercado");
    const NIVEL1 = lista(P.ficha_nivel1 || "volume,frequencia,segmento");
    const NIVEL2 = lista(P.ficha_nivel2 || "regiao,calibre");
    const MERCADO_PADRAO = S(P.mercado_padrao) || "interno";
    const RESP_ID = S(P.handoff_responsavel_id) || "";
    const RESP_NOME = S(P.handoff_responsavel_nome) || "a equipe";
    const FONES_AVISO = lista(P.handoff_fones);
    const PRAZO_H = Math.max(1, Number(P.handoff_prazo_horas ?? 4));
    const TOQUES_MAX = Math.max(0, Number(P.toques_max ?? 2));
    const TOQUE_MIN = Math.max(15, Number(P.toque_apos_min ?? 180));
    const TOQUE_JANELA_H = Math.max(1, Number(P.toque_janela_h ?? 23));
    const TH0 = Number(P.toque_hora_ini ?? 8), TH1 = Number(P.toque_hora_fim ?? 18);
    const CTX_DIAS = Math.max(1, Number(P.contexto_externo_dias ?? 30));
    const FRASES_TRAFEGO = lista(P.trafego_frases, "|").map(norm).filter((x) => x.length >= 8);
    const ehTrafego = (t: any) => { const n = norm(t); return !!n && FRASES_TRAFEGO.some((f) => n.includes(f)); };
    // entrada_so_anuncio=sim: a Nina so ENTRA numa conversa se o cliente mandou a frase do anuncio (ou o GHL
    // marcou atribuicao paga). Etiqueta e "contato novo" nao bastam - na Mood a prospeccao ativa cria contato
    // novo todo dia. Depois que ela entrou (ficha ou assumida_em), segue a conversa normalmente.
    const SO_ANUNCIO = S(P.entrada_so_anuncio) === "sim";
    // aberturas: ideias de primeira frase separadas por "|"; cada conversa sorteia uma, para o texto nao se repetir
    const ABERTURAS = lista(P.aberturas, "|");
    // entrada_todos=sim: alem do anuncio, entra em QUALQUER conversa onde nenhuma pessoa da equipe falou ainda
    // (so mensagem automatica ou nada). Quem ja conversou com a Camila continua com ela.
    const TODOS = S(P.entrada_todos) === "sim";
    // textos de disparo automatico (prospeccao por API, e-mail modelo): mensagem de saida que contem um deles
    // e AUTOMATICO, nao "a Camila falou" - senao a primeira mensagem da prospeccao calaria a Nina por 30 dias.
    const TXT_AUTO = lista(P.textos_automaticos, "|").map(norm).filter((x) => x.length >= 12);
    // pipelines cujo contato NAO e comprador (ex.: Captacao de Produtores): oportunidade aberta ali = Nina fora
    const PIPES_FORA = lista(P.pipes_fora);

    const spNow = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    const hora = spNow.getHours(); const diaSem = spNow.getDay();
    const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
    if (!previa && !S(b.aviso_teste) && (hora < H0 || hora >= H1)) return j({ ok: true, gaveta: gav, tratadas: 0, motivo: `fora da janela (${H0}h-${H1}h, agora ${hora}h)` });
    const podeTocar = diaSem !== 0 && hora >= TH0 && hora < TH1;

    const ghl = (m: string, p: string, body?: any, v = "2021-07-28") =>
      fetch(API + p, { method: m, headers: { Authorization: "Bearer " + TOKEN, Version: v, "Content-Type": "application/json", Accept: "application/json" }, body: body ? JSON.stringify(body) : undefined });

    // ---- audio (receita do Roga v28) ----
    const asciiOnly = (v?: string | null) => String(v || "").normalize("NFKC").replace(/[^\x21-\x7E]/g, "");
    const KEY_GROQ = asciiOnly(Deno.env.get("GROQ_API_KEY")), KEY_OAI = asciiOnly(Deno.env.get("OPENAI_API_KEY"));
    const STT_KEY = KEY_GROQ || KEY_OAI;
    const STT_URL = KEY_GROQ ? "https://api.groq.com/openai/v1/audio/transcriptions" : "https://api.openai.com/v1/audio/transcriptions";
    const STT_MODELOS = lista(P.stt_modelos || (KEY_GROQ ? "whisper-large-v3-turbo,whisper-large-v3" : "gpt-4o-mini-transcribe,whisper-1,gpt-4o-transcribe"));
    const STT_MAX = Math.max(0, Number(P.stt_max_por_conversa ?? 3));
    const transcricaoDe = async (msgId: string, url: string): Promise<string | null> => {
      if (!STT_KEY || !msgId || !url) return null;
      let tent = 0;
      const { data } = await sb.from("audio_transcricao").select("texto,tentativas").eq("message_id", msgId).maybeSingle();
      if (data) { tent = Number(data.tentativas || 0); if (S(data.texto)) return String(data.texto); if (tent >= 3) return null; }
      let texto: string | null = null, erro: string | null = null;
      try {
        const ra = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 Chrome/146.0" } });
        if (!ra.ok) throw new Error("download " + ra.status);
        const buf = new Uint8Array(await ra.arrayBuffer());
        if (buf.length > 24 * 1024 * 1024) throw new Error("audio grande demais");
        for (const modelo of STT_MODELOS) {
          const fd = new FormData();
          fd.append("file", new Blob([buf], { type: "audio/mpeg" }), "audio.mp3"); fd.append("model", modelo); fd.append("language", "pt");
          const rt = await fetch(STT_URL, { method: "POST", headers: { Authorization: "Bearer " + STT_KEY }, body: fd });
          const tx = await rt.text();
          if (rt.ok) { try { texto = S(JSON.parse(tx)?.text)?.slice(0, 2000) || null; } catch { /* */ } break; }
          erro = `${modelo} ${rt.status}: ${tx.slice(0, 120)}`;
          if (![400, 403, 404, 415, 422].includes(rt.status)) break;
        }
      } catch (e) { erro = String(e).slice(0, 300); }
      await sb.from("audio_transcricao").upsert({ message_id: msgId, url: String(url).slice(0, 1000), texto, erro, tentativas: tent + 1 }, { onConflict: "message_id" });
      return texto;
    };

    // ---- ficha -> lead_ficha + campos do contato + oportunidade ----
    const fichaCompleta = (f: any, campos: string[]) => campos.every((k) => S(f?.[k]));
    const gravarFicha = async (contactId: string, convId: string, nome: string, fone: string | null, nova: any, etapa: "lead" | "qualificado", resumo: string) => {
      const { data: velha } = await sb.from("lead_ficha").select("*").eq("contact_id", contactId).maybeSingle();
      const f: any = { ...(velha?.ficha || {}) };
      for (const k of CAMPOS) { const v = S(nova?.[k]); if (v) f[k] = v.slice(0, 200); }
      const mercado = /export/i.test(String(f.mercado || "")) ? "exportacao" : (S(f.mercado) ? "interno" : MERCADO_PADRAO);
      const out: any = { ficha: f, mercado };
      if (rascunho) return out;
      // campos personalizados do contato: so os que tem id configurado (ghl_fid_<campo>)
      const cfs = CAMPOS.filter((k) => S(f[k]) && S(C["ghl_fid_" + k])).map((k) => ({ id: C["ghl_fid_" + k], field_value: f[k] }));
      if (cfs.length) { const r = await ghl("PUT", `/contacts/${contactId}`, { customFields: cfs }); out.campos = r.ok ? cfs.length : `erro ${r.status}`; }
      // oportunidade
      const pipe = S(C[`pipe_${mercado}_id`]); const stage = S(C[`pipe_${mercado}_etapa_${etapa}`]) || S(C[`pipe_${mercado}_etapa_lead`]);
      let opp = velha?.opp_id || null; let oppErro: string | null = null; let criou = false;
      if (pipe && stage) {
        if (!opp) {
          const rs = await ghl("GET", `/opportunities/search?location_id=${LOC}&contact_id=${contactId}&pipeline_id=${pipe}&limit=5`);
          const ds = await rs.json().catch(() => ({} as any));
          opp = (ds?.opportunities || []).find((o: any) => o.status === "open")?.id || null;
        }
        const titulo = `${nome || fone || "Lead"} - ${[f.volume, f.segmento].filter(Boolean).join(" / ") || "lead campanha"}`.slice(0, 120);
        const corpo: any = { pipelineId: pipe, pipelineStageId: stage, name: titulo, status: "open", ...(RESP_ID ? { assignedTo: RESP_ID } : {}) };
        // oportunidade que ja existe nao muda de etapa nem de dono: quem move o funil e a equipe.
        // A Nina so cria (na etapa configurada) e, se foi ela quem criou, atualiza o titulo.
        const minha = !!velha?.opp_da_nina && velha?.opp_id === opp;
        const ro = !opp ? await ghl("POST", `/opportunities/`, { ...corpo, locationId: LOC, contactId })
          : minha ? await ghl("PUT", `/opportunities/${opp}`, { name: titulo }) : null;
        if (ro) {
          const dO = await ro.json().catch(() => ({} as any));
          if (ro.ok) { if (!opp) criou = true; opp = opp || dO?.opportunity?.id || dO?.id || null; } else oppErro = `opp ${ro.status}: ${JSON.stringify(dO).slice(0, 200)}`;
        }
      } else oppErro = `pipeline do mercado "${mercado}" sem id/etapa na config`;
      out.opp = opp; out.opp_erro = oppErro || undefined;
      const nivel = fichaCompleta(f, NIVEL1) ? (fichaCompleta(f, NIVEL2) ? 3 : 2) : 1;
      await sb.from("lead_ficha").upsert({ contact_id: contactId, conversa_id: convId, nome, fone, ficha: f, mercado, nivel, opp_id: opp, opp_da_nina: criou || !!velha?.opp_da_nina, pipeline_id: pipe, stage_id: stage,
        resumo: S(resumo)?.slice(0, 2000) || velha?.resumo || null, crm_gravado_em: new Date().toISOString(), crm_erro: oppErro, atualizado: new Date().toISOString() }, { onConflict: "contact_id" });
      return out;
    };

    // ---- envio ----
    const enviar = async (c: any, fone: string | null, texto: string) => {
      if (ENVIO === "emp-enviar") {
        const r = await fetch(`${BASE}/functions/v1/emp-enviar?empresa=${gav}`, { method: "POST", headers: { Authorization: "Bearer " + SRV, "Content-Type": "application/json" },
          body: JSON.stringify({ empresa: gav, canal: "whatsapp", fone, instancia: instanciaDe(c) || C.instancia_entrada || "", texto, contact_id: c.contactId }) });
        const d = await r.json().catch(() => ({ ok: false }));
        return { ok: !!d?.ok, motivo: d?.motivo };
      }
      const tipo = TIPO_ENVIO[String(c.lastMessageType || "")] || "SMS";
      // o numero de saida do Zaptos e o dono (assignedTo) do contato: sem dono a mensagem nao sai
      const dono = S(P.dono_envio_id) || RESP_ID;
      if (dono && !S(c.assignedTo) && (tipo === "SMS" || tipo === "WhatsApp")) { try { await ghl("PUT", `/contacts/${c.contactId}`, { assignedTo: dono }); } catch { /* */ } }
      const r = await ghl("POST", "/conversations/messages", { type: tipo, contactId: c.contactId, message: texto }, "2021-04-15");
      if (!(r.status >= 200 && r.status < 300)) return { ok: false, motivo: `GHL ${r.status}: ${(await r.text()).slice(0, 200)}` };
      // O GHL grava a mensagem da Nina com o userId do DONO do contato (a Camila): pelo metadado ela e
      // indistinguivel da Camila digitando no CRM. O id da mensagem e a unica marca segura - guardamos.
      const dr = await r.json().catch(() => ({} as any));
      const msgId = S(dr?.messageId) || S(dr?.message?.id) || S(dr?.id);
      if (msgId) await sb.from("nina_msg").upsert({ message_id: msgId, conversa_id: String(c.id), contact_id: c.contactId, texto: texto.slice(0, 2000) }, { onConflict: "message_id" });
      if (tipo !== "SMS" && tipo !== "WhatsApp") return { ok: true };
      // aceito nao e entregue: o ZaptosWPP escreve a recusa na conversa 2-8 s depois
      await dorme(Number(P.entrega_check_ms ?? 12000));
      const rm = await ghl("GET", `/conversations/${c.id}/messages?limit=5`, undefined, "2021-04-15");
      const dm = await rm.json().catch(() => ({} as any));
      const ms = dm?.messages?.messages || dm?.messages || [];
      const recusa = ms.find((m: any) => /instance is disconnected|does not have WhatsApp|Falha ao enviar/i.test(String(m?.body || "")) && Date.now() - new Date(m?.dateAdded || 0).getTime() < 60000);
      return recusa ? { ok: false, motivo: "provedor recusou: " + String(recusa.body).slice(0, 120) } : { ok: true };
    };
    // aviso interno de lead pronto. No modo "ghl" sai PELA MESMA INSTANCIA do atendimento: cada numero de aviso
    // vira um contato interno no CRM (etiquetas aviso-interno + pausa, para a Nina nunca conversar com ele), com o
    // mesmo dono (o Zaptos escolhe o numero de saida pelo dono), e a mensagem vai na conversa dele.
    const avisarEquipe = async (texto: string, so?: string[]) => {
      const fones = so?.length ? so : FONES_AVISO;
      if (ENVIO !== "emp-enviar") {
        const out: any[] = [];
        for (const f of fones) {
          const tel = "+" + String(f).replace(/\D/g, "").replace(/^(?!55)(\d{10,11})$/, "55$1");
          try {
            // upsert sem etiquetas (no upsert elas substituem as que o contato ja tem); etiqueta vai a parte, somando
            const ru = await ghl("POST", "/contacts/upsert", { locationId: LOC, phone: tel, ...(RESP_ID ? { assignedTo: RESP_ID } : {}) });
            const du = await ru.json().catch(() => ({} as any));
            const cid = du?.contact?.id;
            if (!cid) { out.push({ tel, ok: false, erro: `upsert ${ru.status}` }); continue; }
            await ghl("POST", `/contacts/${cid}/tags`, { tags: ["aviso-interno", TAGS_PAUSA[0] || "nina-pausa"] }).catch(() => null);
            const rm = await ghl("POST", "/conversations/messages", { type: "SMS", contactId: cid, message: texto }, "2021-04-15");
            out.push({ tel, ok: rm.status >= 200 && rm.status < 300, status: rm.status });
          } catch (e) { out.push({ tel, ok: false, erro: String(e).slice(0, 120) }); }
        }
        return out;
      }
      for (const f of fones) {
        await fetch(`${BASE}/functions/v1/emp-enviar?empresa=${gav}`, { method: "POST", headers: { Authorization: "Bearer " + SRV, "Content-Type": "application/json" },
          body: JSON.stringify({ empresa: gav, canal: "whatsapp", fone: f, instancia: S(P.aviso_instancia) || C.instancia_entrada || "", texto }) }).catch(() => null);
      }
      return [];
    };
    // teste do aviso: {"aviso_teste":"55119..."} manda uma mensagem de teste so para esse numero e sai
    if (S(b.aviso_teste)) {
      if (!ATIVO) return j({ ok: false, erro: "Nina desligada - o teste de aviso so roda com copiloto_ativo=sim" });
      return j({ ok: true, aviso_teste: await avisarEquipe(`Teste do aviso da ${NOME_IA} (${EMPRESA}). Quando um lead da campanha estiver pronto, o aviso chega assim, por este numero.`, [String(b.aviso_teste)]) });
    }

    // ---- manuais ----
    const { data: sk } = await sb.from("copiloto_skills").select("nome,conteudo,tema").eq("ativo", true);
    const ordem = lista(P.skills_ordem || "identidade,conducao");
    const peso = (n: string) => { const i = ordem.indexOf(n); return i < 0 ? 99 : i; };
    const manual = (sk || []).filter((x: any) => x.tema !== "voz").sort((a: any, z: any) => peso(a.nome) - peso(z.nome))
      .map((x: any) => "[" + String(x.nome).toUpperCase() + "]\n" + x.conteudo).join("\n\n");

    // ---- historico de uma conversa ----
    const lerHistorico = async (convId: string, ninaEm: number) => {
      const rm = await ghl("GET", `/conversations/${convId}/messages?limit=30`, undefined, "2021-04-15");
      const dm = await rm.json().catch(() => ({} as any));
      const ms = (dm?.messages?.messages || dm?.messages || []).slice().reverse();
      const provEntrada = String((ms.find((x: any) => x?.direction !== "outbound" && x?.conversationProviderId) || {})?.conversationProviderId || "");
      const idsAudio = new Set<string>(ms.filter((m: any) => m?.direction !== "outbound" && anexoAudio(m) && S(m?.id)).slice(-STT_MAX).map((m: any) => String(m.id)));
      const linhas: string[] = []; let ultHumano = 0, ultCliente = 0, ultNina = 0, frase = false;
      // mensagens que a Nina enviou nesta conversa (id e texto), gravadas no envio
      const { data: nm } = await sb.from("nina_msg").select("message_id,texto").eq("conversa_id", convId).limit(100);
      const idsNina = new Set<string>((nm || []).map((x: any) => String(x.message_id)));
      const txtNina = new Set<string>((nm || []).map((x: any) => norm(x.texto)).filter((x: string) => x.length >= 20));
      for (const m of ms) {
        const tipo = String(m?.messageType || "");
        if (tipo.startsWith("TYPE_ACTIVITY")) continue;
        if (m?.direction === "outbound" && String(m?.status || "").toLowerCase() === "failed") continue;
        let t = String(m?.body || "").replace(/Instance Source:.*/is, "").replace(/\s+/g, " ").trim();
        if (t && SEM_TEXTO.test(t)) t = "";
        if (t && ehComando(t)) continue;
        const quando = m?.dateAdded ? new Date(m.dateAdded).getTime() : 0;
        const doWorkflow = String(m?.source || "").toLowerCase() === "workflow" || (m?.direction === "outbound" && !!t && TXT_AUTO.some((x) => norm(t).includes(x)));
        const userNina = !!NINA_USER && String(m?.userId || "") === NINA_USER;
        // Mensagem da Nina: o id esta em nina_msg (o GHL grava com o userId do dono do contato, a Camila, e
        // por metadado ela e igual a Camila digitando no CRM). Para o que foi enviado antes de nina_msg existir
        // (18/12): saida pela API ate 60 s antes de assumida_em - a Nina grava assumida_em depois de conferir
        // a entrega (~12 s). Antes disso a propria mensagem dela contava como "a Camila assumiu" e a calava.
        const saidaApi = m?.direction === "outbound" && String(m?.source || "") === "api";
        const daNina = userNina || idsNina.has(String(m?.id || "")) || (saidaApi && !!t && txtNina.has(norm(t)))
          || (saidaApi && !!ninaEm && !!quando && quando <= ninaEm + 2000 && quando >= ninaEm - 60000)
          || (!S(m?.userId) && String(m?.source || "") === "api")
          || (ENVIO === "emp-enviar" && !!ninaEm && !!quando && Math.abs(quando - ninaEm) < 180000);
        const quem = m?.direction !== "outbound" ? "CLIENTE" : doWorkflow ? "AUTOMATICO" : daNina ? `${NOME_IA.toUpperCase()} (voce)` : `EQUIPE (${RESP_NOME})`;
        if (m?.direction !== "outbound") { ultCliente = Math.max(ultCliente, quando); if (t && ehTrafego(t)) frase = true; }
        // audio/arquivo da Camila chega sem texto e tambem e ela falando
        else if (quem.startsWith("EQUIPE")) ultHumano = Math.max(ultHumano, quando);
        else if (quem.endsWith("(voce)")) ultNina = Math.max(ultNina, quando);
        if (!t && idsAudio.has(String(m?.id || ""))) { const d = await transcricaoDe(String(m.id), String(anexoAudio(m))); if (d) t = `(AUDIO transcrito) ${d}`; }
        if (!t) t = tipo === "TYPE_CALL" ? "(LIGACAO registrada no CRM)" : "(arquivo/imagem/audio sem texto - o conteudo NAO chegou ate voce)";
        linhas.push(`[${dataBR(quando)} ${CANAL[tipo] || ""}] ${quem}: ${t.slice(0, 2200)}`);
      }
      return { historico: linhas.join("\n"), ultHumano, ultCliente, ultNina, frase };
    };

    const foraDoChat = async (contactId: string) => {
      const desde = Date.now() - CTX_DIAS * 86400000; const fora: string[] = [];
      const rotas: [string, string, (x: any) => string, (x: any) => any][] = [
        [`/contacts/${contactId}/notes`, "notes", (n) => `[${dataBR(n.dateAdded)}] NOTA: ${String(n.body || "").replace(/\s+/g, " ").slice(0, 300)}`, (n) => n.dateAdded],
        [`/contacts/${contactId}/tasks`, "tasks", (t) => `[${dataBR(t.dueDate)}] TAREFA ${t.completed ? "concluida" : "aberta"}: ${String(t.title || "").slice(0, 140)}`, (t) => t.dueDate],
      ];
      for (const [rota, chave, fmt, q] of rotas) {
        try { const rr = await ghl("GET", rota); if (!rr.ok) continue; const dd = await rr.json(); for (const it of (dd?.[chave] || []).slice(0, 8)) { const w = new Date(q(it) || 0).getTime(); if (w && w >= desde) fora.push(fmt(it)); } } catch { /* */ }
      }
      return fora;
    };

    const chamarIA = async (sistema: string, usuario: string) => {
      const ru = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", headers: { "x-api-key": KEY_IA!, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
        body: JSON.stringify({ model: MODELO, max_tokens: 2000, system: sistema, messages: [{ role: "user", content: usuario }] }) });
      const du = await ru.json().catch(() => ({} as any));
      if (!ru.ok) throw new Error(`IA ${ru.status}: ${JSON.stringify(du).slice(0, 200)}`);
      // o texto nem sempre e o primeiro bloco: junta todos os blocos de texto
      const raw = (du?.content || []).filter((x: any) => x?.type === "text").map((x: any) => String(x.text || "")).join("\n");
      const js = raw.match(/\{[\s\S]*\}/)?.[0];
      if (!js) throw new Error(`IA sem JSON (stop=${du?.stop_reason}, blocos=${(du?.content || []).map((x: any) => x?.type).join("/")}): ${raw.slice(0, 160)}`);
      return JSON.parse(js);
    };

    const regrasSistema = (canalTxt: string, fone: string | null, f: any, nivel: number, humanoNaConversa: boolean, toque: number) =>
      `Voce e a ${NOME_IA}, do atendimento da ${EMPRESA}. Esta conversa e no ${canalTxt}.\n`
      + `Agora sao ${spNow.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Se cumprimentar, use exatamente "${saudacao}".\n`
      + `${fone ? `Telefone do contato: ${fone}. Nao peca de novo.\n` : ""}`
      + `No historico: CLIENTE = o lead; ${NOME_IA.toUpperCase()} (voce) = suas mensagens; EQUIPE (${RESP_NOME}) = pessoa da empresa; AUTOMATICO = mensagem do sistema.\n`
      + `"(AUDIO transcrito)" e fala do cliente: responda ao conteudo. "(arquivo/imagem...)" o conteudo NAO chegou: nao adivinhe, peca o ponto principal por escrito.\n\n`
      + `FICHA JA APURADA (gravada no CRM): ${JSON.stringify(f)}\n`
      + `PERGUNTAS DO NIVEL 1: ${NIVEL1.join(", ")}. PERGUNTAS DO NIVEL 2: ${NIVEL2.join(", ")}. NIVEL ATUAL: ${nivel === 1 ? "1 (falta nivel 1)" : nivel === 2 ? `2 (nivel 1 completo; ${RESP_NOME} ainda nao entrou, pode perguntar o nivel 2)` : "3 (ficha completa)"}.\n`
      + `${humanoNaConversa ? `ATENCAO: ${RESP_NOME} ja falou nesta conversa. Quem conduz e ela. Acao "calar", salvo pergunta direta do cliente que ela deixou sem resposta ha muito tempo.\n` : ""}`
      + `${toque ? `ESTE E UM TOQUE DE RETOMADA (${toque} de ${TOQUES_MAX}): o cliente parou de responder. Uma mensagem curta, com angulo novo, uma pergunta so, sem cobrar e sem repetir a ultima mensagem. Se for o ultimo toque, deixe a porta aberta.\n` : ""}`
      + `\nEscolha UMA acao:\n`
      + `"calar" - ultima do cliente e so ok/obrigado/emoji/despedida, a equipe ja esta conduzindo, spam, ou responder seria repetir.\n`
      + `"responder" - ha pergunta a responder ou dado da ficha a levantar.\n`
      + `"passar_humano" - a ficha do nivel 1 E do nivel 2 esta completa (ou o cliente nao quer responder mais e o nivel 1 esta completo), o cliente pede preco/condicao/proposta com o nivel 1 respondido, pede para falar com alguem, reclama, ou a conversa da voltas. A mensagem diz que ${RESP_NOME} segue com ele para montar a condicao, SEM prazo, data ou hora.\n\n`
      + `REGRAS DURAS: nunca invente preco, prazo, frete, estoque ou condicao. Nunca diga quando a equipe vai responder. Nunca pergunte o que ja esta na ficha ou no historico. `
      + `Mensagem de WhatsApp: curta, portugues do Brasil com acento, sem markdown nem negrito; listas so com "•" quando forem as perguntas da ficha. Varie as palavras entre conversas: texto identico para muitos leads derruba o numero.\n\n`
      + `DEVOLVA APENAS JSON: {"acao":"calar|responder|passar_humano","mensagem":"texto ou vazio","ficha":{${CAMPOS.map((k) => `"${k}":"valor dito pelo cliente ou vazio"`).join(",")}},"resumo":"o que se apurou","falta":"o que a equipe precisa fazer","motivo":"uma frase","nota":"nota para o CRM ou vazio"}\n`
      + `Na "ficha" ponha SO o que o CLIENTE disse, com as palavras dele (ex.: "2 carretas por semana"). Nao deduza. "mercado" = "interno" ou "exportacao", so se ficar claro.\n\n`
      + `### MANUAIS\n${manual}`;

    // ================= VOLTA 1: responder quem escreveu =================
    const r = await ghl("GET", `/conversations/search?locationId=${LOC}&limit=40&sortBy=last_message_date&lastMessageDirection=inbound`);
    if (!r.ok) return j({ ok: false, http: r.status, erro: (await r.text()).slice(0, 300) });
    const convs = (await r.json())?.conversations || [];
    const agora = Date.now();
    const soConv = S(b.conversa_id);
    const feitos: any[] = []; let foiIA = 0;

    const tratar = async (c: any, toque = 0) => {
      const convId = String(c.id); const nome = S(c.fullName) || S(c.contactName) || ""; const contactId = String(c.contactId || "");
      const { data: est } = await sb.from("conversa_estado").select("*").eq("conversa_id", convId).maybeSingle();
      const ninaEm = est?.assumida_em ? new Date(est.assumida_em).getTime() : 0;
      const decididoEm = est?.decidido_em ? new Date(est.decidido_em).getTime() : 0;
      const ultEntrada = Number(c.lastMessageDate || 0);
      if (!soConv && est?.decisao === "processando" && decididoEm > agora - 4 * 60000) return { nome, decisao: "pular", motivo: "outra volta tratando" };
      if (!soConv && !toque && !b.reprocessar && decididoEm && decididoEm >= ultEntrada && est?.decisao !== "processando") return null;
      if (est?.humano_ate && new Date(est.humano_ate).getTime() > agora) return { nome, decisao: "calar", motivo: `humano assumiu: ${est.humano_motivo || ""}` };

      let ficha: any = null;
      try { const rc = await ghl("GET", `/contacts/${contactId}`); ficha = (await rc.json())?.contact || null; } catch { /* */ }
      const fone = S(c.phone) || S(ficha?.phone);
      const etiquetas = (ficha?.tags || []).map((t: any) => String(t).toLowerCase().trim());
      const estado = async (decisao: string, extra: any = {}) => { if (!previa) await sb.from("conversa_estado").upsert({ conversa_id: convId, contact_id: contactId, nome, fone, decidido_em: new Date().toISOString(), decisao, actualizado: new Date().toISOString(), ...extra }, { onConflict: "conversa_id" }); };
      const pausa = etiquetas.find((t: string) => TAGS_PAUSA.includes(t));
      if (pausa) { await estado("calar"); return { nome, decisao: "calar", motivo: `etiqueta ${pausa}` }; }
      const { data: hAb } = await sb.from("handoff").select("id,criado_em").eq("contact_id", contactId).is("resolvido_em", null).limit(1);
      if (hAb?.length) { await estado("calar"); return { nome, decisao: "calar", motivo: `passagem ${hAb[0].id} aberta com ${RESP_NOME}` }; }

      const canal = String(c.lastMessageType || ""); const social = canal === "TYPE_INSTAGRAM" || canal === "TYPE_FACEBOOK";
      if (!social && !fone) return { nome, decisao: "calar", motivo: "sem telefone" };
      const atr: any = { ...(ficha?.lastAttributionSource || {}), ...(ficha?.attributionSource || {}) };
      const pago = !!(atr.fbclid || atr.gclid || atr.utmSource || atr.adId || /\b(ad|ads|paid|cpc|cpm)\b/i.test(String(atr.medium || "")));
      const nascido = ficha?.dateAdded ? new Date(ficha.dateAdded).getTime() : 0;
      const leadNovo = !!nascido && agora - nascido <= LEAD_NOVO_DIAS * 86400000;
      const doTrafego = ehTrafego(c.lastMessageBody);
      const { data: fichaRow } = await sb.from("lead_ficha").select("ficha,nivel").eq("contact_id", contactId).maybeSingle();
      const jaDentro = !!fichaRow || !!ninaEm;
      let sinalCampanha = jaDentro || pago || doTrafego || (!SO_ANUNCIO && etiquetas.some((t: string) => TAGS_CAMP.includes(t)));
      if (!social && SO_CAMPANHA && !sinalCampanha && !TODOS && (SO_ANUNCIO || !leadNovo)) {
        // a frase pode nao ser a ULTIMA mensagem (o lead manda a frase e depois "bom dia"): so entao le o historico
        if (!(SO_ANUNCIO && leadNovo)) { await estado("calar"); return { nome, decisao: "calar", motivo: `fora de campanha - conversa de ${RESP_NOME}` }; }
      }

      const h = await lerHistorico(convId, ninaEm);
      if (!h.historico) return { nome, decisao: "calar", motivo: "sem historico" };
      if (h.frase) sinalCampanha = true;
      if (!social && SO_CAMPANHA && SO_ANUNCIO && !TODOS && !sinalCampanha) { await estado("calar"); return { nome, decisao: "calar", motivo: "nao veio do anuncio (sem a frase do Meta)" }; }
      if (!jaDentro && PIPES_FORA.length && contactId) {
        for (const pf of PIPES_FORA) {
          const rs = await ghl("GET", `/opportunities/search?location_id=${LOC}&contact_id=${contactId}&pipeline_id=${pf}&limit=5`).catch(() => null);
          const ds = rs ? await rs.json().catch(() => ({} as any)) : {};
          if ((ds?.opportunities || []).some((o: any) => o.status === "open")) { await estado("calar"); return { nome, decisao: "calar", motivo: "contato de outro funil (captacao/fornecedor)" }; }
        }
      }
      if (TODOS && !h.ultHumano) sinalCampanha = true;
      // contato novo so conta como lead se ninguem da equipe falou antes: na Mood a prospeccao ativa
      // cria contato novo todo dia e manda a primeira mensagem pela Camila - isso nao e lead do anuncio
      if (!social && SO_CAMPANHA && !sinalCampanha && h.ultHumano) { await estado("calar"); return { nome, decisao: "calar", motivo: `contato novo da prospeccao de ${RESP_NOME}, nao do anuncio` }; }
      if ((h.frase || pago || (!TODOS && leadNovo)) && !h.ultHumano && !etiquetas.includes("ads") && !previa) { try { await ghl("POST", `/contacts/${contactId}/tags`, { tags: ["ads"] }); } catch { /* */ } }
      // O HUMANO MANDA: pessoa da equipe falou depois de a Nina entrar (ou antes dela, em conversa recente)
      if (h.ultHumano && (!ninaEm || h.ultHumano > ninaEm - 60000)) {
        const ate = new Date(agora + HUMANO_DIAS * 86400000).toISOString();
        await estado("calar", { humano_ate: ate, humano_motivo: `${RESP_NOME} respondeu em ${dataBR(h.ultHumano)}` });
        if (!rascunho) await sb.from("handoff").update({ resolvido_em: new Date().toISOString(), resolvido_por: "humano respondeu" }).eq("contact_id", contactId).is("resolvido_em", null);
        return { nome, decisao: "calar", motivo: `${RESP_NOME} assumiu a conversa` };
      }
      const f = fichaRow?.ficha || {};
      const nivel = fichaCompleta(f, NIVEL1) ? (fichaCompleta(f, NIVEL2) ? 3 : 2) : 1;
      const minEspera = (agora - ultEntrada) / 60000;
      if (!toque && !soConv && nivel === 2 && minEspera < NIVEL2_MIN) return { nome, decisao: "esperar", motivo: `nivel 1 completo: dou ${NIVEL2_MIN} min para ${RESP_NOME} entrar (passaram ${Math.round(minEspera)})` };

      const origem = doTrafego || pago || h.frase ? "anuncio (Meta)" : "prospeccao / outra origem";
      const fora = contactId ? await foraDoChat(contactId) : [];
      const anuncio = (ficha?.customFields || []).map((x: any) => String(x?.value || "")).filter((v: string) => v.length > 40).slice(0, 2).join(" | ").slice(0, 500);
      const ctx = `\n\nFORA DO CHAT (ultimos ${CTX_DIAS} dias):\n${fora.length ? fora.join("\n") : "nada registrado (isso nao prova que ninguem falou com ele)"}`
        + `\nETIQUETAS: ${etiquetas.join(", ") || "nenhuma"}`
        + (doTrafego || pago || h.frase ? `\nLEAD DO ANUNCIO: chegou agora pela campanha. Siga o manual da campanha.`
          : `\nORIGEM: NAO veio do anuncio. Provavelmente respondeu a uma mensagem ou e-mail automatico da ${EMPRESA} (prospeccao). Veja no historico o que ele recebeu, agradeca o retorno e siga o manual "outras origens".`)
        + (anuncio ? `\nCADASTRO NO CRM (campos longos do contato): ${anuncio}` : "");

      if (!previa) await estado("processando");
      foiIA++;
      let dec: any;
      const abertura = !h.ultNina && ABERTURAS.length ? ABERTURAS[Math.floor(Math.random() * ABERTURAS.length)] : "";
      const variar = abertura ? `\n\nVARIACAO DESTA CONVERSA: abra na linha de "${abertura}" (com suas palavras) e reescreva as perguntas do nivel 1 com outra redacao, mantendo o sentido e a lista com "•". Nao copie o modelo do manual palavra por palavra.` : "";
      try { dec = await chamarIA(regrasSistema(CANAL[canal] || "WhatsApp", fone, f, nivel, false, toque), `Contato: ${nome || "sem nome"}\n\nCONVERSA:\n${h.historico}${ctx}${variar}\n\nDecida e devolva o JSON.`); }
      catch (e) { await estado("erro"); return { nome, decisao: "erro", motivo: String(e).slice(0, 300) }; }
      let acao = String(dec?.acao || "calar");
      const temFicha = CAMPOS.some((k) => S(dec?.ficha?.[k]));
      let crm: any = null;
      if (contactId && (temFicha || acao === "passar_humano" || (acao === "responder" && (sinalCampanha || (!SO_ANUNCIO && leadNovo))))) crm = await gravarFicha(contactId, convId, nome, fone, dec?.ficha || {}, acao === "passar_humano" ? "qualificado" : "lead", String(dec?.resumo || ""));
      if (!rascunho && S(dec?.nota) && contactId) await ghl("POST", `/contacts/${contactId}/notes`, { body: `[${NOME_IA}] ${dec.nota}`.slice(0, 2000) }).catch(() => null);
      const base = { nome, fone, nivel, toque: toque || undefined, motivo: String(dec?.motivo || "").slice(0, 200), ficha: crm?.ficha, opp: crm?.opp, opp_erro: crm?.opp_erro };
      if (acao === "calar" || !S(dec?.mensagem)) { await estado("calar"); return { ...base, decisao: "calar" }; }
      if (rascunho) { await estado("rascunho"); return { ...base, decisao: acao, rascunho: dec.mensagem, resumo: dec.resumo, falta: dec.falta }; }

      const env = await enviar(c, fone, String(dec.mensagem).trim());
      if (!env.ok) { await estado("erro_envio"); return { ...base, decisao: acao, enviado: false, motivo_envio: env.motivo }; }
      await estado(acao, { assumida_em: new Date().toISOString(), nivel, toques: toque ? toque : 0, ultimo_toque_em: toque ? new Date().toISOString() : est?.ultimo_toque_em || null });

      let passagem: any;
      if (acao === "passar_humano" && contactId) {
        const fx = crm?.ficha || f;
        const resumoTxt = `${S(dec.resumo) || ""}\nFicha: ${CAMPOS.map((k) => `${k}: ${fx[k] || "-"}`).join(" | ")}`.trim();
        const prazo = new Date(agora + PRAZO_H * 3600000).toISOString();
        let taskId: string | null = null;
        const rt = await ghl("POST", `/contacts/${contactId}/tasks`, { title: `Lead ${EMPRESA}: montar condicao - ${nome || fone}`.slice(0, 120), body: `${resumoTxt}\n\nFalta: ${S(dec.falta) || "-"}`.slice(0, 3000), dueDate: prazo, completed: false, ...(RESP_ID ? { assignedTo: RESP_ID } : {}) });
        if (rt.ok) taskId = (await rt.json().catch(() => ({} as any)))?.task?.id || null;
        await ghl("POST", `/contacts/${contactId}/notes`, { body: `[${NOME_IA}] PASSAGEM PARA ${RESP_NOME.toUpperCase()}\n${resumoTxt}`.slice(0, 2000) }).catch(() => null);
        const { data: hd } = await sb.from("handoff").insert({ conversa_id: convId, contact_id: contactId, nome, fone, gatilho: S(dec.motivo)?.slice(0, 60) || "qualificado", resumo: resumoTxt, falta: S(dec.falta), prometido_ate: prazo, responsavel_id: RESP_ID || null, ghl_task_id: taskId }).select("id").maybeSingle();
        await sb.from("conversa_estado").update({ humano_ate: new Date(agora + HUMANO_DIAS * 86400000).toISOString(), humano_motivo: `passado para ${RESP_NOME}` }).eq("conversa_id", convId);
        // O aviso diz O QUE e o contato. So e "lead qualificado" quem respondeu o nivel 1; o resto (fornecedor,
        // "fala com o comprador fulano", quem pediu atendente) vai com o motivo, sem a lista de campos vazios.
        const qualificado = fichaCompleta(fx, NIVEL1);
        const preenchidos = CAMPOS.filter((k) => S(fx[k])).map((k) => `${k}: ${fx[k]}`);
        const SO_QUALIF = S(P.aviso_so_qualificado) === "sim";
        const cab = qualificado ? `LEAD QUALIFICADO para ${RESP_NOME} (${EMPRESA})` : `Contato passado para ${RESP_NOME} (${EMPRESA}) - NAO e lead qualificado`;
        const corpoAviso = `${cab}\nOrigem: ${origem}\n\n${nome || "Contato"}${fone ? " - " + fone : ""}\n`
          + (qualificado ? preenchidos.join("\n") : `Motivo: ${S(dec.motivo) || "-"}${preenchidos.length ? "\nLevantado: " + preenchidos.join(" | ") : ""}`)
          + `\n\n${S(dec.resumo) || ""}${S(dec.falta) ? "\nProximo passo: " + dec.falta : ""}\n\nA tarefa ja esta no CRM, com ${RESP_NOME}.`;
        if (FONES_AVISO.length && (qualificado || !SO_QUALIF)) await avisarEquipe(corpoAviso.slice(0, 1500));
        passagem = { id: hd?.id, tarefa: taskId };
      }
      return { ...base, decisao: acao, enviado: true, texto: dec.mensagem, passagem };
    };

    const alvos = convs.filter((c: any) => {
      if (soConv) return String(c.id) === soConv;
      const q = Number(c.lastMessageDate || 0); if (!q) return false;
      const min = (agora - q) / 60000;
      const espera = ehTrafego(c.lastMessageBody) ? 0 : MIN_NOVO;
      return min >= espera && min <= MAXH * 60 && String(c.lastMessageType) !== "TYPE_EMAIL";
    });
    for (const c of alvos) {
      if (foiIA >= LIMITE) break;
      const out = await tratar(c);
      if (out) feitos.push(out);
    }

    // ================= VOLTA 2: retomada de quem parou de responder a Nina =================
    const toques: any[] = [];
    if (TOQUES_MAX > 0 && podeTocar && !soConv && foiIA < LIMITE) {
      const { data: candidatos } = await sb.from("conversa_estado").select("conversa_id,assumida_em,toques,humano_ate,decisao")
        .in("decisao", ["responder"]).lt("toques", TOQUES_MAX)
        .lt("assumida_em", new Date(agora - TOQUE_MIN * 60000).toISOString())
        .gt("assumida_em", new Date(agora - TOQUE_JANELA_H * 3600000).toISOString()).limit(10);
      for (const e of candidatos || []) {
        if (foiIA >= LIMITE) break;
        if (e.humano_ate && new Date(e.humano_ate).getTime() > agora) continue;
        const rc = await ghl("GET", `/conversations/${e.conversa_id}`, undefined, "2021-04-15");
        const dc = await rc.json().catch(() => ({} as any));
        const c = dc?.conversation || dc;
        if (!c?.id || !c?.contactId) continue;
        // so toca se a ULTIMA fala e da Nina (o cliente nao respondeu depois) e nenhuma pessoa entrou
        const h = await lerHistorico(String(c.id), new Date(e.assumida_em).getTime());
        if (!h.ultNina || h.ultCliente > h.ultNina || h.ultHumano) continue;
        // a janela de 24 h do WhatsApp conta da ultima mensagem DO CLIENTE: fechada, o toque nao sai
        if (!h.ultCliente || agora - h.ultCliente > TOQUE_JANELA_H * 3600000) continue;
        const out = await tratar({ ...c, contactId: c.contactId, lastMessageType: c.lastMessageType || c.type, lastMessageDate: h.ultCliente }, Number(e.toques || 0) + 1);
        if (out) toques.push(out);
      }
    }

    const cont = (k: string) => feitos.filter((x) => x.decisao === k).length;
    return j({ ok: true, gaveta: gav, modo: rascunho ? "rascunho" : "a agir", espera: { novo_min: MIN_NOVO, trafego_min: 0, nivel2_min: NIVEL2_MIN, humano_min: MIN_HUMANO },
      candidatas: alvos.length, foram_a_ia: foiIA, responder: cont("responder"), passar_humano: cont("passar_humano"), calar: cont("calar"), resultado: feitos, toques });
  } catch (e) { return j({ ok: false, erro: String(e) }, 500); }
});
