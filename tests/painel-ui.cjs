// Owner panel: Pix charge, payment confirmation, courtesy and event fees (simulated backend).
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const mock=`
window.calls=[];
window.pixRow=null;
window.regs=[{id:'r1',name:'Ana Souza',organization:'Lobos',email:'ana@t.invalid',phone:'(65) 99999-0000',status:'approved',team:'ct',fee_status:'pending',fee_amount:50,fee_note:''},
 {id:'r2',name:'Bia Lima',organization:'',email:'bia@t.invalid',phone:'65988887777',status:'approved',team:'terrorist',fee_status:'paid',fee_amount:50,fee_note:''}];
window.users=[{id:'u1',email:'cliente@t.invalid',name:'Cliente Vencido',created_at:'2026-11-01',games:2,status:'expired',paid_until:null,courtesy_forever:false,courtesy_until:null,courtesy_note:''},
 {id:'u2',email:'parceiro@t.invalid',name:'Parceiro',created_at:'2026-10-01',games:1,status:'courtesy',courtesy_forever:true,courtesy_note:'Equipe'}];
window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:'owner',email:'montanhagr@gmail.com',user_metadata:{full_name:'Dono'}}}}})},
 from:()=>({select(){return this},eq(){return Promise.resolve({data:window.pixRow?[window.pixRow]:[],error:null})}}),
 rpc:async(name,args)=>{window.calls.push([name,args]);
  if(name==='is_platform_admin')return {data:true};
  if(name==='save_pix_settings'){window.pixRow={pix_key:args.key,receiver_name:args.receiver,city:args.receiver_city,monthly_price:args.price};return {data:null};}
  if(name==='owner_accounts')return {data:{total_users:2,paying:0,courtesy:1,revenue_month:0,users:window.users}};
  if(name==='admin_record_payment'){window.users[0]={...window.users[0],status:'paid',paid_until:args.valid_until};return {data:null};}
  if(name==='owner_set_courtesy'){const u=window.users.find(x=>x.id===args.target_user);Object.assign(u,args.remove_courtesy?{status:'expired',courtesy_forever:false}:{status:'courtesy',courtesy_forever:args.forever,courtesy_until:args.valid_until,courtesy_note:args.note});return {data:null};}
  if(name==='organizer_events')return {data:[{id:'e1',name:'Op Montanha',join_code:'ABC123',created_at:'2026-12-01',registration_fee:50,players:2}]};
  if(name==='organizer_event_players')return {data:window.regs};
  if(name==='set_registration_fee'){window.regs.find(r=>r.id===args.registration_id).fee_status=args.new_status;return {data:null};}
  if(name==='set_event_fee')return {data:null};
  return {error:{message:'RPC inesperada '+name}};
 }})};
`;
(async()=>{
 const root=path.resolve('outputs');
 const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/supabase.js'){res.setHeader('Content-Type','application/javascript');res.end(mock);return;}
  const file=path.join(root,pathname);res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css':file.endsWith('.js')?'application/javascript':'application/octet-stream');
  fs.readFile(file,(e,data)=>e?res.writeHead(404).end():res.end(data));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1')?r.continue():r.abort());
  await page.goto('http://127.0.0.1:'+server.address().port+'/painel.html');
  await page.getByText('Cliente Vencido').waitFor();
  // Without a Pix key the charge sends the owner to the Pix tab.
  await page.getByRole('button',{name:/Cobrar R\$/}).first().click();
  await page.locator('#pixArea').waitFor({state:'visible'});
  await page.fill('#pixKey','montanhagr@gmail.com');await page.fill('#pixName','Montanha Airsoft');await page.fill('#pixCity','Cuiabá');await page.fill('#pixPrice','35');
  await page.getByRole('button',{name:'Salvar chave Pix'}).click();await page.getByText('Chave Pix salva.').waitFor();
  // Charge an expired subscriber.
  await page.locator('[data-tab="accounts"]').click();await page.getByText('Cliente Vencido').waitFor();
  await page.getByRole('button',{name:/Cobrar R\$\s*35,00/}).first().click();
  const code=await page.locator('#chargeCode').inputValue();
  assert.ok(code.startsWith('000201')&&code.includes('br.gov.bcb.pix')&&code.includes('540535.00')&&code.includes('MONTANHA AIRSOFT'),'valid Pix payload with amount and receiver');
  assert.ok(await page.locator('#chargeQr svg').count()===1,'QR drawn locally');
  assert.ok((await page.locator('#mail').getAttribute('href')).startsWith('mailto:cliente'));
  await page.getByRole('button',{name:'Confirmar pagamento recebido'}).click();
  await page.getByText(/Pago até/).waitFor();
  const pay=await page.evaluate(()=>window.calls.find(c=>c[0]==='admin_record_payment')[1]);assert.equal(pay.target_user,'u1');assert.equal(pay.payment_amount,35);
  // Courtesy: grant without deadline, then remove the partner's.
  await page.locator('.billRow').filter({hasText:'Cliente Vencido'}).getByRole('button',{name:'Liberar cortesia'}).click();
  await page.check('#courtesyForever');await page.fill('#courtesyNote','Amigo da equipe');await page.getByRole('button',{name:'Liberar acesso'}).click();
  await page.locator('.billRow').filter({hasText:'Cliente Vencido'}).getByText('Cortesia sem prazo').waitFor();
  await page.locator('.billRow').filter({hasText:'Parceiro'}).getByRole('button',{name:'Remover cortesia'}).click();
  await page.locator('.billRow').filter({hasText:'Parceiro'}).getByText('Teste encerrado').waitFor();
  // Event players: charge by WhatsApp and confirm.
  await page.locator('[data-tab="events"]').click();await page.getByText('Ana Souza').waitFor();
  await page.locator('.billRow').filter({hasText:'Ana Souza'}).getByRole('button',{name:/Cobrar/}).click();
  const wa=await page.locator('#whatsapp').getAttribute('href');assert.ok(wa.startsWith('https://wa.me/5565999990000?text='),'WhatsApp to the player phone');
  assert.ok((await page.locator('#chargeCode').inputValue()).includes('540550.00'));
  await page.getByRole('button',{name:'Confirmar pagamento recebido'}).click();
  await page.locator('.billRow').filter({hasText:'Ana Souza'}).getByText('Pago',{exact:true}).waitFor();
  await page.locator('.billRow').filter({hasText:'Bia Lima'}).getByRole('button',{name:'Desfazer'}).click();
  await page.locator('.billRow').filter({hasText:'Bia Lima'}).getByText('A pagar',{exact:true}).waitFor();
  await page.fill('#feeAmount','60');await page.getByRole('button',{name:'Salvar taxa'}).click();await page.getByText('Taxa do evento salva.').waitFor();
  assert.deepEqual(await page.evaluate(()=>window.calls.find(c=>c[0]==='set_event_fee')[1]),{target_session:'e1',amount:60});
  fs.mkdirSync('work/painel',{recursive:true});await page.screenshot({path:'work/painel/eventos.png',fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('PASS: painel do dono cobra por Pix, confirma pagamento, libera e remove cortesia e controla a taxa do evento.');
 } finally { await browser.close(); server.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
