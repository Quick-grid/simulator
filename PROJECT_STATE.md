# Estado do projeto

## Fase 4.7.2 — recuperação seletiva

- Inventário parcial e backup local verificado. Critérios registrados antes dos testes. Próxima etapa integra a fundação recuperada sem mudar V1 ou V2.

- Nove testes mecânicos aprovados, 44.000 pontos idênticos. Voltas secas válidas nos três tetos sem atraso adicional. Falha de frenagem assimétrica e atrasos preservados. Próxima etapa valida o servidor privado.

- Servidor isolado e interface experimental. Solo e dupla concluíram em relógio real, com 4.510 comparações iguais e 39.266 registros reproduzidos. Acesso humano bloqueado. Próximas verificações cobrem RAF, regressões e segurança.

- Paddock, pista, câmera, sprites, minimapa e HUD originais reutilizados sem importar o runtime convencional no cliente. Replay corrigido, três verificações de segurança e três complementares de transmissão passaram. Frenagem split reprovada nos dois climas. Próxima ação consolida RAF e regressões.

- Quinze janelas com foco confirmado deram p95 de 16,8 ms. Limite de 16,7 ms reprovado e complemento apenas diagnóstico. Acesso humano bloqueado. Procedimento privado documentado sem abrir túnel. Próxima ação confere a volta integral, regressões e manifesto.

- [Relatório 4.7.2](docs/gt3_physics_v3_phase_4_7_2.md) e manifesto público conferidos. Volta completa em Chrome com 13.637 intervalos e p95 de 16,8 ms. Regressão V2 passou isolada após pausas sob concorrência. Nível A disponível, B bloqueado e C sem autorização. V1 padrão. Próxima ação investiga instabilidade split sem ABS e repete desempenho e segurança antes de qualquer acesso humano.

## Fase 4.7.1 — qualificação parcial na referência 4.1.0

22/12/2026. Branch indicada `codex/gt3-physics-v3-phase-4-1-0`, HEAD `643156c9`. A revisão posterior reportada em `61a82bd`, suas alterações locais, o laboratório integrado e o manifesto final não estão nesta árvore. Não reconstruir a versão ausente. O [relatório da fase](docs/gt3_physics_v3_phase_4_7_1.md) e as [evidências](docs/gt3_physics_v3_phase_4_7_1_evidence.json) separam os resultados históricos dos obtidos aqui. Continuidade local em `.harness/logs/phase-4-7-1/continuity.json`.

Chrome visível com nove janelas válidas. Página vazia, V1 e V2 histórica tiveram RAF p95 de 16,8 ms contra o limite de 16,7 ms. Contribuição ambiental parcial. Foram confirmados 40 cenários V1 com hash oficial, 141 testes com finais de linha originais, 170 simulações da fundação, gate de 426 verificações e build, persistência e rollback históricos. A validação de 216 eventos WASD ocorreu sem veículo. Faltam a versão posterior, qualificação de RAF V3, dirigibilidade, corrida em tempo real e auditoria da instalação segregada. Serviço experimental desligado.

**V3_RAF_GATE=FAIL**, **V3_LEVEL_A=PASS** (histórico), **V3_LEVEL_B=BLOCKED**, **V3_LEVEL_C=NOT_AUTHORIZED**, **V3_HUMAN_ACCEPTANCE=NOT_TESTED**, **READY_FOR_PROMOTION_REVIEW=NO**, **DEFAULT_PHYSICS=V1**.

## Fase 4.1.0 — pneus, aderência combinada e split-µ da V3

Reproduzidos exatamente os quatro ensaios originais de aceleração em curva e frenagem assimétrica. A saturação traseira precedeu a deriva molhada. No split-µ, o momento de guinada por força longitudinal assimétrica precedeu a rotação e o bloqueio medido após o contato. A sonda `4.1.0-grip-reserve-probe-1` reduziu os picos dos episódios-alvo molhados, mas deixou o carro a 32,90 km/h ao fim da janela de parada e introduziu uma rotação em curva seca reservada. Sonda rejeitada. Fingerprint `4fdd7de78cee9be6d2e7ae2212d9fb5c3753191f8d3e1d933b6ecc6914a8862c`.

**V3_TIRE_MODEL_VALIDATION=PARTIAL**, **V3_COMBINED_GRIP=FAIL**, **V3_CORNER_ACCELERATION=FAIL**, **V3_SPLIT_MU_BRAKING=FAIL**, **V3_NUMERICAL_VALIDATION=PASS**, **V3_RUNTIME_DETERMINISM=PASS**, **V3_CROSS_RUNTIME_DETERMINISM=NOT_REQUIRED**, **V3_PHYSICAL_VALIDATION=PARTIAL**, **V3_HUMAN_ACCEPTANCE=NOT_TESTED**, **V3_PRODUCTION_READY=FALSE**, **READY_FOR_PROMOTION_REVIEW=NO**, **DEFAULT_PHYSICS=V1**.

Validação final de 502 execuções, 37.200 pontos de força, sete testes V3 e repetição exata das 170 simulações da fundação. O p95 offline com dez carros foi 0,419 ms no original e 0,457 ms com a sonda. Gate de RAF integrado pendente. As regressões históricas passaram, incluindo 126 testes V2, 327 checkpoints, captura humana exata e build idêntico.

