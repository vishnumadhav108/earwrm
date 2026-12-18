-- Exercise the current Data API writer. Revisit the role when AUD-08 changes cache writes.
begin;
select plan(17);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok($$
  insert into public.releases (id, title, artist, year, type, initials, c1, c2) values
    ('aa000000-0000-4000-8000-000000000001', 'A', 'B', null, 'Album', 'A', '#000000', '#abcdef'),
    ('aa000000-0000-4000-8000-000000000002', repeat('東', 2000), repeat('é', 2000), 1000, 'EP', 'FFI𐐀', '#111111', '#222222')
$$, 'accept null year, minimum lengths, lower year bound and Unicode character limits');
select lives_ok($$update public.releases set year = 2200 where id = 'aa000000-0000-4000-8000-000000000001'$$,
  'accept the upper year bound');
select is((select year from public.releases where id = 'aa000000-0000-4000-8000-000000000001'),
  2200, 'authenticated update reached a row');

-- Only the selected field is invalid in each case. Check the specific constraint.
select throws_ok(
  format('insert into public.releases (id, title, artist, year, type, initials, c1, c2)
          values (%L, %L, %L, %L, ''Album'', %L, %L, %L)',
    case when field = 'id' then bad else gen_random_uuid()::text end,
    case when field = 'title' then bad else 'Title' end,
    case when field = 'artist' then bad else 'Artist' end,
    case when field = 'year' then bad else '2026' end,
    case when field = 'initials' then bad else 'T' end,
    case when field = 'c1' then bad else '#123456' end,
    case when field = 'c2' then bad else '#abcdef' end),
  '23514', format('new row for relation "releases" violates check constraint "releases_%s"', rule),
  'reject ' || reason)
from (values
  ('id', 'not-a-uuid', 'id_format', 'malformed id'),
  ('id', 'AA000000-0000-4000-8000-000000000003', 'id_format', 'uppercase id'),
  ('c1', '#ABCDEF', 'colour_format', 'uppercase c1'),
  ('c2', 'abcdef', 'colour_format', 'c2 without hash'),
  ('c2', '#12345g', 'colour_format', 'non-hex c2'),
  ('title', '', 'title_length', 'empty title'),
  ('title', repeat('x', 2001), 'title_length', 'long title'),
  ('artist', '', 'artist_length', 'empty artist'),
  ('artist', repeat('x', 2001), 'artist_length', 'long artist'),
  ('initials', '', 'initials_length', 'empty initials'),
  ('initials', 'ABCDE', 'initials_length', 'long initials'),
  ('year', '999', 'year_range', 'year below range'),
  ('year', '2201', 'year_range', 'year above range')
) as cases(field, bad, rule, reason);

select throws_ok($$update public.releases set c1 = '#123' where id = 'aa000000-0000-4000-8000-000000000001'$$,
  '23514', 'new row for relation "releases" violates check constraint "releases_colour_format"',
  'invalid updates fail too');
select * from finish();
rollback;
