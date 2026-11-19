# Relatórios avançados — entrega atual

## Disponível
- Construtor sobre negócios: 15 métricas por responsável (ID), etapa (ID), pipeline (ID), status, mês de criação, motivo de perda e campos reais.
- Segunda dimensão para matrizes; células abrem os negócios correspondentes. Total global recalculado com IDs únicos, inclusive campos multivalor.
- Barras, tabela, indicador, matriz e linhas/área para mês; visualizações incompatíveis são ocultadas.
- Comparação com período anterior por grupo, ordenação e busca. Tabelas e detalhamento paginados em 25 registros; exportação inclui todos os grupos, não só a página.
- Nomear, salvar, atualizar, duplicar, excluir, restaurar filtros, compartilhar com a clínica (gestor/proprietário) e incluir no dashboard. Somente o autor altera; compartilhamento exige associação atual à clínica. Operacional lê compartilhados e administra apenas suas configurações pessoais.
- CSV protegido contra fórmulas e XLSX com valores numéricos. Exportações registram as datas de criação selecionadas.
- 16 análises predefinidas distribuídas entre comercial, marketing, equipe e financeiro, reutilizando o mesmo construtor.
- Safras com células interativas e detalhamento de ganhos dentro das janelas reais de 7, 15, 30, 60 e 90 dias. Janelas imaturas não são tratadas como zero.
- Atividades individuais lidas do Pipedrive apenas ao abrir a página, com paginação completa e cache de 60 segundos. Indicadores de atividades vinculadas aos negócios da safra filtrada: total, conclusão, atrasos atuais, taxa no prazo com datas válidas e negócios sem próxima atividade futura.

## Validação
Testes de cálculo, deduplicação, CSV, janelas e política de compartilhamento; navegador autenticado com conta conectada: salvar/reabrir após atualização da página, compartilhamento, inclusão no dashboard, exclusão, CSV/XLSX válidos, matrizes, detalhamento, safras e atividades reais. Telas de 1280 e 390 pixels verificadas; sem erros de execução observados.

## Não confundir com escopo completo
Fontes independentes de pessoas, dados de execução por período, metas SLA persistidas, distribuição/dispersão, ordenação pessoal do dashboard e mapeamento completo de consultas/contato ainda não estão implementados. Conversões históricas requerem evidência de eventos, não posição atual. Valores comerciais não são pagamentos recebidos; consolidação multimoeda ainda precisa de regra explícita (o contrato agora preserva a moeda para a próxima validação). Sem armazenamento de cópias de CRM, sem alteração do OAuth e sem ativação automática de webhook.