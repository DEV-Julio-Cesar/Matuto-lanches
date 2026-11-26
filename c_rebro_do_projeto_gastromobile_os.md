# Cérebro do Projeto - GastroMobile OS: Documentação Central e Guia de Engenharia

Este documento unifica todas as diretrizes, arquiteturas, modelos de dados, regras de negócio e checklists técnicos definidos para o desenvolvimento do **GastroMobile OS**, sistema de automação para atendimento em lanchonetes e bares via aplicativo mobile e impressão térmica.

---

## 1. Visão Geral do Projeto e Objetivos
O **GastroMobile OS** é um sistema completo projetado para otimizar o atendimento no salão, eliminar comandas de papel e automatizar a comunicação entre garçons, caixa e cozinha.

* **Agilidade no Atendimento:** Lançamento de pedidos diretamente na mesa via aplicativo mobile.
* **Redução de Erros:** Comunicação instantânea e clara com a cozinha.
* **Personalização Total:** Sistema de modificadores globais universais (adições e remoções de ingredientes para qualquer item do cardápio).
* **Impressão Térmica Direta:** Comandas impressas diretamente via Bluetooth a partir dos dispositivos mobile.
* **Flexibilidade de Fechamento:** Contas e pagamentos podem ser realizados tanto na mesa pelo garçom quanto no terminal fixo do caixa.

---

## 2. Stack Tecnológica
| Camada | Tecnologia / Ferramenta | Justificativa |
| :--- | :--- | :--- |
| **Mobile (Garçom)** | React Native (Expo / CLI) | Multiplataforma (Android/iOS), alta performance, integração Bluetooth nativa. |
| **Painel Web (Gerência/Caixa)** | React.js + Vite + Tailwind CSS | Interface administrativa rápida e responsiva para cadastro e relatórios. |
| **Backend (API Server)** | Node.js + Express (ou Fastify) | Ecossistema unificado, excelente suporte a WebSockets. |
| **Comunicação Real-Time** | Socket.io | Atualização instantânea do estado das mesas e fluxo de atendimento. |
| **Banco de Dados** | PostgreSQL + Prisma ORM | Relacional robusto para controle de comandas, produtos e relacionamentos. |
| **Impressão Térmica** | ESC/POS (React Native Bluetooth) | Impressão direta via Bluetooth a partir dos celulares, dispensando servidor dedicado na cozinha. |

---

## 3. Organograma Estrutural e Módulos do Sistema

```text
[ GastroMobile OS ]
├── 📱 Aplicativo Mobile (Garçom)
│   ├── Tela de Login / Autenticação
│   ├── Mapa / Lista de Mesas (Livres, Ocupadas, Parciais)
│   ├── Cardápio Categorizado & Busca
│   ├── Modal de Customização Universal (Modificadores Globais & Observações)
│   └── Resumo e Envio de Comanda com Impressão Bluetooth
├── 🖥️ Painel Web (Gerência & Caixa)
│   ├── Gestão de Cardápio (Produtos, Preços, Categorias, Modificadores)
│   ├── Gestão de Mesas e Salão
│   ├── Acompanhamento de Pedidos em Tempo Real (KDS / Status)
│   └── Relatórios de Vendas e Fechamento de Caixa
└── 🖨️ Hardware / Periféricos
    └── Impressora Térmica Bluetooth (Padrão ESC/POS - Bobinas 58mm/80mm)
```

---

## 4. Fluxo Operacional (User Journey)
1. **Abertura da Mesa:** O garçom acessa o app mobile e seleciona a mesa desejada no mapa do salão.
2. **Montagem do Pedido:** Navega pelas categorias, escolhe o produto e aplica modificadores globais (ex: *Adicional de Bacon*, *Sem Salsicha*, *Sem Cebola*, *Mais Molho*) e observações livres (*"Cortar ao meio"*).
3. **Envio e Impressão:** O pedido é enviado à API (registrado com status pendente) e simultaneamente despachado via Bluetooth em formato ESC/POS para a impressora térmica da cozinha.
4. **Fechamento e Pagamento:** O fechamento da conta pode ocorrer de forma volante (diretamente pelo celular do garçom via Pix/Cartão) ou no terminal central de caixa.

