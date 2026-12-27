/* Maceió 2027: desenhos em SVG. A pessoa p1 é a vela amarela com bandeirola; a p2, a vermelha com o círculo. */
(function (raiz) {
  'use strict';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ICONES = {
    hoje: '<path d="M14 2 13 17q-6 1-11-2 3-9 12-13zM2 19h20v3H2z"/>',
    feed: '<path fill-rule="evenodd" d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3.5 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5.5 18l4.5-6 3 3.5 2-2 3.5 4.5z"/>',
    placar: '<path d="M9 3h6v18H9zM2 10h6v11H2zM16 13h6v8h-6z"/>',
    corpo: '<path d="M12 2a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM6 22v-6a6 6 0 0 1 12 0v6z"/>',
    ajustes: '<path fill-rule="evenodd" d="M12 5.2a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 0 0 0-13.6zm0 3.9a2.9 2.9 0 1 1 0 5.8 2.9 2.9 0 0 1 0-5.8z"/><path d="M10.2 1h3.6v5h-3.6zM10.2 18h3.6v5h-3.6zM1 10.2h5v3.6H1zM18 10.2h5v3.6h-5z"/><path transform="rotate(45 12 12)" d="M10.2 1h3.6v5h-3.6zM10.2 18h3.6v5h-3.6zM1 10.2h5v3.6H1zM18 10.2h5v3.6h-5z"/>',
    treino: '<path d="M1 9h3v6H1zM5 6h3v12H5zM8 10.5h8v3H8zM16 6h3v12h-3zM20 9h3v6h-3z"/>',
    camera: '<path fill-rule="evenodd" d="M8 4h8l1.5 3H21a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3.5zm4 5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z"/>',
    coracao: '<path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 4-3 7-10 13z"/>',
    certo: '<path d="M4 12.5l3-3 3.5 3.5L17 6l3 3-9.5 9.5z"/>',
    fechar: '<path d="M6.5 4 12 9.5 17.5 4 20 6.5 14.5 12 20 17.5 17.5 20 12 14.5 6.5 20 4 17.5 9.5 12 4 6.5z"/>',
    antes: '<path d="M15.5 3 18 5.5 11.5 12l6.5 6.5-2.5 2.5L6.5 12z"/>',
    depois: '<path d="M8.5 3 6 5.5 12.5 12 6 18.5 8.5 21l9-9z"/>',
    arrastar: '<path d="M9 5v14l-7-7zM15 5v14l7-7z"/>',
  };
  const icone = (nome, tam = 24) => `<svg aria-hidden="true" width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="currentColor">${ICONES[nome]}</svg>`;

  const VELAS = {
    p1: '<path fill="var(--p1)" d="M14 2 13 17q-6 1-11-2 3-9 12-13z"/><path fill="var(--tinta)" d="M2 19h20v3H2zM13 19l1-19h1l-1 19zM15 0l6 2-6 2z"/>',
    p2: '<path fill="var(--p2)" d="M14 2 13 17q-6 1-11-2 3-9 12-13z"/><circle cx="10" cy="11" r="2" fill="#fff"/><path fill="var(--tinta)" d="M2 19h20v3H2zM13 19l1-17h1l-1 17z"/>',
  };
  const vela = (pessoa, tam = 22) => `<svg aria-hidden="true" width="${tam}" height="${tam}" viewBox="0 0 24 24">${VELAS[pessoa]}</svg>`;

  /* Um casco com a vela de quem treinou: amarela à esquerda, vermelha à direita. */
  const velas = (tam, p1, p2) => `<svg aria-hidden="true" width="${tam}" height="${Math.round(tam * 24 / 26)}" viewBox="0 0 26 24"><path fill="var(--tinta)" d="M2 20h22v3H2zM12.2 2h1.6v18h-1.6z"/>${
    p1 ? '<path fill="var(--p1)" d="M11.4 3v15H2.5q1-9 8.9-15z"/>' : ''}${
    p2 ? '<path fill="var(--p2)" d="M14.6 3v15h8.9q-1-9-8.9-15z"/><circle cx="18.3" cy="13.5" r="1.9" fill="#fff"/>' : ''}</svg>`;

  /* A onda repete a cada 130: o desenho sobra uma repetição para a direita e desliza esse tanto, sem emenda (estilo.css, "mare"). */
  const onda = '<svg class="onda" aria-hidden="true" viewBox="0 0 390 24" preserveAspectRatio="none"><path class="mare" fill="var(--mar)" d="M0 0h520v10q-32.5 14-65 0t-65 0-65 0-65 0-65 0-65 0-65 0-65 0z"/></svg>';

  /* ---------- a regata ----------
     Quem lidera vai na raia de cima e mais perto da praia; os dois avançam com o tempo de competição.
     A distância cresce com a diferença, dentro do que cabe: o número exato está escrito na vela. */
  const RAIAS = [22, 106]; // de cima (mais longe) e de baixo: a vela de baixo só encosta no casco de cima, nunca no número
  function posicoes({ p1, p2, lider, fracao }) {
    const f = Math.max(0, Math.min(1, fracao || 0));
    const frente = 118 + 80 * f;
    // Empate é lado a lado: mesma distância da praia, cada um na sua raia.
    if (!lider) return { p1: [frente, RAIAS[0]], p2: [frente, RAIAS[1]] };
    // A raiz deixa 1 ponto visível (10) sem que 100 pontos saiam da tela (100).
    const atras = frente - Math.min(118, 10 * Math.sqrt(Math.abs(p1 - p2)));
    return lider === 'p1' ? { p1: [frente, RAIAS[0]], p2: [atras, RAIAS[1]] } : { p1: [atras, RAIAS[1]], p2: [frente, RAIAS[0]] };
  }

  const nomeNaVela = (nome) => (nome.length > 8 ? nome.slice(0, 7) + '.' : nome);
  const tamanhoDoNome = (nome) => (nome.length <= 5 ? 16 : nome.length <= 6 ? 14 : 12);

  function barco(pessoa, [x, y], nome, pontos) {
    const curto = nomeNaVela(nome);
    const cor = pessoa === 'p1' ? 'var(--tinta)' : '#fff';
    const detalhe = pessoa === 'p1'
      ? '<path d="M60 112 65.5-10h2L63 112zM67-10l16 5-16 5z"/>'
      : '<path d="M60 112 65 0h2l-4 112z"/>';
    // O grupo de fora leva a jangada ao lugar (e desliza quando o placar muda); o de dentro só balança no mar.
    return `<g class="barco" data-anima="barco-${pessoa}" data-transform="translate(${x.toFixed(1)}px, ${y}px) scale(0.78)">
      <rect class="rastro" x="-40" y="115" width="32" height="4" rx="2" fill="#fff"/><g class="balanco ${pessoa}">${detalhe}
      <path d="M9 112h82a5 5 0 0 1 0 10H9a5 5 0 0 1 0-10z"/>
      <path fill="var(--${pessoa})" d="M66 4l-4 100q-32 8-60-8Q20 40 66 4z"/>
      ${pessoa === 'p2' ? '<circle cx="50" cy="40" r="7" fill="#fff"/>' : ''}
      <text class="barco-nome" x="42" y="66" font-size="${tamanhoDoNome(curto)}" fill="${cor}">${esc(curto)}</text>
      <text x="37" y="96" font-size="28" fill="${cor}" data-conta="barco-${pessoa}">${pontos}</text></g></g>`;
  }

  function cena({ p1, p2, lider, fracao, nomes, viagem }) {
    const pos = posicoes({ p1, p2, lider, fracao });
    const barcos = { p1: barco('p1', pos.p1, nomes.p1, p1), p2: barco('p2', pos.p2, nomes.p2, p2) };
    const ordem = lider === 'p2' ? ['p2', 'p1'] : ['p1', 'p2']; // quem está na raia de cima é desenhado antes
    return `<svg class="cena" role="img" aria-label="${esc(`Corrida de jangadas até a praia: ${nomes.p1} com ${p1} pontos, ${nomes.p2} com ${p2} pontos`)}" viewBox="0 0 390 240">
      <path fill="#fff" d="M0 200h390v40H0z"/><path fill="var(--mar)" d="M0 0h390v212H0z"/>
      <path class="mare lenta" fill="var(--raso)" d="M0 198q32.5-12 65 0t65 0 65 0 65 0 65 0 65 0 65 0 65 0v26q-32.5 14-65 0t-65 0-65 0-65 0-65 0-65 0-65 0-65 0z"/>
      <path fill="#fff" d="M390 24Q322 48 312 112q-8 64-40 128h118z"/>
      <path class="espuma" fill="#fff" d="M22 96h30v4H22z"/><path class="espuma" fill="#fff" d="M228 178h36v4h-36z"/><path class="espuma" fill="#fff" d="M268 92h26v4h-26z"/>
      <path d="M348 128q-5-30-1-56h5q-3 28 4 56z"/>
      <path class="palma" fill="#0B6E63" d="M350 73q-20-14-30 8 16-10 30-8zm0 0q-14-26-30-18 20 0 30 18zm0 0q2-26 16-32-8 16-16 32zm0 0q18-20 36-14-18 2-36 14zm0 0q22-6 32 14-14-12-32-14z"/>
      <text class="cena-lugar" x="382" y="158" text-anchor="end">Maceió</text>
      <text class="cena-data" x="382" y="174" text-anchor="end">${esc(viagem)}</text>
      ${ordem.map((p) => barcos[p]).join('')}</svg>`;
  }

  const api = { esc, icone, vela, velas, onda, cena, posicoes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Desenhos = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
