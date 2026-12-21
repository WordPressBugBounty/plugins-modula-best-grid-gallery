/**
 * Classic gallery lightbox. The build writes
 * assets/js/front/modula-lightbox.min.js. It is the generation-6 library.
 */

import { Lightbox } from '../modula-lightbox/v1/lightbox/lightbox.js';
import { Carousel } from '../modula-lightbox/v1/carousel/carousel.js';
import { Panzoom } from '../modula-lightbox/v1/panzoom/panzoom.js';
import { openClassicLightbox } from './open.js';
import '../gallery-shared/lightbox/_lightbox-v1-vendor-scoped.scss';
import '../gallery-shared/lightbox/_modula-lightbox-v1.scss';
import './classic-lightbox.scss';

window.ModulaLightbox = Lightbox;
// Backward compatibility for extensions that read the old global.
window.ModulaFancybox = Lightbox;
window.Carousel = Carousel;
window.Panzoom = Panzoom;
window.modulaOpenClassicLightbox = openClassicLightbox;
