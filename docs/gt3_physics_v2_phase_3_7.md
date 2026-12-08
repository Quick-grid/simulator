# Physics V2 — Fase 3.7: dirigibilidade e diagnóstico

Data: 26/11/2026. Veredito: **PARCIAL**.

A entrada de teclado ficou mais controlável nos ensaios determinísticos e passou a permitir contraesterço solicitado pelo piloto. A física, os pneus e a geometria não foram recalibrados. O usuário relatou melhora pequena, saídas ainda fáceis e dificuldade de recuperação. A revisão seguinte também contém perdas de controle reproduzíveis. Portanto não há aprovação humana nem evidência suficiente para declarar calibração definitiva ou fidelidade a um GT3 real.

As referências de 90 km/h na C1 e 160 km/h na C3 foram fornecidas pelo usuário como estimativas. São referências de comparação, não dados medidos do mesmo carro/pneu/BoP. Um ensaio isolado já demonstra capacidade física próxima dessas velocidades no seco. O bot competitivo continua conservador; esse ensaio não qualifica seu ritmo em uma corrida completa.

## Preservação e escopo

- Checkout ativo único: `simulator/`, branch local `codex/gt3-physics-v2-phase-3-7`.
- HEAD preservado: `335c266e5d3f3111a2230d4154de4645639b45c2`; main preservada: `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`.
- A alteração anterior em `docs/gt3_physics_v2_phase_3_6_2.md` foi preservada. As instruções atualizadas em `AGENTS.md` são uma alteração do usuário, não da física.
- Snapshot anterior a qualquer mudança: `Quick-grid-validation/gt3-phase-3-7/baseline-source.zip`, 324 arquivos, todos os conteúdos conferidos contra `snapshot-manifest.json`.
- SHA-256 desse ZIP: `2a77e788d63c65688e4f4e2348159b585e8180f4e46848409e11e70325562b24`.
- Candidatos anteriores preservados: ZIP 1 `78db5e3c32879903a2a7486584e56b2324221fbb6adfaa7006f53125c2a58ce7`; ZIP 2 `8e6620df88c48629fea1a90e0a0e112ece8e895469bdd8243c06e5a6592788e0`.
- O manifesto da revisão anterior, SHA `65cc3b918f95172fc9ce790a9a0500f63a1c93846abfa32cc27b1dcdedead4f7`, teve seus 324 arquivos-fonte e 15 arquivos de evidência conferidos antes do trabalho.
- Sem commit, push, merge, migração, deploy, treinamento ou alterações em backend. V1 permanece padrão. Não houve mudança em `src/physics/`, na IA de corrida, nos contratos ML ou nos manifests congelados.

As evidências anteriores a esta instrução de organização continuam em `Quick-grid-validation/gt3-phase-3-7/`. Novos logs extensos e resultados finais estão em `simulator/.harness/logs/phase-3-7/`, confirmado ignorado pelo Git. Nenhuma evidência histórica foi reescrita para aceitar novos resultados. `.serena/` contém metadados locais de navegação, preservados fora da entrega de código.

## Causas encontradas e limites da conclusão

