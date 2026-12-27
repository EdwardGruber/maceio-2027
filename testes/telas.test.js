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
  const titulo = (hoje, inicio) => T.hoje(ctx(jogo({ inicio: inicio || '2027-01-04' }), { hoje })).match(/<h1[^>]*>(.*?)<\/h1>/)[1].replace(/<[^>]+>/g, '');
  assert.equal(titulo(HOJE), 'Faltam 114 dias');
  assert.match(T.hoje(ctx(jogo())), /<h1>Faltam <span data-conta="faltam">114<\/span> dias<\/h1>/, 'o número vem marcado para contar na tela');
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

test('meta aceita: quem aceitou pode trocar até abrir o depois, e a outra pessoa não troca por ela', () => {
  const e = comMeta();
  assert.match(meu(e), /data-acao="aceitar-meta"/);
  assert.doesNotMatch(meu(e), /data-acao="trocar-meta"/);
  e.escolhas.p1 = { id: 'p1', pessoa: 'p1', meta: 'p1|5', atualizadoEm: 1 };
  assert.doesNotMatch(meu(e), /data-acao="aceitar-meta"/);
  assert.match(meu(e), /data-acao="trocar-meta"/);
  assert.doesNotMatch(meu(e, { hoje: '2027-07-05' }), /data-acao="trocar-meta"/, 'com o depois aberto, a meta não muda mais');
  assert.doesNotMatch(T.corpo(ctx(e, { eu: 'p2', ui: { corpoDe: 'p1' } })), /data-acao="(trocar|aceitar)-meta"/);
});

