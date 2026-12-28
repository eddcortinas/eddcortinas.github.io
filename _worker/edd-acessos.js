/* EDD Cortinas — acessos do gerador de orçamento (Cloudflare Worker)
   - "edduardo" é o administrador (senha conferida aqui, no servidor)
   - O administrador adiciona, bloqueia e remove e-mails; ninguém se cadastra sozinho
   - Cada pessoa tem uma função: vendedor, financeiro ou instalador (ver PAPEIS)
   - Lista guardada no KV ligado como USUARIOS */

const ADMIN = {
  usuario: "edduardo",
  salt: "__COPIAR_DO_WORKER_ATUAL__",
  hash: "__COPIAR_DO_WORKER_ATUAL__",
  voltas: 10000, // voltas usadas para gerar o hash acima (senha nova: gerar com ITERACOES e trocar aqui)
};
// Chave que assina os acessos (fica só aqui no servidor)
const CHAVE = "__COPIAR_DO_WORKER_ATUAL__";
const ITERACOES = 100000; // o máximo que a Cloudflare aceita
const ITERACOES_ANTIGAS = 10000; // acesso sem o campo "voltas": sobe para ITERACOES quando a pessoa entra
const SENHA_MINIMA = 10; // só para senha nova; as atuais continuam valendo
const VALIDADE_DIAS = 30;
const ORIGENS = ["https://eddcortinas.com.br", "https://www.eddcortinas.com.br", "https://eddcortinas.github.io", "http://localhost:5173"];

/* Função de cada acesso (o administrador vê e faz tudo):
   - vendedor: só os orçamentos e pedidos que ele mesmo fez
   - financeiro: contas a pagar e a receber, e todos os documentos para dar baixa. Neles só muda os recibos
   - instalador: agenda de instalação e montagens sem pedido. Dos pedidos recebe só nome, contato e endereço,
     sem valores, itens nem recibos, e só pode marcar como Instalado
   Acesso antigo, criado antes de existir a função, vale como vendedor. */
const PAPEIS = ["vendedor", "financeiro", "instalador"];
const papelValido = (p) => (PAPEIS.includes(p) ? p : "vendedor");
const nomeValido = (n) => String(n || "").replace(/\s+/g, " ").trim().slice(0, 60);
const CAMPOS_INSTALADOR = ["tipo", "numero", "data", "cliente", "telefone", "endereco", "bairro", "cidade", "cep", "previsao"];
// Pedidos que entram na agenda de instalação
const paraInstalar = (m) => !m.x && ["Aprovado", "Em produção", "Pronto", "Instalado"].concat(m.t === "Pedido" ? ["Orçamento"] : []).includes(m.s || "Orçamento");
const SEM_PERMISSAO = [403, { erro: "Seu acesso não permite fazer isso." }];

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64url = (s) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64url = (s) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

/* Conta a pagar ou a receber do Financeiro: mesmos campos e limites do js/fin-dados.js (limparConta) */
const RE_ID_CONTA = /^[A-Za-z0-9_-]{1,40}$/;
const RE_DIA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
function contaValida(c) {
  if (!c || !RE_ID_CONTA.test(String(c.id || ""))) return null;
  const tipo = c.tipo === "receber" ? "receber" : "pagar";
  const valor = Math.round((Number(c.valor) || 0) * 100) / 100;
  const venc = RE_DIA.test(c.venc || "") ? c.venc : "";
  if (!(valor > 0 && valor < 1e9) || !venc) return null;
  const pago = !!c.pago;
  const texto = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
  return {
    id: c.id, tipo, descricao: texto(c.descricao, 80) || (tipo === "pagar" ? "Conta a pagar" : "Conta a receber"),
    categoria: texto(c.categoria, 40), valor, venc, pago, pagoEm: pago && RE_DIA.test(c.pagoEm || "") ? c.pagoEm : pago ? venc : "",
    forma: texto(c.forma, 30), obs: texto(c.obs, 200), origem: c.origem === "ofx" ? "ofx" : "",
    ofxId: /^[a-z0-9]{1,20}$/.test(c.ofxId || "") ? c.ofxId : "", banco: texto(c.banco, 40),
    criado: texto(c.criado, 30) || new Date().toISOString(), por: texto(c.por, 80),
  };
}

