# Publicar o Montanha Bomb System na Google Play

Pacote: `br.com.airsoftops` · Nome na loja: **Montanha Bomb System**

## O que já está pronto no projeto

| Item | Onde |
|---|---|
| Versão da loja sem o atualizador próprio (a Play proíbe app que se atualiza por fora dela) e sem a permissão de instalar apps | `android-app/app/src/release/AndroidManifest.xml`, `SELF_UPDATE=false` no build `release` |
| Permissões só do que o app usa: internet, câmera (QR), localização (mapa/GPS). Bluetooth removido | `AndroidManifest.xml` |
| Chave de envio (upload key) criada por você, fora do Git | `scripts/criar-chave-play.ps1` |
| Pacote da loja (`.aab`) assinado | `scripts/gerar-pacote-play.ps1` → `tmp/Montanha-Bomb-System-<versão>-play.aab` |
| Política de privacidade | https://warm-hummingbird-8988f6.netlify.app/privacidade.html |
| Excluir conta (no app e na web) | https://warm-hummingbird-8988f6.netlify.app/excluir-conta.html · no app: rodapé da tela inicial |
| Ícone 512×512, imagem de destaque 1024×500 e 7 capturas de tela | `play-store/imagens/` |
| Assinatura pela Google Play (app + servidor + banco) | ver seção 6 |

## Passo a passo

### 1. Conta de desenvolvedor (você)
1. Acesse https://play.google.com/console e crie a conta de desenvolvedor (taxa única de US$ 25). Use **conta pessoal** ou **organização** (organização exige CNPJ/D-U-N-S).
2. Confirme identidade e o celular Android pedidos pelo Google.
3. **Conta pessoal nova:** antes de publicar para todos, o Google exige um **teste fechado com pelo menos 12 testadores por 14 dias seguidos**. Junte 12 jogadores com conta Google e Android.

### 2. Chave e pacote (no PC)
```powershell
powershell -ExecutionPolicy Bypass -File scripts/criar-chave-play.ps1
```
Ele pede uma senha que só você vai saber. **Guarde uma cópia de `android-app/upload-key.jks` e da senha fora do PC** (pendrive, Google Drive). Depois:
```powershell
powershell -ExecutionPolicy Bypass -File scripts/gerar-pacote-play.ps1
```
Envie o `.aab` de `tmp/`. Na primeira vez, aceite a **Assinatura de apps do Google Play** (o Google guarda a chave final; se a chave de envio se perder, dá para trocar).

A cada nova versão para a loja, aumente a versão antes (o `scripts/lancar-versao.ps1` já faz isso) — a Play recusa um `versionCode` já enviado.

### 3. Criar o app no Play Console
- Nome: **Montanha Bomb System** · Idioma padrão: Português (Brasil)
- App ou jogo: **App** (é uma ferramenta para partidas presenciais) · Gratuito ou pago: **Gratuito**

### 4. Página da loja (textos prontos)

**Descrição curta (até 80 caracteres):**
> Bomba, roubo de dados e dominação para airsoft, controlados pelo celular.

**Descrição completa:**
> O Montanha Bomb System transforma celulares e tablets nos equipamentos da sua partida de airsoft.
>
> MODOS DE JOGO
> • Bomba clássica: arme e desarme bombas em sequência, com senha, contagem regressiva, alarme e explosão.
> • Roubo de dados: invada o notebook, baixe, descriptografe e envie os arquivos antes do tempo acabar.
> • Dominação de terminal: capture e segure o terminal pelo tempo definido, com revalidação.
> • Localização de artefato: encontre o artefato escondido usando o GPS.
>
> PARA O ORGANIZADOR
> • Crie o evento, abra as inscrições antecipadas e compartilhe o link.
> • Monte as forças (times), aprove os jogadores e cadastre os aparelhos da bomba pelo QR Code.
> • Configure tempos com atalhos de um toque, senhas e penalidades.
> • Acompanhe a partida e o mapa de satélite com a posição dos times em tempo real.
>
> PARA O JOGADOR
> • Entre no jogo com o código da sala, veja seu time e acompanhe os objetivos.
>
> Feito para jogos presenciais de airsoft. Mantenha o app aberto durante a partida.

**Recursos gráficos:** `play-store/imagens/icone-512.png`, `destaque-1024x500.png` e as 7 `tela-*.jpg` (capturas de celular).
**Categoria:** Esportes (ou Ferramentas) · **E-mail de contato:** use um e-mail de suporte (ele fica público na loja).

### 5. Conteúdo do app (formulários do Play Console)

- **Política de privacidade:** `https://warm-hummingbird-8988f6.netlify.app/privacidade.html`
- **Acesso ao app:** o app exige login → informe **uma conta de teste** (e-mail e senha) criada só para os revisores do Google, já com acesso liberado (cortesia no Painel do dono).
- **Anúncios:** não contém anúncios.
- **Classificação de conteúdo (IARC):** categoria *Utilitário/Produtividade* ou *Jogo*; violência: **não** há violência gráfica (é um cronômetro/bomba cenográfica de airsoft, sem armas reais nem sangue); interação entre usuários: **sim** (jogadores no mesmo evento veem nomes/times); compartilha localização: **sim** (com o organizador durante a partida); compras digitais: **não** (veja o item 6).
- **Público-alvo:** 18 anos ou mais. Não é direcionado a crianças.
- **Apps de notícias / governo / saúde / financeiro:** não.
- **Segurança dos dados** (respostas):
  - Coleta dados: **sim** · Criptografados em trânsito: **sim** · Usuário pode pedir exclusão: **sim** (link de excluir conta acima).
  - **Informações pessoais:** nome, e-mail, telefone (inscrição) → *coletados*, finalidade *Funcionalidade do app* e *Gerenciamento de conta*; não compartilhados com terceiros para outros fins.
  - **Localização:** precisa e aproximada → *coletada*, *Funcionalidade do app*; compartilhada com o organizador da partida (outros usuários do app).
  - **Fotos e vídeos:** não coletados (a câmera só lê QR; a imagem do campo é enviada pelo organizador → declare *Fotos* se o organizador enviar imagem do campo).
  - **Informações financeiras:** histórico de compras (assinatura pela Google Play) e pagamentos registrados pelo organizador/dono → *coletado*, *Funcionalidade do app* e *Gerenciamento de conta*. O app não vê dados de cartão.
  - Não há dados de saúde, contatos da agenda, SMS, arquivos, áudio ou histórico de navegação.
