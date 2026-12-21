import cron from "node-cron";
// import { executeRemoteCommand } from "./sshService.js";

export function startScheduler() {
  console.log("⏰ Scheduler started.");
  
  // Every minute, check for scripts that need to run
  cron.schedule("* * * * *", () => {
    // console.log("Checking scheduled tasks...");
    // Logic to run scripts based on storage check, bandwidth etc.
  });
}
