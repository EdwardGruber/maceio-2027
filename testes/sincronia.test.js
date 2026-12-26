const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../sincronia.js');
const R = require('../regras.js');

const reg = (id, atualizadoEm, extra = {}) => ({ id, atualizadoEm, ...extra });
const remoto = (colecao, dados) => ({ colecao, id: dados.id, atualizadoEm: dados.atualizadoEm, dados });

test('a edição mais recente vence, registro por registro', () => {
  const e = R.estadoNovo();
  e.agua['p1|2027-01-05'] = reg('p1|2027-01-05', 20, { ml: 500 });
  assert.equal(S.aplicarRemotos(e, [remoto('agua', reg('p1|2027-01-05', 10, { ml: 100 }))]), false);
  assert.equal(e.agua['p1|2027-01-05'].ml, 500);
  assert.equal(S.aplicarRemotos(e, [remoto('agua', reg('p1|2027-01-05', 30, { ml: 900 }))]), true);
  assert.equal(e.agua['p1|2027-01-05'].ml, 900);
  assert.equal(S.aplicarRemotos(e, [remoto('coisa-nova', reg('x', 1))]), false, 'coleção desconhecida é ignorada');
});

test('mudanças levam o id inteiro, mesmo com barras', () => {
  const e = R.estadoNovo();
  const id = 'p1|2027-01-05|ab12';
  e.treinos[id] = reg(id, 5, { excluido: true });
  assert.deepEqual(S.montarMudancas(e, { ['treinos|' + id]: 1, 'agua|sumiu': 1 }), [{ colecao: 'treinos', id, atualizadoEm: 5, excluido: true, dados: e.treinos[id] }]);
});

test('registro editado durante o envio continua na fila', () => {
  const e = R.estadoNovo();
  e.agua.a = reg('a', 20);
  const pendentes = { 'agua|a': 1 };
  S.limparEnviados(pendentes, [{ colecao: 'agua', id: 'a', atualizadoEm: 10 }], e);
  assert.ok(pendentes['agua|a']);
  S.limparEnviados(pendentes, [{ colecao: 'agua', id: 'a', atualizadoEm: 20 }], e);
  assert.deepEqual(pendentes, {});
});

test('chamar: resposta com erro, sem JSON e fora do ar viram erros com nome', async () => {
  const com = (r) => S.chamar({ url: 'u', chave: 'c', corpo: { desde: 0 }, buscar: async (u, o) => { assert.equal(JSON.parse(o.body).chave, 'c'); return r; } });
  assert.deepEqual(await com({ ok: true, json: async () => ({ ok: true, seq: 3 }) }), { ok: true, seq: 3 });
  await assert.rejects(com({ ok: true, json: async () => ({ ok: false, erro: 'chave' }) }), /^Error: chave$/);
  await assert.rejects(com({ ok: true, json: async () => { throw new Error('x'); } }), /^Error: resposta$/);
  await assert.rejects(com({ ok: false }), /^Error: http$/);
  await assert.rejects(S.chamar({ url: 'u', chave: 'c', corpo: {}, buscar: async () => { throw new TypeError('Failed to fetch'); } }), /^Error: rede$/);
});

function local() {
  const e = R.estadoNovo();
  e.config.jogo = reg('jogo', 900, { inicio: '2027-02-01', viagem: '2027-08-01' });
  e.pessoas.p1 = reg('p1', 900, { nome: 'Bia', altura: 165 });
  e.pessoas.p2 = reg('p2', 900, { nome: 'Téo' });
  e.agua['p1|2027-01-05'] = reg('p1|2027-01-05', 5, { pessoa: 'p1', dia: '2027-01-05', ml: 700 });
  e.treinos['p1|2027-01-05|k'] = reg('p1|2027-01-05|k', 5, { pessoa: 'p1', dia: '2027-01-05', foto: 'foto-1' });
  e.treinos['p2|2027-01-05|z'] = reg('p2|2027-01-05|z', 5, { pessoa: 'p2', dia: '2027-01-05', foto: 'foto-2' });
  e.reacoes['p2|2027-01-05|z|p1'] = reg('p2|2027-01-05|z|p1', 5, { treino: 'p2|2027-01-05|z', pessoa: 'p1' });
  e.votos.p1 = reg('p1', 5, { pessoa: 'p1', voto: 'p2' });
  e.escolhas.p1 = reg('p1', 5, { pessoa: 'p1', meta: 'p1|77' });
  e.pedidos['p1|77'] = reg('p1|77', 5, { pessoa: 'p1', criadoEm: 77 });
  return e;
}
const planilha = [
  remoto('config', reg('jogo', 10, { inicio: '2027-01-04', viagem: '2027-07-10' })),
  remoto('pessoas', reg('p1', 10, { nome: 'Téo' })),
  remoto('pessoas', reg('p2', 10, { nome: 'Bia' })),
  remoto('agua', reg('p1|2027-01-05', 8, { pessoa: 'p1', dia: '2027-01-05', ml: 300 })),
];

