/* Maceió 2027: controla o plano de treino: sessão guiada, descanso, cargas, corrida e a animação do boneco.
   A sessão em andamento e os checks da semana ficam só neste aparelho (banco.sessao e banco.marcas); ao terminar, vira um registro em `sessoes`. */
(function (raiz) {
  'use strict';
  const R = Regras;
  const P = Treinos;
  const T = TelasTreino;
  const $ = (s, el = document) => el.querySelector(s);

  raiz.TreinoApp = {
    /* `h`: o que o app.js empresta (banco, ui, gravar, concluir, salvar, desenhar, avisar, confirmar, abrirFolha, fecharFolha, hoje). */
    criar(h) {
      const estado = () => h.banco().estado;
      const eu = () => h.banco().eu;
      const plano = () => P.planoDe(estado(), eu());
      const sessao = () => h.banco().sessao || null;
      let fimDoTreino = null;
      let lento = false;
      let pausado = false;
      const soltarPausa = () => { pausado = false; document.querySelectorAll('.pausa').forEach((b) => { b.setAttribute('aria-pressed', 'false'); b.textContent = 'Pausar'; }); };

      /* ---------- som, voz e tela ligada ---------- */
      let audio = null;
      let tranca = null;
      const acordarSom = () => {
        // Só um toque da pessoa libera o som no celular.
        try { audio = audio || new (raiz.AudioContext || raiz.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) { audio = null; }
      };
      function apitar(vezes, tom) {
        if (!audio) return;
        for (let i = 0; i < vezes; i += 1) {
          const o = audio.createOscillator();
          const g = audio.createGain();
          const t = audio.currentTime + i * 0.28;
          o.frequency.value = tom;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
          o.connect(g).connect(audio.destination);
          o.start(t);
          o.stop(t + 0.24);
        }
        if (navigator.vibrate) navigator.vibrate(Array.from({ length: vezes * 2 - 1 }, () => 180));
      }
      function falar(texto) {
        try {
          const f = new SpeechSynthesisUtterance(texto);
          f.lang = 'pt-BR';
          speechSynthesis.cancel();
          speechSynthesis.speak(f);
        } catch (e) { /* sem voz, fica o apito */ }
      }
      async function manterTela(ligada) {
        try {
          if (ligada && !tranca && navigator.wakeLock) {
            tranca = await navigator.wakeLock.request('screen');
            tranca.addEventListener('release', () => { tranca = null; });
          } else if (!ligada && tranca) await tranca.release();
        } catch (e) { tranca = null; }
      }

      /* ---------- boneco ---------- */
      const parado = matchMedia('(prefers-reduced-motion: reduce)');
      const tempos = new WeakMap(); // cada desenho começa do próprio zero
      let ultimo = 0;
      let girando = false;
      function quadro(agora) {
        const bonecos = document.querySelectorAll('svg[data-ex]');
        if (!bonecos.length) { girando = false; return; }
        const passou = Math.min(0.1, (agora - ultimo) / 1000);
        ultimo = agora;
        bonecos.forEach((svg) => {
          const e = Boneco.EXERCICIOS[svg.dataset.ex];
          if (!e) return;
          const t = (tempos.get(svg) || 0) + (pausado ? 0 : passou * (lento ? 0.35 : 1));
          tempos.set(svg, t);
          const m = Boneco.momento(e, t);
          if (!parado.matches) svg.innerHTML = Boneco.desenhar(e, m.p, m.v, svg.dataset.quem);
          const rotulo = svg.parentElement.querySelector('.fase-mov');
          const fase = parado.matches ? '' : (e.fases || {})[m.fase] || '';
          if (rotulo && rotulo.textContent !== fase) { rotulo.textContent = fase; rotulo.hidden = !fase; }
        });
        requestAnimationFrame(quadro);
      }
      function animar() {
        // Quem pediu menos movimento vê a posição final parada, que é a que mais ensina.
        if (parado.matches) document.querySelectorAll('svg[data-ex]').forEach((svg) => { const e = Boneco.EXERCICIOS[svg.dataset.ex]; if (e) svg.innerHTML = Boneco.desenhar(e, e.tempo.ciclo ? 0.25 : 1, 0, svg.dataset.quem); });
        if (girando || !$('svg[data-ex]')) return;
        girando = true;
        ultimo = performance.now();
        requestAnimationFrame(quadro);
      }

      /* ---------- relógios: tudo por hora marcada, para o celular bloqueado não atrasar a conta ---------- */
      let trechoAvisado = -1;
      let segurando = 0;
      function bater() {
        const s = sessao();
        if (!s || h.ui.vista !== 'treino') return;
        const agora = Date.now();
        if (s.descansoAte) {
          const resta = Math.ceil((s.descansoAte - agora) / 1000);
          if (resta <= 0) {
            s.descansoAte = 0;
            h.salvar();
            apitar(2, 880);
            h.desenhar();
          } else if ($('#relogio')) $('#relogio').textContent = T.relogio(resta);
        }
        if (segurando) {
          const resta = Math.ceil((segurando - agora) / 1000);
          const b = $('#segurar');
          if (resta <= 0) { segurando = 0; apitar(2, 880); if (b) b.textContent = 'De novo'; } else if (b) b.textContent = `${resta} s`;
        }
        if (s.rodando) {
          const p = plano();
          const trechos = P.corridaDe(p, s.semana, p.dias[s.indice].corrida);
          const onde = P.ondeEstou(trechos, s.somado + (agora - s.desde) / 1000);
          if (onde.acabou) { apitar(3, 660); falar('Treino completo'); terminarCorrida(); return; }
          if (onde.i !== trechoAvisado) {
            const primeiro = trechoAvisado === -1;
            trechoAvisado = onde.i;
            const correr = trechos[onde.i].tipo === 'correr';
            if (!primeiro || correr) apitar(correr ? 2 : 1, correr ? 990 : 520);
            falar(correr ? 'Corra leve' : trechos[onde.i].aquece ? 'Caminhada' : 'Ande');
            h.desenhar();
          } else if ($('#relogio')) $('#relogio').textContent = T.relogio(onde.resta);
        }
      }
      setInterval(bater, 500);

      /* ---------- fim ---------- */
      function guardar(s, campos) {
        const p = plano();
        const minutos = Math.max(1, Math.min(300, campos.minutos));
        h.gravar('sessoes', {
          id: `${eu()}|${s.dia}|${s.indice}`, pessoa: eu(), dia: s.dia, semana: s.semana, indice: s.indice, nome: p.dias[s.indice].nome,
          cargas: campos.cargas || {}, series: campos.series || 0, minutos, criadoEm: Date.now(),
        });
        fimDoTreino = { dia: h.hoje(), nome: p.dias[s.indice].nome, atividade: p.dias[s.indice].corrida ? 'Corrida' : p.atividade, minutos, series: campos.series || 0 };
        h.banco().sessao = null;
        const m = h.banco().marcas;
        if (m && m.dias) delete m.dias[s.indice]; // o treino já está guardado: as marcas dele não servem mais
        segurando = 0;
        trechoAvisado = -1;
        manterTela(false);
        h.concluir();
        scrollTo(0, 0);
      }
      function terminarSessao() {
        const s = sessao();
        const fila = P.passos(P.diaDoPlano(plano(), s.semana, s.indice));
        const feitos = fila.slice(0, s.passo);
        const cargas = {};
        feitos.forEach(({ item }) => {
          const e = T.exercicio(item.ex);
          const dita = e.carga ? T.cargaDita({ estado: estado(), eu: eu() }, s, item.ex) : null;
          if (dita !== null) cargas[item.ex] = dita;
        });
        guardar(s, { minutos: Math.round((Date.now() - s.inicio) / 60000), cargas, series: feitos.length });
      }
      function terminarCorrida() {
        const s = sessao();
        const passou = s.somado + (s.rodando ? (Date.now() - s.desde) / 1000 : 0);
        const trechos = P.corridaDe(plano(), s.semana, plano().dias[s.indice].corrida);
        guardar(s, { minutos: Math.round(Math.min(passou, trechos.reduce((x, t) => x + t.s, 0)) / 60) });
      }

      /* ---------- toques ---------- */
      const semanaAgora = () => T.semanaDe({ estado: estado(), eu: eu(), hoje: h.hoje() });
      let diaNaFolha = null; // a lista aberta por último na folha: é para ela que a demonstração de um exercício volta
      function mostrarDia(indice, podeComecar) {
        const p = plano();
        const semana = Math.max(1, semanaAgora());
        const marcar = podeComecar ? { feitos: P.marcasDoDia(h.banco().marcas, h.hoje(), indice).feitos, pronto: P.feitosNaSemana(estado(), eu(), h.hoje()).has(indice) } : undefined;
        const marcou = marcar && !marcar.pronto && marcar.feitos.length > 0;
        const comecar = p.dias[indice].corrida ? 'Correr com o relógio' : marcou ? 'Seguir o passo a passo do início' : 'Seguir o passo a passo';
        diaNaFolha = { indice, podeComecar, rolagem: 0 };
        h.abrirFolha(Telas.folha(p.dias[indice].nome, `${T.dentroDoDia(p, semana, indice, marcar)}${podeComecar ? `<button type="button" class="btn cheio grande" data-acao="comecar-treino" data-indice="${indice}">${comecar}</button>` : ''}`));
      }
      function mexerNaSessao(fazer) {
        const s = sessao();
        if (!s) return;
        fazer(s);
        h.salvar();
        h.desenhar();
      }

      const acoes = {
        'comecar-plano': (el) => { h.gravar('pessoas', { ...estado().pessoas[eu()], inicioTreino: el.dataset.dia }); h.concluir(); scrollTo(0, 0); },
        'mudar-inicio': () => h.confirmar('Mudar a data de início?', 'A contagem das semanas recomeça na data nova. Os treinos feitos e as cargas continuam guardados.', 'Escolher outra', () => {
          h.gravar('pessoas', { ...estado().pessoas[eu()], inicioTreino: '' });
          h.concluir();
        }),
        'ver-dia': (el) => mostrarDia(Number(el.dataset.indice), false),
        'abrir-treino': (el) => mostrarDia(Number(el.dataset.indice), true),
        /* Check de um exercício na folha do dia. O último check guarda o treino, como o fim do modo guiado. */
        marcar: (el) => {
          const indice = Number(el.dataset.indice);
          const semana = Math.max(1, semanaAgora());
          const marcasAntes = h.banco().marcas;
          h.banco().marcas = P.alternarMarca(marcasAntes, h.hoje(), indice, el.dataset.chave, Date.now());
          const a = P.andamento(plano(), semana, indice, h.banco().marcas, h.hoje());
          if (a.feitos >= a.total) {
            const inicio = P.marcasDoDia(h.banco().marcas, h.hoje(), indice).inicio;
            const dia = P.diaDoPlano(plano(), semana, indice);
            const hoje = h.hoje();
            fimDoTreino = null;
            h.fecharFolha();
            guardar({ indice, dia: hoje, semana }, { minutos: P.minutosDoCheck(inicio, Date.now(), P.minutosEstimados(plano(), semana, indice)), series: dia.corrida ? 0 : P.passos(dia).length });
            // Um toque errado no último círculo não pode custar o treino: por alguns segundos dá para voltar atrás.
            h.avisar('Treino guardado.', () => {
              const guardado = R.vivo(estado(), 'sessoes', `${eu()}|${hoje}|${indice}`);
              if (guardado) h.gravar('sessoes', { ...guardado, excluido: true });
              // Só as marcas deste treino voltam: o que foi marcado em outro dia nesse meio-tempo fica como está.
              const dele = marcasAntes && marcasAntes.dias ? marcasAntes.dias[indice] : null;
              const agora = h.banco().marcas;
              if (!agora) h.banco().marcas = marcasAntes;
              else if (dele && agora.semana === marcasAntes.semana) agora.dias = { ...agora.dias, [indice]: dele };
              fimDoTreino = null;
              h.concluir();
            });
            return;
          }
          h.salvar();
          const folha = $('#folha');
          const rolagem = folha.scrollTop;
          mostrarDia(indice, true);
          folha.scrollTop = rolagem;
          const botao = $(`[data-acao="marcar"][data-chave="${el.dataset.chave}"]`, folha);
          if (botao) botao.focus({ preventScroll: true });
          h.ui.redesenhar = true; // a lista da semana se atualiza quando a folha fechar
        },
        'comecar-treino': (el) => {
          soltarPausa();
          acordarSom();
          const indice = Number(el.dataset.indice);
          const corrida = !!plano().dias[indice].corrida;
          fimDoTreino = null;
          trechoAvisado = -1;
          h.banco().sessao = { indice, dia: h.hoje(), semana: semanaAgora() || 1, passo: 0, descansoAte: 0, inicio: Date.now(), cargas: {}, ...(corrida ? { somado: 0, rodando: false, desde: 0 } : {}) };
          h.salvar();
          h.fecharFolha();
          manterTela(true);
          h.desenhar();
          scrollTo(0, 0);
        },
        fiz: () => {
          soltarPausa();
          acordarSom();
          manterTela(true);
          segurando = 0;
          const s = sessao();
          const fila = P.passos(P.diaDoPlano(plano(), s.semana, s.indice));
          const feito = fila[s.passo];
          s.passo += 1;
          s.descansoAte = feito && feito.descanso ? Date.now() + feito.descanso * 1000 : 0;
          if (s.passo >= fila.length) { terminarSessao(); return; }
          h.salvar();
          h.desenhar();
        },
        'pular-descanso': () => mexerNaSessao((s) => { s.descansoAte = 0; }),
        'voltar-passo': () => mexerNaSessao((s) => { s.passo = Math.max(0, s.passo - 1); s.descansoAte = 0; }),
        segurar: (el) => { acordarSom(); segurando = segurando ? 0 : Date.now() + Number(el.dataset.s) * 1000; el.textContent = segurando ? `${el.dataset.s} s` : 'Contar'; },
        carga: (el) => mexerNaSessao((s) => {
          const e = T.exercicio(el.dataset.ex);
          const novo = T.cargaAtual({ estado: estado(), eu: eu() }, s, e.id) + Number(el.dataset.s);
          s.cargas[e.id] = Math.max(0, Math.min(e.carga === 'elastico' ? T.ELASTICOS.length - 1 : 400, novo));
        }),
        lento: () => { lento = !lento; document.querySelectorAll('.lento').forEach((b) => b.setAttribute('aria-pressed', lento)); },
        /* Parado, dá para olhar com calma a posição do corpo naquele ponto do movimento. */
        pausar: () => { pausado = !pausado; document.querySelectorAll('.pausa').forEach((b) => { b.setAttribute('aria-pressed', pausado); b.textContent = pausado ? 'Continuar' : 'Pausar'; }); },
        'ver-exercicio': (el) => {
          const e = T.exercicio(el.dataset.ex);
          const folha = $('#folha');
          // Só volta para a lista quem veio dela: na sessão guiada a folha estava fechada.
          const origem = folha.open && diaNaFolha && el.closest('#folha') ? diaNaFolha : null;
          if (origem) origem.rolagem = folha.scrollTop;
          diaNaFolha = origem;
          soltarPausa();
          h.abrirFolha(Telas.folha(e.nome, T.verExercicio(e.id, (plano() || {}).boneco || 'ele', origem ? plano().dias[origem.indice].nome : '')));
          animar();
        },
        'voltar-dia': () => {
          if (!diaNaFolha) { h.fecharFolha(); return; }
          const { indice, podeComecar, rolagem } = diaNaFolha;
          mostrarDia(indice, podeComecar);
          $('#folha').scrollTop = rolagem;
        },
        'corrida-vai': () => { acordarSom(); manterTela(true); mexerNaSessao((s) => { s.rodando = true; s.desde = Date.now(); }); },
        'corrida-pausa': () => mexerNaSessao((s) => { s.somado += (Date.now() - s.desde) / 1000; s.rodando = false; }),
        'terminar-corrida': () => h.confirmar('Terminar a corrida agora?', 'Ela conta como feita, com o tempo que você correu até aqui.', 'Terminar', terminarCorrida),
        'largar-treino': () => {
          const s = sessao();
          const comecou = s.passo > 0 || s.somado > 0 || s.rodando;
          soltarPausa();
          if (!comecou) { h.banco().sessao = null; manterTela(false); h.salvar(); h.desenhar(); return; }
          h.abrirFolha(Telas.folha('Parar o treino?', `<p>Você pode guardar o que já fez ou descartar.</p><div class="dois"><button type="button" class="btn cheio" data-acao="guardar-treino">Guardar assim</button><button type="button" class="btn contorno" data-acao="descartar-treino">Descartar</button></div>`));
        },
        'guardar-treino': () => { h.fecharFolha(); if (sessao().somado !== undefined) terminarCorrida(); else terminarSessao(); },
        'descartar-treino': () => { h.fecharFolha(); h.banco().sessao = null; segurando = 0; trechoAvisado = -1; manterTela(false); h.salvar(); h.desenhar(); },
        'fechar-fim': () => { fimDoTreino = null; h.irPara('hoje'); },
      };

      return {
        acoes,
        contexto: (ctx) => { if (fimDoTreino && fimDoTreino.dia !== h.hoje()) fimDoTreino = null; return ({ ...ctx, sessao: sessao(), marcas: h.banco().marcas || null, fimDoTreino, lento, pausado, cartaoTreino: T.cartao({ ...ctx, sessao: sessao() }) }); },
        depoisDeDesenhar: animar,
        /* Valores já preenchidos na folha da foto, quando ela vem do fim de um treino. */
        paraAFoto: () => fimDoTreino && { atividade: fimDoTreino.atividade, minutos: fimDoTreino.minutos },
        fotoPostada: () => { fimDoTreino = null; },
        aoVoltar: () => { const s = sessao(); if (s && (s.rodando || s.passo)) manterTela(true); bater(); animar(); },
      };
    },
  };
})(globalThis);
