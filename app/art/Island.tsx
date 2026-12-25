import type { CategoryId } from '../api/types';
import { islands } from './print';
import { C } from './palette';

// Each press plate is independent. The parent owns the coordinates, label and hit target.
export function Island({cat, size = 220, className = ''}: {cat: CategoryId; size?: number; className?: string; top?: string; side?: string}) {
  return <svg className={'island '+className} viewBox="0 0 400 320" width={size} height={size*.8} aria-hidden="true">
    {cat !== 'etc'
      ? <image href={new URL(islands[cat], import.meta.url).href} width="400" height="320" preserveAspectRatio="xMidYMid meet"/>
      : <g fill={C.ink}><circle cx="200" cy="160" r="132" fill={C.pink}/><path d="M77 150H290M221 80L299 150L221 220" stroke={C.ink} strokeWidth="24" fill="none"/></g>}
  </svg>;
}