Relatórios em `docs/gt3_physics_v3_phase_4_1_0.md`, `docs/gt3_physics_v3_tire_dynamics.md`, `docs/gt3_physics_v3_combined_grip_validation.md` e `docs/gt3_physics_v3_split_mu_validation.md`. Evidências em `.harness/logs/phase-4-1-0/`. A recomendação para a fase 4.2 é isolar pressão de freio por roda e controle de torque em ensaios separados, incluindo distância de parada e reserva lateral no critério.

## Fase 4.0.0 — fundação experimental da Physics V3

O ADR aprovou um núcleo independente de quatro rodas com contato implícito dissipativo, calibração preliminar própria e resolução padrão de quatro subpassos a 60 Hz. A revisão `4.0.0-planar-passive-1` tem fingerprint `3180c68b2b4fc62454613099e274ee903f86d8915726e4de6c84bee893bfd762`. A V3 está restrita ao harness e à verificação em página Chrome isolada. O digest do estado repetiu exatamente dentro de cada ambiente, com diferença entre Node e Chrome.

**V2_RECOVERY=INCOMPLETE**, **V3_ARCHITECTURE_DECISION=APPROVED**, **V3_EXPERIMENTAL_CORE=IMPLEMENTED**, **V3_NUMERICAL_VALIDATION=PASS**, **V3_PHYSICAL_VALIDATION=PRELIMINARY**, **V3_HUMAN_ACCEPTANCE=NOT_TESTED**, **V3_PRODUCTION_READY=FALSE**, **READY_FOR_PROMOTION_REVIEW=NO**, **DEFAULT_PHYSICS=V1**.

Foram executadas 170 simulações e passaram quatro testes próprios da V3. O RMS médio de posição contra 32 subpassos caiu de 7,05 cm a quatro subpassos para 1,00 cm a dezesseis. O custo offline p95 com consulta de superfície foi 0,113 ms por tick em dez carros. A V3 ainda perde controle sob aceleração em curva e frenagem assimétrica molhadas. O gate integrado de RAF aguarda candidata. Passaram as regressões históricas e o build ficou idêntico à 3.9.9.

Entregáveis em `docs/gt3_physics_v3_phase_4_0_0.md`, `docs/gt3_physics_v3_architecture.md`, `docs/gt3_physics_v3_mathematical_model.md` e `docs/gt3_physics_v3_validation_plan.md`. Evidências em `.harness/logs/phase-4-0-0/`. Próxima investigação proposta no relatório, com foco em frenagem assimétrica e aceleração em curva molhada.

## Fase 3.9.9 — estabilidade numérica e interação de superfícies

Reproduzidos 10,541 m de diferença final entre 32 e 64 subpassos no incidente B e 0,139 m com asfalto uniforme. Uniformizar apenas a aderência longitudinal reduziu a diferença para 0,151 m. A mesma sequência de materiais prescrita preservou 9,638 m de divergência. Prescrever e conferir as duas reduções de marcha em todas as resoluções deixou 13,420 m de diferença. A causa é parcial e envolve o acoplamento da aderência longitudinal variável à dinâmica discreta.

**SURFACE_INTERACTION_ANALYSIS=COMPLETE**, **NUMERICAL_ROOT_CAUSE=PARTIAL**, **NUMERICAL_CONVERGENCE=FAIL**, **NUMERICAL_CORRECTION=REJECTED**, **HUMAN_DRIVING_RECOVERY=INCOMPLETE**, **GT3_EXTERNAL_CALIBRATION=PRELIMINARY**, **HUMAN_ACCEPTANCE=FAIL_PENDING_RETEST**, **READY_FOR_PROMOTION_REVIEW=NO**, **V2_DEFAULT=FALSE**.

O ponto médio previsto aumentou o RMS médio de 0,10925 m para 0,11092 m a oito subpassos e ficou restrito ao harness. RAF p95 de 16,8 ms nos três ensaios históricos e no agregado experimental, acima de 16,7 ms. As regressões históricas, a captura humana exata, os contratos e o build idêntico à 3.9.8 passaram. A V1 segue como padrão. Nenhuma candidata humana foi disponibilizada.

Relatórios em `docs/gt3_physics_v2_phase_3_9_9.md`, `docs/gt3_physics_v2_numerical_convergence.md` e `docs/gt3_physics_v2_surface_interaction_analysis.md`. Evidências em `.harness/logs/phase-3-9-9/`. Uma próxima etapa deve isolar o acoplamento de slip longitudinal, controles e transmissão em uma transição controlada, com coincidência dos eventos em tempo físico.

## Fase 3.9.8 — auditoria estrutural da Physics V2

O modelo de quatro rodas foi auditado em forças, momentos, carga, passividade, resposta transitória e resolução temporal. O episódio B variou 10,54 m entre 32 e 64 subpassos nas superfícies da pista e 0,14 m com asfalto uniforme. O protótipo `3.9.8-passive-lateral-reversal` eliminou a supressão de força durante a reversão, sem reduzir a mediana da deriva nos incidentes secos. Reprovou também no limite de saídas de um cenário independente. Permanece restrito ao harness, com fingerprint `6190d01aca9a49024ed9862b72d34e4266b60166a863543c14e6aabe92260b29`.

