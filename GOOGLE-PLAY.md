# Google Play

O guia completo para publicar na loja (chave, pacote, textos, formulários e pagamentos) está em
[play-store/LEIA-ME.md](play-store/LEIA-ME.md).

## Administração
Aplicar `013_platform_admin.sql`. A conta do dono é identificada no banco pela migration 015; não existe rota pública de autoatribuição. As tabelas administrativas não permitem acesso direto aos clientes; as funções verificam `auth.uid()`. Não há acesso a senhas.

## Cobrança pela Google Play (se for usada)
Especificação em `google-play/subscription-config.json`. Para cobrança automática real: produto `montanha_monthly` no Play Console, integração do Google Play Billing no Android, validação das compras no servidor (`purchases.subscriptionsv2.get`) com conta de serviço guardada nos segredos do servidor, notificações RTDN e testes na faixa interna antes de ativar.

Referências: https://developer.android.com/google/play/billing/integrate ; https://developer.android.com/google/play/billing/lifecycle/subscriptions
