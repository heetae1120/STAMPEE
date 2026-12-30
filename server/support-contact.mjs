// One operator-controlled, publicly visible mailbox. This value is also used
// verbatim in HTML and a mailto link, so deliberately accept plain addresses only.
export function supportEmail(env){
  const value=env.SUPPORT_EMAIL??'';
  if(value==='')return '';
  const parts=typeof value==='string'&&value.length<=254&&value.split('@');
  if(!parts||parts.length!==2||parts[0].length>64||
    !/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*$/i.test(parts[0])||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(parts[1]))
    throw Error('Invalid SUPPORT_EMAIL');
  return value;
}
