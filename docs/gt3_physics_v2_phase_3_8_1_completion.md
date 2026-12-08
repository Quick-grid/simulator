# Fase 3.8.1 — Encerramento da qualificação competitiva

A especificação foi recebida até `END_OF_SPECIFICATION=TRUE`. A referência solo de oito voltas da [primeira entrega](gt3_physics_v2_phase_3_8_1.md) foi preservada. O candidato com margem maior para alternar de linha manteve os 14 pares de ultrapassagem e acrescentou um em Monza. A melhora de ritmo se concentrou nos grids secos. A versão estabilizada continua em uso no laboratório com adversários. A integração de pelotão está disponível no benchmark experimental.

## Preservação

O checkout ativo permaneceu em `codex/gt3-physics-v2-phase-3-8-1`, HEAD `335c266e5d3f3111a2230d4154de4645639b45c2`. O snapshot de partida contém 349 arquivos, incluindo as alterações não commitadas e os arquivos não rastreados. SHA-256 `32845b1c8a4f70d15f5ed432773e87fcd48c9549fa9afc22e7875873fa224df3`. O manifesto anterior, os rastros solo e o relatório original passaram pela conferência de SHA-256 antes da edição.

## Interlagos — C1, C3 e C6

As voltas do centro suavizado, da 3.8 estabilizada e da linha Elite começaram na mesma pose projetada, com o mesmo deslocamento inicial e carro parado, semente 17. A leitura de cada trajetória usa a amostra mais próxima das mesmas seções transversais da pista. As posições do carro variam lateralmente conforme a linha. Os pontos fixos de referência são 320 m na C1, 546 m na C3 e 1.988 m na C6. Os valores de entrada pertencem à volta completa. Os ensaios isolados usam outra condição inicial.

| Trecho | Condição | Centro / 3.8 no ápice (km/h) | Elite entrada / mínima / ápice / saída (km/h) | Raio centro / linha / executado no ápice (m) | Margem mínima da carroceria (m) | Aceleração lateral no ápice (m/s², módulo) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| C1 | Seco | 54,57 / 63,29 | 140,29 / 70,30 / 70,38 / 85,96 | 24,45 / 33,50 / 35,16 | 7,73 | 10,87 |
| C3 | Seco | 99,73 / 115,84 | 99,62 / 99,62 / 126,98 / 174,55 | 74,53 / 131,75 / 117,22 | 9,06 | 10,49 |
| C6 | Seco | 69,80 / 83,25 | 174,89 / 103,39 / 104,04 / 107,66 | 39,36 / 71,91 / 82,52 | 9,26 | 10,14 |
| C1 | Molhado | 45,04 / 52,18 | 118,44 / 59,05 / 59,11 / 71,63 | 24,53 / 33,54 / 35,00 | 7,77 | 7,70 |
| C3 | Molhado | 81,79 / 94,41 | 83,36 / 83,36 / 106,13 / 147,10 | 76,71 / 131,26 / 120,14 | 9,11 | 7,13 |
| C6 | Molhado | 57,41 / 68,60 | 147,93 / 86,39 / 86,94 / 89,88 | 40,50 / 71,68 / 80,78 | 9,31 | 7,24 |

Os raios são (1/|k|). Para o centro, (k) usa pontos a ±5 m da amostra. Para a linha, usa as derivadas da spline. Para a trajetória executada, usa três posições consecutivas a 10 Hz. A margem é a menor distância lateral até as bordas físicas simplificadas entre os quatro cantos da carroceria. Ela não mede tolerância dinâmica para alargar a linha. As forças por roda são amostras do tick físico anterior. O rastro registra (F_x), (F_y), carga, picos, comando de direção, ângulo efetivo, freio, acelerador e motivo de limitação.

- **C1.** A linha aumentou o raio seco de 24,45 m para 33,50 m. O perfil local pediu 70,50 km/h e o carro realizou 70,38 km/h. A roda mais exigida no ápice atingiu 79% do envelope combinado, e nenhuma amostra do trecho passou de 98%. O alvo do perfil explica diretamente a velocidade, com uma reserva no ponto medido. Na mesma linha, 90 km/h exigiriam aproximadamente 18,7 m/s² de aceleração lateral naquele raio. A evidência atual deixa em aberto uma trajetória com raio diferente.
- **C3.** O limite lateral local era 144,34 km/h. O perfil propagado de frenagem e tração indicava 128,76 km/h após a entrada a 99,62 km/h. O rastreamento baixou o pedido para 127,13 km/h, e o carro realizou 126,98 km/h. A roda mais exigida atingiu 93% no seco e 95% no molhado no ponto fixo. No molhado, 8,33% das amostras do trecho passaram de 98% em alguma roda. A aceleração já estava ativa no ponto de referência e levou o carro a 174,55 km/h na saída seca. O perfil ao longo da sequência explica a maior parte da diferença, e a correção de trajetória explica cerca de 1,6 km/h naquele ponto.
- **C6.** A linha aumentou o raio no ápice seco de 39,36 m para 71,91 m. O alvo de 103,61 km/h acompanhou os 104,04 km/h medidos. A roda mais exigida no ápice ficou em 70%. O p95 da utilização máxima por amostra chegou a 94% no trecho seco e 97% no molhado. A frenagem antecipada e a geometria explicam a velocidade medida antes da retomada.

