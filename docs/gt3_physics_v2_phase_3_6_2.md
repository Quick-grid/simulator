# Quick-grid — Fase 3.6.2

Execução técnica: 24/11/2026. Atualização humana: 25/11/2026. **Veredito: PARCIAL no gate histórico; laboratório funcional para experimentos visuais controlados.** A validação técnica automatizada foi complementada pelo retorno humano geral “Tudo OK”. O teste humano foi relatado pelo usuário, sem captura instrumental ou parâmetros individuais de circuito, grid e condição. O gate histórico não foi atendido. Nenhum critério foi substituído ou aprovado implicitamente.

## Preservação e escopo da execução de 24/11

Checkout único: `C:\Users\eduardo_lino\Documents\ChatGPT\quick-grid\simulator`. Branch `codex/gt3-physics-v2-phase-3-6`, HEAD `f55fe10f101c0a87b2a935c70045cd9081ca0060`; main permaneceu em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. O working tree já continha 13 arquivos rastreados alterados e arquivos não rastreados das fases anteriores. Nada foi staged, commitado, removido ou publicado.

Antes dos ensaios foram preservados e verificados os **323 arquivos preexistentes** em [baseline-source.zip](../../Quick-grid-validation/gt3-phase-3-6-2/baseline-source.zip), SHA-256 `7544d16c3d6a5ffb512f14ed343da2f9dc31e6254eedf79450eb2bc950ff2c67`. A verificação final confirmou esses 323 arquivos idênticos, além das 126 evidências e dos 323 hashes de fonte do manifesto anterior, cujo SHA-256 é `4a9da4423146b05be3166e1f7d66b898a5ac950f671cf84102125f5d444bc5bb`.

**Arquivo adicionado ao checkout nesta fase:** este relatório. Os novos harnesses, capturas, logs, traces, build e manifestos ficam em `Quick-grid-validation/gt3-phase-3-6-2/`. Nenhum arquivo de aplicação, Physics V1, Physics V2, RacePlanner, backend, autenticação, contrato ML, fingerprint ou configuração de deployment foi modificado. As alterações locais antigas no backend e na física continuam preservadas; não são alterações desta fase.

## Ambiente e método

Windows; Intel Core i5-14500, 20 processadores lógicos, 15,69 GiB RAM, NVIDIA T400 4 GB, monitor de referência 60 Hz. Chrome **158.0.8127.37**, visível, viewport 1280 × 720, DPR 1; Node v24.11.1. Servidor Vite local, sem banco ou deploy. Não houve limitação artificial de CPU, aceleração de ticks ou alteração de timestamps RAF.

A matriz usou três repetições por configuração, 3 s de aquecimento e 10 s de medição, no mesmo processo Chrome. Os percentis abaixo agrupam **amostras brutas da mesma configuração**, nunca médias de percentis. V2 em Interlagos seco, controles automáticos, profiling e overlay ligados; física 60 Hz, oito subpassos, planejador 10 Hz. A V1 tem um jogador parado e nove bots: é uma comparação do caminho normal, não uma carga de IA idêntica. A página vazia usa o mesmo observador RAF, sem loop da aplicação.

RAF é o proxy histórico de cadência; não mede diretamente a chegada de cada pixel ao monitor. Trabalho JS é o tempo de parede dos callbacks da aplicação, distinto da cadência RAF e de CPU exclusiva. As corridas completas abaixo tiveram uma repetição adicional por circuito; não foram três voltas completas por configuração. Traces diagnósticos ficam separados das medições sem trace que qualificam desempenho.

## Comparação de desempenho sem trace

Todas as durações em ms; “>50” conta intervalos RAF, não acidentes nem long tasks.

