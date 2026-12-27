const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../treinos.js');
const R = require('../regras.js');
const S = require('../sincronia.js');

// 2027-01-04 é segunda-feira.
const plano = (extra = {}) => ({
  id: 'p1', pessoa: 'p1', atualizadoEm: 1, titulo: 'Plano de teste', boneco: 'ela', atividade: 'Musculação',
  dias: [
    { semana: 1, nome: 'A', blocos: [
      { series: 3, descanso: 90, itens: [{ ex: 'um', reps: '10' }, { ex: 'dois', reps: '15' }] },
      { series: 2, descanso: 60, itens: [{ ex: 'tres', reps: '30 s', segura: 30 }] },
    ] },
    { semana: 3, nome: 'B', blocos: [{ series: 1, descanso: 60, itens: [{ ex: 'negativa', reps: '3', troca: { ex: 'elastico', reps: '5 a 6', quando: ['inicio', 'leve'] } }] }] },
    { semana: 6, nome: 'Corrida longa', corrida: 'longa', blocos: [] },
  ],
  corrida: [
    { ate: 2, curta: [[8, 60, 120]], longa: [[10, 60, 120]] },
    { ate: 12, curta: [[2, 720, 120]], longa: [[1, 900, 120], [1, 600, 0]] },
    { curta: [[1, 1500, 0]], longa: { de: 13, minutos: 28, soma: 2, maximo: 40 } },
  ],
  fases: [{ de: 1, ate: 2, texto: 'leve no começo' }, { de: 3, ate: 6, texto: 'sobe' }, { de: 7, ate: 7, texto: 'descarrega' }, { de: 8, texto: 'segue' }],
  regras: ['x'], aquecimento: 'y', ...extra,
});
const estado = () => { const e = R.estadoNovo(); e.planos.p1 = plano(); return e; };
const sessao = (e, dia, indice, extra = {}) => { const id = `p1|${dia}|${indice}`; e.sessoes[id] = { id, pessoa: 'p1', dia, indice, cargas: {}, criadoEm: Date.parse(dia), atualizadoEm: 1, ...extra }; };

test('semana do plano conta de segunda a segunda', () => {
  assert.equal(T.semanaDoPlano('2027-01-04', '2027-01-03'), 0);
  assert.equal(T.semanaDoPlano('2027-01-04', '2027-01-04'), 1);
  assert.equal(T.semanaDoPlano('2027-01-04', '2027-01-10'), 1);
  assert.equal(T.semanaDoPlano('2027-01-04', '2027-01-11'), 2);
  assert.equal(T.semanaDoPlano(undefined, '2027-01-11'), 0);
});

test('semanas de início são 1 e 2; leves são 7, 12, 17...', () => {
  const de = (tipo) => Array.from({ length: 24 }, (_, i) => i + 1).filter((s) => T.tipoDaSemana(s) === tipo);
  assert.deepEqual(de('inicio'), [1, 2]);
  assert.deepEqual(de('leve'), [7, 12, 17, 22]);
});

test('início e semana leve têm uma série a menos, nunca zero', () => {
  const series = (s) => T.diaDoPlano(plano(), s, 0).blocos.map((b) => b.series);
  assert.deepEqual(series(1), [2, 1]);
  assert.deepEqual(series(3), [3, 2]);
  assert.deepEqual(series(7), [2, 1]);
  assert.equal(T.diaDoPlano(plano(), 7, 1).blocos[0].series, 1);
});

test('exercício com troca muda no início e na semana leve, sem mexer no plano guardado', () => {
  const p = plano();
  const ex = (s) => T.diaDoPlano(p, s, 1).blocos[0].itens[0];
  assert.deepEqual([ex(1).ex, ex(3).ex, ex(7).ex], ['elastico', 'negativa', 'elastico']);
  assert.equal(ex(1).reps, '5 a 6');
  assert.equal(p.dias[1].blocos[0].itens[0].ex, 'negativa');
});