A comparação identifica decisões de trajetória, perfil e rastreamento sob a calibração atual. Os raios da geometria simplificada e a utilização amostrada não permitem inferir uma velocidade física absoluta. A Fase 3.8.1 mantém como referências observadas as voltas completas de 121,21 s no seco, 143,82 s no molhado e 25,39% de acelerador pleno no seco.

## Linha de corrida com adversários

**A** usa a 3.8 estabilizada. **B** solicita a qualificação 3.8.1, que permanece restrita ao solo. **C** testa a linha otimizada apenas quando o controlador já está em modo de pista livre, sem recuperação ou reserva de manobra. As duas variantes de C usam a spline completa para preparar a entrada, tangenciar e abrir a saída. O perfil de aceleração continua limitado às forças disponíveis. Ao detectar aproximação, a 3.8 estabilizada retoma o comando. Em disputa, o RacePlanner decide posição relativa, corredores dos dois lados e retorno, verifica envelope físico e ocupação futura e mantém autoridade sobre o limite de seguimento. O candidato deixa de disputar a linha ideal com carros próximos.

`free` usou toda a margem do perfil solo quando havia pista livre. `buffered` limitou a utilização do envelope do controlador a 0,72 e reservou uma janela adicional à frente e atrás, dependente da velocidade e do fechamento. Nenhum dos dois altera potência, aderência, massa ou frenagem física. O teste de proximidade continua incluindo carros finalizados que ocupem a pista.

| Grid de 360 s | A / B (s) | C com margem (s) | C agressivo (s) | Passes A / B / C com margem |
| --- | ---: | ---: | ---: | ---: |
| Monza seco, 10 uniformes | 177,64 | 175,77 | 179,19 | 0 / 0 / 0 |
| Mônaco molhado, 20 uniformes | 191,10 | 191,10 | 191,10 | 0 / 0 / 0 |
| Interlagos seco, 10 uniformes | 165,66 | 165,67 | 165,24 | 0 / 0 / 0 |
| Spa molhado, 20 uniformes | 268,89 | 268,89 | 269,03 | 0 / 0 / 0 |
| Monza seco, 10 variados | 178,73 | 174,68 | 171,76 | 6 / 6 / 7 |
| Mônaco molhado, 20 variados | 217,77 | 217,77 | 217,77 | 0 / 0 / 0 |
| Interlagos seco, 10 variados | 177,67 | 176,71 | 176,32 | 2 / 2 / 2 |
| Spa molhado, 20 variados | 285,38 | 286,04 | 288,53 | 6 / 6 / 6 |

C com margem manteve todos os 14 pares piloto–adversário. A passagem adicional foi do carro 10 sobre o 05 em Monza. Os oito grids ficaram sem contatos, sobreposições, saídas e saltos de projeção. Os bloqueios acumulados por grid foram iguais aos de B. Em Interlagos variado, o tempo de seguimento agregado passou de 462,2 para 459,5 carro-segundos e a fração com pedal de pelo menos 99% passou de 16,41% para 18,50%. Em Monza variado, foram 334,4 → 314,1 carro-segundos e 20,21% → 21,90%. Em Mônaco variado, a condição de pista livre nunca autorizou a linha alternativa. A mediana de Spa variado piorou 0,66 s.

Em Interlagos variado, as medianas por setor passaram de 58,84 / 70,47 / 47,67 s para 58,84 / 70,39 / 46,78 s. Nos pontos C1, C3 e C6, as medianas passaram de 40,87 / 80,64 / 56,15 km/h para 40,87 / 80,64 / 56,01 km/h. O ganho da volta, portanto, veio de trechos além desses três pontos. A classificação de seguimento contabiliza o tempo em que o limite longitudinal do líder é vinculante. A soma dos bloqueios inclui os carros ainda em corrida e utiliza o detector histórico do runtime.

C agressivo também manteve os pares históricos, mas foi rejeitado. No Spa variado molhado, houve um contato relevante a 7,54 m/s de aproximação, com impulso de 5.016,46 N·s, e 119 ticks fora da pista do carro 08. Ele ainda piorou a mediana de Monza uniforme. O ganho em um grid não compensa a regressão de segurança.

