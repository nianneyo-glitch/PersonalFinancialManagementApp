import type { CSSProperties } from 'react'
const paths:Record<string,React.ReactNode> = {
 grid:<><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
 wallet:<><rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18M16 14h5"/></>,
 list:<><path d="M9 6h12M9 12h12M9 18h12M3 6h2M3 12h2M3 18h2"/></>,
 chart:<><path d="M4 20h17M7 16v-5M12 16V5M17 16V8"/></>,
 home:<><path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/></>,
 food:<><path d="M5 3v7c0 2 4 2 4 0V3M7 3v18M17 3c-3 4-4 8-4 11h5M18 3v18"/></>,
 car:<><path d="m4 12 2-6h12l2 6M3 12h18v6H3zM6 18v3M18 18v3M6 15h2M16 15h2"/></>,
 bag:<><path d="M4 8h16l1 13H3zM8 9V6a4 4 0 0 1 8 0v3"/></>,
 play:<><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/></>,
 dots:<><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
 plus:<path d="M12 4v16M4 12h16"/>,
 calendar:<><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18"/></>,
 down:<path d="m7 10 5 5 5-5"/>,
 arrow:<path d="M5 12h14m-6-6 6 6-6 6"/>,
 trend:<><path d="m3 16 6-6 4 4 8-9M15 5h6v6"/></>,
 target:<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
 menu:<path d="M3 6h18M3 12h18M3 18h18"/>,
 close:<path d="m6 6 12 12M18 6 6 18"/>,
}
export function Icon({name,size=20,style}:{name:string;size?:number;style?:CSSProperties}) {
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">{paths[name] || paths.dots}</svg>
}
export function categoryIcon(name:string) {
 const n=name.toLowerCase()
 return n.includes('hous')?'home':n.includes('food')?'food':n.includes('transport')?'car':n.includes('shop')?'bag':n.includes('entertain')?'play':'dots'
}
