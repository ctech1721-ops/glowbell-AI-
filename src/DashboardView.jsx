import { useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";

const norm = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
function findColumn(headers, names) { return headers.findIndex((h) => names.some((n) => norm(h).includes(n))); }
function number(value) { const n = Number(String(value ?? "").replace(/[^0-9.-]/g, "")); return Number.isFinite(n) ? n : 0; }
function downloadCsv(data, rows) {
  const csv = [data.headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = `${data.fileName || "Global-AI-Dashboard"}-filtered.csv`; a.click(); URL.revokeObjectURL(url);
}

function LineChart({ title, values, color = "#25c7ff" }) {
  const width = 560, height = 190, pad = 28;
  const max = Math.max(1, ...values.map((item) => item.value));
  const points = values.map((item, index) => ({
    x: values.length <= 1 ? width / 2 : pad + index * (width - pad * 2) / (values.length - 1),
    y: height - pad - (item.value / max) * (height - pad * 2),
    ...item,
  }));
  const path = points.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  return <section className="gxd-chart gxd-line-chart"><h3>{title}</h3>{values.length ? <><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}><path d={path} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{points.map((point) => <g key={point.label}><circle cx={point.x} cy={point.y} r="4" fill={color}/><title>{point.label}: {point.value.toLocaleString()}</title></g>)}</svg><div className="gxd-line-labels">{points.filter((_, i) => i === 0 || i === points.length - 1 || i % Math.ceil(points.length / 5) === 0).map((point) => <span key={point.label}>{point.label}</span>)}</div></> : <p>No date and sales data found.</p>}</section>;
}

function Bars({ title, values, color = "#2998ff" }) {
  const max = Math.max(1, ...values.map((x) => x.value));
  return <section className="gxd-chart"><h3>{title}</h3>{values.length ? values.slice(0, 12).map((x) => <div className="gxd-bar-row" key={x.label}><span title={x.label}>{x.label}</span><div><i style={{ width: `${Math.max(2, x.value / max * 100)}%`, background: color }} /></div><b>{x.value.toLocaleString()}</b></div>) : <p>No chart data found.</p>}</section>;
}
export default function DashboardView({ data }) {
  const [region, setRegion] = useState("All");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const headers = data?.headers || [];
  const dateCol = findColumn(headers, ["date", "day", "month"]);
  const regionCol = findColumn(headers, ["region", "area", "country", "state"]);
  const productCol = findColumn(headers, ["product", "item", "service"]);
  const salesCol = findColumn(headers, ["sales", "revenue", "amount", "total"]);
  const profitCol = findColumn(headers, ["profit", "margin"]);
  const qtyCol = findColumn(headers, ["quantity", "qty", "units"]);
  const regions = [...new Set((data?.rows || []).map((r) => String(r[regionCol] ?? "")).filter(Boolean))].sort();
  const rows = useMemo(() => (data?.rows || []).filter((r) => {
    const d = dateCol >= 0 ? String(r[dateCol] ?? "").slice(0, 10) : "";
    return (region === "All" || String(r[regionCol] ?? "") === region) && (!from || !d || d >= from) && (!to || !d || d <= to);
  }), [data, dateCol, regionCol, region, from, to]);
  const sum = (col) => col < 0 ? 0 : rows.reduce((s, r) => s + number(r[col]), 0);
  const group = (keyCol, valueCol) => {
    if (keyCol < 0 || valueCol < 0) return [];
    const map = new Map(); rows.forEach((r) => { const key = String(r[keyCol] ?? "Other"); map.set(key, (map.get(key) || 0) + number(r[valueCol])); });
    return [...map].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  };
  const monthly = group(dateCol, salesCol).map((x) => ({ ...x, label: x.label.slice(0, 7) })).reduce((acc, x) => { const old = acc.find((v) => v.label === x.label); if (old) old.value += x.value; else acc.push(x); return acc; }, []).sort((a, b) => a.label.localeCompare(b.label));
  const money = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return <div className="gxd-wrap" id="global-ai-generated-dashboard">
    <div className="gxd-head"><div><span>GLOBAL AI · LIVE DASHBOARD</span><h2>{String(data?.fileName || "Business Dashboard").replace(/[-_]/g, " ")}</h2><p>{rows.length} records · Filters update all charts and KPIs</p></div><div className="gxd-actions"><button onClick={() => downloadCsv(data, rows)}><Download size={16}/> Export filtered CSV</button><button onClick={() => window.print()}><Printer size={16}/> Print / Save PDF</button></div></div>
    <div className="gxd-filters">{regionCol >= 0 && <label>Region<select value={region} onChange={(e) => setRegion(e.target.value)}><option>All</option>{regions.map((r) => <option key={r}>{r}</option>)}</select></label>}{dateCol >= 0 && <><label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)}/></label><label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)}/></label></>}</div>
    <div className="gxd-kpis"><article><span>Total Sales</span><strong>{money(sum(salesCol))}</strong></article><article><span>Total Profit</span><strong>{money(sum(profitCol))}</strong></article><article><span>Total Quantity</span><strong>{money(sum(qtyCol))}</strong></article><article><span>Average Order Value</span><strong>{money(qtyCol >= 0 && sum(qtyCol) ? sum(salesCol) / sum(qtyCol) : 0)}</strong></article></div>
    <div className="gxd-charts"><LineChart title="Monthly Sales" values={monthly}/><Bars title="Sales by Region" values={group(regionCol, salesCol)}/><Bars title="Profit by Product" values={group(productCol, profitCol)} color="#39c98a"/></div>
    <section className="gxd-table"><h3>Detailed Data</h3><div><table><thead><tr>{headers.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{rows.slice(0, 500).map((r, i) => <tr key={i}>{headers.map((_, j) => <td key={j}>{String(r[j] ?? "")}</td>)}</tr>)}</tbody></table></div>{rows.length > 500 && <p>Showing first 500 of {rows.length} filtered rows. Export CSV for all rows.</p>}</section>
  </div>;
}
