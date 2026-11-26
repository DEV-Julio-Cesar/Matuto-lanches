# Contrato inicial — /api

JSON em UTF-8. Enviar `Authorization: Bearer <token>` nas rotas protegidas. Datas em ISO 8601; valores monetários em centavos inteiros. Resposta de erro `{ "error": "mensagem" }`. 400 entrada inválida; 401 sessão; 403 permissão; 404 inexistente; 409 conflito; 500 falha interna. Cliente deve manter o mesmo operationId e corpo ao repetir uma operação com resultado incerto.

| Método e caminho         | Acesso            | Finalidade                                                                                            |
| ------------------------ | ----------------- | ----------------------------------------------------------------------------------------------------- |
| GET /health              | Público           | Saúde e horário do servidor                                                                           |
| POST /auth/login         | Público, limitado | E-mail/senha, retorna token e usuário                                                                 |
| GET /auth/me             | Autenticado       | Sessão atual                                                                                          |
| GET /state               | Autenticado       | Cardápio, contas abertas e dados permitidos ao papel; mode/lastSyncAt                                 |
| POST /orders             | Garçom/gerente    | operationId UUID, type mesa/balcao/retirada, tableNumber, customerName, expectedTabId opcional, items |
| PATCH /tabs/:id/service  | Garçom/gerente    | service boolean                                                                                       |
| POST /tabs/:id/payments  | Garçom/gerente    | operationId, amount, method; fiado exige customerId e autorização do gerente                          |
| POST /tabs/:id/close     | Garçom/gerente    | Exige saldo zero                                                                                      |
| POST /items/:id/transfer | Garçom/gerente    | targetTabId, quantity; origem sem pagamentos                                                          |
| DELETE /items/:id        | Gerente           | reason; cancela e devolve quantidade ao estoque                                                       |
| PATCH /items/:id/status  | Autenticado       | status enviado/preparando/pronto/entregue                                                             |
| POST /products           | Gerente           | name/category/description/price/stock/available                                                       |
| PUT /products/:id        | Gerente           | Atualização completa do produto                                                                       |
| POST /customers          | Gerente           | name, phone                                                                                           |
| POST /debts/:id/settle   | Gerente           | operationId, amount, method; não aceita fiado para quitar fiado                                       |
| POST /users              | Gerente           | name, email, password mínimo 12 caracteres, role                                                      |
| GET /cash                | Gerente           | Caixa aberto, movimentos e dinheiro esperado                                                          |
| POST /cash/open          | Gerente           | opening                                                                                               |
| POST /cash/movements     | Gerente           | operationId, type retirada/suprimento, amount, reason                                                 |
| POST /cash/close         | Gerente           | closing; registra esperado e diferença                                                                |
| GET /reports             | Gerente           | Até 500 contas recentes, vendas por autor em todo histórico, 30 caixas e 100 eventos de auditoria     |
| POST /sync/snapshot      | Segredo próprio   | Somente na réplica; snapshot versionado da loja                                                       |

Item de pedido: productId, quantity 1–100, additions [{name,price}], removals [string], note; expectedUnitPrice opcional permite detectar preço offline desatualizado. Nome e preço-base são resolvidos no servidor. Mesas 1–100. Novos pedidos de mesa são agregados à conta aberta; expectedTabId impede anexar a uma conta diferente após reconexão.

Controles adicionais do gerente: `PATCH /tabs/:id/discount` recebe discount em centavos e reason; exige conta sem pagamentos e desconto menor ou igual ao subtotal. `POST /tabs/:id/reopen` recebe reason e preserva pagamentos anteriores; mesa não pode ter outra conta aberta. Esses controles também são bloqueados na réplica.

Atualização de produto por PUT exige `expectedUpdatedAt`, com a data recebida no último estado. Se houve venda ou edição nesse intervalo, retorna 409 e o gerente deve carregar novamente o produto, evitando sobrescrever o estoque atual com um cadastro antigo.

Fiado: gerente autenticado pode autorizar diretamente; garçom envia managerEmail/managerPassword para essa compra. Esses dados não são persistidos no registro de operação nem nos logs. dueAt é opcional. Não enviar senha por rede pública ou HTTP fora da rede de desenvolvimento.

WebSocket Socket.io: cliente conecta com auth.token. Servidor emite `state:changed` sem dados pessoais; cliente recarrega `/state`. Socket desconecta ao vencer o JWT. Polling periódico complementa notificações e recuperação de conexão.
