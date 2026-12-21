/******/ (() => { // webpackBootstrap
/******/ 	"use strict";

;// ./node_modules/@babel/runtime/helpers/esm/extends.js
function _extends() {
  return _extends = Object.assign ? Object.assign.bind() : function (n) {
    for (var e = 1; e < arguments.length; e++) {
      var t = arguments[e];
      for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]);
    }
    return n;
  }, _extends.apply(null, arguments);
}
;
;// ./assets/src/js/components/ModulaGallerySearch.js
const {
  useEffect,
  useRef
} = wp.element;
const ModulaGallerySearch = props => {
  const {
    onIdChange,
    id,
    options,
    galleries
  } = props;
  const inputRef = useRef(null);
  useEffect(() => {
    if (!inputRef.current) {
      return undefined;
    }
    const galleriesArray = [];
    if (galleries != undefined && 0 == galleriesArray.length) {
      galleries.forEach(gallery => {
        galleriesArray.push({
          value: gallery.id,
          label: gallery.title.rendered
        });
      });
    }
    const $input = jQuery(inputRef.current);
    $input.selectize({
      valueField: 'value',
      labelField: 'label',
      searchField: ['label', 'value'],
      create: false,
      maxItems: 1,
      placeholder: 'Search for a gallery...',
      preload: true,
      allowEmptyOptions: true,
      closeAfterSelect: true,
      // Portal outside `.modula-block-preview { overflow: hidden }` so the
      // list can scroll without clipping or closing on scrollbar click.
      dropdownParent: 'body',
      dropdownClass: 'selectize-dropdown modula-gallery-picker-dropdown',
      options: options.concat(galleriesArray),
      render: {
        option(item, escape) {
          return '<div>' + '<span className="title">' + item.label + '<span className="name"> (#' + escape(item.value) + ')</span>' + '</div>';
        }
      },
      load(query, callback) {
        if (!query.length) {
          return callback();
        }
        jQuery.ajax({
          url: modulaVars.ajaxURL,
          type: 'GET',
          data: {
            action: 'modula_get_gallery',
            nonce: modulaVars.nonce,
            term: query
          },
          success: res => {
            callback(res);
          }
        });
      },
      onChange: value => {
        onIdChange(value);
      }
    });
    return () => {
      if ($input[0] && $input[0].selectize) {
        $input[0].selectize.destroy();
      }
    };
  }, []);
  return /*#__PURE__*/React.createElement("input", {
    ref: inputRef,
    className: "modula-gallery-input",
    defaultValue: '0' == id ? '' : id
  });
};
/* harmony default export */ const components_ModulaGallerySearch = (ModulaGallerySearch);
;// ./assets/src/js/components/inspector.js


/**
 * WordPress dependencies
 */
const {
  __
} = wp.i18n;
const {
  Fragment
} = wp.element;
const {
  InspectorControls
} = wp.blockEditor;
const {
  Button,
  PanelBody
} = wp.components;

/**
 * Inspector controls
 * @param props
 */
const Inspector = props => {
  const {
    attributes,
    galleries,
    onIdChange
  } = props;
  const {
    id,
    currentSelectize = []
  } = attributes;
  return /*#__PURE__*/React.createElement(Fragment, null, /*#__PURE__*/React.createElement(InspectorControls, null, /*#__PURE__*/React.createElement(PanelBody, {
    title: __('Gallery Settings', 'modula-best-grid-gallery'),
    initialOpen: true
  }, galleries.length > 0 && /*#__PURE__*/React.createElement(Fragment, null, /*#__PURE__*/React.createElement(components_ModulaGallerySearch, {
    id: id,
    key: id,
    value: id,
    options: currentSelectize,
    onIdChange: onIdChange,
    galleries: galleries
  }), id != 0 && /*#__PURE__*/React.createElement(Button, {
    target: "_blank",
    href: modulaVars.adminURL + 'post.php?post=' + id + '&action=edit',
    isSecondary: true
  }, __('Edit gallery', 'modula-best-grid-gallery'))))));
};
/* harmony default export */ const inspector = (wp.components.withFilters('modula.ModulaInspector')(Inspector));
;// ./assets/src/js/utils/captionPlainText.js
/**
 * An image caption as plain text: captions may hold HTML (links, bold text),
 * and the block's editor preview prints text only.
 *
 * @param {string|null|undefined} html Caption HTML.
 * @return {string} Its text, entities decoded, on one line.
 */
function captionPlainText(html) {
  if (!html) {
    return '';
  }

  // DOMParser builds an inert document: nothing in the caption runs or loads.
  const doc = new window.DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style').forEach(element => element.remove());
  // Text on separate lines would otherwise join into one word.
  doc.querySelectorAll('br, p, div, li').forEach(element => {
    element.before(' ');
    element.after(' ');
  });
  return doc.body.textContent.replace(/\s+/g, ' ').trim();
}
;// ./assets/src/js/utils/icons.js
const icons = {};
icons.modula = /*#__PURE__*/React.createElement("svg", {
  xmlns: "http://www.w3.org/2000/svg",
  x: "0px",
  y: "0px",
  viewBox: "364 242.9 312.2 357"
}, /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", {
  d: "M528.1,242.9c8.5,16.9,17,33.8,25.6,50.6c13.4,26.4,26.9,52.7,39.9,79.7c-41.8-23.3-83.6-46.7-125.4-70.1 c0.3-1.9,1.7-2.6,2.7-3.5c17.7-17.7,35.4-35.4,53.1-53c1.1-1.1,2.6-2,3.1-3.7C527.4,242.9,527.8,242.9,528.1,242.9z"
}), /*#__PURE__*/React.createElement("path", {
  d: "M602.3,463.3c11.3-6.9,22.6-13.9,33.9-20.8c5.5-3.4,11.1-6.7,16.5-10.3c2.2-1.4,2.9-1.1,3.5,1.5 c6.4,25.3,13,50.6,19.6,75.8c0.6,2.2,1,3.7-2.4,3.5c-46.7-2.1-93.5-4.1-140.2-6.1c-0.2,0-0.3-0.1-0.5-0.2c0.5-1.7,2.1-2,3.3-2.7 c20-12.3,39.9-24.7,60-36.8c3.4-2.1,5.1-3.7,4.8-8.5c-1.4-21.3-1.8-42.6-2.6-63.9c-0.9-24.1-1.8-48.3-2.8-72.4 c-0.2-6.1-0.2-6.1,5.5-4.6c23.8,6.2,47.6,12.5,71.5,18.5c3.9,1,4.2,1.9,2.1,5.4c-23.4,38.5-46.7,77.1-70,115.7c-1,1.7-2,3.4-3,5.1 C601.7,462.8,602,463,602.3,463.3z"
}), /*#__PURE__*/React.createElement("path", {
  d: "M372.8,326.9c48,2.6,95.8,5.1,143.9,7.7c-0.9,2-2.5,2.3-3.7,3.1c-38.6,23.2-77.3,46.4-115.9,69.6c-3,1.8-4.3,2.6-5.4-1.9 c-5.9-24.9-12.2-49.7-18.3-74.6C373.1,329.6,373,328.4,372.8,326.9z"
}), /*#__PURE__*/React.createElement("path", {
  d: "M517.6,599.9c-23.2-43.7-45.9-86.6-69.2-130.5c2.3,1.2,3.5,1.8,4.7,2.4c39.8,21.5,79.5,43.1,119.3,64.5 c3.2,1.7,4.1,2.5,1,5.6c-17.7,17.8-35.2,35.9-52.8,53.9C519.7,596.9,518.9,598.2,517.6,599.9z"
}), /*#__PURE__*/React.createElement("path", {
  d: "M364.9,505.1c26.6-40.5,53.1-80.8,79.7-121.3c1.3,1.3,0.9,2.5,0.9,3.6c0,46-0.1,92-0.1,137.9c0,3.1-0.2,4.5-4,3.3 c-24.9-7.7-49.9-15.2-74.9-22.8C366,505.8,365.7,505.5,364.9,505.1z"
})));
icons.remove = /*#__PURE__*/React.createElement("svg", {
  width: "24",
  height: "24",
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 24 24",
  role: "img",
  "aria-hidden": "true",
  focusable: "false"
}, /*#__PURE__*/React.createElement("path", {
  d: "M13 11.9l3.3-3.4-1.1-1-3.2 3.3-3.2-3.3-1.1 1 3.3 3.4-3.5 3.6 1 1L12 13l3.5 3.5 1-1z"
}));
icons.replace = /*#__PURE__*/React.createElement("svg", {
  width: "24",
  height: "24",
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 24 24",
  role: "img",
  "aria-hidden": "true",
  focusable: "false"
}, /*#__PURE__*/React.createElement("path", {
  d: "M20.1 5.1L16.9 2 6.2 12.7l-1.3 4.4 4.5-1.3L20.1 5.1zM4 20.8h8v-1.5H4v1.5z"
}));
icons.chevronLeft = /*#__PURE__*/React.createElement("svg", {
  width: "24",
  height: "24",
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 24 24",
  role: "img",
  "aria-hidden": "true",
  focusable: "false"
}, /*#__PURE__*/React.createElement("path", {
  d: "M14.6 7l-1.2-1L8 12l5.4 6 1.2-1-4.6-5z"
}));
icons.chevronRight = /*#__PURE__*/React.createElement("svg", {
  width: "24",
  height: "24",
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 24 24",
  role: "img",
  "aria-hidden": "true",
  focusable: "false"
}, /*#__PURE__*/React.createElement("path", {
  d: "M10.6 6L9.4 7l4.6 5-4.6 5 1.2 1 5.4-6z"
}));
icons.twitter = /*#__PURE__*/React.createElement("svg", {
  "aria-hidden": "true",
  "data-prefix": "fab",
  "data-icon": "twitter",
  className: "svg-inline--fa fa-twitter fa-w-16",
  role: "img",
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 512 512",
  width: "512px",
  height: "512px",
  clipRule: "evenodd",
  baseProfile: "basic"
}, /*#__PURE__*/React.createElement("polygon", {
  fill: "currentColor",
  points: "437.333,64 105.245,448 66.867,448 393.955,64"
}), /*#__PURE__*/React.createElement("polygon", {
  fill: "#1da1f2",
  fillRule: "evenodd",
  points: "332.571,448 83.804,74.667 178.804,74.667 427.571,448",
  clipRule: "evenodd"
}), /*#__PURE__*/React.createElement("path", {
  fill: "#fff",
  d: "M168.104,96l219.628,320h-43.733L121.371,96H168.104 M184.723,64H61.538l263.542,384h121.185L184.723,64L184.723,64z"
}));
icons.facebook = /*#__PURE__*/React.createElement("svg", {
  "aria-hidden": "true",
  "data-prefix": "fab",
  "data-icon": "facebook-f",
  className: "svg-inline--fa fa-facebook-f fa-w-9",
  role: "img",
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 264 512"
}, /*#__PURE__*/React.createElement("path", {
  fill: "currentColor",
  d: "M76.7 512V283H0v-91h76.7v-71.7C76.7 42.4 124.3 0 193.8 0c33.3 0 61.9 2.5 70.2 3.6V85h-48.2c-37.8 0-45.1 18-45.1 44.3V192H256l-11.7 91h-73.6v229"
}));
icons.whatsapp = /*#__PURE__*/React.createElement("svg", {
  "aria-hidden": "true",
  focusable: "false",
  preserveAspectRatio: "xMidYMid meet",
  viewBox: "0 0 1536 1600"
}, /*#__PURE__*/React.createElement("path", {
  d: "M985 878q13 0 97.5 44t89.5 53q2 5 2 15q0 33-17 76q-16 39-71 65.5T984 1158q-57 0-190-62q-98-45-170-118T476 793q-72-107-71-194v-8q3-91 74-158q24-22 52-22q6 0 18 1.5t19 1.5q19 0 26.5 6.5T610 448q8 20 33 88t25 75q0 21-34.5 57.5T599 715q0 7 5 15q34 73 102 137q56 53 151 101q12 7 22 7q15 0 54-48.5t52-48.5zm-203 530q127 0 243.5-50t200.5-134t134-200.5t50-243.5t-50-243.5T1226 336t-200.5-134T782 152t-243.5 50T338 336T204 536.5T154 780q0 203 120 368l-79 233l242-77q158 104 345 104zm0-1382q153 0 292.5 60T1315 247t161 240.5t60 292.5t-60 292.5t-161 240.5t-240.5 161t-292.5 60q-195 0-365-94L0 1574l136-405Q28 991 28 780q0-153 60-292.5T249 247T489.5 86T782 26z",
  fill: "currentColor"
}));
icons.pinterest = /*#__PURE__*/React.createElement("svg", {
  "aria-hidden": "true",
  "data-prefix": "fab",
  "data-icon": "pinterest-p",
  className: "svg-inline--fa fa-pinterest-p fa-w-12",
  role: "img",
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 384 512"
}, /*#__PURE__*/React.createElement("path", {
  fill: "currentColor",
  d: "M204 6.5C101.4 6.5 0 74.9 0 185.6 0 256 39.6 296 63.6 296c9.9 0 15.6-27.6 15.6-35.4 0-9.3-23.7-29.1-23.7-67.8 0-80.4 61.2-137.4 140.4-137.4 68.1 0 118.5 38.7 118.5 109.8 0 53.1-21.3 152.7-90.3 152.7-24.9 0-46.2-18-46.2-43.8 0-37.8 26.4-74.4 26.4-113.4 0-66.2-93.9-54.2-93.9 25.8 0 16.8 2.1 35.4 9.6 50.7-13.8 59.4-42 147.9-42 209.1 0 18.9 2.7 37.5 4.5 56.4 3.4 3.8 1.7 3.4 6.9 1.5 50.4-69 48.6-82.5 71.4-172.8 12.3 23.4 44.1 36 69.3 36 106.2 0 153.9-103.5 153.9-196.8C384 71.3 298.2 6.5 204 6.5z"
}));
icons.linkedin = /*#__PURE__*/React.createElement("svg", {
  "aria-hidden": "true",
  focusable: "false",
  "data-prefix": "fab",
  "data-icon": "linkedin-in",
  className: "svg-inline--fa fa-linkedin-in fa-w-14",
  role: "img",
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 448 512"
}, /*#__PURE__*/React.createElement("path", {
  fill: "currentColor",
  d: "M100.28 448H7.4V148.9h92.88zM53.79 108.1C24.09 108.1 0 83.5 0 53.8a53.79 53.79 0 0 1 107.58 0c0 29.7-24.1 54.3-53.79 54.3zM447.9 448h-92.68V302.4c0-34.7-.7-79.2-48.29-79.2-48.29 0-55.69 37.7-55.69 76.7V448h-92.78V148.9h89.08v40.8h1.3c12.4-23.5 42.69-48.3 87.88-48.3 94 0 111.28 61.9 111.28 142.3V448z"
}));
icons.email = /*#__PURE__*/React.createElement("svg", {
  xmlns: "http://www.w3.org/2000/svg",
  width: "24",
  height: "24",
  viewBox: "0 0 24 24"
}, /*#__PURE__*/React.createElement("path", {
  d: "M0 3v18h24v-18h-24zm6.623 7.929l-4.623 5.712v-9.458l4.623 3.746zm-4.141-5.929h19.035l-9.517 7.713-9.518-7.713zm5.694 7.188l3.824 3.099 3.83-3.104 5.612 6.817h-18.779l5.513-6.812zm9.208-1.264l4.616-3.741v9.348l-4.616-5.607z",
  fill: "currentColor"
}));
icons.chevronRightFancy = /*#__PURE__*/React.createElement("svg", {
  xmlns: "http://www.w3.org/2000/svg",
  width: "16",
  height: "16",
  fill: "currentColor",
  className: "bi bi-chevron-right",
  viewBox: "0 0 16 16"
}, /*#__PURE__*/React.createElement("path", {
  fillRule: "evenodd",
  d: "M4.646 1.646a.5.5 0 0 1 .708 0l6 6a.5.5 0 0 1 0 .708l-6 6a.5.5 0 0 1-.708-.708L10.293 8 4.646 2.354a.5.5 0 0 1 0-.708z"
}));
/* harmony default export */ const utils_icons = (icons);
;// ./assets/src/js/components/ModulaGalleryImageInner.js


