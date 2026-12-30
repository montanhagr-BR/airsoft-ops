# Airsoft Field Ops — contexto para o Claude Code

Responder sempre em português do Brasil. Dono: Gabriel.
Nome do app desde 30/12/2026: **Airsoft Field Ops** (na loja, "Airsoft Field Ops by Montanha"); antes era Montanha Bomb System / Airsoft Ops. Pacote `br.com.airsoftops`, repositório, site e ID da assinatura continuam os mesmos.
Projeto separado do "Hollywood Bomb" (Arduino). O app está sendo refeito: não há usuários ativos, mudanças de banco/estrutura são permitidas.

## Estrutura
- `outputs/` — app web (fonte principal). Publicado no Netlify (site `warm-hummingbird-8988f6`), deploy automático a partir do GitHub `montanhagr-BR/airsoft-ops`, branch `main`.
- `android-app/` — app Android (Kotlin, WebView) que carrega cópias das páginas em `android-app/app/src/main/assets/www`, servidas como `https://airsoft.local`.
  - Sincronizar as páginas: `node scripts/sync-android-assets.cjs` (`--check` só confere).
  - Compilar: `cd android-app; .\gradlew.bat assembleDebug` → `app/build/outputs/apk/debug/app-debug.apk`.
- `supabase/` — migrations (projeto Supabase `qmkkkmmglldodviufdug`). Aplicadas até a 021 (020 = excluir a própria conta; 021 = assinatura Google Play). Edge Function `verify-play-purchase` (confere compras na API do Google; segredo `GOOGLE_SERVICE_ACCOUNT_JSON`).
- `tests/` — testes node (`*.test.cjs`), Playwright (`*-ui.cjs`) e banco com PGlite (`*-db.cjs`).
- Revisão completa de dezembro/2026: `REVISAO-2026-12.md`.
- Google Play: guia em `play-store/LEIA-ME.md`. Build `release` = versão da loja (sem atualizador próprio); `debug` = APK de fora da loja, com atualizador (GitHub Releases + `outputs/app-update.json`, lançado por `scripts/lancar-versao.ps1`).

## Arquitetura (resumo)
- Estado compartilhado via `AirsoftBus` (localStorage + BroadcastChannel) e `outputs/airsoft-cloud.js` (Supabase realtime). O Controle é a autoridade; jogadores enviam `game_events` com deltas (`changes`), filtrados por `PLAYER_FIELDS` e só de jogador aprovado.
- Cofre de senhas (migration 018): um trigger troca os códigos do estado por marcadores (`§armCode`, `§b:<id>:defuseCode`); a validação é pela RPC `check_game_secret` (limite de 12 erros/min); `my_team_code` para o time. `AirsoftSecrets` em `airsoft-shared.js`.
- Contatos dos jogadores ficam privados (migration 016), lidos de `game_registrations`.
- Painel do dono: `outputs/painel.html|css|js` — assinantes, jogadores dos eventos, cobrança por Pix copia-e-cola (`pix.js`, QR local) e cortesia (migration 017).
- Mapas: Leaflet (em `outputs/vendor/leaflet`) + satélite Esri World Imagery (`airsoft-maps.js`). Chave ArcGIS em `maps-config.js` (com restrição de referrer para o site Netlify e `https://airsoft.local`). Imagem do campo sobreposta, salva no bucket `field-images` (migration 019). Google Maps foi removido e a chave do Google apagada.

## Pendências
1. Testar o APK novo no aparelho (compilado em 11/12/2026, sem erros). O `PrototypeWebScreen.kt` só abre na WebView URLs confiáveis (airsoft.local / site Netlify); câmera e GPS só para essas origens — conferir isso no celular.
2. Verificar se a restrição da chave Esri está valendo: a chave antiga deve estar morta, e a nova deve ser recusada fora do site.
3. Teste real de GPS em campo com vários aparelhos.
4. NÃO mexer no OAuth "Cliente Web 1" do Google Cloud: é usado no login com Google pelo Supabase.
