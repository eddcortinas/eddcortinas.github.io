/* =========================================================
   EDD Cortinas — decoração de Natal (neve, luzes e topo azul-noite)
   Sai sozinha do ar depois do dia definido em NATAL_ATE.
   Para tirar antes: apague as linhas de natal.css e natal.js do <head>.
   ========================================================= */
(() => {
  const NATAL_ATE = new Date(2027, 0, 7); // até 6 de janeiro (Dia de Reis), inclusive
  if (new Date() >= NATAL_ATE) return;

  document.documentElement.classList.add("natal");
  const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- Cordão de luzes embaixo do cabeçalho ---------- */
  function criarLuzes() {
    const header = document.querySelector(".header");
    if (!header) return;
    const VAO = 160; // largura de cada curva do fio
    const cores = ["#E5383B", "#FFC84A", "#3FA66B", "#F7893A"];
    // Pontos sobre a curva M0,2 Q80,30 160,2
    const pontos = [0.125, 0.375, 0.625, 0.875].map((t) => ({
      x: VAO * t,
      y: 2 + 56 * t * (1 - t),
    }));
    let svg = "";
    for (let i = 0; i < 16; i++) {
      const x0 = i * VAO;
      svg += `<path class="natal-luzes__fio" d="M${x0},2 q80,28 160,0"/>`;
      pontos.forEach((p, j) => {
        svg += `<g class="natal-luz natal-luz--${j}" transform="translate(${x0 + p.x} ${p.y})" fill="${cores[j]}">` +
          `<circle class="natal-luz__brilho" cy="8" r="9"/><rect x="-2" y="-1" width="4" height="4" fill="#24365f"/>` +
          `<path d="M0,2.5C4.5,5 4.5,10 0,14.5C-4.5,10-4.5,5 0,2.5Z"/></g>`;
      });
    }
    const luzes = document.createElement("div");
    luzes.className = "natal-luzes";
    luzes.setAttribute("aria-hidden", "true");
    luzes.innerHTML = `<svg width="${16 * VAO}" height="40">${svg}</svg>`;
    header.append(luzes);
  }

  /* ---------- Topo da página inicial: saudação, pinheiros e neve no chão ---------- */
  function decorarTopo() {
    const hero = document.querySelector(".hero:not(.hero--modelo)");
    if (!hero) return;
    const texto = hero.querySelector(".hero__text");

    const saudacao = document.createElement("p");
    saudacao.className = "natal-saudacao";
    saudacao.textContent = "Feliz Natal e boas festas!";
    texto.prepend(saudacao);

    const pinheiro = (x, y, s) =>
      `<path transform="translate(${x} ${y}) scale(${s})" d="M0-100 22-64H12L34-32H20L44 4H-44L-20-32H-34L-12-64H-22Z"/>`;
    const chao = document.createElement("div");
    chao.className = "natal-chao";
    chao.setAttribute("aria-hidden", "true");
    chao.innerHTML =
      `<svg viewBox="0 0 1440 150" preserveAspectRatio="xMidYMax slice">` +
      `<g fill="#1c3478">${pinheiro(60, 112, 0.95)}${pinheiro(128, 116, 0.65)}${pinheiro(560, 118, 0.6)}${pinheiro(622, 122, 0.85)}${pinheiro(690, 122, 0.55)}${pinheiro(1290, 112, 0.7)}${pinheiro(1364, 112, 1)}</g>` +
      `<path fill="#c9d4ee" d="M0,104C190,72 380,132 640,112S1120,74 1440,108V150H0Z"/>` +
      `<path class="natal-chao__frente" d="M0,126C260,98 470,146 760,130S1210,104 1440,130V151H0Z"/></svg>`;
    hero.append(chao);
  }

  /* ---------- Neve caindo ---------- */
  function nevar() {
    const canvas = document.createElement("canvas");
    canvas.className = "natal-neve";
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);
    const ctx = canvas.getContext("2d");
    let largura, altura, flocos = [], quadro = 0, anterior = 0;

    const novoFloco = (y) => {
      const r = 1.4 + Math.random() ** 2 * 3.4;
      return {
        x: Math.random() * largura, y, r,
        queda: 16 + r * 11,            // px por segundo: os maiores caem mais rápido
        balanco: 8 + Math.random() * 18,
        fase: Math.random() * 6.28,
        ritmo: 0.4 + Math.random() * 0.6,
      };
    };

    function ajustar() {
      const w = window.innerWidth, h = window.innerHeight;
      // No celular a barra do navegador muda a altura ao rolar: não reinicia a neve por isso
      const mudouLargura = w !== largura;
      largura = w;
      altura = h;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (mudouLargura) {
        const total = Math.round(Math.min(90, Math.max(34, w / 15)));
        flocos = Array.from({ length: total }, () => novoFloco(Math.random() * h));
      }
    }

    function desenhar(agora) {
      const dt = Math.min((agora - anterior) / 1000, 0.05);
      anterior = agora;
      ctx.clearRect(0, 0, largura, altura);
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "rgba(92, 122, 190, .5)"; // contorno: a neve aparece também no fundo claro
      ctx.lineWidth = 0.9;
      for (const f of flocos) {
        f.y += f.queda * dt;
        f.fase += f.ritmo * dt;
        if (f.y > altura + 8) Object.assign(f, novoFloco(-8));
        ctx.beginPath();
        ctx.arc(f.x + Math.sin(f.fase) * f.balanco, f.y, f.r, 0, 6.2832);
        ctx.fill();
        ctx.stroke();
      }
      quadro = requestAnimationFrame(desenhar);
    }

    function ligarOuDesligar() {
      cancelAnimationFrame(quadro);
      ctx.clearRect(0, 0, largura, altura);
      if (semMovimento.matches) return;
      anterior = performance.now();
      quadro = requestAnimationFrame(desenhar);
    }

    ajustar();
    window.addEventListener("resize", ajustar);
    semMovimento.addEventListener("change", ligarOuDesligar);
    ligarOuDesligar();
  }

  document.addEventListener("DOMContentLoaded", () => {
    criarLuzes();
    decorarTopo();
    nevar();
  });
})();
