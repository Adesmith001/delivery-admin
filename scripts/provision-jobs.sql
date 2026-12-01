-- Run once in Supabase SQL editor after creating Vault secrets
-- delivery_project_url and delivery_jobs_secret. Keep secret values out of Git.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
select cron.schedule(
 'delivery-jobs',
 '* * * * *',
 $job$
 select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='delivery_project_url') || '/functions/v1/jobs',
  headers := jsonb_build_object(
   'Content-Type','application/json',
   'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='delivery_jobs_secret')
  ),
  body := '{}'::jsonb,
  timeout_milliseconds := 10000
 );
 $job$
);
