# Physics V2 · Auditoria da arquitetura física

A V2 histórica simula um chassi rígido plano com quatro contatos independentes, tração traseira e estado transitório lateral por roda. A auditoria confirmou que a força aplicada pode ficar abaixo da curva nominal por dois motivos diferentes. O teto de impulso depende do tamanho do passo. A regra de passividade do mundo zera a força quando o estado lateral retardado ainda aponta na direção do fluxo. As duas proteções atuam depois do cálculo de aderência combinada.

## Caminho de execução

```mermaid
flowchart TD
    A["Vite DEV · browserV2.start"] --> B["Relógio fixo · createLabClock"]
    P["Teclado Precision, replay ou piloto"] --> C["createLabSession · sanitização dos comandos"]
    B --> C
    C --> D["createV2RaceRuntime · controles, progresso e gates"]
    D --> E["createV2World.step · comando fixo por tick"]
    E --> F["Projeção das quatro rodas · material de pista"]
    F --> G["v2Vehicle.substep · cargas, direção, rodas e forças"]
    G --> H["Velocidade e yaw rate"]
    H --> I["Avanço de pose e impulsos de contato"]
    I -->|subpasso seguinte| F
    I --> J["finishV2Tick · estado e forças"]
    J --> D
    J --> K["Telemetria, renderização e replay local"]
```

| Etapa | Arquivo e símbolos | Entrada e saída |
|---|---|---|
| Tempo e entrada | [browserV2.js](../src/lab/browserV2.js) · `start`, `frame`. [session.js](../src/lab/session.js) · `createLabClock`, `sanitizeCommand`, `createLabSession`. [precisionSteering.js](../src/lab/precisionSteering.js) · `createPrecisionSteering`. [steering.js](../src/lab/steering.js) · `keyboardSteerLimitRad`, `countersteerLimitRad` | RAF agenda ticks em tempo fixo e pode pausar por suspensão. As teclas produzem pedido normalizado, com limites dependentes do modo, velocidade, condição molhada e direção do fluxo. A cremalheira física recebe o pedido em todos os subpassos |
| Corrida | [v2Race.js](../src/lab/v2Race.js) · `createV2RaceRuntime`. [timingGates.js](../src/lab/timingGates.js) · `createTimingGate`, `forwardTimingPassage`. [fixedStep.js](../src/physics/fixedStep.js) · `fixedStepRunner` | Resolve comandos, controle dos bots, progresso e passagem de setores. A cronometragem finita do solo DEV usa segmento e sentido válidos. A renderização interpola as poses físicas de dois ticks consecutivos |
| Mundo | [v2World.js](../src/physics/v2World.js) · `createV2World`, `candidatePairs`, `advanceContacts` | Ordena IDs, amostra piso nas rodas, atualiza todas as velocidades, avança poses, resolve colisões e agrega telemetria. As forças dos pneus ficam fixas durante segmentos de avanço entre impulsos de contato daquele subpasso |
| Piso e colisores | [v2TrackGeometry.js](../src/physics/v2TrackGeometry.js) · `project`, `sample`, `surfaceIn`. [v2CollisionGeometry.js](../src/physics/v2CollisionGeometry.js) · `carCollider`, `contactManifold`, `timeOfImpact`. [v2Contacts.js](../src/physics/v2Contacts.js) · `solveV2Contacts`, `correctV2Penetration` | A busca em grade projeta na linha central e atribui bandas com transição cúbica suave de atrito e rolamento. O solver de contato usa impulsos normal e tangencial, restituição, avanço varrido e correção posicional. Os circuitos do Lab têm descritor sem barreiras |
| Telemetria e lineage | [handlingReadout.js](../src/lab/handlingReadout.js) · `handlingReadout`. [incidentReplay.js](../src/diagnostics/incidentReplay.js) · `sealIncident`, `replayIncident`. [replayContract.js](../src/lab/replayContract.js) · `replayDigest`, `compareReplayEnvelopes`. [gt3_physics_environment.js](../scripts/gt3_physics_environment.js) · `physicsTrainingContext` | A amostra humana mede estado, controles e forças do último tick. Replays incluem fonte, calibração, cenário, ambiente e estado físico. A captura é selada com SHA-256 e marcada como imprópria para treino. A linha ML aceita permanece independente |

## Referenciais, estado e equações

O estado em SI usa `xM, yM` no mundo, rumo `ψ` em radianos, `vxMps, vyMps` no mundo e yaw rate `r` em rad/s. No chassi, +x aponta à frente e +y à esquerda. No desenho de tela, o eixo visual pode inverter a leitura da rotação. O sinal físico é fixado por `R(ψ)` e por `M_z = x F_y − y F_x`. As rodas estão na ordem dianteira esquerda, dianteira direita, traseira esquerda e traseira direita. São três graus de liberdade do chassi e quatro rotações de roda. Os estados auxiliares incluem quatro slips laterais retardados, quatro escalas de ABS, pressão de freio, ângulo de direção, duas acelerações filtradas para carga, marcha, tempo de troca e número de tick.

