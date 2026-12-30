import { useEffect, useId, useState, type FormEvent } from 'react';
import type { Channel, User } from '../../api/types';
import { CHANNEL_LABEL } from '../../data/catalog';
import { normalizeMedia, type MediaType } from '../../data/creator-media';
import { mediaNames } from '../../data/creator-tiers';
import { logout, session, updateProfile } from '../../api/demo';
import { useAction } from '../../api/hooks';
import { navigate, useLocation } from '../../router';
import { Status } from '../../components/system';
import { Field, useTitle, useToast } from '../../components/ui';
import { MyFrame } from './shared';

const placeholders = {
  blog: '아이디 또는 블로그 주소',
  instagram: '@아이디 또는 프로필 주소',
  youtube: '@핸들 또는 채널 주소',
};
const draft = ({ nickname, intro, channels }: User) => ({ nickname, intro, channels: { ...channels } });

function Form({ user }: { user: User }) {
  const id = useId();
  const { search } = useLocation();
  const [form, setForm] = useState(() => draft(user));
  const act = useAction(updateProfile);
  const toast = useToast();
  const f = act.error?.fields ?? {};
  useEffect(() => {
    if (location.hash !== '#profile-media' && new URLSearchParams(search).get('section') !== 'media') return;
    const frame = requestAnimationFrame(() => {
      const panel = document.getElementById('profile-media');
      panel?.focus({ preventScroll: true });
      panel?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [search]);

  function change(ch: Channel, value: string) {
    act.setError(null);
    setForm({ ...form, channels: { ...form.channels, [ch]: value } });
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (act.pending || !await act.run(form, user.id)) return;
    const saved = session();
    if (saved?.id !== user.id) return;
    setForm(draft(saved));
    toast('프로필을 저장했어요');
  }
  return (
    <div className="profile-grid">
      <form className="card form profile-form" noValidate onSubmit={save}>
        <Field id={id + 'n'} label="닉네임" error={f.nickname}><input id={id + 'n'} className="input" disabled={act.pending} value={form.nickname} maxLength={12} onChange={e => setForm({ ...form, nickname: e.target.value })} /></Field>
        <Field id={id + 'i'} label="한 줄 소개" error={f.intro} hint={`${form.intro.length}/120`}><input id={id + 'i'} className="input" disabled={act.pending} value={form.intro} maxLength={120} onChange={e => setForm({ ...form, intro: e.target.value })} /></Field>
        <fieldset id="profile-media" className="form rv-media" tabIndex={-1} disabled={act.pending}>
          <legend className="h3">미디어 연결</legend>
          <span className="small muted">아이디나 프로필 주소를 입력하고 저장하면 이 브라우저에서 체험단 신청에 쓸 수 있어요. 계정 소유 인증은 진행하지 않아요.</span>
          {(Object.keys(mediaNames) as MediaType[]).map(ch => {
            const label = mediaNames[ch], current = user.channels[ch] ?? '', value = form.channels[ch] ?? '';
            const preview = normalizeMedia(ch, value);
            const error = f['ch-' + ch], cleared = !!current && !value.trim();
            return <Field key={ch} id={id + ch} label={label} error={error}>
              <div className="rv-media-line">
                <input id={id + ch} name={ch} className="input" type="text" autoComplete="off" autoCapitalize="none"
                  spellCheck={false} placeholder={placeholders[ch]} value={value} maxLength={1500}
                  aria-invalid={!!error} aria-describedby={error ? id + ch + '-err' : undefined}
                  onChange={e => change(ch, e.target.value)} />
                {current && <button type="button" className="btn btn-sm btn-ghost"
                  aria-label={label + (cleared ? ' 해제 취소' : ' 연결 해제')}
                  onClick={() => change(ch, cleared ? current : '')}>{cleared ? '취소' : '해제'}</button>}
              </div>
              {!error && <div className="rv-media-line">
                {cleared ? <Status tone="warn">저장하면 연결 해제</Status>
                  : preview ? <><Status tone={current === value ? 'ok' : 'info'}>{current === value ? '주소 등록됨' : '저장 전'}</Status>
                    <a className="rv-media-target" href={preview.url} target="_blank" rel="noopener noreferrer">
                      {preview.name} ↗<span className="sr-only"> {label} 열기 (새 창)</span>
                    </a></>
                  : current && value === current ? <Status tone="warn">기존 주소 확인 필요</Status>
                  : !value && <Status>연결 안 됨</Status>}
              </div>}
            </Field>;
          })}
          <Field id={id + 'shortform'} label={CHANNEL_LABEL.shortform} error={f['ch-shortform']}>
            <input id={id + 'shortform'} className="input" name="shortform" type="url" inputMode="url" placeholder="https://"
              value={form.channels.shortform ?? ''} onChange={e => change('shortform', e.target.value)} />
          </Field>
        </fieldset>
        {act.error && !Object.keys(f).length && <p className="form-error">{act.error.message}</p>}
        <button type="submit" className="btn btn-primary" disabled={act.pending}>{act.pending ? '저장하는 중…' : '저장하기'}</button>
      </form>
      <aside className="card profile-side">
        <h2 className="h3">개인정보와 계정</h2>
        <ul className="dot-list small muted">
          <li>배송지는 교환 신청할 때만 입력받고, 교환 내역에서는 일부를 가려서 보여줘요.</li>
          <li>데모에서는 모든 정보가 이 브라우저에만 저장돼요.</li>
          <li>실제 서비스에서는 서버에서 암호화해 보관하고, 담당자만 필요한 기간 동안 볼 수 있도록 설계해요.</li>
        </ul>
        <button className="btn btn-sm" onClick={async () => { await logout(); toast('로그아웃했어요'); navigate('/'); }}>로그아웃</button>
      </aside>
    </div>
  );
}

export default function Profile() {
  useTitle('프로필');
  return <MyFrame eyebrow="Profile" title="프로필">{user => <Form key={user.id} user={user} />}</MyFrame>;
}
