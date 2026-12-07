'use client'

import { useState, useEffect } from 'react'
import { toggleFavorite } from '@/app/actions/favoriteActions'
import { useAuth } from '@/context/AuthContext'

export default function FavoriteButton({
  propertyId,
  initialIsFavorite,
  userId,
  className = '',
}: {
  propertyId: number
  initialIsFavorite: boolean
  userId: string | undefined
  className?: string
}) {
  const [isFavorite, setIsFavorite] = useState(initialIsFavorite)
  const [isPending, setIsPending] = useState(false)
  const { requireAuth } = useAuth()

  useEffect(() => {
    setIsFavorite(initialIsFavorite)
  }, [initialIsFavorite])

  const handleToggle = async (e: React.MouseEvent) => {
    e.preventDefault() // Prevent navigation if button is inside a Link

    await requireAuth(async () => {
      setIsFavorite(!isFavorite)
      setIsPending(true)

      try {
        const result = await toggleFavorite(propertyId)
        if (result.isFavorite !== undefined) {
          setIsFavorite(result.isFavorite)
        }
      } catch (err) {
        setIsFavorite(isFavorite)
      } finally {
        setIsPending(false)
      }
    })
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      className={`favorite-btn ${isFavorite ? 'active' : ''} ${isPending ? 'is-pending' : ''} ${className}`}
      aria-label={isFavorite ? 'Remove from saved' : 'Save this home'}
      aria-pressed={isFavorite}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    </button>
  )
}
