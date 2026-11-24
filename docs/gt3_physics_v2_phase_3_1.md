# Quick-grid — Fase 3.1 · dinâmica transiente da Physics V2

**Veredito · APROVADO como laboratório headless.** A segunda inversão do slalom agressivo continua fora do envelope representado no molhado. O registro por subpasso explica a resposta de guinada e a suíte distingue manobras nominais de ensaios de saturação. A V2 permanece experimental e a V1 segue como padrão.

## Preservação e reprodução da Fase 3.0

A implementação está em `Quick-grid-phase-3-1`, branch local `codex/gt3-physics-v2-phase-3-1`, a partir de `f55fe10`. Antes de alterar a física, foram copiados e verificados 45 arquivos locais rastreados ou novos da Fase 3.0. O manifesto inclui os hashes de 186 artefatos da Fase 3.0 preservados no local de origem. O SHA-256 do manifesto é `e6565f5e96afb4db9cec2d1c1a4f7d11ef99c8f4cf1e7e61cd1baff6e873ef08`. Os arquivos da origem, o snapshot e os artefatos conferiram novamente ao final. `main` permanece em `cdf21e8`.

Os 11 testes V2 passaram no snapshot sobreposto antes da implementação. A suíte histórica repetiu todas as séries e hashes físicos da Fase 3.0. As voltas seca e molhada reproduziram os JSON arquivados byte por byte. Os 50 pontos da série original do slalom molhado de maior amplitude e seus quatro tempos de resposta conferiram após a adição do observador.

## Causa da perda de resposta no slalom molhado

O ensaio histórico começa a 23 m/s, com acelerador em 8% e direção normalizada alternando entre ±0,25 em 0,5, 1,5, 2,5 e 3,5 s. Cada entrada pede ±0,115 rad. O carro inicia a segunda inversão já com deriva de −0,254 rad. A estimativa cinemática sem slip para 0,115 rad a 23 m/s é cerca de 22,2 m/s², enquanto os pneus do protótipo entregaram até cerca de 9,7 m/s² no molhado nesse ensaio. O ângulo pedido é executável pela direção. A trajetória que ele sugere a essa velocidade exigiria força lateral acima do envelope.

| Fase 3.0 molhada | Esterço pedido / aplicado | Deriva do chassi | Slip dianteiro esquerdo / direito | Momentos dianteiro / traseiro | Guinada |
|---|---:|---:|---:|---:|---:|
| 1,50 s | −0,115 / +0,110 rad | −0,254 rad | +0,316 / +0,303 rad | +8.493 / −8.445 N·m | +0,788 rad/s |
| 1,80 s | −0,115 / −0,104 rad | −0,357 rad | +0,207 / +0,187 rad | +8.527 / −8.542 N·m | +0,799 rad/s |
| 2,25 s | −0,115 / −0,115 rad | −0,509 rad | +0,352 / +0,318 rad | +8.603 / −8.417 N·m | +0,834 rad/s |

A resposta de 100 ms da direção explica o início da transição. A 1,80 s, o eixo dianteiro já esterça para o outro lado, mas a velocidade lateral do chassi é −6,84 m/s contra 18,36 m/s para frente. O fluxo no contato mantém os quatro ângulos de slip positivos. As quatro rodas têm 97,3% a 99,3% de utilização e os momentos quase se anulam. O momento líquido de −14,69 N·m produz aceleração angular de apenas −0,00948 rad/s² naquele subpasso. Nenhum subpasso da segunda janela atingiu guinada negativa abaixo de −0,04 rad/s com 4, 8 ou 16 subpassos por tick. ABS e TC estavam inativos nos pontos da tabela.

A captura separa atraso do atuador, deriva do chassi e saturação. A demora observada depois que a direção muda de sinal vem da direção e magnitude das forças no contato. O caso é de deriva elevada com saturação nos dois eixos. A tendência de subesterço em regime permanente foi medida separadamente na curva de raio constante.

O observador registra direção solicitada e aplicada, velocidades do chassi e do contato de cada roda, deriva, slips, forças, carga, coeficientes efetivos, utilização, momentos, guinada e assistências. As forças foram rotacionadas novamente e seus braços reconstruídos a partir da geometria, com erro máximo de `3,64e−12 N·m` no momento. O erro máximo de `Δr − (Mz/Iz) Δt` foi `5,58e−17 rad/s` no slalom molhado original. A reflexão esquerda/direita inverteu sinais e trocou as cargas de lado conforme a geometria. O estado físico também conferiu com o observador ligado e desligado.

