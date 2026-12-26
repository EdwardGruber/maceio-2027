/* Exercícios: academia, pernas e glúteo. Formato em boneco.js. */
(function (raiz) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./boneco.js') : raiz.Boneco;
  const { L, COR, n, rad, soma, vezes, entre, dist, rumo, base, limite, junta, bola, fuso, forma, adiante, anilha, banco, halterNoPeito, CABECA_HALTER, desce30 } = B.pecas;

  const ELASTICO = '#7A3FF2';
  const mix = (a, b, p) => a + (b - a) * p;
  const vetor = (graus, d) => [d * Math.cos(rad(graus)), d * Math.sin(rad(graus))]; // 0 = para a direita, 90 = para baixo
  const capsula = (a, b, r, cor) => fuso(a, r, b, r, cor);
  const bloco = (x, y, l, a, cor) => `<path d="M${n(x)} ${n(y)}h${l}v${n(a)}h${-l}z" fill="${cor}"/>`;
  const fio = (a, b, cor, grossura) => `<path d="M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}" fill="none" stroke="${cor}" stroke-width="${grossura}" stroke-linecap="round"/>`;

  /* ---------- stiff: a mão desce rente à perna, com o braço quase esticado ---------- */
  const HALTER_DE_PONTA = 'M-4,-9L4,-9L9,-4L9,4L4,9L-4,9L-9,4L-9,-4z'; // o halter visto de ponta, na mão de quem está de lado
  const halterDePonta = (c, cor) => forma(base(c, [1, 0], [0, 1]), cor, HALTER_DE_PONTA);
  function maoRenteAPerna(s, folga) {
    const pele = (y) => {
      const coxa = y < s.joelho[1];
      const a = coxa ? s.quadril : s.joelho;
      const b = coxa ? s.joelho : s.tornozelo;
      const t = limite((y - a[1]) / (b[1] - a[1] || 1), 0, 1);
      return a[0] + (b[0] - a[0]) * t + s.o * (coxa ? mix(12.5, 8, t) : mix(8, 5, t));
    };
    let y = s.ombro[1] + 74;
    for (let i = 0; i < 5; i++) {
      const dx = pele(y) + s.o * folga - s.ombro[0];
      y = s.ombro[1] + Math.sqrt(Math.max(1, 76.5 * 76.5 - dx * dx));
    }
    return [pele(y) + s.o * folga, y];
  }

  /* ---------- cadeira flexora ---------- */
  const FLEXORA = { quadril: [126, 206], joelho: [181.8, 210.6], tronco: -16 };
  const roloDaFlexora = (s) => { const u = rumo(s.joelho, s.tornozelo); return soma(soma(s.tornozelo, vezes(u, -6)), vezes(adiante(s.joelho, s.tornozelo, s.o), -12.6)); };
  const sobreACoxa = (s, t, mais) => soma(entre(s.quadril, s.joelho, t), vezes(adiante(s.quadril, s.joelho, s.o), 12.5 - 4.5 * t + mais));

  /* ---------- leg press a 45 graus: `d` é para onde a plataforma anda, `t` é para onde os dedos apontam ---------- */
  const PRESS = { quadril: [106, 244], tronco: -50, d: [Math.SQRT1_2, -Math.SQRT1_2], t: [-Math.SQRT1_2, -Math.SQRT1_2], alto: 16 };
  const naPrensa = (ao, at) => soma(PRESS.quadril, soma(vezes(PRESS.d, ao), vezes(PRESS.t, at)));
  /* Quanto a plataforma está longe do quadril, na linha dos trilhos, com o joelho dobrado em `flexao` graus. */
  const curso = (flexao) => Math.sqrt(L.coxa * L.coxa + L.canela * L.canela + 2 * L.coxa * L.canela * Math.cos(rad(flexao)) - PRESS.alto * PRESS.alto);

  /* ---------- coice no cabo ---------- */
  const COICE = { quadril: [150, 174.6], roldana: [240, 270] };
  const tira = (s) => entre(s.joelho, s.tornozelo, 0.84);

  /* ---------- abdução sentada, vista de frente ----------
     O motor só desenha de lado e de costas. Aqui o boneco "de costas" é reaproveitado de frente: `atras` troca
     joelhos e tornozelos de lugar (os mesmos objetos que o motor desenha e devolve em ctx) e `frente` põe o rosto. */
  let aberto = 0;
  const ABD = { quadril: [160, 213], joelhoY: 231, pe: [27, 282] };

  B.registrar({
    'stiff-halteres': {
      quem: 'ela', nome: 'Stiff com halteres', vista: 'lado', caixa: '34 44 236 260', chao: 290,
      musculos: 'Posterior da coxa e glúteo', carga: 'kg',
      dicas: ['Empurre o quadril para trás, como quem fecha uma porta', 'Halteres descem rente às pernas, costas retas', 'Joelhos soltos, só um pouco dobrados'],
      erros: ['Arredondar as costas para descer mais', 'Dobrar demais os joelhos e virar agachamento'],
      forca: { posterior: true, gluteo: true }, fases: { ida: 'Quadril para trás', topo: 'Sinta alongar', volta: 'Suba', base: 'Aperte o glúteo' },
      tempo: { ida: 3, topo: 0.6, volta: 1.2, base: 0.6 },
      inicio: { quadril: [153, 172.8], tronco: 3, pescoco: 0, olhar: 0, tornozelo: [150, 282] },
      fim: { quadril: [121, 178.5], tronco: 85, pescoco: -9, olhar: -5 },
      pega: (s) => ({ em: maoRenteAPerna(s, 10) }),
      atras: (s) => halterDePonta(s.bracoLonge.mao, COR.ferro2),
      frente: (s) => halterDePonta(s.mao, COR.ferro) + bola(s.mao, 2.6, COR.brilho),
    },
    'abducao-elastico': {
      quem: 'ela', nome: 'Abdução com mini elástico', vista: 'costas', caixa: '50 82 220 218', chao: 290,
      musculos: 'Glúteo médio (lateral do quadril)', carga: 'elastico',
      dicas: ['Na ponta do banco, elástico logo acima dos joelhos', 'Pés fixos no chão: só os joelhos abrem, o tronco fica parado', 'Volte devagar, sem deixar o elástico afrouxar'],
      erros: ['Balançar o tronco para ganhar impulso', 'Deixar os joelhos baterem um no outro na volta'],
      forca: { gluteoMedio: true }, fases: { ida: 'Abra os joelhos', topo: 'Segure', volta: 'Feche devagar', base: 'Elástico esticado' },
      tempo: { ida: 1.2, topo: 1, volta: 2.2, base: 0.4 },
      pose: (p) => { aberto = p; return { quadril: ABD.quadril.slice(), mao: [ABD.quadril[0] + 18, ABD.quadril[1] - 25], pernas: 69, escapula: 0 }; },
      atras(c) {
        c.lados.forEach((l) => {
          l.joelho = [ABD.quadril[0] + l.s * mix(25, 47, aberto), ABD.joelhoY];
          l.tornozelo = [ABD.quadril[0] + l.s * ABD.pe[0], ABD.pe[1]];
          l.cotovelo = junta(l.ombro, l.mao, L.braco, L.antebraco, -l.s); // mão abaixo do ombro: o cotovelo abre para fora
        });
        return banco(ABD.quadril[0] + 22, ABD.quadril[1] + 11, 290);
      },
      frente(c) {
        const [e, d] = c.lados.map((l) => soma(entre(l.joelho, l.quadril, 0.24), [l.s * 8.5, 0]));
        const rosto = forma(base(c.centro, [1, 0], [0, 1]), COR.pele, this.quem === 'ela'
          ? 'M-14,-3C-9,-5 -2,-9 3,-13C6,-8 10,-5 14,-3L14,3C13,11 7,17 0,17C-7,17 -13,11 -14,3z'
          : 'M-14,-6C-6,-9 6,-9 14,-6L14,3C13,11 7,17 0,17C-7,17 -13,11 -14,3z');
        return c.lados.map((l) => fuso(soma(l.quadril, [l.s * 9.5, -11]), 4.5, soma(l.quadril, [l.s * 13, 1]), 6, COR.forca)).join('') + fio(e, d, ELASTICO, 5.5) + rosto;
      },
    },
    elevacao: {
      quem: 'ela', nome: 'Elevação pélvica', vista: 'lado', caixa: '24 100 272 221', chao: 290, encosto: 22,
      musculos: 'Glúteo e posterior da coxa', carga: 'kg',
      dicas: ['Empurre o chão com os calcanhares', 'Queixo para dentro, olhando para a frente', 'No alto, aperte o glúteo por um segundo'],
      erros: ['Arquear a lombar para subir mais alto', 'Pés longe demais: no alto a canela fica em pé'],
      forca: { gluteo: true }, fases: { ida: 'Suba', topo: 'Aperte o glúteo', volta: 'Desça devagar', base: 'Prepare' },
      tempo: { ida: 1, topo: 1, volta: 2, base: 0.4 },
      // Gira em volta da quina do banco; no alto, canela em pé e joelho, quadril e ombro na mesma linha.
      // O olhar fica parado à frente: o pescoço dobra o que o tronco deita (queixo para dentro).
      inicio: { apoio: [131, 240], tronco: -55, pescoco: 18, olhar: 15, tornozelo: [237, 282] },
      fim: { tronco: -90, pescoco: 40, olhar: 28 },
      pega: (s) => ({ em: s.dobra(3.5) }),
      // A anilha de perto não é desenhada, para o quadril ficar à vista; a de longe aparece atrás do corpo.
      atras: (s) => banco(131, 240, 290) + anilha(s.dobra(3.5), 22),
      frente: (s) => bola(s.mao, 3.2, COR.brilho),
    },
    flexora: {
      quem: 'ela', nome: 'Cadeira flexora', vista: 'lado', caixa: '6 60 262 244', chao: 290, punho: true,
      musculos: 'Posterior da coxa', carga: 'placa',
      dicas: ['Ajuste o encosto: joelho na linha do eixo da máquina', 'Puxe os calcanhares para baixo e para trás', 'Volte devagar, sem deixar o peso bater'],
      erros: ['Tirar o quadril do assento para puxar', 'Esticar o joelho até travar na volta'],
      forca: { posterior: true }, fases: { ida: 'Puxe os calcanhares', topo: 'Segure', volta: 'Volte devagar', base: 'Quase estique' },
      tempo: { ida: 1.2, topo: 0.8, volta: 2.6, base: 0.5 },
      // A coxa fica presa no assento; só a canela gira, em volta do joelho, de quase esticada até passar de 90 graus.
      pose: (p) => {
        const canela = mix(24, 112, p);
        const pe = soma(FLEXORA.joelho, vetor(canela, L.canela));
        return { quadril: FLEXORA.quadril, tronco: FLEXORA.tronco, pescoco: 13, olhar: 2, tornozelo: pe, tornozelo2: soma(pe, [3, -1]), pe: canela - 90, maoEm: [161.7, 181.9] };
      },
      // Assento e encosto em cinza, para não se confundirem com o calção; o braço da máquina sai de trás do joelho.
      atras: (s) => bloco(98, 283, 124, 7, COR.ferro) + bloco(122, 226, 10, 58, COR.ferro)
        + capsula([112, 223.6], [164, 223.6], 5, COR.ferro2) + capsula(s.local([-18.5, 6]), s.local([-18.5, 64]), 5.5, COR.ferro2)
        + capsula(s.joelho, roloDaFlexora(s), 3, COR.ferro2),
      frente: (s) => bola(roloDaFlexora(s), 7.5, COR.ferro) + bola(roloDaFlexora(s), 2.4, COR.ferro2)
        + capsula(sobreACoxa(s, 0.6, 5), s.mao, 2.6, COR.ferro2) + capsula(sobreACoxa(s, 0.6, 5), sobreACoxa(s, 0.9, 5), 5, COR.ferro) + bola(s.mao, 6.3, COR.pele),
    },
    'agachamento-banco': {
      quem: 'ela', nome: 'Agachamento até o banco com halter', vista: 'lado', caixa: '44 46 232 256', chao: 290, bracoPorDentro: true,
      musculos: 'Quadríceps e glúteo', carga: 'kg',
      dicas: ['Sente para trás até só encostar no banco e suba', 'Canela quase em pé: joelho não passa da ponta do pé', 'Banco alto: a coxa não chega a ficar deitada'],
      erros: ['Desabar no banco e relaxar lá embaixo', 'Joelhos caindo para dentro na subida'],
      forca: { quadriceps: true, gluteo: true }, fases: { ida: 'Sente para trás', topo: 'Encoste de leve', volta: 'Suba', base: 'Inspire' },
      tempo: { ida: 3, topo: 0.5, volta: 1.1, base: 0.6 },
      // Agachamento parcial: a canela quase não sai do prumo e a coxa para bem antes de ficar deitada.
      // O quadril vai para trás logo no começo; o tronco inclina o que mantém o peso no meio do pé.
      pose: (p) => {
        const canela = rad(mix(2, 12.5, p));
        const coxa = rad(mix(4, 64, p));
        const k = (Math.sin(coxa) - Math.sin(rad(4))) / (Math.sin(rad(64)) - Math.sin(rad(4)));
        return { quadril: [162 + L.canela * Math.sin(canela) - L.coxa * Math.sin(coxa), 282 - L.canela * Math.cos(canela) - L.coxa * Math.cos(coxa)], tronco: mix(2, 40, k), pescoco: mix(0, -10, p), olhar: mix(0, -6, p), tornozelo: [162, 282], abre: mix(36, 50, p) };
      },
      pega: (s) => ({ em: halterNoPeito(s)([-1, 8.5]), dedos: [0, -1] }),
      atras: () => banco(142, 221, 290),
      meio: (s) => { const leva = halterNoPeito(s); return forma(leva, COR.ferro2, 'M-2.6,5L2.6,5L2.6,25L-2.6,25z') + forma(leva, COR.ferro, CABECA_HALTER) + forma(leva, COR.ferro, desce30(CABECA_HALTER)); },
    },
    'leg-press': {
      quem: 'ela', nome: 'Leg press', vista: 'lado', caixa: '0 116 254 190', chao: 290, punho: true, bracoPorDentro: true,
      musculos: 'Quadríceps e glúteo', carga: 'placa',
      dicas: ['Pés altos na plataforma, na largura do quadril', 'Desça até o joelho dobrar uns 90 graus, não mais', 'Empurre pelos calcanhares e pare antes de travar'],
      erros: ['Descer demais e descolar o quadril do assento', 'Travar os joelhos com as pernas esticadas'],
      forca: { quadriceps: true, gluteo: true }, fases: { ida: 'Desça devagar', topo: 'Joelho a 90 graus', volta: 'Empurre', base: 'Sem travar o joelho' },
      tempo: { ida: 2.6, topo: 0.5, volta: 1.3, base: 0.5 },
      // A plataforma só anda na linha dos trilhos; o pé fica chapado nela e o quadril não sai do assento.
      pose: (p) => {
        const pe = naPrensa(mix(curso(18), curso(86), p), PRESS.alto);
        return { quadril: PRESS.quadril, tronco: PRESS.tronco, pescoco: 0, olhar: 0, tornozelo: pe, tornozelo2: soma(pe, [1, 1]), pe: -135, maoEm: soma(PRESS.quadril, [-8, 9]) };
      },
      atras: (s) => {
        const ao = (s.tornozelo[0] - PRESS.quadril[0]) * PRESS.d[0] + (s.tornozelo[1] - PRESS.quadril[1]) * PRESS.d[1] + 11.5; // a chapa onde o pé pisa
        const topo = naPrensa(152, -48);
        return bloco(44, 284, n(topo[0] - 40), 6, COR.ferro2) + capsula(topo, [topo[0], 286], 3.5, COR.ferro2) + capsula(s.local([-18.5, 30]), [s.local([-18.5, 30])[0], 286], 3.5, COR.ferro2)
          + capsula(naPrensa(-4, -48), topo, 3.5, COR.ferro2)
          + capsula(s.local([-18.5, -40]), s.local([-18.5, 62]), 5.5, COR.ferro2)
          + capsula(soma(s.quadril, [-13, 19.6]), soma(s.quadril, [15, 14.4]), 4.5, COR.ferro2)
          + capsula(naPrensa(ao - 2, -48), naPrensa(ao + 30, -48), 6.5, COR.ferro)
          + capsula(naPrensa(ao + 6, -44), naPrensa(ao + 6, PRESS.alto - 6), 3, COR.ferro2)
          + anilha(naPrensa(ao + 24, -14), 17)
          + capsula(naPrensa(ao, -44), naPrensa(ao, PRESS.alto + 30), 3.5, COR.ferro);
      },
    },
    panturrilha: {
      quem: 'ela', nome: 'Panturrilha em pé', vista: 'lado', caixa: '48 36 250 266', chao: 290, punho: true,
      musculos: 'Panturrilha', carga: null,
      dicas: ['Suba o mais alto que conseguir, na ponta dos pés', 'Segure um segundo lá em cima', 'Desça devagar, contando até três'],
      erros: ['Subir e descer quicando, sem controle', 'Dobrar os joelhos para ajudar a subir'],
      forca: { panturrilha: true }, fases: { ida: 'Suba na ponta dos pés', topo: 'Segure', volta: 'Desça devagar', base: 'Calcanhar no chão' },
      tempo: { ida: 1, topo: 1, volta: 2.6, base: 0.4 },
      // O pé gira em volta da planta, que não sai do chão; o corpo inteiro sobe reto e vai um pouco à frente.
      pose: (p) => {
        const a = rad(30 * p);
        const t = [195 - 23 * Math.cos(a) + 8 * Math.sin(a), 290 - 23 * Math.sin(a) - 8 * Math.cos(a)];
        return { quadril: [t[0] + 1.5, t[1] - 109.4], tronco: 1.5, pescoco: 0, olhar: 0, tornozelo: t, pe: 30 * p, maoEm: [223, 150] };
      },
      atras: () => bloco(226, 118, 8, 172, COR.ferro2) + bloco(214, 284, 32, 6, COR.ferro2),
    },
    'coice-cabo': {
      quem: 'ela', nome: 'Coice no cabo', vista: 'lado', caixa: '52 44 236 258', chao: 290, punho: true,
      musculos: 'Glúteo', carga: 'placa',
      dicas: ['Tronco um pouco inclinado, barriga firme', 'Leve o calcanhar para trás até o glúteo apertar', 'Faça todas de um lado, depois troque a perna'],
      erros: ['Arquear a lombar para a perna subir mais', 'Balançar a perna usando impulso'],
      forca: { gluteo: true }, fases: { ida: 'Calcanhar para trás', topo: 'Aperte o glúteo', volta: 'Volte devagar', base: 'Prepare' },
      tempo: { ida: 1.2, topo: 1, volta: 2.2, base: 0.4 },
      // Só o quadril da perna de trabalho se mexe: o tronco e a perna de apoio ficam parados o tempo todo.
      pose: (p) => {
        const coxa = mix(12, -34, p);
        const canela = coxa - mix(26, 12, p);
        const joelho = soma(COICE.quadril, vetor(90 - coxa, L.coxa));
        return { quadril: COICE.quadril, tronco: 22, pescoco: -10, olhar: -4, tornozelo: soma(joelho, vetor(90 - canela, L.canela)), pe: mix(0, 38, p), tornozelo2: [153, 282], pe2: 0, maoEm: [231, 134] };
      },
      atras: (s) => {
        const sobe = Math.max(0, dist(COICE.roldana, tira(s)) - 89.4); // as placas sobem o que o cabo é puxado
        return bloco(236, 70, 10, 220, COR.ferro2) + bloco(236, 70, 40, 7, COR.ferro2) + bloco(222, 284, 62, 6, COR.ferro2)
          + bloco(262, 77, 2, 207, COR.ferro2) + bloco(252, 240, 22, 44, COR.ferro2) + bloco(252, 218 - sobe, 22, 22, COR.ferro);
      },
      frente: (s) => {
        const u = adiante(s.joelho, s.tornozelo, s.o);
        const em = tira(s);
        return fio(soma(em, vezes(u, 5)), COICE.roldana, COR.ferro, 1.8) + capsula(soma(em, vezes(u, -5.4)), soma(em, vezes(u, 5.4)), 2.8, COR.ferro)
          + bola(COICE.roldana, 6, COR.ferro) + bola(COICE.roldana, 2.2, COR.brilho);
      },
    },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
