'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { criarGoogle } = require('./google-falso.js');
const { iniciar } = require('./servidor.js');

/* JPEG de mentira: começo e fim certos, miolo com bytes acima de 127. */
function jpeg(semente, tamanho = 48) {
  const b = Buffer.alloc(tamanho, semente);
  b.set([0xff, 0xd8, 0xff, 0xe0], 0);
  b.set([0xff, 0xd9], tamanho - 2);
  return b.toString('base64');
}
const reg = (colecao, id, atualizadoEm, extra = {}) => ({ colecao, id, atualizadoEm, excluido: false, dados: { id, atualizadoEm, ...extra } });
const vivos = (g) => g.arquivos().filter((a) => !a.lixo).map((a) => a.nome).sort();
const CHAVE_RECUSADA = { ok: false, erro: 'chave' };
const ID = 'foto-0001-abcd';
const OUTRO = 'foto-0002-efgh';

function comDados() {
  const g = criarGoogle();
  assert.equal(g.post({ chave: g.chave, desde: 0, mudancas: [reg('agua', 'p1|2027-01-05', 100, { ml: 500 })] }).ok, true);
  assert.equal(g.post({ chave: g.chave, acao: 'foto.gravar', id: ID, dados: jpeg(0x91), mini: jpeg(0x92, 24) }).ok, true);
  return g;
}

/* ---------- chave ---------- */

test('chave errada não lê nem grava, em nenhuma ação', () => {
  const g = comDados();
  const pedidos = [
    { desde: 0, mudancas: [reg('agua', 'p2|2027-01-05', 999, { ml: 1 })] },
    { desde: 0 },
    { acao: 'foto.gravar', id: OUTRO, dados: jpeg(1), mini: jpeg(2) },
    { acao: 'foto.ler', ids: [ID], tamanho: 'mini' },
    { acao: 'foto.ler', ids: [ID], tamanho: 'cheia' },
    { acao: 'foto.apagar', ids: [ID] },
    { acao: 'acao.que.nao.existe' },
  ];
  const chaves = [undefined, null, '', 'errada', g.chave + 'x', g.chave.slice(0, -1), g.chave.toUpperCase(), 123, true, [g.chave], { chave: g.chave }];
  const antes = { linhas: g.linhas(), arquivos: g.arquivos(), travas: g.travas(), drive: g.usosDoDrive() };
  pedidos.forEach((pedido) => chaves.forEach((chave) => {
    assert.deepEqual(g.post({ ...pedido, chave }), CHAVE_RECUSADA);
  }));
  ['isto não é JSON', '', 'null', '"' + g.chave + '"', '[]', '42'].forEach((texto) => assert.deepEqual(g.postTexto(texto), CHAVE_RECUSADA));
  assert.deepEqual({ linhas: g.linhas(), arquivos: g.arquivos(), travas: g.travas(), drive: g.usosDoDrive() }, antes);
});

test('antes de configurar, nenhuma chave serve', () => {
  const g = criarGoogle({ configurar: false });
  [undefined, null, '', 'null', 'undefined'].forEach((chave) => {
    assert.deepEqual(g.post({ chave, desde: 0 }), CHAVE_RECUSADA);
    assert.deepEqual(g.post({ chave, acao: 'foto.ler', ids: [ID], tamanho: 'mini' }), CHAVE_RECUSADA);
  });
  assert.deepEqual(g.arquivos(), []);
  assert.deepEqual(g.pastas(), []);
});

test('doGet não entrega dado nenhum', () => {
  assert.deepEqual(comDados().get(), { ok: true, app: 'maceio-2027' });
});

/* ---------- registros ---------- */

test('a edição mais recente vence, registro por registro', () => {
  const g = criarGoogle();
  const enviar = (quando, ml) => g.post({ chave: g.chave, desde: 0, mudancas: [reg('agua', 'p1|2027-01-05', quando, { ml })] });
  const ml = () => g.post({ chave: g.chave, desde: 0 }).registros.map((r) => r.dados.ml);
  enviar(200, 500);
  enviar(100, 100);
  assert.deepEqual(ml(), [500], 'a edição mais antiga não passa por cima');
  enviar(300, 900);
  assert.deepEqual(ml(), [900]);
  enviar(300, 111);
  assert.deepEqual(ml(), [900], 'reenviar com a mesma hora não muda nada');
  assert.equal(g.linhas().length, 1);
});

