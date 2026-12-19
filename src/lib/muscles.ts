export type MuscleGroup =
  | "chest" | "lats" | "traps" | "lower_back" | "front_delts" | "side_delts" | "rear_delts" | "biceps" | "triceps" | "forearms"
  | "abs" | "quads" | "hamstrings" | "glutes" | "adductors" | "calves" | "other";

export const MUSCLE_GROUPS: MuscleGroup[] = [
  "chest", "lats", "traps", "lower_back", "front_delts", "side_delts", "rear_delts", "biceps", "triceps", "forearms",
  "abs", "quads", "hamstrings", "glutes", "adductors", "calves", "other",
];

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  chest: "peito",
  lats: "dorsal",
  traps: "trapézio",
  lower_back: "lombar",
  front_delts: "delt. anterior",
  side_delts: "delt. lateral",
  rear_delts: "delt. posterior",
  biceps: "bíceps",
  triceps: "tríceps",
  forearms: "antebraço",
  abs: "abdômen",
  quads: "quadríceps",
  hamstrings: "posteriores",
  glutes: "glúteos",
  adductors: "adutores",
  calves: "panturrilhas",
  other: "não classificado",
};

export function asMuscleGroup(v: string | null | undefined): MuscleGroup {
  if (v === "back") return "lats";
  if (v === "shoulders") return "front_delts";
  return (MUSCLE_GROUPS as string[]).includes(v ?? "") ? (v as MuscleGroup) : "other";
}

/** Grupo secundário: null quando ausente/inválido/"other". */
export function asSecondaryGroup(v: string | null | undefined): Exclude<MuscleGroup, "other"> | null {
  const g = asMuscleGroup(v);
  return g === "other" ? null : g;
}

/** Espelho da função SQL suggest_muscle_group. */
export function suggestMuscleGroup(name: string): MuscleGroup {
  const n = name.toLowerCase();
  const t = (re: RegExp) => re.test(n);
  if (t(/adutor|adução|aducao|adductor/)) return "adductors";
  if (t(/panturrilha|gemeo|gêmeo|calf|soleo|sóleo/)) return "calves";
  if (t(/stiff|flexora|posterior de coxa|romeno|rdl|good morning|leg curl|nordic/)) return "hamstrings";
  if (t(/gluteo|glúteo|hip thrust|elevacao pelvica|elevação pélvica|coice|abdu/)) return "glutes";
  if (t(/agacham|squat|leg press|extensora|hack|afundo|passada|bulgaro|búlgaro|sissy|quadriceps|quadríceps/)) return "quads";
  if (t(/abdom|abdômen|prancha|crunch|abs|infra|supra|oblíquo|obliquo/)) return "abs";
  if (t(/antebraco|antebraço|punho|wrist|farmer/)) return "forearms";
  if (t(/triceps|tríceps|frances|francês|testa|corda|mergulho|paralela|pushdown|skull/)) return "triceps";
  if (t(/rosca|biceps|bíceps|curl|scott|martelo/)) return "biceps";
  if (t(/encolhimento|trapezio|trapézio|shrug|remada alta/)) return "traps";
  if (t(/lombar|hiperextens|extensores|eretor|levantamento terra|^terra| terra/)) return "lower_back";
  if (t(/crucifixo inverso|crucifixo invertido|face pull|posterior de ombro|deltoide posterior|deltóide posterior|voador inverso|reverse fly|peck deck inverso/)) return "rear_delts";
  if (t(/elevacao lateral|elevação lateral|lateral raise/)) return "side_delts";
  if (t(/desenvolvimento|elevacao frontal|elevação frontal|ombro|shoulder|arnold|militar|overhead/)) return "front_delts";
  if (t(/remada|puxada|barra fixa|pull|row|pulldown|costas|serrote|dorsal|pullover/)) return "lats";
  if (t(/supino|crucifixo|peito|chest|fly|crossover|cross over|flexao|flexão|peck|pec deck|push up/)) return "chest";
  return "other";
}

