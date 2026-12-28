/* Peças da tela: modelos com escape automático, avisos, janela e pedidos ao servidor */
class Cru { constructor(t) { this.t = t; } toString() { return this.t; } }
const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const valor = (v) => (v == null || v === false || v === true ? "" : v instanceof Cru ? v.t : Array.isArray(v) ? v.map(valor).join("") : escapar(v));
// html`<b>${texto}</b>`: tudo o que entra é escapado, menos outro html`...`
export const html = (partes, ...vs) => new Cru(partes.reduce((t, p, i) => t + valor(vs[i - 1]) + p));
export const $ = (q, em = document) => em.querySelector(q);
export const por = (el, conteudo) => { el.innerHTML = valor(conteudo); };

let relogio;
export function avisar(texto) {
  const el = $("#aviso");
  // Dentro da janela aberta, senão o aviso fica escondido atrás dela
  const janela = $("#janela");
  (janela && janela.open ? janela : document.body).append(el);
  el.textContent = texto;
  el.hidden = !texto;
  clearTimeout(relogio);
  relogio = setTimeout(() => { el.hidden = true; }, 5000);
}

export class SemLogin extends Error {}
export async function pedir(rota, corpo) {
  let r;
  try {
    r = await fetch(rota, corpo ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } : {});
  } catch { throw new Error("Sem conexão com a internet. Nada foi salvo."); }
  const d = await r.json().catch(() => ({ erro: "O servidor não respondeu direito. Tente de novo." }));
  if (r.status === 401 && !/entrar$/.test(rota)) { dispatchEvent(new Event("sem-login")); throw new SemLogin(d.erro); }
  if (!r.ok || d.erro) throw Object.assign(new Error(d.erro || "Tente de novo."), { codigo: r.status });
  return d;
}

/* Janela (ficha, bloqueio, aviso...). "acoes" recebe os cliques em data-a="nome:valor". */
let acoesJanela = {}, aoFechar = null;
export function abrirJanela(titulo, corpo, acoes = {}, fechou = null) {
  const j = $("#janela");
  if ($("#aviso").parentElement === j) document.body.append($("#aviso"));
  acoesJanela = acoes; aoFechar = fechou;
  por(j, html`<div class="jan"><div class="jan-topo"><h2 id="janela-titulo">${titulo}</h2><button type="button" data-a="fechar" aria-label="Fechar">×</button></div>${corpo}</div>`);
  if (!j.open) j.showModal();
  j.scrollTop = 0;
}
export const fecharJanela = () => $("#janela").open && $("#janela").close();
export function prepararJanela() {
  const j = $("#janela");
  j.addEventListener("close", () => { document.body.append($("#aviso")); const f = aoFechar; aoFechar = null; if (f) f(); });
  j.addEventListener("click", (e) => { if (e.target === j) j.close(); });
  ligar(j, () => ({ fechar: () => j.close(), ...acoesJanela }));
}
/* Liga cliques e formulários de uma área. Durante o pedido o botão fica travado, para não salvar duas vezes. */
export function ligar(area, acoes) {
  const rodar = async (fn, args, botao) => {
    if (botao && botao.disabled) return;
    const trava = botao && botao.tagName === "BUTTON" ? botao : null;
    try {
      const r = fn(...args);
      if (r instanceof Promise) { if (trava) trava.disabled = true; await r; }
    } catch (e) {
      if (!(e instanceof SemLogin)) mostrarErro(area, e.message);
      if (e instanceof TypeError || e instanceof ReferenceError) console.error(e);
    } finally { if (trava) trava.disabled = false; }
  };
  area.addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]");
    if (!b) return;
    const [nome, ...resto] = b.dataset.a.split(":");
    const fn = acoes()[nome];
    if (fn) rodar(fn, [resto.join(":"), b, e], b);
  });
  area.addEventListener("submit", (e) => {
    e.preventDefault();
    const fn = acoes()[`enviar_${e.target.id}`];
    if (fn) rodar(fn, [Object.fromEntries(new FormData(e.target)), e.target], e.submitter || e.target.querySelector("button:not([type=button])"));
  });
}
function mostrarErro(area, texto) {
  const el = $(".erro", area);
  if (el) { el.textContent = texto; el.scrollIntoView({ block: "center", behavior: "smooth" }); } else avisar(texto);
}
export async function copiar(texto, aviso) {
  try { await navigator.clipboard.writeText(texto); avisar(aviso); } catch { avisar("O aparelho não deixou copiar."); }
}
export const opcoes = (lista, atual) => lista.map(([v, t]) => html`<option value="${v}" ${v === atual ? new Cru("selected") : ""}>${t}</option>`);
export const marcado = (sim) => new Cru(sim ? "checked" : "");
export const apertado = (sim) => new Cru(`aria-pressed="${!!sim}"`);
