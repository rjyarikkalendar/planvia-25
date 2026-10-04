import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.38.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const OXILOR_API_KEY = Deno.env.get('OXILOR_API_KEY');
const OXILOR_BASE_URL = 'https://data-api.oxilor.com/rest';

interface RegionData {
  id: number;
  name: string;
  latitude?: number;
  longitude?: number;
  type: string;
  continentCode?: string;
  countryCode?: string;
  division1Code?: string;
  population?: string;
  timezone?: string;
}

interface PageInfo {
  hasNextPage: boolean;
  endCursor: string;
}

interface OxilorResponse {
  edges: Array<{
    node: RegionData;
    cursor: string;
  }>;
  pageInfo: PageInfo;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    if (token !== supabaseServiceKey) {
      const { data: authData, error: authError } = await supabase.auth.getUser(token);
      if (authError || !authData.user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const { data: isAdmin } = await supabase.rpc('has_role', { _user_id: authData.user.id, _role: 'admin' });
      if (!isAdmin || authData.user.email?.toLowerCase() !== 'rjyarik@gmail.com') return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const { action, countryCode, language = 'en', maxCities } = await req.json();
    console.log(`Received action: ${action}`, countryCode ? `for country: ${countryCode}` : '', `language: ${language}`, maxCities ? `maxCities: ${maxCities}` : '');

    let result;
    
    switch (action) {
      case 'sync-continents':
        result = await syncContinents(supabase, language);
        break;
      case 'sync-countries':
        result = await syncCountries(supabase, language);
        break;
      case 'sync-regions':
        result = await syncRegions(supabase, countryCode, language);
        break;
      case 'sync-cities':
        result = await syncCities(supabase, countryCode, language, maxCities);
        break;
      case 'sync-all':
        result = await syncAll(supabase, language);
        break;
      default:
        throw new Error(`Unknown action: ${action}`);
    }

    return new Response(
      JSON.stringify(result),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});

async function fetchFromOxilor(endpoint: string, params: Record<string, string> = {}, language: string = 'en'): Promise<RegionData[]> {
  const queryParams = new URLSearchParams({ ...params, lng: language, key: OXILOR_API_KEY! });
  const url = `${OXILOR_BASE_URL}/${endpoint}?${queryParams}`;
  
  console.log(`Fetching from Oxilor: ${endpoint} (language: ${language})`);
  
  const response = await fetch(url);
  
  if (!response.ok) {
    throw new Error(`Oxilor API error: ${response.status} ${response.statusText}`);
  }
  
  const data = await response.json();
  
  // Для continents и countries возвращается массив напрямую
  if (Array.isArray(data)) {
    return data;
  }
  
  // Для regions и других методов с пагинацией
  return data;
}

async function fetchWithPagination(
  endpoint: string,
  params: Record<string, string> = {},
  language: string = 'en'
): Promise<RegionData[]> {
  const allData: RegionData[] = [];
  let hasNextPage = true;
  let after: string | undefined;
  const first = 100; // Максимальное количество на странице

  while (hasNextPage) {
    const queryParams: Record<string, string> = { 
      ...params, 
      first: first.toString(),
      lng: language,
      key: OXILOR_API_KEY!
    };
    
    if (after) {
      queryParams.after = after;
    }

    const queryString = new URLSearchParams(queryParams);
    const url = `${OXILOR_BASE_URL}/${endpoint}?${queryString}`;
    
    console.log(`Fetching page from ${endpoint}, after: ${after || 'start'}`);
    
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`Oxilor API error: ${response.status} ${response.statusText}`);
    }
    
    const data: OxilorResponse = await response.json();
    
    const nodes = data.edges.map(edge => edge.node);
    allData.push(...nodes);
    
    hasNextPage = data.pageInfo.hasNextPage;
    after = data.pageInfo.endCursor;
    
    console.log(`Fetched ${nodes.length} items, total: ${allData.length}, hasNextPage: ${hasNextPage}`);
    
    // Защита от бесконечного цикла
    if (allData.length > 100000) {
      console.warn('Reached limit of 100000 items, stopping');
      break;
    }
  }

