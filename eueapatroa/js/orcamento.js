/* Orçamento: serviços, tempo e preço de cada item, desconto, horário e lista de salvos */
import {
  hoje, somarDias, turno, diaCurto, hora, lerHora, reais, precoTexto, lerNumero, lerCentavos, totais, totalTexto, listaServicos,
  telefoneTexto, linkWhats, textoOrcamento, faltaAvisar, avisoFora, GRUPOS, PAGAMENTOS,
} from "./comum.js";
import { $, html, por, pedir, avisar, abrirJanela, fecharJanela, apertado, opcoes, marcado } from "./ui.js";
import { irParaDia, mostrarAviso } from "./agenda.js";
import { prepararPdf, pdfOrcamento } from "./pdf.js";

let app, salvos = [], clientes = [], depois2h = [], F = vazio(), vez = 0;

function vazio() {
  return { id: "", versao: 0, numero: "", tipo: "", itens: [], prof: "", data: "", inicio: null, extra: false, cliente: "", nome: "", tel: "", desconto: "", desconto_tipo: "%", pagamento: PAGAMENTOS[0], obs: "", grupo: GRUPOS[0], original: null, dica: "" };
}
const reaisCampo = (c) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ",").replace(",00", ""));
const numeroCampo = (n) => (n ? String(n).replace(".", ",") : "");

// Abre um registro para editar, ou um formulário novo com o que já se sabe (dia, cliente)
export function abrirFormulario(a, comeco = {}) {
  F = { ...vazio(), ...comeco };
  if (!a) return;
  F = {
    ...F, id: a.id, versao: a.versao, numero: a.numero, tipo: a.tipo, itens: a.itens.map((i) => ({ ...i })), prof: a.prof, data: a.tipo === "horario" ? a.data : "",
    inicio: a.inicio, cliente: a.cliente, nome: a.cliente_nome, tel: telefoneTexto(a.tel), obs: a.obs, pagamento: a.pagamento || PAGAMENTOS[0],
    desconto: a.desconto_tipo === "%" ? numeroCampo(a.desconto) : a.desconto ? reaisCampo(a.desconto) : "", desconto_tipo: a.desconto_tipo,
    original: a.tipo === "horario" ? { prof: a.prof, data: a.data, inicio: a.inicio } : null,
  };
}
const desconto = () => (F.desconto_tipo === "%" ? lerNumero(F.desconto) : lerCentavos(F.desconto)) || 0;
const conta = () => totais(F.itens, desconto(), F.desconto_tipo);