async function codigoSenha(senha, salt, voltas = ITERACOES) {
  const k = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: voltas }, k, 256);
  return hex(bits);
}
async function assinar(texto) {
  const k = await crypto.subtle.importKey("raw", enc.encode(CHAVE), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(texto)));
}
function iguais(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function criarAcesso(u, adm) {
  const corpo = b64url(JSON.stringify({ u, adm, exp: Date.now() + VALIDADE_DIAS * 864e5 }));
  return `${corpo}.${await assinar(corpo)}`;
}
async function lerAcesso(req, env) {
  const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const [corpo, ass] = t.split(".");
  if (!corpo || !ass || !iguais(ass, await assinar(corpo))) return null;
  let d;
  try { d = JSON.parse(deB64url(corpo)); } catch (e) { return null; }
  if (!d.exp || d.exp < Date.now()) return null;
  if (d.adm) return d;
  // Usuário comum: confere na hora se continua liberado (bloqueio vale na hora)
  const reg = await env.USUARIOS.get(`u:${d.u}`, "json");
  return reg && reg.ativo ? { ...d, papel: papelValido(reg.papel), nome: reg.nome || "" } : null;
}

/* ---------- Limite de tentativas de login ----------
   Conta os erros na memória do servidor e só grava no KV quando bloqueia (o plano grátis tem 1.000 gravações
   por dia, que também servem para salvar orçamentos). Cada centro da Cloudflare tem a sua memória, então o
   limite é aproximado; o bloqueio gravado vale para todos, em até cerca de 1 minuto. */
const JANELA_LOGIN = 15 * 60; // segundos
const LIMITES_LOGIN = { pessoa: 8, ip: 30 }; // erros por aparelho e login; erros por aparelho, somando todos os logins
const tentativas = new Map();
async function chavesLogin(req, usuario) {
  const ip = req.headers.get("CF-Connecting-IP") || "sem-ip";
  const resumo = async (t) => hex(await crypto.subtle.digest("SHA-256", enc.encode(t))).slice(0, 32);
  return { pessoa: `bloq:${await resumo(`${ip} ${usuario}`)}`, ip: `bloq:${await resumo(ip)}` };
}
// Conta a tentativa ANTES de conferir a senha, para pedidos ao mesmo tempo não passarem do limite
async function loginBloqueado(env, chaves) {
  const agora = Date.now();
  if (tentativas.size > 5000) for (const [k, t] of tentativas) if (t.ate < agora) tentativas.delete(k);
  let bloqueado = false;
  for (const tipo of Object.keys(LIMITES_LOGIN)) {
    let t = tentativas.get(chaves[tipo]);
    if (!t || t.ate < agora) { t = { n: 0, ate: agora + JANELA_LOGIN * 1000 }; tentativas.set(chaves[tipo], t); }
    t.n += 1;
    if (t.n > LIMITES_LOGIN[tipo]) {
      bloqueado = true;
      if (!t.gravado) {
        t.gravado = true;
        await env.USUARIOS.put(chaves[tipo], "1", { expirationTtl: JANELA_LOGIN }).catch(() => {});
      }
    }
  }
  if (bloqueado) return true;
  const gravados = await Promise.all(Object.values(chaves).map((k) => env.USUARIOS.get(k)));
  return gravados.some(Boolean);
}
// Entrou: os erros daquele login zeram, e esta tentativa não conta para o aparelho
function loginCerto(chaves) {
  tentativas.delete(chaves.pessoa);
  const t = tentativas.get(chaves.ip);
  if (t) t.n -= 1;
}

const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/* ---------- Numeração por mês, separada para orçamento e pedido ----------
   Orçamento: ORC 10/26-001, ORC 10/26-002...  Pedido: PED 10/26-001...  Todo mês recomeça do 001.
   O mês é o da data do documento. */
const PREFIXO = { "Orçamento": "ORC", "Pedido": "PED" };
const RE_NUMERO = /^(ORC|PED) (\d{2})\/(\d{2})-(\d+)$/;
const tipoValido = (t) => (t === "Pedido" ? "Pedido" : "Orçamento");
function dataValida(d) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(d || ""))) return String(d);
  // Sem data: hoje no horário de Fortaleza (UTC-3)
  return new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
}
function baseNumero(tipo, data) {
  const d = dataValida(data);
  return `${PREFIXO[tipoValido(tipo)]} ${d.slice(5, 7)}/${d.slice(2, 4)}-`;
}
const sequencia = (n) => { const m = RE_NUMERO.exec(String(n || "")); return m ? parseInt(m[4], 10) : 0; };
async function todasAsChaves(env) {
  const chaves = [];
  let cursor;
  do {
    const pag = await env.USUARIOS.list({ prefix: "o:", cursor });
    chaves.push(...pag.keys);
    cursor = pag.list_complete ? null : pag.cursor;
  } while (cursor);
  return chaves;
}
/* Contador do mês e do tipo (chave "cfg:seq:ORC 12/26-"). A lista do KV pode levar até 1 minuto para
   mostrar um documento que acabou de ser salvo; o contador é uma chave só, que aparece na hora.
   Assim dois orçamentos salvos em seguida não ganham o mesmo número. */
