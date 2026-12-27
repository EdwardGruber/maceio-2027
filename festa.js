/* Maceió 2027: a festa. Por uns segundos caem velinhas e confete, com uma faixa dizendo o motivo.
   É só enfeite: nada depende dela, não segura toque nenhum e some sozinha. Quem pediu menos movimento vê só a faixa. */
(function (raiz) {
  'use strict';
  const CORES = { p1: ['#FFC61A', '#FFC61A', '#FFC61A', '#6FDCCB', '#FFFFFF', '#D1351B'], p2: ['#D1351B', '#D1351B', '#D1351B', '#6FDCCB', '#FFFFFF', '#FFC61A'] };
  const DURA = 3200; // ms de queda; a faixa fica um pouco mais
  let atual = null;
  /* Região viva criada na carga e deixada vazia: leitor de tela só anuncia o que muda numa região que já estava lá. */
  const voz = document.createElement('div');
  voz.className = 'festa-voz';
  voz.setAttribute('role', 'status');
  const porVoz = () => { if (!voz.isConnected && document.body) document.body.append(voz); };
  if (document.body) porVoz(); else document.addEventListener('DOMContentLoaded', porVoz);

  function parar() {
    if (!atual) return;
    cancelAnimationFrame(atual.quadro);
    clearTimeout(atual.fim);
    atual.faixa.remove();
    voz.textContent = '';
    if (atual.tela) atual.tela.remove();
    atual = null;
  }

  /* Vela de jangada, como a do placar: a ponta em cima e a barriga para um lado. */
  function vela(c, t) {
    c.beginPath();
    c.moveTo(t * 0.35, -t);
    c.lineTo(t * 0.25, t * 0.7);
    c.quadraticCurveTo(-t * 0.4, t * 0.85, -t * 0.8, t * 0.5);
    c.quadraticCurveTo(-t * 0.5, -t * 0.4, t * 0.35, -t);
    c.fill();
  }

  function cair(tela, cores) {
    const escala = Math.min(2, raiz.devicePixelRatio || 1);
    const l = raiz.innerWidth;
    const a = raiz.innerHeight;
    tela.width = Math.round(l * escala);
    tela.height = Math.round(a * escala);
    const c = tela.getContext('2d');
    const sorte = (de, ate) => de + Math.random() * (ate - de);
    const quantos = Math.round(Math.min(90, Math.max(50, l / 6)));
    const pecas = Array.from({ length: quantos }, (_, i) => ({
      x: sorte(0, l), y: sorte(-a * 0.7, -20), vy: sorte(190, 380), vx: sorte(-30, 30), balanco: sorte(0, 6.3), giro: sorte(0, 6.3), vg: sorte(-4, 4),
      t: sorte(6, 11), cor: cores[i % cores.length], vela: i % 3 === 0,
    }));
    const inicio = performance.now();
    let antes = inicio;
    function quadro(agora) {
      const passou = agora - inicio;
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      c.setTransform(escala, 0, 0, escala, 0, 0);
      c.clearRect(0, 0, l, a);
      c.globalAlpha = Math.max(0, Math.min(1, (DURA - passou) / 600));
      pecas.forEach((p) => {
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(passou / 380 + p.balanco) * 40) * dt;
        p.giro += p.vg * dt;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.vela ? Math.sin(p.giro) * 0.5 : p.giro);
        c.fillStyle = p.cor;
        if (p.vela) vela(c, p.t * 1.5);
        else c.fillRect(-p.t / 2, -p.t / 4, p.t, p.t / 2);
        c.restore();
      });
      if (atual && passou < DURA) atual.quadro = requestAnimationFrame(quadro);
    }
    return requestAnimationFrame(quadro);
  }

  /* `pessoa` ('p1' ou 'p2') dá a cor da faixa e do confete: é a vela de quem festeja. */
  function soltar({ titulo, linha, pessoa }) {
    parar();
    const quem = pessoa === 'p2' ? 'p2' : 'p1';
    const faixa = document.createElement('div');
    faixa.className = `festa ${quem}`;
    faixa.setAttribute('aria-hidden', 'true');
    const p = document.createElement('p');
    const b = document.createElement('b');
    const s = document.createElement('span');
    b.textContent = titulo;
    s.textContent = linha || '';
    p.append(b, s);
    faixa.append(p);
    document.body.append(faixa);
    porVoz();
    voz.textContent = [titulo, linha].filter(Boolean).join(' ');
    atual = { faixa, tela: null, quadro: 0, fim: setTimeout(parar, DURA + 600) };
    if (raiz.matchMedia && raiz.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tela = document.createElement('canvas');
    tela.className = 'festa-tela';
    tela.setAttribute('aria-hidden', 'true');
    document.body.append(tela);
    atual.tela = tela;
    atual.quadro = cair(tela, CORES[quem]);
  }

  raiz.Festa = { soltar, parar };
})(globalThis);
