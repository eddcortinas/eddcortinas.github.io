/* =========================================================
   C&R Serviços em Cortinas — gerador de orçamento com painel e Financeiro
   Marca fictícia e dados de exemplo, para mostrar o sistema aos clientes.
   Os modelos e preços são lidos do modelos.html. Nada vai para servidor:
   tudo fica neste aparelho (js/demo-servidor.js faz o papel do servidor).
   ========================================================= */

const EMPRESA = {
  nome: "C&R Serviços em Cortinas",
  linhas: [
    "Fortaleza - CE e Região Metropolitana",
    "WhatsApp (85) 9 9163-6764",
    "Instagram @cerinstala",
  ],
  site: "@cerinstala",
  logo: "img/logo-cer.png",
};

/* Bandô opcional, como a guia da rolô, mas em todas as cortinas e persianas (grupos abaixo;
   não entra no toldo nem nos itens de valor fixo). Preço por metro linear contando só a
   largura da peça: largura x preço do metro, por peça. Um tipo por item.
   Valores = tabela de revenda do fornecedor x 1,80: PVC 40,70, Alumínio Boleado branco 62,96
   e Box 70 branco 134,66 o metro. */
const BANDOS = [
  { id: "pvc",     nome: "PVC",     texto: "bandô PVC",     preco: 73.26 },
  { id: "boleado", nome: "Boleado", texto: "bandô boleado", preco: 113.33 },
  { id: "box",     nome: "Box",     texto: "bandô box",     preco: 242.39 },
];
const GRUPOS_COM_BANDO = ["Cortinas", "Persianas"];

/* Motor e controle da rolô com tubo R43 (motorizada): aparecem só quando o tubo é R43.
   Valores = tabela de revenda do fornecedor x 1,80 (motor 6Nm 789,00; 10Nm 804,35;
   20Nm 1.164,36; 50Nm 1.304,08, com controle; o 6Nm só tem preço Wi-Fi na tabela).
   Motor: por peça (x qtd). Controle (opcional, nenhum vem marcado): mono canal um por peça (x qtd);
   multicanal (6 ou 16 canais): um só para o item, comanda várias cortinas. */
const MOTORES = [
  { id: "6nm",  nome: "Motor 6Nm",  preco: 1420.20 },
  { id: "10nm", nome: "Motor 10Nm", preco: 1447.83 },
  { id: "20nm", nome: "Motor 20Nm", preco: 2095.85 },
  { id: "50nm", nome: "Motor 50Nm", preco: 2347.34 },
];
// Trilho motorizado (cortina de tecido): trilho por metro linear da largura + motor
// (escolhido como no R43, um por peça) + controle opcional. Valores da mesma tabela Emteco.
// O 1,2Nm Wi-Fi usa o único preço do 1,2Nm que a tabela traz.
const TRILHO_MOTORIZADO = {
  nome: "Trilho motorizado",
  aberturas: ["Lateral", "Central"],
  precos: [460.80, 489.60],
  motores: [
    { id: "1nm2-wifi", nome: "Motor 1,2Nm Wi-Fi",  preco: 1898.10 },
    { id: "2nm-ctrl",  nome: "Motor 2Nm controle", preco: 1794.60 },
  ],
};
const CONTROLES = [
  { id: "mono",  nome: "Controle mono canal (1)", preco: 324.00, porPeca: true },
  { id: "multi6",  nome: "Controle multicanais (6)", preco: 504.00 },
  { id: "multi16", nome: "Controle multicanal (16)", preco: 630.00 },
];

const CONSIDERACOES_PADRAO = [
  "Por ser material confeccionado sob medida, não é possível cancelar ou modificar o pedido após a autorização, pois a fabricação é iniciada logo em seguida.",
  "Prazo de garantia de cortinas manuais referente a defeitos de fabricação e instalação: 12 meses.",
  "Prazo de garantia de cortinas motorizadas referente a defeitos de fabricação e instalação, desde que todas as manutenções e assistências sejam realizadas por nossa empresa: 60 meses. Regras válidas também para motores vendidos por nossas revendas autorizadas.",
  "Prazo de garantia referente aos serviços de manutenção: 90 dias.",
  "Não fazemos marcação de horário predefinido para instalação.",
  "Não nos responsabilizamos por danos causados na rede hidráulica em consequência de perfurações.",
  "No caso de cortinas motorizadas, a pré-disposição elétrica é de responsabilidade do cliente.",
].join("\n");

const AREA_MINIMA = 1.5;
const TECIDO_FRANZIDO = 3;
const CHAVE_RASCUNHO = "cerinstala-demo-rascunho";
// Cada link de pedido tem o próprio rascunho; sem link, usa o rascunho geral
let chaveRascunho = CHAVE_RASCUNHO;

/* Numeração: ORC 10/26-001 (orçamento) e PED 10/26-001 (pedido); todo mês recomeça do 001.
   O próximo número vem do servidor, que enxerga os documentos de todos os usuários. */
const PREFIXO_NUMERO = { "Orçamento": "ORC", "Pedido": "PED" };
const RE_NUMERO = /^(ORC|PED) (\d{2})\/(\d{2})-(\d+)$/;
// Número de orçamento: o novo (ORC 12/26-005) ou um antigo, só com algarismos
const RE_NUMERO_ORC = /^(ORC \d{2}\/\d{2}-\d+|\d+)$/;
function baseNumero(tipo, data) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(data || "") ? data : hoje();
  return `${PREFIXO_NUMERO[tipo === "Pedido" ? "Pedido" : "Orçamento"]} ${d.slice(5, 7)}/${d.slice(2, 4)}-`;
}

/* Condições comerciais
   - Validade do orçamento: dias corridos a partir da data
   - Previsão: maior prazo de produção entre os itens (dias úteis) + instalação
   - Pagamento: à vista pelo total (já com o desconto dado), ou cartão em até 6x com acréscimo de 10% sobre o à vista */
const VALIDADE_DIAS = 15;
const DIAS_INSTALACAO = 2;
const PAGAMENTO = { acrescimoCartao: 10, parcelas: 6 };

// Datas no formato do campo (AAAA-MM-DD), sem passar por UTC
const paraData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
const paraIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function somarDias(iso, dias) {
  const d = paraData(iso);
  d.setDate(d.getDate() + dias);
  return paraIso(d);
}
// Dias úteis: pula sábado e domingo (feriados não entram)
function somarDiasUteis(iso, dias) {
  const d = paraData(iso);
  while (dias > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) dias--;
  }
  return paraIso(d);
}
// Ex.: R$ 1.000 à vista -> cartão R$ 1.100 em 6x de R$ 183,33
const condicoesPagamento = (total) => {
  const cartao = Math.round(total * (1 + PAGAMENTO.acrescimoCartao / 100) * 100) / 100;
  return { avista: total, cartao, parcela: cartao / PAGAMENTO.parcelas };
};

/* Margem do orçamento (só para você, não vai no PDF)
   - Custo de cada item: o que você escrever no campo "Custo interno" (total do item) ou, vazio, o preço
     de tabela ÷ o divisor do fornecedor escolhido (na demonstração, fornecedores de exemplo). Itens de valor
     fixo: o valor ÷ o mesmo divisor.
     O valor digitado à mão no item e o ajuste interno não mudam o custo (o custo não sobe porque o preço subiu).
   - Outros custos do orçamento (instalação, costura, frete, comissão) entram somados.
   - Margem = (total à vista - custos) ÷ total à vista.
   - Desconto máximo: o maior desconto no campo Desconto que ainda deixa a margem na mínima.
     A margem mínima vale para todos os orçamentos e fica guardada neste aparelho. */
/* Fornecedores: escolhidos dentro da caixa da margem. "divisor" = quantas vezes o preço de venda da
   tabela está acima do custo desse fornecedor (custo = venda ÷ divisor). "modelos" muda o divisor de um
   modelo só (ex.: { "Cortina rolô": 1.9 }). "cobre" = modelos que estão na tabela do fornecedor (sem
   "cobre", todos); os outros ficam sem custo estimado. divisor null = fornecedor ainda sem tabela: o gerador não
   inventa custo, e a margem só aparece quando o custo de cada item for escrito à mão. */
const FORNECEDORES = [
  { id: "fornecedor-a", nome: "Fornecedor A (exemplo)", divisor: 1.8 },
  { id: "fornecedor-b", nome: "Fornecedor B (exemplo)", divisor: 2 },
  { id: "fornecedor-c", nome: "Fornecedor C (exemplo)", divisor: 1.6 },
];
const MARGEM_MINIMA_PADRAO = 30;
const CHAVE_MARGEM_MINIMA = "cerinstala-demo-margem-minima";

const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const numero = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const form = document.querySelector("#orc");
const listaItens = document.querySelector("#itens");
const tplItem = document.querySelector("#tpl-item");
const erro = document.querySelector("#erro");
// Tela Recibo: recado dela e o que está aberto nela ("escolher", "doc" ou "avulso"; veja "Tela Recibo")
const reciboMsg = document.querySelector("#recibo-msg");
let modoRecibo = "escolher";
let MODELOS = []; // { nome, grupo, preco, calculo, alturamax, acessorios, fixo }

