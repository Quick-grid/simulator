# GT3 Physics V2 · Fase 3.9.3

10/12/2026. A candidata local mantém a Physics V1 como padrão e a V2 como escolha explícita na Corrida rápida. A avaliação humana depende de manifestação do avaliador.

## Diagnóstico inicial

A Fase 3.9.2 registrou RAF p95 de 16,8 ms no cenário canônico e na candidata com 10 e 20 carros, e de 17,0 ms na página vazia. O p95 de execução do callback da candidata foi de 2,8 e 3,4 ms. Os traces da época encontraram composição, chamadas de VSync e esperas de apresentação tanto com a página vazia quanto em corrida. O estudo mediu a cadência do provedor do Windows, que não identifica quando cada pixel foi apresentado. O custo do profiling detalhado já tinha sido isolado na 3.9.1 e esse modo permanece opcional na Corrida rápida. O ensaio comparativo de gravação de replay foi concluído na 3.9.2.

Foram lidos os dois AGENTS, o estado do projeto e o relatório completo da 3.9.2. Os 12 artefatos e 11 arquivos de origem listados no manifesto de entrega conferiram antes dos ensaios. A captura de preservação cobre 297 arquivos nos caminhos de fonte, testes, servidor, assets e metadados locais.

## Protocolo

O protocolo foi fixado antes da coleta em `protocol.json`. O benchmark sem trace usa uma página em primeiro plano no Chrome visível, viewport 1.280 × 720, DPR 1, 3 s de aquecimento após a largada e três janelas de 10 s por condição. A ordem é direta, invertida e rotacionada. O observador conserva os timestamps originais do RAF. O p95 de qualificação agrega amostras brutas, mantendo os picos de todas as janelas válidas. A metodologia reutiliza as regras de validade da 3.9.2. Qualquer tentativa incompleta permanece no conjunto de evidências com sua identificação.

O cenário canônico contém dez bots legados no Laboratório V2, Interlagos seco, três voltas, profiling e overlay. A aprovação exige RAF p95 ≤ 16,7 ms no agregado de três janelas. As comparações V1/V2 usam Interlagos seco, câmbio automático, três voltas, nível Profissional, piloto sem entrada e grids de 10 e 20 carros. Gravação e telemetria ficam desligadas. Cada física usa seu próprio posicionamento e comportamento de bots, por isso essa comparação mede a experiência em configurações equivalentes e os custos dos dois runtimes.

Um lote adicional coleta CPU amostrada e traces de layout, pintura, GC, composição e GPU. As passagens diagnósticas incluem página vazia, V1, candidata com e sem profiling detalhado e cenário canônico. A amostragem de alocações tem passagens separadas. Traces e amostragem são registrados fora das janelas do gate.

Os dados estão em `.harness/logs/phase-3-9-3/`. A primeira coleta foi interrompida após sete janelas quando o servidor local e a sessão do benchmark deixaram de responder. Os dados permanecem em `clean.json`. O servidor voltou na mesma URL. `clean-recovery.json` registra a recuperação na ordem prevista. Essa retomada permite comparar três passagens do mesmo processo Chrome, preservando o conjunto da tentativa anterior para análise.

## Qualificação de performance

**`PERFORMANCE_BLOCKED_NATIVE_FRAME_PACING`**. O cenário canônico ficou em **18,2 ms de RAF p95**, acima dos **16,7 ms**. O p95 bruto usado no gate é `18.19999999999891` ms. A página vazia ficou em 18,1 ms, e todos os grids ficaram entre 18,1 e 18,2 ms. Há confiança alta na falha do gate e confiança moderada de que a cadência observada do navegador e do host domina esse resultado. A causa nativa específica permanece indeterminada.

Windows 11 build 26200, Chrome 158.0.8127.108, Intel i5-14500, 20 processadores lógicos. O Windows informou 1.920 × 1.080 a 60 Hz, composição DWM ativa e timer de 1 ms antes da retomada. O Chrome usou ANGLE D3D11, NVIDIA T400 4 GB, driver 32.0.15.8208, com composição e rasterização aceleradas. Na coleta completa, a CPU global por janela variou de 48,6% a 97,1%, com mediana de 56,2%. A coleta mede um ambiente físico com carga concorrente variável. O timer e os eventos CDP deixam em aberto a contribuição individual do agendador, driver e compositor do Windows.