---

## 5. Modelo de Dados Conceitual (Banco de Dados PostgreSQL)
* **Usuario:** ID, Nome, Email, Senha, Papel (`garcom`, `cozinha`, `caixa`, `admin`).
* **Mesa:** ID, Numero, Status (`livre`, `ocupada`, `reservada`).
* **Categoria:** ID, Nome, OrdemExibicao.
* **Produto:** ID, CategoriaID, Nome, Descricao, Preco, Disponivel (boolean).
* **ModificadorGlobal:** ID, Nome (ex: "Bacon", "Cheddar", "Sem Cebola", "Sem Salsicha", "Mais Molho"), Tipo (`adicao`, `remocao`), PrecoPadrao.
* **Pedido:** ID, MesaID, UsuarioID (Garçom), Status (`aberto`, `enviado`, `preparando`, `entregue`, `fechado`), CriadoEm.
* **PedidoItem:** ID, PedidoID, ProdutoID, Quantidade, Observacao, PrecoUnitario.
* **PedidoItemModificador:** ID, PedidoItemID, ModificadorGlobalID, PrecoAplicado.

---

## 6. Regras de Negócio e Matriz de Permissões (RBAC)
* **Garçom:** Abertura e fechamento de mesas, lançamento de itens com modificadores globais, emissão de pré-conta, recebimentos na mesa e disparo de impressão Bluetooth.
* **Caixa / Gerente:** Gestão completa do cardápio, fechamento de caixa diário, relatórios gerenciais e controle de usuários.
* **Cozinha / Bar:** Recepção automatizada de comandas físicas via impressão térmica e acompanhamento do fluxo de preparo.

---

## 7. Cenários de Exceção e Tratamento de Falhas (Edge Cases)
* **Queda de Conexão (Modo Offline):** O app armazena transações pendentes localmente (via SQLite/AsyncStorage) e sincroniza automaticamente assim que a rede é restabelecida.
* **Falha na Impressora Térmica Bluetooth:** O pedido é gravado com sucesso no servidor para notificar a cozinha digitalmente, emitindo um alerta sonoro no celular e colocando a comanda em uma *Fila de Reimpressão* para reenvio manual posterior.
* **Concorrência de Mesas:** Sincronização em tempo real via WebSockets para evitar conflitos de lançamento simultâneo por múltiplos garçons.

---

## 8. Checklist Pré-Codificação e Engenharia
1. **Padronização de Repositório:** Estruturação em Monorepo (`/backend` e `/mobile`) com TypeScript estrito, ESLint e Prettier.
2. **Migrations e Seeds (Prisma):** Configuração do esquema relacional completo e script de população inicial de dados de teste.
3. **Contrato de API REST / WebSocket:** Mapeamento formal de rotas (`/api/auth`, `/api/mesas`, `/api/pedidos`) e eventos em tempo real (`Socket.io`).
4. **Camada de Armazenamento Local:** Estratégia de cache do cardápio e fila de persistência offline.
5. **Template ESC/POS:** Padronização de formatação de caracteres em colunas para impressão térmica.
6. **Variáveis de Ambiente (`.env`):** Mapeamento seguro de chaves de banco de dados (`DATABASE_URL`), segredos JWT e portas de serviço.

---

## 9. Levantamento confirmado — Matuto-Lanches (14/11/2026)

As decisões desta seção prevalecem sobre propostas anteriores conflitantes. Pontos pendentes não são requisitos aprovados. A implementação ainda não foi iniciada.

