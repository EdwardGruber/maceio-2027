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

/* ---------- ângulos do corpo: a frente guarda o id antigo, sem sufixo ---------- */
const foto = (e, p, momento, angulo) => {
  const id = angulo ? `${p}|${momento}|${angulo}` : `${p}|${momento}`;
  e.corpo[id] = { id, pessoa: p, momento, angulo: angulo || 'frente', foto: `${momento}-${angulo || 'frente'}-${p}`, criadoEm: 5, atualizadoEm: 1 };
};
const comFrente = () => { const e = jogo(); foto(e, 'p1', 'antes'); return e; };
const meu = (e, extra = {}) => T.corpo(ctx(e, { ...extra, ui: { corpoDe: 'p1', angulo: 'frente', ...(extra.ui || {}) } }));

test('sem a foto de frente, o app não oferece lado nem costas', () => {
  assert.ok(!/data-angulo="(lado|costas)"/.test(meu(jogo())));
});

test('com a frente feita, oferece lado e costas do antes; feitas, some o pedido', () => {
  const e = comFrente();
  assert.match(meu(e), /data-form="angulo" data-momento="antes" data-angulo="lado"/);
  assert.match(meu(e), /data-form="angulo" data-momento="antes" data-angulo="costas"/);
  foto(e, 'p1', 'antes', 'lado');
  foto(e, 'p1', 'antes', 'costas');
  e.escolhas.p1 = { id: 'p1', pessoa: 'p1', meta: 'x', atualizadoEm: 1 };
  assert.ok(!/data-form="angulo"/.test(meu(e)), 'com a meta aceita, o antes não muda mais');
});

test('ângulo do antes que falta pode entrar até abrir o depois, e não durante ele', () => {
  const e = comFrente();
  e.escolhas.p1 = { id: 'p1', pessoa: 'p1', meta: 'x', atualizadoEm: 1 };
  assert.match(meu(e, { hoje: '2027-07-02' }), /data-momento="antes" data-angulo="lado"/);
  foto(e, 'p1', 'depois');
  const fim = meu(e, { hoje: '2027-07-05' });
  assert.ok(!/data-momento="antes" data-angulo/.test(fim));
  assert.ok(!/data-momento="depois" data-angulo/.test(fim), 'sem o lado do antes, não há com o que comparar');
  foto(e, 'p1', 'antes', 'lado');
  assert.match(meu(e, { hoje: '2027-07-05' }), /data-momento="depois" data-angulo="lado"/);
});

test('cada ângulo compara as próprias fotos, e a meta aparece só na frente', () => {
  const e = comFrente();
  ['lado', 'costas'].forEach((a) => { foto(e, 'p1', 'antes', a); foto(e, 'p1', 'depois', a); });
  e.pedidos['p1|5'] = { id: 'p1|5', pessoa: 'p1', criadoEm: 5, atualizadoEm: 1 };
  e.metas['p1|5'] = { id: 'p1|5', pessoa: 'p1', situacao: 'pronta', foto: 'meta-aaaaaaaa', atualizadoEm: 1 };
  assert.match(meu(e), /data-foto="meta-aaaaaaaa"/);
  const lado = meu(e, { ui: { angulo: 'lado' } });
  assert.match(lado, /data-foto="antes-lado-p1"/);
  assert.match(lado, /data-foto="depois-lado-p1"/);
  assert.ok(!/data-foto="(meta-aaaaaaaa|antes-frente-p1|antes-costas-p1)"/.test(lado));
});

test('sem fotos no ângulo escolhido, volta para a frente; a outra pessoa vê todos', () => {
  const e = comFrente();
  assert.match(meu(e, { ui: { angulo: 'costas' } }), /data-foto="antes-frente-p1"/);
  foto(e, 'p1', 'antes', 'costas');
  const daOutra = T.corpo(ctx(e, { eu: 'p2', ui: { corpoDe: 'p1', angulo: 'costas' } }));
  assert.match(daOutra, /data-foto="antes-costas-p1"/);
  assert.ok(!/data-form="angulo"/.test(daOutra), 'mas não envia foto por ela');
});

test('o depois de lado ou de costas não libera a votação sozinho', () => {
  const e = comFrente();
  foto(e, 'p2', 'antes');
  ['p1', 'p2'].forEach((p) => { foto(e, p, 'antes', 'lado'); foto(e, p, 'depois', 'lado'); });
  assert.ok(!/data-acao="votar"/.test(meu(e, { hoje: '2027-07-05' })));
});

test('objetivos: dá para marcar mais de um, e o app mostra todos', () => {
  const e = jogo();
  e.pessoas.p1.objetivo = 'gordura+massa';
  assert.match(T.ajustes(ctx(e)), /Emagrecer, Ganhar massa/);
  const [, form] = T.FORMULARIOS.objetivo(ctx(e));
  assert.equal((form.match(/type="checkbox" name="objetivo"/g) || []).length, 4);
  assert.deepEqual([...form.matchAll(/name="objetivo" value="(\w+)" checked/g)].map((m) => m[1]), ['gordura', 'massa']);
  e.pessoas.p1.objetivo = 'definir';
  assert.match(T.ajustes(ctx(e)), /Definir/, 'o objetivo único de antes continua valendo');
});

test('com a meta na fila, dá para mudar o pedido sem tirar outra foto', () => {
  const e = comFrente();
  e.pedidos['p1|5'] = { id: 'p1|5', pessoa: 'p1', criadoEm: 5, foto: 'antes-frente-p1', objetivo: 'gordura', observacao: 'perder a "barriga"', atualizadoEm: 1 };
  assert.match(meu(e), /data-form="outra-meta"/);
  const [, form] = T.FORMULARIOS['outra-meta'](ctx(e));
  assert.match(form, /value="perder a &quot;barriga&quot;"/);
});

