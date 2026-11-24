# Quick-grid — Fase 3.6 · Physics V2 no navegador

## Escopo e preservação

A implementação usa o checkout permanente `simulator/` e a branch local
`codex/gt3-physics-v2-phase-3-6`, a partir de HEAD
`f55fe10f101c0a87b2a935c70045cd9081ca0060`. `main` continua em
`cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. Não houve commit ou publicação.

O baseline aprovado foi preservado em `Quick-grid-validation/gt3-phase-3-6/`:
`baseline-source.zip` contém 300 arquivos rastreados e não rastreados, com todos
os conteúdos conferidos por SHA-256 após a criação. Dependências, Git, credenciais
locais e artefatos ignorados não foram duplicados. Os arquivos históricos continuam
nos seus locais; o inventário verificado da organização anterior e os manifestos
3.5.1 registram suas evidências. `snapshot-manifest.json` registra os hashes,
branch e referências anteriores. Nenhum worktree adicional foi criado.
O caminho `Quick-grid-phase-3-5-1` citado na especificação já havia sido realocado
para `simulator/` pela organização anterior. O isolamento segue essa decisão:
snapshot compacto verificável, branch local e módulos experimentais próprios.

Antes da extração do núcleo, os 61 testes V2 passaram e os 40 benchmarks V1
reproduziram o arquivo histórico byte por byte, na mesma serialização LF.

Durante esta fase, o usuário relatou frenagem excessiva e retomada lenta dos bots
**na corrida normal V1 em Interlagos** e informou uma volta humana de **66 s,
sem boost e com erros**. Essa é uma referência informada pelo usuário, não uma
medição automatizada desta entrega. Após esclarecer o conflito com a preservação
V1, o usuário escolheu concluir a Fase 3.6 mantendo a V1 e separar essa correção.
Não houve ajuste do ritmo da V1 nem remoção de boost nesta fase.

## Auditoria e arquitetura de integração

| Componente existente | Utilização na V2 |
| --- | --- |
| Vite e `src/main.js` | Mesma aplicação e mesmo documento; entrada lazy restrita ao desenvolvimento local |
| `game.js` | Encerramento da sessão anterior; dois hooks de descarte ao voltar ao menu ou iniciar a V1 |
| `track.js` e `f1Tracks.js` | Mesma geração de pontos e renderer de circuito; adaptador cria a geometria física equivalente |
| `canvas.js`, `camera.js`, `carAppearance.js` | Mesmo canvas, câmera e sprites; adaptador visual converte m/s em m/tick somente para a câmera |
| `minimap.js` e HUD existente | Reutilizados com dados visuais copiados, velocidade SI convertida em km/h, marcha e RPM reais |
| `controlBindings.js` | Mesmos bindings e remapeamento; adaptador próprio emite apenas direção e pedais |
| Game loop V1, `Car.update`, ghost e recordes | Não executados pela sessão V2 |
| Multiplayer e captura humana V3 | Não recebem estados, comandos ou resultados V2 |

O núcleo da corrida da Fase 3.5.1 foi extraído para `src/lab/v2Race.js`.
`scripts/gt3_v2_race.js` conserva a API headless, o contexto Node e SHA-256 Node.
O navegador e os testes headless executam esse mesmo núcleo: mesmo mundo, mesmas
forças, pneus, materiais, CCD, controlador e RacePlanner otimizado. Não foi
implementada uma segunda dinâmica de veículos no renderer.

`session.js` envolve o núcleo com countdown, comandos humanos, término,
classificação, poses visuais e hash WebCrypto. `circuit.js` reproduz a ordem dos
pontos e as bandas da geometria headless. `browserV2.js` conecta o ciclo de vida,
o canvas, o HUD e os controles ao frontend existente. `replay.js` permite executar
as mesmas descrições e entradas por tick no Node e no Chrome.

## Seleção e proteção de produção

No desenvolvimento local, abra **Corrida rápida → Physics V2 — Laboratório**.
Escolha circuito, seco/molhado, dirigir/observar, total de carros e voltas antes
de entrar. Há grids de 1, 2, 4, 10 e 20 carros; dois carros em modo observar são
dois bots autônomos. Não existem perfis ocultos de potência ou aderência.

A entrada exige `import.meta.env.DEV` e hostname `localhost`, `127.0.0.1` ou
`[::1]`. Não há flag persistida para ativação automática. O build padrão elimina
o import dinâmico e os controles V2. Uma query `?physics=v2` ou uma propriedade
extra passada ao início de corrida não ativa a V2 no build padrão. A sessão
rejeita criação quando há uma sessão online.

O início encerra a V1 e seus coletores antes de criar a sessão. A V2 não preenche
`state.cars` com veículos autoritativos nem chama o integrador V1. O único loop
ativo dessa sessão pertence ao laboratório. `AbortController` remove listeners,
o RAF é cancelado e as referências são descartadas no encerramento. HUD e estado
visual do circuito são restaurados antes do retorno à V1.

## Jogador, bots e controles

O teclado traduz bindings existentes para `steer ∈ [−1,1]`, `throttle ∈ [0,1]` e
`brake ∈ [0,1]`. Valores não finitos ou fora da faixa são sanitizados. No plano
de desenho do jogo, Y cresce para baixo: direção negativa produz a curva à
esquerda na tela. O código de entrada não escreve posição, velocidade ou guinada.

O jogador usa câmbio automático, ABS e TC do modelo V2. RPM, marcha, slip,
guinada e superfícies vêm da dinâmica. Não são simulados câmbio manual, marcha à
ré, boost ou dispositivos que a aplicação ainda não suporta. O suporte validado
é teclado com bindings padrão e remapeáveis; não se declara suporte a gamepad.
O cronômetro mostra a volta em andamento e o tempo final após a bandeirada; o
overlay informa a última volta completa e o checkpoint. Os resultados guardam
tempos de todas as voltas e setores em memória, inclusive em sessões de duas voltas.

Os bots usam o controlador e o RacePlanner C aprovados. A entrada humana substitui
somente os comandos daquele piloto, sem executar uma política bot oculta para
movê-lo. Após a bandeirada do jogador, o controlador assume o movimento de cooldown,
com a mesma lógica física dos bots finalizados. Champions V1 não são carregados.

## Tempo, pausa e descarte

O relógio acumula tempo de apresentação e agenda ticks de **60 Hz**, cada um com
**oito subpassos**. O RacePlanner continua em **10 Hz** e a segurança imediata em
60 Hz. Um countdown de 180 ticks de sessão não aplica forças nem cronometra a
corrida antes da largada. A ordem física é a mesma do headless.

Poses anteriores e atuais são interpoladas para desenhar. A interpolação não
altera o mundo e as cópias usadas por câmera e minimapa não são devolvidas ao
integrador. A atualização do HUD é limitada a aproximadamente 10 Hz.

Pausa manual, perda de foco, ocultação, congelamento e saída da página limpam os
comandos mantidos e suspendem o relógio. Um intervalo de frame superior a 250 ms
também pausa. O tempo suspenso é descartado; a retomada exige ação explícita e
estabelece uma nova âncora de tempo, sem milhares de ticks de catch-up. Os eventos
seguem os estados descritos na [Page Lifecycle API do Chrome](https://developer.chrome.com/docs/web-platform/page-lifecycle-api).

O ensaio automatizado usa uma aba realmente colocada em segundo plano antes de
solicitar congelamento via CDP. Pedir freeze a uma página ainda visível não
reproduziu essa transição no Chrome usado; a tentativa está preservada no log
exploratório e não foi apresentada como validação bem-sucedida.

## Classificação, chegada e isolamento de dados

A classificação reutiliza o progresso longitudinal e as passagens pelos três
checkpoints por volta. Os tempos usam ticks de simulação, não `Date.now`. A ordem
de chegada é congelada pela passagem física; carros finalizados continuam
fisicamente ativos enquanto outros participantes correm. Ao terminar o grid,
toda a sessão encerra. O limite é de 360 s por volta, até 1.800 s; os restantes
são marcados DNF. Não há boxes inventados ou reposicionamento de carros.

Sessões V2 não chamam a API de recordes e não gravam resultados em `localStorage`.
Não alimentam ghost V1, capturas humanas V3 ou políticas persistentes. Os testes
verificam armazenamento inalterado, ausência de requests de escrita e ausência
de coletores ativos. O menu e os protocolos online permanecem os existentes.

## Geometria e renderização

Monza, Mônaco, Interlagos e Spa usam a mesma linha central, largura e bandas de
material do laboratório 3.5.1. As amostras físicas continuam nas quatro rodas.
O HUD mostra materiais em vez de inventar temperatura completa dos pneus V2.
As dimensões físicas permanecem 4,80 × 1,95 m; o sprite não define o colisor.
O adaptador ajusta apenas a escala da arte existente para caber nesse contorno.
Com diagnóstico ligado, uma caixa mostra o contorno físico, sem substituir o
colisor. Não houve alteração da arte ou das dimensões do motor físico.

Não há coordenadas confiáveis de muros reais nesses descritores: suas listas de
barreiras continuam vazias, inclusive em Mônaco. Elementos visuais da pista V1
não são promovidos a barreiras físicas. O overlay informa essa contagem.
Uma pista sintética identificada é usada pelo harness local para apresentar
e verificar um impacto físico contra barreira conhecida, com o mesmo renderer
e mundo V2. A falta de mapas reais de barreiras permanece uma limitação.
O renderer legado pressupõe circuitos fechados; a decoração e a extensão visual
do fixture de reta aberta são simplificadas. A detecção e os resultados de impacto
usam o descritor físico da reta, sem derivar distâncias dos elementos desenhados.

## Determinismo e diferenças entre ambientes

A geometria gerada independentemente no Chrome e no Node coincidiu nos quatro circuitos. No Chrome, os mesmos hashes físicos foram reproduzidos a 30, 60, 120 e 144 Hz, incluindo frames irregulares, profiling e cópias de poses alteradas pelo observador. Uma fita de pedais e direção por tick também foi repetida nos dois ambientes. As seis verificações estão em `browser-determinism.json`.

**Não houve igualdade bit a bit de estado físico entre Node e Chrome.** Node.js 24.11.1 usa V8 13.6.233.10-node.28; Chrome 157.0.8103.79 usa V8 15.7.112.43. Os comandos do primeiro tick são idênticos; as primeiras diferenças aparecem na integração. No tick 1, a maior diferença escalar foi 3.608e-16. A consulta de primitivas mostrou diferenças de um ULP em funções matemáticas:

| Entrada / função | Node | Chrome |
| --- | --- | --- |
| 0.1 / Math.cos | 0.9950041652780257 | 0.9950041652780258 |
| -0.1 / Math.cos | 0.9950041652780257 | 0.9950041652780258 |
| 0.4487989505128276 / Math.exp | 1.5664296956520811 | 1.566429695652081 |
| 0.4487989505128276 / Math.tanh | 0.42091124104853483 | 0.4209112410485349 |
| 5.829822 / Math.exp | 340.2981006185163 | 340.29810061851623 |

Isso é consistente com diferenças entre as implementações matemáticas dos V8; a [especificação ECMAScript permite resultados aproximados dependentes da implementação para Math.cos](https://tc39.es/ecma262/multipage/numbers-and-dates.html#sec-math.cos). Os hashes não foram arredondados, substituídos ou regenerados para esconder a diferença. Não foram alterados Math, pneus ou integração para forçar igualdade.

Nos 25 casos, os estados táticos e demais campos não numéricos coincidiram nos checkpoints comparados. Todos os hashes Node dos checkpoints históricos continuaram iguais aos da Fase 3.5.1. Os hashes Chrome ficam registrados como novos resultados experimentais versionados.

A maior diferença escalar bruta foi 21,089 em um **tempo estimado até conflito** de aproximadamente 334 milhões de segundos, após todos os carros terem terminado Monza. A razão entre distância e fechamento quase nulo é mal condicionada. Ela não representa 21 metros de erro. Nesse estado, a diferença máxima de posição foi 4,55×10⁻¹³ m, velocidade 4,11×10⁻¹³ m/s e orientação 1,07×10⁻¹⁴ rad. `numeric-long-states.json` e `browser-numeric-long.json` preservam os valores brutos e caminhos exatos. Não se declara portabilidade irrestrita de hashes entre versões de V8.


## Corridas, segurança e ultrapassagens

Foram executadas 25 comparações no navegador real: quatro pelotões históricos de 300 s, 13 cenários dirigidos, quatro corridas completas e quatro pelotões de ritmos fixos de 360 s. Os checkpoints históricos 30/60/120/180/300 s foram mantidos; 360 s aparece somente nas corridas estendidas.

Nas 12 entradas de circuito, todos os 180 participantes chegaram. Contatos, sobreposições, ticks fora e saltos de projeção ficaram em zero. O máximo bloqueio contínuo observado foi 1.58 s.

| Grupo / circuito | Última chegada Node (s) | Última chegada Chrome (s) | Mantidas Chrome | Contatos / sobrep. / fora / saltos |
| --- | --- | --- | --- | --- |
| historical / Interlagos-10-dry | 178.230009 | 178.230009 | 0 | 0 / 0 / 0 / 0 |
| historical / Monza-10-wet | 213.425185 | 213.425185 | 0 | 0 / 0 / 0 / 0 |
| historical / Monaco-20-wet | 219.783333 | 219.783333 | 0 | 0 / 0 / 0 / 0 |
| historical / Spa-20-dry | 262.366064 | 262.366064 | 0 | 0 / 0 / 0 / 0 |
| races / Monza-10-dry | 192.409477 | 192.409477 | 0 | 0 / 0 / 0 / 0 |
| races / Monaco-20-wet | 219.783333 | 219.783333 | 0 | 0 / 0 / 0 / 0 |
| races / Interlagos-10-dry | 178.230009 | 178.230009 | 0 | 0 / 0 / 0 / 0 |
| races / Spa-20-wet | 294.516303 | 294.516303 | 0 | 0 / 0 / 0 / 0 |
| varied / Monza-10-dry-fixed-pace | 220.099358 | 220.099358 | 4 | 0 / 0 / 0 / 0 |
| varied / Monaco-20-wet-fixed-pace | 250.533333 | 250.533333 | 0 | 0 / 0 / 0 / 0 |
| varied / Interlagos-10-dry-fixed-pace | 206.206511 | 206.206511 | 2 | 0 / 0 / 0 / 0 |
| varied / Spa-20-wet-fixed-pace | 333.463199 | 333.463199 | 6 | 0 / 0 / 0 / 0 |

As 12 passagens mantidas dos pelotões heterogêneos foram preservadas: Monza 4, Mônaco 0, Interlagos 2 e Spa 6. Esses perfis fixos são os fixtures de qualificação anteriores, explicitamente identificados. O menu normal do laboratório usa todos os pilotos com o mesmo perfil 1, sem diferenças ocultas de velocidade.

| Cenário dirigido | Duração (s) | Mantidas | Abortos | Contatos | Sobreposições |
| --- | --- | --- | --- | --- | --- |
| A-straight | 16 | 1 | 0 | 0 | 0 |
| B-wide-bend | 16 | 1 | 0 | 0 | 0 |
| C-hairpin | 24 | 0 | 0 | 0 | 0 |
| D-three-cars | 20 | 1 | 0 | 0 | 0 |
| E-side-by-side | 16 | 0 | 0 | 0 | 0 |
| F-lost-opportunity | 16 | 2 | 2 | 0 | 0 |
| G-abort | 20 | 1 | 2 | 0 | 0 |
| H-wet | 22 | 1 | 0 | 0 | 0 |
| I-dense-10 | 22 | 0 | 0 | 0 | 0 |
| J-no-opportunity | 16 | 0 | 0 | 0 | 0 |
| risk-earlier-wet | 14 | 0 | 0 | 0 | 0 |
| risk-propagation-wet | 12 | 0 | 0 | 0 | 0 |
| late-compression-wet | 10 | 0 | 0 | 2 | 0 |

O estresse molhado tardio original conserva **dois impactos intencionais/irrecuperáveis**, sem penetração residual ou energia artificial. Os contrafactuais `risk-earlier-wet` e `risk-propagation-wet` ficaram sem contatos. Esses impactos não foram incluídos no gate de corrida limpa.

Além do replay acelerado, o teste funcional dirige por eventos reais de teclado, renderiza todos os circuitos nas duas condições, completa uma corrida física de quatro carros e verifica duas voltas/checkpoints em ensaio sintético. Um carro humano parado termina DNF por timeout. O impacto frontal na barreira sintética foi executado por RAF em tempo real: 1 contato, impulso aplicado e resíduo zero. Nenhum acidente intencional foi escondido como proximidade.


## Performance do navegador

Critérios registrados antes dos experimentos em `gt3_physics_v2_phase_3_6_criteria.json`: três repetições, 3 s de aquecimento físico após a largada e 10 s medidos; referência de p95 ≤16,7 ms para dez carros. Essa meta não foi alterada.

Referência: Windows x64, Intel(R) Core(TM) i5-14500, 20 processadores lógicos, 15.69 GiB de RAM; Chrome instalado 157.0.8103.79, Playwright em headless real, viewport 1280×720 e DPR 1. GPU: NVIDIA T400 4GB; backend ANGLE (NVIDIA, NVIDIA T400 4GB (0x00001FF2) Direct3D11 vs_5_0 ps_5_0, D3D11-32.0.15.8208). As flags desativam throttling de timers e renderer em background; não há CPU ou rede artificialmente reduzidas. `browser-hardware.json` registra GPUs e drivers.

O cenário é Interlagos seca, semente 17, bots autônomos com RacePlanner otimizado ativo. Todos os corpos continuam no mundo e todos os adversários são atualizados. A janela mede os primeiros segundos de corrida após aquecimento, não uma volta inteira. O overlay e a instrumentação estão ligados. Os 15 casos mediram pelo menos 9,5 s de simulação efetiva por janela.

Valores abaixo: mediana de três repetições. FPS mínimo é o menor valor instantâneo 1000/intervalo observado entre todas as repetições. Frame time é o intervalo real de RAF, incluindo cadência de apresentação; não é o custo exclusivo do JavaScript.

| Carros | FPS mediano | FPS mínimo | p50 (ms) | p95 (ms) | p99 (ms) | Frames >50 ms |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 59.88 | 29.67 | 16.70 | 16.80 | 16.90 | 0 |
| 2 | 59.88 | 55.56 | 16.70 | 16.80 | 16.90 | 0 |
| 4 | 59.88 | 56.18 | 16.70 | 16.80 | 16.90 | 0 |
| 10 | 59.88 | 56.18 | 16.70 | 16.80 | 17.00 | 0 |
| 20 | 59.88 | 57.80 | 16.70 | 16.80 | 16.90 | 0 |

| Carros | Tick p95 (ms) | Renderer p95 (ms) | Canvas p95 (ms) | HUD p95 (ms) | Heap JS (MiB) | Grid pronto (ms) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 0.30 | 0.60 | 0.40 | 0.50 | 17.79 | 12.90 |
| 2 | 0.60 | 0.60 | 0.40 | 0.50 | 20.52 | 8.00 |
| 4 | 1.00 | 0.60 | 0.40 | 0.60 | 22.18 | 6.80 |
| 10 | 2.70 | 0.60 | 0.40 | 0.50 | 17.02 | 7.50 |
| 20 | 3.30 | 0.70 | 0.50 | 0.60 | 28.54 | 7.20 |

O renderer inclui o canvas e eventualmente o HUD: as colunas são inclusivas e não devem ser somadas. O relógio libera os comandos após 3 s de countdown. A medição complementar de inicialização observou aproximadamente 3,03–3,06 s até o primeiro tick jogável, incluindo as luzes; `browser-control.json` preserva essas observações.

Distribuição de custo por segundo **simulado**, em ms de parede (médias dos acumulados por janela, medianas entre três repetições). Não confundir com CPU do processo nem com intervalo de frame:

| Carros | Forças | Superfícies | Detecção | Resolução | RacePlanner | Controle | Observação |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2.80 | 1.27 | 0.00 | 0.00 | 0.18 | 0.57 | 2.11 |
| 2 | 3.98 | 2.56 | 1.40 | 0.00 | 2.42 | 0.44 | 2.71 |
| 4 | 6.72 | 4.94 | 1.96 | 0.00 | 5.24 | 0.55 | 3.00 |
| 10 | 12.06 | 10.05 | 3.39 | 0.00 | 18.83 | 1.12 | 5.15 |
| 20 | 20.39 | 18.72 | 5.80 | 0.00 | 21.45 | 1.83 | 7.91 |

O trace DevTools/CDP de cinco segundos com dez carros contém 5262 eventos, 7 MinorGC, total de 3.783 ms nesses eventos e nenhum MajorGC. Eventos internos aninhados não foram somados novamente. `browser-devtools-trace.json.gz` preserva o trace bruto. Uma captura adicional no painel Chrome DevTools, sem throttling e em viewport distinta, registrou CLS 0; seu resumo não substitui a matriz principal.

**Meta formal de dez carros não atingida:** p95 16.80 ms contra 16,7 ms. O controle de página vazia da mesma execução teve p95 17.10 ms e FPS mediano 59.88. A cadência nativa já excede a meta nesse controle; os custos de tick e desenho ficaram abaixo dela nos casos medidos. Isso caracteriza a limitação, sem converter o resultado em aprovação.

A coleta exploratória anterior chegou a p95 de aproximadamente 18,2 ms, também observado na página vazia daquele ensaio. Os arquivos `*-before-render-fit.*` foram preservados. A variação da cadência entre execuções impede atribuir toda a mudança de FPS ao ajuste visual. A matriz final registra os hashes exatos de seus dez arquivos de runtime/harness.

A referência headless 3.5.1 de 97,67 ms de **CPU por segundo simulado** usa Node, outro grid/cenário e outro V8. Não foi comparada diretamente com o p95 de apresentação. O overlay pode ser ocultado sem mudar comandos; a opção de profiling deve ser habilitada na criação para coletar tempos detalhados de IA.


## Regressões e evidências


| Verificação | Resultado | Evidência |
| --- | --- | --- |
| V2: 61 herdados + 9 sessão/browser core | 70/70 | v2-final.txt |
| Frontend real, teclado, HUD, câmera, pausa, duas voltas, DNF, barreira, lifecycle | 16/16 | browser-functional.json |
| Replay/renderização e fita de entrada | 6/6; hashes browser estáveis, Node diferentes documentados | browser-determinism.json |
| Corridas/cenários no Chrome | 25/25; 12 mantidas; estresse separado | browser-races.json |
| Build padrão no Chrome | V2 ausente, query não ativa, V1 inicia | browser-production.json |
| GT3, treino, adaptativo, tráfego, física V1 e controles | 47 + 4 entradas do runner aprovadas | regression-gt3.txt / regression-v1-extra.txt |
| Multiplayer local | 19/19 | regression-online.txt |
| Lineage ML2.2 | 35/35 | regression-contracts.txt |
| ML3.5 / ML3.6 | 19/19 e 11/11 | regression-contracts.txt |
| V1: 16 oficiais + 4 exploratórios + 20 solos | 40 idênticos byte por byte em LF | v1-before-lf.json / v1-final-lf.json |
| Replays Senna / Verstappen | Resultados históricos idênticos | replay-v1-senna.json / replay-v1-verstappen.json |
| Build Vite | Sucesso; laboratório eliminado do bundle padrão | build.txt / dist-default |
| Performance | 15 medições concluídas; meta p95 reprovada | browser-performance.json |
| Integridade | 296 fontes anteriores intactas; quatro alterações explícitas | preservation-final.json |

Nos replays de champions, a comparação usa a metadata histórica imutável do próprio experimento, com a diferença atual de fonte `src/game.js` registrada separadamente. Nenhum champion foi promovido, ativado na V2 ou requalificado automaticamente para o fingerprint de código novo. Os resultados físicos e dados de experimento reproduziram seus SHA-256 anteriores.

O console tem 2 erros preexistentes ao laboratório na preparação V1 e **0 erros novos durante a V2**. Não houve pageerror. A inspeção visual dos screenshots do navegador confirmou o circuito, os carros, o HUD reutilizado, a identificação do laboratório e a barreira sintética. Não se declara um teste manual humano de volta V2; a volta de 66 s é o relato V1 do usuário.

Foram conferidos 6973 arquivos anteriores de evidências e 2536 arquivos arquivados, sem alteração de conteúdo. A baseline-source.zip manteve seu SHA e os quatro arquivos anteriores modificados são exatamente package.json, scripts/gt3_v2_race.js, src/game.js e src/main.js. Física V1/V2, IA V1, backend e manifests mantiveram seus bytes.

| Referência | SHA-256 |
| --- | --- |
| Snapshot ZIP 3.5.1 | 7204ce22bde1445714663f6066e6af84232e3fff7baf8cde9e409131df5ce65d |
| V1 LF | 9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3 |
| Resultado Senna V1 | d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312 |
| Resultado Verstappen V1 | 75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60 |
| Trace final Chrome/CDP | 77c213959b727a7199fddff0539554181d40321b5d45c9de50258d587b371379 |
| Corridas Chrome | 0c7f1ad73d3d732ce1df54ee870f7ce956736f8aabe9c128efdcd4c896842ed7 |
| Matriz de performance final | 2afc35a79dac3021fefcd8c4c1a8a7e3912c6ba7e188147947eaa7c7a2343dcd |

`delivery-manifest.json` registra os hashes dos arquivos finais e dos artefatos. `readiness-final.json` resume gates e limitações. `browser-human.png`, `browser-finish.png`, `browser-synthetic-barrier.png` e `browser-20-car-profile.png` são evidências visuais. O HUD é amostrado em cerca de 10 Hz; uma pausa imediatamente no primeiro impacto pode congelar a última amostra visual anterior.
Uma captura complementar, `browser-barrier-response.png`, usa um circuito sintético
fechado identificado e aguarda a resposta ao impulso antes de pausar: um contato,
um impulso e velocidade de aproximadamente 1,64 km/h após a colisão. Ela mostra
o sprite ajustado ao contorno físico e o HUD após a atualização amostrada.

Comandos no diretório `simulator` (Chrome instalado; nenhum download de navegador é feito):

~~~powershell
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
npm.cmd run test:ai:gt3:browser-session
npm.cmd run test:ai:gt3:browser
npm.cmd run test:ai:gt3:browser-determinism
npm.cmd run test:ai:gt3:browser-races
npm.cmd run profile:ai:gt3:browser
~~~

O comando de profiling conclui a coleta mesmo quando a meta é reprovada; leia `acceptance.tenCarTargetMet`, não apenas o exit code. As saídas de build e testes desta entrega ficaram somente na pasta de evidências. O build padrão não autoriza publicar o laboratório.


Os perfis e os testes de integração são executados em navegador real, com canvas,
eventos de teclado e DOM reais. O método `advanceForTest` é um harness local que
acelera a execução de ticks físicos para completar corridas; não altera o passo,
as forças ou os adversários. Esses ticks acelerados são excluídos da medição de
FPS. A matriz de performance usa RAF e tempo de parede reais.

Não foram executados gates de migração de banco. Não houve alteração no backend,
na autenticação, no banco, no multiplayer de produção ou nos manifests ML.

## Pendência separada — ritmo dos bots V1

O relato humano de 1:06 sem boost em Interlagos fica registrado para uma análise
específica da frenagem e retomada. O diagnóstico preliminar está em
`interlagos-v1-pack-diagnosis.json`: mesma semente 17 e controlador atual, sem
alterar sua lógica. Ele registra velocidades, alvo, envelope, motivo de limite,
tráfego, estado tático e decisões nos intervalos existentes do benchmark.

Nesse cenário de 60 s, o pelotão percorreu mediana de 3.147 m e mínimo de 2.480 m.
O solo histórico Interlagos seco, semente 17, completa volta em 67,23 s. Esses
ensaios não reproduzem, por si, todos os detalhes da sessão relatada pelo usuário.
São referências diagnósticas, não uma correção nem aprovação do ritmo em corrida.
A próxima tarefa de ritmo deverá capturar a configuração efetiva e comparar
entrada, ápice e saída por setor, separando envelope, tráfego e controle de tração.

## Arquivos desta fase

- `src/lab/v2Race.js`: núcleo compartilhado extraído, com hook explícito de comandos humanos e readouts copiados.
- `src/lab/session.js`: sessão, relógio, classificação, interpolação e hash WebCrypto.
- `src/lab/circuit.js`: adaptação dos circuitos existentes para os descritores físicos aprovados.
- `src/lab/input.js`: bindings de teclado para comandos físicos, sem boost ou escrita de pose.
- `src/lab/browserV2.js` e `src/lab/lab.css`: integração opt-in, renderer, HUD, lifecycle e overlay técnico.
- `src/lab/replay.js`: harness comum browser/Node, sem persistência.
- `src/main.js`: import lazy protegido por DEV e hostname local.
- `src/game.js`: dois hooks de descarte; integrador, IA, física e resultados V1 preservados.
- `scripts/gt3_v2_race.js`: wrapper Node e identidade de fontes do núcleo extraído.
- `scripts/test_gt3_v2_browser_session.js`: testes do relógio, entrada, classificação e isolamento.
- `scripts/test_gt3_v2_browser.js`: Playwright, replay, corridas e profiling CDP.
- `package.json`: comandos locais de teste e profiling, sem novas dependências.
- `docs/gt3_physics_v2_phase_3_6_criteria.json`: critérios fixados antes dos experimentos principais.
- Este relatório e o manifesto final registram os resultados e hashes sem reescrever os anteriores.

## Limitações e veredito

**PARCIAL.** A integração experimental é funcional: jogador, bots, materiais, colisões, renderer, HUD, classificação, pausa e descarte operam no navegador. A V1 conserva os 40 resultados históricos e os replays, sem contaminação de recordes, telemetria ou multiplayer.

A meta pré-definida de p95 ≤16,7 ms para dez carros não foi atingida: a mediana de p95 foi 16.80 ms. O controle nativo da página vazia também ficou acima desse limite. A etapa não recebe aprovação completa por arredondamento da meta ou troca retrospectiva da métrica.

Também permanecem limitações declaradas: hashes Node/Chrome diferentes por precisão matemática entre V8; geometria experimental sem muros reais mapeados; calibração GT3 3.4 preliminar; câmbio automático e teclado; janela curta e inicial de profiling; ausência de validação longa em outros navegadores. Há cenários homogêneos sem ultrapassagens, como no baseline aprovado. O HUD usa amostragem, não atualização por subpasso.

Pendências para uma aprovação completa: requalificar a apresentação numa referência desktop cuja cadência nativa comporte a meta, ampliar o perfil ao longo de voltas inteiras e manter a verificação de segurança; definir o contrato de reprodutibilidade entre versões de motores JS sem modificar hashes antigos. A correção do ritmo dos bots V1 em Interlagos permanece uma tarefa separada, conforme a escolha do usuário, usando a referência humana de 66 s sem boost.

Não houve commit, push, merge, migração, deploy, treinamento V2 ou início automático da próxima fase.

