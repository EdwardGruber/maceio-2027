/* Maceió 2027: regras do jogo. Só contas: nada de tela, rede ou armazenamento. */
(function (raiz) {
  'use strict';

  const COLECOES = ['config', 'pessoas', 'pesos', 'treinos', 'agua', 'sono', 'reacoes', 'corpo', 'pedidos', 'metas', 'escolhas', 'votos', 'planos', 'sessoes'];
  const PONTOS = { treino: 3, agua: 1, sono: 1 };
  const PONTOS_DO_DIA = 5;
  const SONO_MINIMO = 420;
  const DIAS_DO_DEPOIS = 7;

  const estadoNovo = () => Object.fromEntries(COLECOES.map((c) => [c, {}]));
  const vivos = (estado, colecao) => Object.values(estado[colecao] || {}).filter((r) => !r.excluido);
  const vivo = (estado, colecao, id) => { const r = (estado[colecao] || {})[id]; return r && !r.excluido ? r : null; };
  const outra = (pessoa) => (pessoa === 'p1' ? 'p2' : 'p1');

  /* ---------- datas (AAAA-MM-DD; a conta é em UTC para o horário de verão não atrapalhar) ---------- */
  const doisDigitos = (n) => String(n).padStart(2, '0');
  const hojeLocal = (d = new Date()) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
  const emUtc = (dia) => { const [a, m, d] = dia.split('-').map(Number); return Date.UTC(a, m - 1, d); };
  const somaDias = (dia, n) => new Date(emUtc(dia) + n * 864e5).toISOString().slice(0, 10);
  const diasEntre = (a, b) => Math.round((emUtc(b) - emUtc(a)) / 864e5);
  const segundaDe = (dia) => somaDias(dia, -((new Date(emUtc(dia)).getUTCDay() + 6) % 7));

  /* ---------- período ---------- */
  const config = (estado) => { const c = vivo(estado, 'config', 'jogo'); return c && c.inicio && c.viagem ? c : null; };
  function diaVale(estado, dia) {
    const c = config(estado);
    return !!c && dia >= c.inicio && dia < c.viagem;
  }
  const podeEditar = (estado, dia, hoje) => (dia === hoje || dia === somaDias(hoje, -1)) && diaVale(estado, dia);
  const faltam = (estado, hoje) => { const c = config(estado); return c ? diasEntre(hoje, c.viagem) : null; };
  const liberaDepois = (estado, hoje) => { const f = faltam(estado, hoje); return f !== null && f <= DIAS_DO_DEPOIS; };

  /* ---------- um dia ---------- */
  function pesoEm(estado, pessoa, dia) {
    const lista = vivos(estado, 'pesos').filter((r) => r.pessoa === pessoa).sort((a, b) => (a.dia < b.dia ? -1 : 1));
    if (!lista.length) return null;
    const ate = lista.filter((r) => r.dia <= dia);
    return (ate.length ? ate[ate.length - 1] : lista[0]).kg;
  }

  const metaAgua = (kg) => Math.min(4000, Math.round((kg * 35) / 50) * 50);

  function resumoDia(estado, pessoa, dia) {
    const treinos = vivos(estado, 'treinos').filter((r) => r.pessoa === pessoa && r.dia === dia).sort((a, b) => a.criadoEm - b.criadoEm);
    const kg = pesoEm(estado, pessoa, dia);
    const meta = kg ? metaAgua(kg) : null;
    const agua = vivo(estado, 'agua', `${pessoa}|${dia}`);
    const ml = agua ? agua.ml : 0;
    const sono = vivo(estado, 'sono', `${pessoa}|${dia}`);
    const treinou = treinos.length > 0;
    const aguaOk = meta !== null && ml >= meta;
    const sonoOk = !!sono && sono.minutos >= SONO_MINIMO;
    const pontos = diaVale(estado, dia) ? (treinou ? PONTOS.treino : 0) + (aguaOk ? PONTOS.agua : 0) + (sonoOk ? PONTOS.sono : 0) : 0;
    return { treinos, treinou, ml, meta, aguaPct: meta === null ? null : Math.floor((ml / meta) * 100), aguaOk, sono, sonoOk, pontos };
  }

  /* ---------- somas ---------- */
  function diasValidos(estado, hoje, de, ate) {
    const c = config(estado);
    if (!c) return [];
    const fim = [somaDias(c.viagem, -1), hoje, ate || hoje].sort()[0];
    const lista = [];
    for (let d = de && de > c.inicio ? de : c.inicio; d <= fim; d = somaDias(d, 1)) lista.push(d);
    return lista;
  }
  const somaPontos = (estado, pessoa, dias) => dias.reduce((s, d) => s + resumoDia(estado, pessoa, d).pontos, 0);
  const total = (estado, pessoa, hoje) => somaPontos(estado, pessoa, diasValidos(estado, hoje));
  const diasDeTreino = (estado, pessoa, hoje) => diasValidos(estado, hoje).filter((d) => resumoDia(estado, pessoa, d).treinou).length;
  const pontosDaSemana = (estado, pessoa, segunda, hoje) => somaPontos(estado, pessoa, diasValidos(estado, hoje, segunda, somaDias(segunda, 6)));

  /* De onde vieram os pontos de cada um. A soma dos três é o total. */
  function origem(estado, pessoa, hoje) {
    const dias = diasValidos(estado, hoje).map((d) => resumoDia(estado, pessoa, d));
    const vezes = (campo) => dias.filter((d) => d[campo]).length;
    return { treino: vezes('treinou') * PONTOS.treino, agua: vezes('aguaOk') * PONTOS.agua, sono: vezes('sonoOk') * PONTOS.sono };
  }

  /* Quem levou a semana que começa em `seg`: 'p1', 'p2' ou 'empate'. Vazio enquanto ela não fecha:
     uma semana só entra quando o domingo dela passou, ou a viagem começou. */
  function vencedorDaSemana(estado, seg, hoje) {
    const c = config(estado);
    if (!c) return '';
    const ultimo = somaDias(c.viagem, -1);
    const fim = [somaDias(seg, 6), ultimo].sort()[0];
    if (seg > ultimo || fim < c.inicio || fim >= hoje) return '';
    const a = pontosDaSemana(estado, 'p1', seg, hoje);
    const b = pontosDaSemana(estado, 'p2', seg, hoje);
    return a === b ? 'empate' : a > b ? 'p1' : 'p2';
  }

  function semanas(estado, hoje) {
    const r = { p1: 0, p2: 0, empates: 0 };
    const c = config(estado);
    if (!c) return r;
    for (let seg = segundaDe(c.inicio); seg < c.viagem; seg = somaDias(seg, 7)) {
      const v = vencedorDaSemana(estado, seg, hoje);
      if (!v) break;
      r[v === 'empate' ? 'empates' : v] += 1;
    }
    return r;
  }

  /* A última semana com resultado que não muda mais: a de antes desta, ou esta mesma quando a viagem a encerra no meio.
     Fechada não basta: o último dia ainda aceita correção até o fim do dia seguinte, e o vencedor pode virar. Por isso
     a semana só entra aqui a partir de terça. Vazio também uma semana depois da última: é só o que dá para festejar. */
  function semanaDecidida(estado, hoje) {
    const c = config(estado);
    if (!c) return null;
    const atual = segundaDe(hoje);
    const ultimoDia = (s) => [somaDias(s, 6), somaDias(c.viagem, -1)].sort()[0];
    const seg = [atual, somaDias(atual, -7)].find((s) => vencedorDaSemana(estado, s, hoje) && !podeEditar(estado, ultimoDia(s), hoje));
    return seg ? { seg, vencedor: vencedorDaSemana(estado, seg, hoje), p1: pontosDaSemana(estado, 'p1', seg, hoje), p2: pontosDaSemana(estado, 'p2', seg, hoje) } : null;
  }

  function sequencia(estado, pessoa, hoje) {
    const treinou = (d) => diaVale(estado, d) && resumoDia(estado, pessoa, d).treinou;
    let d = treinou(hoje) ? hoje : somaDias(hoje, -1);
    let n = 0;
    while (treinou(d)) { n += 1; d = somaDias(d, -1); }
    return n;
  }

  function medias(estado, pessoa, hoje) {
    const dias = diasValidos(estado, hoje).map((d) => resumoDia(estado, pessoa, d));
    const media = (v) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);
    const comAgua = dias.filter((d) => d.ml > 0 && d.meta !== null).map((d) => Math.min(100, (d.ml / d.meta) * 100));
    const comSono = dias.filter((d) => d.sono);
    const inteiro = (v) => (v === null ? null : Math.round(v));
    return { agua: inteiro(media(comAgua)), sono: inteiro(media(comSono.map((d) => d.sono.minutos))), nota: media(comSono.map((d) => d.sono.nota)) };
  }

  function placar(estado, hoje) {
    const p1 = total(estado, 'p1', hoje);
    const p2 = total(estado, 'p2', hoje);
    if (p1 !== p2) return { p1, p2, lider: p1 > p2 ? 'p1' : 'p2', diferenca: Math.abs(p1 - p2), criterio: 'pontos' };
    const d1 = diasDeTreino(estado, 'p1', hoje);
    const d2 = diasDeTreino(estado, 'p2', hoje);
    if (d1 !== d2) return { p1, p2, lider: d1 > d2 ? 'p1' : 'p2', diferenca: 0, criterio: 'dias' };
    return { p1, p2, lider: null, diferenca: 0, criterio: 'empate' };
  }

  function resultadoDosVotos(estado) {
    const a = vivo(estado, 'votos', 'p1');
    const b = vivo(estado, 'votos', 'p2');
    if (!a || !b) return { completo: false, vencedor: null };
    return { completo: true, vencedor: a.voto === b.voto ? a.voto : null };
  }

  const api = {
    COLECOES, PONTOS, PONTOS_DO_DIA, SONO_MINIMO, estadoNovo, vivos, vivo, outra,
    hojeLocal, somaDias, diasEntre, segundaDe, config, diaVale, podeEditar, faltam, liberaDepois,
    pesoEm, metaAgua, resumoDia, diasValidos, total, diasDeTreino, pontosDaSemana, origem, vencedorDaSemana, semanaDecidida, semanas, sequencia, medias, placar, resultadoDosVotos,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Regras = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
