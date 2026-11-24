# Quick-grid — Fase 3.2 · circuitos, superfícies e colisões

**Veredito · APROVADO para o ambiente headless experimental.** O mundo V2 integra forças por roda, materiais por coordenadas e contatos entre carros e barreiras. O jogo e o treinamento continuam usando a V1.

## Preservação e auditoria

O worktree local `Quick-grid-phase-3-2`, branch `codex/gt3-physics-v2-phase-3-2`, parte de `f55fe10` com a sobreposição dos arquivos da Fase 3.1. O snapshot copiou 49 arquivos locais e registrou os hashes de 97 artefatos anteriores mantidos em seu local de origem. O manifesto tem SHA-256 `c7cad38d153963aeee897a0ce54e45587a0cc6bee243ebe6e809eb8752380119`. Os hashes da origem, das cópias e dos artefatos conferiram ao final. O HEAD segue em `f55fe10` e a referência `main` em `cdf21e8`.

| Subsistema auditado | Achado e decisão |
|---|---|
| Integração V2 | Chassi plano, massa de 1.300 kg, inércia de guinada de 1.550 kg·m², quatro velocidades de roda, carga quase estática e relaxação lateral. O novo mundo reutiliza os cálculos de força a 60 Hz com 8 subpassos |
| Laboratório V2 anterior | Monza tinha amostragem por roda uma vez por tick e projeção por janela de índices. A aplicação de impulso estático dependia de um contato fornecido externamente. O laboratório anterior foi mantido para comparações |
| Pistas | Pontos interpolados por Catmull–Rom com espaçamento de aproximadamente 1,5 m, largura nominal por circuito e elevação. `escapeType` descreve um estilo geral, sem polígonos levantados de materiais ou coordenadas de muros |
| Renderização | Zebras são desenhadas em amostras com curvatura e as áreas de escape usam faixas pintadas. Esses desenhos servem como referência de escala para o laboratório |
| Colisões V1 | Discos, correção de sobreposição, impulso com velocidade de centro e contribuição heurística de guinada. O limite lateral aplica empuxo e amortecimento. O ambiente novo mantém um contorno orientado e um ponto de contato físico |

Antes das mudanças físicas, os 19 testes V2 passaram. O JSON de transientes reproduziu `2619adaade5f80e1357bf7d4cefc9140dda78e09ce32c56a0d8cffc575033063`. As duas voltas de Monza reproduziram os JSON da Fase 3.1 byte por byte. O benchmark V1 também conferiu.

## Geometria e superfícies

`createV2TrackGeometry` compila uma polilinha aberta ou fechada com larguras esquerda e direita e faixas de material configuráveis por lado. A consulta recebe `xM,yM` em metros. Uma grade de 24 m indexa os segmentos com margem de 24 m. A projeção clampa o ponto no segmento e escolhe a menor distância euclidiana entre os candidatos. Fora da área coberta, a busca percorre toda a linha. A bissetriz no vértice mantém o lado entre segmentos adjacentes e a distância percorrida dá a volta na costura. O teste de hairpin separa retas paralelas, incluindo os dois lados da linha de chegada.

Para as pistas do jogo, o adaptador constrói faixas experimentais a partir da largura nominal. A zebra tem 1,6 m, o escape 3,4 m e a brita 6 m. Em Mônaco, o escape tem 1,4 m e termina em grama. A classificação combina todas as projeções próximas pela distância, sem memória de índice de pista. Superfícies sobrepostas em planta ou níveis diferentes exigem dados de elevação e polígonos de pista próprios. A largura nominal e o local das zebras permanecem aproximações.

Barreiras são segmentos explícitos com espessura e proveniência. A borda do asfalto só muda o material. Cada um dos quatro circuitos foi percorrido nos dois pisos sem inserir muros nos trajetos. O ensaio de impacto em Mônaco declara uma barreira sintética própria.

| Material | Fator de aderência no seco | Fator adicional no molhado | Coeficiente de rolamento |
|---|---:|---:|---:|
| Asfalto | 1,00 | 0,68 | 0,014 |
| Zebra | 0,86 | 0,56 | 0,018 |
| Escape | 0,72 | 0,63 | 0,025 |
| Brita | 0,44 | 0,75 | 0,100 |
| Grama | 0,34 | 0,49 | 0,060 |

