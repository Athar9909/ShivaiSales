import {useEffect,useState} from 'react';

/** A product picture: the uploaded photo when there is one, otherwise an illustration of its kind.
 * A photo link that no longer works (they expire) falls back to the illustration instead of a broken picture. */
export default function Furniture({kind='chair',color='Black',large=false,image}:{kind?:string;color?:string;large?:boolean;image?:string|null}) {
  const [broken,setBroken]=useState<string|null>(null);
  useEffect(()=>{setBroken(null)},[image]);
  if(image&&broken!==image)return <img src={image} alt={`${color} ${kind}`} className={'furniture furniture-photo '+(large?'large':'')} loading="lazy" onError={()=>setBroken(image)}/>;
  color=color||'Black';
  const paint = color.toLowerCase().includes('oak')?'#cba77a':color==='Cream'?'#e9dfcd':color==='White'?'#dbe1e4':color==='Walnut'?'#8b6250':color==='Grey'?'#9da4ad':'#3c4651';
  const dark = '#2c3642', light='#c3cbd1';
  return <svg viewBox="0 0 160 140" className={'furniture '+(large?'large':'')} role="img" aria-label={`${color} ${kind}`}>
    <ellipse cx="82" cy="124" rx="51" ry="7" fill="currentColor" opacity=".045"/>
    {(kind==='chair'||kind==='meeting') && <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M61 27 Q80 17 101 28 L98 70 Q79 78 60 69Z" fill={paint}/><path d="M66 32 Q80 27 96 32L93 62Q79 67 66 61Z" fill="none" stroke={light} strokeWidth="1" opacity=".35"/>
      {kind==='chair'&&[39,44,49,54].map(y=><path key={y} d={`M67 ${y}q13 4 27 0`} stroke="#a7b0bb" opacity=".22"/>)}
      <path d="M55 71Q79 65 103 74L105 82Q79 93 53 81Z" fill={paint}/><path d="M54 80Q80 89 105 82" fill="none" stroke={dark} strokeWidth="2"/>
      <path d="M49 68V56h11M108 69V56H97" fill="none" stroke={dark} strokeWidth="4"/>
      {kind==='chair'?<><path d="M80 87v22m0 0-25 9m25-9 26 9m-26-9-1 15m1-15-15-7m15 7 15-7" stroke={dark} strokeWidth="3"/><circle cx="55" cy="120" r="3" fill={dark}/><circle cx="106" cy="120" r="3" fill={dark}/><circle cx="80" cy="125" r="3" fill={dark}/></>:<path d="m60 85-5 34m43-34 7 34" stroke={dark} strokeWidth="4"/>}
    </g>}
    {kind==='lounge'&&<g><path d="m49 90-8 30m62-30 10 30" stroke="#9e7954" strokeWidth="5"/><path d="M41 47Q47 29 74 29q38 0 44 25l-5 39q-34 21-66 0Z" fill={paint}/><path d="M44 70q33-10 70 1l-5 25q-30 13-57-2Z" fill="#d6ccb9"/><path d="M39 62q-9 2-8 11l9 24q9 10 16-1L50 68q-2-8-11-6Zm80 0q10 2 9 11l-9 24q-9 10-16-1l6-28q2-8 10-6Z" fill={paint}/></g>}
    {(kind==='desk'||kind==='table')&&<g strokeLinejoin="round"><path d="m27 62 72-17 39 21-74 20Z" fill={paint}/><path d="M27 62v7l37 24 74-20v-7L64 86Z" fill={kind==='desk'?'#ac895f':'#725142'}/><path d="M36 74v41l7 4V78m80 0v34l-7 4V80M64 93v32l8-3V91" fill={dark}/>{kind==='desk'&&<path d="M96 84v29l27-8V77Z" fill={paint}/>}</g>}
    {kind==='sofa'&&<g><path d="M27 104v15m103-15v15" stroke={dark} strokeWidth="5"/><rect x="27" y="46" width="106" height="59" rx="13" fill={paint}/><path d="M33 78q22-9 44 0 24-9 48 0v28H33Z" fill="#88929e"/><path d="M78 49v52" stroke="#737e8a" strokeWidth="2"/><rect x="17" y="69" width="23" height="40" rx="9" fill={paint}/><rect x="120" y="69" width="23" height="40" rx="9" fill={paint}/><path d="M39 105h82" stroke="#737e8a" strokeWidth="2"/></g>}
    {kind==='cabinet'&&<g strokeLinejoin="round"><path d="m43 33 55-9 23 17-55 12Z" fill="#eef1f2"/><path d="M43 33v77l23 17V53Z" fill="#bbc4cd"/><path d="m66 53 55-12v75l-55 11Z" fill={paint}/><path d="m93 48 1 74M86 82v8m15-10v8" stroke="#8d99a6" strokeWidth="2"/><path d="M68 72l51-11M68 97l51-11" stroke="#c4ccd2"/></g>}
    {kind==='roundtable'&&<g><path d="M63 68l-8 51m44-51 11 51M81 66v58" stroke="#a68055" strokeWidth="6"/><ellipse cx="81" cy="61" rx="47" ry="17" fill={paint}/><path d="M34 61v7q45 32 94 0v-7q-46 31-94 0" fill="#b69366"/></g>}
  </svg>;
}
