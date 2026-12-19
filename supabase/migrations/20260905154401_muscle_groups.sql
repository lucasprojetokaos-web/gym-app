-- Consolidação das migrations de 2026-09-02, 09-04, 09-05 e drizzle/0000 (estado final das funções)
ALTER TABLE public.exercise_names ADD COLUMN IF NOT EXISTS muscle_group text NOT NULL DEFAULT 'other';
ALTER TABLE public.exercise_names
  ADD COLUMN IF NOT EXISTS secondary_group text,
  ADD COLUMN IF NOT EXISTS secondary_factor numeric NOT NULL DEFAULT 0.5;
ALTER TABLE public.exercise_names ADD COLUMN IF NOT EXISTS secondaries jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.suggest_muscle_group(_name text)
 RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public'
AS $function$
DECLARE n text := lower(coalesce(_name, ''));
BEGIN
  IF n ~ '(adutor|adutora|adução|aducao|adductor)' THEN RETURN 'adductors'; END IF;
  IF n ~ '(panturrilha|gemeo|gêmeo|calf|soleo|sóleo)' THEN RETURN 'calves'; END IF;
  IF n ~ '(stiff|flexora|posterior de coxa|romeno|rdl|good morning|leg curl|nordic)' THEN RETURN 'hamstrings'; END IF;
  IF n ~ '(gluteo|glúteo|hip thrust|elevacao pelvica|elevação pélvica|coice|abdu)' THEN RETURN 'glutes'; END IF;
  IF n ~ '(agacham|squat|leg press|extensora|hack|afundo|passada|bulgaro|búlgaro|sissy|quadriceps|quadríceps)' THEN RETURN 'quads'; END IF;
  IF n ~ '(abdom|abdômen|prancha|crunch|abs|infra|supra|oblíquo|obliquo)' THEN RETURN 'abs'; END IF;
  IF n ~ '(antebraco|antebraço|punho|wrist|farmer)' THEN RETURN 'forearms'; END IF;
  IF n ~ '(triceps|tríceps|frances|francês|testa|corda|mergulho|paralela|pushdown|skull)' THEN RETURN 'triceps'; END IF;
  IF n ~ '(rosca|biceps|bíceps|curl|scott|martelo)' THEN RETURN 'biceps'; END IF;
  IF n ~ '(encolhimento|trapezio|trapézio|shrug|remada alta)' THEN RETURN 'traps'; END IF;
  IF n ~ '(lombar|hiperextens|extensores|eretor|levantamento terra|^terra| terra)' THEN RETURN 'lower_back'; END IF;
  IF n ~ '(crucifixo inverso|crucifixo invertido|face pull|posterior de ombro|deltoide posterior|deltóide posterior|voador inverso|reverse fly|peck deck inverso)' THEN RETURN 'rear_delts'; END IF;
  IF n ~ '(elevacao lateral|elevação lateral|lateral raise)' THEN RETURN 'side_delts'; END IF;
  IF n ~ '(desenvolvimento|elevacao frontal|elevação frontal|ombro|shoulder|arnold|militar|overhead)' THEN RETURN 'front_delts'; END IF;
  IF n ~ '(remada|puxada|barra fixa|pull|row|pulldown|costas|serrote|dorsal|pullover)' THEN RETURN 'lats'; END IF;
  IF n ~ '(supino|crucifixo|peito|chest|fly|crossover|cross over|flexao|flexão|peck|pec deck|push up)' THEN RETURN 'chest'; END IF;
  RETURN 'other';
END;
$function$;

CREATE OR REPLACE FUNCTION public.suggest_secondary_group(_name text)
 RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public'
AS $function$
DECLARE n text := lower(coalesce(_name, ''));
BEGIN
  IF n ~ '(remada|puxada|barra fixa|pulldown|serrote|chin)' THEN RETURN 'biceps'; END IF;
  IF n ~ '(supino|flexao|flexão|push up|desenvolvimento|militar|overhead|arnold|mergulho|paralela)' THEN RETURN 'triceps'; END IF;
  IF n ~ '(agacham|squat|leg press|hack|afundo|passada|bulgaro|búlgaro)' THEN RETURN 'glutes'; END IF;
  IF n ~ '(stiff|romeno|rdl|levantamento terra|terra|hip thrust|elevacao pelvica|elevação pélvica)' THEN RETURN 'hamstrings'; END IF;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.register_exercise_name()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE sec text;
BEGIN
  sec := public.suggest_secondary_group(NEW.name);
  INSERT INTO public.exercise_names (user_id, name, muscle_group, secondary_group, secondary_factor, secondaries)
  VALUES (NEW.user_id, NEW.name, public.suggest_muscle_group(NEW.name), sec, 0.5,
    CASE WHEN sec IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object('group', sec, 'factor', 0.5)) END)
  ON CONFLICT (user_id, name) DO NOTHING;
  RETURN NEW;
END;
$$;