const {
  Fragment: ModulaGalleryImageInner_Fragment
} = wp.element;
const ModulaGalleryImageInner = props => {
  const {
    settings,
    img,
    hideTitle,
    hideDescription,
    hideSocial,
    index
  } = props;
  const legacyHover = !settings.hover_builder || typeof settings.hover_builder !== 'object';
  const effectArray = ['tilt_1', 'tilt_3', 'tilt_7'],
    overlayArray = ['tilt_3', 'tilt_7'],
    svgArray = ['tilt_1', 'tilt_7'],
    jtgBody = ['lily', 'centered-bottom', 'sadie', 'ruby', 'bubba', 'dexter', 'chico', 'ming'];
  return [/*#__PURE__*/React.createElement(ModulaGalleryImageInner_Fragment, {
    key: index
  }, legacyHover && effectArray.includes(settings.effect) && /*#__PURE__*/React.createElement("div", {
    className: "tilter__deco tilter__deco--shine"
  }, /*#__PURE__*/React.createElement("div", null)), legacyHover && overlayArray.includes(settings.effect) && /*#__PURE__*/React.createElement("div", {
    className: "tilter__deco tilter__deco--overlay"
  }), legacyHover && svgArray.includes(settings.effect) && /*#__PURE__*/React.createElement("div", {
    className: "tilter__deco tilter__deco--lines"
  }), /*#__PURE__*/React.createElement("div", {
    className: "figc"
  }, /*#__PURE__*/React.createElement("div", {
    className: "figc-inner"
  }, '0' == settings.hide_title && !hideTitle && /*#__PURE__*/React.createElement("div", {
    className: 'modula-title'
  }, " ", img.title, " "), /*#__PURE__*/React.createElement("div", {
    className: legacyHover && jtgBody.includes(settings.effect) ? 'modula-body' : ''
  }, '0' == settings.hide_description && !hideDescription && /*#__PURE__*/React.createElement("p", {
    className: "description"
  }, ' ', captionPlainText(img.description), ' '), !hideSocial && '1' == settings.enableSocial && /*#__PURE__*/React.createElement("div", {
    className: "modula-social"
  }, '1' == settings.enableTwitter && /*#__PURE__*/React.createElement("a", {
    className: "modula-icon-twitter",
    href: "#"
  }, ' ', utils_icons.twitter, ' '), '1' == settings.enableFacebook && /*#__PURE__*/React.createElement("a", {
    className: "modula-icon-facebook",
    href: "#"
  }, ' ', utils_icons.facebook, ' '), '1' == settings.enableWhatsapp && /*#__PURE__*/React.createElement("a", {
    className: "modula-icon-whatsapp",
    href: "#"
  }, ' ', utils_icons.whatsapp, ' '), '1' == settings.enableLinkedin && /*#__PURE__*/React.createElement("a", {
    className: "modula-icon-linkedin",
    href: "#"
  }, ' ', utils_icons.linkedin, ' '), '1' == settings.enablePinterest && /*#__PURE__*/React.createElement("a", {
    className: "modula-icon-pinterest",
    href: "#"
  }, ' ', utils_icons.pinterest, ' '), '1' == settings.enableEmail && /*#__PURE__*/React.createElement("a", {
    className: "modula-icon-email",
    href: "#"
  }, ' ', utils_icons.email, ' '))))))];
};
/* harmony default export */ const components_ModulaGalleryImageInner = (ModulaGalleryImageInner);
;// ./assets/src/js/utils/buildModulaItemHoverClassNames.js
/**
 * Gallery item outer classes: composable hover v2 (`hover_builder`) or legacy `effect-*`.
 *
 * @param {Record<string, unknown>} settings Block / gallery settings (flat).
 * @return {string} Space-separated classes (includes `modula-item`).
 */

/** Layouts that never use below-image captions (keep hover title/caption slots). */
const GALLERY_TYPES_WITHOUT_BELOW_IMAGE_CAPTIONS = ['story', 'bnb', 'parallax-masonry'];
function buildModulaItemHoverClassNames(settings) {
  const galleryType = String(settings?.type || '').trim();
  if (galleryType === 'story') {
    return 'modula-item';
  }
  const captionBelow = settings?.contentPlacement === 'below-image' && !GALLERY_TYPES_WITHOUT_BELOW_IMAGE_CAPTIONS.includes(galleryType);
  const hb = settings?.hover_builder;
  if (hb && typeof hb === 'object') {
    const parts = ['modula-item', 'modula-hover-v2', 'modula-hover-v2--free-slots'];
    let card = typeof hb.cardTreatment === 'string' ? hb.cardTreatment : '';
    const dimRaw = hb.dimOverlay;
    let dimOn = dimRaw === true || dimRaw === 1 || dimRaw === '1';
    if (card === 'dim') {
      dimOn = true;
      card = 'none';
    }
    if (card && card !== 'none') {
      parts.push(`modula-hover-card--${card}`);
    }
    if (dimOn) {
      parts.push('modula-hover-card--dim-addon');
    }
    const slots = [['title', 'titleEnter', 'titleVisibility'], ['caption', 'captionEnter', 'captionVisibility'], ['social', 'socialEnter', 'socialVisibility']];
    for (const [slot, enterKey, visibilityKey] of slots) {
      if (captionBelow && (slot === 'title' || slot === 'caption')) {
        continue;
      }
      const vis = typeof hb[visibilityKey] === 'string' ? hb[visibilityKey] : 'on-hover';
      if (vis === 'on-hover') {
        parts.push(`modula-hover-visibility--${slot}--on-hover`);
      } else if (vis === 'always' || vis === 'hide-on-hover' || vis === 'hidden') {
        parts.push(`modula-hover-visibility--${slot}--${vis}`);
      }
      const ent = typeof hb[enterKey] === 'string' ? hb[enterKey] : '';
      if (vis === 'on-hover' && ent && ent !== 'none') {
        parts.push(`modula-hover-enter--${slot}--${ent}`);
      }
      if (vis === 'hide-on-hover' && ent && ent !== 'none') {
        parts.push(`modula-hover-exit--${slot}--${ent}`);
      }
    }
    return parts.join(' ');
  }
  const effect = typeof settings?.effect === 'string' && settings.effect !== '' ? settings.effect : 'none';
  if (effect !== 'none') {
    return `modula-item effect-${effect}`;
  }
  return 'modula-item';
}
;// ./assets/src/js/components/ModulaGalleryImage.js


