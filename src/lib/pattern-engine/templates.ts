import type { PatternAst, PatternPurpose, PatternRecord, SimulationContext } from "./types";
import { serializeAstToDsl } from "./dsl";

export interface PatternTemplate {
  id: string;
  name: string;
  purpose: PatternPurpose;
  description: string;
  ast: PatternAst;
}

export const DEFAULT_SIMULATION_CONTEXT: SimulationContext = {
  date: "2026-12-01",
  time: "16:30:45",
  timezone: "Asia/Kolkata",
  sessionCounter: 1,
  userConstant: "UVAS",
  deviceContext: "WEB",
  allowDeviceContext: false,
};

export const PATTERN_TEMPLATES: PatternTemplate[] = [
  {
    id: "tpl_personal_classic",
    name: "Personal Pattern — Time + Date + Month + Year",
    purpose: "personal",
    description:
      "Classic chronological variable sequence combining 24-hour compact time, padded day, numeric month, and 4-digit year.",
    ast: {
      joinSeparator: "",
      blocks: [
        {
          id: "b_time",
          kind: "variable",
          variableId: "current_time",
          formatId: "24h_compact",
          transformations: [],
        },
        {
          id: "b_date",
          kind: "variable",
          variableId: "date",
          formatId: "dd_padded",
          transformations: [],
        },
        {
          id: "b_month",
          kind: "variable",
          variableId: "month",
          formatId: "mm_padded",
          transformations: [],
        },
        {
          id: "b_year",
          kind: "variable",
          variableId: "year",
          formatId: "yyyy_number",
          transformations: [],
        },
      ],
    },
  },
  {
    id: "tpl_banking_transform",
    name: "Banking Pattern — Day Initial + Reversed Date + Time",
    purpose: "banking",
    description:
      "Combines first character of weekday, reversed zero-padded date (preserving leading zeros), and 24-hour time with Roman month.",
    ast: {
      joinSeparator: "",
      blocks: [
        {
          id: "b_day",
          kind: "variable",
          variableId: "day_of_week",
          formatId: "full_upper",
          transformations: [{ type: "first_char" }],
        },
        {
          id: "b_date_rev",
          kind: "variable",
          variableId: "date",
          formatId: "dd_padded",
          transformations: [{ type: "reverse" }],
        },
        {
          id: "b_time_rev",
          kind: "variable",
          variableId: "current_time",
          formatId: "24h_compact",
          transformations: [],
        },
        {
          id: "b_month_roman",
          kind: "variable",
          variableId: "month",
          formatId: "roman",
          transformations: [],
        },
      ],
    },
  },
  {
    id: "tpl_work_conditional",
    name: "Work Pattern — Friday Conditional Switch",
    purpose: "work",
    description:
      "Uses conditional branching: on Friday outputs Time + Date + Month; on all other days outputs Month + Time + Date.",
    ast: {
      joinSeparator: "",
      blocks: [
        {
          id: "b_cond_friday",
          kind: "conditional",
          branches: [
            {
              id: "br_friday",
              condition: {
                kind: "comparison",
                left: { kind: "variable", variableId: "day_of_week", formatId: "full" },
                operator: "equals",
                right: { kind: "literal", value: "Friday" },
              },
              blocks: [
                {
                  id: "b_fri_time",
                  kind: "variable",
                  variableId: "current_time",
                  formatId: "24h_compact",
                  transformations: [],
                },
                {
                  id: "b_fri_date",
                  kind: "variable",
                  variableId: "date",
                  formatId: "dd_padded",
                  transformations: [],
                },
                {
                  id: "b_fri_month",
                  kind: "variable",
                  variableId: "month",
                  formatId: "mm_padded",
                  transformations: [],
                },
              ],
            },
          ],
          elseBlocks: [
            {
              id: "b_else_month",
              kind: "variable",
              variableId: "month",
              formatId: "mm_padded",
              transformations: [],
            },
            {
              id: "b_else_time",
              kind: "variable",
              variableId: "current_time",
              formatId: "24h_compact",
              transformations: [],
            },
            {
              id: "b_else_date",
              kind: "variable",
              variableId: "date",
              formatId: "dd_padded",
              transformations: [],
            },
          ],
        },
      ],
    },
  },
  {
    id: "tpl_backup_math",
    name: "Backup Pattern — Even/Odd Date & Digit Sum",
    purpose: "backup",
    description:
      "Demonstrates mathematical transforms and IS EVEN parity logic with zero-padded formatting.",
    ast: {
      joinSeparator: "-",
      blocks: [
        {
          id: "b_cond_even",
          kind: "conditional",
          branches: [
            {
              id: "br_even",
              condition: {
                kind: "comparison",
                left: { kind: "variable", variableId: "date", formatId: "d_numeric" },
                operator: "is_even",
              },
              blocks: [
                {
                  id: "b_month_rev",
                  kind: "variable",
                  variableId: "month",
                  formatId: "mm_padded",
                  transformations: [{ type: "reverse" }],
                },
              ],
            },
          ],
          elseBlocks: [
            {
              id: "b_month_norm",
              kind: "variable",
              variableId: "month",
              formatId: "mm_padded",
              transformations: [],
            },
          ],
        },
        {
          id: "b_hour_sum",
          kind: "variable",
          variableId: "hour",
          formatId: "24h_padded",
          transformations: [
            { type: "digit_sum" },
            { type: "leading_zeros", width: 2 },
          ],
        },
        {
          id: "b_week",
          kind: "variable",
          variableId: "week_number",
          formatId: "padded",
          transformations: [],
        },
      ],
    },
  },
];

export function createSeededPatterns(): PatternRecord[] {
  const now = "2026-12-01T11:00:00.000Z";
  return PATTERN_TEMPLATES.map((tpl, idx) => {
    const dsl = serializeAstToDsl(tpl.ast);
    return {
      id: `pat_seed_${idx + 1}`,
      name: tpl.name.split(" — ")[0] ?? tpl.name,
      description: tpl.description,
      purpose: tpl.purpose,
      status: idx === 0 ? "active" : "draft",
      currentVersion: 1,
      ast: structuredClone(tpl.ast),
      versions: [
        {
          version: 1,
          ast: structuredClone(tpl.ast),
          dsl,
          changeNote: "Initial template snapshot",
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
  });
}
