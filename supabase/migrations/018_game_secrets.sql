-- 018: senhas do jogo fora do estado da sala.
--
-- Antes, armCode, defuseCode, dataDecryptCode, terminalCaptureCode, terminalValidationCode
-- e as senhas de cada bomba ficavam em game_sessions.state, que todos os aparelhos leem.
-- Agora um gatilho guarda os valores reais em game_secrets (somente o Controle lê) e deixa
-- no estado apenas uma etiqueta: '§armCode', '§b:<id>:defuseCode' etc.
--   * O artefato confere a senha digitada com check_game_secret (com limite de tentativas).
--   * A senha entregue a um time fica em game_team_codes; cada jogador lê só a do seu time
--     com my_team_code. No estado, ctKnownCode/terroristKnownCode viram a etiqueta da senha
--     correspondente (ou '••••'), o que mantém as comparações das telas funcionando.
begin;

create table if not exists public.game_secrets (
  session_id uuid primary key references public.game_sessions(id) on delete cascade deferrable initially deferred,
  secrets jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.game_team_codes (
  session_id uuid not null references public.game_sessions(id) on delete cascade deferrable initially deferred,
  team text not null check (team in ('ct','terrorist')),
  code text not null,
  updated_at timestamptz not null default now(),
  primary key (session_id, team)
);
create table if not exists public.game_secret_attempts (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  user_id uuid not null,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists game_secret_attempts_recent_idx on public.game_secret_attempts(session_id,user_id,created_at desc);

alter table public.game_secrets enable row level security;
alter table public.game_team_codes enable row level security;
alter table public.game_secret_attempts enable row level security;
revoke all on public.game_secrets, public.game_team_codes, public.game_secret_attempts from anon, authenticated;
grant select on public.game_secrets to authenticated;
drop policy if exists "controller reads secrets" on public.game_secrets;
create policy "controller reads secrets" on public.game_secrets for select to authenticated
using (exists(select 1 from public.game_sessions gs where gs.id=session_id and gs.controller_id=auth.uid()));

-- A plain value (not empty, not '----', not already a tag) must be moved to the vault.
create or replace function public.is_plain_secret(value jsonb) returns boolean language sql immutable as $$
 select value is not null and jsonb_typeof(value)='string' and value#>>'{}' not in ('','----','••••') and left(value#>>'{}',1)<>'§'
$$;

create or replace function public.game_secret_guard() returns trigger
language plpgsql security definer set search_path=public as $$
declare
 names text[] := array['terminalValidationCode','terminalCaptureCode','defuseCode','armCode','dataDecryptCode'];
 n text; vault jsonb; bombs jsonb := '[]'::jsonb; bomb jsonb; k text; known text; team_name text; tag text;
begin
 if new.state is null or jsonb_typeof(new.state)<>'object' then return new; end if;
 select secrets into vault from public.game_secrets where session_id=new.id;
 vault := coalesce(vault,'{}'::jsonb);
 foreach n in array names loop
  if public.is_plain_secret(new.state->n) then
   vault := vault || jsonb_build_object(n, new.state->>n);
   new.state := jsonb_set(new.state, array[n], to_jsonb('§'||n));
  end if;
 end loop;
 if jsonb_typeof(new.state->'bombSequence')='array' then
  for bomb in select value from jsonb_array_elements(new.state->'bombSequence') loop
   foreach k in array array['armCode','defuseCode'] loop
    if public.is_plain_secret(bomb->k) then
     vault := vault || jsonb_build_object('b:'||coalesce(bomb->>'id','')||':'||k, bomb->>k);
     bomb := jsonb_set(bomb, array[k], to_jsonb('§b:'||coalesce(bomb->>'id','')||':'||k));
    end if;
   end loop;
   bombs := bombs || jsonb_build_array(bomb);
  end loop;
  new.state := jsonb_set(new.state,'{bombSequence}',bombs);
 end if;
 -- Codes delivered to a team: real value goes to game_team_codes, state keeps only a tag.
 foreach team_name in array array['ct','terrorist'] loop
  k := case team_name when 'ct' then 'ctKnownCode' else 'terroristKnownCode' end;
  if public.is_plain_secret(new.state->k) then
   known := new.state->>k; tag := '••••';
   foreach n in array names loop
    if vault->>n = known then tag := '§'||n; exit; end if;
   end loop;
   insert into public.game_team_codes(session_id,team,code) values(new.id,team_name,known)
   on conflict(session_id,team) do update set code=excluded.code, updated_at=now();
   new.state := jsonb_set(new.state, array[k], to_jsonb(tag));
  elsif coalesce(new.state->>k,'----') in ('----','') then
   delete from public.game_team_codes where session_id=new.id and game_team_codes.team=team_name;
  end if;
 end loop;
 insert into public.game_secrets(session_id,secrets) values(new.id,vault)
 on conflict(session_id) do update set secrets=excluded.secrets, updated_at=now();
 return new;
end $$;
revoke all on function public.game_secret_guard() from public;
-- "zz" keeps this guard after the other BEFORE triggers (they fire in name order).
drop trigger if exists zz_game_secret_guard on public.game_sessions;
create trigger zz_game_secret_guard before insert or update of state on public.game_sessions
for each row execute function public.game_secret_guard();

-- Artifact (approved bomb device) or Controle checks a typed code without ever seeing it.
create or replace function public.check_game_secret(target_session uuid, secret_name text, attempt text)
returns boolean language plpgsql security definer set search_path=public as $$
declare s public.game_sessions; expected text; matched boolean; failures int;
begin
 if auth.uid() is null then raise exception 'Entre com sua conta'; end if;
 if secret_name not in ('armCode','defuseCode','dataDecryptCode','terminalCaptureCode','terminalValidationCode') then raise exception 'Senha inválida'; end if;
 select * into s from public.game_sessions where id=target_session;
 if not found then raise exception 'Sala não encontrada'; end if;
 if s.controller_id<>auth.uid() and not exists(
   select 1 from public.game_bomb_devices d
   where d.session_id=target_session and d.user_id=auth.uid() and d.status='approved') then
  raise exception 'Somente o artefato aprovado pode conferir senhas';
 end if;
 select count(*) into failures from public.game_secret_attempts
 where session_id=target_session and user_id=auth.uid() and not game_secret_attempts.ok and created_at>now()-interval '1 minute';
 if failures>=12 then raise exception 'Muitas tentativas erradas. Aguarde um minuto.'; end if;
 select secrets->>secret_name into expected from public.game_secrets where session_id=target_session;
 matched := expected is not null and attempt is not null and expected = left(attempt,64);
 insert into public.game_secret_attempts(session_id,user_id,ok) values(target_session,auth.uid(),matched);
 return matched;
end $$;

-- A player reads only the code delivered to their own team.
create or replace function public.my_team_code(target_session uuid)
returns text language plpgsql security definer set search_path=public as $$
declare s public.game_sessions; my_team text; result text;
begin
 if auth.uid() is null then return null; end if;
 select * into s from public.game_sessions where id=target_session;
 if not found then return null; end if;
 select p->>'team' into my_team from jsonb_array_elements(coalesce(s.state->'players','[]'::jsonb)) p
 where p->>'id'='P-'||auth.uid()::text and p->>'status'='approved' limit 1;
 if my_team is null then return null; end if;
 select code into result from public.game_team_codes where session_id=target_session and team=my_team;
 return result;
end $$;

revoke all on function public.check_game_secret(uuid,text,text), public.my_team_code(uuid) from public, anon;
grant execute on function public.check_game_secret(uuid,text,text), public.my_team_code(uuid) to authenticated;

-- Move the codes already stored in existing rooms (the trigger does the work).
update public.game_sessions set state=state;

commit;
