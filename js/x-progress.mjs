// @ts-check
/** A later export can add replies or a previously missing parent.
 * @param {ReadonlySet<string>} read
 * @param {string[]} ids Post IDs on the selected Toronto date.
 */
export function allRead(read, ids) {
  return ids.every(id => read.has(id));
}

/** Only an already read root provides evidence of a pending follow-up.
 * @param {ReadonlySet<string>} read
 * @param {string[]} ids Root first, including members on other dates.
 */
export function hasUnreadAddition(read, ids) {
  return !!ids[0] && read.has(ids[0]) && ids.slice(1).some(id => !read.has(id));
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
