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

/* ---------- check por exercício ---------- */
const marcar = (feitos, pronto = false) => ({ feitos, pronto });
test('a folha do dia mostra um check por exercício e quanto falta', () => {
  const html = limpo(T.dentroDoDia(plano(), 3, 0, marcar(['0.1'])), 'dia com check');
  assert.equal((html.match(/data-acao="marcar"/g) || []).length, 2);
  assert.match(html, /1 de 2 exercícios feitos/);
  assert.match(html, /falta 1/);
  assert.match(html, /data-chave="0.1" aria-pressed="true"/);
  assert.match(html, /data-chave="0.0" aria-pressed="false"/);
  assert.match(html, /data-acao="ver-exercicio"/, 'o nome continua abrindo o exercício');
  assert.equal((html.match(/<i class="feito"><\/i>/g) || []).length, 1, 'um gomo cheio');
  assert.equal((html.match(/<i><\/i>/g) || []).length, 1, 'um gomo vazio');
  assert.match(html, /ou siga o passo a passo/, 'explica os dois jeitos de fazer');
});

test('sem marcar, a folha continua só de leitura', () => {
  assert.doesNotMatch(T.dentroDoDia(plano(), 3, 0), /data-acao="marcar"|feitos/);
});

test('corrida tem um check só, e dia já feito aparece todo marcado sem poder desmarcar', () => {
  const c = limpo(T.dentroDoDia(plano(), 3, 2, marcar([])), 'corrida com check');
  assert.equal((c.match(/data-acao="marcar"/g) || []).length, 1);
  assert.match(c, /0 de 1 feita,/);
  const feito = limpo(T.dentroDoDia(plano(), 3, 0, marcar([], true)), 'dia feito');
  assert.doesNotMatch(feito, /data-acao="marcar"/);
  assert.match(feito, /Treino feito nesta semana/);
  assert.equal((feito.match(/class="marca feita"/g) || []).length, 2);
});

test('a semana conta os treinos feitos e mostra o dia pela metade', () => {
  const e = estado();
  e.sessoes['p1|2027-01-18|0'] = { id: 'p1|2027-01-18|0', pessoa: 'p1', dia: '2027-01-18', indice: 0, cargas: {}, criadoEm: 1, atualizadoEm: 1 };
  const html = limpo(T.treino(ctx({ estado: e, marcas: { semana: '2027-01-18', dias: { 1: { inicio: 1, feitos: ['0.0'] } } } })), 'semana com marcas');
  assert.match(html, /1 de 3 treinos feitos/);
  assert.match(html, /faltam 2/);
  assert.match(html, /1 de 1 marcado/);
  assert.match(limpo(T.treino(ctx()), 'semana sem marcas'), /0 de 3 treinos feitos/);
  assert.doesNotMatch(T.treino(ctx({ estado: estado(true, '') })), /treinos feitos/, 'plano que não começou não conta');
});

/* ---------- revisão de design ---------- */
const comSessao = (extra) => { const e = estado(); e.sessoes[`p1|${extra.dia}|${extra.indice}`] = { id: `p1|${extra.dia}|${extra.indice}`, pessoa: 'p1', semana: 3, nome: 'Barra', cargas: {}, series: 2, minutos: 20, criadoEm: AGORA, atualizadoEm: 1, ...extra }; return e; };

test('cartão em Hoje não diz que não há treino para quem já treinou: diz o que foi feito e quanto falta', () => {
  const feito = T.cartao(ctx({ estado: comSessao({ dia: HOJE, indice: 1 }) }));
  assert.match(feito, /Feito hoje: Barra/);
  assert.match(feito, /1 de 3 treinos na semana/);
  assert.match(feito, /cartao-treino leve/, 'dia resolvido usa o cartão claro');
  assert.doesNotMatch(feito, /não há treino/);
  // Quinta: o treino de quarta foi feito ontem, o de segunda ficou para trás.
  assert.match(T.cartao(ctx({ hoje: '2027-01-21', estado: comSessao({ dia: '2027-01-20', indice: 1 }) })), /Ficou para trás/);
});

test('treino feito sem foto avisa que faltam os 3 pontos, e o fim não promete +3 a quem já pontuou', () => {
  const e = comSessao({ dia: HOJE, indice: 1 });
  assert.match(T.treino(ctx({ estado: e })), /feito\. Falta a foto para os 3 pontos/);
  const fim = { fimDoTreino: { nome: 'Barra', atividade: 'Musculação', minutos: 20, series: 2 } };
  assert.match(T.treino(ctx({ estado: e, ...fim })), /<b>\+3<\/b>/);
  e.treinos.t = { id: 't', pessoa: 'p1', dia: HOJE, criadoEm: AGORA, atividade: 'Musculação', minutos: 20, foto: 'treino-x', atualizadoEm: 1 };
  assert.doesNotMatch(T.treino(ctx({ estado: e })), /Falta a foto/);
  const jaValeu = T.treino(ctx({ estado: e, ...fim }));
  assert.doesNotMatch(jaValeu, /\+3/);
  assert.match(jaValeu, /Postar a foto no feed/);
});

test('a sessão guiada usa a própria classe, sem herdar a grade do Placar', () => {
  const html = T.treino(ctx({ sessao: sessao() }));
  assert.match(html, /<section class="serie">/);
  assert.doesNotMatch(html, /class="par"/);
  const css = fs.readFileSync(path.join(__dirname, '..', 'estilo.css'), 'utf8');
  ['.par', '.serie', '.andamento', '.situacao'].forEach((classe) => {
    const donos = css.split('\n').filter((l) => l.startsWith(`${classe} {`)).length;
    assert.ok(donos <= 1, `${classe} tem ${donos} regras de base: duas telas disputando a mesma classe`);
  });
});

