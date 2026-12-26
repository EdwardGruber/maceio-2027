const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// O gerador é módulo ES; nenhum teste daqui chama o agy de verdade.
const carregar = () => import('../gerador/gerar.mjs');

const JPEG = (marca) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(String(marca))]);
const FOTO = JPEG('antes');
const ID_A = '11111111-1111-4111-8111-111111111111';
const ID_SUB = '22222222-2222-4222-8222-222222222222';
const ID_ALHEIO = '99999999-9999-4999-8999-999999999999';

/* ---------- uma pasta ~/.gemini/antigravity-cli de mentira ---------- */

function casaFalsa(t) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-gerador-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const cerebro = path.join(raiz, 'brain');
  ['brain', 'conversations', 'presence', 'cache', 'log'].forEach((p) => fs.mkdirSync(path.join(raiz, p)));
  // Conversa de outra coisa, que já estava lá: não pode ser tocada.
  fs.mkdirSync(path.join(cerebro, ID_ALHEIO));
  fs.writeFileSync(path.join(cerebro, ID_ALHEIO, 'meta_1.jpg'), JPEG('alheia'));
  fs.writeFileSync(path.join(raiz, 'conversations', ID_ALHEIO + '.db'), 'alheia');
  fs.writeFileSync(path.join(raiz, 'presence', ID_ALHEIO + '.lock'), '');
  fs.writeFileSync(path.join(raiz, 'cache', 'last_conversations.json'), '{}');
  fs.writeFileSync(path.join(raiz, 'conversation_summaries.db'), 'resumos');
  return { raiz, cerebro };
}

const alheioIntacto = ({ raiz, cerebro }) => {
  assert.ok(fs.existsSync(path.join(cerebro, ID_ALHEIO, 'meta_1.jpg')));
  assert.ok(fs.existsSync(path.join(raiz, 'conversations', ID_ALHEIO + '.db')));
  assert.ok(fs.existsSync(path.join(raiz, 'presence', ID_ALHEIO + '.lock')));
  assert.ok(fs.existsSync(path.join(raiz, 'conversation_summaries.db')));
  assert.ok(fs.existsSync(path.join(raiz, 'cache', 'last_conversations.json')));
};

/* O que o agy deixa numa conversa, como visto na máquina: pasta, banco, trava e a conversa do subagente. */
function agyFalso(casa, { imagens = [['meta_1798299648821.jpg', JPEG('meta'), 1000]], id = ID_A, resposta = {}, chamadas = [] } = {}) {
  return async (pedido) => {
    chamadas.push({ ...pedido, arquivos: fs.readdirSync(pedido.pasta), foto: fs.readFileSync(path.join(pedido.pasta, fs.readdirSync(pedido.pasta)[0])) });
    const conversa = path.join(casa.cerebro, id);
    fs.mkdirSync(path.join(conversa, '.system_generated', 'subagents'), { recursive: true });
    fs.writeFileSync(path.join(conversa, '.system_generated', 'subagents', ID_SUB + '.json'), JSON.stringify({ conversationId: ID_SUB }));
    fs.mkdirSync(path.join(casa.cerebro, ID_SUB, 'scratch'), { recursive: true });
    [id, ID_SUB].forEach((c) => fs.writeFileSync(path.join(casa.raiz, 'conversations', c + '.db'), 'x'));
    fs.writeFileSync(path.join(casa.raiz, 'presence', id + '.lock'), '');
    imagens.forEach(([nome, bytes, quando]) => {
      fs.writeFileSync(path.join(conversa, nome), bytes);
      fs.utimesSync(path.join(conversa, nome), quando, quando);
    });
    return { stdout: JSON.stringify({ conversation_id: id, status: 'SUCCESS', response: 'OK\n' }), stderr: '', codigo: 0, ...resposta };
  };
}

const conversaSumiu = ({ raiz, cerebro }) => {
  [ID_A, ID_SUB].forEach((id) => {
    assert.ok(!fs.existsSync(path.join(cerebro, id)), 'pasta ' + id);
    assert.ok(!fs.existsSync(path.join(raiz, 'conversations', id + '.db')), 'banco ' + id);
  });
  assert.ok(!fs.existsSync(path.join(raiz, 'presence', ID_A + '.lock')));
};

/* ---------- fila ---------- */

const pedido = (pessoa, criadoEm, extra = {}) => ({
  id: `${pessoa}|${criadoEm}`, atualizadoEm: criadoEm, pessoa, criadoEm, foto: `antes-${pessoa}-${criadoEm}`,
  objetivo: 'definir', altura: 178, kg: 82, meses: 7, observacao: '', ...extra,
});
const estadoCom = (colecoes) => ({ pessoas: {}, pedidos: {}, metas: {}, escolhas: {}, ...colecoes });
const porId = (...registros) => Object.fromEntries(registros.map((r) => [r.id, r]));

test('fila: o pedido mais novo de cada pessoa, sem meta pronta e sem escolha', async () => {
  const { filaDe } = await carregar();
  const estado = estadoCom({
    pedidos: porId(pedido('p1', 100), pedido('p1', 300), pedido('p1', 200), pedido('p2', 150)),
  });
  assert.deepEqual(filaDe(estado).map((p) => p.id), ['p1|300', 'p2|150']);
  assert.deepEqual(filaDe({}), []);
});

