CREATE OR REPLACE FUNCTION public.ns_slug_taps(p_slug text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(sum(c.n), 0)::integer
  from nsgrowth.site_counts c
  where p_slug ~ '^[a-z0-9-]{1,80}$' and c.slug = p_slug
    and c.day > (now() at time zone 'utc')::date - 28
    and c.what in ('host', 'get-host', 'as-host', 'guide', 'get-guide', 'as-guide',
                   'coliving', 'get-coliving', 'as-coliving', 'agent', 'get-agent', 'as-agent',
                   'venue', 'get-venue', 'as-venue', 'creator', 'get-creator', 'as-creator');
$function$;
