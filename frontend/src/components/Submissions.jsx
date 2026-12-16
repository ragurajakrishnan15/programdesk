import { useEffect, useState } from "react";
import { getAuditTrail, listSubmissions } from "../api.js";
import QuoteCard from "./QuoteCard.jsx";
import AuditTrail from "./AuditTrail.jsx";

const money = (n) => (n == null ? "n/a" : n.toLocaleString("en-US", { style: "currency", currency: "USD" }));
const TONE = { quote: "good", refer: "warn", decline: "bad" };

export default function Submissions() {
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [trail, setTrail] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    listSubmissions().then(setRows).catch((e) => setError(e.message));
  }, []);

  async function open(row) {
    setSelected(row);
    setTrail([]);
    try {
      setTrail(await getAuditTrail(row.id));
    } catch (e) {
      setError(e.message);
    }
  }

  const PAGE = 25;
  return (
    <div className="grid wide">
      <section className="card">
        <h2>Submissions</h2>
        {error && <div className="error">{error}</div>}
        {rows.length === 0 ? (
          <p className="muted">No submissions yet. Rate one or run the seed script.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Business</th><th>Broker</th><th>Class</th><th>State</th><th>Decision</th><th className="num">Premium</th></tr>
            </thead>
            <tbody>
              {rows.slice(0, PAGE).map((r) => (
                <tr key={r.id} className={`clickable ${selected?.id === r.id ? "selected" : ""}`} onClick={() => open(r)}>
                  <td>{r.business_name}</td>
                  <td className="muted">{r.broker_id ?? "—"}</td>
                  <td>{r.business_class.replace(/_/g, " ")}</td>
                  <td>{r.state}</td>
                  <td><span className={`pill ${TONE[r.decision]}`}>{r.decision}</span></td>
                  <td className="num">{money(r.premium)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {rows.length > PAGE && (
          <p className="muted small">Showing the latest {PAGE} of {rows.length} submissions.</p>
        )}
      </section>

      <section>
        {selected ? (
          <>
            <QuoteCard result={selected} />
            {selected.resolution && (
              <p className="card">
                Underwriter decision: {selected.resolution.decision}{" "}
                {selected.resolution.premium != null && money(selected.resolution.premium)} — {selected.resolution.reason}
              </p>
            )}
            <AuditTrail events={trail} />
          </>
        ) : (
          <div className="card muted">Select a submission to see its rating and audit trail.</div>
        )}
      </section>
    </div>
  );
}
