import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const SORT_OPTIONS = new Set(['newest', 'duration_asc', 'duration_desc', 'alpha', 'popular']);

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('[api-plans] Request received');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceKey);

    const url = new URL(req.url);
    const lang = url.searchParams.get('lang') || 'en';

    // ---------- Single plan by id (path /api-plans/{uuid} or ?id=) ----------
    const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;
    const idFromQuery = (url.searchParams.get('id') || '').trim();
    const pathParts = url.pathname.split('/').filter(Boolean);
    const lastSeg = pathParts[pathParts.length - 1] || '';
    const idFromPath = /api-plans$/i.test(lastSeg) ? '' : lastSeg;
    const planId = UUID_RE.test(idFromQuery)
      ? idFromQuery
      : UUID_RE.test(idFromPath)
      ? idFromPath
      : null;

    const formatPlace = (row: any) => {
      const ml = row?.multilingual?.[lang] || row?.multilingual?.en || {};
      return {
        id: row.id,
        google_place_id: row.google_place_id,
        lat: row.latitude,
        lng: row.longitude,
        latitude: row.latitude,
        longitude: row.longitude,
        rating: row.rating ?? null,
        types: row.types ?? [],
        photos: row.photos ?? [],
        name: ml.name || row.name || null,
        address: ml.address || row.address || null,
        description: ml.description || row.description || null,
        phone: row.phone ?? null,
        website: row.website ?? null,
      };
    };

    if (planId) {
      console.log('[api-plans] Single plan:', planId);
      const { data: plan, error: planErr } = await adminClient
        .from('trip_plans')
        .select('id,name,description,photos,multilingual,access,expires_at,created_at,updated_at,user_id,total_days_planned,days_generated,generation_status,generation_error,location_region,views_count')
        .eq('id', planId)
        .maybeSingle();
      if (planErr) throw planErr;
      if (!plan) {
        return new Response(JSON.stringify({ error: 'Not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: tpl, error: tplErr } = await adminClient
        .from('trip_plan_places')
        .select('id,place_id,day_number,order_number')
        .eq('trip_plan_id', planId)
        .order('day_number', { ascending: true })
        .order('order_number', { ascending: true });
      if (tplErr) throw tplErr;

      const placeIds = Array.from(new Set((tpl || []).map((r: any) => r.place_id)));
      let placesById: Record<string, any> = {};
      if (placeIds.length) {
        const { data: places, error: pErr } = await adminClient
          .from('places')
          .select('*')
          .in('id', placeIds);
        if (pErr) throw pErr;
        placesById = Object.fromEntries((places || []).map((p: any) => [p.id, p]));
      }

      const daysMap = new Map<number, any[]>();
      for (const r of tpl || []) {
        const p = placesById[(r as any).place_id];
        if (!p) continue;
        const arr = daysMap.get((r as any).day_number) || [];
        arr.push({ order: (r as any).order_number, tpp_id: (r as any).id, place: formatPlace(p) });
        daysMap.set((r as any).day_number, arr);
      }
      const days = Array.from(daysMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([day, arr]) => ({
          day,
          places: arr.sort((x, y) => x.order - y.order).map((x) => ({ ...x.place, tpp_id: x.tpp_id })),
        }));

      const ml = (plan as any).multilingual?.[lang] || (plan as any).multilingual?.en || {};
      const photos = (plan as any).photos || [];
      const placesFlat = days.flatMap((d) =>
        d.places.map((pl: any, idx: number) => ({
          id: pl.tpp_id,
          day_number: d.day,
          order_number: idx + 1,
          place: pl,
        })),
      );

      return new Response(JSON.stringify({
        id: (plan as any).id,
        name: ml.name || (plan as any).name,
        description: ml.description || (plan as any).description,
        photos,
        cover_photo: photos[0] || null,
        access: (plan as any).access,
        expires_at: (plan as any).expires_at,
        created_at: (plan as any).created_at,
        updated_at: (plan as any).updated_at,
        user_id: (plan as any).user_id,
        generation_status: (plan as any).generation_status ?? 'done',
        total_days_planned: (plan as any).total_days_planned ?? null,
        days_generated: (plan as any).days_generated ?? null,
        generation_error: (plan as any).generation_error ?? null,
        location_region: (plan as any).location_region ?? null,
        views_count: (plan as any).views_count ?? 0,
        daysCount: days.length,
        placesCount: placesFlat.length,
        days,
        places: placesFlat,
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1'));
    const size = Math.min(50, Math.max(1, parseInt(url.searchParams.get('size') || '20')));
    const offset = (page - 1) * size;

    // Filters
    const q = (url.searchParams.get('q') || '').trim();
    const region = (url.searchParams.get('region') || '').trim();
    const minDaysParam = url.searchParams.get('min_days');
    const maxDaysParam = url.searchParams.get('max_days');
    const minDays = minDaysParam ? parseInt(minDaysParam) : null;
    const maxDays = maxDaysParam ? parseInt(maxDaysParam) : null;
    const typesRaw = url.searchParams.get('types') || '';
    const typeFilters = typesRaw.split(',').map((t) => t.trim()).filter(Boolean);

    // Sorting
    const sortParam = url.searchParams.get('sort') || 'newest';
    const sort = SORT_OPTIONS.has(sortParam) ? sortParam : 'newest';

    // Authenticated scope
    let userFilter: string | null = null;
    const authHeader = req.headers.get('authorization');
    if (authHeader) {
      const token = authHeader.replace('Bearer ', '');
      const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user } } = await userClient.auth.getUser(token);
      if (user) {
        userFilter = user.id;
        console.log('[api-plans] Authenticated user:', user.id);
      }
    }

    let query = adminClient
      .from('trip_plans')
      .select(
        'id, name, description, photos, access, expires_at, created_at, updated_at, multilingual, total_days_planned, location_region, views_count',
        { count: 'exact' },
      );

    if (userFilter) {
      query = query.eq('user_id', userFilter);
    } else {
      query = query.eq('access', 'ALL');
    }

    // Search by name (multilingual not searchable here without pg_trgm — fall back to name ILIKE)
    if (q) {
      query = query.ilike('name', `%${q.replace(/[%_]/g, ' ')}%`);
    }

    if (region) {
      query = query.ilike('location_region', `%${region.replace(/[%_]/g, ' ')}%`);
    }

    if (minDays != null && !Number.isNaN(minDays)) {
      query = query.gte('total_days_planned', minDays);
    }
    if (maxDays != null && !Number.isNaN(maxDays)) {
      query = query.lte('total_days_planned', maxDays);
    }

    // Sort
    switch (sort) {
      case 'duration_asc':
        query = query.order('total_days_planned', { ascending: true, nullsFirst: false });
        break;
      case 'duration_desc':
        query = query.order('total_days_planned', { ascending: false, nullsFirst: false });
        break;
      case 'alpha':
        query = query.order('name', { ascending: true });
        break;
      case 'popular':
        query = query.order('views_count', { ascending: false });
        break;
      case 'newest':
      default:
        query = query.order('created_at', { ascending: false });
        break;
    }

    // For type filtering we need a wider window because filter is post-aggregation
    const usingTypes = typeFilters.length > 0;
    const fetchSize = usingTypes ? Math.min(200, size * 6) : size;
    const fetchOffset = usingTypes ? 0 : offset;

    const { data: plans, error, count } = await query.range(fetchOffset, fetchOffset + fetchSize - 1);

    if (error) {
      console.error('[api-plans] DB error:', error);
      throw error;
    }

    const planIds = (plans || []).map((p: any) => p.id);

    // Aggregate place types and counts per plan in a single round-trip
    let typesByPlan = new Map<string, Set<string>>();
    let countsByPlan = new Map<string, number>();
    if (planIds.length > 0) {
      const { data: tppRows } = await adminClient
        .from('trip_plan_places')
        .select('trip_plan_id, places:place_id(types)')
        .in('trip_plan_id', planIds);

      for (const row of (tppRows || []) as any[]) {
        const setForPlan = typesByPlan.get(row.trip_plan_id) || new Set<string>();
        const placeTypes: string[] = row.places?.types || [];
        placeTypes.forEach((t) => t && setForPlan.add(String(t)));
        typesByPlan.set(row.trip_plan_id, setForPlan);

        countsByPlan.set(row.trip_plan_id, (countsByPlan.get(row.trip_plan_id) || 0) + 1);
      }
    }

    let items = (plans || []).map((plan: any) => {
      let name = plan.name;
      let description = plan.description;
      if (plan.multilingual && plan.multilingual[lang]) {
        name = plan.multilingual[lang].name || name;
        description = plan.multilingual[lang].description || description;
      }
      const placeTypes = Array.from(typesByPlan.get(plan.id) || []);
      return {
        id: plan.id,
        name,
        description,
        photos: plan.photos || [],
        cover_photo: plan.photos?.[0] || null,
        access: plan.access,
        expires_at: plan.expires_at,
        created_at: plan.created_at,
        updated_at: plan.updated_at,
        total_days_planned: plan.total_days_planned,
        location_region: plan.location_region,
        views_count: plan.views_count ?? 0,
        place_types: placeTypes,
        placeCount: countsByPlan.get(plan.id) || 0,
      };
    });

    // Post-aggregation type filtering
    if (usingTypes) {
      const wanted = new Set(typeFilters.map((t) => t.toLowerCase()));
      items = items.filter((it: any) => (it.place_types || []).some((t: string) => wanted.has(String(t).toLowerCase())));
      // Then paginate manually for this filtered subset
      const paged = items.slice(offset, offset + size);
      const totalFiltered = items.length;
      return new Response(JSON.stringify({
        items: paged,
        page,
        size,
        total: totalFiltered,
        totalPages: Math.ceil(totalFiltered / size),
        filteredByTypes: true,
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({
      items,
      page,
      size,
      total: count || 0,
      totalPages: Math.ceil((count || 0) / size),
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('[api-plans] Error:', error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
