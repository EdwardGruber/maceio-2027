# Check dos treinos: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Marcar exercício por exercício na folha do dia, ver quanto falta e contar os treinos feitos na semana.

**Architecture:** As contas ficam em `treinos.js` (puras, testadas no Node). `telas-treino.js` só monta HTML a partir de `ctx.marcas`. `treino-app.js` guarda as marcas em `banco.marcas` (só no aparelho) e, no último check, grava a sessão pelo mesmo `guardar` do modo guiado.

**Tech Stack:** JavaScript sem build, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-26-check-dos-treinos-design.md`

## Global Constraints

- Repositório público: nenhum plano, nome ou dado de saúde em código ou teste.
- Id da sessão: `pessoa|dia|indice`, igual ao do modo guiado.
- Marcas: `{ semana: <segunda>, dias: { <indice>: { inicio, feitos: [chaves] } } }`; chave `bloco.item`, ou `corrida`.
- Texto na tela em português, escapado com `esc`.

## Review Focus

- Marcas de uma semana anterior: devem contar como vazias.
- Chave que não existe mais no plano (plano reenviado): não conta nem trava o "tudo feito".
- Mesmo exercício duas vezes no dia: cada linha tem o seu check.
- Marcar tudo de uma vez: minutos vêm da estimativa, não "1 minuto".
- Dia já feito na semana: folha toda marcada, sem botão de marcar.

---

### Task 1: contas das marcas (`treinos.js`, `testes/treinos.test.js`)

**Produces:**
- `itensParaMarcar(plano, semana, indice) -> [{ chave, ex?, reps?, bloco? }]` (corrida: `[{ chave: 'corrida' }]`)
- `marcasDoDia(marcas, hoje, indice) -> { inicio, feitos: string[] }` (vazio se a semana é outra)
- `alternarMarca(marcas, hoje, indice, chave, agora) -> marcas` (novo objeto; zera se a semana mudou)
- `andamento(plano, semana, indice, marcas, hoje) -> { feitos, total }` (só chaves que existem)
- `minutosEstimados(plano, semana, indice) -> number` (45 s por série mais o descanso; corrida: soma dos trechos)
- `minutosDoCheck(inicio, agora, estimados) -> number` (passou de 10 min: o tempo real; senão a estimativa)

- [ ] Testes para cada linha do Review Focus que cabe aqui, vendo falhar
- [ ] Implementar, ver passar

### Task 2: telas (`telas-treino.js`, `estilo.css`, `testes/telas-treino.test.js`)

**Consumes:** Task 1. `ctx.marcas` vem do `contexto`.

- `dentroDoDia(plano, semana, i, marcar)`; `marcar = { feitos: string[], pronto: boolean }` ou ausente (só leitura, como hoje).
- Linha marcável: `button[data-acao="marcar"][data-indice][data-chave][aria-pressed]` ao lado do botão `ver-exercicio`.
- Topo da folha: "N de T feitos, faltam F" com `.avanco`.
- `lista`: bloco "N de T treinos feitos" com `.avanco`; dia pela metade mostra "N de T marcados".

- [ ] Testes do HTML, vendo falhar
- [ ] Implementar, ver passar

### Task 3: toques (`treino-app.js`, `sw.js`, `app.js`)

- Ação `marcar`: alterna, salva, redesenha a folha no mesmo ponto de rolagem e com o foco no mesmo botão; no último check chama `guardar` e fecha a folha.
- `guardar` apaga as marcas do dia guardado.
- `contexto` passa `marcas`.
- Subir `VERSAO` do app e do `sw.js`.

- [ ] Implementar
- [ ] `npm test` inteiro e conferência no navegador
- [ ] Commit
