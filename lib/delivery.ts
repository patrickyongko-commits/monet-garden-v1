// Shared delivery constants and helpers (Delivery page + order form).
export const LOCAL_LOCATIONS = ['3rd Miles','7th Miles','Ban Hock','Batu Kawa','Batu Lintang','BDC','Bintawa','Desa Wira Stephen Yong','Green Road','Hui Sing Garden','Jalan Song','Kenyalang','Kuching Waterfront','Matang','Pandungan','Pending','Petra Jaya','Samarahan','Saradise','Sekama','Stampin','Stapok','Stutong','Tabuan Jaya']

// Map an order's item type to the Delivery page's item list.
const ITEM_MAP: Record<string, string> = { 'Bouquet': 'Bouquet', 'Bridal Bouquet': 'Bouquet', 'Stand': 'Stands', 'Basket': 'Baskets', 'Table Arrangement': 'Table Arrangements' }
export function deliveryItemFor(orderType: string, otherType?: string) {
  if (orderType === 'Others') return (otherType || 'Others').trim()
  return ITEM_MAP[orderType] || orderType
}

// Phone numbers typed as "017-944 1091", "+6017 9441091" etc. compare equal.
export const nameKey = (v?: string | null) => String(v || '').trim().toLowerCase()

export function phoneKey(v?: string | null) {
  const digits = String(v || '').replace(/\D/g, '')
  return digits.startsWith('60') ? digits.slice(1) : digits
}

// Wholesale boxes: every outstation delivery, plus local deliveries marked wholesale.
// These carry boxes and sales. Other local deliveries are retail flower orders: counted, not sold here.
export const isWholesale = (o: { sales_area?: string | null; is_wholesale?: boolean | null }) =>
  o?.sales_area === 'outstation' || o?.is_wholesale === true
export const isLocalRetail = (o: { sales_area?: string | null; is_wholesale?: boolean | null }) =>
  o?.sales_area === 'local' && o?.is_wholesale !== true
