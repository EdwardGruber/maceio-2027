/* Maceió 2027: envia planos de treino de um arquivo JSON para a planilha. O arquivo fica fora do repositório.
   Uso: node gerador/enviar-planos.mjs <planos.json>. O arquivo tem um plano por boneco: { "ela": {...}, "ele": {...} }. */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import Regras from '../regras.js';
import Sincronia from '../sincronia.js';
import Treinos from '../treinos.js';
import { conexao } from './gerar.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
export function idsDosExercicios() {
  fs.readdirSync(raiz).filter((f) => /^exercicios-.*\.js$/.test(f)).forEach((f) => require(path.join(raiz, f)));
  return Object.keys(require(path.join(raiz, 'boneco.js')).EXERCICIOS);
}

/* `donos`: { ela: 'p1' | 'p2', ele: ... }. Devolve os registros prontos, sempre mais novos que os da planilha. */
export function registrosDe(planos, donos, estado, agora = Date.now()) {
  return Object.keys(donos).map((boneco) => {
    const pessoa = donos[boneco];
    const antes = (estado.planos || {})[pessoa];
    const atualizadoEm = Math.max(agora, ((antes && antes.atualizadoEm) || 0) + 1);
    const dados = { ...planos[boneco], id: pessoa, pessoa, atualizadoEm };
    return { colecao: 'planos', id: pessoa, atualizadoEm, excluido: false, dados };
  });
}

async function principal(arquivoDosPlanos) {
  if (!arquivoDosPlanos) { console.log('Diga o arquivo dos planos.'); return 1; }
  const planos = JSON.parse(fs.readFileSync(arquivoDosPlanos, 'utf8'));
  const ids = idsDosExercicios();
  const erros = Object.keys(planos).flatMap((k) => Treinos.validar(planos[k], ids).map((e) => `${k}: ${e}`));
  if (erros.length) { console.log('O arquivo tem problemas:\n- ' + erros.join('\n- ')); return 1; }
  const janela = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const dados = await conexao({ arquivo: path.join(raiz, 'gerador', 'local.json'), perguntar: (t) => janela.question(t) });
    if (!dados) return 1;
    const chamar = (corpo) => Sincronia.chamar({ ...dados, corpo, buscar: fetch });
    const { registros, seq } = await chamar({ desde: 0, mudancas: [] });
    const estado = Regras.estadoNovo();
    Sincronia.aplicarRemotos(estado, registros);
    const nome = (p) => (estado.pessoas[p] || {}).nome || p;
    console.log(`\n1. ${nome('p1')}\n2. ${nome('p2')}`);
    const r = (await janela.question(`Quem vai seguir "${planos.ela.titulo}"? Digite 1 ou 2: `)).trim();
    if (!['1', '2'].includes(r)) { console.log('Nada foi enviado.'); return 1; }
    const donos = r === '1' ? { ela: 'p1', ele: 'p2' } : { ela: 'p2', ele: 'p1' };
    console.log(`\n${nome(donos.ela)}: ${planos.ela.titulo}\n${nome(donos.ele)}: ${planos.ele.titulo}`);
    if (!/^s/i.test((await janela.question('Enviar assim? (s/n) ')).trim())) { console.log('Nada foi enviado.'); return 1; }
    const resposta = await chamar({ desde: seq, mudancas: registrosDe(planos, donos, estado) });
    if (resposta.recusados) { console.log('A planilha recusou os planos.'); return 1; }
    console.log('\nPronto. Abram o app: o treino aparece na tela Hoje em até um minuto.');
    return 0;
  } catch (e) {
    console.log({ chave: 'A planilha recusou a chave guardada neste PC. Abra o Gerar metas e cole o código atual.', rede: 'Sem resposta da planilha. Confira a internet.' }[e.message] || 'Não deu certo agora. Tente de novo.');
    return 1;
  } finally {
    janela.close();
  }
}

if (process.argv[1] && fs.realpathSync.native(process.argv[1]) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  principal(process.argv[2]).then((c) => { process.exitCode = c; });
}
