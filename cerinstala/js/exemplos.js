/* =========================================================
   C&R Serviços em Cortinas — exemplos para aprender a usar o sistema
   1) "Carregar exemplos": põe clientes, orçamentos, pedidos, recibos, contas e montagem inventados.
   2) "Remover exemplos": tira tudo o que termina em "(exemplo)" e deixa o que é da C&R.
   3) "Mostrar como faz" (Gerador): preenche um orçamento sozinho, campo por campo.
   Nada aqui entra sozinho: só quando a pessoa toca no botão.
   ========================================================= */
window.EXEMPLOS = (() => {
  const MARCA = " (exemplo)";
  const ehExemplo = (t) => /\(exemplo\)\s*$/.test(String(t || ""));
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const HOJE = new Date();
  HOJE.setHours(12, 0, 0, 0);
  const diasAtras = (n) => { const d = new Date(HOJE); d.setDate(d.getDate() - n); return iso(d); };
  // Dia "dia" do mês "meses" atrás (0 = este mês); dia que ainda não chegou neste mês vira hoje
  function noMes(meses, dia, futuroPode = false) {
    const d = new Date(HOJE.getFullYear(), HOJE.getMonth() - meses, 1, 12);
    const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(dia, ultimo));
    return d > HOJE && !futuroPode ? iso(HOJE) : iso(d);
  }
  const maisDias = (data, n) => { const d = new Date(`${data}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };
  const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");

  // Clientes inventados. total = valor que o gerador calcula para os itens
  const CLIENTES = [
    ["Mariana Costa", "Meireles", "(00) 9 8111-2301"],
    ["Rafael Albuquerque", "Centro", "(00) 9 8122-4410"],
    ["Juliana Martins", "Messejana", "(00) 9 8133-5522"],
    ["Pedro Henrique Lima", "Maraponga", "(00) 9 8144-6633"],
    ["Clínica Bem Viver", "Centro", "(00) 3333-1200"],
    ["Fernanda Rocha", "Aldeota", "(00) 9 8155-7744"],
    ["Lucas Andrade", "Jardim América", "(00) 9 8166-8855"],
    ["Patrícia Gomes", "Bela Vista", "(00) 9 8177-9966"],
    ["Escritório Prado & Silva", "Centro", "(00) 3333-4500"],
    ["Camila Ferreira", "Messejana", "(00) 9 8188-1077"],
    ["Bruno Carvalho", "Meireles", "(00) 9 8199-2188"],
    ["Aline Barbosa", "Aldeota", "(00) 9 8211-3299"],
    ["Ricardo Mendes", "Bela Vista", "(00) 9 8222-4300"],
    ["Tatiane Souza", "Jardim América", "(00) 9 8233-5411"],
    ["Gustavo Ribeiro", "Maraponga", "(00) 9 8244-6522"],
    ["Larissa Monteiro", "Centro", "(00) 9 8255-7633"],
  ];
  const IT = {
    linhoSala: { nome: "Cortina de tecido", categoria: "Linho Nix", largura: "3,20", altura: "2,60", ambiente: "Sala" },
    blackoutQuarto: { nome: "Cortina de tecido com blackout", categoria: "Linho Flame Irlandês", largura: "2,40", altura: "2,50", ambiente: "Quarto casal" },
    blackoutFilho: { nome: "Cortina de tecido com blackout", categoria: "Linho Flame Irlandês", largura: "1,80", altura: "2,50", ambiente: "Quarto do filho" },
    roloCozinha: { nome: "Cortina rolô", categoria: "Screen 5%", largura: "1,20", altura: "1,40", ambiente: "Cozinha" },
    roloEscritorio: { nome: "Cortina rolô", categoria: "Screen 3%", largura: "1,60", altura: "1,80", ambiente: "Escritório" },
    roloSala: { nome: "Cortina rolô", categoria: "Screen 1%", largura: "2,80", altura: "2,40", ambiente: "Sala" },
    doubleVision: { nome: "Cortina double vision", categoria: "Double Vision 32mm", largura: "2,00", altura: "2,20", ambiente: "Varanda" },
    romana: { nome: "Cortina romana", categoria: "Screen 5%", largura: "1,50", altura: "1,60", ambiente: "Quarto hóspedes" },
    painel: { nome: "Cortina painel", categoria: "Screen 5%", largura: "3,00", altura: "2,60", ambiente: "Sala de estar" },
    vertical: { nome: "Persiana vertical de PVC", largura: "2,20", altura: "1,60", ambiente: "Recepção" },
    horizontal: { nome: "Persiana horizontal 25 mm", largura: "1,00", altura: "1,20", ambiente: "Banheiro" },
    instalacao: { nome: "Instalação", unitario: "150,00", ambiente: "" },
  };
  const item = (k, qtd = 1) => ({ qtd: String(qtd), ...IT[k] });

  /* Documentos.
     [meses atrás, dia, tipo, status, cliente, itens, recibos, total, convertido]
     convertido: pedido que nasceu como orçamento (dias antes da data do pedido)
     recibos: [dias depois da data do documento, parte, valor, forma, parcelas] */
  const P = "Pedido", O = "Orçamento";
  const DOCS = [
    // 5 meses atrás
    [5, 4, O, "Instalado", 0, [item("linhoSala"), item("blackoutQuarto")], [[0, "entrada", 0.5, "Pix"], [14, "restante", 0.5, "Pix"]], 2442.55],
    [5, 9, P, "Instalado", 1, [item("roloCozinha", 2), item("roloEscritorio")], [[0, "total", 1, "Cartão de crédito", 2]], 1363.31],
    [5, 15, O, "Perdido", 2, [item("doubleVision")], [], 1797.05],
    [5, 22, O, "Orçamento", 3, [item("vertical", 2)], [], 1647.36],
    // 4 meses
    [4, 3, P, "Instalado", 4, [item("vertical", 4), item("instalacao")], [[0, "entrada", 0.5, "Dinheiro"], [12, "restante", 0.5, "Pix"]], 3294.72],
    [4, 11, O, "Instalado", 5, [item("painel")], [[0, "total", 1, "Pix"]], 1304.47],
    [4, 18, O, "Perdido", 6, [item("romana", 2)], [], 1402.7],
    [4, 25, P, "Instalado", 7, [item("blackoutQuarto"), item("blackoutFilho")], [[0, "entrada", 0.5, "Pix"], [14, "restante", 0.5, "Pix"]], 2191.27],
    // 3 meses
    [3, 2, O, "Instalado", 8, [item("roloEscritorio", 3)], [[0, "total", 1, "Cartão de crédito", 2]], 2055.97],
    [3, 8, P, "Instalado", 9, [item("linhoSala")], [[0, "entrada", 0.5, "Dinheiro"], [12, "restante", 0.5, "Pix"]], 1190.4, 3],
    [3, 14, O, "Orçamento", 10, [item("doubleVision", 2)], [], 3594.1],
    [3, 20, O, "Perdido", 11, [item("horizontal", 2)], [], 728.01],
    [3, 27, P, "Instalado", 12, [item("roloSala"), item("instalacao")], [[0, "total", 1, "Pix"]], 2132.19],
    // 2 meses
    [2, 5, O, "Instalado", 13, [item("blackoutQuarto")], [[0, "entrada", 0.5, "Pix"], [14, "restante", 0.5, "Pix"]], 1252.15],
    [2, 12, P, "Instalado", 14, [item("painel"), item("roloCozinha")], [[0, "total", 1, "Cartão de crédito", 2]], 1643.46],
    [2, 19, O, "Orçamento", 15, [item("romana")], [], 701.35],
    [2, 26, P, "Instalado", 0, [item("vertical", 3)], [[0, "entrada", 0.5, "Dinheiro"], [12, "restante", 0.5, "Pix"]], 2471.04],
    // Mês passado: pedidos com entrada e restante
    [1, 3, P, "Instalado", 2, [item("linhoSala"), item("blackoutFilho")], [[0, "entrada", 0.5, "Pix"], [20, "restante", 0.5, "Pix"]], 2129.51],
    [1, 9, O, "Aprovado", 6, [item("doubleVision"), item("roloCozinha")], [[0, "total", 1, "Cartão de crédito", 3]], 2136.04],
    [1, 14, O, "Perdido", 3, [item("painel", 2)], [], 2608.94],
    [1, 18, P, "Pronto", 11, [item("blackoutQuarto"), item("roloEscritorio")], [[0, "entrada", 0.5, "Pix"]], 1937.48, 3],
    [1, 24, O, "Orçamento", 10, [item("horizontal", 3)], [], 1092.01],
    [1, 27, P, "Em produção", 13, [item("roloSala"), item("doubleVision")], [[0, "entrada", 0.4, "Dinheiro"]], 3929.24, 3],
    // Este mês
    [0, 1, P, "Instalado", 8, [item("vertical", 2), item("instalacao")], [[0, "total", 1, "Pix"]], 1647.36],
    [0, 2, O, "Aprovado", 15, [item("romana"), item("roloCozinha")], [[0, "entrada", 0.5, "Cartão de débito"]], 1040.34],
    [0, 3, O, "Orçamento", 5, [item("linhoSala"), item("blackoutQuarto")], [], 2442.55],
    [0, 4, P, "Em produção", 7, [item("painel"), item("blackoutFilho")], [[0, "entrada", 0.5, "Pix"]], 2243.59, 3],
    [0, 5, O, "Orçamento", 12, [item("doubleVision", 2)], [], 3594.1],
    [0, 6, P, "Aprovado", 1, [item("roloEscritorio", 2)], [], 1370.65],
    [0, 7, O, "Orçamento", 9, [item("roloSala")], [], 2132.19],
  ];

  function contasExemplo(quem) {
    const c = [];
    for (const m of [3, 2, 1, 0]) {
      const pago = (dia) => m > 0 || noMes(m, dia, true) < iso(HOJE);
      c.push(["pagar", "Aluguel da loja", "Aluguel", 1800, noMes(m, 5, true), pago(5), "Pix"]);
      c.push(["pagar", "Energia", "Água, luz e internet", 285.4 + m * 12, noMes(m, 10, true), pago(10), "Boleto"]);
      c.push(["pagar", "Internet e telefone", "Água, luz e internet", 129.9, noMes(m, 15, true), pago(15), "Débito automático"]);
      c.push(["pagar", "Tecidos e trilhos (fornecedor)", "Fornecedores e materiais", 2350 + m * 180, noMes(m, 8, true), pago(8), "Boleto"]);
      c.push(["pagar", "Combustível das visitas", "Transporte e combustível", 420 - m * 20, noMes(m, 20, true), pago(20), "Cartão de crédito"]);
      c.push(["pagar", "Simples Nacional", "Impostos", 386.5 + m * 9, noMes(m, 20, true), pago(20), "Boleto"]);
      c.push(["pagar", "Anúncios no Instagram", "Marketing", 300, noMes(m, 12, true), pago(12), "Cartão de crédito"]);
    }
    // Este mês: uma conta atrasada, uma que vence hoje e as próximas
    c.push(["pagar", "Fornecedor de motores", "Fornecedores e materiais", 980, diasAtras(3), false, "Boleto"]);
    c.push(["pagar", "Manutenção da furadeira", "Outras despesas", 160, diasAtras(0), false, "Pix"]);
    c.push(["receber", "Manutenção de persiana (Condomínio Solar)", "Serviços e manutenção", 350, diasAtras(5), false, "Pix"]);
    c.push(["receber", "Lavagem de cortinas (Hotel Central)", "Serviços e manutenção", 620, maisDias(iso(HOJE), 6), false, "Pix"]);
    c.push(["receber", "Conserto de rolô (Ana Paula)", "Serviços e manutenção", 180, diasAtras(2), true, "Dinheiro"]);
    return c.map(([tipo, descricao, categoria, valor, venc, pago, forma]) => ({
      id: hex(6), tipo, descricao: descricao + MARCA, categoria, valor: Math.round(valor * 100) / 100, venc,
      pago, pagoEm: pago ? venc : "", forma, obs: "", origem: "", ofxId: "", banco: "",
      criado: new Date(`${venc}T12:00:00`).toISOString(), por: quem,
    }));
  }

  // Data de pronto dos pedidos na Produção: um atrasado, um para hoje, uns perto e outros com folga
  const PRAZOS = [-3, 0, 2, 9, 5, -1, 12];
  let prazoVez = 0;
  function prontoExemplo(tipo, status) {
    const naProducao = status === "Aprovado" || status === "Em produção" || (tipo === "Pedido" && status === "Orçamento");
    return naProducao ? maisDias(iso(HOJE), PRAZOS[prazoVez++ % PRAZOS.length]) : "";
  }

  // Instalação agendada (aba Instalação da Produção): o pronto hoje de manhã, os em produção nos próximos dias
  const INSTALACOES = [[0, "manha", "Carlos"], [1, "tarde", "Marcos"], [3, "manha", ""]];
  let instalacaoVez = 0;
  function instalacaoExemplo(status) {
    if (status !== "Pronto" && status !== "Em produção") return { in: "", ip: "", im: "" };
    const [dias, periodo, montador] = INSTALACOES[instalacaoVez++ % INSTALACOES.length];
    return { in: maisDias(iso(HOJE), dias), ip: periodo, im: montador };
  }


  const temNo = (b) => Object.values(b.docs).some((d) => ehExemplo(d.m.c)) || b.contas.some((c) => ehExemplo(c.descricao)) || b.montagens.some((m) => ehExemplo(m.cliente));

  // Acrescenta os exemplos aos dados do aparelho. proximoNumero vem do js/demo-servidor.js
  function carregar(banco, quem, proximoNumero) {
    prazoVez = 0;
    instalacaoVez = 0;
    banco.contas.push(...contasExemplo(quem));
    banco.montagens.push({ id: `m${hex(6)}`, cliente: "Patrícia Gomes" + MARCA, telefone: "00987650011", endereco: "Rua das Palmeiras, 45", bairro: "Centro",
      obs: "Montar 2 persianas que a cliente já tem", instalacao: maisDias(iso(HOJE), 1), periodo: "tarde", montador: "Carlos", feita: false });
    const ordenados = DOCS.map((d) => ({ d, data: noMes(d[0], d[1]) })).sort((a, b) => a.data.localeCompare(b.data));
    ordenados.forEach(({ d: [, , tipo, status, ci, itens, recibos, total, convertido], data }, i) => {
      const [nome, bairro, telefone] = CLIENTES[ci];
      const cliente = nome + MARCA;
      const id = hex(8);
      const numero = proximoNumero(tipo, data);
      let somado = 0;
      const lista = recibos.map(([dias, parte, fracao, forma, parcelas]) => {
        const taxas = [0, 3.09, 5.79, 6.09];
        // Restante: o que falta do total (sem sobrar centavo)
        const valor = parte === "restante" ? Math.round((total - somado) * 100) / 100 : Math.round(total * fracao * 100) / 100;
        somado += valor;
        return {
          id: hex(4), numero: numero.replace(/^(ORC|PED) /, "REC "), parte,
          valor, data: [maisDias(data, dias), iso(HOJE)].sort()[0], forma,
          ...(parcelas ? { parcelas, taxa: taxas[parcelas] } : {}),
          referente: `${parte === "entrada" ? "Entrada do" : parte === "restante" ? "Restante do" : "Pagamento do"} ${tipo.toLowerCase()} ${numero}`,
          cliente, em: new Date(`${data}T15:00:00`).toISOString(), por: quem,
        };
      });
      // Pedido que veio de orçamento: o orçamento é de alguns dias antes, no mês dele
      const dataOrc = convertido ? [maisDias(data, -convertido), data.slice(0, 8) + "01"].sort()[1] : "";
      const origem = convertido ? proximoNumero(O, dataOrc) : "";
      const campos = {
        tipo, numero, data, cliente, telefone, bairro, cidade: "Fortaleza", vendedor: "Vendedor" + MARCA,
        orcamentoOrigem: origem, convertidoEm: origem ? data : "",
        validade: maisDias(data, 10), previsao: tipo === "Pedido" || status !== "Orçamento" ? maisDias(data, 15) : "",
        recibos: lista.length ? JSON.stringify(lista) : "",
      };
      const atualizado = new Date(Date.now() - (ordenados.length - i) * 36e5).toISOString();
      banco.docs[id] = {
        dados: { campos, itens: itens.map((x) => ({ ...x })) },
        m: { n: numero, t: tipo, c: cliente, b: bairro, v: total, s: status, d: quem, a: atualizado, x: 0, dt: data, pr: prontoExemplo(tipo, status), ...instalacaoExemplo(status), oc: origem, cv: origem ? data : "" },
      };
    });
  }
  function remover(banco) {
    Object.keys(banco.docs).forEach((id) => { if (ehExemplo(banco.docs[id].m.c)) delete banco.docs[id]; });
    banco.contas = banco.contas.filter((c) => !ehExemplo(c.descricao));
    banco.montagens = banco.montagens.filter((m) => !ehExemplo(m.cliente));
  }
  return { MARCA, ehExemplo, temNo, carregar, remover };
})();

/* ---------- Botões ---------- */
(() => {
  const { MARCA, ehExemplo } = window.EXEMPLOS;
  const $ = (s) => document.querySelector(s);
  const faixa = $("#exemplos-faixa"), texto = $("#exemplos-texto"), botao = $("#exemplos-botao"), menu = $("#abrir-exemplos");
  let tem = false;

  // Chamado depois de entrar (js/orcamento.js). Só o administrador vê
  window.mostrarExemplos = async (adm) => {
    menu.hidden = !adm;
    faixa.hidden = true;
    if (!adm) return;
    const r = await api("GET", "/exemplos").catch(() => ({ ok: false }));
    if (!r.ok) return;
    tem = r.tem;
    menu.querySelector("span").textContent = tem ? "Remover exemplos" : "Ver exemplos";
    menu.title = menu.querySelector("span").textContent;
    texto.textContent = tem
      ? 'Você está vendo exemplos. Tudo o que é inventado termina em "(exemplo)". Ao remover, o que você cadastrou continua.'
      : "Primeira vez aqui? Carregue exemplos de clientes, pedidos, instalações e contas para ver como cada parte funciona.";
    botao.textContent = tem ? "Remover exemplos" : "Carregar exemplos";
    faixa.hidden = !tem && !r.vazio;
  };

  async function trocar() {
    if (!confirm(tem ? 'Remover todos os exemplos? O que você cadastrou continua.'
      : 'Carregar os exemplos? Eles entram nos números do painel e do financeiro até você tocar em "Remover exemplos".')) return;
    // Guarda o que está aberto no gerador, para não se perder ao recarregar a página
    salvarRascunho();
    const r = await api("POST", tem ? "/exemplos/remover" : "/exemplos", {}).catch(() => ({ ok: false }));
    if (!r.ok) return alert(r.erro || "Não deu certo. Tente de novo.");
    if (tem) {
      // Rascunhos de orçamentos de exemplo também saem, e a lista dos salvos há pouco (senão eles voltam a aparecer)
      try {
        localStorage.removeItem(CHAVE_RECENTES);
        Object.keys(localStorage).filter((k) => k.startsWith(CHAVE_RASCUNHO)).forEach((k) => {
          try { if (ehExemplo(JSON.parse(localStorage.getItem(k)).campos.cliente)) localStorage.removeItem(k); } catch (e) {}
        });
      } catch (e) {}
    }
    location.reload();
  }
  botao.addEventListener("click", trocar);
  menu.addEventListener("click", trocar);

  /* "Mostrar como faz": preenche um orçamento campo por campo, com a explicação embaixo */
  const fala = $("#como-faz"), falaTexto = $("#como-faz-texto"), iniciar = $("#como-faz-iniciar"), parar = $("#como-faz-parar");
  let vez = 0; // muda quando a pessoa para: o passo que estava andando desiste
  const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const marca = (el) => {
    document.querySelectorAll(".campo-exemplo").forEach((x) => x.classList.remove("campo-exemplo"));
    if (!el) return;
    el.classList.add("campo-exemplo");
    const r = el.getBoundingClientRect();
    if (r.top < 110 || r.bottom > innerHeight - 190) window.scrollTo({ top: scrollY + r.top - innerHeight * 0.35, behavior: "smooth" });
  };
  function fim(mensagem) {
    vez++;
    marca(null);
    iniciar.disabled = false;
    falaTexto.textContent = mensagem || "";
    fala.hidden = !mensagem;
    parar.textContent = "Fechar";
  }
  parar.addEventListener("click", () => fim(""));

  iniciar.addEventListener("click", async () => {
    if (temAlgoNoGerador() && !confirm("Mostrar um exemplo? O que está aberto é salvo e sai da tela.")) return;
    const fechado = fecharAtual();
    novoOrcamento();
    numerarNovo(fechado);
    iniciar.disabled = true;
    const minha = ++vez;
    fala.hidden = false;
    parar.textContent = "Parar";
    const campo = (nome) => form[nome];
    const doItem = (nome) => document.querySelector(`#itens .item [data-campo="${nome}"]`);
    const passos = [
      ["Comece pelo cliente: nome, telefone e bairro.", () => campo("cliente"), "Maria Oliveira" + MARCA],
      ["", () => campo("bairro"), "Aldeota"],
      ["", () => campo("telefone"), "85900000000"],
      ["Agora o item: em qual ambiente a cortina vai ficar.", () => doItem("ambiente"), "Sala"],
      ["Escolha o modelo na lista.", () => doItem("modelo"), "Cortina rolô"],
      ["Digite a largura e a altura. O valor é calculado na hora.", () => doItem("largura"), "2,50"],
      ["", () => doItem("altura"), "2,60"],
      ["Escolha a coleção do tecido. O preço acompanha.", () => doItem("categoria"), "Screen 5%"],
      ["Se quiser, dê um desconto. Ele aparece no PDF.", () => campo("desconto"), "5"],
    ];
    for (const [explica, achar, valor] of passos) {
      const el = achar();
      if (!el) continue;
      if (explica) falaTexto.textContent = explica;
      marca(el);
      await espera(explica ? 1100 : 350);
      if (minha !== vez) return;
      if (el.tagName === "SELECT") {
        const op = [...el.options].find((o) => o.textContent.trim() === valor);
        if (op) el.value = op.value;
      } else {
        el.value = "";
        for (const letra of valor) {
          el.value += letra;
          el.dispatchEvent(new Event("input", { bubbles: true }));
          await espera(45);
          if (minha !== vez) return;
        }
      }
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      await espera(700);
      if (minha !== vez) return;
    }
    marca($("#r-total").closest("div"));
    fim('Pronto! Confira o total e toque em "Baixar PDF" para mandar ao cliente, ou em "Salvar". Este é só um exemplo: para fazer o seu, toque em "Novo orçamento".');
  });
})();
