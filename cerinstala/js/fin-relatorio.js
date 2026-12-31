/* =========================================================
   C&R Serviços em Cortinas — Relatório do mês, no Financeiro do painel (só o administrador)
   Tudo o que entrou e saiu no mês escolhido, por categoria, com os lançamentos um por um e as contas do mês
   que ainda estão em aberto. Baixa em PDF (jsPDF + autotable, os mesmos do orçamento) e em planilha (CSV
   que o Excel e o Google Planilhas abrem).
   Quem junta os números é o js/financeiro.js (recibos dos pedidos, já sem a taxa do cartão, e as contas
   pagas e recebidas). Ele chama window.finRelatorio.desenhar(caixa, { mes, rotulo, pronto, movimentos, erro }),
   com movimentos = { entradas, saidas, abertas, taxaCartao }; cada entrada/saída: { data, categoria, valor,
   forma, descricao }; cada aberta: { data (vencimento), categoria, valor, descricao, tipo, vencida }.
   ========================================================= */
(() => {
  const MAX_LANCAMENTOS = 12;
  const VENDAS = "Vendas (recibos dos pedidos)";
  let ultimo = null; // { mes, rotulo, movimentos } do último desenho (para os botões de baixar)
  let todos = false; // "Mostrar todos" dos lançamentos

  const cents = (v) => Math.round((Number(v) || 0) * 100);
  const somar = (lista) => lista.reduce((t, x) => t + cents(x.valor), 0) / 100;
  const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const pct = (parte, total) => (total > 0 ? Math.round((parte / total) * 1000) / 10 : 0);
  const textoPct = (p) => `${p.toFixed(1).replace(".", ",")}%`;
  function criar(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }
  function botao(texto, classe, acao) {
    const b = criar("button", classe, texto);
    b.type = "button";
    b.addEventListener("click", acao);
    return b;
  }

  // Lançamentos agrupados por categoria, do maior para o menor
  function porCategoria(lista) {
    const mapa = new Map();
    lista.forEach((m) => {
      const g = mapa.get(m.categoria) || { categoria: m.categoria, qtd: 0, centavos: 0, taxa: 0 };
      g.qtd++;
      g.centavos += cents(m.valor);
      g.taxa += cents(m.taxa);
      mapa.set(m.categoria, g);
    });
    return [...mapa.values()].map((g) => ({ ...g, valor: g.centavos / 100, taxa: g.taxa / 100 }))
      .sort((a, b) => b.centavos - a.centavos || a.categoria.localeCompare(b.categoria));
  }
  function contas(mov) {
    const entradas = somar(mov.entradas), saidas = somar(mov.saidas);
    return { entradas, saidas, resultado: Math.round((entradas - saidas) * 100) / 100 };
  }
  // Todos os lançamentos do mês, do primeiro dia ao último
  function lancamentos(mov) {
    return [
      ...mov.entradas.map((m) => ({ ...m, entrada: true })),
      ...mov.saidas.map((m) => ({ ...m, entrada: false })),
    ].sort((a, b) => a.data.localeCompare(b.data) || Number(b.entrada) - Number(a.entrada) || a.descricao.localeCompare(b.descricao));
  }

  /* ---------- Na tela ---------- */
  function kpi(classe, titulo, valor, sub, pilula) {
    const a = criar("article", `kpi fin__kpi ${classe}`);
    const topo = criar("div", "kpi__topo");
    topo.append(criar("h2", "", titulo));
    if (pilula) topo.appendChild(criar("span", "kpi__mes", pilula));
    a.append(topo, criar("strong", "kpi__valor", valor), criar("span", "kpi__sub", sub));
    return a;
  }
  function cartao(titulo, classe) {
    const c = criar("section", `cartao fin__cartao ${classe || ""}`.trim());
    const topo = criar("div", "cartao__topo");
    topo.appendChild(criar("h2", "", titulo));
    c.appendChild(topo);
    return c;
  }
  function listaCategorias(grupos, total, lado, taxaCartao) {
    const ul = criar("ul", `fin-rel__cats fin-rel__cats--${lado}`);
    if (!grupos.length) {
      ul.appendChild(criar("li", "vazio", lado === "entrada" ? "Nada entrou neste mês." : "Nenhuma conta paga neste mês."));
      return ul;
    }
    grupos.forEach((g) => {
      const li = criar("li");
      const p = pct(g.valor, total);
      const barra = criar("span", "fin-rel__barra");
      const cheio = criar("i");
      cheio.style.width = `${Math.max(p, 1.5)}%`;
      barra.appendChild(cheio);
      const info = [plural(g.qtd, lado === "entrada" && g.categoria === VENDAS ? "recibo" : "lançamento",
        lado === "entrada" && g.categoria === VENDAS ? "recibos" : "lançamentos"), textoPct(p)];
      if (g.categoria === VENDAS && taxaCartao > 0) info.push(`já sem a taxa do cartão (${reais.format(taxaCartao)})`);
      li.append(criar("span", "fin-rel__cat", g.categoria), criar("strong", "fin-rel__valor", reais.format(g.valor)), barra,
        criar("small", "fin-rel__info", info.join(" · ")));
      ul.appendChild(li);
    });
    const tot = criar("li", "fin-rel__total");
    tot.append(criar("span", "fin-rel__cat", "Total"), criar("strong", "fin-rel__valor", reais.format(total)));
    ul.appendChild(tot);
    return ul;
  }
  function linhaLancamento(m) {
    const li = criar("li", "fin-rel__lanc");
    li.append(criar("span", "docs__data docs__tag", ddmm(m.data)));
    const desc = criar("span", "docs__cliente", m.descricao);
    desc.appendChild(criar("small", "", [m.categoria, m.forma].filter(Boolean).join(" · ")));
    li.append(desc, criar("span", `docs__valor ${m.entrada ? "fin-rel__mais" : "fin-rel__menos"}`, `${m.entrada ? "+" : "-"} ${reais.format(m.valor)}`));
    return li;
  }
  function linhaAberta(m) {
    const li = criar("li", "fin-rel__aberta");
    const tag = criar("span", `status-tag docs__tag${m.vencida ? " status-tag--perdido" : ""}`, `${m.vencida ? "Venceu" : "Vence"} ${ddmm(m.data)}`);
    const desc = criar("span", "docs__cliente", m.descricao);
    desc.appendChild(criar("small", "", [m.tipo === "pagar" ? "A pagar" : "A receber", m.categoria].join(" · ")));
    li.append(tag, desc, criar("span", `docs__valor ${m.tipo === "pagar" ? "fin-rel__menos" : "fin-rel__mais"}`, reais.format(m.valor)));
    return li;
  }
  // Escolha do mês: a mesma do alto do painel (trocar aqui troca lá)
  function escolhaMes(mes) {
    const original = document.querySelector("#painel-mes");
    if (!original || !original.options.length) return null;
    const l = criar("label", "painel__filtro fin-rel__mes");
    l.appendChild(criar("span", "", "Mês"));
    const s = criar("select");
    s.id = "fin-rel-mes";
    [...original.options].forEach((o) => s.appendChild(new Option(o.textContent, o.value)));
    s.value = mes;
    s.addEventListener("change", () => {
      original.value = s.value;
      original.dispatchEvent(new Event("change"));
    });
    l.appendChild(s);
    return l;
  }

  function desenhar(caixa, { mes, rotulo, pronto, movimentos, erro } = {}) {
    if (!caixa) return;
    const mov = movimentos || { entradas: [], saidas: [], abertas: [], taxaCartao: 0 };
    ultimo = pronto ? { mes, rotulo, movimentos: mov } : null;
    const titulo = rotulo.replace(/^./, (c) => c.toLowerCase());
    const barra = criar("div", "fin__barra fin-rel__barra-topo");
    const texto = criar("div", "fin__barra-texto");
    texto.append(criar("h2", "", `Relatório de ${titulo}`),
      criar("p", "dica", "Tudo o que entrou e saiu no mês, por categoria. As vendas são os recibos dos pedidos; as outras entradas e as saídas são as contas pagas e recebidas."));
    const acoes = criar("div", "fin-rel__acoes");
    const mesSel = escolhaMes(mes);
    if (mesSel) acoes.appendChild(mesSel);
    const pdf = botao("Baixar PDF", "btn btn--primario", baixarPDF);
    pdf.id = "fin-rel-pdf";
    const csv = botao("Baixar planilha", "btn btn--linha", baixarPlanilha);
    csv.id = "fin-rel-csv";
    pdf.disabled = csv.disabled = !pronto;
    acoes.append(pdf, csv);
    barra.append(texto, acoes);
    const msg = criar("p", "fin-rel__msg");
    msg.id = "fin-rel-msg";
    msg.setAttribute("role", "status");
    msg.hidden = true;
    if (!pronto) {
      caixa.replaceChildren(barra, msg, criar("p", "dica", erro || "Carregando as contas..."));
      return;
    }
    const t = contas(mov);
    const kpis = criar("div", "kpis fin__kpis");
    const pilula = rotulo.replace(/ de \d{4}$/, "");
    kpis.append(
      kpi("fin__kpi--recebido", "Entradas", reais.format(t.entradas), `QTD ${plural(mov.entradas.length, "lançamento", "lançamentos")}`, pilula),
      kpi("fin__kpi--saidas", "Saídas", reais.format(t.saidas), `QTD ${plural(mov.saidas.length, "lançamento", "lançamentos")}`, pilula),
      kpi(`fin__kpi--resultado${t.resultado < 0 ? " fin__kpi--negativo" : ""}`, "Resultado", reais.format(t.resultado),
        t.resultado < 0 ? "Saiu mais do que entrou" : "Entradas menos saídas", pilula),
    );
    const grade = criar("div", "fin-rel__grade");
    const cEnt = cartao("Entradas por categoria");
    cEnt.appendChild(listaCategorias(porCategoria(mov.entradas), t.entradas, "entrada", mov.taxaCartao));
    const cSai = cartao("Saídas por categoria");
    cSai.appendChild(listaCategorias(porCategoria(mov.saidas), t.saidas, "saida"));
    grade.append(cEnt, cSai);
    const partes = [barra, msg, kpis, grade];
    if (mov.abertas.length) {
      const aPagar = somar(mov.abertas.filter((m) => m.tipo === "pagar"));
      const aReceber = somar(mov.abertas.filter((m) => m.tipo === "receber"));
      const c = cartao(`Em aberto no mês · ${[aPagar ? `${reais.format(aPagar)} a pagar` : "", aReceber ? `${reais.format(aReceber)} a receber` : ""].filter(Boolean).join(" e ")}`, "fin-rel__abertas");
      const ul = criar("ul", "docs fin__lista");
      mov.abertas.forEach((m) => ul.appendChild(linhaAberta(m)));
      c.appendChild(ul);
      partes.push(c);
    }
    const lista = lancamentos(mov);
    const cLanc = cartao(`Lançamentos de ${titulo}${lista.length ? ` · ${lista.length}` : ""}`);
    const ul = criar("ul", "docs fin__lista");
    if (!lista.length) ul.appendChild(criar("li", "vazio", `Nenhum lançamento em ${titulo}.`));
    (todos ? lista : lista.slice(0, MAX_LANCAMENTOS)).forEach((m) => ul.appendChild(linhaLancamento(m)));
    if (lista.length > MAX_LANCAMENTOS) {
      const li = criar("li", "fin__mais");
      li.appendChild(botao(todos ? "Mostrar menos" : `Mostrar todos (${lista.length})`, "link-botao", () => { todos = !todos; desenhar(caixa, { mes, rotulo, pronto, movimentos, erro }); }));
      ul.appendChild(li);
    }
    cLanc.appendChild(ul);
    partes.push(cLanc);
    caixa.replaceChildren(...partes);
  }
  function aviso(texto, erro) {
    const e = document.getElementById("fin-rel-msg");
    if (!e) return;
    e.textContent = texto;
    e.classList.toggle("fin-rel__msg--erro", !!erro);
    e.hidden = !texto;
  }

  /* ---------- PDF ---------- */
  async function baixarPDF() {
    if (!ultimo) return;
    if (!window.jspdf) return aviso("Não foi possível carregar o gerador de PDF. Confira a internet e tente de novo.", true);
    const b = document.getElementById("fin-rel-pdf");
    if (b) b.disabled = true;
    try {
      await montarPDF(ultimo);
      aviso("PDF baixado.");
    } catch (e) {
      console.error(e);
      aviso("Não foi possível montar o PDF. Tente de novo.", true);
    } finally {
      if (b) b.disabled = false;
    }
  }
  async function montarPDF({ mes, rotulo, movimentos: mov }) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const W = 210, M = 14, AZUL = [26, 26, 26], CINZA = [90, 96, 94], VERDE = [31, 107, 51], VERMELHO = [162, 65, 47];
    const T = typeof txt === "function" ? txt : (s) => String(s || "");
    const nome = typeof EMPRESA !== "undefined" && EMPRESA.nome ? EMPRESA.nome : "";
    // Topo: título com a linha azul, logo à esquerda e o mês à direita
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...AZUL);
    doc.text("RELATÓRIO FINANCEIRO", M, 13);
    doc.setDrawColor(...AZUL); doc.setLineWidth(0.4); doc.line(M + doc.getTextWidth("RELATÓRIO FINANCEIRO") + 4, 12, W - M, 12);
    let yTopo = 22;
    try {
      if (typeof imagemParaDataURL !== "function" || typeof EMPRESA === "undefined") throw new Error("sem logo");
      const logo = await imagemParaDataURL(EMPRESA.logo, 480, "image/png");
      const lw = 24; doc.addImage(logo.data, "PNG", M, 17, lw, lw * logo.h / logo.w);
      yTopo = 17 + lw * logo.h / logo.w;
    } catch (e) {
      doc.setFontSize(16); doc.setTextColor(30, 37, 35); doc.text(T(nome), M, 26);
      yTopo = 30;
    }
    doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.setTextColor(30, 37, 35);
    doc.text(T(rotulo), W - M, 25, { align: "right" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...CINZA);
    doc.text(T(`${nome ? `${nome} · ` : ""}gerado em ${dataBR(hoje())}`), W - M, 31, { align: "right" });

    // Faixa com entradas, saídas e resultado
    const t = contas(mov);
    const yi = Math.max(yTopo, 34) + 5;
    doc.setDrawColor(...AZUL); doc.setLineWidth(0.6); doc.line(M, yi, W - M, yi);
    const colW = (W - 2 * M) / 3;
    [["Entradas", t.entradas, VERDE], ["Saídas", t.saidas, VERMELHO], ["Resultado", t.resultado, t.resultado < 0 ? VERMELHO : AZUL]].forEach(([r, v, cor], i) => {
      const x = M + colW * i;
      if (i === 2) { doc.setFillColor(255, 244, 204); doc.rect(x, yi + 1.5, colW, 17, "F"); }
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...CINZA);
      doc.text(T(r), x + colW / 2, yi + 7, { align: "center" });
      doc.setFont("helvetica", "bold"); doc.setFontSize(i === 2 ? 13 : 11.5); doc.setTextColor(...cor);
      doc.text(T(reais.format(v)), x + colW / 2, yi + 14.5, { align: "center" });
    });
    doc.setLineWidth(0.6); doc.line(M, yi + 20, W - M, yi + 20);

    const estilo = {
      theme: "plain",
      rowPageBreak: "avoid", // linha inteira na mesma página
      margin: { left: M, right: M, bottom: 16 },
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: { top: 1.9, bottom: 1.9, left: 2, right: 2 }, textColor: [30, 37, 35], valign: "top" },
      headStyles: { fontStyle: "bold", textColor: AZUL, fontSize: 8 },
      footStyles: { fontStyle: "bold", textColor: [30, 37, 35] },
      didDrawCell: (d) => {
        const cabeca = d.section === "head";
        doc.setDrawColor(cabeca ? AZUL[0] : 200, cabeca ? AZUL[1] : 205, cabeca ? AZUL[2] : 215);
        doc.setLineWidth(cabeca ? 0.5 : 0.2);
        if (d.section === "foot") { doc.setDrawColor(...AZUL); doc.line(d.cell.x, d.cell.y, d.cell.x + d.cell.width, d.cell.y); return; }
        doc.line(d.cell.x, d.cell.y + d.cell.height, d.cell.x + d.cell.width, d.cell.y + d.cell.height);
      },
    };
    let y = yi + 28;
    const tituloTabela = (texto) => {
      if (y > 262) { doc.addPage(); y = 18; }
      doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...AZUL);
      doc.text(T(texto), M, y);
      y += 2;
    };
    const tabela = (opcoes) => {
      doc.autoTable({ ...estilo, startY: y, ...opcoes });
      y = doc.lastAutoTable.finalY + 10;
    };
    const tabelaCategorias = (titulo, lista, total, ehEntrada) => {
      tituloTabela(titulo);
      const grupos = porCategoria(lista);
      tabela({
        head: [["CATEGORIA", "QTD", "%", "VALOR"]],
        body: grupos.length ? grupos.map((g) => [
          T(g.categoria === VENDAS && mov.taxaCartao > 0 ? `${g.categoria}\nJá sem a taxa do cartão de crédito (${reais.format(mov.taxaCartao)})` : g.categoria),
          String(g.qtd), T(textoPct(pct(g.valor, total))), T(reais.format(g.valor)),
        ]) : [[T(ehEntrada ? "Nada entrou neste mês." : "Nenhuma conta paga neste mês."), "", "", ""]],
        foot: grupos.length ? [["Total", String(lista.length), "", T(reais.format(total))]] : undefined,
        columnStyles: { 1: { cellWidth: 16, halign: "center" }, 2: { cellWidth: 18, halign: "right" }, 3: { cellWidth: 34, halign: "right" } },
        didParseCell: (d) => { if (d.section !== "body" && d.column.index > 0) d.cell.styles.halign = d.column.index === 1 ? "center" : "right"; },
      });
    };
    tabelaCategorias("Entradas por categoria", mov.entradas, t.entradas, true);
    tabelaCategorias("Saídas por categoria", mov.saidas, t.saidas, false);
    if (mov.abertas.length) {
      tituloTabela("Em aberto no mês");
      tabela({
        head: [["VENCIMENTO", "DESCRIÇÃO", "CATEGORIA", "TIPO", "VALOR"]],
        body: mov.abertas.map((m) => [T(dataBR(m.data) + (m.vencida ? "\nvencida" : "")), T(m.descricao), T(m.categoria), m.tipo === "pagar" ? "A pagar" : "A receber", T(reais.format(m.valor))]),
        columnStyles: { 0: { cellWidth: 24 }, 2: { cellWidth: 42 }, 3: { cellWidth: 20 }, 4: { cellWidth: 30, halign: "right" } },
        didParseCell: (d) => { if (d.section === "head" && d.column.index === 4) d.cell.styles.halign = "right"; },
      });
    }
    const lista = lancamentos(mov);
    tituloTabela(`Lançamentos do mês (${lista.length})`);
    tabela({
      head: [["DATA", "DESCRIÇÃO", "CATEGORIA", "FORMA", "VALOR"]],
      body: lista.length ? lista.map((m) => [T(dataBR(m.data)), T(m.descricao), T(m.categoria), T(m.forma || "-"), T(`${m.entrada ? "+" : "-"} ${reais.format(m.valor)}`)])
        : [["", T("Nenhum lançamento neste mês."), "", "", ""]],
      columnStyles: { 0: { cellWidth: 21 }, 2: { cellWidth: 40 }, 3: { cellWidth: 26 }, 4: { cellWidth: 30, halign: "right" } },
      didParseCell: (d) => {
        if (d.section === "head" && d.column.index === 4) d.cell.styles.halign = "right";
        if (d.section !== "body" || d.column.index !== 4 || !lista[d.row.index]) return;
        d.cell.styles.textColor = lista[d.row.index].entrada ? VERDE : VERMELHO;
        d.cell.styles.fontStyle = "bold";
      },
    });
    // Rodapé de todas as páginas
    const paginas = doc.getNumberOfPages();
    for (let p = 1; p <= paginas; p++) {
      doc.setPage(p);
      doc.setDrawColor(242, 182, 0); doc.setLineWidth(0.8); doc.line(M, 287, W - M, 287);
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...CINZA);
      doc.text(T(`${nome}${typeof EMPRESA !== "undefined" && EMPRESA.site ? ` - ${EMPRESA.site}` : ""}`), M, 291.5);
      doc.text(T(`Relatório de ${rotulo}${paginas > 1 ? ` - Pág. ${p}/${paginas}` : ""}`), W - M, 291.5, { align: "right" });
    }
    doc.save(`relatorio-financeiro-${mes}.pdf`);
  }

  /* ---------- Planilha (CSV com ponto e vírgula, como o Excel em português abre) ---------- */
  function baixarPlanilha() {
    if (!ultimo) return;
    const { mes, rotulo, movimentos: mov } = ultimo;
    const campo = (v) => {
      const s = String(v === undefined || v === null ? "" : v);
      return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const valor = (v) => numero.format(v).replace(/\./g, "");
    const linhas = [["Relatório financeiro", rotulo], [], ["Data", "Tipo", "Categoria", "Descrição", "Forma de pagamento", "Valor (R$)"]];
    lancamentos(mov).forEach((m) => linhas.push([dataBR(m.data), m.entrada ? "Entrada" : "Saída", m.categoria, m.descricao, m.forma || "",
      `${m.entrada ? "" : "-"}${valor(m.valor)}`]));
    const t = contas(mov);
    linhas.push([], ["", "", "", "Total de entradas", "", valor(t.entradas)], ["", "", "", "Total de saídas", "", `-${valor(t.saidas)}`],
      ["", "", "", "Resultado", "", valor(t.resultado)]);
    if (mov.abertas.length) {
      linhas.push([], ["Em aberto no mês"], ["Vencimento", "Tipo", "Categoria", "Descrição", "", "Valor (R$)"]);
      mov.abertas.forEach((m) => linhas.push([dataBR(m.data), m.tipo === "pagar" ? "A pagar" : "A receber", m.categoria, m.descricao, "", valor(m.valor)]));
    }
    const texto = "﻿" + linhas.map((l) => l.map(campo).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorio-financeiro-${mes}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    aviso("Planilha baixada. Ela abre no Excel e no Google Planilhas.");
  }

  window.finRelatorio = { desenhar, porCategoria, lancamentos, contas };
})();
