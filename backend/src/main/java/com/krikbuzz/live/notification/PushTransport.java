package com.krikbuzz.live.notification;

import nl.martijndwars.webpush.HttpRequest;

/** The transport receives only the library's signed, encrypted request. */
public interface PushTransport {
    int send(HttpRequest request) throws Exception;
}
