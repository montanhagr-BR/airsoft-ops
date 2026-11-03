# Retorno do login Google ao Android

Na beta 6, o login iniciado no APK usa o endereço de retorno HTTPS habitual com `returnToApp=1`. O navegador mostra uma página de retorno que abre `airsoftops://auth-callback`, preservando os parâmetros e o fragmento enviados pelo Supabase. Se o navegador exigir um toque, o jogador pode usar “Voltar ao app”. A página não inicializa autenticação nem verificação de assinatura no navegador.

O APK mantém uma única atividade. Ao receber o retorno já estando aberto, recria a tela para processar a resposta no WebView com a mesma origem e armazenamento usados ao iniciar o login. Links externos de outras origens não são aceitos como retorno.

É necessário instalar a beta 6 ou posterior. O endereço de retorno de produção deve continuar permitido em Authentication / URL Configuration no Supabase, incluindo seus parâmetros de fluxo. Não é necessário mudar o callback do provedor Google: ele continua apontando para o Supabase.

Validação: testes do endereço de retorno e preservação de fragmento, página de retorno em navegador real sem chamadas de autenticação e compilação Android. A confirmação completa com uma conta Google depende do login interativo no aparelho.
