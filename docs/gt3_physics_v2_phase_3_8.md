# Physics V2 — Fase 3.8

3 de dezembro de 2026. **Veredito PARCIAL.** A IA 3.8 está disponível como opção no laboratório local. Ganhou uma mediana de 12,86% nas oito voltas solo, preservou os 12 passes mantidos do conjunto de ritmo variado e completou os cenários limpos sem incidentes. Permanecem limitações no ganho em pelotão e no indicador de acelerador pleno, especialmente no molhado. A avaliação humana da Precisão 3.7.1 segue pendente. O gate histórico RAF p95 ≤ 16,7 ms segue **NÃO ATENDIDO**.

## Preservação e critérios

A branch local é `codex/gt3-physics-v2-phase-3-8`, no único checkout ativo `simulator/`. HEAD `335c266e5d3f3111a2230d4154de4645639b45c2`. A referência da 3.7.1 incluía alterações no working tree. O ZIP inicial preserva 339 arquivos, incluindo 21 entradas locais, e foi conferido arquivo por arquivo. SHA-256 `295e3fe5e0cfda6e827f6f9f33e1fae1e4314b5c0395b7234a8f1eb0a3da58c4`. A main permanece em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. O manifesto e os arquivos anteriores foram verificados antes de editar.

Metas registradas em `criteria.json` antes dos candidatos: mediana da melhoria solo ≥10%, oito voltas solo e todos os cenários limpos sem contatos, sobreposição, saídas ou saltos de projeção, ≥12 passes mantidos nos quatro grids variados, dois contatos no estresse intencional e reprodução dos checkpoints históricos. O alvo por volta mede da linha de largada até sua próxima passagem. As estatísticas de chegada e volta ficam em campos distintos.

## Diagnóstico original

Os oito replays solo do modo 3.7.1 partiram parados, com a mesma grade, carro e condições. O log por tick contém velocidade real/alvo, posição, marcha, RPM, comandos, esterço aplicado, aceleração, ABS/TC, guinada, slip, uso dos pneus, curvatura central, folga do centro às bordas e causa do limite. No solo, os replays tiveram zero rivais. O limite conservador ocorre no perfil de pista, que no cálculo anterior usa orçamento lateral de até 5,8 m/s², perfil central com deslocamento constante do grid e correção proporcional do acelerador. A antecipação central aplica parte da frenagem em trechos ainda classificados como reta. O registro desse comando não implica que toda frenagem em reta seja desnecessária.

Em Interlagos seco, o modo anterior fez 166,94 s, passou no ápice da C1 a 46,63 km/h e no da C3 a 81,49 km/h. O bot de diagnóstico da 3.7 fez 86,59 / 151,74 km/h nesses mesmos ápices em janelas isoladas de entrada a 90 / 160 km/h. Ele dispõe de condições iniciais preparadas, com deslocamento inicial +6 m na C1. Essas passagens são referências de capacidade local. A volta corrida exige encadear a frenagem, a C1, a C2 e a C3.

## Trajetória e velocidade

O algoritmo próprio começa por amostrar a linha central a cada aproximadamente 5 m. Calcula normais com janela centrada e itera uma projeção lateral do gradiente de segundas diferenças quadráticas, com regularização que desestimula deslocamentos inúteis nas retas. O corredor tem margens de 3,20 m no seco e 3,65 m no molhado. Um B-spline cúbico controla posição, direção e curvatura na emenda do circuito fechado. A otimização age sobre a sequência inteira. Assim, a linha pode adiar o ápice ou sacrificar uma curva para entrar melhor na seguinte.

Cada candidato é avaliado a passos de cerca de 1,67 m. A verificação amostra as extremidades e as laterais do retângulo orientado de 4,8 × 1,95 m e requer asfalto. As barreiras existentes passam por uma verificação de separação de 0,4 m. É uma validação discreta, complementada pela execução na Physics V2. Se nenhum caminho for válido, a sessão usa o controle de referência. A largura útil deixa margem para erro de seguimento. Zebras, brita e escape ficam fora da linha otimizada.

