# Quick-grid — Fase 3.5.1 · otimização e recuperação de ritmo

## Preservação

A área de origem é `Quick-grid-phase-3-5`, branch `codex/gt3-physics-v2-phase-3-5`. A implementação usa o worktree isolado `Quick-grid-phase-3-5-1` e a branch `codex/gt3-physics-v2-phase-3-5-1`. O HEAD é `f55fe10f101c0a87b2a935c70045cd9081ca0060` e `main` está em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`.

O snapshot preservou 77 arquivos locais e registrou hashes de 126 artefatos anteriores. SHA-256 do manifesto `9aba2f63c4ef8340d2fc935b2901d440d5dec54acc4ac49478f405db43b7d65d`. Antes de modificar o planejador, os 53 testes passaram, o benchmark de Spa reproduziu todos os hashes da Fase 3.5 e foram capturados perfis nativos de CPU e alocação.

As três configurações usam os mesmos circuitos, sementes, grids, condições, parâmetros físicos e durações. A seleciona o fallback da Fase 3.5, B usa a classe original da Fase 3.5 e C usa o planejador otimizado. A classe B foi preservada em seu arquivo original.

## Critérios prévios

`docs/gt3_physics_v2_phase_3_5_1_criteria.json` fixa as metas antes da otimização e dos experimentos principais. Com 20 carros e previsões ativas, C deve ficar em até 104,835 ms de CPU/s simulado e em até 50% do custo de B reexecutado. A perda de progresso mediano em Spa seca aos 30 s deve ser de até 5% frente a A. A referência competitiva são as 12 passagens mantidas em pelotões heterogêneos.

Os cenários de corrida limpa exigem zero contatos, sobreposições, saídas e saltos de projeção. O limiar de bloqueio contínuo é de 3 s. A passagem exige folga de 7,6 m entre centros, mantida por um segundo. Os checkpoints históricos são 30, 60, 120, 180 e 300 s. As corridas estendidas usam 360 s, com resultado de chegada apresentado separadamente.

## Perfil anterior à otimização

`baseline-B.cpuprofile` e `baseline-B.heapprofile` foram capturados com Node.js 24.11.1, usando `--cpu-prof`, intervalo de 500 µs e amostragem de heap de 32 KiB. A instrumentação nativa interfere no custo observado, portanto o teste das metas usa a matriz de repetições sem esse profiler.

O tempo amostrado teve como maiores consumidores a avaliação `opportunity`, a projeção da geometria, interpolação de torque, cálculo de aceleração disponível, limite de velocidade da rota e construção das caixas por varredura. O perfil apontou repetição das mesmas trajetórias dos rivais entre os lados candidatos e entre pilotos do mesmo tick, além de quatro projeções de material a cada amostra de trajetória.

A medição com `node:perf_hooks` registra preparação, seleção de tráfego, planejamento, construção da trajetória própria, previsão de adversários, conflitos, viabilidade, segurança imediata, controle lateral, controle longitudinal e instrumentação. O perfil do mundo registra superfícies, forças, detecção e resolução. A serialização de saída e a cópia do snapshot têm medições próprias fora da janela da simulação. Os tempos dos estágios são inclusivos e podem conter outros estágios, por isso sua soma não representa o total.

Tempo próprio amostrado no perfil nativo B (inclui overhead de profiling):

| Função | Arquivo | ms amostrados |
| --- | --- | --- |
| opportunity | gt3V2Racecraft.js | 6725.63 |
| engineTorqueAtRpm | v2Forces.js | 2707.38 |
| project | v2TrackGeometry.js | 2577.72 |
| availableV2Acceleration | gt3V2Racecraft.js | 2338.16 |
| speedAt | gt3V2Driver.js | 1810.18 |
| (garbage collector) |  | 1268.87 |
| sweptBox | gt3V2Racecraft.js | 1239.91 |
| project | v2TrackGeometry.js | 1202.49 |
| carCollider | v2CollisionGeometry.js | 764.28 |
| update | gt3V2Racecraft.js | 676.07 |
| substep | v2Vehicle.js | 642.13 |
| (anonymous) | v2Vehicle.js | 553.61 |

Detalhamento com 20 carros, diagnóstico desligado: mediana de três repetições, janela de 12 s. As colunas mostram chamadas / ms acumulados / µs por chamada; os estágios são inclusivos. Todos os tamanhos e métodos geométricos estão em `timing-details-refined-final.json`.

| Estágio | A: chamadas / ms / µs | B: chamadas / ms / µs | C: chamadas / ms / µs |
| --- | --- | --- | --- |
| observation | 720 / 42.67 / 59.26 | 720 / 41.48 / 57.61 | 720 / 43.44 / 60.33 |
| preparation | 720 / 1.99 / 2.76 | 720 / 2.59 / 3.60 | 720 / 2.23 / 3.10 |
| traffic | 28800 / 25.81 / 0.90 | 28800 / 27.03 / 0.94 | 28800 / 29.03 / 1.01 |
| planner | 2400 / 6.07 / 2.53 | 2400 / 3379.82 / 1408.26 | 2400 / 871.31 / 363.05 |
| control | 14400 / 20.06 / 1.39 | 14400 / 21.44 / 1.49 | 14400 / 21.36 / 1.48 |
| instrumentation | 14400 / 6.09 / 0.42 | 14400 / 7.81 / 0.54 | 14400 / 6.98 / 0.49 |
| ownTrajectory | 0 / 0.00 / 0.00 | 0 / 0.00 / 0.00 | 113640 / 190.82 / 1.68 |
| opponentPrediction | 0 / 0.00 / 0.00 | 0 / 0.00 / 0.00 | 136980 / 243.34 / 1.78 |
| conflicts | 0 / 0.00 / 0.00 | 0 / 0.00 / 0.00 | 227280 / 315.53 / 1.39 |
| physicalFeasibility | 0 / 0.00 / 0.00 | 0 / 0.00 / 0.00 | 227280 / 18.65 / 0.08 |
| longitudinalControl | 14400 / 2.53 / 0.18 | 14400 / 3.02 / 0.21 | 14400 / 2.74 / 0.19 |
| lateralControl | 14400 / 13.55 / 0.94 | 14400 / 13.93 / 0.97 | 14400 / 14.44 / 1.00 |
| safety | 14400 / 1.19 / 0.08 | 14400 / 5.48 / 0.38 | 14400 / 5.72 / 0.40 |

| Mundo físico: ms/12 s | A | B | C |
| --- | --- | --- | --- |
| surface | 213.22 | 191.00 | 206.81 |
| forces | 229.45 | 208.22 | 226.27 |
| detection | 75.48 | 71.82 | 74.39 |
| resolution | 0.00 | 0.00 | 0.00 |
| instrumentation | 0.00 | 0.00 | 0.00 |


## Estruturas de dados e algoritmo

`V2PredictionFrame` representa a observação imutável do início de um tick. As trajetórias longitudinais são calculadas sob demanda, em intervalos de 0,2 s, até 12 s. O identificador do piloto, o orçamento de frenagem, o teto de velocidade e o papel de trajetória própria ou adversária identificam cada caminho. As amostras guardam centro, direção, seno, cosseno e curvatura.

Os candidatos reutilizam essas amostras. Rivais que estão acelerando usam a estimativa do trem de força preservada da Fase 3.5. Quando o teto de velocidade já foi alcançado, o cálculo de torque positivo é dispensado porque a integração solicita aceleração nula ou negativa. A broad phase calcula distância no mundo e deslocamento relativo antes de construir caixas orientadas. A narrow phase conserva SAT, varredura, margens de conflito e tolerâncias de barreira. O refinamento final acrescenta uma triagem conservadora antes de construir qualquer caixa. Se D limita o deslocamento lateral do rival, sua viagem entre amostras é limitada pela viagem da linha central mais 2D. Pela desigualdade triangular, pares cuja distância até o centro previsto supera R + viagemPrópria + viagemCentralDoRival + 3D podem ser descartados antes da broad phase original. R mantém o alcance original e uma folga numérica positiva evita exclusão por arredondamento. Os pares restantes passam pelos mesmos testes exatos.

As caixas do próprio carro e as caixas por varredura são construídas somente quando há um par próximo ou uma barreira. O alcance estático das rodas é pré-calculado por piloto. A consulta de asfalto certificado dispensa temporizadores quando o profiling está desligado. Essas mudanças eliminam trabalho e alocações e preservam o resultado físico da avaliação.

Na versão 1 da geometria física V2, o asfalto ocupa a faixa central contínua. Se todos os contatos de roda estiverem dentro do limite conservador `min(larguras) − 0,25 m` a partir de um ponto conhecido da linha central, o material é comprovadamente asfalto. O teste usa o alcance máximo das rodas e a posição lateral. Para amostras próximas da borda, o planejador consulta os quatro pontos no amostrador físico original. O integrador continua consultando suas superfícies normalmente.

A seleção de rivais mantém o alcance anterior e acrescenta veículos com fechamento rápido dentro do horizonte e carros próximos no mundo em trechos paralelos ou hairpins. Distância longitudinal, velocidade relativa e proximidade espacial participam da seleção. A ordem de avaliação é estável por piloto.

## Cache e invalidação

A validade do frame termina no próximo tick físico. Cada observação usada no frame é congelada. Um novo tick fornece posições, velocidades, acelerações, intenções e aderência atuais. O teste de identidade da observação e os campos relevantes dos rivais impedem reutilizar o frame diante de uma observação diferente.

Mudanças no orçamento de frenagem ou no teto selecionam outra trajetória. A curva e a posição são derivadas do novo estado longitudinal. As intenções laterais são aplicadas ao construir o corredor do candidato. Recuperação fora do tick estratégico utiliza um frame novo quando a observação atual difere da armazenada. As verificações de segurança a 60 Hz continuam usando o estado atual, independentemente do cache estratégico.

O cache armazena amostras do modelo de movimento. Aprovações de ultrapassagem e restrições de segurança são reavaliadas. Seu ciclo de vida independe do tempo de parede, da frequência de renderização e da presença de diagnóstico.


| Carros C | Frames | Hits | Misses | Hits % |
| --- | --- | --- | --- | --- |
| 1 | 120 | 0 | 0 | 0.00 |
| 2 | 120 | 0 | 0 | 0.00 |
| 4 | 120 | 33991 | 196 | 99.43 |
| 10 | 120 | 880167 | 1781 | 99.80 |
| 20 | 120 | 3013501 | 4177 | 99.86 |

Hits/misses são acessos às amostras, não aprovações de manobra. O primeiro acesso pode preencher várias amostras. Com um carro não há oportunidades de tráfego nessa janela. A segurança imediata permanece em 60 Hz e a estratégia em 10 Hz.


## Diagnóstico e recuperação de ritmo em Spa

A primeira diferença de comando entre A e B foi no tick 402, piloto 02, em progresso de 115,532 m e velocidade de 36,157 m/s. Ambos tinham alvo longitudinal de 35,732 m/s e folga de 29,590 m. A iniciou preparação lateral para −1,947 m, enquanto B permaneceu em −1,148 m. A diferença inicial foi lateral. Nos 36.000 registros de B dos primeiros 30 s, somente 78 ticks foram limitados por antecipação remota. Não houve amostra com pista livre, teto superior à velocidade e acelerador ocioso pelo critério do diagnóstico.

Os grids alternados começam aproximadamente em ±1,1 m. O controlador considera veículos adjacentes dentro da soma dos contornos e margem de 0,43 m. Essa formação cria acompanhamento entre as duas filas. Quando o campo observado tem o mesmo perfil fixo de ritmo e falta uma passagem longitudinal aprovada, C pode preparar uma separação lateral de ±1,7 m, depois de validar geometria, aderência, rivais e barreiras com o candidato existente.

A faixa escolhida passa a ser a preferência estável do piloto. Essa persistência remove a alternância entre posicionar e retornar à preferência anterior. Em campos com perfis de ritmo diferentes, o sistema conserva a preparação de ultrapassagem do planejador B. O reposicionamento aplica direção normal e mantém o mesmo controle de frenagem e aceleração.


| Modo | Mediana 30 s (m) | Mínimo 30 s (m) | Máx. bloqueio contínuo na corrida (s) | Última chegada (s) |
| --- | --- | --- | --- | --- |
| A | 467.12 | 362.39 | 1.55 | 265.96 |
| B | 381.27 | 322.40 | 1.55 | 275.30 |
| C | 506.43 | 373.60 | 1.55 | 262.37 |

C supera A em 8,41% no progresso mediano aos 30 s; B ficava 18,38% abaixo. A potência, aderência e parâmetros da física são idênticos entre os modos. Os registros por piloto/tick estão em `spa-A-diagnosis.json`, `spa-B-diagnosis.json` e `spa-C-diagnosis-final.json`.

Checkpoints históricos: cada célula é mediana / mínimo em metros. Os dados completos por piloto, velocidades, limitações, estados e manobras estão em `comparison-refined-final.json`.

| Circuito / s | A (m) | B (m) | C (m) |
| --- | --- | --- | --- |
| Interlagos-10-dry / 30 | 569.39 / 525.92 | 540.89 / 492.82 | 596.60 / 562.90 |
| Interlagos-10-dry / 60 | 1512.39 / 1473.70 | 1474.17 / 1416.97 | 1549.50 / 1500.36 |
| Interlagos-10-dry / 120 | 2819.86 / 2765.73 | 2781.84 / 2698.53 | 2837.18 / 2818.36 |
| Interlagos-10-dry / 180 | 4560.49 / 4315.78 | 4450.57 / 4137.69 | 4583.82 / 4466.50 |
| Interlagos-10-dry / 300 | 7086.79 / 6988.59 | 7071.10 / 6938.93 | 7087.42 / 7017.39 |
| Monza-10-wet / 30 | 682.70 / 669.20 | 664.76 / 640.63 | 690.42 / 686.04 |
| Monza-10-wet / 60 | 1461.92 / 1318.46 | 1418.56 / 1220.28 | 1529.29 / 1401.14 |
| Monza-10-wet / 120 | 2962.24 / 2755.41 | 2843.88 / 2663.23 | 3020.71 / 2826.87 |
| Monza-10-wet / 180 | 4902.51 / 4775.04 | 4833.79 / 4525.61 | 4935.65 / 4856.02 |
| Monza-10-wet / 300 | 8036.72 / 7823.77 | 7993.57 / 7772.80 | 8038.34 / 7838.50 |
| Monaco-20-wet / 30 | 340.59 / 236.64 | 315.92 / 231.45 | 349.50 / 280.74 |
| Monaco-20-wet / 60 | 633.80 / 554.23 | 617.60 / 534.81 | 665.47 / 569.19 |
| Monaco-20-wet / 120 | 1797.50 / 1646.85 | 1744.84 / 1564.80 | 1845.33 / 1681.21 |
| Monaco-20-wet / 180 | 2848.68 / 2606.43 | 2743.31 / 2384.86 | 2925.67 / 2717.58 |
| Monaco-20-wet / 300 | 4747.81 / 4577.73 | 4691.70 / 4425.54 | 4755.67 / 4596.86 |
| Spa-20-dry / 30 | 467.12 / 362.39 | 381.27 / 322.40 | 506.43 / 373.60 |
| Spa-20-dry / 60 | 1508.31 / 1196.74 | 1365.91 / 1069.11 | 1553.21 / 1249.61 |
| Spa-20-dry / 120 | 3209.49 / 3056.69 | 3087.61 / 2909.52 | 3232.91 / 3081.52 |
| Spa-20-dry / 180 | 4883.68 / 4670.05 | 4751.12 / 4500.10 | 4914.88 / 4716.94 |
| Spa-20-dry / 300 | 8232.77 / 7896.55 | 8123.23 / 7676.13 | 8339.86 / 8131.88 |


## Segurança e resultados competitivos

Os ensaios exploratórios revelaram dois problemas que foram corrigidos antes da comparação final. A alternância de faixa podia excitar a resposta lateral em curva molhada. A preferência estável removeu essa alternância. Após a chegada, o alvo de desaceleração podia voltar a subir enquanto o carro atravessava para a faixa de cooldown. C mantém o teto reduzido durante toda a transição e verifica a distância de frenagem para os veículos da faixa de destino a 60 Hz.

A guarda da faixa de destino foi limitada à transição pós-chegada depois que a aplicação indiscriminada interferiu em um cenário de tráfego traseiro. As verificações de ultrapassagem e abortos durante a disputa conservam suas regras e margens. Os JSON exploratórios foram preservados e não compõem o resultado final.

Corridas estendidas (360 s), separadas dos checkpoints históricos. Cada célula mostra chegadas / última chegada em segundos / passagens mantidas.

| Grupo / circuito | A | B | C |
| --- | --- | --- | --- |
| races / Monza-10-dry | 10 / 194.07 / 0 | 10 / 199.47 / 0 | 10 / 192.41 / 0 |
| races / Monaco-20-wet | 20 / 223.66 / 0 | 20 / 232.44 / 0 | 20 / 219.78 / 0 |
| races / Interlagos-10-dry | 10 / 181.40 / 0 | 10 / 185.96 / 0 | 10 / 178.23 / 0 |
| races / Spa-20-wet | 20 / 297.85 / 0 | 20 / 308.90 / 0 | 20 / 294.52 / 0 |
| varied / Monza-10-dry-fixed-pace | 10 / 218.21 / 0 | 10 / 220.10 / 4 | 10 / 220.10 / 4 |
| varied / Monaco-20-wet-fixed-pace | 20 / 246.69 / 2 | 20 / 250.23 / 0 | 20 / 250.53 / 0 |
| varied / Interlagos-10-dry-fixed-pace | 10 / 202.81 / 0 | 10 / 206.21 / 2 | 10 / 206.21 / 2 |
| varied / Spa-20-wet-fixed-pace | 20 / 331.86 / 8 | 20 / 333.68 / 6 | 20 / 333.46 / 6 |

O contador histórico A usa cruzamentos e não exige a confirmação de um segundo de B/C; portanto, seus valores não demonstram passagens mantidas equivalentes. Nos três grupos de circuitos C, todos os 180 participantes chegaram, sem contatos, sobreposições, saídas ou saltos de projeção. O maior bloqueio contínuo foi 1.58 s. Nos pelotões históricos homogêneos C concluiu zero passagens, sem criar uma quota artificial.

| Pelotão heterogêneo | Modo | Propostas | Aceitas | Faixa | Lado a lado | Livres | Mantidas | Abortadas |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Monza-10-dry-fixed-pace | A | 341 | 48 | 36 | 1 | 0 | 0 | 48 |
| Monaco-20-wet-fixed-pace | A | 728 | 165 | 136 | 2 | 2 | 0 | 163 |
| Interlagos-10-dry-fixed-pace | A | 784 | 36 | 31 | 0 | 0 | 0 | 36 |
| Spa-20-wet-fixed-pace | A | 1162 | 151 | 127 | 15 | 7 | 0 | 143 |
| Monza-10-dry-fixed-pace | B | 7895 | 16 | 16 | 6 | 4 | 4 | 12 |
| Monaco-20-wet-fixed-pace | B | 54078 | 0 | 0 | 0 | 0 | 0 | 0 |
| Interlagos-10-dry-fixed-pace | B | 12268 | 16 | 14 | 2 | 2 | 2 | 14 |
| Spa-20-wet-fixed-pace | B | 34444 | 56 | 54 | 12 | 6 | 6 | 50 |
| Monza-10-dry-fixed-pace | C | 7913 | 16 | 16 | 6 | 4 | 4 | 12 |
| Monaco-20-wet-fixed-pace | C | 54183 | 0 | 0 | 0 | 0 | 0 | 0 |
| Interlagos-10-dry-fixed-pace | C | 12268 | 16 | 14 | 2 | 2 | 2 | 14 |
| Spa-20-wet-fixed-pace | C | 34358 | 55 | 53 | 12 | 6 | 6 | 49 |

As 12 passagens originais foram preservadas pelos mesmos pares. Duração desde o início até a confirmação, com folga de 7,6 m mantida por 1 s:

| Circuito | Piloto → rival | Duração B (s) | Duração C (s) | Confirmada C em (s) |
| --- | --- | --- | --- | --- |
| Monza-10-dry-fixed-pace | 02 → 01 | 8.70 | 8.70 | 14.00 |
| Monza-10-dry-fixed-pace | 08 → 05 | 3.90 | 3.90 | 63.50 |
| Monza-10-dry-fixed-pace | 08 → 01 | 8.40 | 8.40 | 160.30 |
| Monza-10-dry-fixed-pace | 10 → 01 | 9.20 | 9.20 | 169.90 |
| Interlagos-10-dry-fixed-pace | 03 → 01 | 9.50 | 9.50 | 49.30 |
| Interlagos-10-dry-fixed-pace | 07 → 05 | 9.50 | 9.50 | 54.50 |
| Spa-20-wet-fixed-pace | 02 → 01 | 10.70 | 10.70 | 42.50 |
| Spa-20-wet-fixed-pace | 03 → 01 | 10.60 | 10.60 | 79.60 |
| Spa-20-wet-fixed-pace | 08 → 05 | 12.50 | 12.60 | 88.40 |
| Spa-20-wet-fixed-pace | 11 → 09 | 9.20 | 9.20 | 89.20 |
| Spa-20-wet-fixed-pace | 15 → 13 | 10.90 | 10.90 | 96.30 |
| Spa-20-wet-fixed-pace | 19 → 17 | 9.70 | 9.70 | 102.60 |

Cenários dirigidos: números acumulados de contatos / sobreposições / ticks fora / saltos / passagens mantidas; não se confundem proximidade e acidente.

| Cenário | A | B | C |
| --- | --- | --- | --- |
| A-straight | 0 / 0 / 0 / 0 / 1 | 0 / 0 / 0 / 0 / 1 | 0 / 0 / 0 / 0 / 1 |
| B-wide-bend | 0 / 0 / 0 / 0 / 1 | 0 / 0 / 0 / 0 / 1 | 0 / 0 / 0 / 0 / 1 |
| C-hairpin | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| D-three-cars | 0 / 0 / 0 / 0 / 2 | 0 / 0 / 0 / 0 / 1 | 0 / 0 / 0 / 0 / 1 |
| E-side-by-side | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| F-lost-opportunity | 0 / 0 / 0 / 0 / 2 | 0 / 0 / 0 / 0 / 2 | 0 / 0 / 0 / 0 / 2 |
| G-abort | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 1 | 0 / 0 / 0 / 0 / 1 |
| H-wet | 0 / 0 / 0 / 0 / 1 | 0 / 0 / 0 / 0 / 1 | 0 / 0 / 0 / 0 / 1 |
| I-dense-10 | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| J-no-opportunity | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| risk-earlier-wet | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| risk-propagation-wet | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| late-compression-wet | 2 / 0 / 0 / 0 / 0 | 2 / 0 / 0 / 0 / 0 | 2 / 0 / 0 / 0 / 0 |

A compressão molhada tardia tem condições iniciais irrecuperáveis: C conserva dois contatos físicos, aproximações de 14,594 e 10,47 m/s, sem penetração residual ou ganho de energia. O replay da versão final está em `wet-stress-C2-final.json`. Esse ensaio de estresse não integra o gate de corrida limpa. Os testes cobrem frenagem súbita, propagação de risco, lado a lado, carro parado, molhado, manobras concorrentes, aborto correto e risco entre ticks estratégicos.


## Custos, memória e serialização

A matriz usa cinco repetições por caso, 100 ticks de aquecimento e 720 ticks medidos, equivalentes a 12 s simulados. Os modos de diagnóstico são desligado, leve por decisões e completo com decisões, controles e eventos. CPU é o tempo acumulado do processo. Parede, contagem de chamadas e tempo por chamada usam `node:perf_hooks`. Heap, RSS, tamanho serializado e memória máxima amostrada são registrados. Deltas de heap podem ser negativos após coleta de lixo.

A amostragem de alocações usa `HeapProfiler` do Node, intervalo de 32 KiB e inclusão dos objetos coletados por GC maior e menor. Os valores são estimativas estatísticas de alocação, com perfis brutos preservados. Essa execução é separada das medições de aceitação de CPU.

CPU em ms por segundo simulado: mediana [mínimo; máximo] de cinco repetições. `none`, `light` e `full` representam diagnóstico desligado, leve e completo.

| Carros | Diagnóstico | A | B | C |
| --- | --- | --- | --- | --- |
| 1 | none | 2.58 [2.58; 5.25] | 2.67 [2.58; 3.92] | 3.92 [2.67; 7.75] |
| 1 | light | 1.33 [1.25; 3.92] | 1.33 [1.25; 3.83] | 2.58 [1.33; 3.92] |
| 1 | full | 2.67 [2.58; 3.92] | 2.58 [1.33; 2.58] | 2.58 [0.00; 2.58] |
| 2 | none | 6.50 [2.58; 9.17] | 3.92 [2.58; 11.75] | 5.17 [2.58; 7.75] |
| 2 | light | 2.67 [2.58; 5.17] | 3.92 [2.58; 6.50] | 3.92 [2.58; 5.25] |
| 2 | full | 3.92 [3.92; 7.83] | 5.25 [3.92; 7.75] | 5.17 [3.92; 6.50] |
| 4 | none | 6.50 [6.50; 9.17] | 10.42 [7.75; 15.67] | 9.08 [6.50; 9.17] |
| 4 | light | 5.17 [3.83; 5.25] | 7.83 [7.83; 11.75] | 6.58 [6.50; 7.83] |
| 4 | full | 7.83 [7.75; 7.83] | 22.17 [9.17; 24.75] | 9.17 [9.08; 23.42] |
| 10 | none | 27.33 [11.75; 35.17] | 84.58 [79.42; 97.67] | 44.25 [36.50; 44.25] |
| 10 | light | 28.67 [23.50; 32.58] | 82.00 [79.42; 95.08] | 45.50 [43.00; 48.17] |
| 10 | full | 44.33 [37.75; 52.08] | 115.92 [113.25; 125.00] | 62.50 [61.17; 70.33] |
| 20 | none | 49.50 [45.58; 52.08] | 257.75 [246.08; 268.17] | 97.67 [95.08; 104.17] |
| 20 | light | 50.75 [49.50; 62.50] | 246.08 [242.17; 254.00] | 99.00 [96.42; 100.25] |
| 20 | full | 93.75 [85.92; 97.67] | 274.75 [246.17; 300.75] | 138.00 [131.42; 148.50] |

Com 20 carros e diagnóstico desligado, C custa 97,67 ms/s contra 257,75 de B repetido (−62,11%) e 209,67 arquivados (−53,42%). A meta prévia era ≤104,835 ms/s e ≤50% de B repetido; ambas foram atendidas. O fallback A custa 49,50 ms/s nesta matriz: C ainda custa aproximadamente 1,97× A. O pior dos cinco C foi 104,17 ms/s. Tempos dependem da máquina, carga e JIT; o baseline arquivado não substitui a comparação local repetida.

Parede e memória C: medianas de cinco repetições. Heap/RSS são MiB, pico é amostrado a cada segundo e não é máximo absoluto. JSON é KiB, tempos são ms por saída, fora da janela de integração.

| Carros | Diag. | Parede ms/s | Heap final MiB | Δ heap MiB | Pico heap MiB | RSS MiB | JSON KiB | Snapshot ms | Serialização ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | none | 1.64 | 14.83 | -3.58 | 19.43 | 76.04 | 1.16 | 0.14 | 0.01 |
| 1 | light | 1.27 | 17.12 | -2.86 | 21.03 | 77.31 | 1.16 | 0.09 | 0.01 |
| 1 | full | 2.00 | 20.48 | 1.84 | 27.99 | 97.96 | 959.85 | 0.23 | 2.68 |
| 2 | none | 3.28 | 28.56 | 1.42 | 33.96 | 100.93 | 2.46 | 0.13 | 0.01 |
| 2 | light | 3.30 | 29.38 | -0.72 | 34.95 | 103.75 | 2.46 | 0.11 | 0.01 |
| 2 | full | 4.39 | 47.80 | 9.73 | 56.49 | 144.39 | 2364.33 | 0.37 | 7.75 |
| 4 | none | 6.65 | 72.10 | -10.21 | 100.96 | 220.04 | 4.72 | 0.17 | 0.02 |
| 4 | light | 6.85 | 85.69 | -9.37 | 102.99 | 221.17 | 4.72 | 0.15 | 0.02 |
| 4 | full | 9.65 | 94.98 | 13.42 | 106.91 | 241.47 | 5266.42 | 0.87 | 17.70 |
| 10 | none | 44.63 | 59.63 | 10.33 | 86.74 | 243.32 | 9.28 | 0.45 | 0.05 |
| 10 | light | 45.62 | 61.85 | 14.02 | 87.80 | 242.64 | 9.28 | 0.45 | 0.04 |
| 10 | full | 61.01 | 84.06 | 12.89 | 131.12 | 267.84 | 12377.68 | 4.30 | 67.61 |
| 20 | none | 99.90 | 49.70 | -40.53 | 90.60 | 299.32 | 18.34 | 1.06 | 0.10 |
| 20 | light | 102.38 | 71.91 | 28.46 | 97.12 | 299.45 | 18.34 | 0.77 | 0.09 |
| 20 | full | 135.26 | 137.61 | 32.92 | 136.13 | 337.88 | 25291.04 | 8.57 | 154.60 |

Estimativa de alocações totais em 12 s, incluindo objetos coletados, em MiB (não corresponde à memória residente):

| Carros | A | B | C |
| --- | --- | --- | --- |
| 1 | 73.87 | 64.09 | 73.72 |
| 2 | 147.76 | 161.28 | 168.86 |
| 4 | 273.17 | 333.38 | 302.11 |
| 10 | 585.29 | 1780.76 | 820.37 |
| 20 | 1101.65 | 4636.23 | 1581.96 |

`timing-{A,B,C}-refined-final.json` contém todas as amostras de memória, chamadas, tamanhos e custos de cópia/serialização para os três modos. `allocations-final.json` fornece A/B e `allocations-C2-final.json` fornece C final, com hotspots e perfis brutos. `optimized-C2.cpuprofile` é o perfil nativo posterior. O refinamento final preservou, por comparação profunda, todos os checkpoints físicos da rodada anterior em quatro grupos; os resultados exploratórios e seus hashes foram conservados.


## Regressões, determinismo e hashes


| Validação | Resultado | Evidência |
| --- | --- | --- |
| V2: 53 testes anteriores + 8 novos | 61/61 | v2-round-2-final.txt |
| GT3: IA/treinamento/adaptativo/tráfego/física V1/grid | 51/51 | regression-gt3.txt |
| Multiplayer | 19/19 | regression-online.txt |
| Lineage ML2.2 final | 35/35 | regression-contracts.txt |
| Contrato ML3.5 | 19/19 | regression-contracts.txt |
| Captura ML3.6 | 11/11 | regression-contracts.txt |
| V1: 16 oficiais + 4 exploratórios 300 s + 20 solos | 40 resultados idênticos byte a byte em LF | v1-final-lf.json |
| Champions V1 Senna e Verstappen | Hashes de resultado preservados; custo excluído | replay-v1-senna.json / replay-v1-verstappen.json |
| Matriz física V2 e sensibilidades | Resultados físicos idênticos à Fase 3.5 | physics-final.json |
| Solos V2: 4 circuitos × seco/molhado | 8/8 limpos; tempos preservados | solo-C-final.json |
| Replay 30/60/144 Hz | Mesmos estados; ordem invertida e cópias de observação mutadas | render-replay-refined-final.json |
| Diagnóstico desligado/leve/completo | Hashes idênticos por modo e tamanho | timing-*-refined-final.json |
| Build Vite | Sucesso; 6 arquivos idênticos ao build 3.5 | build.txt / dist/ |

A suíte de contratos foi executada diretamente; nenhum gate que invoca migração de banco foi executado. O build usa saída isolada na pasta de evidências. Physics V1 continua padrão e a V2 permanece headless. Nenhuma política V1 foi ativada na V2, nem aprendizado online ou telemetria humana de bots.

Referências SHA-256:

| Artefato / identidade | SHA-256 |
| --- | --- |
| Snapshot anterior | 9aba2f63c4ef8340d2fc935b2901d440d5dec54acc4ac49478f405db43b7d65d |
| V1 LF | 9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3 |
| Matriz física V2 (LF) | 775cb1d6418d6df75d295cc17d1158623c97f0dd98c1b5faaa457bfc162959bf |
| Calibração física preservada | 2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db |
| Resultado Senna V1 | d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312 |
| Resultado Verstappen V1 | 75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60 |
| Build JS preservado | f4d91ee3122197c667ef68f7570b7109dd9869196f49d2a96aa0e07febc45151 |
| Replay V2 30/60/144 Hz | 526720eca236ed97df107a83f24f45666bad31326826e5d63e4d87bbaf2d8d74 |
| Comparação final schema 2 | 2ad97a9fb1c554090d1b420906c192cf134a06d19e02aeefc6aebfe731be35fd |

Os hashes de estado completos em cada checkpoint estão nos JSON A/B/C. `*-C2-final.json` e `timing-*-refined-final.json` são as evidências finais. As identidades novas incluem os fontes otimizados e a preferência lateral persistente; hashes da Fase 3.5 e da primeira rodada não foram sobrescritos. `delivery-manifest.json` registra os hashes dos fontes e artefatos finais; `preservation-final.json` registra a conferência final dos 77 arquivos anteriores, 126 evidências e refs Git.

Reprodução no worktree isolado (PowerShell; saída destinada a uma pasta nova de evidências):

```powershell
node --test scripts/test_gt3_physics_v2.js scripts/test_gt3_physics_v2_transients.js scripts/test_gt3_physics_v2_world.js scripts/test_gt3_v2_calibration.js scripts/test_gt3_v2_race.js scripts/test_gt3_v2_racecraft.js scripts/test_gt3_v2_optimization.js
node scripts/benchmark_gt3_v2_racecraft.js --mode C --group historical
node scripts/benchmark_gt3_v2_racecraft.js --mode C --group scenarios
node scripts/benchmark_gt3_v2_racecraft.js --mode C --group races
node scripts/benchmark_gt3_v2_racecraft.js --mode C --group varied
node scripts/profile_gt3_v2_planner.js
node --expose-gc scripts/profile_gt3_v2_allocations.js
```

Para a comparação completa, repetir os benchmarks com `--mode A` e `--mode B`. Não executar gates de migração. Os JSON preservam sementes, grids, durações e fingerprints efetivos.


## Arquivos alterados

- `src/ai/gt3V2PredictionFrame.js` implementa cache e construção sob demanda.
- `src/ai/gt3V2RacecraftOptimized.js` implementa a avaliação otimizada e o posicionamento estável.
- `src/ai/gt3V2Relevance.js` seleciona tráfego por distância, fechamento e proximidade espacial.
- `src/ai/gt3V2Driver.js` acrescenta temporização opcional dos blocos lateral e longitudinal, preservando suas equações.
- `scripts/gt3_v2_race.js` conecta A/B/C, frames, contadores, instrumentação e proteção pós-chegada.
- `scripts/benchmark_gt3_v2_race.js` e `scripts/benchmark_gt3_v2_racecraft.js` selecionam os modos de comparação.
- `scripts/diagnose_gt3_v2_pace.js` registra as divergências por piloto e por tick.
- `scripts/profile_gt3_v2_planner.js` e `scripts/profile_gt3_v2_allocations.js` medem CPU, heap, chamadas e serialização.
- `scripts/test_gt3_v2_optimization.js` cobre cache, invalidação, relevância, risco entre atualizações, observabilidade, posicionamento e cooldown.
- `scripts/test_gt3_v2_racecraft.js` atualiza a expectativa de identidade para a nova versão do planejador.
- `package.json` disponibiliza os comandos e os dois documentos desta fase registram critérios e resultados.

## Limitações e veredito

**APROVADO para o laboratório headless nos cenários e metas registrados da Fase 3.5.1.** CPU, ritmo, passagens mantidas, segurança limpa e determinismo satisfazem os critérios prévios. Não representa aprovação para produção nem validação completa de racecraft em qualquer pista.

- O custo de C ainda é aproximadamente duas vezes o fallback nesta máquina. Os perfis detalhados acrescentam overhead e não são a medição de aceitação.
- A previsão tem horizonte cinemático de 12 s; não simula integralmente o controlador de cada rival.
- O reposicionamento de formação usa perfis fixos de ritmo conhecidos do campo completo. Não é uma política aprendida de capacidades ocultas ou uma prova de generalização para ritmo variável.
- Não houve passagens mantidas nos pelotões históricos homogêneos; não foram forçadas oportunidades inexistentes.
- Persistem os dois impactos do estresse molhado irrecuperável, apresentados separadamente das corridas limpas.
- A geometria experimental e a calibração preliminar 3.4 conservam suas limitações. Não houve mudança de modelo físico para recuperar ritmo.
- A coleta completa aumenta memória e serialização; os testes não equivalem a uma corrida multiplayer de produção.

Trabalho local sem commit, push, merge, migração ou deploy. O worktree anterior, champions, contratos e evidências permanecem preservados. A Fase 3.6 não foi iniciada.


