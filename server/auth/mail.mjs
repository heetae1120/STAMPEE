const messages={
  receipt:['이메일 인증 테스트','키츠노드가 요청한 STAMPEE 발신 테스트입니다. 시험 서버에서 수신 확인 버튼을 눌러 주세요. 회원가입이나 비밀번호 입력은 필요하지 않습니다.','테스트 메일 확인하기',30],
  verify:['회원가입 이메일 인증','가입할 때 사용한 이메일과 비밀번호를 입력하면 가입이 완료돼요.','이메일 인증하기',30],
  reset:['비밀번호 재설정','이메일을 확인하고 새 비밀번호를 설정해 주세요. 모든 기기에서 로그아웃돼요.','새 비밀번호 설정',15],
  change:['새 이메일 인증','기존 계정에 로그인한 뒤 현재 비밀번호로 변경을 확인해 주세요.','이메일 변경 확인',30],
  admin:['운영자 초대','이름과 비밀번호를 설정하고 운영자 로그인에서 인증 앱을 등록해 주세요.','초대 수락하기',1440],
  team:['브랜드 담당자 초대','초대받은 이메일로 브랜드 가입과 로그인을 마친 뒤 이 링크를 다시 열어 주세요.','브랜드에 합류하기',1440]
};
const escape=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function authMessage(template,link,canReply=false){
  const [title,intro,button,minutes]=messages[template];
  const time=minutes===1440?'24시간':minutes+'분';
  const expiry=`발급 후 ${time} 동안 한 번만 사용할 수 있어요. 메일을 다시 요청했다면 가장 최근 링크를 열어 주세요.`;
  const note='직접 요청하거나 예상한 메일이 아니라면 링크를 열지 마세요. 이 메일은 다른 사람에게 전달하지 마세요.'+
    ((canReply||template==='receipt')?' 문의하실 때는 답장에 포함된 원문과 인증 링크를 삭제해 주세요.':'');
  return {subject:'[STAMPEE] '+title,text:[title,intro,button,link,expiry,note].join('\n\n'),
    html:`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#f9f8ee;color:#111510;font:16px/1.65 Arial,'Apple SD Gothic Neo',sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px">
<table role="presentation" width="100%" style="max-width:520px;background:#fffef6;border:1px solid #111510" cellpadding="0" cellspacing="0">
<tr><td style="background:#ffdc39;border-bottom:1px solid #111510;padding:16px 24px;font-size:21px;font-weight:900">STAMPEE™</td></tr>
<tr><td style="padding:24px;word-break:keep-all"><h1 style="font-size:21px;margin:0">${title}</h1>
<p>${intro}</p><a href="${escape(link)}" style="display:inline-block;background:#1e41d6;color:#fffef6;font-weight:bold;padding:12px 16px;text-decoration:none">${button} →</a>
<p style="font-size:14px">${expiry}</p><p style="font-size:13px;color:#444b46;margin-bottom:0">${note}</p></td></tr>
</table></td></tr></table></body></html>`};
}
