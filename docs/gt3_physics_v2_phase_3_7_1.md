# Physics V2 — Fase 3.7.1

26 de novembro de 2026

| Avaliação | Veredito |
|---|---|
| Implementação | **APROVADA** nos critérios técnicos e ensaios executados |
| Dirigibilidade humana | **PENDENTE**. O jogador informou que não poderá testar nesta fase |
| Gate RAF de p95 ≤ 16,7 ms | **NÃO ATENDIDO**. Vale o resultado histórico |

## Diagnóstico

O teclado produz −1 (esquerda), zero ou +1 (direita). Ambas as teclas pressionadas produzem zero. Em coordenadas de tela, +Y cresce para baixo e a esquerda solicita guinada negativa. O comando normalizado chega ao rack, que calcula o ângulo solicitado multiplicando pelo curso máximo de 0,46 rad. A física roda a 60 Hz com oito subpassos, resposta do rack de 100 ms e limite de variação de 2,4 rad/s. Telemetria distingue solicitação e ângulo físico aplicado.

O modo bruto pede 26,36° de imediato, inclusive a 160 km/h. No ensaio controlado seco com comando de direção decidido a cada 200 ms, a C1 perdeu controle no tick 64 e a C3 no tick 55. Na C3, o máximo de esterço físico bruto chegou a 0,460 rad e o pico de sideslip a 1,574 rad. Com o mesmo seguidor e os mesmos parâmetros longitudinais, a 3.7 usou até 0,067 rad e passou com pico de sideslip de 0,189 rad. A amplitude digital explica a diferença observada nessa comparação.

Na 3.7, o teto dependente da velocidade já limitava o curso, mas uma pressão curta podia pedir o teto inteiro logo no primeiro tick. A 160 km/h no seco, isso equivale a 2,18° solicitados e 0,34° aplicados no primeiro tick. O novo perfil reduz ambos em 25%, mantendo o teto depois da rampa. A C1 confirma que trajetória também importa. O bot analógico passou com deslocamento inicial +6 m, enquanto a variante anterior do teclado terminou a mesma janela com 97 ticks fora de asfalto/zebra. No centro, a variante anterior acumulou 180 ticks fora e o analógico 21. O controlador analógico ensaiado perdeu controle na C3 seca perto da saída, embora o diagnóstico original e o seguidor digital tenham passado.

O replay no mesmo Chrome reproduziu exatamente os cinco segmentos humanos gravados na Fase 3.7. Nos dois que chegaram à C3, a entrada da janela foi a 129,2 e 117,4 km/h. Houve passagem por escape na transição C2/C3 e perda lateral mais adiante. As gravações mostram aceleração e trajetória diferentes das do bot, que parte do início da janela com velocidade declarada e corrige acelerador a cada tick. Em um segmento humano, o primeiro escape ocorreu a 135,7 km/h com acelerador em 1 e direção solicitada em zero. Em outro, houve sideslip perto de 115 km/h mesmo depois de soltar a direção. Essa evidência localiza os sintomas, sem atribuir todos os incidentes à sensibilidade do teclado. A fita histórica contém comandos após o adaptador. Seu replay testa compatibilidade física e não mede como aquela pessoa dirigiria com o perfil novo.

## Mudança

O laboratório usa por padrão **Precisão 3.7.1**. Os perfis **Progressiva 3.7**, a progressiva anterior e o original bruto continuam selecionáveis na mesma sessão e com o mesmo carro. O adaptador atende apenas à entrada humana de teclado. O bot de diagnóstico usa o mesmo controle histórico, inclusive o seguidor digital da C3. O RacePlanner mantém suas decisões.

A configuração `3.7.1-keyboard-precision-1` em `src/lab/precisionSteering.js` aplica estas regras:

- O teto contínuo dependente da velocidade e da condição da pista vem da Fase 3.7. O curso de 0,46 rad continua disponível em baixa velocidade.
- Até 11 m/s, o pedido digital de direção usa a faixa existente. Entre 11 e 23 m/s, a supressão do início cresce linearmente. A partir de 23 m/s o primeiro pedido normal usa 75% do teto. Uma pressão contínua libera os 25% restantes ao longo de 50 ms de simulação.
- Soltar ou pressionar ambas as direções coloca o alvo em zero de imediato. Ao inverter, a solicitação percorre o zero sob o mesmo limite de 2,4 rad/s. Uma inversão solicitada que se opõe à guinada e se alinha ao fluxo dianteiro pode ampliar a faixa desde o primeiro tick, dentro do curso físico. O critério geométrico é o mesmo da 3.7.
- Pausa, perda de foco e retomada limpam teclas e estado do adaptador. Repetição automática de uma tecla que ficou pressionada durante a pausa não rearma o comando. Um novo pressionamento real volta a ser aceito.

