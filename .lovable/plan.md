# Otimização segura do Dash Ávora

## Diagnóstico inicial — já medido

A auditoria do código, banco, permissões e navegação terminou. **Nenhuma correção foi aplicada ainda.**

| Medida | Resultado atual |
|---|---:|
| Primeira abertura até os indicadores, teste local autenticado | 20,10 s — 1 amostra |
| Leitura do Pipedrive no ambiente publicado | 19,72 e 21,02 s — 2 solicitações |
| Volume real lido | 28.426 negócios, 58 páginas |
| Corpo transferido do dataset no teste local | 46,54 MiB |
| Voltar à Visão Geral com cache | mediana 259 ms / p75 empírico 274 ms — 5 amostras |
| Abrir Marketing com cache | mediana 507 ms / p75 empírico 573 ms — 5 amostras |
| Reconsultas de relatórios salvos nas 10 navegações | 9 |
| Tarefas longas durante a sessão | 18; maior 529 ms |
| Média SQL da consulta de conexão | 0,18 ms — 8.139 chamadas acumuladas |
| Média SQL da inserção de eventos | 3,49 ms — 6.280 chamadas acumuladas |
| Testes existentes | 52 aprovados |

**Conclusão:** o maior atraso observado é leitura externa/transferência; não há evidência atual de saturação do banco que justifique aumentar a instância Lovable Cloud.

Os dados de visitantes são insuficientes para classificar as páginas: todas as métricas têm menos de 30 leituras. Exemplo: Dashboard LCP p75 4,27 s, apenas 3 leituras; Marketing LCP p75 13,93 s e FCP p75 1,57 s, apenas 3 leituras cada. Não são comparáveis ao teste local nem prometem um resultado futuro.

## Gargalos e riscos encontrados

| Prioridade | Problema | Correção planejada e risco |
|---|---|---|
| **Crítico** | Gestores podem alterar o domínio da conexão; ativação de eventos envia credenciais para esse domínio sem validação uniforme. Código, política e privilégio confirmados, sem exploração real. | Campos de identidade somente do servidor; validar destino e impedir redirecionamentos indevidos. Testar OAuth, mapeamento, eventos e última leitura para não interromper ações legítimas. |
| **Alto** | Proprietário pode alterar o limite de usuários no banco fora da administração. | Separar campos administrativos dos editáveis pelo cliente; preservar os fluxos autorizados. |
| **Alto** | Leitura completa tem cadeia de metadados/páginas, resultado grande e nenhum prazo total. | Medir formato lógico × transporte, reduzir redundância e espera, adicionar cancelamento/orçamento. Nunca cortar negócios ou filtros para aparentar rapidez. |
| **Alto** | Matriz busca todos os grupos para cada célula e renderiza sem limite. | Índice de células e paginação; exportações e totais continuam completos e únicos. |
| **Alto** | Cache sensível permanece ao trocar conta; algumas consultas omitem usuário na chave. | Cancelar/limpar na troca real de identidade e completar chaves. Impedir respostas antigas de repovoar o cache. |
| **Alto** | Callback/convites não revalidam todas as condições de acesso ativo; assentos e auditoria não são atômicos. | Validação ativa e operações de associação/auditoria transacionais, com reconciliação das ações de Auth. Maior risco estrutural: executar em lote próprio, com testes negativos. |
| **Médio** | Relatórios reconsultam na navegação; dados comerciais carregam na administração; invalidação ampla. | Frescor explícito, invalidação restrita e leitura apenas onde usada; manter revogação de acesso efetiva. |
| **Médio** | Mediana desnecessária, varreduras por grupo/mês e modelos recalculados por status. | Uma passagem, métricas seletivas e memoização com dependências completas. Testes de equivalência de filtros e fórmulas. |
| **Médio** | Renovação de token compete; invalidação pode ser sobrescrita por leitura em andamento. | Geração de cache, concorrência limitada e coordenação por conexão, sem copiar CRM para o banco. |
| **Médio** | Administração consulta uma conta por membro e varre usuários/conexões sem escopo suficiente. | Paginação, concorrência limitada, consultas protegidas exatas e totais administrativos agregados. |
| **Baixo** | FK de relatórios sem índice iniciado por conexão; duas políticas SELECT permissivas. | Só adicionar índice após comprovar benefício; otimizar verificações constantes sem remover proteções para satisfazer o linter. |

