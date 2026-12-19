// @ts-check
/** A later export can add replies or a previously missing parent.
 * @param {ReadonlySet<string>} read
 * @param {string[]} ids Post IDs on the selected Toronto date.
 */
export function allRead(read, ids) {
  return ids.every(id => read.has(id));
}

/**
 * @param {Set<string>} read
 * @param {string[]} ids
 * @param {boolean} value
 */
export function setRead(read, ids, value) {
  for (const id of ids) {
    if (value) read.add(id);
    else read.delete(id);
  }
}
