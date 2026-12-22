-- Rollback for 20261219140000_trip_share_preview_stops.sql: the definition live on 2026-12-19 (before the change).
CREATE OR REPLACE FUNCTION public.get_trip_share_preview(p_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
  SELECT jsonb_build_object(
    'trip_name', t.name,
    -- Some usernames are email addresses; the preview is public, so show only the local part.
    'sender_username', NULLIF(split_part(p.username, '@', 1), ''),
    'place_count', (
      SELECT count(*)
      FROM public.liked_cards lc
      JOIN public.destinations d ON d.id = lc.destination_id
      WHERE d.trip_id = l.trip_id AND lc.user_id = l.created_by
    ),
    'destination_names', COALESCE((
      SELECT array_agg(d.name ORDER BY d.rank NULLS LAST, d.name)
      FROM public.destinations d
      WHERE d.trip_id = l.trip_id AND d.name IS NOT NULL
    ), '{}'::text[])
  )
  FROM public.trip_share_links l
  JOIN public.trips t ON t.id = l.trip_id
  LEFT JOIN public.profiles p ON p.id = l.created_by
  WHERE l.token = p_token
    -- A creator who lost access to the trip (e.g. removed collaborator) no longer shares it.
    AND public.user_can_access_trip(l.trip_id, l.created_by);
$function$;