### 9.1 Escopo e operação
* Empresa: **Matuto-Lanches**. Uma loja inicialmente, considerando expansão futura para outras lojas; operação multiunidade não faz parte do escopo inicial confirmado.
* Atendimento: mesas, balcão e retirada. Delivery não está incluído no escopo inicial confirmado.
* Processo atual: pedidos registrados em bloco de notas.
* Prever mesas numeradas até 100; quantidade real e distribuição serão definidas depois.
* Aplicativo dos garçons: Android.
* Internet pode cair. O aplicativo deve registrar pedidos offline e imprimir via Bluetooth mesmo sem conexão com o servidor. A sincronização ocorrerá quando a conexão retornar.
* Ainda não há impressora escolhida ou instalada. Compatibilidade e comportamento com vários celulares dependem da escolha e de teste com equipamento real.
* Divisão de contas por pessoas e mesas: solicitada; regras exatas de divisão e transferência ainda pendentes.
* Pagamentos: Pix, dinheiro, cartão de débito, cartão de crédito e fiado. Integração automática com pagamentos não foi confirmada.
* Emissão fiscal fora do escopo neste momento. Demais controles de caixa ainda precisam ser definidos.
* O garçom fará adições e remoções nos itens e informará se haverá acréscimo no valor. Limites e interação com permissões do gerente precisam de esclarecimento.
* Apenas o gerente poderá alterar preços, conceder descontos, cancelar pedidos, reabrir contas e consultar relatórios, conforme resposta à pergunta sobre ações restritas. A regra específica para preços de adicionais do garçom ainda está pendente.
* Hospedagem pretendida: Render e Neon nos planos gratuitos. Viabilidade, limitações atuais e configuração serão verificadas antes da definição técnica final; gratuidade e disponibilidade contínuas não estão garantidas por este documento.
* Ainda não existem materiais de identidade visual ou cadastros fornecidos para importação.

### 9.2 Consequências técnicas a detalhar
* O fluxo anterior que exige registro na API antes da impressão precisa ser revisto: pedidos offline devem ser persistidos no dispositivo antes de imprimir, com identificadores únicos e controle separado de sincronização e impressão.
* Prevenir duplicação de pedidos e recebimentos na sincronização. Registrar reimpressões de forma identificável.
* Sem internet e sem um servidor local, celulares diferentes não compartilham automaticamente o estado das mesas. Definir a regra operacional antes de implementar concorrência offline e fechamento de contas.
* Impressão emitida pelo aplicativo não significa confirmação de preparo ou entrega; definir estados e tratamento de falha com equipamento real.
* Definir armazenamento local, permissões e rastreabilidade para dados pessoais do fiado e operações financeiras offline.

### 9.3 Decisões pendentes para a próxima rodada
1. Compartilhamento de mesas entre garçons durante quedas e possibilidade de servidor local.
2. Operações autorizadas offline: recebimento, fechamento, fiado e ações do gerente.
3. Regra de preço dos adicionais e remoções versus alterações restritas ao gerente.
4. Fiado: cadastro, identificação do cliente, limites, autorização e quitação parcial.
5. Divisão de contas, pagamentos mistos, transferência de itens e taxa de serviço.
6. Registro manual ou integração de Pix e cartões.
7. Abertura e fechamento de caixa, turnos, sangrias e suprimentos.
8. Dispositivo do gerente/caixa e quantidade de celulares simultâneos.
9. Destinos de impressão, quantidade de impressoras e uso de tela na cozinha.
10. Estoque, prazo e prioridades da primeira entrega.

## 10. Segunda rodada de definições (15/11/2026)

Esta seção atualiza os pontos da seção 9; sua lista de pendências fica como histórico do levantamento.

