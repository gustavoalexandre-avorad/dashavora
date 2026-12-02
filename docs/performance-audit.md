# Auditoria inicial de performance e segurança — Dash Ávora

Data: 02/12/2026. **Estado: diagnóstico concluído e primeiro lote de correções aplicado; limitações e pendências ao final.**

## 1. Escopo e método

- Inspeção de rotas, componentes, filtros, motores de métricas, relatórios, exportações, autenticação, funções de servidor, OAuth, atividades, eventos, administração e migrações.
- Leitura do banco real: estatísticas acumuladas de consultas, índices, políticas, funções, relacionamentos, tamanhos e planos de execução.
- Navegador autenticado como administrador, cliente conectado Integrar Poa; indicadores reais visíveis, não conta vazia nem demonstração.
- Uma abertura inicial e cinco ciclos Dashboard → Marketing → Dashboard, sem atualização forçada. Medição local no servidor de desenvolvimento, separada dos registros do ambiente publicado.
- Core Web Vitals dos visitantes publicados, de 25/11/2026 19:53 UTC a 02/12/2026 19:53 UTC. Séries deduplicadas antes de calcular p75.
- Benchmark sintético exclusivamente local, com 10.000, 28.426 e 100.000 negócios; sete amostras após aquecimento. Nenhum cadastro fictício no banco.
- Suíte existente: **52 testes aprovados, 12 arquivos**.
- Nenhum teste agressivo de carga, alteração de credenciais, tentativa de exploração, migração, ferramenta paga ou publicação nesta etapa.

## 2. Resumo executivo

O maior tempo observado está na **leitura completa externa do Pipedrive e na transferência do resultado**, não nas consultas SQL atuais. O ambiente publicado registrou leituras de 28.426 negócios em 58 páginas, com solicitações de aproximadamente 20 segundos. No navegador local o conjunto transmitido ocupou aproximadamente 46,54 MiB. O tamanho do JSON lógico antes de passar pelo transporte ainda não foi medido; não atribuir toda essa diferença a campos do CRM ou à serialização sem comparação direta.

Há desperdício confirmado na navegação: consultas de relatórios salvos são refeitas porque ficam imediatamente desatualizadas no cache, e agregações recalculam métricas não utilizadas. Matrizes têm busca linear por célula, sem paginação de linhas. O dataset também é iniciado nas telas administrativas.

Antes de otimizar, há **um risco crítico de segurança** a fechar: campos de identidade da conexão são editáveis por gestores no banco, e a ativação de eventos usa o domínio armazenado para enviar credenciais sem a validação aplicada às leituras normais. A combinação é comprovada por código, política e privilégio de coluna; não foi explorada contra a conta real.

Não há evidência atual que justifique aumentar a instância Lovable Cloud. As tabelas são pequenas, não foram registrados deadlocks nem arquivos temporários, e as consultas principais são rápidas no banco. Isso não estabelece capacidade para centenas de clientes simultâneos.

## 3. Baseline real

### Navegador local, sessão autenticada e dados reais

| Medida | Antes | Amostra / ressalva |
|---|---:|---|
| Abertura até “Total de leads” visível | 20.099 ms | Uma abertura; inclui rede externa, transporte, processamento e ambiente de desenvolvimento |
| Solicitação do dataset no navegador | 16.752 ms | Uma leitura observada; não é somente SQL |
| Corpo codificado transferido do dataset | 48.803.957 bytes / 46,54 MiB | Transporte local, sem inferir tamanho comprimido na publicação |
| FCP local | 1.220 ms | Uma abertura; não substitui dados de visitantes |
| TTFB do documento local | 17,6 ms | Documento, não a leitura posterior do Pipedrive |
| Retorno ao Dashboard com cache: mediana / p75 empírico | 259 / 274 ms | Cinco amostras; p75 pelo posto mais próximo |
| Abertura de Marketing com cache: mediana / p75 empírico | 507 / 573 ms | Cinco amostras; navegador e servidor de desenvolvimento |
| Chamadas de função de servidor durante dez navegações | 9 | Configurações salvas; não nove downloads do dataset |
| Chamadas de função de servidor na sessão inteira | 13 | Inclui abertura e navegação |
| Requisições totais na sessão inteira | 38 | Inclui arquivos, favicon e mecanismos do ambiente de desenvolvimento |
| Tarefas longas na sessão inteira | 18, maior 529 ms | Inclui bootstrap, gráficos e navegação; não atribuído ainda a um componente específico |
| Erros de execução da aplicação | 0 | Sessão medida |

