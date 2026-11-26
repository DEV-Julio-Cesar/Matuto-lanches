# Matuto-Lanches — arquitetura inicial

## Decisões

1. **Uma loja, uma autoridade:** API Node/Express + Socket.io + Prisma com SQLite no computador Windows. Celulares e painel acessam essa API pela rede local. PostgreSQL/Neon armazena uma réplica de consulta; o mesmo código usa o provider PostgreSQL na nuvem. Instalações futuras devem separar lojas e credenciais; multiempresa ainda não está implementado.
2. **Offline em dois níveis:** sem internet, a rede local continua operando. Sem acesso à rede local, o Android persiste pedidos em SQLite, usa o último cardápio conhecido e tenta imprimir diretamente por Bluetooth. Recebimentos e fechamento dependem do servidor local.
3. **Nuvem somente consulta:** snapshots transacionais são enviados por HTTPS, com segredo próprio e versão crescente. A réplica rejeita versões antigas e mutações de negócio. Não há dois escritores independentes. A sincronização envia hashes de senha, registros de clientes e dados financeiros; use apenas a conta Neon/Render da empresa, segredo forte e HTTPS. Não habilitada sem configuração explícita.
4. **Dinheiro:** valores inteiros em centavos. Preço-base vem do banco; adicional informado pelo garçom é armazenado com a venda. Serviço de 10% opcional, inicialmente desligado, sobre produtos e adicionais após desconto do gerente. Desconto exige motivo, não pode superar o subtotal e só pode ser definido antes de receber. Remoção de ingrediente não altera o preço. Fiado liquida a parte da conta e cria uma dívida; pagamento posterior da dívida entra como movimento separado, sem duplicar receita de vendas.
5. **Concorrência:** fila de escrita no processo local e transações serializáveis. IDs únicos de operação + fingerprint impedem duplicar pedidos, recebimentos, quitações e movimentos no reenvio. Saldo/estoque são validados na transação. A aplicação local deve ter uma única instância de escrita.
6. **Conflitos offline:** falta de estoque, preço alterado ou conta original fechada geram conflito visível na fila do Android. Não há baixa negativa nem descarte silencioso. Pedido pode já ter sido preparado a partir de papel; conferir com o gerente antes de reenviar. Não há ajuste automático de preço nem migração silenciosa para nova conta.
7. **Impressão:** fila de impressão independente da fila de sincronização. Escrita Bluetooth não equivale a impressão física confirmada. Reimpressões identificadas; operador deve conferir papel. Adaptador ESC/POS ASCII inicial para 32 colunas, sem comando de corte presumido. Compatibilidade de impressora, permissões Android, concorrência e papel precisam de validação real. Impressora com Bluetooth SPP é necessária para o adaptador atual; BLE sozinho não basta.
8. **Relatórios:** autoria fica nos itens; transferir item mantém o vendedor original. Número de contas atendidas pode contar a mesma conta para mais de um garçom. Valor vendido por atendente exclui serviço, considera contas fechadas e não se confunde com quem recebeu o pagamento.
9. **Segurança:** senhas com bcrypt, JWT de 12h, papéis validados na API, segredos fora do código, limite de requisições, validação de entrada, JSON limitado, cabeçalhos Helmet e auditoria transacional. Login inicial exige rede; sessão válida e dados existentes permitem pedidos isolados. Troca de aparelho não recupera automaticamente fila ainda não sincronizada.
10. **Rede local:** HTTP é permitido para desenvolvimento e protótipo no Android. Antes do uso operacional com pessoas/dados reais, provisionar HTTPS local confiável ou VPN autenticada, isolamento da rede da loja, proteção de disco e backups. Não expor a porta do servidor local à internet. Isso é uma dependência de implantação, não uma propriedade já validada.

## Estrutura

```
backend/          API, banco, seed, réplica e testes de integração
web/              Painel React/Vite responsivo
mobile/           App Expo/React Native Android, SQLite, SecureStore e Bluetooth
packages/core/    Contratos, validação, dinheiro e recibos compartilhados
docs/             Arquitetura, contrato da API e roteiro de homologação
scripts/          Preparação e inicialização local
```

## Limites desta primeira implementação

- Impressora não comprada: não há homologação Bluetooth ou garantia de cinco conexões simultâneas. Até teste, usar um aparelho responsável pela impressão por vez, com conferência operacional.
- O Android tem fila de pedido no aparelho; impressão de pré-conta no web usa o navegador. Não existe pagamento bancário integrado, emissão fiscal ou delivery.
- Divisão por pessoas aceita valores parciais/mistos; seleção de itens calcula uma parte no painel, sem vincular automaticamente cada pagamento à propriedade de cada item. Fracionar uma unidade entre pessoas exige informar valores. Transferência de quantidade existe na API; painel transfere a quantidade inteira do item.
- Cancelar/transferir itens com pagamentos ou desconto na origem é bloqueado até existir fluxo formal de estorno/reconciliação. Desconto e reabertura são exclusivos do gerente e auditados. Reabrir preserva pagamentos anteriores e exige mesa sem outra conta aberta. Estorno financeiro ainda não implementado; nunca simular estorno editando o banco.
- Não há serviço Windows instalado automaticamente ou rotação de backups automática. Scripts de backup consistente SQLite, criptografia AES-256-GCM e restauração para arquivo novo estão disponíveis. Guardar BACKUP_KEY fora do computador é responsabilidade de implantação. A réplica não substitui backup: cancelamentos ou erros podem ser replicados.
- Snapshot integral foi escolhido para o volume inicial; limites de tamanho, crescimento do histórico e política de retenção precisam ser medidos antes de expansão.
- Sincronização e concorrência são testadas por API em SQLite; PostgreSQL e rede física exigem homologação separada. Migrations iniciais versionadas para SQLite e PostgreSQL estão em backend/prisma/{provider}/migrations. Deploy usa migrate deploy. O banco demonstrativo local já criado usa db push; ao adotar migrations nele, conferir o schema e fazer baseline sem apagar dados. Nunca reescrever uma migration aplicada em ambiente real.

## Referências consultadas

- [Render Free](https://render.com/docs/free): plano gratuito pode suspender instâncias ociosas e tem limites; o funcionamento da loja não depende dele.
- [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/): persistência no aparelho.
- [Bluetooth Classic](https://github.com/kenjdavidson/react-native-bluetooth-classic): módulo nativo, exige build próprio.
