'use strict';
/* Servidor de teste: entrega o app e faz o papel do Apps Script. Só atende nesta máquina.
   Uso: node testes/servidor.js [porta=8792]. localhost e 127.0.0.1 valem como dois celulares. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { criarGoogle } = require('./google-falso.js');

const PORTA_PADRAO = 8792;
const MAX_CORPO = 32 * 1024 * 1024;
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.gs': 'text/plain; charset=utf-8',
};
// Não saem nem a pedido: pastas ocultas (.git, .claude) e o segredo do gerador.
const escondido = (parte) => parte.startsWith('.') || ['local.json', 'node_modules'].includes(parte.toLowerCase());

function criarAtendente({ raiz, google }) {
  const raizReal = fs.realpathSync.native(raiz);
  let perder = 0;

  function responder(res, status, tipo, corpo, extras = {}) {
    // Sem cache, para o navegador pegar sempre o arquivo novo; sem reaproveitar conexão, para ele não repetir pedido por conta própria.
    res.writeHead(status, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Connection: 'close', ...extras });
    res.end(corpo);
  }
  const json = (res, status, objeto, extras) => responder(res, status, 'application/json; charset=utf-8', JSON.stringify(objeto), extras);
  const texto = (res, status, mensagem) => responder(res, status, 'text/plain; charset=utf-8', mensagem);

  function lerCorpo(req) {
    return new Promise((resolve, reject) => {
      const partes = [];
      let tamanho = 0;
      req.on('data', (parte) => {
        tamanho += parte.length;
        if (tamanho > MAX_CORPO) reject(new Error('grande'));
        else partes.push(parte);
      });
      req.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
      req.on('error', reject);
    });
  }

  async function exec(req, res) {
    // Como o Apps Script: responde a qualquer origem e não atende a verificação prévia de CORS.
    const cors = { 'Access-Control-Allow-Origin': '*' };
    if (req.method === 'GET') return json(res, 200, google.get(), cors);
    if (req.method !== 'POST') return texto(res, 405, 'Método não aceito.');
    let corpo;
    try { corpo = await lerCorpo(req); } catch (e) { return texto(res, 413, 'Pedido grande demais.'); }
    const resposta = google.postTexto(corpo);
    if (perder > 0 && resposta.ok && /"acao"\s*:\s*"foto\.gravar"/.test(corpo)) {
      perder -= 1;
      return req.socket.destroy();
    }
    return json(res, 200, resposta, cors);
  }

  function teste(req, res, caminho, consulta) {
    if (caminho === '/teste/chave' && req.method === 'GET') return json(res, 200, { ok: true, chave: google.chave });
    if (caminho === '/teste/arquivos' && req.method === 'GET') return json(res, 200, { ok: true, arquivos: google.arquivos() });
    if (caminho === '/teste/perder-resposta' && req.method === 'POST') {
      const n = Number(new URLSearchParams(consulta).get('n') || 1);
      if (!Number.isInteger(n) || n < 0) return json(res, 400, { ok: false, erro: 'pedido' });
      perder = n;
      return json(res, 200, { ok: true, n });
    }
    return texto(res, 404, 'Não existe.');
  }

  function arquivo(req, res, caminho) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return texto(res, 405, 'Método não aceito.');
    const pedido = path.resolve(raizReal, '.' + caminho);
    const proibido = (alvo) => {
      const relativo = path.relative(raizReal, alvo);
      return relativo.startsWith('..') || path.isAbsolute(relativo) || relativo.split(path.sep).some(escondido);
    };
    if (proibido(pedido)) return texto(res, 403, 'Fora da pasta do projeto.');
    let real;
    try {
      // O caminho de verdade desfaz atalho, link e nome curto do Windows antes da conferência.
      real = fs.realpathSync.native(pedido);
      if (fs.statSync(real).isDirectory()) real = fs.realpathSync.native(path.join(real, 'index.html'));
    } catch (e) {
      return texto(res, 404, 'Não existe.');
    }
    if (proibido(real)) return texto(res, 403, 'Fora da pasta do projeto.');
    return fs.readFile(real, (erro, conteudo) => {
      if (erro) return texto(res, 404, 'Não existe.');
      return responder(res, 200, TIPOS[path.extname(real).toLowerCase()] || 'application/octet-stream', req.method === 'HEAD' ? undefined : conteudo);
    });
  }

  return (req, res) => {
    const corte = req.url.indexOf('?');
    const cru = corte < 0 ? req.url : req.url.slice(0, corte);
    let caminho;
    try { caminho = decodeURIComponent(cru); } catch (e) { return texto(res, 400, 'Endereço inválido.'); }
    if (!caminho.startsWith('/') || /[\0:]/.test(caminho)) return texto(res, 400, 'Endereço inválido.');
    if (caminho === '/exec') return exec(req, res).catch((e) => json(res, 500, { ok: false, erro: 'falha', detalhe: String(e && e.message) }));
    if (caminho.startsWith('/teste/')) return teste(req, res, caminho, corte < 0 ? '' : req.url.slice(corte + 1));
    return arquivo(req, res, caminho);
  };
}

function escutar(atendente, porta, endereco) {
  return new Promise((resolve, reject) => {
    const servidor = http.createServer(atendente);
    servidor.once('error', reject);
    servidor.listen(porta, endereco, () => resolve(servidor));
  });
}

/* Atende em 127.0.0.1 e em ::1, porque "localhost" pode cair em qualquer um dos dois. */
async function iniciar({ porta = PORTA_PADRAO, raiz = path.join(__dirname, '..'), google = criarGoogle() } = {}) {
  const atendente = criarAtendente({ raiz, google });
  const servidores = [await escutar(atendente, porta, '127.0.0.1')];
  const portaReal = servidores[0].address().port;
  try {
    servidores.push(await escutar(atendente, portaReal, '::1'));
  } catch (e) {
    // Máquina sem IPv6 local: localhost continua valendo pelo 127.0.0.1.
  }
  return {
    porta: portaReal,
    google,
    parar: () => Promise.all(servidores.map((s) => new Promise((resolve) => {
      s.close(resolve);
      s.closeAllConnections();
    }))),
  };
}

module.exports = { iniciar };

if (require.main === module) {
  const porta = process.argv[2] === undefined ? PORTA_PADRAO : Number(process.argv[2]);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
    console.error('Porta inválida. Uso: node testes/servidor.js [porta]');
    process.exit(1);
  }
  iniciar({ porta }).then(
    (s) => console.log('Maceió 2027 de teste em http://localhost:' + s.porta + ' e http://127.0.0.1:' + s.porta + ' (Ctrl+C para parar)'),
    (e) => {
      console.error(e.code === 'EADDRINUSE' ? 'A porta ' + porta + ' já está em uso.' : String(e));
      process.exit(1);
    },
  );
}
