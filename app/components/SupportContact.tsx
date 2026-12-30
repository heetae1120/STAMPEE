export function SupportContact({ faq = false }: { faq?: boolean }) {
  const address = __HOSTED__ && document.head.querySelector<HTMLMetaElement>('meta[name="stampee-support"]')?.content;
  if (!address) return null;
  return (
    <p className={faq ? undefined : 'footer-note'} style={{ overflowWrap: 'anywhere' }}>
      {faq ? '가입이나 신청에 어려움이 있나요? ' : '고객 문의 '}
      <a href={`mailto:${address}`} className={faq ? 'link' : undefined}>{address}</a>
      {faq && '로 문의해 주세요. 비밀번호와 인증 링크, 사업자등록증은 보내지 마세요.'}
    </p>
  );
}
