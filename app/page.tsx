'use client';

import { useEffect, useMemo, useState } from 'react';

type Status = 'draft' | 'sent' | 'approved';
type Sel = { id: string; room: string; cat: string; item: string; store: string; qty: number; unit: number; status: Status };
type Cat = { name: string; allowance: number };
type CO = { no: number; date: string; signer: string; cat: string; amount: number; lines: string[] };
type Paint = { id: string; room: string; surface: string; color: string; hex: string; finish: string };
type Alert = { at: string; text: string };
type State = { markup: number; tax: number; cats: Cat[]; sels: Sel[]; cos: CO[]; paint: Paint[]; alerts: Alert[] };

const KEY = 'pickwise-demo-v1';
const uid = () => Math.random().toString(36).slice(2, 9);
const now = () => new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const usd = (n: number) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const SEED: State = {
  markup: 15,
  tax: 8.25,
  cats: [
    { name: 'Cabinets', allowance: 6000 },
    { name: 'Countertops', allowance: 4200 },
    { name: 'Tile', allowance: 2400 },
    { name: 'Lighting', allowance: 1500 },
  ],
  sels: [
    { id: uid(), room: 'Kitchen', cat: 'Cabinets', item: 'Shaker base cabinets, white oak (14 lf)', store: 'Cabinet shop', qty: 14, unit: 385, status: 'sent' },
    { id: uid(), room: 'Kitchen', cat: 'Cabinets', item: 'Soft-close hinge upgrade', store: 'Any store', qty: 22, unit: 9.5, status: 'sent' },
    { id: uid(), room: 'Kitchen', cat: 'Countertops', item: 'Quartz, 3 cm, polished (sq ft)', store: 'Stone yard', qty: 52, unit: 68, status: 'draft' },
    { id: uid(), room: 'Primary bath', cat: 'Tile', item: 'Porcelain floor tile 12x24 (sq ft)', store: 'Tile outlet', qty: 85, unit: 6.4, status: 'draft' },
    { id: uid(), room: 'Primary bath', cat: 'Tile', item: 'Zellige wall tile (sq ft)', store: 'Online', qty: 60, unit: 21, status: 'draft' },
    { id: uid(), room: 'Kitchen', cat: 'Lighting', item: 'Pendant, brushed brass', store: 'Any store', qty: 3, unit: 189, status: 'draft' },
    { id: uid(), room: 'Kitchen', cat: 'Lighting', item: '4" LED wafer lights', store: 'Hardware store', qty: 10, unit: 24, status: 'draft' },
  ],
  cos: [],
  paint: [
    { id: uid(), room: 'Kitchen', surface: 'Walls', color: 'Warm white', hex: '#f1ece1', finish: 'Eggshell' },
    { id: uid(), room: 'Kitchen', surface: 'Trim', color: 'Soft black', hex: '#2b2b2a', finish: 'Semi-gloss' },
    { id: uid(), room: 'Primary bath', surface: 'Walls', color: 'Sage', hex: '#b7c3ad', finish: 'Satin' },
  ],
  alerts: [],
};

function calc(s: State, cat: string, onlyApproved = false) {
  const lines = s.sels.filter(x => x.cat === cat && (!onlyApproved || x.status === 'approved'));
  const cost = lines.reduce((a, x) => a + x.qty * x.unit, 0);
  const markup = cost * s.markup / 100;
  const tax = cost * s.tax / 100;
  const total = cost + markup + tax;
  const allowance = s.cats.find(c => c.name === cat)?.allowance ?? 0;
  return { cost, markup, tax, total, allowance, delta: total - allowance };
}

