import axios from 'axios'
import { Activity, LoaderCircle, Moon, RefreshCw, Sun, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { create } from 'zustand'

const useTheme = create<{ dark: boolean; toggle: () => void }>((set) => ({
  dark: window.matchMedia('(prefers-color-scheme: dark)').matches,
  toggle: () => set((state) => ({ dark: !state.dark })),
}))

const states = {
  checking: { label: 'Checking connection…', icon: LoaderCircle },
  online: { label: 'Backend connected', icon: Activity },
  offline: { label: 'Backend unavailable', icon: WifiOff },
}

function Connection() {
  const [status, setStatus] = useState<keyof typeof states>('checking')
  useEffect(() => {
    if (status !== 'checking') return
    const controller = new AbortController()
    axios.get<{ status: string }>('/api/health', {
      signal: controller.signal,
      timeout: 5000,
    }).then(({ data, status }) => {
      if (!controller.signal.aborted) {
        setStatus(status === 200 && data?.status === 'ok' ? 'online' : 'offline')
      }
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('offline')
    })
    return () => controller.abort()
  }, [status])

  const { label, icon: Icon } = states[status]
  return (
    <div className="connection flex flex-wrap items-center justify-between gap-5 p-6 sm:px-10">
      <div role="status" className="flex items-center gap-3">
        <span className={`indicator ${status}`}>
          <Icon aria-hidden size={22} className={status === 'checking' ? 'motion-safe:animate-spin' : ''} />
        </span>
        <div>
          <p className="font-bold">{label}</p>
          {status === 'offline' && <p className="text-sm">Check the server and try again.</p>}
        </div>
      </div>
      <button disabled={status === 'checking'} onClick={() => setStatus('checking')}>
        <RefreshCw aria-hidden size={16} />
        {status === 'offline' ? 'Retry' : 'Check again'}
      </button>
    </div>
  )
}

function Home() {
  const { dark, toggle } = useTheme()
  const ThemeIcon = dark ? Sun : Moon
  return (
    <div className={dark ? 'page dark' : 'page'}>
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between p-5 sm:p-8">
        <div className="flex items-center gap-2 text-xl font-black italic tracking-tight">
          <img src="/favicon.svg" width="36" height="36" alt="" />
          Krikbuzz Live
        </div>
        <button onClick={toggle} aria-label={`Switch to ${dark ? 'light' : 'dark'} theme`}>
          <ThemeIcon size={20} aria-hidden />
        </button>
      </header>
      <main className="grid flex-1 place-items-center px-5 pb-20">
        <section className="panel w-full max-w-4xl overflow-hidden rounded-3xl">
          <div className="hero">
            <p className="text-xs font-bold tracking-[.24em] text-emerald-300">CRICKET MATCH CENTRE</p>
            <h1 className="mt-4 text-5xl font-black italic tracking-tighter sm:text-7xl">
              Krikbuzz <span className="text-emerald-300">Live</span>
            </h1>
          </div>
          <Connection />
        </section>
      </main>
    </div>
  )
}

export default function App() {
  return <BrowserRouter><Routes><Route path="/" element={<Home />} /></Routes></BrowserRouter>
}
