import { expect, it } from "vitest";
import { blankState, person, visible } from "../src/lib/domain";
import { copyProject } from "../src/lib/professor-setup";
import { parseCanvasRoster } from "../src/lib/canvas-roster";

it("copies an owned project into a fresh workspace and denies a monitor on the same source", () => {
  const professor = person(
    "prof",
    "Professor",
    "prof@example.com",
    "instructor",
  );
  const monitor = {
    ...person("monitor", "Monitor", "monitor@example.com", "instructor"),
    monitor: true,
  };
  const source = blankState(
    {
      course: "Fall",
      project: "Build a site",
      description: "Brief",
      due: "2030-12-01",
    },
    professor,
    "ABCDEFGH",
  );
  source.users.push(monitor, person("student", "Student", "", "student"));
  source.importedRoster = [{ name: "Student", section: "Fall" }];
  source.checkpoints![0].title = "Research";
  const next = copyProject(
    source,
    professor,
    "Winter",
    "2031-03-01",
    "JKMNPQRS",
  );
  expect(next).toMatchObject({
    course: "Winter",
    project: "Build a site",
    description: "Brief",
    due: "2031-03-01",
    inviteCode: "JKMNPQRS",
    teams: [],
    tasks: [],
    entries: [],
    events: [],
  });
  expect(next.users.map((user) => user.id)).toEqual(["prof"]);
  expect(next.importedRoster).toBeUndefined();
  expect(next.checkpoints![0]).toMatchObject({ title: "Research" });
  expect(next.checkpoints![0].id).not.toBe(source.checkpoints![0].id);
  expect(next.checkpoints!.at(-1)?.due).toBe("2031-03-01");
  expect(() =>
    copyProject(source, monitor, "Winter", "2031-03-01", "JKMNPQRS"),
  ).toThrow("Instructor ownership required");
  expect(visible(source, "student").importedRoster).toBeUndefined();
  expect(visible(source, "monitor").importedRoster).toBeUndefined();
});

it("imports Canvas roster names and sections without storing IDs and grades", () => {
  expect(
    parseCanvasRoster(
      '\uFEFFstudent_name,canvas_user_id,user_id,login_id,sections,group_name,grade\r\n"Lee, Kai",42,,secret,A,,99\r\n"Lee, Kai",42,,secret,B,,99',
    ),
  ).toEqual([{ name: "Lee, Kai", section: "A, B" }]);
  expect(() =>
    parseCanvasRoster("Student,ID,Section,Grade\nKai,42,A,99"),
  ).toThrow("Canvas Course Roster CSV");
  expect(() =>
    parseCanvasRoster('student_name,canvas_user_id\n"Kai,42'),
  ).toThrow("CSV");
});
