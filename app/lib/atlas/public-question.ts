import type { AtlasDifficulty, AtlasId, AtlasQuestion } from "./types";

// The only question shape that may be sent to the browser during a test.
//
// Atlas returns the answer key with every question: isCorrect and
// commonMistake on each choice, plus explanation and the lookFor rubric. Any
// of those would let a student read the answer from the network tab, so they
// are stripped here and grading happens server-side (planning/architecture.md
// "Answer-key data never reaches the browser early"). They are shown only on
// the results page, after the attempt is COMPLETED.

export interface PublicAnswerChoice {
  id: AtlasId;
  choiceLetter: string;
  body: string;
}

export interface PublicQuestion {
  id: AtlasId;
  sectionId: AtlasId;
  domainId: AtlasId;
  questionType: string;
  body: string;
  difficulty: AtlasDifficulty;
  points: number | null;
  answerChoices: PublicAnswerChoice[];
}

// Built field by field (an allowlist), so a field Atlas adds later is never
// forwarded to the browser by accident.
export function toPublicQuestion(question: AtlasQuestion): PublicQuestion {
  return {
    id: question.id,
    sectionId: question.sectionId,
    domainId: question.domainId,
    questionType: question.questionType,
    body: question.body,
    difficulty: question.difficulty,
    points: question.points,
    answerChoices: question.answerChoices.map((c) => ({
      id: c.id,
      choiceLetter: c.choiceLetter,
      body: c.body,
    })),
  };
}
