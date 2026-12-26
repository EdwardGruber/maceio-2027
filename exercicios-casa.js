/* Exercícios: barra, elástico e corrida. Formato em boneco.js. */
(function (raiz) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./boneco.js') : raiz.Boneco;
  const { COR, banco, anilha, bola, forma, halterNoPeito, CABECA_HALTER, desce30 } = B.pecas;

  B.registrar({
    barra: {
      quem: 'ele', nome: 'Barra fixa', vista: 'costas', caixa: '0 0 320 360', chao: 345, pendurado: true,
      forca: { dorsal: true }, fases: { ida: 'Puxe', topo: 'Queixo acima da barra', volta: 'Desça devagar', base: 'Braços esticados' },
      tempo: { ida: 1.2, topo: 1, volta: 2.2, base: 0.7 },
      // Pendurado com o ombro junto da orelha; primeiro o ombro desce (passos), só depois o cotovelo dobra,
      // indo para baixo e um pouco para a frente, até apontar para o chão ao lado das costelas.
      // O quadril do começo fica abaixo do alcance de propósito: `pendurado` o segura com o braço esticado.
      inicio: { quadril: [160, 212], mao: [205, 58], pernas: 109.9, escapula: 7, antebraco: 4 },
      passos: [{ em: 0.14, quadril: [160, 203], escapula: 0 }, { em: 0.17, quadril: [160, 203] }, { em: 0.55, antebraco: 15 }],
      fim: { quadril: [160, 130], escapula: 0, antebraco: 7 },
      atras: () => `<path d="M40 0h10v58H40zM270 0h10v58h-10z" fill="${COR.ferro2}"/><path d="M28 54h264v8H28z" fill="${COR.ferro}"/>`,
    },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
