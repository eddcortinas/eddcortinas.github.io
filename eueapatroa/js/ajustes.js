/* Ajustes: barbearia, profissionais, serviços, link do cliente e acessos */
import { hora, lerHora, lerNumero, lerCentavos, telefoneTexto, linkWhats, GRUPOS } from "./comum.js";
import { $, html, por, pedir, abrirJanela, avisar, copiar, opcoes, marcado, apertado } from "./ui.js";

const DIAS = [[1, "Segunda"], [2, "Terça"], [3, "Quarta"], [4, "Quinta"], [5, "Sexta"], [6, "Sábado"], [0, "Domingo"]];
let app, R = null, de = "", acessos = []; // de = de quem é o horário na tela ("" = os dois); // R = rascunho, guardado ao trocar de tela até salvar
const link = () => `(o link de verdade aparece aqui depois de publicar)`;
const preco = (c) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));

const emTexto = (m) => (m == null ? "" : hora(m));
// Os 7 dias em campos de texto; o dia fechado já traz um horário para quando for aberto
function semana(h) {
  const modelo = Object.values(h)[0] || { abre: 540, fecha: 1140, almoco_de: 720, almoco_ate: 780 };
  return [0, 1, 2, 3, 4, 5, 6].map((d) => { const t = h[d] || modelo; return { aberto: !!h[d], abre: emTexto(t.abre), fecha: emTexto(t.fecha), almoco: t.almoco_de != null, de: emTexto(t.almoco_de ?? 720), ate: emTexto(t.almoco_ate ?? 780) }; });
}
function rascunho() {
  const b = app.base;
  return {
    nome: b.nome, whatsapp: telefoneTexto(b.whatsapp), intervalo: String(b.intervalo),
    profs: b.profs.map((p) => ({ id: p.id, nome: p.nome, semana: semana(p.horario), comissao: p.comissao == null ? "" : String(p.comissao).replace(".", ",") })),
    servicos: b.servicos.map((s) => ({ id: s.id, grupo: s.grupo, nome: s.nome, min: String(s.min), preco: preco(s.preco) })),
  };
}
/* Horário por dia. Em "Os dois", o que muda vale para todos; campo que está diferente entre eles aparece vazio. */
const naTela = () => R.profs.filter((p) => !de || p.id === de);
function horarios() {
  const ps = naTela();
  return html`<div class="abas" role="group" aria-label="De quem é o horário">${[["", R.profs.length === 2 ? "Os dois" : "Todos"], ...R.profs.map((p) => [p.id, p.nome])].map(([id, n]) => html`<button type="button" data-a="de:${id}" ${apertado(de === id)}>${n}</button>`)}</div>
    ${DIAS.map(([d, nome]) => {
      const ts = ps.map((p) => p.semana[d]), abertos = ts.filter((t) => t.aberto).length, igual = (k) => ts.every((t) => t[k] === ts[0][k]);
      const almocos = ts.filter((t) => t.almoco).length, pausa = (t) => (t.almoco ? `almoço ${t.de} às ${t.ate}` : "sem almoço");
      const campos = (l) => html`<div class="horas-dia">${l.map(([k, n]) => html`<label>${n}<input type="time" data-hora="${d}.${k}" value="${igual(k) ? ts[0][k] : ""}" aria-label="${nome}, ${n}"></label>`)}</div>`;
      const difere = abertos && (abertos < ts.length || !igual("abre") || !igual("fecha") || !igual("almoco") || (almocos && !(igual("de") && igual("ate"))));
      return html`<div class="dia-aj"><label class="abre-dia"><input type="checkbox" data-dia="${d}" ${marcado(abertos === ts.length)}> <b>${nome}</b> ${abertos ? "" : html`<span class="sub">Fechado</span>`}</label>
        ${difere ? html`<p class="sub">Diferente entre ${ps.map((p) => p.nome).join(" e ")}: ${ps.map((p, i) => `${p.nome} ${ts[i].aberto ? `${ts[i].abre} às ${ts[i].fecha}, ${pausa(ts[i])}` : "fechado"}`).join("; ")}. O que mudar aqui vale para os dois.</p>` : ""}
        ${abertos === ts.length ? html`${campos([["abre", "Abre"], ["fecha", "Fecha"]])}<label class="abre-dia"><input type="checkbox" data-almoco="${d}" aria-label="${nome}, pausa para o almoço" ${marcado(almocos === ts.length)}> Pausa para o almoço ${almocos ? "" : html`<span class="sub">Sem pausa</span>`}</label>
          ${almocos === ts.length ? campos([["de", "Almoço de"], ["ate", "Almoço até"]]) : ""}` : ""}<div data-repetir="${d}" role="status"></div></div>`;
    })}`;
}
// Depois de mexer num dia, pergunta se o mesmo horário vale para os outros
function perguntar(d) {
  for (const el of document.querySelectorAll("[data-repetir]")) {
    const este = el.dataset.repetir === String(d) && naTela().every((p) => p.semana[d].aberto);
    if (!este) por(el, ""); else if (!el.firstElementChild) por(el, html`<div class="caixa" style="margin-top:12px"><p><b>Repetir o horário de ${DIAS.find(([x]) => x === +d)[1].toLowerCase()} nos outros dias?</b></p>
      <div class="acoes" style="margin-top:10px"><button type="button" class="go larga" data-a="repetir:${d}">Sim, nos dias abertos</button><button type="button" data-a="repetirTodos:${d}">Sim, em todos</button><button type="button" data-a="naoRepetir">Não</button></div></div>`);
  }
}
function repetir(d, todos) {
  for (const p of naTela()) p.semana = p.semana.map((t) => (t.aberto || todos ? { ...p.semana[d] } : t));
  por($("#horarios"), horarios());
  avisar("Horário repetido. Toque em Salvar ajustes.");
}
const servicos = () => html`${GRUPOS.map((g) => { const l = R.servicos.map((s, i) => [s, i]).filter(([s]) => s.grupo === g); return l.length ? html`<h3 style="margin:22px 0 6px">${g}</h3>${l.map(([s, i]) => html`<div class="serv-aj">
    <label class="nome">Serviço<input data-c="servicos.${i}.nome" maxlength="60" value="${s.nome}"></label><label class="nome">Grupo<select data-c="servicos.${i}.grupo">${opcoes(GRUPOS.map((x) => [x, x]), s.grupo)}</select></label>
    <label>Minutos<input type="number" inputmode="numeric" min="5" max="480" data-c="servicos.${i}.min" value="${s.min}"></label><label>Preço (R$)<input inputmode="decimal" autocomplete="off" placeholder="a definir" data-c="servicos.${i}.preco" value="${s.preco}"></label>
    <button type="button" data-a="tirar:${i}" aria-label="Tirar ${s.nome || "serviço"}">×</button></div>`)}` : ""; })}`;

