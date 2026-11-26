# Homologação antes de operar na loja

## Automatizada

Executar `npm run check`, `npm test`, `npm run build`; no mobile, `npm run check` e `npm run export:android`. Testes de integração usam banco separado em artifacts, nunca o banco da loja. Testes financeiros cobrem autorização, saldos, duplicação, serviço, fiado, parcelas, caixa, cinco requisições simultâneas, estoque, conflitos de preço/mesa e réplica de consulta.

## Equipamentos e operação — ainda não comprovados

- Instalar APK em Android real; testar primeira entrada, sessão, reinício do aplicativo e persistência da fila após reiniciar o aparelho.
- Com internet desligada e Wi-Fi ativo, cinco aparelhos lançam na mesma mesa; conferir itens, autor, saldo e estoque no computador.
- Com Wi-Fi desligado no celular, salvar e imprimir pedido; recebimentos/fechamento devem permanecer bloqueados. Religar Wi-Fi e conferir sincronização única.
- Alterar estoque/preço e fechar mesa no servidor enquanto um celular está isolado; reconectar e conferir os conflitos na fila sem perda do papel já emitido.
- Impressora: confirmar Bluetooth SPP/ESC-POS; testar 58/80 mm, texto, bateria, papel, desligamento, perda de conexão, reimpressão identificada e tentativa de impressão de vários celulares. Definir operador/fila antes de liberar cinco aparelhos.
- Abrir caixa conjunto, receber dinheiro/Pix/cartões/fiado, quitar parcela, retirar dinheiro, fechar e conferir diferença física. Verificar relatório por autor de itens e transferência de mesa.
- Testar estoque zerado e pausa manual do gerente; item deve sair da seleção em aparelhos conectados. Isolados usam último cache conhecido e exibem aviso.
- Provisionar HTTPS/rede confiável e Windows protegido; não publicar servidor local na internet. Configurar autenticação e segredos reais sem compartilhar .env.
- Criar contas Render/Neon e configurar réplica; cortar internet e religar, conferir versão, dados e bloqueio de alterações remotas.
- Fazer backup com serviço parado e simular restauração em uma cópia isolada, incluindo prevenção de regressão de versão da réplica.
- Trocar cardápio/preços/estoques demonstrativos pelos reais antes de vender.

## Aceite

Não classificar como pronto para produção até concluir os testes físicos e os fluxos financeiros pendentes em ARQUITETURA.md. Build/export não equivalem a APK instalado nem a impressão homologada.
