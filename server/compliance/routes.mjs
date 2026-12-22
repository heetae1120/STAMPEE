import {decidePolicy} from './decisions.mjs';
import * as verification from './verification.mjs';
import * as evidence from './evidence.mjs';
import * as privacy from './privacy.mjs';
import * as policy from './policies.mjs';
import {entitlement,shipping,usage} from './campaigns.mjs';
import {secure} from './common.mjs';
import {forbidden} from '../auth/security.mjs';

export function complianceRoutes(route){
  route('GET',/^\/policies$/,async({tx})=>{
    const visible=p=>!tx.runtime?.hosted||!/^(test|draft|dev)/i.test(p.version);
    return {current:(await policy.catalog(tx)).filter(visible),history:(await policy.archive(tx)).filter(visible)};
  },false);
  route('GET',/^\/business\/verification$/,verification.detail);
  route('POST',/^\/business\/verification\/draft$/,verification.save);
  route('POST',/^\/business\/verification\/submit$/,verification.submit);
  route('POST',/^\/business\/verification\/files$/,evidence.upload);
  route('POST',/^\/business\/verification\/files\/([^/]+)\/remove$/,evidence.remove);
  route('GET',/^\/business\/entitlement$/,({tx,actor})=>{
    secure(tx);forbidden(actor.role==='business');return entitlement(tx,actor.organization_id);
  });
  route('POST',/^\/evidence\/([^/]+)\/ticket$/,evidence.ticket);
  route('POST',/^\/evidence\/([^/]+)\/download$/,evidence.download);
  route('GET',/^\/privacy$/,privacy.privacy);
  route('POST',/^\/privacy\/requests$/,privacy.request);
  route('POST',/^\/privacy\/export$/,privacy.exportSelf);
  route('POST',/^\/reviewer\/usage\/([^/]+)$/,usage);
  route('POST',/^\/manage\/applications\/([^/]+)\/shipping$/,shipping,true,'campaign.operate');
}
export function complianceAdmin(admin){
  admin('POST',/^\/admin\/console\/verification\/search$/,'verification.review',ctx=>verification.queue({...ctx,query:new URLSearchParams(ctx.b)}));
  admin('GET',/^\/admin\/console\/verification\/([^/]+)$/,'verification.review',verification.detail);
  admin('POST',/^\/admin\/console\/verification\/([^/]+)\/decision$/,'verification.review',verification.decide);
  admin('POST',/^\/admin\/console\/verification\/([^/]+)\/lookup$/,'verification.review',verification.lookup);
  admin('GET',/^\/admin\/console\/privacy$/,'privacy.manage',privacy.manage);
  admin('POST',/^\/admin\/console\/privacy\/([^/]+)$/,'privacy.manage',privacy.handle);
  admin('GET',/^\/admin\/console\/retention$/,'retention.manage',privacy.retentionList);
  admin('POST',/^\/admin\/console\/retention$/,'retention.manage',privacy.retention);
  admin('POST',/^\/admin\/console\/policies\/decisions$/,'policy.manage',decidePolicy);
  admin('GET',/^\/admin\/console\/policies$/,'policy.manage',policy.listPolicies);
  admin('POST',/^\/admin\/console\/policies$/,'policy.manage',policy.editPolicy);
  admin('POST',/^\/admin\/console\/channels$/,'policy.publish',policy.channelRule);
}