async function abrir(a) {
  app = a;
  R ||= rascunho();
  acessos = await pedir("/api/acessos");
  return html`<h2>Ajustes</h2>
  <section class="caixa" style="margin:16px 0 26px"><h3>Link para o cliente marcar</h3><p class="linhas" style="overflow-wrap:anywhere">${link()}</p><div class="fila" style="margin-top:12px"><button class="go" data-a="copiarLink">Copiar link</button>
    <a class="bt" target="_blank" rel="noopener" href="${linkWhats("", `Marque o seu horário na ${app.base.nome}: ${link()}`)}">WhatsApp</a><button data-a="abrirCliente">Abrir</button></div></section>
  <form id="ajustes" novalidate><h3>Barbearia</h3><div class="campos bloco"><label>Nome<input data-c="nome" maxlength="50" value="${R.nome}"></label><label>WhatsApp da barbearia<input data-c="whatsapp" type="tel" maxlength="20" value="${R.whatsapp}"></label>
      <label>Oferecer horário a cada (min)<input type="number" inputmode="numeric" min="5" max="120" data-c="intervalo" value="${R.intervalo}"></label></div>
    <div class="orc" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:26px">${R.profs.map((p, i) => html`<fieldset><h3>${p.nome}</h3><div class="campos" style="grid-template-columns:1fr 1fr"><label>Nome<input data-c="profs.${i}.nome" maxlength="30" value="${p.nome}"></label>
      <label>Comissão (%)<input inputmode="decimal" autocomplete="off" placeholder="a definir" data-c="profs.${i}.comissao" value="${p.comissao}"></label></div></fieldset>`)}</div>
    <h2 style="margin-top:32px">Horário de cada dia</h2><p class="sub" style="margin:4px 0 12px">Mude para os dois de uma vez ou escolha só uma pessoa. Em cada dia, marque se tem pausa para o almoço. Os horários já marcados não mudam.</p>
    <div id="horarios">${horarios()}</div>
    <h2 style="margin-top:32px">Serviços</h2><p class="sub">Preço vazio aparece como "a definir". Mudar um preço aqui não altera os horários já marcados.</p>
    <div id="servicos">${servicos()}</div><button type="button" style="margin-top:12px" data-a="novoServico">Adicionar serviço</button>
    <div class="salvar"><p class="erro" role="alert"></p><button class="go" style="width:100%;max-width:360px">Salvar ajustes</button></div></form>
  <section style="margin-top:34px"><h2>Acessos</h2><p class="sub" style="margin:4px 0 10px">Cada pessoa entra com a própria conta do Google. ${app.base.eu.dono ? "O convite é um link que liga a conta dela ao app. Vale uma vez, por 7 dias." : "Para trocar de conta, peça um convite ao dono do app."}</p>
    ${acessos.map((u) => html`<div class="item fila pontas"><span><b>${u.nome}</b><br><span class="sub">${u.email || "ainda sem conta"}</span></span>${app.base.eu.dono ? html`<button data-a="convite:${u.id}">${u.email ? "Trocar conta" : "Criar convite"}</button>` : ""}</div>`)}
    <button style="margin-top:20px" data-a="sair">Sair deste aparelho</button></section>`;
}
function depois(tela) {
  const f = $("#ajustes", tela);
  const mudou = (e) => {
    const { c, hora: h } = e.target.dataset;
    if (h) { const [d, k] = h.split("."); for (const p of naTela()) p.semana[d][k] = e.target.value; perguntar(d); }
    if (c) { const k = c.split("."), fim = k.pop(); k.reduce((o, n) => o[n], R)[fim] = e.target.value; }
  };
  f.addEventListener("input", mudou);
  f.addEventListener("change", (e) => {
    mudou(e);
    const { dia, almoco } = e.target.dataset, d = dia || almoco;
    if (d) { for (const p of naTela()) p.semana[d][dia ? "aberto" : "almoco"] = e.target.checked; por($("#horarios"), horarios()); $(`[data-${dia ? "dia" : "almoco"}="${d}"]`).focus(); perguntar(d); }
    if (/grupo$/.test(e.target.dataset.c || "")) por($("#servicos"), servicos());
  });
}
async function salvar() {
  const numero = (t, oque) => { if (!t.trim()) return null; const n = lerNumero(t); if (n == null) throw new Error(`Confira ${oque}.`); return n; };
  await pedir("/api/ajustes", {
    nome: R.nome, whatsapp: R.whatsapp, intervalo: Number(R.intervalo),
    profs: R.profs.map((p) => ({ id: p.id, nome: p.nome, horario: Object.fromEntries(p.semana.flatMap((t, d) => (t.aberto ? [[d, { abre: lerHora(t.abre), fecha: lerHora(t.fecha), almoco_de: t.almoco ? lerHora(t.de) ?? -1 : null, almoco_ate: t.almoco ? lerHora(t.ate) ?? -1 : null }]] : []))), comissao: numero(p.comissao, `a comissão de ${p.nome}`) })),
    servicos: R.servicos.map((s) => { numero(s.preco, `o preço de ${s.nome}`); return { id: s.id, grupo: s.grupo, nome: s.nome, min: Number(s.min), preco: lerCentavos(s.preco) }; }),
  });
  R = null;
  await app.recarregarBase();
  await app.redesenhar();
  avisar("Ajustes salvos.");
}
export const ajustes = {
  abrir, depois,
  acoes: {
    enviar_ajustes: salvar,
    abrirCliente: () => window.verPaginaDoCliente(),
    de: (id) => { de = id; por($("#horarios"), horarios()); },
    repetir: (d) => repetir(d, false), repetirTodos: (d) => repetir(d, true), naoRepetir: () => perguntar(-1),
    copiarLink: () => copiar(link(), "Link copiado."),
    tirar: (i) => { R.servicos.splice(+i, 1); por($("#servicos"), servicos()); },
    novoServico: () => { R.servicos.push({ id: "", grupo: GRUPOS.at(-1), nome: "", min: "30", preco: "" }); por($("#servicos"), servicos()); $(`[data-c="servicos.${R.servicos.length - 1}.nome"]`).focus(); },
    convite: async (id) => {
      const u = acessos.find((x) => x.id === id), { codigo } = await pedir("/api/acessos/convite", { id }), url = `(no teste o convite não funciona; depois de publicar, o link aparece aqui)`;
      abrirJanela(`Convite de ${u.nome}`, html`<p>Mande este link só para ${u.nome}. Quem abrir e entrar com o Google fica com esse acesso.</p><p class="caixa" style="margin-top:12px;overflow-wrap:anywhere">${url}</p>
        <div class="acoes"><button class="go" data-a="copiar">Copiar link</button><a class="bt" target="_blank" rel="noopener" href="${linkWhats("", `${u.nome}, entre na agenda com a sua conta do Google: ${url}`)}">WhatsApp</a></div>`, { copiar: () => copiar(url, "Convite copiado.") });
    },
    sair: async () => { await pedir("/api/sair", {}); R = null; location.reload(); },
  },
};
