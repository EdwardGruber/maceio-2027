# Check dos treinos: desenho curto

## Para quê

Quem treina quer abrir o treino do dia, ir marcando o que já fez e ver quanto falta, e na semana ver quais treinos já foram. Hoje o dia só fica "feito" pelo modo guiado, a folha do dia é só leitura e não há contagem.

## O que muda

- **Semana:** acima da lista dos dias, "2 de 5 treinos feitos, faltam 3" com barra. O dia com marcas pela metade mostra "3 de 8 marcados".
- **Dia aberto:** um check por exercício (um por linha do plano, não por série) e, no topo, "3 de 8 feitos, faltam 5" com barra. Tocar de novo desmarca. No dia de corrida há um check só.
- **Último check:** o treino vira um registro em `sessoes`, com o mesmo id do modo guiado (`pessoa|dia|indice`), a folha fecha e abre a tela "Treino completo" com a foto dos 3 pontos.
- **Dia já feito na semana:** a folha mostra tudo marcado, sem poder desmarcar.
- **Modo guiado:** continua igual. Ao terminar por ele, as marcas daquele dia somem.

## Onde ficam as marcas

Só no aparelho, em `banco.marcas = { semana: <segunda>, dias: { <indice>: { inicio, feitos: [chaves] } } }`, como a sessão em andamento. Trocou a semana, zera. A chave do exercício é a posição no plano (`bloco.item`), porque o mesmo exercício pode aparecer duas vezes no dia.

## Decisões minhas

- Minutos do registro: o tempo entre o primeiro e o último check quando passa de 10 minutos; senão, a duração estimada do plano (quem marca tudo de uma vez no fim não fica com "1 minuto").
- Cargas não entram pelo check; o histórico de carga segue vindo do modo guiado.
- Plano ainda sem data de início: a folha continua só leitura.

## Caminhos considerados

1. **Check por exercício** (escolhido pelo usuário): rápido de tocar na academia e mostra quanto falta.
2. Check por série: mais fiel, mas são 20 a 30 toques por treino e o modo guiado já faz isso.
3. Só "já fiz o treino": não mostra o andamento dentro do dia.

## Fora

Desfazer um treino já registrado; sincronizar marcas pela metade entre aparelhos.
