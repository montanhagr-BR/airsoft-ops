(() => {
 const cfg=window.AIRSOFT_SUPABASE_CONFIG;
 const client=window.supabase.createClient(cfg.url,cfg.publishableKey||cfg.anonKey);
 const $=id=>document.getElementById(id);
 let page=0,selected=null,busy=false,dataPage=0,dataRequest=0,editor=null,mutating=false;
 const labels={status:'Situação',state:'Estado completo do jogo',registration_open:'Inscrições abertas',registration_capacity:'Limite de vagas',registration_team_choice:'Jogador escolhe o time',registration_force1_name:'Nome da força 1',registration_force2_name:'Nome da força 2',name:'Nome',organization:'Organização',email:'E-mail',phone:'Telefone',emergency_name:'Contato de emergência',emergency_phone:'Telefone de emergência',team:'Time aprovado',planned_team:'Força planejada',requested_team:'Time solicitado',display_name:'Nome exibido',role:'Função',metadata:'Informações adicionais',type:'Tipo de aparelho',bomb_id:'Bomba vinculada',plan:'Plano',paid_until:'Acesso válido até',expires_at:'Teste válido até',amount:'Valor (R$)',note:'Observação',event_type:'Tipo de evento',payload:'Dados do evento'};
 const money=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const date=v=>v?new Date(v.length===10?v+'T12:00:00':v).toLocaleDateString('pt-BR'):'—';
 function text(tag,value){const el=document.createElement(tag);el.textContent=value;return el;}
 function row(container,lines,action){const el=document.createElement('div');el.className='opCard';lines.forEach(line=>el.append(text('p',line)));if(action){const b=text('button',action.label);b.className='btnSecondary';b.type='button';b.onclick=action.run;el.append(b);}container.append(el);}
 async function rpc(name,args){const r=await client.rpc(name,args);if(r.error)throw r.error;return r.data;}
 async function load(){
 if(busy)return;busy=true;$('status').textContent='Carregando…';
 try{
 const session=(await client.auth.getSession()).data.session;
 if(!session){$('panel').hidden=true;throw new Error('Entre com sua conta pelo painel e volte a este link.');}
 if(!await rpc('is_platform_admin')){$('panel').hidden=true;throw new Error('Sua conta não tem acesso administrativo.');}
 const data=await rpc('admin_overview',{search_term:$('search').value,page_number:page});
 ['metrics','users','games','payments','audit'].forEach(id=>$(id).replaceChildren());
 row($('metrics'),['Usuários: '+data.total_users]);row($('metrics'),['Mensalidades em dia: '+data.active_subscribers]);row($('metrics'),['Recebimentos registrados: '+money(data.recorded_revenue)]);
 for(const u of data.users)row($('users'),[u.name||'Sem nome',u.email,u.subscription_status+' · válido até '+date(u.paid_until),'Cadastro: '+date(u.created_at)],{label:'Registrar pagamento',run:()=>{selected=u.id;$('paymentUser').textContent=u.email;$('paymentPanel').hidden=false;$('paymentPanel').scrollIntoView({behavior:'smooth'});}});
 if(!data.users.length)row($('users'),['Nenhum usuário nesta página.']);
 for(const g of data.games)row($('games'),[g.name||g.join_code,g.organizer||'—',g.status+' · '+g.join_code],g.status==='archived'?null:{label:'Encerrar e arquivar',run:async()=>{if(!confirm('Encerrar e arquivar este jogo? Os participantes receberão o encerramento.'))return;try{await rpc('admin_archive_game',{target_game:g.id});await load();}catch(e){$('status').textContent=e.message;}}});
 for(const p of data.payments)row($('payments'),[p.email,money(p.amount)+' · pago até '+date(p.paid_until),p.note||'',date(p.created_at)]);
 for(const a of data.audit)row($('audit'),[a.action+' · '+a.subject,a.actor||'—',date(a.created_at)]);
 $('prev').disabled=page===0;$('next').disabled=data.users.length<50;$('panel').hidden=false;$('status').textContent='Dados atualizados · página '+(page+1);await loadData();
 }catch(e){$('status').textContent=e.message||'Não foi possível carregar o painel.';}finally{busy=false;}
 }
 $('searchForm').onsubmit=e=>{e.preventDefault();page=0;load();};$('prev').onclick=()=>{if(page>0){page--;load();}};$('next').onclick=()=>{page++;load();};$('cancelPayment').onclick=()=>{$('paymentPanel').hidden=true;selected=null;};
 $('paymentForm').onsubmit=async e=>{e.preventDefault();if(!selected||busy)return;busy=true;const buttons=$('paymentForm').querySelectorAll('button');buttons.forEach(b=>b.disabled=true);try{await rpc('admin_record_payment',{target_user:selected,payment_amount:Number($('amount').value),valid_until:$('validUntil').value,payment_note:$('note').value});$('paymentPanel').hidden=true;selected=null;$('paymentForm').reset();busy=false;await load();}catch(error){$('status').textContent=error.message;}finally{busy=false;buttons.forEach(b=>b.disabled=false);}};
 function button(container,label,run,danger=false){const b=text('button',label);b.type='button';b.className=danger?'btnDanger':'btnSecondary';b.onclick=run;container.append(b);return b;}
 async function loadData(){
   const request=++dataRequest,resource=$('resource').value;
   $('dataStatus').textContent='Carregando registros…';
   try{
     const data=await rpc('admin_data_list',{resource,page_number:dataPage,search_term:$('dataSearch').value});
     if(request!==dataRequest)return;
     $('records').replaceChildren();
     for(const record of data.rows){
       const card=document.createElement('article');card.className='opCard';
       card.append(text('h3',record.state?.operationName||record.name||record.display_name||record.email||record.event_type||record.action||record.join_code||record.user_id||String(record.id)));
       if(record.join_code)card.append(text('p','Código: '+record.join_code));
       if(record.email&&record.name)card.append(text('p',record.email));
       if(record.status)card.append(text('p','Situação: '+record.status));
       if(record.session_id)card.append(text('p','Jogo: '+record.session_id));
       if(record.paid_until)card.append(text('p','Válido até: '+date(record.paid_until)));
       const actions=document.createElement('div');actions.className='adminActions';
       button(actions,'Ver dados',()=>openRecord(resource,record,data.spec,false));
       if(resource==='users'||data.spec.fields.length)button(actions,'Editar',()=>openRecord(resource,record,data.spec,true));
       if(resource==='game_sessions'&&!['finished','archived'].includes(record.status))button(actions,'Encerrar jogo',()=>finishGame(record),true);
       if(((!data.spec.read_only&&!['app_trials','app_subscriptions'].includes(resource))||resource==='users')&&!(resource==='game_sessions'&&record.status==='running'))button(actions,'Apagar',()=>{openRecord(resource,record,data.spec,false);$('deletePanel').hidden=false;$('deleteConfirmation').focus();},true);
       card.append(actions);$('records').append(card);
     }
     $('dataStatus').textContent=data.total+' registro(s) encontrado(s).';
     if(!data.rows.length)$('records').append(text('p','Nenhum registro encontrado.'));
     $('dataPage').textContent='Página '+(dataPage+1)+' de '+Math.max(1,Math.ceil(data.total/25));
     $('dataPrev').disabled=dataPage===0;$('dataNext').disabled=(dataPage+1)*25>=data.total;
   }catch(error){if(request===dataRequest)$('dataStatus').textContent=error.code==='PGRST202'?'Os controles ampliados ainda não foram ativados no servidor.':error.message;}
 }
 function addField(field,value){
   const label=document.createElement('label');label.append(text('span',labels[field]||field));
   let input;
   const choices=field==='status'?({game_sessions:['setup','running','finished','archived'],game_members:['pending','approved','rejected','offline'],game_bomb_devices:['pending','approved','removed'],game_registrations:['pending','approved','rejected']}[editor.resource]):field.includes('team')&&!field.includes('choice')&&!field.includes('name')?['','ct','terrorist']:field==='role'?['controller','artifact','player']:field==='type'?['tablet','phone','notebook']:null;
   if(choices){input=document.createElement('select');for(const v of choices){const option=text('option',v||'Sem definição');option.value=v;input.append(option);}input.value=value||'';}
   else if(typeof value==='object'&&value!==null){input=document.createElement('textarea');input.value=JSON.stringify(value,null,2);input.dataset.kind='json';}
   else {input=document.createElement('input');if(typeof value==='boolean'){input.type='checkbox';input.checked=value;input.dataset.kind='boolean';}else{input.type=typeof value==='number'||field==='registration_capacity'?'number':field==='paid_until'?'date':field==='expires_at'?'datetime-local':'text';input.value=field==='expires_at'&&value?new Date(new Date(value).getTime()-new Date(value).getTimezoneOffset()*60000).toISOString().slice(0,16):value??'';input.dataset.kind=input.type;}}
   input.className='portalInput';input.dataset.field=field;input.dataset.initialValue=JSON.stringify(input.dataset.kind==='boolean'?input.checked:input.value);label.append(input);$('recordFields').append(label);
 }
 function openRecord(resource,record,spec,editing){
   editor={resource,record,spec};$('recordFields').replaceChildren();$('recordStatus').textContent='';$('deletePanel').hidden=true;$('deleteConfirmation').value='';
   $('recordTitle').textContent=editing?'Editar registro':'Dados do registro';$('recordJson').textContent=JSON.stringify(record,null,2);
   $('recordHint').textContent=resource==='app_payments'?'Corrigir um recebimento não altera automaticamente a validade da mensalidade. Ajuste a validade em Mensalidades e validade.':'As alterações serão aplicadas ao registro selecionado. Se ele mudar em outro aparelho, atualize antes de salvar.';
   if(editing){
     const fields=resource==='users'?['name']:spec.fields;
     for(const field of fields)addField(field,record[field]);
     if(resource==='game_sessions'){
       for(const [field,label] of [['operationName','Nome do jogo'],['team1Name','Nome do time 1'],['team2Name','Nome do time 2'],['gameSeconds','Tempo restante (segundos)']]){
         labels['game_'+field]=label;addField('game_'+field,record.state?.[field]??(field==='gameSeconds'?0:''));
       }
     }
   }
   $('saveRecord').hidden=!editing;$('recordPanel').hidden=false;
   $('deleteWarning').textContent=resource==='users'?'A conta, seus jogos, inscrições e pagamentos serão removidos. O histórico administrativo será preservado.':'Este registro será removido definitivamente. Ao apagar um jogo, suas inscrições, participantes, dispositivos e eventos também serão apagados.';
   $('deleteLabel').textContent=resource==='users'?'Digite o e-mail da conta: '+record.email:'Digite APAGAR para confirmar';
   $('recordPanel').scrollIntoView({behavior:'smooth',block:'start'});
 }
 function recordKey(){return Object.fromEntries(editor.spec.keys.map(k=>[k,editor.record[k]]));}
 async function change(run){
   if(mutating)return;mutating=true;const buttons=$('recordPanel').querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
   try{await run();$('recordStatus').textContent='Alteração concluída.';$('recordPanel').hidden=true;await load();}
   catch(error){$('recordStatus').textContent=error.message;$('dataStatus').textContent=error.message;}
   finally{mutating=false;buttons.forEach(b=>b.disabled=false);}
 }
 async function finishGame(record){
   if(mutating||!confirm('Encerrar e arquivar o jogo '+(record.state?.operationName||record.join_code)+' agora? Todos os aparelhos sairão da sala. O histórico será preservado.'))return;
   editor={resource:'game_sessions',record,spec:{keys:['id']}};
   await change(()=>rpc('admin_archive_game',{target_game:record.id}));
 }
 $('recordForm').onsubmit=e=>{
   e.preventDefault();if(!editor||mutating)return;
   try{
     const patch={},gameFields={};
     for(const input of $('recordFields').querySelectorAll('[data-field]')){
       if(input.dataset.initialValue===JSON.stringify(input.dataset.kind==='boolean'?input.checked:input.value))continue;
       const field=input.dataset.field;
       let value=input.dataset.kind==='boolean'?input.checked:input.dataset.kind==='json'?JSON.parse(input.value):input.dataset.kind==='number'?(input.value===''?null:Number(input.value)):input.dataset.kind==='datetime-local'?(input.value?new Date(input.value).toISOString():null):input.value;
       if(['team','requested_team','planned_team','paid_until','bomb_id','registration_force1_name','registration_force2_name'].includes(field)&&value==='')value=null;
       if(field.startsWith('game_')){const k=field.slice(5);if(JSON.stringify(value)!==JSON.stringify(editor.record.state?.[k]??(k==='gameSeconds'?0:'')))gameFields[k]=value;}
       else if(JSON.stringify(value)!==JSON.stringify(editor.record[field]??null))patch[field]=value;
     }
     if(Object.keys(gameFields).length)patch.state={...(patch.state||editor.record.state),...gameFields};
     if(!Object.keys(patch).length){$('recordStatus').textContent='Nenhuma alteração realizada.';return;}
     change(()=>editor.resource==='users'?rpc('admin_user_action',{target_user:editor.record.id,action_name:'rename',display_name:patch.name}):rpc('admin_data_write',{resource:editor.resource,record_key:recordKey(),patch,expected_record:editor.record}));
   }catch(error){$('recordStatus').textContent='Confira os dados informados: '+error.message;}
 };
 $('confirmDelete').onclick=()=>{
   if(!editor||mutating)return;
   const confirmation=$('deleteConfirmation').value;
   if(confirmation!==(editor.resource==='users'?editor.record.email:'APAGAR')){$('recordStatus').textContent='A confirmação digitada não confere.';return;}
   change(()=>editor.resource==='users'?rpc('admin_user_action',{target_user:editor.record.id,action_name:'delete',confirmation}):rpc('admin_data_write',{resource:editor.resource,record_key:recordKey(),remove_record:true,expected_record:editor.record,confirmation}));
 };
 $('closeRecord').onclick=()=>{if(!mutating){$('recordPanel').hidden=true;editor=null;}};
 $('exportRecord').onclick=()=>{if(!editor)return;const url=URL.createObjectURL(new Blob([JSON.stringify(editor.record,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=editor.resource+'-registro.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 $('dataSearchForm').onsubmit=e=>{e.preventDefault();dataPage=0;loadData();};$('resource').onchange=()=>{dataPage=0;$('recordPanel').hidden=true;editor=null;loadData();};$('dataPrev').onclick=()=>{if(dataPage){dataPage--;loadData();}};$('dataNext').onclick=()=>{dataPage++;loadData();};
 client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){$('panel').hidden=true;$('recordPanel').hidden=true;editor=null;dataRequest++;$('status').textContent='Entre com sua conta administradora para continuar.';return;}setTimeout(()=>{if(!busy)load();},0);});load();
})();
