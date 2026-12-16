# Physics V2 · Fase 3.9.2

10/12/2026. A Corrida rápida candidata tem recordes próprios de voltas válidas, gravação opcional e reprodução local verificada. **A promoção continua bloqueada.** A aceitação humana está pendente e o gate histórico mantém o limite de RAF p95 ≤ 16,7 ms.

## Preservação do checkout e das evidências

O trabalho ocorreu no checkout ativo `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`. A especificação foi confirmada até `END_OF_SPECIFICATION=TRUE`. Depois da leitura dos dois AGENTS e do relatório 3.9.1, foram conferidos Git, diff e worktrees. O único conteúdo não rastreado no início era `.serena/`, preservado.

O snapshot da 3.9.1 mantém SHA-256 `b80ecf3fb8b9c837a0bfdf3fc54832a52d04d8e6b9f370ae726a1d9f5870e697`. As 360 entradas do ZIP foram comparadas aos hashes do manifesto. A auditoria também conferiu física, IA, Precisão 3.7.1, backend, dados históricos, multiplayer, linhagem, contratos históricos de replay e o arquivo do gate contra o HEAD. As evidências desta execução ficam em `.harness/logs/phase-3-9-2/`, cujo caminho foi conferido com `git check-ignore`.

## Diagnóstico de apresentação

Windows 11 (build 26200), Chrome visível **158.0.8127.108**, viewport 1.280 × 720, DPR 1, Intel Core i5-14500 com 20 processadores lógicos. O Windows informou modo 1.920 × 1.080 a **60 Hz**, composição DWM ativa e resolução atual do timer de **1 ms**. O Chrome informou composição e rasterização aceleradas, GPU NVIDIA T400 4 GB, ANGLE D3D11, driver 32.0.15.8208 e DirectComposition. A consulta ao timer informa resolução do relógio; a frequência de despacho do agendador depende de observação própria.

A matriz usa Interlagos seco. A, página vazia; B, corrida V1; C, Laboratório V2; D, Corrida rápida V2; E, cenário histórico de dez bots autônomos, perfil legado, profiling e overlay ligados. Nas corridas B–D o piloto permanece sem entrada e o resto do grid roda segundo os controladores normais. As posições do piloto diferem entre laboratório e corrida, portanto o tráfego observado pode variar. A candidata rodou com os padrões do formulário, incluindo gravação e telemetria opcionais desligadas.

Cada medição tem 3 s de aquecimento após a largada e três janelas de 10 s, com os timestamps entregues por RAF. A ordem de visita à matriz foi direta, invertida e rotacionada. Na primeira tentativa, cinco janelas foram coletadas antes de o laboratório com 20 carros aguardar indefinidamente o primeiro tick. Essa coleta parcial fica em `pacing-clean.json`. A retomada, em `pacing-matrix.json`, usa um único processo Chrome de ponta a ponta e, se necessário, retoma o relógio **antes** do aquecimento. Cada configuração agrega os intervalos brutos das próprias janelas. Os oito traces do Chrome rodaram em passagens diagnósticas separadas e não entram no cálculo do gate.

O WPR instalado foi consultado e estava inativo. A sessão não tinha privilégios de administrador e a investigação não abriu trace global de agendamento via ETW. Foram coletados eventos gráficos CDP, resolução do timer via Windows, CPU global por janela e inventário de processos antes/depois. A frequência de atualização foi verificada no modo ativo e confrontada com a cadência observada no Chrome. Uma medição óptica do painel exigiria equipamento externo. Só havia um ambiente físico autorizado.

| Configuração | Janelas | Amostras RAF | RAF p50 (ms) | RAF p95 (ms) | RAF p99 (ms) | RAF máximo (ms) | JS p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A · Página vazia | 3 | 1.800 | 16,70 | 17,00 | 17,30 | 18,00 | — |
| B · V1, 10 carros | 3 | 1.792 | 16,70 | 16,80 | 16,90 | 133,30 | 1,00 |
| C · Laboratório V2, 10 carros | 3 | 1.799 | 16,70 | 16,80 | 16,90 | 17,50 | 2,00 |
| D · Candidata V2, 10 carros | 3 | 1.798 | 16,70 | 16,80 | 16,90 | 17,20 | 2,80 |
| B · V1, 20 carros | 3 | 1.800 | 16,70 | 16,80 | 16,90 | 17,30 | 1,60 |
| C · Laboratório V2, 20 carros | 3 | 1.799 | 16,70 | 16,80 | 16,90 | 17,00 | 2,50 |
| D · Candidata V2, 20 carros | 3 | 1.799 | 16,70 | 16,80 | 16,90 | 18,40 | 3,40 |
| E · Cenário histórico, 10 bots | 3 | 1.799 | 16,70 | 16,80 | 16,80 | 17,00 | 3,10 |

