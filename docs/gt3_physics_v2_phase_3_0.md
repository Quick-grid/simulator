# Quick-grid — Fase 3.0 · fundação da Physics V2

## Auditoria anterior à implementação

A origem é `Quick-grid-phase-2-2` em `f55fe10`. O snapshot preservou 34 arquivos locais e 127 artefatos, incluindo os champions, experimentos, replays e snapshots anteriores. A área isolada é `Quick-grid-phase-3-0`, branch local `codex/gt3-physics-v2-phase-3-0`. O manifesto do snapshot tem SHA-256 `e1fca175e664318e6f1acd0c35875f6629a6755c4c93db2f940d02a6f011e401`.

| Subsistema V1 | Implementação auditada | Implicação para a V2 |
|---|---|---|
| Estado e relógio | `Car.update` usa deslocamento por tick e guinada em radianos por tick. O loop offline já acumula passos de 60 Hz. O servidor usa a mesma classe em seu contexto | Estado experimental separado em SI, com relógio fixo e subpassos próprios |
| Entradas | `playerSteering` filtra o teclado. BotBrain e cooldown geram os mesmos três comandos. Boost e troca manual fazem parte do fluxo V1 | Adaptar direção, acelerador e freio na fronteira do laboratório, mantendo os comandos e o protocolo existentes |
| Motor e pneus | Força por marcha e velocidade, teto para força positiva, carga dianteira estimada pelos pedais e aderência agregada. TC limita a demanda de tração e ABS compara demanda com aderência. A rotação tende a um alvo cinemático com amortecimento e limite explícito | Torque por RPM, rotação de quatro rodas, aderência por roda, transferência por aceleração e guinada pelo momento das forças |
| Superfície e aero | Projeção do centro do carro em asfalto, zebra, escape ou brita. A velocidade altera arrasto e aderência. Vácuo aplica ganhos e perdas de gameplay. Há efeitos de temperatura e desgaste estimados | Coeficientes declarados em SI e contato por roda. Reservar vácuo, inclinação e térmica para calibração própria |
| Colisões | Discos com correção de sobreposição, impulso inelástico e contribuição heurística de guinada. Barreiras acrescentam empuxo e amortecimento | Interface explícita de impulso para V2. A geometria e a detecção de colisão da V1 continuam no jogo |
| Telemetria e treino | Observação e ação V3 são capturadas dentro do tick legado. Os manifests congelados descrevem essa linhagem. O armazenamento de políticas usa fingerprint do ambiente | Identidade experimental separada, sem emissões V3, sem leitura de champions V1 em sessões V2 |

## Referências e adequação