async function abrir(a) {
  app = a;
  prepararPdf();
  [salvos, clientes] = await Promise.all([pedir("/api/orcamentos"), pedir("/api/clientes")]);
  return html`<div class="fila pontas" style="margin-bottom:16px"><h2>${F.tipo === "horario" ? `Editar horário de ${F.nome}` : F.numero ? `Orçamento ${F.numero}` : "Novo orçamento"}</h2>${F.id ? html`<button data-a="limpar">Sair da edição</button>` : ""}</div>
  <form id="orc" novalidate><div class="orc"><div>
    <section class="bloco"><h3>Tipos de corte e serviços</h3><div id="servicos">${servicos()}</div></section>
    <section class="bloco"><h3>Itens</h3><div id="itens">${itens()}</div></section>
    <section class="bloco"><h3>Com quem</h3><div class="fila" id="quem">${quem()}</div></section>
    <section class="bloco"><h3>Dia</h3><div id="dias">${dias()}</div></section>
    <section class="bloco"><h3>Horário</h3><div id="horas"></div><p id="passa" class="caixa" role="status" style="margin-top:12px" hidden></p></section></div>
  <div><h3>Cliente</h3><div class="campos"><label>Nome<input name="nome" maxlength="60" autocomplete="off" list="lista-clientes" value="${F.nome}"></label>
      <label>WhatsApp com DDD<input name="tel" type="tel" maxlength="20" autocomplete="off" placeholder="(85) 90000-0000" value="${F.tel}"></label></div>
    <datalist id="lista-clientes">${clientes.map((c) => html`<option value="${c.nome}">${telefoneTexto(c.tel)}</option>`)}</datalist><p class="sub" id="dica" style="margin-top:8px">${F.dica}</p>
    <h3 style="margin-top:22px">Desconto e pagamento</h3><div class="campos" style="grid-template-columns:1fr 1fr"><label>Desconto<input name="desconto" inputmode="decimal" autocomplete="off" value="${F.desconto}"></label>
      <label>Em<select name="desconto_tipo">${opcoes([["%", "%"], ["R$", "R$"]], F.desconto_tipo)}</select></label></div>
    <div class="campos" style="margin-top:12px"><label>Pagamento<select name="pagamento">${opcoes(PAGAMENTOS.map((p) => [p, p]), F.pagamento)}</select></label>
      <label>Observação<input name="obs" maxlength="300" value="${F.obs}"></label></div>
    <div class="caixa" id="total" style="margin-top:16px">${total()}</div><p class="erro" role="alert" style="margin:12px 0"></p>
    <div class="acoes" style="margin-top:12px"><button class="go larga">${F.tipo === "horario" ? "Salvar mudança" : "Marcar horário"}</button>${F.tipo === "horario" ? "" : html`<button type="button" class="larga" data-a="guardar">Salvar só o orçamento</button>`}
      <button type="button" class="leve larga" data-a="limpar">${F.id ? "Sair sem salvar" : "Limpar"}</button></div></div></div></form>
  <h2 style="margin:36px 0 14px">Orçamentos salvos</h2>${salvos.length ? salvos.map((o) => html`<button class="item" data-a="salvo:${o.id}"><b>${o.numero}</b> ${o.cliente_nome}, <b>${totalTexto(totais(o.itens, o.desconto, o.desconto_tipo))}</b><br><span class="sub">${listaServicos(o.itens)}</span></button>`) : html`<p class="sub">Nenhum orçamento guardado. Quem ainda não escolheu o horário fica aqui.</p>`}`;
}

/* ---------- Partes que se redesenham sozinhas ---------- */
const servicos = () => html`<div class="abas">${GRUPOS.map((g) => html`<button type="button" data-a="grupo:${g}" ${apertado(g === F.grupo)}>${g}</button>`)}</div>
  <div class="servs">${app.base.servicos.filter((s) => s.grupo === F.grupo).map((s) => html`<button type="button" data-a="servico:${s.id}" ${apertado(F.itens.some((i) => i.id === s.id))}>${s.nome}<small>${s.min} min, ${precoTexto(s.preco)}</small></button>`)}</div>`;
const itens = () => (F.itens.length ? F.itens.map((i, n) => html`<div class="linha-item"><b>${i.nome}</b><span class="fila qtd"><button type="button" data-a="menos:${n}" aria-label="${i.q > 1 ? "Diminuir" : "Tirar"} ${i.nome}">${i.q > 1 ? "−" : "×"}</button><b class="num">${i.q}</b><button type="button" data-a="mais:${n}" aria-label="Aumentar ${i.nome}">+</button></span>
    <label>Tempo (min)<input type="number" inputmode="numeric" min="5" max="480" data-item="${n}" data-campo="min" value="${i.min || ""}"></label>
    <label>Preço (R$)<input inputmode="decimal" autocomplete="off" placeholder="a definir" data-item="${n}" data-campo="preco" value="${reaisCampo(i.preco)}"></label></div>`) : html`<p class="sub">Toque nos serviços para colocar no orçamento.</p>`);