A mesma sessão mostrou 3.764 leads, 236 ganhos e R$ 1.082.386 vendidos nos filtros padrão. Esses valores servem para comparar equivalência, não para congelar o CRM: podem mudar com novas operações.

### Ambiente publicado: duas solicitações observadas na última hora

| Medida | Leitura 1 | Leitura 2 |
|---|---:|---:|
| Tempo total da solicitação | 19.721 ms | 21.022 ms |
| CPU da solicitação | 2.328 ms | 2.149 ms |
| Carregamento registrado pelo leitor Pipedrive | 17.140 ms | 18.931 ms |
| Negócios / páginas | 28.426 / 58 | 28.426 / 58 |

São duas observações, não um p75 de produção. A diferença entre tempo total e tempo do leitor inclui outras etapas; não tratá-la como medição isolada de serialização.

### SQL: estatísticas acumuladas

| Consulta | Chamadas | Média | Máximo |
|---|---:|---:|---:|
| Inserção deduplicada de eventos | 6.280 | 3,49 ms | 81,07 ms |
| Consulta da conexão por ID | 8.139 | 0,18 ms | 32,16 ms |
| Atualização da última sincronização | 77 | 3,47 ms | 12,70 ms |
| Membros com organização | 274 | 0,82 ms | 25,88 ms |
| Listagem de conexões | 183 | 1,00 ms | 8,78 ms |

Estatísticas acumuladas, sem janela de reset conhecida. Tempo de execução SQL não inclui transporte HTTP, autenticação externa ou API do Pipedrive.

`EXPLAIN (ANALYZE, BUFFERS)` somente leitura: organizações ativas ordenadas executaram em **0,191 ms**; consulta de relatórios por escopo em **0,159 ms**, utilizando `reports_scope`. A consulta de relatórios retornou zero registros. Esses planos foram obtidos pelo canal de inspeção, não por uma sessão RLS de usuário final, e não demonstram comportamento em tabelas grandes.

Tabela maior: `pipedrive_events`, aproximadamente 1,8 MiB e 3.489 linhas estimadas. Demais tabelas entre 32 e 64 KiB. Foram observadas 15 conexões no banco em uma leitura; em outra leitura de atividade havia nove conexões ociosas aguardando cliente e uma ativa. **Não são medições de saturação.** Deadlocks: zero; arquivos temporários: zero.

### Core Web Vitals de visitantes

**Todas as páginas têm menos de 30 leituras por métrica. Amostra insuficiente para classificar ou ordenar páginas como lentas.** Valores p75 são informativos, não prova estatística de regressão.

| Página | LCP p75 / n | FCP p75 / n | INP p75 / n | CLS p75 / n |
|---|---|---|---|---|
| `/` | 5.382 ms / 7 | 4.570 ms / 10 | 210 ms / 4 | 0,068 / 8 |
| `/dashboard` | 4.268 ms / 3 | 4.202 ms / 4 | 54 ms / 2 | 0,033 / 3 |
| `/marketing` | 13.934 ms / 3 | 1.568 ms / 3 | 144 ms / 3 | 0,120 / 3 |
| `/equipe` | 6.160 ms / 1 | 6.160 ms / 1 | 80 ms / 1 | 0,085 / 2 |
| `/login` | 2.852 ms / 1 | 2.852 ms / 1 | 48 ms / 1 | 0,00003 / 1 |
| `/conexoes` | 3.680 ms / 1 | 3.680 ms / 1 | 216 ms / 1 | 0,059 / 1 |