test('passos: o bi-set emenda, e o descanso só vem depois do segundo exercício', () => {
  const passos = T.passos(T.diaDoPlano(plano(), 3, 0));
  assert.deepEqual(passos.slice(0, 4).map((x) => [x.item.ex, x.serie, x.descanso]), [['um', 1, 0], ['dois', 1, 90], ['um', 2, 0], ['dois', 2, 90]]);
  assert.equal(passos.length, 3 * 2 + 2);
  assert.equal(passos[passos.length - 1].descanso, 0, 'depois do último não há descanso');
  assert.equal(passos[5].descanso, 90, 'entre um bloco e outro há');
});

test('fase da semana', () => {
  assert.equal(T.faseDe(plano(), 1), 'leve no começo');
  assert.equal(T.faseDe(plano(), 7), 'descarrega');
  assert.equal(T.faseDe(plano(), 40), 'segue');
});

test('corrida: caminhada antes e depois, tiros no meio e semana leve sempre curta', () => {
  const c = T.corridaDe(plano(), 1, 'curta');
  assert.deepEqual(c[0], { tipo: 'andar', s: 300, aquece: true });
  assert.deepEqual(c.slice(1, 4), [{ tipo: 'correr', s: 60 }, { tipo: 'andar', s: 120 }, { tipo: 'correr', s: 60 }]);
  assert.equal(c.filter((x) => x.tipo === 'correr').length, 8);
  // O último "andar" se junta à caminhada do fim: não faz sentido andar 2 minutos e recomeçar a andar.
  assert.deepEqual(c[c.length - 1], { tipo: 'andar', s: 300, aquece: true });
  assert.equal(c[c.length - 2].tipo, 'correr');
  assert.deepEqual(T.corridaDe(plano(), 7, 'longa'), T.corridaDe(plano(), 7, 'curta'));
  assert.deepEqual(T.corridaDe(plano(), 11, 'longa').filter((x) => x.tipo === 'correr').map((x) => x.s), [900, 600]);
});

test('corrida longa cresce até o máximo', () => {
  const min = (s) => T.corridaDe(plano(), s, 'longa').filter((x) => x.tipo === 'correr')[0].s / 60;
  assert.equal(min(13), 28);
  assert.equal(min(14), 30);
  assert.equal(min(30), 40);
});

test('onde a corrida está depois de tantos segundos, mesmo com o celular parado no meio', () => {
  const c = T.corridaDe(plano(), 1, 'curta');
  assert.deepEqual(T.ondeEstou(c, 0), { i: 0, resta: 300, acabou: false });
  assert.deepEqual(T.ondeEstou(c, 299.2), { i: 0, resta: 1, acabou: false });
  assert.deepEqual(T.ondeEstou(c, 330), { i: 1, resta: 30, acabou: false });
  const total = c.reduce((s, x) => s + x.s, 0);
  assert.equal(T.ondeEstou(c, total + 50).acabou, true);
});

test('sugestão do dia: o de hoje, o atrasado da semana ou descanso', () => {
  const e = estado();
  assert.deepEqual(T.sugestao(e, 'p1', '2027-01-04'), { indice: 0, motivo: 'hoje' });
  assert.deepEqual(T.sugestao(e, 'p1', '2027-01-05'), { indice: 0, motivo: 'atrasado' });
  sessao(e, '2027-01-05', 0);
  assert.equal(T.sugestao(e, 'p1', '2027-01-05'), null, 'já treinou hoje');
  assert.deepEqual(T.sugestao(e, 'p1', '2027-01-06'), { indice: 1, motivo: 'hoje' });
  assert.deepEqual(T.sugestao(e, 'p1', '2027-01-07'), { indice: 1, motivo: 'atrasado' });
  sessao(e, '2027-01-07', 1);
  assert.equal(T.sugestao(e, 'p1', '2027-01-08'), null);
  assert.deepEqual(T.sugestao(e, 'p1', '2027-01-11'), { indice: 0, motivo: 'hoje' }, 'semana nova, tudo de novo');
  assert.equal(T.sugestao(e, 'p2', '2027-01-04'), null, 'sem plano, sem sugestão');
});

