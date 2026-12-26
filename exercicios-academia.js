/* Exercícios: academia, pernas e glúteo. Formato em boneco.js. */
(function (raiz) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./boneco.js') : raiz.Boneco;
  const { COR, banco, anilha, bola, forma, halterNoPeito, CABECA_HALTER, desce30 } = B.pecas;

  B.registrar({
    elevacao: {
      quem: 'ela', nome: 'Elevação pélvica', vista: 'lado', caixa: '24 100 272 221', chao: 290, encosto: 22,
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
    agachamento: {
      quem: 'ela', nome: 'Agachamento com halter', vista: 'lado', caixa: '0 36 320 284', chao: 290, bracoPorDentro: true,
      forca: { quadriceps: true, gluteo: true }, fases: { ida: 'Desça devagar', topo: 'Segure', volta: 'Suba', base: 'Inspire' },
      tempo: { ida: 3, topo: 1, volta: 1, base: 0.6 },
      // O quadril vai para trás logo no começo e depois desce; o tronco inclina o que mantém o peso no meio do pé.
      inicio: { quadril: [165, 172.6], tronco: 2, pescoco: 0, olhar: 0, tornozelo: [162, 282], abre: 36 },
      passos: [{ em: 0.25, quadril: [147.8, 189.9], tronco: 20 }, { em: 0.5, quadril: [141.6, 207.3], tronco: 27.5 }, { em: 0.75, quadril: [137.6, 224.7], tronco: 32.5 }],
      fim: { quadril: [136.4, 242], tronco: 34.5, pescoco: -10, olhar: -6, abre: 52 },
      pega: (s) => ({ em: halterNoPeito(s)([-1, 8.5]), dedos: [0, -1] }),
      meio: (s) => { const leva = halterNoPeito(s); return forma(leva, COR.ferro2, 'M-2.6,5L2.6,5L2.6,25L-2.6,25z') + forma(leva, COR.ferro, CABECA_HALTER) + forma(leva, COR.ferro, desce30(CABECA_HALTER)); },
    },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
