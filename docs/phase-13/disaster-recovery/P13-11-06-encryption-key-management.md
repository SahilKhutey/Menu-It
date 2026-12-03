# P13-11-06 Encryption & Key Management

- PostgreSQL dumps: `age` public-key encryption (`AGE_RECIPIENT` on host; private `age` identity kept offline/vaulted).
- Media backups: `restic` repository password (`RESTIC_PASSWORD_FILE`, vaulted separately).
- Never commit decryption keys or print them in CI logs. Maintain at least two independent recovery copies.
