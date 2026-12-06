import { chromium } from "playwright";
import assert from "node:assert/strict";

const base = process.env.TEST_BASE_URL || "http://localhost:3100";
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base))
  throw Error("Local only");

const browser = await chromium.launch({ channel: "chrome" });
const professor = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
});
const errors = [];
professor.on("pageerror", (error) => errors.push(error.message));
const read = async (page) => {
  const response = await page.request.get(base + "/api/workspace");
  assert.ok(response.ok(), await response.text());
  return response.json();
};
async function signup(page, role) {
  await page.goto(base);
  await page
    .getByRole("button", { name: `${role} login`, exact: true })
    .click();
  await page.getByRole("tab", { name: "Create account", exact: true }).click();
  await page.getByLabel("Full name").fill(`${role} Setup Test`);
  await page
    .getByLabel("Email", { exact: true })
    .fill(`setup-${crypto.randomUUID()}@example.edu`);
  await page.getByLabel("Password", { exact: true }).fill("local password 123");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
}

try {
  await signup(professor, "Professor");
  await professor.getByLabel("Class name for this project").fill("Fall");
  await professor.getByLabel("Project title").fill("Build a site");
  await professor
    .getByLabel("Project instructions")
    .fill("Design a website for a campus club.");
  await professor.getByLabel("Project due date").fill("2030-12-01");
  await professor.getByLabel("Canvas roster CSV (optional)").setInputFiles({
    name: "canvas-roster.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      'student_name,canvas_user_id,sections,login_id\r\n"Lee, Kai",42,A,private-id\r\n',
    ),
  });
  await professor.getByText("Lee, Kai · A", { exact: true }).waitFor();
  if (process.env.TEST_SCREEN_DIR) {
    await professor.screenshot({
      path: process.env.TEST_SCREEN_DIR + "/setup-desktop.png",
      fullPage: true,
    });
  }
  await professor
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await professor
    .getByText("Imported Canvas roster · 1 student", { exact: true })
    .waitFor();
  const original = await read(professor);
  assert.deepEqual(original.state.importedRoster, [
    { name: "Lee, Kai", section: "A" },
  ]);
  assert.equal(original.workspaces[0].classId, original.classes[0].id);

  const student = await browser.newPage();
  await signup(student, "Student");
  await student.getByLabel("Invite code").fill(original.state.inviteCode);
  await student
    .getByRole("button", { name: "Join workspace", exact: true })
    .click();
  await student.getByRole("button", { name: "Invite", exact: true }).waitFor();
  assert.equal((await read(student)).state.importedRoster, undefined);

  await professor
    .getByRole("button", { name: "Account and workspaces" })
    .click();
  await professor
    .getByRole("menuitem", { name: "Manage classes & teams", exact: true })
    .click();
  await professor.setViewportSize({ width: 390, height: 844 });
  await professor
    .getByLabel("Project setup")
    .selectOption({ label: "Build a site · Fall" });
  await professor.getByLabel("Class for this project").selectOption("");
  await professor.getByLabel("Class name for this project").fill("Winter");
  await professor.getByLabel("Project due date").fill("2031-03-01");
  assert.ok(
    await professor.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  if (process.env.TEST_SCREEN_DIR) {
    await professor.screenshot({
      path: process.env.TEST_SCREEN_DIR + "/setup-mobile.png",
      fullPage: true,
    });
  }
  await professor
    .getByRole("button", { name: "Reuse project", exact: true })
    .click();
  await professor
    .getByRole("button", { name: "Invite", exact: true })
    .waitFor();
  const copy = await read(professor);
  assert.notEqual(copy.namespace, original.namespace);
  assert.notEqual(copy.state.inviteCode, original.state.inviteCode);
  assert.equal(copy.state.description, original.state.description);
  assert.equal(copy.state.due, "2031-03-01");
  assert.equal(copy.state.course, "Winter");
  assert.equal(copy.state.users.length, 1);
  assert.equal(copy.state.importedRoster, undefined);
  assert.equal((await read(student)).namespace, original.namespace);
  assert.deepEqual(errors, []);
  console.log(
    "PASS professor setup, Canvas CSV preview and privacy, student invite, next-quarter reuse, mobile layout",
  );
} finally {
  await browser.close();
}
