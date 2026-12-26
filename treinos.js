/* Maceió 2027: regras dos planos de treino. Só contas. O plano de cada pessoa fica na planilha; aqui não há nenhum. */
(function (raiz) {
  'use strict';
  const R = typeof module !== 'undefined' && module.exports ? require('./regras.js') : raiz.Regras;

  const CAMINHADA = 300; // segundos andando antes e depois da corrida
  const planoDe = (estado, pessoa) => R.vivo(estado, 'planos', pessoa);

  /* ---------- semanas ---------- */
  /* `inicio` é uma segunda-feira. 0: ainda não começou. */
  function semanaDoPlano(inicio, hoje) {
    if (!inicio || hoje < inicio) return 0;
    return Math.floor(R.diasEntre(inicio, hoje) / 7) + 1;
  }
  const tipoDaSemana = (s) => (s <= 2 ? 'inicio' : s >= 7 && (s - 7) % 5 === 0 ? 'leve' : 'normal');
  function faseDe(plano, semana) {
    const f = (plano.fases || []).find((x) => semana >= x.de && (!x.ate || semana <= x.ate));
    return f ? f.texto : '';
  }

  /* ---------- um dia ---------- */
  /* O dia como deve ser feito naquela semana: séries ajustadas e trocas aplicadas, sem mexer no plano. */
  function diaDoPlano(plano, semana, indice) {
    const d = plano.dias[indice];
    const tipo = tipoDaSemana(Math.max(1, semana));
    const menos = tipo === 'normal' ? 0 : 1;
    return {
      ...d, indice, tipo,
      blocos: (d.blocos || []).map((b) => ({
        ...b,
        series: Math.max(1, b.series - menos),
        itens: b.itens.map(({ troca, ...item }) => (troca && troca.quando.includes(tipo) ? { ex: troca.ex, reps: troca.reps, nota: troca.nota, segura: troca.segura } : item)),
      })),
    };
  }

  /* A sessão vira uma fila: no bi-set, os itens da mesma série se emendam e o descanso vem depois do último. */
  function passos(dia) {
    const fila = [];
    dia.blocos.forEach((b, bloco) => {
      for (let serie = 1; serie <= b.series; serie += 1) {
        b.itens.forEach((item, i) => fila.push({ bloco, serie, series: b.series, i, item, descanso: i === b.itens.length - 1 ? b.descanso : 0 }));
      }
    });
    if (fila.length) fila[fila.length - 1].descanso = 0;
    return fila;
  }

  /* ---------- corrida ---------- */
  function corridaDe(plano, semana, qual) {
    const s = Math.max(1, semana);
    const linha = (plano.corrida || []).find((c) => !c.ate || s <= c.ate);
    if (!linha) return [];
    let trechos = tipoDaSemana(s) === 'leve' ? linha.curta : linha[qual];
    if (!Array.isArray(trechos)) trechos = [[1, Math.min(trechos.maximo, trechos.minutos + trechos.soma * Math.max(0, s - trechos.de)) * 60, 0]];
    const meio = [];
    trechos.forEach(([vezes, correr, andar]) => {
      for (let i = 0; i < vezes; i += 1) {
        meio.push({ tipo: 'correr', s: correr });
        if (andar) meio.push({ tipo: 'andar', s: andar });
      }
    });
    if (meio.length && meio[meio.length - 1].tipo === 'andar') meio.pop();
    return [{ tipo: 'andar', s: CAMINHADA, aquece: true }, ...meio, { tipo: 'andar', s: CAMINHADA, aquece: true }];
  }
  function ondeEstou(trechos, segundos) {
    let t = Math.max(0, segundos);
    for (let i = 0; i < trechos.length; i += 1) {
      if (t < trechos[i].s) return { i, resta: Math.ceil(trechos[i].s - t), acabou: false };
      t -= trechos[i].s;
    }
    return { i: Math.max(0, trechos.length - 1), resta: 0, acabou: true };
  }

  /* ---------- o que já foi feito ---------- */
  const sessoesDe = (estado, pessoa) => R.vivos(estado, 'sessoes').filter((s) => s.pessoa === pessoa);
  function feitosNaSemana(estado, pessoa, hoje) {
    const seg = R.segundaDe(hoje);
    const dom = R.somaDias(seg, 6);
    return new Set(sessoesDe(estado, pessoa).filter((s) => s.dia >= seg && s.dia <= dom).map((s) => s.indice));
  }

  /* O treino a propor: o de hoje; senão, o primeiro que ficou para trás nesta semana. Quem já treinou hoje descansa. */
  function sugestao(estado, pessoa, hoje) {
    const plano = planoDe(estado, pessoa);
    if (!plano) return null;
    if (sessoesDe(estado, pessoa).some((s) => s.dia === hoje)) return null;
    const feitos = feitosNaSemana(estado, pessoa, hoje);
    const diaDaSemana = R.diasEntre(R.segundaDe(hoje), hoje) + 1;
    const deHoje = plano.dias.findIndex((d, i) => d.semana === diaDaSemana && !feitos.has(i));
    if (deHoje >= 0) return { indice: deHoje, motivo: 'hoje' };
    const atrasado = plano.dias.findIndex((d, i) => d.semana < diaDaSemana && !feitos.has(i));
    return atrasado >= 0 ? { indice: atrasado, motivo: 'atrasado' } : null;
  }

  /* A do mesmo treino (`indice`) vem primeiro: o exercício pode ser pesado na segunda e leve na sexta. */
  function ultimaCarga(estado, pessoa, ex, indice) {
    const com = sessoesDe(estado, pessoa).filter((s) => s.cargas && s.cargas[ex] !== undefined)
      .sort((a, b) => (a.dia === b.dia ? b.criadoEm - a.criadoEm : a.dia < b.dia ? 1 : -1));
    const vale = com.find((s) => s.indice === indice) || com[0];
    return vale ? vale.cargas[ex] : null;
  }

  /* ---------- conferência de um plano antes de ir para a planilha ---------- */
  function validar(plano, idsConhecidos) {
    const erros = [];
    const texto = (v) => typeof v === 'string' && v.length > 0;
    if (!plano || !Array.isArray(plano.dias) || !plano.dias.length) return ['plano sem dias'];
    ['titulo', 'atividade', 'aquecimento'].forEach((c) => { if (!texto(plano[c])) erros.push(`falta ${c}`); });
    if (!['ela', 'ele'].includes(plano.boneco)) erros.push('boneco precisa ser ela ou ele');
    const confere = (ex, onde) => { if (!idsConhecidos.includes(ex)) erros.push(`${onde}: exercício desconhecido "${ex}"`); };
    plano.dias.forEach((d, i) => {
      const onde = `dia ${i + 1}`;
      if (!texto(d.nome) || !(d.semana >= 1 && d.semana <= 7)) erros.push(`${onde}: nome ou dia da semana`);
      if (d.corrida && !corridaDe(plano, 1, d.corrida).length) erros.push(`${onde}: corrida sem tabela`);
      if (!d.corrida && !(d.blocos || []).length) erros.push(`${onde}: sem exercícios`);
      (d.blocos || []).forEach((b) => {
        if (!(b.series >= 1) || !(b.descanso >= 0) || !(b.itens || []).length) erros.push(`${onde}: bloco incompleto`);
        (b.itens || []).forEach((x) => {
          confere(x.ex, onde);
          if (!texto(x.reps)) erros.push(`${onde}: ${x.ex} sem repetições`);
          if (x.troca) { confere(x.troca.ex, onde); if (!texto(x.troca.reps) || !Array.isArray(x.troca.quando)) erros.push(`${onde}: troca incompleta`); }
        });
      });
    });
    return erros;
  }

  const api = { planoDe, semanaDoPlano, tipoDaSemana, faseDe, diaDoPlano, passos, corridaDe, ondeEstou, sessoesDe, feitosNaSemana, sugestao, ultimaCarga, validar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Treinos = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
