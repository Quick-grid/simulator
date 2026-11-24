# Quick-grid — Fase 2.1 · busca adaptativa e avaliação progressiva GT3

**APROVADO para treinamento offline.** A busca adaptativa produziu candidatos mais competitivos em algumas condições e ampliou a quantidade de candidatos aptos à validação. Usou mais avaliações e CPU com o mesmo limite de propostas. Os champions de Senna e Verstappen seguem na revisão 0. Nenhum challenger passou pelos gates de treino e validação necessários para acessar o teste final reservado.

## Preservação

O trabalho ficou na branch local `codex/gt3-ai-phase-2`, em `Quick-grid-phase-2`, com HEAD `f55fe10` e `main` em `cdf21e8`. O snapshot preserva os 19 arquivos locais da Fase 2.0 e 19 artefatos, incluindo o snapshot da Fase 1.2.1, os champions e os experimentos. O SHA-256 do manifesto é `cd5d8603d09245e73525aeb77df10c8d17196b05639cd1578c29ee8d45b70de4`.

Antes da implementação, os replays de Senna e Verstappen confirmaram os resultados canônicos `7324e6441396aa1857d715b2c29ae245e995285f03bd677f1cc002e2ab3bb9ed` e `a3d0f9cc654f96b5bdf99b7596486395d1e7a370946fdb0250cffb66fdba0c74`. A instrumentação também reproduziu os hashes físicos de cada candidato e referência nas execuções de treino e validação que foram inspecionadas.

## Diagnóstico da Fase 2.0

`diagnosis.json` registra os deltas de política dos 16 challengers, os tempos pareados por volta e checkpoint, as médias dos comandos e as decisões táticas ao redor do contato. As medições abaixo são da volta lançada. Os números dos setores se referem ao checkpoint de encerramento registrado pelo simulador.

| Alteração anterior | Evidência física e efeito em setores |
|---|---|
| Deslocamentos uniformes da linha | Senna `b1662727` ganhou 18 ticks até o checkpoint 7 e perdeu 57 até o 6 em Mônaco, seed 101. Perdeu 54 ticks na volta. No conjunto de treino, a média de esterço absoluto subiu 0,0039 |
| Linha periódica de Senna `6587f448` | Os 16 pontos variaram entre −0,4008 m e +0,4008 m. No treino, perdeu 3, 3, 3 e 12 ticks nas quatro voltas lançadas. Em Mônaco, seed 101, ganhou 18 ticks no checkpoint 10 e perdeu 35 no 11 |
| Antecipação de freio de 1,25 tick | Perdeu 0,798% no treino de ambos. Em Mônaco, seed 101, perdeu 124 ticks na volta, com +59 no checkpoint 6 e −16 no 7. O alvo médio nas quatro sessões caiu 0,234 m/s |
| Escala de entrada de 0,988 | Perdeu 0,057% no treino de ambos. Em Mônaco, seed 101, ganhou 42 ticks no checkpoint 6 e perdeu 44 no 7. A variação média de alvo foi de −0,008 m/s, com efeito localizado na volta |
| Escala de saída de 0,988 | Perdeu 0,127% no treino. Em Mônaco, seed 127, a volta teve delta zero com −39 ticks no checkpoint 11 e +30 no 7 |
| Margem adicional de 0,16 m | A volta de Monza ficou igual nas duas seeds, apesar dos hashes físicos diferentes. Em Mônaco, perdeu 11 e 36 ticks. O efeito quase nulo no tempo é específico de Monza nesses pares |
| Linha periódica de Verstappen `c408744f` | Ganhou 0,015% na validação da Fase 2.0, abaixo do gate de 0,10%. No treino, perdeu 2, 3, 11 e 6 ticks nas quatro voltas |

O único parâmetro alterado em `6587f448` foi a linha de Senna, slot 0. O contato foi reproduzido em Interlagos seco, seed 503, no tick 1661, entre os slots 2 e 4. No challenger, no tick 1631, o slot 4 ainda vinha a 47,43 m/s em `yield`, com alvo zero. Na referência, vinha a 19,92 m/s, com alvo 11,64 m/s. Os slots 2 e 4 já estavam sob freio total desde os ticks 1638 e 1624, respectivamente, e chegaram ao tick do contato a 0,52 e 22,97 m/s. O fechamento na normal foi de 6,045 m/s, com penetração de 0,001785 m. Na referência, o slot 2 já executava `rejoin` e o slot 4 seguia em `follow` no mesmo tick. Esse par controlado atribui o incidente à mudança de política e mostra a aproximação que precedeu o contato. O registro cobre 90 ticks anteriores, portanto não estabelece toda a cadeia de interações desde a largada.

