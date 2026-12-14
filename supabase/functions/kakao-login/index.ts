// B안: 카카오 OAuth를 직접 처리해 "닉네임"만 받고 Supabase 세션을 만들어 주는 Edge Function.
// Supabase Kakao provider가 account_email 을 항상 요청해 KOE205 가 날 때 사용합니다.
//
// 사이트는 먼저 {action:'authorize'} 로 카카오 인증 주소를 받고, 돌아온 code 를 {code} 로 보낸다.
//
// 필요한 Function Secrets (대시보드 Edge Functions > Secrets 에 직접 입력. 저장소에 넣지 마세요):
//   KAKAO_REST_KEY        카카오 REST API 키
//   KAKAO_CLIENT_SECRET   카카오 로그인 클라이언트 시크릿
//   ALLOWED_REDIRECTS     허용할 사이트 주소(쉼표 구분) 예: https://mgskko.github.io/b/,http://localhost:5173/
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 는 Supabase가 자동으로 넣어 줍니다(이 함수 서버 안에서만 사용).
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  try {
    const body = await req.json()
    const { code, redirectUri } = body
    const allowed = (Deno.env.get('ALLOWED_REDIRECTS') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    if (!allowed.includes(redirectUri)) return json({ error: '허용되지 않은 주소입니다.' }, 400)

    // 0) 카카오 인증 주소 만들기 (닉네임만 요청). REST API 키를 사이트 설정에 따로 넣지 않아도 되게 서버에서 만든다
    if (body.action === 'authorize') {
      if (typeof body.state !== 'string' || body.state.length < 16) return json({ error: '잘못된 요청입니다.' }, 400)
      const p = new URLSearchParams({
        client_id: Deno.env.get('KAKAO_REST_KEY')!,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'profile_nickname',
        state: body.state,
      })
      return json({ url: `https://kauth.kakao.com/oauth/authorize?${p}` })
    }
    if (typeof code !== 'string') return json({ error: '잘못된 요청입니다.' }, 400)

    // 1) 인가 코드 → 카카오 토큰
    const tokenRes = await fetch('https://kauth.kakao.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: Deno.env.get('KAKAO_REST_KEY')!,
        client_secret: Deno.env.get('KAKAO_CLIENT_SECRET')!,
        redirect_uri: redirectUri,
        code,
      }),
    })
    const tok = await tokenRes.json()
    if (!tokenRes.ok) return json({ error: `카카오 토큰 오류: ${tok.error_description ?? tok.error}` }, 400)

    // 2) 사용자 정보(회원번호 + 닉네임)
    const meRes = await fetch('https://kapi.kakao.com/v2/user/me', { headers: { Authorization: `Bearer ${tok.access_token}` } })
    const me = await meRes.json()
    if (!meRes.ok || !me.id) return json({ error: '카카오 사용자 정보를 가져오지 못했습니다.' }, 400)
    const kakaoId = String(me.id)
    const nickname: string = me.kakao_account?.profile?.nickname ?? me.properties?.nickname ?? '카카오 사용자'

    // 3) Supabase 사용자 찾기/만들기. 메일은 실제로 보내지 않는 내부용 주소
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const email = `kakao-${kakaoId}@kakao.invalid`
    const created = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: { kakao_id: kakaoId }, // app_metadata 는 사용자가 수정할 수 없음
      user_metadata: { nickname },
    })
    if (created.error && !/already|exists|registered/i.test(created.error.message)) throw created.error

    // 4) 일회용 로그인 토큰 발급 → 브라우저가 verifyOtp 로 세션 생성
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
    if (error) throw error
    if (data.user?.app_metadata?.kakao_id !== kakaoId) return json({ error: '계정 확인에 실패했습니다.' }, 403)
    return json({ token_hash: data.properties.hashed_token })
  } catch (e) {
    return json({ error: (e as Error).message ?? String(e) }, 500)
  }
})