- O LibreCorsa documenta passo fixo de 500 Hz com subpassos, contato por roda e corpo rígido de seis graus de liberdade para os GT3. O Quick-grid usa como referências o isolamento da renderização e a avaliação por roda, com três graus de liberdade do chassi nesta etapa. O código do LibreCorsa tem licença MIT. O modelo Mercedes-AMG GT3 é creditado sob CC BY-NC-SA 4.0, e circuitos, sons e outros modelos têm atribuições e permissões próprias. A implementação Quick-grid é original e usa a geometria já existente. [Repositório](https://github.com/KhazP/librecorsa) · [Licença do código](https://github.com/KhazP/librecorsa/blob/main/LICENSE) · [Créditos dos assets](https://github.com/KhazP/librecorsa/blob/main/CREDITS.md)
- A Magic Formula de Pacejka e Bakker orienta a curva de força em slip puro e a separação entre slip longitudinal, lateral e combinado. A primeira versão usa curvas simplificadas e uma elipse de saturação. Os coeficientes são estimativas e não resultam de ajuste a dados de pneu. [Pacejka e Bakker](https://doi.org/10.1080/00423119208969994)
- Os balanços de força e de momento em Gillespie fundamentam transferência longitudinal e lateral. Um corpo plano de três graus de liberdade com quatro rotações de roda atende à primeira etapa. Um modelo posterior de heave, pitch, roll e massas não suspensas precisaria de rigidez, amortecimento, cinemática e barras estabilizadoras identificados. Aqui, a partilha de momento de rolagem e a resposta efetiva de carga são aproximações. [SAE R-114](https://doi.org/10.4271/R-114)
- O ABS Bosch Motorsport usa sinais de velocidade das quatro rodas e admite calibração para o veículo. O princípio usado nesta etapa é modular torque de freio por slip individual e reduzir torque motor quando as rodas motrizes escorregam. A calibração eletrônica e hidráulica do equipamento real fica fora do modelo. [Bosch Motorsport ABS M5](https://www.bosch-motorsport.com/technology-and-innovation/product-highlights/abs-m5-kit/) · [Princípio ASR](https://doi.org/10.4271/872272)
- Katz descreve o papel do efeito solo, asas e difusores. Para uma única altura de referência, áreas efetivas de arrasto e sustentação permitem testar a escala quadrática da carga. Um mapa de altura e rake exigiria medições ou CFD e um modelo de suspensão vertical. [Katz](https://doi.org/10.1146/annurev.fluid.38.050304.092016)
- O Porsche 911 GT3 R 992 fornece uma referência de ordem de grandeza para massa, potência e arquitetura de transmissão, com cerca de 1.250 kg conforme BoP, até 416 kW e seis marchas RWD. Esses dados não definem uma calibração Porsche para o protótipo. [Porsche Motorsport](https://racing.porsche.com/en-US/cars/911-gt3-r-992)

## Arquitetura V1/V2

O registro em `scripts/gt3_physics_environment.js` concentra a seleção. O simulador e os comandos históricos continuam na V1. No laboratório, `createHeadlessSession()` também seleciona `PHYSICS_V1` por padrão e adapta as três entradas ao `Car` existente. O argumento `--physics=PHYSICS_V2` seleciona um GT3 genérico em Monza. Ambas as sessões aceitam `{steer, throttle, brake}`, expõem estado em SI e oferecem um relógio de 60 Hz.

| Arquivo | Responsabilidade |
|---|---|
| `src/physics/v2Parameters.js` | Parâmetros físicos em SI, versão do motor e coeficientes de superfície |
| `src/physics/v2Forces.js` | Carga normal, pneus, aerodinâmica e interpolação da curva de torque |
| `src/physics/v2Vehicle.js` | Estado e integração do chassi, quatro rodas, trem de força, freios, assistências e impulso de contato estático |
| `src/physics/fixedStep.js` | Amostragem de entradas pelo tempo de simulação, independente dos frames |
| `scripts/gt3_physics_environment.js` e `scripts/gt3_physics_track.js` | Seleção do motor, adaptação V1, Monza, consulta de superfície por roda, piloto roteirizado e identidade experimental |
| `scripts/gt3_physics_v2_trials.js`, `scripts/benchmark_gt3_physics.js` e `scripts/test_gt3_physics_v2.js` | Ensaios determinísticos, exportação JSON e testes |
| `scripts/train_gt3_physics.js` e `package.json` | Inspeção do ambiente e entradas de linha de comando para o laboratório e o treinador existente |

O chassi integra posição, velocidade longitudinal e lateral e rotação de guinada. A aceleração linear resulta da soma das forças. A aceleração angular resulta da soma dos momentos nas quatro rodas dividida pela inércia de guinada. Cada roda tem velocidade angular e estado de aderência próprio. O piloto de teste combina previsão de curvatura e frenagem, correção de trajetória e amortecimento de guinada via comando de direção. O modelo recebe somente comandos de direção e pedais. O contato estático aceita uma normal, um ponto e restituição entre zero e um. A detecção de contato pertence ao mundo e ainda não é conectada ao circuito experimental.

O integrador semi-implícito usa 8 subpassos de aproximadamente 2,08 ms por tick. As opções de 4 e 16 servem para ensaios de sensibilidade. A superfície de cada roda é amostrada a cada tick e mantida durante os subpassos. O impulso de atrito fica limitado pelo momento disponível para reduzir a velocidade relativa no contato, especialmente perto do repouso. O modelo calcula velocidade e guinada pelas forças e momentos aplicados.

## Modelos e parâmetros

| Subsistema | Parâmetros estimados e unidades |
|---|---|
| Chassi | Massa 1.300 kg, inércia de guinada 1.550 kg·m², entre-eixos 2,75 m, CG a 0,33 m de altura, distâncias de 1,44 m e 1,31 m aos eixos, bitolas de 1,67 m e 1,65 m |
| Rodas e pneus | Raio efetivo 0,335 m e inércia 1,55 kg·m² por roda. Aderência de referência seca 1,38 longitudinal e 1,42 lateral. Carga de referência 3.200 N por roda, expoente de sensibilidade 0,89, fator molhado 0,68 |
| Curvas de pneu | Forma simplificada `sin(C atan(Bs − E(Bs − atan(Bs))))`, com B/C/E de 11/1,65/0,30 no eixo longitudinal e 9/1,38/0,35 no lateral. A razão de slip é adimensional e o ângulo de slip é em radianos. A elipse restringe o esforço combinado por roda |
| Transferência | Momento de arfagem proporcional a `m ax h`, distribuído pelo entre-eixos. Momento de rolagem proporcional a `m ay h`, distribuído pelas bitolas com 55% na dianteira. As acelerações medidas entram com filtro de 75 ms. A soma das cargas equivale ao peso mais o downforce |
| Direção e freios | Limite de direção de 0,46 rad, taxa 2,4 rad/s e resposta de 100 ms. Freios com capacidade total de 8.600 N·m, 61% dianteira e resposta de 35 ms. O ABS modula a pressão de cada roda por slip e libera a modulação abaixo de 3 m/s de velocidade longitudinal local |
| Trem de força | Curva de 275 N·m a 1.200 rpm, pico de 585 N·m a 5.500 rpm e 390 N·m a 8.200 rpm. Relações 3,10/2,35/1,83/1,47/1,23/1,03, diferencial 3,70, eficiência 0,90 e corte de 140 ms por troca. O freio-motor parte de 72 N·m antes dos fatores de acoplamento e rotação. O TC reduz torque do eixo traseiro quando o slip excede 0,095 |
| Aerodinâmica | Densidade de 1,225 kg/m³, CdA 0,94 m², ClA efetivo 1,60 m² e 43% da carga na dianteira. Arrasto e downforce seguem `0,5 ρ v² A`. O arrasto age contra o movimento e o downforce entra na carga dos pneus |
| Superfícies | Fatores de aderência 1,00/0,86/0,72/0,44 e coeficientes de rolamento 0,014/0,018/0,025/0,10 para asfalto, zebra, escape e brita. As faixas laterais usam a linha central e a largura de Monza |

O pico de potência indicado pela curva experimental é cerca de 395 kW no virabrequim, antes das perdas. Massa, potência e transmissão estão na ordem de grandeza da referência Porsche. Os demais parâmetros permanecem estimativas do protótipo. [Porsche Motorsport](https://racing.porsche.com/en-US/cars/911-gt3-r-992)

## Ensaios físicos

Os resultados abaixo usam 8 subpassos. Os JSON registram a série amostrada de velocidade, acelerações, guinada, marcha, RPM, slip e carga por roda. Os tempos de aceleração usam o primeiro tick acima da velocidade indicada.

| Piso | TC | 0–100 km/h | 0–200 km/h | Pico longitudinal | Pico de slip motriz nos primeiros 3 s |
|---|---|---:|---:|---:|---:|
| Seco | Ligado | 3,93 s | 10,20 s | 7,94 m/s² | 0,170 |
| Seco | Desligado | 10,28 s | 16,40 s | 7,84 m/s² | 11,164 |
| Molhado | Ligado | 6,20 s | 13,05 s | 4,94 m/s² | 0,209 |
| Molhado | Desligado | 18,05 s | Acima de 25 s | 4,84 m/s² | 11,527 |

A razão de slip usa denominador mínimo de 2 m/s. O pico sem TC ocorre no lançamento, quando a velocidade periférica da roda cresce muito mais rápido que a do carro. As arrancadas usaram acelerador integral, inclusive nas repetições sem TC.

| Entrada | Piso | Distância com / sem ABS | Tempo com / sem ABS | Pico de desaceleração com ABS | Ticks com travamento com / sem ABS |
|---|---|---:|---:|---:|---:|
| 100 km/h | Seco | 28,33 / 38,66 m | 2,13 / 2,83 s | 14,55 m/s² | 0 / 130 |
| 100 km/h | Molhado | 40,88 / 56,54 m | 3,03 / 4,10 s | 10,06 m/s² | 0 / 197 |
| 180 km/h | Seco | 84,28 / 114,62 m | 3,57 / 4,82 s | 16,66 m/s² | 0 / 243 |
| 180 km/h | Molhado | 120,81 / 165,89 m | 5,10 / 6,95 s | 11,92 m/s² | 0 / 365 |

A parada é medida abaixo de 0,25 m/s. A contagem de travamento usa slip longitudinal abaixo de −0,8 em qualquer roda com o carro acima de 5 m/s. Para comparação analítica, `v²/(2 μ g)` com μ de 1,38 e desaceleração constante dá 28,5 m a 100 km/h e 92,4 m a 180 km/h. A V2 inclui carga e arrasto que crescem com a velocidade, além de modulação dos freios e sensibilidade do pneu à carga. A comparação mede a coerência de ordem de grandeza com os parâmetros estimados. Falta validar as distâncias com ensaios instrumentados de um GT3.

| Ensaio | Seco | Molhado |
|---|---|---|
| Curva de 42 m a cerca de 12 m/s | Raio 41,94 m, 3,39 m/s² lateral, guinada 0,284 rad/s | Raio 41,96 m, 3,38 m/s² lateral, guinada 0,284 rad/s |
| Slalom a 23 m/s na entrada, comando alternado ±0,12 | Respostas em 0,050–0,183 s, pico de guinada 0,46 rad/s | Respostas em 0,067–0,333 s, pico de guinada 0,47 rad/s |
| Slalom com comando alternado ±0,25 | Quatro respostas em 0,033–0,583 s, pico lateral 14,05 m/s² | Segunda inversão sem resposta no intervalo de 1 s, última resposta após 1,40 s, pico lateral 9,73 m/s² |
| Sobresterço induzido a 23 m/s com contraesterço | Recuperação em 0,53 s, pico de ângulo de deriva de 0,203 rad | Recuperação em 0,73 s, pico de ângulo de deriva de 0,237 rad |

Na curva, a aceleração lateral concorda com `v²/R`. No slalom, a resposta exige guinada no sentido comandado e magnitude acima de 0,04 rad/s. A recuperação de sobresterço exige deriva abaixo de 0,045 rad e guinada abaixo de 0,20 rad/s. Com direção neutra, ambos os ensaios de sobresterço terminam em giro. A sequência molhada de maior amplitude permanece como ensaio de saturação para investigar a resposta no limite.

O downforce medido foi de 392, 1.568 e 3.528 N a 20, 40 e 60 m/s. Os arrastos correspondentes foram de 230, 921 e 2.073 N. A energia cinética total das rodas e do chassi caiu de 1,372 MJ para 0,771 MJ em oito segundos de coast a partir de 45 m/s. Os ensaios de frenagem e coast tiveram zero aumentos de energia acima da tolerância de 1 µJ por tick. Em repouso, houve zero deslocamento e zero guinada com freio e esterço aplicados. A velocidade inicial de 0,03 m/s convergiu numericamente para zero sob freio. O teste de contato conservou a energia para restituição unitária e dissipou energia com restituição zero.

### Volta headless em Monza

| Motor | Piso | Tempo | Pico de velocidade | Desvio lateral máximo do centro do carro | Ticks em escape ou brita |
|---|---|---:|---:|---:|---:|
| V1 | Seco | 181,72 s | 166,67 km/h | 6,17 m | 0 |
| V2 | Seco | 189,90 s | 151,18 km/h | 0,61 m | 0 |
| V2 | Molhado | 195,98 s | 151,17 km/h | 0,51 m | 0 |

As três voltas completaram os 5.794,98 m da geometria do jogo. A V1 identifica a superfície pelo centro do carro. A V2 considera as quatro rodas. O piloto roteirizado usa um envelope conservador de 43 m/s para este ensaio. Os tempos medem o circuito e o roteiro do laboratório.

## Estabilidade, determinismo e custo

- O replay de 480 ticks gerou o mesmo SHA-256 a 30, 60 e 144 Hz de renderização simulada. Hash `4f3df2dbb6510567d0e49c01d996d73c5b16625b761067197d2e06a15c4561e7`.
- A repetição da volta seca gerou o mesmo hash do estado físico por tick. Hash `e868c7699d1d9651265a2d85b047d09b22eaeb36f85ac87e2aaed7a2fa43de1f`. No molhado, o hash foi `d0be6cd4114eda5da5ba89c9154f54598ff0da1888ad2b0c37a098ad32d66043`. Os ensaios terminaram sem estados não finitos.
- A segunda execução da suíte reproduziu integralmente as séries e métricas físicas. As medições de tempo de execução variaram entre as rodadas.
- A frenagem de 100 km/h no seco com ABS percorreu 29,122 m com 4 subpassos, 28,331 m com 8 e 28,348 m com 16. A diferença entre 8 e 16 ficou em 0,06% neste ensaio. O valor de 8 foi escolhido para o laboratório.

O microbenchmark executou 7.200 ticks por configuração em Windows x64, Intel Core i5-14500, Node.js 24.11.1. Mede apenas a integração de um carro com comandos fixos, incluindo a geração da observação física. A projeção na pista, o piloto roteirizado, a renderização e o multiplayer ficam fora dessa medição.

| Subpassos | Tempo de parede | CPU de processo por tick |
|---:|---:|---:|
| 4 | 0,038 s | 6,4 µs |
| 8 | 0,066 s | 11,0 µs |
| 16 | 0,125 s | 17,4 µs |

## Proteção do treinamento e regressões V1

O seletor do treinador expõe o fingerprint V1 histórico `38a979a44a9f96ba4d0a23c9364334575dacf6ae094e19b9c6dfd63eefef22f4` e encaminha a execução para o treinador de tráfego existente. O identificador experimental é `3.0.0-gt3-experimental`. O fingerprint físico V2 cobre os parâmetros e o código do laboratório. O fingerprint do ambiente acrescenta geometria, carro, runtime, frequência e subpassos.

| Identidade experimental | SHA-256 |
|---|---|
| Modelo físico | `becd230fc3ade79d648eee990f2b294e6cae53b5ae112285fc76790510bb58c5` |
| Geometria Monza | `82b9a0867e22c4c3b955a8cee66a06d75aad7afa99a606b0065c69aa85433b05` |
| Ambiente local com 8 subpassos | `a66863729387bbceae9f881d7bbd0f59fb923b145a038d46f18e82a656686c68` |

O teste rejeitou uma política V1 em contexto V2 e o CLI recusou treino em V2 antes da criação de armazenamento. O laboratório V2 aceita comandos roteirizados e grava métricas de ensaio em saída separada. O teste de isolamento da V3 confirmou zero amostras durante uma sessão de bots.

| Gate | Resultado |
|---|---|
| Benchmark histórico V1 | 16 pelotões oficiais de 30 a 180 s, quatro exploratórios de 300 s e 20 solos. Zero ticks fora de pista e zero contatos nos pelotões. Os três JSON, anteriores, posteriores e arquivados na Fase 2.2, conferiram byte por byte com SHA-256 `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` |
| Replays de treino V1 | Senna `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312` e Verstappen `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60` conferiram com os registros da Fase 2.2 |
| GT3 e regressões de física e controles | 51/51 entradas no runner Node, incluindo GT3, treino, adaptação, tráfego, aero, boost, cascalho, tração, drift, grid, controles e placas |
| Multiplayer | 19/19, incluindo corrida e WebSocket locais |
| Contratos e lineage | ML3.5 19/19, ML3.6 11/11, lineage ML2.2 local 35/35 |
| Build | Vite 8.2.2 com `--configLoader native`. HTML, CSS e JS de produção conferiram com os artefatos da Fase 2.2. SHA-256 do JS `f4d91ee3122197c667ef68f7570b7109dd9869196f49d2a96aa0e07febc45151` |
| Laboratório V2 | 11/11 testes direcionados |

Os testes e o build foram executados localmente. Os 34 arquivos da origem e os 127 artefatos copiados foram reconferidos por SHA-256. Na área isolada, os arquivos herdados conferiram byte por byte após descontar três entradas novas de scripts em `package.json`. O HEAD da branch ficou em `f55fe10` e a referência local `main` em `cdf21e8`.

## Reprodução

Execute no worktree `Quick-grid-phase-3-0`. Os JSON e logs da execução desta máquina estão em `../Quick-grid-validation/gt3-phase-3-0`. Os relatórios primários são `v2-trials.json`, `v2-monza-dry.json`, `v2-monza-wet.json`, `v1-monza.json` e `baseline-after.json`.

```powershell
npm.cmd run test:physics:gt3:v2
node scripts/benchmark_gt3_physics.js --physics=PHYSICS_V2 --suite
node scripts/benchmark_gt3_physics.js --physics=PHYSICS_V2 --condition=dry
node scripts/benchmark_gt3_physics.js --physics=PHYSICS_V2 --condition=wet
node scripts/benchmark_gt3_physics.js
node scripts/train_gt3_physics.js --inspect-physics
node scripts/train_gt3_physics.js --physics=PHYSICS_V2 --inspect-physics
node scripts/benchmark_gt3_bots.js current --seconds=30,60,120,180,300 --failures
node --test --test-isolation=none scripts/test_gt3_ai.js scripts/test_gt3_training.js scripts/test_gt3_adaptive.js scripts/test_gt3_traffic.js scripts/test_aerodynamics.js scripts/test_boost_gravel.js scripts/test_corner_traction.js scripts/test_drift_recovery.js scripts/test_starting_grid.js scripts/test_controls.js scripts/test_braking_boards.js
node scripts/test_online.js
node --test --test-isolation=none scripts/test_ml35_runtime_dataset_contract.js scripts/test_ml36_v3_capture.js scripts/test_ml22_final.js
npm.cmd run build -- --configLoader native --outDir ../Quick-grid-validation/gt3-phase-3-0/dist
```

## Limitações e próximos passos

A V2 executa um carro em um circuito plano. Carga quase estática substitui temporariamente a dinâmica de suspensão, amortecedores, barras, altura e rake. Os pneus ainda carecem de curvas identificadas com dados de carga e slip, relaxação, temperatura, desgaste e aquaplanagem. O trem de força usa distribuição traseira simétrica e acoplamento simplificado, com troca automática. Os resultados de pista abrangem asfalto seco e molhado e o ritmo conservador do roteiro. O slalom molhado de maior amplitude expôs perda de resposta que exige caracterização de saturação, convergência e recuperação.

Uma etapa futura pode comparar frenagem e curva com dados medidos, validar forças por roda sob carga combinada e integrar a detecção de contato ao mundo em ensaios isolados. A adoção por bots ou multiplayer depende de validação própria de aderência, colisões, custo e estabilidade em tráfego.

**Veredito · APROVADO como fundação experimental headless.** A calibração GT3 real, o contato entre veículos e a integração ao runtime ficam para avaliação posterior.