### 10.1 Requisitos confirmados
* Vários garçons poderão operar a mesma mesa, inclusive durante queda de internet. Prever até cinco celulares simultâneos.
* Recebimentos e fechamento de contas deverão funcionar offline. Isso não implica processamento bancário offline: Pix e cartões serão conferidos/cobrados externamente, com registro manual no sistema.
* O garçom poderá digitar o preço do acréscimo de um item. Esta é uma exceção explícita à restrição de preços ao gerente; não autoriza alterar o preço-base do cadastro ou conceder descontos. Registrar autor e valor aplicado para auditoria.
* Fiado terá cadastro de nome e telefone, autorização exclusiva do gerente e pagamentos parcelados/parciais. Limites de crédito e vencimentos ainda não definidos.
* Permitir divisão da conta, recebimento de parte do valor e combinação de várias formas de pagamento. Divisão por itens e transferência de itens entre mesas ainda precisam de confirmação específica.
* Taxa de serviço opcional; percentual e quem pode removê-la ainda pendentes.
* Pix e cartões serão registrados manualmente, sem integração bancária na primeira versão.
* Caixa terá valor inicial, entradas, retiradas e fechamento comparando valor esperado com valor informado. Regras de turnos e responsáveis ainda pendentes.
* Gerente usará celular e computador. Sistema operacional do computador ainda não informado.
* Informação mais recente: a cozinha tem impressora. Isso atualiza a informação anterior de ausência de equipamento; marca, modelo, interfaces e disponibilidade para teste precisam ser confirmados.
* Incluir estoque com alerta de esgotamento. Produto esgotado ou marcado como indisponível pelo gerente deverá sair da seleção de novos pedidos no mobile; preservar histórico dos pedidos existentes. Forma de controle por produto ou ingrediente ainda pendente.
* Prazo de implantação ainda não informado.

### 10.2 Dependências técnicas e decisões ainda abertas
* Recomendação para avaliação, ainda não aprovada: serviço local no computador da loja, acessível pelos celulares via Wi-Fi, para coordenar mesas, pagamentos e estoque durante queda da internet; sincronização posterior com a nuvem. Depende de computador ligado e rede local funcionando.
* Render e Neon, isoladamente, não coordenam aparelhos desconectados da internet. Sem comunicação entre aparelhos, não é possível garantir saldo de mesa e estoque globais atualizados nem impedir fechamentos conflitantes apenas com filas locais.
* Diferenciar queda da internet de queda do Wi-Fi/servidor local. Comportamento em isolamento completo precisa ser definido antes da implementação financeira.
* Validar impressão Bluetooth com até cinco celulares e o equipamento real; não presumir que uma impressora aceite conexões simultâneas. Estratégia de fila e dispositivo responsável ainda não escolhida.
* Definir reserva/baixa de estoque, cancelamentos, reposição e prevenção de venda além do saldo. Atualizações imediatas nos demais aparelhos dependem de comunicação disponível.
* Pendências de negócio: base do estoque; percentual de serviço; efeito de remoções no preço; limites do preço livre de adicionais; regras de fiado; transferência/divisão por itens; turnos de caixa; identificação de pedidos de balcão e retirada.

## 11. Terceira rodada de definições (15/11/2026)

Esta seção prevalece sobre informações anteriores conflitantes. As pendências das rodadas anteriores permanecem como histórico, não como lista atual de decisões em aberto.

### 11.1 Decisões confirmadas
* Computador Windows ficará ligado durante o atendimento. Haverá rede Wi-Fi local funcionando durante queda da internet. Aprovado usar o computador como servidor local para coordenar celulares, mesas, pagamentos e estoque, com sincronização com a nuvem quando houver conexão.
* Se um celular ficar sem comunicação com a rede local, poderá registrar pedidos e imprimir via Bluetooth, mas o fechamento da conta aguardará reconexão. Tratamento de recebimentos isolados ainda precisa de confirmação explícita.
* Impressora ainda será comprada; não existe equipamento confirmado na cozinha. Marca, modelo e interfaces continuam pendentes de escolha e teste.
* Estoque inicial controlado por produto, sem ficha técnica de ingredientes nesta etapa.
* Remover ingredientes mantém o preço original do produto. Adicionar ingredientes aumenta o preço pelo valor informado pelo garçom. Eventual limite de valor não foi definido.
* Taxa de serviço de 10%, opcional, com caixa de seleção Sim/Não disponível para garçom e gerente. Padrão inicial da seleção e base de cálculo ainda precisam ser definidos.
* Fiado sem limite de crédito obrigatório. Vencimento e autorização a cada compra ainda não definidos.
* Confirmadas divisão por itens e transferência de itens entre mesas, conforme resposta afirmativa à pergunta 8.
* Identificação solicitada: número da mesa e nome dos clientes. A identificação específica de balcão e retirada, sem mesa, precisa ser esclarecida.

