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
       const options=document.createElement('details'),summary=document.createElement('summary'),content=document.createElement('div');options.className='appOptions';summary.textContent='Ajustar opções de localização';
       for(const child of [...section.children])if(child!==head)content.append(child);
       options.append(summary,content);section.append(options);
     }
   }
   const player=document.querySelector('.playerPage .tabs');
   if(player){const hint=document.createElement('p');hint.className='appHint';hint.textContent='Comece em Objetivos. Use Ações para interagir com a bomba e Equipe para acompanhar seu time.';player.after(hint);}
   for(const input of document.querySelectorAll('#joinRoomCode,#organizerRoomCode')){input.autocapitalize='characters';input.spellcheck=false;input.addEventListener('input',()=>{input.value=input.value.toUpperCase().replace(/[^A-Z0-9]/g,'');});}
 });
})();
