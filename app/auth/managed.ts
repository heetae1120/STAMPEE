// Server-issued display hint only. APIs enforce their own permissions.
export const managed=typeof document!=='undefined'&&!!document.querySelector('meta[name="stampy-managed"]');

// The two onboarding labs keep independent clocks, inboxes and sample files.
export const practiceName=typeof document!=='undefined'&&document.querySelector('meta[name="stampy-private-beta"]')?'beta':'journey';