/* ---------- Utilidades ---------- */
function lerNumero(texto) {
  const n = parseFloat(String(texto || "").replace(/\s/g, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function lerMedida(texto) {
  const n = parseFloat(String(texto || "").replace(/\s/g, "").replace(",", "."));
  if (!n || n <= 0) return 0;
  if (n >= 1000) return n / 1000;
  return n > 20 ? n / 100 : n;
}
function soNumerosDecimal(campo) {
  let v = campo.value.replace(/\./g, ",").replace(/[^\d,]/g, "");
  const [a, ...b] = v.split(",");
  v = b.length ? `${a},${b.join("").slice(0, 2)}` : a;
  if (v !== campo.value) campo.value = v;
}
// Valores em R$: o ponto é separador de milhar ("1.200,23"), então é ignorado
function soValorEmReais(campo) {
  let v = campo.value.replace(/\./g, "").replace(/[^\d,]/g, "");
  const [a, ...b] = v.split(",");
  v = b.length ? `${a},${b.join("").slice(0, 2)}` : a;
  if (v !== campo.value) campo.value = v;
}
function soInteiros(campo) {
  const v = campo.value.replace(/\D/g, "");
  if (v !== campo.value) campo.value = v;
}
// Data de hoje no fuso do aparelho (não em UTC)
const hoje = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
const dataBR = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

/* ---------- Modelos (lidos do site) ---------- */
async function carregarModelos() {
  try {
    const html = await (await fetch("modelos.html", { cache: "no-store" })).text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("#sim-modelo option[data-preco]").forEach((op) => {
      MODELOS.push({
        nome: op.textContent.trim(),
        grupo: op.parentElement.tagName === "OPTGROUP" ? op.parentElement.label : "Modelos",
        preco: parseFloat(op.dataset.preco) || 0,
        calculo: op.dataset.calculo || "",
        alturamax: parseFloat(op.dataset.alturamax) || 2.8,
        acessorios: parseFloat(op.dataset.acessorios) || 0,
        acessoriosNome: op.dataset.acessoriosNome || "acessórios",
        guia: parseFloat(op.dataset.guia) || 0,
        prazo: parseInt(op.dataset.prazo, 10) || 0,
      });
    });
  } catch (e) {
    console.warn("Não foi possível ler os modelos do site", e);
  }
  // Tecidos da tabela (js/tabela-tecidos.js): coleções, opções (tubo/vias), cores e adicionais de cada modelo
  if (typeof TABELA_TECIDOS !== "undefined") {
    Object.entries(TABELA_TECIDOS).forEach(([nome, tabela]) => {
      let m = MODELOS.find((x) => x.nome === nome);
      if (!m) {
        // Modelo que só o gerador tem (ex.: painel romano, acortinado): entra logo depois do
        // modelo indicado em "depoisDe" (sem ele, depois do painel)
        const ref = MODELOS.find((x) => x.nome === (tabela.depoisDe || "Cortina painel"));
        m = { nome, grupo: ref ? ref.grupo : "Cortinas", preco: 0, calculo: tabela.calculo || "", alturamax: tabela.alturamax || 2.8, acessorios: 0, guia: 0, prazo: ref ? ref.prazo : 10 };
        MODELOS.splice(ref ? MODELOS.indexOf(ref) + 1 : MODELOS.length, 0, m);
      }
      m.tabela = tabela;
    });
  }
  // Trilho motorizado: só no gerador, logo depois da cortina motorizada
  {
    const ref = MODELOS.find((x) => x.nome === "Cortina motorizada") || MODELOS.filter((x) => x.grupo === "Cortinas").pop();
    const t = TRILHO_MOTORIZADO;
    const trilho = {
      nome: t.nome, grupo: "Cortinas", preco: t.precos[0], calculo: "linear", trilhoMotor: true,
      acessorios: 0, guia: 0, prazo: ref ? ref.prazo : 12,
      precosVariante: t.precos,
      tabela: { colecoes: [], variante: { rotulo: "Abertura", opcoes: t.aberturas } },
    };
    MODELOS.splice(ref ? MODELOS.indexOf(ref) + 1 : MODELOS.length, 0, trilho);
  }
  MODELOS.push({ nome: "Kit instalação", grupo: "Outros (valor fixo)", preco: 0, fixo: true });
  MODELOS.push({ nome: "Serviço / outro item", grupo: "Outros (valor fixo)", preco: 0, fixo: true });
}

/* Tabela de tecidos do item: coleção (categoria), opção (tubo/vias), cor e adicionais */
const colecaoDe = (m, nome) => (m && m.tabela && nome ? m.tabela.colecoes.find((c) => c.nome === nome) : null);
// Opção usada (índice no preço da coleção): a escolhida ou, na rolô em "Automático",
// R32 até 3,20 m² e 2,00 m de largura e R38 acima disso
function varianteUsada(m, dados) {
  const v = m && m.tabela && m.tabela.variante;
  if (!v) return 0;
  const i = v.opcoes.indexOf(dados.variante);
  if (i >= 0) return i;
  if (v.automatica === "rolo") {
    const l = lerMedida(dados.largura), h = lerMedida(dados.altura);
    return l * h > 3.2 || l > 2 ? 1 : 0;
  }
  return 0;
}
// Preço do m² na tabela de hoje: o da coleção (na opção usada) ou, sem coleção, o preço base do modelo
function precoTabela(m, dados) {
  if (m && m.precosVariante) return m.precosVariante[varianteUsada(m, dados)] || m.preco;
  const c = colecaoDe(m, dados.categoria);
  return c ? c.precos[varianteUsada(m, dados)] || c.precos[0] : m.preco;
}
// Muda quando muda o que define o preço (modelo, coleção ou opção): aí o item pega o preço de hoje
const chavePreco = (m, dados) => (m ? `${m.nome}|${dados.categoria || ""}|${varianteUsada(m, dados)}` : "");
function adicionaisDe(m, dados) {
  const ids = String(dados.adicionais || "").split(",").filter(Boolean);
  return ((m && m.tabela && m.tabela.adicionais) || []).filter((a) => ids.includes(a.id));
}
// Bandô do item: só nos modelos de cortina e persiana; null se não tiver
const temBando = (m) => !!(m && !m.fixo && !m.trilhoMotor && GRUPOS_COM_BANDO.includes(m.grupo));
const bandoDe = (m, dados) => (temBando(m) && BANDOS.find((b) => b.id === dados.bando)) || null;
// Motor e controle: na rolô com tubo R43 (escolhido à mão; o automático nunca vai para R43)
// e sempre no trilho motorizado (motor fixo 1,2Nm)
const motoresDo = (m) => (m && m.trilhoMotor ? TRILHO_MOTORIZADO.motores : MOTORES);
function temMotor(m, dados) {
  if (m && m.trilhoMotor) return true;
  const v = m && m.tabela && m.tabela.variante;
  return !!(v && v.automatica === "rolo" && /^R43/.test(dados.variante || ""));
}
const motorDe = (m, dados) => (temMotor(m, dados) && motoresDo(m).find((x) => x.id === dados.motor)) || null;
const controleDe = (m, dados) => (temMotor(m, dados) && CONTROLES.find((x) => x.id === dados.controle)) || null;
// Franzimento da cortina de tecido: o escolhido no item (linhos: 2,00 a 4,00) ou o padrão da linha
// (3,00 nos linhos, 2,50 no Acortinado BK). Guardado como texto "3,30".
function franzimentoUsado(m, dados) {
  const t = m && m.tabela;
  const padrao = (t && t.franzido) || TECIDO_FRANZIDO;
  const opcoes = (t && t.franzimentos) || [];
  const n = parseFloat(String(dados.franzimento || "").replace(",", "."));
  return opcoes.some((o) => Math.abs(o - n) < 1e-9) ? n : padrao;
}
// "franzimento 3,30 (2,00 x 3,30 = 6,60 m)": vai no PDF junto do tecido.
// Com "Ocultar medidas" fica só o multiplicador: "Franzimento 3x" (sem largura nem metragem)
const numeroCurto = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
function textoFranzimento(m, dados, ocultarMedidas) {
  const f = franzimentoUsado(m, dados);
  if (ocultarMedidas) return `Franzimento ${numeroCurto.format(f)}x`;
  const l = lerMedida(dados.largura);
  return `franzimento ${numero.format(f)}` + (l ? ` (${numero.format(l)} x ${numero.format(f)} = ${numero.format(l * f)} m)` : "");
}
// "Coleção Screen 3% - tubo R38 - cor 701" (vai no PDF e na conta do item)
function textoTecido(m, dados, ocultarMedidas) {
  const c = colecaoDe(m, dados.categoria);
  const v = m && m.tabela && m.tabela.variante;
  const opcao = (c || (m && m.precosVariante)) && v ? v.opcoes[varianteUsada(m, dados)] : "";
  return [
    dados.categoria && (m && m.tabela && m.tabela.rotulo === "Tecido" ? dados.categoria : `Coleção ${dados.categoria}`),
    opcao && (v.rotulo === "Tubo" ? `tubo ${opcao}` : v.rotulo === "Abertura" ? `Abertura ${opcao.toLowerCase()}` : opcao),
    dados.cor && `cor ${/^\d/.test(dados.cor) ? dados.cor : dados.cor.toLowerCase()}`,
    m && m.tabela && m.tabela.corBlackout && dados.corBlackout && `blackout ${dados.corBlackout.toLowerCase()}`,
    m && m.tabela && m.tabela.franzimentos && (c || !m.tabela.colecoes.length) && textoFranzimento(m, dados, ocultarMedidas),
    // Ocultando medidas, toda cortina de tecido mostra o franzimento (ex.: Acortinado: "Franzimento 2,5x")
    ocultarMedidas && m && m.calculo === "tecido" && !(m.tabela && m.tabela.franzimentos) && textoFranzimento(m, dados, true),
  ].filter(Boolean).join(" - ");
}

function opcoesModelo() {
  const grupos = {};
  MODELOS.forEach((m, i) => { (grupos[m.grupo] = grupos[m.grupo] || []).push(`<option value="${i}">${m.nome}</option>`); });
  return '<option value="">Selecione</option>' +
    Object.entries(grupos).map(([g, ops]) => `<optgroup label="${g}">${ops.join("")}</optgroup>`).join("");
}

/* ---------- Cálculo de um item ---------- */
function calcularItem(dados) {
  const m = MODELOS[dados.modelo];
  const qtd = Math.max(1, parseInt(dados.qtd, 10) || 1);
  if (!m) return { total: 0, calc: "", medida: "" };
  const manual = lerNumero(dados.unitario);
  // Preço guardado quando o item foi feito; sem ele (item novo ou orçamento antigo), o da tabela de hoje.
  // Adicionais em % (kit premium, base cunha) entram no m²; os de valor fixo, por peça.
  const tabelado = lerNumero(dados.precoBase) || precoTabela(m, dados);
  const adicionais = m.fixo ? [] : adicionaisDe(m, dados);
  const pct = adicionais.reduce((t, a) => t + (a.pct || 0), 0);
  const fixosPeca = adicionais.reduce((t, a) => t + (a.valor || 0), 0);
  const preco = manual || tabelado * (1 + pct / 100);
  const colecao = colecaoDe(m, dados.categoria);

  if (m.fixo) {
    return { total: preco * qtd, calc: preco ? `${qtd} x ${reais.format(preco)}` : "Informe o valor unitário.", medida: "", preco, qtd };
  }

  const largura = lerMedida(dados.largura);
  const altura = lerMedida(dados.altura);
  if (m.calculo === "linear") {
    // Trilho motorizado: metro linear da largura x preço da abertura, + motor e controle
    if (!largura) return { total: 0, calc: "Informe a largura.", medida: "", preco, qtd };
    const motor = motorDe(m, dados);
    const controle = controleDe(m, dados);
    const qtdControle = controle ? (controle.porPeca ? qtd : 1) : 0;
    const total = largura * preco * qtd + (motor ? motor.preco * qtd : 0) + (controle ? controle.preco * qtdControle : 0);
    const partes = [`${numero.format(largura)} m x ${reais.format(preco)}`];
    if (motor) partes.push(`+ ${motor.nome} ${reais.format(motor.preco)}`);
    if (qtd > 1) partes.push(`x ${qtd} peças`);
    if (controle) partes.push(`+ ${controle.nome.toLowerCase()} ${reais.format(controle.preco)}${qtdControle > 1 ? ` x ${qtdControle}` : ""}`);
    if (!motor) partes.push("· ATENÇÃO: escolha o motor do trilho");
    return { total, calc: partes.join(" "), medida: `${numero.format(largura)} m - ${numero.format(largura * qtd)} m linear`, preco, qtd };
  }
  if (!largura || !altura) return { total: 0, calc: "Informe largura e altura.", medida: "", preco, qtd };
  if (!preco) return { total: 0, calc: m.tabela ? "Escolha a coleção." : "Informe o valor unitário.", medida: "", preco, qtd };

  let real = largura * altura;
  let un = "m²";
  let extra = "";
  let avisoTecido = "";
  if (m.calculo === "tecido" && (colecao || (m.tabela && m.tabela.franzimentos && !m.tabela.colecoes.length))) {
    // Largura x franzimento (linhos e tecido com blackout: o escolhido, padrão 3,00; acortinado: 2,50).
    // Até 2,65 m de altura vai invertido; acima disso, em pé com emendas
    un = "m";
    const franzido = franzimentoUsado(m, dados);
    const limite = m.tabela.alturaInvertido || m.alturamax;
    const larguraTecido = largura * franzido;
    const conta = `${numero.format(largura)} x ${numero.format(franzido)} = ${numero.format(larguraTecido)} m`;
    if (altura <= limite + 1e-9) {
      real = larguraTecido;
      extra = `${conta}, tecido invertido`;
    } else {
      const panos = Math.ceil(larguraTecido / m.alturamax - 1e-9);
      real = panos * altura;
      extra = `${conta} de largura, tecido em pé com emendas, ${panos} pano(s) x ${numero.format(altura)} m`;
      avisoTecido = `altura acima de ${numero.format(limite)} m: não dá para inverter o tecido, confirme com o cliente`;
    }
  } else if (m.calculo === "tecido") {
    un = "m";
    const larguraTecido = largura * TECIDO_FRANZIDO;
    if (altura <= m.alturamax) {
      real = larguraTecido;
      extra = "3x a largura";
    } else {
      const panos = Math.ceil(larguraTecido / m.alturamax - 1e-9);
      real = panos * altura;
      extra = `tecido invertido, ${panos} pano(s) x ${numero.format(altura)} m`;
    }
  }
  // Área mínima: a da tabela de tecidos quando tem coleção (ex.: 1,60 m² na rolô), senão 1,5
  const areaMinima = (colecao && m.tabela.areaMinima) || AREA_MINIMA;
  const minimo = real < areaMinima;
  const cobrada = minimo ? areaMinima : real;
  // Guia opcional (rolô): (altura x 2 + largura) x valor do metro da guia, por peça
  const valorGuia = m.guia && dados.guia ? (altura * 2 + largura) * m.guia : 0;
  // Bandô opcional (cortinas e persianas): largura x valor do metro do bandô, por peça
  const bando = bandoDe(m, dados);
  const valorBando = bando ? largura * bando.preco : 0;
  // Motor (R43): por peça; controle mono canal por peça, multicanal um só por item
  const motor = motorDe(m, dados);
  const controle = controleDe(m, dados);
  const valorMotor = motor ? motor.preco * qtd : 0;
  const qtdControle = controle ? (controle.porPeca ? qtd : 1) : 0;
  const valorControle = controle ? controle.preco * qtdControle : 0;
  const total = cobrada * preco * qtd + (m.acessorios || 0) * qtd + valorGuia * qtd + valorBando * qtd + fixosPeca * qtd + valorMotor + valorControle;

  const partes = [`${numero.format(cobrada)} ${un} x ${reais.format(preco)}`];
  if (pct && !manual) partes.push(`(${reais.format(tabelado)} + ${adicionais.filter((a) => a.pct).map((a) => `${a.pct}% ${a.pdf.toLowerCase()}`).join(" + ")})`);
  adicionais.filter((a) => a.valor).forEach((a) => partes.push(`+ ${a.pdf.toLowerCase()} ${reais.format(a.valor)}`));
  if (m.acessorios) partes.push(`+ ${m.acessoriosNome || "acessórios"} ${reais.format(m.acessorios)}`);
  if (valorGuia) partes.push(`+ guia ${reais.format(valorGuia)}`);
  if (valorBando) partes.push(`+ ${bando.texto} ${reais.format(valorBando)} (${numero.format(largura)} m x ${reais.format(bando.preco)})`);
  if (qtd > 1) partes.push(`x ${qtd} peças`);
  if (motor) partes.push(`+ ${motor.nome} ${reais.format(motor.preco)}${qtd > 1 ? ` x ${qtd}` : ""}`);
  if (controle) partes.push(`+ ${controle.nome.toLowerCase()} ${reais.format(controle.preco)}${qtdControle > 1 ? ` x ${qtdControle}` : ""}`);
  if (temMotor(m, dados) && !motor) partes.push("· ATENÇÃO: tubo R43 é motorizado, escolha o motor");
  if (extra) partes.push(`(${extra})`);
  if (minimo) partes.push(`- área mínima (real ${numero.format(real)} ${un})`);
  if (avisoTecido && !colecao) partes.push(`· ATENÇÃO: ${avisoTecido}`);
  if (colecao) {
    const v = m.tabela.variante;
    if (v && v.automatica && !dados.variante) partes.push(`· tubo ${v.opcoes[varianteUsada(m, dados)]} automático`);
    // Avisos da tabela: largura máxima da coleção, área máxima do modelo e tubo R32 em peça grande
    const avisos = [];
    if (colecao.larguraMax && largura > colecao.larguraMax + 1e-9) avisos.push(`largura acima da máxima da coleção (${numero.format(colecao.larguraMax)} m)`);
    if (m.tabela.areaMaxima && real > m.tabela.areaMaxima + 1e-9) avisos.push(`área acima da máxima do modelo (${numero.format(m.tabela.areaMaxima)} m²)`);
    if (v && v.automatica && dados.variante === v.opcoes[0] && (real > 3.2 || largura > 2)) avisos.push("acima de 3,20 m² ou 2,00 m de largura use R38");
    if (avisoTecido) avisos.push(avisoTecido);
    if (avisos.length) partes.push(`· ATENÇÃO: ${avisos.join("; ")}`);
  }

  return {
    total,
    calc: partes.join(" "),
    medida: `${numero.format(largura)} x ${numero.format(altura)} m - ${numero.format(cobrada * qtd)} ${un}${minimo ? " (mín.)" : ""}`,
    preco, qtd,
  };
}

/* ---------- Itens na tela ---------- */
function adicionarItem(dados = {}) {
  const el = tplItem.content.firstElementChild.cloneNode(true);
  const sel = el.querySelector('[data-campo="modelo"]');
  sel.innerHTML = opcoesModelo();
  Object.entries(dados).forEach(([k, v]) => {
    const campo = el.querySelector(`[data-campo="${k}"]`);
    if (campo && campo.type === "checkbox") campo.checked = !!v;
    else if (campo && "value" in campo && campo.tagName !== "OUTPUT") campo.value = v;
  });
  // Coleção, opção (tubo/vias), cor e adicionais conforme o modelo (tabela de tecidos)
  const selCat = el.querySelector('[data-campo="categoria"]');
  const selVar = el.querySelector('[data-campo="variante"]');
  const selCor = el.querySelector('[data-campo="cor"]');
  const selFranz = el.querySelector('[data-campo="franzimento"]');
  const selBk = el.querySelector('[data-campo="corBlackout"]');
  const campoAdic = el.querySelector('[data-campo="adicionais"]');
  const caixaAdic = el.querySelector(".item__adicionais");
  const opcao = (valor, texto) => { const o = document.createElement("option"); o.value = valor; o.textContent = texto; return o; };
  const preencherCores = (manter) => {
    const c = colecaoDe(MODELOS[sel.value], selCat.value);
    const cores = c ? c.cores : [];
    selCor.replaceChildren(opcao("", cores.length ? "Escolha" : "-"), ...cores.map((cor) => opcao(cor, cor)));
    // Cor guardada que saiu da tabela: continua aparecendo para não sumir do orçamento
    if (manter && !cores.includes(manter)) selCor.appendChild(opcao(manter, manter));
    selCor.value = manter || "";
    selCor.closest("label").hidden = !cores.length && !manter;
  };
  const preencherTecido = (manterCat, manterCor, manterVar, manterAdic, manterFranz, manterBk) => {
    const m = MODELOS[sel.value];
    const t = m && m.tabela;
    const cats = t ? t.colecoes : [];
    selCat.replaceChildren(opcao("", cats.length ? "Escolha" : "-"), ...cats.map((c) => opcao(c.nome, c.nome)));
    if (manterCat && !colecaoDe(m, manterCat)) selCat.appendChild(opcao(manterCat, manterCat));
    selCat.value = manterCat || "";
    selCat.closest("label").hidden = !cats.length && !manterCat;
    el.querySelector(".item__categoria-rotulo").textContent = (t && t.rotulo) || "Coleção";
    // Opção: tubo na rolô (com "Automático") ou número de vias no painel
    const v = t && t.variante;
    el.querySelector(".item__variante-rotulo").textContent = v ? v.rotulo : "Opção";
    selVar.replaceChildren(...(v ? [...(v.automatica ? [opcao("", "Automático")] : []), ...v.opcoes.map((o) => opcao(o, o))] : []));
    selVar.value = v ? (v.opcoes.includes(manterVar) ? manterVar : v.automatica ? "" : v.opcoes[0]) : "";
    selVar.closest("label").hidden = !v;
    // Franzimento (cortina de tecido): 2,00 a 4,00; sem escolha fica o padrão da linha (3,00)
    const franz = (t && t.franzimentos) || [];
    selFranz.replaceChildren(...franz.map((f) => opcao(numero.format(f), numero.format(f))));
    selFranz.value = franz.length ? numero.format(franzimentoUsado(m, { franzimento: manterFranz })) : "";
    selFranz.closest("label").hidden = !franz.length;
    // Cor do blackout (linho com blackout): separada da cor do linho
    const coresBk = (t && t.corBlackout) || [];
    selBk.replaceChildren(...(coresBk.length ? [opcao("", "Escolha"), ...coresBk.map((c) => opcao(c, c))] : []));
    if (manterBk && !coresBk.includes(manterBk)) selBk.appendChild(opcao(manterBk, manterBk));
    selBk.value = coresBk.length || manterBk ? manterBk || "" : "";
    selBk.closest("label").hidden = !coresBk.length;
    // Adicionais: uma caixinha para cada um (guardados juntos, separados por vírgula)
    const marcados = String(manterAdic || "").split(",");
    const adic = (t && t.adicionais) || [];
    caixaAdic.replaceChildren(...adic.map((a) => {
      const l = document.createElement("label");
      l.className = "item__adicional";
      const c = document.createElement("input");
      c.type = "checkbox";
      c.value = a.id;
      c.checked = marcados.includes(a.id);
      l.append(c, ` ${a.nome}${a.pct ? ` (+${a.pct}%)` : a.valor ? ` (+ ${reais.format(a.valor)})` : ""}`);
      return l;
    }));
    caixaAdic.hidden = !adic.length;
    campoAdic.value = adic.filter((a) => marcados.includes(a.id)).map((a) => a.id).join(",");
    preencherCores(manterCor);
  };
  preencherTecido(dados.categoria, dados.cor, dados.variante, dados.adicionais, dados.franzimento, dados.corBlackout);
  sel.addEventListener("change", () => preencherTecido());
  selCat.addEventListener("change", () => preencherCores());
  caixaAdic.addEventListener("change", () => {
    campoAdic.value = [...caixaAdic.querySelectorAll("input:checked")].map((c) => c.value).join(",");
  });
  // Bandô: um botão para cada tipo; marcar um desmarca os outros (fica guardado no campo "bando")
  const caixaBando = el.querySelector(".item__bando");
  const campoBando = el.querySelector('[data-campo="bando"]');
  caixaBando.append(...BANDOS.map((b) => {
    const l = document.createElement("label");
    l.className = "item__adicional";
    const c = document.createElement("input");
    c.type = "checkbox";
    c.value = b.id;
    l.append(c, ` ${b.nome} (+ ${reais.format(b.preco)}/m)`);
    return l;
  }));
  const marcarBando = (id) => {
    const escolhido = BANDOS.some((b) => b.id === id) ? id : "";
    caixaBando.querySelectorAll("input").forEach((c) => { c.checked = c.value === escolhido; });
    campoBando.value = escolhido;
  };
  marcarBando(campoBando.value);
  caixaBando.addEventListener("change", (e) => marcarBando(e.target.checked ? e.target.value : ""));
  // Motor e controle: aparecem quando o tubo da rolô é R43 (motorizada)
  const caixaMotor = el.querySelector(".item__motor");
  const selMotor = el.querySelector('[data-campo="motor"]');
  const selControle = el.querySelector('[data-campo="controle"]');
  // Vem dos dados: a lista ainda está vazia aqui, e ler do <select> perderia o motor ao reabrir o orçamento
  const guardadoMotor = dados.motor || "", guardadoControle = dados.controle || "";
  const preencherMotores = (manter) => {
    const m = MODELOS[sel.value];
    const lista = motoresDo(m);
    selMotor.replaceChildren(opcao("", "Escolha o motor"), ...lista.map((x) => opcao(x.id, `${x.nome} (+ ${reais.format(x.preco)})`)));
    selMotor.value = lista.some((x) => x.id === manter) ? manter : "";
  };
  preencherMotores(guardadoMotor);
  selControle.replaceChildren(opcao("", "Sem controle (opcional)"), ...CONTROLES.map((x) => opcao(x.id, `${x.nome} (+ ${reais.format(x.preco)}${x.porPeca ? " por peça" : ""})`)));
  selControle.value = guardadoControle;
  const ajustarMotor = () => {
    const m = MODELOS[sel.value];
    const antes = selMotor.value;
    preencherMotores(antes);
    caixaMotor.hidden = !temMotor(m, { variante: selVar.value });
    if (caixaMotor.hidden) { selMotor.value = ""; selControle.value = ""; }
    ajustarPainelTecido();
  };
  selVar.addEventListener("change", ajustarMotor);
  sel.addEventListener("change", ajustarMotor);
  // Campos conforme o modelo: guia só na rolô; bandô nas cortinas e persianas;
  // item de valor fixo (avulso) não tem medidas
  const caixaGuia = el.querySelector(".item__guia");
  const medidas = el.querySelectorAll(".item__medida");
  const rotuloDesc = el.querySelector(".item__desc-rotulo");
  const ajustarCampos = () => {
    const m = MODELOS[sel.value];
    caixaGuia.hidden = !(m && m.guia);
    if (caixaGuia.hidden) caixaGuia.querySelector("input").checked = false;
    caixaBando.hidden = !temBando(m);
    if (caixaBando.hidden) marcarBando("");
    const avulso = !!(m && m.fixo);
    // Trilho motorizado: só a largura entra na conta, sem altura
    medidas.forEach((l) => { l.hidden = avulso || (l.classList.contains("c-alt") && !!(m && m.trilhoMotor)); });
    rotuloDesc.textContent = avulso ? "Nome / descrição do item (aparece no PDF)" : "Descrição (tecido, cor, comando, instalação...)";
    el.classList.toggle("item--avulso", avulso);
    ajustarPainelTecido();
  };
  // Quadro "Tecido e acabamento": some quando o modelo não tem nada para escolher ali
  const painelTecido = el.querySelector(".item__tecido");
  const ajustarPainelTecido = () => {
    painelTecido.hidden = [".item__categoria", ".item__variante", ".item__franzimento", ".item__cor", ".item__cor-blackout", ".item__adicionais", ".item__guia", ".item__bando", ".item__motor"]
      .every((s) => el.querySelector(s).hidden);
  };
  selCat.addEventListener("change", ajustarPainelTecido);
  sel.addEventListener("change", ajustarCampos);
  ajustarCampos();
  ajustarMotor();
  ["largura", "altura"].forEach((k) => {
    const c = el.querySelector(`[data-campo="${k}"]`);
    c.addEventListener("input", () => soNumerosDecimal(c));
  });
  const unitario = el.querySelector('[data-campo="unitario"]');
  unitario.addEventListener("input", () => soValorEmReais(unitario));
  const custo = el.querySelector('[data-campo="custo"]');
  custo.addEventListener("input", () => soValorEmReais(custo));
  const q = el.querySelector('[data-campo="qtd"]');
  q.addEventListener("input", () => soInteiros(q));
  el.querySelector(".item__remover").addEventListener("click", () => { el.remove(); atualizar(); });
  // Subir / descer: troca o item de lugar com o vizinho. A ordem da tela é a que fica salva e vai para o PDF
  el.querySelectorAll(".item__mover").forEach((b) => b.addEventListener("click", () => moverItem(el, Number(b.dataset.mover), b)));
  listaItens.appendChild(el);
  atualizar();
}

function moverItem(el, direcao, botao) {
  const vizinho = direcao < 0 ? el.previousElementSibling : el.nextElementSibling;
  if (!vizinho || !vizinho.classList.contains("item")) return;
  const topoAntes = el.getBoundingClientRect().top;
  if (direcao < 0) listaItens.insertBefore(el, vizinho);
  else listaItens.insertBefore(vizinho, el);
  atualizar();
  // Mantém o item que andou no mesmo lugar da tela, para dar vários toques seguidos no mesmo botão
  window.scrollBy(0, el.getBoundingClientRect().top - topoAntes);
  el.classList.remove("item--movido");
  void el.offsetWidth;
  el.classList.add("item--movido");
  if (!botao.disabled) botao.focus({ preventScroll: true });
}

function lerItem(el) {
  const d = {};
  el.querySelectorAll("[data-campo]").forEach((c) => {
    if (c.type === "checkbox") d[c.dataset.campo] = c.checked ? "1" : "";
    else if (c.tagName !== "OUTPUT" && c.tagName !== "P") d[c.dataset.campo] = c.value;
  });
  return d;
}
function lerItens() {
  return [...listaItens.querySelectorAll(".item")].map(lerItem);
}

// Totais do que está na tela
function totais() {
  return calcularTotais({
    descontoPct: form.descontoPct.value, ajusteFator: form.ajusteFator.value, frete: form.frete.value,
    desconto: form.desconto.value, descontoTipo: form.descontoTipo.value,
  }, lerItens());
}

// "+10" -> 1,10; "-10" ou "10" -> 0,90; vazio -> 1
function fatorDoAjuste(texto) {
  const a = String(texto || "").trim();
  const pct = lerNumero(a.replace(/^[+-]/, ""));
  return 1 + (a.startsWith("+") ? 1 : -1) * pct / 100;
}
// Fator já aplicado e guardado no orçamento ("1.1"); vazio ou inválido -> 1 (sem ajuste)
function fatorGuardado(v) {
  const n = parseFloat(v);
  return Number.isFinite(n) && n > 0 ? n : 1;
}
// Aplica de vez o que está no campo: junta com o ajuste já guardado e limpa o campo.
// Assim, salvar, reabrir e gerar o PDF de novo nunca aplica o mesmo ajuste duas vezes.
function aplicarAjuste({ recalcular = true } = {}) {
  if (!form.descontoPct.value.trim()) return;
  const fator = fatorGuardado(form.ajusteFator.value) * fatorDoAjuste(form.descontoPct.value);
  if (fator <= 0) return; // -100% ou mais zeraria tudo: fica no campo para corrigir
  form.ajusteFator.value = Math.abs(fator - 1) < 1e-9 ? "" : String(Math.round(fator * 1e6) / 1e6);
  form.descontoPct.value = "";
  if (recalcular) atualizar();
}
// 1,1 -> "+10%"; 0,85 -> "-15%"
function textoAjuste(fator) {
  const pct = Math.round((fator - 1) * 10000) / 100;
  return `${pct > 0 ? "+" : "-"}${numero.format(Math.abs(pct)).replace(/,00$/, "").replace(/(,\d)0$/, "$1")}%`;
}

// Totais a partir dos campos e itens (da tela ou de um rascunho guardado)
function calcularTotais(campos, listaDeItens) {
  // Ajuste interno: "+10" aumenta e "-10" (ou só "10") diminui o preço de cada item.
  // Não vira linha no PDF: o cliente só vê os itens e o subtotal já ajustados.
  // O que já foi aplicado fica guardado (ajusteFator); o campo só tem o que está sendo digitado agora.
  const fator = fatorGuardado(campos.ajusteFator) * fatorDoAjuste(campos.descontoPct);
  const itens = listaDeItens.map((d) => {
    const r = calcularItem(d);
    return { dados: d, r, totalAjustado: Math.max(0, r.total * fator) };
  });
  const subtotalSemAjuste = itens.reduce((t, i) => t + i.r.total, 0);
  const subtotal = itens.reduce((t, i) => t + i.totalAjustado, 0);
  const frete = lerNumero(campos.frete);
  // Desconto que aparece no PDF: em % (sobre o subtotal) ou em R$
  const valorDesconto = lerNumero(campos.desconto);
  const descontoEmPct = (campos.descontoTipo || "R$") === "%";
  const desconto = Math.min(subtotal, descontoEmPct ? subtotal * valorDesconto / 100 : valorDesconto);
  return {
    itens, subtotal, frete, desconto,
    descontoPct: descontoEmPct && valorDesconto ? valorDesconto : 0,
    ajusteInterno: subtotal - subtotalSemAjuste,
    total: Math.max(0, subtotal + frete - desconto),
  };
}

// Custo estimado de um item pela tabela (ver "Margem do orçamento" lá em cima)
const fornecedorAtual = () => FORNECEDORES.find((f) => f.id === form.fornecedor.value) || FORNECEDORES[0];
const divisorDe = (f, m) => (f.cobre && !(m && f.cobre.includes(m.nome)) ? null : (f.modelos && m && f.modelos[m.nome]) || f.divisor);
function custoEstimado(d, f) {
  const m = MODELOS[d.modelo];
  if (!m) return 0;
  const venda = m.fixo ? calcularItem(d).total : calcularItem({ ...d, unitario: "" }).total;
  const divisor = divisorDe(f, m);
  return divisor ? venda / divisor : 0;
}
// Põe no campo a margem mínima guardada neste aparelho (o reset do formulário apagaria)
function mostrarMargemMinima() {
  let guardada = "";
  try { guardada = localStorage.getItem(CHAVE_MARGEM_MINIMA) || ""; } catch (e) {}
  document.querySelector("#margem-minima").value = guardada || String(MARGEM_MINIMA_PADRAO);
}
function margemMinima() {
  const n = parseFloat(String(document.querySelector("#margem-minima").value || "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n < 100 ? n : MARGEM_MINIMA_PADRAO;
}
function calcularMargem(t, outrosCustos, minima, f) {
  const itens = t.itens.map((i) => {
    const manual = lerNumero(i.dados.custo);
    return { manual: !!manual, custo: manual || custoEstimado(i.dados, f), tem: !!MODELOS[i.dados.modelo] };
  });
  const custo = itens.reduce((s, i) => s + i.custo, 0) + outrosCustos;
  const venda = t.total;
  const sobra = venda - custo;
  // Total à vista mais baixo que ainda dá a margem mínima, e o desconto (no campo Desconto) que leva até ele
  const vendaMinima = custo / (1 - minima / 100);
  const descontoMax = Math.max(0, Math.min(t.subtotal, t.subtotal + t.frete - vendaMinima));
  return {
    custo, venda, sobra, minima, vendaMinima, descontoMax,
    pct: venda ? (sobra / venda) * 100 : 0,
    descontoMaxPct: t.subtotal ? (descontoMax / t.subtotal) * 100 : 0,
    estimados: itens.filter((i) => i.tem && !i.manual).length,
    manuais: itens.filter((i) => i.tem && i.manual).length,
    // Item sem custo (fornecedor sem tabela e nada escrito): sem ele a margem sairia errada
    faltando: itens.filter((i) => i.tem && !i.custo).length,
    itens,
  };
}
const pctCurto = (n) => `${numero.format(n).replace(/,00$/, "").replace(/(,\d)0$/, "$1")}%`;
function atualizarMargem(t) {
  const caixa = document.querySelector("#margem");
  caixa.hidden = !t.total;
  if (!t.total) return;
  const f = fornecedorAtual();
  const g = calcularMargem(t, lerNumero(form.outrosCustos.value), margemMinima(), f);
  // Campo Custo de cada item: mostra o estimado enquanto estiver vazio
  [...listaItens.querySelectorAll(".item")].forEach((el, i) => {
    const it = g.itens[i];
    el.querySelector('[data-campo="custo"]').placeholder = it && it.tem && it.custo ? `≈ ${reais.format(it.custo)}` : "escreva o custo";
  });
  if (g.faltando) {
    caixa.classList.remove("margem--baixa", "margem--ok");
    document.querySelector("#m-custo").textContent = "—";
    document.querySelector("#m-sobra").textContent = "—";
    document.querySelector("#m-pct").textContent = "—";
    document.querySelector("#m-desconto").textContent = "—";
    document.querySelector("#m-desconto-valor").textContent = "";
    document.querySelector("#dica-margem").textContent =
      `Falta o custo de ${g.faltando === 1 ? "1 item" : `${g.faltando} itens`}. ${f.divisor ? `${g.faltando === 1 ? "Ele não está" : "Eles não estão"} na tabela ${f.nome}. ` : `${f.nome} ainda não tem tabela de custo cadastrada. `}` +
      "Escreva o custo no campo Custo interno de cada item, ou escolha um fornecedor com tabela.";
    return;
  }
  const baixa = g.pct < g.minima - 1e-9;
  caixa.classList.toggle("margem--baixa", baixa);
  caixa.classList.toggle("margem--ok", !baixa);
  document.querySelector("#m-custo").textContent = reais.format(g.custo);
  document.querySelector("#m-sobra").textContent = reais.format(g.sobra);
  document.querySelector("#m-pct").textContent = pctCurto(g.pct);
  document.querySelector("#m-desconto").textContent = baixa ? "Nenhum" : pctCurto(Math.floor(g.descontoMaxPct * 10) / 10);
  document.querySelector("#m-desconto-valor").textContent = baixa ? "" : `até ${reais.format(g.descontoMax)}`;
  const base = [
    g.estimados && `${g.estimados === 1 ? "1 item com custo estimado" : `${g.estimados} itens com custo estimado`} pela tabela ${f.nome} (preço ÷ ${numeroCurto.format(f.divisor)})`,
    g.manuais && `${g.manuais === 1 ? "1 item com o custo que você escreveu" : `${g.manuais} itens com o custo que você escreveu`}`,
  ].filter(Boolean).join(" e ");
  const jaDado = t.desconto ? ` Você já deu ${reais.format(t.desconto)} (${pctCurto(t.desconto / t.subtotal * 100)}), e isso já está contado.` : "";
  document.querySelector("#dica-margem").textContent = (baixa
    ? `Abaixo da margem mínima de ${pctCurto(g.minima)}: para chegar nela, o total à vista precisa ser pelo menos ${reais.format(g.vendaMinima)}.`
    : `Dá para dar até ${pctCurto(Math.floor(g.descontoMaxPct * 10) / 10)} no campo Desconto (${reais.format(g.descontoMax)}) e ainda ficar com ${pctCurto(g.minima)} de margem.${jaDado}`) +
    (base ? ` Custo: ${base}. Quando souber o custo real de um item, escreva no campo Custo interno do item.` : "");
}

// Texto do preço como fica guardado no item ("173,91"): lerNumero lê a vírgula como decimal
const precoParaTexto = (v) => String(Math.round(v * 100) / 100).replace(".", ",");
function atualizar() {
  // Item com modelo e ainda sem preço guardado: guarda o da tabela de hoje
  listaItens.querySelectorAll(".item").forEach((el) => {
    const m = MODELOS[el.querySelector('[data-campo="modelo"]').value];
    const base = el.querySelector('[data-campo="precoBase"]');
    const chave = el.querySelector('[data-campo="precoChave"]');
    const d = lerItem(el);
    const atual = chavePreco(m, d);
    // Orçamento antigo (sem chave): mantém o preço guardado e só anota a chave
    if (m && !m.fixo && base.value && !chave.value) chave.value = atual;
    // Item novo, ou mudou modelo/coleção/opção: guarda o preço da tabela de hoje
    if (m && !m.fixo && (!base.value || chave.value !== atual)) { base.value = precoParaTexto(precoTabela(m, d)); chave.value = atual; }
    if (!m || m.fixo) { base.value = ""; chave.value = ""; }
  });
  const t = totais();
  [...listaItens.querySelectorAll(".item")].forEach((el, i) => {
    const { r, totalAjustado } = t.itens[i];
    // Valor do item = o que vai para o PDF (já com o ajuste interno)
    el.querySelector('[data-campo="total"]').textContent = reais.format(totalAjustado);
    // Topo do item: número e "Ambiente · Modelo" para achar o item fácil na lista
    el.querySelector(".item__num").textContent = i + 1;
    // Primeiro não sobe, último não desce; com um item só, as setas somem
    const [subir, descer] = el.querySelectorAll(".item__mover");
    subir.disabled = i === 0;
    descer.disabled = i === t.itens.length - 1;
    el.querySelector(".item__ordem").hidden = t.itens.length < 2;
    const mod = MODELOS[t.itens[i].dados.modelo];
    el.querySelector(".item__titulo").textContent =
      [String(t.itens[i].dados.ambiente || "").trim(), mod && mod.nome].filter(Boolean).join(" · ") || "Novo item";
    const m = MODELOS[t.itens[i].dados.modelo];
    const base = lerNumero(t.itens[i].dados.precoBase);
    const tabela = m && !m.fixo ? precoTabela(m, t.itens[i].dados) : 0;
    const antigo = m && !m.fixo && base && Math.abs(base - tabela) > 0.005 && !lerNumero(t.itens[i].dados.unitario);
    el.querySelector('[data-campo="calc"]').textContent = r.calc +
      (t.ajusteInterno && r.total ? ` · sem ajuste: ${reais.format(r.total)}` : "") +
      (antigo ? ` · preço de quando foi feito (tabela de hoje: ${reais.format(tabela)})` : "");
    el.querySelector('[data-campo="unitario"]').placeholder = m && !m.fixo ? `${reais.format(base || tabela)} (auto)` : "valor";
  });
  // Algum item com preço diferente da tabela de hoje: avisa e oferece atualizar
  const diferentes = t.itens.filter((i) => {
    const m = MODELOS[i.dados.modelo];
    const base = lerNumero(i.dados.precoBase);
    return m && !m.fixo && base && Math.abs(base - precoTabela(m, i.dados)) > 0.005 && !lerNumero(i.dados.unitario);
  }).length;
  document.querySelector("#aviso-precos").hidden = !diferentes;
  document.querySelector("#aviso-precos-texto").textContent = diferentes
    ? `${diferentes === 1 ? "1 item está" : `${diferentes} itens estão`} com o preço de quando o orçamento foi feito, diferente da tabela de hoje.`
    : "";
  document.querySelector("#r-subtotal").textContent = reais.format(t.subtotal);
  document.querySelector("#r-frete").textContent = reais.format(t.frete);
  document.querySelector("#r-desconto-rotulo").textContent = t.descontoPct ? `Desconto (${numero.format(t.descontoPct).replace(",00", "")}%)` : "Desconto";
  document.querySelector("#r-desconto").textContent = reais.format(t.desconto);
  // Só para você: quanto o ajuste interno mexeu no valor (não vai para o PDF)
  const fatorAplicado = fatorGuardado(form.ajusteFator.value);
  const digitando = form.descontoPct.value.trim() && fatorDoAjuste(form.descontoPct.value) !== 1;
  const valorAjuste = `${t.ajusteInterno > 0 ? "+" : "-"} ${reais.format(Math.abs(t.ajusteInterno))}`;
  document.querySelector("#dica-ajuste-texto").textContent = digitando
    ? `Ajuste interno: ${valorAjuste} no preço dos itens. Ao sair do campo ele fica aplicado e guardado no orçamento. Não aparece no PDF.`
    : fatorAplicado !== 1
      ? `Ajuste interno de ${textoAjuste(fatorAplicado)} já aplicado e guardado: ${valorAjuste} embutido no preço dos itens e no subtotal. Não aparece no PDF e não é aplicado de novo ao reabrir.`
      : "O ajuste interno entra no preço de cada item e não aparece no PDF. Use -10 para baixar 10% ou +10 para aumentar 10%.";
  document.querySelector("#tirar-ajuste").hidden = fatorAplicado === 1 || !!digitando;
  document.querySelector("#r-total").textContent = reais.format(t.total);
  atualizarMargem(t);
  atualizarDatas(t);
  atualizarRecibo(t);
  if (typeof desenharNotas === "function") desenharNotas();
  // Forma de pagamento: texto calculado pelo total, até você editar à mão
  if (form.pagamentoAuto.value === "1") form.pagamento.value = textoPagamentoPadrao(t.total);
  // Texto editado à mão com valores em R$ que não batem com o total de agora: avisa
  const p = condicoesPagamento(t.total);
  const valoresTexto = form.pagamento.value.match(/R\$\s?[\d.]+,\d{2}/g) || [];
  const atuais = [t.total, p.avista, p.cartao, p.parcela].map((v) => reais.format(v).replace(/\s/g, " "));
  const desatualizado = form.pagamentoAuto.value !== "1" && t.total && valoresTexto.length &&
    !valoresTexto.some((v) => atuais.includes(v.replace(/R\$\s?/, "R$ ").replace(/\s/g, " ")));
  const dicaPag = document.querySelector("#dica-pagamento");
  dicaPag.classList.toggle("dica--alerta", !!desatualizado);
  dicaPag.textContent = form.pagamentoAuto.value === "1"
    ? "Preenchido sozinho pelo total. Pode editar à vontade."
    : desatualizado
      ? `Atenção: o total mudou (${reais.format(t.total)}) e os valores deste texto não batem mais. Confira, ou apague tudo para recalcular.`
      : "Texto editado por você (não muda mais sozinho). Apague tudo para voltar ao cálculo automático.";
  salvarRascunho();
}

function textoPagamentoPadrao(total) {
  if (!total) return "";
  const p = condicoesPagamento(total);
  return `À vista: ${reais.format(p.avista)}\n` +
    `Cartão: ${reais.format(p.cartao)} em até ${PAGAMENTO.parcelas}x de ${reais.format(p.parcela)}`;
}

// Validade (só orçamento) e previsão de entrega calculada pelos prazos dos itens
function atualizarDatas(t) {
  const ehPedido = form.tipo.value === "Pedido";
  document.querySelector("#campo-validade").hidden = ehPedido;
  document.querySelector("#campo-origem").hidden = !ehPedido;
  if (form.data.value && !form.validade.value) form.validade.value = somarDias(form.data.value, VALIDADE_DIAS);

  const maiorPrazo = Math.max(0, ...t.itens.map((i) => (MODELOS[i.dados.modelo] || {}).prazo || 0));
  const dica = document.querySelector("#dica-prazo");
  if (!maiorPrazo || !form.data.value) { dica.textContent = ""; return; }
  if (form.previsaoAuto.value === "1") form.previsao.value = somarDiasUteis(form.data.value, maiorPrazo + DIAS_INSTALACAO);
  dica.textContent = form.previsaoAuto.value === "1"
    ? `Previsão calculada: ${maiorPrazo} dias úteis de produção (maior prazo entre os itens) + ${DIAS_INSTALACAO} de instalação.`
    : "Previsão definida à mão. Apague a data para voltar ao cálculo automático.";
}

/* ---------- Rascunho (só neste aparelho) ---------- */
// Tudo o que está na tela: { campos, itens } (serve para o rascunho e para salvar no servidor)
function dadosAtuais() {
  const campos = {};
  [...form.elements].forEach((c) => {
    if (c.name && c.type !== "file") campos[c.name] = c.type === "checkbox" ? c.checked : c.value;
  });
  // Guarda também o nome do modelo, para não trocar de modelo se a lista mudar
  const itens = lerItens().map((d) => ({ ...d, nome: MODELOS[d.modelo] ? MODELOS[d.modelo].nome : "" }));
  return { campos, itens };
}
function salvarRascunho() {
  try { localStorage.setItem(chaveRascunho, JSON.stringify(dadosAtuais())); } catch (e) {}
}
// Itens guardados -> itens com o modelo certo da lista atual (pelo nome)
function itensComModelo(itens) {
  return (itens || []).map(({ nome, ...d }) => {
    // Acortinado BK era coleção da "Cortina de tecido com blackout"; agora é modelo próprio
    if (nome === "Cortina de tecido com blackout" && d.categoria === "Acortinado BK") nome = "Cortina acortinado";
    if (nome) { const i = MODELOS.findIndex((m) => m.nome === nome); d.modelo = i >= 0 ? String(i) : ""; }
    return d;
  });
}
// Coloca na tela um orçamento guardado ({ campos, itens })
function aplicarDados(r) {
  limparFormulario();
  listaItens.innerHTML = "";
  Object.entries(r.campos || {}).forEach(([k, v]) => {
    const c = form[k];
    if (!c || c.type === "file") return;
    if (c.type === "checkbox") c.checked = v === true;
    else c.value = v;
  });
  // Rascunho de antes do desconto em %: o desconto dele era em R$
  if (!("descontoTipo" in (r.campos || {}))) form.descontoTipo.value = "R$";
  const itens = itensComModelo(r.itens);
  (itens.length ? itens : [{}]).forEach((d) => adicionarItem(d));
  // Orçamento salvo com o ajuste ainda no campo (antes desta versão): passa a ficar guardado como aplicado
  aplicarAjuste({ recalcular: false });
}
function carregarRascunho() {
  try { return JSON.parse(localStorage.getItem(chaveRascunho)); } catch (e) { return null; }
}
// Campo oculto não volta sozinho com o reset: sem isto o novo herdaria dados do anterior
function limparFormulario() {
  form.reset();
  form.idServidor.value = "";
  form.clienteSalvo.value = "";
  form.numeroSalvo.value = "";
  form.tipoSalvo.value = "";
  form.convertidoEm.value = "";
  form.previsaoAuto.value = "1";
  form.pagamentoAuto.value = "1";
  form.recibos.value = "";
  form.ajusteFator.value = "";
  mostrarMargemMinima();
}
function novoOrcamento() {
  voltarExtrato.hidden = true;
  limparFormulario();
  listaItens.innerHTML = "";
  form.numero.value = "";
  form.data.value = hoje();
  form.validade.value = somarDias(form.data.value, VALIDADE_DIAS);
  form.consideracoes.value = CONSIDERACOES_PADRAO;
  adicionarItem();
}

// Mudou a previsão na mão: para de calcular sozinho. Apagou: volta ao automático
form.previsao.addEventListener("input", () => { form.previsaoAuto.value = form.previsao.value ? "" : "1"; });
// Editou a forma de pagamento: fica como você escreveu. Apagou tudo: volta ao automático
form.pagamento.addEventListener("input", () => { form.pagamentoAuto.value = form.pagamento.value.trim() ? "" : "1"; });
// Mudou a data do orçamento: a validade acompanha (e o número, se o mês mudou)
form.data.addEventListener("change", () => {
  if (form.data.value) form.validade.value = somarDias(form.data.value, VALIDADE_DIAS);
  sugerirNumero();
});
// Trocou entre orçamento e pedido: cada um tem a sua sequência
form.tipo.addEventListener("change", () => {
  marcarConversao();
  sugerirNumero();
});
/* Orçamento salvo que virou pedido: guarda o nº do orçamento ("Veio do orçamento nº") e o dia.
   Ao salvar, o pedido conta como orçamento convertido no painel (no mês do orçamento). */
function marcarConversao() {
  const eraOrcamento = form.idServidor.value && form.tipoSalvo.value !== "Pedido" && RE_NUMERO_ORC.test(form.numeroSalvo.value.trim());
  if (form.tipo.value === "Pedido") {
    if (eraOrcamento && !form.orcamentoOrigem.value.trim()) {
      form.orcamentoOrigem.value = form.numeroSalvo.value.trim();
      form.convertidoEm.value = hoje();
      aviso(`Orçamento nº ${form.orcamentoOrigem.value} virando pedido. Clique em "Salvar": ele ganha o número de pedido ` +
        `e fica registrado como orçamento convertido.`);
    }
  } else if (eraOrcamento && form.orcamentoOrigem.value.trim() === form.numeroSalvo.value.trim()) {
    // Desistiu antes de salvar: volta a ser só o orçamento
    form.orcamentoOrigem.value = "";
    form.convertidoEm.value = "";
    aviso("");
  }
  atualizar();
}
form.orcamentoOrigem.addEventListener("change", () => {
  form.orcamentoOrigem.value = form.orcamentoOrigem.value.trim().toUpperCase().replace(/\s+/g, " ");
  if (form.orcamentoOrigem.value && !form.convertidoEm.value) form.convertidoEm.value = hoje();
  if (!form.orcamentoOrigem.value) form.convertidoEm.value = "";
  salvarRascunho();
});

/* ---------- Máscaras simples ---------- */
form.telefone.addEventListener("input", () => {
  const d = form.telefone.value.replace(/\D/g, "").slice(0, 11);
  let v = d;
  if (d.length > 2) v = `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length === 11) v = `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7)}`;
  else if (d.length > 6) v = `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  form.telefone.value = v;
});
form.cep.addEventListener("input", () => {
  const d = form.cep.value.replace(/\D/g, "").slice(0, 8);
  form.cep.value = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
});
form.frete.addEventListener("input", () => soValorEmReais(form.frete));
// Desconto: em R$ o ponto é milhar ("1.200"); em % o ponto é decimal ("5.5" = 5,5%) e vai até 100
// Margem fechada por padrão: o botão (toque ou clique) abre e fecha; tocar fora dela fecha de novo
{
  const caixa = document.querySelector("#margem");
  const botao = document.querySelector("#margem-abrir");
  const abrirMargem = (aberta) => { caixa.classList.toggle("margem--aberta", aberta); botao.setAttribute("aria-expanded", String(aberta)); };
  botao.addEventListener("click", () => abrirMargem(!caixa.classList.contains("margem--aberta")));
  document.addEventListener("pointerdown", (e) => { if (!caixa.contains(e.target)) abrirMargem(false); });
}
// Lista de fornecedores (o primeiro é o padrão de orçamento novo e dos antigos, que não tinham)
form.fornecedor.replaceChildren(...FORNECEDORES.map((f) => { const o = document.createElement("option"); o.value = f.id; o.textContent = f.nome; return o; }));
// Margem: outros custos em R$ e margem mínima guardada neste aparelho (vale para todos os orçamentos)
form.outrosCustos.addEventListener("input", () => soValorEmReais(form.outrosCustos));
{
  const campo = document.querySelector("#margem-minima");
  mostrarMargemMinima();
  campo.addEventListener("input", () => {
    soNumerosDecimal(campo);
    if (lerNumero(campo.value) >= 100) campo.value = "99";
    try { localStorage.setItem(CHAVE_MARGEM_MINIMA, campo.value); } catch (e) {}
  });
  // Saiu do campo vazio: volta para a que está valendo
  campo.addEventListener("blur", () => {
    if (campo.value.trim()) return;
    try { localStorage.removeItem(CHAVE_MARGEM_MINIMA); } catch (e) {}
    mostrarMargemMinima();
    atualizar();
  });
}
form.desconto.addEventListener("input", () => {
  if (form.descontoTipo.value !== "%") return soValorEmReais(form.desconto);
  soNumerosDecimal(form.desconto);
  if (lerNumero(form.desconto.value) > 100) form.desconto.value = "100";
});
// Trocou R$ <-> %: converte para o mesmo desconto (R$ 50 num subtotal de R$ 1.000 vira 5%)
let tipoDescontoAnterior = form.descontoTipo.value;
form.descontoTipo.addEventListener("focus", () => { tipoDescontoAnterior = form.descontoTipo.value; });
form.descontoTipo.addEventListener("change", () => {
  const valor = lerNumero(form.desconto.value);
  const sub = totais().subtotal;
  if (valor && sub && tipoDescontoAnterior !== form.descontoTipo.value) {
    const novo = form.descontoTipo.value === "%" ? Math.min(100, valor / sub * 100) : sub * valor / 100;
    form.desconto.value = numero.format(novo).replace(/\./g, "").replace(/,00$/, "");
  }
  tipoDescontoAnterior = form.descontoTipo.value;
});
// Ajuste (%): aceita um sinal + ou - no começo e depois só números
form.descontoPct.addEventListener("input", () => {
  const c = form.descontoPct;
  const sinal = (c.value.trim().match(/^[+-]/) || [""])[0];
  const resto = { value: c.value.replace(/^\s*[+-]/, "") };
  soNumerosDecimal(resto);
  const v = sinal + resto.value;
  if (v !== c.value) c.value = v;
});
// Ao sair do campo (ou com Enter) o ajuste fica aplicado e guardado, e o campo volta vazio.
// Sem sinal conta como desconto ("10" = -10%)
form.descontoPct.addEventListener("blur", () => aplicarAjuste());
form.descontoPct.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); aplicarAjuste(); }
});
document.querySelector("#tirar-ajuste").addEventListener("click", () => {
  if (!confirm("Tirar o ajuste interno? Os itens voltam ao preço sem ajuste.")) return;
  form.ajusteFator.value = "";
  atualizar();
});

