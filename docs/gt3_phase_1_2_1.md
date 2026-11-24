# GT3 Fase 1.2.1 — circulação após a bandeirada

**APROVADO.** Os 16 pelotões oficiais passaram com zero contatos, sobreposições e ticks fora da pista. O bloqueio contínuo de 27,87 s do bot 10 foi eliminado. Os quatro testes exploratórios de 300 s também terminaram com os três contadores em zero.

## Base e diagnóstico

A cópia local estava limpa em `d01f25b`, um commit atrás de `origin/codex/gt3-ai-phase-1`. Após verificar o remoto e a ancestralidade, a branch local avançou para `f55fe10f101c0a87b2a935c70045cd9081ca0060`. A falha foi reproduzida antes das mudanças. O comparativo usa um worktree de referência nesse commit, com os mesmos hashes físicos da reprodução nos 16 pelotões. `main` local e remota foram verificadas em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`.

No checkpoint, `Car.update()` multiplicava a velocidade dos finalizados por 0,94 a cada tick e movia o carro pelo vetor restante. Isso os deixava praticamente parados no traçado. Em cada contato houve um carro já classificado e um carro ainda em disputa. As velocidades individuais e coordenadas abaixo são as do quadro após a resolução do contato. Aproximação e penetração são medidas antes da resolução.

| Tick | Finalizado · posição x/y em m · velocidade em m/s | Ativo · posição x/y em m · velocidade em m/s | Decisão do ativo | Aproximação · penetração |
|---:|---|---|---|---|
| 10058 | 4 · 360,367 / 1026,667 · 0,073 | 6 · 357,233 / 1026,023 · 0,267 | `yield`, alvo zero e freio total | 0,124 m/s · 0,10 mm |
| 10720 | 3 · 349,703 / 1030,556 · 0,173 | 17 · 348,928 / 1027,451 · 0,121 | `yield`, alvo zero e freio total | 0,293 m/s · 4,73 mm |

O bot 10 já estava bloqueado no tick 9129, antes do primeiro contato, e permaneceu assim até o tick 10800. No tick 9900, estava em `s=4276,54 m`, a 0,298 m/s, com alvo de 0,043 m/s. O obstáculo imediato era o bot 6, ainda ativo, a 5,35 m de distância longitudinal. As duas trajetórias avaliadas previram conflito com o bot 6 após 0,90 e 1,03 s. No tick 10800, o intervalo caiu para 2,91 m, o alvo era zero e as propostas de liberação previam conflito no primeiro passo de projeção. Havia carros já finalizados à frente da fila. Esse diagnóstico descreve as trajetórias avaliadas e a obstrução observada.

Com a circulação pós-chegada, o bot 10 já estava a 81,28 m/s no tick 8610, em `s=4260,22 m`, sem adversário nos 45 m da amostra. Classificou-se em 5º no tick 8627, aos 143,78 s, com zero ticks de bloqueio. Todos os 19 bots de Interlagos cruzaram a chegada até 167,95 s, ante 6 no checkpoint aos 180 s. O maior bloqueio remanescente foi de 12,05 s, no bot 8, já observado até 120 s em ambas as versões. O maior intervalo contínuo com proposta avaliada de pelo menos 3 m/s durante um bloqueio foi de 0,22 s.

## Ciclo de corrida

- A bandeirada fixa posição de chegada, tempo oficial e última volta. A classificação interna distingue `racing`, `checkered` e `timeout`.
- O estado físico passa de `racing` para `cooldown` na bandeirada e para `ended` no encerramento da sessão. Até o encerramento, os carros circulam pelo traçado existente com alvo máximo de 60 m/s. O controlador reduz o alvo conforme aderência, curva e tráfego, mantém o acompanhamento e a retomada de segurança e desativa boost, preparação de ultrapassagem e defesa. Frenagem, tração e colisões continuam no integrador normal.
- No timeout offline, a ordem dos finalizados é preservada e os DNF são ordenados pelo progresso. O multiplayer conserva o significado de `finished` nos snapshots e o formato de resultados. O servidor continua autoritativo. O ghost usa os registros congelados na chegada e encerra a física quando termina a sua sessão.
- A gravação de recordes mantém a chamada e o formato existentes. A coleta V3 continua restrita ao humano ativo e encerra junto com a sessão. Os módulos de contrato, manifests e fingerprints ficaram fora do diff.

## Matriz oficial

Semente 17, duas voltas, passo fixo de 60 Hz. Interlagos seco e Mônaco molhado usam 19 bots. Monza seco e Spa molhado usam 10. Cada célula de progresso indica mediana / mínimo em metros, acumulados até a bandeirada de cada bot. Segurança indica contatos / sobreposições por par e tick antes da resolução / ticks fora da pista em `RUNOFF` ou `GRAVEL`, incluindo os carros pós-chegada.

| Circuito | s | Progresso Fase 1.2 | Progresso Fase 1.2.1 | Segurança Fase 1.2 → Fase 1.2.1 |
|---|---:|---:|---:|---|
| Interlagos | 30 | 1626 / 898 | 1626 / 898 | 0 / 0 / 0 → 0 / 0 / 0 |
| Mônaco | 30 | 436 / 349 | 436 / 349 | 0 / 0 / 0 → 0 / 0 / 0 |
| Monza | 30 | 1695 / 1390 | 1695 / 1390 | 0 / 0 / 0 → 0 / 0 / 0 |
| Spa | 30 | 1438 / 975 | 1438 / 975 | 0 / 0 / 0 → 0 / 0 / 0 |
| Interlagos | 60 | 3147 / 2480 | 3147 / 2480 | 0 / 0 / 0 → 0 / 0 / 0 |
| Mônaco | 60 | 1404 / 528 | 1404 / 528 | 0 / 0 / 0 → 0 / 0 / 0 |
| Monza | 60 | 3605 / 3181 | 3605 / 3181 | 0 / 0 / 0 → 0 / 0 / 0 |
| Spa | 60 | 3092 / 2839 | 3092 / 2839 | 0 / 0 / 0 → 0 / 0 / 0 |
| Interlagos | 120 | 6764 / 5812 | 6764 / 5812 | 0 / 0 / 0 → 0 / 0 / 0 |
| Mônaco | 120 | 3821 / 2975 | 3821 / 2975 | 0 / 0 / 0 → 0 / 0 / 0 |
| Monza | 120 | 7705 / 7321 | 7705 / 7321 | 0 / 0 / 0 → 0 / 0 / 0 |
| Spa | 120 | 6876 / 6510 | 6876 / 6510 | 0 / 0 / 0 → 0 / 0 / 0 |
| Interlagos | 180 | 8650 / 8602 | 8675 / 8602 | 2 / 327 / 0 → 0 / 0 / 0 |
| Mônaco | 180 | 6361 / 5335 | 6361 / 5335 | 0 / 0 / 0 → 0 / 0 / 0 |
| Monza | 180 | 11568 / 11367 | 11592 / 11379 | 0 / 0 / 0 → 0 / 0 / 0 |
| Spa | 180 | 10447 / 9998 | 10447 / 9998 | 0 / 0 / 0 → 0 / 0 / 0 |

Pela métrica anterior, que inclui a circulação pós-chegada, Interlagos aos 180 s passou de 8650 / 8605 para 10185 / 9355 m e Monza de 11573 / 11367 para 11894 / 11379 m. Os 12 pelotões de até 120 s mantiveram também o hash físico do checkpoint. Os 20 cenários solo mantiveram resultados idênticos.

## Exploratórios de 300 s

| Circuito | Progresso Fase 1.2 → Fase 1.2.1 | Segurança Fase 1.2 → Fase 1.2.1 | Maior bloqueio Fase 1.2 → Fase 1.2.1 |
|---|---:|---|---:|
| Interlagos | 8674 / 8602 → 8675 / 8602 | 141 / 25349 / 0 → 0 / 0 / 0 | 122,65 → 12,05 s |
| Mônaco | 6702 / 6662 → 6735 / 6662 | 0 / 0 / 0 → 0 / 0 / 0 | 120,65 → 1,93 s |
| Monza | 11600 / 11568 → 11608 / 11568 | 1 / 2150 / 0 → 0 / 0 / 0 | 121,37 → 0,60 s |
| Spa | 14023 / 13998 → 14038 / 13998 | 0 / 0 / 0 → 0 / 0 / 0 | 60,67 → 1,33 s |

O benchmark mantém todos os carros em pista durante a janela solicitada, inclusive após a última chegada, e registra todos os contatos. Essa extensão exercita a circulação pós-chegada por mais tempo. Na sessão real, a física termina com a classificação final ou no limite de 45 s após a primeira chegada. Em Mônaco molhado, a primeira e a última chegadas do teste exploratório ficaram separadas por 48,35 s. O teste de timeout do navegador cobre o encerramento e o DNF.

## Verificações

| Área | Resultado |
|---|---|
| GT3 | 19/19, incluindo bandeirada, chegadas próximas, tráfego, curva, colisão, ghost e timeout |
| Multiplayer | 19/19, incluindo movimento pós-chegada, timeout, snapshots, resultados, torneio e WebSocket local |
| Física e controles | Vácuo 7/7, boost e cascalho 15/15, recuperação 4/4, aderência em curva 6/6, grid 4/4, controles 10/10, sessão 8/8 |
| Navegador local | Largada 18/18, física RWD 11/11, bandeirada/timeout/ghost/V3 8/8 e um POST simulado de recordes por sessão |
| ML e lineage | ML3.5 19/19, ML3.6 11/11, telemetria 69/69, ML2.2 35/35, inventário ML3 41/41 |
| Build | Vite aprovado com `--configLoader native` |
| Repetibilidade | 20 hashes físicos e ordens, ticks e tempos de chegada idênticos com diagnósticos ligados e desligados |

Para reproduzir a matriz, execute no simulador com um worktree separado do checkpoint. Os JSONs guardam métricas por bot, voltas e setores, eventos e janelas de diagnóstico.

```powershell
node scripts/benchmark_gt3_bots.js current --seconds=30,60,120,180,300 --failures --repo='../worktree-f55fe10'
node scripts/benchmark_gt3_bots.js current --seconds=30,60,120,180,300 --failures
node scripts/benchmark_gt3_bots.js current --seconds=30,60,120,180,300 --plain
node scripts/benchmark_gt3_bots.js current --pack-only --seconds=180 --track=21 --trace
```

## Arquivos e limites

- `src/car.js`, `src/game.js` e `src/ui.js` separam chegada, circulação, encerramento e classificação exibida.
- `src/ai.js`, `src/ai/gt3Driver.js` e `src/ai/racePlanner.js` aplicam controle pós-chegada, mantêm o carro visível ao controlador LEGACY e usam o mesmo integrador físico.
- `server/src/online/simulation.js` aplica o ciclo no multiplayer autoritativo.
- `scripts/benchmark_gt3_bots.js`, `scripts/test_gt3_ai.js` e `scripts/test_online.js` instrumentam e verificam o comportamento.

Os circuitos avaliados carecem de rota utilizável para os boxes. A circulação no traçado é temporária, e o alvo de 60 m/s foi escolhido e validado na matriz de quatro circuitos. A validação combina sementes e condições específicas, navegador local e multiplayer local. O benchmark explora as trajetórias que o planejador consegue prever e a cobertura física medida nessas configurações.

A próxima fase proposta é avaliar aprendizado individual offline a partir de sessões determinísticas separadas por piloto, circuito, carro, versão de física e condições. As primeiras comparações devem usar o controlador aprovado como referência e medir ritmo, segurança e generalização em cenários reservados.
