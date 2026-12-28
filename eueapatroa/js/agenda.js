/* Agenda: calendário do mês, dia com os profissionais em colunas, ficha, bloqueio, avisos e lembretes */
import {
  hoje, agora, somarDias, somarMes, ultimoDia, diaSemana, diaCurto, hora, lerHora, reais, totais, totalTexto, listaServicos, ocupa, turno,
  faltaAvisar, textoAviso, textoLembrete, telefoneTexto, linkWhats, MESES, STATUS,
} from "./comum.js";
import { html, pedir, abrirJanela, fecharJanela, avisar, apertado, opcoes, copiar } from "./ui.js";
import { abrirFormulario } from "./orcamento.js";

let app, dia = hoje(), mes = dia.slice(0, 7), lista = [], avisos = [];
export const irParaDia = (d) => { dia = d; mes = d.slice(0, 7); };
const achar = (id) => lista.find((a) => a.id === id) || avisos.find((a) => a.id === id);
const contam = (l) => l.filter((a) => a.tipo === "horario" && ocupa(a));
const atende = (d) => app.base.profs.some((p) => turno(p, d));

async function abrir(a) {
  app = a;
  const [l, v] = await Promise.all([pedir(`/api/atendimentos?de=${mes}-01&ate=${mes}-${ultimoDia(mes)}`), pedir("/api/avisar")]);
  lista = l; avisos = v.filter((x) => faltaAvisar(x));
  return desenhar();
}
function desenhar() {
  const doDia = lista.filter((a) => a.data === dia), n = contam(doDia), prev = n.reduce((t, a) => t + a.total, 0);
  const semPreco = n.some((a) => totais(a.itens).aDefinir), d = hoje();
  return html`${avisos.length ? html`<div class="caixa bloco"><div class="fila pontas"><b>${avisos.length === 1 ? "Falta avisar 1 cliente" : `Falta avisar ${avisos.length} clientes`}</b></div>
    ${avisos.map((a) => html`<button class="item" data-a="aviso:${a.id}"><b>${a.cliente_nome}</b>: ${a.status === "cancelado" ? "horário cancelado" : `mudou para ${diaCurto(a.data)} às ${hora(a.inicio)}`}</button>`)}</div>` : ""}
  <div class="duo"><section aria-label="Calendário"><div class="fila pontas"><button data-a="mes:-1" aria-label="Mês anterior">‹</button><h3 style="margin:0">${MESES[+mes.slice(5) - 1]} de ${mes.slice(0, 4)}</h3><button data-a="mes:1" aria-label="Próximo mês">›</button></div>
    ${calendario()}${dia === d ? "" : html`<button class="leve" data-a="dia:${d}">Voltar para hoje</button>`}</section>
  <section id="do-dia"><h2>${dia === d ? "Hoje, " : dia === somarDias(d, 1) ? "Amanhã, " : ""}${diaCurto(dia)}</h2>
    <p class="sub" style="margin:4px 0 12px">${n.length} ${n.length === 1 ? "horário marcado" : "horários marcados"}, ${reais(prev)} previstos${semPreco ? " (há preço a definir)" : ""}${atende(dia) ? "" : ". Dia sem atendimento"}</p>
    <div class="fila"><button class="go" data-a="novo">Marcar horário</button><button data-a="bloquear">Bloquear</button>${dia >= d && n.length ? html`<button data-a="lembretes">Lembretes</button>` : ""}</div>
    <div class="colunas">${app.base.profs.map((p) => html`<div><h3>${p.nome}</h3>${turno(p, dia) ? html`<p class="sub num" style="margin:-2px 0 8px">${hora(turno(p, dia).abre)} às ${hora(turno(p, dia).fecha)}</p>` : ""}${doDia.filter((a) => a.prof === p.id).map(cartao)}
      ${doDia.some((a) => a.prof === p.id && ocupa(a)) ? "" : html`<p class="sub">${turno(p, dia) ? "Agenda livre." : "Não atende neste dia."}</p>`}</div>`)}</div></section></div>`;
}
function calendario() {
  const cel = [..."DSTQQSS"].map((x) => html`<span>${x}</span>`);
  for (let i = 0; i < diaSemana(`${mes}-01`); i++) cel.push(html`<span></span>`);
  for (let k = 1; k <= ultimoDia(mes); k++) {
    const d = `${mes}-${String(k).padStart(2, "0")}`, q = contam(lista.filter((a) => a.data === d)).length;
    cel.push(html`<button data-a="dia:${d}" class="${d === hoje() ? "hoje" : ""} ${atende(d) ? "" : "fechado"}" ${apertado(d === dia)} aria-label="${diaCurto(d)}, ${q} ${q === 1 ? "horário marcado" : "horários marcados"}">${k}<small>${q || ""}</small></button>`);
  }
  return html`<div class="cal num">${cel}</div>`;
}
function cartao(a) {
  if (a.tipo === "bloqueio") return html`<button class="cartao bloqueio" data-a="ficha:${a.id}"><b class="h num">${hora(a.inicio)}</b><span class="sub">até ${hora(a.fim)}<br>${a.obs || "Bloqueado"}</span></button>`;
  return html`<button class="cartao ${a.status}" data-a="ficha:${a.id}"><b class="h num">${hora(a.inicio)}</b><b>${a.cliente_nome}</b><span class="sub">${listaServicos(a.itens)}</span><br>
    <span class="selo ${a.status === "pendente" ? "pend" : a.status === "atendido" ? "bom" : ""}">${STATUS[a.status]}</span> ${faltaAvisar(a) ? html`<span class="selo falta">Falta avisar</span>` : ""}</button>`;
}