form.addEventListener("input", atualizar);
form.addEventListener("change", atualizar);
document.querySelector("#add-item").addEventListener("click", () => adicionarItem());
// Passa todos os itens para o preço da tabela de hoje
document.querySelector("#usar-precos-atuais").addEventListener("click", () => {
  if (!confirm("Atualizar os itens para os preços da tabela de hoje? O valor do orçamento vai mudar.")) return;
  listaItens.querySelectorAll('[data-campo="precoBase"]').forEach((c) => { c.value = ""; });
  atualizar();
});
// Item avulso: já vem como "Serviço / outro item" (valor fixo), com o cursor no nome
document.querySelector("#add-avulso").addEventListener("click", () => {
  const i = MODELOS.findIndex((m) => m.nome === "Serviço / outro item");
  adicionarItem({ modelo: i >= 0 ? String(i) : "" });
  const novo = listaItens.lastElementChild;
  novo.querySelector('[data-campo="descricao"]').focus();
});
// Guarda o que está na tela (se tiver algo). A tela é liberada na hora; o envio ao servidor segue por trás
function fecharAtual() {
  aplicarAjuste();
  const t = totais();
  const temAlgo = !!form.cliente.value.trim() || t.total > 0;
  let envio = Promise.resolve();
  if (temAlgo) {
    separarSeTrocouCliente();
    const dados = dadosAtuais();
    const idFechado = form.idServidor.value;
    envio = api("POST", "/orcamentos", { id: idFechado, dados, resumo: resumoPara(dados, t.total) })
      .then((r) => { if (r && r.ok) anotarRecente(r.id, resumoRecente(dados, t.total, r, !idFechado)); return r; })
      .catch(() => null);
  }
  // Se veio de um link ou da lista, aquele continua guardado; o novo usa o rascunho geral
  if (chaveRascunho !== CHAVE_RASCUNHO) {
    chaveRascunho = CHAVE_RASCUNHO;
    history.replaceState(null, "", location.pathname);
  }
  erro.hidden = true;
  return { envio };
}
// Número do novo: o próximo do mês e do tipo, pedido ao servidor depois que o anterior foi salvo
// (tela vazia não é salva, então não gasta número)
async function numerarNovo({ envio }) {
  form.numero.value = "";
  atualizar();
  salvarRascunho();
  await envio;
  await sugerirNumero();
}
// "Novo orçamento": no topo da página (em qualquer tela) e no fim do formulário
["#novo", "#novo-topo"].forEach((s) => document.querySelector(s).addEventListener("click", () => {
  if (!confirm("Começar um orçamento novo? O atual é salvo e sai da tela.")) return;
  const fechado = fecharAtual();
  novoOrcamento();
  mostrarTela("orcamento", { rolar: false });
  window.scrollTo({ top: 0 });
  numerarNovo(fechado);
}));

/* ---------- PDF ---------- */
// O PDF usa a fonte padrão (Latin-1): troca caracteres que ela não tem
const txt = (s) => String(s || "")
  .replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/→/g, "->").replace(/[^\x00-\xFF]/g, "");

function imagemParaDataURL(src, max = 1400, tipo = "image/jpeg") {
  return new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * r);
      c.height = Math.round(img.naturalHeight * r);
      const g = c.getContext("2d");
      if (tipo === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(img, 0, 0, c.width, c.height);
      ok({ data: c.toDataURL(tipo, 0.85), w: c.width, h: c.height });
    };
    img.onerror = falha;
    img.src = src;
  });
}
const arquivoParaURL = (f) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });

/* ---------- Partes comuns dos PDFs (orçamento, pedido e recibo) ---------- */
const PDF_W = 210, PDF_M = 14, PDF_AZUL = [26, 26, 26], PDF_LARANJA = [242, 182, 0], PDF_CINZA = [90, 96, 94];
// Título, logo, dados da EDD (esquerda) e do cliente (direita). Devolve onde começa a faixa
async function cabecalhoPDF(doc, rotulo, vendedor) {
  const W = PDF_W, M = PDF_M, AZUL = PDF_AZUL;
  const f = form;
  // Cabeçalho
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...AZUL);
  doc.text(txt(rotulo.toUpperCase()), M, 13);
  doc.setDrawColor(...AZUL); doc.setLineWidth(0.4); doc.line(M + doc.getTextWidth(txt(rotulo.toUpperCase())) + 4, 12, W - M, 12);

  try {
    const logo = await imagemParaDataURL(EMPRESA.logo, 480, "image/png");
    const lw = 25; doc.addImage(logo.data, "PNG", M, 18, lw, lw * logo.h / logo.w);
  } catch (e) {
    doc.setFontSize(18); doc.text(EMPRESA.nome, M, 30);
  }

  // Dados da empresa (esquerda) e do cliente (direita) começam na mesma linha
  const Y_NOME = 46, Y_LINHAS = 50.5, ENTRELINHA = 4.2;
  doc.setTextColor(30, 37, 35); doc.setFont("helvetica", "bold"); doc.setFontSize(9.5);
  doc.text(EMPRESA.nome, M, Y_NOME);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
  let y = Y_LINHAS;
  EMPRESA.linhas.forEach((l) => { doc.text(txt(l), M, y); y += ENTRELINHA; });
  if (vendedor) { doc.text(txt(`Vendedor: ${vendedor}`), M, y); y += ENTRELINHA; }

  // Cliente: encostado no canto direito, nas mesmas linhas dos dados da EDD
  const XD = W - M, LARG_C = 85;
  doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...AZUL);
  doc.text("CLIENTE", XD, Y_NOME - 5, { align: "right" });
  doc.setTextColor(30, 37, 35); doc.setFontSize(9.5);
  doc.text(txt(f.cliente.value), XD, Y_NOME, { align: "right", maxWidth: LARG_C });
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
  let yc = Y_LINHAS;
  [f.documento.value && `CPF/CNPJ: ${f.documento.value}`, f.endereco.value, [f.bairro.value, f.cidade.value].filter(Boolean).join(" - "),
    f.cep.value && `CEP ${f.cep.value}`, f.telefone.value && `Tel.: ${f.telefone.value}`]
    .filter(Boolean).forEach((l) => {
      // Linha longa (ex.: endereço) quebra em mais de uma, sem invadir a margem
      doc.splitTextToSize(txt(l), LARG_C).forEach((parte) => { doc.text(parte, XD, yc, { align: "right" }); yc += ENTRELINHA; });
    });

  return Math.max(y, yc) + 6;
}
// Faixa de informações entre duas linhas azuis; a última coluna fica em destaque
function faixaPDF(doc, yi, info) {
  const W = PDF_W, M = PDF_M, AZUL = PDF_AZUL, CINZA = PDF_CINZA;
  doc.setDrawColor(...AZUL); doc.setLineWidth(0.6); doc.line(M, yi, W - M, yi);
  const colW = (W - 2 * M) / info.length;
  const ultima = info.length - 1;
  info.forEach(([rotulo, valor], i) => {
    const x = M + colW * i;
    const destaque = i === ultima;
    if (destaque) { doc.setFillColor(255, 244, 204); doc.rect(x, yi + 1.5, colW, 17, "F"); }
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...CINZA);
    doc.text(txt(rotulo), x + colW / 2, yi + 7, { align: "center" });
    doc.setFont("helvetica", "bold"); doc.setFontSize(destaque ? 13 : 11.5);
    if (destaque) doc.setTextColor(...AZUL); else doc.setTextColor(30, 37, 35);
    doc.text(txt(valor), x + colW / 2, yi + 14.5, { align: "center" });
  });
  doc.setLineWidth(0.6); doc.line(M, yi + 20, W - M, yi + 20);
}
// Rodapé em todas as páginas
function rodapePDF(doc, textoDireita) {
  const W = PDF_W, M = PDF_M;
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setDrawColor(...PDF_LARANJA); doc.setLineWidth(0.8); doc.line(M, 287, W - M, 287);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...PDF_CINZA);
    doc.text(txt(`${EMPRESA.nome} - ${EMPRESA.site} - (85) 9 9163-6764`), M, 291.5);
    doc.text(txt(`${textoDireita}${paginas > 1 ? ` - Pág. ${p}/${paginas}` : ""}`), W - M, 291.5, { align: "right" });
  }
}

async function gerarPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, M = 14, AZUL = [26, 26, 26], LARANJA = [242, 182, 0], CINZA = [90, 96, 94];
  const t = totais();
  const f = form;
  const tipo = f.tipo.value || "Orçamento"; // "Orçamento" ou "Pedido"
  const ocultarMedidas = f.ocultarMedidas.checked;

  const yi = await cabecalhoPDF(doc, tipo, f.vendedor.value);
  faixaPDF(doc, yi, [
    [`Nº do ${tipo}`, f.numero.value || "-"],
    ["Data", dataBR(f.data.value)],
    // Pedido fechado não tem validade
    ...(tipo === "Pedido" ? [] : [["Válido até", dataBR(f.validade.value) || "-"]]),
    ["Previsão de Entrega", dataBR(f.previsao.value) || "A combinar"],
    ["Valor Total", numero.format(t.total)],
  ]);

  // Tabela de itens
  const itensPDF = t.itens.filter((i) => MODELOS[i.dados.modelo]);
  // Foto da amostra do tecido escolhido (catálogo de tecidos), ao lado da descrição de cada item
  const amostras = await Promise.all(itensPDF.map(async ({ dados }) => {
    const src = typeof amostraDoTecido === "function" && MODELOS[dados.modelo].tabela ? amostraDoTecido(dados.categoria, dados.cor) : "";
    if (!src) return null;
    try { return await imagemParaDataURL(src, 300); } catch (e) { return null; }
  }));
  const AMOSTRA_W = 16, AMOSTRA_H = 10.7;
  const linhas = itensPDF.map(({ dados, r, totalAjustado }) => {
    const m = MODELOS[dados.modelo];
    // Item de valor fixo com descrição: a própria descrição vira o título (sem "SERVIÇO / OUTRO ITEM")
    const titulo = m.fixo && dados.descricao ? "" : m.nome.toUpperCase();
    // Tecido logo abaixo do modelo ("Coleção Screen 3% - tubo R38 - cor 701") e os adicionais
    const adicionais = adicionaisDe(m, dados).map((a) => a.pdf).join(", ");
    const bando = bandoDe(m, dados);
    const motor = motorDe(m, dados), controle = controleDe(m, dados);
    const desc = [titulo, textoTecido(m, dados, ocultarMedidas), adicionais, m.guia && dados.guia && "Com guia", bando && `Com ${bando.texto}`, motor && motor.nome, controle && controle.nome, dados.descricao, !ocultarMedidas && r.medida].filter(Boolean).join("\n");
    // Preço já com o ajuste interno embutido
    return [txt(dados.ambiente || "-"), txt(desc), String(r.qtd || 1), txt(reais.format(totalAjustado))];
  });
  doc.autoTable({
    startY: yi + 25,
    head: [["AMBIENTE", "DESCRIÇÃO", "QTD", "PREÇO"]],
    body: linhas,
    theme: "plain",
    margin: { left: M, right: M },
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 }, textColor: [30, 37, 35], valign: "top" },
    headStyles: { fontStyle: "bold", textColor: AZUL, fontSize: 8 },
    columnStyles: { 0: { cellWidth: 32 }, 2: { cellWidth: 14, halign: "center" }, 3: { cellWidth: 32, halign: "right" } },
    rowPageBreak: "avoid",
    didParseCell: (d) => {
      // Abre espaço à esquerda da descrição para a amostra
      if (d.section === "body" && d.column.index === 1 && amostras[d.row.index]) {
        d.cell.styles.cellPadding = { top: 2.2, bottom: 2.2, left: AMOSTRA_W + 5, right: 2 };
        d.cell.styles.minCellHeight = AMOSTRA_H + 4.4;
      }
    },
    didDrawCell: (d) => {
      const am = d.section === "body" && d.column.index === 1 && amostras[d.row.index];
      if (am) {
        doc.addImage(am.data, "JPEG", d.cell.x + 2, d.cell.y + 2.2, AMOSTRA_W, AMOSTRA_H, `amostra${d.row.index}`, "FAST");
        doc.setDrawColor(200, 205, 215); doc.setLineWidth(0.2); doc.rect(d.cell.x + 2, d.cell.y + 2.2, AMOSTRA_W, AMOSTRA_H);
      }
      doc.setDrawColor(d.section === "head" ? AZUL[0] : 200, d.section === "head" ? AZUL[1] : 205, d.section === "head" ? AZUL[2] : 215);
      doc.setLineWidth(d.section === "head" ? 0.5 : 0.2);
      doc.line(d.cell.x, d.cell.y + d.cell.height, d.cell.x + d.cell.width, d.cell.y + d.cell.height);
    },
  });

  // Forma de pagamento e observações (à esquerda) e totais (à direita)
  let yt = doc.lastAutoTable.finalY + 8;
  if (yt > 240) { doc.addPage(); yt = 20; }
  doc.setFontSize(8.5); doc.setTextColor(30, 37, 35);
  // Texto do campo "Forma de pagamento" (automático ou editado); vazio = não aparece
  const pagamento = f.pagamento.value.split("\n").map((s) => s.trim()).filter(Boolean)
    .flatMap((linha) => doc.splitTextToSize(txt(linha), 105));
  let yObs = yt;
  if (pagamento.length) {
    doc.setFont("helvetica", "bold");
    doc.text("FORMA DE PAGAMENTO:", M, yt);
    doc.setFont("helvetica", "normal");
    pagamento.forEach((linha, i) => doc.text(linha, M, yt + 5 + i * 4.5));
    yObs = yt + 5 + pagamento.length * 4.5 + 3;
  }
  doc.setFont("helvetica", "bold");
  doc.text("OBS:", M, yObs);
  doc.setFont("helvetica", "normal");
  const obs = doc.splitTextToSize(txt(f.obs.value || "-"), 105);
  doc.text(obs, M, yObs + 5);

  const xr = W - M;
  // O ajuste interno já está nos itens e no subtotal; aqui só o desconto visível
  const rotuloDesconto = t.descontoPct ? `DESCONTO (${numero.format(t.descontoPct).replace(",00", "")}%)` : "DESCONTO";
  const linhasTotais = [["SUBTOTAL", t.subtotal], ["FRETE", t.frete], [rotuloDesconto, t.desconto]];
  linhasTotais.forEach(([r, v], i) => {
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
    doc.text(`${r}  ${txt(reais.format(v))}`, xr, yt + i * 5.5, { align: "right" });
  });
  const yTot = yt + linhasTotais.length * 5.5 + 3;
  doc.setDrawColor(...AZUL); doc.setLineWidth(0.4); doc.line(xr - 62, yTot - 4, xr, yTot - 4);
  doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...AZUL);
  doc.text(`TOTAL  ${txt(reais.format(t.total))}`, xr, yTot + 1.5, { align: "right" });

  // Considerações gerais (abaixo do que terminar por último: observações ou total)
  let yg = Math.max(yObs + 5 + obs.length * 4, yTot + 6) + 6;
  const cons = f.consideracoes.value.split("\n").map((s) => s.trim()).filter(Boolean);
  if (cons.length) {
    if (yg > 250) { doc.addPage(); yg = 20; }
    doc.setDrawColor(...AZUL); doc.setLineWidth(0.4); doc.line(M, yg - 4, W - M, yg - 4);
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(30, 37, 35);
    doc.text("CONSIDERAÇÕES GERAIS:", M, yg);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.8);
    yg += 4.5;
    cons.forEach((c, i) => {
      const ls = doc.splitTextToSize(txt(`${i + 1}- ${c}`), W - 2 * M);
      if (yg + ls.length * 3.6 > 282) { doc.addPage(); yg = 20; }
      doc.text(ls, M, yg); yg += ls.length * 3.6 + 1;
    });
  }

  // Fotos (opcional)
  const fotos = [...(f.fotos.files || [])].slice(0, 2);
  if (fotos.length) {
    const imgs = [];
    for (const arq of fotos) { try { imgs.push(await imagemParaDataURL(await arquivoParaURL(arq), 1400)); } catch (e) {} }
    if (imgs.length) {
      const h = 62;
      if (yg + h + 6 > 282) { doc.addPage(); yg = 20; } else { yg += 4; }
      let x = M;
      imgs.forEach((im) => {
        const prop = im.w / im.h;
        const w = Math.min(88, h * prop);
        doc.addImage(im.data, "JPEG", x, yg, w, w / prop);
        x += w + 6;
      });
    }
  }

  // Rodapé em todas as páginas
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setDrawColor(...LARANJA); doc.setLineWidth(0.8); doc.line(M, 287, W - M, 287);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...CINZA);
    doc.text(txt(`${EMPRESA.nome} - ${EMPRESA.site} - (85) 9 9163-6764`), M, 291.5);
    doc.text(`${tipo} Nº ${txt(f.numero.value)} - Pág. ${p}/${paginas}`, W - M, 291.5, { align: "right" });
  }

  const nomeArquivo = `${tipo === "Pedido" ? "Pedido" : "Orcamento"} ${f.numero.value || ""} - ${f.cliente.value || "cliente"}`.replace(/[\\/:*?"<>|]/g, "").trim();
  doc.save(`${nomeArquivo}.pdf`);
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  erro.hidden = true;
  erro.style.color = "";
  form.querySelectorAll(".invalido").forEach((c) => c.classList.remove("invalido"));
  const faltando = [form.numero, form.data, form.cliente].filter((c) => !c.value.trim());
  const t = totais();
  if (!t.itens.some((i) => i.r.total > 0)) faltando.push(listaItens.querySelector('[data-campo="modelo"]'));
  if (faltando.length) {
    faltando.forEach((c) => c && c.classList.add("invalido"));
    erro.textContent = "Preencha número, data, cliente e pelo menos um item com valor.";
    erro.hidden = false;
    return;
  }
  if (!window.jspdf) { erro.textContent = "Não foi possível carregar o gerador de PDF. Verifique a internet e tente de novo."; erro.hidden = false; return; }
  // Gerar o PDF sempre salva no servidor (aparece em "Meus orçamentos"). Salva antes do PDF,
  // porque o servidor pode trocar o número e o PDF precisa sair com o número que ficou salvo.
  const salvo = await salvarNoServidor({ silencioso: true });
  await gerarPDF();
  if (salvo) aviso(`PDF baixado e ${form.tipo.value.toLowerCase()} nº ${form.numero.value} salvo em "Meus orçamentos".` +
    (ultimoSeparado ? ` Como o cliente mudou, ele foi salvo como novo; o de ${ultimoSeparado} continua salvo.` : ""));
  else aviso("PDF baixado, mas não foi possível salvar no servidor (sem conexão?). Clique em \"Salvar\" quando a internet voltar.", "");
});

