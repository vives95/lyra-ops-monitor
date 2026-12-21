#!/bin/bash
# log-rotate.sh
# Standard log rotation script for this app
LOG_DIR="./logs"
mkdir -p "$LOG_DIR"
DATE=$(date +%Y-%m-%d_%H-%M-%S)

echo "[$DATE] Starting Log Rotation..."
# Find files older than 7 days and delete them
find "$LOG_DIR" -type f -name "*.log" -mtime +7 -exec rm {} \;

echo "[$DATE] Logs cleaned Successfully."
