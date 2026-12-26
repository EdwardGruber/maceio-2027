/* Maceió 2027: troca de registros com a planilha. O app funciona sem internet; isto só leva e traz as diferenças. */
(function (raiz) {
  'use strict';

  /* A edição mais recente vence, registro por registro. */
  function aplicarRemotos(estado, registros) {
    let mudou = false;
    (registros || []).forEach((r) => {
      if (!estado[r.colecao] || !r.dados) return;
      const local = estado[r.colecao][r.id];
      if (!local || r.atualizadoEm > local.atualizadoEm) {
        estado[r.colecao][r.id] = r.dados;
        mudou = true;
      }
    });
    return mudou;
  }

  const separa = (chave) => { const i = chave.indexOf('|'); return [chave.slice(0, i), chave.slice(i + 1)]; };

  function montarMudancas(estado, pendentes, limite = 300) {
    const mudancas = [];
    Object.keys(pendentes).slice(0, limite).forEach((chave) => {
      const [colecao, id] = separa(chave);
      const dados = estado[colecao] && estado[colecao][id];
      if (dados) mudancas.push({ colecao, id, atualizadoEm: dados.atualizadoEm, excluido: !!dados.excluido, dados });
      else delete pendentes[chave];
    });
    return mudancas;
  }

  /* Só tira da fila o que não foi editado de novo enquanto o envio acontecia. */
  function limparEnviados(pendentes, enviados, estado) {
    enviados.forEach((m) => {
      const atual = estado[m.colecao] && estado[m.colecao][m.id];
      if (!atual || atual.atualizadoEm === m.atualizadoEm) delete pendentes[m.colecao + '|' + m.id];
    });
  }

  /* Erros com nome: rede, http, resposta, ou o que o script devolveu (chave, pedido, falha). */
  async function chamar({ url, chave, corpo, buscar, tempo = 60000 }) {
    let resposta;
    try {
      resposta = await buscar(url, {
        method: 'POST',
        // text/plain evita a verificação prévia de CORS, que o Apps Script não atende.
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ chave, ...corpo }),
        redirect: 'follow',
        ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(tempo) } : {}),
      });
    } catch (e) {
      throw new Error('rede');
    }
    if (!resposta.ok) throw new Error('http');
    let r;
    try { r = await resposta.json(); } catch (e) { throw new Error('resposta'); }
    if (!r || !r.ok) throw new Error((r && r.erro) || 'falha');
    return r;
  }

  /* ---------- conectar um aparelho que já tinha registros ---------- */
  const trocaPessoa = (texto) => String(texto).split('|').map((p) => (p === 'p1' ? 'p2' : p === 'p2' ? 'p1' : p)).join('|');
  const CAMPOS_DE_PESSOA = ['pessoa', 'voto', 'treino', 'meta'];
  function trocarLado(r) {
    const novo = { ...r, id: trocaPessoa(r.id) };
    CAMPOS_DE_PESSOA.forEach((c) => { if (novo[c]) novo[c] = trocaPessoa(novo[c]); });
    return novo;
  }

  /* Nunca apaga: junta. Datas e nomes são os da planilha, se ela já tem jogo. */
  function juntarAoConectar({ estado, eu, registros, souEu }) {
    const junto = Object.fromEntries(Object.keys(estado).map((c) => [c, {}]));
    const pendentes = {};
    aplicarRemotos(junto, registros);
    const temJogo = !!(junto.config.jogo && !junto.config.jogo.excluido);
    const troca = eu && souEu && eu !== souEu ? trocarLado : (r) => r;
    Object.keys(estado).forEach((colecao) => {
      if (temJogo && (colecao === 'config' || colecao === 'pessoas')) return;
      Object.values(estado[colecao]).forEach((antigo) => {
        const r = troca(antigo);
        const naPlanilha = junto[colecao][r.id];
        if (naPlanilha && naPlanilha.atualizadoEm >= r.atualizadoEm) return;
        junto[colecao][r.id] = r;
        pendentes[colecao + '|' + r.id] = 1;
      });
    });
    const meu = eu && estado.pessoas[eu];
    const la = souEu && junto.pessoas[souEu];
    if (temJogo && meu && la) {
      const falta = ['altura', 'objetivo'].filter((c) => meu[c] && !la[c]);
      if (falta.length) {
        junto.pessoas[souEu] = { ...la, ...Object.fromEntries(falta.map((c) => [c, meu[c]])), atualizadoEm: Math.max(meu.atualizadoEm, la.atualizadoEm + 1) };
        pendentes['pessoas|' + souEu] = 1;
      }
    }
    return { estado: junto, pendentes };
  }

  /* O backup só devolve o que não existe mais aqui: não reescreve registro nem desfaz exclusão. */
  function restaurarBackup(estado, backup, pendentes) {
    let n = 0;
    Object.keys(estado).forEach((colecao) => {
      Object.values((backup && backup[colecao]) || {}).forEach((r) => {
        if (!r || !r.id || !r.atualizadoEm || estado[colecao][r.id]) return;
        estado[colecao][r.id] = r;
        pendentes[colecao + '|' + r.id] = 1;
        n += 1;
      });
    });
    return n;
  }

  /* ---------- código de conexão ---------- */
  const PREFIXO = 'maceio:';
  const codigo = (url, chave) => PREFIXO + btoa(JSON.stringify({ u: url, c: chave })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function lerCodigo(texto) {
    const m = String(texto || '').match(/maceio:([A-Za-z0-9_\-\s]+)/);
    if (!m) return null;
    try {
      const { u, c } = JSON.parse(atob(m[1].replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')));
      return typeof u === 'string' && typeof c === 'string' && u && c ? { url: u, chave: c } : null;
    } catch (e) {
      return null;
    }
  }
  const urlValida = (url, local = false) => /^https:\/\/script\.google\.com\/(a\/macros\/[^/?#]+|macros)\/s\/[\w-]+\/exec$/.test(url)
    || (local && /^http:\/\/(localhost|127\.0\.0\.1):\d+\/exec$/.test(url));

  const api = { aplicarRemotos, montarMudancas, limparEnviados, chamar, juntarAoConectar, restaurarBackup, codigo, lerCodigo, urlValida };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Sincronia = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
