begin;

-- The owner is provisioned by verified identity, never by a browser parameter.
insert into public.platform_admins(user_id)
select id from auth.users where lower(email)='montanhagr@gmail.com' and email_confirmed_at is not null
on conflict do nothing;

create or replace function public.admin_resource_spec(resource text) returns jsonb
language plpgsql immutable set search_path=public as $$
begin
 return case resource
 when 'game_sessions' then '{"keys":["id"],"fields":["status","state","registration_open","registration_capacity","registration_team_choice","registration_force1_name","registration_force2_name"]}'::jsonb
 when 'game_members' then '{"keys":["id"],"fields":["display_name","status","role","metadata"]}'::jsonb
 when 'game_events' then '{"keys":["id"],"fields":["event_type","payload"]}'::jsonb
 when 'game_registrations' then '{"keys":["id"],"fields":["name","organization","email","phone","emergency_name","emergency_phone","status","team","requested_team","planned_team"]}'::jsonb
 when 'game_organizers' then '{"keys":["session_id","user_id"],"fields":[]}'::jsonb
 when 'game_bomb_devices' then '{"keys":["session_id","id"],"fields":["name","type","status","bomb_id"]}'::jsonb
 when 'app_subscriptions' then '{"keys":["user_id"],"fields":["plan","paid_until"]}'::jsonb
 when 'app_trials' then '{"keys":["user_id"],"fields":["expires_at"]}'::jsonb
 when 'app_payments' then '{"keys":["id"],"fields":["amount","paid_until","note"]}'::jsonb
 when 'admin_audit' then '{"keys":["id"],"fields":[],"read_only":true}'::jsonb
 when 'platform_admins' then '{"keys":["user_id"],"fields":[],"read_only":true}'::jsonb
 when 'users' then '{"keys":["id"],"fields":["name"],"read_only":true}'::jsonb
 else null end;
end $$;