As 24 janelas foram completas, sem pausas ou overflow. O pico de 133,30 ms da V1 foi a única amostra acima de 50 ms e foi mantido. A CPU global registrou mínimo de 17,07%, mediana de 26,14% e máximo de 60,07% nas janelas. O inventário mostrou concorrência de processos do Windows e de aplicativos, com o maior delta cumulativo atribuído a `E3Admin` (362 s de CPU em 387 s de parede). Os totais de processo delimitam o que compete por CPU; eles não permitem atribuir a causa a um frame.

O cenário histórico excedeu o limite de 16,7 ms em todas as três janelas. O gate usa o valor bruto agregado de E, cujo p95 é aproximadamente 16,8 ms. A página vazia também excedeu o limite, e o p95 de callback JS da candidata ficou entre 2,8 e 3,4 ms. Esses resultados sustentam o encerramento da investigação limitada sem ajuste de frequência física, subpassos, colisão ou critério de aprovação.

Os oito traces foram concluídos sem perda. A mediana dos intervalos entre chamadas de `WinVSyncProvider::GetVSyncIntervalIfAvailable` ficou entre 16,666 e 16,671 ms. O p95 desses intervalos foi 17,024 ms na página vazia, 16,745 ms na candidata de 20 carros e 16,753 ms no cenário histórico. São timestamps da atividade do provedor, sem medição direta do instante de apresentação do pixel. Na candidata de 20 carros e no cenário histórico, `Graphics.Pipeline.WaitForSwap` e `WaitForPresentation` apareceram respectivamente 609 e 611 vezes em cada passagem. As durações p95 do evento de swap no processo GPU foram 0,894 e 1,125 ms. Esses eventos não isolam duração de fila, execução da GPU e espera do agendador. A causa nativa continua parcial, e a rodada fica encerrada sem novo ciclo de otimização. Os sumários estão em `performance-summary.json` e `native-trace-summary.json`.

## Recordes e ghosts

Na V1, `car.js` atualiza os melhores tempos e caminhos. `game.js` consulta o serviço histórico e recorre ao namespace `cr_f1_t…_l…_best_*` do localStorage. `recordsView.js` mostra os tempos locais V1. `ui.js` e `minimap.js` desenham o caminho de um ghost. Esse caminho contém posições para visualização.

Na candidata, o melhor tempo humano é salvo assim que uma volta válida termina. A biblioteca **Recordes e replays V2** aparece ao selecionar a V2 no formulário. O banco IndexedDB `quick-grid-physics-v2-local`, versão 1, identifica a entrada `quick-grid-v2-lap-record/1` por versão física, ID e SHA-256 de calibração, circuito, versão e SHA-256 do descritor geométrico, GT3, seco/molhado, treino/corrida, câmbio automático, ABS, TC, versão da direção e política de validade. Cada entrada registra segundos, validade e horário de gravação. A leitura do melhor tempo e sua substituição ocorrem na mesma transação.

A política `v2-clean-tick-lap/1` acompanha a volta do jogador a cada tick, usando os limites do centro do carro, superfícies amostradas, contato e salto de projeção. Asfalto e zebra são aceitos. Uma ocorrência no tick de cruzamento pode invalidar as duas voltas que compartilham esse tick. A medição usa observações discretas; ela não certifica a posição de cada roda em todos os subpassos. Voltas inválidas não substituem recordes. Há um melhor tempo local por identidade, sem ranking online ou ghost próprio da V2.

## Gravação e reprodução local

| Artefato | Uso |
| --- | --- |
| `quick-grid-v2-quick-race-result/1` | Exportação JSON da classificação, voltas, DNF e hash físico final. |
| `quick-grid-v2-quick-race-replay/1` | Fita persistente da Corrida rápida V2, com o envelope inicial `gt3-v2-browser-replay-1`. |
| Ghost histórico | Caminho renderizado para visualizar uma volta V1. |

Marcar **Gravar replay local** antes da largada. Após a conclusão ou encerramento por tempo, **Salvar replay local** grava os dados e o índice da biblioteca numa transação. Selecionar a sessão na biblioteca e usar **Reproduzir**. A reprodução usa o renderer da candidata, sem entradas de direção do teclado e sem atualizar recordes. O carregamento exige compatibilidade de fontes, cenário, calibração, Chrome/Windows e sonda matemática. O perfil pode ser recarregado, mas a origem do servidor local precisa ser a mesma para acessar o IndexedDB.

