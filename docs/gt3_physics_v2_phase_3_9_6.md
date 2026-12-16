# Fase 3.9.6 · Reprodução humana, cronometragem e referência GT3

A captura humana de Interlagos seco foi reproduzida em **7.538 ticks**, com estado final, setores, resultado e **1.256 amostras físicas** idênticos. O erro comprovado estava na chegada: a projeção longitudinal encerrou a sessão quando o carro cruzou a extensão da linha sobre a grama, a mais de 69 m do centro. A volta já era inválida. A revisão experimental da cronometragem preserva a trajetória e exige cruzar o segmento dentro da pista.

A análise dos episódios de sobresterço apontou condições distintas de perda de aderência, seguidas por contraesterços fortes. A física continua na calibração original enquanto a recuperação de dirigibilidade permanece incompleta. A [referência externa de desempenho](gt3_physics_v2_external_calibration_references.md) registra as medições e as condições que ainda impedem a qualificação para GT3 real.

## Captura, integridade e reprodução

| Item | Validação |
| --- | --- |
| Origem | Tentativa de pilotagem humana informada pelo jogador, Interlagos seco, solo, câmbio automático e teclado Precisão. O próprio arquivo vincula o cenário e os comandos, sem autenticar quem operou o teclado. |
| Arquivo | `quick-grid-v2-incidente-1797337579686.json`, 2.794.853 bytes. SHA-256 `d7462d507c03097ba7fd7b61aa3d39a347bbe03e5bdc8206cce1b419893c4c66`. |
| Integridade interna | `a10060a09cd2e5ca76100ea154382212d54f2adbaf9b73439aec61b31806b122`. O verificador recomputou o hash do payload. |
| Origem física | `3.2.0-gt3-experimental`, calibração `3.4-gt3-power-anchor-preliminary`, 60 Hz, 8 subpassos e direção `3.7.1-keyboard-precision-1`. |
| Fingerprints originais | Fontes `9f37118390e7c45a280cfcf854a5424850197b1f1b51a710479f3dcc825a2edc`. Calibração `82025541c61933da8f5fd2f70d261713fc24f646aa2088d31ec6ace1c2d56179`. Cenário `67be76e7c636de6f3c85bfe8d356cfb175d85e024a2c7385d88e2efeae0062ff`. Chrome 159.0.8154.59, V8, Windows 19.0.0 x86 e sonda Math idêntica. |
| Estado e amostras | Hash inicial `a6e0267d3bf4b13205a65f7531f6e1a60d54f2adbaf9b73439aec61b31806e77a93cd`. Hash final `c431724c8ccca9eede4569b21ab04a16c052ef11c1e4f8f2967df540509c95e7`. Os 3.058 registros de comando geraram as 1.256 amostras físicas exatas, com zero descarte. |
| Setores e chegada originais | 44,183588 / 45,976589 / 35,471180 s. Soma e volta registrada de 125,631356647 s. Snapshot `completed`, piloto `finished=true`, callback de validade `false`. |

O arquivo contém o comando que chegou à física, por mudanças a 60 Hz. O status do adaptador de teclado está nas amostras de 10 Hz. O replay confirma a física após a resolução desses comandos. Horários de eventos brutos, duração no sistema operacional, latência de tecla até tela e estados do adaptador entre amostras não são reconstruíveis com essa fita. O formato de incidente tem hashes inicial e final e amostras intermediárias em vez de checkpoints internos gravados. O harness gerou 13 checkpoints novos para inspeção, sem atribuí-los ao artefato. A captura tem `supportsTraining=false` e foi mantida com os bytes originais.

O contador por tick registra pico de **230,467 km/h** e média de **124,842 km/h**. Na série de amostras a 10 Hz eles são **230,415** e **124,904 km/h**. Os contadores originais registraram 3.316 ticks de saturação, 2.176 de TC, 516 de ABS, 296 fora de asfalto/zebra, 374 além do limite do centro projetado, desvio máximo de 69,197 m e zero colisões. As estatísticas acumuladas observam o estado antes de avançar o tick, portanto o desvio pós-tick no estado terminal chegou a 69,43 m. O envelope de aderência e o valor de limiar dos indicadores dependem do método. A saturação do contador usa maior utilização de pneu acima de 0,97.

Na série de 10 Hz, a primeira deriva acima de 10° por pelo menos 0,2 s foi observada a partir do tick 1122, em aproximadamente 450 m e 93,7 km/h. A janela A contém o primeiro episódio acima de 15° sustentado pelo mesmo intervalo. As quatro janelas prioritárias abrangem os episódios de maior interesse para a investigação, com amostras por tick durante cada janela.

