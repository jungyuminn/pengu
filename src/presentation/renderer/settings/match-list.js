function planKeyedSync(oldIds, newIds) {
  const prev = new Set(oldIds.map(String));
  const next = new Set(newIds.map(String));
  return {
    insert: newIds.map(String).filter((id) => !prev.has(id)),
    remove: oldIds.map(String).filter((id) => !next.has(id)),
    order: newIds.map(String),
  };
}

function syncKeyedRows(parent, rows, renderRow, options = {}) {
  if (!parent) return [];
  const keyOf = options.keyOf ?? ((row) => String(row.gameId));
  const attr = options.attr ?? "gameId";
  const selector = options.selector ?? ".match-row";
  const oldNodes = [...parent.querySelectorAll(selector)];
  const oldIds = oldNodes.map((node) => String(node.dataset[attr] ?? ""));
  const newIds = rows.map((row) => String(keyOf(row)));
  const plan = planKeyedSync(oldIds, newIds);
  const byId = new Map(oldNodes.map((node) => [String(node.dataset[attr] ?? ""), node]));
  const inserted = [];
  const nextNodes = [];

  for (const [index, row] of rows.entries()) {
    const id = String(keyOf(row));
    const stamp = options.stampOf ? options.stampOf(row) : id;
    let node = byId.get(id);
    if (node) {
      byId.delete(id);
      if (node.dataset.stamp !== stamp) {
        const fresh = htmlToNode(renderRow(row, index));
        if (fresh) {
          fresh.dataset[attr] = id;
          fresh.dataset.stamp = stamp;
          node.replaceWith(fresh);
          node = fresh;
        }
      } else {
        node.style.setProperty("--i", String(index));
      }
    } else {
      node = htmlToNode(renderRow(row, index));
      if (node) {
        node.dataset[attr] = id;
        node.dataset.stamp = stamp;
        if ((options.enterClass ?? "match-in") !== "streak-in") prepareExpand(node);
        inserted.push(node);
      }
    }
    if (node) nextNodes.push(node);
  }

  for (const leftover of byId.values()) leftover.remove();

  let cursor = parent.firstElementChild;
  for (const node of nextNodes) {
    if (node !== cursor) parent.insertBefore(node, cursor);
    cursor = node.nextElementSibling;
  }

  const enterClass = options.enterClass ?? "match-in";
  if (!matchListQuiet()) {
    for (const node of inserted) {
      if (enterClass === "streak-in" && typeof restartAnim === "function") restartAnim(node, enterClass);
      else playExpand(node);
    }
  } else {
    for (const node of inserted) clearExpand(node);
  }
  return plan.insert;
}

const ROW_GAP_PX = 5;

function prepareExpand(node) {
  node.style.height = "0px";
  node.style.opacity = "0";
  node.style.overflow = "hidden";
  node.style.marginBottom = "0px";
  node.style.pointerEvents = "none";
}

function playExpand(node) {
  const height = node.scrollHeight;
  if (height <= 0) {
    clearExpand(node);
    return;
  }
  const gap = node.nextElementSibling ? `${ROW_GAP_PX}px` : "0px";
  void node.offsetHeight;
  requestAnimationFrame(() => {
    node.style.transition =
      "height 320ms cubic-bezier(0.22, 1, 0.36, 1), margin-bottom 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease";
    node.style.height = `${height}px`;
    node.style.marginBottom = gap;
    node.style.opacity = "1";
  });
  node.addEventListener(
    "transitionend",
    (event) => {
      if (event.propertyName !== "height") return;
      clearExpand(node);
    },
    { once: true },
  );
}

function clearExpand(node) {
  node.style.height = "";
  node.style.opacity = "";
  node.style.overflow = "";
  node.style.marginBottom = "";
  node.style.pointerEvents = "";
  node.style.transition = "";
}

function htmlToNode(html) {
  const wrap = document.createElement("template");
  wrap.innerHTML = String(html ?? "").trim();
  return wrap.content.firstElementChild;
}

function matchListQuiet() {
  if (typeof prefersReducedMotion === "function") return prefersReducedMotion();
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function ensureList(root, selector, className) {
  let list = root.querySelector(selector);
  if (list) return list;
  list = document.createElement("div");
  list.className = className;
  root.appendChild(list);
  return list;
}

if (typeof module !== "undefined") {
  module.exports = { planKeyedSync, syncKeyedRows, htmlToNode, ensureList, prepareExpand, playExpand };
}
