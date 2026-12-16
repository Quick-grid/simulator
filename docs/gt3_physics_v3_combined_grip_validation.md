# Physics V3 · Aderência combinada e aceleração em curva

**Qualificação interna reprovada.** O ensaio confirmou competição entre força de tração e força lateral na V3. Limitar a demanda longitudinal preservou aderência e evitou a rotação na reprodução molhada. O controlador diagnóstico falhou em cenários independentes de frenagem. A lei de contato histórica fica como referência experimental.

## Reprodução e origem

O ensaio `power-turn` parte a 14 m/s, rumo e deriva zero, em asfalto uniforme. O acelerador começa em 0,18. No início do tick relativo 30, o pedido de direção vai a 0,27 da amplitude máxima, com resposta e taxa físicas. A demanda de acelerador sobe a 1 no início do tick relativo 95, em 1,5833 s. A duração é 240 ticks e o núcleo usa quatro subpassos. Estado final, comandos e observações publicadas na fase 4.0.0 foram idênticos, nos dois climas.

| Evento após a largada | Seco | Molhado |
|---|---:|---:|
| Acelerador passa a 100% | 1,583 s | 1,583 s |
| Primeira utilização traseira ≥ 0,97 | 2,008 s | 1,617 s |
| Deriva de carroceria ≥ 15°, acima de 5 m/s | 2,667 s | 1,913 s |
| Primeira utilização dianteira ≥ 0,97 | 2,692 s | 1,971 s |
| Primeira deriva ≥ 90°, acima de 5 m/s | — | 2,779 s |

No molhado, antes de plena carga, a traseira esquerda aplicava aproximadamente 0,61 kN longitudinal e 2,22 kN lateral, com 2,62 kN de carga normal e κ de 0,062. Aos 1,617 s, o mesmo pneu aplicava 2,21 kN longitudinal e 1,25 kN lateral, com 2,71 kN de carga e κ de 0,363. O momento de guinada total na amostra subiu de 8,9 para 2.515 N·m. A energia cinética passou de 137 para 139 kJ com o motor ativo. O pico de deriva e a saturação dianteira ocorreram depois da redução da reserva lateral traseira.

O teste de demanda reduzida mantém a direção e limita somente o acelerador a 0,45 nessa manobra. O pico molhado caiu de 179,17° para 29,38° e deixou de alcançar 90°. A velocidade de saída subiu de 19,05 para 44,14 km/h porque o carro evitou a rotação. A ablação de memória de carga produziu 179,49° e guinada de 4,16 rad/s. A combinação entre solicitação alta no eixo motriz e aderência combinada é suficiente para provocar o sobresterço nesse cenário. A participação de uma transmissão escalonada, diferencial ou TC real segue aberta. [Lei e curvas de força](gt3_physics_v3_tire_dynamics.md) · [Dados e comandos do ensaio](../scripts/gt3_v3_grip_audit.mjs)

## Manobras independentes

O piloto de círculo usa a mesma lei de demanda por raio e correção de posição em todos os pisos. As três velocidades iniciais foram 14, 23 e 32 m/s, com raios de 38, 70 e 115 m. Após 1,5 s, a campanha aplica soltura total, rampa, degrau ou um pulso seguido de soltura. O círculo com pedal solto é uma manobra de entrada em curva sem aceleração motriz. Na curva rápida molhada, ela já atingiu 32,87° de deriva. A V3 exige reduzir a demanda lateral mesmo antes de acrescentar torque nessa condição.

| Curva molhada | Pedal solto · pico de deriva | Rampa · original → sonda | Degrau · original → sonda | Pulso e soltura · original → sonda |
|---|---:|---:|---:|---:|
| 14 m/s e 38 m | 2,33° | 21,91° → 7,40° | 178,56° → 8,09° | 7,22° → 4,09° |
| 23 m/s e 70 m | 8,86° | 18,45° → 8,86° | 179,89° → 9,81° | 65,03° → 9,81° |
| 32 m/s e 115 m | 32,87° | 67,90° → 22,80° | 178,77° → 25,05° | 94,01° → 28,90° |

No seco, os degraus originais atingiram 12,89°, 13,97° e 14,64°. Com a sonda, ficaram em 6,27°, 6,81° e 6,60°. Na curva média molhada com pulso e soltura, reservada para validação, a saída foi de 47,11 para 75,88 km/h e o erro RMS radial de 2,49 para 2,36 m. No ensaio original de contraesterço da fundação, a redução da deriva até 6° permanece reproduzível. A reprodução com fita fixa de plena carga não aplica contraesterço de recuperação e não fornece tempo de recuperação válido após a rotação.

![Deriva, força lateral aplicada no eixo traseiro e velocidade durante os episódios molhados](gt3_physics_v3_phase_4_1_0_episodes.png)

## Intervenção limitada de pedal

A sonda lê os tetos e Fy na última observação do tick anterior. Calcula `0,86 Px sqrt(max(0,1−(Fy/Py)^2))` como reserva longitudinal e usa a menor reserva das rodas motrizes para limitar um único acelerador. A elevação do limite é de no máximo 0,045 por tick. Sem observação ou abaixo de 3 m/s, o pedido original passa. As equações e a ordem do contato permanecem idênticas. Não há alteração de direção, torque de guinada, aumento de µ nem distribuição corretiva entre rodas.

No episódio original molhado, o pico de deriva com a sonda foi 14,40°, a guinada ficou em 0,71 rad/s e a velocidade final foi 45,49 km/h. A saturação traseira atrasou para 2,721 s e a deriva permaneceu abaixo de 15°. Esse resultado localiza um benefício do controle de demanda e motiva ensaios isolados de torque e TC na fase apropriada. Os limites de potência, tempo de parada e resposta da matriz precisam ser atendidos em conjunto antes de qualquer uso além do laboratório. [Sonda e calibração](../scripts/gt3_v3_grip_reserve.js) · [Resultado de frenagem](gt3_physics_v3_split_mu_validation.md)