test('a legenda dos músculos sai do que o desenho pinta, e fica junto do palco', () => {
  const B = require('../boneco.js');
  const id = Object.keys(B.EXERCICIOS).find((k) => B.EXERCICIOS[k].forca && B.EXERCICIOS[k].ajuda);
  const html = T.verExercicio(id, 'ela', 'Glúteo');
  assert.match(html, /class="musculos"><span><i class="forca"><\/i><b>Trabalha:<\/b> [a-zçãéíôú ,]+<\/span><span><i class="ajuda">/);
  assert.doesNotMatch(html, /Em vermelho|Em rosado/);
  assert.ok(html.indexOf('class="musculos"') < html.indexOf('Como fazer'), 'a legenda vem antes das instruções');
  assert.match(html, /data-acao="voltar-dia"/, 'quem veio da lista tem como voltar para ela');
  assert.doesNotMatch(T.verExercicio(id, 'ela'), /voltar-dia/);
  // Todo músculo pintado em algum exercício tem nome na legenda.
  Object.entries(B.EXERCICIOS).forEach(([k, e]) => Object.keys({ ...e.forca, ...e.ajuda }).forEach((m) => {
    assert.ok(T.MUSCULOS[m], `${k}: ${m} sem nome na legenda`);
    assert.ok(T.verExercicio(k, 'ela').includes(T.MUSCULOS[m]), `${k}: ${m} pintado e fora da legenda`);
  }));
});

test('o palco tem pausa e câmera lenta fora do desenho; na corrida, só a câmera lenta', () => {
  const forca = T.treino(ctx({ sessao: sessao() }));
  assert.match(forca, /<div class="controles"><p class="fase-mov"><\/p><div><button type="button" class="pausa" data-acao="pausar" aria-pressed="false">Pausar<\/button>/);
  assert.match(T.treino(ctx({ sessao: sessao(), pausado: true })), /aria-pressed="true">Continuar</);
  assert.doesNotMatch(T.treino(ctx({ sessao: sessao({ indice: 2, somado: 0, rodando: false }) })), /data-acao="pausar"/);
});

/* ---------- corpo da semana ---------- */

test('corpo da semana: manequim cinza antes do primeiro treino, com o que a semana ainda vai trabalhar', () => {
  const html = limpo(T.treino(ctx()), 'mapa vazio');
  const mapa = html.match(/<section class="bloco corpo-semana">(.*?)<\/section>/s)[1];
  assert.match(mapa, /<h2>Corpo da semana<\/h2>/);
  assert.match(mapa, /<svg role="img" aria-label="[^"]*nenhum músculo pintado[^"]*" viewBox="[\d -]+"/);
  assert.ok(!mapa.includes('#E8402F') && !mapa.includes('#F2937A'), 'nada pintado');
  assert.doesNotMatch(mapa, /Séries por músculo|Ajudaram/);
  assert.match(mapa, /<b>Ainda vêm:<\/b> glúteo, costas, coxa da frente, panturrilha/, 'elevação, barra e corrida, na ordem em que vêm na semana');
  assert.ok(!T.treino(ctx({ estado: estado(true, '') })).includes('corpo-semana'), 'sem data de início, não há semana para mostrar');
});

test('corpo da semana: vermelho em quem teve exercício próprio, com as séries, e rosado em quem ajudou', () => {
  // Dia 0, semana 3: 3 séries de elevação (glúteo; ajuda do posterior) e de um exercício sem desenho.
  const html = limpo(T.treino(ctx({ estado: comSessao({ dia: '2027-01-18', indice: 0, series: 6, nome: 'Glúteo <i>' }) })), 'mapa com treino');
  const mapa = html.match(/<section class="bloco corpo-semana">(.*?)<\/section>/s)[1];
  assert.match(mapa, /<b>Séries por músculo:<\/b> glúteo 3<\/span>/);
  assert.match(mapa, /<b>Ajudaram:<\/b> posterior da coxa<\/span>/);
  assert.match(mapa, /<b>Ainda vêm:<\/b> costas, coxa da frente, panturrilha/, 'o glúteo já saiu da lista');
  assert.match(mapa, /aria-label="[^"]*Séries por músculo: glúteo 3\. Ajudaram: posterior da coxa\./);
  assert.ok(mapa.includes('fill="#E8402F"') && mapa.includes('fill="#F2937A"'));
});

test('corpo da semana: o lado do quadril pinta o glúteo, e semana completa não promete mais nada', () => {
  const e = comSessao({ dia: '2027-01-18', indice: 0, series: 6, nome: 'Quadril' });
  e.planos.p1.dias = [{ semana: 1, nome: 'Quadril', blocos: [{ series: 3, descanso: 60, itens: [{ ex: 'abducao-elastico', reps: '15' }] }] }];
  const mapa = T.treino(ctx({ estado: e })).match(/<section class="bloco corpo-semana">(.*?)<\/section>/s)[1];
  assert.match(mapa, /<b>Séries por músculo:<\/b> lado do quadril 3<\/span>/);
  assert.ok(mapa.includes('fill="#E8402F"'), 'o glúteo do desenho fica vermelho');
  assert.doesNotMatch(mapa, /Ainda vêm/);
});