### 11.2 Requisitos decorrentes para detalhamento técnico
* Durante queda apenas da internet, o servidor local deve continuar coordenando os dispositivos conectados. Projetar claramente a autoridade dos dados e a sincronização com a nuvem para evitar dois saldos concorrentes.
* Durante isolamento completo de um celular, pedidos e impressão ficam locais até reconexão. A disponibilidade de produtos será a última conhecida; bloqueio global de estoque esgotado não pode ser garantido nesse estado.
* Fechamento, pagamentos e fiado devem ter regras explícitas para indisponibilidade do servidor local, inclusive falha ou desligamento do computador.
* Definir momento de reserva/baixa do estoque e reposição em cancelamentos, considerando pedidos impressos antes da sincronização.

### 11.3 Pendências atuais de levantamento
1. Fiado: vencimento e autorização do gerente a cada compra.
2. Preço dos adicionais: livre sem teto ou limitado pelo gerente.
3. Taxa de 10%: seleção inicial e incidência sobre produtos e adicionais.
4. Identificação de balcão/retirada sem número de mesa.
5. Recebimentos em celular totalmente isolado; proposta de bloquear registros financeiros até reconexão, ainda não aprovada.
6. Estoque em isolamento: aceitar pedido sujeito a confirmação ou bloquear venda sem saldo global atualizado.
7. Turnos de caixa, responsáveis e prazo desejado para implantação.
8. Seleção e validação da impressora e do fluxo de impressão para cinco celulares.

## 12. Quarta rodada de definições (15/11/2026)

Esta seção atualiza as pendências anteriores. Nenhuma implementação foi iniciada durante o levantamento.

### 12.1 Decisões confirmadas
* Cada nova compra no fiado depende de autorização do gerente. Não há limite de crédito obrigatório. Vencimento ainda não informado; proposta para a primeira versão: campo opcional, sem vencimento obrigatório, sujeita à confirmação.
* Garçom pode informar livremente o valor de adicionais, sem teto; preservar autor e valores no histórico da venda.
* Taxa opcional de 10% começa desmarcada e incide sobre produtos e adicionais. Garçom e gerente podem marcar ou desmarcar.
* Balcão e retirada identificados por número automático do pedido e nome do cliente. Atendimento em mesa identificado pelo número da mesa e nome do cliente.
* Celular totalmente isolado da rede local pode registrar pedidos e imprimir, mas não pode registrar recebimentos nem fechar contas até reconectar. Esta regra restringe a autorização offline ampla da seção 10; queda somente da internet mantém recebimentos pelo servidor local.
* Resposta ao item de estoque isolado foi apenas "sim" para uma pergunta com duas alternativas. Interpretação de trabalho, a confirmar: permitir pedidos usando o último estoque conhecido, com risco de indisponibilidade na sincronização. Não tratar como aprovação inequívoca de venda além do estoque.
* Caixa conjunto da loja, com abertura e fechamento pelo gerente conforme proposta aceita. Identificar o responsável por cada venda para relatórios de atendimento e vendas por funcionário.
* Prazo desejado informado: "essa semana ainda". Em 15/11/2026, domingo, a data exata precisa de confirmação; não converter automaticamente em prazo até 22/11/2026. Viabilidade e conteúdo da primeira entrega ainda precisam ser estimados.

