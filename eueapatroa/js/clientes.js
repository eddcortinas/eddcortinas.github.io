/* Clientes: busca, dados, observações, histórico e tempo usado nos últimos atendimentos */
import { reais, diaCurto, dataBR, hora, listaServicos, telefoneTexto, totais, totalTexto, linkWhats, STATUS } from "./comum.js";
import { $, html, por, pedir, abrirJanela, fecharJanela, avisar } from "./ui.js";
import { abrirFormulario } from "./orcamento.js";

let app, lista = [], busca = "";
const limpo = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function achados() {
  const b = limpo(busca), n = busca.replace(/\D/g, "");
  const l = lista.filter((c) => limpo(c.nome).includes(b) || (n && (c.tel || "").includes(n)));
  if (!l.length) return html`<p class="sub">${lista.length ? "Ninguém com esse nome ou número." : "Quem marcar horário ou pedir orçamento aparece aqui."}</p>`;
  return l.map((c) => html`<button class="item" data-a="ver:${c.id}"><b>${c.nome}</b> <span class="sub">${telefoneTexto(c.tel) || "sem WhatsApp"}</span><br>
    <span class="sub">${c.vezes ? `${c.vezes} ${c.vezes === 1 ? "atendimento" : "atendimentos"}, o último em ${dataBR(c.ultimo)}` : "Ainda não foi atendido"}</span></button>`);
}
const campos = (c) => html`<div class="campos"><label>Nome<input name="nome" maxlength="60" required value="${c.nome}"></label><label>WhatsApp com DDD<input name="tel" type="tel" maxlength="20" value="${telefoneTexto(c.tel)}"></label></div>
  <label style="margin-top:12px">Observações<textarea name="obs" rows="3" maxlength="1000" placeholder="Tipo de cabelo, máquina, alergia...">${c.obs}</textarea></label><p class="erro" role="alert"></p>`;

async function ver(id) {
  const c = await pedir(`/api/cliente?id=${id}`);
  const feitos = c.historico.filter((a) => a.status === "atendido"), u = feitos.slice(0, 5);
  const media = u.length ? Math.round(u.reduce((t, a) => t + a.fim - a.inicio, 0) / u.length) : 0;
  const f = c.fidelidade, vezes = f.reduce((t, x) => t + x.vezes, 0);
  const visitas = !vezes ? html`<p class="sub">Ainda não foi atendido. A contagem sobe quando você marca "Atendido" na Agenda.</p>` : html`<p class="grande num">${vezes} ${vezes === 1 ? "vez" : "vezes"}</p>
    <p>${f.map((x) => `${x.vezes} com ${app.nomes()[x.prof]}`).join(", ")}</p><p class="sub">Último em ${dataBR(f.map((x) => x.ultimo).sort().at(-1))}. Já gastou ${reais(f.reduce((t, x) => t + x.gasto, 0))}.</p>`;
  abrirJanela(c.nome, html`<div class="caixa bloco"><h3>Quantas vezes já veio</h3>${visitas}</div><div class="acoes" style="margin:0 0 16px"><button class="go" data-a="marcar">Marcar horário</button>${c.tel ? html`<a class="bt" target="_blank" rel="noopener" href="${linkWhats(c.tel, `Oi, ${c.nome}!`)}">WhatsApp</a>` : ""}</div>
    ${u.length ? html`<div class="caixa bloco"><h3>Tempo nos últimos atendimentos</h3>${u.map((a) => html`<p class="fila pontas"><span>${dataBR(a.data)} ${listaServicos(a.itens)}</span><b class="num">${a.fim - a.inicio} min</b></p>`)}${u.length > 1 ? html`<p class="sub" style="margin-top:6px">Média de ${media} minutos</p>` : ""}</div>` : ""}
    <form id="cliente">${campos(c)}<div class="acoes"><button class="larga">Salvar dados</button></div></form>
    <h3 style="margin-top:22px">Histórico</h3>${c.historico.length ? c.historico.map((a) => html`<div class="item"><b>${a.tipo === "orcamento" ? `Orçamento ${a.numero}` : `${diaCurto(a.data)}/${a.data.slice(2, 4)}, ${hora(a.inicio)}`}</b> <span class="sub">${STATUS[a.status] || "Salvo"}</span><br>
      <span class="sub">${listaServicos(a.itens)}${a.tipo === "horario" ? ` com ${app.nomes()[a.prof]}` : ""}, ${totalTexto(totais(a.itens, a.desconto, a.desconto_tipo))}</span></div>`) : html`<p class="sub">Nada ainda.</p>`}`, {
    marcar: () => { abrirFormulario(null, { cliente: c.id, nome: c.nome, tel: telefoneTexto(c.tel), dica: c.obs }); fecharJanela(); app.ir("orcamento"); },
    enviar_cliente: async (f) => { await pedir("/api/clientes", { id: c.id, ...f }); fecharJanela(); avisar("Dados salvos."); app.redesenhar(); },
  });
}
export const clientes = {
  async abrir(a) {
    app = a;
    lista = await pedir("/api/clientes");
    return html`<div class="fila pontas" style="margin-bottom:14px"><h2>Clientes</h2><button class="go" data-a="novo">Novo cliente</button></div>
      <label>Buscar por nome ou número<input id="busca" type="search" autocomplete="off" value="${busca}"></label><div id="achados" style="margin-top:16px">${achados()}</div>`;
  },
  depois() { $("#busca").addEventListener("input", (e) => { busca = e.target.value; por($("#achados"), achados()); }); },
  acoes: {
    ver,
    novo: () => abrirJanela("Novo cliente", html`<form id="cliente">${campos({ nome: "", tel: "", obs: "" })}<div class="acoes"><button class="go larga">Salvar cliente</button></div></form>`, {
      enviar_cliente: async (f) => { await pedir("/api/clientes", f); fecharJanela(); avisar("Cliente salvo."); app.redesenhar(); },
    }),
  },
};
