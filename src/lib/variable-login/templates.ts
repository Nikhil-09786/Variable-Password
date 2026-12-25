export interface LoginTemplate {
  id: string;
  name: string;
  dsl: string;
  hint: string;
}

export const LOGIN_TEMPLATES: LoginTemplate[] = [
  {
    id: "simple",
    name: "Simple",
    dsl: "USER_CONSTANT + TIME",
    hint: "Your secret, then the 24-hour time.",
  },
  {
    id: "mixed",
    name: "Mixed",
    dsl: "FIRST_CHAR(DAY) + USER_CONSTANT + REVERSE(TIME) + DATE",
    hint: "First letter of the weekday, your secret, the time backwards, then the day of the month.",
  },
  {
    id: "maths",
    name: "Mental maths",
    dsl: "ADD(DATE, 7) + USER_CONSTANT + ADD(MINUTE, 23) + HOUR",
    hint: "Day of the month plus 7, your secret, minutes plus 23, then the hour. Change 7 and 23 to your own numbers.",
  },
  {
    id: "switch",
    name: "Even / odd days",
    dsl: "IF DATE IS EVEN THEN\n  TIME\nELSE\n  REVERSE(TIME)\nEND\n+ USER_CONSTANT + ADD(DATE, 11)",
    hint: "Starts with the time, written backwards on odd dates. Then your secret and the day plus 11.",
  },
];
