"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import type { Clarification, ClarifyQuestion } from "../schemas";

type Props = {
  questions: ClarifyQuestion[];
  /** 1-based round, shown so the user knows how many questions are left. */
  round: number;
  maxRounds: number;
  pending: boolean;
  onSubmit: (answers: Clarification[]) => void;
  onSkip: () => void;
};

/** The agent's clarifying questions: suggested answers as chips, plus free text. */
export function ClarifyForm({ questions, round, maxRounds, pending, onSubmit, onSkip }: Props) {
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ""));
  // Checked per question shown, so a stale or extra entry can never block Continue.
  const complete = questions.every((_, i) => (answers[i] ?? "").trim().length > 0);

  const setAnswer = (i: number, value: string) =>
    setAnswers((prev) => questions.map((_, j) => (j === i ? value : (prev[j] ?? ""))));

  function submit() {
    if (!complete || pending) return;
    onSubmit(questions.map((q, i) => ({ question: q.question, answer: (answers[i] ?? "").trim() })));
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] text-muted-foreground">
        The task is a bit vague. Answer to get better subtasks
        <span className="text-subtle-foreground">
          {" "}
          · round {round} of {maxRounds}
        </span>
      </p>

      {questions.map((q, i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <p className="text-[13px] font-medium">{q.question}</p>
          {q.options.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {q.options.map((option) => (
                <Button
                  key={option}
                  type="button"
                  size="xs"
                  variant="outline"
                  className={cn(answers[i] === option && "border-primary bg-primary/10 text-foreground")}
                  onClick={() => setAnswer(i, option)}
                >
                  {option}
                </Button>
              ))}
            </div>
          )}
          <Input
            value={answers[i] ?? ""}
            onChange={(e) => setAnswer(i, e.target.value)}
            onKeyDown={(e) => {
              // The panel lives inside the task form: Enter must not submit it.
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            maxLength={500}
            placeholder="Your answer"
            aria-label={q.question}
            className="h-8"
          />
        </div>
      ))}

      <div className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={submit} disabled={!complete || pending}>
          Continue
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onSkip} disabled={pending}>
          Skip, break it down anyway
        </Button>
      </div>
    </div>
  );
}
