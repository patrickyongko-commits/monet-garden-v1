// Pages that can each have their own banner video. Keys are also the file names in
// the brand-videos bucket: pages/<key>.mp4. A page with no video uses the Dashboard film.
export const PAGE_VIDEOS = [
  { key: 'orders', name: 'Orders' },
  { key: 'new-order', name: 'New Order' },
  { key: 'delivery', name: 'Delivery' },
  { key: 'operations', name: 'Operations' },
  { key: 'marketing', name: 'Marketing' },
  { key: 'florists', name: 'Florist Portal' },
  { key: 'drivers', name: 'Driver Portal' },
  { key: 'customers', name: 'Customer Portal' },
  { key: 'florist-report', name: 'Florist Sales Report' },
  { key: 'delivery-report', name: 'Driver Delivery Report' },
  { key: 'settings', name: 'Settings' },
] as const
export type PageVideoKey = typeof PAGE_VIDEOS[number]['key']
export const pageVideoPath = (key: string) => `pages/${key}.mp4`
