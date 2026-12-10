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
 const owner='10000000-0000-0000-0000-000000000001',other='10000000-0000-0000-0000-000000000002';
 await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'montanhagr@gmail.com',now()),($2,'player@test.invalid',now())`,[owner,other]);
 // Reapplying the migration provisions only the verified owner and is safe.
 await db.exec(fs.readFileSync('supabase/migrations/015_owner_console.sql','utf8'));
 await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[other]);
 await db.exec('set role authenticated');
 await assert.rejects(db.query(`select public.admin_data_list('users')`),/negado/);
 await assert.rejects(db.query(`select public.admin_data_write('game_sessions','{}')`),/negado/);
 await assert.rejects(db.query(`select public.admin_user_action($1,'rename','Hacked')`,[owner]),/negado/);
 await db.exec('reset role');await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[owner]);await db.exec('set role authenticated');
 const result=await db.query(`select public.admin_data_list('users') data`);assert.equal(result.rows[0].data.total,2);
 assert.equal(result.rows[0].data.rows[0].encrypted_password,undefined);
 await assert.rejects(db.query(`select public.admin_data_list('auth.users')`),/inválida/);
 await db.exec('reset role');
 const game=(await db.query(`insert into public.game_sessions(join_code,controller_id,status,state,registration_open) values('ADM123',$1,'running','{"running":true,"players":[]}',false) returning *`,[other])).rows[0];
 await db.exec('set role authenticated');
 async function write(resource,key,patch,remove,expected,confirmation=''){return db.query('select public.admin_data_write($1,$2,$3,$4,$5,$6) data',[resource,key,patch,remove,expected,confirmation]);}
 const listed=(await db.query(`select public.admin_data_list('game_sessions') data`)).rows[0].data.rows[0];
 await assert.rejects(write('game_sessions',{id:game.id},{controller_id:owner},false,listed),/protegido/);
 const ended=(await write('game_sessions',{id:game.id},{status:'finished'},false,listed)).rows[0].data;
 assert.equal(ended.state.running,false);assert.equal(ended.state.finished,true);assert.equal(ended.registration_open,false);
 await assert.rejects(write('game_sessions',{id:game.id},{status:'setup'},false,listed),/outro aparelho/);
 await assert.rejects(write('game_sessions',{}, {},true,ended,'APAGAR'),/Identificação/);
 await assert.rejects(write('game_sessions',{id:game.id},{},true,ended,''),/APAGAR/);
 await write('game_sessions',{id:game.id},{},true,ended,'APAGAR');
 await assert.rejects(db.query(`select public.admin_user_action($1,'delete','','montanhagr@gmail.com')`,[owner]),/administradora/);
 await db.query(`select public.admin_user_action($1,'rename','Novo nome')`,[other]);
 await assert.rejects(db.query(`select public.admin_user_action($1,'delete','','wrong')`,[other]),/e-mail/);
 await db.query(`select public.admin_user_action($1,'delete','','player@test.invalid')`,[other]);
 const users=(await db.query(`select public.admin_data_list('users') data`)).rows[0].data;
 assert.equal(users.total,1);
 const audit=(await db.query(`select public.admin_data_list('admin_audit') data`)).rows[0].data.rows;
 assert(audit.some(a=>a.action==='record_deleted'));assert(audit.some(a=>a.action==='user_delete'));
 await db.close();console.log('PASS: migrations, verified owner, non-admin denied, private auth data excluded, arbitrary resource/field rejected, game finish/delete, conflict checks, account deletion and audit');
})().catch(e=>{console.error(e);process.exitCode=1});
