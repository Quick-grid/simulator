# Quick-grid — Fase 2.2 · aprendizado seguro em pelotão

**APROVADO para treinamento offline.** A comparação física foi reproduzida, a especialização por contexto foi exercitada e os gates impediram a promoção de todos os challengers desta rodada. A busca orientada por tráfego consumiu menos CPU e menos ticks de veículo. O braço de controle encontrou mais candidatos aptos à validação e os únicos dois com ganho de treino acima de 0,10%. Os champions gerais de Senna e Verstappen seguem na revisão 0.

## Preservação

A origem é a branch local `codex/gt3-ai-phase-2` em `Quick-grid-phase-2`, HEAD `f55fe10`, com o estado aprovado da Fase 2.1 no working tree. O snapshot guardou **26 arquivos e 65 artefatos**, com os resultados, champions, replays e snapshots anteriores. A implementação ficou no worktree isolado `Quick-grid-phase-2-2`, destacado no mesmo commit para preservar a cópia original. Os hashes da origem, do snapshot e dos arquivos herdados foram conferidos. O único acréscimo a um arquivo herdado no worktree isolado são dois comandos em `package.json`. A referência `main` conferiu em `cdf21e8`.

Antes da implementação, os replays da rodada ampliada da Fase 2.1 voltaram a produzir `ea0a4265ab77441b65e3eb46f7649134141721069fd4c0781a032693eee7c74b` para Senna e `419b5832014d12e5018dd018dce5d317557e02fbe46da30470850a7ad2b301d1` para Verstappen.

## Diagnóstico dos vetos anteriores

Em Interlagos seco, 19 carros, seed 503, a referência de Verstappen teve zero contatos. O challenger `dfbe7029`, que ganhou 0,241% no solo da Fase 2.1, registrou o primeiro contato e a primeira sobreposição no **tick 2028**, slots **1 e 17**. Foram sete sobreposições por par/tick, fechamento na normal de **5,354 m/s** e penetração inicial de **20,90 mm**.

| Tick | Challenger, slot 1 · Verstappen | Challenger, slot 17 | Referência |
|---|---|---|---|
| 1930 | `hold` próximo à borda, offset executado 10,13 m e alvo lateral 9,96 m | `overtake`, alvo lateral 3,05 m | Os slots 1 e 17 estavam 106,85 m separados em projeção longitudinal |
| 1980 | `rejoin` apontava ao centro, com alvo de 13,50 m/s, offset executado 10,46 m e velocidade de 15,14 m/s | `hold`, offset executado 4,64 m, a 43,66 m/s com alvo 45,87 m/s | Os dois seguiam em corredores de acompanhamento, com 92,93 m de separação longitudinal |
| 2028 | `yield`, alvo zero, offset executado 8,83 m e velocidade de 1,01 m/s | `yield`, alvo zero, offset executado 6,12 m e velocidade de 11,67 m/s | Os dois estavam separados por 74,41 m longitudinalmente. Slot 1 em `yield`, slot 17 em `prepare` atrás de outro rival |

O slot 17 iniciou o trecho contínuo de freio total no tick 1985, em 1.385,27 m. Verstappen iniciou o seu no tick 2012, em 1.405,14 m. Nos dois casos, o planejador pediu alvo zero antes do contato. A trajetória já executada deixara os carros convergindo, com diferença de velocidade de 10,66 m/s antes da projeção na normal de contato. O registro contém a posição antes e depois de cada integração, alvos, comandos e propostas aceitas ou rejeitadas.

A ablação reproduziu as oito combinações dos dois offsets e da margem. Os nós 8 e 14, isolados ou juntos, deram zero incidentes. **A margem de +0,036 m sozinha**, e cada combinação que a continha, reproduziram o tick 2028, o mesmo fechamento e as sete sobreposições. A margem altera a borda admitida e as folgas de acompanhamento e de trajetória, o que muda as decisões e os estados que chegam ao encontro. A reprodução demonstra que a alteração foi suficiente para provocar o incidente neste par. A Fase 2.1 também observou os mesmos offsets com +0,0774 m sem contato na mesma seed. Esses resultados sustentam uma resposta não monotônica da dinâmica do pelotão. Eles delimitam uma falha induzida por política e um encontro que o planejador existente não conseguiu evitar. O RacePlanner foi mantido byte por byte.

O replay de Senna `6587f448` reproduziu também o contato indireto do tick 1661, slots 2 e 4, com uma sobreposição e fechamento de 6,045 m/s. A referência sem a onda de offsets teve zero incidentes. O veto considera a grade inteira, inclusive incidentes entre outros carros.

## Busca, avaliação e escopo

