/* Regras usadas no aparelho e no servidor (o src/servidor.js importa este arquivo).
   Dinheiro em centavos; horas em minutos desde a meia-noite; datas "AAAA-MM-DD" no fuso de Fortaleza. */

export const FUSO = "America/Fortaleza";
export const GRUPOS = ["Degradê", "Clássicos e modernos", "Barba", "Sobrancelha e acabamento", "Química e cor"];
export const PAGAMENTOS = ["A combinar", "Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito"];
export const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const STATUS = { pendente: "Falta confirmar", confirmado: "Confirmado", atendido: "Atendido", faltou: "Não veio", cancelado: "Cancelado" };

const d2 = (n) => String(n).padStart(2, "0");

/* ---------- Datas e horas ---------- */
export function agora(quando = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(quando).map((x) => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
export const hoje = () => agora().data;
const utc = (iso) => new Date(`${iso}T12:00:00Z`);
export function dataValida(iso) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(iso)) && !Number.isNaN(+utc(iso)) && utc(iso).toISOString().slice(0, 10) === iso;
}
export function somarDias(iso, n) {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const diaSemana = (iso) => utc(iso).getUTCDay();
export const ultimoDia = (mes) => { const [a, m] = mes.split("-").map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate(); };
export const somarMes = (mes, n) => { const [a, m] = mes.split("-").map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); };
export const diaCurto = (iso) => `${SEMANA[diaSemana(iso)]}, ${iso.slice(8)}/${iso.slice(5, 7)}`;
export const dataBR = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export const hora = (min) => `${d2(Math.floor(min / 60))}:${d2(min % 60)}`;
export function lerHora(texto) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(texto || ""));
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
}