## Modelo transiente e hipóteses

O motor continua com três graus de liberdade no plano e quatro rotações de roda. Na Fase 3.0 a curva lateral recebia instantaneamente o slip geométrico. A Fase 3.1 mantém em cada roda um estado lateral adimensional `q` que converge com a distância percorrida. A referência é o desenvolvimento de força lateral por relaxação em modelos transientes de pneus. [Pacejka e Besselink](https://www.tandfonline.com/doi/abs/10.1080/00423119708969658) · [Discussão da escala de relaxação em tese da Universidade de Bath](https://purehost.bath.ac.uk/ws/portalfiles/portal/187920492/Active_Control_of_Narrow_Tilting_Vehicle_Dynamics.pdf)

| Equação | Hipótese e unidade |
|---|---|
| `U = max(abs(u), 2 m/s)`, `qGeom = −v/U` | `u,v` são velocidades no referencial da roda. O piso numérico de velocidade já existia para regularizar o slip perto de zero |
| `qNovo = q + (qGeom − q) × (1 − exp(−U Δt/σ))` | Integração exata de primeira ordem durante um subpasso com entrada constante. `σ = 0,335 m` é a estimativa inicial de comprimento de relaxação |
| `αEfetivo = atan(qNovo)` | Ângulo em radianos usado na curva lateral. O slip geométrico fica disponível para diagnóstico |
| `λ = hypot(Fx/FxMax, Fy/FyMax)` | A elipse reescala os esforços combinados por `max(1, λ)`. Os limites dependem da carga normal e da superfície. O slip longitudinal continua instantâneo para manter a resposta do trem de força e do ABS avaliada na Fase 3.0 |
| `ΣFz = m g + downforce`, `ΔFz,long = m ax h / L` | Carga quase estática com resposta efetiva de 75 ms. A transferência lateral usa a bitola e o momento `m ay h`, com 55% na dianteira. Carga por roda limitada a valores não negativos |
| `Mz = Σ(x Fy − y Fx)`, `Δr = (Mz/Iz) Δt` | Componentes de força no referencial do chassi. `x,y` em m, força em N, momento em N·m, `Iz` em kg·m² e `r` em rad/s. O referencial de chassi usa x à frente, y à esquerda e guinada positiva à esquerda |

O limite de impulso por contato da Fase 3.0 continua aplicado à velocidade relativa instantânea. Assim, o estado residual de relaxação decai perto de zero sem gerar movimento em repouso. A 23 m/s a escala de tempo da relaxação é aproximadamente 15 ms. O limite numérico e o passo fixo mantêm a resposta contínua na passagem pelo slip zero. A direção usa o mesmo ângulo nas duas rodas dianteiras e calcula a velocidade local de cada roda a partir da bitola, da posição longitudinal e da guinada. O modelo ainda aproxima a geometria de Ackermann e a suspensão pela direção paralela e pela transferência quase estática.

### Revisão da configuração GT3 genérica

| Categoria | Valores e estado |
|---|---|
| Referências verificáveis | Porsche 911 GT3 R 992 com massa-base publicada de cerca de 1.250 kg conforme BoP, 2.507 mm de entre-eixos e até 416 kW. BMW M4 GT3 EVO com 2.917 mm de entre-eixos. Esses valores servem de referência de escala. [Porsche Motorsport](https://newsroom.porsche.com/en_US/2022/motorsport/porsche-911-gt3-r-generation-992-customer-racing-car-premiere-29222.html) · [BMW M Motorsport](https://www.bmw-m.com/en/fastlane/motorsport/race-cars/bmw-m4-gt3-evo.html) |
| Geometria e inércia estimadas | 1.300 kg, 2,75 m entre eixos, bitolas 1,67/1,65 m, CG a 0,33 m de altura, 47,6% da carga estática no eixo dianteiro e inércia de guinada 1.550 kg·m² |
| Motor e freios estimados | Pico de torque 585 N·m a 5.500 rpm, pico de potência de cerca de 395 kW, relações 3,10/2,35/1,83/1,47/1,23/1,03 e diferencial 3,70. Freios 8.600 N·m e 61% dianteiros |
| Pneus, aero e assistências estimados | Coeficientes 1,38 longitudinal e 1,42 lateral no asfalto seco, fator molhado 0,68, expoente de carga 0,89, CdA 0,94 m², ClA 1,60 m². ABS solta acima de 0,13 de slip de frenagem e volta a aplicar abaixo de 0,08. TC começa a reduzir torque acima de 0,095 nas rodas motrizes |
| Ajuste experimental desta fase | Relaxação lateral de 0,335 m, da ordem do raio da roda estimado. Escolha de engenharia testada em convergência, resposta em frequência e regressão. Os coeficientes de aderência, aerodinâmica, potência e frenagem da Fase 3.0 foram preservados |
| Dados de calibração ainda indisponíveis | Curvas de pneu GT3 medido seco e molhado, relaxação em função de carga e slip, mapas de aero por altura e rake, medições de inércia, cinemática e rigidez por eixo, calibração de ABS e TC de uma homologação específica |

## Ensaios transientes

A suíte executa 30 manobras. Degrau, rampa, duas frequências senoidais, círculo e frenagem em curva usam 14 e 23 m/s nos dois pisos. A dupla mudança de faixa acrescenta 30 m/s. Os ensaios de entrada aberta são inspirados na ISO 7401 e o círculo na ISO 4138. A mudança dupla usa um corredor próprio e um controlador de seguimento, inspirado na geometria de ensaio da ISO 3888-1. Os resultados são experimentos do simulador, sem reivindicação de conformidade normativa. [ISO 7401](https://www.iso.org/standard/54144.html) · [ISO 4138](https://www.iso.org/standard/81710.html) · [ISO 3888-1](https://www.iso.org/standard/67973.html)

| Ensaio | Resultado no seco | Resultado no molhado |
|---|---|---|
| Degrau de 0,024 rad | A 14/23 m/s, 90% da guinada estacionária em 0,283/0,350 s e acomodação de 5% em 0,350/0,417 s | 90% em 0,333/0,417 s e acomodação em 0,400/0,500 s. Pico de guinada a 23 m/s de 0,197 rad/s |
| Rampa até 0,15 rad em 2 s | Pico de 10,04/13,29 m/s² a 14/23 m/s. A solicitação cinemática em 23 m/s seria 29,07 m/s² | Pico de 8,65/9,35 m/s². A 23 m/s, a deriva atingiu 0,96 rad com saturação sustentada |
| Seno de 0,022 rad a 0,5 / 1,5 Hz, a 23 m/s | Atraso após a direção aplicada de 14,55°/39,86°. Amplitudes de guinada de 0,170/0,112 rad/s | Atraso de 21,70°/52,36° e amplitudes de 0,165/0,093 rad/s |
| Dupla mudança de faixa, corredor de ±1 m | Desvio máximo de 0,27/0,49/0,84 m a 14/23/30 m/s | 0,25/0,74/4,30 m. A 30 m/s, 119 ticks fora do corredor e 2.516 observações roda/subpasso com utilização ≥ 98% |
| Curva, direção para raio cinemático de 60 m | A 14/23 m/s, raio efetivo de 59,87/61,82 m e aceleração lateral de 3,25/8,22 m/s² | 59,87/67,03 m e 3,24/7,52 m/s². A 23 m/s o excesso de esterço sobre a previsão cinemática é 0,275°, ante 0,077° no seco |
| Frenagem em curva a partir de cerca de 23 m/s | A aceleração lateral passa de 8,28 para 7,73 m/s² no início da aplicação. Pico de desaceleração de 12,88 m/s² | A lateral passa de 7,61 para 6,36 m/s². Pico de desaceleração de 9,32 m/s². A elipse restringiu a demanda longitudinal/lateral em 3.458 observações roda/subpasso sob freio |

No degrau, 90% e acomodação referem-se à guinada média do último segundo. No seno, a fase é obtida pela componente fundamental dos últimos três ciclos. A manobra de faixa eleva o alvo lateral a 3,5 m e o retorna ao centro. Registra a trajetória realizada, o desvio e o cruzamento da saída. A 30 m/s no molhado, o carro chegou ao plano de saída fora do corredor. Na curva, a aceleração lateral de regime concordou com `v²/R`. O ensaio de frenagem mede a média lateral nos primeiros 250 ms de freio e a compara com os 200 ms anteriores.

### Comparação direta com a Fase 3.0

| Métrica | Fase 3.0 | Fase 3.1 |
|---|---:|---:|
| Slalom agressivo seco, segunda resposta de guinada | 0,583 s | 0,683 s |
| Slalom agressivo molhado, segunda / quarta resposta | Ausente em 1 s / 1,400 s | Ausente em 1 s / 1,383 s |
| Slalom agressivo molhado a 1,80 s, deriva e guinada | −0,357 rad / +0,799 rad/s | −0,369 rad / +0,817 rad/s |
| Seno 1,5 Hz no molhado a 23 m/s, atraso após a direção aplicada | 47,85° | 52,36° |
| Faixa dupla a 30 m/s no molhado, desvio máximo | 3,36 m | 4,30 m |
| Sobresterço com contraesterço, seco / molhado | 0,533 / 0,733 s | 0,533 / 0,733 s |
| Aceleração 0–100 com TC, seco / molhado | 3,93 / 6,20 s | 3,93 / 6,20 s |
| Frenagem 100 km/h com ABS, seco / molhado | 28,331 / 40,875 m | 28,331 / 40,875 m |
| Monza roteirizada, seco / molhado | 189,900 / 195,983 s | 189,900 / 196,017 s |

A V2 manteve zero ticks em escape ou brita nas duas voltas. A direção nominal em slalom manteve todas as respostas. A piora na manobra molhada a 30 m/s e na segunda resposta seca de grande amplitude foi retida como efeito do modelo experimental sob entrada rápida. O ensaio de 30 m/s já excedia o corredor na Fase 3.0. A nova relaxação altera o atraso e a trajetória sob saturação sem elevar o limite de força. A magnitude desse efeito exige dados reais.

## Determinismo e custo

- O passo permanece em 60 Hz com 8 subpassos de 2,083 ms. No seno a 1,5 Hz e 23 m/s, 8 e 16 subpassos diferiram em 0,57° no seco e 0,59° no molhado para a fase após o esterço aplicado. O ganho variou menos que 0,05%. Na frenagem seca de 100 km/h, 8 e 16 subpassos deram 28,331 e 28,348 m. Na saída em baixa velocidade do slalom molhado agressivo, 4 subpassos diferiram mais que 8 ou 16.
- Os 30 ensaios respeitaram a elipse até erro de ponto flutuante. O erro máximo no balanço das cargas foi `2,73e−12 N` e na integração da guinada foi `2,22e−16 rad/s`. As séries foram finitas. O ensaio passivo com esterço alternado teve energia cinética não crescente em ambos os pisos. O teste de repouso com memória lateral residual manteve energia zero.
- Replay senoidal molhado idêntico a 30, 60 e 144 Hz simulados, com 480 ticks e SHA-256 `ad153c0c9d6419d7992220d6efd68fd89384855d801709cb7ff6eb60e423a857`. Duas execuções da suíte transiente geraram JSON idêntico com SHA-256 `2619adaade5f80e1357bf7d4cefc9140dda78e09ce32c56a0d8cffc575033063`.

Microbenchmark em Windows x64, Intel Core i5-14500 e Node.js 24.11.1. Cada versão foi medida em cinco processos com o mesmo roteiro, 1.200 ticks de aquecimento e 14.400 ticks medidos por processo, equivalentes a 240 segundos simulados. O custo inclui integração de um carro, geração de resultados por tick e amostragem de memória a cada 120 ticks. Os valores de memória são do processo Node. A coleta de lixo foi acionada antes e depois da medição. Renderização, projeção de pista e multiplayer estão fora deste benchmark.

| Mediana | Fase 3.0 | Fase 3.1 |
|---|---:|---:|
| Tempo de parede | 0,147 s | 0,160 s |
| CPU por segundo simulado | 0,842 ms | 0,850 ms |
| CPU por subpasso | 1,75 µs | 1,77 µs |
| Pico amostrado de RSS | 59,92 MiB | 60,19 MiB |
| Pico amostrado de heap | 7,37 MiB | 7,32 MiB |

## Regressões, hashes e arquivos

| Gate | Resultado |
|---|---|
| V1 histórica | 16 pelotões oficiais, quatro exploratórios e 20 solos. Antes e depois, JSON idênticos ao arquivo histórico. SHA-256 `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` |
| Treinador V1 | Replays de Senna e Verstappen reproduziram os hashes `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312` e `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60`. Os artefatos dos champions de revisão 0 mantiveram os hashes do snapshot |
| GT3, treino, física e controles V1 | 51/51 entradas no runner Node, incluindo isolamento da telemetria humana V3 |
| Multiplayer, ML3.5, ML3.6, lineage | 19/19, 19/19, 11/11 e 35/35, respectivamente |
| Build Vite | HTML, CSS e JS iguais byte por byte ao build arquivado. SHA-256 do JS `f4d91ee3122197c667ef68f7570b7109dd9869196f49d2a96aa0e07febc45151` |
| V2 | 11/11 testes originais e 8/8 testes de dinâmica transiente |

O ambiente V1 conservou o fingerprint `38a979a44a9f96ba4d0a23c9364334575dacf6ae094e19b9c6dfd63eefef22f4`. A V2 usa a versão `3.1.0-gt3-experimental`, o fingerprint físico `9239e64a349628353ba7ced4cd78e0a20c6d676b33fb0c5ead00a7740895d6a9` e o fingerprint de ambiente `9d486dedf107d87798c4b114081723e3dea5311a6ffe8c285117da450b1dba9e`. O teste rejeitou política V1 no ambiente V2 e o CLI recusou treino V2 antes de abrir um armazenamento.

| Arquivos alterados nesta fase | Responsabilidade |
|---|---|
| `src/physics/v2Parameters.js`, `v2Forces.js` e `v2Vehicle.js` | Versão, relaxação por roda, aplicação das forças e observador opcional de subpassos |
| `scripts/diagnose_gt3_physics_v2.js` | Slalom histórico e balanço de forças, cargas e guinada |
| `scripts/gt3_physics_v2_transients.js` e `scripts/test_gt3_physics_v2_transients.js` | Manobras, trajetórias, fase, saturação, custo e testes |
| `scripts/gt3_physics_v2_trials.js`, `scripts/benchmark_gt3_physics.js` e `package.json` | Slip efetivo nos resultados, estado lateral no hash de volta e comandos do laboratório |
| `docs/gt3_physics_v2_phase_3_1.md` | Diagnóstico, resultados e reprodução |

### Reprodução local

Os resultados estão em `../Quick-grid-validation/gt3-phase-3-1`. Os JSON `slalom-before-*` e `slalom-after-*` contêm os subpassos. `transients-before.json` e `transients-after.json` contêm todas as trajetórias, balanços e métricas. `v2-trials-before.json` e `v2-trials-after.json` contêm a suíte original. Os arquivos `cost-before-*` e `cost-after-*` contêm as medições individuais.

```powershell
npm.cmd run test:physics:gt3:v2
npm.cmd run test:physics:gt3:transients
node scripts/diagnose_gt3_physics_v2.js --substeps=8
node scripts/diagnose_gt3_physics_v2.js --engine=../Quick-grid-validation/gt3-phase-3-1/phase-3-0-instrumented/v2Vehicle.js --substeps=8
node scripts/benchmark_gt3_physics.js --physics=PHYSICS_V2 --suite
node scripts/benchmark_gt3_physics.js --physics=PHYSICS_V2 --transients
node --expose-gc scripts/benchmark_gt3_physics.js --physics=PHYSICS_V2 --cost
node scripts/benchmark_gt3_physics.js --physics=PHYSICS_V2 --condition=wet
node scripts/benchmark_gt3_bots.js current --seconds=30,60,120,180,300 --failures
node scripts/train_gt3_physics.js --physics=PHYSICS_V2 --inspect-physics
```

## Limitações restantes

O comprimento lateral constante, o piso numérico em baixa velocidade e o limite de impulso são aproximações. O modelo tem memória de slip e carece de um balanço explícito de energia elástica da carcaça. O fator de aderência molhada é uniforme e ainda precisa de dados de pneu, lâmina de água, temperatura e velocidade. A direção paralela e a carga quase estática atendem ao modelo plano. Uma validação quantitativa de suspensão, geometria de direção, aerodinâmica e recuperação no limite exige medições instrumentadas.

Os resultados sustentam ensaios headless de um carro. A trajetória de alta demanda no molhado continua sensível à velocidade e à resposta transiente. A V2 segue fora do simulador padrão e do treinamento de políticas.
