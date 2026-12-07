'use client'

import { useState } from 'react'
import { applyForProperty } from '@/app/actions/applicationActions'
import { useAuth } from '@/context/AuthContext'

export default function ApplyButton({ propertyId, initialHasApplied, userId }: { propertyId: number, initialHasApplied: boolean, userId: string | undefined }) {
  const [hasApplied, setHasApplied] = useState(initialHasApplied)
  const [isPending, setIsPending] = useState(false)
  const { requireAuth } = useAuth()

  const handleApply = async () => {
    if (hasApplied) return

    await requireAuth(async () => {
      setIsPending(true)
      try {
        const result = await applyForProperty(propertyId)
        if (result.error) {
          if (result.error.toLowerCase().includes('already applied')) {
            setHasApplied(true)
            return
          }
          alert(result.error)
        }
        if (result.hasApplied) {
          setHasApplied(true)
        }
      } catch (err) {
        alert('An error occurred. Please try again.')
      } finally {
        setIsPending(false)
      }
    })
  }

  if (hasApplied) {
    return (
      <button disabled className="btn btn-secondary">
        Applied (Pending)
      </button>
    )
  }

  return (
    <button 
      onClick={handleApply}
      disabled={isPending}
      className="btn btn-ink"
    >
      {isPending ? 'Applying...' : 'Apply Now'}
    </button>
  )
}
