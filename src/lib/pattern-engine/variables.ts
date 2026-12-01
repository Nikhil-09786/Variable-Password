import type {
  SimulationContext,
  TransformationType,
  TypedValue,
  VariableDefinition,
  VariableId,
} from "./types";

const ALL_STRING_TRANSFORMS: TransformationType[] = [
  "reverse",
  "uppercase",
  "lowercase",
  "first_char",
  "last_char",
  "extract_chars",
  "concatenate",
  "leading_zeros",
  "remove_spaces",
  "pad",
  "separator",
  "output_format",
];

const NUMERIC_AND_STRING_TRANSFORMS: TransformationType[] = [
  ...ALL_STRING_TRANSFORMS,
  "add",
  "subtract",
  "multiply",
  "modulo",
  "abs",
  "digit_sum",
  "reverse_digits",
];

export const VARIABLE_LIBRARY: VariableDefinition[] = [
  // ======================== TIME VARIABLES ========================
  {
    id: "current_time",
    name: "Current Time",
    category: "time",
    description: "Formatted hours and minutes from the active simulation clock.",
    dataType: "string",
    defaultFormat: "24h_compact",
    formats: [
      { id: "24h_compact", label: "24h Compact (1630)", example: "1630", outputType: "string", description: "4-digit 24-hour time without colon" },
      { id: "24h_colon", label: "24h Colon (16:30)", example: "16:30", outputType: "string", description: "24-hour HH:mm format" },
      { id: "24h_dash", label: "24h Dash (16-30)", example: "16-30", outputType: "string", description: "Hour followed by minute with hyphen" },
      { id: "12h_compact", label: "12h Compact (0430)", example: "0430", outputType: "string", description: "4-digit 12-hour time with leading zero" },
      { id: "12h_colon", label: "12h Colon (04:30)", example: "04:30", outputType: "string", description: "12-hour hh:mm format" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "1630",
    validationRules: ["Hours 00-23, Minutes 00-59", "Leading zeros preserved in string formats"],
  },
  {
    id: "hour",
    name: "Hour",
    category: "time",
    description: "Current hour component in 24-hour or 12-hour representation.",
    dataType: "string",
    defaultFormat: "24h_padded",
    formats: [
      { id: "24h_padded", label: "24h Padded (16 / 04)", example: "16", outputType: "string", description: "Zero-padded 24-hour value (00-23)" },
      { id: "24h_numeric", label: "24h Number (16 / 4)", example: "16", outputType: "number", description: "Numeric 24-hour value (0-23)" },
      { id: "12h_padded", label: "12h Padded (04)", example: "04", outputType: "string", description: "Zero-padded 12-hour value (01-12)" },
      { id: "12h_numeric", label: "12h Number (4)", example: "4", outputType: "number", description: "Numeric 12-hour value (1-12)" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "16",
    validationRules: ["Valid hour range 0-23 (24h) or 1-12 (12h)"],
  },
  {
    id: "minute",
    name: "Minute",
    category: "time",
    description: "Current minute within the hour.",
    dataType: "string",
    defaultFormat: "padded",
    formats: [
      { id: "padded", label: "Zero-Padded (05 / 30)", example: "30", outputType: "string", description: "Two-digit minute string (00-59)" },
      { id: "numeric", label: "Numeric (5 / 30)", example: "30", outputType: "number", description: "Unpadded minute number (0-59)" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "30",
    validationRules: ["Valid minute range 0-59"],
  },
  {
    id: "second",
    name: "Second",
    category: "time",
    description: "Current second within the minute.",
    dataType: "string",
    defaultFormat: "padded",
    formats: [
      { id: "padded", label: "Zero-Padded (09 / 45)", example: "45", outputType: "string", description: "Two-digit second string (00-59)" },
      { id: "numeric", label: "Numeric (9 / 45)", example: "45", outputType: "number", description: "Unpadded second number (0-59)" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "45",
    validationRules: ["Valid second range 0-59"],
  },
  {
    id: "am_pm",
    name: "AM / PM",
    category: "time",
    description: "Meridiem indicator for 12-hour clock.",
    dataType: "string",
    defaultFormat: "upper",
    formats: [
      { id: "upper", label: "Uppercase (PM)", example: "PM", outputType: "string", description: "AM or PM in uppercase" },
      { id: "lower", label: "Lowercase (pm)", example: "pm", outputType: "string", description: "am or pm in lowercase" },
      { id: "single", label: "Initial (P / A)", example: "P", outputType: "string", description: "Single character A or P" },
    ],
    supportedTransformations: ALL_STRING_TRANSFORMS,
    exampleOutput: "PM",
    validationRules: ["Derived from 24-hour clock (>= 12 is PM)"],
  },
  {
    id: "time_12h",
    name: "12-Hour Time",
    category: "time",
    description: "Explicit 12-hour clock reading with optional meridiem.",
    dataType: "string",
    defaultFormat: "hhmm_padded",
    formats: [
      { id: "hhmm_padded", label: "Compact (0430)", example: "0430", outputType: "string", description: "4-digit 12-hour time" },
      { id: "hh_mm_colon", label: "Colon (04:30)", example: "04:30", outputType: "string", description: "12-hour time with colon" },
      { id: "full_meridiem", label: "With AM/PM (04:30 PM)", example: "04:30 PM", outputType: "string", description: "12-hour time with meridiem" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "0430",
    validationRules: ["12-hour clock wraps 00->12 and 13..23->01..11"],
  },
  {
    id: "time_24h",
    name: "24-Hour Time",
    category: "time",
    description: "Explicit 24-hour military/ISO clock reading.",
    dataType: "string",
    defaultFormat: "hhmm_padded",
    formats: [
      { id: "hhmm_padded", label: "Compact (1630)", example: "1630", outputType: "string", description: "4-digit 24-hour time" },
      { id: "hhmmss_padded", label: "With Seconds (163045)", example: "163045", outputType: "string", description: "6-digit HHmmss string" },
      { id: "hh_mm_colon", label: "Colon (16:30)", example: "16:30", outputType: "string", description: "Standard HH:mm string" },
      { id: "hh_mm_ss_colon", label: "Full Colon (16:30:45)", example: "16:30:45", outputType: "string", description: "Standard HH:mm:ss string" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "1630",
    validationRules: ["24-hour clock 00:00:00 to 23:59:59"],
  },

  // ======================== DATE VARIABLES ========================
  {
    id: "date",
    name: "Date (Day of Month)",
    category: "date",
    description: "Calendar day of the month, with optional composite date layouts.",
    dataType: "string",
    defaultFormat: "dd_padded",
    formats: [
      { id: "dd_padded", label: "Zero-Padded (01)", example: "01", outputType: "string", description: "Two-digit day (01-31)" },
      { id: "d_numeric", label: "Numeric (1)", example: "1", outputType: "number", description: "Unpadded day number (1-31)" },
      { id: "dd_mm_slash", label: "Day/Month (01/12)", example: "01/12", outputType: "string", description: "DD/MM format" },
      { id: "ddmmyyyy", label: "Compact Full (01122026)", example: "01122026", outputType: "string", description: "DDMMYYYY 8-digit date" },
      { id: "dd_mm_yyyy_dash", label: "ISO-Style (01-12-2026)", example: "01-12-2026", outputType: "string", description: "DD-MM-YYYY format" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "01",
    validationRules: ["Valid calendar day 1-31"],
  },
  {
    id: "month",
    name: "Month",
    category: "date",
    description: "Calendar month in numeric, text, abbreviated, or Roman numeral format.",
    dataType: "string",
    defaultFormat: "mm_padded",
    formats: [
      { id: "mm_padded", label: "Zero-Padded (12 / 03)", example: "12", outputType: "string", description: "Two-digit month (01-12)" },
      { id: "m_numeric", label: "Numeric (12 / 3)", example: "12", outputType: "number", description: "Numeric month (1-12)" },
      { id: "full_name", label: "Full Name (December)", example: "December", outputType: "string", description: "Full English month name" },
      { id: "short_name", label: "Abbreviated (Dec)", example: "Dec", outputType: "string", description: "3-letter month abbreviation" },
      { id: "roman", label: "Roman Numeral (XII)", example: "XII", outputType: "string", description: "Classical Roman numeral I-XII" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "12",
    validationRules: ["Valid month 1-12"],
  },
  {
    id: "year",
    name: "Year",
    category: "date",
    description: "Full four-digit calendar year.",
    dataType: "number",
    defaultFormat: "yyyy_number",
    formats: [
      { id: "yyyy_number", label: "4-Digit Number (2026)", example: "2026", outputType: "number", description: "4-digit numeric year" },
      { id: "yyyy_string", label: "4-Digit String (2026)", example: "2026", outputType: "string", description: "4-digit string year" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "2026",
    validationRules: ["Gregorian calendar year"],
  },
  {
    id: "short_year",
    name: "Short Year",
    category: "date",
    description: "Two-digit year suffix.",
    dataType: "string",
    defaultFormat: "yy_padded",
    formats: [
      { id: "yy_padded", label: "2-Digit Padded (26 / 05)", example: "26", outputType: "string", description: "Zero-padded 2-digit year" },
      { id: "yy_numeric", label: "2-Digit Number (26 / 5)", example: "26", outputType: "number", description: "Numeric year modulo 100" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "26",
    validationRules: ["Year modulo 100 (00-99)"],
  },
  {
    id: "day_of_week",
    name: "Day of Week",
    category: "date",
    description: "Weekday name or code for the active date.",
    dataType: "string",
    defaultFormat: "full",
    formats: [
      { id: "full", label: "Full Name (Tuesday)", example: "Tuesday", outputType: "string", description: "Full weekday name" },
      { id: "full_upper", label: "Uppercase (TUESDAY)", example: "TUESDAY", outputType: "string", description: "Uppercase weekday name" },
      { id: "short_3", label: "3-Letter (Tue)", example: "Tue", outputType: "string", description: "3-letter weekday abbreviation" },
      { id: "short_2", label: "2-Letter (TU)", example: "TU", outputType: "string", description: "2-letter uppercase weekday code" },
    ],
    supportedTransformations: ALL_STRING_TRANSFORMS,
    exampleOutput: "Tuesday",
    validationRules: ["Computed accurately from calendar date"],
  },
  {
    id: "day_number",
    name: "Day Number (Weekday)",
    category: "date",
    description: "Numeric index of the day within the week.",
    dataType: "number",
    defaultFormat: "iso_1_7",
    formats: [
      { id: "iso_1_7", label: "ISO 1-7 (Mon=1..Sun=7)", example: "2", outputType: "number", description: "ISO-8601 weekday number" },
      { id: "sun_0_6", label: "0-6 (Sun=0..Sat=6)", example: "2", outputType: "number", description: "Zero-indexed weekday number" },
      { id: "iso_padded", label: "Padded ISO (02)", example: "02", outputType: "string", description: "2-digit padded weekday" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "2",
    validationRules: ["1-7 (ISO) or 0-6"],
  },
  {
    id: "day_of_year",
    name: "Day of Year",
    category: "date",
    description: "Ordinal day number within the calendar year (1-366).",
    dataType: "number",
    defaultFormat: "numeric",
    formats: [
      { id: "numeric", label: "Numeric (335)", example: "335", outputType: "number", description: "Unpadded ordinal day (1-366)" },
      { id: "padded_3", label: "3-Digit Padded (005 / 335)", example: "335", outputType: "string", description: "Zero-padded 3-digit day of year" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "335",
    validationRules: ["Accounts for leap years (1-365 or 1-366)"],
  },
  {
    id: "week_number",
    name: "Week Number",
    category: "date",
    description: "ISO-8601 week number of the year (01-53).",
    dataType: "number",
    defaultFormat: "numeric",
    formats: [
      { id: "numeric", label: "Numeric (49)", example: "49", outputType: "number", description: "ISO week number (1-53)" },
      { id: "padded", label: "Zero-Padded (04 / 49)", example: "49", outputType: "string", description: "2-digit ISO week number" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "49",
    validationRules: ["ISO-8601 week numbering (Monday start)"],
  },

  // ======================== ADVANCED VARIABLES ========================
  {
    id: "timezone_offset",
    name: "Selected Time Zone",
    category: "advanced",
    description: "User-selected time zone identifier or UTC offset.",
    dataType: "string",
    defaultFormat: "offset_compact",
    formats: [
      { id: "offset_compact", label: "Compact Offset (+0530)", example: "+0530", outputType: "string", description: "Numeric UTC offset without colon" },
      { id: "offset_colon", label: "ISO Offset (+05:30)", example: "+05:30", outputType: "string", description: "Standard UTC offset with colon" },
      { id: "iana", label: "IANA Zone (Asia/Kolkata)", example: "Asia/Kolkata", outputType: "string", description: "Full IANA time zone name" },
    ],
    supportedTransformations: ALL_STRING_TRANSFORMS,
    exampleOutput: "+0530",
    validationRules: ["Valid IANA time zone string"],
  },
  {
    id: "device_local_datetime",
    name: "Device-Local Date/Time",
    category: "advanced",
    description: "Combined compact date & time string in the active context.",
    dataType: "string",
    defaultFormat: "yyyymmddhhmm",
    formats: [
      { id: "yyyymmddhhmm", label: "Compact (202612011630)", example: "202612011630", outputType: "string", description: "YYYYMMDDHHmm string" },
      { id: "iso_basic", label: "ISO Basic (2026-12-01T16:30)", example: "2026-12-01T16:30", outputType: "string", description: "Readable ISO timestamp" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "202612011630",
    validationRules: ["Formatted using active simulation date/time"],
  },
  {
    id: "session_counter",
    name: "Session Counter",
    category: "advanced",
    description: "Configurable numeric sequence counter for simulation testing.",
    dataType: "number",
    defaultFormat: "padded_2",
    formats: [
      { id: "padded_2", label: "2-Digit Padded (01)", example: "01", outputType: "string", description: "Zero-padded 2-digit counter" },
      { id: "numeric", label: "Numeric (1)", example: "1", outputType: "number", description: "Raw numeric counter" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "01",
    validationRules: ["Non-negative integer 0-999999"],
  },
  {
    id: "user_constant",
    name: "User-Defined Constant",
    category: "advanced",
    description: "Personal static marker or numeric salt configured per block or context.",
    dataType: "string",
    defaultFormat: "text",
    formats: [
      { id: "text", label: "String Literal", example: "UVAS", outputType: "string", description: "Preserves characters and leading zeros" },
      { id: "number", label: "Numeric Constant", example: "42", outputType: "number", description: "Treated as number when valid digits" },
    ],
    supportedTransformations: NUMERIC_AND_STRING_TRANSFORMS,
    exampleOutput: "UVAS",
    validationRules: ["Max 32 characters; safe ASCII printable characters only"],
  },
  {
    id: "device_context",
    name: "Approved Device Context",
    category: "advanced",
    description: "Privacy-controlled optional device tag (only active when explicitly permitted).",
    dataType: "string",
    defaultFormat: "tag",
    formats: [
      { id: "tag", label: "Context Tag (WEB)", example: "WEB", outputType: "string", description: "Opt-in device/platform identifier" },
    ],
    supportedTransformations: ALL_STRING_TRANSFORMS,
    exampleOutput: "WEB",
    validationRules: ["Opt-in privacy flag must be enabled"],
    privacyNote: "Optional and disabled unless explicitly enabled by user preference.",
  },
];

export const VARIABLE_MAP: Record<VariableId, VariableDefinition> = Object.fromEntries(
  VARIABLE_LIBRARY.map((v) => [v.id, v])
) as Record<VariableId, VariableDefinition>;

const MONTH_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const MONTH_ROMAN = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
] as const;

const WEEKDAYS_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const WEEKDAYS_SHORT_3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAYS_SHORT_2 = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

export interface ParsedDateTimeParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  weekdaySun0: number; // 0..6
  weekdayIso: number; // 1..7
  dayOfYear: number; // 1..366
  isoWeek: number; // 1..53
  offsetMinutes: number;
}

function pad2(n: number): string {
  return String(Math.trunc(n)).padStart(2, "0");
}

function pad3(n: number): string {
  return String(Math.trunc(n)).padStart(3, "0");
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDayOfYear(year: number, month: number, day: number): number {
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let total = day;
  for (let i = 0; i < month - 1; i++) {
    total += daysInMonth[i] ?? 0;
  }
  return total;
}

export function getIsoWeekNumber(year: number, month: number, day: number): number {
  const dateUtc = new Date(Date.UTC(year, month - 1, day));
  const dayNum = dateUtc.getUTCDay() || 7;
  dateUtc.setUTCDate(dateUtc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dateUtc.getUTCFullYear(), 0, 1));
  return Math.ceil(((dateUtc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function getTimezoneOffsetMinutes(timezone: string, referenceUtcDate: Date): number {
  if (timezone === "UTC") return 0;
  try {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    const parts = dtf.formatToParts(referenceUtcDate);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const tzWallUtcMs = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour"),
      get("minute"),
      get("second")
    );
    return Math.round((tzWallUtcMs - referenceUtcDate.getTime()) / 60000);
  } catch {
    return 0;
  }
}

export function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function parseSimulationDateTime(ctx: SimulationContext):
  | { ok: true; parts: ParsedDateTimeParts }
  | { ok: false; error: string } {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ctx.date.trim());
  if (!dateMatch) {
    return { ok: false, error: `Invalid date "${ctx.date}". Expected YYYY-MM-DD.` };
  }
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);

  const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(ctx.time.trim());
  if (!timeMatch) {
    return { ok: false, error: `Invalid time "${ctx.time}". Expected HH:mm or HH:mm:ss.` };
  }
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = Number(timeMatch[3] ?? "00");

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return { ok: false, error: `Calendar date out of range: ${ctx.date}` };
  }
  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return { ok: false, error: `Non-existent calendar date: ${ctx.date}` };
  }
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return { ok: false, error: `Clock time out of range: ${ctx.time}` };
  }
  if (!isValidTimezone(ctx.timezone)) {
    return { ok: false, error: `Unknown IANA time zone: ${ctx.timezone}` };
  }

  const weekdaySun0 = checkDate.getUTCDay();
  const weekdayIso = weekdaySun0 === 0 ? 7 : weekdaySun0;
  const dayOfYear = getDayOfYear(year, month, day);
  const isoWeek = getIsoWeekNumber(year, month, day);
  const refDate = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  const offsetMinutes = getTimezoneOffsetMinutes(ctx.timezone, refDate);

  return {
    ok: true,
    parts: {
      year,
      month,
      day,
      hour,
      minute,
      second,
      weekdaySun0,
      weekdayIso,
      dayOfYear,
      isoWeek,
      offsetMinutes,
    },
  };
}

function formatOffset(minutes: number, withColon: boolean): string {
  const sign = minutes >= 0 ? "+" : "-";
  const abs = Math.abs(minutes);
  const hh = pad2(Math.floor(abs / 60));
  const mm = pad2(abs % 60);
  return withColon ? `${sign}${hh}:${mm}` : `${sign}${hh}${mm}`;
}

export function extractVariableValue(
  variableId: VariableId,
  formatId: string | undefined,
  parts: ParsedDateTimeParts,
  ctx: SimulationContext,
  customConstantOverride?: string
): { ok: true; value: TypedValue; resolvedFormatId: string } | { ok: false; message: string } {
  const def = VARIABLE_MAP[variableId];
  const resolvedFormatId = formatId && def.formats.some((f) => f.id === formatId)
    ? formatId
    : def.defaultFormat;

  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const isPm = parts.hour >= 12;

  const makeString = (raw: string): TypedValue => ({
    raw,
    numericValue: /^\d+$/.test(raw) ? Number(raw) : null,
    type: "string",
  });

  const makeNumber = (n: number): TypedValue => ({
    raw: String(n),
    numericValue: n,
    type: "number",
  });

  switch (variableId) {
    case "current_time": {
      if (resolvedFormatId === "24h_colon") return { ok: true, value: makeString(`${pad2(parts.hour)}:${pad2(parts.minute)}`), resolvedFormatId };
      if (resolvedFormatId === "24h_dash") return { ok: true, value: makeString(`${pad2(parts.hour)}-${pad2(parts.minute)}`), resolvedFormatId };
      if (resolvedFormatId === "12h_compact") return { ok: true, value: makeString(`${pad2(hour12)}${pad2(parts.minute)}`), resolvedFormatId };
      if (resolvedFormatId === "12h_colon") return { ok: true, value: makeString(`${pad2(hour12)}:${pad2(parts.minute)}`), resolvedFormatId };
      return { ok: true, value: makeString(`${pad2(parts.hour)}${pad2(parts.minute)}`), resolvedFormatId };
    }
    case "hour": {
      if (resolvedFormatId === "24h_numeric") return { ok: true, value: makeNumber(parts.hour), resolvedFormatId };
      if (resolvedFormatId === "12h_padded") return { ok: true, value: makeString(pad2(hour12)), resolvedFormatId };
      if (resolvedFormatId === "12h_numeric") return { ok: true, value: makeNumber(hour12), resolvedFormatId };
      return { ok: true, value: makeString(pad2(parts.hour)), resolvedFormatId };
    }
    case "minute": {
      if (resolvedFormatId === "numeric") return { ok: true, value: makeNumber(parts.minute), resolvedFormatId };
      return { ok: true, value: makeString(pad2(parts.minute)), resolvedFormatId };
    }
    case "second": {
      if (resolvedFormatId === "numeric") return { ok: true, value: makeNumber(parts.second), resolvedFormatId };
      return { ok: true, value: makeString(pad2(parts.second)), resolvedFormatId };
    }
    case "am_pm": {
      const base = isPm ? "PM" : "AM";
      if (resolvedFormatId === "lower") return { ok: true, value: makeString(base.toLowerCase()), resolvedFormatId };
      if (resolvedFormatId === "single") return { ok: true, value: makeString(base[0] ?? "A"), resolvedFormatId };
      return { ok: true, value: makeString(base), resolvedFormatId };
    }
    case "time_12h": {
      const mer = isPm ? "PM" : "AM";
      if (resolvedFormatId === "hh_mm_colon") return { ok: true, value: makeString(`${pad2(hour12)}:${pad2(parts.minute)}`), resolvedFormatId };
      if (resolvedFormatId === "full_meridiem") return { ok: true, value: makeString(`${pad2(hour12)}:${pad2(parts.minute)} ${mer}`), resolvedFormatId };
      return { ok: true, value: makeString(`${pad2(hour12)}${pad2(parts.minute)}`), resolvedFormatId };
    }
    case "time_24h": {
      if (resolvedFormatId === "hhmmss_padded") return { ok: true, value: makeString(`${pad2(parts.hour)}${pad2(parts.minute)}${pad2(parts.second)}`), resolvedFormatId };
      if (resolvedFormatId === "hh_mm_colon") return { ok: true, value: makeString(`${pad2(parts.hour)}:${pad2(parts.minute)}`), resolvedFormatId };
      if (resolvedFormatId === "hh_mm_ss_colon") return { ok: true, value: makeString(`${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}`), resolvedFormatId };
      return { ok: true, value: makeString(`${pad2(parts.hour)}${pad2(parts.minute)}`), resolvedFormatId };
    }
    case "date": {
      if (resolvedFormatId === "d_numeric") return { ok: true, value: makeNumber(parts.day), resolvedFormatId };
      if (resolvedFormatId === "dd_mm_slash") return { ok: true, value: makeString(`${pad2(parts.day)}/${pad2(parts.month)}`), resolvedFormatId };
      if (resolvedFormatId === "ddmmyyyy") return { ok: true, value: makeString(`${pad2(parts.day)}${pad2(parts.month)}${parts.year}`), resolvedFormatId };
      if (resolvedFormatId === "dd_mm_yyyy_dash") return { ok: true, value: makeString(`${pad2(parts.day)}-${pad2(parts.month)}-${parts.year}`), resolvedFormatId };
      return { ok: true, value: makeString(pad2(parts.day)), resolvedFormatId };
    }
    case "month": {
      if (resolvedFormatId === "m_numeric") return { ok: true, value: makeNumber(parts.month), resolvedFormatId };
      if (resolvedFormatId === "full_name") return { ok: true, value: makeString(MONTH_FULL[parts.month - 1] ?? "January"), resolvedFormatId };
      if (resolvedFormatId === "short_name") return { ok: true, value: makeString(MONTH_SHORT[parts.month - 1] ?? "Jan"), resolvedFormatId };
      if (resolvedFormatId === "roman") return { ok: true, value: makeString(MONTH_ROMAN[parts.month - 1] ?? "I"), resolvedFormatId };
      return { ok: true, value: makeString(pad2(parts.month)), resolvedFormatId };
    }
    case "year": {
      if (resolvedFormatId === "yyyy_string") return { ok: true, value: makeString(String(parts.year)), resolvedFormatId };
      return { ok: true, value: makeNumber(parts.year), resolvedFormatId };
    }
    case "short_year": {
      const yy = parts.year % 100;
      if (resolvedFormatId === "yy_numeric") return { ok: true, value: makeNumber(yy), resolvedFormatId };
      return { ok: true, value: makeString(pad2(yy)), resolvedFormatId };
    }
    case "day_of_week": {
      const full = WEEKDAYS_FULL[parts.weekdaySun0] ?? "Sunday";
      if (resolvedFormatId === "full_upper") return { ok: true, value: makeString(full.toUpperCase()), resolvedFormatId };
      if (resolvedFormatId === "short_3") return { ok: true, value: makeString(WEEKDAYS_SHORT_3[parts.weekdaySun0] ?? "Sun"), resolvedFormatId };
      if (resolvedFormatId === "short_2") return { ok: true, value: makeString(WEEKDAYS_SHORT_2[parts.weekdaySun0] ?? "SU"), resolvedFormatId };
      return { ok: true, value: makeString(full), resolvedFormatId };
    }
    case "day_number": {
      if (resolvedFormatId === "sun_0_6") return { ok: true, value: makeNumber(parts.weekdaySun0), resolvedFormatId };
      if (resolvedFormatId === "iso_padded") return { ok: true, value: makeString(pad2(parts.weekdayIso)), resolvedFormatId };
      return { ok: true, value: makeNumber(parts.weekdayIso), resolvedFormatId };
    }
    case "day_of_year": {
      if (resolvedFormatId === "padded_3") return { ok: true, value: makeString(pad3(parts.dayOfYear)), resolvedFormatId };
      return { ok: true, value: makeNumber(parts.dayOfYear), resolvedFormatId };
    }
    case "week_number": {
      if (resolvedFormatId === "padded") return { ok: true, value: makeString(pad2(parts.isoWeek)), resolvedFormatId };
      return { ok: true, value: makeNumber(parts.isoWeek), resolvedFormatId };
    }
    case "timezone_offset": {
      if (resolvedFormatId === "offset_colon") return { ok: true, value: makeString(formatOffset(parts.offsetMinutes, true)), resolvedFormatId };
      if (resolvedFormatId === "iana") return { ok: true, value: makeString(ctx.timezone), resolvedFormatId };
      return { ok: true, value: makeString(formatOffset(parts.offsetMinutes, false)), resolvedFormatId };
    }
    case "device_local_datetime": {
      if (resolvedFormatId === "iso_basic") {
        return {
          ok: true,
          value: makeString(`${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(parts.minute)}`),
          resolvedFormatId,
        };
      }
      return {
        ok: true,
        value: makeString(`${parts.year}${pad2(parts.month)}${pad2(parts.day)}${pad2(parts.hour)}${pad2(parts.minute)}`),
        resolvedFormatId,
      };
    }
    case "session_counter": {
      const count = Math.max(0, Math.min(999999, Math.trunc(ctx.sessionCounter)));
      if (resolvedFormatId === "numeric") return { ok: true, value: makeNumber(count), resolvedFormatId };
      return { ok: true, value: makeString(pad2(count)), resolvedFormatId };
    }
    case "user_constant": {
      const raw = (customConstantOverride ?? ctx.userConstant ?? "").slice(0, 32);
      if (!/^[\x20-\x7E]*$/.test(raw)) {
        return { ok: false, message: "User constant contains unsupported non-ASCII characters." };
      }
      if (resolvedFormatId === "number") {
        const parsed = Number(raw);
        if (!raw.trim() || !Number.isFinite(parsed)) {
          return { ok: false, message: `User constant "${raw}" is not a valid numeric constant.` };
        }
        return { ok: true, value: makeNumber(parsed), resolvedFormatId };
      }
      return { ok: true, value: makeString(raw), resolvedFormatId };
    }
    case "device_context": {
      if (!ctx.allowDeviceContext) {
        return {
          ok: false,
          message: "Device context is privacy-disabled. Enable 'Allow Device Context' in simulation settings to use it.",
        };
      }
      const tag = (ctx.deviceContext || "WEB").trim().slice(0, 24);
      return { ok: true, value: makeString(tag), resolvedFormatId };
    }
  }
}

export const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Australia/Sydney",
] as const;
