import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {RECIPES} from '../public/event-catalog.js';
import {recipeMedia,recipeImageMarkup,unavailableImage} from '../public/community-media.js';

test('every current food, drink and nuggets has a local image without remote requests',async()=>{
  for(const id of [...RECIPES.map(r=>r.id),'nuggets']){
    const media=recipeMedia(id);assert.ok(media.src.startsWith('/food/'));
    await access(new URL('../public'+media.src,import.meta.url));
    if(media.illustration){
      const svg=await readFile(new URL('../public'+media.src,import.meta.url),'utf8');
      assert.match(svg,/<title/);assert.match(svg,/viewBox="0 0 640 320"/);
      assert.doesNotMatch(svg,/<script|<foreignObject|(?:href|src)\s*=|data:image/i);
    }else{
      await access(new URL('../public/food/'+id+'-640.webp',import.meta.url));
      assert.ok(media.srcset.includes('640w'));
    }
  }
});

test('image labels are escaped, lazy loaded and invalid identifiers use the local fallback',()=>{
  const html=recipeImageMarkup('water','Вода <script>');
  assert.match(html,/&lt;script&gt;/);assert.match(html,/loading="lazy"/);assert.match(html,/width="640" height="320"/);
  assert.match(html,/илюстрация/);assert.doesNotMatch(html,/<script>/);
  for(const id of ['../../secret','https://outside.test/a','<img>',null])assert.equal(recipeMedia(id).src,unavailableImage);
});
