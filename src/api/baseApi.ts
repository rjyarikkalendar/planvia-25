
import { supabase } from "@/integrations/supabase/client";
import { ApiResponse } from './types';
import { Database } from "@/integrations/supabase/types";

// Valid table names
type ValidTableName = 'places' | 'trip_plans' | 'trip_plan_places';

// Base API class
export class BaseApi<
  T = any,
  CreateType extends Record<string, any> = any,
  UpdateType extends Record<string, any> = any
> {
  protected tableName: ValidTableName;

  constructor(tableName: ValidTableName) {
    this.tableName = tableName;
  }

  // Get all records
  async getAll(): Promise<ApiResponse<T[]>> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      return { success: true, data: data as T[] };
    } catch (error) {
      console.error(`Error getting all ${this.tableName}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to get ${this.tableName}`
      };
    }
  }

  // Get record by ID
  async getById(id: string): Promise<ApiResponse<T>> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      
      return { success: true, data: data as T };
    } catch (error) {
      console.error(`Error getting ${this.tableName} with id ${id}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to get ${this.tableName} with id ${id}`
      };
    }
  }

  // Create new record
  async create(item: CreateType): Promise<ApiResponse<T>> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .insert(item as any)
        .select()
        .single();

      if (error) throw error;
      
      return { success: true, data: data as T };
    } catch (error) {
      console.error(`Error creating ${this.tableName}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to create ${this.tableName}`
      };
    }
  }

  // Update record
  async update(id: string, item: UpdateType): Promise<ApiResponse<T>> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .update(item as any)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      
      return { success: true, data: data as T };
    } catch (error) {
      console.error(`Error updating ${this.tableName} with id ${id}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to update ${this.tableName} with id ${id}`
      };
    }
  }

  // Delete record
  async delete(id: string): Promise<ApiResponse<null>> {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      return { success: true, data: null };
    } catch (error) {
      console.error(`Error deleting ${this.tableName} with id ${id}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to delete ${this.tableName} with id ${id}`
      };
    }
  }
}
