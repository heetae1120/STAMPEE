import AdminBusiness from '../business/AdminBusiness';
import AdminConsole,{sectionFor} from '../admin/Console';
import {consolePages} from '../admin/pages';
import { BannerList, usePublishedBanners } from '../admin/Published';
import {useContext,useEffect,useState} from 'react';
import { AuthNav } from '../auth/navigation';
import {Link,useLocation} from '../router';
import PremierExplore from '../reviewer/PremierExplore';
import ReviewerWorkspace from '../reviewer/Workspace';
import AdminReviewer from '../reviewer/AdminReviewer';
import {Recommendations} from '../reviewer/Discovery';
import {type SavedCampaign} from '../reviewer/model';
import {ActionForm,LocalNav} from './forms';
import {VisitDetail,useVisits,previewEnabled} from './VisitPreview';
import {CampaignDetails,CampaignFilters,CampaignResults} from './Browse';
import {AdminOverview,ManagerDetail,ManagerList} from './Manage';
import {api,LocalError,type Actor,type Campaign,type Overview,type Meta,type Management,type Report} from './model';

function useRemote<T>(url:string,revision:number) {
 const [state,setState]=useState<{key:string;data?:T;error?:Error}>({key:''});
 useEffect(()=>{
   if(!url)return;
   const controller=new AbortController();
   api<T>(url,undefined,'GET',controller.signal).then(data=>setState({key:url,data}),error=>{
    if(!controller.signal.aborted)setState({key:url,error});
   });
   return ()=>controller.abort();
 },[url,revision]);
 return state.key===url?state:{key:url};
}
function ErrorMessage({error}:{error?:Error}){
 return error?<p role="alert">{error instanceof LocalError?error.message:'개발 서버와 연결할 수 없어요.'}</p>:null;
}
export default function Operations(){
 const {path,query}=useLocation();
 const [rev,setRev]=useState(0);
 const refresh=()=>setRev(n=>n+1);
 // Public campaign pages also render for guests. Wait for the gate before reading private data.
 const session=useContext(AuthNav);
 const identity=useRemote<Actor>(!__HOSTED__||session?.role?'/me':'',rev);
 const actor=identity.data;
 const premier=path==='/experiences'&&query.get('view')==='premier';
 const browse=path==='/experiences'&&!premier, detail=path.startsWith('/experiences/');
 const adminPath=path==='/admin'||path.startsWith('/admin/');
 const admin=adminPath&&actor?.role==='admin';
 const campaignsView=admin&&sectionFor(path,query)==='/admin/campaigns';
 const reviewerPath=path.startsWith('/my')||path==='/rewards'||path.startsWith('/rewards/');
 const my=reviewerPath&&actor?.role==='reviewer';
 const id=query.get('campaign');
 const filters=new URLSearchParams(query);filters.delete('view');
 const visitDetail=browse&&previewEnabled&&query.has('visit');
 if(browse&&previewEnabled)for(const key of ['visit','reviews','visitPage'])filters.delete(key);
 const recommended=query.get('view')==='recommended'&&actor?.role==='reviewer';
 if(query.get('view')==='map')filters.set('kind','visit');
 const selectors=new URLSearchParams(query);selectors.delete('campaign');
 const preview=useVisits(browse&&(!recommended||visitDetail));
 const campaigns=useRemote<Campaign[]>(browse&&!recommended&&!visitDetail?'/campaigns?'+filters:'',rev);
 const banners=usePublishedBanners(browse&&!visitDetail?(actor?.role==='business'?'business':'reviewer'):'');
 const campaign=useRemote<Campaign>(detail?'/campaigns/'+path.split('/').pop():'',rev);
 const accounts=useRemote<Actor[]>(!__HOSTED__ && (path==='/campaign-ops'||path==='/login')?'/dev/identities':'',rev);
 const adminAccounts=useRemote<(Actor&{adminRole:string})[]>(!__HOSTED__ && (path==='/campaign-ops'||path==='/login')?'/dev/admin-identities':'',rev);
 const meta=useRemote<Meta>(campaignsView?'/meta':'',rev);
 const manage=useRemote<Campaign[]>(campaignsView&&!id?'/manage/campaigns':'',rev);
 const managed=useRemote<Management>(campaignsView&&id?'/business/campaigns/'+id+'?'+selectors:'',rev);
 const result=useRemote<Report>(campaignsView&&id?'/manage/campaigns/'+id+'/report':'',rev);
 const overview=useRemote<Overview>(campaignsView&&!id?'/admin/overview':'',rev);
 const saved=useRemote<SavedCampaign[]>(actor?.role==='reviewer'&&(browse||detail||premier)?'/reviewer/bookmarks':'',rev);
 // Unknown until the saved list arrives: a button shown earlier would read “찜하기” for an item that is already saved (Phase 08).
 const bookmarks=actor?.role==='reviewer'&&saved.data?new Set(saved.data.map(item=>item.id)):undefined;
 const change=async(url:string,body:unknown,method?:string)=>{await api(url,body,method);refresh();};
 const error=[campaigns,campaign,accounts,meta,manage,managed,result,overview,saved].find(resource=>resource.error)?.error;
 return <div className="wrap p2">
   <LocalNav actor={actor}/>
   <ErrorMessage error={error}/>
   {__HOSTED__ && !document.querySelector('meta[name="stampy-auth"]') && (path==='/login'||adminPath||reviewerPath) && !actor && <p>로그인 서비스 준비 중이에요.</p>}
   {!__HOSTED__&&accounts.key&&accounts.data&&<section><h1 className="h1">개발 계정 선택</h1>
    {actor&&<p>현재 계정: {actor.nickname}</p>}
    <div className="p2-grid">{accounts.data.map(account=><div className="card p2-panel" key={account.id}>
      <h2>{account.nickname}</h2><p>{{reviewer:'리뷰어',admin:'운영자',business:'사업자'}[account.role]}</p>
      <ActionForm button={account.nickname+' 선택'} run={()=>change('/dev/session',{id:account.id})}>{null}</ActionForm>
    </div>)}</div>
    {adminAccounts.data&&<details className="card p2-panel"><summary>역할별 관리자 개발 계정</summary>
     <p>권한 범위를 확인할 때 사용해요. 기본 운영자 계정은 최고 관리자예요.</p>
     <ul className="p2-log">{adminAccounts.data.map(account=><li key={account.id}>
      <button className="btn btn-sm" onClick={()=>change('/dev/session',{id:account.id})}>{account.nickname}</button></li>)}</ul>
    </details>}
    {actor&&<ActionForm button="개발 계정 종료" run={()=>change('/dev/logout',{})}>{null}</ActionForm>}
   </section>}
   {premier&&<PremierExplore query={query} bookmarks={bookmarks} refresh={refresh}/>}
   {visitDetail&&(preview.list?<VisitDetail list={preview.list} query={query}/>:preview.status)}
   {browse&&!visitDetail&&<section className="atlas-browse"><h1 className="h1">체험단 모집</h1>{!__HOSTED__&&query.get('view')==='recommended'&&!recommended&&<p><Link to="/campaign-ops">맞춤 추천을 보려면 리뷰어 개발 계정을 선택하세요.</Link></p>}<CampaignFilters query={query} key={query.toString()}/>
    {/* Banners appear with the results, not above the filters, so a late banner does not push the page down. */}
    {recommended?<><BannerList rows={banners.data}/><Recommendations query={filters} saved={bookmarks} refresh={refresh} revision={rev}/></>:
     campaigns.data&&(banners.data||banners.error)?<><BannerList rows={banners.data}/>{preview.status}<CampaignResults previews={preview.list} previewLoading={!!preview.status} rows={campaigns.data} map={query.get('view')==='map'} query={query} bookmarks={bookmarks} refresh={refresh}/></>:!error&&<p role="status">체험단을 불러오는 중…</p>}
   </section>}
   {detail&&(campaign.data?<CampaignDetails c={campaign.data} actor={actor} reload={refresh} bookmarked={bookmarks?.has(campaign.data.id)}/>:!error&&<p role="status">상세 내용을 불러오는 중…</p>)}
   {admin&&<AdminConsole path={path} query={query} revision={rev} refresh={refresh} extra={consolePages({query,revision:rev,refresh})} legacy={{
     campaigns:meta.data&&(!id?<section>
      <h1 className="h1">캠페인 운영</h1>
      {manage.data&&<ManagerList rows={manage.data} actor={actor} meta={meta.data} change={change}/>}
      {overview.data&&<AdminOverview overview={overview.data} change={change}/>}
     </section>:managed.data&&<ManagerDetail key={id} data={managed.data} report={result.data} actor={actor} meta={meta.data} change={change} query={query}/>),
     reviewers:<AdminReviewer revision={rev} refresh={refresh}/>,
     business:<AdminBusiness revision={rev} refresh={refresh}/>,
   }}/>}
   {my&&<ReviewerWorkspace key={actor.id} path={path} query={query} revision={rev} refresh={refresh} account={actor?.id}/>}
   {!__HOSTED__&&(adminPath&&!admin||reviewerPath&&!my)&&identity.error&&<p><Link to="/campaign-ops">역할에 맞는 개발 계정을 선택해 주세요</Link></p>}
   {!__HOSTED__&&actor&&(adminPath&&!admin||reviewerPath&&!my)&&<p><Link to="/campaign-ops">이 화면에 접근할 수 있는 개발 계정 선택</Link></p>}
 </div>;
}
