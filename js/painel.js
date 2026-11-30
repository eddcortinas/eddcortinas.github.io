/* =========================================================
   EDD Cortinas — menu e painel do gerador de orçamento
   - Menu lateral e troca de telas: Painel, Gerador, Orçamentos e Clientes
   - Painel "Comercial": cartões do mês (pedidos, orçamentos e convertidos) e gráfico do ano
   - Painel "Produção": pedidos por etapa (a produzir, em produção, pronto e instalado)
   - Clientes: cadastro tirado dos orçamentos e pedidos salvos
   Os números vêm da mesma lista de "Meus orçamentos" (js/orcamento.js: orcamentosSalvos,
   clientes, mesDe, nomeMes, api...). Este arquivo carrega antes do gerador e só usa essas
   coisas depois que a página abriu. Para o gerador ficam: mostrarTela, mostrarUsuario,
   abrirTelaInicial, atualizarPainel, avisoTela e telaVisivel.
   ========================================================= */
(() => {
  const app = document.querySelector("#app");
  const botaoMenu = document.querySelector("#abrir-menu");
  const fundoMenu = document.querySelector("#menu-fundo");
  const telaPainel = document.querySelector("#tela-painel");
  const areaGrafico = document.querySelector("#grafico-area");
  const caixaTabela = document.querySelector("#grafico-tabela");
  const selMes = document.querySelector("#painel-mes");
  const selDono = document.querySelector("#painel-dono");
  const botaoAtualizar = document.querySelector("#painel-atualizar");
  const botaoTabela = document.querySelector("#grafico-alternar");
  const botaoBaixar = document.querySelector("#grafico-baixar");
  const buscaClientesTela = document.querySelector("#busca-clientes");
  const telaCelular = window.matchMedia("(max-width: 900px)");
  const CHAVE_TELA = "edd-orcamento-tela";
  const CHAVE_MENU = "edd-orcamento-menu-largo";
  const TELAS = ["painel", "orcamento", "lista", "clientes"];

  let telaAtual = "";
  let aba = "comercial";
  let mesPainel = "";      // "2026-11" (o mês dos cartões e do destaque no gráfico)
  let donoPainel = "";     // "" = todos
  let mesesPainel = [];    // meses que aparecem na escolha de mês
  let verTabela = false;
  let grafico = null;      // { ano, dados, ate, sel } do último desenho
  let larguraGrafico = 0;
  let ultimaBusca = 0;
  let buscando = null;

  /* ---------- Menu lateral ---------- */
  const menuAberto = () => app.classList.contains("menu-aberto");
  function abrirMenu(abrir) {
    if (!telaCelular.matches) abrir = false;
    app.classList.toggle("menu-aberto", abrir);
    fundoMenu.hidden = !abrir;
    if (telaCelular.matches) botaoMenu.setAttribute("aria-expanded", String(abrir));
  }
  try { if (localStorage.getItem(CHAVE_MENU)) app.classList.add("menu-largo"); } catch (e) {}
  function marcarBotaoMenu() {
    botaoMenu.setAttribute("aria-expanded", String(telaCelular.matches ? menuAberto() : app.classList.contains("menu-largo")));
    botaoMenu.setAttribute("aria-label", telaCelular.matches ? "Abrir ou fechar o menu" : "Mostrar ou esconder o nome dos itens do menu");
  }
  marcarBotaoMenu();
  botaoMenu.addEventListener("click", () => {
    if (telaCelular.matches) return abrirMenu(!menuAberto());
    // Computador: menu estreito (ícone com o nome embaixo) ou largo (nome ao lado)
    const largo = !app.classList.contains("menu-largo");
    app.classList.toggle("menu-largo", largo);
    try { localStorage.setItem(CHAVE_MENU, largo ? "1" : ""); } catch (e) {}
    marcarBotaoMenu();
  });
  fundoMenu.addEventListener("click", () => abrirMenu(false));
  telaCelular.addEventListener("change", () => { abrirMenu(false); marcarBotaoMenu(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menuAberto()) { abrirMenu(false); botaoMenu.focus(); }
  });
  document.querySelectorAll(".menu [data-tela]").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.tela)));
  // Acessos e Sair (tratados no gerador) também fecham o menu do celular
  document.querySelectorAll(".menu__item:not([data-tela])").forEach((b) => b.addEventListener("click", () => abrirMenu(false)));
  // Saiu: quem entrar de novo começa pelo painel
  document.querySelector("#sair").addEventListener("click", () => { try { sessionStorage.removeItem(CHAVE_TELA); } catch (e) {} });
  document.querySelectorAll("[data-ir]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.ir === "lista") abrirListaCom();
    else irPara(b.dataset.ir);
  }));

  function irPara(destino) {
    if (destino === "producao") return mostrarTela("painel", { aba: "producao" });
    if (destino === "painel") return mostrarTela("painel", { aba: "comercial" });
    if (destino === "recibo") {
      mostrarTela("orcamento", { rolar: false });
      document.querySelector("#bloco-recibo").scrollIntoView({ block: "start" });
      return;
    }
    mostrarTela(destino);
  }

  /* ---------- Troca de tela ---------- */
  function mostrarTela(nome, { aba: novaAba, rolar = true } = {}) {
    if (!TELAS.includes(nome)) nome = "painel";
    if (novaAba) aba = novaAba === "producao" ? "producao" : "comercial";
    document.querySelectorAll("[data-tela-corpo]").forEach((s) => { s.hidden = s.dataset.telaCorpo !== nome; });
    telaAtual = nome;
    marcarMenu();
    abrirMenu(false);
    if (nome === "painel") { mostrarAba(aba); garantirDados(); }
    if (nome === "clientes") { desenharClientes(); garantirDados(); }
    if (nome === "lista") { avisoLista(""); carregarLista(); }
    if (rolar) window.scrollTo({ top: 0 });
  }
  // Item do menu marcado e tela guardada (recarregar a página volta para a mesma tela)
  function marcarMenu() {
    const marcado = telaAtual === "painel" && aba === "producao" ? "producao" : telaAtual;
    document.querySelectorAll(".menu [data-tela]").forEach((b) => {
      if (b.dataset.tela === marcado) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    try { sessionStorage.setItem(CHAVE_TELA, marcado); } catch (e) {}
  }
  // Primeira tela depois de entrar: link de pedido do site abre o gerador; senão, a última tela ou o painel
  function abrirTelaInicial() {
    let t = "";
    try { t = sessionStorage.getItem(CHAVE_TELA) || ""; } catch (e) {}
    if (lerPedidoDoLink()) t = "orcamento";
    if (t === "producao") mostrarTela("painel", { aba: "producao" });
    else mostrarTela(t || "painel");
  }
  // Nome de quem entrou, no topo e no menu do celular
  function mostrarUsuario(adm, usuario) {
    document.querySelectorAll(".usuario-nome").forEach((e) => {
      e.textContent = usuario || "";
      e.style.textTransform = adm ? "" : "none";
    });
    document.querySelectorAll(".usuario-papel").forEach((e) => { e.textContent = adm ? "· Administrador" : ""; });
  }
  // Recado na tela que está aberta
  function avisoTela(texto, ok) {
    if (telaAtual === "lista") return avisoLista(texto, ok);
    const alvo = document.querySelector(telaAtual === "clientes" ? "#clientes-msg" : "#painel-msg");
    if (telaAtual === "orcamento") return aviso(texto, ok ? undefined : "");
    alvo.textContent = texto;
    alvo.style.color = ok ? "#1f6b33" : "";
    alvo.hidden = !texto;
  }
  // Abre "Meus orçamentos" já filtrado (ex.: os documentos de um cliente)
  function abrirListaCom({ busca = "", status = "", tipo = "" } = {}) {
    document.querySelector("#busca-orc").value = busca;
    document.querySelector("#filtro-status").value = status;
    document.querySelector("#filtro-tipo").value = tipo;
    document.querySelector("#filtro-mes").value = "";
    document.querySelector("#ver-arquivados").checked = false;
    mostrarTela("lista");
  }

  /* ---------- Dados do painel ---------- */
  // Busca a lista no servidor quando falta, ou quando a última busca tem mais de 1 minuto
  function garantirDados(forcar = false) {
    atualizarPainel();
    if (buscando || (!forcar && salvosCarregados && Date.now() - ultimaBusca < 60000)) return buscando;
    telaPainel.classList.add("painel__carregando");
    botaoAtualizar.classList.add("girando");
    buscando = carregarSalvos()
      .then((r) => {
        if (r && r.ok) { ultimaBusca = Date.now(); if (document.querySelector("#painel-msg").textContent.startsWith("Não")) avisoTela(""); }
        else avisoTela((r && r.erro) || "Não foi possível carregar os números. Confira a internet e clique em atualizar.");
      })
      .finally(() => {
        buscando = null;
        telaPainel.classList.remove("painel__carregando");
        botaoAtualizar.classList.remove("girando");
        atualizarPainel();
      });
    return buscando;
  }
  botaoAtualizar.addEventListener("click", () => garantirDados(true));

  const docsDoPainel = () => (salvosCarregados ? orcamentosSalvos : [])
    .filter((o) => !o.arquivado && (!donoPainel || o.dono === donoPainel));
  const STATUS_CONVERTIDO = ["Aprovado", "Em produção", "Pronto", "Instalado"];
  const somaTotais = (lista) => lista.reduce((t, o) => t + (Number(o.total) || 0), 0);
  const mesHoje = () => hoje().slice(0, 7);
  const doisDigitos = (n) => String(n).padStart(2, "0");
  function somarMes(mes, n) {
    const [a, m] = mes.split("-").map(Number);
    const d = new Date(a, m - 1 + n, 1);
    return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}`;
  }
  // "Novembro" no ano de hoje; "Novembro de 2025" em outro ano
  const rotuloMes = (mes) => (mes.slice(0, 4) === mesHoje().slice(0, 4) ? nomeMes(mes).replace(/ de \d{4}$/, "") : nomeMes(mes));
  // Pedidos, orçamentos e orçamentos convertidos (aprovados) de um mês: quantidade e valor
  function numerosDoMes(docs, mes) {
    const doMes = docs.filter((o) => mesDe(o) === mes);
    const ped = doMes.filter((o) => o.tipo === "Pedido");
    const orc = doMes.filter((o) => o.tipo !== "Pedido");
    const conv = orc.filter((o) => STATUS_CONVERTIDO.includes(o.status));
    return {
      ped: { qtd: ped.length, valor: somaTotais(ped) },
      orc: { qtd: orc.length, valor: somaTotais(orc) },
      conv: { qtd: conv.length, valor: somaTotais(conv) },
    };
  }

  // Redesenha o que estiver aberto (o gerador chama depois de buscar a lista no servidor)
  function atualizarPainel() {
    if (telaAtual === "painel") desenharPainel();
    if (telaAtual === "clientes") desenharClientes();
  }
  function desenharPainel() {
    montarFiltros();
    const docs = docsDoPainel();
    if (aba === "comercial") {
      desenharCartoes(docs);
      desenharGrafico(docs);
      desenharUltimos(docs);
    } else {
      desenharProducao(docs);
    }
  }

  // Escolha do mês (do primeiro documento até hoje) e de quem fez (só aparece com mais de uma pessoa)
  function montarFiltros() {
    const todos = salvosCarregados ? orcamentosSalvos.filter((o) => !o.arquivado) : [];
    const atual = mesHoje();
    const meses = todos.map(mesDe).filter((m) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(m)).sort();
    const primeiro = meses.length && meses[0] < atual ? meses[0] : atual;
    const ultimo = meses.length && meses[meses.length - 1] > atual ? meses[meses.length - 1] : atual;
    mesesPainel = [];
    for (let m = ultimo; m >= primeiro && mesesPainel.length < 120; m = somarMes(m, -1)) mesesPainel.push(m);
    if (!mesesPainel.includes(mesPainel)) mesPainel = atual;
    const chave = mesesPainel.join(",");
    if (selMes.dataset.chave !== chave) {
      selMes.replaceChildren(...mesesPainel.map((m) => new Option(nomeMes(m), m)));
      selMes.dataset.chave = chave;
    }
    selMes.value = mesPainel;
    const donos = [...new Set(todos.map((o) => o.dono).filter(Boolean))].sort();
    document.querySelector("#campo-painel-dono").hidden = donos.length < 2;
    if (!donos.includes(donoPainel)) donoPainel = "";
    const chaveDonos = donos.join(",");
    if (selDono.dataset.chave !== chaveDonos) {
      selDono.replaceChildren(new Option("Todos", ""), ...donos.map((d) => new Option(d, d)));
      selDono.dataset.chave = chaveDonos;
    }
    selDono.value = donoPainel;
    document.querySelector("#campo-painel-mes").hidden = aba !== "comercial";
  }
  selMes.addEventListener("change", () => { mesPainel = selMes.value; desenharPainel(); });
  selDono.addEventListener("change", () => { donoPainel = selDono.value; desenharPainel(); });

  // Abas Comercial e Produção (setas do teclado também trocam)
  function mostrarAba(nome) {
    aba = nome === "producao" ? "producao" : "comercial";
    document.querySelectorAll(".aba").forEach((b) => {
      const sim = b.dataset.aba === aba;
      b.setAttribute("aria-selected", String(sim));
      b.tabIndex = sim ? 0 : -1;
    });
    document.querySelector("#painel-comercial").hidden = aba !== "comercial";
    document.querySelector("#painel-producao").hidden = aba !== "producao";
    document.querySelector("#campo-painel-mes").hidden = aba !== "comercial";
    marcarMenu();
  }
  document.querySelectorAll(".aba").forEach((b) => {
    b.addEventListener("click", () => mostrarTela("painel", { aba: b.dataset.aba, rolar: false }));
    b.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const outra = document.querySelector(`.aba:not([data-aba="${b.dataset.aba}"])`);
      mostrarTela("painel", { aba: outra.dataset.aba, rolar: false });
      outra.focus();
    });
  });

  /* ---------- Cartões do mês ---------- */
  function desenharCartoes(docs) {
    const n = numerosDoMes(docs, mesPainel);
    const pronto = salvosCarregados;
    const por = (id, texto) => { document.querySelector(id).textContent = texto; };
    document.querySelectorAll("[data-kpi-mes]").forEach((e) => { e.textContent = rotuloMes(mesPainel); });
    por("#kpi-ped-valor", pronto ? reais.format(n.ped.valor) : "-");
    por("#kpi-ped-qtd", `QTD ${pronto ? n.ped.qtd : "-"}`);
    por("#kpi-orc-valor", pronto ? reais.format(n.orc.valor) : "-");
    por("#kpi-orc-qtd", `QTD ${pronto ? n.orc.qtd : "-"}`);
    por("#kpi-conv-qtd", pronto ? String(n.conv.qtd) : "-");
    const pct = n.orc.qtd ? Math.round((n.conv.qtd / n.orc.qtd) * 100) : 0;
    por("#kpi-conv-sub", !pronto || !n.orc.qtd ? "Orçamentos aprovados"
      : `${n.conv.qtd === 1 ? "Orçamento aprovado" : "Orçamentos aprovados"} (${pct}%) · ${reais.format(n.conv.valor)}`);
  }

  /* ---------- Gráfico do ano (linhas suaves, um ponto por mês) ---------- */
  const SERIES = [
    { chave: "ped", nome: "Pedidos", cor: "#6a4ce2", tinta: "#ffffff", um: "pedido", varios: "pedidos" },
    { chave: "orc", nome: "Orçamentos", cor: "#00b894", tinta: "#1f2523", um: "orçamento", varios: "orçamentos" },
    { chave: "conv", nome: "Orç. convertidos", cor: "#f47230", tinta: "#1f2523", um: "convertido", varios: "convertidos" },
  ];
  const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const NS = "http://www.w3.org/2000/svg";
  const FONTE = "Manrope, Arial, sans-serif";
  const um = (v) => Math.round(v * 10) / 10;
  function el(tag, attrs, pai) {
    const e = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v));
    if (pai) pai.appendChild(e);
    return e;
  }
  function texto(conteudo, attrs, pai) {
    const t = el("text", { "font-family": FONTE, ...attrs }, pai);
    t.textContent = conteudo;
    return t;
  }
  const medidor = document.createElement("canvas").getContext("2d");
  function larguraTexto(t, fonte) {
    medidor.font = fonte;
    return medidor.measureText(t).width;
  }
  function paragrafo(classe, conteudo) {
    const p = document.createElement("p");
    p.className = classe;
    p.textContent = conteudo;
    return p;
  }
  // Eixo com números redondos (no máximo 5 faixas)
  function escala(maior) {
    const passos = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
    const passo = passos.find((p) => Math.ceil(maior / p) <= 5) || 10000;
    const topo = Math.max(passo, Math.ceil(maior / passo) * passo);
    const marcas = [];
    for (let v = 0; v <= topo; v += passo) marcas.push(v);
    return { topo, marcas };
  }
  // Curva suave que não passa do ponto (não cai abaixo de zero entre dois meses)
  function caminhoSuave(p) {
    if (!p.length) return "";
    if (p.length === 1) return `M${um(p[0][0])},${um(p[0][1])}`;
    const n = p.length, dx = [], m = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
    const t = [m[0]];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    t[n - 1] = m[n - 2];
    for (let i = 0; i < n - 1; i++) {
      if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
      const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
    }
    let d = `M${um(p[0][0])},${um(p[0][1])}`;
    for (let i = 0; i < n - 1; i++) {
      const h = dx[i] / 3;
      d += ` C${um(p[i][0] + h)},${um(p[i][1] + t[i] * h)} ${um(p[i + 1][0] - h)},${um(p[i + 1][1] - t[i + 1] * h)} ${um(p[i + 1][0])},${um(p[i + 1][1])}`;
    }
    return d;
  }

  function desenharGrafico(docs) {
    const ano = Number(mesPainel.slice(0, 4));
    const sel = Number(mesPainel.slice(5, 7)) - 1;
    const dados = MESES_CURTOS.map((_, i) => numerosDoMes(docs, `${ano}-${doisDigitos(i + 1)}`));
    const atual = mesHoje();
    const anoHoje = Number(atual.slice(0, 4));
    const ultimoComDados = dados.reduce((u, d, i) => (d.ped.qtd || d.orc.qtd ? i : u), -1);
    // Ano de hoje: até o mês atual (os meses que ainda não chegaram ficam sem linha)
    const ate = ano < anoHoje ? 11 : ano === anoHoje ? Math.max(Number(atual.slice(5, 7)) - 1, ultimoComDados) : ultimoComDados;
    grafico = { ano, dados, ate, sel };
    document.querySelector("#grafico-titulo").textContent = `Quantidade de pedidos e orçamentos - ${ano}`;
    areaGrafico.hidden = verTabela;
    caixaTabela.hidden = !verTabela;
    botaoBaixar.hidden = verTabela;
    if (verTabela) return desenharTabela();
    if (!salvosCarregados) { areaGrafico.replaceChildren(paragrafo("grafico__vazio", "Carregando os números...")); return; }

    const tinhaFoco = areaGrafico.contains(document.activeElement);
    const W = Math.max(300, Math.round(areaGrafico.clientWidth || 0));
    larguraGrafico = W;
    const pequeno = W < 620;
    const H = pequeno ? 270 : 330;
    const M = { e: pequeno ? 30 : 42, d: pequeno ? 6 : 16, t: 24, b: 34 };
    const pw = W - M.e - M.d, ph = H - M.t - M.b, passo = pw / 12;
    const x = (i) => M.e + passo * (i + 0.5);
    const visiveis = dados.slice(0, ate + 1);
    const maior = Math.max(4, ...visiveis.flatMap((d) => [d.ped.qtd, d.orc.qtd, d.conv.qtd]));
    const { topo, marcas } = escala(maior);
    const y = (v) => M.t + ph - (v / topo) * ph;

    const s = el("svg", {
      xmlns: NS, width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", tabindex: "0",
      "aria-label": `Gráfico de linhas com a quantidade de pedidos, orçamentos e orçamentos convertidos por mês em ${ano}. ` +
        `${nomeMes(mesPainel)}: ${dados[sel].ped.qtd} pedidos, ${dados[sel].orc.qtd} orçamentos e ${dados[sel].conv.qtd} convertidos. Use as setas para mudar o mês.`,
    });
    // Faixa clara no mês escolhido
    el("rect", { x: um(x(sel) - passo / 2 + 2), y: M.t - 16, width: um(Math.max(4, passo - 4)), height: ph + 16 + M.b - 6, rx: 8, fill: "#0B1D54", "fill-opacity": "0.06" }, s);
    // Grade e números do eixo
    marcas.forEach((v) => {
      el("line", { x1: M.e, x2: W - M.d, y1: um(y(v)), y2: um(y(v)), stroke: v ? "#e6e9ef" : "#c4cad6", "stroke-width": 1 }, s);
      texto(String(v), { x: M.e - 8, y: um(y(v)) + 4, "text-anchor": "end", "font-size": 11, fill: "#5b6472" }, s);
    });
    // Nome dos meses (no celular bem estreito, só a inicial)
    MESES_CURTOS.forEach((nome, i) => {
      texto(passo < 30 ? nome[0] : nome, {
        x: um(x(i)), y: H - 10, "text-anchor": "middle", "font-size": 11.5,
        "font-weight": i === sel ? 800 : 600, fill: i === sel ? "#1f2523" : "#5b6472",
      }, s);
    });
    if (ate >= 0) {
      SERIES.forEach((serie) => {
        const pontos = visiveis.map((d, i) => [x(i), y(d[serie.chave].qtd)]);
        el("path", { d: caminhoSuave(pontos), fill: "none", stroke: serie.cor, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, s);
      });
      // Pontos com anel branco (continuam visíveis onde as linhas se cruzam)
      SERIES.forEach((serie) => {
        visiveis.forEach((d, i) => el("circle", { cx: um(x(i)), cy: um(y(d[serie.chave].qtd)), r: i === sel ? 5 : 4, fill: serie.cor, stroke: "#ffffff", "stroke-width": 2 }, s));
      });
      if (sel <= ate) etiquetas(s, dados[sel], x(sel), y, sel >= 9 ? -1 : 1, M.t, M.t + ph);
    }
    // Linha que acompanha o mouse e área de toque (não vão para a imagem baixada)
    const guia = el("line", { x1: 0, x2: 0, y1: M.t - 16, y2: M.t + ph, stroke: "#8a93a3", "stroke-width": 1, visibility: "hidden", "data-sem-imagem": "1" }, s);
    const toque = el("rect", { x: M.e, y: 0, width: pw, height: H, fill: "transparent", "data-sem-imagem": "1", style: "cursor:pointer" }, s);
    const balao = document.createElement("div");
    balao.className = "grafico__balao";
    balao.hidden = true;

    const mostrarBalao = (i) => {
      if (i > ate) return esconderBalao();
      guia.setAttribute("x1", um(x(i)));
      guia.setAttribute("x2", um(x(i)));
      guia.setAttribute("visibility", "visible");
      const titulo = document.createElement("p");
      titulo.textContent = nomeMes(`${ano}-${doisDigitos(i + 1)}`);
      const lista = document.createElement("ul");
      SERIES.forEach((serie) => {
        const n = dados[i][serie.chave];
        const li = document.createElement("li");
        const traco = document.createElement("i");
        traco.style.setProperty("--c", serie.cor);
        const forte = document.createElement("strong");
        forte.textContent = `${n.qtd} ${n.qtd === 1 ? serie.um : serie.varios}`;
        const valor = document.createElement("span");
        valor.textContent = reais.format(n.valor);
        li.append(traco, forte, valor);
        lista.appendChild(li);
      });
      balao.replaceChildren(titulo, lista);
      balao.hidden = false;
      const proporcao = areaGrafico.clientWidth / W;
      let esquerda = x(i) * proporcao + 14;
      if (esquerda + balao.offsetWidth > areaGrafico.clientWidth) esquerda = x(i) * proporcao - 14 - balao.offsetWidth;
      balao.style.left = `${Math.max(0, esquerda)}px`;
      balao.style.top = `${M.t}px`;
    };
    const esconderBalao = () => { balao.hidden = true; guia.setAttribute("visibility", "hidden"); };
    const indice = (ev) => {
      const r = s.getBoundingClientRect();
      const px = (ev.clientX - r.left) * (W / r.width);
      return Math.min(11, Math.max(0, Math.floor((px - M.e) / passo)));
    };
    toque.addEventListener("pointermove", (ev) => mostrarBalao(indice(ev)));
    toque.addEventListener("pointerleave", esconderBalao);
    // Clicar (ou tocar) num mês: os cartões passam a mostrar aquele mês
    toque.addEventListener("click", (ev) => {
      const i = indice(ev);
      if (i <= ate) { mesPainel = `${ano}-${doisDigitos(i + 1)}`; desenharPainel(); }
    });
    s.addEventListener("keydown", (ev) => {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
      ev.preventDefault();
      const alvo = somarMes(mesPainel, ev.key === "ArrowLeft" ? -1 : 1);
      if (mesesPainel.includes(alvo)) { mesPainel = alvo; desenharPainel(); }
    });
    s.addEventListener("focus", () => mostrarBalao(sel));
    s.addEventListener("blur", esconderBalao);
    areaGrafico.replaceChildren(s, balao);
    if (tinhaFoco) s.focus();
  }

  // Número de cada linha no mês escolhido, numa etiqueta ao lado do ponto (sem encostar uma na outra)
  function etiquetas(s, d, cx, y, lado, minimo, maximo) {
    const ALT = 20;
    const itens = SERIES.map((serie) => ({ serie, v: d[serie.chave].qtd, cy: y(d[serie.chave].qtd) }))
      .sort((a, b) => a.cy - b.cy || b.v - a.v);
    itens.forEach((it, k) => { it.py = k ? Math.max(it.cy, itens[k - 1].py + ALT + 3) : it.cy; });
    const sobra = itens[itens.length - 1].py - maximo;
    if (sobra > 0) itens.forEach((it) => { it.py -= sobra; });
    const falta = minimo - 6 - itens[0].py;
    if (falta > 0) itens.forEach((it) => { it.py += falta; });
    itens.forEach((it) => {
      const conteudo = String(it.v);
      const w = Math.max(26, Math.ceil(larguraTexto(conteudo, `800 12px ${FONTE}`)) + 16);
      const px = lado > 0 ? cx + 11 : cx - 11 - w;
      if (Math.abs(it.py - it.cy) > 2) {
        el("line", { x1: um(cx + lado * 6), y1: um(it.cy), x2: um(lado > 0 ? px : px + w), y2: um(it.py), stroke: it.serie.cor, "stroke-width": 1 }, s);
      }
      el("rect", { x: um(px), y: um(it.py - ALT / 2), width: w, height: ALT, rx: ALT / 2, fill: it.serie.cor, stroke: "#ffffff", "stroke-width": 1.5 }, s);
      texto(conteudo, { x: um(px + w / 2), y: um(it.py + 4.2), "text-anchor": "middle", "font-size": 12, "font-weight": 800, fill: it.serie.tinta }, s);
    });
  }

  // Ver os mesmos números em tabela
  function desenharTabela() {
    const { ano, dados, ate, sel } = grafico;
    if (!salvosCarregados) { caixaTabela.replaceChildren(paragrafo("grafico__vazio", "Carregando os números...")); return; }
    if (ate < 0) { caixaTabela.replaceChildren(paragrafo("grafico__vazio", `Nenhum pedido ou orçamento em ${ano}.`)); return; }
    const tabela = document.createElement("table");
    const cab = tabela.createTHead().insertRow();
    ["Mês", "Pedidos", "Orçamentos", "Convertidos"].forEach((t) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = t;
      cab.appendChild(th);
    });
    const celula = (linha, n) => {
      const td = linha.insertCell();
      td.append(String(n.qtd));
      const valor = document.createElement("small");
      valor.textContent = reais.format(n.valor);
      td.appendChild(valor);
    };
    const corpo = tabela.createTBody();
    const soma = { ped: { qtd: 0, valor: 0 }, orc: { qtd: 0, valor: 0 }, conv: { qtd: 0, valor: 0 } };
    dados.slice(0, ate + 1).forEach((d, i) => {
      const linha = corpo.insertRow();
      if (i === sel) linha.className = "is-mes";
      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = nomeMes(`${ano}-${doisDigitos(i + 1)}`).replace(/ de \d{4}$/, "");
      linha.appendChild(th);
      SERIES.forEach((serie) => {
        celula(linha, d[serie.chave]);
        soma[serie.chave].qtd += d[serie.chave].qtd;
        soma[serie.chave].valor += d[serie.chave].valor;
      });
    });
    const rodape = tabela.createTFoot().insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = `Total de ${ano}`;
    rodape.appendChild(th);
    SERIES.forEach((serie) => celula(rodape, soma[serie.chave]));
    caixaTabela.replaceChildren(tabela);
  }
  botaoTabela.addEventListener("click", () => {
    verTabela = !verTabela;
    botaoTabela.setAttribute("aria-pressed", String(verTabela));
    botaoTabela.querySelector("span").textContent = verTabela ? "Ver gráfico" : "Ver tabela";
    botaoTabela.querySelector("use").setAttribute("href", verTabela ? "#i-grafico" : "#i-tabela");
    desenharPainel();
  });

  // Baixa o gráfico como imagem (PNG), com título e legenda
  async function baixarGrafico() {
    const atual = areaGrafico.querySelector("svg");
    if (!atual || !grafico) return;
    const W = Number(atual.getAttribute("width")), H = Number(atual.getAttribute("height"));
    const TOPO = 70;
    const img = el("svg", { xmlns: NS, width: W, height: H + TOPO, viewBox: `0 0 ${W} ${H + TOPO}` });
    el("rect", { width: W, height: H + TOPO, fill: "#ffffff" }, img);
    texto(`Quantidade de pedidos e orçamentos - ${grafico.ano}`, { x: 16, y: 26, "font-size": 15, "font-weight": 800, fill: "#1f2523" }, img);
    const larguras = SERIES.map((serie) => 30 + larguraTexto(serie.nome, `600 12px ${FONTE}`) + 18);
    let lx = Math.max(12, (W - larguras.reduce((t, v) => t + v, 0)) / 2);
    SERIES.forEach((serie, i) => {
      el("line", { x1: lx, x2: lx + 22, y1: 52, y2: 52, stroke: serie.cor, "stroke-width": 2 }, img);
      el("circle", { cx: lx + 11, cy: 52, r: 4, fill: serie.cor, stroke: "#ffffff", "stroke-width": 2 }, img);
      texto(serie.nome, { x: lx + 30, y: 56, "font-size": 12, "font-weight": 600, fill: "#5b6472" }, img);
      lx += larguras[i];
    });
    const g = el("g", { transform: `translate(0 ${TOPO})` }, img);
    [...atual.children].forEach((n) => { if (!n.hasAttribute("data-sem-imagem")) g.appendChild(n.cloneNode(true)); });
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(img)], { type: "image/svg+xml;charset=utf-8" }));
    try {
      const imagem = new Image();
      await new Promise((ok, falha) => { imagem.onload = ok; imagem.onerror = falha; imagem.src = url; });
      const c = document.createElement("canvas");
      c.width = W * 2;
      c.height = (H + TOPO) * 2;
      const ctx = c.getContext("2d");
      ctx.scale(2, 2);
      ctx.drawImage(imagem, 0, 0);
      const link = document.createElement("a");
      link.download = `grafico-pedidos-orcamentos-${grafico.ano}.png`;
      link.href = c.toDataURL("image/png");
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (e) {
      avisoTela("Não foi possível gerar a imagem do gráfico neste navegador.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  botaoBaixar.addEventListener("click", baixarGrafico);
  // A largura da tela mudou (girou o celular, abriu o menu largo...): redesenha o gráfico
  if (window.ResizeObserver) {
    new ResizeObserver(() => {
      const w = Math.round(areaGrafico.clientWidth);
      if (w && Math.abs(w - larguraGrafico) > 1 && telaAtual === "painel" && aba === "comercial" && !verTabela) desenharGrafico(docsDoPainel());
    }).observe(areaGrafico);
  }

  /* ---------- Últimos orçamentos e pedidos ---------- */
  function etiquetaDoc(o) {
    const e = document.createElement("span");
    e.className = `salvos__tipo${o.tipo === "Pedido" ? " salvos__tipo--pedido" : ""}`;
    e.textContent = RE_NUMERO.test(o.numero || "") ? o.numero : `${o.tipo || "Orçamento"} nº ${o.numero || "-"}`;
    return e;
  }
  const CLASSE_STATUS = { "Aprovado": "aprovado", "Em produção": "producao", "Pronto": "pronto", "Instalado": "instalado", "Perdido": "perdido" };
  function etiquetaStatus(status) {
    const e = document.createElement("span");
    e.className = `status-tag${CLASSE_STATUS[status] ? ` status-tag--${CLASSE_STATUS[status]}` : ""}`;
    e.textContent = !status || status === "Orçamento" ? "Em aberto" : status;
    return e;
  }
  function botao(conteudo, classe, acao) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = classe;
    b.textContent = conteudo;
    b.addEventListener("click", acao);
    return b;
  }
  function itemVazio(conteudo) {
    const li = document.createElement("li");
    li.className = "vazio";
    li.textContent = conteudo;
    return li;
  }
  function desenharUltimos(docs) {
    const ul = document.querySelector("#ultimos");
    if (!salvosCarregados) return ul.replaceChildren(itemVazio("Carregando..."));
    const lista = docs.slice().sort((a, b) => String(b.atualizado).localeCompare(String(a.atualizado))).slice(0, 6);
    if (!lista.length) return ul.replaceChildren(itemVazio('Nenhum orçamento salvo ainda. Comece pelo botão "Novo orçamento".'));
    ul.replaceChildren(...lista.map((o) => {
      const li = document.createElement("li");
      const cliente = document.createElement("span");
      cliente.className = "docs__cliente";
      cliente.textContent = o.cliente || "sem nome";
      const info = document.createElement("small");
      info.append([o.bairro, o.data ? `de ${dataBR(o.data)}` : ""].filter(Boolean).join(" · "), " ", etiquetaStatus(o.status));
      cliente.appendChild(info);
      const valor = document.createElement("span");
      valor.className = "docs__valor";
      valor.textContent = reais.format(o.total || 0);
      const abrir = botao("Abrir", "btn btn--linha docs__abrir", () => abrirSalvo(o.id, o.total));
      const etiqueta = etiquetaDoc(o);
      etiqueta.classList.add("docs__tag");
      li.append(etiqueta, cliente, valor, abrir);
      return li;
    }));
  }

  /* ---------- Produção: pedidos por etapa ---------- */
  const ETAPAS = [
    { nome: "A produzir", classe: "etapa-1", status: "Aprovado", tem: (o) => o.status === "Aprovado" || (o.tipo === "Pedido" && (!o.status || o.status === "Orçamento")) },
    { nome: "Em produção", classe: "etapa-2", status: "Em produção", tem: (o) => o.status === "Em produção" },
    { nome: "Pronto para instalar", classe: "etapa-3", status: "Pronto", tem: (o) => o.status === "Pronto" },
    { nome: "Instalados", classe: "etapa-4", status: "Instalado", tem: (o) => o.status === "Instalado", recentes: true },
  ];
  // Quantos aparecem em cada etapa antes do "Mostrar mais" (no celular, menos)
  const telaEstreita = window.matchMedia("(max-width: 760px)");
  const etapasAbertas = new Set();
  function ficha(o) {
    const li = document.createElement("li");
    li.className = "ficha";
    const topo = document.createElement("div");
    topo.className = "ficha__topo";
    const valor = document.createElement("span");
    valor.className = "ficha__valor";
    valor.textContent = reais.format(o.total || 0);
    topo.append(etiquetaDoc(o), valor);
    const cliente = document.createElement("span");
    cliente.className = "ficha__cliente";
    cliente.textContent = o.cliente || "sem nome";
    const info = document.createElement("span");
    info.className = "ficha__info";
    info.textContent = [o.bairro, o.data ? `de ${dataBR(o.data)}` : "", o.dono && o.dono !== usuarioAtual ? `feito por ${o.dono}` : ""].filter(Boolean).join(" · ");
    const acoes = document.createElement("div");
    acoes.className = "ficha__acoes";
    const sel = document.createElement("select");
    sel.setAttribute("aria-label", `Status de ${o.numero || ""} (${o.cliente || "sem nome"})`);
    STATUS.forEach((s) => sel.appendChild(new Option(s === "Orçamento" ? "Em aberto" : s, s, false, s === (o.status || "Orçamento"))));
    sel.addEventListener("change", async () => {
      sel.disabled = true;
      const res = await mudarStatus(o, sel.value);
      avisoTela(res.ok ? `Nº ${o.numero}: status "${sel.value}".` : res.erro || "Não deu certo, tente de novo.", res.ok);
      desenharPainel();
    });
    acoes.append(sel, botao("Abrir", "btn btn--linha", () => abrirSalvo(o.id, o.total)));
    li.append(topo, cliente, info, acoes);
    return li;
  }
  function desenharProducao(docs) {
    const caixaKpis = document.querySelector("#kpis-producao");
    const quadro = document.querySelector("#quadro-producao");
    if (!salvosCarregados) {
      caixaKpis.replaceChildren();
      quadro.replaceChildren(paragrafo("grafico__vazio", "Carregando..."));
      return;
    }
    const dataDoc = (o) => o.data || String(o.atualizado || "").slice(0, 10);
    const desde30 = Date.now() - 30 * 864e5;
    const maxFichas = telaEstreita.matches ? 4 : 8;
    const cartoes = [], colunas = [];
    ETAPAS.forEach((e) => {
      const lista = docs.filter(e.tem);
      // Instalados: os mais recentes primeiro; nas outras etapas, o mais antigo (mais urgente) primeiro
      if (e.recentes) lista.sort((a, b) => String(b.atualizado).localeCompare(String(a.atualizado)));
      else lista.sort((a, b) => dataDoc(a).localeCompare(dataDoc(b)));
      // Instalados: o cartão e a coluna mostram só os dos últimos 30 dias (os outros ficam em "Orçamentos")
      const contados = e.recentes ? lista.filter((o) => Date.parse(o.atualizado) >= desde30) : lista;
      const soma = somaTotais(contados);

      const cartao = document.createElement("article");
      cartao.className = `kpi kpi--etapa ${e.classe}`;
      const topo = document.createElement("div");
      topo.className = "kpi__topo";
      const h2 = document.createElement("h2");
      h2.textContent = e.nome;
      topo.appendChild(h2);
      if (e.recentes) {
        const p = document.createElement("span");
        p.className = "kpi__mes";
        p.style.background = "var(--azul-claro)";
        p.style.color = "var(--azul)";
        p.textContent = "30 dias";
        topo.appendChild(p);
      }
      const valor = document.createElement("strong");
      valor.className = "kpi__valor";
      valor.textContent = String(contados.length);
      const sub = document.createElement("span");
      sub.className = "kpi__sub";
      sub.textContent = reais.format(soma);
      cartao.append(topo, valor, sub);
      cartoes.push(cartao);

      const coluna = document.createElement("section");
      coluna.className = `coluna ${e.classe}`;
      coluna.setAttribute("aria-label", e.nome);
      const cab = document.createElement("div");
      cab.className = "coluna__topo";
      const h3 = document.createElement("h3");
      h3.textContent = e.nome;
      const qtd = document.createElement("span");
      qtd.className = "coluna__qtd";
      qtd.textContent = String(contados.length);
      cab.append(h3, qtd);
      const somaTxt = paragrafo("coluna__soma", contados.length
        ? reais.format(soma) + (e.recentes ? " · últimos 30 dias" : "")
        : e.recentes ? "Nada instalado nos últimos 30 dias" : "Nada nesta etapa");
      const ul = document.createElement("ul");
      ul.className = "coluna__lista";
      const aberta = etapasAbertas.has(e.nome);
      (aberta ? contados : contados.slice(0, maxFichas)).forEach((o) => ul.appendChild(ficha(o)));
      if (!contados.length) ul.appendChild(itemVazio("Nenhum pedido aqui agora."));
      coluna.append(cab, somaTxt, ul);
      if (contados.length > maxFichas) {
        coluna.appendChild(botao(aberta ? "Mostrar menos" : `Mostrar mais ${contados.length - maxFichas}`, "link-botao", () => {
          if (aberta) etapasAbertas.delete(e.nome); else etapasAbertas.add(e.nome);
          desenharPainel();
        }));
      }
      if (e.recentes && lista.length > contados.length) {
        coluna.appendChild(botao(`Ver todos os instalados (${lista.length})`, "link-botao", () => abrirListaCom({ status: e.status })));
      }
      colunas.push(coluna);
    });
    caixaKpis.replaceChildren(...cartoes);
    quadro.replaceChildren(...colunas);
  }

  /* ---------- Clientes ---------- */
  const MAX_CLIENTES = 80;
  buscaClientesTela.addEventListener("input", () => desenharClientes());
  function desenharClientes() {
    if (telaAtual !== "clientes") return;
    const ul = document.querySelector("#lista-clientes-tela");
    const resumo = document.querySelector("#clientes-resumo");
    if (!salvosCarregados) return ul.replaceChildren(itemVazio("Carregando..."));
    const palavras = semAcento(buscaClientesTela.value).split(" ").filter(Boolean);
    const achados = clientes.filter((c) => palavras.every((p) => semAcento(`${c.nome} ${c.bairro}`).includes(p)));
    resumo.textContent = !clientes.length ? "Todo cliente de um orçamento ou pedido salvo entra aqui."
      : palavras.length ? `${achados.length} de ${clientes.length} clientes`
        : `${clientes.length} ${clientes.length === 1 ? "cliente" : "clientes"}, em ordem alfabética. Todo cliente de um orçamento ou pedido salvo entra aqui.`;
    if (!achados.length) {
      return ul.replaceChildren(itemVazio(clientes.length ? "Nenhum cliente com esse nome ou bairro." : 'Nenhum cliente ainda. Salve um orçamento e ele aparece aqui.'));
    }
    const itens = achados.slice(0, MAX_CLIENTES).map((c) => {
      const li = document.createElement("li");
      const nome = document.createElement("span");
      nome.className = "clientes__nome";
      nome.textContent = c.nome;
      const valor = document.createElement("span");
      valor.className = "clientes__valor";
      valor.textContent = reais.format(c.total || 0);
      const info = document.createElement("span");
      info.className = "clientes__info";
      info.textContent = [c.bairro, `${c.qtd} ${c.qtd === 1 ? "documento" : "documentos"}`, c.ultima ? `último de ${dataBR(c.ultima)}` : ""].filter(Boolean).join(" · ");
      const acoes = document.createElement("div");
      acoes.className = "clientes__acoes";
      acoes.append(
        botao("Novo orçamento", "btn btn--primario", () => novoParaCliente(c)),
        botao("Ver documentos", "btn btn--linha", () => abrirListaCom({ busca: c.nome })),
      );
      li.append(nome, valor, info, acoes);
      return li;
    });
    if (achados.length > MAX_CLIENTES) {
      const mais = document.createElement("li");
      mais.className = "clientes__mais";
      mais.textContent = `Mostrando ${MAX_CLIENTES} de ${achados.length}. Use a busca para achar os outros.`;
      itens.push(mais);
    }
    ul.replaceChildren(...itens);
  }
  // Começa um orçamento novo já com os dados do cliente (o que estava na tela é salvo antes)
  async function novoParaCliente(c) {
    if (!confirm(`Começar um orçamento novo para ${c.nome}? O atual é salvo e sai da tela.`)) return;
    const fechado = fecharAtual();
    novoOrcamento();
    mostrarTela("orcamento");
    numerarNovo(fechado);
    await escolherCliente(c);
  }

  Object.assign(window, {
    mostrarTela, mostrarUsuario, abrirTelaInicial, atualizarPainel, avisoTela,
    telaVisivel: () => telaAtual,
  });
})();
