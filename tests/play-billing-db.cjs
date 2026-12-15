// Assinatura pela Google Play (migration 021): acesso por play_until e token preso a uma conta.
// Run: PGLITE_PATH=<pglite>/dist/index.cjs node tests/play-billing-db.cjs
const {PGlite}=require(process.env.PGLITE_PATH||'../work/admin-validation/package/dist/index.cjs');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite();
 const owner='50000000-0000-0000-0000-000000000001',ana='50000000-0000-0000-0000-000000000002',bia='50000000-0000-0000-0000-000000000003';
 await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',created_at timestamptz default now(),updated_at timestamptz,last_sign_in_at timestamptz,is_anonymous boolean default false);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated; grant usage on schema public to service_role;`);
 for(const file of fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')&&!f.includes('field_images')).sort()){
  const sql=fs.readFileSync(path.join('supabase/migrations',file),'utf8').replace(/create extension if not exists pgcrypto;/gi,'').replace(/do \$\$ begin alter publication[^\n]+\$\$;/gi,'');
  try{await db.exec(sql);}catch(e){throw new Error(file+': '+e.message);}}
 await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'dono@t.invalid',now()),($2,'ana@t.invalid',now()),($3,'bia@t.invalid',now())`,[owner,ana,bia]);
 await db.query(`insert into public.platform_admins(user_id) values($1)`,[owner]);
 const as=async(user,sql,params=[])=>{await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false);`);try{return (await db.query(sql,params)).rows;}finally{await db.exec(`reset role; select set_config('request.jwt.claim.sub','',false);`);}};
 const server=async(sql,params=[])=>{await db.exec(`set role service_role;`);try{return (await db.query(sql,params)).rows;}finally{await db.exec(`reset role;`);}};
 const access=async u=>(await as(u,`select public.my_app_access() a`))[0].a;
 const apply=(u,token,state,expiry,linked=null)=>server(`select public.apply_play_purchase($1,$2,'montanha_monthly',$3,$4,$5,true) r`,[u,token,state,expiry,linked]);

 await access(ana); await db.query(`update public.app_trials set expires_at=now()-interval '1 day' where user_id=$1`,[ana]);
 assert.equal((await access(ana)).allowed,false,'teste vencido bloqueia');

 await assert.rejects(as(ana,`select public.apply_play_purchase($1,'token-ana-0001','montanha_monthly','SUBSCRIPTION_STATE_ACTIVE',now()+interval '30 days')`,[ana]),/permission|permissão/i,'usuário não se libera sozinho');

 const r=(await apply(ana,'token-ana-0001','SUBSCRIPTION_STATE_ACTIVE',new Date(Date.now()+30*864e5).toISOString()))[0].r;assert.equal(r.active,true);
 let a=await access(ana);assert.equal(a.allowed,true,'assinatura da Play libera');assert.equal(a.play_active,true);

 await assert.rejects(apply(bia,'token-ana-0001','SUBSCRIPTION_STATE_ACTIVE',new Date(Date.now()+30*864e5).toISOString()),/outra conta/,'token não serve para outra conta');

 await apply(ana,'token-ana-0001','SUBSCRIPTION_STATE_CANCELED',new Date(Date.now()+5*864e5).toISOString());
 assert.equal((await access(ana)).allowed,true,'cancelada vale até o fim do período');

 await apply(ana,'token-ana-0001','SUBSCRIPTION_STATE_EXPIRED',new Date(Date.now()-864e5).toISOString());
 assert.equal((await access(ana)).allowed,false,'vencida bloqueia');

 await apply(ana,'token-ana-0002','SUBSCRIPTION_STATE_ACTIVE',new Date(Date.now()+30*864e5).toISOString(),'token-ana-0001');
 assert.equal((await access(ana)).allowed,true,'reassinatura libera');
 assert.equal((await db.query(`select state from public.play_purchases where purchase_token='token-ana-0001'`)).rows[0].state,'SUBSCRIPTION_STATE_REPLACED');

 const users=(await as(owner,`select public.owner_accounts('ana') a`))[0].a.users;assert.equal(users[0].status,'play','painel do dono mostra Google Play');
 assert.equal((await as(ana,`select * from public.play_purchases`).catch(e=>e.message)).toString().match(/permission|permissão/i)!==null,true,'compras não são lidas pelo cliente');
 console.log('PASS: assinatura pela Google Play');
})().catch(e=>{console.error(e);process.exit(1);});