A experiência fatorial isolou linha, antecipação de freio e escala de saída em Monza e Mônaco, seed 101. Em Mônaco, a linha isolada custou 3 ticks e o freio 124. Juntos custaram 26, uma interação de −101 ticks frente à soma dos efeitos isolados. Freio com saída teve interação de −57 ticks. Em Monza, as interações pareadas variaram de −2 a +1 tick. A lógica do controlador ajuda a explicar a dependência. A antecipação muda o ponto consultado no perfil, e esse ponto também participa da escolha da escala de entrada ou saída. A trajetória real muda a posição e a margem de raio usadas pelo envelope. Esses efeitos foram medidos apenas nos pares indicados.

## Arquitetura e critérios

A busca coordenada adaptativa altera um campo por proposta, ou um único nó entre os 16 offsets. Ela prioriza famílias pouco visitadas, testa o sentido permitido e evita repetir o hash de uma política. Um candidato que passe pela avaliação de treino e melhore a âncora em pelo menos 0,005% vira a referência local da busca. A amplitude cresce 15% após aceitação e diminui 28% após rejeição, dentro dos limites predefinidos. Após seis propostas sem melhorar o melhor valor observado, a busca reinicia a amplitude em 75% da inicial e alterna entre o champion e uma âncora competitiva já observada. A aceitação como âncora só altera a busca daquela rodada.

| Estágio | Configuração e gate |
|---|---|
| A · Validade | Versão, piloto, formato e parâmetros finitos dentro dos limites físicos existentes |
| B · Segurança solo curta | Monza seco e Mônaco molhado, seed 101, 35 s. Cada tick verifica estado finito. Um incidente elimina o candidato |
| C · Desempenho solo | Duas voltas em Monza seco e Mônaco molhado, seeds 101 e 127. Para prosseguir, exige voltas lançadas completas e seguras, perda média de até 0,25%, perda por par de até 0,75% e aumento de amplitude de até 45 ticks |
| D · Segurança em pelotão | Interlagos seco com 19 bots, seed 101, e Monza seco com 10 bots, seed 127, ambos por 60 s. Segurança e tolerâncias de progresso, bloqueio e chegada da Fase 2.0 |
| E · Validação independente | Até três candidatos aptos em D. Monza seco e Mônaco molhado, seeds 211 e 227, e Interlagos seco com 19 bots, seed 503, por 60 s |
| F · Teste final reservado | Um candidato fixado em E e seu champion. Mantém os 16 pelotões oficiais e os seis solos reservados anteriores. Acrescenta Spa seco, seed 401, e Suzuka molhado, seed 419 |

O limite de **0,10%** continua obrigatório tanto no treino completo quanto na validação para selecionar uma política. A triagem mais permissiva de C permite medir candidatos próximos ao champion. A segurança vem antes do ritmo, com veto por contato, sobreposição, saída de pista ou estado não finito. No pelotão, a perda admissível do progresso individual, mínimo ou mediano continua no maior entre 15 m e 3%, e a tolerância adicional de bloqueio contínuo continua em 120 ticks. Uma chegada da referência perdida ou um aumento no número de carros sem bandeirada no corte também veta. Em F, permanece o limite de perda média de 0,25% no solo da Fase 2.0, que serve como teste de não regressão em condições novas. Uma falha de F encerra a rodada.

As comparações usam os mesmos parâmetros de simulação para champion e challenger, variando apenas a política do piloto alvo. A busca recebe resultados dos estágios B, C e D. As seeds de E e F são disjuntas entre si e em relação às de busca. O teste final fica fechado até a seleção. O RacePlanner continua controlando as manobras. Esta rodada usa a política v1 geral com offsets normalizados ao longo do circuito.

Os limites padrão por piloto são 16 candidatos, 250 avaliações, 7 milhões de ticks de veículo, 420 s de parede, 256 MiB de heap e 3.072 KiB de evidência serializada. O CLI permite ajustar esses limites e a janela curta de 20 a 45 s. Os cenários completos conservam suas durações. As checagens de parede e heap acontecem entre avaliações. A estimativa de ticks do próximo cenário é verificada antes de executá-lo. Os tempos de CPU e parede ficam no resumo, fora do hash canônico.

