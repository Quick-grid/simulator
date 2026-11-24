# Quick-grid — Fase 2.0 · treinamento autônomo offline GT3

**APROVADO.** O treinador executou e reproduziu dois experimentos completos, com 16 challengers e 146 avaliações físicas no total. Os champions de Senna e Verstappen ficaram na revisão 0. O melhor ganho solo observado na validação de Senna veio acompanhado de contato em pelotão e foi rejeitado.

## Baseline e isolamento

O trabalho foi executado em `Quick-grid-phase-2`, na branch local `codex/gt3-ai-phase-2`. O baseline veio de `f55fe10f101c0a87b2a935c70045cd9081ca0060` com os dez arquivos modificados e o relatório não rastreado da Fase 1.2.1 sobrepostos byte a byte. O snapshot contém os 11 arquivos e seus SHA-256. A checagem final conferiu todos os hashes na cópia de origem e as refs de origem e `main`.

O benchmark executado antes da implementação e a regressão posterior produziram o mesmo JSON aprovado da Fase 1.2.1. A matriz inclui os 16 pelotões oficiais de 30, 60, 120 e 180 s, quatro exploratórios de 300 s e 20 solos. Os 20 pelotões tiveram zero contatos, sobreposições ou ticks fora da pista. Seus hashes físicos coincidiram com e sem diagnóstico.

| Evidência | SHA-256 |
|---|---|
| Manifesto dos 11 arquivos da Fase 1.2.1 | `973377466a38d35e344922e63977a12611bccf5a547258830d79038adacaebd8` |
| Benchmark aprovado, replay pré-implementação e regressão pós-implementação | `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` |
| Fingerprint efetivo do ambiente de treinamento | `38a979a44a9f96ba4d0a23c9364334575dacf6ae094e19b9c6dfd63eefef22f4` |

## Política, controle e memória

A política v1 tem um `pilotId` estável e cinco dimensões de controle. A política-base usa offsets e margens zero, antecipação adicional zero e escalas de velocidade unitárias.

| Campo | Limites | Aplicação efetiva |
|---|---|---|
| `offsets` | 16 valores de −0,75 a +0,75 m | Interpolação cíclica pelo progresso normalizado da pista para formar a linha preferencial |
| `brakePreviewTicks` | 0 a 3 ticks adicionais | Amplia a leitura do perfil de velocidade, com alvo menor quando encontra um limite mais baixo adiante |
| `entrySpeedScale` | 0,97 a 1,00 | Modula a velocidade de entrada em curva dentro do envelope original |
| `exitSpeedScale` | 0,97 a 1,00 | Modula a velocidade de saída em curva dentro do envelope original |
| `safetyMarginMetres` | 0 a 0,35 m | Acrescenta reserva no acompanhamento, na borda e na verificação de trajetórias e retomadas |

O treinador injeta a política somente no bot avaliado. O RacePlanner continua validando as manobras antes dos comandos de direção, tração e freio. O benchmark usa `Car.update`, integração a 60 Hz, vácuo e resolução de colisões do jogo. O teste de aplicação alterou cada uma das cinco dimensões separadamente e obteve hashes físicos diferentes.

A base aprovada dá origem à revisão 0. Cada challenger é avaliado e registrado com a referência exata do champion. Um challenger aprovado em todos os gates pode virar a próxima revisão **offline**. Em corridas normais, a chamada de `Car.update` continua usando o controlador aprovado sem argumento de política. O jogo não consulta o diretório de treinamento.

O armazenamento Node usa `<store>/<pilotId>/<fingerprint>/`, com `champion-<revisão>.json` e `experiment-<id>.json`. Cada registro versionado tem JSON canônico e SHA-256 do conteúdo. A escrita sincroniza um arquivo temporário e o publica com link atômico sem substituir uma gravação concorrente. O histórico é encadeado pelo hash anterior. Uma revisão inválida ou com evidência danificada permite ler a última revisão íntegra e bloqueia novas promoções até inspeção. O teste também confirma que um resultado reprovado conserva o champion anterior byte por byte.

