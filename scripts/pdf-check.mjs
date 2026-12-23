import {readFileSync} from 'node:fs';
import {renderPdf} from '../server/reports/pdf.mjs';

export async function smoke(){
 const font=readFileSync(new URL('../assets/fonts/PretendardVariable.woff2',import.meta.url)).toString('base64');
 const {default:sharp}=await import('sharp');
 const png=(await sharp({create:{width:32,height:16,channels:3,background:'#7652BA'}}).png().toBuffer()).toString('base64');
 const content=`<!doctype html><html lang="ko"><head><meta charset="utf-8">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; font-src data:; img-src data:; style-src 'unsafe-inline'">
 <style>@font-face{font-family:Pretendard;src:url(data:font/woff2;base64,${font})}
 body{font:16px Pretendard} table{table-layout:fixed;width:100%}td{overflow-wrap:anywhere;padding:12px}tr{break-inside:avoid}</style></head>
 <body><h1>체험단 결과 보고서</h1><p><img src="data:image/png;base64,${png}" alt=""> STAMPEE · 스탬피</p><table><thead><tr><th>승인 내용</th><th>진행 비율</th></tr></thead><tbody>
 ${Array.from({length:80},(_,i)=>'<tr><td>검수 완료 '+i+' https://example.test/'+('sample'.repeat(18))+'</td><td><svg width="200" height="16"><rect width="'+(i+1)+'" height="16" fill="#7652BA"/></svg></td></tr>').join('')}
 </tbody></table><p>보고서 끝</p></body></html>`;
 return renderPdf(content);
}
if(import.meta.main){
 if(process.getuid?.()===0)throw Error('Unprivileged user required');
 try{
  const bytes=await smoke();
  if(process.argv.includes('--stdout'))process.stdout.write(bytes);
  else console.log('PDF ready',bytes.length);
 }catch(error){console.error(error.code??'PDF_FAILED');process.exitCode=1}
}