const ModulaGalleryImage = props => {
  const {
    settings,
    effectCheck
  } = props.attributes;
  const {
    img,
    index
  } = props;
  const hoverClasses = buildModulaItemHoverClassNames(settings);
  let itemClassNames = hoverClasses;
  if (settings.type === 'slider') {
    const extra = hoverClasses.replace(/^modula-item\s+/, '').trim();
    itemClassNames = `modula-item f-carousel__slide${extra ? ` ${extra}` : ''}`;
  }
  const hasHoverBuilder = settings.hover_builder && typeof settings.hover_builder === 'object';
  const renderMedia = () => {
    if (!img.video_template || img.video_template !== '1' || !img.video_type) {
      // Return image element if video_template is not defined or is not '1'
      return /*#__PURE__*/React.createElement("img", {
        className: "modula-image pic",
        "data-id": img.id,
        "data-full": img.src,
        "data-src": img.src,
        "data-valign": "middle",
        "data-halign": "center",
        width: img.img_width,
        height: img.img_height,
        src: img.src
      });
    } else if (img.video_template == '1' && 'undefined' !== typeof img.video_thumbnail && '' != img.video_thumbnail) {
      // Return image thumbnail of video
      return /*#__PURE__*/React.createElement("img", {
        className: "modula-image pic",
        "data-id": img.id,
        "data-full": img.src,
        "data-src": img.video_thumbnail,
        "data-valign": "middle",
        "data-halign": "center",
        src: img.video_thumbnail
      });
    } else if (img.video_type === 'hosted') {
      // Return video element if video_type is 'hosted'
      return /*#__PURE__*/React.createElement("div", {
        className: "video-sizer"
      }, /*#__PURE__*/React.createElement("video", {
        controls: true
      }, /*#__PURE__*/React.createElement("source", {
        src: img.src,
        type: "video/mp4"
      }), "Your browser does not support the video tag."));
    } else if (img.video_type === 'iframe') {
      // Return iframe element if video_type is 'iframe'
      return /*#__PURE__*/React.createElement("div", {
        className: "video-sizer"
      }, /*#__PURE__*/React.createElement("iframe", {
        src: img.src,
        frameBorder: "0",
        allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
        allowFullScreen: true
      }));
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: itemClassNames,
    "data-width": img['data-width'] ? img['data-width'] : '2',
    "data-height": img['data-height'] ? img['data-height'] : '2'
  }, /*#__PURE__*/React.createElement("div", {
    className: "modula-item-overlay"
  }), /*#__PURE__*/React.createElement("div", {
    className: "modula-item-content"
  }, renderMedia(), settings.type !== 'slider' && /*#__PURE__*/React.createElement(components_ModulaGalleryImageInner, {
    settings: settings,
    img: img,
    index: index,
    key: index,
    hideTitle: hasHoverBuilder ? false : !(effectCheck && effectCheck.title),
    hideDescription: hasHoverBuilder ? false : !(effectCheck && effectCheck.description),
    hideSocial: hasHoverBuilder ? false : !(effectCheck && effectCheck.social),
    effectCheck: effectCheck
  })));
};
/* harmony default export */ const components_ModulaGalleryImage = (wp.components.withFilters('modula.ModulaGalleryImage')(ModulaGalleryImage));
;// ./assets/src/js/components/ModulaStyle.js
const ModulaStyle = props => {
  const {
    id,
    settings
  } = props;
  const useLegacyEffectStyles = !settings.hover_builder || typeof settings.hover_builder !== 'object';
  let style = ``;
  if ('grid' == settings.type) {
    if ('automatic' != settings.grid_type) {
      style += `#modula-${id}.modula-gallery .modula-item, .modula-gallery .modula-grid-sizer { width: calc(${100 / settings.grid_type}% - ${settings.gutter - settings.gutter / settings.grid_type}px) !important}`;
    }
  }
  if ('0' != settings.borderSize) {
    style += `#modula-${id} .modula-item {
			border: ${settings.borderSize}px solid ${settings.borderColor};
		}`;
  }
  if ('0' != settings.borderRadius) {
    style += `#modula-${id} .modula-item {
			border-radius: ${settings.borderRadius}px;
		}`;
  }
  if ('0' != settings.shadowSize) {
    style += `#modula-${id} .modula-item {
			box-shadow: ${settings.shadowColor} 0px 0px ${settings.shadowSize}px;
		}`;
  }
  if ('#ffffff' != settings.socialIconColor) {
    style += `#modula-${id} .modula-item .modula-social a {
			color: ${settings.socialIconColor};
		}`;
  }
  if ('16' != settings.socialIconSize) {
    style += `#modula-${id} .modula-item .modula-social svg {
			height: ${settings.socialIconSize}px;
			width: ${settings.socialIconSize}px;
		}`;
  }
  if ('10' != settings.socialIconPadding) {
    style += `#modula-${id} .modula-item .modula-social a:not(:last-child) {
			margin-right: ${settings.socialIconPadding}px;
		}`;
  }
  style += `#modula-${id} .modula-item .caption {
		background-color: ${settings.captionColor};
	}`;
  if ('' != settings.captionColor) {
    style += `#modula-${id} .modula-item .figc {
			color: ${settings.captionColor};
		}`;
  }
  if ('' != settings.titleFontSize && '0' != settings.titleFontSize) {
    style += `#modula-${id} .modula-item .figc .modula-title {
			font-size: ${settings.titleFontSize}px;
		}`;
  }
  if ('' != settings.captionFontSize && '0' != settings.captionFontSize) {
    style += `#modula-${id} .modula-item .figc p.description {
			font-size: ${settings.captionFontSize}px;
		}`;
  }
  style += `#modula-${id} .modula-items .figc p.description {
			color: ${settings.captionColor};
	}`;
  if ('' != settings.titleColor) {
    style += `#modula-${id} .modula-items .figc .modula-title {
			color: ${settings.titleColor};
		}`;
  } else {
    style += `#modula-${id} .modula-items .figc .modula-title {
			color: ${settings.captionColor};
		}`;
  }
  style += `#modula-${id}.modula-gallery .modula-item > a, #modula-${id}.modula-gallery .modula-item, #modula-${id}.modula-gallery .modula-item-content > a:not(.modula-no-follow){
		cursor: ${settings.cursor};
	}`;

  // SEE ABOUT LOADED EFFECT IF WE NEED TO ADD OR NOTTTTTTTTTTTTTT #REMINDER

  if ('custom-grid' != settings.type || 'slider' != settings.type) {
    style += `#modula-${id} {
		width: ${settings.width};
		margin : 0 auto;
		}`;
    if (props.imagesCount == 0) {
      style += `#modula-${id} .modula-items {
				height: 100px;
			}`;
    } else if ('grid' != settings.type && 'slider' != settings.type && 'bnb' != settings.type) {
      style += `#modula-${id} .modula-items {
				height: ${settings.height[0]}px;
			}`;
    } else if ('slider' == settings.type) {
      style += `#modula-${id} .modula-items {
				height: auto;
			}`;
    }
  }
  if (undefined != settings.style && 0 != settings.style.length) {
    style += `${settings.style}`;
  }

  //RESPONSIVE FIXES
  let mobileStyle = ``;
  if ('' != settings.mobileTitleFontSize && 0 != settings.mobileTitleFontSize) {
    mobileStyle += `#modula-${id} .modula-item .figc .modula-title {
			font-size: ${settings.mobileTitleFontSize}px
		}`;
  }
  mobileStyle += `#modula-${id} .modula-items .figc p.description {
		color: ${settings.captionColor};
		font-size: ${settings.mobileCaptionFontSize}px;
	}`;
  style += `@media screen and (max-width:480px){
		${mobileStyle}
		}`;
  if (useLegacyEffectStyles) {
    if ('none' == settings.effect) {
      style += `#modula-${id} .modula-items .modula-item:hover img {
			opacity: 1;
		}`;
    }
    style += `#modula-${id}.modula .modula-items .modula-item .modula-item-overlay,   #modula-${id}.modula .modula-items .modula-item.effect-layla,   #modula-${id}.modula .modula-items .modula-item.effect-ruby,  #modula-${id}.modula .modula-items .modula-item.effect-bubba,  #modula-${id}.modula .modula-items .modula-item.effect-sarah,  #modula-${id}.modula .modula-items .modula-item.effect-milo,  #modula-${id}.modula .modula-items .modula-item.effect-julia,  #modula-${id}.modula .modula-items .modula-item.effect-hera,  #modula-${id}.modula .modula-items .modula-item.effect-winston,  #modula-${id}.modula .modula-items .modula-item.effect-selena,  #modula-${id}.modula .modula-items .modula-item.effect-terry,  #modula-${id}.modula .modula-items .modula-item.effect-phoebe,  #modula-${id}.modula .modula-items} .modula-item.effect-apollo,  #modula-${id}.modula .modula-items .modula-item.effect-steve,  #modula-${id}.modula .modula-items .modula-item.effect-ming{ 
		background-color: ${settings.hoverColor};
	}`;
    style += `#modula-${id}.modula .modula-items .modula-item.effect-oscar {
		background: -webkit-linear-gradient(45deg, ${settings.hoverColor} 0, #9b4a1b 40%, ${settings.hoverColor} 100%);
		background: linear-gradient(45deg, ${settings.hoverColor} 0, #9b4a1b 40%, ${settings.hoverColor} 100%);
	}`;
    style += `#modula-${id}.modula .modula-items .modula-item.effect-roxy {
		background: -webkit-linear-gradient(45deg, ${settings.hoverColor} 0, #05abe0 100%);
		background: linear-gradient(45deg, ${settings.hoverColor} 0, #05abe0 100%);
	}`;
    style += `#modula-${id}.modula .modula-items .modula-item.effect-dexter {
		background: -webkit-linear-gradient(top, ${settings.hoverColor} 0, rgba(104,60,19,1) 100%);
		background: linear-gradient(top, ${settings.hoverColor} 0, rgba(104,60,19,1) 100%);
	}`;
    style += `#modula-${id}.modula .modula-items .modula-item.effect-jazz {
		background: -webkit-linear-gradient(-45deg, ${settings.hoverColor} 0, #f33f58 100%);
		background: linear-gradient(-45deg, ${settings.hoverColor} 0, #f33f58 100%);
	}`;
    style += `#modula-${id}.modula .modula-items .modula-item.effect-lexi {
		background: -webkit-linear-gradient(-45deg, ${settings.hoverColor} 0, #fff 100%);
		background: linear-gradient(-45deg, ${settings.hoverColor} 0, #fff 100%);
	}`;
    style += `#modula-${id}.modula .modula-items .modula-item.effect-duke {
		background: -webkit-linear-gradient(-45deg, ${settings.hoverColor} 0, #cc6055 100%);
		background: linear-gradient(-45deg, ${settings.hoverColor} 0, #cc6055 100%);
	}`;
    if (settings.hoverOpacity <= 100 && 'none' != settings.effect) {
      style += `#modula-${id}.modula .modula-items .modula-item:hover img {
			opacity: ${1 - settings.hoverOpacity / 100} ;
		}`;
    }
    style += `#modula-${id}.modula-gallery .modula-item.effect-terry .modula-social a:not(:last-child) {
		margin-bottom: ${settings.socialIconPadding}px;
	}`;
  } else {
    style += `#modula-${id} .modula-item.modula-hover-v2 .modula-item-overlay {
			background-color: ${settings.hoverColor};
		}`;
  }
  if ('default' != settings.titleFontWeight) {
    style += `#modula-${id}.modula .modula-items .modula-item .modula-title {
			font-weight : ${settings.titleFontWeight};
		}`;
  }
  if ('default' != settings.captionFontWeight) {
    style += `#modula-${id}.modula .modula-items .modula-item p.description {
			font-weight : ${settings.captionFontWeight};
		}`;
  }
  if ('slider' == settings.type) {
    if ('true' == jQuery('[aria-label=Settings]').attr('aria-expanded')) {
      style += `#modula-${id} {
					width: 800px;
					}`;
    } else {
      style += `#modula-${id} {
			width: 1100px;
			}`;
    }
    style += `#modula-${id} .modula-items {
		height: auto;
		}`;
    style += `#modula-${id} .modula-item {
		background-color: transparent;
		transform: none;
		}`;
  }
  if (undefined != settings.filters && settings.filters.length > 1) {
    style += `#modula-${id}.modula-gallery .filters {
			text-align: ${settings.filterTextAlignment};
		}`;
  }
  if ('bnb' == settings.type) {
    style += `#modula-${id}.modula.modula-gallery-bnb .modula_bnb_main_wrapper{flex-basis: calc( 50% - ` + settings.gutter / 2 + `px );}`;
    style += `#modula-${id}.modula.modula-gallery-bnb .modula_bnb_items_wrapper{flex-basis: calc( 50% - ` + settings.gutter / 2 + `px );gap: ` + settings.gutter + `px;}`;
  }
  style += `#modula-${id}.modula.modula-gallery.modula-gallery-initialized .modula-item-content{opacity:1;}`;
  return /*#__PURE__*/React.createElement("style", {
    dangerouslySetInnerHTML: {
      __html: `
      				${style}
    				`
    }
  });
};
/* harmony default export */ const components_ModulaStyle = (ModulaStyle);
;// ./assets/src/js/components/ModulaItemsExtraComponent.js
const ModulaItemsExtraComponent = props => {
  return null;
};
/* harmony default export */ const components_ModulaItemsExtraComponent = (wp.components.withFilters('modula.ModulaItemsExtraComponent')(ModulaItemsExtraComponent));
;// ./assets/src/js/components/ModulaGallery.js