A memória local existente de corridas continua separada. O armazenamento offline reaproveita os metadados de `pilotMemory.js` e inclui versões de política, controlador, física e geometria, hashes do código efetivo e versão do Node. O experimento registra seed e configuração de cada execução, política, referência, voltas, setores, progresso, bloqueios, paradas, manobras, DNF e segurança. O DNF solo indica corrida sem bandeirada em 240 s. As janelas de pelotão registram chegadas e quantidade de carros ainda em disputa no corte.

## Busca e critérios

A busca aleatória estruturada parte do champion de cada piloto. Aplica deslocamentos de linha, ondas periódicas por trecho e ajustes individuais de frenagem, entrada, saída e margem. A semente do experimento é combinada com `pilotId` para gerar variações independentes. Cada piloto pode avaliar até oito challengers, 95 execuções e 3,8 milhões de ticks de veículo. A linha de comando aceita até dois pilotos por processo e o treinador atende todos os pilotos da grade. Quando a grade de um cenário é menor que o elenco, o slot do piloto é calculado por módulo, conservando a quantidade de carros e as condições da largada oficial.

| Partição | Configuração |
|---|---|
| Treino | Monza seco e Mônaco molhado, seeds 101 e 127 |
| Validação | Monza seco e Mônaco molhado, seeds 211 e 227. Interlagos seco em pelotão de 19 bots, 60 s, seed 503 |
| Teste final reservado | Solos em Monza seco, Mônaco molhado e Suzuka seco, seeds 307 e 331. Os 16 pelotões oficiais com seed 17 |

A classificação de segurança vem antes da pontuação de ritmo. Qualquer tick em `RUNOFF` ou `GRAVEL`, contato ou sobreposição reprova. No solo, a pontuação usa a volta lançada completa, depois da volta de largada. Treino e validação exigem ganho médio pareado de pelo menos 0,10%, perda de no máximo 0,75% em qualquer comparação e aumento máximo de 45 ticks na amplitude dos tempos por contexto. O treinador testa até dois challengers com resultado seguro e completo na validação. Só indica um vencedor se ele passar no treino e nos gates de solo e pelotão da validação.

O teste final avalia apenas o champion e o vencedor já fixado, quando houver. A perda média máxima no solo é de 0,25%, com os mesmos limites individuais e de consistência. No pelotão, a perda máxima de progresso do piloto, da mediana e do mínimo é o maior entre 15 m e 3% do valor do champion. A tolerância adicional de bloqueio contínuo é de 120 ticks. Perder uma chegada da referência ou aumentar a quantidade de carros sem bandeirada no corte também reprova. Uma reprovação final veta a promoção e encerra a rodada.

## Primeiro experimento

Node 24.11.1, semente de busca 20261111, dois champions iniciais e oito challengers por piloto. Cada piloto usou 73 avaliações. Foram 2.096.168 ticks de veículo para Senna e 2.096.325 para Verstappen. O melhor ganho no treino foi de −0,057% para ambos. Quatro challengers chegaram à validação para medir seu desempenho independente.

| Piloto e política | Monza seco, volta lançada média | Mônaco molhado, volta lançada média | Ganho solo de validação | Pelotão de Interlagos |
|---|---:|---:|---:|---|
| Senna · champion 0 | 82,575 s | 81,242 s | Referência | 0 contatos / 0 sobreposições / 0 ticks fora |
| Senna · `16745cd3` | 82,642 s | 81,350 s | −0,111% | Sem incidentes. Progresso mínimo do pelotão de 2.692 para 2.569 m, abaixo do gate |
| Senna · `6587f448` | 82,617 s | 80,892 s | +0,191% | Rejeitado por 1 contato e 1 sobreposição. Fechamento de 6,045 m/s e penetração de 0,002 m |
| Verstappen · champion 0 | 82,575 s | 81,242 s | Referência | 0 contatos / 0 sobreposições / 0 ticks fora |
| Verstappen · `ef14d6b0` | 82,642 s | 81,350 s | −0,111% | Passou no pelotão. Reprovado no solo |
| Verstappen · `c408744f` | 82,625 s | 81,167 s | +0,015% | Passou no pelotão. Ganho solo abaixo de 0,10% |

O teste final teve apenas os champions como referência, pois nenhum challenger passou pelos gates anteriores. Cada champion fez 22 avaliações com zero incidentes e zero DNF nos seis solos. As voltas lançadas médias do teste final foram 82,550 s em Monza, 81,733 s em Mônaco e 87,483 s em Suzuka. Os hashes dos 16 pelotões coincidiram com os da Fase 1.2.1.

