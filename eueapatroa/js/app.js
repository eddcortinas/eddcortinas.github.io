/* Entrada, menu e troca de telas */
import { $, html, por, pedir, ligar, prepararJanela, fecharJanela, avisar, copiar, botaoGoogle, voltaDoGoogle, SemLogin } from "./ui.js";
import { inicio } from "./inicio.js";
import { agenda } from "./agenda.js";
import { orcamento, abrirFormulario } from "./orcamento.js";
import { clientes } from "./clientes.js";
import { relatorio } from "./relatorio.js";
import { ajustes } from "./ajustes.js";

const TELAS = { inicio, agenda, orcamento, clientes, relatorio, ajustes };
const MENU = [
  ["inicio", "Início", "M4 11l8-7 8 7v9h-5v-6H9v6H4z"],
  ["agenda", "Agenda", "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"],
  ["orcamento", "Orçamento", "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"],
  ["clientes", "Clientes", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6"],
  ["relatorio", "Relatório", "M4 20h16M7 16v-5M12 16V6M17 16v-8"],
  ["ajustes", "Ajustes", "M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6"],
];
const tela = $("#equipe");
let acoes = {}, vez = 0;

// Dados de todas as telas: nome, profissionais e serviços
export const app = {
  base: null,
  nomes: () => Object.fromEntries(app.base.profs.map((p) => [p.id, p.nome])),
  async recarregarBase() { app.base = await pedir("/api/base"); $("#nome").alt = app.base.nome; document.title = app.base.nome; },
  ir(nome) { if (location.hash === `#${nome}`) mostrar(); else location.hash = nome; },
  redesenhar: () => mostrar(false),
};
const onde = () => (TELAS[location.hash.slice(1)] ? location.hash.slice(1) : "inicio");

async function mostrar(topo = true) {
  if (!app.base) return;
  const nome = onde(), minha = ++vez;
  fecharMenu();
  for (const a of document.querySelectorAll("#menu a")) if (a.hash === `#${nome}`) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  try {
    const pronta = await TELAS[nome].abrir(app);
    if (minha !== vez) return; // já foi para outra tela
    por(tela, pronta);
    acoes = TELAS[nome].acoes;
    if (TELAS[nome].depois) TELAS[nome].depois(tela);
    if (topo) scrollTo(0, 0);
  } catch (e) {
    if (e instanceof SemLogin || minha !== vez) return;
    console.error(e);
    por(tela, html`<div class="caixa"><p>${e.message}</p><p style="margin-top:12px"><button data-a="denovo">Tentar de novo</button></p></div>`);
    acoes = { denovo: () => mostrar() };
  }
}

const irAoGoogle = () => { return window.entrarDeTeste("sessao").then(comecar); };
// O convite fica guardado enquanto a pessoa vai ao Google e volta
const CONVITE = "patroa-convite";
const lembrar = (v) => { try { if (v) sessionStorage.setItem(CONVITE, v); else sessionStorage.removeItem(CONVITE); } catch { /* segue sem guardar */ } };
const lembrado = () => { try { return sessionStorage.getItem(CONVITE) || ""; } catch { return ""; } };
function telaEntrar(titulo = "Entrar", explica = "No teste, o botão entra direto, sem ir ao Google.", erro = "") {
  app.base = null; vez++;
  fecharJanela();
  $("#menu").hidden = true;
  por(tela, html`<div id="entrar" class="entrar"><img src="img/logo.webp" alt="" width="800" height="704"><h2>${titulo}</h2><p>${explica}</p>
    <p class="erro" role="alert">${erro}</p><div>${botaoGoogle()}</div><p class="sub">Trocou de conta ou é o seu primeiro acesso? Peça um convite ao dono do app.</p></div>`);
  acoes = { google: irAoGoogle, copiar: () => copiar(location.href, "Link copiado. Abra no Safari ou no Chrome.") };
}
async function telaConvite(convite, erro = "") {
  $("#menu").hidden = true;
  let u;
  try { u = await pedir("/api/convite", { convite }); } catch (e) { lembrar(""); history.replaceState(null, "", "#agenda"); await comecar(); avisar(e.message); return; }
  lembrar(convite);
  telaEntrar(`Oi, ${u.nome}!`, "Entre com a sua conta do Google. Ela fica ligada ao app, e você entra sempre por ela.", erro);
}
async function entrou() {
  await app.recarregarBase();
  $("#menu").hidden = false;
  await mostrar();
}
async function comecar() {
  const c = /^#convite=([0-9a-z-]+)$/i.exec(location.hash);
  if (c) return telaConvite(c[1]);
  const { passe, aviso } = voltaDoGoogle(), convite = passe || aviso ? lembrado() : "";
  if (passe || aviso) {
    try {
      if (aviso) throw new Error(aviso);
      await pedir("/api/google", { passe, convite });
      lembrar("");
    } catch (e) { return convite ? telaConvite(convite, e.message) : telaEntrar(undefined, undefined, e.message); }
  }
  try { await entrou(); } catch (e) {
    if (e instanceof SemLogin) return;
    por(tela, html`<div class="caixa"><p>${e.message}</p><p style="margin-top:12px"><button data-a="denovo">Tentar de novo</button></p></div>`);
    acoes = { denovo: comecar };
  }
}

/* Menu lateral: no celular abre por cima, pelo botão do topo */
function abrirMenu(sim) {
  document.body.classList.toggle("menu-aberto", sim);
  $("#fundo").hidden = !sim;
  $("#abrir-menu").setAttribute("aria-expanded", sim);
  if (sim) $("#menu a").focus();
}
const fecharMenu = () => { if (document.body.classList.contains("menu-aberto")) abrirMenu(false); };
$("#abrir-menu").addEventListener("click", () => abrirMenu(!document.body.classList.contains("menu-aberto")));
$("#fundo").addEventListener("click", fecharMenu);
$("#menu").addEventListener("click", (e) => { if (e.target.closest("a")) fecharMenu(); });
addEventListener("keydown", (e) => { if (e.key === "Escape") fecharMenu(); });
$("#marcar-topo").addEventListener("click", () => { abrirFormulario(null); app.ir("orcamento"); });
por($("#menu"), [html`<img src="img/logo.webp" alt="" width="800" height="704">`, ...MENU.map(([id, nome, d]) => html`<a href="#${id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span>${nome}</span></a>`)]);
prepararJanela();
ligar(tela, () => acoes);
addEventListener("sem-login", () => telaEntrar());
addEventListener("hashchange", () => { if (/^#convite=/.test(location.hash)) comecar(); else mostrar(); });
// Voltou para o app: a agenda pode ter mudado no outro aparelho ou pelo link do cliente
document.addEventListener("visibilitychange", () => { if (!document.hidden && ["inicio", "agenda"].includes(onde()) && !$("#janela").open) mostrar(false); });
setInterval(() => { if (!document.hidden && ["inicio", "agenda"].includes(onde()) && !$("#janela").open) mostrar(false); }, 60000);
comecar();