### 12.2 Requisitos de rastreabilidade e validação
* Preservar o autor de cada item/pedido quando vários garçons atendem a mesma mesa. Separar autoria da venda de quem recebe ou fecha a conta; definição exata das métricas ainda será documentada.
* Impressão Bluetooth com equipamento real, sincronização após interrupções, concorrência entre cinco celulares e consistência financeira são critérios de validação antes do uso operacional.
* Uma primeira versão demonstrável e uma implantação operacional validada são entregas distintas. Não prometer uso operacional ou compatibilidade de impressora sem testes.

### 12.3 Pendências atuais
1. Confirmar data exata desejada para a primeira entrega e seu conteúdo viável.
2. Confirmar interpretação de estoque no celular isolado.
3. Confirmar vencimento opcional de fiado.
4. Selecionar impressora e validar hardware, fluxo de impressão, rede local e recuperação de falhas antes da implantação.

## 13. Fechamento do levantamento inicial (15/11/2026)

### 13.1 Confirmações finais
* Autorizado registrar pedidos em celular isolado usando o último estoque conhecido, mesmo com risco de indisponibilidade na sincronização. Isso não autoriza descartar pedidos silenciosamente: conflitos deverão ser sinalizados para resolução. Recebimentos e fechamento continuam bloqueados até reconexão com o servidor local.
* Fiado: data de vencimento ou previsão de pagamento opcional. Ao quitar ou receber uma parcela, registrar obrigatoriamente o instante real do recebimento para preservar o histórico financeiro; a opcionalidade da previsão não elimina a rastreabilidade do pagamento.
* Primeira entrega desejada: hoje, **15/11/2026**, se possível. É uma meta solicitada, não uma garantia de conclusão do sistema completo ou de implantação operacional nesta data.
* Levantamento inicial de negócio concluído. Decisões técnicas e regras detalhadas continuarão sendo documentadas durante a arquitetura e implementação.

### 13.2 Proposta de sequência de entrega
Proposta técnica a detalhar antes da execução; não representa funcionalidades já implementadas ou validadas.

1. Primeira versão demonstrável: estrutura do projeto, banco de dados, autenticação e permissões, painel responsivo de mesas/cardápio/estoque, fluxo básico de pedidos e base do aplicativo Android. A extensão efetivamente concluída será informada após inspeção e implementação.
2. Completar e validar caixa conjunto, pagamentos parciais/mistos, fiado, serviço opcional, relatórios por funcionário, servidor local e sincronização offline.
3. Integrar e testar impressão com o modelo adquirido; validar concorrência de cinco celulares, quedas de conexão, recuperação, segurança e consistência financeira antes do uso operacional.

### 13.3 Dependências remanescentes
* Escolha e disponibilidade da impressora para testes reais.
* Validação da rede local e do computador Windows da loja.
* Verificação das condições atuais dos planos Render/Neon antes da configuração de hospedagem.
* Regras detalhadas de conflitos de estoque, atribuição de vendas e recuperação de sincronização serão especificadas com critérios de aceite, sem assumir recursos já implementados.

## 14. Primeira implementação — 15/11/2026

O usuário autorizou iniciar a implementação e executar as ações necessárias, sem novas confirmações de rotina. Os controles obrigatórios de execução do ambiente continuam aplicáveis. Esta seção registra implementação em código, não homologação operacional.

