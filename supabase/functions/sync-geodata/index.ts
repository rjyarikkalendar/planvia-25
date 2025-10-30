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

    const { action, countryCode, language = 'en' } = await req.json();
    console.log(`Received action: ${action}`, countryCode ? `for country: ${countryCode}` : '', `language: ${language}`);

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
        result = await syncCities(supabase, countryCode, language);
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

  // Получаем существующие континенты
  const { data: existing } = await supabase
    .from('geo_continents')
    .select('id');
  
  const existingIds = new Set(existing?.map((c: any) => c.id) || []);
  
  // Фильтруем только новые континенты
  const newContinents = continents.filter(c => !existingIds.has(c.id));
  
  if (newContinents.length === 0) {
    console.log('No new continents to insert');
    return { success: true, count: 0, skipped: continents.length };
  }

  const continentsToInsert = newContinents.map(c => ({
    id: c.id,
    name: c.name,
    code: c.continentCode,
    latitude: c.latitude,
    longitude: c.longitude,
    multilingual: {
      [language]: c.name
    }
  }));

  const { error } = await supabase
    .from('geo_continents')
    .insert(continentsToInsert);

  if (error) {
    throw new Error(`Error inserting continents: ${error.message}`);
  }

  console.log(`Successfully synced ${newContinents.length} new continents, skipped ${continents.length - newContinents.length} existing`);
  return { success: true, count: newContinents.length, skipped: continents.length - newContinents.length };
}

async function syncCountries(supabase: any, language: string = 'en') {
  console.log(`Starting countries sync (language: ${language})...`);
  
  const countries = await fetchFromOxilor('countries', {}, language);
  console.log(`Fetched ${countries.length} countries`);

  // Получаем существующие страны
  const { data: existing } = await supabase
    .from('geo_countries')
    .select('id');
  
  const existingIds = new Set(existing?.map((c: any) => c.id) || []);
  
  // Фильтруем только новые страны
  const newCountries = countries.filter(c => !existingIds.has(c.id));
  
  if (newCountries.length === 0) {
    console.log('No new countries to insert');
    return { success: true, count: 0, skipped: countries.length };
  }

  const countriesToInsert = newCountries.map(c => ({
    id: c.id,
    name: c.name,
    code: c.countryCode,
    continent_code: c.continentCode,
    latitude: c.latitude,
    longitude: c.longitude,
    population: c.population,
    timezone: c.timezone,
    multilingual: {
      [language]: c.name
    }
  }));

  const { error } = await supabase
    .from('geo_countries')
    .insert(countriesToInsert);

  if (error) {
    throw new Error(`Error inserting countries: ${error.message}`);
  }

  console.log(`Successfully synced ${newCountries.length} new countries, skipped ${countries.length - newCountries.length} existing`);
  return { success: true, count: newCountries.length, skipped: countries.length - newCountries.length };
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

  let totalRegions = 0;

  // Для каждой страны получаем регионы
  for (const country of countries) {
    console.log(`Fetching regions for country: ${country.code}`);
    
    try {
      const regions = await fetchWithPagination('regions', {
        type: 'division1',
        countryCode: country.code,
      }, language);

      console.log(`Fetched ${regions.length} regions for ${country.code}`);

      if (regions.length > 0) {
        // Получаем существующие регионы для этой страны
        const { data: existing } = await supabase
          .from('geo_regions')
          .select('id')
          .eq('country_code', country.code);
        
        const existingIds = new Set(existing?.map((r: any) => r.id) || []);
        
        // Фильтруем только новые регионы
        const newRegions = regions.filter(r => !existingIds.has(r.id));
        
        if (newRegions.length === 0) {
          console.log(`No new regions for ${country.code}`);
          continue;
        }

        const regionsToInsert = newRegions.map(r => ({
          id: r.id,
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

        const { error } = await supabase
          .from('geo_regions')
          .insert(regionsToInsert);

        if (error) {
          console.error(`Error inserting regions for ${country.code}: ${error.message}`);
        } else {
          totalRegions += newRegions.length;
          console.log(`Inserted ${newRegions.length} new regions for ${country.code}, skipped ${regions.length - newRegions.length} existing`);
        }
      }
    } catch (error) {
      console.error(`Error processing regions for ${country.code}:`, error);
    }
  }

  console.log(`Successfully synced ${totalRegions} regions`);
  return { success: true, count: totalRegions };
}

async function syncCities(supabase: any, countryCode?: string, language: string = 'en') {
  console.log(`Starting cities sync (language: ${language})...`, countryCode ? `for country: ${countryCode}` : 'for all countries');
  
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
  const BATCH_SIZE = 100; // Уменьшенный размер батча для предотвращения таймаутов

  // Для каждой страны получаем города
  for (const country of countries) {
    console.log(`Fetching cities for country: ${country.code}`);
    
    try {
      const cities = await fetchWithPagination('regions', {
        type: 'city',
        countryCode: country.code,
      }, language);

      console.log(`Fetched ${cities.length} cities for ${country.code}`);

      if (cities.length > 0) {
        console.log(`Starting to insert ${cities.length} cities in batches of ${BATCH_SIZE}`);
        
        // Получаем существующие города для этой страны
        const { data: existing } = await supabase
          .from('geo_cities')
          .select('id')
          .eq('country_code', country.code);
        
        const existingIds = new Set(existing?.map((c: any) => c.id) || []);
        
        // Фильтруем только новые города
        const newCities = cities.filter(c => !existingIds.has(c.id));
        
        if (newCities.length === 0) {
          console.log(`No new cities for ${country.code}, skipped ${cities.length} existing`);
          continue;
        }
        
        console.log(`Found ${newCities.length} new cities for ${country.code}, skipping ${cities.length - newCities.length} existing`);
        
        // Разбиваем на батчи для более надежной вставки
        for (let i = 0; i < newCities.length; i += BATCH_SIZE) {
          const batch = newCities.slice(i, i + BATCH_SIZE);
          
          console.log(`Preparing batch ${Math.floor(i / BATCH_SIZE) + 1}: ${batch.length} cities`);
          
          const citiesToInsert = batch.map(c => ({
            id: c.id,
            name: c.name,
            country_code: c.countryCode,
            division1_code: c.division1Code,
            latitude: c.latitude,
            longitude: c.longitude,
            population: c.population,
            timezone: c.timezone,
            multilingual: {
              [language]: c.name
            }
          }));

          console.log(`Inserting batch to database...`);
          
          const { error } = await supabase
            .from('geo_cities')
            .insert(citiesToInsert);

          if (error) {
            console.error(`Error inserting cities batch for ${country.code}: ${error.message}`);
            console.error('Error details:', error);
          } else {
            totalCities += batch.length;
            console.log(`✓ Successfully inserted batch: ${batch.length} cities, total so far: ${totalCities}`);
          }
        }
        
        console.log(`Completed inserting cities for ${country.code}: ${newCities.length} new cities`);
      }
    } catch (error) {
      console.error(`Error processing cities for ${country.code}:`, error);
    }
  }

  console.log(`Successfully synced ${totalCities} cities`);
  return { success: true, count: totalCities };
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
