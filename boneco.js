/* Manequim anatômico articulado em SVG: corpo cinza, sem rosto, com os músculos desenhados. Um exercício novo é só
   um dado passado a `registrar` (poses do começo e do fim, mais o aparelho); joelhos e cotovelos saem por cálculo,
   com ossos de comprimento fixo. Músculos: `forca: { nome: true }` trabalha (vermelho), `ajuda: { nome: true }`
   acompanha (rosado), o resto fica cinza. Nomes: quadriceps, posterior, gluteo, panturrilha, tibial, peitoral,
   abdomen, obliquo, dorsal, lombar, trapezio, ombro, biceps, triceps, antebraco.
   y cresce para baixo. Ângulos em graus: 0 = em pé; positivo = inclina para onde o boneco olha.

   Chaves de pose, de lado:  quadril [x,y] | ombro [x,y] | apoio [x,y] (costas no banco; `encosto` no exercício)
                             tronco, pescoco e olhar (0 = neutro), tornozelo [x,y], pe (graus, ponta para baixo),
                             mao [frente, desce] a partir do ombro | maoEm [x,y]; tornozelo2 / mao2 = lado de longe;
                             abre = quanto o antebraço sai do plano do desenho (cotovelos abertos, mãos juntas).
                   de costas: quadril [x,y], mao [x,y] da direita (a esquerda espelha), pernas, escapula (ombro sobe),
                             antebraco = graus que o antebraço abre da vertical sob a barra; o cotovelo então
                             vai para a frente, fora do plano do desenho, e o braço parece mais curto.
   `passos: [{ em: 0.3, ... }]` são poses do meio do caminho, quando a linha reta entre começo e fim está errada.
   Movimento em ciclo (correr, alternar lados): `tempo: { ciclo: segundos }` e `pose: (p) => ({ ... })`, com p de 0 a 1
   e a pose de p = 1 igual à de p = 0; `faseEm: (p) => 'nome em fases'` troca o rótulo ao longo do ciclo. */
