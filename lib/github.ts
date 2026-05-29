const OWNER = 'junsooLee3814';
const REPO  = 'smb-reports';
const API   = 'https://api.github.com';

function headers() {
  return {
    Authorization: `token ${process.env.GITHUB_TOKEN}`,
    'Content-Type': 'application/json',
    Accept: 'application/vnd.github.v3+json',
  };
}

async function getRef(): Promise<{ sha: string; treeSha: string }> {
  const r = await fetch(`${API}/repos/${OWNER}/${REPO}/git/ref/heads/master`, { headers: headers() });
  const d = await r.json();
  const commitSha = d.object.sha;
  const c = await fetch(`${API}/repos/${OWNER}/${REPO}/git/commits/${commitSha}`, { headers: headers() });
  const cd = await c.json();
  return { sha: commitSha, treeSha: cd.tree.sha };
}

async function createBlob(content: string): Promise<string> {
  const r = await fetch(`${API}/repos/${OWNER}/${REPO}/git/blobs`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ content, encoding: 'utf-8' }),
  });
  const d = await r.json();
  return d.sha;
}

async function createTree(baseTreeSha: string, files: { path: string; sha: string }[]): Promise<string> {
  const r = await fetch(`${API}/repos/${OWNER}/${REPO}/git/trees`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: files.map(f => ({ path: f.path, mode: '100644', type: 'blob', sha: f.sha })),
    }),
  });
  const d = await r.json();
  return d.sha;
}

async function createCommit(message: string, treeSha: string, parentSha: string): Promise<string> {
  const r = await fetch(`${API}/repos/${OWNER}/${REPO}/git/commits`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ message, tree: treeSha, parents: [parentSha] }),
  });
  const d = await r.json();
  return d.sha;
}

async function updateRef(commitSha: string) {
  await fetch(`${API}/repos/${OWNER}/${REPO}/git/refs/heads/master`, {
    method: 'PATCH',
    headers: headers(),
    body: JSON.stringify({ sha: commitSha }),
  });
}

async function getFileContent(path: string): Promise<{ content: string; sha: string } | null> {
  const r = await fetch(`${API}/repos/${OWNER}/${REPO}/contents/${path}`, { headers: headers() });
  if (!r.ok) return null;
  const d = await r.json();
  return { content: Buffer.from(d.content, 'base64').toString('utf-8'), sha: d.sha };
}

export interface CommitReportOptions {
  slug: string;
  htmlContent: string;
  meta: import('./types').ReportMeta;
}

export async function commitReport({ slug, htmlContent, meta }: CommitReportOptions) {
  const { sha: parentSha, treeSha: baseTreeSha } = await getRef();

  // 기존 index.json 읽기
  const indexFile = await getFileContent('reports-data/index.json');
  const indexData = indexFile ? JSON.parse(indexFile.content) : { reports: [] };

  // 중복 제거 후 새 항목 맨 앞에 추가
  indexData.reports = [meta, ...indexData.reports.filter((r: { slug: string }) => r.slug !== meta.slug)];

  const [htmlSha, indexSha] = await Promise.all([
    createBlob(htmlContent),
    createBlob(JSON.stringify(indexData, null, 2)),
  ]);

  const newTreeSha = await createTree(baseTreeSha, [
    { path: `public/reports/${slug}/index.html`, sha: htmlSha },
    { path: 'reports-data/index.json', sha: indexSha },
  ]);

  const commitSha = await createCommit(
    `feat: ${meta.company} 투자분석보고서 추가 (${meta.date})`,
    newTreeSha,
    parentSha,
  );

  await updateRef(commitSha);
}
