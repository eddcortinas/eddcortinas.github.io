/* =========================================================
   C&R Serviços em Cortinas — menu e painel do gerador de orçamento
   - Menu lateral claro com a logo (clicar na logo volta para o Painel) e troca de telas
   - Painel "Comercial": saudação, cartões do mês (clicar abre a lista daquele mês),
     gráfico do ano em colunas, últimos documentos e produção agora
   - Painel "Produção": pedidos por etapa (a produzir, em produção, pronto e instalado), com a data
     em que cada pedido fica pronto (A produzir e Em produção) e os atrasados em vermelho. Separada por
     mês (pela data do pedido), com "Todos os meses" (visão geral por mês) e o relatório em PDF e planilha
     (js/prod-relatorio.js). Dentro dela, a parte "Instalação": agenda dos pedidos não entregues com o dia
     e o período (manhã ou tarde) da instalação, o nome do montador, e os que ainda estão sem data (js/orcamento.js: mudarInstalacao)
   - Outras abas do painel (ex.: Financeiro) entram por window.painelAbas.nome =
     { titulo?, desenhar(docs, { mes, dono, secao, carregado }), resumo?(docs, { mes, dono }),
       parte?(nome), parteAtual?() }. Aba com partes pode ter um item no menu para cada parte
     (data-tela="nome" data-parte="parte"); o Financeiro tem um item só, que abre a tela principal dele
     (data-parte="resumo").
   - Função do acesso (PERMITE): vendedor, financeiro e instalador só abrem as telas e abas da função deles.
     No HTML, data-papeis diz quem vê cada parte, além do administrador (css/orcamento.css)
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
  const caixaAbas = document.querySelector(".abas");
  const areaGrafico = document.querySelector("#grafico-area");
  const caixaTabela = document.querySelector("#grafico-tabela");
  const caixaListaMes = document.querySelector("#lista-mes");
  const selMes = document.querySelector("#painel-mes");
  const selDono = document.querySelector("#painel-dono");
  const botaoAtualizar = document.querySelector("#painel-atualizar");
  const botaoTabela = document.querySelector("#grafico-alternar");
  const botaoBaixar = document.querySelector("#grafico-baixar");
  const buscaClientesTela = document.querySelector("#busca-clientes");
  const telaCelular = window.matchMedia("(max-width: 900px)");
  const telaEstreita = window.matchMedia("(max-width: 760px)");
  const CHAVE_TELA = "cerinstala-demo-tela";
  const CHAVE_MENU = "cerinstala-demo-menu-estreito";
  const TELAS = ["painel", "orcamento", "lista", "clientes", "recibo"];
  const TITULOS = { painel: "Painel", orcamento: "Gerador de orçamento", lista: "Orçamentos", clientes: "Clientes", recibo: "Recibo" };
  const ABAS_FIXAS = ["comercial", "producao", "instalacao"];
  // Registro das outras abas do painel (pode ter sido criado antes deste arquivo carregar)
  window.painelAbas = window.painelAbas || {};

  let telaAtual = "";
  let aba = "comercial";
  let mesPainel = "";      // "2026-11" (o mês dos cartões e do destaque no gráfico)
  let mesProducao = "";    // mês da aba Produção ("2026-11") ou TODOS_MESES; "" = o mês de hoje
  const TODOS_MESES = "todos";
  let donoPainel = "";     // "" = todos
  let mesesPainel = [];    // meses que aparecem na escolha de mês
  let listaMes = "";       // lista do mês aberta: "" (nenhuma), "ped", "orc" ou "conv"
  let nomeUsuario = "";
  let papelPainel = "vendedor"; // função de quem entrou: "admin", "vendedor", "financeiro" ou "instalador"
  // Telas e abas de cada função (a primeira aba é a que abre). O administrador abre tudo
  const PERMITE = {
    vendedor: { telas: ["painel", "orcamento", "lista", "clientes", "recibo"], abas: ["comercial", "producao"] },
    financeiro: { telas: ["painel", "recibo"], abas: ["financeiro"] },
    instalador: { telas: ["painel"], abas: ["instalacao"] },
  };
  const NOME_PAPEL = { admin: "Administrador", vendedor: "Vendedor", financeiro: "Financeiro", instalador: "Instalador" };
  const abaInicial = () => (PERMITE[papelPainel] ? PERMITE[papelPainel].abas[0] : "comercial");
  // Vendedor acompanha a Produção dos pedidos dele, mas não muda etapa nem datas por lá
  const soAcompanha = () => papelPainel === "vendedor";
  // Instalador não vê valores nem pagamentos (o servidor também não manda)
  const verValores = () => papelPainel !== "instalador";
  let verTabela = false;
  let grafico = null;      // { ano, dados, ate, sel } do último desenho
  let larguraGrafico = 0;
  let ultimaBusca = 0;
  let buscando = null;

  /* ---------- Menu lateral ---------- */
  const menuAberto = () => app.classList.contains("menu-aberto");
  function marcarBotaoMenu() {
    const celular = telaCelular.matches;
    botaoMenu.setAttribute("aria-expanded", String(celular ? menuAberto() : !app.classList.contains("menu-estreito")));
    botaoMenu.setAttribute("aria-label", celular ? "Abrir ou fechar o menu" : "Recolher ou mostrar o menu");
  }
  function abrirMenu(abrir) {
    if (!telaCelular.matches) abrir = false;
    app.classList.toggle("menu-aberto", abrir);
    fundoMenu.hidden = !abrir;
    marcarBotaoMenu();
  }
  try { if (localStorage.getItem(CHAVE_MENU)) app.classList.add("menu-estreito"); } catch (e) {}
  marcarBotaoMenu();
  botaoMenu.addEventListener("click", () => {
    if (telaCelular.matches) return abrirMenu(!menuAberto());
    // Computador: menu com o nome dos itens ou recolhido (só os ícones)
    const estreito = !app.classList.contains("menu-estreito");
    app.classList.toggle("menu-estreito", estreito);
    try { localStorage.setItem(CHAVE_MENU, estreito ? "1" : ""); } catch (e) {}
    marcarBotaoMenu();
  });
  fundoMenu.addEventListener("click", () => abrirMenu(false));
  telaCelular.addEventListener("change", () => abrirMenu(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menuAberto()) { abrirMenu(false); botaoMenu.focus(); }
  });
  document.querySelectorAll(".menu [data-tela]").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.tela, b.dataset.parte)));
  // Acessos e Sair (tratados no gerador) também fecham o menu do celular
  document.querySelectorAll(".menu__item:not([data-tela])").forEach((b) => b.addEventListener("click", () => abrirMenu(false)));
  // Saiu: quem entrar de novo começa pelo painel
  document.querySelector("#sair").addEventListener("click", () => { try { sessionStorage.removeItem(CHAVE_TELA); } catch (e) {} });
  // Atalhos (a logo volta para o Painel; "Ver todos", "Abrir"...)
  document.querySelectorAll("[data-ir]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.ir === "lista") abrirListaCom();
    else irPara(b.dataset.ir);
  }));

  const ehAba = (nome) => (ABAS_FIXAS.includes(nome) || !!(nome && window.painelAbas[nome])) &&
    (!PERMITE[papelPainel] || PERMITE[papelPainel].abas.includes(nome));
  function irPara(destino, parte) {
    if (destino === "painel") return mostrarTela("painel", { aba: abaInicial() });
    if (ehAba(destino)) {
      // Item do menu de uma parte da aba (ex.: Financeiro, que abre a tela principal dele)
      const registro = window.painelAbas[destino];
      if (parte && registro && typeof registro.parte === "function") registro.parte(parte);
      return mostrarTela("painel", { aba: destino });
    }
    // Recibo: tela própria, que começa pela escolha do orçamento ou pedido (js/orcamento.js)
    if (destino === "recibo" && typeof window.abrirRecibo === "function") return window.abrirRecibo();
    mostrarTela(destino);
  }

  /* ---------- Troca de tela ---------- */
  function mostrarTela(nome, { aba: novaAba, rolar = true } = {}) {
    if (!TELAS.includes(nome) || (PERMITE[papelPainel] && !PERMITE[papelPainel].telas.includes(nome))) nome = "painel";
    sincronizarAbas();
    if (novaAba) aba = ehAba(novaAba) ? novaAba : abaInicial();
    document.querySelectorAll("[data-tela-corpo]").forEach((s) => { s.hidden = s.dataset.telaCorpo !== nome; });
    telaAtual = nome;
    document.querySelector("#topo-titulo").textContent = TITULOS[nome];
    marcarMenu();
    abrirMenu(false);
    if (nome === "painel") { mostrarAba(aba); garantirDados(); }
    if (nome === "clientes") { desenharClientes(); garantirDados(); }
    if (nome === "lista") { avisoLista(""); carregarLista(); }
    if (nome === "recibo" && typeof window.desenharTelaRecibo === "function") window.desenharTelaRecibo();
    if (rolar) window.scrollTo({ top: 0 });
  }
  // Item do menu marcado e tela guardada (recarregar a página volta para a mesma tela)
  function marcarMenu() {
    const marcado = telaAtual === "painel" && aba !== "comercial" && document.querySelector(`.menu [data-tela="${aba}"]`) ? aba : telaAtual;
    // Aba com partes: marca o item da parte aberta
    const registro = window.painelAbas[marcado];
    let parte = "";
    try { parte = registro && typeof registro.parteAtual === "function" ? String(registro.parteAtual() || "") : ""; } catch (e) { parte = ""; }
    document.querySelectorAll(".menu [data-tela]").forEach((b) => {
      const sim = b.dataset.tela === marcado && (!b.dataset.parte || !parte || b.dataset.parte === parte);
      if (sim) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    try { sessionStorage.setItem(CHAVE_TELA, marcado); } catch (e) {}
  }
  // Primeira tela depois de entrar: link de pedido do site abre o gerador; senão, a última tela ou o painel
  function abrirTelaInicial() {
    let t = "";
    try { t = sessionStorage.getItem(CHAVE_TELA) || ""; } catch (e) {}
    if (lerPedidoDoLink()) t = "orcamento";
    sincronizarAbas();
    if (t && t !== "painel" && ehAba(t)) mostrarTela("painel", { aba: t });
    else mostrarTela(t || "painel");
  }
  // Quem entrou: nome e iniciais no menu; primeiro nome na saudação do painel
  function mostrarUsuario(adm, usuario, papel, nome) {
    nomeUsuario = nome || usuario || "";
    // Servidor antigo não manda a função: quem não é administrador fica como vendedor
    papelPainel = adm ? "admin" : PERMITE[papel] ? papel : "vendedor";
    Object.keys(PERMITE).forEach((p) => document.body.classList.toggle(`acesso-${p}`, p === papelPainel));
    aba = abaInicial();
    document.querySelectorAll(".usuario-nome").forEach((e) => { e.textContent = nomeUsuario; });
    document.querySelectorAll(".usuario-papel").forEach((e) => { e.textContent = NOME_PAPEL[papelPainel]; });
    document.querySelectorAll("[data-iniciais]").forEach((e) => { e.textContent = iniciais(nomeUsuario); });
  }
  const partesDoNome = (u) => String(u || "").split("@")[0].split(/[._\-\s]+/).filter(Boolean);
  // "edduardo" -> "Edduardo"; "ana.vendas@exemplo.com" -> "Ana"
  function primeiroNome(u) {
    const p = partesDoNome(u)[0] || "";
    return p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : "";
  }
  function iniciais(u) {
    const p = partesDoNome(u);
    if (!p.length) return "";
    return (p[0][0] + (p[1] ? p[1][0] : p[0][1] || "")).toUpperCase();
  }
  // Recado na tela que está aberta
  function avisoTela(texto, ok) {
    if (telaAtual === "lista") return avisoLista(texto, ok);
    const alvo = document.querySelector(telaAtual === "clientes" ? "#clientes-msg" : "#painel-msg");
    if (telaAtual === "orcamento" || telaAtual === "recibo") return aviso(texto, ok ? undefined : "");
    alvo.textContent = texto;
    alvo.style.color = ok ? "#1f6b33" : "";
    alvo.hidden = !texto;
  }
  // Abre "Meus orçamentos" já filtrado (ex.: os documentos de um cliente, os pedidos de um mês)
  function abrirListaCom({ busca = "", status = "", tipo = "", mes = "" } = {}) {
    document.querySelector("#busca-orc").value = busca;
    document.querySelector("#filtro-status").value = status;
    document.querySelector("#filtro-tipo").value = tipo;
    const filtroMes = document.querySelector("#filtro-mes");
    if (mes && ![...filtroMes.options].some((o) => o.value === mes)) filtroMes.add(new Option(nomeMes(mes), mes));
    filtroMes.value = mes;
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
  const dataDoc = (o) => o.data || String(o.atualizado || "").slice(0, 10);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const minuscula = (t) => t.replace(/^./, (c) => c.toLowerCase());
  const mesHoje = () => hoje().slice(0, 7);
  const doisDigitos = (n) => String(n).padStart(2, "0");
  function somarMes(mes, n) {
    const [a, m] = mes.split("-").map(Number);
    const d = new Date(a, m - 1 + n, 1);
    return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}`;
  }
  // "Novembro" no ano de hoje; "Novembro de 2025" em outro ano
  const rotuloMes = (mes) => (mes.slice(0, 4) === mesHoje().slice(0, 4) ? nomeMes(mes).replace(/ de \d{4}$/, "") : nomeMes(mes));
  /* Mês do orçamento que virou pedido: o do número do orçamento (ORC 11/26-004 = novembro);
     número antigo, sem mês: o dia em que virou pedido; sem isso, o mês do pedido */
  function mesDoOrcamento(o) {
    const m = RE_NUMERO.exec(o.origem || "");
    if (m) return `20${m[3]}-${m[2]}`;
    if (/^\d{4}-\d{2}/.test(o.convertido || "")) return o.convertido.slice(0, 7);
    return mesDe(o);
  }
  const virouPedido = (o) => o.tipo === "Pedido" && !!o.origem;
  // Documentos de um mês: pedidos, orçamentos ou orçamentos convertidos.
  // Convertido: orçamento aprovado (status) ou orçamento que virou pedido (conta no mês do orçamento)
  function docsDaLista(docs, mes, chave) {
    const doMes = docs.filter((o) => mesDe(o) === mes);
    if (chave === "ped") return doMes.filter((o) => o.tipo === "Pedido");
    const viraram = docs.filter((o) => virouPedido(o) && mesDoOrcamento(o) === mes);
    const orc = doMes.filter((o) => o.tipo !== "Pedido");
    return (chave === "conv" ? orc.filter((o) => STATUS_CONVERTIDO.includes(o.status)) : orc).concat(viraram);
  }
  // Quantidade e valor de cada um no mês
  function numerosDoMes(docs, mes) {
    const n = {};
    ["ped", "orc", "conv"].forEach((k) => {
      const l = docsDaLista(docs, mes, k);
      n[k] = { qtd: l.length, valor: somaTotais(l) };
    });
    return n;
  }

  // Redesenha o que estiver aberto (o gerador chama depois de buscar a lista no servidor)
  function atualizarPainel() {
    if (telaAtual === "painel") desenharPainel();
    if (telaAtual === "clientes") desenharClientes();
  }
  function desenharPainel() {
    sincronizarAbas();
    montarFiltros();
    // Na Instalação a agenda junta todos os meses: a escolha do mês some
    document.querySelector("#campo-painel-mes").hidden = aba === "instalacao";
    const docs = docsDoPainel();
    desenharCabeca(docs);
    if (aba === "comercial") {
      desenharCartoes(docs);
      desenharListaMes(docs);
      desenharGrafico(docs);
      desenharUltimos(docs);
      desenharAgora(docs);
    } else if (aba === "producao") {
      desenharProducao(docs);
    } else if (aba === "instalacao") {
      desenharInstalacao(docs);
    } else {
      const registro = window.painelAbas[aba];
      const secao = document.querySelector(`[data-painel-aba="${aba}"]`);
      try {
        if (registro && typeof registro.desenhar === "function") registro.desenhar(docs, { mes: mesPainel, dono: donoPainel, secao, carregado: salvosCarregados });
      } catch (e) {
        console.error(e);
        avisoTela("Não foi possível mostrar esta parte do painel agora.");
      }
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
    // Na Produção a escolha tem "Todos os meses" no topo e guarda o mês dela, separado do Comercial
    const naProducao = aba === "producao";
    if (!mesProducao || (mesProducao !== TODOS_MESES && !mesesPainel.includes(mesProducao))) mesProducao = atual;
    const chaveSel = (naProducao ? "p:" : "c:") + chave;
    if (selMes.dataset.chave !== chaveSel) {
      const opcoes = mesesPainel.map((m) => new Option(nomeMes(m), m));
      if (naProducao) opcoes.unshift(new Option("Todos os meses", TODOS_MESES));
      selMes.replaceChildren(...opcoes);
      selMes.dataset.chave = chaveSel;
    }
    selMes.value = naProducao ? mesProducao : mesPainel;
    const donos = [...new Set(todos.map((o) => o.dono).filter(Boolean))].sort();
    document.querySelector("#campo-painel-dono").hidden = donos.length < 2;
    if (!donos.includes(donoPainel)) donoPainel = "";
    const chaveDonos = donos.join(",");
    if (selDono.dataset.chave !== chaveDonos) {
      selDono.replaceChildren(new Option("Todos", ""), ...donos.map((d) => new Option(d, d)));
      selDono.dataset.chave = chaveDonos;
    }
    selDono.value = donoPainel;
  }
  selMes.addEventListener("change", () => {
    if (aba === "producao") mesProducao = selMes.value; else mesPainel = selMes.value;
    desenharPainel();
  });
  selDono.addEventListener("change", () => { donoPainel = selDono.value; desenharPainel(); });

  /* ---------- Abas (Comercial, Produção e as registradas) ---------- */
  // Mostra o botão da aba (e o item do menu, se tiver) de cada aba registrada; cria o que faltar
  function sincronizarAbas() {
    Object.keys(window.painelAbas).forEach((nome) => {
      if (ABAS_FIXAS.includes(nome) || !/^[a-z0-9-]+$/.test(nome)) return;
      const registro = window.painelAbas[nome] || {};
      let botaoAba = caixaAbas.querySelector(`.aba[data-aba="${nome}"]`);
      if (!botaoAba) {
        botaoAba = document.createElement("button");
        botaoAba.type = "button";
        botaoAba.className = "aba";
        botaoAba.id = `aba-${nome}`;
        botaoAba.dataset.aba = nome;
        botaoAba.setAttribute("role", "tab");
        botaoAba.setAttribute("aria-controls", `painel-${nome}`);
        botaoAba.setAttribute("aria-selected", "false");
        botaoAba.textContent = registro.titulo || nome[0].toUpperCase() + nome.slice(1);
        caixaAbas.appendChild(botaoAba);
      }
      if (!telaPainel.querySelector(`[data-painel-aba="${nome}"]`)) {
        const secao = document.createElement("section");
        secao.className = "painel__aba";
        secao.id = `painel-${nome}`;
        secao.dataset.painelAba = nome;
        secao.setAttribute("role", "tabpanel");
        secao.setAttribute("aria-labelledby", `aba-${nome}`);
        secao.hidden = true;
        telaPainel.appendChild(secao);
      }
      botaoAba.hidden = false;
      // Itens do menu da aba (um só, ou um por parte) e o título do grupo deles
      document.querySelectorAll(`.menu [data-tela="${nome}"]`).forEach((item) => {
        item.hidden = false;
      });
      document.querySelectorAll(`.menu [data-grupo="${nome}"]`).forEach((g) => { g.hidden = false; });
    });
  }
  function mostrarAba(nome) {
    aba = ehAba(nome) ? nome : abaInicial();
    caixaAbas.querySelectorAll(".aba").forEach((b) => {
      const sim = b.dataset.aba === aba;
      b.setAttribute("aria-selected", String(sim));
      b.tabIndex = sim ? 0 : -1;
    });
    telaPainel.querySelectorAll("[data-painel-aba]").forEach((s) => { s.hidden = s.dataset.painelAba !== aba; });
    marcarMenu();
  }
  caixaAbas.addEventListener("click", (e) => {
    const b = e.target.closest(".aba");
    if (b) mostrarTela("painel", { aba: b.dataset.aba, rolar: false });
  });
  // Setas do teclado passam para a aba ao lado
  caixaAbas.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const visiveis = [...caixaAbas.querySelectorAll(".aba:not([hidden])")];
    const i = visiveis.findIndex((b) => b.dataset.aba === aba);
    if (i < 0) return;
    e.preventDefault();
    const outra = visiveis[(i + (e.key === "ArrowRight" ? 1 : -1) + visiveis.length) % visiveis.length];
    mostrarTela("painel", { aba: outra.dataset.aba, rolar: false });
    outra.focus();
  });

  /* ---------- Saudação e resumo ---------- */
  const FORMATO_DIA = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  function saudacao() {
    const h = new Date().getHours();
    return h >= 5 && h < 12 ? "Bom dia" : h >= 12 && h < 18 ? "Boa tarde" : "Boa noite";
  }
  function forte(conteudo) {
    const b = document.createElement("strong");
    b.textContent = conteudo;
    return b;
  }
  function desenharCabeca(docs) {
    document.querySelector("#painel-data").textContent = FORMATO_DIA.format(new Date());
    const nome = primeiroNome(nomeUsuario);
    document.querySelector("#painel-ola").textContent = `${saudacao()}${nome ? `, ${nome}` : ""}.`;
    const resumo = document.querySelector("#painel-resumo");
    if (!salvosCarregados) { resumo.textContent = "Carregando os números..."; return; }
    if (aba === "comercial") {
      const n = numerosDoMes(docs, mesPainel);
      const atual = mesPainel === mesHoje();
      const mesTexto = minuscula(rotuloMes(mesPainel));
      if (!n.orc.qtd && !n.ped.qtd) { resumo.textContent = `Nenhum pedido ou orçamento em ${mesTexto}${atual ? " ainda" : ""}.`; return; }
      resumo.replaceChildren(atual ? `Em ${mesTexto}, até agora: ` : `Em ${mesTexto}: `,
        forte(plural(n.orc.qtd, "orçamento", "orçamentos")), ", ", forte(plural(n.ped.qtd, "pedido", "pedidos")),
        " e ", forte(plural(n.conv.qtd, "orçamento convertido", "orçamentos convertidos")), ".");
    } else if (aba === "instalacao") {
      const n = numerosInstalacao(docs);
      resumo.replaceChildren("Instalações: ", forte(`${n.hoje.length} hoje`), ", ", forte(`${n.semana.length} nos próximos 7 dias`), " e ",
        forte(plural(n.prontosSemData.length, "pronto sem data", "prontos sem data")), ".");
      if (n.atrasadas.length) resumo.append(" ", forte(plural(n.atrasadas.length, "instalação atrasada", "instalações atrasadas")), ".");
    } else if (aba === "producao") {
      const mes = mesProducao === TODOS_MESES ? "" : mesProducao;
      const [aProduzir, emProducao, prontos] = contarEtapas(docsDaProducao(docs, mes), mes);
      resumo.replaceChildren(mes ? `Pedidos de ${minuscula(rotuloMes(mes))}: ` : "Agora, todos os meses: ", forte(`${aProduzir.contados.length} a produzir`), ", ",
        forte(`${emProducao.contados.length} em produção`), " e ",
        forte(plural(prontos.contados.length, "pronto", "prontos")), " para instalar.");
      const atrasados = aProduzir.atrasados + emProducao.atrasados;
      if (atrasados) resumo.append(" ", forte(plural(atrasados, "pedido atrasado", "pedidos atrasados")), ".");
    } else {
      const registro = window.painelAbas[aba];
      let t = "";
      try { t = registro && typeof registro.resumo === "function" ? String(registro.resumo(docs, { mes: mesPainel, dono: donoPainel }) || "") : ""; } catch (e) { t = ""; }
      resumo.textContent = t;
    }
  }

  /* ---------- Cartões do mês ---------- */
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
  function icone(id) {
    const s = el("svg", { class: "ico", "aria-hidden": "true" });
    el("use", { href: `#${id}` }, s);
    return s;
  }
  // Comparação com o mês anterior: "▲ 2 a mais que outubro"
  function variacao(alvo, atual, anterior, mesAnterior) {
    alvo.className = "variacao";
    if (!salvosCarregados) return alvo.replaceChildren();
    const dif = atual - anterior;
    const nome = minuscula(rotuloMes(mesAnterior));
    if (!dif) return alvo.replaceChildren(`igual a ${nome}`);
    alvo.classList.add(dif > 0 ? "variacao--sobe" : "variacao--desce");
    alvo.replaceChildren(icone(dif > 0 ? "i-subiu" : "i-desceu"), `${Math.abs(dif)} a ${dif > 0 ? "mais" : "menos"} que ${nome}`);
  }
  // Anel com a porcentagem de orçamentos convertidos
  function anel(pct) {
    const s = el("svg", { viewBox: "0 0 44 44", width: 44, height: 44, "aria-hidden": "true" });
    const r = 18, volta = 2 * Math.PI * r;
    el("circle", { cx: 22, cy: 22, r, fill: "none", stroke: "#EFEDE6", "stroke-width": 5 }, s);
    if (pct > 0) {
      el("circle", {
        cx: 22, cy: 22, r, fill: "none", stroke: "#1A1A1A", "stroke-width": 5, "stroke-linecap": "round",
        "stroke-dasharray": `${um((volta * Math.min(pct, 100)) / 100)} ${um(volta)}`, transform: "rotate(-90 22 22)",
      }, s);
    }
    texto(`${pct}%`, { x: 22, y: 25.6, "text-anchor": "middle", "font-size": pct >= 100 ? 9 : 10.5, "font-weight": 800, fill: "#1F2523" }, s);
    return s;
  }
  function desenharCartoes(docs) {
    const n = numerosDoMes(docs, mesPainel);
    const anterior = somarMes(mesPainel, -1);
    const a = numerosDoMes(docs, anterior);
    const pronto = salvosCarregados;
    const por = (id, t) => { document.querySelector(id).textContent = t; };
    por("#kpi-ped-valor", pronto ? reais.format(n.ped.valor) : "-");
    por("#kpi-ped-qtd", pronto ? plural(n.ped.qtd, "pedido", "pedidos") : "-");
    variacao(document.querySelector("#kpi-ped-var"), n.ped.qtd, a.ped.qtd, anterior);
    por("#kpi-orc-valor", pronto ? reais.format(n.orc.valor) : "-");
    por("#kpi-orc-qtd", pronto ? plural(n.orc.qtd, "orçamento", "orçamentos") : "-");
    variacao(document.querySelector("#kpi-orc-var"), n.orc.qtd, a.orc.qtd, anterior);
    const pct = n.orc.qtd ? Math.round((n.conv.qtd / n.orc.qtd) * 100) : 0;
    por("#kpi-conv-qtd", pronto ? String(n.conv.qtd) : "-");
    por("#kpi-conv-sub", !pronto ? "Orçamentos aprovados" : !n.orc.qtd ? "Nenhum orçamento no mês"
      : `de ${plural(n.orc.qtd, "orçamento", "orçamentos")} (${pct}%) · ${reais.format(n.conv.valor)}`);
    document.querySelector("#kpi-conv-anel").replaceChildren(anel(pronto ? pct : 0));
    document.querySelectorAll(".kpi[data-lista]").forEach((k) => k.setAttribute("aria-expanded", String(k.dataset.lista === listaMes)));
  }
  // Clicar num cartão abre (ou fecha) a lista do mês logo abaixo
  document.querySelectorAll(".kpi[data-lista]").forEach((k) => k.addEventListener("click", () => {
    const abrir = listaMes !== k.dataset.lista;
    listaMes = abrir ? k.dataset.lista : "";
    desenharPainel();
    if (abrir) caixaListaMes.scrollIntoView({ block: telaEstreita.matches ? "start" : "nearest" });
  }));

  /* ---------- Lista do mês ---------- */
  const NOMES_LISTA = {
    ped: { titulo: "Pedidos do mês", um: "pedido", varios: "pedidos", vazio: "Nenhum pedido", tipo: "Pedido" },
    orc: { titulo: "Orçamentos do mês", um: "orçamento", varios: "orçamentos", vazio: "Nenhum orçamento", tipo: "Orçamento" },
    conv: { titulo: "Orçamentos convertidos do mês", um: "orçamento convertido", varios: "orçamentos convertidos", vazio: "Nenhum orçamento convertido", tipo: "Orçamento" },
  };
  caixaListaMes.querySelectorAll("[data-lista-tipo]").forEach((c) => c.addEventListener("click", () => {
    listaMes = c.dataset.listaTipo;
    desenharPainel();
  }));
  document.querySelector("#lista-mes-fechar").addEventListener("click", () => {
    const cartao = document.querySelector(`.kpi[data-lista="${listaMes}"]`);
    listaMes = "";
    desenharPainel();
    if (cartao) cartao.focus();
  });
  document.querySelector("#lista-mes-todos").addEventListener("click", () => {
    abrirListaCom({ tipo: (NOMES_LISTA[listaMes] || NOMES_LISTA.orc).tipo, mes: mesPainel });
  });
  function desenharListaMes(docs) {
    caixaListaMes.hidden = !listaMes;
    if (!listaMes) return;
    const nomes = NOMES_LISTA[listaMes];
    const lista = docsDaLista(docs, mesPainel, listaMes)
      .sort((a, b) => dataDoc(b).localeCompare(dataDoc(a)) || String(b.numero || "").localeCompare(String(a.numero || "")));
    const mesTexto = nomeMes(mesPainel);
    document.querySelector("#lista-mes-olho").textContent = mesTexto;
    document.querySelector("#lista-mes-titulo").textContent = nomes.titulo;
    document.querySelector("#lista-mes-resumo").textContent = !salvosCarregados ? "Carregando..."
      : lista.length ? `${plural(lista.length, nomes.um, nomes.varios)} · ${reais.format(somaTotais(lista))}` : "";
    caixaListaMes.querySelectorAll("[data-lista-tipo]").forEach((c) => {
      c.setAttribute("aria-pressed", String(c.dataset.listaTipo === listaMes));
      c.querySelector("b").textContent = salvosCarregados ? String(docsDaLista(docs, mesPainel, c.dataset.listaTipo).length) : "-";
    });
    const todos = document.querySelector("#lista-mes-todos");
    todos.textContent = listaMes === "ped" ? "Ver estes pedidos em Orçamentos" : "Ver os orçamentos do mês em Orçamentos";
    todos.hidden = !salvosCarregados || !lista.length;
    const ul = document.querySelector("#lista-mes-itens");
    if (!salvosCarregados) return ul.replaceChildren(itemVazio("Carregando..."));
    if (!lista.length) return ul.replaceChildren(itemVazio(`${nomes.vazio} em ${minuscula(mesTexto)}.`));
    ul.replaceChildren(...lista.map((o) => {
      const li = document.createElement("li");
      const data = document.createElement("span");
      data.className = "docs__data";
      data.textContent = o.data ? dataBR(o.data).slice(0, 5) : "";
      const tag = etiquetaDoc(o);
      tag.classList.add("docs__tag");
      const cliente = document.createElement("span");
      cliente.className = "docs__cliente";
      cliente.textContent = o.cliente || "sem nome";
      const info = [virouPedido(o) ? `veio do orçamento ${o.origem}` : "", o.bairro, o.dono && o.dono !== usuarioAtual ? `feito por ${o.dono}` : ""].filter(Boolean).join(" · ");
      if (info) {
        const small = document.createElement("small");
        small.textContent = info;
        cliente.appendChild(small);
      }
      const valor = document.createElement("span");
      valor.className = "docs__valor";
      valor.textContent = reais.format(o.total || 0);
      li.append(data, tag, cliente, etiquetaStatus(o.status), valor, botao("Abrir", "btn btn--linha docs__abrir", () => abrirSalvo(o.id, o.total)));
      return li;
    }));
  }

  /* ---------- Gráfico do ano: colunas por mês ----------
     Coluna azul = orçamentos (a parte escura embaixo são os convertidos); coluna laranja = pedidos.
     Cores validadas: azul claro + marinho (mesmo tom, claro -> escuro) e dourado da marca. */
  const SERIES = [
    { chave: "orc", nome: "Orçamentos", cor: "#BDB8AA", um: "orçamento", varios: "orçamentos" },
    { chave: "conv", nome: "Convertidos", cor: "#1A1A1A", um: "convertido", varios: "convertidos" },
    { chave: "ped", nome: "Pedidos", cor: "#F2B600", um: "pedido", varios: "pedidos" },
  ];
  const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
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
  // Coluna com os cantos de cima arredondados (a base fica reta, no zero)
  function caminhoColuna(x0, y0, w, h, r) {
    if (h <= 0.5) return "";
    r = Math.max(0, Math.min(r, w / 2, h));
    return `M${um(x0)},${um(y0 + h)}V${um(y0 + r)}Q${um(x0)},${um(y0)} ${um(x0 + r)},${um(y0)}` +
      `H${um(x0 + w - r)}Q${um(x0 + w)},${um(y0)} ${um(x0 + w)},${um(y0 + r)}V${um(y0 + h)}Z`;
  }

  function desenharGrafico(docs) {
    const ano = Number(mesPainel.slice(0, 4));
    const sel = Number(mesPainel.slice(5, 7)) - 1;
    const dados = MESES_CURTOS.map((_, i) => numerosDoMes(docs, `${ano}-${doisDigitos(i + 1)}`));
    const atual = mesHoje();
    const anoHoje = Number(atual.slice(0, 4));
    const ultimoComDados = dados.reduce((u, d, i) => (d.ped.qtd || d.orc.qtd ? i : u), -1);
    // Ano de hoje: até o mês atual (os meses que ainda não chegaram ficam vazios)
    const ate = ano < anoHoje ? 11 : ano === anoHoje ? Math.max(Number(atual.slice(5, 7)) - 1, ultimoComDados) : ultimoComDados;
    grafico = { ano, dados, ate, sel };
    document.querySelector("#grafico-titulo").textContent = `Pedidos e orçamentos em ${ano}`;
    areaGrafico.hidden = verTabela;
    caixaTabela.hidden = !verTabela;
    botaoBaixar.hidden = verTabela;
    if (verTabela) return desenharTabela();
    if (!salvosCarregados) { areaGrafico.replaceChildren(paragrafo("grafico__vazio", "Carregando os números...")); return; }

    const tinhaFoco = areaGrafico.contains(document.activeElement);
    const W = Math.max(300, Math.round(areaGrafico.clientWidth || 0));
    larguraGrafico = W;
    const pequeno = W < 620;
    const H = pequeno ? 260 : 320;
    const M = { e: pequeno ? 28 : 40, d: pequeno ? 4 : 12, t: 26, b: 32 };
    const pw = W - M.e - M.d, ph = H - M.t - M.b, passo = pw / 12;
    const x = (i) => M.e + passo * (i + 0.5);
    const visiveis = dados.slice(0, ate + 1);
    const maior = Math.max(4, ...visiveis.flatMap((d) => [d.ped.qtd, d.orc.qtd]));
    const { topo, marcas } = escala(maior);
    const y = (v) => M.t + ph - (v / topo) * ph;
    const base = y(0);
    // Largura das colunas e o vão entre a azul e a laranja de cada mês
    const larg = Math.max(5, Math.min(22, passo * 0.3));
    const vao = Math.max(2, Math.min(5, passo * 0.07));
    const xOrc = (i) => x(i) - vao / 2 - larg;
    const xPed = (i) => x(i) + vao / 2;

    const s = el("svg", {
      xmlns: NS, width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", tabindex: "0",
      "aria-label": `Gráfico de colunas com a quantidade de orçamentos (e quantos foram convertidos) e de pedidos por mês em ${ano}. ` +
        `${nomeMes(mesPainel)}: ${dados[sel].orc.qtd} orçamentos, ${dados[sel].conv.qtd} convertidos e ${dados[sel].ped.qtd} pedidos. Use as setas para mudar o mês.`,
    });
    // Faixa areia no mês escolhido
    el("rect", { x: um(x(sel) - passo / 2 + 2), y: M.t - 20, width: um(Math.max(4, passo - 4)), height: ph + 20 + M.b - 4, rx: 12, fill: "#F6F5F1" }, s);
    // Grade e números do eixo
    marcas.forEach((v) => {
      el("line", { x1: M.e, x2: W - M.d, y1: um(y(v)), y2: um(y(v)), stroke: v ? "#ece7dc" : "#cfc8b8", "stroke-width": 1 }, s);
      texto(String(v), { x: M.e - 8, y: um(y(v)) + 4, "text-anchor": "end", "font-size": 11, fill: "#4d5551" }, s);
    });
    // Nome dos meses (no celular bem estreito, só a inicial)
    MESES_CURTOS.forEach((nome, i) => {
      texto(passo < 30 ? nome[0] : nome, {
        x: um(x(i)), y: H - 10, "text-anchor": "middle", "font-size": 11.5,
        "font-weight": i === sel ? 800 : 600, fill: i === sel ? "#1A1A1A" : "#4d5551",
      }, s);
    });
    visiveis.forEach((d, i) => {
      // Orçamentos: convertidos (marinho) embaixo e o resto (azul claro) em cima, com 2px de vão
      const conv = Math.min(d.conv.qtd, d.orc.qtd);
      if (conv > 0) el("path", { d: caminhoColuna(xOrc(i), y(conv), larg, base - y(conv), d.orc.qtd > conv ? 0 : 4), fill: SERIES[1].cor }, s);
      if (d.orc.qtd > conv) {
        const fundo = conv > 0 ? y(conv) - 2 : base;
        el("path", { d: caminhoColuna(xOrc(i), y(d.orc.qtd), larg, fundo - y(d.orc.qtd), 4), fill: SERIES[0].cor }, s);
      }
      if (d.ped.qtd > 0) el("path", { d: caminhoColuna(xPed(i), y(d.ped.qtd), larg, base - y(d.ped.qtd), 4), fill: SERIES[2].cor }, s);
    });
    if (sel <= ate) numerosDoMesNoGrafico(s, dados[sel], { cx: x(sel), xo: xOrc(sel) + larg / 2, xp: xPed(sel) + larg / 2, y, base, larg });
    // Linha que acompanha o mouse e área de toque (não vão para a imagem baixada)
    const guia = el("rect", { x: 0, y: M.t - 20, width: um(Math.max(4, passo - 4)), height: ph + 20 + M.b - 4, rx: 12, fill: "none", stroke: "#cfc8b8", "stroke-width": 1.5, visibility: "hidden", "data-sem-imagem": "1" }, s);
    const toque = el("rect", { x: M.e, y: 0, width: pw, height: H, fill: "transparent", "data-sem-imagem": "1", style: "cursor:pointer" }, s);
    const balao = document.createElement("div");
    balao.className = "grafico__balao";
    balao.hidden = true;

    const mostrarBalao = (i) => {
      if (i > ate) return esconderBalao();
      guia.setAttribute("x", um(x(i) - passo / 2 + 2));
      guia.setAttribute("visibility", i === sel ? "hidden" : "visible");
      const titulo = document.createElement("p");
      titulo.textContent = nomeMes(`${ano}-${doisDigitos(i + 1)}`);
      const lista = document.createElement("ul");
      SERIES.forEach((serie) => {
        const n = dados[i][serie.chave];
        const li = document.createElement("li");
        const marca = document.createElement("i");
        marca.style.setProperty("--c", serie.cor);
        const qtd = document.createElement("strong");
        qtd.textContent = `${n.qtd} ${n.qtd === 1 ? serie.um : serie.varios}`;
        const valor = document.createElement("span");
        valor.textContent = reais.format(n.valor);
        li.append(marca, qtd, valor);
        lista.appendChild(li);
      });
      balao.replaceChildren(titulo, lista);
      balao.hidden = false;
      const proporcao = areaGrafico.clientWidth / W;
      let esquerda = (x(i) + passo / 2) * proporcao + 8;
      if (esquerda + balao.offsetWidth > areaGrafico.clientWidth) esquerda = (x(i) - passo / 2) * proporcao - 8 - balao.offsetWidth;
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
    // Clicar (ou tocar) num mês: os cartões (e a lista aberta) passam a mostrar aquele mês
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

  // Números do mês escolhido em cima das colunas (e os convertidos dentro da parte escura, se couber)
  function numerosDoMesNoGrafico(s, d, { cx, xo, xp, y, base, larg }) {
    const fonte = `800 12px ${FONTE}`;
    const to = String(d.orc.qtd), tp = String(d.ped.qtd);
    let yo = y(d.orc.qtd) - 7, yp = y(d.ped.qtd) - 7;
    let ancoraO = "middle", ancoraP = "middle", xO = xo, xP = xp;
    const wo = larguraTexto(to, fonte), wp = larguraTexto(tp, fonte);
    // Muito perto um do outro: afasta para os lados (azul para a esquerda, laranja para a direita)
    if (Math.abs(yo - yp) < 14 && wo / 2 + wp / 2 + 3 > xp - xo) { ancoraO = "end"; ancoraP = "start"; xO = cx - 2; xP = cx + 2; }
    texto(to, { x: um(xO), y: um(yo), "text-anchor": ancoraO, "font-size": 12, "font-weight": 800, fill: "#1F2523" }, s);
    texto(tp, { x: um(xP), y: um(yp), "text-anchor": ancoraP, "font-size": 12, "font-weight": 800, fill: "#1F2523" }, s);
    const hConv = base - y(Math.min(d.conv.qtd, d.orc.qtd));
    if (d.conv.qtd && hConv >= 18 && larg >= 15) {
      texto(String(d.conv.qtd), { x: um(xo), y: um(base - hConv / 2 + 4), "text-anchor": "middle", "font-size": 11, "font-weight": 800, fill: "#ffffff" }, s);
    }
  }

  // Ver os mesmos números em tabela
  function desenharTabela() {
    const { ano, dados, ate, sel } = grafico;
    if (!salvosCarregados) { caixaTabela.replaceChildren(paragrafo("grafico__vazio", "Carregando os números...")); return; }
    if (ate < 0) { caixaTabela.replaceChildren(paragrafo("grafico__vazio", `Nenhum pedido ou orçamento em ${ano}.`)); return; }
    const tabela = document.createElement("table");
    const cab = tabela.createTHead().insertRow();
    ["Mês", ...SERIES.map((serie) => serie.nome)].forEach((t) => {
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
    texto(`Pedidos e orçamentos em ${grafico.ano} · C&R Serviços em Cortinas`, { x: 16, y: 26, "font-size": 15, "font-weight": 800, fill: "#1F2523" }, img);
    let lx = 16;
    SERIES.forEach((serie) => {
      el("rect", { x: lx, y: 46, width: 12, height: 12, rx: 3, fill: serie.cor }, img);
      texto(serie.nome, { x: lx + 18, y: 56, "font-size": 12, "font-weight": 600, fill: "#4d5551" }, img);
      lx += 18 + larguraTexto(serie.nome, `600 12px ${FONTE}`) + 20;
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
  // A largura da tela mudou (girou o celular, recolheu o menu...): redesenha o gráfico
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
    e.textContent = nomeStatus(status);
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
    { nome: "A produzir", classe: "etapa-1", status: "Aprovado", prazo: true, tem: (o) => o.status === "Aprovado" || (o.tipo === "Pedido" && (!o.status || o.status === "Orçamento")) },
    { nome: "Em produção", classe: "etapa-2", status: "Em produção", prazo: true, tem: (o) => o.status === "Em produção" },
    { nome: "Pronto para instalar", classe: "etapa-3", status: "Pronto", data: true, tem: (o) => o.status === "Pronto" },
    { nome: "Entregues", classe: "etapa-4", status: "Instalado", tem: (o) => o.status === "Instalado", recentes: true },
  ];
  /* Data de pronto: quantos dias faltam (negativo = atrasado; null = sem data) */
  function diasParaPronto(o) {
    if (!o.pronto) return null;
    const [a, m, d] = o.pronto.split("-").map(Number);
    const [ah, mh, dh] = hoje().split("-").map(Number);
    return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(ah, mh - 1, dh)) / 864e5);
  }
  const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  function textoPronto(o) {
    // Pronto para instalar: o dia em que ficou pronto
    if (o.status === "Pronto") {
      if (!o.pronto) return { texto: "Sem data de pronto", classe: "" };
      const [a, m, d] = o.pronto.split("-").map(Number);
      const n = -diasParaPronto(o);
      const dia = `${DIAS_SEMANA[new Date(a, m - 1, d).getDay()]}, ${doisDigitos(d)}/${doisDigitos(m)}`;
      return { texto: n > 0 ? `Pronto desde ${dia} (${plural(n, "dia", "dias")})` : n === 0 ? "Ficou pronto hoje" : `Fica pronto ${dia}`, classe: "prazo--ok" };
    }
    const n = diasParaPronto(o);
    if (n === null) return { texto: "Sem data para ficar pronto", classe: "" };
    const [a, m, d] = o.pronto.split("-").map(Number);
    const dia = `${DIAS_SEMANA[new Date(a, m - 1, d).getDay()]}, ${doisDigitos(d)}/${doisDigitos(m)}`;
    if (n < 0) return { texto: `Atrasado ${plural(-n, "dia", "dias")} (era ${dia})`, classe: "prazo--atrasado" };
    if (n === 0) return { texto: "Fica pronto hoje", classe: "prazo--hoje" };
    if (n === 1) return { texto: `Fica pronto amanhã`, classe: "prazo--perto" };
    return { texto: `Faltam ${n} dias (${dia})`, classe: n <= 3 ? "prazo--perto" : "prazo--ok" };
  }
  // Pedidos que aparecem na Produção de um mês: os do mês e, em "Pronto para instalar", também os
  // de meses anteriores que já estão prontos e ainda não foram entregues (só saem quando viram Instalado)
  const prontoDeMesAnterior = (o, mes) => o.status === "Pronto" && /^20\d{2}-\d{2}$/.test(mesDe(o) || "") && mesDe(o) < mes;
  const docsDaProducao = (docs, mes) => mes ? docs.filter((o) => mesDe(o) === mes || prontoDeMesAnterior(o, mes)) : docs;
  // Pedidos de cada etapa. "contados" é o que entra nos números (Instalados: só os dos últimos 30 dias;
  // com um mês escolhido na Produção, docs já vem só com os pedidos do mês e entram todos os instalados dele)
  function contarEtapas(docs, mes = "") {
    const desde30 = Date.now() - 30 * 864e5;
    return ETAPAS.map((e) => {
      const lista = docs.filter(e.tem);
      // Instalados: os mais recentes primeiro. A produzir e Em produção: primeiro os que têm data de pronto
      // (a mais perto primeiro, atrasados no topo), depois os sem data, do mais antigo para o mais novo
      if (e.recentes) lista.sort((a, b) => String(b.atualizado).localeCompare(String(a.atualizado)));
      else if (e.prazo) lista.sort((a, b) => (a.pronto || "9999").localeCompare(b.pronto || "9999") || dataDoc(a).localeCompare(dataDoc(b)));
      else lista.sort((a, b) => dataDoc(a).localeCompare(dataDoc(b)));
      const contados = e.recentes && !mes ? lista.filter((o) => Date.parse(o.atualizado) >= desde30) : lista;
      const atrasados = e.prazo ? contados.filter((o) => diasParaPronto(o) < 0).length : 0;
      return { ...e, lista, contados, soma: somaTotais(contados), atrasados };
    });
  }
  // Produção agora (no Comercial): quantos pedidos em cada etapa; clicar abre a aba Produção
  function desenharAgora(docs) {
    const ul = document.querySelector("#producao-agora");
    if (!salvosCarregados) return ul.replaceChildren(itemVazio("Carregando..."));
    const etapas = contarEtapas(docs);
    const maior = Math.max(1, ...etapas.map((e) => e.contados.length));
    ul.replaceChildren(...etapas.map((e) => {
      const n = e.contados.length;
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = e.classe;
      const nome = document.createElement("span");
      nome.className = "agora__nome";
      nome.textContent = e.recentes ? `${e.nome} (30 dias)` : e.nome;
      const qtd = document.createElement("span");
      qtd.className = "agora__qtd";
      qtd.textContent = String(n);
      const barra = document.createElement("span");
      barra.className = "agora__barra";
      barra.setAttribute("aria-hidden", "true");
      if (n) {
        const i = document.createElement("i");
        i.style.width = `${Math.round((n / maior) * 100)}%`;
        barra.appendChild(i);
      }
      const valor = document.createElement("span");
      valor.className = "agora__valor";
      valor.textContent = n ? reais.format(e.soma) : e.recentes ? "Nada entregue nos últimos 30 dias" : "Nada nesta etapa";
      if (e.atrasados) {
        const at = document.createElement("span");
        at.className = "prazo prazo--atrasado";
        at.textContent = plural(e.atrasados, "atrasado", "atrasados");
        valor.append(" ", at);
      }
      b.append(nome, qtd, barra, valor);
      b.title = "Abrir a produção";
      b.addEventListener("click", () => mostrarTela("painel", { aba: "producao" }));
      li.appendChild(b);
      return li;
    }));
  }
  // Quantos aparecem em cada etapa antes do "Mostrar mais" (no celular, menos)
  const etapasAbertas = new Set();
  /* No celular a Produção fica em caixinhas: cada etapa fechada (nome, quantidade e valor) e, dentro dela,
     cada pedido mostra só nº, cliente, valor e o prazo. Um toque abre; o que estava aberto continua aberto. */
  const colunasAbertas = new Set();
  const fichasAbertas = new Set();
  function ficha(o, comPrazo, deOutroMes = false) {
    const li = document.createElement("li");
    li.className = `ficha${fichasAbertas.has(o.id) ? " ficha--aberta" : ""}`;
    li.addEventListener("click", (ev) => {
      if (!telaEstreita.matches || ev.target.closest("select, input, button, label, a")) return;
      const aberta = li.classList.toggle("ficha--aberta");
      if (aberta) fichasAbertas.add(o.id); else fichasAbertas.delete(o.id);
    });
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
    STATUS.forEach((s) => sel.appendChild(new Option(nomeStatus(s), s, false, s === (o.status || "Orçamento"))));
    sel.addEventListener("change", async () => {
      sel.disabled = true;
      const res = await mudarStatus(o, sel.value);
      // Passou para "Pronto" sem data: fica com a data de hoje (dá para trocar no campo "Pronto em")
      const extra = res.ok && sel.value === "Pronto" && o.pronto ? ` Pronto em ${dataBR(o.pronto)}.` : "";
      avisoTela(res.ok ? `Nº ${o.numero}: status "${nomeStatus(sel.value)}".${extra}` : res.erro || "Não deu certo, tente de novo.", res.ok);
      desenharPainel();
    });
    acoes.append(soAcompanha() ? "" : sel, botao("Abrir", "btn btn--linha", () => abrirSalvo(o.id, o.total)));
    li.append(topo, cliente, info);
    if (deOutroMes) {
      const antigo = document.createElement("span");
      antigo.className = "prazo ficha__antigo";
      antigo.textContent = `Pedido de ${minuscula(rotuloMes(mesDe(o)))}, ainda não entregue`;
      li.appendChild(antigo);
    }
    if (soAcompanha()) {
      if (comPrazo) li.appendChild(prazosParaVer(o, li));
    } else {
      if (comPrazo) li.appendChild(campoPronto(o, li));
      if (o.status === "Pronto") li.appendChild(campoInstalacao(o));
    }
    li.appendChild(acoes);
    return li;
  }
  // Só para acompanhar (vendedor): quando fica pronto e o dia da instalação, sem os campos
  function prazosParaVer(o, li) {
    const caixa = document.createElement("div");
    caixa.className = "ficha__prazo";
    const linha = (t) => caixa.appendChild(Object.assign(document.createElement("span"), { className: `prazo ${t.classe}`, textContent: t.texto }));
    const pronto = textoPronto(o);
    linha(pronto);
    li.classList.toggle("ficha--atrasada", pronto.classe === "prazo--atrasado");
    if (o.instalacao || o.status === "Pronto") linha(textoInstalacao(o));
    return caixa;
  }
  // "Fica pronto em": aviso colorido (atrasado, hoje, perto) e o campo de data, que salva na hora
  function campoPronto(o, li) {
    const caixa = document.createElement("div");
    caixa.className = "ficha__prazo";
    const aviso = document.createElement("span");
    aviso.className = "prazo";
    const rotulo = document.createElement("label");
    rotulo.className = "ficha__data";
    const txt = document.createElement("span");
    txt.textContent = o.status === "Pronto" ? "Ficou pronto em" : "Pronto em";
    const campo = document.createElement("input");
    campo.type = "date";
    campo.value = o.pronto || "";
    campo.setAttribute("aria-label", `Data em que fica pronto: ${o.numero || ""} (${o.cliente || "sem nome"})`);
    rotulo.append(txt, campo);
    const mostrar = () => {
      const t = textoPronto(o);
      aviso.className = `prazo ${t.classe}`;
      aviso.textContent = t.texto;
      li.classList.toggle("ficha--atrasada", t.classe === "prazo--atrasado");
    };
    mostrar();
    // Salva só no botão (no iPhone a data muda a cada giro da roleta)
    const btPronto = document.createElement("button");
    btPronto.type = "button";
    btPronto.className = "btn btn--primario ficha__salvar";
    const marcarPronto = () => {
      const m = campo.value !== (o.pronto || "");
      btPronto.disabled = !m;
      btPronto.textContent = m ? "Salvar" : "Salvo";
      btPronto.className = `btn ${m ? "btn--primario" : "btn--linha"} ficha__salvar`;
      caixa.classList.toggle("ficha__instalacao--mudou", m);
    };
    campo.addEventListener("input", marcarPronto);
    campo.addEventListener("change", marcarPronto);
    btPronto.addEventListener("click", async () => {
      const valor = campo.value;
      if (valor === (o.pronto || "")) return;
      campo.disabled = btPronto.disabled = true;
      btPronto.textContent = "Salvando...";
      const res = await mudarPronto(o, valor);
      campo.disabled = false;
      marcarPronto();
      if (!res.ok) {
        campo.value = o.pronto || "";
        marcarPronto();
        return avisoTela(res.erro, false);
      }
      const nome = `Nº ${o.numero}`;
      avisoTela(valor
        ? `${nome}: fica pronto em ${dataBR(valor)}.${res.local ? " (Guardado só neste aparelho por enquanto.)" : ""}`
        : `${nome}: data de pronto apagada.`, true);
      desenharPainel();
    });
    marcarPronto();
    caixa.append(aviso, rotulo, btPronto);
    return caixa;
  }
  function desenharProducao(docs) {
    const caixaKpis = document.querySelector("#kpis-producao");
    const quadro = document.querySelector("#quadro-producao");
    const barra = document.querySelector("#producao-barra");
    const geral = document.querySelector("#producao-geral");
    if (!salvosCarregados) {
      caixaKpis.replaceChildren();
      barra.replaceChildren();
      geral.hidden = true;
      quadro.replaceChildren(paragrafo("grafico__vazio", "Carregando..."));
      return;
    }
    const mes = mesProducao === TODOS_MESES ? "" : mesProducao;
    const docsMes = docsDaProducao(docs, mes);
    desenharBarraProducao(barra, docs, mes);
    desenharGeralProducao(geral, docs, mes);
    const maxFichas = telaEstreita.matches ? 4 : 8;
    const cartoes = [], colunas = [];
    contarEtapas(docsMes, mes).forEach((e) => {
      const { lista, contados, soma } = e;
      const cartao = document.createElement("article");
      cartao.className = `kpi kpi--etapa ${e.classe}`;
      const topo = document.createElement("div");
      topo.className = "kpi__topo";
      const h2 = document.createElement("h2");
      h2.textContent = e.nome;
      topo.appendChild(h2);
      if (e.recentes && !mes) {
        const p = document.createElement("span");
        p.className = "kpi__mes";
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
      if (e.atrasados) {
        const at = document.createElement("span");
        at.className = "prazo prazo--atrasado kpi__atrasados";
        at.textContent = plural(e.atrasados, "atrasado", "atrasados");
        cartao.appendChild(at);
      }
      cartoes.push(cartao);

      const coluna = document.createElement("section");
      const colunaAberta = colunasAbertas.has(e.nome);
      coluna.className = `coluna ${e.classe}${colunaAberta ? " coluna--aberta" : ""}`;
      coluna.setAttribute("aria-label", e.nome);
      // Cabeçalho da etapa: no celular é o botão que abre e fecha a caixinha
      const cabBotao = document.createElement("button");
      cabBotao.type = "button";
      cabBotao.className = "coluna__cab";
      cabBotao.setAttribute("aria-expanded", String(colunaAberta));
      cabBotao.addEventListener("click", () => {
        if (!telaEstreita.matches) return;
        const aberta = coluna.classList.toggle("coluna--aberta");
        cabBotao.setAttribute("aria-expanded", String(aberta));
        if (aberta) colunasAbertas.add(e.nome); else colunasAbertas.delete(e.nome);
      });
      const cab = document.createElement("div");
      cab.className = "coluna__topo";
      const h3 = document.createElement("h3");
      h3.textContent = e.nome;
      const qtd = document.createElement("span");
      qtd.className = "coluna__qtd";
      qtd.textContent = String(contados.length);
      cab.append(h3, qtd);
      const somaTxt = paragrafo("coluna__soma", contados.length
        ? reais.format(soma) + (e.recentes && !mes ? " · últimos 30 dias" : "")
        : e.recentes ? (mes ? "Nada entregue deste mês" : "Nada entregue nos últimos 30 dias") : "Nada nesta etapa");
      if (e.atrasados) {
        const at = document.createElement("span");
        at.className = "prazo prazo--atrasado coluna__atrasados";
        at.textContent = plural(e.atrasados, "atrasado", "atrasados");
        somaTxt.append(" ", at);
      }
      cabBotao.append(cab, somaTxt);
      const corpo = document.createElement("div");
      corpo.className = "coluna__corpo";
      const ul = document.createElement("ul");
      ul.className = "coluna__lista";
      const aberta = etapasAbertas.has(e.nome);
      (aberta ? contados : contados.slice(0, maxFichas)).forEach((o) => ul.appendChild(ficha(o, e.prazo || e.data, mes && prontoDeMesAnterior(o, mes))));
      if (!contados.length) ul.appendChild(itemVazio(mes ? "Nenhum pedido deste mês aqui." : "Nenhum pedido aqui agora."));
      corpo.appendChild(ul);
      coluna.append(cabBotao, corpo);
      if (contados.length > maxFichas) {
        corpo.appendChild(botao(aberta ? "Mostrar menos" : `Mostrar mais ${contados.length - maxFichas}`, "link-botao", () => {
          if (aberta) etapasAbertas.delete(e.nome); else etapasAbertas.add(e.nome);
          desenharPainel();
        }));
      }
      if (e.recentes && !mes && lista.length > contados.length) {
        corpo.appendChild(botao(`Ver todos os entregues (${lista.length})`, "link-botao", () => abrirListaCom({ status: e.status })));
      }
      colunas.push(coluna);
    });
    caixaKpis.replaceChildren(...cartoes);
    quadro.replaceChildren(...colunas);
  }


  /* ---------- Instalação (aba própria): dia e período (manhã ou tarde) de cada instalação ---------- */
  const NOME_PERIODO = { manha: "manhã", tarde: "tarde" };
  // Pedidos ainda não entregues (A produzir, Em produção e Pronto para instalar), de todos os meses
  const naoEntregue = (o) => ETAPAS.slice(0, 3).some((e) => e.tem(o));
  function diasAte(data) {
    const [a, m, d] = data.split("-").map(Number);
    const [ah, mh, dh] = hoje().split("-").map(Number);
    return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(ah, mh - 1, dh)) / 864e5);
  }
  function diaCurto(data) {
    const [a, m, d] = data.split("-").map(Number);
    return `${DIAS_SEMANA[new Date(a, m - 1, d).getDay()]}, ${doisDigitos(d)}/${doisDigitos(m)}`;
  }
  function textoInstalacao(o) {
    if (!o.instalacao) return { texto: "Sem data de instalação", classe: "" };
    if (o.avulsa && o.feita) return { texto: `Montagem feita ${diaCurto(o.instalacao)}${o.montador ? ` · ${o.montador}` : ""}`, classe: "prazo--ok" };
    const n = diasAte(o.instalacao);
    const periodo = (o.periodo ? ` · ${NOME_PERIODO[o.periodo]}` : "") + (o.montador ? ` · ${o.montador}` : "");
    const quando = n === 0 ? "hoje" : n === 1 ? "amanhã" : diaCurto(o.instalacao);
    if (n < 0 && o.status !== "Instalado") return { texto: `Instalação atrasada (era ${diaCurto(o.instalacao)}${periodo})`, classe: "prazo--atrasado" };
    if (o.status === "Instalado") return { texto: `Instalado ${diaCurto(o.instalacao)}${periodo}`, classe: "prazo--ok" };
    return { texto: `Instalação ${quando}${periodo}`, classe: n === 0 ? "prazo--hoje" : n <= 2 ? "prazo--perto" : "prazo--ok" };
  }
  function numerosInstalacao(docs) {
    const abertos = docs.filter(naoEntregue);
    const agendados = abertos.filter((o) => o.instalacao).concat(montagensAbertas());
    const semData = abertos.filter((o) => !o.instalacao);
    const n = (o) => diasAte(o.instalacao);
    return {
      agendados, semData,
      atrasadas: agendados.filter((o) => n(o) < 0),
      hoje: agendados.filter((o) => n(o) === 0),
      amanha: agendados.filter((o) => n(o) === 1),
      semana: agendados.filter((o) => n(o) >= 0 && n(o) <= 7),
      prontosSemData: semData.filter((o) => o.status === "Pronto"),
    };
  }
  // Nomes de montadores já usados (sugestões do campo Montador)
  function listaMontadores() {
    let dl = document.querySelector("#lista-montadores");
    if (!dl) {
      dl = document.createElement("datalist");
      dl.id = "lista-montadores";
      document.body.appendChild(dl);
    }
    const nomes = [...new Set((typeof orcamentosSalvos !== "undefined" ? orcamentosSalvos : []).concat(montagens || []).map((o) => o.montador).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
    if (dl.dataset.chave !== nomes.join("|")) {
      dl.replaceChildren(...nomes.map((n) => new Option(n)));
      dl.dataset.chave = nomes.join("|");
    }
    return dl.id;
  }
  // Campo "Instalação": dia, período e montador, que salvam na hora
  function campoInstalacao(o, salvarFn = mudarInstalacao) {
    const caixa = document.createElement("div");
    caixa.className = "ficha__prazo ficha__instalacao";
    const aviso = document.createElement("span");
    const t = textoInstalacao(o);
    aviso.className = `prazo ${t.classe}`;
    aviso.textContent = t.texto;
    const rotulo = document.createElement("label");
    rotulo.className = "ficha__data";
    const txt = document.createElement("span");
    txt.textContent = "Instalação";
    const campo = document.createElement("input");
    campo.type = "date";
    campo.value = o.instalacao || "";
    campo.setAttribute("aria-label", `Dia da instalação: ${o.numero || ""} (${o.cliente || "sem nome"})`);
    rotulo.append(txt, campo);
    const linhaPeriodo = document.createElement("label");
    linhaPeriodo.className = "ficha__data";
    const txtP = document.createElement("span");
    txtP.textContent = "Período";
    const sel = document.createElement("select");
    sel.setAttribute("aria-label", `Período da instalação: ${o.numero || ""} (${o.cliente || "sem nome"})`);
    sel.append(new Option("Escolher", ""), new Option("Manhã", "manha"), new Option("Tarde", "tarde"));
    sel.value = o.periodo || "";
    sel.disabled = !o.instalacao;
    linhaPeriodo.append(txtP, sel);
    const linhaMontador = document.createElement("label");
    linhaMontador.className = "ficha__data";
    const txtM = document.createElement("span");
    txtM.textContent = "Montador";
    const montador = document.createElement("input");
    montador.type = "text";
    montador.maxLength = 40;
    montador.placeholder = "Nome";
    montador.autocomplete = "off";
    montador.value = o.montador || "";
    montador.setAttribute("list", listaMontadores());
    montador.setAttribute("aria-label", `Montador: ${o.numero || ""} (${o.cliente || "sem nome"})`);
    // Enter salva (no celular, o "ir" do teclado também)
    montador.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); salvar(); } });
    linhaMontador.append(txtM, montador);
    /* Só salva quando você toca em "Salvar": no iPhone, a data muda a cada giro da roleta,
       e salvar sozinho no meio da escolha perdia a data certa. */
    const btSalvar = document.createElement("button");
    btSalvar.type = "button";
    btSalvar.className = "btn btn--primario ficha__salvar";
    btSalvar.textContent = "Salvar";
    const lerCampos = () => ({
      data: campo.value,
      periodo: campo.value ? sel.value : "",
      quem: montador.value.replace(/\s+/g, " ").trim().slice(0, 40),
    });
    const mudou = () => { const v = lerCampos(); return v.data !== (o.instalacao || "") || v.periodo !== (o.periodo || "") || v.quem !== (o.montador || ""); };
    const marcar = () => {
      sel.disabled = !campo.value;
      const m = mudou();
      btSalvar.disabled = !m;
      btSalvar.textContent = m ? "Salvar" : "Salvo";
      btSalvar.className = `btn ${m ? "btn--primario" : "btn--linha"} ficha__salvar`;
      caixa.classList.toggle("ficha__instalacao--mudou", m);
    };
    const salvar = async () => {
      const { data, periodo, quem } = lerCampos();
      if (!mudou()) return;
      const soMontador = data === (o.instalacao || "") && periodo === (o.periodo || "");
      campo.disabled = sel.disabled = montador.disabled = btSalvar.disabled = true;
      btSalvar.textContent = "Salvando...";
      const res = await salvarFn(o, data, periodo, quem);
      campo.disabled = montador.disabled = false;
      marcar();
      if (!res.ok) {
        campo.value = o.instalacao || "";
        sel.value = o.periodo || "";
        montador.value = o.montador || "";
        marcar();
        return avisoTela(res.erro, false);
      }
      const nome = o.avulsa ? o.cliente : `Nº ${o.numero}`;
      const local = res.local ? " (Guardado só neste aparelho por enquanto.)" : "";
      avisoTela(soMontador
        ? (quem ? `${nome}: montador ${quem}.${local}` : `${nome}: montador apagado.`)
        : data
          ? `${nome}: instalação ${diaCurto(data).replace(/^\w+, /, "")}${periodo ? ` de ${NOME_PERIODO[periodo]}` : " (falta escolher manhã ou tarde)"}${quem ? ` com ${quem}` : ""}.${local}`
          : `${nome}: data de instalação apagada.`, true);
      desenharPainel();
    };
    ["input", "change"].forEach((ev) => [campo, sel, montador].forEach((c) => c.addEventListener(ev, marcar)));
    btSalvar.addEventListener("click", salvar);
    marcar();
    caixa.append(aviso, rotulo, linhaPeriodo, linhaMontador, btSalvar);
    return caixa;
  }
  /* Pagamento do pedido (dos recibos guardados nele): quanto já pagou e quanto falta.
     null enquanto os recibos ainda não foram lidos. A instalação é o dia de receber o restante. */
  function pagamentoDoDoc(o) {
    if (recibosPorLer(o)) return null;
    const recebido = centavos(somaRecibos(recibosDoDoc(o)));
    const falta = centavos((Number(o.total) || 0) - recebido);
    return { recebido, falta: falta > 0.005 ? falta : 0 };
  }
  const faltaReceber = (lista) => centavos(lista.reduce((t, o) => t + (o.avulsa ? 0 : (pagamentoDoDoc(o) || {}).falta || 0), 0));
  // Abre o pedido no Recibo, já no restante (ou no total, se ainda não pagou nada)
  const reciboDaInstalacao = (o) => abrirParaReceber(o.id);
  let lendoRecibos = false;
  // Instalador: endereço e telefone na própria ficha, porque ele não abre o pedido
  function contatoDaFicha(o) {
    const e = extrasDoDoc(o);
    const p = document.createElement("span");
    p.className = "ficha__info";
    p.append([e.endereco, e.cidade].filter(Boolean).join(", ") || "Sem endereço no pedido");
    if (e.telefone) p.append(" · ", Object.assign(document.createElement("a"), { href: `tel:${e.telefone}`, textContent: `tel. ${e.telefone}` }));
    return p;
  }
  // Pedido na agenda: nº, cliente, valor, etapa, o campo da instalação, o pagamento e "Instalado"
  function fichaInstalacao(o) {
    const li = document.createElement("li");
    const t = textoInstalacao(o);
    li.className = `ficha${fichasAbertas.has(o.id) ? " ficha--aberta" : ""}${t.classe === "prazo--atrasado" ? " ficha--atrasada" : ""}`;
    li.addEventListener("click", (ev) => {
      if (!telaEstreita.matches || ev.target.closest("select, input, button, label, a")) return;
      const aberta = li.classList.toggle("ficha--aberta");
      if (aberta) fichasAbertas.add(o.id); else fichasAbertas.delete(o.id);
    });
    const topo = document.createElement("div");
    topo.className = "ficha__topo";
    const valor = document.createElement("span");
    valor.className = "ficha__valor";
    valor.textContent = reais.format(o.total || 0);
    topo.append(etiquetaDoc(o), verValores() ? valor : "");
    const cliente = document.createElement("span");
    cliente.className = "ficha__cliente";
    cliente.textContent = o.cliente || "sem nome";
    const info = document.createElement("span");
    info.className = "ficha__info";
    const etapa = ETAPAS.find((e) => e.tem(o));
    info.append([o.bairro, o.dono && o.dono !== usuarioAtual ? `feito por ${o.dono}` : ""].filter(Boolean).join(" · "), " ", etiquetaStatus(etapa ? etapa.status : o.status));
    // Pagamento: o que já pagou e o que falta receber (o restante costuma ser no dia da instalação)
    const pag = pagamentoDoDoc(o);
    const pagamento = document.createElement("span");
    pagamento.className = `prazo ficha__pagamento${pag && pag.falta ? " ficha__pagamento--falta" : pag ? " prazo--ok" : ""}`;
    pagamento.textContent = !pag ? "Conferindo os recibos..."
      : !pag.falta ? "Pago por completo"
      : pag.recebido ? `Já pagou ${reais.format(pag.recebido)} · falta ${reais.format(pag.falta)}`
      : `Ainda não pagou · falta ${reais.format(pag.falta)}`;
    const acoes = document.createElement("div");
    acoes.className = "ficha__acoes";
    if (o.status === "Pronto") {
      const inst = botao("Instalado", "btn", async (ev) => {
        ev.currentTarget.disabled = true;
        // O saldo é lido antes: mudar o status muda o "alterado em" e os recibos ficariam "por ler"
        const p = pagamentoDoDoc(o);
        const res = await mudarStatus(o, "Instalado");
        if (!res.ok) { avisoTela(res.erro || "Não deu certo, tente de novo.", false); return desenharPainel(); }
        // Entregou e ainda falta receber: já abre o recibo do restante
        if (p && p.falta) return reciboDaInstalacao(o);
        avisoTela(`Nº ${o.numero}: entregue (Instalado).`, true);
        desenharPainel();
      });
      inst.title = pag && pag.falta ? "Marca como entregue e abre o recibo do restante" : "Marca como entregue";
      acoes.appendChild(inst);
    }
    if (pag && pag.falta) {
      const rec = botao(pag.recebido ? "Recibo do restante" : "Fazer recibo", "btn btn--linha", () => reciboDaInstalacao(o));
      rec.setAttribute("aria-label", `${rec.textContent}: ${o.numero || ""} (${o.cliente || "sem nome"})`);
      acoes.appendChild(rec);
    }
    if (verValores()) acoes.appendChild(botao("Abrir", "btn btn--linha", () => abrirSalvo(o.id, o.total)));
    const caixaInst = campoInstalacao(o);
    if (verValores()) caixaInst.insertBefore(pagamento, caixaInst.children[1]);
    else caixaInst.insertBefore(contatoDaFicha(o), caixaInst.children[1]);
    li.append(topo, cliente, info, caixaInst, acoes);
    return li;
  }

  /* ---------- Rota da instalação: ordem de visita pelo bairro (js/rota.js) ----------
     Cada pedido fica na posição aproximada do bairro dele. A rota sai do endereço de saída
     (cadastrado na tela, guardado no aparelho) e vai sempre para o pedido mais perto do anterior.
     O caminho rua por rua fica com o Google Maps. */
  const CHAVE_SAIDA = `${CHAVE_TELA.replace(/-tela$/, "")}-rota-saida`;
  const ROTA = window.ROTA || { bairros: {}, apelidos: {}, saida: { endereco: "", bairro: "" }, cidade: "" };
  // "Conj. Ceará 2" = "Conjunto Ceará II"; "Jd." = "Jardim"; "Pq." = "Parque"
  const semAcento = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim()
    .replace(/\bconj\b/g, "conjunto").replace(/\bjd\b/g, "jardim").replace(/\bpq\b/g, "parque").replace(/ 2$/, " ii").replace(/ 1$/, " i");
  const BAIRROS = new Map();
  Object.entries(ROTA.bairros || {}).forEach(([nome, pos]) => BAIRROS.set(semAcento(nome), { nome, pos }));
  Object.entries(ROTA.apelidos || {}).forEach(([apelido, nome]) => {
    const b = BAIRROS.get(semAcento(nome));
    if (b && !BAIRROS.has(semAcento(apelido))) BAIRROS.set(semAcento(apelido), b);
  });
  // Nomes mais compridos primeiro: "Praia do Futuro II" antes de "Praia do Futuro"
  const CHAVES_BAIRROS = [...BAIRROS.keys()].sort((a, b) => b.length - a.length);
  // Bairro conhecido pelo campo Bairro; se não, procura o nome do bairro no endereço
  function bairroDe(...textos) {
    for (const t of textos) {
      const k = semAcento(t);
      if (!k) continue;
      if (BAIRROS.has(k)) return BAIRROS.get(k);
      const achou = CHAVES_BAIRROS.find((c) => c.length > 3 && ` ${k} `.includes(` ${c} `));
      if (achou) return BAIRROS.get(achou);
    }
    return null;
  }
  function lerSaida() {
    try { return { ...ROTA.saida, ...(JSON.parse(localStorage.getItem(CHAVE_SAIDA)) || {}) }; } catch (e) { return { ...ROTA.saida }; }
  }
  function guardarSaida(saida) {
    try { localStorage.setItem(CHAVE_SAIDA, JSON.stringify(saida)); } catch (e) {}
  }
  // Distância em km (em linha reta, vezes 1,3 para lembrar que a rua não é reta)
  function km([a1, o1], [a2, o2]) {
    const r = Math.PI / 180, dA = (a2 - a1) * r, dO = (o2 - o1) * r;
    const h = Math.sin(dA / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin(dO / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h)) * 1.3;
  }
  // Endereço, cidade e telefone: do documento (pedido) ou da própria montagem sem pedido
  const extrasDe = (o) => (o.avulsa ? { endereco: o.endereco || "", cidade: "", telefone: o.telefone || "" } : extrasDoDoc(o));
  const lugarDe = (o) => { const e = extrasDe(o); return bairroDe(o.bairro, e.endereco); };
  // Ordem de visita: do ponto de partida, sempre o mais perto; os sem bairro conhecido vão no fim
  /* Prioridade (1º, 2º, 3º...) que você escolhe para um cliente, por exemplo por causa do horário dele:
     os com prioridade vão primeiro, nessa ordem, e o resto segue a rota pela distância. Guardada no aparelho. */
  const CHAVE_PRIORIDADE = `${CHAVE_TELA.replace(/-tela$/, "")}-rota-prioridade`;
  function lerPrioridades() {
    try { return JSON.parse(localStorage.getItem(CHAVE_PRIORIDADE)) || {}; } catch (e) { return {}; }
  }
  const prioridadeDe = (o) => Number(lerPrioridades()[o.id]) || 0;
  function mudarPrioridade(o, n) {
    const g = lerPrioridades();
    if (n) g[o.id] = n; else delete g[o.id];
    // Esquece pedidos que já não existem
    if (resumoPorId.size) Object.keys(g).forEach((id) => { if (!resumoPorId.has(id)) delete g[id]; });
    try { localStorage.setItem(CHAVE_PRIORIDADE, JSON.stringify(g)); } catch (e) {}
  }
  function seletorPrioridade(o) {
    const sel = document.createElement("select");
    sel.className = "rota-prioridade";
    sel.setAttribute("aria-label", `Prioridade na rota: ${o.cliente || "sem nome"}`);
    sel.title = "Prioridade: quem vai primeiro, mesmo mais longe";
    sel.appendChild(new Option("Prioridade", ""));
    for (let i = 1; i <= 9; i++) sel.appendChild(new Option(`${i}º`, String(i)));
    sel.value = prioridadeDe(o) ? String(prioridadeDe(o)) : "";
    sel.addEventListener("change", () => {
      mudarPrioridade(o, Number(sel.value) || 0);
      avisoTela(sel.value ? `${o.cliente || "Cliente"}: prioridade ${sel.value}º na rota.` : `${o.cliente || "Cliente"}: sem prioridade, segue pela distância.`, true);
      desenharPainel();
    });
    return sel;
  }
  function ordenarRota(pedidos, inicio) {
    const conhecidos = [], semLugar = [];
    const ordem = [];
    let aqui = inicio;
    // Primeiro os com prioridade, na ordem que você escolheu
    pedidos.filter(prioridadeDe).sort((a, b) => prioridadeDe(a) - prioridadeDe(b)).forEach((o) => {
      const l = lugarDe(o);
      ordem.push({ o, bairro: l ? l.nome : "", km: l && aqui ? km(aqui, l.pos) : null, prioridade: prioridadeDe(o) });
      if (l) aqui = l.pos;
    });
    pedidos.filter((o) => !prioridadeDe(o)).forEach((o) => { const l = lugarDe(o); if (l) conhecidos.push({ o, l }); else semLugar.push(o); });
    while (conhecidos.length) {
      let i = 0;
      if (aqui) conhecidos.forEach((c, j) => { if (km(aqui, c.l.pos) < km(aqui, conhecidos[i].l.pos)) i = j; });
      const [c] = conhecidos.splice(i, 1);
      ordem.push({ o: c.o, bairro: c.l.nome, km: aqui ? km(aqui, c.l.pos) : null });
      aqui = c.l.pos;
    }
    semLugar.forEach((o) => ordem.push({ o, bairro: "", km: null }));
    return { ordem, fim: aqui };
  }
  // Endereço para o Google Maps: rua, bairro e cidade
  function enderecoMapa(endereco, bairro, cidade) {
    return [endereco, bairro, cidade || ROTA.cidade].map((t) => String(t || "").trim()).filter(Boolean).join(", ");
  }
  function linkRota(paradas) {
    const saida = lerSaida();
    const lugares = paradas.slice(0, 10).map(({ o }) => { const e = extrasDe(o); return enderecoMapa(e.endereco, o.bairro, e.cidade); });
    const u = new URL("https://www.google.com/maps/dir/");
    u.searchParams.set("api", "1");
    u.searchParams.set("origin", enderecoMapa(saida.endereco, saida.bairro));
    u.searchParams.set("destination", lugares[lugares.length - 1]);
    if (lugares.length > 1) u.searchParams.set("waypoints", lugares.slice(0, -1).join("|"));
    u.searchParams.set("travelmode", "driving");
    return u.toString();
  }
  // Botão "Abrir rota no Google Maps" (na demonstração, só explica)
  function botaoRota(paradas, texto = "Abrir rota no Google Maps") {
    if (!paradas.length) return null;
    if (ROTA.mapas === false) {
      return botao(texto, "btn btn--linha agenda__rota", () => avisoTela("Na demonstração os endereços são de exemplo. No sistema de verdade, este botão abre a rota no Google Maps, já na ordem de visita.", true));
    }
    const a = document.createElement("a");
    a.className = "btn btn--linha agenda__rota";
    a.href = linkRota(paradas);
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = paradas.length > 10 ? `${texto} (10 primeiras)` : texto;
    return a;
  }
  // Caixa "Saída da rota": endereço e bairro de onde o montador sai
  function desenharSaida() {
    const caixa = document.querySelector("#rota-saida");
    if (!caixa) return;
    const saida = lerSaida();
    const conhecido = bairroDe(saida.bairro, saida.endereco);
    if (caixa.dataset.pronto) {
      caixa.querySelector(".rota-saida__aviso").textContent = conhecido ? "" : "Bairro não encontrado: a rota começa pelo primeiro pedido.";
      return;
    }
    caixa.dataset.pronto = "1";
    const titulo = document.createElement("strong");
    titulo.className = "rota-saida__titulo";
    titulo.textContent = "Saída da rota";
    const campoEnd = document.createElement("input");
    campoEnd.placeholder = "Endereço (rua e número)";
    campoEnd.value = saida.endereco || "";
    campoEnd.setAttribute("aria-label", "Endereço de saída da rota");
    const campoBairro = document.createElement("input");
    campoBairro.placeholder = "Bairro";
    campoBairro.value = saida.bairro || "";
    campoBairro.setAttribute("aria-label", "Bairro de saída da rota");
    const lista = document.createElement("datalist");
    lista.id = "lista-bairros-rota";
    lista.replaceChildren(...Object.keys(ROTA.bairros || {}).sort((a, b) => a.localeCompare(b, "pt-BR")).map((n) => new Option(n)));
    campoBairro.setAttribute("list", lista.id);
    const aviso = document.createElement("span");
    aviso.className = "rota-saida__aviso";
    aviso.textContent = conhecido ? "" : "Bairro não encontrado: a rota começa pelo primeiro pedido.";
    const salvar = () => {
      const nova = { endereco: campoEnd.value.trim().slice(0, 120), bairro: campoBairro.value.trim().slice(0, 60) };
      const atual = lerSaida();
      if (nova.endereco === atual.endereco && nova.bairro === atual.bairro) return;
      guardarSaida({ ...atual, ...nova });
      avisoTela(`Saída da rota: ${[nova.endereco, nova.bairro].filter(Boolean).join(", ") || "sem endereço"}. (Guardada neste aparelho.)`, true);
      desenharPainel();
    };
    [campoEnd, campoBairro].forEach((c) => {
      c.addEventListener("change", salvar);
      c.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); c.blur(); } });
    });
    // Quantas instalações cabem num dia (para as rotas sugeridas dos prontos)
    const rotuloDia = document.createElement("label");
    rotuloDia.className = "rota-saida__pordia";
    const selDia = document.createElement("select");
    selDia.setAttribute("aria-label", "Instalações por dia nas rotas sugeridas");
    for (let i = 1; i <= 8; i++) selDia.appendChild(new Option(String(i), String(i)));
    selDia.value = String(porDiaRota());
    selDia.addEventListener("change", () => { guardarSaida({ ...lerSaida(), porDia: Number(selDia.value) }); desenharPainel(); });
    rotuloDia.append("Por dia", selDia);
    caixa.append(titulo, campoEnd, campoBairro, rotuloDia, lista, aviso);
  }
  const porDiaRota = () => Math.min(8, Math.max(1, Number(lerSaida().porDia) || 4));

  /* Rotas sugeridas dos prontos sem data: a rota dos prontos cortada em dias (o "Por dia" da saída),
     a partir do próximo dia (pula domingo). Em cada dia, você marca os clientes que já combinou,
     escolhe o dia e o montador e agenda os marcados de uma vez (primeira metade de manhã, o resto à tarde). */
  const marcadosRota = new Set();
  function proximosDias(n) {
    const dias = [];
    let d = hoje();
    while (dias.length < n) {
      d = somarDias(d, 1);
      if (paraData(d).getDay() !== 0) dias.push(d);
    }
    return dias;
  }
  function blocoRotaSugerida(paradas, indice, diaSugerido, comeco) {
    const sec = document.createElement("section");
    sec.className = "agenda__dia agenda__dia--rota rota-sug";
    const cab = document.createElement("div");
    cab.className = "coluna__topo";
    const h3 = document.createElement("h3");
    h3.textContent = `Rota sugerida ${indice + 1}`;
    const qtd = document.createElement("span");
    qtd.className = "coluna__qtd";
    qtd.textContent = String(paradas.length);
    cab.append(h3, qtd);
    const bairros = [...new Set(paradas.map((p) => p.bairro).filter(Boolean))];
    const falta = faltaReceber(paradas.map((p) => p.o));
    sec.append(cab, paragrafo("coluna__soma", [bairros.join(", ") || "Sem bairro conhecido", verValores() ? reais.format(somaTotais(paradas.map((p) => p.o))) : "", falta ? `receber ${reais.format(falta)}` : ""].filter(Boolean).join(" · ")));
    // Dia e montador da rota
    const campos = document.createElement("div");
    campos.className = "rota-sug__campos";
    const rDia = document.createElement("label");
    const dia = document.createElement("input");
    dia.type = "date";
    dia.value = diaSugerido;
    rDia.append("Dia", dia);
    const rMont = document.createElement("label");
    const mont = document.createElement("input");
    mont.type = "text";
    mont.maxLength = 40;
    mont.placeholder = "Nome";
    mont.setAttribute("list", listaMontadores());
    rMont.append("Montador", mont);
    campos.append(rDia, rMont);
    // Clientes em ordem de visita, com a caixinha de "combinado"
    const manha = Math.ceil(paradas.length / 2);
    const ul = document.createElement("ul");
    ul.className = "rota-sug__lista";
    const caixas = paradas.map((p, i) => {
      const li = document.createElement("li");
      const rotulo = document.createElement("label");
      const cx = document.createElement("input");
      cx.type = "checkbox";
      cx.checked = marcadosRota.has(p.o.id);
      cx.addEventListener("change", () => { if (cx.checked) marcadosRota.add(p.o.id); else marcadosRota.delete(p.o.id); atualizarBotao(); });
      const nome = document.createElement("span");
      nome.className = "rota-sug__nome";
      nome.textContent = `${comeco + i + 1}º ${p.o.cliente || "sem nome"}`;
      const det = document.createElement("small");
      const e = extrasDoDoc(p.o);
      det.textContent = [p.bairro || "sem bairro conhecido", p.km !== null ? (p.km < 1 ? "menos de 1 km" : `${Math.round(p.km)} km`) : "",
        i < manha ? "manhã" : "tarde", e.telefone ? `tel. ${e.telefone}` : "", p.o.numero].filter(Boolean).join(" · ");
      rotulo.append(cx, nome, det);
      if (p.prioridade) li.classList.add("rota-sug__prioridade");
      const lado = document.createElement("div");
      lado.className = "rota-sug__lado";
      lado.append(seletorPrioridade(p.o), verValores() ? botao("Abrir", "link-botao", () => abrirSalvo(p.o.id, p.o.total)) : "");
      li.append(rotulo, lado);
      ul.appendChild(li);
      return { cx, p, periodo: i < manha ? "manha" : "tarde" };
    });
    const acoes = document.createElement("div");
    acoes.className = "rota-sug__acoes";
    const agendar = botao("", "btn btn--primario", async () => {
      const marcados = caixas.filter((c) => c.cx.checked);
      if (!marcados.length) return avisoTela("Marque os clientes que já combinaram a instalação.", false);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia.value)) return avisoTela("Escolha o dia da instalação.", false);
      agendar.disabled = true;
      const quem = mont.value.replace(/\s+/g, " ").trim();
      let ok = 0, local = false, erro = "";
      for (const c of marcados) {
        const res = await mudarInstalacao(c.p.o, dia.value, c.periodo, quem || c.p.o.montador);
        if (res.ok) { ok++; local = local || res.local; marcadosRota.delete(c.p.o.id); } else erro = res.erro;
      }
      avisoTela(ok
        ? `${plural(ok, "instalação agendada", "instalações agendadas")} para ${dataBR(dia.value)}${quem ? ` com ${quem}` : ""}.${local ? " (Guardado só neste aparelho por enquanto.)" : ""}${erro ? ` Algumas não deram certo: ${erro}` : ""}`
        : erro || "Não deu certo, tente de novo.", !!ok);
      desenharPainel();
    });
    const atualizarBotao = () => {
      const n = caixas.filter((c) => c.cx.checked).length;
      agendar.textContent = n ? `Agendar ${plural(n, "marcado", "marcados")}` : "Agendar os marcados";
    };
    atualizarBotao();
    acoes.appendChild(agendar);
    const mapa = botaoRota(paradas, "Google Maps");
    if (mapa) acoes.appendChild(mapa);
    sec.append(campos, ul, acoes);
    return sec;
  }
  // Etiqueta "1º · Bairro · 3 km" na ficha
  function etiquetaRota(p, i) {
    const e = document.createElement("span");
    e.className = `prazo ficha__rota${p.bairro ? "" : " ficha__rota--sem"}`;
    e.textContent = p.bairro
      ? `${i + 1}º na rota · ${p.bairro}${p.km !== null ? ` · ${p.km < 1 ? "menos de 1 km" : `${Math.round(p.km)} km`}` : ""}`
      : p.prioridade ? `${i + 1}º na rota · sem bairro conhecido` : `${i + 1}º · sem bairro conhecido (fica no fim)`;
    if (p.prioridade) e.classList.add("ficha__rota--prioridade");
    // Etiqueta e a escolha da prioridade, na mesma linha
    const linha = document.createElement("div");
    linha.className = "ficha__rotalinha";
    linha.append(e, seletorPrioridade(p.o));
    return linha;
  }
  /* ---------- Montagens sem pedido ----------
     Para quem também monta para outros (sem orçamento nem pedido): nome do cliente, telefone, endereço,
     dia, período e montador. Uma lista da equipe no servidor ("/montagens"); com o servidor antigo,
     fica guardada só neste aparelho e sobe sozinha quando o servidor for atualizado. */
  const CHAVE_MONTAGENS = `${CHAVE_TELA.replace(/-tela$/, "")}-montagens`;
  let montagens = null, montagensLocal = false, buscandoMontagens = false;
  const lerMontagensLocais = () => { try { const l = JSON.parse(localStorage.getItem(CHAVE_MONTAGENS)); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const guardarMontagensLocais = (l) => { try { if (l.length) localStorage.setItem(CHAVE_MONTAGENS, JSON.stringify(l)); else localStorage.removeItem(CHAVE_MONTAGENS); } catch (e) {} };
  const servidorSemMontagens = (r) => (r.status === 404 && /rota/i.test(r.erro || "")) || (r.status === 403 && /administrador/i.test(r.erro || ""));
  const cortar = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
  const limparMontagem = (m) => ({
    id: cortar(m.id, 30), cliente: cortar(m.cliente, 60), telefone: String(m.telefone || "").replace(/\D/g, "").slice(0, 13),
    endereco: cortar(m.endereco, 120), bairro: cortar(m.bairro, 60), obs: cortar(m.obs, 200),
    instalacao: /^\d{4}-\d{2}-\d{2}$/.test(m.instalacao || "") ? m.instalacao : "",
    periodo: ["manha", "tarde"].includes(m.periodo) ? m.periodo : "", montador: cortar(m.montador, 40), feita: !!m.feita,
  });
  const prepararMontagem = (m) => Object.assign(limparMontagem(m), { avulsa: true, total: 0 });
  const montagensAbertas = () => (montagens || []).filter((m) => !m.feita && m.instalacao);
  async function carregarMontagens() {
    if (buscandoMontagens) return;
    buscandoMontagens = true;
    const r = await api("GET", "/montagens").catch(() => ({ ok: false }));
    let lista;
    if (r.ok && Array.isArray(r.montagens)) {
      lista = r.montagens;
      montagensLocal = false;
      const locais = lerMontagensLocais().filter((m) => !lista.some((x) => x.id === m.id));
      if (locais.length) {
        const s = await api("POST", "/montagens", { salvar: locais }).catch(() => ({ ok: false }));
        if (s.ok) { lista = lista.concat(locais); guardarMontagensLocais([]); }
      }
    } else {
      lista = lerMontagensLocais();
      montagensLocal = true;
    }
    montagens = lista.map(prepararMontagem);
    buscandoMontagens = false;
    if (telaAtual === "painel") desenharPainel();
  }
  async function gravarMontagem(m, apagar = false) {
    const limpa = limparMontagem(m);
    if (!montagensLocal) {
      const r = await api("POST", "/montagens", apagar ? { apagar: [limpa.id] } : { salvar: [limpa] })
        .catch(() => ({ ok: false, erro: "Sem conexão com o servidor. Tente de novo." }));
      if (!r.ok && !servidorSemMontagens(r)) return { ok: false, erro: r.erro || "Não deu certo, tente de novo." };
      if (!r.ok) montagensLocal = true;
    }
    const lista = (montagens || []).filter((x) => x.id !== limpa.id);
    if (!apagar) lista.push(prepararMontagem(limpa));
    montagens = lista;
    if (montagensLocal) guardarMontagensLocais(lista.map(limparMontagem));
    return { ok: true, local: montagensLocal };
  }
  // Data, período e montador de uma montagem (o mesmo campo dos pedidos, com o botão Salvar)
  const salvarCamposMontagem = (m, data, periodo, quem) => gravarMontagem({ ...m, instalacao: data || m.instalacao, periodo: data ? periodo : "", montador: quem });
  let formMontagem = null;  // { id } da montagem em edição, ou { id: "" } para uma nova
  function caixaFormMontagem(dataPadrao) {
    const m = (formMontagem.id && (montagens || []).find((x) => x.id === formMontagem.id)) || { instalacao: dataPadrao, periodo: "" };
    const f = document.createElement("form");
    f.className = "montagem-form";
    f.noValidate = true;
    const h = document.createElement("h4");
    h.textContent = formMontagem.id ? "Editar montagem sem pedido" : "Nova montagem sem pedido";
    const ajuda = paragrafo("coluna__soma", "Para montagens que não têm orçamento nem pedido: só o nome do cliente já basta.");
    const grade = document.createElement("div");
    grade.className = "montagem-form__grade";
    const campo = (rotulo, el, largo) => {
      const l = document.createElement("label");
      if (largo) l.className = "montagem-form__largo";
      l.append(rotulo, el);
      grade.appendChild(l);
      return el;
    };
    const entrada = (tipo, valor, extra = {}) => Object.assign(document.createElement("input"), { type: tipo, value: valor || "", autocomplete: "off" }, extra);
    const cliente = campo("Cliente", entrada("text", m.cliente, { maxLength: 60, placeholder: "Nome do cliente", required: true }), true);
    const tel = campo("Telefone", entrada("tel", m.telefone, { maxLength: 20, placeholder: "(85) 9...", inputMode: "tel" }));
    const bairro = campo("Bairro", entrada("text", m.bairro, { maxLength: 60, placeholder: "Bairro" }));
    bairro.setAttribute("list", "lista-bairros-rota");
    const end = campo("Endereço", entrada("text", m.endereco, { maxLength: 120, placeholder: "Rua, número" }), true);
    const dia = campo("Dia", entrada("date", m.instalacao));
    const per = document.createElement("select");
    per.append(new Option("Escolher", ""), new Option("Manhã", "manha"), new Option("Tarde", "tarde"));
    per.value = m.periodo || "";
    campo("Período", per);
    const mont = campo("Montador", entrada("text", m.montador, { maxLength: 40, placeholder: "Nome" }));
    mont.setAttribute("list", listaMontadores());
    const obs = campo("Observação", entrada("text", m.obs, { maxLength: 200, placeholder: "O que montar, horário combinado..." }), true);
    const acoes = document.createElement("div");
    acoes.className = "montagem-form__acoes";
    const ok = Object.assign(document.createElement("button"), { type: "submit", className: "btn btn--primario", textContent: "Salvar montagem" });
    acoes.append(ok, botao("Cancelar", "btn btn--linha", () => { formMontagem = null; desenharPainel(); }));
    f.append(h, ajuda, grade, acoes);
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (!cliente.value.trim()) { cliente.focus(); return avisoTela("Escreva o nome do cliente.", false); }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia.value)) { dia.focus(); return avisoTela("Escolha o dia da montagem.", false); }
      ok.disabled = true;
      ok.textContent = "Salvando...";
      const nova = {
        ...m, id: m.id || `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        cliente: cliente.value, telefone: tel.value, bairro: bairro.value, endereco: end.value,
        instalacao: dia.value, periodo: per.value, montador: mont.value, obs: obs.value,
      };
      const res = await gravarMontagem(nova);
      if (!res.ok) { ok.disabled = false; ok.textContent = "Salvar montagem"; return avisoTela(res.erro, false); }
      formMontagem = null;
      diaCal = nova.instalacao;
      mesCal = diaCal.slice(0, 7);
      avisoTela(`Montagem de ${cortar(nova.cliente, 60)} em ${dataBR(nova.instalacao)}${nova.periodo ? ` de ${NOME_PERIODO[nova.periodo]}` : ""}.${res.local ? " (Guardado só neste aparelho por enquanto.)" : ""}`, true);
      desenharPainel();
    });
    return f;
  }
  // Abre o formulário e já leva a tela até ele (no celular ele fica abaixo do calendário)
  function abrirFormMontagem(qual) {
    formMontagem = qual;
    desenharPainel();
    const f = document.querySelector(".montagem-form");
    if (!f) return;
    f.scrollIntoView({ behavior: "smooth", block: "start" });
    const nome = f.querySelector("input");
    if (nome) nome.focus({ preventScroll: true });
  }
  function fichaMontagem(m) {
    const li = document.createElement("li");
    li.className = `ficha ficha--montagem${fichasAbertas.has(m.id) ? " ficha--aberta" : ""}${m.feita ? " ficha--feita" : ""}${!m.feita && diasAte(m.instalacao) < 0 ? " ficha--atrasada" : ""}`;
    li.addEventListener("click", (ev) => {
      if (!telaEstreita.matches || ev.target.closest("select, input, button, label, a")) return;
      const aberta = li.classList.toggle("ficha--aberta");
      if (aberta) fichasAbertas.add(m.id); else fichasAbertas.delete(m.id);
    });
    const topo = document.createElement("div");
    topo.className = "ficha__topo";
    const tipo = document.createElement("span");
    tipo.className = "ficha__tipo";
    tipo.textContent = "Montagem sem pedido";
    topo.append(tipo);
    const cliente = document.createElement("span");
    cliente.className = "ficha__cliente";
    cliente.textContent = m.cliente || "sem nome";
    const info = document.createElement("span");
    info.className = "ficha__info";
    info.textContent = [m.bairro, m.endereco, m.telefone ? `tel. ${m.telefone}` : ""].filter(Boolean).join(" · ") || "Sem endereço";
    const partes = [topo, cliente, info];
    if (m.obs) partes.push(paragrafo("ficha__obs", m.obs));
    partes.push(campoInstalacao(m, salvarCamposMontagem));
    const acoes = document.createElement("div");
    acoes.className = "ficha__acoes";
    acoes.appendChild(botao(m.feita ? "Desfazer feita" : "Feita", m.feita ? "btn btn--linha" : "btn", async (ev) => {
      ev.currentTarget.disabled = true;
      const res = await gravarMontagem({ ...m, feita: !m.feita });
      avisoTela(res.ok ? (m.feita ? `${m.cliente}: voltou para pendente.` : `${m.cliente}: montagem feita.`) : res.erro, res.ok);
      desenharPainel();
    }));
    acoes.appendChild(botao("Editar", "btn btn--linha", () => { diaCal = m.instalacao || diaCal; mesCal = diaCal.slice(0, 7); abrirFormMontagem({ id: m.id }); }));
    // Apagar: precisa tocar duas vezes
    const apagar = botao("Apagar", "btn btn--linha", async () => {
      if (!apagar.dataset.certeza) {
        apagar.dataset.certeza = "1";
        apagar.textContent = "Tocar de novo para apagar";
        setTimeout(() => { delete apagar.dataset.certeza; apagar.textContent = "Apagar"; }, 4000);
        return;
      }
      apagar.disabled = true;
      const res = await gravarMontagem(m, true);
      avisoTela(res.ok ? `Montagem de ${m.cliente} apagada.` : res.erro, res.ok);
      desenharPainel();
    });
    acoes.appendChild(apagar);
    partes.push(acoes);
    li.append(...partes);
    return li;
  }
  const fichaDe = (o) => (o.avulsa ? fichaMontagem(o) : fichaInstalacao(o));

  /* ---------- Calendário da instalação ----------
     O mês com quantas instalações tem de manhã (M) e de tarde (T) em cada dia; tocando no dia,
     aparecem as rotas da manhã e da tarde logo abaixo. */
  let mesCal = "", diaCal = "";
  const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  function calendarioInstalacao(eventos) {
    const sec = document.createElement("section");
    sec.className = "cal";
    sec.setAttribute("aria-label", "Calendário das instalações");
    const [a, m] = mesCal.split("-").map(Number);
    const cab = document.createElement("div");
    cab.className = "cal__topo";
    const mudarMes = (d) => { const x = new Date(a, m - 1 + d, 1); mesCal = `${x.getFullYear()}-${doisDigitos(x.getMonth() + 1)}`; desenharPainel(); };
    const ant = botao("‹", "btn btn--linha cal__seta", () => mudarMes(-1));
    ant.setAttribute("aria-label", "Mês anterior");
    const prox = botao("›", "btn btn--linha cal__seta", () => mudarMes(1));
    prox.setAttribute("aria-label", "Próximo mês");
    const h3 = document.createElement("h3");
    h3.textContent = `${NOMES_MES[m - 1]} de ${a}`;
    const btHoje = botao("Hoje", "link-botao", () => { diaCal = hoje(); mesCal = diaCal.slice(0, 7); desenharPainel(); });
    cab.append(ant, h3, prox, btHoje);
    const grade = document.createElement("div");
    grade.className = "cal__grade";
    ["D", "S", "T", "Q", "Q", "S", "S"].forEach((d, i) => {
      const c = document.createElement("span");
      c.className = `cal__semana${i === 0 ? " cal__semana--dom" : ""}`;
      c.textContent = d;
      grade.appendChild(c);
    });
    const porData = new Map();
    eventos.forEach((o) => { if (!porData.has(o.instalacao)) porData.set(o.instalacao, []); porData.get(o.instalacao).push(o); });
    const vazio = new Date(a, m - 1, 1).getDay();
    for (let i = 0; i < vazio; i++) grade.appendChild(document.createElement("span"));
    const diasMes = new Date(a, m, 0).getDate();
    for (let d = 1; d <= diasMes; d++) {
      const iso = `${a}-${doisDigitos(m)}-${doisDigitos(d)}`;
      const itens = (porData.get(iso) || []).filter((o) => !o.feita);
      const n = diasAte(iso);
      const b = document.createElement("button");
      b.type = "button";
      b.className = ["cal__dia", n === 0 ? "cal__dia--hoje" : "", iso === diaCal ? "cal__dia--escolhido" : "", n < 0 ? "cal__dia--passou" : "",
        n < 0 && itens.length ? "cal__dia--atrasado" : "", itens.length ? "cal__dia--tem" : ""].filter(Boolean).join(" ");
      const num = document.createElement("span");
      num.className = "cal__num";
      num.textContent = String(d);
      b.appendChild(num);
      const qtd = (p) => itens.filter((o) => (o.periodo || "") === p).length;
      const marcas = document.createElement("span");
      marcas.className = "cal__marcas";
      [["manha", "M"], ["tarde", "T"], ["", "?"]].forEach(([p, letra]) => {
        const q = qtd(p);
        if (!q) return;
        const e = document.createElement("span");
        e.className = `cal__marca cal__marca--${p || "sem"}`;
        e.textContent = `${letra}${q}`;
        marcas.appendChild(e);
      });
      b.appendChild(marcas);
      b.setAttribute("aria-label", `${diaCurto(iso)}: ${itens.length ? `${qtd("manha")} de manhã, ${qtd("tarde")} à tarde${qtd("") ? `, ${qtd("")} sem período` : ""}` : "nenhuma instalação"}`);
      b.setAttribute("aria-pressed", String(iso === diaCal));
      b.addEventListener("click", () => {
        diaCal = iso;
        desenharPainel();
        const alvo = document.querySelector("#dia-instalacao");
        if (alvo && telaEstreita.matches) alvo.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      grade.appendChild(b);
    }
    const legenda = paragrafo("cal__legenda", "M = manhã · T = tarde · ? = falta escolher o período. Toque no dia para ver as rotas.");
    sec.append(cab, grade, legenda);
    return sec;
  }

  /* ---------- Relatório de instalação ----------
     Do dia, da semana ou do mês; de todos ou de um cliente ou montador. Dá para imprimir (ou salvar em PDF)
     e mandar o texto no WhatsApp. */
  const relatorio = { tipo: "dia", data: "", cliente: "", montador: "" };
  function intervaloRelatorio() {
    const d = relatorio.data;
    if (relatorio.tipo === "mes") {
      const [a, m] = d.split("-").map(Number);
      return { de: `${d.slice(0, 7)}-01`, ate: `${d.slice(0, 7)}-${doisDigitos(new Date(a, m, 0).getDate())}`, nome: `${NOMES_MES[m - 1]} de ${a}` };
    }
    if (relatorio.tipo === "semana") {
      const dom = paraData(d).getDay();
      const de = somarDias(d, -((dom + 6) % 7));
      const ate = somarDias(de, 6);
      return { de, ate, nome: `Semana de ${dataBR(de).slice(0, 5)} a ${dataBR(ate)}` };
    }
    return { de: d, ate: d, nome: diaCurto(d) + `/${d.slice(0, 4)}` };
  }
  function linhasRelatorio() {
    const { de, ate } = intervaloRelatorio();
    const todos = (typeof orcamentosSalvos !== "undefined" ? orcamentosSalvos : []).filter((o) => o.instalacao && !o.arquivado).concat(montagens || []);
    const noPeriodo = todos.filter((o) => o.instalacao >= de && o.instalacao <= ate);
    const lista = noPeriodo
      .filter((o) => !relatorio.cliente || o.cliente === relatorio.cliente)
      .filter((o) => !relatorio.montador || (o.montador || "") === relatorio.montador);
    const ordemP = { manha: 0, tarde: 1, "": 2 };
    lista.sort((a, b) => a.instalacao.localeCompare(b.instalacao) || ordemP[a.periodo || ""] - ordemP[b.periodo || ""] || String(a.cliente || "").localeCompare(String(b.cliente || ""), "pt-BR"));
    return { lista, noPeriodo };
  }
  const feitaDe = (o) => (o.avulsa ? o.feita : o.status === "Instalado");
  function situacaoPagamento(o) {
    if (o.avulsa || !verValores()) return "";
    const p = pagamentoDoDoc(o);
    return !p ? "conferir recibos" : p.falta ? `receber ${reais.format(p.falta)}` : "pago";
  }
  function textoRelatorio() {
    const { nome } = intervaloRelatorio();
    const { lista } = linhasRelatorio();
    const linhas = [`*Relatório de instalação · ${nome}*`];
    if (relatorio.cliente) linhas.push(`Cliente: ${relatorio.cliente}`);
    if (relatorio.montador) linhas.push(`Montador: ${relatorio.montador}`);
    let dia = "";
    lista.forEach((o) => {
      if (o.instalacao !== dia) { dia = o.instalacao; linhas.push("", `*${diaCurto(dia)}*`); }
      const e = extrasDe(o);
      linhas.push(`- ${o.periodo ? NOME_PERIODO[o.periodo] : "sem período"} · ${o.cliente || "sem nome"}${o.avulsa ? "" : ` (${o.numero})`}${feitaDe(o) ? " · feita" : ""}`);
      const end = [e.endereco, o.bairro].filter(Boolean).join(", ");
      if (end) linhas.push(`  ${end}`);
      const extra = [e.telefone ? `tel. ${e.telefone}` : "", o.montador ? `montador ${o.montador}` : "", situacaoPagamento(o)].filter(Boolean).join(" · ");
      if (extra) linhas.push(`  ${extra}`);
      if (o.obs) linhas.push(`  Obs.: ${o.obs}`);
    });
    if (!lista.length) linhas.push("", "Nenhuma instalação.");
    return linhas.join("\n");
  }
  function abrirRelatorio(dataInicial) {
    relatorio.data = dataInicial || relatorio.data || hoje();
    let fundo = document.querySelector("#relatorio-instalacao");
    if (!fundo) {
      fundo = document.createElement("div");
      fundo.id = "relatorio-instalacao";
      fundo.className = "relatorio";
      fundo.setAttribute("role", "dialog");
      fundo.setAttribute("aria-modal", "true");
      fundo.setAttribute("aria-label", "Relatório de instalação");
      fundo.addEventListener("click", (ev) => { if (ev.target === fundo) fecharRelatorio(); });
      document.body.appendChild(fundo);
      document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && document.querySelector("#relatorio-instalacao")) fecharRelatorio(); });
    }
    desenharRelatorio();
  }
  function fecharRelatorio() {
    const f = document.querySelector("#relatorio-instalacao");
    if (f) f.remove();
    document.body.classList.remove("com-relatorio");
  }
  function desenharRelatorio() {
    const fundo = document.querySelector("#relatorio-instalacao");
    if (!fundo) return;
    document.body.classList.add("com-relatorio");
    const caixa = document.createElement("div");
    caixa.className = "relatorio__caixa";
    // Filtros
    const filtros = document.createElement("div");
    filtros.className = "relatorio__filtros";
    const tipos = document.createElement("div");
    tipos.className = "subabas relatorio__tipos";
    tipos.setAttribute("role", "group");
    [["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]].forEach(([v, nome]) => {
      const b = botao(nome, "subaba", () => { relatorio.tipo = v; desenharRelatorio(); });
      b.setAttribute("aria-pressed", String(relatorio.tipo === v));
      tipos.appendChild(b);
    });
    const passo = (d) => {
      const x = paraData(relatorio.data);
      if (relatorio.tipo === "mes") x.setMonth(x.getMonth() + d, 1); else x.setDate(x.getDate() + d * (relatorio.tipo === "semana" ? 7 : 1));
      relatorio.data = paraIso(x);
      desenharRelatorio();
    };
    const navega = document.createElement("div");
    navega.className = "relatorio__navega";
    const data = Object.assign(document.createElement("input"), { type: "date", value: relatorio.data });
    data.setAttribute("aria-label", "Data do relatório");
    data.addEventListener("change", () => { if (data.value) { relatorio.data = data.value; desenharRelatorio(); } });
    const ant = botao("‹", "btn btn--linha cal__seta", () => passo(-1));
    ant.setAttribute("aria-label", "Anterior");
    const prox = botao("›", "btn btn--linha cal__seta", () => passo(1));
    prox.setAttribute("aria-label", "Próximo");
    navega.append(ant, data, prox);
    const { lista, noPeriodo } = linhasRelatorio();
    const escolha = (rotulo, chave, nomes) => {
      const l = document.createElement("label");
      const sel = document.createElement("select");
      sel.append(new Option("Todos", ""), ...nomes.map((n) => new Option(n, n)));
      if (relatorio[chave] && !nomes.includes(relatorio[chave])) sel.appendChild(new Option(relatorio[chave], relatorio[chave]));
      sel.value = relatorio[chave];
      sel.addEventListener("change", () => { relatorio[chave] = sel.value; desenharRelatorio(); });
      l.append(rotulo, sel);
      return l;
    };
    const unicos = (f) => [...new Set(noPeriodo.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    filtros.append(tipos, navega, escolha("Cliente", "cliente", unicos((o) => o.cliente)), escolha("Montador", "montador", unicos((o) => o.montador)));
    // Conteúdo
    const { nome } = intervaloRelatorio();
    const folha = document.createElement("div");
    folha.className = "relatorio__folha";
    const h2 = document.createElement("h2");
    h2.textContent = `Relatório de instalação · ${nome}`;
    const filtro = [relatorio.cliente ? `Cliente: ${relatorio.cliente}` : "", relatorio.montador ? `Montador: ${relatorio.montador}` : ""].filter(Boolean).join(" · ");
    const feitas = lista.filter(feitaDe).length;
    const pedidos = lista.filter((o) => !o.avulsa);
    const falta = faltaReceber(pedidos.filter((o) => !feitaDe(o)));
    const resumo = document.createElement("div");
    resumo.className = "relatorio__resumo";
    [["Instalações", String(lista.length)], ["Feitas", String(feitas)], ["Pendentes", String(lista.length - feitas)],
      ...(verValores() ? [["Valor dos pedidos", reais.format(somaTotais(pedidos))], ["A receber (pendentes)", reais.format(falta)]] : [])].forEach(([r, v]) => {
      const c = document.createElement("div");
      c.append(Object.assign(document.createElement("span"), { textContent: r }), Object.assign(document.createElement("strong"), { textContent: v }));
      resumo.appendChild(c);
    });
    folha.append(h2);
    if (filtro) folha.appendChild(paragrafo("coluna__soma", filtro));
    folha.appendChild(resumo);
    if (lista.length) {
      const tabela = document.createElement("table");
      tabela.className = "relatorio__tabela";
      const cabeca = document.createElement("thead");
      const tr0 = document.createElement("tr");
      ["Dia", "Cliente", "Endereço", "Montador", ...(verValores() ? ["Pagamento"] : []), "Situação"].forEach((t) => tr0.appendChild(Object.assign(document.createElement("th"), { textContent: t })));
      cabeca.appendChild(tr0);
      const corpo = document.createElement("tbody");
      lista.forEach((o) => {
        const e = extrasDe(o);
        const tr = document.createElement("tr");
        if (feitaDe(o)) tr.className = "relatorio__feita";
        const cel = (t, rotulo) => { const td = document.createElement("td"); td.dataset.rotulo = rotulo; td.textContent = t; tr.appendChild(td); return td; };
        cel(`${diaCurto(o.instalacao)}${o.periodo ? ` · ${NOME_PERIODO[o.periodo]}` : ""}`, "Dia");
        const tdC = cel(o.cliente || "sem nome", "Cliente");
        tdC.appendChild(Object.assign(document.createElement("small"), { textContent: [o.avulsa ? "montagem sem pedido" : o.numero, e.telefone ? `tel. ${e.telefone}` : "", o.obs || ""].filter(Boolean).join(" · ") }));
        cel([e.endereco, o.bairro].filter(Boolean).join(", ") || "—", "Endereço");
        cel(o.montador || "—", "Montador");
        if (verValores()) cel(o.avulsa ? "—" : `${reais.format(o.total || 0)} · ${situacaoPagamento(o)}`, "Pagamento");
        cel(feitaDe(o) ? "Feita" : diasAte(o.instalacao) < 0 ? "Atrasada" : "Agendada", "Situação");
        corpo.appendChild(tr);
      });
      tabela.append(cabeca, corpo);
      folha.appendChild(tabela);
    } else {
      folha.appendChild(paragrafo("grafico__vazio", "Nenhuma instalação neste período."));
    }
    const acoes = document.createElement("div");
    acoes.className = "relatorio__acoes";
    acoes.append(
      botao("Imprimir ou salvar PDF", "btn btn--primario", () => window.print()),
      botao("Mandar no WhatsApp", "btn btn--linha", () => { window.open(`https://wa.me/?text=${encodeURIComponent(textoRelatorio())}`, "_blank", "noopener"); }),
      botao("Fechar", "btn btn--linha", fecharRelatorio),
    );
    caixa.append(filtros, folha, acoes);
    fundo.replaceChildren(caixa);
  }

  let semDataAberto = false;
  function desenharInstalacao(docs) {
    const caixaKpis = document.querySelector("#kpis-instalacao");
    const agenda = document.querySelector("#agenda-instalacao");
    if (!salvosCarregados) {
      caixaKpis.replaceChildren();
      agenda.replaceChildren(paragrafo("grafico__vazio", "Carregando..."));
      document.querySelector("#topo-instalacao").replaceChildren();
      return;
    }
    if (montagens === null && !buscandoMontagens) carregarMontagens();
    if (!diaCal) diaCal = hoje();
    if (!mesCal) mesCal = diaCal.slice(0, 7);
    const n = numerosInstalacao(docs);
    const cartao = (nome, lista, classe, sub, dia) => {
      const c = document.createElement("article");
      c.className = `kpi kpi--etapa ${classe}`;
      const topo = document.createElement("div");
      topo.className = "kpi__topo";
      const h2 = document.createElement("h2");
      h2.textContent = nome;
      topo.appendChild(h2);
      const v = document.createElement("strong");
      v.className = "kpi__valor";
      v.textContent = String(lista.length);
      const s = document.createElement("span");
      s.className = "kpi__sub";
      s.textContent = sub;
      c.append(topo, v, s);
      // Hoje e Amanhã: tocando, o calendário vai para o dia
      if (dia) {
        c.classList.add("kpi--clicavel");
        c.tabIndex = 0;
        c.setAttribute("role", "button");
        const ir = () => { diaCal = dia; mesCal = dia.slice(0, 7); desenharPainel(); };
        c.addEventListener("click", ir);
        c.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ir(); } });
      }
      return c;
    };
    const turnos = (l) => {
      const m = l.filter((o) => o.periodo === "manha").length, t = l.filter((o) => o.periodo === "tarde").length;
      return l.length ? `${m} de manhã · ${t} à tarde` : "Nenhuma";
    };
    caixaKpis.replaceChildren(
      cartao("Hoje", n.hoje, "etapa-3", turnos(n.hoje), hoje()),
      cartao("Amanhã", n.amanha, "etapa-2", turnos(n.amanha), somarDias(hoje(), 1)),
      cartao("Próximos 7 dias", n.semana, "etapa-1", !n.semana.length ? "Nenhuma" : verValores() ? reais.format(somaTotais(n.semana)) : turnos(n.semana)),
      cartao("Prontos sem data", n.prontosSemData, "etapa-4", n.prontosSemData.length ? "Falta agendar" : "Todos agendados"),
    );
    // Agenda: as atrasadas, o calendário do mês e, embaixo, o dia escolhido com as rotas da manhã e da tarde
    const blocos = [];
    const blocosTopo = [];
    desenharSaida();
    const saida = lerSaida();
    const inicio = (bairroDe(saida.bairro, saida.endereco) || {}).pos || null;
    // Lista de fichas; com "rota" ([{ o, bairro, km }] já na ordem), cada ficha leva o nº da visita
    const lista = (itens, vazio, rota = null, comeco = 0) => {
      const ul = document.createElement("ul");
      ul.className = "coluna__lista";
      if (rota) {
        rota.forEach((p, i) => {
          const li = fichaDe(p.o);
          li.insertBefore(etiquetaRota(p, comeco + i), li.children[2]);
          ul.appendChild(li);
        });
      } else {
        itens.sort((a, b) => String(a.cliente || "").localeCompare(String(b.cliente || ""), "pt-BR")).forEach((o) => ul.appendChild(fichaDe(o)));
      }
      if (!(rota || itens).length) ul.appendChild(itemVazio(vazio));
      return ul;
    };
    const blocoDia = (titulo, sub, classe, itens) => {
      const sec = document.createElement("section");
      sec.className = `agenda__dia ${classe}`;
      sec.setAttribute("aria-label", titulo);
      const cab = document.createElement("div");
      cab.className = "coluna__topo";
      const h3 = document.createElement("h3");
      h3.textContent = titulo;
      const qtd = document.createElement("span");
      qtd.className = "coluna__qtd";
      qtd.textContent = String(itens.length);
      cab.append(h3, qtd);
      sec.append(cab, paragrafo("coluna__soma", sub));
      return sec;
    };
    if (n.atrasadas.length) {
      const sec = blocoDia("Atrasadas", "Dia já passou e o pedido ainda não foi entregue: marque Instalado ou escolha outro dia.", "agenda__dia--atrasado", n.atrasadas);
      sec.appendChild(lista(n.atrasadas.slice().sort((a, b) => a.instalacao.localeCompare(b.instalacao)), ""));
      blocos.push(sec);
    }
    const feitasMontagem = (montagens || []).filter((m) => m.feita && m.instalacao);
    const eventos = n.agendados.concat(feitasMontagem);
    const ferramentas = document.createElement("div");
    ferramentas.className = "agenda__ferramentas";
    ferramentas.append(
      botao("+ Montagem sem pedido", "btn btn--linha", () => abrirFormMontagem({ id: "" })),
      botao("Relatório de instalação", "btn btn--linha", () => abrirRelatorio(diaCal)),
    );
    blocosTopo.push(ferramentas);
    if (montagensLocal && (montagens || []).length) blocosTopo.push(paragrafo("coluna__soma", "As montagens sem pedido estão guardadas só neste aparelho até o servidor ser atualizado."));
    blocosTopo.push(calendarioInstalacao(eventos));
    {
      const data = diaCal;
      const itens = eventos.filter((o) => o.instalacao === data);
      const d = diasAte(data);
      const titulo = d === 0 ? `Hoje · ${diaCurto(data)}` : d === 1 ? `Amanhã · ${diaCurto(data)}` : diaCurto(data);
      const pendentes = itens.filter((o) => !o.feita);
      const falta = faltaReceber(pendentes);
      const pedidosDia = pendentes.filter((o) => !o.avulsa);
      const sub = pendentes.length
        ? [!pedidosDia.length ? "" : verValores() ? reais.format(somaTotais(pedidosDia)) : plural(pedidosDia.length, "pedido", "pedidos"), falta ? `receber no dia ${reais.format(falta)}` : "",
          pendentes.length - pedidosDia.length ? plural(pendentes.length - pedidosDia.length, "montagem sem pedido", "montagens sem pedido") : ""].filter(Boolean).join(" · ")
        : "Nenhuma instalação neste dia.";
      const sec = blocoDia(titulo, sub, d === 0 ? "agenda__dia--hoje agenda__dia--escolhido" : "agenda__dia--escolhido", pendentes);
      sec.id = "dia-instalacao";
      const barra = document.createElement("div");
      barra.className = "agenda__barra";
      barra.appendChild(botao("+ Montagem neste dia", "btn btn--linha", () => abrirFormMontagem({ id: "" })));
      if (itens.length) barra.appendChild(botao("Relatório do dia", "btn btn--linha", () => { relatorio.tipo = "dia"; abrirRelatorio(data); }));
      // Rota do dia: manhã a partir da saída, a tarde continua de onde a manhã parou, e os sem período no fim
      const rotaDia = [];
      let aqui = inicio;
      const porPeriodo = {};
      ["manha", "tarde", ""].forEach((chave) => {
        const r = ordenarRota(pendentes.filter((o) => (o.periodo || "") === chave), aqui);
        porPeriodo[chave] = { ordem: r.ordem, comeco: rotaDia.length };
        rotaDia.push(...r.ordem);
        aqui = r.fim || aqui;
      });
      const b = botaoRota(rotaDia);
      if (b) barra.appendChild(b);
      sec.appendChild(barra);
      if (formMontagem) sec.appendChild(caixaFormMontagem(data));
      const periodos = document.createElement("div");
      periodos.className = "agenda__periodos";
      [["manha", "Manhã"], ["tarde", "Tarde"]].forEach(([chave, nome]) => {
        const col = document.createElement("div");
        col.className = "agenda__periodo";
        const h4 = document.createElement("h4");
        h4.textContent = nome;
        col.append(h4, lista([], nome === "Manhã" ? "Manhã livre" : "Tarde livre", porPeriodo[chave].ordem, porPeriodo[chave].comeco));
        periodos.appendChild(col);
      });
      if (porPeriodo[""].ordem.length) {
        const col = document.createElement("div");
        col.className = "agenda__periodo agenda__periodo--sem";
        const h4 = document.createElement("h4");
        h4.textContent = "Falta escolher manhã ou tarde";
        col.append(h4, lista([], "", porPeriodo[""].ordem, porPeriodo[""].comeco));
        periodos.appendChild(col);
      }
      sec.appendChild(periodos);
      const feitasDia = itens.filter((o) => o.feita);
      if (feitasDia.length) {
        const h4 = document.createElement("h4");
        h4.className = "agenda__feitas";
        h4.textContent = "Já feitas neste dia";
        sec.append(h4, lista(feitasDia, ""));
      }
      blocosTopo.push(sec);
    }
    // Sem data: primeiro os prontos, depois os em produção e a produzir
    const ordem = (o) => (o.status === "Pronto" ? 0 : o.status === "Em produção" ? 1 : 2);
    const semData = n.semData.slice().sort((a, b) => ordem(a) - ordem(b) || dataDoc(a).localeCompare(dataDoc(b)));
    const max = telaEstreita.matches ? 4 : 8;
    const secSem = blocoDia("Sem data de instalação", n.prontosSemData.length > 1 ? "Os que ainda estão em produção e a produzir também podem ser agendados." : n.prontosSemData.length
      ? `${plural(n.prontosSemData.length, "pronto esperando", "prontos esperando")} data; depois os que ainda estão em produção.`
      : "Os pedidos em produção também podem ser agendados.", "agenda__dia--sem", semData);
    // Prontos sem data: em ordem de rota a partir da saída, para agendar os vizinhos juntos
    // Rotas sugeridas: os prontos cortados em dias, cada dia continuando de onde o anterior parou na rota
    const rotaProntos = ordenarRota(semData.filter((o) => o.status === "Pronto"), inicio).ordem;
    if (rotaProntos.length) {
      const porDia = porDiaRota();
      const grupos = [];
      for (let i = 0; i < rotaProntos.length; i += porDia) grupos.push({ paradas: rotaProntos.slice(i, i + porDia), comeco: i });
      const dias = proximosDias(grupos.length);
      const intro = document.createElement("section");
      intro.className = "rota-sug__intro";
      intro.append(Object.assign(document.createElement("h3"), { textContent: "Possíveis rotas dos dias (prontos sem data)" }),
        paragrafo("coluna__soma", `Os prontos em ordem de visita a partir da saída, ${plural(porDia, "cliente", "clientes")} por dia (troque em "Por dia", no alto). Quem tem horário certo ganha uma prioridade (1º, 2º, 3º...) e vai primeiro, mesmo mais longe; o resto segue pela distância. Marque os clientes que você já combinou, confira o dia e o montador e toque em "Agendar".`));
      blocos.push(intro);
      const grade = document.createElement("div");
      grade.className = "rota-sug__grade";
      grupos.forEach((g, i) => grade.appendChild(blocoRotaSugerida(g.paradas, i, dias[i], g.comeco)));
      blocos.push(grade);
    }
    const restoSem = rotaProntos.length ? semData.filter((o) => o.status !== "Pronto") : semData;
    const ulSem = document.createElement("ul");
    ulSem.className = "coluna__lista agenda__grade";
    ulSem.replaceChildren(...(semDataAberto ? restoSem : restoSem.slice(0, max)).map(fichaInstalacao));
    if (!restoSem.length) ulSem.appendChild(itemVazio(semData.length ? "Os prontos estão na rota acima." : "Todos os pedidos têm data de instalação."));
    secSem.appendChild(ulSem);
    if (restoSem.length > max) {
      secSem.appendChild(botao(semDataAberto ? "Mostrar menos" : `Mostrar mais ${restoSem.length - max}`, "link-botao", () => { semDataAberto = !semDataAberto; desenharPainel(); }));
    }
    document.querySelector("#topo-instalacao").replaceChildren(...blocosTopo);
    agenda.replaceChildren(...blocos, secSem);
    // Recibos que ainda não foram lidos: lê (uma vez) e redesenha com o que falta receber
    const porLer = docs.filter(naoEntregue).filter(recibosPorLer);
    if (porLer.length && !lendoRecibos) {
      lendoRecibos = true;
      buscarRecibosQueFaltam(porLer).then((leu) => { lendoRecibos = false; if (leu && telaAtual === "painel") desenharPainel(); })
        .catch(() => { lendoRecibos = false; });
    }
  }

  // Topo da Produção: o que é o mês escolhido, aviso dos pedidos de outros meses ainda abertos e o relatório
  const ETAPAS_ABERTAS = 3; // A produzir, Em produção e Pronto (Instalado já terminou)
  function desenharBarraProducao(barra, docs, mes) {
    const texto = document.createElement("p");
    texto.className = "producao__texto";
    if (mes) {
      texto.textContent = `Pedidos com data em ${minuscula(rotuloMes(mes))}.`;
      // Os prontos de meses anteriores já aparecem em "Pronto para instalar", então não entram no aviso
      const fora = contarEtapas(docs.filter((o) => mesDe(o) !== mes && !prontoDeMesAnterior(o, mes))).slice(0, ETAPAS_ABERTAS);
      const abertos = fora.reduce((t, e) => t + e.lista.length, 0);
      const atrasados = fora.reduce((t, e) => t + e.atrasados, 0);
      if (abertos) {
        const aviso = document.createElement("span");
        aviso.className = `producao__fora${atrasados ? " producao__fora--atrasado" : ""}`;
        aviso.textContent = `${plural(abertos, "pedido de outro mês ainda não entregue", "pedidos de outros meses ainda não entregues")}${atrasados ? ` (${plural(atrasados, "atrasado", "atrasados")})` : ""}.`;
        const ver = botao("Ver todos os meses", "link-botao", () => { mesProducao = TODOS_MESES; desenharPainel(); });
        texto.append(" ", aviso, " ", ver);
      }
    } else {
      texto.textContent = "Todos os meses juntos. Entregues: só os dos últimos 30 dias no quadro; a visão geral e o relatório têm todos.";
    }
    const acoes = document.createElement("div");
    acoes.className = "producao__acoes";
    const pdf = botao(mes ? "Relatório do mês (PDF)" : "Relatório geral (PDF)", "btn btn--primario", async () => {
      if (!window.prodRelatorio) return avisoTela("Não foi possível abrir o relatório agora. Recarregue a página.", false);
      pdf.disabled = true;
      try {
        await window.prodRelatorio.baixarPDF(dadosRelatorio(docs, mes));
        avisoTela("Relatório baixado.", true);
      } catch (e) {
        console.error(e);
        avisoTela(e && e.message === "sem-pdf" ? "Não foi possível carregar o gerador de PDF. Confira a internet e tente de novo." : "Não foi possível montar o PDF. Tente de novo.", false);
      } finally { pdf.disabled = false; }
    });
    pdf.id = "producao-pdf";
    const csv = botao("Planilha", "btn btn--linha", () => {
      if (!window.prodRelatorio) return;
      window.prodRelatorio.baixarPlanilha(dadosRelatorio(docs, mes));
      avisoTela("Planilha baixada. Ela abre no Excel e no Google Planilhas.", true);
    });
    acoes.append(pdf, csv);
    barra.replaceChildren(texto, acoes);
  }
  // Números de cada mês: quantos pedidos (e quanto) em cada etapa
  function producaoPorMes(docs) {
    const mapa = new Map();
    docs.forEach((o) => {
      const i = ETAPAS.findIndex((e) => e.tem(o));
      if (i < 0) return;
      const m = mesDe(o);
      const linha = mapa.get(m) || { mes: m, etapas: ETAPAS.map(() => ({ qtd: 0, valor: 0 })), qtd: 0, valor: 0, atrasados: 0 };
      linha.etapas[i].qtd++;
      linha.etapas[i].valor += Number(o.total) || 0;
      linha.qtd++;
      linha.valor += Number(o.total) || 0;
      if (ETAPAS[i].prazo && diasParaPronto(o) < 0) linha.atrasados++;
      mapa.set(m, linha);
    });
    return [...mapa.values()].sort((a, b) => b.mes.localeCompare(a.mes));
  }
  // Visão geral (com "Todos os meses"): uma linha por mês; clicar no mês abre a Produção dele
  function desenharGeralProducao(caixa, docs, mes) {
    caixa.hidden = !!mes;
    if (mes) return;
    const meses = producaoPorMes(docs);
    const topo = document.createElement("div");
    topo.className = "cartao__topo";
    const h2 = document.createElement("h2");
    h2.textContent = "Visão geral por mês";
    topo.appendChild(h2);
    const dica = paragrafo("dica", "Todos os pedidos de cada mês, pela data do pedido. Clique no mês para ver só a produção dele.");
    if (!meses.length) return caixa.replaceChildren(topo, paragrafo("grafico__vazio", "Nenhum pedido ainda."));
    const tabela = document.createElement("table");
    const cab = tabela.createTHead().insertRow();
    ["Mês", ...ETAPAS.map((e) => e.nome), "Total"].forEach((t) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = t;
      cab.appendChild(th);
    });
    const celula = (linha, n, extra) => {
      const td = linha.insertCell();
      td.append(String(n.qtd));
      const valor = document.createElement("small");
      valor.textContent = n.qtd ? reais.format(n.valor) : "-";
      td.appendChild(valor);
      if (extra) td.appendChild(extra);
    };
    const corpo = tabela.createTBody();
    const soma = { etapas: ETAPAS.map(() => ({ qtd: 0, valor: 0 })), qtd: 0, valor: 0 };
    meses.forEach((l) => {
      const linha = corpo.insertRow();
      const th = document.createElement("th");
      th.scope = "row";
      const ir = botao(nomeMes(l.mes), "link-botao", () => { mesProducao = l.mes; desenharPainel(); window.scrollTo({ top: 0 }); });
      ir.title = `Ver a produção de ${nomeMes(l.mes)}`;
      th.appendChild(ir);
      linha.appendChild(th);
      l.etapas.forEach((n, i) => {
        let extra = null;
        if (i < 2) {
          const at = contarAtrasados(docs, l.mes, i);
          if (at) { extra = document.createElement("span"); extra.className = "prazo prazo--atrasado"; extra.textContent = plural(at, "atrasado", "atrasados"); }
        }
        celula(linha, n, extra);
        soma.etapas[i].qtd += n.qtd; soma.etapas[i].valor += n.valor;
      });
      celula(linha, l);
      soma.qtd += l.qtd; soma.valor += l.valor;
    });
    const rodape = tabela.createTFoot().insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = "Todos os meses";
    rodape.appendChild(th);
    soma.etapas.forEach((n) => celula(rodape, n));
    celula(rodape, soma);
    const rolagem = document.createElement("div");
    rolagem.className = "grafico__tabela";
    rolagem.appendChild(tabela);
    caixa.replaceChildren(topo, dica, rolagem);
  }
  function contarAtrasados(docs, mes, i) {
    return docs.filter((o) => mesDe(o) === mes && ETAPAS[i].tem(o) && diasParaPronto(o) < 0).length;
  }
  // O que vai para o relatório (PDF e planilha): o mês escolhido ou todos, com todos os instalados
  function dadosRelatorio(docs, mes) {
    // O mês leva junto os prontos de meses anteriores ainda não entregues, como no quadro
    const escopo = docsDaProducao(docs, mes);
    const pedidos = [];
    escopo.forEach((o) => {
      const i = ETAPAS.findIndex((e) => e.tem(o));
      if (i < 0) return;
      const dias = ETAPAS[i].prazo ? diasParaPronto(o) : null;
      pedidos.push({
        mes: mesDe(o), numero: o.numero || "", tipo: o.tipo || "", cliente: o.cliente || "sem nome", bairro: o.bairro || "",
        data: dataDoc(o), etapa: ETAPAS[i].nome, etapaIndice: i, pronto: ETAPAS[i].prazo || ETAPAS[i].data ? o.pronto || "" : "",
        atrasado: dias !== null && dias < 0, valor: Number(o.total) || 0, dono: o.dono || "",
      });
    });
    pedidos.sort((a, b) => b.mes.localeCompare(a.mes) || a.etapaIndice - b.etapaIndice || String(a.data).localeCompare(String(b.data)));
    return {
      mes: mes || "todos",
      rotulo: mes ? nomeMes(mes) : "Todos os meses",
      dono: donoPainel,
      etapas: ETAPAS.map((e) => e.nome),
      meses: producaoPorMes(mes ? escopo.filter((o) => mesDe(o) === mes) : escopo).map((l) => ({ ...l, rotulo: nomeMes(l.mes) })),
      pedidos,
    };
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
