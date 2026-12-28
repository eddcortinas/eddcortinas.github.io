/* Início: saudação, números do dia, próximos horários e quem está atendendo agora */
import { hoje, agora, somarDias, diaSemana, diaCurto, hora, reais, listaServicos, ocupa, turno, faltaAvisar, MESES, STATUS } from "./comum.js";
import { html, pedir } from "./ui.js";
import { irParaDia } from "./agenda.js";

const NOMES = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const DESENHOS = {
  agenda: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", confirmar: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2", orcamento: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
};
const icone = (d) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
let app;

function agoraCom(p, deHoje, min) {
  const t = turno(p, hoje()), dele = deHoje.filter((a) => a.prof === p.id && ocupa(a)), atual = dele.find((a) => a.inicio <= min && min < a.fim), prox = dele.find((a) => a.inicio > min);
  if (atual) return atual.tipo === "bloqueio" ? `Bloqueado até ${hora(atual.fim)}` : `Com ${atual.cliente_nome} até ${hora(atual.fim)}`;
  if (prox) return `Livre até ${hora(prox.inicio)}`;
  if (!t) return "Não atende hoje";
  if (min < t.abre) return `Começa às ${hora(t.abre)}`;
  if (min >= t.fecha) return "Já encerrou hoje";
  if (t.almoco_de != null && min >= t.almoco_de && min < t.almoco_ate) return `No almoço até ${hora(t.almoco_ate)}`;
  return `Livre até fechar, às ${hora(t.fecha)}`;
}
const cartao = (acao, desenho, nome, valor, sub) => html`<button class="kpi" data-a="${acao}"><span class="kpi-icone">${icone(DESENHOS[desenho])}</span><b>${nome}</b><span class="sub">Ver ›</span><strong class="num">${valor}</strong><span class="sub">${sub}</span></button>`;

export const inicio = {
  async abrir(a) {
    app = a;
    const d = hoje(), { min } = agora();
    const [l, avisar, orcs] = await Promise.all([pedir(`/api/atendimentos?de=${d}&ate=${somarDias(d, 7)}`), pedir("/api/avisar"), pedir("/api/orcamentos")]);
    const marcados = l.filter((x) => x.tipo === "horario" && ocupa(x)), deHoje = marcados.filter((x) => x.data === d);
    const vem = marcados.filter((x) => x.status !== "atendido" && (x.data > d || x.fim > min)), pend = vem.filter((x) => x.status === "pendente"), falta = avisar.filter((x) => faltaAvisar(x)).length;
    const prox = vem.find((x) => x.data === d && x.inicio > min), abre = app.base.profs.some((p) => turno(p, d));
    const resumo = deHoje.length ? html`Hoje tem <b>${deHoje.length} ${deHoje.length === 1 ? "cliente marcado" : "clientes marcados"}</b>. ${prox ? `O próximo é ${prox.cliente_nome}, às ${hora(prox.inicio)}.` : "Não falta mais ninguém."}`
      : abre ? "Ninguém marcado para hoje, por enquanto." : "Hoje a barbearia não abre.";
    return html`<p class="olho">${NOMES[diaSemana(d)]}, ${+d.slice(8)} de ${MESES[+d.slice(5, 7) - 1]}</p>
    <h2 class="ola">${min < 720 ? "Bom dia" : min < 1080 ? "Boa tarde" : "Boa noite"}, ${app.base.eu.nome}!</h2><p class="sub" style="margin:8px 0 20px;font-size:16px">${resumo}</p>
    ${falta ? html`<button class="faixa" data-a="dia:${d}"><b>${falta === 1 ? "Falta avisar 1 cliente" : `Falta avisar ${falta} clientes`}</b> da mudança de horário ›</button>` : ""}
    <div class="kpis">${cartao(`dia:${d}`, "agenda", "Hoje", deHoje.length, `${reais(deHoje.reduce((t, x) => t + x.total, 0))} previstos`)}
      ${cartao(`dia:${pend.length ? pend[0].data : d}`, "confirmar", "Falta confirmar", pend.length, "Nos próximos 7 dias")}
      ${cartao("orcamentos", "orcamento", "Orçamentos", orcs.length, "Ainda sem horário")}</div>
    <div class="painel-linha"><section class="folha"><div class="fila pontas"><h3>Próximos horários</h3><button class="leve" data-a="dia:${d}">Ver agenda</button></div>
      ${vem.length ? vem.slice(0, 5).map((x) => html`<button class="item" data-a="dia:${x.data}"><span class="fila pontas"><b>${x.cliente_nome}</b><b class="num">${x.data === d ? "hoje" : x.data === somarDias(d, 1) ? "amanhã" : diaCurto(x.data)}, ${hora(x.inicio)}</b></span><span class="sub">${listaServicos(x.itens)} com ${app.nomes()[x.prof]}. ${STATUS[x.status]}</span></button>`) : html`<p class="sub">Nenhum horário marcado nos próximos 7 dias.</p>`}</section>
      <section class="folha"><h3>Agora na barbearia</h3>${app.base.profs.map((p) => html`<div class="item"><b>${p.nome}</b><br><span class="sub">${agoraCom(p, l.filter((x) => x.data === d), min)}</span></div>`)}</section></div>`;
  },
  acoes: {
    dia: (d) => { irParaDia(d); app.ir("agenda"); },
    orcamentos: () => app.ir("orcamento"),
  },
};
