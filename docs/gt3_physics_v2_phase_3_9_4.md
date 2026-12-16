# Fase 3.9.4 · Dirigibilidade humana da Physics V2

15/12/2026. A avaliação humana anterior reprovou a candidata. O usuário não conseguiu concluir uma volta. Recordes e replays, portanto, ficaram tecnicamente como `NOT_TESTED` nessa avaliação. A tabela original e a observação literal estão registradas em [avaliação humana inicial](gt3_physics_v2_human_acceptance_initial.md).

## Diferenças verificadas na implementação

| Sistema | V1 | V2 candidata |
| --- | --- | --- |
| Entrada | Teclas digitais. `playerSteering` interpola o comando normalizado por atualização, com retorno multiplicativo e ganho por velocidade. | Teclas digitais. Precisão 3.7.1 aplica teto por velocidade e condição, rampa inicial de 50 ms e limite de variação. O rack físico tem resposta nominal de 100 ms e limite de 2,4 rad/s, compartilhado com os comandos analógicos. |
| Retorno ao centro e recuperação | O comando suavizado converge para zero. O modelo também amortece guinada e reduz autoridade na saturação. Segurar S após parar solicita marcha a ré. | Soltar define alvo neutro. Solicitação e rack ainda percorrem o retorno. A ampliação no contraesterço requer comando explícito oposto à guinada e compatível com fluxo dianteiro. S só freia. O powertrain não oferece marcha a ré na Corrida rápida V2. |
| Pneus | Modelo agregado com orçamento longitudinal/lateral, retenção de aderência traseira e temperatura/desgaste efetivos. | Carga e velocidades por roda, slip ratio, ângulo de deriva relaxado por distância, curvas longitudinais/laterais e limite combinado. A sensibilidade à carga usa expoente 0,89 e o molhado altera a fricção. O runtime desta revisão não tem estado de temperatura/desgaste de pneu. |
| Dinâmica e superfícies | Modelo planar, inclinação da pista, transferência de carga aproximada, amortecimento e resposta lateral agregada. Usa o tratamento histórico de escapes e limites. | Modelo planar SI com inércia de guinada, transferência longitudinal/lateral filtrada e cálculo das forças nos oito subpassos. O descritor de Interlagos usa bandas físicas de asfalto, zebra, escape e brita. Limites visuais não criam barreiras por si. |
| Torque e freios | Curva de torque por marcha e suavização do acelerador. O freio é progressivo e sua intensidade efetiva é limitada pela aderência. | Curva de torque versus RPM, câmbio automático, freio-motor, pressão com resposta de 35 ms e 61% do torque de frenagem no eixo dianteiro. ABS atua a partir do slip longitudinal por roda e TC reduz a entrega de torque no eixo traseiro. |

O atraso do rack e a trajetória após saturação são mecanismos distintos. O corte de curso em alta velocidade, o tempo de retorno e o efeito das bandas de escape têm suporte no código e nos ensaios anteriores. A 3.7.1 mediu, a 160 km/h no seco, 0,25° de esterço físico no primeiro tick, 250 ms até 90% do ângulo mantido e 233 ms no retorno a 10%. A mesma fase registrou, em entradas humanas anteriores, escape na transição C2/C3 e deriva após soltar a direção. Sem a fita da sessão reprovada na 3.9.3, não há como atribuir o incidente do avaliador a uma dessas causas.

### Diferença entre piloto e automação

O benchmark das oito voltas usa `runEliteTrial` com a política de qualificação solo. O controlador analógico conhece projeção na pista, linha otimizada, horizonte de curvatura, velocidades alvo à frente, aderência local, pose, guinada e estado do veículo. Decide pedal e esterço fracionários a cada tick de 60 Hz. O jogador usa teclas discretas e pistas visuais, com a adaptação de velocidade e contraesterço da Precisão 3.7.1. O seguidor digital de curvas da 3.7.1 também lê o estado para decidir, e os presets de curva fornecem posição e velocidade de partida. Esses ensaios medem dinâmica ou controlabilidade sob hipóteses específicas.

