# Quick-grid · Fase 3.9.7 — Recalibração experimental GT3

**Resultado.** Nenhuma das 22 variantes cumpriu os critérios de dirigibilidade. A redução do limiar do controle de tração para 0,078 melhorou um incidente no seco e ficou restrita a ensaios automatizados. O gate RAF também reprovou. A Physics V1 segue como padrão, a V2 histórica continua acessível no DEV e a Promotion Review permanece bloqueada.

## Diagnóstico

A avaliação humana inicial registrou perda de controle antes de completar uma volta. A passagem pela extensão da linha de chegada sobre a grama era outro problema. A fase 3.9.6 corrigiu essa passagem no treino solo e manteve a dinâmica. A captura e os experimentos anteriores mostraram saturação traseira, contribuição do freio-motor em situações específicas e forte dependência do estado de entrada. Reduzir o freio-motor ou restringir o contraesterço piorou episódios no seco. [Avaliação humana inicial](gt3_physics_v2_human_acceptance_initial.md) · [Investigação da fase 3.9.6](gt3_physics_v2_phase_3_9_6.md)

Nesta fase, aumentar a rigidez lateral traseira recuperou duas janelas secas e desestabilizou severamente a terceira. Esse resultado delimita a hipótese de que falta simplesmente aderência traseira. Forte saturação combinada, defasagem da direção, transferência de carga e a sequência de pedais podem produzir respostas bem diferentes conforme a entrada. Um ganho em fita fixa é evidência local. O ensaio adaptativo mede se um controlador com o mesmo objetivo consegue explorar a alteração.

## Arquitetura e rastreabilidade

| Revisão | SHA-256 da calibração | Aplicação |
|---|---|---|
| `V2_CALIBRATED` | `82025541c61933da8f5fd2f70d261713fc24f646aa2088d31ec6ace1c2d56179` | V2 histórica, replays e fixtures |
| `3.9.7-gt3-tc-078` | `f449459096f4da8fc49ace80e75ee32039cb87f5709f8d75eb6d3661c179786d` | Comparação automatizada no Lab DEV |

A fábrica V2 valida e congela os parâmetros e só fornece formas laterais por eixo quando o experimento pede. O cálculo de forças conserva a elipse de aderência combinada. A revisão de teste tem identidade própria e `supportsTraining: false`. A opção interna exige o perfil automatizado e rejeita controles humanos, corrida rápida, replays e captura. O alias de replay aceita somente os SHA-256 de fonte auditados para a política de cronometragem correspondente, com as demais verificações de ambiente, cenário, calibração, amostras e estado final em vigor. [Calibração](../src/physics/v2Calibration.js) · [Revisão de teste](../src/diagnostics/recalibrationProbe.js) · [Compatibilidade de replays](../src/diagnostics/historicalReplayEnvironment.js)

## Protocolo e parâmetros

O protocolo congelou 16 ensaios isolados, no máximo seis combinações, condições iniciais, métricas e critérios. Todos partem de uma V2 histórica com 60 ticks/s e oito subpassos. As janelas A, B e C começam nos ticks 3.330, 4.880 e 7.200. A janela D começa no tick 7.380, com o carro já fora da pista, e serve para análise forense. No seco, a reprodução de referência das ramificações divergiu da captura em até 4 × 10⁻¹² m. O molhado usa os mesmos estados e comandos como contrafactual. O teste adaptativo compara entradas, frenagem em curva, saídas e mudanças consecutivas de direção em C1, C3 e C6, com esterçamento analógico e teclado Precision com retenção de seis ticks. Os alvos de velocidade pertencem ao controlador de teste.

| Subsistema | Alterações isoladas |
|---|---|
| Rigidez lateral dianteira | 0,90 e 0,80 da histórica |
| Rigidez lateral traseira | 1,12 e 1,25 da histórica |
| Forma lateral traseira após saturação | Coeficiente `C` de 1,30 e 1,20, referência 1,38, com inclinação inicial preservada |
| Transferência lateral de carga | Fração dianteira 0,48 e 0,60, referência 0,55 |
| Distribuição aerodinâmica | Fração dianteira 0,40 e 0,46, referência 0,43 |
| Sensibilidade à carga | Expoente 0,83 e 0,95, referência 0,89 |
| Controle de tração | Limiar de slip longitudinal 0,078 e 0,112, referência 0,095 |
| Direção | Constante de tempo 0,075 e 0,130 s, referência 0,100 s |

