/**
 * Demo data: `npm run db:seed` (refuses to touch a non-empty DB)
 * or `npm run db:seed -- --reset` (deletes all tasks first).
 * The same data is behind the "Load demo data" button in the UI.
 */
import { createDb } from "./connection";
import { countTasks, insertDemoTasks } from "./demo-data";

function main() {
  const reset = process.argv.includes("--reset");
  const db = createDb();

  const existing = countTasks(db);
  if (existing > 0 && !reset) {
    console.error(`Database already has ${existing} tasks. Use "npm run db:seed -- --reset" to replace them.`);
    process.exit(1);
  }

  console.log(`Seeded ${insertDemoTasks(db, { reset })} tasks.`);
}

main();
