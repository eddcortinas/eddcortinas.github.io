/* =========================================================
   EDD Cortinas — scripts
   ========================================================= */

/* ---------- CONFIGURAÇÃO: edite aqui ----------
   WHATSAPP: só números, com 55 (Brasil) + DDD + número.
   Exemplo: (85) 9 1234-5678  ->  "5585912345678"
   INSTAGRAM: só o nome do perfil, sem o @. */
const CONFIG = {
  WHATSAPP: "5585987334369",
  INSTAGRAM: "eddcortinas",
};

const whatsappUrl = (mensagem) =>
  `https://wa.me/${CONFIG.WHATSAPP}` + (mensagem ? `?text=${encodeURIComponent(mensagem)}` : "");

/* ---------- Links de WhatsApp e Instagram ---------- */
document.querySelectorAll("[data-whatsapp]").forEach((link) => {
  link.href = whatsappUrl(link.dataset.msg);
});
document.querySelectorAll("[data-instagram]").forEach((link) => {
  link.href = `https://www.instagram.com/${CONFIG.INSTAGRAM}/`;
});

/* ---------- Fotos ausentes viram espaço reservado cinza ---------- */
document.querySelectorAll(".media img").forEach((img) => {
  const marcar = () => img.closest(".media").classList.add("is-placeholder");
  if (img.complete && img.naturalWidth === 0) marcar();
  img.addEventListener("error", marcar);
});

/* ---------- Menu mobile ---------- */
const header = document.querySelector(".header");
const nav = document.querySelector("#menu");
const hamburger = document.querySelector(".hamburger");

function toggleMenu(abrir) {
  nav.classList.toggle("is-open", abrir);
  hamburger.setAttribute("aria-expanded", String(abrir));
  hamburger.setAttribute("aria-label", abrir ? "Fechar menu" : "Abrir menu");
  document.body.classList.toggle("menu-aberto", abrir);
}

hamburger.addEventListener("click", () => toggleMenu(!nav.classList.contains("is-open")));
nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => toggleMenu(false)));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav.classList.contains("is-open")) {
    toggleMenu(false);
    hamburger.focus();
  }
});
window.matchMedia("(min-width: 861px)").addEventListener("change", (e) => {
  if (e.matches) toggleMenu(false);
});

/* ---------- Sombra no cabeçalho ao rolar ---------- */
const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

/* ---------- Destaca o item do menu da seção visível ---------- */
const navLinks = document.querySelectorAll(".nav__link");
const secoes = [...navLinks].map((link) => document.querySelector(link.getAttribute("href")));

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((link) =>
          link.classList.toggle("is-active", link.getAttribute("href") === `#${entry.target.id}`)
        );
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  secoes.forEach((secao) => secao && observer.observe(secao));

  /* Animação suave de entrada */
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
          // Depois da animação, tira as classes para não bloquear o efeito de passar o mouse
          setTimeout(() => entry.target.classList.remove("reveal", "is-visible"), 700);
        }
      });
    },
    { threshold: 0.12 }
  );
  document
    .querySelectorAll(".section__head, .product, .step, .gallery__item, .testimonial, .contact__info, .form")
    .forEach((el) => {
      el.classList.add("reveal");
      revealObserver.observe(el);
    });
}

/* ---------- Máscara simples para o campo de WhatsApp ---------- */
const campoWhats = document.querySelector("#whatsapp");
campoWhats.addEventListener("input", () => {
  const d = campoWhats.value.replace(/\D/g, "").slice(0, 11);
  let v = d;
  if (d.length > 2) v = `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length > 3 && d.length === 11) v = `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7)}`;
  else if (d.length > 6) v = `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  campoWhats.value = v;
});

/* ---------- Formulário -> abre o WhatsApp com a mensagem pronta ---------- */
const form = document.querySelector("#form-orcamento");
const erro = form.querySelector(".form__error");

form.addEventListener("submit", (e) => {
  e.preventDefault();

  const nome = form.nome.value.trim();
  const whats = form.whatsapp.value.trim();
  const produto = form.produto.value;
  const mensagem = form.mensagem.value.trim();

  const faltando = [];
  form.querySelectorAll(".field").forEach((f) => f.classList.remove("is-invalid"));
  if (!nome) faltando.push(form.nome);
  if (whats.replace(/\D/g, "").length < 10) faltando.push(form.whatsapp);
  if (!produto) faltando.push(form.produto);

  if (faltando.length) {
    faltando.forEach((campo) => campo.closest(".field").classList.add("is-invalid"));
    erro.textContent = "Preencha nome, WhatsApp (com DDD) e tipo de produto.";
    erro.hidden = false;
    faltando[0].focus();
    return;
  }
  erro.hidden = true;

  const texto = [
    "Olá, EDD Cortinas! Vim pelo site e gostaria de um orçamento.",
    "",
    `*Nome:* ${nome}`,
    `*WhatsApp:* ${whats}`,
    `*Produto:* ${produto}`,
    mensagem ? `*Mensagem:* ${mensagem}` : null,
  ]
    .filter((linha) => linha !== null)
    .join("\n");

  window.open(whatsappUrl(texto), "_blank", "noopener");
});

