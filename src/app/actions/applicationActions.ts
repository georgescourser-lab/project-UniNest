'use server'

import { revalidatePath } from 'next/cache'
import { getCurrentUser } from '@/app/actions/authActions'
import { db } from '@/lib/cloudStore'

/** Rental applications, one per user per property, stored in public.applications. */

export async function applyForProperty(propertyId: number) {
  const user = await getCurrentUser()
  if (!user) return { error: 'Sign in to apply for this home.', success: false }

  const { error } = await db()
    .from('applications')
    .insert({ user_id: String(user.id), property_id: Number(propertyId), status: 'Pending' })

  if (error) {
    if (/duplicate|unique/i.test(error.message)) {
      return { error: 'You have already applied for this home.', success: false, hasApplied: true }
    }
    return { error: `Could not submit your application: ${error.message}`, success: false }
  }

  revalidatePath(`/property/${propertyId}`)
  revalidatePath('/profile')
  return { success: true, hasApplied: true }
}

export async function hasUserApplied(propertyId: number): Promise<boolean> {
  const user = await getCurrentUser()
  if (!user) return false
  const { data } = await db()
    .from('applications')
    .select('id')
    .eq('user_id', String(user.id))
    .eq('property_id', Number(propertyId))
    .maybeSingle()
  return Boolean(data)
}