const {
  Fragment: ModulaGallery_Fragment,
  useEffect: ModulaGallery_useEffect,
  useRef: ModulaGallery_useRef
} = wp.element;



const ModulaGallery = props => {
  const {
    images,
    jsConfig,
    id
  } = props.attributes;
  const {
    settings,
    checkHoverEffect,
    modulaRun,
    modulaCarouselRun,
    galleryElRef
  } = props;
  const galleryRef = ModulaGallery_useRef(null);
  ModulaGallery_useEffect(() => {
    if (galleryRef.current) {
      galleryRef.current = true;
      return;
    }
    if (settings !== undefined && (!settings.hover_builder || typeof settings.hover_builder !== 'object')) {
      checkHoverEffect(settings.effect);
    }
    if ('slider' !== settings.type) {
      modulaRun(jsConfig);
    } else {
      modulaCarouselRun();
    }
  }, []);
  let galleryClassNames = 'modula modula-gallery ';
  let itemsClassNames = 'modula-items';
  if (settings.type == 'creative-gallery') {
    galleryClassNames += 'modula-creative-gallery';
  } else if (settings.type == 'polaroid') {
    galleryClassNames += 'modula-polaroid-gallery';
  } else if (settings.type == 'custom-grid') {
    galleryClassNames += 'modula-custom-grid';
  } else if (settings.type == 'slider') {
    galleryClassNames = 'modula-slider';
  } else if (settings.type == 'bnb') {
    galleryClassNames += 'modula-gallery-bnb';
  } else {
    galleryClassNames += 'modula-columns';
    itemsClassNames += ' grid-gallery';
    if (settings.grid_type == 'automatic') {
      itemsClassNames += ' justified-gallery';
    }
  }
  return /*#__PURE__*/React.createElement(ModulaGallery_Fragment, null, /*#__PURE__*/React.createElement(components_ModulaStyle, {
    id: id,
    settings: settings
  }), /*#__PURE__*/React.createElement("div", {
    id: `modula-${id}`,
    ref: galleryElRef,
    className: `${galleryClassNames} ${props.attributes.modulaDivClassName != undefined ? props.attributes.modulaDivClassName : ''}`,
    "data-config": JSON.stringify(jsConfig)
  }, settings.type == 'grid' && 'automatic' != settings.grid_type && /*#__PURE__*/React.createElement("div", {
    className: "modula-grid-sizer"
  }, " "), /*#__PURE__*/React.createElement(components_ModulaItemsExtraComponent, _extends({}, props, {
    position: 'top'
  })), /*#__PURE__*/React.createElement("div", {
    className: itemsClassNames
  }, images.length > 0 && /*#__PURE__*/React.createElement(ModulaGallery_Fragment, null, settings.type === 'bnb' ? /*#__PURE__*/React.createElement(ModulaGallery_Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "modula_bnb_main_wrapper"
  }, /*#__PURE__*/React.createElement(components_ModulaGalleryImage, _extends({}, props, {
    img: images[0],
    key: images[0].id,
    index: 0
  }))), /*#__PURE__*/React.createElement("div", {
    className: "modula_bnb_items_wrapper"
  }, images.slice(1).map((img, index) => /*#__PURE__*/React.createElement(components_ModulaGalleryImage, _extends({}, props, {
    img: img,
    key: img.id,
    index: index + 1
  }))))) : images.map((img, index) => img.id ? /*#__PURE__*/React.createElement(components_ModulaGalleryImage, _extends({}, props, {
    img: img,
    key: img.id,
    index: index
  })) : null))), /*#__PURE__*/React.createElement(components_ModulaItemsExtraComponent, _extends({}, props, {
    position: 'bottom'
  }))));
};
/* harmony default export */ const components_ModulaGallery = (wp.components.withFilters('modula.modulaGallery')(ModulaGallery));
;// ./assets/src/js/components/ModulaThumbnails.js
/**
 * The preview of a gallery type the layout script cannot draw: every photo as a
 * thumbnail, placed by CSS alone.
 *
 * @param {Object}        props
 * @param {Array<Object>} props.images Gallery items, as the REST API returns them.
 */
const ModulaThumbnails = ({
  images
}) => /*#__PURE__*/React.createElement("div", {
  className: "modula-block-preview--images"
}, images.filter(img => img.id).map(img => {
  const src = '1' === img.video_template ? img.video_thumbnail : img.src;
  return /*#__PURE__*/React.createElement("div", {
    className: "modula-preview-image-wrap",
    key: img.id
  }, src && /*#__PURE__*/React.createElement("img", {
    src: src,
    alt: img.alt || ''
  }));
}));
/* harmony default export */ const components_ModulaThumbnails = (ModulaThumbnails);
;// external "React"
const external_React_namespaceObject = React;
;// ./node_modules/@wordpress/hooks/build-module/validateNamespace.mjs
// packages/hooks/src/validateNamespace.ts
/**
* Validate a namespace string.
*
* @param namespace The namespace to validate - should take the form
*                  `vendor/plugin/function`.
*
* @return Whether the namespace is valid.
*/
function validateNamespace(namespace) {
	if ("string" !== typeof namespace || "" === namespace) {
		console.error("The namespace must be a non-empty string.");
		return false;
	}
	if (!/^[a-zA-Z][a-zA-Z0-9_.\-\/]*$/.test(namespace)) {
		console.error("The namespace can only contain numbers, letters, dashes, periods, underscores and slashes.");
		return false;
	}
	return true;
}
;

//# sourceMappingURL=validateNamespace.mjs.map
;// ./node_modules/@wordpress/hooks/build-module/validateHookName.mjs
// packages/hooks/src/validateHookName.ts
/**
* Validate a hookName string.
*
* @param hookName The hook name to validate. Should be a non empty string containing
*                 only numbers, letters, dashes, periods and underscores. Also,
*                 the hook name cannot begin with `__`.
*
* @return Whether the hook name is valid.
*/
function validateHookName(hookName) {
	if ("string" !== typeof hookName || "" === hookName) {
		console.error("The hook name must be a non-empty string.");
		return false;
	}
	if (/^__/.test(hookName)) {
		console.error("The hook name cannot begin with `__`.");
		return false;
	}
	if (!/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(hookName)) {
		console.error("The hook name can only contain numbers, letters, dashes, periods and underscores.");
		return false;
	}
	return true;
}
;

//# sourceMappingURL=validateHookName.mjs.map
;// ./node_modules/@wordpress/hooks/build-module/createAddHook.mjs


// packages/hooks/src/createAddHook.ts
/**
* Returns a function which, when invoked, will add a hook.
*
* @param hooks    Hooks instance.
* @param storeKey
*
* @return  Function that adds a new hook.
*/
function createAddHook(hooks, storeKey) {
	return function addHook(hookName, namespace, callback, priority = 10) {
		const hooksStore = hooks[storeKey];
		if (!validateHookName(hookName)) return;
		if (!validateNamespace(namespace)) return;
		if ("function" !== typeof callback) {
			console.error("The hook callback must be a function.");
			return;
		}
		if ("number" !== typeof priority) {
			console.error("If specified, the hook priority must be a number.");
			return;
		}
		const handler = {
			callback,
			priority,
			namespace
		};
		if (hooksStore[hookName]) {
			const handlers = hooksStore[hookName].handlers;
			let i;
			for (i = handlers.length; i > 0; i--) if (priority >= handlers[i - 1].priority) break;
			if (i === handlers.length) handlers[i] = handler;
			else handlers.splice(i, 0, handler);
			hooksStore.__current.forEach((hookInfo) => {
				if (hookInfo.name === hookName && hookInfo.currentIndex >= i) hookInfo.currentIndex++;
			});
		} else hooksStore[hookName] = {
			handlers: [handler],
			runs: 0
		};
		if (hookName !== "hookAdded") hooks.doAction("hookAdded", hookName, namespace, callback, priority);
	};
}
;

//# sourceMappingURL=createAddHook.mjs.map
;// ./node_modules/@wordpress/hooks/build-module/createRemoveHook.mjs


// packages/hooks/src/createRemoveHook.ts
function createRemoveHook(hooks, storeKey, removeAll = false) {
	return function removeHook(hookName, namespace) {
		const hooksStore = hooks[storeKey];
		if (!validateHookName(hookName)) return;
		if (!removeAll && !validateNamespace(namespace)) return;
		if (!hooksStore[hookName]) return 0;
		let handlersRemoved = 0;
		if (removeAll) {
			handlersRemoved = hooksStore[hookName].handlers.length;
			hooksStore[hookName] = {
				runs: hooksStore[hookName].runs,
				handlers: []
			};
		} else {
			const handlers = hooksStore[hookName].handlers;
			for (let i = handlers.length - 1; i >= 0; i--) if (handlers[i].namespace === namespace) {
				handlers.splice(i, 1);
				handlersRemoved++;
				hooksStore.__current.forEach((hookInfo) => {
					if (hookInfo.name === hookName && hookInfo.currentIndex >= i) hookInfo.currentIndex--;
				});
			}
		}
		if (hookName !== "hookRemoved") hooks.doAction("hookRemoved", hookName, namespace);
		return handlersRemoved;
	};
}
;

//# sourceMappingURL=createRemoveHook.mjs.map
;// ./node_modules/@wordpress/hooks/build-module/createHasHook.mjs
// packages/hooks/src/createHasHook.ts
/**
* Returns a function which, when invoked, will return whether any handlers are
* attached to a particular hook.
*
* @param hooks    Hooks instance.
* @param storeKey
*
* @return  Function that returns whether any handlers are
*                   attached to a particular hook and optional namespace.
*/
function createHasHook(hooks, storeKey) {
	return function hasHook(hookName, namespace) {
		const hooksStore = hooks[storeKey];
		if ("undefined" !== typeof namespace) return hookName in hooksStore && hooksStore[hookName].handlers.some((hook) => hook.namespace === namespace);
		return hookName in hooksStore;
	};
}
;

