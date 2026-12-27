# Match HTTP and native WebSocket APIs

Use the backend on port 8080 or the Vite /api proxy. Examples use illustrative IDs and timestamps. Responses use JSON. Match summaries, ball replay, scorecards, chat history and leaderboards are public. Personal predictions and submissions require a bearer token. Only manual simulation requires ADMIN. Unknown match IDs return 404. Public spectators can also subscribe via native WebSocket.

## Wicket Web Push

### GET /api/notifications/vapid-public-key

Public HTTP 200. When enabled, use the unpadded base64url public key as the service worker PushManager applicationServerKey after decoding it to bytes.

```json
{"enabled":true,"publicKey":"BASE64URL_PUBLIC_KEY"}
```

Disabled deployments return `{"enabled":false,"publicKey":null}`. Hide the opt-in control in that case.

### POST /api/matches/{id}/notifications/subscribe

FAN or ADMIN bearer token and application/json. For `demo`, post to `/api/matches/demo/notifications/subscribe`. Use the browser's PushSubscription JSON. The optional expirationTime is ignored. Do not send a user ID, title, body or destination URL.

```json
{"endpoint":"https://fcm.googleapis.com/fcm/send/EXAMPLE","keys":{"p256dh":"BASE64URL_P256_PUBLIC_KEY","auth":"BASE64URL_AUTH_SECRET"}}
```

Use unpadded base64url for the 65-byte uncompressed P-256 point and 16-byte auth secret. Only standard HTTPS push paths on fcm.googleapis.com, updates.push.services.mozilla.com and web.push.apple.com are supported. No explicit port, userinfo, query, fragment or redirects. The backend rechecks the destination at delivery.

HTTP 200 returns `{"subscribed":true}`. Repeating an owner's registration refreshes browser keys and retains a single opt-in per match. Another owner's endpoint returns 409. Disabled registration returns 503.

### POST /api/matches/{id}/notifications/unsubscribe

FAN or ADMIN bearer token and application/json.

```json
{"endpoint":"https://fcm.googleapis.com/fcm/send/EXAMPLE"}
```

HTTP 200 returns `{"subscribed":false}` even if the caller has no matching opt-in. Available when push is disabled. Only the JWT owner's match opt-in is removed. Both POST routes return 400 for invalid inputs, 401 for missing or invalid authentication and 404 for unknown matches with valid input. There is no subscription listing or user-triggered send API.

### Browser push payload

Only new committed wickets can trigger delivery. The worker receives encrypted Web Push independently of the score socket. Example after browser decryption

```json
{"type":"wicket","matchId":"demo","sessionId":10,"seq":1500,"title":"WICKET! Krikbuzz Live","body":"Rohit Sharma dismissed! IND 145/4 (16.2)","url":"/","tag":"wicket-demo-1500"}
```

Use the tag for notification replacement and restrict click navigation to this origin. A push may arrive late or be lost. Refresh scores via the existing scorecard and replay APIs.

## WebSocket /ws?matchId=demo&since=100

Connect locally to `ws://localhost:8080/ws?matchId=demo&since=100`. In deployment use `wss://<host>/ws?matchId=demo&since=100` through a TLS endpoint forwarding WebSocket upgrades. No token, subscription message, STOMP framing or subprotocol is needed. The server sends one JSON **text frame per ball**, with the same fields, values and types as one element of the REST balls array. Chat, commentary, innings summaries and leaderboard snapshots share this connection. Dispatch on type before reading seq. There is no initial snapshot or replay-complete frame.

| Query parameter | Rules |
| --- | --- |
| matchId | Required once. An existing ID of 1–64 ASCII letters, digits, underscores or hyphens. |
| since | Optional once. Defaults to 0. An exclusive decimal integer cursor with 1–19 digits, from 0 through 9223372036854775807. |

