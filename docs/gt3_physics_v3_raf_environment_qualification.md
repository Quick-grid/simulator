# Qualificação do ambiente de RAF · 22/12/2026

**Causa parcial. Gate histórico FAIL, limite inalterado de 16,700 ms.** Nesta máquina até a página vazia ultrapassou o limite em todas as janelas válidas, sem perder um intervalo nominal de 60 Hz. Isso demonstra uma contribuição ambiental neste sistema. Não estabelece a causa exata na máquina da campanha anterior nem exclui custo adicional do laboratório V3.

## Método e ambiente

Windows 10 Home 19045, i7-2600 a 3,40 GHz (4 núcleos, 8 threads), cerca de 16 GiB, NVIDIA GeForce GT 730 com driver 23.21.13.9135. Chrome 159.0.8154.113 visível, ANGLE Direct3D 11, composição, rasterização e Canvas 2D acelerados segundo o navegador. Energia equilibrada. Windows informou 1600 × 900 e 59 Hz inteiros. Em 159 consultas o DWM informou 59978/1000 Hz e período de 166727 contagens a 10 MHz, aproximadamente 16,673 ms. A cadência média do RAF vazio foi 59,981 Hz. Não houve alteração de energia, tela ou relógio.

A referência disponível é `643156c9`. Mantidos o observador de `scripts/browser_pacing_probe.js`, os timestamps do RAF nativo, os argumentos históricos do Chrome, viewport 1280 × 720, DPR 1, aquecimento de 3 s e coleta de 10 s de `scripts/profile_gt3_v2_quick_race.js`. O Chrome informa tela virtual igual ao viewport. O monitor físico foi consultado separadamente. A V1 e a V2 histórica usam dez carros e pista 21. A V1 chama o modo de corrida seco automático. A V2 segue a configuração histórica legacy com linha e profiling ligados. Não é a composição de uma sessão humana.

Amostras brutas agregadas por cenário, percentil em ⌊(n−1)p⌋. Ordem planejada ABC, CAB, BCA para vazio, V1 e V2. Mínimo de 300 intervalos, duração de pelo menos 9.970 ms, sem pausa, estouro, erro de página ou evento de perda de foco. Exigimos também Chrome como processo em primeiro plano nas amostras do Windows. O processo por si só não distingue duas janelas do Chrome. O foco do documento foi verificado em conjunto.

O carregamento foi interceptado pelo Playwright, com resolução local de CSS, variáveis DEV e módulos raw, sem servidor Vite exposto ou API real. O piloto run1 foi interrompido e descartado por falha na expansão de `import.meta.glob`. Em run2 o Windows invalidou as duas últimas janelas e os perfis, apesar do foco informado pela página. Em run3 foram aproveitados o vazio e os perfis. A V2 precisou de nova coleta em run4. As repetições foram em sessões distintas, o que limita o balanceamento. Não houve seleção por desempenho. O protocolo V3 final não está disponível para comparação direta.

## Nove janelas válidas

| Cenário | Intervalos | p50 | p95 | p99 | Máx. | Callback p95 / máx. | Slots perdidos estimados | Long tasks / LoAF |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Página vazia | 1.802 | 16,7 | 16,8 | 16,8 | 16,9 | — | 0 | 0 / 0 |
| V1 | 1.799 | 16,7 | 16,8 | 16,8 | 33,3 | 2,5 / 36,5 | 1 | 0 / 1 |
| V2 histórica | 1.799 | 16,7 | 16,8 | 16,8 | 16,9 | 8,4 / 26,2 | 0 | 0 / 0 |

Tempos em ms. P95 de 16,8 ms em cada uma das nove janelas. Estimativa histórica por intervalo de max(0, arredondar(Δt × 60/1000) − 1). Não equivale à contagem física do monitor. O controle vazio não tem callback de jogo. A V1 teve um quadro longo que o p95 sozinho não revela.

![Distribuição dos intervalos](gt3_physics_v3_raf_distribution.svg)

No vazio, 159 intervalos mediram 16,8 ms e um mediu 16,9 ms. A distribuição observada em degraus de 0,1 ms e a variação em torno de 16,673 ms são compatíveis com um p95 acima de 16,700 ms mesmo sem o jogo. A quantização sozinha não explica toda a variação. Faltam observações para repartir os efeitos de temporização do Chrome, escalonamento, driver e DWM. A máquina não demonstrou margem para discriminar o gate absoluto nessa configuração. Não se subtraíram percentis.

## Carga e apresentação

| Cenário | CPU sistema p50 / p95 | GPU motor mais ocupado p50 / p95 | Heap JS p50 / máx.¹ | Eventos GC / p95 ms | Apresentação p50 / p95 / p99 / máx. ms |
|---|---|---|---|---|---|
| Vazio | 7,6 / 36,1% | 3 / 4% | 4,05 / 13,50 MiB | 1 / 5,844 | insuficiente |
| V1 | 17,4 / 37,9% | 42 / 47% | 7,94 / 13,34 MiB | 42 / 0,983 | 16,671 / 16,712 / 16,732 / 33,341 |
| V2 histórica | 20,3 / 40,3% | 53 / 61% | 11,78 / 22,95 MiB | 39 / 1,587 | 16,673 / 16,722 / 16,751 / 33,322 |

¹ Heap JS p50 e máximo de seis leituras por cenário, antes e depois das janelas. CPU aproximada por soma de processos dividida pelos oito processadores lógicos. GPU por motor somado entre processos. São 15, 17 e 17 leituras, respectivamente. Chrome, ChatGPT, PowerShell, WMI, DWM e antivírus concorreram por recursos. A coleta também consome CPU. Contadores assíncronos do sistema podem apresentar picos anômalos, preservados em bruto. Não representam uso exclusivo do jogo.

Os perfis de CPU e os eventos de trace foram coletados separadamente por 10 s, sem perda de buffer reportada. `Display::FrameDisplayed` forneceu 603 intervalos na V1 e 604 na V2. Na página estática houve apenas dois eventos, sem série representativa de apresentação. Esses eventos do compositor não são leitura óptica. GC conta eventos completos MinorGC/MajorGC do trace, sem atribuição causal a um quadro. A amostragem de pilha da V1 atribuiu 56,1 ms a física e 49,3 ms a desenho em cerca de 10 s. É uma estimativa parcial por nomes de função. Na V2, renderização p95 de 1,3 ms e tick completo p95 de 7,7 ms, incluindo IA. Superfície, forças e detecção somaram respectivamente 846,9, 1.170,4 e 311,2 ms nas três janelas. Rede de jogo e serialização não se aplicam aos controles offline. A medição V3 permanece bloqueada.

## Protocolo prospectivo sem aprovação automática

Manter o gate atual. Em campanha futura, registrar em paralelo o período medido pelo compositor, a cadência RAF vazia e a V1 pareada por máquina. Alternar blocos com V3 solo e cada cliente visível em computador distinto. Usar os mesmos parâmetros de tela, aquecimento e duração. Comparar distribuições por bloco, taxa de slots perdidos por mil intervalos, rajadas de perdas, callback p95/p99 em fração do período e intervalos de apresentação. Repetir blocos com perda de foco. Definir antecipadamente margens de não inferioridade e quantidade de blocos com base na variabilidade da V1, antes de olhar resultados V3. Qualquer substituição do requisito de 16,7 ms depende de autorização explícita. Nenhuma alteração aplicada.

Dados em `.harness/logs/phase-4-7-1/`, incluindo `summary.json`, `host.json`, `run*/os.jsonl`, observações por janela, perfis e capturas. O código em `qualification/` mantém os procedimentos de medição e análise.
