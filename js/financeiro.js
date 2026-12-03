/* =========================================================
   EDD Cortinas — aba Financeiro do painel do gerador
   - Cartões: recebido no mês, a receber (hoje) e recebido no ano. Recibo no cartão de crédito conta
     o que entra no caixa (sem a taxa da máquina: taxaDoRecibo, no js/orcamento.js)
   - Listas: recibos do mês e pedidos com saldo a receber, com "Registrar entrada" (ou pagamento),
     que abre o pedido já no recibo
   - Só para o administrador: "Enviar ao EddFinança" (abre o eddfin.com.br com os recibos e o que falta receber)
   Os números saem dos recibos guardados em cada documento (no bloco do recibo do gerador: "Só guardar",
   ou "Baixar recibo" com "Guardar no documento" marcado). Quem lê os recibos é o js/orcamento.js
   (recibosDoDoc, extrasDoDoc, recibosPorLer, buscarRecibosQueFaltam); aqui só se desenha.
   O painel (js/painel.js) chama window.painelAbas.financeiro.desenhar(docs, { mes, dono, secao, carregado })
   quando a aba abre e quando os dados chegam, e resumo(docs, { mes, dono }) para o texto embaixo da saudação.
   docs já vem filtrado pelo "Feito por" e sem os documentos desativados.
   ========================================================= */