test('fila: meta que falhou continua; pronta, escolhida ou excluída sai', async () => {
  const { filaDe } = await carregar();
  const ids = (colecoes) => filaDe(estadoCom({ pedidos: porId(pedido('p1', 100), pedido('p2', 200)), ...colecoes })).map((p) => p.id);

  assert.deepEqual(ids({ metas: porId({ id: 'p1|100', atualizadoEm: 5, pessoa: 'p1', situacao: 'falhou' }) }), ['p1|100', 'p2|200']);
  assert.deepEqual(ids({ metas: porId({ id: 'p1|100', atualizadoEm: 5, pessoa: 'p1', situacao: 'pronta', foto: 'meta-abcdef12' }) }), ['p2|200']);
  assert.deepEqual(ids({ metas: porId({ id: 'p1|100', atualizadoEm: 5, pessoa: 'p1', situacao: 'pronta', excluido: true }) }), ['p1|100', 'p2|200']);
  assert.deepEqual(ids({ escolhas: porId({ id: 'p2', atualizadoEm: 5, pessoa: 'p2', meta: 'p2|200' }) }), ['p1|100']);
  assert.deepEqual(ids({ escolhas: porId({ id: 'p2', atualizadoEm: 5, pessoa: 'p2', excluido: true }) }), ['p1|100', 'p2|200']);
});

test('fila: pedido antigo sem meta não volta quando o mais novo já está pronto; pedido excluído não conta', async () => {
  const { filaDe } = await carregar();
  const pronto = estadoCom({
    pedidos: porId(pedido('p1', 100), pedido('p1', 300)),
    metas: porId({ id: 'p1|300', atualizadoEm: 5, pessoa: 'p1', situacao: 'pronta', foto: 'meta-abcdef12' }),
  });
  assert.deepEqual(filaDe(pronto), []);
  const excluido = estadoCom({ pedidos: porId(pedido('p1', 100), pedido('p1', 300, { excluido: true })) });
  assert.deepEqual(filaDe(excluido).map((p) => p.id), ['p1|100']);
});

/* ---------- gerar a imagem ---------- */

test('imagem: a foto vai com nome neutro para uma pasta própria, e a instrução manda usar a ferramenta uma vez', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  const chamadas = [];
  const imagem = await gerarImagem({ foto: FOTO, prompt: 'TEXTO DO PROMPT "com aspas"\nsegunda linha', executar: agyFalso(casa, { chamadas }), pastaCerebro: casa.cerebro });

  assert.deepEqual(imagem, JPEG('meta'));
  assert.equal(chamadas.length, 1);
  const [c] = chamadas;
  assert.deepEqual(c.arquivos, ['foto.jpg']);
  assert.deepEqual(c.foto, FOTO);
  assert.match(c.instrucao, /exactly once/);
  assert.match(c.instrucao, /foto\.jpg/);
  assert.match(c.instrucao, /ImageName: meta/);
  assert.match(c.instrucao, /Do not run terminal commands/);
  assert.ok(c.instrucao.endsWith('TEXTO DO PROMPT "com aspas"\nsegunda linha'));
  assert.ok(c.tempoMaximo > 0);
});

test('imagem: com várias, vale a mais recente', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  const imagens = [['meta_zz.jpg', JPEG('primeira'), 1000], ['meta_aa.jpg', JPEG('segunda'), 2000], ['outra_coisa.jpg', JPEG('nada'), 3000]];
  const imagem = await gerarImagem({ foto: FOTO, prompt: 'p', executar: agyFalso(casa, { imagens }), pastaCerebro: casa.cerebro });
  assert.deepEqual(imagem, JPEG('segunda'));
});

test('imagem: a pasta temporária e a conversa somem com sucesso; o resto fica', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  const chamadas = [];
  await gerarImagem({ foto: FOTO, prompt: 'p', executar: agyFalso(casa, { chamadas }), pastaCerebro: casa.cerebro });
  assert.ok(!fs.existsSync(chamadas[0].pasta));
  conversaSumiu(casa);
  alheioIntacto(casa);
});

test('imagem: SUCCESS sem arquivo é falha, com motivo, e a limpeza acontece do mesmo jeito', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  const chamadas = [];
  await assert.rejects(
    gerarImagem({ foto: FOTO, prompt: 'p', executar: agyFalso(casa, { imagens: [], chamadas }), pastaCerebro: casa.cerebro }),
    (erro) => { assert.match(erro.motivo, /não devolveu imagem/); return true; },
  );
  assert.ok(!fs.existsSync(chamadas[0].pasta));
  conversaSumiu(casa);
  alheioIntacto(casa);
});

test('imagem: arquivo que não é JPEG não serve', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  const imagens = [['meta_1.jpg', Buffer.from('<html>erro</html>'), 1000]];
  await assert.rejects(
    gerarImagem({ foto: FOTO, prompt: 'p', executar: agyFalso(casa, { imagens }), pastaCerebro: casa.cerebro }),
    (erro) => { assert.match(erro.motivo, /não devolveu imagem/); return true; },
  );
});

test('imagem: a própria foto de volta não é meta', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  await assert.rejects(
    gerarImagem({ foto: FOTO, prompt: 'p', executar: agyFalso(casa, { imagens: [['meta_1.jpg', FOTO, 1000]] }), pastaCerebro: casa.cerebro }),
    (erro) => { assert.match(erro.motivo, /não devolveu imagem/); return true; },
  );
  conversaSumiu(casa);
});

