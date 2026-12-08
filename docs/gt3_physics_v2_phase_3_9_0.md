# Fase 3.9.0 — Corrida rápida candidata com Physics V2

A Corrida rápida ganhou um seletor de física no ambiente local de desenvolvimento. A Physics V1 é a opção inicial e continua atendendo a produção e o multiplayer. A candidata V2 utiliza o runtime físico e a calibração do laboratório em uma nova sessão offline, criada depois de escolher a física.

## Preservação e escopo

A especificação foi recebida até `END_OF_SPECIFICATION=TRUE`. Foram conferidos o checkout, os worktrees históricos, os relatórios 3.7.1, 3.8, 3.8.1 e o encerramento 3.8.1, além dos hashes de fonte e evidência do último manifesto. A implementação partiu de `335c266e5d3f3111a2230d4154de4645639b45c2` em `simulator/` e continuou na branch local `codex/gt3-physics-v2-phase-3-9-0`. O snapshot verificável tem 354 arquivos e SHA-256 `9009d5694a83f1393454eaf32cac104a52fd8240768162c187f51b6378833da9`.

O planejador de referência é o Racecraft otimizado associado à política estabilizada `3.8-competitive-2`. O candidato `buffered`, que manteve 15 ultrapassagens nos ensaios da 3.8.1, continua acessível pelo benchmark. A referência solo `3.8.1-elite-qualification-1` continua no laboratório. O limite de 0,63% em relação ao controlador independente é evidência anterior da qualificação solo.

## Mapa das dependências V1

**A** indica reutilização direta do sistema V2 validado. **B** indica adaptação na aplicação. **C** identifica evolução específica ainda necessária. **D** identifica um sistema mantido no ambiente V1.

| Componente | Classe | Dependência atual e resultado |
| --- | --- | --- |
| Inicialização e descarte | B | O formulário chamava `startGame` diretamente. O caminho local seleciona o motor antes da criação, e `state.experimentalSession` continua sendo a interface de descarte. |
| Game loop | B | A V1 chama `Car` e o coletor a cada tick. A V2 usa o relógio fixo da sessão do laboratório e um único RAF de apresentação. |
| Controle humano | B | A V1 usa o seu controlador de teclado, marchas e boost. A candidata adapta as mesmas teclas configuráveis à Precisão 3.7.1, com câmbio automático validado. |
| Seleção de carros | C | Ambas as experiências usam o elenco visual GT3. A V2 candidata tem uma calibração comum. Seleção de modelos com parâmetros distintos exige validação própria. |
| Seleção de pistas | B | O seletor existente entrega o ID à mesma geometria validada do laboratório. São aceitas Interlagos, Monza, Mônaco e Spa. |
| Bots | A | O runtime usa os controladores competitivos e o planejador de referência V2. Os nomes e pilotos do grid vêm do catálogo existente. |
| Dificuldades | B | Principiante, Veterano e Profissional selecionam respectivamente `beginner`, `intermediate` e `pro`. O motor físico e a potência são comuns a todos. |
| Classificação | B | O ranking V1 depende de `state.cars`. A candidata apresenta a classificação do snapshot V2 com os participantes ordenados pelo runtime. |
| Checkpoints | A | A V2 usa progresso longitudinal e portões do runtime. Eles são a fonte de verdade para a corrida candidata. |
| Tempos de volta | B | O HUD V2 lê o relógio da volta pela última passagem autoritativa, em ticks. O resultado exporta setores, voltas e tempo de chegada. |
| Largada e chegada | B | As luzes existentes recebem o estado do contador fixo da V2. A bandeirada abre uma janela de 45 segundos simulados para quem ainda está correndo. |
| DNF e resultados | B | A sessão V2 aplica o prazo da bandeirada e o limite total. Pilotos restantes recebem DNF na classificação e no JSON. |
| HUD | B | Velocidade, RPM, marcha, pista, ABS, TC, posição e volta usam o snapshot V2. O mostrador de boost fica fora da corrida candidata. |
| Câmera | B | A câmera 2D recebe a pose interpolada do jogador. A simulação mantém seu estado planar autoritativo separado da câmera. |
| Renderização | B | Cenário, minimapa e arte usam o frontend existente. Veículos V2 são desenhados a partir de poses copiadas, sem instanciar `Car` da V1. |
| Colisões | A | Usa os contatos, impulsos, pneus e subpassos já validados no laboratório. |
| Clima | B | A opção seca/molhada do formulário chega ao descritor e às forças V2. |
| Ghost | D | Trajetórias e comparação de tempos da V1 permanecem no contrarrelógio V1. Na V2, o mesmo seletor chama a experiência Treino solo. |
| Recordes | D | A tabela e o armazenamento de recordes existentes continuam associados à V1. A candidata entrega um resultado exportável sem registrar recorde. |
| Replay V2 da candidata | C | Hash final e identidade da configuração são exportados. A fita, o carregador e a reprodução de um resultado de Corrida rápida ainda precisam de contrato próprio. |
| Telemetria | D | Os coletores históricos e a captura humana V3 permanecem associados às integrações aprovadas. A candidata usa contadores locais de desempenho e dados de resultado. |
| Multiplayer | D | O cliente e o servidor mantêm a versão física V1. A opção candidata recusa sessão online. |
| Persistência | D | Os serviços, records locais, champions e dados do jogador existentes preservam o namespace V1. A candidata mantém o resultado em memória até uma exportação explícita. |