(function (raiz) {
  'use strict';
  const L = { tronco: 72, pescoco: 12, cabeca: 17, braco: 40, antebraco: 38, coxa: 56, canela: 54, pe: 35 };
  const COSTAS = 13; // do eixo do tronco até a pele das costas
  const rad = (g) => (g * Math.PI) / 180;
  const n = (v) => Math.round(v * 10) / 10;
  const soma = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const vezes = (a, k) => [a[0] * k, a[1] * k];
  const entre = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const rumo = (a, b) => vezes([b[0] - a[0], b[1] - a[1]], 1 / (dist(a, b) || 1));
  const ponto = (a, graus, d) => [a[0] + d * Math.sin(rad(graus)), a[1] - d * Math.cos(rad(graus))]; // 0 = para cima, 90 = para a direita
  const base = (o, ux, uy) => (q) => [o[0] + q[0] * ux[0] + q[1] * uy[0], o[1] + q[0] * ux[1] + q[1] * uy[1]];
  const limite = (v, a, b) => Math.max(a, Math.min(b, v));

  /* A junta do meio entre `a` e `b`; `lado` (1 ou -1) diz para onde ela dobra. */
  function junta(a, b, l1, l2, lado) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.max(Math.abs(l1 - l2) + 0.5, Math.min(l1 + l2 - 0.1, Math.hypot(dx, dy)));
    const ang = Math.atan2(dy, dx) + lado * Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
    return [a[0] + l1 * Math.cos(ang), a[1] + l1 * Math.sin(ang)];
  }

  /* Curva suave pelos marcos [em, valor], sem passar do ponto. Com dois marcos é uma reta. */
  function curva(m, x) {
    const u = m.length - 1;
    if (!u || x <= m[0][0]) return m[0][1];
    if (x >= m[u][0]) return m[u][1];
    const sec = (i) => (m[i + 1][1] - m[i][1]) / (m[i + 1][0] - m[i][0]);
    const tan = (i) => (i === 0 ? sec(0) : i === u ? sec(u - 1) : sec(i - 1) * sec(i) <= 0 ? 0 : (2 * sec(i - 1) * sec(i)) / (sec(i - 1) + sec(i)));
    let i = 0;
    while (x > m[i + 1][0]) i++;
    const h = m[i + 1][0] - m[i][0];
    const t = (x - m[i][0]) / h;
    return (2 * t * t * t - 3 * t * t + 1) * m[i][1] + (t * t * t - 2 * t * t + t) * h * tan(i) + (3 * t * t - 2 * t * t * t) * m[i + 1][1] + (t * t * t - t * t) * h * tan(i + 1);
  }
  /* A pose no ponto p (0 a 1): começo, passos do meio e fim. O que o fim não diz fica como estava. */
  function pose(ex, p) {
    if (ex.pose) return ex.pose(p);
    const marcos = [Object.assign({ em: 0 }, ex.inicio)].concat(ex.passos || [], Object.assign({ em: 1 }, ex.fim));
    const r = {};
    Object.keys(ex.inicio).forEach((k) => {
      const tem = marcos.filter((m) => m[k] !== undefined);
      r[k] = Array.isArray(tem[0][k]) ? tem[0][k].map((_, i) => curva(tem.map((m) => [m.em, m[k][i]]), p)) : curva(tem.map((m) => [m.em, m[k]]), p);
    });
    return r;
  }

  /* ---------- peças ---------- */
  const COR = { pele: '#E8ECEE', longe: '#AAB6BC', tinta: '#08313A', tenis: '#7C8990', tenisLonge: '#687379', forca: '#E8402F', forcaFibra: '#9E2418', ajuda: '#F2937A', ajudaFibra: '#C86F5C', musculo: '#D0D8DC', fibra: '#8D9BA3', linha: '#44555E', ferro: '#08313A', ferro2: '#3F5A60', brilho: '#D3F1EC' };
  const bola = (c, r, cor) => `<circle cx="${n(c[0])}" cy="${n(c[1])}" r="${r}" fill="${cor}"/>`;
  /* Fuso: membro que afina de `a` (raio ra) até `b` (raio rb). `reto` corta a ponta b, como barra de calção. */
  function fuso(a, ra, b, rb, cor, reto) {
    const d = dist(a, b);
    if (d <= Math.abs(ra - rb) + 0.01) return bola(ra > rb ? a : b, Math.max(ra, rb), cor);
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const f = Math.acos((ra - rb) / d);
    const em = (c, r, g) => `${n(c[0] + r * Math.cos(g))} ${n(c[1] + r * Math.sin(g))}`;
    const g = f > Math.PI / 2 ? 1 : 0;
    return `<path d="M${em(a, ra, t + f)}L${em(b, rb, t + f)}${reto ? 'L' : `A${rb} ${rb} 0 ${g} 0 `}${em(b, rb, t - f)}L${em(a, ra, t - f)}A${ra} ${ra} 0 ${1 - g} 0 ${em(a, ra, t + f)}z" fill="${cor}"/>`;
  }
  /* Desenho feito nas medidas da própria peça ("x,y" com M, L, C e z), levado ao lugar por `leva`. */
  const forma = (leva, cor, d) => `<path d="${d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => { const q = leva([+x, +y]); return `${n(q[0])} ${n(q[1])} `; })}" fill="${cor}"/>`;
  const chao = (y, l = 320) => `<path d="M0 ${y}h${l}v60H0z" fill="var(--areia,#F3E2B8)"/>`;
  const tem = (lista, nome) => (Array.isArray(lista) ? lista.includes(nome) : !!(lista && lista[nome]));
  const ativo = (ex, nome) => tem(ex.forca, nome);
  /* Tom do músculo, [recheio, fibra]: `forca` trabalha (vermelho), `ajuda` acompanha (rosado), o resto fica cinza. */
  const tom = (ex, nome) => (ativo(ex, nome) ? [COR.forca, COR.forcaFibra] : tem(ex.ajuda, nome) ? [COR.ajuda, COR.ajudaFibra] : [COR.musculo, COR.fibra]);
  const borda = (svg) => svg.replace('/>', ` stroke="${COR.pele}" stroke-width="1.3"/>`);
  /* Contorno do corpo: as mesmas peças por baixo, com traço, e depois por cima, sem. */
  const contorno = (svg) => svg.replace(/\/>/g, ` stroke="${COR.linha}" stroke-width="2.6" stroke-linejoin="round"/>`) + svg;
  const risco = (a, b, cor) => `<path d="M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}" stroke="${cor}" stroke-width="0.9" stroke-linecap="round" fill="none" opacity=".75"/>`;
  /* Ventre de músculo ao longo do membro que vai de `a` a `b`, afastado `d` do osso, com duas fibras. */
  function ventre(a, b, t0, t1, d, r0, r1, t) {
    const p0 = soma(entre(a, b, t0), d);
    const p1 = soma(entre(a, b, t1), vezes(d, 0.7));
    const u = rumo(p0, p1);
    const lado = [-u[1], u[0]];
    const fibra = (k) => risco(soma(soma(p0, vezes(u, r0 * 0.2)), vezes(lado, k * r0)), soma(soma(p1, vezes(u, -r1 * 0.2)), vezes(lado, k * r1)), t[1]);
    return borda(fuso(p0, r0, p1, r1, t[0])) + fibra(0.38) + fibra(-0.38);
  }
  /* Como `forma`, mas só o traço: as fibras e divisões dos músculos do tronco. */
  const traco = (leva, cor, d) => forma(leva, 'none', d).replace('/>', ` stroke="${cor}" stroke-width="0.9" stroke-linecap="round" opacity=".75"/>`);
  const tira = (a, b, t0, t1, d, r0, r1) => fuso(soma(entre(a, b, t0), d), r0, soma(entre(a, b, t1), vezes(d, 0.7)), r1, COR.forca);
  /* Para a frente do membro que vai de `a` a `b` (o = 1 olha para a direita). */
  const adiante = (a, b, o) => { const u = rumo(a, b); return [u[1] * o, -u[0] * o]; };

  /* ---------- de lado: ossos ---------- */
  function ossosDeLado(ex, p) {
    const c = pose(ex, p);
    const o = ex.olha || 1;
    const sobe = ponto([0, 0], c.tronco * o, 1); // do quadril para o ombro
    const desce = vezes(sobe, -1);
    const frente = [-sobe[1] * o, sobe[0] * o];
    let ombro = c.ombro;
    let quadril = c.quadril;
    // Costas apoiadas: o ponto `encosto` das costas não sai da quina do banco; o tronco gira em volta dele.
    if (c.apoio) ombro = soma(c.apoio, soma(vezes(frente, COSTAS), vezes(sobe, ex.encosto)));
    if (ombro) quadril = soma(ombro, vezes(desce, L.tronco));
    else ombro = soma(quadril, vezes(sobe, L.tronco));
    const local = base(ombro, frente, desce);
    const perna = (q, t, pe) => ({ quadril: q, tornozelo: t, joelho: junta(q, t, L.coxa, L.canela, -o), pe: pe || 0 });
    const perto = perna(quadril, c.tornozelo, c.pe);
    const longe = perna(soma(quadril, [3 * o, -1]), c.tornozelo2 || soma(c.tornozelo, [5 * o, -2]), c.pe2 === undefined ? c.pe : c.pe2);
    const m = soma(frente, adiante(quadril, perto.joelho, o));
    const k = Math.hypot(m[0], m[1]) || 1;
    /* Dobra do quadril, onde a coxa encontra a barriga: centro de algo de raio `folga` pousado ali. */
    const dobra = (folga) => soma(quadril, vezes(m, Math.min((2 * (12.5 + folga)) / k, 34) / k));
    const s = { ex, c, o, quem: ex.quem, ombro, quadril, joelho: perto.joelho, tornozelo: c.tornozelo, perto, longe, local, frente, desce, sobe, dobra, fora: vezes(m, -1 / k) };
    const pega = ex.pega ? ex.pega(s) : {};
    const curto = L.antebraco * Math.cos(rad(c.abre || 0));
    const braco = (om, mao) => ({ ombro: om, mao, cotovelo: junta(om, mao, L.braco, curto, o) });
    s.mao = pega.em || c.maoEm || local(c.mao);
    s.dedos = pega.dedos;
    s.bracoPerto = braco(ombro, s.mao);
    s.bracoLonge = braco(soma(ombro, [3 * o, 0]), c.mao2 ? local(c.mao2) : soma(s.mao, [4 * o, -1]));
    s.cotovelo = s.bracoPerto.cotovelo;
    s.centro = ponto(ombro, (c.tronco + (c.pescoco || 0)) * o, L.pescoco + L.cabeca);
    s.giro = (c.tronco + (c.pescoco || 0) + (c.olhar || 0)) * o;
    s.eixo = Math.atan2(desce[1], desce[0]);
    return s;
  }

  /* ---------- de lado: corpo ---------- */
  const TRONCO = {
    ela: 'M-4,-10C-10,-9 -13.5,-3 -13,7L-13,38C-13,45 -10.5,49 -11,57L11,57C9.5,50 9.5,42 12,34C17.5,29 18,18 12.5,8C10.5,2 8.5,-6 5,-10z',
    ele: 'M-5,-10C-11,-9 -14.5,-3 -14,7L-13.5,38C-13.5,45 -11,49 -11.5,57L11.5,57C10.5,48 11,40 13,32C15.5,24 15.5,14 13,7C11,1 9,-6 5,-10z',
  };
  /* Cabeça de manequim: sem rosto, só a testa, o queixo e a nuca, para se ver para onde olha. */
  const ROSTO = 'M-2,-17C7,-17.5 14,-12.5 15.6,-5C16.6,0 16.4,5 15,10C13.4,15.5 9,18.8 4.5,17.6L-3,15C-11,15 -17,8 -17,-1C-17,-10 -11,-17 -2,-17z';
  const RABO = 'M-4,-4C2,-6 6,0 6,9C6,16 4,21 1,25C-3,20 -5,13 -5,6C-5,2 -5,-1 -4,-4z';
  const TENIS = 'M-7,-6L5,-6C9,-3 15,-1 20,0C24.5,1 26,5 25,8L-9,8C-11,8 -11,3 -10,0C-9.5,-3 -8,-5 -7,-6z';

  function pernaDeLado(pn, o, cor, tenis) {
    const tras = vezes(adiante(pn.joelho, pn.tornozelo, o), -1);
    const a = rad(pn.pe);
    return fuso(pn.quadril, 12.5, pn.joelho, 8, cor) + fuso(pn.joelho, 7.6, pn.tornozelo, 4.6, cor)
      + fuso(soma(entre(pn.joelho, pn.tornozelo, 0.16), vezes(tras, 1.8)), 8, entre(pn.joelho, pn.tornozelo, 0.62), 5, cor)
      + forma(base(pn.tornozelo, [o * Math.cos(a), Math.sin(a)], [-o * Math.sin(a), Math.cos(a)]), tenis, TENIS);
  }
  /* Mão: fechada em volta do que segura, em concha na direção de `dedos`, ou solta na linha do antebraço. */
  function bracoDeLado(br, cor, fechada, dedos) {
    const u = dedos || rumo(br.cotovelo, br.mao);
    const mao = fechada && !dedos ? bola(br.mao, 6.3, cor) : fuso(soma(br.mao, vezes(u, -1.5)), 5.4, soma(br.mao, vezes(u, dedos ? 8 : 6)), 4.6, cor);
    return bola(br.ombro, 9.2, cor) + fuso(br.ombro, 8.6, br.cotovelo, 6.2, cor) + fuso(br.cotovelo, 6.4, br.mao, 4.6, cor) + mao;
  }
  function cabecaDeLado(s, vel) {
    const g = rad(s.giro);
    const leva = base(s.centro, [s.o * Math.cos(g), s.o * Math.sin(g)], [-Math.sin(g), Math.cos(g)]);
    let rabo = '';
    if (s.quem === 'ela') {
      // O rabo de cavalo cai com a gravidade e se atrasa um pouco quando a cabeça anda.
      const no = leva([-15.5, -8]);
      const t = [-s.o * 0.22 - limite(vel[0] * 0.004, -0.45, 0.45), 1 - limite(vel[1] * 0.004, -0.3, 0.5)];
      const d = vezes(t, 1 / Math.hypot(t[0], t[1]));
      rabo = forma(base(no, [-s.o * d[1], s.o * d[0]], d), COR.longe, RABO) + bola(no, 4.6, COR.longe);
    }
    return rabo + forma(leva, COR.pele, ROSTO);
  }

  /* Músculos de lado: [camada, desenho(s, tom)]. Todos aparecem; o tom diz quais trabalham.
     Camadas: tronco (sob o braço), perna, braco. A ordem é a do desenho: o de baixo vem primeiro. */
  const frenteDe = (s, a, b, k) => vezes(adiante(a, b, s.o), k);
  const MUSCULOS = {
    posterior: ['perna', (s, t) => ventre(s.quadril, s.joelho, 0.24, 0.86, frenteDe(s, s.quadril, s.joelho, -7.4), 4.8, 3.2, t)],
    quadriceps: ['perna', (s, t) => ventre(s.quadril, s.joelho, 0.2, 0.9, frenteDe(s, s.quadril, s.joelho, 3.6), 8.4, 5, t)
      + risco(soma(entre(s.quadril, s.joelho, 0.3), frenteDe(s, s.quadril, s.joelho, 0.6)), soma(entre(s.quadril, s.joelho, 0.84), frenteDe(s, s.quadril, s.joelho, 0.4)), t[1])],
    tibial: ['perna', (s, t) => ventre(s.joelho, s.tornozelo, 0.14, 0.7, frenteDe(s, s.joelho, s.tornozelo, 3.4), 3.2, 2.2, t)],
    panturrilha: ['perna', (s, t) => ventre(s.joelho, s.tornozelo, 0.1, 0.62, frenteDe(s, s.joelho, s.tornozelo, -3.4), 6.6, 4, t)],
    trapezio: ['tronco', (s, t) => borda(forma(s.local, t[0], 'M-3,-9C-9,-8 -13,-3 -13.2,8C-9,7 -5,3 -2,-3z'))],
    dorsal: ['tronco', (s, t) => borda(forma(s.local, t[0], 'M-13.2,10L-13,39C-8,41 -3,36 -2,27C-2,19 -6,13 -13.2,10z')) + traco(s.local, t[1], 'M-11,17C-8,21 -6,26 -5.5,32M-11.5,26C-9.5,29 -8.5,33 -8.5,37')],
    lombar: ['tronco', (s, t) => borda(forma(s.local, t[0], 'M-12.8,41C-13,46 -10.5,50 -11,60L-4.5,60C-4,52 -4.5,45 -6.5,41z'))],
    obliquo: ['tronco', (s, t) => borda(forma(s.local, t[0], 'M4.6,31C2.6,40 2.4,52 3.6,62L-2.6,60C-2.4,50 -1,40 -0.4,32z')) + traco(s.local, t[1], 'M-0.4,39L3,43M-1,46L2.8,50M-1.6,53L3,57')],
    peitoral: ['tronco', (s, t) => borda(forma(s.local, t[0], s.quem === 'ela' ? 'M6,1C11,4 17.5,12 14.5,26C9,27 4,23 2.5,16C2,10 3,4 6,1z' : 'M6,1C11,4 15.5,12 13.5,25C9,26 4,23 2.5,16C2,10 3,4 6,1z')) + traco(s.local, t[1], 'M6,6C9,10 11,15 11.5,21M4.5,12C6.5,15 8,19 8.5,23')],
    abdomen: ['tronco', (s, t) => borda(forma(s.local, t[0], 'M12.2,29C10,40 9.8,52 11.2,64L5.4,64C3.8,52 4,40 6.2,29z')) + traco(s.local, t[1], 'M5.4,37L11,37M4.8,45L10.4,45M4.8,53L10.4,53')],
    triceps: ['braco', (s, t) => ventre(s.ombro, s.cotovelo, 0.3, 0.9, frenteDe(s, s.ombro, s.cotovelo, -4), 4.4, 3, t)],
    biceps: ['braco', (s, t) => ventre(s.ombro, s.cotovelo, 0.34, 0.92, frenteDe(s, s.ombro, s.cotovelo, 3.4), 5, 3.4, t)],
    antebraco: ['braco', (s, t) => ventre(s.cotovelo, s.mao, 0.08, 0.62, [0, 0], 5.4, 3.4, t)],
    ombro: ['braco', (s, t) => borda(fuso(s.ombro, 9.4, entre(s.ombro, s.cotovelo, 0.42), 4, t[0])) + risco(soma(s.ombro, vezes(rumo(s.ombro, s.cotovelo), 2)), entre(s.ombro, s.cotovelo, 0.4), t[1])],
  };
  const camada = (s, qual) => Object.keys(MUSCULOS).filter((k) => MUSCULOS[k][0] === qual).map((k) => MUSCULOS[k][1](s, tom(s.ex, k))).join('');
  /* Braço inteiro, com contorno e músculos, quando o exercício dá o cotovelo e a mão por conta própria
     (`semBraco: true` no exercício tira os braços do motor). `longe` = o do outro lado, liso e mais escuro. */
  function bracoSolto(s, cotovelo, mao, longe) {
    const d = longe ? [3 * s.o, 0] : [0, 0];
    const br = { ombro: soma(s.ombro, d), cotovelo: soma(cotovelo, d), mao: soma(mao, d) };
    return contorno(bracoDeLado(br, longe ? COR.longe : COR.pele, true)) + (longe ? '' : camada(Object.assign({}, s, br), 'braco'));
  }
  /* O glúteo vai do alto da bacia ao começo da coxa, por fora da dobra: estica agachado, encurta em pé. */
  function gluteo(s, cor) {
    const u = rumo(s.quadril, s.joelho);
    const meio = soma(s.quadril, vezes(s.fora, 6.5));
    const cima = s.local([-6.5, 63]);
    const baixo = soma(soma(s.quadril, vezes(u, 8)), vezes(adiante(s.quadril, s.joelho, s.o), -5));
    const g = fuso(cima, 6.5, meio, 10, cor[0]) + fuso(meio, 10, baixo, 7, cor[0]) + fuso(cima, 6.5, baixo, 7, cor[0]);
    return g.replace(/\/>/g, ` stroke="${COR.linha}" stroke-width="2.6"/>`) + g + risco(soma(cima, vezes(s.fora, 3)), soma(baixo, vezes(s.fora, 4)), cor[1]);
  }

  function deLado(ex, p, v) {
    const s = ossosDeLado(ex, p);
    let vel = [0, 0];
    if (v) { const a = ossosDeLado(ex, limite(p - 0.01, 0, 1)).centro; const b = ossosDeLado(ex, limite(p + 0.01, 0, 1)).centro; vel = vezes([b[0] - a[0], b[1] - a[1]], v / 0.02); }
    const nuca = s.local([0.5, -6]);
    const fechada = !!(ex.pega || ex.punho);
    const braco = ex.semBraco ? '' : contorno(bracoDeLado(s.bracoPerto, COR.pele, fechada, s.dedos)) + camada(s, 'braco');
    const svg = [
      ex.atras ? ex.atras(s) : '',
      ex.semBraco ? '' : contorno(bracoDeLado(s.bracoLonge, COR.longe, fechada, s.dedos)), contorno(pernaDeLado(s.longe, s.o, COR.longe, COR.tenisLonge)),
      contorno(fuso(nuca, 6.5, entre(nuca, s.centro, 0.7), 5.6, COR.pele) + forma(s.local, COR.pele, TRONCO[ex.quem] || TRONCO.ele) + fuso(s.local([-0.5, 55]), 11.3, s.quadril, 13, COR.pele) + cabecaDeLado(s, vel)),
      camada(s, 'tronco'),
      ex.meio ? ex.meio(s) : '',
      ex.bracoPorDentro ? braco : '', // cotovelo entre os joelhos: a coxa passa na frente do braço
      contorno(pernaDeLado(s.perto, s.o, COR.pele, COR.tenis)), camada(s, 'perna'), gluteo(s, tom(ex, 'gluteo')),
      ex.bracoPorDentro ? '' : braco,
      ex.frente ? ex.frente(s) : '',
    ].join('');
    return { svg, ctx: s };
  }

  /* ---------- de costas (ou de frente, com `deFrente: true` no exercício) ---------- */
  const meia = (s, d) => d.replace(/(-?[\d.]+),/g, (_, x) => `${n(+x * s)},`); // espelha para o outro lado
  /* Tronco nas medidas de `leva`: origem entre os ombros, quadril em y = 72; ombro em [±sx, sy].
     `axilas` = [x, y] de cada lado (esquerda, direita), até onde o dorsal sobe; sem elas, braço caído. */
  function troncoDeCostas(leva, sx, sy, ex, axilas) {
    const par = (cor, d) => forma(leva, cor, meia(1, d)) + forma(leva, cor, meia(-1, d));
    const musculo = (nome, d, fibras) => { const t = tom(ex, nome); return borda(forma(leva, t[0], d)) + (fibras ? traco(leva, t[1], fibras) : ''); };
    const dois = (nome, d, fibras) => [1, -1].map((s) => musculo(nome, meia(s, d), fibras && meia(s, fibras))).join('');
    const corpo = contorno(par(COR.pele, `M0,-7L6.5,-7C12,-6 ${n(sx - 10)},${n(sy - 8.5)} ${n(sx - 1)},${n(sy - 7)}L${n(sx)},${n(sy + 9)}C30,24 26,40 18,57L21,76L0,76z`));
    if (ex.deFrente) {
      return corpo + dois('peitoral', `M0.8,3L${n(sx - 9)},${n(sy - 3)}C${n(sx - 5)},${n(sy + 4)} ${n(sx - 6)},20 16,24C10,27 4,26.5 0.8,24z`, `M4,8C10,10 16,13 ${n(sx - 8)},${n(sy + 10)}M3,15C8,17 13,19 17,21`)
        + dois('obliquo', 'M10.5,29L25,25C25.5,37 23,48 18,57L9,62C10.8,51 11.2,40 10.5,29z', 'M12,37L22,34M12,45L20.5,43M11.5,53L18,52')
        + dois('abdomen', 'M0.8,27.5L8.2,28.5C9,40 8.6,52 6.8,63L0.8,66z', 'M1.6,37L8,37M1.6,46L8,46M1.6,55L7.4,55');
    }
    const dorsal = [-1, 1].map((s, i) => { const a = axilas ? axilas[i] : [sx - 4, sy + 9]; return musculo('dorsal', meia(s, `M3.5,57L16.5,57C27.5,40 ${n(a[0] + 2)},${n(a[1] + 20)} ${n(a[0])},${n(a[1] + 2)}C${n(a[0] - 7)},${n(a[1] + 8)} 11,22 4.5,31z`), meia(s, `M7,50C12,42 16,34 ${n(a[0] - 4)},${n(a[1] + 10)}M12,53C17,45 20,38 ${n(a[0] - 1)},${n(a[1] + 16)}`)); }).join('');
    return corpo + dorsal + dois('lombar', 'M0.8,36C2.4,44 3,50 3,57L16,57C17.4,61 17,64.5 15.5,67L0.8,67z', 'M4,60L4,65M9,60L9,65.5')
      + dois('trapezio', `M0.8,-5L6,-5C11,-4 ${n(sx - 10)},${n(sy - 6)} ${n(sx - 4)},${n(sy - 4)}C14,10 6,22 0.8,36z`, `M3,2L${n(sx - 9)},${n(sy - 2)}M3,12L12,9`);
  }
  function deCostas(ex, p) {
    const c = pose(ex, p);
    const q = c.quadril.slice();
    const sobeOmbro = c.escapula || 0;
    const sx = 29 - sobeOmbro * 0.3;
    const sy = 4 - sobeOmbro;
    const frente = !!ex.deFrente;
    // Pendurado: o corpo não desce mais do que os braços esticados deixam (a mão nunca solta a barra).
    if (ex.pendurado) q[1] = Math.min(q[1], c.mao[1] + Math.sqrt(Math.pow(L.braco + L.antebraco - 0.15, 2) - Math.pow(c.mao[0] - q[0] - sx, 2)) + L.tronco - sy);
    const ombroY = q[1] - L.tronco;
    const leva = base([q[0], ombroY], [1, 0], [0, 1]);
    const lados = [-1, 1].map((s) => {
      const ombro = leva([s * sx, sy]);
      const mao = [q[0] + s * (c.mao[0] - q[0]), c.mao[1]];
      let cotovelo = junta(ombro, mao, L.braco, L.antebraco, s);
      // Antebraço quase a prumo sob a barra: o cotovelo vai para a frente e o braço, visto de trás, encurta.
      const alvo = c.antebraco === undefined ? null : ponto(mao, 180 - s * c.antebraco, L.antebraco);
      if (alvo && dist(ombro, alvo) <= L.braco) cotovelo = alvo;
      const quadril = [q[0] + s * 11, q[1]];
      const tornozelo = [q[0] + s * 9.5, q[1] + c.pernas];
      const joelho = junta(quadril, tornozelo, L.coxa, L.canela, -s);
      return { s, ombro, mao, cotovelo, quadril, tornozelo, joelho, axila: soma(ombro, vezes(rumo(ombro, cotovelo), 9)) };
    });
    const centro = [q[0], ombroY - L.pescoco - L.cabeca + 4];
    const ctx = { lados, centro, ombroY, quadril: q };
    const atras = ex.atras ? ex.atras(ctx) : ''; // pode mudar joelhos e cotovelos de lugar antes do desenho
    const svg = [
      atras,
      ...lados.map((l) => pernaDeCostas(l.quadril, l.joelho, l.tornozelo, base(l.tornozelo, [1, 0], [0, 1]), ex)),
      contorno(fuso([q[0], ombroY - 2], 7.5, soma(centro, [0, 8]), 6.5, COR.pele)),
      troncoDeCostas(leva, sx, sy, ex, lados.map((l) => [(l.axila[0] - q[0]) * l.s, l.axila[1] - ombroY])),
      frente ? '' : lados.map((l) => borda(bola(soma(l.quadril, [-l.s * 0.5, 4]), 10.5, tom(ex, 'gluteo')[0]))).join(''),
      cabecaDeCostas(centro, [0, 1], ex.quem, frente),
      ...lados.map((l) => bracoDeCostas(l.ombro, l.cotovelo, l.mao, ex) + contorno(forma(base(l.mao, [l.s, 0], [0, 1]), COR.pele, 'M-7.5,-4C-7.5,-9.5 7,-9.5 7.5,-4L7,5C6,9.5 -6,9.5 -7,5z'))),
      ex.frente ? ex.frente(ctx) : '',
    ].join('');
    return { svg, ctx };
  }
  /* Peças de costas, também para os exercícios que montam o corpo por conta própria (prancha lateral). */
  function pernaDeCostas(quadril, joelho, tornozelo, levaPe, ex) {
    const frente = !!ex.deFrente;
    return contorno(fuso(quadril, 11.5, joelho, 8, COR.pele) + fuso(joelho, 7.8, entre(joelho, tornozelo, 0.3), 8.6, COR.pele) + fuso(entre(joelho, tornozelo, 0.3), 8.6, tornozelo, 4.6, COR.pele)
      + forma(levaPe, COR.tenis, 'M-6.5,-3L6.5,-3C8,3 8.5,10 7,15C3,18 -3,18 -7,15C-8.5,10 -8,3 -6.5,-3z'))
      + (frente ? ventre(quadril, joelho, 0.16, 0.86, [0, 0], 8.6, 5.6, tom(ex, 'quadriceps')) + ventre(joelho, tornozelo, 0.14, 0.7, [0, 0], 4.4, 2.8, tom(ex, 'tibial'))
        : ventre(quadril, joelho, 0.3, 0.9, [0, 0], 8, 5.2, tom(ex, 'posterior')) + ventre(joelho, tornozelo, 0.08, 0.54, [0, 0], 7, 4.8, tom(ex, 'panturrilha')));
  }
  function bracoDeCostas(ombro, cotovelo, mao, ex) {
    const u = rumo(ombro, cotovelo);
    return contorno(bola(ombro, 8.6, COR.pele) + fuso(ombro, 7.8, cotovelo, 6, COR.pele) + fuso(cotovelo, 6, mao, 4.6, COR.pele))
      + (dist(ombro, cotovelo) > 16 ? ventre(ombro, cotovelo, 0.36, 0.92, [0, 0], 5.4, 3.8, tom(ex, ex.deFrente ? 'biceps' : 'triceps')) : '')
      + ventre(cotovelo, mao, 0.08, 0.62, [0, 0], 4.8, 3.2, tom(ex, 'antebraco'))
      + borda(fuso(ombro, 8.8, soma(ombro, vezes(u, Math.min(15, dist(ombro, cotovelo) * 0.45))), 5.8, tom(ex, 'ombro')[0]));
  }
  /* `desce` = para onde aponta o queixo; de costas, ela leva o rabo de cavalo. */
  function cabecaDeCostas(centro, desce, quem, frente) {
    const rabo = quem === 'ela' && !frente ? fuso(soma(centro, vezes(desce, 4)), 5.4, soma(centro, vezes(desce, 27)), 3, COR.longe) : '';
    return contorno(bola(centro, L.cabeca, COR.pele)) + rabo;
  }

  /* Manequim em pé, de frente e de costas, lado a lado: para pintar músculos fora de um exercício.
     `tons` = { forca, ajuda }, como num exercício. Devolve a caixa do desenho e o SVG de dentro, sem chão. */
  function corpoInteiro(quem, tons) {
    const t = tons || {};
    const de = (x, deFrente) => deCostas({ quem, deFrente, forca: t.forca, ajuda: t.ajuda, pose: () => ({ quadril: [x, 134], mao: [x + 37, 140], pernas: 109 }) }, 0).svg;
    return { caixa: '0 0 250 268', svg: de(64, true) + de(186, false) };
  }

  /* ---------- aparelhos ---------- */
  const anilha = (c, r) => `${bola(c, r, COR.ferro)}<circle cx="${n(c[0])}" cy="${n(c[1])}" r="${r - 6}" fill="none" stroke="${COR.ferro2}" stroke-width="3"/>`;
  /* Banco visto de topo: a quina de cima à direita fica em [x, y]. */
  const banco = (x, y, piso) => `<path d="M${x - 37} ${y + 10}h7v${piso - y - 10}h-7zM${x - 14} ${y + 10}h7v${piso - y - 10}h-7z" fill="${COR.ferro2}"/><path d="M${x - 44} ${y + 3}q0-3 3-3h38q3 0 3 3v6q0 3-3 3h-38q-3 0-3-3z" fill="${COR.ferro}"/>`;
  /* Halter em pé (no prumo, não inclina com o tronco), a cabeça de cima encostada no esterno. */
  const halterNoPeito = (s) => base(soma(s.local([13.5, 12]), [s.o * (8.4 + 2 * Math.tan(rad(Math.max(0, s.c.tronco)))), 3]), [s.o, 0], [0, 1]);
  const CABECA_HALTER = 'M-7,-7L7,-7L9.5,-4L9.5,4L7,7L-7,7L-9.5,4L-9.5,-4z';
  const desce30 = (d) => d.replace(/,(-?[\d.]+)/g, (_, y) => `,${+y + 30}`);

  /* ---------- exercícios: cada família fica no próprio arquivo (exercicios-*.js) e se registra aqui ---------- */
  const EXERCICIOS = {};
  const registrar = (mapa) => { Object.keys(mapa).forEach((id) => { EXERCICIOS[id] = Object.assign({ id }, mapa[id]); }); };

  const suave = (x) => 0.5 - Math.cos(Math.PI * x) / 2;
  const pressa = (x) => (Math.PI / 2) * Math.sin(Math.PI * x);
  /* Onde o movimento está no segundo `t`: { p: 0 a 1, fase, v: velocidade de p por segundo }. */
  function momento(ex, t) {
    if (ex.tempo.ciclo) { const p = (t % ex.tempo.ciclo) / ex.tempo.ciclo; return { p, fase: ex.faseEm ? ex.faseEm(p) : 'ida', v: 1 / ex.tempo.ciclo }; }
    const { base: parado, ida, topo, volta } = ex.tempo;
    let r = t % (parado + ida + topo + volta);
    if (r < parado) return { p: 0, fase: 'base', v: 0 };
    r -= parado;
    if (r < ida) return { p: suave(r / ida), fase: 'ida', v: pressa(r / ida) / ida };
    r -= ida;
    if (r < topo) return { p: 1, fase: 'topo', v: 0 };
    return { p: 1 - suave((r - topo) / volta), fase: 'volta', v: -pressa((r - topo) / volta) / volta };
  }

  /* `v` (opcional, vem de `momento`) só serve para o cabelo balançar; `quem` ('ela' ou 'ele') troca o boneco. */
  const quadro = (ex, p, v, quem) => (ex.vista === 'costas' ? deCostas : deLado)(quem && quem !== ex.quem ? Object.assign({}, ex, { quem }) : ex, p, v || 0);
  const desenhar = (ex, p, v, quem) => chao(ex.chao) + quadro(ex, p, v, quem).svg;
  /* Para os arquivos de exercícios montarem aparelhos e casos especiais. */
  const pecas = { contorno, borda, tom, ventre, risco, traco, bracoSolto, troncoDeCostas, pernaDeCostas, bracoDeCostas, cabecaDeCostas, L, COR, COSTAS, n, rad, soma, vezes, entre, dist, rumo, ponto, base, limite, junta, curva, bola, fuso, forma, tira, adiante, anilha, banco, halterNoPeito, CABECA_HALTER, desce30 };
  const api = { L, EXERCICIOS, registrar, desenhar, quadro, corpoInteiro, momento, pecas };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Boneco = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