Referências Google: LCP até 2.500 ms; FCP até 1.800 ms; INP até 200 ms; CLS até 0,1. Em Marketing, FCP pequeno e LCP maior sugerem conteúdo posterior chegando tarde; os dados e gráficos são candidatos visíveis no código, não evidência de que o banco esteja saturado.

### Benchmark sintético local: p75, sete amostras

| Registros | Filtros | Todas as métricas | Matriz de 37 responsáveis × 9 etapas |
|---:|---:|---:|---:|
| 10.000 | 5,18 ms | 7,09 ms | 14,05 ms |
| 28.426 | 6,80 ms | 18,63 ms | 32,90 ms |
| 100.000 | 28,62 ms | 41,06 ms | 122,19 ms |

Execução Bun local, não renderização no navegador. Não representa campos multivalorados complexos, tráfego simultâneo ou capacidade de 1.000 clientes. Quantidade de registros e concorrência são fatores distintos.

## 4. Achados priorizados e riscos

### Crítico — Domínio da conexão editável e envio de credenciais sem validação

- **Local:** `src/lib/webhook.functions.ts:14-19`, `src/lib/pipedrive.server.ts:60-80`; política UPDATE de `pipedrive_connections` e permissões reais das colunas `api_domain`/`webhook_id`.
- **Causa:** autorização de linha não restringe colunas. O banco confirma UPDATE nessas colunas para `authenticated`; a política permite gestores/proprietários. O POST de webhook não passa pela validação de domínio das leituras.
- **Impacto:** possibilidade de redirecionar a credencial OAuth e a senha de assinatura para domínio indevido; não houve tentativa de exploração.
- **Correção:** campos do provedor exclusivamente do servidor; validação única de HTTPS, host, porta e redirecionamentos antes de qualquer envio autenticado; prazo nas chamadas. Manter autorização do ator antes de operações privilegiadas.
- **Benefício:** elimina uma cadeia de exposição e padroniza chamadas externas.
- **Risco:** ajustar gravação de webhook e última leitura ao restringir colunas; testar mapeamento, OAuth e ativação sem perder funções.

### Alto — Campos administrativos do cliente editáveis pelo próprio cliente

- **Local:** política `owner updates org`, `src/lib/tenant-admin.server.ts:30-35`.
- **Causa:** UPDATE amplo continua abrangendo `max_users`, confirmado no banco, e outros campos adicionados pela administração.
- **Impacto:** proprietário pode alterar limite controlado pela plataforma fora da tela administrativa.
- **Correção:** explicitar campos editáveis pelo cliente e preservar status/limite no fluxo administrativo auditado.
- **Benefício:** protege limites e administração multi-tenant.
- **Risco:** inventariar qualquer edição legítima direta antes de restringir permissões.

### Alto — Leitura completa externa, transporte volumoso e ausência de orçamento total

- **Local:** `src/lib/pipedrive.functions.ts:140-250`, `src/lib/pipedrive.server.ts:74-94`, `src/lib/activities.functions.ts:19-74`.
- **Causa:** quatro leituras de metadados antecedem a paginação; cada cursor depende do anterior. Prazos existem por tentativa, mas não por operação completa. O transporte observado é grande; sua composição precisa ser medida.
- **Impacto:** primeira abertura lenta, maior uso de memória e CPU; uma chamada externa pode atingir aproximadamente 95 s com tentativas e esperas, enquanto o fluxo total não é limitado.
- **Correção:** medir bytes do JSON lógico e do transporte; reduzir somente redundância, nunca negócios/campos necessários; avaliar fronteira HTTP autenticada para corpo bruto se a comparação comprovar ganho. Paralelizar metadados e paginação apenas quando seguro; cancelamento e orçamento total; sem repetição cega de operações mutáveis.
- **Benefício:** menos transferência e espera evitável; erros previsíveis em vez de carregamentos intermináveis.
- **Risco:** histórico, filtros personalizados e deduplicação devem permanecer completos. Não dividir indicadores em bases parciais nem replicar CRM no banco.