## Arquitetura e fluxo

1. **Seleção de sessão.** O módulo de desenvolvimento insere o seletor no formulário existente. O caminho V2 exige acesso local, transmissão automática, pista qualificada e formato offline. A corrida usa a distância normal de 3 a 80 voltas. O grid aceita 0 adversários no treino solo ou de 1 a 19 na corrida.
2. **Entrada e estado.** O jogador ocupa a última vaga do grid, e os bots usam as identidades do catálogo. O adaptador Precisão 3.7.1 entrega direção, freio e acelerador ao mesmo `createV2RaceRuntime` usado pelo laboratório. `createLabSession` gerencia contagem, relógio, classificação e DNF. Os ticks permanecem em 60 Hz com oito subpassos.
3. **Apresentação.** O leitor do runtime fornece estado em unidades físicas. A interpolação e os objetos de apresentação são independentes dos veículos físicos. Câmera, renderização e HUD só usam cópias do estado e medições do runtime. A candidata reutiliza o semáforo com uma contagem determinística de seis segundos.
4. **Bandeirada e descarte.** A janela de chegada decorre em tempo de simulação, com pausa preservando o tempo restante. O diálogo final permite reiniciar com a configuração congelada, exportar a classificação ou voltar à V1. O descarte cancela RAF, encerra controles e listeners e devolve câmera, pista e HUD ao estado anterior.

