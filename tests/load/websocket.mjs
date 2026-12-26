#!/usr/bin/env node
// Node 22.19+, no dependencies. Use an HTTP(S) base URL with a running demo simulator.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

const base = new URL(process.argv[2] ?? 'http://localhost:8080')
const predict = process.argv.includes('--predict')
const coverage = process.argv.includes('--coverage')
const chat = process.argv.includes('--chat') && predict
let sendChat
let predictor
const reconnect = process.argv.includes('--reconnect')
const count = 50
const deliveries = 20
let unexpectedCloses = 0
let duplicates = 0
let outOfOrder = 0
let errors = 0
const clients = []
const deadline = Date.now() + 150_000

async function get(path) {
  const response = await fetch(new URL('/api/matches/demo/' + path, base), { signal: AbortSignal.timeout(10000) })
  assert.equal(response.status, 200)
  return response.json()
}

async function until(done) {
  while (!(await done())) {
    if (unexpectedCloses || errors || Date.now() > deadline) throw new Error('Disconnected, invalid message or timeout')
    await delay(30)
  }
}

function connect(since) {
  const url = new URL('/ws?matchId=demo&since=' + since, base)
  url.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new WebSocket(url)
  const client = { socket, chats: new Map(), lines: new Map(), messages: new Map(), cursor: since, closing: false, opened: false }
  clients.push(client)
  socket.onopen = () => { client.opened = true }
  socket.onclose = () => { if (!client.closing) unexpectedCloses++ }
  socket.onerror = () => { errors++ }
  socket.onmessage = event => {
    const arrival = Date.now()
    try {
      const ball = JSON.parse(event.data)
      if (ball.type === 'commentary' || ball.type === 'innings_summary') {
        assert.equal(ball.matchId, 'demo')
        assert.ok(!('seq' in ball))
        if (ball.type === 'commentary') {
          assert.ok(ball.ballSeq <= client.cursor)
          assert.ok(!client.lines.has(ball.ballSeq))
          client.lines.set(ball.ballSeq, ball)
        } else assert.equal(ball.highlights.length, 3)
        return
      }
      if (ball.type === 'chat') {
        assert.equal(ball.matchId, 'demo')
        assert.ok(!('seq' in ball) && Number.isSafeInteger(ball.message.id))
        if (client.chats.has(ball.message.id)) duplicates++
        client.chats.set(ball.message.id, ball.message)
        return
      }
      if (ball.type === 'leaderboard') {
        assert.equal(ball.matchId, 'demo')
        assert.ok(Array.isArray(ball.leaderboard) && !('seq' in ball))
        client.board = ball
        return
      }
      const latency = arrival - Date.parse(ball.timestamp)
      if (ball.type !== 'ball' || ball.matchId !== 'demo' || !Number.isSafeInteger(ball.seq)
          || !Number.isFinite(latency)) throw new Error('Invalid payload')
      if (client.messages.has(ball.seq)) duplicates++
      if (ball.seq !== client.cursor + 1) outOfOrder++
      client.cursor = ball.seq
      client.messages.set(ball.seq, { ball, latency })
    } catch {
      errors++
    }
  }
  return client
}

function close(client) {
  client.closing = true
  client.socket.close(1000)
}

// Explicit opt-in for isolated local databases. The normal remote harness remains read-only.
async function submitPrediction() {
  assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname))
  async function post(path, body, token) {
    const headers = { 'Content-Type': 'application/json' }
    if (token) headers.Authorization = 'Bearer ' + token
    const response = await fetch(new URL('/api/' + path, base), {
      method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(10000)
    })
    assert.equal(response.status, 201, path)
    return response.json()
  }
  const fan = await post('auth/signup', {
    name: 'Load test', email: randomUUID() + '@example.invalid', password: randomUUID()
  })
  sendChat = i => post('matches/demo/chat', { text: 'Nice shot ' + i }, fan.token)
  predictor = fan.user.id
  const response = await fetch(new URL('/api/matches/demo/predictions/me', base), {
    headers: { Authorization: 'Bearer ' + fan.token }
  })
  assert.equal(response.status, 200)
  const state = await response.json()
  assert.ok(state.canPredict)
  await post('matches/demo/predictions', {
    sessionId: state.sessionId, innings: state.innings, over: state.eligibleOver, bucket: '6-10'
  }, fan.token)
}

