import { describe, it, expect } from "vitest";
import { seed } from "../src/lib/seed";
import { apply, visible, attention } from "../src/lib/domain";
describe("team access and work history", () => {
  it("hides other teams from students", () => {
    expect(visible(seed(), "s1").teams.map((t) => t.id)).toEqual(["t1"]);
  });
  it("rejects another team task mutation", () => {
    expect(() =>
      apply(seed(), "s1", {
        type: "task.update",
        id: "k5",
        version: 1,
        status: "done",
      }),
    ).toThrow("Access denied");
  });
  it("rejects stale updates", () => {
    expect(() =>
      apply(seed(), "s1", {
        type: "task.update",
        id: "k1",
        version: 0,
        status: "done",
      }),
    ).toThrow("changed");
  });
  it("records actual task completion and its actor", () => {
    const s = apply(seed(), "s1", {
      type: "task.update",
      id: "k1",
      version: 1,
      status: "done",
    });
    expect(s.tasks.find((t) => t.id === "k1")?.status).toBe("done");
    expect(s.events[0].actorId).toBe("s1");
  });
  it("adopts a proposed agreement only when every member approves", () => {
    let s = apply(seed(), "s1", {
      type: "agreement.propose",
      version: 1,
      teamId: "t1",
      body: "Meet every Tuesday and record work.",
    });
    const at = s.teams[0].proposal!.at;
    for (const id of ["s2", "s3"])
      s = apply(s, id, {
        type: "agreement.vote",
        teamId: "t1",
        proposedAt: at,
        approve: true,
      });
    expect(s.teams[0].agreementVersion).toBe(1);
    s = apply(s, "s4", {
      type: "agreement.vote",
      teamId: "t1",
      proposedAt: at,
      approve: true,
    });
    expect(s.teams[0].agreementVersion).toBe(2);
    expect(s.teams[0].agreement).toBe("Meet every Tuesday and record work.");
    expect(s.teams[0].accepted).toEqual(["s1", "s2", "s3", "s4"]);
    expect(s.teams[0].proposal).toBeUndefined();
  });
  it("reports specific attention reasons", () => {
    expect(attention(seed(), "t1").some((x) => x.includes("blocked"))).toBe(
      true,
    );
  });
  it("rejects javascript evidence links", () => {
    expect(() =>
      apply(seed(), "s1", {
        type: "contribution.add",
        taskId: "k1",
        body: "Research",
        url: "javascript:alert(1)",
      }),
    ).toThrow("HTTPS");
  });
  it("prevents student team management", () => {
    expect(() =>
      apply(seed(), "s1", {
        type: "team.create",
        name: "New team",
        memberIds: ["s1"],
      }),
    ).toThrow("already on a team");
    expect(() =>
      apply(seed(), "s1", { type: "team.update", teamId: "t1", add: ["s9"] }),
    ).toThrow("Instructor");
  });
});
it("updates task details and records history", () => {
  const s = apply(seed(), "s1", {
    type: "task.update",
    id: "k1",
    version: 1,
    title: "Interview four students",
    description: "Include commuters",
    due: "2026-10-20",
  });
  expect(s.tasks.find((t) => t.id === "k1")?.title).toBe(
    "Interview four students",
  );
});
it("preserves a correction record and rejects another author", () => {
  expect(() =>
    apply(seed(), "s2", {
      type: "contribution.update",
      id: "e1",
      body: "Changed",
      version: 1,
    }),
  ).toThrow("author");
  const s = apply(seed(), "s1", {
    type: "contribution.update",
    id: "e1",
    body: "Corrected interview notes",
    version: 1,
  });
  expect(s.entries.find((e) => e.id === "e1")?.body).toBe(
    "Corrected interview notes",
  );
  expect(s.events[0].body).toContain("Completed two interviews");
});
it("retains previous agreement text, and only the leader proposes", () => {
  const old = seed();
  let s = apply(old, "s1", {
    type: "agreement.propose",
    teamId: "t1",
    body: "Updated agreement",
    version: 1,
  });
  const at = s.teams[0].proposal!.at;
  for (const id of ["s2", "s3", "s4"])
    s = apply(s, id, {
      type: "agreement.vote",
      teamId: "t1",
      proposedAt: at,
      approve: true,
    });
  expect(s.teams[0].agreementHistory?.[0].body).toBe(old.teams[0].agreement);
  expect(s.teams[0].agreementHistory?.[0].accepted).toEqual(["s2", "s3", "s4"]);
  expect(() =>
    apply(s, "s2", {
      type: "agreement.propose",
      teamId: "t1",
      body: "Mine",
      version: 2,
    }),
  ).toThrow("team leader");
  expect(() =>
    apply(s, "s1", {
      type: "agreement.propose",
      teamId: "t1",
      body: "Stale",
      version: 1,
    }),
  ).toThrow("changed");
});
it("keeps stable task history after a rename", () => {
  const s = apply(seed(), "s1", {
    type: "task.update",
    id: "k1",
    version: 1,
    title: "Renamed task",
  });
  expect(s.events[0].entityId).toBe("k1");
});
it("revokes access for inactive course members", () => {
  const s = seed();
  s.users.find((u) => u.id === "s1")!.active = false;
  expect(() => visible(s, "s1")).toThrow("Access denied");
  expect(() =>
    apply(s, "s1", {
      type: "task.update",
      id: "k1",
      version: 1,
      status: "done",
    }),
  ).toThrow("Access denied");
});
it("lets only instructors create dated project checkpoints", () => {
  expect(() =>
    apply(seed(), "s1", {
      type: "checkpoint.create",
      title: "Pilot review",
      due: "2026-10-25",
    }),
  ).toThrow("organizer");
  const s = apply(seed(), "p1", {
    type: "checkpoint.create",
    title: "Pilot review",
    due: "2026-10-25",
  });
  expect(s.checkpoints?.at(-1)?.title).toBe("Pilot review");
});

