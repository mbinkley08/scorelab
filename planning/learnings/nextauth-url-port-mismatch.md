# NEXTAUTH_URL Port Mismatch: The Silent Sign-In Bounce

**Related issues:** #55 (found while re-testing sign-in), #57 (sign-out button)

---

## ELI5

You order a pizza from your apartment (port 3001), but the address on file with the pizza shop (Google) is your old apartment next door (port 3000). The driver delivers it next door. Someone else answers, doesn't know about your order, and you're left at your door with no pizza and no error message.

---

## The Problem

Symptom: click "Sign in with Google", pick an account, and you land back on the "Welcome to ScoreLab" sign-in screen. No error page, no `?error=` message, nothing obviously wrong in the terminal.

What actually happened:
1. `docker compose up -d` (with no service names) started **every** service in `docker-compose.yml`, including the `app` container, which took port **3000**
2. `npm run dev` found 3000 busy and started on **3001**
3. Sign-in began on 3001, but `NEXTAUTH_URL=http://localhost:3000` and Google's registered redirect URI both point at **3000**
4. Google sent the OAuth callback to 3000, the **Docker container**, a separate copy of the app built from older code
5. The callback never reached the server that started the sign-in, so the handshake couldn't finish

---

## Core Concepts

### 1. The OAuth redirect URI is registered with Google

Google only redirects to URIs registered in the Google Cloud console. ScoreLab's is `http://localhost:3000/api/auth/callback/google`. A dev server on any other port can start a sign-in, but it can never receive the callback.

### 2. NEXTAUTH_URL decides the callback address

next-auth builds the `redirect_uri` it sends to Google from `NEXTAUTH_URL`. If the server isn't really at that address, the callback goes somewhere else.

### 3. Next.js silently picks another port

When 3000 is taken, `next dev` moves to 3001 and prints only an info line. Nothing fails, so it's easy to miss.

### 4. Find who owns a port (Windows)

```text
netstat -ano | findstr :3000
docker ps --format "{{.Names}}\t{{.Ports}}"
```

In #55, the PID on 3000 was `com.docker.backend.exe`, so the `scorelab-app-1` container owned the port.

---

## Common Gotchas

- **`docker compose up -d` vs `docker compose up -d postgres redis`:** the first starts the app container too. For `npm run dev` work, start only the backing services.
- **Check the port in the `npm run dev` startup output.** If it isn't 3000, OAuth won't work. Stop whatever owns 3000 first.
- **There's no sign-out button yet (#57).** next-auth's built-in page at `http://localhost:3000/api/auth/signout` works in the meantime, because ScoreLab only overrides the `signIn` page in `lib/auth.ts`.

---

## ScoreLab Usage

Found while re-testing parent/student sign-in after the next-auth 4.24.15 upgrade in #55. The upgrade itself was fine. Once the dev server was on 3000, all three checks passed:
- Parent signs in and lands on `/parent/dashboard`
- Student signs in and lands on `/student/dashboard`
- Student visiting `/parent/dashboard` or `/parent/billing` is redirected back to `/student/dashboard` (`requireParentUser` in `lib/dal.ts`)

> **ScoreLab Decision:** the local dev command is `docker compose up -d postgres redis`, then `npm run dev` from `app/`. The `app` container is for running the full stack with `docker compose up`, not for day-to-day development. `infrastructure-devops.md` was updated to match.