async function load() {
  const initial = (await get('scorecard')).lastSeq
  for (let i = 0; i < count; i++) connect(initial)
  await until(() => clients.every(c => c.opened))
  // Skip handshake-time catch-up when measuring latency, but validate its order too.
  const start = (await get('scorecard')).lastSeq
  const end = start + deliveries
  if (predict) await submitPrediction()
  const sent = []
  if (chat) {
    for (let i = 0; i < 10; i++) {
      await until(() => clients.every(c => c.cursor >= start + 2 * i))
      const { matchId, ...message } = await sendChat(i)
      assert.equal(matchId, 'demo')
      sent.push(message)
    }
    await until(() => clients.every(c => c.chats.size >= sent.length))
    for (const client of clients) assert.deepEqual([...client.chats.values()], sent)
  }
  let failure
  try {
    await until(() => clients.every(c => c.cursor >= end))
  } catch (error) {
    failure = error
  }
  const { balls } = await get('balls?since=' + initial)
  const samples = []
  let mismatches = 0
  for (const c of clients) {
    for (let seq = initial + 1; seq <= end; seq++) {
      const received = c.messages.get(seq)
      if (received && seq > start) samples.push(received.latency)
      try {
        assert.deepEqual(received?.ball, balls[seq - initial - 1])
      } catch {
        mismatches++
      }
    }
  }
  samples.sort((a, b) => a - b)
  const quantile = p => samples[Math.ceil(p * samples.length) - 1]
  const expected = count * deliveries
  const result = {
    clients: clients.filter(c => c.opened).length, firstSeq: start + 1, lastSeq: end,
    chatDeliveries: sent.length * count,
    expected, actual: samples.length, missing: expected - samples.length, duplicates,
    outOfOrder, unexpectedCloses, errors, mismatches,
    minMs: samples[0], avgMs: samples.reduce((sum, n) => sum + n, 0) / samples.length,
    p50Ms: quantile(.50), p95Ms: quantile(.95), p99Ms: quantile(.99), maxMs: samples.at(-1),
    over1000Ms: samples.filter(n => n > 1000).length
  }
  if (predict) {
    const board = await get('leaderboard')
    assert.ok(board.leaderboard.some(row => row.userId === predictor && row.totalPredictions === 1))
    result.leaderboardMatches = clients.filter(c => {
      if (!c.board) return false
      assert.deepEqual(c.board, { type: 'leaderboard', ...board })
      return true
    }).length
    assert.equal(result.leaderboardMatches, count)
  }
  if (coverage && !failure) {
    await until(() => clients.every(c => c.lines.has(end)))
    const page = await get('commentary?since=' + start + '&limit=' + deliveries)
    assert.equal(page.commentaries.length, deliveries)
    result.sources = {}
    for (const [i, line] of page.commentaries.entries()) {
      assert.equal(line.ballSeq, start + 1 + i)
      assert.equal(line.sessionId, balls[line.ballSeq - initial - 1].sessionId)
      result.sources[line.source] = (result.sources[line.source] || 0) + 1
      for (const c of clients) {
        assert.deepEqual(c.lines.get(line.ballSeq), { type: 'commentary', matchId: 'demo', ...line })
      }
    }
    assert.ok(result.sources.GENERATED > 0)
  }
  console.log('LOAD ' + JSON.stringify(result))
  if (failure) throw failure
  assert.equal(samples.length, expected)
  assert.equal(duplicates + outOfOrder + unexpectedCloses + errors + mismatches + result.over1000Ms, 0)
  assert.ok(result.minMs >= 0, 'Clock mismatch')
}

async function reconnectTest() {
  const start = (await get('scorecard')).lastSeq
  const first = connect(start)
  await until(() => first.cursor >= start + 3)
  close(first)
  await until(() => first.socket.readyState === WebSocket.CLOSED)
  const cut = first.cursor
  let high
  do {
    await delay(250)
    high = (await get('scorecard')).lastSeq
    assert.ok(Date.now() < deadline, 'Simulator stopped')
  } while (high < cut + 3)
  const second = connect(cut)
  await until(() => second.cursor >= high + 3)
  const end = second.cursor
  const { balls } = await get('balls?since=' + start)
  for (let seq = start + 1; seq <= end; seq++) {
    const client = seq <= cut ? first : second
    assert.deepEqual(client.messages.get(seq).ball, balls[seq - start - 1])
  }
  assert.equal(duplicates + outOfOrder + unexpectedCloses + errors, 0)
  console.log('RECONNECT ' + JSON.stringify({ start, cut, replayThrough: high, end, restMatched: end - start }))
}

try {
  if (reconnect) await reconnectTest()
  else await load()
} finally {
  for (const c of clients) if (!c.closing) close(c)
}
