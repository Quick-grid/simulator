# Physics V3 · Auditoria do contato de pneu

**Validação parcial.** O contato da fase 4.0.0 cumpriu os balanços mecânicos e a restrição de aderência combinada. A expansão da matriz mostrou que a lei é contínua e recupera força quando o slip diminui. As evidências de pista e de pneu ainda são insuficientes para qualificar o platô de força, a dissipação transitória ou a resposta no limite como representativos de um GT3 real.

## Da velocidade ao impulso

Em cada roda, a velocidade no contato é a velocidade do CG mais o termo de guinada, expressa no referencial da roda. O slip usado no solver é `s=(u−Rω,v)`. O diagnóstico publica `κ=−sx/Vref` e `α=atan2(v,Vref)`, com `Vref=hypot(u,1,5 m/s)`. O piso contínuo em Vref evita divisão singular em repouso e mantém a resposta nas reversões. O slip publicado é **pré-contato**, depois do motor e freio. A rotação registrada no fim de cada tick é **pós-contato**. Essa diferença é importante ao identificar travamento.

Para cada material, os tetos são `Px=µx mx mw Fref(Fz/Fref)^0,90` e `Py=µy my mw Fref(Fz/Fref)^0,90`, com `mw=1` no seco. A forma normalizada da lei é `F=−Pz/√(1+zᵀz)`, com `P=diag(Px,Py)`, `z=Ps/H` e `H=(Px+Py)Vref/(2k)`. No passo implícito, substitui-se `s` por `s+WJ`. O sistema resolve `(λI+Δt PWP/H)n=−Ps/H`, `n=P⁻¹J/Δt` e `||n||²+1/λ²=1`. O intervalo `[1,hypot(1,zx,zy)]` e 24 bisseções fixas garantem custo limitado. O extremo superior é usado na aplicação. O limite é uma elipse, com `nₓ²+nᵧ²≤1`.

O chassi resolve as quatro rodas a partir das mesmas velocidades translacionais e de guinada, antes de aplicar a soma de impulsos. A massa efetiva usada por contato é `W=4(I₂/m+llᵀ/Iz)+diag(R²/Iw,0)`. A majoração por quatro obtida por Cauchy limita a energia quadrática da aplicação simultânea real. A reação na roda é `−Jx R` e no chassi é `R(δ)J` mais seu momento no CG. A soma fecha em N·s e N·m·s. O termo fora da diagonal permite pequena resposta cruzada no subpasso mesmo com slip inicial nulo em um eixo, dependendo do braço e da rotação. Essa resposta desaparece continuamente com a força e com o passo. Em repouso simétrico, as quatro forças ficaram exatamente em zero. [Contato V3](../src/physics/v3/tire.js) · [Integração e observação](../src/physics/v3/vehicle.js) · [Derivação da fundação](gt3_physics_v3_mathematical_model.md)

## Curvas, carga e passo

A grade tem 37.200 pontos, com `κ=0…0,24`, `α=0…30°`, quatro cargas de 1,6 a 6,4 kN, asfalto, zebra, grama, ambos os climas e quatro ou 32 subpassos. É um ensaio do operador implícito a 24 m/s com estado instantâneo controlado. As abscissas são slips antes da aplicação do impulso. Os resultados não são curvas de bancada em regime estacionário.

| Asfalto seco, 3,2 kN | Quatro subpassos | 32 subpassos |
|---|---:|---:|
| Fx em κ 0,10 e α 0° | 2,671 kN | 3,291 kN |
| Módulo de Fy em κ 0 e α 8° | 3,881 kN | 3,918 kN |
| Fx e módulo de Fy em κ 0,10 e α 8° | 1,873 / 3,525 kN | 2,209 / 3,394 kN |
| Utilização em κ 0,24 e α 30° | 0,99109 | 0,99137 |