| Configuração | Amostras RAF | RAF p50 | p95 | p99 | máximo | JS p50 | p95 | p99 | >50 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Página vazia | 1693 | 17,70 | 18,30 | 18,60 | 29,40 | — | — | — | 0 |
| Canvas mínimo | 1690 | 17,70 | 18,20 | 18,60 | 18,90 | 0,00 | 0,10 | 0,20 | 0 |
| V1: humano ocioso + 9 bots | 1683 | 17,70 | 18,20 | 18,60 | 105,40 | 1,00 | 1,70 | 2,30 | 1 |
| V2: 1 bot | 1692 | 17,70 | 18,20 | 18,40 | 18,80 | 0,70 | 1,80 | 2,30 | 0 |
| V2: 10 bots | 1691 | 17,70 | 18,20 | 18,60 | 19,00 | 2,20 | 6,70 | 8,10 | 0 |
| V2: 20 bots | 1692 | 17,70 | 18,20 | 18,60 | 19,10 | 2,80 | 7,40 | 9,20 | 0 |

O p95 V2 de dez carros ficou em **18,20 ms**, com repetições 18,20 / 18,20 / 18,20 ms; página vazia em **18,30 ms**. Isso mostra que a cadência acima de 16,7 ms também ocorre sem o jogo. Não demonstra impossibilidade matemática do gate nem prova uma causa específica do sistema operacional/GPU. O crescimento do trabalho JS com o grid continua visível e não é ocultado pela semelhança dos p95 RAF.

### Física, planejador, render e HUD

Faixas entre as três repetições. Planejador/superfícies/forças/detecção: ms acumulados por **segundo simulado medido**, por diferença dos contadores antes/depois. Render/HUD: faixas dos p95 do histórico retido pelo host, que também inclui aquecimento/countdown; não são percentis da mesma janela bruta de dez segundos e não devem ser somados. Subcomponentes do planejador são aninhados e tampouco devem ser somados ao total.

| Configuração | RacePlanner ms/s | Superfícies ms/s | Forças ms/s | Detecção ms/s | Render p95 ms | HUD p95 ms |
|---|---:|---:|---:|---:|---:|---:|
| V2: 1 bot | 0,14–0,27 | 2,31–3,77 | 4,74–6,00 | 0,00–0,00 | 0,90–1,30 | 1,10–1,20 |
| V2: 10 bots | 36,04–41,41 | 18,63–21,37 | 24,29–27,58 | 6,44–7,17 | 1,10–1,30 | 1,00–1,20 |
| V2: 20 bots | 32,90–45,88 | 25,45–34,89 | 28,58–38,18 | 7,61–9,92 | 1,20–1,40 | 1,00–1,10 |

A resolução de contatos acumulou zero nestas janelas de condução limpa. Isso não indica ausência do sistema de colisões: o ensaio de barreira abaixo aplica impulso físico. A quantidade de candidatos e as decisões táticas variam com o grid; os custos não constituem uma curva de escalabilidade com workload fixo.

### Memória e quadros longos

O CDP registrou heap JS usado/total, documentos, frames e nós antes/depois de cada execução, preservados em [criteria-evaluation.json](../../Quick-grid-validation/gt3-phase-3-6-2/criteria-evaluation.json). São amostras do mesmo processo após navegações, sem forçar GC. Retenção transitória de contextos e coleta posterior impedem concluir vazamento ou consumo total com esses deltas. Não medem RSS completo nem VRAM. A matriz teve um intervalo V1 de 105,4 ms e um Long Animation Frame, sem long task observada; V2 não teve intervalos >50 ms nas janelas curtas. A corrida completa de Interlagos teve um intervalo de 106,7 ms e um Long Animation Frame. Esses eventos permanecem explícitos apesar dos percentis favoráveis.

Heap JS usado em MiB, faixa das três repetições; os extremos antes/depois não representam necessariamente a mesma repetição:

