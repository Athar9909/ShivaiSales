import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The public demo travels through a development tunnel. Ship its small UI as
// one HTML document so a stalled asset stream cannot block initial rendering.
function inlineDemoAssets() {
  return {name:'inline-demo-assets',apply:'build' as const,closeBundle(){
    const root=resolve('dist');
    let html=readFileSync(resolve(root,'index.html'),'utf8').replace(/^[ \t]+$/gm,'');
    let entry='';
    html=html.replace(/<script\b[^>]*src="(\/assets\/[^\"]+\.js)"[^>]*><\/script>/g,(_,path)=>{
      // Inlined into the page, the entry's "./chunk.js" imports would resolve against "/", not "/assets/".
      const code=readFileSync(root+path,'utf8').replace(/(\bimport\s*\(\s*|\bfrom\s*)(["'])\.\//g,(_m,lead,quote)=>lead+quote+'/assets/').replace(/<\/script/gi,'<\\/script');
      entry='<script type="module">'+code+'</script>';return '';
    });
    html=html.replace(/^[ \t]+$/gm,'');
    html=html.replace(/<link\b[^>]*href="(\/assets\/[^\"]+\.css)"[^>]*>/g,(_,path)=>{
      const css=readFileSync(root+path,'utf8').replaceAll('/assets/geist.woff2','data:font/woff2;base64,'+readFileSync(resolve(root,'assets/geist.woff2')).toString('base64'));
      return '<style>'+css+'</style>';
    });
    // A function, not a string: in a replacement string "$&", "$`" and "$'" are patterns,
    // and minified code containing them would splice page HTML into the script.
    html=html.replace('</body>',()=>entry+'</body>');
    writeFileSync(resolve(root,'index.html'),html);
  }};
}
// Two pages: the Sales CRM (index.html) and the business automation app at /Shivai/cluade-auto/sales/.
// Only SHIVAI_API_URL (plus VITE_*) reaches the browser bundle, so other SHIVAI_* server secrets never leak.
export default defineConfig({plugins:[react(),inlineDemoAssets()],envPrefix:['VITE_','SHIVAI_API_URL'],build:{outDir:'dist',rollupOptions:{input:{main:resolve('index.html'),automation:resolve('Shivai/cluade-auto/sales/index.html')}}}});
