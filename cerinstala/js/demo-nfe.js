/* =========================================================
   C&R Serviços em Cortinas — nota fiscal de mentira, dentro do navegador
   Na versão de verdade, o servidor da nota (Cloudflare Worker) monta a NF-e, assina com o
   certificado da empresa e manda para a Sefaz. Aqui a nota é montada do mesmo jeito (mesmo
   código), mas não é assinada nem sai do navegador: volta "autorizada" na hora, como teste,
   para mostrar a prévia, a DANFE e o XML. Sem valor fiscal.
   ========================================================= */
(() => {
const VERSAO = "4.00";
const NS = "http://www.portalfiscal.inf.br/nfe";
const UF_CE = "23";
const VER_PROC = "Gerador CR 1.0";

// Emitente fictício da demonstração
const EMITENTE = {
  cnpj: "00000000000100",
  nome: "C&R SERVICOS EM CORTINAS",
  fantasia: "C&R Serviços em Cortinas",
  logradouro: "Rua Exemplo",
  numero: "100",
  bairro: "Centro",
  cMun: "2304400",
  municipio: "Fortaleza",
  cep: "00000000",
  fone: "85991636764",
  email: "",
  crt: "1",
};



// Forma de pagamento do gerador -> código da NF-e (tPag)
const PAGAMENTOS = {
  "Pix": "17", "Dinheiro": "01", "Cartão de crédito": "03", "Cartão de débito": "04",
  "Transferência": "18", "Boleto": "15",
};

// Municípios do Ceará (IBGE, sem o "23" do começo). Fonte: IBGE, via kelvins/municipios-brasileiros.
const MUNICIPIOS_CE = "00101=Abaiara;00150=Acarape;00200=Acaraú;00309=Acopiara;00408=Aiuaba;00507=Alcântaras;00606=Altaneira;00705=Alto Santo;00754=Amontada;00804=Antonina do Norte;00903=Apuiarés;01000=Aquiraz;01109=Aracati;01208=Aracoiaba;01257=Ararendá;01307=Araripe;01406=Aratuba;01505=Arneiroz;01604=Assaré;01703=Aurora;01802=Baixio;01851=Banabuiú;01901=Barbalha;01950=Barreira;02008=Barro;02057=Barroquinha;02107=Baturité;02206=Beberibe;02305=Bela Cruz;02404=Boa Viagem;02503=Brejo Santo;02602=Camocim;02701=Campos Sales;02800=Canindé;02909=Capistrano;03006=Caridade;03204=Caririaçu;03105=Cariré;03303=Cariús;03402=Carnaubal;03501=Cascavel;03600=Catarina;03659=Catunda;03709=Caucaia;03808=Cedro;03907=Chaval;03956=Chorozinho;03931=Choró;04004=Coreaú;04103=Crateús;04202=Crato;04236=Croatá;04251=Cruz;04269=Deputado Irapuan Pinheiro;04277=Ererê;04285=Eusébio;04301=Farias Brito;04350=Forquilha;04400=Fortaleza;04459=Fortim;04509=Frecheirinha;04608=General Sampaio;04707=Granja;04806=Granjeiro;04657=Graça;04905=Groaíras;04954=Guaiúba;05001=Guaraciaba do Norte;05100=Guaramiranga;05209=Hidrolândia;05233=Horizonte;05266=Ibaretama;05308=Ibiapina;05332=Ibicuitinga;05357=Icapuí;05407=Icó;05506=Iguatu;05605=Independência;05654=Ipaporanga;05704=Ipaumirim;05803=Ipu;05902=Ipueiras;06009=Iracema;06108=Irauçuba;06256=Itaitinga;06207=Itaiçaba;06306=Itapajé;06405=Itapipoca;06504=Itapiúna;06553=Itarema;06603=Itatira;06702=Jaguaretama;06801=Jaguaribara;06900=Jaguaribe;07007=Jaguaruana;07106=Jardim;07205=Jati;07254=Jijoca de Jericoacoara;07304=Juazeiro do Norte;07403=Jucás;07502=Lavras da Mangabeira;07601=Limoeiro do Norte;07635=Madalena;07650=Maracanaú;07700=Maranguape;07809=Marco;07908=Martinópole;08005=Massapê;08104=Mauriti;08203=Meruoca;08302=Milagres;08351=Milhã;08377=Miraíma;08401=Missão Velha;08500=Mombaça;08609=Monsenhor Tabosa;08708=Morada Nova;08807=Moraújo;08906=Morrinhos;09003=Mucambo;09102=Mulungu;09201=Nova Olinda;09300=Nova Russas;09409=Novo Oriente;09458=Ocara;09508=Orós;09607=Pacajus;09706=Pacatuba;09805=Pacoti;09904=Pacujá;10001=Palhano;10100=Palmácia;10209=Paracuru;10258=Paraipaba;10308=Parambu;10407=Paramoti;10506=Pedra Branca;10605=Penaforte;10704=Pentecoste;10803=Pereiro;10852=Pindoretama;10902=Piquet Carneiro;10951=Pires Ferreira;11009=Poranga;11108=Porteiras;11207=Potengi;11231=Potiretama;11264=Quiterianópolis;11306=Quixadá;11355=Quixelô;11405=Quixeramobim;11504=Quixeré;11603=Redenção;11702=Reriutaba;11801=Russas;11900=Saboeiro;11959=Salitre;12205=Santa Quitéria;12007=Santana do Acaraú;12106=Santana do Cariri;12700=Senador Pompeu;12809=Senador Sá;12908=Sobral;13005=Solonópole;12304=São Benedito;12403=São Gonçalo do Amarante;12502=São João do Jaguaribe;12601=São Luís do Curu;13104=Tabuleiro do Norte;13203=Tamboril;13252=Tarrafas;13302=Tauá;13351=Tejuçuoca;13401=Tianguá;13500=Trairi;13559=Tururu;13609=Ubajara;13708=Umari;13757=Umirim;13807=Uruburetama;13906=Uruoca;13955=Varjota;14102=Viçosa do Ceará;14003=Várzea Alegre";

/* ---------- Utilidades ---------- */
const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const soDigitos = (t) => String(t || "").replace(/\D/g, "");
const centavos = (v) => Math.round(Number(v || 0) * 100);
const reais = (c) => (c / 100).toFixed(2);

let MAPA_MUNICIPIOS = null;
function codigoMunicipio(nome) {
  if (!MAPA_MUNICIPIOS) {
    MAPA_MUNICIPIOS = {};
    MUNICIPIOS_CE.split(";").forEach((p) => {
      const [cod, n] = p.split("=");
      MAPA_MUNICIPIOS[semAcento(n)] = { cMun: UF_CE + cod, nome: n };
    });
  }
  return MAPA_MUNICIPIOS[semAcento(nome || "Fortaleza")] || { cMun: "2304400", nome: String(nome || "Fortaleza") };
}

// Texto para a NF-e: sem quebra de linha e sem caracteres de controle, escapado para XML.
// Gerado já no formato canônico (C14N), então o que vai no documento é o mesmo que é assinado.
function texto(valor, max) {
  let t = String(valor == null ? "" : valor).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (max) t = t.slice(0, max).trim();
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
// <nome>conteúdo</nome>; conteúdo vazio ou nulo = elemento omitido
const tag = (nome, conteudo) => (conteudo === "" || conteudo == null ? "" : `<${nome}>${conteudo}</${nome}>`);

function cpfValido(c) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}
function cnpjValido(c) {
  if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const dv = (n) => { const p = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = p.reduce((t, x, i) => t + x * Number(c[i]), 0); const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

// Dígito verificador da chave de acesso (módulo 11, pesos 2 a 9 da direita para a esquerda)
function digitoChave(chave43) {
  let soma = 0, peso = 2;
  for (let i = chave43.length - 1; i >= 0; i--) { soma += Number(chave43[i]) * peso; peso = peso === 9 ? 2 : peso + 1; }
  const r = soma % 11;
  return r < 2 ? 0 : 11 - r;
}

// Data e hora de Fortaleza (UTC-3, sem horário de verão): 2026-12-22T10:00:00-03:00
function agoraFortaleza(d = new Date()) {
  const f = new Date(d.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 19);
  return `${f}-03:00`;
}

// Endereço do gerador vem num campo só ("Rua X, 123, apto 4"): separa o número
function separarEndereco(endereco, numero, complemento) {
  const e = String(endereco || "").trim();
  if (numero) return { logradouro: e, numero: String(numero).trim(), complemento: String(complemento || "").trim() };
  // "Rua 906, 35 - Conjunto Ceará II": rua antes da primeira vírgula, número logo depois
  const i = e.indexOf(",");
  if (i > 0) {
    const resto = e.slice(i + 1).trim();
    const m = resto.match(/^(?:n[º°o.]?\s*)?(\d+[a-zA-Z]?|s\/?n)\b\s*[,-]?\s*(.*)$/i);
    if (m) return { logradouro: e.slice(0, i).trim(), numero: m[1].toUpperCase(), complemento: m[2].trim() };
    return { logradouro: e.slice(0, i).trim(), numero: "S/N", complemento: resto };
  }
  // Sem vírgula, só com "nº": "Rua X nº 12"
  const m = e.match(/^(.*?)\s+n[º°o.]\s*(\d+[a-zA-Z]?)\s*(.*)$/i);
  if (m) return { logradouro: m[1].trim(), numero: m[2], complemento: m[3].trim() };
  return { logradouro: e, numero: "S/N", complemento: "" };
}

// Divide um valor (centavos) entre os itens, na proporção do valor de cada um; a sobra vai para o último
function ratear(totalCentavos, pesos) {
  const soma = pesos.reduce((t, p) => t + p, 0);
  if (!totalCentavos || !soma) return pesos.map(() => 0);
  let usado = 0;
  return pesos.map((p, i) => {
    if (i === pesos.length - 1) return totalCentavos - usado;
    const v = Math.floor((totalCentavos * p) / soma);
    usado += v;
    return v;
  });
}

/* ---------- Montagem da NF-e ---------- */
class ErroNota extends Error {}

// pedido = o que o gerador manda (veja montarPedidoNota em js/orcamento.js)
function montarNFe(pedido, cfg) {
  const amb = cfg.ambiente;
  const erros = [];
  const cli = pedido.cliente || {};
  const doc = soDigitos(cli.documento);
  if (doc.length === 11 ? !cpfValido(doc) : doc.length === 14 ? !cnpjValido(doc) : true) erros.push("CPF ou CNPJ do cliente inválido.");
  if (!texto(cli.nome)) erros.push("Falta o nome do cliente.");
  const mun = codigoMunicipio(cli.cidade);
  if (!mun) erros.push(`Cidade "${cli.cidade}" não encontrada no Ceará.`);
  const cep = soDigitos(cli.cep);
  if (cep.length !== 8) erros.push("CEP do cliente inválido (8 números).");
  const end = separarEndereco(cli.endereco, cli.numero, cli.complemento);
  if (!end.logradouro) erros.push("Falta o endereço do cliente.");
  if (!texto(cli.bairro)) erros.push("Falta o bairro do cliente.");

  const itens = (pedido.itens || []).filter((i) => centavos(i.valor) > 0);
  if (!itens.length) erros.push("A nota precisa de pelo menos um item com valor.");
  if (itens.length > 990) erros.push("Itens demais.");
  itens.forEach((i, n) => {
    if (!/^\d{8}$/.test(soDigitos(i.ncm))) erros.push(`Item ${n + 1}: NCM precisa ter 8 números.`);
    if (!/^5\d{3}$/.test(soDigitos(i.cfop))) erros.push(`Item ${n + 1}: CFOP de venda dentro do Ceará começa com 5 (ex.: 5102).`);
    if (!texto(i.descricao)) erros.push(`Item ${n + 1}: falta a descrição.`);
  });
  if (erros.length) throw new ErroNota(erros.join(" "));

  // Valores em centavos: produtos, frete e desconto rateados por item
  const vProds = itens.map((i) => centavos(i.valor));
  const vProdTotal = vProds.reduce((t, v) => t + v, 0);
  const vFreteTotal = Math.max(0, centavos(pedido.frete));
  const vDescTotal = Math.min(vProdTotal, Math.max(0, centavos(pedido.desconto)));
  const fretes = ratear(vFreteTotal, vProds);
  const descontos = ratear(vDescTotal, vProds);
  const vNF = vProdTotal + vFreteTotal - vDescTotal;

  // Chave de acesso
  const dhEmi = agoraFortaleza();
  const aamm = dhEmi.slice(2, 4) + dhEmi.slice(5, 7);
  const serie = String(cfg.serie);
  const nNF = String(cfg.numero);
  const cNF = String(cfg.codigo).padStart(8, "0");
  const chave43 = UF_CE + aamm + EMITENTE.cnpj + "55" + serie.padStart(3, "0") + nNF.padStart(9, "0") + "1" + cNF;
  const cDV = digitoChave(chave43);
  const chave = chave43 + cDV;

  const ide =
    tag("cUF", UF_CE) + tag("cNF", cNF) + tag("natOp", "VENDA DE MERCADORIA") + tag("mod", "55") +
    tag("serie", serie) + tag("nNF", nNF) + tag("dhEmi", dhEmi) + tag("dhSaiEnt", dhEmi) + tag("tpNF", "1") +
    tag("idDest", "1") + tag("cMunFG", EMITENTE.cMun) + tag("tpImp", "1") + tag("tpEmis", "1") +
    tag("cDV", String(cDV)) + tag("tpAmb", String(amb)) + tag("finNFe", "1") +
    tag("indFinal", doc.length === 11 ? "1" : (pedido.consumidorFinal === false ? "0" : "1")) +
    tag("indPres", "1") + tag("procEmi", "0") + tag("verProc", VER_PROC);

  const emit =
    tag("CNPJ", EMITENTE.cnpj) + tag("xNome", texto(EMITENTE.nome, 60)) + tag("xFant", texto(EMITENTE.fantasia, 60)) +
    tag("enderEmit",
      tag("xLgr", texto(EMITENTE.logradouro, 60)) + tag("nro", texto(EMITENTE.numero, 60)) +
      tag("xBairro", texto(EMITENTE.bairro, 60)) + tag("cMun", EMITENTE.cMun) + tag("xMun", texto(EMITENTE.municipio, 60)) +
      tag("UF", "CE") + tag("CEP", EMITENTE.cep) + tag("cPais", "1058") + tag("xPais", "BRASIL") + tag("fone", EMITENTE.fone)) +
    tag("IE", cfg.ie) + tag("CRT", EMITENTE.crt);

  // No teste (homologação) a Sefaz exige este nome no destinatário
  const nomeDest = amb === 2 ? "NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL" : texto(cli.nome, 60);
  const ieDest = soDigitos(cli.ie);
  const fone = soDigitos(cli.telefone);
  const dest =
    (doc.length === 11 ? tag("CPF", doc) : tag("CNPJ", doc)) + tag("xNome", nomeDest) +
    tag("enderDest",
      tag("xLgr", texto(end.logradouro, 60)) + tag("nro", texto(end.numero, 60)) + tag("xCpl", texto(end.complemento, 60)) +
      tag("xBairro", texto(cli.bairro, 60)) + tag("cMun", mun.cMun) + tag("xMun", texto(mun.nome, 60)) + tag("UF", "CE") +
      tag("CEP", cep) + tag("cPais", "1058") + tag("xPais", "BRASIL") + tag("fone", fone.length >= 6 && fone.length <= 14 ? fone : "")) +
    (ieDest ? tag("indIEDest", "1") + tag("IE", ieDest) : tag("indIEDest", "9")) +
    tag("email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cli.email || "") ? texto(cli.email, 60) : "");

  const dets = itens.map((i, n) => {
    const qtd = Math.max(1, Math.round(Number(i.qtd) || 1));
    const vProd = vProds[n];
    const prod =
      tag("cProd", texto(i.codigo || String(n + 1), 60)) + tag("cEAN", "SEM GTIN") + tag("xProd", texto(i.descricao, 120)) +
      tag("NCM", soDigitos(i.ncm)) + tag("CFOP", soDigitos(i.cfop)) + tag("uCom", "UN") + tag("qCom", qtd.toFixed(4)) +
      tag("vUnCom", (vProd / 100 / qtd).toFixed(10)) + tag("vProd", reais(vProd)) + tag("cEANTrib", "SEM GTIN") +
      tag("uTrib", "UN") + tag("qTrib", qtd.toFixed(4)) + tag("vUnTrib", (vProd / 100 / qtd).toFixed(10)) +
      tag("vFrete", fretes[n] ? reais(fretes[n]) : "") + tag("vDesc", descontos[n] ? reais(descontos[n]) : "") + tag("indTot", "1");
    // Simples Nacional: CSOSN 102 (sem crédito de ICMS); PIS e COFINS recolhidos no DAS (CST 99, zerados)
    const csosn = /^(102|103|300|400)$/.test(String(i.csosn || "")) ? String(i.csosn) : "102";
    const imposto =
      tag("ICMS", tag("ICMSSN102", tag("orig", "0") + tag("CSOSN", csosn))) +
      tag("PIS", tag("PISOutr", tag("CST", "99") + tag("vBC", "0.00") + tag("pPIS", "0.0000") + tag("vPIS", "0.00"))) +
      tag("COFINS", tag("COFINSOutr", tag("CST", "99") + tag("vBC", "0.00") + tag("pCOFINS", "0.0000") + tag("vCOFINS", "0.00")));
    return `<det nItem="${n + 1}">${tag("prod", prod)}${tag("imposto", imposto)}</det>`;
  }).join("");

  const z = "0.00";
  const total = tag("ICMSTot",
    tag("vBC", z) + tag("vICMS", z) + tag("vICMSDeson", z) + tag("vFCP", z) + tag("vBCST", z) + tag("vST", z) +
    tag("vFCPST", z) + tag("vFCPSTRet", z) + tag("vProd", reais(vProdTotal)) + tag("vFrete", reais(vFreteTotal)) +
    tag("vSeg", z) + tag("vDesc", reais(vDescTotal)) + tag("vII", z) + tag("vIPI", z) + tag("vIPIDevol", z) +
    tag("vPIS", z) + tag("vCOFINS", z) + tag("vOutro", z) + tag("vNF", reais(vNF)));

  const transp = tag("modFrete", vFreteTotal ? "0" : "9");

  const tPag = PAGAMENTOS[pedido.pagamento] || "99";
  const pag = tag("detPag",
    tag("indPag", "0") + tag("tPag", tPag) + tag("xPag", tPag === "99" ? texto(pedido.pagamento || "Outros", 60) || "Outros" : "") +
    tag("vPag", reais(vNF)) + (["03", "04", "17"].includes(tPag) ? tag("card", tag("tpIntegra", "2")) : ""));

  const obs = [
    "DOCUMENTO EMITIDO POR ME OU EPP OPTANTE PELO SIMPLES NACIONAL. NAO GERA DIREITO A CREDITO FISCAL DE IPI.",
    pedido.numeroPedido && `Ref.: ${pedido.numeroPedido}.`,
    pedido.obs,
  ].filter(Boolean).join(" ");
  const infAdic = tag("infAdic", tag("infCpl", texto(obs, 5000)));

  // Responsável técnico: sistema próprio da empresa
  const respTec = tag("infRespTec",
    tag("CNPJ", EMITENTE.cnpj) + tag("xContato", texto(EMITENTE.fantasia, 60)) + tag("email", texto(EMITENTE.email, 60)) + tag("fone", EMITENTE.fone));

  const infNFe =
    tag("ide", ide) + tag("emit", emit) + tag("dest", dest) + dets + tag("total", total) + tag("transp", transp) +
    tag("pag", pag) + infAdic + respTec;

  return {
    chave, numero: nNF, serie, dhEmi,
    valor: reais(vNF),
    // Forma canônica (C14N) do infNFe dentro do <NFe xmlns="...">: o namespace aparece nele
    infNFeCanonico: `<infNFe xmlns="${NS}" Id="NFe${chave}" versao="${VERSAO}">${infNFe}</infNFe>`,
    infNFe: `<infNFe Id="NFe${chave}" versao="${VERSAO}">${infNFe}</infNFe>`,
  };
}


const CHAVE_SEQ = "cerinstala-demo-nfe-seq";
function emitir(pedido) {
  let n = 0;
  try { n = (parseInt(localStorage.getItem(CHAVE_SEQ), 10) || 0) + 1; localStorage.setItem(CHAVE_SEQ, String(n)); } catch (e) { n = 1; }
  const cfg = { ambiente: 2, serie: 1, ie: "000000000", numero: n, codigo: Math.floor(Math.random() * 1e8) };
  if (cfg.codigo === n) cfg.codigo += 1;
  let nota;
  try { nota = montarNFe(pedido, cfg); } catch (e) { if (e instanceof ErroNota) throw new Error(e.message); throw e; }
  const protocolo = "9" + String(Date.now()).padStart(14, "0");
  const dhRecbto = agoraFortaleza();
  const prot = `<protNFe versao="${VERSAO}"><infProt><tpAmb>2</tpAmb><verAplic>DEMONSTRACAO</verAplic><chNFe>${nota.chave}</chNFe>` +
    `<dhRecbto>${dhRecbto}</dhRecbto><nProt>${protocolo}</nProt><cStat>100</cStat><xMotivo>Autorizado o uso da NF-e (demonstracao)</xMotivo></infProt></protNFe>`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="${NS}" versao="${VERSAO}"><NFe xmlns="${NS}">${nota.infNFe}</NFe>${prot}</nfeProc>`;
  return { autorizada: true, cStat: "100", motivo: "Autorizado o uso da NF-e (demonstração)", chave: nota.chave, numero: nota.numero, serie: nota.serie,
    protocolo, valor: nota.valor, data: nota.dhEmi, ambiente: 2, xml };
}
window.demoNfe = { emitir };
})();
