-- B38fb51 + Baa46d5: live place count for get_city_summary, and coordinates of our own cards for map_places pins.
-- mcp.js works without either (snapshot count, no pins).
-- The city an MCP caller means: the most popular one of that name; a country or Bali gives none ('Peru' is also a town in Indiana).
create or replace function nsgrowth.mcp_city_centre(p_city text)
returns table(name text, geog geography)
language sql stable set search_path = public as $$
  with k as (select city_name_key(trim(split_part(p_city, ',', 1))) k),
  keys as (
    select k from k union select k || ' city' from k
    union select 'rome' from k where k = 'roma'                      -- the same two special names as mcp_search_city_places
    union select 'washington, d.c.' from k where k = 'washington'
    union select city_name_key(split_part(g.name, ',', 1)) from k join city_aliases a on a.alias_folded = k.k
      join global_destinations g on g.id = a.destination_id),
  land as (select iso3 from k join (select iso3, name_norm norm from ref_countries union select iso3, synonym_norm from ref_country_synonyms) c on c.norm = k.k)
  select g.name, st_setsrid(st_makepoint(g.longitude, g.latitude), 4326)::geography from global_destinations g
  where g.type in ('city', 'map_city') and city_name_key(g.name) in (select k from keys) and g.latitude is not null and g.longitude is not null
    and not exists (select 1 from k where k = 'bali')
    and (not exists (select 1 from land) or (g.country in (select iso3 from land) and city_name_key(g.name) in (select x from k, unnest(array[k, k || ' city']) x)))  -- not an alias: 'Peru' is not Lima
  order by g.popularity_score desc nulls last, g.id limit 1
$$;

-- Distinct Google places within 10 km. Counts under 5 return no row, as in the published snapshot.
create or replace function public.mcp_city_place_count(p_city text)
returns table(city text, places int)
language sql stable security definer set search_path = public as $$
  select ce.name, count(distinct c.google_place_id)::int
  from nsgrowth.mcp_city_centre(p_city) ce join cards c on st_dwithin(c.geog, ce.geog, 10000)
  where c.google_place_id is not null and c.closed_at is null
  group by ce.name having count(distinct c.google_place_id) >= 5
$$;

-- Coordinates per name, only when the name means one place: within 10 km if there is one, else within 60 km. Two branches: no row, the page searches by name.
-- Same exposure rules as mcp_search_city_places: public card fields only, closed and held cards hidden, no user or trip ids.
create or replace function public.mcp_place_coords(p_city text, p_names text[])
returns table(name text, lat double precision, lon double precision)
language sql stable security definer set search_path = public as $$
  with near as materialized (
    select city_name_key(btrim(regexp_replace(c.title, '\s+', ' ', 'g'))) t, c.google_place_id pid, c.latitude, c.longitude, not st_dwithin(c.geog, ce.geog, 10000) far
    from nsgrowth.mcp_city_centre(p_city) ce join cards c on st_dwithin(c.geog, ce.geog, 60000) join card_deck_facts f on f.id = c.id and f.eligible
    where c.google_place_id is not null and c.closed_at is null and c.latitude is not null and c.longitude is not null),
  hit as (
    select n.n, near.*, rank() over (partition by n.n order by near.far) r
    from (select distinct unnest(p_names[1:25]) n) n join near on near.t = city_name_key(n.n))
  select n, min(latitude)::double precision, min(longitude)::double precision from hit where r = 1
  group by n having count(distinct pid) = 1 and count(distinct (latitude, longitude)) = 1
$$;
revoke all on function nsgrowth.mcp_city_centre(text) from public;
revoke all on function public.mcp_city_place_count(text), public.mcp_place_coords(text, text[]) from public;
grant execute on function public.mcp_city_place_count(text), public.mcp_place_coords(text, text[]) to anon;