test('desde traz só a diferença', () => {
  const g = criarGoogle();
  const r1 = g.post({ chave: g.chave, desde: 0, mudancas: [reg('agua', 'p1|2027-01-05', 100, { ml: 500 })] });
  assert.deepEqual(r1.registros.map((r) => r.id), ['p1|2027-01-05']);
  const r2 = g.post({ chave: g.chave, desde: r1.seq, mudancas: [reg('sono', 'p2|2027-01-05', 110, { minutos: 430, nota: 4 })] });
  assert.ok(r2.seq > r1.seq);
  assert.deepEqual(r2.registros, [{ colecao: 'sono', id: 'p2|2027-01-05', atualizadoEm: 110, dados: { id: 'p2|2027-01-05', atualizadoEm: 110, minutos: 430, nota: 4 } }]);
  assert.equal(g.post({ chave: g.chave, desde: 0 }).registros.length, 2, 'aparelho novo recebe tudo');
  const r3 = g.post({ chave: g.chave, desde: r2.seq, mudancas: [reg('agua', 'p1|2027-01-05', 50, { ml: 1 })] });
  assert.deepEqual(r3.registros, [], 'edição vencida não gera diferença');
  assert.equal(r3.seq, r2.seq);
  const r4 = g.post({ chave: g.chave, desde: r2.seq, mudancas: [reg('agua', 'p1|2027-01-05', 400, { ml: 700 })] });
  assert.deepEqual(r4.registros.map((r) => [r.id, r.dados.ml]), [['p1|2027-01-05', 700]]);
  assert.equal(g.post({ chave: g.chave, desde: r1.seq }).registros.length, 2);
});

test('registro excluído volta como foi enviado', () => {
  const g = criarGoogle();
  const m = { colecao: 'reacoes', id: 'p1|2027-01-05|abc|p2', atualizadoEm: 10, excluido: true, dados: { id: 'p1|2027-01-05|abc|p2', atualizadoEm: 10, excluido: true } };
  const r = g.post({ chave: g.chave, desde: 0, mudancas: [m] });
  assert.equal(r.registros[0].dados.excluido, true);
  assert.equal(g.linhas()[0][4], 1);
});

