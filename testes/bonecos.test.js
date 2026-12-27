const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../boneco.js');

const raiz = path.join(__dirname, '..');
fs.readdirSync(raiz).filter((f) => /^exercicios-.*\.js$/.test(f)).forEach((f) => require(path.join(raiz, f)));
const todos = Object.entries(B.EXERCICIOS);

test('todo exercício tem o que a tela mostra', () => {
  assert.ok(todos.length >= 3);
  todos.forEach(([id, e]) => {
    assert.match(id, /^[a-z]+(-[a-z]+)*$/, id);
    assert.ok(e.nome && e.nome.length <= 40, id + ': nome');
    assert.match(e.caixa, /^-?\d+ -?\d+ \d+ \d+$/, id + ': caixa');
    assert.ok(['ela', 'ele'].includes(e.quem) && ['lado', 'costas'].includes(e.vista) && e.chao > 0, id);
    assert.ok(e.musculos && e.musculos.length <= 60, id + ': musculos');
    assert.equal((e.dicas || []).length, 3, id + ': dicas');
    assert.equal((e.erros || []).length, 2, id + ': erros');
    [...e.dicas, ...e.erros].forEach((x) => assert.ok(x.length >= 10 && x.length <= 80, `${id}: "${x}" tem ${x.length}`));
    assert.ok(['kg', 'placa', 'elastico', null].includes(e.carga), id + ': carga');
    if (e.tempo.ciclo) assert.ok(e.tempo.ciclo > 0.3 && e.pose, id);
    else ['ida', 'topo', 'volta', 'base'].forEach((k) => assert.ok(e.tempo[k] >= 0 && e.fases[k] !== undefined, `${id}: ${k}`));
  });
});

const numeros = (svg) => (svg.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
const duracao = (e) => e.tempo.ciclo || e.tempo.ida + e.tempo.topo + e.tempo.volta + e.tempo.base;

test('nenhum boneco some, pula ou quebra ao longo do movimento, com ela ou com ele', () => {
  todos.forEach(([id, e]) => ['ela', 'ele'].forEach((quem) => {
    let antes = null;
    for (let t = 0; t <= duracao(e) * 1.2; t += 1 / 30) {
      const m = B.momento(e, t);
      assert.ok(m.p >= 0 && m.p <= 1, id);
      const svg = B.desenhar(e, m.p, m.v, quem);
      assert.ok(!/NaN|undefined|null|Infinity/.test(svg), `${id} em ${t.toFixed(2)} s`);
      const partes = B.quadro(e, m.p, 0, quem).ctx;
      const pontos = e.vista === 'lado' ? [partes.ombro, partes.quadril, partes.joelho, partes.tornozelo, partes.cotovelo, partes.mao, partes.centro] : [partes.centro, partes.quadril, ...partes.lados.flatMap((l) => [l.ombro, l.cotovelo, l.mao, l.joelho, l.tornozelo])];
      if (antes) pontos.forEach((q, i) => assert.ok(Math.hypot(q[0] - antes[i][0], q[1] - antes[i][1]) < 16, `${id}, ${quem}: a junta ${i} pula em ${t.toFixed(2)} s`));
      antes = pontos;
      assert.ok(numeros(svg).length > 100, id);
    }
  }));
});

test('de lado, ossos têm sempre o mesmo comprimento e as mãos e os pés ficam ao alcance', () => {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  todos.filter(([, e]) => e.vista === 'lado').forEach(([id, e]) => {
    for (let p = 0; p <= 1.0001; p += 0.05) {
      const s = B.quadro(e, Math.min(1, p), 0).ctx;
      const perto = (valor, certo, folga, qual) => assert.ok(Math.abs(valor - certo) <= folga, `${id} em ${p.toFixed(2)}: ${qual} ${valor.toFixed(1)}, devia ser ${certo}`);
      perto(d(s.ombro, s.quadril), B.L.tronco, 0.6, 'tronco');
      perto(d(s.quadril, s.joelho), B.L.coxa, 0.6, 'coxa');
      perto(d(s.joelho, s.tornozelo), B.L.canela, 1.2, 'canela');
      perto(d(s.ombro, s.cotovelo), B.L.braco, 0.6, 'braço');
      assert.ok(d(s.cotovelo, s.mao) <= B.L.antebraco + 1.5, `${id} em ${p.toFixed(2)}: antebraço esticado a ${d(s.cotovelo, s.mao).toFixed(1)}`);
    }
  });
});

test('manequim em pé, de frente e de costas: pinta o que foi pedido e não quebra', () => {
  ['ela', 'ele'].forEach((quem) => {
    const limpo = B.corpoInteiro(quem, {});
    assert.match(limpo.caixa, /^-?\d+ -?\d+ \d+ \d+$/);
    assert.ok(limpo.svg.length > 2000 && !/NaN|undefined|null|Infinity/.test(limpo.svg), quem);
    assert.ok(!limpo.svg.includes(B.pecas.COR.forca) && !limpo.svg.includes(B.pecas.COR.ajuda), 'sem nada pedido, tudo cinza');
    const [, , largura, altura] = limpo.caixa.split(' ').map(Number);
    const pintado = B.corpoInteiro(quem, { forca: { gluteo: true, peitoral: true }, ajuda: { panturrilha: true } });
    assert.ok(!/NaN|undefined|null|Infinity/.test(pintado.svg), quem);
    assert.equal(pintado.svg.split(`fill="${B.pecas.COR.forca}"`).length - 1, 4, 'dois lados do peitoral na frente e do glúteo atrás');
    assert.ok(pintado.svg.includes(B.pecas.COR.ajuda));
    // Nenhum ponto do desenho cai fora da caixa.
    const pares = [...pintado.svg.matchAll(/(?:[MLC]|^|\s)(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)(?= |[LCAz"])/g)];
    assert.ok(pares.length > 100);
    pares.forEach(([, x, y]) => assert.ok(+x >= -2 && +x <= largura + 2 && +y >= -2 && +y <= altura + 2, `${quem}: ${x},${y}`));
    const bolas = [...pintado.svg.matchAll(/<circle cx="(-?[\d.]+)" cy="(-?[\d.]+)" r="([\d.]+)"/g)];
    assert.ok(bolas.length >= 6, 'cabeças, ombros e glúteos');
    bolas.forEach(([, x, y, r]) => assert.ok(+x - r >= -2 && +x + +r <= largura + 2 && +y - r >= -2 && +y + +r <= altura + 2, `${quem}: círculo em ${x},${y}`));
  });
});
