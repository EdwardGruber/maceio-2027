const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../telas.js');
const R = require('../regras.js');

const HOJE = '2027-03-18';
const AGORA = new Date(2027, 2, 18, 20, 0).getTime();
const NOME_RUIM = '<b>"x\'&';

function jogo({ inicio = '2027-01-04', viagem = '2027-07-10', p1 = 'Téo', p2 = 'Bia' } = {}) {
  const e = R.estadoNovo();
  e.config.jogo = { id: 'jogo', inicio, viagem, atualizadoEm: 1 };
  e.pessoas.p1 = { id: 'p1', nome: p1, altura: 181, objetivo: 'definir', atualizadoEm: 1 };
  e.pessoas.p2 = { id: 'p2', nome: p2, altura: 163, objetivo: 'massa', atualizadoEm: 1 };
  return e;
}
function cheio(opcoes) {
  const e = jogo(opcoes);
  const por = (c, r) => { e[c][r.id] = { atualizadoEm: 1, ...r }; };
  por('pesos', { id: 'p1|2027-01-04', pessoa: 'p1', dia: '2027-01-04', kg: 80 });
  por('pesos', { id: 'p2|2027-01-04', pessoa: 'p2', dia: '2027-01-04', kg: 61.7 });
  por('agua', { id: `p1|${HOJE}`, pessoa: 'p1', dia: HOJE, ml: 1800 });
  por('agua', { id: `p2|${HOJE}`, pessoa: 'p2', dia: HOJE, ml: 1350 });
  por('sono', { id: `p2|${HOJE}`, pessoa: 'p2', dia: HOJE, minutos: 480, nota: 4 });
  por('treinos', { id: `p2|${HOJE}|a`, pessoa: 'p2', dia: HOJE, criadoEm: new Date(2027, 2, 18, 7, 12).getTime(), atividade: 'Corrida', minutos: 42, legenda: NOME_RUIM, foto: 'treino-aaaaaaaa' });
  por('corpo', { id: 'p2|antes', pessoa: 'p2', momento: 'antes', foto: 'antes-aaaaaaaa', criadoEm: 5 });
  por('pedidos', { id: 'p2|5', pessoa: 'p2', criadoEm: 5, foto: 'antes-aaaaaaaa', objetivo: 'massa', altura: 163, kg: 61.7, meses: 6, observacao: NOME_RUIM });
  por('metas', { id: 'p2|5', pessoa: 'p2', situacao: 'pronta', foto: 'meta-aaaaaaaa', origem: 'gerador' });
  return e;
}
const ctx = (estado, extra = {}) => ({
  estado, eu: 'p1', hoje: HOJE, agora: AGORA, conexao: null, sinc: { situacao: 'desligado' }, fila: new Set(), fotosPendentes: 0, foto: () => '', instalado: true, versao: '1',
  ...extra, ui: { dia: null, mes: '2027-03', corpoDe: 'p2', comparar: 'antes-meta', corte: 50, feedAte: 20, passo: 'inicio', ...(extra.ui || {}) },
});
const TODAS = ['hoje', 'feed', 'placar', 'corpo', 'ajustes'];

