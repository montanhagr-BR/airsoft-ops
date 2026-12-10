# Revisão técnica — dezembro de 2026

Revisão do código feita a partir do GitHub (`dd41b84`) mais o trabalho local que ainda não tinha sido enviado (laboratório integrado, SO do artefato, manual ilustrado).

## Erros corrigidos

### 1. Contatos de todos os jogadores visíveis para qualquer membro da sala (grave, LGPD)
O gatilho `registration_roster_guard` (migração 008) copiava email, telefone e contato de emergência de cada inscrição para `game_sessions.state.players`. Esse estado é lido por todos os jogadores e artefatos da sala. Assim, qualquer jogador conseguia ver os dados de todos os outros abrindo as ferramentas do navegador.

- `supabase/migrations/016_private_contacts.sql` redefine o gatilho sem os contatos e limpa as salas existentes.
- O Controle passou a buscar os contatos direto em `game_registrations`, que só o organizador e o próprio jogador podem ler (`AirsoftCloud.loadPlayerContacts`).
- Teste: `tests/private-contacts-db.cjs`. Ele falha sem a migração 016 e passa com ela.

### 2. Jogador não aprovado (ou de qualquer conta) podia alterar a partida
O Controle aceitava o estado enviado por qualquer aparelho de jogador, inclusive pendente, e só bloqueava uma lista de campos. Isso permitia, por exemplo, mudar `terminalOwner` (dono do terminal) ou validações direto pelo celular.

- O jogador agora precisa estar **aprovado** na operação.
- O jogador só altera os campos que a tela do jogador realmente usa (lista `PLAYER_FIELDS` em `airsoft-cloud.js`).

### 3. Ações simultâneas se apagavam
Cada aparelho mandava o estado inteiro. Quando dois jogadores agiam juntos, o segundo envio desfazia o primeiro.

- Agora os aparelhos enviam só os campos que mudaram (`changes`), capturados no momento da ação. O Controle aplica essas mudanças sobre o estado atual.
- Aparelhos com a versão antiga continuam funcionando: o envio completo é tratado como antes, mas com o filtro de campos.
- Teste: `tests/member-event-filter.test.cjs`.

### 4. APK com sons e voz quebrados e arquivos faltando
A cópia `android-app/.../www/airsoft-shared.js` tinha uma versão antiga que declarava `const AirsoftAudio` e `const AirsoftVoice`. Essas declarações escondiam as versões novas de `airsoft-audio.js`. No APK isso fazia **Silenciar sons**, **Testar sirene** e **Testar explosão** darem erro, e a voz não usava o TTS nativo do Android. Além disso, `artifact-os.js`, `artifact-terminal.js` e os CSS do artefato não estavam no repositório do Android.

- Novo `scripts/sync-android-assets.cjs` copia `outputs/` para o Android. Use `--check` para conferir.
- Os arquivos que não tinham uso no APK (`004_rejoin_controller.sql`, `AUTENTICACAO-WEB.md`) foram removidos dos assets.

### 5. WebView do Android aceitava qualquer site
`shouldOverrideUrlLoading` aceitava qualquer endereço que *contivesse* "netlify.app". Qualquer outro link também abria dentro do app, com acesso às pontes nativas, à câmera e ao GPS.

- Agora só `https://airsoft.local` e o site oficial abrem na WebView. Links externos e o login Google/Supabase vão para o navegador do sistema.
- Câmera e GPS só são liberados para as páginas do app.
- `ToneGenerator` protegido para não derrubar o app quando o áudio estiver ocupado.

### 6. Outros
- A flag `applyingRemote` agora é sempre restaurada (`try/finally`). Antes, um erro no meio do processamento podia parar a sincronização até recarregar a página.
- A versão enviada ao entrar na sala era `0.7.2`/`0.7.0` fixa; passou para `1.0.0-beta.8`.
- A mensagem "Assinatura mensal necessÃ¡ria" estava com o acento quebrado e foi corrigida.
- Os eventos dos aparelhos agora têm limite de 256 KB.

## Como aplicar
1. Rodar no SQL Editor do Supabase, nesta ordem: `016_private_contacts.sql`, `017_owner_billing.sql`, `018_game_secrets.sql`.
2. Publicar `outputs/` no Netlify.
3. Compilar o APK (o Kotlin foi alterado em `PrototypeWebScreen.kt`) e conferir a abertura do login Google.
4. Antes de cada build: `node scripts/sync-android-assets.cjs`.

## Testes
- `node tests/<nome>.test.cjs`: todos passam.
- Testes de interface com Playwright (`*-ui.cjs`, `interface-review.cjs`, `layout-usability.cjs`, `integrated-local-ui.cjs`): todos passam.
- Banco (PGlite): `PGLITE_PATH=<pglite>/dist/index.cjs node tests/private-contacts-db.cjs` e `owner-console-db.cjs` passam com todas as migrações.

## Segunda entrega: senhas protegidas e painel do dono

### Senhas fora do alcance dos celulares (migração 018)
- Um gatilho no banco move todas as senhas (arme, desarme, notebook, descriptografia, captura, revalidação e as senhas de cada bomba) para `game_secrets`, que só o Controle lê. No estado da sala fica apenas uma etiqueta, como `§armCode`.
- O artefato confere a senha digitada com `check_game_secret`, com limite de 12 erros por minuto.
- Quando uma senha é entregue ou decodificada, ela vai para `game_team_codes`. Cada jogador lê só a do próprio time (`my_team_code`).
- No laboratório local e offline, as senhas continuam normais.
- **Todos os aparelhos precisam estar atualizados** (site e APK). Um artefato antigo não consegue conferir senha numa sala nova.

### Painel do dono (`painel.html`, migração 017)
- Fica ligado à sua conta. O link "Meu painel · Cobranças e cortesias" aparece no painel principal.
- **Assinantes do app** (só o dono): situação de cada conta (teste, pago, vencido, cortesia), cobrança por Pix copia-e-cola com QR, confirmação de pagamento (+30 dias) e cortesia com ou sem prazo.
- **Jogadores dos meus eventos** (qualquer organizador): taxa de inscrição, cobrança por WhatsApp ou e-mail com o Pix, e marcar como pago, isento ou desfazer.
- **Minha chave Pix**: chave, nome, cidade e valor da mensalidade.
- O Pix segue o padrão BR Code do Banco Central (CRC conferido com o exemplo oficial). O QR é gerado no próprio aparelho.

## Pendências recomendadas (não alteradas)
1. **Decodificação no celular é confiada ao aparelho.** O servidor não confere se o jogador realmente terminou a barra de decodificação. Ficou bem mais difícil trapacear do que antes, mas ainda não é impossível.
2. **Cobrança também bloqueia jogadores.** O gatilho `require_app_access` (014) vale para qualquer conta. Depois de 7 dias, um jogador sem assinatura não consegue entrar na sala, se inscrever nem enviar ações. Confirme se a regra deveria valer só para quem cria salas. Criar uma conta nova também dá mais 7 dias.
3. **QR da sala gerado por serviço externo** (`api.qrserver.com`). O código da sala vai para um terceiro, e o QR não aparece sem internet. Vale gerar o QR localmente.
4. **APKs e zips dentro de `outputs/`.** Essa pasta é a publicada no Netlify. Se o deploy for feito a partir da pasta local, mais de 1 GB de APKs antigos vai junto. Vale mover os builds para fora de `outputs/`.
5. **Login Google no Android.** Precisa de teste em aparelho real com o retorno `airsoftops://auth-callback`.
