begin;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'sam@a.test'),
  ('00000000-0000-4000-8000-000000000002', 'sam@b.test');
select is(username, 'sam', 'unused name is unchanged') from public.profiles
  where id = '00000000-0000-4000-8000-000000000001';
select matches(username, '^sam_[0-9a-f]{4}$', 'second domain gets a distinct username') from public.profiles
  where id = '00000000-0000-4000-8000-000000000002';
select is(display_name, 'sam', 'display name does not acquire a suffix') from public.profiles
  where id = '00000000-0000-4000-8000-000000000002';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000003', 'different@c.test', '{"username":"sam","display_name":"Sam C"}');
select matches(username, '^sam_[0-9a-f]{4}$', 'metadata collision uses the requested base') from public.profiles
  where id = '00000000-0000-4000-8000-000000000003';
select is(display_name, 'Sam C', 'explicit display name survives') from public.profiles
  where id = '00000000-0000-4000-8000-000000000003';

-- Replay the trigger without tripping auth.users' own primary key.
create temporary table signup_replay (id uuid, email text, raw_user_meta_data jsonb);
create trigger replay after insert on signup_replay for each row execute function public.handle_new_user();
insert into signup_replay (id, email) values ('00000000-0000-4000-8000-000000000001', 'changed@a.test');
select is(username, 'sam', 'duplicate id leaves the profile unchanged') from public.profiles
  where id = '00000000-0000-4000-8000-000000000001';
select throws_ok($$insert into signup_replay (id, email) values (gen_random_uuid(), 'missing@a.test')$$,
  '23503', null, 'foreign key errors propagate');

-- Force every random candidate to collide without relying on the RNG.
create function pg_temp.force_collision() returns trigger language plpgsql as $$
begin
  if new.username = 'unrelated' then
    raise unique_violation using message = 'unrelated error';
  end if;
  if new.username ~ '^forced(_[0-9a-f]{4})?$' then
    new.username := 'sam';
  end if;
  return new;
end $$;
create trigger force_collision before insert on public.profiles for each row execute function pg_temp.force_collision();
insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000004', 'forced@a.test');
select is(username, 'user_00000000000040008000000000000004', 'bounded retries reach the id fallback')
  from public.profiles where id = '00000000-0000-4000-8000-000000000004';
select throws_ok($$insert into auth.users (id, email) values (gen_random_uuid(), 'unrelated@a.test')$$,
  '23505', 'unrelated error', 'a unique violation without constraint details propagates');
-- Occupy the last candidate too. A fallback collision must fail, never omit a profile.
insert into auth.users (id, email) values (gen_random_uuid(), 'user_00000000000040008000000000000005@a.test');
select throws_ok($$insert into auth.users (id, email)
  values ('00000000-0000-4000-8000-000000000005', 'forced@b.test')$$,
  '23505', 'duplicate key value violates unique constraint "profiles_username_key"', 'fallback collision propagates');
create unique index test_display_unique on public.profiles(display_name) where display_name = 'Sam C';
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'unique@a.test', '{"display_name":"Sam C"}')$$,
  '23505', 'duplicate key value violates unique constraint "test_display_unique"', 'other unique errors propagate');
select is(count(distinct username), 3::bigint, 'all three colliding profiles survive')
  from public.profiles where username = 'sam' or username ~ '^sam_[0-9a-f]{4}$';
select ok(not has_function_privilege('anon', 'public.handle_new_user()', 'execute'), 'no anonymous RPC');
select ok(not has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'), 'no authenticated RPC');
select * from finish();
rollback;