### Velocidade em curva e custo de CPU

A velocidade em curva é a mediana das amostras a 10 Hz dos carros em corrida em que a referência central tem curvatura absoluta de pelo menos 0,015 m⁻¹. Ela agrega trechos e pilotos, com peso do tempo no trecho. A e B têm o mesmo estado físico. A faixa de CPU corresponde a segundos de processo para os 360 s de simulação, incluindo coleta, cópias de amostras e verificação de checkpoints, com a inicialização excluída. A e C com margem foram executados duas vezes. Como os processos compartilharam a máquina e as medições variaram, as faixas descrevem o custo observado do benchmark e deixam em aberto qualquer ganho de desempenho do runtime.

| Grid | Curvas A/B (km/h) | Curvas C com margem (km/h) | CPU A (s) | CPU C com margem (s) |
| --- | ---: | ---: | ---: | ---: |
| Monza uniforme | 43,32 | 43,26 | 18,27–19,88 | 17,25–17,86 |
| Mônaco uniforme | 33,22 | 33,20 | 32,72–39,94 | 39,77–40,64 |
| Interlagos uniforme | 51,67 | 51,57 | 16,86–18,75 | 19,69–20,72 |
| Spa uniforme | 51,26 | 51,21 | 40,94–48,48 | 32,74–49,89 |
| Monza variado | 39,55 | 38,33 | 20,66–22,64 | 12,34–20,80 |
| Mônaco variado | 30,71 | 30,71 | 40,86–40,91 | 27,36–35,53 |
| Interlagos variado | 47,38 | 46,97 | 12,81–14,48 | 10,19–16,49 |
| Spa variado | 47,32 | 46,86 | 26,59–43,56 | 22,59–47,28 |

## Estratégias individuais

O ensaio solo alterou apenas a identidade, com semente 211, no mesmo carro e nas mesmas condições. O primeiro ponto de retomada é a primeira amostra após o ápice C3 com acelerador acima de 65%, dentro do trecho. O p95 de erro foi medido na primeira volta e a consistência compara duas voltas lançadas consecutivas.

| Piloto / estilo | Volta lançada seca | Volta lançada molhada | Erro p95 seco / molhado | Retomada C3 seca / molhada (m de progresso) |
| --- | ---: | ---: | ---: | ---: |
| Senna / direto | 116,71 s | 138,12 s | 1,27 / 1,17 m | 605,2 / 747,5 |
| Verstappen / antecipado | 117,14 s | 138,55 s | 1,33 / 1,22 m | 698,0 / 561,0 |
| Hamilton / fluido | 117,13 s | 138,53 s | 1,40 / 1,31 m | 614,9 / 561,5 |

Na aproximação seca da C6, a primeira amostra com mais de 10% de freio apareceu em 1.864,0 m para Senna, 1.860,9 m para Verstappen e 1.860,8 m para Hamilton. A passagem seca pela C3 variou de 126,04 a 127,01 km/h, com deslocamento lateral de 0,96 a 1,12 m. As diferenças entre a segunda e a terceira volta de cada estilo foram menores que 0,001 s.

No grid variado de Interlagos, foi trocada apenas a identidade do segundo carro. Suas voltas foram 145,09 s, 145,38 s e 145,27 s. Em cada caso, o mesmo carro fez 439 propostas, recebeu uma aprovação, abortou essa manobra e completou zero passes. O grid manteve os mesmos dois pares de ultrapassagem. A lógica de defesa e a ordenação dos corredores continuam comuns. As diferenças medidas mostram estilos de controle em pista livre. Preferências individuais de defesa e ultrapassagem seguem sem demonstração.

## Referência independente

O benchmark de referência usa controle de direção por curvatura de avanço, erro transversal e erro angular, com amortecimento de guinada. O controle de velocidade é PI, com antecipação da frenagem. Os comandos passam pelo mesmo runtime da Physics V2. A busca usa as linhas previamente certificadas com graus distintos de reserva e controles fixos. Entre as quatro variantes independentes, a melhor de cada condição precisou concluir duas voltas limpas nas três sementes 17, 83 e 503. A comparação é pela média da segunda volta. A condição limpa também exige pico de deriva abaixo de 0,30 rad.

