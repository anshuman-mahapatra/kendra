export interface PasswordEvaluation {
  lengthValid: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
  isValid: boolean;
  firstError: string | null;
}

export function evaluatePassword(pw: string): PasswordEvaluation {
  const lengthValid = pw.length >= 8 && pw.length <= 16;
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasNumber = /[0-9]/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  const isValid = lengthValid && hasUpper && hasLower && hasNumber && hasSymbol;

  let firstError: string | null = null;
  if (pw.length < 8) firstError = 'Password must be at least 8 characters.';
  else if (pw.length > 16) firstError = 'Password must not exceed 16 characters.';
  else if (!hasUpper) firstError = 'Password must include an uppercase letter (A–Z).';
  else if (!hasLower) firstError = 'Password must include a lowercase letter (a–z).';
  else if (!hasNumber) firstError = 'Password must include a number (0–9).';
  else if (!hasSymbol) firstError = 'Password must include a symbol (e.g. @, #, $, !).';

  return {
    lengthValid,
    hasUpper,
    hasLower,
    hasNumber,
    hasSymbol,
    isValid,
    firstError,
  };
}
