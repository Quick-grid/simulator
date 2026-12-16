# Physics V2 · Convergência numérica e trocas de marcha

O refinamento de 4 a 128 subpassos não produziu uma progressão estável de erro no incidente B. A troca de marcha reagiu ao tamanho do passo, mas alinhar o calendário de marchas deslocou o início da divergência sem eliminar a sua amplificação. A única correção experimental testada, consulta ao material no ponto médio previsto, reprovou nos critérios numéricos.

## Escalas e balanços

O comando permanece fixo durante cada tick de 1/60 s. O mundo resolve `Δt = 1/(60N)` e amostra as quatro posições de roda antes de aplicar as forças. No subpasso, o veículo estima carga a partir da aceleração filtrada, atualiza a direção e o freio, resolve motor e caixa, calcula fluxo e força de contato e atualiza velocidades. A posição e o rumo avançam com as velocidades atualizadas. O mundo pode subdividir o deslocamento de pose para localizar colisões depois desse cálculo. As janelas comparadas não têm colisores de adversários ou barreiras. [Ordem de integração](gt3_physics_v2_architecture_audit.md) · [Mundo](../src/physics/v2World.js) · [Veículo](../src/physics/v2Vehicle.js)

| Grandeza | Equação e unidade | Dependência temporal auditada |
|---|---|---|
| Força de pneu e rolamento | Força de contato e `Σ Crr Fz` em N | Amostra a superfície uma vez por roda e subpasso. A contribuição ao impulso é multiplicada por `Δt` |
| Resistência central | `min(Farrasto + Frolamento, m V/Δt)` em N | O limite impede que a resistência isolada inverta o movimento em um subpasso |
| Impulso de contato do pneu | `J = F Δt` em N·s. O teto é `abs(slipSpeed)/M⁻¹_efetiva` em N·s | O teto equivalente em N cresce como `1/Δt`. O clamp de força é dimensionalmente consistente, porém pode mudar de ramo com o refinamento |
| Torque e momento | Motor, freio e `xFy − yFx` em N·m | `Δω = τΔt/I` para a roda. `Δr = MzΔt/Iz` para o chassi. O termo de reação longitudinal na roda usa `−Fx R` |
| Velocidade e pose | `ΔV = FΔt/m` em m/s, `Δx = VnovoΔt` em m, `Δψ = rnovoΔt` em rad | Força na entrada do subpasso e avanço de pose com Euler semi-implícito |
| Direção, pressão e carga | Fator adimensional `1 − exp(−Δt/τ)`. Limite de taxa de direção em rad/s multiplicado por `Δt` | A resposta exponencial mantém o horizonte físico quando se muda a resolução. A força recebida pelo filtro de carga ainda depende do subpasso |
| Relaxação lateral | Distância `max(abs(u),2)Δt` em m dividida por comprimento de relaxação de 0,335 m | Integração exponencial por distância. O piso de velocidade é expresso em m/s |
| ABS, TC e troca de marcha | ABS muda escala por taxa em s⁻¹ vezes `Δt`, TC calcula ganho adimensional por slip. A troca usa contagem em s e janela de 0,14 s sem torque | ABS e TC testam estados instantâneos a cada subpasso. A caixa decide pelo cruzamento de limiar de RPM e deduz o tempo de troca a cada subpasso |

