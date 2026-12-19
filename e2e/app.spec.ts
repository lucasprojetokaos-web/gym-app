import { expect, test, type Page } from "@playwright/test";

async function fresh(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "treino" })).toBeVisible();
}

async function createPlan(page: Page, name: string, exercise: string) {
  await page.goto("/#/planos");
  await page.getByLabel("nome do novo plano").fill(name);
  await page.getByRole("button", { name: "criar" }).click();
  await page.getByRole("button", { name: "exercício" }).click();
  await page.getByLabel("nome do exercício").fill(exercise);
  await page.getByRole("button", { name: `criar “${exercise}”` }).click();
  await expect(page.getByLabel("carga alvo")).toHaveCount(3);
  for (const input of await page.getByLabel("carga alvo").all()) await input.fill("60");
  await page.getByLabel("carga alvo").last().blur();
}

test("fluxo completo: plano → treino → descanso → finalizar → histórico e volume", async ({ page }) => {
  await fresh(page);
  await createPlan(page, "Peito A", "Supino reto");
  await page.getByRole("button", { name: "iniciar treino com este plano" }).click();

  await expect(page.getByRole("heading", { name: "Supino reto" })).toBeVisible();
  await expect(page.getByText("0 séries feitas")).toBeVisible();
  await expect(page.getByText("primeira vez registrado")).toBeVisible();

  // Concluir a 1ª série inicia o descanso e oferece o RIR em 1 toque.
  await page.getByRole("button", { name: "concluir série 1" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("button", { name: "2 em reserva" }).click();
  await expect(page.getByRole("button", { name: "RIR da série 1: 2" })).toBeVisible();
  await page.getByRole("button", { name: "pular" }).click();
  await expect(page.getByRole("timer")).toBeHidden();

  // Segunda série até a falha; a terceira fica sem concluir (não deve contar).
  await page.getByLabel("repetições da série 2").fill("8");
  await page.getByRole("button", { name: "concluir série 2" }).click();
  await page.getByRole("button", { name: "falha" }).click();
  await page.getByRole("button", { name: "pular" }).click();

  // Exercício livre começa com 1 série.
  await page.getByRole("button", { name: "exercício", exact: true }).click();
  await page.getByLabel("nome do exercício").fill("Rosca direta");
  await page.getByRole("button", { name: "criar “Rosca direta”" }).click();
  await expect(page.getByRole("heading", { name: "Rosca direta" })).toBeVisible();
  await page.getByLabel("carga da série 1").last().fill("12,5");
  await page.getByLabel("repetições da série 1").last().fill("10");
  await page.getByRole("button", { name: "concluir série 1" }).last().click();
  await page.getByRole("button", { name: "pular" }).click();
  await expect(page.getByText("3 séries feitas")).toBeVisible();

  await page.getByRole("button", { name: "finalizar treino" }).click();
  await expect(page.getByText("1 série(s) não concluída(s)")).toBeVisible();
  await page.getByRole("button", { name: "salvar e finalizar" }).click();
  await expect(page.getByText("treino salvo")).toBeVisible();

  await page.goto("/#/historico");
  await expect(page.getByText("3 séries", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Peito A/ }).click();
  await expect(page.getByText("60×10 @2")).toBeVisible();
  await expect(page.getByText("60×8 F")).toBeVisible();
  await expect(page.getByText("melhor 12,5×10")).toBeVisible();

  await page.goto("/#/progresso?aba=volume");
  const group = (name: string) => page.locator("button[data-level]", { hasText: name });
  await expect(group("peito")).toContainText("2");
  await expect(group("bíceps")).toContainText("1");
  await expect(group("tríceps")).toContainText("1 (0 diretas)");
  await expect(page.getByRole("button", { name: "peito: 2 séries" }).first()).toBeVisible();
});

test("próximo treino mostra anterior, sugestão de carga e recorde", async ({ page }) => {
  await fresh(page);
  const backup = {
    app: "gym-logbook",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      sessions: [{ id: "s1", date: "2026-12-01", note: "", improvement: "", templateId: "t1", createdAt: 1, startedAt: 1, endedAt: 2 }],
      exercises: [{ id: "e1", sessionId: "s1", name: "Agachamento", nameKey: "agachamento", note: "", position: 0, repMin: 6, repMax: 8, createdAt: 1 }],
      sets: [0, 1].map((i) => ({ id: `x${i}`, exerciseId: "e1", sessionId: "s1", position: i, weight: 100, reps: 8, kind: "valid", rir: 1, note: "", completedAt: 10 + i, restSeconds: 120, createdAt: 1 })),
      catalog: [{ key: "agachamento", name: "Agachamento", group: "quads", secondaries: [{ group: "glutes", factor: 0.5 }], archived: false }],
      templates: [{ id: "t1", name: "Pernas", position: 0, createdAt: 1 }],
      templateExercises: [{ id: "te1", templateId: "t1", name: "Agachamento", note: "", position: 0, repMin: 6, repMax: 8 }],
      templateSets: [0, 1].map((i) => ({ id: `ts${i}`, templateExerciseId: "te1", position: i, weight: null, reps: null, kind: "valid" })),
      pinned: [{ id: "p1", scope: "exercise", target: "agachamento", text: "usar o cinto", sourceSessionId: "s1", active: true, createdAt: 1 }],
      settings: [],
    },
  };
  await page.goto("/#/ajustes");
  await page.locator('input[type="file"]').setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByRole("button", { name: "substituir tudo" }).click();
  await expect(page.getByText(/1 treinos, 2 séries e 1 planos restaurados/)).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: /Pernas/ }).click();
  await expect(page.getByText("usar o cinto")).toBeVisible();
  await expect(page.getByText(/hoje: 102,5 kg × 6/)).toBeVisible();
  await expect(page.getByRole("button", { name: /anterior 100 quilos, 8 reps/ }).first()).toBeVisible();

  // Subir a carga gera recorde; concluir sem digitar usa a carga sugerida (a mesma do placeholder).
  await page.getByLabel("carga da série 1").fill("105");
  await page.getByLabel("repetições da série 1").fill("8");
  await page.getByRole("button", { name: "concluir série 1" }).click();
  await expect(page.getByLabel("recorde")).toBeVisible();
  await page.getByRole("button", { name: "pular" }).click();
  await page.getByRole("button", { name: "concluir série 2" }).click();
  await expect(page.getByLabel("carga da série 2")).toHaveValue("102,5");
});