//# sourceMappingURL=createHasHook.mjs.map
;// ./node_modules/@wordpress/hooks/build-module/createRunHook.mjs
// packages/hooks/src/createRunHook.ts
/**
* Returns a function which, when invoked, will execute all callbacks
* registered to a hook of the specified type, optionally returning the final
* value of the call chain.
*
* @param hooks          Hooks instance.
* @param storeKey
* @param returnFirstArg Whether each hook callback is expected to return its first argument.
* @param async          Whether the hook callback should be run asynchronously
*
* @return Function that runs hook callbacks.
*/
function createRunHook(hooks, storeKey, returnFirstArg, async) {
	return function runHook(hookName, ...args) {
		const hooksStore = hooks[storeKey];
		if (!hooksStore[hookName]) hooksStore[hookName] = {
			handlers: [],
			runs: 0
		};
		hooksStore[hookName].runs++;
		const handlers = hooksStore[hookName].handlers;
		if (false) // removed by dead control flow
{}
		if (!handlers || !handlers.length) return returnFirstArg ? args[0] : void 0;
		const hookInfo = {
			name: hookName,
			currentIndex: 0
		};
		async function asyncRunner() {
			try {
				hooksStore.__current.add(hookInfo);
				let result = returnFirstArg ? args[0] : void 0;
				while (hookInfo.currentIndex < handlers.length) {
					result = await handlers[hookInfo.currentIndex].callback.apply(null, args);
					if (returnFirstArg) args[0] = result;
					hookInfo.currentIndex++;
				}
				return returnFirstArg ? result : void 0;
			} finally {
				hooksStore.__current.delete(hookInfo);
			}
		}
		function syncRunner() {
			try {
				hooksStore.__current.add(hookInfo);
				let result = returnFirstArg ? args[0] : void 0;
				while (hookInfo.currentIndex < handlers.length) {
					result = handlers[hookInfo.currentIndex].callback.apply(null, args);
					if (returnFirstArg) args[0] = result;
					hookInfo.currentIndex++;
				}
				return returnFirstArg ? result : void 0;
			} finally {
				hooksStore.__current.delete(hookInfo);
			}
		}
		return (async ? asyncRunner : syncRunner)();
	};
}
;

//# sourceMappingURL=createRunHook.mjs.map
;// ./node_modules/@wordpress/hooks/build-module/createCurrentHook.mjs
// packages/hooks/src/createCurrentHook.ts
/**
* Returns a function which, when invoked, will return the name of the
* currently running hook, or `null` if no hook of the given type is currently
* running.
*
* @param hooks    Hooks instance.
* @param storeKey
*
* @return Function that returns the current hook name or null.
*/
function createCurrentHook(hooks, storeKey) {
	return function currentHook() {
		const hooksStore = hooks[storeKey];
		return Array.from(hooksStore.__current).at(-1)?.name ?? null;
	};
}
;

//# sourceMappingURL=createCurrentHook.mjs.map
;// ./node_modules/@wordpress/hooks/build-module/createDoingHook.mjs
// packages/hooks/src/createDoingHook.ts
/**
* Returns a function which, when invoked, will return whether a hook is
* currently being executed.
*
* @param hooks    Hooks instance.
* @param storeKey
*
* @return Function that returns whether a hook is currently
*                     being executed.
*/
function createDoingHook(hooks, storeKey) {
	return function doingHook(hookName) {
		const hooksStore = hooks[storeKey];
		if ("undefined" === typeof hookName) return hooksStore.__current.size > 0;
		return Array.from(hooksStore.__current).some((hook) => hook.name === hookName);
	};
}
;

//# sourceMappingURL=createDoingHook.mjs.map
;// ./node_modules/@wordpress/hooks/build-module/createDidHook.mjs

// packages/hooks/src/createDidHook.ts
/**
* Returns a function which, when invoked, will return the number of times a
* hook has been called.
*
* @param hooks    Hooks instance.
* @param storeKey
*
* @return  Function that returns a hook's call count.
*/
function createDidHook(hooks, storeKey) {
	return function didHook(hookName) {
		const hooksStore = hooks[storeKey];
		if (!validateHookName(hookName)) return;
		return hooksStore[hookName] && hooksStore[hookName].runs ? hooksStore[hookName].runs : 0;
	};
}
;

//# sourceMappingURL=createDidHook.mjs.map
;// ./node_modules/@wordpress/hooks/build-module/createHooks.mjs







// packages/hooks/src/createHooks.ts
/**
* Internal class for constructing hooks. Use `createHooks()` function
*
* Note, it is necessary to expose this class to make its type public.
*
* @private
*/
var _Hooks = class {
	actions;
	filters;
	addAction;
	addFilter;
	removeAction;
	removeFilter;
	hasAction;
	hasFilter;
	removeAllActions;
	removeAllFilters;
	doAction;
	doActionAsync;
	applyFilters;
	applyFiltersAsync;
	currentAction;
	currentFilter;
	doingAction;
	doingFilter;
	didAction;
	didFilter;
	constructor() {
		this.actions = Object.create(null);
		this.actions.__current = /* @__PURE__ */ new Set();
		this.filters = Object.create(null);
		this.filters.__current = /* @__PURE__ */ new Set();
		this.addAction = createAddHook(this, "actions");
		this.addFilter = createAddHook(this, "filters");
		this.removeAction = createRemoveHook(this, "actions");
		this.removeFilter = createRemoveHook(this, "filters");
		this.hasAction = createHasHook(this, "actions");
		this.hasFilter = createHasHook(this, "filters");
		this.removeAllActions = createRemoveHook(this, "actions", true);
		this.removeAllFilters = createRemoveHook(this, "filters", true);
		this.doAction = createRunHook(this, "actions", false, false);
		this.doActionAsync = createRunHook(this, "actions", false, true);
		this.applyFilters = createRunHook(this, "filters", true, false);
		this.applyFiltersAsync = createRunHook(this, "filters", true, true);
		this.currentAction = createCurrentHook(this, "actions");
		this.currentFilter = createCurrentHook(this, "filters");
		this.doingAction = createDoingHook(this, "actions");
		this.doingFilter = createDoingHook(this, "filters");
		this.didAction = createDidHook(this, "actions");
		this.didFilter = createDidHook(this, "filters");
	}
};
/**
* Returns an instance of the hooks object.
*
* @return A Hooks instance.
*/
function createHooks() {
	return new _Hooks();
}
;

//# sourceMappingURL=createHooks.mjs.map
;// ./node_modules/@wordpress/hooks/build-module/index.mjs

// packages/hooks/src/index.ts
const defaultHooks = createHooks();
const { addAction, addFilter, removeAction, removeFilter, hasAction, hasFilter, removeAllActions, removeAllFilters, doAction, doActionAsync, applyFilters, applyFiltersAsync, currentAction, currentFilter, doingAction, doingFilter, didAction, didFilter, actions, filters } = defaultHooks;


//# sourceMappingURL=index.mjs.map
;// ./node_modules/tslib/tslib.es6.mjs
/******************************************************************************
Copyright (c) Microsoft Corporation.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
***************************************************************************** */
/* global Reflect, Promise, SuppressedError, Symbol, Iterator */

var extendStatics = function(d, b) {
  extendStatics = Object.setPrototypeOf ||
      ({ __proto__: [] } instanceof Array && function (d, b) { d.__proto__ = b; }) ||
      function (d, b) { for (var p in b) if (Object.prototype.hasOwnProperty.call(b, p)) d[p] = b[p]; };
  return extendStatics(d, b);
};

function __extends(d, b) {
  if (typeof b !== "function" && b !== null)
      throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");
  extendStatics(d, b);
  function __() { this.constructor = d; }
  d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
}

var __assign = function() {
  __assign = Object.assign || function __assign(t) {
      for (var s, i = 1, n = arguments.length; i < n; i++) {
          s = arguments[i];
          for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p)) t[p] = s[p];
      }
      return t;
  }
  return __assign.apply(this, arguments);
}

function __rest(s, e) {
  var t = {};
  for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
      t[p] = s[p];
  if (s != null && typeof Object.getOwnPropertySymbols === "function")
      for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
          if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
              t[p[i]] = s[p[i]];
      }
  return t;
}

function __decorate(decorators, target, key, desc) {
  var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
  if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
  else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
  return c > 3 && r && Object.defineProperty(target, key, r), r;
}

function __param(paramIndex, decorator) {
  return function (target, key) { decorator(target, key, paramIndex); }
}

function __esDecorate(ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
  function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
  var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
  var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
  var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
  var _, done = false;
  for (var i = decorators.length - 1; i >= 0; i--) {
      var context = {};
      for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
      for (var p in contextIn.access) context.access[p] = contextIn.access[p];
      context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
      var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
      if (kind === "accessor") {
          if (result === void 0) continue;
          if (result === null || typeof result !== "object") throw new TypeError("Object expected");
          if (_ = accept(result.get)) descriptor.get = _;
          if (_ = accept(result.set)) descriptor.set = _;
          if (_ = accept(result.init)) initializers.unshift(_);
      }
      else if (_ = accept(result)) {
          if (kind === "field") initializers.unshift(_);
          else descriptor[key] = _;
      }
  }
  if (target) Object.defineProperty(target, contextIn.name, descriptor);
  done = true;
};

function __runInitializers(thisArg, initializers, value) {
  var useValue = arguments.length > 2;
  for (var i = 0; i < initializers.length; i++) {
      value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
  }
  return useValue ? value : void 0;
};

function __propKey(x) {
  return typeof x === "symbol" ? x : "".concat(x);
};

function __setFunctionName(f, name, prefix) {
  if (typeof name === "symbol") name = name.description ? "[".concat(name.description, "]") : "";
  return Object.defineProperty(f, "name", { configurable: true, value: prefix ? "".concat(prefix, " ", name) : name });
};

function __metadata(metadataKey, metadataValue) {
  if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(metadataKey, metadataValue);
}

function __awaiter(thisArg, _arguments, P, generator) {
  function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
  return new (P || (P = Promise))(function (resolve, reject) {
      function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
      function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
      function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
      step((generator = generator.apply(thisArg, _arguments || [])).next());
  });
}

function __generator(thisArg, body) {
  var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
  return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
  function verb(n) { return function (v) { return step([n, v]); }; }
  function step(op) {
      if (f) throw new TypeError("Generator is already executing.");
      while (g && (g = 0, op[0] && (_ = 0)), _) try {
          if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
          if (y = 0, t) op = [op[0] & 2, t.value];
          switch (op[0]) {
              case 0: case 1: t = op; break;
              case 4: _.label++; return { value: op[1], done: false };
              case 5: _.label++; y = op[1]; op = [0]; continue;
              case 7: op = _.ops.pop(); _.trys.pop(); continue;
              default:
                  if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                  if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                  if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                  if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                  if (t[2]) _.ops.pop();
                  _.trys.pop(); continue;
          }
          op = body.call(thisArg, _);
      } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
      if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
  }
}

var __createBinding = Object.create ? (function(o, m, k, k2) {
  if (k2 === undefined) k2 = k;
  var desc = Object.getOwnPropertyDescriptor(m, k);
  if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
  }
  Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
  if (k2 === undefined) k2 = k;
  o[k2] = m[k];
});

function __exportStar(m, o) {
  for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(o, p)) __createBinding(o, m, p);
}

function __values(o) {
  var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
  if (m) return m.call(o);
  if (o && typeof o.length === "number") return {
      next: function () {
          if (o && i >= o.length) o = void 0;
          return { value: o && o[i++], done: !o };
      }
  };
  throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
}

function __read(o, n) {
  var m = typeof Symbol === "function" && o[Symbol.iterator];
  if (!m) return o;
  var i = m.call(o), r, ar = [], e;
  try {
      while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
  }
  catch (error) { e = { error: error }; }
  finally {
      try {
          if (r && !r.done && (m = i["return"])) m.call(i);
      }
      finally { if (e) throw e.error; }
  }
  return ar;
}

/** @deprecated */
function __spread() {
  for (var ar = [], i = 0; i < arguments.length; i++)
      ar = ar.concat(__read(arguments[i]));
  return ar;
}

/** @deprecated */
function __spreadArrays() {
  for (var s = 0, i = 0, il = arguments.length; i < il; i++) s += arguments[i].length;
  for (var r = Array(s), k = 0, i = 0; i < il; i++)
      for (var a = arguments[i], j = 0, jl = a.length; j < jl; j++, k++)
          r[k] = a[j];
  return r;
}