/* ---------- Simulador de orçamento (com lista de várias cortinas) ---------- */
const sim = document.querySelector("#form-simulador");
const simErro = sim.querySelector(".form__error");
const simArea = document.querySelector("#sim-area");
const simAreaRotulo = document.querySelector("#sim-area-rotulo");
const simCalculo = document.querySelector("#sim-calculo");
const simValor = document.querySelector("#sim-valor");
const simLista = document.querySelector("#sim-lista");
const simItens = document.querySelector("#sim-itens");
const simTotal = document.querySelector("#sim-total");
const campoGuia = document.querySelector("#sim-guia-campo");
const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const numero = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CHAVE_LISTA = "edd-lista-orcamento";
const simCondicoes = document.querySelector("#sim-condicoes");
const simTotalCondicoes = document.querySelector("#sim-total-condicoes");

/* Condições comerciais (mostradas na estimativa e na mensagem)
   À vista: o valor total. Cartão: em até 6x, com acréscimo de 10% sobre o à vista
   (ex.: R$ 1.000 à vista -> R$ 1.100 em 6x de R$ 183,33).
   Prazo: dias úteis de produção do modelo (data-prazo) + dias de instalação. */
const PAGAMENTO = { acrescimoCartao: 10, parcelas: 6 };
const DIAS_INSTALACAO = 2;
const textoPagamento = (valor) => {
  const cartao = Math.round(valor * (1 + PAGAMENTO.acrescimoCartao / 100) * 100) / 100;
  return `À vista: <strong>${reais.format(valor)}</strong> ou ` +
    `<strong>${reais.format(cartao)}</strong> em até ${PAGAMENTO.parcelas}x de <strong>${reais.format(cartao / PAGAMENTO.parcelas)}</strong> no cartão.`;
};
const textoPrazo = (dias) => `Prazo: até ${dias + DIAS_INSTALACAO} dias úteis após a medição (produção + instalação).`;
const semTags = (html) => html.replace(/<[^>]+>/g, "");

// A lista fica guardada só no navegador do cliente, para não se perder se ele recarregar a página
let lista = [];
try { lista = JSON.parse(localStorage.getItem(CHAVE_LISTA)) || []; } catch (e) { lista = []; }
const salvarLista = () => { try { localStorage.setItem(CHAVE_LISTA, JSON.stringify(lista)); } catch (e) {} };

// Aceita "2,50", "2.5" (metros), "250" (centímetros) ou "2500" (milímetros) e devolve metros
function lerMedida(texto) {
  const n = parseFloat(String(texto).replace(/\s/g, "").replace(",", "."));
  if (!n || n <= 0) return 0;
  if (n >= 1000) return n / 1000;
  return n > 20 ? n / 100 : n;
}

/* Cortinas de tecido: cobradas por metro de tecido.
   Usam sempre 3x a largura (franzido). Até a altura do rolo conta só a largura;
   acima disso o tecido é invertido e conta a altura de cada pano.
   A altura do rolo vem de data-alturamax no <option> (tecido: 2,80 m; tecido com blackout: 2,70 m). */
const AREA_MINIMA = 1.5; // por peça: 1,5 m² (ou 1,5 m de tecido nas cortinas de tecido)
const TECIDO_FRANZIDO = 3;
const TECIDO_LARGURA_ROLO = 2.8;

function calcularTecido(largura, altura, alturaRolo = TECIDO_LARGURA_ROLO) {
  const larguraTecido = largura * TECIDO_FRANZIDO;
  if (altura <= alturaRolo) {
    return { metros: larguraTecido, calculo: `3x a largura = ${numero.format(larguraTecido)} m de tecido` };
  }
  const panos = Math.ceil(larguraTecido / alturaRolo - 1e-9);
  return {
    metros: panos * altura,
    calculo: `altura acima de ${numero.format(alturaRolo)} m: tecido invertido, ${panos} pano${panos > 1 ? "s" : ""} x ${numero.format(altura)} m`,
  };
}

/* Categorias do modelo, cada uma com seu preço e suas cores (mesmo preço para todas as cores):
   data-categorias="Pinpoint=240.00 (Branco, Cinza, Preto); Screen 3%=250.00 (Branco, Bege)".
   Aceita vírgula ou ponto no preço. Modelo sem data-categorias devolve lista vazia. */