O controle negativo separado aplicou +0,75 m de offset em Interlagos seco, 19 bots, 60 s e seed 503. A referência foi limpa. O challenger gerou quatro contatos e 22 sobreposições, com fechamento máximo de 19,428 m/s e penetração de 0,179 m. O comparador retornou `safety`.

| Piloto | ID de experimento | SHA-256 canônico do resultado, conferido no replay |
|---|---|---|
| Senna | `133e5c280d04713daf1ffd08c478cbc3e99c40a70f223a3ce3b8f491e0f3eef0` | `7324e6441396aa1857d715b2c29ae245e995285f03bd677f1cc002e2ab3bb9ed` |
| Verstappen | `7ea2f7f4a896e0206f3d3b67bf264a91950e3c5fa6f25fafec3313f8c740bab2` | `a3d0f9cc654f96b5bdf99b7596486395d1e7a370946fdb0250cffb66fdba0c74` |

## Reproduzir e verificar

Execute no worktree `Quick-grid-phase-2`. Os artefatos desta execução estão em `../Quick-grid-validation/gt3-phase-2-0`, com os registros completos em `store`.

```powershell
npm.cmd run train:ai:gt3 -- --store=../Quick-grid-validation/gt3-phase-2-0/store --pilots=senna,verstappen --seed=20261111 --candidates=8
npm.cmd run train:ai:gt3 -- --store=../Quick-grid-validation/gt3-phase-2-0/store --pilots=senna --replay=133e5c280d04713daf1ffd08c478cbc3e99c40a70f223a3ce3b8f491e0f3eef0
npm.cmd run train:ai:gt3 -- --store=../Quick-grid-validation/gt3-phase-2-0/store --pilots=verstappen --replay=7ea2f7f4a896e0206f3d3b67bf264a91950e3c5fa6f25fafec3313f8c740bab2
npm.cmd run test:ai:gt3:training
node scripts/benchmark_gt3_bots.js current --seconds=30,60,120,180,300 --failures
```

| Verificação | Resultado |
|---|---|
| Treinador | 10/10. Identidade, versão, integridade, concorrência, recuperação, seeds, cinco dimensões físicas, gates, isolamento e V3 |
| Controlador e multiplayer | GT3 19/19, multiplayer 19/19 incluindo WebSocket local |
| Física | Vácuo 7/7, boost e cascalho 15/15, tração 6/6, recuperação 4/4, grid 4/4 |
| Telemetria e lineage | V2 69/69, ML3.5 19/19, ML3.6 11/11, ML2.2 35/35, inventário ML3 41/41 |
| Build | Vite aprovado com `--configLoader native` |

Foram usadas as suítes diretas pertinentes. Os manifests históricos e o contrato humano V3 permanecem byte a byte com a base. Os SHA-256 dos manifests de runtime e aceito foram recalculados e conferem. O teste de isolamento executou um bot experimental e confirmou zero amostras no coletor humano V3.

## Arquivos e limites

- `src/ai/pilotPolicy.js` define política, validação e interpolação. `src/ai.js`, `src/ai/gt3Driver.js` e `src/ai/racePlanner.js` aplicam a política explícita. `src/ai/pilotMemory.js` fornece metadados compartilhados.
- `scripts/benchmark_gt3_bots.js` expõe o mesmo simulador determinístico ao treinador. `scripts/gt3_training.js`, `scripts/gt3_training_store.js` e `scripts/train_gt3_pilots.js` implementam busca, avaliação, memória e CLI.
- `scripts/test_gt3_training.js` cobre os gates e a integração. `package.json` expõe os comandos. Este relatório documenta os experimentos.

A amostra é pequena e os limiares são gates operacionais. O teste final desta rodada documenta a referência em seeds e circuito reservados. A generalização de um challenger segue sem evidência nesta rodada, pois nenhum foi elegível para o teste final. O caminho de promoção e recuperação foi verificado com resultados controlados nos testes. O formato de arquivo depende de um volume local com suporte a hard links. Mudanças no código efetivo ou no runtime geram um novo namespace de treinamento.
