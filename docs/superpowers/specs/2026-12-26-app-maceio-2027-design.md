# App Maceió 2027: desenho

Data: 2026-12-26. Este arquivo fica em repositório público: não pôr aqui nome, peso, foto, URL da planilha nem chave.

## Para que serve

Uma competição entre duas pessoas (um casal, os dois maiores de idade) até as férias de 2027 em Maceió. O app precisa fazer os dois quererem treinar, beber água e dormir bem todo dia, e no fim mostrar quem venceu e quanto cada um mudou. É para uso no celular, todo dia, em poucos toques.

Inspiração declarada: GymRats (foto na hora da atividade vale como presença).

**Dá certo se:** registrar o dia leva menos de um minuto; o placar bate sempre nos dois celulares; os dois confiam nele.

**Seria um fracasso, mesmo funcionando:** uma foto do corpo, um peso ou a chave aparecer no repositório público; perder registro ou foto; a foto da meta mostrar um corpo irreal ou de outra pessoa.

## O que os dois decidiram

- Repositório público no GitHub, no ar pelo GitHub Pages, como o jogo Quati na Serra.
- Tudo vira ponto, num placar só: treino com foto vale 3, meta de água vale 1, sono vale 1. Máximo de 5 pontos por dia.
- Água proporcional ao peso de cada um. Sono preenchido à mão, com horas e nota.
- Os dois veem todas as fotos, inclusive as do corpo, desde o primeiro dia.
- A foto da meta é gerada pelo Antigravity no PC, com o login Google que já existe lá, sem chave de API paga.
- No fim, só os dois decidem quem chegou mais perto da própria meta. Nenhuma nota de IA sobre o corpo.

## Caminhos considerados

| Caminho | O que troca |
|---|---|
| **A. Site estático + planilha e Drive do Google (escolhido)** | Mesmo modelo do `livro-caixa`, que os dois já usam. Grátis, os dados ficam na conta do dono, e a sincronização já está testada. Em troca, a atualização entre os celulares leva alguns segundos, e a instalação do script é manual, uma vez. |
| B. Firebase | Atualização instantânea e notificação no celular. Exige conta nova, e guardar foto exige plano com cobrança ativa. |
| C. Só no aparelho, sem servidor | O mais simples, mas um não veria o placar nem as fotos do outro. Não atende. |

Para a imagem, foram oferecidos: chave paga da API (automático), Antigravity no PC (escolhido) e copiar e colar no app do Gemini.

O Antigravity foi testado em 2026-12-26 com uma pessoa fictícia: aceitou a foto de referência, manteve rosto, pose, roupa e fundo, e levou cerca de 32 segundos. Com prompt tímido e camiseta larga, a mudança quase não apareceu.

## Peças

1. **App** (raiz do repositório): HTML, CSS e JavaScript puros, sem etapa de build, instalável no celular (PWA), funcionando sem internet. Reaproveita do `livro-caixa`: `sincronia.js`, `sw.js`, a estrutura do `index.html` com a CSP e o padrão de telas.
2. **Script da planilha** (`apps-script/Codigo.gs`): o do `livro-caixa`, mais envio e leitura de fotos numa pasta privada do Drive. Uma chave única, compartilhada pelos dois celulares e pelo PC. Sem a chave, não lê nem grava nada.
3. **Gerador de metas** (`gerador/`, roda no PC): programa em Node sem dependências, aberto com dois cliques. Lê a fila, gera as imagens pelo `agy` e devolve ao app. Roda quando chamado, porque são poucas imagens em toda a competição.

## O que muda em relação ao código do livro-caixa

A revisão do desenho achou pontos em que copiar o código como está faria o app perder dados. O que muda:

1. **Um autor por registro.** Lá, a edição com relógio mais adiantado vence e a outra some em silêncio. Aqui, cada registro é escrito por um lado só: a pessoa grava o pedido da meta e o gerador grava o resultado em outro registro; reação e voto têm id `alvo|pessoa`.
2. **Conectar nunca apaga o aparelho.** Ids fixos por `pessoa|dia|tipo`, e os dados sempre se juntam. A checagem de "histórias diferentes" sai.
3. **Backup só devolve o que falta.** Não reescreve registro do outro nem dia já fechado.
4. **Foto com id criado no celular.** O id vira o nome do arquivo no Drive; reenviar devolve o arquivo que já existe, sem duplicar.
5. **Drive fora da trava do script.** A trava protege só a escrita na planilha.
6. **Fotos e fila em IndexedDB.** O registro sincronizado leva só o id da foto, nunca a imagem.
7. **CSP com `blob:`, miniaturas feitas no celular** e download em lotes, com poucos pedidos ao mesmo tempo, por causa do limite de execuções simultâneas do Apps Script.
8. **Atualizar o app não apaga fotos**, porque elas não ficam no cache que o `sw.js` limpa.
9. **Instalar na tela inicial faz parte do primeiro uso**, porque o iPhone apaga dados de site não instalado depois de 7 dias sem uso. O app pede armazenamento persistente e mostra "N fotos por enviar".

Funciona em iPhone e Android.

## Telas

```
┌──────────────────────────────┐
│ Maceió em 187 dias           │
│  A  142  ████████░░  138  B  │   placar sempre no topo da Hoje
├──────────────────────────────┤
│ HOJE                   +4/5  │
│ [ Tirar foto do treino ]  +3 │
│ Água  1,8 de 2,6 L        +1 │
│  [+200] [+300] [+500] [outro]│
│ Sono  7h30  nota 4        +1 │
├──────────────────────────────┤
│ Hoje  Feed  Placar  Corpo  ⚙ │
└──────────────────────────────┘
```

- **Hoje:** contagem até a viagem, placar e os três registros do dia. O dia anterior também aceita registro.
- **Feed:** fotos de treino dos dois, da mais nova para a mais antiga, com atividade, duração, legenda, hora do envio e curtida (um coração, como no visual escolhido).
- **Placar:** total dos dois frente a frente, pontos de cada dia da semana atual, semanas vencidas, de onde vieram os pontos (treino, água, sono), calendário de presença com quem levou cada semana, sequência de treino e médias de água, horas e nota do sono.
- **Corpo:** para cada pessoa, antes, meta e depois, com comparação arrastando uma sobre a outra.
- **Peso e altura** aparecem só para o dono. Do outro, a tela mostra a água em porcentagem da meta, porque os litros revelariam o peso.
- **Ajustes:** datas de início e da viagem, peso, objetivo, conexão com a planilha, backup em arquivo, trocar a pessoa do aparelho.

Na primeira vez, cada aparelho conecta com URL e chave e diz qual das duas pessoas o usa, como no `livro-caixa`. A separação é de organização, não de segurança: cada um só edita o que é seu na tela, mas a chave é a mesma.

## Regras do jogo

- **Treino (3 pontos):** um registro com foto no dia. Mais de um treino no mesmo dia aparece no feed, mas não soma. Caminhada, alongamento e mobilidade contam, para ninguém precisar treinar pesado todo dia.
- **Água (1 ponto):** meta de 35 ml por kg, arredondada para 50 ml, com teto de 4 litros. Vale o peso registrado mais recente até aquele dia. Passar da meta não dá ponto extra.
- **Sono (1 ponto):** 7 horas ou mais. A nota, de 1 a 5, é registrada e entra nas médias, mas não vale ponto, para ninguém perder por ser sincero. O sono é o da noite que terminou naquele dia.
- **Prazo:** cada dia pode ser preenchido ou corrigido até o fim do dia seguinte. Depois, fecha.
- Só contam os dias entre o início e a véspera da viagem, pela data do celular.
- **Semana vencida:** de segunda a domingo, quem somou mais. Igual é empate.
- **Empate no total:** vence quem tem mais dias de treino. Se continuar igual, é empate.
- Os valores (3, 1, 1, 35 ml, 7 h) ficam fixos no código, para não haver mudança de regra no meio.

## Fotos

- Tiradas na hora pela câmera ou escolhidas da galeria, reduzidas no celular para até 1280 px antes do envio.
- Metadados da imagem, inclusive localização, são removidos na redução.
- Sem internet, a foto fica guardada no aparelho e sobe depois; o registro aparece como "enviando". Nunca sai da fila sem confirmação do servidor.
- O aparelho guarda cópia das fotos já vistas, para abrir rápido.