function lerCategorias(opcao) {
  if (!opcao || !opcao.dataset.categorias) return [];
  return opcao.dataset.categorias.split(";").map((parte) => {
    const r = parte.trim().match(/^(.+?)\s*=\s*([\d.,]+)\s*(?:\((.*)\))?$/);
    if (!r) return null;
    const cores = (r[3] || "").split(",").map((c) => c.trim()).filter(Boolean);
    return { nome: r[1].trim(), preco: parseFloat(r[2].replace(",", ".")) || 0, cores };
  }).filter((c) => c && c.nome && c.preco);
}
const camposCategoria = document.querySelector("#sim-categoria-campos");
const campoCorTabela = document.querySelector("#sim-cor-tabela-campo");
const opcaoTexto = (valor, texto) => { const o = document.createElement("option"); o.value = valor; o.textContent = texto; return o; };
let categoriasDoModelo = null; // modelo cujas categorias estão no seletor agora
let coresDaCategoria = null; // modelo|coleção cujas cores estão no seletor agora
// Mostra as categorias do modelo escolhido e as cores da categoria escolhida
function preencherCategorias() {
  const opcao = sim.modelo.selectedOptions[0];
  const categorias = lerCategorias(opcao);
  if (categoriasDoModelo !== opcao) {
    categoriasDoModelo = opcao;
    const un = opcao && opcao.dataset.calculo === "tecido" ? "m" : "m²";
    sim.categoria.replaceChildren(...(categorias.length ? [opcaoTexto("", "Escolha a coleção")] : []),
      ...categorias.map((c) => opcaoTexto(c.nome, `${c.nome} – ${reais.format(c.preco)}/${un}`)));
    camposCategoria.hidden = !categorias.length;
  }
  const cat = categorias.find((c) => c.nome === sim.categoria.value);
  // Só refaz a lista de cores quando muda o modelo ou a coleção (senão a cor escolhida se perderia)
  const chave = cat ? `${sim.modelo.value}|${cat.nome}` : "";
  if (coresDaCategoria !== chave) {
    coresDaCategoria = chave;
    const cores = cat ? cat.cores : [];
    sim.corTabela.replaceChildren(...(cores.length ? [opcaoTexto("", "Escolha a cor")] : []), ...cores.map((c) => opcaoTexto(c, c)));
    campoCorTabela.hidden = !cores.length;
  }
}

function calcularSimulacao() {
  const opcao = sim.modelo.selectedOptions[0];
  const categoria = lerCategorias(opcao).find((c) => c.nome === sim.categoria.value);
  const preco = categoria ? categoria.preco : opcao && opcao.dataset.preco ? parseFloat(opcao.dataset.preco) : 0;
  const porTecido = !!(opcao && opcao.dataset.calculo === "tecido");
  const largura = lerMedida(sim.largura.value);
  const altura = lerMedida(sim.altura.value);
  const qtd = Math.max(1, parseInt(sim.quantidade.value, 10) || 1);
  // Medida de UMA peça: m² (largura x altura) ou metros de tecido
  let real = largura * altura;
  let calculo = "";
  if (porTecido) {
    const alturaRolo = parseFloat(opcao.dataset.alturamax) || TECIDO_LARGURA_ROLO;
    const t = largura && altura ? calcularTecido(largura, altura, alturaRolo) : { metros: 0, calculo: "" };
    real = t.metros;
    calculo = t.calculo;
  }
  // Área mínima por peça
  const minimo = !!(largura && altura) && real < AREA_MINIMA;
  const cobrada = minimo ? AREA_MINIMA : real;
  const medida = cobrada * qtd;
  // Toldo: tecido por m² + valor fixo de acessórios por peça (entra no valor, sem mostrar a conta)
  const acessorios = opcao && opcao.dataset.acessorios ? parseFloat(opcao.dataset.acessorios) : 0;
  // Guia opcional (rolô): (altura x 2 + largura) x valor do metro da guia, por peça
  const precoGuia = opcao && opcao.dataset.guia ? parseFloat(opcao.dataset.guia) : 0;
  const guia = !!(precoGuia && sim.guia.checked);
  const valorGuia = guia && largura && altura ? (altura * 2 + largura) * precoGuia : 0;
  return {
    modelo: sim.modelo.value, preco, largura, altura, qtd,
    area: largura && altura ? medida : 0,
    real, minimo,
    unidade: porTecido ? "m" : "m²",
    calculo,
    acessorios,
    guia,
    prazo: opcao && opcao.dataset.prazo ? parseInt(opcao.dataset.prazo, 10) : 0,
    valor: medida * preco + (largura && altura ? acessorios * qtd : 0) + valorGuia * qtd,
    ambiente: sim.ambiente.value.trim(),
    acionamento: sim.acionamento.value,
    comando: sim.comando.value,
    instalacao: sim.instalacao.value,
    cor: sim.cor.value.trim(),
    categoria: categoria ? categoria.nome : "",
    corTabela: categoria && categoria.cores.includes(sim.corTabela.value) ? sim.corTabela.value : "",
  };
}

// Texto da medida: "6,50 m²" ou "7,50 m de tecido" (com aviso de área mínima)
const textoMedida = (s) =>
  (s.unidade === "m" ? `${numero.format(s.area)} m de tecido` : `${numero.format(s.area)} m²`) + (s.minimo ? " (área mínima)" : "");

