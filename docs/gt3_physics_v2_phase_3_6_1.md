# Quick-grid — Fase 3.6.1: frame pacing e validação interativa

## 1. Resultado

**Veredito geral: PARCIAL.** A instrumentação e a preservação foram verificadas; as corridas visíveis foram concluídas. A apresentação próxima de 60 Hz excede a meta histórica também em controles sem o jogo. Isso explica por que o p95 isolado não prova sobrecarga do Quick-grid. Existem, porém, custos e caudas reais da aplicação e picos individuais ainda sem causa estabelecida. O gate de p95 ≤16,7 ms não foi substituído nem aprovado por outra métrica.

## 2. Preservação e ambiente

Único checkout ativo: simulator/. Branch codex/gt3-physics-v2-phase-3-6; HEAD f55fe10f101c0a87b2a935c70045cd9081ca0060; main cdf21e8c840c3b9973c7060bd170c1869cc52aa3. As alterações anteriores continuam sem commit. Snapshot local verificado de 317 arquivos: baseline-source.zip, SHA-256 05bb4935a3dde8316be0230798a651e0afcf794b7118cd0bdeacba8b9ba1a785. Também foram conferidos o snapshot anterior de 311 arquivos, 76 evidências da entrega original e 50 do complemento. Nada foi extraído como outro checkout ou worktree.

Intel Core i5-14500, 20 processadores lógicos, aproximadamente 15,69 GiB RAM, NVIDIA T400 4 GB, ANGLE/D3D11. Inventário de tela: 1920×1080 a 60 Hz; viewport de teste 1280×720, DPR 1. Não havia referência física de alta frequência disponível. Não foi alterada a configuração do monitor.

Chrome 157.0.8103.79 foi usado em 23/11/2026. Ao retomar em 24/11/2026, a instalação já estava em Chrome 158.0.8127.37. Resultados dessas versões são apresentados separadamente; a atualização do navegador não foi uma intervenção no projeto. Cada matriz usa uma única sessão de Chrome para suas três repetições por configuração.

## 3. Metodologia

Três segundos de aquecimento após a largada e dez segundos de coleta nas matrizes. Todos os bots, colisões, física a 60 Hz, oito subpassos e planejamento a 10 Hz permanecem ativos. V1 usa a corrida normal com um jogador sem comandos e nove bots; V2 usa bots autônomos. Essa diferença de participação/câmera é declarada: a matriz não mede uma razão de eficiência física V1/V2 para trajetórias idênticas.

Um observador RAF nativo mede timestamps e atraso de chegada. Os callbacks da aplicação são envolvidos somente no harness, preservando timestamp, cancelamento e exceções. São retidos intervalos brutos, início/fim do callback, tick anterior/posterior, entradas de controle, eventos de lifecycle, long tasks e Long Animation Frames quando disponíveis. Não há substituição de Math, de comandos ou do relógio físico. O limite de 40.000 registros é explícito e overflow invalida a coleta.

Os percentis de cada configuração usam as amostras reunidas, sem média de p95s. Trabalho JS é duração de parede do callback; não é automaticamente CPU exclusiva da thread ou tempo até os pixels aparecerem. Os períodos perdidos calculados por arredondamento são estimativas, não contagem óptica de frames. Frações acima de dois períodos usam 2×1000/60 ms; um intervalo de 33,2 ms pode representar um slot perdido mesmo ficando abaixo desse limiar estrito.