export default function Page() {
  const [s, setS] = useState<State>(SEED);
  const [role, setRole] = useState<'contractor' | 'homeowner'>('contractor');
  const [tab, setTab] = useState<'sel' | 'co' | 'paint' | 'packet' | 'csv'>('sel');
  const [signCat, setSignCat] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setS(JSON.parse(raw)); } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) localStorage.setItem(KEY, JSON.stringify(s)); }, [s, loaded]);

  const alert = (st: State, text: string): State => ({ ...st, alerts: [{ at: now(), text }, ...st.alerts].slice(0, 12) });
  const upd = (id: string, patch: Partial<Sel>) => setS(p => ({ ...p, sels: p.sels.map(x => x.id === id ? { ...x, ...patch } : x) }));

  const grand = useMemo(() => {
    const per = s.cats.map(c => calc(s, c.name));
    const sum = (k: 'cost' | 'markup' | 'tax' | 'total' | 'allowance') => per.reduce((a, x) => a + x[k], 0);
    return { cost: sum('cost'), markup: sum('markup'), tax: sum('tax'), total: sum('total'), allowance: sum('allowance'), cos: s.cos.reduce((a, c) => a + c.amount, 0) };
  }, [s]);

  const sendCat = (cat: string) => setS(p => {
    const n = p.sels.filter(x => x.cat === cat && x.status === 'draft').length;
    const next = { ...p, sels: p.sels.map(x => x.cat === cat && x.status === 'draft' ? { ...x, status: 'sent' as Status } : x) };
    return alert(next, `Email to homeowner: ${n} ${cat.toLowerCase()} selection${n === 1 ? '' : 's'} ready for review (magic link).`);
  });

  const approve = (cat: string, signer: string) => setS(p => {
    const sentLines = p.sels.filter(x => x.cat === cat && x.status === 'sent');
    let next: State = { ...p, sels: p.sels.map(x => x.cat === cat && x.status === 'sent' ? { ...x, status: 'approved' as Status } : x) };
    const after = calc(next, cat, true);
    const covered = p.cos.filter(c => c.cat === cat).reduce((a, c) => a + c.amount, 0);
    const owed = Math.round((after.delta - covered) * 100) / 100;
    next = alert(next, `${signer} signed ${cat} (${sentLines.length} item${sentLines.length === 1 ? '' : 's'}).`);
    if (owed > 0) {
      const no = (p.cos.at(-1)?.no ?? 0) + 1;
      next = { ...next, cos: [...next.cos, { no, date: now(), signer, cat, amount: owed, lines: sentLines.map(l => `${l.qty} x ${l.item} @ ${usd(l.unit)}`) }] };
      next = alert(next, `Change order CO-${String(no).padStart(3, '0')} created: ${cat} over allowance by ${usd(owed)}. Email sent to contractor.`);
    }
    return next;
  });

  const reset = () => { localStorage.removeItem(KEY); setS({ ...SEED, sels: SEED.sels.map(x => ({ ...x })) }); };
  const visible = (x: Sel) => role === 'contractor' || x.status !== 'draft';

  return (
    <>
      <div className="top">
        <div className="logo">Pick<span>wise</span></div>
        <span className="pill">Concept demo</span>
        <div className="grow" />
        <div className="seg" role="tablist" aria-label="View as">
          <button className={role === 'contractor' ? 'on' : ''} onClick={() => setRole('contractor')}>Contractor</button>
          <button className={role === 'homeowner' ? 'on' : ''} onClick={() => setRole('homeowner')}>Homeowner (magic link)</button>
        </div>
        <button className="link" onClick={reset}>Reset</button>
      </div>

      <div className="wrap">
        <div className="banner">Concept demo with sample data, saved in your browser only. In the real build this runs on Next.js + Supabase (Postgres, magic-link auth, row-level security per company) + Stripe.</div>
        <div className="head">
          <div>
            <h1>Kitchen + primary bath</h1>
            <div className="sub">Sample project · selections, allowances and change orders, used alongside JobTread</div>
          </div>
        </div>

        <div className="tabs">
          <button className={tab === 'sel' ? 'on' : ''} onClick={() => setTab('sel')}>Selections</button>
          <button className={tab === 'co' ? 'on' : ''} onClick={() => setTab('co')}>Change orders ({s.cos.length})</button>
          <button className={tab === 'paint' ? 'on' : ''} onClick={() => setTab('paint')}>Paint schedule</button>
          <button className={tab === 'packet' ? 'on' : ''} onClick={() => setTab('packet')}>Install packet</button>
          {role === 'contractor' && <button className={tab === 'csv' ? 'on' : ''} onClick={() => setTab('csv')}>CSV import</button>}
        </div>

        {tab === 'sel' && (
          <div className="grid">
            <div>
              {s.cats.map(c => {
                const k = calc(s, c.name);
                const rows = s.sels.filter(x => x.cat === c.name && visible(x));
                const drafts = s.sels.filter(x => x.cat === c.name && x.status === 'draft').length;
                const sent = s.sels.filter(x => x.cat === c.name && x.status === 'sent').length;
                const pct = Math.min(100, c.allowance ? k.total / c.allowance * 100 : 100);
                return (
                  <div className="card" key={c.name}>
                    <div className="cat-h">
                      <h3>{c.name}</h3>
                      <div className={'bar' + (k.delta > 0 ? ' over' : '')}><i style={{ width: pct + '%' }} /></div>
                      <span className="num note">{usd(k.total)} of {usd(c.allowance)}</span>
                      <div className="grow" />
                      <span className={'num ' + (k.delta > 0 ? 'over-t' : 'under-t')}>{k.delta > 0 ? `${usd(k.delta)} over` : `${usd(-k.delta)} left`}</span>
                    </div>
                    {rows.length === 0 ? <div className="empty">No selections shared yet.</div> : (
                      <table className="fixed">
                        <thead><tr><th style={{ width: 124 }}>Room</th><th>Item</th><th style={{ width: 136 }}>Store</th><th className="r" style={{ width: 76 }}>Qty</th><th className="r" style={{ width: 84 }}>Unit</th><th className="r" style={{ width: 96 }}>Line</th><th style={{ width: 92 }}>Status</th>{role === 'contractor' && <th style={{ width: 30 }} />}</tr></thead>
                        <tbody>
                          {rows.map(x => {
                            const lock = role === 'homeowner' || x.status === 'approved';
                            return (
                              <tr key={x.id}>
                                <td>{lock ? x.room : <input value={x.room} onChange={e => upd(x.id, { room: e.target.value })} />}</td>
                                <td>{lock ? x.item : <input value={x.item} onChange={e => upd(x.id, { item: e.target.value })} />}</td>
                                <td>{lock ? x.store : <input value={x.store} onChange={e => upd(x.id, { store: e.target.value })} />}</td>
                                <td className="r num">{lock ? x.qty : <input className="r" type="number" value={x.qty} onChange={e => upd(x.id, { qty: +e.target.value || 0 })} />}</td>
                                <td className="r num">{lock ? usd(x.unit) : <input className="r" type="number" step="0.01" value={x.unit} onChange={e => upd(x.id, { unit: +e.target.value || 0 })} />}</td>
                                <td className="r num">{usd(x.qty * x.unit)}</td>
                                <td><span className={'tag ' + x.status}>{x.status === 'sent' ? 'to sign' : x.status}</span></td>
                                {role === 'contractor' && <td>{x.status !== 'approved' && <button className="link" title="Remove" onClick={() => setS(p => ({ ...p, sels: p.sels.filter(y => y.id !== x.id) }))}>×</button>}</td>}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                    <div className="foot">
                      <span className="note num">Cost {usd(k.cost)} · markup {usd(k.markup)} · tax {usd(k.tax)}</span>
                      {role === 'contractor' ? (
                        <span style={{ display: 'flex', gap: 8 }}>
                          <button className="btn" onClick={() => setS(p => ({ ...p, sels: [...p.sels, { id: uid(), room: 'Kitchen', cat: c.name, item: 'New pick', store: 'Any store', qty: 1, unit: 0, status: 'draft' }] }))}>+ Add pick</button>
                          <button className="btn pri" disabled={!drafts} onClick={() => sendCat(c.name)}>Send {drafts || ''} to homeowner</button>
                        </span>
                      ) : (
                        <button className="btn brand" disabled={!sent} onClick={() => setSignCat(c.name)}>Review and sign {sent ? `(${sent})` : ''}</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <div className="card side">
                <h4>Project budget</h4>
                <div className="row"><span>Materials</span><span className="num">{usd(grand.cost)}</span></div>
                <div className="row"><span>Markup</span><span className="num">{usd(grand.markup)}</span></div>
                <div className="row"><span>Tax</span><span className="num">{usd(grand.tax)}</span></div>
                <div className="row tot"><span>Selections total</span><span className="num">{usd(grand.total)}</span></div>
                <div className="row"><span>Allowances</span><span className="num">{usd(grand.allowance)}</span></div>
                <div className="row"><span>Signed change orders</span><span className="num">{usd(grand.cos)}</span></div>
                {role === 'contractor' && (
                  <div style={{ marginTop: 12 }}>
                    <div className="field"><span>Markup %</span><input type="number" step="0.5" value={s.markup} onChange={e => setS(p => ({ ...p, markup: +e.target.value || 0 }))} /></div>
                    <div className="field"><span>Sales tax %</span><input type="number" step="0.05" value={s.tax} onChange={e => setS(p => ({ ...p, tax: +e.target.value || 0 }))} /></div>
                    {s.cats.map((c, i) => (
                      <div className="field" key={c.name}><span>{c.name} allowance</span><input type="number" step="100" value={c.allowance} onChange={e => setS(p => ({ ...p, cats: p.cats.map((y, j) => j === i ? { ...y, allowance: +e.target.value || 0 } : y) }))} /></div>
                    ))}
                  </div>
                )}
              </div>
              <div className="card side">
                <h4>Email alerts (would send)</h4>
                {s.alerts.length === 0 ? <div className="note">Send a category to the homeowner, then switch to the Homeowner view and sign it.</div> :
                  s.alerts.map((a, i) => <div key={i} style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}><div className="note">{a.at}</div>{a.text}</div>)}
              </div>
            </div>
          </div>
        )}

        {tab === 'co' && (
          <div className="card">
            {s.cos.length === 0 ? <div className="empty">No change orders yet. They are created automatically when a homeowner signs selections that go over the allowance.</div> : (
              <table>
                <thead><tr><th>No.</th><th>Category</th><th>Items</th><th>Signed by</th><th>Date</th><th className="r">Amount</th></tr></thead>
                <tbody>{s.cos.map(c => (
                  <tr key={c.no}><td>CO-{String(c.no).padStart(3, '0')}</td><td>{c.cat}</td><td className="note">{c.lines.join('; ')}</td><td>{c.signer}</td><td>{c.date}</td><td className="r num over-t">{usd(c.amount)}</td></tr>
                ))}</tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'paint' && (
          <div className="card">
            <table>
              <thead><tr><th>Room</th><th>Surface</th><th>Color</th><th>Hex</th><th>Finish</th>{role === 'contractor' && <th />}</tr></thead>
              <tbody>{s.paint.map(p => {
                const set = (patch: Partial<Paint>) => setS(st => ({ ...st, paint: st.paint.map(y => y.id === p.id ? { ...y, ...patch } : y) }));
                const ro = role === 'homeowner';
                return (
                  <tr key={p.id}>
                    <td>{ro ? p.room : <input value={p.room} onChange={e => set({ room: e.target.value })} />}</td>
                    <td>{ro ? p.surface : <input value={p.surface} onChange={e => set({ surface: e.target.value })} />}</td>
                    <td><span className="swatch" style={{ background: p.hex }} />{ro ? p.color : <input style={{ width: 'calc(100% - 24px)' }} value={p.color} onChange={e => set({ color: e.target.value })} />}</td>
                    <td style={{ width: 110 }}>{ro ? p.hex : <input value={p.hex} onChange={e => set({ hex: e.target.value })} />}</td>
                    <td>{ro ? p.finish : <input value={p.finish} onChange={e => set({ finish: e.target.value })} />}</td>
                    {role === 'contractor' && <td style={{ width: 30 }}><button className="link" onClick={() => setS(st => ({ ...st, paint: st.paint.filter(y => y.id !== p.id) }))}>×</button></td>}
                  </tr>
                );
              })}</tbody>
            </table>
            {role === 'contractor' && <div className="foot"><span /><button className="btn" onClick={() => setS(st => ({ ...st, paint: [...st.paint, { id: uid(), room: 'Room', surface: 'Walls', color: 'Color name', hex: '#dddddd', finish: 'Eggshell' }] }))}>+ Add line</button></div>}
          </div>
        )}

        {tab === 'packet' && <Packet s={s} />}
        {tab === 'csv' && role === 'contractor' && <CsvImport onImport={(rows, cats) => setS(p => alert({ ...p, cats: [...p.cats, ...cats.filter(n => !p.cats.some(c => c.name === n)).map(n => ({ name: n, allowance: 0 }))], sels: [...p.sels, ...rows] }, `Imported ${rows.length} selections from CSV.`))} />}
      </div>

      {signCat && <SignModal s={s} cat={signCat} onClose={() => setSignCat(null)} onSign={name => { approve(signCat, name); setSignCat(null); }} />}
    </>
  );
}

function SignModal({ s, cat, onClose, onSign }: { s: State; cat: string; onClose: () => void; onSign: (name: string) => void }) {
  const [name, setName] = useState('');
  const [ok, setOk] = useState(false);
  const lines = s.sels.filter(x => x.cat === cat && x.status === 'sent');
  const k = calc(s, cat);
  const covered = s.cos.filter(c => c.cat === cat).reduce((a, c) => a + c.amount, 0);
  const preview = { ...s, sels: s.sels.map(x => x.cat === cat && x.status === 'sent' ? { ...x, status: 'approved' as Status } : x) };
  const owed = calc(preview, cat, true).delta - covered;
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>Approve {cat.toLowerCase()} selections</h3>
        <div className="note">{lines.length} item{lines.length === 1 ? '' : 's'} · category total {usd(k.total)} incl. markup and tax · allowance {usd(k.allowance)}</div>
        <table style={{ margin: '12px 0' }}><tbody>{lines.map(l => <tr key={l.id}><td>{l.item}</td><td className="r num">{usd(l.qty * l.unit)}</td></tr>)}</tbody></table>
        {owed > 0
          ? <div className="banner" style={{ background: 'var(--warn-soft)', borderColor: '#f1cdb5', color: 'var(--warn)' }}>Signing creates a change order for {usd(owed)} over your allowance.</div>
          : <div className="banner" style={{ background: 'var(--brand-soft)', borderColor: '#cfe2d6', color: 'var(--brand)' }}>Within allowance. No change order needed.</div>}
        <label className="note">Type your full name to sign</label>
        <input className="sig" value={name} onChange={e => setName(e.target.value)} placeholder="Jordan Lee" autoFocus />
        <label className="check"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} />I approve these selections{owed > 0 ? ' and the change order amount' : ''}. My typed name, the time and these line items are stored with the record.</label>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn brand" disabled={!ok || name.trim().length < 3} onClick={() => onSign(name.trim())}>Sign and approve</button>
        </div>
      </div>
    </div>
  );
}

function Packet({ s }: { s: State }) {
  const approved = s.sels.filter(x => x.status === 'approved');
  const rooms = [...new Set([...approved.map(x => x.room), ...s.paint.map(p => p.room)])];
  return (
    <div className="card packet" style={{ padding: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <div className="grow"><h2>Install packet</h2><div className="note">Kitchen + primary bath · approved selections and paint, by room · generated {now()}</div></div>
        <button className="btn pri noprint" onClick={() => window.print()}>Save as PDF</button>
      </div>
      {rooms.length === 0 && <div className="empty">Nothing approved yet.</div>}
      {rooms.map(r => (
        <div className="room" key={r}>
          <h3 style={{ margin: '0 0 6px' }}>{r}</h3>
          <table className="fixed">
            <colgroup><col style={{ width: '18%' }} /><col /><col style={{ width: '22%' }} /><col style={{ width: '12%' }} /></colgroup>
            <tbody>
              {approved.filter(x => x.room === r).map(x => <tr key={x.id}><td>{x.cat}</td><td>{x.item}</td><td>{x.store}</td><td className="r num">qty {x.qty}</td></tr>)}
              {s.paint.filter(p => p.room === r).map(p => <tr key={p.id}><td>Paint</td><td><span className="swatch" style={{ background: p.hex }} />{p.surface}: {p.color}</td><td>{p.finish}</td><td className="r">{p.hex}</td></tr>)}
            </tbody>
          </table>
        </div>
      ))}
      {s.cos.length > 0 && <p className="note" style={{ marginTop: 18 }}>Signed change orders: {s.cos.map(c => `CO-${String(c.no).padStart(3, '0')} ${usd(c.amount)} (${c.signer})`).join(', ')}</p>}
    </div>
  );
}

function CsvImport({ onImport }: { onImport: (rows: Sel[], cats: string[]) => void }) {
  const [text, setText] = useState('room,category,item,store,qty,unit_price\nPrimary bath,Plumbing,Wall-mount faucet matte black,Any store,2,249\nPrimary bath,Lighting,Vanity light 24in,Hardware store,1,159');
  const [msg, setMsg] = useState('');
  const run = () => {
    const out: Sel[] = []; const bad: number[] = [];
    text.trim().split(/\r?\n/).slice(1).forEach((line, i) => {
      const c = line.split(',').map(v => v.trim());
      const qty = Number(c[4]), unit = Number(c[5]);
      if (c.length < 6 || !c[1] || !c[2] || !isFinite(qty) || !isFinite(unit)) { bad.push(i + 2); return; }
      out.push({ id: uid(), room: c[0] || 'Unassigned', cat: c[1], item: c[2], store: c[3] || 'Any store', qty, unit, status: 'draft' });
    });
    if (out.length) onImport(out, [...new Set(out.map(o => o.cat))]);
    setMsg(`${out.length} imported as drafts${bad.length ? `, skipped line ${bad.join(', ')} (needs 6 columns, numeric qty and price)` : ''}. New categories start with a $0 allowance.`);
  };
  return (
    <div className="card" style={{ padding: 18 }}>
      <div className="note" style={{ marginBottom: 8 }}>Paste a CSV (for example exported from JobTread or a supplier quote). Columns: room, category, item, store, qty, unit_price.</div>
      <textarea className="csv" value={text} onChange={e => setText(e.target.value)} />
      <div className="foot" style={{ padding: '10px 0 0' }}><span className="note">{msg}</span><button className="btn pri" onClick={run}>Import</button></div>
    </div>
  );
}