test('imagem: o motivo da falha sai em português de gente', async (t) => {
  const { gerarImagem } = await carregar();
  const casos = [
    [{ stdout: '', stderr: 'Error: You are not logged into Antigravity.', codigo: 1 }, /login/],
    [{ stdout: JSON.stringify({ conversation_id: ID_A, status: 'ERROR', error: 'RESOURCE_EXHAUSTED: quota exceeded for image generation' }) }, /cota/],
    [{ stdout: '', stderr: '', esgotou: true }, /[Dd]emorou/],
    [{ stdout: JSON.stringify({ conversation_id: ID_A, status: 'SUCCESS', response: 'I cannot generate this image because it violates the safety policy.' }) }, /recusou/],
    [{ stdout: JSON.stringify({ conversation_id: ID_A, status: 'SUCCESS', response: "Sorry, I couldn't generate the image." }) }, /recusou/],
    [{ stdout: JSON.stringify({ conversation_id: ID_A, status: 'SUCCESS', response: 'OK, the new design in the photo is ready.' }) }, /não devolveu imagem/],
    [{ stdout: 'texto que não é JSON', codigo: 0 }, /não devolveu imagem/],
  ];
  for (const [resposta, esperado] of casos) {
    const casa = casaFalsa(t);
    await assert.rejects(
      gerarImagem({ foto: FOTO, prompt: 'p', executar: agyFalso(casa, { imagens: [], resposta }), pastaCerebro: casa.cerebro }),
      (erro) => { assert.match(erro.motivo, esperado); assert.ok(erro.motivo.length < 160); return true; },
    );
  }
});

/* Visto na máquina em 2026-12-26: o agy responde só "OK", e o erro 429 fica no registro da conversa. */
test('imagem: cota esgotada é reconhecida no registro da conversa, com a hora em que volta', async (t) => {
  const { gerarImagem } = await carregar();
  const com = async (dono, linha) => {
    const casa = casaFalsa(t);
    const base = agyFalso(casa, { imagens: [] });
    const executar = async (o) => {
      const r = await base(o);
      const logs = path.join(casa.cerebro, dono, '.system_generated', 'logs');
      fs.mkdirSync(logs, { recursive: true });
      fs.writeFileSync(path.join(logs, 'transcript.jsonl'), JSON.stringify({ content: linha }) + '\n');
      return r;
    };
    let motivo = '';
    await assert.rejects(gerarImagem({ foto: FOTO, prompt: 'p', executar, pastaCerebro: casa.cerebro }), (erro) => { motivo = erro.motivo; return true; });
    conversaSumiu(casa);
    return motivo;
  };
  assert.match(await com(ID_A, 'HTTP 429 RESOURCE_EXHAUSTED: capacity exhausted; quota resets after 3h43m0s'), /cota.*Volta em cerca de 3h43/);
  assert.match(await com(ID_SUB, 'transport error (ResourceExhausted, HTTP 429): Your quota will reset after 3h42m54s.'), /cota.*Volta em cerca de 3h42/);
  assert.match(await com(ID_SUB, 'HTTP 429 RESOURCE_EXHAUSTED, quota resets in ~42m'), /cota.*Volta em cerca de 42 min/);
  assert.match(await com(ID_SUB, 'HTTP 429 RESOURCE_EXHAUSTED'), /cota.*mais tarde/);
  assert.match(await com(ID_A, 'nada de especial'), /não devolveu imagem/);
});

test('imagem: sem o agy no PC, diz isso e apaga a pasta temporária', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  let pasta;
  const executar = async (pedido) => { pasta = pedido.pasta; throw Object.assign(new Error('spawn agy ENOENT'), { code: 'ENOENT' }); };
  await assert.rejects(
    gerarImagem({ foto: FOTO, prompt: 'p', executar, pastaCerebro: casa.cerebro }),
    (erro) => { assert.match(erro.motivo, /Antigravity/); return true; },
  );
  assert.ok(pasta && !fs.existsSync(pasta));
  alheioIntacto(casa);
});

test('limpeza: id que não é UUID, ou de conversa que já existia, não apaga nada', async (t) => {
  const { gerarImagem } = await carregar();
  for (const id of ['..', '.', '../conversations', ID_ALHEIO, ID_ALHEIO.toUpperCase(), '']) {
    const casa = casaFalsa(t);
    const executar = async () => ({ stdout: JSON.stringify({ conversation_id: id, status: 'SUCCESS', response: 'OK' }), stderr: '' });
    // Nem apaga, nem aproveita imagem de conversa que não é a desta chamada.
    await assert.rejects(gerarImagem({ foto: FOTO, prompt: 'p', executar, pastaCerebro: casa.cerebro, avisar: () => {} }), JSON.stringify(id));
    alheioIntacto(casa);
    assert.ok(fs.existsSync(casa.cerebro));
  }
});

test('limpeza: subagente que não nasceu nesta chamada, ou com nome estranho, fica', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  const base = agyFalso(casa);
  const executar = async (pedido) => {
    const resposta = await base(pedido);
    const lista = path.join(casa.cerebro, ID_A, '.system_generated', 'subagents');
    fs.writeFileSync(path.join(lista, ID_ALHEIO + '.json'), JSON.stringify({ conversationId: ID_ALHEIO }));
    fs.writeFileSync(path.join(lista, 'x.json'), JSON.stringify({ conversationId: '..' }));
    fs.writeFileSync(path.join(lista, 'ruim.json'), '{');
    return resposta;
  };
  await gerarImagem({ foto: FOTO, prompt: 'p', executar, pastaCerebro: casa.cerebro });
  conversaSumiu(casa);
  alheioIntacto(casa);
});

test('limpeza: sem id na resposta (tempo esgotado), acha a conversa pela pasta de trabalho', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  const base = agyFalso(casa);
  const executar = async (pedido) => {
    await base(pedido);
    const mapa = { 'C:\\outra\\pasta': ID_ALHEIO, [pedido.pasta.toUpperCase()]: ID_A };
    fs.writeFileSync(path.join(casa.raiz, 'cache', 'last_conversations.json'), JSON.stringify(mapa));
    return { stdout: '', stderr: '', esgotou: true };
  };
  await assert.rejects(gerarImagem({ foto: FOTO, prompt: 'p', executar, pastaCerebro: casa.cerebro }), (erro) => /[Dd]emorou/.test(erro.motivo));
  conversaSumiu(casa);
  alheioIntacto(casa);
});