## Experimentos reais

Os três braços começaram nas revisões 0 arquivadas da Fase 2.0, em cópias independentes do mesmo armazenamento e com semente de busca 20261111. O braço estruturado usou o gerador original sob os mesmos estágios e limites do braço adaptativo de oito propostas. O braço adaptativo de 16 repetiu exatamente o prefixo de oito de cada piloto.

| Estratégia | Propostas por piloto | Avaliações físicas, dois pilotos | Ticks de veículo | CPU total | Aptos após D | Validados em E |
|---|---:|---:|---:|---:|---:|---:|
| Estruturada da Fase 2.0 | 8 | 153 | 2.368.998 | 45,86 s | 3 | 3 |
| Adaptativa, comparação pareada | 8 | 180 | 3.318.204 | 70,56 s | 7 | 6 |
| Adaptativa, rodada ampliada | 16 | 302 | 5.373.247 | 110,38 s | 15 | 6 |

Com oito propostas, a adaptativa aumentou o número de candidatos aptos em D de três para sete. Os ticks por candidato apto em D caíram de aproximadamente 790 mil para 474 mil, enquanto o custo total subiu cerca de 40% em ticks e 54% em CPU. Nenhuma política desses dois braços atingiu o ganho de treino de 0,10% com D aprovado. A evidência sustenta maior rendimento para o gate de treino em pelotão, com custo total maior e nenhuma promoção.

| Piloto na rodada de 16 | A/B eliminados | C eliminados | D eliminados | Aptos após D | Passaram o ganho de treino e D | E avaliados | F selecionados |
|---|---:|---:|---:|---:|---:|---:|---:|
| Senna | 0 | 2 | 5 | 9 | 0 | 3 | 0 |
| Verstappen | 0 | 3 | 7 | 6 | 2 | 3 | 0 |

Em D, os challengers de Senna somaram três contatos e 14 sobreposições. Os de Verstappen tiveram um contato, 767 sobreposições por par/tick e 34 ticks fora. Em E, o único incidente da rodada ampliada ocorreu com `dfbe7029`. Os dados completos incluem posição do piloto, mínimo e mediana do pelotão, ultrapassagens concluídas e abortadas, tempo em acompanhamento, ritmo sob limitação por tráfego, duração de bloqueios, intensidade de contato e chegadas. Em janelas que terminam antes da bandeirada, o resultado de DNF em pelotão é indeterminado. O campo `unfinished` registra o corte. No solo, DNF significa que o piloto não concluiu as duas voltas em 240 s.

| Candidato da rodada ampliada | Ganho no treino | Ganho solo em E | Pelotão em E e decisão |
|---|---:|---:|---|
| Senna `88fc456f` | −0,051% | +0,036% | Seguro. Ganho abaixo do gate |
| Senna `f8bbbf4b` | −0,117% | +0,114% | Seguro. Gate de treino reprovado |
| Senna `10da6f85` | −0,118% | −0,284% | Progresso mínimo caiu de 2.692 para 1.769 m e o maior bloqueio do pelotão subiu de 2,93 para 24,57 s |
| Verstappen `dfbe7029` | +0,169% | +0,241% | 1 contato e 7 sobreposições, fechamento de 5,354 m/s. Vetado |
| Verstappen `e4718f9b` | +0,164% | +0,027% | Seguro. Ganho em validação abaixo do gate |
| Verstappen `eff77d2b` | +0,031% | −0,129% | Seguro. Ganho abaixo do gate |

`dfbe7029` acumulou offsets de −0,0994 m e +0,12 m nos nós 8 e 14 e +0,036 m de margem em três propostas de um campo. Em E, os ganhos em ticks nos pares de Monza foram 1 e 1. Em Mônaco, 20 e 25. No pelotão, o progresso de Verstappen caiu de 2.877 para 2.739 m, o bloqueio contínuo dele subiu de 52 para 201 ticks e o ritmo sob limitação de tráfego caiu de 45,02 para 33,50 m/s. O contato aconteceu no tick 2028, slots 1 e 17. Com margem de 0,0774 m e os mesmos offsets, `e4718f9b` completou E sem incidentes e atingiu 49,35 m/s sob limitação de tráfego. O desempenho de volta não se repetiu no mesmo nível.

## Evidência, testes e reprodução

