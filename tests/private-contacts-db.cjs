// Contacts never reach game_sessions.state; only the organizer and the player read them.
// Run: PGLITE_PATH=<pglite>/dist/index.cjs node tests/private-contacts-db.cjs
const {PGlite}=require(process.env.PGLITE_PATH||'../work/admin-validation/package/dist/index.cjs');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',created_at timestamptz default now(),updated_at timestamptz,last_sign_in_at timestamptz,is_anonymous boolean default false);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
 const files=fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')&&!f.includes('field_images')).sort();
 for(const file of files){let sql=fs.readFileSync(path.join('supabase/migrations',file),'utf8');
  sql=sql.replace(/create extension if not exists pgcrypto;/gi,'').replace(/do \$\$ begin alter publication[^\n]+\$\$;/gi,'');
  try{await db.exec(sql);}catch(e){throw new Error(file+': '+e.message);}}
 const ctrl='20000000-0000-0000-0000-000000000001',ana='20000000-0000-0000-0000-000000000002',bia='20000000-0000-0000-0000-000000000003';
 await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'ctrl@test.invalid',now()),($2,'ana@test.invalid',now()),($3,'bia@test.invalid',now())`,[ctrl,ana,bia]);
 const session=(await db.query(`insert into public.game_sessions(join_code,controller_id,state) values('ABC123',$1,'{"players":[{"id":"P-legacy","name":"Antigo","email":"old@x.invalid","phone":"6599999999"}]}') returning id`,[ctrl])).rows[0].id;
 for(const [user,name] of [[ana,'Ana'],[bia,'Bia']])
  await db.query(`insert into public.game_registrations(session_id,user_id,name,email,phone,emergency_name,emergency_phone,status,team) values($1,$2,$3,$4,'65999990000','Mae','65988880000','approved','ct')`,[session,user,name,name.toLowerCase()+'@test.invalid']);
 await db.query(`insert into public.game_members(session_id,user_id,device_id,role) values($1,$2,'player-ana','player')`,[session,ana]);
 await db.query(`update public.game_sessions set state=state where id=$1`,[session]);
 const state=(await db.query(`select state from public.game_sessions where id=$1`,[session])).rows[0].state;
 const text=JSON.stringify(state.players);
 assert.equal(state.players.length,3);
 for(const key of ['email','phone','emergencyName','emergencyPhone']) assert.ok(!text.includes('"'+key+'"'),'state.players must not contain '+key);
 assert.ok(state.players.some(p=>p.name==='Bia'&&p.team==='ct'&&p.status==='approved'),'roster keeps name, team and status');
 // As Ana (a member), the session is readable but other players' contacts are not.
 const as=async(user,sql,params)=>{await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false);`);try{return (await db.query(sql,params)).rows;}finally{await db.exec('reset role;');}};
 const seen=await as(ana,`select user_id,email from public.game_registrations where session_id=$1`,[session]);
 assert.deepEqual(seen.map(r=>r.email),['ana@test.invalid'],'a player only reads their own registration');
 const organizer=await as(ctrl,`select email from public.game_registrations where session_id=$1 order by email`,[session]);
 assert.deepEqual(organizer.map(r=>r.email),['ana@test.invalid','bia@test.invalid'],'the organizer reads all contacts');
 await assert.rejects(db.query(`insert into public.game_events(session_id,user_id,device_id,event_type,payload) values($1,$2,'player-ana','x',jsonb_build_object('big',repeat('a',300000)))`,[session,ana]),/payload_size/);
 console.log('PASS: contatos fora do estado da sala, leitura só pelo próprio jogador e organizador, eventos limitados.');
})().catch(e=>{console.error(e);process.exitCode=1});