O tempo de pressão vem do índice do tick, sem interpolação por frame. O adaptador só entrega um comando de direção. A V2 continua aplicando a força e o movimento com o modelo físico anterior.

A primeira tentativa de reduzir o início desde 8 m/s prejudicou a aceleração na saída de uma curva molhada. A faixa final começa a 11 m/s e completou o caso. A varredura comparou rampas, frações iniciais, retorno e faixa de velocidade. Um retorno de 1,2 rad/s não melhorou o conjunto selecionado. A entrega usa 2,4 rad/s no retorno e evita uma segunda constante de filtragem além do rack. As escolhas são de interface e foram verificadas por cenários, sem ajuste de μ.

### Resposta medida

Degrau e inversão de comando com velocidade fixa informada ao adaptador. O veículo físico continua livre para se mover. Tempo medido desde o comando até 90% do ângulo estabilizado, cruzamento do zero na inversão ou retorno a 10% do curso solicitado. Resolução de 1 tick.

| Caso seco | Pedido no primeiro tick | Aplicado no primeiro tick | Aplicado ≥90% | Inverte o sinal | Retorna a ≤10% |
|---|---:|---:|---:|---:|---:|
| 160 km/h bruto | 26,36° | 2,29° | 267 ms | 200 ms | 250 ms |
| 160 km/h 3.7 | 2,18° | 0,34° | 233 ms | 83 ms | 233 ms |
| 160 km/h 3.7.1 | 1,64° | 0,25° | 250 ms | 83 ms | 233 ms |
| 90 km/h 3.7 / 3.7.1 | 2,29° | 0,35° | 250 ms | 100 ms | 250 ms |
| 18 km/h 3.7 / 3.7.1 | 2,29° | 0,35° | 333 ms | 283 ms | 333 ms |

Em 90 km/h no primeiro tick, ambas as versões já esbarram na taxa máxima da solicitação. A margem para toques menores depende da velocidade e não traz redução uniforme em todos os casos. Em 160 km/h, um pulso de um tick tem menor deslocamento inicial do rack, ao custo de um tick a mais até 90% quando o comando é mantido. Esse atraso não apareceu na inversão medida.

## Interlagos

Seguidor roteirizado com decisão digital a cada 12 ticks. Os valores da tabela são velocidades em km/h. O mínimo cobre os últimos 45 m antes do ápice até o fim da janela, conforme o ensaio de dirigibilidade. Os valores históricos do bot usam a janela inteira. Passagem limpa exige conclusão, zero ticks fora de asfalto/zebra e pico de |β| inferior a 0,45 rad.

| Caso da 3.7.1 | Inicial | Mínimo | Ápice | Saída | Resultado |
|---|---:|---:|---:|---:|---|
| C1 seca, linha inicial central | 90 | 87,58 | 87,60 | 87,62 | Limpa |
| C1 seca, início +6 m do centro | 90 | 87,73 | 88,10 | 88,21 | Limpa |
| C3 seca | 160 | 151,23 | 151,78 | 156,13 | Limpa |
| C6 seca | 100 | 96,31 | 97,70 | 97,52 | Limpa |
| C6 molhada | 80 | 77,18 | 78,74 | 77,20 | Limpa |
| C1 molhada, centro / +6 m | 90 | — | — | — | Falha nas duas linhas |
| C3 molhada | 160 | — | — | — | Falha, 69 ticks fora |

A C1 foi ensaiada entre 230 e 395 m, com ápice de referência a 320 m. A C3 cobre 475–780 m, com ápice de referência a 546 m. A C6 cobre 1.900–2.130 m, com ápice a 1.988 m e raio local de 40,49 m medido na linha central em ±7 m na fase anterior. O bot analógico da C6 seca entrou a 100 km/h, passou no ápice a 97,86 e saiu a 96,82. A 80 km/h no molhado, esse bot perdeu controle, enquanto ambos os seguidores digitais passaram. Os presets de ensaio seco a 100 e molhado a 80 são referências medidas de avaliação futura da C6. Valem para as condições simuladas e não definem um limite real de GT3.