/* ---------- Ficha ---------- */
function ficha(id) {
  const a = achar(id);
  if (!a) return;
  if (a.tipo === "bloqueio") {
    abrirJanela("Horário bloqueado", html`<p>${app.nomes()[a.prof]}, ${diaCurto(a.data)}, das ${hora(a.inicio)} às ${hora(a.fim)}</p><p class="sub">${a.obs}</p><p class="erro" role="alert"></p>
      <div class="acoes"><button class="go larga" data-a="liberar">Liberar horário</button></div>`, {
      liberar: async () => { await pedir("/api/bloqueios/apagar", { id: a.id }); fecharJanela(); avisar("Horário liberado."); app.redesenhar(); },
    });
    return;
  }
  const t = totais(a.itens, a.desconto, a.desconto_tipo), vivo = a.status === "pendente" || a.status === "confirmado", chegou = a.data <= hoje(), falta = faltaAvisar(a);
  const mudar = (status, dizer) => async () => {
    const n = await pedir("/api/status", { id: a.id, versao: a.versao, status });
    trocar(n);
    if (faltaAvisar(n) && status !== "atendido") return aviso(n.id, dizer);
    fecharJanela(); avisar(dizer); app.redesenhar();
  };
  abrirJanela(a.cliente_nome, html`<p><b>${diaCurto(a.data)}, ${hora(a.inicio)} às ${hora(a.fim)}</b> com ${app.nomes()[a.prof]}</p>
    <p><span class="selo ${a.status === "pendente" ? "pend" : a.status === "atendido" ? "bom" : ""}">${STATUS[a.status]}</span> ${falta ? html`<span class="selo falta">Falta avisar</span>` : ""}${a.origem === "link" ? html` <span class="sub">Marcado pelo link${a.conta_email ? `, conta ${a.conta_email}` : ""}</span>` : ""}</p>
    <div style="margin:12px 0">${a.itens.map((i) => html`<p class="fila pontas"><span>${i.q > 1 ? `${i.q}x ` : ""}${i.nome} <span class="sub">(${i.min * i.q} min)</span></span><span class="num">${i.preco == null ? "a definir" : reais(i.preco * i.q)}</span></p>`)}
    ${t.desconto ? html`<p class="fila pontas"><span>Desconto</span><span class="num">- ${reais(t.desconto)}</span></p>` : ""}<p class="fila pontas"><b>Total</b><b class="num">${totalTexto(t)}</b></p></div>
    <p class="sub linhas">${[telefoneTexto(a.tel), a.numero, a.pagamento, a.obs].filter(Boolean).join("\n")}</p><p class="erro" role="alert"></p>
    <div class="acoes">
      ${falta ? html`<button class="go larga" data-a="avisar">Avisar o cliente da mudança</button>` : ""}
      ${a.status === "pendente" ? html`<button class="${falta ? "" : "go"}" data-a="confirmar">Confirmar</button>` : ""}
      ${vivo && chegou ? html`<button class="${a.status === "confirmado" && !falta ? "go" : ""}" data-a="atendido">Atendido</button>` : ""}
      ${vivo ? html`<button data-a="editar">Editar ou remarcar</button>` : a.status === "atendido" ? html`<button data-a="editar">Editar</button>` : ""}
      ${a.tel ? html`<a class="bt" target="_blank" rel="noopener" href="${linkWhats(a.tel, vivo && a.data >= hoje() ? textoLembrete(a, app.base.nome, app.nomes()) : `Oi, ${a.cliente_nome}!`)}">WhatsApp</a>` : ""}
      ${vivo && chegou ? html`<button data-a="faltou">Não veio</button>` : ""}
      ${vivo ? html`<button data-a="cancelar">Cancelar horário</button>` : html`<button data-a="reabrir">${a.status === "atendido" ? "Desfazer atendido" : "Reabrir"}</button>`}
    </div>`, {
    avisar: () => aviso(a.id),
    confirmar: mudar("confirmado", "Horário confirmado."), atendido: mudar("atendido", "Marcado como atendido."),
    faltou: mudar("faltou", "Marcado que não veio. O horário ficou livre."), reabrir: mudar("confirmado", "Horário reaberto."),
    editar: () => { fecharJanela(); abrirFormulario(a); app.ir("orcamento"); },
    cancelar: (_, b) => {
      if (!b.dataset.certeza) { b.dataset.certeza = "1"; b.textContent = "Toque de novo para cancelar"; b.classList.add("go"); return undefined; }
      return mudar("cancelado", "Horário cancelado. A vaga ficou livre.")();
    },
  });
}
const trocar = (n) => { lista = lista.map((x) => (x.id === n.id ? n : x)); avisos = avisos.filter((x) => x.id !== n.id).concat(faltaAvisar(n) ? n : []); };

