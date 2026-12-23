# Requalificação integrada · 4.7.2

## Frenagem sem ABS a 27 m/s

| Piso | Caminho até ≤ 0,5 m/s | Pico lateral | Pico de deriva com u > 5 m/s | Guinada final | Resultado |
|---|---:|---:|---:|---:|---|
| Seco uniforme | 33,03 m | 0 | 0° | 0 | PASS |
| Molhado uniforme | 47,24 m | 0 | 0° | 0 | PASS |
| Seco asfalto/grama | 37,62 m | 1,30 m | 70,67° | −5,65 rad | FAIL |
| Molhado asfalto/grama | 53,09 m | 2,30 m | 73,18° | −6,92 rad | FAIL |

O [protocolo prévio](gt3_physics_v3_performance_protocol_review.md) limita a 35/50 m no uniforme e 55/70 m no assimétrico, com 3 m laterais, 10° de deriva e sem giro. O veículo cruzou os limites angulares nos dois ensaios assimétricos. A distância por si só daria uma conclusão insegura. A divisão fixa no plano usa grama para y positivo e asfalto no restante. Aderência e frenagem são avaliadas roda a roda.

A medição inicial subtraía a guinada acumulada do rumo global e usava a velocidade no eixo mundial. O cálculo corrigido usa componentes longitudinais e laterais locais, soma a distância percorrida e acompanha os picos lateral e angular. As tentativas anteriores permanecem arquivadas. A classificação não mudou. Os oito hashes de condução continuaram idênticos.

Referências históricas seco/molhado, com configuração e arquivos brutos indisponíveis, foram 27,90/37,48 m no uniforme, 38,87/45,06 m no split, 0,32/1,45 m de desvio e 0,17°/3,09° de deriva. Não se presume equivalência de superfícies ou de método. Mantida a reprovação ampla. Não foram repetidas as 924 execuções nem promovido um controlador de ABS. Pneus seguem parciais e o conjunto integrado falha no requisito de estabilidade.

## Dirigibilidade automatizada

| Teto de transições por segundo | Atraso pedido | Piso | Média km/h | Transições | Saídas | Volta |
|---:|---:|---|---:|---:|---:|---|
| 2 | 0 | seco | 64,15 | 286 | 0 | válida |
| 4 | 0 | seco | 70,05 | 428 | 0 | válida |
| 8 | 0 | seco | 71,48 | 598 | 0 | válida |
| 8 | 0 | molhado | 64,55 | 812 | 0 | válida |
| 8 | 150 ms | seco | 63,22 | 331 | 3 | incompleta |
| 4 | 250 ms | seco | 48,97 | 29 | 2 | incompleta |
| 2 | 350 ms | seco | 52,70 | 19 | 1 | incompleta |

A média vem do progresso líquido dividido pelo tempo desde a partida. Os ensaios usaram entradas binárias a cada dois ticks e espaçamento mínimo entre mudanças de direção, incluindo retorno ao centro. Atrasos efetivos de 166,7/266,7/366,7 ms após arredondamento a 30 Hz. O piloto automático de teste usa posição, orientação, velocidade e antecipação do traçado. As velocidades-alvo também variaram, por isso os resultados não isolam o efeito causal do atraso. A validação mínima prévia passou nos três tetos secos com média acima de 60 km/h. O ritmo é conservador. Não há comprovação de condução competitiva ou conforto humano.

Contraesterço após perturbação moderada e retorno a partir de deslocamento de 13 m passaram nos dois climas. A derrapagem com 8 m/s laterais a 17 m/s longitudinais terminou fora da pista nos dois casos. Não se classificam as sensibilidades adicionais como requisito obrigatório retroativo. A avaliação ampliada continua desfavorável. A taxa relatada anteriormente de até 21,3 transições/s não foi usada como limite humano.

## Custo offline e determinismo

120 ticks de aquecimento, 720 amostras por tamanho, carros distribuídos pela pista, relançados a cada 90 ticks, sem desenho ou bots. O p95 otimizado foi 0,4085 ms com dez e 0,5486 ms com vinte, dentro dos orçamentos de 1 e 4 ms. Outra sequência, sob carga concorrente, mediu referência e grade em processos separados, respectivamente 1,3348 → 0,7185 ms e 1,6541 → 0,8176 ms. Não extrapolar a diferença para outras máquinas ou pelotões em disputa. Projeções, materiais e hash de volta no [relatório de reconstrução](gt3_physics_v3_reconstruction_report.md). A reprodução no mesmo runtime passou. Não foi demonstrada igualdade bit a bit entre motores JS.

## Navegador

Chrome 159.0.8154.113 visível, 1280 × 720, DPR 1, DWM 59,978 Hz e controle vazio observado a 59,981 Hz. Três janelas de 10 s com foco confirmado por documento e Windows em cada condição e uma passagem separada de tracing. Sem alteração do relógio ou do monitor. O alvo histórico de 16,700 ms falhou em todas as condições.

| Cenário | Intervalos | p50 / p95 / p99 / máximo em ms | Perdas estimadas | Callback p95 em ms | Heap máximo MiB |
|---|---:|---|---:|---:|---:|
| Vazio | 1.805 | 16,7 / 16,8 / 16,8 / 16,9 | 0 | — | 1,49 |
| V1 dez carros | 1.801 | 16,7 / 16,8 / 16,8 / 17,1 | 0 | 2,5 | 8,79 |
| V3 solo | 1.799 | 16,7 / 16,8 / 16,8 / 50,0 | 7 | 0,7 | 5,32 |
| V3 P1 | 1.805 | 16,7 / 16,8 / 16,8 / 33,3 | 1 | 0,9 | 6,10 |
| V3 P2 | 1.802 | 16,7 / 16,8 / 16,8 / 50,0 | 2 | 0,8 | 6,07 |

Nenhuma long task nas 15 janelas selecionadas. As perdas estimadas de solo/P1/P2 foram 0,388% / 0,055% / 0,111%. Callback V3 inclui interpolação, desenho e HUD. Física no servidor medida separadamente. Os traces registraram GC máximo de 2,501 / 3,801 / 2,639 ms nesses três cenários. Apresentação p95 de 16,719 ms na V1 e 16,690 ms no solo. O vazio não produziu eventos suficientes de apresentação. Em dupla há eventos simultâneos dos dois contextos, inviabilizando atribuição individual. Os contadores globais WMI incluem outros processos e apresentaram leituras acima de 100%. Não interpretar como carga exclusiva do jogo. Medianas de CPU/GPU mais ocupada foram 39,25/30%, 39,5/60% e 69,5/46% em solo/P1/P2. Houve regressões concorrentes em parte da coleta.

A primeira interface foi substituída pelos componentes originais do Quick-grid. A primeira série V3 anterior à correção do conta-giros foi repetida, assim como traces sem cobertura do SO e uma janela sem primeiro plano confirmado. A prova integral inicial teve um evento blur na troca de tela antes do primeiro intervalo. Resultados de pista preservados e janela longa recusada para qualificação. Os registros de tentativas e os blocos de 60 s constam das [evidências](gt3_physics_v3_phase_4_7_2_evidence.json).

O controle vazio também ultrapassou o alvo, o que indica contribuição do ambiente. Não foram subtraídos percentis ou atribuídas causas entre computadores. Permanecem as reprovações históricas de 16,920 ms solo, 16,780 ms multiplayer e 17,080 ms vazio no computador anterior. O protocolo complementar permanece exclusivamente diagnóstico por decisão do usuário.
