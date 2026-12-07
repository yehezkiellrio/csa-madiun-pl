export type Division = 'D1' | 'D2' | 'D3' | 'Lain'
export type DataStatus = 'PL Resmi' | 'Promo Aktif' | 'Ref. Trx'
export type SyncStatus = 'running' | 'succeeded' | 'failed'
/** PostgreSQL DATE, serialized as YYYY-MM-DD. */
export type SqlDate = string

export interface Product {
  sku_code: string
  sku_alias: string | null
  product_name: string
  division: Division
  gp_code: string | null
  brand_report: string | null
  brand: string
  category: string
  data_status: DataStatus
  last_trx_date: SqlDate | null
  unit: string
  conversion_factor: number | null
  conversion_unit: string | null
  packaging_info: string | null
  base_pricelist: number
  reg_discount_formula: string | null
  promo_price: number | null
  promo_discount_formula: string | null
  promo_min_qty: string | null
  promo_bonus_text: string | null
  promo_valid_until: SqlDate | null
  image_path: string | null
  is_active: boolean
}
export interface PriceTier {
  id: string
  sku_code: string
  tier_order: number
  tier_label: string
  min_qty_note: string | null
  discount_formula: string | null
  tier_price: number | null
  tier_converted_price: number | null
  is_active: boolean
}
export interface ProductWithTiers extends Product { price_tiers: PriceTier[] }
export interface PromoSummary {
  id: string
  promo_code: string
  division: Division
  brand: string
  program_title: string
  promo_summary: string
  min_order_note: string | null
  bonus_note: string | null
  valid_from: SqlDate | null
  valid_until: SqlDate | null
  is_active: boolean
}
export interface SyncLog {
  id: string
  source_filename: string
  status: SyncStatus
  started_at: string
  finished_at: string | null
  actor_id: string | null
  rows_processed: number
  error_message: string | null
}
type Fields<T> = { [K in keyof T]: T[K] }
type Table<R, Required extends keyof R, Relationships extends unknown[] = []> = {
  Row: Fields<R>
  Insert: Fields<Pick<R, Required> & Partial<Omit<R, Required>>>
  Update: Partial<Fields<R>>
  Relationships: Relationships
}
export type Database = {
  public: {
    Tables: {
      products: Table<Product, 'sku_code' | 'product_name' | 'division' | 'brand' | 'category' | 'data_status' | 'unit' | 'base_pricelist'>
      price_tiers: Table<PriceTier, 'sku_code' | 'tier_order' | 'tier_label', [{
        foreignKeyName: 'price_tiers_sku_code_fkey'
        columns: ['sku_code']
        isOneToOne: false
        referencedRelation: 'products'
        referencedColumns: ['sku_code']
      }]>
      promo_summaries: Table<PromoSummary, 'promo_code' | 'division' | 'brand' | 'program_title' | 'promo_summary'>
      sync_logs: Table<SyncLog, 'source_filename'>
    }
    Views: Record<never, never>
    Functions: { is_catalog_admin: { Args: Record<never, never>; Returns: boolean } }
    Enums: { division_code: Division; product_status: DataStatus; sync_status: SyncStatus }
    CompositeTypes: Record<never, never>
  }
}