const quem = () => [["", "Tanto faz"], ...app.base.profs.map((p) => [p.id, p.nome])].map(([id, n]) => html`<button type="button" data-a="prof:${id}" ${apertado(F.prof === id)}>${n}</button>`);
function dias() {
  const ds = [], abre = (d) => app.base.profs.some((p) => (!F.prof || p.id === F.prof) && turno(p, d));
  for (let i = 0; ds.length < 14 && i < 60; i++) { const d = somarDias(hoje(), i); if (abre(d)) ds.push(d); }
  if (F.data && !ds.includes(F.data)) { ds.push(F.data); ds.sort(); }
  return html`<div class="dias">${ds.map((d) => html`<button type="button" data-a="data:${d}" ${apertado(d === F.data)}>${d === hoje() ? "hoje" : diaCurto(d).slice(0, 3)}<br>${d.slice(8)}/${d.slice(5, 7)}</button>`)}</div>
    <label style="max-width:220px;margin-top:6px">Outro dia<input type="date" name="outro" min="${hoje()}" value="${F.data}"></label>`;
}
function total() {
  const t = conta();
  return html`${t.desconto ? html`<p>Subtotal ${reais(t.subtotal)}</p><p>Desconto ${reais(t.desconto)}</p>` : ""}<p class="grande num">${t.aDefinir && !t.total ? "A definir" : reais(t.total)}</p>
    <p class="sub">${t.min} minutos de atendimento${t.aDefinir ? ". Há item com preço a definir" : ""}</p>`;
}
// Horários livres vêm do servidor e se recalculam a cada mudança de tempo, dia ou profissional
async function horas() {
  const el = $("#horas"), min = conta().min, minha = ++vez;
  if (!el) return;
  if (!min || !F.data) { passa(); por(el, html`<p class="sub">Escolha os serviços e o dia para ver os horários livres.</p>`); return; }
  let l, tarde;
  const q = `/api/livres?data=${F.data}&prof=${F.prof}&min=${min}&fora=${F.id}`;
  try { [l, tarde] = await Promise.all([pedir(q), pedir(`${q}&depois=1`)]); } catch (e) { if (minha === vez) por(el, html`<p class="sub">${e.message}</p>`); return; }
  if (minha !== vez) return;
  // Editando: a hora que já é do cliente continua disponível, mesmo que o dia já tenha começado
  const o = F.original;
  if (o && o.data === F.data && o.prof === F.prof && !l.includes(o.inicio)) l = [...l, o.inicio].sort((a, b) => a - b);
  depois2h = tarde.filter((h) => !l.includes(h));
  if (!F.extra && !l.includes(F.inicio) && !depois2h.includes(F.inicio)) F.inicio = null;
  const parte = (nome, x) => (x.length ? html`<h4>${nome}</h4>${x.map((h) => html`<button type="button" class="num" data-a="hora:${h}" ${apertado(h === F.inicio)}>${hora(h)}</button>`)}` : "");
  const lista = F.extra ? html`<label style="max-width:220px">Hora de começar<input type="time" name="hora_extra" value="${F.inicio == null ? "" : hora(F.inicio)}"></label>
      <p class="sub" style="margin-top:8px">Vale antes de abrir, depois de fechar, no almoço ou em dia fechado.</p>` : l.length || depois2h.length ? html`<div class="horas">${parte("Manhã", l.filter((h) => h < 720))}${parte("Tarde e noite", l.filter((h) => h >= 720))}${parte("Passa do horário de fechar", depois2h)}</div>` : html`<p class="sub">Não há horário livre para ${min} minutos neste dia. Escolha outro dia ou outra pessoa.</p>`;
  por(el, html`${lista}<label class="abre-dia" style="margin-top:8px"><input type="checkbox" name="extra" ${marcado(F.extra)}> Digitar outra hora, fora do horário</label>`);
  passa();
}
// Avisa na hora que o atendimento escolhido passa do horário; dá para marcar mesmo assim
function passa() {
  const el = $("#passa"), t = F.inicio == null || !F.data ? "" : avisoFora(app.base.profs.filter((p) => !F.prof || p.id === F.prof), F.data, F.inicio, conta().min);
  if (!el) return;
  el.hidden = !t;
  el.textContent = t ? `${t} Se precisar, pode marcar assim mesmo.` : "";
}
function atualizar(...partes) {
  const f = { servicos, itens, quem, dias, total };
  for (const p of partes) {
    const rolagem = $(`#${p} .dias, #${p} .abas`)?.scrollLeft;
    por($(`#${p}`), f[p]());
    const nova = $(`#${p} .dias, #${p} .abas`);
    if (nova && rolagem) nova.scrollLeft = rolagem;
  }
}
let espera;
const horasLogo = () => { clearTimeout(espera); espera = setTimeout(horas, 250); };

