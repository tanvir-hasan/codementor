# CodeMentor Phase 1 patch — Dashboard and navigation

This patch contains two replacement files for the CodeMentor project.

## Files

- `src/app/(student)/dashboard/page.tsx`
  - Replaces hard-coded curriculum preview cards with published subjects and lessons from the existing `getCurriculum()` query.
  - Displays real lesson completion totals and per-course progress.
  - Adds a next-lesson link based on the first lesson that is not currently completed.
  - Adds a direct Practice Lab link.
  - Keeps competency status explicitly unavailable until assessment/scoring features exist.
  - Removes inaccurate "lessons coming soon" and "learning features are not available yet" copy.
- `src/components/platform-navigation.tsx`
  - Keeps Dashboard, Learn and Practice as working links.
  - Clearly marks Assessments, Competency and Analytics as planned, non-interactive items.
  - Preserves the existing active-navigation API used by the Learn and Practice layouts.

## Apply

Extract this ZIP into the CodeMentor project root and allow the two files to overwrite their existing counterparts. No database migration, environment-variable change, dependency installation, or destructive operation is included.

## Verify on Windows

From the project root, run:

```powershell
npm run lint
npm run typecheck
npm test
npm run dev
```

Then sign in and check:

1. Dashboard counts match the published lessons and your completed lessons.
2. Each course card shows its current completion count and percentage.
3. Continue learning opens the next incomplete or updated lesson.
4. View all courses opens `/learn`.
5. Open Practice Lab opens `/practice`.
6. Sidebar links work for Dashboard, Learn and Practice; the three future modules remain visibly marked Planned and cannot be mistaken for active features.

The patch was prepared from the uploaded source archive. It has not been run against the user's Windows environment, local Supabase instance, or browser. Keep the existing project backup and do not overwrite any other files.