test('conectar trocando de lado leva tudo, com ids e campos trocados', () => {
  const { estado, pendentes } = S.juntarAoConectar({ estado: local(), eu: 'p1', registros: planilha, souEu: 'p2' });
  assert.equal(estado.config.jogo.inicio, '2027-01-04', 'as datas da planilha valem, mesmo mais antigas');
  assert.equal(estado.pessoas.p1.nome, 'Téo');
  assert.equal(estado.pessoas.p2.nome, 'Bia');
  assert.equal(estado.agua['p1|2027-01-05'].ml, 300, 'a água da outra pessoa não é tocada');
  assert.equal(estado.agua['p2|2027-01-05'].ml, 700);
  assert.equal(estado.agua['p2|2027-01-05'].pessoa, 'p2');
  assert.equal(estado.treinos['p2|2027-01-05|k'].foto, 'foto-1');
  assert.equal(estado.reacoes['p1|2027-01-05|z|p2'].treino, 'p1|2027-01-05|z');
  assert.equal(estado.reacoes['p1|2027-01-05|z|p2'].pessoa, 'p2');
  assert.equal(estado.votos.p2.voto, 'p1');
  assert.equal(estado.escolhas.p2.meta, 'p2|77');
  assert.equal(estado.pedidos['p2|77'].id, 'p2|77');
  assert.ok(pendentes['agua|p2|2027-01-05']);
  assert.ok(pendentes['treinos|p2|2027-01-05|k']);
  assert.ok(!pendentes['config|jogo'] && !pendentes['pessoas|p1'] && !pendentes['agua|p1|2027-01-05']);
});

test('a altura e o objetivo deste aparelho entram se a planilha não tiver', () => {
  const { estado, pendentes } = S.juntarAoConectar({ estado: local(), eu: 'p1', registros: planilha, souEu: 'p2' });
  assert.equal(estado.pessoas.p2.altura, 165);
  assert.ok(estado.pessoas.p2.atualizadoEm > 10);
  assert.ok(pendentes['pessoas|p2']);
});

test('conectar sem trocar de lado não mexe nos ids', () => {
  const { estado, pendentes } = S.juntarAoConectar({ estado: local(), eu: 'p1', registros: planilha, souEu: 'p1' });
  assert.equal(estado.agua['p1|2027-01-05'].ml, 300, 'no mesmo registro, o mais recente vence');
  assert.equal(estado.treinos['p1|2027-01-05|k'].foto, 'foto-1');
  assert.ok(!pendentes['agua|p1|2027-01-05']);
});

test('planilha vazia recebe tudo deste aparelho', () => {
  const { estado, pendentes } = S.juntarAoConectar({ estado: local(), eu: 'p1', registros: [], souEu: 'p1' });
  assert.equal(estado.config.jogo.inicio, '2027-02-01');
  assert.ok(pendentes['config|jogo'] && pendentes['pessoas|p2'] && pendentes['treinos|p2|2027-01-05|z']);
});

test('aparelho novo só recebe', () => {
  const { estado, pendentes } = S.juntarAoConectar({ estado: R.estadoNovo(), eu: null, registros: planilha, souEu: 'p2' });
  assert.equal(estado.pessoas.p2.nome, 'Bia');
  assert.deepEqual(pendentes, {});
});

test('backup só devolve o que falta', () => {
  const e = R.estadoNovo();
  e.agua.a = reg('a', 50, { ml: 900 });
  e.agua.b = reg('b', 50, { excluido: true });
  const pendentes = {};
  const n = S.restaurarBackup(e, { agua: { a: reg('a', 99, { ml: 1 }), b: reg('b', 99, { ml: 1 }), c: reg('c', 7, { ml: 3 }), d: null }, outra: { x: reg('x', 1) } }, pendentes);
  assert.equal(n, 1);
  assert.equal(e.agua.a.ml, 900);
  assert.equal(e.agua.b.excluido, true);
  assert.equal(e.agua.c.ml, 3);
  assert.deepEqual(pendentes, { 'agua|c': 1 });
});

test('código de conexão vai e volta', () => {
  const url = 'https://script.google.com/macros/s/AKfy_-1/exec';
  const c = S.codigo(url, 'chave123');
  assert.match(c, /^maceio:[A-Za-z0-9_-]+$/);
  assert.deepEqual(S.lerCodigo(`  \n${c}\n `), { url, chave: 'chave123' });
  assert.deepEqual(S.lerCodigo('Código: ' + c.slice(0, 20) + '\n' + c.slice(20)), { url, chave: 'chave123' }, 'mensagem quebrada em linhas');
  assert.equal(S.lerCodigo('oi'), null);
  assert.equal(S.lerCodigo('maceio:e30'), null);
  assert.equal(S.lerCodigo(''), null);
});

test('só aceita endereço do Apps Script, ou o do teste local', () => {
  assert.equal(S.urlValida('https://script.google.com/macros/s/AKfy_-1/exec'), true);
  assert.equal(S.urlValida('https://script.google.com/a/macros/exemplo.com/s/AKfy_-1/exec'), true);
  assert.equal(S.urlValida('https://script.google.com/macros/s/AKfy_-1/dev'), false);
  assert.equal(S.urlValida('https://exemplo.com/macros/s/AKfy/exec'), false);
  assert.equal(S.urlValida('http://localhost:8792/exec'), false);
  assert.equal(S.urlValida('http://localhost:8792/exec', true), true);
});
