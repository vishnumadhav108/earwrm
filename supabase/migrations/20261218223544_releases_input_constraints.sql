-- Keep cached releases within the formats and limits accepted by the application.
alter table public.releases
  add constraint releases_id_format
    check (id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  add constraint releases_colour_format
    check (c1 ~ '^#[0-9a-f]{6}$' and c2 ~ '^#[0-9a-f]{6}$'),
  add constraint releases_title_length check (char_length(title) between 1 and 2000),
  add constraint releases_artist_length check (char_length(artist) between 1 and 2000),
  add constraint releases_initials_length check (char_length(initials) between 1 and 4),
  add constraint releases_year_range check (year is null or year between 1000 and 2200);