**PHYSICS_ARCHITECTURE_AUDIT=COMPLETE**, **STRUCTURAL_LIMITATION=IDENTIFIED**, **EXPERIMENTAL_MODEL=REJECTED**, **GT3_EXTERNAL_CALIBRATION=PRELIMINARY**, **HUMAN_DRIVING_RECOVERY=INCOMPLETE**, **HUMAN_ACCEPTANCE=FAIL_PENDING_RETEST**, **READY_FOR_PROMOTION_REVIEW=NO**, **V2_DEFAULT=FALSE**.

Passaram 126 testes V2, 98 ensaios históricos, oito fitas de teclado, oito cenários solo, 327 checkpoints, 40 benchmarks V1, captura humana exata, replays, cronometragem, persistência, rollback, contratos, multiplayer e build idêntico à 3.9.7. RAF p95 histórico de 18,2 ms em três janelas, acima de 16,7 ms. A página vazia e o protótipo também marcaram 18,2 ms. O [DEV local](http://127.0.0.1:5192/#race) oferece V1 e V2 histórica.

Entregáveis em `docs/gt3_physics_v2_phase_3_9_8.md`, `docs/gt3_physics_v2_architecture_audit.md` e `docs/gt3_physics_v2_model_comparison.md`. Evidências em `.harness/logs/phase-3-9-8/`. O próximo ensaio deve separar aderência e rolamento na transição de zebra de B e alinhar a ativação dos caps de força e a transferência de carga ao primeiro desvio entre resoluções.

## Fase 3.9.7 — recalibração experimental GT3

Foram comparadas 16 alterações isoladas e seis combinações com a captura humana, controle em malha fechada e ensaios de envelope. Nenhuma cumpriu os critérios. O limiar de TC de 0,078 baixou o pico de deriva de 30,51° para 29,70° e os ticks fora de 32 para 29 no episódio C, sem reduzir a mediana seca. A revisão `3.9.7-gt3-tc-078` tem identidade e fingerprint próprios, uso restrito a ensaios automatizados e V2 histórica preservada. A captura humana original reproduziu exatamente 7.538 ticks e 1.256 amostras. A cronometragem finita preservou a física.

**EXPERIMENTAL_HANDLING_QUALIFICATION=FAIL**, **HUMAN_DRIVING_RECOVERY=INCOMPLETE**, **HUMAN_ACCEPTANCE=FAIL_PENDING_RETEST**, **GT3_EXTERNAL_CALIBRATION=PRELIMINARY**, **READY_FOR_PROMOTION_REVIEW=NO**, **V2_DEFAULT=FALSE**.

O novo RAF p95 da V2 histórica foi 16,8 ms em três janelas válidas, acima do gate de 16,7 ms. O [DEV local](http://127.0.0.1:5192/#race) oferece a V1 e a V2 histórica. Relatório e gráficos em `docs/gt3_physics_v2_phase_3_9_7.md`, evidências em `.harness/logs/phase-3-9-7/`. O próximo ensaio deve medir a defasagem de força lateral por eixo com alívio de acelerador, carga e contraesterço e repetir a qualificação em cenário independente.

Passaram 126 testes V2, quatro testes novos, 98 ensaios históricos e 98 experimentais, oito fitas de teclado, oito cenários solo, 327 checkpoints, 40 benchmarks V1, replays, cronometragem, persistência, recordes, rollback, contratos, multiplayer e isolamento de produção. O build é byte a byte igual ao da fase 3.9.6.

## Fase 3.9.6 — reprodução humana e cronometragem

Captura humana de Interlagos seco recebida e verificada pelo SHA-256 `d7462d507c03097ba7fd7b61aa3d39a347bbe03e5bdc8206cce1b419893c4c66`. Replay exato no Chrome com 7.538 ticks e 1.256 amostras. A política histórica registrou chegada a mais de 69 m do centro com volta inválida. A revisão `finite-timing-gates/1` no treino solo DEV conserva o estado físico e impede essa chegada. A dinâmica 3.9.5 foi preservada. Há referências externas verificadas de potência e tempo de volta. A qualificação dinâmica do carro e a aceitação humana seguem pendentes.

**HUMAN_SESSION_CAPTURE=AVAILABLE**, **HUMAN_INCIDENT_REPRODUCTION=PASS**, **INCIDENT_ROOT_CAUSE=PARTIALLY_IDENTIFIED**, **TRACK_LIMIT_VALIDATION=PASS**, **GT3_EXTERNAL_CALIBRATION=PRELIMINARY**, **HUMAN_DRIVING_RECOVERY=INCOMPLETE**, **HUMAN_ACCEPTANCE=FAIL_PENDING_RETEST**, **READY_FOR_PROMOTION_REVIEW=NO**, **V2_DEFAULT=FALSE**.

Os 126 testes Node V2, os 98 ensaios controlados, as oito fitas de teclado e os 327 checkpoints de pelotão foram verificados. Passaram também os 40 benchmarks V1, as oito voltas solo, a matriz de navegador, a persistência após reload e o build idêntico. As repetições de interface com relógio controlado estão registradas no relatório. O gate canônico RAF registrou 33,3 ms para um limite de 16,7 ms e continua bloqueando a promoção. Relatórios em `docs/gt3_physics_v2_phase_3_9_6.md` e `docs/gt3_physics_v2_external_calibration_references.md`. Evidências em `.harness/logs/phase-3-9-6/`. O próximo teste humano usa **Physics V2 — Laboratório → Iniciar solo com captura** na [candidata DEV](http://127.0.0.1:5192/#race), mantendo a opção de cronometragem da 3.9.6.

## Fase 3.9.5 — aderência e estabilidade dinâmica

15/12/2026. Checkout ativo `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`. Objetivo de caracterizar a perda de aderência relatada e coletar a primeira perda de controle em uma tentativa humana. A saturação traseira e a contribuição do freio-motor foram reproduzidas em uma perturbação forte no seco. A intervenção isolada no harness não resolveu o molhado e aumentou o desvio lateral no seco. A dinâmica e as revisões históricas foram preservadas.

**VEHICLE_GRIP_RECOVERY=INCOMPLETE**, **HUMAN_INCIDENT_CAPTURE=READY**, **HUMAN_ACCEPTANCE=FAIL_PENDING_RETEST**, **READY_FOR_PROMOTION_REVIEW=NO**, **V2_DEFAULT=FALSE**. A captura opt-in do laboratório exporta tentativas interrompidas e verifica a reprodução exata com o mesmo Chrome/Windows e as mesmas fontes. A validação reproduziu 142 ticks e 23 amostras físicas após recarregar. Ainda falta uma captura de condução humana.

Passaram 122 testes V2, oito ensaios de teclado, a matriz A–L de 98 execuções, oito voltas solo, checkpoints das quatro políticas, 40 benchmarks V1, replays históricos, persistência, recordes, rollback, matriz de navegador, contratos, lineage, multiplayer e build idêntico. O RAF p95 canônico foi de 16,8 ms para o limite de 16,7 ms. Evidências em `.harness/logs/phase-3-9-5/` e no relatório `docs/gt3_physics_v2_phase_3_9_5.md`.

O próximo dado é a primeira perda de controle em ritmo habitual no [DEV local](http://127.0.0.1:5192/), em **Corrida rápida → Physics V2 — Laboratório → Iniciar solo com captura**. Ao retomar, confira o Git e a evidência antes de avaliar uma revisão da física.

## Fase 3.9.4 — recuperação da dirigibilidade humana

15/12/2026. A avaliação humana inicial reprovou a V2. O avaliador não conseguiu completar uma volta. Recordes e replays foram classificados tecnicamente como `NOT_TESTED` nessa avaliação. A observação literal e os resultados originais estão em `docs/gt3_physics_v2_human_acceptance_initial.md`.

Passaram os 122 testes V2, oito novas sessões de teclado, oito voltas solo, os checkpoints das quatro políticas de pelotão, 40 benchmarks V1, replays históricos, persistência, recordes, rollback, contratos, lineage, multiplayer e build. O RAF p95 canônico ficou em 16,9 ms, acima do limite de 16,7 ms. A V2 freia ao segurar S após parar, enquanto a V1 permite recuar. A sessão humana original não fornece dados suficientes para atribuir a reprovação a essa diferença. O código produtivo foi preservado.

**HUMAN_DRIVING_RECOVERY=INCOMPLETE**, **HUMAN_ACCEPTANCE_CURRENT=PENDING_RETEST**, **READY_FOR_PROMOTION_REVIEW=NO** e **V2_DEFAULT=FALSE**. A candidata local continua em [127.0.0.1:5192](http://127.0.0.1:5192/). Ao retomar, confira o checkout e use o roteiro do relatório `docs/gt3_physics_v2_phase_3_9_4.md` para caracterizar a primeira perda de controle em Interlagos seco. Evidências em `.harness/logs/phase-3-9-4/`.

## Fase 3.9.3 — qualificação final de performance

10/12/2026. A candidata local está disponível em [127.0.0.1:5192](http://127.0.0.1:5192/). O gate canônico falhou com RAF p95 de **18,2 ms** contra **16,7 ms**, em 18 janelas válidas. A página vazia ficou em 18,1 ms e os grids V1/V2 entre 18,1 e 18,2 ms. **PERFORMANCE_BLOCKED_NATIVE_FRAME_PACING** identifica a cadência observada como bloqueio, com causa nativa específica em aberto. Código produtivo preservado.

Passaram 122 testes V2, oito voltas solo, 93 checkpoints de cada política estabilizada, buffered e free, 48 de B, 40 benchmarks V1, replays históricos, persistência após reload, recordes, rollback, multiplayer e produção. O build gerou os seis arquivos históricos com SHA-256 idêntico. **REGRESSION=PASS**, **DETERMINISM=PASS**, **HUMAN_ACCEPTANCE=PENDING**, **READY_FOR_PROMOTION_REVIEW=NO** e **V2_DEFAULT=FALSE**.

Relatório em `docs/gt3_physics_v2_phase_3_9_3.md`. Evidências em `.harness/logs/phase-3-9-3/`. Ao retomar, conferir o checkout ativo e colher a decisão humana. A próxima confirmação de performance depende de um ambiente físico autorizado e conserva o protocolo e o limite atuais.

## Fase 3.9.2 — persistência local e revisão da promoção

10/12/2026. Especificação recebida integralmente. Checkout `simulator/` na branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`. Snapshot da 3.9.1 verificado com 360 entradas idênticas. Evidências desta fase em `.harness/logs/phase-3-9-2/`.

Recordes de voltas válidas e replays determinísticos usam IndexedDB local da candidata. O Chrome reproduziu 35.331 ticks, dez checkpoints e o resultado final após recarregar a página. Passaram 122 testes Node V2 (119 existentes e três de persistência), oito solos, 93 checkpoints por política de pelotão, 40 benchmarks V1, replays históricos, GT3, controles, multiplayer, ML e lineage. O Chrome validou 24 combinações, seis alternâncias, rollback, determinismo e isolamento da produção. Os seis arquivos do build repetiram os hashes históricos.

A última matriz de apresentação teve 24 janelas válidas. RAF p95 de 16,8 ms no cenário histórico e nas candidatas de 10/20 carros. Página vazia com p95 de 17,0 ms. **PERFORMANCE_DIAGNOSIS=PARTIAL**, **RAF_HISTORICAL_GATE=FAIL**, **HUMAN_ACCEPTANCE=PENDING**, **READY_FOR_PROMOTION_REVIEW=NO**, **V2_DEFAULT=FALSE**, **NEXT_PHASE=NOT_STARTED**.

O relatório é `docs/gt3_physics_v2_phase_3_9_2.md`. Para retomar, conferir o Git e o relatório no mesmo checkout. A avaliação humana pode usar as seis combinações de Interlagos no servidor de desenvolvimento, com Precisão 3.7.1 e telemetria opcional. A rodada de investigação de apresentação está encerrada. Multiplayer e produção seguem V1.

## Checkpoint para o GitHub — 08/12/2026

As alterações acumuladas do checkout `simulator/` até a fase 3.9.1 formam o checkpoint da branch `codex/gt3-physics-v2-phase-3-9-0`, com destino a `origin`. A matriz de navegador agora espera a interface de corrida V1 ficar visível antes de voltar ao paddock.

Passaram 119 testes V2, 51 verificações de GT3 e controles, as 426 verificações do gate ML2.2 com build, os contratos ML3.5/ML3.6 e os testes de navegador. A matriz confirmou 24 combinações e seis alternâncias V1/V2. O teste em produção confirmou o isolamento da candidata. As evidências locais estão em `.harness/logs/github-push-2026-12-08-e6da5534/`.

A aceitação humana e o limite histórico de RAF continuam pendentes para a avaliação da promoção.

## Fase 3.9.1 — qualificação final concluída, promoção pendente

Especificação recebida integralmente em 03/12/2026. Checkout existente e alterações locais preservados na branch `codex/gt3-physics-v2-phase-3-9-0`; snapshot verificado de 360 arquivos em `../Quick-grid-validation/gt3-phase-3-9-1/`, SHA-256 `b80ecf3fb8b9c837a0bfdf3fc54832a52d04d8e6b9f370ae726a1d9f5870e697`. Manifesto, snapshot e evidências da 3.9.0 conferidos antes de editar. Sem cópia de desenvolvimento, commit ou promoção. Relatório: `docs/gt3_physics_v2_phase_3_9_1.md`; novas evidências em `.harness/logs/phase-3-9-1/`.

Passaram 119 testes V2 (116 preservados + três novos), oito solos, 93 checkpoints de cada política de pelotão, 40 benchmarks V1, replays, GT3/controles, multiplayer, ML/lineage e isolamento de produção. Os seis arquivos dos builds inicial e final são idênticos ao baseline. A matriz Chrome cobriu 24 combinações e seis alternâncias V1/V2: 36 criações/descartes sem RAF pendente ou aumento de listeners. Um segundo ensaio encerrou vinte candidatas e cinco sessões V1, com heap retido observado de 7,62–8,59 MiB após aquecimento e GC explícito de diagnóstico.

A única otimização foi tornar o relógio detalhado de profiling opcional na candidata. O crossover de três janelas por modo/grid mostrou JS p95 ligado/desligado de 9,6/8,7 ms (10 carros) e 13,4/11,2 ms (20), sem alterar física ou IA. A matriz A–D inicial tinha RAF p95 18,3 ms; o cenário histórico também 18,3 ms. Depois houve mudança de cadência já na página vazia, incluindo um pico de 300,7 ms. Candidata final com p95 16,8 ms e crossover 16,8–16,9 ms: **RAF_HISTORICAL_GATE=FAIL**. Diagnóstico **PARTIAL**, sem atribuição causal nativa fechada.

`quickRaceRelease.js` prepara seleção reversível e fixa política estabilizada; V1 continua padrão, V2 apenas local, produção/multiplayer V1. Telemetria local identifica a física. Recordes e replay persistente próprios da candidata continuam ausentes, sem mistura com dados históricos. **HUMAN_ACCEPTANCE=PENDING**, **READY_FOR_PROMOTION_REVIEW=NO**, **V2_DEFAULT=FALSE**, **NEXT_PHASE=NOT_STARTED**. Ao retomar, conferir Git/manifesto reais e executar avaliação humana reproduzível e investigação de apresentação antes de discutir promoção; nenhuma próxima fase foi iniciada.

## Fase 3.9.0 — corrida rápida candidata V2

Checkout ativo `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`. Snapshot verificado de 354 arquivos em `../Quick-grid-validation/gt3-phase-3-9-0/`. O seletor local fica em **Corrida rápida → Física da corrida**. A candidata usa o motor do laboratório, a Precisão 3.7.1 e o planejador estabilizado, com quatro pistas e opção de exportar classificação V2 em JSON. A Physics V1 é padrão, com produção e multiplayer preservados.

Passaram as verificações de largada, grids de 1, 2, 4, 10 e 20 carros, colisão intencional, pausa, bandeirada, DNF, repetição determinística, descarte e retorno à V1. Os benchmarks históricos, os oito solos e as evidências de pelotão foram preservados. O RAF p95 foi 18,2 ms com 10 e 20 carros, acima de 16,7 ms. O relatório está em `docs/gt3_physics_v2_phase_3_9_0.md` e as evidências em `.harness/logs/phase-3-9-0/`. Para retomar, confira a aceitação humana pendente e a cobertura dos quatro circuitos antes de discutir promoção.

## Fase 3.8.1 — encerramento da qualificação competitiva

A especificação complementar foi conferida até `END_OF_SPECIFICATION=TRUE`. O snapshot de partida de 349 arquivos e o manifesto de encerramento estão em `../Quick-grid-validation/gt3-phase-3-8-1-completion/`. O relatório completo está em `docs/gt3_physics_v2_phase_3_8_1_completion.md`. A investigação usou o checkout ativo `simulator/` na branch `codex/gt3-physics-v2-phase-3-8-1`.

Em pelotão, o candidato `buffered` completou 26 cenários limpos e manteve os dois contatos do estresse. Preservou os 14 pares de ultrapassagem e acrescentou um em Monza. Os ganhos em pista seca foram parciais. O candidato `free` foi rejeitado por um contato e saída em Spa molhado. Ambos são opções de benchmark. O laboratório com adversários continua com a 3.8 estabilizada.

O Elite solo ficou no máximo 0,63% atrás da referência independente. Os alvos de ápice em Interlagos seguiram pendentes. Passaram 113 testes V2, 40 benchmarks V1 e o build de produção. Veredito competitivo `PARTIAL` e prontidão para preparar migração `NO`. O gate RAF histórico e a aceitação humana seguem pendentes. Evidências em `.harness/logs/phase-3-8-1-completion/`.

## Fase 3.8.1 — qualificação solo Elite

Checkout ativo `simulator/`, branch local `codex/gt3-physics-v2-phase-3-8-1`. O trabalho de partida foi preservado em snapshot de 345 arquivos em `../Quick-grid-validation/gt3-phase-3-8-1/`. A política `3.8.1-elite-qualification-1` opera no laboratório com um único bot Elite. A Physics V1 continua padrão. O pelotão usa `3.8-competitive-2`.

Oito voltas limpas ficaram de 7,90% a 14,23% mais rápidas. Interlagos seco passou de 137,81 s para 121,21 s. Foram reproduzidos 93 checkpoints de 27 cenários, as 14 ultrapassagens dos grids variados e 40 benchmarks V1. Suítes V2, Chrome, GT3, multiplayer, contratos ML e build passaram. O gate RAF histórico continua fora do limite e a condução humana manual segue pendente. O relatório e os critérios estão em `docs/gt3_physics_v2_phase_3_8_1.md`, com evidências em `.harness/logs/phase-3-8-1/`.

Ao retomar, confira se houve complemento da especificação enviada, que terminou no item 4, e use o relatório para comparar futuras melhorias nos pontos de ápice da C1 e da C3. O laboratório continua disponível em `http://127.0.0.1:5173/` enquanto o servidor local estiver ativo.

## Estabilização da Fase 3.8 — ritmo em pelotão

No checkout `simulator/`, branch `codex/gt3-physics-v2-phase-3-8`. Os níveis 3.8 do laboratório usam a versão `3.8-competitive-2` com reserva de aceleração em circuitos fechados. Em Interlagos, a mediana do grid de 10 com ritmos variados caiu de 185,53 s para 177,67 s e o tempo de acelerador pleno em reta subiu de 12,07% para 18,33%. Foram mantidas 14 ultrapassagens no conjunto que tinha 12. O cenário de estresse preservou seus dois contatos. Os demais ficaram limpos.

Relatório em `docs/gt3_physics_v2_phase_3_8_stabilization.md`. Snapshot e manifesto em `../Quick-grid-validation/gt3-phase-3-8-stabilization/`. Logs em `.harness/logs/phase-3-8-stabilization/`. Regressões incluem 109 testes V2, 27 cenários, navegador, V1 e build. Avaliação humana segue pendente. O gate histórico RAF segue não atendido. Para retomar, confira este relatório e o estado Git no mesmo checkout.

## Fase 3.8 — IA competitiva

03/12/2026. Checkout ativo `simulator/`, branch local `codex/gt3-physics-v2-phase-3-8`. Snapshot inicial da 3.7.1 em `../Quick-grid-validation/gt3-phase-3-8/`, com 339 arquivos verificados. Relatório `docs/gt3_physics_v2_phase_3_8.md`. A linha cúbica, perfil longitudinal e controlador 3.8 são opt-in no laboratório. O RacePlanner da 3.5.1 assume as disputas dentro da janela de segurança. Os cinco níveis e três estilos alteram comandos e margens, usando a mesma física.

Resultado **PARCIAL**. Oito voltas solo limpas com ganho mediano de 12,86%. Os grids variados preservaram 12 passes, com os dois contatos do estresse intencional. O ganho em pelotão não foi uniforme e o acelerador pleno em reta caiu em sete das oito voltas. Avaliação humana da Precisão 3.7.1 pendente e gate RAF histórico não atendido.

Regressões concluídas. Passaram 108 testes V2, 25 corridas históricas com hashes e checkpoints idênticos, 16 verificações funcionais e seis de determinismo no Chrome. V1 reproduziu 40 benchmarks e os replays Senna e Verstappen. Build, GT3, multiplayer e contratos ML passaram. As seis janelas RAF do navegador mediram p95 de 16,8 ms. Evidências em `.harness/logs/phase-3-8/` e manifesto junto ao snapshot.

O trabalho seguinte em eventual nova tarefa é melhorar os trechos em tráfego e a manutenção de trajetória nas transições. Dev local em `http://127.0.0.1:5173/`. Retome pelo relatório e por este arquivo, mantendo o checkout existente.

## Fase 3.7.1 — direção por teclado

26/11/2026. Branch local `codex/gt3-physics-v2-phase-3-7-1`, no checkout ativo `simulator/`. HEAD `335c266e5d3f3111a2230d4154de4645639b45c2`, main `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. Alterações anteriores preservadas em snapshot verificável de 334 arquivos em `../Quick-grid-validation/gt3-phase-3-7-1/`.

O objetivo foi dar precisão aos toques curtos e preservar a resposta ao segurar, soltar e inverter. O padrão do laboratório é **Precisão 3.7.1**. O perfil 3.7 permanece disponível. Primeiro pedido de esterço a 160 km/h caiu de 2,18° para 1,64°. A partir de 23 m/s, a rampa dura 50 ms. O perfil mantém a autoridade de contraesterço solicitado e limpa teclas durante pausa e perda de foco. Código físico, IA competitiva e comandos do diagnóstico preservados.

No seguidor roteirizado seco, C1 pelo centro a partir de 90 km/h chegou ao ápice a 87,6 km/h. C3 a partir de 160 km/h chegou ao ápice a 151,8 e saiu a 156,1 km/h. Ambas limpas. Comandos de contraesterço reproduziram os tempos de recuperação da 3.7. A matriz variando cadência de decisão passou 28/35, contra 27/35 da 3.7. O relatório registra as condições e limites.

Verificações confirmadas incluem 104 testes V2, 16 ensaios físicos, 16 testes funcionais no navegador, seis de determinismo, 25 corridas V2 com hashes históricos idênticos, replay de teclado no Chrome, 40 benchmarks V1 idênticos, replays de Senna e Verstappen, GT3, multiplayer, ML, lineage e build. A evidência está em `.harness/logs/phase-3-7-1/`, com manifesto de entrega na pasta de validação.

Implementação técnica aprovada. Avaliação humana pendente porque o usuário informou que não pode testar nesta fase. Gate RAF histórico de 16,7 ms não atendido. Dev em `http://127.0.0.1:5173/`. A próxima avaliação humana fica para quando houver disponibilidade. Preserve este checkout e reabra o contexto por este arquivo e pelo relatório ao retomar. Nenhum avanço para a Fase 3.8 nesta entrega.

## Histórico da Fase 3.7

Atualizado em 26/11/2026. Único checkout ativo: simulator/. Branch codex/gt3-physics-v2-phase-3-7. HEAD 335c266e5d3f3111a2230d4154de4645639b45c2; main cdf21e8c840c3b9973c7060bd170c1869cc52aa3. Nenhum commit/push/merge/deploy/migração nesta tarefa.

## Objetivo e decisão

Melhorar a dirigibilidade humana da V2 sem mudar V1 nem aumentar arbitrariamente aderência. Usuário ainda relata saídas e dificuldade de recuperação. Referências fornecidas pelo usuário: C1 ~90 km/h, C3 ~160 km/h; pediu usar passagem de bot como comparação. São estimativas, não telemetria de GT3 real. Veredito local PARCIAL, sem aprovação humana da variante final. V1 continua padrão; V2 experimental. Não iniciar Fase 3.8, treinamento, 3D ou IA V1 automaticamente.

## Implementação entregue

- Direção de teclado 3.7-keyboard-wheel-request-2: amplitude dependente da velocidade, contraesterço ampliado somente se solicitado pelo piloto e oposto à rotação; rack/taxa/forças originais. Raw 3.6 e bounded anterior disponíveis.
- Telemetria por roda e estado renderizável planar SI retornam cópias; sem contrato humano V3/upload/treinamento.
- Presets C1/C3/C6 no navegador. Bot de diagnóstico de um carro, explicitamente separado da IA competitiva. Somente comandos físicos; condição inicial declarada, término na saída física do trecho. C1/C6 analógico, C3 seguidor de teclado a 200 ms. Não alterar o RacePlanner para fingir recuperação de ritmo.
- Arquivos existentes alterados pela implementação: src/lab/browserV2.js, input.js, session.js, v2Race.js. Novos: steering.js, handlingReadout.js, renderState.js, handlingScenarios.js, diagnosticDriver.js; scripts/gt3_v2_handling_trials.js e test_gt3_v2_handling.js; relatório docs/gt3_physics_v2_phase_3_7.md.
- AGENTS.md foi atualizado pelo usuário e preservado. docs/gt3_physics_v2_phase_3_6_2.md já estava modificado antes da fase e foi preservado. .serena/ é metadado local da ferramenta, não código a publicar.
- src/physics/, IA de corrida, backend, contratos ML e manifests congelados inalterados.

## Resultados essenciais

- Teclado roteirizado mantido 200 ms: original 0/22 limpos; candidato 1 12/22, candidato 2 11/22. Não esconder o caso molhado perdido pelo candidato 2. Seco C1 70/80 e C6 até 100 limpos; molhado C1 até 70 e C6 até 80 nesse seguidor. Não são limites universais.
- Recuperação controlada: candidato 2 ~0,75 s seco / 0,88 s molhado com decisões 100 ms; candidato 1 não recupera molhado na janela de 4 s do teste. Não garante recuperar qualquer rodada.
- Bot de diagnóstico integrado, seco: C1 inicial90, mínimo84,43, ápice86,59, saída87,15 km/h; C3 inicial160, mínimo151,18, ápice151,74, saída156,18. Zero off ticks/contatos. C3 repetiu em tempo real no Chrome com hash idêntico. No molhado, 160 falha. A matriz integrada também preserva várias falhas dos probes analógicos.
- Bot competitivo inalterado: C1 ápice46,6–50,1 e C3 80,9–87,2 km/h. Margens do planejador conservadoras; sua otimização exige tarefa própria. O probe não equivale a cumprir ritmo competitivo ou corrida completa.
- Geometria: comprimento4311,8325 m contra4309 oficial; largura24 m contra12–15 oficial. Raio C1±7m27,72; C6 40,49; C3 apresenta ruído local. Planar, zebras físicas contínuas e não totalmente coincidentes com pintura visual; sem dados de muro real inventados. Física não recalibrada.

## Testes e evidências

Relatório completo: docs/gt3_physics_v2_phase_3_7.md. Evidências anteriores em ../Quick-grid-validation/gt3-phase-3-7/. Logs extensos novos em .harness/logs/phase-3-7/, Git-ignore confirmado antes da gravação. Não apagar/reescrever históricos.

- 99/99 finais: 83 herdados +16 novos. Integração focada25/25. Browser 16 funcionais,6 determinismo, 25 corridas,1 produção passaram. Hashes/checkpoints das25 corridas idênticos à 3.6.2. 24 cenários limpos; estresse intencional mantém 2 contatos; 19 ultrapassagens mantidas.
- GT3/controles 51, multiplayer 19, ML22/lineage 35, ML35 19, ML36 11 passaram nesta fase antes do probe; código core permanece idêntico na qualificação final. Sem executar wrappers de migração.
- V1: 40 cenários iguais, normalizando só CRLF→LF, SHA 9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3. Replays Senna/Verstappen preservados. Assets de produção byte a byte idênticos; laboratório não habilitável em produção.
- Física e matriz lateral/sensibilidade idênticas à 3.4; fingerprint 2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db. Integração de entrada final 2af1302c3f448f5b3d11ee567c712b5b990d7926b4938733c2035eaf64b3b7bc. Não substituir hashes antigos.
- Dois testes humanos passivos:6 segmentos na primeira revisão,5 na segunda. Replays no mesmo Chrome exatos. Avaliação humana negativa/parcial, não aprovação. Primeira tentativa Node/Chrome divergiu e foi preservada; não arredondar contrato de replay para mascarar diferenças entre motores.
- Interface automática visível separada de condução humana. Formulário375 px vertical, 812 px horizontal, fonte raiz 200%, labels/alvos/Escape/reduced-motion. UI final em tempo real C3: 613 intervalos RAF, hash exato. Não equivale ao gate de desempenho 16,7 ms, que continua PARCIAL.
- Custo final: 18 execuções, 3 pares por 1/10/20 carros, 120 ticks de aquecimento + 720 medidos, telemetria 10 Hz, hashes idênticos. Medianas parede sem/com em ms/s simulado:1 carro 2,12/1,91; 10 carros 24,80/24,57; 20 carros 73,95/74,95. CPU/parede separados e variação documentada, sem inferir ganhos da coleta. Micro mapeador 0,072–0,101 µs/chamada; não é latência humana/FPS.
- qualification-summary.json e handling-cost-delivery.json contêm resultados finais. delivery-manifest.json externo sela a entrega e snapshot. Baseline ZIP: 324 conteúdos verificados, SHA 2a77e788d63c65688e4f4e2348159b585e8180f4e46848409e11e70325562b24. Candidatos rejeitados preservados.

## Serviços / próximo passo

Dev http://127.0.0.1:5173/ deve permanecer disponível na entrega (exec 86655). Preview temporário 5175 exec 47149 foi encerrado após teste de produção; nunca parar Chrome do usuário. Todos os observadores humanos anteriores foram encerrados. Conferir estado real antes de retomar.

1. Usuário pode reavaliar a variante final e observar Bot de diagnóstico C1/90 e C3/160 no seco. Não presumir aprovação nem que o bot competitivo já tenha esse ritmo.
2. Se continuar calibração, separar linha/controle, geometria e dados de pneu, sem fixar velocidade/μ para cumprir estimativas. Não adotar V2 padrão sem autorização.
3. Recomendar nova sessão com este arquivo e relatório, dado o contexto acumulado. Não criar outro checkout ou copiar projeto. Preservar todo working tree e evidências; nenhuma publicação autorizada na fase vigente.
