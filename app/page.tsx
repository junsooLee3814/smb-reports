import { readFileSync } from 'fs';
import { join } from 'path';
import type { ReportMeta, Verdict } from '@/lib/types';

const VERDICT_STYLE: Record<Verdict, { label: string; color: string; bg: string }> = {
  watch: { label: '🔴 투자 유보', color: '#dc2626', bg: '#fee2e2' },
  hold:  { label: '🟡 추가 검토', color: '#d97706', bg: '#fef3c7' },
  pass:  { label: '🟢 투자 가능', color: '#16a34a', bg: '#dcfce7' },
};

function groupByMonth(reports: ReportMeta[]) {
  const map = new Map<string, ReportMeta[]>();
  for (const r of reports) {
    const month = r.date.slice(0, 7); // YYYY-MM
    if (!map.has(month)) map.set(month, []);
    map.get(month)!.push(r);
  }
  return map;
}

export default function DashboardPage() {
  const raw = readFileSync(join(process.cwd(), 'reports-data', 'index.json'), 'utf-8');
  const { reports }: { reports: ReportMeta[] } = JSON.parse(raw);
  const grouped = groupByMonth(reports);

  return (
    <div style={{ maxWidth: 960, margin: '32px auto', padding: '0 32px 60px' }}>
      {grouped.size === 0 && (
        <div style={{ textAlign: 'center', padding: '80px 20px', color: 'var(--muted)' }}>
          <p style={{ fontSize: 16, marginBottom: 12 }}>아직 보고서가 없습니다.</p>
          <a href="/new/" style={{
            display: 'inline-block', background: 'var(--accent)', color: '#fff',
            padding: '10px 24px', borderRadius: 8, fontWeight: 600,
          }}>첫 보고서 분석하기 →</a>
        </div>
      )}

      {[...grouped.entries()].map(([month, items]) => (
        <section key={month} style={{ marginBottom: 40 }}>
          <div style={{
            fontSize: 11, fontWeight: 700, color: 'var(--muted)',
            letterSpacing: '1.5px', textTransform: 'uppercase',
            marginBottom: 16, paddingBottom: 8,
            borderBottom: '1px solid var(--border)',
          }}>
            {month.replace('-', '년 ')}월
          </div>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 16,
          }}>
            {items.map(r => {
              const v = VERDICT_STYLE[r.verdict] ?? VERDICT_STYLE.watch;
              return (
                <a key={r.slug} href={`/reports/${r.slug}/`} style={{
                  display: 'block', background: 'var(--card)',
                  border: '1px solid var(--border)', borderRadius: 10,
                  padding: 20, textDecoration: 'none', color: 'inherit',
                  transition: 'box-shadow .15s, transform .15s',
                }}>
                  <span style={{
                    display: 'inline-block', fontSize: 10, fontWeight: 700,
                    padding: '2px 8px', borderRadius: 4, marginBottom: 10,
                    background: v.bg, color: v.color,
                  }}>{v.label}</span>
                  <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>
                    {r.company}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>
                    {[r.exchange, r.industry, r.date].filter(Boolean).join(' · ')}
                  </div>
                  <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.6 }}>{r.summary}</div>
                  <div style={{
                    marginTop: 14, paddingTop: 12,
                    borderTop: '1px solid var(--border)',
                    display: 'flex', justifyContent: 'space-between',
                    fontSize: 12, color: 'var(--muted)',
                  }}>
                    <span>{r.basis}</span>
                    <span style={{ color: 'var(--accent)', fontWeight: 600 }}>보고서 열기 →</span>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