### Alto — Matriz com busca linear e DOM sem limite

- **Local:** `src/components/app/ReportExplorer.tsx:494-538`.
- **Causa:** `rows.find` para cada célula; custo O(linhas × colunas × grupos), quadrático para matriz densa.
- **Impacto:** crescimento rápido do trabalho e da quantidade de elementos renderizados.
- **Correção:** índice por chave composta, paginação de linhas e estratégia para muitas colunas. Exportação e total único sempre completos.
- **Benefício:** busca constante por célula e renderização limitada.
- **Risco:** não somar percentuais nem grupos sobrepostos; preservar detalhamento da célula.

### Alto — Cache de navegador não é encerrado por mudança de identidade

- **Local:** `src/hooks/useAuth.tsx:10-18`, atividades e consultas administrativas.
- **Causa:** algumas chaves sensíveis omitem usuário; sair não cancela/limpa consultas.
- **Impacto:** dados privilegiados podem permanecer em memória e reaparecer brevemente ao trocar conta no mesmo navegador. A autorização do servidor continua independente.
- **Correção:** chaves completas por usuário/escopo, cancelamento e limpeza nas transições reais de identidade; não invalidar indiscriminadamente a cada renovação de token.
- **Benefício:** isolamento de cache e menos trabalho após logout.
- **Risco:** respostas em voo não podem repovoar o cache antigo.

### Alto — Autorização ativa e concorrência incompletas em fluxos administrativos

- **Local:** callback OAuth, `accept_organization_invitation`, `tenant-admin.server.ts:28-55`, `admin.functions.ts:79-123`.
- **Causa:** callback/convite verificam papel sem todas as condições de status; limite de assentos usa contagem e inserção separadas; falha de auditoria é apenas registrada.
- **Impacto:** tentativa iniciada antes de bloqueio pode concluir, criação simultânea pode superar limites e operações podem ficar sem registro durável.
- **Correção:** revalidar ator/cliente ativos, reserva de assento e auditoria transacionais; tratamento explícito das operações de Auth fora da transação e reconciliação idempotente.
- **Benefício:** integridade sob concorrência e rastreabilidade.
- **Risco:** maior alteração estrutural; não prometer uma transação única entre Auth e PostgreSQL. Não testar com usuários reais alterados para simulação.

### Médio — Leituras de relatórios repetidas e trabalho comercial em telas administrativas

- **Local:** `data.tsx:47-72`, `ReportExplorer.tsx:166-173`, `SavedDashboard.tsx:16-23`, `_app.tsx:52-55`, `configuracoes.tsx:33`.
- **Causa:** dataset montado em todas as rotas privadas; consulta de relatórios sem frescor explícito; administração checada separadamente do workspace; invalidação global nas configurações.
- **Impacto:** nove chamadas de configurações salvas nas dez navegações medidas; consumo e processamento sem necessidade em administração.
- **Correção:** frescor explícito com invalidação em mutações; leitura comercial somente em telas consumidoras; reaproveitar perfil do workspace; invalidar apenas escopos afetados. Manter monitoramento de revogação de acesso.
- **Benefício:** menos chamadas e navegação com cache mais previsível.
- **Risco:** não transformar redução de polling em permissão de continuar usando acesso revogado; dados antigos só podem permanecer onde autorizado.

### Médio — Agregações e cálculos repetidos

- **Local:** `semantic-metrics.ts:49-68`, `metrics.ts:143-183`, `analytics.ts:65-74`, `SavedDashboard.tsx:25-49`, `StrategicReports.tsx:16-28`, Marketing/Equipe.
- **Causa:** mediana calculada mesmo em KPIs que não a usam; séries mensais O(meses × negócios); novas varreduras por grupo; modelos recalculados em renderizações de status.
- **Impacto:** tarefas longas e consumo proporcional à quantidade de grupos, cards e negócios. Impacto individual ainda requer profiling.
- **Correção:** acumulação em uma passagem, caminho seletivo para métricas, modelos memoizados por dependências completas; exportação construída ao clicar.
- **Benefício:** menos CPU e alocações, sem mudar fórmulas.
- **Risco:** testes de equivalência para deduplicação, homônimos, multisseleção, datas independentes e denominadores nulos.

