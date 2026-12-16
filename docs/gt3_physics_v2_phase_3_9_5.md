# Fase 3.9.5 · Aderência e estabilidade dinâmica da Physics V2

**A recuperação de dirigibilidade segue incompleta.** A V2 mostrou resposta progressiva a toques curtos, mas perdeu a capacidade de se realinhar em parte dos ensaios com o eixo traseiro já perto da saturação. O freio-motor contribuiu para a perda de recuperação no caso seco reproduzido. Ainda falta reproduzir a primeira perda de controle do jogador e demonstrar uma correção que melhore o comportamento nos dois pisos. A candidata mantém a dinâmica da 3.9.4.

## Evidência humana

> Não consegui realizar a corrida, pois o controle sobre o carro está muito ruim, o carro derrapa demais, parece não ter tração, qualquer coisinha ele fica rodando. Eu até conseguiria complementar uma volta, mas teria que andar que nem uma 'vovozinha' na pista.

A aceitação humana permanece reprovada enquanto aguarda reteste. A volta anterior foi interrompida e não deixou uma fita reproduzível. Completar a volta em ritmo artificialmente lento não atende ao critério do jogador. Os resultados automatizados abaixo servem ao diagnóstico.

## Auditoria e causas verificadas

- **Pneus e referenciais.** A V2 usa 60 Hz e oito subpassos por tick. A velocidade do contato soma a translação local e o termo de guinada de cada roda. As velocidades são em m/s, os ângulos em radianos e a razão de escorregamento é adimensional. A comparação V1 converte as velocidades internas de metros por tick para m/s. A leitura do painel V1 tem sua própria escala. Verificaram-se o piso longitudinal de 2 m/s no denominador, a restauração de sinal no referencial da carroceria e a simetria das curvas de força. Na V2, a rigidez lateral inicial local é da ordem de **56,4 kN/rad por roda** na carga de referência e no seco, a partir da derivada da curva. As 1.092 amostras das curvas cobriram três cargas, dois pisos e dois níveis de slip longitudinal. A força cresceu suavemente até a saturação e reduziu gradualmente depois do pico. O expoente de carga 0,89 reduz o ganho marginal de força ao aumentar a carga. A normalização de slip combinado e o limite de impulso são etapas distintas. A segunda limita o impulso pelo movimento relativo no subpasso. A varredura não encontrou uma queda descontínua de força no pneu de asfalto nem aplicação duplicada do fator de chuva. A V1 modela temperatura e desgaste, enquanto a V2 desta revisão não contém esses estados.
- **Forças, carga e guinada.** A V2 usa 1.300 kg, inércia de 1.550 kg·m² e distância entre eixos de 2,75 m. A soma das cargas reproduziu peso mais carga aerodinâmica com erro máximo de 2,73 × 10⁻¹² N. O momento coincidiu com a soma das contribuições das rodas e o erro de integração de guinada observado foi de até 2,23 × 10⁻¹⁶ rad/s. Nas amostras, a utilização resultante ficou no envelope de força combinado. Esses invariantes conferem a implementação local. Eles não validam a calibração de um GT3 real.
- **Saturação traseira e recuperação.** Em J, a 95 km/h com perturbação imposta, a V2 seca começou desacelerando a guinada. A utilização traseira chegou a 100% por volta de 0,07 s e o momento ficou no sentido da guinada em 0,22 s. A deriva da carroceria cresceu enquanto o momento restaurador diminuiu. A falha de recuperação apareceu com 4, 8 e 16 subpassos. Perturbações de até 75% da amplitude seca se recuperaram com os comandos soltos. No molhado, 50% se recuperou e 75% já produziu uma rodada segundo o critério do ensaio. Uma faixa de brita aplicada apenas às rodas traseiras por 0,4 s produziu rodada também no seco.
- **Freio-motor como fator causal no caso J seco.** A intervenção isolada zerou o parâmetro de 72 N·m somente no harness, mantendo pneus, comando, estado inicial e demais parâmetros. A recuperação passou de ausente em 4 s para 2,37 s e o pico de deriva caiu de 1,73 para 0,26 rad. O maior desvio lateral subiu de 19,69 para 52,75 m, em trajetórias com velocidades finais diferentes. A intervenção também manteve a falha no molhado. O resultado confirma a contribuição do torque longitudinal traseiro durante a saturação daquela manobra. Ainda faltam evidências de que o parâmetro esteja errado no envelope de corrida ou de que explique o relato humano. O resultado não justifica eliminar o freio-motor da candidata.
- **Teclado e automação.** O teclado Precisão 3.7.1 limita o pedido em função da velocidade e do piso, atenua o início do toque em alta velocidade ao longo de 50 ms e permite ampliar o ângulo apenas se o usuário solicitar contraesterço compatível. Ao soltar a tecla, o alvo volta a zero. O pedido é limitado a 2,4 rad/s e a cremalheira tem resposta física de 100 ms com limite de taxa próprio. Os bots competitivos calculam comandos escalares a cada decisão do controlador e podem dosar simultaneamente direção e pedais. A cadência de simulação é a mesma, mas as fitas de entrada e a geometria seguida diferem. A aprovação das oito voltas dos bots não cobre a facilidade de pilotar com toques e inversões. O harness manteve ABS e TC da revisão e ensaiou os comandos reais do teclado V1 e o mapeador da candidata V2.