## Linha temporal e análise causal

| Janela | Primeiro encadeamento relevante | Recuperação e consequências |
| --- | --- | --- |
| **A · 3330–3650** | Aos 3300, freio pleno e ABS, 169,12 km/h. Aos 3330, após a frenagem, o carro segue quase alinhado a 155,83 km/h. Aos 3380, pedido de direção à direita, guinada de +0,26 rad/s e início de deriva negativa sem pedais. Aos 3444, 138,06 km/h, −15,29° de deriva, quatro pneus no asfalto, traseira saturada e aproximadamente −345 N longitudinais somados atrás. | O contraesterço aparece nas amostras a partir de 3462. Aos 3552, 98,65 km/h, −42,36°, cremalheira −26,35° e momento de tick já oposto à guinada. Aos 3650, −6,50°, com retomada de aceleração. O maior sideslip acontece antes do retorno sustentado, mesmo com a intervenção do jogador. |
| **B · 4880–5080** | Antes do evento há aproximação com desvio lateral, frenagens de serviço, ABS e passagem por zebras. Aos 4880, 123,22 km/h e cerca de −6,06 kN longitudinais atrás. Aos 4950, 90,84 km/h, direção aplicada de +3,91°, traseira saturada e uma roda traseira ainda na zebra. | Aos 5016, quatro pneus no asfalto, 70,53 km/h e −36,50°. O contraesterço já produz momento restaurador e a cremalheira está em −26,21°. Aos 5080, −12,26° com retomada, TC e eixo traseiro ainda no envelope combinado. A superfície anterior é um fator plausível. A superfície no pico e o ABS anterior sozinhos não explicam todo o incidente. |
| **C · 7200–7400** | Aos 7200, 223,80 km/h e +3,93°, sem pedal. Aos 7260, 210,37 km/h, +14,24°, acelerador pleno, TC, traseira saturada e +5,19 kN longitudinais atrás. Isso antecede o grande contraesterço. | Aos 7308, 201,55 km/h, +30,41°, pneus no asfalto, direção aplicada de +24,79° e momento de tick restaurador de +4,05 kN·m. O limite amostrado cai de 24,83° em 7290 para 1,84° em 7320, mesmo com o comando digital à direita ainda presente em 7320. A guinada troca de sentido e a trajetória sai pela escapatória antes de 7380. A mudança de autoridade é relevante para o desfecho. Ela ocorre após o crescimento inicial de deriva neste episódio. |
| **D · 7380–7538** | Aos 7380, 175,08 km/h, desvio −16,47 m e rodas em runoff/brita. Aos 7400, quatro rodas na grama e desvio −24,79 m. | Aos 7536, 143,96 km/h, deriva −108,69°, longitudinal no carro de aproximadamente −12,82 m/s e desvio −68,96 m. A componente de velocidade na direção da linha central ainda é positiva, cerca de +37,43 m/s. O carro está girado sobre a grama, mas o vetor de movimento segue atravessando o plano de chegada para frente. A cronologia distingue saída de pista de uma passagem em sentido contrário. |

Na V2, o freio-motor atua nas duas rodas traseiras. A frenagem de serviço, a transferência longitudinal filtrada e a demanda combinada mudam a margem de força lateral disponível. A trilha registra a carga e a força a cada roda e permite decompor o momento local por eixo. Nos pontos citados acima, o momento agregado foi calculado da variação de guinada por tick multiplicada por 1.550 kg·m². Os ensaios ramificados também deixam disponível o momento no último subpasso. A projeção e a superfície do readout após o tick podem diferir da superfície do contato durante o último subpasso na transição de uma banda para outra.

O pedido máximo pode alcançar 26,36° durante um contraesterço solicitado. Fora desse estado ele depende da velocidade e do piso. A taxa limite e a cremalheira de primeira ordem filtram a transição, mas o limite do pedido muda antes da aplicação mecânica. O replay confirma essas mudanças de comando resolvido. A fita não permite concluir quanto da duração das transições se deve a eventos de teclado que não foram amostrados.

