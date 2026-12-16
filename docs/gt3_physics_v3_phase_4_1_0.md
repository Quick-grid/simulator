# Quick-grid · Fase 4.1.0 — Pneus, aderência combinada e estabilidade assimétrica

**A V3 preservou a convergência e os invariantes do contato. A qualificação física segue parcial.** Os dois episódios molhados foram reproduzidos exatamente. O primeiro começa com saturação traseira sob torque. O segundo começa com diferença de força longitudinal entre os lados, antes da rotação ampla. Um limitador explícito de pedal reduziu a deriva nos episódios-alvo, mas degradou capacidade de parada e introduziu uma rotação em uma validação seca. A sonda foi rejeitada.

[Auditoria do contato e curvas de força](gt3_physics_v3_tire_dynamics.md) · [Aceleração em curva](gt3_physics_v3_combined_grip_validation.md) · [Frenagem split-µ](gt3_physics_v3_split_mu_validation.md)

## Inspeção e protocolo

A campanha partiu do ADR, do núcleo e do contrato de 4.0.0, de suas 170 simulações, da investigação V2 de superfície e da captura humana arquivada. O baseline V3 foi confirmado pelo fingerprint `3180c68b2b4fc62454613099e274ee903f86d8915726e4de6c84bee893bfd762`. As quatro reproduções de `power-turn` e `split-brake` coincidiram com todos os 240 ticks por clima, comandos e estado final. [Fundação V3](gt3_physics_v3_phase_4_0_0.md) · [Método numérico anterior](gt3_physics_v2_numerical_convergence.md) · [Interação de superfícies](gt3_physics_v2_surface_interaction_analysis.md) · [Referências GT3](gt3_physics_v2_external_calibration_references.md)

O protocolo fixou hipóteses, 520 execuções dinâmicas como teto por campanha, tolerâncias, 60 Hz e comparações a 4, 8, 16 e 32 subpassos. A validação final somou 358 execuções da matriz e 144 de convergência. Antes dela, a passagem diagnóstica de 256 execuções comparou a base e ablações isoladas. Reexecutou-se também a campanha histórica de 170 simulações da fundação, com artefato idêntico após descompressão. A avaliação da sonda requeria redução mínima de 30% no pico de deriva dos dois episódios molhados, parada em até 110% da distância histórica, velocidade final em curva de pelo menos 95% e ausência de nova rotação ou de perda de capacidade de parar no conjunto reservado. O protocolo tem SHA-256 `4bab420ee8f0ee839907f5c3f28079e80b6a584941e6bd06f9c3e48a859c871c`.

## Diagnóstico e revisão experimental

| Episódio molhado | Original | Sonda de reserva |
|---|---:|---:|
| Aceleração em curva, pico de deriva | 179,17° | 14,40° |
| Aceleração em curva, guinada máxima | 3,58 rad/s | 0,71 rad/s |
| Aceleração em curva, velocidade final | 19,05 km/h | 45,49 km/h |
| Frenagem assimétrica, pico de deriva | 144,23° | 0,07° |
| Frenagem assimétrica, distância de parada | 43,28 m | Sem parada em 4 s |
| Frenagem assimétrica, velocidade final | 0,002 km/h | 32,90 km/h |

Na aceleração em curva, a saturação traseira ocorreu em 1,617 s, cerca de 0,30 s antes do limiar de deriva de 15°. A demanda menor de acelerador suprimiu a rotação. Na frenagem split-µ, as forças desiguais já produziam momento de guinada no início da manobra. A deriva passou de 15° em 1,183 s. O primeiro bloqueio pelo critério pós-contato ocorreu em 1,821 s. A uniformização de superfície eliminou a guinada no contrafactual. A memória de carga modulou ambas as perdas, com efeitos diferentes entre aceleração e frenagem.