### Agregados da coleta completa

Tempos em ms. LoAF corresponde a Long Animation Frames. Slots perdidos são estimados pelos intervalos em relação ao período nominal de 60 Hz. O máximo V1 de 210,9 ms e os picos da V2 estão no JSON bruto. As 18 janelas válidas foram incluídas.

| Cen�rio | Janelas | RAF p50 | RAF p95 | RAF p99 | M�ximo RAF | JS p95 | Long tasks | LoAF | Slots estimados perdidos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| empty/0 | 3 | 17,60 | 18,10 | 18,50 | 30,40 | � | 0 | 0 | 1 |
| v1/10 | 3 | 17,60 | 18,10 | 18,40 | 210,90 | 1,30 | 0 | 1 | 12 |
| candidate/10 | 3 | 17,60 | 18,20 | 18,70 | 90,90 | 3,70 | 0 | 1 | 5 |
| v1/20 | 3 | 17,60 | 18,20 | 18,50 | 64,40 | 1,80 | 0 | 1 | 3 |
| candidate/20 | 3 | 17,60 | 18,20 | 18,50 | 43,10 | 4,70 | 0 | 0 | 2 |
| historical/10 | 3 | 17,60 | 18,20 | 18,60 | 70,60 | 4,60 | 0 | 1 | 4 |

### Resultados individuais

A primeira coleta contém janelas com trabalho JS elevado, inclusive 32,7 ms de JS p95 na candidata de 20 carros. A coleta recuperada obteve JS p95 de 4,7 ms nessa configuração. As duas séries têm amplitudes de carga de CPU diferentes e seus resultados permanecem disponíveis. O gate requer três janelas do mesmo processo, atendidas pela coleta completa. As estimativas de CPU são globais e não permitem atribuir um pico a um processo.

| Coleta | Cen�rio | Repeti��o e tentativa | V�lida | Amostras | RAF p95 | JS p95 | RAF m�x. | Long tasks | LoAF | Slots estimados perdidos | CPU global |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Interrompida | empty/0 | 1.1 | sim | 600 | 17,00 | � | 18,60 | 0 | 0 | 0 | 11,8% |
| Interrompida | v1/10 | 1.1 | sim | 592 | 16,80 | 1,40 | 133,30 | 0 | 1 | 7 | 21,2% |
| Interrompida | candidate/10 | 1.1 | sim | 598 | 16,80 | 4,00 | 33,40 | 0 | 0 | 1 | 73,9% |
| Interrompida | v1/20 | 1.1 | sim | 580 | 17,50 | 13,60 | 66,70 | 3 | 3 | 20 | 46,3% |
| Interrompida | candidate/20 | 1.1 | sim | 516 | 33,40 | 32,70 | 66,70 | 8 | 15 | 85 | 50,8% |
| Interrompida | historical/10 | 1.1 | sim | 548 | 33,30 | 28,60 | 67,00 | 5 | 11 | 53 | 48,7% |
| Interrompida | historical/10 | 2.1 | sim | 568 | 31,80 | 24,30 | 49,20 | 1 | 6 | 32 | 47,7% |
| Completa | empty/0 | 1.1 | sim | 572 | 18,00 | � | 30,40 | 0 | 0 | 1 | 75,7% |
| Completa | v1/10 | 1.1 | sim | 561 | 17,90 | 1,20 | 210,90 | 0 | 1 | 12 | 65,7% |
| Completa | candidate/10 | 1.1 | sim | 567 | 18,60 | 4,40 | 90,90 | 0 | 1 | 5 | 97,1% |
| Completa | v1/20 | 1.1 | sim | 569 | 18,20 | 1,90 | 64,40 | 0 | 1 | 3 | 72,0% |
| Completa | candidate/20 | 1.1 | sim | 569 | 18,20 | 4,60 | 18,60 | 0 | 0 | 0 | 53,8% |
| Completa | historical/10 | 1.1 | sim | 562 | 18,20 | 4,70 | 70,60 | 0 | 1 | 3 | 57,0% |
| Completa | historical/10 | 2.1 | sim | 568 | 18,10 | 4,30 | 18,70 | 0 | 0 | 0 | 60,1% |
| Completa | candidate/20 | 2.1 | sim | 568 | 18,20 | 4,60 | 18,80 | 0 | 0 | 0 | 65,0% |
| Completa | v1/20 | 2.1 | sim | 570 | 18,20 | 1,70 | 18,80 | 0 | 0 | 0 | 64,1% |
| Completa | candidate/10 | 2.1 | sim | 569 | 18,10 | 3,00 | 18,60 | 0 | 0 | 0 | 50,2% |
| Completa | v1/10 | 2.1 | sim | 566 | 18,10 | 1,40 | 19,40 | 0 | 0 | 0 | 53,7% |
| Completa | empty/0 | 2.1 | sim | 569 | 18,10 | � | 18,90 | 0 | 0 | 0 | 48,6% |
| Completa | v1/20 | 3.1 | sim | 567 | 18,20 | 1,70 | 18,70 | 0 | 0 | 0 | 50,2% |
| Completa | candidate/20 | 3.1 | sim | 566 | 18,10 | 5,10 | 43,10 | 0 | 0 | 2 | 53,8% |
| Completa | historical/10 | 3.1 | sim | 587 | 18,20 | 4,50 | 25,20 | 0 | 0 | 1 | 51,5% |
| Completa | empty/0 | 3.1 | sim | 570 | 18,20 | � | 22,70 | 0 | 0 | 0 | 61,7% |
| Completa | v1/10 | 3.1 | sim | 570 | 18,10 | 1,20 | 18,70 | 0 | 0 | 0 | 54,6% |
| Completa | candidate/10 | 3.1 | sim | 566 | 18,10 | 2,70 | 18,70 | 0 | 0 | 0 | 55,5% |