## Protocolo A–L

98 execuções em piso plano a 60 Hz. A matriz principal deu aos dois motores as mesmas condições iniciais, cronologia e piso. Onde há controle contínuo, o controlador de raio gera a mesma regra de comando para ambos, mas responde aos estados de cada carro. Uma superfície traseira independente, a resolução em subpassos e a intervenção no freio-motor só existem no braço V2 do ensaio. A V1 fornece uma referência de experiência e trajetória, com várias aproximações de força que diferem da V2.

O harness mede velocidade no referencial do carro, pedido de direção, ângulo aplicado, guinada, aceleração e posição. Na V2 registra também carga normal, slip geométrico e relaxado, slip longitudinal, forças de contato, utilização, momento e torque traseiro inferido pelo balanço da roda quando há aceleração em rolamento sem freio. Na V1 as forças por roda e os torques SI ficam indisponíveis. Os resultados V1 incluem seu indicador agregado de deriva traseira, temperatura e desgaste.

| Caso | Condições e comando | Critério e observação |
| --- | --- | --- |
| A · Aceleração | Partida de 0, W por 5 s, seco e molhado. | Verificar simetria e avanço sem guinada. Ambos permaneceram em linha reta. A V2 chegou a 124,8 km/h no seco e 81,2 km/h no molhado. A V1 chegou ao limitador do modelo no ensaio, a 326,6 km/h pela conversão geométrica. |
| B · Frenagem | 140 km/h, S a partir de 0,25 s por 1,75 s. | Ambos ficaram em linha reta. A V2 ainda avançava a 48,5 km/h no seco e a 75,2 km/h no molhado no fim. A V1 passou pelo repouso e engrenou a ré ao manter S. O ensaio mede o trecho de frenagem disponível e não estima distância de parada da V2. |
| C · Toques | 60, 100, 140 e 180 km/h, 50 e 150 ms, tecla direita. | Guinada de mesmo sentido e resposta maior ao toque longo, sem rodada. A 140 km/h no seco, os picos foram 0,088 e 0,277 rad/s na V2 e 0,193 e 0,679 rad/s na V1. A 60 km/h no seco a V2 respondeu mais que a V1. |
| D · Raio alvo | 90 km/h, controlador contínuo, raio 60 m por 7 s. | Comparar perfil de raio, velocidade e aderência. No seco, raio médio no último segundo de 61,66 m na V1 e 62,39 m na V2. A V2 seca manteve 88,1 km/h ao final. |
| E · Freio em curva | Mesmo raio e entrada de D, freio 55% a partir de 1,75 s. | Observar estabilidade quando o freio consome aderência. No seco a V2 parou sem rodada. No molhado a entrada de 90 km/h já ultrapassa a demanda de raio observada em K e ocorreu rodada. |
| F · Aceleração em curva e saída | Mesmo raio e entrada de D, acelerador pleno a partir de 1,75 s, direção zerada a partir de 3,2 s. | Observar aderência na transição e retomada longitudinal. A V2 seca saiu sem rodada e chegou a 137,1 km/h. No molhado rodou antes de cumprir a transição esperada. |
| G · Inversões | 140 km/h, direita, esquerda e direita, 150 ms cada com 100 ms entre elas. | Verificar troca de sinal e pico de guinada. No seco, 0,277 rad/s na V2 contra 0,679 na V1, sem rodada. A V2 molhada ficou em 0,186 rad/s. |
| H · Perda traseira | 95 km/h, velocidade lateral inicial −4 m/s e guinada inicial +0,85 rad/s, W e direita por 1,25 s. Variante V2 com brita só atrás nos primeiros 0,4 s. | Verificar quando a aderência traseira vira o limite. V2 seca no asfalto atingiu 0,72 rad de deriva e não sustentou recuperação. Com brita traseira, rodou no seco e no molhado. |
| I · Contraesterço | Mesma perturbação de H, pedais soltos e esquerda de 0,25 a 0,55 s. | A V2 se recuperou em 1,02 s no seco, comparada a 1,12 s da V1. A mesma fita não recuperou a V2 no molhado. |
| J · Soltar os comandos | Mesma perturbação de H, pedais e direção em zero. Variações de amplitude, subpassos e freio-motor. | A V1 passou no primeiro instante elegível, 0,55 s. A V2 base não recuperou dentro de 4 s em nenhum dos pisos na amplitude total. |
| K · Seco e molhado | Raio alvo de 60 m, entradas de 70 e 90 km/h. | A demanda cinemática é de 6,30 e 10,42 m/s², respectivamente. A V2 manteve o raio próximo do alvo a 70 km/h nos dois pisos. A 90 km/h concluiu a manobra no seco e rodou no molhado. Nesse braço, a aceleração lateral disponível observada no molhado atingiu pico de 9,57 m/s². |
| L · Analógico e teclado | 140 km/h, pulsos opostos de 300 ms, ±0,022 rad no braço analógico e teclas no braço discreto. | Mesma duração, amplitudes distintas. Na V2 seca, guinada de 0,242 versus 0,528 rad/s e aceleração lateral de 5,72 versus 10,63 m/s². A diferença quantifica o efeito dos comandos escolhidos. |