A busca reutiliza a estratégia coordenada da Fase 2.1. Cada piloto tem amplitudes e contadores próprios por família de parâmetros, com os mesmos limites físicos. Em propostas elegíveis, a busca pode combinar linha ou entrada com ajuste de saída, ou combinar saída com antecipação de frenagem. Os valores permanecem nos limites da política v1. Um resultado inseguro reduz a amplitude das coordenadas envolvidas em 45% adicionais e diminui sua prioridade na rodada. O contador registra associação por família. Atribuição causal a um campo exige ablação, como a do incidente anterior.

O cache local exige o mesmo piloto, hash da política, escopo, configuração completa, seed, partição e fingerprints físico e de protocolo. Os testes exercitaram reutilização exata e rejeição de identidade ou contexto divergente. As rodadas reais tiveram zero reaproveitamentos, pois as propostas e os casos executados eram distintos.

| Nível | Gate da Fase 2.2 |
|---|---|
| Integridade | Versão, piloto, escopo, hash, compatibilidade, valores finitos e limites da política. A execução verifica janela e contadores |
| Segurança | Solo curto B, oito fixtures de tráfego T **antes** de medir a volta completa, e pelotões completos D. Contato, sobreposição, escape ou brita vetam. Uma fixture veta também 180 ticks contínuos sem corredor, com baixa velocidade e avanço insuficiente |
| Desempenho | C mede volta lançada completa, consistência e segunda metade dos setores. O limite de perda nessa metade é o maior entre 12 ticks e 1%. Nos pelotões completos, aplicam-se os limites anteriores de progresso, bloqueio e chegadas |
| Generalização | E usa seeds independentes no solo, oito variantes independentes das fixtures e pelotão completo. F conserva os 16 pelotões e oito solos reservados da Fase 2.1, filtrados apenas pelo escopo quando especializado |
| Promoção | Ganho solo pareado de pelo menos 0,10% em treino e validação, além de todos os gates aplicáveis. A seleção é fixada antes de F. Uma falha final veta a rodada |

A busca atualiza a âncora usando apenas B, T, C e D. Após passar em segurança, o índice de busca combina 55% de ritmo solo e 45% de desempenho em tráfego. O componente de tráfego agrega progresso individual, mínimo e mediano do pelotão e uma penalidade por bloqueio. O braço de controle recebe o ganho solo como feedback, com o gerador da Fase 2.1 e os mesmos gates da Fase 2.2. Isso compara estratégias sob o mesmo protocolo. Os valores dessa comparação diferem dos totais arquivados da Fase 2.1, que usava outra sequência de avaliação.

As fixtures usam o mesmo `Car`, integração a 60 Hz, RacePlanner, vácuo, limites de pista e resolução de contatos do simulador. As posições e velocidades iniciais são específicas do ensaio. Alguns adversários recebem um teto de ritmo passado ao seu RacePlanner para representar um carro mais lento. As variantes de validação têm seeds 801–808 e estado inicial diferente do treino, seeds 701–708. As configurações completas oficiais conservam pista, dificuldade, carros e duração.

| Fixture | Evidência física do champion |
|---|---|
| Acompanhamento | 300 ticks em `follow` atrás do carro mais lento |
| Aproximação na frenagem | Freio aplicado ao chegar à região de curvatura da primeira chicane de Monza |
| Ultrapassagem em reta | Uma inversão de posição longitudinal confirmada com folga |
| Ultrapassagem em curva larga | Uma inversão confirmada com curvatura local de pelo menos 0,004 m⁻¹ |
| Lado a lado | 48 ticks com menos de 4 m de diferença longitudinal |
| Pelotão denso | Cinco adversários a menos de 30 m em projeção |
| Entrada e saída de hairpin | Mônaco molhado, curvatura acima de 0,12 m⁻¹, frenagem e passagem pelo trecho |
| Pós-bandeirada | 300 ticks com um carro classificado em cooldown dentro do alcance à frente |

A evidência distingue inversão de posição e conclusão de uma manobra registrada pelo planejador. Em janelas curtas, `unfinished` conta carros ainda em pista no corte e o DNF de pelotão fica indeterminado. As provas solo completas têm DNF se o piloto não conclui as duas voltas em 240 s. O comparador de pelotão veta chegadas perdidas e aumento da quantidade de carros sem bandeirada quando observáveis.

A especialização usa um envelope versionado com piloto, política, fingerprint físico e contexto exato. O registro do experimento guarda seu hash junto à política e ao contexto do plano. O armazenamento especializado usa um namespace calculado a partir de pista e condição. A política é validada contra o caso antes de cada avaliação e o armazenamento rejeita evidência v3 de outro escopo. O plano cobre Monza seco e Mônaco molhado. A execução especializada desta rodada foi em Monza seco. Os dados de especialização são exclusivamente offline.

## Experimento controlado

Os dois braços receberam os mesmos champions, seed de busca 20261111, **12 propostas por piloto**, teto de 410 avaliações e 7 milhões de ticks de veículo por piloto. As referências e as propostas foram avaliadas na mesma máquina. Os tempos de CPU são medidos por processo e registrados fora do hash canônico. A rodada especializada aparece separadamente.