A sonda limita um comando comum de acelerador ou freio a partir da reserva longitudinal da última observação. Preserva os coeficientes e o integrador. Em frenagem, o menor limite individual governa o pedal, o que reduz a capacidade de aproveitar o lado mais aderente. Em curva seca a 42 m/s, com µ relativo 0,62 no lado fraco e pedal 0,65, a sonda levou o pico de deriva de 58,12° a 178,86° e a parada de 64,84 a 92,17 m. A queda da mediana de deriva em toda a matriz não compensa os novos casos sem parada e a rotação no conjunto reservado. [Código da sonda](../scripts/gt3_v3_grip_reserve.js)

O protótipo é identificado por `4.1.0-grip-reserve-probe-1`, calibração `grip-reserve-diagnostic-1`, lineage `quick-grid/experimental/v3/diagnostics` e fingerprint `4fdd7de78cee9be6d2e7ae2212d9fb5c3753191f8d3e1d933b6ecc6914a8862c`. Node e Chrome verificaram a fonte servida e a identidade do núcleo pai. A sonda tem `supportsTraining: false` e só existe nos scripts de ensaio. O rollback consiste em selecionar a fita sem o controle externo no harness. O ponto de entrada público permanece histórico e nenhum arquivo de V1, V2 ou do núcleo V3 4.0.0 foi alterado.

## Convergência e determinismo

| Média RMS de posição contra 32 subpassos | 4 | 8 | 16 |
|---|---:|---:|---:|
| V3 original | 0,07047 m | 0,03006 m | 0,00999 m |
| V3 com sonda | 0,07295 m | 0,03113 m | 0,01035 m |

Ambas passaram o critério de redução monotônica e o limite individual original de 1 m a quatro subpassos. A sonda mantém a convergência, com aumento de cerca de 3,5% no RMS a quatro. Os dados incluem erros de orientação, velocidades longitudinal e lateral, guinada, força, impulso, energia e contagem de diferenças de material por tick. Os sete testes V3 passaram. Esse resultado mede a consistência da solução discreta, independentemente da reprovação de dirigibilidade. [Harness](../scripts/gt3_v3_grip_audit.mjs)

O Node 24.11.1 e o Chrome 159.0.8154.59 repetiram exatamente dentro de cada ambiente, na fita histórica e com a sonda ativa. Na fita molhada de reversão, a primeira diferença observada foi o ângulo de slip da traseira esquerda no tick 31, na ordem de 10⁻²⁰ rad. O primeiro campo do estado divergente foi `vy` no tick 42, em cerca de 5,6 × 10⁻¹⁷ m/s. O maior afastamento de posição foi 1,11 × 10⁻¹⁶ m. Em plena aceleração com a sonda, a primeira divergência de estado apareceu no tick 64 em guinada, rotação de roda e aceleração filtrada. Os seis argumentos pontuais testados em `sin`, `cos`, `expm1`, `hypot`, potência e `atan2` deram resultados iguais naquela sonda matemática. A primeira diferença localizada na observação coincide com a saída do cálculo de `atan2`, mas o teste não isolou a primeira operação interna divergente. A comparação usa números e serialização integrais, sem arredondamento.

O contrato V2 distingue reprodução exata dentro do ambiente de comparação física com tolerância entre ambientes. A V3 experimental não participa de persistência, multiplayer ou replays do jogo. Portanto, igualdade bit a bit entre Node e Chrome não é requisito da fase. A diferença medida está registrada para uma eventual revisão de contrato. [Auditoria Node/Chrome](../scripts/gt3_v3_grip_runtime.mjs) · [Contrato histórico V2](../src/lab/replayContract.js)

## Performance

O benchmark replica 1, 10 e 20 carros, consulta de superfície e quatro subpassos da fundação, com três janelas de 600 ticks após aquecimento de 300. Mede o núcleo original sem observação, o núcleo original com a mesma telemetria da sonda e o núcleo com sonda. Os perfis de alocação e os relógios de consulta de piso e do controlador são feitos à parte. O gate RAF integrado de 16,7 ms continua pendente para a V3.

