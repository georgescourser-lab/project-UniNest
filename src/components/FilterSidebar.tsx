'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { FormEvent } from 'react'

const TYPES = ['2 Bedroom', '1 Bedroom', 'Studio', 'Bedsitter', 'Single Room']
const CAMPUSES: [string, string][] = [
  ['KU', 'KU Main'],
  ['UoN', 'UoN'],
  ['JKUAT', 'JKUAT'],
  ['Strathmore', 'Strathmore'],
]

export default function FilterSidebar() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const currentTypes = searchParams.getAll('type')
  const currentCampuses = searchParams.getAll('campus')
  const hasFilters = currentTypes.length > 0 || currentCampuses.length > 0 || !!searchParams.get('location')

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)

    const params = new URLSearchParams()

    const types = formData.getAll('type')
    types.forEach(t => params.append('type', t as string))

    const campuses = formData.getAll('campus')
    campuses.forEach(c => params.append('campus', c as string))

    router.push(`/search?${params.toString()}`)
  }

  return (
    <aside className="filter-sidebar" aria-label="Filters">
      <form onSubmit={handleSubmit} key={searchParams.toString()}>
        <fieldset className="filter-group" style={{ border: 0, padding: 0, margin: 0 }}>
          <h4>Property type</h4>
          <div className="filter-options">
            {TYPES.map((t) => (
              <label key={t} className="check-pill">
                <input type="checkbox" name="type" value={t} defaultChecked={currentTypes.includes(t)} />
                <span>{t}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="filter-group" style={{ border: 0, padding: 0, margin: 0 }}>
          <h4>Campus / location</h4>
          <div className="filter-options">
            {CAMPUSES.map(([v, l]) => (
              <label key={v} className="check-pill">
                <input type="checkbox" name="campus" value={v} defaultChecked={currentCampuses.includes(v)} />
                <span>{l}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="filter-actions">
          <button type="submit" className="btn btn-ink" style={{ flex: 1 }}>Apply filters</button>
          {hasFilters ? (
            <button type="button" className="btn btn-secondary" onClick={() => router.push('/search')}>Clear</button>
          ) : null}
        </div>
      </form>
    </aside>
  )
}
