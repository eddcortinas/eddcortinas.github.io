/* Servidor da barbearia Eu e a Patroa (Cloudflare Worker + banco D1).
   - /api/publico/*: página do cliente. Só devolve serviços e horários livres, nunca dados de outros clientes.
   - o resto de /api/*: só com login. A sessão fica num cookie que o JavaScript da página não lê.
   Todos entram com o Google e o servidor confere a assinatura; o app não guarda senha de ninguém.
   Na equipe, um convite liga a conta do Google à pessoa. */
import {
  agora, dataValida, somarDias, totais, listaServicos, livres, depoisDeFechar, turno, motivoFora, jaPassou, ocupa, lerTelefone,
  retrato, GRUPOS, SEMANA, PAGAMENTOS, STATUS,
} from "./comum.js";

const SESSAO_DIAS = 30, CONVITE_DIAS = 7, DIAS_PUBLICO = 30;
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sorteio = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (t) => hex(await crypto.subtle.digest("SHA-256", enc.encode(t)));

class Erro extends Error {
  constructor(codigo, texto) { super(texto); this.codigo = codigo; }
}
const falha = (codigo, texto) => { throw new Erro(codigo, texto); };
const texto = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const inteiro = (v, de, ate) => (Number.isInteger(v) && v >= de && v <= ate ? v : null);

/* ---------- Login ---------- */
const biscoito = (valor, segundos, nome = "sessao") => `${nome}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${segundos}`;
const lerBiscoito = (req, nome = "sessao") => (new RegExp(`(?:^|;\\s*)${nome}=([0-9a-f]+)`).exec(req.headers.get("Cookie") || "") || [])[1];

async function abrirSessao(db, usuario) {
  const token = sorteio(32), t = Date.now();
  await db.batch([
    db.prepare("DELETE FROM sessoes WHERE ate < ?").bind(t),
    db.prepare("INSERT INTO sessoes VALUES (?,?,?)").bind(await sha(token), usuario, t + SESSAO_DIAS * 864e5),
  ]);
  return { "Set-Cookie": biscoito(token, SESSAO_DIAS * 86400) };
}
async function quemE(req, db) {
  const token = lerBiscoito(req);
  if (!token) return null;
  return db.prepare("SELECT u.id, u.nome, u.dono FROM sessoes s JOIN usuarios u ON u.id = s.usuario WHERE s.token = ? AND s.ate > ?")
    .bind(await sha(token), Date.now()).first();
}
/* ---------- Entrar com o Google ----------
   A pessoa vai ao Google e volta com um passe assinado (id_token). "ida" é um código sorteado que só o aparelho dela
   tem: um passe pedido em outro aparelho não serve. */
