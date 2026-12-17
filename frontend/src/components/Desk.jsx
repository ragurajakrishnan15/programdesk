import { getDesk, getPortfolio } from "../api.js";
import { moneyWhole, relativeTime, sentence } from "../lib/format.js";
import { Empty, ErrorNote, Loading, PageHead, Tween, useLoad } from "../lib/ui.jsx";

const plural = (n, one, many) => (n === 1 ? one : many);

const ENTITY_HREF = {
  submission: (id) => `#/submissions/${id}`,
  policy: (id) => `#/policies/${id}`,
  claim: () => "#/claims",
};

export default function Desk() {
  const { data, error, loading, reload } = useLoad(async () => {
    const [desk, book] = await Promise.allSettled([getDesk(), getPortfolio()]);
    if (desk.status === "rejected") throw desk.reason;
    // The book summary is secondary: a role without portfolio access still gets its queues.
    return { desk: desk.value, quoteRate: book.status === "fulfilled" ? book.value.quote_rate : null };
  }, []);

  if (loading && !data) return <><PageHead title="Desk" /><Loading rows={5} label="Loading desk" /></>;
  if (error) return <><PageHead title="Desk" /><ErrorNote onRetry={reload}>{error}</ErrorNote></>;

  const { desk: d, quoteRate } = data;
  const queues = [
    [d.open_referrals, plural(d.open_referrals, "referral to decide", "referrals to decide"), "#/referrals"],
    [d.quotes_to_bind, plural(d.quotes_to_bind, "quote ready to bind", "quotes ready to bind"), "#/submissions"],
    [d.p1_claims, plural(d.p1_claims, "P1 claim", "P1 claims"), "#/claims"],
  ];

  return (
    <>
      <PageHead title="Desk" />
      <div className="split even">
        <section className="panel flush">
          <div className="panel-head pad"><h2>Needs you</h2></div>
          <ul className="queue">
            {queues.map(([n, label, href]) => (
              <li key={label}>
                <a href={href}>
                  <span className="queue-n"><Tween value={n} from={0} format={(v) => String(Math.round(v))} /></span>
                  <span className="queue-label">{label}</span>
                  <span className="chev" aria-hidden="true">&rsaquo;</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel flush">
          <div className="panel-head pad"><h2>Book</h2></div>
          <dl className="book">
            <div><dt>Premium in force</dt><dd><Tween value={d.premium_in_force} from={0} format={moneyWhole} /></dd></div>
            <div><dt>Policies in force</dt><dd><Tween value={d.policies_in_force} from={0} format={(v) => String(Math.round(v))} /></dd></div>
            <div><dt>Quote rate</dt><dd>{quoteRate == null ? "n/a" : <Tween value={quoteRate * 100} from={0} format={(v) => `${Math.round(v)}%`} />}</dd></div>
          </dl>
        </section>
      </div>

      <section className="panel flush">
        <div className="panel-head pad"><h2>Latest decisions</h2><span className="muted small">From the audit trail</span></div>
        {d.recent.length === 0 ? (
          <Empty title="No decisions yet">Rate a risk from New submission and it shows up here.</Empty>
        ) : (
          <ol className="feed">
            {d.recent.map((e, i) => {
              const href = ENTITY_HREF[e.entity_type]?.(e.entity_id);
              return (
                <li key={`${e.entity_id}-${i}`}>
                  <time className="muted small" dateTime={e.created_at}>{relativeTime(e.created_at)}</time>
                  <span>{href ? <a href={href}>{e.summary || sentence(e.action)}</a> : e.summary || sentence(e.action)}</span>
                  <span className="muted small">rule {e.rule_version}</span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}
