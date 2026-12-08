'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { FormEvent } from 'react'

const TYPES = ['2 Bedroom', '1 Bedroom', 'Studio', 'Bedsitter', 'Single Room']
const CAMPUSES: [string, string][] = [
  ['KU', 'KU'],
  ['UoN', 'UoN'],
  ['JKUAT', 'JKUAT'],
  ['Strathmore', 'Strathmore'],
  ['USIU', 'USIU'],
  ['Daystar', 'Daystar'],
  ['Moi', 'Moi'],
  ['Egerton', 'Egerton'],
  ['MKU', 'MKU'],
]
const BUDGETS: [string, string][] = [
  ['', 'Any budget'],
  ['0-5000', 'Ksh 0 – 5,000'],
  ['5000-10000', 'Ksh 5,000 – 10,000'],
  ['10000-15000', 'Ksh 10,000 – 15,000'],
  ['15000+', 'Ksh 15,000+'],
]

export default function FilterSidebar() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const currentTypes = searchParams.getAll('type')
  const currentCampuses = searchParams.getAll('campus')
  const currentLocation = searchParams.get('location') || ''
  const currentBudget = searchParams.get('budget') || ''
  const hasFilters =
    currentTypes.length > 0 ||
    currentCampuses.length > 0 ||
    !!currentLocation ||
    !!currentBudget

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)

    const params = new URLSearchParams()

    const types = formData.getAll('type')
    types.forEach(t => params.append('type', t as string))

    const campuses = formData.getAll('campus')
    campuses.forEach(c => params.append('campus', c as string))

    const budget = String(formData.get('budget') || '').trim()
    if (budget) params.set('budget', budget)

    if (currentLocation) params.set('location', currentLocation)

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

        <fieldset className="filter-group" style={{ border: 0, padding: 0, margin: 0 }}>
          <h4>Monthly budget</h4>
          <label className="field" style={{ marginTop: '0.25rem' }}>
            <span className="sr-only">Monthly budget</span>
            <select name="budget" defaultValue={currentBudget} aria-label="Monthly budget">
              {BUDGETS.map(([val, label]) => (
                <option key={val || 'any'} value={val}>{label}</option>
              ))}
            </select>
          </label>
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
