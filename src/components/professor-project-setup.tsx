"use client";

import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  MAX_ROSTER_FILE_SIZE,
  parseCanvasRoster,
  type RosterStudent,
} from "@/lib/canvas-roster";
import { today } from "@/lib/dates";
import type { ClassSummary } from "./professor-workspaces";
import type { WorkspaceSummary } from "./onboarding";

export function ProfessorProjectSetup({
  projects,
  classes,
  busy,
  error,
  save,
}: {
  projects: WorkspaceSummary[];
  classes: ClassSummary[];
  busy: boolean;
  error: string;
  save: (body: unknown, open?: boolean) => Promise<boolean>;
}) {
  const [source, setSource] = useState("");
  const [classId, setClassId] = useState(
    classes.length === 1 ? classes[0].id : "",
  );
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [fileError, setFileError] = useState("");
  const [reading, setReading] = useState(false);
  const upload = useRef<HTMLInputElement>(null);

  return (
    <section className="prof-invite-panel">
      <div className="prof-panel-heading">
        <div>
          <h2>Set up a project</h2>
          <p>Start fresh or reuse a project you created for a new class.</p>
        </div>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          void save(
            {
              action: "project.setup",
              source,
              classId,
              className: fields.get("className"),
              project: fields.get("project"),
              description: fields.get("description"),
              due: fields.get("due"),
              roster,
            },
            true,
          );
        }}
      >
        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}
        <fieldset className="prof-setup-fields" disabled={busy}>
          {projects.length > 0 && (
            <label>
              Project setup
              <select
                value={source}
                onChange={(event) => setSource(event.target.value)}
              >
                <option value="">New project</option>
                <optgroup label="Reuse a project I created">
                  {projects.map((project) => (
                    <option key={project.namespace} value={project.namespace}>
                      {project.project} · {project.course}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          )}
          {source ? (
            <p className="prof-setup-help">
              The project instructions and checkpoints carry over. Checkpoint
              dates are spaced out to the new due date.
            </p>
          ) : (
            <>
              <label>
                Project title
                <input name="project" required maxLength={120} />
              </label>
              <label>
                Project instructions
                <textarea name="description" rows={3} maxLength={4000} />
              </label>
            </>
          )}
          <div className="prof-placement">
            <label>
              Class for this project
              <select
                value={classId}
                onChange={(event) => setClassId(event.target.value)}
              >
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
                <option value="">Create a new class…</option>
              </select>
            </label>
            <label>
              Project due date
              <input name="due" type="date" min={today()} required />
            </label>
          </div>
          {!classId && (
            <label>
              Class name for this project
              <input
                name="className"
                placeholder="BBUS 444 · Winter 2027"
                required
                maxLength={120}
              />
            </label>
          )}
          <label>
            Canvas roster CSV (optional)
            <input
              ref={upload}
              type="file"
              accept=".csv,text/csv"
              disabled={reading}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                setFileError("");
                setRoster([]);
                if (!file) return;
                setReading(true);
                try {
                  if (file.size > MAX_ROSTER_FILE_SIZE)
                    throw Error("Choose a CSV smaller than 512 KB");
                  setRoster(parseCanvasRoster(await file.text()));
                } catch (error) {
                  setFileError(
                    error instanceof Error
                      ? error.message
                      : "Could not read the CSV",
                  );
                } finally {
                  setReading(false);
                }
              }}
            />
          </label>
          <p className="prof-setup-help">
            In Canvas, open People → Group Set → Import → Download Course Roster
            CSV. Students join with the project’s invite link.
          </p>
          {fileError && (
            <p className="error-banner" role="alert">
              {fileError}
            </p>
          )}
          {roster.length > 0 && (
            <details open className="prof-roster-preview">
              <summary>
                Preview roster · {roster.length}{" "}
                {roster.length === 1 ? "student" : "students"}
              </summary>
              <ul aria-label="Imported student preview">
                {roster.map(({ name, section }, index) => (
                  <li key={index}>
                    {name}
                    {section ? ` · ${section}` : ""}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {(fileError || roster.length > 0) && (
            <button
              className="text-button"
              type="button"
              onClick={() => {
                if (upload.current) upload.current.value = "";
                setFileError("");
                setRoster([]);
              }}
            >
              Clear roster file
            </button>
          )}
          <div className="prof-form-footer">
            <button className="primary" disabled={reading || !!fileError}>
              {busy ? "Creating…" : source ? "Reuse project" : "Create project"}
              <ArrowRight size={15} />
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
