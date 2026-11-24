# Physics V2 — conclusão complementar da Fase 3.6

## Resultado

**PARCIAL.** A integração experimental continua funcional e isolada, e as pendências de coleta durante voltas completas e contrato explícito de replay foram tratadas. A meta original de apresentação p95 ≤16,7 ms com dez carros continua não atendida. O custo JavaScript é uma métrica adicional, não uma substituição do critério.

Este relatório complementa docs/gt3_physics_v2_phase_3_6.md. O relatório, os hashes e as 76 evidências seladas anteriores foram preservados integralmente. A V1, os bots da corrida normal, as equações e a IA V2 não foram alterados nesta continuação.

## Preservação e escopo

Branch codex/gt3-physics-v2-phase-3-6; HEAD f55fe10f101c0a87b2a935c70045cd9081ca0060; main cdf21e8c840c3b9973c7060bd170c1869cc52aa3. Snapshot ZIP de 311 arquivos verificado, SHA-256 31d9311a62c043bc71c868cc0176c0162c16067f58cc2be333c04c883afbee2b. Não foi criado outro checkout ou worktree.

Dos 311 arquivos preservados, 307 permanecem idênticos. As quatro alterações são package.json, src/lab/browserV2.js, src/lab/session.js e src/lab/replay.js. Nenhuma mudança desta continuação em física, controlador, backend, segurança, deployment, manifests ML, src/game.js ou src/main.js. O working tree anterior permanece preservado, sem staging, commit, push ou merge.

## Ajustes locais

- Instrumentação passiva do trabalho total do callback RAF, incluindo ticks, renderização e HUD. Mantidos separadamente intervalos de apresentação, canvas, HUD e ticks físicos.
- Exportação atômica de janelas de perfil com amostras brutas e contador de descarte. Os quantis de volta inteira são calculados sobre todas as amostras, sem média de p95s ou retenção apenas dos últimos quadros.
- Pausa sincroniza imediatamente pose e HUD ao estado físico atual. O HUD continua amostrado a 10 Hz durante condução.
- Ensaios sintéticos usam o comprimento físico correto no HUD. O renderer herdado ainda fecha visualmente caminhos abertos: essa decoração não se transforma em geometria de colisão.
- Diagnóstico informa quando tempos internos de IA não foram coletados, em vez de apresentar zero como medição.
- Versão da casca do laboratório: 3.6-browser-lab-2. A versão física/calibração permanece a anterior, e essa identificação de UI não entra no contrato humano V3.

## Voltas completas e desempenho

Chrome 157.0.8103.79, headless, viewport 1280×720, DPR 1, CPU Intel(R) Core(TM) i5-14500; mesmo desktop da entrega anterior. Tempo de parede e RAF reais; física a 60 Hz com oito subpassos, planejamento a 10 Hz, todos os adversários ativos. Não foi usado advanceForTest, redução de tick rate, redução de oponentes ou controle artificial da frequência de apresentação.

Cada coleta começa no primeiro tick observado após a contagem regressiva, inclui largada, curvas, tráfego e término de uma volta de todos os pilotos. Os intervalos usam timestamps de callbacks RAF, como no critério original; não são uma medição óptica do monitor. Janelas de um segundo guardam os dados brutos. Não houve descarte de amostras nem pausa por suspensão nas corridas qualificadas. Estes são perfis longos adicionais, uma execução por cenário; não substituem as três repetições curtas da matriz histórica.

