/* Maceió 2027: telas do plano de treino. Como telas.js, só monta HTML; quem controla é o treino-app.js. */
(function (raiz) {
  'use strict';
  const noNode = typeof module !== 'undefined' && module.exports;
  const R = noNode ? require('./regras.js') : raiz.Regras;
  const D = noNode ? require('./desenhos.js') : raiz.Desenhos;
  const P = noNode ? require('./treinos.js') : raiz.Treinos;
  const B = noNode ? require('./boneco.js') : raiz.Boneco;
  const Telas = noNode ? require('./telas.js') : raiz.Telas;
  const { esc, icone, onda } = D;

  const DIAS = ['', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  const ELASTICOS = ['sem', 'leve', 'médio', 'forte'];
  const PASSO = { kg: 1, placa: 5, elastico: 1 };
  const exercicio = (id) => ({ id, nome: id, dicas: [], erros: [], carga: null, ...B.EXERCICIOS[id] });
  const vezes = (reps) => (/^\d+( a \d+)?$/.test(reps) ? `${reps} vezes` : reps);
  const relogio = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const botao = (acao, texto, classe = '', extra = '') => `<button type="button" class="btn ${classe}" data-acao="${acao}" ${extra}>${texto}</button>`;
  const elo = (acao, texto, extra = '') => `<button type="button" class="elo" data-acao="${acao}" ${extra}>${texto}</button>`;
  const topo = (titulo, direita = '') => `<header class="topo"><div class="linha"><h1>${titulo}</h1>${direita}</div></header>${onda}`;
  const textoCarga = (tipo, v) => (tipo === 'elastico' ? ELASTICOS[v] || ELASTICOS[0] : `${String(v).replace('.', ',')} kg`);

  /* "3 de 8 feitos, faltam 5", com a barra embaixo. */
  const falta = (n) => (n <= 0 ? 'tudo feito' : n === 1 ? 'falta 1' : `faltam ${n}`);
  const conta = (feitos, total, um, varios = `${um}s`) => `${feitos} de ${total} ${total === 1 ? um : varios}`;
  /* É contagem, não medida: um gomo por treino ou exercício. */
  const andamento = (feitos, total, um, varios) => `<p class="andamento">${conta(feitos, total, um, varios)}, <span>${falta(total - feitos)}</span></p><div class="gomos" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i${i < feitos ? ' class="feito"' : ''}></i>`).join('')}</div>`;
  /* "2 min", "1 min 30 s", "45 s": descanso escrito como duração, não como hora. */
  const pausa = (s) => [Math.floor(s / 60) ? `${Math.floor(s / 60)} min` : '', s % 60 ? `${s % 60} s` : ''].filter(Boolean).join(' ') || '0 s';

  const semanaDe = (ctx) => P.semanaDoPlano((R.vivo(ctx.estado, 'pessoas', ctx.eu) || {}).inicioTreino, ctx.hoje);

  function resumoDoDia(plano, semana, i) {
    const d = P.diaDoPlano(plano, semana, i);
    if (d.corrida) {
      const correr = P.corridaDe(plano, semana, d.corrida).filter((x) => x.tipo === 'correr');
      const iguais = correr.every((x) => x.s === correr[0].s);
      return iguais && correr.length > 1 ? `${correr.length} × ${Telas.horas(Math.floor(correr[0].s / 60))}${correr[0].s % 60 ? ' 30' : ''} correndo` : `${correr.map((x) => Telas.horas(Math.round(x.s / 60))).join(' e ')} correndo`;
    }
    const bi = d.blocos.filter((b) => b.itens.length > 1).length;
    return bi ? `${bi} ${bi === 1 ? 'bi-set' : 'bi-sets'}` : `${d.blocos.length} ${d.blocos.length === 1 ? 'exercício' : 'exercícios'}`;
  }

  /* ---------- cartão na tela Hoje ---------- */
  function cartao(ctx) {
    const plano = P.planoDe(ctx.estado, ctx.eu);
    if (!plano) return '';
    // Escuro quando há o que fazer; claro quando o dia já está resolvido.
    const peca = (titulo, linha, leve) => `<button type="button" class="cartao-treino ${leve ? 'leve' : ''}" data-acao="ir" data-vista="treino"><span><b>${esc(titulo)}</b><small>${linha}</small></span>${icone('depois', 20)}</button>`;
    if (ctx.sessao) return peca('Continuar o treino', esc(plano.dias[ctx.sessao.indice].nome));
    const semana = semanaDe(ctx);
    if (!semana) return peca('Seu plano de treino chegou', 'Veja os dias e escolha quando começar');
    const s = P.sugestao(ctx.estado, ctx.eu, ctx.hoje);
    if (s) return peca(`${s.motivo === 'hoje' ? 'Treino de hoje' : 'Ficou para trás'}: ${plano.dias[s.indice].nome}`, resumoDoDia(plano, semana, s.indice));
    const feitos = P.feitosNaSemana(ctx.estado, ctx.eu, ctx.hoje);
    const quantos = plano.dias.filter((d, i) => feitos.has(i)).length;
    const deHoje = P.sessoesDe(ctx.estado, ctx.eu).filter((x) => x.dia === ctx.hoje).sort((a, b) => a.criadoEm - b.criadoEm).pop();
    const titulo = deHoje ? `Feito hoje: ${deHoje.nome}` : quantos >= plano.dias.length ? 'Semana completa' : 'Hoje é descanso';
    return peca(titulo, `${quantos} de ${plano.dias.length} treinos na semana`, true);
  }

  /* ---------- a semana ---------- */
  function semanaInteira(ctx, plano) {
    const semana = semanaDe(ctx);
    const seg = R.segundaDe(ctx.hoje);
    const proxima = R.somaDias(seg, 7);
    if (!semana) {
      const marcada = (R.vivo(ctx.estado, 'pessoas', ctx.eu) || {}).inicioTreino;
      return `<section class="bloco vazio"><h2>${marcada ? `Começa em ${Telas.diaExtenso(marcada)}` : 'Quando você começa?'}</h2><p>As duas primeiras semanas são mais leves. Escolha uma segunda-feira para contar a partir dela.</p>
        ${botao('comecar-plano', ctx.hoje === seg ? 'Começar hoje' : 'Começar nesta semana', 'cheio', `data-dia="${seg}"`)}${botao('comecar-plano', `Começar em ${Telas.diaMes(proxima)}`, 'suave', `data-dia="${proxima}"`)}</section>${lista(ctx, plano, 1, true)}${detalhes(plano)}`;
    }
    return `<p class="faixa">${esc(P.faseDe(plano, semana))}</p>${lista(ctx, plano, semana, false)}${corpoDaSemana(ctx, plano, semana)}${detalhes(plano)}${elo('mudar-inicio', 'Mudar a data de início')}`;
  }

  /* O manequim em pé, de frente e de costas, com os músculos que os treinos do plano já trabalharam desde segunda:
     vermelho em quem teve exercício próprio, rosado em quem só ajudou, como na tela de cada exercício. Treino só com foto, fora do plano, não diz que músculo usou. */
  function corpoDaSemana(ctx, plano, semana) {
    const m = P.musculosDaSemana(ctx.estado, ctx.eu, ctx.hoje, semana, (id) => B.EXERCICIOS[id]);
    const n = P.ordemDosMusculos(m.feitos);
    // O lado do quadril não tem desenho próprio: pinta o glúteo.
    const tons = (nomes) => Object.fromEntries(nomes.map((k) => [k === 'gluteoMedio' ? 'gluteo' : k, true]));
    const corpo = B.corpoInteiro(plano.boneco, { forca: tons(n.direto), ajuda: tons(n.apoio) });
    const nomes = (lista, texto) => lista.filter((k) => MUSCULOS[k]).map(texto || ((k) => MUSCULOS[k])).join(', ');
    // Na lista, as séries dizem quem trabalhou mais: a cor só separa quem teve exercício próprio de quem ajudou.
    const direto = nomes(n.direto, (k) => `${MUSCULOS[k]} ${m.feitos[k].direto}`);
    const apoio = nomes(n.apoio);
    const faltam = nomes(m.faltam);
    const falado = direto ? `Séries por músculo: ${direto}.${apoio ? ` Ajudaram: ${apoio}.` : ''}` : 'Ainda nenhum músculo pintado nesta semana.';
    return `<section class="bloco corpo-semana"><h2>Corpo da semana</h2>
      <p class="mudo">${direto ? 'O que os treinos do plano já trabalharam desde segunda.' : 'Os músculos se pintam conforme você faz os treinos do plano.'}</p>
      <div class="mapa-corpo"><svg role="img" aria-label="Manequim de frente e de costas. ${falado}" viewBox="${corpo.caixa}">${corpo.svg}</svg>
        <p class="mudo" aria-hidden="true"><span>Frente</span><span>Costas</span></p></div>
      <p class="musculos">${direto ? `<span><i class="forca"></i><b>Séries por músculo:</b> ${direto}</span>` : ''}${apoio ? `<span><i class="ajuda"></i><b>Ajudaram:</b> ${apoio}</span>` : ''}${faltam ? `<span><i class="falta"></i><b>Ainda vêm:</b> ${faltam}</span>` : ''}</p></section>`;
  }

  function lista(ctx, plano, semana, sóLer) {
    const feitos = P.feitosNaSemana(ctx.estado, ctx.eu, ctx.hoje);
    const s = sóLer ? null : P.sugestao(ctx.estado, ctx.eu, ctx.hoje);
    const quantos = plano.dias.filter((d, i) => feitos.has(i)).length;
    const seg = R.segundaDe(ctx.hoje);
    const sessoes = P.sessoesDe(ctx.estado, ctx.eu).filter((x) => x.dia >= seg);
    return `${sóLer ? '' : `<section class="semana-feita">${andamento(quantos, plano.dias.length, 'treino feito', 'treinos feitos')}</section>`}<div class="dias-treino">${plano.dias.map((d, i) => {
      const feito = !sóLer && feitos.has(i);
      const meio = sóLer || feito ? null : P.andamento(plano, semana, i, ctx.marcas, ctx.hoje);
      // Feito no plano não é ponto no placar: enquanto o dia ainda aceita foto, o cartão avisa que ela falta.
      const semFoto = feito && sessoes.some((x) => x.indice === i && R.podeEditar(ctx.estado, x.dia, ctx.hoje) && !R.resumoDia(ctx.estado, ctx.eu, x.dia).treinou);
      return `<button type="button" class="dia-treino ${feito ? 'feito' : ''}" ${s && s.indice === i ? 'aria-current="true"' : ''} data-acao="${sóLer ? 'ver-dia' : 'abrir-treino'}" data-indice="${i}">
        <span><small>${DIAS[d.semana] || ''}${feito ? `, feito${semFoto ? '. Falta a foto para os 3 pontos' : ''}` : ''}</small><b>${esc(d.nome)}</b><small>${resumoDoDia(plano, semana, i)}${meio && meio.feitos ? `, ${conta(meio.feitos, meio.total, 'marcado')}` : ''}</small></span>${feito ? `<i class="selo">${icone('certo', 14)}</i>` : ''}${icone('depois', 20)}</button>`;
    }).join('')}</div>`;
  }

  const detalhes = (plano) => `<details class="bloco"><summary>Aquecimento e regras do plano</summary><p>${esc(plano.aquecimento)}</p><ul class="dicas">${(plano.regras || []).map((r) => `<li>${esc(r)}</li>`).join('')}</ul></details>
    <details class="bloco"><summary>Como evolui</summary><dl class="fases">${(plano.fases || []).map((f) => `<dt>${f.ate === f.de ? `Semana ${f.de}` : f.ate ? `Semanas ${f.de} a ${f.ate}` : `Da semana ${f.de} em diante`}</dt><dd>${esc(f.texto)}</dd>`).join('')}</dl></details>`;

  /* O que tem num dia, sem começar: vai para a folha. Com `marcar` ({ feitos, pronto }), cada exercício ganha um check. */
  function dentroDoDia(plano, semana, i, marcar) {
    const d = P.diaDoPlano(plano, Math.max(1, semana), i);
    const itens = marcar ? P.itensParaMarcar(plano, Math.max(1, semana), i) : [];
    const feitos = itens.filter((x) => marcar.pronto || marcar.feitos.includes(x.chave)).length;
    const cabeca = !marcar ? '' : marcar.pronto ? `<p class="faixa">${icone('certo', 14)} Treino feito nesta semana</p>`
      : `${andamento(feitos, itens.length, d.corrida ? 'feita' : 'exercício feito', d.corrida ? 'feitas' : 'exercícios feitos')}<p class="mudo modos">${d.corrida ? 'Marque quando terminar, ou corra com o relógio do app.' : 'Marque cada exercício que fizer, ou siga o passo a passo com séries e descanso.'}</p>`;
    const check = (chave, nome) => {
      if (!marcar) return '';
      if (marcar.pronto) return `<i class="marca feita">${icone('certo', 18)}</i>`;
      const sim = marcar.feitos.includes(chave);
      return `<button type="button" class="marca" data-acao="marcar" data-indice="${i}" data-chave="${chave}" aria-pressed="${sim}" aria-label="${esc(nome)}: ${sim ? 'feito, tocar para desmarcar' : 'marcar como feito'}">${icone('certo', 18)}</button>`;
    };
    if (d.corrida) {
      return `${cabeca}${marcar ? `<div class="ex-marcavel">${check('corrida', 'Corrida')}<p class="ex-linha"><b>Corrida completa</b></p></div>` : ''}<p>Ande 5 minutos antes e 5 depois.</p><ul class="dicas">${juntar(P.corridaDe(plano, Math.max(1, semana), d.corrida)).map((x) => `<li>${x}</li>`).join('')}</ul>`;
    }
    // O nome vem primeiro; séries e descanso, embaixo. No bi-set, o que vale para os dois fica no título do bloco.
    const series = (b) => `${b.series} ${b.series === 1 ? 'série' : 'séries'}`;
    return cabeca + d.blocos.map((b, n) => {
      const bi = b.itens.length > 1;
      return `<div class="resumo-bloco">${bi ? `<p class="mudo">Bi-set: ${series(b)} emendando os dois, descanso ${pausa(b.descanso)}</p>` : ''}${b.itens.map((x, k) => `<div class="ex-marcavel">${check(`${n}.${k}`, exercicio(x.ex).nome)}<button type="button" class="ex-linha" data-acao="ver-exercicio" data-ex="${esc(x.ex)}"><span><b>${esc(exercicio(x.ex).nome)}</b><small>${bi ? esc(vezes(x.reps)) : `${series(b)} de ${esc(vezes(x.reps))}, descanso ${pausa(b.descanso)}`}</small></span>${icone('depois', 16)}</button></div>`).join('')}</div>`;
    }).join('');
  }
  function juntar(trechos) {
    const meio = trechos.filter((x) => !x.aquece);
    const correr = meio.filter((x) => x.tipo === 'correr');
    const andar = meio.filter((x) => x.tipo === 'andar');
    const min = (s) => `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
    if (correr.length > 1 && correr.every((x) => x.s === correr[0].s)) return [`${correr.length} vezes: ${min(correr[0].s)} correndo e ${min(andar[0].s)} andando`];
    return meio.map((x) => `${min(x.s)} ${x.tipo === 'correr' ? 'correndo' : 'andando'}`);
  }

  /* ---------- palco do boneco ---------- */
  /* A legenda sai dos mesmos campos que pintam o desenho (`forca` e `ajuda`), para o texto nunca dizer uma cor que não está lá. */
  const MUSCULOS = {
    abdomen: 'abdômen', antebraco: 'antebraço', biceps: 'bíceps', dorsal: 'costas', gluteo: 'glúteo', gluteoMedio: 'lado do quadril', lombar: 'lombar', obliquo: 'lateral do abdômen',
    ombro: 'ombro', panturrilha: 'panturrilha', peitoral: 'peitoral', posterior: 'posterior da coxa', quadriceps: 'coxa da frente', trapezio: 'trapézio', triceps: 'tríceps',
  };
  const nomesDe = (grupo) => Object.keys(grupo || {}).filter((k) => grupo[k] && MUSCULOS[k]).map((k) => MUSCULOS[k]).join(', ');
  function legenda(e) {
    const forca = nomesDe(e.forca);
    const ajuda = nomesDe(e.ajuda);
    if (!forca && !ajuda) return '';
    return `<p class="musculos">${forca ? `<span><i class="forca"></i><b>Trabalha:</b> ${forca}</span>` : ''}${ajuda ? `<span><i class="ajuda"></i><b>Ajuda:</b> ${ajuda}</span>` : ''}</p>`;
  }
  /* `pausa`: null tira o botão de pausar (na corrida, quem pausa é o relógio). */
  const palco = (ex, quem, lento, pausa = false) => {
    const e = B.EXERCICIOS[ex];
    return e ? `<section class="palco-treino"><svg role="img" aria-label="${esc(e.nome)}" viewBox="${e.caixa}" data-ex="${esc(ex)}" data-quem="${quem}">${B.desenhar(e, 0, 0, quem)}</svg>
      <div class="controles"><p class="fase-mov"></p><div>${pausa === null ? '' : `<button type="button" class="pausa" data-acao="pausar" aria-pressed="${!!pausa}">${pausa ? 'Continuar' : 'Pausar'}</button>`}<button type="button" class="lento" data-acao="lento" aria-pressed="${!!lento}">Câmera lenta</button></div></div></section>${legenda(e)}` : '';
  };
  const comoFazer = (e, nota) => `${nota ? `<p class="faixa">${esc(nota)}</p>` : ''}${e.dicas.length ? `<section class="bloco"><h2>Como fazer</h2><ul class="dicas">${e.dicas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section><section class="bloco"><h2>Evite</h2><ul class="dicas">${e.erros.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}`;

  /* `volta`: o nome do treino de onde a pessoa veio, para o botão que devolve a lista. */
  function verExercicio(ex, quem, volta) {
    const e = exercicio(ex);
    return `<div class="so-exercicio">${volta ? `<button type="button" class="elo volta" data-acao="voltar-dia">${icone('antes', 16)}${esc(volta)}</button>` : ''}${palco(ex, quem, false)}${comoFazer(e)}</div>`;
  }

  /* ---------- sessão guiada ---------- */
  function sessao(ctx, plano) {
    const s = ctx.sessao;
    const dia = P.diaDoPlano(plano, s.semana, s.indice);
    const fila = P.passos(dia);
    const i = Math.min(s.passo, fila.length - 1);
    const atual = fila[i];
    const seguinte = fila[i + 1];
    const descansando = s.descansoAte && s.descansoAte > ctx.agora;
    const e = exercicio(atual.item.ex);
    const bloco = dia.blocos[atual.bloco];
    const emenda = seguinte && !atual.descanso;
    const rotulo = !seguinte ? 'Fiz! Terminar o treino' : emenda ? `Fiz! Emendar: ${exercicio(seguinte.item.ex).nome}` : 'Fiz! Descansar';
    // A pílula conta exercícios (o que a pessoa enxerga no plano); a barra, cada série já feita.
    return `<header class="topo topo-sessao"><div class="linha"><h1>${esc(dia.nome)}</h1><p class="pilula">Exercício ${atual.bloco + 1} de ${dia.blocos.length}</p></div><div class="avanco" role="img" aria-label="${i} de ${fila.length} séries feitas"><i style="width:${Math.round((i / fila.length) * 100)}%"></i></div></header>
      ${palco(atual.item.ex, plano.boneco, ctx.lento, !!ctx.pausado)}
      <div class="conteudo">
      <section class="serie"><h2>${bloco.itens.length > 1 ? 'Bi-set' : 'Série'} ${atual.serie} de ${atual.series}</h2>
        ${bloco.itens.map((x, n) => `${n ? '<p class="emenda">emenda, sem descanso</p>' : ''}<button type="button" class="item-treino ${!descansando && n < atual.i ? 'feito' : ''}" ${n === atual.i ? 'aria-current="true"' : ''} data-acao="ver-exercicio" data-ex="${esc(x.ex)}"><i>${bloco.itens.length > 1 ? n + 1 : icone('treino', 18)}</i><span><b>${esc(exercicio(x.ex).nome)}</b><small>${esc(vezes(x.reps))}</small></span></button>`).join('')}</section>
      ${atual.item.segura && !descansando ? `<section class="bloco linha segura"><p><b>Segurar ${atual.item.segura} segundos</b></p>${botao('segurar', 'Contar', 'suave', `data-s="${atual.item.segura}" id="segurar"`)}</section>` : ''}
      ${linhaDaCarga(ctx, s, e)}
      ${descansando ? `<section class="descanso"><span>Descanso</span><strong id="relogio">${relogio(Math.ceil((s.descansoAte - ctx.agora) / 1000))}</strong><p>Depois: ${esc(exercicio(atual.item.ex).nome)}, série ${atual.serie}</p>${botao('pular-descanso', 'Pular descanso', 'cheio')}</section>`
        : `<button type="button" class="cta fiz" data-acao="fiz"><span>${esc(rotulo)}</span></button>`}
      ${comoFazer(e, atual.item.nota)}
      <div class="linha">${i ? elo('voltar-passo', 'Voltar um passo') : '<span></span>'}${elo('largar-treino', 'Parar por aqui')}</div></div>`;
  }

  /* O que a pessoa escolheu agora ou usou da última vez; null: nunca disse. */
  function cargaDita(ctx, s, ex) {
    return s.cargas[ex] !== undefined ? s.cargas[ex] : P.ultimaCarga(ctx.estado, ctx.eu, ex, s.indice);
  }
  /* Sem nada dito, elástico começa no leve; na barra, no forte, que é o que mais ajuda. */
  function cargaAtual(ctx, s, ex) {
    const dita = cargaDita(ctx, s, ex);
    if (dita !== null) return dita;
    return exercicio(ex).carga === 'elastico' ? (ex === 'barra-elastico' ? 3 : 1) : 0;
  }
  function linhaDaCarga(ctx, s, e) {
    if (!e.carga) return '';
    const ultima = P.ultimaCarga(ctx.estado, ctx.eu, e.id, s.indice);
    return `<section class="bloco carga"><div><b>${e.carga === 'elastico' ? 'Elástico' : 'Carga'}</b><small>${ultima === null ? 'primeira vez' : `da última vez: ${textoCarga(e.carga, ultima)}`}</small></div>
      <div class="mexe"><button type="button" data-acao="carga" data-s="-${PASSO[e.carga]}" data-ex="${esc(e.id)}" aria-label="Diminuir">−</button><output>${textoCarga(e.carga, cargaAtual(ctx, s, e.id))}</output><button type="button" data-acao="carga" data-s="${PASSO[e.carga]}" data-ex="${esc(e.id)}" aria-label="Aumentar">+</button></div></section>`;
  }

  /* ---------- corrida ---------- */
  function corrida(ctx, plano) {
    const s = ctx.sessao;
    const dia = plano.dias[s.indice];
    const trechos = P.corridaDe(plano, s.semana, dia.corrida);
    const total = trechos.reduce((x, t) => x + t.s, 0);
    const passou = s.somado + (s.rodando ? (ctx.agora - s.desde) / 1000 : 0);
    const onde = P.ondeEstou(trechos, passou);
    const t = trechos[onde.i];
    const prox = trechos[onde.i + 1];
    const comecou = s.rodando || s.somado > 0;
    const nome = (x) => (x.tipo === 'correr' ? 'Corra leve' : x.aquece ? 'Caminhada' : 'Ande');
    return `<header class="topo topo-sessao"><div class="linha"><h1>${esc(dia.nome)}</h1><p class="pilula">${Telas.horas(Math.round(total / 60))}</p></div></header>
      ${palco(t.tipo === 'correr' ? 'corrida' : 'caminhada', plano.boneco, false, null)}
      <div class="conteudo"><section class="descanso ${t.tipo}"><span id="trecho">${nome(t)}</span><strong id="relogio">${relogio(onde.resta)}</strong><p id="proximo">${prox ? `Depois: ${nome(prox).toLowerCase()}, ${relogio(prox.s)}` : 'Último trecho'}</p></section>
      <div class="trechos" aria-hidden="true">${trechos.map((x, i) => `<i class="${x.tipo} ${i < onde.i ? 'foi' : i === onde.i ? 'agora' : ''}" style="flex:${x.s}"></i>`).join('')}</div>
      <button type="button" class="cta fiz" data-acao="corrida-${s.rodando ? 'pausa' : 'vai'}"><span>${s.rodando ? 'Pausar' : comecou ? 'Continuar' : 'Começar'}</span></button>
      <p class="mudo">Uma voz avisa quando correr e quando andar. Deixe a tela ligada: com o celular bloqueado, o aviso pode não tocar, mas o tempo continua certo.</p>
      <p class="faixa">Corra em ritmo de conversa. Se não consegue falar uma frase, ande.</p>
      <div class="linha">${comecou ? elo('terminar-corrida', 'Terminar agora') : '<span></span>'}${elo('largar-treino', 'Parar por aqui')}</div></div>`;
  }

  /* ---------- fim ---------- */
  function fim(ctx) {
    const f = ctx.fimDoTreino;
    const jaValeu = R.resumoDia(ctx.estado, ctx.eu, ctx.hoje).treinou;
    return `${topo('Treino completo')}<div class="conteudo"><section class="bloco vazio"><h2>${esc(f.nome)}</h2><p>${Telas.horas(f.minutos)}${f.series ? `, ${f.series} séries` : ''}. ${jaValeu ? 'O dia já valia os 3 pontos, mas a foto entra no feed.' : 'Falta a foto para valer os 3 pontos.'}</p></section>
      <button type="button" class="cta" data-acao="foto-treino" data-origem="camera">${icone('camera', 28)}<span>${jaValeu ? 'Postar a foto no feed' : 'Tirar foto do treino'}</span>${jaValeu ? '' : '<b>+3</b>'}</button>
      ${elo('foto-treino', 'Escolher da galeria', 'data-origem="galeria"')}${elo('fechar-fim', 'Agora não')}</div>`;
  }

  function treino(ctx) {
    const plano = P.planoDe(ctx.estado, ctx.eu);
    if (ctx.fimDoTreino) return fim(ctx);
    if (!plano) return `${topo('Treinos')}<div class="conteudo"><section class="bloco vazio"><p>Ainda não há plano de treino para você. Quando ele for enviado para a planilha, aparece aqui sozinho.</p>${botao('ir', 'Voltar para Hoje', 'suave', 'data-vista="hoje"')}</section></div>`;
    if (ctx.sessao && plano.dias[ctx.sessao.indice]) return plano.dias[ctx.sessao.indice].corrida ? corrida(ctx, plano) : sessao(ctx, plano);
    const semana = semanaDe(ctx);
    return `${topo('Treinos', semana ? `<p class="pilula">Semana ${semana}</p>` : '')}<div class="conteudo">${semanaInteira(ctx, plano)}</div>`;
  }

  Telas.treino = treino;
  const api = { treino, cartao, dentroDoDia, verExercicio, MUSCULOS, exercicio, cargaDita, cargaAtual, textoCarga, relogio, semanaDe, ELASTICOS };
  if (noNode) module.exports = api;
  else raiz.TelasTreino = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