test('carga da última vez vem da sessão mais nova que teve aquele exercício', () => {
  const e = estado();
  assert.equal(T.ultimaCarga(e, 'p1', 'um'), null);
  sessao(e, '2027-01-04', 0, { cargas: { um: 10, dois: 5 } });
  sessao(e, '2027-01-11', 0, { cargas: { um: 12 } });
  sessao(e, '2027-01-12', 1, { cargas: { um: 99 }, excluido: true });
  assert.equal(T.ultimaCarga(e, 'p1', 'um'), 12);
  assert.equal(T.ultimaCarga(e, 'p1', 'dois'), 5);
  assert.equal(T.ultimaCarga(e, 'p2', 'um'), null);
  // O mesmo exercício pode ser pesado num dia e leve no outro: vale primeiro o mesmo treino.
  sessao(e, '2027-01-13', 2, { cargas: { um: 6 } });
  assert.equal(T.ultimaCarga(e, 'p1', 'um', 0), 12);
  assert.equal(T.ultimaCarga(e, 'p1', 'um', 2), 6);
  assert.equal(T.ultimaCarga(e, 'p1', 'um', 1), 6, 'nunca fez nesse dia: vale a mais nova');
});

test('validar aponta exercício que não existe e plano torto', () => {
  const ids = ['um', 'dois', 'tres', 'negativa', 'elastico'];
  assert.deepEqual(T.validar(plano(), ids), []);
  assert.match(T.validar(plano(), ids.slice(1)).join(), /um/);
  assert.match(T.validar(plano(), ids.slice(0, 4)).join(), /elastico/);
  assert.ok(T.validar({}, ids).length > 0);
  assert.ok(T.validar(plano({ corrida: undefined }), ids).length > 0, 'dia de corrida sem tabela');
});

test('aparelho com o app antigo busca tudo de novo quando surgem coleções novas', () => {
  const velho = { estado: { config: {}, agua: { a: { id: 'a' } } }, pendentes: { 'agua|a': 1 }, sinc: { url: 'u', desde: 50 }, eu: 'p1' };
  const b = S.atualizarBanco(velho, R.COLECOES);
  assert.equal(b.sinc.desde, 0);
  assert.deepEqual(b.estado.planos, {});
  assert.equal(b.estado.agua.a.id, 'a');
  assert.deepEqual(b.pendentes, { 'agua|a': 1 });
  b.sinc.desde = 70;
  assert.equal(S.atualizarBanco(b, R.COLECOES).sinc.desde, 70, 'sem coleção nova, segue de onde parou');
  assert.equal(S.atualizarBanco({ estado: {}, pendentes: {}, sinc: null, eu: null }, R.COLECOES).sinc, null);
});

/* ---------- check por exercício ---------- */
const SEG = '2027-01-18'; // segunda da semana 3
test('itens para marcar: um por linha do plano, e a corrida é um só', () => {
  assert.deepEqual(T.itensParaMarcar(plano(), 3, 0).map((x) => [x.chave, x.ex]), [['0.0', 'um'], ['0.1', 'dois'], ['1.0', 'tres']]);
  assert.deepEqual(T.itensParaMarcar(plano(), 3, 2), [{ chave: 'corrida' }]);
  assert.equal(T.itensParaMarcar(plano(), 1, 1)[0].ex, 'elastico', 'mostra a troca da semana');
});