O critério de recuperação exige 30 ticks consecutivos com `|β| < 0,05 rad`, `|guinada| < 0,12 rad/s`, a partir de 0,55 s e com velocidade de pelo menos 5 m/s no início da janela. O indicador de rodada procura `|β| ≥ π/2` acima de 5 m/s, excluindo a ré intencional de B. A V2 seca em J excedeu π/2 depois de cair abaixo dessa velocidade e falhou em recuperação sem marcar rodada pelo critério. Uma condição de recuperação exigente e o controlador comum de raio delimitam a interpretação. Nenhum deles representa a linha escolhida pelo piloto em Interlagos.

![Guinada, deriva e momento em manobras controladas](gt3_physics_v2_phase_3_9_5_stability.png)

![Curvas de aderência e saturação por eixo](gt3_physics_v2_phase_3_9_5_grip.png)

Os gráficos de referência e candidata coincidem. Nos 82 casos compartilhados entre a primeira execução e a matriz final, as grandezas físicas comparadas repetiram exatamente os 19.920 ticks, assim como as 1.092 amostras da curva dos pneus. Os registros brutos identificam as intervenções adicionais separadamente.

## Captura DEV e reteste humano

1. Abra [Quick-grid DEV](http://127.0.0.1:5192/) no Google Chrome para Windows. Entre em **Corrida rápida → Physics V2 — Laboratório**. Selecione **Interlagos** e pista **Seca**, depois clique em **Iniciar solo com captura**.
2. Dirija no seu ritmo habitual. Se perder o controle, clique em **Pausar e exportar incidente** assim que possível, inclusive com zero voltas válidas. Guarde o JSON e indique o trecho e a manobra que estava tentando realizar. Se completar a volta, registre também se conseguiu manter o ritmo e recuperar o carro em caso de derrapagem.
3. O campo **Verificar arquivo de incidente**, no mesmo diálogo do laboratório, reexecuta a fita em segundo plano e indica se o tick, o estado final e as amostras físicas são idênticos. Use o mesmo ambiente Chrome/Windows e a mesma revisão das fontes. Um arquivo alterado ou incompatível é recusado.

A captura usa o mapeador Precisão 3.7.1 e a calibração V2 da candidata em uma sessão solo do laboratório. A posição de largada e as regras de corrida são do laboratório. O pelotão da corrida rápida não faz parte desta captura. O JSON contém o cenário, a identidade de execução, os comandos efetivos a 60 Hz gravados por mudança, o estado final e as leituras de posição, aceleração, guinada, superfícies e pneus a 10 Hz em todo o circuito. O hash do estado inicial, o hash final e as amostras físicas são verificados. As amostras de superfície descrevem a posição de leitura após o tick, enquanto as forças são do subpasso anterior. A identificação da superfície pode mudar entre ambos junto às bordas.

O arquivo local usa `quick-grid-v2-solo-incident/1`, com `supportsTraining=false`. O download é iniciado pelo piloto e o verificador não grava recorde, replay competitivo ou telemetria de ML. O ensaio de navegador gerou uma captura **automatizada** interrompida sem volta válida. Reproduziu 142 ticks e 23 amostras físicas após recarregar a página, recusou uma fita alterada e confirmou bibliotecas e rede sem gravação. A evidência humana ainda precisa ser coletada.

## Regressão, compatibilidade e performance

Os logs ficam em `.harness/logs/phase-3-9-5/`, com `stability-final.json`, as fitas de teclado, os resultados do Chrome e os logs de regressão. Os testes e o harness novos ficam em `scripts/test_gt3_v2_incident_browser.js` e `scripts/gt3_v2_stability_trials.js`. A entrada DEV fica em `src/main.js` e os módulos ficam em `src/diagnostics/`. As fontes usadas no fingerprint dos replays históricos permanecem byte a byte iguais ao baseline. A revisão física e seus fingerprints históricos foram preservados.

| Gate | Resultado |
| --- | --- |
| Suíte Node V2 | 122 testes aprovados, incluindo persistência, calibração, replays e rollback. |
| Condução por teclado da 3.9.4 | Oito sessões de navegador aprovadas, quatro mistas e quatro de reta, nas duas revisões e nos dois pisos. |
| Estabilidade e aderência | 98 execuções, 1.092 pontos das curvas dos pneus, verificações de invariantes e repetição determinística de G. As falhas físicas de recuperação observadas constam na matriz acima. |
| Solo e pelotão | Oito voltas limpas com tempos e hashes históricos. 93 checkpoints em A, 93 em buffered, 93 em free e 48 em B, comparados com os baselines. |
| V1 e replays históricos | 40 benchmarks idênticos com normalização LF. Replays históricos Senna e Verstappen com hashes idênticos. |
| Persistência, recordes e rollback | Reprodução exata após recarregar o Chrome em 35.331 ticks e dez checkpoints. Menor volta válida, rejeição de volta inválida, isolamento por clima e retorno à V1 verificados. |
| Chrome | Oito casos da corrida rápida, 16 funcionais históricos, seis de determinismo, 24 configurações na matriz, seis alternâncias e descarte das 36 sessões. Captura de incidente verificada à parte. |
| Contratos, lineage e multiplayer | Passaram as verificações de contratos ML2.2, ML3.5 e ML3.6, inventário e multiplayer. O teste no preview confirmou isolamento da V2 em produção. |
| Build e Git | Seis artefatos de produção idênticos por SHA-256. `git diff --check` passou. |

O benchmark canônico rodou no Chrome em Interlagos com dez bots, profiling histórico e overlay. A captura de incidentes estava desligada. O protocolo manteve 3 s de aquecimento e 10 s de medição por janela. A sessão pausou em uma janela e o harness a descartou e repetiu conforme o protocolo. As três janelas válidas do cenário histórico deram RAF p95 de 16,8, 16,9 e 16,8 ms, com **16,8 ms agregados** para um limite de **16,7 ms**. A página vazia deu 17,2 ms agregados. O gate permanece **FAIL**. Os dados brutos e a tentativa inválida estão em `performance.json`.

Um ensaio separado comparou seis pares de 720 ticks com um carro no Chrome headless, alternando a ordem e comparando o mesmo hash final. As medianas de parede foram 23,25 ms com a amostragem desligada e 21,90 ms com a amostragem ligada. As faixas se sobrepõem, de 21,4 a 32,3 ms e de 19,6 a 27,7 ms, respectivamente. Nenhum custo incremental pôde ser distinguido da variação nesse ensaio. A exportação e a verificação sob demanda ficaram fora dessas janelas, assim como do gate RAF. Dados em `capture-cost.json`.

## Estado Git e decisão

Checkout ativo `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`. HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`. As referências locais `main` e `origin/main` apontavam para `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. As alterações pendentes das fases anteriores foram preservadas. As alterações da 3.9.5 estão no working tree. Nenhum commit, push, merge ou deploy foi realizado.

| Estado | Classificação |
| --- | --- |
| `VEHICLE_GRIP_RECOVERY` | `INCOMPLETE` |
| `HUMAN_INCIDENT_CAPTURE` | `READY` |
| `HUMAN_ACCEPTANCE` | `FAIL_PENDING_RETEST` |
| `READY_FOR_PROMOTION_REVIEW` | `NO` |
| `V2_DEFAULT` | `FALSE` |
