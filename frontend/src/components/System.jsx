import { getSystem } from "../api.js";
import { actionLabel, fmtDateTime } from "../lib/format.js";
import { Chip, ErrorNote, Loading, PageHead, useLoad } from "../lib/ui.jsx";

const nf = new Intl.NumberFormat("en-US");

export default function System() {
  const sys = useLoad(() => getSystem(), []);
  const d = sys.data;
  return (
    <>
      <PageHead title="System" lead="Where the data lives. These figures are read from the running database, scoped to what you are allowed to see." />
      <ErrorNote onRetry={sys.reload}>{sys.error}</ErrorNote>
      {sys.loading && !d && <Loading rows={6} label="Loading system details" />}
      {d && (
        <>
          <Path d={d} />
          <Database d={d} />
          <Writes events={d.latest_audit_events} />
        </>
      )}
    </>
  );
}

function Node({ name, detail }) {
  return (
    <div className="sys-node">
      <strong>{name}</strong>
      <span className="muted small">{detail}</span>
    </div>
  );
}

function Path({ d }) {
  return (
    <section className="panel" aria-labelledby="sys-path">
      <h2 id="sys-path">Where the data lives</h2>
      <div className="sys-path" role="group" aria-label="Request path">
        <Node name="Browser" detail="React, Vite" />
        <span className="sys-arrow" aria-hidden="true">&rarr;</span>
        <div className="sys-stack">
          <Node name="API" detail="FastAPI, Python" />
          <span className="muted small sys-side">verifies sign-in tokens with the OIDC server (JWKS)</span>
          <Node name="Sign-in server" detail="OIDC, issues JWTs" />
        </div>
        <span className="sys-arrow" aria-hidden="true">&rarr;</span>
        <Node name={d.database.dialect === "postgresql" ? "PostgreSQL" : "SQLite"} detail={d.database.version} />
      </div>
      <p className="muted small">The API reads rule version {d.rule_version} from versioned JSON files; the rating and triage code never touches the database.</p>
    </section>
  );
}

function Database({ d }) {
  const m = d.migration;
  return (
    <section className="panel flush" aria-labelledby="sys-db">
      <div className="panel-head pad">
        <h2 id="sys-db">Database</h2>
        <Chip tone={m.up_to_date ? "good" : "warn"}>{m.up_to_date ? "Matches head" : "Behind head"}</Chip>
      </div>
      <dl className="sys-facts">
        <div><dt>Engine</dt><dd>{d.database.version}</dd></div>
        <div><dt>Migration revision</dt><dd className="num-inline">{m.revision ?? "none"}</dd></div>
        <div><dt>Head revision</dt><dd className="num-inline">{m.head}</dd></div>
      </dl>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Table</th><th className="num">Rows</th></tr></thead>
          <tbody>
            {d.tables.map((t) => (
              <tr key={t.table}><td><code>{t.table}</code></td><td className="num">{nf.format(t.rows)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small sys-note">Every decision is written to audit_events with its input, output and rule version.</p>
    </section>
  );
}

function Writes({ events }) {
  return (
    <section className="panel flush" aria-labelledby="sys-writes">
      <div className="panel-head pad"><h2 id="sys-writes">Latest writes</h2></div>
      {events.length === 0 ? (
        <p className="muted sys-note">Nothing has been written yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="table cards">
            <thead><tr><th className="num">Id</th><th>When</th><th>Record</th><th>Action</th><th>Rule version</th></tr></thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td className="num" data-label="Id">{e.id}</td>
                  <td data-label="When">{fmtDateTime(e.created_at)}</td>
                  <td data-label="Record">{e.entity_type}</td>
                  <td data-label="Action">{actionLabel(e.action)}</td>
                  <td className="num-inline" data-label="Rule version">{e.rule_version}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
