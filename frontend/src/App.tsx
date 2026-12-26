import { useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { DEFAULT_MATCH_ID } from './api/match'
import { AppLayout } from './layouts/AppLayout'
import { AskAiPage } from './pages/AskAiPage'
import { LeaderboardPage } from './pages/LeaderboardPage'
import { LoginPage } from './pages/LoginPage'
import { MatchCentrePage } from './pages/MatchCentrePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PredictionsPage } from './pages/PredictionsPage'
import { ScorecardPage } from './pages/ScorecardPage'
import { SignupPage } from './pages/SignupPage'
import { useAiStore } from './stores/aiStore'
import { useAuthStore } from './stores/authStore'
import { useChatStore } from './stores/chatStore'
import { useHealthStore, useMatchStore } from './stores/matchStore'
import { usePredictionStore } from './stores/predictionStore'

function AppBootstrap() {
  const restoreSession = useAuthStore((s) => s.restoreSession)
  const authStatus = useAuthStore((s) => s.status)
  const checkBackendHealth = useHealthStore((s) => s.checkBackendHealth)
  const acquireSubscription = useMatchStore((s) => s.acquireSubscription)
  const loadMyPredictions = usePredictionStore((s) => s.loadMyPredictions)
  const resetPredictions = usePredictionStore((s) => s.reset)
  const resetChatAuthState = useChatStore((s) => s.resetAuthScopedState)
  const resetAskAuthState = useAiStore((s) => s.resetAuthScopedAsk)

  useEffect(() => {
    void restoreSession()
  }, [restoreSession])

  useEffect(() => {
    const controller = new AbortController()
    void checkBackendHealth(controller.signal)
    return () => controller.abort()
  }, [checkBackendHealth])

  // Single active live subscription for the demo match across routes (StrictMode-safe).
  useEffect(() => {
    return acquireSubscription(DEFAULT_MATCH_ID)
  }, [acquireSubscription])

  // Sync personal prediction state cleanly with authentication transitions.
  useEffect(() => {
    if (authStatus === 'authenticated') {
      void loadMyPredictions(DEFAULT_MATCH_ID)
    } else if (authStatus === 'unauthenticated') {
      resetPredictions()
      resetChatAuthState()
      resetAskAuthState()
    }
  }, [authStatus, loadMyPredictions, resetPredictions, resetChatAuthState, resetAskAuthState])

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
