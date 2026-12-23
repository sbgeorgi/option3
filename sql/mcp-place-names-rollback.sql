CREATE OR REPLACE FUNCTION public.mcp_search_city_places(p_city text, p_query text DEFAULT NULL::text, p_limit integer DEFAULT 10)
 RETURNS TABLE(id text, name text, city text, category text, description text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with key as (select city_name_key(trim(split_part(p_city, ',', 1))) k),
  keys as (
    -- 'Sao Paulo' finds 'São Paulo'; 'New York' finds 'New York City'; 'Lisboa' finds 'Lisbon' through its alias
    select k from key union select k || ' city' from key
    union select 'rome' from key where k = 'roma'  -- no alias row: Roma is also a town
    union select city_name_key(split_part(ad.name, ',', 1)) from key join city_aliases a on a.alias_folded = key.k
          join global_destinations ad on ad.id = a.destination_id),
  centre as materialized (  -- the largest city of that name
    select g.name, st_setsrid(st_makepoint(g.longitude, g.latitude), 4326)::geography geog
    from global_destinations g where g.type in ('city', 'map_city') and city_name_key(g.name) = any (array(select k from keys where k <> ''))
      and g.latitude is not null and g.longitude is not null
    order by g.popularity_score desc nulls last, g.id limit 1),
  -- words of the ask without filler and plural s; a few words stand for a kind of place
  words as materialized (
    select distinct case
        when w ~ '^(sight|sightseeing|attraction|landmark)$' then 'attraction|museum|landmark|monument|sight'
        when w ~ '^(cafe|café|coffee)$' then 'cafe|café|coffee'
        when w ~ '^(hotel|hostel|lodging|accommodation|stay)$' then 'hotel|hostel|lodging|inn|motel|resort|guest house'
        else w end w
    from (select regexp_replace(regexp_replace(x, '(ch|sh|ss|x)es$', '\1'), '([^su])s$', '\1') w
          from regexp_split_to_table(lower(coalesce(p_query, '')), '[^[:alnum:]]+') x) s
    where length(w) > 1 and w <> all (array['the','an','and','or','of','in','on','at','to','for','with','near','nearby','me','my','is','are','it','what','where',
      'which','some','any','best','good','great','top','nice','cool','popular','famous','cheap','thing','do','see','visit','eat','go','place','spot','around','city',
      'must','fun','local','dinner','lunch','area','find','show','recommended','recommendation'])
      and w <> all (coalesce(array(select unnest(string_to_array(k, ' ')) from keys), '{}'))),
  near as (
    select c.google_place_id pid, c.title, d.name as deck, c.category_name cat, c.description des, c.review_count rc, c.rating rt, 0 src
    from cards c join destinations d on d.id = c.destination_id
    where c.google_place_id is not null and c.closed_at is null
      and city_name_key(split_part(d.name, ',', 1)) = any (array(select k from keys where k <> ''))
    union all  -- a deck near by may carry a private name, so these rows show the city's own name
    select c.google_place_id, c.title, ce.name, c.category_name, c.description, c.review_count, c.rating, 1
    from centre ce join cards c on st_dwithin(c.geog, ce.geog, 10000)
    where c.google_place_id is not null and c.closed_at is null),
  uniq as (select distinct on (pid) * from near order by pid, src, rc desc nulls last),
  scored as (
    select u.*, (select count(*) from words where t.txt ~* ('\m(' || words.w || ')(s|es)?\M')) hits,
      (t.kind ~* '\m(lodging|hotel|hostel|motel|inn|lodge|resort|cottage|vacation rental|bed and breakfast)\M'
         and not exists (select 1 from words where w like 'hotel|%'))
      or u.title ~* '^(mcdonald|burger king|starbucks|kfc|subway|taco bell|pizza hut|domino''?s|dunkin|wendy|costa coffee|7-eleven)' as last_resort
    from uniq u cross join lateral (
      select regexp_replace(replace(coalesce(u.cat, ''), '_', ' '), '([a-z])([A-Z])', '\1 \2', 'g') kind) k0
    cross join lateral (select k0.kind, concat_ws(' ', u.title, k0.kind, u.des) txt) t)
  -- the ask has words and no place fits any of them: say so, or an assistant passes the popular ones off as matches
  select pid, title, deck, cat, concat_ws('. ', case when max(hits) over () = 0 and exists (select 1 from words)
      then 'No match for ' || left(regexp_replace(trim(p_query), '\s+', ' ', 'g'), 60) || '; popular in ' || deck end, nullif(rtrim(left(des, 300), '. '), ''), case when rt > 0 and rc > 0 then 'Rated ' || round(rt::numeric, 1) || ' from ' || to_char(rc, 'FM999,999,999') || case when rc = 1 then ' review' else ' reviews' end end) from scored
  order by hits desc, last_resort, rc desc nulls last, pid
  limit least(greatest(coalesce(p_limit, 10), 1), 20);
$function$;