describe("assign a task to several teams", () => {
  const batch = {
    type: "task.createMany",
    title: "Review the project brief",
    due: "2030-12-01",
    checkpoint: "Discover",
    assignments: [
      { teamId: "t1", ownerId: "s1" },
      { teamId: "t2", ownerId: "s5" },
    ],
  };

  it("creates independent tasks and history visible to their teams", () => {
    const next = apply(seed(), "p1", batch);
    const tasks = next.tasks.filter((task) => task.title === batch.title);
    expect(
      tasks.map(({ teamId, ownerId, status }) => ({ teamId, ownerId, status })),
    ).toEqual(
      batch.assignments.map((assignment) => ({
        ...assignment,
        status: "todo",
      })),
    );
    expect(new Set(tasks.map((task) => task.id)).size).toBe(2);
    expect(next.events.slice(0, 2).map((event) => event.entityId)).toEqual([
      tasks[1].id,
      tasks[0].id,
    ]);
    expect(
      visible(next, "s1").tasks.some((task) => task.id === tasks[1].id),
    ).toBe(false);
    const updated = apply(next, "s1", {
      type: "task.update",
      id: tasks[0].id,
      version: 1,
      status: "done",
    });
    expect(updated.tasks.find((task) => task.id === tasks[1].id)?.status).toBe(
      "todo",
    );
  });

  it("denies students and rejects duplicate teams and cross-team owners", () => {
    const original = seed();
    expect(() => apply(original, "s1", batch)).toThrow(
      "Instructor access required",
    );
    expect(() =>
      apply(original, "p1", {
        ...batch,
        assignments: [batch.assignments[0], batch.assignments[0]],
      }),
    ).toThrow("Choose each team once");
    expect(() =>
      apply(original, "p1", {
        ...batch,
        assignments: [batch.assignments[0], { teamId: "t2", ownerId: "s1" }],
      }),
    ).toThrow("Owner must belong to this team");
    expect(original.tasks.some((task) => task.title === batch.title)).toBe(
      false,
    );
  });
});

describe("professor team moves", () => {
  const move = {
    type: "team.move",
    teamId: "t1",
    destinationId: "t2",
    userId: "s1",
  };

  it("moves a student once and keeps completed work with the original team", () => {
    const state = seed();
    const source = state.teams[0];
    source.leaderId = "s1";
    const owned = state.tasks.filter((task) => task.ownerId === "s1");
    expect(owned.length).toBeGreaterThan(0);
    owned.forEach((task) => {
      task.status = "done";
    });
    const next = apply(state, "p1", move);
    expect(next.teams[0].memberIds).not.toContain("s1");
    expect(next.teams[0].leaderId).toBe("s2");
    expect(next.teams[0].accepted).not.toContain("s1");
    expect(next.teams[1].memberIds.filter((id) => id === "s1")).toHaveLength(1);
    expect(next.teams[1].accepted).not.toContain("s1");
    expect(next.tasks).toEqual(state.tasks);
    expect(visible(next, "s1").teams.map((team) => team.id)).toEqual(["t2"]);
    expect(next.events.slice(0, 2).map(({ teamId }) => teamId)).toEqual([
      "t2",
      "t1",
    ]);
    expect(() => apply(next, "p1", move)).toThrow("not on this team");
  });

  it("requires a professor, a different team, and a handoff for open tasks", () => {
    const state = seed();
    expect(() => apply(state, "s1", move)).toThrow(
      "Instructor access required",
    );
    expect(() => apply(state, "p1", { ...move, destinationId: "t1" })).toThrow(
      "different team",
    );
    expect(() => apply(state, "p1", move)).toThrow("open tasks first");
    expect(state.teams[0].memberIds).toContain("s1");
    expect(state.teams[1].memberIds).not.toContain("s1");
  });
});

it("explains how to assign a task when no team or owner was supplied", () => {
  const task = {
    type: "task.create",
    title: "Plan the work",
    due: "2030-12-01",
  };
  expect(() => apply(seed(), "p1", task)).toThrow("Choose a team");
  expect(() => apply(seed(), "p1", { ...task, teamId: "t1" })).toThrow(
    "Choose an owner",
  );
});