const deB64 = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
let chavesGoogle = { ate: 0, lista: [] };
async function chaveGoogle(env, kid) {
  const achar = () => chavesGoogle.lista.find((k) => k.kid === kid);
  if (!achar() || chavesGoogle.ate < Date.now()) {
    const r = await fetch(env.GOOGLE_CHAVES);
    if (!r.ok) falha(503, "O Google não respondeu. Tente de novo.");
    chavesGoogle = { ate: Date.now() + 36e5, lista: (await r.json()).keys };
  }
  return achar();
}
async function conferirGoogle(env, passe, ida) {
  const recusar = () => falha(400, "Não deu para entrar com o Google. Tente de novo.");
  if (!env.GOOGLE_ID) recusar();
  const partes = String(passe || "").split(".");
  let cab, eu;
  try { [cab, eu] = partes.slice(0, 2).map((p) => JSON.parse(new TextDecoder().decode(deB64(p)))); } catch { recusar(); }
  if (partes.length !== 3 || !cab || !eu || cab.alg !== "RS256" || !ida) recusar();
  const jwk = await chaveGoogle(env, cab.kid);
  if (!jwk) recusar();
  const chave = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  let assinado = false;
  try { assinado = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", chave, deB64(partes[2]), enc.encode(`${partes[0]}.${partes[1]}`)); } catch { recusar(); }
  if (!assinado || !["https://accounts.google.com", "accounts.google.com"].includes(eu.iss) || eu.aud !== env.GOOGLE_ID
    || !(eu.exp * 1000 > Date.now()) || eu.nonce !== await sha(ida) || !eu.sub || !eu.email || eu.email_verified !== true) recusar();
  return { id: String(eu.sub), nome: texto(eu.name || eu.email.split("@")[0], 60), email: texto(eu.email, 120) };
}
async function irAoGoogle(env, volta) {
  if (!env.GOOGLE_ID) falha(503, "O login com o Google ainda não foi ligado.");
  const ida = sorteio(32), para = new URLSearchParams({
    client_id: env.GOOGLE_ID, redirect_uri: volta, response_type: "id_token", scope: "openid email profile",
    nonce: await sha(ida), prompt: "select_account", hl: "pt-BR",
  });
  return [{}, { Location: `https://accounts.google.com/o/oauth2/v2/auth?${para}`, "Set-Cookie": biscoito(ida, 600, "ida") }, 302];
}
async function contaCliente(req, db) {
  const token = lerBiscoito(req, "cliente");
  if (!token) return null;
  return db.prepare("SELECT c.id, c.nome, c.email, c.tel FROM sessoes_cliente s JOIN contas c ON c.id = s.conta WHERE s.token = ? AND s.ate > ?")
    .bind(await sha(token), Date.now()).first();
}
// Limite de tentativas: no máximo "max" em "minutos" para cada chave
async function limitar(db, chave, max, minutos, aviso) {
  const t = Date.now(), desde = t - minutos * 6e4;
  const [, , r] = await db.batch([
    db.prepare("DELETE FROM tentativas WHERE em < ?").bind(t - 864e5),
    db.prepare("INSERT INTO tentativas VALUES (?,?)").bind(chave, t),
    db.prepare("SELECT COUNT(*) n FROM tentativas WHERE chave = ? AND em > ?").bind(chave, desde),
  ]);
  if (r.results[0].n > max) falha(429, aviso);
}

/* ---------- Leitura do banco ---------- */
const abrirProf = (p) => ({ ...p, horario: JSON.parse(p.horario) });
const abrir = (a) => ({ ...a, itens: JSON.parse(a.itens), conhecido: a.conhecido ? JSON.parse(a.conhecido) : null });
const lerProfs = async (db) => (await db.prepare("SELECT * FROM profissionais ORDER BY ordem").all()).results.map(abrirProf);
const lerConfig = async (db) => Object.fromEntries((await db.prepare("SELECT * FROM config").all()).results.map((c) => [c.chave, c.valor]));
const lerServicos = async (db) => (await db.prepare("SELECT id, grupo, nome, min, preco FROM servicos WHERE ativo = 1 ORDER BY ordem").all()).results;
const CAMPOS = "a.*, c.tel AS tel, g.email AS conta_email FROM atendimentos a LEFT JOIN clientes c ON c.id = a.cliente LEFT JOIN contas g ON g.id = a.conta";
async function umAtendimento(db, id) {
  const a = await db.prepare(`SELECT ${CAMPOS} WHERE a.id = ?`).bind(String(id || "")).first();
  return a ? abrir(a) : falha(404, "Esse registro não existe mais. Atualize a tela.");
}
const ocupados = async (db, de, ate, fora = "") => (await db.prepare(
  "SELECT id, tipo, status, prof, data, inicio, fim FROM atendimentos WHERE data BETWEEN ? AND ? AND tipo <> 'orcamento' AND id <> ?",
).bind(de, ate, fora).all()).results.filter(ocupa);

async function proximoNumero(db) {
  const d = agora().data, base = `ORC ${d.slice(5, 7)}/${d.slice(2, 4)}-`;
  const r = await db.prepare("INSERT INTO numeros VALUES (?,1) ON CONFLICT(base) DO UPDATE SET ultimo = ultimo + 1 RETURNING ultimo").bind(base).first();
  return base + String(r.ultimo).padStart(3, "0");
}

/* ---------- Clientes ---------- */
async function acharCliente(db, { id = "", nome, tel }, daEquipe) {
  if (daEquipe && id) {
    const c = await db.prepare("SELECT * FROM clientes WHERE id = ?").bind(id).first();
    if (c && c.nome.toLowerCase() === nome.toLowerCase()) {
      if (tel && tel !== c.tel) {
        const outro = await db.prepare("SELECT nome FROM clientes WHERE tel = ? AND id <> ?").bind(tel, id).first();
        if (outro) falha(409, `Esse WhatsApp já é de ${outro.nome}.`);
        await db.prepare("UPDATE clientes SET tel = ? WHERE id = ?").bind(tel, id).run();
      }
      return id;
    }
  }
  if (tel) {
    await db.prepare("INSERT INTO clientes (id,nome,tel,criado) VALUES (?,?,?,?) ON CONFLICT(tel) DO NOTHING").bind(sorteio(8), nome, tel, Date.now()).run();
    return (await db.prepare("SELECT id FROM clientes WHERE tel = ?").bind(tel).first()).id;
  }
  const mesmo = await db.prepare("SELECT id FROM clientes WHERE tel IS NULL AND nome = ? COLLATE NOCASE").bind(nome).first();
  if (mesmo) return mesmo.id;
  const novo = sorteio(8);
  await db.prepare("INSERT INTO clientes (id,nome,tel,criado) VALUES (?,?,NULL,?)").bind(novo, nome, Date.now()).run();
  return novo;
}

/* ---------- Atendimentos ---------- */
const SEM_VAGA = "Esse horário acabou de ser ocupado. Escolha outro.";
async function comChoque(fn, aviso = SEM_VAGA) {
  try { return await fn(); } catch (e) {
    if (/choque de horario/.test(String(e && e.message) + String(e && e.cause && e.cause.message))) falha(409, aviso);
    throw e;
  }
}
// "Tanto faz": primeiro quem tem menos atendimentos no dia
function candidatos(profs, escolhido, dia, ocup) {
  if (escolhido) return profs.filter((p) => p.id === escolhido);
  const qtd = (p) => ocup.filter((o) => o.prof === p.id && o.data === dia && o.tipo === "horario").length;
  return profs.slice().sort((a, b) => qtd(a) - qtd(b));
}
const COLUNAS = ["id", "numero", "tipo", "cliente", "cliente_nome", "prof", "data", "inicio", "fim", "status", "itens", "desconto",
  "desconto_tipo", "total", "pagamento", "obs", "origem", "conta", "conhecido", "criado", "mudado"];
const inserir = (db, a) => db.prepare(`INSERT INTO atendimentos (${COLUNAS.join(",")}) VALUES (${COLUNAS.map(() => "?").join(",")})`)
  .bind(...COLUNAS.map((c) => a[c] ?? null));

/* Grava um horário tentando cada profissional possível. O gatilho do banco é quem dá a palavra final. */
async function marcar(db, a, escolhido, { velho = null, extra = false } = {}) {
  const profs = await lerProfs(db), ocup = await ocupados(db, a.data, a.data, a.id);
  // Fora do horário e "Tanto faz": só quem trabalha naquele dia
  const lista = candidatos(profs, escolhido, a.data, ocup).filter((p) => !extra || escolhido || turno(p, a.data));
  if (!lista.length) falha(400, extra ? "Escolha quem vai atender nesse dia." : "Escolha o profissional.");
  let motivo = "";
  for (const p of lista) {
    // Só mudou o tempo ou os itens de um atendimento que já estava ali: pode passar do almoço ou do fechamento
    const mesmo = velho && velho.tipo === "horario" && velho.prof === p.id && velho.data === a.data && velho.inicio === a.inicio;
    // "extra": a equipe escolheu atender fora do horário; continua valendo não marcar no passado nem em cima de outro
    const fora = mesmo ? "" : extra ? jaPassou(a.data, a.inicio) : motivoFora(p, a.data, a.inicio, a.fim);
    if (fora) { motivo = motivo || fora; continue; }
    if (ocup.some((o) => o.prof === p.id && o.inicio < a.fim && a.inicio < o.fim)) {
      motivo = mesmo ? "Com esse tempo, o atendimento entra no próximo horário marcado. Diminua o tempo ou escolha outro horário." : SEM_VAGA;
      continue;
    }
    const pronto = { ...a, prof: p.id };
    if (!velho || velho.tipo === "orcamento" || !velho.conhecido) pronto.conhecido = JSON.stringify(retrato({ ...pronto, itens: JSON.parse(a.itens) }));
    try {
      await comChoque(() => gravar(db, pronto, velho));
      return pronto;
    } catch (e) {
      if (e.codigo !== 409 || e.versao) throw e;
      motivo = e.message;
    }
  }
  return falha(409, motivo || SEM_VAGA);
}
async function gravar(db, a, velho) {
  if (!velho) return inserir(db, a).run();
  const cols = COLUNAS.filter((c) => !["id", "criado", "origem", "numero", "conta"].includes(c));
  const r = await db.prepare(`UPDATE atendimentos SET ${cols.map((c) => `${c} = ?`).join(", ")}, versao = versao + 1 WHERE id = ? AND versao = ?`)
    .bind(...cols.map((c) => a[c] ?? null), velho.id, velho.versao).run();
  if (!r.meta.changes) mudouAntes();
  return r;
}
function mudouAntes() {
  const e = new Erro(409, "Outra pessoa mudou este registro agora há pouco. Abra de novo para ver como ficou.");
  e.versao = true;
  throw e;
}

function lerItens(lista) {
  if (!Array.isArray(lista) || !lista.length) falha(400, "Escolha pelo menos um serviço.");
  if (lista.length > 20) falha(400, "São serviços demais para um atendimento.");
  return lista.map((i) => {
    const nome = texto(i.nome, 60), min = inteiro(i.min, 5, 480), q = inteiro(i.q, 1, 20);
    if (!nome) falha(400, "Um dos serviços está sem nome.");
    if (!min) falha(400, `Coloque o tempo de ${nome}: de 5 a 480 minutos.`);
    if (!q) falha(400, `Confira a quantidade de ${nome}.`);
    const preco = i.preco == null ? null : inteiro(i.preco, 0, 1e7);
    if (i.preco != null && preco == null) falha(400, `Confira o preço de ${nome}.`);
    return { id: texto(i.id, 40), nome, min, preco, q };
  });
}

async function salvarAtendimento(db, d) {
  const velho = d.id ? await umAtendimento(db, d.id) : null;
  if (velho && velho.tipo === "bloqueio") falha(400, "Isto é um bloqueio, não um atendimento.");
  if (velho && velho.versao !== d.versao) mudouAntes();
  if (velho && (velho.status === "cancelado" || velho.status === "faltou")) falha(400, "Reabra o horário antes de editar.");
  const itens = lerItens(d.itens);
  const tipoDesc = d.desconto_tipo === "R$" ? "R$" : "%";
  const desconto = Number(d.desconto) || 0;
  if (desconto < 0 || (tipoDesc === "%" ? desconto > 100 : !Number.isInteger(desconto))) falha(400, "Confira o desconto.");
  const nome = texto(d.cliente && d.cliente.nome, 60);
  if (!nome) falha(400, "Escreva o nome do cliente.");
  const telDigitado = texto(d.cliente.tel, 30), tel = telDigitado ? lerTelefone(telDigitado) : null;
  if (telDigitado && !tel) falha(400, "O WhatsApp precisa ter o DDD e o número.");
  const t = totais(itens, desconto, tipoDesc);
  if (t.min > 720) falha(400, "O tempo total passa de 12 horas.");
  const horario = d.tipo === "horario";
  if (!horario && velho && velho.tipo === "horario") falha(400, "Este cliente já tem horário marcado. Escolha o dia e a hora.");
  const inicio = horario ? inteiro(d.inicio, 0, 1439) : null;
  if (horario && (!dataValida(d.data) || inicio == null)) falha(400, "Escolha o dia e o horário.");
  if (horario && inicio + t.min > 1440) falha(400, "O atendimento passa da meia-noite. Escolha um horário mais cedo.");
  const extra = horario && d.extra === true;

  const agoraMs = Date.now();
  const a = {
    id: velho ? velho.id : sorteio(8), numero: velho ? velho.numero : null, tipo: horario ? "horario" : "orcamento",
    cliente: await acharCliente(db, { id: texto(d.cliente.id, 40), nome, tel }, true), cliente_nome: nome,
    prof: "", data: horario ? d.data : velho ? velho.data : agora().data, inicio, fim: horario ? inicio + t.min : null,
    status: horario ? (velho && velho.tipo === "horario" ? velho.status : "pendente") : "aberto",
    itens: JSON.stringify(itens), desconto, desconto_tipo: tipoDesc, total: t.total,
    pagamento: PAGAMENTOS.includes(d.pagamento) ? d.pagamento : "", obs: texto(d.obs, 300), origem: "interno",
    conhecido: velho && velho.conhecido ? JSON.stringify(velho.conhecido) : null,
    criado: agoraMs, mudado: agoraMs,
  };
  if (!velho) a.numero = await proximoNumero(db);
  if (horario) await marcar(db, a, texto(d.prof, 40), { velho, extra });
  else { a.prof = texto(d.prof, 40); await gravar(db, a, velho); }
  // Mudou de dia ou de hora: o lembrete antigo não vale mais
  if (velho && (velho.data !== a.data || velho.inicio !== a.inicio)) await db.prepare("UPDATE atendimentos SET lembrado = NULL WHERE id = ?").bind(a.id).run();
  return umAtendimento(db, a.id);
}

const DE_PARA = {
  pendente: ["confirmado", "atendido", "faltou", "cancelado"], confirmado: ["atendido", "faltou", "cancelado"],
  atendido: ["confirmado"], faltou: ["confirmado"], cancelado: ["confirmado"],
};
async function mudarStatus(db, d) {
  const a = await umAtendimento(db, d.id);
  if (a.tipo !== "horario") falha(400, "Isto não é um horário marcado.");
  if (a.versao !== d.versao) mudouAntes();
  if (!(DE_PARA[a.status] || []).includes(d.status)) falha(400, `Não dá para mudar de "${STATUS[a.status]}" para "${STATUS[d.status] || d.status}".`);
  if ((d.status === "atendido" || d.status === "faltou") && a.data > agora().data) falha(400, "Esse atendimento ainda não aconteceu.");
  // A comissão fica guardada no dia do atendimento: mudar a porcentagem depois não altera os antigos
  const r = await comChoque(() => db.prepare(`UPDATE atendimentos SET status = ?, versao = versao + 1, mudado = ?,
      comissao = CASE WHEN ? = 'atendido' THEN (SELECT comissao FROM profissionais WHERE id = prof) ELSE NULL END
      WHERE id = ? AND versao = ?`).bind(d.status, Date.now(), d.status, a.id, d.versao).run(),
  "Esse horário já foi ocupado por outro cliente. Marque um novo horário.");
  if (!r.meta.changes) mudouAntes();
  return umAtendimento(db, a.id);
}

async function bloquear(db, d) {
  const inicio = inteiro(d.inicio, 0, 1439), fim = inteiro(d.fim, 1, 1440), t = Date.now();
  if (!dataValida(d.data) || inicio == null || fim == null) falha(400, "Confira o dia e as horas do bloqueio.");
  if (fim <= inicio) falha(400, "O fim precisa ser depois do começo.");
  if (d.data < agora().data) falha(400, "Esse dia já passou.");
  const profs = (await lerProfs(db)).filter((p) => !d.prof || p.id === d.prof);
  if (!profs.length) falha(400, "Escolha o profissional.");
  await comChoque(() => db.batch(profs.map((p) => inserir(db, {
    id: sorteio(8), tipo: "bloqueio", cliente_nome: "", prof: p.id, data: d.data, inicio, fim, status: "bloqueado", itens: "[]",
    desconto: 0, desconto_tipo: "%", total: 0, pagamento: "", obs: texto(d.motivo, 60), origem: "interno", criado: t, mudado: t,
  }))), "Já há algo marcado nesse intervalo. Remarque ou cancele antes de bloquear.");
}

/* ---------- Ajustes ---------- */
// Confere o horário de cada dia da semana; dia que não veio fica fechado
function lerHorario(h, nome) {
  const pronto = {};
  for (let d = 0; d < 7; d++) {
    const x = h && h[d];
    if (!x) continue;
    const abre = inteiro(x.abre, 0, 1439), fecha = inteiro(x.fecha, 1, 1439), onde = `${nome}, ${SEMANA[d]}`;
    if (abre == null || fecha == null || fecha <= abre) falha(400, `Confira o horário (${onde}): o fim precisa ser depois do começo.`);
    const semAlmoco = x.almoco_de == null && x.almoco_ate == null;
    const de = semAlmoco ? null : inteiro(x.almoco_de, 0, 1439), ate = semAlmoco ? null : inteiro(x.almoco_ate, 0, 1439);
    if (!semAlmoco && (de == null || ate == null || ate <= de)) falha(400, `Confira o almoço (${onde}): preencha o começo e o fim, ou desligue a pausa.`);
    pronto[d] = { abre, fecha, almoco_de: de, almoco_ate: ate };
  }
  return pronto;
}
async function salvarAjustes(db, d) {
  const nome = texto(d.nome, 50), intervalo = inteiro(d.intervalo, 5, 120);
  if (!nome) falha(400, "Escreva o nome da barbearia.");
  if (!intervalo) falha(400, "O intervalo entre os horários vai de 5 a 120 minutos.");
  const whats = texto(d.whatsapp, 30), tel = whats ? lerTelefone(whats) : "";
  if (whats && !tel) falha(400, "O WhatsApp da barbearia precisa ter o DDD e o número.");
  const atuais = await lerProfs(db), cmds = [];
  const cfg = (k, v) => cmds.push(db.prepare("INSERT INTO config VALUES (?,?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").bind(k, v));
  cfg("nome", nome); cfg("whatsapp", tel); cfg("intervalo", String(intervalo));
  for (const p of atuais) {
    const n = (d.profs || []).find((x) => x.id === p.id);
    if (!n) continue;
    const pn = texto(n.nome, 30), com = n.comissao == null ? null : Number(n.comissao);
    if (!pn) falha(400, "Escreva o nome de cada profissional.");
    if (com != null && !(com >= 0 && com <= 100)) falha(400, `A comissão de ${pn} vai de 0 a 100%.`);
    cmds.push(db.prepare("UPDATE profissionais SET nome=?, horario=?, comissao=? WHERE id=?")
      .bind(pn, JSON.stringify(lerHorario(n.horario, pn)), com, p.id));
    // Atendidos de quando a comissão ainda estava "a definir" passam a usar a primeira que for definida
    if (p.comissao == null && com != null) cmds.push(db.prepare("UPDATE atendimentos SET comissao=? WHERE prof=? AND status='atendido' AND comissao IS NULL").bind(com, p.id));
  }
  if (!Array.isArray(d.servicos) || !d.servicos.length || d.servicos.length > 80) falha(400, "Deixe pelo menos um serviço.");
  const ids = new Set();
  // Serviço tirado da lista fica guardado como inativo; os atendimentos antigos têm a própria cópia
  cmds.push(db.prepare("UPDATE servicos SET ativo = 0"));
  d.servicos.forEach((s, i) => {
    const sn = texto(s.nome, 60), min = inteiro(s.min, 5, 480), id = texto(s.id, 40) || sorteio(6);
    const preco = s.preco == null ? null : inteiro(s.preco, 0, 1e7);
    if (!sn) falha(400, "Um dos serviços está sem nome.");
    if (!min) falha(400, `O tempo de ${sn} vai de 5 a 480 minutos.`);
    if (s.preco != null && preco == null) falha(400, `Confira o preço de ${sn}.`);
    if (!GRUPOS.includes(s.grupo) || ids.has(id)) falha(400, `Confira o serviço ${sn}.`);
    ids.add(id);
    cmds.push(db.prepare(`INSERT INTO servicos (id,grupo,nome,min,preco,ordem,ativo) VALUES (?,?,?,?,?,?,1)
      ON CONFLICT(id) DO UPDATE SET grupo=excluded.grupo, nome=excluded.nome, min=excluded.min, preco=excluded.preco, ordem=excluded.ordem, ativo=1`)
      .bind(id, s.grupo, sn, min, preco, i + 1));
  });
  await db.batch(cmds);
}

/* ---------- Página do cliente ---------- */
async function publico(rota, req, url, d, env) {
  const db = env.BANCO, ip = req.headers.get("CF-Connecting-IP") || "";
  if (rota === "GET /api/publico/google") return irAoGoogle(env, `${url.origin}/agendar`);
  if (rota === "POST /api/publico/google") {
    await limitar(db, `google:${ip}`, 30, 15, "Muitas tentativas. Espere 15 minutos.");
    const c = await conferirGoogle(env, d.passe, lerBiscoito(req, "ida")), token = sorteio(32), t = Date.now();
    await db.batch([
      db.prepare("INSERT INTO contas (id,nome,email,criado) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, email=excluded.email").bind(c.id, c.nome, c.email, t),
      db.prepare("DELETE FROM sessoes_cliente WHERE ate < ?").bind(t),
      db.prepare("INSERT INTO sessoes_cliente VALUES (?,?,?)").bind(await sha(token), c.id, t + SESSAO_DIAS * 864e5),
    ]);
    return [{}, { "Set-Cookie": biscoito(token, SESSAO_DIAS * 86400, "cliente") }];
  }
  if (rota === "POST /api/publico/sair") {
    const t = lerBiscoito(req, "cliente");
    if (t) await db.prepare("DELETE FROM sessoes_cliente WHERE token = ?").bind(await sha(t)).run();
    return [{}, { "Set-Cookie": biscoito("", 0, "cliente") }];
  }
  const conta = await contaCliente(req, db);
  const [cfg, profs, servicos] = await Promise.all([lerConfig(db), lerProfs(db), lerServicos(db)]);
  const hoje = agora().data, ultimo = somarDias(hoje, DIAS_PUBLICO);
  if (rota === "GET /api/publico/dados") {
    return [{
      nome: cfg.nome, whatsapp: cfg.whatsapp || "", servicos, profs: profs.map((p) => ({ id: p.id, nome: p.nome })), hoje, ultimo,
      conta: conta && { nome: conta.nome, email: conta.email, tel: conta.tel || "" },
    }];
  }
  const pegar = (ids) => {
    const lista = [...new Set(ids)].map((id) => servicos.find((s) => s.id === id));
    if (!lista.length || lista.length > 8 || lista.some((s) => !s)) falha(400, "Escolha o serviço.");
    return lista.map((s) => ({ id: s.id, nome: s.nome, min: s.min, preco: s.preco, q: 1 }));
  };
  const intervalo = Number(cfg.intervalo) || 30;
  if (rota === "GET /api/publico/livres") {
    // Só as horas livres de cada dia; nada sobre quem está nos outros horários
    const min = totais(pegar((url.searchParams.get("servicos") || "").split(","))).min;
    const prof = url.searchParams.get("prof") || "";
    const quem = profs.filter((p) => !prof || p.id === prof), ocup = await ocupados(db, hoje, ultimo), now = agora();
    const dias = {};
    for (let dia = hoje; dia <= ultimo; dia = somarDias(dia, 1)) {
      dias[dia] = [...new Set(quem.flatMap((p) => livres(p, dia, min, ocup, { intervalo, now })))].sort((a, b) => a - b);
    }
    return [{ min, dias }];
  }
  if (rota === "POST /api/publico/marcar") {
    if (!conta) falha(403, "Entre com o Google para confirmar o horário.");
    const itens = pegar(Array.isArray(d.servicos) ? d.servicos : []), t = totais(itens);
    const nome = texto(d.nome, 60), tel = lerTelefone(d.tel), inicio = inteiro(d.inicio, 0, 1439);
    if (nome.length < 2) falha(400, "Escreva o seu nome.");
    if (!tel) falha(400, "O WhatsApp precisa ter o DDD e o número.");
    if (!dataValida(d.data) || d.data < hoje || d.data > ultimo || inicio == null) falha(400, "Escolha o dia e o horário.");
    if (d.prof && !profs.some((p) => p.id === d.prof)) falha(400, "Escolha o profissional.");
    await limitar(db, `marcar:${ip}`, 15, 60, "Foram muitos pedidos seguidos. Tente de novo daqui a pouco.");
    await limitar(db, `conta:${conta.id}`, 10, 1440, "Foram muitos pedidos hoje. Para marcar outro horário, fale com a barbearia.");
    const abertos = await db.prepare(`SELECT COUNT(*) n FROM atendimentos a JOIN clientes c ON c.id = a.cliente
      WHERE (c.tel = ? OR a.conta = ?) AND a.tipo = 'horario' AND a.origem = 'link' AND a.status IN ('pendente','confirmado') AND a.data >= ?`).bind(tel, conta.id, hoje).first();
    if (abertos.n >= 4) falha(429, "Você já tem 4 horários marcados. Para marcar outro, fale com a barbearia.");
    const livre = profs.filter((p) => !d.prof || p.id === d.prof);
    const ocup = await ocupados(db, d.data, d.data);
    if (!livre.some((p) => livres(p, d.data, t.min, ocup, { intervalo }).includes(inicio))) falha(409, SEM_VAGA);
    const ms = Date.now();
    const a = await marcar(db, {
      id: sorteio(8), numero: await proximoNumero(db), tipo: "horario", cliente: await acharCliente(db, { nome, tel }, false), cliente_nome: nome,
      data: d.data, inicio, fim: inicio + t.min, status: "confirmado", itens: JSON.stringify(itens), desconto: 0, desconto_tipo: "%",
      total: t.total, pagamento: "", obs: texto(d.obs, 200), origem: "link", conta: conta.id, criado: ms, mudado: ms,
    }, d.prof || "");
    await db.prepare("UPDATE contas SET tel = ? WHERE id = ?").bind(tel, conta.id).run();
    return [{ data: a.data, inicio: a.inicio, min: t.min, prof: profs.find((p) => p.id === a.prof).nome, servico: listaServicos(itens), total: t.total, aDefinir: t.aDefinir }];
  }
  return falha(404, "Endereço não encontrado.");
}

/* ---------- Rotas ---------- */
async function tratar(req, env) {
  const url = new URL(req.url), db = env.BANCO, rota = `${req.method} ${url.pathname}`;
  let d = {};
  if (req.method === "POST") {
    // Só aceita pedidos feitos pelas páginas do próprio app
    const origem = req.headers.get("Origin");
    if (origem && origem !== url.origin) falha(403, "Pedido recusado.");
    if (!(req.headers.get("Content-Type") || "").startsWith("application/json")) falha(415, "Pedido inválido.");
    const corpo = await req.text();
    if (corpo.length > 100000) falha(413, "Pedido grande demais.");
    try { d = JSON.parse(corpo); } catch { falha(400, "Pedido inválido."); }
    if (!d || typeof d !== "object") falha(400, "Pedido inválido.");
  } else if (req.method !== "GET") falha(405, "Pedido inválido.");

  if (url.pathname.startsWith("/api/publico/")) return publico(rota, req, url, d, env);

  const ip = req.headers.get("CF-Connecting-IP") || "";
  if (rota === "GET /api/google") return irAoGoogle(env, `${url.origin}/`);
  // Convite: vale uma vez e liga a conta do Google à pessoa
  const convidado = async () => {
    const u = await db.prepare("SELECT id, nome FROM usuarios WHERE convite = ? AND convite_ate > ?").bind(await sha(String(d.convite)), Date.now()).first();
    return u || falha(404, "Este convite já foi usado ou venceu. Peça outro ao dono do app.");
  };
  if (rota === "POST /api/convite") {
    await limitar(db, `convite:${ip}`, 30, 15, "Muitas tentativas. Espere 15 minutos.");
    return [{ nome: (await convidado()).nome }];
  }
  if (rota === "POST /api/google") {
    await limitar(db, `google:${ip}`, 30, 15, "Muitas tentativas. Espere 15 minutos.");
    const c = await conferirGoogle(env, d.passe, lerBiscoito(req, "ida"));
    const dela = await db.prepare("SELECT id, nome FROM usuarios WHERE google = ?").bind(c.id).first();
    if (!d.convite) {
      if (!dela) falha(403, `A conta ${c.email} não tem acesso. Entre com outra conta ou peça um convite.`);
      return [{ id: dela.id, nome: dela.nome }, await abrirSessao(db, dela.id)];
    }
    const u = await convidado();
    if (dela && dela.id !== u.id) falha(409, `A conta ${c.email} já é de ${dela.nome}.`);
    const r = await db.prepare("UPDATE usuarios SET google=?, email=?, convite=NULL, convite_ate=NULL WHERE id=? AND convite=?")
      .bind(c.id, c.email, u.id, await sha(String(d.convite))).run();
    if (!r.meta.changes) falha(404, "Este convite já foi usado.");
    // Trocou de conta: os aparelhos que estavam abertos saem
    await db.prepare("DELETE FROM sessoes WHERE usuario = ?").bind(u.id).run();
    return [{ id: u.id, nome: u.nome }, await abrirSessao(db, u.id)];
  }
  if (rota === "POST /api/sair") {
    const t = lerBiscoito(req);
    if (t) await db.prepare("DELETE FROM sessoes WHERE token = ?").bind(await sha(t)).run();
    return [{}, { "Set-Cookie": biscoito("", 0) }];
  }

  const eu = await quemE(req, db);
  if (!eu) falha(401, "Entre novamente.");
  const p = url.searchParams;
  switch (rota) {
    case "GET /api/base": {
      const [cfg, profs, servicos] = await Promise.all([lerConfig(db), lerProfs(db), lerServicos(db)]);
      return [{ eu, nome: cfg.nome, whatsapp: cfg.whatsapp || "", intervalo: Number(cfg.intervalo) || 30, profs, servicos }];
    }
    case "GET /api/atendimentos": {
      const de = p.get("de"), ate = p.get("ate");
      if (!dataValida(de) || !dataValida(ate)) falha(400, "Confira as datas.");
      return [(await db.prepare(`SELECT ${CAMPOS} WHERE a.tipo <> 'orcamento' AND a.data BETWEEN ? AND ? ORDER BY a.data, a.inicio`).bind(de, ate).all()).results.map(abrir)];
    }
    case "GET /api/avisar": // mudanças de hoje em diante; o aparelho mostra só as que faltam avisar
      return [(await db.prepare(`SELECT ${CAMPOS} WHERE a.tipo = 'horario' AND a.status IN ('pendente','confirmado','cancelado')
        AND (a.data >= ? OR json_extract(a.conhecido,'$.data') >= ?) ORDER BY a.data, a.inicio`).bind(agora().data, agora().data).all()).results.map(abrir)];
    case "GET /api/orcamentos":
      return [(await db.prepare(`SELECT ${CAMPOS} WHERE a.tipo = 'orcamento' ORDER BY a.criado DESC LIMIT 300`).all()).results.map(abrir)];
    case "GET /api/livres": {
      const data = p.get("data"), min = inteiro(Number(p.get("min")), 1, 1440), prof = p.get("prof") || "";
      if (!dataValida(data) || !min) falha(400, "Escolha o dia e os serviços.");
      const [cfg, profs, ocup] = await Promise.all([lerConfig(db), lerProfs(db), ocupados(db, data, data, p.get("fora") || "")]);
      const op = { intervalo: Number(cfg.intervalo) || 30, encaixe: true }, quais = p.get("depois") ? depoisDeFechar : livres;
      return [[...new Set(profs.filter((x) => !prof || x.id === prof).flatMap((x) => quais(x, data, min, ocup, op)))].sort((a, b) => a - b)];
    }
    case "POST /api/atendimentos": return [await salvarAtendimento(db, d)];
    case "POST /api/status": return [await mudarStatus(db, d)];
    case "POST /api/avisado": {
      const a = await umAtendimento(db, d.id);
      if (a.versao !== d.versao) mudouAntes();
      const r = await db.prepare("UPDATE atendimentos SET conhecido = ?, versao = versao + 1 WHERE id = ? AND versao = ?").bind(JSON.stringify(retrato(a)), a.id, a.versao).run();
      if (!r.meta.changes) mudouAntes();
      return [await umAtendimento(db, a.id)];
    }
    case "POST /api/lembrado":
      await db.prepare("UPDATE atendimentos SET lembrado = ? WHERE id = ? AND tipo = 'horario'").bind(Date.now(), String(d.id || "")).run();
      return [{}];
    case "POST /api/bloqueios": await bloquear(db, d); return [{}];
    case "POST /api/bloqueios/apagar":
      await db.prepare("DELETE FROM atendimentos WHERE id = ? AND tipo = 'bloqueio'").bind(String(d.id || "")).run();
      return [{}];
    case "POST /api/orcamentos/apagar":
      await db.prepare("DELETE FROM atendimentos WHERE id = ? AND tipo = 'orcamento'").bind(String(d.id || "")).run();
      return [{}];
    case "GET /api/clientes":
      return [(await db.prepare(`SELECT c.*, COUNT(CASE WHEN a.status='atendido' THEN 1 END) vezes, MAX(CASE WHEN a.status='atendido' THEN a.data END) ultimo
        FROM clientes c LEFT JOIN atendimentos a ON a.cliente = c.id AND a.tipo='horario' GROUP BY c.id ORDER BY c.nome COLLATE NOCASE`).all()).results];
    case "GET /api/cliente": {
      const c = await db.prepare("SELECT * FROM clientes WHERE id = ?").bind(p.get("id") || "").first();
      if (!c) falha(404, "Cliente não encontrado.");
      const h = (await db.prepare(`SELECT ${CAMPOS} WHERE a.cliente = ? ORDER BY a.data DESC, a.inicio DESC LIMIT 100`).bind(c.id).all()).results.map(abrir);
      // Quantas vezes já foi atendido, por quem e quanto gastou (serviço sem preço não soma)
      const f = (await db.prepare("SELECT prof, COUNT(*) vezes, SUM(total) gasto, MAX(data) ultimo FROM atendimentos WHERE cliente = ? AND tipo = 'horario' AND status = 'atendido' GROUP BY prof ORDER BY vezes DESC").bind(c.id).all()).results;
      return [{ ...c, historico: h, fidelidade: f }];
    }
    case "POST /api/clientes": {
      const nome = texto(d.nome, 60), obs = String(d.obs || "").trim().slice(0, 1000), bruto = texto(d.tel, 30), tel = bruto ? lerTelefone(bruto) : null;
      if (!nome) falha(400, "Escreva o nome do cliente.");
      if (bruto && !tel) falha(400, "O WhatsApp precisa ter o DDD e o número.");
      const id = texto(d.id, 40) || sorteio(8);
      const outro = tel && await db.prepare("SELECT nome FROM clientes WHERE tel = ? AND id <> ?").bind(tel, id).first();
      if (outro) falha(409, `Esse WhatsApp já é de ${outro.nome}.`);
      await db.prepare("INSERT INTO clientes (id,nome,tel,obs,criado) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, tel=excluded.tel, obs=excluded.obs")
        .bind(id, nome, tel, obs, Date.now()).run();
      return [{ id }];
    }
    case "POST /api/ajustes": await salvarAjustes(db, d); return [{}];
    case "GET /api/acessos":
      return [(await db.prepare("SELECT id, nome, email FROM usuarios ORDER BY nome COLLATE NOCASE").all()).results];
    case "POST /api/acessos/convite": {
      if (!eu.dono) falha(403, "Só o dono do app cria convites.");
      const codigo = sorteio(16);
      const r = await db.prepare("UPDATE usuarios SET convite = ?, convite_ate = ? WHERE id = ?").bind(await sha(codigo), Date.now() + CONVITE_DIAS * 864e5, String(d.id || "")).run();
      if (!r.meta.changes) falha(404, "Acesso não encontrado.");
      return [{ codigo }];
    }
    default: return falha(404, "Endereço não encontrado.");
  }
}

export default {
  async fetch(req, env) {
    const responder = (corpo, status = 200, extra = {}) => new Resposta(JSON.stringify(corpo), {
      status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra },
    });
    try {
      const [corpo, extra, status] = await tratar(req, env);
      return responder(corpo, status, extra);
    } catch (e) {
      if (e instanceof Erro) return responder({ erro: e.message }, e.codigo);
      console.error(e && e.stack ? e.stack : e);
      return responder({ erro: "O servidor teve um problema. Tente de novo." }, 500);
    }
  },
};

class Resposta {
  constructor(texto, { status, headers }) { this.texto = texto; this.status = status; this.ok = status < 300; this.cabecalhos = headers; }
  async json() { return JSON.parse(this.texto); }
}
