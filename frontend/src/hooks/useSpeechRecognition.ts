import { useCallback, useEffect, useRef, useState } from 'react'

interface SpeechRecognitionAlternativeLike {
  transcript: string
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike
  isFinal: boolean
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionErrorEventLike {
  error: string
}

interface SpeechRecognitionInstance {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null
}

export function mapSpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. You can allow access in browser settings or type your question.'
    case 'no-speech':
      return 'No speech detected. Try speaking clearly or type your question.'
    case 'audio-capture':
      return 'No microphone was found on this device.'
    case 'network':
      return 'Voice recognition encountered a network issue. Please try again or type your question.'
    default:
      return 'Voice input stopped unexpectedly. Please try again or type your question.'
  }
}

export interface UseSpeechRecognitionResult {
  supported: boolean
  listening: boolean
  transcript: string
  error: string | null
  startListening: () => void
  stopListening: () => void
  clearTranscript: () => void
  clearError: () => void
}

/**
 * Browser Web Speech API hook.
 * - Requests microphone permission only after explicit user interaction (`startListening`).
 * - Never auto-submits recognized text; exposes transcript for user review/editing.
 * - Never stores audio recordings.
 */
export function useSpeechRecognition(
  onRecognized?: (text: string) => void,
): UseSpeechRecognitionResult {
  const supported = isSpeechRecognitionSupported()
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [error, setError] = useState<string | null>(null)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop()
    } catch {
      // Ignore already-stopped instances.
    }
    setListening(false)
  }, [])

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) {
      setError('Voice input is not supported in this browser. Please type your question instead.')
      return
    }

    setError(null)
    setTranscript('')

    try {
      const recognition = new Ctor()
      recognition.lang = 'en-IN'
      recognition.interimResults = true
      recognition.continuous = false
      recognition.maxAlternatives = 1

      recognition.onresult = (event) => {
        const parts: string[] = []
        for (let i = 0; i < event.results.length; i += 1) {
          parts.push(event.results[i][0].transcript)
        }
        const combined = parts.join(' ').trim()
        setTranscript(combined)
        onRecognized?.(combined)
      }

      recognition.onerror = (event) => {
        setError(mapSpeechError(event.error))
        setListening(false)
      }

      recognition.onend = () => {
        setListening(false)
      }

      recognitionRef.current = recognition
      recognition.start()
      setListening(true)
    } catch {
      setError('Unable to start voice recognition. Please type your question instead.')
      setListening(false)
    }
  }, [onRecognized])

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort()
      } catch {
        // Ignore teardown errors.
      }
      recognitionRef.current = null
    }
  }, [])

  return {
    supported,
    listening,
    transcript,
    error,
    startListening,
    stopListening,
    clearTranscript: () => setTranscript(''),
    clearError: () => setError(null),
  }
}
