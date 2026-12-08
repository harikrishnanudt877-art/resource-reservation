import { ArrowUpRight, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Resource } from '../../data/campusData'
import { StatusBadge } from '../ui/StatusBadge'

export function ResourceCard({ resource, onBook }: { resource: Resource; onBook: (resource: Resource) => void }) {
  return (
    <article className="resource-card">
      <Link to={`/app/resources/${resource.id}`} className="resource-image-link" aria-label={`View ${resource.name}`}>
        {resource.image
          ? <img src={resource.image} alt={resource.name} className="resource-image" loading="lazy" />
          : <span className="resource-image resource-image-empty" aria-hidden="true" />}
        <span className="resource-category">{resource.category}</span>
      </Link>
      <div className="resource-card-body">
        <div className="resource-card-heading"><Link to={`/app/resources/${resource.id}`}><h3>{resource.name}</h3></Link><ArrowUpRight size={17} /></div>
        <p className="resource-location"><span>⌖</span>{resource.building}</p>
        <div className="resource-card-footer"><span className="resource-capacity"><Users size={15} /> Up to {resource.capacity}</span><StatusBadge status={resource.status} /></div>
        <button className="button button-secondary resource-book-button" disabled={resource.status !== 'Available'} onClick={() => onBook(resource)}>
          {resource.status === 'Available' ? 'Reserve space' : resource.status}
        </button>
      </div>
    </article>
  )
}
