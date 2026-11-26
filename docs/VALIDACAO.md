# Evidências da primeira versão — 15/11/2026

## Executado com sucesso

| Verificação                    | Resultado                                                                                          |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| TypeScript backend, web e core | `npm run check` passou                                                                             |
| TypeScript Android             | `npm run check` em mobile passou                                                                   |
| ESLint                         | `npm run lint` passou                                                                              |
| Testes de domínio/API          | 20 testes passaram, sem falhas                                                                     |
| Build web/backend              | `npm run build` passou; arquivos em web/dist e backend/dist                                        |
| Execução compilada             | Smoke HTTP: saúde, HTML do painel, login e estado autenticado passaram                             |
| Banco demonstrativo            | Oito produtos de exemplo; smoke não criou vendas                                                   |
| Exportação Android             | `npm run export:android` passou; bundle Hermes em mobile/dist                                      |
| Migration inicial SQLite       | Aplicada em banco de réplica isolado no teste de integração                                        |
| Backup/restore                 | Snapshot SQLite criptografado criado; restauração em arquivo novo passou em PRAGMA integrity_check |
| Auditoria Android              | Instalação final informou zero vulnerabilidades conhecidas                                         |

A instalação final de backend/web e ferramentas também informou **zero vulnerabilidades conhecidas**. As dependências transitivas corrigidas usam overrides no lockfile. Isso registra o resultado do gerenciador de pacotes nesta data, não uma garantia de ausência de falhas.

## Cenários automatizados

- Conversão de valores em centavos, taxa de serviço, desconto e pagamentos parciais.
- Autenticação, papéis e restrições de cozinha/garçom/gerente.
- Preço-base resolvido no servidor, ignorando valor injetado no pedido.
- Reenvio sem duplicar pedido, baixa de estoque, pagamento ou parcela de fiado.
- Caixa obrigatório para recebimentos e rejeição de pagamento acima do saldo.
- Fiado com aprovação do gerente, vencimento opcional e quitação parcial.
- Dinheiro esperado no caixa e diferença de fechamento.
- Cinco requisições simultâneas na mesma mesa e corrida pelo último produto.
- Pedido offline dirigido a conta já fechada e preço desatualizado com conflito explícito.
- Venda atribuída ao autor dos itens.
- Novos itens na mesma conta de balcão.
- Desconto/reabertura restritos ao gerente, com motivo.
- Edição antiga de produto não repõe estoque vendido inadvertidamente.
- Snapshot autorizado, rejeição de outra loja, proteção de versão e réplica sem escrita remota.

## Não verificado / não entregue como concluído

- Revisão visual completa: controle do computador encerrou a operação por não identificar com segurança a URL do navegador. Não foram contornados os controles da ferramenta.
- Instalação e operação em Android físico continuam pendentes. O APK foi posteriormente gerado em build release e verificado por assinatura/estrutura; isso não comprova execução física ou impressão Bluetooth.
- Impressão física, papel, bateria, múltiplos celulares e recuperação de falhas no equipamento a comprar.
- Rede e computador reais da loja, HTTPS local, serviço Windows e backup externo agendado.
- Deploy em Render/Neon e integração PostgreSQL real. SQL inicial PostgreSQL foi gerado, mas não aplicado em conta remota.
- Estorno financeiro e vínculo automático de cada parcela paga aos itens de uma pessoa. Não fazer ajustes diretos no banco para simular esses fluxos.
- Homologação operacional com cardápio, preços e estoque reais.

Os testes usam bancos novos em artifacts e não o banco demonstrativo principal. A documentação de arquitetura descreve as restrições de concorrência e de recuperação que permanecem relevantes na implantação.