| Circuito e condição | Elite (s) | Melhor referência limpa (s) | Diferença Elite |
| --- | ---: | ---: | ---: |
| Monza seco | 129,25 | 129,27 | −0,01% |
| Monza molhado | 153,87 | 152,91 | +0,63% |
| Mônaco seco | 125,78 | 136,07 | −7,56% |
| Mônaco molhado | 152,56 | 155,96 | −2,18% |
| Interlagos seco | 116,71 | 122,29 | −4,56% |
| Interlagos molhado | 138,12 | 140,00 | −1,34% |
| Spa seco | 178,19 | 177,97 | +0,13% |
| Spa molhado | 214,56 | 213,83 | +0,34% |

O maior atraso nas comparações foi 0,63%, abaixo da margem proposta de 5%. Em Mônaco seco, as três opções menos conservadoras da referência foram descartadas por deriva excessiva, saídas ou saltos de projeção. O benchmark relaciona o Elite a um controlador independente executável. A referência mais lenta que o Elite nessas condições é insuficiente para estabelecer o teto físico da V2.

## Regressões e isolamento

- **Solo histórico.** As oito voltas limpas da primeira entrega reproduziram seus tempos e hashes.
- **Pelotão histórico.** A reproduziu os 93 checkpoints dos 27 cenários. B reproduziu os hashes dos oito grids de A. Os 26 cenários sem incidentes e os dois contatos intencionais do estresse foram preservados.
- **Candidatos.** A variante com margem completou os 26 cenários limpos sem contato, sobreposição, saídas ou saltos de projeção. O cenário de estresse manteve os dois contatos esperados. As duas variantes de C repetiram os hashes de todos os checkpoints dos oito grids. A repetição da variante agressiva também reproduziu o incidente em Spa.
- **V2 e controle.** Passaram 113 testes, incluindo os 111 anteriores e dois testes do candidato de pelotão. O Chrome passou 16 verificações funcionais e seis de determinismo. A primeira execução funcional falhou na leitura da velocidade depois do comando de aceleração. A repetição do mesmo teste passou sem alteração do controle. Os ensaios foram automatizados. A avaliação humana permanece pendente.
- **V1 e contratos.** Os 40 benchmarks V1 reproduziram o SHA-256 normalizado `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3`. Os replays Senna e Verstappen foram idênticos. Passaram 51 testes GT3 e controles, 19 de multiplayer, 35 de ML2.2 e lineage, 19 de ML3.5 e 11 de ML3.6.
- **Produção.** Os seis arquivos do build reproduziram os hashes anteriores. O Chrome confirmou que o laboratório fica fora do build servido localmente, inclusive diante de solicitação pela URL. Os arquivos da física e do controle humano mantiveram seus hashes.
- **RAF histórico.** O resultado de referência segue em 16,8 ms para um limite de 16,7 ms. A metodologia histórica completa não foi reexecutada nesta etapa.

## Reprodução e evidências

As alterações de runtime ficam em `src/ai/gt3V2PackQualification.js` e `src/lab/v2Race.js`. Os scripts de benchmark são `scripts/benchmark_gt3_v2_pack_qualification.js` e `scripts/benchmark_gt3_v2_elite_reference.js`. A suíte adicional fica em `scripts/test_gt3_v2_pack_qualification.js`.

O comando abaixo executa o candidato com margem nos oito grids históricos. Use um destino novo para cada execução.

```powershell
node scripts/benchmark_gt3_v2_pack_qualification.js .harness/logs/novo-ensaio-buffered.json '{"options":{"packQualification":"buffered"}}'
```

O snapshot, o manifesto e o build ficam em `../Quick-grid-validation/gt3-phase-3-8-1-completion/`. Os rastros das curvas, forças, controles, perfis, comparação dos pares, setores e hashes detalhados ficam em `.harness/logs/phase-3-8-1-completion/`.

## Veredito

O candidato com margem fica qualificado para investigação local. A política estabilizada permanece ativa em corridas com adversários. O ganho coletivo é irregular, as referências de ápice de Interlagos continuam pendentes e os estilos individuais ainda compartilham a estratégia defensiva e de ultrapassagem. O resultado apoia continuar a avaliação experimental antes de preparar a substituição da V1.

```text
RACING_LINE_SOLO=PASS
RACING_LINE_PACK=PARTIAL
CORNER_SPEED_VALIDATION=PARTIAL
ELITE_PACE=PASS
RACECRAFT=PASS
DRIVER_VARIATION=PARTIAL
SAFETY=PASS
DETERMINISM=PASS
V1_PRESERVED=PASS
V2_PHYSICS_PRESERVED=PASS
HUMAN_CONTROL_PRESERVED=PASS
HUMAN_ACCEPTANCE=PENDING
RAF_HISTORICAL_GATE=FAIL
COMPETITIVE_QUALIFICATION=PARTIAL
READY_TO_PREPARE_MIGRATION=NO
MODULE=3.8.1_COMPLETION
END_OF_SPECIFICATION=TRUE
```
