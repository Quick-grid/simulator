# Quick-grid — Fase 3.3 · pilotos autônomos na Physics V2

**Veredito · APROVADO para corridas autônomas headless nos cenários avaliados.** O piloto completou oito voltas solo, ultrapassou em reta e em curva e classificou todos os participantes nos quatro pelotões. O ritmo de disputa em pelotões grandes ainda precisa de validação.

## Baseline e isolamento

O worktree `Quick-grid-phase-3-3`, na branch local `codex/gt3-physics-v2-phase-3-3`, parte de `f55fe10` e inclui a sobreposição local da Fase 3.2. O snapshot preservou 57 arquivos e identificou 83 artefatos anteriores por SHA-256. O manifesto tem SHA-256 `9fcf8c735d5b3c5dd2d06d362ff14e96cf95092f29d4704e1379f52d97a0fb97`. A referência `main` está em `cdf21e8`. As fontes de física, IA V1, backend, multiplayer, linhagem e captura humana V3 foram preservadas. A configuração padrão do jogo segue na V1.

Antes das alterações, os 31 testes V2 passaram. O benchmark do mundo reproduziu o SHA-256 arquivado `737c32c92ac44fcbd514eff8b030dc9d26c150e26d8f0a10cee1a8d77cba0750`. Os 16 cenários V1 oficiais, quatro exploratórios de 300 s e 20 solos reproduziram o SHA-256 `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3`.

## Interface entre o piloto e a física

O `BotBrain` e o controlador de `gt3Driver.js` da V1 geram comandos para `Car.update`. O `RacePlanner` V1 recebe várias velocidades já convertidas por `racePosition`, mas o seguidor lateral ainda usa grandezas por tick. A memória de `PilotRun` associa observações e resultados à versão de física e linhagem da V1. A V2 usa seu próprio adaptador de leitura, controlador, planejador e classificação. A previsão, a decisão e os comandos ficam fora do integrador.

| Grandeza | V1 | Mundo V2 |
|---|---|---|
| Posição | x/y no plano do jogo e progresso em metros | x/y em m, projeção em coordenadas de pista `s,d`, com d positivo à esquerda |
| Velocidade | `vx,vy` do carro em m/tick. Para SI, multiplicar por 60 | m/s no mundo, no chassi e em relação à linha central |
| Ângulo e guinada | Ângulo em rad, `yawRate` em rad/tick. Para SI, multiplicar a taxa por 60 | rad e rad/s, positivos no sentido matemático de x para y |
| Acelerações | As integrações por tick usam mudanças de m/tick. A conversão de m/tick² seria por 60² | m/s² longitudinal e lateral |
| Pneus | Aderência agregada, superfície no centro e deriva estimada | Slip ratio adimensional, ângulo efetivo de cada pneu em rad, forças, carga, materiais por roda e utilização estimada |
| Comandos | Direção, acelerador e freio normalizados, com assistência e câmbio da V1 | Direção em [−1, 1], pedais em [0, 1]. O câmbio V2 é automático e o piloto recebe a marcha observada. ABS e TC são internos à física |
| Contorno | Raios na colisão por discos | Caixa orientada 4,80 × 1,95 m, usada na previsão e nos contatos físicos |
| Frequência | Controle e integração de referência em passos de 60 Hz | Leitura comum e controle a 60 Hz, tática a 10 Hz com revisão antecipada quando entra em recuperação, 8 subpassos físicos por tick |

O adaptador copia valores escalares e vetores de pneus. A rotação para o chassi usa `u = cos ψ vx + sin ψ vy` e `v = −sin ψ vx + cos ψ vy`. A leitura de marcha, aceleração, slip, ABS e TC vem da física e de sua saída anterior. A utilização normaliza as forças registradas pela carga e pela aderência da posição atual da roda. Perto de uma transição de material, essa estimativa pode diferir da usada no subpasso anterior. Todos os pilotos observam o mesmo estado de início de tick. O mundo recebe exclusivamente direção, acelerador e freio. Testes verificam unidades, reflexão de sinais, ausência de referências mutáveis do carro na observação e equivalência entre frequências de renderização.

## Controle e planejamento

