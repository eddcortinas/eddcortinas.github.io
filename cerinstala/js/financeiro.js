/* =========================================================
   C&R Serviços em Cortinas — aba Financeiro do painel do gerador
   Uma tela só (parte "resumo"), de cima para baixo:
   - O mês: Entrou, Saiu e Sobrou (quem não é administrador vê Entrou e Falta receber).
   - A receber (pedidos com saldo e contas avulsas a receber) e A pagar (só o administrador), lado a lado,
     com um botão por linha: Recebi ou Paguei. Tocar no nome abre o pedido ou a conta (editar).
   - Movimentos do mês: tudo o que entrou e saiu, por data, como um extrato (Tudo, Entradas ou Saídas).
   - Mais opções (só o administrador): Importar extrato do banco e Relatório do mês, que abrem numa tela
     própria com "Voltar ao Financeiro" (partes "ofx" e "relatorio"), e Enviar ao EddFinança.
   O menu do lado tem um item só ("Financeiro"), que volta para a tela principal.
   Os recebimentos dos pedidos saem dos recibos guardados em cada documento ("Só guardar", ou "Baixar recibo"
   com "Guardar no documento" marcado). Quem lê os recibos é o js/orcamento.js (recibosDoDoc, extrasDoDoc,
   recibosPorLer, buscarRecibosQueFaltam). As contas avulsas e a leitura do OFX ficam no js/fin-dados.js;
   o relatório é desenhado pelo js/fin-relatorio.js. Recibo no cartão de crédito conta o que entra no caixa
   (sem a taxa da máquina: taxaDoRecibo, no js/orcamento.js).
   O painel (js/painel.js) chama window.painelAbas.financeiro.desenhar(docs, { mes, dono, secao, carregado })
   quando a aba abre e quando os dados chegam, e resumo(docs, { mes, dono }) para o texto embaixo da saudação.
   docs já vem filtrado pelo "Feito por" e sem os documentos desativados.
   ========================================================= */
