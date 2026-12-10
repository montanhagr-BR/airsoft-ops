-- 016: contatos dos jogadores ficam somente em game_registrations.
--
-- Antes desta migração, registration_roster_guard copiava email, telefone e contato
-- de emergência de cada inscrição para game_sessions.state.players. Como o estado da
-- sala pode ser lido por todos os membros (jogadores e artefatos), qualquer jogador
-- conseguia ver os contatos de todos os outros. O Controle agora busca esses dados
-- direto em game_registrations, cuja política já restringe a leitura ao próprio
-- jogador e aos organizadores.
begin;

create or replace function public.registration_roster_guard()
returns trigger language plpgsql security definer set search_path=public as $$
declare roster jsonb; r record; existing jsonb;
begin
 -- Jogadores sem inscrição (cadastro legado) também perdem os campos de contato.
 select coalesce(jsonb_agg(player - 'email' - 'phone' - 'emergencyName' - 'emergencyPhone'),'[]'::jsonb) into roster
 from jsonb_array_elements(coalesce(new.state->'players','[]'::jsonb)) player
 where not exists(select 1 from public.game_registrations gr where gr.session_id=new.id and player->>'id'='P-'||gr.user_id::text);
 for r in select * from public.game_registrations where session_id=new.id and status<>'rejected' loop
  select player into existing from jsonb_array_elements(coalesce(new.state->'players','[]'::jsonb)) player where player->>'id'='P-'||r.user_id::text limit 1;
  roster:=roster||jsonb_build_array(
   (coalesce(existing,'{}'::jsonb) - 'email' - 'phone' - 'emergencyName' - 'emergencyPhone')
   ||jsonb_build_object('id','P-'||r.user_id::text,'registrationId',r.id,'name',r.name,'organization',r.organization,
     'status',r.status,'team',r.team,'requestedTeam',r.requested_team,'requestedAt',extract(epoch from r.created_at)*1000));
 end loop;
 new.state:=jsonb_set(new.state,'{players}',roster); return new;
end; $$;

-- Remove os contatos já gravados em todas as salas (o gatilho acima limpa a lista).
update public.game_sessions set state=state, state_version=state_version+1, updated_at=now() where status<>'archived';
update public.game_sessions set state=state where status='archived';

-- Limita o tamanho de cada evento enviado pelos aparelhos (evita abuso do canal).
do $$ begin
 alter table public.game_events add constraint game_events_payload_size check (pg_column_size(payload) < 262144) not valid;
exception when duplicate_object then null; end $$;

-- Corrige o acento da mensagem de assinatura (estava "necessÃ¡ria" na migração 014).
create or replace function public.require_app_access() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is not null and not coalesce((public.my_app_access()->>'allowed')::boolean,false) then raise exception 'Seu teste de 7 dias terminou. Assinatura mensal necessária.'; end if;
 return new;
end $$;
revoke all on function public.require_app_access() from public;

commit;
