const fs=require('fs'),http=require('http'),path=require('path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const mock=`
window.mutations=[];window.lists=[];
window.game={id:'game-other-owner',controller_id:'someone-else',join_code:'GOD123',status:'running',state_version:2,state:{operationName:'Jogo de outro organizador',running:true,gameSeconds:120,players:[]}};
window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:'owner'}}}}),onAuthStateChange(){}},
rpc:async(name,args)=>{
 if(name==='is_platform_admin')return {data:true};
 if(name==='admin_overview')return {data:{total_users:2,active_subscribers:1,recorded_revenue:30,users:[],games:[],payments:[],audit:[]}};
 if(name==='admin_data_list'){
  window.lists.push(args);let rows=[],spec={keys:['id'],fields:['status','state']};
  if(args.resource==='game_sessions'&&window.game)rows=[window.game];
  if(args.resource==='users'){rows=[{id:'user',email:'player@test.invalid',name:'Jogador'}];spec={keys:['id'],fields:['name'],read_only:true};}
  if(args.resource==='admin_audit'){rows=[{id:1,action:'record_updated'}];spec={keys:['id'],fields:[],read_only:true};}
  return {data:{rows,total:args.search_term==='26'?26:rows.length,spec}};
 }
 if(name==='admin_data_write'){
  window.mutations.push(args);
  if(args.remove_record)window.game=null;
  else window.game={...window.game,...args.patch,state_version:window.game.state_version+1};
  return {data:window.game||{}};
 }
 if(name==='admin_archive_game'){window.mutations.push(args);window.game={...window.game,status:'archived',state:{...window.game.state,running:false,finished:true}};return {data:null};}
 if(name==='admin_user_action'){window.mutations.push(args);return {data:null};}
 return {error:{message:'RPC inesperada'}};
}})};
`;
(async()=>{
 const root=path.resolve('outputs');const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/supabase.js'){res.setHeader('Content-Type','application/javascript');res.end(mock);return;}
 const file=path.join(root,pathname);res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css':file.endsWith('.js')?'application/javascript':'application/octet-stream');
 fs.readFile(file,(e,data)=>e?res.writeHead(404).end():res.end(data));
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:'+server.address().port+'/admin.html');
 await page.locator('#records').getByRole('heading',{name:'Jogo de outro organizador'}).waitFor();
 await page.locator('#records').getByRole('button',{name:'Editar',exact:true}).click();
 assert(await page.locator('[data-field="state"]').isHidden(),'Advanced JSON is collapsed by default');
 await page.locator('[data-field="game_operationName"]').fill('Nome corrigido');
 await page.getByRole('button',{name:'Salvar alterações',exact:true}).click();
 await page.locator('#records').getByRole('heading',{name:'Nome corrigido'}).waitFor();
 const edited=await page.evaluate(()=>window.mutations[0]);assert.equal(edited.record_key.id,'game-other-owner');assert.equal(edited.patch.state.operationName,'Nome corrigido');assert.equal(edited.expected_record.state_version,2);
 await page.getByRole('button',{name:'Encerrar jogo',exact:true}).click();
 await page.waitForFunction(()=>window.mutations.length===2);assert.equal(await page.evaluate(()=>window.mutations[1].target_game),'game-other-owner');
 await page.locator('#records summary').click();
 await page.locator('#records').getByRole('button',{name:'Apagar',exact:true}).click();
 await page.locator('#deleteConfirmation').fill('errado');await page.getByRole('button',{name:'Apagar definitivamente',exact:true}).click();
 assert.equal(await page.evaluate(()=>window.mutations.length),2);
 await page.locator('#deleteConfirmation').fill('APAGAR');await page.getByRole('button',{name:'Apagar definitivamente',exact:true}).click();
 await page.getByText('Nenhum registro encontrado.',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.mutations[2].remove_record),true);
 await page.locator('[data-admin-area="people"]').click();await page.locator('#records').getByRole('button',{name:'Editar',exact:true}).click();await page.locator('[data-field="name"]').fill('Nome do jogador');await page.getByRole('button',{name:'Salvar alterações',exact:true}).click();
 await page.waitForFunction(()=>window.mutations.length===4);assert.equal(await page.evaluate(()=>window.mutations[3].action_name),'rename');
 await page.locator('#records summary').click();await page.locator('#records').getByRole('button',{name:'Apagar',exact:true}).click();await page.locator('#deleteConfirmation').fill('player@test.invalid');await page.getByRole('button',{name:'Apagar definitivamente',exact:true}).click();await page.waitForFunction(()=>window.mutations.length===5);
 assert.equal(await page.evaluate(()=>window.mutations[4].confirmation),'player@test.invalid');
 await page.locator('[data-admin-area="history"]').click();await page.locator('#records').getByRole('heading',{name:'Dados alterados',exact:true}).waitFor();assert.equal(await page.locator('#records').getByRole('button',{name:'Apagar',exact:true}).count(),0);
 await page.locator('#dataSearch').fill('26');await page.getByRole('button',{name:'Buscar / atualizar',exact:true}).click();await page.getByText('Página 1 de 2',{exact:true}).waitFor();await page.locator('#dataNext').click();await page.getByText('Página 2 de 2',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.lists.at(-1).page_number),1);assert.deepEqual(errors,[]);
 const width=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth}));assert(width.scroll<=width.width+1);
 fs.mkdirSync('work/owner-console',{recursive:true});await page.screenshot({path:'work/owner-console/admin-mobile.png',fullPage:true});
 console.log('PASS: other-owner game edit/finish/delete, typed deletion guard, account rename/delete, read-only audit, search/pagination, mobile width and no JS errors');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
