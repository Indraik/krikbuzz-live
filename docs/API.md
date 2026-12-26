# Match HTTP and native WebSocket APIs

Use the backend on port 8080 or the Vite /api proxy. All examples describe the same illustrative first delivery. IDs and timestamps vary. Responses use JSON. The three GET routes are public. Unknown match IDs return 404. Only the POST requires an ADMIN bearer token. Public spectators can also subscribe via native WebSocket.

## WebSocket /ws?matchId=demo&since=100

Connect locally to `ws://localhost:8080/ws?matchId=demo&since=100`. In deployment use `wss://<host>/ws?matchId=demo&since=100` through a TLS endpoint forwarding WebSocket upgrades. No token, subscription message, STOMP framing or subprotocol is needed. The server sends one JSON **text frame per ball**, with the same fields, values and types as one element of the REST balls array. There is no wrapper, initial snapshot or replay-complete frame.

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
