# Quick-grid · Fase 3.9.8 — Auditoria estrutural da Physics V2

**Resultado.** A auditoria identificou dois mecanismos estruturais distintos. A passividade lateral pode suprimir a força durante a reversão do fluxo. O limite de impulso em baixa velocidade altera a força efetiva conforme o subpasso, e a ramificação seca B mostrou alta sensibilidade mesmo entre 32 e 64 subpassos. O protótipo isolado eliminou a supressão observada sem recuperar a dirigibilidade. A V2 histórica permanece no DEV, a V1 é o padrão e esta fase não oferece nova candidata humana.

| Estado | Resultado |
|---|---|
| `PHYSICS_ARCHITECTURE_AUDIT` | `COMPLETE` |
| `STRUCTURAL_LIMITATION` | `IDENTIFIED` |
| `EXPERIMENTAL_MODEL` | `REJECTED` |
| `GT3_EXTERNAL_CALIBRATION` | `PRELIMINARY` |
| `HUMAN_DRIVING_RECOVERY` | `INCOMPLETE` |
| `HUMAN_ACCEPTANCE` | `FAIL_PENDING_RETEST` |
| `READY_FOR_PROMOTION_REVIEW` | `NO` |
| `V2_DEFAULT` | `FALSE` |

[Arquitetura, diagramas e equações](gt3_physics_v2_architecture_audit.md) · [Modelos, fontes técnicas e decisão A–E](gt3_physics_v2_model_comparison.md)

## Protocolo

A inspeção reconciliou as fases 3.9.2 a 3.9.7, a avaliação inicial, a captura original, as referências GT3, os 22 experimentos paramétricos e os contratos de replay, telemetria e lineage. Os testes 3.9.7 estabeleceram que o TC 0,078 melhorava apenas um episódio e alterações de rigidez podiam trocar a melhora de um episódio pelo agravamento de outro. A fase utilizou a calibração histórica, em vez de acumular ajustes de parâmetros. [Avaliação inicial](gt3_physics_v2_human_acceptance_initial.md) · [Reprodução e contrafactuais 3.9.6](gt3_physics_v2_phase_3_9_6.md) · [Campanha paramétrica 3.9.7](gt3_physics_v2_phase_3_9_7.md)

O protocolo congelou uma hipótese estrutural, cinco resoluções históricas diagnósticas, quatro janelas com verificações de identidade, três trechos de validação independente e um orçamento finito de performance. O gate físico exigia redução mínima de 10% na mediana do pico seco de |β|, aumento máximo de 5° por episódio, velocidade média mínima de 95% da referência, ausência de aumento em saídas e piora média limitada a 5% no pico molhado. Para validação em malha fechada, velocidade média mínima de 95%, desvio RMS de até 110%, contagem limpa igual ou superior e nenhum tick adicional fora da pista. A recuperação podia aumentar até 0,15 s. Os limites de aceleração e parada eram 5%, o de terminal 3%, o de CPU mediana 10% e o de RAF p95 16,7 ms. O protocolo está em `.harness/logs/phase-3-9-8/protocol.json`, SHA-256 `a5d1001ab10dffd5c3b2ba761fd8dd2a099db06933764fbca1b67f410a72573a`.

## Pneus, energia e estabilidade

