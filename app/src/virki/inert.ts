// Content fading out is still in the DOM: inert takes it out of pointer, keyboard and screen-reader reach.
export function makeInert(el: Element) {
  el.setAttribute('inert', '');
}

// For v-show transitions, where the same element comes back.
export function clearInert(el: Element) {
  el.removeAttribute('inert');
}