test('marcar e desmarcar não mexe no objeto antigo e guarda quando começou', () => {
  const a = T.alternarMarca(undefined, '2027-01-20', 0, '0.0', 1000);
  assert.deepEqual(a, { semana: SEG, dias: { 0: { inicio: 1000, feitos: ['0.0'] } } });
  const b = T.alternarMarca(a, '2027-01-21', 0, '1.0', 5000);
  assert.deepEqual(b.dias[0], { inicio: 1000, feitos: ['0.0', '1.0'] });
  assert.deepEqual(a.dias[0].feitos, ['0.0']);
  assert.deepEqual(T.alternarMarca(b, '2027-01-21', 0, '0.0', 6000).dias[0].feitos, ['1.0']);
  assert.deepEqual(T.marcasDoDia(b, '2027-01-24', 0).feitos, ['0.0', '1.0']);
  assert.deepEqual(T.marcasDoDia(b, '2027-01-24', 1), { inicio: 0, feitos: [] });
});

test('semana nova começa sem marca nenhuma', () => {
  const a = T.alternarMarca(undefined, '2027-01-20', 0, '0.0', 1000);
  assert.deepEqual(T.marcasDoDia(a, '2027-01-25', 0), { inicio: 0, feitos: [] });
  assert.deepEqual(T.alternarMarca(a, '2027-01-25', 1, '0.0', 9000), { semana: '2027-01-25', dias: { 1: { inicio: 9000, feitos: ['0.0'] } } });
  assert.deepEqual(T.marcasDoDia(null, '2027-01-25', 0), { inicio: 0, feitos: [] });
});

test('andamento conta só o que ainda existe no plano', () => {
  let m;
  ['0.0', '1.0', '7.3', 'corrida'].forEach((c) => { m = T.alternarMarca(m, '2027-01-20', 0, c, 1); });
  assert.deepEqual(T.andamento(plano(), 3, 0, m, '2027-01-20'), { feitos: 2, total: 3 });
  assert.deepEqual(T.andamento(plano(), 3, 0, m, '2027-01-27'), { feitos: 0, total: 3 });
  assert.deepEqual(T.andamento(plano(), 3, 2, T.alternarMarca(m, '2027-01-20', 2, 'corrida', 1), '2027-01-20'), { feitos: 1, total: 1 });
});

test('minutos de quem marcou: o tempo real se foi um treino, senão a estimativa do plano', () => {
  // 8 passos de 45 s mais 90+90+90+60 de descanso (o último não tem): 690 s.
  assert.equal(T.minutosEstimados(plano(), 3, 0), 12);
  assert.equal(T.minutosEstimados(plano(), 1, 2), Math.round((600 + 10 * 60 + 9 * 120) / 60));
  const min = 60000;
  assert.equal(T.minutosDoCheck(0, 50 * min, 12), 12, 'nunca marcou a hora');
  assert.equal(T.minutosDoCheck(10 * min, 10 * min + 5000, 12), 12, 'marcou tudo de uma vez');
  assert.equal(T.minutosDoCheck(10 * min, 52 * min, 12), 42);
  assert.equal(T.minutosDoCheck(10 * min, 3000 * min, 12), 12, 'marcas de dias atrás não viram um treino de horas');
});

/* ---------- corpo da semana ---------- */
const MUSC = {
  um: { forca: { quadriceps: true, gluteo: true }, ajuda: { lombar: true } },
  dois: { forca: { gluteo: true } },
  tres: { forca: { abdomen: true } },
  negativa: { forca: { dorsal: true }, ajuda: { biceps: true } },
  elastico: { forca: { dorsal: true } },
  corrida: { forca: { panturrilha: true }, ajuda: { posterior: true } },
};
const musc = (id) => MUSC[id];
function comSessoes(...lista) {
  const e = R.estadoNovo();
  e.config.jogo = { id: 'jogo', inicio: '2027-01-04', viagem: '2027-07-10', atualizadoEm: 1 };
  e.planos.p1 = plano();
  lista.forEach((s) => { const id = `p1|${s.dia}|${s.indice}`; e.sessoes[id] = { id, pessoa: 'p1', semana: 3, series: 0, criadoEm: 1, atualizadoEm: 1, ...s }; });
  return e;
}

