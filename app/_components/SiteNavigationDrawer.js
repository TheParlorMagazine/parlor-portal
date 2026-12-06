import EventsDrawerSection from './EventsDrawerSection'

const LINKS = [
  { label: 'Shop', href: '/shop' },
  { label: 'Donate', href: '/buy-us-a-birthday-gift' },
  { label: 'About', href: '/about/mission' },
  { label: 'Contact Us', href: '/contact' },
]

export default function SiteNavigationDrawer({ drawerOpen, onClose, issuesList }) {
  return (
    <>
      <div className={`nav-drawer-backdrop${drawerOpen ? ' open' : ''}`} onClick={onClose} />
      <aside className={`nav-drawer${drawerOpen ? ' open' : ''}`} aria-hidden={!drawerOpen}>
        <div className="nav-drawer-head">
          <span className="nav-drawer-brand">The Parlor</span>
          <button className="nav-drawer-close" aria-label="Close menu" onClick={onClose}>&times;</button>
        </div>

        <div className="nav-drawer-section">
          {LINKS.map(l => (
            <a key={l.label} href={l.href} className="nav-drawer-item"><span className="nav-drawer-title">{l.label}</span></a>
          ))}
        </div>

        <EventsDrawerSection />

        <div className="nav-drawer-section">
          <div className="nav-drawer-label">Issues</div>
          {issuesList.length === 0 ? (
            <div className="nav-drawer-empty">No issues yet.</div>
          ) : (
            issuesList.map(iss => (
              <a key={iss.id} href={iss.href} className="nav-drawer-item">
                <span className="nav-drawer-num">{iss.number ? `Issue ${String(iss.number).padStart(2, '0')}` : 'Inaugural Issue'}</span>
                <span className="nav-drawer-title">{iss.title}</span>
              </a>
            ))
          )}
        </div>

        <div className="nav-drawer-section">
          <div className="nav-drawer-label">Circulating Library</div>
          <div className="nav-drawer-empty">Coming soon.</div>
        </div>

        <div className="nav-drawer-section">
          <div className="nav-drawer-label">Games, Puzzles and Quizzes</div>
          <div className="nav-drawer-empty">Coming soon.</div>
        </div>
      </aside>
    </>
  )
}