const chaveContador = (base) => `cfg:seq:${base}`;
const lerContador = async (env, base) => parseInt(await env.USUARIOS.get(chaveContador(base)), 10) || 0;
// Próximo número do mês e do tipo, olhando todos os documentos (de todos os usuários) e o contador
async function proximoNumero(env, tipo, data, ignorarId = "") {
  const base = baseNumero(tipo, data);
  let maior = await lerContador(env, base);
  for (const k of await todasAsChaves(env)) {
    const n = (k.metadata || {}).n;
    if (k.name !== `o:${ignorarId}` && String(n || "").startsWith(base)) maior = Math.max(maior, sequencia(n));
  }
  return base + String(maior + 1).padStart(3, "0");
}
// Depois de usar um número automático, o contador do mês acompanha
async function anotarNumero(env, numero) {
  const m = RE_NUMERO.exec(String(numero || ""));
  if (!m) return;
  const base = `${m[1]} ${m[2]}/${m[3]}-`;
  if (sequencia(numero) > await lerContador(env, base)) await env.USUARIOS.put(chaveContador(base), String(sequencia(numero)));
}

async function tratar(req, env) {
  const url = new URL(req.url);
  const rota = `${req.method} ${url.pathname}`;
  const dados = req.method === "POST" ? await req.json().catch(() => ({})) : {};

  if (rota === "POST /login") {
    const usuario = String(dados.usuario || "").trim().toLowerCase();
    const senha = String(dados.senha || "").trim();
    if (!usuario || !senha) return [400, { erro: "Informe login e senha." }];
    const chaves = await chavesLogin(req, usuario);
    if (await loginBloqueado(env, chaves)) return [429, { erro: "Muitas tentativas. Espere 15 minutos e tente de novo." }];
    if (usuario === ADMIN.usuario) {
      if (!iguais(await codigoSenha(senha, ADMIN.salt, ADMIN.voltas || ITERACOES_ANTIGAS), ADMIN.hash)) return [401, { erro: "Login ou senha incorretos." }];
      loginCerto(chaves);
      return [200, { acesso: await criarAcesso(usuario, true), usuario, adm: true, papel: "admin", nome: "" }];
    }
    const reg = await env.USUARIOS.get(`u:${usuario}`, "json");
    // E-mail sem acesso também faz a conta, para a demora da resposta não revelar quem tem acesso
    const voltas = reg ? reg.voltas || ITERACOES_ANTIGAS : ITERACOES;
    const codigo = await codigoSenha(senha, reg ? reg.salt : "sem-acesso", voltas);
    if (!reg || !iguais(codigo, reg.hash)) return [401, { erro: "Login ou senha incorretos." }];
    loginCerto(chaves);
    if (!reg.ativo) return [403, { erro: "Seu acesso está bloqueado. Fale com o administrador." }];
    // Senha guardada do jeito antigo: guarda de novo com mais voltas (se não der, fica para a próxima vez)
    if (voltas < ITERACOES) {
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      const novo = { ...reg, salt, hash: await codigoSenha(senha, salt), voltas: ITERACOES };
      await env.USUARIOS.put(`u:${usuario}`, JSON.stringify(novo)).catch(() => {});
    }
    return [200, { acesso: await criarAcesso(usuario, false), usuario, adm: false, papel: papelValido(reg.papel), nome: reg.nome || "" }];
  }

  const quem = await lerAcesso(req, env);
  if (!quem) return [401, { erro: "Entre novamente." }];
  if (rota === "GET /eu") return [200, { usuario: quem.u, adm: !!quem.adm, papel: quem.adm ? "admin" : quem.papel, nome: quem.nome || "" }];

  /* ---------- Orçamentos e pedidos salvos ----------
     O vendedor vê os seus; o administrador e o financeiro veem todos; o instalador, os da agenda. Chave "o:<id>".
     O resumo (nº, cliente, total, status...) vai nos metadados, para a lista não precisar abrir um por um. */
  const papel = quem.adm ? "admin" : quem.papel;
  const instalador = papel === "instalador", financeiro = papel === "financeiro";
  const podeVer = (m) => quem.adm || financeiro || (instalador ? paraInstalar(m) : m.d === quem.u);

  if (rota === "GET /orcamentos") {
    const itens = [];
    let cursor;
    do {
      const pag = await env.USUARIOS.list({ prefix: "o:", cursor });
      for (const k of pag.keys) {
        const m = k.metadata || {};
        if (podeVer(m)) itens.push({ id: k.name.slice(2), numero: m.n, tipo: m.t, cliente: m.c, bairro: m.b, total: instalador ? 0 : m.v, status: m.s, dono: m.d, atualizado: m.a, data: m.dt || "", pronto: m.pr || "", instalacao: m.in || "", periodo: m.ip || "", montador: m.im || "", origem: m.oc || "", convertido: m.cv || "", arquivado: !!m.x });
      }
      cursor = pag.list_complete ? null : pag.cursor;
    } while (cursor);
    itens.sort((a, b) => String(b.atualizado).localeCompare(String(a.atualizado)));
    return [200, { orcamentos: itens }];
  }

  if (rota === "GET /proximo-numero") {
    // ?tipo=Pedido&data=2026-10-16 -> "PED 10/26-004" (ignorar=<id>: não conta o próprio documento)
    const p = url.searchParams;
    return [200, { numero: await proximoNumero(env, p.get("tipo"), p.get("data"), p.get("ignorar") || "") }];
  }

  if (req.method === "GET" && url.pathname.startsWith("/orcamentos/")) {
    const id = url.pathname.split("/")[2];
    const { value, metadata } = await env.USUARIOS.getWithMetadata(`o:${id}`, "json");
    if (!value || !podeVer(metadata || {})) return [404, { erro: "Orçamento não encontrado." }];
    if (instalador) {
      const c = value.campos || {};
      const campos = Object.fromEntries(CAMPOS_INSTALADOR.filter((k) => c[k]).map((k) => [k, c[k]]));
      return [200, { id, status: metadata.s, dono: metadata.d, arquivado: !!metadata.x, dados: { campos, itens: [] } }];
    }
    return [200, { id, status: metadata.s, dono: metadata.d, arquivado: !!metadata.x, dados: value }];
  }

  if (rota === "POST /orcamentos") {
    if (instalador) return SEM_PERMISSAO;
    if (financeiro) {
      // Financeiro: só guarda os recibos num documento que já existe; o resto fica como estava
      const id = String(dados.id || "");
      const novos = dados.dados && dados.dados.campos ? dados.dados.campos.recibos : undefined;
      if (!id || typeof novos !== "string" || novos.length > 100000) return SEM_PERMISSAO;
      const { value, metadata } = await env.USUARIOS.getWithMetadata(`o:${id}`, "json");
      if (!value || !metadata) return [404, { erro: "Orçamento não encontrado." }];
      value.campos = { ...(value.campos || {}), recibos: novos };
      metadata.a = new Date().toISOString();
      await env.USUARIOS.put(`o:${id}`, JSON.stringify(value), { metadata });
      return [200, { id, numero: metadata.n, status: metadata.s }];
    }
    const r = dados.resumo || {};
    if (!dados.dados || typeof dados.dados !== "object") return [400, { erro: "Nada para salvar." }];
    if (JSON.stringify(dados.dados).length > 200000) return [400, { erro: "Orçamento grande demais." }];
    let id = String(dados.id || "");
    let meta = null;
    if (id) {
      meta = (await env.USUARIOS.getWithMetadata(`o:${id}`)).metadata;
      if (!meta) return [404, { erro: "Orçamento não encontrado." }];
      if (!podeVer(meta)) return [403, { erro: "Este orçamento é de outra pessoa." }];
    } else {
      id = hex(crypto.getRandomValues(new Uint8Array(8)));
    }
    // Numeração: sem número, pega o próximo do mês e do tipo
    let numero = String(r.numero || "").trim().slice(0, 20);
    // Documento novo com número automático que outra pessoa acabou de usar: pega o seguinte
    // (ou que o contador do mês já passou, porque a lista ainda não mostra o outro)
    if (!meta && RE_NUMERO.test(numero)) {
      const usados = (await todasAsChaves(env)).map((k) => (k.metadata || {}).n);
      const m = RE_NUMERO.exec(numero);
      if (usados.includes(numero) || sequencia(numero) <= await lerContador(env, `${m[1]} ${m[2]}/${m[3]}-`)) numero = "";
    }
    if (!numero) numero = await proximoNumero(env, r.tipo, r.data, id);
    await anotarNumero(env, numero);
    if (dados.dados.campos) dados.dados.campos.numero = numero;
    const cortar = (s, t) => String(s || "").slice(0, t);
    const novoMeta = {
      n: numero, t: tipoValido(r.tipo), c: cortar(r.cliente, 80), b: cortar(r.bairro, 40),
      v: Math.round((Number(r.total) || 0) * 100) / 100,
      s: meta ? meta.s : "Orçamento", d: meta ? meta.d : quem.u, a: new Date().toISOString(), x: meta ? meta.x : 0,
      dt: /^\d{4}-\d{2}-\d{2}$/.test(String(r.data || "")) ? r.data : (meta && meta.dt) || "",
      pr: (meta && meta.pr) || "",
      in: (meta && meta.in) || "", ip: (meta && meta.ip) || "", im: (meta && meta.im) || "",
    };
    /* Orçamento que virou pedido: "oc" = nº do orçamento de origem, "cv" = dia em que virou pedido.
       Vem do gerador (campo "Veio do orçamento nº"); se não vier e o salvo era orçamento, usa o nº dele. */
    if (novoMeta.t === "Pedido") {
      const virou = meta && tipoValido(meta.t) !== "Pedido" && meta.n !== numero;
      // Gerador novo sempre manda "origem" (vazio = não veio de orçamento); o antigo não manda
      novoMeta.oc = "origem" in r ? cortar(String(r.origem || "").trim(), 20) : (meta && meta.oc) || (virou ? meta.n : "");
      novoMeta.cv = novoMeta.oc ? (/^\d{4}-\d{2}-\d{2}$/.test(String(r.convertido || "")) ? r.convertido : (meta && meta.cv) || dataValida("")) : "";
    }
    await env.USUARIOS.put(`o:${id}`, JSON.stringify(dados.dados), { metadata: novoMeta });
    return [200, { id, numero, status: novoMeta.s }];
  }

  if (rota === "POST /orcamentos/status" || rota === "POST /orcamentos/arquivar") {
    // Instalador só marca como entregue; financeiro não mexe na etapa
    if (financeiro || (instalador && !(rota.endsWith("/status") && dados.status === "Instalado"))) return SEM_PERMISSAO;
    const id = String(dados.id || "");
    const { value, metadata } = await env.USUARIOS.getWithMetadata(`o:${id}`);
    if (!value || !metadata || !podeVer(metadata)) return [404, { erro: "Orçamento não encontrado." }];
    if (rota.endsWith("/status")) {
      const validos = ["Orçamento", "Aprovado", "Em produção", "Pronto", "Instalado", "Perdido"];
      if (!validos.includes(dados.status)) return [400, { erro: "Status inválido." }];
      metadata.s = dados.status;
    } else {
      metadata.x = dados.arquivado ? 1 : 0;
    }
    metadata.a = new Date().toISOString();
    await env.USUARIOS.put(`o:${id}`, value, { metadata });
    return [200, { ok: true }];
  }

  // Data em que o pedido fica pronto (tela Produção). Não mexe em "atualizado".
  if (rota === "POST /orcamentos/pronto") {
    if (financeiro || instalador) return SEM_PERMISSAO;
    const id = String(dados.id || "");
    const pronto = String(dados.pronto || "");
    if (pronto && !/^\d{4}-\d{2}-\d{2}$/.test(pronto)) return [400, { erro: "Data inválida." }];
    const { value, metadata } = await env.USUARIOS.getWithMetadata(`o:${id}`);
    if (!value || !metadata || !podeVer(metadata)) return [404, { erro: "Orçamento não encontrado." }];
    metadata.pr = pronto;
    await env.USUARIOS.put(`o:${id}`, value, { metadata });
    return [200, { ok: true }];
  }

  // Instalação agendada (aba Instalação da Produção): dia, período (manha ou tarde) e montador. Não mexe em "atualizado".
  if (rota === "POST /orcamentos/instalacao") {
    if (financeiro) return SEM_PERMISSAO;
    const id = String(dados.id || "");
    const instalacao = String(dados.instalacao || "");
    if (instalacao && !/^\d{4}-\d{2}-\d{2}$/.test(instalacao)) return [400, { erro: "Data inválida." }];
    const periodo = instalacao && ["manha", "tarde"].includes(dados.periodo) ? dados.periodo : "";
    const { value, metadata } = await env.USUARIOS.getWithMetadata(`o:${id}`);
    if (!value || !metadata || !podeVer(metadata)) return [404, { erro: "Orçamento não encontrado." }];
    metadata.in = instalacao;
    metadata.ip = periodo;
    metadata.im = String(dados.montador || "").replace(/\s+/g, " ").trim().slice(0, 40);
    await env.USUARIOS.put(`o:${id}`, value, { metadata });
    return [200, { ok: true }];
  }

  // Montagens sem pedido (aba Instalação da Produção): uma lista da equipe, na chave "mont:lista"
  if (url.pathname === "/montagens" && !quem.adm && !instalador) return SEM_PERMISSAO;
  if (rota === "GET /montagens") {
    const l = await env.USUARIOS.get("mont:lista", "json");
    return [200, { montagens: Array.isArray(l) ? l : [] }];
  }
  if (rota === "POST /montagens") {
    const t = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
    const limpar = (m) => ({
      id: t(m.id, 30), cliente: t(m.cliente, 60), telefone: String(m.telefone || "").replace(/\D/g, "").slice(0, 13),
      endereco: t(m.endereco, 120), bairro: t(m.bairro, 60), obs: t(m.obs, 200),
      instalacao: /^\d{4}-\d{2}-\d{2}$/.test(m.instalacao || "") ? m.instalacao : "",
      periodo: ["manha", "tarde"].includes(m.periodo) ? m.periodo : "", montador: t(m.montador, 40), feita: !!m.feita,
    });
    const apagar = new Set((Array.isArray(dados.apagar) ? dados.apagar : []).map(String));
    const novas = (Array.isArray(dados.salvar) ? dados.salvar : []).slice(0, 50).map(limpar).filter((m) => m.id && m.cliente);
    const ids = new Set(novas.map((m) => m.id));
    const atual = await env.USUARIOS.get("mont:lista", "json");
    // As feitas há mais de 90 dias saem da lista
    const corte = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
    const lista = (Array.isArray(atual) ? atual : []).filter((m) => !apagar.has(m.id) && !ids.has(m.id)).concat(novas)
      .filter((m) => !(m.feita && m.instalacao && m.instalacao < corte)).slice(-500);
    await env.USUARIOS.put("mont:lista", JSON.stringify(lista));
    return [200, { ok: true }];
  }

  // Daqui para baixo, só o administrador (e o financeiro, nas contas)
  if (!quem.adm && !(financeiro && url.pathname === "/financeiro")) return [403, { erro: "Só o administrador pode fazer isso." }];

  /* ---------- Financeiro: contas a pagar e a receber ----------
     Uma lista só, na chave "fin:contas": { contas: [...], versao }. O gerador manda só o que mudou
     ({ salvar: [conta...], apagar: [id...] }) e o servidor junta com o que já está guardado. */
  if (rota === "GET /financeiro") {
    const atual = (await env.USUARIOS.get("fin:contas", "json")) || {};
    return [200, { contas: Array.isArray(atual.contas) ? atual.contas : [], versao: atual.versao || 0 }];
  }
  if (rota === "POST /financeiro") {
    const salvar = Array.isArray(dados.salvar) ? dados.salvar.map(contaValida).filter(Boolean) : [];
    const apagar = Array.isArray(dados.apagar) ? dados.apagar.map(String).filter((id) => RE_ID_CONTA.test(id)) : [];
    if (salvar.length > 500 || apagar.length > 500) return [400, { erro: "Muitas contas de uma vez. Importe um período menor." }];
    const atual = (await env.USUARIOS.get("fin:contas", "json")) || {};
    const mudou = new Set([...salvar.map((c) => c.id), ...apagar]);
    const contas = (Array.isArray(atual.contas) ? atual.contas : []).filter((c) => !mudou.has(c.id))
      .concat(salvar.map((c) => ({ ...c, por: c.por || quem.u })));
    if (contas.length > 20000) return [400, { erro: "Limite de contas atingido." }];
    const versao = (Number(atual.versao) || 0) + 1;
    await env.USUARIOS.put("fin:contas", JSON.stringify({ contas, versao }));
    return [200, { ok: true, versao }];
  }

  /* Reorganiza a numeração dos ORÇAMENTOS salvos (arquivados também):
     separa pelo mês da data do documento e numera em ordem de data (ORC 12/26-001, 002...).
     Pedidos ficam com o número que já têm: tipo Pedido ou orçamento já aprovado (Aprovado, Em produção,
     Pronto, Instalado). Os números que eles usam são pulados, para nada ficar repetido.
     { aplicar: false } só mostra como ficaria; { aplicar: true } grava. A data de "alterado em" não muda. */
  if (rota === "POST /orcamentos/renumerar") {
    const docs = [];
    for (const k of await todasAsChaves(env)) {
      const { value, metadata } = await env.USUARIOS.getWithMetadata(k.name, "json");
      if (!value) continue;
      const m = metadata || {};
      const c = value.campos || {};
      const data = /^\d{4}-\d{2}-\d{2}$/.test(String(c.data || "")) ? c.data : (m.dt || String(m.a || "").slice(0, 10));
      docs.push({ chave: k.name, value, m, tipo: tipoValido(m.t || c.tipo), data: dataValida(data), antigo: String(m.n || "") });
    }
    // Ordem: data do documento; no mesmo dia, o número antigo; depois a hora em que foi salvo
    const ordemAntiga = (n) => sequencia(n) || parseInt(n, 10) || 0;
    docs.sort((a, b) => a.data.localeCompare(b.data) || ordemAntiga(a.antigo) - ordemAntiga(b.antigo) || String(a.m.a).localeCompare(String(b.m.a)));
    const ehPedido = (d) => d.tipo === "Pedido" || ["Aprovado", "Em produção", "Pronto", "Instalado"].includes(d.m.s);
    // O nº do orçamento que virou pedido também fica reservado (o pedido mostra "veio do orçamento ...")
    const ocupados = new Set([...docs.filter(ehPedido).map((d) => d.antigo), ...docs.map((d) => d.m.oc).filter(Boolean)]);
    const contagem = {};
    for (const d of docs) {
      if (ehPedido(d)) { d.novo = d.antigo; continue; }
      const base = baseNumero(d.tipo, d.data);
      do {
        contagem[base] = (contagem[base] || 0) + 1;
        d.novo = base + String(contagem[base]).padStart(3, "0");
      } while (ocupados.has(d.novo));
    }
    const mudancas = docs.filter((d) => d.novo !== d.antigo || d.m.dt !== d.data);
    if (dados.aplicar) {
      for (const d of mudancas) {
        d.value.campos = { ...(d.value.campos || {}), numero: d.novo };
        await env.USUARIOS.put(d.chave, JSON.stringify(d.value), { metadata: { ...d.m, n: d.novo, t: d.tipo, dt: d.data } });
      }
      // Contador de cada mês: o maior número em uso depois da reorganização
      const maiores = {};
      for (const d of docs) {
        const m = RE_NUMERO.exec(d.novo);
        if (m) { const base = `${m[1]} ${m[2]}/${m[3]}-`; maiores[base] = Math.max(maiores[base] || 0, sequencia(d.novo)); }
      }
      for (const [base, n] of Object.entries(maiores)) await env.USUARIOS.put(chaveContador(base), String(n));
    }
    return [200, {
      total: docs.length,
      pedidos: docs.filter(ehPedido).length,
      aplicado: !!dados.aplicar,
      mudancas: mudancas.filter((d) => d.novo !== d.antigo).map((d) => ({ id: d.chave.slice(2), tipo: d.tipo, cliente: d.m.c || "", data: d.data, de: d.antigo, para: d.novo })),
    }];
  }

  if (rota === "GET /usuarios") {
    const lista = await env.USUARIOS.list({ prefix: "u:" });
    const usuarios = [];
    for (const k of lista.keys) {
      const r = await env.USUARIOS.get(k.name, "json");
      if (r) usuarios.push({ email: k.name.slice(2), ativo: r.ativo, criado: r.criado, nome: r.nome || "", papel: papelValido(r.papel) });
    }
    usuarios.sort((a, b) => a.email.localeCompare(b.email));
    return [200, { usuarios }];
  }
  if (rota === "POST /usuarios") {
    const email = String(dados.email || "").trim().toLowerCase();
    const senha = String(dados.senha || "").trim();
    if (!emailValido(email)) return [400, { erro: "E-mail inválido." }];
    if (senha.length < SENHA_MINIMA) return [400, { erro: `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.` }];
    const antigo = await env.USUARIOS.get(`u:${email}`, "json");
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    await env.USUARIOS.put(`u:${email}`, JSON.stringify({
      salt, hash: await codigoSenha(senha, salt), voltas: ITERACOES, ativo: true, criado: antigo ? antigo.criado : new Date().toISOString(),
      nome: nomeValido(dados.nome) || (antigo && antigo.nome) || "", papel: papelValido(dados.papel || (antigo && antigo.papel)),
    }));
    return [200, { ok: true, atualizado: !!antigo, papel: papelValido(dados.papel || (antigo && antigo.papel)) }];
  }
  // Troca a função de quem já tem acesso, sem mexer na senha
  if (rota === "POST /usuarios/papel") {
    const email = String(dados.email || "").trim().toLowerCase();
    if (!PAPEIS.includes(dados.papel)) return [400, { erro: "Função inválida." }];
    const r = await env.USUARIOS.get(`u:${email}`, "json");
    if (!r) return [404, { erro: "E-mail não encontrado." }];
    r.papel = dados.papel;
    await env.USUARIOS.put(`u:${email}`, JSON.stringify(r));
    return [200, { ok: true, papel: r.papel }];
  }
  if (rota === "POST /usuarios/status") {
    const email = String(dados.email || "").trim().toLowerCase();
    const r = await env.USUARIOS.get(`u:${email}`, "json");
    if (!r) return [404, { erro: "E-mail não encontrado." }];
    r.ativo = !!dados.ativo;
    await env.USUARIOS.put(`u:${email}`, JSON.stringify(r));
    return [200, { ok: true }];
  }
  if (rota === "POST /usuarios/remover") {
    const email = String(dados.email || "").trim().toLowerCase();
    await env.USUARIOS.delete(`u:${email}`);
    return [200, { ok: true }];
  }
  return [404, { erro: "Rota não encontrada." }];
}

export default {
  async fetch(req, env) {
    const origem = req.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGENS.includes(origem) ? origem : ORIGENS[0],
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Vary": "Origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    let status, corpo;
    try { [status, corpo] = await tratar(req, env); }
    catch (e) { status = 500; corpo = { erro: "Erro no servidor. Tente de novo." }; }
    return new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
  },
};
