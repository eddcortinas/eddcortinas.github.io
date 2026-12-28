/* Versão de teste: o mesmo servidor (src/servidor.js) roda dentro da página, com um banco SQLite só deste aparelho.
   Nada vai para a Cloudflare. */
import servidor from "./servidor.js";
import { hoje, somarDias, diaSemana } from "./comum.js";

const CHAVE = "patroa-teste-1", COOKIE = "patroa-teste-sessao";
const guardar = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sem espaço: vale até fechar a página */ } };
const ler = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const buscar = window.fetch.bind(window);
let bruto, cookie = ler(COOKIE) || "";
const resumo = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, "0")).join("");
// Um cookie por nome: o da equipe e o do cliente
const porCookie = (c) => { const novo = c.split(";")[0], nome = novo.split("=")[0]; cookie = cookie.split("; ").filter((x) => x && !x.startsWith(`${nome}=`)).concat(novo).join("; "); guardar(COOKIE, cookie); };

/* O pedaço da interface do D1 que o servidor usa */
class Comando {
  constructor(sql, v = []) { this.sql = sql; this.v = v; }
  bind(...v) { return new Comando(this.sql, v); }
  rodar() {
    const s = bruto.prepare(this.sql), results = [];
    try { s.bind(this.v.map((x) => x ?? null)); while (s.step()) results.push(s.getAsObject()); } finally { s.free(); }
    return { results, meta: { changes: bruto.getRowsModified() } };
  }
  async all() { return this.rodar(); }
  async first() { return this.rodar().results[0] || null; }
  async run() { const r = this.rodar(); salvarLogo(); return r; }
}
const BANCO = {
  prepare: (sql) => new Comando(sql),
  async batch(l) {
    bruto.run("BEGIN");
    try { const r = l.map((c) => c.rodar()); bruto.run("COMMIT"); salvarLogo(); return r; } catch (e) { bruto.run("ROLLBACK"); throw e; }
  },
};
let relogio;
function salvarLogo() {
  clearTimeout(relogio);
  relogio = setTimeout(() => { const b = bruto.export(); let t = ""; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); guardar(CHAVE, btoa(t)); }, 300);
}

async function chamar(rota, corpo) {
  const cab = { cookie, "content-type": corpo ? "application/json" : "", origin: "https://teste" };
  const r = await servidor.fetch({ method: corpo ? "POST" : "GET", url: `https://teste${rota}`, headers: { get: (n) => cab[n.toLowerCase()] || null }, text: async () => corpo }, { BANCO, GOOGLE_ID: "teste" });
  const c = r.cabecalhos["Set-Cookie"];
  if (c) porCookie(c);
  return r;
}
window.fetch = (rota, op = {}) => (String(rota).startsWith("/api/") ? chamar(String(rota), op.body) : buscar(rota, op));

// No teste não vai ao Google de verdade: entra com uma conta inventada
window.entrarDeTeste = async (quem) => {
  const token = quem === "cliente" ? "e0" : "e1", ate = Date.now() + 30 * 864e5;
  if (quem === "cliente") bruto.run("INSERT OR IGNORE INTO contas VALUES ('exemplo','Cliente de exemplo','cliente@exemplo.com',NULL,0)");
  bruto.run(`INSERT OR REPLACE INTO ${quem === "cliente" ? "sessoes_cliente" : "sessoes"} VALUES (?,?,?)`, [await resumo(token), quem === "cliente" ? "exemplo" : "eddu", ate]);
  porCookie(`${quem}=${token}`);
  salvarLogo();
};

