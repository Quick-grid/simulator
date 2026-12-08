# Estado do projeto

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