test('nome e legenda com marcação aparecem como texto em todas as telas', () => {
  const e = cheio({ p1: NOME_RUIM, p2: NOME_RUIM });
  TODAS.forEach((t) => {
    const html = T[t](ctx(e));
    assert.ok(!html.includes('<b>"x'), t);
    assert.ok(!/undefined|NaN|\[object/.test(html), t + ': ' + (html.match(/.{40}(undefined|NaN|\[object).{40}/) || [''])[0]);
  });
  assert.ok(T.feed(ctx(e)).includes('&lt;b&gt;&quot;x&#39;&amp;'));
});

test('peso, altura e litros da outra pessoa não aparecem', () => {
  const e = cheio();
  TODAS.forEach((t) => {
    const html = T[t](ctx(e));
    assert.ok(!/61,7|61\.7|163/.test(html), t);
    assert.ok(!/1,35 ?L|1350|2,15/.test(html), t);
  });
  assert.match(T.hoje(ctx(e)), /água em 62% da meta/);
});

test('nenhuma tela quebra nos cantos: sem registro, sem peso, antes do início, na viagem e depois', () => {
  const casos = [
    [jogo(), HOJE],
    [jogo({ inicio: '2027-04-01' }), HOJE],
    [jogo(), '2027-07-09'],
    [jogo(), '2027-07-10'],
    [jogo(), '2027-09-01'],
    [cheio(), '2027-07-05'],
  ];
  casos.forEach(([e, hoje]) => ['p1', 'p2'].forEach((corpoDe) => TODAS.forEach((t) => {
    const html = T[t](ctx(e, { hoje, ui: { corpoDe, mes: hoje.slice(0, 7) } }));
    assert.ok(html.length > 50 && !/undefined|NaN|null|\[object/.test(html), `${t} em ${hoje}: ${(html.match(/.{40}(undefined|NaN|null|\[object).{40}/s) || [''])[0]}`);
  })));
});

test('contagem até a viagem', () => {
  const titulo = (hoje, inicio) => T.hoje(ctx(jogo({ inicio: inicio || '2027-01-04' }), { hoje })).match(/<h1[^>]*>(.*?)<\/h1>/)[1];
  assert.equal(titulo(HOJE), 'Faltam 114 dias');
  assert.equal(titulo('2027-07-09'), 'Falta 1 dia');
  assert.equal(titulo('2027-07-10'), 'Chegou o dia!');
  assert.equal(titulo(HOJE, '2027-03-20'), 'Começa em 2 dias');
});

test('antes do início e depois do fim não há botão de registrar', () => {
  assert.ok(T.hoje(ctx(jogo())).includes('data-acao="foto-treino"'));
  assert.ok(!T.hoje(ctx(jogo({ inicio: '2027-04-01' }))).includes('data-acao="foto-treino"'));
  assert.ok(!T.hoje(ctx(jogo(), { hoje: '2027-07-12' })).includes('data-acao="foto-treino"'));
});

test('voto fica escondido até os dois votarem', () => {
  const e = cheio();
  ['p1', 'p2'].forEach((p) => { e.corpo[`${p}|depois`] = { id: `${p}|depois`, pessoa: p, momento: 'depois', foto: `depois-${p}aaaaaaaa`, criadoEm: 9, atualizadoEm: 1 }; });
  e.votos.p2 = { id: 'p2', pessoa: 'p2', voto: 'p1', atualizadoEm: 1 };
  const antes = T.corpo(ctx(e, { hoje: '2027-07-05' }));
  assert.match(antes, /Bia já votou/);
  assert.ok(!/votou em|vencedor/i.test(antes));
  e.votos.p1 = { id: 'p1', pessoa: 'p1', voto: 'p1', atualizadoEm: 1 };
  assert.match(T.corpo(ctx(e, { hoje: '2027-07-05' })), /Téo chegou mais perto/);
  e.votos.p1.voto = 'p2';
  assert.match(T.corpo(ctx(e, { hoje: '2027-07-05' })), /Empate/);
});

test('post de outra pessoa pode ser curtido; o próprio, não', () => {
  const e = cheio();
  assert.match(T.feed(ctx(e)), /data-acao="reagir"/);
  assert.ok(!T.feed(ctx(e, { eu: 'p2' })).includes('data-acao="reagir"'));
});

test('textos de tempo e quantidade', () => {
  assert.equal(T.horas(450), '7h30');
  assert.equal(T.horas(420), '7h');
  assert.equal(T.horas(42), '42 min');
  assert.equal(T.litros(2800), '2,8');
  assert.equal(T.litros(2790), '2,79');
  assert.equal(T.diaExtenso(HOJE), 'quinta, 18 de março');
  assert.equal(T.quando(new Date(2027, 2, 17, 19, 40).getTime(), AGORA), 'ontem às 19h40');
  assert.equal(T.quando(new Date(2027, 2, 18, 7, 0).getTime(), AGORA), 'hoje às 7h');
  assert.equal(T.quando(new Date(2027, 2, 10, 7, 5).getTime(), AGORA), '10 de março às 7h05');
});
