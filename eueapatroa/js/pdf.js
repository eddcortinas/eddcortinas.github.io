/* PDF do orçamento e do relatório (jsPDF, guardado em /lib) */
import { hoje, dataBR, reais, totais, totalTexto, telefoneTexto } from "./comum.js";

const VERM = [135, 88, 10], AZUL = [29, 26, 22];
let pronto;
const script = (src) => new Promise((ok, erro) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => erro(new Error("Não consegui abrir o gerador de PDF. Confira a internet.")); document.head.append(s); });
export const prepararPdf = () => { pronto ||= script("lib/jspdf.umd.min.js").then(() => script("lib/jspdf.plugin.autotable.min.js")); pronto.catch(() => { pronto = null; }); return pronto; };

function topo(doc, nome, titulo, sub) {
  doc.setFillColor(...VERM).rect(0, 0, 210, 26, "F").setFillColor(...AZUL).rect(0, 26, 210, 2.5, "F");
  doc.setTextColor(255).setFont("helvetica", "bold").setFontSize(20).text(nome, 14, 17);
  doc.setTextColor(21, 32, 46).setFontSize(15).text(titulo, 14, 42);
  doc.setFont("helvetica", "normal").setFontSize(10.5).text(sub, 14, 49);
}
// No iPhone abre a folha de compartilhar (WhatsApp, Arquivos...); no computador baixa o arquivo
async function entregar(doc, nome) {
  const arq = new File([doc.output("blob")], nome, { type: "application/pdf" });
  if (matchMedia("(pointer:coarse)").matches && navigator.canShare && navigator.canShare({ files: [arq] })) {
    try { await navigator.share({ files: [arq] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const baixar = await window.claude?.use?.("downloads");
  if (!baixar) { doc.save(nome); return; }
  try { await baixar.save({ filename: nome, data: arq }); } catch { throw new Error("O PDF não foi baixado. Tente de novo."); }
}
const tabela = { theme: "striped", headStyles: { fillColor: AZUL }, styles: { fontSize: 10.5, cellPadding: 2.6 }, margin: { left: 14, right: 14 } };

export async function pdfOrcamento(o, base) {
  await prepararPdf();
  const doc = new window.jspdf.jsPDF(), t = totais(o.itens, o.desconto, o.desconto_tipo);
  topo(doc, base.nome, `Orçamento ${o.numero}`, `${dataBR(o.data)}   Cliente: ${o.cliente_nome}${o.tel ? `   ${telefoneTexto(o.tel)}` : ""}`);
  const direita = { halign: "right" };
  doc.autoTable({
    ...tabela, startY: 56, head: [["Serviço", { content: "Qtd.", styles: direita }, { content: "Tempo", styles: direita }, { content: "Valor", styles: direita }]],
    body: o.itens.map((i) => [i.nome, i.q, `${i.min * i.q} min`, i.preco == null ? "a definir" : reais(i.preco * i.q)]),
    columnStyles: { 1: direita, 2: direita, 3: direita },
  });
  let y = doc.lastAutoTable.finalY + 10;
  const linha = (a, b, forte) => { doc.setFont("helvetica", forte ? "bold" : "normal").setFontSize(forte ? 14 : 11).text(a, 120, y).text(b, 196, y, { align: "right" }); y += forte ? 10 : 7; };
  if (t.desconto) { linha("Subtotal", reais(t.subtotal)); linha("Desconto", `- ${reais(t.desconto)}`); }
  if (t.aDefinir && t.total) { linha("Total parcial", reais(t.total), true); doc.setFont("helvetica", "normal").setFontSize(9.5).text("Itens com preço a definir não entram na soma.", 196, y - 3, { align: "right" }); y += 4; } else linha("Total", totalTexto(t), true);
  doc.setFont("helvetica", "normal").setFontSize(11);
  const notas = [o.pagamento && `Pagamento: ${o.pagamento}`, o.obs && `Observação: ${o.obs}`, base.whatsapp && `WhatsApp: ${telefoneTexto(base.whatsapp)}`].filter(Boolean);
  if (notas.length) doc.text(doc.splitTextToSize(notas.join("\n"), 182), 14, y + 4);
  await entregar(doc, `${o.numero.replace(/[ /]/g, "-")}.pdf`);
}

export async function pdfRelatorio({ titulo, resumo, linhas }, base) {
  await prepararPdf();
  const doc = new window.jspdf.jsPDF();
  topo(doc, base.nome, `Relatório: ${titulo}`, `Feito em ${dataBR(hoje())}`);
  doc.autoTable({ ...tabela, startY: 56, head: [["Profissional", "Horários", "Previsto", "Atendido", "Comissão"]], body: resumo });
  doc.autoTable({ ...tabela, startY: doc.lastAutoTable.finalY + 8, styles: { fontSize: 9.5, cellPadding: 2 }, head: [["Dia", "Hora", "Cliente", "Serviço", "Com", "Valor", "Situação"]], body: linhas });
  await entregar(doc, "relatorio-barbearia.pdf");
}
