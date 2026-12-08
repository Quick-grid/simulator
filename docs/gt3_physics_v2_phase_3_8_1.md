# Fase 3.8.1 — Qualificação solo Elite

A política `3.8.1-elite-qualification-1` melhorou as oito voltas de referência em 7,90% a 14,23%. Em Interlagos, a volta congelada da 3.8 estabilizada passou de **137,81 s para 121,21 s no seco** e de **167,67 s para 143,82 s no molhado**. Os 93 checkpoints dos 27 cenários de pelotão reproduziram seus hashes históricos. A Physics V1 segue como padrão.

## Auditoria e método

A 3.8 já otimiza os deslocamentos laterais da volta em conjunto. Ela minimiza um substituto de curvatura baseado em segundas diferenças, interpola os pontos com uma B-spline cúbica periódica e testa escalas da mesma solução lateral. O modo `curvature` aceita a primeira escala cujo contorno passa na verificação. O modo `time` ordena por tempo estimado as seis escalas examinadas. As duas estratégias históricas escolheram a mesma geometria nos oito casos. A 3.8 avaliava o tempo em uma família de linhas definida pela mesma malha e suavização.

A qualificação usa o mesmo otimizador com três malhas de 5, 8 e 11 m e diferentes números de iterações. O perfil verifica as margens laterais e a área ocupada pelo carro no asfalto, com amostras separadas por no máximo 1,67 m e distância mínima de 0,4 m das barreiras. Também verifica o limite lateral com a aderência disponível e propaga frenagem para trás e aceleração para a frente. A estimativa de tempo aproxima cada trecho por `2 × distância / (velocidade inicial + velocidade final)`. A varredura mantém a continuidade na chegada e liga sequências de curvas ao longo da volta.

O controlador de referência utiliza o mesmo motor de corrida headless da V2 e os comandos de direção, freio e acelerador. Massa, pneus, aderência, potência, aerodinâmica, ABS e TC permanecem os da calibração V2. A utilização de aderência configurada representa a margem do controlador para calcular a linha e suas velocidades-alvo. Em Interlagos, trocar apenas a geometria pelo traçado `flowing`, com a utilização original de 0,67, já rendeu 131,27 s no seco e 159,74 s no molhado. O ajuste posterior de perfil usou o tempo simulado como objetivo.

Foram executados 156 ensaios iniciais com a semente 17, variando a malha, a margem de aderência e as antecipações de direção e frenagem. Os três melhores candidatos limpos de cada condição, além das referências e da busca ampliada em Interlagos, foram avaliados com duas voltas por configuração e dois estilos de piloto. O ranking considerou a média da segunda volta nos pares Senna/503 e Verstappen/83. Um terceiro estilo, Hamilton/109, foi reservado para verificar as oito seleções em duas voltas adicionais. Todas essas seleções ficaram limpas e foram mais rápidas que suas respectivas referências com o terceiro piloto.

O ensaio limpo exige conclusão, zero contatos, zero sobreposições, zero ticks fora da pista, zero saltos de projeção e pico de ângulo de deriva do carro abaixo de 0,30 rad. A opção `flowing` com utilização 0,84 em Interlagos seco fez 119,58 s na busca inicial, mas atingiu 0,442 rad com Verstappen e foi descartada. Alguns traçados `coarse` em Interlagos tiveram saltos de projeção mesmo com zero ticks fora da pista. A menor volta aprovada é o melhor resultado encontrado entre os candidatos e estilos avaliados. O tempo global ótimo é desconhecido.

## Trajetórias e tempos

O traçado A usa o centro suavizado. B usa a solução histórica de curvatura mínima no otimizador. C é a melhor linha qualificada da busca de tempo. D é a trajetória que o Elite percorreu com C. Os tempos de A, B e D são medidos com a semente 17 em segundos. A coluna C informa a estimativa do perfil em volta lançada. As duas últimas colunas de tempo usam a média da segunda volta dos dois pilotos da qualificação. O erro de linha é o p95 da distância transversal assinada em módulo, amostrada a 10 Hz no ensaio D.

| Pista | A | B / 3.8 estabilizada | C estimada | D | Ganho em D | Lançada 3.8 | Lançada 3.8.1 | Erro p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Monza seco | 161,13 | 148,30 | 127,65 | 135,02 | 8,95% | 142,79 | 129,44 | 1,10 m |
| Monza molhado | 194,91 | 179,12 | 152,62 | 161,35 | 9,92% | 172,08 | 154,07 | 1,04 m |
| Mônaco seco | 160,57 | 138,29 | 124,48 | 127,28 | 7,96% | 137,19 | 126,07 | 1,00 m |
| Mônaco molhado | 194,71 | 167,88 | 151,82 | 154,45 | 8,00% | 166,44 | 152,84 | 0,87 m |
| Interlagos seco | 152,58 | 137,81 | 114,58 | 121,21 | 12,05% | 133,77 | 116,93 | 1,27 m |
| Interlagos molhado | 185,44 | 167,67 | 136,31 | 143,82 | 14,23% | 162,61 | 138,33 | 1,17 m |
| Spa seco | 213,40 | 197,53 | 175,34 | 181,93 | 7,90% | 194,15 | 178,48 | 1,10 m |
| Spa molhado | 259,67 | 240,19 | 213,92 | 219,18 | 8,75% | 235,93 | 214,82 | 0,68 m |

Em Mônaco e Spa, a linha vencedora tem custo integrado de curvatura maior do que B. A distância percorrida, a velocidade em cada trecho e as transições de comando também influenciam o tempo. Os pontos planejados e os pontos reais com posição, velocidade, comandos, deriva e erro transversal estão nos rastros do benchmark. No laboratório, **Mostrar racing line da IA 3.8** exibe a linha planejada e a trajetória do carro.