A fita guarda o estado inicial, a configuração, o seed, o grid, os identificadores de física e políticas, mudanças exatas nos comandos do piloto e o resultado final. Os comandos dos bots são regenerados pelo mesmo controlador e RacePlanner com o mesmo estado e seed. A gravação registra o SHA-256 dos comandos de todos os carros em ordem estável por bloco de 3.600 ticks, além do SHA-256 do estado no fim de cada bloco e no tick final. A verificação de integridade cobre o envelope completo. A reprodução confirma o estado inicial, os checkpoints e o resultado final. O navegador recusa incompatibilidade e interrompe reprodução divergente. A comparação experimental entre ambientes continua usando `compareReplayEnvelopes` e suas tolerâncias históricas.

O teste de Chrome gravou uma corrida real de dois carros, com comandos de teclado automatizados. Após recarregar a página, os **35.331 ticks**, três mudanças de comando, dez checkpoints e o resultado final foram reproduzidos exatamente. O payload JSON equivalente ocupou **7.139 bytes**. Esse número mede o conteúdo lógico e varia com a sessão; o armazenamento e os metadados internos do IndexedDB dependem do navegador.

### Custo da gravação

O ensaio `replay-cost.json` usou Chrome headless, Interlagos seco, jogador sem entrada e 3.660 ticks após a contagem regressiva, com três repetições alternadas por condição. O intervalo medido inclui um checkpoint completo, processamento do lote e apresentação final do harness. O heap foi coletado antes e depois com GC explícito fora do tempo medido. Todos os hashes coincidiram entre gravação ligada e desligada.

| Grid | Gravação | Mediana por lote (ms) | Tick p95 mediano (ms) | Δ heap JS após GC (MiB) | Δ buffers após GC (MiB) |
| --- | --- | ---: | ---: | ---: | ---: |
| 10 | Desligada | 2.652,8 | 1,7 | 1,565 | 0,000 |
| 10 | Ligada | 2.720,0 | 1,7 | 1,611 | 0,824 |
| 20 | Desligada | 5.339,8 | 3,2 | 1,733 | 0,000 |
| 20 | Ligada | 5.326,5 | 3,2 | 1,755 | 1,648 |

O buffer de verificação usa **864.000 bytes** para 10 carros e **1.728.000 bytes** para 20, com reaproveitamento a cada checkpoint. O custo do lote de dez carros subiu 2,5% na mediana. O de 20 ficou 0,25% abaixo neste ensaio. A dispersão, o número de repetições e o piloto sem entrada limitam a interpretação desse delta. Fitas com muitas mudanças de comando crescem com o número de transições e checkpoints. O ensaio de armazenamento completo é de dois carros. A persistência de corridas de 80 voltas não foi medida.

## Interfaces para um renderer futuro

| Camada | Interface reaproveitável | Dependência atual |
| --- | --- | --- |
| Física | `createV2World`, com comandos por piloto e ticks fixos | O mundo e a resolução de contatos são independentes da câmera e do Canvas. |
| Estado de veículos | `session.renderableState()` e `v2-planar-render-state/1`, em metros e radianos | Snapshot devolvido em cópias com posição, yaw, velocidade e dimensões. Elevação, pitch e roll seguem indefinidos. |
| Geometria | `prepareLabCircuit().descriptor` e `createV2TrackGeometry` | O descritor fornece eixo, bandas, limites e barreiras. A preparação atual usa `generateTrackPath` e restaura o estado V1. |
| Controladores | `createLabInput().at`, `controlsAt`, estratégia estabilizada e RacePlanner qualificado | Teclado e bot produzem esterço, acelerador e freio. O host fornece os comandos ao tick; o renderer lê o resultado. |
| Renderização e câmera | `session.poses(alpha)` já fornece interpolação planar; `createLabClock` entrega `alpha` | O Canvas ainda reaproveita câmera V1, sprite, arte de pista e minimapa em `browserV2.js`. `renderableState()` representa o tick físico atual. |
| HUD | `session.snapshot()`, `session.lapSeconds(id)` e `session.telemetry(id)` | A composição atual escreve em elementos DOM e tem cadência própria. |

Um futuro renderer Three.js pode consumir o estado planar por tick e o descritor em SI. Interpolação espacial e adaptação para eixos 3D pertencem à camada de apresentação. A fase entrega a auditoria, com câmera e renderer atuais.

## Avaliação humana e rollback