Successful upgrade returns HTTP 101. A missing or malformed match ID, repeated parameter, negative, empty, malformed or overflowing cursor returns 400. Unknown matches return 404. A cursor ahead of the current committed sequence returns 409. Disallowed browser origins return 403. Same-origin clients, allowed origins configured with CORS_ALLOWED_ORIGINS, and non-browser clients without Origin are supported. A browser may hide HTTP upgrade failures, so refresh the scorecard when the cursor may be stale.

Example first server message with since=0

```json
{
  "type": "ball",
  "matchId": "demo",
  "sessionId": 1,
  "seq": 1,
  "innings": 1,
  "over": 1,
  "deliveryNumber": 1,
  "striker": {"id": 1, "name": "Rohit Sharma"},
  "nonStriker": {"id": 2, "name": "Yashasvi Jaiswal"},
  "bowler": {"id": 14, "name": "Mitchell Marsh"},
  "runs": 1,
  "extras": 0,
  "extraType": "NONE",
  "wicket": false,
  "wicketType": null,
  "legal": true,
  "totalRuns": 1,
  "totalWickets": 0,
  "legalBalls": 1,
  "overs": "0.1",
  "currentRunRate": 6.0,
  "timestamp": "2026-12-26T10:55:00.123456Z"
}
```

For initial display fetch the scorecard, render it and subscribe with its lastSeq. Apply each contiguous seq once and advance your local cursor only after applying the message. On disconnect reconnect with the last applied seq and bounded retry backoff. Do not reset at innings or session changes. The server replays missed balls before live balls. A current cursor waits quietly for the next delivery. A fresh snapshot is appropriate if the cursor is ahead or local state is lost.

This is a read-only feed. Do not send application messages. WebSocket control frames handle ping/pong. A slow or failed connection can close and must reconnect for replay. The timestamp is generated in UTC immediately before database insertion, **before commit**. Only committed deliveries are sent. See [verification and timing](../tests/README.md).

## POST /api/matches/{id}/predictions

Use `Authorization: Bearer <token>` and `Content-Type: application/json`. Both FAN and ADMIN are eligible. The authenticated subject supplies the user. Required JSON fields are integer innings (1 or 2), integer over (1 through the match quota) and bucket (exact string 0-5, 6-10 or 11+). The only optional field is sessionId, a positive integer. Include it from the latest snapshot to prevent a delayed submission landing in another session. Additional fields such as userId and pointsEarned are rejected.

```json
{"innings":1,"over":12,"bucket":"6-10"}
```

The session-aware form is also valid.

```json
{"innings":1,"over":12,"bucket":"6-10","sessionId":1}
```

HTTP 201 returns the saved prediction.

```json
{
  "id": 51,
  "matchId": "demo",
  "sessionId": 1,
  "innings": 1,
  "over": 12,
  "bucket": "6-10",
  "pointsEarned": null,
  "status": "PENDING"
}
```

Only the next unstarted over in the active innings is available. Before the first delivery this is over 1. During over 11 and immediately after its sixth legal ball this is over 12. Any first physical delivery locks its over, including a wide or no-ball. During over 20 of a T20 there is no next over. Each user gets one immutable submission per innings and over.

## GET /api/matches/{id}/predictions/me

Send the bearer token without a request body. HTTP 200 returns that user's latest-session view. The example shows one settled prediction and the pick for the eligible over.

```json
{
  "matchId": "demo",
  "sessionId": 1,
  "innings": 1,
  "eligibleOver": 12,
  "canPredict": false,
  "currentPrediction": {
    "id": 51, "innings": 1, "over": 12, "bucket": "6-10",
    "actualRuns": null, "actualBucket": null, "pointsEarned": null, "status": "PENDING"
  },
  "totalPoints": 10,
  "history": [
    {
      "id": 50, "innings": 1, "over": 10, "bucket": "11+",
      "actualRuns": 13, "actualBucket": "11+", "pointsEarned": 10, "status": "SCORED"
    },
    {
      "id": 51, "innings": 1, "over": 12, "bucket": "6-10",
      "actualRuns": null, "actualBucket": null, "pointsEarned": null, "status": "PENDING"
    }
  ]
}
```