1. **Amplitude digital excessiva:** a entrada original solicita até 0,46 rad (26,36°) independentemente da velocidade. O rack físico já filtra em 100 ms. Manter solicitações digitais por 200 ms reproduz saturação, reversões bruscas e rodadas. Reduzir a amplitude solicitada melhora os mesmos cenários sem mudar as forças dos pneus.
2. **Contraesterço restringido pelo primeiro candidato:** a limitação dependente da velocidade também restringia a correção durante sobresterço. A segunda variante permite ampliar o curso quando a direção solicitada se alinha ao fluxo no eixo dianteiro e se opõe à rotação atual. A direção continua sendo escolhida pelo piloto. Ampliar o curso indiscriminadamente também produziu rodadas e foi rejeitado.
3. **Atraso adicional prejudicial:** inserir outro filtro lento antes do rack piorou as correções de 200 ms. A variante entregue não acrescenta outra constante de tempo; preserva a taxa máxima de 2,4 rad/s e a dinâmica original do rack.
4. **Trajetória e acelerador importam:** a C1 na linha central exige mais curvatura que uma passagem por fora. A passagem analógica com deslocamento inicial +6 m e pequeno feedforward de acelerador passa mais rápido; aumentar esse comando excessivamente provoca sobresterço. Nenhuma velocidade é imposta após a criação da condição inicial.
5. **Geometria aproximada:** o comprimento está próximo do oficial, mas largura, zebras e curvatura local não constituem levantamento real. Pequenas ondulações de direção na referência afetam os controladores. Um probe com referência reamostrada passou isoladamente e falhou na integração da sessão; a falha foi preservada, não promovida a resultado válido.
6. **Ritmo do bot competitivo:** `prepareV2Route` limita o orçamento lateral a `min(5,8; 0,50 μ g)` m/s², além das margens de frenagem/controle. O bot normal medido passou no ápice da C1 a 46,6–50,1 km/h e na C3 a 80,9–87,2 km/h. Isso evidencia uma limitação do planejador; não prova incapacidade física universal acima de 100 km/h na C3. Sua otimização competitiva ficou separada, conforme o escopo da Fase 3.7.

Os indicadores da telemetria são sintomas observados, não uma classificação causal infalível. Há casos de excesso de velocidade, saída para superfícies de menor aderência, atraso de comando e saturação no próprio asfalto. A correção de entrada não resolve toda trajetória ou rodada.

## Geometria e unidades

Coordenadas físicas em metros; velocidades em m/s; HUD em km/h; ângulos em radianos; forças em N; carga em N; tempo de simulação a 60 Hz, oito subpassos. Renderização/câmera não definem o tamanho do collider.

| Medida | Quick-grid atual | Referência / limitação |
|---|---:|---|
| Comprimento visual e físico | 4.311,8325 m | Oficial publicado: 4.309 m; diferença +0,0657% |
| Largura de asfalto | 24 m | Oficial publicado: 12–15 m; sem levantamento por trecho |
| Raio local C1, janela ±7 m | 27,72 m em s=320 m | Dependente da janela; não é o raio da trajetória do carro |
| Raio local C6, janela ±7 m | 40,49 m em s=1.988 m | Mesmo limite de interpretação |
| C3, s=475–780 m | mínimo local ~81,8 m | Arco amplo usual ~120–160 m; ruído local de curvatura |
| Zebras físicas | 1,6 m de cada lado | Faixa contínua; pintura visual não coincide em todos os trechos |
| Escape / brita | 3,4 / 6 m | Bandas sintéticas do ambiente existente |
| Barreiras de Interlagos | 0 | Não foram inventados muros reais |

Janelas ±4/7/15/30 m dão raios C1 de 23,23/27,72/34,28/37,38 m e C6 de 35,81/40,49/58,46/75,44 m. Isso demonstra a incerteza de inferir velocidade real de uma única amostra de curvatura. A continuidade do circuito fechado e a amostragem de asfalto na linha central são testadas.

