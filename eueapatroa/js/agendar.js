/* Página do cliente: escolhe serviço, profissional, dia e hora livre. Não recebe nada sobre outros clientes. */
import { diaCurto, hora, precoTexto, totais, totalTexto, linkWhats, telefoneTexto, MESES, GRUPOS } from "./comum.js";
import { $, html, por, pedir, ligar, apertado, copiar, botaoGoogle, voltaDoGoogle } from "./ui.js";

const tela = $("#tela-cliente");
let D, dias = null, vez = 0;
const E = { servicos: [], prof: "", data: "", inicio: null };
const escolhidos = () => E.servicos.map((id) => ({ ...D.servicos.find((s) => s.id === id), q: 1 }));

// Os dois primeiros grupos são cortes: ficam juntos em "Cabelo"
const PARTES = [["Cabelo", GRUPOS.slice(0, 2)], ...GRUPOS.slice(2).map((g) => [g, [g]])];
const servicos = () => PARTES.map(([nome, gs]) => (D.servicos.some((s) => gs.includes(s.grupo)) ? html`<h3 style="margin:26px 0 8px">${nome}</h3>${gs.map((g) => grupo(g, gs.length > 1))}` : ""));
const grupo = (g, titulo) => { const l = D.servicos.filter((s) => s.grupo === g); return l.length ? html`${titulo ? html`<p class="sub" style="margin:12px 0 6px">${g}</p>` : ""}<div class="servs">${l.map((s) => html`<button type="button" data-a="servico:${s.id}" ${apertado(E.servicos.includes(s.id))}>${s.nome}<small>${s.min} min, ${precoTexto(s.preco)}</small></button>`)}</div>` : ""; };
// Como um orçamento: cada serviço escolhido, com o total e o tempo
function pedido() {
  const l = escolhidos(), t = totais(l);
  if (!l.length) return html`<p class="sub">Nada escolhido ainda.</p>`;
  return html`${l.map((s) => html`<div class="fila pontas" style="flex-wrap:nowrap;margin-bottom:6px"><span>${s.nome}</span><span class="fila" style="flex-wrap:nowrap"><span class="num">${precoTexto(s.preco)}</span><button type="button" data-a="servico:${s.id}" aria-label="Tirar ${s.nome}" style="width:44px;padding:0">×</button></span></div>`)}
    <p class="fila pontas" style="margin-top:10px"><b>Total</b><b class="num">${totalTexto(t)}</b></p><p class="sub">${t.min} minutos</p>`;
}
const quem = () => [["", "Tanto faz"], ...D.profs.map((p) => [p.id, p.nome])].map(([id, n]) => html`<button type="button" data-a="prof:${id}" ${apertado(E.prof === id)}>${n}</button>`);
function quando() {
  if (!E.servicos.length) return html`<p class="sub">Escolha o serviço para ver os dias e as horas livres.</p>`;
  if (!dias) return html`<p class="sub">Buscando os horários livres...</p>`;
  const l = Object.keys(dias).filter((d) => dias[d].length), h = dias[E.data] || [];
  if (!l.length) return html`<p class="sub">Não há horário livre nos próximos dias${E.prof ? " com essa pessoa. Tente \"Tanto faz\"" : ""}.</p>`;
  const parte = (n, x) => (x.length ? html`<h4>${n}</h4>${x.map((m) => html`<button type="button" class="num" data-a="hora:${m}" ${apertado(m === E.inicio)}>${hora(m)}</button>`)}` : "");
  return html`<div class="dias">${l.map((d) => html`<button type="button" data-a="data:${d}" ${apertado(d === E.data)}>${d === D.hoje ? "hoje" : diaCurto(d).slice(0, 3)}<br>${d.slice(8)}/${d.slice(5, 7)}</button>`)}</div>
    ${E.data ? html`<div class="horas" style="margin-top:8px">${parte("Manhã", h.filter((m) => m < 720))}${parte("Tarde e noite", h.filter((m) => m >= 720))}</div>` : html`<p class="sub">Toque no dia.</p>`}`;
}
function resumo() {
  if (!E.servicos.length) return html`<p class="sub">Nada escolhido ainda.</p>`;
  const i = escolhidos(), t = totais(i);
  return html`<p><b>${i.map((s) => s.nome).join(", ")}</b></p><p>${E.data && E.inicio != null ? `${diaCurto(E.data)} às ${hora(E.inicio)}` : "Falta escolher o dia e a hora"}${E.prof ? `, com ${D.profs.find((p) => p.id === E.prof).nome}` : ""}</p><p class="sub">${t.min} minutos, ${totalTexto(t)}</p>`;
}
const pintar = (...ps) => ps.forEach((p) => {
  const rol = $(`#${p} .dias`)?.scrollLeft;
  por($(`#${p}`), { servicos, pedido, quem, quando, resumo }[p]());
  if (rol && $(`#${p} .dias`)) $(`#${p} .dias`).scrollLeft = rol;
});
async function buscar() {
  const minha = ++vez;
  dias = null;
  pintar("quando", "resumo");
  if (!E.servicos.length) return;
  try {
    const r = await pedir(`/api/publico/livres?servicos=${E.servicos.join(",")}&prof=${E.prof}`);
    if (minha !== vez) return;
    dias = r.dias;
    if (!(dias[E.data] || []).length) E.data = "";
    if (!(dias[E.data] || []).includes(E.inicio)) E.inicio = null;
    pintar("quando", "resumo");
  } catch (e) { if (minha === vez) por($("#quando"), html`<p>${e.message}</p><button type="button" data-a="denovo">Tentar de novo</button>`); }
}
// Antes de ir ao Google, guarda o que já foi escolhido para continuar de onde parou
const PEDIDO = "patroa-pedido";
const lerPedido = () => { try { const p = JSON.parse(sessionStorage.getItem(PEDIDO)); sessionStorage.removeItem(PEDIDO); return p; } catch { return null; } };
const guardarPedido = () => { try { sessionStorage.setItem(PEDIDO, JSON.stringify(E)); } catch { /* sem guardar: escolhe de novo */ } };
const irAoGoogle = () => { return window.entrarDeTeste("cliente").then(comecar); };
function dados() {
  if (!D.conta) {
    return html`<p>Entre com a sua conta do Google para confirmar. Não precisa criar senha.</p>
      ${botaoGoogle()}
      <p class="sub" style="margin-top:10px">A barbearia recebe só o seu nome e e-mail. No teste, o botão entra com uma conta de exemplo.</p>`;
  }
  const c = D.conta;
  return html`<div class="fila pontas" style="margin-bottom:12px"><span class="sub" style="overflow-wrap:anywhere">${c.email}</span><button type="button" data-a="sair">Trocar de conta</button></div>
    <div class="campos"><label>Seu nome<input name="nome" maxlength="60" autocomplete="name" value="${c.nome}" required></label><label>Seu WhatsApp com DDD<input name="tel" type="tel" maxlength="20" autocomplete="tel-national" placeholder="(85) 90000-0000" value="${telefoneTexto(c.tel)}" required></label></div>
    <label style="margin-top:12px">Quer deixar um recado? (opcional)<input name="obs" maxlength="200"></label><p class="sub" style="margin-top:8px">A barbearia usa os seus dados só para cuidar do seu horário.</p>`;
}
function formulario() {
  const nomes = D.profs.map((p) => p.nome).join(" ou ");
  const ponto = (d, t, s) => html`<li><span class="kpi-icone"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></span><span><b>${t}</b><br><span class="sub">${s}</span></span></li>`;
  por(tela, html`<section class="frente"><div class="w"><img src="img/logo.webp" alt="${D.nome}" width="800" height="704"><h2>Seu horário marcado em poucos toques.</h2><p>Escolha o que quer fazer, com quem e a que horas. Já sai confirmado, sem criar senha.</p>
      <div class="frente-acoes"><button type="button" class="go" data-a="descer">Marcar meu horário</button>${D.whatsapp ? html`<a class="bt" target="_blank" rel="noopener" href="${linkWhats(D.whatsapp, "Oi! Vim pela página de horários.")}">Falar no WhatsApp</a>` : ""}</div></div>
      <svg class="onda" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22C90 40 150 34 230 20S350 2 400 8V40H0z"/></svg></section>
    <ul class="pontos folha">${ponto("M6 4l12 14M18 4L6 18M6 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", "Tudo em um pedido", "cabelo, barba, sobrancelha e química")}${ponto("M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6", "Com quem você quiser", nomes)}${ponto("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2", "Tempo e preço na tela", "antes de confirmar")}${ponto("M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4", "Horário confirmado", "na mesma hora")}</ul>
    <h2 id="comeco">Marque o seu horário</h2><p class="sub" style="margin-top:6px">Toque em tudo o que você quer fazer. Pode escolher mais de um serviço.</p><form id="marcar" novalidate>
    <section class="bloco" id="servicos">${servicos()}</section><section class="bloco caixa"><h3>Seu pedido</h3><div id="pedido">${pedido()}</div></section><section class="bloco"><h3>Com quem</h3><div class="fila" id="quem">${quem()}</div></section>
    <section class="bloco"><h3>Dia e hora</h3><div id="quando">${quando()}</div></section>
    <section class="bloco"><h3>Seus dados</h3><div id="dados">${dados()}</div></section>
    <div class="caixa" id="resumo">${resumo()}</div><p class="erro" role="alert" style="margin:12px 0"></p>${D.conta ? html`<button class="go" style="width:100%;margin-top:12px">Confirmar horário</button>` : ""}</form>`);
}
async function marcar(f) {
  const falta = (t) => { throw new Error(t); };
  if (!E.servicos.length) falta("Escolha o serviço.");
  if (!E.data || E.inicio == null) falta("Escolha o dia e a hora.");
  if (!f.nome.trim()) falta("Escreva o seu nome.");
  let r;
  try { r = await pedir("/api/publico/marcar", { ...E, ...f }); } catch (e) {
    if (e.codigo === 409) buscar();
    // A entrada venceu: volta a pedir o Google sem perder o que foi escolhido
    if (e.codigo === 403) { D.conta = null; formulario(); pintar("quando"); }
    throw e;
  }
  D.conta.tel = f.tel;
  const dizer = `Oi! Marquei pelo link: ${r.servico}, ${diaCurto(r.data)} às ${hora(r.inicio)}, com ${r.prof}.`;
  por(tela, html`<h2>Horário confirmado!</h2><div class="caixa" style="margin:16px 0"><p class="grande" style="font-size:26px">${diaCurto(r.data)} às ${hora(r.inicio)}</p><p style="margin-top:6px"><b>${r.servico}</b> com ${r.prof}</p>
    <p class="sub">${+r.data.slice(8)} de ${MESES[+r.data.slice(5, 7) - 1]}, ${r.min} minutos, ${r.aDefinir ? "preço a definir" : totalTexto({ total: r.total })}</p></div>
    <p>Tire um print para lembrar. Se precisar mudar ou cancelar, fale com a barbearia${D.whatsapp ? "" : " no WhatsApp"}.</p>
    <div class="fila" style="margin-top:16px">${D.whatsapp ? html`<a class="bt go" target="_blank" rel="noopener" href="${linkWhats(D.whatsapp, dizer)}">Falar no WhatsApp</a>` : ""}<button data-a="outro">Marcar outro horário</button></div>`);
  scrollTo(0, 0);
}
ligar(tela, () => ({
  servico: (id) => { E.servicos = E.servicos.includes(id) ? E.servicos.filter((x) => x !== id) : E.servicos.concat(id); pintar("servicos", "pedido"); return void buscar(); },
  prof: (p) => { E.prof = p; pintar("quem"); buscar(); },
  data: (d) => { E.data = d; E.inicio = null; pintar("quando", "resumo"); },
  hora: (h) => { E.inicio = +h; pintar("quando", "resumo"); },
  descer: () => $("#comeco").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }),
  denovo: () => (D ? void buscar() : comecar()),
  outro: () => { Object.assign(E, { servicos: [], prof: "", data: "", inicio: null }); dias = null; formulario(); scrollTo(0, 0); },
  google: () => { guardarPedido(); return irAoGoogle(); },
  copiar: () => copiar(`${location.origin}/agendar`, "Link copiado. Abra no Safari ou no Chrome."),
  sair: async () => { await pedir("/api/publico/sair", {}); guardarPedido(); await comecar(); },
  enviar_marcar: marcar,
}));
async function comecar() {
  const volta = voltaDoGoogle();
  let { aviso } = volta;
  if (volta.passe) try { await pedir("/api/publico/google", { passe: volta.passe }); } catch (e) { aviso = e.message; }
  try {
    D = await pedir("/api/publico/dados");
    $("#nome").alt = D.nome;
    document.title = `Marcar horário | ${D.nome}`;
    const p = lerPedido();
    if (p) Object.assign(E, { ...p, servicos: p.servicos.filter((id) => D.servicos.some((s) => s.id === id)) });
    formulario();
    if (E.servicos.length) await buscar();
    if (p || aviso) $("#dados").closest("section").scrollIntoView({ block: "start" });
    if (aviso) { $(".erro", tela).textContent = aviso; $(".erro", tela).scrollIntoView({ block: "center" }); }
  } catch (e) { por(tela, html`<p>${e.message}</p><p style="margin-top:12px"><button data-a="denovo">Tentar de novo</button></p>`); }
}
comecar();
