-- Live since 2026-12-23 11:21 UTC (migration 20261223112126). Newer than the same function in mcp-public-places.sql.
CREATE OR REPLACE FUNCTION public.mcp_search_city_places(p_city text, p_query text DEFAULT NULL::text, p_limit integer DEFAULT 10)
 RETURNS TABLE(id text, name text, city text, category text, description text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with ask as (  -- short names travellers type
    select coalesce(n.k, a.k) k from (select city_name_key(trim(split_part(p_city, ',', 1))) k) a
    left join (values ('saigon', 'ho chi minh city'), ('sf', 'san francisco'), ('la', 'los angeles'), ('vegas', 'las vegas'),
      ('rio', 'rio de janeiro'), ('washington dc', 'washington')) n(nick, k) on n.nick = a.k),
  countries as materialized (select iso3, name_norm norm from ref_countries union select iso3, synonym_norm from ref_country_synonyms),
  region as materialized (  -- the ask is a whole country (and not also a city in it, like Singapore or Panama City) or Bali
    select co.iso3 from ask join countries co on co.norm = ask.k
    where not exists (select 1 from global_destinations g where g.type in ('city', 'map_city')
        and city_name_key(g.name) in (ask.k, ask.k || ' city') and g.country = co.iso3)
    union all select 'bali' from ask where k = 'bali' limit 1),
  hint as materialized (  -- 'Tokyo Japan': no city has that name, so drop the country and remember it
    select left(ask.k, length(ask.k) - length(co.norm) - 1) k, co.iso3 from ask join countries co on right(ask.k, length(co.norm) + 1) = ' ' || co.norm
    where not exists (select 1 from region)
      and left(ask.k, length(ask.k) - length(co.norm) - 1) <> all (array['new', 'north', 'south', 'east', 'west', 'the'])
      and not exists (select 1 from global_destinations g where g.type in ('city', 'map_city') and city_name_key(g.name) = ask.k)
      and not exists (select 1 from city_aliases a where a.alias_folded = ask.k)
    order by length(co.norm) desc limit 1),
  key as (select coalesce((select k from hint), ask.k) k from ask where not exists (select 1 from region)),
  keys as (
    -- 'Sao Paulo' finds 'São Paulo'; 'New York' finds 'New York City'; 'Lisboa' finds 'Lisbon' through its alias
    select k from key union select k || ' city' from key
    union select 'rome' from key where k = 'roma'  -- no alias row: Roma is also a town
    union select city_name_key(split_part(ad.name, ',', 1)) from key join city_aliases a on a.alias_folded = key.k
          join global_destinations ad on ad.id = a.destination_id),
  centre as materialized (  -- the largest city of that name; for a country or Bali, its three largest filled cities
    (select g.name, st_setsrid(st_makepoint(g.longitude, g.latitude), 4326)::geography geog
    from global_destinations g where g.type in ('city', 'map_city') and city_name_key(g.name) = any (array(select k from keys where k <> ''))
      and g.latitude is not null and g.longitude is not null
    order by (g.country = (select iso3 from hint)) desc nulls last, g.popularity_score desc nulls last, g.id limit 1)
    union all
    (select t.name, t.geog from (  -- the 40 largest are enough and keep a country like the USA fast
       select x.*, row_number() over (order by p desc nulls last) rn from (
         select distinct on (g.name) g.name, g.popularity_score p, st_setsrid(st_makepoint(g.longitude, g.latitude), 4326)::geography geog
         from (select g.* from region r join global_destinations g on case when r.iso3 = 'bali' then g.country = 'IDN' and g.name in ('Canggu', 'Ubud') else g.country = r.iso3 end
               where g.type in ('city', 'map_city') and g.latitude is not null and g.longitude is not null
               order by g.popularity_score desc nulls last limit 40) g
         order by g.name, g.popularity_score desc nulls last) x) t
     where (select count(*) from (select 1 from cards c where st_dwithin(c.geog, t.geog, 10000) and c.google_place_id is not null and c.closed_at is null limit 10) x) = 10
     order by t.p desc nulls last limit 3)),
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
      and (not exists (select 1 from hint) or exists (select 1 from centre ce where st_dwithin(c.geog, ce.geog, 50000)))  -- San Jose Costa Rica, not California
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
