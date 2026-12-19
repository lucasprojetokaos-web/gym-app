import { MUSCLE_LABEL, volumeLevel, type MuscleGroup } from "@/lib/muscles";

type Props = {
  totals: Record<MuscleGroup, number>;
  selected: MuscleGroup | null;
  onSelect: (g: MuscleGroup | null) => void;
};

const base = { fill: "var(--color-panel-2)", stroke: "var(--color-border)", strokeWidth: 0.9 } as const;
const seam = { fill: "none", stroke: "var(--color-background)", strokeWidth: 0.8, strokeLinecap: "round" as const, pointerEvents: "none" as const };

/** Mapa anatômico: cada metade é desenhada uma vez e espelhada. */
export function BodyMap({ totals, selected, onSelect }: Props) {
  const mp = (g: MuscleGroup) => ({
    "data-group": g,
    "data-level": volumeLevel(totals[g]),
    "data-selected": selected === g,
    role: "button",
    tabIndex: 0,
    "aria-label": `${MUSCLE_LABEL[g]}: ${totals[g]} séries`,
    onClick: () => onSelect(selected === g ? null : g),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(selected === g ? null : g);
      }
    },
  });

  const Head = () => (
    <>
      <path d="M60 9Q70 9 71 21Q71 31 66 36Q63 38 60 38Q57 38 54 36Q49 31 49 21Q50 9 60 9Z" {...base} />
      <path d="M54 35L53 46H67L66 35" {...base} />
    </>
  );

  const ArmCommon = () => (
    <>
      <path d="M28 59Q23 63 24 74L29 71L32 67Q28 64 28 59Z" {...mp("side_delts")} />
      <path d="M27 99Q20 110 18 125L23 127Q29 114 34 100Q30 101 27 99Z" {...mp("forearms")} />
      <path d="M29 101Q25 111 21 126" {...seam} />
      <path d="M18 125Q15 133 16 142Q18 146 21 143L22 136L23 141L25 139L24 127Z" {...base} />
    </>
  );

  const FrontHalf = () => (
    <>
      <path d="M53 42Q47 46 40 49L52 51Z" {...mp("traps")} />
      <path d="M40 49Q31 50 28 59Q29 64 33 68L41 59L47 52Z" {...mp("front_delts")} />
      <path d="M47 52L41 59Q37 69 40 78Q49 84 59 79V54Q53 50 47 52Z" {...mp("chest")} />
      <path d="M42 76Q50 80 58 77M45 60Q52 63 58 62" {...seam} />
      <ArmCommon />
      <path d="M33 68Q27 75 27 88Q28 96 32 99L38 85Q39 75 35 69Z" {...mp("biceps")} />
      <path d="M24 74Q22 84 24 95L27 97Q26 85 29 72Z" {...mp("triceps")} />
      <path d="M40 80Q36 93 38 110Q41 122 46 131L47 86Z" {...mp("abs")} />
      <path d="M48.5 82H58.5V94H48Z" {...mp("abs")} />
      <path d="M48 96H58.5V107H48Z" {...mp("abs")} />
      <path d="M48 109H58.5V120H48.5Z" {...mp("abs")} />
      <path d="M48.5 122H58.5V137Q53 135 49.5 129Z" {...mp("abs")} />
      <path d="M41 90L46 92M40 100L46 101M40 110L46 110" {...seam} />
      <path d="M45 132Q35 150 36 180Q38 196 44 203L47 170Q46 150 47 136Z" {...mp("quads")} />
      <path d="M47 136Q44 160 46 186L51 199Q55 172 53 141Z" {...mp("quads")} />
      <path d="M53 178Q57 188 56 201L51 203L51 199Q53 190 53 178Z" {...mp("quads")} />
      <path d="M53 140L59 141V178Q56 170 53 160Z" {...mp("adductors")} />
      <path d="M44 203Q50 208 56 202L55 214H44Z" {...base} />
      <path d="M44 214Q38 232 41 252L45 262L49 216Z" {...mp("calves")} />
      <path d="M50 216Q56 236 52 258L47 262L49 216Z" {...mp("calves")} />
      <path d="M45 262L41 272H54L52 261Z" {...base} />
    </>
  );

  const BackHalf = () => (
    <>
      <path d="M60 40L53 45Q45 48 40 51L51 56L60 88Z" {...mp("traps")} />
      <path d="M40 51Q31 51 28 59Q29 64 33 68L44 60Z" {...mp("rear_delts")} />
      <ArmCommon />
      <path d="M33 68Q26 76 26 90Q28 98 32 100L38 86Q39 75 35 68Z" {...mp("triceps")} />
      <path d="M29 76Q31 86 30 94" {...seam} />
      <path d="M44 60L51 56L58 88L57 110Q50 115 44 108Q38 92 38 77Z" {...mp("lats")} />
      <path d="M42 72Q48 82 55 86M41 88Q47 96 55 99" {...seam} />
      <path d="M55 110L59 112V138L51 136Q50 124 55 110Z" {...mp("lower_back")} />
      <path d="M59 138V164Q48 168 40 160Q36 146 45 136Z" {...mp("glutes")} />
      <path d="M40 162Q35 182 40 206L47 210L50 166Q44 167 40 162Z" {...mp("hamstrings")} />
      <path d="M51 166L48 210L56 212Q59 186 58 166Z" {...mp("hamstrings")} />
      <path d="M40 206Q48 214 56 210L55 216H42Z" {...base} />
      <path d="M42 214Q34 230 40 247L47 251L50 216Z" {...mp("calves")} />
      <path d="M50 216L48 251L54 247Q59 230 55 214Z" {...mp("calves")} />
      <path d="M46 251L48 264H53L53 248Z" {...base} />
      <path d="M47 264L42 273H55L54 264Z" {...base} />
    </>
  );

  const mirror = "matrix(-1 0 0 1 120 0)";

  return (
    <div className="body-map grid grid-cols-2 gap-3" aria-label="Mapa de volume muscular">
      <svg viewBox="0 0 120 280" className="w-full h-auto" aria-label="corpo visto de frente">
        <text x="60" y="6" textAnchor="middle" className="mono" fontSize="6" fill="var(--color-muted-foreground)">FRENTE</text>
        <Head />
        <g><FrontHalf /></g>
        <g transform={mirror}><FrontHalf /></g>
        <path d="M60 54V137" {...seam} />
      </svg>
      <svg viewBox="0 0 120 280" className="w-full h-auto" aria-label="corpo visto de costas">
        <text x="60" y="6" textAnchor="middle" className="mono" fontSize="6" fill="var(--color-muted-foreground)">COSTAS</text>
        <Head />
        <g><BackHalf /></g>
        <g transform={mirror}><BackHalf /></g>
        <path d="M60 88V138M60 140V164" {...seam} />
      </svg>
    </div>
  );
}
