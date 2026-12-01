create table public.settings(id text primary key check(id='store'), name text not null default 'Store', pickup_address text not null, pickup_lat double precision not null check(pickup_lat between -90 and 90), pickup_lng double precision not null check(pickup_lng between -180 and 180), auto_dispatch boolean not null default true);
insert into settings(id,pickup_address,pickup_lat,pickup_lng) values('store','Lekki Phase 1',6.4474,3.4723);
alter table settings enable row level security;
create policy settings_read on settings for select using(true);
create policy settings_manage on settings for update to authenticated using(is_manager()) with check(is_manager());
grant select on settings to anon,authenticated;
grant update on settings to authenticated;
grant all on settings to service_role;
alter table notification_outbox add column claimed_until timestamptz;
create function public.claim_notifications() returns setof notification_outbox language sql security definer set search_path=public as $$
 update notification_outbox set claimed_until=now()+interval '2 minutes',attempts=attempts+1 where id in(select id from notification_outbox where sent_at is null and attempts<5 and (claimed_until is null or claimed_until<now()) order by id limit 50 for update skip locked) returning * $$;
create function public.order_visibility() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.role<>'rider' or not new.active then
   update offers set status='cancelled' where rider_id=new.id and status='pending';
 end if;
 return new;
end $$;
create trigger profile_deactivation after update on profiles for each row execute function order_visibility();
revoke execute on function claim_notifications(),order_visibility() from public;
grant execute on function claim_notifications() to service_role;
-- Realtime uses the same RLS policies. The secret PIN table is intentionally excluded.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 alter publication supabase_realtime add table orders,offers,rider_locations,products;
 end if;
end $$;
