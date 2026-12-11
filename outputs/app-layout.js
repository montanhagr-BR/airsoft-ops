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
   for(const input of document.querySelectorAll('#joinRoomCode,#organizerRoomCode')){input.autocapitalize='characters';input.spellcheck=false;input.addEventListener('input',()=>{input.value=input.value.toUpperCase().replace(/[^A-Z0-9]/g,'');});}
 });
})();
