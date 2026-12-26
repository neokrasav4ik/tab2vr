/**
 * Goes over the page in pieces, while the page goes on living. A counter that gets a new text, or a list that is written anew, takes away the very
 * node the walk has stopped at, and a TreeWalker finds nothing after such a node: the rest of the page would be missing for a moment.
 * So the place is remembered as numbers, and the walk goes on from what stands there now. It never goes back, so it always comes to its end.
 */
export class PageWalk {
  /** From the start down to the node: its parent and its number there. */
  private path: Array<{ parent: Node; node: Node; index: number }> = [];

  constructor(private readonly start: Node, private readonly walker: TreeWalker) {}

  next(): Node | null {
    const node = this.walker.nextNode(), { path } = this;
    if (!node) return null;
    const parent = node.parentNode!, last = path.at(-1);
    if (last ? last.node === parent : parent === this.start) { path.push({ parent, node, index: before(node) }); return node; }
    while (path.length && path.at(-1)!.parent !== parent) path.pop();
    const known = path.at(-1);
    if (!known) return this.found(node);
    // Counted on from the last one: a long list is not counted anew for each of its rows.
    let index = known.index, n: Node | null = known.node;
    while (n && n !== node) { n = n.nextSibling; index++; }
    path[path.length - 1] = { parent, node, index: n ? index : before(node) };
    return node;
  }

  /** The node itself, or what stands in its place now that the page has been at work; null: nothing more. */
  still(node: Node): Node | null {
    const { path, walker, start } = this, gone = node.isConnected || !start.isConnected ? -1 : path.findIndex((p) => p.node.parentNode !== p.parent);
    if (gone < 0) return node;
    let { parent } = path[gone]!;
    let child: Node | undefined;
    for (const { index } of path.slice(gone)) {
      if (child) parent = child;
      child = parent.childNodes[index];
      if (!child) break;
    }
    const prev = child ? child.previousSibling : parent.lastChild;
    walker.currentNode = prev ? lastIn(prev) : parent;
    const next = walker.nextNode();
    return next && this.found(next);
  }

  private found(node: Node): Node {
    this.path = [];
    for (let n = node; n !== this.start && n.parentNode; n = n.parentNode) this.path.unshift({ parent: n.parentNode, node: n, index: before(n) });
    return node;
  }
}

function before(node: Node): number {
  let count = 0;
  for (let n = node.previousSibling; n; n = n.previousSibling) count++;
  return count;
}

function lastIn(node: Node): Node {
  while (node.lastChild) node = node.lastChild;
  return node;
}
