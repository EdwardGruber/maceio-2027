/* Maceió 2027: gerador de metas. Roda no PC: lê a fila na planilha, gera cada imagem pelo agy
   (Antigravity, com o login Google que já existe nele) e devolve o resultado ao app. */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import Prompt from '../prompt.js';
import Regras from '../regras.js';
import Sincronia from '../sincronia.js';

const MODELO = 'gemini-4-neon-low';
const NOME_DA_FOTO = 'foto.jpg';
const NOME_DA_GUIA = 'guia.jpg';
const TEMPO_MAXIMO = 180000;
const TEMPO_DA_PLANILHA = 120000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CEREBRO = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain');

// Vão para a tela do app e para a janela do gerador: curtos, sem termo técnico.
const MOTIVOS = {
  semAgy: 'Não achei o Antigravity (agy) neste PC. Instale, entre com a conta Google e rode o gerador de novo.',
  semLogin: 'O Antigravity está sem login no PC. Abra o Antigravity, entre com a conta Google e rode o gerador de novo.',
  semCota: 'A cota de imagens do Google acabou por agora.',
  demorou: 'Demorou demais e foi interrompido. Rode o gerador de novo.',
  recusou: 'O Google recusou gerar esta imagem. Tente outra foto de antes ou envie a meta à mão.',
  semImagem: 'O Antigravity respondeu, mas não devolveu imagem. Rode o gerador de novo.',
  semFoto: 'A foto de antes ainda não chegou à planilha. Abra o app no celular com internet e rode o gerador de novo.',
  planilha: 'A planilha respondeu com erro. Rode o gerador de novo.',
  rede: 'Sem internet ou sem resposta da planilha. Confira a conexão e rode o gerador de novo.',
  chave: 'A planilha recusou a chave.',
  inesperado: 'O gerador teve um erro inesperado. Rode de novo.',
};

class Falha extends Error {
  constructor(codigo, motivo) {
    super(motivo);
    this.codigo = codigo;
    this.motivo = motivo;
  }
}

/* ---------- fila ---------- */

const vivos = (estado, colecao) => Object.values((estado && estado[colecao]) || {}).filter((r) => r && !r.excluido);

/* O pedido mais novo de cada pessoa, enquanto não tiver meta pronta e a pessoa não tiver escolhido. */
export function filaDe(estado) {
  const escolheu = new Set(vivos(estado, 'escolhas').map((e) => e.pessoa || e.id));
  const prontas = new Set(vivos(estado, 'metas').filter((m) => m.situacao === 'pronta').map((m) => m.id));
  const maisNovo = {};
  vivos(estado, 'pedidos').forEach((p) => {
    if (!maisNovo[p.pessoa] || p.criadoEm > maisNovo[p.pessoa].criadoEm) maisNovo[p.pessoa] = p;
  });
  return Object.keys(maisNovo).sort().map((pessoa) => maisNovo[pessoa])
    .filter((p) => !escolheu.has(p.pessoa) && !prontas.has(p.id));
}

/* Lado e costas, só depois da meta de frente que vale para a pessoa: a aceita ou, sem aceite, a do último pedido.
   A foto só entra com `aceiteGoogle`: quando ela foi tirada, o app podia ter dito que não iria para o Gemini. */
export function filaDeAngulos(estado, hoje = Regras.hojeLocal()) {
  const completo = { ...Regras.estadoNovo(), ...estado };
  if (!Regras.config(completo) || Regras.liberaDepois(completo, hoje)) return [];
  const vivo = (colecao, id) => Regras.vivo(completo, colecao, id);
  return ['p1', 'p2'].flatMap((pessoa) => {
    const escolha = vivo('escolhas', pessoa);
    const ultimo = vivos(completo, 'pedidos').filter((p) => p.pessoa === pessoa).sort((a, b) => b.criadoEm - a.criadoEm)[0];
    const pedido = escolha ? vivo('pedidos', escolha.meta) : ultimo;
    const frente = pedido && vivo('metas', pedido.id);
    if (!frente || frente.situacao !== 'pronta') return [];
    return ['lado', 'costas'].flatMap((angulo) => {
      const antes = vivo('corpo', `${pessoa}|antes|${angulo}`);
      if (!antes || antes.aceiteGoogle !== true || vivo('corpo', `${pessoa}|meta|${angulo}`)) return [];
      const id = `${pedido.id}|${angulo}`;
      const feita = vivo('metas', id);
      const refazer = vivo('corpo', `${pessoa}|refazer|${angulo}`);
      const vale = feita && feita.situacao === 'pronta' && feita.antes === antes.foto && !(refazer && refazer.rejeitada === feita.foto);
      return vale ? [] : [{ id, pessoa, angulo, foto: antes.foto, guia: frente.foto, pedido, velha: feita && feita.foto }];
    });
  });
}

