# Quick-grid · Fase 3.9.9 — Estabilidade numérica

**A análise de superfície está concluída. A correção experimental por amostragem no ponto médio foi rejeitada.** O incidente B reproduziu 10,541 m de divergência final entre 32 e 64 subpassos, contra 0,139 m em asfalto uniforme. Uniformizar só a aderência longitudinal reduziu a divergência a 0,151 m. Os contrafactuais de material e de marcha, executados separadamente, ainda deixaram 9,638 m e 13,420 m. A sensibilidade envolve o acoplamento entre a aderência longitudinal variável e a dinâmica discreta. O estágio que domina a amplificação permanece indeterminado.

[Análise de superfícies e cronologia por roda](gt3_physics_v2_surface_interaction_analysis.md) · [Convergência, trocas de marcha e auditoria dimensional](gt3_physics_v2_numerical_convergence.md)

## Protocolo e resultados

A campanha usou 66 execuções para decompor B, 12 para investigar a agenda de marchas e 308 para comparar o protótipo com a implementação histórica nos quatro incidentes e em dez cenários sintéticos, nos dois climas. Os comandos externos permanecem em 60 Hz. O ensaio histórico usa oito subpassos. A resolução de 128 é uma referência offline para comparação de trajetória. O protocolo antecedeu a seleção, com SHA-256 `62a237fa1b838af72265d91803a6eec928c557b90a2fd0f35683cbffd746107f`. O protocolo complementar de marcha, com orçamento de 12 execuções, tem SHA-256 `76e7999c7b8af98737e395112bcfc94fe0550a64dc06407cecac73dcca3df7ef`.

O gate numérico exigia reduzir em 30% o erro médio de trajetória a oito subpassos em B e em cinco cenários independentes, preservar os ensaios uniformes, passar os testes de passividade e convergir entre oito, dezesseis e 32 subpassos. O erro médio a oito subpassos passou de **0,10925 m a 0,11092 m**. O protótipo preservou os testes uniformes, mas a média piorou 1,5% e a sequência de refinamento continuou irregular. Os ensaios passivos mantiveram a energia cinética não crescente. A repetição de B verificou igualdade exata na mesma resolução.

O protótipo de consulta no ponto médio roda exclusivamente nos scripts de ensaio. No navegador de benchmark, só a aba instrumentada recebeu a função de consulta alternativa. A revisão `3.9.9-midpoint-wheel-surface` tem fingerprint `78619c0405e95fc6aa02a904c9ba49b0e0c8589425fd295408a09009d9d8bf7e` e `supportsTraining: false`. A fase não alterou o código da dinâmica histórica, a calibração, as regras de replay, a interface de treino solo ou a validade de volta. [Harness de validação](../scripts/gt3_v2_surface_audit.mjs) · [Protótipo](../scripts/gt3_v2_midpoint_surface.js)

### Incidentes humanos

As janelas partem de estados da captura original e usam a mesma fita de comandos resolvidos. O molhado é um contrafactual, não uma captura humana. D começa fora da pista e tem função forense. Abaixo, cada par representa histórica → ponto médio, a oito subpassos.

| Janela seca | Pico absoluto de deriva (°) | Pico de yaw rate (rad/s) | Velocidade média (km/h) | Desvio lateral RMS (m) | Recuperação (s) | Ticks fora |
|---|---:|---:|---:|---:|---:|---:|
| A | 42,41 → 42,41 | 0,765 → 0,765 | 116,07 → 116,07 | 6,601 → 6,601 | 1,60 → 1,60 | 0 → 0 |
| B | 36,51 → 36,56 | 1,087 → 1,087 | 81,00 → 80,93 | 8,008 → 8,010 | 1,25 → 1,27 | 0 → 0 |
| C | 30,51 → 30,51 | 0,669 → 0,669 | 198,22 → 198,22 | 10,041 → 10,040 | — | 32 → 32 |
| D | 110,32 → 110,20 | 1,058 → 1,057 | 165,91 → 165,91 | 48,502 → 48,502 | — | 158 → 158 |

Um traço na coluna de recuperação indica que a janela terminou sem 18 ticks seguidos com |β| de até 6° depois do pico. No molhado, o pico de B passou de 154,00° a 154,58°, e o total fora em A–C continuou em 492 ticks. Esses picos incluem movimento quase invertido. A mediana seca passou de 36,51° a 36,56°, diante da exigência de redução de 10%. A aderência ainda carece de referência externa rastreável por pneu, superfície e carga. [Referências GT3](gt3_physics_v2_external_calibration_references.md)

## Performance

Chrome visível 159.0.8154.59, viewport 1280 × 720 e três janelas válidas por grupo. Cada janela usou 3 s de aquecimento e 10 s de RAF natural. Os cenários V2 usaram o mesmo grid Legacy de dez carros, mesma renderização e profiling. A coleta de trace e alocações ocorreu em janelas à parte, com uma passagem por configuração. Nenhum trace reportou perda de dados. A referência histórica de 16,7 ms continua aplicável.

