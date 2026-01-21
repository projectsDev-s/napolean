import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://pvbibgtwrkjkynmtfjiz.supabase.co'
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB2YmliZ3R3cmtqa3lubXRmaml6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwODM4NTksImV4cCI6MjA3OTY1OTg1OX0.OskDi2dHLBmgopHmmXM3zmtX76gYw4gGZtiVD7idTh0'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// Verificar se as credenciais foram configuradas
export const isSupabaseConfigured = () => {
  return SUPABASE_URL.includes('supabase.co') && SUPABASE_ANON_KEY.length > 0
}