(() => {
  const EDDFIN = "https://eddfin.com.br";
  const DIAS_ENVIO = 90; // recibos que vão no "Enviar ao EddFinança" (os mais antigos ficam como estão lá)
  const MAX_LINHAS = 8;
  const APROVADOS = new Set(["Aprovado", "Em produção", "Pronto", "Instalado"]);
  const RE_ID = /^[A-Za-z0-9_-]{1,40}$/;
  const abertas = new Set(); // listas com "Mostrar todos" aberto
  let lendo = false;
  let listaTentada = null;
  let tentou = "";
  let progresso = "";
  let ultimo = null; // { docs, opcoes } do último desenho (para "Mostrar todos")

  const secao = (opcoes) => (opcoes && opcoes.secao) || document.querySelector('[data-painel-aba="financeiro"]');
  const mesValido = (mes) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(mes || "") ? mes : mesHoje());
  const ehAdm = () => { const b = document.querySelector("#abrir-acessos"); return !!b && !b.hidden; };
  const doisDigitos = (n) => String(n).padStart(2, "0");
  const mesHoje = () => hoje().slice(0, 7);
  // "Novembro" no ano de hoje; "Novembro de 2025" em outro ano
  const rotuloMes = (mes) => (mes.slice(0, 4) === mesHoje().slice(0, 4) ? nomeMes(mes).replace(/ de \d{4}$/, "") : nomeMes(mes));
  const mesMinusculo = (mes) => rotuloMes(mes).replace(/^./, (c) => c.toLowerCase());
  const dataDoc = (o) => o.data || String(o.atualizado || "").slice(0, 10);
  const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  function criar(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  /* ---------- Estrutura da aba (montada uma vez) ---------- */
  function montar(s) {
    if (s.querySelector(".fin")) return;
    const cartao = (classe, titulo, idValor, idSub, idPilula) => {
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
    };
    const kpis = criar("div", "kpis fin__kpis");
    kpis.append(
      cartao("fin__kpi--recebido", "Recebido", "fin-rec-valor", "fin-rec-qtd", "fin-rec-mes"),
      cartao("fin__kpi--areceber", "A receber", "fin-falta-valor", "fin-falta-qtd", "fin-falta-quando"),
      cartao("fin__kpi--ano", "Recebido no ano", "fin-ano-valor", "fin-ano-qtd", "fin-ano"),
    );
    const estado = criar("p", "dica fin__estado");
    estado.id = "fin-estado";
    estado.setAttribute("role", "status");
    estado.hidden = true;

    const lista = (id, titulo, idTitulo) => {
      const c = criar("section", "cartao fin__cartao");
      c.setAttribute("aria-labelledby", idTitulo);
      const topo = criar("div", "cartao__topo");
      const h2 = criar("h2", "", titulo);
      h2.id = idTitulo;
      topo.appendChild(h2);
      const ul = criar("ul", "docs fin__lista");
      ul.id = id;
      c.append(topo, ul);
      return c;
    };
    const recibos = lista("fin-recibos", "Recibos do mês", "fin-recibos-titulo");
    const falta = lista("fin-falta", "Falta receber", "fin-falta-titulo");
    const dica = criar("p", "dica fin__dica",
      `Os recebimentos entram aqui pelo recibo do pedido: "Só guardar", ou "Baixar recibo" com "Guardar no documento" marcado ` +
      `(a partir de ${dataBR(INICIO_RECIBOS)}). Para anotar a entrada de um pedido, toque em "Registrar entrada" em "Falta receber". ` +
      `"A receber" são os pedidos aprovados desde ${dataBR(INICIO_RECIBOS)} ` +
      `e os que já têm recibo, enquanto não forem pagos por completo. No cartão de crédito, o recebido já vem sem a taxa ` +
      `da máquina (o cliente paga o valor cheio).`);
    const caixa = criar("div", "fin");
    caixa.append(kpis, montarEnvio(), estado, recibos, falta, dica);
    s.appendChild(caixa);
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
    const botao = criar("button", "btn btn--primario fin__enviar", "Enviar ao EddFinança");
    botao.type = "button";
    botao.id = "fin-eddfin";
    botao.addEventListener("click", enviar);
    const msg = criar("p", "fin__envio-msg");
    msg.id = "fin-envio-msg";
    msg.setAttribute("role", "status");
    msg.hidden = true;
    c.append(texto, botao, msg);
    return c;
  }

  /* ---------- Números ---------- */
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

  /* ---------- Desenho ---------- */
  const qtd = (n, um, varios) => `QTD ${n} ${n === 1 ? um : varios}`;
  function por(id, texto) { const e = document.getElementById(id); if (e) e.textContent = texto; }

  function etiquetaDoc(o) {
    const e = criar("span", `salvos__tipo docs__tag${o.tipo === "Pedido" ? " salvos__tipo--pedido" : ""}`);
    e.textContent = RE_NUMERO.test(o.numero || "") ? o.numero : `${o.tipo || "Orçamento"} nº ${o.numero || "-"}`;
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
    const abrir = criar("button", "btn btn--linha docs__abrir", "Abrir");
    abrir.type = "button";
    abrir.setAttribute("aria-label", `Abrir ${o.tipo === "Pedido" ? "o pedido" : "o orçamento"} de ${o.cliente || "sem nome"}`);
    abrir.addEventListener("click", () => abrirSalvo(o.id, o.total));
    if (!acao) {
      li.append(etiquetaDoc(o), cliente, v, abrir);
      return li;
    }
    const registrar = criar("button", "btn btn--primario fin__registrar", acao.texto);
    registrar.type = "button";
    registrar.setAttribute("aria-label", `${acao.texto} de ${o.cliente || "sem nome"}`);
    registrar.addEventListener("click", () => abrirParaReceber(o.id, { entrada: acao.entrada }));
    const acoes = criar("div", "fin__acoes");
    acoes.append(registrar, abrir);
    li.classList.add("fin__com-acoes");
    li.append(etiquetaDoc(o), cliente, v, acoes);
    return li;
  }
  function vazio(texto) { return criar("li", "vazio", texto); }
  // Mostra as primeiras linhas e um botão para ver todas
  function preencher(ul, chave, itens, textoVazio) {
    if (!itens.length) return ul.replaceChildren(vazio(textoVazio));
    const aberta = abertas.has(chave);
    const partes = (aberta ? itens : itens.slice(0, MAX_LINHAS)).map((f) => f());
    if (itens.length > MAX_LINHAS) {
      const li = criar("li", "fin__mais");
      const b = criar("button", "link-botao", aberta ? "Mostrar menos" : `Mostrar todos (${itens.length})`);
      b.type = "button";
      b.addEventListener("click", () => {
        if (aberta) abertas.delete(chave); else abertas.add(chave);
        if (ultimo) desenhar(ultimo.docs, ultimo.opcoes);
      });
      li.appendChild(b);
      partes.push(li);
    }
    ul.replaceChildren(...partes);
  }

  function desenhar(docs, opcoes = {}) {
    const s = secao(opcoes);
    if (!s) return;
    montar(s);
    const mes = mesValido(opcoes.mes);
    ultimo = { docs, opcoes };
    document.getElementById("fin-envio").hidden = !ehAdm();
    document.getElementById("fin-eddfin").disabled = !salvosCarregados || lendo;
    por("fin-recibos-titulo", `Recibos de ${mesMinusculo(mes)}`);
    por("fin-rec-mes", rotuloMes(mes));
    por("fin-falta-quando", "Hoje");
    por("fin-ano", mes.slice(0, 4));
    const ulRec = document.getElementById("fin-recibos");
    const ulFalta = document.getElementById("fin-falta");
    if (!salvosCarregados) {
      ["fin-rec-valor", "fin-falta-valor", "fin-ano-valor"].forEach((id) => por(id, "-"));
      ulRec.replaceChildren(vazio("Carregando..."));
      ulFalta.replaceChildren(vazio("Carregando..."));
      return;
    }
    carregar();
    const n = numeros(docs, mes);
    por("fin-rec-valor", reais.format(n.somaMes));
    por("fin-rec-qtd", qtd(n.doMes.length, "recibo", "recibos") + (n.taxaMes ? ` · taxa do cartão ${reais.format(n.taxaMes)}` : ""));
    por("fin-falta-valor", reais.format(n.somaFalta));
    por("fin-falta-qtd", qtd(n.aReceber.length, "pedido", "pedidos"));
    por("fin-ano-valor", reais.format(n.somaAno));
    por("fin-ano-qtd", qtd(n.qtdAno, "recibo", "recibos") + (n.taxaAno ? ` · taxa do cartão ${reais.format(n.taxaAno)}` : ""));
    mostrarEstado();

    preencher(ulRec, "recibos", n.doMes.map(({ r, o }) => () => {
      const tx = taxaDoRecibo(r);
      const detalhe = [[NOME_PARTE[r.parte], dataBR(r.data), textoForma(r), r.numero].filter(Boolean).join(" · ")];
      if (tx.desconto) {
        detalhe.push(criar("span", "fin__taxa",
          `Cliente pagou ${reais.format(r.valor)} · taxa da máquina ${textoTaxa(tx.taxa)}: ${reais.format(tx.desconto)}`));
      }
      return linha(o, detalhe, reais.format(tx.liquido));
    }), lendo
      ? "Lendo os recibos..."
      : `Nenhum recibo guardado em ${mesMinusculo(mes)}.`);

    preencher(ulFalta, "falta", n.aReceber.map(({ o, lista, recebido, entrada, falta }) => () => {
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
    }), lendo ? "Lendo os recibos..." : "Nenhum pedido com saldo a receber.");
  }

  // Texto embaixo da saudação do painel quando a aba Financeiro está aberta
  function resumo(docs, opcoes = {}) {
    if (!salvosCarregados) return "";
    const mes = mesValido(opcoes.mes);
    carregar();
    if (lendo) return "Lendo os recibos dos documentos...";
    const n = numeros(docs, mes);
    const atual = mes === mesHoje();
    const falta = n.aReceber.length ? reais.format(n.somaFalta) : "";
    if (!n.doMes.length) return `Nenhum recibo guardado em ${mesMinusculo(mes)}${atual ? " ainda" : ""}.${falta ? ` A receber hoje: ${falta}.` : ""}`;
    if (atual) return `Em ${mesMinusculo(mes)}, até agora: ${reais.format(n.somaMes)} recebidos${falta ? ` e ${falta} a receber` : ""}.`;
    return `Em ${mesMinusculo(mes)}: ${reais.format(n.somaMes)} recebidos.${falta ? ` A receber hoje: ${falta}.` : ""}`;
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
    const janela = window.open(url, "_blank");
    if (!janela) {
      // Navegador bloqueou a aba nova: um link que a pessoa toca sempre abre
      const a = criar("a", "", "Abrir o EddFinança");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener";
      return avisoEnvio(["O navegador não deixou abrir outra aba. ", a, " e confira lá."], true);
    }
    try { janela.opener = null; } catch (e) {}
    avisoEnvio(`O EddFinança abriu em outra aba com ${conta(recibos, "recibo", "recibos")} e ` +
      `${conta(aReceber, "valor a receber", "valores a receber")}. Confira lá e toque em Importar.`);
  }

  /* ---------- Leitura dos recibos (só dos documentos que mudaram) ---------- */
  function mostrarEstado() {
    const e = document.getElementById("fin-estado");
    if (!e) return;
    e.textContent = lendo ? progresso || "Lendo os recibos dos documentos..." : "";
    e.hidden = !lendo;
    const botao = document.getElementById("fin-eddfin");
    if (botao) botao.disabled = !salvosCarregados || lendo;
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
  window.painelAbas.financeiro = { titulo: "Financeiro", desenhar, resumo };
})();
