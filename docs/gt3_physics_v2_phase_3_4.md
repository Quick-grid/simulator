# Quick-grid — Fase 3.4 · calibração preliminar GT3 e diagnóstico competitivo

## Preservação

O worktree `Quick-grid-phase-3-4` usa a branch local `codex/gt3-physics-v2-phase-3-4`, a partir de `f55fe10` da Fase 3.3. O snapshot copiou 64 arquivos locais e registrou 107 hashes de evidências preservadas no local de origem. O manifesto tem SHA-256 `c6f76cc6e5451f1a4a44ce7571f072082e01254dd42bb190712d860e430989ef`. Os arquivos originais, as cópias e as evidências foram reconferidos. `main` está em `cdf21e8`.

Antes da implementação, os 42 testes V2 passaram. O benchmark de tráfego V2 reproduziu o arquivo da Fase 3.3 com SHA-256 `8ce6cdb08dbd3345225b924942cc0a60e7dca57c76490afd88d81ff9011abcdd`. A V1 reproduziu os 40 cenários com SHA-256 `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3`.

## Fontes e método de calibração

O registro versionado `gt3_physics_v2_references_3_4.json` identifica edição, função, contexto e condições de acesso das fontes consultadas via Exa e conferidas em páginas primárias. A versão FIA consultada é o Artigo 257A de 2026, WMSC de 19 de outubro e publicação de 20 de outubro. A homologação e o BoP condicionam massa e potência. O artigo também especifica 50 mm de altura mínima para o grupo de homologações abrangido pelo Art. 1200.1. O modelo atual é plano e não representa altura dinâmica. [FIA Appendix J 257A](https://www.fia.com/qr/n/20696)

A ficha Porsche do 911 GT3 R 992 ano-modelo 2026 informa aproximadamente 416 kW, 1.265 kg conforme BoP, entre-eixos de 2,507 m, rotação máxima de 9.250 rpm, seis marchas em caixa sequencial e tração traseira. O entre-eixos do BMW M4 GT3 EVO é 2,917 m. O modelo genérico de 2,75 m fica entre essas duas referências, com massa 35 kg acima da massa-base Porsche. O entre-eixos e a massa foram reservados para comparação de escala; diferenças de configuração e BoP impedem usar os 35 kg como erro de calibração. [Porsche Motorsport](https://racing.porsche.com/en-US/cars/911-gt3-r-2026) · [Ficha técnica Porsche 2026](https://newsroom.porsche.com/dam/jcr%3A3b5e8287-01fb-481f-9d5c-2add88364f30/250808e_Technical%20Data%20911%20GT3%20R26.pdf) · [BMW M Motorsport](https://www.bmw-m.com/en/fastlane/motorsport/race-cars/bmw-m4-gt3-evo.html)

Critério de ajuste estabelecido antes dos ensaios. A única âncora de ajuste foi a potência aproximada de 416 kW no virabrequim. O teste de curva busca o máximo de `T(rpm) × rpm × 2π/60`, incluindo a rampa de corte no limitador. A curva histórica de torque é multiplicada por `416.000 / 395.055,276 ≈ 1,05302`. O pico no modelo passou de **395,06 para 416,00 kW a 7.500 rpm**. A rotação do pico e a forma da curva continuam estimativas do modelo. A coincidência numérica comprova o ajuste ao alvo, sem constituir uma medição independente. Os ensaios de aceleração, frenagem, dinâmica lateral, superfícies, contatos, volta e pelotão ficam fora do ajuste.

ISO 4138, 7401 e 19364 orientam, respectivamente, os ensaios de regime circular, resposta lateral transiente e comparação entre modelo e veículo medido. As rotinas headless seguem os objetivos de medição. Os resumos públicos das normas têm escopo mais limitado que o procedimento completo. A literatura de Pacejka e a publicação SAE de Salaani fundamentam a interpretação de slip combinado, carga e relaxação. O manual Pirelli GT World Challenge Asia distingue raio de rolamento, raio carregado, pressão e condições de caracterização. Sem a curva de forças do mesmo pneu sob as mesmas cargas, ele serve como referência de contexto. [ISO 4138](https://www.iso.org/standard/81710.html) · [ISO 7401](https://www.iso.org/standard/54144.html) · [ISO 19364](https://www.iso.org/standard/64701.html) · [SAE 2007-01-0816](https://doi.org/10.4271/2007-01-0816) · [Pacejka e Besselink](https://doi.org/10.1080/00423119708969658) · [Pirelli GTWC Asia 2022](https://www.gt-world-challenge-asia.com/documents/team/1023/P_Book%20-%20GT%20World%20Challenge%20Asia%20V2%202022.pdf)

O repositório TUM sob LGPL-3.0 foi inspecionado como referência de simulação. Nenhum ensaio instrumentado público consultado trouxe dados que combinassem o carro, BoP, pneu, carga, geometria e condição ambiental necessários para computar erro de validação. Dados de simuladores comerciais e tempos oficiais de volta foram excluídos. O registro separa a fonte de ajuste das comparações e do conjunto de validação independente, ainda vazio. Material FIA, ISO, publicações e fichas foram citados sem redistribuir seus conteúdos. A implementação usa código próprio. [TUM Roborace Vehicle Simulation](https://github.com/TUMFTM/sim_vehicle_dynamics)

## Inventário de parâmetros e dependências

A coluna de confiança se refere ao uso no GT3 genérico. **Verificado** identifica um dado publicado ou a arquitetura documentada. **Ajustado** indica valor inferido de uma âncora. **Estimado** indica escala ou configuração de engenharia do modelo. **Hipótese** sinaliza ausência de medição equivalente. Os grupos abaixo mantêm seus valores quando a coluna indica `igual`.

| Subsistema | Fase 3.3 | Perfil preliminar 3.4 | Origem, confiança e dependências |
|---|---|---|---|
| Massa e distribuição | 1.300 kg, 47,64% dianteira / 52,36% traseira em repouso | Igual | Estimado. Massa de corrida depende de BoP e combustível. Distribuição é calculada pela posição longitudinal do CG, sem aferição por eixo |
| Geometria e CG | Entre-eixos 2,75 m, CG até os eixos 1,44 / 1,31 m, altura 0,33 m, bitolas 1,67 / 1,65 m | Igual | Entre-eixos em escala verificada entre Porsche e BMW. Posição do CG e bitolas são hipóteses. Afetam carga normal, cinemática e braço de guinada |
| Inércias e contorno | Guinada 1.550 kg·m², roda 1,55 kg·m², caixa 4,80 × 1,95 m | Igual | Estimado em 3.2. Dependem de distribuição de massa e geometria. O modelo plano não contém inércias de arfagem e rolagem |
| Raio efetivo e direção | 0,335 m, esterço máx. 0,46 rad, taxa 2,4 rad/s, resposta 0,10 s | Igual | Escala de roda consistente com pneus GT3, raio de rolamento específico ainda sem medição compatível. Atuador estimado, sem mapa de Ackermann |
| Potência e torque | Pico 395,06 kW. Curva a 1.200/2.600/4.200/5.500/6.500/7.500/8.200 rpm com 275/405/540/585/555/503/390 N·m | 416,00 kW. Curva com 289,58/426,47/568,63/616,02/584,42/529,67/410,68 N·m, aproximadamente | Potência-âncora verificada como especificação aproximada Porsche. Escala ajustada. Forma e rotação permanecem hipóteses |
| Transmissão | RWD, 6 relações 3,10/2,35/1,83/1,47/1,23/1,03, diferencial 3,70, eficiência 0,90 | Igual | RWD e seis marchas verificadas no Porsche. Relações e perdas estimadas. Velocidade por marcha depende de raio, relação, slip e RPM |
| Câmbio e freio-motor | Marcha lenta 1.200 rpm, trocas 7.650 / 3.500 rpm, corte 8.200 rpm com rampa de 400 rpm, interrupção 0,14 s, freio-motor 72 N·m | Igual | Hipóteses de controle do GT3 genérico. O Porsche publica 9.250 rpm máximas para seu motor. O freio-motor depende do acoplamento e multiplicação por marcha |
| Freios | 8.600 N·m, 61% dianteiros, resposta de pressão 35 ms | Igual | Estimado. Depende de sistema hidráulico, pastilha, bias e carga. Varreduras isoladas de torque e bias |
| ABS e TC | ABS acima de 3 m/s, solta a 0,13 e reaplica a 0,08 de slip, taxas 22 e 9 s⁻¹. TC alvo 0,095, ganho 5,5 e escala mínima 0,07 | Igual | Arquitetura publicada para GT3, valores e lógicas internas estimadas. Sensíveis a pneu, eletrônica e aderência |
| Pneus e slip | μ longitudinal 1,38, lateral 1,42. Carga de referência 3.200 N, expoente 0,89. Magic Formula com B/C/E longitudinal 11/1,65/0,30, lateral 9/1,38/0,35. Piso de slip 2 m/s | Igual | Forma baseada em literatura. Coeficientes, inclinação de força em slip nulo e expoente são hipóteses. A rigidez lateral equivalente deriva de `B C μ Fz efetiva` por radiano. As curvas são acopladas pela elipse |
| Transiente e transferência de carga | Relaxação lateral 0,335 m. Fração dianteira de transferência de rolagem 0,55 e filtro de carga 0,075 s | Igual | Escala da roda e balanço de forças. Relaxação, distribuição lateral e filtro são hipóteses. Variam com carga, pneus e suspensão em ensaios reais |
| Aero | Densidade 1,225 kg/m³ assumida, CdA 0,94 m², ClA 1,60 m², fração dianteira 0,43 | Igual | Arrasto e downforce proporcionais a `0,5 ρ v²`. Áreas e balanço são estimativas. Dependem de altura, carroceria e ângulo de asa |
| Superfícies | Fatores secos asfalto/zebra/escape/brita/grama de 1,00/0,86/0,72/0,44/0,34. Fatores adicionais molhados de 0,68/0,56/0,63/0,75/0,49. Crr de 0,014/0,018/0,025/0,100/0,060 | Igual | Hipóteses da Fase 3.2. Interpolação espacial de 0,5 m, aplicação por roda. Lâmina de água, temperatura e granulometria indisponíveis |
| Contatos | 1.300 kg e 1.550 kg·m² no solucionador, restituição carro/barreira 0,10/0,06, atrito 0,38/0,45, folga 2 mm | Igual | Configuração experimental V2. Nenhum coeficiente ajustado por contagem de incidentes |

O perfil preliminar é selecionado explicitamente ao criar a simulação e a configuração é imutável. Os perfis de sensibilidade aceitam apenas parâmetros que conservam a massa, a inércia e as dimensões usadas pelo solucionador. Pneus, integrador, geometria e contatos mantêm suas equações. O jogo continua usando V1. Os benchmarks antigos preservam a configuração experimental anterior como padrão local.

## Ensaios físicos

| Medida | Referência 3.3 | Perfil 3.4 |
|---|---:|---:|
| 0–100 km/h seco com TC | 3,93 s | 3,92 s |
| 0–200 km/h seco com TC | 10,20 s | 9,83 s |
| 0–100 km/h molhado com TC | 6,20 s | 6,22 s |
| 0–200 km/h molhado com TC | 13,05 s | 12,85 s |
| 0–100 km/h seco sem TC | 10,28 s | 11,20 s |
| 0–100 km/h molhado sem TC | 18,05 s | 18,53 s |
| Equilíbrio em reta, seco / molhado | 259,28 / 257,56 km/h | 259,69 / 257,96 km/h |
| Frenagem 100 km/h com ABS, seco / molhado | 28,33 / 40,88 m | 28,33 / 40,88 m |
| Frenagem 180 km/h com ABS, seco / molhado | 84,28 / 120,81 m | 84,28 / 120,81 m |
| Frenagem 180 km/h sem ABS, seco / molhado | 114,62 / 165,89 m | 114,62 / 165,89 m |
| Recuperação de sobresterço, seco / molhado | 0,533 / 0,733 s | 0,533 / 0,733 s |

Mais torque piorou a arrancada com acelerador integral e TC desligado, coerente com o escorregamento acima do pico de tração. No equilíbrio seco, a velocidade é de 72,14 m/s, com motor próximo de 7.923 rpm em sexta e potência resistiva de 234,13 kW. A aceleração média nos últimos 5 s foi zero no ensaio de 100 s. O ponto de equilíbrio depende tanto de arrasto e rolamento quanto da atuação do limitador. Essa velocidade é um resultado do modelo.

A suíte inclui degrau, seno a 0,5 e 1,5 Hz, rampa, raio constante, dupla faixa e frenagem em curva de 14 e 23 m/s, além da dupla faixa a 30 m/s. Inclui transições de material e impactos contra barreira, carros oblíquos e cadeia de três carros nos dois pisos. A resposta sob esterço severo e aderência baixa preserva a possibilidade de perda de trajetória. Os arquivos incluem as séries, hashes, intensidade de impacto e resíduos.

| Parâmetro variado isoladamente | Intervalo de sensibilidade | Resultado nos extremos |
|---|---|---|
| Freio-motor | 54–90 N·m | Após 5 s a partir de 180 km/h, 154,0 → 150,0 km/h |
| Capacidade de freio | 7.740–9.460 N·m | ABS ajusta pressão e mantém distância seca de 180 km/h entre 84,28 e 84,46 m nos três pontos |
| Fração dianteira de freio | 0,57–0,65 | 84,23 → 84,53 m no seco a 180 km/h com ABS. No molhado, 120,89 → 121,09 m |
| CdA | 0,846–1,034 m² | Equilíbrio seco de 260,66 → 258,73 km/h com a relação final e o limitador mantidos |
| ClA | 1,28–1,92 m² | 85,48 → 83,13 m no seco a 180 km/h com ABS. No molhado, 122,75 → 119,20 m |
| μ longitudinal seco | 1,242–1,518 | 93,05 → 77,14 m no seco. No molhado, 133,65 → 110,37 m |
| μ lateral seco | 1,278–1,562 | Desvio na dupla faixa a 30 m/s no molhado de 5,72 → 1,85 m |
| Comprimento de relaxação | 0,24–0,45 m | Atraso de guinada relativo ao esterço no seno de 1,5 Hz, 23 m/s molhado, de 50,99° → 54,24° |

Os intervalos são perturbações locais ao redor de estimativas e ainda carecem de distribuição de incerteza medida. O cenário de 30 m/s no molhado mantém desvio fora do corredor. A fase e a distância de frenagem evidenciam que alta aderência, downforce, relaxação e bias têm efeitos distintos. Nenhum desses parâmetros foi usado para compensar a potência ou ajustar tempos de volta. Para validar o veículo faltam curva dinamométrica em condições de BoP, rake e mapas de CdA/ClA, coastdown por marcha, pesos por roda, inércias, testes instrumentados de frenagem, escorregamento combinado em cargas e temperaturas controladas e protocolos de baixa aderência com profundidade de água conhecida.

### Dinâmica lateral, superfícies e contatos

No degrau a 23 m/s, o tempo para 90% da resposta de guinada permaneceu em 0,350 s no seco e 0,417 s no molhado. No seno molhado a 1,5 Hz, a defasagem entre direção efetiva e guinada foi de 52,36° → 52,40°. Na curva de referência a 23 m/s, o pico de aceleração lateral foi de 8,283 → 8,300 m/s² no seco e de 7,703 → 7,711 m/s² no molhado. Na frenagem em curva a 23 m/s, a utilização da elipse atingiu 1,0 nos dois pisos. A dupla mudança de faixa a 30 m/s permaneceu dentro do limite de 1 m no seco e registrou 119 ticks acima desse limite no molhado em ambos os perfis. É um limite conhecido para o comando roteirizado desse ensaio.

A frenagem a 100 km/h sobre asfalto, asfalto/zebra, escape, brita e grama manteve, respectivamente, 28,33 / 30,37 / 38,50 / 54,23 / 71,95 m no seco e 40,88 / 46,40 / 59,12 / 68,71 / 128,36 m no molhado. A guinada máxima em piso dividido foi de 0,079 rad/s no seco e 0,342 rad/s no molhado. O roteiro de saída cruza zebra, escape e brita nos dois perfis. No seco retorna ao asfalto. No molhado as quatro rodas terminam na grama nos dois perfis. Esses ensaios usam materiais sintéticos e o contraste de aderência expõe a resposta do modelo.

Os seis ensaios intencionais de contato conservaram as métricas físicas. O impacto frontal a cerca de 95 m/s acionou CCD com impulso normal de 130,90 kN·s e penetração residual nula. O impacto oblíquo a cerca de 21,39 m/s gerou 13,78 kN·s e pico de guinada de 3,20 rad/s no seco e 3,18 rad/s no molhado. A cadeia de três carros registrou cinco impactos relevantes em cada piso, com penetração residual máxima de 0,088 mm e variação de energia positiva no solucionador de até 5,83 × 10⁻¹¹ J, na escala de arredondamento.

## Corridas solo e pelotões

Todas as oito voltas solo terminaram com zero contatos, sobreposições, saídas e saltos de projeção. Uma volta headless usa a geometria Quick-grid e serve para comparação interna. A semente solo é 17.

| Circuito | Volta seca, 3.3 → 3.4 (s) | Volta molhada, 3.3 → 3.4 (s) |
|---|---:|---:|
| Monza | 179,31 → 178,86 | 199,00 → 198,82 |
| Mônaco | 163,53 → 163,21 | 186,53 → 186,35 |
| Interlagos | 167,12 → 166,71 | 187,75 → 187,53 |
| Spa | 237,18 → 236,56 | 266,14 → 265,92 |

Os quatro pelotões repetiram grid, piso, sementes e checkpoints de 30, 60, 120, 180 e 300 s da Fase 3.3. Todos os 60 pilotos terminaram uma volta em cada perfil. Houve zero contatos, sobreposições, saídas, saltos de projeção e bloqueios contínuos de 3 s ou mais. Os 12 cenários com critério de condução limpa passaram. O décimo terceiro, de compressão tardia no molhado, tem impactos intencionais.

| Pelotão | Semente | Progresso mín./med. aos 30 s, 3.3 → 3.4 (m) | Chegada primeiro/último, 3.3 → 3.4 (s) | Maior bloqueio, 3.3 → 3.4 (s) | Abortos, 3.3 → 3.4 |
|---|---:|---:|---:|---:|---:|
| Interlagos seco, 10 | 17 | 524,23 / 565,57 → 526,92 / 569,41 | 167,42 / 181,60 → 166,94 / 181,40 | 0,68 → 0,65 | 59 → 57 |
| Monza molhado, 10 | 83 | 670,89 / 675,14 → 669,57 / 682,65 | 198,72 / 216,90 → 198,51 / 215,88 | 0,68 → 0,65 | 64 → 60 |
| Mônaco molhado, 20 | 503 | 228,32 / 332,59 → 236,88 / 340,29 | 185,88 / 225,03 → 185,68 / 223,66 | 1,68 → 1,58 | 169 → 168 |
| Spa seco, 20 | 17 | 363,02 / 458,05 → 362,47 / 461,09 | 236,68 / 267,02 → 236,00 / 265,96 | 1,65 → 1,55 | 199 → 205 |

Ultrapassagens concluídas em cada pelotão denso ficaram em zero, nos dois perfis. Os cenários controlados em reta e curva larga concluíram um passe limpo cada, em 6,2 → 5,9 s e 3,4 → 3,4 s. Dois ensaios adicionais repetiram essas aberturas com um terceiro carro fora do corredor escolhido. Os quatro passes por perfil usaram a mesma configuração entre os participantes, com diferenças apenas no posicionamento e velocidade iniciais dos carros. Eles demonstram execução de uma oportunidade com espaço e aproximação sustentada em um grupo pequeno. A interação de um pelotão denso continua sendo um caso distinto do ponto de vista da evolução dos corredores.

## Diagnóstico de ultrapassagens

Os observadores registram dados por piloto. A 10 Hz, medem distância, velocidade relativa, ganho de ritmo desejado, restrição, propostas, rejeições, corredor, compromisso e conclusão. A 60 Hz, agregam acompanhamento e frenagem defensiva, registram o alcance lateral durante o compromisso e preservam os comandos completos no primeiro segundo do estresse molhado. Auditoria usa cópia dos comandos e consultas preditivas sem realimentação.

Uma oportunidade amostrada é uma avaliação com distância longitudinal entre 8,6 e 48 m, aproximação acima de 1,7 m/s, ganho de ritmo desejado acima de 3 m/s e velocidade acima de 5 m/s, nos estados em que o corredor é consultável. O teste geométrico verifica a trajetória candidata contra rivais previstos e barreiras. Viabilidade acrescenta o envelope aproximado de aderência e frenagem. Contagens podem representar avaliações consecutivas do mesmo piloto e corredor. O teste local de viabilidade dá evidência para investigar uma manobra. A persistência do corredor precisa ser medida para validar uma ultrapassagem.

| Pelotão de referência 3.3 | Aproximação média (m/s) | Avaliações de oportunidade | Corredor geométrico | Viável na previsão | Viável sob bloqueio por densidade | Acompanhamento / frenagem defensiva (s-piloto) |
|---|---:|---:|---:|---:|---:|---:|
| Interlagos | 0,012 | 1.695 | 1.659 | 658 | 247 | 2.431,32 / 751,17 |
| Monza | −0,013 | 1.140 | 1.133 | 612 | 191 | 2.265,57 / 769,28 |
| Mônaco | 0,253 | 5.827 | 5.747 | 2.671 | 1.515 | 5.066,90 / 1.755,73 |
| Spa | 0,066 | 4.508 | 4.422 | 1.882 | 503 | 4.774,30 / 1.487,70 |

| Hipótese | Evidência na configuração de referência |
|---|---|
| Ritmos semelhantes | As velocidades médias de aproximação ficaram perto de zero. Surgem janelas sobrepostas de aproximação, seguidas por pouco ganho sustentado em acompanhamento |
| Conservadorismo | O bloqueio por densidade suprimiu 2.456 avaliações que tinham candidato localmente viável. Houve 218 abortos por conflito e 139 pelo vencimento de 7 s. Todos os 139 já haviam atingido a faixa-alvo com erro inferior a 0,5 m |
| Incompatibilidade física | O envelope rejeitou 3.514 de 4.040 propostas avaliadas e interrompeu 131 compromissos em revalidação. Para verificar a validade dos descartes, falta comparar o limite previsto com aderência e forças executadas ao longo da trajetória |
| Controle da trajetória | Dos 491 compromissos, 361 alcançaram a faixa-alvo e nenhum virou passe em pelotão. Isso restringe o papel do erro lateral. Para os outros 130, o encerramento antecipado, a viabilidade executada e o seguimento lateral ainda precisam ser isolados |

O perfil calibrado registrou 2.598 avaliações viáveis sob bloqueio por densidade, com 490 compromissos e 490 abortos, dos quais 236 por conflito, 121 por envelope, 129 por tempo e quatro no encerramento da volta. Pequenas mudanças no ritmo modificaram a distribuição das decisões. A instrumentação preservou as regras do RacePlanner, inclusive os limiares de segurança.

## Compressão tardia no molhado

| Contato | Instante, 3.3 → 3.4 (s) | Velocidade de aproximação, 3.3 → 3.4 (m/s) | Impulso normal, 3.3 → 3.4 (N·s) |
|---|---:|---:|---:|
| A–B | 0,117664 → 0,117656 | 14,592 → 14,594 | 10.433,29 → 10.434,66 |
| B–C | 0,507775 → 0,507829 | 10,483 → 10,470 | 7.495,48 → 7.486,30 |

A partida põe A parado, B a 16 m/s com 1,80 m de folga e C a 21 m/s com 5,30 m de folga para B. Todos partem centralizados, com quatro rodas no asfalto molhado. O fator do material é 0,68 e o coeficiente longitudinal de referência é 0,9384. O orçamento conservador de desaceleração do planejador é 4,51 m/s². No primeiro tick, o risco foi detectado e ambos os perseguidores comandaram freio integral. A decisão é reavaliada a cada 0,1 s, com controle aplicado a 60 Hz.

No primeiro contato, a frenagem a 16 m/s com ABS requer 14,25 m no ensaio do mesmo modelo, até 0,23 m/s. A folga inicial oferecia 1,80 m. No tick 7, B ainda tinha 15,09 m/s, ABS ativo e 0,015 m de folga. Com pista de 5,4 m, carro de 1,95 m e margem lateral de 0,65 m, o centro pode se afastar até 1,075 m do eixo. A geometria vetou as quatro candidatas avaliadas. A colisão A–B era inevitável por frenagem na condição inicial, e os corredores laterais testados ficaram abaixo do espaço necessário.

No segundo contato, B perde velocidade no primeiro impacto. No tick 30, C tinha 16,44 m/s frente a 5,86 m/s de B, com uma folga de 0,082 m. O ABS e o comando de freio integral já estavam ativos. As condições registradas não demonstram uma alternativa viável para C. A evitabilidade por outra trajetória exigiria uma intervenção fisicamente realizável antes da compressão, ainda sem contrafactual validado. Os dois contatos são relevantes, foram resolvidos com CCD e terminaram com penetração residual nula.

## Desempenho

Intel Core i5-14500, Windows x64 e Node.js 24.11.1. Formação em Monza, semente 17, 100 ticks de aquecimento e 720 ticks medidos por amostra, com três repetições por modo. A física manteve 60 Hz e oito subpassos. As unidades abaixo separam tempo de parede de tempo acumulado pela CPU do processo. Os **61,04 ms/s** citados na Fase 3.3 são de parede. A CPU arquivada era de **63,75 ms/s**, ambos com 20 carros e sem coleta. A referência para efeito do perfil é o baseline executado de novo na mesma sessão de avaliação.

| Carros | Referência atual, parede / CPU (ms/s) | 3.4 sem coleta, parede / CPU (ms/s) | Faixa CPU 3.4 (ms/s) | 3.4 com auditoria, parede / CPU (ms/s) |
|---:|---:|---:|---:|---:|
| 1 | 2,14 / 5,17 | 2,22 / 6,42 | 2,67–6,42 | 2,07 / 3,92 |
| 2 | 4,04 / 5,17 | 4,42 / 3,92 | 3,92–7,83 | 4,37 / 3,92 |
| 4 | 8,62 / 10,33 | 8,70 / 9,17 | 7,83–10,42 | 8,73 / 9,08 |
| 10 | 21,88 / 22,17 | 22,32 / 22,08 | 22,08–22,17 | 22,07 / 23,50 |
| 20 | 46,29 / 43,00 | 46,01 / 44,33 | 43,00–46,83 | 45,36 / 44,25 |

A mediana de parede em 20 carros equivale a 767 µs/tick ou 95,9 µs/subpasso em carga total amortizada. O perfil sem coleta distribuiu 11,97 ms/s em superfícies, 8,65 ms/s em forças, 18,98 ms/s em detecção de colisões, 0 em resolução, 2,16 ms/s em observações, 1,22 ms/s em tráfego, 0,15 ms/s no RacePlanner, 0,28 ms/s no controlador e 0,17 ms/s na instrumentação de corrida. São medianas independentes, medidas em parede. Detecção foi a etapa de maior custo. A formação limpa não acionou a resolução.

A auditoria com contador recebeu 2.400 decisões por amostra de 20 carros. Seu custo ficou na variabilidade das amostras. Esse modo mede consultas e callbacks, sem serialização do relatório detalhado ou escrita em disco. Com coleta de eventos ativada e sem auditoria, a mesma formação apresentou 46,72 ms/s de parede e 44,33 ms/s de CPU. O perfil de contatos reiniciou o fixture molhado 12 vezes e mediu 24 contatos por amostra. Com coleta e auditoria, suas medianas de parede por segundo simulado foram 0,73 ms na detecção, 0,02 ms na resolução e 0,03 ms na instrumentação física. A variação de CPU em amostras leves é alta em relação ao tempo medido. Os resultados são locais e não estabelecem ganho de desempenho frente ao arquivo 3.3.

## Regressões, identidade e evidências

| Verificação | Resultado |
|---|---|
| Physics V1 | 16 oficiais, quatro exploratórios de 300 s e 20 solos. Arquivos antes, depois e histórico byte por byte idênticos, SHA-256 `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` |
| Champions V1 | Replays iguais ao arquivo ao excluir as medições variáveis de CPU e parede. SHA-256 dos resultados Senna `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312` e Verstappen `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60` |
| Suites GT3, treino e física V1 | 51/51 entradas do runner |
| Multiplayer, ML3.5, ML3.6 e lineage | 19/19, 19/19, 11/11 e 35/35. Suítes diretas, sem migrações |
| Build Vite | Seis arquivos idênticos aos da Fase 3.3. SHA-256 do JS `f4d91ee3122197c667ef68f7570b7109dd9869196f49d2a96aa0e07febc45151` |
| Physics V2 | 42 testes herdados e três novos, total 45/45. Resultados físicos do benchmark de mundo sem calibração iguais ao arquivo 3.3 |
| Tráfego V2 de referência | Todos os checkpoints dos 13 cenários idênticos ao arquivo 3.3 quando excluídos os metadados de identidade. As sete simulações herdadas com auditoria reproduziram seus hashes finais |
| Replay V2 calibrado | A 30, 60 e 144 Hz, 480 ticks no ensaio transiente com hash `e4bb4b47ebf921272684319f32e76b3992e7788f7573b9a00ff29b77027c1c0e` e 300 ticks no passe em curva com hash `47227c8a2364d46dd478ce15591bcc308662da0ec5dcedfba7a2876deff44561`, com e sem observadores |
| Repetição física | Duas execuções da matriz antes/depois e da sensibilidade produziram JSON byte por byte idêntico. SHA-256 `775cb1d6418d6df75d295cc17d1158623c97f0dd98c1b5faaa457bfc162959bf` |

O perfil `3.4-gt3-power-anchor-preliminary` tem fingerprint físico `2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db`. A fonte da calibração e os parâmetros efetivamente selecionados entram no hash. O contexto da corrida também incorpora circuito, materiais, piso, controlador, planejador e fontes. O fingerprint físico histórico 3.3 `51af6198ec62656d05d00c48dd38452810796970543879441a8cdc2db20e41c5` está arquivado. A configuração anterior executada com o código 3.4 recebe fingerprint próprio pelas mudanças de fonte, mesmo reproduzindo os resultados. V2 continua experimental, com `supportsTraining: false`. Os contratos ML e a telemetria humana V3 permanecem em seus fluxos existentes.

As evidências estão em `Quick-grid-validation/gt3-phase-3-4`, fora do worktree. `physics.json` e `physics-repeat.json` guardam a matriz física e os testes de sensibilidade. `competition-baseline.json` e `competition-calibrated.json` guardam as decisões, execução, resultados por piloto e os comandos pré-impacto. `traffic-before.json`, `traffic-reference-current.json`, `traffic-calibrated.json` e `solo-calibrated.json` trazem os checkpoints. `cost-*.json` mantém amostras individuais. `snapshot/manifest.json` valida o ponto de partida e `race-render-replay.json` verifica os três agendamentos de renderização.

Exemplos de reprodução na raiz de `Quick-grid-phase-3-4`, com Node.js 24.11.1.

~~~powershell
npm.cmd run benchmark:physics:gt3:calibration
npm.cmd run benchmark:ai:gt3:v2 -- --group=traffic
npm.cmd run benchmark:ai:gt3:v2 -- --group=traffic --calibrated
npm.cmd run benchmark:ai:gt3:v2 -- --group=solo --calibrated
npm.cmd run diagnose:ai:gt3:v2
npm.cmd run diagnose:ai:gt3:v2 -- --calibrated
npm.cmd run benchmark:ai:gt3:v2 -- --group=cost
npm.cmd run benchmark:ai:gt3:v2 -- --group=cost --calibrated
npm.cmd run benchmark:ai:gt3:v2 -- --group=cost --calibrated --planner-audit
npm.cmd run benchmark:ai:gt3:v2 -- --group=cost-contact --calibrated --planner-audit
node --test scripts/test_gt3_physics_v2.js scripts/test_gt3_physics_v2_transients.js scripts/test_gt3_physics_v2_world.js scripts/test_gt3_v2_race.js scripts/test_gt3_v2_calibration.js
~~~

## Arquivos da Fase 3.4

- `src/physics/v2Calibration.js`, `v2Vehicle.js` e `v2World.js` selecionam e aplicam parâmetros experimentais por veículo.
- `src/ai/gt3V2RacePlanner.js` e `scripts/gt3_v2_race.js` observam critérios e execução, e expõem a configuração no benchmark.
- `scripts/gt3_physics_environment.js` versiona o perfil e os parâmetros de sensibilidade.
- `scripts/gt3_physics_v2_trials.js` e `scripts/gt3_physics_v2_world_trials.js` compartilham condições dos ensaios entre perfis.
- `scripts/benchmark_gt3_v2_calibration.js`, `scripts/benchmark_gt3_v2_race.js` e `scripts/diagnose_gt3_v2_competition.js` produzem evidências físicas, de corrida e de desempenho.
- `scripts/test_gt3_v2_calibration.js` e `package.json` fornecem verificações e pontos de execução.
- `docs/gt3_physics_v2_references_3_4.json` e este relatório registram fontes, hipóteses e resultados.

## Veredito

**APROVADO como etapa experimental headless. Calibração PRELIMINAR.** O ajuste de potência tem âncora pública, efetividade medida em ensaio próprio e identidade separada. A fidelidade do veículo real depende de medições independentes, especialmente de curva de torque sob BoP, aderência combinada, frenagem e aerodinâmica. O modelo planar mantém suas limitações em altura dinâmica, pneus, suspensão e água em pista. As pistas e barreiras sintéticas limitam a interpretação de desempenho em circuitos reais.

A capacidade competitiva em pelotão denso segue pendente. Os dados apontam para medir a duração dos corredores, a evolução da vantagem longitudinal e o erro entre trajetória prevista e executada antes de alterar o compromisso ou a regra de densidade. A Fase 3.4 está salva na branch local, sem commit.

