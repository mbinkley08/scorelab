-- Issue #52: content models move to Atlas (ADR-008); content relations become
-- opaque Atlas reference strings. Also adds the database-level immutability
-- triggers for student_answers and messages (ADR-C007).
--
-- Safe as a plain drop: only test/section/domain structure was ever seeded
-- locally (no questions, no student answers), and staging is not bootstrapped.
-- The new NOT NULL snapshot columns on student_answers assume that table is
-- empty, which holds for every environment as of this migration.

-- ─── Drop foreign keys to content tables ────────────────────────────────────

ALTER TABLE "test_sections" DROP CONSTRAINT "test_sections_testId_fkey";
ALTER TABLE "domains" DROP CONSTRAINT "domains_testSectionId_fkey";
ALTER TABLE "questions" DROP CONSTRAINT "questions_testSectionId_fkey";
ALTER TABLE "questions" DROP CONSTRAINT "questions_domainId_fkey";
ALTER TABLE "answer_choices" DROP CONSTRAINT "answer_choices_questionId_fkey";
ALTER TABLE "test_enrollments" DROP CONSTRAINT "test_enrollments_testId_fkey";
ALTER TABLE "test_attempts" DROP CONSTRAINT "test_attempts_testId_fkey";
ALTER TABLE "student_answers" DROP CONSTRAINT "student_answers_questionId_fkey";
ALTER TABLE "student_answers" DROP CONSTRAINT "student_answers_selectedChoiceId_fkey";
ALTER TABLE "videos" DROP CONSTRAINT "videos_testId_fkey";
ALTER TABLE "videos" DROP CONSTRAINT "videos_testSectionId_fkey";
ALTER TABLE "videos" DROP CONSTRAINT "videos_domainId_fkey";

-- ─── student_answers: Atlas snapshot columns and non-MC responses ───────────

ALTER TABLE "student_answers" ADD COLUMN     "domainId" TEXT NOT NULL,
ADD COLUMN     "questionType" TEXT NOT NULL,
ADD COLUMN     "responseText" TEXT,
ADD COLUMN     "sectionId" TEXT NOT NULL,
ALTER COLUMN "selectedChoiceId" DROP NOT NULL;

-- Exactly one of selectedChoiceId (multiple choice) or responseText
-- (Grid-In value, essay text) is set on every answer.
ALTER TABLE "student_answers" ADD CONSTRAINT "student_answers_one_response_check"
  CHECK (("selectedChoiceId" IS NULL) <> ("responseText" IS NULL));

-- ─── Drop content tables and enums ──────────────────────────────────────────

DROP TABLE "tests";
DROP TABLE "test_sections";
DROP TABLE "domains";
DROP TABLE "questions";
DROP TABLE "answer_choices";

DROP TYPE "TestName";
DROP TYPE "SectionName";
DROP TYPE "Difficulty";

-- ─── Immutability triggers (ADR-C007) ───────────────────────────────────────
-- UPDATE is never permitted. DELETE and TRUNCATE are permitted only inside a
-- transaction that has opted in with:
--     SET LOCAL scorelab.coppa_purge = 'on';
-- which only the COPPA account-deletion and data-retention purge code paths
-- may do. This keeps the ON DELETE CASCADE chain from users working for
-- legally required deletion while blocking every other delete.

CREATE FUNCTION "scorelab_enforce_immutable"() RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE')
     AND current_setting('scorelab.coppa_purge', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NULL;
  END IF;

  RAISE EXCEPTION '% is not permitted on % (immutable table, see ADR-C007)', TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "student_answers_immutable"
  BEFORE UPDATE OR DELETE ON "student_answers"
  FOR EACH ROW EXECUTE FUNCTION "scorelab_enforce_immutable"();

CREATE TRIGGER "student_answers_no_truncate"
  BEFORE TRUNCATE ON "student_answers"
  FOR EACH STATEMENT EXECUTE FUNCTION "scorelab_enforce_immutable"();

CREATE TRIGGER "messages_immutable"
  BEFORE UPDATE OR DELETE ON "messages"
  FOR EACH ROW EXECUTE FUNCTION "scorelab_enforce_immutable"();

CREATE TRIGGER "messages_no_truncate"
  BEFORE TRUNCATE ON "messages"
  FOR EACH STATEMENT EXECUTE FUNCTION "scorelab_enforce_immutable"();