// Explicação mostrada abaixo do resultado
function textoCalculo(s) {
  const partes = [];
  if (s.calculo) partes.push(`Cálculo: ${s.calculo}.`);
  if (s.minimo) {
    const un = s.unidade === "m" ? "m de tecido" : "m²";
    partes.push(`Medida real: ${numero.format(s.real)} ${un}. Aplicada a área mínima de ${numero.format(AREA_MINIMA)} ${un} por peça.`);
  }
  if (partes.length && s.qtd > 1) partes.push(`Total para ${s.qtd} peças.`);
  if (s.largura > 10 || s.altura > 6) partes.push(`Confira as medidas: ${numero.format(s.largura)} m x ${numero.format(s.altura)} m.`);
  if (s.acionamento === "Motorizado" && s.modelo && s.modelo !== "Cortina motorizada") {
    partes.push("O motor não está incluído nesta estimativa; a motorização é confirmada no orçamento.");
  }
  return partes.join(" ");
}

function atualizarSimulacao() {
  // A opção de guia só aparece nos modelos que têm guia
  const opcao = sim.modelo.selectedOptions[0];
  const temGuia = !!(opcao && opcao.dataset.guia);
  preencherCategorias();
  campoGuia.hidden = !temGuia;
  if (!temGuia) sim.guia.checked = false;
  const s = calcularSimulacao();
  simAreaRotulo.textContent = s.unidade === "m" ? "Tecido necessário" : "Área total";
  simArea.textContent = s.area ? (s.unidade === "m" ? `${numero.format(s.area)} m` : `${numero.format(s.area)} m²`) : "—";
  if (s.minimo) simArea.insertAdjacentHTML("beforeend", ' <small class="sim__min">área mínima</small>');
  simCalculo.textContent = textoCalculo(s);
  simCalculo.hidden = !simCalculo.textContent;
  if (s.modelo && !s.preco) simValor.textContent = "Sob consulta";
  else simValor.textContent = s.area && s.preco ? reais.format(s.valor) : "—";
  // Pagamento e prazo do item que está sendo simulado
  const temValor = !!(s.area && s.preco);
  simCondicoes.innerHTML = temValor ? `${textoPagamento(s.valor)}<br>${s.prazo ? textoPrazo(s.prazo) : ""}` : "";
  simCondicoes.hidden = !temValor;
}

function validarSimulacao(s) {
  const faltando = [];
  sim.querySelectorAll(".field").forEach((f) => f.classList.remove("is-invalid"));
  if (!s.modelo) faltando.push(sim.modelo);
  if (!s.largura) faltando.push(sim.largura);
  if (!s.altura) faltando.push(sim.altura);
  if (faltando.length) {
    faltando.forEach((campo) => campo.closest(".field").classList.add("is-invalid"));
    simErro.textContent = "Escolha o modelo e informe a largura e a altura.";
    simErro.hidden = false;
    faltando[0].focus();
    return false;
  }
  simErro.hidden = true;
  return true;
}

const detalhes = (s) => [s.categoria && `coleção ${s.categoria}`, s.corTabela && `cor ${s.corTabela.toLowerCase()}`, s.guia && "com guia", s.acionamento, s.comando && `comando ${s.comando.toLowerCase()}`, s.instalacao, s.cor].filter(Boolean);

function renderLista() {
  simLista.hidden = lista.length === 0;
  simItens.innerHTML = "";
  lista.forEach((s, i) => {
    const li = document.createElement("li");
    li.className = "sim__item";
    const info = document.createElement("div");
    const titulo = document.createElement("strong");
    titulo.textContent = `${s.qtd}x ${s.modelo}${s.ambiente ? " – " + s.ambiente : ""}`;
    const medidas = document.createElement("span");
    medidas.textContent = [`${numero.format(s.largura)} x ${numero.format(s.altura)} m`, textoMedida(s), ...detalhes(s)].join(" · ");
    const remover = document.createElement("button");
    remover.type = "button";
    remover.className = "sim__remover";
    remover.textContent = "Remover";
    remover.addEventListener("click", () => { lista.splice(i, 1); salvarLista(); renderLista(); });
    info.append(titulo, medidas, document.createElement("br"), remover);
    const valor = document.createElement("span");
    valor.className = "sim__item-valor";
    valor.textContent = s.preco ? reais.format(s.valor) : "Sob consulta";
    li.append(info, valor);
    simItens.appendChild(li);
  });
  const soma = lista.reduce((t, s) => t + (s.preco ? s.valor : 0), 0);
  const algumSemPreco = lista.some((s) => !s.preco);
  simTotal.textContent = soma ? reais.format(soma) + (algumSemPreco ? " + itens sob consulta" : "") : "Sob consulta";
  // Pagamento e prazo da lista inteira (prazo = o maior entre os itens)
  const maiorPrazo = Math.max(0, ...lista.map((s) => s.prazo || 0));
  simTotalCondicoes.innerHTML = soma ? `${textoPagamento(soma)}${maiorPrazo ? `<br>${textoPrazo(maiorPrazo)}` : ""}` : "";
  simTotalCondicoes.hidden = !soma;
}