- **Permissões sensíveis:** localização em **primeiro plano** apenas (não pede localização em segundo plano) — não exige declaração especial. Câmera não exige declaração.
- **Serviço em primeiro plano / tela ligada:** o app só mantém a tela ligada enquanto está aberto (`FLAG_KEEP_SCREEN_ON`), sem serviço em segundo plano.

### 6. Assinatura pela Google Play (Play Billing)
Já está pronto no projeto:
- **No app:** quando o teste de 7 dias acaba, a tela de assinatura mostra o preço vindo da Play, o botão **Assinar**, **Já assinei: restaurar compra** e o link **Gerenciar assinaturas na Google Play** (`outputs/subscription.js` + `AppBillingBridge.kt`, biblioteca Play Billing 8).
- **No servidor:** a Edge Function `verify-play-purchase` (já publicada no Supabase) confere cada compra na API do Google, confirma (acknowledge) a compra e libera o acesso até a data de validade (migration 021, `play_until`). A compra fica presa à conta que comprou: o app envia à Play um código da conta (`obfuscatedAccountId`) e o servidor recusa compra de outra conta.
- **Renovações:** toda vez que o app abre, ele manda as assinaturas do aparelho para o servidor conferir; a nova validade entra sozinha. Cancelou → vale até o fim do mês pago. O painel do dono mostra “Google Play até …”.
- **No site (navegador):** a tela diz para assinar pelo app da Play e entrar com a mesma conta.

O que você precisa fazer (nesta ordem):
1. **Perfil de pagamentos:** Play Console → *Configurar* → *Perfil de pagamentos* (conta de comerciante, dados bancários para receber).
2. **Enviar um pacote** (`.aab`) para o teste interno ou fechado. A Play só deixa criar assinaturas depois que recebe um pacote com a biblioteca de cobrança.
3. **Criar a assinatura:** Play Console → *Monetizar com o Play* → *Produtos* → *Assinaturas* → *Criar assinatura*:
   - ID do produto: **`montanha_monthly`** · Nome: *Montanha Bomb System mensal*
   - Plano básico: ID **`monthly`**, *Renovação automática*, período **1 mês**, preço **R$ 30,00** (deixe a Play converter para outros países ou só disponibilize no Brasil) → **Ativar**.
   - Os IDs precisam ser exatamente esses (estão no código).
4. **Conta de serviço (para o servidor conferir as compras):**
   - Google Cloud Console → crie um projeto novo (ou use um existente) → ative a **Google Play Android Developer API**.
   - *IAM e administrador* → *Contas de serviço* → *Criar conta de serviço* (sem papéis) → *Chaves* → *Adicionar chave* → **JSON**. Guarde o arquivo; ele é secreto.
   - ⚠️ Não mexa no OAuth “Cliente Web 1” (é o login com Google).
   - Play Console → *Usuários e permissões* → *Convidar novos usuários* → e-mail da conta de serviço (termina em `iam.gserviceaccount.com`) → permissões do app: **Ver informações financeiras** e **Gerenciar pedidos e assinaturas**.
5. **Colar a chave no Supabase:** painel do Supabase → *Edge Functions* → *Secrets* → novo segredo **`GOOGLE_SERVICE_ACCOUNT_JSON`** com o conteúdo inteiro do arquivo JSON. Depois apague o arquivo do Downloads (ou guarde num lugar seguro).
   - A permissão da conta de serviço pode levar até 24–36 h para começar a valer na API do Google.
6. **Testar sem pagar:** Play Console → *Configuração* → *Teste de licença* → adicione seu e-mail e o dos testadores. Para eles a compra é de teste (não cobra) e a renovação mensal acontece a cada 5 minutos. Instale o app pela faixa de teste (não pelo APK de fora) e teste: assinar, fechar e abrir (renovação), cancelar na Play, restaurar compra.
7. Na *Segurança dos dados*, marque também **Informações financeiras → Histórico de compras** (*Funcionalidade do app*, *Gerenciamento de conta*).

Limitação conhecida: o servidor ainda não recebe os avisos em tempo real da Play (RTDN). Um reembolso só tira o acesso quando a validade daquele mês terminar. Dá para adicionar depois com Pub/Sub.

Cobranças de **taxa de evento** entre organizador e jogadores (Pix por fora, presencial) são pagamento de serviço físico e podem continuar.

### 7. Teste fechado → produção
1. *Testar e lançar → Teste fechado*: crie a faixa, envie o `.aab`, adicione os 12+ testadores (lista de e-mails ou Grupo do Google) e compartilhe o link de participação.
2. Depois de 14 dias com 12 testadores ativos, peça o **acesso à produção** e responda o questionário do Google.
3. Publique na produção.

### 8. Celulares que já usam o APK de fora da loja
O APK atual (GitHub Releases) é assinado com outra chave. Para passar para a versão da loja, a pessoa **desinstala o APK e instala pela Play** (a conta e os jogos ficam na nuvem; só as configurações locais do aparelho somem). Quem continuar no APK de fora segue recebendo atualizações pelo atualizador próprio.
