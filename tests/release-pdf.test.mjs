import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {smoke} from '../scripts/pdf-check.mjs';
import {readFileSync} from 'node:fs';

test('parallel sandboxed Chromium renders multi-page Korean tables, bars and wrapped URLs',async()=>{
 const src=readFileSync('server/reports/pdf.mjs','utf8');
 assert(!src.includes('--no-sandbox'));
 for(const input of await Promise.all([smoke(),smoke()])){
   const text=execFileSync('pdftotext',['-','-'],{input,encoding:'utf8'});
   assert(text.split('\f').length>3);
   for(const s of ['체험단결과보고서','검수완료54','보고서끝','https://example.test/'])assert(text.replace(/\s/g,'').includes(s),s);
   console.log('PDF pages',text.split('\f').length-1,'bytes',input.length);
 }
});
