import { serviceClient } from '@/lib/supabase';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const { fileName, fileType } = await req.json();
  const supabase = serviceClient();
  const yyyymm = new Date().toISOString().slice(0, 7).replace('-', '');
  const path = `uploads/${yyyymm}/${Date.now()}-${fileName}`;

  const { data, error } = await supabase.storage
    .from('input-files')
    .createSignedUploadUrl(path);

  if (error || !data) {
    return Response.json({ error: error?.message ?? 'upload url failed' }, { status: 500 });
  }

  return Response.json({ signedUrl: data.signedUrl, path });
}