function depois(tela) {
  horas();
  const f = $("#orc", tela);
  f.addEventListener("input", (e) => {
    const { name, value, dataset: d } = e.target;
    if (d.item) {
      const i = F.itens[d.item];
      if (d.campo === "min") { i.min = Math.max(0, Math.round(Number(value)) || 0); horasLogo(); } else i.preco = lerCentavos(value);
    } else if (name === "extra") { F.extra = e.target.checked; F.inicio = null; horas(); } else if (name === "hora_extra") { F.inicio = lerHora(value); passa(); } else if (name === "outro") { if (value) { F.data = value; atualizar("dias"); horas(); } } else if (name) {
      F[name] = value;
      if (name === "nome") escolheuCliente(value);
    }
    por($("#total"), total());
  });
}
function escolheuCliente(nome) {
  const c = clientes.find((x) => x.nome.toLowerCase() === nome.trim().toLowerCase());
  const antes = F.cliente;
  F.cliente = c ? c.id : "";
  if (!c) { if (antes) { F.dica = ""; $("#dica").textContent = ""; } return; }
  if (c.tel && (!F.tel || antes !== c.id)) { F.tel = telefoneTexto(c.tel); $("[name=tel]").value = F.tel; }
  if (antes !== c.id) dicaDeTempo(c.id);
}
// O tempo muda de cabelo para cabelo: mostra quanto levou das últimas vezes
async function dicaDeTempo(id) {
  try {
    const c = await pedir(`/api/cliente?id=${id}`), u = c.historico.filter((a) => a.status === "atendido").slice(0, 3);
    if (F.cliente !== id) return;
    F.dica = [u.length ? `Últimos tempos: ${u.map((a) => `${listaServicos(a.itens)}, ${a.fim - a.inicio} min`).join("; ")}.` : "", c.obs].filter(Boolean).join(" ");
    if ($("#dica")) $("#dica").textContent = F.dica;
  } catch { /* é só uma ajuda; sem ela o orçamento segue */ }
}

/* ---------- Salvar ---------- */
async function salvar(tipo) {
  const falta = (t) => { throw new Error(t); };
  if (!F.itens.length) falta("Escolha pelo menos um tipo de corte ou serviço.");
  if (F.itens.some((i) => !(i.min >= 5))) falta("Coloque o tempo de cada serviço, com pelo menos 5 minutos.");
  if (F.desconto.trim() && lerNumero(F.desconto) == null) falta("Confira o desconto.");
  if (!F.nome.trim()) falta("Escreva o nome do cliente.");
  if (tipo === "horario" && (!F.data || F.inicio == null)) falta("Escolha o dia e o horário, ou salve só o orçamento.");
  let a;
  try {
    a = await pedir("/api/atendimentos", {
      id: F.id || undefined, versao: F.versao, tipo, itens: F.itens, desconto: desconto(), desconto_tipo: F.desconto_tipo, pagamento: F.pagamento, obs: F.obs,
      cliente: { id: F.cliente, nome: F.nome, tel: F.tel }, prof: F.prof, data: F.data, inicio: F.inicio, extra: F.extra || depois2h.includes(F.inicio),
    });
  } catch (e) { if (e.codigo === 409) horas(); throw e; }
  F = vazio();
  if (tipo === "orcamento") { avisar(`${a.numero} salvo para ${a.cliente_nome}.`); await app.redesenhar(); salvo(a.id); return; }
  irParaDia(a.data);
  app.ir("agenda");
  if (faltaAvisar(a)) mostrarAviso(a, app, "Mudança salva. Agora avise o cliente.");
  else avisar(`${a.cliente_nome}: ${diaCurto(a.data)} às ${hora(a.inicio)}, com ${app.nomes()[a.prof]}.`);
}

