import { useState, useEffect } from "react";

const GOOGLE_API_KEY = "AIzaSyA7CG1tehtSeKwzL3DztRGlX8NW3jN6p_c";
const SEARCH_ENGINE_ID = "f45a74b61b2c0470d";

const SPECIALTIES = [
  "ICU / Critical Care","Med-Surg","Emergency / ED","Pediatrics / PICU",
  "Labor & Delivery","Oncology","Cardiac / Telemetry","Psychiatric / Mental Health",
  "NICU","OR / Perioperative","Rehabilitation","Step-Down / PCU"
];

const STATES = [
  "Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut",
  "Delaware","Florida","Georgia","Hawaii","Idaho","Illinois","Indiana","Iowa",
  "Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts","Michigan",
  "Minnesota","Mississippi","Missouri","Montana","Nebraska","Nevada","New Hampshire",
  "New Jersey","New Mexico","New York","North Carolina","North Dakota","Ohio",
  "Oklahoma","Oregon","Pennsylvania","Rhode Island","South Carolina","South Dakota",
  "Tennessee","Texas","Utah","Vermont","Virginia","Washington","West Virginia",
  "Wisconsin","Wyoming"
];

const DISTANCES = ["10 miles","25 miles","50 miles","100 miles","Any distance"];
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

function MultiSelect({ options, selected, onChange, placeholder }) {
  const [open, setOpen] = useState(false);
  const toggle = (val) => {
    if (selected.includes(val)) onChange(selected.filter(v => v !== val));
    else onChange([...selected, val]);
  };
  return (
    <div style={{position:"relative", flex:1, minWidth:150}}>
      <div onClick={() => setOpen(!open)} style={styles.multiSelectBox}>
        <span style={{color: selected.length ? "#111" : "#9ca3af", fontSize:13, overflow:"hidden", whiteSpace:"nowrap", textOverflow:"ellipsis"}}>
          {selected.length ? selected.join(", ") : placeholder}
        </span>
        <span style={{color:"#9ca3af", fontSize:11}}>▼</span>
      </div>
      {open && (
        <div style={styles.dropdown}>
          {options.map(o => (
            <label key={o} style={styles.dropdownItem}>
              <input type="checkbox" checked={selected.includes(o)} onChange={() => toggle(o)} style={{marginRight:6}} />
              {o}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState("search");
  const [watchlist, setWatchlist] = useState(() => {
    try { return JSON.parse(localStorage.getItem("rn_watchlist") || "[]"); } catch { return []; }
  });
  const [query, setQuery] = useState("");
  const [selectedSpecialties, setSelectedSpecialties] = useState([]);
  const [selectedStates, setSelectedStates] = useState([]);
  const [distance, setDistance] = useState("Any distance");
  const [zipCode, setZipCode] = useState("");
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
    if (!query && selectedSpecialties.length === 0 && selectedStates.length === 0) {
      setSearchMsg("Enter a keyword, specialty, or state to search."); return;
    }
    setSearching(true); setResults([]); setSearchMsg("Searching for residency programs...");

    const parts = [
      query,
      selectedSpecialties.length ? selectedSpecialties.join(" OR ") : "",
      selectedStates.length ? selectedStates.join(" OR ") : "",
      zipCode && distance !== "Any distance" ? `near ${zipCode} within ${distance}` : "",
      "new graduate RN nurse residency program application 2025"
    ].filter(Boolean).join(" ");

    try {
      const url = `https://www.googleapis.com/customsearch/v1?key=${GOOGLE_API_KEY}&cx=${SEARCH_ENGINE_ID}&q=${encodeURIComponent(parts)}&num=8`;
      const resp = await fetch(url);
      const data = await resp.json();

      if (data.error) {
        setSearchMsg(`Search error: ${data.error.message}`);
        setSearching(false); return;
      }

      const items = data.items || [];
      if (items.length === 0) {
        setSearchMsg("No results found. Try different keywords.");
        setSearching(false); return;
      }

      const parsed = items.map(item => ({
        name: item.title,
        hospital: item.displayLink,
        location: extractLocation(item.snippet, selectedStates),
        specialty: extractSpecialty(item.title + " " + item.snippet, selectedSpecialties),
        snippet: item.snippet,
        url: item.link,
        applicationDeadline: extractDate(item.snippet),
        applicationOpenDate: null,
        programStartDate: null,
      }));

      setResults(parsed);
      setSearchMsg(`Found ${parsed.length} result${parsed.length===1?"":"s"}`);
    } catch(e) {
      setSearchMsg("Search failed. Check your connection and try again.");
    }
    setSearching(false);
  };

  function extractDate(text) {
    const match = text.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},?\s+\d{4}/i);
    return match ? match[0] : null;
  }

  function extractLocation(text, states) {
    if (states.length) return states[0];
    const match = text.match(/\b([A-Z][a-z]+,?\s*[A-Z]{2})\b/);
    return match ? match[0] : "";
  }

  function extractSpecialty(text, specialties) {
    if (specialties.length) return specialties[0];
    for (const s of SPECIALTIES) {
      if (text.toLowerCase().includes(s.toLowerCase().split("/")[0].trim())) return s;
    }
    return "";
  }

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
          🔔 {alerts[0]}{alerts.length > 1 ? ` (+${alerts.length-1} more)` : ""}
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
          <div style={styles.searchGrid}>
            <input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==="Enter"&&runSearch()}
              placeholder="Hospital name, city, keyword..." style={{...styles.input, flex:2, minWidth:180}} />
            <MultiSelect options={SPECIALTIES} selected={selectedSpecialties} onChange={setSelectedSpecialties} placeholder="Specialties" />
            <MultiSelect options={STATES} selected={selectedStates} onChange={setSelectedStates} placeholder="States" />
          </div>
          <div style={styles.searchRow2}>
            <select value={distance} onChange={e=>setDistance(e.target.value)} style={{...styles.select, maxWidth:150}}>
              {DISTANCES.map(d=><option key={d}>{d}</option>)}
            </select>
            {distance !== "Any distance" && (
              <input value={zipCode} onChange={e=>setZipCode(e.target.value)} placeholder="ZIP code" style={{...styles.input, maxWidth:120}} />
            )}
            <button onClick={runSearch} disabled={searching} style={styles.btnPrimary}>
              {searching ? "Searching..." : "Search"}
            </button>
          </div>
          {(selectedSpecialties.length > 0 || selectedStates.length > 0) && (
            <div style={styles.tagRow}>
              {selectedSpecialties.map(s=><span key={s} style={styles.tag}>{s} <span onClick={()=>setSelectedSpecialties(selectedSpecialties.filter(x=>x!==s))} style={{cursor:"pointer",marginLeft:3}}>×</span></span>)}
              {selectedStates.map(s=><span key={s} style={{...styles.tag, background:"#f0fdf4", color:"#166534"}}>{s} <span onClick={()=>setSelectedStates(selectedStates.filter(x=>x!==s))} style={{cursor:"pointer",marginLeft:3}}>×</span></span>)}
            </div>
          )}
          {searchMsg && <p style={styles.searchMsg}>{searchMsg}</p>}
          {results.map((p,i) => <ResultCard key={i} program={p} onAdd={()=>addToWatchlist({
            name:p.name||"",hospital:p.hospital||"",location:p.location||"",specialty:p.specialty||"",
            openDate:p.applicationOpenDate||"",deadline:p.applicationDeadline||"",
            startDate:p.programStartDate||"",requirements:p.snippet||"",url:p.url||""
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
  return (
    <div style={styles.card}>
      <div style={styles.cardHeader}>
        <div style={{flex:1}}>
          <h3 style={styles.h3}>{p.name}</h3>
          <p style={styles.muted}>{p.hospital}</p>
        </div>
      </div>
      {p.specialty && <span style={styles.badgeSpecialty}>{p.specialty}</span>}
      {p.location && <span style={{...styles.badgeSpecialty, background:"#f0fdf4", color:"#166534", marginLeft:4}}>📍 {p.location}</span>}
      {p.snippet && <p style={{fontSize:12, color:"#6b7280", margin:"8px 0", lineHeight:1.6}}>{p.snippet}</p>}
      {p.applicationDeadline && (
        <div style={{fontSize:12, marginBottom:8}}>
          <strong>Possible deadline mention:</strong> {p.applicationDeadline}
        </div>
      )}
      <div style={{display:"flex",gap:8,marginTop:10,flexWrap:"wrap"}}>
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
        <button onClick={onRemove} style={styles.btnRemove}>🗑</button>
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
  app: { fontFamily:"system-ui,sans-serif", maxWidth:740, margin:"0 auto", padding:"20px 16px", color:"#1a1a1a" },
  header: { marginBottom:16 },
  h1: { fontSize:22, fontWeight:700, margin:"0 0 4px" },
  h2: { fontSize:16, fontWeight:600, margin:"0 0 12px" },
  h3: { fontSize:15, fontWeight:600, margin:0, lineHeight:1.4 },
  subtitle: { fontSize:13, color:"#6b7280", margin:0 },
  tabs: { display:"flex", gap:4, marginBottom:16, borderBottom:"1px solid #e5e7eb" },
  tab: { padding:"8px 14px", background:"none", border:"none", cursor:"pointer", fontSize:13, color:"#6b7280", borderBottom:"2px solid transparent", marginBottom:-1 },
  tabActive: { padding:"8px 14px", background:"none", border:"none", cursor:"pointer", fontSize:13, color:"#111", fontWeight:600, borderBottom:"2px solid #111", marginBottom:-1 },
  searchGrid: { display:"flex", gap:8, flexWrap:"wrap", marginBottom:8 },
  searchRow2: { display:"flex", gap:8, flexWrap:"wrap", marginBottom:8, alignItems:"center" },
  input: { flex:1, minWidth:130, padding:"8px 10px", border:"1px solid #d1d5db", borderRadius:8, fontSize:13, fontFamily:"inherit", background:"#fff", color:"#111" },
  select: { flex:1, minWidth:130, padding:"8px 10px", border:"1px solid #d1d5db", borderRadius:8, fontSize:13, fontFamily:"inherit", background:"#fff", color:"#111" },
  multiSelectBox: { display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 10px", border:"1px solid #d1d5db", borderRadius:8, fontSize:13, background:"#fff", cursor:"pointer", userSelect:"none" },
  dropdown: { position:"absolute", top:"100%", left:0, right:0, background:"#fff", border:"1px solid #d1d5db", borderRadius:8, zIndex:100, maxHeight:200, overflowY:"auto", marginTop:2, boxShadow:"0 4px 12px rgba(0,0,0,0.1)" },
  dropdownItem: { display:"flex", alignItems:"center", padding:"7px 10px", fontSize:13, cursor:"pointer", color:"#111" },
  tagRow: { display:"flex", gap:6, flexWrap:"wrap", marginBottom:8 },
  tag: { display:"inline-flex", alignItems:"center", fontSize:12, padding:"3px 8px", borderRadius:6, background:"#eff6ff", color:"#1d4ed8" },
  btnPrimary: { padding:"8px 16px", background:"#2563eb", color:"#fff", border:"none", borderRadius:8, fontSize:13, cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap" },
  btnSecondary: { padding:"8px 14px", background:"#f3f4f6", color:"#374151", border:"1px solid #d1d5db", borderRadius:8, fontSize:13, cursor:"pointer", fontFamily:"inherit" },
  btnRemove: { background:"none", border:"none", cursor:"pointer", fontSize:16, padding:4 },
  card: { background:"#fff", border:"1px solid #e5e7eb", borderRadius:12, padding:"14px 16px", marginBottom:12 },
  cardHeader: { display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:8 },
  muted: { fontSize:12, color:"#6b7280", margin:"2px 0 0" },
  badgeSpecialty: { display:"inline-block", fontSize:11, padding:"3px 8px", borderRadius:6, background:"#eff6ff", color:"#1d4ed8", marginBottom:8 },
  badgeWarn: { display:"inline-block", fontSize:11, padding:"2px 6px", borderRadius:6, background:"#fef9c3", color:"#92400e" },
  badgeDanger: { display:"inline-block", fontSize:11, padding:"2px 6px", borderRadius:6, background:"#fee2e2", color:"#991b1b" },
  badgeInfo: { display:"inline-block", fontSize:11, padding:"2px 6px", borderRadius:6, background:"#e0f2fe", color:"#075985" },
  badgeSuccess: { display:"inline-block", fontSize:11, padding:"2px 6px", borderRadius:6, background:"#dcfce7", color:"#166534" },
  datesGrid: { display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:8, margin:"10px 0" },
  dateLabel: { fontSize:11, color:"#9ca3af", marginBottom:2, textTransform:"uppercase", letterSpacing:"0.4px" },
  dateVal: { fontSize:13, fontWeight:500, color:"#111", display:"flex", alignItems:"center", gap:4, flexWrap:"wrap" },
  requirements: { fontSize:12, color:"#6b7280", margin:"6px 0", lineHeight:1.6 },
  link: { fontSize:12, color:"#2563eb", display:"inline-block", marginBottom:8 },
  alertSection: { borderTop:"1px solid #f3f4f6", paddingTop:10, marginTop:8 },
  alertLabel: { fontSize:12, color:"#6b7280", marginBottom:6, fontWeight:500 },
  alertRow: { display:"flex", gap:8, flexWrap:"wrap", alignItems:"center" },
  checkLabel: { display:"flex", alignItems:"center", gap:4, fontSize:12, color:"#374151", background:"#f9fafb", padding:"4px 10px", borderRadius:6, border:"1px solid #e5e7eb", cursor:"pointer" },
  formGrid: { display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))", gap:10, marginBottom:10 },
  formGroup: { display:"flex", flexDirection:"column", gap:4 },
  label: { fontSize:12, color:"#6b7280" },
  searchMsg: { fontSize:13, color:"#6b7280", marginBottom:10 },
  empty: { textAlign:"center", padding:"2rem", color:"#6b7280", fontSize:14 },
  alertBanner: { display:"flex", alignItems:"center", gap:8, background:"#fef9c3", border:"1px solid #fde68a", borderRadius:8, padding:"10px 14px", marginBottom:12, fontSize:13, color:"#92400e" }
};
