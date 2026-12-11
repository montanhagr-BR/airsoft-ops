(() => {
 function task(name){
   for(const button of document.querySelectorAll('[data-portal-task]')){
     const active=button.dataset.portalTask===name;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
   }
   const play=document.getElementById('playArea'),organize=document.getElementById('organizeArea');
   if(play)play.hidden=name!=='play';if(organize)organize.hidden=name!=='organize';
 }
 document.addEventListener('DOMContentLoaded',()=>{
   const dashboard=document.getElementById('dashboardSection');
   if(dashboard){
     document.querySelectorAll('[data-portal-task]').forEach(button=>button.addEventListener('click',()=>task(button.dataset.portalTask)));
     const preferences=document.getElementById('devicePreferences'),admin=document.getElementById('adminAccess');
     if(preferences)dashboard.append(preferences);if(admin)dashboard.append(admin);
     const games=document.getElementById('controllerCard'),organization=document.getElementById('organizeArea');
     if(games&&organization)organization.prepend(games);
   }
   const control=document.querySelector('.controlTabs');
   if(control){
     document.body.classList.add('controlPage');
     const quick=document.querySelector('.quickActions');
     if(quick){const details=document.createElement('details'),summary=document.createElement('summary'),actions=document.createElement('div');summary.textContent='Comandos especiais e reinício';actions.className='appAdvancedActions';
       for(const button of [...quick.querySelectorAll('button')])if(!['start','end'].includes(button.id))actions.append(button);
       details.append(summary,actions);quick.append(details);
     }
     for(const id of ['bombCommonConfig','locatorConfig']){
       const section=document.getElementById(id);if(!section)continue;
       const head=section.querySelector(':scope > .sectionHead');if(!head)continue;
       const options=document.createElement('details'),summary=document.createElement('summary'),content=document.createElement('div');options.className='appOptions';summary.textContent=id==='bombCommonConfig'?'Ajustar regras comuns':'Ajustar opções de localização';
       for(const child of [...section.children])if(child!==head)content.append(child);
       options.append(summary,content);section.append(options);
     }
     // Status sem repetição: "Estado" diz o mesmo que "Fase atual"; "Vencedor" só aparece quando há vencedor.
     document.getElementById('state')?.closest('.stat')?.setAttribute('hidden','');
     const winner=document.getElementById('winner'),winnerCard=winner?.closest('.stat');
     if(winner&&winnerCard){const sync=()=>{winnerCard.hidden=!/[A-Za-z0-9À-ú]/.test(winner.textContent);};sync();new MutationObserver(sync).observe(winner,{childList:true,characterData:true,subtree:true});}
   }
   // Layout v2: abas com ícone e nome curto (o código das telas usa só data-*, nunca o texto).
   const icons={
     users:'<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 11a3 3 0 1 0 0-6M21 20c0-2-1.5-4-4-4.6"/>',
     sliders:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
     timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
     map:'<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
     target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
     terminal:'<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>',
     pin:'<path d="M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>'
   };
   function dressTab(button,icon,label){
     button.classList.add('v2Tab');
     button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[icon]+'</svg><span></span>';
     button.querySelector('span').textContent=label;
   }
   const controlTabs={teams:['users','Jogadores'],config:['sliders','Configurar'],operation:['timer','Partida'],map:['map','Mapa']};
   for(const button of document.querySelectorAll('[data-control-tab]')){const t=controlTabs[button.dataset.controlTab];if(t)dressTab(button,t[0],t[1]);}
   const playerTabs={objectives:['target','Missão'],terminal:['terminal','Ações'],locator:['pin','Localizar'],squad:['users','Equipe']};
   for(const button of document.querySelectorAll('.playerPage .tabs [data-tab]')){const t=playerTabs[button.dataset.tab];if(t)dressTab(button,t[0],t[1]);}
   // Modo de jogo em cartões: tocar no cartão escolhe o modo no <select id="mode"> original.
   const modeSelect=document.getElementById('mode');
   if(modeSelect&&document.body.classList.contains('controlPage')){
     const modeIcons={
       bomb:'<circle cx="11" cy="14" r="7"/><path d="M15 8l2-2M17 6l1-2M17 6h2M17 6l2 1"/>',
       laptop:'<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
       flag:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
       compass:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'
     };
     const modeInfo={'Bomba clássica':['bomb','Armar e desarmar bombas em sequência'],'Roubo de dados':['laptop','Invadir o notebook e baixar os arquivos'],'Dominação de terminal':['flag','Capturar e segurar o terminal'],'Localização de artefato':['compass','Achar o artefato pelo GPS']};
     const picker=document.createElement('div');picker.className='modePicker';picker.setAttribute('role','radiogroup');picker.setAttribute('aria-label','Modo de jogo');
     for(const option of modeSelect.options){
       const info=modeInfo[option.value]||['target',''];const card=document.createElement('button');card.type='button';card.className='modeCard';card.dataset.mode=option.value;card.setAttribute('role','radio');
       card.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(modeIcons[info[0]]||icons.target)+'</svg><b></b><small></small>';
       card.querySelector('b').textContent=option.textContent;card.querySelector('small').textContent=info[1];
       card.addEventListener('click',()=>{if(modeSelect.disabled||modeSelect.value===option.value)return;modeSelect.value=option.value;modeSelect.dispatchEvent(new Event('input',{bubbles:true}));modeSelect.dispatchEvent(new Event('change',{bubbles:true}));syncModes();});
       picker.append(card);
     }
     const syncModes=()=>{for(const card of picker.children){const on=card.dataset.mode===modeSelect.value;card.classList.toggle('active',on);card.setAttribute('aria-checked',String(on));card.disabled=modeSelect.disabled;}};
     const label=modeSelect.closest('label');(label||modeSelect).after(picker);if(label)label.classList.add('modeSelectLabel');
     syncModes();modeSelect.addEventListener('change',syncModes);
     const summary=document.getElementById('modeSummary');if(summary)new MutationObserver(syncModes).observe(summary,{childList:true,characterData:true,subtree:true});
     new MutationObserver(syncModes).observe(modeSelect,{attributes:true,attributeFilter:['disabled']});
   }
   for(const input of document.querySelectorAll('#joinRoomCode,#organizerRoomCode')){input.autocapitalize='characters';input.spellcheck=false;input.addEventListener('input',()=>{input.value=input.value.toUpperCase().replace(/[^A-Z0-9]/g,'');});}
 });
})();
