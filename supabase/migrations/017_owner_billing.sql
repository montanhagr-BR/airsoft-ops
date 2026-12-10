-- 017: painel do dono — cortesia, chave Pix e taxa de inscrição dos eventos.
begin;

-- Cortesia (anuência): acesso liberado sem pagamento, com ou sem prazo.
alter table public.app_subscriptions add column if not exists courtesy_forever boolean not null default false;
alter table public.app_subscriptions add column if not exists courtesy_until date;
alter table public.app_subscriptions add column if not exists courtesy_note text not null default '';

-- Chave Pix de quem cobra (o dono para assinaturas; cada organizador para seus eventos).
create table if not exists public.pix_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pix_key text not null check (char_length(pix_key) between 3 and 77),
  receiver_name text not null check (char_length(receiver_name) between 2 and 25),
  city text not null check (char_length(city) between 2 and 15),
  monthly_price numeric(10,2) not null default 30 check (monthly_price > 0),
  updated_at timestamptz not null default now()
);
alter table public.pix_settings enable row level security;
revoke all on public.pix_settings from anon, authenticated;
grant select on public.pix_settings to authenticated;
drop policy if exists "own pix settings" on public.pix_settings;
create policy "own pix settings" on public.pix_settings for select to authenticated using (user_id=auth.uid());

-- Taxa de inscrição por evento e situação de pagamento de cada jogador.
alter table public.game_sessions add column if not exists registration_fee numeric(10,2) not null default 0 check (registration_fee >= 0);
alter table public.game_registrations add column if not exists fee_status text not null default 'none' check (fee_status in ('none','pending','paid','waived'));
alter table public.game_registrations add column if not exists fee_amount numeric(10,2);
alter table public.game_registrations add column if not exists fee_note text not null default '';
alter table public.game_registrations add column if not exists fee_updated_at timestamptz;

create or replace function public.my_app_access() returns jsonb language plpgsql security definer set search_path=public as $$
declare trial public.app_trials; sub public.app_subscriptions; allowed boolean; courtesy boolean;
begin
 if auth.uid() is null then raise exception 'Entre com sua conta'; end if;
 insert into public.app_trials(user_id) values(auth.uid()) on conflict do nothing;
 select * into trial from public.app_trials where user_id=auth.uid();
 select * into sub from public.app_subscriptions where user_id=auth.uid();
 courtesy := coalesce(sub.courtesy_forever,false) or coalesce(sub.courtesy_until>=current_date,false);
 allowed := public.is_platform_admin() or trial.expires_at>now() or coalesce(sub.paid_until>=current_date,false) or courtesy;
 return jsonb_build_object('allowed',coalesce(allowed,false),'admin',public.is_platform_admin(),'trial_expires_at',trial.expires_at,
   'paid_until',sub.paid_until,'courtesy',courtesy,'courtesy_until',sub.courtesy_until,
   'monthly_price',coalesce((select monthly_price from public.pix_settings p join public.platform_admins a on a.user_id=p.user_id limit 1),30));
end $$;

create or replace function public.save_pix_settings(key text, receiver text, receiver_city text, price numeric default 30)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Entre com sua conta'; end if;
 insert into public.pix_settings(user_id,pix_key,receiver_name,city,monthly_price)
 values(auth.uid(),trim(key),trim(receiver),trim(receiver_city),coalesce(price,30))
 on conflict(user_id) do update set pix_key=excluded.pix_key,receiver_name=excluded.receiver_name,city=excluded.city,monthly_price=excluded.monthly_price,updated_at=now();
end $$;

-- Account list for the owner, with a single readable status.
create or replace function public.owner_accounts(search_term text default '', page_number int default 0)
returns jsonb language plpgsql security definer set search_path=public as $$
declare term text := '%'||left(coalesce(search_term,''),100)||'%';
begin
 if not public.is_platform_admin() then raise exception 'Acesso administrativo negado'; end if;
 return jsonb_build_object(
  'total_users',(select count(*) from auth.users where not is_anonymous),
  'paying',(select count(*) from public.app_subscriptions where paid_until>=current_date),
  'courtesy',(select count(*) from public.app_subscriptions where courtesy_forever or courtesy_until>=current_date),
  'revenue_month',(select coalesce(sum(amount),0) from public.app_payments where created_at>=date_trunc('month',now())),
  'users',coalesce((select jsonb_agg(r) from (
   select u.id,u.email,coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name','') as name,u.created_at,u.last_sign_in_at,
     t.expires_at as trial_expires_at,s.paid_until,coalesce(s.courtesy_forever,false) as courtesy_forever,s.courtesy_until,coalesce(s.courtesy_note,'') as courtesy_note,
     exists(select 1 from public.platform_admins a where a.user_id=u.id) as is_admin,
     (select count(*) from public.game_sessions g where g.controller_id=u.id) as games,
     case
      when exists(select 1 from public.platform_admins a where a.user_id=u.id) then 'admin'
      when coalesce(s.courtesy_forever,false) or s.courtesy_until>=current_date then 'courtesy'
      when s.paid_until>=current_date then 'paid'
      when t.expires_at>now() or t.expires_at is null then 'trial'
      else 'expired' end as status
   from auth.users u left join public.app_subscriptions s on s.user_id=u.id left join public.app_trials t on t.user_id=u.id
   where not u.is_anonymous and (coalesce(u.email,'') ilike term or coalesce(u.raw_user_meta_data->>'full_name','') ilike term)
   order by u.created_at desc limit 50 offset greatest(coalesce(page_number,0),0)*50) r),'[]'::jsonb));