function limparMedidas() {
  sim.largura.value = "";
  sim.altura.value = "";
  sim.quantidade.value = "1";
  sim.ambiente.value = "";
  atualizarSimulacao();
}

// Campos de número: aceitam só números (medidas também aceitam uma vírgula decimal)
function limparMedidaDigitada(campo) {
  let v = campo.value.replace(/\./g, ",").replace(/[^\d,]/g, "");
  const [inteiro, ...resto] = v.split(",");
  v = resto.length ? `${inteiro},${resto.join("").slice(0, 2)}` : inteiro;
  if (v !== campo.value) campo.value = v;
}
[sim.largura, sim.altura].forEach((campo) => campo.addEventListener("input", () => limparMedidaDigitada(campo)));

sim.quantidade.addEventListener("input", () => {
  const v = sim.quantidade.value.replace(/\D/g, "").slice(0, 2);
  if (v !== sim.quantidade.value) sim.quantidade.value = v;
});
sim.quantidade.addEventListener("blur", () => {
  const n = parseInt(sim.quantidade.value, 10);
  sim.quantidade.value = String(Math.min(50, Math.max(1, n || 1)));
  atualizarSimulacao();
});

sim.addEventListener("input", atualizarSimulacao);
sim.addEventListener("change", atualizarSimulacao);

document.querySelector("#sim-adicionar").addEventListener("click", () => {
  const s = calcularSimulacao();
  if (!validarSimulacao(s)) return;
  lista.push(s);
  salvarLista();
  renderLista();
  limparMedidas();
  sim.largura.focus();
});

// Botões "Simular este modelo" nos produtos
document.querySelectorAll(".product__sim").forEach((botao) => {
  botao.addEventListener("click", () => {
    sim.modelo.value = botao.dataset.modelo;
    trocarModo(false);
    atualizarSimulacao();
    document.querySelector("#simulador").scrollIntoView({ behavior: "smooth" });
    setTimeout(() => sim.largura.focus({ preventScroll: true }), 600);
  });
});

// Link "Calcular no simulador" dos serviços (ex.: toldo) já escolhe o modelo
document.querySelectorAll("[data-simular]").forEach((link) => {
  link.addEventListener("click", () => {
    sim.modelo.value = link.dataset.simular;
    trocarModo(false);
    atualizarSimulacao();
    setTimeout(() => sim.largura.focus({ preventScroll: true }), 600);
  });
});

function linhasItem(s, n) {
  return [
    `*${n ? n + ". " : ""}${s.modelo}*${s.ambiente ? " – " + s.ambiente : ""}`,
    `Medidas: ${numero.format(s.largura)} m (largura) x ${numero.format(s.altura)} m (altura)`,
    s.unidade === "m"
      ? `Quantidade: ${s.qtd} · Tecido: ${numero.format(s.area)} m (${s.calculo})`
      : `Quantidade: ${s.qtd} · Área: ${numero.format(s.area)} m²`,
    s.minimo
      ? `Área mínima aplicada: ${numero.format(AREA_MINIMA)} ${s.unidade === "m" ? "m de tecido" : "m²"} por peça (medida real ${numero.format(s.real)})`
      : null,
    detalhes(s).length ? `Opções: ${detalhes(s).join(", ")}` : null,
    s.preco ? `Valor estimado: ${reais.format(s.valor)}` : "Valor: sob consulta",
  ].filter(Boolean);
}

sim.addEventListener("submit", (e) => {
  e.preventDefault();
  const atual = calcularSimulacao();
  const temAtual = atual.modelo && atual.largura && atual.altura;
  const itens = temAtual ? [...lista, atual] : [...lista];

  if (!itens.length) { validarSimulacao(atual); return; }
  simErro.hidden = true;

  const blocos = itens.map((s, i) => linhasItem(s, itens.length > 1 ? i + 1 : 0).join("\n"));
  const soma = itens.reduce((t, s) => t + (s.preco ? s.valor : 0), 0);
  const cliente = { nome: sim.cliente.value.trim(), bairro: sim.bairro.value.trim(), origem: sim.origem.value };
  const linhasCliente = [
    cliente.nome && `*Nome:* ${cliente.nome}`,
    cliente.bairro && `*Bairro:* ${cliente.bairro}`,
    cliente.origem && `*Como conheceu:* ${cliente.origem}`,
  ].filter(Boolean);
  const texto = [
    "Olá, EDD Cortinas! Fiz uma simulação no site:",
    "",
    ...(linhasCliente.length ? [...linhasCliente, ""] : []),
    blocos.join("\n\n"),
    itens.length > 1 && soma ? `\n*Total estimado:* ${reais.format(soma)}${itens.some((s) => !s.preco) ? " + itens sob consulta" : ""}` : null,
    soma ? `\n*Pagamento:* ${semTags(textoPagamento(soma))}` : null,
    Math.max(0, ...itens.map((s) => s.prazo || 0)) ? `*${semTags(textoPrazo(Math.max(...itens.map((s) => s.prazo || 0))))}*` : null,
    "",
    "Gostaria de confirmar o orçamento e agendar uma visita técnica.",
    "",
    `Link do pedido (para a EDD montar o orçamento): ${linkOrcamento(itens, cliente)}`,
  ]
    .filter((linha) => linha !== null)
    .join("\n");

  // Mostra o resumo antes de abrir o WhatsApp (o link do pedido vai na mensagem, mas não polui a conferência)
  textoParaEnviar = texto;
  simPrevia.textContent = texto.replace(/\n\nLink do pedido[^\n]*$/, "").replace(/\*/g, "");
  simConfirmar.showModal();
});

