# Quick-grid · Fase 4.0.0 — Fundação experimental da Physics V3

**Núcleo implementado e validado numericamente no conjunto da fase.** A V3 simula quatro rodas com contato implícito passivo, transferência aproximada de carga, resistência, freio e tração traseira de relação única. A campanha mostrou convergência nos cenários definidos e expôs perda significativa de controle em manobras molhadas severas. A validação física permanece preliminar e a V3 continua restrita ao laboratório.

[ADR e isolamento](gt3_physics_v3_architecture.md) · [Equações, parâmetros e referências](gt3_physics_v3_mathematical_model.md) · [Plano e tolerâncias](gt3_physics_v3_validation_plan.md)

## Implementação e identidade

A opção C do ADR cria uma alternativa independente ao acoplamento de pneus, forças e integração da V2. Os quatro impulsos são calculados a partir do mesmo estado do chassi. Cada solução usa uma massa efetiva que limita a energia do acoplamento simultâneo. As forças mantêm um limite elíptico e a amostragem de material preserva a diferença de piso por roda. Curvas de aderência, número de subpassos e equações não foram selecionados retroativamente com base nos resultados da V3.

A revisão `4.0.0-planar-passive-1` usa a calibração `gt3r-992-reference-1`, lineage `quick-grid/experimental/v3` e fingerprint `3180c68b2b4fc62454613099e274ee903f86d8915726e4de6c84bee893bfd762`. O digest agrega a revisão, a configuração e os quatro arquivos de fonte do núcleo. A fita experimental identifica a revisão, o timestep e o piso uniforme de teste. Rejeita o contrato histórico e configurações de piso fora do contrato. A trilha experimental declara `supportsTraining: false`. [Configuração](../src/physics/v3/parameters.js) · [Contato](../src/physics/v3/tire.js) · [Integração](../src/physics/v3/vehicle.js) · [Identidade e fita](../src/physics/v3/experiment.js)

## Validação física e numérica

Foram executadas **170 simulações** com V1, V2 e V3, considerando seca, molhada e variações de passo. A V3 passou nos quatro testes de unidade, incluindo rejeição de lineage incompatível. Repouso ficou exato. Os incrementos positivos observados de energia por contato e nas manobras passivas foram **0 J**. O erro máximo de carga vertical foi `5,0 × 10⁻¹² N`, o de impulso translacional `2,3 × 10⁻¹¹ N·s` e o angular `3,4 × 10⁻¹³ N·m·s`. A utilização máxima de 0,999998 respeitou a elipse. [Harness](../scripts/gt3_v3_validation.mjs) · [Testes](../scripts/test_gt3_v3.js)

| Ensaio seco | V1 headless | V2 histórica, 8 subpassos | V3, 4 subpassos |
|---|---:|---:|---:|
| 0–100 km/h | 0,78 s | 3,92 s | 5,75 s |
| 0–200 km/h | 1,45 s | 9,83 s | 12,50 s |
| Frenagem desde 160 km/h até 0,5 m/s | 16,65 m | 68,25 m | 66,64 m |
| Terminal na reta após 90 s | 326,59 km/h | 259,69 km/h | 269,84 km/h |
| Pico de aceleração lateral no círculo | 0,78 g | 0,72 g | 0,75 g |
| Raio médio no fim do ensaio de círculo de 70 m | 103,19 m | 78,15 m | 71,37 m |
| Pico de guinada no degrau | 0,543 rad/s | 0,463 rad/s | 0,515 rad/s |
| Pico de deriva na reversão | 1,74° | 7,17° | 12,98° |
| Tempo até deriva absoluta abaixo de 6° na recuperação | 0,050 s | 0,117 s | 0,117 s |

