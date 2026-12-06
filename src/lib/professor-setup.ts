import { blankState } from "./domain";
import { today } from "./dates";
import type { State, User } from "./types";

export function copyProject(
  source: State,
  creator: User,
  course: string,
  due: string,
  inviteCode: string,
): State {
  if (
    creator.role !== "instructor" ||
    source.practice ||
    !source.users.some(
      (user) =>
        user.id === creator.id &&
        user.role === "instructor" &&
        user.owner &&
        !user.monitor &&
        user.active !== false,
    )
  )
    throw Error("Instructor ownership required to reuse this project");

  const next = blankState(
    { course, project: source.project, description: source.description, due },
    creator,
    inviteCode,
  );
  if (source.checkpoints) {
    const start = Date.parse(today() + "T12:00:00Z");
    const end = Date.parse(due + "T12:00:00Z");
    next.checkpoints = source.checkpoints.map(
      ({ title }, index, checkpoints) => ({
        id: crypto.randomUUID(),
        title,
        due:
          index === checkpoints.length - 1
            ? due
            : new Date(
                start +
                  (Math.max(0, end - start) * (index + 1)) / checkpoints.length,
              )
                .toISOString()
                .slice(0, 10),
      }),
    );
  }
  return next;
}
