
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_user_id": string | null,"created_at": string,"details": NonNullable<Json>,"id": number,"tenant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_user_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: never,"tenant_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_user_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: never,"tenant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "created_at": string,"description": string,"ends_at": string | null,"flyer_path": string | null,"id": string,"slug": string,"starts_at": string,"status": string,"tenant_id": string,"title": string,"updated_at": string,"venue_address": string,"venue_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"ends_at"?: string | null,"flyer_path"?: string | null,"id"?: string,"slug": string,"starts_at": string,"status"?: string,"tenant_id": string,"title": string,"updated_at"?: string,"venue_address"?: string,"venue_name"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"ends_at"?: string | null,"flyer_path"?: string | null,"id"?: string,"slug"?: string,"starts_at"?: string,"status"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"venue_address"?: string,"venue_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "id": string,"kind": string,"line_total": number,"name": string,"order_id": string,"price_tier_id": string | null,"quantity": number,"sellable_id": string,"tenant_id": string,"unit_price": number,"units_per_purchase": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"kind": string,"line_total": number,"name": string,"order_id": string,"price_tier_id"?: string | null,"quantity": number,"sellable_id": string,"tenant_id": string,"unit_price": number,"units_per_purchase": number
                  }
                  Update: {
                    "id"?: string,"kind"?: string,"line_total"?: number,"name"?: string,"order_id"?: string,"price_tier_id"?: string | null,"quantity"?: number,"sellable_id"?: string,"tenant_id"?: string,"unit_price"?: number,"units_per_purchase"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_tenant_id_fkey"
      columns: ["order_id","tenant_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "order_items_price_tier_id_fkey"
      columns: ["price_tier_id"]
isOneToOne: false
      referencedRelation: "price_tiers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_sellable_id_tenant_id_fkey"
      columns: ["sellable_id","tenant_id"]
isOneToOne: false
      referencedRelation: "sellables"
      referencedColumns: ["id","tenant_id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "buyer_email": string,"buyer_name": string,"buyer_phone": string,"created_at": string,"event_id": string,"expires_at": string | null,"fee_bps": number,"id": string,"paid_at": string | null,"platform_fee": number,"service_fee": number,"service_fee_mode": string,"source": string,"status": string,"subtotal": number,"tenant_id": string,"total": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "buyer_email": string,"buyer_name": string,"buyer_phone"?: string,"created_at"?: string,"event_id": string,"expires_at"?: string | null,"fee_bps": number,"id"?: string,"paid_at"?: string | null,"platform_fee": number,"service_fee": number,"service_fee_mode": string,"source"?: string,"status"?: string,"subtotal": number,"tenant_id": string,"total": number,"updated_at"?: string
                  }
                  Update: {
                    "buyer_email"?: string,"buyer_name"?: string,"buyer_phone"?: string,"created_at"?: string,"event_id"?: string,"expires_at"?: string | null,"fee_bps"?: number,"id"?: string,"paid_at"?: string | null,"platform_fee"?: number,"service_fee"?: number,"service_fee_mode"?: string,"source"?: string,"status"?: string,"subtotal"?: number,"tenant_id"?: string,"total"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_event_id_tenant_id_fkey"
      columns: ["event_id","tenant_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "orders_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"price_tiers": {
                  Row: {
                    "created_at": string,"ends_at": string | null,"id": string,"name": string,"price": number,"quota": number | null,"sellable_id": string,"sort_order": number,"starts_at": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at"?: string | null,"id"?: string,"name": string,"price": number,"quota"?: number | null,"sellable_id": string,"sort_order"?: number,"starts_at"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string | null,"id"?: string,"name"?: string,"price"?: number,"quota"?: number | null,"sellable_id"?: string,"sort_order"?: number,"starts_at"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "price_tiers_sellable_id_tenant_id_fkey"
      columns: ["sellable_id","tenant_id"]
isOneToOne: false
      referencedRelation: "sellables"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "price_tiers_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"sellables": {
                  Row: {
                    "created_at": string,"description": string,"event_id": string | null,"id": string,"is_active": boolean,"kind": string,"max_per_order": number,"name": string,"price": number,"sort_order": number,"stock": number,"tenant_id": string,"units_per_purchase": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"event_id"?: string | null,"id"?: string,"is_active"?: boolean,"kind": string,"max_per_order"?: number,"name": string,"price": number,"sort_order"?: number,"stock": number,"tenant_id": string,"units_per_purchase"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"event_id"?: string | null,"id"?: string,"is_active"?: boolean,"kind"?: string,"max_per_order"?: number,"name"?: string,"price"?: number,"sort_order"?: number,"stock"?: number,"tenant_id"?: string,"units_per_purchase"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sellables_event_id_tenant_id_fkey"
      columns: ["event_id","tenant_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "sellables_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_domains": {
                  Row: {
                    "created_at": string,"hostname": string,"id": string,"tenant_id": string,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"hostname": string,"id"?: string,"tenant_id": string,"verified_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"hostname"?: string,"id"?: string,"tenant_id"?: string,"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_domains_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_invitations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"id": string,"invited_by": string | null,"role": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"id"?: string,"invited_by"?: string | null,"role": string,"tenant_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"id"?: string,"invited_by"?: string | null,"role"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_invitations_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_members": {
                  Row: {
                    "created_at": string,"role": string,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"role": string,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: string,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_members_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenants": {
                  Row: {
                    "created_at": string,"fee_bps": number,"id": string,"logo_url": string | null,"name": string,"primary_color": string,"service_fee_mode": string,"slug": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fee_bps"?: number,"id"?: string,"logo_url"?: string | null,"name": string,"primary_color"?: string,"service_fee_mode"?: string,"slug": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"fee_bps"?: number,"id"?: string,"logo_url"?: string | null,"name"?: string,"primary_color"?: string,"service_fee_mode"?: string,"slug"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_pending_invitations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"admin_create_tenant":
{ Args: { "p_fee_bps"?: number,"p_name": string,"p_owner_email": string,"p_slug": string }; Returns: string
                           },
"admin_set_tenant_fee":
{ Args: { "p_fee_bps": number,"p_tenant_id": string }; Returns: undefined
                           },
"admin_set_tenant_status":
{ Args: { "p_status": string,"p_tenant_id": string }; Returns: undefined
                           },
"get_event_offer":
{ Args: { "p_event_id": string }; Returns: Json
                           },
"get_order_summary":
{ Args: { "p_order_id": string }; Returns: Json
                           },
"invite_member":
{ Args: { "p_email": string,"p_role": string,"p_tenant_id": string }; Returns: string
                           },
"list_tenant_members":
{ Args: { "p_tenant_id": string }; Returns: {
              "created_at": string,"email": string,"role": string,"user_id": string
            }[]
                           },
"reserve_order":
{ Args: { "p_buyer_email": string,"p_buyer_name": string,"p_buyer_phone": string,"p_event_id": string,"p_expected_total"?: number,"p_items": Json }; Returns: Json
                           },
"resolve_tenant":
{ Args: { "p_hostname"?: string,"p_slug"?: string }; Returns: {
              "id": string,"logo_url": string,"name": string,"primary_color": string,"slug": string
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
