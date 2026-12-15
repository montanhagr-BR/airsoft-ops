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
  - **Informações financeiras:** histórico de pagamentos registrados manualmente pelo organizador/dono → *coletado*, *Gerenciamento de conta*.
  - Não há dados de saúde, contatos da agenda, SMS, arquivos, áudio ou histórico de navegação.
- **Permissões sensíveis:** localização em **primeiro plano** apenas (não pede localização em segundo plano) — não exige declaração especial. Câmera não exige declaração.
- **Serviço em primeiro plano / tela ligada:** o app só mantém a tela ligada enquanto está aberto (`FLAG_KEEP_SCREEN_ON`), sem serviço em segundo plano.

### 6. Pagamentos — decisão pendente ⚠️
Hoje, quando o teste gratuito de 7 dias acaba, o app mostra “assinatura de R$ 30/mês” e manda falar com o administrador para pagar por fora (Pix). **Na Google Play isso não é permitido:** acesso pago ao app precisa usar o **Google Play Billing** (a Play fica com 15% na assinatura). Opções:
1. **Versão da loja gratuita por enquanto** (a mais rápida): o bloqueio de pagamento não aparece no app da loja; a cobrança fica para depois.
2. **Integrar o Google Play Billing** (assinatura `montanha_monthly`, R$ 30/mês): exige produto no Play Console, código no app e validação no servidor. Ver `google-play/subscription-config.json`.

Cobranças de **taxa de evento** entre organizador e jogadores (Pix por fora, presencial) são pagamento de serviço físico e podem continuar.

### 7. Teste fechado → produção
1. *Testar e lançar → Teste fechado*: crie a faixa, envie o `.aab`, adicione os 12+ testadores (lista de e-mails ou Grupo do Google) e compartilhe o link de participação.
2. Depois de 14 dias com 12 testadores ativos, peça o **acesso à produção** e responda o questionário do Google.
3. Publique na produção.

### 8. Celulares que já usam o APK de fora da loja
O APK atual (GitHub Releases) é assinado com outra chave. Para passar para a versão da loja, a pessoa **desinstala o APK e instala pela Play** (a conta e os jogos ficam na nuvem; só as configurações locais do aparelho somem). Quem continuar no APK de fora segue recebendo atualizações pelo atualizador próprio.
