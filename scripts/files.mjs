import {PHONE_LAYERS} from '../src/sparc-phone-layers.js';

export const modules = [
  'sparc-evidence.js', 'sparc-volume-data.js', 'sparc-phone-layers.js', 'sparc-spiral.js', 'sparc-plate.js',
  'sparc-scene.js', 'sparc-motion.js', 'sparc-sensitivity.js', 'sparc-bridge.js'
];
export const atlases = ['sparc-light-maps.webp', 'sparc-survey-fields.webp', 'sparc-phone-fields.webp', 'sparc-phone-angles.webp', 'sparc-phone-sky.webp',
  ...Object.entries(PHONE_LAYERS).flatMap(([id,field])=>field.pages.map((_,i)=>'sparc-phone-volume-'+id+(i?'-'+(i+1):'')+'.webp'))];
export const fonts = ['Barlow-SemiBold.ttf', 'InstrumentSerif-Italic.ttf'];
export const siteOrigin = 'https://brandonfhuang.com';

