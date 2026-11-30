/**
 * adapter.js - the screen reader.
 *
 * This is the seam the whole architecture turns on. Thunai never imports the
 * utility app, never calls its functions, never reads its state. It sees only
 * what this file returns: a FLAT LIST OF NODES, the same shape an Android
 * AccessibilityService hands you from an AccessibilityNodeInfo tree.
 *
 * Swap this one file for a real AccessibilityService binding and every other
 * part of Thunai - the planner, the ring, the captions, the failure handling -
 * works unchanged against real apps. That is the point of keeping it clean.
 *
 * What Android gives us that we imitate here:
 *   - a flat list, not the view hierarchy
 *   - text and contentDescription as separate fields
 *   - screen-space bounds (getBoundsInScreen)
 *   - isClickable()
 *   - and the one that matters most: nodes the app has marked secure, which
 *     we must refuse to read. On Android that is a view marked
 *     accessibilityDataSensitive (withheld from any service not declared
 *     isAccessibilityTool) or a password field; here it is
 *     data-sensitive="true".
 */

/**
 * @typedef {Object} Node
 * @property {number}  i          Stable index within this snapshot.
 * @property {string}  text       Visible label, '' if none.
 * @property {string}  desc       Content description, '' if none.
 * @property {string}  act        Action id, '' if not actionable.
 * @property {{x:number,y:number,w:number,h:number}} bounds  Px, relative to the viewport.
 * @property {boolean} clickable
 * @property {boolean} sensitive  True => never ring it, never read its content.
 * @property {string}  screen     Id of the screen it belongs to.
 */

/** Collapse runs of whitespace; accessibility text is single-line. */
function flatten(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

/**
 * The visible text of a node, excluding the text of nested nodes.
 *
 * Android reports a node's own text, not its children's concatenated. Without
 * this, a card containing three labels would report all three and the planner
 * would describe the wrong thing.
 */
function ownText(el) {
  let out = '';
  for (const child of el.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      out += child.nodeValue;
    } else if (child.nodeType === Node.ELEMENT_NODE && !child.hasAttribute('data-node')) {
      // Descend through plain presentation markup (<span>, <strong>), but stop
      // at anything that is itself a node.
      out += ownText(child);
    }
  }
  return flatten(out);
}

/**
 * Is this element actually on screen and big enough to aim at?
 *
 * Android drops nodes that are not visible to the user. We apply the same
 * test, plus a minimum size, because a 0x0 element cannot be ringed or tapped.
 */
function isVisible(el, viewportRect) {
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (Number(style.opacity) === 0) return false;

  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) return false;

  // Reject nodes scrolled out of the viewport. A little slack so a node poking
  // in at the edge still counts, exactly as a user would judge it.
  const slack = 4;
  if (rect.bottom <= viewportRect.top + slack) return false;
  if (rect.top >= viewportRect.bottom - slack) return false;
  if (rect.right <= viewportRect.left + slack) return false;
  if (rect.left >= viewportRect.right - slack) return false;

  return true;
}

/**
 * Read the currently visible screen into a flat node list.
 *
 * @param {HTMLElement} viewportEl The phone viewport; bounds are relative to it.
 * @returns {Node[]}
 */
export function readNodes(viewportEl) {
  if (!viewportEl) return [];

  const viewportRect = viewportEl.getBoundingClientRect();

  // Presentation mode scales the whole handset with CSS `zoom` so it fits the
  // window. getBoundingClientRect() reports POST-zoom pixels, but the ring is
  // positioned with left/top INSIDE that same zoomed element, so it would be
  // scaled a second time and drift away from its target - further the smaller
  // the window. Divide the measurements back into the element's own
  // coordinate space. offsetWidth is the pre-zoom layout width, so their
  // ratio is the effective zoom; it is exactly 1 when no zoom applies.
  const zoom = viewportEl.offsetWidth > 0
    ? viewportRect.width / viewportEl.offsetWidth
    : 1;
  const unzoom = (value) => (zoom > 0 ? value / zoom : value);

  // Only the active screen. On Android an obscured window is not in the
  // active tree, and a hidden <section> is the same idea.
  const screens = Array.from(viewportEl.querySelectorAll('[data-screen]'));
  const active = screens.find((s) => !s.hasAttribute('hidden'));
  if (!active) return [];

  const screenId = active.getAttribute('data-screen') || '';
  const found = Array.from(active.querySelectorAll('[data-node]'));

  const nodes = [];
  for (const el of found) {
    if (!isVisible(el, viewportRect)) continue;

    const sensitive = el.getAttribute('data-sensitive') === 'true';
    const rect = el.getBoundingClientRect();

    // A node is clickable if it declares an action, or is natively clickable.
    const act = flatten(el.getAttribute('data-act'));
    const nativelyClickable =
      el.tagName === 'BUTTON' ||
      el.tagName === 'A' ||
      el.getAttribute('role') === 'button';

    nodes.push({
      i: nodes.length,
      // A secure node's content is withheld, exactly as the platform withholds
      // it. Thunai literally cannot read the PIN keys, which is why the
      // "Not watching" badge is a statement about the architecture and not a
      // promise we are asking anyone to take on trust.
      text: sensitive ? '' : ownText(el),
      desc: sensitive ? '' : flatten(el.getAttribute('data-desc')),
      act,
      bounds: {
        x: Math.round(unzoom(rect.left - viewportRect.left)),
        y: Math.round(unzoom(rect.top - viewportRect.top)),
        w: Math.round(unzoom(rect.width)),
        h: Math.round(unzoom(rect.height)),
      },
      clickable: Boolean(act) || nativelyClickable,
      sensitive,
      screen: screenId,
    });
  }

  return nodes;
}

/** Find a node by its action id. Returns null if it is not on screen. */
export function findByAct(nodes, act) {
  return nodes.find((n) => n.act === act) || null;
}

/** True if any node on this screen is marked secure. */
export function hasSensitive(nodes) {
  return nodes.some((n) => n.sensitive);
}

/**
 * Describe where a node sits in the frame, in coarse human terms.
 *
 * Thunai must never speak an English label, so position is how it refers to a
 * target once the ring itself is not enough. Returns a key into strings.js
 * rather than words, so the Tamil stays in one reviewable file.
 */
export function positionKey(node, viewportEl) {
  if (!node || !viewportEl) return 'pos_middle';

  const w = viewportEl.clientWidth || 390;
  const h = viewportEl.clientHeight || 760;
  const cx = node.bounds.x + node.bounds.w / 2;
  const cy = node.bounds.y + node.bounds.h / 2;

  const vertical = cy < h / 3 ? 'top' : cy > (h * 2) / 3 ? 'bottom' : 'middle';
  const horizontal = cx < w / 3 ? 'left' : cx > (w * 2) / 3 ? 'right' : 'centre';

  if (vertical === 'middle' && horizontal === 'centre') return 'pos_middle';
  if (horizontal === 'centre') return 'pos_' + vertical;
  if (vertical === 'middle') return 'pos_' + horizontal;
  return 'pos_' + vertical + '_' + horizontal;
}

/**
 * A compact dump for the judges' panel, so the node list is not a claim in a
 * README but something visible on screen, updating as the app moves.
 */
export function dumpNodes(nodes) {
  return JSON.stringify(
    nodes.map((n) => ({
      i: n.i,
      text: n.sensitive ? '<withheld: secure>' : n.text,
      act: n.act || undefined,
      bounds: [n.bounds.x, n.bounds.y, n.bounds.w, n.bounds.h],
      clickable: n.clickable || undefined,
      sensitive: n.sensitive || undefined,
    })),
    null,
    1,
  );
}
