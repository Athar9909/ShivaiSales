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
    html=html.replace(/<script\b[^>]*src="(\/assets\/[^\"]+\.js)"[^>]*><\/script>/g,(_,path)=>{entry='<script type="module">'+readFileSync(root+path,'utf8').replace(/<\/script/gi,'<\\/script')+'</script>';return '';});
    html=html.replace(/^[ \t]+$/gm,'');
    html=html.replace(/<link\b[^>]*href="(\/assets\/[^\"]+\.css)"[^>]*>/g,(_,path)=>{
      const css=readFileSync(root+path,'utf8').replaceAll('/assets/geist.woff2','data:font/woff2;base64,'+readFileSync(resolve(root,'assets/geist.woff2')).toString('base64'));
      return '<style>'+css+'</style>';
    });
    html=html.replace('</body>',entry+'</body>');
    writeFileSync(resolve(root,'index.html'),html);
  }};
}
// Only SHIVAI_API_URL (plus VITE_*) reaches the browser bundle, so other SHIVAI_* server secrets never leak.
export default defineConfig({plugins:[react(),inlineDemoAssets()],envPrefix:['VITE_','SHIVAI_API_URL'],build:{outDir:'dist'}});