| Estratégia geral, dois pilotos | Propostas | Avaliações | Ticks de veículo | CPU | Aptos após D | Avaliados em E | Selecionados para F |
|---|---:|---:|---:|---:|---:|---:|---:|
| Busca adaptativa 2.1 | 24 | 503 | 4.112.908 | 54,42 s | 11 | 6 | 0 |
| Busca orientada por segurança 2.2 | 24 | 477 | 3.303.424 | 43,53 s | 6 | 5 | 0 |

A busca 2.2 usou 19,7% menos ticks de veículo e 20,0% menos CPU. O número de contatos acumulados foi quatro nos dois braços. As sobreposições caíram de 784 para 24, e os ticks fora passaram de zero para 268. A economia veio com menos candidatos aptos e nenhum candidato com ganho de treino de 0,10% e D aprovado. Esses resultados quantificam o custo e o rendimento desta rodada, com evidência mista de segurança das propostas.

| Piloto e estratégia | Eliminados em B/T | Eliminados em C | Eliminados em D | Aptos após D | Ganho ≥0,10% com D | Validados em E |
|---|---:|---:|---:|---:|---:|---:|
| Senna 2.1 | 0 | 4 | 3 | 5 | 0 | 3 |
| Senna 2.2 | 0 | 5 | 3 | 4 | 0 | 3 |
| Verstappen 2.1 | 0 | 3 | 3 | 6 | 2 | 3 |
| Verstappen 2.2 | 0 | 9 | 1 | 2 | 0 | 2 |

As fixtures curtas foram limpas nos dois braços. Em D, a 2.1 teve 3 contatos e 777 sobreposições, com bloqueio contínuo máximo de 1.933 ticks entre as propostas. A 2.2 teve 3 contatos, 20 sobreposições e 268 ticks fora, com máximo de 1.729 ticks de bloqueio. Em E, a 2.1 teve 1 contato e 7 sobreposições. A 2.2 teve 1 contato e 4 sobreposições. As propostas com incidentes foram vetadas. A detecção de bloqueio sem corredor foi exercitada nos testes, e os cenários completos continuam usando o critério comparativo de duração de bloqueio.

| Resultado individual relevante | Solo em E | Pelotão de validação |
|---|---:|---|
| Senna 2.1, `88fc456f` | +0,036% | Passou em segurança e desempenho de pelotão. Ganho insuficiente no solo |
| Senna 2.2, `4753abca` | +0,179% | Sem contato. Mínimo da grade caiu de 2.692 para 2.461 m e o bloqueio máximo subiu de 176 para 306 ticks. Perdeu também 0,061% no treino solo |
| Verstappen 2.1, `dfbe7029` | +0,241% | 1 contato e 7 sobreposições. Vetado |
| Verstappen 2.1, `e4718f9b` | +0,027% | Seguro. Ganho insuficiente no solo independente |
| Verstappen 2.2, `9e0f7778` | +0,005% | Progresso próprio de 2.877 para 2.956 m, com 79 para 50 ticks bloqueado. O mínimo da grade caiu de 2.692 para 2.561 m e vetou o ganho individual |
| Verstappen 2.2, `80c1e16d` | −0,040% | Com +0,05 m de margem, houve contato entre os slots 5 e 7 no tick 1240, fechamento de 3,344 m/s e 4 sobreposições. Vetado |

No pelotão de `9e0f7778`, Verstappen passou de 1.092 para 1.301 ticks em acompanhamento, de seis para cinco abortos e de 45,02 para 49,27 m/s sob limitação de tráfego, sem ultrapassagens concluídas em ambos os lados do par. Esse contraste ilustra por que progresso próprio e ritmo em tráfego são medidos junto com o efeito na grade.

### Rodada especializada

Senna em Monza seco avaliou seis propostas em 117 simulações, 697.424 ticks de veículo e 9,69 s de CPU. Quatro passaram D e três chegaram a E. A melhor validação solo perdeu 0,010%. As três políticas foram seguras no pelotão independente, com ganho insuficiente de volta. O champion especializado ficou na revisão 0, em armazenamento distinto do champion geral. O replay reproduziu o mesmo resultado.

Nenhum challenger geral ou especializado se qualificou para F. O isolamento do teste final, o veto sem troca de candidato e a promoção restrita ao próprio escopo foram exercitados com resultados controlados nos testes. A generalização real desta rodada abrange E e seus cenários independentes. O conjunto reservado F ficou fechado.

## Hashes, testes e reprodução