test('aceite desfeito: volta a pergunta, com aceitar e pedir outra', () => {
  const e = comMeta();
  e.escolhas.p1 = { id: 'p1', pessoa: 'p1', meta: 'p1|5', excluido: true, atualizadoEm: 2 };
  const html = meu(e);
  assert.match(html, /data-acao="aceitar-meta"/);
  assert.match(html, /data-form="outra-meta"/);
  assert.match(html, /data-foto="meta-aaaaaaaa"/);
  assert.doesNotMatch(html, /data-acao="trocar-meta"/);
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

/* ---------- revisão de design ---------- */
const D = require('../desenhos.js');

test('a frase do placar fala com quem lê, e avisa quando um treino alcança', () => {
  const e = cheio(); // p2 treinou e dormiu hoje: 4 a 0
  assert.match(T.hoje(ctx(e)), /Bia está 4 pontos à frente</);
  assert.match(T.hoje(ctx(e, { eu: 'p2' })), /Você está 4 pontos à frente</);
  delete e.sono[`p2|${HOJE}`];
  assert.match(T.hoje(ctx(e)), /Bia está 3 pontos à frente\. Um treino empata\./);
  assert.match(T.placar(ctx(e, { eu: 'p2' })), /class="veredito">Você está 3 pontos à frente</);
  e.treinos.meu = { id: 'meu', pessoa: 'p1', dia: R.somaDias(HOJE, -1), criadoEm: 1, atividade: 'x', minutos: 1, foto: 'treino-m', atualizadoEm: 1 };
  e.treinos.dela = { id: 'dela', pessoa: 'p2', dia: R.somaDias(HOJE, -2), criadoEm: 1, atividade: 'x', minutos: 1, foto: 'treino-d', atualizadoEm: 1 };
  assert.match(T.hoje(ctx(e)), /Bia está 3 pontos à frente\. Um treino empata\./, 'ainda dá para treinar hoje');
  e.treinos.hoje = { id: 'hoje', pessoa: 'p1', dia: HOJE, criadoEm: 1, atividade: 'x', minutos: 1, foto: 'treino-h', atualizadoEm: 1 };
  e.treinos.dela2 = { id: 'dela2', pessoa: 'p2', dia: R.somaDias(HOJE, -3), criadoEm: 1, atividade: 'x', minutos: 1, foto: 'treino-e', atualizadoEm: 1 };
  assert.match(T.hoje(ctx(e)), /Bia está 3 pontos à frente</, 'quem já treinou hoje não lê que um treino empata');
});

test('a barra de baixo tem Treinos, e Ajustes fica na engrenagem de Hoje', () => {
  const barra = T.barra('treino');
  assert.deepEqual([...barra.matchAll(/data-vista="(\w+)"/g)].map((m) => m[1]), ['hoje', 'treino', 'placar', 'feed', 'corpo']);
  assert.match(barra, /data-vista="treino" aria-current="page"/);
  assert.match(T.hoje(ctx(cheio())), /class="seta engrenagem" data-acao="ir" data-vista="ajustes" aria-label="Ajustes"/);
  assert.match(T.ajustes(ctx(cheio())), /data-acao="voltar" aria-label="Voltar para Hoje"/);
});

test('falha de sincronização aparece em Hoje e no Placar, com caminho para resolver', () => {
  const e = cheio();
  const ruim = { conexao: { url: 'x', chave: 'y', ultima: AGORA - 3600000 }, sinc: { situacao: 'erro', problema: 'erro', mensagem: 'm' } };
  ['hoje', 'placar'].forEach((t) => {
    assert.match(T[t](ctx(e, ruim)), /class="faixa alerta" data-acao="ir" data-vista="ajustes"/, t);
    assert.doesNotMatch(T[t](ctx(e)), /faixa alerta/, t);
    assert.doesNotMatch(T[t](ctx(e, { ...ruim, sinc: { situacao: 'ok', problema: '' } })), /faixa alerta/, t);
    assert.match(T[t](ctx(e, { ...ruim, sinc: { situacao: 'enviando', problema: 'erro' } })), /faixa alerta/, `${t}: o aviso não some enquanto o app tenta de novo`);
  });
  assert.match(T.hoje(ctx(e, ruim)), /class="ponto"/, 'a engrenagem ganha o ponto de alerta');
  assert.match(T.hoje(ctx(e, { ...ruim, sinc: { situacao: 'offline', problema: 'offline' } })), /Sem internet/);
});

test('ontem incompleto vira convite no alto; completo, só um link para rever', () => {
  const e = cheio();
  const html = T.hoje(ctx(e));
  assert.match(html, /Ontem ficou em 0 de 5\.<\/b> Fecha hoje à meia-noite\.<\/span><button type="button" class="btn cheio" data-acao="dia" data-dia="2027-03-17">Completar/);
  assert.ok(html.indexOf('Ontem ficou') < html.indexOf('<h2>Água'), 'o convite vem antes dos registros');
  const ontem = '2027-03-17';
  e.treinos.o = { id: 'o', pessoa: 'p1', dia: ontem, criadoEm: 1, atividade: 'Corrida', minutos: 30, foto: 'treino-o', atualizadoEm: 1 };
  e.agua[`p1|${ontem}`] = { id: `p1|${ontem}`, pessoa: 'p1', dia: ontem, ml: 2800, atualizadoEm: 1 };
  e.sono[`p1|${ontem}`] = { id: `p1|${ontem}`, pessoa: 'p1', dia: ontem, minutos: 450, nota: 4, atualizadoEm: 1 };
  assert.doesNotMatch(T.hoje(ctx(e)), /Ontem ficou/);
  assert.match(T.hoje(ctx(e)), /Rever ontem/);
  assert.match(T.hoje(ctx(e, { ui: { dia: ontem } })), /Voltar para hoje/);
  // No dia da viagem hoje não vale mais, mas o último dia ainda aceita registro até a meia-noite.
  const fim = cheio({ viagem: '2027-03-18' });
  assert.match(T.hoje(ctx(fim)), /Ontem ficou em 0 de 5\.<\/b>.*data-dia="2027-03-17">Completar/s);
});

test('água: o quarto botão soma, e corrigir o total é outro formulário', () => {
  const e = cheio();
  const r = R.resumoDia(e, 'p1', HOJE);
  assert.match(T.hoje(ctx(e)), /data-form="agua" aria-label="Somar outra quantidade">\+ outro</);
  const [titulo, soma] = T.FORMULARIOS.agua(ctx(e), HOJE, r);
  assert.match(titulo, /bebeu agora/);
  assert.match(soma, /name="ml"[^>]*value=""/, 'o campo de somar abre vazio');
  assert.match(soma, /data-form="agua-total"/);
  const [, total] = T.FORMULARIOS['agua-total'](ctx(e), HOJE, r);
  assert.match(total, /name="ml"[^>]*value="1800"/);
  assert.match(total, /substitui/);
});

test('sono: um controle só, que diz se o tempo vale o ponto', () => {
  const e = cheio();
  const [, novo] = T.FORMULARIOS.sono(ctx(e), HOJE, R.resumoDia(e, 'p1', HOJE));
  assert.match(novo, /name="total" value="420"/);
  assert.doesNotMatch(novo, /<select/);
  assert.equal(T.valeSono(420), 'vale 1 ponto');
  assert.equal(T.valeSono(405), 'faltam 15 min para o ponto');
  assert.equal(T.valeSono(300), 'faltam 2h para o ponto');
});

test('regata: empate fica lado a lado, e a distância cresce com a diferença sem sair da tela', () => {
  const x = (p1, p2, lider) => { const p = D.posicoes({ p1, p2, lider, fracao: 0.5 }); return { frente: p[lider || 'p1'], atras: p[lider === 'p1' ? 'p2' : 'p1'], p }; };
  const empate = D.posicoes({ p1: 10, p2: 10, lider: null, fracao: 0.5 });
  assert.equal(empate.p1[0], empate.p2[0], 'mesma distância da praia');
  assert.notEqual(empate.p1[1], empate.p2[1], 'cada um na sua raia');
  const dist = (dif) => { const r = x(dif, 0, 'p1'); return r.frente[0] - r.atras[0]; };
  assert.ok(dist(1) > 0 && dist(1) < dist(5) && dist(5) < dist(25) && dist(25) < dist(100), 'cada ponto a mais afasta');
  assert.ok(dist(400) <= 118);
  const virada = D.posicoes({ p1: 3, p2: 9, lider: 'p2', fracao: 0.5 });
  assert.ok(virada.p2[0] > virada.p1[0] && virada.p2[1] < virada.p1[1], 'quem lidera vai na frente e na raia de cima');
});

test('cabo mede a diferença: empate no meio, vantagem pequena visível, goleada com teto', () => {
  const puxa = (html) => Number(html.match(/class="cabo"[^>]*><i class="p1" style="width:([\d.]+)%/)[1]);
  const e = jogo();
  assert.equal(puxa(T.placar(ctx(e))), 50);
  const treino = (p, dia, n) => { e.treinos[`${p}${dia}${n}`] = { id: `${p}${dia}${n}`, pessoa: p, dia, criadoEm: 1, atividade: 'x', minutos: 1, foto: 'treino-x', atualizadoEm: 1 }; };
  treino('p1', HOJE, 1);
  assert.equal(puxa(T.placar(ctx(e))), 50 + 3 * 1.6);
  for (let i = 1; i <= 20; i += 1) treino('p2', R.somaDias(HOJE, -i), i);
  assert.equal(puxa(T.placar(ctx(e))), 10, 'p2 com 57 pontos de vantagem: o cabo para no teto');
});

test('placar: semana com três letras, origem sobre o possível, temporada e calendário sem semanas mortas', () => {
  const e = cheio({ inicio: '2027-03-13' }); // começou no sábado da semana passada
  const html = T.placar(ctx(e));
  assert.match(html, /<span>seg<\/span>.*<span>dom<\/span>/s);
  assert.match(html, /class="agora"><span>qui<\/span>/, 'hoje marcado no cabeçalho');
  assert.match(html, /3 por dia, 18 possíveis até hoje/);
  assert.match(html, /class="temporada" role="img"/);
  const colunas = html.match(/<div class="temporada"[^>]*>(.*?)<\/div>/s)[1];
  assert.equal((colunas.match(/<i /g) || []).length, 18, 'uma coluna por semana de 13/03 a 09/07');
  assert.match(colunas, /^<i class="igual" [^>]*><\/i><i class="p2 aberta"/, 'semana fechada sem pontos e semana em jogo de p2');
  const cal = html.match(/<div class="calendario">(.*?)<\/div>/s)[1];
  assert.doesNotMatch(cal, /<b>1<\/b>/, 'a semana de 1 a 7 de março, antes do início, não é desenhada');
  assert.match(cal, /<b>8<\/b>/);
  assert.match(cal, /<b class="igual" role="img" aria-label="Semana: empate, 0 a 0">0×0<\/b>/);
  assert.match(cal, /em jogo/);
});

/* ---------- o dia que abre no calendário ---------- */
const calendarioDe = (html) => html.match(/<div class="calendario">(.*?)<\/div>/s)[1];

test('calendário: dia jogado é botão; dia que ainda vem, não', () => {
  const html = T.placar(ctx(cheio()));
  const cal = calendarioDe(html);
  assert.match(cal, /<button type="button" class="dia agora passou\s*" data-acao="dia-placar" data-dia="2027-03-18" aria-pressed="false" aria-label="Dia 18: só Bia treinou"><b>18<\/b>/);
  assert.match(cal, /<button [^>]*data-dia="2027-03-01"/);
  assert.doesNotMatch(cal, /data-dia="2027-03-19"/, 'amanhã não abre');
  assert.equal((cal.match(/data-acao="dia-placar"/g) || []).length, 18);
  assert.match(html, /Toque num dia para ver os pontos/);
  assert.doesNotMatch(html, /id="dia-aberto"/, 'nada aberto antes do toque');
});

test('calendário: o dia aberto mostra os pontos dos dois, sem os litros da outra pessoa', () => {
  const e = cheio();
  e.sono[`p1|${HOJE}`] = { id: `p1|${HOJE}`, pessoa: 'p1', dia: HOJE, minutos: 390, nota: 2, atualizadoEm: 1 };
  const html = T.placar(ctx(e, { ui: { diaPlacar: HOJE } }));
  assert.match(calendarioDe(html), /data-dia="2027-03-18" aria-pressed="true"/);
  const aberto = html.match(/<div class="dia-aberto" id="dia-aberto">(.*?)<\/div>\s*<\/section>/s)[1];
  assert.match(aberto, /<h3>Quinta, 18 de março<\/h3>/);
  assert.match(aberto, /data-acao="dia-placar" data-fechar="1" aria-label="Fechar o dia"/);
  const linha = (rotulo) => [...aberto.match(new RegExp(`<tr><th scope="row">${rotulo}.*?</tr>`, 's'))[0].matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((m) => m[1].replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, '').trim());
  assert.deepEqual(linha('Pontos'), ['0 de 5', '4 de 5']);
  assert.deepEqual(linha('Treino'), ['sem treino', 'Corrida, 42 min']);
  assert.deepEqual(linha('Água'), ['1,8 de 2,8 L', '62% da meta'], 'os litros são só de quem olha');
  assert.deepEqual(linha('Sono'), ['6h30, nota 2', '8h, nota 4']);
  assert.equal((aberto.match(/class="selo"/g) || []).length, 2, 'selo só no que valeu ponto: treino e sono de Bia');
  assert.ok(!/1,35 ?L|1350|2,15|61,7|undefined|NaN|null/.test(html));
  // Do outro lado, os litros trocam de dono.
  const dela = T.placar(ctx(e, { eu: 'p2', ui: { diaPlacar: HOJE } }));
  assert.match(dela, /1,35 de 2,15 L/);
  assert.ok(!/1,8 de|2,8 L/.test(dela));
});

test('calendário: dia sem nada, sem peso, de outro mês ou fora da competição', () => {
  const e = jogo();
  const vazio = T.placar(ctx(e, { ui: { diaPlacar: '2027-03-10' } }));
  assert.match(vazio, /<h3>Quarta, 10 de março<\/h3>/);
  assert.match(vazio, /sem treino.*nada marcado.*sem registro/s);
  assert.ok(!/undefined|NaN|null/.test(vazio));
  assert.doesNotMatch(T.placar(ctx(e, { ui: { diaPlacar: '2027-02-10' } })), /id="dia-aberto"/, 'o dia de outro mês não fica aberto');
  assert.doesNotMatch(T.placar(ctx(e, { ui: { diaPlacar: '2027-03-25' } })), /id="dia-aberto"/, 'dia que ainda não chegou');
  const semPeso = cheio();
  semPeso.pesos = {};
  const html = T.placar(ctx(semPeso, { ui: { diaPlacar: HOJE } }));
  assert.match(html, /1,8 L.*sem meta/s);
});

/* ---------- o que se mexe ---------- */
test('números que contam na tela vêm marcados, só com algarismos, e cada um com a própria chave', () => {
  const e = cheio({ inicio: '2027-03-13' });
  ['hoje', 'placar'].forEach((t) => {
    const marcados = [...T[t](ctx(e)).matchAll(/data-conta="([^"]+)"[^>]*>([^<]*)</g)];
    assert.ok(marcados.length >= 3, t);
    marcados.forEach(([, chave, texto]) => assert.match(texto, /^\d+$/, `${t}: ${chave} = "${texto}"`));
    assert.equal(new Set(marcados.map((m) => m[1])).size, marcados.length, `${t}: chave repetida`);
  });
  assert.match(T.placar(ctx(e)), /<p class="total" data-conta="total-p2">4<\/p>/);
  assert.match(T.hoje(ctx(e)), /data-conta="barco-p1">0<\/text>/);
});

test('o mar desliza sem emenda: a onda sobra exatamente uma repetição além da largura', () => {
  const D = require('../desenhos.js');
  const largura = (d) => Number(d.match(/^M0 \d+h(\d+)/)[1]);
  assert.equal(largura(D.onda.match(/class="mare"[^>]* d="([^"]+)"/)[1]), 390 + 130);
  const cena = D.cena({ p1: 3, p2: 0, lider: 'p1', fracao: 0.4, nomes: { p1: 'Téo', p2: 'Bia' }, viagem: '10 de julho' });
  const raso = cena.match(/class="mare lenta"[^>]* d="([^"]+)"/)[1];
  assert.equal((raso.match(/65 0/g) || []).length, 16, 'oito trechos de 65 em cima e oito embaixo: 520 de largura');
  assert.equal((cena.match(/<g class="balanco p[12]">/g) || []).length, 2, 'cada jangada balança por dentro do grupo que a leva ao lugar');
  assert.equal((cena.match(/class="espuma"/g) || []).length, 3);
});