/* ---------- Recibo ----------
   Usa o cliente e o total do formulário. Campo vazio = automático
   (valor pelo total, nº pelo do pedido, data de hoje, "referente a" pelos itens). */
const PARTES_RECIBO = {
  total: { fator: 1, texto: "" },
  entrada: { fator: 0.5, texto: "entrada (sinal)" },
  restante: { fator: 0.5, texto: "pagamento restante (quitação)" },
};
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// 150 -> "cento e cinquenta reais"; 1250,5 -> "mil duzentos e cinquenta reais e cinquenta centavos"
function valorPorExtenso(valor) {
  const UN = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze",
    "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
  const CEM = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
  const ate999 = (n) => {
    if (n === 100) return "cem";
    const partes = [];
    if (n >= 100) partes.push(CEM[Math.floor(n / 100)]);
    const r = n % 100;
    if (r && r < 20) partes.push(UN[r]);
    else if (r) partes.push(DEZ[Math.floor(r / 10)] + (r % 10 ? ` e ${UN[r % 10]}` : ""));
    return partes.join(" e ");
  };
  const inteiro = (n) => {
    if (!n) return "";
    const mi = Math.floor(n / 1e6), mil = Math.floor((n % 1e6) / 1000), resto = n % 1000;
    const partes = [];
    if (mi) partes.push(`${ate999(mi)} ${mi === 1 ? "milhão" : "milhões"}`);
    if (mil) partes.push(mil === 1 ? "mil" : `${ate999(mil)} mil`);
    if (resto) partes.push(ate999(resto));
    // "mil e quinhentos", mas "mil duzentos e cinquenta"
    const ultimo = partes.length > 1 && resto && (resto < 100 || resto % 100 === 0) ? " e " : " ";
    return partes.length > 1 ? partes.slice(0, -1).join(" ") + (resto ? ultimo : " ") + partes[partes.length - 1] : partes[0];
  };
  const centavosTotal = Math.round(valor * 100);
  const r = Math.floor(centavosTotal / 100), c = centavosTotal % 100;
  const partes = [];
  if (r) partes.push(`${inteiro(r)}${r % 1e6 === 0 ? " de" : ""} ${r === 1 ? "real" : "reais"}`);
  if (c) partes.push(`${ate999(c)} ${c === 1 ? "centavo" : "centavos"}`);
  return partes.join(" e ") || "zero real";
}

// Nº do recibo sugerido a partir do pedido: PED 11/26-003 -> REC 11/26-003
function numeroReciboAuto() {
  const m = form.numero.value.trim().match(RE_NUMERO);
  return m ? `REC ${m[2]}/${m[3]}-${m[4]}` : "";
}
// "Pedido nº PED 11/26-003 - entrada (sinal): Cortina rolô (2), Persiana vertical"
function referenteAuto(t) {
  const itens = t.itens.filter((i) => MODELOS[i.dados.modelo] && i.r.total > 0);
  if (!itens.length) return "";
  const nomes = itens.map(({ dados, r }) => {
    const m = MODELOS[dados.modelo];
    const nome = m.fixo && dados.descricao ? dados.descricao : m.nome;
    return r.qtd > 1 ? `${nome} (${r.qtd})` : nome;
  });
  const lista = nomes.length > 4 ? `${nomes.slice(0, 4).join(", ")} e mais ${nomes.length - 4} itens` : nomes.join(", ");
  const parte = PARTES_RECIBO[form.reciboParte.value].texto;
  const doc = form.numero.value.trim() ? `${form.tipo.value} nº ${form.numero.value.trim()}` : form.tipo.value;
  return `${doc}${parte ? ` - ${parte}` : ""}: ${lista}`;
}
function dadosRecibo(t = totais()) {
  const parte = form.reciboParte.value;
  // Cartão de crédito: parcelas escolhidas e a taxa da máquina delas
  const credito = form.reciboForma.value === FORMA_CREDITO;
  const parcelas = credito ? Math.min(TAXAS_CARTAO.length - 1, Math.max(1, Math.trunc(Number(form.reciboParcelas.value)) || 1)) : 0;
  const numeroRec = form.reciboNumero.value.trim() || numeroReciboAuto();
  const data = form.reciboData.value || hoje();
  // Já recebido neste documento (sem contar este mesmo recibo, se ele for baixado de novo)
  const recebidoAntes = somaRecibos(recibosDaTela().filter((x) => !mesmoRecibo(x, { numero: numeroRec, parte, data })));
  // Restante: o que falta depois dos recibos já guardados; sem nenhum guardado, metade do total
  const valorAuto = parte === "restante" && recebidoAntes > 0
    ? Math.max(0, centavos(t.total - recebidoAntes))
    : t.total * PARTES_RECIBO[parte].fator;
  return {
    parte,
    valor: lerNumero(form.reciboValor.value) || valorAuto,
    valorAuto,
    numero: numeroRec,
    data,
    forma: form.reciboForma.value,
    parcelas,
    taxa: credito ? TAXAS_CARTAO[parcelas] : 0,
    referente: form.reciboRef.value.trim() || referenteAuto(t),
    total: t.total,
    recebidoAntes,
  };
}
// Mostra nos campos vazios o que vai sair no recibo
function atualizarRecibo(t) {
  const r = dadosRecibo(t);
  form.reciboValor.placeholder = r.valorAuto ? numero.format(r.valorAuto) : "0,00";
  form.reciboNumero.placeholder = numeroReciboAuto() || "Opcional";
  const ref = referenteAuto(t);
  form.reciboRef.placeholder = ref || "Ex.: serviço de manutenção de cortinas";
  const falta = centavos(r.total - r.recebidoAntes - r.valor);
  document.querySelector("#dica-recibo").textContent = r.valor
    ? `Vai sair: ${reais.format(r.valor)} (${valorPorExtenso(r.valor)}).` +
      (r.parte !== "total" && falta > 0 ? ` Fica faltando ${reais.format(falta)}.` : "") +
      (ref && !form.reciboRef.value.trim() ? " O \"referente a\" sai com os itens do orçamento; escreva outro texto se quiser." : "")
    : r.recebidoAntes && r.total && r.recebidoAntes >= r.total - 0.005
      ? "Este documento já está pago por completo (veja os recibos guardados acima)."
      : "Sem itens? Escreva o valor e o \"referente a\" (ex.: serviço de manutenção) e baixe o recibo.";
  // Cartão de crédito: escolhe as parcelas e vê quanto a máquina desconta (só no Financeiro; o recibo sai cheio)
  document.querySelector("#recibo-cartao").hidden = !r.parcelas;
  const tx = taxaDoRecibo(r);
  document.querySelector("#dica-taxa").textContent = !r.parcelas ? ""
    : r.valor
      ? `Taxa da máquina em ${r.parcelas}x: ${reais.format(tx.desconto)} (${textoTaxa(tx.taxa)}). Entra no caixa ${reais.format(tx.liquido)}. ` +
        `O recibo do cliente sai com ${reais.format(r.valor)}.`
      : `Taxa da máquina em ${r.parcelas}x: ${textoTaxa(tx.taxa)}. O recibo do cliente sai com o valor cheio.`;
  desenharRecibos(t);
  if (typeof desenharDocRecibo === "function" && modoRecibo !== "escolher") desenharDocRecibo();
}

/* ---------- Recibos guardados no documento ----------
   Cada "Baixar recibo" (com "Guardar no documento" marcado) fica registrado no próprio orçamento
   ou pedido, no campo oculto "recibos", e o documento é salvo no servidor. Daqui saem o
   "recebido / falta" do pedido e a aba Financeiro do painel (js/financeiro.js).
   Baixar de novo o mesmo recibo (mesmo nº, mesma parte e mesma data) atualiza o registro, não duplica. */
const NOME_PARTE = { total: "Valor total", entrada: "Entrada (sinal)", restante: "Restante (quitação)" };
const centavos = (v) => Math.round((Number(v) || 0) * 100) / 100;

/* ---------- Cartão de crédito: taxa da máquina ----------
   Taxa pelo número de parcelas: TAXAS_CARTAO[3] = 6,09% em 3x. O cliente paga o valor cheio, que é o que
   sai no recibo; a taxa só desconta no que entra no caixa (aba Financeiro e EddFinança).
   Cada recibo guarda as parcelas e a taxa do dia em que foi feito: mudar a tabela não mexe nos antigos. */
const TAXAS_CARTAO = [0, 3.09, 5.79, 6.09, 7.99, 8.09, 8.19, 9.49, 9.68, 10.37, 11.05];
const FORMA_CREDITO = "Cartão de crédito";
const textoTaxa = (taxa) => `${numero.format(taxa)}%`;
// Taxa da máquina e quanto entra no caixa (fora do cartão de crédito: sem taxa, entra o valor todo)
function taxaDoRecibo(r) {
  const taxa = r.forma === FORMA_CREDITO && Number(r.taxa) > 0 && Number(r.taxa) < 100 ? Number(r.taxa) : 0;
  const desconto = centavos((Number(r.valor) || 0) * taxa / 100);
  return { taxa, desconto, liquido: centavos((Number(r.valor) || 0) - desconto) };
}
// "Cartão de crédito 3x" (as parcelas só no cartão de crédito)
const textoForma = (r) => (r.forma === FORMA_CREDITO && r.parcelas ? `${r.forma} ${r.parcelas}x` : r.forma || "");
// Opções do "Parcelas no cartão": 1x a 10x, cada uma com a taxa
form.reciboParcelas.replaceChildren(...TAXAS_CARTAO.slice(1).map((taxa, i) => {
  const o = document.createElement("option");
  o.value = String(i + 1);
  o.textContent = `${i + 1}x (taxa ${textoTaxa(taxa)})`;
  return o;
}));
// Lista de recibos guardada nos campos de um documento ([] se não tiver)
function lerRecibos(campos) {
  let lista;
  try { lista = JSON.parse((campos && campos.recibos) || "[]"); } catch (e) { return []; }
  if (!Array.isArray(lista)) return [];
  return lista
    .filter((r) => r && /^\d{4}-\d{2}-\d{2}$/.test(r.data || "") && Number(r.valor) > 0)
    .map((r) => {
      const x = { ...r, numero: String(r.numero || ""), valor: centavos(r.valor), parte: PARTES_RECIBO[r.parte] ? r.parte : "total" };
      // Parcelas e taxa da máquina: só no cartão de crédito
      const parcelas = Number(r.parcelas), taxa = Number(r.taxa);
      delete x.parcelas; delete x.taxa;
      if (r.forma === FORMA_CREDITO && Number.isInteger(parcelas) && parcelas >= 1 && parcelas <= 24) x.parcelas = parcelas;
      if (r.forma === FORMA_CREDITO && taxa > 0 && taxa < 100) x.taxa = taxa;
      return x;
    });
}
const recibosDaTela = () => lerRecibos({ recibos: form.recibos.value });
const somaRecibos = (lista) => centavos(lista.reduce((t, r) => t + r.valor, 0));
const mesmoRecibo = (a, b) => a.numero === b.numero && a.parte === b.parte && a.data === b.data;
const idCurto = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("");
function gravarRecibos(lista) {
  lista.sort((a, b) => a.data.localeCompare(b.data) || String(a.em).localeCompare(String(b.em)));
  form.recibos.value = lista.length ? JSON.stringify(lista) : "";
}
// Guarda (ou atualiza) o recibo que acabou de ser baixado ou guardado. true = atualizou um que já existia
function registrarRecibo(r) {
  const lista = recibosDaTela();
  const registro = {
    numero: r.numero, parte: r.parte, valor: centavos(r.valor), data: r.data, forma: r.forma,
    // Cartão de crédito: parcelas e a taxa da máquina de hoje (o Financeiro desconta a taxa)
    ...(r.parcelas ? { parcelas: r.parcelas, taxa: r.taxa } : {}),
    referente: String(r.referente || "").slice(0, 300), cliente: form.cliente.value.trim().slice(0, 80),
    em: new Date().toISOString(), por: usuarioAtual,
  };
  const igual = lista.find((x) => mesmoRecibo(x, registro));
  if (igual) { delete igual.parcelas; delete igual.taxa; Object.assign(igual, registro); }
  else lista.push({ id: idCurto(), ...registro });
  gravarRecibos(lista);
  return !!igual;
}
// "Recebido R$ 500,00 de R$ 1.000,00. Falta receber R$ 500,00."
function textoSaldo(recebido, total) {
  const falta = centavos(total - recebido);
  if (!total) return `Recebido ${reais.format(recebido)}.`;
  if (falta > 0.005) return `Recebido ${reais.format(recebido)} de ${reais.format(total)}. Falta receber ${reais.format(falta)}.`;
  if (falta < -0.005) return `Recebido ${reais.format(recebido)}, ${reais.format(-falta)} a mais que o total de ${reais.format(total)}.`;
  return `Recebido ${reais.format(recebido)}: pago por completo.`;
}
// Lista dos recibos guardados, em cima do bloco do recibo
function desenharRecibos(t = totais()) {
  const lista = recibosDaTela();
  const caixa = document.querySelector("#recibos-registrados");
  caixa.hidden = !lista.length;
  if (!lista.length) return;
  document.querySelector("#recibos-saldo").textContent = textoSaldo(somaRecibos(lista), centavos(t.total));
  document.querySelector("#lista-recibos").replaceChildren(...lista.map((r) => {
    const li = document.createElement("li");
    const desc = document.createElement("span");
    desc.className = "recibo__item";
    const forte = document.createElement("strong");
    forte.textContent = NOME_PARTE[r.parte];
    const tx = taxaDoRecibo(r);
    desc.append(forte, ` · ${dataBR(r.data)}` + (r.forma ? ` · ${textoForma(r)}` : "") +
      (tx.desconto ? ` (taxa ${reais.format(tx.desconto)}, entra ${reais.format(tx.liquido)})` : "") + (r.numero ? ` · ${r.numero}` : ""));
    const valor = document.createElement("span");
    valor.className = "recibo__valor";
    valor.textContent = reais.format(r.valor);
    const tirar = document.createElement("button");
    tirar.type = "button";
    tirar.className = "recibo__tirar";
    tirar.textContent = "Tirar";
    tirar.setAttribute("aria-label", `Tirar o recibo de ${reais.format(r.valor)} de ${dataBR(r.data)}`);
    tirar.addEventListener("click", () => tirarRecibo(r));
    li.append(desc, valor, tirar);
    return li;
  }));
}
// Recibo guardado por engano: sai do documento (o PDF que já foi baixado não muda)
async function tirarRecibo(r) {
  if (!confirm(`Tirar o recibo de ${reais.format(r.valor)} (${NOME_PARTE[r.parte].toLowerCase()}, ${dataBR(r.data)}) deste documento? ` +
    "Ele deixa de contar no Financeiro. O PDF que já foi baixado não muda.")) return;
  gravarRecibos(recibosDaTela().filter((x) => !(x.id === r.id && mesmoRecibo(x, r))));
  atualizar();
  if (!form.idServidor.value) return aviso("Recibo tirado. Clique em \"Salvar\" para guardar a mudança.");
  const salvo = await salvarNoServidor({ silencioso: true });
  aviso(salvo ? `Recibo tirado do ${form.tipo.value.toLowerCase()} nº ${form.numero.value}.`
    : "Recibo tirado, mas não deu para salvar no servidor (sem conexão?). Clique em \"Salvar\" quando a internet voltar.", salvo ? undefined : "");
}

// Cartão de crédito no PDF do cliente: "Crédito 3x" / "Crédito à vista" (a taxa da máquina não aparece)
const formaNoPdf = (r) => (r.forma === FORMA_CREDITO && r.parcelas ? (r.parcelas > 1 ? `Crédito ${r.parcelas}x` : "Crédito à vista") : r.forma);
const parcelasNoTexto = (r) => (r.forma === FORMA_CREDITO && r.parcelas ? (r.parcelas > 1 ? ` em ${r.parcelas}x` : " à vista") : "");
async function gerarRecibo() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = PDF_W, M = PDF_M, AZUL = PDF_AZUL, CINZA = PDF_CINZA;
  const r = dadosRecibo();
  const f = form;

  const yi = await cabecalhoPDF(doc, "Recibo", "");
  faixaPDF(doc, yi, [
    ["Nº do Recibo", r.numero || "-"],
    ["Data", dataBR(r.data)],
    ["Forma de Pagamento", formaNoPdf(r) || "-"],
    ["Valor Recebido", numero.format(r.valor)],
  ]);

  // Texto do recibo
  const digitos = f.documento.value.replace(/\D/g, "");
  const rotuloDoc = digitos.length === 14 ? "CNPJ" : digitos.length === 11 ? "CPF" : "CPF/CNPJ";
  const endereco = [f.endereco.value, f.bairro.value, f.cidade.value].map((s) => s.trim()).filter(Boolean).join(", ");
  const corpo = `Recebemos de ${f.cliente.value.trim()}` +
    (f.documento.value.trim() ? `, inscrito(a) no ${rotuloDoc} ${f.documento.value.trim()}` : "") +
    (endereco ? `, com endereço em ${endereco}` : "") +
    `, a importância de ${reais.format(r.valor)} (${valorPorExtenso(r.valor)})` +
    (r.forma ? `, paga via ${r.forma.toLowerCase().replace("pix", "Pix")}` + parcelasNoTexto(r) : "") + ", referente ao descrito abaixo.";
  let y = yi + 34;
  doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor(30, 37, 35);
  const linhas = doc.splitTextToSize(txt(corpo), W - 2 * M);
  doc.text(linhas, M, y, { lineHeightFactor: 1.5 });
  y += linhas.length * 11 * 0.3528 * 1.5 + 8;

  // Referente a: caixa clara com o texto
  const ref = doc.splitTextToSize(txt(r.referente), W - 2 * M - 12);
  // Saldo conta também os recibos já guardados neste documento (ex.: segunda parcela)
  const saldo = centavos(r.total - r.recebidoAntes - r.valor);
  const extra = r.parte === "entrada" && saldo > 0
    ? [txt(`Valor total: ${reais.format(r.total)}` + (r.recebidoAntes ? ` - Já recebido: ${reais.format(r.recebidoAntes)}` : "") +
      ` - Recebido agora: ${reais.format(r.valor)} - Saldo a pagar: ${reais.format(saldo)}`)]
    : [];
  const hCaixa = 12 + (ref.length + extra.length) * 5.2;
  doc.setFillColor(244, 241, 234); doc.rect(M, y, W - 2 * M, hCaixa, "F");
  doc.setFillColor(...AZUL); doc.rect(M, y, 1.2, hCaixa, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...AZUL);
  doc.text("REFERENTE A", M + 6, y + 6.5);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(30, 37, 35);
  doc.text(ref, M + 6, y + 12.5);
  if (extra.length) { doc.setFontSize(9); doc.setTextColor(...CINZA); doc.text(extra, M + 6, y + 12.5 + ref.length * 5.2); }
  y += hCaixa + 12;

  // Quitação
  doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor(30, 37, 35);
  const quitacao = r.parte === "entrada"
    ? "Para clareza, firmamos o presente recibo do valor acima, recebido como entrada (sinal)."
    : "Para clareza, firmamos o presente recibo, dando plena e geral quitação do valor acima.";
  const lq = doc.splitTextToSize(txt(quitacao), W - 2 * M);
  doc.text(lq, M, y, { lineHeightFactor: 1.5 });
  y += lq.length * 6 + 12;

  // Local e data por extenso
  const [ano, mes, dia] = r.data.split("-").map(Number);
  doc.text(txt(`Fortaleza/CE, ${dia} de ${MESES[mes - 1]} de ${ano}.`), W - M, y, { align: "right" });

  // Assinatura
  const yA = Math.max(y + 32, 225);
  const xc = W / 2;
  // Assinatura desenhada no gerador, apoiada sobre a linha
  const ass = await assinaturaRecortada();
  if (ass) {
    let w = 70, h = w * ass.h / ass.w;
    if (h > 30) { h = 30; w = h * ass.w / ass.h; }
    // A base da assinatura passa um pouco da linha, como numa assinatura de caneta
    doc.addImage(ass.data, "PNG", xc - w / 2, yA - h * 0.82, w, h, "assinatura", "FAST");
  }
  doc.setDrawColor(30, 37, 35); doc.setLineWidth(0.3); doc.line(xc - 45, yA, xc + 45, yA);
  doc.setFont("helvetica", "bold"); doc.setFontSize(10);
  doc.text(EMPRESA.nome, xc, yA + (ass ? 8 : 5.5), { align: "center" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...CINZA);
  // Com a assinatura desenhada, embaixo vai o nome de quem assinou, e não o do vendedor
  const sob = [ass ? ASSINANTE : f.vendedor.value.trim(), EMPRESA.linhas.find((l) => l.startsWith("CNPJ"))].filter(Boolean);
  sob.forEach((l, i) => doc.text(txt(l), xc, yA + (ass ? 13 : 10.5) + i * 4.5, { align: "center" }));

  rodapePDF(doc, r.numero ? `Recibo Nº ${r.numero}` : "Recibo");
  const nome = `Recibo ${r.numero || ""} - ${f.cliente.value || "cliente"}`.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim();
  doc.save(`${nome}.pdf`);
}

/* Assinatura padrão de todos os recibos: imagem fixa do site (fundo transparente).
   Sem o arquivo, o recibo sai com a linha em branco para assinar à mão. */
const ASSINATURA_RECIBO = ""; // demonstração: sem assinatura impressa (linha em branco)
function assinaturaRecortada() {
  return Promise.resolve(null);
}
form.reciboValor.addEventListener("input", () => soValorEmReais(form.reciboValor));
// Confere os campos antes de baixar (pdf) ou só guardar. Devolve false e mostra o que falta
function conferirRecibo({ pdf }) {
  const erroRecibo = document.querySelector("#erro-recibo");
  erroRecibo.hidden = true;
  document.querySelectorAll(".invalido").forEach((c) => c.classList.remove("invalido"));
  const r = dadosRecibo();
  const faltando = [];
  // Sem nome: marca o campo do gerador e o "Nome do cliente" do recibo avulso
  if (!form.cliente.value.trim()) faltando.push(form.cliente, document.querySelector("#recibo-cli-nome"));
  if (!r.valor) faltando.push(form.reciboValor);
  if (pdf && !r.referente) faltando.push(form.reciboRef);
  if (faltando.length) {
    faltando.forEach((c) => c.classList.add("invalido"));
    erroRecibo.textContent = pdf
      ? "Para o recibo, preencha o nome do cliente, o valor recebido e o \"referente a\"."
      : "Para guardar, preencha o nome do cliente e o valor recebido.";
    erroRecibo.hidden = false;
    return false;
  }
  if (pdf && !window.jspdf) { erroRecibo.textContent = "Não foi possível carregar o gerador de PDF. Verifique a internet e tente de novo."; erroRecibo.hidden = false; return false; }
  return true;
}
const PARTE_CURTA = { total: "valor total", entrada: "entrada", restante: "quitação" };
// Guarda o recebimento no documento e salva no servidor; com pdf, baixa o recibo também.
// Os dois botões ficam parados enquanto salva (um toque duplo não guarda duas vezes)
async function guardarRecibo({ pdf }) {
  const botoes = [document.querySelector("#baixar-recibo"), document.querySelector("#guardar-recibo")];
  botoes.forEach((b) => { b.disabled = true; });
  try {
    // Documento ainda não salvo: salva antes, para o recibo sair com o número que ficou salvo
    if (!form.idServidor.value) await salvarNoServidor({ silencioso: true });
    const r = dadosRecibo();
    const atualizou = registrarRecibo(r);
    atualizar();
    const salvo = await salvarNoServidor({ silencioso: true });
    if (pdf) await gerarRecibo();
    const tx = taxaDoRecibo(r);
    const oQue = pdf ? "Recibo baixado e guardado" : `Recebimento de ${reais.format(r.valor)} (${PARTE_CURTA[r.parte]}) guardado`;
    aviso(salvo
      ? `${oQue} no ${form.tipo.value.toLowerCase()} nº ${form.numero.value}. ` +
        (atualizou ? "Ele substituiu o que tinha o mesmo nº, a mesma parte e a mesma data. " : "") +
        (tx.desconto ? `No cartão ${r.parcelas}x, a taxa da máquina é ${reais.format(tx.desconto)} e entram ${reais.format(tx.liquido)} no caixa. ` : "") +
        textoSaldo(somaRecibos(recibosDaTela()), centavos(totais().total))
      : `${oQue} neste aparelho, mas não deu para salvar no servidor (sem conexão?). Clique em "Salvar" quando a internet voltar.`,
    salvo ? undefined : "");
  } finally {
    botoes.forEach((b) => { b.disabled = false; });
  }
}
document.querySelector("#baixar-recibo").addEventListener("click", () => {
  if (!conferirRecibo({ pdf: true })) return;
  // "Guardar no documento" desmarcado: só baixa o PDF, como antes
  if (!document.querySelector("#recibo-guardar").checked) return gerarRecibo();
  return guardarRecibo({ pdf: true });
});
// "Só guardar": registra a entrada (ou o pagamento) sem baixar o PDF
document.querySelector("#guardar-recibo").addEventListener("click", () => {
  if (conferirRecibo({ pdf: false })) guardarRecibo({ pdf: false });
});
// Documento aberto pelo "Registrar no pedido" da importação do extrato (Financeiro > Importar OFX): volta para lá,
// onde a conferência continua (o que foi guardado no recibo passa a aparecer como "já está nos recibos")
const voltarExtrato = document.querySelector("#recibo-voltar-ofx");
document.querySelector("#voltar-ofx").addEventListener("click", () => {
  voltarExtrato.hidden = true;
  const fin = window.painelAbas && window.painelAbas.financeiro;
  if (fin && typeof fin.parte === "function") fin.parte("ofx");
  mostrarTela("painel", { aba: "financeiro" });
});

