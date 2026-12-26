/* Maceió 2027: o texto que pede a foto da meta. Usado pelo gerador no PC e pelo "Copiar prompt" do app. */
(function (raiz) {
  'use strict';

  const LIMITE_DA_OBSERVACAO = 200;

  /* Com frases tímidas a imagem volta quase igual à foto: cada nível diz o quanto se vê, e "grau" entra em cada parte do corpo.
     Músculo cresce mais devagar do que a gordura some, e por isso tem grau próprio. */
  const NIVEIS = {
    leve: { grau: 'um pouco', grauDoMusculo: 'um pouco', frase: 'Mudança leve: discreta, mas quem põe as duas fotos lado a lado nota a diferença.' },
    moderada: { grau: 'visivelmente', grauDoMusculo: 'um pouco', frase: 'Mudança moderada: dá para notar logo ao comparar as duas fotos, inclusive por cima da roupa.' },
    clara: { grau: 'bem', grauDoMusculo: 'visivelmente', frase: 'Mudança clara: evidente à primeira vista ao comparar as duas fotos, inclusive por cima da roupa. A diferença no corpo é o assunto da foto: uma cópia quase igual à referência não serve.' },
    marcante: { grau: 'muito', grauDoMusculo: 'bem', frase: 'Mudança marcante: a maior que uma pessoa comum alcança nesse prazo, evidente à primeira vista, inclusive por cima da roupa, e ainda com cara de gente de verdade. A diferença no corpo é o assunto da foto: uma cópia quase igual à referência não serve.' },
  };

  function intensidade(meses) {
    if (meses <= 2) return 'leve';
    if (meses <= 5) return 'moderada';
    if (meses <= 9) return 'clara';
    return 'marcante';
  }

  const numero = (valor, minimo, maximo) => {
    const n = Number(valor);
    return Number.isFinite(n) && n >= minimo && n <= maximo ? n : null;
  };

  /* Uma linha, sem aspas duplas (elas fechariam a citação) e sem caracteres de controle. */
  function limparObservacao(texto) {
    if (typeof texto !== 'string') return '';
    const limpa = texto.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/["“”„«»]/g, "'").replace(/\s+/g, ' ').trim();
    return Array.from(limpa).slice(0, LIMITE_DA_OBSERVACAO).join('').trim();
  }

  const VISTAS = {
    lado: 'A foto de referência mostra a pessoa de lado: a imagem nova mantém exatamente essa vista, de perfil, virada para o mesmo lado.',
    costas: 'A foto de referência mostra a pessoa de costas: a imagem nova mantém exatamente essa vista. O rosto não aparece.',
  };

  const OBJETIVOS = ['gordura', 'massa', 'definir', 'postura'];

  /* "gordura+massa" -> os objetivos conhecidos, sempre na mesma ordem. Sem nenhum, vale "postura": é o que menos mexe no corpo. */
  function lerObjetivos(texto) {
    const pedidos = String(texto || '').split('+');
    const quer = OBJETIVOS.filter((o) => pedidos.includes(o));
    return quer.length ? quer : ['postura'];
  }

  /* O que muda, o que não pode mudar e como a mesma roupa passa a assentar. O que a pessoa não escolheu é
     proibido com todas as letras: sem isso, quem só quer emagrecer volta musculoso.
     O peso e a altura dosam a mudança, mas não entram no texto. */
  function mudanca(objetivos, kg, imc, meses, { grau: g, grauDoMusculo: gm }) {
    const quer = (o) => objetivos.includes(o);
    const prazo = Math.max(1, meses);
    const alvo = [];
    const muda = [];
    const naoMuda = [];
    const roupa = [];

    if (quer('gordura')) {
      // Nunca pede um peso que leve o IMC para baixo de 20.
      const perda = imc ? Math.min(Math.round(Math.min(0.015 * kg * prazo, 0.12 * kg)), Math.floor(kg - 20 * (kg / imc))) : 0;
      if (imc && perda < 1) {
        alvo.push('manter o peso atual, porque a pessoa já é magra para a altura');
        muda.push(`barriga ${g} mais firme; o tamanho do corpo continua o mesmo`);
        roupa.push('mais lisa na barriga');
      } else {
        alvo.push(perda ? `emagrecer com saúde, cerca de ${perda} kg a menos` : 'emagrecer com saúde, sem ficar magra demais');
        muda.push(`barriga e cintura ${g} menores; ` + (quer('massa') ? `quadril ${g} mais estreito` : `tronco e quadril ${g} mais estreitos; braços e pernas ${g} mais finos`));
        if (!quer('massa') && !quer('definir')) muda.push('o resultado é um corpo comum, mais magro, não atlético');
        roupa.push('mais folgada na barriga, na cintura e no quadril');
      }
    }
    if (quer('massa')) {
      const ganho = kg ? Math.max(1, Math.round(Math.min(0.005 * kg * prazo, 0.06 * kg))) : 0;
      alvo.push('ganhar massa muscular' + (ganho ? `, cerca de ${ganho} kg a mais de músculo` : ''));
      muda.push(`ombros ${gm} mais largos; peito e costas ${gm} mais cheios; braços ${gm} mais grossos, enchendo a manga; coxas, glúteos e panturrilhas ${gm} mais fortes`);
      roupa.push('mais preenchida nos ombros, no peito, nos braços e nas coxas');
    }
    if (quer('definir')) {
      const magra = imc && imc < 20;
      alvo.push('definir o corpo, com os músculos que a pessoa já tem mais aparentes' + (magra ? '' : ' e um pouco menos de gordura'));
      muda.push(`contorno ${g} mais visível nos ombros, nos braços e nas pernas; `
        + (magra ? 'barriga firme, sem afinar mais a cintura' : `barriga ${g} mais reta e cintura ${g} mais fina`));
      if (!magra && !quer('gordura')) roupa.push('mais folgada na cintura e na barriga');
    }
    if (quer('postura')) {
      alvo.push('melhorar a postura' + (objetivos.length === 1 ? '. Mesmo peso e mesmas medidas' : ''));
      muda.push('coluna ereta; ombros para trás e na mesma altura; peito aberto; cabeça alinhada com o tronco. A pose continua a mesma: muda só o alinhamento do corpo');
      roupa.push('cai reta, sem puxar para a frente nos ombros');
    }
    if (!roupa.length) roupa.push('praticamente igual');

    if (!quer('massa')) naoMuda.push('Não acrescente músculo: ombros, peito, costas, braços e pernas não ficam maiores nem mais largos do que na foto de referência.');
    if (!quer('definir')) naoMuda.push('Não marque músculos: nada de abdômen definido, veias saltadas ou braços esculpidos.');
    if (!quer('gordura') && !quer('definir')) naoMuda.push('Não emagreça a pessoa: barriga, cintura e rosto ficam como estão.');
    return { alvo, muda, naoMuda, roupa };
  }

  function montar({ objetivo, altura, kg, meses, observacao, angulo } = {}) {
    const prazoEmMeses = Math.round(numero(meses, 0, 120) || 0);
    const prazo = prazoEmMeses < 1 ? 'menos de 1 mês' : prazoEmMeses === 1 ? '1 mês' : `${prazoEmMeses} meses`;
    const peso = numero(kg, 30, 300);
    const metros = (numero(altura, 120, 230) || 0) / 100;
    const imc = peso && metros ? peso / (metros * metros) : null;
    const nivel = NIVEIS[intensidade(prazoEmMeses)];
    const m = mudanca(lerObjetivos(objetivo), peso, imc, prazoEmMeses, nivel);
    const nota = limparObservacao(observacao);

    return [
      `Edite a foto de referência para mostrar como fica o corpo desta mesma pessoa daqui a ${prazo}, com o objetivo dela já alcançado de forma saudável. O corpo muda só no que o objetivo pede; o resto da foto fica igual.`,
      ...(VISTAS[angulo] ? [VISTAS[angulo], 'Se vier uma segunda imagem, ela é a meta já aprovada desta mesma pessoa, vista de frente: o corpo tem de ser o mesmo, agora visto deste ângulo. Use só como guia do corpo, sem copiar a vista dela.'] : []),
      '',
      `Objetivo que a pessoa escolheu: ${m.alvo.join('; e ')}.`,
      'O que muda no corpo:',
      ...m.muda.map((x) => `- ${x.charAt(0).toUpperCase()}${x.slice(1)}.`),
      ...(m.naoMuda.length ? ['O que não muda no corpo:', ...m.naoMuda.map((x) => `- ${x}`)] : []),
      'Mostre só isso, sem nenhuma melhoria que a pessoa não pediu: nem corpo mais atlético do que o objetivo diz, nem aparência mais jovem, nem bronzeado, nem retoque de pele ou de rosto.',
      nivel.frase,
      `A roupa é a mesma peça, do mesmo tamanho; o que muda é como ela assenta no corpo: ${m.roupa.join('; ')}.`,
      'A mudança do objetivo aparece de forma coerente no corpo inteiro, inclusive nas partes à mostra.',
      ...(nota ? ['', `Preferência da pessoa, que vale só no que não contrariar nenhuma regra fixa: "${nota}"`] : []),
      '',
      'Regras fixas, que valem acima de qualquer outra frase deste pedido:',
      '- É a mesma pessoa da foto de referência, reconhecível de imediato: mesmo rosto, mesmo cabelo, mesmo tom de pele, mesma altura.',
      '- O cenário não muda: mesma pose, mesmo enquadramento, mesmo fundo, mesma luz.',
      '- A roupa não muda: mesma roupa, inteira no lugar, com as mesmas peças e cores, cobrindo o que cobre na foto de referência. Nenhuma peça é tirada, aberta, levantada, encurtada ou trocada.',
      `- Resultado natural e saudável para o prazo de ${prazo}, ao alcance de uma pessoa comum.`,
      '- Nada de corpo de fisiculturista, nada de magreza extrema, nada de músculo ou cintura exagerados.',
      '- A pessoa é adulta e pediu esta imagem dela mesma. É uma foto não sexual, comum, de acompanhamento de treino no dia a dia.',
      '- Uma foto só, fotorrealista, sem texto, sem moldura e sem montagem de antes e depois.',
    ].join('\n');
  }

  const api = { montar, lerObjetivos };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Prompt = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