| Subsistema | Implementação e equações | Hipóteses e limites |
|---|---|---|
| Fluxo nas rodas | `bodyVelocity`, `wheelMotion`, `ratioAt` em [v2Vehicle.js](../src/physics/v2Vehicle.js). `[u,v] = R(−ψ) V_world`. No ponto da roda `[u−r y_i, v+r x_i]`, depois `R(−δ_i)` para entrar no pneu. `κ = (ωR−u_i)/max(abs(u_i),2 m/s)`, `q = −v_i/max(abs(u_i),2 m/s)`, `α=atan(q)` | O piso de 2 m/s evita divisão instável e altera a física em baixa velocidade. A fórmula lateral usa a magnitude de `u_i`, inclusive no recuo. A direção dianteira é igual nas duas rodas |
| Relaxação lateral | `relaxLateralSlip` em [v2Forces.js](../src/physics/v2Forces.js). `q_next = q + (q_geom−q)(1−exp(−max(abs(u_i),2) Δt/Lσ))`, `Lσ=0,335 m` | Relaxa a tangente do ângulo. A 25 m/s uma constante de tempo vale 13,4 ms, com piso equivalente a 167,5 ms em repouso. A equação carece de estado explícito de energia da carcaça e de relaxação longitudinal |
| Pneu estacionário e combinação | `tireForces` em [v2Forces.js](../src/physics/v2Forces.js). `φ(z) = sin(C atan(Bz − E(Bz−atan(Bz))))`. Entradas `κ` e `atan(q_next)`, parâmetros longitudinais 11/1,65/0,30 e laterais 9/1,38/0,35. A carga efetiva é `3200 (max(Fz,0)/3200)^0,89` em N. A escala de material e chuva multiplica a carga efetiva. A demanda em cada eixo é dividida por `max(1,hypot(φx,φy))`, com tetos de referência `μx=1,38` e `μy=1,42` | Lateral e longitudinal seguem curvas pseudo-Magic Formula com elipse comum. Os dois eixos usam a mesma forma histórica. As diferenças de resposta decorrem de carga, direção, velocidades de contato e torque. A forma carece de camber thrust, torque autoalinhante, temperatura, pressão e desgaste. A projeção radial tem canto na ativação, com força contínua |
| Transferência de carga | `normalLoads` em [v2Forces.js](../src/physics/v2Forces.js). `Fzf = clamp(mg b/(a+b)+D·0,43−m ax h/(a+b),0,mg+D)`, `Fzr=mg+D−Fzf`. Em cada eixo, a roda esquerda recebe metade da carga menos `m ay h·distribuição/bitola`, com contribuição dianteira de 0,55, traseira de 0,45 e limite em zero. `ax,ay` seguem a força específica por um filtro de 75 ms | Modelo quase estático com atraso de primeira ordem. Conserva carga vertical total no plano e admite roda zerada. Usa acelerações do tick físico em eixos de carroceria para transferir carga. Não simula heave, arfagem, rolagem, massas não suspensas, amortecedores, molas, batentes ou geometria de suspensão |
| Motor e transmissão | `powertrain` em [v2Vehicle.js](../src/physics/v2Vehicle.js) e `engineTorqueAtRpm` em [v2Forces.js](../src/physics/v2Forces.js). Rotação do motor é proporcional à média das duas rodas traseiras vezes a relação engatada, com mínimo de 1.200 rpm. Interpolação linear da curva, corte progressivo nos 400 rpm finais, trocas 7.650/3.550 rpm e 0,14 s de corte. Freio-motor escalado por pedal solto, acoplamento com velocidade das rodas e regime. Torque líquido usa relação, transmissão final 3,70 e eficiência 0,90. Divide meio a meio entre traseiras | Seis marchas automáticas, traseiras com rotações distintas e divisão igual de torque. Falta estado de embreagem ou eixo elástico e dinâmica de diferencial autoblocante, como preload, rampas ou torque de bloqueio |
| TC, ABS e freio | `powertrain`, `brakeScale`, `substep` em [v2Vehicle.js](../src/physics/v2Vehicle.js). TC reduz o torque pelo maior excesso de `κ` traseiro sobre 0,095. ABS ajusta a escala por roda acima de 2,2 m/s entre slip de 0,08 e 0,13. Pressão de freio tem resposta de 35 ms e viés 61% dianteiro. Freio desacelera a roda até zero, sem inverter seu giro naquele subpasso. Torque de contato devolve `−Fx R Δt/Iw` à roda | Controladores heurísticos. ABS/TC leem slip prévio ao torque da etapa e o pneu usa rotação livre após motor e freio. O modelo não calcula pressões hidráulicas ou rigidez dos semieixos |
| Aerodinâmica e perdas | `aerodynamicForces`, `substep`. `Drag = ρ V² CdA/2`, `D = ρ V² ClA/2` e rolamento `Σ Crr_i Fz_i`. Vetor de resistência opõe-se ao movimento. Teto `mV/Δt` impede a resistência isolada de inverter a velocidade | Aero usa módulo da velocidade, inclusive em deriva grande, incidência fixa, sem yaw aero, esteira, altura do assoalho ou saturação por atitude. Carga aero não é gravidade nem coeficiente de atrito |
| Forças e momentos | `substep`. Roda aplica `R(δ) [Fx,Fy]` à carroceria. `Σ(x_i Fy_i − y_i Fx_i)` integra guinada. `F_body/m` é força específica translacional, não a derivada completa das componentes em referencial girante. Transforma pela rotação atual antes de integrar velocidades no mundo | Forças internas de pneu/roda trocam energia. O balanço de yaw é no centro de massa. Colisão é um solver separado. No Lab, materiais dependem só da projeção em planta |