- **Longitudinal.** A curvatura é estimada pela variação angular em uma janela de até 14 m. O teto local combina `sqrt(aL / |κ|)`, limite de 48 m/s e percurso reverso de frenagem `sqrt(vPróximo² + 2 aB Δs)`. O percurso reverso cobre a costura do circuito. O orçamento no asfalto considera o coeficiente dos pneus V2. A desaceleração planejada é aproximadamente 6,63 m/s² no seco e 4,51 m/s² no molhado, abaixo da desaceleração demonstrada no laboratório. O controlador reserva antecipação para resposta dos pedais. A menor aderência das quatro rodas reduz os orçamentos de curva e frenagem. A inclinação fica fora do cálculo porque o modelo V2 é plano.
- **Tráfego e recuperação.** O controlador separa velocidade desejada da pista, do tráfego e da recuperação. O acompanhamento usa distância entre contornos e velocidade do líder, com 1,7 m de margem, 0,58 s de reação e estimativa de frenagem relativa. A proteção longitudinal é atualizada a 60 Hz. Deriva, saturação e velocidade lateral em direção à borda reduzem o ritmo. O limite diante de barreira usa projeções do contorno, distância disponível e margem de parada.
- **Lateral.** Pure Pursuit com prévia de 4 a 17 m, referência pela direção da velocidade e correções de deriva e erro de guinada. A recuperação reduz velocidade para reconstruir aderência. O limite de deslocamento lateral no alvo cresce com o tempo de prévia e com o orçamento lateral. O motor determina o ângulo aplicado, as forças e a guinada. O ensaio paralelo com a implementação experimental de Stanley teve 129 ticks fora na curva fechada. O desvio máximo em curva de raio constante foi de 6,15 m com Stanley e 0,17 m com Pure Pursuit. A seleção favoreceu Pure Pursuit nos ensaios desta fase.
- **Tática.** O planejador considera seguir, preparar, ultrapassar, defender mantendo a faixa, abortar, recuperar ou seguir em cooldown. A proposta usa uma transição cúbica de faixa e 12 instantes em 3 s. A viabilidade testa largura, projeções dos contornos orientados, combinação de curvatura e transição lateral, espaço-tempo e barreiras por SAT. A aceleração estimada da proposta é limitada antes da previsão. Os rivais usam velocidade longitudinal observada e deslocamento lateral extrapolado com limite. A defesa mantém a faixa sem zigue-zague. A ultrapassagem tem compromisso de até 7 s, revalidação e carência de 85 ticks após aborto. Completar exige que o rival fique mais de 7,6 m atrás em progresso longitudinal. Em tráfego denso, três rivais dentro de 46 m desabilitam novas propostas oportunistas.

