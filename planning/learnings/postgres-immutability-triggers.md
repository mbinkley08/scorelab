# Postgres Immutability Triggers and SET LOCAL Opt-Ins

**Related issues:** #52 | **Related ADR:** ADR-C007

---

## ELI5

The trigger is a guard standing at the door of the `messages` and `student_answers` tables. Nobody is allowed to change anything in there, ever. Nobody may throw anything away either, unless they show a one-time pass (the purge flag). The pass only works for the one trip it was issued for (one transaction), then it disappears.

---

## Core Concepts

### 1. A BEFORE trigger that raises an exception cancels the statement

```text
CREATE FUNCTION scorelab_enforce_immutable() RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE')
     AND current_setting('scorelab.coppa_purge', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NULL;
  END IF;
  RAISE EXCEPTION '% is not permitted on % (immutable table, see ADR-C007)',
    TG_OP, TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;
```

`RETURN OLD` from a BEFORE DELETE row trigger lets that row's delete go ahead. For a statement-level trigger, the return value is ignored.

### 2. TRUNCATE skips row triggers

`TRUNCATE` doesn't delete rows one at a time, so `FOR EACH ROW` triggers never fire. You need a separate statement-level trigger:

```text
CREATE TRIGGER messages_immutable
  BEFORE UPDATE OR DELETE ON messages
  FOR EACH ROW EXECUTE FUNCTION scorelab_enforce_immutable();

CREATE TRIGGER messages_no_truncate
  BEFORE TRUNCATE ON messages
  FOR EACH STATEMENT EXECUTE FUNCTION scorelab_enforce_immutable();
```

### 3. Cascades fire the child table's triggers

`ON DELETE CASCADE` deletes child rows with normal row deletes, so the child's BEFORE DELETE trigger runs. Deleting a `test_attempts` row can't quietly take its `student_answers` with it unless the purge flag is on. This is intended.

### 4. Custom settings as transaction-scoped flags

Postgres allows any setting name with a dot in it (`scorelab.coppa_purge`).

- `SET LOCAL` lasts until the end of the current transaction, then resets
- `current_setting(name, true)`: the `true` means "missing is OK", so it returns NULL instead of erroring when the setting was never set

Because it is transaction-scoped, the flag can't leak to the next request on a pooled connection, including PgBouncer in transaction mode. Plain `SET` (session scope) **would** leak. Never use it for this.

From Prisma, set the flag inside an interactive transaction:

```text
await db.$transaction(async (tx) => {
  await tx.$executeRaw`SELECT set_config('scorelab.coppa_purge', 'on', true)`
  await tx.user.delete({ where: { id: parentUserId } })
})
```

`set_config(name, value, true)` is the function form of `SET LOCAL`. Use it from code because `SET` statements can't take bound parameters.

### 5. XOR CHECK constraints

"Exactly one of these two columns is set" is a single CHECK:

```text
CHECK (("selectedChoiceId" IS NULL) <> ("responseText" IS NULL))
```

Comparing the two booleans with `<>` gives XOR, which rejects both-set and neither-set.

---

## Common Gotchas

- **The trigger blocks UPDATE even with the flag.** A purge only ever deletes, so answers and messages are never edited, by anyone
- **Every FK into an immutable table needs a cascade path.** A purge fails if a row elsewhere still references the account. Example: `messages.senderUserId` has no cascade, so deleting a parent who sent a message fails. Tracked as a follow-up issue
- **Prisma doesn't know triggers or CHECKs exist.** It won't create them, and drift detection won't notice if someone drops them. They live only in hand-written migration SQL. See `prisma-migrate-diff-custom-sql.md`
- **Test the purge with realistic data.** Make the parent a message sender or a video's tutor in the fixture, or a missing cascade won't show up

---

## ScoreLab Usage

`app/prisma/migrations/20261128000000_atlas_references_and_immutability_triggers/migration.sql` creates the function, both row triggers, both TRUNCATE triggers, and the `student_answers_one_response_check` CHECK.

Layer 1 is still the Prisma extension in `app/lib/db.ts`, which blocks `update`/`delete` on `Message` and `StudentAnswer` from application code. The trigger is layer 2, for raw SQL, admin tools, and future services.

Verified against a real database:
- UPDATE is blocked even with the flag on
- DELETE and TRUNCATE are blocked without the flag
- An attempt delete can't cascade into answers without the flag
- The flag is gone after COMMIT
- A flagged parent-account delete cascades cleanly
