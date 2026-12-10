/* Loads current production screens into an isolated, offline test session. */
(() => {
  const $=id=>document.getElementById(id);
  const files={controller:'controle.html',artifact:'bomba.html',player:'jogador.html'};
  const frames=Object.fromEntries(Object.keys(files).map(role=>[role,$(role+'Frame')]));
  let sources={},ready=false,generation=0,selectedMode=null;
  const players=()=>[{id:'P-test-alpha',name:'Jogador Alpha',organization:'Demonstração',team:'ct',status:'approved'},{id:'P-test-bravo',name:'Jogador Bravo',organization:'Demonstração',team:'terrorist',status:'approved'}];
  function credentials(s){return s.mode==='Roubo de dados'?'Acesso: '+s.armCode+' · Descriptografia: '+s.dataDecryptCode+' · Email: '+s.dataRecipient+' · Pasta alvo: '+(s.dataFolderOptions||[])[s.dataCorrectFolder??1]:s.mode==='Dominação de terminal'?'Senha de captura: '+s.terminalCaptureCode+' · Revalidação: use a senha obtida na aba Decodificar do Jogador.':'Arme: '+s.armCode+' · Desarme: '+s.defuseCode;}
  function render(s){
    // A reset in the real Control screen also re-enrolls the two test identities.
    if(!['P-test-alpha','P-test-bravo'].every(id=>(s.players||[]).some(p=>p.id===id))){AirsoftBus.update(next=>{next.players=[...(next.players||[]).filter(p=>!p.id.startsWith('P-test-')),...players()];next.teamTrackingEnabled=false;});return;}
    if(selectedMode===null)$('testMode').value=s.mode;$('testPhase').textContent=s.phase||'Aguardando início';$('testState').textContent=s.bombState||'Preparação';
    $('testTime').textContent=String(Math.floor(Math.max(0,s.gameSeconds)/60)).padStart(2,'0')+':'+String(Math.max(0,s.gameSeconds)%60).padStart(2,'0');
    $('testCredentials').textContent=credentials(s);$('testQr').checked=s.qrRequired!==false;
    $('testStatus').textContent=!ready?'Carregando telas…':s.finished?'Operação encerrada':s.running?'Três telas sincronizadas • Em jogo':'Três telas sincronizadas • Pronto';
    $('testStart').disabled=!ready||s.running||s.finished;
    $('testGive').disabled=!ready||!s.running||s.finished;
    $('testTeam').disabled=Boolean(s.operation||s.pending);
  }
  function team(){const selected=$('testTeam').value,id=selected==='ct'?'P-test-alpha':'P-test-bravo';localStorage.setItem('airsoft-player-id-v1',id);localStorage.setItem('airsoft-player-role-v1',selected);localStorage.setItem('airsoft-player-registration-state-v1','approved');$('playerPanelTeam').textContent=selected==='ct'?'Alpha / Time 1':'Bravo / Time 2';if(ready)frames.player.contentWindow.dispatchEvent(new Event('airsoft-state'));}
  function frameDocument(source){
    const doc=new DOMParser().parseFromString(source,'text/html');
    // Keep the original UI and game logic; replace account/network services in the test only.
    for(const script of doc.querySelectorAll('script[src]')){const filename=new URL(script.getAttribute('src'),location.href).pathname.split('/').pop();if(['airsoft-cloud.js','subscription.js','supabase.js','supabase-config.js','maps-config.js'].includes(filename))script.remove();}
    const base=doc.createElement('base');base.href=new URL('./',location.href).href;
    const runtime=doc.createElement('script');runtime.src='local-test-runtime.js';
    const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';policy.content="default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' data:; media-src 'self'; object-src 'none'";
    doc.head.prepend(base,policy,runtime);
    // Ensure network-free GPS behavior even if the controller changes tracking options.
    const noGps=doc.createElement('script');noGps.textContent="Object.defineProperty(navigator,'geolocation',{value:undefined,configurable:true});";runtime.after(noGps);
    return '<!doctype html>\n'+doc.documentElement.outerHTML;
  }
  async function loadFrames(){
    const ownGeneration=++generation;ready=false;render(AirsoftBus.read());
    await Promise.all(Object.entries(files).map(([role])=>new Promise(resolve=>{
      const frame=frames[role];frame.onload=()=>{
        if(ownGeneration!==generation){resolve();return;}
        if(role==='controller')frame.contentDocument.querySelector('[data-control-tab="config"]')?.click();
        if(role==='player')frame.contentDocument.querySelector('[data-tab="terminal"]')?.click();
        resolve();
      };frame.srcdoc=frameDocument(sources[role]);
    })));
    if(ownGeneration!==generation)return;ready=true;team();render(AirsoftBus.read());
  }
  async function prepare(){
    const mode=selectedMode||$('testMode').value,qr=$('testQr').checked,quick=$('testQuick').checked;
    ready=false;$('testStart').disabled=true;
    // Stop old controllers before seeding the fresh local state.
    Object.values(frames).forEach(frame=>{frame.onload=null;frame.srcdoc='';});
    selectedMode=mode;AirsoftBus.reset();AirsoftBus.update(s=>{
      Object.assign(s,{operationName:'Laboratório — Teste integrado',mode,players:players(),resetId:Date.now(),team1Name:'Equipe Alpha',team2Name:'Equipe Bravo',teamTrackingEnabled:false,locatorEnabled:false,qrRequired:qr,armFactors:1,defuseFactors:1,armCode:'4072',defuseCode:'7294',terminalCaptureCode:'2468',dataDecryptCode:'5831',gameSeconds:1080,phase:'Aguardando início',bombState:'Preparação'});
      if(quick)Object.assign(s,{actionSeconds:2,dataAccessSeconds:2,dataDownloadSeconds:2,dataDecryptSeconds:2,dataSendSeconds:2,terminalCaptureSeconds:2,terminalValidationIntervalSeconds:30,terminalValidationWindowSeconds:20,terminalWinSeconds:120});
    });selectedMode=null;team();await loadFrames();
  }
  $('testPrepare').onclick=()=>prepare().catch(fail);$('testReset').onclick=()=>prepare().catch(fail);
  $('testStart').onclick=()=>{const doc=frames.controller.contentDocument;doc.querySelector('[data-control-tab="operation"]')?.click();doc.getElementById('start')?.click();};
  $('testMode').onchange=()=>{selectedMode=$('testMode').value;};
  $('testTeam').onchange=team;
  $('testGive').onclick=()=>{const doc=frames.controller.contentDocument;doc.getElementById($('testTeam').value==='ct'?'giveCt':'giveT')?.click();};
  $('testQr').onchange=()=>AirsoftBus.update(s=>{s.qrRequired=$('testQr').checked;});
  $('testAudio').onchange=()=>{const enabled=$('testAudio').checked;localStorage.setItem('airsoft-audio-enabled',enabled?'1':'0');Object.values(frames).forEach(frame=>frame.contentWindow.AirsoftAudio?.setEnabled(enabled));};
  document.querySelectorAll('[data-focus]').forEach(button=>button.onclick=()=>{$('testWorkspace').classList.add('focused');document.querySelectorAll('[data-panel]').forEach(panel=>panel.classList.toggle('active',panel.dataset.panel===button.dataset.focus));$('testAll').hidden=false;$('testWorkspace').scrollIntoView({behavior:'smooth',block:'start'});});
  $('testAll').onclick=()=>{$('testWorkspace').classList.remove('focused');$('testAll').hidden=true;};
  window.addEventListener('message',event=>{if(!Object.values(frames).some(frame=>frame.contentWindow===event.source)||event.data?.type!=='local-test-registration')return;team();AirsoftBus.write(AirsoftBus.read());});
  function fail(error){ready=false;$('testStatus').textContent='Não foi possível abrir o teste';$('testError').hidden=false;$('testError').textContent='Abra esta página pelo servidor local HTTP. '+error.message;$('testStart').disabled=true;}
  AirsoftBus.subscribe(render);
  Promise.all(Object.entries(files).map(async([role,file])=>{const response=await fetch(file);if(!response.ok)throw new Error('Tela indisponível: '+file);sources[role]=await response.text();})).then(prepare).catch(fail);
})();
