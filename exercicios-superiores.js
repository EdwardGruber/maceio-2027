/* Exercícios: academia, costas, peito, ombros e braços. Formato em boneco.js. */
(function (raiz) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./boneco.js') : raiz.Boneco;
  const { L, COR, n, rad, soma, vezes, dist, rumo, ponto, base, bola, fuso, forma, banco, CABECA_HALTER, roupaDe } = B.pecas;
  const PISO = 290;

  /* ---------- braço por ângulos ----------
     De lado, quando o cotovelo tem de ficar parado (rosca, tríceps) ou o antebraço a prumo (remada com halter):
     `braco` gira o braço em volta do ombro e `ante` o antebraço em volta do cotovelo.
     0 = aponta para o chão, 90 = para onde o boneco olha, 180 = para o teto, negativo = para trás. */
  const cotoveloPorAngulo = (s) => ponto(s.ombro, 180 - s.c.braco * s.o, L.braco);
  const maoPorAngulos = (s) => ponto(cotoveloPorAngulo(s), 180 - s.c.ante * s.o, L.antebraco - 0.05);
  const pegaPorAngulos = (s) => ({ em: maoPorAngulos(s) });

  /* ---------- peças de aparelho ---------- */
  const linha = (a, b, w, cor) => `<path d="M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}" stroke="${cor}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
  const caixote = (x, y, w, h, cor, r = 0) => `<path d="M${n(x + r)} ${n(y)}h${n(w - 2 * r)}q${r} 0 ${r} ${r}v${n(h - 2 * r)}q0 ${r} ${-r} ${r}h${n(2 * r - w)}q${-r} 0 ${-r} ${-r}v${n(2 * r - h)}q0 ${-r} ${r} ${-r}z" fill="${cor}"/>`;
  const polia = (c) => bola(c, 7.5, COR.ferro) + bola(c, 2.4, COR.brilho);
  /* Torre de placas com o eixo em x: as três de cima sobem `sobe`, o quanto o cabo foi puxado. */
  function torre(x, topo, piso, sobe) {
    const placa = (y) => caixote(x - 12, y, 24, 5.4, COR.ferro, 1.5);
    const y0 = piso - 47 - sobe;
    let h = caixote(x - 9, topo, 3.5, piso - topo, COR.ferro2) + caixote(x + 5.5, topo, 3.5, piso - topo, COR.ferro2) + caixote(x - 17, piso - 5, 34, 5, COR.ferro2);
    for (let i = 0; i < 5; i++) h += placa(piso - 12 - i * 7);
    for (let i = 0; i < 3; i++) h += placa(y0 - i * 7);
    return h + linha([x, y0 - 14], [x, topo + 3], 2, COR.ferro) + bola([x, y0 + 2.7], 1.7, COR.brilho);
  }
  /* Banco comprido visto de lado: estofado de x0 a x1, com o topo em y. */
  const bancoLongo = (x0, x1, y, piso) => caixote(x0 + 12, y + 8, 6, piso - y - 8, COR.ferro2) + caixote(x1 - 18, y + 8, 6, piso - y - 8, COR.ferro2) + caixote(x0, y, x1 - x0, 10, COR.ferro, 3);
  /* O mesmo banco em cinza, para o halter escuro não sumir na frente dele. */
  const bancoClaro = (x0, x1, y, piso) => caixote(x0 + 12, y + 8, 6, piso - y - 8, COR.ferro) + caixote(x1 - 18, y + 8, 6, piso - y - 8, COR.ferro) + caixote(x0, y, x1 - x0, 10, COR.ferro2, 3);
  /* Halter visto de ponta (a mão fica atrás da cabeça do halter) e de lado, com o eixo na direção `u`. */
  const OITO = 'M-3.6,-8.6L3.6,-8.6L8.6,-3.6L8.6,3.6L3.6,8.6L-3.6,8.6L-8.6,3.6L-8.6,-3.6z';
  const halterDePonta = (c, perto) => forma(base(c, [1, 0], [0, 1]), perto ? COR.ferro2 : COR.ferro, OITO) + (perto ? bola(c, 5.8, COR.ferro) + bola(c, 2.2, COR.brilho) : '');
  function halterDeLado(c, u, perto) {
    const v = [-u[1], u[0]];
    const cor = perto ? COR.ferro : COR.ferro2;
    const cabeca = (k) => forma(base(soma(c, vezes(u, k)), vezes(v, 0.8), vezes(u, 0.8)), cor, CABECA_HALTER);
    return fuso(soma(c, vezes(u, -9)), 2.3, soma(c, vezes(u, 9)), 2.3, COR.ferro2) + cabeca(-11.5) + cabeca(11.5);
  }
  /* Corda do cabo, de lado: o cabo chega da polia, a corda passa pela mão e termina num nó. */
  function corda(polo, mao) {
    const u = rumo(mao, polo);
    return linha(polo, soma(mao, vezes(u, 15)), 2, COR.ferro) + linha(soma(mao, vezes(u, 15)), soma(mao, vezes(u, -9)), 4.4, COR.ferro2) + bola(soma(mao, vezes(u, -10)), 3.6, COR.brilho);
  }

  /* ---------- braço desenhado aqui ----------
     De lado o motor não encurta o braço, e há movimentos em que o cotovelo abre para o lado, para fora do desenho
     (supino, puxada para o rosto). Neles a pose traz o cotovelo e o pulso já achatados de lado (`cot`, `pulso`),
     calculados em três dimensões: [para onde o boneco olha, para baixo, para fora]. O braço do motor fica guardado,
     deitado ao longo do tronco, e é coberto com a cor da camiseta; o exercício precisa de `punho: true`. */
  const GUARDADO = { mao: [0, 40], abre: 89 };
  const cobre = (s) => fuso(s.ombro, 8.6, s.local([0, 40]), 7.2, roupaDe(s.quem)) + bola(s.local([-0.5, 55]), 11.3, COR.tinta);
  const bracoSolto = (s, cor, d) => { const q = (x) => soma(x, d); return bola(q(s.ombro), 8.2, cor) + fuso(q(s.ombro), 7.4, q(s.c.cot), 5.6, cor) + fuso(q(s.c.cot), 5.6, q(s.c.pulso), 4.4, cor) + bola(q(s.c.pulso), 6.3, cor); };
  const LONGE = [3, 0];
  /* Quando o antebraço passa na frente do rosto, da mesma cor, uma sombra do lado de longe separa um do outro. */
  const sombra = (s) => fuso(soma(s.c.cot, LONGE), 5.6, soma(s.c.pulso, LONGE), 4.4, COR.longe) + bola(soma(s.c.pulso, LONGE), 6.3, COR.longe);
  /* O peitoral do motor, repintado por cima da cobertura. */
  const PEITO = { ela: 'M6,1C11,4 17.5,12 14.5,26C9,27 4,23 2.5,16C2,10 3,4 6,1z', ele: 'M6,1C11,4 15.5,12 13.5,25C9,26 4,23 2.5,16C2,10 3,4 6,1z' };

  /* Supino: o cotovelo desce abrindo uns 60 graus do tronco e o antebraço fica a prumo, com o halter em cima dele. */
  const OMBRO_SUPINO = [104, 228];
  const supino = (p) => {
    const x = 18 * p;
    const y = -40 + 58 * p;
    return Object.assign({ quadril: [176, 228], tronco: -90, pescoco: 6, olhar: 0, tornozelo: [222, 282], mao2: [0, 43], cot: soma(OMBRO_SUPINO, [x, y]), pulso: soma(OMBRO_SUPINO, [x, y - 37.9]) }, GUARDADO);
  };

  /* Puxada para o rosto: a mão vem em linha reta da polia até o lado da orelha; o cotovelo fica no círculo que o braço
     e o antebraço permitem, do lado para onde `polo` aponta (para fora e, no fim, para trás). */
  const OMBRO_ROSTO = ponto([112, 176], -4, L.tronco);
  const POLIA_ROSTO = [250, 67];
  const rosto = (p) => {
    const mao = [68.5 - 76.5 * p, -33 - 2 * p, -15.8 + 21.8 * p];
    const polo = [-0.65 * p, 0.5 - 0.3 * p, 1 - 0.2 * p];
    const d = Math.hypot(mao[0], mao[1], mao[2]);
    const h = mao.map((x) => x / d);
    const a = (L.braco * L.braco - L.antebraco * L.antebraco + d * d) / (2 * d);
    const k = polo[0] * h[0] + polo[1] * h[1] + polo[2] * h[2];
    const w = polo.map((x, i) => x - k * h[i]);
    const r = Math.sqrt(Math.max(0, L.braco * L.braco - a * a)) / Math.hypot(w[0], w[1], w[2]);
    const pulso = soma(OMBRO_ROSTO, mao);
    // As duas pontas da corda (40 cada) saem do mesmo nó; quanto mais as mãos abrem, mais perto do rosto ele chega.
    const fora = 20 + mao[2];
    const corda = soma(pulso, vezes(rumo(pulso, POLIA_ROSTO), Math.sqrt(1600 - fora * fora)));
    return Object.assign({ quadril: [112, 176], tronco: -4, pescoco: 2, olhar: 0, tornozelo: [100, 282], tornozelo2: [132, 282], mao2: [2, 40], cot: soma(OMBRO_ROSTO, [a * h[0] + r * w[0], a * h[1] + r * w[1]]), pulso, corda }, GUARDADO);
  };
  const CORDA_ROSTO = dist(POLIA_ROSTO, rosto(0).corda);

  /* ---------- flexão com as mãos no banco: o corpo é uma tábua que gira em volta da ponta dos pés ---------- */
  const PE_FLEXAO = [70, 265];
  const flexao = (p) => {
    const g = 35.4 - 20.1 * p; // graus do corpo acima do chão: braço quase esticado no alto, peito na beirada embaixo
    return { quadril: soma(PE_FLEXAO, [109.7 * Math.cos(rad(g)), -109.7 * Math.sin(rad(g))]), tronco: 90 - g, pescoco: -4, olhar: -6, tornozelo: PE_FLEXAO, pe: 58 };
  };

  /* ---------- de costas: braço dado pelo cotovelo e pela mão (o braço encurta quando vem para a frente) ---------- */
  const OMBRO_Y = 122; // altura do ombro com o quadril em [160, 190]
  const deCostas = (cot, mao) => ({ quadril: [160, 190], pernas: 109.9, escapula: 0, mao, antebraco: (Math.atan2(cot[0] - mao[0], cot[1] - mao[1]) * 180) / Math.PI });
  /* De costas o braço cobre a bola do ombro: o deltoide é pintado por cima, do ombro até um terço do braço. */
  const deltoides = ({ lados }) => lados.map((l) => fuso(l.ombro, 8.4, soma(l.ombro, vezes(rumo(l.ombro, l.cotovelo), 15)), 6.2, COR.forca)).join('');
  const lateral = (p) => {
    const a = 10 + 78 * p; // abertura do braço: 0 = caído, 90 = na altura do ombro
    const cot = ponto([189, OMBRO_Y], 180 - a, 37);
    return deCostas(cot, ponto(cot, 180 - (a - 4), L.antebraco));
  };

  B.registrar({
    puxada: {
      quem: 'ela', nome: 'Puxada na frente', vista: 'lado', caixa: '26 6 264 292', chao: PISO, punho: true, carga: 'placa',
      musculos: 'Costas (dorsal) e bíceps',
      dicas: ['Prenda as coxas embaixo do apoio e estufe o peito', 'Puxe a barra até o alto do peito', 'Leve os cotovelos para baixo, até as costelas'],
      erros: ['Jogar o tronco para trás para ganhar impulso', 'Puxar a barra para trás da cabeça'],
      forca: { dorsal: true }, fases: { ida: 'Puxe até o peito', topo: 'Segure', volta: 'Suba devagar', base: 'Braços esticados' },
      tempo: { ida: 1.2, topo: 0.8, volta: 2.2, base: 0.5 },
      // Tronco um pouco deitado para a barra passar na frente do rosto; ele quase não mexe durante a puxada.
      inicio: { quadril: [128, 228], tronco: -10, pescoco: 2, olhar: 0, tornozelo: [186, 282], maoEm: [140, 84] },
      passos: [{ em: 0.5, maoEm: [140.5, 121] }],
      fim: { tronco: -17, pescoco: 6, maoEm: [132.9, 158.5] },
      atras: (s) => caixote(134, 14, 112, 7, COR.ferro2) + torre(236, 14, PISO, dist([143, 28], s.mao) - 56.1)
        + caixote(100, 285, 150, 5, COR.ferro2) + caixote(126, 249, 7, 38, COR.ferro2) + caixote(104, 241, 52, 9, COR.ferro, 3)
        + caixote(166, 207.5, 62, 5, COR.ferro2) + bola([168, 210], 8, COR.ferro),
      meio: (s) => linha([143, 28], s.mao, 2, COR.ferro) + polia([143, 28]),
      frente: (s) => bola(s.mao, 3.2, COR.brilho),
    },
    rosca: {
      quem: 'ela', nome: 'Rosca com halteres', vista: 'lado', caixa: '36 44 228 252', chao: PISO, carga: 'kg',
      musculos: 'Bíceps (frente do braço)',
      dicas: ['Cotovelos colados ao lado do corpo', 'Suba os halteres até perto dos ombros', 'Desça devagar até esticar os braços'],
      erros: ['Balançar o tronco para ajudar a subir', 'Levar os cotovelos para a frente'],
      forca: { biceps: true }, fases: { ida: 'Suba', topo: 'Aperte', volta: 'Desça devagar', base: 'Braços esticados' },
      tempo: { ida: 1.2, topo: 0.6, volta: 2.2, base: 0.5 },
      inicio: { quadril: [150, 172.6], tronco: 1, pescoco: 0, olhar: 0, tornozelo: [148, 282], braco: 0, ante: 5 },
      fim: { braco: 5, ante: 146 },
      pega: pegaPorAngulos,
      atras: (s) => halterDePonta(s.bracoLonge.mao, false),
      frente: (s) => halterDePonta(s.mao, true),
    },
    supino: {
      quem: 'ela', nome: 'Supino com halteres', vista: 'lado', caixa: '34 100 236 200', chao: PISO, punho: true, carga: 'kg',
      musculos: 'Peito, frente dos ombros e tríceps',
      dicas: ['Pés firmes no chão e costas no banco', 'Desça só até os halteres ficarem ao lado do peito', 'Punhos sempre em cima dos cotovelos'],
      erros: ['Descer demais: cotovelo muito abaixo da linha do banco', 'Tirar o quadril do banco para empurrar'],
      forca: { peitoral: true }, fases: { ida: 'Desça devagar', topo: 'Pare no peito', volta: 'Empurre', base: 'Braços esticados' },
      tempo: { ida: 2.4, topo: 0.6, volta: 1.2, base: 0.5 },
      // No fundo o cotovelo fica só um pouco abaixo da linha do banco e o halter ao lado do peito.
      pose: supino,
      inicio: supino(0), fim: supino(1),
      atras: (s) => bracoSolto(s, COR.longe, LONGE) + halterDePonta(soma(s.c.pulso, LONGE), false) + bancoLongo(54, 196, 241, PISO),
      frente: (s) => cobre(s) + forma(s.local, COR.forca, PEITO[s.quem] || PEITO.ele) + bracoSolto(s, COR.pele, [0, 0]) + halterDePonta(s.c.pulso, true),
    },
    'remada-halter': {
      quem: 'ela', nome: 'Remada com halter apoiada', vista: 'lado', caixa: '44 104 212 196', chao: PISO, carga: 'kg',
      musculos: 'Costas (dorsal) e bíceps',
      dicas: ['Costas retas, do quadril à cabeça', 'Puxe o cotovelo para trás, rente ao corpo', 'Faça todas as repetições de um lado e depois troque'],
      erros: ['Girar o tronco para subir o halter', 'Arredondar as costas'],
      forca: { dorsal: true }, fases: { ida: 'Puxe o cotovelo', topo: 'Segure', volta: 'Desça devagar', base: 'Braço esticado' },
      tempo: { ida: 1.2, topo: 0.8, volta: 2.2, base: 0.5 },
      // Joelho e mão de longe no banco; o halter sobe pendurado, com o antebraço sempre a prumo.
      inicio: { quadril: [122, 178], tronco: 80, pescoco: -4, olhar: -12, tornozelo: [100, 282], tornozelo2: [70, 236], pe2: 90, mao2: [69.9, 2.1], braco: 0, ante: 0 },
      fim: { braco: -110, ante: 3 },
      pega: pegaPorAngulos,
      atras: () => bancoClaro(78, 226, 241, PISO),
      meio: (s) => halterDeLado(s.mao, [1, 0], true),
    },
    'triceps-corda': {
      quem: 'ela', nome: 'Tríceps na corda', vista: 'lado', caixa: '56 32 240 264', chao: PISO, carga: 'placa',
      musculos: 'Tríceps (parte de trás do braço)',
      dicas: ['Cotovelos parados ao lado do corpo', 'Empurre a corda até esticar os braços', 'Volte devagar até a altura do peito'],
      erros: ['Abrir os cotovelos ou levá-los para a frente', 'Jogar o peso do corpo em cima da corda'],
      forca: { triceps: true }, fases: { ida: 'Empurre', topo: 'Estique tudo', volta: 'Volte devagar', base: 'Cotovelos colados' },
      tempo: { ida: 1.2, topo: 0.7, volta: 2.2, base: 0.5 },
      inicio: { quadril: [152, 173.4], tronco: 8, pescoco: -3, olhar: -4, tornozelo: [147, 282], braco: 6, ante: 118 },
      fim: { braco: 4, ante: 10 },
      pega: pegaPorAngulos,
      atras: (s) => caixote(212, 40, 44, 7, COR.ferro2) + torre(246, 40, PISO, dist([218, 52], s.mao) - 74.4),
      meio: (s) => corda([218, 52], s.mao) + polia([218, 52]),
    },
    'puxada-rosto': {
      quem: 'ela', nome: 'Puxada para o rosto', vista: 'lado', caixa: '46 26 246 270', chao: PISO, punho: true, carga: 'placa',
      musculos: 'Parte de trás dos ombros e meio das costas',
      dicas: ['Polia na altura do rosto: puxe a corda para a testa', 'Cotovelos altos e abertos, indo para trás', 'Abra a corda e termine com as mãos ao lado das orelhas'],
      erros: ['Deixar os cotovelos caírem abaixo dos ombros', 'Inclinar o tronco para trás para puxar'],
      forca: { ombro: true }, fases: { ida: 'Puxe e abra', topo: 'Segure', volta: 'Volte devagar', base: 'Braços esticados' },
      tempo: { ida: 1.3, topo: 1, volta: 2.2, base: 0.5 },
      // Um pé à frente do outro, tronco parado. A corda e o cabo ficam sempre na linha da polia.
      pose: rosto,
      inicio: rosto(0), fim: rosto(1),
      atras: (s) => torre(270, 40, PISO, dist(POLIA_ROSTO, s.c.corda) - CORDA_ROSTO) + caixote(246, 63, 24, 8, COR.ferro2) + bracoSolto(s, COR.longe, LONGE),
      frente: (s) => {
        const u = rumo(s.c.corda, s.c.pulso);
        return cobre(s) + forma(s.local, COR.forca, 'M-13,7L-13,27C-8.5,28 -4.5,24 -3.5,18C-3,13 -6.5,9 -13,7z')
          + linha(POLIA_ROSTO, s.c.corda, 2, COR.ferro) + polia(POLIA_ROSTO) + linha(s.c.corda, soma(s.c.pulso, vezes(u, 8)), 4, COR.ferro2) + bola(soma(s.c.pulso, vezes(u, 9)), 3.4, COR.brilho)
          + sombra(s) + bracoSolto(s, COR.pele, [0, 0]) + bola(s.ombro, 8.2, COR.forca);
      },
    },
    desenvolvimento: {
      quem: 'ela', nome: 'Desenvolvimento sentado', vista: 'lado', caixa: '20 52 222 244', chao: PISO, carga: 'kg',
      musculos: 'Ombros e tríceps',
      dicas: ['Costas inteiras apoiadas no encosto', 'Empurre até os halteres ficarem acima dos ombros', 'Desça devagar até a altura do queixo'],
      erros: ['Arquear a lombar e descolar do encosto', 'Descer os halteres só um pouquinho'],
      forca: { ombro: true }, fases: { ida: 'Empurre para cima', topo: 'Quase esticado', volta: 'Desça devagar', base: 'Halteres no ombro' },
      tempo: { ida: 1.3, topo: 0.6, volta: 2.3, base: 0.5 },
      // De lado o braço do motor não encurta: o cotovelo aparece à frente do corpo, não aberto para o lado. O halter sobe rente ao rosto e termina em cima do ombro.
      inicio: { quadril: [118, 228], tronco: -8, pescoco: 6, olhar: 2, tornozelo: [176, 282], braco: 50, ante: 180 },
      passos: [{ em: 0.33, ante: 197 }, { em: 0.57, ante: 200 }, { em: 0.82, ante: 192 }],
      fim: { braco: 172, ante: 180 },
      pega: pegaPorAngulos,
      atras: (s) => linha(s.local([-23, 28]), [86, PISO - 3], 6, COR.ferro2) + caixote(104, 249, 6, 38, COR.ferro2) + caixote(140, 249, 6, 38, COR.ferro2) + caixote(82, 285, 72, 5, COR.ferro2)
        + forma(s.local, COR.ferro, 'M-13.5,7C-13.5,5 -14.5,4 -16.5,4L-21,4C-23,4 -24,5 -24,7L-24,66L-13.5,66z') + caixote(96, 241, 60, 9, COR.ferro, 3) + halterDePonta(s.bracoLonge.mao, false),
      frente: (s) => halterDePonta(s.mao, true),
    },
    'remada-baixa': {
      quem: 'ela', nome: 'Remada baixa', vista: 'lado', caixa: '64 92 226 206', chao: PISO, punho: true, carga: 'placa',
      musculos: 'Meio das costas, dorsal e bíceps',
      dicas: ['Tronco alto e parado, peito aberto', 'Puxe o pegador até o umbigo', 'Cotovelos para trás, rentes ao corpo'],
      erros: ['Balançar o tronco para a frente e para trás', 'Encolher os ombros para perto das orelhas'],
      forca: { dorsal: true }, fases: { ida: 'Puxe até o umbigo', topo: 'Aperte as costas', volta: 'Volte devagar', base: 'Braços esticados' },
      tempo: { ida: 1.2, topo: 0.8, volta: 2.2, base: 0.5 },
      inicio: { quadril: [108, 236], tronco: 2, pescoco: 0, olhar: 0, tornozelo: [210, 250], pe: -65, maoEm: [174, 205] },
      // O pegador quase encosta no umbigo; o cotovelo passa da linha das costas e o tronco mal se mexe.
      fim: { tronco: -2, maoEm: [123.5, 206.4] },
      atras: (s) => torre(270, 150, PISO, dist([248, 207], s.mao) - 74.1) + caixote(244, 203, 20, 8, COR.ferro2)
        + linha([213.5, 265], [231.5, 226.5], 5, COR.ferro) + linha([224, 248], [236, PISO - 2], 5, COR.ferro2)
        + caixote(96, 257, 6, 33, COR.ferro2) + caixote(126, 257, 6, 33, COR.ferro2) + caixote(84, 249, 60, 9, COR.ferro, 3),
      meio: (s) => linha([248, 207], s.mao, 2, COR.ferro) + polia([248, 207]) + fuso(soma(s.mao, [1, -8]), 2.2, soma(s.mao, [1, 8]), 2.2, COR.ferro2),
    },
    'elevacao-lateral': {
      quem: 'ela', nome: 'Elevação lateral', vista: 'costas', caixa: '34 52 252 272', chao: 316, carga: 'kg',
      musculos: 'Ombros (parte do meio)',
      dicas: ['Suba os braços pelos lados até a altura dos ombros', 'Cotovelos soltos, um pouco dobrados', 'Desça devagar, sem largar o peso'],
      erros: ['Encolher os ombros para subir', 'Passar as mãos da altura dos ombros'],
      forca: { ombro: true }, fases: { ida: 'Suba até o ombro', topo: 'Segure', volta: 'Desça devagar', base: 'Prepare' },
      tempo: { ida: 1.3, topo: 0.6, volta: 2.4, base: 0.5 },
      pose: lateral,
      inicio: lateral(0), fim: lateral(1),
      frente: (c) => deltoides(c) + c.lados.map((l) => halterDePonta(l.mao, true)).join(''),
    },
    'flexao-banco': {
      quem: 'ela', nome: 'Flexão com as mãos no banco', vista: 'lado', caixa: '50 104 250 196', chao: PISO, carga: null,
      musculos: 'Peito, tríceps e ombros',
      dicas: ['Corpo reto, da cabeça aos calcanhares', 'Desça o peito até a beirada do banco', 'Barriga e glúteo firmes o tempo todo'],
      erros: ['Deixar o quadril cair ou empinar', 'Abrir os cotovelos para os lados, como um T'],
      forca: { peitoral: true, triceps: true }, fases: { ida: 'Desça devagar', topo: 'Peito no banco', volta: 'Empurre', base: 'Corpo reto' },
      tempo: { ida: 2.2, topo: 0.5, volta: 1.2, base: 0.5 },
      pose: flexao,
      inicio: flexao(0), fim: flexao(1),
      pega: () => ({ em: [223, 236], dedos: [1, 0] }),
      atras: () => banco(260, 241, PISO),
    },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