As seis combinações verificaram se um ganho de rigidez por eixo poderia preservar a reserva de força lateral em aceleração. Os ensaios também mediram o efeito na resposta transitória e na distribuição de carga.

| Combinação | Resultado |
|---|---|
| Rigidez traseira +12%, `C` 1,30 e TC 0,078 | Mais saídas no seco e no molhado |
| Rigidez traseira +25% e direção 0,075 s | Mediana seca −46,3%, com perda de controle em A |
| Rigidez traseira +12% e fração aero dianteira 0,40 | Mediana seca −36,6%, com piora individual de pico e mais saídas |
| Rigidez traseira +12%, fração de rolagem dianteira 0,48 e TC 0,078 | Mais saídas no seco e no molhado |
| Rigidez traseira +5% e TC 0,078 | Mais saídas e menor velocidade em pelo menos um episódio seco |
| Rigidez dianteira −3% e TC 0,078 | Mais saídas e menor velocidade em pelo menos um episódio seco |

A curva de torque, o freio-motor, o diferencial, as relações, o ABS, a relaxação lateral de 0,335 m, o arrasto total e a distribuição estática de massa e inércia serviram de controles na seleção. A evidência disponível permitia testar carga e resposta transitória sem recalibrar componentes para os quais faltam medições comparáveis.

A qualificação exigia queda de pelo menos 10% na mediana do pico seco de |β|, aumento de até 5° em cada episódio, igual ou menor tempo fora da pista e pelo menos 95% da velocidade média de cada referência. No molhado, o aumento médio de pico podia chegar a 5%, com igual ou menor tempo fora da pista. Os ensaios adaptativos exigiam pelo menos o mesmo número de trechos limpos no total e no molhado, erro lateral RMS de até 110% e velocidade média de pelo menos 95%. A aceleração intermediária e a frenagem tinham tolerância de 5%, a terminal de 3% e o tempo de recuperação do sobresterço induzido de +0,15 s.

## Resultados antes e depois

| Episódio seco | Pico absoluto de β | Pico absoluto da taxa de guinada | Desvio RMS | Velocidade média | Recuperação | Ticks saturados | Ticks fora |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 42,411 → 42,383° | 0,765 → 0,765 rad/s | 6,601 → 6,608 m | 116,07 → 116,09 km/h | 1,60 → 1,62 s | 286 → 286 | 0 → 0 |
| B | 36,512 → 36,512° | 1,087 → 1,087 rad/s | 8,008 → 8,008 m | 81,00 → 81,02 km/h | 1,25 → 1,27 s | 173 → 173 | 0 → 0 |
| C | 30,514 → 29,695° | 0,669 → 0,675 rad/s | 10,041 → 9,343 m | 198,22 → 200,23 km/h | fora da janela → 0,63 s | 159 → 123 | 32 → 29 |

A tabela compara a V2 histórica ao TC de 0,078. A recuperação exige 18 ticks consecutivos com |β| de até 6° após o pico. A contagem de saturação usa utilização combinada de pelo menos 0,97 em algum pneu no último subpasso. A contagem fora usa amostragem das quatro rodas, com asfalto e zebra como piso de pista.

O TC de 0,078 conservou a mediana seca de 36,512°, os 492 ticks fora no contrafactual molhado e os 11 de 12 trechos limpos da malha fechada, incluindo cinco de seis molhados. A direção recebeu o mesmo contraesterço imposto na fita fixa. Os picos molhados A/B/C mudaram de 144,1/154,0/179,7° para 144,3/154,3/179,7°, valores que incluem rotação ou movimento quase invertido. A rigidez traseira +25% reduziu B a 16,4° e C a 20,7°, enquanto levou A a 148,4°, somou 430 ticks secos fora e completou 10 de 12 trechos limpos. A combinação com direção rápida teve a maior redução de mediana, 46,3%, com 140,8° em A e 428 ticks secos fora. O histórico registrou 32 ticks secos fora.

![Resposta da carroceria, desvio lateral e saturação traseira nos incidentes](gt3_physics_v2_phase_3_9_7_stability.png)

## Envelope GT3

