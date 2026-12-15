(() => {
 // OAuth callbacks for Android belong to the APK, not a browser session.
 if(new URLSearchParams(location.search).get('returnToApp')==='1'&&!window.AirsoftNativeVoice)return;
 const billing=window.AirsoftBilling||null;
 const MANAGE_URL='https://play.google.com/store/account/subscriptions?sku=montanha_monthly&package=br.com.airsoftops';
 let client,checking=false,overlay,statusLine,buyButton,restored=false,manualRestore=false,price='';

 async function accountHash(userId){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('montanha:'+userId));
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
 }
 function say(text){if(statusLine)statusLine.textContent=text;}

 // Each purchase found by the Play is checked by the server, which is the only one that grants access.
 async function verify(purchases,quiet){
  let ok=false;
  for(const p of purchases||[]){
   const {data,error}=await client.functions.invoke('verify-play-purchase',{body:{purchaseToken:p.token,productId:p.productId}});
   if(error){let msg=error.message;try{msg=(await error.context.json()).error||msg;}catch{}if(!quiet)say('Não foi possível confirmar a compra: '+msg);continue;}
   ok=ok||!!(data&&data.active);
  }
  return ok;
 }
 window.AirsoftBillingEvent=async raw=>{
  let event;try{event=JSON.parse(raw);}catch{return;}
  if(!client)return;
  if(event.type==='product'){price=event.price||'';if(buyButton){buyButton.disabled=false;buyButton.textContent='Assinar'+(price?' por '+price+'/mês':'');}return;}
  if(event.type==='canceled'){say('Compra cancelada.');return;}
  if(event.type==='error'){if(overlay)say(event.message);return;}
  if(event.type==='purchase'||event.type==='restore'){
   const manual=event.type==='restore'&&manualRestore;if(event.type==='restore')manualRestore=false;
   const quiet=event.type==='restore'&&!manual;
   if(!quiet&&event.purchases?.length)say('Confirmando a assinatura…');
   const ok=await verify(event.purchases,quiet);
   if(ok)say('Assinatura confirmada!');else if(manual&&!event.purchases?.length)say('Nenhuma assinatura encontrada nesta conta Google.');
   while(checking)await new Promise(r=>setTimeout(r,200));
   await check();
  }
 };

 function button(text,onClick,primary){
  const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=onClick;
  b.style.cssText='display:block;width:100%;margin:12px 0 0;padding:14px;border-radius:10px;font:inherit;font-weight:700;cursor:pointer;'+
   (primary?'background:#d76b2a;color:#100e0a;border:0':'background:transparent;color:#f5e9ce;border:1px solid #6b5a3e');
  return b;
 }

 function showPaywall(access,session){
  overlay=document.createElement('section');overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
  overlay.style.cssText='position:fixed;inset:0;z-index:99999;background:#100e0a;color:#f5e9ce;display:grid;place-items:center;padding:24px;overflow:auto';
  const box=document.createElement('div');box.style.cssText='max-width:440px;width:100%';
  const h=document.createElement('h1');h.textContent=access.play_until?'Sua assinatura terminou':'Seu teste gratuito terminou';box.append(h);
  const p=document.createElement('p');p.textContent='Para continuar organizando jogos, assine o Montanha Bomb System. A assinatura é mensal e pode ser cancelada quando quiser na Google Play.';box.append(p);
  if(billing){
   buyButton=button(price?'Assinar por '+price+'/mês':'Carregando preço…',async()=>{
    say('Abrindo a Google Play…');billing.buy(await accountHash(session.user.id));
   },true);
   buyButton.disabled=!price;box.append(buyButton);
   box.append(button('Já assinei: restaurar compra',()=>{manualRestore=true;say('Consultando a Google Play…');billing.restore();}));
   const manage=document.createElement('a');manage.href=MANAGE_URL;manage.textContent='Gerenciar assinaturas na Google Play';
   manage.style.cssText='display:block;margin-top:16px;color:#e0a46b';box.append(manage);
   billing.loadProduct();
  }else{
   const note=document.createElement('p');note.textContent='A assinatura é feita pelo app Montanha Bomb System, instalado pela Google Play. Depois de assinar lá, entre com esta mesma conta aqui.';box.append(note);
   box.append(button('Verificar de novo',()=>{checking=false;check();},true));
  }
  statusLine=document.createElement('p');statusLine.setAttribute('role','status');statusLine.style.cssText='min-height:1.4em;color:#e0a46b';box.append(statusLine);
  box.append(button('Sair da conta',async()=>{await client.auth.signOut();location.href='index.html';}));
  overlay.append(box);document.body.append(overlay);
 }

 async function check(){
  if(checking)return;checking=true;
  try{
   const cfg=window.AIRSOFT_SUPABASE_CONFIG;if(!cfg||!window.supabase)return;
   client ||= window.supabase.createClient(cfg.url,cfg.publishableKey||cfg.anonKey);
   const {data:{session}}=await client.auth.getSession();
   if(!session||session.user.is_anonymous){overlay?.remove();overlay=null;return;}
   // Once per page: send the Play subscriptions of this device to the server (renewals, unconfirmed purchases).
   if(billing&&!restored){restored=true;billing.restore();}
   const result=await client.rpc('my_app_access');if(result.error)throw result.error;
   const access=result.data;if(!access||typeof access.allowed!=='boolean')return;
   const adminLink=document.getElementById('adminAccess');if(adminLink)adminLink.hidden=!access.admin;
   if(access.allowed){overlay?.remove();overlay=null;statusLine=buyButton=null;return;}
   if(!overlay)showPaywall(access,session);
  }catch(error){console.error('Não foi possível verificar a assinatura:',error.message);}finally{checking=false;}
 }
 check();setInterval(check,60000);window.addEventListener('focus',check);
 setTimeout(()=>{if(client)client.auth.onAuthStateChange(()=>setTimeout(check,0));},0);
})();