Long Animation Frames acima de 50 ms são outro sinal, não equivalem a toda a cauda de apresentação; seu tempo não inclui apresentação. A documentação oficial descreve esses limites na [API Long Animation Frames](https://developer.chrome.com/docs/web-platform/long-animation-frames). As categorias de main thread, raster e GPU são tratadas separadamente conforme a [referência de Performance do Chrome](https://developer.chrome.com/docs/devtools/performance/reference).

## 4. Página vazia, canvas, V1 e V2

Valores em ms. Os nomes profile/overlay identificam temporização interna detalhada e overlay técnico. Vazias não têm callback de aplicação, portanto JS aparece como não aplicável; o observador mínimo de coleta continua presente.

### Chrome 157.0.8103.79 — visível

| Configuração | Reps | RAF p95 | RAF p99 | Máximo RAF | JS p95 | JS p99 | >2 períodos | >50 ms | Δp95 vs vazia |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| empty | 3 | 18.10 | 18.40 | 34.20 | — | — | 0.058% | 0 | 0.00 |
| canvas | 3 | 18.10 | 18.50 | 19.00 | 0.10 | 0.20 | 0.000% | 0 | 0.00 |
| V1 | 3 | 18.10 | 18.40 | 18.80 | 1.10 | 1.60 | 0.000% | 0 | 0.00 |
| V2-1-profile1-overlay1 | 3 | 18.10 | 18.50 | 18.80 | 1.20 | 1.60 | 0.000% | 0 | 0.00 |
| V2-10-profile1-overlay1 | 3 | 18.10 | 18.50 | 243.60 | 3.60 | 5.20 | 0.058% | 1 | 0.00 |
| V2-20-profile1-overlay1 | 3 | 18.20 | 18.60 | 18.70 | 5.20 | 7.70 | 0.000% | 0 | 0.10 |

### Chrome 157.0.8103.79 — headless

| Configuração | Reps | RAF p95 | RAF p99 | Máximo RAF | JS p95 | JS p99 | >2 períodos | >50 ms | Δp95 vs vazia |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| empty | 3 | 17.10 | 17.40 | 32.90 | — | — | 0.000% | 0 | 0.00 |
| canvas | 3 | 17.00 | 17.30 | 18.40 | 0.20 | 0.30 | 0.000% | 0 | -0.10 |
| V1 | 3 | 16.80 | 17.00 | 18.00 | 2.60 | 3.70 | 0.000% | 0 | -0.30 |
| V2-1-profile1-overlay1 | 3 | 16.90 | 17.10 | 18.30 | 2.80 | 3.40 | 0.000% | 0 | -0.20 |
| V2-10-profile1-overlay1 | 3 | 16.90 | 17.00 | 18.00 | 11.20 | 14.50 | 0.000% | 0 | -0.20 |
| V2-20-profile1-overlay1 | 3 | 16.90 | 17.20 | 18.10 | 13.50 | 16.50 | 0.000% | 0 | -0.20 |

### Chrome 158.0.8127.37 — headless

| Configuração | Reps | RAF p95 | RAF p99 | Máximo RAF | JS p95 | JS p99 | >2 períodos | >50 ms | Δp95 vs vazia |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| empty | 3 | 17.10 | 17.40 | 18.70 | — | — | 0.000% | 0 | 0.00 |
| canvas | 3 | 17.10 | 17.30 | 18.10 | 0.20 | 0.20 | 0.000% | 0 | -0.00 |
| V1 | 3 | 16.90 | 17.00 | 249.90 | 2.90 | 3.80 | 0.056% | 1 | -0.20 |
| V2-1-profile1-overlay1 | 3 | 16.80 | 17.00 | 17.90 | 2.40 | 3.20 | 0.000% | 0 | -0.30 |
| V2-10-profile1-overlay1 | 3 | 16.80 | 17.00 | 17.90 | 6.30 | 10.40 | 0.000% | 0 | -0.30 |
| V2-20-profile1-overlay1 | 3 | 16.80 | 17.00 | 17.50 | 8.00 | 13.80 | 0.000% | 0 | -0.30 |

## 5. Cadência e caudas

O período nominal de 60 Hz é 16,6667 ms; o gate histórico arredondado é 16,7 ms. A página vazia e o canvas já exibem p95 acima dele. A matriz preserva também a chegada efetiva dos callbacks (start−start anterior), atraso até começar (start−timestamp) e seus quantis em measurement-summary.json. Esses sinais distinguem timestamp de animação, execução e entrega.

A igualdade ou proximidade de p95s não elimina sobrecarga: o trabalho JS cresce com o grid, aproxima-se do orçamento em alguns callbacks e há intervalos individuais longos. Na matriz visível Chrome 157 houve 243,6 ms com dez carros. O evento é preservado como pico não explicado; não foi apagado por um agregado favorável nem atribuído ao sistema operacional ou à GPU sem causalidade demonstrada.

## 6. CPU, controlador e coleta

Os perfis V2 distinguem forças, superfícies, detecção, resolução, observação, RacePlanner, controle longitudinal/lateral e instrumentação. Os acumulados são diferenças entre início/fim divididas pelo tempo simulado; campos inclusivos não devem ser somados como se fossem exclusivos. As três medições individuais de cada estágio estão em measurement-summary.json. Perfil desligado significa tempo interno não coletado, e não ausência de física ou IA.

Medianas dos três acumulados por segundo simulado, grid de vinte carros, em ms/s:

| Chrome/modo | Forças | Superfícies | Detecção | Resolução | RacePlanner | Controle |
|---|---:|---:|---:|---:|---:|---:|
| 157.0.8103.79 / visível | 25.28 | 21.11 | 6.48 | 0.00 | 26.99 | 1.99 |
| 157.0.8103.79 / headless | 65.58 | 49.07 | 16.95 | 0.00 | 72.99 | 7.17 |
| 158.0.8127.37 / headless | 34.30 | 28.42 | 8.82 | 0.00 | 35.51 | 3.83 |

Percentis individuais das três repetições do histórico interno retido (inclui countdown/aquecimento; não são o agregado RAF de dez segundos):

| Chrome/modo | Render p95 (ms) | Canvas p95 (ms) | HUD p95 (ms) | Tick p95 (ms) |
|---|---|---|---|---|
| 157.0.8103.79 / visível | 0.90 / 1.00 / 1.00 | 0.60 / 0.60 / 0.60 | 0.80 / 0.80 / 0.80 | 3.70 / 3.60 / 4.10 |
| 157.0.8103.79 / headless | 2.30 / 2.20 / 2.10 | 1.40 / 1.40 / 1.50 | 1.90 / 1.80 / 1.70 | 10.90 / 11.20 / 10.50 |
| 158.0.8127.37 / headless | 1.90 / 1.00 / 1.20 | 1.30 / 0.80 / 0.90 | 1.70 / 0.80 / 1.00 | 7.90 / 4.80 / 4.90 |

Os traces curtos preservam amostragem de execução para V1 e V2, GC/JIT, canvas, raster e composição. Amostras de CPU são estimativas; eventos completos com tdur permitem comparar parede e CPU da thread. A diferença entre ambos indica tempo fora de CPU, mas não identifica sozinha preempção, bloqueio ou espera de GPU. Não foi coletado ETW/scheduler do sistema operacional.

## 7. Pico histórico de Interlagos

Os máximos não ocorreram no mesmo evento. O intervalo de 33,4 ms está na janela encerrada em 2,07 s simulados; o trabalho JS anterior registrado foi 16,7 ms. Já o máximo de trabalho JS de 33,3 ms aparece na janela de 100,77 s, seguido de intervalo de 33,3 ms. Nesse callback foram registrados 10,0 ms em render e 0,4 ms em canvas. Os demais tempos não podem ser atribuídos a uma função ou à física sem trace daquele evento.

historical-peaks.json mantém os índices e componentes originais. As consultas direcionadas cobrem início e 95–125 s quando a captura conclui. Picos novos são correlacionados apenas dentro da cobertura dos traces, sem projetar suas causas retroativamente nos números antigos. O evento histórico não recebeu uma causa inventada nem foi declarado corrigido.

No Chrome 158, a janela de 95–125 s foi capturada sem perda de dados: máximo RAF de 46,7 ms e máximo de trabalho JS de 9,7 ms dentro da cobertura. O antigo callback de 33,3 ms não se repetiu nessa janela. A captura inicial registrou novo intervalo de 200,1 ms, analisado separadamente no caminho nativo de raster/GPU.

## 8. Pico histórico de Spa

O intervalo de 99,6 ms está na janela encerrada em 242,15 s simulados; o trabalho JS anterior foi 1,4 ms e o atual 4,7 ms. O máximo de trabalho JS de 23,2 ms ocorreu em outra janela, em 99,75 s, seguido de intervalo de 16,3 ms. Esses números impedem tratar 23,2 ms como causa demonstrada dos 99,6 ms.

A investigação mira 235–255 s. O raster/GPU, outros trabalhos de main thread, coletor, navegador e agendamento são examinados quando há cobertura. Sem evidência correlacionada suficiente, a origem fica indeterminada. Ausência de um pico na repetição não comprova sua eliminação.

Na janela capturada de 235–255 s do Chrome 158, o máximo de intervalo foi 17,5 ms e o de trabalho JS, 9,9 ms: os 99,6 ms antigos não foram reproduzidos ali. O novo máximo de 199,9 ms dessa corrida ocorreu antes dessa janela e não é atribuído ao trecho sem cobertura. Os JSON preservam ambos os fatos.

Nos novos traces há uma localização concreta de outra falha de pacing: o intervalo de 385,7 ms da tentativa interrompida coincide com tarefa de aproximadamente 385,8 ms na GpuVSyncThread (cerca de 0,2 ms de CPU) e 369,4 ms na CrGpuMain (cerca de 1,2 ms de CPU), sem GC coincidente e com callbacks main thread curtos. No início de Interlagos Chrome 158, o novo intervalo de 200,1 ms coincide com trabalho no RendererRasterWorker/CrGpuMain de cerca de 218,3 ms de parede e 10,2 ms de CPU. Isso localiza espera no caminho nativo de raster/GPU/VSync; não prova defeito específico de driver, saturação do hardware ou preempção do SO, nem identifica retroativamente a causa dos 99,6 ms históricos.

## 9. Corridas visíveis e validação interativa

Entrada automatizada via teclado do navegador, declarada como tal; não é uma sessão humana. Os checks cobrem acelerador, freio, direção, câmera, HUD, pausa/retomada, troca real de abas com emulação de foco desativada, reinício, congelamento do loop descartado e contato integrado contra barreira sintética. O getter de perfil foi mutado em uma cópia para verificar isolamento e hash físico estável. O contato intencional não exige zero impulsos.

Os dois grids completos visíveis de Chrome 157 terminaram com o mesmo hash físico das referências headless da mesma versão: Interlagos 248db4cc59783e3a4598c43ce44b98662582cba2d047f26d974d1d5315307298; Spa conforme os JSON selados de origem. O relatório mede atraso de despacho e um limite até o fim do primeiro callback que integra o comando. Não mede latência física teclado→monitor. As amostras e limites estão em measurement-summary.json; só há avaliação por p95 com pelo menos 20 observações.

| Grid do teste funcional | Entradas | Despacho p95 (ms) | Comandos correlacionados | Limite até callback físico p95 (ms) |
|---|---:|---:|---:|---:|
| 10 | 23 | 0.40 | 23 | 29.80 |
| 20 | 23 | 0.40 | 23 | 23.30 |

| Corrida | Chrome | Simulação s | Finalizados | RAF p95 | RAF p99 | Máximo RAF | JS p95 | Contatos/sobreposições/off ticks |
|---|---|---:|---:|---:|---:|---:|---:|---|
| lap-interlagos-light-nov24-headless.json | 158.0.8127.37 | 178.23 | 10 | 16.80 | 16.90 | 200.10 | 4.70 | 0/0/0 |
| lap-interlagos-visible-focus-headed.json | 157.0.8103.79 | 178.23 | 10 | 16.80 | 17.00 | 33.20 | 8.30 | 0/0/0 |
| lap-spa-light-nov24-headless.json | 158.0.8127.37 | 294.52 | 20 | 16.80 | 16.90 | 199.90 | 6.20 | 0/0/0 |
| lap-spa-visible-dedicated-headed.json | 157.0.8103.79 | 294.52 | 20 | 18.20 | 18.60 | 20.30 | 5.80 | 0/0/0 |

Os quadros do observador após a bandeirada estão identificados separadamente e não contam como carga da corrida. Capturas de tela foram preservadas e a imagem de Interlagos foi inspecionada. Não houve avaliação humana subjetiva de fluidez ou teste em monitor acima de 60 Hz.

## 10. Gargalos comprovados e mudanças

O primeiro harness marcava todo callback com performance.measure. No piloto, essa função apareceu com aproximadamente 312,8 ms de tempo amostrado e centenas de marcas em dez segundos. A versão esparsa registrou três marcas no teste curto correspondente; a comparação de JS p95 não demonstrou ganho geral do jogo e não é apresentada como tal. Todos os callbacks e intervalos brutos continuam registrados.

O coletor também chamava stats().profile, que calculava/ordenava percentis de vários históricos retidos para obter apenas contadores. Essa consulta chegou a 18,9 ms no ensaio longo. Foi acrescentado somente um getter de perfil no adaptador local V2, retornando cópias. Ele evita os ordenamentos na coleta por segundo e não altera HUD, renderer, forças ou controlador. A leitura antiga continua disponível. As comparações materializadas e pareadas, com estados finais idênticos, estão nos JSON das corridas concluídas; não se usa o microbenchmark preliminar sem materialização para alegar um custo zero.

| Sessão final idêntica | Mediana stats().profile (ms) | Mediana getter direto (ms/leitura) | Hash antes/depois |
|---|---:|---:|---|
| lap-interlagos-light-nov24-headless.json | 5.50 | <0,001 (resolução) | idêntico |
| lap-spa-light-nov24-headless.json | 5.70 | <0,001 (resolução) | idêntico |

Cada par materializa a leitura antiga e um lote de 100 cópias novas, retidas e consumidas. Valores abaixo da resolução não são custo físico zero. A comparação isola o custo da consulta; não demonstra aceleração da física ou do renderer. No Chrome 158, as três repetições com vinte carros apresentaram JS p95 agregado de 5,2 ms sem tempos/overlay, 6,7 ms com tempos e overlay oculto, e 7,3 ms com ambos ativos. As configurações e ordem fixa estão preservadas; aquecimento/JIT impedem interpretar toda diferença como um efeito causal exato de cada opção.

Arquivos adicionados: scripts/browser_pacing_probe.js, scripts/browser_pacing_interactive.js, scripts/profile_gt3_frame_pacing.js, scripts/test_gt3_frame_pacing.js e docs/gt3_physics_v2_phase_3_6_1_criteria.json. Arquivo anterior alterado: src/lab/browserV2.js, apenas o getter. Este relatório é novo. Não houve otimização especulativa de física, IA, cache de pista ou aparência.

## 11. Traces perturbados e tentativas preservadas

Durante um ensaio com profiler rico contínuo houve suspensão; uma captura circular declarou dataLossOccurred. Outra tentativa direcionada registrou intervalo de 385,7 ms e a proteção de suspensão interrompeu a integração. A associação com a captura pesada é registrada, sem atribuição exclusiva do pico ao profiler. Esses ensaios não qualificam como corrida completa. Há uma tentativa visível encerrada fora do roteiro automático, com entrada externa registrada, também não usada para aprovar desempenho. Os checks funcionais concluídos antes do encerramento permanecem identificados.

Traces curtos, esparsos e janelas leves reduzem o custo e preservam a instrumentação anterior para auditoria. traceOperations registra a inicialização do profiler: uma pausa junto à inicialização não é atribuída ao jogo. Um trace com perda de dados não prova ausência de GC ou outro trabalho. Nenhuma pausa foi retomada automaticamente para fabricar uma chegada.

## 12. Integridade e regressões

| Verificação | Resultado |
|---|---|
| 78 testes V2 + 5 de pacing | 83/83 |
| Browser funcional | 16/16 |
| Determinismo | 6/6 |
| Cenários de corrida | 25/25 |
| GT3 e controles | 51/51 entradas do runner |
| Multiplayer | 19/19 |
| Lineage / ML3.5 / ML3.6 | 35/35 + 19/19 + 11/11 |
| 40 benchmarks V1 e replays históricos | idênticos |
| Build e isolamento de produção | passaram |

Os 40 resultados V1 seguem idênticos byte por byte após apenas normalização CRLF→LF de transporte, SHA-256 9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3. Os replays de Senna e Verstappen conservam as identidades históricas, sem ativação/promoção de política. As 12 ultrapassagens mantidas e os dois impactos intencionais do estresse molhado permanecem separados dos casos limpos. Os hashes Node são comparados às referências congeladas; hashes de motores JS diferentes continuam expostos, sem arredondamento de estado.

V1 continua padrão e o laboratório é opt-in local. Build e teste de produção verificam o isolamento. Backend, multiplayer de produção, autenticação, banco, aprendizagem persistente, contratos humanos e manifests ML não foram modificados nesta fase. O snapshot, refs e evidências anteriores foram reconferidos. Não houve commit, push, merge, migração ou deploy.

## 13. Critérios separados e limitações

O gate histórico continua sendo p95 de apresentação ≤16,7 ms com dez carros. Os critérios complementares foram registrados depois da matriz inicial e antes de selecionar intervenções: Δp95 vs página vazia ≤0,5 ms; p99 RAF ≤20 ms; p99 de chegada efetiva ≤34,333 ms; fração de intervalos >2 períodos ≤0,5%; >50 ms ≤0,1%; JS p95 ≤16,7 ms e p99 ≤25 ms. Os resultados por configuração e picos individuais devem ser lidos conjuntamente. Isso não substitui o gate nem garante ausência de engasgos.

Limitações: versões distintas do navegador; medidas de parede e amostragem; rastros parciais/perturbados declarados; apenas uma referência de monitor 60 Hz; ausência de avaliação humana subjetiva e de trace de scheduler do SO; calibração física preliminar e geometria experimental conservadas. O relato de ritmo dos bots V1 em Interlagos e a referência humana de 66 s permanecem tarefa separada.

## 14. Veredito e reprodução

Instrumentação: **APROVADA no escopo dos testes executados**. Desempenho da aplicação: **PARCIAL**, com medições complementares e picos não integralmente explicados. Gate histórico: **NÃO ATENDIDO**. Nenhuma substituição de meta é proposta como fato consumado. Nenhuma próxima fase foi iniciada.

As evidências e executáveis estão em ../../Quick-grid-validation/gt3-phase-3-6-1/. measurement-summary.json agrega amostras por versão/modo; historical-peaks.json preserva a análise dos picos antigos; os JSON de captura contêm arrays brutos, eventos e parâmetros. delivery-manifest.json sela as fontes e evidências finais. Os comandos requerem labels novas: o harness recusa sobrescrever um experimento existente.

~~~powershell
node scripts/profile_gt3_frame_pacing.js --mode=matrix --label=NOVA_COLETA
node scripts/profile_gt3_frame_pacing.js --mode=matrix --headed --label=NOVA_COLETA_VISIVEL
node scripts/profile_gt3_frame_pacing.js --mode=overhead --label=NOVO_OVERHEAD
node scripts/profile_gt3_frame_pacing.js --mode=lap --track=14 --count=20 --trace --traceDetail=light --traceWindows=235:20 --label=NOVA_SPA
node --test --test-isolation=none scripts/test_gt3_frame_pacing.js
~~~
