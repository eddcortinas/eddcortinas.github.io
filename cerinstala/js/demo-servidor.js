/* =========================================================
   C&R Serviços em Cortinas — "servidor" de mentira, dentro do navegador
   Faz o papel do servidor de acessos da versão de verdade (as mesmas rotas e respostas),
   mas guarda tudo neste aparelho (localStorage). Nada sai do navegador.
   Começa vazio, para a C&R cadastrar os clientes, orçamentos e contas dela.
   Login da demonstração: demo / demo (administrador). Os outros administradores estão em ADMINS, logo abaixo.
   ========================================================= */
(() => {
  const CHAVE = "cerinstala-demo-servidor";
  const VERSAO_DADOS = 7; // 7 = sem os dados de exemplo que vieram na cópia do sistema
  const ADMIN = { usuario: "demo", senha: "demo" };
  // Administradores da C&R nesta prévia. Este arquivo é público: aqui fica só o código gerado da senha (PBKDF2),
  // nunca a senha escrita. Não é proteção de servidor: os dados ficam no aparelho de quem usa.
  const VOLTAS = 600000;
  const ADMINS = [
    ADMIN,
    { usuario: "rayane", nome: "Rayane", codigo: "1545e8a5509cff7e4ef2ebfa56fdc8c6228efabb205bee2b4c42fce455790859" },
    { usuario: "junior", nome: "Junior", codigo: "bb84e9df1fc60479a175268da9a62374de5b4c8483764dc7a3c1bd6285585d00" },
  ];
  async function codigoDaSenha(usuario, senha) {
    const te = new TextEncoder();
    const chave = await crypto.subtle.importKey("raw", te.encode(senha), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: te.encode(`cerinstala:${usuario}`), iterations: VOLTAS }, chave, 256);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  const adminDe = (u) => ADMINS.find((a) => a.usuario === u);

  /* ---------- Datas perto de hoje ---------- */
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const HOJE = new Date();
  HOJE.setHours(12, 0, 0, 0);
  const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");

  /* ---------- Guardado neste aparelho ---------- */
  let banco = null;
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(banco)); } catch (e) {} }
  function carregar() {
    if (banco) return banco;
    try { banco = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { banco = null; }
    if (!banco) { banco = criarVazio(); salvar(); }
    else if (banco.versao !== VERSAO_DADOS) { banco = tirarExemplos(banco); salvar(); }
    return banco;
  }

  const PREFIXO = { "Orçamento": "ORC", "Pedido": "PED" };
  const RE_NUMERO = /^(ORC|PED) (\d{2})\/(\d{2})-(\d+)$/;
  const tipoValido = (t) => (t === "Pedido" ? "Pedido" : "Orçamento");
  const dataValida = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? String(d) : iso(new Date()));
  const baseNumero = (tipo, data) => { const d = dataValida(data); return `${PREFIXO[tipoValido(tipo)]} ${d.slice(5, 7)}/${d.slice(2, 4)}-`; };
  const sequencia = (n) => { const m = RE_NUMERO.exec(String(n || "")); return m ? parseInt(m[4], 10) : 0; };
  function proximoNumero(tipo, data, ignorarId = "") {
    const base = baseNumero(tipo, data);
    let maior = 0;
    Object.entries(banco.docs).forEach(([id, d]) => {
      if (id === ignorarId) return;
      // O nº do orçamento que virou pedido continua reservado
      [d.m.n, d.m.oc].forEach((n) => { if (String(n || "").startsWith(base)) maior = Math.max(maior, sequencia(n)); });
    });
    return base + String(maior + 1).padStart(3, "0");
  }

  function limparMontagem(m) {
    const t = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
    return {
      id: t(m.id, 30), cliente: t(m.cliente, 60), telefone: String(m.telefone || "").replace(/\D/g, "").slice(0, 13),
      endereco: t(m.endereco, 120), bairro: t(m.bairro, 60), obs: t(m.obs, 200),
      instalacao: /^\d{4}-\d{2}-\d{2}$/.test(m.instalacao || "") ? m.instalacao : "",
      periodo: ["manha", "tarde"].includes(m.periodo) ? m.periodo : "", montador: t(m.montador, 40), feita: !!m.feita,
    };
  }

  const criarVazio = () => ({ versao: VERSAO_DADOS, docs: {}, contas: [], finVersao: 1, usuarios: {}, montagens: [] });

  // Aparelho que já tinha aberto a prévia: tira só o que era de exemplo e deixa o que a pessoa cadastrou.
  // O exemplo tem telefone com DDD 00 (documentos), hora cheia de criação (contas) e código "mexemplo1" (montagem).
  function tirarExemplos(b) {
    const docs = Object.fromEntries(Object.entries(b.docs || {}).filter(([, d]) =>
      !(d.m.d === ADMIN.usuario && String((d.dados.campos || {}).telefone || "").startsWith("(00)"))));
    const contas = (b.contas || []).filter((c) => !(c.por === ADMIN.usuario && /:00:00\.000Z$/.test(c.criado || "")));
    const montagens = (b.montagens || []).filter((m) => m.id !== "mexemplo1");
    try {
      Object.keys(localStorage).filter((k) => k.startsWith("cerinstala-demo-rascunho")).forEach((k) =>
        localStorage.setItem(k, localStorage.getItem(k).replace('"vendedor":"Ana Souza"', '"vendedor":""')));
    } catch (e) {}
    return { ...b, versao: VERSAO_DADOS, docs, contas, montagens, finVersao: (b.finVersao || 1) + 1 };
  }

  /* ---------- Rotas (as mesmas do servidor de verdade) ---------- */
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
  function quemE(acesso) {
    const m = /^demo:(.+)$/.exec(acesso || "");
    if (!m) return null;
    const adm = adminDe(m[1]);
    if (adm) return { u: adm.usuario, adm: true, nome: adm.nome || "" };
    const reg = banco.usuarios[m[1]];
    return reg && reg.ativo ? { u: m[1], adm: false, papel: papelValido(reg.papel), nome: reg.nome || "" } : null;
  }

  function tratar(metodo, rota, dados, acesso) {
    carregar();
    const url = new URL(rota, "https://demo.local");
    const caminho = url.pathname;
    const r = `${metodo} ${caminho}`;

    if (r === "POST /login") {
      const usuario = String(dados.usuario || "").trim().toLowerCase();
      const senha = String(dados.senha || "").trim();
      if (!usuario || !senha) return [400, { erro: "Informe login e senha." }];
      const adm = adminDe(usuario);
      if (adm && (adm.codigo ? dados.codigo === adm.codigo : senha === adm.senha)) return [200, { acesso: `demo:${usuario}`, usuario, adm: true, papel: "admin", nome: adm.nome || "" }];
      const reg = banco.usuarios[usuario];
      if (!reg || reg.senha !== senha) return [401, { erro: "Login ou senha incorretos." }];
      if (!reg.ativo) return [403, { erro: "Seu acesso está bloqueado. Fale com o administrador." }];
      return [200, { acesso: `demo:${usuario}`, usuario, adm: false, papel: papelValido(reg.papel), nome: reg.nome || "" }];
    }

    const quem = quemE(acesso);
    if (!quem) return [401, { erro: "Entre novamente." }];
    if (r === "GET /eu") return [200, { usuario: quem.u, adm: quem.adm, papel: quem.adm ? "admin" : quem.papel, nome: quem.nome || "" }];
    const papel = quem.adm ? "admin" : quem.papel;
    const instalador = papel === "instalador", financeiro = papel === "financeiro";
    const podeVer = (m) => quem.adm || financeiro || (instalador ? paraInstalar(m) : m.d === quem.u);

    if (r === "GET /orcamentos") {
      const itens = Object.entries(banco.docs).filter(([, d]) => podeVer(d.m)).map(([id, { m }]) => ({
        id, numero: m.n, tipo: m.t, cliente: m.c, bairro: m.b, total: instalador ? 0 : m.v, status: m.s, dono: m.d, atualizado: m.a, data: m.dt || "", pronto: m.pr || "", instalacao: m.in || "", periodo: m.ip || "", montador: m.im || "", origem: m.oc || "", convertido: m.cv || "", arquivado: !!m.x,
      }));
      itens.sort((a, b) => String(b.atualizado).localeCompare(String(a.atualizado)));
      return [200, { orcamentos: itens }];
    }
    if (r === "GET /proximo-numero") {
      const p = url.searchParams;
      return [200, { numero: proximoNumero(p.get("tipo"), p.get("data"), p.get("ignorar") || "") }];
    }
    if (metodo === "GET" && caminho.startsWith("/orcamentos/")) {
      const id = caminho.split("/")[2];
      const d = banco.docs[id];
      if (!d || !podeVer(d.m)) return [404, { erro: "Orçamento não encontrado." }];
      if (instalador) {
        const c = d.dados.campos || {};
        const campos = Object.fromEntries(CAMPOS_INSTALADOR.filter((k) => c[k]).map((k) => [k, c[k]]));
        return [200, { id, status: d.m.s, dono: d.m.d, arquivado: !!d.m.x, dados: { campos, itens: [] } }];
      }
      return [200, { id, status: d.m.s, dono: d.m.d, arquivado: !!d.m.x, dados: JSON.parse(JSON.stringify(d.dados)) }];
    }
    if (r === "POST /orcamentos") {
      if (instalador) return SEM_PERMISSAO;
      if (financeiro) {
        // Financeiro: só guarda os recibos num documento que já existe; o resto fica como estava
        const d = banco.docs[String(dados.id || "")];
        const novos = dados.dados && dados.dados.campos ? dados.dados.campos.recibos : undefined;
        if (!dados.id || typeof novos !== "string") return SEM_PERMISSAO;
        if (!d) return [404, { erro: "Orçamento não encontrado." }];
        d.dados.campos = { ...(d.dados.campos || {}), recibos: novos };
        d.m.a = new Date().toISOString();
        salvar();
        return [200, { id: dados.id, numero: d.m.n, status: d.m.s }];
      }
      const res = dados.resumo || {};
      if (!dados.dados || typeof dados.dados !== "object") return [400, { erro: "Nada para salvar." }];
      let id = String(dados.id || "");
      let meta = null;
      if (id) {
        if (!banco.docs[id]) return [404, { erro: "Orçamento não encontrado." }];
        meta = banco.docs[id].m;
        if (!podeVer(meta)) return [403, { erro: "Este orçamento é de outra pessoa." }];
      } else id = hex(8);
      let numero = String(res.numero || "").trim().slice(0, 20);
      if (!meta && RE_NUMERO.test(numero) && Object.values(banco.docs).some((d) => d.m.n === numero)) numero = "";
      if (!numero) numero = proximoNumero(res.tipo, res.data, id);
      if (dados.dados.campos) dados.dados.campos.numero = numero;
      const novoMeta = {
        n: numero, t: tipoValido(res.tipo), c: String(res.cliente || "").slice(0, 80), b: String(res.bairro || "").slice(0, 40),
        v: Math.round((Number(res.total) || 0) * 100) / 100,
        s: meta ? meta.s : "Orçamento", d: meta ? meta.d : quem.u, a: new Date().toISOString(), x: meta ? meta.x : 0,
        dt: /^\d{4}-\d{2}-\d{2}$/.test(String(res.data || "")) ? res.data : (meta && meta.dt) || "",
        pr: (meta && meta.pr) || "",
        in: (meta && meta.in) || "", ip: (meta && meta.ip) || "", im: (meta && meta.im) || "",
      };
      // Orçamento que virou pedido: nº do orçamento de origem (oc) e dia em que virou pedido (cv)
      if (novoMeta.t === "Pedido") {
        novoMeta.oc = String(res.origem || "").trim().slice(0, 20);
        novoMeta.cv = novoMeta.oc ? (/^\d{4}-\d{2}-\d{2}$/.test(String(res.convertido || "")) ? res.convertido : (meta && meta.cv) || iso(HOJE)) : "";
      }
      banco.docs[id] = { dados: JSON.parse(JSON.stringify(dados.dados)), m: novoMeta };
      salvar();
      return [200, { id, numero, status: novoMeta.s }];
    }
    if (r === "POST /orcamentos/status" || r === "POST /orcamentos/arquivar") {
      if (financeiro || (instalador && !(r.endsWith("/status") && dados.status === "Instalado"))) return SEM_PERMISSAO;
      const d = banco.docs[String(dados.id || "")];
      if (!d || !podeVer(d.m)) return [404, { erro: "Orçamento não encontrado." }];
      if (r.endsWith("/status")) {
        if (!["Orçamento", "Aprovado", "Em produção", "Pronto", "Instalado", "Perdido"].includes(dados.status)) return [400, { erro: "Status inválido." }];
        d.m.s = dados.status;
      } else d.m.x = dados.arquivado ? 1 : 0;
      d.m.a = new Date().toISOString();
      salvar();
      return [200, { ok: true }];
    }

    // Data em que o pedido fica pronto (tela Produção). Não mexe em "atualizado".
    if (r === "POST /orcamentos/pronto") {
      if (financeiro || instalador) return SEM_PERMISSAO;
      const pronto = String(dados.pronto || "");
      if (pronto && !/^\d{4}-\d{2}-\d{2}$/.test(pronto)) return [400, { erro: "Data inválida." }];
      const d = banco.docs[String(dados.id || "")];
      if (!d || !podeVer(d.m)) return [404, { erro: "Orçamento não encontrado." }];
      d.m.pr = pronto;
      salvar();
      return [200, { ok: true }];
    }

    // Instalação agendada (aba Instalação da Produção): dia e período (manha ou tarde). Não mexe em "atualizado".
    if (r === "POST /orcamentos/instalacao") {
      if (financeiro) return SEM_PERMISSAO;
      const instalacao = String(dados.instalacao || "");
      if (instalacao && !/^\d{4}-\d{2}-\d{2}$/.test(instalacao)) return [400, { erro: "Data inválida." }];
      const d = banco.docs[String(dados.id || "")];
      if (!d || !podeVer(d.m)) return [404, { erro: "Orçamento não encontrado." }];
      d.m.in = instalacao;
      d.m.ip = instalacao && ["manha", "tarde"].includes(dados.periodo) ? dados.periodo : "";
      d.m.im = String(dados.montador || "").replace(/\s+/g, " ").trim().slice(0, 40);
      salvar();
      return [200, { ok: true }];
    }

    // Montagens sem pedido (aba Instalação): uma lista da equipe
    if (caminho === "/montagens" && !quem.adm && !instalador) return SEM_PERMISSAO;
    if (r === "GET /montagens") return [200, { montagens: JSON.parse(JSON.stringify(banco.montagens || [])) }];
    if (r === "POST /montagens") {
      const apagar = new Set((Array.isArray(dados.apagar) ? dados.apagar : []).map(String));
      const novas = (Array.isArray(dados.salvar) ? dados.salvar : []).slice(0, 50).map(limparMontagem).filter((m) => m.id && m.cliente);
      const ids = new Set(novas.map((m) => m.id));
      banco.montagens = (banco.montagens || []).filter((m) => !apagar.has(m.id) && !ids.has(m.id)).concat(novas).slice(-500);
      salvar();
      return [200, { ok: true }];
    }

    if (!quem.adm && !(financeiro && caminho === "/financeiro")) return [403, { erro: "Só o administrador pode fazer isso." }];

    if (r === "GET /financeiro") return [200, { contas: JSON.parse(JSON.stringify(banco.contas)), versao: banco.finVersao }];
    if (r === "POST /financeiro") {
      const salvarC = Array.isArray(dados.salvar) ? dados.salvar.filter((c) => c && c.id) : [];
      const apagar = Array.isArray(dados.apagar) ? dados.apagar.map(String) : [];
      const mudou = new Set([...salvarC.map((c) => c.id), ...apagar]);
      banco.contas = banco.contas.filter((c) => !mudou.has(c.id)).concat(salvarC.map((c) => ({ ...c, por: c.por || quem.u })));
      banco.finVersao++;
      salvar();
      return [200, { ok: true, versao: banco.finVersao }];
    }
    if (r === "POST /orcamentos/renumerar") {
      const docs = Object.entries(banco.docs).map(([id, d]) => {
        const c = d.dados.campos || {};
        const data = dataValida(/^\d{4}-\d{2}-\d{2}$/.test(String(c.data || "")) ? c.data : d.m.dt || String(d.m.a || "").slice(0, 10));
        return { id, d, tipo: tipoValido(d.m.t || c.tipo), data, antigo: String(d.m.n || "") };
      });
      docs.sort((a, b) => a.data.localeCompare(b.data) || sequencia(a.antigo) - sequencia(b.antigo) || String(a.d.m.a).localeCompare(String(b.d.m.a)));
      // Pedidos ficam com o número que já têm (tipo Pedido ou orçamento já aprovado); só os orçamentos são renumerados
      const ehPedido = (x) => x.tipo === "Pedido" || ["Aprovado", "Em produção", "Pronto", "Instalado"].includes(x.d.m.s);
      const ocupados = new Set([...docs.filter(ehPedido).map((x) => x.antigo), ...docs.map((x) => x.d.m.oc).filter(Boolean)]);
      const contagem = {};
      docs.forEach((x) => {
        if (ehPedido(x)) { x.novo = x.antigo; return; }
        const base = baseNumero(x.tipo, x.data);
        do { contagem[base] = (contagem[base] || 0) + 1; x.novo = base + String(contagem[base]).padStart(3, "0"); } while (ocupados.has(x.novo));
      });
      const mudancas = docs.filter((x) => x.novo !== x.antigo);
      if (dados.aplicar) {
        mudancas.forEach((x) => { x.d.dados.campos = { ...(x.d.dados.campos || {}), numero: x.novo }; Object.assign(x.d.m, { n: x.novo, t: x.tipo, dt: x.data }); });
        salvar();
      }
      return [200, { total: docs.length, pedidos: docs.filter(ehPedido).length, aplicado: !!dados.aplicar, mudancas: mudancas.map((x) => ({ id: x.id, tipo: x.tipo, cliente: x.d.m.c || "", data: x.data, de: x.antigo, para: x.novo })) }];
    }
    // Exemplos para aprender a usar (js/exemplos.js): entram e saem só pelo botão
    if (r === "GET /exemplos") return [200, { tem: EXEMPLOS.temNo(banco), vazio: !Object.keys(banco.docs).length && !banco.contas.length && !banco.montagens.length }];
    if (r === "POST /exemplos" || r === "POST /exemplos/remover") {
      if (r === "POST /exemplos/remover") EXEMPLOS.remover(banco);
      else if (!EXEMPLOS.temNo(banco)) EXEMPLOS.carregar(banco, quem.u, proximoNumero);
      banco.finVersao++;
      salvar();
      return [200, { ok: true }];
    }
    if (r === "GET /usuarios") {
      const usuarios = Object.entries(banco.usuarios).map(([email, u]) => ({ email, ativo: u.ativo, criado: u.criado, nome: u.nome || "", papel: papelValido(u.papel) }));
      usuarios.sort((a, b) => a.email.localeCompare(b.email));
      return [200, { usuarios }];
    }
    if (r === "POST /usuarios") {
      const email = String(dados.email || "").trim().toLowerCase();
      const senha = String(dados.senha || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return [400, { erro: "E-mail inválido." }];
      if (senha.length < 10) return [400, { erro: "A senha precisa ter pelo menos 10 caracteres." }];
      const antigo = banco.usuarios[email];
      banco.usuarios[email] = { senha, ativo: true, criado: antigo ? antigo.criado : new Date().toISOString(),
        nome: nomeValido(dados.nome) || (antigo && antigo.nome) || "", papel: papelValido(dados.papel || (antigo && antigo.papel)) };
      salvar();
      return [200, { ok: true, atualizado: !!antigo, papel: banco.usuarios[email].papel }];
    }
    if (r === "POST /usuarios/papel") {
      const u = banco.usuarios[String(dados.email || "").trim().toLowerCase()];
      if (!PAPEIS.includes(dados.papel)) return [400, { erro: "Função inválida." }];
      if (!u) return [404, { erro: "E-mail não encontrado." }];
      u.papel = dados.papel;
      salvar();
      return [200, { ok: true, papel: u.papel }];
    }
    if (r === "POST /usuarios/status") {
      const u = banco.usuarios[String(dados.email || "").trim().toLowerCase()];
      if (!u) return [404, { erro: "E-mail não encontrado." }];
      u.ativo = !!dados.ativo;
      salvar();
      return [200, { ok: true }];
    }
    if (r === "POST /usuarios/remover") {
      delete banco.usuarios[String(dados.email || "").trim().toLowerCase()];
      salvar();
      return [200, { ok: true }];
    }
    return [404, { erro: "Rota não encontrada." }];
  }

  window.demoServidor = {
    // Mesmo formato do api() da versão de verdade: { ...resposta, ok, status }
    async pedir(metodo, rota, corpo, acesso) {
      await new Promise((ok) => setTimeout(ok, 60)); // um pouco de espera, como num servidor
      let status, dados;
      if (rota === "/login" && corpo) {
        const u = String(corpo.usuario || "").trim().toLowerCase();
        const adm = adminDe(u);
        corpo = { usuario: corpo.usuario, senha: corpo.senha, codigo: adm && adm.codigo ? await codigoDaSenha(u, String(corpo.senha || "").trim()) : "" };
      }
      try { [status, dados] = tratar(metodo, rota, corpo ? JSON.parse(JSON.stringify(corpo)) : {}, acesso); }
      catch (e) { console.error(e); status = 500; dados = { erro: "Erro na demonstração. Tente de novo." }; }
      return { ...dados, ok: status >= 200 && status < 300, status };
    },
  };
})();
