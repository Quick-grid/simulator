# Segurança e isolamento · 4.7.2

**Testes de loopback aprovados. Qualificação de acesso entre computadores bloqueada.** A árvore convencional não recebeu alterações. A auditoria da raiz encontrou seis pacotes afetados. A existência de um alerta não demonstra que uma requisição do laboratório alcance o caminho vulnerável.

| Caminho convencional | Gravidade | Exposição e contenção |
|---|---|---|
| Vite 8.2.2 direto | Crítica | Servidor de desenvolvimento e middleware excluídos da execução do laboratório. Preview por interceptação de arquivos construídos. |
| PostCSS → source-map-js 1.2.1 | Alta | Processamento de mapas da cadeia de ferramentas fora do serviço experimental. |
| Express → proxy-addr 2.0.7 | Crítica | Confiança no endereço do proxy depende da configuração convencional. O servidor V3 usa HTTP nativo e não aceita cabeçalhos de proxy como identidade. |
| Express → body-parser 2.3.0 e qs 6.15.3 | Alta e moderada | Parsing de corpo e de parâmetros da aplicação convencional excluído. O laboratório só aceita rotas exatas. |
| ws 8.21.3 direto | Alta | Alerta de esgotamento de memória aplicável ao transporte convencional. A instância experimental exige instalação própria. |

O lockfile independente fixa ws 8.23.4. A auditoria dessa instalação reportou zero alertas. O processo valida o caminho real e a versão, recusa fallback para a raiz e desativa aceleradores opcionais e compressão. Playwright pertence ao controlador dos testes. O cliente recebe somente arquivos locais autorizados e módulos de apresentação. Os adaptadores de estado e constante não inicializam o jogo V1. A geometria usa módulos da base local no servidor. Os resultados de auditoria representam o momento da medição.

## Controles verificados

- Escuta em 127.0.0.1 com portas efêmeras de teste, sem CORS permissivo. Host e Origin exatos para mutações e upgrade. Cabeçalho próprio, CSP, proteção contra frames, no-store, nosniff e sem referrer. GET só para a lista estática. Bloqueados pacote, fontes não autorizadas e folhas de estilo fora da lista.
- Convite aleatório de uso único por 120 s, fragmento removido antes do POST. Conta efêmera, cookie HttpOnly SameSite=Strict por uma hora, ticket WS de uso único com 15 s. Até oito sessões por processo e duas por sala. Credenciais em memória. O código de sala de 48 bits não autentica o usuário.
- Limites por segundo de 80 GET, 50 outras requisições HTTP e 15 upgrades por processo, 55 mensagens e 36 entradas por conta. Payload de até 2.048 bytes. Sem mensagens binárias, chaves adicionais nos comandos, sequência duplicada ou regressiva. Descarte de comandos fora do intervalo de ticks e neutralização por inatividade.
- Três suítes cobriram origem, ausência de CORS, escopo, expiração de conta, convite e ticket reutilizados, tamanho, taxa, identidade divergente, configuração inválida, mensagens malformadas, ordem, desconexão, reconexão e isolamento de exportação e sala. A autorização de acesso humano permanece fechada no ponto de entrada.

## Riscos residuais

HTTP e WS locais sem TLS e cookie sem Secure. Cookies de loopback não são isolados por porta. Outros serviços locais e extensões exigem avaliação antes de usar dispositivos compartilhados. O túnel SSH protegeria apenas o caminho entre máquinas. Limites globais podem afetar ambas as contas. A memória de telemetria, a exportação JSON, a expiração do ticket por tempo real e a revogação no túnel exigem ensaio operacional adicional. A revisão não atesta ausência de vulnerabilidades. Sem abertura de firewall, autenticação pública, servidor SSH habilitado pelo projeto ou serviço remoto. Dados de sessão, convites, arquivos de rede e logs permanecem privados.
