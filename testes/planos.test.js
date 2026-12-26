const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../treinos.js');

const carregar = () => import('../gerador/enviar-planos.mjs');

test('cada plano vai para a pessoa escolhida e vence o que já estava na planilha', async () => {
  const { registrosDe } = await carregar();
  const planos = { ela: { titulo: 'A', boneco: 'ela' }, ele: { titulo: 'B', boneco: 'ele' } };
  const r = registrosDe(planos, { ela: 'p2', ele: 'p1' }, { planos: { p2: { atualizadoEm: 9000 } } }, 5000);
  assert.deepEqual(r.map((x) => [x.colecao, x.id, x.dados.pessoa, x.dados.titulo, x.atualizadoEm]), [['planos', 'p2', 'p2', 'A', 9001], ['planos', 'p1', 'p1', 'B', 5000]]);
});

test('conhece os exercícios do app', async () => {
  const { idsDosExercicios } = await carregar();
  const ids = idsDosExercicios();
  assert.ok(ids.includes('elevacao'));
  assert.deepEqual(T.validar({ titulo: 't', atividade: 'a', aquecimento: 'b', boneco: 'ela', dias: [{ semana: 1, nome: 'x', blocos: [{ series: 1, descanso: 0, itens: [{ ex: 'elevacao', reps: '1' }] }] }] }, ids), []);
});