A comparação por tick está em `physical-trials-final.json`. Registra entrada digital bruta, comando normalizado, pedido em radianos, esterço físico, velocidades no corpo, guinada, slip, força lateral, utilização dos pneus, aceleração, acelerador, freio, posição, erro lateral e folga às bordas. No bot analógico registra comando e forças efetivos. No bot histórico da C3 registra a saída do seguidor antes do rack, sem instrumentar seu seletor digital interno. As trajetórias foram medidas, não impostas.

Uma verificação adicional variou a cadência de decisão do seguidor em 100, 150, 183, 200, 217, 250 e 300 ms. Em 35 combinações, a 3.7 passou 27 e a 3.7.1 passou 28, preservando as 27 anteriores. A frequência de decisão do piloto ainda influencia a trajetória. A igualdade entre 30, 60 e 144 Hz vale para a mesma fita de eventos sincronizada aos ticks físicos.

## Ensaios físicos e de controle

| Ensaio sintético | Seco / molhado | Observação da 3.7.1 |
|---|---|---|
| Reta | 160 / 130 km/h | Sem desvio com entrada neutra. Pulsos medidos à parte |
| Raio constante, 60 m | 85 / 68 km/h | Pico de β 0,103 / 0,109 rad |
| Slalom | 70 / 55 km/h | Pico de β 0,083 / 0,117 rad. Pico lateral de 7,14 / 7,26 m, alcançando a região de zebra |
| Hairpin, raio de 14 m | 38 / 32 km/h | Pico lateral 0,63 / 0,62 m |
| Curva longa, raio de 145 m | 140 / 115 km/h | Pico de β 0,153 / 0,252 rad |
| Dupla mudança de faixa | 80 / 65 km/h | Pico lateral 3,84 / 0,47 m |
| Freio aplicado em curva | 90 / 75 km/h de entrada | Janela de frenagem concluída, com pico de β 0,202 / 0,393 rad |
| Aceleração na saída | 65 / 55 km/h de entrada | Pico de β 0,078 / 0,157 rad |

Os 16 casos passaram também na versão anterior com a mesma definição de janela. O ensaio de freio termina a 85 m para medir a frenagem com direção aplicada. A tentativa anterior exigia completar 178 m após frear, sem voltar a acelerar, e não chegou ao fim, apesar de não registrar perda lateral.

Para sobresterço, o carro parte de 23 m/s com velocidade lateral de −4,5 m/s e guinada de 0,68 rad/s. O seguidor envia contraesterço explícito. Recuperação é a primeira vez que |β| fica abaixo de 0,045 rad e a guinada absoluta abaixo de 0,2 rad/s. A 100 ms por decisão, ambos os adaptadores recuperaram em 0,75 s no seco e 0,88 s no molhado. A 200 ms, em 1,17 s e 1,35 s, respectivamente. Nenhum teste garante a recuperação de uma rodada com trajetória ou velocidade diferentes.

As verificações automatizadas exercitaram os dois sentidos, tecla simultânea, soltar, pulsos, inversão, repetição, neutralização, pausa, perda de foco e reinício. O frontend desse laboratório oferece teclado. A troca de dispositivo de entrada não é suportada no fluxo testado, e a comparação analógica foi feita pelo harness físico. O teste de 30/60/144 Hz avançou o relógio de apresentação e reproduziu fita e SHA-256 idênticos. O Chrome também reproduziu o hash de uma nova fita pós-adaptador gravada com eventos de teclado automatizados.

## Regressões e custo