Os fatores são estimativas. A cada subpasso, os quatro pontos de roda são consultados antes do cálculo de forças. Cada transição interpola aderência seca, aderência molhada efetiva e rolamento em 0,5 m com `3t² − 2t³`. O material multiplica os limites de força de pneu da V2 e contribui com resistência `Crr × Fz`, em N. Não há resposta vertical de zebra neste modelo plano.

## Colisões, ordem de integração e eventos

O carro usa um contorno retangular orientado de 4,80 × 1,95 m. Barreiras são retângulos estreitos centrados no segmento, de massa e inércia infinitas. Caixas alinhadas aos eixos envolvem a translação e a rotação possíveis no intervalo. A ordenação por limite em X elimina pares distantes e a sobreposição em Y reduz candidatos. Uma grade estática de 24 m indexa as barreiras. Os pares finais são processados por IDs estáveis.

Os eixos das duas caixas formam o teste de separação. A menor penetração determina a normal de A para B. O recorte da face incidente produz até dois pontos. A velocidade de contato inclui rotação, `vp = v + ω × r`. Para uma direção unitária `d`, a massa efetiva inversa é `K = 1/mA + 1/mB + (rA × d)²/IA + (rB × d)²/IB`. O impulso normal escalar é `max(0, −(1+e) vn/K)`, em N·s. Duas restrições normais simultâneas usam a matriz acoplada quando ambos os impulsos são admissíveis. O impulso tangencial acumulado obedece a `|Jt| ≤ μ Jn`. O chassi recebe `Δv = J/m` e `Δω = (r × J)/I`, com sinais opostos entre carros.

A restituição experimental é 0,10 entre carros e 0,06 contra barreiras. Ela se aplica na primeira passagem de resolução acima de 0,75 m/s de aproximação. O atrito de contato é 0,38 e 0,45, respectivamente. São feitas dez passagens de velocidade. A correção espacial separada usa 85% da penetração além da folga de 2 mm, limitada a 50 mm por aplicação, com até 16 passagens adicionais quando necessário. A correção espacial atua só na posição. A tolerância medida de aceitação dos ensaios é 3 mm ao final do subpasso.

O mundo aplica as forças uma vez para atualizar velocidades em cada subpasso de 2,083 ms. Depois avança o chassi até o primeiro contato e resolve as restrições. A fração restante é avançada com as velocidades resultantes. Na varredura, cada eixo separador limita o tempo seguro de avanço pela projeção da velocidade relativa e pelo limite rotacional `R × |ω|` de cada contorno. Intervalos rasantes são subdivididos e só descartados quando a separação pode ser demonstrada. A margem de contato é 0,1 mm. Em contatos já ativos, a varredura encurta localmente o avanço quando a rotação pode introduzir um canto no vizinho, com limite de deslocamento de 2 mm. A frequência de cálculo das forças permanece fixa.

Nos primeiros impactos oblíquos e laterais, a força lateral relaxada ficou momentaneamente alinhada com a velocidade de escorregamento após a troca de sinal. A Fase 3.1 conserva o estado de slip, mas carece de energia elástica explícita de carcaça. No mundo de colisões, a força lateral é suprimida enquanto a sua projeção sobre o escorregamento instantâneo faria trabalho positivo. O estado transiente continua evoluindo. Esse tratamento eliminou os ganhos de energia observados nos ensaios passivos, com a integração isolada e os parâmetros dos pneus preservados.

O contrato de eventos V2 v1 contém tipo, IDs, proveniência da barreira, tick e subpasso zero-based, instante, normal, pontos, aproximação, impulsos, penetração, variação de velocidade e guinada e quatro materiais por veículo no ponto do impacto. A métrica de proximidade conta pares separados com gap SAT de até 0,25 m. Sobreposição registra penetração geométrica acima da margem na abertura do subpasso. Contato registra um manifold processado. A colisão relevante requer aproximação de pelo menos 0,75 m/s e impulso normal de pelo menos 80 N·s. Os totais contam observações físicas e podem incluir várias observações do mesmo incidente. A coleta é opcional e produz o mesmo estado físico com ou sem consumidor. Os eventos ficam no laboratório, fora da telemetria humana V3.

