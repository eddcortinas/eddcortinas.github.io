/* =========================================================
   EDD Cortinas — decoração de Ano Novo (fogos, confete, luzes e topo azul-noite)
   Sai sozinha do ar depois do dia definido em ANO_NOVO_ATE.
   Para tirar antes: apague as linhas de ano-novo.css e ano-novo.js do <head>.
   ========================================================= */
(() => {
  const ANO_NOVO_ATE = new Date("2027-01-08T00:00:00-03:00"); // até 7 de janeiro, inclusive (hora de Fortaleza)
  if (new Date() >= ANO_NOVO_ATE) return;

  document.documentElement.classList.add("ano-novo");
  const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)");
  const sorteio = (min, max) => min + Math.random() * (max - min);
  const umDe = (lista) => lista[Math.floor(Math.random() * lista.length)];

  /* ---------- Cordão de luzes embaixo do cabeçalho ---------- */
  function criarLuzes() {
    const header = document.querySelector(".header");
    if (!header) return;
    const VAO = 160; // largura de cada curva do fio
    const cores = ["#FFC84A", "#FFF1C9", "#F7A867", "#FFE08A"];
    // Pontos sobre a curva M0,2 Q80,30 160,2
    const pontos = [0.125, 0.375, 0.625, 0.875].map((t) => ({
      x: VAO * t,
      y: 2 + 56 * t * (1 - t),
    }));
    let svg = "";
    for (let i = 0; i < 16; i++) {
      const x0 = i * VAO;
      svg += `<path class="ano-novo-luzes__fio" d="M${x0},2 q80,28 160,0"/>`;
      pontos.forEach((p, j) => {
        svg += `<g class="ano-novo-luz ano-novo-luz--${j}" transform="translate(${x0 + p.x} ${p.y})" fill="${cores[j]}">` +
          `<circle class="ano-novo-luz__brilho" cy="8" r="9"/><rect x="-2" y="-1" width="4" height="4" fill="#24365f"/>` +
          `<circle cy="8" r="5" stroke="#c98a1b" stroke-width=".7"/></g>`;
      });
    }
    const luzes = document.createElement("div");
    luzes.className = "ano-novo-luzes";
    luzes.setAttribute("aria-hidden", "true");
    luzes.innerHTML = `<svg width="${16 * VAO}" height="40">${svg}</svg>`;
    header.append(luzes);
  }

  /* ---------- Topo da página inicial: saudação, cidade à noite e fogos ---------- */
  function decorarTopo() {
    const hero = document.querySelector(".hero:not(.hero--modelo)");
    if (!hero) return;

    const saudacao = document.createElement("p");
    saudacao.className = "ano-novo-saudacao";
    saudacao.textContent = "Feliz Ano Novo! Que 2027 seja cheio de luz.";
    hero.querySelector(".hero__text").prepend(saudacao);

    // Prédios: [x, largura, altura]; algumas janelas ficam acesas
    const predios = [
      [0, 62, 74], [66, 44, 104], [114, 70, 58], [188, 48, 88], [240, 76, 50], [320, 46, 76],
      [370, 64, 46], [438, 50, 92], [492, 72, 62], [568, 46, 108], [618, 66, 70], [688, 50, 48],
      [742, 70, 84], [816, 46, 60], [866, 66, 98], [936, 52, 54], [992, 70, 78], [1066, 46, 112],
      [1116, 72, 64], [1192, 50, 90], [1246, 66, 52], [1316, 48, 100], [1368, 72, 72],
    ];
    let cidade = "", janelas = "";
    predios.forEach(([x, l, a], i) => {
      cidade += `M${x},150V${150 - a}h${l}V150Z`;
      for (let c = 0; c * 13 + 15 < l; c++) {
        for (let n = 0; n * 15 + 18 < a; n++) {
          if ((i * 7 + c * 5 + n * 3) % 4 === 0) janelas += `M${x + 8 + c * 13},${150 - a + 9 + n * 15}h5v7h-5Z`;
        }
      }
    });
    const chao = document.createElement("div");
    chao.className = "ano-novo-chao";
    chao.setAttribute("aria-hidden", "true");
    chao.innerHTML =
      `<svg viewBox="0 0 1440 150" preserveAspectRatio="xMidYMax slice">` +
      `<path fill="#0a1a4c" d="${cidade}"/><path fill="#FFC84A" opacity=".75" d="${janelas}"/>` +
      `<path class="ano-novo-chao__frente" d="M0,126C260,98 470,146 760,130S1210,104 1440,130V151H0Z"/></svg>`;
    hero.prepend(chao);
    soltarFogos(hero);
  }

  /* ---------- Tela de desenho que acompanha o tamanho do elemento ---------- */
  function criarTela(classe, pai, aoMudarLargura) {
    const canvas = document.createElement("canvas");
    canvas.className = classe;
    canvas.setAttribute("aria-hidden", "true");
    pai.prepend(canvas);
    const tela = { canvas, ctx: canvas.getContext("2d"), largura: 0, altura: 0 };
    tela.ajustar = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w === tela.largura && h === tela.altura) return;
      // No celular a barra do navegador muda a altura ao rolar: não reinicia por isso
      const mudouLargura = w !== tela.largura;
      tela.largura = w;
      tela.altura = h;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      tela.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (mudouLargura) aoMudarLargura(tela);
    };
    tela.ajustar();
    return tela;
  }

  /* ---------- Repete o desenho enquanto o elemento aparece na tela ---------- */
  function animar(tela, desenhar, parado) {
    let quadro = 0, anterior = 0, visivel = true;
    const passo = (agora) => {
      const dt = Math.min(Math.max(agora - anterior, 0) / 1000, 0.05);
      anterior = agora;
      tela.ctx.clearRect(0, 0, tela.largura, tela.altura);
      desenhar(dt);
      quadro = requestAnimationFrame(passo);
    };
    const ligarOuDesligar = () => {
      cancelAnimationFrame(quadro);
      tela.ctx.clearRect(0, 0, tela.largura, tela.altura);
      if (semMovimento.matches) return parado();
      if (!visivel) return;
      anterior = performance.now();
      quadro = requestAnimationFrame(passo);
    };
    new ResizeObserver(() => {
      tela.ajustar();
      if (semMovimento.matches) ligarOuDesligar();
    }).observe(tela.canvas);
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting === visivel) return;
      visivel = e.isIntersecting;
      ligarOuDesligar();
    }).observe(tela.canvas);
    semMovimento.addEventListener("change", ligarOuDesligar);
    ligarOuDesligar();
  }

  /* ---------- Fogos de artifício ---------- */
  function soltarFogos(hero) {
    const CORES = ["#FFC84A", "#FFE9B0", "#F7893A", "#8FB4FF", "#FF7D8A"];
    const QUEDA = 42; // gravidade, em px por segundo²
    let foguetes = [], fagulhas = [], espera = 0;
    const tela = criarTela("ano-novo-fogos", hero, () => { foguetes = []; fagulhas = []; espera = 0; });
    const { ctx } = tela;

    function estourar(x, y, cor) {
      const alcance = Math.min(190, Math.max(105, tela.largura * 0.13)) * sorteio(0.75, 1.1);
      const total = tela.largura < 700 ? 44 : 64;
      for (let i = 0; i < total; i++) {
        const angulo = (i / total) * 6.2832 + sorteio(-0.05, 0.05);
        const forca = alcance * (i % 2 ? sorteio(0.9, 1) : sorteio(0.45, 0.7));
        fagulhas.push({
          x, y, vx: Math.cos(angulo) * forca, vy: Math.sin(angulo) * forca,
          cor: i % 2 ? cor : "#FFF3D6", idade: 0, vida: sorteio(1.5, 2.2),
        });
      }
    }

    // Posição da fagulha: abre rápido, freia e cai devagar
    const onde = (f, t) => {
      const abertura = 1 - Math.exp(-2.6 * t);
      return [f.x + f.vx * abertura, f.y + f.vy * abertura + (QUEDA * t * t) / 2];
    };

    function desenharFagulhas() {
      const forca = tela.largura > 860 ? 0.85 : 0.6; // no celular ficam atrás do texto: mais suaves
      ctx.lineCap = "round";
      for (const f of fagulhas) {
        const resto = 1 - f.idade / f.vida;
        ctx.globalAlpha = Math.min(1, resto * 1.5) * forca;
        ctx.strokeStyle = f.cor;
        ctx.lineWidth = 0.8 + resto * 1.4;
        ctx.beginPath();
        ctx.moveTo(...onde(f, Math.max(0, f.idade - 0.16)));
        ctx.lineTo(...onde(f, f.idade));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function desenhar(dt) {
      espera -= dt;
      if (espera <= 0) {
        const y = tela.altura - 60;
        const alvo = sorteio(110, Math.min(tela.altura * 0.45, 360));
        // No computador, quase todos estouram nos vãos ao redor do texto e da foto
        const faixa = tela.largura > 860 ? umDe([[0.02, 0.12], [0.45, 0.54], [0.89, 0.98], [0.02, 0.54]]) : [0.05, 0.95];
        foguetes.push({ x: sorteio(...faixa) * tela.largura, y, alvo, cor: umDe(CORES) });
        espera = tela.largura < 700 ? sorteio(1.1, 2) : sorteio(0.6, 1.3);
      }
      ctx.lineCap = "round";
      ctx.lineWidth = 2;
      foguetes = foguetes.filter((r) => {
        r.y -= Math.max(130, (r.y - r.alvo) * 2.2) * dt;
        if (r.y <= r.alvo) {
          estourar(r.x, r.y, r.cor);
          return false;
        }
        const rastro = ctx.createLinearGradient(0, r.y, 0, r.y + 34);
        rastro.addColorStop(0, "#FFE9B0");
        rastro.addColorStop(1, "rgba(255, 200, 74, 0)");
        ctx.strokeStyle = rastro;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x, r.y + 34);
        ctx.stroke();
        return true;
      });
      fagulhas = fagulhas.filter((f) => (f.idade += dt) < f.vida);
      desenharFagulhas();
    }

    // Quem pediu menos movimento no aparelho vê os fogos parados no céu
    function parado() {
      foguetes = [];
      fagulhas = [];
      [[0.07, 190], [0.46, 150], [0.94, 230]].forEach(([x, y], i) => estourar(x * tela.largura, y, CORES[i]));
      fagulhas.forEach((f) => { f.idade = 0.7; });
      desenharFagulhas();
      fagulhas = [];
    }

    animar(tela, desenhar, parado);
  }

  /* ---------- Confete dourado caindo ---------- */
  function soltarConfete() {
    const CORES = ["#FFC84A", "#E0A526", "#F7893A", "#FFE08A", "#8FA9E6"];
    let confetes = [];
    const novo = (tela, y) => ({
      x: Math.random() * tela.largura, y,
      l: sorteio(4, 7), a: sorteio(7, 11), cor: umDe(CORES),
      queda: sorteio(28, 58), // px por segundo
      balanco: sorteio(8, 24), fase: sorteio(0, 6.28), ritmo: sorteio(0.6, 1.4),
      giro: sorteio(0, 6.28), rodopio: sorteio(-1.4, 1.4),
    });
    const tela = criarTela("ano-novo-confete", document.body, (t) => {
      const total = Math.round(Math.min(46, Math.max(18, t.largura / 30)));
      confetes = Array.from({ length: total }, () => novo(t, Math.random() * t.altura));
    });
    const { ctx } = tela;

    function desenhar(dt) {
      for (const c of confetes) {
        c.y += c.queda * dt;
        c.fase += c.ritmo * dt;
        c.giro += c.rodopio * dt;
        if (c.y > tela.altura + 12) Object.assign(c, novo(tela, -12));
        ctx.save();
        ctx.translate(c.x + Math.sin(c.fase) * c.balanco, c.y);
        ctx.rotate(c.giro);
        ctx.scale(1, Math.cos(c.fase * 2.2)); // vira no ar, como papel
        ctx.fillStyle = c.cor;
        ctx.fillRect(-c.l / 2, -c.a / 2, c.l, c.a);
        ctx.restore();
      }
    }

    animar(tela, desenhar, () => {});
  }

  document.addEventListener("DOMContentLoaded", () => {
    criarLuzes();
    decorarTopo();
    soltarConfete();
  });
})();