### Main thread, GC, renderização e GPU

O callback JS p95 subiu de 1,3 para 3,7 ms com dez carros e de 1,8 para 4,7 ms com vinte. Na candidata de vinte carros, o passo da sessão V2 teve p95 por janela de 3,5 a 3,7 ms, incluindo simulação e IA. A apresentação medida pelo host ficou entre 0,7 e 0,8 ms de p95 por janela. Canvas 2D desenha a pista e os veículos, com composição acelerada do Chrome. Os intervalos de GPU abaixo são de eventos observados no trace e a soma por thread pode incluir trabalho simultâneo. O p95 entre chamadas do provedor de VSync não é latência de apresentação do monitor.

| Trace | Main thread GC (ms) | Layout/pintura (ms) | Compositor e GPU, soma por thread (ms) | Swap GPU p95 (ms) | VSync call p95 (ms) | WaitForPresentation |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| empty/0 | 3,37 | 6,83 | 3,67 | � | 16,897 | 0 |
| v1/10 | 53,01 | 406,93 | 427,16 | 1,551 | 16,757 | 527 |
| candidate/10 | 94,95 | 94,33 | 464,76 | 1,658 | 16,793 | 612 |
| candidate-profile/10 | 74,78 | 136,64 | 509,27 | 1,620 | 16,762 | 617 |
| historical/10 | 103,04 | 173,78 | 467,20 | 1,855 | 16,775 | 616 |

A amostragem de alocação estimou 244 kB por RAF na V1 e 566 kB por RAF na candidata de dez carros, em janelas diagnósticas separadas. A medição é amostral e inclui objetos já coletados no intervalo. `nearest`, `sample` e o cálculo de risco apareceram entre os maiores custos próprios de CPU na candidata. O relógio detalhado de profiling apareceu no cenário canônico, que exige esse modo. As diferenças entre passagens instrumentadas descrevem os custos observados e não estimam ganho causal de uma mudança.

A cadência maior que o limite também aparece na página vazia. Os traces foram feitos depois e o provedor de VSync mostrou outra cadência. O ambiente variou entre passagens. O custo adicional da V2 foi mensurável, mas os dados não identificam cálculo redundante ou alocação removível com ganho comprovado no gate e invariantes preservadas. A fase encerra a investigação sem alteração de código produtivo. `performance-summary.json` e `allocations.json` detalham os resultados.

## Avaliação humana