A força nominal lateral seca com 3,2 kN de carga atingiu 4,544 kN a aproximadamente 17° e caiu suavemente até 4,377 kN a 36°. A força longitudinal pura atingiu 4,415 kN em κ de aproximadamente 0,14. Em 16° com κ igual a 0,10, a força lateral foi 3,266 kN no seco e 2,221 kN no molhado. São medidas da grade interna, sem coeficientes de fabricante. Com a carga de 1,6 a 6,4 kN, o pico seco por unidade de carga cai de 1,53 para 1,32. A simetria por sinal passou e a utilização combinada ficou em até 1 + 4,5 × 10⁻¹⁶. Os dois eixos compartilham as curvas normalizadas. As curvas sob cargas estáticas separam a dianteira, com 3,036 kN por roda, e a traseira, com 3,338 kN por roda. A transição nominal gradual segue o comportamento qualitativo de modelos com saturação. Sua curva quantitativa por eixo requer dados do mesmo pneu e setup. [Chalmers, modelos e sensibilidade de pneus](https://research.chalmers.se/publication/520229/file/520229_Fulltext.pdf#page=142) · [Pacejka e Bakker](https://www.tandfonline.com/doi/abs/10.1080/00423119208969994)

![Forças puras por eixo e superfícies de força lateral combinada](gt3_physics_v2_phase_3_9_8_tires.png)

Os testes exercitaram círculo de 80 m, degrau, seno, reversão, retirada de acelerador, sobresterço sob torque, trail braking, contraesterço e duas condições passivas de velocidade baixa e deriva grande. São experimentos do simulador inspirados em métodos de resposta circular e transitória, com comandos e condições publicados no harness. O degrau atingiu 90% do pico de taxa de guinada em 0,38 s no seco e 0,43 s no molhado. No círculo seco, a referência sustentou raio médio de 80,35 m e 0,649 g. No molhado, sustentou 80,41 m e 0,471 g. A força disponível em cada roda depende do eixo, da distribuição de carga, do slip longitudinal e da resposta transitória. A recuperação do contraesterço seco de 0,083 s e molhado de 0,100 s ficou igual no protótipo. [ISO 4138](https://committee.iso.org/standard/81710.html?browse=ics) · [Harness](../scripts/gt3_v2_architecture_audit.mjs)

Em todas as resoluções verificadas, os ensaios passivos mediram incremento positivo de energia cinética igual a zero com acelerador, freio e freio-motor desligados. A carga total e a força reconstruída fecharam a aproximadamente 10⁻¹¹ N por subpasso. Esse resultado vale para as manobras auditadas. O modelo dissipa a memória lateral na reversão e o teto de impulso pode reduzir força abaixo do alvo nominal. A energia interna do pneu permanece fora do estado físico. Em manobras ativas, o motor adiciona trabalho e o freio o retira, por isso a energia cinética isolada não identifica geração artificial.

## Sensibilidade numérica

Os 60 Hz de comandos e o instante de cada comando ficaram fixos. A V2 aceita quatro, oito e dezesseis subpassos pela interface existente. O harness usou 32 e 64 por construção do tick diagnóstico, sem alterar a revisão histórica. A referência de 64 subpassos é a mais fina desta campanha, sem equivalência presumida com a solução contínua.

| Ensaio em pista seca | 4 | 8 histórico | 16 | 32 | 64 |
|---|---:|---:|---:|---:|---:|
| A · pico de deriva | 93,71° | 42,41° | 42,05° | 41,88° | 41,79° |
| B · pico de deriva | 42,88° | 36,51° | 34,41° | 35,24° | 43,47° |
| C · pico de deriva | 31,26° | 30,51° | 30,16° | 29,97° | 29,89° |
| B · distância da pose final à de 64 passos | 2,14 m | 6,06 m | 13,92 m | 10,54 m | 0 m |
| Degrau · distância da pose final à de 64 passos | 0,24 m | 0,11 m | 0,048 m | 0,016 m | 0 m |
| Sobresterço sob torque · pico | 34,32° | 5,07° | 5,09° | 5,10° | 5,11° |

O degrau, o círculo e a reversão convergiram nas métricas testadas. Quatro subpassos podem mudar o regime em A e no sobresterço sob torque. A, C e D mostram redução do desvio de posição com refinamento a partir de oito. B permanece sensível e não oferece convergência monotônica neste intervalo. B ficou dentro da pista e acionou o teto de força em 87 ticks com oito subpassos. Entre os ticks 4.896 e 4.968, houve pelo menos um pneu com atrito reduzido em cada amostra, por zebra ou pela faixa de transição.

Ao fixar o material em asfalto uniforme na mesma fita e posição inicial de B, o pico de deriva foi de 26,79°, 25,02° e 25,04° com 8, 32 e 64 subpassos. Entre 32 e 64, a diferença de pose final caiu de 10,54 m com as superfícies da pista para **0,14 m** com asfalto uniforme. A interação entre piso e tamanho do passo é observável. O teste altera aderência e rolamento juntos e não isola qual teto de impulso ou estágio contribui mais. No molhado contrafactual, os picos A e B continuaram acima de 140° mesmo nos passos finos.

![Convergência das ramificações e comparação do contraesterço](gt3_physics_v2_phase_3_9_8_dynamics.png)

## Protótipo e qualificação

`3.9.8-passive-lateral-reversal` projeta para zero apenas o estado lateral que produziria força na direção do fluxo da roda. Em seguida, o mesmo subpasso histórico reconstrói o slip e aplica os mesmos tetos, potência, aero, freios e controles. A política é uma aproximação passiva sem reservatório elástico e sem parâmetros novos. Reside num módulo de scripts com `supportsTraining: false`. O ensaio Chrome interceptou a resposta de um módulo apenas na aba de teste. O fingerprint do protótipo é `6190d01aca9a49024ed9862b72d34e4266b60166a863543c14e6aabe92260b29`, derivado de identidade, SHA-256 do módulo, calibração histórica e modo de stepping. A repetição do contraesterço produziu estados e amostras exatamente iguais em cada variante e condição. [Código do protótipo](../scripts/gt3_v2_passive_reversal.js)

| Episódio seco | Pico absoluto de β | Pico de guinada (rad/s) | Desvio RMS (m) | Velocidade média (km/h) | Ticks fora | Ticks com supressão lateral observada |
|---|---:|---:|---:|---:|---:|---:|
| A | 42,411° → 42,411° | 0,765 → 0,765 | 6,60 → 6,60 | 116,07 → 116,07 | 0 → 0 | 3 → 0 |
| B | 36,512° → 36,512° | 1,087 → 1,087 | 8,01 → 8,01 | 81,00 → 81,01 | 0 → 0 | 9 → 0 |
| C | 30,514° → 30,514° | 0,669 → 0,669 | 10,04 → 10,04 | 198,22 → 198,22 | 32 → 32 | 2 → 0 |

Os resultados são histórica → protótipo. Supressão significa pelo menos um subpasso com força lateral nominal superior a 50 N zerada por sinal incorreto. A saturação, a perda de velocidade e o tempo de recuperação foram equivalentes nos três episódios. A mediana seca ficou em 36,512°. A e B recuperaram a 1,60 e 1,25 s. C não recuperou na janela. D já começa fora e serve a diagnóstico forense. O molhado contrafactual manteve 492 ticks fora nos episódios A–C. Nos 12 ensaios independentes de Interlagos com analógico e Precision, quatro foram completados limpos em cada modelo. A fita molhada de teclado em C8/Pinheirinho acrescentou um tick fora. A Junção molhada teve redução de 355 para 343 ticks fora, ainda com perda importante de controle. Dois trechos têm altas exigências de curvatura para o controlador disponível. As métricas emparelhadas descrevem esse controlador.

A correção removeu o mecanismo testado, com efeito pequeno na dinâmica de interesse. Esse resultado descarta a supressão durante reversão como explicação dominante da captura. A incerteza numérica de B e a pista simplificada permanecem relevantes. A decisão para o uso humano é E, preservação da implementação, depois de testar e rejeitar A. Nenhum resultado justifica começar pela troca integral do modelo.

## Envelope GT3 e pista

| Medida do modelo | Valor histórico e experimental |
|---|---|
| Massa e inércia de guinada | 1.300 kg, 1.550 kg·m², CG a 0,33 m, entre-eixos de 2,75 m, massa estática 47,6% dianteira |
| Motor | 416 kW a 7.500 rpm, pico interpolado de torque de 616 N·m a 5.500 rpm |
| Terminal em reta plana | 259,69 km/h no seco e 257,96 km/h no molhado |
| 100–200 km/h | 5,92 s no seco e 6,63 s no molhado |
| Parada desde 160 km/h | 68,26 m no seco e 97,81 m no molhado |
| Aero a 200 km/h | 3,025 kN de carga, 1,777 kN de arrasto, 43% da carga aerodinâmica à frente |

A referência Porsche de 416 kW e cerca de 1.265 kg depende do BoP. Os valores de inércia, balanço aero, carga combinada e rigidez por eixo são hipóteses da V2. Interlagos tem diferença de extensão de 0,066% entre V2 e WEC, com limitações adicionais de relevo, largura e cambagem na V2. Os tempos de LMGT3 do WEC dão contexto de ritmo de um evento e as referências Cup e de rua pertencem a categorias distintas. A comparação por curva exige um perfil externo sincronizado por distância e condições comparáveis, sem impor velocidades-alvo à física. [Porsche Motorsport](https://racing.porsche.com/en-GB/cars/911-gt3-r-2026) · [WEC · Interlagos](https://www.fiawec.com/en/news/how-to-watch-the-2026-rolex-6-hours-of-sao-paulo-preview-and-guide/13675) · [Referências consolidadas](gt3_physics_v2_external_calibration_references.md)

## Performance

Em Chrome 159 visível, 1280 × 720, a coleta canônica teve três janelas naturais válidas por condição, com aquecimento de 3 s, janela de 10 s, ordem variada e até uma recuperação por janela. A comparação usa 10 carros nos cenários de jogo e o mesmo grid de 10 bots Legacy nos dois cenários V2. As medições de RAF e de CPU sob diagnóstico são passagens distintas.

| Configuração | RAF p95 agregado | RAF p95 por janela (ms) | Trabalho do callback p95 por janela (ms) |
|---|---:|---|---|
| Página vazia | 18,2 ms | 18,2 / 18,2 / 18,2 | — |
| V1 | 18,3 ms | 18,2 / 18,4 / 18,3 | 1,5 / 1,5 / 1,5 |
| V2 histórica | 18,2 ms | 18,2 / 18,2 / 18,2 | 3,7 / 5,8 / 4,9 |
| V2 com protótipo | 18,2 ms | 18,2 / 18,1 / 18,2 | 5,8 / 3,9 / 5,5 |

O gate histórico de **16,7 ms** reprovou. A página vazia já registrou 18,2 ms, e o p95 de execução dos callbacks ficou abaixo de um período de vídeo em todos os grids desta coleta. A V2 histórica registrou p95 do tick de 3,2–5,3 ms e do Canvas de 0,5–0,6 ms. O protótipo registrou 3,5–5,2 ms no tick e 0,5–0,6 ms no Canvas.

| Trace diagnóstico de 10 s | Main thread ocupada (ms) | Layout e pintura (ms) | GC menor/maior e duração total | Alocação amostrada por RAF (kB) |
|---|---:|---:|---|---:|
| Página vazia | 161 | 4 | 0 / 0 · 0 ms | 3 |
| V1 | 1.152 | 266 | 40 / 2 · 18,0 ms | 271 |
| V2 histórica com profiling | 1.316 | 71 | 35 / 1 · 19,5 ms | 831 |
| Protótipo com profiling | 1.310 | 72 | 17 / 2 · 15,4 ms | 852 |
| V2 histórica sem profiling detalhado | 1.179 | 57 | 15 / 2 · 13,8 ms | 804 |

A amostragem inclui objetos coletados durante a janela e cobre uma medição por condição. Main thread, layout, pintura e GC podem compartilhar intervalos. O p95 do trabalho por frame com profiling detalhado foi 4,1 ms versus 3,7 ms sem ele na passagem diagnóstica histórica. Na medição de forças do mundo, a V2 histórica acumulou 165 ms e o protótipo 173 ms na janela. Em Node, cinco pares alternados de 1.800 ticks para dez carros sem renderização, IA ou colisão mediram mediana de CPU de 157 → 156 ms e tempo decorrido de 150 → 151 ms. O limite interno de custo incremental passou nesse ensaio. O gate RAF, a mediana seca e o limite de saídas em validação independente reprovaram na matriz de qualificação. [Chrome DevTools · referência de performance](https://developer.chrome.com/docs/devtools/performance/reference) · [Chrome DevTools · amostragem de alocações](https://developer.chrome.com/docs/devtools/memory)

## Regressão e compatibilidade

| Verificação | Resultado |
|---|---|
| Testes Node | 126 V2, 51 verificações complementares, quatro de calibração 3.9.7 e dois testes novos do protótipo passaram |
| 98 ensaios de estabilidade históricos | Artefato byte a byte igual à 3.9.7, SHA-256 `e2eff8b3bc6cf6d6faf15d3e607f5208ae981035b3ba5979983d50cb649c793d` |
| Teclado | Oito fitas em Chrome com eventos confiáveis e tempo de teste controlado, reto e misto, seco e molhado, V1 e V2 |
| Oito cenários solo e pelotão | Oito hashes de pilotos solo e 327 checkpoints de pelotão exatos, 93 + 93 + 93 + 48 nas quatro políticas |
| V1 | 40 benchmarks iguais, replays Senna e Verstappen com os mesmos hashes |
| Captura humana | SHA-256 original `d7462d507c03097ba7fd7b61aa3d39a347bbe03e5bdc8206cce1b419893c4c66`, 7.538 ticks e 1.256 amostras exatas |
| Cronometragem, validade e replay | A recomputação finita manteve a física e impediu a chegada sobre a grama. Replay finito de 143 ticks/23 amostras, matriz funcional e determinismo em navegador aprovados |
| Persistência, recordes e rollback | Chrome e núcleo aprovados, incluindo reload, separação entre seco e molhado e V1 como rollback |
| Contratos e lineage | ML22, inventário ML3, contratos ML3.5 e captura ML3.6 aprovados |
| Produção e multiplayer | Preview V1 aprovado, 19 testes online passaram |
| Build | Seis arquivos byte a byte iguais à fase 3.9.7 |
| Git | `git diff --check` aprovado |

Checkout ativo `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`. Referências locais `main` e `origin/main` em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. Alterações anteriores preservadas. Evidências novas em `.harness/logs/phase-3-9-8/`, ignorado pelo Git. Os novos scripts são de diagnóstico e a fase não cria uma nova build utilizável pelo jogador.

## Decisão e próximos dados

A revisão experimental ficou fora da avaliação humana. Os bloqueadores são o ganho insuficiente nos incidentes, a sensibilidade numérica localizada, a falta de referência GT3 por pneu e pista e o RAF acima do gate. A opção V2 histórica e a captura de incidentes continuam acessíveis no DEV para uma investigação específica. [DEV local](http://127.0.0.1:5192/#race)

O próximo teste técnico é separar aderência, rolamento e largura da transição de zebra no episódio B. Com o mesmo cruzamento previsto, compare a ordem de ativação dos caps e a transferência transitória antes da divergência da trajetória. Um futuro reteste humano fica condicionado à qualificação de uma alternativa ou a uma pergunta diagnóstica específica sobre comandos e resposta.
