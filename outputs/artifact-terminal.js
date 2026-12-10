window.ArtifactTerminal = (() => {
  const $=id=>document.getElementById(id);
  const fmt=value=>value==null?'--:--':String(Math.floor(Math.max(0,Number(value)||0)/60)).padStart(2,'0')+':'+String(Math.floor(Math.max(0,Number(value)||0)%60)).padStart(2,'0');
  let initialized=false,lastCredential='',lastLog='';
  function init(){if(initialized)return;initialized=true;
    function tab(events){$('domMonitor').hidden=events;$('domEvents').hidden=!events;$('domMonitorTab').setAttribute('aria-pressed',String(!events));$('domEventsTab').setAttribute('aria-pressed',String(events));}
    $('domMonitorTab').onclick=()=>tab(false);$('domEventsTab').onclick=()=>tab(true);
  }
  function render(s,enabled,entry){
    init();if(s.mode!=='Dominação de terminal')return;
    $('domQrSlot').append($('qrTitle'),$('stageQr'));
    const owner=s.terminalOwner,validation=Boolean(s.terminalValidationRequired),pending=s.pending;
    const teamName=team=>team==='ct'?s.team1Name:team==='terrorist'?s.team2Name:'Nenhuma equipe';
    const capturing=s.operation?.kind==='terminalCapture',validating=s.operation?.kind==='terminalValidation';
    $('terminalScreen').dataset.owner=owner||'neutral';
    $('terminalScreen').dataset.state=s.finished?'finished':validation?'validation':owner?'owned':'neutral';
    $('domSession').textContent=s.finished?'OPERAÇÃO ENCERRADA':s.running?'SESSÃO ATIVA':'AGUARDANDO INÍCIO';
    $('domGameTime').textContent=fmt(s.gameSeconds);
    $('domValidationLabel').textContent=validation?'PRAZO PARA REVALIDAR':'PRÓXIMA REVALIDAÇÃO';
    $('domValidationTime').textContent=owner?fmt(s.bombSeconds):'--:--';
    $('domTargetTime').textContent=fmt(s.terminalWinSeconds);
    $('captureRing').textContent=s.finished?'ENCERRADO':!s.running?'PREPARAÇÃO':capturing?'CAPTURANDO':validating?'REVALIDANDO':validation?'REVALIDAÇÃO NECESSÁRIA':owner?'DOMÍNIO ATIVO':'DISPONÍVEL';
    $('domOwnerLabel').textContent=s.finished?'Resultado da operação':owner?'Equipe no controle':'Nenhuma equipe no controle';
    $('terminalOwner').textContent=s.finished?s.winner||'Operação encerrada':owner?teamName(owner):'Terminal neutro';
    $('terminalHint').textContent=s.finished?'Sessão encerrada pelo Controle. Consulte o resultado e o registro de eventos.':!s.running?'Aguardando o Controlador iniciar a operação.':capturing?teamName(s.operation.type)+' está estabelecendo o controle deste terminal.':validating?'Autenticação em andamento. Aguarde a conclusão da guarda.':validation?'Confirme a revalidação antes do prazo para manter o controle.':owner?'O tempo de domínio está sendo acumulado para esta equipe.':'Solicite a captura pelo celular e confirme a autorização neste terminal.';
    const total=validation?s.terminalValidationWindowSeconds:s.terminalValidationIntervalSeconds;
    const lease=owner&&total>0?Math.max(0,Math.min(100,Number(s.bombSeconds||0)/total*100)):0;
    $('domLeaseFill').style.width=lease+'%';
    $('domLeaseLabel').textContent=validation?'Revalidação obrigatória • '+fmt(s.bombSeconds)+' restantes':owner?'Sessão autenticada • próxima conferência em '+fmt(s.bombSeconds):'Canal disponível para captura';
    for(const [n,team,seconds] of [[1,'ct',s.terminalTeam1Seconds],[2,'terrorist',s.terminalTeam2Seconds]]){
      const pct=s.terminalWinSeconds>0?Math.min(100,Math.max(0,Number(seconds||0)/s.terminalWinSeconds*100)):0;
      $('domTeam'+n+'Fill').style.width=pct+'%';
      $('domTeam'+n+'Status').textContent=s.finished?'Encerrado':owner===team?'NO CONTROLE':'EM ESPERA';
      $('domTeam'+n+'Remaining').textContent=fmt(Math.max(0,Number(s.terminalWinSeconds||0)-Number(seconds||0)))+' para a meta • '+Math.floor(pct)+'%';
    }
    const credentials=enabled&&['terminalCaptureCode','terminalValidationCode'].includes(pending?.type);
    $('domCredential').disabled=!credentials;$('domCredentialSubmit').disabled=!credentials;
    $('domCredentialLabel').textContent=pending?.type==='terminalValidationCode'?'Senha de revalidação':'Senha de captura';
    $('domCredential').placeholder=credentials?'Digite a senha':'Aguardando solicitação';
    const credentialKey=String(s.resetId)+':'+(pending?.type||'')+':'+(pending?.team||'');
    if(lastCredential!==credentialKey){lastCredential=credentialKey;$('domCredential').value=entry||'';}
    $('domAccessState').textContent=credentials?'CREDENCIAL NECESSÁRIA':pending?'SOLICITAÇÃO RECEBIDA':s.finished?'ENCERRADO':'EM ESPERA';
    $('domAccessHint').textContent=s.finished?'A autenticação está desabilitada nesta sessão.':!s.running?'Aguarde o início da operação para interagir.':credentials?'Solicitação de '+teamName(pending.team)+'. Digite a senha para autorizar a ação.':pending?'Confirme ou recuse a solicitação na caixa de diálogo.':validation?'Leia o QR no celular da equipe no controle e solicite a revalidação.':'Leia o QR pelo celular para solicitar uma captura.';
    $('domCredentialHint').textContent=pending?.type==='terminalValidationCode'?'Use a senha decodificada no celular.':s.terminalCaptureNeedsCode?'Senha definida pelo Controlador.':'Captura sem senha • confirme a solicitação no terminal.';
    $('domProtocolText').textContent='Conferência a cada '+fmt(s.terminalValidationIntervalSeconds)+'. Janela de '+fmt(s.terminalValidationWindowSeconds)+' para revalidar. '+(s.terminalRandomRevalidateCode?'A revalidação exige uma chave decodificada.':'A revalidação usa dupla confirmação.');
    $('domFooterState').textContent=s.phase||'Aguardando início';
    $('domClock').textContent=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    const log=(s.log||[]).slice(0,30),signature=JSON.stringify(log);
    if(signature!==lastLog){lastLog=signature;$('domEventList').replaceChildren(...log.map(item=>{const li=document.createElement('li'),time=document.createElement('time'),text=document.createElement('span');time.textContent=item.time||'--:--';text.textContent=item.text||'';li.append(time,text);return li;}));}
    if(!log.length){$('domEventList').replaceChildren();const li=document.createElement('li');li.textContent='Nenhum evento registrado nesta sessão.';$('domEventList').append(li);}
  }
  return {render};
})();
