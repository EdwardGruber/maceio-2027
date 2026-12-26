/* Exercícios: chão (pranchas, abdominais, flexão, ponte) e afundo. Formato em boneco.js. */
(function (raiz) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./boneco.js') : raiz.Boneco;
  const { L, COR, rad, soma, vezes, entre, rumo, base, junta, bola, fuso, forma, roupaDe } = B.pecas;

  const CHAO = 290;
  const PERNA = L.coxa + L.canela - 0.15; // perna e braço esticados, sem travar a junta
  const BRACO = L.braco + L.antebraco - 0.15;
  const graus = (r) => (r * 180) / Math.PI;
  const mix = (a, b, t) => a + (b - a) * t;
  const mix2 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
  const degrau = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  const para = (g, d) => [d * Math.cos(rad(g)), -d * Math.sin(rad(g))]; // g graus acima do chão, para a direita
  /* Tornozelo que deixa o bico do tênis parado em `bico`, com o pé a `a` graus (90 = em pé na ponta). */
  const naPonta = (bico, a) => { const c = Math.cos(rad(a)); const s = Math.sin(rad(a)); return [bico[0] - 25 * c + 8 * s, bico[1] - Math.max(25 * s + 8 * c, 26 * s + 5 * c)]; };
  /* Deitada de costas, o rabo de cavalo do motor cai para dentro do chão: a areia passa na frente dele. */
  const areia = (s) => (s.quem === 'ela' ? `<path d="M0 ${CHAO}h320v60H0z" fill="var(--areia,#F3E2B8)"/>` : '');
  /* De `w` (do ombro, em x e y da tela) para [frente, desce] do tronco, que é como o motor lê `mao2`. */
  const noTronco = (tronco, w) => { const t = rad(tronco); return [w[0] * Math.cos(t) + w[1] * Math.sin(t), -w[0] * Math.sin(t) + w[1] * Math.cos(t)]; };

  /* ---------- prancha: do bico do tênis ao ombro, uma linha só; o ombro fica em cima do cotovelo ---------- */
  const PR = (() => {
    const tornozelo = naPonta([36, CHAO], 80);
    const alto = CHAO - 5.6 - L.braco;
    const comp = PERNA + L.tronco;
    const ang = Math.asin((tornozelo[1] - alto) / comp);
    return { tornozelo, ombro: [tornozelo[0] + comp * Math.cos(ang), alto], tronco: 90 - graus(ang) };
  })();

  /* ---------- flexão: corpo rígido que gira em volta do bico do tênis; a mão não sai do lugar ---------- */
  const FX = (() => {
    const bico = [34, CHAO];
    const comp = PERNA + L.tronco;
    const em = (pe, alto) => { const t = naPonta(bico, pe); const ang = Math.asin((t[1] - (CHAO - alto)) / comp); return { t, ang, ombro: [t[0] + comp * Math.cos(ang), CHAO - alto] }; };
    const recuo = 12; // a mão fica um pouco atrás do ombro (linha do peito)
    const alto = 5.4 + Math.sqrt(BRACO * BRACO - recuo * recuo);
    return { em, alto, mao: [em(70, alto).ombro[0] - recuo, CHAO - 5.4] };
  })();

  /* ---------- deitado de costas: quadril e ombro no chão ---------- */
  const DEITADO = -92.4; // o ombro fica 3 mais baixo que o quadril (o glúteo é mais alto que as costas)
  const CABECA_NO_CHAO = -82; // tronco + pescoço com a nuca apoiada

  /* ---------- ponte: gira em volta do ombro, que fica no chão; no alto, canela em pé ---------- */
  const PT = (() => {
    const ombro = [86, CHAO - 14];
    const tornozelo = [ombro[0] + Math.sqrt(Math.pow(L.tronco + L.coxa, 2) - Math.pow(L.canela + 8 - 14, 2)), CHAO - 8];
    const alto = -90 - graus(Math.asin((L.canela + 8 - 14) / (L.tronco + L.coxa)));
    return { ombro, tornozelo, alto };
  })();

  /* ---------- afundo para trás: a perna de perto fica, a de longe dá o passo ----------
     A canela da frente fica em pé o tempo todo: o quadril anda num arco em volta do joelho da frente (`psi` é
     quanto a coxa já deitou). Ordem que se ensina: passo atrás com o quadril ainda alto, ponta do pé no chão,
     e só então descer com os dois pés apoiados. A volta é o mesmo caminho ao contrário. */
  const AF = (() => {
    const pe = [206, CHAO - 8]; // tornozelo da frente
    const joelho = [pe[0], pe[1] - L.canela];
    const quadril = (psi) => [joelho[0] - L.coxa * Math.sin(rad(psi)), joelho[1] - L.coxa * Math.cos(rad(psi))];
    // No fundo: coxa de trás quase a prumo, joelho perto do chão, pé de trás na ponta (2 acima, como todo pé de longe).
    const joelhoTras = soma(soma(quadril(85), [3, -1]), [-L.coxa * Math.sin(rad(9)), L.coxa * Math.cos(rad(9))]);
    const bico = [0, CHAO - 2];
    const alto = naPonta(bico, 80)[1];
    bico[0] = joelhoTras[0] - Math.sqrt(L.canela * L.canela - Math.pow(joelhoTras[1] - alto, 2)) - naPonta(bico, 80)[0];
    return { pe, quadril, bico, pousa: 0.4, desce: 0.44, psiPouso: 46 };
  })();
  function afundo(p) {
    const psi = p < AF.pousa ? mix(6, AF.psiPouso, degrau(p / AF.pousa)) : mix(AF.psiPouso, 85, degrau((p - AF.desce) / (1 - AF.desce)));
    const pousoPe = 74;
    let tornozelo2;
    let pe2;
    if (p < AF.pousa) {
      const a = degrau((p - 0.02) / (AF.pousa - 0.02));
      tornozelo2 = mix2(soma(AF.pe, [5, -2]), naPonta(AF.bico, pousoPe), a);
      tornozelo2[1] -= 14 * Math.sin(Math.PI * a) * (1 - 0.3 * a);
      pe2 = mix(0, pousoPe, Math.pow(a, 0.7));
    } else {
      pe2 = mix(pousoPe, 80, degrau((p - AF.desce) / (1 - AF.desce)));
      tornozelo2 = naPonta(AF.bico, pe2);
    }
    return { quadril: AF.quadril(psi), tronco: 3 + 3 * Math.sin(Math.PI * Math.min(1, p / AF.desce)) + p, pescoco: -2, olhar: 0, tornozelo: AF.pe, pe: 0, tornozelo2, pe2, mao: [9, 60] };
  }

  /* ---------- inseto morto: braço de um lado e perna do outro, depois troca ---------- */
  const IM = (() => {
    const quadril = [178, CHAO - 17];
    const t = rad(DEITADO);
    return { quadril, ombro: [quadril[0] + L.tronco * Math.sin(t), quadril[1] - L.tronco * Math.cos(t)] };
  })();
  function inseto(p) {
    const outro = p >= 0.5;
    const u = (p * 2) % 1;
    const e = degrau(u / 0.36) * (1 - degrau((u - 0.56) / 0.36));
    const a = outro ? 0 : e; // braço de perto + perna de longe
    const b = outro ? e : 0; // braço de longe + perna de perto
    const braco = (k) => [-BRACO * Math.sin(rad(83 * k)), -BRACO * Math.cos(rad(83 * k))];
    const perna = (k) => mix2([54, -56], para(6, PERNA), k);
    return {
      quadril: IM.quadril, tronco: DEITADO, pescoco: CABECA_NO_CHAO - DEITADO, olhar: 0,
      tornozelo: soma(IM.quadril, perna(b)), pe: mix(-88, -76, b),
      tornozelo2: soma(soma(IM.quadril, [3, -1]), perna(a)), pe2: mix(-88, -76, a),
      maoEm: soma(IM.ombro, braco(a)), mao2: noTronco(DEITADO, soma([3, 0], braco(b))),
    };
  }

  /* ---------- prancha lateral: vista de costas e deitada, coisa que o motor não desenha ----------
     O boneco do motor fica escondido (o grupo abre em `atras` e fecha em `frente`) e este toma o lugar dele,
     com as mesmas peças e medidas do `deCostas`, mais um braço de cada jeito. `ar` vai de 0 a 1 (respiração). */
  const LATERAL = (() => {
    // Inclinação que põe no chão, ao mesmo tempo, o cotovelo de baixo (sob o ombro) e a quina do tênis de baixo.
    const QUINA = [16.5, PERNA + 15]; // do quadril até essa quina: para o lado e ao longo do corpo
    let th = 0.3;
    for (let i = 0; i < 20; i++) th = Math.asin((L.braco + 6 + (29 - QUINA[0]) * Math.cos(th)) / (QUINA[1] + L.tronco - 4));
    const u = [-Math.cos(th), -Math.sin(th)]; // dos pés para a cabeça
    const r = [Math.sin(th), -Math.cos(th)]; // para o lado de cima do corpo
    const qy = CHAO - QUINA[0] * Math.cos(th) - QUINA[1] * Math.sin(th);
    const q = [158, qy];
    const nuca = soma(q, vezes(u, L.tronco));
    return { r, q, nuca, pes: soma(q, vezes(u, -PERNA)), cotovelo: [nuca[0] - 29 * r[0] - 4 * u[0], CHAO - 6] };
  })();
  function lateral(quem, ar) {
    const q = soma(LATERAL.q, vezes(LATERAL.r, 1.8 * ar));
    const eixo = (de, ate) => { const u = rumo(de, ate); return { u, r: [-u[1], u[0]] }; };
    const pn = eixo(LATERAL.pes, q);
    const tr = eixo(q, LATERAL.nuca);
    const leva = base(LATERAL.nuca, tr.r, vezes(tr.u, -1));
    const centro = soma(LATERAL.nuca, vezes(tr.u, L.pescoco + L.cabeca - 4));
    const cab = base(centro, tr.r, vezes(tr.u, -1));
    const pernas = [-1, 1].map((s) => {
      const quadril = soma(q, vezes(pn.r, s * 11));
      const tornozelo = soma(LATERAL.pes, vezes(pn.r, s * 9.5));
      const joelho = entre(quadril, tornozelo, L.coxa / (L.coxa + L.canela));
      return fuso(quadril, 11.5, joelho, 8, COR.pele) + fuso(joelho, 7.8, entre(joelho, tornozelo, 0.3), 8.6, COR.pele) + fuso(entre(joelho, tornozelo, 0.3), 8.6, tornozelo, 4.6, COR.pele)
        + forma(base(tornozelo, pn.r, vezes(pn.u, -1)), COR.tenis, 'M-6.5,-3L6.5,-3C8,3 8.5,10 7,15C3,18 -3,18 -7,15C-8.5,10 -8,3 -6.5,-3z')
        + fuso(quadril, 12.6, entre(quadril, joelho, 0.5), 10.8, COR.tinta, true);
    });
    // Braço de baixo: do ombro reto até o cotovelo no chão; o antebraço vai para a frente do corpo, longe de quem olha.
    const ombroBaixo = leva([-29, 4]);
    const cotovelo = LATERAL.cotovelo;
    const apoio = fuso(soma(cotovelo, [-3, 0.6]), 5.4, soma(cotovelo, [-13, 1]), 5, COR.longe) + bola(soma(cotovelo, [-16, 0.4]), 5.6, COR.longe)
      + bola(ombroBaixo, 8.4, COR.pele) + fuso(ombroBaixo, 7.6, cotovelo, 6, COR.pele);
    // Braço de cima: mão na cintura, cotovelo apontando para o teto.
    const ombroCima = leva([29, 4]);
    const mao = leva([19, 60]);
    const dobra = [1, -1].map((s) => junta(ombroCima, mao, L.braco, L.antebraco, s)).sort((a, b) => a[1] - b[1])[0];
    const cima = bola(ombroCima, 8.4, COR.pele) + fuso(ombroCima, 7.6, dobra, 6, COR.pele) + fuso(dobra, 6, mao, 4.6, COR.pele) + bola(mao, 6, COR.pele);
    return [
      pernas.join(''),
      forma(leva, COR.tinta, 'M-18,53L18,53L21,76L-21,76z'),
      fuso(leva([0, -2]), 7.5, soma(centro, vezes(tr.u, -8)), 6.5, COR.pele),
      forma(leva, roupaDe(quem), 'M-6.5,-7L6.5,-7C12,-6 19,-4.5 28,-3L29,13C30,24 26,40 18,57L-18,57C-26,40 -30,24 -29,13L-28,-3C-19,-4.5 -12,-6 -6.5,-7z'),
      forma(leva, COR.forca, 'M-27.9,28.3C-26.2,37 -22.8,46.8 -18,57L-6,57C-6.5,47 -9,37 -13.5,29z'),
      bola(cab([-17, 1.5]), 3.6, COR.pele) + bola(cab([17, 1.5]), 3.6, COR.pele) + bola(centro, L.cabeca, COR.pele),
      forma(cab, COR.tinta, 'M-17.5,0C-20,-24 20,-24 17.5,0C16,6 10,8.5 0,8.5C-10,8.5 -16,6 -17.5,0z'),
      apoio, cima,
    ].join('');
  }

  B.registrar({
    prancha: {
      quem: 'ela', nome: 'Prancha', vista: 'lado', caixa: '20 110 262 200', chao: CHAO, carga: null,
      musculos: 'Abdômen, com ombros e glúteo ajudando',
      dicas: ['Cotovelos embaixo dos ombros, olhar no chão', 'Corpo em linha reta da cabeça aos calcanhares', 'Aperte barriga e glúteo e respire sem prender o ar'],
      erros: ['Deixar o quadril cair e a lombar afundar', 'Empinar o quadril para descansar a barriga'],
      forca: { abdomen: true }, fases: { ida: 'Inspire', topo: 'Inspire', volta: 'Solte o ar', base: 'Solte o ar' },
      tempo: { ida: 1.8, topo: 0.2, volta: 2.2, base: 0.3 },
      // Parada, só respira: as costelas abrem e o quadril sobe um nada. Cotovelo, antebraço e bico do tênis não saem do chão.
      inicio: { ombro: PR.ombro, tronco: PR.tronco, pescoco: 0, olhar: 0, tornozelo: PR.tornozelo, tornozelo2: soma(PR.tornozelo, [3, -1]), pe: 80, maoEm: [PR.ombro[0] + 38, CHAO - 5.2] },
      fim: { tronco: PR.tronco + 1.4, pescoco: -1.5 },
      meio: (s) => { const ar = (s.c.tronco - PR.tronco) / 1.4; return fuso(s.local([-8.4 - 1.2 * ar, 13]), 4.5, s.local([-6.4 - 2.6 * ar, 35]), 6.5, roupaDe(s.quem)); },
    },
    'abdominal-curto': {
      quem: 'ela', nome: 'Abdominal curto', vista: 'lado', caixa: '14 112 256 198', chao: CHAO, carga: null,
      musculos: 'Abdômen, a frente da barriga',
      dicas: ['Tire só os ombros e o alto das costas do chão', 'Solte o ar ao subir, como se fechasse as costelas', 'Braços compridos ao lado do corpo, queixo longe do peito'],
      erros: ['Jogar o queixo no peito e forçar o pescoço', 'Subir no impulso e tirar a lombar do chão'],
      forca: { abdomen: true }, fases: { ida: 'Suba soltando o ar', topo: 'Aperte a barriga', volta: 'Desça devagar', base: 'Inspire' },
      tempo: { ida: 1.2, topo: 0.8, volta: 2, base: 0.5 },
      // O tronco do motor é uma peça só: ele gira pouco em volta do quadril (que não sai do chão) e a cunha
      // de `atras`, da cor da roupa, mantém a lombar no chão. O que se vê é a coluna enrolando de cima para baixo.
      inicio: { quadril: [152, CHAO - 17], tronco: DEITADO, pescoco: CABECA_NO_CHAO - DEITADO, olhar: 0, tornozelo: [228, CHAO - 8], pe: 0, mao: noTronco(DEITADO, [77.3, 5.5]) },
      fim: { tronco: DEITADO + 15, pescoco: 27, olhar: 4 },
      atras: (s) => {
        const a = s.local([-12.5, 45]);
        const b = s.local([-12.5, 12]);
        const c = s.local([-12.5, 33]);
        const d = s.local([-11, 66]);
        return `<path d="M${a[0] - 1} ${a[1]}L${d[0]} ${d[1]}V${CHAO}H${a[0] - 1}z" fill="${COR.tinta}"/>`
          + `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}C${c[0]} ${c[1]} ${c[0] + 3} ${CHAO} ${a[0] - 1} ${CHAO}H${a[0]}z" fill="${roupaDe(s.quem)}"/>`;
      },
      frente: areia,
    },
    'inseto-morto': {
      quem: 'ela', nome: 'Abdominal inseto morto', vista: 'lado', caixa: '8 86 306 228', chao: CHAO, carga: null,
      musculos: 'Abdômen profundo, que segura a lombar',
      dicas: ['Lombar colada no chão do começo ao fim', 'Estique um braço e a perna do outro lado, e volte', 'Solte o ar ao esticar; pare antes de a lombar descolar'],
      erros: ['Arquear a lombar quando a perna desce', 'Fazer rápido e balançar o corpo'],
      forca: { abdomen: true }, fases: { ida: 'Alterne os lados', topo: 'Alterne os lados', volta: 'Alterne os lados', base: 'Alterne os lados' },
      tempo: { ciclo: 8 },
      pose: inseto,
      frente: areia,
    },
    'prancha-lateral': {
      quem: 'ela', nome: 'Prancha lateral', vista: 'costas', caixa: '20 98 280 212', chao: CHAO, carga: null,
      musculos: 'Lateral do abdômen e do quadril',
      dicas: ['Cotovelo embaixo do ombro, antebraço no chão', 'Suba o quadril até o corpo virar uma linha reta', 'Apoie nos pés, um sobre o outro; faça os dois lados'],
      erros: ['Deixar o quadril cair em direção ao chão', 'Girar o peito para o chão em vez de olhar para a frente'],
      forca: { obliquo: true }, fases: { ida: 'Inspire', topo: 'Inspire', volta: 'Solte o ar', base: 'Solte o ar' },
      tempo: { ida: 1.8, topo: 0.2, volta: 2.2, base: 0.3 },
      // O boneco de costas do motor só existe em pé: ele fica escondido e carrega a respiração (o quadril sobe 2).
      inicio: { quadril: [160, 232], mao: [196, 250], pernas: 50 },
      fim: { quadril: [160, 230] },
      atras: () => '<g display="none">',
      frente: function (c) { return '</g>' + lateral(this.quem, (232 - L.tronco - L.pescoco - L.cabeca + 4 - c.centro[1]) / 2); },
    },
    flexao: {
      quem: 'ele', nome: 'Flexão de braço', vista: 'lado', caixa: '10 92 290 218', chao: CHAO, carga: null,
      musculos: 'Peito, tríceps e ombros',
      dicas: ['Mãos um pouco mais abertas que os ombros', 'Cotovelos a 45 graus do corpo, peito perto do chão', 'Corpo em linha: barriga e glúteo firmes'],
      erros: ['Quadril caindo ou empinado, fora da linha do corpo', 'Cotovelos abertos em T, na altura dos ombros'],
      forca: { peitoral: true, triceps: true }, fases: { ida: 'Desça devagar', topo: 'Peito perto do chão', volta: 'Empurre o chão', base: 'Braços esticados' },
      tempo: { ida: 2, topo: 0.4, volta: 1, base: 0.6 },
      pose: (p) => {
        const k = FX.em(mix(70, 88, p), mix(FX.alto, 31, p));
        return { ombro: k.ombro, tronco: 90 - graus(k.ang), pescoco: -2, olhar: -6, tornozelo: k.t, tornozelo2: soma(k.t, [3, -1]), pe: mix(70, 88, p) };
      },
      pega: () => ({ em: FX.mao, dedos: [1, 0] }),
    },
    'elevacao-chao': {
      quem: 'ele', nome: 'Elevação pélvica no chão', vista: 'lado', caixa: '24 128 224 182', chao: CHAO, carga: null, bracoPorDentro: true,
      musculos: 'Glúteo e posterior da coxa',
      dicas: ['Empurre o chão com os calcanhares', 'Suba até joelho, quadril e ombro formarem uma linha', 'Segure um segundo no alto apertando o glúteo'],
      erros: ['Arquear a lombar para subir além da linha', 'Empurrar com a ponta dos pés em vez do calcanhar'],
      forca: { gluteo: true }, fases: { ida: 'Suba', topo: 'Aperte o glúteo', volta: 'Desça devagar', base: 'Prepare' },
      tempo: { ida: 1.2, topo: 1, volta: 2, base: 0.4 },
      // Ombros, cabeça, mãos e pés parados no chão; só o quadril sobe.
      pose: (p) => { const t = mix(DEITADO, PT.alto, p); return { ombro: PT.ombro, tronco: t, pescoco: CABECA_NO_CHAO - t, olhar: 0, tornozelo: PT.tornozelo, pe: 0, abre: 42 }; },
      pega: () => ({ em: [PT.ombro[0] + L.braco + L.antebraco * Math.cos(rad(42)) - 1.2, CHAO - 5.4], dedos: [1, 0] }),
      frente: areia,
    },
    'afundo-tras': {
      quem: 'ele', nome: 'Afundo para trás', vista: 'lado', caixa: '38 40 244 266', chao: CHAO, carga: null,
      musculos: 'Coxa da frente e glúteo',
      dicas: ['Passo largo para trás; tronco alto, olhar à frente', 'Desça reto até os dois joelhos dobrarem em 90 graus', 'Suba pelo calcanhar da frente; depois troque de perna'],
      erros: ['Joelho da frente caindo para dentro', 'Passo curto, com o calcanhar da frente saindo do chão'],
      forca: { quadriceps: true, gluteo: true }, fases: { ida: 'Pé atrás, depois desça', topo: 'Joelho perto do chão', volta: 'Suba, depois volte o pé', base: 'Em pé' },
      tempo: { ida: 2.6, topo: 0.5, volta: 2.2, base: 0.6 },
      pose: afundo,
    },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
