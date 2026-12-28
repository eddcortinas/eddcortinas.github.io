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
  if (r.status === 401 ) { dispatchEvent(new Event("sem-login")); throw new SemLogin(d.erro); }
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
/* Entrar com o Google. O Google recusa o login dentro do navegador do Instagram, do Facebook e parecidos. */
const dentroDeApp = () => /Instagram|FBAN|FBAV|FB_IAB|; wv\)/.test(navigator.userAgent);
const LETRA_G = new Cru('<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>');
export const botaoGoogle = () => (dentroDeApp()
  ? html`<p class="caixa" style="margin-top:12px">O Google não deixa entrar por dentro deste aplicativo. Copie o link e abra no Safari ou no Chrome.</p><button type="button" class="go" style="width:100%;margin-top:12px" data-a="copiar">Copiar o link</button>`
  : html`<button type="button" class="google" data-a="google">${LETRA_G}<span>Continuar com o Google</span></button>`);
// Voltou do Google: o passe vem depois do # e sai do endereço na hora
export function voltaDoGoogle() {
  const v = new URLSearchParams(location.hash.slice(1)), passe = v.get("id_token"), erro = v.get("error");
  if (passe || erro) history.replaceState(null, "", location.pathname);
  return { passe, aviso: erro ? "Você não entrou com o Google. Toque em continuar para tentar de novo." : "" };
}
export async function copiar(texto, aviso) {
  try { await navigator.clipboard.writeText(texto); avisar(aviso); } catch { avisar("O aparelho não deixou copiar."); }
}
export const opcoes = (lista, atual) => lista.map(([v, t]) => html`<option value="${v}" ${v === atual ? new Cru("selected") : ""}>${t}</option>`);
export const marcado = (sim) => new Cru(sim ? "checked" : "");
export const apertado = (sim) => new Cru(`aria-pressed="${!!sim}"`);