/** Espelho da função SQL suggest_secondary_group. */
export function suggestSecondaryGroup(name: string): Exclude<MuscleGroup, "other"> | null {
  const n = name.toLowerCase();
  const t = (re: RegExp) => re.test(n);
  if (t(/remada|puxada|barra fixa|pulldown|serrote|chin/)) return "biceps";
  if (t(/supino|flexao|flexão|push up|desenvolvimento|militar|overhead|arnold|mergulho|paralela/)) return "triceps";
  if (t(/agacham|squat|leg press|hack|afundo|passada|bulgaro|búlgaro/)) return "glutes";
  if (t(/stiff|romeno|rdl|terra|hip thrust|elevacao pelvica|elevação pélvica/)) return "hamstrings";
  return null;
}

/** Semana seg–dom contendo a data (strings YYYY-MM-DD, horário local). */
export function weekRange(anchor: Date): { start: string; end: string; startDate: Date; endDate: Date } {
  const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  const dow = (d.getDay() + 6) % 7; // 0 = segunda
  const startDate = new Date(d);
  startDate.setDate(d.getDate() - dow);
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + 6);
  return { start: toYmd(startDate), end: toYmd(endDate), startDate, endDate };
}

export function toYmd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export type VolumeLevel = 0 | 1 | 2 | 3 | 4;
/** 0 → nada, 1–5 → baixo, 6–9 → moderado, 10–19 → alvo, 20+ → excesso */
export function volumeLevel(sets: number): VolumeLevel {
  if (sets <= 0) return 0;
  if (sets <= 5) return 1;
  if (sets <= 9) return 2;
  if (sets <= 19) return 3;
  return 4;
}

export const LEVEL_LABEL: Record<VolumeLevel, string> = {
  0: "0",
  1: "1–5",
  2: "6–9",
  3: "10–19",
  4: "20+",
};

/** Formata séries (inteiras ou fracionadas: 7,5). */
export function fmtSets(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ",");
}

export type Secondary = { group: Exclude<MuscleGroup, "other">; factor: number };

export type GroupInfo = {
  group: MuscleGroup;
  secondaries: Secondary[];
};

/** Normaliza a lista de auxiliares vinda do banco (jsonb), com fallback para as colunas antigas. */
export function parseSecondaries(
  raw: unknown,
  legacyGroup?: string | null,
  legacyFactor?: number | null,
): Secondary[] {
  const out: Secondary[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const g = asSecondaryGroup((item as { group?: string }).group);
      const f = Number((item as { factor?: unknown }).factor);
      if (g && Number.isFinite(f) && f > 0 && !out.some((s) => s.group === g)) out.push({ group: g, factor: f });
    }
  }
  if (out.length === 0) {
    const g = asSecondaryGroup(legacyGroup);
    const f = Number(legacyFactor ?? 0);
    if (g && f > 0) out.push({ group: g, factor: f });
  }
  return out;
}

export function computeWeeklyVolume(
  exercises: { id: string; name: string }[],
  validSets: { exercise_id: string }[],
  infoByName: Map<string, GroupInfo>,
): { totals: Record<MuscleGroup, number>; unclassified: { name: string; sets: number }[] } {
  const totals = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;
  const exGroup = new Map<string, { name: string } & GroupInfo>();
  for (const ex of exercises) {
    const info = infoByName.get(ex.name.toLowerCase()) ?? { group: "other" as MuscleGroup, secondaries: [] };
    exGroup.set(ex.id, { name: ex.name, ...info });
  }
  const unc = new Map<string, number>();
  for (const s of validSets) {
    const info = exGroup.get(s.exercise_id);
    if (!info) continue;
    totals[info.group] += 1;
    for (const sec of info.secondaries) {
      if (sec.group !== info.group && sec.factor > 0) totals[sec.group] += sec.factor;
    }
    if (info.group === "other") unc.set(info.name, (unc.get(info.name) ?? 0) + 1);
  }
  for (const g of MUSCLE_GROUPS) totals[g] = Math.round(totals[g] * 100) / 100;
  return {
    totals,
    unclassified: [...unc.entries()].map(([name, sets]) => ({ name, sets })).sort((a, b) => b.sets - a.sets),
  };
}
