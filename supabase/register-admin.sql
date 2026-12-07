-- Run in SQL Editor after creating the single confirmed password user.
do $$
declare candidate uuid;
begin
  select id into strict candidate from auth.users;
  if not exists (select 1 from auth.users where id = candidate and email_confirmed_at is not null
                 and encrypted_password is not null and encrypted_password <> '' and not is_anonymous)
  then raise exception 'Create and confirm the designated email/password admin first'; end if;
  insert into csa_private.administrator (user_id) values (candidate) on conflict (user_id) do nothing;
end $$;