Na Corrida rápida com adversários vale a política estabilizada, com troca para o RacePlanner em tráfego. A variante de experimento free já apresentava contato e saída em Spa molhado. Esse caso tem uma trilha própria e não representa a política selecionada para a corrida do usuário. Não houve gravação da corrida humana que permita atribuir sua reprovação a uma decisão específica dos bots.

## Protocolo de teclado

O harness abre o treino solo normal em Interlagos, no seco e no molhado, desde a largada, no Chrome. Usa câmbio automático, três voltas configuradas e a mesma fita cronológica de eventos reais do Playwright para V1 e V2. A fita acelera, dá toques curtos, inverte o sentido, alivia o pedal, freia, esterça sob frenagem, solicita contraesterço e volta a acelerar com esterço. O harness apenas lê amostras e não escolhe comandos pelo estado observado. Na fase exploratória, as trajetórias divergem, portanto os mesmos comandos chegam a curvas, velocidades e superfícies diferentes. As medições em RAF têm resolução de frame e incluem o agendamento do navegador. Elas não fornecem latência elétrica do teclado ou tempo até o pixel.

O render da V2 interpola poses adjacentes no relógio de apresentação. Direção normalizada na leitura é comando antes do rack, e a telemetria V2 pode distinguir o ângulo físico. Os números de esterço V1 e V2 do harness representam os comandos de cada engine, não ângulos absolutos equivalentes. A reprodução de uma fita aberta é um ensaio de resposta, não um modelo de piloto nem um teste de volta válida.

| Física / clima | Km/h antes → depois do primeiro freio | Sinal de esterço após primeiro toque (ms) | Maior `abs(β)` em avanço (rad) | Maior distância lateral ao eixo (m) | Velocidade longitudinal mínima sob S final (m/s) |
| --- | ---: | ---: | ---: | ---: | ---: |
| V1 seca | 141,5 → 0,1 | 16,2 | 0,019 | 23,44 | −14,17 |
| V2 seca | 116,2 → 78,2 | 14,8 | 0,202 | 26,22 | ≈0 |
| V1 molhada | 16,7 → 0,5 | 25,5 | 0,026 | 23,17 | −5,63 |
| V2 molhada | 76,0 → 50,5 | 7,3 | 0,948 | 23,99 | +2,50 |

O ensaio verificou as transições de tecla, resposta em ambos os sentidos, aplicação e liberação do freio. As quatro fitas abertas saíram da faixa nominal. As posições no início do trecho programado de freio com esterço variaram de 133 a 324 m de projeção, e as velocidades diferiram. Por isso a coluna de frenagem descreve o resultado do roteiro inteiro, sem isolar capacidade de parada em linha reta. O maior sideslip em avanço da V2 molhada é um sintoma observado sob essa sequência. O ensaio não sustenta um diagnóstico de parâmetros incorretos de pneu. A marcha a ré da V1 foi observada no seco e no molhado. Na V2 seca, S parou o carro sem recuo. A V2 molhada ainda avançava durante a janela. O código confirma a diferença de capacidade de manobra, mas sua participação no abandono da volta original é inconclusiva.

Os dados completos estão em `keyboard-final.json`. Uma tentativa inicial começou no semáforo V1 por erro no teste de prontidão. A segunda mostrou que exigir desaceleração líquida durante um pulso em qualquer posição era inadequado porque a V1 também recua e já podia estar fora da faixa. Os dois resultados foram preservados. O teste final espera a largada e verifica comando de freio, liberação e observáveis separados de velocidade.

### Aceleração e frenagem em reta

O modo `--straight` usou 1,50 s de acelerador, 0,35 s em inércia e 0,55 s de freio. Os quatro casos passaram as asserções de aceleração, redução de velocidade, freio recebido e esterço neutro.

| Física / clima | Km/h antes → depois do freio | Avanço no freio (m) | Variação lateral máxima (m) |
| --- | ---: | ---: | ---: |
| V1 seca | 251,3 → 144,9 | 34,22 | 0,582 |
| V2 seca | 36,5 → 11,9 | 3,86 | 0,022 |
| V1 molhada | 256,6 → 151,7 | 34,15 | 0,626 |
| V2 molhada | 23,3 → 7,4 | 2,39 | 0,010 |

