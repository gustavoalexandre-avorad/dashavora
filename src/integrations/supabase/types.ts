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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_audit_logs: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          organization_id: string | null
          target_email: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          organization_id?: string | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          organization_id?: string | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_reports: {
        Row: {
          config: NonNullable<Json>
          connection_id: string
          created_at: string
          id: string
          name: string
          on_dashboard: boolean
          organization_id: string
          shared: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          connection_id: string
          created_at?: string
          id?: string
          name: string
          on_dashboard?: boolean
          organization_id: string
          shared?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          config?: NonNullable<Json>
          connection_id?: string
          created_at?: string
          id?: string
          name?: string
          on_dashboard?: boolean
          organization_id?: string
          shared?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_reports_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "pipedrive_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_reports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_states: {
        Row: {
          created_at: string
          organization_id: string
          return_origin: string | null
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          organization_id: string
          return_origin?: string | null
          state: string
          user_id: string
        }
        Update: {
          created_at?: string
          organization_id?: string
          return_origin?: string | null
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      organization_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          organization_id: string
          revoked_at: string | null
          role: Database["public"]["Enums"]["org_role"]
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          organization_id: string
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["org_role"]
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          organization_id?: string
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["org_role"]
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          full_name: string | null
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string | null
          organization_id: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          organization_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          contact_email: string | null
          created_at: string
          created_by: string
          hidden_tabs: string[]
          id: string
          max_users: number | null
          name: string
          phone: string | null
          responsible_name: string | null
          slug: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          created_at?: string
          created_by: string
          hidden_tabs?: string[]
          id?: string
          max_users?: number | null
          name: string
          phone?: string | null
          responsible_name?: string | null
          slug?: string | null
          status?: string
        }
        Update: {
          contact_email?: string | null
          created_at?: string
          created_by?: string
          hidden_tabs?: string[]
          id?: string
          max_users?: number | null
          name?: string
          phone?: string | null
          responsible_name?: string | null
          slug?: string | null
          status?: string
        }
        Relationships: []
      }
      pipedrive_connections: {
        Row: {
          api_domain: string | null
          attended_stage_id: number | null
          company_domain: string | null
          company_name: string | null
          connected_by: string
          created_at: string
          id: string
          last_synced_at: string | null
          organization_id: string
          pipedrive_user_name: string | null
          primary_pipeline_id: number | null
          scheduled_stage_id: number | null
          source_field_key: string | null
          status: string
          webhook_id: number | null
        }
        ComputedFields: never
        Insert: {
          api_domain?: string | null
          attended_stage_id?: number | null
          company_domain?: string | null
          company_name?: string | null
          connected_by: string
          created_at?: string
          id?: string
          last_synced_at?: string | null
          organization_id: string
          pipedrive_user_name?: string | null
          primary_pipeline_id?: number | null
          scheduled_stage_id?: number | null
          source_field_key?: string | null
          status?: string
          webhook_id?: number | null
        }
        Update: {
          api_domain?: string | null
          attended_stage_id?: number | null
          company_domain?: string | null
          company_name?: string | null
          connected_by?: string
          created_at?: string
          id?: string
          last_synced_at?: string | null
          organization_id?: string
          pipedrive_user_name?: string | null
          primary_pipeline_id?: number | null
          scheduled_stage_id?: number | null
          source_field_key?: string | null
          status?: string
          webhook_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pipedrive_connections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      pipedrive_events: {
        Row: {
          action: string
          connection_id: string
          deal_id: number
          event_key: string
          id: string
          occurred_at: string
          previous_stage_id: number | null
          received_at: string
          stage_id: number | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          connection_id: string
          deal_id: number
          event_key: string
          id?: string
          occurred_at: string
          previous_stage_id?: number | null
          received_at?: string
          stage_id?: number | null
          status?: string | null
        }
        Update: {
          action?: string
          connection_id?: string
          deal_id?: number
          event_key?: string
          id?: string
          occurred_at?: string
          previous_stage_id?: number | null
          received_at?: string
          stage_id?: number | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pipedrive_events_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "pipedrive_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      pipedrive_tokens: {
        Row: {
          access_token_enc: string
          connection_id: string
          expires_at: string
          refresh_lease_id: string | null
          refresh_lease_until: string | null
          refresh_token_enc: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token_enc: string
          connection_id: string
          expires_at: string
          refresh_lease_id?: string | null
          refresh_lease_until?: string | null
          refresh_token_enc: string
          updated_at?: string
        }
        Update: {
          access_token_enc?: string
          connection_id?: string
          expires_at?: string
          refresh_lease_id?: string | null
          refresh_lease_until?: string | null
          refresh_token_enc?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipedrive_tokens_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "pipedrive_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          active_connection_id: string | null
          active_organization_id: string | null
          default_filters: NonNullable<Json>
          favorite_kpis: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_connection_id?: string | null
          active_organization_id?: string | null
          default_filters?: NonNullable<Json>
          favorite_kpis?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          active_connection_id?: string | null
          active_organization_id?: string | null
          default_filters?: NonNullable<Json>
          favorite_kpis?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_organization_invitation: {
        Args: { _hash: string }
        Returns: string
      }
      acquire_pipedrive_refresh_lease: {
        Args: { _connection: string; _lease: string }
        Returns: boolean
      }
      admin_delete_organization: { Args: { _org: string }; Returns: undefined }
      client_members_with_accounts: {
        Args: { _org: string; _page?: number }
        Returns: Json
      }
      find_account_id_by_email: { Args: { _email: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_org_member: { Args: { _org: string; _user: string }; Returns: boolean }
      mutate_client_member: {
        Args: {
          _action: string
          _actor: string
          _email?: string
          _name?: string
          _org: string
          _role?: Database["public"]["Enums"]["org_role"]
          _target: string
        }
        Returns: undefined
      }
      org_role_of: {
        Args: { _org: string; _user: string }
        Returns: Database["public"]["Enums"]["org_role"]
      }
      platform_admin_overview: {
        Args: { _page?: number; _search?: string }
        Returns: Json
      }
      release_pipedrive_refresh_lease: {
        Args: { _connection: string; _lease: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
      org_role: "owner" | "manager" | "operator"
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
      app_role: ["admin", "user"],
      org_role: ["owner", "manager", "operator"],
    },
  },
} as const
