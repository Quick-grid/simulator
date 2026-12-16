# Physics V2 · Interação entre pneus e superfícies

Na janela seca B de Interlagos, a aderência longitudinal de superfície foi o fator isolado com maior redução da diferença entre 32 e 64 subpassos. Uniformizar apenas essa componente reduziu a diferença final de 10,541 m para 0,151 m. A maior parte da diferença persistiu com a mesma sequência de materiais prescrita em tempo físico. O resultado implica a interação da entrada de aderência variável com a dinâmica discreta do carro. O ensaio não identifica um único estágio interno como causa suficiente.

## Propriedades do modelo

Cada roda consulta o material na sua posição inicial a cada subpasso. `v2WheelLocations` projeta o braço da roda a partir da posição e do rumo do chassi. `createV2TrackGeometry.project` busca o segmento mais próximo da linha central. `surfaceIn` escolhe a banda pela distância lateral. Interlagos tem bandas de zebra, área de escape e brita antes da grama. Geometrias de laboratório também podem ligar asfalto à grama diretamente ou zebra à grama. [Geometria e materiais](../src/physics/v2TrackGeometry.js) · [Montagem de Interlagos](../src/lab/circuit.js) · [Ordem do subpasso](../src/physics/v2World.js)

| Material | Aderência seca relativa | Multiplicador no molhado | Coeficiente de rolamento |
|---|---:|---:|---:|
| Asfalto | 1,00 | 0,68 | 0,014 |
| Zebra | 0,86 | 0,56 | 0,018 |
| Área de escape | 0,72 | 0,63 | 0,025 |
| Brita | 0,44 | 0,75 | 0,100 |
| Grama | 0,34 | 0,49 | 0,060 |

O multiplicador efetivo de aderência no molhado é o produto das duas colunas de aderência. Historicamente o mesmo multiplicador escala as forças longitudinal e lateral e seus tetos. A decomposição intercepta as duas saídas apenas no processo Node do ensaio. O rolamento usa a soma dos quatro produtos `Crr × Fz` e contribui para uma resistência central oposta ao vetor velocidade. Os tetos de impulso dependem de estado, braço, massa efetiva e subpasso. A superfície os afeta indiretamente ao alterar a força pedida e a trajetória. O material não impõe torque corretivo, limite de velocidade ou penalidade adicional na integração. IDs de material podem afetar métricas de volta, validade e observação do piloto automatizado. Nesta captura os comandos são fixos, o que exclui realimentação de IA. [Forças](../src/physics/v2Forces.js) · [Veículo](../src/physics/v2Vehicle.js) · [Corrida e validade](../src/lab/v2Race.js)