O limite nominal nessa carga é 4,416 kN longitudinal e 4,544 kN lateral. Dobrar a carga aumenta os dois tetos por `2^0,90≈1,866`. O aumento sublinear está implementado e testado. A diferença de Fx entre 4 e 32 confirma a atenuação do operador em passos mais grossos. A convergência das trajetórias permaneceu dentro do critério, mas sem medição de força transitória comparável o tamanho da dissipação física segue aberto.

![Forças puras, curvas de combined slip e teto com carga](gt3_physics_v3_phase_4_1_0_forces.png)

![Superfícies de força longitudinal e lateral em slip combinado](gt3_physics_v3_phase_4_1_0_combined.png)

O círculo é o caso de tetos iguais. A elipse preserva os tetos distintos e permite contabilizar a reserva por eixo da força. Brush e Fiala dão interpretação mecânica ao crescimento de força e à saturação. Modelos transientes de Brush representam relaxação, deslizamento na área de contato e efeitos de história que faltam neste núcleo. Magic Formula depende de dados multivariados para representar efeitos pós-pico, de carga e cambagem. A lei da V3 tende a um platô e recupera força sem estado de carcaça. Os resultados sustentam a continuidade e a passividade da aproximação, com validação externa ainda limitada. [Chalmers · combined slip](https://research.chalmers.se/publication/520229/file/520229_Fulltext.pdf#page=134) · [Romano et al. · Brush transiente](https://www.tandfonline.com/doi/full/10.1080/00423114.2022.2057335) · [Project Chrono · Fiala e Magic Formula](https://api.projectchrono.org/wheeled_tire.html)

## Cargas verticais

No piso plano em repouso, a distribuição é 44% à frente e 56% atrás, estimativa de calibração. O CG de 0,33 m e o entre-eixos de 2,507 m definem a transferência longitudinal `m ax h/L`. Com aceleração, a carga migra para trás. Com frenagem, migra para frente. A transferência lateral `m ay h froll/t` usa as bitolas estimadas de 1,67 m e 1,65 m e fração de transferência de 55% no eixo dianteiro. A carga migra para o lado externo. A parcela de downforce dianteira é 43% da carga aerodinâmica total. Os clamps de roda e eixo respeitam a soma `mg + downforce`. O filtro das acelerações tem constante de 75 ms. É uma transferência quase estática, sem graus de liberdade de suspensão, rolagem, arfagem, cambagem ou dinâmica vertical da roda.

O ensaio que zera a memória de carga a cada tick é uma ablação parcial. O filtro continua a atuar entre os quatro subpassos. Em aceleração molhada, a guinada máxima subiu de 3,58 para 4,16 rad/s. Na frenagem assimétrica molhada, o pico de deriva caiu de 144,23° para 64,97°, com distância de 42,60 m perante 43,28 m. A partição de carga influencia a resposta, e retirar memória teve efeitos opostos nas duas manobras. O resultado é insuficiente para justificar trocar o filtro ou aumentar aderência.

O erro máximo na soma de carga foi 4,4 × 10⁻¹² N e o de impulso translacional 1,2 × 10⁻¹¹ N·s. O maior resíduo angular foi 6,7 × 10⁻¹³ N·m·s. O contato manteve o limite de energia de 10⁻⁷ J inclusive em piso dividido. Os resíduos positivos máximos foram subnormais, menores que 10⁻³⁰⁰ J. A utilização máxima foi 0,999999. A Porsche publica massa nominal de 1.265 kg sujeita a BoP, potência aproximada de 416 kW, dimensões de pneus, freios e sistemas de assistência. O torque sintético, a curva de força, os coeficientes de superfície e o mapa aero permanecem estimativas. [Ficha Porsche 911 GT3 R 2026](https://newsroom.porsche.com/dam/jcr%3Aec2285b8-f956-4872-a2e9-4fa99884a800/Ficha%20t%C3%A9cnica%20911%20GT3%20R%202026.pdf) · [Parâmetros da fase 4.0.0](gt3_physics_v3_mathematical_model.md)