/* ---------- Aviso de mudança: a mensagem pronta abre logo depois da edição ---------- */
export function mostrarAviso(a, ap, dizer) { app = ap; trocar(a); aviso(a.id, dizer); }
function aviso(id, dizer = "") {
  const a = achar(id);
  if (!a) return;
  const texto = textoAviso(a, app.base.nome, app.nomes());
  abrirJanela(`Avisar ${a.cliente_nome}`, html`${dizer ? html`<p style="margin-bottom:10px">${dizer}</p>` : ""}<p class="caixa linhas">${texto}</p>
    ${a.tel ? "" : html`<p class="sub" style="margin-top:10px">Este cliente está sem WhatsApp. Avise de outro jeito e toque em "Já avisei".</p>`}<p class="erro" role="alert"></p>
    <div class="acoes">${a.tel ? html`<a class="bt go larga" data-a="abriu" target="_blank" rel="noopener" href="${linkWhats(a.tel, texto)}">Abrir no WhatsApp</a>` : html`<button class="larga" data-a="copiar">Copiar mensagem</button>`}
    <button data-a="avisei">Já avisei</button><button data-a="fechar">Avisar depois</button></div>`, {
    abriu: (_, b) => { b.classList.remove("go"); b.parentElement.querySelector("[data-a=avisei]").classList.add("go"); },
    copiar: () => copiar(texto, "Mensagem copiada."),
    avisei: async () => { trocar(await pedir("/api/avisado", { id: a.id, versao: a.versao })); avisar("Cliente avisado."); fecharJanela(); },
  }, () => app.redesenhar());
}