As bandas interpolam aderência efetiva e rolamento em 0,50 m por uma função cúbica com derivada nula nas extremidades. O ID discreto muda no centro. Portanto, cruzar a troca de rótulo sem mudar de ponto da pista não implica salto no coeficiente físico. A projeção pelo segmento mais próximo pode mudar de segmento quando a trajetória cruza regiões de seleção, mas a auditoria não encontrou evidência de que uma troca de ramo da projeção tenha causado o incidente B. [Referência de modelos de força e rolamento](https://research.chalmers.se/publication/513850/file/513850_Fulltext.pdf)

## Decomposição de B

Todos os ensaios partiram do estado integral no tick 4.880, com 240 comandos resolvidos da captura a 60 Hz. Comparam 32 e 64 subpassos entre si e, à parte, o erro de cada resolução em relação aos seus próprios 128 subpassos. A posição final em 8, 32 e 64 subpassos coincidiu exatamente com a fase 3.9.8 nas duas reproduções. Ao prescrever materiais, a referência móvel de 128 subpassos fornece o último valor registrado em cada consulta, independentemente da pose corrente. Em rodas fixas, congelou-se a amostra no tick relativo 50, com as rodas direitas em zebra e as esquerdas em asfalto.

| Condição | Distância final 32 ↔ 64 (m) | RMS de trajetória a 32 / 64 contra 128 (m) | Pico de deriva a 128 |
|---|---:|---:|---:|
| Original | 10,541 | 1,152 / 1,611 | 36,43° |
| Asfalto uniforme | 0,139 | 0,385 / 0,358 | 26,85° |
| Aderência uniforme, rolamento original | 1,224 | 0,417 / 0,042 | 26,80° |
| Aderência original, rolamento uniforme | 16,404 | 4,089 / 0,890 | 35,37° |
| Apenas aderência longitudinal uniforme | 0,151 | 0,189 / 0,118 | 23,97° |
| Apenas aderência lateral uniforme | 1,051 | 0,451 / 0,038 | 130,02° |
| Teto de força avaliado com horizonte fixo de 8 subpassos | 10,380 | 1,201 / 1,567 | 36,43° |
| Materiais prescritos a partir de 128 | 9,638 | 1,240 / 1,201 | 36,43° |
| Materiais fixos por roda | 0,745 | 0,045 / 0,454 | 179,94° |
| Aderência uniforme e teto com horizonte fixo | 1,294 | 0,429 / 0,042 | 26,81° |
| Materiais prescritos e teto com horizonte fixo | 9,588 | 1,291 / 1,160 | 36,43° |

As duas combinações foram limitadas aos cruzamentos entre aderência, realimentação geométrica e teto dependente do passo. Os 66 ensaios incluem cinco resoluções e uma referência fina por condição. Uniformizar lateralmente estabilizou uma trajetória em deriva extrema, por isso um erro de posição menor entre resoluções não configura melhora de dirigibilidade. O rolamento altera o resultado, mas a própria diferença aumentou quando só ele foi uniformizado. O teto de força tem efeito mensurável em resolução grosseira. Seu escalonamento sozinho não explica B, pois a diferença final permaneceu em 10,38 m no ensaio com horizonte fixo. [Harness de ablação](../scripts/gt3_v2_surface_audit.mjs)

## Linha temporal de B

Tempos relativos ao tick inicial da fita. Os eventos de material são os primeiros subpassos amostrados em cada faixa, não raízes interpoladas da fronteira. O primeiro erro relevante é a primeira amostra comum de 60 Hz cuja distância supera 5 cm.

| Evento | 32 subpassos | 64 subpassos |
|---|---:|---:|
| Dianteira direita entra na faixa asfalto–zebra | 0,260417 s | 0,260156 s |
| Traseira direita entra na faixa | 0,301563 s | 0,301563 s |
| Dianteira direita cruza o centro da faixa | 0,344792 s | 0,344531 s |
| Traseira direita chega à zebra plena | 0,451563 s | 0,451302 s |
| Câmbio reduz de quarta para terceira | 1,471354 s | 1,024219 s |
| Traseira direita volta ao asfalto pleno | 1,476563 s | 1,475781 s |
| Primeiro afastamento acima de 5 cm | `t = 1,9333 s` · tick relativo 116 · 0,0507 m | mesma comparação |
| Afastamento a 3 s / 4 s | 1,069 m / 10,541 m | mesma comparação |

A diferença de posição era de 1,8 mm no tick relativo 50 e de 4,2 mm no tick 62, já próxima da primeira redução mais cedo. A primeira diferença entre os instantes de entrada na faixa foi de 0,26 ms. O aumento de erro ocorreu bem depois da entrada. Com superfícies prescritas, a primeira diferença acima de 5 cm foi no tick 120, com 9,638 m ao final. Isso mostra que pequenas mudanças de trajetória e de material podem realimentar a dinâmica, mas essa realimentação não é necessária para uma divergência grande. O [ensaio de marcha prescrita](gt3_physics_v2_numerical_convergence.md) verifica outra fonte possível de amplificação.

## Cenários independentes

As pistas sintéticas são retas com asfalto ligado diretamente à grama ou com 1,6 m de zebra entre eles. As condições uniformes usaram a mesma lei de pneu e rolamento em todas as rodas. A travessia perpendicular parte a 18 m/s, a oblíqua a 30 m/s. Os demais cenários cobrem início de movimento entre 12 e 32 m/s, além de rotação e deriva impostas na recuperação. O caso de uma roda começa com a dianteira esquerda já classificada sobre zebra e a traseira esquerda ainda na transição do lado do asfalto. O caso de duas rodas começa com as duas esquerdas sobre zebra e as direitas em asfalto.

| Ensaio seco | Primeira transição histórica a 8 (s) | RMS histórico / ponto médio contra 128 (m) |
|---|---:|---:|
| Reta em asfalto uniforme | — | 0,0007 / 0,0007 |
| Reta em grama uniforme | — | 0,0014 / 0,0014 |
| Travessia perpendicular, asfalto–grama | 0,185417 | 0,0004 / 0,0009 |
| Travessia oblíqua, asfalto–zebra–grama | 0,387500 | 0,0007 / 0,0011 |
| Uma roda inicialmente sobre zebra | 0,054167 | 0,0677 / 0,0677 |
| Duas rodas inicialmente sobre zebra | — | 0,3995 / 0,3995 |
| Frenagem | 0,647917 | 0,0892 / 0,0849 |
| Aceleração | 0,664583 | 0,1754 / 0,1793 |
| Curva | 0,750000 | 0,0333 / 0,0301 |
| Recuperação de sobresterço | 1,450000 | 0,0149 / 0,0149 |

Os resultados completos incluem versões molhadas, horários de entrada, troca de ID e saída de cada faixa por roda, classificação de materiais e estados nos ticks. A troca de rótulo pode alterar a contagem de ticks em grama sem mudança dinâmica relevante, como na travessia perpendicular. No ensaio de duas rodas no seco houve diferença de trajetória mesmo sem nova transição, evidência adicional de que o instante de amostragem não explica sozinho a sensibilidade.
