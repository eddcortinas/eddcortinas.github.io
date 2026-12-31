/* =========================================================
   C&R Serviços em Cortinas — Relatório da Produção (aba Produção do painel)
   O mês escolhido ou todos os meses juntos: quantos pedidos e quanto em cada etapa (A produzir, Em produção,
   Pronto para instalar e Entregues), uma linha por mês e os pedidos um por um, com a data de pronto e os
   atrasados. Baixa em PDF (jsPDF + autotable, os mesmos do orçamento) e em planilha (CSV).
   Quem junta os dados é o js/painel.js, que chama window.prodRelatorio.baixarPDF(dados) e baixarPlanilha(dados),
   com dados = { mes ("2026-11" ou "todos"), rotulo, dono, etapas: [nomes], meses: [{ mes, rotulo,
   etapas: [{ qtd, valor }], qtd, valor, atrasados }], pedidos: [{ mes, numero, cliente, bairro, data, etapa,
   etapaIndice, pronto, atrasado, valor, dono }] }.
   ========================================================= */
(() => {
  const soma = (lista, f) => lista.reduce((t, x) => t + (Number(f(x)) || 0), 0);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  // Totais de cada etapa e de tudo
  function totais(d) {
    const etapas = d.etapas.map((_, i) => {
      const l = d.pedidos.filter((p) => p.etapaIndice === i);
      return { qtd: l.length, valor: soma(l, (p) => p.valor) };
    });
    return { etapas, qtd: d.pedidos.length, valor: soma(d.pedidos, (p) => p.valor), atrasados: d.pedidos.filter((p) => p.atrasado).length };
  }

  /* ---------- PDF ---------- */
  async function baixarPDF(d) {
    if (!window.jspdf) throw new Error("sem-pdf");
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const W = 210, M = 14, AZUL = [26, 26, 26], CINZA = [90, 96, 94], VERMELHO = [162, 65, 47], GRAFITE = [30, 37, 35];
    const T = typeof txt === "function" ? txt : (s) => String(s || "");
    const nome = typeof EMPRESA !== "undefined" && EMPRESA.nome ? EMPRESA.nome : "";
    const todos = d.mes === "todos";
    const t = totais(d);

    // Topo: título com a linha azul, logo à esquerda e o período à direita
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...AZUL);
    doc.text("RELATÓRIO DE PRODUÇÃO", M, 13);
    doc.setDrawColor(...AZUL); doc.setLineWidth(0.4); doc.line(M + doc.getTextWidth("RELATÓRIO DE PRODUÇÃO") + 4, 12, W - M, 12);
    let yTopo = 22;
    try {
      if (typeof imagemParaDataURL !== "function" || typeof EMPRESA === "undefined") throw new Error("sem logo");
      const logo = await imagemParaDataURL(EMPRESA.logo, 480, "image/png");
      const lw = 24; doc.addImage(logo.data, "PNG", M, 17, lw, lw * logo.h / logo.w);
      yTopo = 17 + lw * logo.h / logo.w;
    } catch (e) {
      doc.setFontSize(16); doc.setTextColor(...GRAFITE); doc.text(T(nome), M, 26);
      yTopo = 30;
    }
    doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.setTextColor(...GRAFITE);
    doc.text(T(d.rotulo), W - M, 25, { align: "right" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...CINZA);
    doc.text(T(`${nome ? `${nome} · ` : ""}${d.dono ? `feito por ${d.dono} · ` : ""}gerado em ${dataBR(hoje())}`), W - M, 31, { align: "right" });

    // Faixa: cada etapa e o total (quantidade e valor)
    const yi = Math.max(yTopo, 34) + 5;
    doc.setDrawColor(...AZUL); doc.setLineWidth(0.6); doc.line(M, yi, W - M, yi);
    const caixas = [...d.etapas.map((n, i) => [n, t.etapas[i]]), ["Total", t]];
    const colW = (W - 2 * M) / caixas.length;
    caixas.forEach(([r, n], i) => {
      const x = M + colW * i, ultimo = i === caixas.length - 1;
      if (ultimo) { doc.setFillColor(255, 244, 204); doc.rect(x, yi + 1.5, colW, 20, "F"); }
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...CINZA);
      doc.text(T(r), x + colW / 2, yi + 6.5, { align: "center" });
      doc.setFont("helvetica", "bold"); doc.setFontSize(ultimo ? 13 : 12); doc.setTextColor(...AZUL);
      doc.text(String(n.qtd), x + colW / 2, yi + 13, { align: "center" });
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...GRAFITE);
      doc.text(T(reais.format(n.valor)), x + colW / 2, yi + 18.5, { align: "center" });
    });
    doc.setLineWidth(0.6); doc.line(M, yi + 23, W - M, yi + 23);
    let y = yi + 29;
    if (t.atrasados) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...VERMELHO);
      doc.text(T(`${plural(t.atrasados, "pedido atrasado", "pedidos atrasados")} (passou da data de pronto).`), M, y);
      y += 8;
    }

    const estilo = {
      theme: "plain",
      rowPageBreak: "avoid",
      margin: { left: M, right: M, bottom: 16 },
      styles: { font: "helvetica", fontSize: 8.3, cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 }, textColor: GRAFITE, valign: "top" },
      headStyles: { fontStyle: "bold", textColor: AZUL, fontSize: 7.6 },
      footStyles: { fontStyle: "bold", textColor: GRAFITE },
      didDrawCell: (c) => {
        const cabeca = c.section === "head";
        doc.setDrawColor(cabeca ? AZUL[0] : 200, cabeca ? AZUL[1] : 205, cabeca ? AZUL[2] : 215);
        doc.setLineWidth(cabeca ? 0.5 : 0.2);
        if (c.section === "foot") { doc.setDrawColor(...AZUL); doc.line(c.cell.x, c.cell.y, c.cell.x + c.cell.width, c.cell.y); return; }
        doc.line(c.cell.x, c.cell.y + c.cell.height, c.cell.x + c.cell.width, c.cell.y + c.cell.height);
      },
    };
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
    const qv = (n) => (n.qtd ? `${n.qtd}\n${reais.format(n.valor)}` : "-");

    // Por mês (só em todos os meses)
    if (todos && d.meses.length) {
      tituloTabela("Por mês");
      tabela({
        head: [["MÊS", ...d.etapas.map((n) => n.toUpperCase()), "TOTAL"]],
        body: d.meses.map((l) => [T(l.rotulo + (l.atrasados ? `\n${plural(l.atrasados, "atrasado", "atrasados")}` : "")), ...l.etapas.map((n) => T(qv(n))), T(qv(l))]),
        foot: [["Todos os meses", ...t.etapas.map((n) => T(qv(n))), T(qv(t))]],
        columnStyles: { 0: { cellWidth: 36 } },
        didParseCell: (c) => {
          if (c.column.index > 0) c.cell.styles.halign = "right";
          if (c.section === "body" && c.column.index === 0 && d.meses[c.row.index] && d.meses[c.row.index].atrasados) c.cell.styles.textColor = GRAFITE;
        },
      });
    }

    // Pedidos um por um (em todos os meses, com uma linha de título para cada mês)
    tituloTabela(`Pedidos (${d.pedidos.length})`);
    const linhas = [], info = [];
    let mesAtual = null;
    d.pedidos.forEach((p) => {
      if (todos && p.mes !== mesAtual) {
        mesAtual = p.mes;
        const l = d.meses.find((m) => m.mes === p.mes);
        linhas.push([{ content: T(`${l ? l.rotulo : p.mes} · ${plural(l ? l.qtd : 0, "pedido", "pedidos")} · ${reais.format(l ? l.valor : 0)}`), colSpan: 6 }]);
        info.push({ titulo: true });
      }
      const pronto = p.pronto ? dataBR(p.pronto) + (p.atrasado ? "\natrasado" : "") : p.etapaIndice < 2 ? "sem data" : "";
      linhas.push([T(p.numero || "-"), T(p.data ? dataBR(p.data) : ""), T([p.cliente, p.bairro].filter(Boolean).join("\n")), T(p.etapa), T(pronto), T(reais.format(p.valor))]);
      info.push(p);
    });
    tabela({
      head: [["Nº", "DATA", "CLIENTE", "ETAPA", "PRONTO EM", "VALOR"]],
      body: linhas.length ? linhas : [["", "", T("Nenhum pedido neste período."), "", "", ""]],
      foot: linhas.length ? [["", "", "Total", "", "", T(reais.format(t.valor))]] : undefined,
      columnStyles: { 0: { cellWidth: 26 }, 1: { cellWidth: 20 }, 3: { cellWidth: 32 }, 4: { cellWidth: 22 }, 5: { cellWidth: 28, halign: "right" } },
      didParseCell: (c) => {
        if (c.section !== "body" && c.column.index === 5) c.cell.styles.halign = "right";
        if (c.section !== "body") return;
        const p = info[c.row.index];
        if (!p) return;
        // Cada célula recebe as cores dela (sem herdar da linha do mês)
        if (p.titulo) { c.cell.styles = { ...c.cell.styles, fillColor: [246, 245, 241], fontStyle: "bold", textColor: AZUL }; return; }
        const atrasado = c.column.index === 4 && p.atrasado;
        c.cell.styles = { ...c.cell.styles, fillColor: false, fontStyle: atrasado ? "bold" : "normal", textColor: atrasado ? VERMELHO : GRAFITE };
      },
    });

    // Rodapé de todas as páginas
    const paginas = doc.getNumberOfPages();
    for (let p = 1; p <= paginas; p++) {
      doc.setPage(p);
      doc.setDrawColor(242, 182, 0); doc.setLineWidth(0.8); doc.line(M, 287, W - M, 287);
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...CINZA);
      doc.text(T(`${nome}${typeof EMPRESA !== "undefined" && EMPRESA.site ? ` - ${EMPRESA.site}` : ""}`), M, 291.5);
      doc.text(T(`Produção - ${d.rotulo}${paginas > 1 ? ` - Pág. ${p}/${paginas}` : ""}`), W - M, 291.5, { align: "right" });
    }
    doc.save(`relatorio-producao-${d.mes}.pdf`);
  }

  /* ---------- Planilha (CSV com ponto e vírgula, como o Excel em português abre) ---------- */
  function baixarPlanilha(d) {
    const campo = (v) => {
      const s = String(v === undefined || v === null ? "" : v);
      return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const valor = (v) => numero.format(v).replace(/\./g, "");
    const t = totais(d);
    const linhas = [["Relatório de produção", d.rotulo], []];
    if (d.mes === "todos" && d.meses.length) {
      linhas.push(["Mês", ...d.etapas.flatMap((n) => [`${n} (qtd)`, `${n} (R$)`]), "Total (qtd)", "Total (R$)"]);
      d.meses.forEach((l) => linhas.push([l.rotulo, ...l.etapas.flatMap((n) => [n.qtd, valor(n.valor)]), l.qtd, valor(l.valor)]));
      linhas.push(["Todos os meses", ...t.etapas.flatMap((n) => [n.qtd, valor(n.valor)]), t.qtd, valor(t.valor)], []);
    }
    linhas.push(["Mês", "Nº", "Data", "Cliente", "Bairro", "Etapa", "Pronto em", "Atrasado", "Valor (R$)"]);
    d.pedidos.forEach((p) => linhas.push([d.meses.find((m) => m.mes === p.mes)?.rotulo || p.mes, p.numero, p.data ? dataBR(p.data) : "",
      p.cliente, p.bairro, p.etapa, p.pronto ? dataBR(p.pronto) : "", p.atrasado ? "Sim" : "", valor(p.valor)]));
    linhas.push([], ["", "", "", "", "", "", "", "Total", valor(t.valor)]);
    const texto = "﻿" + linhas.map((l) => l.map(campo).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorio-producao-${d.mes}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  window.prodRelatorio = { baixarPDF, baixarPlanilha };
})();
