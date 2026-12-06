export type RosterStudent = { name: string; section: string };

export const MAX_ROSTER_FILE_SIZE = 512 * 1024;

export function parseCanvasRoster(content: string): RosterStudent[] {
  if (content.length > MAX_ROSTER_FILE_SIZE)
    throw Error("Choose a CSV smaller than 512 KB");

  const rows: string[][] = [];
  const fields = /(?:^|,|\r\n|\n|\r)(?:"((?:[^"]|"")*)"|([^",\r\n]*))/gy;
  const csv = content.replace(/^\uFEFF/, "");
  let row: string[] = [];
  let end = 0;
  while (end < csv.length) {
    const match = fields.exec(csv);
    if (!match || match[0].length === 0)
      throw Error("Choose a well-formed Canvas Course Roster CSV");
    if (/^[\r\n]/.test(match[0])) {
      rows.push(row);
      row = [];
    }
    row.push((match[1]?.replaceAll('""', '"') ?? match[2]).trim());
    end = fields.lastIndex;
  }
  rows.push(row);

  const headers = rows
    .shift()!
    .map((field) => field.toLowerCase().replace(/\s+/g, "_"));
  const nameColumn = headers.findIndex((header) =>
    ["student_name", "name", "student"].includes(header),
  );
  const idColumn = headers.indexOf("canvas_user_id");
  const sectionColumn = headers.findIndex((header) =>
    ["sections", "section"].includes(header),
  );
  if (nameColumn < 0 || idColumn < 0)
    throw Error("Choose a Canvas Course Roster CSV from People → Groups");

  const students = new Map<string, { name: string; sections: Set<string> }>();
  for (const row of rows) {
    if (!row.some(Boolean)) continue;
    const name = row[nameColumn];
    const id = row[idColumn];
    const section = row[sectionColumn] || "";
    if (!name || !id || name.length > 200 || section.length > 300)
      throw Error(
        "Enter valid student names, Canvas IDs, and sections in the CSV",
      );
    const student = students.get(id) ?? { name, sections: new Set<string>() };
    if (section) student.sections.add(section);
    students.set(id, student);
  }
  if (!students.size || students.size > 1000)
    throw Error("Choose a Canvas roster with 1 to 1,000 students");
  return Array.from(students.values(), ({ name, sections }) => ({
    name,
    section: Array.from(sections).join(", ").slice(0, 300),
  }));
}
