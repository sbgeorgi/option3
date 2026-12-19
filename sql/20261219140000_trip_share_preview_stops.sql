-- Bdb835b: get_trip_share_preview also returns an ordered `stops` array so /t/ can show per-stop Apple/Google Maps links.
-- Additive only: same signature, SECURITY DEFINER, search_path and grants (CREATE OR REPLACE keeps them).
-- stops = the places the share's creator saved on the trip (the same rows place_count counts), as public card data only:
-- name (cards.title), lat, lng. (cards.google_place_id is an internal poi-* id, so it is left out.) No user ids, notes, swipe signals or other users' likes.
-- Capped at 100 stops (one shared trip has 1109 saved places); place_count stays the true total.
-- Order: destination rank (NULLS last), then when the creator saved it.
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
    ), '{}'::text[]),
    'stops', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object('name', x.title, 'lat', x.latitude, 'lng', x.longitude)
        ORDER BY x.rk, x.liked_at, x.title)
      FROM (
        SELECT c.title, c.latitude, c.longitude,
               COALESCE(d.rank, 2147483647) AS rk, lc.liked_at
        FROM public.liked_cards lc
        JOIN public.destinations d ON d.id = lc.destination_id
        JOIN public.cards c ON c.id = lc.card_id
        WHERE d.trip_id = l.trip_id AND lc.user_id = l.created_by
          AND c.title IS NOT NULL AND c.latitude IS NOT NULL AND c.longitude IS NOT NULL
        ORDER BY COALESCE(d.rank, 2147483647), lc.liked_at, c.title
        LIMIT 100
      ) x
    ), '[]'::jsonb)
  )
  FROM public.trip_share_links l
  JOIN public.trips t ON t.id = l.trip_id
  LEFT JOIN public.profiles p ON p.id = l.created_by
  WHERE l.token = p_token
    -- A creator who lost access to the trip (e.g. removed collaborator) no longer shares it.
    AND public.user_can_access_trip(l.trip_id, l.created_by);
$function$;