  return allData;
}

async function syncContinents(supabase: any, language: string = 'en') {
  console.log(`Starting continents sync (language: ${language})...`);
  
  const continents = await fetchFromOxilor('continents', {}, language);
  console.log(`Fetched ${continents.length} continents`);

  // Получаем существующие континенты с multilingual
  const { data: existing, error: existingErr } = await supabase
    .from('geo_continents')
    .select('id, multilingual');
  if (existingErr) throw new Error(`Error fetching existing continents: ${existingErr.message}`);

  const existingMap = new Map<string, any>((existing || []).map((c: any) => [String(c.id), c]));
  const existingIds = new Set<string>(Array.from(existingMap.keys()));

  const newContinents = continents.filter(c => !existingIds.has(String(c.id)));

  const toUpdateLang: Array<{ id: number; multilingual: Record<string, any> }> = [];
  if ((continents.length || 0) > 0 && (existing?.length || 0) > 0) {
    console.log(`ID type debug (continents): typeof Oxilor id=${typeof continents[0].id}, typeof DB id=${typeof existing[0].id}`);
  }
  for (const c of continents) {
    const key = String(c.id);
    if (existingIds.has(key)) {
      const row = existingMap.get(key);
      const current = (row?.multilingual || {}) as Record<string, any>;
      if (!current[language]) {
        toUpdateLang.push({ id: Number(c.id), multilingual: { ...current, [language]: c.name } });
      }
    }
  }

  if (newContinents.length > 0) {
    const continentsToInsert = newContinents.map(c => ({
      id: Number(c.id),
      name: c.name,
      code: c.continentCode,
      latitude: c.latitude,
      longitude: c.longitude,
      multilingual: { [language]: c.name }
    }));

    const { error } = await supabase
      .from('geo_continents')
      .insert(continentsToInsert);

    if (error) {
      throw new Error(`Error inserting continents: ${error.message}`);
    }
  }

  if (toUpdateLang.length > 0) {
    console.log(`Updating multilingual for ${toUpdateLang.length} continents (adding '${language}')`);
    for (const item of toUpdateLang) {
      const { error } = await supabase
        .from('geo_continents')
        .update({ multilingual: item.multilingual })
        .eq('id', item.id);
      if (error) console.error(`Error updating continent ${item.id}: ${error.message}`);
    }
  }

  const skipped = continents.length - newContinents.length - toUpdateLang.length;
  console.log(`✓ Continents: inserted ${newContinents.length}, updated ${toUpdateLang.length}, skipped ${skipped}`);
  return { success: true, count: newContinents.length, updated: toUpdateLang.length, skipped };
}