| Verificação | Resultado |
|---|---|
| V2 e instrumentação | 104/104. Inclui os 99 existentes e cinco novos de teclado |
| Browser funcional, determinismo e produção | 16/16, 6/6 e 1/1 |
| Corridas V2 no Chrome | 25/25 com hashes e checkpoints históricos idênticos. 24 cenários limpos. O estresse molhado mantém dois contatos |
| Bot de diagnóstico | Seis hashes Node iguais à matriz da 3.7. C1/90 e C3/160 secas também reproduziram os hashes anteriores no Chrome |
| Replay humano histórico | 5/5 segmentos idênticos no mesmo Chrome |
| GT3 e controles | 51/51 |
| Multiplayer | 19/19 |
| ML2.2 e lineage, ML3.5, ML3.6 | 35/35, 19/19 e 11/11 |
| Benchmark V1 | 40 cenários idênticos, com normalização apenas de CRLF para LF |
| Champions Senna e Verstappen | Replays idênticos |
| Build | Passou. JS e CSS de produção iguais byte a byte e laboratório ausente |

As verificações de contratos foram executadas diretamente, sem migração. Os hashes completos das corridas, fita e condições instrumentadas estão nos JSONs da pasta de testes. O replay de teclado automatizado em Chrome gerou `260839f97664a2afccc2ce9c07d5b16716f533cc8aa59fc699dacc9753be5a15`.

| Referência | SHA-256 |
|---|---|
| Física V2, perfil 3.4 | `2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db` |
| Benchmark V1 normalizado | `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` |
| Replay Senna | `d9033eba465072a4e5c98affbfc61145cea69c505f6812504f3f8bb5e63bf312` |
| Replay Verstappen | `75e696e4141c1762f002eccb46a3eac8844b33bc069e4979aec2e7a67ffc5a60` |
| Bot C1 seco no Chrome | `0ca635fb3b58ea00598fd43cc34f8b6043d25301d726b8033b593ba5c3f83eaf` |
| Bot C3 seco no Chrome | `6ad3ef2523eef4e789c8e3a10c2ea0756c7e09459fe321544c6be25685e2eb91` |
| Integração de entrada 3.7.1 | `b5740743759dc463c69f0bed7c88a50352b800f06346a1ebf807efd05e0c78bd` |

O fingerprint da integração é o SHA-256 do mapa ordenado de hashes dos quatro arquivos do laboratório alterados/adicionados pelo adaptador. É um registro local de código. O fingerprint físico e os manifests congelados de lineage continuam os mesmos.

Microensaio Node 24.11.1 com cinco pares intercalados e um milhão de chamadas por repetição. A mediana foi de 0,151 µs/chamada na 3.7 e 0,136 µs/chamada na 3.7.1, incluindo o laço e os contextos sintéticos. As medições não são latência de entrada nem apresentação gráfica. O gate RAF histórico continua oficialmente não atendido. A última referência qualificada continua em 18,20 ms de p95 da V2 com dez carros frente ao teto de 16,7 ms.

## Arquivos e evidência

- `src/lab/precisionSteering.js` implementa e versiona a resposta por pressão curta ou mantida.
- `src/lab/input.js` escolhe o adaptador, grava a fita de comandos e limpa as teclas após interrupção.
- `src/lab/steering.js` compartilha o cálculo do curso durante contraesterço entre as duas versões, preservando os valores do perfil e do diagnóstico anteriores.
- `src/lab/browserV2.js` seleciona a versão de teclado e a identifica na telemetria experimental, sem integração com a captura humana V3.
- `scripts/gt3_v2_handling_trials.js` acrescenta amostragem por tick e casos físicos controlados. `scripts/test_gt3_v2_precision_steering.js` cobre entrada, hashes, recuperação e curvas. `scripts/benchmark_gt3_v2_precision_steering.js` reproduz a matriz e o custo.
- O snapshot inicial está em `Quick-grid-validation/gt3-phase-3-7-1/baseline-source.zip`. Foram verificados os 334 arquivos do snapshot, incluindo as 16 alterações e arquivos locais, e as 205 evidências do manifesto anterior. SHA-256 do snapshot `ddebe6e34ebdfd60a7f0f112f440b99b8d125943c26a54a334bd4e65176bd75e`. A branch local da fase usa o mesmo checkout e o mesmo HEAD da 3.7.
- A evidência nova está em `.harness/logs/phase-3-7-1/`, já excluída pelo Git. O benchmark pode ser reproduzido com `node scripts/benchmark_gt3_v2_precision_steering.js` seguido de um novo caminho de saída nessa pasta.

O simulador local fica disponível em `http://127.0.0.1:5173/`, em **Corrida rápida → Physics V2 — Laboratório**. A aprovação humana continua pendente. A V1 segue como padrão e a V2 como laboratório.
