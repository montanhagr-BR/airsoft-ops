-- 019: imagem do campo (foto de drone ou croqui) usada no mapa tático.
-- Bucket público para leitura (os celulares baixam a imagem); só o Controle da sala envia ou apaga.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('field-images', 'field-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "controller uploads field image" on storage.objects;
create policy "controller uploads field image" on storage.objects for insert to authenticated
with check (bucket_id = 'field-images' and exists (
  select 1 from public.game_sessions g where g.id::text = (storage.foldername(name))[1] and g.controller_id = auth.uid()));

drop policy if exists "controller removes field image" on storage.objects;
create policy "controller removes field image" on storage.objects for delete to authenticated
using (bucket_id = 'field-images' and exists (
  select 1 from public.game_sessions g where g.id::text = (storage.foldername(name))[1] and g.controller_id = auth.uid()));
