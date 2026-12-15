-- 021: assinatura pela Google Play (Play Billing).
-- O app compra pela Play; a Edge Function verify-play-purchase confere a compra na API do Google
-- e chama apply_play_purchase (só o service_role pode). O acesso vale até play_until.
begin;

alter table public.app_subscriptions add column if not exists play_until timestamptz;
alter table public.app_subscriptions add column if not exists play_state text not null default '';

-- Cada compra (token) pertence a uma conta só: impede reaproveitar o token em outra conta.
create table if not exists public.play_purchases (
  purchase_token text primary key check (char_length(purchase_token) between 10 and 4096),
  user_id uuid references auth.users(id) on delete cascade,
  product_id text not null,
  state text not null,
  expiry_time timestamptz,
  linked_purchase_token text,
  acknowledged boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.play_purchases enable row level security;
revoke all on public.play_purchases from anon, authenticated;

create or replace function public.apply_play_purchase(target_user uuid, token text, product text, purchase_state text,
  expiry timestamptz, linked_token text default null, is_acknowledged boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare owner_id uuid; best timestamptz; best_state text;
begin
  if target_user is null or not exists (select 1 from auth.users where id = target_user and not is_anonymous) then
    raise exception 'Usuário inválido';
  end if;
  select user_id into owner_id from public.play_purchases where purchase_token = token;
  if owner_id is not null and owner_id <> target_user then raise exception 'Esta compra pertence a outra conta'; end if;

  insert into public.play_purchases(purchase_token, user_id, product_id, state, expiry_time, linked_purchase_token, acknowledged, updated_at)
  values (token, target_user, product, purchase_state, expiry, linked_token, coalesce(is_acknowledged, false), now())
  on conflict (purchase_token) do update set product_id = excluded.product_id, state = excluded.state,
    expiry_time = excluded.expiry_time, linked_purchase_token = excluded.linked_purchase_token,
    acknowledged = public.play_purchases.acknowledged or excluded.acknowledged, updated_at = now();

  -- Troca de plano / reassinatura: o token antigo deixa de valer.
  if linked_token is not null then
    update public.play_purchases set state = 'SUBSCRIPTION_STATE_REPLACED', updated_at = now()
     where purchase_token = linked_token and user_id = target_user;
  end if;

  -- Vale a compra que dá acesso por mais tempo. Cancelada ainda vale até o fim do período pago;
  -- reembolsada/revogada (EXPIRED antes da hora) deixa de valer.
  select expiry_time, state into best, best_state from public.play_purchases
   where user_id = target_user
     and state in ('SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED')
   order by expiry_time desc nulls last limit 1;

  insert into public.app_subscriptions(user_id) values (target_user) on conflict (user_id) do nothing;
  update public.app_subscriptions set play_until = best, play_state = coalesce(best_state, purchase_state), updated_at = now()
   where user_id = target_user;
  return jsonb_build_object('play_until', best, 'active', coalesce(best > now(), false));
end $$;
revoke all on function public.apply_play_purchase(uuid, text, text, text, timestamptz, text, boolean) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.apply_play_purchase(uuid, text, text, text, timestamptz, text, boolean) to service_role;
  end if;
end $$;

create or replace function public.my_app_access() returns jsonb language plpgsql security definer set search_path=public as $$
declare trial public.app_trials; sub public.app_subscriptions; allowed boolean; courtesy boolean; play boolean;
begin
 if auth.uid() is null then raise exception 'Entre com sua conta'; end if;
 insert into public.app_trials(user_id) values(auth.uid()) on conflict do nothing;
 select * into trial from public.app_trials where user_id=auth.uid();
 select * into sub from public.app_subscriptions where user_id=auth.uid();
 courtesy := coalesce(sub.courtesy_forever,false) or coalesce(sub.courtesy_until>=current_date,false);
 play := coalesce(sub.play_until>now(),false);
 allowed := public.is_platform_admin() or trial.expires_at>now() or coalesce(sub.paid_until>=current_date,false) or courtesy or play;
 return jsonb_build_object('allowed',coalesce(allowed,false),'admin',public.is_platform_admin(),'trial_expires_at',trial.expires_at,
   'paid_until',sub.paid_until,'courtesy',courtesy,'courtesy_until',sub.courtesy_until,
   'play_active',play,'play_until',sub.play_until,
   'monthly_price',coalesce((select monthly_price from public.pix_settings p join public.platform_admins a on a.user_id=p.user_id limit 1),30));
end $$;

create or replace function public.owner_accounts(search_term text default '', page_number int default 0)
returns jsonb language plpgsql security definer set search_path=public as $$
declare term text := '%'||left(coalesce(search_term,''),100)||'%';
begin
 if not public.is_platform_admin() then raise exception 'Acesso administrativo negado'; end if;
 return jsonb_build_object(
  'total_users',(select count(*) from auth.users where not is_anonymous),
  'paying',(select count(*) from public.app_subscriptions where paid_until>=current_date or play_until>now()),
  'courtesy',(select count(*) from public.app_subscriptions where courtesy_forever or courtesy_until>=current_date),
  'revenue_month',(select coalesce(sum(amount),0) from public.app_payments where created_at>=date_trunc('month',now())),
  'users',coalesce((select jsonb_agg(r) from (
   select u.id,u.email,coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name','') as name,u.created_at,u.last_sign_in_at,
     t.expires_at as trial_expires_at,s.paid_until,s.play_until,coalesce(s.courtesy_forever,false) as courtesy_forever,s.courtesy_until,coalesce(s.courtesy_note,'') as courtesy_note,
     exists(select 1 from public.platform_admins a where a.user_id=u.id) as is_admin,
     (select count(*) from public.game_sessions g where g.controller_id=u.id) as games,
     case
      when exists(select 1 from public.platform_admins a where a.user_id=u.id) then 'admin'
      when coalesce(s.courtesy_forever,false) or s.courtesy_until>=current_date then 'courtesy'
      when s.play_until>now() then 'play'
      when s.paid_until>=current_date then 'paid'
      when t.expires_at>now() or t.expires_at is null then 'trial'
      else 'expired' end as status
   from auth.users u left join public.app_subscriptions s on s.user_id=u.id left join public.app_trials t on t.user_id=u.id
   where not u.is_anonymous and (coalesce(u.email,'') ilike term or coalesce(u.raw_user_meta_data->>'full_name','') ilike term)
   order by u.created_at desc limit 50 offset greatest(coalesce(page_number,0),0)*50) r),'[]'::jsonb));
end $$;

commit;
