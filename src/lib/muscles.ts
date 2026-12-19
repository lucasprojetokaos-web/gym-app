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

/** Sugere o grupo principal pelo nome do exercício (português ou inglês). */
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

/** Sugere um auxiliar típico pelo nome (entra com fator 0,5). */
export function suggestSecondaryGroup(name: string): Exclude<MuscleGroup, "other"> | null {
  const n = name.toLowerCase();
  const t = (re: RegExp) => re.test(n);
  if (t(/remada|puxada|barra fixa|pulldown|serrote|chin/)) return "biceps";
  if (t(/supino|flexao|flexão|push up|desenvolvimento|militar|overhead|arnold|mergulho|paralela/)) return "triceps";
  if (t(/agacham|squat|leg press|hack|afundo|passada|bulgaro|búlgaro/)) return "glutes";
  if (t(/stiff|romeno|rdl|terra|hip thrust|elevacao pelvica|elevação pélvica/)) return "hamstrings";
  return null;
}

export type VolumeLevel = 0 | 1 | 2 | 3 | 4 | 5;
/**
 * Faixas de séries válidas por semana. 10–19 é o alvo usual; 20–30 ainda rende ganhos
 * (retorno decrescente, Pelland et al. 2026) e só acima de ~30 vira alerta.
 */
export function volumeLevel(sets: number): VolumeLevel {
  if (sets <= 0) return 0;
  if (sets < 6) return 1;
  if (sets < 10) return 2;
  if (sets < 20) return 3;
  if (sets <= 30) return 4;
  return 5;
}

export const LEVEL_LABEL: Record<VolumeLevel, string> = {
  0: "0",
  1: "1–5",
  2: "6–9",
  3: "10–19 alvo",
  4: "20–30 alto",
  5: "30+ muito alto",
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

/** Normaliza a lista de auxiliares (formato atual ou do banco antigo, com fallback para as colunas legadas). */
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

/** Soma séries por grupo: 1 para o grupo principal, a fração para cada auxiliar. */
export function computeVolume(
  setNameKeys: string[],
  infoByKey: Map<string, GroupInfo & { name?: string }>,
): { totals: Record<MuscleGroup, number>; direct: Record<MuscleGroup, number>; unclassified: { name: string; sets: number }[] } {
  const zero = () => Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;
  const totals = zero();
  const direct = zero();
  const unc = new Map<string, number>();
  for (const key of setNameKeys) {
    const info = infoByKey.get(key) ?? { group: "other" as MuscleGroup, secondaries: [] };
    totals[info.group] += 1;
    direct[info.group] += 1;
    for (const sec of info.secondaries) {
      if (sec.group !== info.group && sec.factor > 0) totals[sec.group] += sec.factor;
    }
    if (info.group === "other") {
      const name = info.name ?? key;
      unc.set(name, (unc.get(name) ?? 0) + 1);
    }
  }
  for (const g of MUSCLE_GROUPS) totals[g] = Math.round(totals[g] * 100) / 100;
  return {
    totals,
    direct,
    unclassified: [...unc.entries()].map(([name, sets]) => ({ name, sets })).sort((a, b) => b.sets - a.sets),
  };
}

/** Grupos de exercícios isolados: progressão sugerida em passos menores. */
export const SMALL_GROUPS: MuscleGroup[] = ["biceps", "triceps", "side_delts", "rear_delts", "forearms", "calves", "abs"];
