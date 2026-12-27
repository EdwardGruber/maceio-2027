const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../regras.js');

// 2027-01-04 é segunda-feira.
function jogo(inicio = '2027-01-04', viagem = '2027-07-10') {
  const e = R.estadoNovo();
  e.config.jogo = { id: 'jogo', inicio, viagem, atualizadoEm: 1 };
  e.pessoas.p1 = { id: 'p1', nome: 'Téo', atualizadoEm: 1 };
  e.pessoas.p2 = { id: 'p2', nome: 'Bia', atualizadoEm: 1 };
  return e;
}
let n = 0;
const treino = (e, pessoa, dia, extra = {}) => { const id = `${pessoa}|${dia}|${++n}`; e.treinos[id] = { id, pessoa, dia, atualizadoEm: 1, criadoEm: n, ...extra }; return id; };
const agua = (e, pessoa, dia, ml) => { e.agua[`${pessoa}|${dia}`] = { id: `${pessoa}|${dia}`, pessoa, dia, ml, atualizadoEm: 1 }; };
const sono = (e, pessoa, dia, minutos, nota = 3) => { e.sono[`${pessoa}|${dia}`] = { id: `${pessoa}|${dia}`, pessoa, dia, minutos, nota, atualizadoEm: 1 }; };
const peso = (e, pessoa, dia, kg) => { e.pesos[`${pessoa}|${dia}`] = { id: `${pessoa}|${dia}`, pessoa, dia, kg, atualizadoEm: 1 }; };

