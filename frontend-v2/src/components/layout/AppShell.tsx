/**
 * components/layout/AppShell.tsx
 * Překlad: #app-section div.app-container z index.html + showApp() z main.ts
 * Wrapper pro všechny přihlášené stránky: offline banner, header, nav, page outlet, mobile nav.
 */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useOutlet } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { DesktopSidebar } from './DesktopSidebar'
import { SidebarToday } from '@/features/dashboard/SidebarToday'
import { NavMascot } from '@/features/dashboard/NavMascot'
import { useMigrateDeviceSceneMode } from '@/features/dashboard/sceneMode'
import { MobileHeader } from './MobileHeader'
import { MobileNav } from './MobileNav'
import { ProfileDrawer } from './ProfileDrawer'
import { OfflineBanner } from '@/components/shared/OfflineBanner'
import { TestingChecklist } from '@/features/staging/TestingChecklist'
import { RouteTransitionSkeleton, getRouteSkeletonVariant } from '@/components/shared/RouteTransitionSkeleton'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { useMediaQuery, WIDE_DESKTOP_QUERY } from '@/hooks/useMediaQuery'
import { AppBackdrop } from './AppBackdrop'

const pageVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit:    { opacity: 0 },
}

const pageTransition = {
  duration: 0.12,
  ease: 'easeOut' as const,
}

const ROUTE_SKELETON_OVERLAY_MS = 140

// Karta „Co vyzkoušet“ je zatím skrytá (#777). Vrátíš ji přepnutím na true; kód, testy i zpětná vazba zůstávají.
const SHOW_TESTING_CHECKLIST = false

export function AppShell() {
  const { user, isGuest } = useAuth()
  const location = useLocation()
  const outlet = useOutlet()
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false)
  useRealtimeSync()
  // Režim Scény chaty uložený v zařízení jednou přejde na server (#687)
  useMigrateDeviceSceneMode(!isGuest)
  const [showRouteSkeleton, setShowRouteSkeleton] = useState(false)
  const isFirstRoutePaint = useRef(true)
  // Dnešek chaty v menu jen tam, kde má menu popisky (#338); jinak ho nese karta na Přehledu
  const wideDesktop = useMediaQuery(WIDE_DESKTOP_QUERY)

  const animalIcon = user?.animalIcon ?? null
  const username = user?.username ?? 'Uživatel'
  const routeSkeletonVariant = getRouteSkeletonVariant(location.pathname)

  useEffect(() => {
    if (isFirstRoutePaint.current) {
      isFirstRoutePaint.current = false
      return
    }

    setShowRouteSkeleton(true)

    const timerId = window.setTimeout(() => {
      setShowRouteSkeleton(false)
    }, ROUTE_SKELETON_OVERLAY_MS)

    return () => {
      window.clearTimeout(timerId)
    }
  }, [location.pathname])

  return (
    <div className="app-wrapper" data-testid="app-shell">
      {/* Titulní fotka chaty jako pozadí za obsahem (#341) */}
      <AppBackdrop />
      <a href="#page-container" className="skip-to-content">Přeskočit navigaci</a>
      <div id="app-section" className="app-container">
        {/* Mobile header */}
        <MobileHeader
          animalIcon={animalIcon}
          username={username}
          onOpenProfileDrawer={() => setProfileDrawerOpen(true)}
        />

        {/* Desktop rám #1b: levý sidebar s profilovým menu (bez horní lišty, #205)
            + obsah s omezenou čitelnou šířkou (na mobilu display: contents) */}
        <DesktopSidebar onOpenProfileDrawer={() => setProfileDrawerOpen(true)} today={wideDesktop ? <SidebarToday /> : null} />
        <div className="app-shell-body">
        <OfflineBanner />

        {/* Page content with route transitions */}
        <main id="page-container" data-testid="app-shell-main">
          <motion.div
            key={location.pathname}
            variants={pageVariants}
            initial="initial"
            animate="animate"
            transition={pageTransition}
            style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, minHeight: 0, height: '100%', position: 'relative' }}
          >
            {outlet}

            <AnimatePresence>
              {showRouteSkeleton ? (
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="pointer-events-none absolute inset-0 z-10"
                  aria-hidden="true"
                >
                  <RouteTransitionSkeleton variant={routeSkeletonVariant} />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        </main>
        </div>

        {/* Mobile bottom navigation */}
        <MobileNav onOpenProfileDrawer={() => setProfileDrawerOpen(true)} mascot={<NavMascot />} />
      </div>

      {/* Profile Drawer (global overlay) */}
      <ProfileDrawer
        isOpen={profileDrawerOpen}
        onClose={() => setProfileDrawerOpen(false)}
      />

      {/* Global loading overlay (pro stránky které to potřebují) */}
      <div id="loading-overlay" className="loading-overlay hidden">
        <div className="spinner"></div>
      </div>

      {/* Jen na stagingu: plovoucí karta „Co vyzkoušet“ mimo tok stránky (#399), zatím skrytá (#777) */}
      {SHOW_TESTING_CHECKLIST && <TestingChecklist />}
    </div>
  )
}
