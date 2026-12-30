import { useState } from 'react';
import { DataState, useBusinessData } from '../business/model';
import { MediaSummary, ProfileIdentity, ProfileTotals } from '../components/ProfileQuick';
import type { ReviewerData, ReviewerProfile } from './model';

export function SavedMedia({profile}:{profile:ReviewerProfile}) {
  const channels=Object.fromEntries(profile.links.map(l=>[l.type,l.url]));
  return <MediaSummary to="/my/media" channels={channels}/>;
}

// Mounted only while an authenticated reviewer opens the menu. No browser profile fallback.
export default function QuickProfile() {
  const [revision,retry]=useState(0);
  const state=useBusinessData<ReviewerData>('/reviewer/dashboard',revision);
  return <DataState state={state} retry={()=>retry(revision+1)}>{data=><>
    <ProfileIdentity name={data.profile.nickname} avatar={data.profile.avatar} subtitle={data.growth.rank.name}/>
    <SavedMedia profile={data.profile}/>
    <ProfileTotals applications={data.stats.applications} stamps={data.balance}
      reviews={data.applications.filter(a=>a.review_id).length}/>
  </>}</DataState>;
}