### Médio — Renovação OAuth e invalidação do cache podem competir

- **Local:** `pipedrive.server.ts:60-71`, `short-cache.ts:6-20`, receptor de eventos.
- **Causa:** renovação independente por atividade/dataset e por isolate; invalidação apaga resultado, mas não impede loader em andamento de publicar o valor antigo. Limite de oito entradas não limita bytes ou trabalho pendente.
- **Impacto:** chamadas repetidas, possível corrida de rotação e publicação de resultado invalidado. Frequência real dessas corridas não foi medida.
- **Correção:** geração por chave, limite de trabalho concorrente, instrumentação e coordenação de renovação por conexão; para múltiplos isolates, metadados de lease/version, nunca cópias CRM.
- **Benefício:** consistência e uso de recursos mais previsíveis.
- **Risco:** lease expirado, falha após rotação e compensação precisam de testes; não repetir POST de refresh cegamente.

### Médio — Administração cresce com N+1 e varreduras globais

- **Local:** `tenant-admin.server.ts:11-19,70-76`, `admin.functions.ts:34-49`, `pipedrive.functions.ts:14-28`.
- **Causa:** uma consulta Auth por membro, até 49 páginas de usuários na busca, totais por filtros repetidos de membros e todas as conexões visíveis no workspace.
- **Impacto:** crescimento das requisições e da memória com clientes/membros, embora o banco atual seja pequeno.
- **Correção:** paginação, concorrência limitada, consultas exatas protegidas e agregação administrativa no banco; conexões somente do escopo ativo.
- **Benefício:** administração escalável sem N chamadas simultâneas irrestritas.
- **Risco:** nenhum endpoint público de descoberta de e-mails; super admin não deve ganhar leitura de relatórios pessoais alheios.

### Baixo — Índice de FK e alertas de políticas

- **Local:** FK `analytics_reports_connection_id_fkey`; políticas SELECT adicionais de relatórios e conexões.
- **Causa:** índice existente começa por organização, não por conexão; duas políticas permissivas avaliadas para a mesma ação.
- **Impacto atual:** não foi demonstrada lentidão SQL; relatório tem zero linhas. Índice de conexão pode ajudar exclusões/relações no crescimento.
- **Correção:** só adicionar índice com plano/demanda comprovados; considerar initplans para verificações constantes de identidade sem remover políticas.
- **Benefício:** crescimento mais previsível, se confirmado.
- **Risco:** escrita/armazenamento extras; não consolidar/remover políticas de segurança apenas para zerar o linter.

## 5. Proteções e decisões que já estão corretas

- Pipedrive como fonte de verdade; sem réplica de negócios no banco.
- OAuth oficial; tokens AES-GCM somente no servidor. `pipedrive_tokens` e `oauth_states` sem políticas de cliente são **intencionalmente bloqueados**, não falhas a corrigir abrindo acesso.
- Autorização RLS antes de usar cache; chaves servidor por organização/conexão; TTL 60 s e deduplicação local.
- QueryClient por instância de router, evitando singleton SSR compartilhado.
- Datas de criação preservam leads; datas de ganho afetam somente vendas/derivadas. Denominadores ausentes continuam nulos.
- Exportação XLSX já tem import dinâmico. Não alegar essa melhoria como nova.
- TanStack já oferece divisão automática de rotas; imports na árvore gerada não provam que tudo esteja no pacote inicial.
- Super admin lê clientes ativos e relatórios compartilhados/próprios, sem vínculos artificiais nem ampliação das permissões de edição.
- Webhooks recebidos validam autenticação vinculada à conexão e identidade do provedor; registros são evidências de eventos, não réplicas do CRM.
- Cinco alertas de funções SECURITY DEFINER exigem revisão do controle interno, não revogação automática: funções de autorização precisam continuar acessíveis às políticas.

