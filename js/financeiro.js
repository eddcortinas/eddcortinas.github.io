/* =========================================================
   EDD Cortinas — aba Financeiro do painel do gerador
   Partes (menu "Financeiro" do lado e a fileira de botões em cima da aba):
   - Resumo: recebido no mês, a receber e recebido no ano (todos). Para o administrador, também pago no
     mês, saldo do mês, a pagar, as contas vencidas e dos próximos 7 dias e o "Enviar ao EddFinança".
   - Contas a receber: pedidos com saldo ("Registrar entrada"/"Registrar pagamento" abre o pedido já no
     recibo), outras contas a receber (administrador) e o que foi recebido no mês.
   - Contas a pagar, Importar OFX e Relatório: só o administrador.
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
  const MAX_LINHAS = 8;
  const MAX_RESUMO = 5;
  const APROVADOS = new Set(["Aprovado", "Em produção", "Pronto", "Instalado"]);
  const RE_ID = /^[A-Za-z0-9_-]{1,40}$/;
  const PARTES = [
    { id: "resumo", nome: "Resumo" },
    { id: "receber", nome: "Contas a receber" },
    { id: "pagar", nome: "Contas a pagar", adm: true },
    { id: "ofx", nome: "Importar OFX", adm: true },
    { id: "relatorio", nome: "Relatório", adm: true },
  ];
  const CHAVE_PARTE = "edd-orcamento-fin-parte";
  const abertas = new Set(); // listas com "Mostrar todos" aberto
  let lendo = false;
  let listaTentada = null;
  let tentou = "";
  let progresso = "";
  let ultimo = null; // { docs, opcoes } do último desenho
  let parteAtual = "resumo";
  try { parteAtual = sessionStorage.getItem(CHAVE_PARTE) || "resumo"; } catch (e) {}
  let extrato = null; // importação do OFX em andamento: { ofx, ex, mudancas: Map(ofxId -> { marcado, categoria }) }

  const D = () => window.finDados;
  const secao = (opcoes) => (opcoes && opcoes.secao) || document.querySelector('[data-painel-aba="financeiro"]');
  const mesValido = (mes) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(mes || "") ? mes : mesHoje());
  const ehAdm = () => { const b = document.querySelector("#abrir-acessos"); return !!b && !b.hidden; };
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
  const qtd = (n, um, varios) => `QTD ${n} ${n === 1 ? um : varios}`;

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
  function cartaoKpi(classe, titulo, idValor, idSub, idPilula) {
    const a = criar("article", `kpi fin__kpi ${classe}`);
    const topo = criar("div", "kpi__topo");
    topo.append(criar("h2", "", titulo));
    const pilula = criar("span", "kpi__mes");
    pilula.id = idPilula;
    topo.appendChild(pilula);
    const valor = criar("strong", "kpi__valor", "-");
    valor.id = idValor;
    const sub = criar("span", "kpi__sub", "QTD -");
    sub.id = idSub;
    a.append(topo, valor, sub);
    return a;
  }
  // Cartão com título, um link à direita (opcional) e a lista
  function cartaoLista(idLista, titulo, idTitulo, link) {
    const c = criar("section", "cartao fin__cartao");
    c.setAttribute("aria-labelledby", idTitulo);
    const topo = criar("div", "cartao__topo");
    const h2 = criar("h2", "", titulo);
    h2.id = idTitulo;
    topo.appendChild(h2);
    if (link) topo.appendChild(botao(link.texto, "link-botao", () => irParaParte(link.parte, true)));
    const ul = criar("ul", "docs fin__lista");
    ul.id = idLista;
    c.append(topo, ul);
    return c;
  }
  // Título da parte, explicação e o botão de nova conta
  function barra(titulo, texto, acao) {
    const b = criar("div", "fin__barra");
    const t = criar("div", "fin__barra-texto");
    t.append(criar("h2", "", titulo), criar("p", "dica", texto));
    b.appendChild(t);
    if (acao) {
      const n = botao("", "btn btn--primario fin__nova", acao.fazer);
      n.id = acao.id;
      n.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-mais"/></svg>';
      n.appendChild(criar("span", "", acao.texto));
      b.appendChild(n);
    }
    return b;
  }

  function montar(s) {
    if (s.querySelector(".fin")) return;
    const nav = criar("nav", "fin-nav");
    nav.setAttribute("aria-label", "Partes do Financeiro");
    PARTES.forEach((p) => {
      const b = botao(p.nome, "fin-nav__item", () => irParaParte(p.id));
      b.dataset.parte = p.id;
      if (p.adm) b.dataset.soAdm = "";
      nav.appendChild(b);
    });
    const estado = criar("p", "dica fin__estado");
    estado.id = "fin-estado";
    estado.setAttribute("role", "status");
    estado.hidden = true;
    const aviso = criar("p", "fin__aviso");
    aviso.id = "fin-aviso";
    aviso.setAttribute("role", "status");
    aviso.hidden = true;
    // Servidor ainda sem as contas (rota /financeiro): aviso no lugar das partes que dependem delas
    const semServidor = criar("section", "cartao fin__sem-servidor");
    semServidor.id = "fin-sem-servidor";
    semServidor.hidden = true;
    semServidor.append(criar("h2", "", "Contas a pagar ainda não estão ligadas"),
      criar("p", "dica", "O servidor do gerador ainda não guarda as contas a pagar e a receber. Assim que a atualização do servidor for publicada, elas aparecem aqui."));

    const caixa = criar("div", "fin");
    caixa.append(nav, estado, aviso, semServidor, montarResumo(), montarReceber(), montarPagar(), montarOfx(), montarRelatorio());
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

  function montarResumo() {
    const d = parteDiv("resumo");
    const kpis = criar("div", "kpis fin__kpis");
    kpis.append(
      cartaoKpi("fin__kpi--recebido", "Recebido", "fin-rec-valor", "fin-rec-qtd", "fin-rec-mes"),
      cartaoKpi("fin__kpi--areceber", "A receber", "fin-falta-valor", "fin-falta-qtd", "fin-falta-quando"),
      cartaoKpi("fin__kpi--ano", "Recebido no ano", "fin-ano-valor", "fin-ano-qtd", "fin-ano"),
    );
    const adm = criar("div", "kpis fin__kpis fin__kpis--adm");
    adm.id = "fin-kpis-adm";
    adm.hidden = true;
    adm.append(
      cartaoKpi("fin__kpi--pago", "Pago", "fin-pago-valor", "fin-pago-qtd", "fin-pago-mes"),
      cartaoKpi("fin__kpi--saldo", "Saldo", "fin-saldo-valor", "fin-saldo-sub", "fin-saldo-mes"),
      cartaoKpi("fin__kpi--apagar", "A pagar", "fin-apagar-valor", "fin-apagar-qtd", "fin-apagar-quando"),
    );
    const vencendo = cartaoLista("fin-vencendo", "Contas a pagar: vencidas e dos próximos 7 dias", "fin-vencendo-titulo", { texto: "Ver todas", parte: "pagar" });
    vencendo.id = "fin-cartao-vencendo";
    vencendo.hidden = true;
    const falta = cartaoLista("fin-falta", "Falta receber", "fin-falta-titulo", { texto: "Ver todas", parte: "receber" });
    const dica = criar("p", "dica fin__dica",
      `Os recebimentos dos pedidos entram aqui pelo recibo: "Só guardar", ou "Baixar recibo" com "Guardar no documento" marcado ` +
      `(a partir de ${dataBR(INICIO_RECIBOS)}). "A receber" são os pedidos aprovados desde ${dataBR(INICIO_RECIBOS)} ` +
      `e os que já têm recibo, enquanto não forem pagos por completo. No cartão de crédito, o recebido já vem sem a taxa ` +
      `da máquina (o cliente paga o valor cheio).`);
    d.append(kpis, adm, montarEnvio(), vencendo, falta, dica);
    return d;
  }
  function montarReceber() {
    const d = parteDiv("receber");
    const b = barra("Contas a receber", "Os pedidos com saldo vêm do gerador. Outras entradas (um serviço avulso, um reembolso) entram em \"Nova conta a receber\".",
      { id: "fin-nova-receber", texto: "Nova conta a receber", fazer: () => abrirConta({ tipo: "receber" }) });
    const pedidos = cartaoLista("fin-falta-todos", "Pedidos com saldo", "fin-pedidos-titulo");
    const avulsas = cartaoLista("fin-receber-abertas", "Outras contas a receber", "fin-avulsas-titulo");
    avulsas.id = "fin-cartao-avulsas";
    const recebidos = cartaoLista("fin-recibos", "Recebidos no mês", "fin-recibos-titulo");
    d.append(b, pedidos, avulsas, recebidos);
    return d;
  }
  function montarPagar() {
    const d = parteDiv("pagar");
    const b = barra("Contas a pagar", "Aluguel, fornecedores, luz, impostos... Toque em \"Paguei\" quando pagar. O extrato do banco (OFX) também dá baixa nelas.",
      { id: "fin-nova-pagar", texto: "Nova conta a pagar", fazer: () => abrirConta({ tipo: "pagar" }) });
    const kpis = criar("div", "kpis fin__kpis");
    kpis.append(
      cartaoKpi("fin__kpi--vencidas", "Vencidas", "fin-pg-vencidas-valor", "fin-pg-vencidas-qtd", "fin-pg-vencidas-quando"),
      cartaoKpi("fin__kpi--semana", "Próximos 7 dias", "fin-pg-semana-valor", "fin-pg-semana-qtd", "fin-pg-semana-quando"),
      cartaoKpi("fin__kpi--pago", "Pago", "fin-pg-pagas-valor", "fin-pg-pagas-qtd", "fin-pg-pagas-mes"),
    );
    const vencidas = cartaoLista("fin-pagar-vencidas", "Vencidas", "fin-pagar-vencidas-titulo");
    vencidas.id = "fin-cartao-vencidas";
    const abertas2 = cartaoLista("fin-pagar-abertas", "A vencer", "fin-pagar-abertas-titulo");
    const pagas = cartaoLista("fin-pagar-pagas", "Pagas no mês", "fin-pagar-pagas-titulo");
    d.append(b, kpis, vencidas, abertas2, pagas);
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
    d.append(inicio, conferir);
    return d;
  }
  function montarRelatorio() {
    const d = parteDiv("relatorio");
    const caixa = criar("div", "fin-rel");
    caixa.id = "fin-relatorio";
    d.appendChild(caixa);
    return d;
  }

  // Só para o administrador: leva os recibos e o que falta receber para o EddFinança
  function montarEnvio() {
    const c = criar("section", "cartao fin__envio");
    c.id = "fin-envio";
    c.setAttribute("aria-labelledby", "fin-envio-titulo");
    c.hidden = true;
    const texto = criar("div", "fin__envio-texto");
    const h2 = criar("h2", "", "EddFinança");
    h2.id = "fin-envio-titulo";
    texto.append(h2, criar("p", "dica",
      `Leva os recibos dos últimos ${DIAS_ENVIO} dias e o que falta receber de cada pedido. Lá, confira e toque em Importar.`));
    const b = criar("button", "btn btn--primario fin__enviar", "Enviar ao EddFinança");
    b.type = "button";
    b.id = "fin-eddfin";
    b.addEventListener("click", enviar);
    const msg = criar("p", "fin__envio-msg");
    msg.id = "fin-envio-msg";
    msg.setAttribute("role", "status");
    msg.hidden = true;
    c.append(texto, b, msg);
    return c;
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
  function etiquetaDoc(o) {
    const e = criar("span", `salvos__tipo docs__tag${o.tipo === "Pedido" ? " salvos__tipo--pedido" : ""}`);
    e.textContent = rotuloDoc(o);
    return e;
  }
  // acao (lista "Falta receber"): { texto, entrada } -> botão que abre o pedido já no recibo, ao lado do "Abrir"
  function linha(o, detalhe, valor, classeValor, acao) {
    const li = document.createElement("li");
    const cliente = criar("span", "docs__cliente", o.cliente || "sem nome");
    const info = criar("small");
    info.append(...detalhe);
    cliente.appendChild(info);
    const v = criar("span", `docs__valor${classeValor ? ` ${classeValor}` : ""}`, valor);
    const abrir = botao("Abrir", "btn btn--linha docs__abrir", () => abrirSalvo(o.id, o.total),
      `Abrir ${o.tipo === "Pedido" ? "o pedido" : "o orçamento"} de ${o.cliente || "sem nome"}`);
    if (!acao) {
      li.append(etiquetaDoc(o), cliente, v, abrir);
      return li;
    }
    const registrar = botao(acao.texto, "btn btn--primario fin__registrar", () => abrirParaReceber(o.id, { entrada: acao.entrada }),
      `${acao.texto} de ${o.cliente || "sem nome"}`);
    const acoes = criar("div", "fin__acoes");
    acoes.append(registrar, abrir);
    li.classList.add("fin__com-acoes");
    li.append(etiquetaDoc(o), cliente, v, acoes);
    return li;
  }
  function linhaRecibo({ r, o }) {
    const tx = taxaDoRecibo(r);
    const detalhe = [[NOME_PARTE[r.parte], dataBR(r.data), textoForma(r), r.numero].filter(Boolean).join(" · ")];
    if (tx.desconto) {
      detalhe.push(criar("span", "fin__taxa",
        `Cliente pagou ${reais.format(r.valor)} · taxa da máquina ${textoTaxa(tx.taxa)}: ${reais.format(tx.desconto)}`));
    }
    return linha(o, detalhe, reais.format(tx.liquido));
  }
  function linhaFalta({ o, lista, recebido, entrada, falta }) {
    const status = criar("span", "status-tag", !o.status || o.status === "Orçamento" ? "Em aberto" : o.status);
    const classe = { "Aprovado": "aprovado", "Em produção": "producao", "Pronto": "pronto", "Instalado": "instalado" }[o.status];
    if (classe) status.classList.add(`status-tag--${classe}`);
    // "Entrada de R$ 500,00 em 28/11 · falta", "Recebido R$ 1.500,00 de R$ 2.000,00 · falta" ou "Nenhuma entrada ainda · falta"
    const quanto = !recebido ? "Nenhuma entrada ainda · falta "
      : entrada >= recebido
        ? `Entrada de ${reais.format(entrada)}${lista.length === 1 ? ` em ${dataBR(lista[0].data).slice(0, 5)}` : ""} · falta `
        : `Recebido ${reais.format(recebido)} de ${reais.format(o.total || 0)} · falta `;
    const acao = recebido ? { texto: "Registrar pagamento", entrada: false } : { texto: "Registrar entrada", entrada: true };
    return linha(o, [quanto, criar("strong", "", reais.format(falta)), " ", status], reais.format(falta), "fin__falta", acao);
  }
  // Conta avulsa: situação (vence, venceu, paga), descrição, valor e Paguei/Recebi, Desfazer e Editar
  function linhaConta(c) {
    const h = hoje();
    const sit = D().situacao(c, h);
    const li = criar("li", "fin__com-acoes fin-conta");
    li.dataset.conta = c.id;
    const tag = criar("span", "status-tag docs__tag fin-conta__tag");
    if (sit === "paga") { tag.classList.add("status-tag--aprovado"); tag.textContent = `${c.tipo === "pagar" ? "Pago" : "Recebido"} ${dataCurta(c.pagoEm)}`; }
    else if (sit === "vencida") { tag.classList.add("status-tag--perdido"); tag.textContent = `Venceu ${dataCurta(c.venc)}`; }
    else if (sit === "hoje") { tag.classList.add("status-tag--pronto"); tag.textContent = "Vence hoje"; }
    else tag.textContent = `Vence ${dataCurta(c.venc)}`;
    const desc = criar("span", "docs__cliente", c.descricao);
    const info = [c.categoria];
    if (sit === "vencida") { const d = D().dias(c.venc, h); info.push(d === 1 ? "venceu ontem" : `venceu há ${d} dias`); }
    if (c.pago && c.forma) info.push(c.forma);
    if (c.ofxId) info.push(c.banco ? `extrato ${c.banco}` : "extrato do banco");
    if (c.obs) info.push(c.obs);
    desc.appendChild(criar("small", "", info.filter(Boolean).join(" · ")));
    const valor = criar("span", `docs__valor${sit === "vencida" ? " fin__vencida" : ""}`, reais.format(c.valor));
    const acoes = criar("div", "fin__acoes");
    const nome = c.descricao;
    if (!c.pago) {
      const t = c.tipo === "pagar" ? "Paguei" : "Recebi";
      acoes.appendChild(botao(t, "btn btn--primario fin__pagar", () => abrirPagamento(c), `${t}: ${nome}`));
    } else if (c.origem !== "ofx") {
      acoes.appendChild(botao("Desfazer", "btn btn--linha", () => desfazer(c), `Desfazer o ${c.tipo === "pagar" ? "pagamento" : "recebimento"} de ${nome}`));
    }
    acoes.appendChild(botao("Editar", "btn btn--linha", () => abrirConta({ conta: c }), `Editar ${nome}`));
    li.append(tag, desc, valor, acoes);
    return li;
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
    s.querySelectorAll(".fin-nav__item").forEach((b) => {
      b.hidden = b.hasAttribute("data-so-adm") && !adm;
      if (b.dataset.parte === atual) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    s.querySelectorAll(".fin__parte").forEach((d) => { d.hidden = d.dataset.parte !== atual; });
    document.getElementById("fin-envio").hidden = !adm;
    document.getElementById("fin-eddfin").disabled = !salvosCarregados || lendo;
    // Contas avulsas: o administrador carrega na primeira vez (e no "Atualizar")
    const est = D().estado;
    if (adm && !est.carregado && !est.carregando && !est.erro) D().carregarContas().then(redesenhar);
    const precisaContas = ["pagar", "ofx", "relatorio"].includes(atual);
    document.getElementById("fin-sem-servidor").hidden = !(adm && est.semServidor && precisaContas);
    s.querySelectorAll('.fin__parte[data-parte="pagar"], .fin__parte[data-parte="ofx"], .fin__parte[data-parte="relatorio"]')
      .forEach((d) => { if (est.semServidor) d.hidden = true; });

    if (!salvosCarregados) {
      ["fin-rec-valor", "fin-falta-valor", "fin-ano-valor"].forEach((id) => por(id, "-"));
      ["fin-falta", "fin-falta-todos", "fin-recibos"].forEach((id) => { const ul = document.getElementById(id); if (ul) ul.replaceChildren(vazio("Carregando...")); });
      return;
    }
    carregar();
    mostrarEstado();
    const n = numeros(docs, mes);
    const k = numerosContas(mes);
    const contasProntas = !adm || (est.carregado && !est.semServidor);
    desenharResumo(n, k, mes, adm, contasProntas);
    if (atual === "receber") desenharReceber(n, k, mes, adm, contasProntas);
    if (atual === "pagar") desenharPagar(k, mes, contasProntas);
    if (atual === "ofx") desenharOfx();
    if (atual === "relatorio" && window.finRelatorio) {
      window.finRelatorio.desenhar(document.getElementById("fin-relatorio"), {
        mes, rotulo: nomeMes(mes), pronto: contasProntas, movimentos: movimentos(n, k, mes), erro: est.erro,
      });
    }
  }

  function desenharResumo(n, k, mes, adm, contasProntas) {
    por("fin-rec-mes", rotuloMes(mes));
    por("fin-falta-quando", "Hoje");
    por("fin-ano", mes.slice(0, 4));
    const outras = adm ? k.somaRecebidasMes : 0;
    por("fin-rec-valor", reais.format(centavos(n.somaMes + outras)));
    por("fin-rec-qtd", qtd(n.doMes.length, "recibo", "recibos") + (n.taxaMes ? ` · taxa do cartão ${reais.format(n.taxaMes)}` : "")
      + (k.recebidasMes.length ? ` · ${conta(k.recebidasMes.length, "outra entrada", "outras entradas")}` : ""));
    por("fin-falta-valor", reais.format(centavos(n.somaFalta + k.somaAbertasReceber)));
    por("fin-falta-qtd", qtd(n.aReceber.length, "pedido", "pedidos")
      + (k.abertasReceber.length ? ` · ${conta(k.abertasReceber.length, "outra conta", "outras contas")}` : ""));
    por("fin-ano-valor", reais.format(n.somaAno));
    por("fin-ano-qtd", qtd(n.qtdAno, "recibo", "recibos") + (n.taxaAno ? ` · taxa do cartão ${reais.format(n.taxaAno)}` : ""));

    const kAdm = document.getElementById("fin-kpis-adm");
    kAdm.hidden = !adm;
    document.getElementById("fin-cartao-vencendo").hidden = !adm;
    if (adm) {
      por("fin-pago-mes", rotuloMes(mes));
      por("fin-saldo-mes", rotuloMes(mes));
      por("fin-apagar-quando", "Hoje");
      if (!contasProntas) {
        ["fin-pago-valor", "fin-saldo-valor", "fin-apagar-valor"].forEach((id) => por(id, "-"));
        por("fin-pago-qtd", D().estado.erro || (D().estado.semServidor ? "Contas ainda não ligadas" : "Carregando..."));
        por("fin-saldo-sub", "");
        por("fin-apagar-qtd", "");
        document.getElementById("fin-vencendo").replaceChildren(vazio(D().estado.erro
          || (D().estado.semServidor ? "As contas a pagar aparecem aqui quando o servidor for atualizado." : "Carregando as contas...")));
      } else {
        const entrou = centavos(n.somaMes + k.somaRecebidasMes);
        const saldo = centavos(entrou - k.somaPagasMes);
        por("fin-pago-valor", reais.format(k.somaPagasMes));
        por("fin-pago-qtd", qtd(k.pagasMes.length, "conta paga", "contas pagas"));
        const vSaldo = document.getElementById("fin-saldo-valor");
        vSaldo.textContent = reais.format(saldo);
        vSaldo.classList.toggle("fin__negativo", saldo < 0);
        por("fin-saldo-sub", `Entrou ${reais.format(entrou)} · saiu ${reais.format(k.somaPagasMes)}`);
        por("fin-apagar-valor", reais.format(k.somaAbertasPagar));
        por("fin-apagar-qtd", qtd(k.abertasPagar.length, "conta", "contas") + (k.vencidas.length ? ` · ${conta(k.vencidas.length, "vencida", "vencidas")}` : ""));
        const vencendo = [...k.vencidas, ...k.semana];
        preencher(document.getElementById("fin-vencendo"), "vencendo", vencendo.map((c) => () => linhaConta(c)),
          k.abertasPagar.length ? "Nenhuma conta vencida nem para os próximos 7 dias." : "Nenhuma conta a pagar em aberto.", MAX_RESUMO);
      }
    }
    preencher(document.getElementById("fin-falta"), "falta", n.aReceber.map((x) => () => linhaFalta(x)),
      lendo ? "Lendo os recibos..." : "Nenhum pedido com saldo a receber.", MAX_RESUMO);
  }

  function desenharReceber(n, k, mes, adm, contasProntas) {
    document.getElementById("fin-nova-receber").hidden = !adm;
    document.getElementById("fin-nova-receber").disabled = !contasProntas;
    por("fin-pedidos-titulo", `Pedidos com saldo${n.aReceber.length ? ` · ${reais.format(n.somaFalta)}` : ""}`);
    preencher(document.getElementById("fin-falta-todos"), "falta-todos", n.aReceber.map((x) => () => linhaFalta(x)),
      lendo ? "Lendo os recibos..." : "Nenhum pedido com saldo a receber.");
    const cAvulsas = document.getElementById("fin-cartao-avulsas");
    cAvulsas.hidden = !adm;
    if (adm) {
      por("fin-avulsas-titulo", `Outras contas a receber${k.abertasReceber.length ? ` · ${reais.format(k.somaAbertasReceber)}` : ""}`);
      preencher(document.getElementById("fin-receber-abertas"), "receber-abertas", k.abertasReceber.map((c) => () => linhaConta(c)),
        !contasProntas ? (D().estado.erro || "Carregando as contas...") : "Nenhuma outra conta a receber.");
    }
    // Recebidos no mês: recibos dos pedidos e as outras entradas, do mais novo ao mais antigo
    const itens = [
      ...n.doMes.map((x) => ({ data: x.r.data, f: () => linhaRecibo(x) })),
      ...k.recebidasMes.map((c) => ({ data: c.pagoEm, f: () => linhaConta(c) })),
    ].sort((a, b) => b.data.localeCompare(a.data));
    const total = centavos(n.somaMes + k.somaRecebidasMes);
    por("fin-recibos-titulo", `Recebidos em ${mesMinusculo(mes)}${itens.length ? ` · ${reais.format(total)}` : ""}`);
    preencher(document.getElementById("fin-recibos"), "recibos", itens.map((x) => x.f),
      lendo ? "Lendo os recibos..." : `Nada recebido em ${mesMinusculo(mes)}.`);
  }

  function desenharPagar(k, mes, contasProntas) {
    document.getElementById("fin-nova-pagar").disabled = !contasProntas;
    por("fin-pg-vencidas-quando", "Hoje");
    por("fin-pg-semana-quando", `Até ${ddmm(somarDias(hoje(), 7))}`);
    por("fin-pg-pagas-mes", rotuloMes(mes));
    const carregando = !contasProntas ? (D().estado.erro || "Carregando as contas...") : "";
    if (carregando) {
      ["fin-pg-vencidas-valor", "fin-pg-semana-valor", "fin-pg-pagas-valor"].forEach((id) => por(id, "-"));
      ["fin-pg-vencidas-qtd", "fin-pg-semana-qtd", "fin-pg-pagas-qtd"].forEach((id) => por(id, ""));
      ["fin-pagar-vencidas", "fin-pagar-abertas", "fin-pagar-pagas"].forEach((id) => document.getElementById(id).replaceChildren(vazio(carregando)));
      return;
    }
    por("fin-pg-vencidas-valor", reais.format(k.somaVencidas));
    por("fin-pg-vencidas-qtd", qtd(k.vencidas.length, "conta", "contas"));
    document.querySelector(".fin__kpi--vencidas").classList.toggle("fin__kpi--alerta", k.vencidas.length > 0);
    por("fin-pg-semana-valor", reais.format(k.somaSemana));
    por("fin-pg-semana-qtd", qtd(k.semana.length, "conta", "contas"));
    por("fin-pg-pagas-valor", reais.format(k.somaPagasMes));
    por("fin-pg-pagas-qtd", qtd(k.pagasMes.length, "conta paga", "contas pagas"));
    document.getElementById("fin-cartao-vencidas").hidden = !k.vencidas.length;
    por("fin-pagar-vencidas-titulo", `Vencidas · ${reais.format(k.somaVencidas)}`);
    preencher(document.getElementById("fin-pagar-vencidas"), "pagar-vencidas", k.vencidas.map((c) => () => linhaConta(c)), "Nenhuma conta vencida.");
    const aVencer = k.abertasPagar.filter((c) => c.venc >= hoje());
    por("fin-pagar-abertas-titulo", `A vencer${aVencer.length ? ` · ${reais.format(soma(aVencer, (c) => c.valor))}` : ""}`);
    preencher(document.getElementById("fin-pagar-abertas"), "pagar-abertas", aVencer.map((c) => () => linhaConta(c)),
      "Nenhuma conta a vencer. Toque em \"Nova conta a pagar\" para lançar o aluguel, um fornecedor, a luz...");
    por("fin-pagar-pagas-titulo", `Pagas em ${mesMinusculo(mes)}${k.pagasMes.length ? ` · ${reais.format(k.somaPagasMes)}` : ""}`);
    preencher(document.getElementById("fin-pagar-pagas"), "pagar-pagas", k.pagasMes.map((c) => () => linhaConta(c)),
      `Nenhuma conta paga em ${mesMinusculo(mes)}.`);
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
  function mostrarAviso(texto) {
    const e = document.getElementById("fin-aviso");
    if (!e) return;
    e.textContent = texto;
    e.hidden = !texto;
  }
  async function salvarEFechar(j, erroEl, mudancas, textoOk) {
    const botoes = j.querySelectorAll("button");
    botoes.forEach((b) => { b.disabled = true; });
    const r = await D().salvarContas(mudancas);
    botoes.forEach((b) => { b.disabled = false; });
    if (!r.ok) { erroEl.textContent = r.erro; erroEl.hidden = false; return false; }
    j.close();
    mostrarAviso(textoOk);
    redesenhar();
    return true;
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
      campo("Descrição", descricao), linha1, linha2, marcar, linhaPago, campo("Observação (opcional)", obs), erro, botoes);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      erro.hidden = true;
      const v = lerNumero(valor.value);
      const falha = !descricao.value.trim() ? "Escreva a descrição da conta."
        : !(v > 0) ? "Escreva o valor da conta."
          : !/^\d{4}-\d{2}-\d{2}$/.test(venc.value) ? `Escolha a data ${pagar ? "do vencimento" : "prevista"}.`
            : pago.checked && !/^\d{4}-\d{2}-\d{2}$/.test(pagoEm.value) ? `Escolha a data em que foi ${pagar ? "paga" : "recebida"}.` : "";
      if (falha) { erro.textContent = falha; erro.hidden = false; return; }
      const base = {
        tipo, descricao: descricao.value.trim(), categoria: categoria.value, valor: v, obs: obs.value.trim(),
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
    f.append(topoJanela(`${pagar ? "Paguei" : "Recebi"}: ${c.descricao}`, j),
      criar("p", "dica", `${c.categoria} · ${c.venc < hoje() ? "venceu" : "vence"} em ${dataBR(c.venc)} · ${reais.format(c.valor)}`),
      linha1, campo("Forma de pagamento", forma), erro, botoes);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = lerNumero(valor.value);
      if (!(v > 0)) { erro.textContent = "Escreva o valor."; erro.hidden = false; return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data.value)) { erro.textContent = "Escolha a data."; erro.hidden = false; return; }
      await salvarEFechar(j, erro, { salvar: [{ ...c, valor: v, pago: true, pagoEm: data.value, forma: forma.value }] },
        `${pagar ? "Pagamento" : "Recebimento"} de ${reais.format(v)} anotado: ${c.descricao}.`);
    });
    j.replaceChildren(f);
    if (!j.open) j.showModal();
    valor.focus();
    valor.select();
  }
  async function desfazer(c) {
    const r = await D().salvarContas({ salvar: [{ ...c, pago: false, pagoEm: "", ofxId: "", banco: c.origem === "ofx" ? c.banco : "" }] });
    mostrarAviso(r.ok ? `"${c.descricao}" voltou para ${c.tipo === "pagar" ? "as contas a pagar" : "as contas a receber"}.` : r.erro);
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
    if (ex.linhas.length) topo.appendChild(criar("p", "dica", "Confira e desmarque o que não quiser. A categoria dá para trocar aqui ou depois, em Contas a pagar."));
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
    msgOfx(`Extrato importado: ${partes.join(" e ")}. Veja em Contas a pagar e no Relatório.`);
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
  window.painelAbas.financeiro = { titulo: "Financeiro", desenhar, resumo, parte, parteAtual: qualParte };
})();