Para testar, abra [o servidor local](http://127.0.0.1:5173/) e escolha **Corrida rápida → Física da corrida → Physics V2 · candidata local**. Para reverter, use **Voltar à V1** e inicie a próxima sessão. A seleção inicial volta a Physics V1, e o descarte preserva os dados do jogador.

## Resultados versionados e multiplayer

O JSON `quick-grid-v2-quick-race-result/1` inclui versão física, calibração, configuração, circuito, condição, grid, políticas, posições, tempos, DNF e SHA-256 final. Um hash próprio da configuração cobre os parâmetros calibrados, descritor, regras temporais, participantes e políticas. Ele identifica os dados de configuração, enquanto os manifestos históricos continuam registrando a identidade dos arquivos de origem.

A corrida candidata usa um caminho de execução isolado dos coletores V3, champions V1, arquivos de ghost, recordes e backend. A fita de comandos do laboratório permanece disponível no laboratório. A candidata já separa o resultado exportado e ainda não fornece um replay persistente ou ranking V2. A exportação pode ser armazenada como arquivo independente e deixa a base histórica intacta.

O protocolo atual usa `qg-online-2/<fingerprint V1>`, campos de carro do runtime legado e estado autoritativo no servidor. A V2 tem estado planar, parâmetros e política de colisão próprios. Uma fase futura precisaria negociar versão física e fingerprint por sala, manter o servidor autoritativo, definir o snapshot V2 para sincronização e interpolação e versionar classificação e resultados. A corrida candidata é individual e offline, sem sala, handshake ou rota que aceite entradas de clientes com outro motor. O cliente multiplayer existente permanece V1.

## Validação funcional

| Ensaio no Chrome | Resultado |
| --- | --- |
| Treino solo em Interlagos seco | Semáforo, movimentação e frenagem com teclado automatizado, HUD, pausa, retomada e reinício passaram. |
| 2 carros em Interlagos seco | Seleção de dificuldade, posição do jogador e planejador estabilizado confirmados. Em três voltas, Senna recebeu bandeirada e o jogador parado recebeu DNF após a janela. |
| 4 carros em Monza molhado | Grid, dificuldade e condição molhada confirmados. |
| 10 carros em Mônaco seco | Grid com 10 participantes e ranking confirmados. |
| 20 carros em Spa molhado | Grid com 20 participantes e configuração de pneus e aderência molhada confirmados. |
| Colisão intencional em Monza seco, 20 carros | Comandos de teclado automatizados apontaram o jogador para o adversário à frente. O runtime registrou um contato e um impulso, com penetração residual zero no instante observado. |
| Resultado e reinício | Download JSON, posições, identidade, tempos e DNF conferidos. Uma segunda execução com o mesmo grid e a mesma entrada reproduziu a exportação e o hash final. |
| Encerramento e retorno | RAF e listeners descartados em cada saída. A tentativa de avançar uma sessão descartada foi recusada. A contagem de listeners de documento e janela voltou ao valor inicial. A corrida normal seguinte usou V1. |
| Isolamento | A candidata recusou pista, transmissão e contexto online incompatíveis. O teste em V2 preservou o conteúdo de armazenamento local e observou zero chamadas às rotas de recordes ou telemetria. |

O semáforo e o controle humano foram exercitados em tempo real. A conclusão de três voltas e o prazo de DNF foram exercitados com avanço determinístico do próprio runtime no navegador. O ensaio de colisão usou eventos de teclado roteirizados em um grid normal da candidata. O teste rápido confirma inicialização e operação dos grids grandes. A cobertura de chegada completa se concentra no cenário de dois carros. A aceitação humana dessa integração permanece pendente.

## Regressões

- Passaram os **113 testes V2 anteriores** e três novos testes de seleção, contagem e DNF, e exportação. As oito voltas solo reproduziram seus hashes. Os **93 checkpoints** dos 27 cenários de pelotão estabilizado foram reproduzidos.
- A bateria `buffered` reproduziu seus próprios 93 checkpoints, os 26 cenários limpos, dois contatos no estresse e 15 ultrapassagens nos grids variados. Ela segue como evidência separada da IA usada pela corrida candidata.
- Os **40 benchmarks V1** e os replays de Senna e Verstappen reproduziram seus hashes. Passaram 51 testes GT3 e controles, 19 verificações multiplayer, 35 de ML2.2 e lineage, 19 de ML3.5 e 11 de ML3.6.
- O laboratório reproduziu 16 verificações funcionais e seis de determinismo no Chrome. O build padrão ficou idêntico byte a byte nos seis arquivos. O Chrome também testou a exclusão da candidata em produção, incluindo solicitação pela URL e tentativa de escolher V2 por chamada direta ao motor V1.

## Desempenho

Foram usadas 21 janelas válidas no Chrome visível 158.0.8127.89, com viewport 1280 × 720, três repetições por configuração, três segundos de aquecimento e dez de medição. Cada corrida usou Interlagos seco, um jogador parado e os demais carros sob os controladores do respectivo motor. O jogador ocupa a primeira vaga no laboratório e a última na candidata e na V1. Essa diferença afeta as disputas e o custo da IA. Os timestamps RAF foram coletados sem alteração. Os percentis agrupam amostras brutas de cada configuração.

| Configuração | RAF p95 / p99 (ms) | Trabalho JS p95 (ms) | Intervalos RAF >50 ms | Heap JS observado (MiB) |
| --- | ---: | ---: | ---: | ---: |
| Página vazia | 18,2 / 18,5 | — | 0 | 0,7–2,4 |
| V1, 10 carros | 18,2 / 18,6 | 1,3 | 1 | 5,9–9,3 |
| Laboratório, 10 carros | 18,2 / 18,5 | 2,7 | 0 | 10,7–23,5 |
| Candidata, 10 carros | 18,2 / 18,6 | 4,1 | 0 | 11,9–22,1 |
| V1, 20 carros | 18,2 / 18,5 | 1,3 | 0 | 12,3–35,5 |
| Laboratório, 20 carros | 17,9 / 18,4 | 2,0 | 0 | 20,4–33,9 |
| Candidata, 20 carros | 18,2 / 18,5 | 4,6 | 0 | 16,3–26,5 |

O heap representa leituras no início e no fim de cada janela. O trabalho JS mede o tempo da função de apresentação e simulação por callback. O custo interno de cada etapa V2 foi medido por contadores do runtime, com a mediana entre as três janelas.

| Configuração V2 | Física (ms/s simulado) | IA (ms/s simulado) | Canvas p95 (ms) | HUD p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Laboratório, 10 | 43,58 | 15,17 | 0,50 | 0,40 |
| Candidata, 10 | 30,81 | 29,49 | 0,40 | 0,40 |
| Laboratório, 20 | 37,77 | 10,71 | 0,40 | 0,30 |
| Candidata, 20 | 39,94 | 32,05 | 0,40 | 0,40 |

Na V1, uma coleta independente pelo profiler amostrou pilhas de execução. Em cerca de 10 s, as amostras associadas a física / IA / render / HUD totalizaram respectivamente **14,9 / 28,8 / 11,1 / 48,8 ms** com 10 carros e **32,9 / 69,7 / 37,6 / 106,4 ms** com 20. Essas estimativas usam classificação por pilha, incluem um grupo separado para código sem atribuição e têm um escopo diferente dos contadores V2.

O gate histórico de **16,7 ms** permanece não atendido. A candidata obteve p95 de **18,2 ms** com 10 e 20 carros. A página vazia também ficou em 18,2 ms. A comparação mostra que a cadência acima do limite aparece fora da simulação e que o callback da candidata fez mais trabalho que os demais nessas janelas. A medição não atribui a cadência a uma causa específica nem estabelece o comportamento em uma prova interativa longa.

## Riscos e promoção

A integração disponível cobre quatro circuitos, um conjunto físico GT3 comum e o controle automático de marchas. A próxima avaliação para promoção depende de aceitação humana, diversidade de configurações e verificação de desempenho. O ghost, os recordes e os replays de jogador exigem política de dados e interface próprios para a V2. O multiplayer continua vinculado à V1. A candidata deve permanecer uma opção local durante essas verificações.

## Arquivos e execução

- Integração de desenvolvimento em `src/main.js` e `src/lab/browserV2.js`.
- Adaptação do formulário, resultados e configuração em `src/lab/quickRaceV2View.js`, `quickRaceV2.js` e `lab.css`.
- Regras de sessão e leituras autoritativas em `src/lab/session.js` e `v2Race.js`. A entrada em `input.js` preserva a Precisão e desativa a fita somente na candidata.
- Verificações em `scripts/test_gt3_v2_quick_race.js`, `test_gt3_v2_quick_race_browser.js` e `profile_gt3_v2_quick_race.js`.

Os registros detalhados ficam em `.harness/logs/phase-3-9-0/`. O snapshot, os manifestos e o build ficam em `../Quick-grid-validation/gt3-phase-3-9-0/`.

## Veredito

```text
MODULE=3.9.0
V2_INTEGRATION=PASS
QUICK_RACE_COMPATIBILITY=PARTIAL
AI_INTEGRATION=PASS
DATA_ISOLATION=PASS
MULTIPLAYER_V1_PRESERVED=PASS
V1_BASELINE_PRESERVED=PASS
V2_PHYSICS_PRESERVED=PASS
HUMAN_CONTROL_PRESERVED=PASS
ROLLBACK=PASS
REGRESSIONS=PASS
HUMAN_ACCEPTANCE=PENDING
RAF_HISTORICAL_GATE=FAIL
READY_FOR_PROMOTION_REVIEW=NO
V2_DEFAULT=FALSE
NEXT_PHASE=NOT_STARTED
```
