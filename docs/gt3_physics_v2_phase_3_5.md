# Quick-grid — Fase 3.5 · Racecraft V2

## Preservação e escopo

O worktree local `Quick-grid-phase-3-5` usa `codex/gt3-physics-v2-phase-3-5`, partindo de `f55fe10f101c0a87b2a935c70045cd9081ca0060` com a sobreposição aprovada da Fase 3.4. O snapshot preservou os 70 arquivos modificados ou não rastreados e registrou hashes de 96 artefatos anteriores. SHA-256 do manifesto `3408e189cff830a5b7ced8800b4b317897a4466b4d1be62fa91b0d930eb4df00`. A referência `main` está em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`.

Antes da implementação, os 45 testes V2 passaram. Os 13 cenários de tráfego calibrado reproduziram os dados da Fase 3.4. A captura via PowerShell desta execução usou CRLF, enquanto o arquivo anterior usa LF. A comparação estruturada conferiu todos os valores. O diagnóstico inicial foi executado antes de alterar as decisões e conferiu o hash final dos quatro pelotões com o baseline.

O perfil é `3.4-gt3-power-anchor-preliminary`, com fingerprint físico `2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db`. A matriz física completa foi reproduzida e comparada com o arquivo 3.4. A identidade de racecraft incorpora as novas fontes, o controlador e a geometria. As decisões são opcionais para observação e `racecraft: false` seleciona o planejador anterior para as comparações locais. A V2 continua no laboratório headless, com `supportsTraining: false`.

## Critérios definidos para avaliação

O registro `docs/gt3_physics_v2_phase_3_5_criteria.json` foi criado antes das mudanças do planejador e da comparação principal. As corridas limpas exigem zero contatos, sobreposições, ticks fora da pista e saltos de projeção. Os oito solos devem terminar antes de 300 s. Bloqueio contínuo tem limite de 3 s. Os limiares de comparação de ritmo são 10% para a mediana e 15% para o progresso mínimo, com diferenças individuais preservadas nos dados.

Concluir exige folga longitudinal de 7,6 m entre centros, correspondente a um carro de 4,8 m e margem de 2,8 m, mantida por um segundo. A faixa deve ter sido atingida com erro abaixo de 0,5 m nos casos positivos. Os ensaios de oportunidade comprovada exigem ao menos uma passagem mantida do perseguidor. Os negativos exigem recusa ou aborto seguro. A quantidade de passagens nos pelotões históricos depende da existência de oportunidade executável.

Os quatro pelotões históricos mantêm o corte de 300 s e suas sementes. As corridas completas solicitadas e seus controles com ritmo heterogêneo foram executados por 360 s em ambos os planejadores. Os checkpoints de 300 s são apresentados. A extensão foi decidida após a exploração ter mostrado carros ainda em movimento em Spa molhada além dos 300 s, e permite medir a chegada em uma janela igual de comparação. O corte temporal distingue participantes ainda em prova de DNF físico.

## Diagnóstico anterior às regras novas

A referência auditada para esta fase usa a calibração 3.4. A contagem de 361/491 do pedido descreve a configuração física anterior registrada no relatório 3.4. Com o perfil calibrado, o funil reproduzido tem 380/490 tentativas na faixa-alvo.

| Pelotão calibrado | Tentativas iniciadas | Faixa-alvo atingida | Lado a lado | Avanço com folga | Mantidas | Menor distância mediana nas tentativas que atingiram a faixa |
|---|---:|---:|---:|---:|---:|---:|
| Interlagos seco, 10, seed 17 | 57 | 43 | 0 | 0 | 0 | 24,33 m |
| Monza molhado, 10, seed 83 | 60 | 51 | 0 | 0 | 0 | 26,11 m |
| Mônaco molhado, 20, seed 503 | 168 | 130 | 0 | 0 | 0 | 23,50 m |
| Spa seco, 20, seed 17 | 205 | 156 | 0 | 0 | 0 | 25,26 m |

Na mesma ordem, os abortos por conflito/envelope/tempo/finalização foram 32/17/8/0, 23/11/26/0, 95/46/25/2 e 86/47/70/2. O tempo agregado de frenagem enquanto o alvo ainda era o líder longitudinal foi de 15,73, 39,92, 70,47 e 161,23 s-piloto durante as tentativas. Os dados registram erro lateral, orientação, comando de direção, alvo e velocidade real, aceleração, ABS, TC e saturação.

O gargalo medido antecede o emparelhamento. A aprovação antiga verificava três segundos de ocupação, porém não exigia alcançar, limpar e manter a posição. O limite fixo de sete segundos podia terminar após o deslocamento lateral com o rival ainda a mais de 20 m. Os rivais usavam velocidade constante, o que subestimava sua aceleração na retomada. A contagem de densidade vetava candidatos antes de avaliar seu corredor individual. Esses mecanismos explicam tentativas laterais sem vantagem longitudinal sustentada.

Os ensaios positivos demonstram que o controlador existente executa uma trajetória aprovada com separação, avanço e manutenção. A implementação preserva suas equações e ganhos. A previsão de potência disponível serve para testar uma proposta. Os comandos continuam sendo acelerador, freio e direção aplicados pelo integrador V2.


A execução dos casos positivos apresentou as medidas abaixo. O erro lateral máximo após alcançar a faixa considera as amostras enquanto o compromisso ainda estava ativo. Ele pode crescer durante uma transição posterior registrada na mesma tentativa.

| Caso | Erro lateral máx. após faixa atingida | Erro de orientação máx. na tentativa | Máximo esterço normalizado | TC / ABS durante tentativa (ticks) |
|---|---:|---:|---:|---:|
| A-straight | 0,429 m | 0,108 rad | 0,243 | 49 / 0 |
| B-wide-bend | 0,185 m | 0,035 rad | 0,200 | 13 / 0 |
| D-three-cars | 0,438 m | 0,108 rad | 0,243 | 56 / 0 |
| H-wet | 0,197 m | 0,118 rad | 0,240 | 292 / 0 |

## Arquitetura e previsão

`src/ai/gt3V2Racecraft.js` implementa `gt3-v2-racecraft-2`. A classe reutiliza limites geométricos, revalidação de curto prazo e proteção de barreira do planejador anterior. A nova avaliação verifica saída de faixa, avanço, folga, manutenção e uma possibilidade de retorno em um horizonte de até 12 s. A frequência tática permanece em 10 Hz, com proteção longitudinal a 60 Hz e física a 480 subpassos por segundo.

A mudança lateral usa o polinômio quíntico `d(t) = d0 + Δd(10u³ − 15u⁴ + 6u⁵)`, com `u = clamp(t/T,0,1)` e duração `T = clamp(sqrt(6|Δd|/(0,45 aL)),1,3,4)` em segundos. O percurso amostra 0,2 s, usa derivadas analíticas de velocidade e aceleração lateral e considera a curvatura no deslocamento `κ/(1 − κd)`.

A previsão longitudinal limita a aceleração líquida a 3,5 m/s² e ao valor estimado por torque, marcha, diferencial, eficiência e arrasto. A reserva de 25% representa perdas dinâmicas e incerteza de execução. O modelo considera trocas por rotação e a rampa de corte do limitador. O passo limita a desaceleração ao orçamento demonstrado pelo piloto e respeita a velocidade segura nas curvas. O teto de ritmo pessoal, quando presente nos ensaios, fica fixo desde a largada.

Os rivais aceleram na previsão até o seu teto local, com estimativa pelo trem de força e limite a partir da aceleração observada. Os compromissos laterais do tick anterior ficam visíveis para todos os pilotos no mesmo estado inicial do tick. Rivais sem compromisso têm deslocamento lateral extrapolado e limitado a ±0,9 m. As atualizações seguem ordem estável por identidade. O planejador usa essa hipótese determinística de movimento para avaliar os candidatos.

A viabilidade combina demanda longitudinal e lateral em elipse, conservando o fator de orçamento de 1,55 da checagem histórica e acrescentando a componente longitudinal. A aderência prevista é consultada nas quatro rodas e pode reduzir o orçamento. A previsão usa caixas orientadas, SAT, margens históricas e varredura contínua entre amostras com as primitivas geométricas da própria V2. A broad phase do planejador considera distância no mundo e deslocamento relativo, cobrindo trechos próximos e hairpins. As caixas da varredura são expandidas em 0,275 m em cada semieixo. Esse cálculo é consultivo e não aplica impulsos.

A densidade global dá lugar à ocupação dos corredores e à evolução de todos os rivais próximos, incluindo o carro seguinte ao alvo e os que vêm por trás. O retorno previsto espera que haja folga longitudinal para a transição. Durante a execução, a checagem independente de três segundos e a proteção longitudinal podem abortar uma aprovação anterior. O identificador `piloto:serial:alvo` acompanha a tentativa até seu resultado. O prazo depende da duração prevista com reserva de dois segundos.

## Estados e consolidação

| Estado | Condição e ação |
|---|---|
| FOLLOW | Mantém distância segura e procura uma oportunidade com avanço suficiente |
| PREPARE | Assume uma faixa aprovada e preserva a proteção de aproximação durante o deslocamento |
| COMMIT | Faixa-alvo atingida, trajetória e lado mantidos enquanto o carro se aproxima |
| SIDE_BY_SIDE | Centros a menos de 5,8 m longitudinalmente, mantendo o corredor escolhido |
| CLEAR | Rival ficou 7,6 m atrás. Aguarda um segundo contínuo antes de contar uma passagem mantida |
| REJOIN | Retorna apenas após checar ocupação, aproximação traseira, aderência e barreiras |
| ABORT | Mantém a faixa corrente e aplica carência de 85 ticks antes de uma nova tentativa |
| RECOVER / DEFEND / COOLDOWN | Conservam as intervenções de aderência, faixa e pós-chegada do laboratório |

Alcançar a faixa é registrado separadamente de iniciar uma tentativa e de completar a passagem. O evento de manutenção registra o tick, o alvo e o identificador da tentativa. O ponto `sM` da passagem identifica a primeira folga atingida, e `maintainedAtSM` identifica o local da manutenção confirmada. A classificação continua congelando na linha enquanto o carro físico segue em movimento.

## Risco e compressão no molhado

O fixture histórico inicia diretamente com A parado, B a 16 m/s a 1,80 m da traseira de A e C a 21 m/s a 5,30 m de B. Seu código contém apenas essas condições iniciais. Não há um registro anterior que permita inferir quando a situação começou a se formar. O primeiro estado observável já oferece menos espaço que os 14,25 m medidos para frear B até quase parar. A frenagem máxima começa no tick zero. O primeiro contato continua inevitável por frenagem nesse estado. A evitabilidade do segundo permanece indeterminada.

`v2Risk` calcula dimensões projetadas, aproximação, tempo até conflito e a margem para `dNec = 1,7 + 0,58v + max(0,v² − vL²)/(2aB)`. A proteção considera também carros além do líder imediato, por exemplo uma fila que está comprimindo. Uma margem negativa pode reduzir o alvo pela mesma equação de acompanhamento, sem tocar em posições ou impulsos.

O ensaio `risk-earlier-wet` parte de folgas declaradas de 60,2 e 31,2 m. Ele fornece uma condição inicial anterior e viável para observar a desaceleração. O ensaio `risk-propagation-wet` começa com três carros em movimento e manda o líder frear após dois segundos, aplicando o pedal pelo integrador. Ambos são contrafactuais independentes. Os ensaios preservam as superfícies e colisões V2 e não reconstruem um histórico inexistente do fixture original.

## Observação e reprodução

A interface `gt3-v2-tactical-1` expõe estado, alvo, lado, tentativa, trajetória com tick de origem, aprovação ou rejeição, risco e resultado. Os observadores recebem cópias. Testes alteram intencionalmente essas cópias e confirmam o mesmo estado físico final. A interface permanece disponível no laboratório headless para uma futura visualização.

As evidências ficam em `Quick-grid-validation/gt3-phase-3-5`. Arquivos terminados em `-final.json` são a comparação final. Os arquivos `initial` e `v2` a `v5` documentam exploração. O relatório usa os ensaios finais. `funnel-before.json` registra o diagnóstico anterior à mudança de regras. `physics-final.json` reproduz a matriz de calibração.

## Resultados

| Cenário | Expectativa | Tentativas / faixa / lado a lado / mantidas | Abortos | Contatos / sobreposições / saídas |
|---|---|---:|---:|---:|
| A-straight | Passagem mantida | 1 / 1 / 1 / 1 | 0 | 0 / 0 / 0 |
| B-wide-bend | Passagem mantida | 1 / 1 / 1 / 1 | 0 | 0 / 0 / 0 |
| C-hairpin | Condução e revalidação seguras | 0 / 0 / 0 / 0 | 0 | 0 / 0 / 0 |
| D-three-cars | Passagem mantida | 1 / 1 / 1 / 1 | 0 | 0 / 0 / 0 |
| E-side-by-side | Condução e revalidação seguras | 0 / 0 / 0 / 0 | 0 | 0 / 0 / 0 |
| F-lost-opportunity | Condução e revalidação seguras | 4 / 3 / 3 / 2 | 2 | 0 / 0 / 0 |
| G-abort | Condução e revalidação seguras | 3 / 3 / 1 / 1 | 2 | 0 / 0 / 0 |
| H-wet | Passagem mantida | 1 / 1 / 1 / 1 | 0 | 0 / 0 / 0 |
| I-dense-10 | Condução e revalidação seguras | 0 / 0 / 0 / 0 | 0 | 0 / 0 / 0 |
| J-no-opportunity | Recusa | 0 / 0 / 0 / 0 | 0 | 0 / 0 / 0 |
| risk-earlier-wet | Condução e revalidação seguras | 0 / 0 / 0 / 0 | 0 | 0 / 0 / 0 |
| risk-propagation-wet | Condução e revalidação seguras | 0 / 0 / 0 / 0 | 0 | 0 / 0 / 0 |
| late-compression-wet | Impactos de estresse | 0 / 0 / 0 / 0 | 0 | 2 / 0 / 0 |

No cenário F, a tentativa inicial do perseguidor foi abortada por conflito no tick 90. Depois de o tráfego traseiro passar, uma nova tentativa distinta foi mantida. No cenário G, as tentativas do perseguidor foram abortadas nos ticks 6 e 114, enquanto o rival completou sua passagem. O cenário C percorreu a frenagem e retomada do hairpin com segurança, mas não aprovou uma passagem. O cenário I recusou todas as 3.426 propostas amostradas. Esses dois casos limitam a qualificação competitiva.

### Pelotões históricos da Fase 3.4

| Pelotão | Progresso mínimo / mediano aos 30 s, 3.4 → 3.5 (m) | Chegada mediana / última, 3.4 → 3.5 (s) | Tentativas / mantidas / abortos 3.5 | Maior bloqueio (s) |
|---|---:|---:|---:|---:|
| Interlagos-10-dry | 525,92 / 569,39 → 492,82 / 540,89 | 174,66 / 181,40 → 177,91 / 185,96 | 0 / 0 / 0 | 0,65 |
| Monza-10-wet | 669,20 / 682,70 → 640,63 / 664,76 | 208,87 / 215,88 → 212,15 / 221,98 | 0 / 0 / 0 | 0,65 |
| Monaco-20-wet | 236,64 / 340,59 → 231,45 / 315,92 | 207,52 / 223,66 → 213,08 / 232,44 | 0 / 0 / 0 | 1,58 |
| Spa-20-dry | 362,39 / 467,12 → 322,40 / 381,27 | 253,82 / 265,96 → 259,26 / 275,30 | 0 / 0 / 0 | 1,55 |

Todos os 60 participantes terminaram até 300 s, com zero incidentes. O planejador novo rejeitou as propostas antes do início de movimento lateral. As rejeições são avaliações de candidatos a 10 Hz, podendo se repetir ao longo de uma mesma janela.

| Histórico | Propostas avaliadas | Envelope | Sem folga longitudinal no horizonte | Conflito |
|---|---:|---:|---:|---:|
| Interlagos-10-dry | 12731 | 9952 | 2127 | 652 |
| Monza-10-wet | 11388 | 7418 | 3736 | 234 |
| Monaco-20-wet | 37983 | 32713 | 3400 | 1870 |
| Spa-20-dry | 33876 | 25290 | 7117 | 1469 |

### Corridas completas solicitadas

| Corrida | Chegada mediana / última, 3.4 → 3.5 (s) | Chegadas aos 300 s, 3.4 → 3.5 | Tentativas / mantidas / abortos 3.5 | Mantidas 3.4 | Contatos 3.4 → 3.5 |
|---|---:|---:|---:|---:|---:|
| Monza-10-dry | 187,68 / 194,07 → 190,63 / 199,47 | 10 → 10 | 0 / 0 / 0 | 0 | 0 → 0 |
| Monaco-20-wet | 207,52 / 223,66 → 213,08 / 232,44 | 20 → 20 | 0 / 0 / 0 | 0 | 0 → 0 |
| Interlagos-10-dry | 174,66 / 181,40 → 177,91 / 185,96 | 10 → 10 | 0 / 0 / 0 | 0 | 0 → 0 |
| Spa-20-wet | 284,11 / 297,85 → 291,33 / 308,90 | 20 → 14 | 0 / 0 / 0 | 0 | 0 → 0 |

### Corridas com diferença de ritmo fixa

Os pilotos nos índices 0, 4, 8, 12 e 16, quando presentes, têm teto de ritmo de 83% desde a largada. A diferença representa uma decisão permanente de condução e mantém massa, potência, pneus e comandos sujeitos à mesma dinâmica. As configurações foram declaradas antes da comparação. Os ensaios usam o mesmo grid e a mesma configuração entre os planejadores.

| Corrida | Chegada mediana / última, 3.4 → 3.5 (s) | Chegadas aos 300 s, 3.4 → 3.5 | Tentativas / mantidas / abortos 3.5 | Mantidas 3.4 | Contatos 3.4 → 3.5 |
|---|---:|---:|---:|---:|---:|
| Monza-10-dry-fixed-pace | 196,89 / 218,21 → 198,57 / 220,10 | 10 → 10 | 16 / 4 / 12 | 0 | 0 → 0 |
| Monaco-20-wet-fixed-pace | 225,49 / 246,69 → 233,28 / 250,23 | 20 → 20 | 0 / 0 / 0 | 2 | 179 → 0 |
| Interlagos-10-dry-fixed-pace | 180,42 / 202,81 → 189,94 / 206,21 | 10 → 10 | 16 / 2 / 14 | 0 | 0 → 0 |
| Spa-20-wet-fixed-pace | 302,80 / 331,86 → 305,40 / 333,68 | 9 → 9 | 56 / 6 / 50 | 8 | 0 → 0 |

Todos os 120 participantes dessas oito corridas terminaram até 360 s, com zero contatos, sobreposições, saídas e saltos de projeção na versão 3.5. O maior bloqueio foi de 1,58 s. Em Spa homogênea molhada, seis carros ainda corriam aos 300 s e o último terminou aos 308,90 s. A referência terminou aos 297,85 s. Os dados registram a regressão temporal e a evolução por piloto. Nos quatro grupos heterogêneos, a versão 3.5 manteve 12 passagens em 88 tentativas, com 76 abortos. Em Mônaco heterogênea, a referência produziu 179 eventos com impulso, dos quais um relevante, frente a zero na versão 3.5.

As oito voltas solo calibradas conservaram exatamente os tempos 3.4 e todos os critérios de limpeza. Os tempos secos/molhados foram Monza 178,857/198,822 s, Mônaco 163,210/186,350 s, Interlagos 166,710/187,531 s e Spa 236,559/265,919 s.


## Desempenho

Intel Core i5-14500, Windows x64, Node.js 24.11.1. Cada perfil usa 100 ticks de aquecimento e 720 ticks medidos, equivalentes a 12 s simulados, com três amostras por modo. Os processos de benchmark foram executados em sequência. O sistema operacional e os demais aplicativos permaneceram ativos. As amostras são preservadas para mostrar a variabilidade. CPU é o tempo acumulado do processo e parede mede a duração observada. A serialização do JSON ocorre fora da região medida.

| Carros | Origem 3.4 reexecutada, CPU ms/s | Fallback no adaptador 3.5, CPU ms/s | Racecraft 3.5, CPU ms/s | Faixa CPU 3.5 | Parede 3.5 ms/s |
|---:|---:|---:|---:|---:|---:|
| 1 | 3,83 | 3,92 | 7,75 | 5,17–7,83 | 2,16 |
| 2 | 6,42 | 6,50 | 3,92 | 3,92–6,50 | 4,24 |
| 4 | 10,42 | 9,08 | 10,50 | 9,17–14,33 | 9,09 |
| 10 | 22,17 | 20,83 | 22,17 | 22,08–24,83 | 21,01 |
| 20 | 78,08 | 83,33 | 84,67 | 82,00–88,50 | 83,16 |

A medição arquivada da Fase 3.4 era 44,33 ms/s com o perfil calibrado e 43,00 ms/s na configuração física anterior. O mesmo worktree 3.4 reexecutado agora mediu 78,08 ms/s em 20 carros. A diferença evidencia variação frente à sessão anterior. Usando a origem reexecutada, o custo da 3.5 aumentou 8,43%. Com o mesmo adaptador e o fallback antigo, a diferença atribuível à seleção do novo planejador foi de 1,60%. A formação de escala original aciona pouco o funil de oportunidade.

Com 20 carros na formação original, os custos de parede por segundo simulado foram superfícies 20,10 ms, forças 16,17 ms, detecção 30,07 ms, resolução 0,00 ms, observação 3,90 ms, tráfego 5,78 ms, planejamento 0,49 ms, controle 0,52 ms e instrumentação 0,38 ms. As medianas dos componentes são independentes. Com auditoria por callbacks, o planejamento subiu para 3,03 ms/s e a CPU total foi de 83,33 ms/s, com 2.400 decisões observadas por amostra. O custo inclui a cópia isolada dos registros.

Para exercitar as previsões, o perfil adicional usa uma reta sintética de 2 km, espaçamento de 14 m, posições iniciais válidas e três pilotos de ritmo mais rápido ao fundo quando a quantidade permite. Os parâmetros físicos são iguais entre todos os participantes.

| Carros | Fallback, CPU ms/s | 3.5, CPU ms/s | Faixa CPU 3.5 | Planejamento de parede 3.5 ms/s |
|---:|---:|---:|---:|---:|
| 1 | 3,92 | 2,58 | 2,58–6,42 | 0,01 |
| 2 | 3,92 | 3,92 | 2,58–9,17 | 0,07 |
| 4 | 6,50 | 11,67 | 9,17–18,25 | 2,32 |
| 10 | 13,00 | 52,08 | 48,25–74,25 | 34,05 |
| 20 | 27,33 | 209,67 | 209,67–214,92 | 162,35 |

No perfil que exercita previsões, o planejamento é o gargalo. Os filtros por distância e ritmo, a broad phase no mundo, a frequência de 10 Hz e o horizonte de 12 s limitam o trabalho. A avaliação completa de duas faixas por piloto ainda repete previsões de adversários compartilhados. Um cache dessas previsões exige invalidar mudanças de velocidade, direção, compromisso, aderência e limites da curva. Essa otimização continua pendente de qualificação. O processamento permanece abaixo de um segundo de CPU por segundo simulado nas formações medidas, mas a sobrecarga em tráfego com oportunidades é substancial.

A primeira versão do perfil adicional de 20 carros colocou participantes com progresso negativo numa pista aberta. A projeção concentrou esses carros no começo da pista. Os arquivos exploratórios `cost-prediction-*.json` preservam essa tentativa e ficam excluídos das tabelas. O perfil `cost-forecast-*.json` usa posições distintas, verificadas geometricamente e por teste específico. As tabelas usam três amostras sem contatos em todos os tamanhos.


## Regressões e hashes

| Verificação | Resultado |
|---|---|
| V2 | 45 testes herdados e oito novos, total 53/53 aprovados em execução conjunta |
| Calibração | Matriz completa e sensitividade iguais à 3.4. SHA-256 na serialização LF `775cb1d6418d6df75d295cc17d1158623c97f0dd98c1b5faaa457bfc162959bf` |
| Physics V1 | 16 oficiais, quatro exploratórios de 300 s e 20 solos, todos idênticos ao baseline. `v1-final-lf.json` é byte por byte igual ao arquivo histórico, SHA-256 `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` |
| Champions | Senna `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312` e Verstappen `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60` reproduzidos. As medições de custo variam |
| GT3, treino e física V1 | 51/51 entradas do runner |
| Multiplayer | 19/19 |
| ML3.5 / ML3.6 / lineage | 19/19, 11/11 e 35/35 por execução direta |
| Build | Seis artefatos byte por byte iguais ao build 3.4. JS `f4d91ee3122197c667ef68f7570b7109dd9869196f49d2a96aa0e07febc45151` |
| Replay 30/60/144 Hz | 600 ticks no cenário A com ordem invertida e diagnóstico opcional, hash `a2f1cc919fb487f3d2e0f2e8c8fbb9fd4a11fb00439d7801bbdea24835f5b0cf`. O teste também altera as cópias recebidas pelos observadores |

Os impactos do cenário original ficaram em 0,12 s, 14,59 m/s e 10434,66 N·s e 0,51 s, 10,47 m/s e 7486,30 N·s. A penetração residual foi 0,00 m. O arquivo mantém os eventos com resolução de subpassos. A margem planejada inicial de B era −37,57 m, incluindo reserva de reação. O tempo para alcançar A sem desacelerar era 0,1125 s. C já observava também o risco de A além de B, e permaneceu sob freio integral. Os dois contrafactuais anteriores ficaram sem contatos.

A captura CRLF dos benchmarks foi mantida. A normalização exclusiva de fim de linha para o formato LF arquivado reproduziu o hash V1. As comparações físicas e os replays foram feitos também sobre os dados estruturados. O build exigiu execução fora do sandbox após o Vite falhar com `spawn EPERM` na resolução local das dependências. A execução autorizada do build terminou normalmente. As suítes foram chamadas diretamente.

Comandos de reprodução na raiz do worktree.

~~~powershell
npm.cmd run test:ai:gt3:racecraft
node --test --test-isolation=none scripts/test_gt3_physics_v2.js scripts/test_gt3_physics_v2_transients.js scripts/test_gt3_physics_v2_world.js scripts/test_gt3_v2_race.js scripts/test_gt3_v2_calibration.js scripts/test_gt3_v2_racecraft.js
npm.cmd run benchmark:ai:gt3:racecraft -- --group=historical
npm.cmd run benchmark:ai:gt3:racecraft -- --group=scenarios --baseline
npm.cmd run benchmark:ai:gt3:racecraft -- --group=scenarios
npm.cmd run benchmark:ai:gt3:racecraft -- --group=races --baseline
npm.cmd run benchmark:ai:gt3:racecraft -- --group=races
npm.cmd run benchmark:ai:gt3:racecraft -- --group=varied --baseline
npm.cmd run benchmark:ai:gt3:racecraft -- --group=varied
npm.cmd run benchmark:ai:gt3:v2 -- --group=cost --calibrated --baseline
npm.cmd run benchmark:ai:gt3:v2 -- --group=cost --calibrated
npm.cmd run benchmark:ai:gt3:v2 -- --group=cost-racecraft --calibrated --baseline
npm.cmd run benchmark:ai:gt3:v2 -- --group=cost-racecraft --calibrated
~~~


## Arquivos alterados nesta fase

- `src/ai/gt3V2Racecraft.js` acrescenta oportunidade, previsão multioponente, estados, risco e eventos.
- `scripts/gt3_v2_race.js` conecta seleção do planejador, observadores, identidade, perfis fixos de piloto e frenagem roteirizada dos ensaios.
- `scripts/gt3_v2_race_fixtures.js` exporta construtores existentes de pistas e grids.
- `scripts/gt3_v2_racecraft_fixtures.js` define os casos de A a J, riscos, corridas completas e perfis heterogêneos.
- `scripts/gt3_v2_racecraft_audit.js` registra tentativas, etapas do funil, execução e margem de frenagem.
- `scripts/benchmark_gt3_v2_racecraft.js` e `scripts/benchmark_gt3_v2_race.js` executam os grupos e a comparação com o fallback.
- `scripts/test_gt3_v2_racecraft.js` e `package.json` disponibilizam os testes e comandos.
- `docs/gt3_physics_v2_phase_3_5_criteria.json` registra os critérios e este documento apresenta as evidências.

## Limitações e veredito

**PARCIAL no objetivo competitivo.** Os casos positivos executam passagens mantidas com a física V2 e as oportunidades rejeitadas têm motivo registrado. Os pelotões históricos continuam com zero passagens e mostram perda de ritmo medida. Em Spa seca, o progresso mediano aos 30 s caiu 18,38%, mesmo com aumento de 2,14% na mediana do tempo de chegada. A antecipação e a retirada de tentativas laterais sem ganho sustentado têm custo de progresso inicial que exige investigação adicional. A comprovação de viabilidade usa um horizonte finito e hipóteses conservadoras. Falta qualificar a correspondência entre previsão e execução em mais oportunidades dentro de pelotões densos, especialmente na retomada de hairpins e com intenções concorrentes.

A previsão conserva velocidade segura de linha central durante o horizonte e não busca uma trajetória ótima por dentro ou por fora da curva. Ela pode rejeitar uma solução executável que demande velocidade variável diferente ou permanência lateral por mais de 12 s. Intenções concorrentes ficam conhecidas no tick seguinte. As trajetórias desconhecidas dos rivais ainda são aproximações, e as varreduras representam movimento linear com rotação em cada intervalo de 0,2 s. Os limites físicos, a atuação a 60 Hz e o CCD do mundo continuam sendo as proteções de execução.

A calibração GT3 permanece preliminar, com as lacunas de dados reais descritas na Fase 3.4. As geometrias de circuito têm as aproximações conhecidas das fases anteriores. O trabalho está salvo localmente, sem commit.