function salvo(id) {
  const o = salvos.find((x) => x.id === id);
  if (!o) return;
  const t = totais(o.itens, o.desconto, o.desconto_tipo);
  abrirJanela(o.numero, html`<p><b>${o.cliente_nome}</b> <span class="sub">${telefoneTexto(o.tel)}</span></p>
    <div style="margin:12px 0">${o.itens.map((i) => html`<p class="fila pontas"><span>${i.q > 1 ? `${i.q}x ` : ""}${i.nome}</span><span class="num">${i.preco == null ? "a definir" : reais(i.preco * i.q)}</span></p>`)}${t.desconto ? html`<p class="fila pontas"><span>Desconto</span><span class="num">- ${reais(t.desconto)}</span></p>` : ""}
    <p class="fila pontas"><b>Total</b><b class="num">${totalTexto(t)}</b></p></div><p class="sub linhas">${[o.pagamento, o.obs].filter(Boolean).join("\n")}</p><p class="erro" role="alert"></p>
    <div class="acoes"><button class="go larga" data-a="marcar">Abrir e marcar horário</button><button data-a="pdf">Gerar PDF</button>
      <a class="bt" target="_blank" rel="noopener" href="${linkWhats(o.tel, textoOrcamento(o, app.base.nome))}">WhatsApp</a><button class="larga" data-a="apagar">Apagar orçamento</button></div>`, {
    marcar: () => { abrirFormulario(o); fecharJanela(); return app.redesenhar().then(() => scrollTo(0, 0)); },
    pdf: () => pdfOrcamento(o, app.base),
    apagar: async (_, b) => {
      if (!b.dataset.certeza) { b.dataset.certeza = "1"; b.textContent = "Toque de novo para apagar"; b.classList.add("go"); return; }
      await pedir("/api/orcamentos/apagar", { id: o.id });
      if (F.id === o.id) F = vazio();
      fecharJanela(); avisar("Orçamento apagado."); app.redesenhar();
    },
  });
}

export const orcamento = {
  abrir, depois,
  acoes: {
    grupo: (g) => { F.grupo = g; atualizar("servicos"); },
    servico: (id) => {
      const n = F.itens.findIndex((i) => i.id === id), s = app.base.servicos.find((x) => x.id === id);
      if (n >= 0) F.itens.splice(n, 1); else F.itens.push({ id, nome: s.nome, min: s.min, preco: s.preco, q: 1 });
      atualizar("servicos", "itens", "total"); horas();
    },
    menos: (n) => { if (--F.itens[n].q < 1) F.itens.splice(n, 1); atualizar("servicos", "itens", "total"); horas(); },
    mais: (n) => { F.itens[n].q++; atualizar("itens", "total"); horas(); },
    prof: (p) => { F.prof = p; atualizar("quem", "dias"); horas(); },
    data: (d) => { F.data = d; atualizar("dias"); horas(); },
    hora: (h) => { F.inicio = +h; for (const b of document.querySelectorAll("#horas button")) b.setAttribute("aria-pressed", b.dataset.a === `hora:${h}`); passa(); },
    limpar: () => { F = vazio(); app.redesenhar().then(() => scrollTo(0, 0)); },
    guardar: () => salvar("orcamento"),
    enviar_orc: () => salvar("horario"),
    salvo,
  },
};
