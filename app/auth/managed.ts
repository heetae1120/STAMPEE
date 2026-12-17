// Server-issued display hint only. APIs enforce their own permissions.
export const managed=typeof document!=='undefined'&&!!document.querySelector('meta[name="stampy-managed"]');