(() => {
  const EDDFIN = "https://eddfin.com.br";
  const DIAS_ENVIO = 90; // recibos que vão no "Enviar ao EddFinança" (os mais antigos ficam como estão lá)
  const MAX_LINHAS = 6;  // A receber e A pagar (o resto no "Mostrar todos")
  const MAX_MOV = 10;    // Movimentos do mês
  const APROVADOS = new Set(["Aprovado", "Em produção", "Pronto", "Instalado"]);
  const RE_ID = /^[A-Za-z0-9_-]{1,40}$/;
  const PARTES = [
    { id: "resumo", nome: "Financeiro" },
    { id: "ofx", nome: "Importar extrato do banco", adm: true },
    { id: "relatorio", nome: "Relatório do mês", adm: true },
  ];
  const CHAVE_PARTE = "cerinstala-demo-fin-parte";
  const abertas = new Set(); // listas com "Mostrar todos" aberto
  let lendo = false;
  let listaTentada = null;
  let tentou = "";
  let progresso = "";
  let ultimo = null; // { docs, opcoes } do último desenho
  let parteAtual = "resumo";
  try { parteAtual = sessionStorage.getItem(CHAVE_PARTE) || "resumo"; } catch (e) {}
  let extrato = null; // importação do OFX em andamento: { ofx, ex, mudancas: Map(ofxId -> { marcado, categoria }) }
  let filtroMov = "tudo"; // Movimentos do mês: "tudo", "entradas" ou "saidas"
  let tempoAviso = 0;

  const D = () => window.finDados;
  const secao = (opcoes) => (opcoes && opcoes.secao) || document.querySelector('[data-painel-aba="financeiro"]');
  const mesValido = (mes) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(mes || "") ? mes : mesHoje());
  // Vê e mexe nas contas: o administrador e quem tem a função Financeiro
  const ehAdm = () => papelAtual === "admin" || papelAtual === "financeiro";
  const mesHoje = () => hoje().slice(0, 7);
  // "Novembro" no ano de hoje; "Novembro de 2025" em outro ano
  const rotuloMes = (mes) => (mes.slice(0, 4) === mesHoje().slice(0, 4) ? nomeMes(mes).replace(/ de \d{4}$/, "") : nomeMes(mes));
  const mesMinusculo = (mes) => rotuloMes(mes).replace(/^./, (c) => c.toLowerCase());
  const dataDoc = (o) => o.data || String(o.atualizado || "").slice(0, 10);
  const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
  // "05/12" neste ano; "01/01/27" em outro
  const dataCurta = (iso) => (iso && iso.slice(0, 4) !== hoje().slice(0, 4) ? `${ddmm(iso)}/${iso.slice(2, 4)}` : ddmm(iso));
  const soma = (lista, f) => centavos(lista.reduce((t, x) => t + f(x), 0));
  const rotuloDoc = (o) => (RE_NUMERO.test(o.numero || "") ? o.numero : `${o.tipo || "Orçamento"} nº ${o.numero || "-"}`);

  function criar(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }
  function botao(texto, classe, acao, rotulo) {
    const b = criar("button", classe, texto);
    b.type = "button";
    if (rotulo) b.setAttribute("aria-label", rotulo);
    b.addEventListener("click", acao);
    return b;
  }
  function por(id, texto) { const e = document.getElementById(id); if (e) e.textContent = texto; }

  /* ---------- Partes ---------- */
  const permitida = (id) => { const p = PARTES.find((x) => x.id === id); return !!p && (!p.adm || ehAdm()); };
  function parte(nome) {
    parteAtual = permitida(nome) ? nome : "resumo";
    try { sessionStorage.setItem(CHAVE_PARTE, parteAtual); } catch (e) {}
  }
  const qualParte = () => (permitida(parteAtual) ? parteAtual : "resumo");
  // Botões de dentro da aba: troca a parte e marca o item do menu do lado (o painel redesenha)
  function irParaParte(nome, rolar = false) {
    parte(nome);
    if (typeof mostrarTela === "function") mostrarTela("painel", { aba: "financeiro", rolar: false });
    else if (ultimo) desenhar(ultimo.docs, ultimo.opcoes);
    if (rolar) {
      const s = secao();
      if (s && s.getBoundingClientRect().top < 0) s.scrollIntoView({ block: "start" });
    }
  }

  /* ---------- Estrutura da aba (montada uma vez) ---------- */
  function botaoMais(texto, classe, id, acao) {
    const b = botao("", classe, acao);
    b.id = id;
    b.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-mais"/></svg>';
    b.appendChild(criar("span", "", texto));
    return b;
  }
  // Um dos números do mês (Entrou, Saiu, Sobrou ou Falta receber)
  function numeroMes(id, rotulo) {
    const d = criar("div", `fin-mes__num fin-mes__num--${id}`);
    d.id = `fin-${id}`;
    const r = criar("span", "fin-mes__rotulo", rotulo);
    r.id = `fin-${id}-rotulo`;
    const v = criar("strong", "fin-mes__valor", "-");
    v.id = `fin-${id}-valor`;
    const s = criar("small", "fin-mes__sub", "");
    s.id = `fin-${id}-sub`;
    d.append(r, v, s);
    return d;
  }
  // A receber ou A pagar: título, quantas são, total, aviso das atrasadas e a lista
  function cartaoContas(tipo, titulo) {
    const c = criar("section", `cartao fin-contas fin-contas--${tipo}`);
    c.id = `fin-cartao-${tipo}`;
    c.setAttribute("aria-labelledby", `fin-${tipo}-titulo`);
    const topo = criar("header", "fin-contas__topo");
    const t = criar("div");
    const h3 = criar("h3", "", titulo);
    h3.id = `fin-${tipo}-titulo`;
    const sub = criar("small", "", "");
    sub.id = `fin-${tipo}-sub`;
    t.append(h3, sub);
    const total = criar("strong", "fin-contas__total", "");
    total.id = `fin-${tipo}-total`;
    topo.append(t, total);
    const alerta = criar("p", "fin-contas__alerta");
    alerta.id = `fin-${tipo}-alerta`;
    alerta.hidden = true;
    const ul = criar("ul", "fin-contas__lista");
    ul.id = `fin-${tipo}-lista`;
    c.append(topo, alerta, ul);
    return c;
  }
  // Botão grande de "Mais opções": ícone, título e uma linha de explicação
  function ferramenta(id, icone, titulo, texto, acao) {
    const b = botao("", "fin-ferr__item", acao);
    b.id = id;
    b.innerHTML = `<span class="fin-ferr__ico" aria-hidden="true"><svg class="ico"><use href="#${icone}"/></svg></span>`;
    b.append(criar("b", "", titulo), criar("small", "", texto));
    return b;
  }
  // Topo das telas de Importar e do Relatório
  const voltar = () => botao("‹ Voltar ao Financeiro", "link-botao fin-voltar", () => irParaParte("resumo", true));

  function montar(s) {
    if (s.querySelector(".fin")) return;
    const estado = criar("p", "dica fin__estado");
    estado.id = "fin-estado";
    estado.setAttribute("role", "status");
    estado.hidden = true;
    // Recado depois de salvar (embaixo da tela, some sozinho), às vezes com "Desfazer"
    const aviso = criar("div", "fin__aviso");
    aviso.id = "fin-aviso";
    aviso.setAttribute("role", "status");
    aviso.hidden = true;
    // Servidor ainda sem as contas (rota /financeiro): aviso no lugar de Importar e do Relatório
    const semServidor = criar("section", "cartao fin__sem-servidor");
    semServidor.id = "fin-sem-servidor";
    semServidor.hidden = true;
    semServidor.append(voltar(), criar("h2", "", "As contas a pagar ainda não estão ligadas"),
      criar("p", "dica", "O servidor do gerador ainda não guarda as contas a pagar e a receber. Assim que a atualização do servidor for publicada, elas aparecem aqui."));

    const caixa = criar("div", "fin");
    caixa.append(estado, aviso, semServidor, montarPrincipal(), montarOfx(), montarRelatorio());
    s.appendChild(caixa);
    // "Atualizar" do painel também busca as contas de novo
    const atualizar = document.querySelector("#painel-atualizar");
    if (atualizar) atualizar.addEventListener("click", () => { if (ehAdm()) D().carregarContas(true).then(redesenhar); });
  }
  function parteDiv(id) {
    const d = criar("div", "fin__parte");
    d.dataset.parte = id;
    d.hidden = true;
    return d;
  }

  function montarPrincipal() {
    const d = parteDiv("resumo");
    // Mês e os botões de conta nova
    const topo = criar("div", "fin-topo");
    const t = criar("div", "fin-topo__texto");
    const h2 = criar("h2", "fin-topo__titulo", "");
    h2.id = "fin-titulo";
    t.append(h2, criar("p", "dica", "O que entrou e saiu no mês, e o que ainda falta receber e pagar."));
    const novas = criar("div", "fin-topo__novas");
    novas.id = "fin-novas";
    novas.append(
      botaoMais("Conta a receber", "btn btn--linha", "fin-nova-receber", () => abrirConta({ tipo: "receber" })),
      botaoMais("Conta a pagar", "btn btn--primario", "fin-nova-pagar", () => abrirConta({ tipo: "pagar" })));
    topo.append(t, novas);
    // Os números do mês
    const mes = criar("section", "cartao fin-mes");
    mes.id = "fin-mes";
    mes.setAttribute("aria-labelledby", "fin-titulo");
    mes.append(numeroMes("entrou", "Entrou"), numeroMes("saiu", "Saiu"), numeroMes("sobrou", "Sobrou"), numeroMes("falta", "Falta receber"));
    // A receber e A pagar, lado a lado
    const colunas = criar("div", "fin-colunas");
    colunas.id = "fin-colunas";
    colunas.append(cartaoContas("receber", "A receber"), cartaoContas("pagar", "A pagar"));
    // Movimentos do mês
    const mov = criar("section", "cartao fin-mov");
    mov.setAttribute("aria-labelledby", "fin-mov-titulo");
    const movTopo = criar("header", "fin-mov__topo");
    const movH3 = criar("h3", "", "Movimentos do mês");
    movH3.id = "fin-mov-titulo";
    const filtro = criar("div", "fin-filtro");
    filtro.id = "fin-filtro";
    filtro.setAttribute("role", "group");
    filtro.setAttribute("aria-label", "Mostrar nos movimentos");
    [["tudo", "Tudo"], ["entradas", "Entradas"], ["saidas", "Saídas"]].forEach(([id, texto]) => {
      const b = botao(texto, "fin-filtro__item", () => { filtroMov = id; redesenhar(); });
      b.dataset.filtro = id;
      filtro.appendChild(b);
    });
    movTopo.append(movH3, filtro);
    const movLista = criar("ul", "fin-mov__lista");
    movLista.id = "fin-mov-lista";
    mov.append(movTopo, movLista);
    // Mais opções (só o administrador)
    const ferr = criar("section", "fin-ferr");
    ferr.id = "fin-ferramentas";
    ferr.setAttribute("aria-label", "Mais opções");
    ferr.append(
      ferramenta("fin-ir-ofx", "i-banco", "Importar extrato do banco", "Dá baixa nas contas sozinho", () => irParaParte("ofx", true)),
      ferramenta("fin-ir-relatorio", "i-relatorio", "Relatório do mês", "Gastos por categoria, em PDF", () => irParaParte("relatorio", true)),
      ferramenta("fin-eddfin", "i-seta", "Enviar ao EddFinança", "Leva os recebimentos para o app", enviar));
    // Demonstração: sem o "Enviar ao EddFinança" (o botão fica escondido)
    { const b = ferr.querySelector("#fin-eddfin"); if (b) b.hidden = true; }
    const msg = criar("p", "fin__envio-msg");
    msg.id = "fin-envio-msg";
    msg.setAttribute("role", "status");
    msg.hidden = true;
    // Como os números são feitos (fechado; abre ao tocar)
    const ajuda = criar("details", "fin-ajuda");
    ajuda.append(criar("summary", "", "Como esses números são calculados?"), criar("p", "dica",
      `Entrou: os recibos dos pedidos com data no mês ("Só guardar", ou "Baixar recibo" com "Guardar no documento" marcado, ` +
      `a partir de ${dataBR(INICIO_RECIBOS)}) e as contas a receber marcadas como recebidas. No cartão de crédito, conta o que ` +
      `entra no caixa, já sem a taxa da máquina (o cliente paga o valor cheio). Saiu: as contas a pagar marcadas como pagas no mês. ` +
      `Sobrou: o que entrou menos o que saiu. A receber: os pedidos aprovados desde ${dataBR(INICIO_RECIBOS)} e os que já têm ` +
      `recibo, enquanto não forem pagos por completo, e as contas a receber em aberto.`));
    d.append(topo, mes, colunas, mov, ferr, msg, ajuda);
    return d;
  }
  function montarOfx() {
    const d = parteDiv("ofx");
    const inicio = criar("section", "cartao fin__ofx-inicio");
    inicio.setAttribute("aria-labelledby", "fin-ofx-inicio-titulo");
    const h2 = criar("h2", "", "Importar extrato do banco (OFX)");
    h2.id = "fin-ofx-inicio-titulo";
    const passos = criar("ol", "fin__passos");
    ["No app ou no site do banco, abra o extrato da conta (ou do cartão) e escolha exportar em OFX.",
      "Escolha o arquivo aqui. Ele é lido neste aparelho e não vai para a internet.",
      "Confira a lista: as contas iguais ficam pagas, e o que já está nos recibos dos pedidos não entra de novo.",
    ].forEach((t) => passos.appendChild(criar("li", "", t)));
    const entrada = criar("input");
    entrada.type = "file";
    entrada.id = "fin-ofx-arquivo";
    entrada.accept = ".ofx,.qfx,application/x-ofx,application/vnd.intu.qfx,application/octet-stream";
    entrada.hidden = true;
    entrada.addEventListener("change", lerArquivoOfx);
    const escolher = botao("Escolher arquivo OFX", "btn btn--primario", () => entrada.click());
    escolher.id = "fin-ofx-escolher";
    const msg = criar("p", "fin__ofx-msg");
    msg.id = "fin-ofx-msg";
    msg.setAttribute("role", "status");
    msg.hidden = true;
    inicio.append(h2, passos, escolher, entrada, msg);
    const conferir = criar("section", "cartao fin__ofx-conferir");
    conferir.id = "fin-ofx-conferir";
    conferir.setAttribute("aria-labelledby", "fin-ofx-titulo");
    conferir.hidden = true;
    d.append(voltar(), inicio, conferir);
    return d;
  }
  function montarRelatorio() {
    const d = parteDiv("relatorio");
    const caixa = criar("div", "fin-rel");
    caixa.id = "fin-relatorio";
    d.append(voltar(), caixa);
    return d;
  }

  /* ---------- Números dos pedidos ---------- */
  // Quanto já entrou e quanto falta de um documento. Falta: nos que já têm recibo (menos os perdidos)
  // e nos aprovados desde o início dos recibos que ainda não têm nenhum
  function situacao(o) {
    const lista = recibosDoDoc(o);
    const recebido = centavos(lista.reduce((t, r) => t + r.valor, 0));
    // Quanto do recebido foi de entrada (sinal): "Entrada de R$ 500,00" na lista e no EddFinança
    const entrada = centavos(lista.filter((r) => r.parte === "entrada").reduce((t, r) => t + r.valor, 0));
    const entra = lista.length
      ? o.status !== "Perdido"
      : APROVADOS.has(o.status) && extrasDoDoc(o).data >= INICIO_RECIBOS;
    const falta = entra ? centavos((Number(o.total) || 0) - recebido) : 0;
    return { lista, recebido, entrada, falta: falta > 0.005 ? falta : 0 };
  }
  function numeros(docs, mes) {
    const ano = mes.slice(0, 4);
    const doMes = [], aReceber = [];
    let somaMes = 0, somaAno = 0, qtdAno = 0, taxaMes = 0, taxaAno = 0;
    docs.forEach((o) => {
      const { lista, recebido, entrada, falta } = situacao(o);
      lista.forEach((r) => {
        // Cartão de crédito: conta o que entrou no caixa, sem a taxa da máquina
        const { liquido, desconto } = taxaDoRecibo(r);
        if (r.data.slice(0, 7) === mes) { doMes.push({ r, o }); somaMes += liquido; taxaMes += desconto; }
        if (r.data.slice(0, 4) === ano) { somaAno += liquido; taxaAno += desconto; qtdAno++; }
      });
      if (falta) aReceber.push({ o, lista, recebido, entrada, falta });
    });
    doMes.sort((a, b) => b.r.data.localeCompare(a.r.data) || String(b.r.em).localeCompare(String(a.r.em)));
    // Mais antigo primeiro: é o que está esperando há mais tempo
    aReceber.sort((a, b) => dataDoc(a.o).localeCompare(dataDoc(b.o)));
    return {
      doMes, aReceber,
      somaMes: centavos(somaMes), somaAno: centavos(somaAno), qtdAno, taxaMes: centavos(taxaMes), taxaAno: centavos(taxaAno),
      somaFalta: centavos(aReceber.reduce((t, x) => t + x.falta, 0)),
    };
  }
  // Contas avulsas (só o administrador carrega): o que foi pago/recebido no mês e o que está em aberto
  function numerosContas(mes) {
    const est = D().estado;
    const contas = ehAdm() && est.carregado && !est.semServidor ? est.contas : [];
    const h = hoje(), daqui7 = somarDias(h, 7);
    const pagar = contas.filter((c) => c.tipo === "pagar"), receber = contas.filter((c) => c.tipo === "receber");
    const porVenc = (a, b) => a.venc.localeCompare(b.venc) || a.descricao.localeCompare(b.descricao);
    const porPago = (a, b) => b.pagoEm.localeCompare(a.pagoEm) || a.descricao.localeCompare(b.descricao);
    const abertasPagar = pagar.filter((c) => !c.pago).sort(porVenc);
    const vencidas = abertasPagar.filter((c) => c.venc < h);
    const semana = abertasPagar.filter((c) => c.venc >= h && c.venc <= daqui7);
    const pagasMes = pagar.filter((c) => c.pago && c.pagoEm.slice(0, 7) === mes).sort(porPago);
    const abertasReceber = receber.filter((c) => !c.pago).sort(porVenc);
    const recebidasMes = receber.filter((c) => c.pago && c.pagoEm.slice(0, 7) === mes).sort(porPago);
    return {
      contas, abertasPagar, vencidas, semana, pagasMes, abertasReceber, recebidasMes,
      somaAbertasPagar: soma(abertasPagar, (c) => c.valor), somaVencidas: soma(vencidas, (c) => c.valor),
      somaSemana: soma(semana, (c) => c.valor), somaPagasMes: soma(pagasMes, (c) => c.valor),
      somaAbertasReceber: soma(abertasReceber, (c) => c.valor), somaRecebidasMes: soma(recebidasMes, (c) => c.valor),
    };
  }

  /* ---------- Linhas das listas ---------- */
  const PARTE_CURTA = { total: "Pagamento total", entrada: "Entrada", restante: "Restante" };
  const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const CLASSE_STATUS = { "Aprovado": "aprovado", "Em produção": "producao", "Pronto": "pronto", "Instalado": "instalado" };
  // Selo da esquerda: uma palavra e, embaixo, a data (se tiver)
  function selo(classe, palavra, data) {
    const s = criar("span", `status-tag fin-selo${classe ? ` ${classe}` : ""}`);
    s.appendChild(criar("b", "", palavra));
    if (data) s.appendChild(criar("span", "", data));
    return s;
  }
  // Quando vence uma conta em aberto: Atrasada, Hoje, Amanhã, o dia da semana (até 6 dias) ou Vence
  function seloVencimento(c, h) {
    if (c.venc < h) return selo("status-tag--perdido", "Atrasada", dataCurta(c.venc));
    if (c.venc === h) return selo("status-tag--pronto", "Hoje");
    const d = D().dias(h, c.venc);
    if (d === 1) return selo("status-tag--pronto", "Amanhã", dataCurta(c.venc));
    if (d <= 6) return selo("", DIAS_SEMANA[new Date(`${c.venc}T12:00:00`).getDay()], dataCurta(c.venc));
    return selo("", "Vence", dataCurta(c.venc));
  }
  // Nome (cliente ou descrição) que abre o pedido ou a conta, e a linha de detalhe embaixo
  function quem(texto, rotulo, abrir, detalhe) {
    const q = criar("div", "fin-linha__quem");
    q.append(botao(texto, "fin-linha__nome", abrir, rotulo), criar("small", "", detalhe));
    return q;
  }
  // Quem é do Financeiro não abre o gerador: o documento abre na tela Recibo
  const abrirDoc = (o) => () => (papelAtual === "financeiro" ? abrirParaReceber(o.id) : abrirSalvo(o.id, o.total));
  const rotuloAbrir = (o) => `Abrir ${o.tipo === "Pedido" ? "o pedido" : "o orçamento"} de ${o.cliente || "sem nome"}`;
  // Instalação marcada na Produção (o dia em que costuma entrar o restante): " · instala 16/12 de manhã"
  function textoInstalacao(o) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.instalacao || "") || o.status === "Instalado") return "";
    const periodo = o.periodo === "manha" ? " de manhã" : o.periodo === "tarde" ? " à tarde" : "";
    const dia = o.instalacao === hoje() ? "hoje" : `${o.instalacao.slice(8, 10)}/${o.instalacao.slice(5, 7)}`;
    return ` · instala ${dia}${periodo}${o.montador ? ` com ${o.montador}` : ""}`;
  }
  // Pedido com saldo: situação, cliente, nº e quanto já pagou, quanto falta e "Recebi" (abre o pedido no recibo)
  function linhaPedido({ o, recebido, falta }) {
    const li = criar("li", "fin-linha");
    const status = nomeStatus(o.status);
    const cliente = o.cliente || "sem nome";
    li.append(
      selo(CLASSE_STATUS[o.status] ? `status-tag--${CLASSE_STATUS[o.status]}` : "", status),
      quem(cliente, rotuloAbrir(o), abrirDoc(o), `${rotuloDoc(o)} · ${recebido ? `já pagou ${reais.format(recebido)}` : "ainda não pagou nada"}${textoInstalacao(o)}`),
      criar("span", "fin-linha__valor", reais.format(falta)),
      botao("Recebi", "btn btn--primario fin-linha__acao", () => abrirParaReceber(o.id, { entrada: !recebido }), `Recebi de ${cliente}`));
    return li;
  }
  // Conta avulsa em aberto: quando vence, descrição (abre para editar), categoria, valor e Paguei/Recebi
  function linhaConta(c) {
    const h = hoje();
    const li = criar("li", "fin-linha fin-conta");
    li.dataset.conta = c.id;
    const t = c.tipo === "pagar" ? "Paguei" : "Recebi";
    li.append(
      seloVencimento(c, h),
      quem(c.descricao, `Editar ${c.descricao}`, () => abrirConta({ conta: c }), [c.categoria, c.obs, textoLucroConta(c)].filter(Boolean).join(" · ")),
      criar("span", `fin-linha__valor${c.venc < h ? " fin__vencida" : ""}`, reais.format(c.valor)),
      botao(t, "btn btn--primario fin-linha__acao", () => abrirPagamento(c), `${t}: ${c.descricao}`));
    return li;
  }
  // Movimento do mês: dia, quem, de onde veio e o valor (+ entrou, − saiu)
  function linhaMov(m) {
    const li = criar("li", "fin-mov__linha");
    li.append(criar("span", "fin-mov__dia", ddmm(m.data)), quem(m.nome, m.rotulo, m.abrir, m.detalhe),
      criar("span", m.entrada ? "fin-mov__entra" : "fin-mov__sai", `${m.entrada ? "+" : "−"} ${reais.format(m.valor)}`));
    return li;
  }
  // Tudo o que entrou e saiu no mês, do mais novo ao mais antigo
  function listaMovimentos(n, k) {
    const itens = [];
    n.doMes.forEach(({ r, o }) => {
      const tx = taxaDoRecibo(r);
      itens.push({
        data: r.data, em: String(r.em || ""), entrada: true, valor: tx.liquido,
        nome: o.cliente || "sem nome", rotulo: rotuloAbrir(o), abrir: abrirDoc(o),
        detalhe: [`${PARTE_CURTA[r.parte] || "Pagamento"} do ${rotuloDoc(o)}`, textoForma(r),
          tx.desconto ? `já sem a taxa de ${reais.format(tx.desconto)}` : ""].filter(Boolean).join(" · "),
      });
    });
    const daConta = (c, entrada) => ({
      data: c.pagoEm, em: String(c.criado || ""), entrada, valor: c.valor,
      nome: c.descricao, rotulo: `Editar ${c.descricao}`, abrir: () => abrirConta({ conta: c }),
      detalhe: [c.categoria, c.forma, c.ofxId ? (c.banco ? `extrato ${c.banco}` : "extrato do banco") : ""].filter(Boolean).join(" · "),
    });
    k.recebidasMes.forEach((c) => itens.push(daConta(c, true)));
    k.pagasMes.forEach((c) => itens.push(daConta(c, false)));
    return itens.sort((a, b) => b.data.localeCompare(a.data) || b.em.localeCompare(a.em));
  }
  function vazio(texto) { return criar("li", "vazio", texto); }
  // Mostra as primeiras linhas e um botão para ver todas
  function preencher(ul, chave, itens, textoVazio, max = MAX_LINHAS) {
    if (!ul) return;
    if (!itens.length) return ul.replaceChildren(vazio(textoVazio));
    const aberta = abertas.has(chave);
    const partes = (aberta ? itens : itens.slice(0, max)).map((f) => f());
    if (itens.length > max) {
      const li = criar("li", "fin__mais");
      li.appendChild(botao(aberta ? "Mostrar menos" : `Mostrar todos (${itens.length})`, "link-botao", () => {
        if (aberta) abertas.delete(chave); else abertas.add(chave);
        redesenhar();
      }));
      partes.push(li);
    }
    ul.replaceChildren(...partes);
  }

  /* ---------- Desenho ---------- */
  function redesenhar() {
    if (window.atualizarPainel) window.atualizarPainel();
    else if (ultimo) desenhar(ultimo.docs, ultimo.opcoes);
  }
  function desenhar(docs, opcoes = {}) {
    const s = secao(opcoes);
    if (!s) return;
    montar(s);
    const mes = mesValido(opcoes.mes);
    ultimo = { docs, opcoes };
    const adm = ehAdm();
    const atual = qualParte();
    s.querySelectorAll(".fin__parte").forEach((d) => { d.hidden = d.dataset.parte !== atual; });
    // Contas avulsas: o administrador carrega na primeira vez (e no "Atualizar")
    const est = D().estado;
    if (adm && !est.carregado && !est.carregando && !est.erro) D().carregarContas().then(redesenhar);
    // Importar e Relatório dependem das contas: sem a rota no servidor, o aviso fica no lugar
    const semContas = adm && est.semServidor && (atual === "ofx" || atual === "relatorio");
    document.getElementById("fin-sem-servidor").hidden = !semContas;
    if (semContas) s.querySelector(`.fin__parte[data-parte="${atual}"]`).hidden = true;
    document.getElementById("fin-ferramentas").hidden = !adm;
    document.getElementById("fin-eddfin").disabled = !salvosCarregados || lendo;
    por("fin-titulo", rotuloMes(mes));
    por("fin-mov-titulo", `Movimentos de ${mesMinusculo(mes)}`);

    if (!salvosCarregados) {
      ["fin-entrou-valor", "fin-saiu-valor", "fin-sobrou-valor", "fin-falta-valor"].forEach((id) => por(id, "-"));
      ["fin-receber-lista", "fin-pagar-lista", "fin-mov-lista"].forEach((id) => { const ul = document.getElementById(id); if (ul) ul.replaceChildren(vazio("Carregando...")); });
      return;
    }
    carregar();
    mostrarEstado();
    const n = numeros(docs, mes);
    const k = numerosContas(mes);
    const contasProntas = !adm || (est.carregado && !est.semServidor);
    desenharPrincipal(n, k, mes, adm, contasProntas);
    if (atual === "ofx") desenharOfx();
    if (atual === "relatorio" && window.finRelatorio) {
      window.finRelatorio.desenhar(document.getElementById("fin-relatorio"), {
        mes, rotulo: nomeMes(mes), pronto: contasProntas, movimentos: movimentos(n, k, mes), erro: est.erro,
      });
    }
  }

  function desenharPrincipal(n, k, mes, adm, contasProntas) {
    const est = D().estado;
    document.getElementById("fin-novas").hidden = !adm;
    ["fin-nova-receber", "fin-nova-pagar"].forEach((id) => { document.getElementById(id).disabled = !contasProntas; });

    // Os números do mês. Quem não é administrador: Entrou e Falta receber
    const entrou = centavos(n.somaMes + k.somaRecebidasMes);
    const qtdEntrou = n.doMes.length + k.recebidasMes.length;
    const totalReceber = centavos(n.somaFalta + k.somaAbertasReceber);
    por("fin-entrou-valor", reais.format(entrou));
    por("fin-entrou-sub", !qtdEntrou ? "nada ainda" : conta(qtdEntrou, "recebimento", "recebimentos") + (n.taxaMes ? ", já sem a taxa do cartão" : ""));
    document.getElementById("fin-mes").classList.toggle("fin-mes--dois", !adm);
    document.getElementById("fin-saiu").hidden = !adm;
    document.getElementById("fin-sobrou").hidden = !adm;
    document.getElementById("fin-falta").hidden = adm;
    const sobrou = document.getElementById("fin-sobrou");
    if (!adm) {
      por("fin-falta-valor", reais.format(totalReceber));
      por("fin-falta-sub", conta(n.aReceber.length, "pedido com saldo", "pedidos com saldo"));
    } else if (!contasProntas) {
      por("fin-saiu-valor", "-");
      por("fin-sobrou-valor", "-");
      por("fin-saiu-sub", est.erro || (est.semServidor ? "falta ligar as contas no servidor" : "carregando as contas..."));
      por("fin-sobrou-sub", "");
      por("fin-sobrou-rotulo", "Sobrou");
      sobrou.classList.remove("fin-mes__num--faltou");
    } else {
      const sobra = centavos(entrou - k.somaPagasMes);
      por("fin-saiu-valor", reais.format(k.somaPagasMes));
      por("fin-saiu-sub", k.pagasMes.length ? conta(k.pagasMes.length, "conta paga", "contas pagas") : "nenhuma conta paga");
      // Saiu mais do que entrou: "Faltou", em vermelho
      por("fin-sobrou-rotulo", sobra < 0 ? "Faltou" : "Sobrou");
      por("fin-sobrou-valor", reais.format(Math.abs(sobra)));
      por("fin-sobrou-sub", sobra < 0 ? "saiu mais do que entrou" : "o que entrou menos o que saiu");
      sobrou.classList.toggle("fin-mes__num--faltou", sobra < 0);
    }

    // A receber: pedidos com saldo e contas avulsas, do mais antigo ao mais novo
    por("fin-receber-total", reais.format(totalReceber));
    por("fin-receber-sub", !n.aReceber.length && !k.abertasReceber.length ? "Ninguém está devendo agora"
      : [n.aReceber.length ? conta(n.aReceber.length, "pedido", "pedidos") : "",
        k.abertasReceber.length ? conta(k.abertasReceber.length, "conta avulsa", "contas avulsas") : ""].filter(Boolean).join(" e "));
    const receber = [
      ...n.aReceber.map((x) => ({ data: dataDoc(x.o), f: () => linhaPedido(x) })),
      ...k.abertasReceber.map((c) => ({ data: c.venc, f: () => linhaConta(c) })),
    ].sort((a, b) => a.data.localeCompare(b.data));
    preencher(document.getElementById("fin-receber-lista"), "receber", receber.map((x) => x.f),
      lendo ? "Lendo os recibos..." : "Nenhum pedido com saldo a receber.");

    // A pagar (só o administrador), por vencimento, com o aviso das atrasadas
    document.getElementById("fin-cartao-pagar").hidden = !adm;
    document.getElementById("fin-colunas").classList.toggle("fin-colunas--uma", !adm);
    if (adm) {
      const alerta = document.getElementById("fin-pagar-alerta");
      if (!contasProntas) {
        por("fin-pagar-total", "");
        por("fin-pagar-sub", "");
        alerta.hidden = true;
        document.getElementById("fin-pagar-lista").replaceChildren(vazio(est.erro
          || (est.semServidor ? "As contas a pagar aparecem aqui quando o servidor do gerador for atualizado." : "Carregando as contas...")));
      } else {
        por("fin-pagar-total", reais.format(k.somaAbertasPagar));
        por("fin-pagar-sub", k.abertasPagar.length ? conta(k.abertasPagar.length, "conta em aberto", "contas em aberto") : "Nada para pagar agora");
        alerta.textContent = k.vencidas.length ? `${conta(k.vencidas.length, "conta atrasada", "contas atrasadas")}: ${reais.format(k.somaVencidas)}` : "";
        alerta.hidden = !k.vencidas.length;
        preencher(document.getElementById("fin-pagar-lista"), "pagar", k.abertasPagar.map((c) => () => linhaConta(c)),
          "Nenhuma conta a pagar. Toque em \"Conta a pagar\" para lançar o aluguel, um fornecedor, a luz...");
      }
    }

    // Movimentos do mês (quem não é administrador só tem entradas: sem os botões de filtro)
    if (!adm) filtroMov = "tudo";
    const filtro = document.getElementById("fin-filtro");
    filtro.hidden = !adm;
    filtro.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filtro === filtroMov)));
    const movs = listaMovimentos(n, k).filter((m) => filtroMov === "tudo" || (filtroMov === "entradas") === m.entrada);
    const nada = filtroMov === "saidas" ? `Nenhuma conta paga em ${mesMinusculo(mes)}.`
      : filtroMov === "entradas" || !adm ? `Nada recebido em ${mesMinusculo(mes)}.` : `Nada entrou nem saiu em ${mesMinusculo(mes)}.`;
    preencher(document.getElementById("fin-mov-lista"), "mov", movs.map((m) => () => linhaMov(m)), lendo ? "Lendo os recibos..." : nada, MAX_MOV);
  }

  // Tudo o que entrou e saiu no mês (para o relatório): recibos dos pedidos (sem a taxa do cartão), outras
  // entradas, contas pagas e as contas do mês ainda em aberto
  function movimentos(n, k, mes) {
    const entradas = [
      ...n.doMes.map(({ r, o }) => {
        const tx = taxaDoRecibo(r);
        return {
          data: r.data, categoria: "Vendas (recibos dos pedidos)", valor: tx.liquido, forma: textoForma(r),
          descricao: [rotuloDoc(o), o.cliente || "sem nome", (NOME_PARTE[r.parte] || "").toLowerCase()].filter(Boolean).join(" · "),
          taxa: tx.desconto, bruto: r.valor,
        };
      }),
      ...k.recebidasMes.map((c) => ({ data: c.pagoEm, categoria: c.categoria, valor: c.valor, forma: c.forma, descricao: c.descricao })),
    ];
    const saidas = k.pagasMes.map((c) => ({ data: c.pagoEm, categoria: c.categoria, valor: c.valor, forma: c.forma, descricao: c.descricao }));
    const abertasMes = k.contas.filter((c) => !c.pago && c.venc.slice(0, 7) === mes).sort((a, b) => a.venc.localeCompare(b.venc))
      .map((c) => ({ data: c.venc, categoria: c.categoria, valor: c.valor, descricao: c.descricao, tipo: c.tipo, vencida: c.venc < hoje() }));
    return { entradas, saidas, abertas: abertasMes, taxaCartao: n.taxaMes };
  }

  /* ---------- Janela das contas (nova, editar, Paguei/Recebi) ---------- */
  function janela() {
    let j = document.getElementById("fin-janela");
    if (!j) {
      j = criar("dialog", "acessos fin-janela");
      j.id = "fin-janela";
      j.setAttribute("aria-labelledby", "fin-janela-titulo");
      document.body.appendChild(j);
      j.addEventListener("click", (e) => { if (e.target === j) j.close(); });
    }
    return j;
  }
  function topoJanela(titulo, j) {
    const topo = criar("div", "acessos__topo");
    const h2 = criar("h2", "", titulo);
    h2.id = "fin-janela-titulo";
    topo.append(h2, botao("✕", "acessos__fechar", () => j.close(), "Fechar"));
    return topo;
  }
  function campo(rotulo, el) {
    const l = criar("label");
    l.append(rotulo, el);
    return l;
  }
  function entradaValor(nome, valor) {
    const i = criar("input");
    i.name = nome;
    i.inputMode = "decimal";
    i.placeholder = "0,00";
    i.autocomplete = "off";
    if (valor) i.value = numero.format(valor);
    i.addEventListener("input", () => soValorEmReais(i));
    return i;
  }
  function entradaData(nome, valor) {
    const i = criar("input");
    i.type = "date";
    i.name = nome;
    i.value = valor || "";
    return i;
  }
  function escolha(nome, opcoes, valor) {
    const s = criar("select");
    s.name = nome;
    opcoes.forEach((o) => s.appendChild(typeof o === "string" ? new Option(o, o) : new Option(o.texto, o.valor)));
    if (valor !== undefined && valor !== null && [...s.options].some((o) => o.value === String(valor))) s.value = String(valor);
    return s;
  }
  function mostrarAviso(texto, desfazerConta) {
    const e = document.getElementById("fin-aviso");
    if (!e) return;
    clearTimeout(tempoAviso);
    e.replaceChildren(criar("span", "", texto));
    if (texto && desfazerConta) e.appendChild(botao("Desfazer", "link-botao fin__desfazer", () => desfazer(desfazerConta)));
    e.appendChild(botao("✕", "fin__aviso-fechar", () => mostrarAviso(""), "Fechar o recado"));
    e.hidden = !texto;
    if (texto) tempoAviso = setTimeout(() => { e.hidden = true; }, desfazerConta ? 10000 : 6000);
  }
  async function salvarEFechar(j, erroEl, mudancas, textoOk, desfazerConta) {
    const botoes = j.querySelectorAll("button");
    botoes.forEach((b) => { b.disabled = true; });
    const r = await D().salvarContas(mudancas);
    botoes.forEach((b) => { b.disabled = false; });
    if (!r.ok) { erroEl.textContent = r.erro; erroEl.hidden = false; return false; }
    j.close();
    mostrarAviso(textoOk, desfazerConta);
    redesenhar();
    return true;
  }

  /* ---------- Lucro do pedido ----------
     Conta a pagar ligada a um pedido do cliente (o custo daquela cortina): a ligação fica no texto da conta,
     com o número do pedido na descrição ("Custo do PED 12/26-004 · Maria"). Venda = total do pedido;
     custos = todas as contas a pagar com esse número; sobra = venda − custos; % = sobra ÷ venda. */
  const docsParaLucro = () => (salvosCarregados ? orcamentosSalvos : []).filter((o) => (Number(o.total) || 0) > 0);
  // Pedidos que aparecem na escolha: aprovados (ou do tipo Pedido), não desativados, do mais novo ao mais antigo
  const pedidosParaEscolher = () => docsParaLucro()
    .filter((o) => !o.arquivado && (o.tipo === "Pedido" || APROVADOS.has(o.status)))
    .sort((a, b) => dataDoc(b).localeCompare(dataDoc(a)));
  // "PED 12/26-004" dentro do texto, sem pegar "Pedido nº 1" em "Pedido nº 12"
  function temRotulo(texto, rotulo) {
    texto = String(texto || "");
    const i = texto.indexOf(rotulo);
    return i >= 0 && !/[0-9A-Za-z]/.test(texto.charAt(i + rotulo.length)) && (i === 0 || !/[0-9A-Za-z]/.test(texto.charAt(i - 1)));
  }
  const ehDoPedido = (c, rotulo) => c.tipo === "pagar" && (temRotulo(c.descricao, rotulo) || temRotulo(c.obs, rotulo));
  function pedidoDaConta(c) {
    if (!c || c.tipo !== "pagar") return null;
    const achados = docsParaLucro().filter((o) => ehDoPedido(c, rotuloDoc(o)));
    return achados.find((o) => !o.arquivado) || achados[0] || null;
  }
  // custo: valor desta conta (o que está sendo digitado); semId: a conta em edição, para não contar duas vezes
  function lucroDoPedido(o, custo, semId) {
    const est = D().estado, rotulo = rotuloDoc(o);
    const outras = (est.carregado ? est.contas : []).filter((c) => c.id !== semId && ehDoPedido(c, rotulo));
    const venda = centavos(Number(o.total) || 0);
    const outros = soma(outras, (c) => c.valor);
    const custos = centavos(outros + (Number(custo) || 0));
    const sobra = centavos(venda - custos);
    return { venda, outros, qtdOutras: outras.length, custos, sobra, pct: venda > 0 ? (sobra / venda) * 100 : 0 };
  }
  const textoPct = (pct) => `${pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  // Quadro com venda, custos e o que sobrou (atualiza enquanto digita o valor)
  function desenharLucro(caixa, o, custo, semId) {
    caixa.hidden = !o;
    if (!o) return;
    const l = lucroDoPedido(o, custo, semId);
    const linha = (rotulo, valor, classe) => {
      const d = criar("div", `fin-lucro__linha${classe ? ` ${classe}` : ""}`);
      d.append(criar("span", "", rotulo), criar("strong", "", valor));
      return d;
    };
    const negativo = l.sobra < 0;
    caixa.classList.toggle("fin-lucro--negativo", negativo);
    caixa.replaceChildren(
      criar("p", "fin-lucro__titulo", `${rotuloDoc(o)}${o.cliente ? ` · ${o.cliente}` : ""}`),
      linha("O cliente pagou (venda)", reais.format(l.venda)),
      linha(l.qtdOutras ? `Custo (esta conta + ${conta(l.qtdOutras, "outra", "outras")} do pedido)` : "Custo (o que você pagou)", reais.format(l.custos)),
      linha(negativo ? "Prejuízo" : "Sobrou (lucro)", reais.format(l.sobra), "fin-lucro__sobra"),
      linha("Lucro sobre a venda", l.venda > 0 ? textoPct(l.pct) : "-", "fin-lucro__pct"));
    if (l.qtdOutras) caixa.appendChild(criar("p", "fin-lucro__nota", `Já lançado antes para este pedido: ${reais.format(l.outros)}.`));
  }
  // Na lista do A pagar: "lucro 40% (R$ 1.200,00)"
  function textoLucroConta(c) {
    const o = pedidoDaConta(c);
    if (!o) return "";
    const l = lucroDoPedido(o, 0, "");
    return `lucro do pedido ${l.venda > 0 ? textoPct(l.pct) : "-"} (${reais.format(l.sobra)})`;
  }

  // Nova conta (tipo) ou editar (conta)
  function abrirConta({ tipo, conta: c } = {}) {
    const D_ = D();
    const editar = !!c;
    tipo = editar ? c.tipo : tipo === "receber" ? "receber" : "pagar";
    const pagar = tipo === "pagar";
    const j = janela();
    const f = criar("form", "fin-form");
    f.noValidate = true;
    const descricao = criar("input");
    descricao.name = "descricao";
    descricao.maxLength = 80;
    descricao.placeholder = pagar ? "Ex.: Aluguel da loja" : "Ex.: Manutenção de persiana";
    descricao.value = editar ? c.descricao : "";
    const valor = entradaValor("valor", editar ? c.valor : 0);
    const venc = entradaData("venc", editar ? c.venc : hoje());
    const cats = D_.CATEGORIAS[tipo];
    const categoria = escolha("categoria", editar && !cats.includes(c.categoria) ? [c.categoria, ...cats] : cats, editar ? c.categoria : D_.OUTRAS[tipo]);
    const repetir = escolha("repetir", [{ texto: "Não repetir", valor: "1" }, ...[2, 3, 4, 5, 6, 10, 12, 24].map((n) => ({ texto: `${n} meses`, valor: String(n) }))], "1");
    const pago = criar("input");
    pago.type = "checkbox";
    pago.name = "pago";
    pago.checked = editar ? c.pago : false;
    const pagoEm = entradaData("pagoEm", editar && c.pagoEm ? c.pagoEm : hoje());
    const forma = escolha("forma", D_.FORMAS, editar && c.forma ? c.forma : "Pix");
    const obs = criar("input");
    obs.name = "obs";
    obs.maxLength = 200;
    obs.value = editar ? c.obs : "";
    const erro = criar("p", "erro");
    erro.setAttribute("role", "alert");
    erro.hidden = true;
    // Conta a pagar de um pedido (o custo da cortina): mostra quanto sobrou e a % de lucro
    const docsPedido = pagar ? pedidosParaEscolher() : [];
    const ligado = editar ? pedidoDaConta(c) : null;
    if (ligado && !docsPedido.includes(ligado)) docsPedido.unshift(ligado);
    const pedido = escolha("pedido", [{ texto: "Nenhum (despesa da loja)", valor: "" },
      ...docsPedido.map((o) => ({ texto: `${rotuloDoc(o)} · ${o.cliente || "sem nome"} · ${reais.format(Number(o.total) || 0)}`, valor: o.id }))],
      ligado ? ligado.id : "");
    const caixaLucro = criar("div", "fin-lucro");
    caixaLucro.setAttribute("aria-live", "polite");
    const docEscolhido = () => docsPedido.find((o) => o.id === pedido.value) || null;
    const atualizarLucro = () => desenharLucro(caixaLucro, docEscolhido(), lerNumero(valor.value) || 0, editar ? c.id : "");
    let rotuloAntes = ligado ? rotuloDoc(ligado) : "", descAuto = "";
    pedido.addEventListener("change", () => {
      const o = docEscolhido();
      // Tira o número do pedido anterior da descrição e põe o novo
      let d = descricao.value.trim() === descAuto ? "" : descricao.value;
      if (rotuloAntes) d = d.replace(` · ${rotuloAntes}`, "").replace(`Custo do ${rotuloAntes}`, "").replace(rotuloAntes, "").replace(/^\s*·\s*|\s*·\s*$/g, "").trim();
      if (o) {
        const r = rotuloDoc(o);
        d = d ? `${d} · ${r}` : (descAuto = `Custo do ${r}${o.cliente ? ` · ${o.cliente}` : ""}`.slice(0, 80));
        if (!escolheu && cats.includes("Fornecedores e materiais")) categoria.value = "Fornecedores e materiais";
      }
      descricao.value = d.slice(0, 80);
      rotuloAntes = o ? rotuloDoc(o) : "";
      atualizarLucro();
    });
    valor.addEventListener("input", atualizarLucro);
    atualizarLucro();

    const linha1 = criar("div", "grade grade--2");
    linha1.append(campo("Valor (R$)", valor), campo(pagar ? "Vencimento" : "Data prevista", venc));
    const linha2 = criar("div", "grade grade--2");
    linha2.append(campo("Categoria", categoria));
    if (!editar) linha2.append(campo("Repetir todo mês", repetir));
    const marcar = criar("label", "fin-form__check");
    marcar.append(pago, pagar ? " Já está paga" : " Já recebi");
    const linhaPago = criar("div", "grade grade--2 fin-form__pago");
    linhaPago.append(campo(pagar ? "Pago em" : "Recebido em", pagoEm), campo("Forma de pagamento", forma));
    const mostrarPago = () => { linhaPago.hidden = !pago.checked; };
    pago.addEventListener("change", mostrarPago);
    mostrarPago();
    // Sugestão de categoria pela descrição (enquanto a pessoa não escolheu outra)
    let escolheu = editar;
    categoria.addEventListener("change", () => { escolheu = true; });
    descricao.addEventListener("input", () => {
      if (escolheu) return;
      const sugerida = D_.categoriaPelaDescricao(descricao.value, tipo);
      if (cats.includes(sugerida)) categoria.value = sugerida;
    });

    const botoes = criar("div", "fin-form__botoes");
    if (editar) {
      const excluir = botao("Excluir conta", "link-botao fin-form__excluir", async () => {
        if (!excluir.dataset.confirmar) {
          excluir.dataset.confirmar = "1";
          excluir.textContent = "Toque de novo para excluir";
          return;
        }
        await salvarEFechar(j, erro, { apagar: [c.id] }, `Conta "${c.descricao}" excluída.`);
      });
      botoes.appendChild(excluir);
    }
    botoes.append(botao("Cancelar", "btn btn--linha", () => j.close()));
    const salvar = criar("button", "btn btn--primario", "Salvar");
    salvar.type = "submit";
    botoes.appendChild(salvar);

    f.append(topoJanela(editar ? `Editar conta a ${pagar ? "pagar" : "receber"}` : `Nova conta a ${pagar ? "pagar" : "receber"}`, j),
      campo("Descrição", descricao), ...(pagar && docsPedido.length ? [campo("Pedido do cliente (para ver o lucro)", pedido)] : []),
      linha1, caixaLucro, linha2, marcar, linhaPago, campo("Observação (opcional)", obs), erro, botoes);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      erro.hidden = true;
      const v = lerNumero(valor.value);
      const falha = !descricao.value.trim() ? "Escreva a descrição da conta."
        : !(v > 0) ? "Escreva o valor da conta."
          : !/^\d{4}-\d{2}-\d{2}$/.test(venc.value) ? `Escolha a data ${pagar ? "do vencimento" : "prevista"}.`
            : pago.checked && !/^\d{4}-\d{2}-\d{2}$/.test(pagoEm.value) ? `Escolha a data em que foi ${pagar ? "paga" : "recebida"}.` : "";
      if (falha) { erro.textContent = falha; erro.hidden = false; return; }
      // Ligada a um pedido: o número do pedido precisa ficar na descrição (é por ele que a conta acha o pedido)
      let textoDesc = descricao.value.trim();
      const o = pagar ? docEscolhido() : null;
      if (o && !temRotulo(textoDesc, rotuloDoc(o))) { const r = ` · ${rotuloDoc(o)}`; textoDesc = textoDesc.slice(0, 80 - r.length).trim() + r; }
      const base = {
        tipo, descricao: textoDesc, categoria: categoria.value, valor: v, obs: obs.value.trim(),
        pago: pago.checked, pagoEm: pago.checked ? pagoEm.value : "", forma: pago.checked ? forma.value : editar ? c.forma : "",
      };
      let lista;
      if (editar) {
        lista = [{ ...c, ...base, venc: venc.value }];
      } else {
        const n = Math.max(1, Number(repetir.value) || 1);
        const agora = new Date().toISOString();
        lista = Array.from({ length: n }, (_, i) => ({
          ...base, id: D_.novoId(), venc: D_.somarMeses(venc.value, i),
          descricao: n > 1 ? `${base.descricao} (${i + 1}/${n})`.slice(0, 80) : base.descricao,
          // Repetida: só a primeira pode já estar paga
          pago: i === 0 && base.pago, pagoEm: i === 0 ? base.pagoEm : "", forma: i === 0 ? base.forma : "",
          criado: agora, por: typeof usuarioAtual === "string" ? usuarioAtual : "",
        }));
      }
      const texto = editar ? "Conta salva." : lista.length > 1 ? `${lista.length} contas lançadas, uma por mês.` : "Conta lançada.";
      await salvarEFechar(j, erro, { salvar: lista }, texto);
    });
    j.replaceChildren(f);
    if (!j.open) j.showModal();
    (editar ? valor : descricao).focus();
  }

  // Paguei / Recebi: valor pago (pode ter juros ou desconto), data e forma
  function abrirPagamento(c) {
    const pagar = c.tipo === "pagar";
    const j = janela();
    const f = criar("form", "fin-form");
    f.noValidate = true;
    const valor = entradaValor("valor", c.valor);
    const data = entradaData("pagoEm", hoje());
    const forma = escolha("forma", D().FORMAS, c.forma || "Pix");
    const erro = criar("p", "erro");
    erro.setAttribute("role", "alert");
    erro.hidden = true;
    const linha1 = criar("div", "grade grade--2");
    linha1.append(campo(pagar ? "Valor pago (R$)" : "Valor recebido (R$)", valor), campo(pagar ? "Pago em" : "Recebido em", data));
    const botoes = criar("div", "fin-form__botoes");
    const ok = criar("button", "btn btn--primario", pagar ? "Confirmar pagamento" : "Confirmar recebimento");
    ok.type = "submit";
    botoes.append(botao("Cancelar", "btn btn--linha", () => j.close()), ok);
    // Conta de um pedido: o lucro acompanha o valor pago (juros ou desconto mudam o que sobra)
    const doPedido = pedidoDaConta(c);
    const caixaLucro = criar("div", "fin-lucro");
    caixaLucro.setAttribute("aria-live", "polite");
    const atualizarLucro = () => desenharLucro(caixaLucro, doPedido, lerNumero(valor.value) || 0, c.id);
    valor.addEventListener("input", atualizarLucro);
    atualizarLucro();
    f.append(topoJanela(`${pagar ? "Paguei" : "Recebi"}: ${c.descricao}`, j),
      criar("p", "dica", `${c.categoria} · ${c.venc < hoje() ? "venceu" : "vence"} em ${dataBR(c.venc)} · ${reais.format(c.valor)}`),
      linha1, caixaLucro, campo("Forma de pagamento", forma), erro, botoes);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = lerNumero(valor.value);
      if (!(v > 0)) { erro.textContent = "Escreva o valor."; erro.hidden = false; return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data.value)) { erro.textContent = "Escolha a data."; erro.hidden = false; return; }
      await salvarEFechar(j, erro, { salvar: [{ ...c, valor: v, pago: true, pagoEm: data.value, forma: forma.value }] },
        `${pagar ? "Pagamento" : "Recebimento"} de ${reais.format(v)} anotado: ${c.descricao}.`, c);
    });
    j.replaceChildren(f);
    if (!j.open) j.showModal();
    valor.focus();
    valor.select();
  }
  async function desfazer(c) {
    const r = await D().salvarContas({ salvar: [{ ...c, pago: false, pagoEm: "", ofxId: "", banco: c.origem === "ofx" ? c.banco : "" }] });
    mostrarAviso(r.ok ? `"${c.descricao}" voltou para ${c.tipo === "pagar" ? "A pagar" : "A receber"}.` : r.erro);
    redesenhar();
  }

  /* ---------- Importar OFX ---------- */
  function msgOfx(texto, erro) {
    const e = document.getElementById("fin-ofx-msg");
    if (!e) return;
    e.textContent = texto;
    e.classList.toggle("fin__ofx-msg--erro", !!erro);
    e.hidden = !texto;
  }
  // Recibos (para não lançar de novo o que já entrou por um pedido) e pedidos com saldo (para sugerir o pedido)
  function dadosDosPedidos() {
    const recibos = [], pedidos = [];
    (salvosCarregados ? orcamentosSalvos : []).filter((o) => !o.arquivado).forEach((o) => {
      const s = situacao(o);
      s.lista.forEach((r) => recibos.push({ id: `${o.id}:${r.id || r.numero}:${r.data}`, docId: o.id, rotulo: rotuloDoc(o), cliente: o.cliente || "", data: r.data, valor: r.valor, forma: r.forma || "" }));
      if (s.falta) pedidos.push({ docId: o.id, rotulo: rotuloDoc(o), cliente: o.cliente || "", falta: s.falta });
    });
    return { recibos, pedidos };
  }
  function montarConferencia() {
    if (!extrato) return;
    const ex = D().montarExtrato(extrato.ofx, { contas: D().estado.contas, ...dadosDosPedidos() });
    // O que a pessoa mudou (marcar, desmarcar, categoria) continua valendo depois de recalcular
    ex.linhas.forEach((l) => { const m = extrato.mudancas.get(l.ofxId); if (m) Object.assign(l, m); });
    extrato.ex = ex;
  }
  async function lerArquivoOfx(e) {
    const arquivo = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!arquivo) return;
    msgOfx("");
    let ofx = null;
    try { ofx = D().lerOfx(D().textoDoOfx(await arquivo.arrayBuffer())); } catch (err) { ofx = null; }
    if (!ofx) return msgOfx("Este arquivo não é um extrato OFX. No app ou no site do banco, procure exportar o extrato e escolha OFX.", true);
    if (!ofx.contas.some((c) => c.linhas.length)) return msgOfx("O extrato não tem lançamentos nesse período.", true);
    if (!D().estado.carregado) await D().carregarContas();
    extrato = { ofx, ex: null, mudancas: new Map() };
    desenharOfx();
    const c = document.getElementById("fin-ofx-conferir");
    if (c && !c.hidden) c.scrollIntoView({ block: "start" });
  }
  function desenharOfx() {
    const caixa = document.getElementById("fin-ofx-conferir");
    if (!caixa) return;
    if (!extrato) { caixa.hidden = true; caixa.replaceChildren(); return; }
    montarConferencia();
    const ex = extrato.ex;
    const n = D().contarExtrato(ex);
    const plural = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;
    const periodo = ex.de && ex.ate ? (ex.de === ex.ate ? dataBR(ex.de) : `${dataBR(ex.de)} a ${dataBR(ex.ate)}`) : "";
    const titulo = criar("h2", "", `Extrato do banco · ${ex.banco}`);
    titulo.id = "fin-ofx-titulo";
    const sub = criar("p", "dica fin-ofx__sub", [periodo, plural(ex.total, "lançamento no arquivo", "lançamentos no arquivo"),
      ex.jaImportados ? plural(ex.jaImportados, "já estava no Financeiro e ficou de fora", "já estavam no Financeiro e ficaram de fora") : ""]
      .filter(Boolean).join(" · "));
    sub.id = "fin-ofx-sub";
    const resumo = criar("p", "fin-ofx__resumo");
    resumo.id = "fin-ofx-resumo";
    resumo.textContent = !ex.linhas.length ? "Tudo deste arquivo já está no Financeiro. Não há nada novo para importar."
      : !n.marcadas ? "Nada marcado. Marque o que quer importar."
        : [n.novas ? `${n.novas === 1 ? "Vai entrar 1 lançamento" : `Vão entrar ${n.novas} lançamentos`}: ${reais.format(n.saidas)} de saídas e ${reais.format(n.entradas)} de entradas.` : "",
          n.baixas ? (n.baixas === 1 ? "1 conta fica paga." : `${n.baixas} contas ficam pagas.`) : ""].filter(Boolean).join(" ");
    const topo = criar("div", "fin-ofx__topo");
    topo.append(titulo, sub, resumo);
    if (ex.linhas.length) topo.appendChild(criar("p", "dica", "Confira e desmarque o que não quiser. A categoria dá para trocar aqui ou depois, tocando na conta no Financeiro."));
    const ferramentas = criar("div", "fin-ofx__ferramentas");
    if (ex.linhas.length > 1) {
      const marcarTodas = (v) => { ex.linhas.forEach((l) => extrato.mudancas.set(l.ofxId, { ...(extrato.mudancas.get(l.ofxId) || {}), marcado: v })); desenharOfx(); };
      ferramentas.append(botao("Marcar todos", "link-botao", () => marcarTodas(true)), botao("Desmarcar todos", "link-botao", () => marcarTodas(false)));
    }
    const ul = criar("ul", "fin-ofx__lista");
    ul.id = "fin-ofx-lista";
    ex.linhas.forEach((l) => ul.appendChild(linhaOfx(l, ex)));
    const rodape = criar("div", "fin-ofx__rodape");
    const cancelar = botao(ex.linhas.length ? "Cancelar" : "Fechar", "btn btn--linha", () => { extrato = null; msgOfx(""); desenharOfx(); });
    cancelar.id = "fin-ofx-cancelar";
    rodape.appendChild(cancelar);
    if (ex.linhas.length) {
      const importar = botao(n.marcadas ? `Importar ${n.marcadas}` : "Importar", "btn btn--primario", importarOfx);
      importar.id = "fin-ofx-importar";
      importar.disabled = !n.marcadas;
      rodape.appendChild(importar);
    }
    caixa.replaceChildren(topo, ferramentas, ul, rodape);
    caixa.hidden = false;
  }
  function linhaOfx(l, ex) {
    const li = criar("li", `fin-ofx__linha${l.marcado ? "" : " fin-ofx__linha--fora"}`);
    li.dataset.ofx = l.ofxId;
    const marca = criar("input");
    marca.type = "checkbox";
    marca.checked = l.marcado;
    marca.setAttribute("aria-label", `Importar ${l.descricao}`);
    marca.addEventListener("change", () => {
      extrato.mudancas.set(l.ofxId, { ...(extrato.mudancas.get(l.ofxId) || {}), marcado: marca.checked });
      desenharOfx();
    });
    const corpo = criar("div", "fin-ofx__corpo");
    const cima = criar("div", "fin-ofx__cima");
    cima.append(criar("span", "fin-ofx__desc", l.descricao),
      criar("span", `fin-ofx__valor ${l.entrada ? "fin-ofx__valor--entrada" : "fin-ofx__valor--saida"}`, `${l.entrada ? "+ " : "- "}${reais.format(l.valor)}`));
    const baixo = criar("div", "fin-ofx__baixo");
    baixo.appendChild(criar("span", "", dataBR(l.data) + (ex.varias ? ` · ${l.banco}` : "")));
    if (!l.alvo) {
      const cats = D().CATEGORIAS[l.tipo];
      const sel = escolha("categoria", cats.includes(l.categoria) ? cats : [l.categoria, ...cats], l.categoria);
      sel.className = "fin-ofx__categoria";
      sel.disabled = !l.marcado;
      sel.setAttribute("aria-label", `Categoria de ${l.descricao}`);
      sel.addEventListener("change", () => { extrato.mudancas.set(l.ofxId, { ...(extrato.mudancas.get(l.ofxId) || {}), categoria: sel.value }); });
      baixo.appendChild(sel);
    }
    corpo.append(cima, baixo);
    if (l.aviso) corpo.appendChild(criar("p", `fin-ofx__aviso${l.tom === "ok" ? " fin-ofx__aviso--ok" : ""}`, l.aviso));
    if (l.pedido) {
      corpo.appendChild(botao(`Registrar no ${l.pedido.rotulo}`, "btn btn--linha fin-ofx__pedido",
        () => abrirParaReceber(l.pedido.docId, { extrato: { valor: l.valor, data: l.data, forma: l.forma } }),
        `Registrar ${reais.format(l.valor)} no ${l.pedido.rotulo}`));
    }
    li.append(marca, corpo);
    return li;
  }
  async function importarOfx() {
    if (!extrato || !extrato.ex) return;
    const ex = extrato.ex;
    const n = D().contarExtrato(ex);
    if (!n.marcadas) return;
    const lista = D().contasDoExtrato(ex, { agora: new Date().toISOString(), por: typeof usuarioAtual === "string" ? usuarioAtual : "" });
    const b = document.getElementById("fin-ofx-importar");
    if (b) { b.disabled = true; b.textContent = "Importando..."; }
    const r = await D().salvarContas({ salvar: lista });
    if (!r.ok) {
      if (b) { b.disabled = false; b.textContent = `Importar ${n.marcadas}`; }
      return msgOfx(r.erro, true);
    }
    extrato = null;
    const partes = [];
    if (n.novas) partes.push(`${n.novas === 1 ? "1 lançamento" : `${n.novas} lançamentos`} (${reais.format(n.saidas)} de saídas e ${reais.format(n.entradas)} de entradas)`);
    if (n.baixas) partes.push(n.baixas === 1 ? "1 conta ficou paga" : `${n.baixas} contas ficaram pagas`);
    msgOfx(`Extrato importado: ${partes.join(" e ")}. Veja no Financeiro e no Relatório do mês.`);
    redesenhar();
  }

  /* ---------- Texto embaixo da saudação do painel ---------- */
  function resumo(docs, opcoes = {}) {
    if (!salvosCarregados) return "";
    const mes = mesValido(opcoes.mes);
    carregar();
    if (lendo) return "Lendo os recibos dos documentos...";
    const n = numeros(docs, mes);
    const k = numerosContas(mes);
    const atual = mes === mesHoje();
    const falta = n.aReceber.length || k.abertasReceber.length ? reais.format(centavos(n.somaFalta + k.somaAbertasReceber)) : "";
    const entrou = centavos(n.somaMes + k.somaRecebidasMes);
    const pagos = k.pagasMes.length ? ` e ${reais.format(k.somaPagasMes)} pagos` : "";
    if (!n.doMes.length && !k.recebidasMes.length && !k.pagasMes.length) {
      return `Nenhum recebimento em ${mesMinusculo(mes)}${atual ? " ainda" : ""}.${falta ? ` A receber hoje: ${falta}.` : ""}`;
    }
    if (atual) return `Em ${mesMinusculo(mes)}, até agora: ${reais.format(entrou)} recebidos${pagos}${falta ? `; ${falta} a receber` : ""}.`;
    return `Em ${mesMinusculo(mes)}: ${reais.format(entrou)} recebidos${pagos}.${falta ? ` A receber hoje: ${falta}.` : ""}`;
  }

  /* ---------- Enviar ao EddFinança ----------
     Abre o eddfin.com.br em outra aba com o pacote no endereço (#gerador-edd=...). Lá aparece um resumo e,
     com "Importar", os lançamentos ficam iguais aos daqui: cada recibo vira receita (Vendas; no cartão de
     crédito, já sem a taxa da máquina) e o que falta receber vai para "Quem me deve", dizendo a entrada
     que já veio. Lá também dá para dar baixa ("Recebi"), com as taxas do cartão que vão junto (tx); o recibo
     feito aqui depois toma o lugar da baixa de lá. Enviar de novo atualiza, não duplica. Nada passa pelo
     servidor. Vai tudo o que não está desativado, de todos (não segue o "Feito por" do painel). */
  function montarPacote() {
    // Pela data do recibo (que pode ser de antes do dia em que foi guardado)
    const de = somarDias(hoje(), -DIAS_ENVIO);
    const docs = [];
    orcamentosSalvos.forEach((o) => {
      if (o.arquivado || !RE_ID.test(o.id || "")) return;
      const { lista, recebido, entrada, falta } = situacao(o);
      const r = lista.filter((x) => x.data >= de).map((x) => {
        const tx = taxaDoRecibo(x);
        return {
          // Recibo sem identificação (não deveria acontecer): uma tirada do nº, da parte e da data
          id: RE_ID.test(x.id || "") ? x.id : `r${idDoLink(`${x.numero}|${x.parte}|${x.data}`)}`,
          p: x.parte, v: x.valor, d: x.data, f: x.forma || "",
          // Cartão de crédito: parcelas (x), taxa da máquina em % (t) e o que entrou no caixa (l)
          ...(x.parcelas ? { x: x.parcelas } : {}),
          ...(tx.desconto ? { t: tx.taxa, l: tx.liquido } : {}),
        };
      });
      if (!r.length && !falta) return;
      const extra = extrasDoDoc(o);
      docs.push({
        id: o.id, n: o.numero || "", tp: o.tipo === "Pedido" ? "Pedido" : "Orçamento", c: o.cliente || "",
        tel: extra.telefone, v: centavos(o.total), s: o.status || "Orçamento", dt: extra.data, pv: extra.previsao, r, falta,
        // Com saldo e algo já pago: quanto já recebeu (rc) e quanto disso foi entrada (re), para o
        // EddFinança mostrar "entrada de R$ 500,00 · falta R$ 500,00" (mesmo com o recibo mais antigo que o período)
        ...(falta && recebido ? { rc: recebido, re: entrada } : {}),
      });
    });
    // nome e g: de qual loja veio e o endereço deste gerador (o "Quitar no gerador" do EddFinança volta para cá)
    const nome = typeof EMPRESA !== "undefined" && EMPRESA.nome ? String(EMPRESA.nome) : "";
    // tx: taxas da máquina do cartão de crédito em 1x, 2x, 3x... (%), para o "Recebi" do EddFinança descontar a taxa
    const tx = typeof TAXAS_CARTAO !== "undefined" ? TAXAS_CARTAO.slice(1) : [];
    return { app: "gerador-edd", v: 1, em: new Date().toISOString(), de, nome, g: location.origin + location.pathname, tx, docs };
  }
  // Texto -> base64 que pode ir no endereço (com acentos, em pedaços para não estourar com listas grandes)
  function base64url(texto) {
    const bytes = new TextEncoder().encode(texto);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function avisoEnvio(partes, erro) {
    const e = document.getElementById("fin-envio-msg");
    if (!e) return;
    e.replaceChildren(...[].concat(partes));
    e.classList.toggle("fin__envio-msg--erro", !!erro);
    e.hidden = false;
  }
  function enviar() {
    if (!salvosCarregados || lendo) return;
    // Documento que não deu para ler ficaria de fora, e o EddFinança tiraria os lançamentos dele
    const faltam = orcamentosSalvos.filter(recibosPorLer).length;
    if (faltam) {
      return avisoEnvio(`Não deu para ler ${faltam === 1 ? "1 documento" : `${faltam} documentos`} (sem conexão?). ` +
        "Clique em atualizar, no topo do painel, e envie de novo.", true);
    }
    const pacote = montarPacote();
    const url = `${EDDFIN}/#gerador-edd=${base64url(JSON.stringify(pacote))}`;
    const recibos = pacote.docs.reduce((t, d) => t + d.r.length, 0);
    const aReceber = pacote.docs.filter((d) => d.falta).length;
    const j = window.open(url, "_blank");
    if (!j) {
      // Navegador bloqueou a aba nova: um link que a pessoa toca sempre abre
      const a = criar("a", "", "Abrir o EddFinança");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener";
      return avisoEnvio(["O navegador não deixou abrir outra aba. ", a, " e confira lá."], true);
    }
    try { j.opener = null; } catch (e) {}
    avisoEnvio(`O EddFinança abriu em outra aba com ${conta(recibos, "recibo", "recibos")} e ` +
      `${conta(aReceber, "valor a receber", "valores a receber")}. Confira lá e toque em Importar.`);
  }

  /* ---------- Leitura dos recibos (só dos documentos que mudaram) ---------- */
  function mostrarEstado() {
    const e = document.getElementById("fin-estado");
    if (!e) return;
    e.textContent = lendo ? progresso || "Lendo os recibos dos documentos..." : "";
    e.hidden = !lendo;
    const b = document.getElementById("fin-eddfin");
    if (b) b.disabled = !salvosCarregados || lendo;
    const s = secao();
    if (s) s.classList.toggle("fin--lendo", lendo);
  }
  function carregar() {
    if (lendo || !salvosCarregados) return;
    // Lista nova (abriu o painel ou clicou em atualizar): pode tentar de novo os que falharam
    if (orcamentosSalvos !== listaTentada) { listaTentada = orcamentosSalvos; tentou = ""; }
    const pendentes = orcamentosSalvos.filter(recibosPorLer);
    if (!pendentes.length) return;
    const assinatura = pendentes.map((o) => `${o.id}:${o.atualizado}`).join(",");
    if (assinatura === tentou) return; // já tentou estes e não deu (sem conexão?): espera o "Atualizar"
    tentou = assinatura;
    lendo = true;
    progresso = "";
    buscarRecibosQueFaltam(orcamentosSalvos, (feitos, total) => {
      progresso = `Lendo os recibos dos documentos (${feitos} de ${total})...`;
      mostrarEstado();
    }).finally(() => {
      lendo = false;
      progresso = "";
      if (window.atualizarPainel) window.atualizarPainel();
      mostrarEstado();
    });
  }

  window.painelAbas = window.painelAbas || {};
  window.painelAbas.financeiro = { titulo: "Financeiro", desenhar, resumo, parte, parteAtual: () => "resumo" };
})();