/* ---------- Conferir antes de enviar ---------- */
const simConfirmar = document.querySelector("#sim-confirmar");
const simPrevia = document.querySelector("#sim-previa");
let textoParaEnviar = "";

function limparSimulacao() {
  lista = [];
  salvarLista();
  renderLista();
  sim.guia.checked = false;
  sim.cliente.value = "";
  sim.bairro.value = "";
  sim.origem.value = "";
  limparMedidas();
}
document.querySelector("#sim-voltar").addEventListener("click", () => simConfirmar.close());
document.querySelector("#sim-enviar").addEventListener("click", () => {
  window.open(whatsappUrl(textoParaEnviar), "_blank", "noopener");
  simConfirmar.close();
  // Pedido enviado: limpa a lista para o próximo pedido não levar junto os itens deste
  limparSimulacao();
});
document.querySelector("#sim-refazer").addEventListener("click", () => {
  if (!confirm("Limpar a lista e começar a simulação de novo?")) return;
  sim.modelo.value = "";
  limparSimulacao();
  simErro.hidden = true;
});

/* ---------- Modo rápido: sem medidas, 3 toques e uma faixa estimada ---------- */
// Faixa calculada com os mesmos preços do simulador, para uma janela pequena e uma grande
const JANELA_PEQUENA = { largura: 1.5, altura: 1.5 };
const JANELA_GRANDE = { largura: 3, altura: 2.6 };
const rapido = document.querySelector("#sim-rapido");
const rapidoResultado = document.querySelector("#rapido-resultado");
const modoMedidas = document.querySelector("#modo-medidas");
const modoRapido = document.querySelector("#modo-rapido");
let respostas = {};

function trocarModo(paraRapido) {
  rapido.hidden = !paraRapido;
  sim.hidden = paraRapido;
  // Sem a animação de entrada: o cartão que estava escondido tem de aparecer na hora
  [rapido, sim].forEach((el) => el.classList.remove("reveal", "is-visible"));
  [[modoMedidas, !paraRapido], [modoRapido, paraRapido]].forEach(([botao, ativo]) => {
    botao.classList.toggle("is-ativo", ativo);
    botao.setAttribute("aria-selected", String(ativo));
  });
}
modoMedidas.addEventListener("click", () => trocarModo(false));
modoRapido.addEventListener("click", () => trocarModo(true));

function mostrarPasso(n) {
  rapido.querySelectorAll(".rapido__passo").forEach((p) => p.classList.toggle("is-ativo", Number(p.dataset.passo) === n));
  rapido.querySelectorAll(".rapido__progresso span").forEach((s, i) => s.classList.toggle("is-feito", i < Math.min(n, 3)));
  rapidoResultado.hidden = n <= 3;
}

// Valor de uma peça de um modelo numa medida (mesma conta do simulador, sem opcionais)
function valorDaPeca(opcao, { largura, altura }) {
  const preco = parseFloat(opcao.dataset.preco) || 0;
  const medida = opcao.dataset.calculo === "tecido"
    ? calcularTecido(largura, altura, parseFloat(opcao.dataset.alturamax) || TECIDO_LARGURA_ROLO).metros
    : largura * altura;
  return Math.max(AREA_MINIMA, medida) * preco + (parseFloat(opcao.dataset.acessorios) || 0);
}