## Integração e acoplamento

```mermaid
flowchart LR
    A["Pose, velocidades e aceleração filtrada"] --> B["Fz, rotação, direção e fluxo"]
    B --> C["TC e ABS · torque e slip livre"]
    C --> D["Slip lateral armazenado"]
    D --> E["Curvas puras · elipse combinada"]
    E --> F["Limite de impulso e passividade"]
    F --> G["Forças, momento e aceleração"]
    G --> H["Atualiza velocidades, yaw rate e filtro de carga"]
    H --> I["Avança pose e resolve contatos"]
    I --> A
```

O relógio de jogo resolve 60 ticks/s com subpassos históricos de 1/480 s. A orientação e a posição são avançadas com velocidades recém-atualizadas, a parte semi-implícita de Euler. As forças são avaliadas com estados congelados na entrada do subpasso, com filtros exponenciais e estágios sequenciais para roda, freio e contato. A implementação completa é um operador discreto de primeira ordem com eventos e limites. As propriedades de integração simplética de um Hamiltoniano ideal não se transferem ao conjunto dissipativo de pneus, motor e colisões. [Hairer, Lubich e Wanner](https://link.springer.com/book/10.1007/3-540-30666-8)

`stableForce` limita o módulo do impulso com `|s|/[4(1/m + l²/Iz) + R²/Iw]` no eixo longitudinal, omitindo `R²/Iw` no lateral. `s` é a velocidade de slip em m/s e `l` o braço em m. Assim, o teto em N é proporcional a `1/Δt`. A regra é conservadora e desacoplada entre eixos e rodas. O código adicional do mundo aplica `Fy=0` quando `Fy_nom·v_i > 0`, para garantir que o modelo sem energia elástica explícita conserve `Fy·v_i ≤ 0`. Com a reversão de fluxo, um estado ainda carregado pode manter a demanda nominal do sinal antigo durante vários subpassos. A função `stepV2` isolada, com `worldContact=false`, só aplica o teto de impulso. O replay humano usa o mundo, com a regra de passividade ativa.

## Balanços e limitações verificadas

O script de auditoria recompõe a carga total, força resistente, projeção das forças e soma de momentos em cada subpasso. Verifica também limite elíptico, simetria de curvas puras e potência lateral de contato. A energia acompanhada é `K = ½m(vx²+vy²) + ½Iz r² + ½Iw Σω²`. Nos dois ensaios passivos, o torque aplicado e o freio-motor são zero. O teste registra todo incremento positivo entre subpassos, além da potência de contato. Em ensaios com pedais, o motor e freios abrem o balanço e não permitem atribuir uma mudança de energia à integração pelo valor de K sozinho.

O `handlingReadout` usa forças do último subpasso e recalcula tetos com superfícies da pose já atualizada. Junto a uma fronteira, isso pode produzir utilização aparente diferente daquela efetivamente aplicada. A auditoria de forças usa os tetos fornecidos pelo próprio subpasso. Indicadores de telemetria continuam sintomas, sem atribuição causal automática. O caminho de telemetria e replay permanece histórico.

Interlagos mede 4.311,833 m na linha central da V2 e 4.309 m no WEC. A planta usa 24 m de largura fixa e bandas simétricas. A posição enviada à física contém apenas x e y, embora a pista de origem use relevo no renderer. Na linha de chegada, os gates finitos lidam com uma passagem local inválida. Para a dinâmica, a combinação de pista plana, largura idealizada, projeção por segmento e ausência de cambagem limita comparações com velocidades por curva. A inclinação longitudinal da Subida dos Boxes e a recuperação sobre zebra real exigem dados geométricos adicionais. [Referência externa e mapeamento por distância](gt3_physics_v2_external_calibration_references.md) · [Guia oficial WEC](https://www.fiawec.com/en/news/how-to-watch-the-2026-rolex-6-hours-of-sao-paulo-preview-and-guide/13675)

[Experimentos, resultados e veredito](gt3_physics_v2_phase_3_9_8.md) · [Alternativas técnicas e matriz de decisão](gt3_physics_v2_model_comparison.md)