Nenhuma força foi identificada em unidade errada ou reaplicada sem o fator temporal. Mudanças de ramo, atualização sequencial e localização de eventos podem continuar sensíveis ao passo mesmo com unidades consistentes. Em 308 execuções de validação, a utilização elíptica foi no máximo `1 + 4,5 × 10⁻¹⁶` e a integral discretizada da parcela positiva da potência de contato medida foi zero. As travessias passivas e os ensaios uniformes, com freio-motor desligado, não registraram incremento positivo de energia cinética. Esses testes medem o balanço nos cenários executados. Com pedais ativos, motor e freios transferem energia. A diferença de energia entre trajetórias não mede criação indevida de energia. [Forças, carga e relaxação](../src/physics/v2Forces.js) · [Guia LLNL para eventos no integrador](https://computing.llnl.gov/projects/sundials/usage-notes)

## Medidas de refinamento em B

O erro RMS usa as poses alinhadas pelos 240 ticks da fita. A referência de 128 subpassos mede sensibilidade da implementação discreta. O teste não a equipara à solução contínua. A comparação de ângulos usa erro circular para evitar falsos saltos de ±180°.

| Subpassos | RMS posição (m) | Distância final (m) | RMS rumo (rad) | RMS longitudinal / lateral (m/s) | RMS yaw rate (rad/s) | RMS deriva (°) |
|---|---:|---:|---:|---:|---:|---:|
| 4 | 0,969 | 4,394 | 0,367 | 3,221 / 3,268 | 0,596 | 15,671 |
| 8 | 0,153 | 0,691 | 0,033 | 0,186 / 0,267 | 0,048 | 0,963 |
| 16 | 2,274 | 8,254 | 0,243 | 2,542 / 1,998 | 0,285 | 7,199 |
| 32 | 1,152 | 4,444 | 0,144 | 1,476 / 1,235 | 0,139 | 4,579 |
| 64 | 1,611 | 6,522 | 0,332 | 3,497 / 2,428 | 0,360 | 12,829 |

Para 8, 32 e 64 subpassos, os erros RMS do vetor de forças de roda foram 951, 2.332 e 4.151 N, com amostras no último subpasso de cada tick. O erro no vetor de impulsos integrados por roda foi 918, 3.284 e 5.777 N·s. O erro RMS de energia cinética foi 3,90, 34,51 e 53,89 kJ. Os arquivos compactados preservam todas as trajetórias, forças nos ticks, impulsos totais, estados de marcha, transições e contagens de tetos. [Matriz de propriedades e evolução temporal](gt3_physics_v2_surface_interaction_analysis.md)

![Convergência, diferenças de trajetória e reduções de marcha no incidente B](gt3_physics_v2_phase_3_9_9_convergence.png)

## Ensaio específico de trocas

No ensaio livre, o critério histórico de redução usa as rotações traseiras que produzem o RPM acoplado. A quarta cai para terceira a 1,471354 s a 32 subpassos e 1,024219 s a 64. A 64, o câmbio chega à primeira dentro da janela. As resoluções de 32 e 128 terminam a fita em segunda. São diferenças de ramo em torno do limiar de 3.500 rpm, com efeito sobre a relação e o instante de restabelecimento do torque.

O ensaio contrafactual impôs a agenda de 128 subpassos desde o início. Cada evento foi aplicado ao subpasso mais próximo no tempo físico, com tolerância verificada de meio subpasso. O harness confirmou as duas reduções na ordem prescrita em todas as resoluções e a trajetória idêntica no controle a 128. Uma execução preliminar permitia uma decisão automática antes da primeira troca prescrita e foi desconsiderada. Os resultados abaixo vêm da execução com esse caminho fechado.

| Configuração | 4 → 3 a 32 / 64 (s) | 3 → 2 a 32 / 64 (s) | Primeiro afastamento de 5 cm | Distância final 32 ↔ 64 |
|---|---:|---:|---:|---:|
| Câmbio livre | 1,471354 / 1,024219 | 1,948438 / 1,899219 | 1,9333 s | 10,541 m |
| Câmbio prescrito | 1,031250 / 1,031250 | 1,933854 / 1,933854 | 2,1333 s | 13,420 m |

A sincronização retardou a divergência de 5 cm em 0,20 s, mas aumentou a distância final. Em 32 subpassos, a agenda impôs a primeira troca a 3.512,76 rpm, acima do gatilho histórico. Em 64, a mesma troca ocorreu a 3.480,74 rpm. Logo, o contrafactual preserva a agenda e muda o alinhamento da interrupção de torque com os estados de cada resolução. Ele demonstra que a ordem e o tempo das trocas não são condição necessária para uma divergência grande. O câmbio continua um mecanismo que pode amplificar diferenças. [Condições e resultados de marcha](../scripts/gt3_v2_surface_audit.mjs)

## Correção testada

O protótipo `3.9.9-midpoint-wheel-surface` prediz a pose `[x,y,ψ]` com as velocidades atuais durante `Δt/2`, consulta a mesma geometria nas quatro rodas e aplica a lei original. Preserva passo, comandos, curvas de aderência, transição espacial, limites e sequência dinâmica. Não é um integrador de segunda ordem para o veículo inteiro. A única diferença é o ponto espacial efetivamente consultado. A cesta de qualificação usa B e cinco cenários de superfície adicionais, cada um no seco e no molhado. [Módulo experimental](../scripts/gt3_v2_midpoint_surface.js)

| Métrica | Histórica | Ponto médio |
|---|---:|---:|
| Média de RMS no conjunto de validação, 8 subpassos | 0,10925 m | 0,11092 m |
| Média de RMS, 16 subpassos | 0,24910 m | 0,18892 m |
| Média de RMS, 32 subpassos | 0,12864 m | 0,12509 m |
| Média de RMS, 64 subpassos | 0,14598 m | 0,14287 m |
| B seco, RMS a 8 | 0,15263 m | 0,18074 m |
| B seco, diferença final entre 32 e 64 | 10,541 m | 10,506 m |

A média a oito subpassos piorou cerca de 1,5%, diante do critério congelado de reduzir pelo menos 30%. Nenhum ensaio individual do conjunto ultrapassou a margem de piora de 10% ou 0,05 m, aplicando a maior delas. A sequência 8 → 16 → 32 não apresentou redução monotônica. As duas trajetórias de piso uniforme ficaram exatamente iguais em cada comparação a oito subpassos. A correção é rejeitada por insuficiência de ganho, com regras históricas de passo e tolerância preservadas.

Uma próxima revisão arquitetural precisa tratar o acoplamento entre aderência longitudinal, velocidade de roda, comandos de ABS/TC e transições da transmissão. O ensaio que distingue esses efeitos deve congelar material e marcha conjuntamente por trechos e rastrear slip e impulso nos mesmos instantes físicos. Uma política de localização de eventos ou um solver de contato acoplado exige evidência de melhora nesse sistema reduzido antes de reabrir a dinâmica para qualificação. [Relatório e decisão da fase](gt3_physics_v2_phase_3_9_9.md)
