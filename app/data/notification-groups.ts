// A null group leaves essential notices outside optional category switches.
export const groupKinds={
 rewards:['stamps_awarded','sticker_awarded','stamps_adjusted','level_up','achievement',
   'reward_requested','reward_cancelled','reward_rejected','reward_fulfilled','reward_used'],
 activity:['application_received','selected','reserve','excluded','visit_status','experience_status','review_approved'],
 discovery:['bookmark_open','bookmark_due'],
 announcements:['announcement']
};
export function notificationGroup(kind:string){
 return (Object.keys(groupKinds) as (keyof typeof groupKinds)[]).find(key=>groupKinds[key].includes(kind))??null;
}