async function syncCountries(supabase: any, language: string = 'en') {
  console.log(`Starting countries sync (language: ${language})...`);
  
  const countries = await fetchFromOxilor('countries', {}, language);
  console.log(`Fetched ${countries.length} countries`);

  // Получаем существующие страны с multilingual
  const { data: existing, error: existingErr } = await supabase
    .from('geo_countries')
    .select('id, multilingual');
  if (existingErr) throw new Error(`Error fetching existing countries: ${existingErr.message}`);
  
  const existingMap = new Map<string, any>((existing || []).map((c: any) => [String(c.id), c]));
  const existingIds = new Set<string>(Array.from(existingMap.keys()));
  
  const newCountries = countries.filter(c => !existingIds.has(String(c.id)));
  
  const toUpdateLang: Array<{ id: number; multilingual: Record<string, any> }> = [];
  if ((countries.length || 0) > 0 && (existing?.length || 0) > 0) {
    console.log(`ID type debug (countries): typeof Oxilor id=${typeof countries[0].id}, typeof DB id=${typeof existing[0].id}`);
  }
  for (const c of countries) {
    const key = String(c.id);
    if (existingIds.has(key)) {
      const row = existingMap.get(key);
      const current = (row?.multilingual || {}) as Record<string, any>;
      if (!current[language]) {
        toUpdateLang.push({ id: Number(c.id), multilingual: { ...current, [language]: c.name } });
      }
    }
  }
  
  if (newCountries.length > 0) {
    const countriesToInsert = newCountries.map(c => ({
      id: Number(c.id),
      name: c.name,
      code: c.countryCode,
      continent_code: c.continentCode,
      latitude: c.latitude,
      longitude: c.longitude,
      population: c.population,
      timezone: c.timezone,
      multilingual: { [language]: c.name }
    }));
  
    const { error } = await supabase
      .from('geo_countries')
      .insert(countriesToInsert);
  
    if (error) {
      throw new Error(`Error inserting countries: ${error.message}`);
    }
  }

  if (toUpdateLang.length > 0) {
    console.log(`Updating multilingual for ${toUpdateLang.length} countries (adding '${language}')`);
    for (const item of toUpdateLang) {
      const { error } = await supabase
        .from('geo_countries')
        .update({ multilingual: item.multilingual })
        .eq('id', item.id);
      if (error) console.error(`Error updating country ${item.id}: ${error.message}`);
    }
  }

  const skipped = countries.length - newCountries.length - toUpdateLang.length;
  console.log(`✓ Countries: inserted ${newCountries.length}, updated ${toUpdateLang.length}, skipped ${skipped}`);
  return { success: true, count: newCountries.length, updated: toUpdateLang.length, skipped };
}

