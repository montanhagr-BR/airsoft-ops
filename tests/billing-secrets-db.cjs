// Owner billing (courtesy, Pix, event fee) and game secrets kept out of the room state.
// Run: PGLITE_PATH=<pglite>/dist/index.cjs node tests/billing-secrets-db.cjs
const {PGlite}=require(process.env.PGLITE_PATH||'../work/admin-validation/package/dist/index.cjs');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',created_at timestamptz default now(),updated_at timestamptz,last_sign_in_at timestamptz,is_anonymous boolean default false);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
 insert into auth.users(id,email,email_confirmed_at) values('30000000-0000-0000-0000-000000000001','montanhagr@gmail.com',now());`);
 for(const file of fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')&&!f.includes('field_images')).sort()){
  const sql=fs.readFileSync(path.join('supabase/migrations',file),'utf8').replace(/create extension if not exists pgcrypto;/gi,'').replace(/do \$\$ begin alter publication[^\n]+\$\$;/gi,'');
  try{await db.exec(sql);}catch(e){throw new Error(file+': '+e.message);}}
 const owner='30000000-0000-0000-0000-000000000001',ctrl='30000000-0000-0000-0000-000000000002',ana='30000000-0000-0000-0000-000000000003',bia='30000000-0000-0000-0000-000000000004',bomb='30000000-0000-0000-0000-000000000005';
 await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'ctrl@t.invalid',now()),($2,'ana@t.invalid',now()),($3,'bia@t.invalid',now()),($4,'bomb@t.invalid',now())`,[ctrl,ana,bia,bomb]);
 const as=async(user,sql,params=[])=>{await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false);`);try{return (await db.query(sql,params)).rows;}finally{await db.exec(`reset role; select set_config('request.jwt.claim.sub','',false);`);}};

 // ---------- Owner billing ----------
 await as(owner,`select public.save_pix_settings('dono@pix.invalid','Montanha Airsoft','Cuiaba',35)`);
 const own=await as(owner,`select pix_key,monthly_price from public.pix_settings`);assert.equal(own[0].pix_key,'dono@pix.invalid');assert.equal(Number(own[0].monthly_price),35);
 assert.equal((await as(ana,`select * from public.pix_settings`)).length,0,'others cannot read the owner Pix settings');
 await db.query(`update public.app_trials set expires_at=now()-interval '1 day' where user_id=$1`,[ctrl]).catch(()=>{});
 await as(ctrl,`select public.my_app_access()`);await db.query(`update public.app_trials set expires_at=now()-interval '1 day' where user_id=$1`,[ctrl]);
 assert.equal((await as(ctrl,`select public.my_app_access() a`))[0].a.allowed,false,'expired trial is blocked');
 await assert.rejects(as(ana,`select public.owner_set_courtesy($1,true)`,[ctrl]),/negado/,'only the owner grants courtesy');
 await as(owner,`select public.owner_set_courtesy($1,true,null,'Parceiro')`,[ctrl]);
 let access=(await as(ctrl,`select public.my_app_access() a`))[0].a;assert.equal(access.allowed,true);assert.equal(access.courtesy,true);assert.equal(Number(access.monthly_price),35);
 let accounts=(await as(owner,`select public.owner_accounts('ctrl') a`))[0].a;assert.equal(accounts.users[0].status,'courtesy');
 await as(owner,`select public.owner_set_courtesy($1,false,null,'',true)`,[ctrl]);
 assert.equal((await as(ctrl,`select public.my_app_access() a`))[0].a.allowed,false,'courtesy can be removed');
 await as(owner,`select public.admin_record_payment($1,35,current_date+30,'Pix')`,[ctrl]);
 accounts=(await as(owner,`select public.owner_accounts('ctrl') a`))[0].a;assert.equal(accounts.users[0].status,'paid');

 // ---------- Event fee ----------
 const session=(await as(ctrl,`select session_id from public.create_game_session('{"operationName":"Op Teste","armCode":"4072","defuseCode":"7294","terminalCaptureCode":"2468","dataDecryptCode":"9137","bombSequence":[{"id":"b1","armCode":"1111","defuseCode":"2222"}],"players":[]}'::jsonb)`))[0].session_id;
 for(const [u,n] of [[ana,'Ana'],[bia,'Bia']]) await db.query(`insert into public.game_registrations(session_id,user_id,name,email,phone,emergency_name,emergency_phone,status,team) values($1,$2,$3,$4,'65999990000','Mae','65988880000','approved',$5)`,[session,u,n,n+'@t.invalid',u===ana?'ct':'terrorist']);
 await as(ctrl,`select public.set_event_fee($1,50)`,[session]);
 let players=(await as(ctrl,`select public.organizer_event_players($1) p`,[session]))[0].p;assert.ok(players.every(p=>p.fee_status==='pending'&&Number(p.fee_amount)===50));
 await as(ctrl,`select public.set_registration_fee($1,'paid','Pix recebido')`,[players[0].id]);await as(ctrl,`select public.set_registration_fee($1,'waived','Cortesia')`,[players[1].id]);
 const ev=(await as(ctrl,`select public.organizer_events() e`))[0].e[0];assert.equal(Number(ev.paid),1);assert.equal(Number(ev.waived),1);
 await assert.rejects(as(ana,`select public.organizer_event_players($1)`,[session]),/organizador/,'players cannot list the event');

 // ---------- Secrets ----------
 let state=(await db.query(`select state from public.game_sessions where id=$1`,[session])).rows[0].state;
 assert.equal(state.armCode,'§armCode');assert.equal(state.defuseCode,'§defuseCode');assert.equal(state.terminalCaptureCode,'§terminalCaptureCode');assert.equal(state.dataDecryptCode,'§dataDecryptCode');
 assert.equal(state.bombSequence[0].armCode,'§b:b1:armCode');assert.ok(!JSON.stringify(state).includes('4072')&&!JSON.stringify(state).includes('1111'),'no plaintext code left in state');
 assert.equal((await as(ana,`select * from public.game_secrets`)).length,0,'players cannot read the vault');
 assert.equal((await as(ctrl,`select secrets from public.game_secrets`))[0].secrets.armCode,'4072','the Controle reads the vault');
 // Approve a bomb device and check codes.
 await db.query(`insert into public.game_bomb_devices(session_id,id,user_id,name,status,bomb_id) values($1,'d1',$2,'Maleta','approved','b1')`,[session,bomb]);
 await db.query(`update public.game_sessions set state=state where id=$1`,[session]);
 assert.equal((await as(bomb,`select public.check_game_secret($1,'armCode','4072') ok`,[session]))[0].ok,true);
 assert.equal((await as(bomb,`select public.check_game_secret($1,'armCode','0000') ok`,[session]))[0].ok,false);
 await assert.rejects(as(ana,`select public.check_game_secret($1,'armCode','4072')`,[session]),/artefato/,'a player cannot test codes');
 for(let i=0;i<11;i++) await as(bomb,`select public.check_game_secret($1,'defuseCode','0000')`,[session]);
 await assert.rejects(as(bomb,`select public.check_game_secret($1,'defuseCode','7294')`,[session]),/tentativas/,'brute force is throttled');
 // Delivered code: only the right team reads it; the state keeps a comparable tag.
 await db.query(`update public.game_sessions set state=jsonb_set(state,'{ctKnownCode}','"7294"') where id=$1`,[session]);
 state=(await db.query(`select state from public.game_sessions where id=$1`,[session])).rows[0].state;assert.equal(state.ctKnownCode,'§defuseCode');
 assert.equal((await as(ana,`select public.my_team_code($1) c`,[session]))[0].c,'7294');
 assert.equal((await as(bia,`select public.my_team_code($1) c`,[session]))[0].c,null,'the other team cannot read it');
 // The Controle changes a code: vault follows, tags stay.
 await db.query(`update public.game_sessions set state=jsonb_set(state,'{armCode}','"5555"') where id=$1`,[session]);
 assert.equal((await as(ctrl,`select secrets->>'armCode' c from public.game_secrets`))[0].c,'5555');
 await db.query(`update public.game_sessions set state=jsonb_set(state,'{ctKnownCode}','"----"') where id=$1`,[session]);
 assert.equal((await as(ana,`select public.my_team_code($1) c`,[session]))[0].c,null,'clearing the known code removes it');
 console.log('PASS: cortesia, Pix, taxa do evento, senhas fora do estado, conferência limitada e senha só para o time certo.');
})().catch(e=>{console.error(e);process.exitCode=1});
