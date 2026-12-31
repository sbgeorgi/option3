-- Baa46d5: coordinates of our own cards, so a map_places link pins them without a name search. NOT APPLIED.
-- Same exposure rules as mcp_search_city_places: public card fields only, closed places hidden, no user or trip ids.
-- mcp.js works without it (no pins, links as before).
create or replace function public.mcp_place_coords(p_city text, p_names text[])
returns table(name text, lat double precision, lon double precision)
language sql stable security definer set search_path = public as $$
  with k as (select city_name_key(trim(split_part(p_city, ',', 1))) k),
  keys as (
    select k from k union select k || ' city' from k
    union select city_name_key(split_part(g.name, ',', 1)) from k join city_aliases a on a.alias_folded = k.k
      join global_destinations g on g.id = a.destination_id),
  centre as (  -- the most popular city of that name
    select st_setsrid(st_makepoint(g.longitude, g.latitude), 4326)::geography geog from global_destinations g
    where g.type in ('city', 'map_city') and city_name_key(g.name) in (select k from keys) and g.latitude is not null and g.longitude is not null
    order by g.popularity_score desc nulls last, g.id limit 1),
  near as materialized (
    select city_name_key(btrim(regexp_replace(c.title, '\s+', ' ', 'g'))) t, c.latitude, c.longitude, c.review_count rc
    from centre ce join cards c on st_dwithin(c.geog, ce.geog, 60000)
    where c.google_place_id is not null and c.closed_at is null and c.latitude is not null and c.longitude is not null)
  select distinct on (n.n) n.n, near.latitude::double precision, near.longitude::double precision
  from unnest(p_names[1:25]) n(n) join near on near.t = city_name_key(n.n)
  order by n.n, near.rc desc nulls last;
$$;
revoke all on function public.mcp_place_coords(text, text[]) from public;
grant execute on function public.mcp_place_coords(text, text[]) to anon;
