import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'SMB투자파트너스 · 투자분석보고서',
  description: 'SMB투자파트너스 투자검토팀 IC Pre-Memo',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <header style={{
          background: 'linear-gradient(135deg,#1a2f5a 0%,#2d4a8a 100%)',
          color: '#fff', padding: '0 32px',
          display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', height: 56,
        }}>
          <a href="/" style={{ color: '#fff', fontWeight: 700, fontSize: 15, letterSpacing: -0.3 }}>
            SMB투자파트너스 · 투자분석보고서
          </a>
          <a href="/new/" style={{
            background: '#2563eb', color: '#fff',
            padding: '6px 16px', borderRadius: 6,
            fontSize: 13, fontWeight: 600,
          }}>
            + 새 보고서
          </a>
        </header>
        <main>{children}</main>
        <footer style={{
          textAlign: 'center', fontSize: 11,
          color: 'var(--muted)', padding: '20px 32px',
          borderTop: '1px solid var(--border)', marginTop: 40,
        }}>
          SMB투자파트너스 투자검토팀 · 본 보고서는 내부 검토용이며 투자 권유가 아닙니다.
        </footer>
      </body>
    </html>
  );
}
