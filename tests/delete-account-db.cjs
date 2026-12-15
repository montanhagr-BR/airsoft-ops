// Exclusão da própria conta (migration 020).
// Run: PGLITE_PATH=<pglite>/dist/index.cjs node tests/delete-account-db.cjs
const {PGlite}=require(process.env.PGLITE_PATH||'../work/admin-validation/package/dist/index.cjs');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite();
 const owner='40000000-0000-0000-0000-000000000001',ctrl='40000000-0000-0000-0000-000000000002',ana='40000000-0000-0000-0000-000000000003';
 await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',created_at timestamptz default now(),updated_at timestamptz,last_sign_in_at timestamptz,is_anonymous boolean default false);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
 for(const file of fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')&&!f.includes('field_images')).sort()){
  const sql=fs.readFileSync(path.join('supabase/migrations',file),'utf8').replace(/create extension if not exists pgcrypto;/gi,'').replace(/do \$\$ begin alter publication[^\n]+\$\$;/gi,'');
  try{await db.exec(sql);}catch(e){throw new Error(file+': '+e.message);}}
 await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'dono@t.invalid',now()),($2,'ctrl@t.invalid',now()),($3,'ana@t.invalid',now())`,[owner,ctrl,ana]);
 await db.query(`insert into public.platform_admins(user_id) values($1)`,[owner]);
 const as=async(user,sql,params=[])=>{await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false);`);try{return (await db.query(sql,params)).rows;}finally{await db.exec(`reset role; select set_config('request.jwt.claim.sub','',false);`);}};

 const session=(await as(ctrl,`select session_id from public.create_game_session('{"operationName":"Op Teste","armCode":"4072","defuseCode":"7294","terminalCaptureCode":"2468","dataDecryptCode":"9137","bombSequence":[{"id":"b1","armCode":"1111","defuseCode":"2222"}],"players":[{"id":"P-${ana}","name":"Ana"}]}'::jsonb)`))[0].session_id;
 await db.query(`insert into public.game_registrations(session_id,user_id,name,email,phone,emergency_name,emergency_phone,status,team) values($1,$2,'Ana','ana@t.invalid','65999990000','Mae','65988880000','approved','ct')`,[session,ana]);
 await db.query(`insert into public.app_payments(user_id,amount,paid_until,recorded_by) values($1,30,current_date+30,$2)`,[ana,owner]);

 await assert.rejects(as(ana,`select public.delete_my_account('sim')`),/EXCLUIR/,'exige digitar EXCLUIR');
 await assert.rejects(db.exec(`set role anon; select public.delete_my_account('EXCLUIR');`).finally(()=>db.exec('reset role')),/permission|permissão/i,'visitante não chama');
 await assert.rejects(as(owner,`select public.delete_my_account('EXCLUIR')`),/dono/,'a conta do dono não é excluída por aqui');

 await as(ana,`select public.delete_my_account('excluir')`);
 assert.equal((await db.query(`select 1 from auth.users where id=$1`,[ana])).rows.length,0,'conta apagada');
 assert.equal((await db.query(`select 1 from public.game_registrations where user_id=$1`,[ana])).rows.length,0,'inscrições apagadas');
 const pay=(await db.query(`select user_id from public.app_payments`)).rows;assert.equal(pay.length,1);assert.equal(pay[0].user_id,null,'pagamento fica sem vínculo');
 const players=(await db.query(`select state->'players' p from public.game_sessions where id=$1`,[session])).rows[0].p;
 assert.ok(!JSON.stringify(players).includes(ana),'saiu da lista de jogadores do jogo');

 await as(ctrl,`select public.delete_my_account('EXCLUIR')`);
 assert.equal((await db.query(`select 1 from public.game_sessions where id=$1`,[session])).rows.length,0,'jogos do organizador apagados junto');
 console.log('PASS: exclusão da própria conta');
})().catch(e=>{console.error(e);process.exit(1);});
