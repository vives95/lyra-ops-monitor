# System Maintenance Scripts Documentation

This document explains the purpose and functionality of the maintenance scripts included in the System Node Monitor.

## 1. log-rotate.sh
**Purpose:** Manages the accumulation of log files in the `./logs` directory.
**Functionality:**
- Creates the `./logs` directory if it doesn't exist.
- Identifies `.log` files older than 7 days.
- Deletes old log files to prevent storage exhaustion ("Disk Pressure").
- Records a timestamped entry of the rotation event.

## 2. cache-purge.sh
**Purpose:** Releases system memory held by the Linux kernel caches.
**Functionality:**
- Synchronizes dirty data to disk (`sync`).
- Clears **PageCache**, **dentries**, and **inodes** by writing `3` to `/proc/sys/vm/drop_caches`.
- **Note:** This requires root privileges (processed via sudo in the container). It releases inactive RAM back to the system, but does not delete any persistent data on disk.

## 3. db-vacuum.sh
**Purpose:** Optimizes the internal SQLite database (`./data/system.db`).
**Functionality:**
- Rebuilds the database file, reclaiming unused space.
- Defragments the data structure to improve query performance.
- Only executes if a database file exists.

## 4. security-scan.sh
**Purpose:** Basic audit of the system's security posture.
**Functionality:**
- **Ports Audit:** Lists all listening network ports using `ss`.
- **Permission Check:** Identifies any world-writable files in the application directory.
- **Sudo Audit:** Checks if the current user has "passwordless sudo" capabilities, which is a potential escalation path.

## 5. monitor.sh
**Purpose:** Placeholder for custom monitoring logic.
**Functionality:** Currently logs a heartbeat event. Can be extended to ping other servers or check service status.

## 6. reboot.sh & shutdown.sh
**Purpose:** Remote system power management.
**Functionality:** Sends standard ACPI signals to the host system to initiate the requested power state.

---
**Data Origins:**
The dashboard fetches real hardware telemetry using the `systeminformation` library, which interacts directly with the host's `/proc`, `/sys`, and `sysctl` subsystems.
- **CPU Load:** Derived from kernel CPU utilization stats.
- **Memory:** Active vs Total RAM from system memory descriptors.
- **Storage:** Disk usage from mounted filesystem descriptors.
- **Network:** Real-time bandwidth tracking from active network interfaces.