### 14.1 Implementado
* Monorepo TypeScript com backend Express/Prisma/Socket.io, painel React/Vite, aplicativo Android Expo/React Native e contratos compartilhados. ESLint e Prettier configurados; dependências com lockfiles.
* Login individual com senha protegida por bcrypt, permissões na API, limites de requisições e auditoria de ações críticas. Gerente inicial tem senha aleatória no arquivo local de ambiente; não existe senha padrão no código.
* Salão com mesas 1–100, balcão/retirada com número de pedido e cliente; cardápio, pedidos com adições/remoções e autoria dos itens; acompanhamento de preparo.
* Estoque por produto; produto pausado ou zerado sai da seleção de novos pedidos. Cadastro detecta alterações concorrentes de estoque para não sobrescrever vendas recentes.
* Serviço de 10% opcional, inicialmente desligado. Regra técnica adotada para descontos: apenas gerente, motivo obrigatório, antes de recebimentos, limitado ao subtotal; serviço calculado após desconto.
* Recebimentos parciais/mistos, dinheiro/Pix/débito/crédito/fiado, autorização do gerente por compra fiada, vencimento opcional e quitações parciais. Registro financeiro não realiza cobrança bancária.
* Caixa conjunto, fundo inicial, suprimentos, retiradas, conferência física e histórico. Relatórios distinguem autoria das vendas de responsável pelo recebimento.
* Transferência de itens preserva autoria. Cancelamento e transferência da origem são bloqueados após recebimentos ou desconto para evitar inconsistências. Cancelamento exige gerente e motivo. Reabertura exige gerente e motivo e preserva pagamentos; bloqueada se a mesa já tiver outra conta aberta.
* Android persiste pedidos em SQLite e credenciais em SecureStore; filas separadas para sincronização e impressão. Identificadores de operação evitam duplicação no reenvio. Recebimentos e fechamento exigem comunicação com o servidor local.
* Conflitos de estoque, preço e conta fechada são sinalizados; pedidos não são descartados silenciosamente nem anexados automaticamente a outra conta após reconexão.
* Adaptador inicial Bluetooth SPP/ESC-POS, seleção de dispositivo pareado e reimpressão identificada. Ainda sem validação física.
* Servidor local como autoridade de escrita. Sincronização versionada por snapshots HTTPS para réplica de consulta; mutações remotas bloqueadas. Blueprint Render e migrations iniciais para SQLite/PostgreSQL criados. Nenhuma conta Render/Neon foi conectada ou publicada.
* Backup consistente do SQLite com AES-256-GCM e restauração apenas em arquivo novo; chave no ambiente local. Criado backup demonstrativo e restaurado com verificação de integridade em arquivo separado. Agendamento e cópia externa ainda dependem da implantação.

### 14.2 Validação e limites da entrega
* Testes automatizados cobrem cálculo financeiro, permissões, reenvio sem duplicação, caixa, fiado, concorrência, estoque, conflitos offline e réplica. Resultados finais registrados em docs/VALIDACAO.md.
* Build web/backend e execução compilada verificados por HTTP, incluindo login e leitura autenticada, sem inserir vendas de teste no banco demonstrativo. Testes de integração usam bancos separados em artifacts.
* Exportação do bundle Android realizada; isso não equivale a gerar/instalar APK ou testar Bluetooth real.
* Revisão visual automatizada interrompida: ferramenta de controle do computador não conseguiu identificar a URL do navegador com segurança. Não houve confirmação visual completa das telas.
* Divisão por pessoas usa valores parciais; seleção de itens auxilia cálculo no painel, sem vinculação automática dos pagamentos a cada item individual. Estornos financeiros ainda não implementados.
* Ainda necessários: revisão visual, APK em Android real, compra/teste de impressora, fila operacional de impressão para cinco celulares, rede/HTTPS local, implantação Render/Neon e homologação da recuperação após quedas.
* Antes de operar, substituir cardápio, preços e estoques demonstrativos pelos reais. Não apresentar a primeira versão como sistema integralmente homologado.

### 14.3 Documentação de engenharia
* README.md: comandos para preparar, executar, verificar e configurar nuvem/backup.
* docs/ARQUITETURA.md: decisões, responsabilidades e limites.
* docs/API.md: contratos REST e evento de atualização.
* docs/HOMOLOGACAO.md: critérios para teste físico e implantação.
* docs/VALIDACAO.md: evidências e resultados da primeira entrega.

## 15. Identidade visual solicitada — 15/11/2026

* Usuário solicitou inspiração no Nordeste/RN, chapéu de matuto nordestino e tons marrons.
* Painel web e Android atualizados com couro marrom, areia, caramelo, barro e detalhes de caatinga. Não se trata de reproduzir as cores oficiais da bandeira estadual.
* Marca com chapéu nordestino substitui a chama; favicon próprio no web e símbolo nativo no Android.
* Referência da paleta e aplicação: docs/IDENTIDADE_VISUAL.md. Revisão visual em navegador/dispositivo físico continua pendente; compilar não substitui essa revisão.

