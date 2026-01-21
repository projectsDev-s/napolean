import { supabase } from '../lib/supabase'
import type { Usuario, NovoUsuarioForm } from '../types/database'

export const usuariosService = {
  async listar(): Promise<Usuario[]> {
    const { data, error } = await supabase
      .from('equipe_usuarios')
      .select('*')
      .order('nome', { ascending: true })

    if (error) throw error
    return data || []
  },

  async buscar(termo: string): Promise<Usuario[]> {
    const { data, error } = await supabase
      .from('equipe_usuarios')
      .select('*')
      .or(`nome.ilike.%${termo}%,email.ilike.%${termo}%,telefone.ilike.%${termo}%,empresa.ilike.%${termo}%`)
      .order('nome', { ascending: true })

    if (error) throw error
    return data || []
  },

  async obter(id: string): Promise<Usuario | null> {
    const { data, error } = await supabase
      .from('equipe_usuarios')
      .select('*')
      .eq('id', id)
      .single()

    if (error) throw error
    return data
  },

  async criar(usuario: NovoUsuarioForm): Promise<Usuario> {
    const { data, error } = await supabase
      .from('equipe_usuarios')
      .insert([usuario])
      .select()
      .single()

    if (error) throw error
    return data
  },

  async atualizar(id: string, usuario: Partial<NovoUsuarioForm>): Promise<Usuario> {
    const { data, error } = await supabase
      .from('equipe_usuarios')
      .update({ ...usuario, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()

    if (error) throw error
    return data
  },

  async deletar(id: string): Promise<void> {
    const { error } = await supabase
      .from('equipe_usuarios')
      .delete()
      .eq('id', id)

    if (error) throw error
  },

  async listarGestores(): Promise<Usuario[]> {
    const { data, error } = await supabase
      .from('equipe_usuarios')
      .select('*')
      .in('tipo', ['admin', 'master'])
      .order('nome', { ascending: true })

    if (error) throw error
    return data || []
  },
}
