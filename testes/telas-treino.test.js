const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../regras.js');
const T = require('../telas-treino.js');
const Telas = require('../telas.js');
const fs = require('node:fs');
const path = require('node:path');
fs.readdirSync(path.join(__dirname, '..')).filter((f) => /^exercicios-.*\.js$/.test(f)).forEach((f) => require(path.join(__dirname, '..', f)));

const HOJE = '2027-01-20'; // quarta, semana 3 de quem começou em 04/01
const AGORA = new Date(2027, 0, 20, 19, 0).getTime();
const plano = () => ({
  id: 'p1', pessoa: 'p1', atualizadoEm: 1, titulo: 'x', boneco: 'ela', atividade: 'Musculação', aquecimento: '<b>aqueça</b>', regras: ['regra "1"'],
  fases: [{ de: 1, ate: 2, texto: 'leve' }, { de: 3, texto: 'segue' }],
  corrida: [{ curta: [[8, 90, 120]], longa: [[1, 900, 120], [1, 600, 0]] }],
  dias: [
    { semana: 1, nome: 'Glúteo <i>', blocos: [{ series: 3, descanso: 90, itens: [{ ex: 'elevacao', reps: '10 a 12', nota: 'Leve' }, { ex: 'inventado', reps: '30 s', segura: 30 }] }] },
    { semana: 3, nome: 'Barra', blocos: [{ series: 2, descanso: 60, itens: [{ ex: 'barra', reps: '5' }] }] },
    { semana: 6, nome: 'Corrida', corrida: 'curta', blocos: [] },
  ],
});
function estado(comPlano = true, inicioTreino = '2027-01-04') {
  const e = R.estadoNovo();
  e.config.jogo = { id: 'jogo', inicio: '2027-01-04', viagem: '2027-07-10', atualizadoEm: 1 };
  e.pessoas.p1 = { id: 'p1', nome: 'Bia', inicioTreino, atualizadoEm: 1 };
  e.pessoas.p2 = { id: 'p2', nome: 'Téo', atualizadoEm: 1 };
  if (comPlano) e.planos.p1 = plano();
  return e;
}
const ctx = (extra = {}) => ({ estado: estado(), eu: 'p1', hoje: HOJE, agora: AGORA, conexao: null, sinc: {}, fila: new Set(), fotosPendentes: 0, foto: () => '', ui: { dia: null }, sessao: null, fimDoTreino: null, ...extra });
const sessao = (extra) => ({ indice: 0, dia: HOJE, semana: 3, passo: 0, descansoAte: 0, inicio: AGORA - 60000, cargas: {}, ...extra });
const limpo = (html, onde) => { assert.ok(html.length > 40, onde); assert.ok(!/undefined|NaN|null|\[object/.test(html), `${onde}: ${(html.match(/.{50}(undefined|NaN|null|\[object).{30}/s) || [''])[0]}`); assert.ok(!html.includes('<i>"') && !html.includes('Glúteo <i>') && !html.includes('<b>aqueça'), onde); return html; };

test('todas as situações desenham sem quebrar e com texto escapado', () => {
  limpo(T.treino(ctx({ estado: estado(false) })), 'sem plano');
  limpo(T.treino(ctx({ estado: estado(true, '') })), 'sem data de início');
  limpo(T.treino(ctx({ estado: estado(true, '2027-02-01') })), 'começa depois');
  limpo(T.treino(ctx()), 'semana');
  for (let passo = 0; passo < 6; passo += 1) limpo(T.treino(ctx({ sessao: sessao({ passo }) })), 'sessão ' + passo);
  limpo(T.treino(ctx({ sessao: sessao({ passo: 2, descansoAte: AGORA + 45500 }) })), 'descanso');
  limpo(T.treino(ctx({ sessao: sessao({ indice: 2, somado: 0, rodando: false }) })), 'corrida parada');
  limpo(T.treino(ctx({ sessao: sessao({ indice: 2, somado: 340, rodando: true, desde: AGORA }) })), 'correndo');
  limpo(T.treino(ctx({ fimDoTreino: { nome: 'Glúteo', atividade: 'Musculação', minutos: 38, series: 18 } })), 'fim');
  [0, 1, 2].forEach((i) => limpo(T.dentroDoDia(plano(), 3, i), 'dia ' + i));
});

test('o bi-set diz para emendar; no fim da série, para descansar; no fim de tudo, para terminar', () => {
  const botao = (passo) => T.treino(ctx({ sessao: sessao({ passo }) })).match(/data-acao="fiz"><span>(.*?)<\/span>/)[1];
  assert.match(botao(0), /Emendar/);
  assert.match(botao(1), /Descansar/);
  assert.match(botao(5), /Terminar/);
});

test('no descanso aparece o relógio e o que vem depois, sem o botão Fiz', () => {
  const html = T.treino(ctx({ sessao: sessao({ passo: 2, descansoAte: AGORA + 75000 }) }));
  assert.match(html, /id="relogio">1:15</);
  assert.match(html, /Depois: Elevação pélvica, série 2/);
  assert.doesNotMatch(html, /data-acao="fiz"/);
});

test('cartão em Hoje: treino do dia, continuar e nada para quem não tem plano', () => {
  assert.match(T.cartao(ctx()), /Treino de hoje: Barra/);
  assert.match(T.cartao(ctx({ sessao: sessao() })), /Continuar o treino/);
  assert.equal(T.cartao(ctx({ eu: 'p2' })), '');
  assert.match(T.cartao(ctx({ estado: estado(true, '') })), /plano de treino chegou/);
});

test('uma pessoa não vê o plano da outra', () => {
  const html = T.treino(ctx({ eu: 'p2' }));
  assert.doesNotMatch(html, /Barra|regra|aqueça/);
  ['hoje', 'feed', 'placar', 'corpo', 'ajustes'].forEach((t) => {
    const c = ctx({ eu: 'p2', instalado: true, versao: '1', ui: { dia: null, mes: '2027-01', corpoDe: 'p1', comparar: '', corte: 50, feedAte: 20 } });
    assert.doesNotMatch(Telas[t]({ ...c, cartaoTreino: T.cartao(c) }), /regra "|regra &quot;|Glúteo &lt;/, t);
  });
});

test('carga mostra a da última vez e a do elástico por nome', () => {
  assert.equal(T.textoCarga('elastico', 2), 'médio');
  assert.equal(T.textoCarga('kg', 12.5), '12,5 kg');
  assert.equal(T.relogio(75), '1:15');
  const c = ctx();
  const s = sessao({ cargas: { elevacao: 20 } });
  assert.equal(T.cargaDita(c, s, 'elevacao'), 20);
  assert.equal(T.cargaDita(c, s, 'supino'), null, 'quem não disse a carga não ganha um zero no histórico');
  assert.equal(T.cargaAtual(c, s, 'supino'), 0);
  assert.equal(T.cargaAtual(c, s, 'remada-elastico'), 1);
  assert.equal(T.cargaAtual(c, s, 'barra-elastico'), 3);
});
