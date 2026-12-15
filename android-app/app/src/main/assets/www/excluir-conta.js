// Página "Excluir minha conta": exigência da Google Play (no app e na web).
(() => {
  const $ = id => document.getElementById(id);
  const cfg = window.AIRSOFT_SUPABASE_CONFIG;
  const msg = (text, error) => { $('mensagem').textContent = text; $('mensagem').className = error ? 'erro' : 'ok'; };
  if (!cfg || !window.supabase) { $('semLogin').hidden = false; msg('Não foi possível carregar o login. Tente de novo mais tarde.', true); return; }
  const client = window.supabase.createClient(cfg.url, cfg.publishableKey || cfg.anonKey);

  async function start() {
    const { data } = await client.auth.getSession();
    const user = data && data.session && !data.session.user.is_anonymous ? data.session.user : null;
    $('semLogin').hidden = !!user;
    $('comLogin').hidden = !user;
    if (user) $('contaEmail').textContent = user.email || 'conta sem e-mail';
  }

  $('confirmacao').addEventListener('input', () => {
    $('excluir').disabled = $('confirmacao').value.trim().toUpperCase() !== 'EXCLUIR';
  });

  $('excluir').addEventListener('click', async () => {
    if (!confirm('Excluir sua conta para sempre? Isso não pode ser desfeito.')) return;
    $('excluir').disabled = true;
    msg('Excluindo sua conta…');
    const { error } = await client.rpc('delete_my_account', { confirmation: $('confirmacao').value });
    if (error) { msg(error.message || 'Não foi possível excluir a conta.', true); $('excluir').disabled = false; return; }
    await client.auth.signOut().catch(() => {});
    for (const key of Object.keys(localStorage)) if (/^airsoft|^sb-/.test(key)) localStorage.removeItem(key);
    $('comLogin').hidden = true;
    msg('Sua conta foi excluída. Obrigado por ter jogado com a gente.');
  });

  start().catch(() => { $('semLogin').hidden = false; });
})();