create or replace function public.admin_data_list(resource text, page_number int default 0, search_term text default '')
returns jsonb language plpgsql security definer set search_path=public as $$
declare spec jsonb; rows jsonb; total bigint; source text; term text;
begin
 if not public.is_platform_admin() then raise exception 'Acesso administrativo negado'; end if;
 spec:=public.admin_resource_spec(resource);
 if spec is null then raise exception 'Categoria inválida'; end if;
 term:='%'||left(coalesce(search_term,''),120)||'%';
 if resource='users' then
   source:='(select id,email,coalesce(raw_user_meta_data->>''full_name'',raw_user_meta_data->>''name'','''') name,created_at,last_sign_in_at from auth.users where not is_anonymous)';
 else source:=format('public.%I',resource); end if;
 execute format('select count(*) from %s t where to_jsonb(t)::text ilike $1',source) into total using term;
 execute format('select coalesce(jsonb_agg(r.record),''[]''::jsonb) from (select to_jsonb(t) record from %s t where to_jsonb(t)::text ilike $1 order by to_jsonb(t)->>''created_at'' desc nulls last,to_jsonb(t)::text limit 25 offset $2) r',source)
 into rows using term,least(greatest(coalesce(page_number,0),0),1000000)::bigint*25;
 insert into public.admin_audit(actor,action,subject,details) values(auth.uid(),'data_viewed',resource,jsonb_build_object('page',page_number));
 return jsonb_build_object('rows',rows,'total',total,'spec',spec);
end $$;

create or replace function public.admin_data_write(resource text, record_key jsonb, patch jsonb default '{}', remove_record boolean default false, expected_record jsonb default null, confirmation text default '')
returns jsonb language plpgsql security definer set search_path=public as $$
declare spec jsonb; before_row jsonb; after_row jsonb; assignments text; k text; session uuid; state_patch jsonb;
begin
 if not public.is_platform_admin() then raise exception 'Acesso administrativo negado'; end if;
 spec:=public.admin_resource_spec(resource);
 if spec is null or coalesce((spec->>'read_only')::boolean,false) then raise exception 'Categoria protegida'; end if;
 if jsonb_typeof(record_key)<>'object' or record_key is null or
    (select count(*) from jsonb_object_keys(record_key))<>jsonb_array_length(spec->'keys') then raise exception 'Identificação inválida'; end if;
 for k in select jsonb_array_elements_text(spec->'keys') loop
   if not record_key ? k or record_key->k='null'::jsonb then raise exception 'Identificação incompleta'; end if;
 end loop;
 execute format('select to_jsonb(t) from public.%I t where to_jsonb(t) @> $1 for update',resource) into before_row using record_key;
 if before_row is null then raise exception 'Registro não encontrado'; end if;
 if expected_record is null or before_row<>expected_record then raise exception 'Registro alterado por outro aparelho. Atualize a lista e tente novamente.'; end if;
 if remove_record then
   if confirmation<>'APAGAR' then raise exception 'Digite APAGAR para confirmar a exclusão'; end if;
   if resource in ('app_subscriptions','app_trials') then raise exception 'Altere a validade em vez de apagar o histórico de acesso'; end if;
   execute format('delete from public.%I t where to_jsonb(t) @> $1',resource) using record_key;
 else
   if patch is null or jsonb_typeof(patch)<>'object' or patch='{}'::jsonb then raise exception 'Nenhuma alteração informada'; end if;
   for k in select jsonb_object_keys(patch) loop
     if not (spec->'fields') ? k then raise exception 'Campo protegido: %',k; end if;
   end loop;
   if resource='game_sessions' then
     if patch ? 'state' and jsonb_typeof(patch->'state')<>'object' then raise exception 'Estado do jogo inválido'; end if;
     state_patch:=coalesce(patch->'state',before_row->'state');
     if patch ? 'status' then
       state_patch:=state_patch||jsonb_build_object('running',patch->>'status'='running','finished',patch->>'status' in ('finished','archived'));
     end if;
     if coalesce(patch->>'status',before_row->>'status') in ('finished','archived') then
       patch:=patch||'{"registration_open":false}'::jsonb;
       state_patch:=state_patch||jsonb_build_object('running',false,'finished',true,'playerRegistrationOpen',false,'endedAt',extract(epoch from now())*1000);
     end if;
     if coalesce((state_patch->>'running')::boolean,false) and coalesce(patch->>'status',before_row->>'status')<>'running' then raise exception 'Status incompatível com jogo iniciado'; end if;
     patch:=patch||jsonb_build_object('state',state_patch,'state_version',(before_row->>'state_version')::bigint+1,'updated_at',now());
   elsif resource in ('game_registrations','app_subscriptions') then patch:=patch||jsonb_build_object('updated_at',now());
   end if;
   select string_agg(format('%I=r.%I',key,key),',') into assignments from jsonb_object_keys(patch) key;
   execute format('update public.%1$I t set %2$s from jsonb_populate_record(null::public.%1$I,$2) r where to_jsonb(t) @> $1 returning to_jsonb(t)',resource,assignments)
   into after_row using record_key,patch;
 end if;
 if resource in ('game_registrations','game_members','game_bomb_devices','game_organizers') then
   session:=(before_row->>'session_id')::uuid;
   if remove_record and resource='game_registrations' then
     update public.game_sessions set state=jsonb_set(state,'{players}',coalesce((select jsonb_agg(p) from jsonb_array_elements(coalesce(state->'players','[]')) p where p->>'id'<>'P-'||(before_row->>'user_id')),'[]')),
       state_version=state_version+1,updated_at=now() where id=session;
   else
     update public.game_sessions set state=state,state_version=state_version+1,updated_at=now() where id=session;
   end if;
 end if;
 -- Financial history and access entitlement are intentionally independent:
 -- correcting a receipt does not silently grant/revoke a subscription.
 insert into public.admin_audit(actor,action,subject,details) values(auth.uid(),case when remove_record then 'record_deleted' else 'record_updated' end,resource,
   jsonb_build_object('key',record_key,'fields',(select coalesce(jsonb_agg(key),'[]') from jsonb_object_keys(patch) key)));
 return coalesce(after_row,'{}'::jsonb);
end $$;

create or replace function public.admin_user_action(target_user uuid, action_name text, display_name text default '', confirmation text default '')
returns void language plpgsql security definer set search_path=public as $$
declare target auth.users%rowtype;
begin
 if not public.is_platform_admin() then raise exception 'Acesso administrativo negado'; end if;
 select * into target from auth.users where id=target_user for update;
 if target.id is null then raise exception 'Conta não encontrada'; end if;
 if action_name='rename' then
   if length(trim(display_name)) not between 2 and 120 then raise exception 'Nome deve ter de 2 a 120 caracteres'; end if;
   update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}')||jsonb_build_object('full_name',trim(display_name)),updated_at=now() where id=target_user;
 elsif action_name='delete' then
   if exists(select 1 from public.platform_admins where user_id=target_user) then raise exception 'Não é permitido apagar uma conta administradora'; end if;
   if confirmation is distinct from target.email or nullif(confirmation,'') is null then raise exception 'Digite o e-mail da conta para confirmar'; end if;
   -- Remove cached rosters as well as relational data, preserving the audit trail.
   delete from public.game_registrations where user_id=target_user;
   delete from public.game_bomb_devices where user_id=target_user;
   delete from public.app_payments where user_id=target_user or recorded_by=target_user;
   update public.game_sessions set state=jsonb_set(state,'{players}',coalesce((select jsonb_agg(p) from jsonb_array_elements(coalesce(state->'players','[]')) p where p->>'id'<>'P-'||target_user::text),'[]')),
      state_version=state_version+1,updated_at=now() where controller_id<>target_user and exists(select 1 from jsonb_array_elements(coalesce(state->'players','[]')) p where p->>'id'='P-'||target_user::text);
   update public.game_sessions set state=state,state_version=state_version+1,updated_at=now() where controller_id<>target_user;
   delete from auth.users where id=target_user;
 else raise exception 'Ação inválida'; end if;
 insert into public.admin_audit(actor,action,subject) values(auth.uid(),'user_'||action_name,target_user::text);
end $$;

-- Close the enrollment flag as well as the live state when archiving.
create or replace function public.admin_archive_game(target_game uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_platform_admin() then raise exception 'Acesso administrativo negado'; end if;
 update public.game_sessions set status='archived',registration_open=false,updated_at=now(),state=state||jsonb_build_object('running',false,'finished',true,'playerRegistrationOpen',false,'endedAt',extract(epoch from now())*1000),state_version=state_version+1 where id=target_game and status<>'archived';
 if not found then raise exception 'Jogo não encontrado ou já arquivado'; end if;
 insert into public.admin_audit(actor,action,subject) values(auth.uid(),'game_archived',target_game::text);
end $$;

revoke all on function public.admin_resource_spec(text),public.admin_data_list(text,int,text),public.admin_data_write(text,jsonb,jsonb,boolean,jsonb,text),public.admin_user_action(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.admin_data_list(text,int,text),public.admin_data_write(text,jsonb,jsonb,boolean,jsonb,text),public.admin_user_action(uuid,text,text,text) to authenticated;
commit;
