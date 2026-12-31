/* =========================================================
   C&R Serviços em Cortinas — "servidor" de mentira, dentro do navegador
   Faz o papel do servidor de acessos da versão de verdade (as mesmas rotas e respostas),
   mas guarda tudo neste aparelho (localStorage). Nada sai do navegador.
   Na primeira visita entra com dados de exemplo (clientes, orçamentos, pedidos, recibos e
   contas a pagar e a receber), sempre com datas perto de hoje, para o painel e o Financeiro
   terem números para mostrar. Para voltar aos dados de exemplo: abra a página com ?reiniciar
   no endereço (ex.: .../orcamento.html?reiniciar).
   Login da demonstração: demo / demo (administrador). Os outros administradores estão em ADMINS, logo abaixo.
   ========================================================= */
(() => {
  const CHAVE = "cerinstala-demo-servidor";
  const VERSAO_DADOS = 6;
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

  // ?reiniciar no endereço: apaga tudo da demonstração neste aparelho e volta aos dados de exemplo
  if (/[?&]reiniciar\b/.test(location.search)) {
    try {
      [localStorage, sessionStorage].forEach((s) => Object.keys(s).filter((k) => k.startsWith("cerinstala-")).forEach((k) => s.removeItem(k)));
    } catch (e) {}
    history.replaceState(null, "", location.pathname + location.hash);
  }

  /* ---------- Datas perto de hoje ---------- */
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const HOJE = new Date();
  HOJE.setHours(12, 0, 0, 0);
  const diasAtras = (n) => { const d = new Date(HOJE); d.setDate(d.getDate() - n); return iso(d); };
  // Dia "dia" do mês "meses" atrás (0 = este mês); dia que ainda não chegou neste mês vira hoje
  function noMes(meses, dia, futuroPode = false) {
    const d = new Date(HOJE.getFullYear(), HOJE.getMonth() - meses, 1, 12);
    const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(dia, ultimo));
    return d > HOJE && !futuroPode ? iso(HOJE) : iso(d);
  }
  const maisDias = (data, n) => { const d = new Date(`${data}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };
  const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");

  /* ---------- Dados de exemplo ----------
     Clientes fictícios. Itens com o nome do modelo e da coleção (modelos.html e js/tabela-tecidos.js).
     total = valor que o gerador calcula para esses itens (conferido no próprio gerador). */
  const CLIENTES = [
    ["Mariana Costa", "Meireles", "(00) 9 8111-2301"],
    ["Rafael Albuquerque", "Centro", "(00) 9 8122-4410"],
    ["Juliana Martins", "Messejana", "(00) 9 8133-5522"],
    ["Pedro Henrique Lima", "Maraponga", "(00) 9 8144-6633"],
    ["Clínica Bem Viver", "Centro", "(00) 3333-1200"],
    ["Fernanda Rocha", "Aldeota", "(00) 9 8155-7744"],
    ["Lucas Andrade", "Jardim América", "(00) 9 8166-8855"],
    ["Patrícia Gomes", "Bela Vista", "(00) 9 8177-9966"],
    ["Escritório Prado & Silva", "Centro", "(00) 3333-4500"],
    ["Camila Ferreira", "Messejana", "(00) 9 8188-1077"],
    ["Bruno Carvalho", "Meireles", "(00) 9 8199-2188"],
    ["Aline Barbosa", "Aldeota", "(00) 9 8211-3299"],
    ["Ricardo Mendes", "Bela Vista", "(00) 9 8222-4300"],
    ["Tatiane Souza", "Jardim América", "(00) 9 8233-5411"],
    ["Gustavo Ribeiro", "Maraponga", "(00) 9 8244-6522"],
    ["Larissa Monteiro", "Centro", "(00) 9 8255-7633"],
  ];
  const IT = {
    linhoSala: { nome: "Cortina de tecido", categoria: "Linho Nix", largura: "3,20", altura: "2,60", ambiente: "Sala" },
    blackoutQuarto: { nome: "Cortina de tecido com blackout", categoria: "Linho Flame Irlandês", largura: "2,40", altura: "2,50", ambiente: "Quarto casal" },
    blackoutFilho: { nome: "Cortina de tecido com blackout", categoria: "Linho Flame Irlandês", largura: "1,80", altura: "2,50", ambiente: "Quarto do filho" },
    roloCozinha: { nome: "Cortina rolô", categoria: "Screen 5%", largura: "1,20", altura: "1,40", ambiente: "Cozinha" },
    roloEscritorio: { nome: "Cortina rolô", categoria: "Screen 3%", largura: "1,60", altura: "1,80", ambiente: "Escritório" },
    roloSala: { nome: "Cortina rolô", categoria: "Screen 1%", largura: "2,80", altura: "2,40", ambiente: "Sala" },
    doubleVision: { nome: "Cortina double vision", categoria: "Double Vision 32mm", largura: "2,00", altura: "2,20", ambiente: "Varanda" },
    romana: { nome: "Cortina romana", categoria: "Screen 5%", largura: "1,50", altura: "1,60", ambiente: "Quarto hóspedes" },
    painel: { nome: "Cortina painel", categoria: "Screen 5%", largura: "3,00", altura: "2,60", ambiente: "Sala de estar" },
    vertical: { nome: "Persiana vertical de PVC", largura: "2,20", altura: "1,60", ambiente: "Recepção" },
    horizontal: { nome: "Persiana horizontal 25 mm", largura: "1,00", altura: "1,20", ambiente: "Banheiro" },
    instalacao: { nome: "Instalação", unitario: "150,00", ambiente: "" },
  };
  const item = (k, qtd = 1) => ({ qtd: String(qtd), ...IT[k] });

  // [meses atrás, dia, tipo, status, cliente, itens, recibos, total, convertido]
  // convertido: pedido que nasceu como orçamento (dias antes da data do pedido)
  // recibos: [dias depois da data do documento, parte, valor, forma, parcelas]
  const P = "Pedido", O = "Orçamento";
  const DOCS = [
    // 5 meses atrás
    [5, 4, O, "Instalado", 0, [item("linhoSala"), item("blackoutQuarto")], [[0, "entrada", 0.5, "Pix"], [14, "restante", 0.5, "Pix"]], 2442.55],
    [5, 9, P, "Instalado", 1, [item("roloCozinha", 2), item("roloEscritorio")], [[0, "total", 1, "Cartão de crédito", 2]], 1363.31],
    [5, 15, O, "Perdido", 2, [item("doubleVision")], [], 1797.05],
    [5, 22, O, "Orçamento", 3, [item("vertical", 2)], [], 1647.36],
    // 4 meses
    [4, 3, P, "Instalado", 4, [item("vertical", 4), item("instalacao")], [[0, "entrada", 0.5, "Dinheiro"], [12, "restante", 0.5, "Pix"]], 3294.72],
    [4, 11, O, "Instalado", 5, [item("painel")], [[0, "total", 1, "Pix"]], 1304.47],
    [4, 18, O, "Perdido", 6, [item("romana", 2)], [], 1402.7],
    [4, 25, P, "Instalado", 7, [item("blackoutQuarto"), item("blackoutFilho")], [[0, "entrada", 0.5, "Pix"], [14, "restante", 0.5, "Pix"]], 2191.27],
    // 3 meses
    [3, 2, O, "Instalado", 8, [item("roloEscritorio", 3)], [[0, "total", 1, "Cartão de crédito", 2]], 2055.97],
    [3, 8, P, "Instalado", 9, [item("linhoSala")], [[0, "entrada", 0.5, "Dinheiro"], [12, "restante", 0.5, "Pix"]], 1190.4, 3],
    [3, 14, O, "Orçamento", 10, [item("doubleVision", 2)], [], 3594.1],
    [3, 20, O, "Perdido", 11, [item("horizontal", 2)], [], 728.01],
    [3, 27, P, "Instalado", 12, [item("roloSala"), item("instalacao")], [[0, "total", 1, "Pix"]], 2132.19],
    // 2 meses
    [2, 5, O, "Instalado", 13, [item("blackoutQuarto")], [[0, "entrada", 0.5, "Pix"], [14, "restante", 0.5, "Pix"]], 1252.15],
    [2, 12, P, "Instalado", 14, [item("painel"), item("roloCozinha")], [[0, "total", 1, "Cartão de crédito", 2]], 1643.46],
    [2, 19, O, "Orçamento", 15, [item("romana")], [], 701.35],
    [2, 26, P, "Instalado", 0, [item("vertical", 3)], [[0, "entrada", 0.5, "Dinheiro"], [12, "restante", 0.5, "Pix"]], 2471.04],
    // Mês passado: pedidos com entrada e restante
    [1, 3, P, "Instalado", 2, [item("linhoSala"), item("blackoutFilho")], [[0, "entrada", 0.5, "Pix"], [20, "restante", 0.5, "Pix"]], 2129.51],
    [1, 9, O, "Aprovado", 6, [item("doubleVision"), item("roloCozinha")], [[0, "total", 1, "Cartão de crédito", 3]], 2136.04],
    [1, 14, O, "Perdido", 3, [item("painel", 2)], [], 2608.94],
    [1, 18, P, "Pronto", 11, [item("blackoutQuarto"), item("roloEscritorio")], [[0, "entrada", 0.5, "Pix"]], 1937.48, 3],
    [1, 24, O, "Orçamento", 10, [item("horizontal", 3)], [], 1092.01],
    [1, 27, P, "Em produção", 13, [item("roloSala"), item("doubleVision")], [[0, "entrada", 0.4, "Dinheiro"]], 3929.24, 3],
    // Este mês
    [0, 1, P, "Instalado", 8, [item("vertical", 2), item("instalacao")], [[0, "total", 1, "Pix"]], 1647.36],
    [0, 2, O, "Aprovado", 15, [item("romana"), item("roloCozinha")], [[0, "entrada", 0.5, "Cartão de débito"]], 1040.34],
    [0, 3, O, "Orçamento", 5, [item("linhoSala"), item("blackoutQuarto")], [], 2442.55],
    [0, 4, P, "Em produção", 7, [item("painel"), item("blackoutFilho")], [[0, "entrada", 0.5, "Pix"]], 2243.59, 3],
    [0, 5, O, "Orçamento", 12, [item("doubleVision", 2)], [], 3594.1],
    [0, 6, P, "Aprovado", 1, [item("roloEscritorio", 2)], [], 1370.65],
    [0, 7, O, "Orçamento", 9, [item("roloSala")], [], 2132.19],
  ];

  // Contas avulsas do Financeiro: [tipo, descrição, categoria, valor, vencimento, pago?, forma]
  function contasExemplo() {
    const c = [];
    for (const m of [3, 2, 1, 0]) {
      const pago = (dia) => m > 0 || noMes(m, dia, true) < iso(HOJE);
      c.push(["pagar", "Aluguel da loja", "Aluguel", 1800, noMes(m, 5, true), pago(5), "Pix"]);
      c.push(["pagar", "Energia", "Água, luz e internet", 285.4 + m * 12, noMes(m, 10, true), pago(10), "Boleto"]);
      c.push(["pagar", "Internet e telefone", "Água, luz e internet", 129.9, noMes(m, 15, true), pago(15), "Débito automático"]);
      c.push(["pagar", "Tecidos e trilhos (fornecedor)", "Fornecedores e materiais", 2350 + m * 180, noMes(m, 8, true), pago(8), "Boleto"]);
      c.push(["pagar", "Combustível das visitas", "Transporte e combustível", 420 - m * 20, noMes(m, 20, true), pago(20), "Cartão de crédito"]);
      c.push(["pagar", "Simples Nacional", "Impostos", 386.5 + m * 9, noMes(m, 20, true), pago(20), "Boleto"]);
      c.push(["pagar", "Anúncios no Instagram", "Marketing", 300, noMes(m, 12, true), pago(12), "Cartão de crédito"]);
    }
    // Este mês: uma conta atrasada, uma que vence hoje e as próximas
    c.push(["pagar", "Fornecedor de motores", "Fornecedores e materiais", 980, diasAtras(3), false, "Boleto"]);
    c.push(["pagar", "Manutenção da furadeira", "Outras despesas", 160, diasAtras(0), false, "Pix"]);
    c.push(["receber", "Manutenção de persiana (Condomínio Solar)", "Serviços e manutenção", 350, diasAtras(5), false, "Pix"]);
    c.push(["receber", "Lavagem de cortinas (Hotel Central)", "Serviços e manutenção", 620, maisDias(iso(HOJE), 6), false, "Pix"]);
    c.push(["receber", "Conserto de rolô (Ana Paula)", "Serviços e manutenção", 180, diasAtras(2), true, "Dinheiro"]);
    return c.map(([tipo, descricao, categoria, valor, venc, pago, forma]) => ({
      id: hex(6), tipo, descricao, categoria, valor: Math.round(valor * 100) / 100, venc,
      pago, pagoEm: pago ? venc : "", forma, obs: "", origem: "", ofxId: "", banco: "",
      criado: new Date(`${venc}T12:00:00`).toISOString(), por: ADMIN.usuario,
    }));
  }

  /* ---------- Guardado neste aparelho ---------- */
  let banco = null;
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(banco)); } catch (e) {} }
  function carregar() {
    if (banco) return banco;
    try { banco = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { banco = null; }
    if (!banco || banco.versao !== VERSAO_DADOS) { banco = criarExemplo(); salvar(); }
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

  // Data de pronto dos pedidos na Produção: um atrasado, um para hoje, uns perto e outros com folga
  const PRAZOS = [-3, 0, 2, 9, 5, -1, 12];
  let prazoVez = 0;
  function prontoExemplo(tipo, status) {
    const naProducao = status === "Aprovado" || status === "Em produção" || (tipo === "Pedido" && status === "Orçamento");
    return naProducao ? maisDias(iso(HOJE), PRAZOS[prazoVez++ % PRAZOS.length]) : "";
  }

  // Instalação agendada (aba Instalação da Produção): o pronto hoje de manhã, os em produção nos próximos dias
  const INSTALACOES = [[0, "manha", "Carlos"], [1, "tarde", "Marcos"], [3, "manha", ""]];
  let instalacaoVez = 0;
  function instalacaoExemplo(status) {
    if (status !== "Pronto" && status !== "Em produção") return { in: "", ip: "", im: "" };
    const [dias, periodo, montador] = INSTALACOES[instalacaoVez++ % INSTALACOES.length];
    return { in: maisDias(iso(HOJE), dias), ip: periodo, im: montador };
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

  function criarExemplo() {
    prazoVez = 0;
    instalacaoVez = 0;
    banco = { versao: VERSAO_DADOS, docs: {}, contas: contasExemplo(), finVersao: 1, usuarios: {}, montagens: [
      // Montagem sem pedido de exemplo (aba Instalação)
      { id: "mexemplo1", cliente: "Patrícia Gomes", telefone: "00987650011", endereco: "Rua das Palmeiras, 45", bairro: "Centro",
        obs: "Montar 2 persianas que a cliente já tem", instalacao: maisDias(iso(HOJE), 1), periodo: "tarde", montador: "Carlos", feita: false },
    ] };
    const ordenados = DOCS.map((d) => ({ d, data: noMes(d[0], d[1]) })).sort((a, b) => a.data.localeCompare(b.data));
    ordenados.forEach(({ d: [, , tipo, status, ci, itens, recibos, total, convertido], data }, i) => {
      const [cliente, bairro, telefone] = CLIENTES[ci];
      const id = hex(8);
      const numero = proximoNumero(tipo, data);
      let somado = 0;
      const lista = recibos.map(([dias, parte, fracao, forma, parcelas]) => {
        const taxas = [0, 3.09, 5.79, 6.09];
        // Restante: o que falta do total (sem sobrar centavo)
        const valor = parte === "restante" ? Math.round((total - somado) * 100) / 100 : Math.round(total * fracao * 100) / 100;
        somado += valor;
        return {
          id: hex(4), numero: numero.replace(/^(ORC|PED) /, "REC "), parte,
          valor, data: [maisDias(data, dias), iso(HOJE)].sort()[0], forma,
          ...(parcelas ? { parcelas, taxa: taxas[parcelas] } : {}),
          referente: `${parte === "entrada" ? "Entrada do" : parte === "restante" ? "Restante do" : "Pagamento do"} ${tipo.toLowerCase()} ${numero}`,
          cliente, em: new Date(`${data}T15:00:00`).toISOString(), por: ADMIN.usuario,
        };
      });
      // Pedido que veio de orçamento: o orçamento é de alguns dias antes, no mês dele
      const dataOrc = convertido ? [maisDias(data, -convertido), data.slice(0, 8) + "01"].sort()[1] : "";
      const origem = convertido ? proximoNumero(O, dataOrc) : "";
      const campos = {
        tipo, numero, data, cliente, telefone, bairro, cidade: "Fortaleza", vendedor: "Ana Souza",
        orcamentoOrigem: origem, convertidoEm: origem ? data : "",
        validade: maisDias(data, 10), previsao: tipo === "Pedido" || status !== "Orçamento" ? maisDias(data, 15) : "",
        recibos: lista.length ? JSON.stringify(lista) : "",
      };
      const atualizado = new Date(Date.now() - (ordenados.length - i) * 36e5).toISOString();
      banco.docs[id] = {
        dados: { campos, itens: itens.map((x) => ({ ...x })) },
        m: { n: numero, t: tipo, c: cliente, b: bairro, v: total, s: status, d: ADMIN.usuario, a: atualizado, x: 0, dt: data, pr: prontoExemplo(tipo, status), ...instalacaoExemplo(status), oc: origem, cv: origem ? data : "" },
      };
    });
    return banco;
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
    // Para conferir os totais dos dados de exemplo (usado só ao preparar a demonstração)
    _exemplo: () => ({ DOCS, IT }),
  };
})();