/* ---------- Tela Recibo ----------
   Item "Recibo" do menu: tela própria, que começa pela escolha do orçamento ou pedido (lista com busca).
   Escolhido, o documento é carregado por trás (o gerador não aparece) e o recibo é feito ali mesmo.
   Os campos do recibo têm form="orc": continuam sendo do formulário do gerador e salvam no documento.
   modoRecibo: "escolher" (lista), "doc" (orçamento ou pedido escolhido) ou "avulso" (sem orçamento). */
const telaRecibo = document.querySelector("#tela-recibo");
const listaDocsRecibo = document.querySelector("#recibo-docs");
const RECIBO_MAX_LISTA = 40;
const temAlgoNoGerador = () => !!form.cliente.value.trim() || totais().total > 0;
const rotuloDoc = (tipo, numeroDoc) => (RE_NUMERO.test(numeroDoc || "") ? numeroDoc : `${tipo || "Orçamento"} nº ${numeroDoc || "-"}`);

// Menu > Recibo: sempre começa pela escolha
function abrirRecibo() {
  modoRecibo = "escolher";
  reciboMsg.hidden = true;
  mostrarTela("recibo");
  const busca = document.querySelector("#recibo-busca");
  if (!window.matchMedia("(max-width: 900px)").matches) busca.focus({ preventScroll: true });
}
// Gerador > "Recibo": faz o recibo do documento que está aberto
function reciboDoAberto() {
  voltarExtrato.hidden = true;
  modoRecibo = "doc";
  reciboMsg.hidden = true;
  mostrarTela("recibo");
}
function desenharTelaRecibo() {
  const escolher = modoRecibo === "escolher";
  document.querySelector("#recibo-escolha").hidden = !escolher;
  document.querySelector("#recibo-escolhido").hidden = escolher;
  document.querySelector("#recibo-cliente").hidden = modoRecibo !== "avulso";
  if (escolher) {
    desenharUsarAtual();
    if (salvosCarregados) desenharDocsRecibo();
    carregarDocsRecibo();
  } else {
    desenharDocRecibo();
    if (modoRecibo === "avulso") espelharCliente();
  }
}
// Atalho para o que já está aberto no gerador
function desenharUsarAtual() {
  const b = document.querySelector("#recibo-usar-atual");
  b.hidden = !temAlgoNoGerador();
  if (b.hidden) return;
  const partes = [form.numero.value.trim() ? rotuloDoc(form.tipo.value, form.numero.value.trim()) : `${form.tipo.value} sem número`,
    form.cliente.value.trim() || "sem nome", reais.format(totais().total)];
  b.replaceChildren(Object.assign(document.createElement("small"), { textContent: "Continuar com o que está aberto no gerador" }),
    Object.assign(document.createElement("strong"), { textContent: partes.join(" · ") }));
}
// Busca a lista (a mesma de "Meus orçamentos") e os recibos já guardados de cada um
async function carregarDocsRecibo() {
  if (!salvosCarregados) listaDocsRecibo.innerHTML = '<li><span class="vazio">Carregando...</span></li>';
  const r = await buscarSalvos();
  if (modoRecibo !== "escolher") return;
  const msg = document.querySelector("#recibo-lista-msg");
  msg.textContent = r.ok ? "" : r.erro;
  msg.hidden = r.ok;
  if (!r.ok) { listaDocsRecibo.innerHTML = ""; return; }
  desenharDocsRecibo();
  const ativos = orcamentosSalvos.filter((o) => !o.arquivado);
  if (await buscarRecibosQueFaltam(ativos) && modoRecibo === "escolher") desenharDocsRecibo();
}
function desenharDocsRecibo() {
  const simples = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const palavras = simples(document.querySelector("#recibo-busca").value).split(/\s+/).filter(Boolean);
  const tipo = document.querySelector("#recibo-filtro-tipo").value;
  const achados = orcamentosSalvos
    .filter((o) => !o.arquivado && (!tipo || (o.tipo || "Orçamento") === tipo) &&
      palavras.every((p) => simples([o.cliente, o.numero, o.bairro].join(" ")).includes(p)))
    .sort((a, b) => String(b.atualizado || "").localeCompare(String(a.atualizado || "")));
  if (!achados.length) {
    listaDocsRecibo.innerHTML = `<li><span class="vazio">${orcamentosSalvos.length ? "Nada encontrado com essa busca." : "Nenhum orçamento ou pedido salvo ainda."}</span></li>`;
    return;
  }
  const itens = achados.slice(0, RECIBO_MAX_LISTA).map((o) => {
    const li = document.createElement("li");
    const titulo = document.createElement("span");
    titulo.className = "salvos__titulo";
    const etiqueta = document.createElement("span");
    etiqueta.className = `salvos__tipo${o.tipo === "Pedido" ? " salvos__tipo--pedido" : ""}`;
    etiqueta.textContent = rotuloDoc(o.tipo, o.numero);
    titulo.append(etiqueta, document.createTextNode(o.cliente || "sem nome"));
    const valor = document.createElement("span");
    valor.className = "salvos__valor";
    valor.textContent = reais.format(o.total || 0);
    // Recebido / falta (dos recibos já guardados no documento)
    const recebido = somaRecibos(recibosDoDoc(o));
    const falta = centavos((o.total || 0) - recebido);
    const situacao = !recebido ? "" : falta > 0.005 ? `recebido ${reais.format(recebido)}, falta ${reais.format(falta)}` : "pago";
    const info = document.createElement("span");
    info.className = "salvos__info";
    const data = extrasDoDoc(o).data;
    info.textContent = [o.bairro, data ? `de ${dataBR(data)}` : "", situacao].filter(Boolean).join(" · ");
    if (situacao === "pago") li.classList.add("is-pago");
    const usar = botaoLinha("Fazer recibo", () => escolherDocRecibo(o.id, usar));
    usar.classList.add("recibo-docs__usar");
    usar.setAttribute("aria-label", `Fazer recibo de ${etiqueta.textContent}, ${o.cliente || "sem nome"}`);
    li.append(titulo, valor, info, usar);
    return li;
  });
  if (achados.length > RECIBO_MAX_LISTA) {
    const mais = document.createElement("li");
    mais.innerHTML = `<span class="vazio">Mostrando os ${RECIBO_MAX_LISTA} mais recentes de ${achados.length}. Use a busca para achar os outros.</span>`;
    itens.push(mais);
  }
  listaDocsRecibo.replaceChildren(...itens);
}
async function escolherDocRecibo(id, botao) {
  if (botao) { botao.disabled = true; botao.textContent = "Abrindo..."; }
  try {
    await abrirParaReceber(id);
  } finally {
    if (botao) { botao.disabled = false; botao.textContent = "Fazer recibo"; }
  }
}
// Cartão do documento escolhido: nº, cliente, total, recebido e o que falta
function desenharDocRecibo() {
  if (modoRecibo === "escolher") return;
  const avulso = modoRecibo === "avulso";
  const etiqueta = document.querySelector("#recibo-doc-numero");
  etiqueta.textContent = avulso ? "Recibo avulso"
    : form.numero.value.trim() ? rotuloDoc(form.tipo.value, form.numero.value.trim()) : `${form.tipo.value} sem número`;
  etiqueta.className = `salvos__tipo${!avulso && form.tipo.value === "Pedido" ? " salvos__tipo--pedido" : ""}`;
  document.querySelector("#recibo-doc-cliente").textContent = form.cliente.value.trim() || (avulso ? "Escreva o nome do cliente abaixo" : "sem nome");
  const total = centavos(totais().total), recebido = somaRecibos(recibosDaTela());
  const info = avulso ? ["Sem orçamento: escreva o valor e o \"referente a\""] : [`Total ${reais.format(total)}`];
  if (recebido) info.push(`recebido ${reais.format(recebido)}`, total - recebido > 0.005 ? `falta ${reais.format(total - recebido)}` : "pago por completo");
  if (!avulso && !form.idServidor.value) info.push("ainda não salvo (salva ao guardar o recibo)");
  document.querySelector("#recibo-doc-info").textContent = info.join(" · ");
  document.querySelector("#recibo-ver-gerador").hidden = avulso;
}
// Recibo avulso: os campos do cliente escrevem nos campos do gerador
function espelharCliente() {
  telaRecibo.querySelectorAll("[data-espelho]").forEach((c) => { c.value = form[c.dataset.espelho].value; });
}
function reciboAvulso() {
  if (temAlgoNoGerador() && !confirm("Fazer um recibo avulso? O que está aberto no gerador é salvo e sai da tela.")) return;
  const fechado = fecharAtual();
  novoOrcamento();
  numerarNovo(fechado);
  modoRecibo = "avulso";
  reciboMsg.hidden = true;
  desenharTelaRecibo();
  window.scrollTo({ top: 0 });
  document.querySelector("#recibo-cli-nome").focus({ preventScroll: true });
}
// Os campos do recibo ficam fora do <form>: mudanças neles também atualizam o resto
telaRecibo.addEventListener("input", (e) => {
  const c = e.target;
  if (c.dataset.espelho) { form[c.dataset.espelho].value = c.value; c.classList.remove("invalido"); }
  else if (c.form !== form) return;
  atualizar();
});
telaRecibo.addEventListener("change", (e) => { if (e.target.form === form) atualizar(); });
["#recibo-busca", "#recibo-filtro-tipo"].forEach((s) => document.querySelector(s).addEventListener("input", desenharDocsRecibo));
document.querySelector("#recibo-usar-atual").addEventListener("click", reciboDoAberto);
document.querySelector("#recibo-avulso").addEventListener("click", reciboAvulso);
document.querySelector("#recibo-trocar").addEventListener("click", abrirRecibo);
document.querySelector("#recibo-ver-gerador").addEventListener("click", () => { mostrarTela("orcamento"); });
document.querySelector("#ir-recibo").addEventListener("click", reciboDoAberto);
Object.assign(window, { abrirRecibo, desenharTelaRecibo });

/* ---------- Pedido vindo do simulador do site (link #i=...) ---------- */
function lerPedidoDoLink() {
  const m = location.hash.match(/^#i=([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  try {
    const b64 = m[1].replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dados = JSON.parse(new TextDecoder().decode(bytes));
    return Array.isArray(dados) ? dados : null;
  } catch (e) {
    return null;
  }
}

// Identificador curto de cada link (para guardar o rascunho dele separado)
function idDoLink(texto) {
  let h = 5381;
  for (let i = 0; i < texto.length; i++) h = ((h * 33) ^ texto.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function carregarPedido(pedido) {
  novoOrcamento();
  listaItens.innerHTML = "";
  pedido.forEach((p) => {
    const indice = MODELOS.findIndex((m) => m.nome === p.m);
    adicionarItem({
      ambiente: p.a || "",
      modelo: indice >= 0 ? String(indice) : "",
      largura: p.l ? numero.format(p.l) : "",
      altura: p.h ? numero.format(p.h) : "",
      qtd: String(p.q || 1),
      guia: p.g ? "1" : "",
      categoria: p.k || "",
      cor: p.c || "",
      descricao: p.d || (indice < 0 && p.m ? p.m : ""),
    });
  });
  if (!pedido.length) adicionarItem();
  // Dados que o cliente preencheu no simulador (vêm no 1º item do link)
  const c = pedido[0] || {};
  if (c.cn) form.cliente.value = c.cn;
  if (c.cb) form.bairro.value = c.cb;
  if (c.co) form.obs.value = `Como conheceu: ${c.co}`;
}

// Abrir outro link com esta página já aberta: recarrega para carregar o pedido certo
window.addEventListener("hashchange", () => { if (lerPedidoDoLink()) location.reload(); });

/* ---------- Login ----------
   Login e senha são conferidos no servidor de acessos (Cloudflare Worker).
   Demonstração: a página só abre depois de entrar (login demo, senha demo), como na versão de verdade. */
const CHAVE_ACESSO = "cerinstala-demo-login";
// Acesso guardado pela versão antiga (que entrava sozinha): apaga, para todo mundo passar pelo login
try { localStorage.removeItem("cerinstala-demo-acesso"); sessionStorage.removeItem("cerinstala-demo-acesso"); } catch (e) {}
const formLogin = document.querySelector("#form-login");
const loginErro = document.querySelector("#login-erro");
const botaoAcessos = document.querySelector("#abrir-acessos");

function lerAcesso() {
  try { return localStorage.getItem(CHAVE_ACESSO) || sessionStorage.getItem(CHAVE_ACESSO) || ""; } catch (e) { return ""; }
}
function apagarAcesso() {
  try { localStorage.removeItem(CHAVE_ACESSO); sessionStorage.removeItem(CHAVE_ACESSO); } catch (e) {}
}
// Demonstração: o "servidor" é o js/demo-servidor.js, que guarda tudo neste aparelho
async function api(metodo, rota, corpo) {
  return window.demoServidor.pedir(metodo, rota, corpo, lerAcesso());
}
function mostrarErroLogin(texto) {
  loginErro.textContent = texto;
  loginErro.hidden = false;
}
let usuarioAtual = "";
let papelAtual = "vendedor"; // "admin", "vendedor", "financeiro" ou "instalador" (o servidor confere em cada pedido)
const ASSINANTE = form.vendedor.defaultValue; // de quem é a assinatura desenhada no recibo
function liberar({ adm, usuario, papel, nome }) {
  papelAtual = adm ? "admin" : ["financeiro", "instalador"].includes(papel) ? papel : "vendedor";
  // Vendedor: os orçamentos novos já saem com o nome do acesso dele
  form.vendedor.defaultValue = papelAtual === "vendedor" && nome ? nome : ASSINANTE;
  document.body.classList.remove("bloqueado");
  botaoAcessos.hidden = !adm;
  botaoRenumerar.hidden = !adm;
  usuarioAtual = usuario || "";
  // Menu e painel (js/painel.js): nome no topo e primeira tela (painel, ou o gerador se veio de um link do site)
  mostrarUsuario(adm, usuarioAtual, papelAtual, nome);
  abrirTelaInicial();
  iniciar();
  window.mostrarExemplos(!!adm);
}

formLogin.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginErro.hidden = true;
  const usuario = formLogin.usuario.value.trim().toLowerCase();
  // Tira espaços que o teclado do celular às vezes coloca no fim
  const senha = formLogin.senha.value.trim();
  if (!usuario || !senha) return mostrarErroLogin("Informe login e senha.");
  const botao = formLogin.querySelector("button");
  botao.disabled = true;
  let r = null;
  try { r = await api("POST", "/login", { usuario, senha }); } catch (err) {}
  botao.disabled = false;
  if (!r) return mostrarErroLogin("Sem conexão com o servidor. Confira a internet e tente de novo.");
  if (!r.ok) {
    formLogin.senha.value = "";
    formLogin.senha.focus();
    return mostrarErroLogin(r.erro || "Login ou senha incorretos.");
  }
  try { (formLogin.lembrar.checked ? localStorage : sessionStorage).setItem(CHAVE_ACESSO, r.acesso); } catch (err) {}
  formLogin.reset();
  liberar(r);
});

document.querySelector("#sair").addEventListener("click", () => {
  apagarAcesso();
  location.reload();
});

/* ---------- Gerenciar acessos (só administrador) ---------- */
const painel = document.querySelector("#painel-acessos");
const formAcesso = document.querySelector("#form-acesso");
const listaAcessos = document.querySelector("#lista-acessos");
const msgAcessos = document.querySelector("#acessos-msg");

function avisoAcessos(texto, ok) {
  msgAcessos.textContent = texto;
  msgAcessos.style.color = ok ? "#1f6b33" : "";
  msgAcessos.hidden = !texto;
}
function botaoLinha(texto, acao) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn btn--linha";
  b.textContent = texto;
  b.addEventListener("click", async () => { b.disabled = true; await acao(); });
  return b;
}
const PAPEIS_ACESSO = {
  vendedor: ["Vendedor", "Vê só os orçamentos, pedidos, clientes e recibos que ele mesmo fez, e acompanha os pedidos dele na Produção, sem mexer. Não vê custo, margem, Instalação nem Financeiro."],
  financeiro: ["Financeiro", "Vê o Financeiro completo (contas a pagar e a receber, extrato e relatório) e faz os recibos de todos os pedidos. Não cria nem altera orçamentos."],
  instalador: ["Instalador", "Vê só a agenda de Instalação, com nome, endereço e telefone dos clientes. Não vê valores nem pagamentos."],
};
const TEXTO_FUNCAO = document.querySelector("#acesso-funcao").textContent;
const mostrarFuncao = () => { document.querySelector("#acesso-funcao").textContent = (PAPEIS_ACESSO[formAcesso.papel.value] || ["", TEXTO_FUNCAO])[1]; };
formAcesso.papel.addEventListener("change", mostrarFuncao);

async function carregarAcessos() {
  listaAcessos.innerHTML = '<li class="vazio">Carregando...</li>';
  const r = await api("GET", "/usuarios").catch(() => ({ ok: false, erro: "Sem conexão com o servidor." }));
  listaAcessos.innerHTML = "";
  if (!r.ok) return avisoAcessos(r.erro || "Não foi possível carregar a lista.");
  if (!r.usuarios.length) {
    listaAcessos.innerHTML = '<li class="vazio">Ninguém adicionado ainda. Só os administradores têm acesso.</li>';
    return;
  }
  r.usuarios.forEach((u) => {
    const li = document.createElement("li");
    const email = document.createElement("span");
    email.className = "email";
    email.textContent = u.nome || u.email;
    if (u.nome) email.appendChild(Object.assign(document.createElement("small"), { textContent: u.email }));
    // Função: trocar aqui vale na hora, sem mudar a senha
    const funcao = document.createElement("select");
    funcao.setAttribute("aria-label", `Função de ${u.nome || u.email}`);
    Object.entries(PAPEIS_ACESSO).forEach(([v, [n]]) => funcao.append(new Option(n, v)));
    funcao.value = u.papel || "vendedor";
    funcao.disabled = !u.papel; // servidor antigo: ainda não guarda a função
    funcao.addEventListener("change", async () => {
      funcao.disabled = true;
      const res = await api("POST", "/usuarios/papel", { email: u.email, papel: funcao.value }).catch(() => ({ ok: false }));
      avisoAcessos(res.ok ? `${u.nome || u.email} agora é ${PAPEIS_ACESSO[funcao.value][0]}.` : res.erro || "Não deu certo, tente de novo.", res.ok);
      carregarAcessos();
    });
    const status = document.createElement("span");
    status.className = `status${u.ativo ? "" : " status--bloq"}`;
    status.textContent = u.ativo ? "Liberado" : "Bloqueado";
    const alternar = botaoLinha(u.ativo ? "Bloquear" : "Desbloquear", async () => {
      const res = await api("POST", "/usuarios/status", { email: u.email, ativo: !u.ativo }).catch(() => ({ ok: false }));
      avisoAcessos(res.ok ? `${u.email} ${u.ativo ? "bloqueado" : "desbloqueado"}.` : res.erro || "Não deu certo, tente de novo.", res.ok);
      carregarAcessos();
    });
    const remover = botaoLinha("Remover", async () => {
      if (!confirm(`Remover ${u.email}? A pessoa perde o acesso.`)) return carregarAcessos();
      const res = await api("POST", "/usuarios/remover", { email: u.email }).catch(() => ({ ok: false }));
      avisoAcessos(res.ok ? `${u.email} removido.` : res.erro || "Não deu certo, tente de novo.", res.ok);
      carregarAcessos();
    });
    li.append(email, funcao, status, alternar, remover);
    listaAcessos.appendChild(li);
  });
}

botaoAcessos.addEventListener("click", () => {
  avisoAcessos("");
  painel.showModal();
  carregarAcessos();
});
document.querySelector("#fechar-acessos").addEventListener("click", () => painel.close());

formAcesso.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = formAcesso.email.value.trim().toLowerCase();
  const senha = formAcesso.senha.value.trim();
  const nome = formAcesso.nome.value.replace(/\s+/g, " ").trim();
  const papel = formAcesso.papel.value;
  if (!nome) return avisoAcessos("Escreva o nome da pessoa.");
  if (!papel) return avisoAcessos("Escolha a função: vendedor, financeiro ou instalador.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return avisoAcessos("Digite um e-mail válido.");
  if (senha.length < 10) return avisoAcessos("A senha precisa ter pelo menos 10 caracteres.");
  const botao = formAcesso.querySelector("button");
  botao.disabled = true;
  const res = await api("POST", "/usuarios", { email, senha, nome, papel }).catch(() => ({ ok: false, erro: "Sem conexão com o servidor." }));
  botao.disabled = false;
  if (!res.ok) return avisoAcessos(res.erro || "Não deu certo, tente de novo.");
  const semFuncao = res.papel !== papel && papel !== "vendedor"; // servidor antigo: não guardou a função
  avisoAcessos((res.atualizado ? `Acesso de ${nome} atualizado.` : `Acesso de ${nome} criado. Passe o e-mail e a senha para a pessoa.`) +
    (semFuncao ? " Atenção: o servidor ainda não guarda a função, então por enquanto esta pessoa entra como vendedor." : ""), !semFuncao);
  formAcesso.reset();
  mostrarFuncao();
  carregarAcessos();
});

/* ---------- Orçamentos salvos no servidor ----------
   "Salvar" (e "Baixar PDF") guardam o orçamento no servidor; "Meus orçamentos" lista, busca e reabre.
   Cada pessoa vê os seus; o administrador vê todos. */
const STATUS = ["Orçamento", "Aprovado", "Em produção", "Pronto", "Instalado", "Perdido"];
// Nome que aparece na tela. O servidor continua guardando "Instalado" (os antigos também aparecem como Entregue)
const NOME_STATUS = { "Orçamento": "Em aberto", "Instalado": "Entregue" };
const nomeStatus = (s) => NOME_STATUS[s || "Orçamento"] || s;
const listaOrc = document.querySelector("#lista-orc");
const listaMsg = document.querySelector("#lista-msg");
let orcamentosSalvos = [];

function aviso(texto, cor = "#1A1A1A") {
  // Na tela Recibo o recado aparece lá (o do gerador fica escondido)
  const alvo = typeof telaVisivel === "function" && telaVisivel() === "recibo" ? reciboMsg : erro;
  alvo.textContent = texto;
  alvo.style.color = cor;
  alvo.hidden = !texto;
}
function resumoPara(dados, total) {
  const c = dados.campos || {};
  const conv = conversaoDe(c);
  return { numero: c.numero, tipo: c.tipo, cliente: c.cliente, bairro: c.bairro, data: c.data, total, ...conv };
}
// Orçamento de origem de um pedido (só pedido tem): { origem: "ORC 12/26-005", convertido: "2026-12-17" }
function conversaoDe(c) {
  const origem = c.tipo === "Pedido" ? String(c.orcamentoOrigem || "").trim().slice(0, 20) : "";
  return { origem, convertido: origem && /^\d{4}-\d{2}-\d{2}$/.test(c.convertidoEm || "") ? c.convertidoEm : "" };
}
/* Conversões feitas neste aparelho. Enquanto o servidor não guarda o orçamento de origem na lista,
   o painel deste aparelho já conta o pedido como convertido. */
const CHAVE_CONVERSOES = "cerinstala-demo-orcamento-conversoes";
function lerConversoes() {
  try { return JSON.parse(localStorage.getItem(CHAVE_CONVERSOES)) || {}; } catch (e) { return {}; }
}
function anotarConversao(id, conv) {
  if (!id) return;
  const g = lerConversoes();
  if (conv.origem) g[id] = conv; else delete g[id];
  try { localStorage.setItem(CHAVE_CONVERSOES, JSON.stringify(g)); } catch (e) { /* sem espaço: segue sem guardar */ }
}
function aplicarConversoes(lista) {
  const g = lerConversoes();
  lista.forEach((o) => {
    const local = o.tipo === "Pedido" && !o.origem ? g[o.id] : null;
    o.origem = local ? local.origem : o.tipo === "Pedido" ? String(o.origem || "") : "";
    o.convertido = local ? local.convertido || "" : o.origem ? String(o.convertido || "") : "";
  });
}

/* Salvos há pouco. O servidor guarda na hora, mas a lista dele pode levar até 1 minuto para mostrar
   o que acabou de mudar (orçamento novo que não aparece, status ou valor que "volta"). Por alguns
   minutos a lista usa o que foi salvo neste aparelho, até o servidor mostrar igual ou mais novo. */
const CHAVE_RECENTES = "cerinstala-demo-orcamento-recentes";
const RECENTE_MS = 3 * 60 * 1000;
function lerRecentes() {
  try { return JSON.parse(localStorage.getItem(CHAVE_RECENTES)) || {}; } catch (e) { return {}; }
}
function anotarRecente(id, campos) {
  if (!id) return;
  const g = lerRecentes();
  const agora = Date.now();
  Object.keys(g).forEach((k) => { if (agora - (g[k].quando || 0) > RECENTE_MS) delete g[k]; });
  g[id] = { ...(g[id] || {}), ...campos, id, quando: agora };
  try { localStorage.setItem(CHAVE_RECENTES, JSON.stringify(g)); } catch (e) { /* sem espaço: segue sem guardar */ }
}
function resumoRecente(dados, total, r, novo) {
  const c = dados.campos || {};
  const resumo = { numero: r.numero || c.numero, tipo: c.tipo === "Pedido" ? "Pedido" : "Orçamento", cliente: c.cliente, bairro: c.bairro, ...conversaoDe(c),
    total: Math.round((Number(total) || 0) * 100) / 100, data: c.data || "", atualizado: new Date().toISOString() };
  // (o "status" da resposta é o código HTTP, por isso o status do documento só entra no novo)
  if (novo) Object.assign(resumo, { novo: true, status: "Orçamento", dono: usuarioAtual, arquivado: false, pronto: "", instalacao: "", periodo: "", montador: "" });
  return resumo;
}
function aplicarRecentes(lista) {
  const g = lerRecentes();
  const agora = Date.now();
  Object.values(g).forEach(({ quando, novo, ...campos }) => {
    if (agora - (quando || 0) > RECENTE_MS) return;
    const o = lista.find((x) => x.id === campos.id);
    if (!o) { if (novo) lista.unshift({ ...campos }); return; }
    // Alguém mudou depois (em outro aparelho): vale o do servidor
    if (campos.atualizado && String(o.atualizado || "") > campos.atualizado) return;
    Object.assign(o, campos);
  });
}

/* Nome do cliente do orçamento salvo que está na tela. Mudar o nome NÃO cria outro documento:
   salvar atualiza o mesmo. Documento novo só em "Copiar" e em "Novo orçamento". */
