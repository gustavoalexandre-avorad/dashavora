# Evolução analítica — fase 1

## Entrega
Catálogo central de 15 métricas com fórmulas e denominadores, reutilizado pelos indicadores e agrupamentos existentes. Negócios excluídos e IDs repetidos são descartados; opções repetidas de um campo não duplicam um negócio no mesmo grupo. Taxas sem denominador e ticket sem ganhos são ausentes, não zero.

## Dados atualmente lidos
- Negócios ativos e arquivados: criação, ganho, status, valor, responsável, etapa, pipeline, campos personalizados e contador de atividades concluídas.
- Metadados: etapas reais, pipelines, usuários, campos e opções.
- Eventos prospectivos: receptor existente; ativação e cobertura precisam ser confirmadas. Não sustentam histórico retroativo.

## Limitações comprovadas pelo contrato de leitura
- Atividades individuais, pessoas, datas de consulta, primeira tentativa/contato efetivo, próxima atividade, vencimento e histórico completo não estão no conjunto compartilhado atual.
- Contador de atividades não comprova contato efetivo nem produtividade pela data de execução. A tela comercial identificava contador zero como “sem atividades”; foi corrigida para “sem atividades concluídas”.
- Etapa atual não prova agendamento/comparecimento histórico nem permite calcular permanência ou conversão entre etapas.
- Valores são comerciais, não faturamento ou recebimentos. A leitura atual não conserva a moeda por negócio; totais financeiros multimoeda exigem validar e conservar moeda antes de consolidar.
- Dimensões multivalor podem atribuir um negócio a mais de um grupo. Totais globais devem usar IDs únicos, nunca somar grupos sobrepostos.
- Agrupamentos atuais de responsáveis pelo nome podem unir homônimos; migrar dimensões para IDs na fase de expansão.
- Período compartilhado é criação. Uma opção de fechamento/atividade exige regras específicas e cobertura de datas; não adicionar um seletor sem essas regras.

## Sequência de próximas entregas
2. Validar cobertura real, moeda, opções dos campos, escopo de filtros e desempenho com conta conectada.
3. Expandir comercial, marketing e equipe; CRC somente após validar dados e mapeamentos de contato.
4. Financeiro comercial, agendamentos e atividades com datas e fontes verificadas.
5. Safras com detalhamento, cruzamentos sem dupla contagem e tendências com amostra suficiente.
6. Construtor visual, definições salvas pessoais/compartilhadas e dashboard, com isolamento por clínica.
7. Exportação CSV/XLSX, refinamento e validação ponta a ponta de cada entrega.

OAuth, tabelas de CRM e relatórios existentes não foram substituídos. A meta de mais de 80 análises pertence ao escopo completo, não à primeira fase.