| Evidência | SHA-256 |
|---|---|
| Manifesto do snapshot | `ac48eb96f0c068811a629674e99642efef2f1ee1739159db8faf6fc6e40261b9` |
| Diagnóstico e ablações | `5eae03fe75ac987adecaa3b547a37dcc1f89c9de454be926f852f9168a4439a3` |
| Protocolo de treino 2.2 | `0cc9b6e1221d42a1f34855e28e23cf00f1da4de71f8706ed7a4622c253d56a33` |
| Benchmark aprovado e reproduções pré e pós | `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` |
| Bundle JavaScript aprovado e reproduzido | `f4d91ee3122197c667ef68f7570b7109dd9869196f49d2a96aa0e07febc45151` |

| Rodada | Piloto | ID de experimento | SHA-256 canônico, conferido no replay |
|---|---|---|---|
| Controle 2.1 | Senna | `775c4af7b3546dad55f79c0b1e4e425ab6c7fc711534dd3fc1f9f5f9e3a26a08` | `c36bc76a78e61fdc7b6cc4ac3da1ebe4ed2fd5da234030534ecb1f54a6338880` |
| Controle 2.1 | Verstappen | `e39f5910e4a576e29f8266a636ca752d3199e6da1b182a5935733f01a92ee2bf` | `348dc75c70b2ef4742755324b7f63162e83fc7514f532369f03574042691ae7d` |
| Segurança 2.2 | Senna | `13e04600173c332ec4f9755ae8542e25a79a1843d382a9f5d54a8aca3efca4c7` | `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312` |
| Segurança 2.2 | Verstappen | `ac31c1b8b6339237dd5adfb9c82da90d5e18d7855fb7730290d32f15f281c3f9` | `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60` |
| Monza seco 2.2 | Senna | `9c1a60bc16e6272ab69fbeb764341f804c31dd76005e43509dd0735900a8cd88` | `c7f9fae73ea6b382448e303ea5f63b81787c9672e25256502df1d26a9aee269b` |

Com treinamento desativado, os 16 cenários oficiais, quatro exploratórios e 20 solos reproduziram byte por byte o baseline da Fase 1.2.1. Passaram 8/8 testes da Fase 2.2, 7/7 da 2.1, 10/10 da 2.0, 19/19 de GT3, 19/19 de multiplayer, as verificações de vácuo, boost, cascalho, tração, drift e grid, ML3.5 19/19, ML3.6 11/11, lineage 35/35 e build Vite. O teste de telemetria confirmou o isolamento da captura humana V3. As suítes foram invocadas diretamente.

Execute no worktree isolado. Os arquivos ficam em `../Quick-grid-validation/gt3-phase-2-2`.

```powershell
$evidence = '../Quick-grid-validation/gt3-phase-2-2'
node scripts/diagnose_gt3_phase_2_1.js "$evidence/phase-2-1"
npm.cmd run train:ai:gt3:traffic -- "--store=$evidence/store-final-2-1" --strategy=adaptive-2.1 --pilots=senna,verstappen --seed=20261111 --candidates=12
npm.cmd run train:ai:gt3:traffic -- "--store=$evidence/store-final-2-2" --strategy=safety --pilots=senna,verstappen --seed=20261111 --candidates=12
npm.cmd run train:ai:gt3:traffic -- "--store=$evidence/store-final-scope" --strategy=safety --pilots=senna --scope=16:dry --seed=20261111 --candidates=6
npm.cmd run train:ai:gt3:traffic -- "--store=$evidence/store-final-2-2" --pilots=verstappen --replay=ac31c1b8b6339237dd5adfb9c82da90d5e18d7855fb7730290d32f15f281c3f9
npm.cmd run test:ai:gt3:traffic
node scripts/benchmark_gt3_bots.js current --seconds=30,60,120,180,300 --failures
```

## Arquivos e limites

- `scripts/diagnose_gt3_phase_2_1.js` reproduz falhas, capturas e ablações.
- `scripts/gt3_traffic_fixtures.js` cria e mede as oito situações de tráfego.
- `scripts/gt3_safety_search.js` adapta amplitudes e coordena perturbações.
- `scripts/gt3_policy_scope.js` vincula política e armazenamento a piloto, versão, fingerprint e contexto.
- `scripts/gt3_traffic_training.js` implementa partições, cache, gates, avaliação e seleção.
- `scripts/train_gt3_traffic.js`, `scripts/test_gt3_traffic.js`, `package.json` e este relatório expõem, verificam e documentam a execução.

A amostra cobre dois pilotos, um orçamento e uma semente de busca. As fixtures curtas são controles dirigidos de situações, com alcance menor que o dos pelotões completos. Os vetos em E confirmam a importância dos cenários completos. Os contadores por família refletem as propostas testadas e podem compartilhar a mesma falha quando uma proposta acopla dois campos. A validação independente reaproveita a seed 503 dos protocolos anteriores, fora do feedback da busca. A generalização em F e uma promoção real permanecem sem evidência nesta rodada.
