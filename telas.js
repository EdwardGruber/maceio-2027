/* Maceió 2027: o HTML de cada tela a partir do estado. Não toca na página: quem desenha é o app.js. */
(function (raiz) {
  'use strict';
  const noNode = typeof module !== 'undefined' && module.exports;
  const R = noNode ? require('./regras.js') : raiz.Regras;
  const D = noNode ? require('./desenhos.js') : raiz.Desenhos;
  const { esc, icone, vela, velas, onda } = D;

  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const OBJETIVOS = {
    gordura: ['Emagrecer', 'Menos gordura e cintura menor'],
    massa: ['Ganhar massa', 'Mais músculo, sem exagero'],
    definir: ['Definir', 'Contorno dos músculos mais aparente'],
    postura: ['Melhorar a postura', 'Mais ereto, com o mesmo corpo'],
  };
  // Guardados juntos: "gordura+massa".
  const nomesDosObjetivos = (texto) => String(texto || '').split('+').filter((o) => OBJETIVOS[o]).map((o) => OBJETIVOS[o][0]).join(', ');
  const ATIVIDADES = ['Musculação', 'Corrida', 'Caminhada', 'Bike', 'Natação', 'Funcional', 'Futebol', 'Dança', 'Yoga', 'Mobilidade', 'Alongamento'];

  /* ---------- textos ---------- */
  const dois = (n) => String(n).padStart(2, '0');
  const partes = (dia) => dia.split('-').map(Number);
  const diaSemana = (dia) => { const [a, m, d] = partes(dia); return SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]; };
  const diaMes = (dia) => { const [, m, d] = partes(dia); return `${d === 1 ? '1º' : d} de ${MESES[m - 1]}`; };
  const diaExtenso = (dia) => `${diaSemana(dia)}, ${diaMes(dia)}`;
  const horas = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? dois(min % 60) : ''}`);
  const litros = (ml) => String(Math.round(ml / 10) / 100).replace('.', ',');
  const decimal = (n) => (Math.round(n * 10) / 10).toFixed(1).replace('.', ',');
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const hora = (d) => `${d.getHours()}h${d.getMinutes() ? dois(d.getMinutes()) : ''}`;
  function quando(ms, agora) {
    const d = new Date(ms);
    const dia = R.hojeLocal(d);
    const hoje = R.hojeLocal(new Date(agora));
    const rotulo = dia === hoje ? 'hoje' : dia === R.somaDias(hoje, -1) ? 'ontem' : diaMes(dia);
    return `${rotulo} às ${hora(d)}`;
  }

  const nomeDe = (estado, p) => { const r = R.vivo(estado, 'pessoas', p); return (r && r.nome) || (p === 'p1' ? 'Pessoa 1' : 'Pessoa 2'); };

  /* ---------- peças ---------- */
  const botao = (acao, texto, classe = '', extra = '') => `<button type="button" class="btn ${classe}" data-acao="${acao}" ${extra}>${texto}</button>`;
  const elo = (acao, texto, extra = '') => `<button type="button" class="elo" data-acao="${acao}" ${extra}>${texto}</button>`;
  const topo = (titulo, direita = '') => `<header class="topo"><h1>${titulo}</h1>${direita}</header>${onda}`;

  function imagem(ctx, id, alt, { tamanho = 'mini', classe = '' } = {}) {
    const url = ctx.foto(id, tamanho) || (tamanho === 'cheia' ? ctx.foto(id, 'mini') : '');
    const completa = !!ctx.foto(id, tamanho);
    return `<span class="foto ${classe} ${url ? '' : 'sem-foto'}"><img data-foto="${esc(id)}" data-tamanho="${tamanho}" alt="${esc(alt)}" ${completa ? `src="${esc(url)}"` : ''}${!completa && url ? ` style="background-image:url('${esc(url)}')"` : ''}></span>`;
  }

  function faixaFila(ctx) {
    if (!ctx.fotosPendentes) return '';
    const n = plural(ctx.fotosPendentes, 'foto por enviar', 'fotos por enviar');
    return `<p class="faixa">${ctx.conexao ? `${n}. Deixe o app aberto até terminar.` : `${n}: conecte a planilha em Ajustes.`}</p>`;
  }

  /* Com a planilha fora do ar, o placar na tela pode estar velho: Hoje e Placar dizem isso, não só Ajustes. */
  function faixaSinc(ctx) {
    if (!ctx.conexao || !ctx.sinc) return '';
    // `problema` só muda quando uma tentativa termina: durante a nova tentativa o aviso continua na tela.
    if (ctx.sinc.problema === 'erro') {
      return `<button type="button" class="faixa alerta" data-acao="ir" data-vista="ajustes"><span><b>Placar sem atualizar</b>${ctx.conexao.ultima ? `Última sincronização ${quando(ctx.conexao.ultima, ctx.agora)}.` : 'A planilha não respondeu.'} Seus registros continuam guardados aqui.</span><u>Resolver</u></button>`;
    }
    if (ctx.sinc.problema === 'offline') return '<p class="faixa">Sem internet. O que você marcar fica guardado e segue quando a conexão voltar.</p>';
    return '';
  }

  /* ---------- hoje ---------- */
  function resumoDaOutra(estado, p, dia) {
    const r = R.resumoDia(estado, p, dia);
    return [
      r.treinou ? 'treinou' : 'ainda sem treino',
      r.sono ? (r.sonoOk ? 'dormiu bem' : 'dormiu pouco') : 'sono em branco',
      r.aguaPct === null ? 'água sem meta' : r.aguaOk ? 'bateu a meta de água' : `água em ${r.aguaPct}% da meta`,
    ].join(', ').replace(/^./, (c) => c.toUpperCase());
  }

  /* Quem lê é uma das duas pessoas: com `eu`, a frase fala com ela ("Você está 3 pontos à frente"). */
  function frasePlacar(estado, placar, acabou, eu, hoje) {
    const { lider, diferenca, criterio } = placar;
    if (!lider) return acabou ? 'Terminou empatado' : 'Vocês estão empatados';
    const sou = lider === eu;
    const nome = sou ? 'Você' : esc(nomeDe(estado, lider));
    if (criterio === 'dias') return acabou ? `${nome} venceu no desempate, por dias de treino` : `Empate em pontos; ${sou ? 'você' : nome} tem mais dias de treino`;
    const pts = plural(diferenca, 'ponto', 'pontos');
    if (acabou) return `${nome} venceu por ${pts}`;
    // Um treino vale 3: quem está atrás por pouco fica sabendo que dá para alcançar hoje.
    const podeTreinar = !!eu && !!hoje && R.diaVale(estado, hoje) && !R.resumoDia(estado, eu, hoje).treinou;
    const alcance = podeTreinar && !sou && diferenca <= R.PONTOS.treino ? (diferenca === R.PONTOS.treino ? ' Um treino empata.' : ' Um treino vira.') : '';
    return `${nome} está ${pts} à frente${alcance ? '.' : ''}${alcance}`;
  }

  function blocoTreino(ctx, dia, r) {
    if (!r.treinou) {
      // Quem já fez o treino do plano e ainda não postou a foto vê o nome dele no botão.
      const doPlano = R.vivos(ctx.estado, 'sessoes').filter((s) => s.pessoa === ctx.eu && s.dia === dia).sort((a, b) => a.criadoEm - b.criadoEm).pop();
      return `<button type="button" class="cta" data-acao="foto-treino" data-origem="camera">${icone('camera', 28)}<span>${doPlano ? `Falta a foto: ${esc(doPlano.nome)}` : 'Tirar foto do treino'}</span><b>+3</b></button>
        ${elo('foto-treino', 'Escolher da galeria', 'data-origem="galeria"')}`;
    }
    const lista = r.treinos.map((t) => `<button type="button" class="mini" data-acao="ver-treino" data-id="${esc(t.id)}" aria-label="Ver ${esc(t.atividade)}">${imagem(ctx, t.foto, '')}</button>`).join('');
    return `<section class="feito"><div class="minis">${lista}</div><div><h2>Treino ${selo()} <small>3 pontos</small></h2>
      <p>${r.treinos.map((t) => esc(`${t.atividade}, ${horas(t.minutos)}`)).join('<br>')}</p>
      ${elo('foto-treino', 'Registrar outro', 'data-origem="camera"')}</div></section>`;
  }

  const selo = () => `<span class="selo">${icone('certo', 14)}</span>`;

  function blocoAgua(r) {
    if (r.meta === null) {
      return `<section class="bloco"><h2>Água</h2><p class="mudo">A meta sai do seu peso: 35 ml por quilo.</p>${botao('abrir', 'Informar meu peso', 'cheio', 'data-form="peso"')}</section>`;
    }
    const cheio = Math.min(1, r.ml / r.meta);
    const falta = r.meta - r.ml;
    return `<section class="bloco"><div class="linha"><h2>Água${r.aguaOk ? ` ${selo()} <small>1 ponto</small>` : ''}</h2><b class="medida">${litros(r.ml)} de ${litros(r.meta)} L</b></div>
      <div class="medidor" role="img" aria-label="${Math.min(100, r.aguaPct)}% da meta de água">
        <div class="trilho"><i data-anima="agua" data-transform="translateX(${(cheio * 100 - 100).toFixed(1)}%)"></i></div>
        <div class="riscos" aria-hidden="true"><i></i><i></i><i></i></div>
      </div>
      <p class="mudo">${r.aguaOk ? 'Meta batida.' : `Vale 1 ponto, ${falta < 1000 ? `faltam ${falta} ml` : `faltam ${litros(falta)} L`}`}</p>
      <div class="quatro">${[200, 300, 500].map((n) => botao('agua', `+${n} ml`, 'suave', `data-ml="${n}"`)).join('')}${botao('abrir', '+ outro', 'suave', 'data-form="agua" aria-label="Somar outra quantidade"')}</div></section>`;
  }

  function blocoSono(r) {
    if (!r.sono) {
      return `<section class="bloco linha"><div><h2>Sono</h2><p class="mudo">7 horas ou mais valem 1 ponto</p></div>${botao('abrir', 'Preencher', 'suave', 'data-form="sono"')}</section>`;
    }
    return `<section class="bloco linha"><div><h2>Sono ${r.sonoOk ? `${selo()} <small>1 ponto</small>` : '<small>sem ponto</small>'}</h2>
      <p>${horas(r.sono.minutos)}, nota ${r.sono.nota} de 5</p></div>${elo('abrir', 'Editar', 'data-form="sono"')}</section>`;
  }

  function hoje(ctx) {
    const { estado, eu, ui } = ctx;
    const c = R.config(estado);
    const dia = ui.dia || ctx.hoje;
    const ontem = R.somaDias(ctx.hoje, -1);
    const outra = R.outra(eu);
    const placar = R.placar(estado, ctx.hoje);
    const falta = R.faltam(estado, ctx.hoje);
    const antesDoInicio = ctx.hoje < c.inicio;
    const acabou = ctx.hoje >= c.viagem;
    const r = R.resumoDia(estado, eu, dia);
    const paraComecar = R.diasEntre(ctx.hoje, c.inicio);
    const titulo = antesDoInicio ? `Começa em ${plural(paraComecar, 'dia', 'dias')}`
      : falta > 1 ? `Faltam <span data-conta="faltam">${falta}</span> dias` : falta === 1 ? 'Falta 1 dia' : falta === 0 ? 'Chegou o dia!' : 'Maceió 2027';
    const fracao = R.diasEntre(c.inicio, ctx.hoje) / Math.max(1, R.diasEntre(c.inicio, c.viagem));
    const editavel = R.podeEditar(estado, dia, ctx.hoje);

    const corpo = editavel
      ? `${dia === ctx.hoje ? ctx.cartaoTreino || '' : ''}${blocoTreino(ctx, dia, r)}${blocoAgua(r)}${blocoSono(r)}`
      : `<section class="bloco vazio"><p>${antesDoInicio ? `A competição começa em ${diaExtenso(c.inicio)}. Enquanto isso, informe seu peso e tire a foto do antes.` : 'A competição terminou. O resultado está no Placar, e o título das fotos, em Corpo.'}</p>
        ${antesDoInicio && !R.pesoEm(estado, eu, ctx.hoje) ? botao('abrir', 'Informar meu peso', 'cheio', 'data-form="peso"') : ''}
        ${botao('ir', antesDoInicio ? 'Ir para Corpo' : 'Ver o Placar', 'suave', `data-vista="${antesDoInicio ? 'corpo' : 'placar'}"`)}</section>`;

    const podeOntem = R.podeEditar(estado, ontem, ctx.hoje);
    const deOntem = podeOntem ? R.resumoDia(estado, eu, ontem).pontos : R.PONTOS_DO_DIA;
    const erroSinc = !!ctx.conexao && !!ctx.sinc && ctx.sinc.problema === 'erro';
    // Ontem ainda vale ponto até a meia-noite: enquanto falta algo, o convite fica no alto, não no fim da página.
    const faixaOntem = dia !== ctx.hoje
      ? `<div class="faixa linha"><span>Você está preenchendo <b>${diaExtenso(dia)}</b>. Fecha hoje à meia-noite.</span>${botao('dia', 'Voltar para hoje', 'cheio')}</div>`
      : deOntem < R.PONTOS_DO_DIA
        ? `<div class="faixa linha"><span><b>Ontem ficou em ${deOntem} de ${R.PONTOS_DO_DIA}.</b> Fecha hoje à meia-noite.</span>${botao('dia', 'Completar', 'cheio', `data-dia="${ontem}"`)}</div>` : '';
    return `<div class="fundo-mar"><header class="topo"><div class="linha"><h1>${titulo}</h1>
          <button type="button" class="seta engrenagem" data-acao="ir" data-vista="ajustes" aria-label="${erroSinc ? 'Ajustes: a sincronização falhou' : 'Ajustes'}">${icone('ajustes', 24)}${erroSinc ? '<i class="ponto"></i>' : ''}</button></div>
        <div class="linha"><p>${diaExtenso(ctx.hoje)}</p>${editavel ? `<p class="pilula">${dia === ctx.hoje ? 'Hoje' : 'Ontem'}: <span data-conta="pontos-${dia}">${r.pontos}</span> de ${R.PONTOS_DO_DIA} pts</p>` : ''}</div>
        <p class="frase">${frasePlacar(estado, placar, acabou, eu, ctx.hoje)}</p></header>
      ${D.cena({ ...placar, fracao, nomes: { p1: nomeDe(estado, 'p1'), p2: nomeDe(estado, 'p2') }, viagem: diaMes(c.viagem) })}</div>
      <div class="conteudo">${faixaSinc(ctx)}${faixaFila(ctx)}
      ${faixaOntem}
      ${corpo}
      ${editavel ? `<section class="bloco outra">${vela(outra, 26)}<p><b>${esc(nomeDe(estado, outra))} ${dia === ctx.hoje ? 'hoje' : 'ontem'}: ${R.resumoDia(estado, outra, dia).pontos} de ${R.PONTOS_DO_DIA}</b>${resumoDaOutra(estado, outra, dia)}</p></section>` : ''}
      ${dia === ctx.hoje && podeOntem && deOntem >= R.PONTOS_DO_DIA ? elo('dia', 'Rever ontem', `data-dia="${ontem}"`) : ''}</div>`;
  }

  /* ---------- feed ---------- */
  function curtida(ctx, t) {
    const { estado, eu } = ctx;
    const outra = R.outra(eu);
    if (t.pessoa === eu) {
      return R.vivo(estado, 'reacoes', `${t.id}|${outra}`) ? `<p class="curtiu ${outra}">${icone('coracao', 18)}${esc(nomeDe(estado, outra))} curtiu</p>` : '';
    }
    const sim = !!R.vivo(estado, 'reacoes', `${t.id}|${eu}`);
    return `<button type="button" class="curtir ${sim ? eu : ''}" aria-pressed="${sim}" data-acao="reagir" data-id="${esc(t.id)}">${icone('coracao', 20)}${sim ? 'Você curtiu' : 'Curtir'}</button>`;
  }

  function post(ctx, t) {
    const nome = nomeDe(ctx.estado, t.pessoa);
    const doDia = R.hojeLocal(new Date(t.criadoEm)) === t.dia;
    const enviando = !!ctx.conexao && ctx.fila.has(t.foto);
    return `<article class="post"><button type="button" class="post-foto" data-acao="ver-treino" data-id="${esc(t.id)}" aria-label="Ampliar a foto">${imagem(ctx, t.foto, `Treino de ${nome}: ${t.atividade}`)}</button>
      <div><p class="quem">${vela(t.pessoa)}${esc(nome)}</p><h2>${esc(t.atividade)}</h2><p class="tempo">${horas(t.minutos)}</p>
      ${t.legenda ? `<p class="legenda">${esc(t.legenda)}</p>` : ''}
      <p class="mudo">${enviando ? 'enviando a foto' : quando(t.criadoEm, ctx.agora)}${doDia ? '' : `, valendo por ${diaMes(t.dia)}`}</p>
      ${curtida(ctx, t)}${t.pessoa === ctx.eu && R.podeEditar(ctx.estado, t.dia, ctx.hoje) ? elo('editar-treino', 'Editar', `data-id="${esc(t.id)}"`) : ''}</div></article>`;
  }

  function feed(ctx) {
    const lista = R.vivos(ctx.estado, 'treinos').sort((a, b) => b.criadoEm - a.criadoEm);
    const visiveis = lista.slice(0, ctx.ui.feedAte);
    return `${topo('Feed')}<div class="conteudo feed">${faixaFila(ctx)}
      ${visiveis.length ? visiveis.map((t) => post(ctx, t)).join('') : `<section class="bloco vazio"><p>Nenhum treino ainda. A primeira foto vale 3 pontos.</p>${botao('ir', 'Ir para Hoje', 'cheio', 'data-vista="hoje"')}</section>`}
      ${lista.length > visiveis.length ? botao('mais-feed', 'Ver mais antigos', 'suave') : ''}</div>`;
  }

  /* ---------- placar ---------- */
  /* Três letras: "S T Q Q S S D" repete inicial e obriga a contar colunas. */
  const INICIAIS = [['seg', 'segunda'], ['ter', 'terça'], ['qua', 'quarta'], ['qui', 'quinta'], ['sex', 'sexta'], ['sáb', 'sábado'], ['dom', 'domingo']];
  const quemVenceu = (nomes, v) => (v === 'empate' ? 'empate' : `${nomes[v]} venceu`);

  function calendario(ctx, nomes) {
    const { estado } = ctx;
    const c = R.config(estado);
    const mes = ctx.ui.mes;
    const [a, m] = mes.split('-').map(Number);
    const primeiro = `${mes}-01`;
    const total = R.diasEntre(primeiro, m === 12 ? `${a + 1}-01-01` : `${a}-${dois(m + 1)}-01`);
    const vazios = R.diasEntre(R.segundaDe(primeiro), primeiro);
    const escolhido = ctx.ui.diaPlacar || '';
    const aberto = escolhido.slice(0, 7) === mes && R.diaVale(estado, escolhido) && escolhido <= ctx.hoje ? escolhido : '';
    // Na última coluna, o placar da semana na cor de quem levou: a vela fica só com um sentido, "treinou".
    const daSemana = (seg) => {
      const v = R.vencedorDaSemana(estado, seg, ctx.hoje);
      if (v) {
        const a = R.pontosDaSemana(estado, 'p1', seg, ctx.hoje);
        const b = R.pontosDaSemana(estado, 'p2', seg, ctx.hoje);
        return `<span class="sem"><b class="${v === 'empate' ? 'igual' : v}" role="img" aria-label="Semana: ${quemVenceu(nomes, v)}, ${a} a ${b}">${a}×${b}</b></span>`;
      }
      const aberta = seg <= ctx.hoje && ctx.hoje <= R.somaDias(seg, 6) && R.diaVale(estado, ctx.hoje);
      return `<span class="sem">${aberta ? '<small>em jogo</small>' : ''}</span>`;
    };
    const umDia = (n) => {
      const dia = `${mes}-${dois(n)}`;
      const passou = R.diaVale(estado, dia) && dia <= ctx.hoje;
      const t1 = passou && R.resumoDia(estado, 'p1', dia).treinou;
      const t2 = passou && R.resumoDia(estado, 'p2', dia).treinou;
      const rotulo = !passou ? '' : t1 && t2 ? 'os dois treinaram' : t1 ? `só ${nomes.p1} treinou` : t2 ? `só ${nomes.p2} treinou` : 'ninguém treinou';
      const classe = `dia ${dia === ctx.hoje ? 'agora' : ''} ${passou ? 'passou' : ''} ${dia === c.viagem ? 'viagem' : ''}`;
      // Dia jogado abre embaixo do calendário; o que ainda vem não tem o que mostrar.
      if (passou) return `<button type="button" class="${classe}" data-acao="dia-placar" data-dia="${dia}" aria-pressed="${dia === aberto}" aria-label="Dia ${n}: ${rotulo}"><b>${n}</b>${velas(28, t1, t2)}</button>`;
      return `<span class="${classe}"><b>${n}</b>${dia === c.viagem ? '<i>viagem</i>' : ''}</span>`;
    };
    // Semana inteira antes do início ou depois da viagem não entra: seria uma linha de números sem nada para dizer.
    let celulas = '';
    for (let seg = R.segundaDe(primeiro), n = 1 - vazios; n <= total; seg = R.somaDias(seg, 7), n += 7) {
      if (R.somaDias(seg, 6) < c.inicio || seg > c.viagem) continue;
      for (let k = n; k < n + 7; k += 1) celulas += k >= 1 && k <= total ? umDia(k) : '<span></span>';
      celulas += daSemana(seg);
    }
    const antes = primeiro > c.inicio;
    const depois = `${mes}-31` < c.viagem;
    return `<section class="bloco"><div class="linha mes"><h2>${MESES[m - 1].replace(/^./, (x) => x.toUpperCase())}${a === 2027 ? '' : ` de ${a}`}</h2>
        <button type="button" class="seta" data-acao="mes" data-passo="-1" aria-label="Mês anterior" ${antes ? '' : 'disabled'}>${icone('antes', 20)}</button>
        <button type="button" class="seta" data-acao="mes" data-passo="1" aria-label="Próximo mês" ${depois ? '' : 'disabled'}>${icone('depois', 20)}</button></div>
      <p class="mudo legenda">${vela('p1', 16)}${nomes.p1} ${vela('p2', 16)}${nomes.p2}: a vela marca o dia com treino. À direita, o placar de cada semana. Toque num dia para ver os pontos.</p>
      <div class="calendario">${INICIAIS.map(([l]) => `<small aria-hidden="true">${l}</small>`).join('')}<small class="sem" aria-hidden="true">semana</small>${celulas}</div>
      ${aberto ? diaAberto(ctx, nomes, aberto) : ''}</section>`;
  }

  /* O dia tocado no calendário: o que cada um fez e o que valeu ponto (com o selo). Os litros são só de quem olha;
     da outra pessoa vem a porcentagem da meta, porque os litros revelariam o peso. */
  function diaAberto(ctx, nomes, dia) {
    const lados = ['p1', 'p2'];
    const r = { p1: R.resumoDia(ctx.estado, 'p1', dia), p2: R.resumoDia(ctx.estado, 'p2', dia) };
    const nada = (texto) => `<span class="mudo">${texto}</span>`;
    const valeu = (sim, texto) => (sim ? `${selo()} ${texto}` : texto);
    const treino = (d) => (d.treinou ? valeu(true, d.treinos.map((t) => esc(`${t.atividade}, ${horas(t.minutos)}`)).join('<br>')) : nada('sem treino'));
    const agua = (d, x) => {
      if (x !== ctx.eu) return d.aguaPct === null ? nada('sem meta') : d.ml ? valeu(d.aguaOk, `${d.aguaPct}% da meta`) : nada('nada marcado');
      if (!d.ml) return nada('nada marcado');
      return d.meta === null ? `${litros(d.ml)} L` : valeu(d.aguaOk, `${litros(d.ml)} de ${litros(d.meta)} L`);
    };
    const sono = (d) => (d.sono ? valeu(d.sonoOk, `${horas(d.sono.minutos)}, nota ${d.sono.nota}`) : nada('sem registro'));
    const linha = (rotulo, vale, celula) => `<tr><th scope="row">${rotulo}${vale ? `<small>${vale}</small>` : ''}</th>${lados.map((x) => `<td>${celula(r[x], x)}</td>`).join('')}</tr>`;
    return `<div class="dia-aberto" id="dia-aberto"><div class="linha"><h3>${diaExtenso(dia).replace(/^./, (x) => x.toUpperCase())}</h3>
        <button type="button" class="seta" data-acao="dia-placar" data-fechar="1" aria-label="Fechar o dia">${icone('fechar', 18)}</button></div>
      <table class="do-dia"><thead><tr><td></td>${lados.map((x) => `<th scope="col"><span class="quem">${vela(x, 18)}${nomes[x]}</span></th>`).join('')}</tr></thead><tbody>
        ${linha('Pontos', '', (d) => `<b>${d.pontos} de ${R.PONTOS_DO_DIA}</b>`)}
        ${linha('Treino', 'vale 3', treino)}${linha('Água', 'vale 1', agua)}${linha('Sono', 'vale 1', sono)}</tbody></table></div>`;
  }

  /* Os pontos de cada dia da semana, uma linha por pessoa. */
  function semanaAtual(ctx, nomes) {
    const { estado } = ctx;
    const c = R.config(estado);
    const seg = R.segundaDe(ctx.hoje);
    const dias = INICIAIS.map((_, i) => R.somaDias(seg, i));
    const ultimo = R.somaDias(c.viagem, -1);
    const fecha = ultimo < dias[6] ? `fecha em ${diaMes(ultimo)}` : ctx.hoje === dias[6] ? 'fecha hoje à noite' : 'fecha domingo à noite';
    // Três estados que não se confundem: traço (fora da competição), bolinha vazada (ainda vem) e número (dia jogado).
    const linha = (x) => `<tr><th scope="row"><span role="img" aria-label="${nomes[x]}">${vela(x, 24)}</span></th>${dias.map((d) => {
      if (!R.diaVale(estado, d)) return '<td><span class="pt fora" aria-hidden="true">–</span></td>';
      if (d > ctx.hoje) return '<td><span class="pt depois" aria-hidden="true"></span></td>';
      const n = R.resumoDia(estado, x, d).pontos;
      return `<td><span class="pt ${n ? x : 'zero'}">${n}</span></td>`;
    }).join('')}<td class="soma" data-conta="semana-${x}">${R.pontosDaSemana(estado, x, seg, ctx.hoje)}</td></tr>`;
    return `<div class="linha"><h2>Esta semana</h2><p class="mudo">${fecha}</p></div>
      <table class="semana"><thead><tr><td></td>${INICIAIS.map(([l, nome], i) => `<th scope="col" abbr="${nome}" ${dias[i] === ctx.hoje ? 'class="agora"' : ''}><span>${l}</span></th>`).join('')}<th scope="col">Total</th></tr></thead>
        <tbody>${linha('p1')}${linha('p2')}</tbody></table>`;
  }

  function origemDosPontos(estado, hoje, nomes) {
    const o = { p1: R.origem(estado, 'p1', hoje), p2: R.origem(estado, 'p2', hoje) };
    const maior = Math.max(...Object.values(o.p1), ...Object.values(o.p2));
    const regra = 'Treino com foto vale 3, meta de água vale 1 e 7 horas de sono valem 1.';
    if (!maior) return `<section class="bloco"><h2>De onde vêm os pontos</h2><p class="mudo">${regra}</p></section>`;
    // Uma barra embaixo da outra, saindo do mesmo lugar: comparar comprimento fica direto.
    // O trilho inteiro é o máximo possível até hoje, então barra cheia quer dizer "não perdeu nenhum".
    const dias = R.diasValidos(estado, hoje).length;
    const barra = (x, n, possivel, campo) => `<div class="tira"><span role="img" aria-label="${nomes[x]}">${vela(x, 20)}</span><span class="trilha">${n ? `<i class="${x}" style="width:${Math.min(100, Math.round((n / possivel) * 100))}%"></i>` : ''}</span><b data-conta="origem-${campo}-${x}">${n}</b></div>`;
    const habito = (campo, rotulo, vale) => {
      const possivel = dias * R.PONTOS[campo];
      return `<div class="habito"><p><b>${rotulo}</b><small>${vale}, ${possivel} ${possivel === 1 ? 'possível' : 'possíveis'} até hoje</small></p>${barra('p1', o.p1[campo], possivel, campo)}${barra('p2', o.p2[campo], possivel, campo)}</div>`;
    };
    return `<section class="bloco"><h2>De onde vieram os pontos</h2>
      <div class="origem">${habito('treino', 'Treino', '3 por dia')}${habito('agua', 'Água', '1 por dia')}${habito('sono', 'Sono', '1 por noite')}</div></section>`;
  }

  /* A temporada inteira numa linha: uma coluna por semana, para cima quando a p1 levou, para baixo quando foi a p2.
     A altura é a vantagem em pontos; a semana em jogo vem contornada e as que faltam, como tracinhos. */
  function temporada(ctx, nomes, s) {
    const { estado } = ctx;
    const c = R.config(estado);
    if (ctx.hoje < c.inicio) return '';
    const ultimo = R.somaDias(c.viagem, -1);
    let colunas = '';
    let quantas = 0;
    for (let seg = R.segundaDe(c.inicio); seg <= ultimo; seg = R.somaDias(seg, 7)) {
      quantas += 1;
      if (seg > ctx.hoje) { colunas += '<i class="vem"></i>'; continue; }
      const dif = R.pontosDaSemana(estado, 'p1', seg, ctx.hoje) - R.pontosDaSemana(estado, 'p2', seg, ctx.hoje);
      const aberta = !R.vencedorDaSemana(estado, seg, ctx.hoje);
      colunas += `<i class="${dif > 0 ? 'p1' : dif < 0 ? 'p2' : 'igual'}${aberta ? ' aberta' : ''}" style="--h:${Math.min(34, Math.max(6, Math.abs(dif) * 2))}px"></i>`;
    }
    const rotulo = `Vantagem em cada semana. ${nomes.p1} venceu ${s.p1}, ${nomes.p2} venceu ${s.p2}${s.empates ? `, ${plural(s.empates, 'empate', 'empates')}` : ''}.`;
    // Competição de mais de um ano: os vãos encolhem para as colunas caberem na largura.
    return `<div class="temporada" role="img" aria-label="${rotulo}"${quantas > 60 ? ' style="gap:1px"' : ''}>${colunas}</div>
      <p class="linha mudo pontas"><span>${diaMes(c.inicio)}</span><span>Maceió</span></p>
      <p class="mudo">Para cima, semana de ${nomes.p1}; para baixo, de ${nomes.p2}. Quanto mais alta a coluna, maior a vantagem. A faixa clara é a semana em jogo.</p>`;
  }

  function placar(ctx) {
    const { estado } = ctx;
    const c = R.config(estado);
    const p = R.placar(estado, ctx.hoje);
    const s = R.semanas(estado, ctx.hoje);
    const lados = ['p1', 'p2'];
    const nomes = { p1: esc(nomeDe(estado, 'p1')), p2: esc(nomeDe(estado, 'p2')) };
    const dados = Object.fromEntries(lados.map((x) => [x, { seq: R.sequencia(estado, x, ctx.hoje), dias: R.diasDeTreino(estado, x, ctx.hoje), ...R.medias(estado, x, ctx.hoje) }]));
    // O melhor valor da linha ganha destaque, menos na duração do sono: dormir mais não é sempre melhor.
    const linha = (rotulo, campo, formato, destaca = true) => {
      const v = lados.map((x) => dados[x][campo]);
      if (v[0] === null && v[1] === null) return '';
      const iguais = v[0] === v[1] || (v[0] !== null && v[1] !== null && formato(v[0]) === formato(v[1]));
      const maior = iguais || !destaca ? -1 : v[0] === null ? 1 : v[1] === null ? 0 : v[0] > v[1] ? 0 : 1;
      return `<tr><th scope="row">${rotulo}</th>${v.map((n, i) => (n === null ? '<td class="mudo">sem registro</td>' : `<td>${i === maior ? '<b class="melhor">' : ''}${formato(n)}${i === maior ? '</b>' : ''}</td>`)).join('')}</tr>`;
    };
    const medias = [linha('Água, média da meta', 'agua', (n) => `${n}%`), linha('Sono, média', 'sono', horas, false), linha('Nota do sono, de 5', 'nota', decimal)].join('');
    const jogados = R.diasValidos(estado, ctx.hoje).length;
    // O cabo mede a diferença, não a fatia do total: 142 a 138 não pode parecer empate, nem 3 a 0 uma goleada.
    const puxa = 50 + Math.max(-25, Math.min(25, p.p1 - p.p2)) * 1.6;
    const emJogo = R.diaVale(estado, ctx.hoje);
    const antesDoInicio = ctx.hoje < c.inicio;
    const acabou = ctx.hoje >= c.viagem;
    const soma = p.p1 + p.p2;
    const vencidas = s.p1 + s.p2 + s.empates
      ? `<p class="vencidas"><span>Semanas vencidas</span><b>${[`${nomes.p1} ${s.p1}`, `${nomes.p2} ${s.p2}`, s.empates ? plural(s.empates, 'empate', 'empates') : ''].filter(Boolean).join(' · ')}</b></p>`
      : `<p class="mudo">${acabou ? 'Nenhuma semana chegou a fechar.' : 'A primeira semana se decide no domingo à noite.'}</p>`;
    return `<header class="topo"><div class="linha"><h1>Placar</h1><p>${acabou ? 'Resultado final' : antesDoInicio ? `Começa em ${diaMes(c.inicio)}` : `Desde ${diaMes(c.inicio)}`}</p></div>
        <div class="duelo">${lados.map((x) => `<div><p class="quem">${vela(x)}<span>${nomes[x]}</span></p><p class="total" data-conta="total-${x}">${p[x]}</p></div>`).join('')}</div>
        <div class="cabo" aria-hidden="true"><i class="p1" style="width:${puxa}%"></i><i class="p2"></i><b></b></div>
        <p class="veredito">${!soma && !acabou ? 'Quem marca o primeiro ponto?' : frasePlacar(estado, p, acabou, ctx.eu, ctx.hoje)}</p></header>${onda}
      <div class="conteudo placar">${faixaSinc(ctx)}
      ${emJogo ? `<section class="bloco">${semanaAtual(ctx, nomes)}</section>` : ''}
      <section class="bloco"><h2>Semana a semana</h2>${temporada(ctx, nomes, s)}${vencidas}</section>
      ${origemDosPontos(estado, ctx.hoje, nomes)}
      ${calendario(ctx, nomes)}
      <section class="bloco"><h2>Ritmo</h2>
      <table class="ritmo"><thead><tr><td></td>${lados.map((x) => `<th scope="col"><span class="quem">${vela(x, 18)}${nomes[x]}</span></th>`).join('')}</tr></thead><tbody>
        ${linha('Sequência de treino', 'seq', (n) => plural(n, 'dia', 'dias'))}
        ${linha('Dias de treino', 'dias', (n) => (jogados ? `${n} de ${jogados}` : String(n)))}
        ${medias}</tbody></table>
      ${medias ? '<p class="mudo">As médias usam só os dias preenchidos.</p>' : ''}</section></div>`;
  }

  /* ---------- corpo ---------- */
  const NOMES_FOTO = { antes: 'Antes', meta: 'Meta', depois: 'Depois' };
  const ANGULOS = { frente: 'Frente', lado: 'Lado', costas: 'Costas' };
  const DE_ANGULO = { frente: 'de frente', lado: 'de lado', costas: 'de costas' };
  // A frente fica sem sufixo: é a foto que vai para o Gemini e que libera o depois e a votação.
  const idCorpo = (p, momento, angulo = 'frente') => (angulo === 'frente' ? `${p}|${momento}` : `${p}|${momento}|${angulo}`);

  /* Tudo o que se sabe das fotos de uma pessoa. */
  function situacaoCorpo(estado, p) {
    const antes = R.vivo(estado, 'corpo', `${p}|antes`);
    const depois = R.vivo(estado, 'corpo', `${p}|depois`);
    const pedidos = R.vivos(estado, 'pedidos').filter((x) => x.pessoa === p).sort((a, b) => b.criadoEm - a.criadoEm);
    const pedido = pedidos[0] || null;
    const escolha = R.vivo(estado, 'escolhas', p);
    const prontas = pedidos.map((x) => R.vivo(estado, 'metas', x.id)).filter((x) => x && x.situacao === 'pronta');
    const meta = escolha ? R.vivo(estado, 'metas', escolha.meta) : prontas[0] || null;
    const ultima = pedido ? R.vivo(estado, 'metas', pedido.id) : null;
    const naFila = !escolha && !!pedido && !(ultima && ultima.situacao === 'pronta');
    return { antes, depois, pedido, escolha, meta, naFila, falhou: naFila && ultima && ultima.situacao === 'falhou' ? ultima.motivo || 'motivo não informado' : null };
  }

  /* A meta de um ângulo: a enviada à mão vence; senão, a que o gerador fez a partir da meta de frente em vigor. */
  function metaDoAngulo(estado, p, s, angulo) {
    const antes = R.vivo(estado, 'corpo', idCorpo(p, 'antes', angulo));
    const mao = R.vivo(estado, 'corpo', idCorpo(p, 'meta', angulo));
    if (mao) return { antes, foto: mao.foto, situacao: 'mao' };
    const feita = s.meta && R.vivo(estado, 'metas', `${s.meta.id}|${angulo}`);
    const refazer = R.vivo(estado, 'corpo', idCorpo(p, 'refazer', angulo));
    const foto = feita ? feita.foto : '';
    if (feita && feita.situacao === 'falhou') return { antes, foto, situacao: 'falhou', motivo: feita.motivo || 'Não saiu. Rode o gerador de novo.' };
    if (feita && antes && feita.antes === antes.foto && !(refazer && refazer.rejeitada === foto)) return { antes, foto, situacao: 'pronta' };
    return { antes, foto, situacao: antes && antes.aceiteGoogle !== true ? 'sem-aceite' : 'fila' };
  }

  function fotosDoAngulo(estado, p, s, angulo) {
    if (angulo === 'frente') return { antes: s.antes && s.antes.foto, meta: s.meta && s.meta.foto, depois: s.depois && s.depois.foto };
    const de = (momento) => { const r = R.vivo(estado, 'corpo', idCorpo(p, momento, angulo)); return r && r.foto; };
    return { antes: de('antes'), meta: metaDoAngulo(estado, p, s, angulo).foto, depois: de('depois') };
  }

  function comparador(ctx, s, p) {
    const nome = nomeDe(ctx.estado, p);
    const comFoto = Object.keys(ANGULOS).filter((a) => Object.values(fotosDoAngulo(ctx.estado, p, s, a)).some(Boolean));
    const angulo = comFoto.includes(ctx.ui.angulo) ? ctx.ui.angulo : 'frente';
    const abas = comFoto.length > 1 ? `<div class="abas" role="group" aria-label="Ângulo">${comFoto.map((a) => `<button type="button" data-acao="angulo" data-angulo="${a}" aria-pressed="${a === angulo}">${ANGULOS[a]}</button>`).join('')}</div>` : '';
    return abas + palco(ctx, fotosDoAngulo(ctx.estado, p, s, angulo), angulo === 'frente' ? nome : `${nome}, ${DE_ANGULO[angulo]}`);
  }

  function palco(ctx, fotos, nome) {
    const pares = [['antes', 'meta'], ['antes', 'depois'], ['depois', 'meta']].filter(([a, b]) => fotos[a] && fotos[b]);
    if (!pares.length) {
      const so = Object.keys(fotos).find((k) => fotos[k]);
      return so ? `<figure class="palco">${imagem(ctx, fotos[so], `${NOMES_FOTO[so]} de ${nome}`, { tamanho: 'cheia' })}<figcaption class="esq">${NOMES_FOTO[so]}</figcaption></figure>` : '';
    }
    const par = pares.find((x) => x.join('-') === ctx.ui.comparar) || pares[pares.length === 3 ? 1 : 0];
    const [a, b] = par;
    return `${pares.length > 1 ? `<div class="abas" role="group" aria-label="O que comparar">${pares.map((x) => `<button type="button" data-acao="comparar" data-par="${x.join('-')}" aria-pressed="${x === par}">${NOMES_FOTO[x[0]]} e ${NOMES_FOTO[x[1]].toLowerCase()}</button>`).join('')}</div>` : ''}
      <figure class="palco" style="--corte:${ctx.ui.corte}%">${imagem(ctx, fotos[b], `${NOMES_FOTO[b]} de ${nome}`, { tamanho: 'cheia' })}${imagem(ctx, fotos[a], `${NOMES_FOTO[a]} de ${nome}`, { tamanho: 'cheia', classe: 'cima' })}
        <figcaption class="esq">${NOMES_FOTO[a]}</figcaption><figcaption class="dir">${NOMES_FOTO[b]}</figcaption>
        <span class="alca" aria-hidden="true">${icone('arrastar', 22)}</span>
        <input type="range" min="0" max="100" value="${ctx.ui.corte}" data-corte aria-label="Arraste para comparar ${NOMES_FOTO[a].toLowerCase()} e ${NOMES_FOTO[b].toLowerCase()}"></figure>`;
  }

  /* Lado e costas são opcionais e não vão para o Gemini. O do antes entra até abrir o depois e, como a frente,
     só pode ser trocado enquanto a meta não foi aceita; o do depois, só se houver com o que comparar. */
  function outrosAngulos(ctx, s, momento) {
    const { estado, eu } = ctx;
    const tem = (m, a) => !!R.vivo(estado, 'corpo', idCorpo(eu, m, a));
    const aberto = R.liberaDepois(estado, ctx.hoje);
    const pode = momento === 'antes'
      ? (a) => !aberto && (!tem('antes', a) || !s.escolha)
      : (a) => aberto && !!s.depois && tem('antes', a) && !R.vivo(estado, 'votos', eu);
    const lista = ['lado', 'costas'].filter(pode);
    if (!lista.length) return '';
    return `<section class="bloco"><h2>${momento === 'antes' ? 'Lado e costas' : 'Depois, de lado e de costas'}</h2>
      <p>${momento === 'antes' ? 'Opcionais, para comparar com o depois. Se você aceitar, o gerador também faz a meta delas.' : 'A mesma pose do antes, para comparar.'}</p>
      <div class="dois">${lista.map((a) => botao('abrir', `${tem(momento, a) ? 'Trocar' : 'Tirar'} ${DE_ANGULO[a]}`, tem(momento, a) ? 'contorno' : 'suave', `data-form="angulo" data-momento="${momento}" data-angulo="${a}"`)).join('')}</div></section>`;
  }

  const noGemini = (a, enviar) => `<div class="tres">${botao('salvar-foto', 'Salvar foto', 'suave', `data-angulo="${a}"`)}${botao('copiar-prompt', 'Copiar prompt', 'suave', `data-angulo="${a}"`)}${botao('meta-mao', enviar, 'cheio', `data-angulo="${a}"`)}</div>`;

  /* As de lado e de costas vêm depois da de frente, até abrir o depois. O gerador só usa a foto de quem aceitou. */
  function metasDosAngulos(ctx, s) {
    const { estado, eu } = ctx;
    if (!s.meta || !s.pedido || R.liberaDepois(estado, ctx.hoje)) return '';
    const lista = ['lado', 'costas'].map((a) => [a, metaDoAngulo(estado, eu, s, a)]).filter(([, m]) => m.antes);
    if (!lista.length) return '';
    const textos = { 'sem-aceite': 'falta o seu aceite', fila: 'na fila: abra o gerador no PC', pronta: 'pronta', mao: 'enviada por você' };
    return `<section class="bloco"><h2>Meta ${lista.map(([a]) => DE_ANGULO[a]).join(' e ')}</h2>
      ${lista.some(([, m]) => m.situacao === 'sem-aceite') ? `<p>O gerador do PC também pode criar estas. Para isso, as suas fotos ${lista.filter(([, m]) => m.situacao === 'sem-aceite').map(([a]) => DE_ANGULO[a]).join(' e ')} vão para o Google, como a de frente.</p>${botao('aceitar-angulos', 'Aceito, pode gerar', 'cheio')}` : ''}
      ${lista.map(([a, m]) => `<div class="linha situacao"><p><b>${ANGULOS[a]}</b> ${m.situacao === 'falhou' ? esc(m.motivo) : textos[m.situacao]}</p>${m.situacao === 'pronta' ? elo('refazer-angulo', 'Refazer', `data-angulo="${a}"`) : ''}</div>`).join('')}
      <details><summary>Fazer pelo app do Gemini</summary><p>Mande a foto do antes, a meta de frente e o prompt. Depois, envie aqui a imagem que ele criar.</p>
      ${lista.map(([a, m]) => `<h3>${ANGULOS[a]}</h3>${noGemini(a, m.foto ? 'Trocar a meta' : 'Enviar a meta')}`).join('')}</details></section>`;
  }

  function passosDoDono(ctx, s) {
    const { estado, eu } = ctx;
    const c = R.config(estado);
    if (!s.antes) {
      return `<section class="bloco comeco-corpo"><div class="pose" aria-hidden="true"><svg viewBox="0 0 60 120" width="60" height="120"><circle cx="30" cy="13" r="9"/><path d="M21 26h18q7 0 8 8l3 30h-6l-3-22v24l2 46h-9l-3-40h-2l-3 40h-9l2-46V42l-3 22h-6l3-30q1-8 8-8z"/></svg></div>
        <div class="vazio"><h2>Comece pela foto do antes</h2><p>Corpo inteiro, de frente, braços soltos, com roupa de treino mais justa. A partir dela, o Gemini mostra uma meta possível até ${diaMes(c.viagem)}.</p>
        ${botao('abrir', 'Tirar a foto do antes', 'cheio', 'data-form="antes"')}</div></section>`;
    }
    let html = '';
    if (s.naFila) {
      html += `<section class="bloco"><h2>${s.falhou ? 'A meta não saiu' : 'Meta na fila'}</h2><p>${s.falhou ? esc(s.falhou.replace(/\.?$/, '.')) : 'Falta abrir o gerador no PC. Cada imagem leva cerca de um minuto.'}</p>
        <details><summary>Fazer pelo app do Gemini</summary><p>Salve a foto, mande no Gemini junto com o prompt e envie aqui a imagem que ele criar.</p>
        ${noGemini('frente', 'Enviar a meta')}</details>
        ${elo('abrir', 'Mudar o que a meta deve mostrar', 'data-form="outra-meta"')}<br>${elo('abrir', 'Trocar a foto de frente', 'data-form="antes"')}</section>`;
    } else if (s.meta && !s.escolha) {
      html += `<section class="bloco"><h2>Essa é a sua meta?</h2><p>Se não gostou, peça outra e diga o que mudar. Depois de aceitar, ainda dá para trocar até ${diaMes(R.somaDias(c.viagem, -7))}.</p>
        <div class="dois">${botao('aceitar-meta', 'Aceitar esta meta', 'cheio')}${botao('abrir', 'Pedir outra', 'contorno', 'data-form="outra-meta"')}</div></section>`;
    } else if (s.escolha && !R.liberaDepois(estado, ctx.hoje)) {
      // Aceitar não prende: quem aceitou sem querer, ou mudou de ideia, volta à pergunta e pode pedir outra.
      html += `<section class="bloco linha"><p>Meta aceita.</p>${elo('trocar-meta', 'Trocar de meta')}</section>`;
    }
    html += metasDosAngulos(ctx, s) + outrosAngulos(ctx, s, 'antes');
    if (R.liberaDepois(estado, ctx.hoje)) {
      html += s.depois
        ? (R.vivo(estado, 'votos', eu) ? '' : `<section class="bloco linha"><p>Foto do depois enviada.</p>${elo('abrir', 'Trocar', 'data-form="depois"')}</section>`)
        : `<section class="bloco vazio"><h2>Hora do depois</h2><p>Mesma roupa, mesma pose e mesma luz da foto do antes.</p>${botao('abrir', 'Tirar a foto do depois', 'cheio', 'data-form="depois"')}</section>`;
      html += outrosAngulos(ctx, s, 'depois');
    } else {
      html += `<p class="mudo">A foto do depois abre em ${diaMes(R.somaDias(c.viagem, -7))}.</p>`;
    }
    return html;
  }

  function votacao(ctx) {
    const { estado, eu } = ctx;
    const outra = R.outra(eu);
    if (!['p1', 'p2'].every((p) => R.vivo(estado, 'corpo', `${p}|depois`))) return '';
    const r = R.resultadoDosVotos(estado);
    if (r.completo) {
      return `<section class="bloco resultado"><h2>${r.vencedor ? `${esc(nomeDe(estado, r.vencedor))} chegou mais perto da própria meta` : 'Empate nas fotos'}</h2>
        <p>${r.vencedor ? 'Vocês dois votaram igual.' : 'Cada um votou em uma pessoa.'} Este título não muda o placar de pontos.</p></section>`;
    }
    const meu = R.vivo(estado, 'votos', eu);
    const dela = R.vivo(estado, 'votos', outra);
    return `<section class="bloco"><h2>Quem chegou mais perto da própria meta?</h2>
      ${meu ? `<p>Seu voto está guardado. O resultado aparece quando ${esc(nomeDe(estado, outra))} votar.</p>` : `<p>${dela ? `${esc(nomeDe(estado, outra))} já votou. ` : ''}O voto só aparece depois que os dois votarem, e não dá para mudar.</p>
        <div class="dois">${['p1', 'p2'].map((p) => `<button type="button" class="btn suave" data-acao="votar" data-voto="${p}">${vela(p)}${esc(nomeDe(estado, p))}</button>`).join('')}</div>`}</section>`;
  }

  function corpo(ctx) {
    const { estado, eu, ui } = ctx;
    const outra = R.outra(eu);
    const de = ui.corpoDe === outra ? outra : eu;
    const nome = nomeDe(estado, de);
    const s = situacaoCorpo(estado, de);
    const meu = de === eu;
    const deOutra = s.antes ? (s.naFila && !s.meta ? '<p class="mudo">A meta ainda não foi gerada.</p>' : '') : `<section class="bloco vazio"><p>${esc(nome)} ainda não tirou a foto do antes.</p></section>`;
    return `${topo('Corpo')}<div class="conteudo">${faixaFila(ctx)}
      <div class="abas" role="group" aria-label="De quem">${[eu, outra].map((p) => `<button type="button" data-acao="corpo-de" data-pessoa="${p}" aria-pressed="${p === de}">${vela(p, 20)}${p === eu ? 'Você' : esc(nomeDe(estado, p))}</button>`).join('')}</div>
      ${comparador(ctx, s, de)}${meu ? passosDoDono(ctx, s) : deOutra}${votacao(ctx)}</div>`;
  }

  /* ---------- ajustes ---------- */
  const SITUACOES = { ok: 'Tudo sincronizado', enviando: 'Sincronizando', offline: 'Sem internet; envia quando voltar', erro: 'Erro ao sincronizar', desligado: 'Conectado' };
  const item = (rotulo, valor, acao, extra) => `<li><button type="button" data-acao="${acao}" ${extra || ''}><span>${rotulo}</span><b>${valor}</b>${icone('depois', 16)}</button></li>`;

  function ajustes(ctx) {
    const { estado, eu } = ctx;
    const c = R.config(estado);
    const p = R.vivo(estado, 'pessoas', eu) || {};
    const kg = R.pesoEm(estado, eu, ctx.hoje);
    const abrir = (f) => `data-form="${f}"`;
    const sinc = ctx.conexao
      ? `<p id="sinc" class="sinc ${ctx.sinc.situacao}">${SITUACOES[ctx.sinc.situacao] || ''}${ctx.sinc.situacao === 'erro' && ctx.sinc.mensagem ? `: ${esc(ctx.sinc.mensagem)}` : ''}${ctx.conexao.ultima && ctx.sinc.situacao !== 'erro' ? `, última vez ${quando(ctx.conexao.ultima, ctx.agora)}` : ''}</p>
        <div class="dois">${botao('copiar-codigo', 'Copiar código de conexão', 'suave')}${botao('sincronizar', 'Sincronizar agora', 'suave')}</div>
        <p class="mudo">O código dá acesso a tudo, inclusive às fotos. Mande só para a outra pessoa e use no gerador do PC.</p>${elo('desconectar', 'Desconectar este aparelho')}`
      : `<p>Os dados estão só neste aparelho. Conecte a planilha para os dois verem o mesmo placar.</p>${botao('abrir', 'Conectar a planilha', 'cheio', abrir('conectar'))}`;
    return `<header class="topo"><div class="linha comeco"><button type="button" class="seta" data-acao="voltar" aria-label="Voltar para Hoje">${icone('antes', 20)}</button><h1>Ajustes</h1></div></header>${onda}<div class="conteudo">${faixaFila(ctx)}
      <h2 class="menor">Você</h2><ul class="lista">
        ${item('Nome', esc(p.nome || ''), 'abrir', abrir('nome'))}
        ${item('Peso', kg ? `${String(kg).replace('.', ',')} kg` : 'informar', 'abrir', abrir('peso'))}
        ${item('Altura', p.altura ? `${p.altura} cm` : 'informar', 'abrir', abrir('altura'))}
        ${item('Objetivo', nomesDosObjetivos(p.objetivo) || 'escolher', 'abrir', abrir('objetivo'))}</ul>
      <p class="mudo">Peso e altura não aparecem no app para ${esc(nomeDe(estado, R.outra(eu)))}. Na planilha, quem é dono dela consegue ver.</p>
      <h2 class="menor">Competição</h2><ul class="lista">
        ${item('Início', diaMes(c.inicio), 'abrir', abrir('datas'))}${item('Viagem', diaMes(c.viagem), 'abrir', abrir('datas'))}</ul>
      <h2 class="menor">Planilha</h2>${sinc}
      <h2 class="menor">Aparelho</h2>
      ${ctx.instalado ? '' : botao('abrir', 'Instalar na tela inicial', 'cheio', abrir('instalar'))}
      <div class="dois">${botao('backup', 'Salvar backup', 'suave')}${botao('restaurar', 'Restaurar backup', 'suave')}</div>
      <p class="mudo">O backup guarda os registros, não as fotos. Restaurar só devolve o que falta.</p>
      ${elo('abrir', 'Trocar a pessoa deste aparelho', abrir('trocar-pessoa'))}
      <p class="mudo versao">Versão ${esc(ctx.versao)}</p></div>`;
  }

  /* ---------- entrada ---------- */
  const campo = (rotulo, html, dica = '') => `<label class="campo"><span>${rotulo}</span>${html}${dica ? `<small>${dica}</small>` : ''}</label>`;
  const objetivos = (atual) => `<div class="opcoes" role="group">${Object.entries(OBJETIVOS).map(([v, [t, d]]) => `<label><input type="checkbox" name="objetivo" value="${v}" ${String(atual || '').split('+').includes(v) ? 'checked' : ''}><span><b>${t}</b><small>${d}</small></span></label>`).join('')}</div>
        <p class="mudo">Pode marcar mais de um. A meta mostra só o que estiver marcado.</p>`;
  const palavras = (valor) => campo('Com suas palavras (opcional)', `<input name="observacao" maxlength="200" autocomplete="off" value="${esc(valor || '')}" placeholder="Perder a barriga, sem ficar musculoso">`);

  function entrada(ctx) {
    const { estado, ui } = ctx;
    const mar = `<div class="fundo-mar"><header class="topo alto"><h1>Maceió 2027</h1><p>Treino, água e sono, um contra o outro, até a viagem.</p></header>
      ${D.cena({ p1: 0, p2: 0, lider: null, fracao: 0.3, nomes: { p1: 'Eu', p2: 'Você' }, viagem: 'até a praia' })}</div>`;
    const passos = {
      inicio: () => `${mar}<div class="conteudo">
        ${ctx.instalado ? '' : `<div class="faixa">Primeiro, ponha o app na tela inicial. No iPhone, o que for feito aqui no navegador não aparece no app instalado.<br>${elo('abrir', 'Como instalar', 'data-form="instalar"')}</div>`}
        ${botao('passo', 'Começar a competição', 'cheio grande', 'data-passo="novo"')}
        ${botao('passo', 'Já tenho o código de conexão', 'contorno grande', 'data-passo="conectar"')}
        <p class="mudo">Quem começa define as datas e depois manda o código para a outra pessoa.</p></div>`,
      novo: () => `${topo('Começar')}<form class="conteudo" data-form="novo">
        ${campo('Seu nome', '<input name="nome" required maxlength="20" autocomplete="off">')}
        ${campo('Nome da outra pessoa', '<input name="outra" required maxlength="20" autocomplete="off">')}
        <div class="dois">${campo('Início', `<input name="inicio" type="date" required value="${ctx.hoje}">`)}${campo('Dia da viagem', '<input name="viagem" type="date" required>')}</div>
        <p class="erro" role="alert"></p><button class="btn cheio grande">Criar competição</button>${elo('passo', 'Voltar', 'data-passo="inicio"')}</form>`,
      conectar: () => `${topo('Conectar')}<form class="conteudo" data-form="conectar">
        ${campo('Código de conexão', '<textarea name="codigo" rows="4" required autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="maceio:..."></textarea>', 'Está em Ajustes, no celular de quem começou.')}
        <p class="erro" role="alert"></p><button class="btn cheio grande">Conectar</button>${elo('passo', 'Voltar', 'data-passo="inicio"')}</form>`,
      quem: () => `${topo('Quem usa este celular?')}<div class="conteudo">
        ${['p1', 'p2'].map((p) => `<button type="button" class="btn suave grande" data-acao="sou" data-pessoa="${p}">${vela(p, 26)}${esc(nomeDe(estado, p))}</button>`).join('')}</div>`,
    };
    return (passos[ui.passo] || passos.inicio)();
  }

  /* ---------- formulários (abrem na folha) ---------- */
  const numero = (nome, valor, extra) => `<input name="${nome}" inputmode="decimal" autocomplete="off" required value="${valor == null ? '' : esc(String(valor).replace('.', ','))}" ${extra || ''}>`;
  const fim = (texto) => `<p class="erro" role="alert"></p><button class="btn cheio grande">${texto}</button>`;

  const valeSono = (min) => (min >= R.SONO_MINIMO ? 'vale 1 ponto' : `faltam ${horas(R.SONO_MINIMO - min)} para o ponto`);

  const FORMULARIOS = {
    peso: (ctx) => ['Seu peso', `${campo('Peso em kg', numero('kg', R.pesoEm(ctx.estado, ctx.eu, ctx.hoje)), 'Vale a partir de hoje. A meta de água dos dias anteriores não muda.')}${fim('Salvar peso')}`],
    altura: (ctx) => ['Sua altura', `${campo('Altura em cm', numero('altura', (R.vivo(ctx.estado, 'pessoas', ctx.eu) || {}).altura))}${fim('Salvar altura')}`],
    nome: (ctx) => ['Seu nome', `${campo('Nome', `<input name="nome" required maxlength="20" autocomplete="off" value="${esc(nomeDe(ctx.estado, ctx.eu))}">`)}${fim('Salvar nome')}`],
    objetivo: (ctx) => ['Seu objetivo', `${objetivos((R.vivo(ctx.estado, 'pessoas', ctx.eu) || {}).objetivo)}${fim('Salvar objetivo')}`],
    datas: (ctx) => { const c = R.config(ctx.estado); return ['Datas', `<div class="dois">${campo('Início', `<input name="inicio" type="date" required value="${c.inicio}">`)}${campo('Dia da viagem', `<input name="viagem" type="date" required value="${c.viagem}">`)}</div><p class="mudo">Mudar as datas muda o placar dos dois.</p>${fim('Salvar datas')}`]; },
    agua: (ctx, dia, r) => ['Quanto você bebeu agora?', `${campo('Quantidade em ml', numero('ml', null, 'placeholder="350"'), `Soma ao que já está marcado ${dia === ctx.hoje ? 'hoje' : 'ontem'}: ${litros(r.ml)} L.`)}${fim('Somar')}${elo('abrir', 'Corrigir o total do dia', 'data-form="agua-total"')}`],
    'agua-total': (ctx, dia, r) => ['Corrigir a água do dia', `${campo('Total do dia, em ml', numero('ml', r.ml), 'Este valor substitui o que está marcado.')}${fim('Salvar o total')}`],
    sono: (ctx, dia, r) => {
      // Um controle só, com o tempo grande no meio e, embaixo, se aquilo vale o ponto: nada de lista que parece campo de texto.
      const min = r.sono ? r.sono.minutos : R.SONO_MINIMO;
      return [`Sono de ${diaSemana(R.somaDias(dia, -1))} para ${diaSemana(dia)}`, `<div class="carga"><div><b>Quanto você dormiu</b><small id="sono-vale">${valeSono(min)}</small></div>
          <div class="mexe"><button type="button" data-acao="sono-passo" data-s="-15" aria-label="15 minutos a menos">−</button><output id="sono-tempo">${horas(min)}</output><button type="button" data-acao="sono-passo" data-s="15" aria-label="15 minutos a mais">+</button></div></div>
        <input type="hidden" name="total" value="${min}">
        <fieldset><legend>Como foi a noite?</legend><div class="notas">${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="nota" value="${n}" required ${r.sono && r.sono.nota === n ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div><p class="linha mudo"><span>péssima</span><span>ótima</span></p></fieldset>
        <p class="mudo">A nota não vale ponto. Pode ser sincero.</p>${fim('Salvar sono')}`];
    },
    treino: (ctx, dia, r, t, previa) => {
      const v = t || {};
      const conhecida = !v.atividade || ATIVIDADES.includes(v.atividade);
      return [t && t.id ? 'Editar treino' : dia === ctx.hoje ? 'Treino de hoje' : 'Treino de ontem', `${previa ? `<img class="previa" src="${esc(previa)}" alt="Foto escolhida">` : ''}
        ${t && t.id ? '' : elo('foto-treino', 'Trocar a foto', 'data-origem="galeria"')}
        <fieldset><legend>Atividade</legend><div class="chips">${ATIVIDADES.map((a) => `<label><input type="radio" name="atividade" value="${a}" required ${a === v.atividade ? 'checked' : ''}><span>${a}</span></label>`).join('')}<label><input type="radio" name="atividade" value="outra" ${conhecida ? '' : 'checked'}><span>Outra</span></label></div></fieldset>
        <div class="so-outra">${campo('Qual?', `<input name="qual" maxlength="24" autocomplete="off" value="${conhecida ? '' : esc(v.atividade)}">`)}</div>
        ${campo('Duração em minutos', `<input name="minutos" inputmode="numeric" autocomplete="off" required value="${v.minutos || ''}">`)}
        <div class="quatro">${[30, 45, 60, 90].map((n) => botao('minutos', `${n}`, 'suave', `data-min="${n}"`)).join('')}</div>
        ${campo('Legenda (opcional)', `<input name="legenda" maxlength="140" autocomplete="off" value="${esc(v.legenda || '')}">`)}${fim(t && t.id ? 'Salvar treino' : 'Postar treino')}
        ${t && t.id ? elo('excluir-treino', 'Excluir treino', `data-id="${esc(t.id)}"`) : ''}`];
    },
    angulo: (ctx, dia, r, t, previa, f) => [`${NOMES_FOTO[f.momento]}, ${DE_ANGULO[f.angulo]}`, `<ul class="dicas"><li>${f.angulo === 'lado' ? 'De perfil, olhando para a frente, sempre o mesmo lado' : 'De costas, pés na mesma posição da foto de frente'}</li><li>Braços soltos, sem encolher a barriga</li><li>A mesma roupa, o mesmo lugar e a mesma distância</li></ul>${f.momento === 'antes' ? `<label class="aceite"><input type="checkbox" name="aceiteGoogle" ${(R.vivo(ctx.estado, 'corpo', idCorpo(ctx.eu, 'antes', f.angulo)) || {}).aceiteGoogle === true ? 'checked' : ''}><span>Aceito que esta foto também vá para o Google, para o gerador criar a meta deste ângulo. Sem marcar, ela serve só para comparar.</span></label>` : ''}<p class="erro" role="alert"></p>
        <div class="dois"><button class="btn cheio" value="camera">${icone('camera', 20)}Câmera</button><button class="btn contorno" value="galeria">Galeria</button></div>`],
    antes: (ctx) => {
      const p = R.vivo(ctx.estado, 'pessoas', ctx.eu) || {};
      return ['Foto do antes, de frente', `<ul class="dicas"><li>Corpo inteiro, de frente, braços soltos</li><li>Roupa de treino mais justa, a mesma que vai usar no fim</li><li>Fundo liso e luz de frente</li></ul>
        <fieldset><legend>O que você quer até a viagem?</legend>${objetivos(p.objetivo)}</fieldset>
        ${palavras('')}
        <div class="dois">${campo('Altura em cm', numero('altura', p.altura))}${campo('Peso em kg', numero('kg', R.pesoEm(ctx.estado, ctx.eu, ctx.hoje)))}</div>
        <label class="aceite"><input type="checkbox" name="aceite" required><span>Tenho 18 anos ou mais e aceito que esta foto seja enviada ao Google para criar a imagem da meta. Ela fica guardada no Drive de quem criou a planilha.</span></label>
        <p class="erro" role="alert"></p>
        <div class="dois"><button class="btn cheio" value="camera">${icone('camera', 20)}Câmera</button><button class="btn contorno" value="galeria">Galeria</button></div>`];
    },
    depois: () => ['Foto do depois', `<ul class="dicas"><li>A mesma roupa e a mesma pose do antes</li><li>O mesmo lugar e a mesma luz, se der</li></ul><p class="erro" role="alert"></p>
        <div class="dois"><button class="btn cheio" value="camera">${icone('camera', 20)}Câmera</button><button class="btn contorno" value="galeria">Galeria</button></div>`],
    'outra-meta': (ctx) => {
      const { pedido } = situacaoCorpo(ctx.estado, ctx.eu);
      return ['O que a meta deve mostrar', `<fieldset><legend>O que você quer até a viagem?</legend>${objetivos((pedido || {}).objetivo)}</fieldset>
        ${palavras((pedido || {}).observacao)}<p class="mudo">O rosto, a roupa e a pose continuam os mesmos.</p>${fim('Pedir esta meta')}`];
    },
    conectar: () => ['Conectar a planilha', `${campo('Código de conexão', '<textarea name="codigo" rows="3" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="maceio:..."></textarea>')}
        <p class="mudo">Ainda não tem o código? Use o endereço e a chave que o script da planilha mostrou:</p>
        ${campo('Endereço que termina em /exec', '<input name="url" type="url" autocapitalize="off" autocomplete="off" spellcheck="false">')}
        ${campo('Chave de acesso', '<input name="chave" autocapitalize="off" autocomplete="off" spellcheck="false">')}${fim('Conectar')}`],
    'trocar-pessoa': (ctx) => ['Quem usa este aparelho?', `<p>Os registros não mudam de dono; muda só quem este aparelho representa.</p>${['p1', 'p2'].map((p) => `<button type="button" class="btn suave grande" data-acao="sou" data-pessoa="${p}">${vela(p, 26)}${esc(nomeDe(ctx.estado, p))}${p === ctx.eu ? ' (agora)' : ''}</button>`).join('')}`],
    instalar: (ctx) => ['Instale na tela inicial', `<p>Instalado, o app abre em tela cheia e o celular não apaga os dados quando fica alguns dias sem uso.</p>
        ${ctx.ios ? '<ol class="dicas"><li>No Safari, toque em Compartilhar</li><li>Escolha Adicionar à Tela de Início</li><li>Abra o app pelo ícone novo e continue por lá</li></ol>' : ctx.podeInstalar ? botao('instalar', 'Instalar', 'cheio grande') : '<ol class="dicas"><li>No Chrome, abra o menu de três pontos</li><li>Escolha Instalar app ou Adicionar à tela inicial</li></ol>'}
        ${elo('fechar', 'Continuar no navegador')}`],
  };

  const folha = (titulo, corpo, form) => `<div class="folha-topo"><h2 id="folha-titulo">${esc(titulo)}</h2><button type="button" class="seta" data-acao="fechar" aria-label="Fechar">${icone('fechar', 20)}</button></div>
    ${form ? `<form data-form="${form}" novalidate>${corpo}</form>` : corpo}`;

  /* Ajustes é raro e mora na engrenagem da tela Hoje; a barra fica com o que se usa todo dia. */
  const VISTAS = [['hoje', 'Hoje'], ['treino', 'Treinos'], ['placar', 'Placar'], ['feed', 'Feed'], ['corpo', 'Corpo']];
  const barra = (vista) => `<nav class="barra" aria-label="Seções">${VISTAS.map(([v, t]) => `<button type="button" data-acao="ir" data-vista="${v}" ${v === vista ? 'aria-current="page"' : ''}><span>${icone(v)}</span>${t}</button>`).join('')}</nav>`;

  const api = { hoje, feed, placar, corpo, ajustes, entrada, barra, folha, valeSono, FORMULARIOS, OBJETIVOS, NOMES_FOTO, DE_ANGULO, idCorpo, metaDoAngulo, situacaoCorpo, nomeDe, horas, litros, diaExtenso, diaMes, quando, imagem };
  if (noNode) module.exports = api;
  else raiz.Telas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
