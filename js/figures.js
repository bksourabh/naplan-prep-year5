// One entry point for every diagram: 2D figures are SVG, 3D-capable figures get a static picture here and an
// interactive explorer (see scene3d.js) in the explanation panel.
import { render2D } from './figures2d.js';
import { renderStatic3D, mountExplorer, TYPES_3D } from './scene3d.js';
import { h } from './ui.js';

export function is3D(figure) {
  return Boolean(figure) && TYPES_3D.has(figure.type);
}

/** A picture of any figure. `opts.explain` adds teaching overlays; `opts.compact` is for small picture options. */
export function renderFigure(figure, opts = {}) {
  if (!figure) return null;
  try {
    const element = is3D(figure) ? renderStatic3D(figure, opts) : render2D(figure, opts);
    if (element) return element;
  } catch (error) {
    console.error('Could not draw figure', figure, error);
  }
  return h('div', { class: 'figure-missing', text: 'This picture could not be drawn.' });
}

/** Mounts the interactive 3D explorer and returns a function that frees it. */
export function mountFigure3D(container, figure, opts = {}) {
  try {
    const handle = mountExplorer(container, figure, opts);
    return () => {
      try {
        handle?.dispose?.();
      } catch (error) {
        console.error(error);
      }
    };
  } catch (error) {
    console.error('Could not start the 3D view', error);
    container.replaceChildren(renderFigure(figure) ?? '');
    return () => {};
  }
}
