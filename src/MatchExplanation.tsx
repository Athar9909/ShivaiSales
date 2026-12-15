import React from 'react';
import {AlertCircle,Info} from 'lucide-react';

/** Explain only evidence actually stored with this match; never infer a score breakdown. */
export default function MatchExplanation({line,product}:{line:any;product:any}){
  const reason=typeof line.match?.reason==='string'?line.match.reason.trim():'';
  const differences=Array.isArray(line.differences)?line.differences.filter((value:unknown)=>typeof value==='string'&&value.trim()):[];
  const requested=Object.entries(line.specs||{}).filter(([,value])=>typeof value==='string'&&value.trim()).slice(0,5);
  const catalogue=[['Colour',product?.color],['Material',product?.material],['Finish',product?.finish]].filter(([,value])=>typeof value==='string'&&value.trim());
  return <div className="match-explanation">
    <div className="match-explanation-title"><Info size={15}/><strong>Why this suggestion</strong></div>
    <p>{reason||'No detailed reason was recorded for this suggestion. Compare the requested and catalogue details before confirming.'}</p>
    {differences.length>0&&<div className="match-explanation-differences"><strong><AlertCircle size={14}/> Differences to review</strong><ul>{differences.map((item:string,index:number)=><li key={index}>{item}</li>)}</ul></div>}
    {(requested.length>0||catalogue.length>0)&&<div className="match-evidence"><div><strong>Customer requested</strong>{requested.length?requested.map(([key,value])=><span key={key}>{key}: {String(value)}</span>):<span>Specifications not recorded</span>}</div><div><strong>Catalogue details</strong>{catalogue.length?catalogue.map(([key,value])=><span key={key}>{key}: {value}</span>):<span>Specifications not recorded</span>}</div></div>}
    {line.match?.by!=='person'&&<small>The score is an estimate of fit, not a guarantee or a measured percentage of matching features.</small>}
  </div>;
}