test("funciona offline depois de aberto uma vez", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium");
  await fresh(page);
  await page.getByRole("button", { name: /treino livre/ }).click();
  await page.getByRole("button", { name: "exercício", exact: true }).click();
  await page.getByLabel("nome do exercício").fill("Remada");
  await page.getByRole("button", { name: "criar “Remada”" }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Remada" })).toBeVisible();
  await page.getByLabel("carga da série 1").fill("50");
  await page.getByLabel("repetições da série 1").fill("10");
  await page.getByRole("button", { name: "concluir série 1" }).click();
  await expect(page.getByText("1 séries feitas")).toBeVisible();
  await context.setOffline(false);
});

test("backup: salvar arquivo e restaurar", async ({ page }) => {
  await fresh(page);
  await page.getByRole("button", { name: /treino livre/ }).click();
  await page.getByRole("button", { name: "exercício", exact: true }).click();
  await page.getByLabel("nome do exercício").fill("Leg press");
  await page.getByRole("button", { name: "criar “Leg press”" }).click();
  await page.goto("/#/ajustes");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "salvar backup" }).click();
  const file = await (await download).path();
  await expect(page.getByText(/último backup: hoje/).first()).toBeVisible();
  await page.evaluate(() => new Promise((r) => { const req = indexedDB.deleteDatabase("gym-logbook"); req.onsuccess = req.onerror = req.onblocked = r; }));
  await page.reload();
  await page.locator('input[type="file"]').setInputFiles(file);
  await page.getByRole("button", { name: "juntar com os dados atuais" }).click();
  await expect(page.getByText(/1 treinos, 1 séries/)).toBeVisible();
});

test("treino de madrugada fica na data local", async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: "Pacific/Kiritimati" });
  const page = await context.newPage();
  await fresh(page);
  const local = await page.evaluate(() => {
    const d = new Date();
    return `${d.getDate()}`;
  });
  await page.getByRole("button", { name: /treino livre/ }).click();
  await expect(page.locator("header .label").first()).toContainText(` ${local} `);
  await context.close();
});

test("legibilidade e toque: campos ≥16px e controles da série ≥44px", async ({ page }) => {
  await fresh(page);
  await createPlan(page, "Teste", "Supino");
  await page.getByRole("button", { name: "iniciar treino com este plano" }).click();
  await expect(page.getByRole("heading", { name: "Supino" })).toBeVisible();
  const report = await page.evaluate(() => {
    const small = [...document.querySelectorAll("input, textarea, select")].filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).length;
    const rowCtrls = [...document.querySelectorAll(".set-row button, .set-row input")].filter((el) => el.getBoundingClientRect().height < 44).length;
    const tiny = [...document.querySelectorAll("main *")].filter((el) => el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 11).length;
    const overflow = document.documentElement.scrollWidth > window.innerWidth;
    return { small, rowCtrls, tiny, overflow };
  });
  expect(report).toEqual({ small: 0, rowCtrls: 0, tiny: 0, overflow: false });
});
