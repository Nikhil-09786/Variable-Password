import {
  createSeededPatterns,
  serializeAstToDsl,
  type PatternAst,
  type PatternPurpose,
  type PatternRecord,
  type PatternStatus,
} from "@/lib/pattern-engine";

const STORAGE_KEY = "uvas.patterns.v1";

export interface SavePatternInput {
  id?: string;
  name: string;
  description: string;
  purpose: PatternPurpose;
  status: PatternStatus;
  ast: PatternAst;
  changeNote?: string;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadPatterns(): PatternRecord[] {
  if (!isBrowser()) {
    return createSeededPatterns();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createSeededPatterns();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seeded = createSeededPatterns();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return parsed as PatternRecord[];
  } catch {
    return createSeededPatterns();
  }
}

export function persistPatterns(patterns: PatternRecord[]): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(patterns));
}

export function getPatternById(id: string): PatternRecord | undefined {
  return loadPatterns().find((p) => p.id === id);
}

export function savePattern(input: SavePatternInput): PatternRecord {
  const existingList = loadPatterns();
  const now = new Date().toISOString();
  const dsl = serializeAstToDsl(input.ast);

  if (input.id) {
    const idx = existingList.findIndex((p) => p.id === input.id);
    if (idx !== -1) {
      const prev = existingList[idx]!;
      const nextVersion = prev.currentVersion + 1;
      const updated: PatternRecord = {
        ...prev,
        name: input.name.trim() || prev.name,
        description: input.description.trim(),
        purpose: input.purpose,
        status: input.status,
        currentVersion: nextVersion,
        ast: structuredClone(input.ast),
        versions: [
          {
            version: nextVersion,
            ast: structuredClone(input.ast),
            dsl,
            changeNote: input.changeNote?.trim() || `Saved version v${nextVersion}`,
            createdAt: now,
          },
          ...prev.versions,
        ],
        updatedAt: now,
      };
      const nextList = [...existingList];
      nextList[idx] = updated;
      persistPatterns(nextList);
      return updated;
    }
  }

  const created: PatternRecord = {
    id: `pat_${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim() || "Untitled Pattern",
    description: input.description.trim(),
    purpose: input.purpose,
    status: input.status,
    currentVersion: 1,
    ast: structuredClone(input.ast),
    versions: [
      {
        version: 1,
        ast: structuredClone(input.ast),
        dsl,
        changeNote: input.changeNote?.trim() || "Initial pattern creation",
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  persistPatterns([created, ...existingList]);
  return created;
}

export function duplicatePattern(id: string): PatternRecord | null {
  const list = loadPatterns();
  const target = list.find((p) => p.id === id);
  if (!target) return null;
  const now = new Date().toISOString();
  const clone: PatternRecord = {
    ...structuredClone(target),
    id: `pat_${crypto.randomUUID().slice(0, 8)}`,
    name: `${target.name} (Copy)`,
    status: "draft",
    currentVersion: 1,
    versions: [
      {
        version: 1,
        ast: structuredClone(target.ast),
        dsl: serializeAstToDsl(target.ast),
        changeNote: `Duplicated from ${target.name} v${target.currentVersion}`,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  persistPatterns([clone, ...list]);
  return clone;
}

export function updatePatternMetadata(
  id: string,
  patch: Partial<Pick<PatternRecord, "name" | "description" | "purpose" | "status">>
): PatternRecord | null {
  const list = loadPatterns();
  const idx = list.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  const current = list[idx]!;
  const updated: PatternRecord = {
    ...current,
    name: patch.name !== undefined ? patch.name.trim() || current.name : current.name,
    description: patch.description !== undefined ? patch.description.trim() : current.description,
    purpose: patch.purpose ?? current.purpose,
    status: patch.status ?? current.status,
    updatedAt: new Date().toISOString(),
  };
  const next = [...list];
  next[idx] = updated;
  persistPatterns(next);
  return updated;
}

export function restorePatternVersion(patternId: string, versionNumber: number): PatternRecord | null {
  const list = loadPatterns();
  const idx = list.findIndex((p) => p.id === patternId);
  if (idx === -1) return null;
  const current = list[idx]!;
  const targetVersion = current.versions.find((v) => v.version === versionNumber);
  if (!targetVersion) return null;

  const now = new Date().toISOString();
  const nextVersionNum = current.currentVersion + 1;
  const restored: PatternRecord = {
    ...current,
    currentVersion: nextVersionNum,
    ast: structuredClone(targetVersion.ast),
    versions: [
      {
        version: nextVersionNum,
        ast: structuredClone(targetVersion.ast),
        dsl: targetVersion.dsl,
        changeNote: `Restored from v${versionNumber}`,
        createdAt: now,
      },
      ...current.versions,
    ],
    updatedAt: now,
  };
  const next = [...list];
  next[idx] = restored;
  persistPatterns(next);
  return restored;
}

export function deletePattern(id: string): boolean {
  const list = loadPatterns();
  const filtered = list.filter((p) => p.id !== id);
  if (filtered.length === list.length) return false;
  persistPatterns(filtered);
  return true;
}

export function resetToSeededPatterns(): PatternRecord[] {
  const seeded = createSeededPatterns();
  persistPatterns(seeded);
  return seeded;
}
