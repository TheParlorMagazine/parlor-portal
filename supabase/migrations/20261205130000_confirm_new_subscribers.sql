begin;

-- Keep the existing Auth INSERT trigger and member defaults. Password
-- signups arrive unconfirmed; Google and confirmed admin imports can
-- provision immediately when Auth has already verified the email.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_email text := lower(btrim(new.email));
begin
  if new.email_confirmed_at is null or nullif(normalized_email, '') is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(normalized_email, 0));
  if exists (
    select 1 from public.members
    where lower(btrim(email)) = normalized_email and id <> new.id
  ) then
    return new;
  end if;

  insert into public.members (id, email, full_name, plan, joined_at, newsletter_subscribed)
  values (
    new.id,
    normalized_email,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    'free',
    now(),
    true
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger provision_confirmed_member
after update of email_confirmed_at on auth.users
for each row
when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
execute function public.handle_new_user();

commit;