end $$;

create or replace function public.owner_set_courtesy(target_user uuid, forever boolean, valid_until date default null, note text default '', remove_courtesy boolean default false)
returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_platform_admin() then raise exception 'Acesso administrativo negado'; end if;
 if not exists(select 1 from auth.users where id=target_user and not is_anonymous) then raise exception 'Usuário inválido'; end if;
 if not remove_courtesy and not coalesce(forever,false) and (valid_until is null or valid_until<current_date) then raise exception 'Informe uma data futura ou marque sem prazo'; end if;
 insert into public.app_subscriptions(user_id) values(target_user) on conflict(user_id) do nothing;
 update public.app_subscriptions set
   courtesy_forever = case when remove_courtesy then false else coalesce(forever,false) end,
   courtesy_until = case when remove_courtesy or coalesce(forever,false) then null else valid_until end,
   courtesy_note = case when remove_courtesy then '' else left(coalesce(note,''),300) end,
   updated_at=now()
 where user_id=target_user;
 insert into public.admin_audit(actor,action,subject,details) values(auth.uid(), case when remove_courtesy then 'courtesy_removed' else 'courtesy_granted' end, target_user::text,
   jsonb_build_object('forever',forever,'until',valid_until,'note',left(coalesce(note,''),300)));
end $$;

-- Events organized by the caller, with fee and payment counts.
create or replace function public.organizer_events()
returns jsonb language sql security definer set search_path=public as $$
 select coalesce(jsonb_agg(r order by r.created_at desc),'[]'::jsonb) from (
  select g.id,g.join_code,g.status,g.created_at,coalesce(g.state->>'operationName','Operação') as name,g.registration_fee,
   (select count(*) from public.game_registrations r where r.session_id=g.id and r.status<>'rejected') as players,
   (select count(*) from public.game_registrations r where r.session_id=g.id and r.fee_status='paid') as paid,
   (select count(*) from public.game_registrations r where r.session_id=g.id and r.fee_status='pending') as pending,
   (select count(*) from public.game_registrations r where r.session_id=g.id and r.fee_status='waived') as waived
  from public.game_sessions g where g.status<>'archived' and public.is_registration_organizer(g.id)) r
$$;

create or replace function public.organizer_event_players(target_session uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
begin
 if not public.is_registration_organizer(target_session) then raise exception 'Somente o organizador vê os jogadores deste evento'; end if;
 return coalesce((select jsonb_agg(r order by r.name) from (
  select id,name,organization,email,phone,status,team,fee_status,coalesce(fee_amount,(select registration_fee from public.game_sessions where id=target_session)) as fee_amount,fee_note,fee_updated_at
  from public.game_registrations where session_id=target_session and status<>'rejected') r),'[]'::jsonb);
end $$;

create or replace function public.set_event_fee(target_session uuid, amount numeric)
returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_registration_organizer(target_session) then raise exception 'Somente o organizador define a taxa'; end if;
 if amount is null or amount<0 or amount>10000 then raise exception 'Valor inválido'; end if;
 update public.game_sessions set registration_fee=amount where id=target_session;
 if amount>0 then
  update public.game_registrations set fee_status='pending',fee_amount=amount,fee_updated_at=now() where session_id=target_session and fee_status='none';
  update public.game_registrations set fee_amount=amount where session_id=target_session and fee_status='pending';
 else
  update public.game_registrations set fee_status='none',fee_amount=null,fee_updated_at=now() where session_id=target_session and fee_status='pending';
 end if;
end $$;

create or replace function public.set_registration_fee(registration_id uuid, new_status text, note text default '')
returns void language plpgsql security definer set search_path=public as $$
declare target uuid;
begin
 select session_id into target from public.game_registrations where id=registration_id;
 if target is null or not public.is_registration_organizer(target) then raise exception 'Somente o organizador altera o pagamento'; end if;
 if new_status not in ('none','pending','paid','waived') then raise exception 'Situação inválida'; end if;
 update public.game_registrations set fee_status=new_status,fee_note=left(coalesce(note,''),300),fee_updated_at=now(),
   fee_amount=coalesce(fee_amount,(select nullif(registration_fee,0) from public.game_sessions where id=target))
 where id=registration_id;
end $$;

-- New registrations inherit the event fee as pending.
create or replace function public.registration_fee_default() returns trigger language plpgsql security definer set search_path=public as $$
declare fee numeric;
begin
 select registration_fee into fee from public.game_sessions where id=new.session_id;
 if coalesce(fee,0)>0 and new.fee_status='none' then new.fee_status:='pending'; new.fee_amount:=fee; new.fee_updated_at:=now(); end if;
 return new;
end $$;
drop trigger if exists registration_fee_default on public.game_registrations;
create trigger registration_fee_default before insert on public.game_registrations for each row execute function public.registration_fee_default();

revoke all on function public.save_pix_settings(text,text,text,numeric), public.owner_accounts(text,int), public.owner_set_courtesy(uuid,boolean,date,text,boolean),
 public.organizer_events(), public.organizer_event_players(uuid), public.set_event_fee(uuid,numeric), public.set_registration_fee(uuid,text,text) from public, anon;
grant execute on function public.save_pix_settings(text,text,text,numeric), public.owner_accounts(text,int), public.owner_set_courtesy(uuid,boolean,date,text,boolean),
 public.organizer_events(), public.organizer_event_players(uuid), public.set_event_fee(uuid,numeric), public.set_registration_fee(uuid,text,text) to authenticated;
commit;
