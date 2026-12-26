"""Public, read-only HTTPS and WSS checks. Python 3 standard library only."""
import base64
import hashlib
import http.client
import json
import os
import socket
import ssl
import sys
import time
import urllib.parse
import urllib.request


def check(condition, message):
    if not condition:
        raise RuntimeError(message)


def get(origin, path):
    with urllib.request.urlopen(origin + path, timeout=10) as response:
        check(response.status == 200, "HTTP request failed")
        return response.read()


def websocket(host, since):
    uri = urllib.parse.urlsplit("https://" + host)
    key = base64.b64encode(os.urandom(16)).decode()
    expected = base64.b64encode(hashlib.sha1(
        (key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()
    ).digest()).decode()
    with socket.create_connection((uri.hostname, uri.port or 443), timeout=10) as tcp:
        with ssl.create_default_context().wrap_socket(tcp, server_hostname=uri.hostname) as ws:
            ws.sendall((
                f"GET /ws?matchId=demo&since={since} HTTP/1.1\r\n"
                f"Host: {host}\r\nOrigin: https://{host}\r\n"
                "Connection: Upgrade\r\nUpgrade: websocket\r\n"
                f"Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: {key}\r\n\r\n"
            ).encode())
            with ws.makefile("rb") as stream:
                check(stream.readline(4096).startswith(b"HTTP/1.1 101 "), "WSS upgrade failed")
                headers = http.client.parse_headers(stream)
                check(headers.get("Sec-WebSocket-Accept") == expected, "Invalid WSS handshake")
                for _ in range(32):
                    flag, length = stream.read(2)
                    check(flag & 128 and not length & 128, "Unexpected WebSocket framing")
                    if length in (126, 127):
                        length = int.from_bytes(stream.read(2 if length == 126 else 8), "big")
                    check(length <= 1048576, "Unexpected frame size")
                    payload = stream.read(length)
                    if flag == 129:
                        event = json.loads(payload)
                        if event.get("type") == "ball":
                            check(event["seq"] == since + 1 and event["matchId"] == "demo",
                                  "Incorrect replay sequence")
                            return
                raise RuntimeError("No replayed delivery")


def main(host):
    origin = "https://" + host
    for attempt in range(24):
        try:
            check(json.loads(get(origin, "/api/health")) == {"status": "ok"}, "Health failed")
            break
        except (OSError, ValueError, RuntimeError):
            if attempt == 23:
                raise
            time.sleep(5)
    page = get(origin, "/")
    check(b'id="root"' in page and get(origin, "/match/demo") == page, "SPA fallback failed")
    card = json.loads(get(origin, "/api/matches/demo/scorecard"))
    last = card["lastSeq"]
    check(card["match"]["id"] == "demo", "Missing demo fixture")
    # Cold startup can finish before the first simulator tick.
    for _ in range(15):
        if last > 0:
            break
        time.sleep(1)
        last = json.loads(get(origin, "/api/matches/demo/scorecard"))["lastSeq"]
    check(last > 0, "No demo ball yet. Check simulator settings and retry after the first delivery.")
    websocket(host, last - 1)
    print(f"HTTPS, SPA, health, scorecard and WSS replay passed for demo sequence {last}.")


if __name__ == "__main__":
    main(sys.argv[1])
