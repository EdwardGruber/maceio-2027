# Maceió 2027

Uma competição para duas pessoas até a viagem: treino com foto, água e sono valem pontos, e no fim cada uma compara o corpo de antes, a meta e o de depois.

**App:** <https://edwardgruber.github.io/maceio-2027/>

É um app de celular (PWA) que funciona sem internet. O código é público; **os dados não**: registros ficam numa planilha Google e fotos numa pasta privada do Drive de quem instala. Este repositório não tem foto, nome, peso, endereço de planilha nem chave.

## Pontos

| O quê | Quanto vale | Regra |
|---|---|---|
| Treino | 3 por dia | Precisa de foto. Mais de um treino no dia aparece no feed, mas não soma. Caminhada e alongamento valem. |
| Água | 1 por dia | Meta de 35 ml por kg, arredondada para 50 ml, até 4 litros. |
| Sono | 1 por dia | 7 horas ou mais. A nota de 1 a 5 não vale ponto. |

Cada dia pode ser preenchido ou corrigido até o fim do dia seguinte. Contam os dias do início até a véspera da viagem. No empate, vence quem tem mais dias de treino. O título das fotos é votado pelos dois e não soma no placar.

No Corpo, a foto de frente vira a meta feita pelo Gemini. As de lado e de costas são opcionais, servem para comparar antes e depois. Se a pessoa aceitar que elas também vão para o Google, o gerador faz a meta dos três ângulos, usando a de frente como guia. Também dá para fazer pelo app do Gemini e enviar a imagem.

## Instalar

### 1. A planilha (uma vez, no computador)

1. Crie uma planilha em branco em <https://sheets.new>.
2. Abra **Extensões > Apps Script**, apague o que estiver no editor, cole o arquivo [`apps-script/Codigo.gs`](apps-script/Codigo.gs) e salve.
3. Na barra de cima, escolha a função `configurar` e clique em **Executar**. O Google pede autorização para a planilha e o Drive da sua conta. Como o script é seu e não passou por revisão do Google, aparece um aviso: **Avançado > Acessar (nome do projeto)**.
4. Copie a **chave de acesso** que aparece no Registro de execução.
5. Clique em **Implantar > Nova implantação**, escolha o tipo **App da Web**, com **Executar como: Eu** e **Quem pode acessar: Qualquer pessoa**.
6. Copie o endereço que termina em `/exec`.

"Qualquer pessoa" só libera o endereço. Sem a chave, o script não lê nem grava nada.

### 2. O primeiro celular

1. Abra <https://edwardgruber.github.io/maceio-2027/> e **instale na tela inicial antes de tudo**:
   - iPhone (Safari): Compartilhar > **Adicionar à Tela de Início**.
   - Android (Chrome): menu de três pontos > **Instalar app**.
2. Abra pelo ícone novo, toque em **Começar a competição** e preencha nomes e datas.
3. Em **Ajustes** (a engrenagem no alto da tela Hoje) **> Conectar a planilha**, cole o endereço e a chave.
4. Toque em **Copiar código de conexão** e mande para a outra pessoa. O código dá acesso a tudo, inclusive às fotos: não publique.

### 3. O segundo celular

Instale do mesmo jeito, toque em **Já tenho o código de conexão**, cole e diga quem você é. Quem já tinha começado sozinho não perde nada: os registros se juntam.

### 4. O gerador da foto da meta (no PC)

Precisa do [Node](https://nodejs.org) 20 ou mais novo e do Antigravity CLI (`agy`) com login feito. Não usa chave de API.

1. Baixe este repositório no PC.
2. Abra `gerador/Gerar metas.cmd` com dois cliques. Na primeira vez, cole o código de conexão.
3. Ele gera a meta de frente de cada pessoa e, para quem aceitou, a de lado e a de costas. Leva cerca de um minuto por imagem e devolve tudo ao app.

As imagens usam a cota da sua conta no Antigravity. Nos testes, ela acabou depois de cerca de dez imagens e voltou em algumas horas; o gerador avisa quando isso acontece, e o pedido continua na fila.

A foto passa pelos servidores do Google para ser gerada; o app pede esse aceite antes. Se o Antigravity recusar ou estiver fora do ar, a tela Corpo tem **Fazer pelo app do Gemini**.

## Planos de treino

Cada pessoa pode ter um plano semanal, que aparece em **Hoje**. O app guia o treino exercício por exercício, com um manequim animado que mostra o movimento e os músculos que trabalham, bi-set, descanso cronometrado e a carga da última vez. Na corrida, uma voz avisa quando correr e quando andar.

O repositório tem só os exercícios. **Os planos ficam na planilha**, porque dizem respeito a cada pessoa. Para enviar, monte um arquivo JSON fora do repositório, no formato que `treinos.js` confere, e rode:

```bash
node gerador/enviar-planos.mjs caminho/planos.json
```

Os bonecos mostram o movimento padrão e não substituem um profissional. Com dor ou lesão, procure um médico ou fisioterapeuta antes.

## Cuidar dos dados

- **Backup:** Ajustes > Salvar backup. Guarda os registros, não as fotos, que ficam no Drive. Restaurar só devolve o que falta.
- **Chave vazou:** no Apps Script, rode `trocarChave`. Depois desconecte e conecte os celulares e rode o gerador com `--trocar`.
- **Script mudou:** depois de colar a versão nova, use **Implantar > Gerenciar implantações > Editar > Nova versão**, para manter o mesmo endereço.
- A pasta "Maceió 2027 - fotos" é privada. Não compartilhe a pasta nem mude o nome dos arquivos.

## Desenvolver

Sem dependências nem etapa de build.

```bash
npm test
npm run servidor
```

O servidor de teste simula a planilha e o Drive. `http://localhost:8792` e `http://127.0.0.1:8792` funcionam como dois celulares; a chave de teste está em `/teste/chave`.

O desenho e o plano estão em [`docs/superpowers`](docs/superpowers).