function __spreadArray(to, from, pack) {
  if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
      if (ar || !(i in from)) {
          if (!ar) ar = Array.prototype.slice.call(from, 0, i);
          ar[i] = from[i];
      }
  }
  return to.concat(ar || Array.prototype.slice.call(from));
}

function __await(v) {
  return this instanceof __await ? (this.v = v, this) : new __await(v);
}

function __asyncGenerator(thisArg, _arguments, generator) {
  if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
  var g = generator.apply(thisArg, _arguments || []), i, q = [];
  return i = Object.create((typeof AsyncIterator === "function" ? AsyncIterator : Object).prototype), verb("next"), verb("throw"), verb("return", awaitReturn), i[Symbol.asyncIterator] = function () { return this; }, i;
  function awaitReturn(f) { return function (v) { return Promise.resolve(v).then(f, reject); }; }
  function verb(n, f) { if (g[n]) { i[n] = function (v) { return new Promise(function (a, b) { q.push([n, v, a, b]) > 1 || resume(n, v); }); }; if (f) i[n] = f(i[n]); } }
  function resume(n, v) { try { step(g[n](v)); } catch (e) { settle(q[0][3], e); } }
  function step(r) { r.value instanceof __await ? Promise.resolve(r.value.v).then(fulfill, reject) : settle(q[0][2], r); }
  function fulfill(value) { resume("next", value); }
  function reject(value) { resume("throw", value); }
  function settle(f, v) { if (f(v), q.shift(), q.length) resume(q[0][0], q[0][1]); }
}

function __asyncDelegator(o) {
  var i, p;
  return i = {}, verb("next"), verb("throw", function (e) { throw e; }), verb("return"), i[Symbol.iterator] = function () { return this; }, i;
  function verb(n, f) { i[n] = o[n] ? function (v) { return (p = !p) ? { value: __await(o[n](v)), done: false } : f ? f(v) : v; } : f; }
}

function __asyncValues(o) {
  if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
  var m = o[Symbol.asyncIterator], i;
  return m ? m.call(o) : (o = typeof __values === "function" ? __values(o) : o[Symbol.iterator](), i = {}, verb("next"), verb("throw"), verb("return"), i[Symbol.asyncIterator] = function () { return this; }, i);
  function verb(n) { i[n] = o[n] && function (v) { return new Promise(function (resolve, reject) { v = o[n](v), settle(resolve, reject, v.done, v.value); }); }; }
  function settle(resolve, reject, d, v) { Promise.resolve(v).then(function(v) { resolve({ value: v, done: d }); }, reject); }
}

function __makeTemplateObject(cooked, raw) {
  if (Object.defineProperty) { Object.defineProperty(cooked, "raw", { value: raw }); } else { cooked.raw = raw; }
  return cooked;
};

var __setModuleDefault = Object.create ? (function(o, v) {
  Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
  o["default"] = v;
};

var ownKeys = function(o) {
  ownKeys = Object.getOwnPropertyNames || function (o) {
    var ar = [];
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
    return ar;
  };
  return ownKeys(o);
};

function __importStar(mod) {
  if (mod && mod.__esModule) return mod;
  var result = {};
  if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
  __setModuleDefault(result, mod);
  return result;
}

function __importDefault(mod) {
  return (mod && mod.__esModule) ? mod : { default: mod };
}

function __classPrivateFieldGet(receiver, state, kind, f) {
  if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
  if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
  return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
}

function __classPrivateFieldSet(receiver, state, value, kind, f) {
  if (kind === "m") throw new TypeError("Private method is not writable");
  if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
  if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
  return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
}

function __classPrivateFieldIn(state, receiver) {
  if (receiver === null || (typeof receiver !== "object" && typeof receiver !== "function")) throw new TypeError("Cannot use 'in' operator on non-object");
  return typeof state === "function" ? receiver === state : state.has(receiver);
}

function __addDisposableResource(env, value, async) {
  if (value !== null && value !== void 0) {
    if (typeof value !== "object" && typeof value !== "function") throw new TypeError("Object expected.");
    var dispose, inner;
    if (async) {
      if (!Symbol.asyncDispose) throw new TypeError("Symbol.asyncDispose is not defined.");
      dispose = value[Symbol.asyncDispose];
    }
    if (dispose === void 0) {
      if (!Symbol.dispose) throw new TypeError("Symbol.dispose is not defined.");
      dispose = value[Symbol.dispose];
      if (async) inner = dispose;
    }
    if (typeof dispose !== "function") throw new TypeError("Object not disposable.");
    if (inner) dispose = function() { try { inner.call(this); } catch (e) { return Promise.reject(e); } };
    env.stack.push({ value: value, dispose: dispose, async: async });
  }
  else if (async) {
    env.stack.push({ async: true });
  }
  return value;
}

var _SuppressedError = (/* unused pure expression or super */ null && (typeof SuppressedError === "function" ? SuppressedError : function (error, suppressed, message) {
  var e = new Error(message);
  return e.name = "SuppressedError", e.error = error, e.suppressed = suppressed, e;
}));

function __disposeResources(env) {
  function fail(e) {
    env.error = env.hasError ? new _SuppressedError(e, env.error, "An error was suppressed during disposal.") : e;
    env.hasError = true;
  }
  var r, s = 0;
  function next() {
    while (r = env.stack.pop()) {
      try {
        if (!r.async && s === 1) return s = 0, env.stack.push(r), Promise.resolve().then(next);
        if (r.dispose) {
          var result = r.dispose.call(r.value);
          if (r.async) return s |= 2, Promise.resolve(result).then(next, function(e) { fail(e); return next(); });
        }
        else s |= 1;
      }
      catch (e) {
        fail(e);
      }
    }
    if (s === 1) return env.hasError ? Promise.reject(env.error) : Promise.resolve();
    if (env.hasError) throw env.error;
  }
  return next();
}

function __rewriteRelativeImportExtension(path, preserveJsx) {
  if (typeof path === "string" && /^\.\.?\//.test(path)) {
      return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
          return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
      });
  }
  return path;
}

/* harmony default export */ const tslib_es6 = ((/* unused pure expression or super */ null && ({
  __extends,
  __assign,
  __rest,
  __decorate,
  __param,
  __esDecorate,
  __runInitializers,
  __propKey,
  __setFunctionName,
  __metadata,
  __awaiter,
  __generator,
  __createBinding,
  __exportStar,
  __values,
  __read,
  __spread,
  __spreadArrays,
  __spreadArray,
  __await,
  __asyncGenerator,
  __asyncDelegator,
  __asyncValues,
  __makeTemplateObject,
  __importStar,
  __importDefault,
  __classPrivateFieldGet,
  __classPrivateFieldSet,
  __classPrivateFieldIn,
  __addDisposableResource,
  __disposeResources,
  __rewriteRelativeImportExtension,
})));

;// ./node_modules/lower-case/dist.es2015/index.js
/**
 * Source: ftp://ftp.unicode.org/Public/UCD/latest/ucd/SpecialCasing.txt
 */
var SUPPORTED_LOCALE = (/* unused pure expression or super */ null && ({
    tr: {
        regexp: /\u0130|\u0049|\u0049\u0307/g,
        map: {
            İ: "\u0069",
            I: "\u0131",
            İ: "\u0069",
        },
    },
    az: {
        regexp: /\u0130/g,
        map: {
            İ: "\u0069",
            I: "\u0131",
            İ: "\u0069",
        },
    },
    lt: {
        regexp: /\u0049|\u004A|\u012E|\u00CC|\u00CD|\u0128/g,
        map: {
            I: "\u0069\u0307",
            J: "\u006A\u0307",
            Į: "\u012F\u0307",
            Ì: "\u0069\u0307\u0300",
            Í: "\u0069\u0307\u0301",
            Ĩ: "\u0069\u0307\u0303",
        },
    },
}));
/**
 * Localized lower case.
 */
function localeLowerCase(str, locale) {
    var lang = SUPPORTED_LOCALE[locale.toLowerCase()];
    if (lang)
        return lowerCase(str.replace(lang.regexp, function (m) { return lang.map[m]; }));
    return lowerCase(str);
}
/**
 * Lower case as a function.
 */
function lowerCase(str) {
    return str.toLowerCase();
}
//# sourceMappingURL=index.js.map
;// ./node_modules/no-case/dist.es2015/index.js

// Support camel case ("camelCase" -> "camel Case" and "CAMELCase" -> "CAMEL Case").
var DEFAULT_SPLIT_REGEXP = [/([a-z0-9])([A-Z])/g, /([A-Z])([A-Z][a-z])/g];
// Remove all non-word characters.
var DEFAULT_STRIP_REGEXP = /[^A-Z0-9]+/gi;
/**
 * Normalize the string into something other libraries can manipulate easier.
 */
function noCase(input, options) {
    if (options === void 0) { options = {}; }
    var _a = options.splitRegexp, splitRegexp = _a === void 0 ? DEFAULT_SPLIT_REGEXP : _a, _b = options.stripRegexp, stripRegexp = _b === void 0 ? DEFAULT_STRIP_REGEXP : _b, _c = options.transform, transform = _c === void 0 ? lowerCase : _c, _d = options.delimiter, delimiter = _d === void 0 ? " " : _d;
    var result = replace(replace(input, splitRegexp, "$1\0$2"), stripRegexp, "\0");
    var start = 0;
    var end = result.length;
    // Trim the delimiter from around the output string.
    while (result.charAt(start) === "\0")
        start++;
    while (result.charAt(end - 1) === "\0")
        end--;
    // Transform each token independently.
    return result.slice(start, end).split("\0").map(transform).join(delimiter);
}
/**
 * Replace `re` in the input string with the replacement value.
 */
function replace(input, re, value) {
    if (re instanceof RegExp)
        return input.replace(re, value);
    return re.reduce(function (input, re) { return input.replace(re, value); }, input);
}
//# sourceMappingURL=index.js.map
;// ./node_modules/pascal-case/dist.es2015/index.js


function pascalCaseTransform(input, index) {
    var firstChar = input.charAt(0);
    var lowerChars = input.substr(1).toLowerCase();
    if (index > 0 && firstChar >= "0" && firstChar <= "9") {
        return "_" + firstChar + lowerChars;
    }
    return "" + firstChar.toUpperCase() + lowerChars;
}
function pascalCaseTransformMerge(input) {
    return input.charAt(0).toUpperCase() + input.slice(1).toLowerCase();
}
function pascalCase(input, options) {
    if (options === void 0) { options = {}; }
    return noCase(input, __assign({ delimiter: "", transform: pascalCaseTransform }, options));
}
//# sourceMappingURL=index.js.map
;// ./node_modules/@wordpress/compose/build-module/utils/create-higher-order-component/index.mjs

// packages/compose/src/utils/create-higher-order-component/index.ts
/**
* Given a function mapping a component to an enhanced component and modifier
* name, returns the enhanced component augmented with a generated displayName.
*
* @param mapComponent Function mapping component to enhanced component.
* @param modifierName Seed name from which to generated display name.
*
* @return Component class with generated display name assigned.
*/
function createHigherOrderComponent(mapComponent, modifierName) {
	return (Inner) => {
		const Outer = mapComponent(Inner);
		Outer.displayName = hocName(modifierName, Inner);
		return Outer;
	};
}
/**
* Returns a displayName for a higher-order component, given a wrapper name.
*
* @example
*     hocName( 'MyMemo', Widget ) === 'MyMemo(Widget)';
*     hocName( 'MyMemo', <div /> ) === 'MyMemo(Component)';
*
* @param name  Name assigned to higher-order component's wrapper component.
* @param Inner Wrapped component inside higher-order component.
* @return       Wrapped name of higher-order component.
*/
const hocName = (name, Inner) => {
	const inner = Inner.displayName || Inner.name || "Component";
	return `${pascalCase(name ?? "")}(${inner})`;
};


