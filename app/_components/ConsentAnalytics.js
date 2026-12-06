'use client'
import Script from 'next/script'
import { Suspense,useEffect,useRef,useState } from 'react'
import { usePathname } from 'next/navigation'
import GoogleConversionTracker from './GoogleConversionTracker'
import PageViewTracker from './PageViewTracker'
import LiveSessionTracker from './LiveSessionTracker'
import SubscriberSiteTracker from './SubscriberSiteTracker'
import { initializeGoogleConsent } from '../../lib/googleConsent'

export default function ConsentAnalytics(){
  const [allowed,setAllowed]=useState(false),pathname=usePathname(),loaded=useRef(false),last=useRef(null),consent=useRef(null)
  const [audienceAllowed,setAudienceAllowed]=useState(false)
  const id=process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || ''
  const adsId='AW-17582286057'
  const publicPage=!/^\/(?:admin|dashboard|auth|login|signup|logout|reset-password|forgot-password|checkout|portal)(?:\/|$)/i.test(pathname)
  // Establish denied defaults before any effect can configure or load Google.
  useEffect(()=>{initializeGoogleConsent(window)},[])
  useEffect(()=>{const sync=()=>window.ParlorConsent?.setPage(pathname);sync();window.addEventListener('parlor-consent-ready',sync);return()=>window.removeEventListener('parlor-consent-ready',sync)},[pathname])
  useEffect(() => {
    const refresh = () => {
      const analytics = window.ParlorConsent?.googleAnalytics?.() === true
      const ads = window.ParlorConsent?.googleAds?.() === true
      setAllowed(analytics)
      setAudienceAllowed(window.ParlorConsent?.analytics() === true)
      const next = {
        analytics_storage: analytics ? 'granted' : 'denied',
        ad_storage: ads ? 'granted' : 'denied',
        ad_user_data: ads ? 'granted' : 'denied',
        ad_personalization: 'denied',
      }
      const previous = consent.current
      if (previous?.analytics_storage === next.analytics_storage && previous.ad_storage === next.ad_storage) return
      consent.current = next
      window.gtag('consent', 'update', next)
    }
    refresh()
    window.addEventListener('parlor-consent-ready', refresh)
    window.addEventListener('parlor-consent-change', refresh)
    return () => {
      window.removeEventListener('parlor-consent-ready', refresh)
      window.removeEventListener('parlor-consent-change', refresh)
    }
  }, [])
  useEffect(()=>{
    if(/^\/(?:admin|dashboard)(?:\/|$)/i.test(pathname)||(!publicPage&&!allowed))return
    const analyticsId=/^G-[A-Z0-9]+$/.test(id)?id:null
    if(navigator.doNotTrack==='1'||window.doNotTrack==='1'||navigator.globalPrivacyControl)return
    initializeGoogleConsent(window)
    window.dataLayer=window.dataLayer||[]
    window.gtag=window.gtag||function(){window.dataLayer.push(arguments)}
    // Bootstrap with the Ads ID so an unavailable GA4 stream cannot break both tags.
    if(!loaded.current){loaded.current=true;window.gtag('js',new Date());window.gtag('config',adsId,{send_page_view:publicPage,page_location:location.origin+(publicPage?pathname:'/'),page_referrer:'',allow_ad_personalization_signals:false});if(analyticsId)window.gtag('config',analyticsId,{send_page_view:false,page_location:location.origin+pathname,page_referrer:'',allow_google_signals:false,allow_ad_personalization_signals:false});const script=document.createElement('script');script.async=true;script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(adsId);script.id='parlor-ga4';document.head.append(script)}
    if(publicPage&&analyticsId&&last.current!==pathname){last.current=pathname;window.gtag('event','page_view',{send_to:id,page_location:location.origin+pathname,page_referrer:'',page_title:document.title})}
  },[allowed,pathname,id,publicPage])
  return <><Script src="/cookie-consent.js" strategy="afterInteractive" />{allowed&&<Suspense fallback={null}><GoogleConversionTracker/></Suspense>}{audienceAllowed&&<><PageViewTracker/><LiveSessionTracker/><SubscriberSiteTracker/></>}</>
}