test('corpo da semana: soma as séries de cada músculo nos treinos feitos e diz o que ainda vem', () => {
  // Semana 3 (normal): o dia A tem 3 séries de um + dois e 2 séries de tres.
  const e = comSessoes({ dia: '2027-01-18', indice: 0, series: 8 });
  const m = T.musculosDaSemana(e, 'p1', '2027-01-20', 3, musc);
  assert.deepEqual(m.feitos, { quadriceps: { direto: 3, apoio: 0 }, gluteo: { direto: 6, apoio: 0 }, lombar: { direto: 0, apoio: 3 }, abdomen: { direto: 2, apoio: 0 } });
  assert.deepEqual(m.faltam, ['dorsal', 'panturrilha'], 'o que os dias B e Corrida vão trabalhar');
});

test('corpo da semana: treino parado no meio conta só o que foi feito; semana passada e excluído não contam', () => {
  const e = comSessoes({ dia: '2027-01-18', indice: 0, series: 3 }, { dia: '2027-01-15', indice: 1, series: 1 }, { dia: '2027-01-19', indice: 1, series: 1, excluido: true }, { dia: '2027-01-19', indice: 9, series: 4 });
  const m = T.musculosDaSemana(e, 'p1', '2027-01-20', 3, musc);
  assert.deepEqual(m.feitos, { quadriceps: { direto: 2, apoio: 0 }, gluteo: { direto: 3, apoio: 0 }, lombar: { direto: 0, apoio: 2 } }, 'um, dois, um: três passos');
  assert.deepEqual(m.faltam, ['dorsal', 'panturrilha'], 'o glúteo e a coxa já entraram; o abdômen do dia A não volta porque o dia foi dado como feito');
});

test('corpo da semana: usa a troca da semana em que o treino foi feito, a corrida vale três séries e exercício sem músculo não quebra', () => {
  const e = comSessoes({ dia: '2027-01-18', indice: 1, semana: 1, series: 1 }, { dia: '2027-01-19', indice: 2, semana: 3 });
  const m = T.musculosDaSemana(e, 'p1', '2027-01-20', 3, musc);
  assert.deepEqual(m.feitos, { dorsal: { direto: 1, apoio: 0 }, panturrilha: { direto: 3, apoio: 0 }, posterior: { direto: 0, apoio: 3 } }, 'na semana 1 o dia B troca a negativa pelo elástico');
  assert.deepEqual(T.musculosDaSemana(e, 'p1', '2027-01-20', 3, () => undefined), { feitos: {}, faltam: [] });
  assert.deepEqual(T.musculosDaSemana(R.estadoNovo(), 'p1', '2027-01-20', 3, musc), { feitos: {}, faltam: [] }, 'sem plano');
});

test('ordem dos músculos: quem teve exercício próprio, do mais para o menos trabalhado; depois, quem só ajudou', () => {
  assert.deepEqual(T.ordemDosMusculos({}), { direto: [], apoio: [] });
  const n = T.ordemDosMusculos({ abdomen: { direto: 2, apoio: 0 }, lombar: { direto: 0, apoio: 3 }, gluteo: { direto: 6, apoio: 0 }, quadriceps: { direto: 3, apoio: 9 }, posterior: { direto: 0, apoio: 6 }, biceps: { direto: 0, apoio: 0 }, triceps: { direto: 3, apoio: 0 } });
  assert.deepEqual(n, { direto: ['gluteo', 'quadriceps', 'triceps', 'abdomen'], apoio: ['posterior', 'lombar'] });
});

test('corpo da semana: plano trocado no meio da semana não pinta o treino novo com a sessão do antigo', () => {
  const e = comSessoes({ dia: '2027-01-18', indice: 0, series: 8, nome: 'A' }, { dia: '2027-01-19', indice: 1, series: 1, nome: 'Pernas de antes' });
  const m = T.musculosDaSemana(e, 'p1', '2027-01-20', 3, musc);
  assert.ok(m.feitos.gluteo && !m.feitos.dorsal, 'o dia A continua o mesmo; o lugar 1 era outro treino quando foi feito');
});
