create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  base_name text := coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1));
  candidate text := base_name;
  failed_constraint text;
  failed_table text;
  failed_schema text;
begin
  -- Original name, five short suffixes, then one id-based fallback.
  for attempt in 0..6 loop
    begin
      insert into public.profiles (id, username, display_name)
      values (
        new.id,
        candidate,
        coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1))
      )
      on conflict (id) do nothing;
      return new;
    exception when unique_violation then
      get stacked diagnostics failed_constraint = constraint_name,
        failed_table = table_name, failed_schema = schema_name;
      if failed_schema is distinct from 'public'
         or failed_table is distinct from 'profiles'
         or failed_constraint is distinct from 'profiles_username_key' or attempt = 6 then
        raise;
      end if;
      candidate := case when attempt = 5 then 'user_' || replace(new.id::text, '-', '')
                        else base_name || '_' || left(gen_random_uuid()::text, 4) end;
    end;
  end loop;
end $$;

-- Signups invoke the trigger through auth.users. Clients need no direct execute grant.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
