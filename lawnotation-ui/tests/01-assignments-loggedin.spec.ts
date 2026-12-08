import { test, expect, type Page } from "@playwright/test";
import path from "node:path";

/**
 * These flows touch an async Nuxt app behind a dev server, so every step is
 * synchronised on real application state (a rendered row, a closed dialog, a
 * finished upload) instead of on timing. `networkidle` and waits for elements
 * that may never appear were the main source of flakiness.
 */

const T = {
  short: 15_000,
  long: 60_000,
  navigation: 60_000,
} as const;

async function ensureLoggedIn(page: Page) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  // The authenticated navigation is the only reliable signal that the
  // storageState session is still valid (otherwise we silently sit on /login).
  await expect(page.getByTestId("assigned-tasks-menu-item")).toBeVisible({
    timeout: T.long,
  });
}

/** Row of the projects table, re-resolved on every assertion. */
function projectRow(page: Page, projectName: string) {
  return page
    .getByRole("table")
    .first()
    .getByRole("row")
    .filter({ hasText: projectName })
    .first();
}

function projectCheckbox(page: Page, projectName: string) {
  return projectRow(page, projectName).getByRole("checkbox");
}

async function openProjects(page: Page) {
  await page.getByTestId("projects-link").click();
  await expect(page).toHaveURL(/\/projects\/?(?:[?#].*)?$/);
  await expect(page.getByTestId("open-projects-modal")).toBeVisible({
    timeout: T.long,
  });
}

async function createProject(page: Page, projectName: string) {
  await page.getByTestId("open-projects-modal").click();

  const dialog = page.getByRole("dialog", { name: /Create new project/ });
  await expect(dialog).toBeVisible({ timeout: T.short });

  await page.getByTestId("project-name").fill(projectName);
  await page.getByTestId("add-project").click();

  // The dialog is only closed after project.create resolved, so this is a real
  // "creation finished" signal (the old `getByRole('alert')` wait was a no-op
  // because the toast had not been rendered yet).
  await expect(dialog).toBeHidden({ timeout: T.long });

  const row = projectRow(page, projectName);
  await expect(row).toBeVisible({ timeout: T.long });

  return row;
}

async function openProject(page: Page, projectName: string) {
  const row = projectRow(page, projectName);
  await expect(row).toBeVisible({ timeout: T.long });

  const viewProjectLink = row.getByTestId("view-project-link");
  await expect(viewProjectLink).toHaveAttribute("href", /\/projects\/\d+/);
  await viewProjectLink.click();

  await expect(page).toHaveURL(/\/projects\/\d+\/?(?:[?#].*)?$/, {
    timeout: T.navigation,
  });
  await expect(page.getByTestId("documents-tab")).toBeVisible({
    timeout: T.long,
  });
}

async function uploadDocuments(page: Page, files: string[]) {
  await page.getByTestId("documents-tab").click();
  await expect(page.getByTestId("documents-tab")).toHaveAttribute(
    "aria-selected",
    "true",
    { timeout: T.short },
  );

  await page.getByTestId("open-documents-modal").click();
  const dialog = page.getByRole("dialog", { name: /Add documents/ });
  await expect(dialog).toBeVisible({ timeout: T.short });

  const fileChooserPromise = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose files" }).click();
  await (await fileChooserPromise).setFiles(files);

  const readyLabel = `${files.length} document${files.length === 1 ? "" : "s"} ready`;
  await expect(dialog.getByText(readyLabel)).toBeVisible({ timeout: T.short });

  await dialog.getByRole("button", { name: "Upload documents" }).click();
  await expect(dialog).toBeHidden({ timeout: T.short });

  // `closeModal()` runs *before* the upload starts, so waiting for the dialog
  // to disappear does not mean the documents exist yet. The success toast is
  // emitted after every document was persisted and the table was refreshed.
  await expect(page.getByText(/\d+ document\(s\) uploaded/)).toBeVisible({
    timeout: T.long,
  });

  // Upload spinner/dimmer must be gone before we can interact again.
  await expect(page.locator(".dimmer-wrapper > .dimmer")).toHaveCount(0, {
    timeout: T.long,
  });

  // And the documents table must actually contain the uploaded rows. This is
  // what makes the "Labelset" tab (and therefore task creation) available.
  for (const file of files) {
    await expect(
      page.getByRole("row").filter({ hasText: path.basename(file) }).first(),
    ).toBeVisible({ timeout: T.long });
  }
}

function taskRow(page: Page, taskName: string) {
  return page
    .getByTestId("tasks-table")
    .getByRole("row")
    .filter({ hasText: taskName })
    .first();
}

async function createTask(page: Page, taskName: string) {
  await page.getByTestId("tasks-tab").click();
  await expect(page.getByTestId("tasks-tab")).toHaveAttribute(
    "aria-selected",
    "true",
    { timeout: T.short },
  );

  await page.getByTestId("open-tasks-modal").click();
  const dialog = page.getByRole("dialog", { name: /Create task/ });
  await expect(dialog).toBeVisible({ timeout: T.short });

  await expect(page.getByTestId("task-name")).toBeVisible({ timeout: T.short });
  await page.getByTestId("task-name").fill(taskName);
  await page.getByTestId("task-description").fill("Test discription");

  // The Labelset tab is disabled while the documents table has no rows.
  await page.getByTestId("select-labelset").click();
  await page.getByText("Seeded labelset").click();
  await page.getByRole("button", { name: /^span$/i }).click();
  await page.getByRole("button", { name: "Word" }).click();

  await page.getByTestId("create-tasks").click();
  await expect(dialog).toBeHidden({ timeout: T.long });

  const row = taskRow(page, taskName);
  await expect(row).toBeVisible({ timeout: T.long });

  const viewTaskLink = row.getByTestId("view-task-link");
  await expect(viewTaskLink).toHaveAttribute(
    "href",
    /\/projects\/\d+\/tasks\/\d+/,
  );
  await viewTaskLink.click();

  await expect(page).toHaveURL(
    /\/projects\/\d+\/tasks\/\d+\/?(?:[?#].*)?$/,
    { timeout: T.navigation },
  );
  await expect(page.getByTestId("create-assignments")).toBeVisible({
    timeout: T.long,
  });
}

/**
 * Adds `email` as an annotator next to the editor and creates the assignments.
 * Returns once the assignUserToTask call has completed successfully.
 */
async function assignTask(page: Page, email: string) {
  await expect(page.getByText("Add myself")).toBeVisible({ timeout: T.long });

  // Fill the email BEFORE clicking "Add myself": the panel is replaced by the
  // assignments tree as soon as assignments exist.
  const inputEmail = page.getByTestId("annotator-emails");
  await expect(inputEmail).toBeVisible({ timeout: T.short });
  await inputEmail.fill(email);
  await inputEmail.press("Enter");

  // The AutoComplete turns the typed address into a token; if that did not
  // happen the task would silently only be assigned to the editor.
  await expect(page.getByText(email, { exact: true }).first()).toBeVisible({
    timeout: T.short,
  });
  await expect(page.getByText(/Emails added:\s*1/)).toBeVisible({
    timeout: T.short,
  });

  await page.getByText("Add myself").click();
  await expect(page.getByText(/Emails added:\s*2/)).toBeVisible({
    timeout: T.short,
  });

  // Register the listener before the click that triggers the request.
  const assignUserResponse = page.waitForResponse(
    (response) =>
      response.url().includes("assignment.assignUserToTask") &&
      response.request().method() !== "OPTIONS",
  );

  await page.getByTestId("create-assignments").click();
  expect((await assignUserResponse).status()).toBe(200);
}

async function expectAssignedTask(page: Page, taskName: string) {
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("assigned-tasks-menu-item")).toBeVisible({
    timeout: T.long,
  });

  await page.getByTestId("assigned-tasks-menu-item").click();
  const row = page.getByRole("row").filter({ hasText: taskName }).first();
  await expect(row).toBeVisible({ timeout: T.long });
  return row;
}

async function expectAssignedTaskRemoved(page: Page, taskName: string) {
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("assigned-tasks-menu-item")).toBeVisible({
    timeout: T.long,
  });

  await page.getByTestId("assigned-tasks-menu-item").click();
  await expect(page.getByRole("row").filter({ hasText: taskName })).toHaveCount(
    0,
    { timeout: T.long },
  );
}

async function deleteProject(page: Page, projectName: string) {
  await openProjects(page);

  const checkbox = projectCheckbox(page, projectName);
  await expect(checkbox).toBeVisible({ timeout: T.long });
  await checkbox.check();

  const removeSelected = page.getByTestId("remove-selected-rows");
  await expect(removeSelected).toBeVisible({ timeout: T.short });
  await expect(removeSelected).toContainText(/\(1\)/);
  await removeSelected.click();

  const confirmDelete = page.getByRole("button", { name: "Yes, delete" });
  await expect(confirmDelete).toBeVisible({ timeout: T.short });
  await confirmDelete.click();

  // Wait for the table to be refreshed rather than for the (transient) toast.
  await expect(projectRow(page, projectName)).toHaveCount(0, {
    timeout: T.long,
  });
}

test("Editor creates project, task, uploads document and assigns task", async ({
  browser,
}) => {
  test.setTimeout(240000);

  const annotatorContext = await browser.newContext({
    storageState: "playwright/.auth/annotator.json",
  });
  const annotatorPage = await annotatorContext.newPage();
  await ensureLoggedIn(annotatorPage);

  const editorContext = await browser.newContext({
    storageState: "playwright/.auth/editor.json",
  });
  const editorPage = await editorContext.newPage();
  await ensureLoggedIn(editorPage);

  await openProjects(editorPage);

  const projectName = `Test project2-${Date.now()}`;
  await createProject(editorPage, projectName);
  await openProject(editorPage, projectName);

  await uploadDocuments(editorPage, [
    path.join(__dirname, "input", "lorem-ipsum.txt"),
  ]);

  const taskName = `Test task-${Date.now()}`;
  await createTask(editorPage, taskName);
  await assignTask(editorPage, "annotator@example.com");

  await expectAssignedTask(annotatorPage, taskName);

  await deleteProject(editorPage, projectName);
  await expectAssignedTaskRemoved(annotatorPage, taskName);
});

test("Editor creates project, task, uploads documents , assigns task and deletes one document. Annotator should still be able to annotate all remaining assignments.", async ({
  browser,
}) => {
  test.setTimeout(340000);

  const annotatorContext = await browser.newContext({
    storageState: "playwright/.auth/annotator.json",
  });
  const annotatorPage = await annotatorContext.newPage();
  await ensureLoggedIn(annotatorPage);

  const editorContext = await browser.newContext({
    storageState: "playwright/.auth/editor.json",
  });
  const editorPage = await editorContext.newPage();
  await ensureLoggedIn(editorPage);

  await openProjects(editorPage);

  const projectName = `Test project2-${Date.now()}`;
  await createProject(editorPage, projectName);
  await openProject(editorPage, projectName);

  const uploadedFiles = [
    "lorem-ipsum.txt",
    "casablanca.txt",
    "the-godfather.txt",
    "the-wizard-of-oz.txt",
  ].map((file) => path.join(__dirname, "input", file));

  await uploadDocuments(editorPage, uploadedFiles);

  // Editor deletes one document
  const uploadedDocumentRow = editorPage
    .getByRole("row")
    .filter({ hasText: "lorem-ipsum.txt" })
    .first();
  await expect(uploadedDocumentRow).toBeVisible({ timeout: T.long });

  const documentCheckbox = uploadedDocumentRow
    .locator('input[data-test="checkbox"]')
    .first();
  await expect(documentCheckbox).toBeVisible({ timeout: T.long });
  await documentCheckbox.check();

  const removeRow = editorPage.getByRole("button", {
    name: /Delete selected row \(1\)/,
  });
  await expect(removeRow).toBeVisible({ timeout: T.short });
  await removeRow.click();

  const confirmDelete = editorPage.getByRole("button", { name: "Yes, delete" });
  await expect(confirmDelete).toBeVisible({ timeout: T.short });
  await confirmDelete.click();
  await expect(uploadedDocumentRow).toHaveCount(0, { timeout: T.long });

  const taskName = `Test task-${Date.now()}`;
  await createTask(editorPage, taskName);
  await assignTask(editorPage, "annotator@example.com");

  // Annotator verifies the assignment and annotates the text.
  const assignedTaskRow = await expectAssignedTask(annotatorPage, taskName);
  await assignedTaskRow.getByTestId("view-task-link").click();
  await expect(annotatorPage).toHaveURL(/\/tasks\/\d+\/?(?:[?#].*)?$/, {
    timeout: T.navigation,
  });

  await annotatorPage
    .getByTestId("annotate-next-assignment-button")
    .waitFor({ state: "visible", timeout: T.short });
  await annotatorPage.getByTestId("annotate-next-assignment-button").click();

  const annotateSentence = annotatorPage
    .locator(".lak-annotator .document__text")
    .first();
  await expect(annotateSentence).toBeVisible({ timeout: T.long });

  const box = await annotateSentence.boundingBox();
  expect(box).not.toBeNull();

  await annotateSentence.click({ position: { x: 0, y: 0 } });
  await annotatorPage.mouse.down();
  await annotatorPage.mouse.move(box!.x + box!.width, box!.y + 5, {
    steps: 10,
  });
  await annotatorPage.mouse.up();

  await deleteProject(editorPage, projectName);
});
