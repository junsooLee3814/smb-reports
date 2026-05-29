'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { DealType } from '@/lib/types';

const DEAL_TYPES: { value: DealType; label: string }[] = [
  { value: 'rehab_ma',       label: '재활 M&A' },
  { value: 'normal_ma',      label: '일반 M&A' },
  { value: 'mbo_lbo',        label: 'MBO / LBO' },
  { value: 'foreign_capital',label: '외국자본 유치' },
];

type Status = 'idle' | 'uploading' | 'analyzing' | 'done' | 'error';

export default function NewReportPage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [files, setFiles]       = useState<File[]>([]);
  const [company, setCompany]   = useState('');
  const [dealType, setDealType] = useState<DealType>('normal_ma');
  const [industry, setIndustry] = useState('');
  const [status, setStatus]     = useState<Status>('idle');
  const [logs, setLogs]         = useState<string[]>([]);
  const [reportUrl, setReportUrl] = useState('');

  const addLog = (msg: string) => setLogs(prev => [...prev, msg]);

  function onDrop(e: React.DragEvent) {
    e.preventDefault(); setDragging(false);
    const dropped = Array.from(e.dataTransfer.files).filter(f =>
      /\.(pdf|xlsx|docx|txt|md)$/i.test(f.name)
    );
    setFiles(prev => [...prev, ...dropped]);
  }

  async function uploadFile(file: File): Promise<string> {
    const res = await fetch('/api/upload-url/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: file.name, fileType: file.type }),
    });
    const { signedUrl, path } = await res.json();
    await fetch(signedUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
    return path;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!company.trim()) return;
    setStatus('uploading'); setLogs([]); setReportUrl('');

    // 1. 파일 업로드
    const storagePaths: string[] = [];
    for (const file of files) {
      addLog(`📤 ${file.name} 업로드 중...`);
      try {
        const path = await uploadFile(file);
        storagePaths.push(path);
        addLog(`✅ ${file.name} 업로드 완료`);
      } catch {
        addLog(`⚠️  ${file.name} 업로드 실패 (건너뜀)`);
      }
    }

    // 2. 분석 시작 (SSE)
    setStatus('analyzing');
    addLog('🤖 Claude 분석 시작...');

    const resp = await fetch('/api/analyze/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyName: company, dealType, industry, storagePaths }),
    });

    const reader = resp.body!.getReader();
    const decoder = new TextDecoder();
    let buf = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        try {
          const ev = JSON.parse(line.slice(5));
          if (ev.type === 'log')  { addLog(ev.msg); }
          if (ev.type === 'done') {
            setReportUrl(ev.url);
            setStatus('done');
            addLog(`🎉 완료! 보고서가 생성되었습니다.`);
          }
          if (ev.type === 'error') { addLog(`❌ ${ev.msg}`); setStatus('error'); }
        } catch {}
      }
    }
  }

  const busy = status === 'uploading' || status === 'analyzing';

  return (
    <div style={{ maxWidth: 680, margin: '40px auto', padding: '0 24px 60px' }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--primary)', marginBottom: 6 }}>
        새 투자분석 보고서
      </h1>
      <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 32 }}>
        자료를 업로드하면 Claude AI가 IC Pre-Memo를 자동 생성합니다.
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* 회사명 */}
        <div>
          <label style={labelStyle}>회사명 *</label>
          <input
            value={company} onChange={e => setCompany(e.target.value)}
            placeholder="예) 케이에스인더스트리(주)"
            required disabled={busy}
            style={inputStyle}
          />
        </div>

        {/* 거래유형 */}
        <div>
          <label style={labelStyle}>거래유형 *</label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {DEAL_TYPES.map(d => (
              <label key={d.value} style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 14px', borderRadius: 8, cursor: 'pointer',
                border: `2px solid ${dealType === d.value ? 'var(--accent)' : 'var(--border)'}`,
                background: dealType === d.value ? '#eff6ff' : 'var(--card)',
                fontSize: 13, fontWeight: dealType === d.value ? 600 : 400,
              }}>
                <input type="radio" name="dealType" value={d.value}
                  checked={dealType === d.value}
                  onChange={() => setDealType(d.value)}
                  disabled={busy}
                  style={{ display: 'none' }}
                />
                {d.label}
              </label>
            ))}
          </div>
        </div>

        {/* 업종 */}
        <div>
          <label style={labelStyle}>업종</label>
          <input
            value={industry} onChange={e => setIndustry(e.target.value)}
            placeholder="예) 선박용 크레인 제조"
            disabled={busy}
            style={inputStyle}
          />
        </div>

        {/* 파일 업로드 */}
        <div>
          <label style={labelStyle}>자료 첨부 <span style={{ color: 'var(--muted)', fontWeight: 400 }}>(PDF, xlsx, docx, txt, md)</span></label>
          <div
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => fileRef.current?.click()}
            style={{
              border: `2px dashed ${dragging ? 'var(--accent)' : 'var(--border)'}`,
              borderRadius: 10, padding: '28px 20px',
              textAlign: 'center', cursor: 'pointer',
              background: dragging ? '#eff6ff' : 'var(--card)',
              transition: 'all .15s',
            }}
          >
            <div style={{ fontSize: 28, marginBottom: 8 }}>📄</div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>
              파일을 여기에 드래그하거나 클릭하여 선택
            </div>
            <input ref={fileRef} type="file" multiple accept=".pdf,.xlsx,.docx,.txt,.md"
              style={{ display: 'none' }}
              onChange={e => {
                const f = Array.from(e.target.files ?? []);
                setFiles(prev => [...prev, ...f]);
              }}
            />
          </div>

          {files.length > 0 && (
            <ul style={{ marginTop: 10, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {files.map((f, i) => (
                <li key={i} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  background: 'var(--card)', border: '1px solid var(--border)',
                  borderRadius: 6, padding: '6px 12px', fontSize: 13,
                }}>
                  <span>📎 {f.name} <span style={{ color: 'var(--muted)' }}>({(f.size / 1024).toFixed(0)} KB)</span></span>
                  {!busy && (
                    <button type="button" onClick={() => setFiles(prev => prev.filter((_, j) => j !== i))}
                      style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: 16, padding: '0 4px' }}>
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 제출 버튼 */}
        <button type="submit" disabled={busy || !company.trim()} style={{
          background: busy ? '#93c5fd' : 'var(--accent)',
          color: '#fff', border: 'none', borderRadius: 8,
          padding: '13px 24px', fontSize: 15, fontWeight: 700,
          transition: 'background .15s',
        }}>
          {busy ? '분석 중...' : '🚀 분석 시작'}
        </button>
      </form>

      {/* 로그 */}
      {logs.length > 0 && (
        <div style={{
          marginTop: 28, background: '#0f172a', borderRadius: 10,
          padding: '16px 20px', maxHeight: 280, overflowY: 'auto',
        }}>
          {logs.map((log, i) => (
            <div key={i} style={{ color: '#94a3b8', fontSize: 12, fontFamily: 'monospace', lineHeight: 1.8 }}>
              {log}
            </div>
          ))}
          {busy && <div style={{ color: '#38bdf8', fontSize: 12, fontFamily: 'monospace', animation: 'pulse 1s infinite' }}>▌</div>}
        </div>
      )}

      {/* 완료 */}
      {status === 'done' && reportUrl && (
        <div style={{
          marginTop: 20, background: '#f0fdf4', border: '1px solid #86efac',
          borderRadius: 10, padding: 20, textAlign: 'center',
        }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>🎉</div>
          <div style={{ fontWeight: 700, color: '#16a34a', marginBottom: 12 }}>보고서 생성 완료!</div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href={reportUrl} target="_blank" style={{
              background: 'var(--accent)', color: '#fff',
              padding: '10px 20px', borderRadius: 8, fontWeight: 600, fontSize: 14,
            }}>보고서 열기 →</a>
            <button onClick={() => router.push('/')} style={{
              background: 'none', border: '1px solid var(--border)',
              padding: '10px 20px', borderRadius: 8, fontSize: 14,
            }}>대시보드로</button>
          </div>
        </div>
      )}
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 13, fontWeight: 600,
  color: 'var(--text)', marginBottom: 8,
};
const inputStyle: React.CSSProperties = {
  width: '100%', padding: '10px 14px', fontSize: 14,
  border: '1px solid var(--border)', borderRadius: 8,
  background: 'var(--card)', color: 'var(--text)', outline: 'none',
};