function mostrarEstimativa() {
  const { ambiente, modelo, rotuloModelo, janelas, min, max } = respostas;
  const opcao = [...sim.modelo.options].find((o) => o.value === modelo && o.dataset.preco);
  document.querySelector("#rapido-titulo").textContent = modelo ? `${rotuloModelo} · ${janelas} janela${min > 1 ? "s" : ""}` : "Vamos escolher juntos";
  const preco = document.querySelector("#rapido-preco");
  const nota = document.querySelector("#rapido-nota");
  let faixa = "";
  if (opcao) {
    const de = valorDaPeca(opcao, JANELA_PEQUENA) * min;
    faixa = max ? `${reais.format(de)} a ${reais.format(valorDaPeca(opcao, JANELA_GRANDE) * max)}` : `a partir de ${reais.format(de)}`;
    preco.textContent = faixa;
    nota.textContent = `Faixa para janelas de ${numero.format(JANELA_PEQUENA.largura)} x ${numero.format(JANELA_PEQUENA.altura)} m até ${numero.format(JANELA_GRANDE.largura)} x ${numero.format(JANELA_GRANDE.altura)} m. O valor exato sai com as medidas, que conferimos na visita técnica.`;
  } else {
    preco.textContent = "Sob consulta";
    nota.textContent = "Na visita técnica mostramos os modelos e tecidos, medimos as janelas e passamos o valor exato.";
  }
  document.querySelector("#rapido-resumo").textContent = [`Ambiente: ${ambiente}`, `Procuro: ${rotuloModelo}`, `Janelas: ${janelas}`].join(" · ");
  document.querySelector("#rapido-whats").href = whatsappUrl([
    "Olá, EDD Cortinas! Fiz a simulação rápida no site:",
    "",
    `*Ambiente:* ${ambiente}`,
    `*Procuro:* ${rotuloModelo}`,
    `*Janelas:* ${janelas}`,
    faixa ? `*Estimativa inicial:* ${faixa}` : null,
    "",
    "Ainda não tenho as medidas. Gostaria de agendar uma visita técnica.",
  ].filter((l) => l !== null).join("\n"));
  mostrarPasso(4);
}

rapido.querySelectorAll(".rapido__opcoes").forEach((grupo) => {
  grupo.addEventListener("click", (e) => {
    const botao = e.target.closest("button");
    if (!botao) return;
    grupo.querySelectorAll("button").forEach((b) => b.classList.toggle("is-escolhido", b === botao));
    const campo = grupo.dataset.campo;
    if (campo === "ambiente") respostas.ambiente = botao.textContent;
    if (campo === "modelo") { respostas.modelo = botao.dataset.modelo; respostas.rotuloModelo = botao.textContent; }
    if (campo === "janelas") { respostas.janelas = botao.textContent; respostas.min = Number(botao.dataset.min); respostas.max = Number(botao.dataset.max); }
    if (campo === "janelas") mostrarEstimativa();
    else mostrarPasso(campo === "ambiente" ? 2 : 3);
  });
});

function refazerRapido() {
  respostas = {};
  rapido.querySelectorAll(".is-escolhido").forEach((b) => b.classList.remove("is-escolhido"));
  mostrarPasso(1);
}
document.querySelector("#rapido-refazer").addEventListener("click", refazerRapido);
mostrarPasso(1);
// "Tenho as medidas": vai para o simulador completo já com o modelo escolhido
document.querySelector("#rapido-medidas").addEventListener("click", () => {
  if (respostas.modelo) sim.modelo.value = respostas.modelo;
  trocarModo(false);
  atualizarSimulacao();
  (respostas.modelo ? sim.largura : sim.modelo).focus();
});

/* Link que abre a página de orçamento (orcamento.html) já preenchida com os itens.
   Os dados vão dentro do próprio link (depois do #), nada fica salvo em servidor. */
function linkOrcamento(itens, cliente = {}) {
  const dados = itens.map((s, i) => ({
    // Dados do cliente vão no 1º item (assim links antigos e novos continuam abrindo)
    ...(i === 0 && cliente.nome ? { cn: cliente.nome } : {}),
    ...(i === 0 && cliente.bairro ? { cb: cliente.bairro } : {}),
    ...(i === 0 && cliente.origem ? { co: cliente.origem } : {}),
    m: s.modelo,
    a: s.ambiente || "",
    l: s.largura,
    h: s.altura,
    q: s.qtd,
    g: s.guia ? 1 : 0,
    ...(s.categoria ? { k: s.categoria } : {}),
    ...(s.corTabela ? { c: s.corTabela } : {}),
    d: [s.acionamento, s.comando && `comando ${s.comando.toLowerCase()}`, s.instalacao, s.cor].filter(Boolean).join(", "),
  }));
  const json = JSON.stringify(dados);
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${new URL("orcamento.html", location.href).href}#i=${b64}`;
}

renderLista();

