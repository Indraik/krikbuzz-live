-- V2 keeps the endpoint and browser keys once per device. Existing rows
-- have no implicit consent for any match until an explicit opt-in.
CREATE TABLE push_match_opt_ins (
    subscription_id bigint NOT NULL REFERENCES push_subscriptions ON DELETE CASCADE,
    match_id varchar(64) NOT NULL REFERENCES matches,
    last_seq bigint NOT NULL CHECK (last_seq >= 0),
    PRIMARY KEY (match_id, subscription_id)
);
CREATE INDEX push_device_matches ON push_match_opt_ins (subscription_id);
