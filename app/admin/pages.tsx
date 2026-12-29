import {Marketing,Operations} from './Release';
import {Orders} from '../commerce/Orders';
import {Finance} from '../commerce/Finance';
import {CatalogAdmin} from '../commerce/Catalog';
import {PrivacyAdmin,RetentionAdmin} from '../compliance/Privacy';
import {VerificationAdmin} from '../compliance/Verification';
import {PolicyAdmin} from '../compliance/Policies';
import type { ReactNode } from 'react';
import type { ConsoleSession } from './model';
import Inbox from './Inbox';
import Premier from './Premier';
import Members from './Members';
import Rewards from './Rewards';
import Support from './Support';
import Content from './Content';
import Settings from './Settings';
import { AuditLog, Permissions } from './Security';
import Automation from './Automation';
import Analytics from './Analytics';

export interface PageContext {query:URLSearchParams;revision:number;refresh:()=>void}
// Console sections added in Phase 06 sub-phases; each one checks its own permissions on the server.
export function consolePages({query,revision,refresh}:PageContext):Record<string,(session:ConsoleSession)=>ReactNode>{
 return {
  '/admin/marketing':()=><Marketing/>,
  '/admin/operations':()=><Operations/>,
  '/admin/orders':()=><Orders admin/>,
  '/admin/finance':()=><Finance/>,
  '/admin/commerce':()=><CatalogAdmin/>,
  '/admin/verification':()=><VerificationAdmin id={query.get('id')}/>,
  '/admin/privacy':()=><PrivacyAdmin/>,
  '/admin/retention':()=><RetentionAdmin/>,
  '/admin/policies':s=><PolicyAdmin publish={s.permissions.includes('policy.publish')}/>,
  '/admin/inbox':()=><Inbox query={query} revision={revision} refresh={refresh}/>,
  '/admin/premier':()=><Premier query={query} revision={revision} refresh={refresh}/>,
  '/admin/members':()=><Members query={query} revision={revision} refresh={refresh}/>,
  '/admin/analytics':session=><Analytics query={query} revision={revision} refresh={refresh} session={session}/>,
  '/admin/rewards':session=><Rewards query={query} revision={revision} refresh={refresh} session={session}/>,
  '/admin/content':session=><Content query={query} revision={revision} refresh={refresh} session={session}/>,
  '/admin/settings':session=><Settings revision={revision} refresh={refresh} session={session}/>,
  '/admin/permissions':session=><Permissions revision={revision} refresh={refresh} session={session}/>,
  '/admin/audit':session=><AuditLog query={query} revision={revision} session={session}/>,
  '/admin/automation':session=><Automation revision={revision} refresh={refresh} session={session}/>,
  '/admin/support':session=><Support query={query} revision={revision} refresh={refresh} session={session}/>,
 };
}
