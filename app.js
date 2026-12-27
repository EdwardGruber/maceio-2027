/* Maceió 2027: estado do aparelho, toques, formulários e sincronização. O HTML vem de telas.js. */
(function () {
  'use strict';
  const R = Regras;
  const VERSAO = '1.10';
  const CHAVE = 'maceio2027:v1';
  const ID_BACKUP = 'maceio-2027';
  const LIMITE_AGUA = 10000;

  const $ = (s, el = document) => el.querySelector(s);
  const hoje = () => R.hojeLocal();
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalado = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

  /* ---------- armazenamento ---------- */
  function carregar() {
    try {
      const b = JSON.parse(localStorage.getItem(CHAVE));
      if (b && b.estado) {
        return Sincronia.atualizarBanco(b, R.COLECOES);
      }
    } catch (e) { /* indisponível ou corrompido: começa limpo */ }
    return { estado: R.estadoNovo(), pendentes: {}, sinc: null, eu: null };
  }
  let banco = carregar();

  function salvar() {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(banco));
      return true;
    } catch (e) {
      avisar('O celular não deixou salvar. Libere espaço e tente de novo.');
      return false;
    }
  }

  function gravar(colecao, reg) {
    const antes = banco.estado[colecao][reg.id];
    // Sempre mais novo que o registro que está substituindo, mesmo com o relógio do outro celular adiantado.
    banco.estado[colecao][reg.id] = { ...reg, atualizadoEm: Math.max(Date.now(), ((antes && antes.atualizadoEm) || 0) + 1) };
    banco.pendentes[colecao + '|' + reg.id] = 1;
  }

  /* `marcou`: a pessoa acabou de registrar treino, água ou sono. Só assim pode haver festa do dia: o que chega
     pronto da planilha, de um backup ou ao entrar no jogo não é feito de agora. */
  function concluir(marcou) {
    const festa = marcou === true ? festaDoDia() : null;
    salvar();
    desenhar();
    agendarSinc();
    if (festa) soltarFesta(festa);
  }

  /* ---------- festa ---------- */
  /* O que já foi festejado fica no aparelho: desfazer e refazer não repete a festa do mesmo dia. */
  const festas = () => { banco.festas = banco.festas || { dias: [], semana: '' }; return banco.festas; };
  // Enfeite não pode custar um registro: se a festa falhar, o que a pessoa marcou é salvo do mesmo jeito.
  const soltarFesta = (o) => { try { Festa.soltar(o); } catch (e) { /* segue sem festa */ } };
  let cheiosNaTela = []; // dias completos no último desenho: o que já chegou completo (de outro aparelho, de antes) não é novidade
  const diasCheios = () => (temJogo() ? [hoje(), R.somaDias(hoje(), -1)] : [])
    .filter((d) => R.podeEditar(banco.estado, d, hoje()) && R.resumoDia(banco.estado, banco.eu, d).pontos === R.PONTOS_DO_DIA);
  /* Se a marcação de agora fechou os 5 pontos de um dia, devolve a festa e anota o dia como festejado. */
  function festaDoDia() {
    const f = festas();
    const novos = diasCheios().filter((d) => !cheiosNaTela.includes(d) && !f.dias.includes(d));
    if (!novos.length) return null;
    f.dias = [...f.dias, ...novos].slice(-4);
    return { titulo: 'Dia completo!', linha: `${novos.includes(hoje()) ? 'Hoje' : 'Ontem'} valeu ${R.PONTOS_DO_DIA} de ${R.PONTOS_DO_DIA}.`, pessoa: banco.eu };
  }
  /* A última semana decidida, uma vez só e só para quem venceu. Vem depois de a planilha responder, para a conta
     incluir os pontos da outra pessoa, e só de terça em diante, quando o domingo não aceita mais correção.
     Com a folha aberta, fica para a próxima vez. */
  function festejarSemana() {
    try {
      if (!temJogo() || folha.open || document.visibilityState !== 'visible') return;
      const s = R.semanaDecidida(banco.estado, hoje());
      const f = festas();
      if (!s || s.vencedor !== banco.eu || f.semana === s.seg) return;
      f.semana = s.seg;
      salvar();
      soltarFesta({ titulo: 'A semana é sua!', linha: `Você fechou em ${s[banco.eu]} a ${s[R.outra(banco.eu)]}.`, pessoa: banco.eu });
    } catch (e) { /* enfeite: uma falha aqui não pode parecer erro de sincronização */ }
  }

  /* ---------- tela ---------- */
  const ui = { vista: 'hoje', dia: null, diaPlacar: null, mes: hoje().slice(0, 7), corpoDe: null, angulo: 'frente', comparar: 'antes-meta', corte: 50, feedAte: 20, passo: 'inicio', redesenhar: false };
  let fila = new Set();
  let pedidoInstalar = null;
  let diaDesenhado = hoje();
  let telaDesenhada = '';
  const ultimos = {}; // último transform de cada peça animada

  const temJogo = () => !!banco.eu && !!R.config(banco.estado);
  const contexto = () => treino.contexto({
    estado: banco.estado, eu: banco.eu, hoje: hoje(), agora: Date.now(), ui, conexao: banco.sinc, sinc,
    fila, fotosPendentes: fila.size, foto: Fotos.pronta, instalado: instalado(), ios, podeInstalar: !!pedidoInstalar, versao: VERSAO,
  });

  function desenhar() {
    const app = $('#app');
    const ativo = document.activeElement;
    const foco = ativo && app.contains(ativo) ? [...ativo.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : '';
    ui.redesenhar = false;
    diaDesenhado = hoje();
    cheiosNaTela = diasCheios();
    guardarMovimento(app);
    app.innerHTML = temJogo() ? Telas[ui.vista](contexto()) : Telas.entrada(contexto());
    $('#barra').innerHTML = temJogo() ? Telas.barra(ui.vista) : '';
    // Só a chegada numa tela anima a entrada das peças. Redesenhar a mesma tela (um toque, a planilha) não repete:
    // logo depois da chegada, o desenho novo retoma a entrada do ponto em que estava; mais tarde, nem a tem.
    const tela = temJogo() ? ui.vista : `entrada-${ui.passo}`;
    if (tela !== telaDesenhada) chegada = relogio();
    const retoma = temRelogio && relogio() - chegada < 1500;
    [app, $('#barra')].forEach((el) => el.classList.toggle('entrando', tela !== telaDesenhada || retoma));
    telaDesenhada = tela;
    acertarRelogio([app, $('#barra')]);
    animar(app);
    treino.depoisDeDesenhar();
    Fotos.marcar(app);
    if (foco) { const alvo = $(foco, app); if (alvo) alvo.focus({ preventScroll: true }); }
  }

  const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
  /* Trocar o HTML recria os elementos, e cada animação recomeçaria do zero: o mar daria um salto a cada toque.
     Por isso todas seguem o relógio do documento: os laços (mar, jangadas, bolhas) contam desde a abertura do app,
     e as de entrada, desde a chegada à tela. Em navegador sem esse controle, fica como o CSS manda. */
  const temRelogio = typeof CSSAnimation !== 'undefined' && !!document.timeline && !!Element.prototype.getAnimations;
  const relogio = () => (temRelogio && document.timeline.currentTime) || 0;
  let chegada = -1e9;
  function acertarRelogio(raizes) {
    if (!temRelogio) return;
    raizes.forEach((raiz) => raiz.getAnimations({ subtree: true }).forEach((a) => {
      try {
        if (a instanceof CSSAnimation) a.startTime = a.effect.getComputedTiming().iterations === Infinity ? 0 : chegada;
      } catch (e) { /* enfeite: sem o acerto, a animação só recomeça */ }
    }));
  }
  /* Antes de trocar o HTML, anota onde cada peça e cada número estão de fato na tela (podem estar no meio do caminho). */
  function guardarMovimento(app) {
    app.querySelectorAll('[data-anima]').forEach((el) => { const t = getComputedStyle(el).transform; if (t && t !== 'none') ultimos[el.dataset.anima] = t; });
    app.querySelectorAll('[data-conta]').forEach((el) => { const n = Number(el.textContent); if (Number.isFinite(n)) numerosNaTela[el.dataset.conta] = n; });
  }
  /* De onde a peça parte na primeira vez que aparece: as jangadas zarpam da borda e a água enche do vazio. */
  const partida = (el) => {
    if (semMovimento.matches) return el.dataset.transform;
    if (el.dataset.anima.startsWith('barco')) return el.dataset.transform.replace(/translate\([^,]+/, 'translate(-96px');
    return el.dataset.anima === 'agua' ? 'translateX(-100%)' : el.dataset.transform;
  };
  /* As peças nascem onde estavam no desenho anterior e deslizam até o lugar novo. Primeiro todas no lugar
     antigo, depois todas para o novo: medir a tela no meio faria as seguintes saírem do zero. */
  function animar(app) {
    const pecas = [...app.querySelectorAll('[data-anima]')];
    pecas.forEach((el) => { el.style.transform = ultimos[el.dataset.anima] || partida(el); });
    app.getBoundingClientRect();
    pecas.forEach((el) => { el.style.transform = el.dataset.transform; });
    contar(app);
  }

  /* Número marcado com data-conta sobe (ou desce) do valor que a tela mostrava até o novo; na primeira vez, sai do zero.
     O valor certo já está escrito no HTML: se a contagem for interrompida por outro desenho, nada fica errado. */
  const numerosNaTela = {};
  function contar(app) {
    app.querySelectorAll('[data-conta]').forEach((el) => {
      const chave = el.dataset.conta;
      const ate = Number(el.textContent);
      const de = numerosNaTela[chave] === undefined ? 0 : numerosNaTela[chave];
      numerosNaTela[chave] = ate;
      if (!Number.isFinite(ate) || de === ate || semMovimento.matches) return;
      const dura = Math.max(350, Math.min(900, Math.abs(ate - de) * 30));
      const inicio = performance.now();
      el.textContent = de;
      const passo = (agora) => {
        if (!el.isConnected) return;
        const t = Math.max(0, Math.min(1, (agora - inicio) / dura));
        el.textContent = Math.round(de + (ate - de) * (1 - Math.pow(1 - t, 3)));
        if (t < 1) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    });
  }

  function desenharSePossivel() {
    const a = document.activeElement;
    if ($('#folha').open || (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) || (!temJogo() && ui.passo !== 'inicio')) { ui.redesenhar = true; return; }
    desenhar();
  }

  function irPara(vista, trocarEndereco = true) {
    // Quem entrou em Ajustes pela engrenagem volta com o Voltar do celular para onde estava, sem reabrir Ajustes.
    ui.deDentro = trocarEndereco && vista === 'ajustes';
    ui.vista = vista;
    ui.dia = null;
    ui.diaPlacar = null;
    if (vista === 'placar') ui.mes = mesInicial();
    if (trocarEndereco && location.hash !== '#' + vista) history.pushState(null, '', '#' + vista);
    desenhar();
    scrollTo(0, 0);
  }
  function mesInicial() {
    const c = R.config(banco.estado);
    return [c.inicio, [hoje(), c.viagem].sort()[0]].sort()[1].slice(0, 7);
  }

  /* ---------- folha e avisos ---------- */
  const folha = $('#folha');
  let conexaoEmEspera = null; // conexão já testada, aguardando a pessoa dizer quem é
  let form = null; // o que está aberto na folha: { tipo, dia, ... }

  function abrirFolha(html, classe = '') {
    folha.className = classe;
    folha.innerHTML = html;
    if (!folha.open) folha.showModal();
    folha.scrollTop = 0;
    Fotos.marcar(folha);
  }
  function fecharFolha() { if (folha.open) folha.close(); }
  folha.addEventListener('close', () => {
    // O aviso de fechar chega atrasado: outra folha pode já ter aberto no lugar.
    if (folha.open) return;
    if (form && form.previa && form.previaNova) URL.revokeObjectURL(form.previa);
    form = null;
    ui.aoConfirmar = null;
    if (banco.eu) conexaoEmEspera = null;
    folha.innerHTML = '';
    if (ui.redesenhar) desenhar();
  });
  // Foto tirada pelo app não vai para a galeria: com ela na folha, só o X fecha, nunca um esbarrão, Esc ou Voltar.
  const temFoto = () => !!(folha.open && form && form.foto);
  folha.addEventListener('cancel', (e) => { if (temFoto()) e.preventDefault(); });
  folha.addEventListener('click', (e) => {
    if (e.target !== folha || temFoto()) return;
    // A margem interna da folha também responde como "folha": só fecha o toque realmente fora dela.
    const r = folha.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) fecharFolha();
  });

  function abrirForm(tipo, extras = {}) {
    const dia = extras.dia || ui.dia || hoje();
    form = { tipo, dia, ...extras };
    const [titulo, corpo] = Telas.FORMULARIOS[tipo](contexto(), dia, banco.eu ? R.resumoDia(banco.estado, banco.eu, dia) : null, extras.registro || extras.prefeito, extras.previa, form);
    abrirFolha(Telas.folha(titulo, corpo, tipo));
  }

  function confirmar(titulo, texto, rotulo, fazer) {
    abrirFolha(Telas.folha(titulo, `<p>${Desenhos.esc(texto)}</p><div class="dois"><button type="button" class="btn cheio" data-acao="confirmar">${Desenhos.esc(rotulo)}</button><button type="button" class="btn contorno" data-acao="fechar">Cancelar</button></div>`));
    ui.aoConfirmar = fazer;
  }

  function avisar(texto, desfazer) {
    const item = document.createElement('div');
    item.className = 'aviso';
    item.innerHTML = `<span>${Desenhos.esc(texto)}</span>${desfazer ? '<button type="button">Desfazer</button>' : ''}`;
    if (desfazer) $('button', item).onclick = () => { desfazer(); item.remove(); };
    $('#avisos').replaceChildren(item);
    setTimeout(() => item.remove(), desfazer ? 7000 : 4000);
  }
  const erroNoForm = (texto) => { const p = $('.erro', folha.open ? folha : $('#app')); if (p) { p.textContent = texto; p.scrollIntoView({ block: 'nearest' }); } else avisar(texto); };

  const treino = TreinoApp.criar({
    banco: () => banco, ui, gravar, concluir, salvar, desenhar, avisar, confirmar, abrirFolha, fecharFolha, irPara, hoje,
  });

  /* ---------- fotos ---------- */
  const MENSAGEM_FOTO = {
    foto: 'Não consegui abrir essa foto. Tente outra, ou tire uma pela câmera.',
    espaco: 'O celular está sem espaço para guardar a foto. Libere espaço e tente de novo.',
  };
  const textoDoErroDeFoto = (e) => MENSAGEM_FOTO[e.message] || MENSAGEM_FOTO.foto;

  /* Precisa ser chamado direto no toque: o celular só abre a câmera assim. */
  function escolherFoto(origem, aoEscolher) {
    const campo = $(origem === 'galeria' ? '#arquivo-galeria' : '#arquivo-camera');
    campo.value = '';
    campo.onchange = async () => {
      const arquivo = campo.files[0];
      if (!arquivo) return;
      let foto;
      try {
        foto = await Fotos.preparar(arquivo);
      } catch (e) {
        if (folha.open && $('.erro', folha)) erroNoForm(textoDoErroDeFoto(e)); else avisar(textoDoErroDeFoto(e));
        return;
      }
      aoEscolher(foto, URL.createObjectURL(foto.mini));
    };
    campo.click();
  }

  async function guardarFoto(prefixo, foto) {
    const id = Fotos.novoId(prefixo);
    await Fotos.guardar(id, foto);
    return id;
  }

  Fotos.aoMudar(async () => {
    const nova = new Set(await Fotos.naFila());
    const mudou = nova.size !== fila.size;
    fila = nova;
    if (mudou) desenharSePossivel();
  });

  /* ---------- corpo ---------- */
  const mesesAteViagem = () => Math.max(1, Math.round(R.diasEntre(hoje(), R.config(banco.estado).viagem) / 30));
  function pedirMeta(foto, observacao) {
    const p = R.vivo(banco.estado, 'pessoas', banco.eu);
    const criadoEm = Date.now();
    gravar('pedidos', {
      id: `${banco.eu}|${criadoEm}`, pessoa: banco.eu, criadoEm, foto, objetivo: p.objetivo, altura: p.altura,
      kg: R.pesoEm(banco.estado, banco.eu, hoje()), meses: mesesAteViagem(), observacao: observacao || '',
    });
  }
  const minhaSituacao = () => Telas.situacaoCorpo(banco.estado, banco.eu);

  function mostrarPreviaCorpo(foto, previa) {
    const antiga = form;
    abrirFolha(Telas.folha(`${Telas.NOMES_FOTO[antiga.momento]}, ${Telas.DE_ANGULO[antiga.angulo]}`, `<img class="previa" style="width:210px;height:280px" src="${previa}" alt="Foto escolhida"><p class="erro" role="alert"></p>
      <div class="dois"><button type="button" class="btn cheio" data-acao="usar-corpo">Usar esta foto</button><button type="button" class="btn contorno" data-acao="repetir-corpo">Tirar outra</button></div>`));
    if (antiga.previa) URL.revokeObjectURL(antiga.previa);
    form = { ...antiga, foto, previa, previaNova: true };
  }

  async function salvarCorpo() {
    const f = form;
    if (f.salvando) return;
    f.salvando = true;
    const eu = banco.eu;
    const { momento, angulo } = f;
    const id = Telas.idCorpo(eu, momento, angulo);
    const paraMeta = momento === 'antes' && angulo === 'frente';
    let foto;
    try {
      foto = await guardarFoto(momento, f.foto);
    } catch (e) {
      f.salvando = false;
      erroNoForm(textoDoErroDeFoto(e));
      return;
    }
    const velha = banco.estado.corpo[id];
    if (paraMeta) {
      gravar('pessoas', { ...banco.estado.pessoas[eu], altura: f.altura, objetivo: f.objetivo });
      if (R.pesoEm(banco.estado, eu, hoje()) !== f.kg) gravarPeso(f.kg);
    }
    gravar('corpo', { id, pessoa: eu, momento, angulo, foto, criadoEm: Date.now(), aceite: true, ...(momento === 'antes' && angulo !== 'frente' ? { aceiteGoogle: f.aceiteGoogle === true } : {}) });
    if (paraMeta) pedirMeta(foto, f.observacao);
    fecharFolha();
    ui.corpoDe = eu;
    ui.angulo = angulo;
    concluir();
    if (velha && velha.foto) Fotos.apagar([velha.foto]).catch(() => {});
    avisar(paraMeta ? 'Foto guardada. A meta entrou na fila.' : `Foto ${Telas.DE_ANGULO[angulo]} guardada.`);
  }

  /* ---------- toques ---------- */
  const gravarPeso = (kg) => gravar('pesos', { id: `${banco.eu}|${hoje()}`, pessoa: banco.eu, dia: hoje(), kg });

  /* O dia que um toque altera, conferido na hora: a tela pode ter ficado aberta passando da meia-noite. */
  function diaEditavel(dia = ui.dia || hoje()) {
    if (R.podeEditar(banco.estado, dia, hoje())) return dia;
    ui.dia = null;
    fecharFolha();
    desenhar();
    avisar('Esse dia já fechou.');
    return null;
  }

  function marcarAgua(dia, ml) {
    gravar('agua', { id: `${banco.eu}|${dia}`, pessoa: banco.eu, dia, ml: Math.max(0, Math.min(LIMITE_AGUA, Math.round(ml))) });
  }

  /* Toda mudança na água avisa o que fez e pode ser desfeita. */
  function mudarAgua(dia, total, texto) {
    const antes = R.resumoDia(banco.estado, banco.eu, dia);
    marcarAgua(dia, total);
    concluir(true);
    const bateu = !antes.aguaOk && R.resumoDia(banco.estado, banco.eu, dia).aguaOk;
    avisar(bateu ? 'Meta de água batida, 1 ponto.' : texto, () => {
      if (R.podeEditar(banco.estado, dia, hoje())) { marcarAgua(dia, antes.ml); concluir(); }
    });
  }

  const ACOES = {
    ir: (el) => irPara(el.dataset.vista),
    voltar: () => { if (ui.deDentro) history.back(); else irPara('hoje'); },
    fechar: fecharFolha,
    confirmar: () => { const f = ui.aoConfirmar; fecharFolha(); if (f) f(); },
    abrir: (el) => {
      const tipo = el.dataset.form;
      if (['agua', 'agua-total', 'sono'].includes(tipo) && !diaEditavel()) return;
      const deCorpo = { antes: { momento: 'antes', angulo: 'frente' }, depois: { momento: 'depois', angulo: 'frente' }, angulo: { momento: el.dataset.momento, angulo: el.dataset.angulo } };
      abrirForm(tipo, deCorpo[tipo]);
    },
    dia: (el) => { ui.dia = el.dataset.dia || null; desenhar(); scrollTo(0, 0); },
    passo: (el) => { ui.passo = el.dataset.passo; desenhar(); scrollTo(0, 0); },
    instalar: async () => {
      if (!pedidoInstalar) return;
      pedidoInstalar.prompt();
      await pedidoInstalar.userChoice;
      pedidoInstalar = null;
      fecharFolha();
      desenhar();
    },

    agua: (el) => {
      const dia = diaEditavel();
      if (dia) mudarAgua(dia, R.resumoDia(banco.estado, banco.eu, dia).ml + Number(el.dataset.ml), `${el.dataset.ml} ml marcados.`);
    },

    'foto-treino': (el) => {
      const editando = form && form.tipo === 'treino' && folha.open;
      const dia = editando ? form.dia : diaEditavel();
      if (!dia) return;
      escolherFoto(el.dataset.origem, (foto, previa) => {
        if (form && form.tipo === 'treino' && folha.open) {
          URL.revokeObjectURL(form.previa);
          Object.assign(form, { foto, previa });
          $('.previa', folha).src = previa;
          return;
        }
        abrirForm('treino', { dia, foto, previa, previaNova: true, prefeito: treino.paraAFoto() });
      });
    },
    minutos: (el) => { $('[name=minutos]', folha).value = el.dataset.min; },
    'sono-passo': (el) => {
      const campo = $('[name=total]', folha);
      const min = Math.max(15, Math.min(16 * 60, Number(campo.value) + Number(el.dataset.s)));
      campo.value = min;
      $('#sono-tempo', folha).textContent = Telas.horas(min);
      $('#sono-vale', folha).textContent = Telas.valeSono(min);
    },
    'editar-treino': (el) => {
      const t = R.vivo(banco.estado, 'treinos', el.dataset.id);
      if (t && diaEditavel(t.dia)) abrirForm('treino', { dia: t.dia, registro: t, previa: Fotos.pronta(t.foto) });
    },
    'excluir-treino': (el) => {
      const t = R.vivo(banco.estado, 'treinos', el.dataset.id);
      if (!t || !diaEditavel(t.dia)) return;
      confirmar('Excluir treino?', 'O treino sai do feed e do placar, e a foto é apagada.', 'Excluir', () => {
        gravar('treinos', { ...t, excluido: true });
        concluir();
        Fotos.apagar([t.foto]).catch(() => {});
      });
    },
    'ver-treino': (el) => {
      const t = R.vivo(banco.estado, 'treinos', el.dataset.id);
      if (!t) return;
      const nome = Telas.nomeDe(banco.estado, t.pessoa);
      abrirFolha(Telas.folha(`${t.atividade} de ${nome}`, `<div class="grande-foto">${Telas.imagem(contexto(), t.foto, `Treino de ${nome}`, { tamanho: 'cheia' })}</div>`), 'ampliada');
    },
    reagir: (el) => {
      const id = `${el.dataset.id}|${banco.eu}`;
      gravar('reacoes', { id, treino: el.dataset.id, pessoa: banco.eu, excluido: !!R.vivo(banco.estado, 'reacoes', id) });
      concluir();
      const curtido = $(`.curtir[aria-pressed="true"][data-id="${CSS.escape(el.dataset.id)}"]`);
      if (curtido) curtido.classList.add('pulo');
    },
    'mais-feed': () => { ui.feedAte += 20; desenhar(); },
    mes: (el) => {
      const [a, m] = ui.mes.split('-').map(Number);
      const d = new Date(Date.UTC(a, m - 1 + Number(el.dataset.passo), 1));
      ui.mes = d.toISOString().slice(0, 7);
      ui.diaPlacar = null;
      desenhar();
    },
    /* Tocar num dia do calendário abre o que cada um fez nele; tocar de novo, ou no X, fecha. */
    'dia-placar': (el) => {
      const antes = ui.diaPlacar;
      const dia = el.dataset.dia || null;
      ui.diaPlacar = dia === antes ? null : dia;
      desenhar();
      const aberto = $('#dia-aberto');
      const botao = $(`.calendario [data-dia="${ui.diaPlacar || antes}"]`);
      // O X some junto com o quadro: o foco fica no dia, aberto ou recém-fechado.
      if (botao) botao.focus({ preventScroll: true });
      // Rola antes de animar: a entrada desloca o quadro, e a rolagem mediria o lugar errado.
      if (aberto) aberto.scrollIntoView({ block: 'nearest', behavior: semMovimento.matches ? 'auto' : 'smooth' });
      if (aberto && ui.diaPlacar !== antes) aberto.classList.add('abre');
    },

    angulo: (el) => { ui.angulo = el.dataset.angulo; desenhar(); },
    'corpo-de': (el) => { ui.corpoDe = el.dataset.pessoa; desenhar(); },
    comparar: (el) => { ui.comparar = el.dataset.par; desenhar(); },
    'usar-corpo': salvarCorpo,
    'repetir-corpo': () => escolherFoto(form.origem, mostrarPreviaCorpo),
    'copiar-prompt': (el) => {
      const { angulo } = el.dataset;
      copiar(Prompt.montar({ ...minhaSituacao().pedido, angulo }), angulo === 'frente' ? 'Prompt copiado. Mande junto com a foto do antes.' : 'Prompt copiado. Mande com a foto do antes e a meta de frente.');
    },
    'salvar-foto': async (el) => {
      const r = R.vivo(banco.estado, 'corpo', Telas.idCorpo(banco.eu, 'antes', el.dataset.angulo));
      try {
        const foto = r && await Fotos.arquivo(r.foto);
        if (!foto) throw new Error('foto');
        await entregar(`antes-${el.dataset.angulo}.jpg`, foto);
      } catch (e) { avisar('Não consegui abrir a foto agora. Confira a internet e tente de novo.'); }
    },
    'meta-mao': (el) => {
      const { angulo } = el.dataset;
      const { pedido } = minhaSituacao();
      escolherFoto('galeria', async (foto, previa) => {
        URL.revokeObjectURL(previa);
        try {
          const id = await guardarFoto('meta', foto);
          let velha = null;
          if (angulo === 'frente') gravar('metas', { id: pedido.id, pessoa: banco.eu, situacao: 'pronta', foto: id, origem: 'mao' });
          else {
            const idMeta = Telas.idCorpo(banco.eu, 'meta', angulo);
            velha = R.vivo(banco.estado, 'corpo', idMeta);
            gravar('corpo', { id: idMeta, pessoa: banco.eu, momento: 'meta', angulo, foto: id, criadoEm: Date.now(), origem: 'mao' });
          }
          Object.assign(ui, { corpoDe: banco.eu, angulo, comparar: 'antes-meta' });
          concluir();
          scrollTo(0, 0);
          avisar(`Meta ${Telas.DE_ANGULO[angulo]} guardada.`);
          if (velha) Fotos.apagar([velha.foto]).catch(() => {});
        } catch (e) { avisar(textoDoErroDeFoto(e)); }
      });
    },
    'aceitar-angulos': () => {
      ['lado', 'costas'].forEach((a) => {
        const r = R.vivo(banco.estado, 'corpo', Telas.idCorpo(banco.eu, 'antes', a));
        if (r && r.aceiteGoogle !== true) gravar('corpo', { ...r, aceiteGoogle: true });
      });
      concluir();
      avisar('Na fila. Agora é só abrir o gerador no PC.');
    },
    'refazer-angulo': (el) => {
      const { angulo } = el.dataset;
      confirmar(`Refazer a meta ${Telas.DE_ANGULO[angulo]}?`, 'O gerador cria outra na próxima vez que for aberto no PC. Até lá, esta continua aqui.', 'Refazer', () => {
        const { foto } = Telas.metaDoAngulo(banco.estado, banco.eu, minhaSituacao(), angulo);
        gravar('corpo', { id: Telas.idCorpo(banco.eu, 'refazer', angulo), pessoa: banco.eu, momento: 'refazer', angulo, rejeitada: foto });
        concluir();
      });
    },
    'aceitar-meta': () => confirmar('Aceitar esta meta?', 'Ela passa a ser a sua meta. Dá para trocar até abrir a foto do depois.', 'Aceitar', () => {
      const { meta } = minhaSituacao();
      if (meta) { gravar('escolhas', { id: banco.eu, pessoa: banco.eu, meta: meta.id }); concluir(); }
    }),
    'trocar-meta': () => confirmar('Trocar de meta?', 'O aceite é desfeito. A imagem continua aqui: você aceita de novo ou pede outra.', 'Trocar', () => {
      const { escolha } = minhaSituacao();
      if (!escolha || R.liberaDepois(banco.estado, hoje())) return;
      gravar('escolhas', { ...escolha, excluido: true });
      Object.assign(ui, { angulo: 'frente', comparar: 'antes-meta' });
      concluir();
    }),
    votar: (el) => confirmar(`Votar em ${Telas.nomeDe(banco.estado, el.dataset.voto)}?`, 'O voto não pode ser mudado.', 'Votar', () => {
      if (R.vivo(banco.estado, 'votos', banco.eu)) return;
      gravar('votos', { id: banco.eu, pessoa: banco.eu, voto: el.dataset.voto });
      concluir();
    }),

    sou: (el) => escolherPessoa(el.dataset.pessoa),
    'copiar-codigo': () => copiar(Sincronia.codigo(banco.sinc.url, banco.sinc.chave), 'Código copiado. Mande só para quem vai usar.'),
    sincronizar: () => sincronizar(),
    desconectar: () => confirmar('Desconectar este aparelho?', 'Os registros continuam aqui, mas param de ir para a outra pessoa.', 'Desconectar', () => {
      banco.sinc = null;
      Fotos.usar(null);
      sinc.situacao = 'desligado';
      sinc.problema = '';
      salvar();
      desenhar();
    }),
    backup: () => entregar(`backup-maceio-${hoje()}.json`, new Blob([JSON.stringify({ app: ID_BACKUP, geradoEm: new Date().toISOString(), estado: semMedidasDaOutra() })], { type: 'application/json' })),
    restaurar: () => { const c = $('#arquivo-backup'); c.value = ''; c.click(); },
  };

  Object.assign(ACOES, treino.acoes);
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-acao]');
    if (el && !el.disabled && ACOES[el.dataset.acao]) ACOES[el.dataset.acao](el);
  });
  document.addEventListener('input', (e) => {
    if (!('corte' in e.target.dataset)) return;
    ui.corte = Number(e.target.value);
    e.target.closest('.palco').style.setProperty('--corte', ui.corte + '%');
  });

  /* A moldura da tela Corpo segue a proporção da foto, para não cortar cabeça nem pés. */
  document.addEventListener('load', (e) => {
    const palco = e.target.closest && e.target.closest('.palco');
    if (palco && !palco.style.aspectRatio) palco.style.aspectRatio = String(Math.max(0.5, Math.min(1, e.target.naturalWidth / e.target.naturalHeight)));
  }, true);

  async function copiar(texto, aviso) {
    try {
      await navigator.clipboard.writeText(texto);
      avisar(aviso);
    } catch (e) {
      abrirFolha(Telas.folha('Copie o texto', `<label class="campo"><span>Segure o dedo no texto para copiar</span><textarea rows="8" readonly>${Desenhos.esc(texto)}</textarea></label>`));
      $('textarea', folha).select();
    }
  }

  /* Peso e altura são só do dono: o arquivo deste aparelho não leva os da outra pessoa. */
  function semMedidasDaOutra() {
    const outra = R.outra(banco.eu);
    const e = JSON.parse(JSON.stringify(banco.estado));
    if (e.pessoas[outra]) delete e.pessoas[outra].altura;
    delete e.planos[outra];
    Object.values(e.pesos).forEach((r) => { if (r.pessoa === outra) delete e.pesos[r.id]; });
    Object.values(e.pedidos).forEach((r) => { if (r.pessoa === outra) delete e.pedidos[r.id]; });
    return e;
  }

  async function entregar(nome, blob) {
    // No iPhone, o app instalado não baixa arquivo direto: usa o menu de compartilhar, que também salva em Fotos.
    if (ios && navigator.canShare) {
      const arquivo = new File([blob], nome, { type: blob.type });
      if (navigator.canShare({ files: [arquivo] })) { await navigator.share({ files: [arquivo] }).catch(() => {}); return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  $('#arquivo-backup').addEventListener('change', async (e) => {
    const arquivo = e.target.files[0];
    if (!arquivo) return;
    let b = null;
    try { b = JSON.parse(await arquivo.text()); } catch (erro) { /* cai na mensagem abaixo */ }
    if (!b || b.app !== ID_BACKUP || !b.estado) { avisar('Esse arquivo não é um backup deste app.'); return; }
    const n = Sincronia.restaurarBackup(banco.estado, b.estado, banco.pendentes);
    if (n === null) { avisar('Os nomes desse backup não batem com os desta competição.'); return; }
    concluir();
    avisar(n ? `${n} ${n === 1 ? 'registro devolvido' : 'registros devolvidos'}.` : 'Nada faltava: tudo do backup já está aqui.');
  });

  /* ---------- envio dos formulários ---------- */
  const numeroDe = (texto) => { const n = Number(String(texto).trim().replace(',', '.')); return String(texto).trim() && Number.isFinite(n) ? n : null; };
  // Inteiro de verdade: "1.500" é mil e quinhentos, e "2,5" (litros?) é recusado em vez de virar 3 ml.
  const inteiroDe = (texto) => { const t = String(texto).trim(); return /^(\d+|\d{1,3}(\.\d{3})+)$/.test(t) ? Number(t.replace(/\./g, '')) : null; };
  const lerPeso = (t) => { const kg = numeroDe(t); if (kg === null || kg < 30 || kg > 250) throw new Error('Escreva o peso em kg, entre 30 e 250.'); return Math.round(kg * 10) / 10; };
  const lerAltura = (t) => { let a = numeroDe(t); if (a !== null && a < 3) a *= 100; if (a === null || a < 120 || a > 230) throw new Error('Escreva a altura em centímetros, como 170.'); return Math.round(a); };
  const lerObservacao = (t) => String(t || '').trim().slice(0, 200);
  const lerNome = (t) => { const n = String(t).trim().slice(0, 20); if (!n) throw new Error('Escreva o nome.'); return n; };
  function lerDatas(d) {
    if (!d.inicio || !d.viagem) throw new Error('Preencha as duas datas.');
    if (d.viagem <= d.inicio) throw new Error('A viagem precisa ser depois do início.');
    if (R.diasEntre(d.inicio, d.viagem) > 800) throw new Error('Confira o ano das datas.');
    return { inicio: d.inicio, viagem: d.viagem };
  }
  const minhaPessoa = (campos) => gravar('pessoas', { ...banco.estado.pessoas[banco.eu], id: banco.eu, ...campos });
  const fecharE = (fazer, marcou) => { fazer(); fecharFolha(); concluir(marcou); };

  const ENVIOS = {
    peso: (d) => { const kg = lerPeso(d.kg); fecharE(() => gravarPeso(kg)); },
    altura: (d) => { const altura = lerAltura(d.altura); fecharE(() => minhaPessoa({ altura })); },
    nome: (d) => { const nome = lerNome(d.nome); fecharE(() => minhaPessoa({ nome })); },
    objetivo: (d) => { if (!d.objetivo) throw new Error('Marque pelo menos um objetivo.'); fecharE(() => minhaPessoa({ objetivo: d.objetivo })); },
    datas: (d) => { const datas = lerDatas(d); fecharE(() => gravar('config', { ...banco.estado.config.jogo, ...datas })); },
    agua: (d) => {
      const ml = inteiroDe(d.ml);
      if (ml === null || ml < 1 || ml > LIMITE_AGUA) throw new Error('Escreva quanto bebeu em ml, como 350.');
      const dia = diaEditavel(form.dia);
      if (!dia) return;
      fecharFolha();
      mudarAgua(dia, R.resumoDia(banco.estado, banco.eu, dia).ml + ml, `${ml} ml marcados.`);
    },
    'agua-total': (d) => {
      const ml = inteiroDe(d.ml);
      if (ml === null || ml > LIMITE_AGUA) throw new Error('Escreva o total em ml, como 1500, até 10000.');
      const dia = diaEditavel(form.dia);
      if (!dia) return;
      fecharFolha();
      mudarAgua(dia, ml, 'Total de água corrigido.');
    },
    sono: (d) => {
      const minutos = Number(d.total);
      if (!minutos) throw new Error('Escolha quantas horas dormiu.');
      if (!d.nota) throw new Error('Dê uma nota de 1 a 5 para a noite.');
      const dia = diaEditavel(form.dia);
      if (dia) fecharE(() => gravar('sono', { id: `${banco.eu}|${dia}`, pessoa: banco.eu, dia, minutos, nota: Number(d.nota) }), true);
    },
    treino: async (d) => {
      const f = form;
      const atividade = d.atividade === 'outra' ? String(d.qual || '').trim() : d.atividade;
      if (!atividade) throw new Error('Escolha a atividade.');
      const minutos = inteiroDe(d.minutos);
      if (minutos === null || minutos < 1 || minutos > 600) throw new Error('Escreva a duração em minutos, como 45.');
      const campos = { atividade, minutos, legenda: String(d.legenda || '').trim().slice(0, 140) };
      const dia = diaEditavel(f.dia);
      if (!dia || f.salvando) return;
      f.salvando = true;
      if (f.registro) {
        fecharE(() => gravar('treinos', { ...f.registro, ...campos }));
        return;
      }
      let foto;
      try {
        foto = await guardarFoto('treino', f.foto);
      } catch (e) {
        f.salvando = false;
        throw new Error(textoDoErroDeFoto(e));
      }
      const primeiro = !R.resumoDia(banco.estado, banco.eu, dia).treinou;
      fecharE(() => gravar('treinos', { id: `${banco.eu}|${dia}|${foto.slice(-10)}`, pessoa: banco.eu, dia, criadoEm: Date.now(), foto, ...campos }), true);
      if (f.prefeito) { treino.fotoPostada(); irPara('hoje'); }
      avisar(primeiro ? 'Treino postado, 3 pontos.' : 'Treino postado. O dia já valia os 3 pontos.');
    },
    antes: (d, origem) => {
      if (!d.objetivo) throw new Error('Marque o que você quer até a viagem.');
      const dados = { objetivo: d.objetivo, observacao: lerObservacao(d.observacao), altura: lerAltura(d.altura), kg: lerPeso(d.kg) };
      if (!d.aceite) throw new Error('Marque a caixa para continuar.');
      Object.assign(form, dados, { origem });
      escolherFoto(origem, mostrarPreviaCorpo);
    },
    depois: (d, origem) => { form.origem = origem; escolherFoto(origem, mostrarPreviaCorpo); },
    angulo: (d, origem) => { form.aceiteGoogle = !!d.aceiteGoogle; ENVIOS.depois(d, origem); },
    'outra-meta': (d) => {
      if (!d.objetivo) throw new Error('Marque pelo menos um objetivo.');
      const { antes } = minhaSituacao();
      fecharE(() => { minhaPessoa({ objetivo: d.objetivo }); pedirMeta(antes.foto, lerObservacao(d.observacao)); });
      avisar('Pedido na fila. Abra o gerador no PC.');
    },
    novo: (d) => {
      const datas = lerDatas(d);
      const nomes = { p1: lerNome(d.nome), p2: lerNome(d.outra) };
      gravar('config', { id: 'jogo', ...datas });
      ['p1', 'p2'].forEach((p) => gravar('pessoas', { id: p, nome: nomes[p] }));
      entrarNoJogo('p1');
    },
    conectar: async (d) => {
      const c = d.codigo && d.codigo.trim() ? Sincronia.lerCodigo(d.codigo) : { url: String(d.url || '').trim(), chave: String(d.chave || '').trim() };
      if (!c) throw new Error('Esse código não está completo. Copie de novo, inteiro.');
      if (!Sincronia.urlValida(c.url, local)) throw new Error('O endereço precisa ser o do script e terminar em /exec.');
      if (!c.chave) throw new Error('Falta a chave de acesso.');
      await conectar(c);
    },
  };

  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const envio = ENVIOS[f.dataset.form];
    if (!envio) return;
    erroNoForm('');
    const botao = e.submitter;
    try {
      const campos = new FormData(f);
      const dados = Object.fromEntries(campos);
      // Várias caixas com o mesmo nome: fromEntries guardaria só a última.
      if (campos.has('objetivo')) dados.objetivo = campos.getAll('objetivo').join('+');
      const r = envio(dados, botao && botao.value);
      if (r && r.then) {
        if (botao) botao.disabled = true;
        await r;
      }
    } catch (erro) {
      erroNoForm(erro.message);
    } finally {
      if (botao) botao.disabled = false;
    }
  });

  /* ---------- entrada e conexão ---------- */
  function entrarNoJogo(pessoa) {
    banco.eu = pessoa;
    ui.passo = 'inicio';
    ui.vista = 'hoje';
    ui.dia = null;
    fecharFolha();
    concluir();
    scrollTo(0, 0);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (!R.pesoEm(banco.estado, pessoa, hoje())) abrirForm('peso');
  }

  async function conectar({ url, chave }) {
    let r;
    try {
      r = await Sincronia.chamar({ url, chave, corpo: { desde: 0, mudancas: [] }, buscar: (u, o) => fetch(u, o) });
    } catch (e) {
      // Endereço errado ou implantação restrita chegam aqui como falta de rede: o Google responde sem liberar a leitura.
      const primeira = { chave: 'A planilha recusou a chave. Confira se ela foi copiada inteira.', rede: 'Não consegui falar com a planilha. Confira a internet, o endereço e se a implantação está com Quem pode acessar: Qualquer pessoa.' };
      throw new Error(primeira[e.message] || mensagemSinc(e));
    }
    const nova = { url, chave, desde: r.seq, ultima: Date.now() };
    const daPlanilha = R.estadoNovo();
    Sincronia.aplicarRemotos(daPlanilha, r.registros);
    const jogoLa = R.config(daPlanilha);
    const eu = banco.eu;
    if (!jogoLa) {
      ligar(nova, banco.estado, r.registros, eu, eu);
      if (temJogo()) { fecharFolha(); concluir(); avisar('Planilha conectada. Agora mande o código para a outra pessoa.'); return; }
      ui.passo = 'novo';
      desenhar();
      avisar('Planilha conectada e vazia. Crie a competição.');
      return;
    }
    if (eu && temJogo() && Telas.nomeDe(daPlanilha, eu) === Telas.nomeDe(banco.estado, eu)) {
      ligar(nova, banco.estado, r.registros, eu, eu);
      fecharFolha();
      concluir();
      avisar('Planilha conectada.');
      return;
    }
    conexaoEmEspera = { nova, registros: r.registros };
    if (eu) {
      abrirFolha(Telas.folha('Quem é você na planilha?', `<p>O que você já marcou aqui vai junto.</p>${['p1', 'p2'].map((p) => `<button type="button" class="btn suave grande" data-acao="sou" data-pessoa="${p}">${Desenhos.vela(p, 26)}${Desenhos.esc(Telas.nomeDe(daPlanilha, p))}</button>`).join('')}`));
      return;
    }
    banco.estado = daPlanilha;
    ui.passo = 'quem';
    desenhar();
    scrollTo(0, 0);
  }

  function ligar(nova, estado, registros, eu, souEu) {
    const junto = Sincronia.juntarAoConectar({ estado, eu, registros, souEu });
    banco.estado = junto.estado;
    banco.pendentes = junto.pendentes;
    banco.sinc = nova;
    Fotos.usar(nova);
    salvar();
  }

  function escolherPessoa(pessoa) {
    if (conexaoEmEspera) {
      const { nova, registros } = conexaoEmEspera;
      conexaoEmEspera = null;
      ligar(nova, banco.eu ? banco.estado : R.estadoNovo(), registros, banco.eu, pessoa);
    }
    entrarNoJogo(pessoa);
  }

  /* ---------- sincronização ---------- */
  const sinc = { situacao: 'desligado', mensagem: '', emCurso: false, repetir: false, relogio: null, problema: '' };
  /* Erro e falta de internet aparecem em Hoje e no Placar: quando um começa ou termina, a tela é refeita. */
  function mostrarSinc() {
    const problema = ['erro', 'offline'].includes(sinc.situacao) ? sinc.situacao : '';
    const mudou = problema !== sinc.problema;
    sinc.problema = problema;
    if (mudou || ui.vista === 'ajustes') desenharSePossivel();
  }

  const MENSAGENS = {
    chave: 'A planilha recusou a chave. Desconecte e conecte com o código atual.',
    rede: 'Sem resposta da planilha. Confira a internet.',
    http: 'O endereço da planilha não respondeu. Confira se a implantação está como Qualquer pessoa.',
    resposta: 'O endereço respondeu, mas não é o script do app. Confira a implantação.',
  };
  const mensagemSinc = (e) => MENSAGENS[e.message] || 'A planilha não conseguiu gravar agora. O app tenta de novo sozinho.';

  function agendarSinc(ms = 1200) {
    if (!banco.sinc) return;
    clearTimeout(sinc.relogio);
    sinc.relogio = setTimeout(sincronizar, ms);
  }

  async function sincronizar() {
    const conexao = banco.sinc;
    if (!conexao) return;
    if (sinc.emCurso) { sinc.repetir = true; return; }
    if (navigator.onLine === false) { sinc.situacao = 'offline'; mostrarSinc(); return; }
    sinc.emCurso = true;
    sinc.situacao = 'enviando';
    let mudou = false;
    try {
      let mudancas;
      do {
        mudancas = Sincronia.montarMudancas(banco.estado, banco.pendentes);
        const r = await Sincronia.chamar({ url: conexao.url, chave: conexao.chave, corpo: { desde: conexao.desde || 0, mudancas }, buscar: (u, o) => fetch(u, o) });
        if (banco.sinc !== conexao) return; // desconectou ou trocou de planilha enquanto esperava
        Sincronia.limparEnviados(banco.pendentes, mudancas, banco.estado);
        if (Sincronia.aplicarRemotos(banco.estado, r.registros)) mudou = true;
        conexao.desde = r.seq;
      } while (mudancas.length && Object.keys(banco.pendentes).length);
      conexao.ultima = Date.now();
      salvar();
      if (mudou) desenharSePossivel();
      await Fotos.trocar();
      sinc.situacao = 'ok';
      festejarSemana();
    } catch (e) {
      sinc.situacao = navigator.onLine === false ? 'offline' : 'erro';
      sinc.mensagem = mensagemSinc(e);
    } finally {
      sinc.emCurso = false;
      mostrarSinc();
      Fotos.marcar($('#app'));
      if (sinc.repetir) { sinc.repetir = false; agendarSinc(300); }
    }
  }

  /* ---------- vida do app ---------- */
  function conferirDia() {
    if (diaDesenhado === hoje()) return;
    if (ui.dia && !R.podeEditar(banco.estado, ui.dia, hoje())) ui.dia = null;
    desenharSePossivel();
    if (!banco.sinc) festejarSemana();
  }
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    conferirDia();
    if (Date.now() - ((banco.sinc && banco.sinc.ultima) || 0) > 45000) agendarSinc(0);
  }, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { conferirDia(); treino.aoVoltar(); agendarSinc(0); } });
  addEventListener('online', () => agendarSinc(0));
  addEventListener('popstate', () => {
    // Com a folha aberta, Voltar fecha a folha e fica na mesma tela.
    if (folha.open) {
      history.pushState(null, '', '#' + ui.vista);
      if (!temFoto()) fecharFolha();
      return;
    }
    if (temJogo()) irPara(vistaDoEndereco(), false);
  });
  // Outra aba do app gravou: segue com o que ela deixou, para uma não apagar o trabalho da outra.
  addEventListener('storage', (e) => { if (e.key === CHAVE) { banco = carregar(); Fotos.usar(banco.sinc); desenharSePossivel(); } });
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; });

  const vistaDoEndereco = () => { const v = location.hash.slice(1); return ['hoje', 'feed', 'placar', 'corpo', 'ajustes', 'treino'].includes(v) ? v : 'hoje'; };

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.search.includes('sw=1'))) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { /* sem isso, só não abre sem internet */ });
  }

  Fotos.usar(banco.sinc);
  if (temJogo()) { ui.vista = vistaDoEndereco(); ui.mes = mesInicial(); }
  desenhar();
  Fotos.naFila().then((ids) => { if (ids.length) { fila = new Set(ids); desenharSePossivel(); } }).catch(() => {});
  agendarSinc(0);
  if (!banco.sinc) festejarSemana();
})();