const nomeSimples = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
let resumoPorId = new Map();
function clienteDoSalvo() {
  if (form.clienteSalvo.value.trim()) return form.clienteSalvo.value;
  const o = resumoPorId.get(form.idServidor.value);
  return o ? o.cliente || "" : "";
}
function trocouCliente() {
  if (!form.idServidor.value) return false;
  const antigo = nomeSimples(clienteDoSalvo());
  const atual = nomeSimples(form.cliente.value);
  // Só completou ou encurtou o nome ("Maria" -> "Maria Silva"): é o mesmo cliente
  return !!antigo && !!atual && !antigo.includes(atual) && !atual.includes(antigo);
}
// Salvar sempre atualiza o MESMO documento, mesmo com o nome do cliente mudado.
// Documento novo só nasce em "Copiar" e em "Novo orçamento". Devolve "" (nada foi separado)
function separarSeTrocouCliente() {
  return "";
}
function marcarSalvo() {
  form.clienteSalvo.value = form.cliente.value.trim();
  form.numeroSalvo.value = form.numero.value.trim();
  form.tipoSalvo.value = form.tipo.value;
}

let ultimoSeparado = "";
// Guarda no servidor o que está na tela. Devolve true se salvou
async function salvarNoServidor({ silencioso = false } = {}) {
  aplicarAjuste();
  const t = totais();
  if (!form.cliente.value.trim() && !t.total) {
    if (!silencioso) aviso("Preencha pelo menos o cliente ou um item antes de salvar.", "");
    return false;
  }
  const idAntes = form.idServidor.value, numeroAntes = form.numero.value, recibosAntes = form.recibos.value;
  const clienteAntigo = separarSeTrocouCliente();
  const dados = dadosAtuais();
  const r = await api("POST", "/orcamentos", { id: form.idServidor.value, dados, resumo: resumoPara(dados, t.total) })
    .catch(() => ({ ok: false, erro: "Sem conexão com o servidor. O rascunho continua guardado neste aparelho." }));
  if (!r.ok) {
    // Não salvou: volta como estava, para a próxima tentativa decidir de novo
    if (clienteAntigo) { form.idServidor.value = idAntes; form.numero.value = numeroAntes; form.recibos.value = recibosAntes; }
    if (!silencioso) aviso(r.erro || "Não foi possível salvar. Tente de novo.", "");
    return false;
  }
  anotarRecente(r.id, resumoRecente(dados, t.total, r, !idAntes));
  anotarConversao(r.id, conversaoDe(dados.campos));
  const convertido = form.tipo.value === "Pedido" && form.tipoSalvo.value !== "Pedido" && form.orcamentoOrigem.value.trim();
  form.idServidor.value = r.id;
  anotarRecibosSalvos(r.id, recibosDaTela());
  carregarClientes(); // cliente novo entra no cadastro
  // O servidor pode ter trocado o número (outra pessoa usou o mesmo ao mesmo tempo)
  if (r.numero) form.numero.value = r.numero;
  marcarSalvo();
  if (clienteAntigo) atualizar();
  salvarRascunho();
  ultimoSeparado = clienteAntigo;
  if (!silencioso) aviso(clienteAntigo
    ? `Cliente diferente: salvo como ${form.tipo.value.toLowerCase()} novo nº ${form.numero.value}. O de ${clienteAntigo} continua salvo em "Meus orçamentos".`
    : convertido
      ? `Orçamento nº ${form.orcamentoOrigem.value.trim()} convertido em pedido nº ${form.numero.value}. No painel ele conta como orçamento convertido.`
      : `${form.tipo.value} nº ${form.numero.value} salvo. Ele aparece em "Meus orçamentos" em qualquer aparelho.`);
  return true;
}
document.querySelector("#salvar").addEventListener("click", async (e) => {
  // Guarda o botão antes do await: depois dele o evento já não sabe qual botão foi
  const botao = e.currentTarget;
  botao.disabled = true;
  await salvarNoServidor();
  botao.disabled = false;
});

// Sugere o próximo número do mês e do tipo. Só troca um número vazio, ou um número automático
// de outro mês ou de outro tipo (ex.: mudou de orçamento para pedido). Número antigo ou digitado à mão fica.
async function sugerirNumero() {
  const precisa = () => {
    const atual = form.numero.value.trim();
    return !atual || (RE_NUMERO.test(atual) && !atual.startsWith(baseNumero(form.tipo.value, form.data.value)));
  };
  if (!precisa()) return;
  const pedido = `${form.tipo.value}|${form.data.value}`;
  const p = new URLSearchParams({ tipo: form.tipo.value, data: form.data.value, ignorar: form.idServidor.value });
  const r = await api("GET", `/proximo-numero?${p}`).catch(() => null);
  // A resposta chegou depois de outra troca de tipo ou data: vale a mais nova
  if (!r || !r.ok || !r.numero || pedido !== `${form.tipo.value}|${form.data.value}` || !precisa()) return;
  form.numero.value = String(r.numero);
  atualizar();
  salvarRascunho();
}

// Primeira vez neste aparelho: manda para o servidor os rascunhos que ficaram guardados aqui
async function importarRascunhos() {
  if (papelAtual === "financeiro" || papelAtual === "instalador") return; // não criam documentos
  let chaves = [];
  try { chaves = Object.keys(localStorage).filter((k) => k.startsWith(CHAVE_RASCUNHO)); } catch (e) { return; }
  for (const chave of chaves) {
    let r;
    try { r = JSON.parse(localStorage.getItem(chave)); } catch (e) { continue; }
    if (!r || !r.campos || r.campos.idServidor) continue;
    const t = calcularTotais(r.campos, itensComModelo(r.itens));
    if (!String(r.campos.cliente || "").trim() || !t.total) continue; // rascunho vazio ou incompleto não vai
    const res = await api("POST", "/orcamentos", { dados: r, resumo: resumoPara(r, t.total) }).catch(() => null);
    if (!res || !res.ok) return; // sem conexão: tenta de novo na próxima vez
    r.campos.idServidor = res.id;
    if (!r.campos.numero) r.campos.numero = res.numero;
    try { localStorage.setItem(chave, JSON.stringify(r)); } catch (e) {}
    // Se é o que está aberto na tela, a tela também passa a saber que já foi salvo
    if (chave === chaveRascunho && !form.idServidor.value) {
      form.idServidor.value = res.id;
      if (!form.numero.value.trim()) form.numero.value = res.numero;
    }
  }
}

function avisoLista(texto, ok) {
  listaMsg.textContent = texto;
  listaMsg.style.color = ok ? "#1f6b33" : "";
  listaMsg.hidden = !texto;
}
function desenharLista() {
  // Busca sem diferenciar maiúsculas nem acentos; várias palavras: todas precisam aparecer
  const simples = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const palavras = simples(document.querySelector("#busca-orc").value).split(/\s+/).filter(Boolean);
  const tipo = document.querySelector("#filtro-tipo").value;
  const status = document.querySelector("#filtro-status").value;
  const mes = document.querySelector("#filtro-mes").value;
  const verArquivados = document.querySelector("#ver-arquivados").checked;
  const visiveis = orcamentosSalvos.filter((o) => {
    const texto = simples([o.cliente, o.numero, o.bairro].join(" "));
    return o.arquivado === verArquivados &&
      (!tipo || (o.tipo || "Orçamento") === tipo) &&
      (!status || o.status === status) &&
      (!mes || mesDe(o) === mes) &&
      palavras.every((p) => texto.includes(p));
  });
  const soma = visiveis.reduce((t, o) => t + (o.total || 0), 0);
  document.querySelector("#titulo-lista").textContent = verArquivados ? "Pedidos/orçamentos desativados" : "Meus orçamentos";
  document.querySelector("#lista-resumo").textContent = visiveis.length
    ? `${visiveis.length} ${visiveis.length === 1 ? "item" : "itens"} · ${reais.format(soma)}`
    : "";
  listaOrc.innerHTML = "";
  if (!visiveis.length) {
    listaOrc.innerHTML = `<li><span class="vazio">${verArquivados && !palavras.length && !tipo && !status && !mes ? "Nenhum pedido ou orçamento desativado." : orcamentosSalvos.length ? "Nada encontrado com esse filtro." : 'Nenhum orçamento salvo ainda. Use o botão "Salvar" ou "Baixar PDF".'}</span></li>`;
    return;
  }
  // Separado por mês (o mais recente em cima); dentro do mês, orçamentos e depois pedidos, em ordem crescente
  ordenarPorMes(visiveis);
  let mesAtual = null;
  visiveis.forEach((o) => {
    if (mesDe(o) !== mesAtual) {
      mesAtual = mesDe(o);
      const doMes = visiveis.filter((v) => mesDe(v) === mesAtual);
      const orcs = doMes.filter((v) => v.tipo !== "Pedido").length;
      const peds = doMes.length - orcs;
      const titulo = document.createElement("li");
      titulo.className = "salvos__mes";
      titulo.textContent = [nomeMes(mesAtual),
        orcs ? `${orcs} ${orcs === 1 ? "orçamento" : "orçamentos"}` : "",
        peds ? `${peds} ${peds === 1 ? "pedido" : "pedidos"}` : ""].filter(Boolean).join(" · ");
      listaOrc.appendChild(titulo);
    }
    const li = document.createElement("li");
    if (o.arquivado) li.className = "is-arquivado";
    const titulo = document.createElement("span");
    titulo.className = "salvos__titulo";
    // Nome do cliente em destaque; o tipo vem numa etiqueta, para não confundir pedido com orçamento
    const etiqueta = document.createElement("span");
    etiqueta.className = `salvos__tipo${o.tipo === "Pedido" ? " salvos__tipo--pedido" : ""}`;
    // Número novo já diz o tipo (ORC/PED); número antigo leva o nome do tipo na frente
    etiqueta.textContent = RE_NUMERO.test(o.numero || "") ? o.numero : `${o.tipo || "Orçamento"} nº ${o.numero || "-"}`;
    titulo.append(etiqueta, document.createTextNode(o.cliente || "sem nome"));
    const valor = document.createElement("span");
    valor.className = "salvos__valor";
    valor.textContent = reais.format(o.total || 0);
    const info = document.createElement("span");
    info.className = "salvos__info";
    info.textContent = [o.origem ? `convertido do orçamento ${o.origem}` : "", o.bairro, o.data ? `de ${dataBR(o.data)}` : "", `alterado em ${dataBR(String(o.atualizado || "").slice(0, 10))}`, o.dono !== usuarioAtual && o.dono ? `feito por ${o.dono}` : ""].filter(Boolean).join(" · ");

    const acoes = document.createElement("div");
    acoes.className = "salvos__acoes";
    const abrir = botaoLinha("Abrir", () => abrirSalvo(o.id, o.total));
    const sel = document.createElement("select");
    sel.setAttribute("aria-label", "Status");
    sel.innerHTML = STATUS.map((s) => `<option value="${s}"${s === o.status ? " selected" : ""}>${nomeStatus(s)}</option>`).join("");
    sel.addEventListener("change", async () => {
      const res = await mudarStatus(o, sel.value);
      avisoLista(res.ok ? `Nº ${o.numero}: status "${nomeStatus(sel.value)}".` : res.erro || "Não deu certo, tente de novo.", res.ok);
      desenharLista();
    });
    // "Apagar" não some de vez: vai para "Desativados", de onde dá para restaurar.
    // O número continua reservado, para não repetir o de um PDF já enviado
    const arquivar = botaoLinha(o.arquivado ? "Restaurar" : "Apagar", async () => {
      const nome = `${o.tipo || "Orçamento"} ${o.numero || ""} (${o.cliente || "sem nome"})`;
      if (!o.arquivado && !confirm(`Apagar ${nome}?\nEle vai para "Desativados" e pode ser restaurado depois.`)) return desenharLista();
      const res = await api("POST", "/orcamentos/arquivar", { id: o.id, arquivado: !o.arquivado }).catch(() => ({ ok: false }));
      if (res.ok) { o.arquivado = !o.arquivado; o.atualizado = new Date().toISOString(); anotarRecente(o.id, { arquivado: o.arquivado, atualizado: o.atualizado }); }
      avisoLista(res.ok ? `${nome} ${o.arquivado ? 'apagado. Está em "Desativados".' : "restaurado: voltou para a lista."}` : res.erro || "Não deu certo, tente de novo.", res.ok);
      desenharLista();
    });
    const copiar = botaoLinha("Copiar", () => copiarSalvo(o.id));
    arquivar.classList.add(o.arquivado ? "salvos__restaurar" : "salvos__apagar");
    acoes.append(abrir, copiar, sel, arquivar);
    li.append(titulo, valor, info, acoes);
    listaOrc.appendChild(li);
  });
}
// Mês do documento ("2026-10"): pela data do documento; nos antigos, pelo número ou pela data em que foi salvo
function mesDe(o) {
  if (/^\d{4}-\d{2}/.test(o.data || "")) return o.data.slice(0, 7);
  const m = RE_NUMERO.exec(o.numero || "");
  if (m) return `20${m[3]}-${m[2]}`;
  return String(o.atualizado || "").slice(0, 7) || "0000-00";
}
function nomeMes(mes) {
  const [a, m] = mes.split("-").map(Number);
  if (!a || !m) return "Sem data";
  const nome = new Date(a, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}
function ordenarPorMes(lista) {
  const seq = (o) => { const m = RE_NUMERO.exec(o.numero || ""); return m ? parseInt(m[4], 10) : parseInt(o.numero, 10) || 0; };
  const tipo = (o) => (o.tipo === "Pedido" ? 1 : 0);
  lista.sort((a, b) => mesDe(b).localeCompare(mesDe(a)) || tipo(a) - tipo(b) || seq(a) - seq(b) ||
    String(a.data || "").localeCompare(String(b.data || "")) || String(a.atualizado).localeCompare(String(b.atualizado)));
}

/* Reorganizar a numeração dos já salvos (só o administrador): mostra como fica e pede confirmação */
const botaoRenumerar = document.querySelector("#renumerar");
botaoRenumerar.addEventListener("click", async () => {
  botaoRenumerar.disabled = true;
  avisoLista("Calculando a nova numeração...", true);
  const previa = await api("POST", "/orcamentos/renumerar", { aplicar: false }).catch(() => ({ ok: false, erro: "Sem conexão com o servidor." }));
  botaoRenumerar.disabled = false;
  if (!previa.ok) return avisoLista(previa.erro === "Rota não encontrada." ? "O servidor ainda não foi atualizado para a nova numeração." : previa.erro || "Não deu certo, tente de novo.");
  if (!previa.mudancas.length) return avisoLista("A numeração já está em ordem. Nada para mudar.", true);
  const linhas = previa.mudancas.slice(0, 12).map((m) => `${m.de || "(sem nº)"} -> ${m.para}  ${m.cliente}`);
  if (previa.mudancas.length > 12) linhas.push(`... e mais ${previa.mudancas.length - 12}`);
  const ok = confirm(`Reorganizar a numeração de ${previa.mudancas.length} de ${previa.total} documentos?\n` +
    "Só os orçamentos mudam: cada mês recomeça do ORC 001, em ordem de data.\n" +
    (previa.pedidos ? `Os ${previa.pedidos} pedidos (e orçamentos já aprovados) ficam com o número que já têm.\n\n` : "\n") +
    linhas.join("\n") +
    "\n\nAtenção: PDFs que já foram enviados a clientes continuam com o número antigo.");
  if (!ok) return avisoLista("");
  botaoRenumerar.disabled = true;
  avisoLista("Aplicando...", true);
  const r = await api("POST", "/orcamentos/renumerar", { aplicar: true }).catch(() => ({ ok: false, erro: "Sem conexão com o servidor." }));
  botaoRenumerar.disabled = false;
  if (!r.ok) return avisoLista(r.erro || "Não deu certo, tente de novo.");
  // O documento aberto na tela também recebe o número novo
  const doAberto = r.mudancas.find((m) => m.id === form.idServidor.value);
  if (doAberto) { form.numero.value = doAberto.para; atualizar(); salvarRascunho(); }
  // Um novo ainda não salvo pede outra vez o número, que pode ter sido usado pela reorganização
  if (!form.idServidor.value && RE_NUMERO.test(form.numero.value.trim())) { form.numero.value = ""; await sugerirNumero(); }
  await carregarLista();
  avisoLista(`Pronto: ${r.mudancas.length} ${r.mudancas.length === 1 ? "documento renumerado" : "documentos renumerados"}.`, true);
});

// Muda o status no servidor ("Meus orçamentos" e quadro de produção do painel)
async function mudarStatus(o, status) {
  const res = await api("POST", "/orcamentos/status", { id: o.id, status }).catch(() => ({ ok: false }));
  // O servidor também grava a hora da mudança (vale para "Instalados nos últimos 30 dias")
  if (res.ok) { o.status = status; o.atualizado = new Date().toISOString(); anotarRecente(o.id, { status, atualizado: o.atualizado }); }
  // Passou para "Pronto" sem data (ou com data que ainda não chegou): fica com a data de hoje (dá para trocar no campo "Ficou pronto em" da Produção)
  if (res.ok && status === "Pronto" && (!o.pronto || o.pronto > hoje())) await mudarPronto(o, hoje());
  return res;
}

/* Data em que o pedido fica pronto (tela Produção do painel).
   Vai para o servidor (POST /orcamentos/pronto, guardada junto do resumo). Enquanto o servidor no ar
   ainda não tem essa parte, a data fica guardada neste aparelho e o aviso diz isso. */
const CHAVE_PRONTO = "cerinstala-demo-pronto";
function lerProntosLocais() {
  try { return JSON.parse(localStorage.getItem(CHAVE_PRONTO)) || {}; } catch (e) { return {}; }
}
function guardarProntoLocal(id, data) {
  const g = lerProntosLocais();
  if (data) g[id] = data; else delete g[id];
  try { localStorage.setItem(CHAVE_PRONTO, JSON.stringify(g)); } catch (e) { /* sem espaço: segue sem guardar */ }
}
function aplicarProntosLocais(lista) {
  const g = lerProntosLocais();
  lista.forEach((o) => { if (!o.pronto && g[o.id]) o.pronto = g[o.id]; });
}
async function mudarPronto(o, data) {
  data = /^\d{4}-\d{2}-\d{2}$/.test(data || "") ? data : "";
  const res = await api("POST", "/orcamentos/pronto", { id: o.id, pronto: data }).catch(() => ({ ok: false }));
  if (res.ok) {
    o.pronto = data;
    anotarRecente(o.id, { pronto: data });
    guardarProntoLocal(o.id, "");
    return { ok: true };
  }
  // Servidor antigo (não conhece a rota): guarda só neste aparelho
  const antigo = (res.status === 404 && /rota/i.test(res.erro || "")) || (res.status === 403 && /administrador/i.test(res.erro || ""));
  if (antigo) {
    o.pronto = data;
    guardarProntoLocal(o.id, data);
    return { ok: true, local: true };
  }
  return { ok: false, erro: res.erro || "Não deu certo, confira a internet e tente de novo." };
}

/* Instalação agendada (aba Instalação da Produção): dia, período (manhã ou tarde) e o montador.
   Vai para o servidor (POST /orcamentos/instalacao, guardada junto do resumo). Enquanto o servidor no ar
   ainda não tem essa parte, fica guardada neste aparelho e o aviso diz isso. */
const CHAVE_INSTALACAO = "cerinstala-demo-instalacao";
const PERIODOS = { manha: "Manhã", tarde: "Tarde" };
function lerInstalacoesLocais() {
  try { return JSON.parse(localStorage.getItem(CHAVE_INSTALACAO)) || {}; } catch (e) { return {}; }
}
function guardarInstalacaoLocal(id, instalacao, periodo, montador) {
  const g = lerInstalacoesLocais();
  if (instalacao || montador) g[id] = { instalacao, periodo, montador }; else delete g[id];
  try { localStorage.setItem(CHAVE_INSTALACAO, JSON.stringify(g)); } catch (e) { /* sem espaço: segue sem guardar */ }
}
const instalacoesPorEnviar = new Map(); // guardadas só neste aparelho e que o servidor ainda não tem
function aplicarInstalacoesLocais(lista) {
  const g = lerInstalacoesLocais();
  instalacoesPorEnviar.clear();
  lista.forEach((o) => {
    if (!o.instalacao && !o.montador && g[o.id]) {
      o.instalacao = g[o.id].instalacao || ""; o.periodo = g[o.id].periodo || ""; o.montador = g[o.id].montador || "";
      instalacoesPorEnviar.set(o.id, o);
    }
    if (!o.instalacao) o.periodo = "";
    o.montador = o.montador || "";
  });
}
// Montador: o nome de quem vai montar (texto livre, até 40 letras)
const limparMontador = (m) => String(m || "").replace(/\s+/g, " ").trim().slice(0, 40);
async function mudarInstalacao(o, instalacao, periodo, montador = o.montador) {
  instalacao = /^\d{4}-\d{2}-\d{2}$/.test(instalacao || "") ? instalacao : "";
  periodo = instalacao && PERIODOS[periodo] ? periodo : "";
  montador = limparMontador(montador);
  const res = await api("POST", "/orcamentos/instalacao", { id: o.id, instalacao, periodo, montador }).catch(() => ({ ok: false }));
  if (res.ok) {
    o.instalacao = instalacao; o.periodo = periodo; o.montador = montador;
    anotarRecente(o.id, { instalacao, periodo, montador });
    guardarInstalacaoLocal(o.id, "");
    return { ok: true };
  }
  // Servidor antigo (não conhece a rota): guarda só neste aparelho
  const antigo = (res.status === 404 && /rota/i.test(res.erro || "")) || (res.status === 403 && /administrador/i.test(res.erro || ""));
  if (antigo) {
    o.instalacao = instalacao; o.periodo = periodo; o.montador = montador;
    guardarInstalacaoLocal(o.id, instalacao, periodo, montador);
    return { ok: true, local: true };
  }
  return { ok: false, erro: res.erro || "Não deu certo, confira a internet e tente de novo." };
}

// O servidor foi atualizado: manda as datas que só este aparelho tinha, para o instalador também ver
let enviandoInstalacoes = false;
async function enviarInstalacoesLocais() {
  if (enviandoInstalacoes) return;
  enviandoInstalacoes = true;
  for (const o of [...instalacoesPorEnviar.values()]) {
    const res = await mudarInstalacao(o, o.instalacao, o.periodo);
    if (!res.ok || res.local) break; // sem internet ou servidor antigo: tenta na próxima vez
  }
  enviandoInstalacoes = false;
}

/* Lista do servidor: serve para "Meus orçamentos", o cadastro de clientes e o painel (js/painel.js) */
let salvosCarregados = false;
async function buscarSalvos() {
  const r = await api("GET", "/orcamentos").catch(() => ({ ok: false, erro: "Sem conexão com o servidor." }));
  if (!r.ok || !Array.isArray(r.orcamentos)) return { ok: false, erro: r.erro || "Não foi possível carregar a lista." };
  orcamentosSalvos = r.orcamentos;
  aplicarRecentes(orcamentosSalvos);
  aplicarConversoes(orcamentosSalvos);
  resumoPorId = new Map(orcamentosSalvos.map((o) => [o.id, o]));
  aplicarDatasGuardadas(orcamentosSalvos);
  aplicarProntosLocais(orcamentosSalvos);
  aplicarInstalacoesLocais(orcamentosSalvos);
  montarClientes(orcamentosSalvos);
  salvosCarregados = true;
  enviarInstalacoesLocais();
  return { ok: true };
}
// Painel e clientes: busca, redesenha e completa as datas que faltarem
async function carregarSalvos() {
  const r = await buscarSalvos();
  if (!r.ok) return r;
  atualizarPainel();
  if (await buscarDatasQueFaltam(orcamentosSalvos)) atualizarPainel();
  return r;
}
async function carregarLista() {
  listaOrc.innerHTML = '<li><span class="vazio">Carregando...</span></li>';
  const r = await buscarSalvos();
  if (!r.ok) { listaOrc.innerHTML = ""; return avisoLista(r.erro); }
  montarFiltroMes();
  desenharLista();
  // Os que vieram sem a data do documento: busca a data (uma vez só) e redesenha já no mês certo
  if (await buscarDatasQueFaltam(orcamentosSalvos)) { montarFiltroMes(); desenharLista(); }
}

/* Data do documento na lista. O servidor só manda a data nos salvos depois que ele foi atualizado;
   sem ela, o documento caía no mês em que foi alterado pela última vez (mudar o status ou baixar o PDF
   de um orçamento de outubro jogava ele para novembro, e "outubro" sumia da lista).
   Aqui a data é lida do próprio documento e guardada neste aparelho para não buscar de novo. */
const CHAVE_DATAS = "cerinstala-demo-datas";
function lerDatasGuardadas() {
  try { return JSON.parse(localStorage.getItem(CHAVE_DATAS)) || {}; } catch (e) { return {}; }
}
function aplicarDatasGuardadas(lista) {
  const guardadas = lerDatasGuardadas();
  lista.forEach((o) => {
    const g = guardadas[o.id];
    // Só vale se o documento não mudou desde que a data foi lida
    if (!o.data && g && g.a === o.atualizado) o.data = g.d;
  });
}
async function buscarDatasQueFaltam(lista) {
  const faltam = lista.filter((o) => !o.data);
  if (!faltam.length) return false;
  const guardadas = lerDatasGuardadas();
  let achou = false;
  const fila = faltam.slice();
  const trabalhador = async () => {
    while (fila.length) {
      const o = fila.shift();
      const r = await api("GET", `/orcamentos/${o.id}`).catch(() => null);
      // Já que abriu o documento, anota também os recibos dele (aba Financeiro)
      if (r && r.ok && r.dados) anotarRecibos(o, r.dados);
      const d = r && r.ok && r.dados && r.dados.campos && r.dados.campos.data;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) continue;
      o.data = d;
      guardadas[o.id] = { a: o.atualizado, d };
      achou = true;
    }
  };
  await Promise.all([1, 2, 3, 4].map(trabalhador));
  // Tira da memória os que não existem mais
  const ids = new Set(lista.map((o) => o.id));
  Object.keys(guardadas).forEach((id) => { if (!ids.has(id)) delete guardadas[id]; });
  try { localStorage.setItem(CHAVE_DATAS, JSON.stringify(guardadas)); } catch (e) {}
  guardarRecibosLidos({ podar: true });
  return achou;
}

/* Recibos de cada documento, para a aba Financeiro do painel (js/financeiro.js).
   A lista do servidor não traz os recibos: eles são lidos do próprio documento e guardados neste
   aparelho enquanto o documento não muda. Antes de 30/11/2026 o gerador não guardava recibos,
   então documentos que não mudaram desde então nem precisam ser abertos. */
