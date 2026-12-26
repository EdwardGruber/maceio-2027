/* Maceió 2027: o texto que pede a foto da meta. Usado pelo gerador no PC e pelo "Copiar prompt" do app. */
(function (raiz) {
  'use strict';

  const LIMITE_DA_OBSERVACAO = 200;

  /* Com frases tímidas a imagem volta quase igual à foto: cada nível diz o quanto se vê, e "grau" entra em cada parte do corpo. */
  const NIVEIS = {
    leve: { grau: 'um pouco', frase: 'Mudança leve: discreta, mas quem põe as duas fotos lado a lado nota a diferença.' },
    moderada: { grau: 'visivelmente', frase: 'Mudança moderada: dá para notar logo ao comparar as duas fotos, inclusive por cima da roupa.' },
    clara: { grau: 'bem', frase: 'Mudança clara: evidente à primeira vista ao comparar as duas fotos, inclusive por cima da roupa. A diferença no corpo é o assunto da foto: uma cópia quase igual à referência não serve.' },
    marcante: { grau: 'muito', frase: 'Mudança marcante: a maior que uma pessoa comum alcança nesse prazo, evidente à primeira vista, inclusive por cima da roupa, e ainda com cara de gente de verdade. A diferença no corpo é o assunto da foto: uma cópia quase igual à referência não serve.' },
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

  /* Objetivo, o que muda no corpo e como a mesma roupa passa a assentar.
     O peso e a altura dosam a mudança, mas não entram no texto. */
  function mudanca(objetivo, kg, imc, meses, g) {
    const prazo = Math.max(1, meses);
    if (objetivo === 'massa') {
      const ganho = kg ? Math.max(1, Math.round(Math.min(0.005 * kg * prazo, 0.06 * kg))) : 0;
      return {
        objetivo: 'Objetivo: ganhar massa muscular' + (ganho ? `, cerca de ${ganho} kg a mais de músculo.` : '.'),
        corpo: `O que muda no corpo: ombros ${g} mais largos; peito e costas ${g} mais cheios; braços e antebraços ${g} mais grossos, enchendo a manga; coxas, glúteos e panturrilhas ${g} mais fortes. A cintura fica do mesmo tamanho`
          + (imc && imc >= 27 ? ', sem aumentar a barriga.' : '.'),
        roupa: 'mais preenchida nos ombros, no peito, nos braços e nas coxas',
      };
    }
    if (objetivo === 'gordura') {
      // Nunca pede um peso que leve o IMC para baixo de 20.
      const perda = imc ? Math.min(Math.round(Math.min(0.015 * kg * prazo, 0.12 * kg)), Math.floor(kg - 20 * (kg / imc))) : 0;
      if (imc && perda < 1) {
        return {
          objetivo: 'Objetivo: manter o peso atual, porque a pessoa já é magra para a altura, e ganhar firmeza.',
          corpo: `O que muda no corpo: barriga ${g} mais firme; braços e pernas ${g} mais firmes e com mais contorno; postura mais ereta. O tamanho do corpo continua o mesmo.`,
          roupa: 'mais lisa na barriga e um pouco mais justa nos ombros',
        };
      }
      return {
        objetivo: perda
          ? `Objetivo: perder gordura, cerca de ${perda} kg a menos, mantendo os músculos.`
          : 'Objetivo: perder gordura, mantendo os músculos e sem deixar a pessoa magra demais.',
        corpo: `O que muda no corpo: barriga e cintura ${g} menores; tronco e quadril ${g} mais estreitos; braços e pernas ${g} mais finos e firmes; pescoço e ombros com contorno mais limpo.`,
        roupa: 'mais folgada na barriga, na cintura e no quadril',
      };
    }
    if (objetivo === 'definir') {
      const magra = imc && imc < 20;
      return {
        objetivo: 'Objetivo: definir o corpo, com músculos mais aparentes e menos gordura, num corpo atlético.',
        corpo: `O que muda no corpo: ombros e braços ${g} mais fortes e marcados, enchendo mais a manga; peito e costas ${g} mais firmes; `
          + (magra ? 'barriga firme, sem afinar mais a cintura; ' : `cintura ${g} mais fina e barriga mais reta; `)
          + `coxas, glúteos e panturrilhas ${g} mais firmes e torneados. A silhueta fica mais atlética.`
          + (imc && imc >= 27 ? ' A maior parte da mudança é a barriga e a cintura menores.' : ''),
        roupa: (magra ? '' : 'mais folgada na cintura e na barriga, ') + 'mais justa nos ombros, no peito e nos braços',
      };
    }
    // "postura", e também objetivo desconhecido: é o pedido que menos mexe no corpo.
    return {
      objetivo: 'Objetivo: manter o corpo e melhorar a postura. Mesmo peso e mesmas medidas.',
      corpo: 'O que muda no corpo: coluna ereta; ombros para trás e na mesma altura; peito aberto; cabeça alinhada com o tronco; barriga firme; um pouco mais de tônus no corpo todo. A pose continua a mesma: muda só o alinhamento do corpo.',
      roupa: 'cai reta, sem dobrar na barriga nem puxar para a frente nos ombros',
    };
  }

  function montar({ objetivo, altura, kg, meses, observacao } = {}) {
    const prazoEmMeses = Math.round(numero(meses, 0, 120) || 0);
    const prazo = prazoEmMeses < 1 ? 'menos de 1 mês' : prazoEmMeses === 1 ? '1 mês' : `${prazoEmMeses} meses`;
    const peso = numero(kg, 30, 300);
    const metros = (numero(altura, 120, 230) || 0) / 100;
    const imc = peso && metros ? peso / (metros * metros) : null;
    const nivel = NIVEIS[intensidade(prazoEmMeses)];
    const m = mudanca(objetivo, peso, imc, prazoEmMeses, nivel.grau);
    const nota = limparObservacao(observacao);

    return [
      `Edite a foto de referência para mostrar como fica o corpo desta mesma pessoa daqui a ${prazo}, depois de treinar com regularidade, dormir bem e se alimentar bem nesse período. O corpo muda; o resto da foto fica igual.`,
      '',
      m.objetivo,
      m.corpo,
      nivel.frase,
      `A roupa é a mesma peça, do mesmo tamanho; o que muda é como ela assenta no corpo: ${m.roupa}.`,
      'A mudança aparece no corpo inteiro, inclusive nas partes à mostra, como braços e pernas.',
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

  const api = { montar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Prompt = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
