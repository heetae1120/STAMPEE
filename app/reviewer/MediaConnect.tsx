import {useId, useState} from 'react';
import {Panel, Status} from '../components/system';
import {normalizeMedia, type MediaType, type MediaLink} from '../data/creator-media';
import {api, channels, LocalError} from '../phase02/model';
import type {ReviewerProfile} from './model';

const media = ['blog','instagram','youtube'] as const;
const format = {
  blog:'아이디 또는 블로그 주소',
  instagram:'@아이디 또는 프로필 주소',
  youtube:'@핸들 또는 채널 주소'
};
const example = {blog:'my_blog',instagram:'@my.daily',youtube:'@나의채널'};
type LinkInfo = ReviewerProfile['links'][number];

function ChannelRow({type,current,pending,save}:{
  type:MediaType;current?:LinkInfo;pending:boolean;save:(link:MediaLink|null)=>Promise<void>;
}){
  const inputId=useId();
  const label=channels[type];
  const link=current&&normalizeMedia(type,current.url);
  const [mode,setMode]=useState<'show'|'change'|'remove'>(current?'show':'change');
  const [value,setValue]=useState('');
  const [error,setError]=useState('');
  const [conflict,setConflict]=useState(false);
  const preview=normalizeMedia(type,value);
  const ariaName=label+(current?' '+(link?.name??current.name):'');
  const edit=(action:typeof mode)=>{
    setMode(action);setValue('');setError('');setConflict(false);
  };
  async function submit(){
    if(pending||conflict)return;
    if(mode==='change'&&!preview){
      setError('게시물 주소는 쓸 수 없어요. '+format[type]+'를 입력해 주세요. 예) '+example[type]);
      return;
    }
    if(preview?.url===link?.url&&mode==='change'){
      setError('이미 연결한 주소예요.');
      return;
    }
    setError('');
    try {
      await save(mode==='remove'?null:preview);
    } catch(err) {
      if(err instanceof LocalError&&err.code==='PROFILE_CHANGED')setConflict(true);
      setError(err instanceof LocalError?err.message:'저장 결과를 확인할 수 없어요. 새로고침 후 연결 상태를 확인해 주세요.');
    }
  }
  return <div className="rv-media-row">
    <div className="rv-media-name">
      <strong>{label}</strong>
      {current&&<Status tone={link?'ok':'warn'}>{link?'주소 등록됨':'주소 확인 필요'}</Status>}
    </div>
    {mode==='show'&&current?<div className="rv-media-line">
      {link?<a className="rv-media-target" href={link.url} target="_blank" rel="noopener noreferrer">
        {link.name} ↗<span className="sr-only"> {label} 열기 (새 창)</span>
      </a>:<span className="rv-media-target">{current.name}</span>}
      <button type="button" className="btn btn-sm" disabled={pending} aria-label={ariaName+' 변경'} onClick={()=>edit('change')}>변경</button>
      <button type="button" className="btn btn-sm btn-ghost" disabled={pending} aria-label={ariaName+' 연결 해제'} onClick={()=>edit('remove')}>해제</button>
    </div>:<form onSubmit={event=>{event.preventDefault();void submit()}}>
      {current&&<p className="rv-media-warning" id={inputId+'-warning'}>
        {link?.name??current.name}의 주소를 {mode==='remove'?'해제':'변경'}하면 이 채널의 프리미어 자격은 다시 심사받아야 해요.
      </p>}
      <div className="rv-media-line">
        {mode==='change'&&<input type="text" value={value} maxLength={1500} placeholder={format[type]} autoComplete="off" autoCapitalize="none" spellCheck={false}
          aria-label={label+' '+format[type]} disabled={pending||conflict} aria-invalid={!!error}
          aria-describedby={error?inputId+'-error':current?inputId+'-warning':undefined}
          onChange={e=>{setValue(e.target.value);setError('')}}/>}
        <button type="submit" disabled={pending||conflict} className="btn btn-sm"
          aria-label={ariaName+(mode==='remove'?' 해제 확인':current?' 변경 저장':' 연결')}>
          {mode==='remove'?'해제 확인':current?'변경 저장':'연결'}
        </button>
        {current&&<button type="button" className="btn btn-sm btn-ghost" disabled={pending} onClick={()=>edit('show')}>취소</button>}
      </div>
      {preview&&mode==='change'&&<a className="rv-media-preview" target="_blank" rel="noopener noreferrer" href={preview.url}>
        {decodeURI(preview.url)} ↗<span className="sr-only"> (새 창)</span>
      </a>}
      {error&&<p className="rv-media-error" role="alert" id={inputId+'-error'}>{error}</p>}
      {conflict&&<button type="button" className="btn btn-sm" onClick={()=>location.reload()}>최신 프로필 불러오기</button>}
    </form>}
  </div>;
}

export default function MediaConnect({profile,refresh}:{profile:ReviewerProfile;refresh:()=>void}){
  // A second save before dashboard refresh must use the revision returned by the first PATCH.
  const [saved,setSaved]=useState<{base:ReviewerProfile;data:ReviewerProfile}>();
  const [pending,setPending]=useState(false);
  const [status,setStatus]=useState('');
  const latest=saved&&saved.base===profile?saved.data:profile;
  async function save(type:MediaType,index:number,next:MediaLink|null){
    const links=latest.links.slice();
    if(next){
      if(links.some((v,i)=>i!==index&&(v.url===next.url||normalizeMedia(v.type,v.url)?.url===next.url)))
        throw new LocalError(422,'다른 칸에 이미 등록한 주소예요.',{});
      if(index<0&&links.length>=8)throw new LocalError(422,'프로필에는 채널을 최대 8개까지 등록할 수 있어요.',{});
      if(index<0)links.push(next);else links[index]=next;
    } else {
      if(index<0)return;
      links.splice(index,1);
    }
    setPending(true);setStatus('');
    try {
      const {revision,nickname,avatar,bio,region,categories,kinds,channels:preferred,weekdays,share}=latest;
      const result=await api<ReviewerProfile>('/reviewer/profile',
        {revision,nickname,avatar,bio,region,categories,kinds,channels:preferred,weekdays,share,links},'PATCH');
      setSaved({base:profile,data:{...latest,...result}});
      setStatus(channels[type]+(next?' 주소를 저장했어요.':' 연결을 해제했어요.'));
      refresh();
    } finally {setPending(false)}
  }
  return <Panel title="미디어 연결" className="rv-media" id="media">
    <p className="rv-help">아이디나 주소를 등록하면 체험단 신청 때 바로 선택할 수 있어요. 계정 로그인이나 소유권 인증은 진행하지 않아요.</p>
    <div aria-busy={pending}>
      {media.map(type=>{
        const indexes=latest.links.flatMap((link,index)=>link.type===type?[index]:[]);
        return (indexes.length?indexes:[-1]).map(index=><ChannelRow
          key={type+':'+(latest.links[index]?.url??'')} type={type} current={latest.links[index]}
          pending={pending} save={next=>save(type,index,next)}/>);
      })}
    </div>
    <p role="status" className="rv-help">{pending?'저장 중…':status}</p>
  </Panel>;
}