Abrir o servidor [local de desenvolvimento](http://127.0.0.1:5192/), entrar em **Corrida rápida → Física da corrida → Physics V2 · candidata local**, selecionar Interlagos, câmbio automático e três voltas. Repetir tanto no seco quanto no molhado.

| Modo | Configuração | O que observar |
| --- | --- | --- |
| Treino solo | Um carro | Sensibilidade da direção, estabilidade em curvas contínuas, recuperação de sobresterço, aceleração e frenagem. |
| Corrida | Nove adversários, Veterano | Ritmo dos bots, tangências, ultrapassagens e fluidez. |
| Corrida | Dezenove adversários, Profissional | Os mesmos critérios em tráfego denso. |

O seed é 17. A direção é Precisão `3.7.1-keyboard-precision-1`. O pelotão usa `3.8-competitive-2` e o RacePlanner qualificado. Para obter medidas em C1, C3 e C6, marcar **Telemetria local** antes da largada e usar **Exportar telemetria local** na barra da V2 após a passagem. Em Interlagos, cada amostra retida identifica o trecho. A coleta usa ticks da simulação, é opcional e permanece fora da telemetria humana V3 e dos contratos ML.

O ensaio automatizado `acceptance-presets.json` abriu as seis combinações e conferiu a direção Precisão em cada uma. No treino molhado, o Chrome exportou cinco amostras rotuladas C1, com o marcador de treino desativado. A instrumentação usa as mesmas faixas do laboratório para C3 e C6. A checagem do download neste ensaio cobriu C1.

Registrar condição, grid, layout de teclado, curva, comportamento observado e decisão do avaliador. A aceitação humana requer decisão explícita. **Voltar à V1** descarta a sessão e restaura a seleção padrão diretamente no formulário. A seleção reversível continua local. Multiplayer e build de produção resolvem para V1. O candidato buffered continua disponível somente para sua qualificação experimental.

## Regressões

| Verificação | Evidência |
| --- | --- |
| V2 e persistência | 119 testes existentes e três novos em Node, **122/122**. Chrome verificou gravação, recarga, replay exato, mínimo transacional por categoria, rejeição de volta inválida, separação V1/V2 e rollback. |
| Oito voltas solo | Tempos e hashes idênticos nas quatro pistas, seco e molhado. |
| Pelotão estabilizado | 27 cenários, 93 checkpoints idênticos, 26 limpos e dois contatos esperados no estresse. Preservadas 14 ultrapassagens nos grids variados. |
| Pelotão buffered | 27 cenários, 93 checkpoints idênticos, 26 limpos e dois contatos esperados no estresse. Preservadas 15 ultrapassagens nos grids variados. |
| V1 | 40 benchmarks com JSON idêntico, SHA-256 LF `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3`. Replays históricos Senna e Verstappen com SHA-256 idêntico ao registrado. |
| GT3 e controles | 51 verificações passaram. |
| Multiplayer V1 | 19 verificações passaram. |
| ML2.2 | 391 verificações do gate local com build e 35 verificações finais, **426/426**. Os logs do gate foram gravados em subpasta da fase. |
| ML3.5, ML3.6 e lineage | 19 verificações de contrato ML3.5, 11 de captura ML3.6 e 41 de inventário/lineage passaram. |
| Chrome e rollback | Oito verificações da Corrida rápida, 16 verificações históricas funcionais e seis de determinismo passaram. A matriz atual cobriu 24 combinações e seis alternâncias V1/V2, com 36 criações e 36 descartes. Foi verificada a ausência de RAF pendente ou aumento de listeners após o retorno. |
| Build e produção | Os seis arquivos gerados são idênticos, byte a byte, ao manifesto do build da 3.9.1. O teste de produção confirmou a exclusão V2 por formulário, URL e chamada direta. |

As comparações estão em `regressions/summary.json`, `final-tests.json` e `preservation.json`, na pasta de evidências desta fase. A execução inicial de navegador encontrou uma declaração duplicada no host V2. A correção foi verificada pelo teste de persistência, pela matriz funcional e pelos ensaios finais. Todas as tentativas ficaram preservadas.

## Veredito de promoção

O gate histórico de apresentação falhou, e a avaliação humana explícita continua pendente. A verificação de produção e o rollback V1 passaram. O trabalho termina na Fase 3.9.2.

```text
MODULE=3.9.2
PERFORMANCE_DIAGNOSIS=PARTIAL
RAF_HISTORICAL_GATE=FAIL
V2_RECORDS=PASS
V2_PERSISTENT_REPLAY=PASS
DATA_ISOLATION=PASS
FUNCTIONAL_INTEGRATION=PASS
V1_PRESERVED=PASS
V2_PHYSICS_PRESERVED=PASS
AI_PRESERVED=PASS
HUMAN_CONTROL_PRESERVED=PASS
MULTIPLAYER_V1_PRESERVED=PASS
REGRESSIONS=PASS
ROLLBACK=PASS
HUMAN_ACCEPTANCE=PENDING
READY_FOR_PROMOTION_REVIEW=NO
V2_DEFAULT=FALSE
NEXT_PHASE=NOT_STARTED
```