## Execução por etapas

### 1. Fechar os riscos de segurança
- Proteger campos de domínio/identidade/webhook e campos administrativos de cliente.
- Centralizar validação de destinos e prazos nas chamadas autenticadas ao Pipedrive.
- Revalidar cliente e ator ativos na conclusão do OAuth e nos convites.
- Isolar e encerrar caches nas transições de conta.
- Validar com testes negativos, sem explorar conexões reais nem alterar usuários reais para simular.

### 2. Diminuir chamadas e transferência
- Eliminar leitura do dataset em Administração/Configurações quando não utilizado.
- Reutilizar perfil do workspace, reduzir reconsultas de configurações e limitar invalidações.
- Instrumentar autorização, cache, metadados, páginas, serialização e bytes, sem registrar negócios ou credenciais.
- Comparar transporte atual com alternativa autenticada de JSON bruto **antes de trocar sua fronteira**; manter o contrato atual se não houver ganho comprovado.
- Fazer metadados/paginação progredirem em paralelo onde seguro, com concorrência e prazo total limitados. Preservar leitura completa e erros sem resultados parciais.

### 3. Reduzir processamento e renderização
- Matriz indexada e paginada; exportação integral gerada apenas no clique.
- Séries mensais e contadores de grupo em uma passagem.
- Calcular mediana/durações somente quando necessárias e reutilizar modelos de indicadores/relatórios salvos.
- Indicadores essenciais primeiro; gráficos e análises secundárias progressivos sem mudar layout ou fórmulas.
- Inspecionar divisão efetiva dos arquivos de produção quando os artefatos estiverem disponíveis; XLSX já é dinâmico.

### 4. Preparar administração e concorrência
- Contagens e listas administrativas paginadas; limitar consultas de contas em paralelo.
- Índices apenas a partir de planos e volume relevantes; não remover políticas RLS.
- Assentos, associações e auditoria com integridade transacional; Auth com etapas idempotentes e reconciliação explícita.
- Coordenação da renovação OAuth e cache invalidado em voo; limites por memória/trabalho medidos.
- Migrações pequenas, revisadas, não destrutivas, com plano de reversão; backup antes de mudança crítica.

### 5. Comparar e entregar
- Reexecutar os testes e adicionar regressões para as regras afetadas.
- Repetir o mesmo fluxo autenticado com dados reais, alternância de cliente, computador/celular e mesmas medições.
- Comparar tempos, bytes, chamadas, tarefas longas e cálculos em 10 mil/28 mil/100 mil registros sintéticos locais.
- Entregar relatório técnico com o que mudou, riscos restantes, amostras e limites de medição.

## O que será preservado

TanStack Start, design Dash Ávora, Pipedrive como única fonte CRM, OAuth oficial, tokens cifrados no servidor, indicadores client-side, dados completos incluindo arquivados, datas independentes de criação/ganho, denominadores nulos, super admin com seleção de cliente e sem leitura de relatórios pessoais alheios.

Não adicionar serviço pago, aumentar instância, executar carga agressiva em produção, criar réplicas/materialized views de CRM, enfraquecer permissões ou alterar frescor silenciosamente.

## Detalhes técnicos e limitações

- Auditoria detalhada e localização dos achados: `docs/performance-audit.md`.
- As consultas SQL atuais são rápidas e as tabelas pequenas; os planos consultados pelo canal de inspeção não simulam o custo RLS de 1.000 clientes.
- Não há ainda medição de commits React, pico de memória Worker ou tamanho do pacote de produção. Tarefas longas não equivalem a re-renderizações.
- O tamanho do corpo local não é o tamanho comprimido no site publicado. A composição do transporte deve ser validada antes de refatorar.
- Cache de 60 s é local ao isolate: não prometer invalidação global imediata com memória local.
- Cenários de 10/50/100/500/1.000 clientes simultâneos precisam ambiente isolado e autorização para carga; não inferir essa capacidade de benchmarks de registros.
- O relatório antes/depois de visitantes depende de publicação e novas amostras; nenhuma promessa de milissegundos para rede externa.

**Próxima etapa:** executar as correções acima em lotes testados após a revisão do diagnóstico e do plano.