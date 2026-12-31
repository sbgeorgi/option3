-- B38fb51: live place count for get_city_summary: distinct Google places within 10 km of the city centre. NOT APPLIED.
-- Aggregate only; counts under 5 return no row (as in the published snapshot). mcp.js falls back to the snapshot without it.
create or replace function public.mcp_city_place_count(p_city text)
returns table(city text, places int)
language sql stable security definer set search_path = public as $$
  with k as (select city_name_key(trim(split_part(p_city, ',', 1))) k),
  keys as (
    select k from k union select k || ' city' from k
    union select city_name_key(split_part(g.name, ',', 1)) from k join city_aliases a on a.alias_folded = k.k
      join global_destinations g on g.id = a.destination_id),
  centre as (  -- the most popular city of that name
    select g.name, st_setsrid(st_makepoint(g.longitude, g.latitude), 4326)::geography geog from global_destinations g
    where g.type in ('city', 'map_city') and city_name_key(g.name) in (select k from keys) and g.latitude is not null and g.longitude is not null
    order by g.popularity_score desc nulls last, g.id limit 1)
  select ce.name, count(distinct c.google_place_id)::int
  from centre ce join cards c on st_dwithin(c.geog, ce.geog, 10000)
  where c.google_place_id is not null and c.closed_at is null
  group by ce.name having count(distinct c.google_place_id) >= 5;
$$;
revoke all on function public.mcp_city_place_count(text) from public;
grant execute on function public.mcp_city_place_count(text) to anon;
