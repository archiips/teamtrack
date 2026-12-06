import { randomInt, randomUUID } from "node:crypto";
import { accountById, accountTables, accountWorkspaceAccess } from "./accounts";
import { blankState, isGroup, person } from "./domain";
import { className, classTables } from "./classes";
import { copyProject } from "./professor-setup";
import type { RosterStudent } from "./canvas-roster";
import { practiceState } from "./practice";
import type { State } from "./types";

// No 0/O or 1/I, so a code read aloud or copied by hand still works.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () =>
  Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(
    "",
  );
/** "abcd-2345 " → "ABCD2345". */
export const normalizeCode = (code: string) =>
  code.toUpperCase().replace(/[^A-Z0-9]/g, "");

export type WorkspaceSummary = {
  namespace: string;
  course: string;
  project: string;
  role: "instructor" | "student";
  practice?: boolean;
  monitor?: boolean;
  owner?: boolean;
};

export async function listWorkspaces(
  userId: string,
): Promise<WorkspaceSummary[]> {
  const db = await accountTables();
  const rows = await db`
    SELECT m.namespace, s.data->>'course' AS course, s.data->>'project' AS project,
      (s.data->>'practice') = 'true' AS practice,
      (SELECT u FROM jsonb_array_elements(s.data->'users') u WHERE u->>'id' = m.user_id) AS me
    FROM teamtrack_member m JOIN teamtrack_state s ON s.id = m.namespace
    WHERE m.user_id = ${userId} ORDER BY m.joined_at`;
  return rows
    .filter((r) => r.me && r.me.active !== false)
    .map((r) => ({
      namespace: r.namespace,
      course: r.course,
      project: r.project,
      role: r.me.role === "instructor" ? "instructor" : "student",
      practice: !!r.practice,
      monitor: !!r.me.monitor,
      owner: !!r.me.owner,
    }));
}

export async function isMember(userId: string, namespace: string) {
  return accountWorkspaceAccess(userId, namespace);
}

/** Sets up a workspace with its creator as instructor or as the first student. */
export async function createWorkspace(
  userId: string,
  body: Record<string, unknown>,
  setup?: {
    classId: string;
    newClassName: unknown;
    source: string;
    roster?: RosterStudent[];
  },
) {
  const me = await accountById(userId);
  if (!me) throw Error("Please sign in");
  const role = body.role === "instructor" ? "instructor" : "student";
  if (setup && role !== "instructor") throw Error("Instructor access required");
  const db = setup ? await classTables() : await accountTables();
  const newClassName =
    setup && !setup.classId ? className(setup.newClassName) : null;
  const classId = setup ? setup.classId || "c_" + randomUUID() : "";
  const namespace = "w_" + randomUUID().replaceAll("-", "").slice(0, 16);
  for (let attempt = 0; ; attempt++) {
    const code = newCode();
    const creator = person(me.id, me.name, me.email, role);
    try {
      await db.begin(async (tx) => {
        let course = String(body.course ?? "");
        if (newClassName) {
          await tx`INSERT INTO teamtrack_class VALUES(${classId},${me.id},${newClassName})`;
          course = newClassName;
        } else if (classId) {
          const [target] =
            await tx`SELECT name FROM teamtrack_class WHERE id=${classId} AND owner_id=${me.id}`;
          if (!target) throw Error("Class access denied");
          course = target.name;
        }
        const due = String(body.due ?? "");
        let state: State;
        if (setup?.source) {
          const [source] = await tx`
            SELECT s.data FROM teamtrack_member m
            JOIN teamtrack_state s ON s.id=m.namespace
            WHERE m.user_id=${me.id} AND m.namespace=${setup.source}`;
          if (!source)
            throw Error("Instructor ownership required to reuse this project");
          state = copyProject(source.data as State, creator, course, due, code);
        } else {
          state = blankState(
            {
              course,
              project: String(body.project ?? ""),
              description: String(body.description ?? ""),
              due,
              team: String(body.team ?? ""),
            },
            creator,
            code,
          );
        }
        if (setup?.roster?.length) state.importedRoster = setup.roster;
        await tx`INSERT INTO teamtrack_invite (code,namespace) VALUES (${code},${namespace})`;
        await tx`INSERT INTO teamtrack_state (id,data) VALUES (${namespace},${tx.json(state)})`;
        await tx`INSERT INTO teamtrack_member (user_id,namespace) VALUES (${me.id},${namespace})`;
        if (classId)
          await tx`INSERT INTO teamtrack_class_workspace VALUES(${classId},${namespace})`;
      });
      return namespace;
    } catch (e) {
      // A code collision is the only expected failure; anything else is real.
      if (attempt < 3 && String(e).includes("teamtrack_invite_pkey")) continue;
      throw e;
    }
  }
}

