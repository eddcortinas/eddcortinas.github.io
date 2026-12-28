/* Relatório por dia, semana ou mês, e por profissional: previsto, atendido e comissão */
import { hoje, somarDias, ultimoDia, diaSemana, diaCurto, dataBR, hora, reais, totais, totalTexto, listaServicos, ocupa, linkWhats, MESES, STATUS } from "./comum.js";
import { $, html, pedir, apertado, copiar } from "./ui.js";
import { prepararPdf, pdfRelatorio } from "./pdf.js";

let app, tipo = "dia", dia = hoje(), prof = "", lista = [];

function periodo() {
  if (tipo === "semana") { const de = somarDias(dia, -((diaSemana(dia) + 6) % 7)), ate = somarDias(de, 6); return { de, ate, nome: `${dataBR(de).slice(0, 5)} a ${dataBR(ate)}` }; }
  if (tipo === "mes") { const m = dia.slice(0, 7); return { de: `${m}-01`, ate: `${m}-${ultimoDia(m)}`, nome: `${MESES[+m.slice(5) - 1]} de ${m.slice(0, 4)}` }; }
  return { de: dia, ate: dia, nome: `${diaCurto(dia)}/${dia.slice(0, 4)}` };
}
const soma = (l) => l.reduce((t, a) => t + a.total, 0);
const semPreco = (l) => l.filter((a) => totais(a.itens).aDefinir).length;
export function resumir(l) {
  const feitos = l.filter((a) => a.status === "atendido");
  return {
    qtd: l.length, previsto: soma(l), feitos: feitos.length, atendido: soma(feitos),
    comissao: feitos.reduce((t, a) => t + (a.comissao == null ? 0 : Math.round(a.total * a.comissao / 100)), 0),
    comissaoTexto() { return feitos.some((a) => a.comissao == null) ? "a definir" : reais(this.comissao); },
  };
}
const quem = () => app.base.profs.filter((p) => !prof || p.id === prof);
const doProf = (p) => lista.filter((a) => a.prof === p.id);

function texto() {
  const r = resumir(lista);
  return [`*${app.base.nome}: ${periodo().nome}*`, ...quem().map((p) => { const x = resumir(doProf(p)); return `${p.nome}: ${x.qtd} horários, previsto ${reais(x.previsto)}, atendido ${reais(x.atendido)}, comissão ${x.comissaoTexto()}`; }), "",
    ...lista.map((a) => `${diaCurto(a.data)} ${hora(a.inicio)}, ${a.cliente_nome}, ${listaServicos(a.itens)} com ${app.nomes()[a.prof]}, ${totalTexto(totais(a.itens, a.desconto, a.desconto_tipo))}`), "",
    `Previsto: ${reais(r.previsto)}`, `Atendido: ${reais(r.atendido)}`].join("\n");
}
export const relatorio = {
  async abrir(a) {
    app = a;
    prepararPdf();
    const { de, ate, nome } = periodo();
    lista = (await pedir(`/api/atendimentos?de=${de}&ate=${ate}`)).filter((x) => x.tipo === "horario" && ocupa(x) && (!prof || x.prof === prof));
    const r = resumir(lista), falta = semPreco(lista), maior = Math.max(1, ...quem().map((p) => soma(doProf(p))));
    return html`<div class="fila">${[["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]].map(([k, v]) => html`<button data-a="tipo:${k}" ${apertado(tipo === k)}>${v}</button>`)}</div>
      <div class="fila" style="margin:8px 0">${[["", "Todos"], ...app.base.profs.map((p) => [p.id, p.nome])].map(([k, v]) => html`<button data-a="prof:${k}" ${apertado(prof === k)}>${v}</button>`)}</div>
      <div class="fila bloco" style="flex-wrap:nowrap;max-width:360px"><button data-a="andar:-1" aria-label="Período anterior">‹</button><input id="data" type="date" aria-label="Data" value="${dia}"><button data-a="andar:1" aria-label="Próximo período">›</button></div>
      <h2>${nome}</h2><div class="numeros"><div><p class="grande num">${reais(r.previsto)}</p>previsto em ${r.qtd} ${r.qtd === 1 ? "horário" : "horários"}</div><div><p class="grande num">${reais(r.atendido)}</p>atendido (${r.feitos})</div><div><p class="grande num">${r.comissaoTexto()}</p>comissão dos atendidos</div></div>
      ${falta ? html`<p class="caixa bloco">${falta === 1 ? "1 horário tem preço a definir e não entra" : `${falta} horários têm preço a definir e não entram`} por inteiro na soma.</p>` : ""}
      ${quem().map((p) => { const x = resumir(doProf(p)); return html`<p class="fila pontas"><b>${p.nome}</b><span class="num">${reais(x.previsto)}</span></p><div class="barra"><i style="width:${x.previsto / maior * 100}%"></i></div><p class="sub" style="margin:-8px 0 16px">Atendido ${reais(x.atendido)}, comissão ${x.comissaoTexto()}${p.comissao == null ? "" : ` (${String(p.comissao).replace(".", ",")}% hoje)`}</p>`; })}
      ${lista.length ? html`<div class="fila bloco"><button class="go" data-a="pdf">Gerar PDF</button><a class="bt" target="_blank" rel="noopener" href="${linkWhats("", texto())}">WhatsApp</a><button data-a="copiar">Copiar</button></div>` : ""}
      ${lista.map((x) => html`<div class="item"><b>${diaCurto(x.data)}, ${hora(x.inicio)}</b> ${x.cliente_nome}<br><span class="sub">${listaServicos(x.itens)} com ${app.nomes()[x.prof]}, ${totalTexto(totais(x.itens, x.desconto, x.desconto_tipo))}, ${STATUS[x.status].toLowerCase()}</span></div>`)}
      ${lista.length ? "" : html`<p class="sub">Nenhum horário neste período.</p>`}`;
  },
  depois() { $("#data").addEventListener("change", (e) => { if (e.target.value) { dia = e.target.value; app.redesenhar(); } }); },
  acoes: {
    tipo: (t) => { tipo = t; return app.redesenhar(); },
    prof: (p) => { prof = p; return app.redesenhar(); },
    andar: (n) => {
      if (tipo === "mes") dia = somarDias(`${dia.slice(0, 7)}-01`, +n > 0 ? ultimoDia(dia.slice(0, 7)) : -1).slice(0, 8) + "01";
      else dia = somarDias(dia, +n * (tipo === "semana" ? 7 : 1));
      return app.redesenhar();
    },
    copiar: () => copiar(texto(), "Relatório copiado."),
    pdf: () => pdfRelatorio({
      titulo: periodo().nome,
      resumo: quem().map((p) => { const x = resumir(doProf(p)); return [p.nome, x.qtd, reais(x.previsto), reais(x.atendido), x.comissaoTexto()]; }),
      linhas: lista.map((x) => [dataBR(x.data).slice(0, 5), hora(x.inicio), x.cliente_nome, listaServicos(x.itens), app.nomes()[x.prof], totalTexto(totais(x.itens, x.desconto, x.desconto_tipo)), STATUS[x.status]]),
    }, app.base),
  },
};