test('limpeza: o que não deu para atribuir a esta conversa é avisado, não apagado', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  const avisos = [];
  const executar = async () => ({ stdout: '', stderr: '', esgotou: true });
  await assert.rejects(gerarImagem({ foto: FOTO, prompt: 'p', executar, pastaCerebro: casa.cerebro, avisar: (a) => avisos.push(a) }));
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /conversa/);
  alheioIntacto(casa);
});

test('agy: procura primeiro na pasta de instalação, depois no PATH', async () => {
  const { acharAgy } = await carregar();
  const instalado = path.join('C:\\Local', 'agy', 'bin', 'agy.exe');
  const noPath = path.join('D:\\ferramentas', 'agy.exe');
  const ambiente = { LOCALAPPDATA: 'C:\\Local', PATH: ['C:\\Windows', 'D:\\ferramentas'].join(path.delimiter) };
  assert.equal(acharAgy({ ambiente, existe: () => true, windows: true }), instalado);
  assert.equal(acharAgy({ ambiente, existe: (c) => c === noPath, windows: true }), noPath);
  assert.equal(acharAgy({ ambiente, existe: () => false, windows: true }), null);
  assert.equal(acharAgy({ ambiente: { PATH: '/usr/bin' }, existe: (c) => c === path.join('/usr/bin', 'agy'), windows: false }), path.join('/usr/bin', 'agy'));
});

/* ---------- a planilha de mentira ---------- */

function planilhaFalsa({ registros = [], fotos = {}, chave = 'chave-de-teste-0123456789' } = {}) {
  const p = { chave, registros: registros.map((r) => ({ ...r })), fotos: { ...fotos }, pedidos: [], apagadas: [], gravados: [], seq: registros.length };
  p.buscar = async (url, opcoes) => {
    assert.equal(url, 'https://script.google.com/macros/s/teste/exec');
    assert.equal(opcoes.method, 'POST');
    assert.equal(opcoes.headers['Content-Type'], 'text/plain;charset=utf-8');
    const corpo = JSON.parse(opcoes.body);
    p.pedidos.push(corpo);
    const responder = (dados) => ({ ok: true, json: async () => dados });
    if (corpo.chave !== p.chave) return responder({ ok: false, erro: 'chave' });
    if (corpo.acao === 'foto.ler') {
      const achadas = {}; const faltam = [];
      corpo.ids.forEach((id) => { if (p.fotos[id]) achadas[id] = p.fotos[id]; else faltam.push(id); });
      return responder({ ok: true, fotos: achadas, faltam });
    }
    if (corpo.acao === 'foto.gravar') {
      if (!/^[a-z0-9-]{8,64}$/.test(corpo.id)) return responder({ ok: false, erro: 'pedido' });
      if (p.falharGravacao) return responder({ ok: false, erro: 'falha' });
      p.fotos[corpo.id] = corpo.dados;
      return responder({ ok: true, id: corpo.id });
    }
    if (corpo.acao === 'foto.apagar') { p.apagadas.push(...corpo.ids); return responder({ ok: true }); }
    if (corpo.acao) return responder({ ok: false, erro: 'pedido' });
    p.gravados.push(...(corpo.mudancas || []));
    (corpo.mudancas || []).forEach((m) => {
      const i = p.registros.findIndex((r) => r.colecao === m.colecao && r.id === m.id);
      if (i >= 0 && p.registros[i].atualizadoEm >= m.atualizadoEm) return;
      if (i >= 0) p.registros.splice(i, 1);
      p.registros.push({ colecao: m.colecao, id: m.id, atualizadoEm: m.atualizadoEm, dados: m.dados });
      p.seq += 1;
    });
    return responder({ ok: true, seq: p.seq, registros: corpo.desde === 0 ? p.registros : [] });
  };
  p.meta = (id) => (p.registros.find((r) => r.colecao === 'metas' && r.id === id) || {}).dados;
  p.estado = () => {
    const estado = {};
    p.registros.forEach((r) => { (estado[r.colecao] = estado[r.colecao] || {})[r.id] = r.dados; });
    return estado;
  };
  return p;
}

const remoto = (colecao, dados) => ({ colecao, id: dados.id, atualizadoEm: dados.atualizadoEm, dados });
const URL_TESTE = 'https://script.google.com/macros/s/teste/exec';
const doisPedidos = () => [
  remoto('pessoas', { id: 'p1', atualizadoEm: 1, nome: 'Fulana', altura: 165, objetivo: 'postura' }),
  remoto('pedidos', pedido('p1', 100, { objetivo: 'postura', observacao: 'ombros para trás' })),
  remoto('pedidos', pedido('p2', 200)),
];
const fotosDosPedidos = () => ({ 'antes-p1-100': FOTO.toString('base64'), 'antes-p2-200': JPEG('antes2').toString('base64') });

