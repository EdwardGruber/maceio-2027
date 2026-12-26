'use strict';
/* Google simulado: roda o apps-script/Codigo.gs de verdade sobre planilha, Drive e propriedades de mentira.
   Onde o comportamento do serviço real é incerto, o simulado é o mais rigoroso dos dois. */
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ARQUIVO_DO_SCRIPT = path.join(__dirname, '..', 'apps-script', 'Codigo.gs');
const MAX_CELULA = 50000;
const LINHAS_DA_ABA_NOVA = 1000;
const FORA_DA_GRADE = 'As coordenadas do intervalo estão fora das dimensões da página.';
const COMPARTILHAR = ['setSharing', 'addEditor', 'addEditors', 'addViewer', 'addViewers', 'addCommenter', 'addCommenters', 'setOwner', 'setShareableByEditors'];

/* Célula sem formato de texto: o Sheets reinterpreta o que parece número, data, lógico ou fórmula. */
function interpretar(v) {
  if (typeof v !== 'string') return v;
  const t = v.trim();
  if (/^[=+]/.test(t)) return '#ERROR!';
  if (/^-?\d+([.,]\d+)?(e[+-]?\d+)?$/i.test(t)) return Number(t.replace(',', '.'));
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return new Date(t + 'T00:00:00');
  return v;
}