/* ---------- Galeria: ampliar a foto ao clicar ---------- */
const fotosGaleria = [...document.querySelectorAll(".gallery__item img")];
if (fotosGaleria.length) {
  const caixa = document.createElement("div");
  caixa.className = "lightbox";
  caixa.hidden = true;
  caixa.setAttribute("role", "dialog");
  caixa.setAttribute("aria-modal", "true");
  caixa.setAttribute("aria-label", "Foto ampliada");
  caixa.innerHTML = `
    <button type="button" class="lightbox__btn lightbox__fechar" aria-label="Fechar">✕</button>
    <button type="button" class="lightbox__btn lightbox__ant" aria-label="Foto anterior">‹</button>
    <figure class="lightbox__fig"><img alt=""><figcaption></figcaption></figure>
    <button type="button" class="lightbox__btn lightbox__prox" aria-label="Próxima foto">›</button>`;
  document.body.appendChild(caixa);
  const imgGrande = caixa.querySelector("img");
  const legenda = caixa.querySelector("figcaption");
  let atual = 0;
  let ultimoFoco = null;

  // Só as fotos visíveis (respeita o filtro por ambiente)
  const visiveis = () => fotosGaleria.filter((f) => !f.closest(".gallery__item").classList.contains("is-filtrado"));
  const mostrar = (i) => {
    const lista = visiveis();
    atual = (i + lista.length) % lista.length;
    const foto = lista[atual];
    imgGrande.src = foto.currentSrc || foto.src;
    imgGrande.alt = foto.alt;
    legenda.textContent = `${foto.alt.replace(/, projeto da EDD Cortinas em Fortaleza$/, "")} · ${atual + 1} de ${lista.length}`;
  };
  const abrir = (i) => {
    ultimoFoco = document.activeElement;
    mostrar(Math.max(0, visiveis().indexOf(fotosGaleria[i])));
    caixa.hidden = false;
    document.body.classList.add("menu-aberto");
    caixa.querySelector(".lightbox__fechar").focus();
  };
  const fechar = () => {
    caixa.hidden = true;
    document.body.classList.remove("menu-aberto");
    if (ultimoFoco) ultimoFoco.focus();
  };

  fotosGaleria.forEach((foto, i) => {
    const item = foto.closest(".gallery__item");
    item.tabIndex = 0;
    item.setAttribute("role", "button");
    item.setAttribute("aria-label", `Ampliar foto: ${foto.alt}`);
    item.addEventListener("click", () => { if (!item.classList.contains("is-placeholder")) abrir(i); });
    item.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && !item.classList.contains("is-placeholder")) { e.preventDefault(); abrir(i); }
    });
  });

  caixa.querySelector(".lightbox__fechar").addEventListener("click", fechar);
  caixa.querySelector(".lightbox__ant").addEventListener("click", () => mostrar(atual - 1));
  caixa.querySelector(".lightbox__prox").addEventListener("click", () => mostrar(atual + 1));
  caixa.addEventListener("click", (e) => { if (e.target === caixa || e.target.classList.contains("lightbox__fig")) fechar(); });
  document.addEventListener("keydown", (e) => {
    if (caixa.hidden) return;
    if (e.key === "Escape") fechar();
    if (e.key === "ArrowLeft") mostrar(atual - 1);
    if (e.key === "ArrowRight") mostrar(atual + 1);
  });
  // Arrastar para os lados no celular
  let toqueX = null;
  caixa.addEventListener("touchstart", (e) => { toqueX = e.touches[0].clientX; }, { passive: true });
  caixa.addEventListener("touchend", (e) => {
    if (toqueX === null) return;
    const dx = e.changedTouches[0].clientX - toqueX;
    if (Math.abs(dx) > 50) mostrar(atual + (dx < 0 ? 1 : -1));
    toqueX = null;
  });
}

/* ---------- Ano atual no rodapé ---------- */
document.querySelector("#ano").textContent = new Date().getFullYear();

/* ---------- Galeria: filtro por ambiente e "Ver mais projetos" ---------- */
const LIMITE_GALERIA = 12;
const itensGaleria = [...document.querySelectorAll(".gallery__item")];
const botaoMaisGaleria = document.querySelector("#galeria-mais");
let filtroGaleria = "";
let galeriaCompleta = false;

function aplicarFiltroGaleria() {
  let vistos = 0;
  itensGaleria.forEach((item) => {
    const combina = !filtroGaleria || (item.dataset.ambiente || "").split(" ").includes(filtroGaleria);
    // Em "Todos", só as 12 primeiras até clicar em "Ver mais"; num ambiente, todas as dele
    const mostra = combina && (filtroGaleria || galeriaCompleta || vistos < LIMITE_GALERIA);
    if (combina) vistos++;
    item.classList.toggle("is-filtrado", !mostra);
    // Foto que aparece depois não espera a animação de entrada
    if (mostra) item.classList.remove("reveal", "is-visible");
  });
  // Esconde a faixa do botão (o .btn tem display próprio e ignoraria o hidden)
  botaoMaisGaleria.parentElement.hidden = !!filtroGaleria || galeriaCompleta || vistos <= LIMITE_GALERIA;
}
document.querySelectorAll(".gallery__filtro").forEach((botao) => {
  botao.addEventListener("click", () => {
    document.querySelectorAll(".gallery__filtro").forEach((b) => b.classList.toggle("is-ativo", b === botao));
    filtroGaleria = botao.dataset.filtro;
    aplicarFiltroGaleria();
  });
});
botaoMaisGaleria.addEventListener("click", () => {
  galeriaCompleta = true;
  aplicarFiltroGaleria();
});
aplicarFiltroGaleria();

// Vindo da página de um modelo (/?modelo=Cortina%20rolô#simulador): já deixa o modelo escolhido
{
  const modeloUrl = new URLSearchParams(location.search).get("modelo");
  if (modeloUrl && [...sim.modelo.options].some((o) => o.value === modeloUrl)) {
    sim.modelo.value = modeloUrl;
    trocarModo(false);
    atualizarSimulacao();
  }
}