| Configuração | Antes MiB | Depois MiB | Delta MiB |
|---|---:|---:|---:|
| Página vazia | 0,96–35,02 | 1,38–6,22 | -28,80–0,42 |
| Canvas mínimo | 1,91–6,82 | 2,55–7,53 | 0,63–0,71 |
| V1: humano ocioso + 9 bots | 6,22–8,83 | 7,41–9,32 | 0,36–1,27 |
| V2: 1 bot | 11,07–15,53 | 10,49–12,40 | -5,03–1,33 |
| V2: 10 bots | 16,07–18,50 | 10,56–17,10 | -6,81–-0,47 |
| V2: 20 bots | 14,81–30,77 | 15,07–28,19 | -15,70–12,03 |

## Ensaios visuais e interativos

**Automação visível não é condução humana.** O [roteiro visual](../../Quick-grid-validation/gt3-phase-3-6-2/automated-visual-review.mjs) e seu [resultado](../../Quick-grid-validation/gt3-phase-3-6-2/automated-visual-review.json) passaram 8/8 verificações:

- Seleção explícita pelo menu Corrida rápida → Physics V2 — Laboratório; Interlagos com dez carros em modo Dirigir.
- Entradas automatizadas de aceleração, direção e freio, observação da câmera, velocidade, RPM, marcha e classificação com dez posições distintas.
- Pausa congela ticks, retomada os avança; reinício encerra o loop anterior.
- Frenagem seca/molhada com a mesma condição inicial de **20 m/s (72 km/h)**, em reta sintética identificada: parada após **15,20 m / tick 98** no seco e **21,89 m / tick 138** no molhado. Comando de freio roteirizado desde o tick zero, dinâmica real em RAF; não é relato de percepção humana nem tempo de volta em Interlagos.
- Ultrapassagem mantida na fixture sintética A-straight, dois carros e 16 s simulados: 1 concluída, zero contatos/sobreposições.
- Impacto intencional em barreira sintética explícita: 1 contato, 1 impulso, 1 contato por varredura, sem ganho de energia de contato registrado. Não se exige zero contatos neste cenário.
- Saída para V1 padrão, HUD AUTO, sem sessão experimental ou toolbar V2 residual; localStorage preservado, zero erros de página e zero requisições HTTP de escrita observadas pelo harness.

Capturas: [HUD Interlagos](../../Quick-grid-validation/gt3-phase-3-6-2/automated-interlagos-HUD.png), [seco](../../Quick-grid-validation/gt3-phase-3-6-2/automated-braking-dry.png), [molhado](../../Quick-grid-validation/gt3-phase-3-6-2/automated-braking-wet.png), [ultrapassagem](../../Quick-grid-validation/gt3-phase-3-6-2/automated-maintained-overtake.png), [contato](../../Quick-grid-validation/gt3-phase-3-6-2/automated-physical-contact.png), [retorno V1](../../Quick-grid-validation/gt3-phase-3-6-2/automated-return-to-V1.png). As imagens registram estados pontuais; não comprovam sozinhas fluidez contínua.

### Corridas completas em tempo real

Bots roteirizados/controlados pela IA existente, sem condução humana; todos chegaram. Percentis RAF limitados à corrida até o último callback da aplicação; frames apenas do observador após a chegada são identificados separadamente no JSON.

| Circuito/grid/condição | Tempo simulado s | Finalizados | RAF p95 / p99 / máx. ms | JS p95 / máx. ms | Contatos/sobreposições/off ticks |
|---|---:|---:|---|---|---|
| Interlagos, 10, seco | 178,23 | 10 | 18,20 / 18,60 / 106,70 | 5,80 / 10,80 | 0/0/0 |
| Spa, 20, molhado | 294,52 | 20 | 18,20 / 18,60 / 106,10 | 5,70 / 12,50 | 0/0/0 |

- **lap-interlagos-10-362-headed.json**: tick 10694; SHA-256 `248db4cc59783e3a4598c43ce44b98662582cba2d047f26d974d1d5315307298`; reinício com 0 finalizados e sessão anterior parada no tick 10694; retorno à V1 com `experimental=false` e HUD `AUTO`.
- **lap-spa-20-362-headed.json**: tick 17671; SHA-256 `37bd985e0d1704f7f2a67f90ffdb7d3c180858a94d31e54cd4857fcd96e6e14a`; reinício com 0 finalizados e sessão anterior parada no tick 17671; retorno à V1 com `experimental=false` e HUD `AUTO`.

