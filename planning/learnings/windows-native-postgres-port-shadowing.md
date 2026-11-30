# Windows Native Postgres Shadowing Docker's Port 5432

**Related issues:** #52 (found while verifying the migration)

---

## ELI5

Two shops have the same street address. When you walk up from the street, you always end up in the old shop that's been there for years (the Windows Postgres service). Someone already inside the new shop's back room (`docker exec`) sees the new shop. You both think you're in "the shop at 5432," but you're looking at different shelves.

---

## The Problem

A PostgreSQL installed natively on Windows runs as a service (here `postgresql-x64-16`) and listens on port 5432. Docker Compose also publishes the container's Postgres on `localhost:5432`.

- **Host tools** (Prisma CLI, `npm run dev`, IntelliJ's database tool) connect to `localhost:5432` and reach the **native Windows server**
- **`docker exec <container> psql`** runs inside the container and reaches the **container's server**

Nothing errors. Each tool reports success against a different database, so a migration seems to apply, and then the tables "aren't there" when you check from the other tool.

---

## Diagnosing

```text
# PowerShell: is a native Postgres service running?
Get-Service postgresql*

# What owns port 5432?
Get-NetTCPConnection -LocalPort 5432 -State Listen |
  Select-Object LocalAddress, OwningProcess
Get-Process -Id <OwningProcess>

# From each tool, ask the server who it is
SELECT current_database(), inet_server_addr(), version();
```

If `version()` comes back different from the two tools, they're talking to different servers.

---

## Fixes

| Option | How | Tradeoff |
|---|---|---|
| Stop the native service | `Stop-Service postgresql-x64-16` and `Set-Service postgresql-x64-16 -StartupType Manual` (admin shell) | Anything else that relies on the native install stops working until it's started again |
| Move Docker's port | `ports: ["5433:5432"]` in compose, plus `DATABASE_URL=...localhost:5433/...` | Every local `.env` and doc has to use 5433 |
| Workaround for one-off checks | `docker exec ... psql postgresql://user:pass@host.docker.internal:5432/db` so both tools hit the same (native) server | Doesn't fix the root cause |

---

## ScoreLab Usage

Found during #52 migration verification. The workaround (row 3) was used so Prisma and psql checked the same server. The throwaway databases (`scorelab_mig_fresh`, `scorelab_mig_old`, `scorelab_mig_purge`) were dropped afterward.

> **ScoreLab Decision (2026-11-29):** stop the native service and set it to Manual start (row 1), so Docker's Postgres is the only server on 5432 and no `.env` or doc needs a different port. The native install and its data are still on disk. Run `Start-Service postgresql-x64-16` to use it for something else, and stop it again before working on ScoreLab.
>
> Side effect: all earlier local migrations had gone to the native server, so the Docker database was empty. `prisma migrate deploy` applied all 7 migrations to it. Any local test accounts from before exist only in the native server's database.
