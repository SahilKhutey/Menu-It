# P13-11-08 Retention Policy

| Resource | Frequency | Retention Target |
|---|---|---|
| PostgreSQL logical backup | Hourly | 48 hourly, 30 daily, 8 weekly, 12 monthly |
| WAL archive (PITR) | Continuous | 7–14 days |
| Restaurant media (`restic`) | Daily | 30 daily, 8 weekly, 12 monthly |
| Infrastructure & proxy config | Per commit | Git history + independent copy |