const INICIO_RECIBOS = "2026-01-01"; // demonstração: todos os recibos de exemplo contam
let recibosLidos = null; // { id: { a: "alterado em" do documento quando foi lido, r: [recibos], t: telefone, p: previsão, d: data } }
const chaveRecibosLidos = () => `cerinstala-demo-recibos-${usuarioAtual || "anonimo"}`;
function lerRecibosLidos() {
  if (!recibosLidos) {
    try { recibosLidos = JSON.parse(localStorage.getItem(chaveRecibosLidos())) || {}; } catch (e) { recibosLidos = {}; }
  }
  return recibosLidos;
}
function guardarRecibosLidos({ podar = false } = {}) {
  if (!recibosLidos) return;
  // Depois de ler a lista: tira da memória os documentos que não estão mais nela
  if (podar && salvosCarregados) Object.keys(recibosLidos).forEach((id) => { if (!resumoPorId.has(id)) delete recibosLidos[id]; });
  try { localStorage.setItem(chaveRecibosLidos(), JSON.stringify(recibosLidos)); } catch (e) {}
}
// Junto com os recibos: telefone (só os números), previsão de entrega e data do documento,
// que vão no "Enviar ao EddFinança" (js/financeiro.js) e a lista do servidor não traz
const ehDataIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
const extrasDosCampos = (c = {}) => ({
  t: String(c.telefone || "").replace(/\D/g, "").slice(0, 13),
  p: ehDataIso(c.previsao) ? c.previsao : "",
  d: ehDataIso(c.data) ? c.data : "",
  // Endereço e cidade: para a rota da instalação (Produção › Instalação)
  e: String(c.endereco || "").trim().slice(0, 120),
  c: String(c.cidade || "").trim().slice(0, 60),
});
function anotarRecibos(o, dados) {
  const campos = (dados && dados.campos) || {};
  lerRecibosLidos()[o.id] = { a: o.atualizado || "", r: lerRecibos(campos), ...extrasDosCampos(campos) };
}
// Acabou de salvar o que está na tela: o painel já mostra os recibos novos, sem abrir o documento de novo
function anotarRecibosSalvos(id, lista) {
  const o = resumoPorId.get(id);
  if (o) o.atualizado = new Date().toISOString();
  lerRecibosLidos()[id] = {
    a: o ? o.atualizado : "", r: lista,
    ...extrasDosCampos({ telefone: form.telefone.value, previsao: form.previsao.value, data: form.data.value, endereco: form.endereco.value, cidade: form.cidade.value }),
  };
  guardarRecibosLidos();
}
// Telefone, previsão de entrega e data já conhecidos de um documento da lista ("" no que não se sabe)
function extrasDoDoc(o) {
  const g = lerRecibosLidos()[o.id] || {};
  return { telefone: g.t || "", previsao: g.p || "", data: o.data || g.d || "", endereco: g.e || "", cidade: g.c || "" };
}
// (lidos antes de guardar o endereço, sem "e": lê de novo uma vez)
const recibosPorLer = (o) => {
  if (o.arquivado || String(o.atualizado || "") < INICIO_RECIBOS) return false;
  const g = lerRecibosLidos()[o.id] || {};
  return !(g.a === o.atualizado && "e" in g);
};
// Recibos já conhecidos de um documento da lista ([] se não tem, ou se ainda não foi lido)
function recibosDoDoc(o) {
  const g = lerRecibosLidos()[o.id];
  return g ? g.r : [];
}
// Abre os documentos que mudaram e ainda não tiveram os recibos lidos. aoAvancar(feitos, total) a cada um
async function buscarRecibosQueFaltam(lista, aoAvancar) {
  const faltam = lista.filter(recibosPorLer);
  if (!faltam.length) return false;
  const fila = faltam.slice();
  let feitos = 0;
  const trabalhador = async () => {
    while (fila.length) {
      const o = fila.shift();
      const r = await api("GET", `/orcamentos/${o.id}`).catch(() => null);
      if (r && r.ok && r.dados) anotarRecibos(o, r.dados);
      feitos++;
      if (aoAvancar) aoAvancar(feitos, faltam.length);
    }
  };
  await Promise.all([1, 2, 3, 4].map(trabalhador));
  guardarRecibosLidos({ podar: true });
  return true;
}
// Opções do filtro de mês: os meses que têm documento, o mais recente primeiro
function montarFiltroMes() {
  const sel = document.querySelector("#filtro-mes");
  const atual = sel.value;
  const meses = [...new Set(orcamentosSalvos.map(mesDe))].sort().reverse();
  sel.innerHTML = '<option value="">Todos os meses</option>' +
    meses.map((m) => `<option value="${m}">${nomeMes(m)}</option>`).join("");
  sel.value = meses.includes(atual) ? atual : "";
}
/* ---------- Cadastro de clientes ----------
   Vem dos orçamentos e pedidos já salvos no servidor (os seus; o administrador vê de todos).
   Um cliente por nome; vale o documento mais recente dele. Escolher copia nome, CPF/CNPJ,
   endereço, bairro, cidade, CEP e telefone para o orçamento que está na tela. */
const buscaCliente = document.querySelector("#busca-cliente");
const listaClientes = document.querySelector("#lista-clientes");
const dicaCliente = document.querySelector("#dica-cliente");
const DICA_CLIENTE = dicaCliente.textContent;
const CAMPOS_CLIENTE = ["cliente", "documento", "endereco", "bairro", "cidade", "cep", "telefone"];
let clientes = [];
let marcadoCliente = -1;
const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

