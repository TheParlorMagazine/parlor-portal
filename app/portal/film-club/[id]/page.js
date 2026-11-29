'use client'
import { useParams } from 'next/navigation'
import PortalShell from '../../_components/PortalShell'
import PublishedFilmClub from '../PublishedFilmClub'
export default function ScreeningDetailPage() {
  const { id } = useParams()
  return <PortalShell active="filmclub"><PublishedFilmClub screeningId={id} /></PortalShell>
}
