create function public.dispatch_orders() returns integer language plpgsql security definer set search_path=public as $$
declare o orders; rid uuid; count_sent integer:=0;
begin
 perform pg_advisory_xact_lock(701103);
 update offers set status='expired' where status='pending' and expires_at<=now();
 for o in select * from orders where status='ready' and rider_id is null and not exists(select 1 from offers where order_id=orders.id and status='pending') order by created_at for update skip locked loop
   select r.id into rid from riders r join profiles p on p.id=r.id join rider_locations l on l.rider_id=r.id
   where r.available and p.active and p.role='rider' and l.recorded_at>now()-interval '2 minutes' and l.accuracy<=100
   and not exists(select 1 from orders x where x.rider_id=r.id and x.status in ('placed','preparing','ready','picked_up'))
   and not exists(select 1 from offers f where f.rider_id=r.id and (f.status='pending' or f.order_id=o.id))
   order by distance_m(l.lat,l.lng,(select pickup_lat from settings where id='store'),(select pickup_lng from settings where id='store')),r.id limit 1 for update of r skip locked;
   if rid is not null then
     insert into offers(order_id,rider_id) values(o.id,rid);
     insert into notification_outbox(user_id,title,body,order_id) values(rid,'Delivery offer','A delivery is ready. Accept within 60 seconds.',o.id);
     count_sent:=count_sent+1;
   end if;
 end loop;
 return count_sent;
end $$;

revoke execute on function dispatch_orders() from public;
grant execute on function dispatch_orders() to service_role;

