import { escapeHtml as e } from './party-ui.js';

const illustrations=new Set(['water','juice','soft-drink','sparkling-juice','tea','cocoa','coffee',
  'rakia-grape','rakia-plum','beer','wine-red','wine-white','wine-rose','sparkling-wine','nuggets']);
export const unavailableImage='/food/illustrations/unavailable.svg';
export function recipeMedia(id) {
  if(typeof id!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id))return {src:unavailableImage,illustration:true};
  return illustrations.has(id)?{src:`/food/illustrations/${id}.svg`,illustration:true}
    :{src:`/food/${id}-320.webp`,srcset:`/food/${id}-320.webp 320w, /food/${id}-640.webp 640w`,illustration:false};
}
export function recipeImageMarkup(id,label) {
  const media=recipeMedia(id);
  return `<div class="community-media${media.illustration?' is-illustration':''}"><img src="${media.src}"${media.srcset?` srcset="${media.srcset}" sizes="(max-width:500px) calc(100vw - 40px), (max-width:900px) 45vw, 360px"`:''} alt="${e(label)}${media.illustration?' · илюстрация':''}" width="640" height="320" loading="lazy" decoding="async"><span class="image-unavailable" hidden>Изображението временно не е достъпно</span></div>`;
}
export function recoverRecipeImage(image) {
  const media=image.closest('.community-media');if(!media)return;
  media.classList.add('is-illustration');media.querySelector('.image-unavailable').hidden=false;
  if(image.dataset.fallback){image.hidden=true;return;}
  image.dataset.fallback='true';image.removeAttribute('srcset');image.src=unavailableImage;
  image.alt='Изображението временно не е достъпно';
}