async function exemplos() {
  const base = await (await chamar("/api/base")).json(), id = (n) => base.servicos.find((s) => s.nome.startsWith(n));
  const proximo = (d) => { do d = somarDias(d, 1); while (![2, 3, 4, 5, 6].includes(diaSemana(d))); return d; };
  const d1 = proximo(hoje()), d2 = proximo(d1);
  const marcar = async (nome, n, prof, data, inicio, servicos, status) => {
    const itens = servicos.map((s) => ({ id: id(s).id, nome: id(s).nome, min: id(s).min, preco: id(s).preco, q: 1 }));
    const a = await (await chamar("/api/atendimentos", JSON.stringify({ tipo: data ? "horario" : "orcamento", itens, cliente: { nome, tel: `8590000000${n}` }, prof, data, inicio, pagamento: "Pix", obs: "Exemplo" }))).json();
    if (status) await chamar("/api/status", JSON.stringify({ id: a.id, versao: a.versao, status }));
  };
  await marcar("João (exemplo)", 1, "ellen", d1, 540, ["Degradê médio", "Barba"], "confirmado");
  await marcar("Marcos (exemplo)", 2, "eric", d1, 570, ["Corte social"]);
  await marcar("Rafael (exemplo)", 3, "eric", d1, 840, ["Degradê navalhado"], "confirmado");
  await marcar("Bia (exemplo)", 4, "ellen", d2, 780, ["Luzes"]);
  await marcar("Pedro (exemplo)", 5, "", "", null, ["Platinado", "Sobrancelha"]);
  visitasDeExemplo();
}
// João já veio 4 vezes, para mostrar a contagem na ficha do cliente
function visitasDeExemplo() {
  const [r] = bruto.exec("SELECT c.id FROM clientes c WHERE c.nome = 'João (exemplo)' AND NOT EXISTS (SELECT 1 FROM atendimentos a WHERE a.cliente = c.id AND a.status = 'atendido')");
  if (!r) return;
  [14, 35, 56, 77].forEach((n, i) => bruto.run(`INSERT INTO atendimentos (id,tipo,cliente,cliente_nome,prof,data,inicio,fim,status,itens,desconto,desconto_tipo,total,pagamento,obs,origem,criado,mudado)
    VALUES (?,'horario',?,'João (exemplo)',?,?,600,645,'atendido',?,0,'%',3000,'Pix','Exemplo, valor inventado','interno',0,0)`,
  [`exemplo${i}`, r.values[0][0], i === 1 ? "eric" : "ellen", somarDias(hoje(), -n), JSON.stringify([{ id: "mid", nome: "Degradê médio (mid fade)", min: 45, preco: 3000, q: 1 }])]));
  salvarLogo();
}
async function comecar() {
  const SQL = await window.initSqlJs(), velho = ler(CHAVE);
  if (velho) { try { bruto = new SQL.Database(Uint8Array.from(atob(velho), (c) => c.charCodeAt(0))); bruto.exec("SELECT 1 FROM atendimentos"); } catch { bruto = null; } }
  if (bruto) {
    bruto.run("UPDATE servicos SET grupo = CASE WHEN nome LIKE '%barba%' THEN 'Barba' ELSE 'Sobrancelha e acabamento' END WHERE grupo = 'Barba e acabamento'");
    visitasDeExemplo();
    // Teste aberto antes do horário por dia: converte e mantém o que a pessoa já salvou
    const [cols] = bruto.exec("SELECT name FROM pragma_table_info('profissionais')");
    if (!cols.values.flat().includes("horario")) {
      bruto.run(`ALTER TABLE profissionais ADD COLUMN horario TEXT NOT NULL DEFAULT '{}';
        UPDATE profissionais SET horario = (SELECT json_group_object(value, json_object('abre',abre,'fecha',fecha,'almoco_de',almoco_de,'almoco_ate',almoco_ate)) FROM json_each(dias));`);
      for (const c of ["dias", "abre", "fecha", "almoco_de", "almoco_ate"]) bruto.run(`ALTER TABLE profissionais DROP COLUMN ${c}`);
      salvarLogo();
    }
    if (!bruto.exec("SELECT name FROM pragma_table_info('atendimentos')")[0].values.flat().includes("conta")) {
      bruto.run("ALTER TABLE atendimentos ADD COLUMN conta TEXT; ALTER TABLE usuarios ADD COLUMN google TEXT; ALTER TABLE usuarios ADD COLUMN email TEXT; ALTER TABLE usuarios ADD COLUMN dono INTEGER NOT NULL DEFAULT 0; UPDATE usuarios SET dono = 1 WHERE id = 'eddu'");
      bruto.exec(await (await buscar("banco/esquema.txt")).text());
      salvarLogo();
    }
    return;
  }
  bruto = new SQL.Database();
  const [esquema, inicio] = await Promise.all(["banco/esquema.txt", "banco/inicio.txt"].map(async (a) => (await buscar(a)).text()));
  bruto.exec(esquema); bruto.exec(inicio);
  await window.entrarDeTeste("sessao"); // já entra como eddu
  await exemplos();
}

/* Faixa de cima: troca entre a equipe e a página do cliente */
const troca = document.querySelector("#troca");
let vez = 0;
async function mostrar(qual) {
  for (const b of troca.querySelectorAll("[data-ver]")) b.setAttribute("aria-pressed", b.dataset.ver === qual);
  const cliente = qual === "cliente", menu = document.querySelector("#menu"), equipe = document.querySelector("#equipe");
  document.body.classList.toggle("publico", cliente);
  document.querySelector("#tela-cliente")?.remove();
  if (cliente) {
    equipe.remove(); menu.classList.add("some");
    const t = document.createElement("main"); t.className = "w estreito"; t.id = "tela-cliente";
    document.querySelector("#lugar").append(t);
    await import(`./agendar.js?v=${++vez}`);
  } else {
    menu.classList.remove("some"); document.querySelector("#lugar").append(guardada);
    dispatchEvent(new Event("hashchange"));
  }
  scrollTo(0, 0);
}
const guardada = document.querySelector("#equipe");
window.verPaginaDoCliente = () => mostrar("cliente");
troca.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.ver) mostrar(b.dataset.ver);
  else if (!b.dataset.certeza) { b.dataset.certeza = "1"; b.textContent = "Toque de novo para apagar tudo"; } else { clearTimeout(relogio); guardar(CHAVE, null); guardar(COOKIE, null); location.reload(); }
});
try {
  await comecar();
  await import("./app.js");
} catch (e) { console.error(e); guardada.textContent = `A versão de teste não abriu neste aparelho: ${e.message}`; }