O relevo visual bruto varia cerca de 33,2 m; a dinâmica é planar e não modela esse relevo, cambagem da pista ou impactos verticais de zebra. A referência pública indica desnível aproximado de 56 m. Não se afirma equivalência geométrica completa. A fonte primária de comprimento/largura/desnível é a [Prefeitura de São Paulo — pista oficial](https://prefeitura.sp.gov.br/web/autodromodeinterlagos/pistaoficial).

## Pneus, envelope e direção

O perfil calibrado existente mantém μ longitudinal 1,38, μ lateral 1,42, fator molhado 0,68, expoente de carga 0,89 e comprimento de relaxação lateral 0,335 m. A carga por roda inclui transferências e downforce; aderência combinada, ABS/TC e forças por roda continuam no integrador original.

Uma aproximação de equilíbrio usa `a_y = v²/R` e a soma das capacidades laterais dependentes da carga, incluindo aero. Na linha central e sem consumo longitudinal dessa capacidade, os limites superiores aproximados obtidos foram C1 71,09/58,64 km/h e C6 86,44/71,17 km/h, seco/molhado. Não são limites universais de uma curva: o raio da trajetória, a janela de curvatura e a transitoriedade alteram a comparação. A passagem mais rápida por fora não contradiz essa conta da linha central.

O novo mapeamento de teclado é uma configuração ergonômica explícita, não uma nova curva de pneus:

`δ_base = min(δ_max, atan(L × 0,90 × μ_lat × g × fator_molhado / max(1,v²)) + α_ref)`.

`α_ref` é a inversa do ramo inicial da curva lateral existente para 25% da força pura. Os fatores 0,90 e 0,25 são escolhas de interface submetidas aos ensaios; não são parâmetros homologados de um GT3. O comando normalizado continua entre −1 e +1. Apenas uma solicitação explícita de contraesterço permite curso até `min(δ_max, max(δ_base, |fluxo_dianteiro| + α_ref))`. A taxa de solicitação continua limitada a 2,4 rad/s, além do rack físico original.

Não existe correção direta de posição, velocidade ou momento de guinada. Soltar as teclas zera o pedido; a direção física retorna pelo próprio rack. A fita grava os comandos efetivamente entregues à física, permitindo replay sem depender do estado futuro do mapeador.

As referências conceituais consultadas foram [Mapped Steering](https://www.mathworks.com/help/vdynblks/ref/mappedsteering.html) para mapeamento dependente da velocidade e [Combined Slip Wheel](https://www.mathworks.com/help/vdynblks/ref/combinedslipwheel2dof.html) para relações entre slip, carga e forças. Não houve importação de código ou biblioteca. Faltam curvas experimentais do pneu/veículo alvo para afirmar calibração definitiva. Os ensaios têm relação conceitual com as manobras de [ISO 4138](https://www.iso.org/standard/81710.html) e [ISO 7401](https://www.iso.org/standard/54144.html), sem alegação de certificação ou execução integral dessas normas.

## Comparação determinística de dirigibilidade

O teclado roteirizado decide o sinal a cada 200 ms; não é condução humana. Os mesmos casos C1 (60/70/80/90/100) e C6 (70/80/90/100/120/140), secos e molhados, totalizam 22 casos. Uma passagem limpa exige concluir o trecho, zero ticks com alguma roda fora de asfalto/zebra e pico de |β| inferior a 0,45 rad. Uma passagem isolada não define margem segura de corrida.

| Entrada | Casos limpos / 22 | Observação |
|---|---:|---|
| Teclado original, sinal mantido 200 ms | 0 | Instabilidade reproduzida |
| Primeiro mapeamento progressivo | 12 | Recuperação insuficiente; avaliação humana negativa |
| Progressivo com contraesterço solicitado | 11 | Recuperação melhora, mas não vence todos os casos do primeiro candidato |

Resultados do teclado atual, antes de qualquer deslocamento especial de trajetória:

| Trecho / condição | Entrada solicitada | Mínimo no trecho de curva | Saída | Resultado |
|---|---:|---:|---:|---|
| C1 seca | 70 | 67,71 | 69,04 | Limpo |
| C1 seca | 80 | 77,18 | 77,38 | Limpo |
| C1 seca | 90 / 100 | — | — | Falha |
| C1 molhada | 60 / 70 | 58,40 / 67,95 | 59,16 / 68,60 | Limpo |
| C1 molhada | 80–100 | — | — | Falha |
| C6 seca | 80 / 90 / 100 | 77,16 / 86,82 / 96,26 | 77,20 / 87,34 / 96,63 | Limpo |
| C6 seca | 120 / 140 | — | — | Falha |
| C6 molhada | 70 / 80 | 67,93 / 77,31 | 68,04 / 77,97 | Limpo |
| C6 molhada | 90 / 100 / 120 / 140 | — | — | Falha |
| C3 seca | 160 | 151,18 | 156,18 | Limpo |
| C3 molhada | 120 | 115,00 | 118,27 | Limpo; 140+ falha |

Velocidades em km/h. O mínimo dos ensaios originais é medido desde 45 m antes do ápice até a saída; a nova medição do bot de diagnóstico cobre toda a janela. Essa diferença de definição está explícita, não se misturam as duas medidas silenciosamente.

O S inteiro, s=230–730 m, passa com entradas de 60/70/80 km/h no seco e 60 no molhado. Os casos molhados a partir de 70 falham. Uma primeira execução usou timeout insuficiente de 20 s; foi preservada. A execução corrigida está em `extended-S-sequence-complete.json` e não trata timeout como falha de pneus.

## Bot de diagnóstico e referência do usuário

Há um modo novo, explicitamente rotulado **Bot de diagnóstico — curva isolada**. Ele opera somente um carro em C1, C3 ou C6 de Interlagos, sem adversários, treinamento ou alterações no RacePlanner. A velocidade inicial declarada também é o alvo do controle longitudinal; depois da inicialização só usa acelerador, freio e direção. O ensaio encerra na saída física do trecho, ou por timeout se não chegar. Não há reposicionamento durante a passagem.

C1/C6 usam um seguidor analógico de trajetória; C1 usa deslocamento inicial +6 m na pista existente e feedforward de acelerador 0,12. C3 reproduz o seguidor de sinal de teclado a cada 200 ms, com o mapeamento progressivo entregue e referência original. São controladores de diagnóstico diferentes, declarados no código; não são uma demonstração de política única competitiva. A versão é `3.7-scripted-handling-probe-2`.

Resultados integrados no Chrome, com todas as rodas sobre asfalto/zebra e sem contatos:

| Trecho seco | Inicial / alvo | Mínimo medido | Ápice medido | Saída medida | Pico β absoluto |
|---|---:|---:|---:|---:|---:|
| C1, s=230–395 m | 90 | 84,43 | 86,59 | 87,15 | 0,1524 rad |
| C3, s=475–780 m | 160 | 151,18 | 151,74 | 156,18 | 0,1887 rad |

Isso se aproxima das referências propostas, mas não significa manter exatamente 90/160 km/h em todos os pontos nem atingir essas velocidades no molhado. O teste C3/160 molhado precisa continuar falhando como envelope excedido. As repetições com e sem retenção de telemetria produzem hashes idênticos no mesmo motor.

Hashes finais dessas passagens no Chrome: C1 `0ca635fb3b58ea00598fd43cc34f8b6043d25301d726b8033b593ba5c3f83eaf`; C3 `6ad3ef2523eef4e789c8e3a10c2ea0756c7e09459fe321544c6be25685e2eb91`. Não devem ser comparados a hashes Node presumindo igualdade bruta entre motores.

O bot competitivo não recebeu esse controlador. A referência do usuário continua pendente para o comportamento autônomo de corrida e para confirmação humana de dirigibilidade; não foi adotada uma tolerância secreta para aprovar a fase.

A matriz integrada adicional contém 24 casos, incluindo falhas. C1/100 seco e C3/180 seco falham; no molhado o probe analógico da C1 falha mesmo a 70 km/h e o da C6 a 80 km/h, embora o seguidor de teclado tenha casos limpos nessas velocidades. Logo nenhum deles é um controlador ideal ou um estimador definitivo do limite físico. O arquivo completo é `diagnostic-matrix-final.json`; não se omitem os casos com spin ou timeout.

## Manobras laterais e recuperação

A matriz completa de raio constante, degrau, seno, slalom, dupla mudança de faixa, frenagem em curva, aceleração na saída e sensibilidade continua exatamente igual à matriz física anterior da Fase 3.4 (`before`, `after` e `sensitivity` de `calibration-regression.json`). Portanto a mudança de interface não foi usada para esconder uma alteração do modelo lateral.

Ensaio adicional: início a 23 m/s, velocidade lateral −4,5 m/s e guinada 0,68 rad/s, sem acelerador. Recuperação definida por |β| < 0,045 rad e |r| < 0,2 rad/s:

| Correção | Seco | Molhado |
|---|---:|---:|
| Analógico idealizado | 0,53 s | 0,73 s |
| Teclado anterior, decisão 100 ms | 0,97 s | Não recupera na janela de 4 s do teste focado |
| Contraesterço ampliado, decisão 100 ms | 0,75 s | 0,88 s |
| Contraesterço ampliado, decisão 200 ms | 1,17 s | 1,35 s |

Não se garante recuperar uma rodada de grande amplitude. Em aderência nula o teste confirma manutenção da direção da velocidade no mundo, dissipação pela resistência aerodinâmica modelada e ausência de correção artificial de guinada. O diagnóstico também permanece finito com uma roda descarregada, e não interpreta slip de repouso como um spin.

## Avaliação humana e automação

Dois observadores passivos em Chrome visível acompanharam condução real, sem gerar comandos de direção. A primeira revisão produziu seis segmentos (um sem movimento). A segunda produziu cinco segmentos. Todos os hashes finais dos segmentos foram reconstruídos exatamente no mesmo Chrome a partir da fita dos comandos efetivos. A reconstrução das forças por roda é offline; não deve ser apresentada como sensor independente coletado ao vivo.

Relato do primeiro candidato: “mais junto ao chão”, melhora ligeira, saídas fáceis e impossibilidade de recuperar. Depois, o usuário relatou não conseguir passar a C3 a 100 km/h e propôs as referências C1/C3. **Nenhum desses relatos é aprovação.**

Na segunda revisão, dois segmentos começaram no preset C1/70 seco. Houve excursões na transição C2/C3 a aproximadamente 129–136 km/h, e grande sideslip na C3 em torno de 115–129 km/h. Três segmentos de C6 entraram na janela medida a ~116 km/h; um rodou em torno de 110 km/h. Esses dados mostram que uma condição inicial configurada não é a velocidade real mantida em toda a curva. Eles não invalidam a dificuldade relatada pelo piloto nem provam que todos os incidentes sejam erro humano.

A primeira tentativa de replay bruto entre Node e Chrome divergiu; o log foi preservado. Não se arredondou o contrato congelado para forçar igualdade. A reprodução no mesmo motor é a evidência usada para esses segmentos.

Os testes de interface com Chrome visível são **automáticos**, separados da condução humana: menu e seleção explícita, teclas, fallback original, seco/molhado, quatro rodas, exportação local, pausa/reinício, descarte da sessão antiga e retorno à V1. O novo bot de diagnóstico também foi executado pela sessão física do navegador, com exportação e conferência das velocidades, não só por teste unitário.

## Arquivos e separação de responsabilidades

| Arquivos | Responsabilidade |
|---|---|
| `src/lab/steering.js`, `input.js` | Mapeamento explícito do teclado, fallback e gravação do comando efetivo |
| `src/lab/handlingReadout.js` | Diagnóstico por roda, comandos, slip, guinada, superfícies e indicadores |
| `src/lab/renderState.js` | Estado renderizável planar SI copiado, sem dependência de canvas/câmera/HUD |
| `src/lab/session.js`, `v2Race.js` | Contexto numérico copiado, getters, origem explícita de controle e término opcional do ensaio de diagnóstico |
| `src/lab/handlingScenarios.js` | Condições iniciais e janelas C1/C3/C6 |
| `src/lab/diagnosticDriver.js` | Comandos físicos do probe de um carro e medição independente da passagem |
| `src/lab/browserV2.js` | Seleção, repetição, telemetria opcional, exportação e indicação das velocidades reais |
| `scripts/gt3_v2_handling_trials.js`, `test_gt3_v2_handling.js` | Ensaios reproduzíveis e 16 testes adicionais |
| `PROJECT_STATE.md`, este relatório | Estado de retomada e evidências |

As interfaces retornam cópias, testadas contra mutação externa. O estado renderizável contém posição, yaw, velocidades e dimensões planares; não inventa altura, rolagem ou arfagem. Nenhum renderer 3D foi implementado.

A telemetria usa schemas próprios de laboratório, com `humanV3:false` e `supportsTraining:false`. Exportação é download local solicitado pelo usuário; não há upload. O buffer tem limite de 12.000 amostras a 10 Hz e contador de descartes. No diagnóstico há também medição independente a 60 Hz. A origem do probe fica identificada; dados de bots não entram no dataset humano V3.

## Regressões e desempenho

Os resultados finais, custo e manifesto de integridade são registrados após a execução das verificações de entrega, nas evidências citadas abaixo. O resultado histórico de frame pacing da Fase 3.6.2 permanece PARCIAL: não houve requalificação do limite de apresentação de 16,7 ms nem alteração da física para atingir um FPS anunciado.

| Verificação | Resultado |
|---|---|
| 83 testes V2/instrumentação anteriores + 16 novos | **99/99**, execução final após congelar o código desta entrega |
| Integração sessão + dirigibilidade, focada | 25/25 |
| Browser funcional / determinismo / corridas | 16/16, 6/6, 25/25 |
| Corridas versus Fase 3.6.2 | Todos os hashes e checkpoints exatamente iguais, por grupo e nome |
| Segurança das corridas | 24 cenários limpos, zero saídas/contatos/sobreposições/saltos de projeção; estresse molhado intencional mantém 2 contatos |
| Ultrapassagens mantidas | 19 no conjunto histórico |
| GT3 e controles V1 | 51 entradas do runner passaram; código core permanece idêntico |
| Multiplayer | 19 verificações passaram |
| ML2.2/lineage, ML3.5, ML3.6 | 35/35, 19/19 e 11/11; execução direta, sem wrappers de migração |
| V1: 16 oficiais + 4 exploratórios de 300 s + 20 solo | 40 cenários idênticos após normalizar somente CRLF→LF |
| Champions Senna / Verstappen | Replays históricos preservados e conferidos |
| Build | Passou; ambos os assets de produção idênticos aos anteriores |
| Exclusão do laboratório em produção | 1/1; parâmetro na URL não o habilita |
| Interface de dirigibilidade | Menu, teclas/fallback, exportação, reinício e retorno à V1 passaram |
| Bot diagnóstico no navegador | C1/C3 integrados passaram; C3 também repetiu em tempo real com 613 intervalos RAF retidos e mesmo hash |
| Formulário | Sem overflow horizontal em 375×812, 812×375 e 1280×720 com fonte raiz ampliada; labels e alvos ≥44 px; Escape e reduced-motion conferidos |
| Replay humano no mesmo Chrome | 6/6 segmentos da primeira revisão e 5/5 da segunda, hashes exatos |

Os testes de fonte V1, GT3, multiplayer e contratos foram executados nesta fase antes do acréscimo do probe isolado. A comparação final dos 324 arquivos confirma que seu código core não mudou depois: 319 arquivos idênticos; quatro arquivos existentes do laboratório modificados e `AGENTS.md` atualizado pelo usuário. A regressão final de 99 testes, browser, build e exclusão em produção cobre a integração entregue. Não foram executados testes que realizam migrações de banco.

Hashes de integridade:

- V1 normalizado somente em fim de linha: `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3`.
- Senna: `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312`.
- Verstappen: `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60`.
- Física V2, inalterada: `2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db`.
- Integração de entrada atual, versão `3.7-keyboard-wheel-request-2`: `2af1302c3f448f5b3d11ee567c712b5b990d7926b4938733c2035eaf64b3b7bc`.
- O candidato 2 antes do probe tinha fingerprint de integração `a27a79a314567e637364b5bcbed2884e20777faefdecc3f41c38bbf0be2df4fb`. O novo inclui o contexto e término opcional do diagnóstico em `session.js`; o mapeador de teclado não mudou. O registro anterior foi preservado. Nenhum desses hashes altera os manifests históricos.

Evidências finais em `.harness/logs/phase-3-7/`: `qualification-summary.json`, `v2-qualification-99.txt`, `browser-delivery/`, `diagnostic-browser.json`, `ui-final.json`, `diagnostic-matrix-final.json`, `human2-replay-final.json` e `handling-cost-delivery.json`. O manifesto externo `Quick-grid-validation/gt3-phase-3-7/delivery-manifest.json` sela os arquivos e o snapshot final. As falhas de tentativa permanecem nos logs, incluindo o probe analógico C3 e um erro inicial do harness que consultava `metrics` em vez de `statistics`.

### Custo medido

Node 24.11.1, i5-14500, 20 processadores lógicos, Chrome 158, viewport de referência 1280×720. Medição headless de CPU e parede separadas, após encerrar as suítes concorrentes: três pares intercalados por quantidade de carros, 120 ticks de aquecimento e 720 ticks medidos (12 s simulados), telemetria a 10 Hz. Os 18 resultados retêm hashes; todos os pares com/sem coleta foram idênticos.

| Carros | Parede sem / com coleta (ms por s simulado) | CPU sem / com coleta (ms por s simulado) |
|---|---:|---:|
| 1 | 2,12 / 1,91 | 1,33 / 2,67 |
| 10 | 24,80 / 24,57 | 27,33 / 28,67 |
| 20 | 73,95 / 74,95 | 71,58 / 79,42 |

São medianas de três execuções, não intervalos de confiança. Variação de JIT, escalonamento e granularidade de CPU produz valores de parede menores com coleta em alguns pares; isso não indica aceleração causada pela instrumentação. O microensaio do mapeador, um milhão de chamadas por repetição com velocidade/condição variáveis, ficou em 0,072–0,101 µs de parede por chamada, incluindo o laço. Não mede latência de teclado nem FPS. O custo da medição de passagem a 60 Hz do probe não está isolado nessa matriz de coleta a 10 Hz.

O build de produção continua com `index-bg7f58zc.css` e `index-e50ycctW.js`, byte a byte iguais. A execução visível em tempo real é evidência funcional, não uma nova aprovação de desempenho/VSync. Não houve alteração do gate histórico de 16,7 ms.

## Reprodução local

1. Rodar `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort` no checkout ativo, se ainda não estiver iniciado.
2. Abrir `http://127.0.0.1:5173/`, Corrida rápida → Physics V2 — Laboratório.
3. Para dirigir: escolher direção “Progressiva 3.7 — contraesterço ampliado”, C1/C3/C6, condição e velocidade inicial. R cria uma nova sessão com as mesmas condições. O modo Original 3.6 permanece disponível para comparação.
4. Para observar: escolher “Bot de diagnóstico — curva isolada”, C1/90 ou C3/160, pista seca. O diagnóstico mostra velocidade real mínima, ápice e saída. O modo “Observar bots” continua sendo a IA de corrida anterior.
5. Telemetria local pode ser ativada/exportada; no bot de diagnóstico fica explicitamente habilitada. Nada é enviado ao contrato humano V3.
6. Testes focados: `node scripts/test_gt3_v2_handling.js`. As funções `runCornerTrial`, `runCornerMatrix` e `runDiagnosticPassage` são exportadas por `scripts/gt3_v2_handling_trials.js`.

## Pendências e decisão

Manter a fase **PARCIAL** e a V2 exclusivamente experimental. O teclado melhorou nos ensaios medidos e há recuperação controlada e passagens próximas das referências no seco, porém o usuário ainda relata perda de controle. Faltam nova confirmação humana da variante entregue, geometria mais confiável e dados externos do pneu/GT3 alvo. O desempenho da IA competitiva exige uma tarefa própria; não foi iniciado treinamento nem a Fase 3.8.

Não há justificativa para aumentar μ ou alterar o integrador apenas para fazer o velocímetro mostrar 90/160. O próximo trabalho deve separar linha/controle, geometria e parâmetros de pneu, mantendo avaliação determinística e a comparação com o relato humano. A aprovação de substituição da V1 continua fora desta entrega.
