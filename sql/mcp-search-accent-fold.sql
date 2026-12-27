-- Live since 2026-12-27 (migrations 20261227184938 and mcp_search_accent_fold_the). Bac5382: accents are ignored on both sides. Newer than the same function in mcp-place-names.sql.
CREATE OR REPLACE FUNCTION nsgrowth.mcp_search_city_places(p_city text, p_query text DEFAULT NULL::text, p_limit integer DEFAULT 10)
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
    union select 'washington, d.c.' from key where k = 'washington'  -- its city row is spelled so
    union select city_name_key(split_part(ad.name, ',', 1)) from key join city_aliases a on a.alias_folded = key.k
          join global_destinations ad on ad.id = a.destination_id),
  sfx as (select btrim(replace(city_name_key(split_part(p_city, ',', 2)), '.', '')) s),  -- 'Verona, Italy', 'Athens, GA'
  in_state as materialized (  -- a US state or Canadian province, by code or name
    select u.code, u.state, u.iso3 from sfx join (values
      ('AL','Alabama','USA'),('AK','Alaska','USA'),('AZ','Arizona','USA'),('AR','Arkansas','USA'),('CA','California','USA'),('CO','Colorado','USA'),
      ('CT','Connecticut','USA'),('DE','Delaware','USA'),('DC','Washington, D.C.','USA'),('FL','Florida','USA'),('GA','Georgia','USA'),('HI','Hawaii','USA'),
      ('ID','Idaho','USA'),('IL','Illinois','USA'),('IN','Indiana','USA'),('IA','Iowa','USA'),('KS','Kansas','USA'),('KY','Kentucky','USA'),
      ('LA','Louisiana','USA'),('ME','Maine','USA'),('MD','Maryland','USA'),('MA','Massachusetts','USA'),('MI','Michigan','USA'),('MN','Minnesota','USA'),
      ('MS','Mississippi','USA'),('MO','Missouri','USA'),('MT','Montana','USA'),('NE','Nebraska','USA'),('NV','Nevada','USA'),('NH','New Hampshire','USA'),
      ('NJ','New Jersey','USA'),('NM','New Mexico','USA'),('NY','New York','USA'),('NC','North Carolina','USA'),('ND','North Dakota','USA'),('OH','Ohio','USA'),
      ('OK','Oklahoma','USA'),('OR','Oregon','USA'),('PA','Pennsylvania','USA'),('RI','Rhode Island','USA'),('SC','South Carolina','USA'),
      ('SD','South Dakota','USA'),('TN','Tennessee','USA'),('TX','Texas','USA'),('UT','Utah','USA'),('VT','Vermont','USA'),('VA','Virginia','USA'),
      ('WA','Washington','USA'),('WV','West Virginia','USA'),('WI','Wisconsin','USA'),('WY','Wyoming','USA'),
      ('AB','Alberta','CAN'),('BC','British Columbia','CAN'),('MB','Manitoba','CAN'),('NB','New Brunswick','CAN'),('NL','Newfoundland and Labrador','CAN'),
      ('NS','Nova Scotia','CAN'),('NT','Northwest Territories','CAN'),('NU','Nunavut','CAN'),('ON','Ontario','CAN'),('PE','Prince Edward Island','CAN'),
      ('QC','Quebec','CAN'),('SK','Saskatchewan','CAN'),('YT','Yukon','CAN')) u(code, state, iso3)
    on sfx.s in (lower(u.code), lower(u.state)) or (u.code = 'DC' and sfx.s in ('district of columbia', 'washington dc'))),
  land as materialized (  -- the country asked for: after the comma if it has such a city, else from 'Tokyo Japan'
    select x.iso3 from (
      select co.iso3, 0 o from sfx join countries co on co.norm = sfx.s
      union all  -- 'Berlin, DE' is Germany unless Delaware has a Berlin
      select r.iso3, 0 from sfx join ref_countries r on lower(r.iso2) = sfx.s
      where exists (select 1 from in_state) and not exists (select 1 from in_state u join global_destinations g on g.state = u.state and g.country = u.iso3
          where g.type in ('city', 'map_city') and city_name_key(g.name) = any (array(select k from keys where k <> '')))
      union all select iso3, 1 from hint) x
    where x.o = 1 or exists (select 1 from global_destinations g where g.country = x.iso3
        and g.type in ('city', 'map_city') and city_name_key(g.name) = any (array(select k from keys where k <> '')))
    order by x.o limit 1),
  st as materialized (  -- 'Tbilisi, Georgia' is the country, 'Athens, Georgia' the state
    select * from in_state where not exists (select 1 from sfx join countries co on co.norm = sfx.s join land l on l.iso3 = co.iso3)
      and not exists (select 1 from sfx join ref_countries r on lower(r.iso2) = sfx.s join land l on l.iso3 = r.iso3)),
  named as materialized (  -- places in decks carrying the city's name, wherever they are
    select c.google_place_id pid, c.title, d.name as deck, c.category_name cat, c.description des, c.review_count rc, c.rating rt, c.address addr, c.geog
    from cards c join destinations d on d.id = c.destination_id
    where c.google_place_id is not null and c.closed_at is null
      and city_name_key(split_part(d.name, ',', 1)) = any (array(select k from keys where k <> ''))),
  centre as materialized (  -- the largest city of that name that has places (Lagos in Portugal, not Nigeria); for a country or Bali, its three largest filled cities
    (select g.name, g.geog from (  -- the inner limit also keeps the planner from starting a parallel worker (+40 ms)
      select g.id, g.name, g.country, g.popularity_score, st_setsrid(st_makepoint(g.longitude, g.latitude), 4326)::geography geog
      from global_destinations g where g.type in ('city', 'map_city') and city_name_key(g.name) = any (array(select k from keys where k <> ''))
        and g.latitude is not null and g.longitude is not null
        and (not exists (select 1 from st) or (g.state, g.country) in (select state, iso3 from st))
      order by (g.country = (select iso3 from land)) desc nulls last, g.popularity_score desc nulls last, g.id limit 20) g
    order by (g.country = (select iso3 from land)) desc nulls last,
      (select count(*) from (select 1 from named n where st_dwithin(n.geog, g.geog, 60000, false) limit 10) x) = 10 desc,
      g.popularity_score desc nulls last, g.id limit 1)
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
        when w ~ '^(steak|steakhouse|parrilla|asado)$' then 'steak|steakhouse|parrilla|parrillada|asado'
        when w ~ '^(bbq|barbecue|barbeque)$' then 'bbq|barbecue|barbeque'
        when w ~ '^(gelato|gelateria)$' then 'gelato|gelateria|ice cream'
        when w = 'tea' then 'tea|salon de the'
        when w = 'mall' then 'mall|shopping center|shopping centre'
        when w = 'biergarten' then 'biergarten|beer garden|beer hall|brewery'  -- not any garden
        when w ~ '^(museum|gallery|gallerie)$' then 'museum|gallery|galleries'
        when w ~ '^(breakfast|brunch)$' then 'breakfast|brunch'
        when w = 'rooftop' then 'rooftop|roof top|roof terrace|roof garden'
        else w end w,
      -- a kind of place; every other word qualifies it
      w ~ '^(bar|drink|pub|cocktail|nightlife|nightclub|club|cafe|café|coffee|restaurant|market|garden|shop|food)$' kind
    from (select regexp_replace(regexp_replace(x, '(ch|sh|ss|x)es$', '\1'), '([^su])s$', '\1') w
          from regexp_split_to_table(regexp_replace(regexp_replace(regexp_replace(unaccent(regexp_replace(lower(coalesce(p_query, '')), '\mthés?\M', 'tea', 'g')), '\mbeer gardens?\M', 'biergarten', 'g'), '\mice[ -]?creams?\M', 'gelato', 'g'),
            '\mshopping (mall|center|centre)s?\M', 'mall', 'g'), '[^[:alnum:]]+') x) s
    where length(w) > 1 and w <> all (array['the','an','and','or','of','in','on','at','to','for','with','near','nearby','me','my','is','are','it','what','where',
      'which','some','any','best','good','great','top','nice','cool','popular','famous','cheap','thing','do','see','visit','eat','go','place','spot','around','city',
      'must','fun','local','dinner','lunch','area','find','show','recommended','recommendation',
      'can','we','you','your','get','want','looking','from','that','this','there','have','has','please','today','tonight','now','right'])
      and w <> all (coalesce(array(select unnest(string_to_array(k, ' ')) from keys), '{}'))),
  near as (
    select c.pid, c.title, c.deck, c.cat, c.des, c.rc, c.rt, c.addr, 0 src
    from named c
    where ((not exists (select 1 from land) and (not exists (select 1 from st) or (not exists (select 1 from centre) and city_name_key(c.addr) like any (array(select '%' || k || '%' from keys where k <> '')))))  -- San Jose Costa Rica, not California; Athens in Georgia, not all of Georgia
        or exists (select 1 from centre ce where st_dwithin(c.geog, ce.geog, 50000)))
      -- no city row, or none near any of these places (West End in Honduras): no centre to measure from, so they stay
      and (not exists (select 1 from named n join centre ce on st_dwithin(n.geog, ce.geog, 60000))
        or exists (select 1 from centre ce where st_dwithin(c.geog, ce.geog, 60000)))
    union all  -- a deck near by may carry a private name, so these rows show the city's own name
    select c.google_place_id, c.title, ce.name, c.category_name, c.description, c.review_count, c.rating, c.address, 1
    from centre ce join cards c on st_dwithin(c.geog, ce.geog, 10000)
    where c.google_place_id is not null and c.closed_at is null),
  uniq as (select distinct on (pid) * from near
    where not exists (select 1 from st)  -- a state was asked for: the address must end in it
      or addr ~ (select '(,\s*|\s+(?=' || code || '\s))(' || code || '|' || replace(state, '.', '\.') || ')(\s+(\d{5}(-\d{4})?|[A-Z]\d[A-Z] ?\d[A-Z]\d))?(,\s*(USA|US|United States( of America)?|Canada))?\s*$' from st limit 1)
    order by pid, src, rc desc nulls last),
  scored as (
    -- cats: words the category itself answers; a bar word means a bar category, not 'sushi bar' or a mention of nightlife
    select u.*, h.hits, h.qhits, case when t.lodging then 0 else h.cats end cats,
      t.lodging
      or u.title ~* '^(mcdonald|burger king|starbucks|kfc|subway|taco bell|pizza hut|domino''?s|dunkin|wendy|costa coffee|7-eleven)'
      or (lower(replace(u.cat, ' ', '_')) in ('brewery', 'brewpub', 'brasserie', 'sports_bar') and exists (select 1 from words where w ~ '^(nightlife|nightclub|club)$')) as last_resort
    from uniq u cross join lateral (
      select regexp_replace(replace(coalesce(u.cat, ''), '_', ' '), '([a-z])([A-Z])', '\1 \2', 'g') kind offset 0) k0
    cross join lateral (select k0.kind, unaccent(concat_ws(' ', u.title, k0.kind, u.des)) txt,
      k0.kind ~* '\m(lodging|hotel|hostel|motel|inn|lodge|resort|cottage|vacation rental|bed and breakfast)\M'
        and not exists (select 1 from words where w like 'hotel|%') lodging offset 0) t
    cross join lateral (
      select count(*) filter (where m.hit) hits, count(*) filter (where m.hit and not words.kind) qhits,
        count(*) filter (where case
          when words.w ~ '^(bar|drink|pub|cocktail|nightlife|nightclub|club)$' then lower(u.cat) = any (array[
            'bar', 'bars', 'cocktail', 'cocktail_bar', 'sports_bar', 'wine_bar', 'pub', 'irish_pub', 'gastropub', 'rooftop_bar', 'gay_bar', 'dive_bar', 'tiki_bar', 'piano_bar', 'beach_bar', 'tapas_bar', 'hookah_bar', 'lounge', 'nightclub', 'dance_club', 'nightlife', 'brewery', 'brewpub', 'beer_hall', 'beer_garden'])
          else words.w <> 'food' and t.kind ~* ('\m(' || words.w || ')(s|es)?\M') end) cats
      from words cross join lateral (select t.txt ~* ('\m(' || words.w || ')(s|es)?\M') hit offset 0) m) h),
  marked as (
    select f.*, bool_or(full_hit) over () any_full, bool_or(qhits > 0) over () any_q, bool_or(hits + cats > 0) over () any_hit
    from (select o.*, o.qhits > 0 and (o.hits - o.qhits + o.cats > 0 or not exists (select 1 from words where kind)) full_hit from scored o) f),
  -- only matching rows when something matches. A qualifying word (vegan, jazz) or the whole ask matching nothing:
  -- say so, or an assistant passes the other places off as matches
  best as (select * from marked
    where case when any_full then full_hit when any_q then qhits > 0 when any_hit then hits + cats > 0 else true end
    order by cats desc, hits desc, last_resort, rc desc nulls last, pid limit 100),
  one as (  -- one venue under two place ids (same name and address): keep the better ranked
    select distinct on (lower(btrim(title)), coalesce(nullif(lower(btrim(addr)), ''), pid)) * from best
    order by lower(btrim(title)), coalesce(nullif(lower(btrim(addr)), ''), pid), cats desc, hits desc, last_resort, rc desc nulls last, pid)
  select pid, title, deck, cat, concat_ws('. ', case when exists (select 1 from words)
        and (not any_hit or (not any_q and exists (select 1 from words where not kind)))
      then 'No match for ' || left(regexp_replace(trim(p_query), '\s+', ' ', 'g'), 60) || '; popular in ' || deck end, nullif(rtrim(left(des, 300), '. '), ''), case when rt > 0 and rc > 0 then 'Rated ' || round(rt::numeric, 1) || ' from ' || to_char(rc, 'FM999,999,999') || case when rc = 1 then ' review' else ' reviews' end end, 'Address: ' || nullif(btrim(regexp_replace(addr, '\s+', ' ', 'g')), '')) from one
  order by cats desc, hits desc, last_resort, rc desc nulls last, pid
  limit least(greatest(coalesce(p_limit, 10), 1), 20);
$function$
