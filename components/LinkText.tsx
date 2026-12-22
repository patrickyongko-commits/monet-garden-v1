import type {ReactNode} from 'react'

// Shows text with any web link in it clickable. Google Maps links are shown as "Open in Google Maps"
// so a long link does not fill the row. Links stop at spaces and at Chinese characters or punctuation.
const LINK=/(?:https?:\/\/|(?:maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.[a-z.]+|(?:www\.)?google\.[a-z.]+\/maps)(?=[/?]))[^\s<>"\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]+/gi
const MAPS=/^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.|(?:www\.)?google\.[a-z.]+\/maps)/i

type Part={text:string;href?:string;map?:boolean}
export function linkParts(value?:string|null):Part[]{
  const text=String(value||''),parts:Part[]=[]
  let at=0
  for(const m of text.matchAll(LINK)){
    let url=m[0].replace(/[.,;:!?'\]]+$/,'')
    // Drop a closing bracket that belongs to the sentence, not the link: "(https://...)"
    if(url.endsWith(')')&&!url.includes('('))url=url.slice(0,-1)
    const start=m.index??0
    if(start>at)parts.push({text:text.slice(at,start)})
    const href=/^https?:\/\//i.test(url)?url:'https://'+url
    parts.push({text:url,href,map:MAPS.test(href)})
    at=start+url.length
  }
  if(at<text.length)parts.push({text:text.slice(at)})
  return parts
}

const anchor=(p:Part,key:number):ReactNode=><a key={key} className="textLink" href={p.href} title={p.href} target="_blank" rel="noopener noreferrer">{p.map?'Open in Google Maps':p.text}</a>

export default function LinkText({text}:{text?:string|null}){
  return <>{linkParts(text).map((p,i)=>p.href?anchor(p,i):p.text)}</>
}

// Links found in a text box, shown under it: text inside a box cannot be clicked.
export function LinksIn({text}:{text?:string|null}){
  const links=linkParts(text).filter(p=>p.href)
  return links.length?<div className="linksIn">{links.map(anchor)}</div>:null
}