Em A, aos 3444, os eixos somavam cerca de 6,84 kN de carga normal dianteira e 7,35 kN traseira. O último subpasso produziu +13,52 kN·m na dianteira e −13,29 kN·m na traseira, com slip traseiro principalmente lateral de 16–17° e razão de escorregamento longitudinal de −0,003/−0,001. Aos 3552, a deriva traseira chegou a 43–44° e o saldo do último subpasso passou para −1,02 kN·m. Em B, a razão longitudinal traseira sob freio chegou a −0,091/−0,133 em 4880. Aos 4950, depois de soltar o freio, a carga era 7,07 kN dianteira e 6,31 kN traseira, com cerca de +3,17 kN·m de saldo de guinada antes de a roda voltar plenamente à pista. Em C, aos 7260, a roda traseira direita combinava razão longitudinal de +0,128 e slip lateral de −15,1°. A combinação coincide com guinada crescente apesar da carga aerodinâmica e do TC. As diferenças de temperatura, BoP e força do pneu real não podem ser inferidas a partir da carga simulada.

![Janelas A–D, deriva, guinada, direção e chegada](gt3_physics_v2_phase_3_9_6_incidents.png)

![Perfil de velocidade, acelerações, ângulos, forças e assistências por distância](gt3_physics_v2_phase_3_9_6_profile.png)

## Contrafactuais isolados

A matriz principal executou 56 ramificações, sete configurações em cada janela e em cada piso. O ensaio complementar de balanço de freio acrescentou duas variantes em B por piso. Os estados completos dos quatro pontos de partida vieram do Chrome após validação do replay. As ramificações rodaram em Node, com as mesmas fitas pós-adaptador. Os quatro braços secos de referência coincidiram com o Chrome dentro de 3,90 × 10⁻¹² m em posição, 1,30 × 10⁻¹³ rad em rumo e 5,66 × 10⁻¹² km/h em velocidade. Essas diferenças de execução entre motores são menores que as tolerâncias históricas do replay. O braço molhado troca apenas a condição de pista a partir do estado seco de partida, para medir sensibilidade. Ele não representa uma segunda volta humana. A comparação de pico considera o ângulo de deriva quando a velocidade é de pelo menos 18 km/h.

| Intervenção | Resultado seco | Resultado molhado |
| --- | --- | --- |
| Original, freio-motor 72 N·m | Picos de deriva A/B/C de **42,4 / 36,5 / 30,5°**. Respectivamente 0, 0 e 32 ticks com pelo menos uma roda fora de asfalto ou zebra. | **144,1 / 154,0 / 179,7°**, respectivamente. |
| Freio-motor de 36 ou 0 N·m | As duas intervenções ficaram piores nas três janelas. Com 36 N·m, picos de **178,8 / 180,0 / 179,7°**. Em C houve zero ticks fora da pista, mas o carro girou quase até inverter o rumo. A melhora isolada de trajetória seria um falso positivo. | 36 N·m reduziu A/B para 126,8/141,5°, mas manteve 227/195 ticks fora de asfalto ou zebra. Em C o efeito na deriva foi pequeno. O braço sem freio-motor alternou benefícios e perdas conforme a janela. |
| Retirar a ampliação de contraesterço, mantendo os comandos originais limitados ao curso normal | Picos de **179,9 / 125,7 / 51,3°**. Em C reduziu o desvio máximo de 24,79 para 20,64 m, à custa de mais deriva e velocidade final de 144,14 km/h contra 175,50. | A mesma intervenção piorou os picos de A/B e praticamente manteve o pico de C. A autoridade extra ajudou a recuperar a fita humana em A/B no seco. O teste não simula como a pessoa reagiria a um mapeador diferente. |
| Relaxação lateral de 0,335 para 0,200 m | **41,8 / 36,9 / 30,6°**. Alterou pouco o pico e não evitou a saída em C. | **144,3 / 157,1 / 179,4°**, sem melhora consistente. |
| Resolução de quatro e 16 subpassos, comparada a oito | Com quatro, A passou a **93,7°**. Com 16, A/B/C ficaram em **42,0 / 34,4 / 30,2°**. C manteve 32 ticks fora de asfalto ou zebra em ambas. | A recuperação observada continuou frágil. A diferença entre oito e 16 é pequena para A e C e não elimina o desfecho. |
| B · balanço de freio dianteiro de 57% ou 65%, comparado a 61% | Picos de **42,70°** e **35,66°**, contra **36,51°**. O braço de 65% terminou a 73,27 km/h, contra 66,16 km/h na base, sem saída em nenhum dos três. | Picos de **156,84°** e **153,94°**, contra **154,00°**. Ambos mantiveram os mesmos 196 ticks fora de asfalto ou zebra. |