As referências orientaram a detecção por eixo separador, o recorte de pontos e os impulsos sequenciais. A implementação usa código próprio. [Erin Catto, Sequential Impulses](https://box2d.org/files/ErinCatto_SequentialImpulses_GDC2006.pdf) · [Documentação de colisão do Box2D](https://box2d.org/documentation/md_collision.html)

## Ensaios integrados

### Superfícies

Distância até velocidade inferior a 0,25 m/s, a partir de 100 km/h com ABS.

| Superfície inicial | Seco | Molhado |
|---|---:|---:|
| Quatro rodas no asfalto | 28,33 m | 40,88 m |
| Duas na zebra e duas no asfalto | 30,37 m | 46,40 m |
| Escape | 38,50 m | 59,12 m |
| Brita | 54,23 m | 68,71 m |
| Grama | 71,95 m | 128,36 m |

Na frenagem dividida, o pico de guinada foi de 0,079 rad/s no seco e 0,342 rad/s no molhado, com guinada zero na frenagem simétrica no asfalto. A saída roteirizada atravessou asfalto, zebra, escape e brita e retornou com as quatro rodas no asfalto, sem contato.

### Impactos intencionais e controles

| Cenário | Aproximação do primeiro impulso | Impulso normal / tangencial | Resultado |
|---|---:|---:|---|
| Barreira frontal | 23,58 m/s | 32.489 / 0 N·s | Rebate simétrico com guinada nula |
| Barreira lateral | 8,20 m/s | 1.948 / −877 N·s | Atrito e guinada, resíduo abaixo de 0,01 mm |
| Barreira oblíqua | 25,64 m/s | 35.326 / 1.832 N·s | Alteração angular por contato fora do CG |
| Deslizamento paralelo | ≈0,01 m/s | ≈1 / −1 N·s | Seguiu ao longo da barreira, zero colisões relevantes |
| Encosto lento | 0,23 m/s | 300 / 0 N·s | Velocidade final abaixo de 0,002 m/s |
| Barreira de 10 mm | 94,99 m/s | 130.898 / 0 N·s | CCD, sem atravessamento |
| Canto contra barreira curta | 92,70 m/s | 98.092 / 28.356 N·s | CCD detectou em 1,846 ms. Distâncias separadas no início e fim do avanço livre |
| Toque lateral entre carros | 0,44 m/s | 50 / 0 N·s | Impulso aplicado, zero colisões relevantes |
| Contato traseiro | 18,83 m/s | 13.460 / 0 N·s | Transferência longitudinal e momento linear do par conferido |
| Carros oblíquos | 21,38 m/s | 13.776 / 745 N·s | Transferência angular, momento linear do par conferido |
| Encontro frontal de dois carros | 179,98 m/s | 128.688 / 0 N·s | CCD, carros mantiveram a ordem espacial |
| Parados e encostados | 0 m/s | 0 / 0 N·s | Contatos detectados sem ganho de energia |
| Sobreposição inicial em repouso | 0 m/s | 0 / 0 N·s | 50 mm reduzidos para cerca de 2 mm, sem impulso |
| Lado a lado em curva | — | — | Proximidade com zero contato |
| Contato ao lado da barreira | 19,98 m/s | 25.958 / 0 N·s | Sequência carro–carro e carro–barreira |
| Três carros em sequência | 2,98 m/s | 2.131 / 0 N·s | Contatos A–B e B–C, resíduo máximo de 0,083 mm |

As 16 séries terminaram com estado finito e até cerca de 2,001 mm de penetração residual. Nos cenários passivos, os aumentos de energia por tick e por lote de impulsos ficaram abaixo de 1 µJ. O caso de canto também passou com 4 e 16 subpassos. Sem o impacto, o mesmo movimento de 95 m/s ficaria separado por 171,1 mm no início e 1,39 mm no fim do subpasso. A varredura é necessária mesmo com 8 subpassos.

O teste de estresse sem sobreposições iniciais executou 300 cenários de 55 ticks, com quatro carros e uma barreira, seed 32382. Houve 898 observações relevantes, penetração residual máxima de 1,83 mm e zero ganho de energia medido nos impulsos. O pior subpasso exigiu 205 passagens locais da varredura. O limite explícito de 512 passagens interrompe a execução se um cenário exceder a capacidade de resolução, com tick e subpasso no erro.

### Circuitos do Quick-grid

| Circuito | Volta seca | Volta molhada | Ticks com rodas além da zebra | Desvio lateral máximo seco / molhado |
|---|---:|---:|---:|---:|
| Monza | 189,90 s | 196,02 s | 0 / 0 | 0,602 / 0,518 m |
| Mônaco | 168,93 s | 176,15 s | 0 / 0 | 0,824 / 0,616 m |
| Interlagos | 175,22 s | 180,72 s | 0 / 0 | 0,549 / 0,648 m |
| Spa | 250,03 s | 257,73 s | 0 / 0 | 0,480 / 0,429 m |

As oito voltas foram conduzidas pelo roteiro de teste, com zero contatos. Em Monza, a frenagem a 180 km/h no trecho de reta percorreu 84,28 m no seco e 120,81 m no molhado com quatro rodas no asfalto. Em piso dividido, foram 91,12 e 134,63 m. No ensaio adicional de Mônaco, uma barreira sintética de 12 m foi colocada em coordenadas locais perto da curva mais fechada da geometria do jogo. O carro atingiu a barreira a 11,61 m/s, com 15.995 N·s e zero penetração residual.

## Desempenho

Windows x64, Intel Core i5-14500, Node.js 24.11.1. Mediana de três execuções por configuração, após 100 ticks de aquecimento. Cada medição usa 720 ticks e 8 subpassos, equivalentes a 12 s simulados. Os carros foram dispostos em duas colunas próximas em Monza. Os números representam um ensaio headless e incluem o custo dos relógios de perfil. A coleta ativa entrega eventos em memória ao consumidor, sem serialização ou I/O.

| Carros | Parede ms/s simulado sem / com eventos | CPU ms/s sem / com | Parede µs/tick sem / com | Parede µs/subpasso sem / com |
|---:|---:|---:|---:|---:|
| 1 | 1,81 / 1,30 | 1,33 / 2,50 | 30,14 / 21,70 | 3,77 / 2,71 |
| 2 | 4,23 / 3,26 | 6,50 / 3,92 | 70,49 / 54,27 | 8,81 / 6,78 |
| 4 | 9,27 / 11,69 | 11,75 / 13,00 | 154,49 / 194,81 | 19,31 / 24,35 |
| 10 | 24,34 / 36,59 | 26,08 / 33,83 | 405,71 / 609,88 | 50,71 / 76,23 |
| 20 | 52,79 / 77,75 | 50,83 / 76,83 | 879,88 / 1.295,86 | 109,98 / 161,98 |

| Carros | Superfícies | Forças e avanço | Detecção | Resolução | Instrumentação |
|---:|---:|---:|---:|---:|---:|
| 1 | 0,52 | 0,64 | 0,00 | 0,00 | 0,00 |
| 2 | 1,08 | 0,96 | 0,98 | 0,00 | 0,00 |
| 4 | 2,08 | 1,86 | 3,55 | 1,12 | 2,47 |
| 10 | 5,23 | 4,86 | 11,01 | 4,21 | 9,71 |
| 20 | 10,71 | 9,32 | 23,87 | 9,25 | 21,99 |

A segunda tabela usa ms de parede por segundo simulado com coleta ativa. As medianas de cada componente são independentes e há tempo fora das regiões cronometradas. As medições com um ou dois carros geraram zero eventos e mostram variação de processo. Com 20 carros, 208.523 candidatos passaram à varredura e 103.680 eventos foram emitidos em 12 s. Isso corresponde a cerca de 36 candidatos por subpasso perante 190 pares possíveis em uma única passagem completa. A detecção e a instrumentação são as maiores parcelas medidas nessa configuração.

## Regressões, arquivos e reprodução

| Gate | Resultado |
|---|---|
| V1 histórica | 16 oficiais, quatro exploratórios de 300 s e 20 solos. Antes e depois iguais byte por byte a `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` |
| Treinador V1 | Replays Senna `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312` e Verstappen `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60` idênticos aos arquivados |
| GT3, treino, física e controles | 51/51 entradas no runner |
| Multiplayer, ML3.5, ML3.6 e lineage | 19/19, 19/19, 11/11 e 35/35 |
| Build | HTML, CSS e JS byte por byte iguais ao build da Fase 3.1. SHA-256 do JS `f4d91ee3122197c667ef68f7570b7109dd9869196f49d2a96aa0e07febc45151` |
| V2 anterior | 19/19. Resultados físicos completos iguais aos arquivados na suíte original, transientes e Monza seca e molhada, descontadas medições de custo e metadados de versão |
| Novo mundo V2 | 12/12. As séries repetidas conferiram com e sem eventos, com ordem invertida dos carros e com renderização simulada a 30, 60 e 144 Hz |

O ambiente físico V2 foi versionado em `3.2.0-gt3-experimental`, fingerprint `51af6198ec62656d05d00c48dd38452810796970543879441a8cdc2db20e41c5`. A geometria e as barreiras entram no fingerprint do ambiente de cada pista. No laboratório de reta, o fingerprint é `2592d65d65ff34f9aea4c75cb1eec4c1413722d730425ddc43b72ad345d3c252`. A saída `world.json` repetiu byte por byte com SHA-256 `737c32c92ac44fcbd514eff8b030dc9d26c150e26d8f0a10cee1a8d77cba0750`. O hash da série de estresse é `ff86d8c35ec04e883326c73c59e9d131d86a844e22da9433905603b3585a99c2`. O treinador reconhece a V2 como ambiente sem treino e a verificação rejeita uma política V1 nesse contexto.

| Arquivos da fase | Responsabilidade |
|---|---|
| `src/physics/v2TrackGeometry.js` | Faixas por lado, projeção, materiais e barreiras explícitas |
| `src/physics/v2CollisionGeometry.js`, `v2Contacts.js`, `v2World.js` | Geometria de colisão, impulsos, varredura, integração e eventos |
| `src/physics/v2Vehicle.js`, `v2Forces.js`, `v2Parameters.js` | Reuso do subpasso, propriedades de material e nova versão experimental |
| `scripts/gt3_physics_environment.js`, `gt3_physics_track.js` | Identidade física e carregamento headless de circuitos |
| `scripts/gt3_physics_v2_world_trials.js`, `benchmark_gt3_physics_world.js`, `test_gt3_physics_v2_world.js`, `package.json` | Cenários, medição, comandos e testes |
| `docs/gt3_physics_v2_phase_3_2.md` | Relatório |

Evidências locais em `../Quick-grid-validation/gt3-phase-3-2`, incluindo `world.json`, `world-repeat.json`, `circuits.json`, `world-cost.json`, logs e snapshot. As duas execuções de circuitos e seus ensaios auxiliares conferiram com SHA-256 `cf8df75c379f6b911bef9a1a0466f1f99384e3e7559b31d1c6cde6be906bc300`.

```powershell
npm.cmd run test:physics:gt3:world
node --test --test-isolation=none scripts/test_gt3_physics_v2.js scripts/test_gt3_physics_v2_transients.js scripts/test_gt3_physics_v2_world.js
node scripts/benchmark_gt3_physics_world.js
node scripts/benchmark_gt3_physics_world.js --contact=sweptCorner
node scripts/benchmark_gt3_physics_world.js --circuits
node scripts/benchmark_gt3_physics_world.js --cost
node scripts/benchmark_gt3_bots.js current --seconds=30,60,120,180,300 --failures
```

## Limitações

A geometria é plana. Muros reais, elevação na seleção de superfícies sobrepostas, zebras levantadas e danos exigem dados e modelos próprios. As caixas aproximam a carroceria e os coeficientes de colisão e superfície ainda carecem de calibração. Contatos em barreiras adjacentes são resolvidos como segmentos individuais. O limite da varredura protege o laboratório contra situações degeneradas, e o benchmark de 20 carros cobre a formação avaliada. A V2 permanece restrita a comandos headless e aos experimentos locais.