Abra a [candidata local](http://127.0.0.1:5192/) e selecione **Corrida rápida → Física da corrida → Physics V2 · candidata local**. Use Interlagos, câmbio automático, três voltas e o teclado de sua preferência. A direção é Precisão 3.7.1. No layout padrão, W acelera, S freia e A/D dirigem.

1. No **Treino solo**, faça uma volta no seco e outra no molhado. Observe a resposta da direção, a frenagem, a aceleração e a transferência de peso ao entrar e sair de curva. Quando perder aderência, avalie o tempo e o espaço necessários para recuperar o controle. A telemetria local opcional marca C1, C3 e C6.
2. Em **Corrida contra IA**, experimente nove adversários no nível Veterano e 19 no Profissional. Observe as linhas dos bots, disputas, ultrapassagens e fluidez. Registre a condição da pista e o trecho se perceber um problema.
3. Complete uma volta válida e procure o tempo na biblioteca **Recordes e replays V2** da Corrida rápida. Para testar um replay, marque **Gravar replay local** antes da largada, conclua a sessão e escolha **Salvar replay local**. Recarregue a mesma URL e use **Recordes e replays V2 → Reproduzir** no mesmo Chrome.

O resultado humano permanece `PENDING` até manifestação explícita.

## Matriz de regressão e determinismo

| Verificação | Resultado |
| --- | --- |
| Suíte V2 | **122/122**. A fase preservou os testes existentes e o código produtivo. |
| Solo V2 | Oito voltas limpas, com todos os hashes e tempos idênticos à 3.9.2. |
| Pelotão estabilizado e buffered | 93 checkpoints exatos em cada política. Cada uma manteve 26 cenários limpos e dois contatos esperados no estresse molhado. |
| Pelotão experimental | Oito cenários e 48 checkpoints de B, 27 cenários e 93 checkpoints de free, todos idênticos às referências da 3.8.1. A variante free manteve os dois contatos do estresse e o incidente histórico em Spa molhado, com um contato e 119 ticks fora. |
| V1 | 40 casos com JSON idêntico e SHA-256 normalizado LF `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3`. Replays Senna e Verstappen com os mesmos hashes históricos. |
| Persistência V2 | Replay após reload com 35.331 ticks, três mudanças de comando, dez checkpoints e resultado final idêntico. O teste confirmou melhores tempos separados por clima, rejeição de volta inválida e dados V1 preservados. |
| Chrome | 16 verificações funcionais históricas, seis de determinismo e oito de Corrida rápida passaram. A matriz cobriu 24 combinações, seis alternâncias V1/V2 e 36 descartes sem sessão ou RAF residual. |
| GT3, controles e multiplayer | 51 verificações GT3/controles e 19 de multiplayer passaram. |
| Contratos e lineage | ML2.2 final 35/35, ML3.5 19/19, ML3.6 11/11 e inventário/lineage 41/41. |
| Build, produção e Git | Seis arquivos de produção idênticos ao baseline. O Chrome verificou que formulário, URL e chamada direta de produção ficam em V1. `git diff --check` passou. |

O primeiro ensaio de teclado da Corrida rápida excedeu a espera de 8 s para acelerar durante a execução concorrente dos benchmarks. A repetição isolada executou o mesmo teste sem alteração e passou os oito casos. O timeout e a repetição permanecem em `regressions/commands.json` e `regressions/retries.json`. A verificação cruzada de hashes, cenários e testes está em `regression-summary.json`.

## Git e escopo

O checkout permanece em `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`, no HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`. A branch tem cinco commits a mais que `main`. `main`, a referência local `origin/main` e a leitura somente leitura de `refs/heads/main` no remoto apontaram para `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. A árvore de trabalho já continha toda a entrega da Fase 3.9.2 e `.serena/`. A fase usa o mesmo checkout e conserva as alterações pendentes. A entrega se limita a relatório, estado do projeto e evidências locais.

## Bloqueadores e recomendação

O gate RAF e a avaliação humana continuam bloqueando a Promotion Review. Recomendo colher a decisão humana já com a candidata local e, se houver um segundo ambiente físico autorizado, executar uma confirmação do gate canônico sob o mesmo protocolo. Uma nova investigação de código precisa de um gargalo local demonstrado. Uma decisão de produto sobre o critério histórico exige autorização própria. A V2 permanece candidata local.

```text
PERFORMANCE=PERFORMANCE_BLOCKED_NATIVE_FRAME_PACING
RAF_HISTORICAL_GATE=FAIL
REGRESSION=PASS
DETERMINISM=PASS
HUMAN_ACCEPTANCE=PENDING
READY_FOR_PROMOTION_REVIEW=NO
V2_DEFAULT=FALSE
```