Os dois hashes coincidiram com a Fase 3.6.1, sem requalificação. Reinício e retorno à V1 após a chegada foram testados em ambas as corridas. A instrumentação não alterou a sequência física final dessas repetições.

### Condução humana — atualização de 25/11

Em 24/11, foi aberta uma janela dedicada com observador passivo, sem gerar comandos de condução. A janela permaneceu no menu durante os 15 minutos de observação: **0 segmentos V2 registrados**. O [registro original](../../Quick-grid-validation/gt3-phase-3-6-2/manual-observation.json) permanece congelado; não foi convertido retroativamente em uma sessão humana válida.

Em 25/11, o usuário informou **“Já testei e vou relatar os resultados”**. Foi solicitado relato sobre circuito/grid/seco-molhado, direção/aceleração/freio, fluidez, HUD/câmera/pausa, colisões/ultrapassagens, chegada/reinício/retorno à V1 e itens não testados. A resposta foi **“Tudo OK”**. Esse retorno constitui avaliação humana geral positiva por autorrelato, distinta dos oito checks automáticos. O [registro literal](../../Quick-grid-validation/gt3-phase-3-6-2-review-2026-11-25/human-feedback.json) preserva pergunta, resposta e limites de interpretação.

Não foram fornecidos parâmetros ou resultados individuais. Portanto, não se atribuem ao relato tempos de volta, latências, ausência medida de incidentes ou confirmação instrumental de Interlagos/10 e Spa/20 no seco/molhado. A nova janela de revisão também ficou no menu, sem comandos automáticos de condução; não capturou o teste humano já realizado. A percepção geral foi positiva; a cobertura manual por configuração continua não especificada.

## Picos, traces e causalidade

A Fase 3.6.1 permanece preservada, incluindo os traces e a análise dos picos históricos. O intervalo antigo de Spa de 99,6 ms não coincidiu com o máximo JS de 23,2 ms: ocorreram em janelas diferentes. A causa desse pico antigo continua indeterminada. Não atribuímos todo pico à física, GC ou GPU por exclusão.