test('registro com JSON maior que a célula é recusado sem derrubar os outros', () => {
  const g = criarGoogle();
  const comTexto = (id, n) => ({ colecao: 'treinos', id, atualizadoEm: 10, excluido: false, dados: { t: 'x'.repeat(n) } });
  const noLimite = comTexto('p1|2027-01-05|justo', 50000 - 8);
  assert.equal(JSON.stringify(noLimite.dados).length, 50000);
  const r = g.post({ chave: g.chave, desde: 0, mudancas: [reg('agua', 'p1|2027-01-05', 10, { ml: 300 }), comTexto('p1|2027-01-05|grande', 50000 - 7), noLimite, reg('sono', 'p1|2027-01-05', 10, { minutos: 420 })] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.recusados, [{ colecao: 'treinos', id: 'p1|2027-01-05|grande', erro: 'pedido' }]);
  assert.deepEqual(r.registros.map((x) => x.id).sort(), ['p1|2027-01-05', 'p1|2027-01-05', 'p1|2027-01-05|justo']);
  assert.equal(r.registros.find((x) => x.id.endsWith('justo')).dados.t.length, 50000 - 8);
  assert.equal(g.linhas().length, 3);
  const depois = g.post({ chave: g.chave, desde: r.seq, mudancas: [reg('agua', 'p2|2027-01-05', 20, { ml: 200 })] });
  assert.equal(depois.ok, true);
  assert.equal(depois.recusados, undefined);
  assert.equal(depois.registros.length, 1);
});

test('registro malformado é recusado e não chega à planilha', () => {
  const g = criarGoogle();
  const ruins = [
    { colecao: 'agua', atualizadoEm: 1, dados: {} },
    { colecao: 'agua', id: '', atualizadoEm: 1, dados: {} },
    { colecao: 'agua', id: '=1+1', atualizadoEm: 1, dados: {} },
    { colecao: 'agua', id: 'x'.repeat(201), atualizadoEm: 1, dados: {} },
    { colecao: 'agua', id: 12, atualizadoEm: 1, dados: {} },
    { colecao: '=A1', id: 'p1', atualizadoEm: 1, dados: {} },
    { colecao: 'agua|x', id: 'p1', atualizadoEm: 1, dados: {} },
    { colecao: 'agua', id: 'p1', atualizadoEm: 'ontem', dados: {} },
    { colecao: 'agua', id: 'p1', atualizadoEm: 0, dados: {} },
    { colecao: 'agua', id: 'p1', atualizadoEm: 1, dados: null },
    { colecao: 'agua', id: 'p1', atualizadoEm: 1, dados: 'texto' },
    { colecao: 'agua', id: 'p1', atualizadoEm: 1, dados: [1] },
    { colecao: 'agua', id: 'p1', atualizadoEm: 1 },
    null,
    'texto',
  ];
  const r = g.post({ chave: g.chave, desde: 0, mudancas: [...ruins, reg('agua', 'p2|2027-01-05', 5, { ml: 250 })] });
  assert.equal(r.ok, true);
  assert.equal(r.recusados.length, ruins.length);
  assert.ok(r.recusados.every((x) => x.erro === 'pedido'));
  assert.deepEqual(r.registros.map((x) => x.id), ['p2|2027-01-05']);
  assert.equal(g.linhas().length, 1);
});

test('lista de mudanças que não é lista, ou grande demais, é recusada inteira', () => {
  const g = criarGoogle();
  assert.equal(g.post({ chave: g.chave, mudancas: 'tudo' }).erro, 'pedido');
  const muitas = Array.from({ length: 1001 }, (_, i) => reg('agua', 'p1|' + i, 1, { ml: i }));
  assert.equal(g.post({ chave: g.chave, mudancas: muitas }).erro, 'pedido');
  assert.equal(g.linhas().length, 0);
  assert.equal(g.post({ chave: g.chave, mudancas: muitas.slice(0, 1000) }).registros.length, 1000);
});

test('id que parece número, data ou lógico continua o mesmo texto, inclusive além da linha 1000', () => {
  const g = criarGoogle();
  const estranhos = ['123', '0.50', '2027-01-05', 'true', '1e5', '7,5'];
  const ids = estranhos.concat(Array.from({ length: 1200 }, (_, i) => '00' + i));
  for (let i = 0; i < ids.length; i += 500) {
    assert.equal(g.post({ chave: g.chave, mudancas: ids.slice(i, i + 500).map((id) => reg('pesos', id, 10, { kg: 70 })) }).ok, true);
  }
  assert.equal(g.linhas().length, ids.length);
  // Reenviar tudo mais novo não pode criar linha: cada id precisa ser achado de novo.
  for (let i = 0; i < ids.length; i += 500) {
    g.post({ chave: g.chave, mudancas: ids.slice(i, i + 500).map((id) => reg('pesos', id, 20, { kg: 71 })) });
  }
  assert.equal(g.linhas().length, ids.length);
  const todos = g.post({ chave: g.chave, desde: 0 }).registros;
  assert.deepEqual(todos.map((r) => r.id).sort(), ids.slice().sort());
  assert.ok(todos.every((r) => r.colecao === 'pesos' && r.atualizadoEm === 20 && r.dados.kg === 71));
  assert.ok(g.linhas().every((l) => typeof l[1] === 'string' && typeof l[2] === 'number' && typeof l[3] === 'number'));
});

test('linha estragada à mão na planilha não derruba a troca', () => {
  const g = criarGoogle();
  g.post({ chave: g.chave, mudancas: [reg('agua', 'p1|2027-01-05', 10, { ml: 1 }), reg('agua', 'p2|2027-01-05', 10, { ml: 2 })] });
  g.estragarLinha(1);
  const r = g.post({ chave: g.chave, desde: 0, mudancas: [reg('sono', 'p1|2027-01-05', 10, { minutos: 400 })] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.registros.map((x) => x.colecao + ' ' + x.id).sort(), ['agua p2|2027-01-05', 'sono p1|2027-01-05']);
});

/* ---------- fotos ---------- */

test('gravar a mesma foto duas vezes deixa um arquivo', () => {
  const g = criarGoogle();
  const pedido = { chave: g.chave, acao: 'foto.gravar', id: ID, dados: jpeg(0x91), mini: jpeg(0x92, 24) };
  assert.deepEqual(g.post(pedido), { ok: true, id: ID });
  assert.deepEqual(g.post(pedido), { ok: true, id: ID });
  assert.deepEqual(g.post({ ...pedido, dados: jpeg(0x10), mini: jpeg(0x11, 24) }), { ok: true, id: ID });
  assert.deepEqual(g.arquivos(), [{ nome: ID + '.jpg', lixo: false }, { nome: ID + '_mini.jpg', lixo: false }]);
  const lida = g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'cheia' });
  assert.equal(lida.fotos[ID], jpeg(0x91), 'vale a primeira, byte por byte');
});

