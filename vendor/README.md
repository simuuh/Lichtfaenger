# Mitgelieferte Bibliothek

`three.js` ist Three.js 0.187.0 (MIT) als normales Skript mit der globalen Variable `THREE`.
Three.js gibt es nur noch als ES-Module, und die laden nicht, wenn man `index.html` direkt öffnet.

Neu erzeugen (in einem leeren Ordner ausserhalb des Projekts):

```
npm i three@0.187.0 esbuild@0.28.2
npx esbuild entry.js --bundle --minify --format=iife --global-name=THREE --target=es2020 --outfile=three.js
```

`entry.js`:

```js
export * from 'three';
export { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
export { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
export { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
export { Reflector } from 'three/examples/jsm/objects/Reflector.js';
```
