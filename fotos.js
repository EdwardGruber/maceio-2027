/* Maceió 2027: fotos no aparelho (IndexedDB), fila de envio e leitura do Drive pelo script. */
(function (raiz) {
  'use strict';

  const LADO_CHEIA = 1280;
  const LADO_MINI = 400;
  const MINIS_POR_VEZ = 8;
  const ESPERA_DA_QUE_FALTA = 20000;

  let banco = null;
  let conexao = null;
  let avisarMudanca = () => {};
  const prontas = new Map(); // "id|tamanho" -> endereço blob:
  const emCurso = new Map(); // "id|tamanho" -> promessa
  const faltou = new Map(); // "id|tamanho" -> quando o servidor disse que ainda não tem

  /* ---------- IndexedDB ---------- */
  function abrir() {
    if (!banco) {
      banco = new Promise((ok, falha) => {
        const p = indexedDB.open('maceio2027', 1);
        p.onupgradeneeded = () => ['fotos', 'fila', 'apagar'].forEach((n) => p.result.createObjectStore(n));
        p.onsuccess = () => {
          // O iPhone fecha o banco sozinho em segundo plano: a próxima operação abre de novo.
          p.result.onclose = () => { banco = null; };
          ok(p.result);
        };
        p.onerror = () => { banco = null; falha(new Error('espaco')); };
      });
    }
    return banco;
  }

  async function transacao(lojas, modo, fazer) {
    const tentar = async () => {
      const db = await abrir();
      return new Promise((ok, falha) => {
        const t = db.transaction(lojas, modo);
        const r = fazer(...lojas.map((l) => t.objectStore(l)));
        t.oncomplete = () => ok(r && 'result' in r ? r.result : undefined);
        t.onabort = t.onerror = () => falha(new Error('espaco'));
      });
    };
    try {
      return await tentar();
    } catch (e) {
      if (e.name !== 'InvalidStateError') throw e;
      banco = null;
      return tentar();
    }
  }

  /* ---------- preparar: reduz e, ao redesenhar, perde os metadados (inclusive o lugar) ---------- */
  async function decodificar(arquivo) {
    try {
      return await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
    } catch (e) {
      const url = URL.createObjectURL(arquivo);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
      } catch (e2) {
        throw new Error('foto');
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  }

  function reduzir(img, lado, qualidade) {
    const l = img.naturalWidth || img.width;
    const a = img.naturalHeight || img.height;
    if (!l || !a) throw new Error('foto');
    const escala = Math.min(1, lado / Math.max(l, a));
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(l * escala));
    tela.height = Math.max(1, Math.round(a * escala));
    const c = tela.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, tela.width, tela.height);
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, tela.width, tela.height);
    return new Promise((ok, falha) => tela.toBlob((b) => (b ? ok(b) : falha(new Error('foto'))), 'image/jpeg', qualidade));
  }

  async function preparar(arquivo) {
    const img = await decodificar(arquivo);
    const pronta = { cheia: await reduzir(img, LADO_CHEIA, 0.82), mini: await reduzir(img, LADO_MINI, 0.75) };
    if (img.close) img.close();
    return pronta;
  }

  /* ---------- guardar, contar, apagar ---------- */
  // Guarda bytes, e não Blob: versões do Safari já perderam Blob salvo no IndexedDB.
  async function guardar(id, { cheia, mini }) {
    const [c, m] = await Promise.all([cheia.arrayBuffer(), mini.arrayBuffer()]);
    await transacao(['fotos', 'fila'], 'readwrite', (fotos, fila) => {
      fotos.put(c, id + '|cheia');
      fotos.put(m, id + '|mini');
      fila.put({ id, criadoEm: Date.now() }, id);
    });
    avisarMudanca();
  }

  const naFila = () => transacao(['fila'], 'readonly', (fila) => fila.getAllKeys());
  const pendentes = async () => (await naFila()).length;

  async function apagar(ids) {
    const lista = ids.filter(Boolean);
    if (!lista.length) return;
    await transacao(['fotos', 'fila', 'apagar'], 'readwrite', (fotos, fila, lixo) => {
      lista.forEach((id) => {
        fotos.delete(id + '|cheia');
        fotos.delete(id + '|mini');
        fila.delete(id);
        lixo.put(1, id);
      });
    });
    lista.forEach((id) => ['mini', 'cheia'].forEach((t) => {
      const u = prontas.get(id + '|' + t);
      if (u) URL.revokeObjectURL(u);
      prontas.delete(id + '|' + t);
    }));
    avisarMudanca();
  }

  /* ---------- ler ---------- */
  const paraBytes = (base64) => Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0)).buffer;
  const paraBase64 = (bytes) => new Promise((ok, falha) => {
    const l = new FileReader();
    l.onload = () => ok(l.result.slice(l.result.indexOf(',') + 1));
    l.onerror = () => falha(new Error('foto'));
    l.readAsDataURL(new Blob([bytes], { type: 'image/jpeg' }));
  });
  const pedir = (corpo) => Sincronia.chamar({ url: conexao.url, chave: conexao.chave, corpo, buscar: (u, o) => fetch(u, o) });

  // As miniaturas pedidas quase juntas viajam na mesma chamada, uma chamada por vez.
  let lote = [];
  let vezDoLote = Promise.resolve();
  function baixarMini(id) {
    return new Promise((ok, falha) => {
      lote.push({ id, ok, falha });
      if (lote.length > 1) return;
      setTimeout(() => {
        const pedidos = lote;
        lote = [];
        for (let i = 0; i < pedidos.length; i += MINIS_POR_VEZ) {
          const parte = pedidos.slice(i, i + MINIS_POR_VEZ);
          vezDoLote = vezDoLote.then(async () => {
            try {
              const r = await pedir({ acao: 'foto.ler', ids: parte.map((p) => p.id), tamanho: 'mini' });
              parte.forEach((p) => p.ok(r.fotos[p.id] || null));
            } catch (e) {
              parte.forEach((p) => p.falha(e));
            }
          });
        }
      }, 40);
    });
  }

  async function buscar(id, tamanho) {
    const chave = id + '|' + tamanho;
    let bytes = await transacao(['fotos'], 'readonly', (fotos) => fotos.get(chave));
    if (!bytes) {
      if (!conexao || Date.now() - (faltou.get(chave) || 0) < ESPERA_DA_QUE_FALTA) return null;
      const base64 = tamanho === 'mini' ? await baixarMini(id) : (await pedir({ acao: 'foto.ler', ids: [id], tamanho })).fotos[id];
      if (!base64) { faltou.set(chave, Date.now()); return null; }
      bytes = paraBytes(base64);
      // Sem espaço para guardar a cópia, a foto ainda aparece.
      transacao(['fotos'], 'readwrite', (fotos) => { fotos.put(bytes, chave); }).catch(() => {});
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    prontas.set(chave, url);
    return url;
  }

  const pronta = (id, tamanho = 'mini') => prontas.get(id + '|' + tamanho) || '';
  function url(id, tamanho = 'mini') {
    const chave = id + '|' + tamanho;
    if (prontas.has(chave)) return Promise.resolve(prontas.get(chave));
    if (!emCurso.has(chave)) emCurso.set(chave, buscar(id, tamanho).finally(() => emCurso.delete(chave)));
    return emCurso.get(chave);
  }

  /* A foto inteira, para salvar ou compartilhar. */
  async function arquivo(id) {
    await url(id, 'cheia');
    const bytes = await transacao(['fotos'], 'readonly', (fotos) => fotos.get(id + '|cheia'));
    return bytes ? new Blob([bytes], { type: 'image/jpeg' }) : null;
  }

  /* Preenche os <img data-foto> que estão na tela. */
  function marcar(raizDom) {
    raizDom.querySelectorAll('img[data-foto]').forEach((img) => {
      if (img.getAttribute('src')) return;
      url(img.dataset.foto, img.dataset.tamanho || 'mini')
        .then((u) => { if (u) { img.src = u; img.parentElement.classList.remove('sem-foto'); } })
        .catch(() => { /* sem internet: tenta de novo na próxima sincronização */ });
    });
  }

  /* ---------- enviar ---------- */
  let trocando = null;
  function trocar() {
    if (!conexao) return Promise.resolve();
    if (!trocando) trocando = enviarFila().finally(() => { trocando = null; });
    return trocando;
  }

  async function enviarFila() {
    const fila = (await transacao(['fila'], 'readonly', (f) => f.getAll())).sort((a, b) => a.criadoEm - b.criadoEm);
    for (const { id } of fila) {
      const cheia = await transacao(['fotos'], 'readonly', (f) => f.get(id + '|cheia'));
      const mini = await transacao(['fotos'], 'readonly', (f) => f.get(id + '|mini'));
      if (cheia) await pedir({ acao: 'foto.gravar', id, dados: await paraBase64(cheia), ...(mini ? { mini: await paraBase64(mini) } : {}) });
      // Só sai da fila depois do "ok" do servidor.
      await transacao(['fila'], 'readwrite', (f) => { f.delete(id); });
      avisarMudanca();
    }
    const lixo = await transacao(['apagar'], 'readonly', (l) => l.getAllKeys());
    for (let i = 0; i < lixo.length; i += 20) {
      const ids = lixo.slice(i, i + 20);
      await pedir({ acao: 'foto.apagar', ids });
      await transacao(['apagar'], 'readwrite', (l) => { ids.forEach((id) => l.delete(id)); });
    }
  }

  function novoId(prefixo) {
    const b = crypto.getRandomValues(new Uint8Array(12));
    return prefixo + '-' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  raiz.Fotos = {
    preparar, guardar, apagar, pendentes, naFila, pronta, url, arquivo, marcar, trocar, novoId,
    usar(c) { conexao = c; faltou.clear(); },
    aoMudar(f) { avisarMudanca = f; },
  };
})(globalThis);
