import {defineConfig} from "vite";
// Mission 07 bundle analysis: the single ~3.5 MB chunk is ~90% monaco-editor
// (the per-language mode chunks are already lazily split by vite). Split the
// STABLE monaco core and react into vendor chunks so application-only changes
// do not invalidate their caches, while keeping the lazy per-language splits
// intact (language modules return undefined → rollup default chunking).
// Worker imports stay standalone assets.
export default defineConfig({
  base:"./",
  build:{
    rollupOptions:{
      output:{
        manualChunks(id){
          if(!id.includes("node_modules"))return;
          if(/[\\/](react|react-dom|scheduler)[\\/]/.test(id))return "vendor-react";
          if(id.includes("monaco-editor")){
            // Lazy language contributions and the editor worker keep their
            // natural chunking; only the core joins the vendor chunk.
            if(id.includes("?worker")||id.includes("basic-languages")||id.includes("[\\/]language[\\/]"))return undefined;
            return "vendor-monaco";
          }
          return "vendor";
        },
      },
    },
  },
});