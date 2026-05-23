import { useState, useEffect } from "react";

const SPECIALTIES = [
  "ICU / Critical Care","Med-Surg","Emergency / ED","Pediatrics / PICU",
  "Labor & Delivery","Oncology","Cardiac / Telemetry","Psychiatric / Mental Health",
  "NICU","OR / Perioperative"
];
const STATES = [
  "California","Texas","Florida","New York","Washington","Oregon",
  "Arizona","Colorado","Illinois","Georgia","Nevada","North Carolina",
  "Pennsylvania","Ohio","Michigan"
];
const PRESET_DAYS = [7, 14, 30];

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  const d = new Date(dateStr); d.setHours(0,0,0,0);
  return Math.round((d - today) / 86400000);
}

function DeadlineBadge({ dateStr }) {
  const days = daysUntil(dateStr);
  if (days === null) return null;
  if (days < 0) return <span style={styles.badgeDanger}>Closed</span>;
  if (days <= 7) return <span style={styles.badgeDanger}>{days}d left</span>;
  if (days <= 14) return <span style={styles.badgeWarn}>{days}d left</span>;
  if (days <= 30) return <span style={styles.badgeInfo}>{days}d left</span>;
  return <span style={styles.badgeSuccess}>{days}d left</span>;
}

export default function App() {
  const [tab, setTab] = useState("search");
  const [watchlist, setWatchlist] = useState(() => {
    try { return JSON.parse(localStorage.getItem("rn_watchlist") || "[]"); } catch { return []; }
  });
  const [query, setQuery] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [state, setState] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState([]);
  const [searchMsg, setSearchMsg] = useState("");
  const [alerts, setAlerts] = useState([]);
  const [form, setForm] = useState({
    name:"",hospital:"",location:"",specialty:"",openDate:"",deadline:"",startDate:"",requirements:"",url:""
  });

  useEffect(() => {
    try { localStorage.setItem("rn_watchlist", JSON.stringify(watchlist)); } catch {}
    const found = [];
    watchlist.forEach(p => {
      if (!p.deadline) return;
      const d = daysUntil(p.deadline);
      if (d === null || d < 0) return;
      (p.alertDays || [7]).forEach(threshold => {
        if (d <= threshold) found.push(`${p.name}: deadline in ${d} day${d===1?"":"s"}`);
      });
    });
    setAlerts([...new Set(found)]);
  }, [watchlist]);

  const addToWatchlist = (p) => {
    const entry = { id: Date.now(), alertDays: [7, 14], ...p };
    setWatchlist(prev => [...prev, entry]);
  };

  const removeFromWatchlist = (id) => setWatchlist(prev => prev.filter(p => p.id !== id));

  const updateAlertDays = (id, days, checked) => {
    setWatchlist(prev => prev.map(p => {
      if (p.id !== id) return p;
      const alertDays = p.alertDays || [];
      return { ...p, alertDays: checked ? [...new Set([...alertDays, days])] : alertDays.filter(d => d !== days) };
    }));
  };

  const addCustomAlertDay = (id, val) => {
    if (!val || val < 1) return;
    setWatchlist(prev => prev.map(p => {
      if (p.id !== id) return p;
      return { ...p, alertDays: [...new Set([...(p.alertDays||[]), val])] };
    }));
  };

  const runSearch = async () => {
    if (!query && !specialty && !state) { setSearchMsg("Enter a search term, specialty, or state."); return; }
    setSearching(true); setResults([]); setSearchMsg("Searching the web for residency programs...");
    const q = [query, specialty, state, "new graduate RN residency program 2025 application dates"].filter(Boolean).join(" ");
    try {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          tools: [{ type: "web_search_20250305", name: "web_search" }],
          system: `You are a new grad RN residency program researcher. Search the web for programs matching the query. Return ONLY a valid JSON array (no markdown fences, no preamble) of up to 4 objects with keys: name, hospital, location, specialty, applicationOpenDate, applicationDeadline, programStartDate, requirements, url, status. Use null for unknown dates. status must be "open", "opening soon", "closed", or "unknown". requirements should be a short comma-separated string.`,
          messages: [{ role: "user", content: `Find new grad RN residency programs: ${q}` }]
        })
      });
      const data = await resp.json();
      const text = (data.content||[]).filter(b=>b.type==="text").map(b=>b.text).join("").replace(/```json|```/g,"").trim();
      const programs = JSON.parse(text);
      setResults(programs);
      setSearchMsg(`Found ${programs.length} program${programs.length===1?"":"s"}`);
    } catch {
      setSearchMsg("Search failed or returned unexpected results. Try a different query.");
    }
    setSearching(false);
  };

  const submitManual = () => {
    if (!form.name.trim()) { alert("Program name is required."); return; }
    addToWatchlist({ ...form });
    setForm({ name:"",hospital:"",location:"",specialty:"",openDate:"",deadline:"",startDate:"",requirements:"",url:"" });
    setTab("watchlist");
  };

  return (
    <div style={styles.app}>
      {alerts.length > 0 && (
        <div style={styles.alertBanner}>
          <span style={{fontSize:16}}>🔔</span>
          <span>{alerts[0]}{alerts.length > 1 ? ` (+${alerts.length-1} more)` : ""}</span>
        </div>
      )}
      <div style={styles.header}>
        <h1 style={styles.h1}>🏥 New Grad RN Residency Tracker</h1>
        <p style={styles.subtitle}>Search, track, and get alerts for nursing residency applications</p>
      </div>
      <div style={styles.tabs}>
        {[["search","🔍 Search"],["watchlist",`⭐ Watchlist${watchlist.length ? ` (${watchlist.length})` : ""}`],["add","+ Add manually"]].map(([t,label]) => (
          <button key={t} onClick={() => setTab(t)} style={tab===t ? styles.tabActive : styles.tab}>{label}</button>
        ))}
      </div>

      {tab === "search" && (
        <div>
          <div style={styles.searchRow}>
            <input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==="Enter"&&runSearch()} placeholder="Hospital name, city, or keyword..." style={styles.input} />
            <select value={specialty} onChange={e=>setSpecialty(e.target.value)} style={styles.select}>
              <option value="">All specialties</option>
              {SPECIALTIES.map(s=><option key={s}>{s}</option>)}
            </select>
            <select value={state} onChange={e=>setState(e.target.value)} style={styles.select}>
              <option value="">All states</option>
              {STATES.map(s=><option key={s}>{s}</option>)}
            </select>
            <button onClick={runSearch} disabled={searching} style={styles.btnPrimary}>
              {searching ? "Searching..." : "Search"}
            </button>
          </div>
          {searchMsg && <p style={styles.searchMsg}>{searchMsg}</p>}
          {results.map((p,i) => <ResultCard key={i} program={p} onAdd={()=>addToWatchlist({
            name:p.name||"",hospital:p.hospital||"",location:p.location||"",specialty:p.specialty||"",
            openDate:p.applicationOpenDate||"",deadline:p.applicationDeadline||"",
            startDate:p.programStartDate||"",requirements:p.requirements||"",url:p.url||""
          })} />)}
        </div>
      )}

      {tab === "watchlist" && (
        <div>
          {watchlist.length === 0 ? (
            <div style={styles.empty}>
              <div style={{fontSize:40,marginBottom:8}}>⭐</div>
              <div>No programs tracked yet.</div>
              <div style={{fontSize:13,marginTop:4,color:"#888"}}>Search for programs or add them manually.</div>
            </div>
          ) : watchlist.map(p => (
            <WatchlistCard key={p.id} program={p} onRemove={()=>removeFromWatchlist(p.id)}
              onToggleAlert={(days,checked)=>updateAlertDays(p.id,days,checked)}
              onAddCustomAlert={(val)=>addCustomAlertDay(p.id,val)}
            />
          ))}
        </div>
      )}

      {tab === "add" && (
        <div style={styles.card}>
          <h2 style={styles.h2}>Add program manually</h2>
          <div style={styles.formGrid}>
            {[["name","Program / hospital name *","text"],["hospital","Health system","text"],["location","Location (city, state)","text"],["url","Program URL","text"]].map(([k,label,type]) => (
              <div key={k} style={styles.formGroup}>
                <label style={styles.label}>{label}</label>
                <input type={type} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})} style={styles.input} />
              </div>
            ))}
            <div style={styles.formGroup}>
              <label style={styles.label}>Specialty</label>
              <select value={form.specialty} onChange={e=>setForm({...form,specialty:e.target.value})} style={styles.select}>
                <option value="">Select...</option>
                {SPECIALTIES.map(s=><option key={s}>{s}</option>)}
              </select>
            </div>
            {[["openDate","Application opens"],["deadline","Application deadline"],["startDate","Program start date"]].map(([k,label]) => (
              <div key={k} style={styles.formGroup}>
                <label style={styles.label}>{label}</label>
                <input type="date" value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})} style={styles.input} />
              </div>
            ))}
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Application requirements</label>
            <textarea value={form.requirements} onChange={e=>setForm({...form,requirements:e.target.value})} rows={3}
              placeholder="e.g. BSN required, BLS/ACLS, 2 references, resume, cover letter..."
              style={{...styles.input, height:"auto", resize:"vertical", padding:"8px 10px"}} />
          </div>
          <button onClick={submitManual} style={{...styles.btnPrimary, marginTop:12}}>Add to watchlist</button>
        </div>
      )}
    </div>
  );
}