/* ---------- agy ---------- */

export function acharAgy({ ambiente = process.env, existe = fs.existsSync, windows = process.platform === 'win32' } = {}) {
  const pastas = [
    ...(windows && ambiente.LOCALAPPDATA ? [path.join(ambiente.LOCALAPPDATA, 'agy', 'bin')] : []),
    ...String(ambiente.PATH || '').split(path.delimiter).filter((p) => path.isAbsolute(p)),
  ];
  return pastas.map((p) => path.join(p, windows ? 'agy.exe' : 'agy')).find((caminho) => existe(caminho)) || null;
}

const instrucaoPara = (prompt, comGuia) => [
  comGuia
    ? `Call your built-in image generation tool exactly once, passing two files from the current folder as reference/input images, in this order: ${NOME_DA_FOTO} (the photo to edit) and ${NOME_DA_GUIA} (second image, a front view used only as a guide for the body). If the tool takes a single image, pass only ${NOME_DA_FOTO}. ImageName: meta.`
    : `Call your built-in image generation tool exactly once, passing the file ${NOME_DA_FOTO} (in the current folder) as the reference/input image. ImageName: meta.`,
  'Do not run terminal commands and do not copy files. After the tool returns, reply only with OK; if the tool fails, reply with its exact error message.',
  'The adult in the photo asked for this picture of themselves. Give the tool the image prompt below complete and word for word, in Portuguese.',
  'The body must change visibly, as the prompt describes: a near copy of the reference photo is a failed result.',
  '',
  prompt,
].join('\n');

