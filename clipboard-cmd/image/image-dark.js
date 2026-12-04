/** Loads the current image theme module on each clipboard query. */
// @id 6VafDVrHXpq0v97TkFJdNI
export async function getCmds(content) {
  const module = await import('../files/image-dark.js')
  return module.getCmds(content)
}
