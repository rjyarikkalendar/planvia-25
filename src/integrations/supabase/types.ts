export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      app_limits: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: number
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: number
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      app_promo_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          language: string | null
          page_path: string | null
          platform: string | null
        }
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          language?: string | null
          page_path?: string | null
          platform?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          language?: string | null
          page_path?: string | null
          platform?: string | null
        }
        Relationships: []
      }
      app_store_transactions: {
        Row: {
          created_at: string
          environment: string
          expires_date: string
          original_transaction_id: string
          payload: Json
          product_id: string
          purchase_date: string
          revocation_date: string | null
          transaction_id: string
          user_id: string
          web_order_line_item_id: string | null
        }
        Insert: {
          created_at?: string
          environment: string
          expires_date: string
          original_transaction_id: string
          payload: Json
          product_id: string
          purchase_date: string
          revocation_date?: string | null
          transaction_id: string
          user_id: string
          web_order_line_item_id?: string | null
        }
        Update: {
          created_at?: string
          environment?: string
          expires_date?: string
          original_transaction_id?: string
          payload?: Json
          product_id?: string
          purchase_date?: string
          revocation_date?: string | null
          transaction_id?: string
          user_id?: string
          web_order_line_item_id?: string | null
        }
        Relationships: []
      }
      backup_places: {
        Row: {
          address: string | null
          city: string | null
          country: string | null
          country_code: string | null
          created_at: string
          google_place_id: string
          id: string
          latitude: number | null
          longitude: number | null
          name: string
          photos: string[] | null
          place_details: Json | null
          rating: number | null
          types: string[] | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          city?: string | null
          country?: string | null
          country_code?: string | null
          created_at?: string
          google_place_id: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          name: string
          photos?: string[] | null
          place_details?: Json | null
          rating?: number | null
          types?: string[] | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          country?: string | null
          country_code?: string | null
          created_at?: string
          google_place_id?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          photos?: string[] | null
          place_details?: Json | null
          rating?: number | null
          types?: string[] | null
          updated_at?: string
        }
        Relationships: []
      }
      banners: {
        Row: {
          button: string | null
          created_at: string
          description: string | null
          id: string
          image: string
          index: number
          link_url: string | null
          object_id: string | null
          object_type: Database["public"]["Enums"]["object_type"]
          title: string
          type: string
          updated_at: string
        }
        Insert: {
          button?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image: string
          index: number
          link_url?: string | null
          object_id?: string | null
          object_type: Database["public"]["Enums"]["object_type"]
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          button?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image?: string
          index?: number
          link_url?: string | null
          object_id?: string | null
          object_type?: Database["public"]["Enums"]["object_type"]
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      blg_articles: {
        Row: {
          article_created_at: string | null
          article_updated_at: string | null
          content_html: string | null
          faq_json_ld: Json | null
          hero_image_url: string | null
          id: number
          json_ld: Json | null
          language_code: string | null
          meta_description: string | null
          previous_slugs: string[]
          slug: string
          synced_at: string
          title: string
        }
        Insert: {
          article_created_at?: string | null
          article_updated_at?: string | null
          content_html?: string | null
          faq_json_ld?: Json | null
          hero_image_url?: string | null
          id: number
          json_ld?: Json | null
          language_code?: string | null
          meta_description?: string | null
          previous_slugs?: string[]
          slug: string
          synced_at?: string
          title: string
        }
        Update: {
          article_created_at?: string | null
          article_updated_at?: string | null
          content_html?: string | null
          faq_json_ld?: Json | null
          hero_image_url?: string | null
          id?: number
          json_ld?: Json | null
          language_code?: string | null
          meta_description?: string | null
          previous_slugs?: string[]
          slug?: string
          synced_at?: string
          title?: string
        }
        Relationships: []
      }
      blg_sync_state: {
        Row: {
          consecutive_429: number
          gone_ids: number[]
          id: number
          last_run_at: string | null
          lease_until: string | null
          list_complete: boolean
          list_offset: number
          next_allowed_at: string | null
        }
        Insert: {
          consecutive_429?: number
          gone_ids?: number[]
          id?: number
          last_run_at?: string | null
          lease_until?: string | null
          list_complete?: boolean
          list_offset?: number
          next_allowed_at?: string | null
        }
        Update: {
          consecutive_429?: number
          gone_ids?: number[]
          id?: number
          last_run_at?: string | null
          lease_until?: string | null
          list_complete?: boolean
          list_offset?: number
          next_allowed_at?: string | null
        }
        Relationships: []
      }
      bulk_sync_jobs: {
        Row: {
          countries: Json
          current_country: string | null
          done: boolean
          finished_at: string | null
          id: string
          language: string | null
          max_cities: number | null
          started_at: string
          total: number
          updated_at: string
        }
        Insert: {
          countries?: Json
          current_country?: string | null
          done?: boolean
          finished_at?: string | null
          id: string
          language?: string | null
          max_cities?: number | null
          started_at?: string
          total?: number
          updated_at?: string
        }
        Update: {
          countries?: Json
          current_country?: string | null
          done?: boolean
          finished_at?: string | null
          id?: string
          language?: string | null
          max_cities?: number | null
          started_at?: string
          total?: number
          updated_at?: string
        }
        Relationships: []
      }
      concierge_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          trip_plan_id: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          trip_plan_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          trip_plan_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "concierge_messages_trip_plan_id_fkey"
            columns: ["trip_plan_id"]
            isOneToOne: false
            referencedRelation: "trip_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      geo_cities: {
        Row: {
          aliases: string[]
          country_code: string
          created_at: string | null
          division1_code: string | null
          id: number
          is_popular: boolean
          latitude: number | null
          longitude: number | null
          multilingual: Json | null
          name: string
          popularity_rank: number | null
          population: string | null
          timezone: string | null
          updated_at: string | null
        }
        Insert: {
          aliases?: string[]
          country_code: string
          created_at?: string | null
          division1_code?: string | null
          id: number
          is_popular?: boolean
          latitude?: number | null
          longitude?: number | null
          multilingual?: Json | null
          name: string
          popularity_rank?: number | null
          population?: string | null
          timezone?: string | null
          updated_at?: string | null
        }
        Update: {
          aliases?: string[]
          country_code?: string
          created_at?: string | null
          division1_code?: string | null
          id?: number
          is_popular?: boolean
          latitude?: number | null
          longitude?: number | null
          multilingual?: Json | null
          name?: string
          popularity_rank?: number | null
          population?: string | null
          timezone?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_country_city"
            columns: ["country_code"]
            isOneToOne: false
            referencedRelation: "geo_countries"
            referencedColumns: ["code"]
          },
        ]
      }
      geo_continents: {
        Row: {
          code: string
          created_at: string | null
          id: number
          latitude: number | null
          longitude: number | null
          multilingual: Json | null
          name: string
          updated_at: string | null
        }
        Insert: {
          code: string
          created_at?: string | null
          id: number
          latitude?: number | null
          longitude?: number | null
          multilingual?: Json | null
          name: string
          updated_at?: string | null
        }
        Update: {
          code?: string
          created_at?: string | null
          id?: number
          latitude?: number | null
          longitude?: number | null
          multilingual?: Json | null
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      geo_countries: {
        Row: {
          aliases: string[]
          code: string
          continent_code: string
          created_at: string | null
          id: number
          is_popular: boolean
          latitude: number | null
          longitude: number | null
          multilingual: Json | null
          name: string
          popularity_rank: number | null
          population: string | null
          timezone: string | null
          updated_at: string | null
        }
        Insert: {
          aliases?: string[]
          code: string
          continent_code: string
          created_at?: string | null
          id: number
          is_popular?: boolean
          latitude?: number | null
          longitude?: number | null
          multilingual?: Json | null
          name: string
          popularity_rank?: number | null
          population?: string | null
          timezone?: string | null
          updated_at?: string | null
        }
        Update: {
          aliases?: string[]
          code?: string
          continent_code?: string
          created_at?: string | null
          id?: number
          is_popular?: boolean
          latitude?: number | null
          longitude?: number | null
          multilingual?: Json | null
          name?: string
          popularity_rank?: number | null
          population?: string | null
          timezone?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_continent"
            columns: ["continent_code"]
            isOneToOne: false
            referencedRelation: "geo_continents"
            referencedColumns: ["code"]
          },
        ]
      }
      geo_country_budget: {
        Row: {
          budget_max: number
          budget_mid: number
          budget_min: number
          country_code: string
          created_at: string
          currency: string
          notes: string | null
          source: string
          updated_at: string
        }
        Insert: {
          budget_max: number
          budget_mid: number
          budget_min: number
          country_code: string
          created_at?: string
          currency?: string
          notes?: string | null
          source?: string
          updated_at?: string
        }
        Update: {
          budget_max?: number
          budget_mid?: number
          budget_min?: number
          country_code?: string
          created_at?: string
          currency?: string
          notes?: string | null
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      geo_regions: {
        Row: {
          code: string
          country_code: string
          created_at: string | null
          id: number
          latitude: number | null
          longitude: number | null
          multilingual: Json | null
          name: string
          population: string | null
          timezone: string | null
          updated_at: string | null
        }
        Insert: {
          code: string
          country_code: string
          created_at?: string | null
          id: number
          latitude?: number | null
          longitude?: number | null
          multilingual?: Json | null
          name: string
          population?: string | null
          timezone?: string | null
          updated_at?: string | null
        }
        Update: {
          code?: string
          country_code?: string
          created_at?: string | null
          id?: number
          latitude?: number | null
          longitude?: number | null
          multilingual?: Json | null
          name?: string
          population?: string | null
          timezone?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_country"
            columns: ["country_code"]
            isOneToOne: false
            referencedRelation: "geo_countries"
            referencedColumns: ["code"]
          },
        ]
      }
      google_places_cache: {
        Row: {
          country_code: string | null
          created_at: string
          data: Json
          expires_at: string
          fetched_at: string
          formatted_address: string | null
          google_place_id: string
          hit_count: number
          last_hit_at: string | null
          latitude: number | null
          longitude: number | null
          name: string | null
          source: string
          updated_at: string
        }
        Insert: {
          country_code?: string | null
          created_at?: string
          data: Json
          expires_at?: string
          fetched_at?: string
          formatted_address?: string | null
          google_place_id: string
          hit_count?: number
          last_hit_at?: string | null
          latitude?: number | null
          longitude?: number | null
          name?: string | null
          source?: string
          updated_at?: string
        }
        Update: {
          country_code?: string | null
          created_at?: string
          data?: Json
          expires_at?: string
          fetched_at?: string
          formatted_address?: string | null
          google_place_id?: string
          hit_count?: number
          last_hit_at?: string | null
          latitude?: number | null
          longitude?: number | null
          name?: string | null
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      mapbox_directions_cache: {
        Row: {
          cache_key: string
          created_at: string
          distance_meters: number
          duration_seconds: number
          expires_at: string
          fetched_at: string
          from_lat: number
          from_lng: number
          geometry: Json
          hit_count: number
          last_hit_at: string
          profile: string
          to_lat: number
          to_lng: number
        }
        Insert: {
          cache_key: string
          created_at?: string
          distance_meters: number
          duration_seconds: number
          expires_at?: string
          fetched_at?: string
          from_lat: number
          from_lng: number
          geometry: Json
          hit_count?: number
          last_hit_at?: string
          profile?: string
          to_lat: number
          to_lng: number
        }
        Update: {
          cache_key?: string
          created_at?: string
          distance_meters?: number
          duration_seconds?: number
          expires_at?: string
          fetched_at?: string
          from_lat?: number
          from_lng?: number
          geometry?: Json
          hit_count?: number
          last_hit_at?: string
          profile?: string
          to_lat?: number
          to_lng?: number
        }
        Relationships: []
      }
      places: {
        Row: {
          address: string | null
          created_at: string | null
          description: string | null
          google_place_id: string | null
          id: string
          latitude: number | null
          longitude: number | null
          multilingual: Json | null
          name: string
          needs_geocoding: boolean
          phone: string | null
          photos: string[] | null
          place_details: Json | null
          rating: number | null
          types: string[] | null
          updated_at: string | null
          website: string | null
        }
        Insert: {
          address?: string | null
          created_at?: string | null
          description?: string | null
          google_place_id?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          multilingual?: Json | null
          name: string
          needs_geocoding?: boolean
          phone?: string | null
          photos?: string[] | null
          place_details?: Json | null
          rating?: number | null
          types?: string[] | null
          updated_at?: string | null
          website?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string | null
          description?: string | null
          google_place_id?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          multilingual?: Json | null
          name?: string
          needs_geocoding?: boolean
          phone?: string | null
          photos?: string[] | null
          place_details?: Json | null
          rating?: number | null
          types?: string[] | null
          updated_at?: string | null
          website?: string | null
        }
        Relationships: []
      }
      plan_creation_log: {
        Row: {
          created_at: string
          fingerprint: string | null
          id: string
          ip_hash: string | null
          trip_plan_id: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          fingerprint?: string | null
          id?: string
          ip_hash?: string | null
          trip_plan_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          fingerprint?: string | null
          id?: string
          ip_hash?: string | null
          trip_plan_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email_verification_code: string | null
          email_verification_expires_at: string | null
          email_verified: boolean
          email_verified_at: string | null
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
          username: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email_verification_code?: string | null
          email_verification_expires_at?: string | null
          email_verified?: boolean
          email_verified_at?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email_verification_code?: string | null
          email_verification_expires_at?: string | null
          email_verified?: boolean
          email_verified_at?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      subscription_features: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          platforms: string[]
          sort_order: number
          text: Json
          tier: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          platforms?: string[]
          sort_order?: number
          text?: Json
          tier?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          platforms?: string[]
          sort_order?: number
          text?: Json
          tier?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscription_plans: {
        Row: {
          created_at: string
          currency: string
          id: string
          ios_product_id: string | null
          is_active: boolean
          is_default: boolean
          months: number
          name: Json
          price_cents: number
          sort_order: number
          tier: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          currency?: string
          id: string
          ios_product_id?: string | null
          is_active?: boolean
          is_default?: boolean
          months: number
          name?: Json
          price_cents: number
          sort_order?: number
          tier?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          ios_product_id?: string | null
          is_active?: boolean
          is_default?: boolean
          months?: number
          name?: Json
          price_cents?: number
          sort_order?: number
          tier?: string
          updated_at?: string
        }
        Relationships: []
      }
      trip_plan_places: {
        Row: {
          created_at: string | null
          day_number: number
          id: string
          order_number: number
          place_id: string | null
          trip_plan_id: string | null
        }
        Insert: {
          created_at?: string | null
          day_number: number
          id?: string
          order_number: number
          place_id?: string | null
          trip_plan_id?: string | null
        }
        Update: {
          created_at?: string | null
          day_number?: number
          id?: string
          order_number?: number
          place_id?: string | null
          trip_plan_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_plan_places_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_plan_places_trip_plan_id_fkey"
            columns: ["trip_plan_id"]
            isOneToOne: false
            referencedRelation: "trip_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_plans: {
        Row: {
          access: Database["public"]["Enums"]["access"] | null
          cache_seed: number
          created_at: string | null
          days_generated: number
          description: string | null
          expires_at: string | null
          generation_error: string | null
          generation_status: string
          id: string
          location: Json | null
          location_radius_km: number
          location_region: string | null
          location_type: string | null
          multilingual: Json | null
          name: string
          photos: string[] | null
          session_fingerprint: string | null
          total_days_planned: number | null
          updated_at: string | null
          user_id: string | null
          views_count: number
        }
        Insert: {
          access?: Database["public"]["Enums"]["access"] | null
          cache_seed?: number
          created_at?: string | null
          days_generated?: number
          description?: string | null
          expires_at?: string | null
          generation_error?: string | null
          generation_status?: string
          id?: string
          location?: Json | null
          location_radius_km?: number
          location_region?: string | null
          location_type?: string | null
          multilingual?: Json | null
          name: string
          photos?: string[] | null
          session_fingerprint?: string | null
          total_days_planned?: number | null
          updated_at?: string | null
          user_id?: string | null
          views_count?: number
        }
        Update: {
          access?: Database["public"]["Enums"]["access"] | null
          cache_seed?: number
          created_at?: string | null
          days_generated?: number
          description?: string | null
          expires_at?: string | null
          generation_error?: string | null
          generation_status?: string
          id?: string
          location?: Json | null
          location_radius_km?: number
          location_region?: string | null
          location_type?: string | null
          multilingual?: Json | null
          name?: string
          photos?: string[] | null
          session_fingerprint?: string | null
          total_days_planned?: number | null
          updated_at?: string | null
          user_id?: string | null
          views_count?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_subscriptions: {
        Row: {
          apple_environment: string | null
          apple_original_transaction_id: string | null
          apple_product_id: string | null
          apple_signed_date: string | null
          apple_transaction_id: string | null
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          plan_tier: string
          revoked_at: string | null
          source: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          apple_environment?: string | null
          apple_original_transaction_id?: string | null
          apple_product_id?: string | null
          apple_signed_date?: string | null
          apple_transaction_id?: string | null
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan_tier?: string
          revoked_at?: string | null
          source?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          apple_environment?: string | null
          apple_original_transaction_id?: string | null
          apple_product_id?: string | null
          apple_signed_date?: string | null
          apple_transaction_id?: string | null
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan_tier?: string
          revoked_at?: string | null
          source?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      warm_cache_jobs: {
        Row: {
          cities: Json
          completed: Json
          completed_count: number
          created_at: string
          current_city: string | null
          days_per_plan: number
          error: string | null
          failed_count: number
          filters: Json | null
          finished_at: string | null
          id: string
          last_heartbeat: string
          mode: string
          requested_by: string | null
          started_at: string | null
          status: string
          submitted_at: string
          total_plans: number
          updated_at: string
        }
        Insert: {
          cities?: Json
          completed?: Json
          completed_count?: number
          created_at?: string
          current_city?: string | null
          days_per_plan?: number
          error?: string | null
          failed_count?: number
          filters?: Json | null
          finished_at?: string | null
          id?: string
          last_heartbeat?: string
          mode: string
          requested_by?: string | null
          started_at?: string | null
          status?: string
          submitted_at?: string
          total_plans: number
          updated_at?: string
        }
        Update: {
          cities?: Json
          completed?: Json
          completed_count?: number
          created_at?: string
          current_city?: string | null
          days_per_plan?: number
          error?: string | null
          failed_count?: number
          filters?: Json | null
          finished_at?: string | null
          id?: string
          last_heartbeat?: string
          mode?: string
          requested_by?: string | null
          started_at?: string | null
          status?: string
          submitted_at?: string
          total_plans?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      blg_claim_lease: {
        Args: never
        Returns: {
          consecutive_429: number
          gone_ids: number[]
          id: number
          last_run_at: string | null
          lease_until: string | null
          list_complete: boolean
          list_offset: number
          next_allowed_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "blg_sync_state"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      can_create_plan: {
        Args: { _fingerprint: string; _ip_hash: string; _user_id: string }
        Returns: Json
      }
      city_counts_by_country: {
        Args: never
        Returns: {
          cities: number
          country_code: string
        }[]
      }
      delete_user_account_data: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      get_app_limit: {
        Args: { _default: number; _key: string }
        Returns: number
      }
      has_active_subscription: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_plan_views: { Args: { plan_id: string }; Returns: undefined }
      log_plan_creation: {
        Args: {
          _fingerprint: string
          _ip_hash: string
          _trip_plan_id: string
          _user_id: string
        }
        Returns: undefined
      }
      normalize_plan_days: { Args: { p_plan_id: string }; Returns: undefined }
      recalc_total_days_planned: {
        Args: { p_plan_id: string }
        Returns: undefined
      }
      unaccent: { Args: { "": string }; Returns: string }
    }
    Enums: {
      access: "ALL" | "PERSON" | "TEMPORARY"
      app_role: "admin" | "moderator" | "user"
      object_type: "plan" | "sellers" | "hotel" | "event" | "partner"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      access: ["ALL", "PERSON", "TEMPORARY"],
      app_role: ["admin", "moderator", "user"],
      object_type: ["plan", "sellers", "hotel", "event", "partner"],
    },
  },
} as const
