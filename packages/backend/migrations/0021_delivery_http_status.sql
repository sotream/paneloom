-- The HTTP status of the receiver's answer to a webhook delivery's last attempt; null when there was none (email, timeout, network failure, old rows).
ALTER TABLE deliveries ADD COLUMN http_status integer CHECK (http_status BETWEEN 100 AND 599);
