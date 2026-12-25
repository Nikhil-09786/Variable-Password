import { DEFAULT_SIMULATION_CONTEXT, type SimulationContext } from "@/lib/pattern-engine";

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timezone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timezone, formatter);
  }
  return formatter;
}

/** Turns a real instant into the wall-clock context the pattern engine evaluates. */
export function contextAt(instant: Date, timezone: string): SimulationContext {
  const part: Record<string, string> = {};
  for (const { type, value } of formatterFor(timezone).formatToParts(instant)) part[type] = value;
  return {
    ...DEFAULT_SIMULATION_CONTEXT,
    date: `${part.year}-${part.month}-${part.day}`,
    time: `${part.hour}:${part.minute}:${part.second}`,
    timezone,
  };
}