test('ler devolve a miniatura; sem miniatura guardada, devolve a cheia', () => {
  const g = criarGoogle();
  g.post({ chave: g.chave, acao: 'foto.gravar', id: ID, dados: jpeg(0x91), mini: jpeg(0x92, 24) });
  g.post({ chave: g.chave, acao: 'foto.gravar', id: OUTRO, dados: jpeg(0xa1) });
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID, OUTRO], tamanho: 'mini' }), { ok: true, fotos: { [ID]: jpeg(0x92, 24), [OUTRO]: jpeg(0xa1) }, faltam: [] });
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'cheia' }), { ok: true, fotos: { [ID]: jpeg(0x91) }, faltam: [] });
});

test('id que não existe vai em faltam', () => {
  const g = comDados();
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.ler', ids: ['nao-existe-1', ID, 'constructor'], tamanho: 'mini' }), { ok: true, fotos: { [ID]: jpeg(0x92, 24) }, faltam: ['nao-existe-1', 'constructor'] });
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.ler', ids: ['nao-existe-1'], tamanho: 'cheia' }), { ok: true, fotos: {}, faltam: ['nao-existe-1'] });
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.ler', ids: [], tamanho: 'mini' }), { ok: true, fotos: {}, faltam: [] });
});

test('id fora do padrão é recusado em gravar, ler e apagar', () => {
  const g = comDados();
  const antes = { arquivos: g.arquivos(), drive: g.usosDoDrive() };
  const ruins = ['curto', 'COM-MAIUSCULA-1', 'com espaco-123', '../../etc-passwd', 'com_sublinhado', 'abcdefgh.jpg', "abcdefgh' or '1", 'a'.repeat(65), 'acentuação-1', '', 12345678, null, undefined, [ID], {}];
  ruins.forEach((id) => {
    assert.equal(g.post({ chave: g.chave, acao: 'foto.gravar', id, dados: jpeg(1) }).erro, 'pedido', 'gravar ' + String(id));
    assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID, id], tamanho: 'mini' }).erro, 'pedido', 'ler ' + String(id));
    assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [id], tamanho: 'cheia' }).erro, 'pedido', 'ler cheia ' + String(id));
    assert.equal(g.post({ chave: g.chave, acao: 'foto.apagar', ids: [ID, id] }).erro, 'pedido', 'apagar ' + String(id));
  });
  [undefined, null, ID, { 0: ID }].forEach((ids) => {
    assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids, tamanho: 'mini' }).erro, 'pedido');
    assert.equal(g.post({ chave: g.chave, acao: 'foto.apagar', ids }).erro, 'pedido');
  });
  assert.deepEqual({ arquivos: g.arquivos(), drive: g.usosDoDrive() }, antes, 'pedido ruim não chega ao Drive');
});

test('mais de 8 miniaturas ou de 1 cheia por leitura é recusado', () => {
  const g = comDados();
  const ids = Array.from({ length: 9 }, (_, i) => 'foto-lote-000' + i);
  assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids, tamanho: 'mini' }).erro, 'pedido');
  assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: ids.slice(0, 8), tamanho: 'mini' }).faltam.length, 8);
  assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID, OUTRO], tamanho: 'cheia' }).erro, 'pedido');
  assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'cheia' }).ok, true);
  ['media', undefined, null, 'MINI', 1].forEach((tamanho) => {
    assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho }).erro, 'pedido');
  });
});