test('rodar: baixa a foto, gera, envia a imagem e só depois grava a meta', async () => {
  const { rodar } = await carregar();
  const planilha = planilhaFalsa({ registros: doisPedidos(), fotos: fotosDosPedidos() });
  const gerados = [];
  const linhas = [];
  const gerar = async ({ foto, prompt }) => { gerados.push({ foto, prompt }); return JPEG('meta' + gerados.length); };
  const antes = Date.now();
  const resumo = await rodar({ url: URL_TESTE, chave: planilha.chave, buscar: planilha.buscar, gerar, registrar: (l) => linhas.push(l) });

  assert.deepEqual(resumo, { fila: 2, prontas: 2, falhas: 0 });
  assert.deepEqual(gerados[0].foto, FOTO);
  assert.match(gerados[0].prompt, /postura/);
  assert.ok(gerados[0].prompt.includes('"ombros para trás"'));
  assert.match(gerados[0].prompt, /mesma roupa/);

  const meta = planilha.meta('p1|100');
  assert.equal(meta.id, 'p1|100');
  assert.equal(meta.pessoa, 'p1');
  assert.equal(meta.situacao, 'pronta');
  assert.equal(meta.origem, 'gerador');
  assert.match(meta.foto, /^meta-[a-z0-9]{12,40}$/);
  assert.ok(meta.atualizadoEm >= antes);
  assert.equal(planilha.fotos[meta.foto], JPEG('meta1').toString('base64'));
  assert.notEqual(planilha.meta('p2|200').foto, meta.foto);

  const acoes = planilha.pedidos.map((c) => c.acao || (c.mudancas.length ? 'gravar:' + c.mudancas.map((m) => m.colecao).join() : 'ler'));
  assert.deepEqual(acoes, ['ler', 'foto.ler', 'foto.gravar', 'gravar:metas', 'foto.ler', 'foto.gravar', 'gravar:metas']);
  const envio = planilha.pedidos.find((c) => c.acao === 'foto.gravar');
  assert.ok(!('mini' in envio), 'sem miniatura: o script devolve a cheia');
  assert.deepEqual(planilha.pedidos.find((c) => c.acao === 'foto.ler'), { chave: planilha.chave, acao: 'foto.ler', ids: ['antes-p1-100'], tamanho: 'cheia' });
  const mudanca = planilha.pedidos[3].mudancas[0];
  assert.deepEqual(mudanca, { colecao: 'metas', id: 'p1|100', atualizadoEm: meta.atualizadoEm, excluido: false, dados: meta });

  assert.ok(linhas.length >= 4);
  assert.ok(linhas.some((l) => l.includes('Fulana')));
  linhas.forEach((l) => { assert.ok(!l.includes(planilha.chave)); assert.ok(!l.includes('script.google.com')); });
});

test('rodar: falha vira meta "falhou" com motivo, a fila continua inteira e o próximo é gerado', async () => {
  const { rodar, filaDe } = await carregar();
  const planilha = planilhaFalsa({ registros: doisPedidos(), fotos: fotosDosPedidos() });
  const linhas = [];
  let vez = 0;
  const gerar = async () => {
    vez += 1;
    if (vez === 1) throw Object.assign(new Error('x'), { motivo: 'A cota de imagens do Google acabou por agora.' });
    return JPEG('meta');
  };
  const resumo = await rodar({ url: URL_TESTE, chave: planilha.chave, buscar: planilha.buscar, gerar, registrar: (l) => linhas.push(l) });

  assert.deepEqual(resumo, { fila: 2, prontas: 1, falhas: 1 });
  const falhou = planilha.meta('p1|100');
  assert.equal(falhou.situacao, 'falhou');
  assert.equal(falhou.motivo, 'A cota de imagens do Google acabou por agora.');
  assert.equal(falhou.origem, 'gerador');
  assert.equal(falhou.pessoa, 'p1');
  assert.ok(!falhou.foto);
  assert.equal(planilha.meta('p2|200').situacao, 'pronta');
  assert.ok(linhas.some((l) => l.includes('cota')));

  // Nada apagado: os pedidos e as fotos de antes seguem lá, e o que falhou volta na próxima rodada.
  assert.ok(planilha.pedidos.every((c) => c.acao !== 'foto.apagar'));
  assert.ok(planilha.pedidos.every((c) => (c.mudancas || []).every((m) => m.colecao === 'metas' && !m.excluido)));
  assert.ok(planilha.fotos['antes-p1-100']);
  assert.deepEqual(filaDe(planilha.estado()).map((p) => p.id), ['p1|100']);
});

test('rodar: erro sem motivo conhecido não vaza detalhe técnico para o app', async () => {
  const { rodar } = await carregar();
  const planilha = planilhaFalsa({ registros: doisPedidos().slice(0, 2), fotos: fotosDosPedidos() });
  const gerar = async () => { throw new TypeError('Cannot read properties of undefined (C:\\caminho\\interno)'); };
  await rodar({ url: URL_TESTE, chave: planilha.chave, buscar: planilha.buscar, gerar, registrar: () => {} });
  const meta = planilha.meta('p1|100');
  assert.equal(meta.situacao, 'falhou');
  assert.ok(meta.motivo.length > 10);
  assert.doesNotMatch(meta.motivo, /undefined|caminho/);
});

test('rodar: o registro novo vence o "falhou" anterior, mesmo com o relógio atrasado', async () => {
  const { rodar } = await carregar();
  const futuro = Date.now() + 5e9;
  const registros = [...doisPedidos().slice(0, 2), remoto('metas', { id: 'p1|100', atualizadoEm: futuro, pessoa: 'p1', situacao: 'falhou', foto: '', motivo: 'antes', origem: 'gerador' })];
  const planilha = planilhaFalsa({ registros, fotos: fotosDosPedidos() });
  await rodar({ url: URL_TESTE, chave: planilha.chave, buscar: planilha.buscar, gerar: async () => JPEG('meta'), registrar: () => {} });
  const meta = planilha.meta('p1|100');
  assert.equal(meta.situacao, 'pronta');
  assert.equal(meta.atualizadoEm, futuro + 1);

  // Falhar de novo também atualiza o motivo.
  const outra = planilhaFalsa({ registros, fotos: fotosDosPedidos() });
  await rodar({ url: URL_TESTE, chave: outra.chave, buscar: outra.buscar, gerar: async () => { throw Object.assign(new Error('x'), { motivo: 'novo motivo' }); }, registrar: () => {} });
  assert.equal(outra.meta('p1|100').motivo, 'novo motivo');
  assert.equal(outra.meta('p1|100').atualizadoEm, futuro + 1);
});