A V1 usa sua própria escala de velocidade e resposta a comandos no adaptador headless. Seus números são medidas desse modelo no cenário sintético. A fita do círculo e da recuperação foi gerada pelo piloto da V3 e repetida em malha aberta nas referências. Por isso a diferença de raio reflete a adequação daquela fita a cada motor. A V2 usou a calibração histórica, ABS, TC e câmbio automático. A V3 usou a relação única definida no contrato. Os parâmetros publicados da Porsche ancoram potência, massa e dimensões selecionadas, mas o envelope simulado ainda depende de torque, carga e pneus estimados. [Referência Porsche](https://racing.porsche.com/en-GB/cars/911-gt3-r-2026) · [Referências GT3](gt3_physics_v2_external_calibration_references.md)

Em piso molhado, a V3 parou em 95,46 m e atingiu terminal de 266,95 km/h. Na reversão, o pico de deriva passou de 15,66° na V2 para 39,04° na V3. Em aceleração forte com esterço, a V3 molhada atingiu 179,17° de deriva e 3,58 rad/s de guinada. Na frenagem em piso dividido molhado, a V3 registrou 144,23° contra 3,77° na V2. A V3 manteve os invariantes, mas esses resultados impedem qualificação de dirigibilidade. A relação traseira e os freios sem ABS/TC ajudam a explicar a demanda alta. A contribuição de cada hipótese ainda precisa de isolamento.

### Convergência e materiais

O RMS compara cada motor contra sua própria execução de 32 subpassos. A V2 recebeu a mesma fita de quatro subpassos da V3 em todos os casos. O conjunto predefinido inclui rolamento, degrau, reversão, aceleração em curva e travessia passiva, nos dois climas. A V1 só tem a resolução de tick disponível pelo adaptador usado.

| Média do RMS por grupo (m) | 4 subpassos | 8 subpassos | 16 subpassos |
|---|---:|---:|---:|
| V2 | 0,12984 | 0,03192 | 0,01063 |
| V3 | 0,07047 | 0,03006 | 0,00999 |
| V3, travessia seca a 27 m/s | 0,00147 | 0,00063 | 0,00021 |
| V3, frenagem em piso dividido molhado | 0,09317 | 0,04062 | 0,01371 |

O maior erro de trajetória a quatro subpassos no conjunto predefinido foi 0,291 m na reversão seca, abaixo do limite de 1 m. Os casos de travessia mais lenta, recuperação e frenagem em curva também convergiram nas métricas registradas. A travessia rápida manteve 25 ticks de exposição a materiais diferentes entre as rodas, a lenta manteve 50. A frenagem em piso dividido molhado mostra que uma trajetória pode convergir e ainda ser indesejável do ponto de vista físico ou de controle.

### Repetibilidade no navegador

A mesma fita molhada de reversão durou 240 ticks. O Chrome 159 confirmou o fingerprint derivado dos arquivos servidos e produziu duas execuções com digest idêntico. O Node 24.11.1 também foi exato em duas execuções próprias. Os digests integrais divergiram entre ambientes apesar de a posição final coincidir na precisão registrada. A garantia desta fase é apenas intra-ambiente. O teste Chrome usou uma página isolada sem importar o jogo. [Teste Chrome](../scripts/gt3_v3_browser.js)

## Desempenho offline

Três repetições de 600 ticks medidos por célula, após 300 ticks de aquecimento, sem renderização, IA adversária ou interação entre carros. Os resultados agregam as três janelas. A V1 usa atualização direta de carro no pad sintético. A V2 usa oito subpassos, com seu caminho de mundo na pista e passo isolado em piso uniforme. A V3 usa quatro. As diferenças entre os custos dos motores incluem resoluções e caminhos distintos.

| Núcleo e superfície | p95 por tick, 1 carro | p95 por tick, 10 carros | p95 por tick, 20 carros |
|---|---:|---:|---:|
| V1, pad plano | 0,006 ms | 0,021 ms | 0,045 ms |
| V2, piso uniforme | 0,019 ms | 0,208 ms | 0,331 ms |
| V2, consulta em pista | 0,043 ms | 0,290 ms | 0,496 ms |
| V3, piso uniforme | 0,012 ms | 0,073 ms | 0,141 ms |
| V3, consulta em pista | 0,016 ms | 0,113 ms | 0,219 ms |

Na V3 em pista, o p50 com dez carros foi 0,068 ms por tick, cerca de **1,71 µs por veículo-subpasso**, e a medição amostral separada de consulta de superfície somou 26,43 ms para 96 mil consultas. A amostragem de alocações estimou cerca de 180 kB por tick em piso uniforme e 272 kB com consulta e adaptador, para o mesmo grid de dez carros. Os valores incluem objetos coletados durante a janela e custo do adaptador. O orçamento offline de 1 ms para dez e 4 ms para vinte carros foi cumprido. O gate de RAF de **16,7 ms** é reservado para uma versão integrada. A coleta anterior da V2 de 16,8 ms permanece a referência histórica, com reprovação. [Benchmark](../scripts/gt3_v3_benchmark.mjs) · [RAF da fase 3.9.9](gt3_physics_v2_phase_3_9_9.md)

## Regressões, compatibilidade e Git

| Verificação | Resultado |
|---|---|
| Suítes Node | 126 testes históricos V2, 51 verificações complementares e quatro testes da V3 passaram |
| Trajetórias históricas | 98 ensaios controlados byte a byte iguais à 3.9.9, oito cenários solo exatos e 327 checkpoints de pelotão exatos |
| Teclado e V1 | Oito fitas Chrome com relógio controlado, 40 benchmarks V1 exatos e replays Senna e Verstappen com os hashes históricos |
| Captura humana | 7.538 ticks e 1.256 amostras exatas. Hash final `c431724c8ccca9eede4569b21ab04a16c052ef11c1e4f8f2967df540509c95e7` |
| Replays e cronometragem | A política finita manteve a física e descartou o cruzamento fora dos limites. Replay finito arquivado com 143 ticks e 23 amostras passou |
| Persistência, recordes e rollback | Verificações de núcleo, Chrome, reload, recordes por clima, matriz e fallback para V1 passaram |
| Contratos e isolamento | Contratos ML22 e ML3, lineage, preview de produção e 19 testes de multiplayer passaram |
| Build e Git | Seis arquivos idênticos à 3.9.9. `git diff --check` aprovado |

Checkout `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`. As pontas locais `main` e `origin/main` estão em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. As alterações anteriores permaneceram no checkout. A evidência da fase está em `.harness/logs/phase-4-0-0/`, incluindo `foundation-final.json.gz`, `cost.json`, `browser-v3-final.json` e `verification-summary.json`.

## Decisão

| Estado | Resultado |
|---|---|
| `V2_RECOVERY` | `INCOMPLETE` |
| `V3_ARCHITECTURE_DECISION` | `APPROVED` |
| `V3_EXPERIMENTAL_CORE` | `IMPLEMENTED` |
| `V3_NUMERICAL_VALIDATION` | `PASS` no conjunto definido |
| `V3_PHYSICAL_VALIDATION` | `PRELIMINARY` |
| `V3_HUMAN_ACCEPTANCE` | `NOT_TESTED` |
| `V3_PRODUCTION_READY` | `FALSE` |
| `READY_FOR_PROMOTION_REVIEW` | `NO` |
| `DEFAULT_PHYSICS` | `V1` |

A fundação passou nos critérios numéricos com orçamento offline suficiente. Antes de integrar ao jogo, a prioridade técnica é isolar frenagem assimétrica e aceleração em curva molhada, separando os efeitos do freio, da transmissão e da lei de pneu em novos ensaios controlados. O estado desse trabalho não qualifica uma candidata humana.
