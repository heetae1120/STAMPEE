import assert from 'node:assert/strict';
import {test} from 'node:test';
import {normalizeMedia} from '../app/data/creator-media.ts';

test('Naver blog IDs, desktop and shared mobile profile URLs all resolve to one address',()=>{
  const expected={type:'blog',name:'my_blog',url:'https://blog.naver.com/my_blog'};
  for(const input of [' My_BLOG ', 'http://blog.naver.com/my_blog/', 'm.blog.naver.com/my_blog?trackingCode=abc#share',
    'https://blog.naver.com/PostList.naver?blogId=my_blog&from=profile']){
    assert.deepEqual(normalizeMedia('blog',input),expected);
  }
});
test('Instagram accepts @names and removes share tracking from the preview',()=>{
  const expected={type:'instagram',name:'@daily.seoul',url:'https://www.instagram.com/daily.seoul/'};
  for(const input of ['@Daily.Seoul','daily.seoul','www.instagram.com/daily.seoul','https://instagram.com/daily.seoul/?igsh=abc']){
    assert.deepEqual(normalizeMedia('instagram',input),expected);
  }
});
test('YouTube handles, including Korean, remain stable after browser or server encoding',()=>{
  const expected={type:'youtube',name:'@서울리뷰',url:'https://www.youtube.com/@'+encodeURIComponent('서울리뷰')};
  for(const input of ['@서울리뷰','https://m.youtube.com/@서울리뷰?si=ab',expected.url])assert.deepEqual(normalizeMedia('youtube',input),expected);
  assert.deepEqual(normalizeMedia('youtube','@MyStampee'),normalizeMedia('youtube','https://youtube.com/@mystampee'));
  for(const suffix of ['channel/UC1234ABCD1234abcd1234ab','user/SeoulFood','c/KoreanFood','@mystampee']){
    const url='https://www.youtube.com/'+suffix;
    assert.equal(normalizeMedia('youtube',url)?.url,url);
  }
});
test('Reject unsupported services, posts, unsafe input, spoofed hosts and non-profile routes',()=>{
  for(const [service,addresses] of Object.entries({
    other:['my_blog'], constructor:['my_blog'],
    blog:['https://blog.naver.com/blogger/123','https://blog.naver.com/PostView.naver?blogId=foo&logNo=1',
      'https://blog.naver.com/my_blog?logNo=123','https://naver.com/my_blog','https://blog.naver.com.evil.test/user',
      'https://blog.naver.com/abc/../other','https://blog.naver.com/user# a','https://evil.test@blog.naver.com/user'],
    instagram:['https://www.instagram.com/p/123','instagram.com/reel/abc','instagram.com/explore','@a..b',
      'https://instagram.com:443/user','https://instagrаm.com/user','instagram.com/user%2Fpost','id@instagram.com',
      'https://instagram.com/%2E%2E/user','https://instagram.com/user%00'],
    youtube:['https://www.youtube.com/watch?v=xyz','https://youtu.be/abcdef','youtube.com/shorts/123',
      'https://www.youtube.com/@name/videos/123','youtube.com/channel/UCBAD','youtube.com/embed/video','youtube.com/@bad%zz',
      'https://www.youtube.com/@bad%3Furl','https://www.youtube.com/@bad%0A']
  })){
    for(const input of [...addresses,'javascript:alert(1)','data:text/plain,value','//example.test/user','',null,{},'x'.repeat(1600)]){
      assert.equal(normalizeMedia(service,input),null,service+' '+input);
    }
  }
});
