import { useId } from 'react'
// Small line icons used in the dashboard (24×24, 1.8px stroke, currentColor).
// Shapes follow the open-source Lucide icon set (ISC licence).
type P = { size?: number; className?: string }
const Svg = ({ size = 18, className, children }: P & { children: React.ReactNode }) =>
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>

export const FlowerLineIcon = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="3"/><path d="M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5"/><path d="M12 7.5V9"/><path d="M7.5 12H9"/><path d="M16.5 12H15"/><path d="M12 16.5V15"/><path d="m8 8 1.88 1.88"/><path d="M14.12 9.88 16 8"/><path d="m8 16 1.88-1.88"/><path d="M14.12 14.12 16 16"/></Svg>
export const PinIcon = (p: P) => <Svg {...p}><path d="M20 10c0 4.99-5.54 10.19-7.4 11.8a1 1 0 0 1-1.2 0C9.54 20.19 4 14.99 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></Svg>
export const TruckIcon = (p: P) => <Svg {...p}><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></Svg>
export const SumIcon = (p: P) => <Svg {...p}><path d="M18 7V5a1 1 0 0 0-1-1H6.5a.5.5 0 0 0-.4.8l4.5 6a2 2 0 0 1 0 2.4l-4.5 6a.5.5 0 0 0 .4.8H17a1 1 0 0 0 1-1v-2"/></Svg>

// MONET GARDEN brand flower (company VI): five round petals around an open centre.
// Traced from the brand artwork; filled with currentColor.
export function VIFlower({ size = 18, className }: P) {
  const id = 'mg-vi-' + useId().replace(/:/g, '')
  return <svg viewBox="-463 -478 926 900" width={size} height={size} fill="currentColor" aria-hidden="true" className={className}>
    <mask id={id}><rect x="-500" y="-500" width="1000" height="1000" fill="white"/><circle r="139" fill="black"/></mask>
    <g mask={`url(#${id})`}><circle cx="0.0" cy="-300.0" r="177"/><circle cx="285.3" cy="-92.7" r="177"/><circle cx="176.3" cy="242.7" r="177"/><circle cx="-176.3" cy="242.7" r="177"/><circle cx="-285.3" cy="-92.7" r="177"/><circle r="240"/></g>
  </svg>
}
export const FlowerIcon = VIFlower