test('só JPEG em base64 puro é gravado', () => {
  const g = criarGoogle();
  const ruins = ['', 'AAAA', 'data:image/jpeg;base64,' + jpeg(1), jpeg(1) + '\n', jpeg(1).slice(0, -3), '/9j/não é base64', 123, null, undefined, [jpeg(1)]];
  ruins.forEach((dados) => {
    assert.equal(g.post({ chave: g.chave, acao: 'foto.gravar', id: ID, dados }).erro, 'pedido', String(dados).slice(0, 30));
  });
  ['', 'AAAA', 'data:image/jpeg;base64,' + jpeg(1), 5].forEach((mini) => {
    assert.equal(g.post({ chave: g.chave, acao: 'foto.gravar', id: ID, dados: jpeg(1), mini }).erro, 'pedido');
  });
  assert.deepEqual(g.arquivos(), [], 'miniatura ruim não deixa a cheia gravada pela metade');
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.gravar', id: ID, dados: jpeg(1), mini: null }), { ok: true, id: ID });
});

test('se o envio gravou a cheia e caiu antes da miniatura, repetir completa sem duplicar', () => {
  const g = criarGoogle();
  const pedido = { chave: g.chave, acao: 'foto.gravar', id: ID, dados: jpeg(0x91), mini: jpeg(0x92, 24) };
  g.falharAoCriar(2);
  const falhou = g.post(pedido);
  assert.equal(falhou.ok, false);
  assert.equal(falhou.erro, 'falha');
  assert.deepEqual(g.arquivos(), [{ nome: ID + '.jpg', lixo: false }]);
  assert.deepEqual(g.post(pedido), { ok: true, id: ID });
  assert.deepEqual(g.arquivos(), [{ nome: ID + '.jpg', lixo: false }, { nome: ID + '_mini.jpg', lixo: false }]);
  assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'mini' }).fotos[ID], jpeg(0x92, 24));
});

test('apagar manda a cheia e a miniatura para a lixeira, e o que está na lixeira não conta mais', () => {
  const g = comDados();
  g.post({ chave: g.chave, acao: 'foto.gravar', id: OUTRO, dados: jpeg(0xa1), mini: jpeg(0xa2, 24) });
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.apagar', ids: [ID, 'nao-existe-1'] }), { ok: true });
  assert.equal(g.arquivos().length, 4, 'nada é apagado de vez');
  assert.deepEqual(vivos(g), [OUTRO + '.jpg', OUTRO + '_mini.jpg']);
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'mini' }), { ok: true, fotos: {}, faltam: [ID] });
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'cheia' }), { ok: true, fotos: {}, faltam: [ID] });
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.apagar', ids: [ID] }), { ok: true });
  // Gravar de novo o mesmo id não ressuscita o arquivo da lixeira: cria outro.
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.gravar', id: ID, dados: jpeg(0x33) }), { ok: true, id: ID });
  assert.deepEqual(vivos(g), [ID + '.jpg', OUTRO + '.jpg', OUTRO + '_mini.jpg'].sort());
  assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'mini' }).fotos[ID], jpeg(0x33));
  assert.equal(g.post({ chave: g.chave, acao: 'foto.apagar', ids: Array.from({ length: 101 }, (_, i) => 'foto-lote-' + (1000 + i)) }).erro, 'pedido');
});

test('dois envios ao mesmo tempo que criaram dois arquivos: fica o mais antigo', () => {
  const g = criarGoogle();
  const pedido = { chave: g.chave, acao: 'foto.gravar', id: ID, dados: jpeg(0x91) };
  g.post(pedido);
  g.porArquivo(ID + '.jpg', jpeg(0x77));
  assert.equal(vivos(g).length, 2);
  assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'cheia' }).fotos[ID], jpeg(0x91), 'a leitura escolhe sempre o mesmo');
  assert.deepEqual(g.post(pedido), { ok: true, id: ID });
  assert.deepEqual(g.arquivos(), [{ nome: ID + '.jpg', lixo: false }, { nome: ID + '.jpg', lixo: true }]);
  assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'cheia' }).fotos[ID], jpeg(0x91));
});

