package com.krikbuzz.live.notification;

import java.security.*;
import java.security.spec.ECGenParameterSpec;
import java.util.Base64;
import org.bouncycastle.jce.interfaces.*;
import org.bouncycastle.jce.provider.BouncyCastleProvider;

public final class PushTestKeys {
    public final String pub, priv, auth;

    public PushTestKeys() throws Exception {
        var generator = KeyPairGenerator.getInstance("EC", new BouncyCastleProvider());
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        var pair = generator.generateKeyPair();
        var encoder = Base64.getUrlEncoder().withoutPadding();
        pub = encoder.encodeToString(((ECPublicKey)pair.getPublic()).getQ().getEncoded(false));
        priv = encoder.encodeToString(org.bouncycastle.util.BigIntegers.asUnsignedByteArray(32,
                ((ECPrivateKey)pair.getPrivate()).getD()));
        auth = encoder.encodeToString(new SecureRandom().generateSeed(16));
    }
}
