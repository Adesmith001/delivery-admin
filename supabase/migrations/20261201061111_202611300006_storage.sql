insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('catalog','catalog',true,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy catalog_images_read on storage.objects for select using(bucket_id='catalog');
create policy catalog_images_insert on storage.objects for insert to authenticated with check(bucket_id='catalog' and public.is_manager());
create policy catalog_images_update on storage.objects for update to authenticated using(bucket_id='catalog' and public.is_manager()) with check(bucket_id='catalog' and public.is_manager());
create policy catalog_images_delete on storage.objects for delete to authenticated using(bucket_id='catalog' and public.is_manager());
