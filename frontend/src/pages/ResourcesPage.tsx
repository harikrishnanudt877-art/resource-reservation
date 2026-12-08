import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownUp, Grid2X2, List, Search, SlidersHorizontal, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { BookingModal } from '../components/reservations/BookingModal'
import { ResourceCard } from '../components/resources/ResourceCard'
import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { useReservations } from '../contexts/useReservations'
import { toResource, type Resource } from '../data/campusData'
import { apiClient } from '../lib/api-client'

interface ResourcePageResponse {
  data: Array<Parameters<typeof toResource>[0]>
  pagination: { page: number; pageSize: number; total: number; pages: number }
}

export function ResourcesPage() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') || '')
  const [category, setCategory] = useState('')
  const [availability, setAvailability] = useState('')
  const [sortBy, setSortBy] = useState('Recommended')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [page, setPage] = useState(1)
  const [selectedResource, setSelectedResource] = useState<Resource | null>(null)
  const [notice, setNotice] = useState('')
  const { addReservation } = useReservations()

  const categoriesQuery = useQuery({
    queryKey: ['resources', 'categories'],
    queryFn: async () => (await apiClient.get<{ data: string[] }>('/resources/categories')).data.data,
  })
  const resourcesQuery = useQuery({
    queryKey: ['resources', page, search, category, availability],
    queryFn: async () => {
      const response = await apiClient.get<ResourcePageResponse>('/resources', {
        params: {
          page,
          pageSize: 24,
          search: search.trim() || undefined,
          category: category || undefined,
          status: availability || undefined,
        },
      })
      return {
        ...response.data,
        data: response.data.data.map(toResource),
      }
    },
  })
  const resources = useMemo(() => resourcesQuery.data?.data ?? [], [resourcesQuery.data?.data])
  const filtered = useMemo(() => {
    const items = [...resources]
    if (sortBy === 'Capacity: low to high') items.sort((a, b) => a.capacity - b.capacity)
    if (sortBy === 'Capacity: high to low') items.sort((a, b) => b.capacity - a.capacity)
    if (sortBy === 'Name: A to Z') items.sort((a, b) => a.name.localeCompare(b.name))
    return items
  }, [resources, sortBy])

  async function confirmBooking(date: string, time: string, duration: number, purpose: string) {
    if (!selectedResource) return
    const startAt = new Date(`${date}T${time}:00`)
    const endAt = new Date(startAt.getTime() + duration * 60 * 60 * 1000)
    await addReservation({
      resourceId: selectedResource.id,
      purpose,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
    })
    setNotice(`${selectedResource.name} reservation request submitted.`)
    setSelectedResource(null)
    window.setTimeout(() => setNotice(''), 4000)
  }

  function resetFilters() {
    setSearch('')
    setCategory('')
    setAvailability('')
    setSortBy('Recommended')
    setPage(1)
    setParams({})
  }

  return (
    <motion.div className="resources-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeader eyebrow="YOUR CAMPUS, OPEN" title="Explore resources" description="Find a space that fits the way you want to work." actions={<Button onClick={() => { setAvailability('AVAILABLE'); setPage(1); document.querySelector('.resource-filters')?.scrollIntoView({ behavior: 'smooth' }) }}><SlidersHorizontal size={16} /> Available now</Button>} />
      <div className="resource-highlight"><div><span className="highlight-kicker">SPACE TO DO YOUR THING</span><h2>Make room for<br />a good idea.</h2><p>Thoughtful spaces for focused work, big conversations and everything in between.</p><Button onClick={resetFilters}>Explore all spaces <span>→</span></Button></div><div className="highlight-image" /></div>
      <div className="resource-toolbar">
        <div><h2>Find your space</h2><p>{resourcesQuery.data?.pagination.total ?? 0} spaces in your campus directory</p></div>
        <div className="resource-search"><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); setParams(event.target.value ? { search: event.target.value } : {}) }} placeholder="Search rooms, buildings..." aria-label="Search spaces" />{search && <button aria-label="Clear search" onClick={() => { setSearch(''); setPage(1); setParams({}) }}><X size={14} /></button>}</div>
      </div>
      <div className="resource-filters">
        <div className="category-pills">
          <button className={`filter-pill ${!category ? 'filter-selected' : ''}`} onClick={() => { setCategory(''); setPage(1) }}>All spaces</button>
          {(categoriesQuery.data ?? []).map((item) => <button key={item} className={`filter-pill ${category === item ? 'filter-selected' : ''}`} onClick={() => { setCategory(item); setPage(1) }}>{item}</button>)}
        </div>
        <div className="filter-controls"><label className="sr-only" htmlFor="availability-filter">Availability</label><select id="availability-filter" value={availability} onChange={(event) => { setAvailability(event.target.value); setPage(1) }}><option value="">Any availability</option><option value="AVAILABLE">Available</option><option value="MAINTENANCE">Maintenance</option></select><label className="sr-only" htmlFor="resource-sort">Sort spaces</label><select id="resource-sort" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option>Recommended</option><option>Capacity: low to high</option><option>Capacity: high to low</option><option>Name: A to Z</option></select><button className={`view-toggle ${view === 'grid' ? 'view-active' : ''}`} aria-label="Grid view" onClick={() => setView('grid')}><Grid2X2 size={16} /></button><button className={`view-toggle ${view === 'list' ? 'view-active' : ''}`} aria-label="List view" onClick={() => setView('list')}><List size={17} /></button></div>
      </div>
      {resourcesQuery.isPending && <div className="empty-state" role="status"><span>◌</span><h3>Loading campus resources</h3><p>Getting the latest availability from your campus.</p></div>}
      {resourcesQuery.isError && <div className="empty-state" role="alert"><h3>Resources could not be loaded</h3><p>{resourcesQuery.error instanceof Error ? resourcesQuery.error.message : 'Please try again.'}</p><button className="text-link" onClick={() => void resourcesQuery.refetch()}>Try again</button></div>}
      {!resourcesQuery.isPending && !resourcesQuery.isError && <div className={`resource-grid ${view === 'list' ? 'resource-list-view' : ''}`}>
        <AnimatePresence mode="popLayout">
          {filtered.map((resource) => <motion.div key={resource.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .97 }} transition={{ duration: .18 }}><ResourceCard resource={resource} onBook={setSelectedResource} /></motion.div>)}
        </AnimatePresence>
      </div>}
      {!resourcesQuery.isPending && !resourcesQuery.isError && !filtered.length && <div className="empty-state"><span><ArrowDownUp size={21} /></span><h3>No spaces found</h3><p>Try adjusting your filters or searching for a different space.</p><button className="text-link" onClick={resetFilters}>Clear all filters</button></div>}
      {resourcesQuery.data && resourcesQuery.data.pagination.pages > 1 && <div className="table-pagination"><span>Page <b>{page}</b> of <b>{resourcesQuery.data.pagination.pages}</b></span><div><button className="button button-secondary button-small" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>Previous</button><button className="button button-secondary button-small" disabled={page >= resourcesQuery.data!.pagination.pages} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>}
      <AnimatePresence>{notice && <motion.div className="toast-message" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{notice}</motion.div>}</AnimatePresence>
      {selectedResource && <BookingModal resource={selectedResource} onClose={() => setSelectedResource(null)} onBook={confirmBooking} />}
    </motion.div>
  )
}