/** Adds the person to the workspace behind this code as a student. */
export async function joinWorkspace(userId: string, rawCode: string) {
  const me = await accountById(userId);
  if (!me) throw Error("Please sign in");
  const code = normalizeCode(rawCode);
  if (code.length !== 8) throw Error("Invite codes have 8 letters and numbers");
  const db = await accountTables();
  const found =
    await db`SELECT namespace FROM teamtrack_invite WHERE code=${code}`;
  if (!found[0])
    throw Error("No workspace uses that code. Check it and retry.");
  const namespace = found[0].namespace as string;
  await db.begin(async (tx) => {
    const rows =
      await tx`SELECT data FROM teamtrack_state WHERE id=${namespace} FOR UPDATE`;
    const s = rows[0].data as State;
    const existing = s.users.find((u) => u.id === me.id);
    if (existing?.active === false)
      throw Error("You were removed from this workspace. Ask the organizer.");
    if (!existing) {
      s.users.push(person(me.id, me.name, me.email, "student"));
      // A student's group workspace has one team: joining the workspace joins it.
      if (isGroup(s) && s.teams.length === 1) {
        s.teams[0].memberIds.push(me.id);
        s.events.unshift({
          id: randomUUID(),
          teamId: s.teams[0].id,
          actorId: me.id,
          body: "Joined the team",
          at: new Date().toISOString(),
        });
      }
      s.version++;
      await tx`UPDATE teamtrack_state SET data=${tx.json(s)} WHERE id=${namespace}`;
    }
    await tx`INSERT INTO teamtrack_member (user_id,namespace) VALUES (${me.id},${namespace}) ON CONFLICT DO NOTHING`;
  });
  return namespace;
}

/** A fresh code for the workspace; the old one stops working. */
export async function rotateInvite(namespace: string) {
  const db = await accountTables();
  const code = newCode();
  await db.begin(async (tx) => {
    const rows =
      await tx`SELECT data FROM teamtrack_state WHERE id=${namespace} FOR UPDATE`;
    const s = rows[0].data as State;
    await tx`UPDATE teamtrack_invite SET code=${code} WHERE namespace=${namespace}`;
    s.inviteCode = code;
    s.version++;
    await tx`UPDATE teamtrack_state SET data=${tx.json(s)} WHERE id=${namespace}`;
  });
}

/**
 * The person's practice workspace, created fresh for the chosen role. One per person:
 * starting again (or switching role) replaces the old one.
 */
export async function practiceWorkspace(userId: string, role: unknown) {
  const me = await accountById(userId);
  if (!me) throw Error("Please sign in");
  const r = role === "instructor" ? "instructor" : "student";
  const db = await accountTables();
  const namespace = "w_" + randomUUID().replaceAll("-", "").slice(0, 16);
  await db.begin(async (tx) => {
    const old = await tx`
      SELECT m.namespace FROM teamtrack_member m JOIN teamtrack_state s ON s.id = m.namespace
      WHERE m.user_id = ${me.id} AND (s.data->>'practice') = 'true'
      AND EXISTS (SELECT 1 FROM jsonb_array_elements(s.data->'users') u WHERE u->>'id'=${me.id} AND u->>'role'=${r})`;
    const ids = old.map((o) => o.namespace as string);
    if (ids.length) {
      await tx`DELETE FROM teamtrack_member WHERE namespace = ANY(${ids})`;
      await tx`DELETE FROM teamtrack_state WHERE id = ANY(${ids})`;
    }
    const state = practiceState(person(me.id, me.name, me.email, r), r);
    await tx`INSERT INTO teamtrack_state (id,data) VALUES (${namespace},${tx.json(state)})`;
    await tx`INSERT INTO teamtrack_member (user_id,namespace) VALUES (${me.id},${namespace})`;
  });
  return namespace;
}
