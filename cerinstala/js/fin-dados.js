/* =========================================================
   C&R Serviços em Cortinas — dados do Financeiro do painel (sem desenho)
   - Contas a pagar e a receber "avulsas": aluguel, fornecedor, luz, impostos... e entradas que não são
     de pedido. Ficam no servidor (rota /financeiro, só o administrador), numa lista só.
     As vendas continuam vindo dos pedidos: recibos e "falta receber" saem dos documentos (js/orcamento.js).
   - Extrato do banco (arquivo OFX): lido no próprio aparelho (o arquivo não vai para o servidor) e
     conferido com as contas e com os recibos dos pedidos. Só os lançamentos escolhidos viram contas.
   Quem desenha é o js/financeiro.js (e o js/fin-relatorio.js). Este arquivo não mexe na página ao
   carregar: dá para testar no Node.
   Conta: { id, tipo: "pagar" | "receber", descricao, categoria, valor, venc (AAAA-MM-DD), pago, pagoEm,
            forma, obs, origem ("ofx" quando veio do extrato), ofxId, banco, criado, por }
   ========================================================= */
(() => {
  /* ---------- Categorias e formas de pagamento ---------- */
  const CATEGORIAS = {
    pagar: ["Fornecedores e materiais", "Aluguel", "Água, luz e internet", "Salários e comissões", "Instalação e fretes",
      "Impostos", "Tarifas do banco e da maquininha", "Transporte e combustível", "Marketing", "Retirada do dono", "Outras despesas"],
    receber: ["Vendas fora dos pedidos", "Serviços e manutenção", "Rendimentos", "Outras receitas"],
  };
  const OUTRAS = { pagar: "Outras despesas", receber: "Outras receitas" };
  const FORMAS = ["Pix", "Boleto", "Dinheiro", "Cartão de débito", "Cartão de crédito", "Transferência", "Débito automático"];
  // Palavras do extrato (e da descrição) -> categoria. Palavra inteira, sem acento
  const PALAVRAS = {
    pagar: [
      ["Aluguel", ["aluguel", "alugueis", "condominio", "imobiliaria", "locacao"]],
      ["Água, luz e internet", ["enel", "coelce", "cagece", "neoenergia", "coelba", "celpe", "cosern", "equatorial", "energisa", "cemig",
        "copel", "light", "sabesp", "cedae", "compesa", "embasa", "caesb", "brisanet", "claro", "vivo", "tim", "oi fibra", "net servicos",
        "internet", "energia", "agua", "telefone", "telecom", "fibra"]],
      ["Impostos", ["simples nacional", "das simples", "pagamento das", "pgto das", "darf", "gps", "inss", "fgts", "iss", "issqn", "icms",
        "imposto", "impostos", "tributo", "tributos", "receita federal", "sefaz", "prefeitura", "iptu", "ipva", "alvara", "dae", "gare"]],
      ["Tarifas do banco e da maquininha", ["tarifa", "tarifas", "tar", "pacote servicos", "pacote de servicos", "cesta de servicos",
        "anuidade", "iof", "encargos", "juros", "aluguel maquininha", "aluguel pos", "mensalidade maquininha"]],
      ["Salários e comissões", ["salario", "salarios", "folha", "comissao", "comissoes", "ferias", "rescisao", "decimo terceiro", "vale transporte"]],
      ["Instalação e fretes", ["instalacao", "instalador", "instaladores", "frete", "fretes", "transportadora", "correios", "sedex", "entrega",
        "montagem", "motoboy", "lalamove", "loggi"]],
      ["Transporte e combustível", ["uber", "99app", "99pop", "99 tecnologia", "cabify", "indrive", "posto", "auto posto", "shell", "ipiranga",
        "petrobras", "combustivel", "gasolina", "estacionamento", "estapar", "pedagio", "sem parar", "conectcar", "veloe", "detran", "oficina",
        "autopecas", "pneus"]],
      ["Marketing", ["facebook", "facebk", "meta platforms", "instagram", "google ads", "google", "anuncio", "anuncios", "grafica",
        "panfletos", "propaganda", "publicidade", "impulsionamento"]],
      ["Retirada do dono", ["pro labore", "prolabore", "retirada", "distribuicao de lucros"]],
      ["Fornecedores e materiais", ["tecido", "tecidos", "trilho", "trilhos", "persiana", "persianas", "cortina", "cortinas", "aviamento",
        "aviamentos", "varao", "fornecedor", "distribuidora", "atacado", "atacadista", "materiais", "ferragens", "textil", "tecelagem",
        "somfy", "decoracao"]],
    ],
    receber: [
      ["Rendimentos", ["rendimento", "rendimentos", "rend pago", "remuneracao"]],
      ["Serviços e manutenção", ["manutencao", "conserto", "lavagem"]],
      ["Outras receitas", ["estorno", "reembolso", "devolucao", "cashback"]],
    ],
  };
  // Repasse das maquininhas: o dinheiro das vendas no cartão, que já entram pelos recibos dos pedidos
  const MAQUININHAS = ["cielo", "redecard", "rede", "getnet", "stone", "pagseguro", "pagbank", "sumup", "safrapay", "infinitepay",
    "mercado pago", "mercadopago", "ton", "vero", "sicredi maquininha", "bin", "granito", "punto"];
  const INVESTIMENTO = /\b(aplicacao|aplic|resgate|rdb|cdb|lci|lca|poupanca|caixinha|cofrinho|tesouro direto|dinheiro guardado|dinheiro resgatado)\b/;

  /* ---------- Utilidades ---------- */
  const semAcento = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // " pix enviado joao da silva " (para procurar palavras inteiras)
  const textoBusca = (s) => ` ${semAcento(s).replace(/[^a-z0-9]+/g, " ").trim()} `;
  const temPalavra = (t, p) => t.includes(` ${p} `);
  const centavos = (v) => Math.round((Number(v) || 0) * 100);
  const reaisDe = (c) => Math.round(c) / 100;
  const RE_DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  const RE_ID = /^[A-Za-z0-9_-]{1,40}$/;
  const dias = (a, b) => Math.round(Math.abs(new Date(`${a}T12:00:00`) - new Date(`${b}T12:00:00`)) / 86400000);
  // Mesmo dia em outro mês ("31/01" + 1 mês = "28/02")
  function somarMeses(iso, n) {
    const [a, m, d] = iso.split("-").map(Number);
    const ultimo = new Date(a, m - 1 + n + 1, 0).getDate();
    const x = new Date(a, m - 1 + n, Math.min(d, ultimo));
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  }
  function novoId() {
    const r = Math.random().toString(36).slice(2, 10);
    return `c${Date.now().toString(36)}${r}`.slice(0, 24);
  }
  function categoriaPelaDescricao(descricao, tipo) {
    const t = textoBusca(descricao);
    const lista = PALAVRAS[tipo] || [];
    const achada = lista.find(([, palavras]) => palavras.some((p) => temPalavra(t, p)));
    return achada ? achada[0] : OUTRAS[tipo] || "Outras despesas";
  }

  // Conta como o servidor guarda (mesmas regras do worker): campos conferidos e tamanhos limitados
  function limparConta(c) {
    if (!c || !RE_ID.test(String(c.id || ""))) return null;
    const tipo = c.tipo === "receber" ? "receber" : "pagar";
    const valor = reaisDe(centavos(c.valor));
    const venc = RE_DATA.test(c.venc || "") ? c.venc : "";
    if (!(valor > 0 && valor < 1e9) || !venc) return null;
    const pago = !!c.pago;
    const texto = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
    return {
      id: c.id, tipo, descricao: texto(c.descricao, 80) || (tipo === "pagar" ? "Conta a pagar" : "Conta a receber"),
      categoria: texto(c.categoria, 40) || OUTRAS[tipo], valor, venc,
      pago, pagoEm: pago && RE_DATA.test(c.pagoEm || "") ? c.pagoEm : pago ? venc : "",
      forma: texto(c.forma, 30), obs: texto(c.obs, 200), origem: c.origem === "ofx" ? "ofx" : "",
      ofxId: /^[a-z0-9]{1,20}$/.test(c.ofxId || "") ? c.ofxId : "", banco: texto(c.banco, 40),
      criado: texto(c.criado, 30), por: texto(c.por, 80),
    };
  }
  // Situação de uma conta hoje: "paga", "vencida", "hoje" ou "aberta"
  function situacao(c, hojeIso) {
    if (c.pago) return "paga";
    if (c.venc < hojeIso) return "vencida";
    return c.venc === hojeIso ? "hoje" : "aberta";
  }

  /* ---------- Contas no servidor ----------
     GET /financeiro -> { contas, versao }; POST /financeiro { salvar: [conta...], apagar: [id...] }.
     Servidor que ainda não tem a rota (404): semServidor = true, e o Financeiro avisa. */
  const estado = { contas: [], carregado: false, carregando: null, erro: "", semServidor: false };
  function carregarContas(forcar = false) {
    if (estado.carregando) return estado.carregando;
    if (estado.carregado && !forcar) return Promise.resolve({ ok: true });
    estado.carregando = Promise.resolve()
      .then(() => api("GET", "/financeiro"))
      .then((r) => {
        if (r && r.ok) {
          estado.contas = (Array.isArray(r.contas) ? r.contas : []).map(limparConta).filter(Boolean);
          Object.assign(estado, { carregado: true, erro: "", semServidor: false });
        } else if (r && r.status === 404) {
          Object.assign(estado, { carregado: true, erro: "", semServidor: true });
        } else {
          estado.erro = (r && r.erro) || "Não foi possível carregar as contas.";
        }
        return r;
      })
      .catch(() => { estado.erro = "Sem conexão com o servidor. Confira a internet e clique em atualizar."; return { ok: false }; })
      .finally(() => { estado.carregando = null; });
    return estado.carregando;
  }
  async function salvarContas({ salvar = [], apagar = [] } = {}) {
    const limpas = salvar.map(limparConta).filter(Boolean);
    let r;
    try { r = await api("POST", "/financeiro", { salvar: limpas, apagar }); }
    catch (e) { r = { ok: false, erro: "Sem conexão com o servidor. Tente de novo." }; }
    if (!r || !r.ok) {
      if (r && r.status === 404) estado.semServidor = true;
      return { ok: false, erro: (r && r.erro) || "Não foi possível salvar. Tente de novo." };
    }
    const mudou = new Set([...limpas.map((c) => c.id), ...apagar]);
    estado.contas = estado.contas.filter((c) => !mudou.has(c.id)).concat(limpas);
    return { ok: true };
  }

  /* ---------- Extrato do banco (arquivo OFX) ----------
     OFX 1 (SGML): cabeçalho "OFXHEADER:100" e tags de valor que não fecham (<TRNAMT>-50.00).
     OFX 2 (XML): "<?xml ...?><?OFX ...?>" e tudo fechado. Conta corrente (STMTRS) ou cartão (CCSTMTRS).
     Cada lançamento importado guarda ofxId (banco, conta e código do lançamento embaralhados num código curto,
     sem o número da conta): o mesmo arquivo de novo, ou um período que se sobrepõe, não duplica. */
  // Bytes do arquivo -> texto. Muitos bancos gravam em Windows-1252, outros em UTF-8 (o cabeçalho nem sempre diz)
  function textoDoOfx(dados) {
    const b = dados instanceof Uint8Array ? dados : new Uint8Array(dados);
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder("utf-16le").decode(b.subarray(2));
    if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder("utf-16be").decode(b.subarray(2));
    try { return new TextDecoder("utf-8", { fatal: true }).decode(b).replace(/^﻿/, ""); }
    catch (e) { return new TextDecoder("windows-1252").decode(b); }
  }
  const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
  const valorTag = (v) => String(v || "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] !== "#") return ENTIDADES[e.toLowerCase()] !== undefined ? ENTIDADES[e.toLowerCase()] : m;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    })
    .replace(/\s+/g, " ").trim();
  // Valor de uma tag: vai até a próxima tag ou o fim da linha (no OFX 1 as tags de valor não fecham)
  const tag = (bloco, nome) => {
    const m = new RegExp(`<${nome}>\\s*([^<\\r\\n]*)`, "i").exec(bloco);
    return m ? valorTag(m[1]) : "";
  };
  // "20261130120000[-3:BRT]" -> "2026-11-30" (a data como o banco escreveu, sem mexer no fuso)
  const dataOfx = (v) => {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(String(v || "").trim());
    if (!m) return "";
    const iso = `${m[1]}-${m[2]}-${m[3]}`;
    return RE_DATA.test(iso) ? iso : "";
  };
  // "-50.00", "-50,00", "1.234,56", "+200": o último ponto ou vírgula é o dos centavos
  const valorOfx = (v) => {
    const s = String(v || "").replace(/\s/g, "");
    if (!/^[+-]?(\d|[.,]\d)[\d.,]*$/.test(s)) return NaN;
    const i = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
    const n = Number(i < 0 ? s : `${s.slice(0, i).replace(/[.,]/g, "")}.${s.slice(i + 1)}`);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  };
  // Texto todo em maiúsculas fica mais fácil de ler: "PIX ENVIADO JOAO DA SILVA" -> "Pix Enviado Joao da Silva"
  const capitalizar = (p) => (p === p.toUpperCase() && /\p{Lu}/u.test(p)
    ? p.toLowerCase().replace(/(^|[\s(/*&-])(\p{L})/gu, (m, a, l) => a + l.toUpperCase())
      .replace(/ (D[aeo]s?|E|Em|N[ao]s?|Para|Por|Com)(?= )/g, (m) => m.toLowerCase())
    : p);
  const BANCOS = { 1: "Banco do Brasil", 4: "Banco do Nordeste", 33: "Santander", 41: "Banrisul", 70: "BRB", 77: "Inter", 104: "Caixa",
    197: "Stone", 208: "BTG Pactual", 212: "Banco Original", 237: "Bradesco", 260: "Nubank", 290: "PagBank", 323: "Mercado Pago",
    336: "C6 Bank", 341: "Itaú", 380: "PicPay", 403: "Cora", 422: "Safra", 655: "Neon", 748: "Sicredi", 756: "Sicoob" };
  const nomeBanco = (id, org, cartao) => {
    const nome = (/^\d{1,4}$/.test(id) && BANCOS[Number(id)]) || capitalizar(org) || "Banco";
    return cartao ? `Cartão ${nome}` : nome;
  };
  // Débito, tarifa, saque...: no banco que manda todos os valores positivos, é o tipo que diz o que saiu
  const SAIDAS = ["DEBIT", "PAYMENT", "FEE", "SRVCHG", "ATM", "POS", "CHECK", "DIRECTDEBIT", "CASH"];

  // Texto do arquivo -> { contas: [{ banco, bancoId, conta, cartao, de, ate, linhas: [{ data, valor, fitid, nome, memo, tipo }] }] }
  // (valor negativo = saiu dinheiro). Devolve null se não for OFX.
  function lerOfx(texto) {
    const s = String(texto || "");
    const ini = s.search(/<OFX>/i);
    if (ini < 0) return null;
    const corpo = s.slice(ini);
    const fi = (corpo.match(/<FI>[\s\S]*?(?:<\/FI>|<\/SONRS>|$)/i) || [""])[0];
    const org = tag(fi, "ORG"), fid = tag(fi, "FID");
    let blocos = [...corpo.matchAll(/<(CC)?STMTRS>([\s\S]*?)<\/(?:CC)?STMTRS>/gi)].map((m) => ({ cartao: !!m[1], txt: m[2] }));
    if (!blocos.length) blocos = [{ cartao: /<CCSTMTRS>/i.test(corpo), txt: corpo }];
    const contas = blocos.map(({ cartao, txt }) => {
      const bancoId = tag(txt, "BANKID") || fid;
      const lista = (txt.match(/<BANKTRANLIST>[\s\S]*?(?:<\/BANKTRANLIST>|$)/i) || [txt])[0];
      const linhas = [...lista.matchAll(/<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/gi)].map((m) => ({
        tipo: tag(m[1], "TRNTYPE").toUpperCase(),
        data: dataOfx(tag(m[1], "DTPOSTED") || tag(m[1], "DTUSER") || tag(m[1], "DTAVAIL")),
        valor: valorOfx(tag(m[1], "TRNAMT")),
        fitid: tag(m[1], "FITID"),
        nome: tag(m[1], "NAME"),
        memo: tag(m[1], "MEMO"),
      })).filter((l) => l.data && Number.isFinite(l.valor) && l.valor !== 0);
      // Tudo positivo: o tipo (DEBIT...) diz o que saiu. No cartão sem tipo, tudo é compra, menos pagamento e estorno
      if (!linhas.some((l) => l.valor < 0)) {
        if (linhas.some((l) => SAIDAS.includes(l.tipo))) linhas.forEach((l) => { if (SAIDAS.includes(l.tipo)) l.valor = -l.valor; });
        else if (cartao) linhas.forEach((l) => { if (!/pagamento|pagto|pgto|estorno|credito/.test(semAcento(`${l.memo} ${l.nome}`))) l.valor = -l.valor; });
      }
      const datas = linhas.map((l) => l.data).sort();
      return {
        cartao, bancoId, conta: tag(txt, "ACCTID"), banco: nomeBanco(bancoId, org, cartao),
        de: dataOfx(tag(lista, "DTSTART")) || datas[0] || "",
        ate: dataOfx(tag(lista, "DTEND")) || datas[datas.length - 1] || "",
        linhas,
      };
    });
    return { contas };
  }

  // Descrição do lançamento: NAME e MEMO do banco, sem CPF, agência, conta, data e hora repetidas
  function descricaoOfx(nome, memo) {
    const a = String(nome || "").trim(), b = String(memo || "").trim();
    let d = !a ? b : !b ? a : semAcento(b).includes(semAcento(a)) ? b : semAcento(a).includes(semAcento(b)) ? a : `${a} - ${b}`;
    d = d.replace(/[•*x]{3}\.?\d{3}\.?\d{3}-?[•*x]{2}/gi, " ")
      .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, " ")
      .replace(/\bag[eê]ncia:?\s*[\d-]+|\bconta:?\s*[\d-]+|\(\d{3,4}\)/gi, " ")
      .replace(/\b\d{2}\/\d{2}(\/\d{2,4})?\s+\d{2}:\d{2}(:\d{2})?\b|\b\d{2}\/\d{2}\/\d{2,4}\b|\b\d{2}:\d{2}(:\d{2})?\b/g, " ");
    const partes = d.split(/\s[–-]\s/).map((p) => p.replace(/^[\s–-]+|[\s–-]+$/g, "").replace(/\s+/g, " ")).filter(Boolean);
    // O banco do outro lado do Pix ("NU PAGAMENTOS - IP", "BCO BRADESCO S.A.") só ocupa espaço
    const uteis = partes.filter((p, i) => i < 2 || !/^(ip|s\.?\/?a\.?)$|\b(pagamentos|banco|bco|bank|s\.a)\b/i.test(p));
    return (uteis.map(capitalizar).join(" - ") || "Lançamento do banco").slice(0, 80);
  }
  // Forma de pagamento pelo texto do banco
  function formaOfx(descricao, cartao) {
    const t = textoBusca(descricao);
    if (cartao) return "Cartão de crédito";
    if (temPalavra(t, "pix")) return "Pix";
    if (/ (boleto|pagto titulo|pagamento titulo|pag titulo|cobranca) /.test(t)) return "Boleto";
    if (/ (ted|doc|transf|transferencia) /.test(t)) return "Transferência";
    if (/ (saque|deposito) /.test(t)) return "Dinheiro";
    if (/ (compra cartao deb|cartao deb|debito visa|debito master|compra no debito|elo debito) /.test(t)) return "Cartão de débito";
    if (/ (tarifa|tar|debito automatico|deb aut|iof|juros) /.test(t)) return "Débito automático";
    return "";
  }

  // Código curto e estável a partir de um texto (cyrb53): o ofxId não guarda o número da conta
  function codigoOfx(s) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  const ddmm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const brl = (v) => `R$ ${reaisDe(centavos(v)).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
  // O nome do cliente aparece na descrição? ("Pix Recebido Marcos Vieira" e "Marcos Vieira"): duas palavras do nome
  const PEQUENAS = new Set(["da", "de", "do", "das", "dos", "e"]);
  function nomeNaDescricao(cliente, descricao) {
    const t = textoBusca(descricao);
    const partes = semAcento(cliente).split(/[^a-z]+/).filter((p) => p.length >= 3 && !PEQUENAS.has(p));
    if (!partes.length) return false;
    const achadas = partes.filter((p) => temPalavra(t, p)).length;
    return partes.length === 1 ? achadas === 1 && partes[0].length >= 5 : achadas >= 2;
  }

  /* Junta o arquivo com o que já existe e diz o que fazer com cada linha:
     dados = { contas, recibos: [{ id, docId, rotulo, cliente, data, valor, forma }], pedidos: [{ docId, rotulo, cliente, falta }] }
     Saída (dinheiro que saiu):
      - conta a pagar em aberto com o mesmo valor, até 5 dias do vencimento: fica paga (alvo), sem lançar outra
      - conta já paga com o mesmo valor, até 3 dias: "parece já estar lançada", desmarcada
      - aplicação (investimento): desmarcada; o resto entra como conta paga, com a categoria adivinhada
     Entrada (dinheiro que entrou):
      - conta a receber em aberto igual: fica recebida (alvo); já recebida igual: desmarcada
      - pagamento da fatura (no extrato do cartão) e resgate: desmarcados
      - igual a um recibo de pedido (Pix ou transferência, até 3 dias): "já está nos recibos", desmarcada
      - repasse da maquininha: desmarcado (as vendas no cartão já estão nos recibos)
      - pode ser de um pedido que falta receber (mesmo valor do que falta, ou o nome do cliente): desmarcada,
        com o botão "Registrar no pedido"; rendimento e estorno entram; o resto vem desmarcado, perguntando */
  function montarExtrato(ofx, dados = {}) {
    const contas = dados.contas || [], recibos = dados.recibos || [], pedidos = dados.pedidos || [];
    const jaTem = new Set(contas.map((c) => c.ofxId).filter(Boolean));
    // A categoria que ficou num lançamento do banco vale para o próximo com a mesma descrição
    const aprendidas = new Map();
    contas.forEach((c) => { if (c.origem === "ofx" && !aprendidas.has(semAcento(c.descricao))) aprendidas.set(semAcento(c.descricao), c); });
    const usadas = new Set(), recibosUsados = new Set(), pedidosUsados = new Set();
    const linhas = [];
    let jaImportados = 0, total = 0;
    ofx.contas.forEach((c) => {
      const vezes = {};
      c.linhas.forEach((l) => {
        total++;
        // Banco que repete o FITID: a data, o valor e a ordem no arquivo separam um do outro
        const base = [c.bancoId, c.conta, l.fitid, l.data, l.valor, l.fitid ? "" : `${l.memo}|${l.nome}`].join("|");
        vezes[base] = (vezes[base] || 0) + 1;
        const ofxId = codigoOfx(`${base}|${vezes[base]}`);
        if (jaTem.has(ofxId)) { jaImportados++; return; }
        const entrada = l.valor > 0, valor = Math.abs(l.valor), descricao = descricaoOfx(l.nome, l.memo);
        const tipo = entrada ? "receber" : "pagar";
        const t = textoBusca(descricao);
        const visto = aprendidas.get(semAcento(descricao));
        const linha = {
          ofxId, data: l.data, valor, entrada, tipo, descricao, banco: c.banco, cartao: c.cartao, forma: formaOfx(descricao, c.cartao),
          categoria: visto && visto.tipo === tipo ? visto.categoria : categoriaPelaDescricao(descricao, tipo),
          marcado: true, aviso: "", tom: "", alvo: null, parecida: null, recibo: null, pedido: null,
        };
        const mesmas = contas.filter((x) => x.tipo === tipo && centavos(x.valor) === centavos(valor) && !usadas.has(x.id));
        const perto = (limite, filtro, dataDe) => mesmas.filter(filtro).map((x) => [x, dias(dataDe(x), l.data)])
          .filter(([, d]) => d <= limite).sort((a, b) => a[1] - b[1]).map(([x]) => x)[0] || null;
        linha.alvo = perto(5, (x) => !x.pago && !x.ofxId, (x) => x.venc);
        if (!linha.alvo) linha.parecida = perto(3, (x) => x.pago && (!x.ofxId || x.pagoEm === l.data), (x) => x.pagoEm || x.venc);
        const investimento = INVESTIMENTO.test(t) && !/ (rendimento|rendimentos|juros|dividendo) /.test(t);
        if (linha.alvo) {
          usadas.add(linha.alvo.id);
          linha.tom = "ok";
          linha.aviso = `Fica ${entrada ? "recebida" : "paga"} a conta "${linha.alvo.descricao}" (vence ${ddmm(linha.alvo.venc)}), sem lançar outra.`;
        } else if (linha.parecida) {
          usadas.add(linha.parecida.id);
          linha.marcado = false;
          linha.aviso = `Parece já estar lançada: "${linha.parecida.descricao}", ${entrada ? "recebida" : "paga"} em ${ddmm(linha.parecida.pagoEm || linha.parecida.venc)}. Por isso veio desmarcada.`;
        } else if (c.cartao && entrada && /pagamento|pagto|pgto/.test(t)) {
          linha.marcado = false;
          linha.aviso = "Pagamento da fatura: fica de fora para não contar duas vezes (as compras do cartão já estão aqui).";
        } else if (investimento) {
          linha.marcado = false;
          linha.aviso = "Dinheiro guardado ou resgatado (investimento): não é gasto nem ganho, por isso veio desmarcado.";
        } else if (entrada) {
          const recibo = recibos.filter((r) => !recibosUsados.has(r.id) && centavos(r.valor) === centavos(valor)
            && !/cart[aã]o/i.test(r.forma || "") && dias(r.data, l.data) <= 3)
            .sort((a, b) => dias(a.data, l.data) - dias(b.data, l.data))[0];
          const pedido = !recibo && pedidos.filter((p) => !pedidosUsados.has(p.docId) && p.falta > 0
            && (centavos(p.falta) === centavos(valor) || (valor < p.falta + 0.005 && nomeNaDescricao(p.cliente, descricao))))
            .sort((a, b) => Number(centavos(b.falta) === centavos(valor)) - Number(centavos(a.falta) === centavos(valor)))[0];
          if (recibo) {
            recibosUsados.add(recibo.id);
            linha.recibo = recibo;
            linha.marcado = false;
            linha.aviso = `Já está nos recibos: ${recibo.rotulo}${recibo.cliente ? ` (${recibo.cliente})` : ""}, ${ddmm(recibo.data)}. Por isso veio desmarcada.`;
          } else if (MAQUININHAS.some((p) => temPalavra(t, p))) {
            linha.marcado = false;
            linha.aviso = "Repasse da maquininha: as vendas no cartão já entram pelos recibos dos pedidos, por isso veio desmarcado.";
          } else if (pedido) {
            pedidosUsados.add(pedido.docId);
            linha.pedido = pedido;
            linha.marcado = false;
            linha.aviso = `Pode ser do ${pedido.rotulo}${pedido.cliente ? ` (${pedido.cliente})` : ""}, que tem ${brl(pedido.falta)} a receber. ` +
              "Se for, registre no pedido (o recibo fica guardado lá) e deixe esta desmarcada.";
          } else if (/ (rendimento|rendimentos|rend pago|juros|estorno|reembolso|devolucao|cashback) /.test(t)) {
            linha.aviso = "";
          } else {
            linha.marcado = false;
            linha.aviso = "Entrada sem recibo. Se for de um pedido, registre no pedido; se for outra coisa, marque para lançar.";
          }
        } else if (!c.cartao && / fatura /.test(t)) {
          linha.aviso = "Fatura do cartão: se também importar o extrato do cartão, desmarque esta para não contar duas vezes.";
        }
        linhas.push(linha);
      });
    });
    linhas.sort((x, y) => (x.data < y.data ? 1 : x.data > y.data ? -1 : 0));
    const bancos = [...new Set(ofx.contas.map((c) => c.banco))];
    const de = ofx.contas.map((c) => c.de).filter(Boolean).sort()[0] || "";
    const ate = ofx.contas.map((c) => c.ate).filter(Boolean).sort().pop() || "";
    return { banco: bancos.join(" e "), varias: bancos.length > 1, de, ate, total, jaImportados, linhas };
  }
  // Quanto vai entrar com o que está marcado
  function contarExtrato(ex) {
    const marcadas = ex.linhas.filter((l) => l.marcado);
    const novas = marcadas.filter((l) => !l.alvo);
    const soma = (lista) => reaisDe(lista.reduce((s, l) => s + centavos(l.valor), 0));
    return {
      marcadas: marcadas.length, novas: novas.length, baixas: marcadas.length - novas.length,
      entradas: soma(novas.filter((l) => l.entrada)), saidas: soma(novas.filter((l) => !l.entrada)),
    };
  }
  // Linhas marcadas -> contas para salvar (as novas, já pagas, e as que ficam pagas)
  function contasDoExtrato(ex, { agora, por } = {}) {
    return ex.linhas.filter((l) => l.marcado).map((l) => (l.alvo
      ? { ...l.alvo, pago: true, pagoEm: l.data, forma: l.forma || l.alvo.forma, ofxId: l.ofxId, banco: l.banco }
      : {
        id: novoId(), tipo: l.tipo, descricao: l.descricao, categoria: l.categoria, valor: l.valor, venc: l.data, pago: true, pagoEm: l.data,
        forma: l.forma, obs: "", origem: "ofx", ofxId: l.ofxId, banco: l.banco, criado: agora || "", por: por || "",
      }));
  }

  window.finDados = {
    CATEGORIAS, OUTRAS, FORMAS, estado, carregarContas, salvarContas, limparConta, situacao, novoId, somarMeses, dias,
    categoriaPelaDescricao, textoDoOfx, lerOfx, descricaoOfx, formaOfx, codigoOfx, montarExtrato, contarExtrato, contasDoExtrato,
  };
})();
