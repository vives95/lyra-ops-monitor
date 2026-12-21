import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const DATA_DIR = path.join(process.cwd(), "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

const db = new Database(path.join(DATA_DIR, "system.db"));

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS scheduler (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task TEXT NOT NULL,
    schedule TEXT NOT NULL,
    status TEXT DEFAULT 'Active'
  );
  
  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    metric TEXT NOT NULL,
    threshold REAL NOT NULL,
    condition TEXT NOT NULL,
    active INTEGER DEFAULT 1
  );
`);

export default db;
