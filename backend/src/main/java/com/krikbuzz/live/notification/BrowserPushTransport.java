package com.krikbuzz.live.notification;

import jakarta.annotation.PreDestroy;
import nl.martijndwars.webpush.HttpRequest;
import org.apache.hc.client5.http.classic.methods.HttpPost;
import org.apache.hc.client5.http.config.*;
import org.apache.hc.client5.http.impl.classic.*;
import org.apache.hc.client5.http.impl.io.PoolingHttpClientConnectionManagerBuilder;
import org.apache.hc.core5.http.ContentType;
import org.apache.hc.core5.http.io.entity.ByteArrayEntity;
import org.apache.hc.core5.util.Timeout;
import org.springframework.stereotype.Component;

@Component
final class BrowserPushTransport implements PushTransport {
    private final CloseableHttpClient client;

    BrowserPushTransport(WebPushSettings settings) {
        if (!settings.enabled()) {
            client = null;
            return;
        }
        var timeout = Timeout.ofSeconds(4);
        var pool = PoolingHttpClientConnectionManagerBuilder.create()
                .setDnsResolver(new PushEndpoint())
                .setDefaultConnectionConfig(ConnectionConfig.custom()
                        .setConnectTimeout(timeout).setSocketTimeout(timeout).build())
                .setMaxConnTotal(4).build();
        client = HttpClients.custom().setConnectionManager(pool)
                .disableRedirectHandling().disableAutomaticRetries().disableCookieManagement()
                .setDefaultRequestConfig(RequestConfig.custom().setConnectionRequestTimeout(timeout)
                        .setResponseTimeout(timeout).build()).build();
    }

    @Override public int send(HttpRequest request) throws Exception {
        if (!PushEndpoint.trusted(request.getUrl())) throw new IllegalArgumentException();
        var post = new HttpPost(request.getUrl());
        request.getHeaders().forEach(post::setHeader);
        post.setEntity(new ByteArrayEntity(request.getBody(), ContentType.APPLICATION_OCTET_STREAM));
        try (var response = client.executeOpen(null, post, null)) {
            return response.getCode();
        }
    }

    @PreDestroy void close() throws Exception {
        if (client != null) client.close();
    }
}
