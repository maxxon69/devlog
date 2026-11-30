import "server-only";

import { findDuplicateTitles, TITLE_MAX } from "@/features/tasks/core";

import { DECOMPOSE_MAX_SUBTASKS, type DecomposeResult, type ProposedSubtask } from "../../schemas";
import type { DecomposeInput } from "./agent";

/**
 * Deterministic stand-in for the model in mock mode. A short description
 * (and clarify allowed, nothing answered yet) → clarify; otherwise template
 * subtasks in the task's script (Cyrillic → Ukrainian), minus existing ones.
 */
export function mockDecompose({ task, context, clarifications }: DecomposeInput): { result: DecomposeResult } {
  const text = `${task.title} ${task.description}`;
  const uk = /\p{Script=Cyrillic}/u.test(text);
  const vague = task.description.trim().split(/\s+/).filter(Boolean).length < 8;

  if (context.clarifyAllowed && vague && clarifications.length === 0) {
    return { result: { kind: "clarify", questions: uk ? UK_QUESTIONS : EN_QUESTIONS } };
  }

  const templates = (uk ? ukTemplates : enTemplates)(task.title);
  const { existing } = findDuplicateTitles(
    templates.map((t) => t.title),
    context.existingSubtaskTitles,
  );
  const subtasks = templates.filter((t) => !existing.includes(t.title)).slice(0, Math.min(5, DECOMPOSE_MAX_SUBTASKS));
  return { result: { kind: "subtasks", subtasks } };
}

const EN_QUESTIONS = [
  {
    question: "What is the expected outcome when this task is done?",
    options: ["A shipped feature", "A bug fix", "An investigation with findings"],
  },
  { question: "Which part of the system does it touch?", options: ["Frontend", "Backend", "Both"] },
];

const UK_QUESTIONS = [
  {
    question: "Який очікуваний результат, коли задачу буде виконано?",
    options: ["Готова фіча", "Виправлений баг", "Дослідження з висновками"],
  },
  { question: "Яку частину системи це зачіпає?", options: ["Фронтенд", "Бекенд", "Обидві"] },
];

function implement(prefix: string, title: string): string {
  return `${prefix}${title}`.slice(0, TITLE_MAX);
}

function enTemplates(title: string): ProposedSubtask[] {
  return [
    s("Define acceptance criteria", "Write down what done means and agree on edge cases.", "high", "Avoids rework later."),
    s("Design the approach", "Sketch the data flow and the components to change.", "medium", "Surfaces risks before coding."),
    s(implement("Implement: ", title), "Build the change behind the agreed design.", "high", "The core of the task."),
    s("Cover with tests", "Add unit tests for the main paths and edge cases.", "medium", "Keeps the change safe to refactor."),
    s("Review and update docs", "Open a PR, address review, update README or docs.", "low", "Shares the context with the team."),
    s("Verify on staging", "Check the change end to end on staging.", "medium", "Catches environment issues."),
  ];
}

function ukTemplates(title: string): ProposedSubtask[] {
  return [
    s("Визначити критерії приймання", "Описати, що означає «готово», і погодити крайові випадки.", "high", "Менше переробок потім."),
    s("Спроєктувати рішення", "Накидати потік даних і компоненти, які треба змінити.", "medium", "Ризики видно до коду."),
    s(implement("Реалізувати: ", title), "Зробити зміну за погодженим дизайном.", "high", "Основна частина задачі."),
    s("Покрити тестами", "Додати юніт-тести на основні сценарії та крайові випадки.", "medium", "Зміну безпечно рефакторити."),
    s("Ревʼю та документація", "Відкрити PR, пройти ревʼю, оновити README чи документацію.", "low", "Команда має контекст."),
    s("Перевірити на стейджингу", "Перевірити зміну наскрізно на стейджингу.", "medium", "Ловить проблеми середовища."),
  ];
}

function s(
  title: string,
  description: string,
  priority: ProposedSubtask["priority"],
  rationale: string,
): ProposedSubtask {
  return { title, description, priority, rationale };
}
