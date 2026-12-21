#!/bin/bash
# db-vacuum.sh
# Periodic optimization for the app's internal database (if using SQLite)
DB_PATH="./data/system.db"
echo "[$(date)] Running SQLite Vacuum on $DB_PATH..."
if [ -f "$DB_PATH" ]; then
  sqlite3 "$DB_PATH" "VACUUM;"
  echo "Database defragmentation complete."
else
  echo "No database file found at $DB_PATH. Skipping."
fi