/* ---------- Dinheiro ---------- */
export const reais = (centavos) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");
export const precoTexto = (c) => (c == null ? "a definir" : reais(c));
// "1.234,50", "35" ou "35.5" -> número; vazio ou inválido -> null
export function lerNumero(texto) {
  const t = String(texto ?? "").replace(/[R$\s%]/g, "");
  if (!t) return null;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export const lerCentavos = (texto) => { const n = lerNumero(texto); return n == null ? null : Math.round(n * 100); };

/* Totais: item sem preço não soma e deixa "aDefinir" ligado. O desconto em R$ vem em centavos. */
export function totais(itens, desconto = 0, tipo = "%") {
  const subtotal = itens.reduce((t, i) => t + (i.preco || 0) * i.q, 0);
  const valor = Math.max(0, Number(desconto) || 0);
  const tirar = Math.min(subtotal, Math.round(tipo === "%" ? subtotal * valor / 100 : valor));
  return {
    subtotal, desconto: tirar, total: subtotal - tirar,
    min: itens.reduce((t, i) => t + i.min * i.q, 0),
    aDefinir: itens.some((i) => i.preco == null),
  };
}
export const listaServicos = (itens) => itens.map((i) => (i.q > 1 ? `${i.q}x ` : "") + i.nome).join(", ");
export const totalTexto = (t) => (t.aDefinir ? (t.total ? `${reais(t.total)} + itens a definir` : "a definir") : reais(t.total));

/* ---------- Horários ---------- */
export const ocupa = (a) => a.tipo !== "orcamento" && a.status !== "cancelado" && a.status !== "faltou";
// O horário do profissional naquele dia da semana; null quando não atende
export const turno = (prof, data) => prof.horario[diaSemana(data)] || null;
export const jaPassou = (data, inicio, now = agora()) => (data < now.data || (data === now.data && inicio < now.min) ? "Esse horário já passou." : "");
// Por que o horário não serve para o profissional (sem olhar os outros atendimentos); "" quando serve
export function motivoFora(prof, data, inicio, fim, now = agora()) {
  const passou = jaPassou(data, inicio, now), t = turno(prof, data);
  if (passou) return passou;
  if (!t) return `${prof.nome} não atende nesse dia.`;
  if (inicio < t.abre || fim > t.fecha) return `Fora do horário de ${prof.nome} nesse dia (${hora(t.abre)} às ${hora(t.fecha)}).`;
  if (t.almoco_de != null && inicio < t.almoco_ate && t.almoco_de < fim) return `Esse horário entra no almoço de ${prof.nome}.`;
  return "";
}
/* Horários livres de um profissional num dia. Oferece a grade do intervalo e também a hora em que
   um atendimento ou o almoço termina, para não sobrar buraco na agenda. */
export function livres(prof, data, min, ocupados, { intervalo = 30, now = agora(), encaixe = false } = {}) {
  const t = turno(prof, data);
  if (!(min > 0) || !t || data < now.data) return [];
  const dele = ocupados.filter((o) => o.prof === prof.id && o.data === data);
  const inicios = new Set(dele.map((o) => o.fim));
  for (let h = t.abre; h < t.fecha; h += intervalo) inicios.add(h);
  if (t.almoco_ate != null) inicios.add(t.almoco_ate);
  if (encaixe && data === now.data) inicios.add(Math.ceil((now.min + 1) / 5) * 5);
  return [...inicios].sort((a, b) => a - b).filter((h) =>
    !motivoFora(prof, data, h, h + min, now) && !dele.some((o) => o.inicio < h + min && h < o.fim));
}
// Só para a equipe: começos livres que passam da hora de fechar, até 2 horas depois dela
export function depoisDeFechar(prof, data, min, ocupados, { intervalo = 30, now = agora() } = {}) {
  const t = turno(prof, data);
  if (!(min > 0) || !t) return [];
  const dele = ocupados.filter((o) => o.prof === prof.id && o.data === data), inicios = new Set([...dele.map((o) => o.fim), t.fecha]);
  for (let h = t.abre; h <= t.fecha + 120; h += intervalo) inicios.add(h);
  return [...inicios].sort((a, b) => a - b).filter((h) => h >= t.abre && h + min > t.fecha && h <= t.fecha + 120 && h + min <= 1440 && !jaPassou(data, h, now)
    && !(t.almoco_de != null && h < t.almoco_ate && t.almoco_de < h + min) && !dele.some((o) => o.inicio < h + min && h < o.fim));
}
// O que a equipe precisa saber antes de marcar fora do horário; "" quando está dentro
export function avisoFora(profs, data, inicio, min) {
  const ts = profs.map((p) => turno(p, data)).filter(Boolean), quem = profs.length === 1 ? profs[0].nome : "a barbearia", fim = inicio + min;
  if (!ts.length) return `Fora do horário: ${quem} não atende nesse dia.`;
  const abre = Math.min(...ts.map((t) => t.abre)), fecha = Math.max(...ts.map((t) => t.fecha)), t = ts[0];
  if (fim > fecha) return `Vai passar do horário: termina às ${hora(fim)} e ${quem} fecha às ${hora(fecha)}.`;
  if (inicio < abre) return `Começa antes de abrir: ${quem} abre às ${hora(abre)}.`;
  if (ts.length === 1 && t.almoco_de != null && inicio < t.almoco_ate && t.almoco_de < fim) return `Entra no almoço de ${quem}, das ${hora(t.almoco_de)} às ${hora(t.almoco_ate)}.`;
  return "";
}

/* ---------- Telefone e WhatsApp ---------- */
// Guarda só DDD + número (10 ou 11 dígitos); null quando não serve
export function lerTelefone(texto) {
  let t = String(texto || "").replace(/\D/g, "").replace(/^0+/, "");
  if (t.length > 11 && t.startsWith("55")) t = t.slice(2);
  return t.length === 10 || t.length === 11 ? t : null;
}
export const telefoneTexto = (t) => (t ? `(${t.slice(0, 2)}) ${t.slice(2, -4)}-${t.slice(-4)}` : "");
export const linkWhats = (tel, texto) => `https://wa.me/${tel ? `55${tel}` : ""}?text=${encodeURIComponent(texto)}`;

/* ---------- Aviso de mudança ----------
   "conhecido" é o último horário que o cliente sabe. Se o de agora é diferente, falta avisar. */
export const retrato = (a) => ({ data: a.data, inicio: a.inicio, prof: a.prof, servico: listaServicos(a.itens), vale: a.status !== "cancelado" });
export function faltaAvisar(a, dia = hoje()) {
  if (a.tipo !== "horario" || !a.conhecido || a.status === "atendido" || a.status === "faltou") return false;
  const c = a.conhecido, n = retrato(a);
  if (c.data < dia && n.data < dia) return false; // já passou: não adianta avisar
  if (!c.vale && !n.vale) return false;
  return ["data", "inicio", "prof", "servico", "vale"].some((k) => c[k] !== n[k]);
}
const quando = (r, nomes) => `${r.servico}, ${diaCurto(r.data)} às ${hora(r.inicio)}, com ${nomes[r.prof] || r.prof}`;
export function textoAviso(a, barbearia, nomes) {
  const c = a.conhecido, n = retrato(a), oi = `Oi, ${a.cliente_nome}! Aqui é da ${barbearia}.`;
  if (!n.vale) return `${oi} Precisamos cancelar o seu horário:\n${quando(c, nomes)}\n\nDesculpe o imprevisto. Quer marcar outro dia?`;
  if (!c.vale) return `${oi} O seu horário está valendo de novo:\n${quando(n, nomes)}\n\nPodemos contar com você?`;
  return `${oi} O seu horário mudou.\n\nAntes: ${quando(c, nomes)}\nAgora: ${quando(n, nomes)}\n\nFica bom para você?`;
}
export const textoLembrete = (a, barbearia, nomes) =>
  `Oi, ${a.cliente_nome}! Lembrando do seu horário na ${barbearia}: ${quando(retrato(a), nomes)}. Posso confirmar?`;
export function textoOrcamento(o, barbearia) {
  const t = totais(o.itens, o.desconto, o.desconto_tipo);
  return [`*${barbearia}*`, `Orçamento ${o.numero || ""} para ${o.cliente_nome}`.replace("  ", " "), "",
    ...o.itens.map((i) => `${i.q > 1 ? `${i.q}x ` : ""}${i.nome}: ${i.preco == null ? "a definir" : reais(i.preco * i.q)}`), "",
    ...(t.desconto ? [`Subtotal: ${reais(t.subtotal)}`, `Desconto: ${reais(t.desconto)}`] : []),
    `*Total: ${totalTexto(t)}*`, `Tempo: ${t.min} minutos`,
    ...(o.pagamento ? [`Pagamento: ${o.pagamento}`] : []), ...(o.obs ? [o.obs] : [])].join("\n");
}