## 16. APK gerado e prévia Expo Go — 15/11/2026

* APK 0.1.0 gerado com sucesso por assembleRelease em Windows, com assinatura interna RSA 3072 e verificação APK Signature Scheme v2.
* Arquivo: artifacts/apk/Matuto-Lanches-0.1.0.apk, aproximadamente 38,3 MiB. Pacote br.com.matuto.atendimento, versionCode 1, mínimo API 24, target API 36, ARM32 e ARM64. Bundle JavaScript/Hermes incluído; sem depender do Metro para abrir.
* SHA-256: 127416ec0272b8148796fdb07ee0276ae3de6e2dce18a646009f99e1456515c3. Relatório em artifacts/apk/VERIFICACAO.txt e digest ao lado do APK.
* Java/SDK portáteis em .tools e caches em .gradle. Assinatura privada em .tools/signing, fora do versionamento e do APK. Preservar essa chave para atualizações.
* Corrigida geração de BuildConfig do módulo Bluetooth e ciclo CMake/Ninja no Windows por configuração nativa reproduzível; sem alterar código das dependências em node_modules.
* Expo Go é uma prévia e não gera APK. Usuário solicitou também continuar pelo Expo Go: servidor iniciado em modo --go --lan, com manifesto Android HTTP 200 e API da loja respondendo. QR/endereço locais em artifacts/expo-go.
* A biblioteca Bluetooth personalizada não existe no Expo Go; usar o APK para esse recurso. Não foi realizada instalação em aparelho físico ou homologação com impressora.

## 17. Publicação na conta Expo — 15/11/2026

* Usuário autorizou subir para o Expo após identificar ausência no painel da conta dev-julio-cesar. Sessão autenticada e papel Owner confirmados pela CLI oficial, sem solicitar senha.
* Criado e vinculado @dev-julio-cesar/matuto-lanches, ID df782bdb-8aed-4ee0-bd22-c5e601e6dd56.
* Prévia Android publicada com sucesso via EAS Update: branch expo-go, ambiente preview, runtime exposdk:58.0.0; grupo 3b3adf68-72fd-49b7-88a3-6e95d5af90bb e update 01a1e13c-e044-796d-9702-51b8f36defa0. Publicação consultada novamente no serviço.
* Link e QR oficiais, instruções e limites em docs/EXPO_PUBLICACAO.md. Cópia do QR em artifacts/expo-go.
* Publicados bundle/metadados do aplicativo, sem banco, dados de clientes, .env, backups ou chaves privadas. Backend continua local e exige alcance pela rede da loja.
* expo-updates instalado pela CLI para publicação; APK local anterior permanece inalterado, sem recebimento automático de OTA. Bluetooth segue restrito ao APK próprio.

## 18. Download do APK pelo Expo — 15/11/2026

* A pedido do usuário, o APK local já gerado foi hospedado no Expo com eas upload. Nenhuma chave privada foi enviada e não houve recompilação ou troca de assinatura.
* Registro 46f992c5-ab4c-46d0-90bb-87bc0fe7eb7a, projeto Matuto-Lanches da conta dev-julio-cesar; status FINISHED, plataforma ANDROID, distribuição INTERNAL.
* Página: https://expo.dev/accounts/dev-julio-cesar/projects/matuto-lanches/builds/46f992c5-ab4c-46d0-90bb-87bc0fe7eb7a.
* Download: https://expo.dev/artifacts/eas/54ZlQr-ZZWu6gaPW85QftUKOtk7NEbNAWTUEJL1GTt4.apk. Conferido HTTP 200 e tamanho 40.192.480 bytes.
* Link/QR de instalação separados do QR de prévia no Expo Go. Instruções e expiração do artefato em docs/EXPO_PUBLICACAO.md.
