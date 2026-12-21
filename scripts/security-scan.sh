#!/bin/bash
# security-scan.sh
# Performs a local security audit
echo "[$(date)] Initiating System Security Scan..."

echo "--- LISTENING PORTS ---"
ss -lntu | grep 'LISTEN'

echo "--- WORLD WRITABLE FILES IN /app ---"
find . -maxdepth 2 -type f -perm -o+w

echo "--- SUDO CAPACITY CHECK ---"
sudo -n true 2>/dev/null && echo "WARNING: Script running with passwordless sudo" || echo "INFO: Standard permissions detected."

echo "Scan complete. Review output for anomalies."