History is ordered by innings then over and includes both innings in this session. currentPrediction is the matching history row for eligibleOver or null. A locked pick remains in history until it settles. canPredict is true exactly when there is an eligible over with no pick yet. eligibleOver is null when none is available. Without a session, sessionId and innings are null, history is empty and totalPoints is zero. A completed session remains visible until the next session starts.

PENDING and VOID rows have null actualRuns, actualBucket and pointsEarned. SCORED rows have integer actualRuns, an actualBucket string and 0, 3 or 10 points. A started partial final over counts using all its actual runs. Unstarted future overs become VOID. See the [scoring matrix](../ARCHITECTURE.md#prediction-settlement).

## GET /api/matches/{id}/leaderboard

Public GET with no body. HTTP 200 returns standings for the latest session, combining both innings. Only scored predictions count, including zero-point results. Rank starts at 1, ordered by points descending, then exact predictions descending, then userId ascending. A new session has an empty array. Before any session, sessionId is null.

```json
{
  "matchId": "demo",
  "sessionId": 1,
  "leaderboard": [
    {"rank":1,"userId":5,"name":"Indra","points":10,"correctPredictions":1,"totalPredictions":1}
  ]
}
```

## WebSocket leaderboard snapshots

Use the existing /ws socket. A settlement that changes predictions publishes the complete updated standings after commit. A new session's first ball triggers an empty reset. The only extra field compared with REST is type.

```json
{
  "type": "leaderboard",
  "matchId": "demo",
  "sessionId": 1,
  "leaderboard": [
    {"rank":1,"userId":5,"name":"Indra","points":10,"correctPredictions":1,"totalPredictions":1}
  ]
}
```

```json
{"type":"leaderboard","matchId":"demo","sessionId":2,"leaderboard":[]}
```

Replace the complete board for the matching session. Never increment the ball cursor on a leaderboard message. Snapshots can supersede unsent older snapshots. They are not part of ball replay. Fetch the REST leaderboard on initial connection and reconnect, and ignore stale sessions. Refresh predictions/me for private outcomes.

## Prediction and leaderboard errors

```json
{"status":409,"code":"OVER_LOCKED","message":"This over has already started."}
```

| HTTP | code | Meaning |
| --- | --- | --- |
| 400 | INVALID_PREDICTION | Malformed request, wrong field types, unsupported bucket or number outside limits |
| 401 | AUTH_REQUIRED | Missing or invalid bearer credentials for a private prediction API |
| 404 | MATCH_NOT_FOUND | Unknown match |
| 409 | NO_ACTIVE_SESSION | No running session |
| 409 | STALE_SESSION | Supplied sessionId differs from current session |
| 409 | WRONG_INNINGS | Requested innings is inactive |
| 409 | OVER_LOCKED | Over has started or completed |
| 409 | FUTURE_OVER | Over is later than the next available one |
| 409 | DUPLICATE_PREDICTION | The user already picked this eligible over |

## GET /api/matches/{id}/commentary?since=0&limit=50

Public. HTTP 200 returns stored lines in increasing ballSeq across sessions. The exclusive since cursor is a nonnegative signed 64-bit delivery sequence. Limit is 1–100, default 50. A missing page returns an empty commentaries array. An invalid range returns 400 and an unknown match returns 404.

```json
{"matchId":"demo","commentaries":[{"ballSeq":125,"sessionId":1,"text":"FOUR! Rohit Sharma adds four against Mitchell Starc.","source":"GENERATED"}]}
```

WebSocket commentary arrives independently after the corresponding delivery.

```json
{"type":"commentary","matchId":"demo","sessionId":1,"ballSeq":125,"text":"FOUR! Rohit Sharma adds four against Mitchell Starc.","source":"GENERATED"}
```

Attach by matchId, sessionId and ballSeq. Paginate by the final ballSeq. Generation may lag, and pages can have gaps while repair runs. Re-fetch from before any missing sequence. On reconnect, recover annotations separately from ball replay. Never advance the ball cursor on commentary or summary frames.

## POST /api/matches/{id}/ask

Supply Authorization: Bearer <token> and Content-Type: application/json. Send a single nonblank question of at most 500 UTF-16 code units without control characters.

```json
{"question":"Who is the top scorer?"}
```

HTTP 200 returns one string field.

```json
{"answer":"Rohit Sharma tops the scorecard with 78 off 46 balls."}
```

Unsupported questions also return 200.

```json
{"answer":"I can only answer questions supported by the recorded match data."}
```

The latest session and its current or final innings are the default. Specify "first innings" or "second innings" to change the scope. Examples include "Rohit runs evlo?", "Who is bowling?", "Required run rate?", "Last three completed overs" and "Recent wickets". "How many sixes have been hit?", "How many 6s?" and "Evlo six adichanga?" count sixes. "How many boundaries?" adds fours and sixes. Zero is a valid recorded count. Player questions such as "How many sixes has Rohit Sharma hit?" require a roster name or unique alias. "India score enna?" selects India's batting innings in this session, including during the chase. A missing or conflicting innings, unknown player or ambiguous alias returns the standard refusal. Ask one question at a time. Invalid bodies return 400, missing or invalid credentials 401 and unknown matches 404.

## GET /api/matches/{id}/innings/{innings}/summary

Public. Use innings 1 or 2. Optional positive sessionId selects a historical session of this match, for example /api/matches/demo/innings/1/summary?sessionId=1. Omit sessionId for the latest session. Invalid numbers return 400. Missing matches, sessions, incomplete innings and summaries still being prepared return 404. Retry after the completion event if necessary.

```json
{"matchId":"demo","sessionId":1,"innings":1,"summary":"India finished on 165 for 6 after 20.0 overs.","highlights":["Rohit Sharma tops the scorecard with 78 off 46 balls.","Mitchell Starc took 3 for 27.","14 fours and 6 sixes."],"source":"GENERATED"}
```

The WebSocket sends the same fields plus type.

```json
{"type":"innings_summary","matchId":"demo","sessionId":1,"innings":1,"summary":"India finished on 165 for 6 after 20.0 overs.","highlights":["Rohit Sharma tops the scorecard with 78 off 46 balls.","Mitchell Starc took 3 for 27.","14 fours and 6 sixes."],"source":"GENERATED"}
```

GENERATED means a validated provider selection for this request. CACHED_AI means reuse of a validated commentary pattern with fresh player substitutions. FALLBACK means a deterministic server rendering. Summaries always have exactly three highlights and use GENERATED or FALLBACK.

## GET /api/ai/diagnostics

ADMIN bearer only. HTTP 200 returns process-local counts since startup. The first three count persisted commentary. Successful counts validated provider outputs across all features, including one per successful batch. The successful_CHAT, successful_ASK, successful_BACKGROUND and successful_SUMMARY breakdown tracks moderation, question classification, commentary batches and recaps respectively. Cache hits and deterministic answers do not increase these counts. RateLimited counts upstream HTTP 429 responses. No credentials, prompts, questions or response content are returned.

```json
{"GENERATED":0,"CACHED_AI":0,"FALLBACK":0,"successful":0,"successful_CHAT":0,"successful_ASK":0,"successful_BACKGROUND":0,"successful_SUMMARY":0,"timeouts":0,"rateLimited":0,"refused":0,"budgetSkipped":0,"workerFailures":0}
```

## POST /api/matches/{id}/chat

Send Authorization: Bearer <token> and Content-Type: application/json. Only text is accepted. The JWT subject identifies the author. Names come from the account. Use 1–500 Unicode code points, at least one visible character, single line, no controls or directional overrides. The JSON body is limited to 8192 bytes. English, Tamil and Tanglish are supported.

```json
{"text":"What a fantastic six!"}
```

HTTP 201 returns the committed message.

```json
{"id":101,"matchId":"demo","userId":7,"name":"Indra","text":"What a fantastic six!","createdAt":"2026-12-26T14:30:00Z"}
```

## GET /api/matches/{id}/chat

Public. GET /api/matches/demo/chat?limit=50 returns HTTP 200. Limit is 1–100, default 50. Fetch the preceding page with ?limit=50&before=101 using the oldest displayed message ID. The optional positive 64-bit cursor must belong to this match. The server selects strictly earlier (createdAt, id) pairs, newest first, then reverses the page. History spans sessions.

```json
{"matchId":"demo","messages":[{"id":101,"matchId":"demo","userId":7,"name":"Indra","text":"What a fantastic six!","createdAt":"2026-12-26T14:30:00Z"}]}
```

An empty page returns `{"matchId":"demo","messages":[]}`. After commit, subscribed fans including the sender receive this frame on /ws.

```json
{"type":"chat","matchId":"demo","message":{"id":101,"userId":7,"name":"Indra","text":"What a fantastic six!","createdAt":"2026-12-26T14:30:00Z"}}
```

Subscribe before fetching history, merge by message id, sort by createdAt then id, and render all text and names as plain text. On reconnect fetch recent pages until they overlap local history. Chat never changes since or seq. An HTTP timeout can occur after commit. Check history before resending.

### Chat errors

Errors have numeric status and string message. HTTP 429 also has an integer retryAfterSeconds equal to the Retry-After header in seconds.

| HTTP | message | Handling |
| --- | --- | --- |
| 400 | Invalid request | Check JSON, text, limit or cursor |
| 401 | Invalid credentials | Supply a valid bearer token |
| 404 | Resource not found | Check match ID |
| 422 | Message rejected by moderation | Revise the message |
| 429 | Too many requests | Wait for the indicated interval |
| 503 | Moderation temporarily unavailable | Retry later |

```json
{"status":429,"message":"Too many requests","retryAfterSeconds":3}
```

Five attempts per user and match in ten rolling seconds. Invalid content, blocks and moderation failures consume attempts. Rate-limited attempts do not extend the window. Only approved content is stored and published. See [moderation and privacy](../ARCHITECTURE.md#fan-chat).

## GET /api/matches

No parameters or body. HTTP 200 returns an array sorted by match ID. Each summary describes the latest session and its highest innings number. Team objects always use id (integer), name and shortCode. A participant is an object with id and name.

```json
[
  {
    "id": "demo",
    "sessionId": 1,
    "status": "RUNNING",
    "teamA": {
      "id": 1,
      "name": "India",
      "shortCode": "IND"
    },
    "teamB": {
      "id": 2,
      "name": "Australia",
      "shortCode": "AUS"
    },
    "battingTeam": {
      "id": 1,
      "name": "India",
      "shortCode": "IND"
    },
    "bowlingTeam": {
      "id": 2,
      "name": "Australia",
      "shortCode": "AUS"
    },
    "innings": 1,
    "runs": 1,
    "wickets": 0,
    "legalBalls": 1,
    "overs": "0.1",
    "currentRunRate": 6,
    "target": null,
    "requiredRunRate": null,
    "lastSeq": 1
  }
]
```

Session status is RUNNING, COMPLETED or ABANDONED. Before the first session, status is NOT_STARTED, sessionId and the batting and bowling sides are null, innings is 0 and counters are zero. The innings and over numbers in play start at 1. Overs are strings in completed-overs.legal-balls format. Numeric rates use unrounded runs per six legal balls. The current rate is zero at zero legal balls. Target and requiredRunRate are null before the chase. Required rate is also null after completion or when no legal balls remain.

## GET /api/matches/{id}/balls?since=0

Example request `GET /api/matches/demo/balls?since=0`. No body. The optional since parameter is an exclusive nonnegative signed 64-bit sequence cursor, default 0. Negative or malformed values return 400. HTTP 200 returns exactly one property, balls. The array contains every later delivery across all sessions in ascending seq order. An up-to-date cursor returns `{"balls":[]}`.

```json
{
  "balls": [
    {
      "type": "ball",
      "matchId": "demo",
      "sessionId": 1,
      "seq": 1,
      "innings": 1,
      "over": 1,
      "deliveryNumber": 1,
      "striker": {
        "id": 1,
        "name": "Rohit Sharma"
      },
      "nonStriker": {
        "id": 2,
        "name": "Yashasvi Jaiswal"
      },
      "bowler": {
        "id": 14,
        "name": "Mitchell Marsh"
      },
      "runs": 1,
      "extras": 0,
      "extraType": "NONE",
      "wicket": false,
      "wicketType": null,
      "legal": true,
      "totalRuns": 1,
      "totalWickets": 0,
      "legalBalls": 1,
      "overs": "0.1",
      "currentRunRate": 6,
      "timestamp": "2026-12-26T10:55:00.123456Z"
    }
  ]
}
```

Each object is the immutable ball event. The participants are the players **before** the delivery. runs counts off-bat runs, extras counts extra runs for this delivery and totalRuns is the cumulative innings score. totalWickets and legalBalls are cumulative as well. extraType is NONE, WIDE or NO_BALL in the simulator. The database also permits BYE and LEG_BYE. wicketType is null or BOWLED for generated balls. legal and wicket are booleans. deliveryNumber is the physical count within the one-based over. It can exceed six. timestamp is a UTC ISO 8601 instant. seq increases across innings and sessions for one match ID.

## GET /api/matches/{id}/scorecard

Example request `GET /api/matches/demo/scorecard`. No body. HTTP 200 returns the latest session and a consistent lastSeq. Use this cursor as since on replay. The nested match object is the same summary returned in the match list.

```json
{
  "match": {
    "id": "demo",
    "sessionId": 1,
    "status": "RUNNING",
    "teamA": {
      "id": 1,
      "name": "India",
      "shortCode": "IND"
    },
    "teamB": {
      "id": 2,
      "name": "Australia",
      "shortCode": "AUS"
    },
    "battingTeam": {
      "id": 1,
      "name": "India",
      "shortCode": "IND"
    },
    "bowlingTeam": {
      "id": 2,
      "name": "Australia",
      "shortCode": "AUS"
    },
    "innings": 1,
    "runs": 1,
    "wickets": 0,
    "legalBalls": 1,
    "overs": "0.1",
    "currentRunRate": 6,
    "target": null,
    "requiredRunRate": null,
    "lastSeq": 1
  },
  "lastSeq": 1,
  "format": "T20",
  "oversPerInnings": 20,
  "innings": [
    {
      "innings": 1,
      "status": "RUNNING",
      "battingTeam": {
        "id": 1,
        "name": "India",
        "shortCode": "IND"
      },
      "bowlingTeam": {
        "id": 2,
        "name": "Australia",
        "shortCode": "AUS"
      },
      "runs": 1,
      "wickets": 0,
      "legalBalls": 1,
      "overs": "0.1",
      "extras": 0,
      "target": null,
      "currentRunRate": 6,
      "requiredRunRate": null,
      "remainingBalls": 119,
      "remainingRuns": null,
      "batting": [
        {
          "player": {
            "id": 1,
            "name": "Rohit Sharma"
          },
          "runs": 1,
          "balls": 1,
          "fours": 0,
          "sixes": 0,
          "out": false
        },
        {
          "player": {
            "id": 2,
            "name": "Yashasvi Jaiswal"
          },
          "runs": 0,
          "balls": 0,
          "fours": 0,
          "sixes": 0,
          "out": false
        }
      ],
      "bowling": [
        {
          "player": {
            "id": 14,
            "name": "Mitchell Marsh"
          },
          "legalBalls": 1,
          "overs": "0.1",
          "runs": 1,
          "wickets": 0,
          "wides": 0,
          "noBalls": 0,
          "economy": 6
        }
      ]
    }
  ],
  "striker": {
    "id": 2,
    "name": "Yashasvi Jaiswal"
  },
  "nonStriker": {
    "id": 1,
    "name": "Rohit Sharma"
  },
  "bowler": {
    "id": 14,
    "name": "Mitchell Marsh"
  },
  "freeHit": false,
  "lastSix": [
    {
      "type": "ball",
      "matchId": "demo",
      "sessionId": 1,
      "seq": 1,
      "innings": 1,
      "over": 1,
      "deliveryNumber": 1,
      "striker": {
        "id": 1,
        "name": "Rohit Sharma"
      },
      "nonStriker": {
        "id": 2,
        "name": "Yashasvi Jaiswal"
      },
      "bowler": {
        "id": 14,
        "name": "Mitchell Marsh"
      },
      "runs": 1,
      "extras": 0,
      "extraType": "NONE",
      "wicket": false,
      "wicketType": null,
      "legal": true,
      "totalRuns": 1,
      "totalWickets": 0,
      "legalBalls": 1,
      "overs": "0.1",
      "currentRunRate": 6,
      "timestamp": "2026-12-26T10:55:00.123456Z"
    }
  ],
  "winner": null,
  "result": null
}
```

innings contains available frames in batting order, first innings then chase. Each frame has batting and bowling arrays of figures from that session. remainingBalls is the scheduled quota minus legal balls, including unused deliveries when an innings ends early. remainingRuns is null without a target and otherwise floored at zero. Current participants are null outside live play. freeHit describes the next ball. lastSix contains up to six physical deliveries from this session, oldest first, including illegal balls. Before play both arrays are empty. winner is a team object or null. result is null until completion, then a description such as "India won by 5 runs" or "Match tied". The next scheduled delivery starts another session.

## POST /api/matches/{id}/simulate

Example request `POST /api/matches/demo/simulate` with `Authorization: Bearer <token>` and no body. A successful ADMIN request immediately commits one delivery and moves the next automatic deadline forward. HTTP 200 returns the ball directly.

```json
{
  "type": "ball",
  "matchId": "demo",
  "sessionId": 1,
  "seq": 1,
  "innings": 1,
  "over": 1,
  "deliveryNumber": 1,
  "striker": {
    "id": 1,
    "name": "Rohit Sharma"
  },
  "nonStriker": {
    "id": 2,
    "name": "Yashasvi Jaiswal"
  },
  "bowler": {
    "id": 14,
    "name": "Mitchell Marsh"
  },
  "runs": 1,
  "extras": 0,
  "extraType": "NONE",
  "wicket": false,
  "wicketType": null,
  "legal": true,
  "totalRuns": 1,
  "totalWickets": 0,
  "legalBalls": 1,
  "overs": "0.1",
  "currentRunRate": 6,
  "timestamp": "2026-12-26T10:55:00.123456Z"
}
```

There is no stop or reset operation. Each successful POST advances the sequence, so avoid blindly retrying an ambiguous request. A disabled or unsupported fixture returns 400. Missing or invalid authentication returns 401. A FAN receives 403. Authentication and authorization precede match lookup.

## Errors

Errors use a numeric status and a message, for example

```json
{
  "status": 404,
  "message": "Resource not found"
}
```

Other messages include Invalid request (400), Invalid credentials (401), Access denied (403) and Internal Server Error (500). See [authentication setup](../README.md#authentication-examples) for signup and login.