async function syncRegions(supabase: any, countryCode?: string, language: string = 'en') {
  console.log(`Starting regions sync (language: ${language})...`, countryCode ? `for country: ${countryCode}` : 'for all countries');
  
  // Получаем страны из БД
  let query = supabase.from('geo_countries').select('code');
  
  if (countryCode) {
    query = query.eq('code', countryCode);
  }
  
  const { data: countries, error: countriesError } = await query;

  if (countriesError) {
    throw new Error(`Error fetching countries: ${countriesError.message}`);
  }

  console.log(`Found ${countries?.length || 0} countries to process`);
  let totalRegions = 0;
  let totalSkipped = 0;
  let totalUpdatedLang = 0;

  // Для каждой страны получаем регионы
  for (const country of countries) {
    console.log(`Fetching regions for country: ${country.code}`);
    
    try {
      const regions = await fetchWithPagination('regions', {
        type: 'division1',
        countryCode: country.code,
      }, language);

      console.log(`Fetched ${regions.length} regions from Oxilor for ${country.code}`);

      if (regions.length > 0) {
        // Получаем существующие регионы для этой страны с multilingual
        const { data: existing } = await supabase
          .from('geo_regions')
          .select('id, multilingual')
          .eq('country_code', country.code);
        
        console.log(`Found ${existing?.length || 0} existing regions in DB for ${country.code}`);
        console.log(`Fetched ${regions.length} regions from Oxilor for ${country.code}`);
        
        // Отладка: проверяем первые несколько ID
        if (existing && existing.length > 0) {
          console.log(`Sample existing IDs: ${existing.slice(0, 3).map((r: any) => r.id).join(', ')}`);
        }
        if (regions.length > 0) {
          console.log(`Sample Oxilor IDs: ${regions.slice(0, 3).map(r => r.id).join(', ')}`);
        }
        
        const existingMap = new Map<string, any>((existing || []).map((r: any) => [String(r.id), r]));
        const existingIds = new Set<string>(Array.from(existingMap.keys()));
        
        // Новые регионы для вставки (строгое сравнение по строковым ключам)
        const newRegions = regions.filter(r => !existingIds.has(String(r.id)));
        
        // Для существующих — добавляем перевод, если его нет, не меняя name
        const toUpdateLang: Array<{ id: number; multilingual: Record<string, any> }> = [];
        // Отладка типов ID
        if (regions.length && (existing?.length || 0) > 0) {
          console.log(`ID type debug (regions ${country.code}): typeof Oxilor id=${typeof regions[0].id}, typeof DB id=${typeof existing[0].id}`);
        }
        for (const r of regions) {
          const key = String(r.id);
          if (existingIds.has(key)) {
            const existingRow = existingMap.get(key);
            const currentMulti = (existingRow?.multilingual || {}) as Record<string, any>;
            if (!currentMulti[language]) {
              const newMulti = { ...currentMulti, [language]: r.name };
              toUpdateLang.push({ id: Number(r.id), multilingual: newMulti });
            }
          }
        }
        
        console.log(`Will insert ${newRegions.length} new regions, update ${toUpdateLang.length} translations, skip ${regions.length - newRegions.length - toUpdateLang.length} for ${country.code}`);

        if (newRegions.length > 0) {
          const regionsToInsert = newRegions.map(r => ({
            id: Number(r.id),
            name: r.name,
            code: r.division1Code,
            country_code: r.countryCode,
            latitude: r.latitude,
            longitude: r.longitude,
            population: r.population,
            timezone: r.timezone,
            multilingual: {
              [language]: r.name
            }
          }));

          const { error: insertError } = await supabase
            .from('geo_regions')
            .insert(regionsToInsert);

          if (insertError) {
            console.error(`Error inserting regions for ${country.code}: ${insertError.message}`);
          } else {
            totalRegions += newRegions.length;
            console.log(`✓ Inserted ${newRegions.length} new regions for ${country.code}`);
          }
        }

        if (toUpdateLang.length > 0) {
          console.log(`Updating multilingual for ${toUpdateLang.length} existing regions in ${country.code} (adding key '${language}')`);
          
          // Обновляем по одному для избежания проблем с upsert
          for (const updateItem of toUpdateLang) {
            const { error: updateError } = await supabase
              .from('geo_regions')
              .update({ multilingual: updateItem.multilingual })
              .eq('id', updateItem.id);

            if (updateError) {
              console.error(`Error updating multilingual for region ${updateItem.id}: ${updateError.message}`);
            }
          }
          
          totalUpdatedLang += toUpdateLang.length;
          console.log(`✓ Updated multilingual for ${toUpdateLang.length} regions in ${country.code}`);
        }

        totalSkipped += regions.length - newRegions.length - toUpdateLang.length;
      } else {
        console.log(`No regions returned from Oxilor for ${country.code}`);
      }
    } catch (error) {
      console.error(`Error processing regions for ${country.code}:`, error);
    }
  }

  console.log(`Successfully synced ${totalRegions} new regions, updated ${totalUpdatedLang} translations, skipped ${totalSkipped} existing`);
  return { success: true, count: totalRegions, updated: totalUpdatedLang, skipped: totalSkipped };
}