Essas intervenções mostram que o freio-motor e o curso de contraesterço mudam o desfecho, mas remover um ou outro piora a fita real seca. O freio-motor de 72 N·m havia contribuído para uma falha controlada diferente na 3.9.5. Para A e B desta volta, as evidências apontam uma combinação de demanda de curva, trajetória, saturação e comandos de recuperação. Em C, a solicitação longitudinal traseira precede a forte deriva e a reação do piloto. A transição até a grama decorre do estado e da direção subsequentes. A causa da chegada indevida está identificada. Nenhuma das alterações isoladas demonstrou recuperação mais previsível em todo o envelope testado e a física foi preservada.

![Comparação de intervenções nos incidentes e desvio na chegada](gt3_physics_v2_phase_3_9_6_counterfactuals.png)

## Defeito de chegada e correção

O runtime histórico somava deslocamentos sobre a linha central. Três limiares igualmente espaçados marcavam os setores. No tick 7538, a projeção passou de 4.311,27 m para 0,08 m após a mudança de volta. A distância acumulada passou de 4.311,27 para 4.311,91 m, acima do limiar de 4.311,83 m. O interpolador registrou a chegada em 125,631356647 s. A interseção com o plano ocorreu por volta de −69,4 m de desvio. O limiar anterior não verificava a extensão transversal da passagem.

A política `finite-timing-gates/1` registra setores e chegada em ordem, pela interseção orientada do deslocamento com segmentos finitos que vão de −12 a +12 m neste circuito. Uma verificação de proximidade longitudinal evita que um trecho adjacente do traçado conte para o segmento errado. O teste usa direção de deslocamento na pista. Um carro atravessado pode cruzar corretamente para a frente. O veredito de volta válida continua usando os incidentes durante a volta e as bandas de pista. Uma chegada dentro da pista ainda encerra uma volta que já perdeu validade. A gravação da corrida rápida mantém a exigência de `valid === true`; a sessão solo do laboratório não escreve recordes.

Na reaplicação da mesma fita, a revisão finita deixa pendente o terceiro setor e mantém a sessão aberta no tick 7538. Estado físico e 1.256 amostras foram iguais. O hash do estado de corrida passou de `c431724c8ccca9eede4569b21ab04a16c052ef11c1e4f8f2967df540509c95e7` para `e1f82a686bec9e46aec53bb5646714a5a5e12a9b4a55ff69266370ce171ab4f2` pela mudança de classificação. O resultado histórico continua disponível pelo verificador com a regra antiga. O teste de compatibilidade verifica as fontes originais conhecidas somente diante do fingerprint atual integral verificado, além de cenário, ambiente, integridade e estado. Os replays novos com a regra finita carregam essa revisão no cenário e usam o fingerprint atual. A revisão está no laboratório DEV de captura. Os modos legados e a corrida rápida conservam sua política original. Os testes negativos cobrem passagem na grama, cruzamento fora do segmento, corte de setor, aproximação em derrapagem, cruzamento invertido e chegada válida para a cronometragem com volta inválida para recorde.

## Referência física e geometria

