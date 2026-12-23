import {randomBytes} from 'node:crypto';

// No application shell, session, analytics or external assets. Mail scanners
// may follow GET links, so only an explicit button press consumes the proof.
export function probePage(res){
  const nonce=randomBytes(24).toString('base64');
  res.writeHead(200,{
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'no-store',
    'Referrer-Policy':'no-referrer',
    'X-Robots-Tag':'noindex, nofollow',
    'X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':`default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src 'self'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'`
  });
  res.end(`<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>이메일 수신 테스트 · STAMPEE</title>
<script nonce="${nonce}">
(()=>{
  let token=/^#verify=([a-f0-9]{64})$/.exec(location.hash)?.[1];
  history.replaceState(null,'',location.pathname);
  document.addEventListener('DOMContentLoaded',()=>{
    const button=document.getElementById('confirm'),status=document.getElementById('status');
    const title=document.getElementById('title'),home=document.getElementById('home');
    function finish(state,heading,text){
      token=null;
      title.textContent=heading;
      status.dataset.state=state;
      status.textContent=text;
      button.hidden=true;
      home.hidden=false;
    }
    if(!token)return finish('invalid','인증 링크를 확인해 주세요','메일에 있는 버튼을 눌러 이 화면을 다시 열어 주세요.');
    button.disabled=false;
    button.addEventListener('click',async()=>{
      if(button.disabled||!token)return;
      button.disabled=true;
      status.textContent='수신 여부를 확인하고 있어요.';
      try{
        const response=await fetch('/api/v1/mail-check',{
          method:'POST',credentials:'omit',mode:'same-origin',redirect:'error',cache:'no-store',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),signal:AbortSignal.timeout(12000)
        });
        if(response.status===410)return finish('expired','사용할 수 없는 링크예요','이미 사용했거나 유효 시간이 지난 링크예요.');
        if(response.status===200&&(await response.json())?.data?.confirmed===true){
          return finish('confirmed','메일 수신을 확인했어요','STAMPEE 인증 메일 수신 테스트가 끝났어요. 이 창을 닫으셔도 됩니다.');
        }
      }catch{}
      status.textContent='결과를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.';
      button.textContent='다시 확인하기';
      button.disabled=false;
    });
  },{once:true});
})();
</script>
<style nonce="${nonce}">
:root{--cream:#f9f8ee;--ivory:#fffef6;--butter:#ffdc39;--ink:#111510;--ink-2:#444b46;--grape:#1e41d6;--grape-d:#162b94;--line:#c8cabe}
*{box-sizing:border-box}
body{margin:0;padding:16px;background:var(--cream);color:var(--ink);font:16px/1.65 Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;word-break:keep-all;overflow-wrap:anywhere;display:grid;place-items:center;min-height:100vh;min-height:100svh}
main{width:min(100%,464px);background:var(--ivory);border:1px solid var(--ink);border-radius:6px}
header{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:16px 24px;background:var(--butter);border-bottom:1px solid var(--ink);border-radius:6px 6px 0 0;font-size:13px;font-weight:750}
strong{font:900 21px/1.25 "Archivo Black",Arial,sans-serif;letter-spacing:-.04em}
section{padding:24px}
h1{font-size:clamp(1.5rem,6vw,2rem);font-weight:750;line-height:1.25;letter-spacing:-.035em;margin:0}
p{margin:16px 0 24px;color:var(--ink-2)}
.btn{display:block;width:100%;text-align:center;text-decoration:none;border:0;border-radius:4px;padding:12px 16px;font:inherit;font-weight:750;cursor:pointer}
.btn-primary{color:var(--ivory);background:var(--grape)}
.btn-primary:hover,.btn-primary:disabled{background:var(--grape-d)}
.btn:focus-visible{outline:3px solid var(--grape);outline-offset:4px}
footer{margin-top:24px;padding-top:16px;border-top:1px dashed var(--line);font-size:14px;color:var(--ink-2)}
[hidden]{display:none}
</style></head><body>
<main><header><strong>STAMPEE</strong> 이메일 수신 테스트</header>
<section><h1 id="title">인증 메일을 받으셨나요?</h1>
<p role="status" id="status">직접 요청한 테스트라면 아래 버튼을 눌러 수신을 확인해 주세요.</p>
<button class="btn btn-primary" id="confirm" type="button" disabled>메일 수신 확인하기</button>
<a class="btn btn-primary" id="home" href="https://stampee.co.kr/" rel="noreferrer" hidden>STAMPEE 홈으로</a>
<noscript>자바스크립트를 켠 뒤 메일에서 링크를 다시 열어 주세요.</noscript>
<footer>수신 여부만 확인해요. 회원가입이나 계정 변경은 이루어지지 않아요.</footer>
</section></main></body></html>`);
}