function ResultCard({ program: p, onAdd }) {
  const statusColor = { open: "#16a34a", "opening soon": "#ca8a04", closed: "#dc2626", unknown: "#6b7280" };
  return (
    <div style={styles.card}>
      <div style={styles.cardHeader}>
        <div>
          <h3 style={styles.h3}>{p.name || "Unknown program"}</h3>
          <p style={styles.muted}>{[p.hospital, p.location].filter(Boolean).join(" · ")}</p>
        </div>
        {p.status && p.status !== "unknown" && (
          <span style={{...styles.badge, color: statusColor[p.status]||"#6b7280", background: `${statusColor[p.status]}18`}}>
            {p.status}
          </span>
        )}
      </div>
      {p.specialty && <span style={styles.badgeSpecialty}>{p.specialty}</span>}
      <div style={styles.datesGrid}>
        {[["App opens", p.applicationOpenDate],["Deadline", p.applicationDeadline],["Starts", p.programStartDate]].map(([label,val])=>(
          <div key={label}>
            <div style={styles.dateLabel}>{label}</div>
            <div style={styles.dateVal}>{val||"—"} {label==="Deadline" && <DeadlineBadge dateStr={val} />}</div>
          </div>
        ))}
      </div>
      {p.requirements && p.requirements !== "Not found" && (
        <div style={styles.requirements}><strong>Requirements:</strong> {p.requirements}</div>
      )}
      <div style={{display:"flex",gap:8,marginTop:10}}>
        <button onClick={onAdd} style={styles.btnPrimary}>⭐ Add to watchlist</button>
        {p.url && <button onClick={()=>window.open(p.url,'_blank')} style={styles.btnSecondary}>↗ Visit site</button>}
      </div>
    </div>
  );
}

