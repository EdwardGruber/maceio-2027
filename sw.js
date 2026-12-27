/* Maceió 2027: abre o app sem internet. Não toca nas chamadas à planilha, e as fotos não ficam aqui (ver fotos.js). */
const VERSAO = 'maceio-13';
const ARQUIVOS = [
  './', 'estilo.css', 'regras.js', 'sincronia.js', 'prompt.js', 'fotos.js', 'desenhos.js', 'telas.js', 'app.js',
  'boneco.js', 'exercicios-academia.js', 'exercicios-superiores.js', 'exercicios-chao.js', 'exercicios-casa.js', 'treinos.js', 'telas-treino.js', 'treino-app.js', 'festa.js',
  'manifest.webmanifest', 'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-maskable-512.png',
];

self.addEventListener('install', (e) => {
  // "reload" ignora o cache do navegador: a cópia offline nasce com os arquivos desta versão.
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('maceio-') && n !== VERSAO).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

const guardar = (pedido, resposta) => {
  if (resposta.ok || resposta.type === 'opaque') {
    const copia = resposta.clone();
    caches.open(VERSAO).then((c) => c.put(pedido, copia));
  }
  return resposta;
};

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.match(e.request).then((salvo) => salvo || fetch(e.request).then((r) => guardar(e.request, r))));
    return;
  }
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;

  // Com internet, sempre a versão mais nova; sem internet ou com a rede travada, a última guardada.
  const daRede = fetch(e.request.mode === 'navigate'
    ? new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
    : new Request(e.request, { cache: 'no-cache' })).then((r) => guardar(e.request, r));
  const guardado = () => caches.match(e.request, { ignoreSearch: true }).then((s) => s || (e.request.mode === 'navigate' ? caches.match('./') : undefined));
  const demorou = new Promise((ok) => { setTimeout(ok, 4000); }).then(guardado).then((s) => s || daRede);
  e.respondWith(Promise.race([daRede, demorou]).catch(() => guardado().then((s) => s || Response.error())));
});