function criarGoogle({ configurar = true } = {}) {
  const violacoes = [];
  const registro = [];
  const trava = { presa: false, pedidos: 0 };
  let usosDoDrive = 0;
  let criacoesAteFalhar = 0;
  let relogio = Date.UTC(2027, 0, 1);

  /* ---------- planilha ---------- */
  function criarAba(nome) {
    let maxLinhas = LINHAS_DA_ABA_NOVA;
    const celulas = []; // celulas[linha][coluna], base 0
    const texto = []; // texto[linha][coluna] === true: formato '@'
    const linhaDe = (matriz, l) => matriz[l] || (matriz[l] = []);
    const ler = (l, c) => (celulas[l] && celulas[l][c] !== undefined ? celulas[l][c] : '');

    function conferir(v) {
      const tipo = typeof v;
      if (tipo === 'string') {
        if (v.length > MAX_CELULA) throw new Error('Sua entrada contém mais do que o máximo de 50000 caracteres em uma única célula.');
      } else if (!(tipo === 'boolean' || (tipo === 'number' && Number.isFinite(v)))) {
        throw new Error('Google simulado: o script tentou gravar numa célula o valor ' + String(v));
      }
    }

    function intervalo(l, c, nl, nc) {
      if (![l, c, nl, nc].every(Number.isInteger) || l < 1 || c < 1 || nl < 1 || nc < 1) throw new Error('As coordenadas ou dimensões do intervalo são inválidas.');
      const naGrade = () => { if (l + nl - 1 > maxLinhas) throw new Error(FORA_DA_GRADE); };
      const api = {
        getValues() {
          naGrade();
          return Array.from({ length: nl }, (_, i) => Array.from({ length: nc }, (_, j) => ler(l - 1 + i, c - 1 + j)));
        },
        setValues(valores) {
          naGrade();
          if (!Array.isArray(valores) || valores.length !== nl || valores.some((linha) => !Array.isArray(linha) || linha.length !== nc)) {
            throw new Error('O número de linhas ou de colunas dos dados não corresponde ao do intervalo.');
          }
          // Uma célula recusada derruba a chamada inteira, como no serviço real.
          valores.forEach((linha) => linha.forEach(conferir));
          valores.forEach((linha, i) => linha.forEach((v, j) => {
            const ehTexto = texto[l - 1 + i] && texto[l - 1 + i][c - 1 + j];
            linhaDe(celulas, l - 1 + i)[c - 1 + j] = ehTexto ? String(v) : interpretar(v);
          }));
          return api;
        },
        setNumberFormat(formato) {
          naGrade();
          for (let i = 0; i < nl; i += 1) for (let j = 0; j < nc; j += 1) linhaDe(texto, l - 1 + i)[c - 1 + j] = formato === '@';
          return api;
        },
      };
      return api;
    }

    return {
      getName: () => nome,
      getMaxRows: () => maxLinhas,
      getLastRow() {
        for (let l = celulas.length - 1; l >= 0; l -= 1) if ((celulas[l] || []).some((v) => v !== undefined && v !== '')) return l + 1;
        return 0;
      },
      getRange: (l, c, nl = 1, nc = 1) => intervalo(l, c, nl, nc),
      /* As linhas novas nascem sem formato: o script não pode contar com a herança do formato de texto. */
      insertRowsAfter(posicao, quantas) {
        if (!Number.isInteger(posicao) || posicao < 1 || posicao > maxLinhas || !Number.isInteger(quantas) || quantas < 1) throw new Error(FORA_DA_GRADE);
        const vazias = () => Array.from({ length: quantas }, () => []);
        if (celulas.length > posicao) celulas.splice(posicao, 0, ...vazias());
        if (texto.length > posicao) texto.splice(posicao, 0, ...vazias());
        maxLinhas += quantas;
      },
      setFrozenRows() {},
      rabiscar(l, c, v) { linhaDe(celulas, l - 1)[c - 1] = v; },
      despejar: () => Array.from({ length: Math.max(0, celulas.length - 1) }, (_, i) => Array.from({ length: 6 }, (_, j) => ler(i + 1, j))),
    };
  }

  const planilha = (() => {
    const id = 'planilha-' + crypto.randomUUID();
    const abas = new Map();
    return {
      getId: () => id,
      getSheetByName: (nome) => abas.get(nome) || null,
      insertSheet(nome) {
        if (abas.has(nome)) throw new Error('Já existe uma página com o nome "' + nome + '".');
        abas.set(nome, criarAba(nome));
        return abas.get(nome);
      },
    };
  })();

  const SpreadsheetApp = {
    getActiveSpreadsheet: () => planilha,
    openById(id) {
      if (id !== planilha.getId()) throw new Error('Não foi possível encontrar a planilha com o ID informado.');
      return planilha;
    },
  };

  /* ---------- trava e propriedades ---------- */
  const LockService = {
    getScriptLock: () => ({
      waitLock() {
        trava.pedidos += 1;
        if (trava.presa) throw new Error('Tempo limite da trava excedido.');
        trava.presa = true;
      },
      tryLock() {
        trava.pedidos += 1;
        if (trava.presa) return false;
        trava.presa = true;
        return true;
      },
      releaseLock() { trava.presa = false; },
      hasLock: () => trava.presa,
    }),
  };

  const propriedades = new Map();
  const PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (nome) => (propriedades.has(nome) ? propriedades.get(nome) : null),
      setProperty(nome, valor) { propriedades.set(nome, String(valor)); return this; },
      deleteProperty(nome) { propriedades.delete(nome); return this; },
    }),
  };

  /* ---------- bytes e blobs ---------- */
  const blobs = new WeakMap();
  // O Apps Script entrega bytes com sinal, de -128 a 127.
  const comSinal = (buffer) => Array.from(new Int8Array(buffer.buffer, buffer.byteOffset, buffer.length));
  function paraBuffer(dados) {
    if (typeof dados === 'string') return Buffer.from(dados, 'utf8');
    if (!Array.isArray(dados) || dados.some((b) => !Number.isInteger(b) || b < -128 || b > 255)) throw new Error('Não é possível converter os dados em bytes.');
    return Buffer.from(dados);
  }
  function criarBlob(buffer, tipo, nome) {
    const blob = { getBytes: () => comSinal(buffer), getContentType: () => tipo, getName: () => nome };
    blobs.set(blob, { buffer, tipo, nome });
    return blob;
  }

  const Utilities = {
    getUuid: () => crypto.randomUUID(),
    base64Decode(texto) {
      if (typeof texto !== 'string' || texto.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(texto)) throw new Error('Não foi possível decodificar a string.');
      return comSinal(Buffer.from(texto, 'base64'));
    },
    base64Encode: (dados) => paraBuffer(dados).toString('base64'),
    newBlob: (dados, tipo, nome) => criarBlob(paraBuffer(dados), tipo, nome),
  };

  /* ---------- Drive ---------- */
  const pastas = [];
  function usar(oQue) {
    usosDoDrive += 1;
    if (trava.presa) violacoes.push('Drive usado com a trava presa: ' + oQue);
  }
  const semCompartilhar = (quem) => Object.fromEntries(COMPARTILHAR.map((metodo) => [metodo, () => { violacoes.push('compartilhamento alterado: ' + metodo + ' em ' + quem); }]));

  function porNaPasta(pasta, nome, buffer, tipo) {
    relogio += 1000;
    const dado = { id: 'arquivo-' + crypto.randomUUID(), nome, buffer, tipo, lixo: false, criado: relogio };
    pasta.arquivos.push(dado);
    return dado;
  }

  const comoArquivo = (dado) => ({
    ...semCompartilhar(dado.nome),
    getId() { usar('getId'); return dado.id; },
    getName() { usar('getName'); return dado.nome; },
    getSize() { usar('getSize'); return dado.buffer.length; },
    getDateCreated() { usar('getDateCreated'); return new Date(dado.criado); },
    isTrashed() { usar('isTrashed'); return dado.lixo; },
    setTrashed(lixo) { usar('setTrashed'); dado.lixo = !!lixo; return this; },
    getBlob() { usar('getBlob'); return criarBlob(Buffer.from(dado.buffer), dado.tipo, dado.nome); },
  });

  const comoPasta = (pasta) => ({
    ...semCompartilhar(pasta.nome),
    getId() { usar('getId'); return pasta.id; },
    getName() { usar('getName'); return pasta.nome; },
    isTrashed() { usar('isTrashed'); return pasta.lixo; },
    setTrashed(lixo) { usar('setTrashed'); pasta.lixo = !!lixo; return this; },
    createFile(blob) {
      usar('createFile');
      const conteudo = blobs.get(blob);
      if (!conteudo || !conteudo.nome) throw new Error('Google simulado: createFile espera um blob com nome, feito por Utilities.newBlob.');
      if (criacoesAteFalhar > 0 && (criacoesAteFalhar -= 1) === 0) throw new Error('Erro de serviço: Drive');
      return comoArquivo(porNaPasta(pasta, conteudo.nome, Buffer.from(conteudo.buffer), conteudo.tipo));
    },
    /* Como no Drive de verdade, a busca por nome também devolve o que está na lixeira. */
    getFilesByName(nome) {
      usar('getFilesByName');
      const achados = pasta.arquivos.filter((a) => a.nome === nome);
      let i = 0;
      return {
        hasNext: () => i < achados.length,
        next() {
          if (i >= achados.length) throw new Error('Não é possível recuperar o próximo objeto: o iterador chegou ao fim.');
          i += 1;
          return comoArquivo(achados[i - 1]);
        },
      };
    },
  });

  const DriveApp = {
    createFolder(nome) {
      usar('createFolder');
      const pasta = { id: 'pasta-' + crypto.randomUUID(), nome: String(nome), lixo: false, arquivos: [] };
      pastas.push(pasta);
      return comoPasta(pasta);
    },
    getFolderById(id) {
      usar('getFolderById');
      const pasta = pastas.find((p) => p.id === id);
      if (!pasta) throw new Error('Nenhum item com o ID fornecido foi encontrado ou você não tem permissão para acessá-lo.');
      return comoPasta(pasta);
    },
  };

  /* ---------- saída e log ---------- */
  const saidas = new WeakMap();
  const ContentService = {
    MimeType: { JSON: 'JSON', TEXT: 'TEXT' },
    createTextOutput(texto) {
      const saida = { setMimeType(tipo) { saidas.get(saida).tipo = tipo; return saida; }, getContent: () => String(texto) };
      saidas.set(saida, { texto: String(texto), tipo: 'TEXT' });
      return saida;
    },
  };
  const anotar = (...partes) => { registro.push(partes.map(String).join(' ')); };
  const Logger = { log: anotar };

  /* O contexto só tem a linguagem e os serviços do Google: nada de require, fetch, Buffer ou temporizador. */
  const contexto = vm.createContext({
    SpreadsheetApp, DriveApp, PropertiesService, LockService, Utilities, ContentService, Logger,
    console: { log: anotar, info: anotar, warn: anotar, error: anotar },
  });
  new vm.Script(fs.readFileSync(ARQUIVO_DO_SCRIPT, 'utf8'), { filename: ARQUIVO_DO_SCRIPT }).runInContext(contexto);

  function rodar(nome, argumento) {
    try {
      return contexto[nome](argumento);
    } finally {
      // O Google solta a trava no fim da execução; aqui, esquecer de soltar é erro do script.
      if (trava.presa) { violacoes.push('trava presa ao fim de ' + nome); trava.presa = false; }
    }
  }
  function resposta(saida, nome) {
    const dado = saidas.get(saida);
    if (!dado) throw new Error('Google simulado: ' + nome + ' não devolveu ContentService.createTextOutput(...).');
    if (dado.tipo !== 'JSON') violacoes.push(nome + ' respondeu sem o tipo JSON');
    return JSON.parse(dado.texto);
  }
  const postTexto = (texto) => resposta(rodar('doPost', { postData: { contents: String(texto), type: 'text/plain' }, parameter: {} }), 'doPost');

  if (configurar) rodar('configurar');

  return {
    post: (objeto) => postTexto(JSON.stringify(objeto)),
    postTexto,
    get: () => resposta(rodar('doGet', { parameter: {} }), 'doGet'),
    get chave() { return propriedades.has('CHAVE') ? propriedades.get('CHAVE') : null; },
    /* Roda uma função do script, como pelo editor: configurar, trocarChave. */
    rodar,
    arquivos: () => pastas.flatMap((p) => p.arquivos.map((a) => ({ nome: a.nome, lixo: a.lixo }))),
    /* Linhas de dados da aba, sem o cabeçalho, com os tipos que getValues devolveria. */
    linhas: () => (planilha.getSheetByName('dados') ? planilha.getSheetByName('dados').despejar() : []),
    pastas: () => pastas.map((p) => ({ id: p.id, nome: p.nome, lixo: p.lixo })),
    propriedade: (nome) => (propriedades.has(nome) ? propriedades.get(nome) : null),
    registro: () => registro.slice(),
    travas: () => trava.pedidos,
    usosDoDrive: () => usosDoDrive,
    /* Regras quebradas pelo script: Drive com a trava presa, compartilhamento alterado, trava esquecida. */
    violacoes: () => violacoes.slice(),
    /* A enésima criação de arquivo a partir de agora falha, como numa queda do Drive. */
    falharAoCriar(n) { criacoesAteFalhar = n; },
    /* Põe um arquivo direto na pasta, como faria outra execução do script ao mesmo tempo. */
    porArquivo(nome, base64) { porNaPasta(pastas[pastas.length - 1], nome, Buffer.from(base64, 'base64'), 'image/jpeg'); },
    /* Estraga o JSON de uma linha de dados, como quem edita a planilha à mão. */
    estragarLinha(n) { planilha.getSheetByName('dados').rabiscar(n + 1, 6, 'isto não é JSON'); },
    jogarPastaFora() { pastas.forEach((p) => { p.lixo = true; }); },
  };
}

module.exports = { criarGoogle };
