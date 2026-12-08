# Fase 3.9.1 — qualificação final da Physics V2

03/12/2026. A candidata permanece acessível no formulário normal de Corrida rápida, somente no desenvolvimento local. A V1 continua padrão; multiplayer e produção continuam V1. A qualificação técnica não equivale à aceitação humana nem autoriza promoção.

## Preservação

A especificação foi confirmada integralmente até `END_OF_SPECIFICATION=TRUE` antes da execução. Foram lidos os dois AGENTS e o relatório 3.9.0, conferidos status, diff e worktrees e preservadas as alterações locais. O trabalho ocorreu no checkout existente `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `335c266e5d3f3111a2230d4154de4645639b45c2`. O isolamento foi feito pelo escopo dos arquivos e por novas pastas de evidência; não houve cópia de desenvolvimento, stash, troca de branch, commit, push, merge, migração ou deploy.

O snapshot inicial verificável contém **360 arquivos**, SHA-256 `b80ecf3fb8b9c837a0bfdf3fc54832a52d04d8e6b9f370ae726a1d9f5870e697`, em `../Quick-grid-validation/gt3-phase-3-9-1/`. O snapshot e todos os hashes de fontes/artefatos declarados pelo manifesto de entrega 3.9.0 foram conferidos antes de editar. As evidências históricas não foram sobrescritas. A auditoria separada confirmou igualdade byte a byte de nove arquivos físicos, 14 de IA, 14 de ML, 25 do servidor, 53 do frontend legado/online, cinco de controles e dois de replay, além dos dois arquivos de dados históricos do servidor.

As regressões Node e a auditoria estática foram delegadas com escrita restrita às respectivas evidências. A medição do navegador não concorreu com os benchmarks: o processo Node buffered do próprio ensaio foi suspenso reversivelmente e retomado depois. Sua duração de parede é inválida como medida de desempenho e não foi usada para isso. Identidade do processo e horários estão em `regressions/process-gate.json`.

## Alterações e seleção reversível

- `src/lab/quickRaceRelease.js` concentra o padrão local `defaultPhysics: 'v1'`, a política `3.8-competitive-2` e o planejador qualificado. A resolução acontece antes de criar a sessão. Uma seleção explícita de V1 prevalece sobre um eventual padrão V2; o caminho online resolve sempre para V1. Políticas experimentais e planejadores desconhecidos são recusados.
- O formulário utiliza essa resolução e inicializa as descrições ao montar. A configuração não usa localStorage, banco ou dados do jogador. Uma futura alteração do padrão seria uma mudança de código revisável; nesta fase ela não foi feita.
- A telemetria local de dirigibilidade passa a identificar explicitamente família, versão, calibração, 60 Hz e oito subpassos em `physics`. Mantém o schema existente, `humanV3=false` e `supportsTraining=false`. O mesmo descritor já existente nos resultados exportados foi centralizado, sem alterar a identidade física.
- A coleta de desempenho ganhou uma passagem separada de tracing/CPU, seleção de configurações e hashes de fonte. O observador recebe os timestamps RAF originais e lê ticks antes/depois dos callbacks V2. O teste de exclusão online teve seu mock corrigido para implementar `diagnostics()`, usado pelo frontend assíncrono.
- O profiling detalhado deixou de ser obrigatório na candidata: o host agora fornece `profileClock` somente quando `config.profiling` é verdadeiro. Os perfis anteriores identificaram a função desse relógio como custo próprio evitável, inclusive com o diagnóstico desligado. A coleta permanece disponível explicitamente no harness por `--candidate-profile`; os contadores básicos de frame/tick/render/HUD continuam ativos. O estado e os comandos com/sem clock detalhado foram comparados em teste, sem diferença física.

Não foram alteradas aderência, potência, massa, aerodinâmica, Precisão 3.7.1, políticas competitivas, treinamento ou backend. A entrada DEV continua removida pelo build padrão. Portanto, o mecanismo preparado é local: uma futura ativação em produção exige outra mudança de integração autorizada, além de passar pelos gates pendentes.

## Diagnóstico de desempenho

Windows, Chrome visível **158.0.8127.89**, viewport **1280 × 720**, DPR **1**, GPU NVIDIA T400 4 GB, monitor com frequência atual de **60 Hz** e resolução 1920 × 1080, CPU Intel Core i5-14500, 20 processadores lógicos e 15,69 GiB RAM. Servidor Vite local, física 60 Hz × oito subpassos e planejador 10 Hz. Sem aceleração de ticks ou throttling de CPU na coleta. Navegador em contexto novo, página em primeiro plano, argumentos de background iguais em todas as configurações. Modelo gráfico/frequência foram consultados localmente; isso não equivale a medição óptica dos pixels apresentados.

A matriz A–D usou o mesmo processo Chrome: página vazia, Corrida normal V1, Laboratório V2 e Corrida rápida candidata V2. Cada configuração teve **3 s de aquecimento e três janelas de 10 s**, depois da largada. Foram **21 janelas válidas**, sem overflow ou pausa. Timestamps RAF não foram substituídos. Percentis agrupam amostras brutas por configuração, nunca médias de percentis. Interlagos seco; jogador parado e os demais sob seus controladores normais. No laboratório o jogador está na primeira vaga; na V1/candidata, na última. Portanto, as trajetórias, disputas e custos de IA não são workloads idênticos.

O cenário histórico foi repetido separadamente com **dez bots automáticos, profiling e overlay ligados**, nível legado, três repetições, mesmo viewport/DPR e 3 s + 10 s. O arquivo de critérios `docs/gt3_physics_v2_phase_3_6_1_criteria.json` e seu limite **RAF p95 ≤16,7 ms** ficaram intactos. Não foi adotado critério substituto baseado na página vazia.

Matriz anterior à otimização, em ms:

| Configuração | RAF p50 | p95 | p99 | máximo | JS p95 | >50 ms | Long tasks | Heap observado MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Página vazia | 17,70 | 18,30 | 18,70 | 33,50 | — | 0 | 0 | 0,70–2,41 |
| V1, 10 carros | 17,60 | 18,30 | 18,60 | 105,90 | 1,40 | 1 | 0 | 6,14–10,43 |
| Laboratório, 10 carros | 17,70 | 18,40 | 18,70 | 19,40 | 2,80 | 0 | 0 | 9,51–23,65 |
| Candidata, 10 carros | 17,60 | 18,30 | 18,60 | 19,50 | 5,30 | 0 | 0 | 11,48–35,99 |
| V1, 20 carros | 17,70 | 18,30 | 18,60 | 19,00 | 2,20 | 0 | 0 | 12,29–32,67 |
| Laboratório, 20 carros | 17,70 | 18,30 | 18,60 | 19,10 | 4,10 | 0 | 0 | 16,73–24,97 |
| Candidata, 20 carros | 17,70 | 18,30 | 18,60 | 18,90 | 7,30 | 0 | 0 | 17,96–43,21 |

Contadores detalhados anteriores à otimização. Física, controlador e RacePlanner em **ms por segundo simulado**; apresentação e HUD são medianas dos p95 das três janelas. O total de apresentação inclui canvas/HUD e não deve ser somado a eles. Subcontadores de IA são aninhados; controlador e planejador não representam o total da IA.

| Configuração | Física | Controlador | RacePlanner | Apresentação p95 ms | Canvas p95 ms | HUD p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Laboratório, 10 carros | 43,70 | 1,85 | 5,60 | 0,70 | 0,50 | 0,40 |
| Candidata, 10 carros | 46,89 | 3,22 | 31,21 | 0,80 | 0,50 | 0,50 |
| Laboratório, 20 carros | 82,14 | 4,13 | 1,22 | 0,90 | 0,60 | 0,60 |
| Candidata, 20 carros | 78,28 | 5,39 | 42,69 | 0,90 | 0,60 | 0,50 |

### Profiling e otimização direcionada

Sete passagens diagnósticas adicionais de 10 s, uma por configuração A–D/grid, coletaram CPU amostrada, timeline, V8 GC, compositor e GPU. Todas encerraram sem perda de dados ou pausa. Os tempos de trace não qualificam o gate. Perfis completos, eventos por thread, pilhas e parser estão preservados; CPU amostrada, contadores instrumentados e duração de parede têm escopos distintos.

O profiler identificou `createLabSession.profileClock` entre os custos próprios da candidata: **56,07 ms** de amostras em dez carros e **83,01 ms** em vinte, nas passagens diagnósticas de aproximadamente dez segundos. A fonte mostrava que `config.profiling || quickRace` ativava o relógio mesmo com o diagnóstico desligado. Foi corrigido exclusivamente esse acionamento: a coleta detalhada agora exige `config.profiling`. O harness aceita `--candidate-profile` para mantê-la disponível. O teste de igualdade física com/sem relógio e a suíte funcional pós-alteração passaram. Não se alterou frequência física, subpassos, colisão, controle humano ou política competitiva.

Consultas geométricas `nearest`/`project` e forças de pneus também aparecem nas pilhas. Isso identifica custo, não demonstra redundância ou autoriza mudar física. Não houve prova de render duplicado, loops simultâneos, listeners acumulados ou vazamento de sessões. O HUD já é limitado a 100 ms; não foi reduzido. Não foram introduzidos caches ou ajustes competitivos para perseguir o gate.

Repetição depois da mudança: página vazia e candidata em três janelas por configuração, mesma metodologia, sem benchmarks concorrentes. Os contadores profundos desligados são registrados como **não coletados**, nunca como custo físico zero.

| Configuração após mudança | RAF p50 | p95 | p99 | máximo | JS p95 | JS p99 | JS máximo |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Página vazia | 17,50 | 18,20 | 18,70 | 300,70 | — | — | — |
| Candidata, 10 carros | 16,70 | 16,80 | 17,00 | 17,50 | 7,20 | 10,00 | 13,40 |
| Candidata, 20 carros | 16,70 | 16,80 | 17,10 | 18,10 | 9,90 | 12,70 | 17,20 |

Com 10 carros, JS p95 passou de **5,30 para 7,20 ms** (variação observada 35,85%). Esta comparação não estabelece causalidade: houve mudança de cadência durante a página vazia da coleta final, com máximo de 300,7 ms, preservado no JSON.
Com 20 carros, JS p95 passou de **7,30 para 9,90 ms** (variação observada 35,62%). Esta comparação não estabelece causalidade: houve mudança de cadência durante a página vazia da coleta final, com máximo de 300,7 ms, preservado no JSON.

Para controlar essa variação, foi feita uma comparação alternada no mesmo processo Chrome: profiling ligado/desligado, com ordem invertida na segunda repetição e três janelas por modo/grid, sem trace. Os dois modos usam a mesma candidata, controles, grade e parâmetros. Esse ensaio é diagnóstico e não substitui o gate histórico.

| Grid | Profiling detalhado | Janelas | RAF p95 ms | JS p50 ms | JS p95 ms | JS p99 ms | JS máximo ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | ligado | 3 | 16,80 | 3,20 | 9,60 | 14,40 | 21,20 |
| 10 | desligado | 3 | 16,80 | 3,10 | 8,70 | 11,60 | 15,30 |
| 20 | ligado | 3 | 16,90 | 5,00 | 13,40 | 17,00 | 22,80 |
| 20 | desligado | 3 | 16,90 | 3,90 | 11,20 | 14,80 | 21,40 |

No crossover, desligar a coleta reduziu JS p95 em **9,38% com dez carros** e **16,42% com vinte**. As três repetições de cada grid tiveram p95 menor com a coleta desligada, porém a dispersão é relevante e o ganho global não atinge 20%. O ensaio não aprova os critérios complementares de melhoria nem o gate histórico. Os máximos de callback acima de 16,7 ms no crossover foram preservados, não descartados pelo p95. A alteração mantida remove exclusivamente a ativação obrigatória dos contadores detalhados na sessão normal; não se alega resolução completa do desempenho.


O cenário histórico obteve RAF p50/p95/p99/máximo **17,70/18,30/18,60/19,10 ms**. O gate continua **FAIL**, tanto no cenário histórico como na candidata. Na 3.9.0, a candidata e a página vazia tinham p95 18,2 ms; as novas janelas mostram cadência semelhante, sem transformar diferença entre execuções em alegação de regressão física.

CPU amostrada nas passagens diagnósticas, em ms por passagem de aproximadamente dez segundos. Classificação exclusiva pelo caminho de pilha mais próximo, incluindo a V1. Código sem atribuição e idle permanecem no JSON; não foram redistribuídos para forçar uma explicação. Zero representa ausência de amostra atribuída, não custo real zero. Estes valores não são somados aos contadores instrumentados.

| Passagem | Física | Controlador | RacePlanner | Render | HUD | Instrumentação | GC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| depois/candidate-10 | 166,84 | 60,65 | 46,41 | 57,71 | 46,81 | 67,58 | 23,60 |
| depois/candidate-20 | 379,06 | 119,59 | 53,08 | 71,60 | 62,10 | 85,97 | 34,33 |
| antes/candidate-10 | 420,84 | 148,68 | 68,81 | 81,32 | 61,39 | 168,24 | 31,95 |
| antes/candidate-20 | 585,64 | 163,72 | 68,36 | 103,87 | 64,70 | 236,32 | 40,58 |
| antes/empty-0 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 1,60 |
| antes/lab-10 | 393,32 | 33,66 | 20,75 | 47,10 | 68,46 | 79,02 | 18,44 |
| antes/lab-20 | 782,74 | 12,32 | 6,36 | 131,00 | 107,10 | 130,33 | 37,97 |
| antes/v1-10 | 18,17 | 9,97 | 13,01 | 27,94 | 62,40 | 3,16 | 42,82 |
| antes/v1-20 | 23,14 | 7,13 | 30,97 | 23,94 | 70,73 | 1,14 | 11,82 |

Nos dois perfis finais da candidata não há amostra atribuída a `createLabSession.profileClock`, coerente com o acionamento opt-in. A instrumentação básica de frame/tick/render/HUD permanece ativa e aparece na tabela; sua remoção não foi parte da alteração.

### GC, composição, esperas e memória

Os valores abaixo são uniões temporais de eventos completos por thread na passagem diagnóstica anterior, em ms. Não se somam threads paralelas ou eventos aninhados para obter latência de frame. GC refere-se à thread principal do renderer. Composição agrupa os eventos nomeados no parser; não é tempo de GPU puro.

| Configuração | GC renderer ms | Composição renderer ms | Compositor ms | Viz compositor ms | VSync sleep p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| candidate-10 | 37,03 | 119,31 | 111,34 | 170,57 | 18,54 |
| candidate-20 | 59,36 | 113,02 | 86,64 | 163,41 | 18,56 |
| empty-0 | 1,25 | 33,03 | 2,87 | 0,23 | 18,50 |
| lab-10 | 25,71 | 132,21 | 111,22 | 154,05 | 18,57 |
| lab-20 | 42,98 | 140,38 | 107,62 | 172,35 | 18,58 |
| v1-10 | 38,59 | 131,14 | 127,18 | 155,65 | 18,57 |
| v1-20 | 13,57 | 111,09 | 103,10 | 133,31 | 18,51 |

`WaitForVSync Sleep`, `WaitForPresentation` e `Graphics.Pipeline.WaitForSwap` foram observados nas threads gráficas, inclusive na página vazia. Esses eventos mostram espera de apresentação; não identificam sozinhos bloqueio por saturação de GPU, responsabilidade do driver ou causa exata de cada intervalo RAF. A coleta não contém ETW do agendador do Windows nem timestamps ópticos do monitor. **A causa nativa da cadência e dos picos não está fechada**, por isso `PERFORMANCE_DIAGNOSIS=PARTIAL`.

O intervalo de **105,9 ms na V1** permanece na evidência sem trace. O callback de aplicação naquela configuração chegou no máximo a 7,5 ms; houve um Long Animation Frame, nenhuma long task. As passagens de trace separadas não reproduzem necessariamente esse instante; não há atribuição causal desse pico a GC, HUD, física ou GPU.

Nas janelas V2 anteriores, cada callback processou no máximo **dois ticks** físicos. O relógio consome os ticks devidos no mesmo callback e conserva apenas a fração do tick; não foi observado crescimento de dívida nessas janelas. Isso não afirma ausência de picos em qualquer prova longa.

O heap da matriz usa leituras antes/depois, não heap retido após GC. O ensaio separado de retenção cria/descarta vinte candidatas e intercala cinco sessões V1, com GC explícito somente no harness e fora da coleta RAF. Não foram observados RAF/listeners de sessão após a saída. As medições são finitas, não prova de ausência de vazamento em duração ilimitada.

Após o aquecimento do ensaio final, heap retido entre **7,62 e 8,59 MiB**, variação entre primeira/última amostra dessa cauda **0,32 MiB**; 20 criações e 20 descartes.


## Integração funcional

O Chrome automatizado exercitou **24 combinações**: Interlagos (21), Monza (16), Mônaco (8) e Spa (14), em seco/molhado, com Principiante/2 carros, Veterano/10 e Profissional/20. Todas utilizaram câmbio automático, três voltas e entrada de teclado real roteirizada pelo adaptador normal. A aceleração e a direção foram verificadas em tempo real; a conclusão da corrida usou avanço determinístico explicitamente separado das medições RAF. A matriz completa precede a remoção do profiling obrigatório; depois dessa mudança exclusivamente instrumental, foram repetidos os oito ensaios históricos da candidata, incluindo todos os grids, pausa, reinício, exportação e rollback, além do determinismo e da colisão intencional.

As oito combinações de circuito/clima com dois carros concluíram a corrida de três voltas, classificaram o bot e atribuíram DNF ao jogador que parou. O download JSON foi comparado ao resultado da sessão, considerando a normalização JSON de `-0` para `0`. Os grids de 10/20 foram exercitados durante a operação inicial; não se afirma que todos os participantes desses grids completaram três voltas na matriz. O pelotão tem a cobertura longa e determinística dos benchmarks separados.

Seis ciclos adicionais alternaram V1/V2, com reinício V2 em cada ciclo. Ao todo, **36 criações e 36 descartes**, nenhuma sessão ativa ao terminar, nenhum RAF pendente no menu e listeners de window/document iguais ao início após cada saída. A sessão antiga não avança após descarte; a V1 seguinte opera sem sessão experimental. Os oito ensaios históricos da candidata também cobrem treino solo, semáforo, controles, pausa/retomada, chegada, exportação exata após reinício e rejeição de configurações incompatíveis.

A colisão intencional pós-alteração, em Monza seco com vinte carros e comandos automatizados, registrou um contato, um impulso de aproximadamente 3.908 N·s e penetração residual zero. O jogador e os bots continuaram no mesmo motor V2.

As tentativas não aprovadas foram preservadas. O primeiro mock online incompleto gerou erro de teste; a comparação estrita inicial confundiu `-0` com sua serialização JSON; o encerramento inicial tentou clicar atrás do diálogo modal. Uma execução da matriz foi invalidada porque editei a fonte durante o navegador ativo e o Vite recarregou a página. Os ensaios finais rodaram com fontes estáveis e passaram; essas tentativas não compõem métricas nem aprovação.

## Dados, replay e rollback

| Área | Evidência e limite |
| --- | --- |
| Recordes | A candidata não escreve recordes. Os registros e ghosts V1 permanecem no namespace histórico. Não existe ranking persistente V2 para misturar com V1. Sua criação continua pendente. |
| Replay | O laboratório mantém `gt3-v2-browser-replay-1`, contexto de fonte/calibração/cenário e verificações exatas no mesmo ambiente. Os replays V1 reproduziram os hashes. A candidata usa `recordTape=false`: seu JSON é resultado, não fita reproduzível. Carregador e replay persistente de Corrida rápida V2 continuam pendentes. |
| Telemetria | A telemetria local inclui `physics` e a versão Precisão; não entra na coleta humana V3 nem nos contratos de treino. Os coletores históricos permanecem V1. |
| Exportação | `quick-grid-v2-quick-race-result/1`, versão física, configuração, condição, políticas explícitas, tempos, classificação, DNF e hash final. O download das oito condições foi conferido. Nenhuma migração ou importação implícita desse JSON em serviços V1. |
| Histórico e ML | Conteúdo de localStorage igual ao início durante os testes V2. Nenhuma escrita às rotas de recordes, champions ou telemetria. Dados do servidor, manifests e fingerprints ML preservados por hash; sem sobrescrita de champions V1. |
| Rollback | **Voltar à V1** aborta listeners, cancela RAF e descarta relógio/sessão. Restaura câmera, pista, HUD e formulário. A corrida V1 seguinte foi exercitada; não exige apagar ou migrar dados do jogador. |
| Multiplayer | Entradas DEV e online separadas. A candidata recusa contexto online. Cliente/servidor V1 e seus contratos não mudaram, com regressões e hashes conferidos. |

Ausência de persistência evita mistura de versões nesta candidata; não deve ser descrita como implementação completa de recordes/replays V2.

## Regressões e isolamento de produção

| Verificação | Resultado |
| --- | --- |
| V2 | 116 testes anteriores e três novos: **119/119 PASS**. Os novos cobrem padrão/rollback, isolamento online/políticas e invariância do estado com/sem profiling. |
| Solo | Oito voltas, hashes e tempos exatamente iguais à 3.9.0. |
| Pelotão estabilizado | 27 cenários, 93 checkpoints idênticos; 26 limpos e dois contatos esperados no estresse, sem overlap, saída ou salto. 14 ultrapassagens variadas preservadas. |
| Pelotão buffered | Próprios 27 cenários e 93 checkpoints idênticos; 26 limpos e dois contatos no estresse; 15 ultrapassagens variadas preservadas. Continua experimental, não promovido. |
| V1 | 40 benchmarks com JSON integral idêntico e SHA normalizado LF `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3`. Bytes dos logs diferem somente pelas quebras CRLF/LF; o histórico foi preservado. |
| Replays V1 | Senna e Verstappen reproduziram os hashes históricos. |
| GT3/controles | 51/51 PASS. |
| Multiplayer | 19/19 PASS. |
| ML e lineage | ML2.2 final 35, ML3.5 19, ML3.6 11 e lineage/inventário 41: PASS. Sem treino, promoção ou alteração dos contratos. |
| Chrome | 24 combinações e seis alternâncias; oito ensaios da candidata repetidos após a otimização; 16 funcionais históricos e seis de determinismo PASS; colisão intencional com impulso e residual zero. |
| Produção | Builds inicial e final: os mesmos seis arquivos byte a byte do baseline 3.9.0, incluindo JS `index-e50ycctW.js` e CSS `index-bg7f58zc.css`. Teste Chrome exclui V2 por formulário, URL e chamada direta. |

Comandos completos, contagens, hashes, tempos e comparações estão em `.harness/logs/phase-3-9-1/regressions/summary.json`. Logs extensos foram gravados apenas depois de conferir sua exclusão pelo Git. Harnesses e traces estão na mesma pasta; manifestos e builds em `../Quick-grid-validation/gt3-phase-3-9-1/`.


## Avaliação humana reproduzível

Abrir o [servidor local](http://127.0.0.1:5173/), **Corrida rápida → Física da corrida → Physics V2 · candidata local**. Usar câmbio automático e três voltas. O seed é 17, a direção é Precisão `3.7.1-keyboard-precision-1` e o pelotão usa `3.8-competitive-2`, sem buffered/free. As teclas configuradas são exibidas em **Controles**; no layout padrão, W acelera, S freia, A/D dirigem, Esc pausa e R reinicia. O piloto pode escolher o layout de setas existente. A sensibilidade não foi recalibrada nesta fase.

| Configuração | Avaliar manualmente |
| --- | --- |
| Interlagos, seco, Treino solo | Controle por teclado, sensibilidade, recuperação de derrapagem e transições em C1, C3 e C6; visibilidade em curvas contínuas. |
| Interlagos, molhado, Treino solo | Repetir os mesmos trechos e comparar frenagem, direção e recuperação. |
| Interlagos, seco, 9 adversários, Veterano | Ritmo relativo, ultrapassagens e fluidez com pelotão. |
| Interlagos, molhado, 19 adversários, Profissional | Disputas, tráfego e fluidez com grid máximo. |
| Monza, Mônaco e Spa, seco/molhado, 9 adversários, Veterano | Visibilidade da pista e curvas contínuas em geometrias distintas. |

Registrar configuração, layout do teclado, circuito/condição, trecho, efeito observado e decisão do avaliador. Não houve avaliação humana explícita nesta fase. **HUMAN_ACCEPTANCE=PENDING**. Os testes automatizados não a substituem e não foram bloqueados por sua ausência.

## Pendências para promoção

Permanecem bloqueando a revisão de promoção: gate RAF histórico acima de 16,7 ms e aceitação humana explícita pendente. A causa nativa da cadência exige investigação fora do escopo demonstrado pelos traces do Chrome. Recordes e replay persistente da candidata precisam de uma decisão de produto/contrato antes de prometer compatibilidade completa ao jogador. A entrada de produção continua V1; não foi ativada por flag, dado local ou política experimental.

O relatório termina no veredito abaixo. Manifestos, snapshot, fontes dos harnesses e artefatos permanecem nas novas pastas de evidência. Nenhuma próxima fase foi iniciada.

```text
MODULE=3.9.1
PERFORMANCE_DIAGNOSIS=PARTIAL
RAF_HISTORICAL_GATE=FAIL
FUNCTIONAL_INTEGRATION=PASS
DATA_ISOLATION=PASS
ROLLBACK=PASS
V1_PRESERVED=PASS
V2_PHYSICS_PRESERVED=PASS
AI_PRESERVED=PASS
HUMAN_CONTROL_PRESERVED=PASS
MULTIPLAYER_V1_PRESERVED=PASS
REGRESSIONS=PASS
HUMAN_ACCEPTANCE=PENDING
READY_FOR_PROMOTION_REVIEW=NO
V2_DEFAULT=FALSE
NEXT_PHASE=NOT_STARTED
```
