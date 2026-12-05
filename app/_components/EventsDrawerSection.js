import styles from './publicEvents.module.css'

export default function EventsDrawerSection() {
  return (
    <details className={`nav-drawer-section ${styles.drawerEvents}`}>
      <summary className="nav-drawer-label">Events</summary>
      <a className="nav-drawer-item" href="/events"><span className="nav-drawer-title">All</span></a>
      <a className="nav-drawer-item" href="/events?type=screenings"><span className="nav-drawer-title">Screenings</span></a>
      <a className="nav-drawer-item" href="/events?type=recurring-series"><span className="nav-drawer-title">Recurring Series</span></a>
    </details>
  )
}
