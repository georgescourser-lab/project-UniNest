'use server'

import { revalidatePath } from 'next/cache'
import { getCurrentUser } from '@/app/actions/authActions'
import { db } from '@/lib/cloudStore'

/** Saved homes, stored per verified user in public.favorites (follows the user across devices). */

export async function toggleFavorite(propertyId: number) {
  const user = await getCurrentUser()
  if (!user) return { error: 'Sign in to save homes.', isFavorite: false }

  const userId = String(user.id)
  const pid = Number(propertyId)
  try {
    const { data: existing, error: findErr } = await db()
      .from('favorites')
      .select('id')
      .eq('user_id', userId)
      .eq('property_id', pid)
      .maybeSingle()
    if (findErr) throw findErr

    let isFavorite: boolean
    if (existing) {
      const { error } = await db().from('favorites').delete().eq('id', existing.id)
      if (error) throw error
      isFavorite = false
    } else {
      const { error } = await db().from('favorites').insert({ user_id: userId, property_id: pid })
      if (error && !/duplicate/i.test(error.message)) throw error
      isFavorite = true
    }

    revalidatePath('/favorites')
    revalidatePath(`/property/${pid}`)
    return { success: true, isFavorite }
  } catch (err: any) {
    return { error: `Could not update saved homes: ${err?.message || 'database error'}` }
  }
}

export async function isPropertyFavorited(propertyId: number, userId?: string | null): Promise<boolean> {
  const uid = userId || (await getCurrentUser())?.id
  if (!uid || !Number.isFinite(Number(propertyId))) return false
  try {
    const { data, error } = await db()
      .from('favorites')
      .select('id')
      .eq('user_id', String(uid))
      .eq('property_id', Number(propertyId))
      .maybeSingle()
    if (error) return false
    return Boolean(data)
  } catch {
    return false
  }
}

export async function getFavorites() {
  const user = await getCurrentUser()
  if (!user) return []
  try {
    const { data, error } = await db()
      .from('favorites')
      .select('id, user_id, property_id, created_at, properties(*, agents(*))')
      .eq('user_id', String(user.id))
      .order('created_at', { ascending: false })
    if (error) throw error
    // Hide homes that have since been taken
    return (data || []).filter((f: any) => f.properties && !f.properties.is_sold)
  } catch (err: any) {
    console.error('[favorites] load failed:', err?.message)
    return []
  }
}
