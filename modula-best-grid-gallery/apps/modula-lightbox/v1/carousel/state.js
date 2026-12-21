/**
 * The states of a Carousel and of a slide's content.
 *
 * Modified and maintained by Modula (WPChill).
 */

let CarouselState;
let CarouselSlideContentState;

// eslint-disable-next-line no-shadow -- TypeScript's enum form; the minifier inlines a free name.
(function (CarouselState) {
	CarouselState[(CarouselState.Init = 0)] = 'Init';
	CarouselState[(CarouselState.Ready = 1)] = 'Ready';
	CarouselState[(CarouselState.Destroyed = 2)] = 'Destroyed';
})(CarouselState || (CarouselState = {}));
// eslint-disable-next-line no-shadow -- TypeScript's enum form; the minifier inlines a free name.
(function (CarouselSlideContentState) {
	CarouselSlideContentState[(CarouselSlideContentState.Loading = 0)] =
		'Loading';
	CarouselSlideContentState[(CarouselSlideContentState.Loaded = 1)] =
		'Loaded';
	CarouselSlideContentState[(CarouselSlideContentState.Error = 2)] = 'Error';
})(CarouselSlideContentState || (CarouselSlideContentState = {}));

export { CarouselSlideContentState, CarouselState };
