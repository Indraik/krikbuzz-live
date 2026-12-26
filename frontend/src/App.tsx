import { useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from './layouts/AppLayout'
import { AskAiPage } from './pages/AskAiPage'
import { LeaderboardPage } from './pages/LeaderboardPage'
import { LoginPage } from './pages/LoginPage'
import { MatchCentrePage } from './pages/MatchCentrePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PredictionsPage } from './pages/PredictionsPage'
import { ScorecardPage } from './pages/ScorecardPage'
import { SignupPage } from './pages/SignupPage'
import { useAuthStore } from './stores/authStore'
import { useHealthStore } from './stores/matchStore'

function AppBootstrap() {
  const restoreSession = useAuthStore((s) => s.restoreSession)
  const checkBackendHealth = useHealthStore((s) => s.checkBackendHealth)

  useEffect(() => {
    void restoreSession()
  }, [restoreSession])

  useEffect(() => {
    const controller = new AbortController()
    void checkBackendHealth(controller.signal)
    return () => controller.abort()
  }, [checkBackendHealth])

  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <AppBootstrap />
      <AppLayout>
        <Routes>
          <Route path="/" element={<MatchCentrePage />} />
          <Route path="/scorecard" element={<ScorecardPage />} />
          <Route path="/predictions" element={<PredictionsPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/ask" element={<AskAiPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AppLayout>
    </BrowserRouter>
  )
}