## Foto da meta

1. A pessoa escolhe o objetivo (definir, ganhar massa, perder gordura ou manter e melhorar postura), confirma que é maior de idade e que aceita o envio da foto ao Google, e tira a foto "antes": corpo inteiro, de frente, roupa de treino mais justa, fundo liso, boa luz.
2. A foto entra na fila. A tela diz que falta rodar o gerador no PC.
3. No PC, o gerador baixa a foto, monta o prompt e chama o `agy` com a foto como referência.
4. A meta aparece no app. A pessoa aceita ou pede outra, com uma observação curta ("menos músculo"). Aceita, ela vale até a pessoa trocar: "Trocar de meta" desfaz o aceite e volta à pergunta. A troca fecha quando abre a foto do depois.

**O prompt** usa objetivo, altura, peso e meses até a viagem para dosar a mudança. Fixos: mesma pessoa, rosto, cabelo, tom de pele, altura, pose, enquadramento, fundo e luz; mesma roupa, inteira no lugar; resultado natural e saudável para aquele prazo; nada de corpo de fisiculturista nem magreza extrema.

**Limpeza:** ao terminar, o gerador apaga do PC as cópias da foto que ele e o `agy` criaram para aquela imagem. URL e chave ficam em `gerador/local.json`, fora do git.

**Falha** (sem cota, sem login, tempo esgotado): o item continua na fila, com o motivo escrito na tela do app e na janela do gerador.

**Plano B:** se o Antigravity recusar a foto ou estiver fora do ar, a tela Corpo tem "Copiar prompt" e "Enviar a meta à mão", para gerar no app do Gemini e subir o resultado.

**Como o `agy` 1.6.4 é chamado** (verificado): com a foto na pasta de trabalho, `agy -p "<instrução>" --mode accept-edits --model gemini-4-neon-low --output-format json`, com a entrada padrão fechada. A instrução manda usar a ferramenta de imagem uma vez, com a foto como referência e o nome `meta`, sem comandos de terminal (nesse modo eles são negados). A resposta é um JSON com `conversation_id` e `status`; a imagem sai em `~/.gemini/antigravity-cli/brain/<conversation_id>/meta_*.jpg`, em 864 × 1152. `status` `SUCCESS` não basta: sem o arquivo, é falha. Às vezes ele gera mais de uma imagem na mesma chamada (visto em 1 de 6): vale a mais recente.

## Objetivos da meta (mudado em 2026-12-26)

A pessoa marca um ou mais: emagrecer, ganhar massa, definir, melhorar a postura. A imagem mostra só o que foi marcado, já alcançado e realista para o prazo. O que não foi marcado é proibido no prompt: quem só quer emagrecer não aparece musculoso. Há um campo opcional para dizer com as próprias palavras, e dá para mudar o pedido sem tirar outra foto, enquanto a meta não foi aceita.

## Ângulos (acrescentado em 2026-12-26)

Além da frente, cada pessoa pode tirar o antes e o depois de lado e de costas. São opcionais. O gerador faz a meta de frente e, só das fotos com aceite próprio (`aceiteGoogle`), a de lado e a de costas, com a de frente como guia. A enviada à mão vence a do gerador. Tudo isso vale até abrir o depois, mesmo com a de frente já aceita. Cota esgotada interrompe a rodada, e o resto continua na fila. Lado e costas do antes entram até abrir o depois. Só a frente libera a votação.

## Planos de treino (acrescentado em 2026-12-26)

Cada pessoa pode ter um plano semanal, guardado em `planos` na planilha e visível só para ela no app. O repositório tem os exercícios (`exercicios-*.js`), o motor do boneco (`boneco.js`) e as regras (`treinos.js`), nunca o plano de alguém.

- A semana conta a partir de uma segunda-feira escolhida pela pessoa. Semanas 1 e 2 e as leves (7, 12, 17...) têm uma série a menos.
- No bi-set, os dois exercícios se emendam e o descanso vem depois do segundo.
- A sessão em andamento fica no aparelho e continua de onde parou. Ao terminar, vira um registro em `sessoes`, com as cargas usadas.
- O plano não muda os pontos: treino com foto continua valendo 3.
- Cada movimento foi conferido por um modelo e corrigido por outro antes de entrar.

