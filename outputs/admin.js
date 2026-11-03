(() => {
 const cfg=window.AIRSOFT_SUPABASE_CONFIG;
 const client=window.supabase.createClient(cfg.url,cfg.publishableKey||cfg.anonKey);
 const $=id=>document.getElementById(id);
 let page=0,selected=null,busy=false,dataPage=0,dataRequest=0,editor=null,mutating=false;
 const areas={games:{title:'Jogos e inscrições',help:'Encontre um jogo para ver os detalhes, editar ou encerrar a partida.',resources:['game_sessions','game_registrations','game_bomb_devices']},people:{title:'Pessoas e contas',help:'Consulte os cadastros, corrija os dados e gerencie os participantes.',resources:['users','game_members','game_organizers','platform_admins']},billing:{title:'Pagamentos e acesso',help:'Ajuste a validade do acesso ou registre um pagamento recebido na opção abaixo da lista.',resources:['app_subscriptions','app_trials','app_payments']},history:{title:'Histórico da plataforma',help:'Consulte as alterações administrativas e os acontecimentos dos jogos.',resources:['admin_audit','game_events']}};
 const friendly={setup:'Preparação',running:'Em andamento',finished:'Finalizado',archived:'Arquivado',pending:'Aguardando aprovação',approved:'Aprovado',rejected:'Recusado',offline:'Desconectado',removed:'Removido',ct:'Força 1',terrorist:'Força 2',controller:'Organizador',artifact:'Bomba',player:'Jogador',tablet:'Tablet',phone:'Celular',notebook:'Notebook'};
 const userNames=new Map();
 const actionNames={data_viewed:'Dados consultados',record_updated:'Dados alterados',record_deleted:'Item apagado',user_rename:'Nome alterado',user_delete:'Conta apagada',game_archived:'Jogo encerrado e arquivado',payment_recorded:'Pagamento registrado'};
 function recordName(r){return r.state?.operationName||r.name||r.display_name||r.email||userNames.get(r.user_id)||actionNames[r.action]||r.event_type||r.action||r.join_code||'Item cadastrado';}
 function syncArea(area){const a=areas[area];$('dataTitle').textContent=a.title;$('areaHelp').textContent=a.help;for(const b of document.querySelectorAll('[data-admin-area]')){b.classList.toggle('active',b.dataset.adminArea===area);b.setAttribute('aria-pressed',String(b.dataset.adminArea===area));}for(const option of $('resource').options)option.hidden=!a.resources.includes(option.value);$('paymentDirectory').hidden=area!=='billing';}
 function closeEditor(){if(mutating)return;$('recordPanel').hidden=true;$('listView').hidden=false;editor=null;}
 function selectArea(area){if(mutating)return;closeEditor();syncArea(area);$('resource').value=areas[area].resources[0];$('dataSearch').value='';dataPage=0;loadData();}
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
 ['metrics','users'].forEach(id=>$(id).replaceChildren());
 for(const [label,value] of [['Pessoas cadastradas',data.total_users],['Mensalidades em dia',data.active_subscribers],['Recebimentos',money(data.recorded_revenue)]]){const metric=document.createElement('div');metric.className='opCard metric';metric.append(text('strong',value),text('span',label));$('metrics').append(metric);}
 for(const u of data.users){userNames.set(u.id,u.name||u.email);row($('users'),[u.name||'Sem nome',u.email,u.subscription_status+' · válido até '+date(u.paid_until),'Cadastro: '+date(u.created_at)],{label:'Registrar pagamento',run:()=>{selected=u.id;$('paymentUser').textContent=u.email;$('paymentPanel').hidden=false;$('paymentPanel').scrollIntoView({behavior:'smooth'});}});}
 if(!data.users.length)row($('users'),['Nenhum usuário nesta página.']);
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
       card.append(text('h3',recordName(record)));
       if(record.join_code)card.append(text('p','Código: '+record.join_code));
       if(record.email&&record.name)card.append(text('p',record.email));
       if(record.status)card.append(text('p','Situação: '+(friendly[record.status]||record.status)));
       if(record.session_id)card.append(text('p','Vinculado a um jogo · consulte os detalhes abaixo.'));
       if(record.paid_until)card.append(text('p','Válido até: '+date(record.paid_until)));
       if(record.expires_at)card.append(text('p','Teste grátis até: '+date(record.expires_at)));
       if(record.amount)card.append(text('p','Valor: '+money(record.amount)));
       if(record.created_at&&['game_events','admin_audit','app_payments'].includes(resource))card.append(text('p',new Date(record.created_at).toLocaleString('pt-BR')));
       const actions=document.createElement('div');actions.className='adminActions';
       button(actions,'Ver detalhes',()=>openRecord(resource,record,data.spec,false));
       if(resource==='users'||data.spec.fields.length)button(actions,'Editar',()=>openRecord(resource,record,data.spec,true));
       if(resource==='game_sessions'&&!['finished','archived'].includes(record.status))button(actions,'Encerrar jogo',()=>finishGame(record),true);
       if(((!data.spec.read_only&&!['app_trials','app_subscriptions'].includes(resource))||resource==='users')&&!(resource==='game_sessions'&&record.status==='running')){
         const more=document.createElement('details');more.append(text('summary','Mais ações'));
         button(more,'Apagar',()=>{openRecord(resource,record,data.spec,false);$('deletePanel').hidden=false;$('deleteConfirmation').focus();},true);card.append(more);
       }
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
   if(choices){input=document.createElement('select');for(const v of choices){const option=text('option',friendly[v]||v||'Sem definição');option.value=v;input.append(option);}input.value=value||'';}
   else if(typeof value==='object'&&value!==null){input=document.createElement('textarea');input.value=JSON.stringify(value,null,2);input.dataset.kind='json';}
   else {input=document.createElement('input');if(typeof value==='boolean'){input.type='checkbox';input.checked=value;input.dataset.kind='boolean';}else{input.type=typeof value==='number'||field==='registration_capacity'?'number':field==='paid_until'?'date':field==='expires_at'?'datetime-local':'text';input.value=field==='expires_at'&&value?new Date(new Date(value).getTime()-new Date(value).getTimezoneOffset()*60000).toISOString().slice(0,16):value??'';input.dataset.kind=input.type;}}
   input.className='portalInput';input.dataset.field=field;input.dataset.initialValue=JSON.stringify(input.dataset.kind==='boolean'?input.checked:input.value);label.append(input);
   if(field==='registration_capacity')label.append(text('small','Deixe em branco para não limitar as vagas.'));
   if(input.dataset.kind==='json'){
     let advanced=$('advancedFields');if(!advanced){advanced=document.createElement('details');advanced.id='advancedFields';advanced.append(text('summary','Configurações avançadas'));advanced.append(document.createElement('div'));$('recordFields').append(advanced);}advanced.lastChild.append(label);
   }else $('recordFields').append(label);
 }
 function openRecord(resource,record,spec,editing){
   editor={resource,record,spec};$('recordFields').replaceChildren();$('recordStatus').textContent='';$('deletePanel').hidden=true;$('deleteConfirmation').value='';
   $('recordTitle').textContent=(editing?'Editar: ':'Detalhes: ')+recordName(record);$('recordJson').textContent=JSON.stringify(record,null,2);$('recordSummary').replaceChildren();
   if(!editing){for(const [key,label] of [['name','Nome'],['display_name','Nome'],['email','E-mail'],['phone','Telefone'],['emergency_name','Contato de emergência'],['emergency_phone','Telefone de emergência'],['status','Situação'],['join_code','Código do jogo'],['paid_until','Acesso válido até'],['plan','Plano'],['note','Observação'],['action','Acontecimento'],['created_at','Data'],['expires_at','Teste grátis até']]){if(record[key]===undefined||record[key]===null||record[key]==='')continue;const item=document.createElement('div');item.append(text('dt',label),text('dd',key==='paid_until'||key==='expires_at'?date(record[key]):key==='created_at'?new Date(record[key]).toLocaleString('pt-BR'):actionNames[record[key]]||friendly[record[key]]||String(record[key])));$('recordSummary').append(item);}}
   $('recordSummary').hidden=editing;
   $('recordHint').textContent=resource==='app_payments'?'Corrigir um recebimento não altera automaticamente a validade da mensalidade. Ajuste a validade em Mensalidades e validade.':'As alterações serão aplicadas ao registro selecionado. Se ele mudar em outro aparelho, atualize antes de salvar.';
   if(editing){
     if(resource==='game_sessions'){
       for(const [field,label] of [['operationName','Nome do jogo'],['team1Name','Nome do time 1'],['team2Name','Nome do time 2'],['gameSeconds','Tempo restante (segundos)']]){
         labels['game_'+field]=label;addField('game_'+field,record.state?.[field]??(field==='gameSeconds'?0:''));
       }
     }
     const fields=resource==='users'?['name']:spec.fields;
     for(const field of fields)addField(field,record[field]);
   }
   $('saveRecord').hidden=!editing;$('recordPanel').hidden=false;$('listView').hidden=true;
   $('deleteWarning').textContent='Você está apagando: '+recordName(record)+'. '+(resource==='users'?'A conta, seus jogos, inscrições e pagamentos serão removidos. O histórico administrativo será preservado.':resource==='game_sessions'?'O jogo, suas inscrições, participantes, dispositivos e eventos serão removidos definitivamente.':'Este item será removido definitivamente.');
   $('deleteLabel').textContent=resource==='users'?'Digite o e-mail da conta: '+record.email:'Digite APAGAR para confirmar';
   $('recordPanel').scrollIntoView({behavior:'smooth',block:'start'});
 }
 function recordKey(){return Object.fromEntries(editor.spec.keys.map(k=>[k,editor.record[k]]));}
 async function change(run){
   if(mutating)return;mutating=true;const buttons=$('recordPanel').querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
   try{await run();$('actionFeedback').textContent='Pronto! A alteração foi salva.';$('actionFeedback').hidden=false;$('recordPanel').hidden=true;$('listView').hidden=false;await load();}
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
 $('closeRecord').onclick=closeEditor;$('backToList').onclick=closeEditor;
 $('exportRecord').onclick=()=>{if(!editor)return;const url=URL.createObjectURL(new Blob([JSON.stringify(editor.record,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=editor.resource+'-registro.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 $('dataSearchForm').onsubmit=e=>{e.preventDefault();dataPage=0;loadData();};$('resource').onchange=()=>{if(mutating)return;dataPage=0;closeEditor();syncArea(Object.keys(areas).find(key=>areas[key].resources.includes($('resource').value)));loadData();};$('dataPrev').onclick=()=>{if(dataPage){dataPage--;loadData();}};$('dataNext').onclick=()=>{dataPage++;loadData();};
 document.querySelectorAll('[data-admin-area]').forEach(b=>b.onclick=()=>selectArea(b.dataset.adminArea));$('metrics').before(document.querySelector('.adminNavigation'));$('workArea').append($('recordPanel'));syncArea('games');
 client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){$('panel').hidden=true;$('recordPanel').hidden=true;editor=null;dataRequest++;$('status').textContent='Entre com sua conta administradora para continuar.';return;}setTimeout(()=>{if(!busy)load();},0);});load();
})();