async function syncCities(supabase: any, countryCode?: string, language: string = 'en', maxCities?: number) {
  console.log(`Starting cities sync (language: ${language})...`, countryCode ? `for country: ${countryCode}` : 'for all countries', maxCities ? `maxCities: ${maxCities}` : '');
  
  // Получаем страны из БД
  let query = supabase.from('geo_countries').select('code');
  
  if (countryCode) {
    query = query.eq('code', countryCode);
  }
  
  const { data: countries, error: countriesError } = await query;

  if (countriesError) {
    throw new Error(`Error fetching countries: ${countriesError.message}`);
  }

  let totalCities = 0;
  let totalUpdatedLang = 0;
  const FLUSH_SIZE = 50; // Сбрасываем в базу каждые 50 городов
  const PAGE_FIRST = 100; // Размер страницы Oxilor

  // Для каждой страны получаем города постранично и вставляем по 50
  for (const country of countries) {
    console.log(`Fetching cities for country: ${country.code}`);

    try {
      // Получаем существующие города для этой страны с multilingual
        const existing: Array<{ id: number; multilingual: Record<string, string> | null; aliases: string[] | null }> = [];
        for (let offset = 0; ; offset += 1000) {
          const { data: batch, error } = await supabase.from('geo_cities')
            .select('id, multilingual, aliases').eq('country_code', country.code)
            .order('id').range(offset, offset + 999);
          if (error) throw error;
          existing.push(...(batch || []));
          if (!batch || batch.length < 1000) break;
        }
      
      console.log(`Found ${existing?.length || 0} existing cities in DB for ${country.code}`);
      
      const existingMap = new Map<string, any>((existing || []).map((c: any) => [String(c.id), c]));
      const existingIds = new Set<string>(Array.from(existingMap.keys()));

      let hasNextPage = true;
      let after: string | undefined;
      let page = 0;
      let bufferNew: RegionData[] = [];
       let bufferUpdate: Array<{ id: number; multilingual: Record<string, any>; aliases: string[] }> = [];

      const allNodes: RegionData[] = [];
      while (hasNextPage) {
        const queryParams: Record<string, string> = {
          type: 'city',
          countryCode: country.code,
          first: PAGE_FIRST.toString(),
          lng: language,
          key: OXILOR_API_KEY!
        };
        if (after) queryParams.after = after;

        const qs = new URLSearchParams(queryParams);
        const url = `${OXILOR_BASE_URL}/regions?${qs}`;
        console.log(`Fetching cities page ${page + 1} for ${country.code}, after: ${after || 'start'}`);

        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`Oxilor API error: ${response.status} ${response.statusText}`);
        }

        const data: OxilorResponse = await response.json();
        const nodes = data.edges.map(edge => edge.node);
        page++;
        console.log(`Page ${page}: received ${nodes.length} cities for ${country.code}`);

        if (maxCities) { allNodes.push(...nodes); hasNextPage = data.pageInfo.hasNextPage; after = data.pageInfo.endCursor; continue; }
        for (const n of nodes) {
          if (existingIds.has(String(n.id))) {
            // Город существует, проверяем нужно ли добавить перевод
            const existingCity = existingMap.get(String(n.id));
            const currentMulti = (existingCity?.multilingual || {}) as Record<string, any>;
              const names = Array.from(new Set([...(existingCity?.aliases || []), n.name].filter(Boolean)));
              if (currentMulti[language] !== n.name || names.length !== (existingCity?.aliases || []).length) {
              const newMulti = { ...currentMulti, [language]: n.name };
                existingMap.set(String(n.id), { ...existingCity, multilingual: newMulti, aliases: names });
                bufferUpdate.push({ id: n.id, multilingual: newMulti, aliases: names });
              
              if (bufferUpdate.length >= FLUSH_SIZE) {
                console.log(`Updating multilingual for ${bufferUpdate.length} cities in ${country.code}...`);
                for (const updateItem of bufferUpdate) {
                  const { error } = await supabase
                    .from('geo_cities')
                    .update({ multilingual: updateItem.multilingual, aliases: updateItem.aliases })
                    .eq('id', updateItem.id);

                   if (error) throw error;
                }
                totalUpdatedLang += bufferUpdate.length;
                console.log(`✓ Updated ${bufferUpdate.length} cities translations`);
                bufferUpdate = [];
              }
            }
          } else {
            // Новый город
            bufferNew.push(n);

            if (bufferNew.length >= FLUSH_SIZE) {
              const citiesToInsert = bufferNew.map(c => ({
                id: c.id,
                name: c.name,
                country_code: c.countryCode,
                division1_code: c.division1Code,
                latitude: c.latitude,
                longitude: c.longitude,
                population: c.population,
                timezone: c.timezone,
                  multilingual: { [language]: c.name },
                  aliases: [c.name]
              }));

              console.log(`Upserting batch of ${citiesToInsert.length} cities for ${country.code}...`);
              const { error } = await supabase
                .from('geo_cities')
                .upsert(citiesToInsert, { onConflict: 'id', ignoreDuplicates: true });

               if (error) throw error;
               else {
                totalCities += citiesToInsert.length;
                for (const c of bufferNew) existingIds.add(String(c.id));
                console.log(`✓ Upserted ${citiesToInsert.length} cities (country ${country.code}). Total inserted: ${totalCities}`);
              }

              bufferNew = [];
            }
          }
        }

        hasNextPage = data.pageInfo.hasNextPage;
        after = data.pageInfo.endCursor;

        // Защита от бесконечного цикла
        if (page > 20000) {
          throw new Error(`Too many pages for ${country.code}; sync incomplete`);
        }

      }

      // Лимит на страну: берём самые населённые города
      if (maxCities) {
        const pop = (c: RegionData) => Number(c.population) || 0;
        for (const c of allNodes.sort((a, b) => pop(b) - pop(a)).slice(0, maxCities)) {
          const key = String(c.id);
          if (!existingIds.has(key)) {
            bufferNew.push(c);
            continue;
          }
          const existingCity = existingMap.get(key);
          const currentMulti = (existingCity?.multilingual || {}) as Record<string, any>;
          const names = Array.from(new Set([...(existingCity?.aliases || []), c.name].filter(Boolean)));
          if (currentMulti[language] !== c.name || names.length !== (existingCity?.aliases || []).length) {
            bufferUpdate.push({ id: c.id, multilingual: { ...currentMulti, [language]: c.name }, aliases: names });
          }
        }
        console.log(`Top ${maxCities} by population for ${country.code}: ${bufferNew.length} new`);
      }

      // Финальный сброс для новых городов
      if (bufferNew.length > 0) {
        const citiesToInsert = bufferNew.map(c => ({
          id: c.id,
          name: c.name,
          country_code: c.countryCode,
          division1_code: c.division1Code,
          latitude: c.latitude,
          longitude: c.longitude,
          population: c.population,
          timezone: c.timezone,
                multilingual: { [language]: c.name },
                aliases: [c.name]
        }));

        console.log(`Upserting final batch of ${citiesToInsert.length} cities for ${country.code}...`);
        const { error } = await supabase
          .from('geo_cities')
          .upsert(citiesToInsert, { onConflict: 'id', ignoreDuplicates: true });

         if (error) throw error;
         else {
          totalCities += citiesToInsert.length;
          for (const c of bufferNew) existingIds.add(String(c.id));
          console.log(`✓ Upserted final ${citiesToInsert.length} cities (country ${country.code}). Total inserted: ${totalCities}`);
        }
      }

      // Финальный сброс для обновлений переводов
      if (bufferUpdate.length > 0) {
        console.log(`Updating final batch of ${bufferUpdate.length} cities translations for ${country.code}...`);
        for (const updateItem of bufferUpdate) {
          const { error } = await supabase
            .from('geo_cities')
            .update({ multilingual: updateItem.multilingual, aliases: updateItem.aliases })
            .eq('id', updateItem.id);

           if (error) throw error;
        }
        totalUpdatedLang += bufferUpdate.length;
        console.log(`✓ Updated final ${bufferUpdate.length} cities translations`);
      }

      console.log(`Completed processing cities for ${country.code}`);
    } catch (error) {
      console.error(`Error processing cities for ${country.code}:`, error);
      throw error;
    }
  }

  console.log(`Successfully synced ${totalCities} new cities and updated ${totalUpdatedLang} translations`);
  return { success: true, count: totalCities, updated: totalUpdatedLang };
}

async function syncAll(supabase: any, language: string = 'en') {
  console.log(`Starting full sync of all geodata (language: ${language})...`);
  
  const results = {
    continents: await syncContinents(supabase, language),
    countries: await syncCountries(supabase, language),
    regions: await syncRegions(supabase, undefined, language),
    cities: await syncCities(supabase, undefined, language),
  };

  console.log('Full sync completed:', results);
  return { success: true, results };
}