O TUM documenta a separação entre seguimento, velocidade e controle dinâmico. O Predictive Spliner avalia ultrapassagens no espaço e no tempo. O M-Predictive Spliner estende a previsão para múltiplos oponentes. A implementação do Quick-grid usa essas ideias com previsão cinemática e limites do próprio veículo. Os dois pacotes ForzaETH têm `TODO` no campo de licença de seus manifests, embora o repositório principal tenha licença MIT. O repositório do módulo TUM consultado não publica arquivo de licença na raiz. A implementação usa código próprio. [TUM Vehicle Dynamics Control](https://github.com/TUMFTM/mod_vehicle_dynamics_control) · [Predictive Spliner](https://arxiv.org/abs/2410.04868) · [M-Predictive Spliner](https://github.com/ForzaETH/multiopponent-pspliner) · [Manifest Predictive Spliner](https://github.com/ForzaETH/predictive-spliner/blob/main/package.xml) · [Manifest M-Predictive Spliner](https://github.com/ForzaETH/multiopponent-pspliner/blob/main/package.xml) · [Licença Race Stack](https://github.com/ForzaETH/race_stack/blob/ros-noetic/LICENSE)

## Classificação e pós-chegada

O laboratório acumula progresso assinado, valida saltos de projeção e registra três setores. A chegada é interpolada dentro do tick e congela posição oficial, instante e distância classificada na linha. A posição física e o odômetro continuam evoluindo. O piloto em cooldown segue pelo lado direito quando há espaço e usa 84% da velocidade segura depois de estabilizar nesse corredor. Se houver tráfego, espera antes de mudar de faixa e continua aplicando a proteção longitudinal. Contatos e contornos continuam ativos. Na pista sintética de finalização, ambos completaram a volta em 17,05 e 18,28 s e continuaram em movimento sem interferir na classificação.

## Ensaios e corridas

Os critérios classificados como corrida limpa foram definidos no conjunto de cenários antes da execução. Eles exigem zero contatos, sobreposições, ticks com roda além da zebra e saltos de projeção. O limiar de bloqueio prolongado é 180 ticks consecutivos abaixo de 1,5 m/s enquanto o teto de percurso supera 8 m/s e há restrição de tráfego, manobra ou barreira. Os JSON incluem progresso e distância por carro, setores, voltas, velocidade real e desejada, estado tático, motivos de limitação, máxima intensidade e impulso, sobreposições e penetração. Com diagnóstico, alvos e observações são amostrados a cada 12 ticks e os eventos de contato mantêm a resolução em subpassos.

### Piloto solo

Reta, frenagem, raio constante, curva fechada, inversão de direção, recuperação de deriva molhada e barreira sintética foram exercitados antes dos testes de pelotão. Em Pure Pursuit, o desvio máximo foi 0,17 m no raio constante, 0,52 m no hairpin, 0,32 m na mudança de direção e 1,05 m com deriva induzida. Diante da barreira transversal, o carro parou sem impacto a cerca de 5 m do plano da barreira, medidos no centro do carro. Esse caso registrou 7,73 s classificados como bloqueio. A causa foi uma barreira que fechava toda a pista. O carro permaneceu atrás dela, como esperado.

| Circuito | Piso | Volta | Desvio lateral máximo | Erro angular máximo | Vel. real / alvo média | Ticks saturados / ABS / TC |
|---|---|---:|---:|---:|---:|---:|
| Monza | Seco | 179,31 s | 0,619 m | 0,207 rad | 32,31 / 35,90 m/s | 798 / 0 / 874 |
| Monza | Molhado | 199,00 s | 0,506 m | 0,194 rad | 29,12 / 33,37 m/s | 2.582 / 0 / 3.122 |
| Mônaco | Seco | 163,53 s | 0,869 m | 0,314 rad | 20,39 / 23,17 m/s | 1.297 / 0 / 1.540 |
| Mônaco | Molhado | 186,53 s | 0,725 m | 0,297 rad | 17,89 / 20,66 m/s | 2.201 / 0 / 3.111 |
| Interlagos | Seco | 167,12 s | 0,531 m | 0,209 rad | 25,80 / 28,90 m/s | 1.182 / 0 / 1.182 |
| Interlagos | Molhado | 187,75 s | 0,527 m | 0,191 rad | 22,97 / 26,30 m/s | 2.500 / 0 / 2.965 |
| Spa | Seco | 237,18 s | 0,479 m | 0,160 rad | 29,55 / 33,13 m/s | 1.179 / 0 / 1.192 |
| Spa | Molhado | 266,14 s | 0,391 m | 0,142 rad | 26,34 / 30,44 m/s | 3.901 / 0 / 4.528 |

As oito voltas atenderam ao critério de corrida limpa, sem bloqueios. Saturação conta ticks com pelo menos um pneu acima de 97% da utilização aproximada, incluindo tração em aceleração. Os tempos são do laboratório experimental V2. As voltas em circuitos existentes usam as faixas aproximadas da Fase 3.2. O ensaio de barreira é sintético.

### Disputas e pelotões

Em pista estreita, o perseguidor acompanhou e desacelerou ao se aproximar do líder no seco e no molhado. Na reta, a ultrapassagem foi concluída em 6,20 s após transição lateral. Na curva de 62 m de raio, o corredor inicialmente adjacente permitiu concluir o passe em 3,40 s, em `s = 190,36 m`, ainda na curva. Os carros usaram o mesmo controlador, configuração e física, com posições e velocidades de entrada diferentes. Os testes lado a lado, frenagem com três carros, hairpin e formação de três faixas também atenderam ao critério de corrida limpa.

| Grid | Seed | Distância mínima / mediana aos 30 s | Chegadas até 300 s | Primeira / última chegada | Contatos / sobreposições / saídas | Maior bloqueio | Passes concluídos / abortos |
|---|---:|---:|---:|---:|---:|---:|---:|
| Interlagos seco, 10 | 17 | 523 / 566 m | 10/10 | 167,42 / 181,60 s | 0 / 0 / 0 | 0,68 s | 0 / 59 |
| Monza molhado, 10 | 83 | 671 / 674 m | 10/10 | 198,72 / 216,90 s | 0 / 0 / 0 | 0,68 s | 0 / 64 |
| Mônaco molhado, 20 | 503 | 228 / 331 m | 20/20 | 185,88 / 225,03 s | 0 / 0 / 0 | 1,68 s | 0 / 169 |
| Spa seco, 20 | 17 | 363 / 464 m | 20/20 | 236,68 / 267,02 s | 0 / 0 / 0 | 1,65 s | 0 / 199 |

O benchmark conserva checkpoints de 30, 60, 120, 180 e 300 s. As distâncias aos 30 s são progresso líquido desde a posição de largada de cada carro. O maior bloqueio dos grids ocorreu em Mônaco e durou 101 ticks. A fila voltou a progredir antes do limiar de 180 ticks. Os abortos mostram que a previsão e as margens aceitam uma preparação com frequência maior do que conseguem sustentar. A maior limitação ficou na disputa em pelotão. Todos os grids terminaram em movimento, com zero passes concluídos pelo planejador.

Em compressão tardia no molhado, o primeiro perseguidor começou a 16 m/s com 1,8 m livres até o carro parado. Mesmo sob frenagem precoce, esse espaço fica abaixo da distância física de parada. A–B colidiram em 0,118 s a 14,59 m/s e 10.433 N·s. B–C colidiram em 0,508 s a 10,48 m/s e 7.495 N·s. Os dois eventos foram da Physics V2, com zero penetração residual e sem superposição mensurável. O resultado se refere à condição de entrada do ensaio de estresse. Ele valida a contabilização de impactos enquanto os pilotos seguem sob controle.

## Identidade, replays e regressões

O contexto inclui `3.2.0-gt3-experimental`, controlador `gt3-v2-control-1`, planejador `gt3-v2-race-planner-1`, geometria, materiais, veículo, condição, frequência e hashes de fontes. O fingerprint de física permaneceu `51af6198ec62656d05d00c48dd38452810796970543879441a8cdc2db20e41c5`. O contexto de Monza seca desta fase tem SHA-256 `f3ec8b84b65ed7a73ab484681f3bccd1faf81da147289956652979a052b8fe99`. O contexto está pronto para identificar experimentos futuros. O treinador mantém `supportsTraining: false` para a V2 e os testes rejeitam políticas V1 nesse ambiente. Os champions de revisão 0 permanecem no armazenamento anterior.

| Verificação | Resultado |
|---|---|
| V1 | 40 cenários reproduzidos antes e depois. SHA-256 `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` |
| Senna e Verstappen | Replays idênticos aos registros `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312` e `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60` |
| GT3, treino e física V1 | 51/51 entradas do runner |
| Multiplayer, ML3.5, ML3.6 e lineage | 19/19, 19/19, 11/11 e 35/35 |
| Build Vite | HTML, CSS e JS idênticos ao build da Fase 3.2 |
| V2 | 31 testes históricos e 11 novos, todos aprovados. Benchmark físico do mundo idêntico à Fase 3.2 |
| Replay V2 | A 30, 60 e 144 Hz, o passe em curva gerou 300 ticks com hash `1a629e0a483371f2698027b9a9668b9205d20fc28b9e8e9675ab207d0558e543`. A ordem invertida do grid e o diagnóstico não alteraram o resultado |
| Repetição do benchmark | `traffic.json` e `traffic-repeat.json` byte por byte idênticos, com SHA-256 `8ce6cdb08dbd3345225b924942cc0a60e7dca57c76490afd88d81ff9011abcdd` |

As suítes foram executadas diretamente sem acionar migrações. Os 57 arquivos de origem e os 83 artefatos arquivados conferiram após os testes.

## Desempenho

Medição local no Intel Core i5-14500, Windows x64 e Node.js 24.11.1, com o mesmo passo, 100 ticks de aquecimento e 720 ticks medidos por amostra, equivalentes a 12 s simulados. A tabela traz medianas de três amostras em Monza. As duas opções mantêm agregados por carro. A coleta ativa habilita os callbacks de eventos físicos. As formações de escala ficaram sem contatos e não acionaram resolução durante a medição.

| Carros | Parede ms/s simulado sem / com coleta | CPU ms/s simulado sem / com | Parede µs/tick sem / com | Parede µs/subpasso sem / com |
|---:|---:|---:|---:|---:|
| 1 | 2,21 / 2,06 | 7,75 / 2,50 | 36,81 / 34,29 | 4,60 / 4,29 |
| 2 | 4,71 / 4,37 | 6,50 / 3,92 | 78,53 / 72,82 | 9,82 / 9,10 |
| 4 | 11,23 / 10,00 | 13,00 / 11,67 | 187,22 / 166,63 | 23,40 / 20,83 |
| 10 | 24,59 / 34,85 | 27,33 / 33,92 | 409,80 / 580,81 | 51,23 / 72,60 |
| 20 | 61,04 / 51,21 | 63,75 / 52,08 | 1.017,30 / 853,54 | 127,16 / 106,69 |

Custos em ms de parede por segundo simulado, com coleta ativa. Os componentes são medianas independentes.

| Carros | Superfícies | Forças | Detecção | Observação | Tráfego | Planejamento | Controle | Instrumentação de corrida |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 0,64 | 0,93 | 0,00 | 0,14 | 0,01 | 0,01 | 0,03 | 0,02 |
| 2 | 1,33 | 1,02 | 1,14 | 0,26 | 0,03 | 0,02 | 0,03 | 0,04 |
| 4 | 2,72 | 2,13 | 3,67 | 0,52 | 0,08 | 0,04 | 0,07 | 0,04 |
| 10 | 9,05 | 6,97 | 13,86 | 1,83 | 0,54 | 0,14 | 0,21 | 0,15 |
| 20 | 13,18 | 9,58 | 21,17 | 2,35 | 1,46 | 0,17 | 0,38 | 0,21 |

A Fase 3.2 mediu 52,79 / 77,75 ms/s com 20 carros. Nesta fase, a medição sem coleta cresceu 8,25 ms/s. Com coleta, a diferença de carga impede atribuir a redução aos controladores. A Fase 3.2 gerou 103.680 eventos na formação medida. A Fase 3.3 mudou a trajetória dos carros pela aplicação de comandos autônomos e não gerou eventos nessa formação. As diferenças entre amostras com coleta e sem contatos também mostram variação de execução. Com 20 carros, observação, tráfego, planejamento e controle totalizaram cerca de 4,36 ms/s pelas medianas com coleta. A detecção segue a maior parcela medida. A busca de rivais percorre o grid uma vez por piloto e tick, filtrando a janela longitudinal. A previsão tática de candidatos roda a 10 Hz em condições normais.

O perfil complementar executou 12 vezes o primeiro segundo da compressão tardia, com inicialização fora da medição. Com 24 contatos, a coleta e a resolução física consumiram 0,041 e 0,027 ms/s de parede, respectivamente. A instrumentação da corrida, incluindo diagnóstico detalhado, consumiu 0,081 ms/s nesse perfil. Os resultados brutos estão em `cost.json` e `cost-contact.json`.

## Limitações

O modelo de adversário extrapola velocidade e deslocamento lateral. A verificação de espaço-tempo usa amostras e margens geométricas. As simulações físicas continuam sendo a referência para colisões entre amostras. As duas ultrapassagens demonstram casos com diferença real de ritmo e espaço, incluindo um corredor já adjacente no ensaio curvo. Em grids densos, a estratégia protege a fila e aborta com frequência. As corridas testadas usaram uma volta, um GT3 genérico e as geometrias aproximadas da Fase 3.2. O cooldown emprega uma faixa da própria pista enquanto boxes permanecem fora do laboratório. Esses resultados sustentam a integração headless e deixam pendente a qualificação do ritmo competitivo em pelotão.

## Arquivos e comandos

| Arquivos | Responsabilidade |
|---|---|
| `src/ai/gt3V2Driver.js` e `src/ai/gt3V2RacePlanner.js` | Observação SI, controle de trajetória e ritmo, previsão e decisão tática |
| `scripts/gt3_v2_race.js` e `scripts/gt3_v2_race_fixtures.js` | Corrida, classificação, instrumentação, contexto e cenários |
| `scripts/benchmark_gt3_v2_race.js` e `scripts/test_gt3_v2_race.js` | Execução headless, benchmark e testes novos |
| `package.json` e `docs/gt3_physics_v2_phase_3_3.md` | Entradas locais e relatório |

```powershell
npm.cmd run test:ai:gt3:v2
node --test --test-isolation=none scripts/test_gt3_physics_v2.js scripts/test_gt3_physics_v2_transients.js scripts/test_gt3_physics_v2_world.js scripts/test_gt3_v2_race.js
node scripts/benchmark_gt3_v2_race.js --group=axis
node scripts/benchmark_gt3_v2_race.js --group=axis --method=stanley
node scripts/benchmark_gt3_v2_race.js --group=solo
node scripts/benchmark_gt3_v2_race.js --group=traffic
node scripts/benchmark_gt3_v2_race.js --scenario=pass-wide-bend --diagnostics
node scripts/benchmark_gt3_v2_race.js --group=finish
node scripts/benchmark_gt3_v2_race.js --group=cost
node scripts/benchmark_gt3_v2_race.js --group=cost-contact
```

Os JSON, logs e snapshot estão em `../Quick-grid-validation/gt3-phase-3-3`.