A linha central simulada mede 4.311,833 m, com segmentos laterais de 12 m em cada lado e bandas experimentais de zebra, runoff, brita e grama. Os marcos de curvatura e largada foram alinhados pela ordem do traçado e pelo mapa FIA, mantendo posições relativas `sM` da implementação. As seções oficiais e a geometria real por curva exigem uma referência espacial de maior precisão. A V2 usa forças em plano horizontal. As altitudes do traçado V1 e do renderer variam cerca de 34,63 m. O bot V2 Elite seco passou em 121,215 s com pico amostrado de 238,97 km/h. A regra de cronometragem finita conservou os 7.273 ticks, o perfil e a trajetória nesse teste. Os 259,69 km/h em reta plana medem o equilíbrio longitudinal do modelo, sem determinar o pico em Interlagos. [Mapa FIA](https://www.fia.com/system/files/decision-document/2026_sao_paulo_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2) · [Matriz de referências e envelope](gt3_physics_v2_external_calibration_references.md)

## Avaliação humana

No Chrome para Windows, abra a [candidata DEV](http://127.0.0.1:5192/#race), depois **Corrida rápida → Physics V2 — Laboratório**. Selecione **Interlagos**, pista **Seca** e use **Iniciar solo com captura**. A opção **Cronometragem 3.9.6 · passagem dentro dos limites** vem ativa nesse modo de diagnóstico. Dirija no ritmo habitual e use **Pausar e exportar incidente** se houver nova perda de controle. A validação humana exige uma volta válida e recuperação previsível no uso real do teclado, sem meta de tempo profissional.

## Regressões

| Gate | Resultado |
| --- | --- |
| Suíte V2 e cronometragem | 122 testes existentes e quatro novos, **126 aprovados**. |
| Controle, GT3 e contratos | 51 testes GT3 e controles, 19 de multiplayer e 35/19/11 nos contratos ML2.2/ML3.5/ML3.6. Inventário e lineage em 41/41. |
| Oito fitas de teclado | Quatro sessões mistas e três de reta passaram no protocolo em tempo real. A reta V2 molhada pausou durante as tentativas em tempo real. A repetição isolada passou com a contagem antecipada pelo harness, relógio controlado e os mesmos eventos de teclado do Chrome. Esse braço verifica os comandos. A cadência de apresentação fica no gate RAF. |
| Estabilidade e aderência 3.9.5 | **98 ensaios** e mesmas 1.092 amostras de curva dos pneus. O JSON repetiu o SHA-256 da referência. |
| Solo e V1 | **Oito voltas solo** limpas, com tempos e estado idênticos. **40 benchmarks V1** idênticos após normalização LF. Replays históricos Senna e Verstappen com os hashes congelados. |
| Pelotão | **327 checkpoints idênticos**. Foram 93 em cada política A, buffered e free, e 48 em B. Também coincidiram os contadores históricos de saídas, saltos de projeção, contatos e sobreposições. |
| Reprodução humana | Revisão original e revisão finita conferidas em Chrome. 7.538 ticks, 1.256 amostras e estado físico idêntico. A regra histórica reproduziu o hash original. |
| Captura DEV e compatibilidade local | A interface exportou e reimportou uma captura de 143 ticks e 23 amostras com a regra finita. A verificação recusou uma fita alterada. Após reload do Chrome, dois replays de Corrida rápida gerados para testar os fingerprints original e atual produziram o mesmo resultado em 64.800 ticks, com 18 checkpoints. |
| Persistência e recordes na interface | Replay reproduzido após reload em **35.332 ticks e dez checkpoints**, com classificação exata. O IndexedDB manteve o melhor tempo por clima, recusou volta inválida e preservou a entrada sentinela da V1 após voltar ao modo padrão. |
| Corrida rápida, laboratório e rollback | Passaram oito casos de Corrida rápida, 16 verificações funcionais do laboratório, 24 configurações da matriz e seis alternâncias. As 36 sessões da matriz foram descartadas, com zero sessão ativa ao final. As verificações de interface que expiraram em tempo real foram repetidas com relógio controlado e eventos de teclado do Chrome. Também passaram seis verificações de determinismo. |
| Produção e build | Seis artefatos idênticos por SHA-256, com verificação de isolamento da V2 no preview. |
| Git | `git diff --check` aprovado. |
| RAF | **FAIL**. Agregado histórico de **33,3 ms** com limite de **16,7 ms**. |

## Performance

O gate canônico fechou com **RAF p95 de 33,3 ms** para o limite de **16,7 ms**, em três janelas válidas de 10 s depois de 3 s de aquecimento. A primeira janela histórica pausou e foi repetida. Os três p95 históricos válidos foram 33,3 / 33,3 / 33,4 ms e a página vazia registrou 17,2 ms agregados. O trabalho JS no cenário histórico registrou p95 de 26,7 / 34,3 / 31,6 ms. A captura e a cronometragem finita estavam desligadas durante o benchmark de dez bots. As janelas confirmam uma falha no ambiente medido. O resultado de 16,8 ms na 3.9.5 veio de outra execução e a diferença não foi atribuída à revisão de cronometragem. Os intervalos brutos e a janela descartada estão em `performance.json`.

## Evidências e estado Git

As evidências desta execução ficam em `.harness/logs/phase-3-9-6/`. O relatório anterior, que registrou ausência de captura antes do recebimento do JSON, foi preservado em `report-before-human-capture.md`. Checkout `simulator/`, branch `codex/gt3-physics-v2-phase-3-9-0`, HEAD `08f12dddcbeb0284d483cc7a605276c28d48c608`, referências locais `main` e `origin/main` em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. O trabalho ficou na árvore existente e preservou as alterações pendentes.

```text
HUMAN_SESSION_CAPTURE=AVAILABLE
HUMAN_INCIDENT_REPRODUCTION=PASS
INCIDENT_ROOT_CAUSE=PARTIALLY_IDENTIFIED
TRACK_LIMIT_VALIDATION=PASS
GT3_EXTERNAL_CALIBRATION=PRELIMINARY
HUMAN_DRIVING_RECOVERY=INCOMPLETE
HUMAN_ACCEPTANCE=FAIL_PENDING_RETEST
READY_FOR_PROMOTION_REVIEW=NO
V2_DEFAULT=FALSE
```
