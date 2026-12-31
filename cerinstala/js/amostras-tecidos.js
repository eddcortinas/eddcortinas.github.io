/* =========================================================
   Amostras dos tecidos (fotos do catálogo de tecidos) que vão no PDF do orçamento,
   ao lado de cada item. Coleção -> cor da tabela-tecidos.js -> nº da foto em img/amostras/.
   Telas solares (Screen) e Pimpoint usam o código da cor (700, 331...).
   Coleção ou cor que não está aqui sai no PDF sem a amostra.
   Para trocar uma foto, substitua img/amostras/NN.jpg (300 x 200 px).
   ========================================================= */
const AMOSTRAS_TECIDOS = {
  "screen 1%": { "710": 67, "711": 68, "712": 69, "713": 70 },
  "screen 3%": { "700": 11, "701": 12, "702": 13, "703": 19, "704": 14, "705": 15, "706": 18, "707": 16, "708": 17 },
  "screen 5%": { "750": 21, "751": 22, "752": 20, "753": 23 },
  "pimpoint": { "320": 6, "322": 7, "323": 8, "324": 9, "330": 10 },
  "pimpoint plus": { "331": 1, "332": 2, "333": 3, "334": 4, "335": 5 },
  // Bonna e Bonna BK têm as mesmas cores
  "bonna": { "sand": 28, "white": 29, "almond": 30, "silver": 31, "cinzafendi": 32 },
  "munique": { "lino": 62, "brancorosado": 63, "white": 64, "sweet": 65, "ice": 66 },
  "munique bk": { "white": 49, "lino": 50, "sweet": 51, "ice": 52 },
  "double vision": { "white": 71, "offwhite": 39, "natural": 40, "capuccino": 41, "chocolate": 42, "cinza": 43, "black": 44 },
  "madrid bk": { "beige": 24, "salmon": 25, "sand": 26, "blue": 27 },
  "shantung bk": { "natural": 33, "creme": 34, "candy": 35, "cinzamescla": 36, "chocolate": 37, "black": 38 },
  "prestige bk": { "branco": 72, "offwhite": 46, "bege": 47, "cinza": 48 },
  "treviso bk": { "branco": 53, "creme": 54, "bege": 55, "marrom": 56, "cinzamescla": 57 },
  "laguna bk": { "offwhite": 58, "natural": 59, "cinza": 60, "castor": 61 },
};

// Nomes da tabela que estão escritos de outro jeito
const APELIDOS_COLECAO = {
  "pinpoint": "pimpoint", "pinpoint plus": "pimpoint plus",
  "bk prestige": "prestige bk", "madrid": "madrid bk", "bonna bk": "bonna",
};

const normalizarAmostra = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// "img/amostras/12.jpg" para a coleção e cor escolhidas, ou "" se não houver foto
function amostraDoTecido(colecao, cor) {
  let c = normalizarAmostra(colecao).replace(/\s+/g, " ");
  if (c.startsWith("double vision")) c = "double vision";
  c = APELIDOS_COLECAO[c] || c;
  const cores = AMOSTRAS_TECIDOS[c];
  if (!cores || !cor) return "";
  const codigo = (String(cor).match(/^\d+/) || [])[0];
  let chave = codigo || normalizarAmostra(cor).replace(/[^a-z0-9]/g, "");
  if (chave === "nature") chave = "natural";
  const n = cores[chave];
  return n ? `img/amostras/${String(n).padStart(2, "0")}.jpg` : "";
}