## Dia aberto, corpo da semana e festa (acrescentado em 2026-12-27)

As ideias vieram de modelos de interface vistos na internet; o código é todo daqui, no visual do app.

- **Dia aberto:** no calendário do Placar, cada dia já jogado é um botão. Tocar abre, embaixo do calendário, os pontos, o treino, a água e o sono dos dois naquele dia, com o selo no que valeu ponto. Os litros aparecem só para o dono; do outro, a porcentagem da meta.
- **Corpo da semana:** na aba Treinos, um manequim em pé, de frente e de costas, pinta os músculos dos treinos do plano feitos desde segunda. As cores têm o mesmo sentido da tela de cada exercício: vermelho em quem teve exercício próprio, rosado em quem só ajudou. A lista ao lado dá as séries de cada músculo, do mais para o menos trabalhado, e o que os treinos que faltam ainda vão trabalhar. Treino parado no meio conta só as séries feitas; a corrida conta como três séries. Treino só com foto, fora do plano, não entra, porque não diz que músculo usou. Como o plano, o mapa é só de quem treina.
- **Festa:** confete nas cores da vela de quem festeja e uma faixa com o motivo, por uns três segundos, sem segurar toque nenhum. Acontece quando a pessoa fecha os 5 pontos de um dia ao marcar treino, água ou sono (uma vez por dia, mesmo que desfaça e refaça; o que chega pronto da planilha ou de um backup não festeja) e quando vence a semana (uma vez por semana, só para quem venceu, depois de a planilha responder). A festa da semana vem na terça, não na segunda: o Placar mostra a semana fechada assim que o domingo passa, mas o domingo aceita correção até segunda à noite e o vencedor ainda pode virar. Quem pediu menos movimento no celular vê só a faixa, e o leitor de tela lê o motivo.

## Movimento (acrescentado em 2026-12-27)

Sem biblioteca e sem 3D: só CSS e um pouco de JavaScript, por cima de telas que já estão certas paradas.

- **Sempre:** o mar desliza, as jangadas balançam, a espuma e a palmeira se mexem, bolhas correm na barra da água e os músculos trabalhados do manequim respiram.
- **Na chegada a uma tela:** o conteúdo sobe em fila, as barras crescem do zero, o cabo do Placar sai do meio e os pontos da semana pulam um a um. Redesenhar a mesma tela (um toque, a planilha) não repete a entrada.
- **Números:** pontos, totais e dias que faltam contam do valor que a tela mostrava até o novo; ao abrir o app, saem do zero, e as jangadas zarpam da borda.
- **Toque:** botões cedem sob o dedo; aviso, dia aberto e curtida chegam com um pequeno movimento.
- Quem pediu menos movimento no celular não vê nada disso.

## Final

Nos 7 dias antes da viagem, a tela Corpo libera a foto "depois". Com as duas prontas, cada um vota em quem chegou mais perto da própria meta. O voto fica escondido até os dois votarem. Votos iguais dão o título; votos diferentes, empate. O título das fotos é separado do placar de pontos e não soma nele.

## Fora do escopo

Notificação no celular, mais de duas pessoas, comentários no feed, integração com relógio ou Apple Health, nota de IA sobre o corpo, geração automática com o PC desligado.

## Qualidade

- Testes automáticos: pontos, água por peso, prazo do dia, semanas, empates, sincronização, fila de fotos, montagem do prompt e o script da planilha rodando com planilha e Drive simulados.
- Teste no navegador, em tamanho de celular, com dois aparelhos simulados trocando dados e fotos.
- Teste do gerador de ponta a ponta com pessoa fictícia.
- Antes de cada publicação, conferir que não há foto, nome, URL da planilha nem chave no que vai para o GitHub.

## Depende do dono

Criar a planilha, colar o script, autorizar e implantar (uma vez, cerca de cinco minutos, com passo a passo no LEIA-ME). O app abre e funciona num aparelho só antes disso.

## Por conta de quem constrói

Visual (com cara de Maceió: mar, jangada, coqueiro, sem parecer modelo pronto), nomes de arquivos, formato interno dos registros, textos da interface e ícone.