| Carros | Original p50 / p95 (ms) | Original observado p50 / p95 (ms) | Sonda p50 / p95 (ms) |
|---:|---:|---:|---:|
| 1 | 0,0147 / 0,0377 | 0,0176 / 0,0312 | 0,0178 / 0,0336 |
| 10 | 0,1406 / 0,4190 | 0,1602 / 0,4009 | 0,1655 / 0,4566 |
| 20 | 0,2734 / 1,1221 | 0,2994 / 0,8470 | 0,2997 / 0,8154 |

Com dez carros, a mediana equivale a 3,51, 4,01 e 4,14 µs por veículo-subpasso, respectivamente. A janela instrumentada de 600 ticks registrou 96 mil consultas de superfície por condição, com 65,76 ms de consulta e adaptação no original e 78,42 ms com a sonda. As 6.000 chamadas instrumentadas do controlador consumiram 3,79 ms. A estimativa amostral foi de 292, 379 e 376 kB alocados por tick. Todos os grupos usaram o mesmo adaptador de pista e os mesmos comandos. Os percentis variaram entre janelas, e o p95 absoluto do original diferiu do publicado em 4.0.0, que foi 0,113 ms com dez carros. A comparação contemporânea sustenta o orçamento offline de 1 ms para dez e 4 ms para vinte carros. Esses números excluem renderização, render loop, IA e tráfego. [Benchmark](../scripts/gt3_v3_grip_benchmark.mjs)

## Regressão e Git

| Verificação | Evidência |
|---|---|
| Node | 126 testes V2, 51 complementares, quatro da recalibração histórica, sete V3 e repetição das 170 simulações da fundação |
| Ensaios históricos | 98 ensaios controlados, oito cenários solo e 327 checkpoints de pelotão exatos em relação à fase 4.0.0 |
| V1 e teclas | 40 benchmarks históricos V1 exatos, oito fitas Chrome em relógio controlado e replays Senna e Verstappen exatos |
| Captura humana | 7.538 ticks e 1.256 amostras. Hash final `c431724c8ccca9eede4569b21ab04a16c052ef11c1e4f8f2967df540509c95e7` |
| Replay, cronometragem, persistência | Ambiente histórico, chegada finita, validade, reload, recordes por clima, matriz funcional e rollback reproduzidos |
| Contratos, produção e multiplayer | ML22, ML3, lineage, preview V1 e 19 testes online aprovados |
| Build e Git | Seis arquivos de distribuição byte a byte iguais à fase 4.0.0. `git diff --check` aprovado |

Branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`, pontas locais `main` e `origin/main` em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. Alterações pendentes históricas e evidências anteriores preservadas no checkout `simulator/`. As evidências novas ficam em `.harness/logs/phase-4-1-0/`, com dados finais em `validation-final.json.gz`, `qualification.json`, `runtime-verified.json`, `cost.json` e `verification-summary.json`.

## Encerramento

| Estado | Resultado |
|---|---|
| `V3_TIRE_MODEL_VALIDATION` | `PARTIAL` |
| `V3_COMBINED_GRIP` | `FAIL` para qualificação |
| `V3_CORNER_ACCELERATION` | `FAIL` para qualificação |
| `V3_SPLIT_MU_BRAKING` | `FAIL` |
| `V3_NUMERICAL_VALIDATION` | `PASS` |
| `V3_RUNTIME_DETERMINISM` | `PASS` |
| `V3_CROSS_RUNTIME_DETERMINISM` | `NOT_REQUIRED`, igualdade exata não observada |
| `V3_PHYSICAL_VALIDATION` | `PARTIAL` |
| `V3_HUMAN_ACCEPTANCE` | `NOT_TESTED` |
| `V3_PRODUCTION_READY` | `FALSE` |
| `READY_FOR_PROMOTION_REVIEW` | `NO` |
| `DEFAULT_PHYSICS` | `V1` |

A fase 4.2 deve ensaiar ABS por roda e limitação de torque separadamente, com balanço de carga, margem lateral e distância de parada como resultados simultâneos. O teste de pneu pode acrescentar resposta transiente medida ou curvas de referência por carga antes de trocar a lei de contato. O resultado desta fase preserva as revisões e encerra a investigação sem iniciar outra etapa.
