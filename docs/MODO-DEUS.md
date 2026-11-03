# Modo Deus

Conta proprietária: **montanhagr@gmail.com**. Entre com essa conta no app e abra **Modo Deus · Administração geral** no painel. No navegador, use https://warm-hummingbird-8988f6.netlify.app/admin.html após fazer login.

Em **Controle total**, escolha o que deseja gerenciar. A busca percorre os registros de toda a plataforma, com páginas de 25 resultados, incluindo jogos de outros organizadores.

- **Ver dados** mostra o conteúdo gravado e permite baixar o registro.
- **Editar** permite corrigir os campos do registro. Nos jogos, é possível mudar nome, forças, tempo restante, situação e configurações. O estado completo também está disponível para ajustes avançados.
- **Encerrar jogo** finaliza e arquiva a partida, fecha as inscrições e desconecta os aparelhos, sem apagar o histórico. O comando funciona mesmo quando o jogo está recebendo atualizações. Para finalizar mantendo a tela de resultados, use Editar e altere a situação para finished.
- **Apagar** exige digitar APAGAR. Encerre jogos em andamento antes de apagá-los. Ao apagar um jogo, também são removidos seus participantes, inscrições, bombas e eventos. Para apagar uma conta, digite o e-mail dela; seus jogos e demais registros vinculados também são removidos.
- **Mensalidades e validade** permite ajustar até quando uma conta terá acesso. **Períodos de teste** permite ajustar a validade do teste sem recriar seu início.
- **Pagamentos registrados** permite corrigir ou excluir um recebimento. Isso não altera a validade da assinatura automaticamente; ajuste-a separadamente.

A conta administradora não pode ser apagada pelo painel. O histórico administrativo é preservado para consulta. Senhas e chaves de autenticação não são exibidas. O painel não efetua cobranças automáticas.

Se alguém alterar um registro enquanto você o edita, a gravação é recusada para evitar perder os novos dados: atualize a lista e abra o registro novamente.

## Implantação

Execute `supabase/migrations/015_owner_console.sql` no projeto Supabase. Ela só provisiona automaticamente o e-mail da proprietária se estiver confirmado. Todos os acessos aos dados e alterações exigem validação administrativa no servidor; esconder o botão não é o controle de acesso. Não há chave de serviço no app.

No Android, instale a beta 7 ou posterior para receber a tela incluída no APK. O painel web usa a mesma conta e os mesmos dados.
