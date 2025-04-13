
import { supabase } from "@/integrations/supabase/client";
import { ApiResponse } from "./types";

// Define a type for valid table names to avoid TypeScript errors
type ValidTableName = 'places' | 'trip_plans' | 'trip_plan_places';

// Базовый класс для работы с API
export class BaseApi<T = any, CreateType = any, UpdateType = any> {
  protected tableName: ValidTableName;

  constructor(tableName: ValidTableName) {
    this.tableName = tableName;
  }

  // Получение списка всех записей
  async getAll(): Promise<ApiResponse<T[]>> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select('*');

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

  // Получение записи по ID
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

  // Создание новой записи
  async create(item: CreateType): Promise<ApiResponse<T>> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .insert(item as any)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data: data as T, message: `${this.tableName} created successfully` };
    } catch (error) {
      console.error(`Error creating ${this.tableName}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to create ${this.tableName}`
      };
    }
  }

  // Обновление записи
  async update(id: string, item: UpdateType): Promise<ApiResponse<T>> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .update(item as any)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data: data as T, message: `${this.tableName} updated successfully` };
    } catch (error) {
      console.error(`Error updating ${this.tableName} with id ${id}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to update ${this.tableName} with id ${id}`
      };
    }
  }

  // Удаление записи
  async delete(id: string): Promise<ApiResponse<void>> {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .delete()
        .eq('id', id);

      if (error) throw error;
      return { success: true, message: `${this.tableName} deleted successfully` };
    } catch (error) {
      console.error(`Error deleting ${this.tableName} with id ${id}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to delete ${this.tableName} with id ${id}`
      };
    }
  }
}