test('datas atravessam mês, ano e 29 de fevereiro', () => {
  assert.equal(R.somaDias('2027-01-31', 1), '2027-02-01');
  assert.equal(R.somaDias('2026-12-31', 1), '2027-01-01');
  assert.equal(R.somaDias('2028-02-28', 1), '2028-02-29');
  assert.equal(R.somaDias('2027-03-01', -1), '2027-02-28');
  assert.equal(R.diasEntre('2027-03-18', '2027-07-10'), 114);
  assert.equal(R.segundaDe('2027-01-04'), '2027-01-04');
  assert.equal(R.segundaDe('2027-01-10'), '2027-01-04');
  assert.equal(R.hojeLocal(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
});

test('meta de água: 35 ml por kg, de 50 em 50, até 4 litros', () => {
  assert.equal(R.metaAgua(80), 2800);
  assert.equal(R.metaAgua(57), 2000);
  assert.equal(R.metaAgua(130), 4000);
});

test('treino vale 3, uma vez por dia; água e sono valem 1', () => {
  const e = jogo();
  peso(e, 'p1', '2027-01-04', 80);
  treino(e, 'p1', '2027-01-05');
  treino(e, 'p1', '2027-01-05');
  assert.equal(R.resumoDia(e, 'p1', '2027-01-05').pontos, 3);
  assert.equal(R.resumoDia(e, 'p1', '2027-01-05').treinos.length, 2);
  agua(e, 'p1', '2027-01-05', 2799);
  assert.equal(R.resumoDia(e, 'p1', '2027-01-05').pontos, 3);
  agua(e, 'p1', '2027-01-05', 2800);
  sono(e, 'p1', '2027-01-05', 419);
  assert.equal(R.resumoDia(e, 'p1', '2027-01-05').pontos, 4);
  sono(e, 'p1', '2027-01-05', 420, 1);
  assert.equal(R.resumoDia(e, 'p1', '2027-01-05').pontos, 5);
  agua(e, 'p1', '2027-01-05', 9000);
  assert.equal(R.resumoDia(e, 'p1', '2027-01-05').pontos, 5);
});

test('registro excluído não conta', () => {
  const e = jogo();
  const id = treino(e, 'p1', '2027-01-05');
  e.treinos[id].excluido = true;
  assert.equal(R.total(e, 'p1', '2027-01-05'), 0);
});

test('contam os dias do início até a véspera da viagem', () => {
  const e = jogo('2027-01-04', '2027-01-08');
  ['2027-01-03', '2027-01-04', '2027-01-07', '2027-01-08'].forEach((d) => treino(e, 'p1', d));
  assert.equal(R.total(e, 'p1', '2027-02-01'), 6);
  assert.equal(R.diasDeTreino(e, 'p1', '2027-02-01'), 2);
  assert.equal(R.diaVale(e, '2027-01-08'), false);
});

test('registro com data futura não entra no total', () => {
  const e = jogo();
  treino(e, 'p1', '2027-01-09');
  assert.equal(R.total(e, 'p1', '2027-01-05'), 0);
});

test('só dá para mexer em hoje e ontem, dentro da competição', () => {
  const e = jogo('2027-01-04', '2027-01-20');
  assert.equal(R.podeEditar(e, '2027-01-10', '2027-01-10'), true);
  assert.equal(R.podeEditar(e, '2027-01-09', '2027-01-10'), true);
  assert.equal(R.podeEditar(e, '2027-01-08', '2027-01-10'), false);
  assert.equal(R.podeEditar(e, '2027-01-11', '2027-01-10'), false);
  assert.equal(R.podeEditar(e, '2027-01-03', '2027-01-04'), false);
  assert.equal(R.podeEditar(e, '2027-01-19', '2027-01-20'), true);
  assert.equal(R.podeEditar(e, '2027-01-20', '2027-01-20'), false);
});

test('peso novo não muda a meta dos dias anteriores', () => {
  const e = jogo();
  assert.equal(R.pesoEm(e, 'p1', '2027-01-05'), null);
  assert.equal(R.resumoDia(e, 'p1', '2027-01-05').meta, null);
  peso(e, 'p1', '2027-01-06', 80);
  peso(e, 'p1', '2027-02-06', 70);
  assert.equal(R.pesoEm(e, 'p1', '2027-01-05'), 80, 'sem peso anterior, vale o primeiro');
  assert.equal(R.pesoEm(e, 'p1', '2027-02-05'), 80);
  assert.equal(R.pesoEm(e, 'p1', '2027-02-06'), 70);
});

test('sem peso, a água não vale ponto e não quebra', () => {
  const e = jogo();
  agua(e, 'p2', '2027-01-05', 5000);
  const d = R.resumoDia(e, 'p2', '2027-01-05');
  assert.equal(d.pontos, 0);
  assert.equal(d.aguaPct, null);
});

test('semana só é decidida depois do domingo', () => {
  const e = jogo();
  treino(e, 'p1', '2027-01-05');
  assert.deepEqual(R.semanas(e, '2027-01-10'), { p1: 0, p2: 0, empates: 0 });
  assert.deepEqual(R.semanas(e, '2027-01-11'), { p1: 1, p2: 0, empates: 0 });
  treino(e, 'p2', '2027-01-12');
  assert.deepEqual(R.semanas(e, '2027-01-25'), { p1: 1, p2: 1, empates: 1 });
});

test('vencedor de cada semana: vazio enquanto não fecha ou fora do jogo', () => {
  const e = jogo();
  treino(e, 'p2', '2027-01-05');
  assert.equal(R.vencedorDaSemana(e, '2027-01-04', '2027-01-10'), '');
  assert.equal(R.vencedorDaSemana(e, '2027-01-04', '2027-01-11'), 'p2');
  assert.equal(R.vencedorDaSemana(e, '2027-01-11', '2027-01-18'), 'empate');
  assert.equal(R.vencedorDaSemana(e, '2026-12-21', '2027-01-18'), '');
  assert.equal(R.vencedorDaSemana(e, '2027-07-12', '2027-09-01'), '');
});

test('origem dos pontos soma o total', () => {
  const e = jogo();
  peso(e, 'p1', '2027-01-04', 80);
  treino(e, 'p1', '2027-01-05');
  treino(e, 'p1', '2027-01-06');
  agua(e, 'p1', '2027-01-06', 2800);
  agua(e, 'p1', '2027-01-07', 1000);
  sono(e, 'p1', '2027-01-07', 430);
  sono(e, 'p1', '2027-01-03', 480);
  const o = R.origem(e, 'p1', '2027-01-20');
  assert.deepEqual(o, { treino: 6, agua: 1, sono: 1 });
  assert.equal(o.treino + o.agua + o.sono, R.total(e, 'p1', '2027-01-20'));
  assert.deepEqual(R.origem(e, 'p2', '2027-01-20'), { treino: 0, agua: 0, sono: 0 });
});

test('semana cortada pela viagem conta, e as seguintes não', () => {
  const e = jogo('2027-01-04', '2027-01-13');
  treino(e, 'p1', '2027-01-12');
  assert.deepEqual(R.semanas(e, '2027-01-12'), { p1: 0, p2: 0, empates: 1 });
  assert.deepEqual(R.semanas(e, '2027-03-01'), { p1: 1, p2: 0, empates: 1 });
});

test('pontos da semana', () => {
  const e = jogo();
  treino(e, 'p1', '2027-01-10');
  treino(e, 'p1', '2027-01-11');
  treino(e, 'p1', '2027-01-13');
  assert.equal(R.pontosDaSemana(e, 'p1', '2027-01-11', '2027-01-13'), 6);
});

test('sequência não zera enquanto o dia de hoje está aberto', () => {
  const e = jogo();
  ['2027-01-06', '2027-01-07', '2027-01-08'].forEach((d) => treino(e, 'p1', d));
  assert.equal(R.sequencia(e, 'p1', '2027-01-08'), 3);
  assert.equal(R.sequencia(e, 'p1', '2027-01-09'), 3);
  assert.equal(R.sequencia(e, 'p1', '2027-01-10'), 0);
  assert.equal(R.sequencia(e, 'p2', '2027-01-08'), 0);
});

test('médias usam só os dias com registro, com a água limitada a 100', () => {
  const e = jogo();
  assert.deepEqual(R.medias(e, 'p1', '2027-01-08'), { agua: null, sono: null, nota: null });
  peso(e, 'p1', '2027-01-04', 80);
  agua(e, 'p1', '2027-01-05', 1400);
  agua(e, 'p1', '2027-01-06', 9000);
  sono(e, 'p1', '2027-01-05', 400, 2);
  sono(e, 'p1', '2027-01-07', 500, 5);
  assert.deepEqual(R.medias(e, 'p1', '2027-01-08'), { agua: 75, sono: 450, nota: 3.5 });
});

test('placar: pontos, depois dias de treino, depois empate', () => {
  const e = jogo();
  assert.deepEqual(R.placar(e, '2027-01-20'), { p1: 0, p2: 0, lider: null, diferenca: 0, criterio: 'empate' });
  treino(e, 'p1', '2027-01-05');
  assert.deepEqual(R.placar(e, '2027-01-20'), { p1: 3, p2: 0, lider: 'p1', diferenca: 3, criterio: 'pontos' });
  ['2027-01-05', '2027-01-06', '2027-01-07'].forEach((d) => sono(e, 'p2', d, 480));
  assert.deepEqual(R.placar(e, '2027-01-20'), { p1: 3, p2: 3, lider: 'p1', diferenca: 0, criterio: 'dias' });
});

test('contagem, liberação do depois e votos', () => {
  const e = jogo();
  assert.equal(R.faltam(e, '2027-03-18'), 114);
  assert.equal(R.liberaDepois(e, '2027-07-02'), false);
  assert.equal(R.liberaDepois(e, '2027-07-03'), true);
  assert.deepEqual(R.resultadoDosVotos(e), { completo: false, vencedor: null });
  e.votos.p1 = { id: 'p1', pessoa: 'p1', voto: 'p2', atualizadoEm: 1 };
  assert.deepEqual(R.resultadoDosVotos(e), { completo: false, vencedor: null });
  e.votos.p2 = { id: 'p2', pessoa: 'p2', voto: 'p2', atualizadoEm: 1 };
  assert.deepEqual(R.resultadoDosVotos(e), { completo: true, vencedor: 'p2' });
  e.votos.p2.voto = 'p1';
  assert.deepEqual(R.resultadoDosVotos(e), { completo: true, vencedor: null });
});

test('sem jogo configurado nada quebra', () => {
  const e = R.estadoNovo();
  assert.equal(R.config(e), null);
  assert.equal(R.total(e, 'p1', '2027-01-05'), 0);
  assert.equal(R.faltam(e, '2027-01-05'), null);
  assert.deepEqual(R.semanas(e, '2027-01-05'), { p1: 0, p2: 0, empates: 0 });
});

test('semana decidida: só depois que o último dia dela não aceita mais correção', () => {
  const e = jogo('2027-01-04', '2027-01-21'); // a viagem cai numa quinta
  assert.equal(R.semanaDecidida(e, '2027-01-04'), null, 'no primeiro dia nada fechou');
  assert.equal(R.semanaDecidida(e, '2027-01-10'), null, 'domingo ainda está em jogo');
  treino(e, 'p2', '2027-01-05');
  treino(e, 'p1', '2027-01-06');
  treino(e, 'p1', '2027-01-07');
  assert.equal(R.vencedorDaSemana(e, '2027-01-04', '2027-01-11'), 'p1', 'na segunda o Placar já mostra a semana fechada');
  assert.equal(R.semanaDecidida(e, '2027-01-11'), null, 'mas o domingo ainda aceita registro: o vencedor pode virar');
  assert.deepEqual(R.semanaDecidida(e, '2027-01-12'), { seg: '2027-01-04', vencedor: 'p1', p1: 6, p2: 3 }, 'na terça não muda mais');
  assert.equal(R.semanaDecidida(e, '2027-01-17').seg, '2027-01-04', 'no domingo seguinte ainda é a mesma');
  assert.equal(R.semanaDecidida(e, '2027-01-18'), null, 'na segunda, a que acabou de fechar ainda pode virar');
  assert.deepEqual(R.semanaDecidida(e, '2027-01-19'), { seg: '2027-01-11', vencedor: 'empate', p1: 0, p2: 0 });
  treino(e, 'p2', '2027-01-19');
  assert.equal(R.semanaDecidida(e, '2027-01-21').seg, '2027-01-11', 'no dia da viagem a véspera ainda aceita correção');
  assert.deepEqual(R.semanaDecidida(e, '2027-01-22'), { seg: '2027-01-18', vencedor: 'p2', p1: 0, p2: 3 }, 'um dia depois, a última semana, fechada no meio, está decidida');
  assert.equal(R.semanaDecidida(e, '2027-02-20'), null, 'semanas depois, não há mais o que festejar');
  assert.equal(R.semanaDecidida(R.estadoNovo(), '2027-01-12'), null);
});