/* ---------- meta de lado e de costas ---------- */
const comMeta = () => {
  const e = comFrente();
  e.pedidos['p1|5'] = { id: 'p1|5', pessoa: 'p1', criadoEm: 5, foto: 'antes-frente-p1', objetivo: 'gordura', atualizadoEm: 1 };
  e.metas['p1|5'] = { id: 'p1|5', pessoa: 'p1', situacao: 'pronta', foto: 'meta-aaaaaaaa', atualizadoEm: 1 };
  return e;
};
const envia = (a) => new RegExp(`data-acao="meta-mao" data-angulo="${a}"`);

test('meta de lado e de costas: só para o ângulo que tem foto do antes, e depois da meta de frente', () => {
  const semMeta = comFrente();
  foto(semMeta, 'p1', 'antes', 'lado');
  assert.doesNotMatch(meu(semMeta), envia('lado'));
  const e = comMeta();
  foto(e, 'p1', 'antes', 'lado');
  assert.match(meu(e), envia('lado'));
  assert.doesNotMatch(meu(e), envia('costas'));
});

test('meta de lado entra mesmo com a de frente já aceita, e fecha quando o depois abre', () => {
  const e = comMeta();
  foto(e, 'p1', 'antes', 'lado');
  e.escolhas.p1 = { id: 'p1', pessoa: 'p1', meta: 'p1|5', atualizadoEm: 1 };
  assert.match(meu(e), envia('lado'));
  assert.doesNotMatch(meu(e, { hoje: '2027-07-05' }), envia('lado'));
});

test('na aba de lado, compara antes, meta e depois daquele lado; a outra pessoa também vê', () => {
  const e = comMeta();
  ['antes', 'meta', 'depois'].forEach((m) => foto(e, 'p1', m, 'lado'));
  const lado = meu(e, { ui: { angulo: 'lado', comparar: 'antes-meta' } });
  assert.match(lado, /data-foto="meta-lado-p1"/);
  assert.match(lado, /data-par="antes-meta"/);
  assert.match(lado, /data-par="depois-meta"/);
  assert.doesNotMatch(lado, /data-foto="meta-aaaaaaaa"/);
  const daOutra = T.corpo(ctx(e, { eu: 'p2', ui: { corpoDe: 'p1', angulo: 'lado', comparar: 'antes-meta' } }));
  assert.match(daOutra, /data-foto="meta-lado-p1"/);
  assert.doesNotMatch(daOutra, /data-acao="(meta-mao|salvar-foto|copiar-prompt)"/);
});

/* ---------- metas de lado e de costas feitas pelo gerador ---------- */
const noLado = (e, extra = {}) => meu(e, { ...extra, ui: { angulo: 'lado', comparar: 'antes-meta' } });
const comLado = (aceite) => { const e = comMeta(); foto(e, 'p1', 'antes', 'lado'); if (aceite) e.corpo['p1|antes|lado'].aceiteGoogle = true; return e; };
const metaLado = (e, extra = {}) => { e.metas['p1|5|lado'] = { id: 'p1|5|lado', pessoa: 'p1', angulo: 'lado', situacao: 'pronta', foto: 'gerada-lado', antes: 'antes-lado-p1', atualizadoEm: 1, ...extra }; };

test('sem aceite, o app pede; com aceite, diz que está na fila', () => {
  assert.match(meu(comLado(false)), /data-acao="aceitar-angulos"/);
  const html = meu(comLado(true));
  assert.doesNotMatch(html, /data-acao="aceitar-angulos"/);
  assert.match(html, /na fila/);
});

test('a meta feita pelo gerador aparece no ângulo dela, e dá para mandar refazer', () => {
  const e = comLado(true);
  metaLado(e);
  assert.match(noLado(e), /data-foto="gerada-lado"/);
  assert.match(noLado(e), /data-acao="refazer-angulo" data-angulo="lado"/);
  e.corpo['p1|refazer|lado'] = { id: 'p1|refazer|lado', pessoa: 'p1', momento: 'refazer', angulo: 'lado', rejeitada: 'gerada-lado', atualizadoEm: 1 };
  assert.match(noLado(e), /na fila/);
  assert.match(noLado(e), /data-foto="gerada-lado"/, 'a antiga fica até a nova chegar');
});

test('falha do gerador num ângulo mostra o motivo, e a imagem enviada à mão vence a do gerador', () => {
  const e = comLado(true);
  metaLado(e, { situacao: 'falhou', foto: '', motivo: 'A cota <b> acabou.' });
  assert.match(meu(e), /A cota &lt;b&gt; acabou\./);
  metaLado(e);
  foto(e, 'p1', 'meta', 'lado');
  assert.match(noLado(e), /data-foto="meta-lado-p1"/);
  assert.doesNotMatch(noLado(e), /gerada-lado/);
});

test('o formulário de lado e de costas do antes pede o aceite; o do depois, não', () => {
  const form = (momento) => T.FORMULARIOS.angulo(ctx(comFrente()), HOJE, null, null, '', { momento, angulo: 'lado' })[1];
  assert.match(form('antes'), /name="aceiteGoogle"/);
  assert.doesNotMatch(form('antes'), /name="aceiteGoogle"[^>]*checked/);
  assert.doesNotMatch(form('depois'), /aceiteGoogle/);
});
