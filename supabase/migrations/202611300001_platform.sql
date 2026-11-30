create extension if not exists pgcrypto;
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 name text not null default '', phone text not null default '',
 role text not null default 'customer' check(role in ('customer','rider','dispatcher','manager')),
 active boolean not null default true
);
create function public.handle_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,name) values(new.id,coalesce(new.raw_user_meta_data->>'name','')); return new; end $$;
create trigger on_user_created after insert on auth.users for each row execute function public.handle_user();
create function public.is_staff() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from profiles where id=auth.uid() and active and role in ('dispatcher','manager')) $$;
create function public.is_manager() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from profiles where id=auth.uid() and active and role='manager') $$;
create function public.require_user() returns uuid language plpgsql stable security definer set search_path=public as $$
begin if not exists(select 1 from profiles where id=auth.uid() and active) then raise exception 'Account unavailable'; end if; return auth.uid(); end $$;
create table public.categories(id uuid primary key default gen_random_uuid(), name text not null, department text not null check(department in ('restaurant','supermarket')), active boolean not null default true);
create table public.products(id text primary key, category_id uuid references categories, department text not null check(department in ('restaurant','supermarket')), name text not null, description text not null default '', price_kobo integer not null check(price_kobo>0), stock integer not null default 0 check(stock>=0), active boolean not null default true, image_url text not null default '');
create table public.modifiers(id uuid primary key default gen_random_uuid(), product_id text not null references products, name text not null, price_kobo integer not null check(price_kobo>=0), active boolean not null default true);
create table public.zones(id uuid primary key default gen_random_uuid(), name text not null, lat double precision not null check(lat between -90 and 90), lng double precision not null check(lng between -180 and 180), radius_m integer not null check(radius_m>0), fee_kobo integer not null check(fee_kobo>=0), active boolean not null default true);
create table public.addresses(id uuid primary key default gen_random_uuid(), customer_id uuid not null default auth.uid() references profiles, name text not null, phone text not null, address text not null check(length(address)>=8), lat double precision not null check(lat between -90 and 90), lng double precision not null check(lng between -180 and 180));
create table public.orders(id uuid primary key default gen_random_uuid(), customer_id uuid not null references profiles, request_id uuid not null, status text not null check(status in ('awaiting_payment','placed','preparing','ready','picked_up','delivered','cancelled','payment_exception','delivery_exception')), payment_method text not null check(payment_method in ('cash','bachs')), payment_status text not null default 'pending', subtotal_kobo integer not null, fee_kobo integer not null, total_kobo integer not null, address jsonb not null, rider_id uuid references profiles, pin text not null, pin_attempts integer not null default 0, reserved_until timestamptz, stock_released boolean not null default false, cash_collected boolean not null default false, cash_reconciled boolean not null default false, exception_reason text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(customer_id,request_id));
alter table public.orders drop column pin;
create table public.order_secrets(order_id uuid primary key references orders, pin text not null);
alter table public.order_secrets enable row level security;
create table public.order_items(id uuid primary key default gen_random_uuid(), order_id uuid not null references orders, product_id text not null references products, name text not null, quantity integer not null check(quantity between 1 and 99), unit_kobo integer not null, modifiers jsonb not null default '[]');
create table public.riders(id uuid primary key references profiles, available boolean not null default false, heartbeat_at timestamptz, created_at timestamptz not null default now());
create unique index one_active_delivery on orders(rider_id) where rider_id is not null and status in ('placed','preparing','ready','picked_up');
create table public.offers(id uuid primary key default gen_random_uuid(), order_id uuid not null references orders, rider_id uuid not null references riders, status text not null default 'pending' check(status in ('pending','accepted','declined','expired','cancelled')), expires_at timestamptz not null default now()+interval '60 seconds', created_at timestamptz not null default now());
create unique index one_offer_per_order on offers(order_id) where status='pending';
create unique index one_offer_per_rider on offers(rider_id) where status='pending';
create table public.rider_locations(rider_id uuid primary key references riders, lat double precision not null check(lat between -90 and 90), lng double precision not null check(lng between -180 and 180), accuracy double precision not null check(accuracy>=0), recorded_at timestamptz not null default now());
create table public.payments(order_id uuid primary key references orders, checkout_id text unique, checkout_url text, charge_id text unique, provider_status text, refund_id text unique, refund_status text, refund_reference uuid, updated_at timestamptz not null default now());
create table public.payment_events(id text primary key, event_type text not null, payload jsonb not null, processed_at timestamptz not null default now());
create table public.audit_events(id bigint generated always as identity primary key, actor_id uuid, entity_id text not null, action text not null, details jsonb not null default '{}', created_at timestamptz not null default now());
create table public.push_tokens(user_id uuid not null default auth.uid() references profiles, token text primary key, created_at timestamptz not null default now());
create table public.notification_outbox(id bigint generated always as identity primary key, user_id uuid not null references profiles, title text not null, body text not null, order_id uuid references orders, sent_at timestamptz, attempts integer not null default 0, created_at timestamptz not null default now());
create function public.distance_m(a double precision,b double precision,c double precision,d double precision) returns double precision language sql immutable as $$ select 6371000*2*asin(sqrt(least(1.0,power(sin(radians(c-a)/2),2)+cos(radians(a))*cos(radians(c))*power(sin(radians(d-b)/2),2)))) $$;
create function public.audit_change() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into audit_events(actor_id,entity_id,action,details) values(auth.uid(),coalesce(to_jsonb(new)->>'id',to_jsonb(old)->>'id',to_jsonb(new)->>'order_id',to_jsonb(old)->>'order_id'),tg_table_name||'.'||lower(tg_op),jsonb_build_object('before',to_jsonb(old),'after',to_jsonb(new))); return coalesce(new,old); end $$;
do $$ declare t text; begin foreach t in array array['categories','products','modifiers','zones','profiles','orders','payments'] loop execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_change()','audit_'||t,t); end loop; end $$;
do $$ declare t text; begin foreach t in array array['profiles','categories','products','modifiers','zones','addresses','orders','order_items','riders','offers','rider_locations','payments','payment_events','audit_events','push_tokens','notification_outbox'] loop execute format('alter table public.%I enable row level security',t); end loop; end $$;
create policy profile_read on profiles for select to authenticated using(id=auth.uid() or is_staff());
create policy catalog_read on products for select using(active or is_staff());
create policy category_read on categories for select using(active or is_staff());
create policy modifier_read on modifiers for select using(active or is_staff());
create policy zone_read on zones for select using(active or is_staff());
do $$ declare t text; begin foreach t in array array['products','categories','modifiers','zones'] loop execute format('create policy manager_write on %I for all to authenticated using(is_manager()) with check(is_manager())',t); end loop; end $$;
create policy address_own on addresses for all to authenticated using(customer_id=auth.uid() and require_user() is not null) with check(customer_id=auth.uid() and require_user() is not null);
create policy order_read on orders for select to authenticated using(customer_id=auth.uid() or is_staff() or rider_id=auth.uid());
create policy item_read on order_items for select to authenticated using(exists(select 1 from orders o where o.id=order_id));
create policy rider_read on riders for select to authenticated using(id=auth.uid() or is_staff());
create policy offer_read on offers for select to authenticated using(rider_id=auth.uid() or is_staff());
create policy location_staff on rider_locations for select to authenticated using(rider_id=auth.uid() or is_staff());
create policy payment_read on payments for select to authenticated using(exists(select 1 from orders o where o.id=order_id and (o.customer_id=auth.uid() or is_staff())));
create policy audit_read on audit_events for select to authenticated using(is_staff());
create policy token_own on push_tokens for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and require_user() is not null);
grant usage on schema public to anon,authenticated,service_role;
grant select on products,categories,modifiers,zones to anon,authenticated;
grant select on profiles,orders,order_items,riders,offers,rider_locations,payments,audit_events to authenticated;
grant insert,update,delete on products,categories,modifiers,zones,addresses,push_tokens to authenticated;
grant select on addresses,push_tokens to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