test('foto não pede a trava; a trava protege só a planilha', () => {
  const g = criarGoogle();
  const antes = g.travas();
  g.post({ chave: g.chave, acao: 'foto.gravar', id: ID, dados: jpeg(0x91), mini: jpeg(0x92, 24) });
  g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'mini' });
  g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'cheia' });
  g.post({ chave: g.chave, acao: 'foto.apagar', ids: [ID] });
  assert.equal(g.travas(), antes);
  const drive = g.usosDoDrive();
  g.post({ chave: g.chave, desde: 0, mudancas: [reg('agua', 'p1|2027-01-05', 100, { ml: 500 })] });
  assert.equal(g.travas(), antes + 1);
  assert.equal(g.usosDoDrive(), drive, 'trocar registros não toca no Drive');
  assert.deepEqual(g.violacoes(), []);
});

test('ação desconhecida é pedido ruim', () => {
  const g = comDados();
  ['foto.sumir', 'constructor', '', 0, null, {}].forEach((acao) => {
    assert.equal(g.post({ chave: g.chave, acao, desde: 0 }).erro, 'pedido', String(acao));
  });
});

/* ---------- instalação ---------- */

test('configurar rodado duas vezes mantém chave, pasta e dados', () => {
  const g = comDados();
  const antes = { chave: g.chave, pastas: g.pastas(), linhas: g.linhas(), arquivos: g.arquivos() };
  assert.match(antes.chave, /^[0-9a-f]{64}$/);
  assert.deepEqual(antes.pastas.map((p) => [p.nome, p.lixo]), [['Maceió 2027 - fotos', false]]);
  assert.equal(g.rodar('configurar'), antes.chave);
  g.rodar('configurar');
  assert.deepEqual({ chave: g.chave, pastas: g.pastas(), linhas: g.linhas(), arquivos: g.arquivos() }, antes);
  assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'cheia' }).fotos[ID], jpeg(0x91));
});

test('configurar mostra a chave e o próximo passo', () => {
  const g = criarGoogle();
  const texto = g.registro().join('\n');
  assert.ok(texto.includes(g.chave));
  assert.match(texto, /Chave de acesso/);
  assert.match(texto, /Próximo passo: Implantar > Nova implantação/);
  assert.match(texto, /Qualquer pessoa/);
});

test('trocarChave invalida a chave antiga e mantém pasta e fotos', () => {
  const g = comDados();
  const antiga = g.chave;
  const pasta = g.pastas();
  const nova = g.rodar('trocarChave');
  assert.notEqual(nova, antiga);
  assert.equal(g.chave, nova);
  assert.deepEqual(g.post({ chave: antiga, desde: 0 }), CHAVE_RECUSADA);
  assert.deepEqual(g.post({ chave: antiga, acao: 'foto.ler', ids: [ID], tamanho: 'mini' }), CHAVE_RECUSADA);
  assert.equal(g.post({ chave: nova, desde: 0 }).registros.length, 1);
  assert.equal(g.post({ chave: nova, acao: 'foto.ler', ids: [ID], tamanho: 'mini' }).fotos[ID], jpeg(0x92, 24));
  assert.deepEqual(g.pastas(), pasta);
});

test('pasta das fotos na lixeira: nada é gravado lá, e configurar a traz de volta', () => {
  const g = comDados();
  g.jogarPastaFora();
  const r = g.post({ chave: g.chave, acao: 'foto.gravar', id: OUTRO, dados: jpeg(0xa1) });
  assert.equal(r.erro, 'falha');
  assert.match(r.detalhe, /lixeira/);
  assert.equal(g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'mini' }).erro, 'falha');
  assert.equal(g.arquivos().length, 2);
  g.rodar('configurar');
  assert.deepEqual(g.pastas().map((p) => p.lixo), [false]);
  assert.deepEqual(g.post({ chave: g.chave, acao: 'foto.gravar', id: OUTRO, dados: jpeg(0xa1) }), { ok: true, id: OUTRO });
});

