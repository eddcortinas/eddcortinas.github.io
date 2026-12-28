/* Entrada, menu e troca de telas */
import { $, html, por, pedir, ligar, prepararJanela, fecharJanela, avisar, SemLogin } from "./ui.js";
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

function telaEntrar() {
  app.base = null; vez++;
  fecharJanela();
  $("#menu").hidden = true;
  por(tela, html`<form id="entrar" class="entrar"><img src="img/logo.webp" alt="" width="800" height="704"><h2>Entrar</h2>
    <label>Login<input name="login" autocomplete="username" autocapitalize="none" autocorrect="off" required></label>
    <label>Senha<input name="senha" type="password" autocomplete="current-password" required></label>
    <p class="erro" role="alert"></p><button class="go">Entrar</button>
    <p class="sub">Esqueceu a senha? Peça um convite novo a quem já entra, em Ajustes, Acessos.</p></form>`);
  acoes = { enviar_entrar: async (d) => { await pedir("/api/entrar", d); await entrou(); } };
}
async function telaConvite(codigo) {
  $("#menu").hidden = true;
  let u;
  try { u = await pedir(`/api/convite?codigo=${encodeURIComponent(codigo)}`); } catch (e) { history.replaceState(null, "", "#agenda"); await comecar(); avisar(e.message); return; }
  por(tela, html`<form id="convite" class="entrar"><img src="img/logo.webp" alt="" width="800" height="704"><h2>Oi, ${u.nome}!</h2><p>Crie a sua senha. Depois, entre sempre com o login <b>${u.login}</b>.</p>
    <input type="hidden" name="login" value="${u.login}" autocomplete="username">
    <label>Senha nova<input name="senha" type="password" minlength="8" autocomplete="new-password" required></label>
    <p class="sub">Pelo menos 8 caracteres.</p><p class="erro" role="alert"></p><button class="go">Criar senha e entrar</button></form>`);
  acoes = { enviar_convite: async (d) => { await pedir("/api/convite", { codigo, senha: d.senha }); history.replaceState(null, "", "#agenda"); await entrou(); } };
}
async function entrou() {
  await app.recarregarBase();
  $("#menu").hidden = false;
  await mostrar();
}
async function comecar() {
  const c = /^#convite=([0-9a-z-]+)$/i.exec(location.hash);
  if (c) return telaConvite(c[1]);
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
addEventListener("sem-login", telaEntrar);
addEventListener("hashchange", () => { if (/^#convite=/.test(location.hash)) comecar(); else mostrar(); });
// Voltou para o app: a agenda pode ter mudado no outro aparelho ou pelo link do cliente
document.addEventListener("visibilitychange", () => { if (!document.hidden && ["inicio", "agenda"].includes(onde()) && !$("#janela").open) mostrar(false); });
setInterval(() => { if (!document.hidden && ["inicio", "agenda"].includes(onde()) && !$("#janela").open) mostrar(false); }, 60000);
comecar();