São velocidades reportadas pelos runtimes após a mesma duração, em posições iniciais laterais diferentes, −4,50 m na V1 e +1,06 m na V2. A seção de freio começa a velocidades muito diferentes. A distância da tabela mede avanço durante o pulso, sem representar distância de parada em uma entrada equivalente. A resposta longitudinal da V1 neste ensaio explica por que copiar a fita também muda onde cada física chega. Ela não define uma meta de aceleração realista para a V2. Os dados estão em `keyboard-straight.json`.

### Ensaios controlados em curva e contraesterço

O benchmark físico da 3.7.1 foi reexecutado separadamente. Ele usa um seguidor com contexto de pista, condições iniciais declaradas e controle longitudinal roteirizado. Os 16 casos sintéticos da Precisão permaneceram limpos.

| Caso | Progressiva 3.7, ticks fora | Precisão 3.7.1, ticks fora |
| --- | ---: | ---: |
| C1 seca, 90 km/h, centro | 180 | 0 |
| C1 seca, 90 km/h, +6 m | 97 | 0 |
| C3 seca, 160 km/h | 0 | 0 |
| C6 seca, 100 km/h | 0 | 0 |
| C1 molhada, 90 km/h, centro | 101 | 100 |
| C1 molhada, 90 km/h, +6 m | 116 | 107 |
| C3 molhada, 160 km/h | 68 | 69 |
| C6 molhada, 80 km/h | 0 | 0 |

No ensaio inicializado em sobresterço com os mesmos comandos e critérios de recuperação, os dois perfis recuperaram em 0,75 s seco e 0,88 s molhado com decisões a cada 100 ms. A 200 ms, levaram 1,17 s e 1,35 s. Isso mede a sensibilidade ao momento da correção em um estado definido, em contraste com a fita de largada em condições reais de uso que não escolhe comandos conforme o estado. O perfil anterior não recuperou os casos molhados e perdeu as duas passagens secas de C1, portanto a evidência não justifica reverter para a Progressiva 3.7.

## Compatibilidade e reteste

A fonte do laboratório participa do SHA-256 de ambiente dos replays locais. Uma mudança de controle que toque arquivos cobertos pode rejeitar bundles 3.9.2, mesmo com comandos pós-adaptador armazenados. Antes de adotar nova revisão, o carregador precisa identificar explicitamente a revisão antiga e encaminhá-la à implementação original. Substituir a referência congelada ou aceitar a fita à força comprometeria o teste de compatibilidade. A fase conserva o runtime e seus fingerprints.

