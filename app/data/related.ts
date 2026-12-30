// Only public post permalinks. Do not forward share tokens, redirects or private query strings.
export function publicPost(value: string): string | undefined {
  let u: URL;
  try { u = new URL(value); } catch { return; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return;
  const path = u.pathname;
  if (['blog.naver.com','m.blog.naver.com'].includes(u.hostname)) {
    if (/^\/[\w-]+\/\d+\/?$/.test(path)) return 'https://blog.naver.com'+path.replace(/\/$/,'');
    const author = u.searchParams.get('blogId'), post = u.searchParams.get('logNo');
    if (path === '/PostView.naver' && author && /^[\w-]+$/.test(author) && post && /^\d+$/.test(post))
      return 'https://blog.naver.com/'+author+'/'+post;
  }
  if (['instagram.com','www.instagram.com'].includes(u.hostname) && /^\/(p|reel)\/[\w-]+\/?$/.test(path))
    return 'https://www.instagram.com'+path.replace(/\/$/,'')+'/';
  if (['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(u.hostname)) {
    const id = u.hostname==='youtu.be' ? path.slice(1) : path==='/watch' ? u.searchParams.get('v') : path.match(/^\/shorts\/([\w-]+)\/?$/)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) return 'https://www.youtube.com/watch?v='+id;
  }
}
export interface Post { url: string; title: string; image?: string; submitted: string; channel: string }
export interface RelatedItem { id: string; title: string; image?: string; info: string; reason: string }
export interface Suggestions { posts: Post[]; campaigns: RelatedItem[] }

export function newestPosts(posts: Post[]) {
  const seen = new Set<string>();
  return [...posts].sort((a,b)=>Date.parse(b.submitted)-Date.parse(a.submitted)).flatMap(post=>{
    const url = publicPost(post.url);
    if (!url || seen.has(url)) return [];
    seen.add(url);
    return [{...post,url}];
  }).slice(0,4);
}