test('rodar: foto de antes que ainda não chegou à planilha vira falha explicada, sem gerar', async () => {
  const { rodar } = await carregar();
  const planilha = planilhaFalsa({ registros: doisPedidos().slice(0, 2), fotos: {} });
  let gerou = false;
  const resumo = await rodar({ url: URL_TESTE, chave: planilha.chave, buscar: planilha.buscar, gerar: async () => { gerou = true; return JPEG('m'); }, registrar: () => {} });
  assert.equal(gerou, false);
  assert.deepEqual(resumo, { fila: 1, prontas: 0, falhas: 1 });
  assert.match(planilha.meta('p1|100').motivo, /foto/);
});

test('rodar: se o envio da imagem falha, a meta fica como "falhou"', async () => {
  const { rodar } = await carregar();
  const planilha = planilhaFalsa({ registros: doisPedidos().slice(0, 2), fotos: fotosDosPedidos() });
  planilha.falharGravacao = true;
  const resumo = await rodar({ url: URL_TESTE, chave: planilha.chave, buscar: planilha.buscar, gerar: async () => JPEG('m'), registrar: () => {} });
  assert.deepEqual(resumo, { fila: 1, prontas: 0, falhas: 1 });
  assert.equal(planilha.meta('p1|100').situacao, 'falhou');
  assert.match(planilha.meta('p1|100').motivo, /planilha/);
});

test('rodar: chave recusada para tudo e avisa quem chamou', async () => {
  const { rodar } = await carregar();
  const planilha = planilhaFalsa({ registros: doisPedidos(), fotos: fotosDosPedidos() });
  let gerou = false;
  await assert.rejects(
    rodar({ url: URL_TESTE, chave: 'chave-errada', buscar: planilha.buscar, gerar: async () => { gerou = true; }, registrar: () => {} }),
    (erro) => erro.codigo === 'chave',
  );
  assert.equal(gerou, false);
  assert.equal(planilha.pedidos.length, 1);
});

test('rodar: sem internet, diz isso em vez de estourar', async () => {
  const { rodar } = await carregar();
  const buscar = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(
    rodar({ url: URL_TESTE, chave: 'c', buscar, gerar: async () => {}, registrar: () => {} }),
    (erro) => erro.codigo === 'rede' && /internet/.test(erro.motivo),
  );
});

test('rodar: fila vazia não gera nada', async () => {
  const { rodar } = await carregar();
  const planilha = planilhaFalsa();
  const linhas = [];
  const resumo = await rodar({ url: URL_TESTE, chave: planilha.chave, buscar: planilha.buscar, gerar: async () => assert.fail('não era para gerar'), registrar: (l) => linhas.push(l) });
  assert.deepEqual(resumo, { fila: 0, prontas: 0, falhas: 0 });
  assert.equal(planilha.pedidos.length, 1);
  assert.ok(linhas.some((l) => /[Nn]enhum pedido/.test(l)));
});

/* ---------- lado e costas ---------- */

const HOJE = '2027-03-18';
const lado = (pessoa, angulo, extra = {}) => ({ id: `${pessoa}|antes|${angulo}`, atualizadoEm: 5, pessoa, momento: 'antes', angulo, foto: `antes-${angulo}-${pessoa}`, aceiteGoogle: true, ...extra });
const jogoTeste = { jogo: { id: 'jogo', inicio: '2027-01-04', viagem: '2027-07-10', atualizadoEm: 1 } };
const prontaDe = (id, extra = {}) => ({ id, atualizadoEm: 9, pessoa: id.slice(0, 2), situacao: 'pronta', foto: 'meta-frente-' + id.slice(0, 2), ...extra });
const comLados = (extra = {}) => estadoCom({
  config: jogoTeste, pedidos: porId(pedido('p1', 100)), metas: porId(prontaDe('p1|100')),
  corpo: porId(lado('p1', 'lado'), lado('p1', 'costas')), ...extra,
});

test('ângulos: entram depois da meta de frente, com a foto do ângulo e a meta de frente como guia', async () => {
  const { filaDeAngulos } = await carregar();
  const fila = filaDeAngulos(comLados(), HOJE);
  assert.deepEqual(fila.map((x) => [x.id, x.angulo, x.foto, x.guia, x.pessoa]), [
    ['p1|100|lado', 'lado', 'antes-lado-p1', 'meta-frente-p1', 'p1'],
    ['p1|100|costas', 'costas', 'antes-costas-p1', 'meta-frente-p1', 'p1'],
  ]);
  assert.equal(fila[0].pedido.objetivo, 'definir');
  assert.deepEqual(filaDeAngulos(comLados({ metas: {} }), HOJE), []);
  assert.deepEqual(filaDeAngulos(comLados({ metas: porId({ ...prontaDe('p1|100'), situacao: 'falhou' }) }), HOJE), []);
});

test('ângulos: foto sem aceite para o Google nunca entra na fila', async () => {
  const { filaDeAngulos } = await carregar();
  const semAceite = [{ aceiteGoogle: undefined }, { aceiteGoogle: false }, { aceiteGoogle: 'sim' }, { aceiteGoogle: undefined, aceite: true }];
  semAceite.forEach((extra) => assert.deepEqual(filaDeAngulos(comLados({ corpo: porId(lado('p1', 'lado', extra)) }), HOJE), [], JSON.stringify(extra)));
});

