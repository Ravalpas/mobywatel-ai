-- Czyszczenie stanu technicznego nie powinno skanować wszystkich rekordów.
CREATE INDEX IF NOT EXISTS counters_expires_idx ON counters(expires);
CREATE INDEX IF NOT EXISTS demo_signals_expires_idx ON demo_signals(expires);