O perfil calcula o teto local para `v² · |κ|`, usando o downforce, a transferência de carga, a sensibilidade à carga e a aderência por material do carro real da sessão. A demanda lateral ocupa parte da elipse de aderência, deixando a fração restante para acelerar ou frear. A passagem inversa integra `v² ≤ v_próximo² + 2a_freioΔs`. A passagem direta limita o ganho de velocidade usando torque por RPM, marcha, tração no eixo traseiro, arrasto e rolamento. Os passes resolvem a continuidade na volta fechada. Todas as utilizações ficam abaixo do teto físico. O valor de 0,73 explorado durante o desenvolvimento foi rejeitado por derrapagens grandes em Spa. A Elite entregue usa 0,67.

Foram comparadas três opções: central suavizada, menor curvatura no corredor e menor tempo estimado entre seis amplitudes da solução de curvatura. A estimativa integra `Σ 2Δs/(vᵢ+vᵢ₊₁)`. A opção de tempo encontrou a mesma amplitude da solução de curvatura nos oito casos. Ambas produziram voltas físicas iguais e mais rápidas do que a linha central com o novo controlador. Esse método é uma busca discreta dentro de uma família de trajetórias. Uma otimização global de tempo com a dinâmica integral seria um problema mais amplo.

O cache local usa descritor geométrico, valores físicos, condição, estratégia e utilização como chave, com até 30 entradas. O custo ocorre ao preparar a sessão. O tick consulta a spline e o perfil pré-calculado. A referência conceitual é a separação entre planejamento global e manobras locais, conforme o TUM e a ForzaETH. O código é original do Quick-grid, sem incorporação dessas bibliotecas. [TUM Global Racetrajectory Optimization](https://github.com/TUMFTM/global_racetrajectory_optimization) · [Licença LGPL-3.0](https://github.com/TUMFTM/global_racetrajectory_optimization/blob/master/LICENSE) · [Artigo ForzaETH](https://arxiv.org/abs/2403.11784) · [Licença MIT da implementação ROS Noetic](https://github.com/ForzaETH/race_stack/blob/ros-noetic/LICENSE).

## Controle, identidade e disputa

Na linha livre, o controlador mira um ponto futuro na spline a partir do vetor de velocidade. Combina a curvatura do Pure Pursuit com compensação de slip e erro de guinada. Quando a trajetória diverge, reduz o alvo longitudinal. O acelerador usa erro de velocidade e antecipação da aceleração disponível na saída, estimada com a marcha e o torque. A frenagem antecipa o perfil pela velocidade e pelo tempo de resposta. Se o freio está aplicado, o pedido de acelerador é zero. Em recuperação, o limite do perfil anterior atua como teto. A atuação final é por comandos normalizados, com ABS, TC, pneus e rack do integrador.

Os perfis Fluido, Antecipado e Direto são derivados de uma regra estável por identidade existente. Eles diferem em antecipação visual da trajetória, instante de frenagem e ganho do pedal. A mesma identidade repete o comportamento. Os cinco níveis variam a qualidade da linha, margem de utilização e horizontes de frenagem/seguimento. Em Interlagos, cada nível ficou à frente do nível anterior em ambos os pisos:

| Dificuldade | Linha | Fração do envelope | Seco | Molhado |
|---|---|---:|---:|---:|
| Iniciante | central suavizada | 0,46 | 183,97 s | 223,67 s |
| Intermediário | curvatura | 0,54 | 153,16 s | 186,61 s |
| Avançado | curvatura | 0,59 | 146,56 s | 178,55 s |
| Profissional | tempo estimado | 0,63 | 141,88 s | 172,78 s |
| Elite | tempo estimado | 0,67 | 137,82 s | 167,67 s |

A arquitetura da 3.5.1 mantém corredores absolutos e as regras de fechamento, ultrapassagem e retorno. Quando um adversário entra na janela de segurança, o RacePlanner retoma esses corredores. A janela usa ao menos 110 m à frente e 55 m atrás, aumenta com velocidade relativa e inclui proximidade no espaço físico. A liberação ocorre após dois segundos fora da janela e sem manobra ativa. Carros que já terminaram seguem com o controle pós-chegada de referência. Estilos atuam no controle em ar livre. Preferências individuais de ataque e defesa ainda dependem da lógica existente, que compartilha as mesmas regras entre os perfis.

A primeira transição usava uma janela menor. Mônaco molhado registrou dois contatos e 509 ticks fora, e Spa molhado teve 42 ticks fora no grid uniforme. A janela ampliada removeu esses incidentes nas repetições. A contrapartida é que a maior parte do pelotão permanece no controlador tático em circuitos apertados. O guia de corrida mostra essa diferença e o modo permanece selecionável ao lado do baseline.

## Resultados solo

Todas as linhas receberam os mesmos parâmetros físicos. Setores medidos pelo motor de corrida em segundos. “Acelerador pleno” significa ≥95% do comando, nos pontos de curvatura central absoluta <0,003 m⁻¹ e velocidade >10 m/s. “Freio” é a fração de todos os ticks com comando >2%.

| Circuito | Piso | 3.7.1 | Central 3.8 | Elite 3.8 | Setores Elite | Acelerador pleno 3.7.1 → 3.8 | Freio 3.7.1 → 3.8 |
|---|---|---:|---:|---:|---|---:|---:|
| Monza | seco | 178,59 | 161,13 | 148,31 | 54,88 / 52,70 / 40,73 | 23,4% → 29,6% | 25,3% → 21,7% |
| Monza | molhado | 198,51 | 194,91 | 179,13 | 66,30 / 63,88 / 48,95 | 29,2% → 10,3% | 29,7% → 22,2% |
| Mônaco | seco | 162,72 | 160,58 | 138,30 | 47,82 / 53,90 / 36,58 | 38,5% → 4,0% | 35,5% → 30,1% |
| Mônaco | molhado | 185,76 | 194,71 | 167,89 | 58,09 / 65,28 / 44,51 | 37,3% → 0,0% | 35,5% → 28,0% |
| Interlagos | seco | 166,94 | 152,59 | 137,82 | 44,47 / 53,30 / 40,05 | 33,8% → 25,2% | 28,6% → 23,6% |
| Interlagos | molhado | 187,80 | 185,45 | 167,67 | 53,98 / 64,78 / 48,91 | 36,6% → 8,5% | 29,8% → 21,8% |
| Spa | seco | 236,00 | 213,40 | 197,54 | 60,61 / 73,43 / 63,50 | 31,5% → 26,2% | 29,7% → 23,4% |
| Spa | molhado | 265,38 | 259,67 | 240,20 | 73,40 / 89,43 / 77,36 | 39,0% → 4,1% | 32,9% → 22,5% |

O tempo passou a ser menor em oito de oito voltas. A mediana das reduções pareadas é 12,86%, e três voltas molhadas individuais ficaram abaixo de 10%. A fração de freio caiu em todos os casos. Com a antecipação de acelerador, a maioria das voltas reduziu mais 1–2 s em relação ao primeiro candidato. Ainda assim, a meta de subir a fração de acelerador pleno ficou aquém em sete casos. Esse indicador depende da velocidade de entrada na reta, do quão perto o carro está do alvo e da necessidade de frear para a curva seguinte. É uma lacuna mensurada, sem atribuir todo uso parcial a potência ociosa.

| Interlagos seco | 3.7.1 mínima / ápice / saída | 3.8 mínima / ápice / saída | Diagnóstico 3.7 mínima / ápice / saída |
|---|---|---|---|
| C1 | 46,60 / 46,63 / 66,35 | 63,23 / 63,28 / 74,11 | 84,43 / 86,59 / 87,15 |
| C3 | 80,86 / 81,49 / 136,85 | 87,09 / 115,67 / 159,54 | 151,18 / 151,74 / 156,18 |
| C6 | 56,43 / 56,43 / 65,46 | 82,66 / 83,42 / 86,65 | 94,12 / 97,86 / 96,82 |

Velocidades em km/h. O ganho da C3 aparece mais na tangência e na saída. A passagem competitiva ainda cede ritmo em C1 e no início da C3 em comparação com os ensaios isolados. Nenhuma dessas tabelas usa uma volta humana V1 como objetivo.

A linha prevista afastou-se do centro em até 2,84 m em Monza, 3,78 m em Mônaco, 1,30 m em Interlagos e 2,36 m em Spa. O erro lateral p95 medido da trajetória executada à spline ficou entre 0,51 e 0,84 m nos oito casos, com máximo global de 1,49 m. Embora o corredor esteja disponível, a busca nesta família de splines usou apenas parte da largura útil, sobretudo em Interlagos. O perfil reduz tempo em frenagem, mas o caso de entrada/saída ideal ainda requer testar linhas com outras famílias de tangência.

## Pelotão e custo

Foram repetidos 13 ensaios táticos, quatro cenários históricos, quatro corridas uniformes, quatro variadas e grids extras de 2 e 4 em Interlagos, com checkpoints de 30, 60, 120, 180, 300 e 360 s onde a duração permite. Os 27 casos ficaram sem saídas, saltos de projeção ou sobreposição. Contatos ficaram restritos aos dois do estresse conhecido. Os ensaios táticos mantiveram sete passes, e as corridas variadas mantiveram 12. A abordagem coloca mais carros em linha livre quando há separação suficiente, mas não elevou o total de ultrapassagens.

| Grid variado | Mediana de volta 3.7.1 → 3.8 | Passes 3.7.1 → 3.8 |
|---|---:|---:|
| Monza seco, 10 | 191,03 → 182,50 s | 4 → 4 |
| Mônaco molhado, 20 | 219,62 → 219,62 s | 0 → 0 |
| Interlagos seco, 10 | 182,40 → 185,53 s | 2 → 2 |
| Spa molhado, 20 | 290,47 → 290,71 s | 6 → 6 |

Nos grids uniformes, as medianas de volta ficaram dentro de 0,12 s do baseline, embora a dianteira tenha ganhado tempo em Monza, Mônaco e Spa. Em Interlagos variado, o líder avançou e a mediana piorou 3,13 s. Na variante de Mônaco com 20 e ritmos variados, todos os ticks tiveram controle tático. Esses resultados motivam manter a fase parcial.

A execução Node instrumentada da versão final consumiu aproximadamente 8,0 e 14,9 ms de CPU por segundo simulado nos grids de 2 e 4. Nos grids uniformes de 10, foram 34,5–38,7 ms/s. Nos de 20, 68,4–78,2 ms/s. Nos grids de 20 com ritmo variado, 101–122 ms/s. A preparação da trajetória nas oito sessões solo, com cache frio, levou 152–565 ms nessa medição. Os JSONs incluem CPU, tempo de relógio, estágios da IA e custo da física. O Node rodou sobre Windows com frequência de 60 ticks/s e oito subpassos. Os valores não medem latência de renderização e não substituem o gate RAF.

## Navegador e preservação

Em **Corrida rápida → Physics V2 — Laboratório**, o seletor **IA dos adversários** oferece Referência 3.7.1 e os cinco níveis 3.8. O overlay opcional desenha centro, bordas, linha com perfil de velocidade, marcadores planejados de freio/ápice/aceleração, histórico da trajetória executada e utilização dos pneus do bot em foco. O desenho usa a câmera 2D existente. A referência visual descrita no anexo não veio como arquivo de imagem. O trabalho utilizou o comportamento textual solicitado e comparações físicas.

O Chrome automatizado verificou teclado durante corrida com adversário, classificação, overlay e bandeirada. A Iniciante completou Interlagos em 183,97 s e a Elite em 137,82 s. As duas execuções Elite no mesmo Chrome produziram `d0da83d246b5ef89bab9e1bea39c5f5bb2da892ab767016393393215f3f1c459`. Os dados permanecem no laboratório. A medição visual em navegador não constitui uma avaliação humana.

Em dois carros, as cadências simuladas de apresentação 30, 60 e 144 Hz, incluindo uma execução com a ordem do grid invertida, produziram os mesmos hashes nos checkpoints de 30, 60 e 120 s. O hash da última amostra foi `a0c42951e4c01a8dbc369a5a1d2b0dbe429c3983718ba061c156ae7f0d45d90a`.

Três repetições headless com 10 carros em Interlagos seco e 20 em Mônaco molhado mediram janelas de aproximadamente cinco segundos de largada ativa. O p95 RAF foi 16,80 ms nas seis amostras. O trabalho por frame ficou entre 5,3–5,6 ms no grid de 10 e 3,5–5,4 ms no de 20. Nenhuma dessas janelas pausou ou registrou frames acima de 50 ms. São circuitos/condições distintos, portanto não indicam que duplicar o grid reduza o custo. Não atingiram 16,7 ms e não substituem a referência histórica de apresentação.

| Verificação | Resultado |
|---|---|
| V2 e instrumentação | 108/108, incluindo 104 herdados e quatro novos |
| GT3 e controles | 51/51 |
| Multiplayer | 19/19 |
| ML2.2/lineage, ML3.5, ML3.6 | 35/35, 19/19, 11/11 |
| Benchmark V1 | 40 cenários, idênticos após normalizar somente CRLF para LF |
| Replays Senna e Verstappen | Idênticos |
| Build e exclusão do laboratório em produção | Passaram. JS e CSS idênticos byte a byte aos da 3.7.1 |
| Browser legado | 16/16 funcionais, 6/6 determinismo, 25/25 corridas com hashes finais e checkpoints históricos idênticos |

O fingerprint da física é `2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db`. O SHA-256 do benchmark V1 normalizado é `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3`. Os replays produziram `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312` e `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60`. A identidade de código da nova IA é `b10e5490306935f3a4ab5157b1a8bc21d9a3049f2517053d425416ffe87e274d`, derivada do mapa ordenado de hashes do controlador, gerador da linha e runtime. O adaptador e seus testes anteriores são preservados byte a byte. A integração do laboratório ganhou configuração e overlay próprios.

As tentativas iniciais do browser legado tiveram timeouts de carregamento ou de avanço em tempo real. A cópia local `browser-offline.mjs` espera a API do laboratório por polling e usa a velocidade observada para sincronizar a primeira tecla. Os cenários, hashes, comparações e asserts históricos foram mantidos. A primeira tentativa do replay Verstappen excedeu seu orçamento durante a execução paralela. A repetição com carga menor respeitou o mesmo orçamento e reproduziu seu hash.

Os arquivos da implementação são `src/ai/gt3V2RacingLine.js`, `src/ai/gt3V2Competitive.js`, `src/lab/v2Race.js`, `src/lab/session.js`, `src/lab/browserV2.js`, `src/lab/racingLineOverlay.js` e `scripts/test_gt3_v2_competitive.js`. A base da física, direção Precisão 3.7.1, captura V3 e os módulos da IA V1 ficam preservados. O código dos perfis novos não é enviado aos bots históricos ou ao diagnóstico de curva.

O snapshot inicial, a referência e o manifesto de entrega ficam em `Quick-grid-validation/gt3-phase-3-8/`. Os ensaios e logs estão na pasta ignorada `simulator/.harness/logs/phase-3-8/`. `solo.mjs`, `packs.mjs`, `levels.mjs` e `verify-browser.mjs` reproduzem as comparações. As séries por tick estão comprimidas por circuito e piso, e o resumo dos grupos foi preservado com checkpoints de cada execução.