O motor conserva a curva ancorada em 416 kW, valor divulgado pela Porsche para o 911 GT3 R sujeito ao BoP. A linha central simulada de Interlagos mede aproximadamente 4.312 m. O FIA WEC publica 4.309 m para o circuito real. Dados de volta LMGT3 integram a referência preliminar com suas condições próprias de BoP, pista e pneus. A referência consolidada documenta por que Cup, rua e simuladores não definem critérios de aceitação para FIA GT3. [Porsche Motorsport](https://racing.porsche.com/en-GB/cars/911-gt3-r-2026) · [FIA WEC](https://www.fiawec.com/en/news/how-to-watch-the-2026-rolex-6-hours-of-sao-paulo-preview-and-guide/13675) · [Referências de calibração](gt3_physics_v2_external_calibration_references.md)

| Medida simulada | Histórica seca / molhada | TC 0,078 seca / molhada |
|---|---:|---:|
| Terminal após 60 s de plena carga | 259,69 / 257,96 km/h | 259,69 / 257,96 km/h |
| 100–200 km/h | 5,92 / 6,63 s | 5,92 / 6,67 s |
| Parada a partir de 160 km/h | 68,26 / 97,81 m | 68,26 / 97,81 m |
| Recuperação de sobresterço controlado | 0,53 / 0,73 s | 0,53 / 0,73 s |

O gráfico de aderência mostra a redução de Fy/Fz de cerca de 1,43 para 1,03 no seco quando o pneu mantém slip longitudinal de 0,095. Em Interlagos, o mesmo piloto Pro completou as duas voltas secas sem sair da pista em 141,877 e 141,861 s, com pico de 228,1 km/h em ambas. No molhado, os tempos foram 172,781 e 172,727 s, com pico de 191,4 km/h. Na volta seca histórica, as amostras próximas aos ápices de C1/C3/C6 foram de 61/111/81 km/h. A força aerodinâmica passou de 756 N a 100 km/h para 3.025 N a 200 km/h, e o arrasto de 444 para 1.777 N. Estes ensaios estabelecem coerência interna. A comparação externa permanece preliminar.

![Perfis de volta em Interlagos e curvas de aderência em asfalto](gt3_physics_v2_phase_3_9_7_envelope.png)

## Performance

Chrome 159.0.8154.59 visível, 1280 × 720, três janelas válidas por configuração, aquecimento de 3 s e coleta natural de 10 s por janela. A ordem alternou entre as repetições, com no máximo uma repetição de uma janela inválida. A comparação V2 usa dez carros e o mesmo perfil instrumentado. A comparação de captura usa um carro em repouso. A página vazia mede a cadência do ambiente.

| Configuração | RAF p95 agregado | RAF p95 por janela | p95 do trabalho do callback por janela |
|---|---:|---:|---:|
| Página vazia | 17,1 ms | 17,1 / 17,0 / 17,1 ms | — |
| V1, 10 carros | 16,8 ms | 16,8 / 16,8 / 16,8 ms | 1,7 / 1,3 / 1,3 ms |
| V2 histórica, 10 carros | 16,8 ms | 16,8 / 16,8 / 16,8 ms | 5,8 / 6,0 / 5,1 ms |
| V2, TC 0,078, 10 carros | 16,8 ms | 16,8 / 16,8 / 16,8 ms | 5,0 / 2,6 / 5,9 ms |
| V2 solo | 16,8 ms | 16,8 / 16,8 / 16,8 ms | 1,0 / 1,0 / 0,9 ms |
| V2 solo com captura | 16,8 ms | 16,8 / 16,8 / 16,9 ms | 0,7 / 1,0 / 1,2 ms |

O gate de 16,7 ms falhou nas três janelas históricas. A fase anterior mediu 33,3 ms. A página vazia também ultrapassou o limite e os callbacks de jogo ficaram abaixo de um período de vídeo no p95. Na V2 histórica de dez carros, o p95 dos ticks ficou entre 4,5 e 5,5 ms, o do Canvas entre 0,5 e 0,6 ms e o do HUD entre 0,7 e 0,9 ms. Os percentis de componentes podem se sobrepor entre frames. Na comparação solo, a diferença de custo da captura em repouso ficou dentro da variação entre as janelas.

Em Node, sem renderização ou captura, cinco pares alternaram a calibração de um grid de dez carros após aquecimento. Por lote de 900 ticks, as medianas foram 618,5 → 612,4 ms de tempo decorrido e 594 → 624 ms de CPU. Uma primeira rodada com outras verificações na máquina mediu 625 → 703 ms de CPU. As trajetórias do perfil solo permaneceram idênticas entre as rodadas. O ensaio contabiliza toda a simulação do grid, incluindo mudanças de trajetória, IA e interações. A estimativa de custo isolado do parâmetro permanece inconclusiva.

## Regressão, compatibilidade e estado Git

| Verificação | Resultado |
|---|---|
| Suíte Node | Passaram 126 testes V2, quatro novos testes de calibração e isolamento de identidade e 51 verificações complementares |
| Ensaios controlados A–L | 98 históricos byte a byte iguais à 3.9.6. 98 da revisão de teste satisfizeram invariantes físicos de força, carga, guinada, finitude e determinismo. Em 11 execuções houve diferenças de trajetória. O total de spins permaneceu igual |
| Teclado | Oito ensaios passaram com eventos reais do Chrome e relógio controlado. Fita de reta e fita mista em ambas as físicas, em seco e molhado. O harness passou a confirmar a largada antes de enviar as teclas |
| Oito cenários solo | Voltas limpas e hashes exatos |
| Pelotão | 327 checkpoints exatos, com 93 para cada política A, buffered e free e 48 para B |
| Benchmarks V1 | 40, saída com os mesmos valores da 3.9.6 |
| Captura humana original | 7.538 ticks e 1.256 amostras, hash final `c431724c8ccca9eede4569b21ab04a16c052ef11c1e4f8f2967df540509c95e7` |
| Cronometragem e validade | Mesma física e mesmas amostras na recomputação da política finita. O cruzamento sobre a grama preserva o terceiro gate e deixa a tentativa em curso |
| Replays históricos | Captura finita arquivada com 143 ticks e 23 amostras, replays V1 Senna e Verstappen com hashes exatos, replay V2 após reload com 18 checkpoints e hash comum entre as duas assinaturas verificadas |
| Persistência, recordes e rollback | Testes de navegador e núcleo, com separação de recordes seco/molhado, reprodução após reload e rollback para V1 |
| Matriz de navegador | 24 configurações, seis alternâncias, 16 verificações funcionais históricas e seis de determinismo passaram |
| Contratos e lineage | ML22, contratos ML3.5, captura ML3.6 e inventário ML3 passaram |
| Isolamento de produção e multiplayer | Produção em preview serviu V1 e os 19 testes online passaram |
| Build | Seis arquivos com SHA-256 idêntico ao build da 3.9.6 |
| Git | `git diff --check` aprovado |

O harness Node da V2 também inclui os arquivos de física no fingerprint. A comparação com os blobs do HEAD preservou as identidades antigas somente para os hashes auditados da V2 de base e calibrada. O fingerprint experimental de fontes, parâmetros e versão é `2da72d89516c9f542cd9caf56bac0b42f2fd0effb2f0149a2b386388ff741468`. [Identidade do harness](../scripts/gt3_physics_environment.js)

Checkout `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`. Referências Git locais `main` e `origin/main` em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. Alterações pendentes das fases anteriores preservadas no checkout. Evidências novas em `.harness/logs/phase-3-9-7/`, pasta ignorada pelo Git.

O protocolo congelado tem SHA-256 `7575f75daf654bf89aa0d485bbedbf2bdcbcca41c42c157a6cd93ef8a1b48815`. A matriz histórica de 98 ensaios tem SHA-256 `e2eff8b3bc6cf6d6faf15d3e607f5208ae981035b3ba5979983d50cb649c793d` e a matriz da revisão de teste tem SHA-256 `fc47ea5ef91c7dcb0274afb314bb570dfebb2de3485364057bea0b3b01be85d6`. [Harness da campanha](../scripts/gt3_v2_recalibration.mjs) · [Ensaios A–L](../scripts/gt3_v2_stability_trials.js)

## Bloqueadores e avaliação humana

A redução localizada em C é insuficiente para abrir a calibração experimental à avaliação humana. A aprovação humana anterior continua pendente de reteste. O RAF e a calibração externa preliminar mantêm a promoção bloqueada.

No [DEV local](http://127.0.0.1:5192/#race), use **Corrida rápida**, Interlagos seco, câmbio automático e treino solo. O seletor oferece V1 e V2 histórica. **Physics V2 — Laboratório → Iniciar solo com captura** preserva a coleta de incidentes e a cronometragem finita.

O próximo ensaio técnico deve medir a defasagem de força lateral por eixo com combinações de alívio de acelerador, carga e contraesterço, usando perturbações previsíveis em pista e um cenário independente para validação. A hipótese do ganho com TC pode ser conferida em saídas sob potência com estados semelhantes ao episódio C. Reserve as fitas humanas para confirmar generalização após a qualificação.