test('ângulos: com a frente aceita, segue a meta aceita; com pedido novo de frente em aberto, espera', async () => {
  const { filaDeAngulos } = await carregar();
  const dois = { pedidos: porId(pedido('p1', 100), pedido('p1', 200)) };
  assert.deepEqual(filaDeAngulos(comLados(dois), HOJE), []);
  const aceita = comLados({ ...dois, escolhas: porId({ id: 'p1', pessoa: 'p1', meta: 'p1|100' }) });
  assert.deepEqual(filaDeAngulos(aceita, HOJE).map((x) => x.id), ['p1|100|lado', 'p1|100|costas']);
});

test('ângulos: não refaz o que está pronto nem o que a pessoa enviou à mão', async () => {
  const { filaDeAngulos } = await carregar();
  const feito = prontaDe('p1|100|lado', { foto: 'meta-lado-1', antes: 'antes-lado-p1', angulo: 'lado' });
  const ids = (e) => filaDeAngulos(e, HOJE).map((x) => x.angulo);
  const metas = porId(prontaDe('p1|100'), feito);
  assert.deepEqual(ids(comLados({ metas })), ['costas']);
  const aMao = { id: 'p1|meta|costas', pessoa: 'p1', momento: 'meta', angulo: 'costas', foto: 'meta-mao' };
  assert.deepEqual(ids(comLados({ metas, corpo: porId(lado('p1', 'lado'), lado('p1', 'costas'), aMao) })), []);
  // Foto do antes trocada, ou pedido para refazer aquela imagem: volta para a fila.
  assert.deepEqual(ids(comLados({ metas, corpo: porId(lado('p1', 'lado', { foto: 'antes-lado-novo' })) })), ['lado']);
  const refazer = (foto) => ({ id: 'p1|refazer|lado', pessoa: 'p1', momento: 'refazer', angulo: 'lado', rejeitada: foto });
  assert.deepEqual(ids(comLados({ metas, corpo: porId(lado('p1', 'lado'), refazer('meta-lado-1')) })), ['lado']);
  assert.deepEqual(ids(comLados({ metas, corpo: porId(lado('p1', 'lado'), refazer('meta-lado-0')) })), []);
});

test('ângulos: não gera depois que o depois abre', async () => {
  const { filaDeAngulos } = await carregar();
  assert.equal(filaDeAngulos(comLados(), '2027-07-02').length, 2);
  assert.equal(filaDeAngulos(comLados(), '2027-07-03').length, 0);
});

test('imagem: com guia, vão duas fotos com nomes neutros, e a instrução diz qual é qual', async (t) => {
  const { gerarImagem } = await carregar();
  const casa = casaFalsa(t);
  const chamadas = [];
  await gerarImagem({ foto: FOTO, guia: JPEG('guia'), prompt: 'p', executar: agyFalso(casa, { chamadas }), pastaCerebro: casa.cerebro });
  assert.deepEqual(chamadas[0].arquivos, ['foto.jpg', 'guia.jpg']);
  assert.match(chamadas[0].instrucao, /foto\.jpg/);
  assert.match(chamadas[0].instrucao, /guia\.jpg/);
  assert.ok(!fs.existsSync(chamadas[0].pasta));
  // A guia de volta não é meta nova.
  const outra = casaFalsa(t);
  await assert.rejects(gerarImagem({ foto: FOTO, guia: JPEG('guia'), prompt: 'p', executar: agyFalso(outra, { imagens: [['meta_1.jpg', JPEG('guia'), 1]] }), pastaCerebro: outra.cerebro }));
});

const registrosDosLados = () => {
  const e = comLados();
  return ['config', 'pedidos', 'corpo'].flatMap((c) => Object.values(e[c]).map((d) => remoto(c, d)));
};
const fotosDosLados = () => ({ 'antes-p1-100': FOTO.toString('base64'), 'antes-lado-p1': JPEG('lado').toString('base64'), 'antes-costas-p1': JPEG('costas').toString('base64') });

test('rodar: numa vez só saem frente, lado e costas, e a frente recém-feita guia as outras', async () => {
  const { rodar } = await carregar();
  const planilha = planilhaFalsa({ registros: registrosDosLados(), fotos: fotosDosLados() });
  const pedidos = [];
  let n = 0;
  const gerar = async (o) => { pedidos.push(o); n += 1; return JPEG('meta' + n); };
  const resumo = await rodar({ url: URL_TESTE, chave: planilha.chave, buscar: planilha.buscar, gerar, registrar: () => {}, hoje: HOJE });
  assert.deepEqual(resumo, { fila: 3, prontas: 3, falhas: 0 });
  assert.equal(pedidos[0].guia, undefined);
  assert.ok(pedidos[1].foto.equals(JPEG('lado')) && pedidos[1].guia.equals(JPEG('meta1')));
  assert.match(pedidos[1].prompt, /de lado/);
  assert.ok(pedidos[2].foto.equals(JPEG('costas')) && pedidos[2].guia.equals(JPEG('meta1')));
  assert.match(pedidos[2].prompt, /de costas/);
  const metas = planilha.gravados.filter((m) => m.colecao === 'metas').map((m) => m.dados);
  assert.deepEqual(metas.map((m) => [m.id, m.situacao, m.angulo, m.antes]), [
    ['p1|100', 'pronta', undefined, undefined], ['p1|100|lado', 'pronta', 'lado', 'antes-lado-p1'], ['p1|100|costas', 'pronta', 'costas', 'antes-costas-p1'],
  ]);
});

