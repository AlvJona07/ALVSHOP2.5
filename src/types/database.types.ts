
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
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
            "branding_settings": {
                  Row: {
                    "accent_color": string,"button_radius": string,"button_style": string,"christmas_mode": boolean,"favicon_url": string | null,"footer_description": string,"hero_cta_text": string,"hero_cta_url": string,"hero_media_type": string,"hero_media_url": string | null,"hero_subtitle": string,"hero_title": string,"id": number,"logo_url": string | null,"maintenance_mode": boolean,"primary_color": string,"snow_enabled": boolean,"store_name": string,"updated_at": string,"whatsapp_message": string,"whatsapp_number": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accent_color"?: string,"button_radius"?: string,"button_style"?: string,"christmas_mode"?: boolean,"favicon_url"?: string | null,"footer_description"?: string,"hero_cta_text"?: string,"hero_cta_url"?: string,"hero_media_type"?: string,"hero_media_url"?: string | null,"hero_subtitle"?: string,"hero_title"?: string,"id"?: number,"logo_url"?: string | null,"maintenance_mode"?: boolean,"primary_color"?: string,"snow_enabled"?: boolean,"store_name"?: string,"updated_at"?: string,"whatsapp_message"?: string,"whatsapp_number"?: string
                  }
                  Update: {
                    "accent_color"?: string,"button_radius"?: string,"button_style"?: string,"christmas_mode"?: boolean,"favicon_url"?: string | null,"footer_description"?: string,"hero_cta_text"?: string,"hero_cta_url"?: string,"hero_media_type"?: string,"hero_media_url"?: string | null,"hero_subtitle"?: string,"hero_title"?: string,"id"?: number,"logo_url"?: string | null,"maintenance_mode"?: boolean,"primary_color"?: string,"snow_enabled"?: boolean,"store_name"?: string,"updated_at"?: string,"whatsapp_message"?: string,"whatsapp_number"?: string
                  }
                  Relationships: [
                    
                  ]
                },"store_announcements": {
                  Row: {
                    "active_services_note": string | null,"created_at": string,"cta_primary_text": string,"cta_primary_url": string | null,"cta_secondary_text": string | null,"icon_type": string,"id": string,"is_active": boolean,"kind": string,"message": string,"pause_purchases": boolean,"sort_order": number,"subtitle": string | null,"target_label": string,"target_scope": string,"title": string,"updated_at": string,"whatsapp_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active_services_note"?: string | null,"created_at"?: string,"cta_primary_text"?: string,"cta_primary_url"?: string | null,"cta_secondary_text"?: string | null,"icon_type"?: string,"id"?: string,"is_active"?: boolean,"kind"?: string,"message": string,"pause_purchases"?: boolean,"sort_order"?: number,"subtitle"?: string | null,"target_label"?: string,"target_scope"?: string,"title": string,"updated_at"?: string,"whatsapp_url"?: string | null
                  }
                  Update: {
                    "active_services_note"?: string | null,"created_at"?: string,"cta_primary_text"?: string,"cta_primary_url"?: string | null,"cta_secondary_text"?: string | null,"icon_type"?: string,"id"?: string,"is_active"?: boolean,"kind"?: string,"message"?: string,"pause_purchases"?: boolean,"sort_order"?: number,"subtitle"?: string | null,"target_label"?: string,"target_scope"?: string,"title"?: string,"updated_at"?: string,"whatsapp_url"?: string | null
                  }
                  Relationships: []
                },"catalog_custom_fields": {
                  Row: {
                    "field_key": string,"field_type": Database["public"]['Enums']["field_type"],"id": string,"is_required": boolean,"item_id": string,"label": string,"max_length": number,"placeholder": string | null,"sort_order": number,"use_player_validator": boolean,"validation": Database["public"]['Enums']["field_validation"]
                  }
                  ComputedFields: never
                  Insert: {
                    "field_key": string,"field_type"?: Database["public"]['Enums']["field_type"],"id"?: string,"is_required"?: boolean,"item_id": string,"label": string,"max_length"?: number,"placeholder"?: string | null,"sort_order"?: number,"use_player_validator"?: boolean,"validation"?: Database["public"]['Enums']["field_validation"]
                  }
                  Update: {
                    "field_key"?: string,"field_type"?: Database["public"]['Enums']["field_type"],"id"?: string,"is_required"?: boolean,"item_id"?: string,"label"?: string,"max_length"?: number,"placeholder"?: string | null,"sort_order"?: number,"use_player_validator"?: boolean,"validation"?: Database["public"]['Enums']["field_validation"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "catalog_custom_fields_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "catalog_items"
      referencedColumns: ["id"]
    }
                  ]
                },"catalog_items": {
                  Row: {
                    "created_at": string,"delivery_note": string | null,"description": string | null,"external_meta": NonNullable<Json>,"external_product_id": string | null,"external_provider": string | null,"has_children": boolean,"id": string,"image_url": string | null,"is_active": boolean,"is_featured": boolean,"level": Database["public"]['Enums']["catalog_level"],"name": string,"parent_id": string | null,"slug": string,"sort_order": number,"stock_batch_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"delivery_note"?: string | null,"description"?: string | null,"external_meta"?: NonNullable<Json>,"external_product_id"?: string | null,"external_provider"?: string | null,"has_children"?: boolean,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"is_featured"?: boolean,"level": Database["public"]['Enums']["catalog_level"],"name": string,"parent_id"?: string | null,"slug": string,"sort_order"?: number,"stock_batch_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"delivery_note"?: string | null,"description"?: string | null,"external_meta"?: NonNullable<Json>,"external_product_id"?: string | null,"external_provider"?: string | null,"has_children"?: boolean,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"is_featured"?: boolean,"level"?: Database["public"]['Enums']["catalog_level"],"name"?: string,"parent_id"?: string | null,"slug"?: string,"sort_order"?: number,"stock_batch_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "catalog_items_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "catalog_items"
      referencedColumns: ["id"]
    }
                  ]
                },"catalog_prices": {
                  Row: {
                    "item_id": string,"price_usd": number,"rank": Database["public"]['Enums']["customer_rank"]
                  }
                  ComputedFields: never
                  Insert: {
                    "item_id": string,"price_usd": number,"rank": Database["public"]['Enums']["customer_rank"]
                  }
                  Update: {
                    "item_id"?: string,"price_usd"?: number,"rank"?: Database["public"]['Enums']["customer_rank"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "catalog_prices_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "catalog_items"
      referencedColumns: ["id"]
    }
                  ]
                },"coupon_redemptions": {
                  Row: {
                    "coupon_id": string,"created_at": string,"id": string,"kind": string,"order_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coupon_id": string,"created_at"?: string,"id"?: string,"kind": string,"order_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "coupon_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"order_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupon_redemptions_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fk_coupon_redemptions_order"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"description": string | null,"discount_percent": number | null,"grants_rank": Database["public"]['Enums']["customer_rank"] | null,"id": string,"is_active": boolean,"max_uses_global": number | null,"max_uses_per_user": number,"rank_duration_days": number | null,"rank_duration_type": Database["public"]['Enums']["rank_duration"] | null,"rank_until": string | null,"uses_count": number,"valid_until": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"discount_percent"?: number | null,"grants_rank"?: Database["public"]['Enums']["customer_rank"] | null,"id"?: string,"is_active"?: boolean,"max_uses_global"?: number | null,"max_uses_per_user"?: number,"rank_duration_days"?: number | null,"rank_duration_type"?: Database["public"]['Enums']["rank_duration"] | null,"rank_until"?: string | null,"uses_count"?: number,"valid_until"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"discount_percent"?: number | null,"grants_rank"?: Database["public"]['Enums']["customer_rank"] | null,"id"?: string,"is_active"?: boolean,"max_uses_global"?: number | null,"max_uses_per_user"?: number,"rank_duration_days"?: number | null,"rank_duration_type"?: Database["public"]['Enums']["rank_duration"] | null,"rank_until"?: string | null,"uses_count"?: number,"valid_until"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupons_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupons_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"currencies": {
                  Row: {
                    "code": string,"decimals": number,"is_active": boolean,"name": string,"rate_to_usd": number,"sort_order": number,"symbol": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"decimals"?: number,"is_active"?: boolean,"name": string,"rate_to_usd": number,"sort_order"?: number,"symbol"?: string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"decimals"?: number,"is_active"?: boolean,"name"?: string,"rate_to_usd"?: number,"sort_order"?: number,"symbol"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"external_approved_products": {
                  Row: {
                    "created_at": string,"external_product_id": string,"id": string,"is_approved": boolean,"meta": NonNullable<Json>,"name": string,"provider": string,"provider_currency": string,"provider_price": number,"section": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"external_product_id": string,"id"?: string,"is_approved"?: boolean,"meta"?: NonNullable<Json>,"name": string,"provider"?: string,"provider_currency"?: string,"provider_price"?: number,"section"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"external_product_id"?: string,"id"?: string,"is_approved"?: boolean,"meta"?: NonNullable<Json>,"name"?: string,"provider"?: string,"provider_currency"?: string,"provider_price"?: number,"section"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"external_integrations": {
                  Row: {
                    "base_url": string | null,"body_template": NonNullable<Json>,"created_at": string,"headers_template": NonNullable<Json>,"http_method": string,"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["integration_kind"],"last_checked_at": string | null,"last_status": string | null,"name": string,"response_mapping": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "base_url"?: string | null,"body_template"?: NonNullable<Json>,"created_at"?: string,"headers_template"?: NonNullable<Json>,"http_method"?: string,"id"?: string,"is_active"?: boolean,"kind": Database["public"]['Enums']["integration_kind"],"last_checked_at"?: string | null,"last_status"?: string | null,"name": string,"response_mapping"?: NonNullable<Json>
                  }
                  Update: {
                    "base_url"?: string | null,"body_template"?: NonNullable<Json>,"created_at"?: string,"headers_template"?: NonNullable<Json>,"http_method"?: string,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["integration_kind"],"last_checked_at"?: string | null,"last_status"?: string | null,"name"?: string,"response_mapping"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"feed_comments": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"post_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"post_id": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"post_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feed_comments_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "feed_posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_comments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_comments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"feed_likes": {
                  Row: {
                    "created_at": string,"post_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"post_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"post_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feed_likes_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "feed_posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_likes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_likes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"feed_posts": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"author_id": string,"caption": string,"comments_count": number,"created_at": string,"id": string,"image_url": string | null,"kind": Database["public"]['Enums']["post_kind"],"likes_count": number,"order_id": string | null,"rejection_reason": string | null,"status": Database["public"]['Enums']["post_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"author_id": string,"caption"?: string,"comments_count"?: number,"created_at"?: string,"id"?: string,"image_url"?: string | null,"kind"?: Database["public"]['Enums']["post_kind"],"likes_count"?: number,"order_id"?: string | null,"rejection_reason"?: string | null,"status"?: Database["public"]['Enums']["post_status"]
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"author_id"?: string,"caption"?: string,"comments_count"?: number,"created_at"?: string,"id"?: string,"image_url"?: string | null,"kind"?: Database["public"]['Enums']["post_kind"],"likes_count"?: number,"order_id"?: string | null,"rejection_reason"?: string | null,"status"?: Database["public"]['Enums']["post_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "feed_posts_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_posts_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feed_posts_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"likes_packages": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"likes_amount": number,"name": string,"price_usd": number,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"likes_amount": number,"name": string,"price_usd": number,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"likes_amount"?: number,"name"?: string,"price_usd"?: number,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"kind": string,"read_at": string | null,"title": string,"url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"kind": string,"read_at"?: string | null,"title": string,"url"?: string | null,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"read_at"?: string | null,"title"?: string,"url"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "admin_notes": string | null,"applied_coupon_id": string | null,"applied_rank": Database["public"]['Enums']["customer_rank"],"completed_at": string | null,"created_at": string,"currency_code": string,"custom_field_values": NonNullable<Json>,"delivery_message": string | null,"discount_amount": number,"exchange_rate": number,"id": string,"item_id": string | null,"item_snapshot": NonNullable<Json>,"net_paid_amount": number,"net_paid_local": number,"paid_at": string | null,"payment_kind": Database["public"]['Enums']["payment_kind"],"payment_method_id": string | null,"payment_reference": string | null,"processed_by": string | null,"quantity": number,"receipt_path": string | null,"refunded_amount": number,"rejection_reason": string | null,"status": Database["public"]['Enums']["order_status"],"subtotal_amount": number,"unit_price_usd": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_notes"?: string | null,"applied_coupon_id"?: string | null,"applied_rank": Database["public"]['Enums']["customer_rank"],"completed_at"?: string | null,"created_at"?: string,"currency_code": string,"custom_field_values"?: NonNullable<Json>,"delivery_message"?: string | null,"discount_amount"?: number,"exchange_rate": number,"id"?: string,"item_id"?: string | null,"item_snapshot": NonNullable<Json>,"net_paid_amount": number,"net_paid_local": number,"paid_at"?: string | null,"payment_kind": Database["public"]['Enums']["payment_kind"],"payment_method_id"?: string | null,"payment_reference"?: string | null,"processed_by"?: string | null,"quantity"?: number,"receipt_path"?: string | null,"refunded_amount"?: number,"rejection_reason"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"subtotal_amount": number,"unit_price_usd": number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "admin_notes"?: string | null,"applied_coupon_id"?: string | null,"applied_rank"?: Database["public"]['Enums']["customer_rank"],"completed_at"?: string | null,"created_at"?: string,"currency_code"?: string,"custom_field_values"?: NonNullable<Json>,"delivery_message"?: string | null,"discount_amount"?: number,"exchange_rate"?: number,"id"?: string,"item_id"?: string | null,"item_snapshot"?: NonNullable<Json>,"net_paid_amount"?: number,"net_paid_local"?: number,"paid_at"?: string | null,"payment_kind"?: Database["public"]['Enums']["payment_kind"],"payment_method_id"?: string | null,"payment_reference"?: string | null,"processed_by"?: string | null,"quantity"?: number,"receipt_path"?: string | null,"refunded_amount"?: number,"rejection_reason"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"subtotal_amount"?: number,"unit_price_usd"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_applied_coupon_id_fkey"
      columns: ["applied_coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_currency_code_fkey"
      columns: ["currency_code"]
isOneToOne: false
      referencedRelation: "currencies"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "orders_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "catalog_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_payment_method_id_fkey"
      columns: ["payment_method_id"]
isOneToOne: false
      referencedRelation: "payment_methods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_processed_by_fkey"
      columns: ["processed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_processed_by_fkey"
      columns: ["processed_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_links_pool": {
                  Row: {
                    "amount": number,"assigned_order_id": string | null,"created_at": string,"currency_code": string,"id": string,"status": Database["public"]['Enums']["link_status"],"url": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"assigned_order_id"?: string | null,"created_at"?: string,"currency_code": string,"id"?: string,"status"?: Database["public"]['Enums']["link_status"],"url": string,"used_at"?: string | null
                  }
                  Update: {
                    "amount"?: number,"assigned_order_id"?: string | null,"created_at"?: string,"currency_code"?: string,"id"?: string,"status"?: Database["public"]['Enums']["link_status"],"url"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_links_pool_assigned_order_id_fkey"
      columns: ["assigned_order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_links_pool_currency_code_fkey"
      columns: ["currency_code"]
isOneToOne: false
      referencedRelation: "currencies"
      referencedColumns: ["code"]
    }
                  ]
                },"payment_methods": {
                  Row: {
                    "account_details": NonNullable<Json>,"allow_checkout": boolean,"allow_topup": boolean,"auto_verify": boolean,"binance_email": string | null,"binance_pay_id": string | null,"created_at": string,"currency_code": string,"id": string,"instructions": string | null,"is_active": boolean,"kind": Database["public"]['Enums']["payment_kind"],"logo_url": string | null,"name": string,"qr_image_url": string | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_details"?: NonNullable<Json>,"allow_checkout"?: boolean,"allow_topup"?: boolean,"auto_verify"?: boolean,"binance_email"?: string | null,"binance_pay_id"?: string | null,"created_at"?: string,"currency_code": string,"id"?: string,"instructions"?: string | null,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["payment_kind"],"logo_url"?: string | null,"name": string,"qr_image_url"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "account_details"?: NonNullable<Json>,"allow_checkout"?: boolean,"allow_topup"?: boolean,"auto_verify"?: boolean,"binance_email"?: string | null,"binance_pay_id"?: string | null,"created_at"?: string,"currency_code"?: string,"id"?: string,"instructions"?: string | null,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["payment_kind"],"logo_url"?: string | null,"name"?: string,"qr_image_url"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_methods_currency_code_fkey"
      columns: ["currency_code"]
isOneToOne: false
      referencedRelation: "currencies"
      referencedColumns: ["code"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "admin_permissions": NonNullable<Json>,"age": number | null,"avatar_url": string | null,"base_rank": Database["public"]['Enums']["customer_rank"],"bio": string | null,"country": string | null,"created_at": string,"email": string,"full_name": string,"id": string,"is_guest": boolean,"is_suspended": boolean,"mfa_required": boolean,"nickname": string | null,"rank": Database["public"]['Enums']["customer_rank"],"rank_expires_at": string | null,"role": Database["public"]['Enums']["user_role"],"updated_at": string,"whatsapp_country_code": string,"whatsapp_number": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_permissions"?: NonNullable<Json>,"age"?: number | null,"avatar_url"?: string | null,"base_rank"?: Database["public"]['Enums']["customer_rank"],"bio"?: string | null,"country"?: string | null,"created_at"?: string,"email": string,"full_name": string,"id": string,"is_guest"?: boolean,"is_suspended"?: boolean,"mfa_required"?: boolean,"nickname"?: string | null,"rank"?: Database["public"]['Enums']["customer_rank"],"rank_expires_at"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string,"whatsapp_country_code"?: string,"whatsapp_number"?: string
                  }
                  Update: {
                    "admin_permissions"?: NonNullable<Json>,"age"?: number | null,"avatar_url"?: string | null,"base_rank"?: Database["public"]['Enums']["customer_rank"],"bio"?: string | null,"country"?: string | null,"created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"is_guest"?: boolean,"is_suspended"?: boolean,"mfa_required"?: boolean,"nickname"?: string | null,"rank"?: Database["public"]['Enums']["customer_rank"],"rank_expires_at"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string,"whatsapp_country_code"?: string,"whatsapp_number"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"last_used_at": string | null,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"last_used_at"?: string | null,"p256dh": string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"last_used_at"?: string | null,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"social_links": {
                  Row: {
                    "created_at": string,"icon_url": string | null,"id": string,"is_active": boolean,"label": string,"sort_order": number,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"icon_url"?: string | null,"id"?: string,"is_active"?: boolean,"label": string,"sort_order"?: number,"url": string
                  }
                  Update: {
                    "created_at"?: string,"icon_url"?: string | null,"id"?: string,"is_active"?: boolean,"label"?: string,"sort_order"?: number,"url"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stories": {
                  Row: {
                    "author_id": string,"caption": string | null,"created_at": string,"expires_at": string,"id": string,"media_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"caption"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"media_url": string
                  }
                  Update: {
                    "author_id"?: string,"caption"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"media_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stories_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stories_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"support_messages": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"sender_id": string | null,"sender_kind": Database["public"]['Enums']["sender_kind"],"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"sender_id"?: string | null,"sender_kind": Database["public"]['Enums']["sender_kind"],"ticket_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"sender_id"?: string | null,"sender_kind"?: Database["public"]['Enums']["sender_kind"],"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_messages_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"support_tickets": {
                  Row: {
                    "assigned_to": string | null,"created_at": string,"guest_email": string | null,"guest_whatsapp": string | null,"id": string,"is_guest": boolean,"last_message_at": string,"otp_verified_at": string | null,"reason": string,"status": Database["public"]['Enums']["ticket_status"],"target_user_id": string | null,"ticket_number": number,"unread_admin": number,"unread_user": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"created_at"?: string,"guest_email"?: string | null,"guest_whatsapp"?: string | null,"id"?: string,"is_guest"?: boolean,"last_message_at"?: string,"otp_verified_at"?: string | null,"reason": string,"status"?: Database["public"]['Enums']["ticket_status"],"target_user_id"?: string | null,"ticket_number"?: never,"unread_admin"?: number,"unread_user"?: number,"user_id": string
                  }
                  Update: {
                    "assigned_to"?: string | null,"created_at"?: string,"guest_email"?: string | null,"guest_whatsapp"?: string | null,"id"?: string,"is_guest"?: boolean,"last_message_at"?: string,"otp_verified_at"?: string | null,"reason"?: string,"status"?: Database["public"]['Enums']["ticket_status"],"target_user_id"?: string | null,"ticket_number"?: never,"unread_admin"?: number,"unread_user"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_tickets_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_target_user_id_fkey"
      columns: ["target_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_target_user_id_fkey"
      columns: ["target_user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"wallet_topup_requests": {
                  Row: {
                    "amount_local": number,"amount_usd": number,"created_at": string,"currency_code": string,"exchange_rate": number,"id": string,"payment_method_id": string | null,"receipt_path": string | null,"reference": string | null,"rejection_reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"source": Database["public"]['Enums']["topup_source"],"status": Database["public"]['Enums']["topup_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_local": number,"amount_usd": number,"created_at"?: string,"currency_code": string,"exchange_rate": number,"id"?: string,"payment_method_id"?: string | null,"receipt_path"?: string | null,"reference"?: string | null,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"source"?: Database["public"]['Enums']["topup_source"],"status"?: Database["public"]['Enums']["topup_status"],"user_id": string
                  }
                  Update: {
                    "amount_local"?: number,"amount_usd"?: number,"created_at"?: string,"currency_code"?: string,"exchange_rate"?: number,"id"?: string,"payment_method_id"?: string | null,"receipt_path"?: string | null,"reference"?: string | null,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"source"?: Database["public"]['Enums']["topup_source"],"status"?: Database["public"]['Enums']["topup_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wallet_topup_requests_currency_code_fkey"
      columns: ["currency_code"]
isOneToOne: false
      referencedRelation: "currencies"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "wallet_topup_requests_payment_method_id_fkey"
      columns: ["payment_method_id"]
isOneToOne: false
      referencedRelation: "payment_methods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_topup_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_topup_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_topup_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_topup_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"wallet_transactions": {
                  Row: {
                    "amount": number,"balance_after": number | null,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"order_id": string | null,"reference": string | null,"status": Database["public"]['Enums']["wallet_tx_status"],"topup_id": string | null,"type": Database["public"]['Enums']["wallet_tx_type"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"balance_after"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"order_id"?: string | null,"reference"?: string | null,"status"?: Database["public"]['Enums']["wallet_tx_status"],"topup_id"?: string | null,"type": Database["public"]['Enums']["wallet_tx_type"],"user_id": string
                  }
                  Update: {
                    "amount"?: number,"balance_after"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"order_id"?: string | null,"reference"?: string | null,"status"?: Database["public"]['Enums']["wallet_tx_status"],"topup_id"?: string | null,"type"?: Database["public"]['Enums']["wallet_tx_type"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wallet_transactions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_transactions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_transactions_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_transactions_topup_id_fkey"
      columns: ["topup_id"]
isOneToOne: false
      referencedRelation: "wallet_topup_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_transactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_transactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"wallets": {
                  Row: {
                    "balance": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "balance"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "balance"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wallets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "public_profiles": {
                  Row: {
                    "avatar_url": string | null,"bio": string | null,"country": string | null,"created_at": string,"display_name": string | null,"id": string,"nickname": string | null,"rank": Database["public"]['Enums']["customer_rank"] | null,"rank_expires_at": string | null,"role": Database["public"]['Enums']["user_role"]
                  }
                  ComputedFields: never
                  Insert: {
                           "avatar_url"?: string | null,"bio"?: string | null,"country"?: string | null,"created_at"?: string | null,"display_name"?: never,"id"?: string | null,"nickname"?: string | null,"rank"?: never,"rank_expires_at"?: never,"role"?: Database["public"]['Enums']["user_role"] | null
                         }
                        Update: {
                           "avatar_url"?: string | null,"bio"?: string | null,"country"?: string | null,"created_at"?: string | null,"display_name"?: never,"id"?: string | null,"nickname"?: string | null,"rank"?: never,"rank_expires_at"?: never,"role"?: Database["public"]['Enums']["user_role"] | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_add_stock_items":
{ Args: { "p_batch_id": string,"p_items": Json }; Returns: number
                           },
"admin_adjust_balance":
{ Args: { "p_amount": number,"p_reason": string,"p_user_id": string }; Returns: Json
                           },
"admin_binance_bot_stats":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"admin_close_ticket":
{ Args: { "p_closed"?: boolean,"p_ticket_id": string }; Returns: undefined
                           },
"admin_create_post":
{ Args: { "p_caption": string,"p_image_url": string,"p_order_id"?: string }; Returns: string
                           },
"admin_dashboard_stats":
{ Args: { "p_from"?: string,"p_to"?: string }; Returns: Json
                           },
"admin_delete_integration_credential":
{ Args: { "p_credential_id": string }; Returns: undefined
                           },
"admin_delete_stock_batch":
{ Args: { "p_batch_id": string }; Returns: undefined
                           },
"admin_delete_stock_item":
{ Args: { "p_item_id": string }; Returns: undefined
                           },
"admin_get_item_costs":
{ Args: { "p_item_ids": (string)[] }; Returns: {
              "cost_usd": number,"item_id": string
            }[]
                           },
"admin_list_audit_logs":
{ Args: { "p_limit"?: number,"p_offset"?: number }; Returns: {
              "action": string,"actor_id": string,"created_at": string,"details": Json,"id": string,"target_id": string,"target_type": string
            }[]
                           },
"admin_list_integration_credential_keys":
{ Args: { "p_integration_id": string }; Returns: {
              "created_at": string,"id": string,"key_name": string,"rotated_at": string
            }[]
                           },
"admin_list_stock_batches":
{ Args: Record<PropertyKey, never>; Returns: {
              "assigned": number,"available": number,"created_at": string,"description": string,"expired": number,"id": string,"is_active": boolean,"name": string,"service": string,"warranty": number
            }[]
                           },
"admin_list_stock_items":
{ Args: { "p_batch_id": string,"p_limit"?: number,"p_offset"?: number,"p_status"?: Database["public"]['Enums']["stock_status"] }; Returns: {
              "account_login": string,"assigned_at": string,"assigned_user_id": string,"created_at": string,"expires_on": string,"id": string,"notes": string,"order_id": string,"profile_name": string,"status": Database["public"]['Enums']["stock_status"]
            }[]
                           },
"admin_moderate_post":
{ Args: { "p_approve": boolean,"p_post_id": string,"p_reason"?: string }; Returns: Json
                           },
"admin_refund_order":
{ Args: { "p_amount": number,"p_order_id": string,"p_reason": string }; Returns: Json
                           },
"admin_review_topup":
{ Args: { "p_approve": boolean,"p_reason"?: string,"p_topup_id": string }; Returns: Json
                           },
"admin_set_item_cost":
{ Args: { "p_cost": number,"p_item_id": string }; Returns: undefined
                           },
"admin_set_stock_item_status":
{ Args: { "p_item_id": string,"p_status": Database["public"]['Enums']["stock_status"] }; Returns: undefined
                           },
"admin_set_user_rank":
{ Args: { "p_expires_at"?: string,"p_rank": Database["public"]['Enums']["customer_rank"],"p_user_id": string }; Returns: Json
                           },
"admin_set_user_role":
{ Args: { "p_permissions"?: Json,"p_role": Database["public"]['Enums']["user_role"],"p_user_id": string }; Returns: Json
                           },
"admin_set_user_suspended":
{ Args: { "p_reason"?: string,"p_suspended": boolean,"p_user_id": string }; Returns: Json
                           },
"admin_update_order_status":
{ Args: { "p_delivery_message"?: string,"p_order_id": string,"p_reason"?: string,"p_status": Database["public"]['Enums']["order_status"] }; Returns: Json
                           },
"admin_update_user":
{ Args: { "p_age": number,"p_country": string,"p_full_name": string,"p_nickname": string,"p_user_id": string,"p_whatsapp_country_code": string,"p_whatsapp_number": string }; Returns: undefined
                           },
"admin_upsert_stock_batch":
{ Args: { "p_description": string,"p_id": string,"p_is_active"?: boolean,"p_name": string,"p_service": string }; Returns: string
                           },
"can_access_topic":
{ Args: { "p_topic": string }; Returns: boolean
                           },
"catalog_item_meta":
{ Args: { "p_item_ids": (string)[] }; Returns: {
              "item_id": string,"price_usd": number,"stock_available": number
            }[]
                           },
"create_order":
{ Args: { "p_coupon_code"?: string,"p_currency": string,"p_custom_fields"?: Json,"p_item_id": string,"p_payment_kind": Database["public"]['Enums']["payment_kind"],"p_payment_method_id"?: string,"p_payment_reference"?: string,"p_quantity": number,"p_receipt_path"?: string }; Returns: Json
                           },
"create_support_ticket":
{ Args: { "p_guest_email"?: string,"p_guest_whatsapp"?: string,"p_message": string,"p_reason": string }; Returns: Json
                           },
"current_rank":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["customer_rank"]
                           },
"effective_rank":
{ Args: { "p_base": Database["public"]['Enums']["customer_rank"],"p_expires": string,"p_rank": Database["public"]['Enums']["customer_rank"] }; Returns: Database["public"]['Enums']["customer_rank"]
                           },
"has_admin_permission":
{ Args: { "p_permission": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_main_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_nickname_available":
{ Args: { "p_nickname": string }; Returns: boolean
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[] }; Returns: number
                           },
"mark_ticket_read":
{ Args: { "p_ticket_id": string }; Returns: undefined
                           },
"redeem_code":
{ Args: { "p_code": string }; Returns: Json
                           },
"request_topup":
{ Args: { "p_amount_local": number,"p_payment_method_id": string,"p_receipt_path"?: string,"p_reference"?: string }; Returns: Json
                           },
"resolve_login_identifier":
{ Args: { "p_identifier": string }; Returns: string
                           },
"revert_expired_ranks":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"send_support_message":
{ Args: { "p_body": string,"p_ticket_id": string }; Returns: Json
                           },
"share_order_success":
{ Args: { "p_caption"?: string,"p_order_id": string }; Returns: string
                           },
"svc_bootstrap_main_admin":
{ Args: { "p_email": string }; Returns: string
                           },
"svc_consume_password_reset":
{ Args: { "p_admin_id": string,"p_ticket_id": string }; Returns: string
                           },
"svc_create_password_otp":
{ Args: { "p_admin_id": string,"p_channel": string,"p_otp_hash": string,"p_ticket_id": string,"p_user_id": string }; Returns: string
                           },
"svc_find_account_for_recovery":
{ Args: { "p_email": string,"p_whatsapp": string }; Returns: {
              "email": string,"user_id": string,"whatsapp": string
            }[]
                           },
"svc_get_integration_credentials":
{ Args: { "p_integration_id": string }; Returns: {
              "key_name": string,"secret_cipher": string
            }[]
                           },
"svc_get_order_delivery":
{ Args: { "p_is_admin"?: boolean,"p_order_id": string,"p_user_id": string }; Returns: {
              "account_login": string,"expires_on": string,"pin_cipher": string,"profile_name": string,"secret_cipher": string
            }[]
                           },
"svc_get_stock_secret":
{ Args: { "p_admin_id": string,"p_item_id": string }; Returns: {
              "account_login": string,"pin_cipher": string,"secret_cipher": string
            }[]
                           },
"svc_is_binance_tx_redeemed":
{ Args: { "p_tx_id": string }; Returns: boolean
                           },
"svc_redeem_binance_tx":
{ Args: { "p_amount": number,"p_currency": string,"p_order_id": string,"p_purpose": Database["public"]['Enums']["binance_purpose"],"p_raw"?: Json,"p_tolerance"?: number,"p_tx_id": string,"p_user_id": string }; Returns: Json
                           },
"svc_upsert_integration_credential":
{ Args: { "p_admin_id"?: string,"p_integration_id": string,"p_key_name": string,"p_secret_cipher": string }; Returns: string
                           },
"svc_verify_password_otp":
{ Args: { "p_otp_hash": string,"p_ticket_id": string }; Returns: Json
                           },
"word_count":
{ Args: { "p_text": string }; Returns: number
                           }
          }
          Enums: {
            "binance_purpose": "order"|"topup","catalog_level": "category"|"subcategory"|"product"|"subproduct","customer_rank": "cliente_g4"|"cliente_g3"|"cliente_g2"|"cliente_g1"|"cliente_especial"|"revendedor_g4"|"revendedor_g3"|"revendedor_g2"|"revendedor_g1"|"revendedor_especial","field_type": "email"|"password"|"player_id"|"text"|"custom","field_validation": "numbers"|"letters"|"alphanumeric"|"email"|"any","integration_kind": "player_validator"|"provider"|"binance_pay"|"webhook","link_status": "available"|"used"|"disabled","order_status": "new"|"processing"|"completed"|"rejected","payment_kind": "wallet"|"binance_pay"|"manual","post_kind": "user_post"|"order_success"|"admin_post","post_status": "pending"|"approved"|"rejected","rank_duration": "permanent"|"limited","sender_kind": "user"|"guest"|"admin"|"system","stock_status": "available"|"assigned"|"warranty"|"expired","ticket_status": "open"|"pending_otp"|"closed","topup_source": "manual"|"binance_pay","topup_status": "pending"|"credited"|"rejected","user_role": "admin_principal"|"admin_secundario"|"user","wallet_tx_status": "credited"|"pending"|"rejected","wallet_tx_type": "topup_binance"|"topup_manual"|"purchase"|"refund"|"admin_adjust"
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
            "binance_purpose": ["order", "topup"],"catalog_level": ["category", "subcategory", "product", "subproduct"],"customer_rank": ["cliente_g4", "cliente_g3", "cliente_g2", "cliente_g1", "cliente_especial", "revendedor_g4", "revendedor_g3", "revendedor_g2", "revendedor_g1", "revendedor_especial"],"field_type": ["email", "password", "player_id", "text", "custom"],"field_validation": ["numbers", "letters", "alphanumeric", "email", "any"],"integration_kind": ["player_validator", "provider", "binance_pay", "webhook"],"link_status": ["available", "used", "disabled"],"order_status": ["new", "processing", "completed", "rejected"],"payment_kind": ["wallet", "binance_pay", "manual"],"post_kind": ["user_post", "order_success", "admin_post"],"post_status": ["pending", "approved", "rejected"],"rank_duration": ["permanent", "limited"],"sender_kind": ["user", "guest", "admin", "system"],"stock_status": ["available", "assigned", "warranty", "expired"],"ticket_status": ["open", "pending_otp", "closed"],"topup_source": ["manual", "binance_pay"],"topup_status": ["pending", "credited", "rejected"],"user_role": ["admin_principal", "admin_secundario", "user"],"wallet_tx_status": ["credited", "pending", "rejected"],"wallet_tx_type": ["topup_binance", "topup_manual", "purchase", "refund", "admin_adjust"]
          }
        }
} as const