## 6. Medidas ainda indisponíveis

| Item | Situação |
|---|---|
| Antes/depois | Ainda não há depois: etapa de auditoria, nenhuma correção aplicada |
| Bundle de produção | Artefatos não estão disponíveis no sandbox; não foi executado build manual |
| Bundle de desenvolvimento | Entrada: 2.148.916 bytes decodificados / 419.510 codificados; chunks locais de desenvolvimento não representam produção |
| Contagem/duração de commits React | Não medida por Profiler; não confundir tarefas longas com re-renderizações |
| Heap / pico de memória Worker | Não medidos; quantidade de entradas do cache não prova segurança de memória |
| Transporte JSON lógico × protocolo | Não comparado; captura do corpo foi recusada pelo cache de inspeção do Chromium devido ao volume |
| p75 pós-publicação | Depende de publicar e acumular visitantes; amostras atuais são insuficientes |
| 10/50/100/500/1.000 clientes concorrentes | Não simulado em produção; precisa ambiente isolado, limites de provedor e autorização para carga |
| Pool e capacidade máxima | Snapshot não estabelece limite nem saturação; não recomendar resize sem medição |
| Aceitação de convites e rotação real de tokens | Não exercitados com contas reais nem forçada rotação para a auditoria |

## 7. Plano de execução e critérios

1. **Segurança primeiro:** campos controlados pelo servidor, destinos autenticados validados, autorização ativa e transições de identidade. Testes negativos sem enviar segredos a destinos externos.
2. **Rede/cache:** cancelar leituras desnecessárias na administração, reduzir reconsulta de configurações, instrumentar as etapas e comparar formatos de transporte preservando o conjunto completo.
3. **CPU/renderização:** matriz indexada/paginada, séries em uma passagem, métricas seletivas, memoização dos modelos e gráficos secundários progressivos. Comparar mesmas entradas e mesmos filtros.
4. **Banco/administração:** planos e índices justificados; contagens/paginação; integridade de assentos/auditoria e coordenação OAuth com migrações pequenas, revisadas e reversíveis.
5. **Verificação:** testes existentes mais regressões, sessão autenticada com cliente conectado, alternância de cliente/conta, desktop/celular, benchmarks sintéticos locais e comparação das chamadas/tempos/bytes.
6. **Entrega:** relatório antes/depois com amostras e ambientes explícitos. Publicação separada de salvar código; carga real e novas métricas de visitantes dependem das condições externas descritas.

Não mudar design, fórmulas, histórico, tecnologias ou frescor silenciosamente. Não publicar indicadores sobre uma base parcial. Não adicionar serviço pago, réplica CRM, materialized views de negócios nem índices indiscriminados.

## 8. Correções aplicadas e comparação do primeiro lote

- Permissões de coluna impedem alterações diretas de domínio, webhook e limite de assentos; mapeamento continua autorizado. Conferência real: domínio/webhook/limite não editáveis pelo papel autenticado, mapeamento editável.
- Destinos Pipedrive validados antes do envio de credenciais, redirects recusados e tentativas limitadas pelo prazo da leitura.
- Renovação OAuth com deduplicação local e lease no banco; atualização de identidade antes de publicar token novo. Rotação real não foi forçada para testar.
- Assentos protegidos por lock do cliente; alterações de membros e auditoria juntas. Convites revalidam remetente/cliente ativos e destinatário confirmado.
- Helpers de perfil/vínculo consultam somente a própria identidade ou chamadas do servidor; nenhum acesso anônimo concedido.
- Caches limpos em mudança de identidade, chaves de atividades/administração/membros com usuário, invalidação em voo não repopula cache servidor.
- Administração não inicia download comercial; clientes/membros paginados e membros com contas lidos em lote no banco. Consulta N+1 de Auth substituída.
- Relatórios salvos reutilizados por 60 s e invalidados nas mutações; zero chamadas de servidor nas dez navegações medidas após correções.
- Matrizes têm índice de células e páginas de 25 linhas/12 colunas, exportação integral no clique. CSV real validado; matriz e administração verificadas com conta conectada.
- Cálculos em uma passagem, métricas de duração seletivas, modelos memoizados e montagem progressiva dos gráficos secundários.
- Campos personalizados nulos omitidos sem perder dados presentes nem a semântica missing-as-null. O dataset continuou completo, com 28.429 negócios na leitura posterior.
- Recuperação de contas existentes por gestores foi bloqueada; associação de conta já existente fica restrita ao administrador da plataforma. Links de primeiro acesso continuam copiáveis para novas contas. Não foi configurado domínio de e-mail.

