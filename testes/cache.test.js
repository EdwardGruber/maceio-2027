const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ler = (nome) => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');

test('o cache guarda tudo o que a página carrega, e só arquivo que existe', () => {
  const pagina = ler('index.html');
  const lista = ler('sw.js').match(/const ARQUIVOS = \[(.*?)\];/s)[1].match(/'[^']+'/g).map((x) => x.slice(1, -1));
  const daPagina = [...pagina.matchAll(/<script src="([^"]+)"/g), ...pagina.matchAll(/<link rel="(?:stylesheet|manifest)" href="((?!https:)[^"]+)"/g)].map((m) => m[1]);
  assert.ok(daPagina.length >= 10);
  daPagina.forEach((arquivo) => assert.ok(lista.includes(arquivo), `${arquivo} está na página e falta no cache`));
  lista.filter((x) => x !== './').forEach((arquivo) => assert.ok(fs.existsSync(path.join(__dirname, '..', arquivo)), `${arquivo} está no cache e não existe`));
});