function montarClientes(lista) {
  const porNome = new Map();
  lista.forEach((o) => {
    const chave = semAcento(o.cliente);
    if (!chave) return;
    const c = porNome.get(chave);
    // total: soma dos documentos que não foram apagados; ultima: data do documento mais novo (tela Clientes)
    const valor = o.arquivado ? 0 : Number(o.total) || 0;
    if (!c) porNome.set(chave, { nome: o.cliente.trim(), bairro: o.bairro || "", id: o.id, numero: o.numero, data: o.data, quando: String(o.atualizado || ""), qtd: 1, total: valor, ultima: o.data || "" });
    else {
      c.qtd++;
      c.total += valor;
      if (String(o.data || "") > c.ultima) c.ultima = o.data;
      // Fica com o documento mais recente (dados mais atualizados do cliente)
      if (String(o.atualizado || "") > c.quando) Object.assign(c, { nome: o.cliente.trim(), bairro: o.bairro || c.bairro, id: o.id, numero: o.numero, data: o.data, quando: String(o.atualizado || "") });
    }
  });
  clientes = [...porNome.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
// Atualiza o cadastro de clientes (e o painel) com a lista do servidor
async function carregarClientes() {
  return carregarSalvos();
}
function fecharClientes() {
  listaClientes.hidden = true;
  buscaCliente.setAttribute("aria-expanded", "false");
  marcadoCliente = -1;
}
function mostrarClientes() {
  const palavras = semAcento(buscaCliente.value).split(" ").filter(Boolean);
  if (!palavras.length) return fecharClientes();
  const achados = clientes.filter((c) => {
    const texto = semAcento(`${c.nome} ${c.bairro}`);
    return palavras.every((p) => texto.includes(p));
  })
    // Primeiro quem tem o nome começando pelo que foi digitado
    .sort((a, b) => Number(!semAcento(a.nome).startsWith(palavras[0])) - Number(!semAcento(b.nome).startsWith(palavras[0])))
    .slice(0, 8);
  listaClientes.replaceChildren();
  if (!achados.length) {
    const li = document.createElement("li");
    li.className = "vazio";
    li.textContent = clientes.length ? "Nenhum cliente com esse nome. Preencha abaixo como cliente novo." : "Ainda não há clientes salvos.";
    listaClientes.appendChild(li);
  }
  achados.forEach((c, i) => {
    const li = document.createElement("li");
    li.setAttribute("role", "option");
    li.id = `cliente-op-${i}`;
    const nome = document.createElement("span");
    nome.className = "busca-cliente__nome";
    nome.textContent = c.nome;
    const info = document.createElement("span");
    info.className = "busca-cliente__info";
    info.textContent = [c.bairro, `${c.qtd} ${c.qtd === 1 ? "documento" : "documentos"}`].filter(Boolean).join(" · ");
    li.append(nome, info);
    // mousedown: escolhe antes de o campo perder o foco e a lista fechar
    li.addEventListener("mousedown", (e) => { e.preventDefault(); escolherCliente(c); });
    listaClientes.appendChild(li);
  });
  marcadoCliente = achados.length ? 0 : -1;
  marcarCliente();
  listaClientes.hidden = false;
  buscaCliente.setAttribute("aria-expanded", "true");
}
function marcarCliente() {
  const ops = listaClientes.querySelectorAll('[role="option"]');
  ops.forEach((li, i) => li.setAttribute("aria-selected", i === marcadoCliente ? "true" : "false"));
  if (ops[marcadoCliente]) {
    buscaCliente.setAttribute("aria-activedescendant", ops[marcadoCliente].id);
    ops[marcadoCliente].scrollIntoView({ block: "nearest" });
  } else buscaCliente.removeAttribute("aria-activedescendant");
}
async function escolherCliente(c) {
  fecharClientes();
  buscaCliente.value = c.nome;
  dicaCliente.classList.remove("ok");
  dicaCliente.textContent = "Buscando os dados do cliente...";
  const r = await api("GET", `/orcamentos/${c.id}`).catch(() => null);
  const campos = r && r.ok && r.dados && r.dados.campos;
  if (!campos) {
    dicaCliente.textContent = "Não foi possível buscar os dados agora. Confira a internet e tente de novo.";
    return;
  }
  CAMPOS_CLIENTE.forEach((k) => { if (form[k]) form[k].value = campos[k] || (k === "cidade" ? form[k].value : ""); });
  form.cliente.classList.remove("invalido");
  atualizar();
  salvarRascunho();
  buscaCliente.value = "";
  dicaCliente.textContent = `Dados de ${c.nome} preenchidos (do ${campos.numero || c.numero || "último documento"}${campos.data ? `, de ${dataBR(campos.data)}` : ""}). Confira se algo mudou.`;
  dicaCliente.classList.add("ok");
}
buscaCliente.addEventListener("input", (e) => { e.stopPropagation(); mostrarClientes(); });
buscaCliente.addEventListener("focus", () => { if (buscaCliente.value.trim()) mostrarClientes(); });
buscaCliente.addEventListener("blur", fecharClientes);
buscaCliente.addEventListener("keydown", (e) => {
  const ops = listaClientes.querySelectorAll('[role="option"]');
  if (e.key === "ArrowDown" && ops.length) { e.preventDefault(); marcadoCliente = (marcadoCliente + 1) % ops.length; marcarCliente(); }
  else if (e.key === "ArrowUp" && ops.length) { e.preventDefault(); marcadoCliente = (marcadoCliente - 1 + ops.length) % ops.length; marcarCliente(); }
  else if (e.key === "Enter") {
    // Enter nunca envia o formulário (baixar PDF) a partir da busca
    e.preventDefault();
    const achado = !listaClientes.hidden && ops[marcadoCliente];
    if (achado) achado.dispatchEvent(new MouseEvent("mousedown", { cancelable: true }));
  } else if (e.key === "Escape") fecharClientes();
});
// Mexeu no nome à mão depois de puxar do cadastro: volta a dica normal
form.cliente.addEventListener("input", () => { if (dicaCliente.classList.contains("ok")) { dicaCliente.classList.remove("ok"); dicaCliente.textContent = DICA_CLIENTE; } });

// Abre um orçamento salvo: ele passa a ter o próprio rascunho neste aparelho
async function abrirSalvo(id, totalSalvo, { tela = "orcamento" } = {}) {
  voltarExtrato.hidden = true;
  const r = await api("GET", `/orcamentos/${id}`).catch(() => ({ ok: false, erro: "Sem conexão com o servidor." }));
  if (!r.ok) { desenharLista(); return avisoTela(r.erro || "Não foi possível abrir."); }
  chaveRascunho = `${CHAVE_RASCUNHO}-s-${id}`;
  history.replaceState(null, "", location.pathname);
  aplicarDados(r.dados);
  form.idServidor.value = id;
  marcarSalvo();
  atualizar();
  if (tela === "recibo") modoRecibo = "doc";
  mostrarTela(tela, { rolar: false });
  aviso(tela === "recibo" ? "" : `${form.tipo.value} nº ${form.numero.value} aberto. Depois de alterar, clique em "Salvar".`);
  // Orçamento salvo antes de os itens guardarem o preço: recalculado com a tabela de hoje pode dar outro total
  const agora = totais().total;
  if (totalSalvo && Math.abs(agora - totalSalvo) > 0.01) {
    aviso(`Atenção: este ${form.tipo.value.toLowerCase()} foi salvo com total de ${reais.format(totalSalvo)}, ` +
      `mas com a tabela de preços de hoje deu ${reais.format(agora)}. Confira os valores dos itens antes de enviar ` +
      `(se precisar, use o "Valor unitário" de cada item).`, "#a3261b");
  }
  window.scrollTo({ top: 0 });
}
/* Links do EddFinança (Quem me deve): #doc=<id> é o "Quitar no gerador" (abre já no recibo do que falta)
   e #entrada=<id> é o "Registrar entrada" (abre no recibo de entrada, para escrever quanto recebeu). */
const lerDocDoLink = () => {
  const m = location.hash.match(/^#(doc|entrada)=([A-Za-z0-9_-]{1,40})$/);
  return m ? { id: m[2], entrada: m[1] === "entrada" } : null;
};
async function abrirDocDoLink() {
  const link = lerDocDoLink();
  if (!link) return;
  history.replaceState(null, "", location.pathname);
  await abrirParaReceber(link.id, { entrada: link.entrada, eddfin: true });
}
/* Abre um documento salvo já na tela Recibo (sem mostrar o gerador). Com entrada (e nada recebido ainda): recibo de entrada,
   com o valor para escrever. Sem: recibo do que falta, com valor, número, data e "referente a" automáticos.
   Também é o "Registrar entrada" / "Registrar pagamento" da lista "Falta receber" da aba Financeiro.
   Com extrato ({ valor, data, forma }, do "Registrar no pedido" da importação do OFX): o recibo já vem
   com o valor, a data e a forma do lançamento do banco. */
async function abrirParaReceber(id, { entrada = false, eddfin = false, extrato = null } = {}) {
  const salvo = resumoPorId.get(id);
  await abrirSalvo(id, salvo && salvo.total, { tela: "recibo" });
  if (form.idServidor.value !== id) return; // não abriu: o aviso do erro já está na tela
  // Veio da importação do extrato: botão para voltar para lá depois de guardar
  voltarExtrato.hidden = !extrato;
  const total = centavos(totais().total), recebido = somaRecibos(recibosDaTela());
  const doc = `${form.tipo.value} nº ${form.numero.value}`;
  const depois = eddfin ? ` Depois, toque em "Enviar ao EddFinança", na aba Financeiro do painel.` : "";
  // Total diferente do salvo: fica o aviso de conferir os valores (do abrirSalvo), que vale mais
  const conferir = salvo && salvo.total && Math.abs(total - salvo.total) > 0.01;
  const deEntrada = entrada && recebido <= 0;
  if (total && recebido >= total - 0.005) {
    if (!conferir) aviso(`${doc} já está pago por completo.` + (eddfin ? ` Para o EddFinança ficar igual, use "Enviar ao EddFinança" na aba Financeiro do painel.` : ""));
  } else {
    const ext = extrato && Number(extrato.valor) > 0 ? extrato : null;
    form.reciboParte.value = ext
      ? (recebido > 0 ? "restante" : Number(ext.valor) >= centavos(total - recebido) - 0.005 ? "total" : "entrada")
      : deEntrada ? "entrada" : recebido > 0 ? "restante" : "total";
    ["reciboValor", "reciboNumero", "reciboData", "reciboRef"].forEach((n) => { form[n].value = ""; });
    if (ext) {
      form.reciboValor.value = numero.format(Number(ext.valor));
      if (/^\d{4}-\d{2}-\d{2}$/.test(ext.data || "")) form.reciboData.value = ext.data;
      if (ext.forma && [...form.reciboForma.options].some((o) => o.value === ext.forma)) form.reciboForma.value = ext.forma;
    }
    atualizar();
    if (!conferir && ext) {
      aviso(`${doc} aberto com a entrada do extrato do banco: ${reais.format(Number(ext.valor))} em ${dataBR(form.reciboData.value || hoje())}` +
        `${ext.forma ? ` (${ext.forma})` : ""}. Confira e toque em "Só guardar" (ou em "Baixar recibo", para ter o PDF). ` +
        `Depois, toque em "Voltar para a importação do extrato" para terminar.`);
    } else if (!conferir) {
      aviso(deEntrada
        ? `${doc} aberto para registrar a entrada. Escreva quanto recebeu e a forma de pagamento, e toque em "Só guardar" ` +
          `(ou em "Baixar recibo", para ter o PDF).` + depois
        : `${doc} aberto${eddfin ? " pelo EddFinança" : ""}, já com o recibo ${recebido > 0 ? "do que falta" : "do valor total"} ` +
          `(${reais.format(dadosRecibo().valor)}). Confira o valor e a forma de pagamento e toque em "Baixar recibo" (ou em "Só guardar").` + depois);
    }
  }
  desenharTelaRecibo();
  window.scrollTo({ top: 0 });
  // Entrada: o valor é o que o cliente deu, então o cursor já vai para ele
  if (deEntrada && form.reciboValor) form.reciboValor.focus({ preventScroll: true });
}
window.addEventListener("hashchange", () => { if (iniciado && lerDocDoLink()) abrirDocDoLink(); });
// Copia um orçamento salvo para um novo, com o próximo número e a data de hoje. O original não muda
async function copiarSalvo(id) {
  const r = await api("GET", `/orcamentos/${id}`).catch(() => ({ ok: false, erro: "Sem conexão com o servidor." }));
  if (!r.ok) { desenharLista(); return avisoTela(r.erro || "Não foi possível copiar."); }
  const fechado = fecharAtual();
  aplicarDados(r.dados);
  const origem = form.numero.value;
  form.idServidor.value = "";
  form.numero.value = "";
  // Os recibos são do original: a cópia começa sem nenhum recebido
  form.recibos.value = "";
  // A cópia é um documento novo: não veio de orçamento nenhum
  form.orcamentoOrigem.value = "";
  form.convertidoEm.value = "";
  form.data.value = hoje();
  form.validade.value = somarDias(form.data.value, VALIDADE_DIAS);
  form.previsao.value = "";
  form.previsaoAuto.value = "1";
  // A cópia é um orçamento novo, de hoje: usa os preços da tabela de hoje
  listaItens.querySelectorAll('[data-campo="precoBase"]').forEach((c) => { c.value = ""; });
  await numerarNovo(fechado);
  mostrarTela("orcamento", { rolar: false });
  aviso(`Cópia do nº ${origem} aberta como nº ${form.numero.value || "novo"}. Altere o que precisar e clique em "Salvar".`);
  window.scrollTo({ top: 0 });
}

// "Meus orçamentos" agora é uma tela do menu (js/painel.js abre e carrega a lista)
["#busca-orc", "#filtro-tipo", "#filtro-status", "#filtro-mes", "#ver-arquivados"].forEach((s) => {
  document.querySelector(s).addEventListener("input", desenharLista);
});

/* ---------- Início (só depois do login) ---------- */
let iniciado = false;
async function iniciar() {
  if (iniciado) return;
  iniciado = true;
  await carregarModelos();
  const pedido = lerPedidoDoLink();
  // O link fica no endereço: abrir o mesmo link de novo volta para o mesmo orçamento,
  // e links de clientes diferentes nunca se sobrepõem
  if (pedido) chaveRascunho = `${CHAVE_RASCUNHO}-${idDoLink(location.hash)}`;
  const r = carregarRascunho();
  if (pedido && !(r && r.campos)) {
    carregarPedido(pedido);
    erro.textContent = "Pedido do cliente carregado. Confira as medidas da visita e preencha os dados do cliente.";
    erro.style.color = "#1A1A1A";
    erro.hidden = false;
  } else if (r && r.campos) {
    aplicarDados(r);
  } else {
    novoOrcamento();
  }
  if (!form.consideracoes.value) form.consideracoes.value = CONSIDERACOES_PADRAO;
  if (!form.data.value) form.data.value = hoje();
  atualizar();
  // Primeiro sobem os rascunhos antigos (a numeração acompanha), depois vem a sugestão do próximo nº.
  // Link #doc= (do EddFinança): o documento abre depois disso, para a sugestão não mexer nele
  importarRascunhos().then(sugerirNumero).then(abrirDocDoLink).then(carregarClientes);
}

/* ---------- Nota fiscal (NF-e) ----------
   "Emitir nota" abre a prévia com o cliente e os itens do documento. Cada item vem com o perfil
   fiscal do grupo dele (Cadastro fiscal: NCM e CFOP), e tudo dá para corrigir ali.
   "Enviar para a Sefaz" manda para o servidor da nota (_worker/nfe.js), que assina com o
   certificado da empresa e manda para a Sefaz. A nota autorizada fica guardada no documento
   (campo oculto "notasFiscais", com o XML), e dela saem a DANFE (PDF) e o XML. */
const CHAVE_FISCAL = "cerinstala-cadastro-fiscal";
const CHAVE_NFE_SERVIDOR = "cerinstala-nfe-servidor";
const CHAVE_NFE_SENHA = "cerinstala-nfe-senha";
// Sugestões para conferir com o contador
const PERFIS_FISCAIS_PADRAO = [
  { nome: "Cortina", grupo: "Cortinas", ncm: "63039200", cfop: "5102", cfopFora: "6102", csosn: "102" },
  { nome: "Persiana", grupo: "Persianas", ncm: "39253000", cfop: "5102", cfopFora: "6102", csosn: "102" },
  { nome: "Toldo", grupo: "Toldos", ncm: "63061200", cfop: "5102", cfopFora: "6102", csosn: "102" },
];
const GRUPOS_FISCAIS = ["Cortinas", "Persianas", "Toldos", "Outros (valor fixo)"];
const soDigitosNf = (t) => String(t || "").replace(/\D/g, "");
const escHtml = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function lerPerfisFiscais() {
  try {
    const l = JSON.parse(localStorage.getItem(CHAVE_FISCAL));
    if (Array.isArray(l) && l.length) return l;
  } catch (e) {}
  return PERFIS_FISCAIS_PADRAO.map((p) => ({ ...p }));
}
function perfilDoGrupo(perfis, grupo) {
  return perfis.findIndex((p) => p.grupo === grupo);
}

/* Cadastro fiscal */
const painelFiscal = document.querySelector("#painel-fiscal");
const fiscalLista = document.querySelector("#fiscal-lista");
const fiscalMsg = document.querySelector("#fiscal-msg");
function linhaPerfil(p) {
  const el = document.createElement("div");
  el.className = "fiscal__perfil";
  el.innerHTML = `
    <label>Perfil<input data-f="nome" value="${escHtml(p.nome)}" placeholder="Ex.: Cortina"></label>
    <label>NCM<input data-f="ncm" value="${escHtml(p.ncm)}" inputmode="numeric" maxlength="10" placeholder="8 números"></label>
    <label>CFOP no Ceará<input data-f="cfop" value="${escHtml(p.cfop)}" inputmode="numeric" maxlength="4"></label>
    <label>CFOP fora do CE<input data-f="cfopFora" value="${escHtml(p.cfopFora)}" inputmode="numeric" maxlength="4"></label>
    <label>CSOSN<input data-f="csosn" value="${escHtml(p.csosn || "102")}" inputmode="numeric" maxlength="3"></label>
    <label>Padrão para<select data-f="grupo"><option value="">Nenhum grupo</option>${GRUPOS_FISCAIS.map((g) => `<option${g === p.grupo ? " selected" : ""}>${g}</option>`).join("")}</select></label>
    <button type="button" class="btn btn--linha fiscal__remover" aria-label="Remover perfil">Remover</button>`;
  el.querySelector(".fiscal__remover").addEventListener("click", () => el.remove());
  return el;
}
document.querySelector("#abrir-fiscal").addEventListener("click", () => {
  fiscalLista.replaceChildren(...lerPerfisFiscais().map(linhaPerfil));
  fiscalMsg.hidden = true;
  painelFiscal.showModal();
});
document.querySelector("#fechar-fiscal").addEventListener("click", () => painelFiscal.close());
document.querySelector("#fiscal-novo").addEventListener("click", () => {
  fiscalLista.append(linhaPerfil({ nome: "", ncm: "", cfop: "5102", cfopFora: "6102", csosn: "102", grupo: "" }));
});
document.querySelector("#fiscal-salvar").addEventListener("click", () => {
  const perfis = [...fiscalLista.querySelectorAll(".fiscal__perfil")].map((el) => {
    const p = {};
    el.querySelectorAll("[data-f]").forEach((c) => { p[c.dataset.f] = c.value.trim(); });
    p.ncm = soDigitosNf(p.ncm); p.cfop = soDigitosNf(p.cfop); p.cfopFora = soDigitosNf(p.cfopFora); p.csosn = soDigitosNf(p.csosn);
    return p;
  }).filter((p) => p.nome || p.ncm);
  const erros = [];
  perfis.forEach((p) => {
    if (!p.nome) erros.push("Todo perfil precisa de nome.");
    if (p.ncm.length !== 8) erros.push(`${p.nome || "Perfil"}: o NCM tem 8 números.`);
    if (!/^5\d{3}$/.test(p.cfop)) erros.push(`${p.nome || "Perfil"}: o CFOP no Ceará começa com 5.`);
    if (p.cfopFora && !/^6\d{3}$/.test(p.cfopFora)) erros.push(`${p.nome || "Perfil"}: o CFOP fora do Ceará começa com 6.`);
  });
  const grupos = perfis.map((p) => p.grupo).filter(Boolean);
  if (new Set(grupos).size !== grupos.length) erros.push("Cada grupo pode ser padrão de um perfil só.");
  if (!perfis.length) erros.push("Deixe pelo menos um perfil.");
  if (erros.length) { fiscalMsg.textContent = [...new Set(erros)].join(" "); fiscalMsg.style.color = ""; fiscalMsg.hidden = false; return; }
  try { localStorage.setItem(CHAVE_FISCAL, JSON.stringify(perfis)); } catch (e) {}
  fiscalMsg.textContent = "Cadastro fiscal salvo neste aparelho.";
  fiscalMsg.style.color = "#1f6b33";
  fiscalMsg.hidden = false;
});

/* Prévia */
const painelNota = document.querySelector("#painel-nota");
const nfMsg = document.querySelector("#nf-msg");
const nfItens = document.querySelector("#nf-itens");
const nf = (id) => document.querySelector(`#nf-${id}`);
function msgNota(texto, ok) {
  nfMsg.textContent = texto;
  nfMsg.style.color = ok ? "#1f6b33" : "";
  nfMsg.hidden = !texto;
}
// "Rua 906, 35 - Conjunto Ceará II" -> rua, número e complemento (como o servidor da nota faz)
function separarEnderecoNota(endereco) {
  const e = String(endereco || "").trim();
  const i = e.indexOf(",");
  if (i > 0) {
    const resto = e.slice(i + 1).trim();
    const m = resto.match(/^(?:n[º°o.]?\s*)?(\d+[a-zA-Z]?|s\/?n)\b\s*[,-]?\s*(.*)$/i);
    if (m) return { rua: e.slice(0, i).trim(), numero: m[1].toUpperCase(), compl: m[2].trim() };
    return { rua: e.slice(0, i).trim(), numero: "", compl: resto };
  }
  const m = e.match(/^(.*?)\s+n[º°o.]\s*(\d+[a-zA-Z]?)\s*(.*)$/i);
  if (m) return { rua: m[1].trim(), numero: m[2], compl: m[3].trim() };
  return { rua: e, numero: "", compl: "" };
}
function descricaoNota({ dados, r }) {
  const m = MODELOS[dados.modelo];
  const titulo = m.fixo && dados.descricao ? dados.descricao : m.nome;
  const bando = bandoDe(m, dados);
  return [titulo, textoTecido(m, dados), m.guia && dados.guia && "com guia", bando && `com ${bando.texto}`, !m.fixo && dados.descricao, r.medida]
    .filter(Boolean).join(" - ").slice(0, 120);
}
function opcoesPerfil(perfis, escolhido) {
  return perfis.map((p, i) => `<option value="${i}"${i === escolhido ? " selected" : ""}>${escHtml(p.nome)}</option>`).join("") +
    `<option value="-1"${escolhido < 0 ? " selected" : ""}>Outro (digitar)</option>`;
}
function abrirNota() {
  const t = totais();
  const itens = t.itens.filter((i) => MODELOS[i.dados.modelo] && i.totalAjustado > 0);
  if (!itens.length) return aviso("Coloque pelo menos um item com valor antes de emitir a nota.", "");
  const perfis = lerPerfisFiscais();
  const end = separarEnderecoNota(form.endereco.value);
  nf("nome").value = form.cliente.value.trim();
  nf("doc").value = form.documento.value.trim();
  nf("rua").value = end.rua;
  nf("numero").value = end.numero;
  nf("compl").value = end.compl;
  nf("bairro").value = form.bairro.value.trim();
  nf("cidade").value = form.cidade.value.trim() || "Fortaleza";
  nf("cep").value = form.cep.value.trim();
  if (PAGAMENTOS_NOTA.includes(form.reciboForma.value)) nf("pagamento").value = form.reciboForma.value;
  nfItens.replaceChildren(...itens.map((i) => {
    const m = MODELOS[i.dados.modelo];
    const idx = perfilDoGrupo(perfis, m.grupo);
    const p = perfis[idx] || {};
    const el = document.createElement("div");
    el.className = "nota__item";
    el.innerHTML = `
      <label class="nota__desc">Descrição<input data-n="descricao" value="${escHtml(descricaoNota(i))}" maxlength="120"></label>
      <p class="nota__qv"><span>${i.r.qtd || 1} un.</span><strong>${reais.format(i.totalAjustado)}</strong></p>
      <label>Perfil<select data-n="perfil">${opcoesPerfil(perfis, idx)}</select></label>
      <label>NCM<input data-n="ncm" value="${escHtml(p.ncm || "")}" inputmode="numeric" maxlength="10"></label>
      <label>CFOP<input data-n="cfop" value="${escHtml(p.cfop || "")}" inputmode="numeric" maxlength="4"></label>`;
    el.dataset.qtd = String(i.r.qtd || 1);
    el.dataset.valor = String(Math.round(i.totalAjustado * 100) / 100);
    el.dataset.csosn = p.csosn || "102";
    el.querySelector('[data-n="perfil"]').addEventListener("change", (ev) => {
      const q = perfis[Number(ev.target.value)];
      if (!q) return el.querySelector('[data-n="ncm"]').focus();
      el.querySelector('[data-n="ncm"]').value = q.ncm;
      el.querySelector('[data-n="cfop"]').value = q.cfop;
      el.dataset.csosn = q.csosn || "102";
    });
    return el;
  }));
  const produtos = itens.reduce((s, i) => s + i.totalAjustado, 0);
  nf("produtos").textContent = reais.format(produtos);
  nf("ajustes").textContent = `+ ${reais.format(t.frete)} / - ${reais.format(t.desconto)}`;
  nf("total").textContent = reais.format(Math.max(0, produtos + t.frete - t.desconto));
  painelNota.dataset.frete = String(t.frete);
  painelNota.dataset.desconto = String(t.desconto);
  try {
    nf("servidor").value = localStorage.getItem(CHAVE_NFE_SERVIDOR) || "";
    nf("senha").value = localStorage.getItem(CHAVE_NFE_SENHA) || "";
  } catch (e) {}
  document.querySelector(".nota__config").hidden = !!window.demoNfe;
  document.querySelector(".nota__config").open = !nf("servidor").value || !nf("senha").value;
  msgNota("");
  nf("enviar").disabled = false;
  painelNota.showModal();
}
const PAGAMENTOS_NOTA = ["Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito", "Transferência", "Boleto"];
document.querySelector("#abrir-nota").addEventListener("click", abrirNota);
document.querySelector("#fechar-nota").addEventListener("click", () => painelNota.close());

function servidorNota() {
  const url = nf("servidor").value.trim().replace(/\/+$/, "");
  const senha = nf("senha").value;
  try { localStorage.setItem(CHAVE_NFE_SERVIDOR, url); localStorage.setItem(CHAVE_NFE_SENHA, senha); } catch (e) {}
  return { url, senha };
}
async function chamarServidorNota(metodo, rota, corpo) {
  // Demonstração: a nota é montada aqui mesmo (js/demo-nfe.js) e volta "autorizada" como teste
  if (window.demoNfe) {
    if (rota === "/config") return { ambiente: 2, serie: 1, ie: true, certificado: true, conexao: true, numeracao: true };
    if (rota === "/status") return { cStat: "107", motivo: "Servico em Operacao (demonstração)", ambiente: 2 };
    if (rota === "/emitir") return window.demoNfe.emitir(corpo);
  }
  const { url, senha } = servidorNota();
  if (!/^(https:\/\/|http:\/\/localhost[:/])/.test(url)) throw new Error("Escreva o endereço do servidor da nota (começa com https://).");
  const r = await fetch(url + rota, {
    method: metodo,
    headers: { "Content-Type": "application/json", "X-Senha-Nfe": senha },
    body: corpo ? JSON.stringify(corpo) : undefined,
  }).catch(() => { throw new Error("Sem conexão com o servidor da nota."); });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.erro || `O servidor da nota respondeu ${r.status}.`);
  return dados;
}
nf("testar").addEventListener("click", async (e) => {
  const botao = e.currentTarget;
  botao.disabled = true;
  try {
    const c = await chamarServidorNota("GET", "/config");
    const falta = [!c.certificado && "certificado", !c.conexao && "conexão com a Sefaz (mTLS)", !c.ie && "inscrição estadual", !c.numeracao && "numeração (KV)"].filter(Boolean);
    if (falta.length) msgNota(`Servidor respondeu, mas falta configurar: ${falta.join(", ")}.`);
    else {
      const s = await chamarServidorNota("GET", "/status");
      msgNota(`Sefaz (${s.ambiente === 1 ? "produção" : "teste"}): ${s.cStat} - ${s.motivo}`, s.cStat === "107");
    }
  } catch (err) { msgNota(err.message); }
  botao.disabled = false;
});

function pedidoDaNota() {
  return {
    numeroPedido: form.numero.value.trim() ? `${form.tipo.value} ${form.numero.value.trim()}` : "",
    pagamento: nf("pagamento").value,
    frete: Number(painelNota.dataset.frete) || 0,
    desconto: Number(painelNota.dataset.desconto) || 0,
    cliente: {
      nome: nf("nome").value.trim(), documento: nf("doc").value, email: nf("email").value.trim(),
      endereco: nf("rua").value.trim(), numero: nf("numero").value.trim() || "S/N", complemento: nf("compl").value.trim(),
      bairro: nf("bairro").value.trim(), cidade: nf("cidade").value.trim(), cep: nf("cep").value,
      telefone: form.telefone.value, ie: nf("ie").value,
    },
    itens: [...nfItens.querySelectorAll(".nota__item")].map((el, i) => ({
      codigo: String(i + 1),
      descricao: el.querySelector('[data-n="descricao"]').value.trim(),
      qtd: Number(el.dataset.qtd) || 1,
      valor: Number(el.dataset.valor) || 0,
      ncm: el.querySelector('[data-n="ncm"]').value,
      cfop: el.querySelector('[data-n="cfop"]').value,
      csosn: el.dataset.csosn,
    })),
  };
}
nf("enviar").addEventListener("click", async (e) => {
  const botao = e.currentTarget;
  const pedido = pedidoDaNota();
  const erros = [];
  const doc = soDigitosNf(pedido.cliente.documento);
  if (doc.length !== 11 && doc.length !== 14) erros.push("CPF (11 números) ou CNPJ (14) do cliente.");
  if (!pedido.cliente.nome) erros.push("Nome do cliente.");
  if (!pedido.cliente.endereco || !pedido.cliente.bairro) erros.push("Rua e bairro do cliente.");
  if (soDigitosNf(pedido.cliente.cep).length !== 8) erros.push("CEP do cliente.");
  pedido.itens.forEach((i, n) => {
    if (soDigitosNf(i.ncm).length !== 8) erros.push(`NCM do item ${n + 1}.`);
    if (!/^5\d{3}$/.test(soDigitosNf(i.cfop))) erros.push(`CFOP do item ${n + 1} (venda no Ceará começa com 5).`);
  });
  if (erros.length) return msgNota(`Confira: ${erros.join(" ")}`);
  botao.disabled = true;
  msgNota("Enviando para a Sefaz...", true);
  try {
    // Rua, número e complemento já vão separados (o servidor só separa quando o número vem vazio)
    const r = await chamarServidorNota("POST", "/emitir", pedido);
    if (!r.autorizada) {
      botao.disabled = false;
      return msgNota(`A Sefaz não autorizou (${r.cStat}): ${r.motivo}`);
    }
    const notas = lerNotas();
    notas.push({ chave: r.chave, numero: r.numero, serie: r.serie, data: r.data, valor: r.valor, protocolo: r.protocolo, ambiente: r.ambiente, xml: r.xml });
    form.notasFiscais.value = JSON.stringify(notas);
    desenharNotas();
    await salvarNoServidor({ silencioso: true });
    msgNota(`Nota nº ${r.numero} autorizada (protocolo ${r.protocolo}). A DANFE e o XML estão no documento.`, true);
  } catch (err) {
    botao.disabled = false;
    msgNota(err.message);
  }
});

/* Notas guardadas no documento */
function lerNotas() {
  try { const l = JSON.parse(form.notasFiscais.value || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; }
}
function baixarArquivo(conteudo, nome, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function desenharNotas() {
  const lista = document.querySelector("#nota-lista");
  if (!lista || !form.notasFiscais) return;
  const notas = lerNotas();
  lista.replaceChildren(...notas.map((n) => {
    const li = document.createElement("li");
    li.innerHTML = `<span><strong>NF-e nº ${escHtml(n.numero)}</strong> série ${escHtml(n.serie)} - ${escHtml(dataBR(String(n.data).slice(0, 10)))} - ${reais.format(Number(n.valor) || 0)}${n.ambiente === 2 ? ' <em class="nota__selo">TESTE</em>' : ""}</span>`;
    const danfe = document.createElement("button");
    danfe.type = "button"; danfe.className = "btn btn--linha"; danfe.textContent = "Baixar DANFE";
    danfe.addEventListener("click", () => gerarDanfe(n.xml).catch((e) => aviso(`Não foi possível gerar a DANFE: ${e.message}`, "")));
    const xml = document.createElement("button");
    xml.type = "button"; xml.className = "btn btn--linha"; xml.textContent = "Baixar XML";
    xml.addEventListener("click", () => baixarArquivo(n.xml, `${n.chave}-nfe.xml`, "application/xml"));
    li.append(danfe, xml);
    return li;
  }));
}

/* ---------- DANFE (PDF) a partir do XML autorizado ---------- */
// Código de barras Code 128 (conjunto C: dois dígitos por barra), como a DANFE pede para a chave
const CODE128 = ("212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 " +
  "123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 " +
  "131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 " +
  "213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 " +
  "112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 " +
  "421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112").split(" ");
function barrasCode128C(digitos) {
  const valores = [105];
  for (let i = 0; i < digitos.length; i += 2) valores.push(Number(digitos.slice(i, i + 2)));
  const soma = valores.reduce((s, v, i) => s + v * (i || 1), 0);
  valores.push(soma % 103, 106);
  return valores.map((v) => CODE128[v]).join("");
}
function desenharCodigoBarras(doc, digitos, x, y, largura, altura) {
  const padrao = barrasCode128C(digitos);
  const modulos = [...padrao].reduce((s, c) => s + Number(c), 0);
  const m = largura / modulos;
  let cx = x;
  [...padrao].forEach((c, i) => {
    const w = Number(c) * m;
    if (i % 2 === 0) doc.rect(cx, y, w, altura, "F");
    cx += w;
  });
}

async function gerarDanfe(xmlTexto) {
  const x = new DOMParser().parseFromString(xmlTexto, "application/xml");
  const pega = (pai, nome) => { const el = (pai || x).getElementsByTagName(nome)[0]; return el ? el.textContent : ""; };
  const no = (nome, pai) => (pai || x).getElementsByTagName(nome)[0] || null;
  const ide = no("ide"), emit = no("emit"), dest = no("dest"), tot = no("ICMSTot"), prot = no("infProt");
  if (!ide || !emit) throw new Error("XML da nota incompleto.");
  const chave = pega(prot, "chNFe") || (no("infNFe").getAttribute("Id") || "").replace("NFe", "");
  const teste = pega(ide, "tpAmb") === "2";
  const num = (v) => numero.format(Number(v) || 0);
  const fmtDoc = (d) => d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  const fmtCep = (c) => c.replace(/^(\d{5})(\d{3})$/, "$1-$2");
  const dataHora = (dh) => dh ? `${dataBR(dh.slice(0, 10))} ${dh.slice(11, 19)}` : "";
  const nNF = pega(ide, "nNF").padStart(9, "0").replace(/^(\d{3})(\d{3})(\d{3})$/, "$1.$2.$3");
  const serie = pega(ide, "serie").padStart(3, "0");
  const chaveFmt = chave.replace(/(\d{4})(?=\d)/g, "$1 ");
  const endE = no("enderEmit", emit), endD = dest ? no("enderDest", dest) : null;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const M = 7, W = 210 - 2 * M;
  doc.setLineWidth(0.2);
  doc.setDrawColor(0); doc.setTextColor(0);
  // Caixa com rótulo pequeno em cima e valor embaixo
  const caixa = (cx, cy, w, h, rotulo, valor, { alinhar = "left", tam = 8, negrito = false } = {}) => {
    doc.rect(cx, cy, w, h);
    doc.setFont("helvetica", "normal"); doc.setFontSize(5.2);
    doc.text(txt(rotulo).toUpperCase(), cx + 1, cy + 2.2);
    doc.setFont("helvetica", negrito ? "bold" : "normal"); doc.setFontSize(tam);
    const tx = alinhar === "right" ? cx + w - 1 : alinhar === "center" ? cx + w / 2 : cx + 1;
    doc.text(doc.splitTextToSize(txt(valor), w - 2)[0] || "", tx, cy + h - 1.4, { align: alinhar });
  };
  const titulo = (ty, t) => { doc.setFont("helvetica", "bold"); doc.setFontSize(6.5); doc.text(t, M, ty - 0.8); };

  // Canhoto
  let y = M;
  doc.rect(M, y, W - 40, 9);
  doc.setFont("helvetica", "normal"); doc.setFontSize(5.5);
  doc.text(doc.splitTextToSize(txt(`RECEBEMOS DE ${pega(emit, "xNome")} OS PRODUTOS CONSTANTES DA NOTA FISCAL ELETRÔNICA INDICADA AO LADO. EMISSÃO: ${dataBR(pega(ide, "dhEmi").slice(0, 10))} - DESTINATÁRIO: ${dest ? pega(dest, "xNome") : ""} - VALOR TOTAL: R$ ${num(pega(tot, "vNF"))}`), W - 44), M + 1, y + 2.5);
  caixa(M, y + 9, 40, 8, "Data de recebimento", "");
  caixa(M + 40, y + 9, W - 80, 8, "Identificação e assinatura do recebedor", "");
  doc.rect(M + W - 40, y, 40, 17);
  doc.setFont("helvetica", "bold"); doc.setFontSize(10);
  doc.text("NF-e", M + W - 20, y + 5, { align: "center" });
  doc.setFontSize(8);
  doc.text(`Nº ${nNF}`, M + W - 20, y + 10, { align: "center" });
  doc.text(`SÉRIE ${serie}`, M + W - 20, y + 14.5, { align: "center" });
  doc.setLineDashPattern([1, 1], 0); doc.line(M, y + 19.5, M + W, y + 19.5); doc.setLineDashPattern([], 0);

  // Cabeçalho: emitente (com a logo), DANFE e chave
  y += 22;
  const hCab = 33;
  doc.rect(M, y, 84, hCab);
  let xt = M + 2;
  try {
    const logo = await imagemParaDataURL(EMPRESA.logo, 480, "image/png");
    const lh = 16, lw = Math.min(30, lh * logo.w / logo.h);
    doc.addImage(logo.data, "PNG", M + 2, y + 3, lw, lw * logo.h / logo.w);
    xt = M + 4 + lw;
  } catch (e) {}
  doc.setFont("helvetica", "bold"); doc.setFontSize(8.5);
  const larguraTxt = M + 84 - xt - 1;
  doc.text(doc.splitTextToSize(txt(pega(emit, "xNome")), larguraTxt), xt, y + 6);
  doc.setFont("helvetica", "normal"); doc.setFontSize(6.5);
  doc.text(doc.splitTextToSize(txt([
    `${pega(endE, "xLgr")}, ${pega(endE, "nro")}`, `${pega(endE, "xBairro")} - ${fmtCep(pega(endE, "CEP"))}`,
    `${pega(endE, "xMun")} - ${pega(endE, "UF")}`, pega(endE, "fone") && `Fone: ${pega(endE, "fone")}`,
  ].filter(Boolean).join("\n")), larguraTxt), xt, y + 13);

  const xd = M + 84;
  doc.rect(xd, y, 34, hCab);
  doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text("DANFE", xd + 17, y + 5, { align: "center" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(5.5);
  doc.text(["Documento Auxiliar da", "Nota Fiscal Eletrônica"], xd + 17, y + 8.5, { align: "center" });
  doc.setFontSize(6.5);
  doc.text(["0 - ENTRADA", "1 - SAÍDA"], xd + 3, y + 15);
  doc.rect(xd + 24, y + 12.5, 6, 6);
  doc.setFont("helvetica", "bold"); doc.setFontSize(10);
  doc.text(pega(ide, "tpNF"), xd + 27, y + 17, { align: "center" });
  doc.setFontSize(8);
  doc.text([`Nº ${nNF}`, `SÉRIE ${serie}`, "FOLHA 1/1"], xd + 17, y + 23, { align: "center" });

  const xc = xd + 34, wc = M + W - xc;
  doc.rect(xc, y, wc, hCab);
  doc.setFillColor(0, 0, 0);
  desenharCodigoBarras(doc, chave, xc + 3, y + 2, wc - 6, 11);
  caixa(xc, y + 14.5, wc, 7, "Chave de acesso", chaveFmt, { alinhar: "center", tam: 7.5, negrito: true });
  doc.setFont("helvetica", "normal"); doc.setFontSize(6.5);
  doc.text(["Consulta de autenticidade no portal nacional da NF-e", "www.nfe.fazenda.gov.br/portal ou no site da Sefaz autorizadora"], xc + wc / 2, y + 25, { align: "center" });

  y += hCab;
  caixa(M, y, 108, 7, "Natureza da operação", pega(ide, "natOp"));
  caixa(M + 108, y, W - 108, 7, "Protocolo de autorização de uso", prot ? `${pega(prot, "nProt")} - ${dataHora(pega(prot, "dhRecbto"))}` : "", { alinhar: "center" });
  y += 7;
  caixa(M, y, 70, 7, "Inscrição estadual", pega(emit, "IE"));
  caixa(M + 70, y, 66, 7, "Inscrição estadual do subst. tributário", pega(emit, "IEST"));
  caixa(M + 136, y, W - 136, 7, "CNPJ", fmtDoc(pega(emit, "CNPJ")));

  // Destinatário
  y += 11; titulo(y, "DESTINATÁRIO / REMETENTE");
  const docDest = dest ? (pega(dest, "CNPJ") || pega(dest, "CPF")) : "";
  caixa(M, y, 120, 7, "Nome / Razão social", dest ? pega(dest, "xNome") : "");
  caixa(M + 120, y, 46, 7, "CNPJ / CPF", fmtDoc(docDest));
  caixa(M + 166, y, W - 166, 7, "Data da emissão", dataBR(pega(ide, "dhEmi").slice(0, 10)));
  y += 7;
  caixa(M, y, 100, 7, "Endereço", endD ? [`${pega(endD, "xLgr")}, ${pega(endD, "nro")}`, pega(endD, "xCpl")].filter(Boolean).join(" - ") : "");
  caixa(M + 100, y, 42, 7, "Bairro / Distrito", pega(endD, "xBairro"));
  caixa(M + 142, y, 24, 7, "CEP", fmtCep(pega(endD, "CEP")));
  caixa(M + 166, y, W - 166, 7, "Data da saída", dataBR((pega(ide, "dhSaiEnt") || "").slice(0, 10)));
  y += 7;
  caixa(M, y, 76, 7, "Município", pega(endD, "xMun"));
  caixa(M + 76, y, 36, 7, "Fone / Fax", pega(endD, "fone"));
  caixa(M + 112, y, 12, 7, "UF", pega(endD, "UF"));
  caixa(M + 124, y, 42, 7, "Inscrição estadual", dest ? pega(dest, "IE") : "");
  caixa(M + 166, y, W - 166, 7, "Hora da saída", (pega(ide, "dhSaiEnt") || "").slice(11, 19));

  // Pagamento
  y += 11; titulo(y, "PAGAMENTO");
  const nomesPag = { "01": "Dinheiro", "03": "Cartão de crédito", "04": "Cartão de débito", "15": "Boleto", "17": "Pix", "18": "Transferência", "99": "Outros" };
  const pags = [...x.getElementsByTagName("detPag")];
  pags.slice(0, 4).forEach((p, i) => caixa(M + i * (W / 4), y, W / 4, 7, nomesPag[pega(p, "tPag")] || pega(p, "xPag") || "Pagamento", `R$ ${num(pega(p, "vPag"))}`));
  if (!pags.length) caixa(M, y, W, 7, "Pagamento", "-");

  // Cálculo do imposto
  y += 11; titulo(y, "CÁLCULO DO IMPOSTO");
  const wi = W / 6;
  [["Base de cálculo do ICMS", "vBC"], ["Valor do ICMS", "vICMS"], ["Base de cálc. ICMS S.T.", "vBCST"], ["Valor do ICMS subst.", "vST"], ["Valor total do IPI", "vIPI"], ["Valor total dos produtos", "vProd"]]
    .forEach(([r, k], i) => caixa(M + i * wi, y, wi, 7, r, num(pega(tot, k)), { alinhar: "right" }));
  y += 7;
  [["Valor do frete", "vFrete"], ["Valor do seguro", "vSeg"], ["Desconto", "vDesc"], ["Outras despesas", "vOutro"], ["Valor aprox. tributos", "vTotTrib"], ["Valor total da nota", "vNF"]]
    .forEach(([r, k], i) => caixa(M + i * wi, y, wi, 7, r, num(pega(tot, k)), { alinhar: "right", negrito: k === "vNF" }));

  // Transportador
  y += 11; titulo(y, "TRANSPORTADOR / VOLUMES TRANSPORTADOS");
  const modFrete = { 0: "0 - Por conta do emitente", 1: "1 - Por conta do destinatário", 2: "2 - Por conta de terceiros", 9: "9 - Sem frete" }[pega(no("transp"), "modFrete")] || "";
  caixa(M, y, 90, 7, "Razão social", pega(no("transporta"), "xNome"));
  caixa(M + 90, y, 50, 7, "Frete", modFrete);
  caixa(M + 140, y, W - 140, 7, "CNPJ / CPF", "");

  // Produtos
  y += 11; titulo(y, "DADOS DOS PRODUTOS / SERVIÇOS");
  const linhas = [...x.getElementsByTagName("det")].map((d) => {
    const p = no("prod", d), icms = no("ICMS", d);
    const cst = icms ? (pega(icms, "CSOSN") || (pega(icms, "orig") + pega(icms, "CST"))) : "";
    return [pega(p, "cProd"), txt(pega(p, "xProd")), pega(p, "NCM"), cst, pega(p, "CFOP"), pega(p, "uCom"),
      num(pega(p, "qCom")), num(pega(p, "vUnCom")), num(pega(p, "vProd")), num(pega(icms, "vBC")), num(pega(icms, "vICMS")), num(pega(no("IPI", d), "vIPI")), num(pega(icms, "pICMS")), num(pega(no("IPI", d), "pIPI"))];
  });
  doc.autoTable({
    startY: y,
    margin: { left: M, right: M },
    head: [["CÓDIGO", "DESCRIÇÃO DO PRODUTO / SERVIÇO", "NCM/SH", "CSOSN", "CFOP", "UN", "QUANT.", "VALOR UNIT.", "VALOR TOTAL", "B.CÁLC. ICMS", "VALOR ICMS", "VALOR IPI", "ALÍQ. ICMS", "ALÍQ. IPI"]],
    body: linhas,
    theme: "grid",
    styles: { fontSize: 6, cellPadding: 0.8, lineColor: 0, lineWidth: 0.15, textColor: 0, valign: "middle" },
    headStyles: { fillColor: [255, 255, 255], textColor: 0, fontSize: 5, fontStyle: "bold", halign: "center" },
    columnStyles: { 0: { cellWidth: 11 }, 1: { cellWidth: "auto" }, 2: { cellWidth: 13 }, 3: { cellWidth: 9, halign: "center" }, 4: { cellWidth: 9, halign: "center" }, 5: { cellWidth: 7, halign: "center" },
      6: { cellWidth: 11, halign: "right" }, 7: { cellWidth: 13, halign: "right" }, 8: { cellWidth: 14, halign: "right" }, 9: { cellWidth: 12, halign: "right" }, 10: { cellWidth: 11, halign: "right" }, 11: { cellWidth: 10, halign: "right" }, 12: { cellWidth: 9, halign: "right" }, 13: { cellWidth: 9, halign: "right" } },
  });

  // Dados adicionais
  y = Math.max(doc.lastAutoTable.finalY + 6, 240);
  if (y > 262) { doc.addPage(); y = M + 4; }
  titulo(y, "DADOS ADICIONAIS");
  const hAd = 297 - M - y;
  doc.rect(M, y, 130, hAd); doc.rect(M + 130, y, W - 130, hAd);
  doc.setFont("helvetica", "normal"); doc.setFontSize(5.2);
  doc.text("INFORMAÇÕES COMPLEMENTARES", M + 1, y + 2.2);
  doc.text("RESERVADO AO FISCO", M + 131, y + 2.2);
  doc.setFontSize(6.5);
  doc.text(doc.splitTextToSize(txt(pega(no("infAdic"), "infCpl")), 127), M + 1, y + 5.5);

  // Nota de teste: aviso no espaço livre entre os produtos e os dados adicionais (ou no rodapé dos dados adicionais)
  if (teste) {
    const livre = y - 4 - (doc.lastAutoTable.finalY + 2);
    const ya = livre > 24 ? doc.lastAutoTable.finalY + 2 + livre / 2 : 297 - M - 6;
    doc.setFont("helvetica", "bold");
    if (livre > 24) { doc.setTextColor(240, 190, 190); doc.setFontSize(40); doc.text("SEM VALOR FISCAL", 105, ya, { align: "center" }); }
    doc.setTextColor(200, 40, 40); doc.setFontSize(9);
    doc.text(txt("EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO (TESTE) - SEM VALOR FISCAL"), 105, ya + (livre > 24 ? 8 : 0), { align: "center" });
    doc.setTextColor(0);
  }
  doc.save(`DANFE-${pega(ide, "nNF")}-${chave}.pdf`);
}

// Login: sem acesso guardado neste aparelho, a tela de login fica aberta até entrar
(async () => {
  if (!lerAcesso()) return formLogin.usuario.focus();
  const r = await api("GET", "/eu").catch(() => null);
  if (r && r.ok) return liberar(r);
  apagarAcesso();
  mostrarErroLogin("Entre novamente.");
  formLogin.usuario.focus();
})();
