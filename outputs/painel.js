(() => {
  const cfg = window.AIRSOFT_SUPABASE_CONFIG;
  const client = window.supabase.createClient(cfg.url, cfg.publishableKey || cfg.anonKey);
  const $ = id => document.getElementById(id);
  const money = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const date = v => v ? new Date(String(v).length === 10 ? v + 'T12:00:00' : v).toLocaleDateString('pt-BR') : '—';
  const isoDate = d => d.toISOString().slice(0, 10);
  let me = null, isOwner = false, pix = null, accountsPage = 0, accounts = [], events = [], players = [], charge = null, courtesyTarget = null, busy = false;

  async function rpc(name, args) { const r = await client.rpc(name, args); if (r.error) throw r.error; return r.data; }
  function el(tag, text, className) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (className) e.className = className; return e; }
  function say(text, error = false) { const f = $('feedback'); f.hidden = !text; f.textContent = text || ''; f.dataset.tone = error ? 'error' : 'ok'; if (text) setTimeout(() => { if (f.textContent === text) f.hidden = true; }, 6000); }
  async function run(task) { if (busy) return; busy = true; try { await task(); } catch (e) { say(e.message || 'Não foi possível concluir.', true); } finally { busy = false; } }
  function button(label, onClick, kind = 'btnSecondary') { const b = el('button', label, kind); b.type = 'button'; b.onclick = () => run(onClick); return b; }
  function tag(status, text) { return el('span', text, 'tag ' + status); }
  function metric(label, value) { const card = el('div', null, 'opCard metric'); card.append(el('strong', String(value)), el('span', label)); return card; }

  // ---------- Tabs ----------
  function showTab(tab) {
    for (const b of document.querySelectorAll('[data-tab]')) { const on = b.dataset.tab === tab; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }
    $('accountsArea').hidden = tab !== 'accounts'; $('eventsArea').hidden = tab !== 'events'; $('pixArea').hidden = tab !== 'pix';
    if (tab === 'accounts') run(loadAccounts);
    if (tab === 'events') run(loadEvents);
  }
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));

  // ---------- Pix ----------
  async function loadPix() {
    const r = await client.from('pix_settings').select('pix_key,receiver_name,city,monthly_price').eq('user_id', me.id);
    pix = !r.error && r.data && r.data[0] ? r.data[0] : null;
    if (pix) { $('pixKey').value = pix.pix_key; $('pixName').value = pix.receiver_name; $('pixCity').value = pix.city; $('pixPrice').value = pix.monthly_price; }
  }
  $('pixForm').onsubmit = e => { e.preventDefault(); run(async () => {
    await rpc('save_pix_settings', { key: $('pixKey').value, receiver: $('pixName').value, receiver_city: $('pixCity').value, price: Number($('pixPrice').value || 30) });
    await loadPix(); say('Chave Pix salva.');
  }); };

  // ---------- Charge dialog ----------
  function openCharge({ who, amount, description, phone, email, onPaid }) {
    if (!pix) { say('Cadastre sua chave Pix primeiro.', true); showTab('pix'); return; }
    const txid = 'MBS' + Date.now().toString(36).toUpperCase();
    const code = AirsoftPix.payload({ key: pix.pix_key, name: pix.receiver_name, city: pix.city, amount, txid });
    charge = { onPaid };
    $('chargeWho').textContent = who + ' · ' + money(amount) + ' · ' + description;
    $('chargeQr').innerHTML = AirsoftPix.qrSvg(code, 220); // SVG built locally from our own payload
    $('chargeCode').value = code;
    const message = 'Olá! Segue o Pix de ' + money(amount) + ' referente a ' + description + ' (Montanha Bomb System).\n\nPix copia e cola:\n' + code;
    const digits = String(phone || '').replace(/\D/g, '');
    $('whatsapp').hidden = !digits;
    if (digits) $('whatsapp').href = 'https://wa.me/' + (digits.length <= 11 ? '55' + digits : digits) + '?text=' + encodeURIComponent(message);
    $('mail').hidden = !email;
    if (email) $('mail').href = 'mailto:' + encodeURIComponent(email) + '?subject=' + encodeURIComponent('Pix · ' + description) + '&body=' + encodeURIComponent(message);
    $('chargeDialog').showModal();
  }
  $('copyCode').onclick = async () => {
    try { await navigator.clipboard.writeText($('chargeCode').value); $('copyCode').textContent = 'Copiado!'; }
    catch { $('chargeCode').select(); document.execCommand('copy'); $('copyCode').textContent = 'Copiado!'; }
    setTimeout(() => { $('copyCode').textContent = 'Copiar código'; }, 2000);
  };
  $('closeCharge').onclick = () => $('chargeDialog').close();
  $('confirmPaid').onclick = () => run(async () => { if (!charge) return; await charge.onPaid(); $('chargeDialog').close(); });

  // ---------- Accounts (owner) ----------
  function accountStatus(u) {
    if (u.status === 'admin') return ['admin', 'Administrador'];
    if (u.status === 'courtesy') return ['courtesy', u.courtesy_forever ? 'Cortesia sem prazo' : 'Cortesia até ' + date(u.courtesy_until)];
    if (u.status === 'play') return ['paid', 'Google Play até ' + date(u.play_until)];
    if (u.status === 'paid') return ['paid', 'Pago até ' + date(u.paid_until)];
    if (u.status === 'trial') return ['trial', 'Teste até ' + date(u.trial_expires_at)];
    return ['expired', u.paid_until ? 'Venceu em ' + date(u.paid_until) : 'Teste encerrado'];
  }
  async function loadAccounts() {
    const data = await rpc('owner_accounts', { search_term: $('accountTerm').value, page_number: accountsPage });
    accounts = data.users || [];
    $('metrics').replaceChildren(metric('Contas', data.total_users), metric('Pagando', data.paying), metric('Cortesia', data.courtesy), metric('Recebido no mês', money(data.revenue_month)));
    renderAccounts();
    $('accPrev').disabled = accountsPage === 0; $('accNext').disabled = accounts.length < 50;
  }
  function renderAccounts() {
    const filter = $('accountFilter').value, list = $('accounts'); list.replaceChildren();
    const price = Number(pix?.monthly_price || 30);
    for (const u of accounts.filter(u => !filter || u.status === filter)) {
      const [status, label] = accountStatus(u);
      const row = el('div', null, 'billRow'), info = el('div');
      const title = el('b', u.name || u.email || 'Sem nome'); title.append(tag(status, label)); info.append(title);
      info.append(el('small', (u.email || '') + ' · cadastro ' + date(u.created_at) + ' · ' + u.games + ' jogo(s)' + (u.courtesy_note ? ' · ' + u.courtesy_note : '')));
      const actions = el('div', null, 'adminActions');
      if (status !== 'admin') {
        actions.append(button('Cobrar ' + money(price), () => openCharge({ who: u.name || u.email, amount: price, description: 'mensalidade do app', email: u.email,
          onPaid: async () => {
            const base = u.paid_until && new Date(u.paid_until + 'T12:00:00') > new Date() ? new Date(u.paid_until + 'T12:00:00') : new Date();
            base.setDate(base.getDate() + 30);
            await rpc('admin_record_payment', { target_user: u.id, payment_amount: price, valid_until: isoDate(base), payment_note: 'Pix pelo painel' });
            say('Pagamento confirmado. Acesso liberado até ' + base.toLocaleDateString('pt-BR') + '.'); await loadAccounts();
          } }), 'btnPrimary'));
        if (status === 'courtesy') actions.append(button('Remover cortesia', async () => {
          if (!confirm('Remover a cortesia de ' + (u.name || u.email) + '?')) return;
          await rpc('owner_set_courtesy', { target_user: u.id, forever: false, valid_until: null, note: '', remove_courtesy: true });
          say('Cortesia removida.'); await loadAccounts();
        }));
        else actions.append(button('Liberar cortesia', () => openCourtesy(u)));
      }
      row.append(info, actions); list.append(row);
    }
    if (!list.children.length) list.append(el('p', 'Nenhuma conta encontrada.', 'muted'));
  }
  $('accountSearch').onsubmit = e => { e.preventDefault(); accountsPage = 0; run(loadAccounts); };
  $('accountFilter').onchange = renderAccounts;
  $('accPrev').onclick = () => { if (accountsPage > 0) { accountsPage--; run(loadAccounts); } };
  $('accNext').onclick = () => { accountsPage++; run(loadAccounts); };

  function openCourtesy(u) {
    courtesyTarget = u; $('courtesyWho').textContent = u.name || u.email;
    const d = new Date(); d.setDate(d.getDate() + 30); $('courtesyUntil').value = isoDate(d); $('courtesyUntil').min = isoDate(new Date());
    $('courtesyForever').checked = false; $('courtesyUntil').disabled = false; $('courtesyNote').value = '';
    $('courtesyDialog').showModal();
  }
  $('courtesyForever').onchange = () => { $('courtesyUntil').disabled = $('courtesyForever').checked; };
  $('closeCourtesy').onclick = () => $('courtesyDialog').close();
  $('courtesyForm').onsubmit = e => { e.preventDefault(); run(async () => {
    const forever = $('courtesyForever').checked;
    await rpc('owner_set_courtesy', { target_user: courtesyTarget.id, forever, valid_until: forever ? null : $('courtesyUntil').value, note: $('courtesyNote').value, remove_courtesy: false });
    $('courtesyDialog').close(); say('Cortesia liberada para ' + (courtesyTarget.name || courtesyTarget.email) + '.'); await loadAccounts();
  }); };

  // ---------- Events (organizer) ----------
  const feeLabels = { none: 'Sem taxa', pending: 'A pagar', paid: 'Pago', waived: 'Isento' };
  const teamLabels = { ct: 'Força 1', terrorist: 'Força 2' };
  async function loadEvents() {
    const previous = $('eventSelect').value;
    events = await rpc('organizer_events', {}) || [];
    const select = $('eventSelect'); select.replaceChildren();
    for (const ev of events) { const o = el('option', ev.name + ' · ' + ev.join_code + ' · ' + date(ev.created_at)); o.value = ev.id; select.append(o); }
    if (!events.length) { $('eventSummary').textContent = 'Você ainda não organiza nenhum evento ativo.'; $('players').replaceChildren(); $('feeForm').hidden = true; return; }
    $('feeForm').hidden = false;
    if (events.some(ev => ev.id === previous)) select.value = previous;
    await loadPlayers();
  }
  function currentEvent() { return events.find(ev => ev.id === $('eventSelect').value); }
  async function loadPlayers() {
    const ev = currentEvent(); if (!ev) return;
    $('feeAmount').value = Number(ev.registration_fee || 0);
    players = await rpc('organizer_event_players', { target_session: ev.id }) || [];
    const fee = Number(ev.registration_fee || 0), paid = players.filter(p => p.fee_status === 'paid');
    const summary = $('eventSummary'); summary.replaceChildren();
    for (const text of [players.length + ' inscritos', paid.length + ' pagos', players.filter(p => p.fee_status === 'pending').length + ' a pagar',
      players.filter(p => p.fee_status === 'waived').length + ' isentos', 'Recebido: ' + money(paid.reduce((t, p) => t + Number(p.fee_amount || fee), 0))]) summary.append(el('span', text));
    if (!isOwner) $('metrics').replaceChildren(metric('Eventos', events.length), metric('Inscritos', players.length), metric('Pagos', paid.length));
    renderPlayers();
  }
  function renderPlayers() {
    const ev = currentEvent(), filter = $('playerFilter').value, list = $('players'); list.replaceChildren();
    for (const p of players.filter(p => !filter || p.fee_status === filter)) {
      const row = el('div', null, 'billRow'), info = el('div');
      const title = el('b', p.name); title.append(tag(p.fee_status, feeLabels[p.fee_status] || p.fee_status)); info.append(title);
      info.append(el('small', [p.organization || 'Sem agremiação', teamLabels[p.team] || 'Sem força', p.phone, p.email, p.fee_note].filter(Boolean).join(' · ')));
      const actions = el('div', null, 'adminActions'), amount = Number(p.fee_amount || ev.registration_fee || 0);
      const setFee = (status, message) => async () => { await rpc('set_registration_fee', { registration_id: p.id, new_status: status, note: message }); say(p.name + ': ' + feeLabels[status] + '.'); await loadEvents(); };
      if (p.fee_status === 'pending' && amount > 0) actions.append(button('Cobrar ' + money(amount), () => openCharge({ who: p.name, amount, description: 'inscrição em ' + ev.name, phone: p.phone, email: p.email,
        onPaid: setFee('paid', 'Pix confirmado pelo painel') }), 'btnPrimary'));
      if (p.fee_status === 'pending') actions.append(button('Marcar pago', setFee('paid', 'Pagamento confirmado')), button('Isentar', setFee('waived', 'Isento pelo organizador')));
      if (p.fee_status === 'paid' || p.fee_status === 'waived') actions.append(button('Desfazer', setFee(Number(ev.registration_fee) > 0 ? 'pending' : 'none', '')));
      row.append(info, actions); list.append(row);
    }
    if (!list.children.length) list.append(el('p', 'Nenhum jogador nesta lista.', 'muted'));
  }
  $('eventSelect').onchange = () => run(loadPlayers);
  $('playerFilter').onchange = renderPlayers;
  $('feeForm').onsubmit = e => { e.preventDefault(); run(async () => {
    const ev = currentEvent(); if (!ev) return;
    await rpc('set_event_fee', { target_session: ev.id, amount: Number($('feeAmount').value || 0) });
    say('Taxa do evento salva.'); await loadEvents();
  }); };

  // ---------- Start ----------
  (async () => {
    try {
      const session = (await client.auth.getSession()).data.session;
      if (!session || session.user.is_anonymous) throw new Error('Entre com sua conta pelo painel principal e volte a esta página.');
      me = session.user;
      $('who').textContent = 'Conta: ' + (me.user_metadata?.full_name ? me.user_metadata.full_name + ' · ' : '') + me.email;
      isOwner = await rpc('is_platform_admin').catch(() => false);
      $('tabAccounts').hidden = !isOwner; $('priceLabel').hidden = !isOwner; $('ownerPages').hidden = !isOwner;
      await loadPix();
      $('panel').hidden = false; $('status').textContent = '';
      showTab(isOwner ? 'accounts' : 'events');
    } catch (e) { $('status').textContent = e.message || 'Não foi possível abrir o painel.'; }
  })();
})();
