-- Exclusão da própria conta (exigência da Google Play para apps com criação de conta).
-- O usuário digita EXCLUIR para confirmar. Apaga inscrições, aparelhos, jogos que organizou
-- (em cascata) e a conta. Pagamentos registrados ficam sem o vínculo com a pessoa (registro contábil).
begin;

-- Pagamentos e aparelhos não podem impedir a exclusão da conta.
alter table public.app_payments alter column user_id drop not null;
alter table public.app_payments alter column recorded_by drop not null;
do $$
declare c record;
begin
  for c in
    select con.conname, rel.relname, att.attname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace ns on ns.oid = rel.relnamespace
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any(con.conkey)
    where con.contype = 'f' and ns.nspname = 'public'
      and con.confrelid = 'auth.users'::regclass
      and rel.relname in ('app_payments', 'game_bomb_devices')
  loop
    execute format('alter table public.%I drop constraint %I', c.relname, c.conname);
    execute format('alter table public.%I add constraint %I foreign key (%I) references auth.users(id) on delete set null',
      c.relname, c.conname, c.attname);
  end loop;
end $$;

create or replace function public.delete_my_account(confirmation text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Entre na sua conta para excluí-la'; end if;
  if upper(trim(coalesce(confirmation, ''))) <> 'EXCLUIR' then raise exception 'Digite EXCLUIR para confirmar'; end if;
  if exists (select 1 from public.platform_admins where user_id = me) then
    raise exception 'A conta do dono do app não pode ser excluída por aqui';
  end if;
  delete from public.game_registrations where user_id = me;
  delete from public.game_bomb_devices where user_id = me;
  -- Tira a pessoa das listas de jogadores guardadas no estado dos jogos de outros organizadores.
  update public.game_sessions
     set state = jsonb_set(state, '{players}', coalesce((
           select jsonb_agg(p) from jsonb_array_elements(coalesce(state->'players', '[]')) p
           where p->>'id' <> 'P-' || me::text), '[]')),
         state_version = state_version + 1, updated_at = now()
   where controller_id <> me
     and exists (select 1 from jsonb_array_elements(coalesce(state->'players', '[]')) p where p->>'id' = 'P-' || me::text);
  delete from auth.users where id = me;
end $$;

revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

commit;
