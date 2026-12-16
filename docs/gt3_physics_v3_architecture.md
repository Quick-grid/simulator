# Physics V3 · Arquitetura experimental e ADR

## ADR 4.0.0 · Núcleo planar independente

**Decisão aprovada para experimentação.** Implementar um núcleo de quatro rodas isolado com integração de contato passiva e configuração independente. Usar as regressões V1/V2 para confirmar compatibilidade histórica e ensaios físicos reduzidos para avaliar a V3.

| Opção | Desenvolvimento, complexidade e manutenção | Fidelidade, dados e desempenho | Risco, compatibilidade e validação |
|---|---|---|---|
| A · Continuar a recuperação V2 | Ciclo inicial barato, com mudanças incorporadas a um caminho já muito acoplado | Reaproveita o modelo, mas a exploração de 22 variantes e os dois protótipos não recuperaram a dirigibilidade | Compatibilidade exige revisão e provas de replay a cada variante. As ablações de 3.9.9 identificaram efeitos relevantes, sem uma correção suficiente |
| B · Substituir um componente V2 | Custo intermediário. Uma nova lei de pneu ainda teria de conviver com os clamps, os estados e a ordem da V2 | Pode ser boa opção após identificar um único subsistema. Os dados disponíveis sustentam uma hipótese de acoplamento pneu, torque e eventos | Mudanças contaminam a comparação histórica se houver compartilhamento de estados ou parâmetros. A causa localizada em B permaneceu parcial |
| C · Núcleo experimental V3 | Custo maior no primeiro ensaio. Restrição a um chassi, quatro rodas, contato plano e funções puras reduz complexidade e manutenção | Quatro rodas preservam aderência assimétrica. Um impulso implícito tem custo por contato previsível e sua passividade é verificável. O limite de dados motiva uma lei reduzida de pneu | Isolamento mantém as rotas de jogo vigentes. Uma identidade nova permite testes físicos e replays próprios, sem interpretação cruzada |

A opção C permite avaliar uma alternativa para a integração sem perder o valor diagnóstico da V2. A fase 3.9.9 não demonstrou impossibilidade de recuperar a V2. Ela mostrou divergência de 10,54 m em B entre 32 e 64 subpassos, redução a 0,15 m com aderência longitudinal uniforme e persistência de divergência com marcha ou materiais prescritos separadamente. [Auditoria V2](gt3_physics_v2_architecture_audit.md) · [Convergência V2](gt3_physics_v2_numerical_convergence.md) · [Interação de superfícies](gt3_physics_v2_surface_interaction_analysis.md)

## Seleção física

| Opção | Dados, limitações e adequação |
|---|---|
| Bicicleta dinâmica | Baixo custo e boa ferramenta analítica de guinada e deriva. A agregação por eixo elimina assimetria esquerda/direita, que é central nos ensaios de piso dividido |
| Quatro rodas planares | Estado pequeno, permite cargas e materiais por roda, força combinada e dinâmica de giro das rodas. Mantém a comparação controlada com V2 |
| Brush e Fiala | Boa interpretação da rigidez inicial e transição à saturação. Exigem rigidez, atrito e escolhas para pressão, carga e acoplamento. Fiala básico tem platô pós-saturação e precisa de extensões para dinâmica longitudinal e transientes |
| Magic Formula | Boa representação com dados completos por slip, carga, temperatura e cambagem. Uma parametrização genérica extensa criaria graus de liberdade pouco identificáveis nesta fase |
| Lei elíptica regularizada com platô | Regime linear local, prioridade explícita à dissipação e solução escalar por contato. A queda após pico, a histerese e o relaxamento de carcaça tornam-se questões mensuráveis em uma revisão posterior |

A topologia escolhida é quatro rodas com a última lei da tabela. Ela permite medir efeitos do teclado a partir de comandos resolvidos, com filtro e taxa de direção definidos. A resposta humana permanece hipótese. [Comparação técnica da fase 3.9.8](gt3_physics_v2_model_comparison.md) · [Chalmers · dinâmica de pneus](https://research.chalmers.se/publication/520229/file/520229_Fulltext.pdf) · [Project Chrono · modelos de pneu](https://api.projectchrono.org/wheeled_tire.html) · [Pacejka e Bakker](https://www.tandfonline.com/doi/abs/10.1080/00423119208969994)

## Fronteiras

```mermaid
flowchart LR
    I["Comando e fita versionados"] --> S["Tick explícito de 60 Hz"]
    P["Calibração congelada"] --> S
    S --> G["Geometria fornece material por roda"]
    G --> C["Cargas e contato implícito"]
    C --> U["Velocidades e pose"]
    U --> T["Telemetria opt-in e digest experimental"]
```

- `parameters.js` contém metadados, parâmetros e materiais. `tire.js` resolve somente o contato. `vehicle.js` organiza estado, comando, direção, transmissão mínima, freio, aero, carga, contato e integração em SI.
- O adaptador de pista fornece coeficientes por posição de roda. A infraestrutura histórica de geometria pode ser usada pelo harness por essa interface. Nenhum import do núcleo depende de jogo, renderer, IA, backend ou armazenamento.
- O identificador `PHYSICS_V3`, a revisão `4.0.0-planar-passive-1`, a calibração `gt3r-992-reference-1` e o namespace `quick-grid/experimental/v3` formam um lineage independente. A identidade inclui um digest das fontes auditadas. O contrato de fita aceita apenas asfalto uniforme nesta revisão. A revisão declara `supportsTraining: false`.
- A V3 só é carregada pela campanha de testes ou por import direto na página vazia do laboratório de automação. Nenhuma mudança de seleção é necessária. O rollback experimental é encerrar o harness e usar os pontos de entrada históricos. A V1 continua como padrão, com a V2 no DEV existente.