test('o script nunca mexe no compartilhamento', () => {
  const g = comDados();
  g.post({ chave: g.chave, acao: 'foto.ler', ids: [ID], tamanho: 'mini' });
  g.post({ chave: g.chave, acao: 'foto.apagar', ids: [ID] });
  g.rodar('trocarChave');
  assert.deepEqual(g.violacoes(), []);
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Codigo.gs'), 'utf8');
  assert.doesNotMatch(fonte, /setSharing|addEditor|addViewer|addCommenter|setOwner|Access\.|Permission\./);
});

/* ---------- servidor de teste ---------- */

function pedir(porta, caminho) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: porta, path: caminho, agent: false }, (res) => {
      let corpo = '';
      res.setEncoding('utf8');
      res.on('data', (parte) => { corpo += parte; });
      res.on('end', () => resolve({ status: res.statusCode, cabecalhos: res.headers, corpo }));
    }).on('error', reject);
  });
}

test('servidor entrega os arquivos do projeto sem cache e recusa o que está fora', async (t) => {
  const s = await iniciar({ porta: 0 });
  t.after(() => s.parar());
  const pacote = await pedir(s.porta, '/package.json');
  assert.equal(pacote.status, 200);
  assert.match(pacote.cabecalhos['content-type'], /^application\/json/);
  assert.equal(pacote.cabecalhos['cache-control'], 'no-store');
  assert.equal(JSON.parse(pacote.corpo).name, 'maceio-2027');
  const script = await pedir(s.porta, '/apps-script/Codigo.gs?v=2');
  assert.equal(script.status, 200);
  assert.match(script.cabecalhos['content-type'], /^text\/plain/);
  assert.equal((await pedir(s.porta, '/nao-existe.js')).status, 404);
  const fora = ['/../package.json', '/..%2f..%2f..%2fWindows%2fwin.ini', '/%2e%2e/%2e%2e/x.txt', '/..%5c..%5cx.txt', '/apps-script/..%2f..%2f..%2fx.txt', '/.gitignore', '/.git/HEAD', '/docs/%00.js', '/%E0%A4%A'];
  for (const caminho of fora) {
    const r = await pedir(s.porta, caminho);
    assert.ok([400, 403, 404].includes(r.status), caminho + ' → ' + r.status);
    assert.doesNotMatch(r.corpo, /gerador\/local|\[extensions\]|ref: refs/);
  }
  assert.equal((await pedir(s.porta, '/..%2f..%2f..%2fWindows%2fwin.ini')).status, 403);
  assert.equal((await pedir(s.porta, '/.gitignore')).status, 403);
});

test('servidor faz o papel do Apps Script em /exec', async (t) => {
  const s = await iniciar({ porta: 0 });
  t.after(() => s.parar());
  const base = 'http://127.0.0.1:' + s.porta;
  const exec = (corpo) => fetch(base + '/exec', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corpo) });
  const { chave } = await (await fetch(base + '/teste/chave')).json();
  assert.match(chave, /^[0-9a-f]{64}$/);
  assert.deepEqual(await (await fetch(base + '/exec')).json(), { ok: true, app: 'maceio-2027' });
  assert.deepEqual(await (await exec({ chave: 'errada', desde: 0 })).json(), CHAVE_RECUSADA);
  const resposta = await exec({ chave, desde: 0, mudancas: [reg('agua', 'p1|2027-01-05', 100, { ml: 500 })] });
  assert.equal(resposta.headers.get('access-control-allow-origin'), '*');
  assert.equal((await resposta.json()).registros.length, 1);

  // A foto é gravada, mas a resposta se perde: o celular manda de novo e continua havendo uma só.
  assert.deepEqual(await (await fetch(base + '/teste/perder-resposta?n=1', { method: 'POST' })).json(), { ok: true, n: 1 });
  const foto = { chave, acao: 'foto.gravar', id: ID, dados: jpeg(0x91), mini: jpeg(0x92, 24) };
  await assert.rejects(exec(foto));
  const esperado = [{ nome: ID + '.jpg', lixo: false }, { nome: ID + '_mini.jpg', lixo: false }];
  assert.deepEqual((await (await fetch(base + '/teste/arquivos')).json()).arquivos, esperado);
  assert.deepEqual(await (await exec(foto)).json(), { ok: true, id: ID });
  assert.deepEqual((await (await fetch(base + '/teste/arquivos')).json()).arquivos, esperado);
});
