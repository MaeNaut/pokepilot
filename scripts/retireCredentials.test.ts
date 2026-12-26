import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";

it("retires only the obsolete credential table, after the application upgrade", () => {
  const db = new DatabaseSync(":memory:");
  try {
    const migrations = new URL("../migrations/", import.meta.url);
    for (const file of readdirSync(migrations).filter(name => name.endsWith(".sql")).sort()) {
      db.exec(readFileSync(new URL(file, migrations), "utf8"));
    }
    db.exec(`
      INSERT INTO accounts (id, google_subject, created_at, updated_at) VALUES ('test', 'test', 0, 0);
      INSERT INTO account_sessions VALUES ('session', 'test', 1000, 0);
      INSERT INTO account_storage VALUES ('test', 'teams', '[]', 0),
        ('test', 'analysis-history', '[]', 0), ('test', 'preferences', '{}', 0);
      INSERT INTO personal_api_keys VALUES ('test', 'fixture', 'fixture', 0);
    `);
    const cleanup = readFileSync(new URL("./post-deploy/retire-credentials.sql", import.meta.url), "utf8");
    db.exec(cleanup);
    db.exec(cleanup);
    expect(db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'personal_api_keys'").get()).toBeUndefined();
    expect(db.prepare("SELECT COUNT(*) AS n FROM accounts JOIN account_sessions ON accounts.id = account_sessions.account_id JOIN account_storage ON accounts.id = account_storage.account_id").get()).toMatchObject({ n: 3 });
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    db.close();
  }
});