//# sourceMappingURL=index.mjs.map
;// ./node_modules/@wordpress/compose/build-module/utils/debounce/index.mjs
// packages/compose/src/utils/debounce/index.ts
/**
* A simplified and properly typed version of lodash's `debounce`, that
* always uses timers instead of sometimes using rAF.
*
* Creates a debounced function that delays invoking `func` until after `wait`
* milliseconds have elapsed since the last time the debounced function was
* invoked. The debounced function comes with a `cancel` method to cancel delayed
* `func` invocations and a `flush` method to immediately invoke them. Provide
* `options` to indicate whether `func` should be invoked on the leading and/or
* trailing edge of the `wait` timeout. The `func` is invoked with the last
* arguments provided to the debounced function. Subsequent calls to the debounced
* function return the result of the last `func` invocation.
*
* **Note:** If `leading` and `trailing` options are `true`, `func` is
* invoked on the trailing edge of the timeout only if the debounced function
* is invoked more than once during the `wait` timeout.
*
* If `wait` is `0` and `leading` is `false`, `func` invocation is deferred
* until the next tick, similar to `setTimeout` with a timeout of `0`.
*
* @param {Function}                   func             The function to debounce.
* @param {number}                     wait             The number of milliseconds to delay.
* @param {Partial< DebounceOptions >} options          The options object.
* @param {boolean}                    options.leading  Specify invoking on the leading edge of the timeout.
* @param {number}                     options.maxWait  The maximum time `func` is allowed to be delayed before it's invoked.
* @param {boolean}                    options.trailing Specify invoking on the trailing edge of the timeout.
*
* @return Returns the new debounced function.
*/
const debounce = (func, wait, options) => {
	let lastArgs;
	let lastThis;
	let maxWait = 0;
	let result;
	let timerId;
	let lastCallTime;
	let lastInvokeTime = 0;
	let leading = false;
	let maxing = false;
	let trailing = true;
	if (options) {
		leading = !!options.leading;
		maxing = "maxWait" in options;
		if (options.maxWait !== void 0) maxWait = Math.max(options.maxWait, wait);
		trailing = "trailing" in options ? !!options.trailing : trailing;
	}
	function invokeFunc(time) {
		const args = lastArgs;
		const thisArg = lastThis;
		lastArgs = void 0;
		lastThis = void 0;
		lastInvokeTime = time;
		result = func.apply(thisArg, args);
		return result;
	}
	function startTimer(pendingFunc, waitTime) {
		timerId = setTimeout(pendingFunc, waitTime);
	}
	function cancelTimer() {
		if (timerId !== void 0) clearTimeout(timerId);
	}
	function leadingEdge(time) {
		lastInvokeTime = time;
		startTimer(timerExpired, wait);
		return leading ? invokeFunc(time) : result;
	}
	function getTimeSinceLastCall(time) {
		return time - (lastCallTime || 0);
	}
	function remainingWait(time) {
		const timeSinceLastCall = getTimeSinceLastCall(time);
		const timeSinceLastInvoke = time - lastInvokeTime;
		const timeWaiting = wait - timeSinceLastCall;
		return maxing ? Math.min(timeWaiting, maxWait - timeSinceLastInvoke) : timeWaiting;
	}
	function shouldInvoke(time) {
		const timeSinceLastCall = getTimeSinceLastCall(time);
		const timeSinceLastInvoke = time - lastInvokeTime;
		return lastCallTime === void 0 || timeSinceLastCall >= wait || timeSinceLastCall < 0 || maxing && timeSinceLastInvoke >= maxWait;
	}
	function timerExpired() {
		const time = Date.now();
		if (shouldInvoke(time)) return trailingEdge(time);
		startTimer(timerExpired, remainingWait(time));
	}
	function clearTimer() {
		timerId = void 0;
	}
	function trailingEdge(time) {
		clearTimer();
		if (trailing && lastArgs) return invokeFunc(time);
		lastArgs = lastThis = void 0;
		return result;
	}
	function cancel() {
		cancelTimer();
		lastInvokeTime = 0;
		clearTimer();
		lastArgs = lastCallTime = lastThis = void 0;
	}
	function flush() {
		return pending() ? trailingEdge(Date.now()) : result;
	}
	function pending() {
		return timerId !== void 0;
	}
	function debounced(...args) {
		const time = Date.now();
		const isInvoking = shouldInvoke(time);
		lastArgs = args;
		lastThis = this;
		lastCallTime = time;
		if (isInvoking) {
			if (!pending()) return leadingEdge(lastCallTime);
			if (maxing) {
				startTimer(timerExpired, wait);
				return invokeFunc(lastCallTime);
			}
		}
		if (!pending()) startTimer(timerExpired, wait);
		return result;
	}
	debounced.cancel = cancel;
	debounced.flush = flush;
	debounced.pending = pending;
	return debounced;
};


//# sourceMappingURL=index.mjs.map
;// external "ReactJSXRuntime"
const external_ReactJSXRuntime_namespaceObject = ReactJSXRuntime;
;// ./node_modules/@wordpress/components/build-module/higher-order/with-filters/index.mjs




// packages/components/src/higher-order/with-filters/index.tsx
const ANIMATION_FRAME_PERIOD = 16;
/**
* Creates a higher-order component which adds filtering capability to the
* wrapped component. Filters get applied when the original component is about
* to be mounted. When a filter is added or removed that matches the hook name,
* the wrapped component re-renders.
*
* @param hookName Hook name exposed to be used by filters.
*
* @return Higher-order component factory.
*
* ```jsx
* import { withFilters } from '@wordpress/components';
* import { addFilter } from '@wordpress/hooks';
*
* const MyComponent = ( { title } ) => <h1>{ title }</h1>;
*
* const ComponentToAppend = () => <div>Appended component</div>;
*
* function withComponentAppended( FilteredComponent ) {
* 	return ( props ) => (
* 		<>
* 			<FilteredComponent { ...props } />
* 			<ComponentToAppend />
* 		</>
* 	);
* }
*
* addFilter(
* 	'MyHookName',
* 	'my-plugin/with-component-appended',
* 	withComponentAppended
* );
*
* const MyComponentWithFilters = withFilters( 'MyHookName' )( MyComponent );
* ```
*/
function withFilters(hookName) {
	return createHigherOrderComponent((OriginalComponent) => {
		const namespace = "core/with-filters/" + hookName;
		/**
		* The component definition with current filters applied. Each instance
		* reuse this shared reference as an optimization to avoid excessive
		* calls to `applyFilters` when many instances exist.
		*/
		let FilteredComponent;
		/**
		* Initializes the FilteredComponent variable once, if not already
		* assigned. Subsequent calls are effectively a noop.
		*/
		function ensureFilteredComponent() {
			if (FilteredComponent === void 0) FilteredComponent = applyFilters(hookName, OriginalComponent);
		}
		class FilteredComponentRenderer extends external_React_namespaceObject.Component {
			static instances;
			constructor(props) {
				super(props);
				ensureFilteredComponent();
			}
			componentDidMount() {
				FilteredComponentRenderer.instances.add(this);
				if (FilteredComponentRenderer.instances.size === 1) {
					addAction("hookRemoved", namespace, onHooksUpdated);
					addAction("hookAdded", namespace, onHooksUpdated);
				}
			}
			componentWillUnmount() {
				FilteredComponentRenderer.instances.delete(this);
				if (FilteredComponentRenderer.instances.size === 0) {
					removeAction("hookRemoved", namespace);
					removeAction("hookAdded", namespace);
				}
			}
			render() {
				return /* @__PURE__ */ (0,external_ReactJSXRuntime_namespaceObject.jsx)(FilteredComponent, { ...this.props });
			}
		}
		FilteredComponentRenderer.instances = /* @__PURE__ */ new Set();
		/**
		* Updates the FilteredComponent definition, forcing a render for each
		* mounted instance. This occurs a maximum of once per animation frame.
		*/
		const throttledForceUpdate = debounce(() => {
			FilteredComponent = applyFilters(hookName, OriginalComponent);
			FilteredComponentRenderer.instances.forEach((instance) => {
				instance.forceUpdate();
			});
		}, ANIMATION_FRAME_PERIOD);
		/**
		* When a filter is added or removed for the matching hook name, each
		* mounted instance should re-render with the new filters having been
		* applied to the original component.
		*
		* @param updatedHookName Name of the hook that was updated.
		*/
		function onHooksUpdated(updatedHookName) {
			if (updatedHookName === hookName) throttledForceUpdate();
		}
		return FilteredComponentRenderer;
	}, "withFilters");
}
;

//# sourceMappingURL=index.mjs.map
;// ./apps/gallery-shared/utils/uniformGridColumns.js
/**
 * Uniform grid column count rules (minimum 2 columns).
 *
 * @package
 */

/** Uniform grid and Fit grid never draw fewer columns than this. */
const UNIFORM_GRID_MIN_COLUMNS = 2;

/**
 * @param {unknown} gridType   layout.gridType
 * @param {number}  [fallback]
 * @return {number}
 */
function clampUniformGridColumnCount(gridType, fallback = 4) {
  const parsed = parseInt(gridType, 10);
  if (Number.isFinite(parsed)) {
    if (parsed === 1) {
      return UNIFORM_GRID_MIN_COLUMNS;
    }
    if (parsed >= UNIFORM_GRID_MIN_COLUMNS && parsed <= 12) {
      return parsed;
    }
  }
  return fallback;
}

/**
 * @param {unknown} gridType Stored layout.gridType
 * @return {string}
 */
function normalizeUniformGridColumnSetting(gridType) {
  const parsed = parseInt(gridType, 10);
  if (!Number.isFinite(parsed)) {
    return String(UNIFORM_GRID_MIN_COLUMNS);
  }
  if (parsed < UNIFORM_GRID_MIN_COLUMNS) {
    return String(UNIFORM_GRID_MIN_COLUMNS);
  }
  if (parsed > 12) {
    return '12';
  }
  return String(parsed);
}
;// ./assets/src/js/utils/blockPreviewSettings.js


/** Preview-only type: a plain grid of thumbnails, drawn without a layout script. */
const THUMBNAILS_TYPE = 'thumbnails';

/**
 * Types the preview draws as stored: the three `jquery-modula.js` lays out, and
 * the two that have their own markup in `ModulaGallery`.
 */
const DRAWN_AS_STORED = ['creative-gallery', 'custom-grid', 'grid', 'slider', 'bnb'];

/**
 * @param {Object} settings Flat gallery settings.
 * @return {Object} The same gallery as a column grid.
 */
function toColumnGrid(settings) {
  return {
    ...settings,
    type: 'grid',
    grid_type: String(clampUniformGridColumnCount(settings.grid_type))
  };
}

// New editor types that a type the layout script knows can stand in for.
const STAND_INS = new Map([['justified-grid', settings => ({
  ...settings,
  type: 'grid',
  grid_type: 'automatic'
})], ['uniform-grid', toColumnGrid], ['fit-grid', toColumnGrid]]);

/**
 * Turn a gallery's settings into what the block's editor preview can draw.
 *
 * The preview uses the classic layout script, which lays out nothing for a type
 * it does not know and leaves every photo at 0,0. Such a type gets the
 * thumbnail grid instead.
 *
 * @param {Object|undefined} settings Flat gallery settings, as the REST API returns them.
 * @return {Object|undefined} Settings with a type the preview draws.
 */
function getBlockPreviewSettings(settings) {
  if (!settings?.type || DRAWN_AS_STORED.includes(settings.type)) {
    return settings;
  }
  const standIn = STAND_INS.get(settings.type);
  return standIn ? standIn(settings) : {
    ...settings,
    type: THUMBNAILS_TYPE
  };
}
;// ./assets/src/js/utils/modulaGalleryPickerQuery.js
/**
 * REST query used by the Gutenberg gallery picker preload.
 *
 * WordPress REST `per_page` max is 100; -1 is rejected.
 *
 * @return {{ post_status: string, per_page: number }} Query for getEntityRecords.
 */