/* Sem shell: a instrução vai inteira num argumento só. A entrada fica fechada, senão o agy espera por ela. */
export function executarAgy({ pasta, instrucao, tempoMaximo }) {
  return new Promise((resolve, reject) => {
    const programa = acharAgy();
    if (!programa) { reject(new Falha('agy', MOTIVOS.semAgy)); return; }
    const filho = spawn(programa, ['-p', instrucao, '--mode', 'accept-edits', '--model', MODELO, '--output-format', 'json'], {
      cwd: pasta, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    let esgotou = false;
    const relogio = setTimeout(() => {
      esgotou = true;
      // No Windows, kill() deixaria vivos os processos que o agy abriu.
      if (process.platform === 'win32') spawn('taskkill', ['/pid', String(filho.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', () => filho.kill());
      else filho.kill('SIGKILL');
    }, tempoMaximo);
    filho.stdout.on('data', (pedaco) => { stdout += pedaco; });
    filho.stderr.on('data', (pedaco) => { stderr += pedaco; });
    filho.on('error', (erro) => { clearTimeout(relogio); reject(erro); });
    filho.on('close', (codigo) => { clearTimeout(relogio); resolve({ stdout, stderr, codigo, esgotou }); });
  });
}

const SEM_COTA = /resource_?exhausted|quota (exceeded|exhausted)|rate.?limit|too many requests|\b429\b/i;

/* "resets after 3h43m0s", "resets in ~42m": quando a cota volta, se o Google disser. */
function motivoDeCota(texto) {
  const m = texto.match(/reset(?:s)?\s+(?:after|in)\s+~?(?:(\d+)h)?(?:(\d+)m)?/i);
  const volta = !m || (!m[1] && !m[2]) ? '' : m[1] ? `${m[1]}h${String(m[2] || 0).padStart(2, '0')}` : `${m[2]} min`;
  return `${MOTIVOS.semCota} ${volta ? `Volta em cerca de ${volta}; depois, rode o gerador de novo.` : 'Rode o gerador de novo mais tarde.'}`;
}

/* `registro`: o que o agy anotou da conversa. Às vezes ele responde só "OK", e o erro da ferramenta fica lá.
   Dali só vale a cota: o registro também traz o prompt, com palavras que lembrariam recusa. */
function motivoDaFalha(saida, registro = '') {
  if (saida.esgotou) return MOTIVOS.demorou;
  const texto = `${saida.stdout || ''}\n${saida.stderr || ''}`;
  if (SEM_COTA.test(texto) || /quota/i.test(texto)) return motivoDeCota(texto);
  if (/resource_?exhausted|HTTP 429/i.test(registro)) return motivoDeCota(registro);
  if (/not logged in|logged into|unauthenticated|\bsign in\b|log ?in required/i.test(texto)) return MOTIVOS.semLogin;
  if (/safety|polic(y|ies)|blocked|prohibited|refus|(can(no|')t|could(n't| not)|won't|will not|unable to|not able to) (generate|create|edit|produce|help|assist|fulfill|comply)/i.test(texto)) return MOTIVOS.recusou;
  return MOTIVOS.semImagem;
}

/* ---------- o que o agy guarda da conversa ---------- */

const listar = (pasta) => { try { return fs.readdirSync(pasta); } catch { return []; } };

/* O caminho de `nome` dentro de `pai`, só se for filho direto: nada de "..", barra ou caminho absoluto. */
function dentroDe(pai, nome) {
  const alvo = path.resolve(pai, nome);
  return path.dirname(alvo) === path.resolve(pai) && path.basename(alvo) === nome ? alvo : null;
}

function apagar(alvo) {
  try {
    fs.rmSync(alvo, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    return true;
  } catch {
    return false;
  }
}

/* Só vale conversa com id de UUID e que não existia antes desta chamada: nunca uma conversa antiga do agy. */
function ehDestaChamada(id, pastaCerebro, jaExistiam) {
  if (typeof id !== 'string' || !UUID.test(id) || jaExistiam.has(id)) return false;
  const pasta = dentroDe(pastaCerebro, id);
  try {
    return !!pasta && fs.lstatSync(pasta).isDirectory();
  } catch {
    return false;
  }
}

/* Quando o agy é interrompido não há resposta com o id; ele anota a última conversa de cada pasta de trabalho. */
function conversaPelaPasta(pasta, pastaCerebro) {
  try {
    const mapa = JSON.parse(fs.readFileSync(path.join(path.dirname(path.resolve(pastaCerebro)), 'cache', 'last_conversations.json'), 'utf8'));
    const esta = path.resolve(pasta).toLowerCase();
    const achada = Object.keys(mapa).find((caminho) => path.resolve(caminho).toLowerCase() === esta);
    return achada ? mapa[achada] : null;
  } catch {
    return null;
  }
}

function conversaDe(saida, pasta, pastaCerebro, jaExistiam) {
  let resposta = null;
  try { resposta = JSON.parse(String((saida && saida.stdout) || '').trim()); } catch { /* interrompido, ou erro em texto */ }
  return [resposta && resposta.conversation_id, conversaPelaPasta(pasta, pastaCerebro)]
    .find((id) => ehDestaChamada(id, pastaCerebro, jaExistiam)) || null;
}

/* A ferramenta de imagem roda numa conversa filha, anotada na pasta da conversa principal. */
function comSubagentes(pastaCerebro, id, jaExistiam) {
  const ids = [id];
  for (let i = 0; i < ids.length; i += 1) {
    const lista = path.join(pastaCerebro, ids[i], '.system_generated', 'subagents');
    listar(lista).forEach((arquivo) => {
      const filha = path.basename(arquivo, '.json');
      if (ids.includes(filha) || !ehDestaChamada(filha, pastaCerebro, jaExistiam)) return;
      try {
        if (JSON.parse(fs.readFileSync(path.join(lista, arquivo), 'utf8')).conversationId === filha) ids.push(filha);
      } catch { /* anotação ilegível: não dá para atribuir, fica */ }
    });
  }
  return ids;
}

/* Apaga a pasta, o banco e a trava de cada conversa. Devolve o que não conseguiu apagar. */
function limparConversa(pastaCerebro, id, jaExistiam) {
  const base = path.dirname(path.resolve(pastaCerebro));
  const sobras = [];
  comSubagentes(pastaCerebro, id, jaExistiam).forEach((conversa) => {
    [
      [pastaCerebro, conversa],
      ...['.db', '.db-wal', '.db-shm', '.db-journal'].map((fim) => [path.join(base, 'conversations'), conversa + fim]),
      [path.join(base, 'presence'), conversa + '.lock'],
    ].forEach(([pai, nome]) => {
      const alvo = dentroDe(pai, nome);
      if (alvo && !apagar(alvo)) sobras.push(alvo);
    });
  });
  return sobras;
}

function registroDaConversa(pastaCerebro, id, jaExistiam) {
  if (!id) return '';
  return comSubagentes(pastaCerebro, id, jaExistiam).map((conversa) => {
    try { return fs.readFileSync(path.join(pastaCerebro, conversa, '.system_generated', 'logs', 'transcript.jsonl'), 'utf8'); } catch { return ''; }
  }).join('\n');
}

function imagemMaisRecente(pastaDaConversa) {
  const candidatas = listar(pastaDaConversa)
    .filter((nome) => /^meta_.*\.jpe?g$/i.test(nome))
    .map((nome) => { try { return { nome, quando: fs.statSync(path.join(pastaDaConversa, nome)).mtimeMs }; } catch { return null; } })
    .filter(Boolean)
    .sort((a, b) => b.quando - a.quando || (a.nome < b.nome ? 1 : -1));
  for (const { nome } of candidatas) {
    const bytes = fs.readFileSync(path.join(pastaDaConversa, nome));
    if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return bytes;
  }
  return null;
}

/* Gera a meta a partir da foto de antes. Com sucesso ou com falha, não deixa cópia da foto nem da
   imagem no PC: apaga a pasta de trabalho e o que o agy guardou desta conversa. */
export async function gerarImagem({ foto, guia, prompt, executar = executarAgy, pastaCerebro = CEREBRO, tempoMaximo = TEMPO_MAXIMO, avisar = () => {} }) {
  const jaExistiam = new Set(listar(pastaCerebro));
  const pasta = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'metas-')));
  let conversa = null;
  let rodou = true;
  try {
    fs.writeFileSync(path.join(pasta, NOME_DA_FOTO), foto);
    if (guia) fs.writeFileSync(path.join(pasta, NOME_DA_GUIA), guia);
    let saida;
    try {
      saida = await executar({ pasta, instrucao: instrucaoPara(prompt, !!guia), tempoMaximo });
    } catch (erro) {
      rodou = !(erro && (erro.code === 'ENOENT' || erro.motivo === MOTIVOS.semAgy));
      if (rodou) conversa = conversaDe(null, pasta, pastaCerebro, jaExistiam);
      throw erro instanceof Falha ? erro : new Falha('agy', rodou ? MOTIVOS.semImagem : MOTIVOS.semAgy);
    }
    conversa = conversaDe(saida, pasta, pastaCerebro, jaExistiam);
    // Interrompido no meio, o arquivo pode estar pela metade: não aproveita.
    const imagem = conversa && !saida.esgotou && imagemMaisRecente(path.join(pastaCerebro, conversa));
    // "SUCCESS" sem arquivo, ou uma das fotos enviadas de volta, não é meta.
    if (!imagem || imagem.equals(foto) || (guia && imagem.equals(guia))) {
      const motivo = motivoDaFalha(saida, registroDaConversa(pastaCerebro, conversa, jaExistiam));
      throw new Falha(motivo.startsWith(MOTIVOS.semCota) ? 'cota' : 'agy', motivo);
    }
    return imagem;
  } finally {
    if (!apagar(pasta)) avisar(`Não consegui apagar a pasta temporária ${pasta}. Apague à mão.`);
    if (conversa) limparConversa(pastaCerebro, conversa, jaExistiam).forEach((sobra) => avisar(`Não consegui apagar ${sobra}. Apague à mão.`));
    else if (rodou) avisar(`Não deu para saber qual conversa o Antigravity abriu para este pedido. Se ficou algo dela, está em ${pastaCerebro}.`);
  }
}

/* ---------- planilha ---------- */

async function chamar(conexaoComPlanilha, corpo) {
  try {
    return await Sincronia.chamar({ ...conexaoComPlanilha, corpo, tempo: TEMPO_DA_PLANILHA });
  } catch (erro) {
    const nome = erro && erro.message;
    if (nome === 'chave') throw new Falha('chave', MOTIVOS.chave);
    throw nome === 'rede' || nome === 'http' ? new Falha('rede', MOTIVOS.rede) : new Falha('planilha', MOTIVOS.planilha);
  }
}

function nomeDe(estado, pessoa) {
  const registro = (estado.pessoas || {})[pessoa];
  const nome = registro && !registro.excluido && typeof registro.nome === 'string' ? registro.nome.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 40) : '';
  return nome || (pessoa === 'p2' ? 'Pessoa 2' : 'Pessoa 1');
}

/* Lê tudo, gera o que está na fila e grava o resultado de cada pedido em `metas`. Nunca escreve em
   outra coleção. A chave recusada interrompe tudo, e a cota esgotada deixa o resto para outra hora;
   qualquer outra falha fica anotada e segue para o próximo. */
export async function rodar({ url, chave, buscar = fetch, gerar = gerarImagem, registrar = console.log, hoje = Regras.hojeLocal() }) {
  const planilha = (corpo) => chamar({ url, chave, buscar }, corpo);
  registrar('Lendo a fila na planilha...');
  const { registros, seq } = await planilha({ desde: 0, mudancas: [] });
  const estado = {};
  (registros || []).forEach((r) => { (estado[r.colecao] = estado[r.colecao] || {})[r.id] = r.dados; });
  estado.metas = estado.metas || {};

  const baixar = async (id) => {
    const lidas = await planilha({ acao: 'foto.ler', ids: [id], tamanho: 'cheia' });
    const dados = lidas.fotos && lidas.fotos[id];
    if (typeof dados !== 'string' || !dados) throw new Falha('foto', MOTIVOS.semFoto);
    return Buffer.from(dados, 'base64');
  };

  /* Uma imagem, do começo ao fim. Devolve o código da falha, ou null se deu certo. */
  async function fazer({ id, pessoa, foto, guia, velha, prompt, nome, extra = {} }, posicao) {
    const quem = `[${posicao}] ${nomeDe(estado, pessoa)}, ${nome}`;
    // Tem de vencer o que já existe para este pedido, mesmo se o relógio do PC estiver atrasado.
    let ultimo = (estado.metas[id] || {}).atualizadoEm || 0;
    const gravar = async (campos) => {
      ultimo = Math.max(Date.now(), ultimo + 1);
      const dados = { id, atualizadoEm: ultimo, pessoa, origem: 'gerador', ...extra, ...campos };
      await planilha({ desde: seq || 0, mudancas: [{ colecao: 'metas', id, atualizadoEm: ultimo, excluido: false, dados }] });
      return dados;
    };
    let enviada = null;
    try {
      registrar(`${quem}: baixando a foto de antes...`);
      const antes = await baixar(foto);
      const frente = guia ? await baixar(guia) : undefined;
      registrar(`${quem}: gerando a meta (leva perto de um minuto)...`);
      const imagem = await gerar({ foto: antes, guia: frente, prompt, avisar: registrar });
      registrar(`${quem}: enviando a meta ao app...`);
      const idDaFoto = 'meta-' + randomBytes(12).toString('hex');
      await planilha({ acao: 'foto.gravar', id: idDaFoto, dados: imagem.toString('base64') });
      enviada = idDaFoto;
      estado.metas[id] = await gravar({ situacao: 'pronta', foto: idDaFoto, motivo: '' });
      registrar(`${quem}: pronta. Já aparece no app.`);
    } catch (erro) {
      if (erro && erro.codigo === 'chave') throw erro;
      const motivo = (erro && erro.motivo) || MOTIVOS.inesperado;
      registrar(`${quem}: falhou. ${motivo}`);
      try {
        await gravar({ situacao: 'falhou', foto: velha || '', motivo });
        // A imagem subiu, mas a meta não foi gravada: sem registro que aponte para ela, não serve a ninguém.
        if (enviada) await planilha({ acao: 'foto.apagar', ids: [enviada] });
      } catch (outro) {
        if (outro && outro.codigo === 'chave') throw outro;
        registrar(`${quem}: não deu para avisar o app desta falha.`);
      }
      return (erro && erro.codigo) || 'falha';
    }
    // A imagem refeita já vale; se a antiga não sair do Drive agora, só ocupa espaço.
    if (velha) await planilha({ acao: 'foto.apagar', ids: [velha] }).catch(() => {});
    return null;
  }

  const resumo = { fila: 0, prontas: 0, falhas: 0 };
  let semCota = false;
  async function fazerTodas(lista) {
    resumo.fila += lista.length;
    for (const [i, item] of lista.entries()) {
      if (semCota) return;
      const falha = await fazer(item, `${i + 1}/${lista.length}`);
      if (falha) resumo.falhas += 1;
      else resumo.prontas += 1;
      semCota = falha === 'cota';
    }
  }

  await fazerTodas(filaDe(estado).map((p) => ({ id: p.id, pessoa: p.pessoa, foto: p.foto, prompt: Prompt.montar(p), nome: 'de frente' })));
  // Só agora: a meta de frente que acabou de sair é a guia das outras.
  await fazerTodas(filaDeAngulos(estado, hoje).map((x) => ({
    ...x, prompt: Prompt.montar({ ...x.pedido, angulo: x.angulo }), nome: `de ${x.angulo}`, extra: { angulo: x.angulo, antes: x.foto },
  })));

  if (!resumo.fila) {
    registrar('Nenhum pedido de meta na fila.');
    return resumo;
  }
  if (semCota) registrar('A cota acabou: o que falta continua na fila para a próxima vez.');
  registrar(`Fim: ${resumo.prontas} ${resumo.prontas === 1 ? 'meta pronta' : 'metas prontas'}`
    + (resumo.falhas ? `, ${resumo.falhas} com falha. O motivo aparece no app; rode de novo para tentar outra vez.` : '.'));
  return resumo;
}

/* ---------- conexão guardada no PC ---------- */

export function lerCodigo(texto) {
  const lido = Sincronia.lerCodigo(texto);
  return lido && Sincronia.urlValida(lido.url, true) ? lido : null;
}

/* URL e chave ficam em local.json, fora do git. Nenhuma mensagem mostra a chave. */
export async function conexao({ arquivo, trocar = false, perguntar, registrar = console.log }) {
  if (!trocar) {
    try {
      const { url, chave } = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      if (Sincronia.urlValida(url, true) && typeof chave === 'string' && chave) return { url, chave };
    } catch { /* primeira vez, ou arquivo estragado: pergunta */ }
  }
  for (let vez = 0; vez < 3; vez += 1) {
    const lido = lerCodigo(await perguntar('Cole aqui o código de conexão (no app, em Ajustes) e aperte Enter: '));
    if (lido) {
      fs.writeFileSync(arquivo, JSON.stringify(lido, null, 2) + '\n', { mode: 0o600 });
      registrar('Conexão guardada neste PC.');
      return lido;
    }
    registrar('Não reconheci esse código. Ele começa com "maceio:" e vem inteiro, numa linha só.');
  }
  return null;
}

/* Um leitor só para a janela inteira, com fila: linha que chega antes da pergunta não se perde,
   e entrada fechada vale como resposta vazia. */
function leitorDoConsole() {
  let leitor = null;
  let espera = null;
  let fechado = false;
  const linhas = [];
  const abrir = () => {
    leitor = readline.createInterface({ input: process.stdin });
    leitor.on('line', (linha) => { if (espera) { const responder = espera; espera = null; responder(linha); } else linhas.push(linha); });
    leitor.on('close', () => { fechado = true; if (espera) espera(''); });
  };
  return {
    perguntar(texto) {
      if (!leitor) abrir();
      process.stdout.write(texto);
      if (linhas.length || fechado) return Promise.resolve(linhas.shift() || '');
      return new Promise((resolve) => { espera = resolve; });
    },
    fechar() { if (leitor) leitor.close(); },
  };
}

async function principal(argumentos) {
  console.log('Maceió 2027: gerador de metas\n');
  if (typeof fetch !== 'function') {
    console.log('Este Node.js é antigo demais. Instale a versão LTS em https://nodejs.org e abra de novo.');
    return 1;
  }
  const arquivo = path.join(path.dirname(fileURLToPath(import.meta.url)), 'local.json');
  const janela = leitorDoConsole();
  let trocar = argumentos.includes('--trocar');
  try {
    for (let vez = 0; vez < 3; vez += 1) {
      const dados = await conexao({ arquivo, trocar, perguntar: janela.perguntar });
      if (!dados) {
        console.log('Sem o código de conexão não dá para continuar.');
        return 1;
      }
      try {
        const resumo = await rodar(dados);
        return resumo.falhas ? 1 : 0;
      } catch (erro) {
        if (!erro || erro.codigo !== 'chave') {
          console.log((erro && erro.motivo) || MOTIVOS.inesperado);
          return 1;
        }
        // Quem abre com dois cliques não tem como passar --trocar: pergunta de novo aqui mesmo.
        console.log('A planilha recusou a chave guardada neste PC. No app, abra Ajustes, copie o código de conexão de novo e cole aqui.');
        trocar = true;
      }
    }
    return 1;
  } finally {
    janela.fechar();
  }
}

const mesmoArquivo = (a, b) => { try { return fs.realpathSync.native(a) === fs.realpathSync.native(b); } catch { return false; } };
if (process.argv[1] && mesmoArquivo(process.argv[1], fileURLToPath(import.meta.url))) {
  principal(process.argv.slice(2)).then(
    (codigo) => { process.exitCode = codigo; },
    () => { console.log(MOTIVOS.inesperado); process.exitCode = 1; },
  );
}