function WatchlistCard({ program: p, onRemove, onToggleAlert, onAddCustomAlert }) {
  const [customDays, setCustomDays] = useState("");
  const customAlerts = (p.alertDays||[]).filter(d=>!PRESET_DAYS.includes(d));
  return (
    <div style={styles.card}>
      <div style={styles.cardHeader}>
        <div>
          <h3 style={styles.h3}>{p.name}</h3>
          <p style={styles.muted}>{[p.hospital,p.location,p.specialty].filter(Boolean).join(" · ")}</p>
        </div>
        <button onClick={onRemove} style={styles.btnRemove} title="Remove">🗑</button>
      </div>
      <div style={styles.datesGrid}>
        {[["App opens",p.openDate],["Deadline",p.deadline],["Start date",p.startDate]].map(([label,val])=>(
          <div key={label}>
            <div style={styles.dateLabel}>{label}</div>
            <div style={styles.dateVal}>{val||"—"} {label==="Deadline" && <DeadlineBadge dateStr={val} />}</div>
          </div>
        ))}
      </div>
      {p.requirements && <div style={styles.requirements}><strong>Requirements:</strong> {p.requirements}</div>}
      {p.url && <a href={p.url} target="_blank" rel="noreferrer" style={styles.link}>↗ Program link</a>}
      <div style={styles.alertSection}>
        <div style={styles.alertLabel}>🔔 Alert me before deadline:</div>
        <div style={styles.alertRow}>
          {PRESET_DAYS.map(d=>(
            <label key={d} style={styles.checkLabel}>
              <input type="checkbox" checked={(p.alertDays||[]).includes(d)} onChange={e=>onToggleAlert(d,e.target.checked)} />
              {d} days
            </label>
          ))}
          {customAlerts.map(d=>(
            <span key={d} style={styles.badgeSpecialty}>{d}d <span onClick={()=>onToggleAlert(d,false)} style={{cursor:"pointer",marginLeft:2}}>×</span></span>
          ))}
        </div>
        <div style={{display:"flex",gap:6,alignItems:"center",marginTop:6}}>
          <input type="number" min="1" max="365" placeholder="Custom days" value={customDays}
            onChange={e=>setCustomDays(e.target.value)} style={{...styles.input,width:120,fontSize:12}} />
          <button onClick={()=>{onAddCustomAlert(parseInt(customDays));setCustomDays("");}} style={{...styles.btnSecondary,fontSize:12,padding:"4px 10px"}}>+ Add</button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  app: { fontFamily: "system-ui, sans-serif", maxWidth: 720, margin: "0 auto", padding: "20px 16px", color: "#1a1a1a" },
  header: { marginBottom: 16 },
  h1: { fontSize: 22, fontWeight: 700, margin: "0 0 4px" },
  h2: { fontSize: 16, fontWeight: 600, margin: "0 0 12px" },
  h3: { fontSize: 15, fontWeight: 600, margin: 0 },
  subtitle: { fontSize: 13, color: "#6b7280", margin: 0 },
  tabs: { display: "flex", gap: 4, marginBottom: 16, borderBottom: "1px solid #e5e7eb" },
  tab: { padding: "8px 14px", background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#6b7280", borderBottom: "2px solid transparent", marginBottom: -1 },
  tabActive: { padding: "8px 14px", background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#111", fontWeight: 600, borderBottom: "2px solid #111", marginBottom: -1 },
  searchRow: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 },
  input: { flex: 1, minWidth: 130, padding: "8px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13, fontFamily: "inherit", background: "#fff", color: "#111" },
  select: { flex: 1, minWidth: 130, padding: "8px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13, fontFamily: "inherit", background: "#fff", color: "#111" },
  btnPrimary: { padding: "8px 16px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 8, fontSize: 13, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" },
  btnSecondary: { padding: "8px 14px", background: "#f3f4f6", color: "#374151", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13, cursor: "pointer", fontFamily: "inherit" },
  btnRemove: { background: "none", border: "none", cursor: "pointer", fontSize: 16, padding: 4 },
  card: { background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "14px 16px", marginBottom: 12 },
  cardHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 },
  muted: { fontSize: 12, color: "#6b7280", margin: "2px 0 0" },
  badge: { fontSize: 11, padding: "3px 8px", borderRadius: 6, fontWeight: 600 },
  badgeSpecialty: { display: "inline-block", fontSize: 11, padding: "3px 8px", borderRadius: 6, background: "#eff6ff", color: "#1d4ed8", marginBottom: 8 },
  badgeWarn: { display: "inline-block", fontSize: 11, padding: "2px 6px", borderRadius: 6, background: "#fef9c3", color: "#92400e" },
  badgeDanger: { display: "inline-block", fontSize: 11, padding: "2px 6px", borderRadius: 6, background: "#fee2e2", color: "#991b1b" },
  badgeInfo: { display: "inline-block", fontSize: 11, padding: "2px 6px", borderRadius: 6, background: "#e0f2fe", color: "#075985" },
  badgeSuccess: { display: "inline-block", fontSize: 11, padding: "2px 6px", borderRadius: 6, background: "#dcfce7", color: "#166534" },
  datesGrid: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, margin: "10px 0" },
  dateLabel: { fontSize: 11, color: "#9ca3af", marginBottom: 2, textTransform: "uppercase", letterSpacing: "0.4px" },
  dateVal: { fontSize: 13, fontWeight: 500, color: "#111", display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" },
  requirements: { fontSize: 12, color: "#6b7280", margin: "6px 0", lineHeight: 1.6 },
  link: { fontSize: 12, color: "#2563eb", display: "inline-block", marginBottom: 8 },
  alertSection: { borderTop: "1px solid #f3f4f6", paddingTop: 10, marginTop: 8 },
  alertLabel: { fontSize: 12, color: "#6b7280", marginBottom: 6, fontWeight: 500 },
  alertRow: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" },
  checkLabel: { display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "#374151", background: "#f9fafb", padding: "4px 10px", borderRadius: 6, border: "1px solid #e5e7eb", cursor: "pointer" },
  formGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10, marginBottom: 10 },
  formGroup: { display: "flex", flexDirection: "column", gap: 4 },
  label: { fontSize: 12, color: "#6b7280" },
  searchMsg: { fontSize: 13, color: "#6b7280", marginBottom: 10 },
  empty: { textAlign: "center", padding: "2rem", color: "#6b7280", fontSize: 14 },
  alertBanner: { display: "flex", alignItems: "center", gap: 8, background: "#fef9c3", border: "1px solid #fde68a", borderRadius: 8, padding: "10px 14px", marginBottom: 12, fontSize: 13, color: "#92400e" }
};