### Interlagos

Velocidades em km/h na amostra mais próxima dos pontos de referência dos ensaios de dirigibilidade. Os pontos de ápice de 320, 546 e 1988 m são fixos. A tangência geométrica exata pode mudar com a linha.

| Trecho | Ápice seco 3.8 → 3.8.1 | Saída seca | Ápice molhado | Saída molhada |
| --- | ---: | ---: | ---: | ---: |
| C1 | 63,29 → 70,38 | 73,17 → 85,96 | 52,18 → 59,11 | 61,31 → 71,63 |
| C3 | 115,84 → 126,98 | 159,55 → 174,55 | 94,41 → 106,13 | 129,58 → 147,10 |
| C6 | 83,25 → 104,04 | 86,62 → 107,66 | 68,60 → 86,94 | 71,15 → 89,88 |

Na C1 seca, o deslocamento real no ponto de ápice passou de −0,64 m para −3,25 m em relação ao centro, aproximando o carro da parte interna. A C1 e a C3 ainda ficaram abaixo das referências de 90 e 160 km/h no ponto de ápice em volta completa. A C3 seca superou 160 km/h na **saída**. O tempo de pedal a pelo menos 99%, medido pelas amostras a 10 Hz da volta inteira, passou de 10,88% para 25,39% no seco e de 5,43% para 12,09% no molhado.

## Pelotão e verificações

| Grid | Uniforme reproduzido | Variado reproduzido |
| --- | ---: | ---: |
| Monza seco, 10 carros | 177,64 s | 178,74 s |
| Mônaco molhado, 20 carros | 191,10 s | 217,77 s |
| Interlagos seco, 10 carros | 165,66 s | 177,67 s |
| Spa molhado, 20 carros | 268,89 s | 285,38 s |

- Os grids variados mantiveram as 14 ultrapassagens. Houve zero contatos, saídas, saltos de projeção e sobreposições nos 26 cenários limpos. O estresse intencional manteve dois contatos. Foram reproduzidos 93 hashes de checkpoints.
- Passaram os 109 testes V2 e de instrumentação herdados e os dois novos testes de qualificação. Estes cobrem a igualdade de hashes de pelotão e controle externo, a volta solo limpa e a independência da coleta de dados. Também passaram 51 testes GT3 e de controles, 19 verificações multiplayer, 35 de ML2.2 e lineage, 19 de ML3.5 e 11 de ML3.6.
- Os 40 benchmarks V1 reproduziram o SHA-256 `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` após normalização de fim de linha. Os replays de Senna e Verstappen reproduziram seus hashes. Os seis arquivos do build de produção ficaram idênticos byte a byte à 3.8 estabilizada.
- No Chrome automatizado passaram 16 verificações funcionais e seis de determinismo. O Elite solo repetiu 121,21 s com o mesmo hash. Um teste com teclado automatizado e adversário confirmou o controle `3.7.1-keyboard-precision-1` e a política `3.8-competitive-2`. A condução humana manual segue pendente.
- O gate RAF histórico continua **não atendido**. O p95 foi de 16,8 ms em três janelas válidas com 10 carros em Interlagos seco e três com 20 carros em Mônaco molhado. Uma tentativa inicial com 20 carros pausou antes de produzir amostras válidas. A repetição completou a amostragem.

## Arquivos e reprodução

- `src/ai/gt3V2RacingLine.js` adiciona as formas experimentais opcionais ao otimizador.
- `src/ai/gt3V2EliteQualification.js` fixa a seleção por circuito e condição.
- `src/lab/v2Race.js` seleciona a política apenas para um Elite sozinho, na calibração e geometria qualificadas, sem controle externo. A política estabilizada permanece disponível como fallback.
- `src/lab/browserV2.js` habilita a seleção no laboratório quando o grid tem um único bot Elite e nenhum jogador. O RacePlanner e a configuração de corrida normal permanecem com suas implementações anteriores.
- `scripts/benchmark_gt3_v2_elite.js` reproduz as linhas, simula voltas e ordena candidatos limpos. `scripts/test_gt3_v2_elite_qualification.js` testa a integração e a repetição.

Exemplo em PowerShell para investigar o limite em Interlagos seco a partir da pasta `simulator`.

```powershell
node scripts/benchmark_gt3_v2_elite.js .harness/logs/elite-nova-busca.json '{"names":["Interlagos"],"conditions":[false],"qualify":true,"trials":[{"label":"baseline"},{"label":"flow81","shape":"flowing","utilization":0.81},{"label":"flow84","shape":"flowing","utilization":0.84}]}'
```

Snapshot verificado de 345 arquivos em `../Quick-grid-validation/gt3-phase-3-8-1/baseline-source.zip`, SHA-256 `ae07a410f62c2fc4238bbffa01defc46e4bf90e3a737ab7e4bcd1286f73b1cfd`. As referências da 3.8 estabilizada foram conferidas antes de editar. As novas evidências, incluindo varreduras, trajetórias A a D, medições e logs, ficam em `.harness/logs/phase-3-8-1/`. O manifesto de entrega registra os hashes. O checkout ativo é `simulator/` na branch local `codex/gt3-physics-v2-phase-3-8-1`.

## Veredito

**Qualificação solo experimental validada nas condições ensaiadas.** As melhorias de linha e pedal podem ser observadas no laboratório. A referência depende da geometria simplificada de cada circuito, da calibração atual e do conjunto finito de candidatos avaliados. Ainda há diferença entre o perfil idealizado e a trajetória executada, e os pontos de ápice de Interlagos permanecem abaixo das referências fornecidas. A substituição da V1 continua pendente de decisão e evidências adicionais, incluindo a avaliação humana e o gate histórico de apresentação.