Abra [a candidata local](http://127.0.0.1:5192/). Selecione **Corrida rápida → Física da corrida → Physics V2 · candidata local → Treino solo**, em **Interlagos seco**, câmbio automático e teclado. No layout padrão, **W** acelera, **S** freia e **A/D** dirigem. Antecipe a frenagem em linha reta e use toques de direção sem segurar o acelerador durante toda a curva. O objetivo inicial é completar **uma volta válida**. Se perder o carro, anote a curva, a velocidade aproximada e o comando que precedeu a perda. A telemetria local é opcional. Só depois de completar uma volta previsível avance para molhado, adversários, recorde e replay após recarregar.

O checkout é `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`. `main`, `origin/main` e a referência consultada no remoto apontam para `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. As alterações pendentes das fases anteriores foram preservadas.

## Performance

O gate canônico repetiu o cenário histórico de dez bots em Interlagos com profiling e overlay. Foram medidos três aquecimentos de 3 s e três janelas de 10 s por condição, com os intervalos RAF originais. O p95 por janela do cenário histórico foi **16,8 / 16,9 / 16,9 ms**, e o agregado foi **16,9 ms**, acima de **16,7 ms**. A página vazia marcou **16,8 / 17,0 / 17,0 ms** e agregado de **17,0 ms**. O p95 de execução JS canônica por janela foi **10,2 / 10,4 / 10,9 ms**. O diagnóstico ambiental da 3.9.3 segue como referência. Não foi feita outra campanha nativa.

Durante a fita solo, as quatro sessões headless registraram RAF p95 de 16,8 ms. Os picos variaram. A V1 seca teve um intervalo de 233,2 ms e a V2 ficou em 17,1 ms de máximo neste lote. Essa medição inclui o observador e tem escopo distinto do gate. Na V2, os p95 seco/molhado do callback JS foram 1,5/1,2 ms, do passo da sessão 0,9/0,7 ms e da apresentação 0,7/0,7 ms. São contadores próprios e sobrepostos. GC e composição foram investigados separadamente nos traces da 3.9.3. A amostra de resposta a tecla da tabela mede da entrega do evento à primeira leitura de comando com sinal, sem medir o ângulo de pneu, a apresentação ou a latência de entrada de ponta a ponta.

## Decisão de recuperação

O harness e a auditoria reproduzem diferenças de comando, frenagem, superfícies e recuperação. Nenhum ensaio novo demonstrou uma alteração pequena que melhorasse uma volta inteira ou preservasse demonstravelmente a compatibilidade se os comandos fossem alterados. A correção da experiência permanece **incompleta**. A candidata existente está disponível para reteste orientado. Um próximo ajuste justificável deve partir de um trecho reproduzido da sessão humana, com a fita ou telemetria da primeira curva em que o carro deixa de acompanhar a intenção do piloto. Só depois vale avaliar alterações na direção ou no powertrain com baselines separados.

## Matriz de regressão

| Gate | Resultado |
| --- | --- |
| V2 existentes | 122/122, incluindo controle, colisão e persistência em Node. |
| Novos ensaios de teclado | Quatro sessões de fita mista e quatro em reta passaram no Chrome. As trajetórias que saíram da pista seguem na evidência. |
| Solo qualificado | Oito voltas limpas. Tempos e hashes idênticos ao baseline. |
| Quatro políticas de pelotão | 93 checkpoints de A, 93 buffered, 93 free e 48 B, todos idênticos aos baselines. A e buffered preservaram 26 cenários limpos e dois contatos esperados no estresse. B preservou oito cenários limpos. Free preservou 25 cenários limpos, o estresse e o incidente histórico de Spa molhada. |
| V1 | 40 benchmarks com JSON e SHA-256 normalizado LF idênticos. Replays históricos Senna e Verstappen reproduziram os hashes anteriores. |
| Persistência e recordes | Chrome reproduziu após reload 35.331 ticks, três transições de comando e dez checkpoints. Passaram atualização de melhor tempo, separação por clima, rejeição de volta inválida e isolamento V1. |
| Rollback, browser e determinismo | Passaram 24 configurações, seis alternâncias V1/V2, oito testes de Corrida rápida, 16 funcionais e seis de determinismo. O primeiro teste de aceleração de Corrida rápida excedeu o timeout durante as regressões paralelas e passou na repetição isolada. |
| GT3, controles, multiplayer e produção | 51 testes GT3/controles, 19 de multiplayer e o teste de exclusão da V2 em produção passaram. |
| Contratos e lineage | ML2.2 final 35/35, ML3.5 19/19, ML3.6 11/11 e inventário/lineage 41/41. |
| Build e preservação | Seis artefatos iguais à referência de produção. Foram conferidos 297 arquivos de entrada da 3.9.3, 12 evidências da 3.9.2 e dez da 3.9.3. `git diff --check` passou. |
| Performance | Gate RAF falhou em 16,9 ms para o limite de 16,7 ms. |

As regressões compararam hashes e resultados idênticos. Não houve uma revisão nova de física, comandos ou contratos para classificar como mudança intencional. O único arquivo novo executável é o harness de teclado. Para reproduzi-lo, execute `node scripts/test_gt3_human_keyboard_browser.js` com a candidata local ativa. A opção `--straight` seleciona o ensaio de reta. Os dados desta fase e as tentativas estão em `.harness/logs/phase-3-9-4/`, com o resumo em `regression-summary.json`.

```text
HUMAN_ACCEPTANCE_INITIAL=FAIL
HUMAN_DRIVING_RECOVERY=INCOMPLETE
HUMAN_ACCEPTANCE_CURRENT=PENDING_RETEST
RAF_HISTORICAL_GATE=FAIL
REGRESSION=PASS
DETERMINISM=PASS
READY_FOR_PROMOTION_REVIEW=NO
V2_DEFAULT=FALSE
```