| Cenário | Carros | Simulação (s) | Intervalos | Apresentação p95 (ms) | Trabalho JS p95 (ms) | Tick p95 (ms) | Render p95 (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Interlagos seco | 10 | 178.23 | 10691 | 16.90 | 5.80 | 4.30 | 1.20 |
| Spa molhado | 20 | 294.52 | 17665 | 16.90 | 9.60 | 8.00 | 1.70 |

O perfil curto anterior apresentou p95 16,80 ms. O novo perfil longo de dez carros apresentou 16.90 ms; as janelas e cargas são diferentes, portanto essa diferença não prova regressão de código. A meta permanece 16,7 ms. Controle da página vazia nesta repetição: p95 16.90 ms. O trabalho JavaScript mede CPU no callback e não inclui toda a fila de composição/GPU, nem garante sozinho a cadência percebida.

Picos também permanecem registrados: Interlagos teve máximo 33.40 ms entre callbacks e 33.30 ms de trabalho JS; Spa teve 99.60 ms e 23.20 ms respectivamente. Spa p99: 17.10 ms entre callbacks, 13.70 ms de trabalho JS. O ensaio longo não coletou trace contínuo; não atribuímos o pico a GC, GPU ou sistema operacional sem evidência. O trace curto da entrega anterior continua preservado, mas não explica automaticamente esse novo pico.

A extração por janela reinicia os buffers de diagnóstico e as bases de contadores, sem reiniciar a sessão física. O overlay mostra estatísticas da janela curta; o custo medido desse overlay não equivale ao seu histórico padrão de até 3.600 amostras. Os dados físicos continuam ininterruptos e o relatório externo agrega todas as janelas. A coleta de dados é parte do custo do experimento e não autoriza prometer a mesma cadência em todas as configurações de UI.

Ambas as corridas terminaram com todos os pilotos classificados e zero contatos, impulsos, sobreposições, saídas de pista e saltos de projeção. Interlagos: voltas entre 166.09 e 169.79 s. Spa: entre 265.38 e 274.08 s. Esses tempos pertencem à V2 experimental e não equivalem à referência humana V1 de 66 s.

A primeira coleta foi interrompida em Spa por recarga de desenvolvimento enquanto o harness era editado. Interlagos já estava concluído e foi preservado como corrida completa. O trecho interrompido de Spa não qualifica. Spa foi repetida com arquivos congelados durante a coleta. A tentativa original, erro, amostras e script original permanecem arquivados, sem ocultar a interrupção.

## Contrato de replay experimental

O namespace gt3-v2-browser-replay-1 pertence apenas à validação do laboratório. O envelope registra fonte, calibração e cenário (geometria, grid, comandos e checkpoints), timestep, ambiente, versão do motor JS e hash de probes Math. O hash bruto SHA-256 continua calculado sobre o estado original, sem arredondar a física.

No mesmo ambiente, o hash e os campos físicos/discretos devem coincidir exatamente. Entre motores diferentes, o resultado é denominado comparação física limitada; nunca paridade bit a bit. Contextos incompatíveis, campos ausentes/novos, contadores, tick, gear, gates, decisões, compromissos, ordem de chegada e eventos discretos divergentes reprovam a comparação. Valores físicos não finitos são rejeitados.

Tolerâncias absolutas pré-registradas no followup_criteria: posição/progresso 1e-5 m; velocidade 1e-5 m/s; ângulo 1e-8 rad; guinada 1e-6 rad/s; roda 1e-4 rad/s; estado normalizado 1e-8; aceleração 1e-5 m/s²; tempos 1e-5 s; impulso 0,001 N·s. Não são aplicadas à simulação ou aos hashes. Campos sem unidade reconhecida permanecem exatos. Novas estruturas precisam de revisão explícita do contrato.

TTC contínuo em plan.risk.timeToConflictS é registrado separadamente como diagnóstico: próximo de velocidade relativa zero, sua divisão é mal condicionada. Velocidade, distância, decisão real e demais campos físicos continuam verificados. No registro longo de Monza, a diferença de ~21 s nesse TTC não representa erro de 21 metros. Os hashes brutos diferentes continuam expostos.

Passaram 12 checkpoints novos em quatro cenários (reta, curva, antecipação no molhado e contato intencional): replay exato Chrome com cadência irregular/profiling e comparação limitada Node/Chrome, incluindo eventos físicos detalhados. Dois checkpoints históricos longos de Monza (300/360 s) passaram no NOVO contrato de comparação, mantendo suas identidades e hashes anteriores; isso não altera o veredito histórico. Não existe promessa de equivalência para todos os navegadores, versões futuras ou todos os cenários possíveis.

## Regressões

| Verificação | Resultado |
|---|---|
| V2: 61 anteriores + 9 sessão + 8 contrato | 78/78 |
| Integração browser: teclado, câmera, HUD, pausa, finalização, DNF, colisão real e descarte | 16/16 |
| Determinismo com apresentação 30/60/120/144 Hz e irregular; tape humano | 6/6 |
| Matriz de corridas V2 | 25/25 |
| GT3, controles e física V1 | 51/51 entradas do runner |
| Multiplayer local | 19/19 |
| Lineage ML2.2 / ML3.5 / ML3.6, diretamente sem wrappers de migração | 35/35 + 19/19 + 11/11 |
| Build e isolamento de produção | passaram |

A matriz conserva 12 casos de circuito com 180 participantes, todos finalizados. Zero contatos/sobreposições/saídas/saltos nos 24 casos limpos. As ultrapassagens mantidas nos grids de ritmo variado permanecem 12. O fixture late-compression-wet conserva dois impactos intencionais, sem exigir zero contatos num teste de colisão inevitável. Todos os checkpoints Node continuam iguais às referências da Fase 3.5.1.

V1: os 16 benchmarks oficiais, quatro exploratórios e 20 solos permanecem idênticos byte por byte após somente normalização CRLF→LF no transporte do arquivo. SHA-256: 9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3. Nenhum arredondamento de valores. Replays históricos Senna e Verstappen mantêm respectivamente d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312 e 75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60. A execução usa metadados históricos imutáveis; não ativa ou promove políticas.

Os assets JS/CSS do build padrão são idênticos byte por byte aos anteriores. O teste de produção confirma que parâmetros e flags V2 não ativam o laboratório. Não houve alterações em dados de recordes, contratos humanos, treinamento, banco ou autenticação. O preview local foi encerrado após a verificação.

## Arquivos e evidências

Modificados nesta continuação: package.json; src/lab/browserV2.js; src/lab/session.js; src/lab/replay.js. Adicionados: src/lab/replayContract.js; scripts/test_gt3_v2_replay_contract.js; scripts/test_gt3_v2_browser_followup.js; scripts/profile_gt3_v2_browser_lap.js; docs/gt3_physics_v2_phase_3_6_followup_criteria.json; este relatório.

Evidências: Quick-grid-validation/gt3-phase-3-6-continuation/ no diretório pai do checkout. full-lap-performance-initial-interrupted.json contém Interlagos completo e Spa interrompida; full-lap-performance-14.json contém Spa completa; browser-followup.json contém comparações de replay; browser-races.json, v2-tests.txt e regression-*.txt registram as regressões. preservation.json e snapshot-manifest.json documentam a preservação. delivery-manifest.json sela os arquivos finais e as evidências, sem modificar o manifesto anterior.

Tentativas não qualificadas foram mantidas: erro inicial de fixture sem identificador, espera insuficiente do teste pelo HUD amostrado e recarga Vite durante a primeira Spa. Os harnesses foram corrigidos, as verificações afetadas repetidas e os resultados finais passaram. Nenhum desses ajustes alterou a física ou a IA.

## Pendências e limites

O desempenho de apresentação ainda não cumpre a meta original. Uma aprovação plena exige medição em referência com cadência compatível ou uma decisão explícita sobre um novo critério, sem reescrever resultados antigos. Estes testes usaram Chrome headless; falta validação longa interativa e em outros motores de navegador.

A calibração GT3 continua preliminar, a geometria não contém muros reais não documentados, e persistem limitações do renderer planar e do controle por teclado. A diferença de ritmo dos bots da corrida normal em Interlagos permanece uma tarefa separada, conforme autorização do usuário; a referência humana de 1:06 sem boost está preservada para essa análise. Não foi iniciado redesign, multiplayer V2, treinamento V2 ou a próxima fase.