function getModulaGalleryPickerQuery() {
  return {
    post_status: 'publish',
    per_page: 100
  };
}
;// ./assets/src/js/components/edit.js

/**
 * Internal dependencies
 */








/**
 * WordPress dependencies
 */
const {
  __: edit_
} = wp.i18n;
const {
  Fragment: edit_Fragment,
  useEffect: edit_useEffect,
  useState,
  useRef: edit_useRef
} = wp.element;
const {
  withSelect
} = wp.data;
const {
  Button: edit_Button,
  Spinner,
  ToolbarGroup,
  ToolbarItem
} = wp.components;
const {
  BlockControls,
  useBlockProps
} = wp.blockEditor;
const {
  compose
} = wp.compose;
const ModulaEdit = props => {
  const {
    attributes,
    galleries,
    setAttributes
  } = props;
  const {
    id,
    images = [],
    status,
    settings,
    jsConfig,
    currentSelectize = []
  } = attributes;
  const [alignmentCheck, setAlignment] = useState(props.attributes.align);
  const [idCheck, setIdCheck] = useState(id);
  const modulaInstanceRef = edit_useRef(null);
  const galleryElRef = edit_useRef(null);
  const blockProps = useBlockProps();
  edit_useEffect(() => {
    if (id !== 0) {
      onIdChange(id);
    }
  }, []);
  edit_useEffect(() => {
    const handleModulaInit = function (event, inst) {
      modulaInstanceRef.current = inst;
    };
    jQuery(document).on('modula_api_after_init', handleModulaInit);
    return () => {
      jQuery(document).off('modula_api_after_init', handleModulaInit);
    };
  }, []);
  edit_useEffect(() => {
    // Use the ref instead of attributes.instance to avoid circular references
    if (modulaInstanceRef.current != null && settings != undefined && settings.type == 'grid') {
      modulaInstanceRef.current.reset(modulaInstanceRef.current);
    }
  }, [settings]);
  const onIdChange = id => {
    if (isNaN(id) || '' == id) {
      return;
    }
    id = parseInt(id);
    wp.apiFetch({
      path: `wp/v2/modula-gallery/${id}`
    }).then(res => {
      setAttributes({
        currentSelectize: [{
          value: id,
          label: '' === res.title.rendered ? `Unnamed` : escapeHtml(res.title.rendered)
        }]
      });
      setAttributes({
        id,
        images: res.modulaImages
      });
      if (idCheck != id || undefined == settings) {
        getSettings(id);
      }
    });
  };
  function escapeHtml(text) {
    return text.replace('&#8217;', "'").replace('&#8220;', '"').replace('&#8216;', "'");
  }
  const getSettings = id => {
    fetch(`${modulaVars.restURL}wp/v2/modula-gallery/${id}`).then(res => res.json()).then(result => {
      const previewSettings = getBlockPreviewSettings(result.modulaSettings);
      setAttributes({
        status: 'loading'
      });
      jQuery.ajax({
        type: 'POST',
        data: {
          action: 'modula_get_jsconfig',
          nonce: modulaVars.nonce,
          settings: previewSettings
        },
        url: modulaVars.ajaxURL,
        success: result => {
          setAttributes({
            settings: previewSettings,
            jsConfig: result,
            status: 'ready'
          });
        }
      });
    });
  };
  const modulaRun = checker => {
    if (checker != undefined && galleryElRef.current) {
      setAttributes({
        status: 'ready'
      });
      const $gallery = jQuery(galleryElRef.current);
      const modulaSettings = $gallery.data('config');
      modulaSettings.lazyLoad = 0;
      $gallery.modulaGallery(modulaSettings);
    }
  };
  const modulaCarouselRun = () => {
    setAttributes({
      status: 'ready'
    });
    if (!galleryElRef.current) {
      return;
    }
    const $gallery = jQuery(galleryElRef.current);
    if (!$gallery.hasClass('modula-slider')) {
      return;
    }
    const config = $gallery.data('config'),
      main = $gallery.find('.modula-items');
    if ('function' === typeof ModulaCarousel) {
      new ModulaCarousel(main[0], config.slider_settings);
    } else if ('undefined' !== typeof jQuery.fn.slick) {
      main.slick(config.slider_settings);
    }
  };
  const checkHoverEffect = effect => {
    jQuery.ajax({
      type: 'POST',
      data: {
        action: 'modula_check_hover_effect',
        nonce: modulaVars.nonce,
        effect
      },
      url: modulaVars.ajaxURL,
      success: result => {
        setAttributes({
          effectCheck: result
        });
      }
    });
  };
  const selectOptions = () => {
    const options = [{
      value: 0,
      label: edit_('select a gallery', 'modula-best-grid-gallery')
    }];
    galleries.forEach(function ({
      title,
      id
    }) {
      if (title.rendered.length == 0) {
        options.push({
          value: id,
          label: edit_('Unnamed Gallery', 'modula-best-grid-gallery') + id
        });
      } else {
        options.push({
          value: id,
          label: title.rendered
        });
      }
    });
    return options;
  };
  const blockControls = /*#__PURE__*/React.createElement(BlockControls, null, images && images.length > 0 && /*#__PURE__*/React.createElement(ToolbarGroup, null, /*#__PURE__*/React.createElement(ToolbarItem, null, /*#__PURE__*/React.createElement(edit_Button, {
    label: edit_('Edit gallery', 'modula-best-grid-gallery'),
    icon: "edit",
    href: modulaVars.adminURL + 'post.php?post=' + id + '&action=edit',
    target: "_blank"
  }))));
  if (id == 0 && 'none' === attributes.galleryType) {
    return /*#__PURE__*/React.createElement("div", blockProps, /*#__PURE__*/React.createElement("div", {
      className: "modula-block-preview"
    }, /*#__PURE__*/React.createElement("div", {
      className: "modula-block-preview__content"
    }, /*#__PURE__*/React.createElement("div", {
      className: "modula-block-preview__logo"
    }), /*#__PURE__*/React.createElement("div", {
      className: "modula-button-group"
    }, galleries.length == 0 && /*#__PURE__*/React.createElement("p", null, ' ', edit_('Sorry no galleries found', 'modula-best-grid-gallery'), ' '), galleries.length > 0 && /*#__PURE__*/React.createElement(edit_Button, {
      className: "modula-button",
      target: "_blank",
      onClick: e => {
        setAttributes({
          status: 'ready',
          id: 0,
          galleryType: 'gallery'
        });
      }
    }, edit_('Display An Existing Gallery', 'modula-best-grid-gallery'), utils_icons.chevronRightFancy), !attributes.proInstalled && galleries.length > 0 && /*#__PURE__*/React.createElement(edit_Button, {
      href: "https://wp-modula.com/pricing/?utm_source=modula-lite&utm_campaign=upsell",
      className: "modula-button-upsell",
      isSecondary: true,
      target: "_blank"
    }, edit_('Upgrade to PRO to create galleries using a preset ( fastest way )', 'modula-best-grid-gallery'))))));
  }
  if (status === 'loading') {
    return /*#__PURE__*/React.createElement("div", blockProps, /*#__PURE__*/React.createElement("div", {
      className: "modula-block-preview"
    }, /*#__PURE__*/React.createElement("div", {
      className: "modula-block-preview__content"
    }, /*#__PURE__*/React.createElement("div", {
      className: "modula-block-preview__logo"
    }), /*#__PURE__*/React.createElement(Spinner, null))));
  }
  if (id == 0 || images.length === 0) {
    return /*#__PURE__*/React.createElement(edit_Fragment, {
      key: "233"
    }, /*#__PURE__*/React.createElement(inspector, _extends({
      onIdChange: id => onIdChange(id),
      selectOptions: selectOptions
    }, props)), /*#__PURE__*/React.createElement("div", blockProps, /*#__PURE__*/React.createElement("div", {
      className: "modula-block-preview"
    }, /*#__PURE__*/React.createElement("div", {
      className: "modula-block-preview__content"
    }, /*#__PURE__*/React.createElement("div", {
      className: "modula-block-preview__logo"
    }), galleries.length > 0 && /*#__PURE__*/React.createElement(edit_Fragment, null, /*#__PURE__*/React.createElement(components_ModulaGallerySearch, {
      id: id,
      key: id,
      value: id,
      options: currentSelectize,
      onIdChange: onIdChange,
      galleries: galleries
    }), id != 0 && /*#__PURE__*/React.createElement(edit_Button, {
      target: "_blank",
      href: modulaVars.adminURL + 'post.php?post=' + id + '&action=edit',
      isPrimary: true
    }, edit_('Edit Gallery', 'modula-best-grid-gallery')))))));
  }
  if (settings) {
    return /*#__PURE__*/React.createElement(edit_Fragment, {
      key: "1"
    }, blockControls, /*#__PURE__*/React.createElement(inspector, _extends({
      onIdChange: id => {
        onIdChange(id);
      }
    }, props)), /*#__PURE__*/React.createElement("div", blockProps, THUMBNAILS_TYPE === settings.type ? /*#__PURE__*/React.createElement(components_ModulaThumbnails, {
      images: images
    }) : /*#__PURE__*/React.createElement(components_ModulaGallery, _extends({}, props, {
      settings: settings,
      jsConfig: jsConfig,
      modulaRun: modulaRun,
      modulaCarouselRun: modulaCarouselRun,
      checkHoverEffect: checkHoverEffect,
      galleryElRef: galleryElRef
    }))));
  }
  return null;
};
const applyWithSelect = withSelect((select, props) => {
  const {
    getEntityRecords
  } = select('core');
  const query = getModulaGalleryPickerQuery();
  return {
    galleries: getEntityRecords('postType', 'modula-gallery', query) || []
  };
});
const applyWithFilters = withFilters('modula.ModulaEdit')(ModulaEdit);
/* harmony default export */ const edit = (compose(applyWithSelect)(ModulaEdit));
;// ./assets/src/js/wp-modula-gutenberg.js
/**
 * Internal dependencies
 */


// import style from '../scss/modula-gutenberg.scss';

/**
 * WordPress dependencies
 */
const {
  __: wp_modula_gutenberg_
} = wp.i18n;
const {
  registerBlockType
} = wp.blocks;
class ModulaGutenberg {
  constructor() {
    this.registerBlock();
  }
  registerBlock() {
    this.blockName = 'modula/gallery';

    // WordPress saves every attribute declared here in the page content. What
    // the editor fetches (photos, settings, loading status) must stay
    // undeclared: it then lives on the block only while the page is open.
    this.blockAttributes = {
      id: {
        type: 'number',
        default: 0
      },
      galleryType: {
        type: 'string',
        default: 'none'
      },
      proInstalled: {
        type: 'boolean',
        default: 'true' === modulaVars.proInstalled
      }
    };
    registerBlockType(this.blockName, {
      title: modulaVars.gutenbergTitle,
      icon: utils_icons.modula,
      description: wp_modula_gutenberg_('Make your galleries stand out.', 'modula-best-grid-gallery'),
      keywords: [wp_modula_gutenberg_('gallery', 'modula-best-grid-gallery'), wp_modula_gutenberg_('modula', 'modula-best-grid-gallery'), wp_modula_gutenberg_('images', 'modula-best-grid-gallery')],
      category: 'common',
      supports: {
        align: true,
        customClassName: false
      },
      attributes: this.blockAttributes,
      // getEditWrapperProps() {
      // 	return {
      // 		'data-align': 'full'
      // 	};
      // },
      edit: edit,
      save() {
        // Rendering in PHP
        return null;
      }
    });
  }
}
const modulaGutenberg = new ModulaGutenberg();
/******/ })()
;