### Medições posteriores — mesmo navegador/fluxo, ambiente de desenvolvimento

| Medida | Antes | Depois |
|---|---:|---:|
| Corpo do dataset | 48.803.957 bytes | 15.882.349 bytes (**67,5% menor**) |
| Abertura até indicadores | 20.099 ms | 19.903 ms |
| Solicitação do dataset | 16.752 ms | 15.680 ms |
| Chamadas de servidor em 10 navegações | 9 | 0 |
| Chamadas de servidor na sessão inteira | 13 | 4 |
| Requisições totais | 38 | 28 |
| Tarefas longas / maior | 18 / 529 ms | 25 / 603 ms |
| Erros de execução na sessão medida | 0 | 0 |
| Testes aprovados | 52 | 62 |

**Não houve melhora comprovada na latência de navegação nem nas tarefas longas.** No teste posterior, Dashboard com cache teve mediana 567 ms/p75 empírico 624 ms e Marketing mediana 845 ms/p75 1.082 ms. Houve execução simultânea de testes no mesmo sandbox e mudanças do CRM; as comparações de tempo/CPU não são isoladas. Não anunciar navegação mais rápida com esses números. A redução de bytes e de chamadas é concreta; primeira leitura continua dominada pela API externa.

Benchmark posterior: em 28.426 registros, p75 de todas as métricas 13,69 ms (antes 18,63 ms) e matriz 27,67 ms (antes 32,90 ms); em 100.000 registros, p75 piorou para 48,22 ms/153,52 ms. Sem ambiente isolado, não extrapolar melhoria geral ou capacidade.

### Alternativa de transporte rejeitada

Foi testado um DTO string JSON, mas o conjunto de 48,8 MB excedeu o limite de saída da função de servidor. A alteração foi revertida para o transporte Response comprovado. A instrumentação mostrou que o JSON lógico também tinha 48,8 MB: **não era uma amplificação do protocolo**. A compactação foi aplicada aos campos nulos, com redução medida para 15,88 MB. Nenhum corpo bruto de CRM foi salvo no relatório.

### Verificações e pendências honestas

- Verificados: painel real, administração sem dataset, lista de membros, matriz e CSV, troca de cliente em 550×543, logout para `/login`. Não houve indicadores antigos na tela de login.
- A leitura completa de atividades não concluiu em 120 s durante a validação; logs mostraram páginas respondendo. Não declarar este fluxo validado nem fabricar resultado. Ainda requer investigar volume e orçamento total/retries do conjunto.
- Testes de concorrência de banco, recuperação/banimento real, bloqueio no meio do OAuth, rotação de tokens, nova assinatura de webhook e aceitação real de convites não foram executados. Não alterar contas ou conexão reais para simular.
- A análise profunda examinou a versão anterior às correções e encontrou sete achados: domínios/limites, exposição de helpers de papel/vínculo, convites com remetente desativado e recuperação por gestores. As correções foram aplicadas, mas não há nova análise profunda da versão atual nem comprovação completa de todas as ações de Auth.
- Não foram adicionados índices sem necessidade medida, serviços pagos, réplicas CRM ou carga agressiva. Bundle de produção, memória, commits React, métricas pós-publicação e capacidade de 1.000 clientes continuam não medidos.
- A entrega é um **primeiro lote**, não conclusão integral do plano de escalabilidade. Publicar e medir novos visitantes é uma etapa separada.