test('rodar: se a frente falha, os ângulos esperam; se a cota acaba, para na hora', async () => {
  const { rodar } = await carregar();
  const planilha = planilhaFalsa({ registros: registrosDosLados(), fotos: fotosDosLados() });
  let vezes = 0;
  const base = { url: URL_TESTE, chave: planilha.chave, buscar: planilha.buscar, registrar: () => {}, hoje: HOJE };
  await rodar({ ...base, gerar: async () => { vezes += 1; throw Object.assign(new Error('x'), { motivo: 'recusou' }); } });
  assert.equal(vezes, 1);
  vezes = 0;
  const outra = planilhaFalsa({ registros: registrosDosLados(), fotos: fotosDosLados() });
  await rodar({ ...base, chave: outra.chave, buscar: outra.buscar, gerar: async () => { vezes += 1; if (vezes === 1) return JPEG('m'); throw Object.assign(new Error('x'), { codigo: 'cota', motivo: 'A cota acabou.' }); } });
  assert.equal(vezes, 2, 'costas nem tenta: a cota já tinha acabado no lado');
});

test('rodar: ao refazer um ângulo, a imagem antiga sai do Drive só depois da nova pronta', async () => {
  const { rodar } = await carregar();
  const registros = [...registrosDosLados(),
    remoto('metas', prontaDe('p1|100')), remoto('metas', prontaDe('p1|100|costas', { antes: 'antes-costas-p1', foto: 'meta-costas-1' })),
    remoto('metas', prontaDe('p1|100|lado', { antes: 'antes-lado-p1', foto: 'meta-lado-1' })),
    remoto('corpo', { id: 'p1|refazer|lado', atualizadoEm: 9, pessoa: 'p1', rejeitada: 'meta-lado-1' })];
  const fotos = { ...fotosDosLados(), 'meta-frente-p1': JPEG('f').toString('base64'), 'meta-lado-1': JPEG('velha').toString('base64') };
  const planilha = planilhaFalsa({ registros, fotos });
  const resumo = await rodar({ url: URL_TESTE, chave: planilha.chave, buscar: planilha.buscar, registrar: () => {}, hoje: HOJE, gerar: async () => JPEG('nova') });
  assert.deepEqual(resumo, { fila: 1, prontas: 1, falhas: 0 });
  assert.deepEqual(planilha.apagadas, ['meta-lado-1']);

  const falha = planilhaFalsa({ registros, fotos });
  await rodar({ url: URL_TESTE, chave: falha.chave, buscar: falha.buscar, registrar: () => {}, hoje: HOJE, gerar: async () => { throw Object.assign(new Error('x'), { motivo: 'recusou' }); } });
  assert.equal(falha.meta('p1|100|lado').situacao, 'falhou');
  assert.equal(falha.meta('p1|100|lado').foto, 'meta-lado-1', 'se refazer falha, a antiga continua no app');
  assert.deepEqual(falha.apagadas, []);
});

/* ---------- código de conexão e local.json ---------- */

const codigoDe = (u, c) => 'maceio:' + Buffer.from(JSON.stringify({ u, c })).toString('base64url');

test('código de conexão: lê o que o app gera, com espaço em volta; o resto é recusado', async () => {
  const { lerCodigo } = await carregar();
  assert.deepEqual(lerCodigo(`  ${codigoDe(URL_TESTE, 'chave-1')}\r\n`), { url: URL_TESTE, chave: 'chave-1' });
  assert.deepEqual(lerCodigo(codigoDe('http://localhost:8792/exec', 'k')), { url: 'http://localhost:8792/exec', chave: 'k' });
  ['', 'oi', 'maceio:', 'maceio:@@@', codigoDe('', 'c'), codigoDe(URL_TESTE, ''), codigoDe('https://exemplo.com/exec', 'c'), codigoDe('http://script.google.com/x', 'c'), codigoDe('javascript:alert(1)', 'c'), codigoDe(5, 'c'), null, undefined]
    .forEach((texto) => assert.equal(lerCodigo(texto), null, String(texto)));
});

test('conexão: pergunta na primeira vez, guarda, reaproveita, e --trocar pergunta de novo', async (t) => {
  const { conexao } = await carregar();
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-conexao-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const arquivo = path.join(pasta, 'local.json');
  const respostas = ['nada a ver', codigoDe(URL_TESTE, 'chave-1')];
  const perguntas = [];
  const perguntar = async (texto) => { perguntas.push(texto); return respostas.shift(); };
  const linhas = [];
  const registrar = (l) => linhas.push(l);

  assert.deepEqual(await conexao({ arquivo, perguntar, registrar }), { url: URL_TESTE, chave: 'chave-1' });
  assert.equal(perguntas.length, 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(arquivo, 'utf8')), { url: URL_TESTE, chave: 'chave-1' });

  assert.deepEqual(await conexao({ arquivo, perguntar: async () => assert.fail('não era para perguntar'), registrar }), { url: URL_TESTE, chave: 'chave-1' });

  respostas.push(codigoDe(URL_TESTE, 'chave-2'));
  assert.deepEqual(await conexao({ arquivo, trocar: true, perguntar, registrar }), { url: URL_TESTE, chave: 'chave-2' });
  assert.equal(JSON.parse(fs.readFileSync(arquivo, 'utf8')).chave, 'chave-2');

  linhas.concat(perguntas).forEach((l) => assert.ok(!/chave-[12]/.test(l)));
});

test('conexão: arquivo estragado ou três códigos errados não derrubam o programa', async (t) => {
  const { conexao } = await carregar();
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-conexao-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const arquivo = path.join(pasta, 'local.json');
  fs.writeFileSync(arquivo, '{ estragado');
  let vezes = 0;
  assert.equal(await conexao({ arquivo, perguntar: async () => { vezes += 1; return 'errado'; }, registrar: () => {} }), null);
  assert.equal(vezes, 3);
  assert.equal(fs.readFileSync(arquivo, 'utf8'), '{ estragado');
});
