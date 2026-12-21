#!/bin/bash
# cache-purge.sh
# Purges Linux kernel disk caches
# REQUIRES ROOT PRIVILEGES (sudo)
echo "[$(date)] Clearing PageCache, dentries, and inodes..."
sync
# This command specifically drops caches safely
# 1 = PageCache, 2 = dentries/inodes, 3 = all
if [ "$EUID" -ne 0 ]; then
  echo "ERROR: Cache purge requires root privileges (sudo)."
  exit 1
fi
echo 3 > /proc/sys/vm/drop_caches
echo "System caches purged and RAM memory released."