## 9. Lentidão reportada às 20:39 UTC — leitura paralela

**Regra:** os relatórios precisam carregar sem esperas evitáveis, mantendo todos os negócios e atividades; configurar a conexão não precisa aguardar o histórico comercial.

- Log publicado imediatamente anterior: 28.429 negócios, 58 páginas, 15.136 ms no leitor; maior parte da sequência era de negócios arquivados.
- Leitura forçada autenticada local antes: 16.239 ms. Depois: 9.144 ms (44% menor nessa comparação), mesmos 28.429 IDs, sem exclusões nem cópia CRM no banco. O tempo interno do leitor caiu de 14.435 para 7.914 ms nessa amostra; páginas aumentaram de 58 para 69 por sondagens/limites de intervalos.
- Uma abertura posterior do dashboard levou 24,2 s e o leitor 17.608 ms: **a melhora não é estável nem a lentidão está integralmente resolvida**. Latência externa e distribuição desigual entre intervalos ainda influenciam o resultado. Não apresentar a melhor amostra como prazo garantido.
- Atividades passaram a usar o mesmo leitor completo por intervalos. Primeira validação concluída: 185.344 registros/376 páginas em 48.647 ms; tela pronta em 53,29 s, com 10.242 atividades nos filtros atuais. Antes, o teste de 120 s não havia concluído; não há uma comparação equivalente que prove percentual de melhora.
- Conexões agora busca somente etapas, pipelines e nomes de campos sob autorização. Página com quatro seletores de mapeamento pronta em 5,04 s, sem necessidade de download de negócios.

### Cobertura conferida no código

| Local/fluxo | Situação |
|---|---|
| Visão Geral, Comercial, Marketing, Equipe, Financeiro, Funil das CRCs | Leem o mesmo dataset completo via DataGate; leitor atualizado atende todas. Dashboard/Marketing executados com dados reais. |
| Construtor, matrizes, relatórios salvos e exportações | Reutilizam dataset via ReportExplorer/SavedDashboard; não iniciam outra paginação CRM. Código lido; fórmulas/exportações preservadas. |
| Atualizar, atualização automática, foco da janela, troca de cliente | usePipedrive/useSharedDataset chamam o mesmo leitor autorizado; frescor, chaves por conta e limpeza preservados. Código lido. |
| Atividades e SLA | Caminho separado getActivities antes sequencial; agora usa intervalos com no máximo quatro solicitações, completo e deduplicado. Executado com resultado real. |
| Conexões / mapeamento | Caminho separado antes baixava negócios; agora somente metadados. Executado. OAuth e permissões não alterados. |
| Configurações, administração e detalhe do cliente | Código lido: não iniciam dataset comercial; continuam consultas administrativas paginadas existentes. |
| Banco e jobs | Não introduzidos jobs, réplicas ou alterações no banco; logs publicados identificam espera externa, não SQL. Funções de banco não participam da paginação externa. |

- Intervalos têm início inclusivo, fim exclusivo e ambas as pontas do histórico ilimitadas; cursores independentes, fallback integral se a data faltar, falha sem publicar resultado parcial, deduplicação por ID preservada.
- Documentação consultada: `https://developers.pipedrive.com/docs/api/v1/Deals` e `/Activities`. A API rejeitou milissegundos nos limites; envio ajustado para RFC3339 sem fração, confirmado com leitura real.
- 29 testes de leitor, atividades, filtros, métricas, cache e destinos aprovados. Dashboard, Marketing, Atividades e Conexões sem erros de execução; compilação automática aprovada.
- Reduzir permissões no aplicativo Developer não diminui páginas ou volume e pode interromper relatórios. Nenhuma permissão, usuário, dado concluído, token ou configuração de produção foi alterado.
- Próximas medições: versão publicada e amostras repetidas sem testes concorrentes; distribuição dos intervalos e latência do Pipedrive. Atividades continuam pesadas pelo volume completo, sem prometer abertura instantânea.