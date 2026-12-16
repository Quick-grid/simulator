# Physics V3 · Frenagem assimétrica em split-µ

**Qualificação reprovada.** A frenagem histórica em piso dividido produz guinada com o sinal esperado e resposta espelhada ao inverter os lados. No molhado, a acumulação de guinada ocasionou rotação ampla. Limitar globalmente o pedal evitou a rotação na fita original, mas alongou ou impediu a parada e produziu uma nova rotação no ensaio seco em curva.

## Reprodução histórica

O ensaio `split-brake` começa a 27 m/s, em y = 6 m, com direção zero. As rodas esquerdas estão sobre zebra e as direitas sobre asfalto. Após 20 ticks aplica-se freio 0,65 por uma janela total de 4 s. A geometria, a fita, as amostras por tick e o estado final coincidiram exatamente com os registros de 4.0.0 no seco e no molhado.

| Evento no molhado | Tempo relativo |
|---|---:|
| Pedal aplicado | 0,333 s |
| Utilização dianteira ≥ 0,97 | 0,375 s |
| Utilização traseira ≥ 0,97 | 0,433 s |
| Deriva de carroceria ≥ 15°, acima de 5 m/s | 1,183 s |
| Roda pós-contato abaixo de 1 rad/s, carro acima de 5 m/s | 1,821 s |
| Deriva de carroceria ≥ 90°, acima de 5 m/s | 2,446 s |

Na primeira amostra dianteira saturada em torno de 95 km/h, as cargas dianteiras eram aproximadamente 3,17 kN em ambos os lados, mas Fx era −2,07 kN sobre a zebra e −2,89 kN sobre o asfalto. O momento total era −1.066 N·m, isto é, para o lado de maior aderência. Na amostra do limiar de deriva, os slips longitudinais pré-contato estavam perto de −1 nas quatro rodas. O momento assimétrico é anterior ao bloqueio medido após o impulso. Isso não exclui perda de rotação no estágio de freio anterior ao contato. Assimetria de aderência, demanda longitudinal e saturação já atuavam antes da rotação extrema. O ensaio com asfalto uniforme e mesmo comando ficou em deriva e guinada zero e parou em 37,50 m no molhado.

| Reprodução a 27 m/s | Deriva máxima | Guinada máxima | Desaceleração longitudinal máxima | Parada medida desde o pedal |
|---|---:|---:|---:|---:|
| Seco histórico | 2,34° | 0,065 rad/s | 12,73 m/s² | 28,91 m |
| Seco, sonda | 0,05° | 0,006 rad/s | 11,96 m/s² | 39,40 m |
| Molhado histórico | 144,23° | 1,798 rad/s | 8,58 m/s² | 43,28 m |
| Molhado, sonda | 0,07° | 0,008 rad/s | 5,10 m/s² | Sem parada na janela, 32,90 km/h ao final |

A distância mede o comprimento percorrido do início da frenagem até velocidade inferior a 0,5 m/s. O pico de deriva é medido acima de 5 m/s. O desvio lateral máximo no histórico molhado foi 0,21 m em relação ao y inicial, apesar da forte rotação. A distância à linha e a orientação do carro descrevem efeitos diferentes. Os ticks de roda abaixo de 1 rad/s foram 23/40/45/59 na ordem DE/DD/TE/TD no molhado histórico. A sonda eliminou a rotação nessa fita ao reduzir o pedal em 220 ticks. A parada ficou fora da janela de 4 s.

## Matriz independente

O ensaio sintético fixa uma fronteira em y = 0, com multiplicadores do lado fraco de 0,85, 0,62 e 0,40. Os lados têm o mesmo rolamento para isolar µ. Combina 12, 27 e 42 m/s, pedal 0,28 ou 0,65 e linha reta ou curva com direção 0,075. Espelhar a superfície e a direção espelha a resposta do carro e troca as rodas em cada eixo. O maior resíduo absoluto no conjunto de campos SI comparados foi 2,32 × 10⁻¹⁰, abaixo de 10⁻⁸. A massa é a mesma em todos os testes. A carga normal por roda varia com frenagem, esterço e downforce. Questões de lastro e suspensão ficam fora da matriz.

| 72 cenários por grupo, janela de 8 s | Rotações ≥ 90° | Sem parada na janela | Mediana do pico de deriva |
|---|---:|---:|---:|
| Seco histórico | 16 | 0 | 5,40° |
| Seco, sonda | 12 | 4 | 0,36° |
| Molhado histórico | 24 | 0 | 20,50° |
| Molhado, sonda | 16 | 12 | 0,37° |

Nos cenários reservados de 42 m/s, µ relativo 0,62 e freio intenso durante curva, o seco original marcou 58,12° e parou em 64,84 m. A sonda marcou 178,86° e parou em 92,17 m. No molhado, o original registrou 179,89° e 91,81 m. A sonda registrou 178,74° e 130,62 m. Na travessia molhada durante frenagem, a sonda reduziu o pico de 110,23° para 0,19°, com velocidade de saída maior e sem parar dentro da janela em ambas as revisões. O ensaio distingue melhoria em resposta direcional de capacidade de parada e reprova a sonda pelo protocolo.

## Limites e próximos ensaios

O núcleo histórico aplica o torque de freio por roda com viés fixo de 61% à frente. Ele limita a rotação livre no estágio de freio após a atuação do motor, sem realimentação de pressão, ABS por roda ou ESC. O controle diagnóstico usa a menor reserva longitudinal dos quatro contatos para limitar um pedal comum. Apesar de reduzir bloqueios e rotação em parte da matriz, desperdiça a capacidade do lado forte e pode mudar a trajetória em curva. Ele é uma ablação de demanda em laboratório. A ficha Porsche informa ABS de competição e circuitos com viés ajustável. Isso justifica distinguir o modelo sem ABS do comportamento de referência. [Ficha Porsche, p. 4](https://newsroom.porsche.com/dam/jcr%3Aec2285b8-f956-4872-a2e9-4fa99884a800/Ficha%20t%C3%A9cnica%20911%20GT3%20R%202026.pdf#page=4) · [Auditoria do contato](gt3_physics_v3_tire_dynamics.md)

Para a fase 4.2, a prioridade é um ensaio separado de pressão por roda, comparando frenagem uniforme e split-µ em condições idênticas. O critério deve preservar distância, sinal de guinada e capacidade lateral em conjunto, com análise pré-contato e pós-contato do bloqueio. Os dados desta fase já delimitam o risco de aprovar um ganho direcional obtido à custa da parada.
