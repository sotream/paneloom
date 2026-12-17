-- Sign out at the identity provider too (change rp-logout-setting); off by default, also for existing installations.
ALTER TABLE settings ADD COLUMN rp_logout boolean NOT NULL DEFAULT false;
