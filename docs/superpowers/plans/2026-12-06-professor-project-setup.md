# Professor project setup

Add a setup form to the professor dashboard for new projects and owner-only reuse. Support an optional Canvas Course Roster CSV preview and a fresh student invite. Preserve the current monitoring and direct Canvas launch and sync paths.

- [x] Test project copying with a populated source and validate that a read-only monitor cannot copy it. Test quoted names, sections, duplicate Canvas IDs, unexpected headers, and fields excluded from storage.
- [x] Build fresh state from the approved project fields. Generate milestone dates evenly through the selected new due date. Persist the workspace, class placement, and invite together. Require an active instructor owner for reuse.
- [x] Add a professor form for new and reused projects, existing and new classes, and optional roster preview. Save only names and sections in an owner-only roster. Students join with the existing invite flow.
- [x] Run focused tests, then the standard unit suite, type check, lint, and browser checks if available. Verify that the source project is untouched, its invite and students stay isolated, and roster data is hidden from other roles.

A whole-course import adds format complexity and still requires a separate roster. Gradebook exports carry unnecessary grades. Use the Canvas Course Roster CSV and keep project instructions editable in the normal project flow. Reuse the account workspace model to avoid a separate template lifecycle. Save names and sections only and avoid matching imported records to accounts by name.