Há localização nativa comprovada em **outros eventos** do relatório anterior: intervalo de 385,7 ms concomitante a GpuVSyncThread de aproximadamente 385,8 ms de parede / 0,2 ms de CPU e CrGpuMain de 369,4 / 1,2 ms, com callbacks main thread curtos e sem GC coincidente. Outro intervalo inicial de 200,1 ms coincide com raster/GPU de 218,3 ms de parede / 10,2 ms de CPU. Isso localiza uma espera no caminho raster/GPU/VSync nesses eventos específicos; não identifica o componente final de hardware, driver ou scheduler. Ver [análise anterior preservada](gt3_physics_v2_phase_3_6_1.md#8-pico-histórico-de-spa).

Nesta fase, os picos de 106,7 ms de Interlagos, 106,1 ms de Spa e 105,4 ms da V1 ocorreram em medições sem trace. Os máximos JS dessas execuções foram 10,8 ms, 12,5 ms e 8,0 ms, respectivamente. A causa exata desses intervalos permanece **não demonstrada**.

O trace diagnóstico adicional de Spa capturou um **outro intervalo de 141,7 ms**, entre aproximadamente 3612,2 e 3754,6 ms do relógio local. O callback anterior consumiu cerca de 1,8 ms e o seguinte 11,7 ms, avançando ticks 6 → 15 na recuperação normal do acumulador. Houve um MinorGC de **0,245 ms de parede / 0,219 ms de CPU**, insuficiente para explicar sozinho essa lacuna. Ao mesmo tempo, RendererRasterWorker/CrGpuMain executou uma tarefa de **159,0 ms de parede / 8,1 ms de CPU**, encerrando próximo ao retorno do RAF. O trace, sem perda de dados declarada, cobre aproximadamente 484,1–13635,8 ms locais. A correlação localiza novamente uma espera nativa de raster/GPU; não prova por si só bloqueio de uma API específica, defeito de driver, preempção ou saturação física da GPU. Não transfere essa explicação aos intervalos sem trace.

As operações de captura, eventos GC, raster/composição e correlação limitada à cobertura estão em [trace-audit](../../Quick-grid-validation/gt3-phase-3-6-2/single-spa-start-trace-362-headed-trace-audit.json) e [peak-correlation](../../Quick-grid-validation/gt3-phase-3-6-2/single-spa-start-trace-362-headed-peak-correlation.json), com o trace bruto gzip ao lado. Esse ensaio diagnóstico não qualifica os percentis sem trace. Não haver repetição de um pico não comprova sua correção.

Não foi coletado ETW/scheduler do Windows, fila completa de apresentação física ou memória GPU por frame. Em monitor de 60 Hz, a espera por apresentação pode dominar o intervalo mesmo com trabalho JS menor; isso é uma hipótese compatível com parte dos dados, não uma explicação universal. Capturas ricas perturbadas da fase anterior continuam preservadas e não qualificam desempenho. Não há novo defeito de física ou RacePlanner demonstrado que justifique alteração nesta fase.

## Regressões e integridade

| Verificação | Resultado |
|---|---|
| 78 testes V2 + 5 de pacing | 83/83 |
| Browser funcional | 16/16 |
| Determinismo | 6/6 |
| Cenários de corrida | 25/25; hashes e checkpoints Chrome idênticos |
| GT3 e controles | 51/51 entradas do runner |
| Multiplayer | 19/19 |
| Lineage / ML3.5 / ML3.6 | 35/35 + 19/19 + 11/11 |
| 40 benchmarks V1 e dois replays históricos | idênticos na verificação final |
| Build e isolamento de produção | passaram; 1/1 check de produção |

Os comandos exatos e códigos de saída estão em [run-node-regressions.ps1](../../Quick-grid-validation/gt3-phase-3-6-2/run-node-regressions.ps1), [run-browser-regressions.ps1](../../Quick-grid-validation/gt3-phase-3-6-2/run-browser-regressions.ps1), `node-check-exits.json`, `browser-check-exits.json` e [regression-summary.json](../../Quick-grid-validation/gt3-phase-3-6-2/regression-summary.json). ML3.5/ML3.6 foram executados diretamente, sem wrappers de migração de banco. Nenhuma migração foi invocada.

Os 40 benchmarks V1 (16 oficiais, quatro exploratórios de 300 s, 20 solo) são byte a byte idênticos à referência após normalização exclusiva CRLF → LF, SHA-256 **`9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3`**. Os arquivos brutos também foram preservados. Champions: Senna `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312`; Verstappen `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60`. Assets JS/CSS de produção idênticos; laboratório continua restrito ao ambiente local de desenvolvimento. As 24 fixtures de condução limpa mantiveram zero contatos/sobreposições/off ticks/projection jumps; as duas colisões intencionais no cenário molhado e as 19 ultrapassagens mantidas (sete nas fixtures táticas e 12 nos grids de ritmo variado) continuaram verificadas.

Falhas de bootstrap do runner externo, anteriores ao início dos ensaios, foram preservadas em logs próprios. Foi corrigida apenas a resolução de Playwright/caminho do probe nesse harness de evidências; os scripts históricos do checkout não foram alterados.

## Decisão e pendências

1. **Gate histórico: NÃO ATENDIDO.** Limite p95 ≤16,7 ms preservado; resultado V2 dez carros 18,20 ms. Não houve arredondamento para produzir aprovação, substituição de RAF por tempo JS ou reescrita de hashes.
2. **Gate complementar:** ATENDIDO tecnicamente nas janelas da matriz, com funcionalidade automática e corridas completas verificadas; **avaliação humana geral positiva por relato em 25/11**. Picos isolados e limites da instrumentação permanecem documentados. Não há amostra instrumental do teste humano nem detalhamento por configuração; não se publica percentil humano com base em eventos sintéticos ou no relato geral.

**Decisão proposta sobre o laboratório:** funcional para experimentos visuais locais controlados, apoiado pelos testes técnicos e pelo relato humano positivo. Registrar explicitamente circuito, grid e condição nas próximas sessões para ampliar a cobertura manual por configuração. A V2 continua experimental e não é promovida à física padrão. Uma eventual alternativa ao gate histórico pode usar diferença de p95 para página vazia ≤0,5 ms, p99 RAF ≤20 ms, caudas/quadros longos e trabalho JS conforme o arquivo de critérios da Fase 3.6.1, junto à avaliação humana. Essa alternativa é **somente proposta**, não foi adotada como substituta e requer aprovação explícita do usuário. “Tudo OK” não foi interpretado como autorização para substituir o limite de 16,7 ms. Os picos de apresentação ainda exigem investigação nativa se persistirem.

A correção separada de ritmo dos bots V1 em Interlagos continua fora desta entrega, conforme decisão do usuário. Não iniciados: treinamento V2, redesign, multiplayer V2 ou próxima fase. Não realizados commits, pushes, merges ou deploys.

## Integridade da retomada em 25/11

Checkout inicialmente limpo no commit `335c266e5d3f3111a2230d4154de4645639b45c2`, branch `codex/gt3-physics-v2-phase-3-6`, main ainda em `cdf21e8c840c3b9973c7060bd170c1869cc52aa3`. Esse checkpoint havia sido publicado em 24/11 por autorização específica posterior à entrega técnica; **nenhum novo commit, push, merge ou deploy foi realizado nesta retomada**.

Antes de editar este relatório, foram reconferidos os **324 hashes de fonte e 91 arquivos de evidências** do manifesto de 24/11. O código é o mesmo que passou pelas regressões registradas acima; não foram repetidas as suítes apenas pela atualização documental e pelo relato humano. As medições, traces e resultados da tabela continuam datados de 24/11, sem serem apresentados como novas medições de 25/11.

Novo snapshot verificável dos 324 arquivos, sem outro checkout/worktree: `Quick-grid-validation/gt3-phase-3-6-2-review-2026-11-25/baseline-source.zip`, SHA-256 `f35912213648b66372ee0f6d5ee9b7b9429cf87c8a4cc4595795bc7a0cba590f`. A versão anterior deste relatório permanece tanto no snapshot quanto em `gt3-phase-3-6-2/report-as-delivered.md`; o manifesto histórico não foi reescrito. A única alteração no checkout nesta retomada é este relatório. Física V1/V2, RacePlanner, contratos ML e fingerprints permanecem idênticos ao checkpoint.

O servidor local foi reiniciado e o Chrome visível foi observado. O conector Chrome DevTools encontrou conflito de perfil; a janela de revisão usou um contexto Chrome isolado, sem interferir nas abas pessoais. As evidências desta retomada ficam em `Quick-grid-validation/gt3-phase-3-6-2-review-2026-11-25/`.

## Acesso e reprodução

Abrir [Quick-grid local](http://127.0.0.1:5173/) → Corrida rápida → **Physics V2 — Laboratório**. A V1 segue padrão. O servidor de desenvolvimento foi mantido disponível; não é implantação remota.

Evidências: [measurement-summary.json](../../Quick-grid-validation/gt3-phase-3-6-2/measurement-summary.json), [criteria-evaluation.json](../../Quick-grid-validation/gt3-phase-3-6-2/criteria-evaluation.json), [preservation-final.json](../../Quick-grid-validation/gt3-phase-3-6-2/preservation-final.json) e `delivery-manifest.json` (hashes de fonte/evidências, verificados ao selar). Os ensaios devem usar um novo label/diretório ao serem repetidos, sem sobrescrever os arquivos desta entrega. Não repetir as medições simultaneamente a benchmarks CPU ou outra sessão de corrida.
