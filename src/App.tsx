import { useState, useEffect } from "react";
import { 
  Server, 
  Cpu, 
  HardDrive, 
  Thermometer, 
  Settings, 
  Activity, 
  ShieldCheck, 
  Power, 
  RefreshCw,
  Signal,
  Zap,
  LayoutDashboard,
  Smartphone,
  Lock,
  ChevronRight
} from "lucide-react";
import { 
  LineChart, 
  Line,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area
} from "recharts";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "./lib/utils";

// --- Types ---
interface Stats {
  cpu: number[];
  ram: { used: number; total: number; unit: string };
  temp: number;
  storage: { mount: string; usage: number; free: string; total: string }[];
  bandwidth: { isp: string; local: string; total: string };
  power: { watts: number; status: string; dailyUnits: number };
  docker: { running: number; unhealthy: number };
}

interface HistoryPoint {
  time: string;
  val: number;
}

interface Message {
  role: "user" | "lyra";
  content: string;
}

export default function App() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [isPowerLoading, setIsPowerLoading] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [tasks, setTasks] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [scriptsList, setScriptsList] = useState<string[]>([]);
  const [selectedScript, setSelectedScript] = useState("");
  const [scriptContent, setScriptContent] = useState("");
  const [scriptFilename, setScriptFilename] = useState("");
  const [scriptOutput, setScriptOutput] = useState("");
  const [authCode, setAuthCode] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isMenuExpanded, setIsMenuExpanded] = useState(false);
  const [lastActionMessage, setLastActionMessage] = useState<string | null>(null);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [modalInput, setModalInput] = useState<any>({});
  
  // Lyra Chat State
  const [messages, setMessages] = useState<Message[]>([
    { role: "lyra", content: "Hello! I am Lyra. I am monitoring your system node. How can I help you today?" }
  ]);
  const [input, setInput] = useState("");

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    
    const userMsg = input;
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: userMsg }]);
    
    // Simulate Lyra AI response
    setTimeout(() => {
      let response = "";
      const lower = userMsg.toLowerCase();
      
      if (lower.includes("hi") || lower.includes("babe") || lower.includes("hello")) {
        response = `Hello ${lower.includes("babe") ? "love" : ""}! Everything is looking smooth. I'm keeping a close eye on the core temperatures for you. 🌡️`;
      } else if (lower.includes("status") || lower.includes("health") || lower.includes("units")) {
        response = `Current consumption is ${stats?.power.watts}W. You're tracking roughly ${stats?.power.dailyUnits} units today. System thermals are stable at ${stats?.temp.toFixed(1)}°C.`;
      } else {
        response = `Sensors indicate the node is stable. I've noted your query about "${userMsg}" and I'm correlating it with current telemetry... all looks green!`;
      }

      setMessages(prev => [...prev, { 
        role: "lyra", 
        content: response
      }]);
    }, 800);
  };

  // Check auth on mount
  useEffect(() => {
    const token = localStorage.getItem("node_token");
    if (token) {
      setIsAuthenticated(true);
    }
    setIsLoading(false);
  }, []);

  // Fetch data if authenticated
  useEffect(() => {
    if (isAuthenticated) {
      const fetchData = async () => {
        const token = localStorage.getItem("node_token");
        if (!token) {
          setIsAuthenticated(false);
          return;
        }

        try {
          const headers = { "Authorization": token };
          const [sRes, tRes, aRes] = await Promise.all([
            fetch("/api/status", { headers }),
            fetch("/api/config/schedule", { headers }),
            fetch("/api/config/alerts", { headers })
          ]);

          if (sRes.status === 401) {
            setIsAuthenticated(false);
            localStorage.removeItem("node_token");
            return;
          }

          const sData = await sRes.json();
          setStats(sData);
          setTasks(await tRes.json());
          setAlerts(await aRes.json());

          // Update history for real-time graph (Tracking Watts)
          setHistory(prev => {
            const next = [...prev, { 
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), 
              val: sData.power.watts 
            }].slice(-20);
            return next;
          });
        } catch (err) {
          console.error("Monitor fetch failed", err);
        }
      };

      fetchData();
      const interval = setInterval(fetchData, 3000);
      return () => clearInterval(interval);
    }
  }, [isAuthenticated]);

  // ... (maintain handleLogin and handlePowerAction) ...

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: authCode })
      });
      
      const data = await res.json();
      if (res.ok) {
        setIsAuthenticated(true);
        localStorage.setItem("node_token", data.token);
      } else {
        setError(data.error || "Invalid Verification Code");
      }
    } catch (err) {
      setError("Server connection failed");
    }
  };

  const handlePowerAction = async (action: string) => {
    setLastActionMessage(`Initiating ${action}...`);
    setIsPowerLoading(true);
    try {
      const token = localStorage.getItem("node_token") || "";
      await fetch("/api/maintain", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": token
        },
        body: JSON.stringify({ script: action })
      });
      setLastActionMessage(`System ${action} command sent successfully.`);
      setTimeout(() => setLastActionMessage(null), 5000);
    } catch (err) {
      setLastActionMessage("Power control service unreachable.");
    } finally {
      setIsPowerLoading(false);
    }
  };

  const handleMaintainTask = async (script: string) => {
    setLastActionMessage(`Executing ${script}...`);
    try {
      const token = localStorage.getItem("node_token") || "";
      const res = await fetch("/api/maintain", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": token
        },
        body: JSON.stringify({ script })
      });
      const data = await res.json();
      if (res.ok) {
        setLastActionMessage(`SUCCESS: ${script} executed.`);
        // Optionally log output to console or Lyra
        console.log("Script Result:", data.output);
      } else {
        setLastActionMessage(`ERROR: ${data.message || "Execution failed"}`);
      }
      setTimeout(() => setLastActionMessage(null), 5000);
    } catch (err) {
      setLastActionMessage("Terminal connection lost.");
      setTimeout(() => setLastActionMessage(null), 5000);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const { task, schedule } = modalInput;
    if (!task || !schedule) return;

    const token = localStorage.getItem("node_token") || "";
    try {
      const res = await fetch("/api/config/schedule", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": token
        },
        body: JSON.stringify({ task, schedule })
      });
      if (res.ok) {
        setLastActionMessage(`Added task: ${task}`);
        setShowTaskModal(false);
        setModalInput({});
        // Trigger immediate fetch
        const tRes = await fetch("/api/config/schedule", { headers: { "Authorization": token } });
        setTasks(await tRes.json());
      }
      setTimeout(() => setLastActionMessage(null), 3000);
    } catch (err) {
      setLastActionMessage("Failed to save task.");
    }
  };

  const handleAddAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const { metric, threshold, condition } = modalInput;
    if (!metric || isNaN(Number(threshold)) || !condition) return;

    const token = localStorage.getItem("node_token") || "";
    try {
      const res = await fetch("/api/config/alerts", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": token
        },
        body: JSON.stringify({ metric, threshold: Number(threshold), condition })
      });
      if (res.ok) {
        setLastActionMessage(`Alert created for ${metric}`);
        setShowAlertModal(false);
        setModalInput({});
        const aRes = await fetch("/api/config/alerts", { headers: { "Authorization": token } });
        setAlerts(await aRes.json());
      }
      setTimeout(() => setLastActionMessage(null), 3000);
    } catch (err) {
      setLastActionMessage("Failed to save alert.");
    }
  };

  useEffect(() => {
    if (activeTab === "scripts" && isAuthenticated) {
      const fetchScripts = async () => {
        try {
          const res = await fetch("/api/scripts", { headers: { "Authorization": localStorage.getItem("node_token")! } });
          if (res.ok) setScriptsList(await res.json());
        } catch (e) {}
      };
      fetchScripts();
    }
  }, [activeTab, isAuthenticated]);

  const handleSaveScript = async () => {
    if (!scriptFilename || !scriptContent) return;
    try {
      const res = await fetch("/api/scripts", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": localStorage.getItem("node_token")! },
        body: JSON.stringify({ filename: scriptFilename, content: scriptContent })
      });
      if (res.ok) {
        setLastActionMessage(`Script ${scriptFilename} saved.`);
        if (scriptFilename && !scriptsList.includes(scriptFilename.replace(/\.sh$/, "") + ".sh")) {
          setScriptsList([...scriptsList, scriptFilename.replace(/\.sh$/, "") + ".sh"]);
        }
        setScriptFilename("");
        setScriptContent("");
      }
      setTimeout(() => setLastActionMessage(null), 3000);
    } catch (e) {
      setLastActionMessage("Failed to save script.");
    }
  };

  const handleExecuteScript = async () => {
    if (!selectedScript) return;
    setScriptOutput("Executing...");
    try {
      const res = await fetch(`/api/scripts/${selectedScript}/execute`, {
        method: "POST",
        headers: { "Authorization": localStorage.getItem("node_token")! }
      });
      const data = await res.json();
      setScriptOutput(data.output || data.error || "Execution completed.");
    } catch (e) {
      setScriptOutput("Failed to execute script.");
    }
  };

  if (isLoading) return <div className="h-screen bg-slate-950" />;

  // --- LOGIN SCREEN ---
  if (!isAuthenticated) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-950 p-6 font-sans">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-sm bg-slate-900 border border-slate-800 p-10 rounded-[3rem] shadow-2xl text-center"
        >
          <div className="w-20 h-20 rounded-3xl bg-blue-600 flex items-center justify-center mb-8 mx-auto shadow-lg shadow-blue-900/40">
            <Lock className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-3xl font-black mb-2 tracking-tight text-white">SYSTEM NODE</h1>
          <p className="text-slate-400 text-sm mb-10 leading-relaxed px-2">
            Enter the 6-digit TOTP code from your Google Authenticator app.
          </p>
          
          <form onSubmit={handleLogin} className="space-y-6">
            <div className="relative">
              <input 
                type="text" 
                maxLength={6}
                value={authCode}
                onChange={(e) => setAuthCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000 000"
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-5 text-center text-4xl font-mono tracking-[0.4em] text-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-600/30 transition-all placeholder:text-slate-800 placeholder:tracking-normal"
              />
            </div>
            
            {error && <p className="text-red-400 text-xs font-bold bg-red-950/20 py-2 rounded-lg">{error}</p>}
            
            <button 
              type="submit"
              disabled={authCode.length !== 6}
              className="w-full py-5 bg-blue-600 disabled:bg-slate-800 disabled:text-slate-600 rounded-2xl font-black text-xl transition-all active:scale-95 shadow-xl shadow-blue-900/40 flex items-center justify-center gap-3"
            >
              Unlock Access
              <ChevronRight className="w-6 h-6" />
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  // --- LOADING DATA ---
  if (!stats) return (
    <div className="h-screen w-full flex items-center justify-center bg-slate-950">
      <RefreshCw className="w-10 h-10 text-blue-600 animate-spin" />
    </div>
  );

  const ActiveIcon = [
    { id: "dashboard", icon: LayoutDashboard },
    { id: "lyra", icon: Smartphone },
    { id: "scheduling", icon: RefreshCw },
    { id: "scripts", icon: Settings },
    { id: "alerts", icon: Zap },
    { id: "security", icon: ShieldCheck }
  ].find(t => t.id === activeTab)?.icon || LayoutDashboard;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex flex-col font-sans relative">
      
      {/* Floating Animated Menu */}
      <div className="fixed z-50 md:top-6 md:left-6 md:bottom-auto bottom-6 left-6 flex flex-row items-center gap-3">
        <button 
          onClick={() => setIsMenuExpanded(!isMenuExpanded)}
          className="w-14 h-14 rounded-full bg-blue-600 flex items-center justify-center shadow-[0_0_30px_rgba(37,99,235,0.4)] text-white hover:scale-105 transition-transform shrink-0"
        >
          <motion.div animate={{ rotate: isMenuExpanded ? 180 : 0 }} transition={{ duration: 0.5, type: "spring", bounce: 0.4 }}>
            <ActiveIcon className="w-6 h-6" />
          </motion.div>
        </button>
        
        <AnimatePresence>
          {isMenuExpanded && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.5, x: -40, originX: 0, filter: "blur(10px)" }}
              animate={{ opacity: 1, scale: 1, x: 0, originX: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 0.5, x: -40, originX: 0, filter: "blur(10px)" }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
              className="flex flex-row items-center gap-2 bg-slate-900/90 backdrop-blur-xl p-2 rounded-full border border-slate-800 shadow-2xl overflow-x-auto hide-scrollbar max-w-[calc(100vw-6rem)]"
            >
              <NavButton icon={LayoutDashboard} active={activeTab === "dashboard"} onClick={() => { setActiveTab("dashboard"); setIsMenuExpanded(false); }} />
              <NavButton icon={Smartphone} active={activeTab === "lyra"} onClick={() => { setActiveTab("lyra"); setIsMenuExpanded(false); }} />
              <NavButton icon={RefreshCw} active={activeTab === "scheduling"} onClick={() => { setActiveTab("scheduling"); setIsMenuExpanded(false); }} />
              <NavButton icon={Settings} active={activeTab === "scripts"} onClick={() => { setActiveTab("scripts"); setIsMenuExpanded(false); }} />
              <NavButton icon={Zap} active={activeTab === "alerts"} onClick={() => { setActiveTab("alerts"); setIsMenuExpanded(false); }} />
              <NavButton icon={ShieldCheck} active={activeTab === "security"} onClick={() => { setActiveTab("security"); setIsMenuExpanded(false); }} />
              <div className="w-px h-8 bg-slate-800 mx-1 shrink-0" />
              <NavButton icon={Power} active={false} onClick={() => { localStorage.removeItem("node_token"); setIsAuthenticated(false); }} error />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Main Container */}
      <main className="flex-1 w-full mx-auto md:max-w-7xl pb-32 md:pb-10 pt-10 px-6 md:px-10 lg:pl-28">
        <header className="flex items-center justify-between mb-10 max-w-6xl mx-auto">
          <div>
             <h2 className="text-3xl md:text-5xl font-black tracking-tighter capitalize">
              {activeTab === "dashboard" ? "Overview" : activeTab}
            </h2>
            <div className="flex items-center gap-2 mt-2">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
              <p className="text-slate-500 text-[10px] font-bold uppercase tracking-[0.2em]">Live Connection</p>
            </div>
          </div>
          
          <div className="flex gap-3">
            <button 
              onClick={() => handlePowerAction('reboot')}
              disabled={isPowerLoading}
              className="p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-blue-500 transition-all flex items-center gap-2"
            >
              <RefreshCw className={cn("w-5 h-5 text-blue-400", isPowerLoading && "animate-spin")} />
            </button>
            <button 
              onClick={() => handlePowerAction('shutdown')}
              className="p-4 rounded-2xl bg-red-950/20 text-red-500 border border-red-900/30 hover:bg-red-950/40 transition-all"
            >
              <Power className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="max-w-6xl mx-auto space-y-8">
          <AnimatePresence mode="wait">
            {activeTab === "dashboard" && (
              <motion.div 
                key="dashboard"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
              >
                <StatCard label="Processor Load" value={`${Math.round(stats.cpu.reduce((a,b) => a+b, 0) / stats.cpu.length)}%`} sub={`${stats.cpu.length} Core Package`} icon={Cpu} color="blue" />
                <StatCard label="Thermals" value={`${stats.temp.toFixed(1)}°C`} sub="Stable Flow" icon={Thermometer} color={stats.temp > 50 ? "orange" : "cyan"} />
                <StatCard label="Memory Utilization" value={`${Math.round((stats.ram.used / stats.ram.total) * 100)}%`} sub={`${stats.ram.used}GB Used`} icon={Activity} color="emerald" />
                <StatCard label="Electrical Consumption" value={`${stats.power.watts}W`} sub={`Est. ${stats.power.dailyUnits} Units/Day`} icon={Zap} color="amber" />

                <div className="col-span-1 md:col-span-2 lg:col-span-3 bg-slate-900 rounded-[3rem] p-10 border border-slate-800/60 shadow-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-6">
                    <div className="flex items-center gap-2 px-4 py-1 bg-blue-600/10 rounded-full border border-blue-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                      <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Real-time Pulse</span>
                    </div>
                  </div>
                  <h3 className="font-bold text-xl mb-10 flex items-center gap-3">
                    <Activity className="w-6 h-6 text-blue-500" />
                    Load Velocity
                  </h3>
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={history}>
                        <defs>
                          <linearGradient id="colorVal" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                        <XAxis dataKey="time" hide />
                        <YAxis hide domain={[0, 100]} />
                        <Tooltip contentStyle={{ backgroundColor: '#020617', border: 'none', borderRadius: '16px', fontWeight: 'bold' }} />
                        <Area type="monotone" dataKey="val" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorVal)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="col-span-1 md:col-span-2 lg:col-span-1 bg-slate-900 rounded-[3rem] p-8 border border-slate-800/60">
                   <h3 className="font-bold text-xl mb-8 flex items-center gap-3">
                    <RefreshCw className="w-6 h-6 text-purple-500" />
                    Active Tasks
                  </h3>
                  <div className="space-y-3">
                    {tasks.map(t => (
                      <div key={t.id} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex justify-between items-center">
                        <div>
                          <p className="text-xs font-black text-white">{t.task}</p>
                          <p className="text-[9px] font-bold text-slate-500">{t.schedule}</p>
                        </div>
                        <div className="text-[9px] font-black px-2 py-1 bg-emerald-950/20 text-emerald-500 rounded-md border border-emerald-900/30 text-center">ACTIVE</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="col-span-1 md:col-span-2 bg-slate-900 rounded-[3rem] p-10 border border-slate-800/60">
                   <h3 className="font-bold text-xl mb-8 flex items-center gap-3">
                    <Signal className="w-6 h-6 text-emerald-500" />
                    Network Analytics
                  </h3>
                   <div className="grid grid-cols-3 gap-4">
                    <DataCard label="ISP Bandwidth" value={stats.bandwidth.isp} color="emerald" />
                    <DataCard label="Internal LAN" value={stats.bandwidth.local} color="blue" />
                    <DataCard label="Throughput" value={stats.bandwidth.total} color="white" />
                  </div>
                </div>

                <div className="col-span-1 md:col-span-2 bg-slate-900 rounded-[3rem] p-10 border border-slate-800/60">
                   <h3 className="font-bold text-xl mb-8 flex items-center gap-3">
                    <RefreshCw className="w-6 h-6 text-purple-500" />
                    Maintenance Scripts
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <QuickActionButton label="Log Rotation" onClick={() => handleMaintainTask('log-rotate')} />
                    <QuickActionButton label="Cache Purge" onClick={() => handleMaintainTask('cache-purge')} />
                    <QuickActionButton label="Database Vacuum" onClick={() => handleMaintainTask('db-vacuum')} />
                    <QuickActionButton label="Security Scan" onClick={() => handleMaintainTask('security-scan')} />
                  </div>
                </div>

                {/* Manual Verification Help */}
                <div className="col-span-1 md:col-span-4 bg-slate-950/50 rounded-[3rem] p-10 border border-slate-800/40 mt-12">
                  <h3 className="font-bold text-xl mb-8 flex items-center gap-3 text-slate-300">
                    <Activity className="w-6 h-6 text-emerald-500" />
                    Manual Verification Commands
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[
                      { label: "CPU Load", cmd: "top -bn1 | grep 'Cpu(s)'" },
                      { label: "Thermals", cmd: "cat /sys/class/thermal/thermal_zone*/temp" },
                      { label: "Memory (GB)", cmd: "free -g" },
                      { label: "ISP Stats (Root)", cmd: "cat ~/.isp_usage_state" },
                      { label: "Local Interface", cmd: "vnstat -i enp1s0" },
                      { label: "Check Database", cmd: "sqlite3 /app/data/system.db 'SELECT * FROM scheduler;'" }
                    ].map((item, i) => (
                      <div key={i} className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex flex-col gap-2">
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{item.label}</p>
                        <code className="text-xs font-mono text-emerald-400 bg-black/40 p-2 rounded-lg break-all">
                          {item.cmd}
                        </code>
                      </div>
                    ))}
                  </div>
                  <div className="mt-8 p-6 bg-blue-950/10 border border-blue-900/20 rounded-2xl">
                    <p className="text-xs text-slate-400 leading-relaxed italic">
                      Note: These commands verify the HOST data. The Lyra UI parses these exact files and system sensors in real-time. 
                      ISP Bandwidth uses your custom iptables accounting script logic.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === "scheduling" && (
              <motion.div key="schedule" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
                <div className="bg-slate-900 rounded-[3.5rem] p-12 border border-slate-800 shadow-2xl">
                  <header className="flex justify-between items-center mb-10">
                    <div>
                      <h3 className="text-3xl font-black tracking-tighter">Cron Scheduler</h3>
                      <p className="text-slate-500 text-sm font-bold uppercase tracking-widest mt-2">Active Automation Pipeline</p>
                    </div>
                    <button 
                      onClick={() => {
                        console.log("Opening Automation Modal");
                        setModalInput({ schedule: "0 * * * *" });
                        setShowTaskModal(true);
                      }}
                      className="px-8 py-3 bg-blue-600 rounded-2xl font-black text-sm uppercase tracking-widest hover:scale-105 transition-transform shadow-lg shadow-blue-900/40"
                    >
                      Add New Task
                    </button>
                  </header>

                  <div className="space-y-4">
                    {tasks.map(t => (
                      <div key={t.id} className="p-8 bg-slate-950 border border-slate-800 rounded-[2.5rem] flex items-center justify-between group hover:border-blue-500/50 transition-colors">
                        <div className="flex items-center gap-6">
                          <div className="w-14 h-14 bg-slate-900 rounded-2xl flex items-center justify-center text-slate-500 group-hover:text-blue-400 transition-colors">
                            <RefreshCw className="w-7 h-7" />
                          </div>
                          <div>
                            <h4 className="text-xl font-black text-white mb-1">{t.task}</h4>
                            <p className="text-xs font-bold text-slate-500 uppercase tracking-[0.2em]">{t.schedule}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="px-4 py-1.5 bg-emerald-950/20 text-emerald-500 text-[10px] font-black rounded-lg border border-emerald-900/40 uppercase tracking-widest">Running</div>
                          <button className="p-3 bg-red-950/20 text-red-500 rounded-xl border border-red-900/30 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Power className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === "scripts" && (
              <motion.div key="scripts" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="max-w-4xl mx-auto space-y-6">
                <div className="bg-slate-900 rounded-[3rem] p-10 border border-slate-800 shadow-2xl">
                  <header className="mb-8">
                    <h3 className="text-3xl font-black tracking-tighter flex items-center gap-3">
                      <Settings className="w-8 h-8 text-blue-500" />
                      Host Scripts Manager
                    </h3>
                    <p className="text-slate-400 mt-2 text-sm leading-relaxed">
                      Scripts saved here correspond to your native server host at <code className="bg-slate-950 px-2 py-0.5 rounded border border-slate-800 text-blue-400 font-mono text-xs">~/scripts/</code>
                    </p>
                  </header>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Execution Panel */}
                    <div className="bg-slate-950 p-6 rounded-[2rem] border border-slate-800">
                      <h4 className="font-bold text-lg mb-4 text-white uppercase tracking-tighter">Execute Script</h4>
                      <select 
                        value={selectedScript} 
                        onChange={(e) => setSelectedScript(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-white mb-4 outline-none focus:border-blue-500 transition-colors"
                      >
                        <option value="">-- Select a local script --</option>
                        {scriptsList.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <button 
                        onClick={handleExecuteScript}
                        disabled={!selectedScript}
                        className="w-full py-4 bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-black uppercase text-sm rounded-xl tracking-widest transition-transform hover:scale-105 active:scale-95"
                      >
                        Run on Host Native
                      </button>

                      {scriptOutput && (
                        <div className="mt-6">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Terminal Output</label>
                          <textarea 
                            readOnly 
                            value={scriptOutput}
                            className="w-full h-48 bg-black border border-slate-800 rounded-xl p-3 text-emerald-400 font-mono text-xs outline-none resize-none"
                          />
                        </div>
                      )}
                    </div>

                    {/* Editor Panel */}
                    <div className="bg-slate-950 p-6 rounded-[2rem] border border-slate-800 flex flex-col">
                      <h4 className="font-bold text-lg mb-4 text-white uppercase tracking-tighter">New Script Editor</h4>
                      <input 
                        type="text" 
                        placeholder="filename.sh" 
                        value={scriptFilename}
                        onChange={(e) => setScriptFilename(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-white mb-4 outline-none focus:border-blue-500 transition-colors font-mono text-sm"
                      />
                      <textarea 
                        value={scriptContent}
                        onChange={(e) => setScriptContent(e.target.value)}
                        placeholder="#!/bin/bash&#10;# Write your script here..."
                        className="w-full flex-1 min-h-[200px] bg-slate-900 border border-slate-800 rounded-xl p-4 text-blue-300 font-mono text-sm outline-none focus:border-blue-500 transition-colors resize-y mb-4"
                      />
                      <button 
                         onClick={handleSaveScript}
                         disabled={!scriptFilename || !scriptContent}
                         className="w-full py-4 bg-blue-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-black uppercase text-sm rounded-xl tracking-widest transition-transform hover:scale-105 active:scale-95 mt-auto"
                      >
                        Save to ~/scripts
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === "alerts" && (
              <motion.div key="alerts" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
                 <div className="bg-slate-900 rounded-[3.5rem] p-12 border border-slate-800 shadow-2xl">
                    <header className="flex justify-between items-center mb-10">
                      <div>
                        <h3 className="text-3xl font-black tracking-tighter">System Watcher</h3>
                        <p className="text-slate-500 text-sm font-bold uppercase tracking-widest mt-2">Hardware Performance Thresholds</p>
                      </div>
                      <button 
                        onClick={() => {
                          console.log("Opening Alert Modal");
                          setModalInput({ metric: "temp", condition: "greater", threshold: 75 });
                          setShowAlertModal(true);
                        }}
                        className="px-8 py-3 bg-emerald-600 rounded-2xl font-black text-sm uppercase tracking-widest hover:scale-105 transition-transform shadow-lg shadow-emerald-900/40"
                      >
                        Create Alert
                      </button>
                    </header>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {alerts.map(a => (
                        <div key={a.id} className="p-8 bg-slate-950 border border-slate-800 rounded-[2.5rem] group hover:border-emerald-500/50 transition-colors">
                           <div className="flex justify-between mb-8">
                             <div className="w-12 h-12 bg-slate-900 rounded-xl flex items-center justify-center text-emerald-500">
                               <Zap className="w-6 h-6" />
                             </div>
                             <div className="flex items-center gap-2">
                               <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                               <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest">Monitoring</span>
                             </div>
                           </div>
                           <h4 className="text-2xl font-black text-white mb-2 uppercase tracking-tighter">{a.metric} Violation</h4>
                           <p className="text-sm text-slate-500 font-medium leading-relaxed">
                             Trigger shutdown if value is <span className="text-white font-bold">{a.condition}</span> than <span className="text-white font-bold">{a.threshold}</span>.
                           </p>
                           <div className="mt-8 pt-8 border-t border-slate-900 flex justify-end gap-3">
                             <button className="px-4 py-2 bg-slate-900 text-slate-400 rounded-lg text-[10px] font-black uppercase tracking-widest border border-slate-800">Edit</button>
                             <button className="px-4 py-2 bg-red-950/20 text-red-500 rounded-lg text-[10px] font-black uppercase tracking-widest border border-red-900/40">Disable</button>
                           </div>
                        </div>
                      ))}
                    </div>
                 </div>
              </motion.div>
            )}

            {activeTab === "lyra" && (
              <motion.div key="lyra" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="max-w-4xl mx-auto h-[600px] flex flex-col bg-slate-900 rounded-[3rem] border border-slate-800 overflow-hidden shadow-2xl">
                <div className="p-8 border-b border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-blue-600 flex items-center justify-center">
                      <Smartphone className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h3 className="text-xl font-black">Lyra Assistant</h3>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Active System Sentinel</p>
                    </div>
                  </div>
                </div>
                
                <div className="flex-1 overflow-y-auto p-8 space-y-6">
                  {messages.map((m, i) => (
                    <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                      <div className={cn(
                        "max-w-[80%] p-5 rounded-3xl text-sm font-medium leading-relaxed",
                        m.role === "user" ? "bg-blue-600 text-white rounded-tr-none" : "bg-slate-950 text-slate-300 border border-slate-800 rounded-tl-none"
                      )}>
                        {m.content}
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSendMessage} className="p-6 bg-slate-950 border-t border-slate-800">
                  <div className="relative flex items-center">
                    <input 
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder="Ask Lyra about system health..."
                      className="w-full bg-slate-900 border border-slate-800 rounded-2xl p-4 pr-16 text-white focus:outline-none focus:ring-2 focus:ring-blue-600/50"
                    />
                    <button type="submit" className="absolute right-2 p-2 bg-blue-600 rounded-xl hover:scale-105 transition-transform">
                      <ChevronRight className="w-6 h-6 text-white" />
                    </button>
                  </div>
                </form>
              </motion.div>
            )}

            {activeTab === "security" && (
              <motion.div key="sec" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-2xl mx-auto space-y-8">
                <div className="bg-slate-900 rounded-[3rem] p-12 border border-slate-800/60 text-center">
                  <div className="w-24 h-24 bg-blue-600/10 rounded-[2rem] flex items-center justify-center mx-auto mb-10 shadow-inner">
                    <ShieldCheck className="w-12 h-12 text-blue-500" />
                  </div>
                  <h3 className="text-3xl font-black mb-4 tracking-tighter">Hardened Access</h3>
                  <p className="text-slate-400 mb-12 leading-relaxed text-lg">
                    This node is protected by TOTP 2FA using the host-configured <span className="font-mono text-white bg-slate-950 px-2 py-1 rounded inline-block">LYRA_MFA_SECRET</span> environment variable.
                  </p>
                  
                  <div className="bg-slate-950 rounded-3xl p-8 mb-12 border border-slate-800/50 text-left">
                    <h4 className="font-bold text-white mb-4 flex items-center gap-2">
                       <Smartphone className="w-5 h-5 text-blue-500" />
                       How to configure Generator:
                    </h4>
                    <ol className="text-sm text-slate-500 space-y-4 font-medium leading-relaxed">
                      <li>1. Open your TOTP authenticator app.</li>
                      <li>2. Tap <span className="text-white">+ (Add code)</span> and select <span className="text-white">Enter a setup key</span>.</li>
                      <li>3. Account Name: <span className="text-white">Lyra System Monitor</span>.</li>
                      <li>4. Secret Key: <span className="text-white">Enter the Base32 secret from your host .env (LYRA_MFA_SECRET)</span>.</li>
                      <li>5. Type of key: <span className="text-white">Time-based</span>.</li>
                    </ol>
                  </div>

                  <div className="bg-slate-950 rounded-3xl p-8 mb-12 border border-slate-800/50 text-left">
                    <h4 className="font-bold text-white mb-4 flex items-center gap-2">
                       <Activity className="w-5 h-5 text-emerald-500" />
                       Resource Verification Commands:
                    </h4>
                    <ul className="text-xs text-slate-500 space-y-3 font-mono leading-relaxed overflow-x-auto hide-scrollbar">
                      <li><span className="text-emerald-500"># Linux:</span></li>
                      <li className="whitespace-nowrap">CPU Load: <span className="text-white">top -bn1 | grep "Cpu(s)"</span></li>
                      <li className="whitespace-nowrap">Memory: <span className="text-white">free -m</span></li>
                      <li className="whitespace-nowrap">Thermals: <span className="text-white">sensors</span></li>
                      <li className="pt-2 whitespace-nowrap"><span className="text-blue-500"># Windows:</span></li>
                      <li className="whitespace-nowrap">CPU Load: <span className="text-white">wmic cpu get loadpercentage</span></li>
                      <li className="whitespace-nowrap">Memory: <span className="text-white">systeminfo | findstr "Memory"</span></li>
                    </ul>
                  </div>

                  <button 
                    onClick={() => {
                      localStorage.removeItem("node_token");
                      setIsAuthenticated(false);
                    }}
                    className="w-full py-5 bg-red-950/20 text-red-500 border border-red-900/40 rounded-2xl font-black text-xl hover:bg-red-950/40 transition-all shadow-xl"
                  >
                    Revoke Authentication
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Modals */}
      <AnimatePresence>
        {showTaskModal && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[200] flex items-center justify-center p-6">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-slate-900 border border-slate-800 p-8 rounded-[3rem] w-full max-w-sm shadow-[0_0_100px_rgba(0,0,0,0.8)] relative"
            >
              <button 
                onClick={() => setShowTaskModal(false)}
                className="absolute top-8 right-8 text-slate-500 hover:text-white"
              >
                ✕
              </button>
              <h3 className="text-2xl font-black mb-6 tracking-tighter text-blue-500">Register Automation</h3>
              <form onSubmit={handleAddTask} className="space-y-4">
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Script Executable (from /scripts)</label>
                  <input 
                    type="text" 
                    placeholder="e.g., monitor.sh"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-blue-600 outline-none"
                    onChange={e => setModalInput({...modalInput, task: e.target.value})}
                    required
                  />
                  <p className="text-[9px] text-slate-600 mt-2 font-bold uppercase tracking-widest">Available: monitor, security-scan, log-rotate, db-vacuum</p>
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Cron Schedule (Format: * * * * *)</label>
                  <input 
                    type="text" 
                    placeholder="e.g., 0 * * * * (Every Hour)"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-blue-600 outline-none"
                    onChange={e => setModalInput({...modalInput, schedule: e.target.value})}
                    required
                  />
                </div>
                <div className="flex gap-3 pt-4">
                  <button type="button" onClick={() => setShowTaskModal(false)} className="flex-1 py-3 bg-slate-800 rounded-xl text-slate-400 font-bold uppercase text-xs tracking-widest">Cancel</button>
                  <button type="submit" className="flex-1 py-3 bg-blue-600 rounded-xl text-white font-black uppercase text-xs tracking-widest shadow-lg shadow-blue-900/40">Save Task</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {showAlertModal && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[200] flex items-center justify-center p-6">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-slate-900 border border-slate-800 p-8 rounded-[3rem] w-full max-w-sm shadow-[0_0_100px_rgba(0,0,0,0.8)] relative"
            >
              <button 
                onClick={() => setShowAlertModal(false)}
                className="absolute top-8 right-8 text-slate-500 hover:text-white"
              >
                ✕
              </button>
              <h3 className="text-2xl font-black mb-6 tracking-tighter text-emerald-500">Thermal Watcher</h3>
              <form onSubmit={handleAddAlert} className="space-y-4">
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Metric Target</label>
                  <select 
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none"
                    onChange={e => setModalInput({...modalInput, metric: e.target.value})}
                    defaultValue=""
                    required
                  >
                    <option value="" disabled>Select Metric</option>
                    <option value="temp">CPU Temp (°C)</option>
                    <option value="cpu">Core Load (%)</option>
                    <option value="ram">RAM Usage (GB)</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Condition</label>
                    <select 
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none"
                      onChange={e => setModalInput({...modalInput, condition: e.target.value})}
                      required
                    >
                      <option value="greater">Greater Than</option>
                      <option value="less">Less Than</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Threshold Value</label>
                    <input 
                      type="number" 
                      placeholder="e.g., 80"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none"
                      onChange={e => setModalInput({...modalInput, threshold: e.target.value})}
                      required
                    />
                    <p className="text-[9px] text-slate-600 mt-2 font-bold uppercase tracking-widest">e.g., 85 for Temp, 90 for CPU</p>
                  </div>
                </div>
                <div className="flex gap-3 pt-4">
                  <button type="button" onClick={() => setShowAlertModal(false)} className="flex-1 py-3 bg-slate-800 rounded-xl text-slate-400 font-bold uppercase text-xs tracking-widest">Cancel</button>
                  <button type="submit" className="flex-1 py-3 bg-emerald-600 rounded-xl text-white font-black uppercase text-xs tracking-widest shadow-lg shadow-emerald-900/40">Watch Node</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Action Notification Toast */}
      <AnimatePresence>
        {lastActionMessage && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }} 
            animate={{ opacity: 1, y: 0 }} 
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-32 left-1/2 -translate-x-1/2 px-8 py-4 bg-blue-600 text-white rounded-2xl font-black text-sm uppercase tracking-widest shadow-[0_20px_50px_rgba(0,0,0,0.5)] z-[300] flex items-center gap-3 border border-blue-400"
          >
            <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
            {lastActionMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NavButton({ icon: Icon, active, onClick, error }: any) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "relative flex items-center justify-center min-w-[56px] h-14 rounded-full transition-all shrink-0 hover:scale-105 active:scale-95",
        active 
          ? "bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.4)]" 
          : error 
            ? "text-red-500 hover:bg-red-950/40" 
            : "text-slate-500 hover:text-slate-300 hover:bg-slate-800"
      )}
    >
      <Icon className="w-6 h-6" />
      {active && (
        <motion.div 
          layoutId="active-pill" 
          className="absolute inset-0 rounded-full border-2 border-blue-400 opacity-50"
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
        />
      )}
    </button>
  );
}

function StatCard({ label, value, sub, icon: Icon, color }: any) {
  const colors: any = {
    blue: "bg-blue-600/10 text-blue-500 shadow-blue-500/5",
    emerald: "bg-emerald-600/10 text-emerald-500 shadow-emerald-500/5",
    orange: "bg-orange-600/10 text-orange-500 shadow-orange-500/5",
    amber: "bg-amber-600/10 text-amber-500 shadow-amber-500/5",
    cyan: "bg-cyan-600/10 text-cyan-500 shadow-cyan-500/5"
  };
  return (
    <div className="bg-slate-900 p-8 rounded-[3rem] border border-slate-800/60 hover:border-slate-600 transition-all group relative overflow-hidden shadow-lg">
      <div className={cn("w-14 h-14 rounded-[1.5rem] flex items-center justify-center mb-8 group-hover:scale-110 transition-transform duration-500 overflow-hidden", colors[color])}>
        <Icon className="w-7 h-7" />
      </div>
      <p className="text-slate-500 font-bold text-[10px] uppercase tracking-[0.2em] mb-2">{label}</p>
      <h3 className="text-4xl font-black tracking-tighter text-white">{value}</h3>
      <p className="text-[10px] font-black text-slate-700 mt-2 uppercase tracking-widest">{sub}</p>
      
      {/* Decorative gradient corner */}
      <div className={cn("absolute -top-10 -right-10 w-24 h-24 blur-[80px] opacity-20", colors[color])} />
    </div>
  );
}

function DataCard({ label, value, color }: any) {
  return (
    <div className="p-6 rounded-[2rem] bg-slate-950 border border-slate-800 text-center shadow-inner">
      <p className="text-[9px] font-black text-slate-600 uppercase mb-3 tracking-widest">{label}</p>
      <p className={cn("text-2xl font-black tracking-tight", color === 'emerald' && "text-emerald-400", color === 'blue' && "text-blue-400", color === 'white' && "text-white")}>{value}</p>
    </div>
  );
}

function QuickActionButton({ label, onClick }: { label: string, onClick?: () => void }) {
  return (
     <button onClick={onClick} className="flex items-center justify-center bg-slate-950 border border-slate-800 p-5 rounded-[1.5rem] font-black text-[10px] text-slate-500 uppercase tracking-widest hover:bg-slate-800 hover:text-white transition-all active:scale-95 shadow-lg">
      {label}
    </button>
  );
}
