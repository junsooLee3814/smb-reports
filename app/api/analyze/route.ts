import Anthropic from '@anthropic-ai/sdk';
import { serviceClient } from '@/lib/supabase';
import { commitReport } from '@/lib/github';
import type { DealType, Verdict } from '@/lib/types';

export const runtime  = 'nodejs';
export const maxDuration = 300;

const DEAL_LABELS: Record<DealType, string> = {
  rehab_ma: '재활 M&A', normal_ma: '일반 M&A',
  mbo_lbo: 'MBO/LBO', foreign_capital: '외국자본 유치',
};

function toSlug(name: string) {
  return name
    .replace(/\(주\)|\(株\)/g, '')
    .replace(/[^가-힣a-zA-Z0-9]/g, '-')
    .replace(/-+/g, '-').replace(/^-|-$/g, '')
    .toLowerCase() || 'company';
}

async function downloadFiles(supabase: ReturnType<typeof serviceClient>, paths: string[]): Promise<Array<{ name: string; base64: string; mime: string }>> {
  const results = [];
  for (const path of paths) {
    const { data, error } = await supabase.storage.from('input-files').download(path);
    if (error || !data) continue;
    const buf = Buffer.from(await data.arrayBuffer());
    const ext = path.split('.').pop()?.toLowerCase() ?? '';
    const mime = ext === 'pdf' ? 'application/pdf'
               : ext === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
               : 'text/plain';
    results.push({ name: path.split('/').pop() ?? path, base64: buf.toString('base64'), mime });
  }
  return results;
}

function extractMeta(html: string): { verdict: Verdict; verdictLabel: string; summary: string } {
  const vm = html.match(/<meta\s+name="verdict"\s+content="([^"]+)"/i);
  const sm = html.match(/<meta\s+name="summary"\s+content="([^"]+)"/i);
  const verdict = (vm?.[1] ?? 'watch') as Verdict;
  const labels: Record<Verdict, string> = { watch: '투자 유보', hold: '추가 검토', pass: '투자 가능' };
  return {
    verdict,
    verdictLabel: labels[verdict] ?? '투자 유보',
    summary: sm?.[1] ?? '',
  };
}

export async function POST(req: Request) {
  const { companyName, dealType, industry, storagePaths } = await req.json() as {
    companyName: string; dealType: DealType; industry: string; storagePaths: string[];
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (type: string, data: Record<string, string>) =>
        ctrl.enqueue(encoder.encode(`data: ${JSON.stringify({ type, ...data })}\n\n`));

      try {
        // 1. 파일 다운로드
        const supabase = serviceClient();
        let fileBlocks: Anthropic.Messages.MessageParam['content'] = [];

        if (storagePaths.length > 0) {
          send('log', { msg: '📥 파일 읽는 중...' });
          const files = await downloadFiles(supabase, storagePaths);
          fileBlocks = files.map(f => ({
            type: 'document' as const,
            source: { type: 'base64' as const, media_type: f.mime as 'application/pdf', data: f.base64 },
            title: f.name,
          }));
          send('log', { msg: `✅ ${files.length}개 파일 로드 완료` });
        }

        // 2. Claude API 호출
        send('log', { msg: '🤖 AI 분석 중 (1-2분 소요)...' });
        const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

        const systemPrompt = `당신은 SMB투자파트너스 투자검토팀의 시니어 M&A 애널리스트입니다.
제공된 자료를 바탕으로 투자분석보고서(IC Pre-Memo)를 완전한 HTML 문서로 작성하세요.

필수 규칙:
1. 완전한 HTML (<!DOCTYPE html> ~ </html>) 형식으로만 출력
2. <meta name="verdict" content="watch|hold|pass"> 태그 반드시 포함
3. <meta name="summary" content="한 문장 요약"> 태그 반드시 포함
4. 내장 CSS: --primary:#1a2f5a --accent:#2563eb 컬러 시스템 사용
5. 다음 섹션 포함: 투자의견 요약, 회사개요, 사업분석, 재무분석, 위험요소, 결론
6. 모든 내용은 한국어로 작성
7. verdict 기준: pass=투자가능, hold=추가검토필요, watch=투자유보`;

        const userContent: Anthropic.Messages.MessageParam['content'] = [
          ...fileBlocks,
          {
            type: 'text',
            text: `회사명: ${companyName}
거래유형: ${DEAL_LABELS[dealType] ?? dealType}
업종: ${industry || '미입력'}

위 자료를 분석하여 ${companyName}에 대한 투자분석보고서를 작성해주세요.
재무 수치, 사업 현황, 위험요소를 구체적으로 분석하고, 명확한 투자의견을 제시해주세요.`,
          },
        ];

        const response = await anthropic.messages.create({
          model: process.env.ANTHROPIC_MODEL ?? 'claude-opus-4-8',
          max_tokens: 16000,
          system: systemPrompt,
          messages: [{ role: 'user', content: userContent }],
        });

        const htmlContent = response.content
          .filter(b => b.type === 'text')
          .map(b => (b as { type: 'text'; text: string }).text)
          .join('');

        if (!htmlContent.includes('<!DOCTYPE')) {
          throw new Error('Claude가 올바른 HTML을 생성하지 못했습니다. 다시 시도해주세요.');
        }

        send('log', { msg: '✅ AI 분석 완료' });

        // 3. 메타 추출
        const { verdict, verdictLabel, summary } = extractMeta(htmlContent);
        const yyyymm = new Date().toISOString().slice(0, 7);
        const slug = `${yyyymm}/${toSlug(companyName)}`;

        // 4. GitHub 커밋
        send('log', { msg: '📦 GitHub에 저장 중...' });
        await commitReport({
          slug,
          htmlContent,
          meta: {
            slug,
            company: companyName,
            industry: industry || '',
            date: new Date().toISOString().slice(0, 10),
            verdict,
            verdictLabel,
            summary: summary || `${companyName} 투자분석 보고서`,
            basis: DEAL_LABELS[dealType] ?? dealType,
          },
        });

        send('log', { msg: '✅ GitHub 커밋 완료 — Vercel 배포 시작 (약 30초)' });
        send('done', { url: `/reports/${slug}/`, slug });

      } catch (err) {
        send('error', { msg: err instanceof Error ? err.message : String(err) });
      } finally {
        ctrl.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
