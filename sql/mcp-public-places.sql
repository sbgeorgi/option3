-- Bc18b16: read-only public place cards for nomadswipe.com/mcp. NOT APPLIED. cards is RLS authenticated-only, so anon
-- cannot read it; these SECURITY DEFINER functions expose only public card fields, deduped by google_place_id, no user/trip ids.
create or replace function public.mcp_search_city_places(p_city text, p_query text default null, p_limit int default 10)
returns table(id text, name text, city text, category text, description text)
language sql stable security definer set search_path = public as $$
  select * from (
    select distinct on (c.google_place_id) c.google_place_id, c.title, d.name, c.category_name, left(c.description, 300)
    from cards c join destinations d on d.id = c.destination_id
    where c.google_place_id is not null and lower(d.name) = lower(trim(p_city))
      and (nullif(trim(p_query), '') is null or c.title ilike '%' || trim(p_query) || '%'
           or c.category_name ilike '%' || trim(p_query) || '%' or c.description ilike '%' || trim(p_query) || '%')
    order by c.google_place_id, c.review_count desc nulls last
  ) t order by 1 limit least(greatest(coalesce(p_limit, 10), 1), 20);
$$;
create or replace function public.mcp_get_place(p_id text)
returns table(id text, name text, city text, category text, description text)
language sql stable security definer set search_path = public as $$
  select c.google_place_id, c.title, d.name, c.category_name, left(c.description, 300)
  from cards c join destinations d on d.id = c.destination_id
  where c.google_place_id = p_id order by c.review_count desc nulls last limit 1;
$$;
revoke all on function public.mcp_search_city_places(text, text, int), public.mcp_get_place(text) from public;
grant execute on function public.mcp_search_city_places(text, text, int), public.mcp_get_place(text) to anon;