| Cenário | RAF p95 agregado (ms) | RAF p95 por janela (ms) | p95 de callback por janela (ms) |
|---|---:|---|---|
| Página vazia | 16,9 | 16,9 / 16,9 / 17,0 | — |
| V1 | 16,8 | 16,8 / 16,8 / 16,8 | 2,8 / 2,9 / 2,9 |
| V2 histórica | 16,8 | 16,8 / 16,8 / 16,8 | 7,9 / 10,7 / 10,4 |
| V2 com ponto médio | 16,8 | 16,8 / 16,8 / 16,8 | 8,9 / 9,6 / 9,5 |

**Gate RAF reprovado nas três janelas da V2 histórica.** O protótipo também ficou acima de 16,7 ms. A página vazia marcou 16,9 ms. O p95 do tick V2 variou de 6,8 a 9,4 ms na histórica e de 8,0 a 8,7 ms no protótipo. O p95 de Canvas foi de aproximadamente 1 ms nos dois casos.

| Trace de 10 s | Main thread (ms) | Layout e pintura (ms) | GC menor / maior · duração (ms) | Alocação amostrada (kB/RAF) |
|---|---:|---:|---|---:|
| Página vazia | 234 | 6 | 0 / 0 · 0,0 | 4 |
| V1 | 1.653 | 340 | 38 / 1 · 23,8 | 255 |
| V2 histórica | 2.352 | 118 | 33 / 1 · 28,1 | 794 |
| V2 com ponto médio | 2.443 | 127 | 18 / 2 · 26,7 | 806 |
| V2 solo em movimento | 1.596 | 122 | 21 / 2 · 44,0 | 88 |
| V2 solo em movimento com captura | 1.137 | 114 | 7 / 2 · 10,8 | 94 |

O relógio de diagnóstico mediu no mundo 205,5 → 211,9 ms para amostragem de piso e 316,8 → 320,2 ms no bloco de forças e avanço de pose. A diferença observada de amostragem é de 6,4 ms na janela inteira e inclui o cálculo extra da pose prevista. O protótipo não abre um novo evento nem subdivide o passo. A CPU mediana de cinco pares alternados em Node, dez carros e mil ticks por lote com física e detecção de superfície, foi de 125 → 125 ms. O tempo de parede foi de 131,8 → 132,7 ms.

A comparação de captura acionou o mesmo solo com cronometragem finita e acelerador mantido. A coleta ativa elevou as alocações amostradas de cerca de 88 para 94 kB por RAF nessa passagem. Houve menos tempo de main thread e GC na janela com captura. Uma passagem por condição descreve a diferença observada, mas é insuficiente para estimar o ganho ou o custo líquido com repetibilidade. O trace mede captura em andamento. A serialização para download ocorre em uma ação posterior, fora dessa janela.

## Regressão e compatibilidade

| Verificação | Resultado |
|---|---|
| Node | 126 testes V2 históricos, 51 complementares, quatro da 3.9.7 e dois do protótipo de ponto médio passaram |
| Estabilidade | 98 ensaios históricos byte a byte iguais à fase 3.9.8 |
| Teclado | Oito fitas verificadas no Chrome em reto e misto, V1 e V2, seco e molhado, com relógio controlado |
| Solo e pelotão | Oito cenários solo e 327 checkpoints exatos, distribuídos em 93 + 93 + 93 + 48 |
| Physics V1 | 40 benchmarks e os replays Senna e Verstappen com resultados exatos |
| Captura original | 7.538 ticks e 1.256 amostras exatas. SHA-256 final do estado `c431724c8ccca9eede4569b21ab04a16c052ef11c1e4f8f2967df540509c95e7` |
| Cronometragem e validade | Gates finitos preservaram a física e impediram chegada sobre a grama. Captura finita arquivada com 143 ticks e 23 amostras passou |
| Replays e persistência | Reprodução após reload, recordes seco/molhado, determinismo, matriz de navegador e rollback passaram |
| Contratos | ML22, inventário ML3, contrato ML3.5 e captura ML3.6 passaram |
| Produção e multiplayer | Preview isolado em V1 e testes online aprovados |
| Build e Git | Seis arquivos idênticos aos da 3.9.8. `git diff --check` aprovado |

Checkout `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`. As pontas locais `main` e `origin/main` estão em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. As alterações pendentes anteriores foram preservadas. Os artefatos novos estão em `.harness/logs/phase-3-9-9/`, ignorado pelo Git. Os resultados definitivos de marcha estão em `gear-diagnostic-verified.json.gz` e de validação em `validation-final.json.gz`.

## Encerramento

| Estado | Decisão |
|---|---|
| `SURFACE_INTERACTION_ANALYSIS` | `COMPLETE` |
| `NUMERICAL_ROOT_CAUSE` | `PARTIAL` |
| `NUMERICAL_CONVERGENCE` | `FAIL` |
| `NUMERICAL_CORRECTION` | `REJECTED` |
| `HUMAN_DRIVING_RECOVERY` | `INCOMPLETE` |
| `GT3_EXTERNAL_CALIBRATION` | `PRELIMINARY` |
| `HUMAN_ACCEPTANCE` | `FAIL_PENDING_RETEST` |
| `READY_FOR_PROMOTION_REVIEW` | `NO` |
| `V2_DEFAULT` | `FALSE` |

A decisão é preservar a integração histórica e manter a V1 como padrão. Uma próxima investigação precisa isolar o acoplamento entre slip longitudinal, controles de torque e mudança de estado da transmissão em uma transição de material controlada. A fase termina com a evidência obtida, sem abrir nova calibração ou candidata humana.
