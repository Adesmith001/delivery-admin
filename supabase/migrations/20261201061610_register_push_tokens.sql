create function public.register_push_token(p_token text) returns void language plpgsql security definer set search_path=public as $$
begin
 perform require_user();
 if p_token is null or p_token !~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,200}\]$' then raise exception 'Invalid Expo push token'; end if;
 insert into push_tokens(user_id,token) values(auth.uid(),p_token)
 on conflict(token) do update set user_id=excluded.user_id,created_at=now();
end $$;
revoke execute on function register_push_token(text) from public,anon,authenticated;
grant execute on function register_push_token(text) to authenticated,service_role;
