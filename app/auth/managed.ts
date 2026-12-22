// Server-issued display hint only. APIs enforce their own permissions.
export const managed=typeof document!=='undefined'&&!!document.querySelector('meta[name="stampy-managed"]');

export const freeRecruitment=typeof document!=='undefined'&&!!document.querySelector('meta[name="stampy-free-recruitment"]');
// Local labs keep independent clocks, inboxes and sample files.
export const practiceName=typeof document!=='undefined'&&document.querySelector('meta[name="stampy-social-lab"]')?'social':freeRecruitment?'free':typeof document!=='undefined'&&document.querySelector('meta[name="stampy-private-beta"]')?'beta':'journey';
