/* Local desktop navigation. Game transitions remain in bomba.html. */
window.ArtifactOS = (() => {
  const $ = id => document.getElementById(id);
  let initialized = false, state, selected = null, lastStage = '', lastReset = null, view = null, location = 'data', minimized = false;
  let qrAnchor, titleAnchor;
  const views = ['laptopLogin','laptopFolders','osTransfer','osDecrypt','laptopFile','osComposeView','laptopMail'];
  const titles = {laptopLogin:'Entrar',laptopFolders:'Explorador de arquivos',osTransfer:'Transferência de arquivos',osDecrypt:'Segurança de arquivo',laptopFile:'Visualizador de texto',osComposeView:'Correio — Nova mensagem',laptopMail:'Correio — Enviados'};
  function show(id) {
    view = id; minimized = false;
    views.forEach(v => $(v).classList.toggle('active',v===id));
    $('laptopName').textContent = titles[id];
    $('laptopScreen').classList.toggle('osLogin',id==='laptopLogin');
    $('laptopScreen').classList.remove('osMinimized');
    $('osStartMenu').hidden = true;
    $('osConnectionPanel').hidden = true;
  }
  function openFiles(nextLocation='data') {
    if (!state || state.dataStage === 'locked') return;
    location=nextLocation; show('laptopFolders'); renderFiles();
  }
  function renderFiles() {
    const picking=state.dataStage==='folderPick', root=location==='data';
    $('folderGrid').hidden=!(root&&picking);
    const downloaded=['downloaded','decryptQr','decrypted','sent'].includes(state.dataStage);
    $('osFileItem').hidden=picking||(!root&&location!=='downloads')||(location==='downloads'&&!downloaded);
    $('osEmpty').hidden=location==='data'||(location==='downloads'&&downloaded);
    const folder=(state.dataFolderOptions||[])[state.dataCorrectFolder??1]||state.dataFolderName||'OP_BLACKBOX';
    $('osPath').textContent=location==='downloads'?'Este computador › Downloads':location==='desktop'?'Este computador › Área de trabalho':location==='documents'?'Este computador › Documentos':picking?'Este computador › Dados (D:)':'Dados (D:) › '+folder;
    $('osSelection').textContent=picking&&root?(selected===null?'4 itens':'1 item selecionado'):$('osEmpty').hidden?'1 item':'0 itens';
    $('osOpenSelected').disabled=!picking||selected===null||!state.running||state.finished;
    $('osFileSize').textContent=state.dataPayloadSize||'48 MB';
    document.querySelectorAll('[data-os-location]').forEach(b=>b.classList.toggle('selected',b.dataset.osLocation===location));
    const search=$('osSearch').value.toLocaleLowerCase('pt-BR');
    document.querySelectorAll('[data-folder-index]').forEach(b=>{b.hidden=!b.textContent.toLocaleLowerCase('pt-BR').includes(search);b.classList.toggle('selected',Number(b.dataset.folderIndex)===selected);});
  }
  function init() {
    if(initialized)return;initialized=true;
    qrAnchor=document.createComment('artifact QR');titleAnchor=document.createComment('artifact QR title');
    $('stageQr').before(qrAnchor);$('qrTitle').before(titleAnchor);
    const folderIcon = '<svg viewBox="0 0 48 40" width="42" height="36" aria-hidden="true"><path fill="#eeb43b" d="M2 6h18l5 6h21v25H2z"/><path fill="#ffdb71" d="M2 14h44l-3 23H5z"/></svg>';
    const mailIcon = '<svg viewBox="0 0 48 40" width="42" height="36" aria-hidden="true"><rect x="2" y="5" width="44" height="31" rx="3" fill="#1593df"/><path d="M4 8l20 15L44 8M4 34l14-13m26 13L30 21" fill="none" stroke="#fff" stroke-width="2"/></svg>';
    $('osFilesShortcut').querySelector('span').innerHTML = folderIcon;
    $('osMailShortcut').querySelector('span').innerHTML = mailIcon;
    $('folderGrid').addEventListener('click' ,e=>{const card=e.target.closest('[data-folder-index]');if(!card)return;selected=Number(card.dataset.folderIndex);renderFiles();});
    $('folderGrid').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-folder-index]')){e.preventDefault();e.target.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));}});
    $('osOpenSelected').onclick=()=>{const card=document.querySelector(`[data-folder-index="${selected}"]`);if(card)card.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));};
    $('osSearch').oninput=renderFiles;
    document.querySelectorAll('[data-os-location]').forEach(b=>b.onclick=()=>openFiles(b.dataset.osLocation));
    $('osBack').onclick=()=>openFiles('data');
    ['osFilesShortcut','osTaskFiles','osStartFiles'].forEach(id=>$(id).onclick=()=>openFiles('data'));
    ['osMailShortcut','osTaskMail','osStartMail','osCompose'].forEach(id=>$(id).onclick=()=>{if(state.dataStage==='locked')return;show(state.dataStage==='sent'?'laptopMail':'osComposeView');updateCredential();});
    $('osOpenFile').onclick=()=>{show(state.dataStage==='accessed'?'osTransfer':['decrypted','sent'].includes(state.dataStage)?'laptopFile':'osDecrypt');updateCredential();};
    ['osMinimize','osCloseWindow'].forEach(id=>$(id).onclick=()=>{if(state.dataStage==='locked')return;minimized=true;$('laptopScreen').classList.add('osMinimized');});
    $('osMaximize').onclick=()=>$('laptopScreen').classList.toggle('osMaximized');
    $('osStart').onclick=()=>{if(state.dataStage==='locked')return;$('osStartMenu').hidden=!$('osStartMenu').hidden;};
    $('osConnect').onclick=()=>{$('osConnectionPanel').hidden=!$('osConnectionPanel').hidden;};
    $('osHideConnection').onclick=()=>$('osConnectionPanel').hidden=true;
    $('osCredentialPanel').addEventListener('submit',()=>{$('osCredentialHint').textContent='Validando credencial…';});
  }
  let keyboardEnabled=false;
  function updateCredential() {
    const pending=state.pending?.type, mail=pending==='dataEmail'||view==='osComposeView';
    const slot=mail?'osMailSlot':view==='laptopLogin'?'osLoginSlot':'osDecryptSlot';
    const panel = $('osCredentialPanel');
    if (panel.parentElement !== $(slot)) $(slot).append(panel);
    $('osCredentialPanel').hidden=!['laptopLogin','osDecrypt','osComposeView'].includes(view);
    $('osCredentialLabel').textContent=mail?'Para':pending==='dataAdmin'?'Senha administrativa':view==='osDecrypt'?'Chave de descriptografia':'Senha';
    const inputType = mail ? 'email' : 'password';
    if ($('osCredential').type !== inputType) $('osCredential').type = inputType;
    $('osCredential').placeholder=mail?'Endereço de email':view==='osDecrypt'?'Digite a chave de descriptografia':'Digite sua senha';
    $('osCredential').disabled=!keyboardEnabled;
    $('osSubmit').disabled=!keyboardEnabled;
    $('osSubmit').textContent=mail?'Enviar':view==='osDecrypt'?'Desbloquear':'→';
    $('osCredentialHint').textContent=keyboardEnabled?'':state.running?'Autorize esta ação pelo celular conectado.':'Aguardando início da operação.';
  }
  let lastQrKey='';
  function render(s,enabled,entry) {
    init();state=s;keyboardEnabled=enabled;
    if(s.mode!=='Roubo de dados') {qrAnchor.after($('stageQr'));titleAnchor.after($('qrTitle'));return;}
    $('osQrSlot').append($('qrTitle'),$('stageQr'));
    const stage=s.dataStage||'locked', stageKey=stage+':'+(s.pending?.type||'');
    if(stageKey!==lastStage||lastReset!==s.resetId){
      lastStage=stageKey;lastReset=s.resetId;selected=null;location='data';$('osSearch').value='';
      show(s.pending?.type==='dataEmail'?'osComposeView':s.pending?.type==='dataAdmin'?'osDecrypt':stage==='locked'?'laptopLogin':stage==='folderPick'?'laptopFolders':stage==='accessed'?'osTransfer':['downloaded','decryptQr'].includes(stage)?'osDecrypt':stage==='decrypted'?'laptopFile':'laptopMail');
      $('osCredential').value=entry||'';
    } else { // Legacy renderer refreshes gameplay data; preserve the local desktop window.
      views.forEach(v=>$(v).classList.toggle('active',v===view));
      $('laptopScreen').classList.toggle('osMinimized',minimized);
    }
    // Etapas que pedem o celular: abre o painel com o QR da etapa (uma vez por etapa) sem precisar achar o botão Conexão.
    const qrKey=[s.resetId,s.qrStageNonce,stage,s.running].join(':');
    if(qrKey!==lastQrKey){lastQrKey=qrKey;if(s.running&&!s.finished&&s.qrRequired!==false&&(stage==='decryptQr'||(stage==='locked'&&!s.pending)))$('osConnectionPanel').hidden=false;}
    $('laptopName').textContent=titles[view];
    $('osDeviceName').textContent=s.dataNotebookName||'NBK-17 Operações';
    $('laptopSignal').textContent=s.finished?'Sessão encerrada':s.running?'Conectado':'Aguardando';
    $('osClock').title='Tempo de sessão: '+Math.floor(s.gameSeconds/60)+':'+String(s.gameSeconds%60).padStart(2,'0');
    document.querySelector('#osComposeView .osAttachment').hidden=!['decrypted','sent'].includes(stage);
    $('osClock').textContent=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    const filename=s.dataFileName||'rotas-extracao.enc', size=s.dataPayloadSize||'48 MB';
    ['osTransferName','osDecryptName','osAttachmentName','osSentFile'].forEach(id=>$(id).textContent=filename);
    ['osTransferSize','osAttachmentSize'].forEach(id=>$(id).textContent=size);
    $('osTransferHint').textContent=s.pending?.type==='dataDownloadConfirm'?'Confirme a cópia na caixa de diálogo.':'Solicite a transferência pelo celular conectado.';
    $('osDecryptStatus').textContent=stage==='decryptQr'?'Chave aceita • Validação pendente':'Criptografia ativa';
    $('osDecryptHint').textContent=stage==='decryptQr'?'Valide a descriptografia pelo celular conectado para abrir o arquivo.':'O conteúdo está protegido. É necessária uma chave para desbloquear.';
    $('osMailHint').textContent=s.pending?.type==='dataEmail'?'Informe o destinatário e clique em Enviar.':'Solicite o envio pelo celular conectado para habilitar a mensagem.';
    $('osDocumentText').textContent='PACOTE OPERACIONAL\n\nArquivo: '+filename+'\nVolume: '+size+'\nIntegridade: verificada\n\n[Conteúdo reservado da operação]\n\nO pacote foi descriptografado e está disponível para transferência.';
    $('payloadInfo').textContent='Arquivo local • '+size+' • Somente leitura';
    $('osConnectionHint').textContent=s.qrRequired===false?'A leitura de QR foi dispensada pelo Controlador.':'Leia este código no celular para autorizar a etapa atual.';
    renderFiles();updateCredential();
  }
  return {render};
})();
