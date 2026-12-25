import { PASSWORD_MIN } from "@agentic-hub/contracts";

const CHECKS = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/];

/** A hint, not a rule: the server only checks the length. Length and character variety raise the score (0–100). */
export function passwordStrength(password: string): { score: number; label: string; color: string } {
  const variety = CHECKS.filter((check) => check.test(password)).length;
  const score = Math.round(Math.min(password.length / 16, 1) * 40 + variety * 15);
  if (password.length < PASSWORD_MIN || score < 45) return { score, label: "Zaif", color: "red" };
  if (score < 75) return { score, label: "O'rtacha", color: "yellow" };
  return { score, label: "Kuchli", color: "teal" };
}
