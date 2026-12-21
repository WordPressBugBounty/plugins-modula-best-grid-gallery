/**
 * Carousel with its stylesheet, as one lazy chunk for a gallery layout
 * compiled outside Lite (Story and Slider, paid-code-to-pro 30). These are the
 * carousel modules the lightbox already imports, so the chunk shares
 * them; Dots is the Slider's only addition.
 *
 * @package
 */
import './fancyappsCarouselStyles';

export {
	Carousel,
	Autoplay,
	Arrows,
	Lazyload,
	Thumbs,
} from '../../modula-lightbox/v1/index.js';
export { Dots } from '../../modula-lightbox/v1/carousel/plugins/dots.js';
