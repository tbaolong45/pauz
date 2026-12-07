// Cấp cho extension một phiên đăng nhập RIÊNG của đúng người đang đăng nhập web (quyết định 66: không dùng chung refresh token).
// Web gọi hàm này bằng JWT của mình -> nhận token_hash dùng một lần -> chuyển cho extension qua app-bridge
// -> extension đổi lấy phiên mới bằng POST /auth/v1/verify. generateLink của admin không gửi email.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const { data: { user } } = await admin.auth.getUser(jwt);
    if (!user?.email) return json({ error: 'unauthorized' }, 401);
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
    if (error) { console.error('generateLink', error.message); return json({ error: 'link_failed' }, 500); }
    return json({ token_hash: data.properties.hashed_token });
  } catch (e) {
    console.error('ext-session', e);
    return json({ error: 'server_error' }, 500);  // vẫn kèm CORS để web đọc được lỗi
  }
});