/* ---------- Lembretes do dia: um toque abre a mensagem pronta de cada cliente ---------- */
function lembretes() {
  const l = contam(lista.filter((a) => a.data === dia)).filter((a) => a.status !== "atendido" && (a.data > hoje() || a.inicio > agora().min));
  abrirJanela(`Lembretes de ${diaCurto(dia)}`, html`<p class="sub">Toque em cada cliente para abrir a mensagem pronta no WhatsApp. Nada é enviado sozinho.</p>
    <div style="margin-top:12px">${l.length ? l.map((a) => html`<div class="item"><b>${hora(a.inicio)} ${a.cliente_nome}</b> <span class="sub">com ${app.nomes()[a.prof]}</span>
      <div class="fila">${a.tel ? html`<a class="bt ${a.lembrado ? "" : "go"}" data-a="lembrar:${a.id}" target="_blank" rel="noopener" href="${linkWhats(a.tel, textoLembrete(a, app.base.nome, app.nomes()))}">${a.lembrado ? "Lembrar de novo" : "Lembrar"}</a>` : html`<span class="sub">Sem WhatsApp</span>`}
      <span class="sub">${a.lembrado ? "Mensagem já aberta" : ""}</span></div></div>`) : html`<p>Ninguém para lembrar neste dia.</p>`}</div>`, {
    lembrar: async (id, b) => { await pedir("/api/lembrado", { id }); achar(id).lembrado = Date.now(); b.classList.remove("go"); b.textContent = "Lembrar de novo"; b.nextElementSibling.textContent = "Mensagem já aberta"; },
  });
}

/* ---------- Bloqueio ---------- */
function bloquear() {
  const ps = app.base.profs, ts = ps.map((p) => turno(p, dia)).filter(Boolean);
  const abre = ts.length ? Math.min(...ts.map((t) => t.abre)) : 540, fecha = ts.length ? Math.max(...ts.map((t) => t.fecha)) : 1140;
  abrirJanela(`Bloquear ${diaCurto(dia)}`, html`<form id="bloqueio"><div class="campos">
    <label>Quem<select name="prof">${opcoes([["", ps.length === 2 ? "Os dois" : "Todos"], ...ps.map((p) => [p.id, p.nome])], "")}</select></label>
    <label>Motivo<input name="motivo" maxlength="60" placeholder="Folga, médico..."></label>
    <label>De<input name="de" type="time" required value="${hora(abre)}"></label><label>Até<input name="ate" type="time" required value="${hora(fecha)}"></label></div>
    <p class="sub" style="margin-top:10px">Do jeito que abriu, bloqueia o dia inteiro.</p><p class="erro" role="alert"></p><div class="acoes"><button class="go larga">Bloquear</button></div></form>`, {
    enviar_bloqueio: async (f) => {
      await pedir("/api/bloqueios", { prof: f.prof, data: dia, inicio: lerHora(f.de), fim: lerHora(f.ate), motivo: f.motivo });
      fecharJanela(); avisar("Horário bloqueado."); app.redesenhar();
    },
  });
}

export const agenda = {
  abrir,
  acoes: {
    dia: async (d) => {
      irParaDia(d); await app.redesenhar();
      if (matchMedia("(max-width:899px)").matches) document.querySelector("#do-dia")?.scrollIntoView({ behavior: "smooth" });
    },
    mes: (n) => { mes = somarMes(mes, +n); dia = mes === hoje().slice(0, 7) ? hoje() : `${mes}-01`; return app.redesenhar(); },
    novo: () => { abrirFormulario(null, { data: dia >= hoje() ? dia : "" }); app.ir("orcamento"); },
    ficha, bloquear, lembretes, aviso: (id) => aviso(id),
  },
};
