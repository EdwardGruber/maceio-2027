/* Exercícios: barra, elástico e corrida. Formato em boneco.js. */
(function (raiz) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./boneco.js') : raiz.Boneco;
  const { L, COR, rad, soma, vezes, dist, ponto, limite, curva, bola, fuso, banco } = B.pecas;

  const ROXO = '#7A3FF2';
  const AREIA2 = '#E3CC92'; // marcas na areia
  const ALCANCE = L.braco + L.antebraco - 0.3;
  const sen = (g) => Math.sin(rad(g));
  const cos = (g) => Math.cos(rad(g));
  /* Elástico: uma tira reta de `a` a `b`, que afina quanto mais estica; `curto` é o comprimento em que tem a largura cheia. */
  const elastico = (a, b, curto) => { const r = limite(3.1 * Math.sqrt(curto / dist(a, b)), 1.7, 3.1); return fuso(a, r, b, r, ROXO); };
  /* O elástico pisado: aparece por baixo do tênis de perto. */
  const pisado = (s, chao) => fuso([s.tornozelo[0] - 3, chao + 0.6], 2.3, [s.tornozelo[0] + 21, chao + 0.6], 2.3, ROXO);
  const sobOPe = (s, chao) => [s.tornozelo[0] + 13, chao];
  const rect = (x, y, l, a, cor) => `<path d="M${x} ${y}h${l}v${a}h${-l}z" fill="${cor}"/>`;

  /* ---------- barra vista de trás ---------- */
  const BARRA_DE_TRAS = () => rect(40, 0, 10, 58, COR.ferro2) + rect(270, 0, 10, 58, COR.ferro2) + rect(28, 54, 264, 8, COR.ferro);

  /* ---------- barra vista de lado: o corpo sobe por trás da barra, o rosto passa rente a ela ---------- */
  const barraDeLado = (b) => ({ poste: rect(b[0] - 5, 0, 10, b[1], COR.ferro2), ponta: bola(b, 4.8, COR.ferro) + bola(b, 1.8, COR.brilho) });
  /* `h` vai de 0 (pendurado, braços esticados) a 1 (queixo acima da barra). `x0` e `t0`: ombro e tronco quando pendurado. */
  function naBarra(b, h, x0, t0) {
    const tronco = curva([[0, t0], [0.5, -7], [1, -10]], h);
    const ombro = [b[0] + curva([[0, x0], [0.62, -27], [1, -23]], h), b[1] + Math.sqrt(ALCANCE * ALCANCE - x0 * x0) * (1 - h) + 3 * h];
    return { ombro, tronco, quadril: soma(ombro, vezes(ponto([0, 0], tronco, 1), -L.tronco)), pescoco: 12 - 6 * h, olhar: -8 - 2 * h, maoEm: b, abre: 42 * Math.sin(Math.PI * h) };
  }

  const BE = [155, 50]; // a barra na barra com elástico
  const DL = [156, 50]; // e na descida lenta

  /* ---------- passada: o pé no chão anda com o chão, sem escorregar ---------- */
  const PISO = 290;
  const QX = 150;
  const voltas = (x) => x - Math.floor(x);
  /* Tornozelo quando o tênis gira `a` graus em volta de um ponto da sola (`px` na medida do tênis) parado em [x, PISO]. */
  const sobreASola = (x, px, a) => [x - (px * cos(a) - 8 * sen(a)), PISO - (px * sen(a) + 8 * cos(a))];
  /* `apoio(f)` dá o pé no chão (f de 0 a `fim`), `ar` são os marcos do pé no ar: [f, x, y, pe]. */
  function passada(apoio, fim, ar) {
    const marcos = [apoio(fim - 0.03), apoio(fim)].map((q, i) => [fim - 0.03 * (1 - i), q.tornozelo[0], q.tornozelo[1], q.pe])
      .concat(ar, [apoio(0), apoio(0.03)].map((q, i) => [1 + 0.03 * i, q.tornozelo[0], q.tornozelo[1], q.pe]));
    return (fase) => {
      const f = voltas(fase);
      if (f <= fim) return apoio(f);
      return { tornozelo: [1, 2].map((k) => curva(marcos.map((m) => [m[0], m[k]]), f)), pe: curva(marcos.map((m) => [m[0], m[3]]), f) };
    };
  }
  /* Mão a partir do ombro: braço a `t` graus do prumo (para a frente) e cotovelo dobrado `d` graus. */
  const balanco = (t, d) => [L.braco * sen(t) + L.antebraco * sen(t + d), L.braco * cos(t) + L.antebraco * cos(t + d)];
  /* Marcas na areia que passam para trás: `anda` px por ciclo, três marcas por ciclo. */
  function marcas(p, anda) {
    const vao = anda / 3;
    let svg = '';
    for (let k = -1; k * vao < 340; k++) {
      const x = k * vao - voltas(p) * anda % vao + vao;
      svg += fuso([x, PISO + 8], 2, [x + 15, PISO + 8], 2, AREIA2) + fuso([x + vao / 2 + 4, PISO + 17], 1.6, [x + vao / 2 + 12, PISO + 17], 1.6, AREIA2);
    }
    return svg;
  }

  // Corrida leve: pousa com o pé quase embaixo do quadril, sai do chão com o calcanhar alto; entre um pé e outro, os dois no ar.
  const CORRE = { anda: 158, fim: 0.38 };
  const peDaCorrida = passada((f) => {
    const x = QX + 14 - CORRE.anda * f;
    const u = f / CORRE.fim;
    if (u < 0.2) { const a = -6 * (1 - u / 0.2); return { tornozelo: sobreASola(x - 7, -7, a), pe: a }; }
    const a = 48 * Math.pow(limite((u - 0.45) / 0.55, 0, 1), 1.6);
    return { tornozelo: sobreASola(x + 21, 21, a), pe: a };
  }, CORRE.fim, [[0.49, QX - 47, 252, 60], [0.57, QX - 38, 239, 52], [0.72, QX - 8, 241, 22], [0.86, QX + 17, 260, -6], [0.93, QX + 19, 272, -8]]);

  // Caminhada: calcanhar pousa à frente, o pé rola e empurra com os dedos; sempre há um pé no chão.
  const ANDA = { anda: 170, fim: 0.62 };
  const peDaCaminhada = passada((f) => {
    const x = QX + 37 - ANDA.anda * f;
    if (f < 0.12) { const a = -18 * (1 - f / 0.12); return { tornozelo: sobreASola(x - 7, -7, a), pe: a }; }
    const a = 55 * Math.pow(limite((f - 0.3) / 0.32, 0, 1), 1.5);
    return { tornozelo: sobreASola(x + 21, 21, a), pe: a };
  }, ANDA.fim, [[0.71, QX - 38, 262, 40], [0.81, QX - 2, 267, 12], [0.93, QX + 31, 273, -17]]);

  B.registrar({
    barra: {
      quem: 'ele', nome: 'Barra fixa', vista: 'costas', caixa: '0 0 320 360', chao: 345, pendurado: true,
      musculos: 'Costas (dorsal) e bíceps', carga: null,
      dicas: ['Desça os ombros antes de dobrar os braços', 'Puxe os cotovelos para baixo, peito na direção da barra', 'Desça devagar até esticar os braços'],
      erros: ['Balançar as pernas para pegar impulso', 'Subir só até a metade ou não esticar os braços embaixo'],
      forca: { dorsal: true }, ajuda: { trapezio: true, antebraco: true }, fases: { ida: 'Puxe', topo: 'Queixo acima da barra', volta: 'Desça devagar', base: 'Braços esticados' },
      tempo: { ida: 1.2, topo: 1, volta: 2.2, base: 0.7 },
      // Pendurado com o ombro junto da orelha; primeiro o ombro desce (passos), só depois o cotovelo dobra,
      // indo para baixo e um pouco para a frente, até apontar para o chão ao lado das costelas.
      // O quadril do começo fica abaixo do alcance de propósito: `pendurado` o segura com o braço esticado.
      inicio: { quadril: [160, 212], mao: [205, 58], pernas: 109.9, escapula: 7, antebraco: 4 },
      passos: [{ em: 0.14, quadril: [160, 203], escapula: 0 }, { em: 0.17, quadril: [160, 203] }, { em: 0.55, antebraco: 15 }],
      fim: { quadril: [160, 130], escapula: 0, antebraco: 7 },
      atras: BARRA_DE_TRAS,
    },
    'pendurar-ombros': {
      quem: 'ele', nome: 'Pendurar e encaixar os ombros', vista: 'costas', caixa: '12 20 297 330', chao: 345, pendurado: true,
      musculos: 'Costas: dorsal e parte de baixo do trapézio', carga: null,
      dicas: ['Braços esticados o tempo todo: só os ombros se mexem', 'Afaste os ombros das orelhas e segure 2 segundos', 'Aperte a barra com força e mantenha a barriga firme'],
      erros: ['Dobrar os cotovelos para subir', 'Balançar o corpo ou soltar os ombros de uma vez'],
      forca: { dorsal: true }, ajuda: { trapezio: true }, fases: { ida: 'Desça os ombros', topo: 'Segure 2 segundos', volta: 'Solte devagar', base: 'Braços esticados' },
      tempo: { ida: 1, topo: 2, volta: 1.5, base: 0.8 },
      // Os braços não dobram: `pendurado` mantém o corpo no alcance deles, e o corpo sobe só o que o ombro desce.
      inicio: { quadril: [160, 240], mao: [205, 58], pernas: 109.9, escapula: 11 },
      fim: { quadril: [160, 240], escapula: -4 },
      atras: BARRA_DE_TRAS,
    },
    'barra-elastico': {
      quem: 'ele', nome: 'Barra fixa com elástico', vista: 'lado', caixa: '0 0 302 332', chao: 318, punho: true,
      musculos: 'Costas (dorsal) e bíceps', carga: 'elastico',
      dicas: ['Use um banco para colocar e tirar o pé do elástico', 'Puxe os cotovelos para baixo até o queixo passar da barra', 'Desça em 3 segundos até esticar os braços'],
      erros: ['Descer rápido e quicar no elástico', 'Parar no meio: estique os braços em toda repetição'],
      forca: { dorsal: true, biceps: true }, ajuda: { antebraco: true }, fases: { ida: 'Puxe', topo: 'Queixo acima da barra', volta: 'Desça em 3 segundos', base: 'Braços esticados' },
      tempo: { ida: 1.2, topo: 0.8, volta: 3, base: 0.7 },
      // O elástico sai do meio da barra, desce pela frente do corpo (por trás da cabeça, no desenho) e dá a volta por baixo
      // dos pés: as pernas ficam esticadas e um pouco à frente. Embaixo ele está esticado e fino; em cima, curto e grosso.
      pose: (p) => {
        const c = naBarra(BE, p, -10, 1);
        const dx = 34 - 4 * p;
        return Object.assign(c, { tornozelo: soma(c.quadril, [dx, Math.sqrt(109.4 * 109.4 - dx * dx)]), pe: -12 });
      },
      atras: (s) => barraDeLado(BE).poste + elastico(soma(BE, [3, 1]), soma(s.tornozelo, [8 * cos(-12) - 9 * sen(-12), 8 * sen(-12) + 9 * cos(-12)]), 150),
      frente: (s) => { const a = (x) => soma(s.tornozelo, [x * cos(-12) - 9.5 * sen(-12), x * sen(-12) + 9.5 * cos(-12)]); return fuso(a(-1), 2.3, a(17), 2.3, ROXO) + barraDeLado(BE).ponta; },
    },
    'descida-lenta': {
      quem: 'ele', nome: 'Descida lenta na barra', vista: 'lado', caixa: '0 0 300 316', chao: 300, punho: true,
      musculos: 'Costas (dorsal) e bíceps', carga: null,
      dicas: ['Suba no banco até o queixo passar da barra, sem puxar', 'Tire os pés e desça contando de 3 a 5 segundos', 'Embaixo, estique os braços e volte a subir pelo banco'],
      erros: ['Despencar no final em vez de frear até esticar os braços', 'Tentar subir puxando: a subida é com as pernas'],
      forca: { dorsal: true, biceps: true }, ajuda: { antebraco: true },
      fases: { ida: 'Desça devagar, suba pelo banco', topo: 'Queixo acima da barra', desce: 'Desça devagar', base: 'Braços esticados', volta: 'Suba com as pernas' },
      faseEm: (p) => (p < 0.067 || p > 0.985 ? 'topo' : p < 0.6 ? 'desce' : p < 0.667 ? 'base' : 'volta'),
      tempo: { ciclo: 9 },
      // Um ciclo: em pé no banco com o queixo acima da barra; os pés saem do banco; desce em 4 s até esticar os braços;
      // os pés voltam ao banco e as pernas levam o corpo para cima (os braços só acompanham).
      pose: (p) => {
        const c = naBarra(DL, curva([[0, 1], [0.155, 1], [0.2, 0.9], [0.555, 0.1], [0.6, 0], [0.83, 0], [1, 1]], p), -8, -1);
        const noBanco = [DL[0] + 36, DL[1] + 172];
        const suave = (x) => 0.5 - Math.cos(Math.PI * limite(x, 0, 1)) / 2;
        const sai = suave(curva([[0.067, 0], [0.155, 1]], p)); // os pés saem do banco para trás
        const volta = curva([[0.667, 0], [0.81, 1]], p); // e voltam: passam por baixo do quadril, o joelho sobe e o pé pousa
        if (p < 0.5) { const solto = soma(c.quadril, [-44, 80]); return Object.assign(c, { p, tornozelo: [noBanco[0] + (solto[0] - noBanco[0]) * sai, noBanco[1] + (solto[1] - noBanco[1]) * sai - 7 * Math.sin(Math.PI * sai)], pe: 25 * sai }); }
        if (volta >= 1) return Object.assign(c, { p, tornozelo: noBanco, pe: 0 });
        const passo = [[0, -44, 80, 25], [0.35, -16, 80, 6], [0.62, 2, 33, -25], [0.85, 30, 16, -8], [1, noBanco[0] - c.quadril[0], noBanco[1] - c.quadril[1], 0]];
        const em = (k) => curva(passo.map((m) => [m[0], m[k]]), volta);
        return Object.assign(c, { p, tornozelo: soma(c.quadril, [em(1), em(2)]), pe: em(3) });
      },
      atras: () => barraDeLado(DL).poste + banco(DL[0] + 69, DL[1] + 180, 300),
      frente: () => barraDeLado(DL).ponta,
    },
    'agachamento-elastico': {
      quem: 'ele', nome: 'Agachamento com elástico', vista: 'lado', caixa: '30 36 256 270', chao: 290, punho: true,
      musculos: 'Coxas (quadríceps) e glúteo', carga: 'elastico',
      dicas: ['Pise no meio do elástico, pés na largura dos ombros', 'Quadril para trás e para baixo, peito aberto', 'Suba empurrando o chão, joelhos na direção dos pés'],
      erros: ['Deixar os joelhos caírem para dentro', 'Tirar os calcanhares do chão ou curvar as costas'],
      forca: { quadriceps: true, gluteo: true }, ajuda: { posterior: true, lombar: true }, fases: { ida: 'Desça devagar', topo: 'Segure', volta: 'Suba', base: 'Inspire' },
      tempo: { ida: 2.5, topo: 0.6, volta: 1.2, base: 0.6 },
      // Mãos fechadas na frente dos ombros, cotovelos para baixo; o elástico vai do meio do pé à mão e fica esticado até embaixo.
      inicio: { quadril: [165, 172.6], tronco: 2, pescoco: 0, olhar: 0, tornozelo: [162, 282], mao: [17, -3], abre: 0 },
      passos: [{ em: 0.25, quadril: [147.8, 189.9], tronco: 20 }, { em: 0.5, quadril: [141.6, 207.3], tronco: 27.5 }, { em: 0.75, quadril: [137.6, 224.7], tronco: 32.5 }],
      fim: { quadril: [136.4, 242], tronco: 34.5, pescoco: -10, olhar: -6 },
      frente: (s) => elastico(sobOPe(s, 290), s.mao, 95) + bola(s.mao, 6.3, COR.pele) + pisado(s, 290),
    },
    'desenvolvimento-elastico': {
      quem: 'ele', nome: 'Desenvolvimento com elástico', vista: 'lado', caixa: '18 0 284 308', chao: 290, punho: true,
      musculos: 'Ombros e tríceps', carga: 'elastico',
      dicas: ['Costelas para baixo, barriga e glúteo firmes', 'Empurre para cima até os braços ficarem ao lado das orelhas', 'Desça devagar até as mãos na altura dos ombros'],
      erros: ['Arquear a lombar para conseguir empurrar', 'Jogar a cabeça para a frente ou encolher os ombros'],
      forca: { ombro: true, triceps: true }, ajuda: { trapezio: true }, fases: { ida: 'Empurre para cima', topo: 'Braços esticados', volta: 'Desça devagar', base: 'Mãos nos ombros' },
      tempo: { ida: 1.2, topo: 0.7, volta: 2.2, base: 0.5 },
      // O tronco não sai do prumo. O cotovelo sobe pela frente com o antebraço quase em pé, e a mão acaba acima do ombro.
      pose: (p) => {
        const t = 30 + 146 * p;
        const inc = 12 * sen(t);
        return { quadril: [158, 172.6], tronco: 1, pescoco: 0, olhar: 0, tornozelo: [155, 282], mao: [L.braco * sen(t) - L.antebraco * sen(inc), L.braco * cos(t) - L.antebraco * cos(inc)] };
      },
      meio: (s) => elastico(sobOPe(s, 290), s.mao, 110),
      frente: (s) => pisado(s, 290),
    },
    'remada-elastico': {
      quem: 'ele', nome: 'Remada com elástico', vista: 'lado', caixa: '28 44 276 262', chao: 290, punho: true,
      musculos: 'Costas (dorsal e meio das costas) e bíceps', carga: 'elastico',
      dicas: ['Prenda o elástico firme na altura do peito', 'Puxe os cotovelos para trás, rentes ao corpo', 'Junte as escápulas no final e volte devagar'],
      erros: ['Jogar o tronco para trás para puxar', 'Subir os ombros ou abrir os cotovelos'],
      forca: { dorsal: true, biceps: true }, ajuda: { trapezio: true }, fases: { ida: 'Puxe os cotovelos', topo: 'Aperte as costas', volta: 'Volte devagar', base: 'Braços esticados' },
      tempo: { ida: 1.1, topo: 1, volta: 2, base: 0.5 },
      // Um pé à frente e joelhos soltos; o tronco fica parado e o antebraço segue a linha do elástico.
      inicio: { quadril: [138, 180], tronco: 2, pescoco: 0, olhar: 0, tornozelo: [114, 282], tornozelo2: [166, 282], mao: [73, 22], abre: 0 },
      fim: { mao: [8, 30] },
      atras: () => rect(290, 44, 12, 246, COR.ferro2) + bola([290, 134], 5, COR.ferro),
      meio: (s) => elastico([290, 134], s.mao, 78),
    },
    'stiff-elastico': {
      quem: 'ele', nome: 'Stiff com elástico', vista: 'lado', caixa: '20 50 290 256', chao: 290, punho: true,
      musculos: 'Posterior da coxa e glúteo', carga: 'elastico',
      dicas: ['Empurre o quadril para trás, joelhos só um pouco dobrados', 'Costas retas, mãos descem rente às pernas até a canela', 'Suba apertando o glúteo, sem jogar o tronco para trás'],
      erros: ['Arredondar as costas para chegar mais baixo', 'Dobrar demais os joelhos e virar agachamento'],
      forca: { posterior: true, gluteo: true }, ajuda: { lombar: true }, fases: { ida: 'Quadril para trás', topo: 'Costas retas', volta: 'Suba com o glúteo', base: 'Em pé' },
      tempo: { ida: 2.4, topo: 0.6, volta: 1.3, base: 0.6 },
      // Dobradiça de quadril: o quadril recua, a canela fica em pé e as mãos descem a prumo, rente às pernas.
      inicio: { quadril: [153, 172.6], tronco: 2, pescoco: 0, olhar: 0, tornozelo: [150, 282] },
      passos: [{ em: 0.5, quadril: [136, 174.2], tronco: 44 }],
      fim: { quadril: [124, 177], tronco: 82, pescoco: -8, olhar: -6 },
      pega: (s) => ({ em: [166, s.ombro[1] + Math.sqrt(Math.max(0, 77.4 * 77.4 - Math.pow(166 - s.ombro[0], 2)))] }),
      frente: (s) => elastico(sobOPe(s, 290), s.mao, 54) + bola(s.mao, 6.3, COR.pele) + pisado(s, 290),
    },
    corrida: {
      quem: 'ele', nome: 'Corrida', vista: 'lado', caixa: '25 40 250 268', chao: PISO, punho: true,
      musculos: 'Pernas, glúteo, coração e fôlego', carga: null,
      dicas: ['Passos curtos, pé pousando embaixo do corpo', 'Cotovelos em 90 graus, mãos e ombros soltos', 'Ritmo em que dá para conversar sem perder o fôlego'],
      erros: ['Passo longo demais, batendo o calcanhar à frente', 'Começar rápido e não aguentar até o fim'],
      forca: { quadriceps: true, panturrilha: true, gluteo: true }, ajuda: { posterior: true }, fases: { ida: 'Corra leve' }, tempo: { ciclo: 0.7 },
      pose: (p) => {
        const perto = peDaCorrida(p);
        const longe = peDaCorrida(p + 0.5);
        const t = (q) => 4 - 26 * Math.cos(2 * Math.PI * (q + 0.05));
        return { p, quadril: [QX, 178 + 3 * Math.cos(4 * Math.PI * (p - 0.19))], tronco: 6, pescoco: -5, olhar: 0,
          tornozelo: perto.tornozelo, pe: perto.pe, tornozelo2: soma(longe.tornozelo, [5, -2]), pe2: longe.pe, mao: balanco(t(p), 90), mao2: balanco(t(p + 0.5), 90) };
      },
      atras: (s) => marcas(s.c.p, CORRE.anda),
    },
    caminhada: {
      quem: 'ele', nome: 'Caminhada', vista: 'lado', caixa: '25 40 250 268', chao: PISO,
      musculos: 'Pernas, glúteo, coração e fôlego', carga: null,
      dicas: ['Passo firme: pouse o calcanhar e empurre com os dedos', 'Braços balançam junto, cotovelos levemente dobrados', 'Ritmo que aquece, mas ainda deixa conversar'],
      erros: ['Olhar para o chão e curvar os ombros', 'Passos longos demais em vez de passos mais rápidos'],
      forca: { panturrilha: true, gluteo: true }, ajuda: { quadriceps: true, posterior: true }, fases: { ida: 'Caminhe' }, tempo: { ciclo: 1.05 },
      pose: (p) => {
        const perto = peDaCaminhada(p);
        const longe = peDaCaminhada(p + 0.5);
        const t = (q) => 3 - 24 * Math.cos(2 * Math.PI * q);
        const d = (q) => 36 - 16 * Math.cos(2 * Math.PI * q);
        return { p, quadril: [QX, 177 + 2.5 * Math.cos(4 * Math.PI * (p - 0.06))], tronco: 3, pescoco: -3, olhar: 0,
          tornozelo: perto.tornozelo, pe: perto.pe, tornozelo2: soma(longe.tornozelo, [5, -2]), pe2: longe.pe, mao: balanco(t(p), d(p)), mao2: balanco(t(p + 0.5), d(p + 0.5)) };
      },
      atras: (s) => marcas(s.c.p, ANDA.anda),
    },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