| Evidência | SHA-256 |
|---|---|
| Benchmark aprovado da Fase 1.2.1 e reproduções anterior e posterior | `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` |
| Diagnóstico da Fase 2.0 | `9d5bb910606a236dca005fea06ef05820e09812cab80286cc4464fc0285b9359` |
| Ambiente físico da Fase 2.0 | `38a979a44a9f96ba4d0a23c9364334575dacf6ae094e19b9c6dfd63eefef22f4` |
| Protocolo da Fase 2.1 | `96c7389c287dd3d463c46896c03d04a365e29f4f59ecf5a978ccc58587ad941d` |
| Resultado adaptativo de Senna, 16 propostas | `ea0a4265ab77441b65e3eb46f7649134141721069fd4c0781a032693eee7c74b` |
| Resultado adaptativo de Verstappen, 16 propostas | `419b5832014d12e5018dd018dce5d317557e02fbe46da30470850a7ad2b301d1` |
| Bundle JavaScript da Fase 2.0 e da Fase 2.1 | `f4d91ee3122197c667ef68f7570b7109dd9869196f49d2a96aa0e07febc45151` |

Os dois replays da rodada ampliada retornaram `identical` com os SHA-256 acima.

Os 16 pelotões oficiais, quatro exploratórios e 20 solos reproduziram o JSON aprovado byte por byte com treinamento desativado. Passaram 7/7 testes novos, 10/10 do treinador original, 19/19 de GT3, 19/19 de multiplayer, física de vácuo, boost, cascalho, tração, drift e grid, ML3.5 19/19, ML3.6 11/11, lineage 35/35 e build Vite. Os testes da seleção exercitam promoção, persistência e veto no teste final com resultados controlados. O teste físico de instrumentação reproduz o hash e o contato entre slots alheios ao piloto avaliado.

Os resultados e snapshots estão em `../Quick-grid-validation/gt3-phase-2-1`. O comando antigo de treino e replay continua disponível. Para repetir a comparação, use diretórios separados, iniciados com os mesmos champions da Fase 2.0.

```powershell
npm.cmd run train:ai:gt3:adaptive -- --store=../Quick-grid-validation/gt3-phase-2-1/store-structured-8 --strategy=structured --candidates=8
npm.cmd run train:ai:gt3:adaptive -- --store=../Quick-grid-validation/gt3-phase-2-1/store-adaptive-8 --strategy=adaptive --candidates=8
npm.cmd run train:ai:gt3:adaptive -- --store=../Quick-grid-validation/gt3-phase-2-1/store-adaptive-16 --strategy=adaptive --candidates=16
npm.cmd run train:ai:gt3:adaptive -- --store=../Quick-grid-validation/gt3-phase-2-1/store-adaptive-16 --pilots=senna --replay=f6b070fd93380dbb0317c0943c4c743203dd953f48def38c9becd65ff61d3001
npm.cmd run train:ai:gt3:adaptive -- --store=../Quick-grid-validation/gt3-phase-2-1/store-adaptive-16 --pilots=verstappen --replay=be4acc41eef70e95661b1e8ca990761e79d4043797a2c89ff24337645829fd20
npm.cmd run test:ai:gt3:adaptive
node scripts/diagnose_gt3_phase_2_0.js ../Quick-grid-validation/gt3-phase-2-1/phase-2-0
node scripts/benchmark_gt3_bots.js current --seconds=30,60,120,180,300 --failures
```

## Arquivos e limites

- `scripts/gt3_adaptive_search.js` implementa as perturbações, amplitudes e reinícios.
- `scripts/gt3_progressive_trials.js` observa o simulador da Fase 2.0 e registra comandos, setores, segurança e racecraft.
- `scripts/gt3_progressive_training.js` controla partições, limites, estágios, seleção e teste reservado.
- `scripts/train_gt3_adaptive.js` expõe o CLI e o replay, reutilizando a memória transacional da Fase 2.0.
- `scripts/diagnose_gt3_phase_2_0.js` reproduz e analisa as medições da Fase 2.0.
- `scripts/test_gt3_adaptive.js`, `package.json` e este relatório documentam e verificam a integração.

O espaço de busca e a amostra de dois pilotos são limitados. A seed 503 já tinha histórico de validação e serviu para diagnosticar a Fase 2.0. Ela fica fora do feedback do otimizador. As configurações novas de F ficaram reservadas e não há evidência de generalização final de challengers nesta rodada. Os limites de heap e duração são verificados por avaliação e não medem o uso total de memória do processo. Os scripts novos atuam no Node e o pacote do jogo manteve o mesmo hash de build da Fase 2.0.
